import { RooftopCamera } from './camera';
import { RooftopRun, SEED_GOAL, type Lane } from './course';
import type { KidAppBridge } from '../types/kidapp';
import { RooftopScene } from './scene';

type Phase = 'briefing' | 'countdown' | 'running' | 'paused' | 'tracking' | 'finish' | 'unavailable';
const duckKeys = new Set(['ArrowDown', 'KeyS', 'Space']);
const laneKeys: Record<string, -1 | 1> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const betweenLanes = (lane: number) => Math.max(-1, Math.min(1, lane)) as Lane;

type RooftopOptions = {
  camera: boolean;
  rear: boolean;
  signal: AbortSignal;
  sounds?: Pick<KidAppBridge['AudioEngine'], 'pop' | 'correct' | 'wrong' | 'fanfare'>;
};

export function startRooftopRescue(mount: HTMLElement, { camera: useCamera, rear, signal, sounds }: RooftopOptions) {
  const stage = document.createElement('div');
  stage.className = 'rr-game';
  stage.innerHTML = `
    <canvas class="rr-world" aria-label="3D rooftop course"></canvas>
    <header class="rr-top">
      <button type="button" class="rr-tool" data-rooftop-exit>← Back</button>
      <div class="rr-route" hidden>
        <span class="rr-route-label"><span>Garden route</span><span data-remaining></span></span>
        <progress max="100" value="0" aria-label="Route progress"></progress>
      </div>
      <div class="rr-top-end">
        <div class="rr-seeds" hidden><span class="rr-seed-mark" aria-hidden="true"></span><span><strong data-seeds>0</strong><small> / ${SEED_GOAL}</small><span class="rr-seed-label"> Seeds</span></span></div>
        <button type="button" class="rr-tool" data-rr="pause" aria-label="Pause game" hidden>Ⅱ</button>
      </div>
    </header>
    <div class="rr-feedback" hidden></div>
    <div class="rr-count" role="status" hidden></div>
    <video class="rr-preview" autoplay muted playsinline aria-label="Local camera framing preview" hidden></video>
    <section class="rr-panel" aria-labelledby="rr-heading">
      <h1 id="rr-heading" tabindex="-1">Rooftop <br>Rescue</h1>
      <p class="rr-description"></p>
      <p class="rr-camera-status" role="status" hidden></p>
      <div class="rr-actions">
        <button type="button" class="rr-primary" data-rr="start">Start run <span aria-hidden="true">→</span></button>
        <button type="button" class="rr-secondary" data-rr="touch" hidden>Use touch or keys</button>
      </div>
    </section>
    <div class="rr-controls" hidden aria-label="Game controls">
      <div class="rr-lanes" role="group" aria-label="Choose a lane">
        <button type="button" data-lane="-1" aria-label="Left lane" aria-pressed="false">←</button>
        <button type="button" data-lane="0" aria-label="Center lane" aria-pressed="true">●</button>
        <button type="button" data-lane="1" aria-label="Right lane" aria-pressed="false">→</button>
      </div>
      <button type="button" class="rr-duck" aria-label="Hold to duck" aria-pressed="false">↓ <span>Duck</span></button>
    </div>
  `;

  const get = <T extends Element = HTMLElement>(selector: string) => stage.querySelector<T>(selector)!;
  const canvas = get<HTMLCanvasElement>('.rr-world');
  const scene = new RooftopScene(canvas);
  const video = get<HTMLVideoElement>('.rr-preview');
  const panel = get('.rr-panel');
  const heading = get('#rr-heading');
  const description = get('.rr-description');
  const cameraStatus = get('.rr-camera-status');
  const start = get<HTMLButtonElement>('[data-rr="start"]');
  const useTouch = get<HTMLButtonElement>('[data-rr="touch"]');
  const pause = get<HTMLButtonElement>('[data-rr="pause"]');
  const route = get('.rr-route');
  const progress = get<HTMLProgressElement>('progress');
  const remaining = get('[data-remaining]');
  const seeds = get('.rr-seeds');
  const seedCount = get('[data-seeds]');
  const feedback = get('.rr-feedback');
  const count = get('.rr-count');
  const controls = get('.rr-controls');
  const laneButtons = [...stage.querySelectorAll<HTMLButtonElement>('[data-lane]')];
  const duckButton = get<HTMLButtonElement>('.rr-duck');
  mount.replaceChildren(stage);

  let camera: RooftopCamera | undefined;
  let cameraMode = useCamera;
  let tracking: 'opening' | 'calibrating' | 'ready' | 'lost' = 'opening';
  let cameraNotice = '';
  let phase: Phase = 'briefing';
  let run = new RooftopRun();
  let lane: Lane = 0;
  let poseDuck = false;
  const heldDuck = new Set<string>();
  const pointerDuck = new Set<number>();
  let countdown = 0;
  let activeTime = 0;
  let lastFrame = 0;
  let lastSceneDraw = -Infinity;
  let frameId = 0;
  let lastProgress = -1;
  let lastRemaining = -1;
  let lastCount = 0;
  let lastHint = '';

  function syncControls() {
    for (const button of laneButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.lane) === lane));
    duckButton.setAttribute('aria-pressed', String(heldDuck.size > 0 || pointerDuck.size > 0));
  }

  function syncCamera() {
    const waiting = !!camera && tracking !== 'ready';
    start.disabled = waiting || phase === 'tracking';
    const message = camera ? {
      opening: 'Waiting for the camera…',
      calibrating: 'Stand centered and still with your shoulders and feet in view.',
      lost: 'Step back into view so the camera can see your shoulders and feet.',
      ready: 'Camera ready'
    }[tracking] : cameraNotice;
    if (cameraStatus.textContent !== message) cameraStatus.textContent = message;
    cameraStatus.hidden = !message;
    video.hidden = !camera || video.readyState < 2 || (phase !== 'briefing' && phase !== 'tracking');
  }

  function setPhase(next: Phase) {
    phase = next;
    if (next === 'paused' || next === 'finish' || next === 'unavailable') closeCamera();
    lastSceneDraw = -Infinity;
    stage.dataset.phase = next;
    const active = next === 'running' || next === 'countdown';
    panel.hidden = active;
    count.hidden = next !== 'countdown';
    controls.hidden = !active || cameraMode;
    route.hidden = seeds.hidden = next === 'briefing' || next === 'unavailable';
    pause.hidden = !active;
    if (!active) feedback.hidden = true;
    useTouch.hidden = !cameraMode || active || next === 'unavailable';
    start.hidden = next === 'tracking' || next === 'unavailable';

    if (next === 'briefing') {
      heading.innerHTML = 'Rooftop <br>Rescue';
      description.textContent = cameraMode
        ? 'Sidestep for sunshine seeds. Bend your knees to duck under arches.'
        : 'Collect sunshine seeds for the garden. Pick a lane and duck under low arches.';
      start.textContent = cameraMode && !camera ? 'Start camera' : 'Start run →';
    } else if (next === 'paused') {
      heading.textContent = 'Taking a break';
      description.textContent = cameraMode
        ? 'Sidestep to pick a lane. Bend your knees to duck.'
        : 'Pick a lane with the arrows. Hold Duck, Down, or Space under low arches.';
      start.textContent = cameraMode ? 'Resume camera' : 'Resume →';
    } else if (next === 'tracking') {
      heading.textContent = 'Back in view';
      description.textContent = 'Your robot will wait right here.';
    } else if (next === 'finish') {
      heading.textContent = run.seeds >= SEED_GOAL ? 'Garden rescued!' : 'Delivery made!';
      description.textContent = run.seeds >= SEED_GOAL
        ? `You brought ${run.seeds} sunshine seeds to the rooftop garden.`
        : `You collected ${run.seeds} of the ${SEED_GOAL} seeds the garden needs. Try following the gold trails next run.`;
      start.textContent = cameraMode ? 'Run again with camera' : 'Run again →';
    } else if (next === 'unavailable') {
      heading.textContent = '3D view disconnected';
      description.textContent = 'Go back and reopen Rooftop Rescue.';
    }
    syncCamera();
    syncControls();
    if (!active && next !== 'briefing') heading.focus({ preventScroll: true });
  }

  function readyToRun(seconds: number) {
    countdown = seconds;
    count.textContent = String(Math.ceil(seconds));
    setPhase('countdown');
  }

  function refreshScore() {
    const percent = Math.floor(run.progress * 100);
    if (percent !== lastProgress) progress.value = lastProgress = percent;
    const meters = Math.ceil(run.distanceLeft);
    if (meters !== lastRemaining) {
      lastRemaining = meters;
      remaining.textContent = percent === 100 ? 'Finish' : `${meters} m left`;
    }
    if (run.seeds !== lastCount) seedCount.textContent = String(lastCount = run.seeds);
  }

  function closeCamera() {
    camera?.close();
    camera = undefined;
    tracking = 'opening';
    poseDuck = false;
  }

  function switchToTouch(notice = '') {
    cameraMode = false;
    cameraNotice = notice;
    closeCamera();
    lane = 0;
    setPhase(phase === 'tracking' || phase === 'countdown' || phase === 'running' ? 'paused' : phase);
  }

  function pauseGame() {
    clearInput();
    if (phase === 'briefing' && camera) {
      closeCamera();
      setPhase('briefing');
    }
    if (phase === 'running' || phase === 'countdown' || phase === 'tracking') setPhase('paused');
  }

  function clearInput() {
    heldDuck.clear();
    pointerDuck.clear();
    syncControls();
  }

  function update(now: number) {
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .1) : 0;
    lastFrame = now;
    if (phase === 'briefing' || phase === 'countdown' || phase === 'running' || phase === 'finish') activeTime += dt;

    if (phase === 'countdown') {
      countdown -= dt;
      const text = String(Math.max(1, Math.ceil(countdown)));
      if (count.textContent !== text) count.textContent = text;
      if (countdown <= 0) setPhase('running');
    } else if (phase === 'running') {
      const events = run.step(dt, lane, cameraMode ? poseDuck : (heldDuck.size > 0 || pointerDuck.size > 0));
      if (events.hit) sounds?.wrong();
      if (events.seeds) sounds?.correct();
      const ahead = run.objects.find(object => {
        const gap = object.distance - run.distance;
        if (gap > run.speed * 1.45 || gap < .04 || object.kind === 'seed' || object.state !== 'ready') return false;
        return object.lane === lane;
      });
      const hint = run.impact > .58 ? 'Shake it off!' : ahead?.kind === 'arch' ? '↓ Duck' : ahead ? 'Switch lanes' : '';
      if (lastHint !== hint || feedback.hidden === Boolean(hint)) {
        lastHint = hint;
        feedback.textContent = hint;
        feedback.hidden = !hint;
      }
      refreshScore();
      if (events.finish) {
        if (run.seeds >= SEED_GOAL) sounds?.fanfare();
        clearInput();
        setPhase('finish');
      }
    }
    const idleInterval = phase === 'briefing' || phase === 'tracking' || phase === 'paused' ? 67 : 0;
    if (now - lastSceneDraw >= idleInterval) {
      scene.render({
        distance: run.distance, lane: run.lane, duck: run.duck, time: activeTime,
        speed: phase === 'running' ? run.speed : 0, objects: run.objects, impact: run.impact, pickup: run.pickup
      });
      lastSceneDraw = now;
    }
    frameId = requestAnimationFrame(update);
  }

  const options = { signal };
  start.addEventListener('click', () => {
    if (cameraMode && !camera) {
      openCamera();
      if (cameraMode) setPhase(phase === 'paused' ? 'tracking' : 'briefing');
      return;
    }
    if (cameraMode && tracking !== 'ready') return;
    sounds?.pop();
    const resume = phase === 'paused';
    if (!resume) {
      run = new RooftopRun();
      if (!cameraMode) lane = 0;
      refreshScore();
    }
    start.blur();
    readyToRun(resume ? 2 : 3);
  }, options);
  useTouch.addEventListener('click', () => switchToTouch(), options);
  pause.addEventListener('click', pauseGame, options);
  for (const button of laneButtons) button.addEventListener('click', () => {
    lane = Number(button.dataset.lane) as Lane;
    syncControls();
  }, options);
  duckButton.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    duckButton.setPointerCapture(event.pointerId);
    pointerDuck.add(event.pointerId);
    syncControls();
  }, options);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    duckButton.addEventListener(name, (event) => {
      pointerDuck.delete(event.pointerId);
      syncControls();
    }, options);
  }
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (event.repeat) return;
      if (phase === 'running' || phase === 'countdown') pauseGame();
      else if (event.code === 'KeyP' && phase === 'paused' && !start.disabled) start.click();
      return;
    }
    if (cameraMode || (phase !== 'running' && phase !== 'countdown') || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = laneKeys[event.code];
    if (direction && !event.repeat) {
      event.preventDefault();
      lane = betweenLanes(lane + direction);
      syncControls();
    }
    if (duckKeys.has(event.code)) {
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement && event.target !== duckButton) return;
      event.preventDefault();
      heldDuck.add(event.code);
      syncControls();
    }
  }, options);
  window.addEventListener('keyup', (event) => {
    if (heldDuck.delete(event.code)) syncControls();
  }, options);
  window.addEventListener('blur', clearInput, options);
  window.addEventListener('pagehide', pauseGame, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
  }, options);
  video.addEventListener('loadeddata', syncCamera, options);
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frameId);
    cameraMode = false;
    cameraNotice = '';
    setPhase('unavailable');
  }, options);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frameId);
    closeCamera();
    scene.dispose();
    stage.remove();
  }, { once: true });

  function openCamera() {
    camera = new RooftopCamera(video, (reading) => {
      if (signal.aborted || !cameraMode) return;
      if (reading.status === 'ready') {
        lane = reading.lane;
        poseDuck = reading.duck;
      }
      if (tracking === reading.status) return;
      tracking = reading.status;
      if (tracking === 'lost' && (phase === 'running' || phase === 'countdown')) setPhase('tracking');
      else if (tracking === 'ready' && phase === 'tracking') readyToRun(2);
      else syncCamera();
    }, () => {
      if (!signal.aborted && cameraMode) switchToTouch('Camera unavailable. You can play with touch or keys.');
    });
    void camera.open(rear);
  }

  if (cameraMode && !document.hidden) openCamera();
  setPhase('briefing');
  frameId = requestAnimationFrame(update);
}
