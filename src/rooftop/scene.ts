import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSE_DISTANCE } from './course';
import { createScenery, LANE_WIDTH } from './scenery';
import { createNatureScenery } from './natureScenery';
import { butterflySpecies, type RunnerTheme } from './themes';

export type RooftopObject = {
  id: number;
  lane: number;
  distance: number;
  kind: 'seed' | 'planter' | 'arch' | 'hurdle';
  state: 'ready' | 'collected' | 'hit' | 'passed';
};

export type RooftopFrame = {
  distance: number;
  lane: number;
  duck: number;
  time: number;
  speed: number;
  objects: readonly RooftopObject[];
  impact: number;
  pickup: number;
  jump: number;
  ar: boolean;
  magnet: number;
};

const shades = {
  shell: 0x31a99e,
  mint: 0xc4f4df,
  dark: 0x233c52,
  coral: 0xef664d,
  orange: 0xf89443,
  cream: 0xffebc8,
  inner: 0x2f746f,
  gold: 0xffb63f,
  lightGold: 0xffe3a0,
  leaf: 0x3d9e67
};

class ArtKit {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly round = new RoundedBoxGeometry(1, 1, 1, 2, .135);
  readonly sphere = new THREE.SphereGeometry(.5, 14, 10);
  readonly drum = new THREE.CylinderGeometry(.5, .5, 1, 16);
  readonly crystal = new THREE.IcosahedronGeometry(.5, 0);
  readonly cone = new THREE.ConeGeometry(.5, 1, 12);
  readonly leaf = new THREE.IcosahedronGeometry(.5, 1);
  readonly ring = new THREE.TorusGeometry(.5, .056, 8, 28);
  readonly vertexPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67 });
  private readonly paints = new Map<number, THREE.MeshStandardMaterial>();

  paint(color: number) {
    let material = this.paints.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: .67 });
      this.paints.set(color, material);
    }
    return material;
  }

  mesh(parent: THREE.Group, shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number) {
    const part = new THREE.Mesh(shape, this.paint(color));
    part.position.set(x, y, z);
    part.scale.set(width, height, depth);
    parent.add(part);
    return part;
  }

  dispose() {
    for (const shape of [this.box, this.round, this.sphere, this.drum, this.crystal, this.cone, this.leaf, this.ring]) shape.dispose();
    for (const material of this.paints.values()) material.dispose();
    this.vertexPaint.dispose();
  }
}

function pivot(parent: THREE.Group, name: string, x = 0, y = 0, z = 0) {
  const joint = new THREE.Group();
  joint.name = name;
  joint.position.set(x, y, z);
  parent.add(joint);
  return joint;
}

function createCourier(kit: ArtKit, jungle = false) {
  const runner = new THREE.Group();
  const waist = pivot(runner, 'Suspension');
  const chest = pivot(waist, 'Torso', 0, .72);
  const head = pivot(chest, 'Head', 0, .64, -.065);
  const { round, sphere, drum, ring, leaf } = kit;
  kit.mesh(chest, round, shades.dark, 0, .035, 0, .61, .24, .45);
  kit.mesh(chest, round, shades.shell, 0, .29, 0, .76, .58, .53);
  kit.mesh(chest, round, shades.mint, 0, .36, -.267, .59, .24, .075);
  kit.mesh(chest, round, shades.orange, 0, .28, .263, .60, .49, .30);
  kit.mesh(chest, round, shades.cream, 0, .28, .422, .45, .36, .058);
  kit.mesh(chest, ring, shades.inner, 0, .28, .454, .24, .24, .24);
  kit.mesh(chest, leaf, shades.leaf, .015, .297, .472, .132, .16, .058).rotation.z = -.6;
  kit.mesh(chest, leaf, shades.shell, -.042, .27, .473, .075, .095, .05).rotation.z = .7;
  for (const side of [-1, 1]) {
    kit.mesh(chest, round, shades.inner, side * .327, .275, .253, .081, .41, .15);
    kit.mesh(chest, round, shades.dark, side * .23, .42, .369, .075, .20, .065);
    kit.mesh(chest, round, shades.lightGold, side * .25, .14, .413, .06, .045, .05);
  }
  if (jungle) {
    kit.mesh(chest, kit.round, 0xb17c42, .48, .29, .31, .075, .89, .075).rotation.z = -.28;
    kit.mesh(chest, kit.ring, shades.lightGold, .61, .76, .31, .43, .50, .43).rotation.z = -.28;
    for (const offset of [-.10, 0, .10]) {
      kit.mesh(chest, kit.sphere, shades.mint, .61 + offset, .76, .315, .016, .32, .025);
      kit.mesh(chest, kit.sphere, shades.mint, .61, .76 + offset, .315, .30, .016, .025);
    }
  }
  kit.mesh(head, drum, shades.dark, 0, .012, 0, .29, .13, .29);
  kit.mesh(head, round, shades.cream, 0, .283, 0, .82, .49, .60);
  kit.mesh(head, round, shades.shell, 0, .418, .035, .83, .25, .55);
  kit.mesh(head, round, shades.dark, 0, .29, -.306, .64, .24, .068);
  kit.mesh(head, round, shades.inner, .008, .292, .305, .38, .15, .06);
  const eyes = [];
  for (const side of [-1, 1]) {
    eyes.push(kit.mesh(head, round, shades.mint, side * .16, .306, -.345, .095, .082, .029));
    kit.mesh(head, round, shades.cream, side * .080, .291, .342, .080, .044, .024);
    kit.mesh(head, drum, shades.dark, side * .414, .275, .01, .25, .11, .25).rotation.z = Math.PI / 2;
    kit.mesh(head, drum, shades.coral, side * .476, .275, .01, .193, .083, .193).rotation.z = Math.PI / 2;
    kit.mesh(head, drum, shades.lightGold, side * .52, .275, .01, .08, .023, .08).rotation.z = Math.PI / 2;
  }
  const aerial = pivot(head, 'Antenna', -.25, .47, .08);
  kit.mesh(aerial, drum, shades.dark, 0, .13, 0, .032, .30, .032);
  kit.mesh(aerial, sphere, shades.gold, 0, .285, 0, .119, .119, .119);
  const arms = [-1, 1].map(side => {
    const arm = pivot(chest, 'Shoulder', side * .435, .475, .016);
    arm.rotation.z = side * .13;
    kit.mesh(arm, sphere, shades.dark, 0, 0, 0, .224, .225, .234);
    kit.mesh(arm, round, shades.shell, 0, -.147, 0, .19, .254, .216);
    const elbow = pivot(arm, 'Elbow', 0, -.254);
    kit.mesh(elbow, drum, shades.dark, 0, 0, 0, .159, .177, .159).rotation.z = Math.PI / 2;
    kit.mesh(elbow, round, shades.cream, 0, -.133, 0, .182, .231, .187);
    kit.mesh(elbow, round, shades.coral, 0, -.225, -.023, .17, .12, .19);
    return { arm, elbow };
  });
  const legs = [-1, 1].map(side => {
    const thigh = pivot(waist, 'Hip', side * .202, .72);
    kit.mesh(thigh, drum, shades.dark, 0, -.113, 0, .144, .245, .144);
    kit.mesh(thigh, round, shades.shell, 0, -.112, -.033, .212, .205, .191);
    const shin = pivot(thigh, 'Knee', 0, -.273);
    kit.mesh(shin, sphere, shades.coral, 0, 0, -.025, .177, .171, .166);
    kit.mesh(shin, round, shades.cream, 0, -.122, .006, .221, .24, .209);
    const foot = pivot(shin, 'Ankle', 0, -.23);
    kit.mesh(foot, round, shades.dark, 0, -.064, -.044, .295, .129, .35);
    kit.mesh(foot, round, shades.orange, 0, .002, -.069, .273, .133, .321);
    kit.mesh(foot, round, shades.lightGold, 0, -.027, .102, .199, .045, .02);
    return { thigh, shin, foot };
  });
  const joints: THREE.Group[] = [];
  runner.traverse(part => { if (part instanceof THREE.Group) joints.push(part); });
  for (const joint of joints) combineParts(joint, kit.vertexPaint, eyes, joint !== aerial);
  return { runner, waist, chest, head, aerial, arms, legs, eyes };
}

function createBunny(kit: ArtKit): ReturnType<typeof createCourier> {
  const runner = new THREE.Group();
  const waist = pivot(runner, 'Hips');
  const chest = pivot(waist, 'Torso', 0, .64);
  const head = pivot(chest, 'Head', 0, .53);
  const fur = 0xe8bc87, white = 0xffe6bd, pink = 0xe98783, coat = 0x4c9983;
  kit.mesh(chest, kit.sphere, coat, 0, .22, 0, .65, .72, .49);
  kit.mesh(chest, kit.sphere, white, 0, .23, -.22, .36, .47, .12);
  kit.mesh(chest, kit.round, shades.orange, 0, .24, .25, .45, .47, .23);
  kit.mesh(waist, kit.sphere, fur, 0, .47, .25, .29, .29, .29);
  kit.mesh(head, kit.sphere, fur, 0, .26, 0, .79, .66, .67);
  kit.mesh(head, kit.sphere, white, 0, .16, -.29, .49, .28, .23);
  kit.mesh(head, kit.sphere, pink, 0, .23, -.406, .14, .11, .11);
  const eyes = [-1, 1].map(side => kit.mesh(head, kit.sphere, shades.dark, side * .18, .32, -.283, .13, .082, .11));
  const aerial = pivot(head, 'Ears', 0, .51, .025);
  for (const side of [-1, 1]) {
    const ear = pivot(aerial, 'Ear', side * .13, 0, 0);
    ear.rotation.z = -side * .20;
    kit.mesh(ear, kit.sphere, fur, 0, .34, 0, .21, .78, .20);
    kit.mesh(ear, kit.sphere, pink, 0, .35, -.084, .11, .58, .05);
  }
  const arms = [-1, 1].map(side => {
    const arm = pivot(chest, 'Shoulder', side * .32, .37, 0);
    kit.mesh(arm, kit.sphere, fur, 0, -.12, 0, .19, .35, .19);
    const elbow = pivot(arm, 'Elbow', 0, -.25);
    kit.mesh(elbow, kit.sphere, white, 0, -.12, 0, .18, .29, .18);
    return { arm, elbow };
  });
  const legs = [-1, 1].map(side => {
    const thigh = pivot(waist, 'Hip', side * .17, .60);
    kit.mesh(thigh, kit.sphere, fur, 0, -.13, 0, .25, .36, .25);
    const shin = pivot(thigh, 'Knee', 0, -.26);
    kit.mesh(shin, kit.sphere, fur, 0, -.12, 0, .18, .29, .18);
    const foot = pivot(shin, 'Ankle', 0, -.22);
    kit.mesh(foot, kit.sphere, white, 0, -.035, -.075, .21, .16, .39);
    return { thigh, shin, foot };
  });
  return { runner, waist, chest, head, aerial, arms, legs, eyes };
}

function combineParts(assembly: THREE.Group, paint: THREE.Material, keep: readonly THREE.Mesh[] = [], shadow = false) {
  const parts = assembly.children.filter((part): part is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> =>
    part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial && !keep.includes(part));
  if (!parts.length) return assembly;
  const pieces = parts.map(part => {
    part.updateMatrix();
    const geometry = (part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone())
      .applyMatrix4(part.matrix);
    const color = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let index = 0; index < color.length; index += 3) part.material.color.toArray(color, index);
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    return geometry;
  });
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (merged) {
    assembly.remove(...parts);
    const model = new THREE.Mesh(merged, paint);
    model.castShadow = shadow;
    assembly.add(model);
  }
  return assembly;
}

function createCourseArt(kit: ArtKit, theme: RunnerTheme) {
  let arch = new THREE.Group();
  const { box, round, sphere, leaf, crystal, ring } = kit;
  for (const side of [-1, 1]) {
    const x = side * .901;
    kit.mesh(arch, round, shades.dark, x, .13, 0, .31, .25, .52);
    kit.mesh(arch, round, shades.coral, x, .76, 0, .23, 1.45, .35);
    kit.mesh(arch, box, shades.cream, x, .53, .184, .219, .14, .025);
    kit.mesh(arch, box, shades.cream, x, .78, .184, .219, .14, .025);
    kit.mesh(arch, round, shades.lightGold, x, 1.67, 0, .18, .11, .2);
  }
  kit.mesh(arch, round, shades.coral, 0, 1.461, 0, 2.05, .339, .42);
  kit.mesh(arch, round, shades.dark, 0, 1.468, .232, 1.47, .236, .082);
  for (const x of [-.46, 0, .46]) {
    kit.mesh(arch, box, shades.lightGold, x - .051, 1.47, .282, .135, .045, .017).rotation.z = -.59;
    kit.mesh(arch, box, shades.lightGold, x + .051, 1.47, .282, .135, .045, .017).rotation.z = .59;
  }
  if (theme !== 'rooftop') {
    arch = new THREE.Group();
    const wood = theme === 'jungle' ? 0x735037 : 0xb47d48;
    for (const side of [-1, 1]) {
      kit.mesh(arch, round, wood, side * .9, .79, 0, .23, 1.58, .30);
      for (let i = 0; i < 4; i++) {
        kit.mesh(arch, leaf, i % 2 ? 0x65ad52 : 0x398653, side * (.89 + .08 * Math.sin(i * 2)),
          .32 + i * .37, .11, .24, .38, .21).rotation.z = side * .5;
      }
    }
    kit.mesh(arch, round, wood, 0, 1.48, 0, 2.04, .30, .38);
    for (let i = 0; i < 7; i++) {
      kit.mesh(arch, leaf, i % 2 ? 0x65ad52 : 0x398653, (i - 3) * .27, 1.65, .04, .34, .22, .32);
    }
  }
  const planter = new THREE.Group();
  kit.mesh(planter, round, shades.dark, 0, .11, 0, 1.56, .21, 1.13);
  kit.mesh(planter, round, shades.coral, 0, .4, 0, 1.57, .61, 1.13);
  kit.mesh(planter, round, shades.orange, 0, .675, 0, 1.69, .112, 1.21);
  kit.mesh(planter, round, shades.dark, 0, .725, 0, 1.41, .042, .93);
  kit.mesh(planter, round, shades.cream, 0, .39, .588, .40, .20, .065);
  kit.mesh(planter, box, shades.coral, 0, .39, .628, .134, .035, .025).rotation.z = Math.PI / 4;
  kit.mesh(planter, box, shades.coral, 0, .39, .628, .134, .035, .025).rotation.z = -Math.PI / 4;
  for (const x of [-.56, -.28, .01, .31, .61]) {
    const plant = kit.mesh(planter, leaf, x < 0 ? shades.leaf : shades.inner, x, .9 + .1 * Math.cos(x * 4), 0,
      .41, .54, .47);
    plant.rotation.z = x * -.63;
    kit.mesh(planter, leaf, shades.shell, x - .09, .89, .2, .32, .42, .30).rotation.z = -.58;
    kit.mesh(planter, sphere, shades.coral, x, 1.11, -.02, .163, .14, .16);
  }

  const seed = new THREE.Group();
  kit.mesh(seed, ring, shades.lightGold, 0, 0, 0, 1.08, 1.08, 1.08);
  kit.mesh(seed, ring, shades.gold, 0, 0, 0, .93, .93, .93);
  const kernel = kit.mesh(seed, crystal, shades.gold, 0, -.075, 0, .57, .66, .34);
  kernel.rotation.z = -.37;
  kit.mesh(seed, leaf, shades.cream, -.03, -.024, .14, .135, .38, .075).rotation.z = -.50;
  kit.mesh(seed, leaf, shades.mint, .135, .187, .029, .302, .177, .112).rotation.z = .37;
  kit.mesh(seed, crystal, shades.lightGold, .425, .456, .06, .16, .23, .085);
  const hurdle = new THREE.Group();
  for (const side of [-1, 1]) {
    kit.mesh(hurdle, round, 0x765139, side * .70, .36, 0, .17, .72, .25);
    kit.mesh(hurdle, sphere, 0xf2c46e, side * .70, .76, 0, .21, .19, .21);
  }
  kit.mesh(hurdle, round, theme === 'jungle' ? 0x805235 : 0xc27c40, 0, .46, 0, 1.62, .25, .26);
  for (const x of [-.45, 0, .45]) kit.mesh(hurdle, leaf, 0x61a24e, x, .60, .02, .22, .22, .20);

  const collectible = theme === 'bunny' ? new THREE.Group() : theme === 'jungle' ? new THREE.Group() : seed;
  if (theme === 'bunny') {
    kit.mesh(collectible, kit.cone, 0xf58831, 0, -.08, 0, .47, .76, .43).rotation.z = Math.PI;
    for (const side of [-1, 0, 1]) {
      kit.mesh(collectible, leaf, 0x61b952, side * .12, .35, 0, .18, .38, .16).rotation.z = -side * .43;
    }
    for (const y of [-.20, .02]) kit.mesh(collectible, round, 0xd66b27, .04, y, .15, .16, .034, .035);
  } else if (theme === 'jungle') {
    for (const species of butterflySpecies) {
      const butterfly = new THREE.Group();
      collectible.add(butterfly);
      kit.mesh(butterfly, sphere, shades.dark, 0, 0, 0, .12, .53, .14);
      const glassPaint = species.name === 'Glasswing' ? new THREE.MeshStandardMaterial({
        color: species.primary, transparent: true, opacity: .48, roughness: .25, side: THREE.DoubleSide
      }) : undefined;
      for (const side of [-1, 1]) {
        const wing = pivot(butterfly, 'Wing', side * .045, 0, 0);
        if (glassPaint) {
          for (const [x, y, w, h] of [[.26, .17, .52, .50], [.22, -.18, .39, .33]]) {
            kit.mesh(wing, ring, species.accent, side * x, y, 0, w, h, .32).rotation.z = -side * .3;
            const pane = new THREE.Mesh(sphere, glassPaint);
            pane.position.set(side * x, y, .01);
            pane.scale.set(w * .82, h * .82, .06);
            pane.rotation.z = -side * .3;
            wing.add(pane);
          }
        } else {
          const spread = species.name === 'Blue morpho' ? 1.13 : 1;
          kit.mesh(wing, leaf, species.accent, side * .26, .17, 0, .53 * spread, .52, .10).rotation.z = -side * .38;
          kit.mesh(wing, leaf, species.primary, side * .26, .19, .045, .43 * spread, .42, .075).rotation.z = -side * .38;
          kit.mesh(wing, leaf, species.accent, side * .23, -.18, 0, .39, .34, .09);
          kit.mesh(wing, leaf, species.primary, side * .23, -.17, .045, .29, .25, .06);
          if (species.name === 'Monarch') {
            for (const angle of [-.55, .12, .65]) {
              kit.mesh(wing, sphere, species.accent, side * .25, .16, .086, .025, .31, .025).rotation.z = side * angle;
            }
          }
          if (species.name === 'Swallowtail') {
            kit.mesh(wing, leaf, species.accent, side * .27, -.36, 0, .12, .27, .07).rotation.z = side * .32;
            kit.mesh(wing, sphere, shades.coral, side * .27, -.27, .08, .08, .08, .035);
          }
          for (const y of [.10, .27]) kit.mesh(wing, sphere, shades.cream, side * .40, y, .085, .065, .065, .035);
        }
      }
    }
  }
  return {
    arch: combineParts(arch, kit.vertexPaint),
    planter: combineParts(planter, kit.vertexPaint),
    seed: theme === 'jungle' ? collectible : combineParts(collectible, kit.vertexPaint),
    hurdle: combineParts(hurdle, kit.vertexPaint)
  };
}

function createDeliveryHub(kit: ArtKit) {
  const hub = new THREE.Group();
  const { box, round, leaf, ring } = kit;
  const glass = 0x7bc3be;
  const frame = 0xffd1aa;
  kit.mesh(hub, round, shades.lightGold, 0, .064, .16, 7.65, .086, .34);
  kit.mesh(hub, round, shades.cream, 0, .057, -.13, 7.65, .07, .091);
  kit.mesh(hub, box, shades.inner, 0, 3.54, -.74, 7.72, .68, 1.6);
  kit.mesh(hub, round, shades.shell, 0, 3.19, .01, 7.87, .51, .40);
  kit.mesh(hub, round, shades.dark, 0, 3.255, .266, 3.29, .64, .22);
  kit.mesh(hub, round, shades.cream, 0, 3.255, .396, 3.06, .49, .09);
  kit.mesh(hub, ring, shades.inner, 0, 3.28, .468, .35, .35, .35);
  kit.mesh(hub, leaf, shades.leaf, .046, 3.31, .50, .153, .197, .071).rotation.z = -.63;
  kit.mesh(hub, leaf, shades.shell, -.054, 3.262, .497, .106, .143, .063).rotation.z = .57;
  for (const side of [-1, 1]) {
    kit.mesh(hub, round, shades.dark, side * 3.94, .24, -.59, .55, .47, 1.76);
    kit.mesh(hub, round, shades.shell, side * 3.94, 1.69, -.60, .39, 3.16, 1.48);
    kit.mesh(hub, round, frame, side * 3.927, 1.71, .158, .27, 2.65, .09);
    kit.mesh(hub, round, shades.lightGold, side * 1.02, 3.25, .458, .10, .10, .056);
    kit.mesh(hub, box, glass, side * 1.87, 3.77, -.72, 3.8, .18, 1.68).rotation.z = -side * .24;
    kit.mesh(hub, box, frame, side * 1.86, 3.79, .107, 3.8, .085, .10).rotation.z = -side * .24;
    for (let rafter = 1; rafter <= 4; rafter++) {
      const x = rafter * .77;
      kit.mesh(hub, box, shades.cream, side * x, 4.229 - x * .243, -.69, .041, .042, 1.7);
    }
    kit.mesh(hub, round, shades.coral, side * 4.65, .28, -.24, 1.02, .50, 1.91);
    kit.mesh(hub, round, shades.cream, side * 4.65, .496, -.24, 1.09, .09, 2.03);
    for (let bloom = 0; bloom < 8; bloom++) {
      const x = side * (4.58 + .22 * Math.sin(bloom * 2.53));
      const z = (bloom - 4) * .22;
      kit.mesh(hub, leaf, bloom % 2 ? shades.leaf : shades.shell, x, .8, z, .41, .54, .39);
      kit.mesh(hub, leaf, bloom % 2 ? shades.gold : shades.coral, x, 1.02, z, .19, .18, .19);
    }
  }
  return combineParts(hub, kit.vertexPaint);
}

function createNatureFinish(kit: ArtKit, jungle: boolean) {
  const hub = new THREE.Group();
  const earth = jungle ? 0x36794e : 0x9c693d;
  kit.mesh(hub, kit.sphere, earth, 0, -.05, -2, 12, 7, 7);
  kit.mesh(hub, kit.sphere, shades.dark, 0, 1.05, .65, 2.7, 2.7, .40);
  kit.mesh(hub, kit.ring, jungle ? 0x8dc95f : 0xe0ae63, 0, 1.06, .83, 3, 3, 3);
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.4;
    const x = Math.cos(angle) * (2.4 + (i % 4) * .72);
    const y = 1.7 + (i % 4) * .46;
    kit.mesh(hub, kit.leaf, i % 2 ? shades.leaf : 0x84b950, x, y, .2, 1, .65, .8);
    kit.mesh(hub, kit.sphere, i % 2 ? shades.gold : shades.coral, x, y + .25, .5, .24, .24, .24);
  }
  return combineParts(hub, kit.vertexPaint);
}

function createShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const draw = canvas.getContext('2d')!;
  const gradient = draw.createRadialGradient(32, 32, 3, 32, 32, 31);
  gradient.addColorStop(0, '#182438b9');
  gradient.addColorStop(.42, '#18243879');
  gradient.addColorStop(1, '#18243800');
  draw.fillStyle = gradient;
  draw.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.36), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false
  }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = .039;
  return blob;
}

export class RooftopScene {
  private readonly scene = new THREE.Scene();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(51, 1, .12, 210);
  private readonly kit = new ArtKit();
  private readonly courier: ReturnType<typeof createCourier>;
  private readonly courseArt: ReturnType<typeof createCourseArt>;
  private readonly deliveryHub: THREE.Group;
  private readonly activeObjects = new Map<number, { kind: RooftopObject['kind']; model: THREE.Group }>();
  private readonly pool: Record<RooftopObject['kind'], THREE.Group[]> = { seed: [], planter: [], arch: [], hurdle: [] };
  private readonly animateScenery: (distance: number, time: number) => void;
  private readonly contact = createShadow();
  private readonly sparkles = new THREE.Group();
  private readonly ripple: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly visibleIds = new Set<number>();
  private readonly resizeObserver: ResizeObserver;
  private readonly sky?: THREE.Object3D;
  private lastLane = 0;
  private lean = 0;
  private ready = false;
  private lastFrame?: RooftopFrame;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly theme: RunnerTheme = 'rooftop') {
    this.courier = theme === 'bunny' ? createBunny(this.kit) : createCourier(this.kit, theme === 'jungle');
    this.courseArt = createCourseArt(this.kit, theme);
    this.deliveryHub = theme === 'rooftop' ? createDeliveryHub(this.kit) : createNatureFinish(this.kit, theme === 'jungle');
    this.animateScenery = theme === 'rooftop' ? createScenery(this.scene) : createNatureScenery(this.scene, theme === 'jungle');
    this.sky = this.scene.children.find(child => child instanceof THREE.Mesh && child.material instanceof THREE.ShaderMaterial);
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.07;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(theme === 'jungle' ? 0x98c8a0 : theme === 'bunny' ? 0xd5e6ad : 0xf3d6c7, 37, 101);
    this.scene.add(new THREE.HemisphereLight(0xfff3dd, 0x89bed4, 2.18));
    const sunlight = new THREE.DirectionalLight(0xffdec0, 2.1);
    sunlight.position.set(-8, 13, -8);
    sunlight.target.position.set(0, 0, -6);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.shadow.camera.left = -8;
    sunlight.shadow.camera.right = 8;
    sunlight.shadow.camera.top = 12;
    sunlight.shadow.camera.bottom = -11;
    sunlight.shadow.camera.near = .5;
    sunlight.shadow.camera.far = 29;
    sunlight.shadow.normalBias = .075;
    const rim = new THREE.DirectionalLight(0xbbdcff, .64);
    rim.position.set(6, 5, 4);
    this.scene.add(sunlight, sunlight.target, rim, this.courier.runner, this.contact, this.deliveryHub);
    this.ripple = new THREE.Mesh(new THREE.TorusGeometry(1, .025, 6, 36), new THREE.MeshBasicMaterial({
      color: shades.lightGold, transparent: true, opacity: 0, depthWrite: false
    }));
    this.ripple.rotation.x = -Math.PI / 2;
    this.scene.add(this.ripple, this.sparkles);
    for (let index = 0; index < 8; index++) {
      this.kit.mesh(this.sparkles, this.kit.crystal, index % 2 ? shades.lightGold : shades.mint,
        0, 0, 0, .11, .18, .11);
    }
    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      if (this.lastFrame) this.render(this.lastFrame);
    });
    this.resizeObserver.observe(this.canvas);
    this.resize();
  }

  private resize() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.ready = width > 0 && height > 0;
    if (!this.ready) return;
    this.camera.aspect = width / height;
    this.camera.fov = this.camera.aspect < .85
      ? THREE.MathUtils.clamp(58 + (.52 - this.camera.aspect) * 40, 58, 70)
      : 49;
    this.camera.updateProjectionMatrix();
    const scale = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.3 : 1.5, 2120 / width, 1440 / height);
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(width, height, false);
  }

  render(frame: RooftopFrame) {
    this.lastFrame = frame;
    if (!this.ready) return;
    const { time, lane, distance, duck, impact, pickup, jump } = frame;
    if (this.sky) this.sky.visible = !frame.ar;
    const run = frame.speed > .03;
    const home = !run && distance >= COURSE_DISTANCE - .001;
    const stride = distance * 4.48;
    const lean = this.reduceMotion ? 0 : (lane - this.lastLane) * 4;
    this.lean = THREE.MathUtils.lerp(this.lean, THREE.MathUtils.clamp(lean, -.33, .33), .32);
    this.lastLane = lane;
    const runnerX = lane * LANE_WIDTH;
    const { runner, waist, chest, head, arms, legs, aerial, eyes } = this.courier;
    runner.position.set(runnerX, jump * 1.16, 0);
    runner.rotation.z = -this.lean - (this.reduceMotion ? 0 : impact * Math.sin(time * 23) * .09);
    runner.rotation.y = home ? -2.49 : this.lean * .73;
    waist.position.y = (run ? .029 * Math.sin(stride * 2) : Math.sin(time * 2.8) * .014) - duck * .33;
    chest.position.z = -duck * .145;
    chest.rotation.x = -.055 - duck * .46 + (run ? Math.sin(stride) * .035 : 0);
    head.rotation.x = duck * .25;
    head.rotation.y = (run ? 0 : -.31) + this.lean * .26;
    aerial.rotation.z = -.15 + Math.sin(run ? stride : time * 2) * (run ? .13 : .06) + this.lean;
    const blink = time % 4.2 < .11 ? .22 : 1;
    for (const eye of eyes) eye.scale.y = .082 * blink;
    for (let i = 0; i < legs.length; i++) {
      const phase = stride + i * Math.PI;
      const swing = run ? Math.sin(phase) : 0;
      const { thigh, shin, foot } = legs[i];
      thigh.rotation.x = swing * (.66 - duck * .32) - duck * .71;
      shin.rotation.x = Math.max(0, -swing) * .84 + duck * 1.15;
      foot.rotation.x = (run ? Math.cos(phase) * .22 : 0) - duck * .41;
      arms[i].arm.rotation.x = -swing * .63 - duck * .57;
      arms[i].elbow.rotation.x = -.26 - Math.max(0, swing) * .42 - duck * .25;
    }
    arms[1].arm.rotation.z = home ? 2.49 + (this.reduceMotion ? 0 : Math.sin(time * 6) * .19) : .13;
    if (home) arms[1].elbow.rotation.x = -.47;
    this.contact.position.x = runnerX;
    this.contact.scale.setScalar(1 - jump * .23);
    const portrait = this.camera.aspect < .85;
    this.camera.position.set(portrait ? lane * 1.44 : lane * .67 + .34, portrait ? 4.24 : 4.31, portrait ? 8.15 : 7.02);
    this.camera.lookAt(lane * (portrait ? .88 : .26), portrait ? 1.13 : .85, -11.5);
    this.animateScenery(distance, time);
    this.deliveryHub.visible = distance > COURSE_DISTANCE - 67;
    this.deliveryHub.position.z = distance - COURSE_DISTANCE - 2.5;
    this.renderObjects(frame);
    this.renderFeedback(pickup, impact, runnerX, frame.magnet);
    this.renderer.render(this.scene, this.camera);
  }

  private renderObjects(frame: RooftopFrame) {
    const shown = this.visibleIds;
    shown.clear();
    for (const obstacle of frame.objects) {
      const z = frame.distance - obstacle.distance;
      if (z > 6 || z < -70 || (obstacle.kind === 'seed' && obstacle.state !== 'ready')) continue;
      let active = this.activeObjects.get(obstacle.id);
      if (active && active.kind !== obstacle.kind) {
        this.releaseObject(obstacle.id, active);
        active = undefined;
      }
      if (!active) {
        const model = this.pool[obstacle.kind].pop() ?? this.courseArt[obstacle.kind].clone();
        if (!model.parent) this.scene.add(model);
        model.visible = true;
        active = { kind: obstacle.kind, model };
        this.activeObjects.set(obstacle.id, active);
      }
      shown.add(obstacle.id);
      const model = active.model;
      model.position.set(obstacle.lane * LANE_WIDTH, 0, z);
      if (obstacle.kind === 'seed') {
        model.position.y = 1.16 + Math.sin(frame.time * 3.9 + obstacle.distance * .23) * .15;
        model.rotation.y = this.reduceMotion ? .17 : Math.sin(frame.time * 2.9 + obstacle.distance * .17) * .74;
        model.rotation.z = Math.sin(frame.time * 2.3 + obstacle.distance * .13) * .16;
        if (this.theme === 'jungle') {
          model.rotation.y = 0;
          model.children.forEach((butterfly, index) => {
            butterfly.visible = index === obstacle.id % butterflySpecies.length;
            if (butterfly.visible && !this.reduceMotion) {
              butterfly.children.forEach(wing => {
                if (wing.name === 'Wing') wing.rotation.y = Math.sign(wing.position.x) * Math.sin(frame.time * 19 + obstacle.id) * .75;
              });
            }
          });
        }
      } else {
        const collision = obstacle.state === 'hit' ? Math.max(0, 1 - z / 3.9) : 0;
        model.rotation.x = (this.reduceMotion ? 0 : collision) * .13;
        model.rotation.z = (this.reduceMotion ? 0 : collision) * Math.sin(z * 3) * .12;
        for (const part of model.children) part.castShadow = z > -23 && z < 4;
      }
    }
    for (const [id, active] of this.activeObjects) {
      if (!shown.has(id)) this.releaseObject(id, active);
    }
  }

  private releaseObject(id: number, active: { kind: RooftopObject['kind']; model: THREE.Group }) {
    this.activeObjects.delete(id);
    active.model.visible = false;
    this.pool[active.kind].push(active.model);
  }

  private renderFeedback(pickup: number, impact: number, runnerX: number, magnet: number) {
    const lifetime = Math.max(pickup, impact);
    this.ripple.visible = lifetime > 0 || magnet > 0;
    this.sparkles.visible = pickup > 0 && !this.reduceMotion;
    if (this.ripple.visible) {
      this.ripple.position.set(runnerX, .056, 0);
      this.ripple.material.color.setHex(lifetime === 0 ? shades.mint : pickup >= impact ? shades.lightGold : shades.coral);
      this.ripple.material.opacity = lifetime > 0 ? lifetime * .76 : .4;
      this.ripple.scale.setScalar(lifetime === 0 ? 1.35 : this.reduceMotion ? 1 : 1.8 - lifetime);
    }
    if (this.sparkles.visible) {
      for (const [index, sparkle] of this.sparkles.children.entries()) {
        const angle = index * Math.PI * .25;
        const radius = .66 + (1 - pickup) * 1.28;
        sparkle.position.set(runnerX + Math.cos(angle) * radius, .78 + (1 - pickup) * (.9 + index * .08),
          Math.sin(angle) * radius);
        sparkle.scale.set(.10 * pickup, .18 * pickup, .10 * pickup);
        sparkle.rotation.set(angle, angle, pickup * 3);
      }
    }
  }

  get diagnostics() {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: this.renderer.getPixelRatio()
    };
  }

  dispose() {
    this.resizeObserver.disconnect();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      geometries.add(part.geometry);
      for (const material of Array.isArray(part.material) ? part.material : [part.material]) materials.add(material);
      if (part instanceof THREE.InstancedMesh) part.dispose();
    });
    for (const art of Object.values(this.courseArt)) {
      art.traverse(part => {
        if (part instanceof THREE.Mesh) {
          geometries.add(part.geometry);
          if (!Array.isArray(part.material)) materials.add(part.material);
        }
      });
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.contact.material.map?.dispose();
    this.kit.dispose();
    this.renderer.dispose();
  }
}
