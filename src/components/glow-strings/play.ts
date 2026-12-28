import { getKidApp } from '../../types/kidapp';
import { SceneGesture, trackHands } from '../handTracking';
import { drawBurst, drawChallenge, drawSimpleString, drawString, jewel, type Burst } from './draw';
import { GlowString, colors, fingers, grab, type Grab, type Point } from './strings';
import { along, Round, type Mode } from './challenges';
import { instruments, liveStrings } from './music';
import { worlds } from './World';

// Keep the selected tools and round across camera activation and fallback.
export class Playground {
  round = new Round();
  worldIndex = 0;
  instrumentIndex = 0;
  quiet = false;
  constructor(simple = false) {
    if (simple) this.round.start('Simple Stretch');
  }
  get soundEnabled() { return !this.quiet && !this.round.simple; }
  get world() { return worlds[this.worldIndex]; }
  get instrument() { return instruments[this.instrumentIndex]; }
  hud(tip: string) {
    const { mode, score, total, complete } = this.round;
    return { mode, score, total, complete, tip, instrument: this.instrument, world: this.world, quiet: this.quiet };
  }
}

export function play(
  canvas: HTMLCanvasElement, video: HTMLVideoElement, camera: boolean, signal: AbortSignal,
  game: Playground, update: (hud: ReturnType<Playground['hud']>) => void, fallback: () => void,
  audioBlocked: (value: boolean) => void
) {
  const app = getKidApp()!;
  const { round } = game;
  const music = liveStrings(app.AudioEngine, audioBlocked);
  const gesture = new SceneGesture();
  const bursts: Burst[] = [];
  const ctx = canvas.getContext('2d')!;
  const strings = fingers.map(() => new GlowString());
  const lastNotes = strings.map(() => -Infinity);
  const anchors = strings.map(() => [{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  const pointers = new Map<number, Grab & { anchor: Point }>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const detect = camera && trackHands(app, video, signal, fallback);
  let width = 0, height = 0;
  let frame = 0, lastTime = 0;
  let keyboard = false, finger = round.total ? round.finger : 0, side = 0;
  let handCount = -1;
  let animateUntil = 0;
  let tuning = false;
  let changingScene = false;
  let greetedHands = false;

  function status() {
    let tip = round.hint(camera);
    if (camera && handCount !== 2) {
      tip = ['Show both palms and spread your fingers.', 'Bring your other hand into view.'][handCount] ?? 'Starting hand tracking…';
      if (!handCount && app.motionCameraFacing === 'environment') tip = 'Center both palms. Tap zoom if they look small.';
      if (round.simple && handCount === 0) tip = 'Show one or both hands.';
      if (round.simple && handCount === 1) tip = 'Add your other hand to move both ends.';
    } else if (changingScene) tip = 'Open both hands to keep playing.';
    else if (keyboard && !round.complete) {
      tip = round.mode === 'Gravity Ball' ? 'Tilt with ← and →. Press Space to level the string.'
        : fingers[finger] + (side ? ' right' : ' left') + ' · Enter switches ends · Arrows move' + (round.simple ? '' : ' · Space plucks');
    }
    update(game.hud(tip));
  }

  function wake() {
    animateUntil = performance.now() + 2200;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function placeStrings() {
    pointers.clear();
    strings.forEach((string, i) => string.reset(i, width, height));
    tuning = true;
    bursts.length = 0;
    round.reframe();
    wake();
  }

  function start(mode: Mode) {
    round.start(mode);
    finger = round.total ? round.finger : 0;
    side = 0;
    changingScene = false;
    gesture.update(false, 0);
    if (round.simple) music.dispose();
    else {
      music.silence();
      if (game.soundEnabled) music.prepare();
    }
    lastNotes.fill(-Infinity);
    placeStrings();
    status();
  }

  function nextWorld() {
    if (round.simple) return;
    game.worldIndex = (game.worldIndex + 1) % worlds.length;
    if (!reduced.matches) bursts.push({ at: { x: width / 2, y: height / 2 }, color: '#ecdbff', age: 0 });
    status();
    wake();
  }

  function setQuiet(quiet: boolean) {
    game.quiet = quiet;
    music.silence();
    if (game.soundEnabled) music.play(2, strings[2].tension, game.instrument);
    status();
  }

  function nextInstrument() {
    game.instrumentIndex = (game.instrumentIndex + 1) % instruments.length;
    setQuiet(false);
  }

  function resize() {
    const oldWidth = width, oldHeight = height;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (!width || !height) return;
    handCount = -1;
    round.reframe();
    tuning = true;
    if (!oldWidth || !oldHeight || camera) return placeStrings();
    for (const string of strings) {
      for (const p of string.nodes) {
        p.x *= width / oldWidth;
        p.y *= height / oldHeight;
      }
      string.advance(0, width, height, true);
    }
    wake();
  }

  function pluck(i: number, t: number, force = 1) {
    if (round.simple) return;
    const now = performance.now();
    const playNote = now - lastNotes[i] >= (force === 1 ? 100 : 210);
    // A quick release still sends a wave, without doubling the note on contact.
    if (!playNote && force !== 1) return;
    if (playNote) lastNotes[i] = now;
    const string = strings[i];
    if (!reduced.matches) {
      string.excite(t, force, Math.min(width, height));
      if (bursts.length < 8) bursts.push({ at: along(string.nodes, t), color: colors[i], age: 0 });
    }
    if (playNote && game.soundEnabled) music.play(i, string.tension, game.instrument);
  }

  function move(p: Point, x: number, y: number) {
    p.x = Math.min(width - 18, Math.max(18, x));
    p.y = Math.min(height - 18, Math.max(18, y));
  }

  function drag(event: PointerEvent) {
    const held = pointers.get(event.pointerId);
    if (!held) return;
    const box = canvas.getBoundingClientRect();
    if (round.mode === 'Gravity Ball') {
      held.node.y = Math.max(height * .23, Math.min(height * .72, event.clientY - box.top));
    } else move(held.node, event.clientX - box.left, event.clientY - box.top);
    if (!held.string.ends.includes(held.node) &&
        Math.hypot(held.node.x - held.anchor.x, held.node.y - held.anchor.y) > Math.min(width, height) * .04) {
      held.anchor = { x: held.node.x, y: held.node.y };
      pluck(strings.indexOf(held.string), held.string.nodes.indexOf(held.node) / (held.string.nodes.length - 1), .65);
    }
    wake();
  }

  function release(event: PointerEvent) {
    const held = pointers.get(event.pointerId);
    if (!held) return;
    held.node.held = false;
    pointers.delete(event.pointerId);
    wake();
    if (event.type === 'pointerup') pluck(strings.indexOf(held.string), held.string.nodes.indexOf(held.node) / (held.string.nodes.length - 1));
  }

  if (!camera) {
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || round.complete) return;
      event.preventDefault();
      keyboard = false;
      status();
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left, y = event.clientY - box.top;
      const ballString = strings[2];
      const held = round.mode === 'Gravity Ball'
        ? { string: ballString, node: ballString.ends[x < width / 2 ? 0 : 1] }
        : grab(strings, { x, y });
      if (!held) return;
      if (round.mode === 'Gravity Ball' && held.node.held) return;
      held.node.held = true;
      // Start on contact, including the glowing ends. This also gives mobile
      // browsers a direct user gesture to resume audio after an interruption.
      const i = strings.indexOf(held.string);
      if (game.soundEnabled) music.play(i, held.string.tension, game.instrument);
      lastNotes[i] = performance.now();
      pointers.set(event.pointerId, { ...held, anchor: { x, y } });
      canvas.setPointerCapture(event.pointerId);
      drag(event);
    }, { signal });
    canvas.addEventListener('pointermove', drag, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(type, release, { signal });
    }
    canvas.addEventListener('focus', () => {
      keyboard = true;
      wake();
      status();
    }, { signal });
    canvas.addEventListener('blur', () => {
      keyboard = false;
      wake();
      status();
    }, { signal });
    canvas.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey || round.complete) return;
      const p = strings[finger].ends[side];
      if (round.mode === 'Gravity Ball') {
        if (!['ArrowLeft', 'ArrowRight', ' '].includes(event.key)) return;
        const tilt = event.key === 'ArrowLeft' ? .16 : event.key === 'ArrowRight' ? -.16 : 0;
        strings[2].ends[0].y = height * (.46 + tilt);
        strings[2].ends[1].y = height * (.46 - tilt);
      } else switch (event.key) {
        case 'Enter':
          if (side) finger = (finger + 1) % strings.length;
          side = 1 - side;
          break;
        case 'ArrowLeft': move(p, p.x - 12, p.y); break;
        case 'ArrowRight': move(p, p.x + 12, p.y); break;
        case 'ArrowUp': move(p, p.x, p.y - 12); break;
        case 'ArrowDown': move(p, p.x, p.y + 12); break;
        case ' ': if (!event.repeat) pluck(finger, .5); break;
        default: return;
      }
      keyboard = true;
      event.preventDefault();
      wake();
      status();
    }, { signal });
  }

  function draw(now: number) {
    frame = camera || (round.total && !round.complete) || now < animateUntil ? requestAnimationFrame(draw) : 0;
    if (!width || !height || document.hidden || document.body.classList.contains('motion-rules-open')) {
      music.silence();
      gesture.update(false, now);
      return;
    }
    const dt = Math.min(.06, (now - lastTime) / 1000);
    lastTime = now;
    ctx.clearRect(0, 0, width, height);
    const bounds = { x: 0, y: 0, width, height };
    let radius = Math.min(19, Math.max(12, height * .033));
    let settle = tuning;
    if (detect) {
      const hands = detect(now, width, height, round.simple);
      if (!hands) return;
      radius = Math.min(10, bounds.width * .017);
      const count = hands.filter(Boolean).length;
      const closed = !round.simple && count === 2 && hands.every(hand => hand?.fist);
      if (gesture.update(closed, now)) nextWorld();
      if (count !== handCount || closed !== changingScene) {
        settle = true;
        handCount = count;
        changingScene = closed;
        status();
      }
      hands.forEach((hand, index) => {
        if (!hand) return;
        strings.forEach((string, i) => {
          const end = string.ends[index];
          end.x = bounds.x + hand.tips[i].x * bounds.width;
          end.y = bounds.y + hand.tips[i].y * bounds.height;
          if (count === 1 && !round.simple) jewel(ctx, end, colors[i], radius);
        });
      });
      // Keep the other endpoints pinned if just one hand is in frame.
      if (count === 0 || (count === 1 && !round.simple)) return;
      if (!round.simple && !greetedHands && !closed) {
        greetedHands = true;
        if (game.soundEnabled) music.play(2, strings[2].tension, game.instrument);
      }
    }
    tuning = false;
    if (round.simple) {
      strings.forEach((string, i) => {
        string.stretch();
        drawSimpleString(ctx, string, i, radius, keyboard ? strings[finger].ends[side] : undefined);
      });
      return;
    }
    const size = Math.min(bounds.width, bounds.height);
    const targetRadius = Math.max(12, Math.min(28, size * .052));
    strings.forEach((string, i) => {
      if (round.mode === 'Gravity Ball' && i !== 2) return;
      string.advance(dt, bounds.width, bounds.height, settle || reduced.matches);
      // A deliberate movement triggers a note. Continued stretching bends
      // the ringing note, while tiny tracking fluctuations stay silent.
      string.ends.forEach((end, index) => {
        const prev = anchors[i][index];
        const moved = Math.hypot(end.x - prev.x, end.y - prev.y) / size;
        if (settle || changingScene || moved > (camera ? .022 : .015)) {
          if (!settle && !changingScene && !round.complete && (camera || end.held || keyboard)) {
            pluck(i, index, Math.min(.86, .48 + moved));
          }
          prev.x = end.x;
          prev.y = end.y;
        }
      });
      music.bend(i, string.tension);
      drawString(ctx, string, i, radius, keyboard ? strings[finger].ends[side] : undefined,
        round.mode === 'Star Catcher' && i !== round.finger);
    });
    const active = round.finger;
    const string = strings[active];
    const caught = !changingScene && round.update(dt, string, bounds, targetRadius, reduced.matches);
    if (caught) {
      const at = round.star ?? along(string.nodes, round.ball);
      if (!reduced.matches) bursts.push({ at, color: colors[active], age: 0 });
      if (game.soundEnabled) {
        music.play(active, 1, game.instrument);
        if (round.complete) app.AudioEngine.correct();
      }
      if (keyboard) finger = round.finger;
      status();
      wake();
    }
    if (!caught || round.mode === 'Gravity Ball') drawChallenge(ctx, round, strings[round.finger], targetRadius);
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.age += dt * 1.65;
      if (burst.age >= 1 || reduced.matches) bursts.splice(i, 1);
      else drawBurst(ctx, burst, game.world);
    }
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  if (game.soundEnabled) music.prepare();
  status();
  resize();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) music.silence();
    else {
      if (game.soundEnabled) music.prepare();
      wake();
    }
  }, { signal });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    music.dispose();
  }, { once: true });
  return { start, nextWorld, nextInstrument, setQuiet };
}
