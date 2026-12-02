/* Neon Snake 3D AR — Modern 3D Perspective Snake with AR Hand-Pointer & Touch Joystick */

(function (app) {
  'use strict';

  const {
    AudioEngine,
    pickRandomTreasure,
    drawTreasureCanvasItem,
    SNAKE_SPEED_PRESETS: SPEED_PRESETS,
    SNAKE_CREATURES: SKINS,
    SNAKE_WORLDS: WORLDS,
    getCreatureSegmentStyle
  } = app;

  const ARENA_HALF = 12.0;
  const STEP_DIST = 0.22;
  const SEG_SPACING = 0.68;

  const MEDIAPIPE_CDN =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
  const MEDIAPIPE_WASM =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
  const MEDIAPIPE_MODEL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  class Snake3DGame {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas.getContext('2d');
      this.onScore = options.onScore || (() => {});
      this.onFinish = options.onFinish || (() => {});
      this.onStatus = options.onStatus || (() => {});

      this.video = document.createElement('video');
      this.video.playsInline = true;
      this.video.muted = true;

      // Optical motion fallback canvas
      this.motionCanvas = document.createElement('canvas');
      this.motionCanvas.width = 80;
      this.motionCanvas.height = 60;
      this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
      this.prevFrame = null;

      // MediaPipe HandLandmarker
      this.handLandmarker = null;
      this.mpLoading = false;
      this.mpReady = false;
      this.lastVideoTime = -1;
      this.detectedHands = [];
      this.arPointer = null; // { x, y, pinch }

      this.stream = null;
      this.hasCamera = false;
      this.showCamera = true;
      this.cameraMode = 'chase'; // 'chase' | 'sky'
      this.running = false;
      this.rafId = null;
      this.timerId = null;

      this.speed = 'slow';
      this.skinKey = 'dragon';
      this.worldKey = 'cyber';
      this.playMode = 'endless'; // 'endless' | 'timed'

      this.score = 0;
      this.stars = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.timeLeft = 90;
      this.tick = 0;
      this.shields = 3;
      this.invulnTimer = 0;
      this.shakeFrames = 0;

      // Snake 3D state
      this.headX = 0;
      this.headZ = 2;
      this.heading = Math.PI; // Facing -Z (into the screen)
      this.targetHeading = null;
      this.manualTurnDir = 0;
      this.keyAxes = { x: 0, y: 0 };
      this.targetSegments = 7;
      this.trail = [];
      this.pulseWaves = [];
      this.mouthOpen = 0;

      // Power-ups & camera smoothing
      this.boostTimer = 0;
      this.magnetTimer = 0;
      this.camPos = { x: 0, y: 8.5, z: 12 };
      this.camLook = { x: 0, y: 0, z: 0 };
      this.camYaw = 0;

      // Touch Virtual Joystick
      this.joystick = { active: false, originX: 0, originY: 0, curX: 0, curY: 0, dx: 0, dy: 0 };

      // World objects
      this.orbs = [];
      this.obstacles = [];
      this.particles = [];
      this.popups = [];
      this.bgStars = Array.from({ length: 42 }, () => ({
        x: Math.random(),
        y: Math.random() * 0.45,
        r: 0.8 + Math.random() * 1.8,
        tw: Math.random() * Math.PI * 2
      }));

      this._bindPointer();
      this._onResize = () => {
        if (this.running) this._syncCanvasSize();
      };
      window.addEventListener('resize', this._onResize);
    }

    _syncCanvasSize() {
      const vw = Math.max(320, window.innerWidth || 640);
      const vh = Math.max(320, window.innerHeight || 480);
      const w = Math.max(480, Math.min(960, vw));
      const h = Math.max(360, Math.round((w * vh) / vw));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
        this.motionCanvas.width = 80;
        this.motionCanvas.height = Math.max(46, Math.round((80 * h) / w));
        this.prevFrame = null;
      }
    }

    _bindPointer() {
      let activeId = null;
      const updateStick = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const sx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
        const sy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
        const dx = sx - this.joystick.originX;
        const dy = sy - this.joystick.originY;
        const maxR = 54;
        const dist = Math.hypot(dx, dy) || 1;
        const clamped = Math.min(maxR, dist);
        this.joystick.curX = this.joystick.originX + (dx / dist) * clamped;
        this.joystick.curY = this.joystick.originY + (dy / dist) * clamped;
        this.joystick.dx = (dx / dist) * (clamped / maxR);
        this.joystick.dy = (dy / dist) * (clamped / maxR);
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.running) return;
        activeId = e.pointerId;
        this.canvas.setPointerCapture(e.pointerId);
        const rect = this.canvas.getBoundingClientRect();
        const sx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
        const sy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
        this.joystick.active = true;
        this.joystick.originX = sx;
        this.joystick.originY = sy;
        this.joystick.curX = sx;
        this.joystick.curY = sy;
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.running || !this.joystick.active || e.pointerId !== activeId) return;
        updateStick(e);
      });

      const endStick = (e) => {
        if (e.pointerId !== activeId) return;
        activeId = null;
        this.joystick.active = false;
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      };
      this.canvas.addEventListener('pointerup', endStick);
      this.canvas.addEventListener('pointercancel', endStick);
    }

    setSpeed(speedKey) {
      this.speed = SPEED_PRESETS[speedKey] ? speedKey : 'slow';
      const preset = SPEED_PRESETS[this.speed];
      this.shields = preset.shields;
      this._buildObstacles();
      this.onStatus(`🐍 ${preset.label} — Eat glowing 3D orbs to keep growing!`);
    }

    setSkin(skinKey) {
      this.skinKey = SKINS[skinKey] ? skinKey : 'dragon';
    }

    setWorld(worldKey) {
      this.worldKey = WORLDS[worldKey] ? worldKey : 'cyber';
    }

    setPlayMode(mode) {
      this.playMode = mode === 'timed' ? 'timed' : 'endless';
      if (this.running) {
        this.start(this.speed, this.skinKey, this.worldKey, this.playMode);
      }
    }

    toggleCameraView() {
      this.cameraMode = this.cameraMode === 'chase' ? 'sky' : 'chase';
      return this.cameraMode;
    }

    toggleARBackdrop() {
      this.showCamera = !this.showCamera;
      return this.showCamera;
    }

    setManualTurn(dir) {
      this.manualTurnDir = dir;
    }

    setKeyAxis(axis, val) {
      this.keyAxes[axis] = val;
    }

    triggerBoost() {
      if (!this.running) return;
      if (this.boostTimer < 12) {
        if (AudioEngine) AudioEngine.magic();
        this._addPopup(this.canvas.width / 2, this.canvas.height * 0.34, '⚡ TURBO SLITHER!', '#38bdf8');
      }
      this.boostTimer = Math.max(this.boostTimer, 70);
    }

    async _initMediaPipeHands() {
      if (this.mpReady || this.mpLoading) return;
      if (window.location.protocol === 'file:' || !navigator.onLine) {
        return;
      }
      this.mpLoading = true;
      try {
        const visionPkg = await import(MEDIAPIPE_CDN);
        const { FilesetResolver, HandLandmarker } = visionPkg;
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL,
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numHands: 2
        });
        this.mpReady = true;
        if (this.running && this.hasCamera) {
          this.onStatus('🖐️ AR Hand Pointer Ready! Point finger to steer, pinch or 2 hands for Turbo!');
        }
      } catch (_) {
        this.mpReady = false;
      } finally {
        this.mpLoading = false;
      }
    }

    async start(
      speedKey = this.speed,
      skinKey = this.skinKey,
      worldKey = this.worldKey,
      playMode = this.playMode
    ) {
      this.stop();
      const round = this.motionRound = {};
      this._syncCanvasSize();
      this.speed = SPEED_PRESETS[speedKey] ? speedKey : 'slow';
      this.skinKey = SKINS[skinKey] ? skinKey : 'dragon';
      this.worldKey = WORLDS[worldKey] ? worldKey : 'cyber';
      this.playMode = playMode === 'timed' ? 'timed' : 'endless';

      const preset = SPEED_PRESETS[this.speed];
      this.score = 0;
      this.stars = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.timeLeft = preset.duration;
      this.tick = 0;
      this.shields = preset.shields;
      this.invulnTimer = 45;
      this.shakeFrames = 0;

      this.headX = 0;
      this.headZ = 2.5;
      this.heading = Math.PI;
      this.targetHeading = null;
      this.manualTurnDir = 0;
      this.keyAxes = { x: 0, y: 0 };
      this.targetSegments = 7;
      this.pulseWaves = [];
      this.mouthOpen = 0;
      this.boostTimer = 0;
      this.magnetTimer = 0;
      this.detectedHands = [];
      this.arPointer = null;
      this.prevFrame = null;

      this.trail = [];
      for (let i = 0; i < 45; i++) {
        this.trail.push({
          x: this.headX,
          z: this.headZ + i * STEP_DIST
        });
      }

      this.camPos = { x: 0, y: 7.5, z: 11.5 };
      this.camLook = { x: 0, y: 0, z: -1 };
      this.camYaw = 0;

      this.orbs = [];
      this.obstacles = [];
      this.particles = [];
      this.popups = [];

      this._buildObstacles();
      for (let i = 0; i < 6; i++) {
        this._spawnOrb(i === 5 ? 'golden' : 'point');
      }

      this.running = true;
      this.video.setAttribute('playsinline', '');
      this.video.setAttribute('webkit-playsinline', '');
      this.onStatus('📷 Starting AR Hand Camera...');

      await this._startCamera();
      if (this.motionRound !== round) return;
      if (this.hasCamera) {
        this._initMediaPipeHands();
      }
      this._emitScore();

      this.timerId = setInterval(() => {
        if (!this.running || app.isMotionPaused(this)) return;
        if (this.playMode === 'timed') {
          this.timeLeft -= 1;
          this._emitScore();
          if (this.timeLeft <= 0) {
            this._finishGame('⏱️ Time Up!');
          }
        }
      }, 1000);

      app.beginMotionCountdown(this);
      this._render();
      const loop = (now) => {
        if (!this.running) return;
        if (!app.isMotionPaused(this, now)) {
          this._update();
          this._render();
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    async _startCamera() {
      if (this.cameraInput === false || !navigator.mediaDevices?.getUserMedia) {
        app.stopMotionCamera(this);
        this.onStatus('🐍 Drag anywhere, use Arrow Keys, or tap Left/Right to steer!');
        return;
      }
      const request = this.motionCapture = {};
      try {
        if (!await app.captureMotionStream(this, request, {
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        }) || this.motionCapture !== request) return;
        this.video.srcObject = this.stream;
        await this.video.play();
        if (this.motionCapture !== request) return;
        this.hasCamera = true;
        this.onStatus(
          this.mpReady
            ? '🖐️ AR Hand Pointer Ready! Move finger to steer, pinch for Turbo!'
            : '🙌 AR Camera Active! Wave left/right to steer or drag on screen!'
        );
      } catch (_) {
        if (this.motionCapture !== request) return;
        app.stopMotionCamera(this);
        this.onStatus('🐍 3D Arena Mode (Camera off) — Drag, tap ↺ ↻, or use Arrow Keys!');
      }
    }

    stop() {
      app.endMotionCountdown(this);
      this.motionRound = null;
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      app.stopMotionCamera(this);
    }

    _finishGame(reason = '🏁 Great Run!') {
      const finalScore = this.score;
      const finalLength = this.targetSegments;
      const finalStars = this.stars;
      this.stop();
      this.onFinish({
        score: finalScore,
        length: finalLength,
        stars: finalStars,
        reason
      });
    }

    _emitScore(extra = {}) {
      this.onScore({
        score: this.score,
        length: this.targetSegments,
        combo: this.combo,
        stars: this.stars,
        shields: this.shields,
        timeLeft: this.timeLeft,
        playMode: this.playMode,
        ...extra
      });
    }

    _buildObstacles() {
      const preset = SPEED_PRESETS[this.speed] || SPEED_PRESETS.slow;
      this.obstacles = [];
      const count = preset.obstacles || 0;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + 0.45;
        const rad = i % 2 === 0 ? 5.6 : 8.8;
        const ox = Math.cos(ang) * rad;
        const oz = Math.sin(ang) * rad;
        if (Math.hypot(ox - this.headX, oz - this.headZ) < 3.2) continue;
        this.obstacles.push({
          x: ox,
          z: oz,
          r: 0.72,
          h: 2.3 + (i % 2) * 0.7
        });
      }
    }

    _freeSpot(margin = 2.0) {
      for (let attempt = 0; attempt < 25; attempt++) {
        const x = (Math.random() * 2 - 1) * (ARENA_HALF - margin);
        const z = (Math.random() * 2 - 1) * (ARENA_HALF - margin);
        if (Math.hypot(x - this.headX, z - this.headZ) < 2.8) continue;
        let blocked = false;
        for (const obs of this.obstacles) {
          if (Math.hypot(x - obs.x, z - obs.z) < 1.8) {
            blocked = true;
            break;
          }
        }
        if (!blocked) return { x, z };
      }
      return { x: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 8 };
    }

    _spawnOrb(forceKind = null) {
      const spot = this._freeSpot(1.6);
      let kind = forceKind;
      if (!kind) {
        const r = Math.random();
        if (r < 0.09) kind = 'magnet';
        else if (r < 0.18) kind = 'turbo';
        else if (r < 0.34 && pickRandomTreasure) kind = 'treasure';
        else if (r < 0.48) kind = 'golden';
        else kind = 'point';
      }

      const palette = ['#ff4d6d', '#38bdf8', '#4ade80', '#fbbf24', '#c084fc'];
      const color = palette[Math.floor(Math.random() * palette.length)];
      const mat = kind === 'treasure' && pickRandomTreasure ? pickRandomTreasure() : null;

      this.orbs.push({
        kind,
        x: spot.x,
        z: spot.z,
        yOffset: 0.55,
        color: mat ? mat.glow : color,
        mat,
        phase: Math.random() * Math.PI * 2,
        life: kind === 'point' ? 99999 : 650
      });
    }

    _drawVideoCover(targetCtx, tw, th) {
      const vw = this.video.videoWidth || tw;
      const vh = this.video.videoHeight || th;
      const scale = Math.max(tw / vw, th / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (tw - dw) / 2;
      const dy = (th - dh) / 2;
      targetCtx.save();
      targetCtx.scale(-1, 1);
      targetCtx.drawImage(this.video, -(dx + dw), dy, dw, dh);
      targetCtx.restore();
    }

    _detectARHand() {
      this.arPointer = null;
      if (!this.hasCamera || this.video.readyState < 2) return;

      if (this.mpReady && this.handLandmarker) {
        try {
          if (this.video.currentTime !== this.lastVideoTime) {
            this.lastVideoTime = this.video.currentTime;
            const res = this.handLandmarker.detectForVideo(this.video, performance.now());
            this.detectedHands = [];
            if (res && res.landmarks && res.landmarks.length > 0) {
              for (const lm of res.landmarks) {
                const indexTip = lm[8] || lm[9] || lm[0];
                const thumbTip = lm[4] || lm[0];
                const pinchDist = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y);
                this.detectedHands.push({
                  x: 1 - indexTip.x,
                  y: indexTip.y,
                  pinch: pinchDist < 0.055,
                  landmarks: lm.map((p) => ({ x: 1 - p.x, y: p.y }))
                });
              }
            }
          }

          if (this.detectedHands.length > 0) {
            const primary = this.detectedHands[0];
            this.arPointer = {
              x: primary.x,
              y: primary.y,
              pinch: primary.pinch || this.detectedHands.length >= 2
            };
            if (this.arPointer.pinch) {
              this.boostTimer = Math.max(this.boostTimer, 16);
            }
            return;
          }
        } catch (_) {
          // Fall through to optical motion fallback
        }
      }

      // Optical motion steering fallback
      const mw = this.motionCanvas.width;
      const mh = this.motionCanvas.height;
      this._drawVideoCover(this.motionCtx, mw, mh);
      const data = this.motionCtx.getImageData(0, 0, mw, mh).data;
      if (!this.prevFrame) {
        this.prevFrame = new Uint8ClampedArray(data);
        return;
      }

      let sumX = 0;
      let sumY = 0;
      let count = 0;
      for (let y = Math.round(mh * 0.14); y < Math.round(mh * 0.9); y++) {
        for (let x = 0; x < mw; x++) {
          const idx = (y * mw + x) * 4;
          const diff =
            Math.abs(data[idx] - this.prevFrame[idx]) +
            Math.abs(data[idx + 1] - this.prevFrame[idx + 1]) +
            Math.abs(data[idx + 2] - this.prevFrame[idx + 2]);
          if (diff > 54) {
            sumX += x;
            sumY += y;
            count++;
          }
        }
      }
      this.prevFrame.set(data);

      if (count > 24) {
        this.arPointer = {
          x: sumX / count / mw,
          y: sumY / count / mh,
          pinch: false
        };
      }
    }

    _shortestAngleDiff(target, current) {
      let d = (target - current) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    }

    _update() {
      this.tick += 1;
      if (this.boostTimer > 0) this.boostTimer -= 1;
      if (this.magnetTimer > 0) this.magnetTimer -= 1;
      if (this.invulnTimer > 0) this.invulnTimer -= 1;
      if (this.shakeFrames > 0) this.shakeFrames -= 1;

      if (this.comboTimer > 0) {
        this.comboTimer -= 1;
        if (this.comboTimer === 0 && this.combo > 1) {
          this.combo = 1;
          this._emitScore();
        }
      }

      this._detectARHand();

      const preset = SPEED_PRESETS[this.speed] || SPEED_PRESETS.slow;
      const turnRate = preset.turnSpeed * (this.boostTimer > 0 ? 1.15 : 1.0);

      // Steering Priority: 1. Touch Joystick -> 2. Keyboard/Manual -> 3. AR Hand Pointer
      let turned = false;
      if (this.joystick.active && Math.hypot(this.joystick.dx, this.joystick.dy) > 0.14) {
        if (this.cameraMode === 'sky') {
          const desired = Math.atan2(this.joystick.dx, this.joystick.dy);
          this.heading += this._shortestAngleDiff(desired, this.heading) * 0.22;
        } else {
          this.heading -= this.joystick.dx * turnRate * 1.15;
        }
        turned = true;
      }

      if (!turned && (this.manualTurnDir !== 0 || this.keyAxes.x !== 0 || this.keyAxes.y !== 0)) {
        if (this.cameraMode === 'sky' && (this.keyAxes.x !== 0 || this.keyAxes.y !== 0)) {
          const desired = Math.atan2(this.keyAxes.x, this.keyAxes.y);
          this.heading += this._shortestAngleDiff(desired, this.heading) * 0.22;
        } else {
          const dir = this.manualTurnDir !== 0 ? this.manualTurnDir : this.keyAxes.x;
          this.heading -= dir * turnRate;
        }
        turned = true;
      }

      if (!turned && this.arPointer) {
        const dx = this.arPointer.x - 0.5;
        const dy = this.arPointer.y - 0.52;
        if (Math.hypot(dx, dy) > 0.08) {
          if (this.cameraMode === 'sky') {
            const desired = Math.atan2(dx, dy);
            this.heading += this._shortestAngleDiff(desired, this.heading) * 0.16;
          } else {
            const steer = Math.max(-1, Math.min(1, dx * 2.4));
            this.heading -= steer * turnRate * 0.95;
          }
        }
      }

      // Forward movement
      const speedMult = this.boostTimer > 0 ? 1.55 : 1.0;
      const moveSpd = preset.baseSpeed * speedMult;
      this.headX += Math.sin(this.heading) * moveSpd;
      this.headZ += Math.cos(this.heading) * moveSpd;

      // Record smooth trail spine
      const last = this.trail[0];
      const distFromLast = last ? Math.hypot(this.headX - last.x, this.headZ - last.z) : STEP_DIST;
      if (distFromLast >= STEP_DIST) {
        this.trail.unshift({ x: this.headX, z: this.headZ });
        const maxTrail = Math.max(80, Math.ceil((this.targetSegments * SEG_SPACING) / STEP_DIST) + 25);
        if (this.trail.length > maxTrail) {
          this.trail.length = maxTrail;
        }
      }

      // Steam puffs & Rocket thruster 3D particles
      const activeSkin = SKINS[this.skinKey] || SKINS.dragon;
      if (activeSkin.mode === 'steam' && this.tick % 4 === 0) {
        this.particles.push({
          x: this.headX + Math.sin(this.heading) * 0.1,
          y: 1.25,
          z: this.headZ + Math.cos(this.heading) * 0.1,
          vx: (Math.random() - 0.5) * 0.03,
          vy: 0.08 + Math.random() * 0.04,
          vz: (Math.random() - 0.5) * 0.03,
          color: 'rgba(248, 250, 252, 0.8)',
          r: 0.24 + Math.random() * 0.14,
          life: 24
        });
      } else if (activeSkin.kind === 'rocket' && this.tick % 2 === 0) {
        this.particles.push({
          x: this.headX - Math.sin(this.heading) * 0.45,
          y: 0.55,
          z: this.headZ - Math.cos(this.heading) * 0.45,
          vx: -Math.sin(this.heading) * 0.08 + (Math.random() - 0.5) * 0.04,
          vy: (Math.random() - 0.5) * 0.03,
          vz: -Math.cos(this.heading) * 0.08 + (Math.random() - 0.5) * 0.04,
          color: this.tick % 4 === 0 ? '#fde047' : '#f97316',
          r: 0.22 + Math.random() * 0.12,
          life: 14
        });
      }

      // Boundary check
      const limit = ARENA_HALF - 0.65;
      if (Math.abs(this.headX) > limit || Math.abs(this.headZ) > limit) {
        if (preset.wallBounce) {
          if (this.headX > limit) {
            this.headX = limit;
            this.heading = Math.atan2(-Math.abs(Math.sin(this.heading)), Math.cos(this.heading));
          } else if (this.headX < -limit) {
            this.headX = -limit;
            this.heading = Math.atan2(Math.abs(Math.sin(this.heading)), Math.cos(this.heading));
          }
          if (this.headZ > limit) {
            this.headZ = limit;
            this.heading = Math.atan2(Math.sin(this.heading), -Math.abs(Math.cos(this.heading)));
          } else if (this.headZ < -limit) {
            this.headZ = -limit;
            this.heading = Math.atan2(Math.sin(this.heading), Math.abs(Math.cos(this.heading)));
          }
          if (this.tick % 12 === 0 && AudioEngine) AudioEngine.boing();
        } else {
          this._handleHazardHit('⚡ Laser Wall!');
          this.headX = Math.max(-limit + 0.3, Math.min(limit - 0.3, this.headX));
          this.headZ = Math.max(-limit + 0.3, Math.min(limit - 0.3, this.headZ));
          this.heading += Math.PI * 0.75;
          if (!this.running) return;
        }
      }

      // Obstacle collision check
      if (this.invulnTimer === 0) {
        for (const obs of this.obstacles) {
          if (Math.hypot(this.headX - obs.x, this.headZ - obs.z) < obs.r + 0.52) {
            this._handleHazardHit('💥 Pillar Bump!');
            if (!this.running) return;
            break;
          }
        }
      }

      // Self-collision check (skip neck segments)
      if (!preset.selfSafe && this.invulnTimer === 0 && this.targetSegments >= 10) {
        const segPts = this._sampleSnakeSegments();
        for (let i = 6; i < segPts.length; i++) {
          const s = segPts[i];
          if (Math.hypot(this.headX - s.x, this.headZ - s.z) < 0.62) {
            this._handleHazardHit('🐍 Tangled Tail!');
            if (!this.running) return;
            break;
          }
        }
      }

      // Check proximity to orbs (mouth anticipation + magnet pull + eat)
      let nearestOrbDist = 99;
      for (let i = this.orbs.length - 1; i >= 0; i--) {
        const orb = this.orbs[i];
        orb.phase += 0.08;
        if (orb.life < 90000) {
          orb.life -= 1;
          if (orb.life <= 0) {
            this.orbs.splice(i, 1);
            continue;
          }
        }

        const dx = this.headX - orb.x;
        const dz = this.headZ - orb.z;
        const dist = Math.hypot(dx, dz);
        if (dist < nearestOrbDist) nearestOrbDist = dist;

        // Magnet pull!
        if (this.magnetTimer > 0 && dist < 6.8 && dist > 0.1) {
          orb.x += (dx / dist) * 0.16;
          orb.z += (dz / dist) * 0.16;
        }

        // Eat orb!
        if (dist < 1.15) {
          this._eatOrb(orb, i);
        }
      }
      this.mouthOpen += ((nearestOrbDist < 2.6 ? 1 : 0) - this.mouthOpen) * 0.25;

      // Ensure plenty of orbs on arena
      while (this.orbs.length < 6) {
        this._spawnOrb();
      }

      // Pulse waves traveling down body
      for (let i = this.pulseWaves.length - 1; i >= 0; i--) {
        this.pulseWaves[i] += 0.35;
        if (this.pulseWaves[i] > this.targetSegments + 2) {
          this.pulseWaves.splice(i, 1);
        }
      }

      // Update camera smoothly
      if (this.cameraMode === 'chase') {
        const targetCamX = this.headX - Math.sin(this.heading) * 6.8;
        const targetCamZ = this.headZ - Math.cos(this.heading) * 6.8;
        const targetCamY = 5.4 + Math.min(2.4, this.targetSegments * 0.03);
        this.camPos.x += (targetCamX - this.camPos.x) * 0.12;
        this.camPos.y += (targetCamY - this.camPos.y) * 0.08;
        this.camPos.z += (targetCamZ - this.camPos.z) * 0.12;

        const targetLookX = this.headX + Math.sin(this.heading) * 3.4;
        const targetLookZ = this.headZ + Math.cos(this.heading) * 3.4;
        this.camLook.x += (targetLookX - this.camLook.x) * 0.16;
        this.camLook.y += (0.4 - this.camLook.y) * 0.12;
        this.camLook.z += (targetLookZ - this.camLook.z) * 0.16;
      } else {
        this.camPos.x += (this.headX * 0.25 - this.camPos.x) * 0.08;
        this.camPos.y += (18.5 - this.camPos.y) * 0.08;
        this.camPos.z += (17.5 + this.headZ * 0.22 - this.camPos.z) * 0.08;

        this.camLook.x += (this.headX * 0.35 - this.camLook.x) * 0.1;
        this.camLook.y += (0 - this.camLook.y) * 0.1;
        this.camLook.z += (this.headZ * 0.35 - this.camLook.z) * 0.1;
      }

      // Particles & popups
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
        p.vy -= 0.015;
        p.life -= 1;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 1.25;
        pop.life -= 1;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    _handleHazardHit(label) {
      this.shakeFrames = 14;
      this.invulnTimer = 65;
      this.combo = 1;
      this.comboTimer = 0;
      this.shields -= 1;

      if (AudioEngine) AudioEngine.crack();
      this._spawnBurst3D(this.headX, 0.7, this.headZ, '#fb7185', 16);

      if (this.shields <= 0) {
        this._finishGame(label);
      } else {
        this._addPopup(
          this.canvas.width / 2,
          this.canvas.height * 0.38,
          `${label} 🛡️ ${this.shields} left!`,
          '#fb7185'
        );
        this._emitScore();
      }
    }

    _eatOrb(orb, idx) {
      this.orbs.splice(idx, 1);
      this.pulseWaves.push(0);

      // Update combo
      this.combo = this.comboTimer > 0 ? Math.min(5, this.combo + 1) : 1;
      this.comboTimer = 175;

      let pts = 10;
      let grow = 1;
      let starGain = 0;
      let collectedMaterial = null;
      let popupText = `+${10 * this.combo}`;
      let popColor = orb.color;

      if (orb.kind === 'golden') {
        pts = 30;
        grow = 2;
        starGain = 1;
        popupText = `🌟 +${pts * this.combo} (+2 Grow!)`;
        popColor = '#fde047';
        if (AudioEngine) AudioEngine.correct();
      } else if (orb.kind === 'magnet') {
        pts = 20;
        grow = 1;
        this.magnetTimer = 360;
        popupText = '🧲 MAGNET AURA!';
        popColor = '#f472b6';
        if (AudioEngine) AudioEngine.magic();
      } else if (orb.kind === 'turbo') {
        pts = 20;
        grow = 1;
        this.boostTimer = 210;
        popupText = '⚡ SUPER SLITHER!';
        popColor = '#38bdf8';
        if (AudioEngine) AudioEngine.magic();
      } else if (orb.kind === 'treasure' && orb.mat) {
        pts = orb.mat.pts;
        grow = 2;
        starGain = orb.mat.stars;
        collectedMaterial = orb.mat.id;
        popupText = `${orb.mat.emoji} +${pts * this.combo} ${orb.mat.short}!`;
        popColor = orb.mat.glow;
        if (AudioEngine) AudioEngine.magic();
      } else {
        if (AudioEngine) AudioEngine.chomp();
        if (this.combo >= 2) {
          popupText = `+${pts * this.combo} x${this.combo}!`;
        }
      }

      const gained = pts * this.combo;
      this.score += gained;
      this.targetSegments += grow;
      this.stars += starGain;

      // Milestone celebration every 10 segments!
      if (this.targetSegments % 10 === 0) {
        this.stars += 1;
        starGain += 1;
        if (AudioEngine) AudioEngine.fanfare();
        this._addPopup(
          this.canvas.width / 2,
          this.canvas.height * 0.25,
          `🐍 MEGA LENGTH ${this.targetSegments}! +1 ⭐`,
          '#fde047'
        );
      }

      this._spawnBurst3D(orb.x, 0.7, orb.z, popColor, 14);
      const proj = this._projectWorld(orb.x, 1.2, orb.z);
      if (proj) {
        this._addPopup(proj.x, proj.y, popupText, popColor);
      }

      this._emitScore({
        collectedMaterial,
        collectedStar: starGain > 0 ? starGain : 0
      });
    }

    _spawnBurst3D(x, y, z, color, count = 14) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 0.06 + Math.random() * 0.12;
        this.particles.push({
          x,
          y,
          z,
          vx: Math.cos(ang) * spd,
          vy: 0.08 + Math.random() * 0.14,
          vz: Math.sin(ang) * spd,
          color,
          r: 0.16 + Math.random() * 0.14,
          life: 22 + Math.random() * 10
        });
      }
    }

    _addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, life: 45 });
    }

    _sampleSnakeSegments() {
      const segs = [{ x: this.headX, z: this.headZ, angle: this.heading }];
      if (this.trail.length === 0) return segs;

      let targetDist = SEG_SPACING;
      let accDist = 0;
      let prev = { x: this.headX, z: this.headZ };

      for (let i = 0; i < this.trail.length && segs.length < this.targetSegments; i++) {
        const pt = this.trail[i];
        const segLen = Math.hypot(pt.x - prev.x, pt.z - prev.z);
        if (accDist + segLen >= targetDist) {
          const remain = targetDist - accDist;
          const t = segLen > 0 ? remain / segLen : 0;
          const sx = prev.x + (pt.x - prev.x) * t;
          const sz = prev.z + (pt.z - prev.z) * t;
          const ang = Math.atan2(prev.x - sx, prev.z - sz);
          segs.push({ x: sx, z: sz, angle: ang });
          prev = { x: sx, z: sz };
          accDist = 0;
          targetDist = SEG_SPACING;
          i--;
        } else {
          accDist += segLen;
          prev = pt;
        }
      }
      return segs;
    }

    _setupCameraBasis() {
      const fx = this.camLook.x - this.camPos.x;
      const fy = this.camLook.y - this.camPos.y;
      const fz = this.camLook.z - this.camPos.z;
      const fLen = Math.hypot(fx, fy, fz) || 1;
      const fwd = { x: fx / fLen, y: fy / fLen, z: fz / fLen };

      // right = normalize(cross(fwd, worldUp))
      const rx = -fwd.z;
      const rz = fwd.x;
      const rLen = Math.hypot(rx, rz) || 1;
      const right = { x: rx / rLen, y: 0, z: rz / rLen };

      // up = cross(right, fwd)
      const up = {
        x: right.y * fwd.z - right.z * fwd.y,
        y: right.z * fwd.x - right.x * fwd.z,
        z: right.x * fwd.y - right.y * fwd.x
      };

      this._camBasis = { fwd, right, up };
    }

    _projectWorld(wx, wy, wz) {
      if (!this._camBasis) this._setupCameraBasis();
      const { fwd, right, up } = this._camBasis;
      const dx = wx - this.camPos.x;
      const dy = wy - this.camPos.y;
      const dz = wz - this.camPos.z;

      const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
      if (cz <= 0.65) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;

      const w = this.canvas.width;
      const h = this.canvas.height;
      const fov = Math.min(w, h) * 1.12;
      const scale = fov / cz;
      return {
        x: w * 0.5 + cx * scale,
        y: h * 0.5 - cy * scale,
        depth: cz,
        scale
      };
    }

    _draw3DPillar(ctx, obs, world) {
      const r = obs.r;
      const h = obs.h;
      const corners = [
        { x: obs.x - r, z: obs.z - r },
        { x: obs.x + r, z: obs.z - r },
        { x: obs.x + r, z: obs.z + r },
        { x: obs.x - r, z: obs.z + r }
      ];
      const bot = corners.map((c) => this._projectWorld(c.x, 0, c.z));
      const top = corners.map((c) => this._projectWorld(c.x, h, c.z));
      if (bot.some((p) => !p) || top.some((p) => !p)) return;

      // Side faces sorted by depth
      const faces = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0]
      ].map(([a, b]) => ({
        a,
        b,
        depth: (bot[a].depth + bot[b].depth) * 0.5
      }));
      faces.sort((u, v) => v.depth - u.depth);

      for (const f of faces) {
        ctx.fillStyle = world.pillarSide;
        ctx.strokeStyle = world.wallGlow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bot[f.a].x, bot[f.a].y);
        ctx.lineTo(bot[f.b].x, bot[f.b].y);
        ctx.lineTo(top[f.b].x, top[f.b].y);
        ctx.lineTo(top[f.a].x, top[f.a].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Glowing cap
      ctx.fillStyle = world.pillarTop;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      ctx.lineTo(top[1].x, top[1].y);
      ctx.lineTo(top[2].x, top[2].y);
      ctx.lineTo(top[3].x, top[3].y);
      ctx.closePath();
      ctx.fill();
    }

    _draw3DSphere(ctx, px, py, radius, fillTop, fillBot, glow = null) {
      ctx.save();
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = Math.max(8, radius * 0.7);
      }
      const grad = ctx.createRadialGradient(
        px - radius * 0.32,
        py - radius * 0.35,
        radius * 0.12,
        px,
        py,
        radius
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, fillTop);
      grad.addColorStop(1, fillBot);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _segmentColor(idx, skin) {
      return getCreatureSegmentStyle(idx, skin, this.tick);
    }

    _draw3DTrainCar(ctx, seg, topColor, botColor, accent, isLoco, skin) {
      const hw = isLoco ? 0.36 : 0.32;
      const hl = isLoco ? 0.46 : 0.36;
      const h = isLoco ? 0.78 : 0.64;
      const sinA = Math.sin(seg.angle);
      const cosA = Math.cos(seg.angle);
      const toWorld = (lx, ly, lz) => ({
        x: seg.x + lx * cosA + lz * sinA,
        y: ly,
        z: seg.z - lx * sinA + lz * cosA
      });

      const localCorners = [
        [-hw, -hl],
        [hw, -hl],
        [hw, hl],
        [-hw, hl]
      ];
      const bot = localCorners.map(([lx, lz]) => {
        const w = toWorld(lx, 0.08, lz);
        return this._projectWorld(w.x, w.y, w.z);
      });
      const top = localCorners.map(([lx, lz]) => {
        const w = toWorld(lx, 0.08 + h, lz);
        return this._projectWorld(w.x, w.y, w.z);
      });
      if (bot.some((p) => !p) || top.some((p) => !p)) return;

      const faces = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0]
      ].map(([a, b]) => ({
        a,
        b,
        depth: (bot[a].depth + bot[b].depth) * 0.5
      }));
      faces.sort((u, v) => v.depth - u.depth);

      for (const f of faces) {
        ctx.fillStyle = botColor;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bot[f.a].x, bot[f.a].y);
        ctx.lineTo(bot[f.b].x, bot[f.b].y);
        ctx.lineTo(top[f.b].x, top[f.b].y);
        ctx.lineTo(top[f.a].x, top[f.a].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing train coach window or front headlight
        if (f.a === 2 && isLoco) {
          const hx = (bot[2].x + bot[3].x + top[2].x + top[3].x) * 0.25;
          const hy = (bot[2].y + bot[3].y + top[2].y + top[3].y) * 0.25;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(hx, hy, Math.max(3, top[2].scale * 0.14), 0, Math.PI * 2);
          ctx.fill();
        } else if (f.a === 1 || f.a === 3) {
          const mx = (bot[f.a].x + bot[f.b].x + top[f.a].x + top[f.b].x) * 0.25;
          const my = (bot[f.a].y + bot[f.b].y + top[f.a].y + top[f.b].y) * 0.25;
          ctx.fillStyle = skin.mode === 'bullet' ? '#38bdf8' : '#fef08a';
          ctx.beginPath();
          ctx.arc(mx, my, Math.max(2.5, top[f.a].scale * 0.11), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Train roof
      ctx.fillStyle = topColor;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      ctx.lineTo(top[1].x, top[1].y);
      ctx.lineTo(top[2].x, top[2].y);
      ctx.lineTo(top[3].x, top[3].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Steam smokestack or bullet aero stripe
      if (isLoco) {
        const stackW = toWorld(0, 0.08 + h + (skin.mode === 'steam' ? 0.34 : 0.12), 0.18);
        const pStack = this._projectWorld(stackW.x, stackW.y, stackW.z);
        if (pStack) {
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(pStack.x, pStack.y, Math.max(4, pStack.scale * 0.14), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawSnakeHead(ctx, proj, radius, skin) {
      const noseWorldX = this.headX + Math.sin(this.heading) * 0.52;
      const noseWorldZ = this.headZ + Math.cos(this.heading) * 0.52;
      const pNose = this._projectWorld(noseWorldX, 0.56, noseWorldZ);
      let dirX = 0;
      let dirY = -1;
      if (pNose) {
        const vx = pNose.x - proj.x;
        const vy = pNose.y - proj.y;
        const vLen = Math.hypot(vx, vy);
        if (vLen > 1) {
          dirX = vx / vLen;
          dirY = vy / vLen;
        }
      }
      const perpX = -dirY;
      const perpY = dirX;

      ctx.save();
      ctx.translate(proj.x, proj.y);

      // Flickering forked tongue extending out from 3D snout direction
      const tongueCycle = Math.sin(this.tick * 0.25);
      if (tongueCycle > 0.05 || this.mouthOpen > 0.2) {
        const baseT = radius * 0.65;
        const tipT = radius * (1.25 + this.mouthOpen * 0.5);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = Math.max(2, radius * 0.14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dirX * baseT, dirY * baseT);
        ctx.lineTo(dirX * tipT, dirY * tipT);
        ctx.lineTo(dirX * (tipT + 5) + perpX * 5, dirY * (tipT + 5) + perpY * 5);
        ctx.moveTo(dirX * tipT, dirY * tipT);
        ctx.lineTo(dirX * (tipT + 5) - perpX * 5, dirY * (tipT + 5) - perpY * 5);
        ctx.stroke();
      }

      // Main 3D sculpted head sphere
      this._draw3DSphere(
        ctx,
        0,
        0,
        radius,
        skin.head,
        skin.headDark,
        this.boostTimer > 0 ? '#38bdf8' : skin.accent
      );

      // Cute dragon horns / cyber antennae behind eyes
      ctx.fillStyle = skin.accent;
      for (const side of [-1, 1]) {
        const bx = -dirX * radius * 0.32 + perpX * side * radius * 0.48;
        const by = -dirY * radius * 0.32 + perpY * side * radius * 0.48;
        const tx = -dirX * radius * 0.75 + perpX * side * radius * 0.85;
        const ty = -dirY * radius * 0.75 + perpY * side * radius * 0.85 - radius * 0.25;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx - perpX * side * radius * 0.24, by - perpY * side * radius * 0.24);
        ctx.closePath();
        ctx.fill();
      }

      // Expressive glowing eyes aligned toward heading
      for (const side of [-1, 1]) {
        const ex = dirX * radius * 0.22 + perpX * side * radius * 0.45;
        const ey = dirY * radius * 0.22 + perpY * side * radius * 0.45 - radius * 0.14;
        const er = Math.max(3, radius * 0.27);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + dirX * er * 0.28, ey + dirY * er * 0.28, er * 0.56, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = skin.eye;
        ctx.beginPath();
        ctx.arc(ex - er * 0.18, ey - er * 0.18, er * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Open chomp mouth when close to food
      if (this.mouthOpen > 0.12) {
        ctx.fillStyle = '#881337';
        ctx.beginPath();
        ctx.arc(
          dirX * radius * 0.56,
          dirY * radius * 0.56,
          radius * 0.28 * this.mouthOpen,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      ctx.restore();
    }

    _drawAROverlay(ctx, w, h) {
      // Draw MediaPipe hand skeleton if detected
      for (const hand of this.detectedHands) {
        ctx.save();
        ctx.fillStyle = hand.pinch ? '#38bdf8' : '#fde047';
        for (const lm of hand.landmarks) {
          ctx.beginPath();
          ctx.arc(lm.x * w, lm.y * h, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw AR Hand-Pointer steering ring & beam
      if (this.arPointer) {
        const cx = w * 0.5;
        const cy = h * 0.52;
        const px = this.arPointer.x * w;
        const py = this.arPointer.y * h;

        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(cx, cy, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = this.arPointer.pinch ? '#38bdf8' : '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = this.arPointer.pinch ? '#38bdf8' : '#fde047';
        ctx.shadowColor = this.arPointer.pinch ? '#38bdf8' : '#fde047';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(px, py, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw Virtual Touch Joystick when dragging
      if (this.joystick.active) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.joystick.originX, this.joystick.originY, 54, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.arc(this.joystick.curX, this.joystick.curY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active Power-up / Shield badges in top-left corner below marquee
      const badges = [];
      const preset = SPEED_PRESETS[this.speed] || SPEED_PRESETS.slow;
      if (!preset.wallBounce || !preset.selfSafe) {
        badges.push(`🛡️ ${'❤️'.repeat(Math.max(0, this.shields))}`);
      }
      if (this.magnetTimer > 0) {
        badges.push(`🧲 ${Math.ceil(this.magnetTimer / 60)}s`);
      }
      if (this.boostTimer > 0) {
        badges.push(`⚡ ${Math.ceil(this.boostTimer / 60)}s`);
      }
      if (badges.length > 0) {
        ctx.save();
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        let bx = 14;
        const by = 68;
        for (const text of badges) {
          const tw = ctx.measureText(text).width + 18;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(bx, by, tw, 26, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(text, bx + 9, by + 13);
          bx += tw + 8;
        }
        ctx.restore();
      }
    }

    _render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const world = WORLDS[this.worldKey] || WORLDS.cyber;
      const skin = SKINS[this.skinKey] || SKINS.dragon;

      ctx.clearRect(0, 0, w, h);
      this._setupCameraBasis();

      ctx.save();
      if (this.shakeFrames > 0) {
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      }

      // 1. AR Webcam Backdrop or Rich 3D Skybox
      const camActive = this.hasCamera && this.showCamera && this.video.readyState >= 2;
      if (camActive) {
        this._drawVideoCover(ctx, w, h);
        const tint = ctx.createLinearGradient(0, 0, 0, h);
        tint.addColorStop(0, 'rgba(9, 13, 36, 0.42)');
        tint.addColorStop(1, 'rgba(9, 13, 36, 0.22)');
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, w, h);
      } else {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, world.skyTop);
        sky.addColorStop(1, world.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Twinkling 3D starfield
        for (const st of this.bgStars) {
          const alpha = 0.35 + 0.55 * Math.abs(Math.sin(this.tick * 0.03 + st.tw));
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. 3D Arena Floor Plane (quadrilateral clipped by camera projection)
      const floorCorners = [
        this._projectWorld(-ARENA_HALF, 0, -ARENA_HALF),
        this._projectWorld(ARENA_HALF, 0, -ARENA_HALF),
        this._projectWorld(ARENA_HALF, 0, ARENA_HALF),
        this._projectWorld(-ARENA_HALF, 0, ARENA_HALF)
      ];
      if (floorCorners.every(Boolean)) {
        ctx.fillStyle = camActive ? world.arFloorFill : world.floorFill;
        ctx.beginPath();
        ctx.moveTo(floorCorners[0].x, floorCorners[0].y);
        ctx.lineTo(floorCorners[1].x, floorCorners[1].y);
        ctx.lineTo(floorCorners[2].x, floorCorners[2].y);
        ctx.lineTo(floorCorners[3].x, floorCorners[3].y);
        ctx.closePath();
        ctx.fill();
      }

      // 3D Grid Lines (subdivided into segments so lines near camera never clip abruptly)
      ctx.strokeStyle = world.gridLine;
      ctx.lineWidth = 1.4;
      const gridStep = 3;
      const segDivs = 8;
      for (let g = -ARENA_HALF; g <= ARENA_HALF; g += gridStep) {
        // Line along Z
        ctx.beginPath();
        let started = false;
        for (let s = 0; s <= segDivs; s++) {
          const z = -ARENA_HALF + (s / segDivs) * (ARENA_HALF * 2);
          const p = this._projectWorld(g, 0, z);
          if (p) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();

        // Line along X
        ctx.beginPath();
        started = false;
        for (let s = 0; s <= segDivs; s++) {
          const x = -ARENA_HALF + (s / segDivs) * (ARENA_HALF * 2);
          const p = this._projectWorld(x, 0, g);
          if (p) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Glowing 3D Perimeter Energy Rails (two height levels)
      const wallEdges = [
        [-ARENA_HALF, -ARENA_HALF, ARENA_HALF, -ARENA_HALF],
        [ARENA_HALF, -ARENA_HALF, ARENA_HALF, ARENA_HALF],
        [ARENA_HALF, ARENA_HALF, -ARENA_HALF, ARENA_HALF],
        [-ARENA_HALF, ARENA_HALF, -ARENA_HALF, -ARENA_HALF]
      ];
      ctx.save();
      ctx.strokeStyle = world.wallGlow;
      ctx.shadowColor = world.wallGlow;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3;
      for (const railY of [0.05, 0.55]) {
        for (const [x1, z1, x2, z2] of wallEdges) {
          ctx.beginPath();
          let started = false;
          for (let s = 0; s <= 10; s++) {
            const t = s / 10;
            const p = this._projectWorld(x1 + (x2 - x1) * t, railY, z1 + (z2 - z1) * t);
            if (p) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }
      }
      ctx.restore();

      // 3. Collect all 3D entities for back-to-front depth sorting
      const drawList = [];

      // Obstacles
      for (const obs of this.obstacles) {
        const p = this._projectWorld(obs.x, 0.5, obs.z);
        if (p) {
          drawList.push({
            depth: p.depth,
            draw: () => this._draw3DPillar(ctx, obs, world)
          });
        }
      }

      // Orbs & Treasures
      for (const orb of this.orbs) {
        const bobY = 0.58 + Math.sin(orb.phase) * 0.22;
        const pGround = this._projectWorld(orb.x, 0.02, orb.z);
        const pOrb = this._projectWorld(orb.x, bobY, orb.z);
        if (!pOrb) continue;

        drawList.push({
          depth: pOrb.depth,
          draw: () => {
            // Ground target ring + light beacon
            if (pGround) {
              ctx.save();
              ctx.strokeStyle = orb.color;
              ctx.globalAlpha = 0.55;
              ctx.lineWidth = 2;
              const ringR = Math.max(5, 0.55 * pGround.scale);
              ctx.beginPath();
              ctx.ellipse(pGround.x, pGround.y, ringR, ringR * 0.45, 0, 0, Math.PI * 2);
              ctx.stroke();

              if (orb.kind === 'treasure' || orb.kind === 'golden') {
                const pTop = this._projectWorld(orb.x, 3.2, orb.z);
                if (pTop) {
                  const beamGrad = ctx.createLinearGradient(pGround.x, pGround.y, pTop.x, pTop.y);
                  beamGrad.addColorStop(0, orb.color);
                  beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
                  ctx.strokeStyle = beamGrad;
                  ctx.lineWidth = Math.max(3, 0.22 * pGround.scale);
                  ctx.beginPath();
                  ctx.moveTo(pGround.x, pGround.y);
                  ctx.lineTo(pTop.x, pTop.y);
                  ctx.stroke();
                }
              }
              ctx.restore();
            }

            const rad = Math.max(8, 0.48 * pOrb.scale);
            if (orb.kind === 'treasure' && orb.mat && drawTreasureCanvasItem) {
              ctx.save();
              ctx.translate(pOrb.x, pOrb.y);
              drawTreasureCanvasItem(ctx, orb.mat.id, rad * 1.15, this.tick);
              ctx.restore();
            } else if (orb.kind === 'golden' || orb.kind === 'magnet' || orb.kind === 'turbo') {
              this._draw3DSphere(ctx, pOrb.x, pOrb.y, rad * 1.15, orb.color, '#0f172a', orb.color);
              ctx.save();
              ctx.font = `${Math.max(12, Math.round(rad * 1.35))}px system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(
                orb.kind === 'golden' ? '⭐' : orb.kind === 'magnet' ? '🧲' : '⚡',
                pOrb.x,
                pOrb.y + 1
              );
              ctx.restore();
            } else {
              // Standard glowing energy point orb
              this._draw3DSphere(ctx, pOrb.x, pOrb.y, rad, orb.color, '#0f172a', orb.color);
            }
          }
        });
      }

      // Snake Segments + Head
      const segments = this._sampleSnakeSegments();
      const blinkHide = this.invulnTimer > 0 && Math.floor(this.invulnTimer / 4) % 2 === 1;
      if (!blinkHide) {
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          const isHead = i === 0;
          const taper = isHead ? 1.08 : Math.max(0.46, 0.96 - (i / Math.max(12, segments.length)) * 0.48);

          // Pulse wave swelling when digesting points
          let pulseBoost = 0;
          for (const wave of this.pulseWaves) {
            const d = Math.abs(wave - i);
            if (d < 1.8) pulseBoost = Math.max(pulseBoost, (1 - d / 1.8) * 0.28);
          }

          const yHeight = (isHead ? 0.56 : 0.48 * taper) + Math.sin(this.tick * 0.16 - i * 0.55) * 0.06;
          const pSeg = this._projectWorld(seg.x, yHeight, seg.z);
          const pShadow = this._projectWorld(seg.x, 0.02, seg.z);
          if (!pSeg) continue;

          drawList.push({
            depth: pSeg.depth,
            draw: () => {
              const rad = Math.max(5, (0.52 * taper + pulseBoost) * pSeg.scale);
              if (pShadow) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
                ctx.beginPath();
                ctx.ellipse(pShadow.x, pShadow.y, rad * 0.9, rad * 0.38, 0, 0, Math.PI * 2);
                ctx.fill();
              }
              if (skin.kind === 'train') {
                const sc = isHead
                  ? { top: skin.head, bot: skin.headDark }
                  : this._segmentColor(i, skin);
                this._draw3DTrainCar(ctx, seg, sc.top, sc.bot, skin.accent, isHead, skin);
              } else if (isHead) {
                this._drawSnakeHead(ctx, pSeg, rad, skin);
              } else {
                const sc = this._segmentColor(i, skin);
                this._draw3DSphere(
                  ctx,
                  pSeg.x,
                  pSeg.y,
                  rad,
                  sc.top,
                  sc.bot,
                  pulseBoost > 0.05 ? '#fde047' : this.boostTimer > 0 ? sc.glow : null
                );
                if (skin.kind === 'caterpillar') {
                  const legWig = Math.sin(this.tick * 0.35 + i) * rad * 0.35;
                  ctx.strokeStyle = '#fef08a';
                  ctx.lineWidth = Math.max(2, rad * 0.16);
                  ctx.beginPath();
                  ctx.moveTo(pSeg.x - rad * 0.7, pSeg.y + rad * 0.4);
                  ctx.lineTo(pSeg.x - rad * 1.2, pSeg.y + rad * 0.8 + legWig);
                  ctx.moveTo(pSeg.x + rad * 0.7, pSeg.y + rad * 0.4);
                  ctx.lineTo(pSeg.x + rad * 1.2, pSeg.y + rad * 0.8 - legWig);
                  ctx.stroke();
                } else if (skin.kind === 'dino' && i % 2 === 0) {
                  ctx.fillStyle = skin.accent;
                  ctx.beginPath();
                  ctx.moveTo(pSeg.x - rad * 0.3, pSeg.y - rad * 0.7);
                  ctx.lineTo(pSeg.x, pSeg.y - rad * 1.35);
                  ctx.lineTo(pSeg.x + rad * 0.3, pSeg.y - rad * 0.7);
                  ctx.closePath();
                  ctx.fill();
                }
              }
            }
          });
        }
      }

      // 3D Particles
      for (const pt of this.particles) {
        const p = this._projectWorld(pt.x, pt.y, pt.z);
        if (p) {
          drawList.push({
            depth: p.depth,
            draw: () => {
              ctx.save();
              ctx.globalAlpha = Math.min(1, pt.life / 14);
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, Math.max(2, pt.r * p.scale), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          });
        }
      }

      // Painter's Sort (far to near)
      drawList.sort((a, b) => b.depth - a.depth);
      for (const item of drawList) {
        item.draw();
      }

      // 4. AR Pointer, Joystick, Badges & Floating Popups
      this._drawAROverlay(ctx, w, h);

      for (const pop of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life / 18);
        ctx.font = '900 19px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  app.Snake3DGame = Snake3DGame;
})(window.KidApp = window.KidApp || {});
