import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { getKidApp } from '../../types/kidapp';
import { trackHands, type Hand } from '../handTracking';
import { useHandView } from '../useHandView';
import {
  BAG_ANCHOR,
  BAG_THEMES,
  BAG_WEIGHTS,
  BoxingBagEngine,
  speedToMetrics,
  TARGET_ZONES,
  type BagWeight,
  type BoxingMode,
  type TargetZone
} from './boxingEngine';
import './boxing.css';

type Props = {
  camera: boolean;
  muted: boolean;
  onSound: () => void;
  onHome: () => void;
  onFullscreen: () => void;
  onHelp: () => void;
  onTouch: () => void;
  onCamera: () => void;
};

interface HudState {
  punches: number;
  combo: number;
  bestCombo: number;
  lastPower: number;
  bestPower: number;
  lastSpeedMph: number;
  bestSpeedMph: number;
  weight: BagWeight;
  themeIndex: number;
  mode: BoxingMode;
  targetZone: TargetZone;
  targetHits: number;
  blitzActive: boolean;
  blitzFinished: boolean;
  blitzTimeLeft: number;
  blitzScore: number;
  blitzBestScore: number;
  handsSeen: number;
  ready: boolean;
}

function playPunchSound(power: number, hitTarget = false) {
  const ctx = getKidApp()?.AudioEngine.getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const intensity = Math.max(0.25, Math.min(1, power / 100));

    // Low leather thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + intensity * 75, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.34 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    // Bonus chime on target hit or turbo boom
    if (hitTarget || power >= 90) {
      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(hitTarget ? 784 : 660, now);
      chime.frequency.exponentialRampToValueAtTime(hitTarget ? 1046 : 880, now + 0.14);
      cGain.gain.setValueAtTime(0.14, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(now);
      chime.stop(now + 0.19);
    }
  } catch {
    // Ignore audio context errors
  }
}

function playBellSound(doubleRing = false) {
  const ctx = getKidApp()?.AudioEngine.getContext();
  if (!ctx) return;
  try {
    const rings = doubleRing ? [0, 0.18] : [0];
    for (const offset of rings) {
      const now = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  } catch {
    // Ignore audio context errors
  }
}

function awardStar() {
  const bridge = getKidApp()?.bridge;
  if (!bridge) return;
  const p = bridge.profileStore.profile;
  bridge.profileStore.save({ ...p, stars: p.stars + 1 });
}

function drawGlove(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  isFist: boolean,
  isLeft: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(isLeft ? 1 : -1, 1);

  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.28, 0, Math.PI * 2);
  ctx.fillStyle = isFist ? 'rgba(250, 204, 21, 0.28)' : 'rgba(56, 189, 248, 0.24)';
  ctx.fill();

  const grad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.3, radius * 0.15, 0, 0, radius);
  grad.addColorStop(0, isFist ? '#fb7185' : '#60a5fa');
  grad.addColorStop(1, isFist ? '#be123c' : '#1d4ed8');
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(radius * 0.65, radius * 0.22, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = isFist ? '#e11d48' : '#2563eb';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.roundRect(-radius * 0.55, radius * 0.68, radius * 1.1, radius * 0.42, 6);
  ctx.fill();
  ctx.restore();
}

function drawBagScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: BoxingBagEngine,
  hands: (Hand | undefined)[],
  cameraOn: boolean,
  now: number
) {
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  if (engine.shake > 0.02) {
    const mag = engine.shake * 5;
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  if (!cameraOn) {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      20,
      width * 0.5,
      height * 0.42,
      Math.max(width, height) * 0.6
    );
    bg.addColorStop(0, 'rgba(99, 102, 241, 0.18)');
    bg.addColorStop(1, 'rgba(9, 11, 29, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  const theme = BAG_THEMES[engine.themeIndex % BAG_THEMES.length];
  const anchorX = BAG_ANCHOR.x * width;
  const anchorY = BAG_ANCHOR.y * height;
  const unit = Math.min(width, height);
  const persp = 1 / (1 + Math.max(-0.25, engine.depthZ) * 0.42);
  const chainLen = unit * 0.15 * persp;
  const bagH = unit * 0.42 * persp;
  const bagW = unit * 0.19 * persp;

  const swingSin = Math.sin(engine.angle);
  const swingCos = Math.cos(engine.angle);
  const ringX = anchorX + swingSin * chainLen;
  const ringY = anchorY + swingCos * chainLen - engine.depthZ * height * 0.04 + engine.bounceY * height;

  // Ceiling mount
  ctx.save();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(anchorX, anchorY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  // Chain links
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4 * persp;
  const linkCount = 6;
  const linkAngle = Math.atan2(ringY - anchorY, ringX - anchorX) - Math.PI / 2;
  for (let i = 1; i <= linkCount; i++) {
    const t = i / (linkCount + 1);
    const lx = anchorX + (ringX - anchorX) * t;
    const ly = anchorY + (ringY - anchorY) * t;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(linkAngle);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 * persp, 7 * persp, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bag body
  ctx.translate(ringX, ringY);
  ctx.rotate(-engine.angle * 0.85 - engine.whipAngle * 0.45);
  const sx = 1 + engine.squash * 0.12;
  const sy = 1 - engine.squash * 0.08;
  ctx.scale(sx, sy);

  ctx.strokeStyle = theme.trim;
  ctx.lineWidth = 4 * persp;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-bagW * 0.34, 18 * persp);
  ctx.moveTo(0, 0);
  ctx.lineTo(bagW * 0.34, 18 * persp);
  ctx.stroke();

  const bagTop = 14 * persp;
  const grad = ctx.createLinearGradient(-bagW * 0.5, bagTop, bagW * 0.5, bagTop);
  grad.addColorStop(0, theme.body);
  grad.addColorStop(0.35, theme.highlight);
  grad.addColorStop(0.75, theme.body);
  grad.addColorStop(1, '#1e1b4b');

  ctx.save();
  if (engine.flash > 0.02) {
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 28 * engine.flash;
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-bagW / 2, bagTop, bagW, bagH, bagW * 0.28);
  ctx.fill();
  ctx.lineWidth = 3 * persp;
  ctx.strokeStyle = engine.flash > 0.2 ? '#fde047' : 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = theme.trim;
  ctx.fillRect(-bagW / 2 + 4 * persp, bagTop + bagH * 0.12, bagW - 8 * persp, 10 * persp);
  ctx.fillRect(-bagW / 2 + 4 * persp, bagTop + bagH * 0.82, bagW - 8 * persp, 10 * persp);

  const targetY = bagTop + bagH * 0.48;
  ctx.beginPath();
  ctx.arc(0, targetY, bagW * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.fill();
  ctx.lineWidth = 2.5 * persp;
  ctx.strokeStyle = '#fde047';
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.font = `900 ${Math.round(bagW * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, targetY + 1);

  // Active target bullseye in Targets mode
  if (engine.mode === 'targets') {
    const tZone = TARGET_ZONES.find((z) => z.id === engine.targetZone) ?? TARGET_ZONES[0];
    const tx = tZone.ox * bagW * 0.34;
    const ty = bagTop + bagH * 0.5 + tZone.oy * bagH * 0.34;
    const pulse = 1 + Math.sin(now * 0.009) * 0.14;
    const tr = bagW * 0.22 * pulse;
    ctx.save();
    ctx.strokeStyle = '#4ade80';
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.lineWidth = 3.5 * persp;
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, tr * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#4ade80';
    ctx.fill();
    ctx.restore();
  }

  // Localized impact dent
  if (engine.dentAmount > 0.02) {
    const dx = engine.dentX * bagW * 0.36;
    const dy = bagTop + bagH * 0.5 + engine.dentY * bagH * 0.36;
    const dentR = bagW * (0.2 + engine.dentAmount * 0.16);
    const dentGrad = ctx.createRadialGradient(dx, dy, 2, dx, dy, dentR);
    dentGrad.addColorStop(0, `rgba(9, 11, 29, ${0.65 * engine.dentAmount})`);
    dentGrad.addColorStop(0.65, `rgba(15, 23, 42, ${0.32 * engine.dentAmount})`);
    dentGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = dentGrad;
    ctx.beginPath();
    ctx.arc(dx, dy, dentR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(253, 224, 71, ${0.75 * engine.dentAmount})`;
    ctx.lineWidth = 2.5 * persp;
    ctx.beginPath();
    ctx.arc(dx, dy, dentR * (1.1 + (1 - engine.dentAmount) * 0.35), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Glove motion trails
  engine.trails.forEach((trail, idx) => {
    if (trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const alpha = Math.max(0, 1 - p1.age / 0.18) * 0.55;
      ctx.strokeStyle = idx === 0 ? `rgba(251, 113, 133, ${alpha})` : `rgba(96, 165, 250, ${alpha})`;
      ctx.lineWidth = 10 + (i / trail.length) * 14;
      ctx.beginPath();
      ctx.moveTo(p0.x * width, p0.y * height);
      ctx.lineTo(p1.x * width, p1.y * height);
      ctx.stroke();
    }
    ctx.restore();
  });

  // Sparks
  for (const s of engine.sparks) {
    const alpha = 1 - s.age / s.duration;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Comic impact callouts
  for (const b of engine.bursts) {
    const t = b.age / b.duration;
    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const rise = t * 44;
    const scale = 0.85 + Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * 0.3;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(b.x * width, b.y * height - rise);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090b1d';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0);
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.strokeText(b.subtext, 0, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.subtext, 0, 22);
    ctx.restore();
  }

  // Boxing gloves for detected hands
  const gloveRadius = Math.max(20, unit * 0.045);
  hands.forEach((hand, i) => {
    if (!hand) return;
    drawGlove(ctx, hand.palm.x * width, hand.palm.y * height, gloveRadius, hand.fist, i === 0);
  });

  ctx.restore();
}

export default function BoxingBag({
  camera,
  muted,
  onSound,
  onHome,
  onFullscreen,
  onHelp,
  onTouch,
  onCamera
}: Props) {
  const view = useHandView(camera, onHome, onFullscreen);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [engine] = useState(() => new BoxingBagEngine());
  const [unavailable, setUnavailable] = useState(false);
  const [hud, setHud] = useState<HudState>(() => ({
    punches: 0,
    combo: 0,
    bestCombo: 0,
    lastPower: 0,
    bestPower: 0,
    lastSpeedMph: 0,
    bestSpeedMph: 0,
    weight: engine.weight,
    themeIndex: engine.themeIndex,
    mode: engine.mode,
    targetZone: engine.targetZone,
    targetHits: 0,
    blitzActive: false,
    blitzFinished: false,
    blitzTimeLeft: engine.blitzTimeLeft,
    blitzScore: 0,
    blitzBestScore: 0,
    handsSeen: 0,
    ready: !camera
  }));

  const pointerMem = useRef<{ x: number; y: number; t: number; lastHit: number } | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const fallback = useEffectEvent(() => {
    setUnavailable(true);
    onTouch();
  });

  const syncHud = useEffectEvent((handsSeen: number, ready: boolean) => {
    const timeSec = Math.ceil(engine.blitzTimeLeft);
    setHud((prev) => {
      if (
        prev.punches === engine.punches &&
        prev.combo === engine.combo &&
        prev.lastPower === engine.lastPower &&
        prev.lastSpeedMph === engine.lastSpeedMph &&
        prev.weight === engine.weight &&
        prev.themeIndex === engine.themeIndex &&
        prev.mode === engine.mode &&
        prev.targetZone === engine.targetZone &&
        prev.targetHits === engine.targetHits &&
        prev.blitzActive === engine.blitzActive &&
        prev.blitzFinished === engine.blitzFinished &&
        Math.ceil(prev.blitzTimeLeft) === timeSec &&
        prev.blitzScore === engine.blitzScore &&
        prev.handsSeen === handsSeen &&
        prev.ready === ready
      ) {
        return prev;
      }
      return {
        punches: engine.punches,
        combo: engine.combo,
        bestCombo: engine.bestCombo,
        lastPower: engine.lastPower,
        bestPower: engine.bestPower,
        lastSpeedMph: engine.lastSpeedMph,
        bestSpeedMph: engine.bestSpeedMph,
        weight: engine.weight,
        themeIndex: engine.themeIndex,
        mode: engine.mode,
        targetZone: engine.targetZone,
        targetHits: engine.targetHits,
        blitzActive: engine.blitzActive,
        blitzFinished: engine.blitzFinished,
        blitzTimeLeft: engine.blitzTimeLeft,
        blitzScore: engine.blitzScore,
        blitzBestScore: engine.blitzBestScore,
        handsSeen,
        ready
      };
    });
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const session = new AbortController();
    const app = getKidApp();
    const detect = camera && app ? trackHands(app, video, session.signal, fallback) : undefined;

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      if (session.signal.aborted) return;
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      let hands: (Hand | undefined)[] = [undefined, undefined];
      let ready = !camera;
      if (detect) {
        const res = detect(now, w, h);
        if (res) {
          hands = res;
          ready = true;
        }
      }

      for (const idx of [0, 1] as const) {
        const hnd = hands[idx];
        const hit = engine.trackHand(idx, hnd?.palm, Boolean(hnd?.fist), now, hnd?.span, hnd?.seen);
        if (hit) {
          if (!mutedRef.current) playPunchSound(hit.power, hit.hitTarget);
          if (engine.punches > 0 && engine.punches % 15 === 0) awardStar();
        }
      }

      const blitzEnded = engine.step(dt, now);
      if (blitzEnded) {
        if (!mutedRef.current) playBellSound(true);
        if (engine.punches > 0) awardStar();
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      drawBagScene(ctx, w, h, engine, hands, camera, now);
      ctx.restore();

      const seenCount = hands.filter((hnd) => hnd && now - hnd.seen < 220).length;
      syncHud(seenCount, ready);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      session.abort();
      cancelAnimationFrame(rafId);
    };
  }, [camera, engine]);

  const handlePointerPunch = (clientX: number, clientY: number, isDown: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    const now = performance.now();

    const seg = engine.getBagSegment();
    const dist = Math.hypot(nx - seg.center.x, ny - seg.center.y);

    if (isDown) {
      pointerMem.current = { x: nx, y: ny, t: now, lastHit: 0 };
      if (dist <= 0.28) {
        const vx = nx <= seg.center.x ? 1.1 : -1.1;
        const vy = (ny - seg.center.y) * 1.4;
        const hit = engine.applyHit(0, 62, 54, vx, vy, nx, ny, now);
        pointerMem.current.lastHit = now;
        if (!muted) playPunchSound(hit.power, hit.hitTarget);
        if (engine.punches % 15 === 0) awardStar();
        syncHud(hud.handsSeen, hud.ready);
      }
      return;
    }

    const prev = pointerMem.current;
    if (!prev) return;
    const dt = Math.max(0.01, (now - prev.t) / 1000);
    const vx = (nx - prev.x) / dt;
    const vy = (ny - prev.y) / dt;
    const speed = Math.hypot(vx, vy);
    prev.x = nx;
    prev.y = ny;
    prev.t = now;

    if (dist <= 0.27 && speed >= 0.45 && now - prev.lastHit > 160) {
      const { power, speedMph } = speedToMetrics(speed, true);
      const hit = engine.applyHit(0, power, speedMph, vx, vy, nx, ny, now);
      prev.lastHit = now;
      if (!muted) playPunchSound(hit.power, hit.hitTarget);
      if (engine.punches % 15 === 0) awardStar();
      syncHud(hud.handsSeen, hud.ready);
    }
  };

  const activeTarget = TARGET_ZONES.find((z) => z.id === hud.targetZone);

  const hint = unavailable
    ? 'Camera unavailable. Tap or swipe the bag to punch!'
    : camera && !hud.ready
      ? 'Starting camera…'
      : camera && hud.handsSeen === 0
        ? 'Show your hands and punch in the air — straight jabs or hooks!'
        : camera
          ? 'Punch fast in the air! Pull back before throwing your next punch.'
          : 'Tap or swipe fast across the bag to punch!';

  return (
    <section
      className="boxing-stage hand-stage"
      data-tools={view.tools}
      aria-label="Air Boxing"
      onPointerDown={() => setUnavailable(false)}
    >
      <div className="boxing-arena" data-camera={camera}>
        <video ref={videoRef} playsInline muted {...view.videoProps} />
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handlePointerPunch(e.clientX, e.clientY, true)}
          onPointerMove={(e) => {
            if (e.buttons > 0) handlePointerPunch(e.clientX, e.clientY, false);
          }}
          onPointerUp={() => {
            pointerMem.current = null;
          }}
        />
      </div>

      {view.bar}

      <header>
        <div className="boxing-pill-group" role="group" aria-label="Game mode">
          {(
            [
              ['free', 'Free Bag'],
              ['targets', 'Targets'],
              ['blitz', '30s Blitz']
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={hud.mode === m}
              onClick={() => {
                engine.mode = m;
                if (m === 'blitz') {
                  engine.startBlitz();
                  if (!muted) playBellSound(false);
                } else {
                  engine.blitzActive = false;
                  engine.blitzFinished = false;
                }
                syncHud(hud.handsSeen, hud.ready);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="boxing-pill-group" role="group" aria-label="Bag weight">
          {(Object.keys(BAG_WEIGHTS) as BagWeight[]).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={hud.weight === w}
              onClick={() => {
                engine.weight = w;
                syncHud(hud.handsSeen, hud.ready);
              }}
            >
              {BAG_WEIGHTS[w].label}
            </button>
          ))}
        </div>

        <div className="boxing-pill-group" role="group" aria-label="Bag color">
          {BAG_THEMES.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={hud.themeIndex === idx}
              onClick={() => {
                engine.themeIndex = idx;
                syncHud(hud.handsSeen, hud.ready);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="boxing-hud">
        <div className="boxing-stat-card" aria-live="polite">
          <div className="boxing-stat-label">Punch Power</div>
          <div className="boxing-stat-value">{hud.lastPower}%</div>
          <div className="boxing-meter-track">
            <div className="boxing-meter-fill" style={{ width: `${hud.lastPower}%` }} />
          </div>
          <div className="boxing-stat-sub">Best: {hud.bestPower}%</div>
        </div>

        <div className="boxing-center-pill">
          {hud.mode === 'blitz' ? (
            <>
              <div>
                ⏱ {Math.ceil(hud.blitzTimeLeft)}s • 🏆 {hud.blitzScore} pts
              </div>
              {!hud.blitzActive && (
                <button
                  type="button"
                  className="boxing-blitz-btn"
                  onClick={() => {
                    engine.startBlitz();
                    if (!muted) playBellSound(false);
                    syncHud(hud.handsSeen, hud.ready);
                  }}
                >
                  {hud.blitzFinished ? `Bell! Best ${hud.blitzBestScore} • Play Again` : 'Start 30s Round'}
                </button>
              )}
            </>
          ) : hud.mode === 'targets' ? (
            <>
              <div className="boxing-target-badge">🎯 {activeTarget?.label}</div>
              <div>
                🥊 {hud.punches} • Hits: {hud.targetHits}
                {hud.combo > 1 ? ` • 🔥 ${hud.combo}x` : ''}
              </div>
            </>
          ) : (
            <div>
              🥊 {hud.punches} {hud.punches === 1 ? 'Punch' : 'Punches'}
              {hud.combo > 1 ? ` • 🔥 ${hud.combo}x` : ''}
            </div>
          )}
        </div>

        <div className="boxing-stat-card" aria-live="polite">
          <div className="boxing-stat-label">Punch Speed</div>
          <div className="boxing-stat-value">{hud.lastSpeedMph} mph</div>
          <div className="boxing-stat-sub">Fastest: {hud.bestSpeedMph} mph</div>
        </div>
      </div>

      <footer>
        <p className="boxing-hint">{hint}</p>
        <button type="button" className="boxing-tool-btn" onClick={camera ? onTouch : onCamera}>
          {camera ? '✋ Use touch' : '📷 Use camera'}
        </button>
        <button type="button" className="boxing-tool-btn" onClick={onSound}>
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
        <button type="button" className="boxing-tool-btn" onClick={onHelp}>
          ❓ Rules
        </button>
        <button
          type="button"
          className="boxing-tool-btn"
          onClick={() => {
            engine.resetStats();
            syncHud(hud.handsSeen, hud.ready);
          }}
        >
          🔄 Reset
        </button>
      </footer>
    </section>
  );
}
