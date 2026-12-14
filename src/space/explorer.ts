import { createFlightScene, planetLocation, type FlightReading } from './flight-scene';
import { startHandFlight, type Steering } from './hand-flight';
import { planets } from './planets';
import type { SpaceHost } from './register';

export function startSpaceExplorer(mount: HTMLElement, camera: boolean, host: SpaceHost, signal: AbortSignal) {
  mount.innerHTML = `
    <section class="sx-flight" aria-label="Space Explorer free flight">
      <canvas class="sx-scene" aria-hidden="true"></canvas>
      <header class="sx-top">
        <div class="sx-actions">
          <button type="button" data-action="go-home" aria-label="Back to Playroom">← Home</button>
          <button type="button" data-fullscreen>Full screen</button>
        </div>
        <div class="sx-title"><p>Solar System</p><h1>Space Explorer</h1></div>
        <div class="sx-actions">
          <button type="button" data-reset>Reset flight</button>
          <button type="button" data-planets aria-expanded="false" aria-controls="sx-route">Planets</button>
        </div>
      </header>
      <div class="sx-video" data-camera hidden>
        <video muted playsinline aria-label="Mirrored hand tracking preview"></video>
        <span class="sx-camera-center" aria-hidden="true"></span>
        <span class="sx-hand" data-hand hidden aria-hidden="true"></span>
      </div>
      <aside id="sx-route" class="sx-route" aria-label="Set a planet destination" hidden>
        <div class="sx-route-heading"><strong>Set a destination</strong><button type="button" data-clear-target>Clear</button></div>
        <div class="sx-route-list"></div>
      </aside>
      <div class="sx-reticle" aria-hidden="true"></div>
      <div class="sx-planet-name" data-planet-name aria-hidden="true"></div>
      <span class="sr-only" data-planet-announcement role="status"></span>
      <div class="sx-waypoint" data-waypoint hidden><span data-arrow aria-hidden="true">↑</span><span data-target-name></span><small data-distance></small></div>
      <div class="sx-hud">
        <div class="sx-pad" data-pad role="group" aria-label="Drag to steer the spacecraft">
          <span class="sx-pad-axis" aria-hidden="true"></span><span class="sx-stick" aria-hidden="true"></span>
        </div>
        <div class="sx-speed">
          <p>Speed</p>
          <div><strong data-speed>000</strong> <span>km/s</span></div>
          <div class="sx-speed-track" aria-hidden="true"><span data-throttle></span></div>
        </div>
        <button type="button" class="sx-boost" data-boost aria-label="Hold to boost" aria-pressed="false"><span aria-hidden="true">↟</span> Boost</button>
      </div>
      <div class="sx-radar" aria-hidden="true"><span data-radar-ship>▲</span></div>
      <p class="sx-status" data-status role="status"></p>
      <p class="sx-load-error" role="status">The spacecraft could not load. Return home and try again.</p>
    </section>`;

  const find = <T extends HTMLElement = HTMLElement>(selector: string) => mount.querySelector<T>(selector)!;
  const stage = find('.sx-flight');
  const canvas = find<HTMLCanvasElement>('canvas');
  const full = find<HTMLButtonElement>('[data-fullscreen]');
  const cameraPreview = find('[data-camera]');
  const video = find<HTMLVideoElement>('video');
  const marker = find('[data-hand]');
  const status = find('[data-status]');
  const route = find('#sx-route');
  const routeButton = find<HTMLButtonElement>('[data-planets]');
  const routeList = find('.sx-route-list');
  const waypoint = find('[data-waypoint]');
  const targetName = find('[data-target-name]');
  const arrow = find('[data-arrow]');
  const distance = find('[data-distance]');
  const pad = find('[data-pad]');
  const stick = find('.sx-stick');
  const boost = find<HTMLButtonElement>('[data-boost]');
  const speed = find('[data-speed]');
  const throttle = find('[data-throttle]');
  const planetName = find('[data-planet-name]');
  const planetAnnouncement = find('[data-planet-announcement]');
  const radar = find('.sx-radar');
  const radarShip = find('[data-radar-ship]');
  const neutral: Steering = { turn: 0, climb: 0 };
  const axis = (value: number) => Math.max(-1, Math.min(1, value));
  const keys = new Set<string>();
  const flightKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd', ' ']);
  let hands = neutral;
  let touch = neutral;
  let touchPointer: number | undefined;
  let boostPointer: number | undefined;
  let target = -1;
  let shownPlanet = -1;
  let manualFullscreen = false;

  function controls() {
    const keyboard = {
      turn: Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a')),
      climb: Number(keys.has('ArrowUp') || keys.has('w')) - Number(keys.has('ArrowDown') || keys.has('s'))
    };
    const steer = touchPointer !== undefined ? touch : keyboard.turn || keyboard.climb ? keyboard : hands;
    return { ...steer, boost: keys.has(' ') || boostPointer !== undefined };
  }

  function showFlight(reading: FlightReading) {
    speed.textContent = String(Math.round(reading.speed * 12)).padStart(3, '0');
    throttle.style.width = `${reading.speed / 42 * 100}%`;
    const nearby = reading.nearby;
    const nearbyIndex = nearby?.index ?? -1;
    if (nearbyIndex !== shownPlanet) {
      shownPlanet = nearbyIndex;
      const planet = planets[nearbyIndex];
      planetName.classList.toggle('sx-planet-name-visible', Boolean(planet));
      if (planet) {
        planetName.textContent = planet.name;
        planetName.style.setProperty('--planet-color', planet.color);
      }
      planetAnnouncement.textContent = planet ? `Near ${planet.name}` : '';
    }
    if (nearby) {
      planetName.style.left = `${nearby.x}%`;
      planetName.style.top = `${nearby.y}%`;
    }
    radarShip.style.left = `${50 + reading.x / 5.3}%`;
    radarShip.style.top = `${50 + reading.z / 5.3}%`;
    radarShip.style.transform = `translate(-50%, -50%) rotate(${reading.yaw}rad)`;
    const pointer = reading.target;
    waypoint.hidden = !pointer || target === nearbyIndex;
    if (pointer && !waypoint.hidden) {
      const vertical = Math.abs(pointer.bearing) < .42;
      waypoint.classList.toggle('sx-waypoint-edge', !pointer.inView);
      const edgeX = vertical ? 50 : pointer.bearing < 0 ? 16 : 84;
      const edgeY = vertical ? (pointer.elevation > 0 ? 23 : 68) : 42;
      const direction = vertical ? (pointer.elevation > 0 ? 0 : 180) : pointer.bearing < 0 ? -90 : 90;
      waypoint.style.left = `${pointer.inView ? pointer.x : edgeX}%`;
      waypoint.style.top = `${pointer.inView ? pointer.y : edgeY}%`;
      arrow.style.transform = `rotate(${pointer.inView ? 180 : direction}deg)`;
      distance.textContent = `${Math.round(pointer.distance)} units`;
    }
  }

  status.textContent = camera ? 'Starting hand tracking…' : 'Drag the flight pad or use the arrow keys. Hold Boost or Space to speed up.';
  let scene: ReturnType<typeof createFlightScene>;
  try {
    scene = createFlightScene(stage, canvas, signal, controls, showFlight);
  } catch {
    canvas.hidden = true;
    stage.classList.add('sx-no-flight');
    status.textContent = '3D flight needs a browser with WebGL support.';
    return;
  }

  const planetButtons = planets.map((planet, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = planet.name;
    button.style.setProperty('--planet', planet.color);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => chooseTarget(index), { signal });
    routeList.append(button);

    const point = document.createElement('i');
    const { x, z } = planetLocation(index);
    point.style.left = `${50 + x / 5.3}%`;
    point.style.top = `${50 + z / 5.3}%`;
    point.style.backgroundColor = planet.color;
    radar.append(point);
    return button;
  });
  function toggleRoute(open: boolean) {
    route.hidden = !open;
    routeButton.setAttribute('aria-expanded', String(open));
  }

  function chooseTarget(index: number) {
    target = index;
    scene.setTarget(index);
    targetName.textContent = index >= 0 ? planets[index].name : '';
    planetButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(target === i)));
    toggleRoute(false);
    routeButton.focus({ preventScroll: true });
  }

  function updateFullscreen() {
    full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  }

  const shell = mount.closest<HTMLElement>('.ps-app') ?? mount;
  full.hidden = !document.fullscreenEnabled || !shell.requestFullscreen;
  full.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void shell.requestFullscreen().then(() => {
      if (signal.aborted && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
      else manualFullscreen = true;
    }, () => {});
  }, { signal });
  document.addEventListener('fullscreenchange', updateFullscreen, { signal });
  updateFullscreen();
  find('[data-reset]').addEventListener('click', () => scene.reset(), { signal });
  routeButton.addEventListener('click', () => toggleRoute(route.hidden), { signal });
  find('[data-clear-target]').addEventListener('click', () => chooseTarget(-1), { signal });

  function movePad(event: PointerEvent) {
    const bounds = pad.getBoundingClientRect();
    touch = {
      turn: axis(((event.clientX - bounds.left) / bounds.width - .5) * 2.55),
      climb: axis((.5 - (event.clientY - bounds.top) / bounds.height) * 2.55)
    };
    stick.style.transform = `translate(${touch.turn * 28}px, ${-touch.climb * 28}px)`;
  }

  pad.addEventListener('pointerdown', (event) => {
    if (touchPointer !== undefined || event.button !== 0) return;
    touchPointer = event.pointerId;
    pad.setPointerCapture(event.pointerId);
    movePad(event);
  }, { signal });
  pad.addEventListener('pointermove', (event) => {
    if (touchPointer === event.pointerId) movePad(event);
  }, { signal });
  pad.addEventListener('lostpointercapture', () => {
    touchPointer = undefined;
    touch = neutral;
    stick.style.transform = '';
  }, { signal });
  boost.addEventListener('pointerdown', (event) => {
    if (boostPointer !== undefined || event.button !== 0) return;
    boostPointer = event.pointerId;
    boost.setPointerCapture(event.pointerId);
    boost.setAttribute('aria-pressed', 'true');
  }, { signal });
  boost.addEventListener('lostpointercapture', () => {
    boostPointer = undefined;
    boost.setAttribute('aria-pressed', String(keys.has(' ')));
  }, { signal });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase().length === 1 ? event.key.toLowerCase() : event.key;
    const element = event.target as HTMLElement | null;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        element?.matches('input, textarea, select, [contenteditable]') ||
        document.body.classList.contains('motion-rules-open')) return;
    if (key === 'Escape' && !route.hidden) toggleRoute(false);
    if (!flightKeys.has(key) || (key === ' ' && element?.closest('button:not([data-boost])'))) return;
    event.preventDefault();
    keys.add(key);
    if (key === ' ') boost.setAttribute('aria-pressed', 'true');
  }, { signal });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    if (event.key === ' ') boost.setAttribute('aria-pressed', String(boostPointer !== undefined));
  }, { signal });
  window.addEventListener('blur', () => {
    keys.clear();
    boost.setAttribute('aria-pressed', String(boostPointer !== undefined));
  }, { signal });

  if (camera) startHandFlight(host, video, marker, (message) => {
    if (status.textContent !== message) status.textContent = message;
    cameraPreview.hidden = !video.srcObject;
  }, (input) => {
    hands = input;
  }, signal);

  signal.addEventListener('abort', () => {
    if (manualFullscreen && document.fullscreenElement === shell) void document.exitFullscreen().catch(() => {});
    mount.replaceChildren();
  }, { once: true });
}
