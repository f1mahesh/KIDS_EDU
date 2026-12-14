import * as THREE from 'three';

export function coatNormal(feathers: boolean) {
  const size = 128;
  const height = new Float32Array(size * size);
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const grain = feathers
        ? Math.sin((u * 13 + Math.abs(Math.sin(v * Math.PI * 4)) * .2) * Math.PI * 2)
          * (.6 + .4 * Math.cos(v * Math.PI * 16))
        : .8 * Math.cos((u * 28 + Math.sin(v * Math.PI * 6) * .21) * Math.PI * 2);
      height[y * size + x] = grain * .045 + .013 * Math.sin((u * 17 + v * 9) * Math.PI * 2);
    }
  }
  const at = (x: number, y: number) => height[(y + size) % size * size + (x + size) % size];
  const normal = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      normal.set((at(x - 1, y) - at(x + 1, y)) * 2.8, (at(x, y - 1) - at(x, y + 1)) * 2.8, 1).normalize();
      const i = (y * size + x) * 4;
      pixels[i] = Math.round(127.5 * (normal.x + 1));
      pixels[i + 1] = Math.round(127.5 * (normal.y + 1));
      pixels[i + 2] = Math.round(127.5 * (normal.z + 1));
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(feathers ? 3 : 4, feathers ? 3 : 4);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function finishAnimal(root: THREE.Object3D, microNormal: THREE.Texture) {
  const edited = new Set<THREE.Material>();
  const wet = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = object.receiveShadow = true;
    const finish = (material: THREE.Material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return material;
      const wetSurface = /^(eye_cornea|Eye_Yellow|nose_wet|Upper bill|Beak)$/i.test(material.name) ||
        (material.name === 'Charcoal' && /head|skull|mantle/i.test(object.name));
      if (wetSurface &&
          !(material instanceof THREE.MeshPhysicalMaterial)) {
        let replacement = wet.get(material);
        if (!replacement) {
          replacement = new THREE.MeshPhysicalMaterial({
            name: material.name, color: material.color, map: material.map, side: material.side,
            roughness: .36, normalMap: material.normalMap, normalScale: material.normalScale,
            aoMap: material.aoMap, roughnessMap: material.roughnessMap,
            clearcoat: .42, clearcoatRoughness: .22,
          });
          wet.set(material, replacement);
        }
        return replacement;
      }
      if (!edited.has(material) && /plumage|feather|wing coverts|fur|guard hair|^(capybara|tapir|jaguar) [012]$/i.test(material.name)) {
        material.metalness = 0;
        material.roughness = Math.min(material.roughness, .87);
        if (!material.normalMap && object.geometry.hasAttribute('uv')) {
          material.normalMap = microNormal;
          material.normalScale.set(.43, .43);
        }
        material.needsUpdate = true;
        edited.add(material);
      }
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(finish) : finish(object.material);
  });
  return () => wet.forEach((_replacement, original) => {
    // The originals were replaced throughout the scene and share the same textures.
    original.dispose();
  });
}

export class WildlifeMotion {
  private readonly mixer: THREE.AnimationMixer;
  private readonly idle?: THREE.AnimationAction;
  private readonly alert?: THREE.AnimationAction;
  private readonly forage?: THREE.AnimationAction;
  private readonly accents: THREE.AnimationAction[] = [];
  private current?: THREE.AnimationAction;
  private attention = 0;
  private time = 0;
  private nextAccent = 4.8;
  private accentIndex = 0;
  private readonly head?: THREE.Object3D;
  private readonly aim = new THREE.Quaternion();
  private readonly offset = new THREE.Quaternion();
  private readonly localCamera = new THREE.Vector3();
  private readonly rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly breath: Array<{ mesh: THREE.Mesh; index: number }> = [];
  private applied = false;

  constructor(private readonly root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    const action = (pattern: RegExp) => {
      const clip = clips.find(candidate => pattern.test(candidate.name));
      return clip ? this.mixer.clipAction(clip) : undefined;
    };
    this.idle = action(/^idle$/i);
    this.alert = action(/^alert$/i);
    this.forage = action(/^(forage|peck)$/i);
    this.head = root.getObjectByName('Aim') ??
      root.getObjectByName('Head_turn') ?? root.getObjectByName('Calling_head') ?? root.getObjectByName('Head');
    const animatedChannels = new Set(clips.flatMap(clip => clip.tracks.map(track => track.name)));
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const index = object.morphTargetDictionary?.Breath;
      if (index !== undefined && !animatedChannels.has(object.name + '.morphTargetInfluences')) {
        this.breath.push({ mesh: object, index });
      }
    });
    for (const clip of clips) {
      if (/^call$|wing stretch|tail|calling jaw/i.test(clip.name)) {
        this.accents.push(this.mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1));
      }
    }
    this.current = this.idle;
    this.current?.play();
    this.mixer.update(0);
  }

  update(dt: number, camera: THREE.Vector3, searching: boolean, reducedMotion: boolean) {
    if (this.head && this.applied) {
      this.head.quaternion.multiply(this.offset.copy(this.aim).invert());
      this.applied = false;
    }
    if (reducedMotion) {
      for (const { mesh, index } of this.breath) mesh.morphTargetInfluences![index] = 0;
      return;
    }
    this.time += dt;
    const next = searching && Math.sin(this.time * .41) > -.25 ? this.alert ?? this.idle
      : this.forage && Math.sin(this.time * .72) > .92 ? this.forage : this.idle;
    if (next && next !== this.current) {
      next.reset().setEffectiveWeight(1).play();
      this.current?.crossFadeTo(next, .35, false);
      this.current = next;
    }
    if (this.accents.length && this.time >= this.nextAccent) {
      this.accents[this.accentIndex++ % this.accents.length].reset().play();
      this.nextAccent = this.time + 4.5 + Math.sin(this.time * 5) * 1.2;
    }
    this.mixer.update(dt);
    for (const { mesh, index } of this.breath) {
      mesh.morphTargetInfluences![index] = .22 + .17 * Math.sin(this.time * 2.25);
    }
    if (!this.head?.parent) return;
    this.attention += ((searching && Math.sin(this.time * .55) > -.4 ? 1 : 0) - this.attention) * (1 - Math.exp(-3 * dt));
    this.head.parent.worldToLocal(this.localCamera.copy(camera)).sub(this.head.position);
    const side = Math.sign(this.localCamera.x) || 1;
    const rigged = this.head instanceof THREE.Bone;
    const yaw = rigged ? Math.atan2(this.localCamera.x, this.localCamera.z)
      : Math.atan2(-this.localCamera.z * side, Math.abs(this.localCamera.x));
    this.rotation.set(Math.sin(this.time * 1.45) * .017,
      THREE.MathUtils.clamp(yaw, -.26, .26) * this.attention, Math.sin(this.time * 2.25) * .014);
    this.offset.setFromEuler(this.rotation);
    this.aim.slerp(this.offset, 1 - Math.exp(-6 * dt));
    this.head.quaternion.multiply(this.aim);
    this.applied = true;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }
}
