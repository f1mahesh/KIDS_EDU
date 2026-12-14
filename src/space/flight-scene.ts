import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { planets } from './planets';
import type { Steering } from './hand-flight';

function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surface(planet: typeof planets[number], index: number) {
  const image = document.createElement('canvas');
  image.width = 512;
  image.height = 256;
  const paint = image.getContext('2d')!;
  const random = randomFrom(index + 1);
  const { width, height } = image;
  paint.fillStyle = planet.color;
  paint.fillRect(0, 0, width, height);
  const body = new THREE.Color(planet.color);
  const shadow = new THREE.Color(planet.dark);
  const banded = index === 1 || index >= 4;
  for (let y = 0; y < height; y++) {
    const bands = (Math.sin(y * .19) + Math.sin(y * .077 + 1) + 2) / 4;
    paint.fillStyle = body.clone().lerp(shadow, (banded ? bands * .68 : .13) + random() * .06).getStyle();
    paint.fillRect(0, y, width, 1);
  }
  if (index === 2) {
    for (const [cx, cy] of [[55, 90], [111, 160], [256, 96], [307, 141], [370, 83], [413, 163], [480, 95]]) {
      paint.fillStyle = '#4b9c70';
      for (let spot = 0; spot < 22; spot++) {
        paint.beginPath();
        paint.ellipse(cx + (random() - .5) * 68, cy + (random() - .5) * 60, 6 + random() * 15, 5 + random() * 12, random(), 0, Math.PI * 2);
        paint.fill();
      }
    }
  }
  for (let mark = 0; mark < 420; mark++) {
    paint.globalAlpha = .05 + random() * (banded ? .15 : .22);
    paint.fillStyle = mark % 2 === 0 ? planet.dark : '#fff1dd';
    paint.beginPath();
    paint.ellipse(random() * width, random() * height, 3 + random() * (banded ? 58 : 13), 1 + random() * (banded ? 2 : 7), 0, 0, Math.PI * 2);
    paint.fill();
  }
  paint.globalAlpha = 1;
  if (index === 4) {
    for (const [radius, color] of [[34, '#cf8d73'], [27, '#b45d4e'], [19, '#d9886b']] as const) {
      paint.fillStyle = color;
      paint.beginPath();
      paint.ellipse(165, 164, radius, radius * .39, -.08, 0, Math.PI * 2);
      paint.fill();
    }
  }
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function ring(radius: number, color: number, opacity: number) {
  const vertices = Array.from({ length: 128 }, (_, step) => {
    const angle = step * Math.PI / 64;
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  });
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(vertices), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

function stars() {
  const random = randomFrom(77);
  const xyz: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  for (let i = 0; i < 3800; i++) {
    const angle = random() * Math.PI * 2;
    const y = (random() * 2 - 1) * (i % 3 ? .29 : 1);
    const radius = 480 + 250 * random();
    const horizontal = Math.sqrt(1 - y * y) * radius;
    xyz.push(horizontal * Math.cos(angle), y * radius, horizontal * Math.sin(angle));
    tint.setHSL(.55 + random() * .23, .45, .4 + random() * .58);
    colors.push(tint.r, tint.g, tint.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: .8 }));
}

function dispose(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points)) return;
    geometries.add(node.geometry);
    const entries = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of entries) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

const orbitScale = 4.6;

export function planetLocation(index: number) {
  const { orbit, angle } = planets[index];
  return { x: Math.cos(angle) * orbit * orbitScale, z: Math.sin(angle) * orbit * orbitScale };
}

function engineGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.19, '#a9f7ff');
  gradient.addColorStop(.46, '#37a5ff99');
  gradient.addColorStop(1, '#2957ff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

type FlightInput = Steering & { boost: boolean };
export type FlightReading = {
  x: number; z: number; yaw: number; speed: number;
  nearby?: { index: number; x: number; y: number };
  target?: { x: number; y: number; bearing: number; elevation: number; inView: boolean; distance: number };
};

export function createFlightScene(
  stage: HTMLElement, canvas: HTMLCanvasElement, signal: AbortSignal,
  readInput: () => FlightInput, onFlight: (state: FlightReading) => void
) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, .1, 1600);
  scene.add(stars(), new THREE.HemisphereLight(0xcee5ff, 0x744b9b, 1.8));
  const keyLight = new THREE.DirectionalLight(0xe4ecff, 3.05);
  keyLight.position.set(-35, 53, 17);
  const rimLight = new THREE.DirectionalLight(0x517dff, 2.65);
  rimLight.position.set(41, 8, -36);
  scene.add(keyLight, rimLight);
  const sphere = new THREE.SphereGeometry(1, 48, 32);
  const sun = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffc863, toneMapped: false }));
  sun.scale.setScalar(10);
  scene.add(sun);
  const glowTexture = engineGlow();
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xff862e, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sunHalo.scale.setScalar(65);
  scene.add(sunHalo);

  const worlds = planets.map((planet, index) => {
    const { x, z } = planetLocation(index);
    const world = new THREE.Group();
    world.position.set(x, 0, z);
    const size = planet.size * 4.9;
    const globe = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ map: surface(planet, index), roughness: .92 }));
    globe.scale.setScalar(size);
    globe.rotation.y = index === 4 ? -.8 : index * .71;
    world.add(globe);
    if (index === 5 || index === 6) {
      const bands = new THREE.Group();
      for (let i = 0; i < (index === 5 ? 8 : 2); i++) {
        const inner = size * (1.29 + i * .126);
        const band = new THREE.Mesh(new THREE.RingGeometry(inner, inner + size * .105, 80), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xa08eae : 0xe5cea6, side: THREE.DoubleSide, transparent: true, depthWrite: false, opacity: index === 5 ? .75 : .33 }));
        band.rotation.x = -Math.PI / 2;
        bands.add(band);
      }
      bands.rotation.z = index === 5 ? .47 : 1.35;
      world.add(bands);
    }
    scene.add(world, ring(planet.orbit * orbitScale, 0x628bc4, .16));
    return { world, globe, size };
  });
  const solids = [{ world: sun, size: 10 }, ...worlds];

  const random = randomFrom(2);
  const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 430);
  const rock = new THREE.Object3D();
  const rockColor = new THREE.Color();
  for (let i = 0; i < rocks.count; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 71 + random() * 11;
    rock.position.set(Math.cos(angle) * distance, (random() - .5) * 13, Math.sin(angle) * distance);
    rock.rotation.set(random() * 6, random() * 6, random() * 6);
    const size = .11 + Math.pow(random(), 3) * .94;
    rock.scale.set(size, size * (.55 + random() * .35), size * (.58 + random() * .7));
    rock.updateMatrix();
    rocks.setMatrixAt(i, rock.matrix);
    rocks.setColorAt(i, rockColor.setHSL(.57 + random() * .18, .15, .27 + random() * .19));
  }
  scene.add(rocks);

  const ship = new THREE.Group();
  ship.scale.setScalar(1.55);
  scene.add(ship);
  const exhaust = [-.35, .35].map((x) => {
    const jet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0x9ae7ff, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    jet.position.set(x, .25, 1.08);
    jet.visible = false;
    ship.add(jet);
    return jet;
  });
  let shipLoaded = false;
  void new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}space/craft_speederA.glb`).then(({ scene: model }) => {
    if (signal.aborted) {
      dispose(model);
      return;
    }
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        material.metalness = .37;
        material.roughness = .32;
        if (material.name === 'metal') material.color.setHex(0xbacdeb);
        if (material.name === 'metalRed') {
          material.color.setHex(0x2ec7ef);
          material.emissive.setHex(0x0c487b);
          material.emissiveIntensity = .48;
        }
        if (material.name === 'metalDark') material.color.setHex(0x243860);
        if (material.name === 'dark') material.color.setHex(0x0a162c);
      }
    });
    ship.add(model);
    shipLoaded = true;
  }).catch(() => {
    if (!signal.aborted) stage.classList.add('sx-ship-error');
  });

  const streakCount = 70;
  const streakPositions = new Float32Array(streakCount * 6);
  const streaks = Array.from({ length: streakCount }, () => ({
    x: (random() - .5) * 49,
    y: (random() - .5) * 32,
    z: -4 - random() * 66
  }));
  const streakGeometry = new THREE.BufferGeometry();
  streakGeometry.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const streakMaterial = new THREE.LineBasicMaterial({ color: 0x94cdff, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const speedLines = new THREE.LineSegments(streakGeometry, streakMaterial);
  speedLines.frustumCulled = false;
  scene.add(speedLines);

  const position = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const viewForward = new THREE.Vector3();
  const chase = new THREE.Vector3();
  const look = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const damp = THREE.MathUtils.damp;
  const clamp = THREE.MathUtils.clamp;
  let yaw = 0;
  let pitch = 0;
  let turn = 0;
  let climb = 0;
  let speed = 15;
  let target = -1;
  let nearbyIndex = -1;
  let frame = 0;
  let last = 0;
  let lastHud = -Infinity;

  function reset() {
    position.copy(worlds[2].world.position).add(offset.set(-.8, 5.5, 20));
    yaw = 0;
    pitch = -.065;
    turn = climb = 0;
    speed = 15;
    nearbyIndex = -1;
    camera.position.copy(position).add(offset.set(0, 2.7, 6.5));
    look.copy(position).add(offset.set(0, .7, -10));
  }

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function readFlight() {
    const previousNearby = nearbyIndex;
    let nearestSurface = Infinity;
    nearbyIndex = -1;
    worlds.forEach(({ world, size }, index) => {
      const surfaceDistance = world.position.distanceTo(position) - size;
      if (surfaceDistance <= (index === previousNearby ? 18 : 14) && surfaceDistance < nearestSurface) {
        nearestSurface = surfaceDistance;
        nearbyIndex = index;
      }
    });

    let nearby: FlightReading['nearby'];
    if (nearbyIndex >= 0) {
      const { world, size } = worlds[nearbyIndex];
      projected.copy(world.position).project(camera);
      const planetOnScreen = Math.abs(projected.z) < 1 && Math.abs(projected.x) < 1.12 && Math.abs(projected.y) < 1.2;
      projected.copy(world.position).add(offset.set(0, size * 1.12, 0)).project(camera);
      const anchorOnScreen = planetOnScreen && Math.abs(projected.z) < 1;
      nearby = {
        index: nearbyIndex,
        x: anchorOnScreen ? clamp(50 + projected.x * 50, 17, 83) : 50,
        y: anchorOnScreen ? clamp(50 - projected.y * 50, 23, 70) : 23
      };
    }
    let waypoint: FlightReading['target'];
    if (target >= 0) {
      const location = worlds[target].world.position;
      const bearing = Math.atan2(location.x - position.x, position.z - location.z);
      const delta = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
      const horizontal = Math.hypot(location.x - position.x, location.z - position.z);
      const elevation = Math.atan2(location.y - position.y, horizontal) - pitch;
      projected.copy(location).project(camera);
      const inView = projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < .87 && Math.abs(projected.y) < .72;
      waypoint = { x: 50 + projected.x * 50, y: 50 - projected.y * 50, inView, bearing: delta, elevation, distance: location.distanceTo(position) };
    }
    onFlight({ x: position.x, z: position.z, yaw, speed, nearby, target: waypoint });
  }

  function draw(now: number) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(draw);
    const delta = last ? Math.min((now - last) / 1000, .04) : 0;
    last = now;
    const controls = readInput();
    turn = damp(turn, controls.turn, 7, delta);
    climb = damp(climb, controls.climb, 7, delta);
    speed = damp(speed, controls.boost ? 42 : 15, 2.7, delta);
    yaw += turn * 1.65 * delta;
    pitch = damp(pitch, climb * .71, 3.3, delta);
    viewForward.set(Math.sin(yaw), 0, -Math.cos(yaw));
    forward.copy(viewForward).multiplyScalar(Math.cos(pitch));
    forward.y = Math.sin(pitch);
    position.addScaledVector(forward, speed * delta);
    position.y = clamp(position.y, -53, 53);
    if (Math.hypot(position.x, position.z) > 230) {
      position.x *= .93;
      position.z *= .93;
      yaw = Math.atan2(-position.x, position.z);
    }
    for (const { world, size } of solids) {
      offset.subVectors(position, world.position);
      if (offset.lengthSq() < (size + 2.3) ** 2) position.copy(world.position).add(offset.setLength(size + 2.3));
    }
    ship.position.copy(position);
    ship.rotation.set(pitch, -yaw, turn * (reducedMotion ? -.13 : -.6), 'YXZ');
    for (const jet of exhaust) {
      jet.visible = shipLoaded;
      const pulse = reducedMotion ? 0 : Math.sin(now * .024) * .06;
      jet.scale.setScalar(.73 + (speed - 15) * .019 + pulse);
    }
    const portrait = camera.aspect < .8;
    chase.copy(position).addScaledVector(viewForward, portrait ? -8.4 : -6.5);
    chase.y += portrait ? 3.1 : 2.7;
    camera.position.lerp(chase, 1 - Math.exp(-8 * delta));
    offset.copy(position).addScaledVector(forward, 12);
    offset.y += portrait ? 1.9 : 1.35;
    look.lerp(offset, 1 - Math.exp(-6 * delta));
    camera.lookAt(look);
    const fieldOfView = (portrait ? 60 : 55) + (reducedMotion ? 0 : (speed - 15) * .28);
    if (Math.abs(camera.fov - fieldOfView) > .05) {
      camera.fov = fieldOfView;
      camera.updateProjectionMatrix();
    }
    for (const { globe } of worlds) globe.rotation.y += delta * .075;
    speedLines.visible = !reducedMotion;
    if (speedLines.visible) {
      speedLines.position.copy(position);
      speedLines.rotation.set(0, -yaw, 0);
      streakMaterial.opacity = .12 + (speed - 15) * .012;
      streaks.forEach((streak, i) => {
        streak.z += speed * delta * 2.4;
        if (streak.z > 1) streak.z -= 71;
        streakPositions.set([streak.x, streak.y, streak.z, streak.x, streak.y, streak.z - speed * .11], i * 6);
      });
      streakGeometry.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    if (now - lastHud > 75) {
      lastHud = now;
      readFlight();
    }
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  reset();
  frame = requestAnimationFrame(draw);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    dispose(scene);
    sunHalo.material.dispose();
    for (const jet of exhaust) jet.material.dispose();
    glowTexture.dispose();
    renderer.dispose();
  }, { once: true });

  return { reset, setTarget(index: number) { target = index; } };
}
