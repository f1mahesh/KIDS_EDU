import * as THREE from 'three';
import { createSky, LANE_WIDTH } from './scenery';

type Piece = [number, number, number, number, number, number, number, number?, number?];

function batch(shape: THREE.BufferGeometry, paint: THREE.Material, pieces: Piece[]) {
  const mesh = new THREE.InstancedMesh(shape, paint, pieces.length);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  pieces.forEach(([x, y, z, w, h, d, tint, angle = 0, tilt = 0], index) => {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(0, angle, tilt);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, color.setHex(tint));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export function createNatureScenery(world: THREE.Scene, jungle: boolean) {
  const sky = createSky(world);
  sky.material.uniforms.horizon.value.setHex(jungle ? 0xafd6ab : 0xffe6b5);
  sky.material.uniforms.upperSky.value.setHex(jungle ? 0x65ad9c : 0x79c8ee);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const crown = new THREE.IcosahedronGeometry(.5, 1);
  const trunk = new THREE.CylinderGeometry(.34, .5, 1, 8);
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 });
  const blocks: THREE.Group[] = [];
  const greens = jungle ? [0x226c51, 0x388756, 0x59a45b, 0x84bc62] : [0x77ae51, 0x93c85f, 0xb0d879, 0x60a768];
  let seed = 4127;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let block = 0; block < 5; block++) {
    const ground: Piece[] = [[0, -.49, -15, 90, .85, 30, greens[1]],
      [0, -.035, -15, 7.6, .11, 30, jungle ? 0x866341 : 0xc18a53]];
    const leaves: Piece[] = [];
    const wood: Piece[] = [];
    for (let row = 0; row < 10; row++) {
      const z = -row * 3 - 1.5;
      for (let lane = -1; lane <= 1; lane++) {
        ground.push([lane * LANE_WIDTH, .018, z, 2.22, .035, 2.96,
          (jungle ? [0xa98255, 0xb28b5d, 0xa27b50] : [0xd5a46d, 0xdcb078, 0xd0a06b])[(row + lane + 4 + block) % 3]]);
      }
      for (const side of [-1, 1]) {
        ground.push([side * 3.7, .035, z, .19, .08, 2.95, jungle ? 0x9da961 : 0xe7c58b]);
        for (let pebble = 0; pebble < 3; pebble++) {
          leaves.push([side * (3.25 + random() * .42), .04, z + (random() - .5) * 2.7,
            .10 + random() * .13, .055, .14, jungle ? 0x8b7656 : 0xb98d5d]);
        }
        for (let k = 0; k < 4; k++) {
          const x = side * (4.1 + random() * 2.7);
          const pz = z + (random() - .5) * 2.8;
          const h = .25 + random() * .6;
          leaves.push([x, h * .35, pz, .38 + random() * .4, h, .55, greens[k], random() * 6]);
          if (k % 2 === 0) leaves.push([x, h * .8, pz, .21, .21, .21, [0xffb95c, 0xf47da3, 0xffe482][(row + k) % 3]]);
        }
        const x = side * (8 + random() * 7);
        const fernX = side * (4.6 + random() * 2);
        for (let frond = -2; frond <= 2; frond++) {
          leaves.push([fernX + frond * .10, .31, z + .6, .16, .82 - Math.abs(frond) * .09, .23,
            greens[(row + 4 + frond) % 4], 0, -frond * .30]);
        }
        const height = jungle ? 6 + random() * 7 : 2.3 + random() * 2.8;
        wood.push([x, height / 2 - .2, z, jungle ? 1 : .48, height, jungle ? 1 : .48, 0x885b3d]);
        if (jungle) wood.push([x + side * .62, height * .68, z, .42, height * .38, .42, 0x885b3d, 0, -side * .42]);
        for (let lobe = 0; lobe < 4; lobe++) {
          const angle = lobe * Math.PI / 2 + random() * .4;
          const spread = jungle ? 1.8 : .7;
          leaves.push([x + Math.cos(angle) * spread, height + random() * .7, z + Math.sin(angle) * spread,
            jungle ? 4.4 : 2.25, jungle ? 2.7 : 1.9, jungle ? 4.1 : 2.2, greens[(row + lobe) % 4], angle]);
        }
        if (jungle) {
          for (let vine = 0; vine < 3; vine++) {
            const vx = x + (random() - .5) * 3;
            const vz = z + (random() - .5) * 3;
            ground.push([vx, height - 1.7, vz, .075, 3.6, .075, greens[0]]);
            leaves.push([vx, height - 3.35, vz, .45, .7, .45, greens[2]]);
          }
        }
      }
    }
    const group = new THREE.Group();
    const floor = batch(box, paint, ground);
    floor.receiveShadow = true;
    group.add(floor, batch(crown, paint, leaves), batch(trunk, paint, wood));
    world.add(group);
    blocks.push(group);
  }
  const hills: Piece[] = [];
  for (let i = 0; i < 46; i++) {
    const angle = i / 46 * Math.PI * 2;
    hills.push([Math.sin(angle) * 62, -8, Math.cos(angle) * 62 - 12, 18 + random() * 16,
      15 + random() * (jungle ? 30 : 12), 18 + random() * 13, greens[i % 4], angle]);
  }
  world.add(batch(crown, paint, hills));
  return (distance: number) => {
    blocks.forEach((block, index) => {
      const relative = (distance - index * 30 + 1200) % 150;
      block.position.z = relative > 41 ? relative - 150 : relative;
    });
  };
}
