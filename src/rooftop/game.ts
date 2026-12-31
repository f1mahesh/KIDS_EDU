import { RooftopCamera } from './camera';
import { RooftopRun, SEED_GOAL, type Lane } from './course';
import type { KidAppBridge } from '../types/kidapp';
import { RooftopScene } from './scene';
import { runnerThemes, speciesFor, type RunnerTheme } from './themes';
import { RunnerAudio } from './audio';
import { ClapControl } from './clapControl';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { PalmHold } from './palm';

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

export function startRooftopRescue(mount: HTMLElement, { camera: useCamera, rear, signal }: RooftopOptions) {
  const stage = document.createElement('div');
  stage.className = 'rr-game';
  stage.innerHTML = `
    <canvas class="rr-world" aria-label="3D rooftop course"></canvas>
    <header class="rr-top">
      <button type="button" class="rr-tool" data-rooftop-exit>← Back</button>
      <div class="rr-route" hidden>
        <span class="rr-route-label"><span data-route>Garden route</span><span data-remaining></span></span>
        <progress max="100" value="0" aria-label="Route progress"></progress>
      </div>
      <div class="rr-top-end">
        <div class="rr-seeds" hidden><span class="rr-seed-mark" aria-hidden="true"></span><span><strong data-seeds>0</strong><small> / ${SEED_GOAL}</small><span class="rr-seed-label" data-item> Seeds</span></span></div>
        <button type="button" class="rr-tool" data-rr="audio" aria-label="Mute game sound" aria-pressed="true">Sound on</button>
        <button type="button" class="rr-tool" data-rr="pause" aria-label="Pause game" hidden>Ⅱ</button>
      </div>
    </header>
    <div class="rr-feedback" hidden></div>
    <div class="rr-count" role="status" hidden></div>
    <video class="rr-preview" autoplay muted playsinline aria-label="Local camera framing preview" hidden></video>
    <aside class="rr-tracker" aria-label="Live pose tracking" hidden>
      <div class="rr-tracker-view"><video autoplay muted playsinline aria-hidden="true"></video><canvas aria-hidden="true"></canvas></div>
      <span data-pose-label>Tracking</span>
    </aside>
    <section class="rr-panel" aria-labelledby="rr-heading">
      <h1 id="rr-heading" tabindex="-1">Rooftop <br>Rescue</h1>
      <p class="rr-description"></p>
      <div class="rr-themes" role="group" aria-label="Choose a runner world">
        <button type="button" data-theme="rooftop" aria-pressed="true">Rooftop</button>
        <button type="button" data-theme="bunny" aria-pressed="false">Bunny trail</button>
        <button type="button" data-theme="jungle" aria-pressed="false">Jungle run</button>
      </div>
      <button type="button" class="rr-secondary rr-mic" data-rr="mic" aria-pressed="false">Enable clap bonus</button>
      <p class="rr-camera-status" data-mic-status role="status" hidden></p>
      <p class="rr-camera-status" role="status" hidden></p>
      <div class="rr-palm" hidden>
        <span>Hold an open palm up for 3 seconds to start</span>
        <progress max="100" value="0" aria-label="Open palm hold progress"></progress>
      </div>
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
      <button type="button" class="rr-jump" aria-label="Jump" hidden>↑ <span>Jump</span></button>
    </div>
  `;

  const get = <T extends Element = HTMLElement>(selector: string) => stage.querySelector<T>(selector)!;
  const canvas = get<HTMLCanvasElement>('.rr-world');
  let theme: RunnerTheme = 'rooftop';
  let scene = new RooftopScene(canvas, theme);
  let audio = new RunnerAudio(theme);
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
  const jumpButton = get<HTMLButtonElement>('.rr-jump');
  const themes = get('.rr-themes');
  const themeButtons = [...stage.querySelectorAll<HTMLButtonElement>('[data-theme]')];
  const audioButton = get<HTMLButtonElement>('[data-rr="audio"]');
  const micButton = get<HTMLButtonElement>('[data-rr="mic"]');
  const micStatus = get('[data-mic-status]');
  const trackerView = get('.rr-tracker');
  const trackerVideo = get<HTMLVideoElement>('.rr-tracker video');
  const trackerCanvas = get<HTMLCanvasElement>('.rr-tracker canvas');
  const trackerLabel = get('[data-pose-label]');
  const palmPrompt = get('.rr-palm');
  const palmProgress = get<HTMLProgressElement>('.rr-palm progress');
  const palmHold = new PalmHold();
  mount.replaceChildren(stage);

  let camera: RooftopCamera | undefined;
  let cameraMode = useCamera;
  let tracking: 'opening' | 'calibrating' | 'ready' | 'lost' = 'opening';
  let cameraNotice = '';
  let phase: Phase = 'briefing';
  let run = new RooftopRun();
  let lane: Lane = 0;
  let poseDuck = false;
  let poseJump = false;
  let palmAvailable = false;
  let micEnabled = false;
  let micConfirm = false;
  let stepIndex = -1;
  let birdAt = 0;
  let pickupHintUntil = 0;
  let pickupHint = '';
  const clap = new ClapControl(() => {
    if (phase !== 'running') return;
    run.activateMagnet();
    audio.play('magnet');
    pickupHint = 'Collection bonus!';
    pickupHintUntil = activeTime + 1.2;
  }, () => {
    micEnabled = false;
    syncMic('Microphone unavailable. You can still play normally.');
  }, () => syncMic());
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

  function syncMic(message = '') {
    micButton.setAttribute('aria-pressed', String(micEnabled));
    micButton.textContent = micEnabled ? 'Disable clap bonus' : micConfirm ? 'Confirm microphone' : 'Enable clap bonus';
    micStatus.textContent = message || (micEnabled ? 'Microphone on. Clap for a brief collection bonus. Audio stays on this device.' : micConfirm ? 'Grown-ups, confirm to let the game listen for claps. Audio stays on this device.' : '');
    micStatus.hidden = !micStatus.textContent;
  }

  function stopMic() {
    if (micEnabled) { micEnabled = false; clap.stop(); syncMic(); }
  }

  function changeTheme(next: RunnerTheme) {
    if (next === theme) return;
    const enabled = audio.enabled;
    audio.dispose();
    scene.dispose();
    theme = next;
    audio = new RunnerAudio(theme);
    audio.enabled = enabled;
    if (enabled) void audio.unlock();
    scene = new RooftopScene(canvas, theme);
    run = new RooftopRun(theme);
    lane = 0;
    stepIndex = -1;
    pickupHintUntil = 0;
    stage.dataset.theme = theme;
    for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
    get('[data-route]').textContent = runnerThemes[theme].route;
    get('[data-item]').textContent = ` ${runnerThemes[theme].item}`;
    refreshScore();
    setPhase('briefing');
  }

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
    const ar = !!camera && video.readyState >= 2 && (phase === 'running' || phase === 'countdown');
    stage.dataset.ar = String(ar);
    video.hidden = !camera || video.readyState < 2 || (!ar && phase !== 'briefing' && phase !== 'tracking');
    trackerView.hidden = !ar;
    const stream = ar ? video.srcObject : null;
    if (trackerVideo.srcObject !== stream) {
      trackerVideo.srcObject = stream;
      if (stream) void trackerVideo.play().catch(() => {});
    }
    palmPrompt.hidden = !camera || !palmAvailable || tracking !== 'ready' || phase !== 'briefing';
  }

  function drawPose(points: NormalizedLandmark[] | undefined) {
    if (trackerView.hidden) return;
    const ctx = trackerCanvas.getContext('2d');
    if (!ctx) return;
    const width = 240;
    const height = Math.round(width * (video.videoHeight || 480) / (video.videoWidth || 640));
    if (trackerCanvas.width !== width || trackerCanvas.height !== height) {
      trackerCanvas.width = width;
      trackerCanvas.height = height;
      get<HTMLElement>('.rr-tracker-view').style.aspectRatio = `${width} / ${height}`;
    }
    ctx.clearRect(0, 0, width, height);
    if (!points) return;
    const links = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
    ctx.strokeStyle = '#a9ffc9';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const [a, b] of links) {
      const first = points[a], second = points[b];
      if (!first || !second || first.visibility < .52 || second.visibility < .52) continue;
      ctx.beginPath();
      ctx.moveTo((1 - first.x) * width, first.y * height);
      ctx.lineTo((1 - second.x) * width, second.y * height);
      ctx.stroke();
    }
  }

  function setPhase(next: Phase) {
    phase = next;
    camera?.setPalmEnabled(next === 'briefing');
    palmHold.reset();
    palmProgress.value = 0;
    audio.setRunning(next === 'running');
    if (next === 'paused' || next === 'finish' || next === 'tracking' || next === 'unavailable') stopMic();
    if (next === 'paused' || next === 'finish' || next === 'unavailable') closeCamera();
    lastSceneDraw = -Infinity;
    stage.dataset.phase = next;
    const active = next === 'running' || next === 'countdown';
    panel.hidden = active;
    count.hidden = next !== 'countdown';
    controls.hidden = !active || cameraMode;
    jumpButton.hidden = theme === 'rooftop';
    themes.hidden = next !== 'briefing' && next !== 'finish';
    micButton.hidden = next !== 'briefing' && next !== 'paused';
    micStatus.hidden = micButton.hidden || !micStatus.textContent;
    route.hidden = seeds.hidden = next === 'briefing' || next === 'unavailable';
    pause.hidden = !active;
    if (!active) feedback.hidden = true;
    useTouch.hidden = !cameraMode || active || next === 'unavailable';
    start.hidden = next === 'tracking' || next === 'unavailable';

    if (next === 'briefing') {
      heading.textContent = runnerThemes[theme].name;
      description.textContent = cameraMode
        ? `Sidestep to collect ${runnerThemes[theme].reward}. Bend your knees to duck.${theme !== 'rooftop' ? ' Raise both hands to jump over hurdles.' : ''}`
        : `Collect ${runnerThemes[theme].reward}. Switch lanes and duck under arches.${theme !== 'rooftop' ? ' Jump over hurdles with Up or Jump.' : ''}`;
      start.textContent = cameraMode && !camera ? 'Start camera' : 'Start run →';
    } else if (next === 'paused') {
      heading.textContent = 'Taking a break';
      description.textContent = cameraMode
        ? `Sidestep to pick a lane. Bend your knees to duck.${theme !== 'rooftop' ? ' Raise both hands to jump.' : ''}`
        : `Pick a lane with the arrows. Hold Duck, Down, or Space under arches.${theme !== 'rooftop' ? ' Use Up to jump.' : ''}`;
      start.textContent = cameraMode ? 'Resume camera' : 'Resume →';
    } else if (next === 'tracking') {
      heading.textContent = 'Back in view';
      description.textContent = 'Your runner will wait right here.';
    } else if (next === 'finish') {
      heading.textContent = run.seeds >= SEED_GOAL ? 'Great run!' : 'Trail complete!';
      description.textContent = run.seeds >= SEED_GOAL
        ? `You brought ${run.seeds} ${runnerThemes[theme].reward} to the ${runnerThemes[theme].destination}.`
        : `You collected ${run.seeds} of ${SEED_GOAL} ${runnerThemes[theme].reward}. Follow the collectibles next run.`;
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
    poseJump = false;
    palmAvailable = false;
    palmHold.reset();
    palmProgress.value = 0;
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
      if (events.hit) audio.play('hit', events.hit.lane);
      if (events.seeds) {
        const collected = run.objects.filter(object => object.state === 'collected').at(-1);
        audio.play('pickup', collected?.lane ?? lane, collected?.id ?? 0);
        if (theme === 'jungle' && collected) {
          pickupHint = `${speciesFor(collected.id).name} caught!`;
          pickupHintUntil = activeTime + 1.3;
        }
      }
      const nextStep = Math.floor(run.distance * 4.48 / Math.PI);
      if (nextStep !== stepIndex) { stepIndex = nextStep; if (run.jump < .3) audio.play('step', lane); }
      if (theme !== 'rooftop' && activeTime >= birdAt) {
        audio.play('bird', Math.sin(activeTime * 1.7));
        birdAt = activeTime + 4 + (Math.sin(activeTime * 2) + 1) * 2;
      }
      const ahead = run.objects.find(object => {
        const gap = object.distance - run.distance;
        if (gap > run.speed * 1.45 || gap < .04 || object.kind === 'seed' || object.state !== 'ready') return false;
        return object.lane === lane;
      });
      const hint = run.impact > .58 ? 'Keep going!' : activeTime < pickupHintUntil ? pickupHint : ahead?.kind === 'arch' ? '↓ Duck' : ahead?.kind === 'hurdle' ? '↑ Jump' : ahead ? 'Switch lanes' : run.magnet > 0 ? 'Collection bonus' : '';
      if (lastHint !== hint || feedback.hidden === Boolean(hint)) {
        lastHint = hint;
        feedback.textContent = hint;
        feedback.hidden = !hint;
      }
      refreshScore();
      if (events.finish) {
        audio.play('finish');
        clearInput();
        setPhase('finish');
      }
    }
    const idleInterval = phase === 'briefing' || phase === 'tracking' || phase === 'paused' ? 67 : 0;
    if (now - lastSceneDraw >= idleInterval) {
      scene.render({
        distance: run.distance, lane: run.lane, duck: run.duck, time: activeTime,
        speed: phase === 'running' ? run.speed : 0, objects: run.objects, impact: run.impact, pickup: run.pickup, jump: run.jump,
        ar: stage.dataset.ar === 'true', magnet: run.magnet
      });
      lastSceneDraw = now;
    }
    frameId = requestAnimationFrame(update);
  }

  const options = { signal };
  start.addEventListener('click', () => {
    void audio.unlock();
    if (cameraMode && !camera) {
      openCamera();
      if (cameraMode) setPhase(phase === 'paused' ? 'tracking' : 'briefing');
      return;
    }
    if (cameraMode && tracking !== 'ready') return;
    void audio.unlock().then(() => audio.play('start'));
    const resume = phase === 'paused';
    if (!resume) {
      run = new RooftopRun(theme);
      stepIndex = -1;
      pickupHintUntil = 0;
      if (!cameraMode) lane = 0;
      refreshScore();
    }
    start.blur();
    readyToRun(resume ? 2 : 3);
  }, options);
  useTouch.addEventListener('click', () => switchToTouch(), options);
  for (const button of themeButtons) button.addEventListener('click', () => changeTheme(button.dataset.theme as RunnerTheme), options);
  audioButton.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    audioButton.textContent = audio.enabled ? 'Sound on' : 'Sound off';
    audioButton.setAttribute('aria-pressed', String(audio.enabled));
    audioButton.setAttribute('aria-label', audio.enabled ? 'Mute game sound' : 'Enable game sound');
    if (audio.enabled) void audio.unlock().then(() => audio.setRunning(phase === 'running'));
    else audio.setRunning(false);
  }, options);
  micButton.addEventListener('click', () => {
    if (micEnabled) { stopMic(); return; }
    if (!micConfirm) { micConfirm = true; syncMic(); return; }
    micConfirm = false;
    micEnabled = true;
    syncMic('Opening microphone…');
    void clap.start();
  }, options);
  function jump() {
    if (phase !== 'running' || theme === 'rooftop' || run.jump > 0) return;
    run.requestJump();
    audio.play('jump', lane);
  }
  jumpButton.addEventListener('click', jump, options);
  pause.addEventListener('click', pauseGame, options);
  for (const button of laneButtons) button.addEventListener('click', () => {
    lane = Number(button.dataset.lane) as Lane;
    audio.play('lane', lane);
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
      audio.play('lane', lane);
      syncControls();
    }
    if ((event.code === 'ArrowUp' || event.code === 'KeyW') && !event.repeat && theme !== 'rooftop') {
      event.preventDefault();
      jump();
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
    clap.stop();
    audio.dispose();
    scene.dispose();
    stage.remove();
  }, { once: true });

  function openCamera() {
    camera = new RooftopCamera(video, (reading) => {
      if (signal.aborted || !cameraMode) return;
      if (reading.status === 'ready') {
        lane = reading.lane;
        poseDuck = reading.duck;
        if (reading.jump && !poseJump) jump();
        poseJump = reading.jump;
        trackerLabel.textContent = reading.jump ? 'Jump' : reading.duck ? 'Duck' : ['Left lane', 'Center lane', 'Right lane'][reading.lane + 1];
      }
      if (tracking === reading.status) return;
      tracking = reading.status;
      if (tracking === 'lost' && (phase === 'running' || phase === 'countdown')) setPhase('tracking');
      else if (tracking === 'ready' && phase === 'tracking') readyToRun(2);
      else syncCamera();
    }, () => {
      if (!signal.aborted && cameraMode) switchToTouch('Camera unavailable. You can play with touch or keys.');
    }, drawPose, (open, now, available) => {
      if (signal.aborted || !cameraMode) return;
      palmAvailable = available;
      palmPrompt.hidden = !available || tracking !== 'ready' || phase !== 'briefing';
      if (phase !== 'briefing' || tracking !== 'ready' || start.disabled || !available) {
        palmHold.reset();
        palmProgress.value = 0;
        return;
      }
      const hold = palmHold.update(open, now);
      palmProgress.value = Math.floor(hold.progress * 100);
      if (hold.activate) start.click();
    });
    void camera.open(rear);
  }

  if (cameraMode && !document.hidden) openCamera();
  setPhase('briefing');
  frameId = requestAnimationFrame(update);
}
