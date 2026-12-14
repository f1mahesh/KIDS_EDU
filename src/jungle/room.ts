import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { WildlifeMotion } from './wildlife';

type RoomEstimate = {
  sphericalHarmonicsCoefficients: Float32Array;
  primaryLightDirection: DOMPointReadOnly;
  primaryLightIntensity: DOMPointReadOnly;
};
type LightFrame = XRFrame & { getLightEstimate?: (probe: XRSpace) => RoomEstimate | null };
type LightSession = XRSession & { requestLightProbe?: () => Promise<XRSpace> };

export async function enterRoom(renderer: THREE.WebGLRenderer, subject: THREE.Object3D,
  clips: THREE.AnimationClip[], contact: number, environment: THREE.Texture | undefined, overlay: HTMLElement,
  announce: (message: string) => void, signal: AbortSignal) {
  if (signal.aborted || !navigator.xr) return;
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay', 'light-estimation', 'depth-sensing'],
    domOverlay: { root: overlay },
    depthSensing: { usagePreference: ['gpu-optimized'], dataFormatPreference: ['float32', 'luminance-alpha'] },
  });
  if (signal.aborted) {
    await session.end();
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  scene.environment = environment ?? null;
  scene.environmentIntensity = .55;
  const fallback = new THREE.HemisphereLight(0xeceee9, 0x6f675e, .85);
  const probe = new THREE.LightProbe();
  probe.intensity = 0;
  const key = new THREE.DirectionalLight(0xfff5e8, 1.35);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -2;
  key.shadow.camera.right = key.shadow.camera.top = 2;
  key.shadow.camera.near = .15;
  key.shadow.camera.far = 10;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .012;
  key.shadow.bias = -.00015;
  key.shadow.radius = 2;
  scene.add(key, key.target, fallback, probe);

  const ring = new THREE.Mesh(new THREE.RingGeometry(.145, .16, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe9f2d4, side: THREE.DoubleSide }));
  ring.visible = false;
  ring.matrixAutoUpdate = false;
  scene.add(ring);

  const placement = new THREE.Group();
  const model = clone(subject);
  model.position.set(0, -contact, 0);
  model.rotation.y = 0;
  placement.add(model);
  const motion = new WildlifeMotion(model, clips);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: .28, depthWrite: false }));
  catcher.position.y = .003;
  catcher.receiveShadow = true;
  placement.add(catcher);
  placement.visible = false;
  scene.add(placement);

  const hitPosition = new THREE.Vector3(), previousPosition = new THREE.Vector3();
  const normal = new THREE.Vector3(), direction = new THREE.Vector3(-.6, .92, .38).normalize();
  const lightColor = new THREE.Color();
  let source: XRHitTestSource | undefined;
  let lightSpace: XRSpace | undefined;
  let stableFrames = 0;
  let ended = false;
  let lastLighting = -Infinity;
  let lastFrame = 0;
  let hasEstimate = false;
  const waitForEnd = new Promise<void>(resolve => {
    session.addEventListener('end', () => { ended = true; resolve(); }, { once: true });
  });
  const close = () => { if (!ended) void session.end().catch(() => undefined); };
  const reset = () => {
    stableFrames = 0;
    placement.visible = false;
    ring.visible = false;
    announce('Move your phone slowly to find a clear floor.');
  };
  const place = () => {
    if (!ring.visible || stableFrames < 5) return;
    placement.position.copy(hitPosition);
    const viewer = renderer.xr.getCamera().position;
    placement.rotation.y = Math.atan2(hitPosition.z - viewer.z, viewer.x - hitPosition.x);
    placement.visible = true;
    ring.visible = false;
    announce('Animal placed. You can walk around it.');
  };
  const exitButton = overlay.querySelector<HTMLButtonElement>('[data-exit-room]')!;
  const moveButton = overlay.querySelector<HTMLButtonElement>('[data-move-animal]')!;
  const preventSelect = (event: Event) => event.preventDefault();
  overlay.addEventListener('beforexrselect', preventSelect);
  exitButton.addEventListener('click', close);
  moveButton.addEventListener('click', reset);
  signal.addEventListener('abort', close, { once: true });
  session.addEventListener('select', place);

  try {
    overlay.hidden = false;
    reset();
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    renderer.xr.setFramebufferScaleFactor(.85);
    await renderer.xr.setSession(session);
    if (signal.aborted || ended) return;
    const viewer = await session.requestReferenceSpace('viewer');
    source = await session.requestHitTestSource?.({ space: viewer });
    if (!source) throw new Error('Surface detection is unavailable.');
    const lightSession = session as LightSession;
    if (session.enabledFeatures?.includes('light-estimation') || !session.enabledFeatures) {
      void lightSession.requestLightProbe?.().then(space => { if (!ended) lightSpace = space; }).catch(() => undefined);
    }
    renderer.setAnimationLoop((now, frame) => {
      if (ended || !frame || !source) return;
      const space = renderer.xr.getReferenceSpace();
      if (!space) return;
      if (!placement.visible) {
        const result = frame.getHitTestResults(source)[0];
        const pose = result?.getPose(space);
        if (pose) {
          ring.matrix.fromArray(pose.transform.matrix);
          normal.setFromMatrixColumn(ring.matrix, 1);
          hitPosition.setFromMatrixPosition(ring.matrix);
          if (normal.y > .82) {
            stableFrames = previousPosition.distanceToSquared(hitPosition) < .004 ? stableFrames + 1 : 1;
            previousPosition.copy(hitPosition);
            ring.visible = stableFrames >= 5;
            if (stableFrames === 5) announce('Tap the floor marker to place the animal.');
          } else {
            stableFrames = 0;
            ring.visible = false;
          }
        } else {
          stableFrames = 0;
          ring.visible = false;
        }
      }
      if (lightSpace && now - lastLighting > 80) {
        lastLighting = now;
        const estimate = (frame as LightFrame).getLightEstimate?.(lightSpace);
        if (estimate) {
          const coefficients = estimate.sphericalHarmonicsCoefficients;
          const blend = hasEstimate ? .2 : 1;
          for (let i = 0; i < 9; i++) {
            lightColor.setRGB(coefficients[i * 3], coefficients[i * 3 + 1], coefficients[i * 3 + 2]);
            const value = probe.sh.coefficients[i];
            value.x = THREE.MathUtils.lerp(value.x, lightColor.r, blend);
            value.y = THREE.MathUtils.lerp(value.y, lightColor.g, blend);
            value.z = THREE.MathUtils.lerp(value.z, lightColor.b, blend);
          }
          probe.intensity = .8;
          fallback.intensity = .1;
          const light = estimate.primaryLightIntensity;
          const power = Math.max(light.x, light.y, light.z, .001);
          key.color.lerp(lightColor.setRGB(light.x / power, light.y / power, light.z / power), blend);
          key.intensity = THREE.MathUtils.lerp(key.intensity, THREE.MathUtils.clamp(power, .08, 4.0), blend);
          const primary = estimate.primaryLightDirection;
          normal.set(primary.x, primary.y, primary.z);
          if (normal.lengthSq() > .01) direction.lerp(normal.normalize(), blend).normalize();
          hasEstimate = true;
        }
      }
      key.target.position.copy(placement.position);
      key.position.copy(key.target.position).addScaledVector(direction, 4);
      if (placement.visible) {
        motion.update(lastFrame ? Math.min(.1, (now - lastFrame) / 1000) : 0,
          renderer.xr.getCamera().position, true, reducedMotion.matches);
      }
      lastFrame = now;
      renderer.render(scene, camera);
    });
    await waitForEnd;
  } finally {
    renderer.setAnimationLoop(null);
    if (!ended) await session.end().catch(() => undefined);
    renderer.xr.enabled = false;
    source?.cancel();
    signal.removeEventListener('abort', close);
    session.removeEventListener('select', place);
    overlay.removeEventListener('beforexrselect', preventSelect);
    exitButton.removeEventListener('click', close);
    moveButton.removeEventListener('click', reset);
    overlay.hidden = true;
    ring.geometry.dispose();
    ring.material.dispose();
    catcher.geometry.dispose();
    catcher.material.dispose();
    key.shadow.dispose();
    motion.dispose();
    model.traverse(object => {
      if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    });
  }
}
