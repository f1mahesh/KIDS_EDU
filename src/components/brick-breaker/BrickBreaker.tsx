import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { getKidApp } from '../../types/kidapp';
import { trackHands, type Hand } from '../handTracking';
import { useHandView } from '../useHandView';
import { BrickBreakerEngine, type PowerUpType } from './brickEngine';
import './brickBreaker.css';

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
  level: number;
  score: number;
  bestScore: number;
  lives: number;
  gameOver: boolean;
  awaitingNextLevel: boolean;
  gesturePct: number;
  exitPct: number;
  handsSeen: number;
  ready: boolean;
}

const POWERUP_META: Record<PowerUpType, { label: string; color: string }> = {
  wide: { label: '↔ WIDE', color: '#38bdf8' },
  multi: { label: '⚡ 3x', color: '#4ade80' },
  fire: { label: '🔥 FIRE', color: '#fb923c' }
};

function playTone(freq: number, dur = 0.08, type: OscillatorType = 'sine', vol = 0.16) {
  const ctx = getKidApp()?.AudioEngine.getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  } catch {
    // Ignore audio errors
  }
}

function awardStar() {
  const bridge = getKidApp()?.bridge;
  if (!bridge) return;
  const p = bridge.profileStore.profile;
  bridge.profileStore.save({ ...p, stars: p.stars + 1 });
}

function drawBrickScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: BrickBreakerEngine,
  hands: (Hand | undefined)[],
  cameraOn: boolean
) {
  ctx.clearRect(0, 0, width, height);

  if (!cameraOn) {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.35,
      20,
      width * 0.5,
      height * 0.35,
      Math.max(width, height) * 0.65
    );
    bg.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  // Bricks
  for (const b of engine.bricks) {
    const bx = b.x * width;
    const by = b.y * height;
    const bw = b.w * width;
    const bh = b.h * height;

    ctx.save();
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 7);
    ctx.fill();

    // Top glossy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, bw - 4, bh * 0.38, 5);
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = b.hp > 1 ? '#fef08a' : 'rgba(255,255,255,0.35)';
    ctx.stroke();

    if (b.powerUp) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${Math.max(10, Math.round(bh * 0.52))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.powerUp === 'multi' ? '⚡' : b.powerUp === 'fire' ? '🔥' : '↔', bx + bw * 0.5, by + bh * 0.52);
    }
    ctx.restore();
  }

  // Falling power-ups
  for (const p of engine.powerUps) {
    const meta = POWERUP_META[p.type];
    const px = p.x * width;
    const py = p.y * height;
    ctx.save();
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.roundRect(px - 34, py - 13, 68, 26, 13);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#090b1d';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label, px, py + 1);
    ctx.restore();
  }

  // Paddle
  const pw = engine.paddleW * width;
  const ph = 0.028 * height;
  const px = engine.paddleX * width - pw * 0.5;
  const py = 0.84 * height - ph * 0.5;
  ctx.save();
  if (engine.paddleFlash > 0.05) {
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 22 * engine.paddleFlash;
  }
  const pGrad = ctx.createLinearGradient(px, py, px + pw, py);
  pGrad.addColorStop(0, '#38bdf8');
  pGrad.addColorStop(0.5, '#e0f2fe');
  pGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, ph * 0.5);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();

  // Balls & rainbow color-shifting trails
  const unit = Math.min(width, height);
  for (const ball of engine.balls) {
    const br = ball.radius * unit;
    const ballColor = ball.fire ? '#fde047' : `hsl(${Math.round(ball.hue)}, 95%, 65%)`;
    const glowColor = ball.fire ? '#fb923c' : `hsl(${Math.round(ball.hue)}, 95%, 55%)`;

    for (let i = 0; i < ball.trail.length; i++) {
      const tp = ball.trail[i];
      const frac = (i + 1) / ball.trail.length;
      ctx.beginPath();
      ctx.arc(tp.x * width, tp.y * height, br * frac * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = ball.fire
        ? `hsla(28, 96%, 60%, ${frac * 0.45})`
        : `hsla(${Math.round(tp.hue)}, 95%, 62%, ${frac * 0.42})`;
      ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = ball.fire ? 22 : 15;
    ctx.fillStyle = ballColor;
    ctx.beginPath();
    ctx.arc(ball.x * width, ball.y * height, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  // Sparks
  for (const sp of engine.sparks) {
    const alpha = Math.max(0, 1 - sp.age / sp.duration);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x * width, sp.y * height, sp.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Callouts
  for (const c of engine.callouts) {
    const t = c.age / c.duration;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#090b1d';
    ctx.strokeText(c.text, c.x * width, c.y * height - t * 28);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x * width, c.y * height - t * 28);
    ctx.restore();
  }

  // Subtle hand pointer indicator
  for (const hand of hands) {
    if (!hand) continue;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hand.palm.x * width, hand.palm.y * height, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    ctx.restore();
  }
}

export default function BrickBreaker({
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
  const [engine] = useState(() => new BrickBreakerEngine());
  const [unavailable, setUnavailable] = useState(false);
  const [exitGestureOn, setExitGestureOn] = useState(true);
  const [hud, setHud] = useState<HudState>(() => ({
    level: engine.level,
    score: engine.score,
    bestScore: engine.bestScore,
    lives: engine.lives,
    gameOver: engine.gameOver,
    awaitingNextLevel: engine.awaitingNextLevel,
    gesturePct: 0,
    exitPct: 0,
    handsSeen: 0,
    ready: !camera
  }));

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const exitGestureRef = useRef(exitGestureOn);
  exitGestureRef.current = exitGestureOn;
  const onHomeEvent = useEffectEvent(onHome);
  const pointerPrev = useRef<{ y: number; t: number } | null>(null);

  const fallback = useEffectEvent(() => {
    setUnavailable(true);
    onTouch();
  });

  const syncHud = useEffectEvent((handsSeen: number, ready: boolean) => {
    const gesturePct = Math.round(engine.gestureProgress * 100);
    const exitPct = Math.round(engine.exitProgress * 100);
    setHud((prev) => {
      if (
        prev.level === engine.level &&
        prev.score === engine.score &&
        prev.lives === engine.lives &&
        prev.gameOver === engine.gameOver &&
        prev.awaitingNextLevel === engine.awaitingNextLevel &&
        prev.gesturePct === gesturePct &&
        prev.exitPct === exitPct &&
        prev.handsSeen === handsSeen &&
        prev.ready === ready
      ) {
        return prev;
      }
      return {
        level: engine.level,
        score: engine.score,
        bestScore: engine.bestScore,
        lives: engine.lives,
        gameOver: engine.gameOver,
        awaitingNextLevel: engine.awaitingNextLevel,
        gesturePct,
        exitPct,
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

      const activeHand = hands.find((hnd) => hnd && now - hnd.seen < 200);
      if (camera) {
        engine.updateHand(activeHand?.palm, now, activeHand?.span, activeHand?.seen);
        const openPalm = Boolean(activeHand && activeHand.raised.filter(Boolean).length >= 3);
        const triggered = engine.updateMenuGesture(openPalm, dt);
        if (triggered && !mutedRef.current) {
          playTone(784, 0.2, 'triangle', 0.18);
        }

        const bothFists = Boolean(
          exitGestureRef.current &&
            hands[0] &&
            hands[1] &&
            now - hands[0].seen < 200 &&
            now - hands[1].seen < 200 &&
            hands[0].fist &&
            hands[1].fist
        );
        if (engine.updateExitGesture(bothFists, dt)) {
          if (!mutedRef.current) playTone(330, 0.18, 'sine', 0.15);
          onHomeEvent();
          return;
        }
      }

      const events = engine.step(dt, now);
      if (!mutedRef.current) {
        if (events.smashHit) playTone(520, 0.14, 'sawtooth', 0.18);
        else if (events.paddleHit) playTone(340, 0.07, 'triangle', 0.15);
        if (events.brickBroken) playTone(460 + Math.min(400, engine.combo * 35), 0.07, 'sine', 0.13);
        if (events.wallHit) playTone(220, 0.04, 'sine', 0.07);
        if (events.powerUpCaught) playTone(880, 0.18, 'triangle', 0.16);
        if (events.lifeLost) playTone(150, 0.25, 'sawtooth', 0.15);
        if (events.levelCleared) playTone(988, 0.3, 'triangle', 0.2);
      }
      if (events.levelCleared) awardStar();

      ctx.save();
      ctx.scale(dpr, dpr);
      drawBrickScene(ctx, w, h, engine, hands, camera);
      ctx.restore();

      const seenCount = hands.filter((hnd) => hnd && now - hnd.seen < 200).length;
      syncHud(seenCount, ready);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      session.abort();
      cancelAnimationFrame(rafId);
    };
  }, [camera, engine]);

  const handlePointerMove = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    const now = performance.now();
    let vy = 0;
    if (pointerPrev.current) {
      const dt = Math.max(0.01, (now - pointerPrev.current.t) / 1000);
      vy = (ny - pointerPrev.current.y) / dt;
    }
    pointerPrev.current = { y: ny, t: now };
    engine.setPointerX(nx, vy);
  };

  const hint = unavailable
    ? 'Camera unavailable. Slide a finger or mouse to move the paddle!'
    : camera && !hud.ready
      ? 'Starting camera…'
      : camera && hud.handsSeen === 0
        ? 'Show one hand to steer the paddle!'
        : camera
          ? exitGestureOn
            ? 'Slide hand to steer • Flick up for Smash • Hold ✊✊ to exit'
            : 'Move your hand left & right. Flick up or forward for a Fire Smash!'
          : 'Slide left & right to bounce the ball. Flick up for a Fire Smash!';

  return (
    <section
      className="brick-stage hand-stage"
      data-tools={view.tools}
      aria-label="Air Brick Breaker"
      onPointerDown={() => setUnavailable(false)}
    >
      <div className="brick-arena" data-camera={camera}>
        <video ref={videoRef} playsInline muted {...view.videoProps} />
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handlePointerMove(e.clientX, e.clientY)}
          onPointerMove={(e) => {
            if (!camera || e.buttons > 0) handlePointerMove(e.clientX, e.clientY);
          }}
        />
      </div>

      {view.bar}

      <div className="brick-hud">
        <div className="brick-pill">🧱 Level {hud.level}</div>
        <div className="brick-pill">🏆 {hud.score} pts</div>
        <div className="brick-pill" aria-label={`${hud.lives} lives remaining`}>
          {'❤️'.repeat(Math.max(0, hud.lives)) || '💔'}
        </div>
      </div>

      {camera && exitGestureOn && hud.exitPct > 5 && (
        <div className="brick-exit-pill" role="status" aria-live="polite">
          ✊✊ Hold both fists to exit…
          <div className="brick-gesture-bar">
            <div className="brick-gesture-fill" style={{ width: `${hud.exitPct}%` }} />
          </div>
        </div>
      )}

      {(hud.gameOver || hud.awaitingNextLevel) && (
        <div className="brick-overlay" role="dialog" aria-label={hud.gameOver ? 'Game over' : 'Level complete'}>
          <h2>{hud.gameOver ? 'Great Rally!' : `Level ${hud.level} Clear!`}</h2>
          <p>
            Score: {hud.score} pts • Best: {hud.bestScore} pts
          </p>
          {camera && (
            <>
              <p>✋ Hold your hand open to {hud.gameOver ? 'Play Again' : `Start Level ${hud.level + 1}`}</p>
              <div className="brick-gesture-bar" aria-label="Gesture progress">
                <div className="brick-gesture-fill" style={{ width: `${hud.gesturePct}%` }} />
              </div>
            </>
          )}
          <button
            type="button"
            className="brick-play-btn"
            onClick={() => {
              if (hud.gameOver) engine.resetGame();
              else engine.startNextLevel();
              syncHud(hud.handsSeen, hud.ready);
            }}
          >
            {hud.gameOver ? 'Play Again' : `Next: Level ${hud.level + 1}`}
          </button>
        </div>
      )}

      <footer>
        <p className="brick-hint">{hint}</p>
        <button type="button" className="brick-tool-btn" onClick={camera ? onTouch : onCamera}>
          {camera ? '✋ Use touch' : '📷 Use camera'}
        </button>
        <button type="button" className="brick-tool-btn" onClick={onSound}>
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
        {camera && (
          <button
            type="button"
            className="brick-tool-btn"
            aria-pressed={exitGestureOn}
            onClick={() => {
              engine.exitProgress = 0;
              setExitGestureOn((v) => !v);
            }}
          >
            ✊ Exit gesture: {exitGestureOn ? 'On' : 'Off'}
          </button>
        )}
        <button type="button" className="brick-tool-btn" onClick={onHelp}>
          ❓ Rules
        </button>
        <button
          type="button"
          className="brick-tool-btn"
          onClick={() => {
            engine.resetGame();
            syncHud(hud.handsSeen, hud.ready);
          }}
        >
          🔄 Reset
        </button>
      </footer>
    </section>
  );
}
