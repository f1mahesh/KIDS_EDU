import * as THREE from 'three';

export const LANE_WIDTH = 2.28;
const BLOCK_LENGTH = 30;
const BLOCK_COUNT = 5;

type Paint = [x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number];

function createBatch(geometry: THREE.BufferGeometry, material: THREE.Material, details: Paint[]) {
  const batch = new THREE.InstancedMesh(geometry, material, details.length);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const [index, [x, y, z, w, h, d, color, angle = 0]] of details.entries()) {
    item.position.set(x, y, z);
    item.scale.set(w, h, d);
    item.rotation.set(0, 0, angle);
    item.updateMatrix();
    batch.setMatrixAt(index, item.matrix);
    batch.setColorAt(index, tint.setHex(color));
  }
  batch.instanceMatrix.needsUpdate = true;
  batch.computeBoundingSphere();
  return batch;
}

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildTerrace(index: number, box: THREE.BufferGeometry, leaf: THREE.BufferGeometry, material: THREE.Material) {
  const rectangles: Paint[] = [];
  const plants: Paint[] = [];
  const random = randomSequence(59 + index * 654);
  const deck = 0x5f8caf;
  const gutter = 0xf8d7ae;
  const terracotta = 0xe98c72;
  const rails = 0x438b88;
  const paleMint = 0xffedc9;
  const soil = 0x644558;
  const green = [0x2b836f, 0x58ac78, 0xa5cf62, 0x3a9277];
  const blooms = [0xffbd59, 0xf79973, 0xe9516e, 0xf8eabd];
  rectangles.push([0, -.47, -15, 11.5, .83, 30, terracotta]);
  rectangles.push([0, -.07, -15, 8.05, .15, 30, deck]);
  for (let row = 0; row < 10; row++) {
    for (let lane = -1; lane <= 1; lane++) {
      const tileColor = (row + lane + index) % 3 === 0 ? 0x6f99b7 : 0x658fad;
      rectangles.push([lane * LANE_WIDTH, .008, -row * 3 - 1.5, 2.2, .035, 2.95, tileColor]);
    }
    for (const x of [-1.14, 1.14]) {
      rectangles.push([x, .031, -row * 3 - 1.5, .046, .012, 1.16, 0xadced6]);
    }
  }
  for (const side of [-1, 1]) {
    rectangles.push([side * 3.82, .018, -15, .46, .08, 30, gutter]);
    rectangles.push([side * 5.56, .24, -15, .24, .52, 30, terracotta]);
    rectangles.push([side * 5.58, .53, -15, .38, .11, 30, gutter]);
    rectangles.push([side * 5.52, .92, -15, .085, .1, 30, rails]);
    for (let row = 0; row < 10; row++) {
      const z = -row * 3 - 1.3;
      rectangles.push([side * 5.5, .72, z, .10, .46, .10, rails]);
      rectangles.push([side * 4.49, .006, z, .76, .05, 2.85, (row + index) % 2 ? 0xe7a083 : 0xf2b196]);
      if (row % 3 === 1) {
        rectangles.push([side * 4.63, .62, z + .18, .09, 1.22, .09, rails]);
        rectangles.push([side * 4.63, 1.25, z + .18, .35, .1, .28, rails]);
        rectangles.push([side * 4.63, 1.33, z + .18, .27, .11, .23, paleMint]);
        rectangles.push([side * 4.63, 1.42, z + .18, .35, .08, .28, terracotta]);
        continue;
      }
      const x = side * 4.73;
      rectangles.push([x, .24, z, .89, .46, 2.04, row % 2 ? rails : terracotta]);
      rectangles.push([x, .44, z, .98, .12, 2.14, gutter]);
      rectangles.push([x, .516, z, .80, .035, 1.95, soil]);
      for (let branch = 0; branch < 5; branch++) {
        const plantX = x + (random() - .5) * .56;
        const plantZ = z + (branch - 2) * .35 + (random() - .5) * .22;
        const plantY = .61 + random() * .34;
        const tint = green[(branch + row + index) % green.length];
        plants.push([plantX, plantY, plantZ, .31, .32 + random() * .4, .33, tint, (random() - .5) * 1.1]);
        plants.push([plantX + .14 * side, plantY + .08, plantZ + .07, .20, .29, .20, tint, -.63 * side]);
        if (branch % 2 === 0) {
          plants.push([plantX, plantY + .23, plantZ, .17, .16, .17, blooms[(row + branch + index) % blooms.length]]);
        }
      }
      if ((row + index) % 5 === 0) {
        rectangles.push([x + .12 * side, 1.1, z - .24, .11, 1.16, .11, 0x9a6f61]);
        for (let crown = 0; crown < 6; crown++) {
          const angle = crown * Math.PI / 3;
          plants.push([x + Math.sin(angle) * .37, 1.83 + random() * .4, z - .24 + Math.cos(angle) * .33,
            .61, .67, .61, green[crown % green.length], angle]);
        }
      }
    }
  }

  const facades = [0xc88d9f, 0xe4ac8c, 0x829dba, 0x829ba6, 0xb09ab7, 0xc5b5ce, 0xddbd9c];
  const trim = [0xf6cbb1, 0xf2c5a4, 0xadced5, 0xb8d9cf, 0xdec4d3, 0xe9d3cf, 0xefcead];
  const panes = [0x527b9b, 0x7092af, 0x88adbf, 0xfcd4a1];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      const far = row > 2;
      const x = side * ((far ? 19 : 10) + random() * 4.5);
      const z = -((row % 3) * 10 + (far ? 8 : 4)) + (random() - .5) * 4;
      const top = (far ? 7 : 1) + random() * (far ? 10 : 7);
      const width = 3.6 + random() * 2.7;
      const depth = 4.8 + random() * 2.5;
      const skin = (index * 3 + row * 5 + (side + 1)) % facades.length;
      const body = facades[skin];
      const cornice = trim[skin];
      rectangles.push([x, (top - 12) / 2, z, width, top + 12, depth, body]);
      rectangles.push([x, top + .06, z, width + .29, .27, depth + .29, cornice]);
      rectangles.push([x, top + .34, z - .3, width * .76, .44, depth * .69, body]);
      rectangles.push([x + .33, top + .74, z + .33, .93, .69, 1.22, cornice]);
      rectangles.push([x + .32, top + 1.16, z + .33, 1.14, .16, 1.4, body]);
      if ((index + row) % 3 === 0) {
        rectangles.push([x - .62, top + 1.07, z - .4, .62, 1.22, .62, rails]);
        rectangles.push([x - .62, top + 1.76, z - .4, .74, .19, .74, cornice]);
        rectangles.push([x + .5, top + 1.9, z - .31, .045, 2, .045, rails]);
        rectangles.push([x + .5, top + 2.83, z - .31, .62, .08, .085, cornice]);
      }
      const inside = x - side * width * .5;
      for (let story = Math.floor(top - .6); story >= -4; story -= 1.16) {
        const floorPaint = story % 2 > 1 ? cornice : body;
        rectangles.push([inside - side * .02, story + .48, z, .10, .11, depth + .03, floorPaint]);
        for (let col = 1; col <= 4; col++) {
          const tone = panes[Math.floor(random() * random() * panes.length)];
          const column = (col / 5 - .5) * depth;
          rectangles.push([inside - side * .07, story, z + column, .11, .64, .52, tone]);
          rectangles.push([x + column * width / depth, story, z + depth * .5 + .04, .53, .64, .11, tone]);
        }
      }
    }
  }
  const terrace = new THREE.Group();
  const deckBatch = createBatch(box, material, rectangles);
  deckBatch.receiveShadow = true;
  terrace.add(deckBatch, createBatch(leaf, material, plants));
  return terrace;
}

export function createSky(world: THREE.Scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(175, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color(0xffdbbb) },
      upperSky: { value: new THREE.Color(0x77c4e9) },
      sun: { value: new THREE.Color(0xffe6b0) }
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 horizon;
      uniform vec3 upperSky;
      uniform vec3 sun;
      varying vec3 direction;
      void main() {
        vec3 ray = normalize(direction);
        float height = smoothstep(-0.035, 0.32, ray.y);
        vec3 tint = mix(horizon, upperSky, height);
        float light = length(ray - normalize(vec3(-0.46, 0.27, -0.9)));
        tint = mix(tint, sun, (1.0 - smoothstep(0.03, 0.23, light)) * 0.63);
        tint = mix(tint, vec3(1.0, 0.91, 0.68), 1.0 - smoothstep(0.066, 0.077, light));
        gl_FragColor = vec4(tint, 1.0);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  world.add(sky);
  return sky;
}

export function createScenery(world: THREE.Scene) {
  createSky(world);

  const blocks: THREE.Group[] = [];
  const plaster = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const leaf = new THREE.IcosahedronGeometry(.5, 1);
  for (let i = 0; i < BLOCK_COUNT; i++) {
    const terrace = buildTerrace(i, box, leaf, plaster);
    blocks.push(terrace);
    world.add(terrace);
  }

  const haze = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, fog: false, emissive: 0xc6a992, emissiveIntensity: .25
  });
  const skylinePaint = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const cloudGeometry = new THREE.IcosahedronGeometry(.5, 2);
  const cloudTufts: Paint[] = [];
  const skyline: Paint[] = [];
  const random = randomSequence(674);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 20 + (random() - .5) * 16;
    const y = 16 + 19 * random();
    const z = -65 - random() * 58;
    for (let puff = 0; puff < 6; puff++) {
      cloudTufts.push([x + puff * 2.25, y + Math.sin(puff * .67) * 2 + random() * .52, z + (random() - .5) * 2,
        5 + 4 * random(), 2.3 + 3 * random(), 3 + random() * 3, puff % 2 ? 0xffeedc : 0xffe3da]);
    }
  }
  for (let i = 0; i < 65; i++) {
    const x = (i - 32) * 2.9;
    const height = 3 + 11 * random();
    const z = -105 - random() * 35;
    const tint = [0xcdb6c0, 0xddc2c5, 0xc3baca, 0xd2beca][i % 4];
    skyline.push([x, height / 2 - 2.8, z, 3 + random() * 6, height, 3 + random() * 5, tint]);
  }
  const clouds = createBatch(cloudGeometry, haze, cloudTufts);
  world.add(clouds, createBatch(box, skylinePaint, skyline));
  return (distance: number, time: number) => {
    const wrap = BLOCK_LENGTH * BLOCK_COUNT;
    for (const [index, terrace] of blocks.entries()) {
      const relative = (distance - index * BLOCK_LENGTH + wrap * 8) % wrap;
      terrace.position.z = relative > BLOCK_LENGTH + 11 ? relative - wrap : relative;
    }
    clouds.position.x = Math.sin(time * .075) * 1.8;
  };
}
