import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { animals, asset } from './animals';

const interval = 12;
export const stopDistance = (index: number) => (index + 1) * interval;

function release(scene: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  scene.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of [object.material].flat()) materials.add(material);
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
    material.dispose();
  });
}

function dressTrail(scene: THREE.Scene) {
  let seed = 143768;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bark = new THREE.CylinderGeometry(.64, 1, 1, 9);
  const foliage = new THREE.IcosahedronGeometry(1, 1);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(.43, .38, 0, 1);
  leafShape.quadraticCurveTo(-.35, .44, 0, 0);
  const leaf = new THREE.ShapeGeometry(leafShape, 5);
  const newBatch = (geometry: THREE.BufferGeometry, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), count);
    scene.add(mesh);
    return mesh;
  };
  const trunks = newBatch(bark, 122);
  trunks.name = 'Tree trunks';
  const crowns = newBatch(foliage, 244);
  const plants = newBatch(leaf, 850);
  const stone = newBatch(foliage, 224);
  const watermarks = newBatch(new THREE.RingGeometry(.89, 1, 38).rotateX(-Math.PI / 2), 28);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const stamp = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, tint: number, twist = 0, tilt = 0) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(tilt, twist, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.setColorAt(index, color.setHex(tint).multiplyScalar(.6 + random() * .38));
  };
  for (let i = 0; i < trunks.count; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (5.4 + random() * 11.2);
    const z = 4 - random() * 72;
    const h = 4.2 + random() * 7;
    const wide = .17 + random() * .42;
    stamp(trunks, i, x, h / 2 - .08, z, wide, h, wide, 0xdac2ac, random() * 5, random() * .12);
    stamp(crowns, i * 2, x, h, z, 1.8 + random() * 2.6, 1.1 + random() * 1.4, 2.5, 0x315844, random() * 6);
    stamp(crowns, i * 2 + 1, x + .7, h - 1, z + 1, 1.7, 1.25, 1.9, 0x42783e, random() * 6);
  }
  for (let i = 0; i < plants.count; i += 5) {
    const x = (i % 2 ? 1 : -1) * (1.2 + random() * 5);
    const z = 2 - random() * 69;
    const size = .16 + random() * .58;
    for (let frond = 0; frond < 5; frond++) {
      stamp(plants, i + frond, x, 0, z, size * .76, size, size, frond % 2 ? 0x609c4e : 0x47743a,
        frond * 1.26 + i, .77 + random() * .49);
    }
  }
  for (let i = 0; i < stone.count; i++) {
    const x = (random() - .5) * (i < 130 ? 1.89 : 9);
    const size = .018 + random() * (i < 130 ? .04 : .19);
    stamp(stone, i, x, -.035, 3 - random() * 68, size * 1.5, size * .48, size, 0x8d7659, random() * 5);
  }
  for (let index = 0; index < watermarks.count; index++) {
    const width = .16 + random() * .62;
    stamp(watermarks, index, -5.1 - random() * 3.8, -.033, -6 - random() * 54,
      width, 1, width * .54, 0x559e8f);
  }
}

async function textureSurface(file: string, repeatX: number, repeatY: number) {
  const texture = await new THREE.TextureLoader().loadAsync(asset(file));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  return texture;
}

export class Forest {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(56, 1, .1, 70);
  private readonly target = new THREE.Vector3();
  private readonly projection = new THREE.Vector3();
  private readonly mixers: THREE.AnimationMixer[] = [];
  private readonly subjects: THREE.Object3D[] = [];
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.scene.background = new THREE.Color(0xa3b99d);
    this.scene.fog = new THREE.FogExp2(0x8da990, .042);
    this.scene.add(new THREE.HemisphereLight(0xe8f3da, 0x62604b, 2.05));
    const sun = new THREE.DirectionalLight(0xffe4a4, 2.55);
    sun.position.set(-4, 11, 1);
    this.scene.add(sun);
    dressTrail(this.scene);
  }

  async load(signal: AbortSignal) {
    const loader = new GLTFLoader();
    const results = await Promise.allSettled([
      loader.loadAsync(asset('trail.glb')),
      ...animals.map(animal => loader.loadAsync(asset(`${animal.id}.glb`)))
    ]);
    if (signal.aborted || results.some(result => result.status === 'rejected')) {
      for (const result of results) if (result.status === 'fulfilled') release(result.value.scene);
      if (!signal.aborted) throw new Error('Could not load the rainforest models.');
      return;
    }
    const [trail, ...models] = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    this.scene.add(trail.scene);
    models.forEach((model, index) => {
      const animal = animals[index];
      const { scene: subject } = model;
      subject.scale.setScalar(animal.size);
      subject.rotation.y = animal.side * -.62;
      subject.position.set(animal.side * 3.1, animal.height, -stopDistance(index) - 3.25);
      this.scene.add(subject);
      this.subjects.push(subject);
      const mixer = new THREE.AnimationMixer(subject);
      for (const clip of model.animations) mixer.clipAction(clip).play();
      this.mixers.push(mixer);
    });
    const surfaces = [
      ['Forest floor', 'forest_floor.jpg', 12, 26, 0xffffff],
      ['Trail clay', 'brown_mud_03.jpg', 1, 36, 0xffd2a6],
      ['Tree trunks', 'bark_brown_02.jpg', 1, 4, 0xffffff]
    ] as const;
    await Promise.all(surfaces.map(async ([name, file, repeatX, repeatY, tint]) => {
      const map = await textureSurface(file, repeatX, repeatY).catch(() => null);
      if (!map) return;
      if (signal.aborted) {
        map.dispose();
        return;
      }
      this.scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        for (const material of [object.material].flat()) {
          if (!(material instanceof THREE.MeshStandardMaterial) || (material.name !== name && object.name !== name)) continue;
          material.color.setHex(tint);
          material.map = map;
          material.needsUpdate = true;
        }
      });
    }));
  }

  bearing(index: number) {
    return Math.atan2(animals[index].side * 3.1, 3.25);
  }

  draw(distance: number, look: number, index: number, searching: boolean, dt: number) {
    const { canvas, camera, renderer } = this;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (camera.aspect !== w / h || !canvas.dataset.sized) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      canvas.dataset.sized = 'true';
    }
    camera.position.set(0, 1.6, -distance);
    const targetHeight = searching ? animals[index].height + .48 : 1.43;
    camera.lookAt(4.45 * Math.sin(look), targetHeight, -distance - 4.45 * Math.cos(look));
    this.subjects.forEach((subject, id) => { subject.visible = id === index; });
    if (!this.reducedMotion.matches) this.mixers[index]?.update(dt);
    renderer.render(this.scene, camera);
  }

  framed(index: number) {
    const animal = animals[index];
    const subject = this.subjects[index];
    if (!subject) return false;
    this.target.copy(subject.position).y += .47 * animal.size;
    const point = this.projection.copy(this.target).project(this.camera);
    return point.z > -1 && point.z < 1 && Math.abs(point.x) < .29 && Math.abs(point.y) < .35;
  }

  photo() {
    const still = document.createElement('canvas');
    still.width = 420;
    still.height = 280;
    const ratio = this.canvas.width / this.canvas.height;
    const width = Math.min(this.canvas.width, this.canvas.height * 1.5);
    const height = Math.min(this.canvas.height, this.canvas.width / 1.5);
    if (Number.isFinite(ratio) && width && height) {
      still.getContext('2d')?.drawImage(this.canvas, (this.canvas.width - width) / 2, (this.canvas.height - height) / 2,
        width, height, 0, 0, still.width, still.height);
    }
    return still.toDataURL('image/jpeg', .82);
  }

  dispose() {
    for (const mixer of this.mixers) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    release(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
