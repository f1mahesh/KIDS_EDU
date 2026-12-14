import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { animals, asset, stopDistance } from './animals';

const cellLength = 10;

function clearSightline(x: number, z: number, clearance: number) {
  const side = Math.sign(x);
  return animals.some((animal, index) => side === animal.side &&
    Math.abs(z + stopDistance(index) + 1.75) < 2.65) ? x + side * clearance : x;
}

export async function surfaceTexture(file: string, color = false, x = 1, y = 1) {
  const texture = await new THREE.TextureLoader().loadAsync(asset(file));
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (x !== 1 || y !== 1) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(x, y);
  }
  texture.anisotropy = 4;
  return texture;
}

function leafCards(count: number, frond: boolean) {
  const position: number[] = [], uv: number[] = [], wind: number[] = [];
  const indices: number[] = [];
  const addLeaf = (base: THREE.Vector3, tip: THREE.Vector3, width: number, tile: number) => {
    const sideways = new THREE.Vector3().crossVectors(tip.clone().sub(base), THREE.Object3D.DEFAULT_UP)
      .normalize().multiplyScalar(width * .5);
    const middle = base.clone().lerp(tip, .48).add(new THREE.Vector3(0, width * .22, 0));
    const first = position.length / 3;
    for (const [point, u] of [[base, 0], [middle, .48], [tip, 1]] as const) {
      for (const v of [0, 1]) {
        const vertex = point.clone().addScaledVector(sideways, v ? 1 : -1);
        position.push(vertex.x, vertex.y, vertex.z);
        uv.push((tile % 2 + .007 + u * .986) / 2, 1 - (Math.floor(tile / 2) + .009 + v * .982) / 3);
        wind.push(Math.min(1, Math.hypot(point.x, point.y, point.z)));
      }
    }
    indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3,
      first + 2, first + 3, first + 4, first + 4, first + 3, first + 5);
  };

  for (let i = 0; i < count; i++) {
    const angle = i * 2.399963;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const length = .58 + (i % 4) * .14;
    if (frond) {
      for (let j = 1; j < 8; j++) {
        const t = j / 8;
        const width = Math.sin(t * Math.PI) * .30 + .035;
        const root = new THREE.Vector3(dx * t, Math.sin(t * 2.2) * .49 + .1, dz * t).multiplyScalar(length);
        for (const side of [-1, 1]) {
          const end = root.clone().add(new THREE.Vector3(dx * .13 + dz * width * side, -.07, dz * .13 - dx * width * side));
          addLeaf(root, end, width * .45, (i + j) % 6);
        }
      }
    } else {
      const root = new THREE.Vector3(dx * .11, .03 + (i % 3) * .12, dz * .11);
      const tip = new THREE.Vector3(dx * length, .32 + (i % 4) * .21, dz * length);
      addLeaf(root, tip, length * .59, i % 6);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('windWeight', new THREE.Float32BufferAttribute(wind, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function windMaterial(material: THREE.Material, time: { value: number }) {
  material.onBeforeCompile = shader => {
    shader.uniforms.safariWindTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float safariWindTime;\nattribute float windWeight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 origin = (modelMatrix * instanceMatrix[3]).xyz;
        float phase = dot(origin.xz, vec2(0.6, 0.35));
        float gust = sin(safariWindTime * 1.45 + phase);
        float flutter = sin(safariWindTime * 3.3 + phase * 1.7);
        float bend = windWeight * windWeight;
        transformed.x += bend * (0.048 * gust + 0.009 * flutter);
        transformed.z += bend * 0.023 * gust;`);
    if (material instanceof THREE.MeshStandardMaterial) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          float backlight = max(0.0, dot(-normal, directionalLights[0].direction));
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * (0.09 * backlight * backlight);
        #endif
        #include <opaque_fragment>`);
    }
  };
  material.customProgramCacheKey = () => 'safari-foliage-wind';
}

function trunkGeometry() {
  const parts = [new THREE.CylinderGeometry(.51, .87, 1, 9).translate(0, .5, 0)];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + .27;
    const root = new THREE.ConeGeometry(.41, .25, 5).scale(.54, 1, 1.38)
      .translate(0, .095, .64).rotateY(a);
    parts.push(root);
  }
  const result = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  return result;
}

export class Biome {
  private readonly foliage = new THREE.MeshStandardMaterial({
    color: 0x65784b, side: THREE.DoubleSide, roughness: .8,
  });
  private readonly bark = new THREE.MeshStandardMaterial({ color: 0x87765a, roughness: .94 });
  private readonly rock = new THREE.MeshStandardMaterial({ color: 0x7e705d, roughness: 1 });
  private readonly leavesDepth = new THREE.MeshDepthMaterial();
  private readonly time = { value: 0 };
  private readonly cells: Array<{ group: THREE.Group; canopy: THREE.InstancedMesh; center: number }> = [];
  private readonly pollen: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;

  constructor(scene: THREE.Scene) {
    windMaterial(this.foliage, this.time);
    windMaterial(this.leavesDepth, this.time);
    let seed = 143768;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const stump = trunkGeometry();
    const vine = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(.05, 0, -.07), new THREE.Vector3(-.21, .48, .09),
      new THREE.Vector3(.15, 1.2, .18), new THREE.Vector3(.03, 1.8, -.08),
      new THREE.Vector3(.21, 2.7, 0),
    ]), 14, .021, 5);
    const broad = leafCards(8, false), fern = leafCards(4, true), canopyCards = leafCards(10, false);
    const stone = new THREE.DodecahedronGeometry(1);
    const transform = new THREE.Object3D(), color = new THREE.Color();
    for (let cell = 0; cell < 8; cell++) {
      const group = new THREE.Group();
      const center = 3 - cell * cellLength;
      const batch = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
        const mesh = new THREE.InstancedMesh(geometry, material, count);
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      const trunks = batch(stump, this.bark, 12), branches = batch(stump, this.bark, 8);
      const vines = batch(vine, this.bark, 6);
      const canopy = batch(canopyCards, this.foliage, 38);
      const shrubs = batch(broad, this.foliage, 28), ferns = batch(fern, this.foliage, 15);
      const rocks = batch(stone, this.rock, 16);
      canopy.customDepthMaterial = this.leavesDepth;
      const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number,
        sx: number, sy: number, sz: number, tint: number, tilt = 0, roll = 0) => {
        transform.position.set(x, y, z);
        transform.rotation.set(tilt, random() * Math.PI * 2, roll);
        transform.scale.set(sx, sy, sz);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.setColorAt(i, color.setHex(tint).multiplyScalar(.78 + random() * .22));
      };
      for (let i = 0; i < trunks.count; i++) {
        const side = i % 2 ? -1 : 1;
        const trunkX = side * (2.7 + random() * 10), z = center - random() * cellLength;
        const x = clearSightline(trunkX, z, 2.7);
        const h = 4.4 + random() * 6, width = .22 + random() * .45;
        put(trunks, i, x, -.12, z, width, h, width, 0xe8d7bd, (random() - .5) * .14);
        for (let tier = 0; tier < 3; tier++) {
          const s = 1.6 + random() * 1.85;
          put(canopy, i * 3 + tier, x + (random() - .5) * 3, h - tier * .95, z + (random() - .5) * 3,
            s, .9 + random() * 1.9, s, tier === 0 ? 0xe7efd4 : 0xb8cca9, .18 * tier);
        }
        if (i < branches.count) {
          put(branches, i, x, 2.4 + random() * 3, z, width * .53, 2 + random() * 2, width * .53,
            0xd2c4a9, .62 + random() * .55, .21);
        }
        if (i < vines.count) {
          put(vines, i, x - side * .8, h - 2.6, z + .34, 1, 1.12, 1,
            0x989964, (random() - .5) * .11);
        }
      }
      for (let i = 36; i < canopy.count; i++) {
        put(canopy, i, (i - 36.5) * 2.8, 4.9 + random(), center - random() * cellLength,
          2.4, .95, 2.6, 0xdce3c9);
      }
      for (const plants of [shrubs, ferns]) {
        for (let i = 0; i < plants.count; i++) {
          const side = i % 2 ? 1 : -1;
          const x = side * (1.18 + random() * 4.2), size = .37 + random() * .87;
          const z = center - random() * cellLength;
          put(plants, i, clearSightline(x, z, 1.55), -.05, z, size, size, size,
            i % 3 ? 0xe5eabb : 0xb5d1a3, (random() - .5) * .16);
        }
      }
      for (let i = 0; i < rocks.count; i++) {
        const s = .045 + random() * .13;
        put(rocks, i, (random() - .5) * 10, -.014, center - random() * cellLength,
          s * 1.4, s * .45, s, i % 2 ? 0xcdc6b0 : 0xa09781, .13);
      }
      for (const object of group.children as THREE.InstancedMesh[]) {
        object.computeBoundingSphere();
        if (object.boundingSphere) object.boundingSphere.radius += .32;
      }
      scene.add(group);
      this.cells.push({ group, canopy, center: center - cellLength / 2 });
    }
    const motes = new Float32Array(144);
    for (let i = 0; i < motes.length; i += 3) {
      motes[i] = (random() - .5) * 12;
      motes[i + 1] = .4 + random() * 4;
      motes[i + 2] = -random() * 14;
    }
    const points = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motes, 3));
    this.pollen = new THREE.Points(points, new THREE.PointsMaterial({
      color: 0xe6d6a8, size: .022, transparent: true, opacity: .32, depthWrite: false,
    }));
    scene.add(this.pollen);
  }

  async load(ktx: KTX2Loader, signal: AbortSignal) {
    const leafMap = async (name: string, color = false) => {
      const texture = await ktx.loadAsync(asset(`jungle-leaves-${name}.ktx2`));
      texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.anisotropy = 4;
      return texture;
    };
    const results = await Promise.allSettled([
      leafMap('color', true), leafMap('mask'), leafMap('normal'), leafMap('roughness'),
      surfaceTexture('bark_brown_02.jpg', true, 1, 3),
    ]);
    const maps = results.map(result => result.status === 'fulfilled' ? result.value : null);
    if (signal.aborted) {
      maps.forEach(map => map?.dispose());
      return;
    }
    const [map, alphaMap, normalMap, roughnessMap, bark] = maps;
    Object.assign(this.foliage, { map, alphaMap, normalMap, roughnessMap, alphaTest: alphaMap ? .5 : 0 });
    this.foliage.color.setHex(map ? 0xdfeac7 : 0x587044);
    this.foliage.normalScale.set(.52, .52);
    this.foliage.needsUpdate = true;
    this.bark.map = bark;
    this.bark.needsUpdate = true;
  }

  update(distance: number, dt: number, reducedMotion: boolean, detail: boolean) {
    this.time.value += reducedMotion ? 0 : dt;
    this.pollen.visible = detail && !reducedMotion;
    this.pollen.position.set(Math.sin(this.time.value * .35) * .4, Math.cos(this.time.value * .49) * .22, -distance + 1);
    for (const { group, canopy, center } of this.cells) {
      const offset = center + distance;
      group.visible = offset < 11 && offset > (detail ? -39 : -28);
      canopy.castShadow = Math.abs(offset) < (detail ? 15 : 9);
    }
  }

  dispose() {
    this.leavesDepth.dispose();
  }
}
