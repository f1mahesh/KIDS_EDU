import * as THREE from 'three';
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { animals, asset, stopDistance } from './animals';
import { Biome, surfaceTexture } from './biome';
import { enterRoom } from './room';
import { coatNormal, finishAnimal, WildlifeMotion } from './wildlife';

function release(scene: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  scene.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (object instanceof THREE.SkinnedMesh) skeletons.add(object.skeleton);
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
    geometries.add(object.geometry);
    for (const material of [object.material].flat()) materials.add(material);
  });
  skeletons.forEach(skeleton => skeleton.dispose());
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  });
  textures.forEach(texture => texture.dispose());
}

function makeContactMap() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + .5) / 16 - 1, (y + .5) / 16 - 1);
      const alpha = Math.max(0, 1 - radius);
      pixels[(y * size + x) * 4 + 3] = Math.round(alpha * alpha * 255);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export class Forest {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(56, 1, .1, 62);
  private readonly target = new THREE.Vector3();
  private readonly projection = new THREE.Vector3();
  private readonly motion: WildlifeMotion[] = [];
  private readonly encounter: THREE.Group[] = [];
  private readonly subjects: THREE.Object3D[] = [];
  private readonly contacts: number[] = [];
  private readonly releaseMaterials: Array<() => void> = [];
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly sun = new THREE.DirectionalLight(0xfff0d4, 1.85);
  private readonly biome = new Biome(this.scene);
  private readonly shadowAnchor = new THREE.Group();
  private environment?: THREE.WebGLRenderTarget;
  private readonly feathers = coatNormal(true);
  private readonly fur = coatNormal(false);
  private readonly contactMap = makeContactMap();
  private readonly draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG).setWorkerLimit(1);
  private readonly ktx = new KTX2Loader().setWorkerLimit(1);
  private readonly clips: THREE.AnimationClip[][] = [];
  private detail = true;
  private frameDebt = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private disposed = false;
  private room?: Promise<void>;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ktx.detectSupport(this.renderer);

    this.scene.background = new THREE.Color(0x9da899);
    this.scene.fog = new THREE.FogExp2(0x9da899, .037);
    this.scene.add(new THREE.HemisphereLight(0xcad8ce, 0x504536, .37));
    this.sun.position.set(-4, 8, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.normalBias = .023;
    this.sun.shadow.bias = -.00018;
    this.sun.shadow.radius = 2.35;
    Object.assign(this.sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 25 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.shadowAnchor.add(this.sun, this.sun.target);
    this.scene.add(this.shadowAnchor);
  }

  private async lightFromHDR(signal: AbortSignal) {
    const hdr = await new HDRLoader().loadAsync(asset('rainforest-trail.hdr')).catch(() => undefined);
    if (!hdr) return;
    try {
      if (signal.aborted || this.disposed) return;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      try {
        this.environment = pmrem.fromEquirectangular(hdr);
        this.scene.environment = this.environment.texture;
        this.scene.environmentIntensity = .8;
        this.scene.background = this.environment.texture;
        this.scene.backgroundBlurriness = .105;
        this.scene.backgroundIntensity = .47;
        this.scene.backgroundRotation.y = -.73;
      } finally {
        pmrem.dispose();
      }
    } finally {
      hdr.dispose();
    }
  }

  async load(signal: AbortSignal) {
    try {
      await this.loadWorld(signal);
    } finally {
      this.draco.dispose();
      this.ktx.dispose();
    }
  }

  private async loadWorld(signal: AbortSignal) {
    const loader = new GLTFLoader().setDRACOLoader(this.draco).setKTX2Loader(this.ktx);
    const world = Promise.all([this.lightFromHDR(signal), this.biome.load(this.ktx, signal)]);
    const results = await Promise.allSettled([
      loader.loadAsync(asset('trail.glb')),
      ...animals.map(animal => loader.loadAsync(asset(`${animal.id}.glb`))),
    ]);
    if (signal.aborted || results.some(result => result.status === 'rejected')) {
      await world;
      for (const result of results) if (result.status === 'fulfilled') release(result.value.scene);
      if (!signal.aborted) throw new Error('Could not load the rainforest models.');
      return;
    }
    const [trail, ...models] = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    this.scene.add(trail.scene);
    trail.scene.traverse(object => {
      if (object instanceof THREE.Mesh) object.receiveShadow = true;
    });
    await Promise.all([
      world,
      this.textureTrail(trail.scene, signal),
    ]);
    if (signal.aborted) {
      for (const model of models) release(model.scene);
      return;
    }
    const terrain = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    trail.scene.updateWorldMatrix(true, true);
    const contactMaterial = new THREE.MeshBasicMaterial({
      map: this.contactMap, transparent: true, depthWrite: false, opacity: .48,
      polygonOffset: true, polygonOffsetFactor: -1,
    });
    const contactGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    models.forEach((model, index) => {
      const animal = animals[index];
      const root = new THREE.Group();
      const subject = new THREE.Group();
      root.add(subject);
      subject.add(model.scene);
      // The rigged macaw faces +Z. The trail and room use a +X-facing wrapper.
      if (animal.id === 'macaw') model.scene.rotation.y = Math.PI / 2;
      subject.scale.setScalar(animal.size * (animal.id === 'macaw' ? 1.55 : 1));
      subject.rotation.y = animal.side * -.62;
      this.releaseMaterials.push(finishAnimal(subject, index === 0 ? this.feathers : this.fur));
      const motion = new WildlifeMotion(subject, model.animations);
      // Refresh attached skin bind matrices before measuring at the local origin.
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(subject, true);
      this.contacts.push(bounds.min.y);
      root.position.set(animal.side * 3.1, animal.height, -stopDistance(index) - 3.25);
      if (index < 2) {
        // The Blender trail already has branches at both canopy stops.
        for (const offset of [0, .2, -.2, .4, -.4, .6, -.6]) {
          terrain.set(new THREE.Vector3(root.position.x, root.position.y + 1, root.position.z + offset), down);
          const branch = terrain.intersectObject(trail.scene, true).find(hit => hit.point.y > 1.8);
          if (!branch) continue;
          root.position.copy(branch.point).y += .004 - this.contacts[index];
          break;
        }
      } else {
        terrain.set(new THREE.Vector3(root.position.x, 2, root.position.z), down);
        const floor = terrain.intersectObject(trail.scene, true).find(hit => hit.point.y < .55);
        const ground = floor?.point.y ?? 0;
        root.position.y = ground - this.contacts[index] + .008;
        const shadow = new THREE.Mesh(contactGeometry, contactMaterial);
        shadow.position.y = ground - root.position.y + .012;
        shadow.rotation.y = subject.rotation.y;
        shadow.scale.set(Math.max(.75, (bounds.max.x - bounds.min.x) * 1.25), 1,
          Math.max(.65, (bounds.max.z - bounds.min.z) * 1.45));
        root.add(shadow);
      }
      this.scene.add(root);
      this.encounter.push(root);
      this.subjects.push(subject);
      this.clips.push(model.animations);
      this.motion.push(motion);
    });
  }

  private async textureTrail(trail: THREE.Object3D, signal: AbortSignal) {
    const surfaces = [
      ['Forest floor', 'forest_floor.jpg', 9, 21, 0xcfccb2],
      ['Trail clay', 'brown_mud_03.jpg', 1, 29, 0xe0caac],
    ] as const;
    await Promise.all(surfaces.map(async ([name, file, x, y, tint]) => {
      const map = await surfaceTexture(file, true, x, y).catch(() => null);
      if (!map) return;
      if (signal.aborted || this.disposed) {
        map.dispose();
        return;
      }
      trail.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        for (const material of [object.material].flat()) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          if (material.name === name) {
            material.color.setHex(tint);
            material.roughness = .94;
            material.map = map;
            if (name === 'Trail clay') {
              material.onBeforeCompile = shader => {
                shader.vertexShader = shader.vertexShader
                  .replace('#include <common>', '#include <common>\nvarying vec3 vTrailPosition;')
                  .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrailPosition = (modelMatrix * vec4(position, 1.0)).xyz;');
                shader.fragmentShader = shader.fragmentShader
                  .replace('#include <common>', '#include <common>\nvarying vec3 vTrailPosition;')
                  .replace('#include <map_fragment>', `#include <map_fragment>
                    float z = vTrailPosition.z;
                    float edge = abs(vTrailPosition.x + .055 * sin(z * .83));
                    float width = .92 + .068 * sin(z * 2.7) + .045 * sin(z * 7.9);
                    if (edge > width) discard;
                  `);
              };
            }
            material.needsUpdate = true;
          }
          if (material.name === 'River') {
            material.color.setHex(0x263f39);
            material.roughness = .23;
            material.metalness = .06;
          }
        }
      });
    }));
  }

  bearing(index: number) {
    const position = this.encounter[index]?.position;
    return position ? Math.atan2(position.x, -position.z - stopDistance(index))
      : Math.atan2(animals[index].side * 3.1, 3.25);
  }

  draw(distance: number, look: number, index: number, searching: boolean, dt: number) {
    const { canvas, camera, renderer } = this;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (this.detail && dt > 0) {
      this.frameDebt = Math.max(0, this.frameDebt + (dt > .021 ? dt : -dt * .65));
      if (this.frameDebt > 1.5) {
        this.detail = false;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
      }
    }
    if (this.lastWidth !== w || this.lastHeight !== h) {
      this.lastWidth = w;
      this.lastHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    const fov = THREE.MathUtils.lerp(camera.fov, searching ? 48 : 56, 1 - Math.exp(-7 * dt));
    if (Math.abs(fov - camera.fov) > .005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, 1.6, -distance);
    const targetHeight = searching ? (this.encounter[index]?.position.y ?? animals[index].height) + .48 : 1.43;
    camera.lookAt(4.45 * Math.sin(look), targetHeight, -distance - 4.45 * Math.cos(look));
    this.encounter.forEach((subject, id) => { subject.visible = id === index; });
    this.motion[index]?.update(dt, camera.position, searching, this.reducedMotion.matches);
    this.biome.update(distance, dt, this.reducedMotion.matches, this.detail);
    this.shadowAnchor.position.set(0, 0, -distance - 4.0);
    renderer.render(this.scene, camera);
  }

  framed(index: number) {
    const animal = animals[index];
    const root = this.encounter[index];
    if (!root) return false;
    this.target.copy(root.position).y += .47 * animal.size;
    const point = this.projection.copy(this.target).project(this.camera);
    return point.z > -1 && point.z < 1 && Math.abs(point.x) < .29 && Math.abs(point.y) < .35;
  }

  enterRoom(index: number, overlay: HTMLElement, announce: (message: string) => void, signal: AbortSignal) {
    const subject = this.subjects[index];
    if (this.room || !subject || this.disposed) return;
    const room = enterRoom(this.renderer, subject, this.clips[index], this.contacts[index], this.environment?.texture,
      overlay, announce, signal);
    this.room = room.finally(() => { this.room = undefined; });
    return this.room;
  }

  photo() {
    const still = document.createElement('canvas');
    still.width = 420;
    still.height = 280;
    const width = Math.min(this.canvas.width, this.canvas.height * 1.5);
    const height = Math.min(this.canvas.height, this.canvas.width / 1.5);
    if (width && height) {
      still.getContext('2d')?.drawImage(this.canvas, (this.canvas.width - width) / 2, (this.canvas.height - height) / 2,
        width, height, 0, 0, still.width, still.height);
    }
    return still.toDataURL('image/jpeg', .82);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const done = () => {
      this.motion.forEach(motion => motion.dispose());
      this.releaseMaterials.forEach(release => release());
      this.biome.dispose();
      this.environment?.dispose();
      this.sun.shadow.dispose();
      release(this.scene);
      this.feathers.dispose();
      this.fur.dispose();
      this.contactMap.dispose();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    };
    if (this.room) void this.room.then(done, done);
    else done();
  }
}
