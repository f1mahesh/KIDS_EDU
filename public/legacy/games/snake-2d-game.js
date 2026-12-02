/* Snake & Train 2D — Crisp Top-Down 2D Arcade Game with Snakes, Trains & Creatures */

(function (app) {
  'use strict';

  const {
    AudioEngine,
    pickRandomTreasure,
    drawTreasureCanvasItem,
    SNAKE_SPEED_PRESETS,
    SNAKE_CREATURES,
    SNAKE_WORLDS,
    getCreatureSegmentStyle
  } = app;

  const STEP_DIST = 4.0;
  const SEG_SPACING = 22.0;

  const MEDIAPIPE_CDN =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
  const MEDIAPIPE_WASM =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
  const MEDIAPIPE_MODEL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  class Snake2DGame {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas.getContext('2d');
      this.onScore = options.onScore || (() => {});
      this.onFinish = options.onFinish || (() => {});
      this.onStatus = options.onStatus || (() => {});

      this.video = document.createElement('video');
      this.video.playsInline = true;
      this.video.muted = true;

      this.motionCanvas = document.createElement('canvas');
      this.motionCanvas.width = 80;
      this.motionCanvas.height = 60;
      this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
      this.prevFrame = null;

      this.handLandmarker = null;
      this.mpLoading = false;
      this.mpReady = false;
      this.lastVideoTime = -1;
      this.detectedHands = [];
      this.arPointer = null;

      this.stream = null;
      this.hasCamera = false;
      this.showCamera = false; // 2D defaults to clean 2D board; user can toggle AR Cam ON!
      this.running = false;
      this.rafId = null;
      this.timerId = null;

      this.speed = 'slow';
      this.skinKey = 'steam';
      this.worldKey = 'cyber';
      this.playMode = 'endless';

      this.score = 0;
      this.stars = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.timeLeft = 90;
      this.tick = 0;
      this.shields = 3;
      this.invulnTimer = 0;
      this.shakeFrames = 0;

      // 2D position & heading (radians: 0 = right, -PI/2 = up)
      this.headX = 320;
      this.headY = 240;
      this.heading = -Math.PI / 2;
      this.keyAxes = { x: 0, y: 0 };
      this.padAxes = { x: 0, y: 0 };
      this.targetSegments = 7;
      this.trail = [];
      this.pulseWaves = [];
      this.mouthOpen = 0;

      this.boostTimer = 0;
      this.magnetTimer = 0;

      this.pointer = { active: false, x: 0, y: 0 };

      this.orbs = [];
      this.obstacles = [];
      this.particles = [];
      this.popups = [];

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
      const updateTarget = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
        this.pointer.y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.running) return;
        activeId = e.pointerId;
        this.canvas.setPointerCapture(e.pointerId);
        this.pointer.active = true;
        updateTarget(e);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.running || !this.pointer.active || e.pointerId !== activeId) return;
        updateTarget(e);
      });
      const end = (e) => {
        if (e.pointerId !== activeId) return;
        activeId = null;
        this.pointer.active = false;
      };
      this.canvas.addEventListener('pointerup', end);
      this.canvas.addEventListener('pointercancel', end);
    }

    setSpeed(speedKey) {
      this.speed = SNAKE_SPEED_PRESETS[speedKey] ? speedKey : 'slow';
      const preset = SNAKE_SPEED_PRESETS[this.speed];
      this.shields = preset.shields;
      this._buildObstacles();
      this.onStatus(`🎯 ${preset.label} — Eat points to keep growing!`);
    }

    setSkin(skinKey) {
      this.skinKey = SNAKE_CREATURES[skinKey] ? skinKey : 'steam';
    }

    setWorld(worldKey) {
      this.worldKey = SNAKE_WORLDS[worldKey] ? worldKey : 'cyber';
    }

    setPlayMode(mode) {
      this.playMode = mode === 'timed' ? 'timed' : 'endless';
      if (this.running) {
        this.start(this.speed, this.skinKey, this.worldKey, this.playMode);
      }
    }

    async toggleARBackdrop() {
      this.showCamera = !this.showCamera;
      this.cameraInput = this.showCamera;
      if (this.showCamera && !this.hasCamera && this.running) {
        await this._startCamera();
        if (this.hasCamera) this._initMediaPipeHands();
      } else if (!this.showCamera) {
        app.stopMotionCamera(this);
        this.onStatus('🕹️ 2D Board Mode — Drag anywhere, tap arrows, or use Arrow Keys!');
      }
      return this.showCamera;
    }

    setKeyAxis(axis, val) {
      this.keyAxes[axis] = val;
    }

    setPadAxis(x, y) {
      this.padAxes.x = x;
      this.padAxes.y = y;
    }

    triggerBoost() {
      if (!this.running) return;
      if (this.boostTimer < 12) {
        if (AudioEngine) AudioEngine.magic();
        this._addPopup(this.canvas.width / 2, this.canvas.height * 0.25, '⚡ TURBO BOOST!', '#38bdf8');
      }
      this.boostTimer = Math.max(this.boostTimer, 70);
    }

    async _initMediaPipeHands() {
      if (this.mpReady || this.mpLoading) return;
      if (window.location.protocol === 'file:' || !navigator.onLine) return;
      this.mpLoading = true;
      try {
        const visionPkg = await import(MEDIAPIPE_CDN);
        const { FilesetResolver, HandLandmarker } = visionPkg;
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MEDIAPIPE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2
        });
        this.mpReady = true;
        if (this.running && this.hasCamera) {
          this.onStatus('🖐️ 2D AR Hand Pointer Ready! Point finger to steer, pinch for Turbo!');
        }
      } catch (_) {
        this.mpReady = false;
      } finally {
        this.mpLoading = false;
      }
    }

    async _startCamera() {
      if (this.cameraInput === false || !navigator.mediaDevices?.getUserMedia) {
        this.hasCamera = false;
        this.showCamera = false;
        this.onStatus('🕹️ 2D Touch & Key Mode — Drag anywhere or use Arrow Keys!');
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
        this.onStatus('📷 AR Camera Overlay On — Point hand to steer in 2D!');
      } catch (_) {
        if (this.motionCapture !== request) return;
        this.hasCamera = false;
        this.showCamera = false;
        this.onStatus('🕹️ 2D Touch Mode — Drag anywhere, tap D-Pad, or use Arrow Keys!');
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
      this.speed = SNAKE_SPEED_PRESETS[speedKey] ? speedKey : 'slow';
      this.skinKey = SNAKE_CREATURES[skinKey] ? skinKey : 'steam';
      this.worldKey = SNAKE_WORLDS[worldKey] ? worldKey : 'cyber';
      this.playMode = playMode === 'timed' ? 'timed' : 'endless';

      const preset = SNAKE_SPEED_PRESETS[this.speed];
      this.score = 0;
      this.stars = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.timeLeft = preset.duration;
      this.tick = 0;
      this.shields = preset.shields;
      this.invulnTimer = 45;
      this.shakeFrames = 0;

      const w = this.canvas.width;
      const h = this.canvas.height;
      this.headX = w * 0.5;
      this.headY = h * 0.56;
      this.heading = -Math.PI / 2;
      this.keyAxes = { x: 0, y: 0 };
      this.padAxes = { x: 0, y: 0 };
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
        this.trail.push({ x: this.headX, y: this.headY + i * STEP_DIST });
      }

      this.orbs = [];
      this.obstacles = [];
      this.particles = [];
      this.popups = [];

      this._buildObstacles();
      for (let i = 0; i < 8; i++) {
        this._spawnOrb(i === 7 ? 'golden' : 'point');
      }

      this.running = true;
      if (this.showCamera) {
        this.video.setAttribute('playsinline', '');
        this.video.setAttribute('webkit-playsinline', '');
        await this._startCamera();
        if (this.motionRound !== round) return;
        if (this.hasCamera) this._initMediaPipeHands();
      } else {
        const creature = SNAKE_CREATURES[this.skinKey] || SNAKE_CREATURES.steam;
        this.onStatus(`${creature.label} 2D Ready! Drag anywhere, use Arrow Keys, or tap D-Pad!`);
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
      this.onFinish({ score: finalScore, length: finalLength, stars: finalStars, reason });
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

    _bounds() {
      const w = this.canvas.width;
      const h = this.canvas.height;
      return {
        left: 26,
        right: w - 26,
        top: 66,
        bottom: h - 76
      };
    }

    _buildObstacles() {
      const preset = SNAKE_SPEED_PRESETS[this.speed] || SNAKE_SPEED_PRESETS.slow;
      this.obstacles = [];
      const count = preset.obstacles || 0;
      const b = this._bounds();
      const cx = (b.left + b.right) * 0.5;
      const cy = (b.top + b.bottom) * 0.5;
      const rx = (b.right - b.left) * 0.32;
      const ry = (b.bottom - b.top) * 0.30;

      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + 0.4;
        const scale = i % 2 === 0 ? 0.65 : 1.0;
        const ox = cx + Math.cos(ang) * rx * scale;
        const oy = cy + Math.sin(ang) * ry * scale;
        if (Math.hypot(ox - this.headX, oy - this.headY) < 70) continue;
        this.obstacles.push({ x: ox, y: oy, r: 16 });
      }
    }

    _freeSpot() {
      const b = this._bounds();
      for (let i = 0; i < 24; i++) {
        const x = b.left + 24 + Math.random() * Math.max(40, b.right - b.left - 48);
        const y = b.top + 24 + Math.random() * Math.max(40, b.bottom - b.top - 48);
        if (Math.hypot(x - this.headX, y - this.headY) < 60) continue;
        let blocked = false;
        for (const obs of this.obstacles) {
          if (Math.hypot(x - obs.x, y - obs.y) < obs.r + 24) {
            blocked = true;
            break;
          }
        }
        if (!blocked) return { x, y };
      }
      return { x: (b.left + b.right) * 0.5, y: (b.top + b.bottom) * 0.5 };
    }

    _spawnOrb(forceKind = null) {
      const spot = this._freeSpot();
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
        y: spot.y,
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
      if (!this.showCamera || !this.hasCamera || this.video.readyState < 2) return;

      if (this.mpReady && this.handLandmarker) {
        try {
          if (this.video.currentTime !== this.lastVideoTime) {
            this.lastVideoTime = this.video.currentTime;
            const res = this.handLandmarker.detectForVideo(this.video, performance.now());
            this.detectedHands = [];
            if (res && res.landmarks && res.landmarks.length > 0) {
              for (const lm of res.landmarks) {
                const tip = lm[8] || lm[9] || lm[0];
                const thumb = lm[4] || lm[0];
                const pinch = Math.hypot(tip.x - thumb.x, tip.y - thumb.y) < 0.055;
                this.detectedHands.push({
                  x: 1 - tip.x,
                  y: tip.y,
                  pinch,
                  landmarks: lm.map((p) => ({ x: 1 - p.x, y: p.y }))
                });
              }
            }
          }
          if (this.detectedHands.length > 0) {
            const p = this.detectedHands[0];
            this.arPointer = { x: p.x, y: p.y, pinch: p.pinch || this.detectedHands.length >= 2 };
            if (this.arPointer.pinch) this.boostTimer = Math.max(this.boostTimer, 16);
            return;
          }
        } catch (_) {}
      }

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
        this.arPointer = { x: sumX / count / mw, y: sumY / count / mh, pinch: false };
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

      // Steering: 1. Pointer follow -> 2. Keys / D-pad -> 3. AR Hand Pointer
      let desiredAngle = null;
      if (this.pointer.active) {
        const dx = this.pointer.x - this.headX;
        const dy = this.pointer.y - this.headY;
        if (Math.hypot(dx, dy) > 10) {
          desiredAngle = Math.atan2(dy, dx);
        }
      } else if (
        this.padAxes.x !== 0 ||
        this.padAxes.y !== 0 ||
        this.keyAxes.x !== 0 ||
        this.keyAxes.y !== 0
      ) {
        const ax = this.padAxes.x !== 0 ? this.padAxes.x : this.keyAxes.x;
        const ay = this.padAxes.y !== 0 ? this.padAxes.y : this.keyAxes.y;
        desiredAngle = Math.atan2(ay, ax);
      } else if (this.arPointer) {
        const tx = this.arPointer.x * this.canvas.width;
        const ty = this.arPointer.y * this.canvas.height;
        const dx = tx - this.headX;
        const dy = ty - this.headY;
        if (Math.hypot(dx, dy) > 18) {
          desiredAngle = Math.atan2(dy, dx);
        }
      }

      if (desiredAngle !== null) {
        this.heading += this._shortestAngleDiff(desiredAngle, this.heading) * 0.22;
      }

      const preset = SNAKE_SPEED_PRESETS[this.speed] || SNAKE_SPEED_PRESETS.slow;
      const moveSpd = preset.speed2d * (this.boostTimer > 0 ? 1.55 : 1.0);
      this.headX += Math.cos(this.heading) * moveSpd;
      this.headY += Math.sin(this.heading) * moveSpd;

      // Record smooth trail
      const last = this.trail[0];
      const distFromLast = last ? Math.hypot(this.headX - last.x, this.headY - last.y) : STEP_DIST;
      if (distFromLast >= STEP_DIST) {
        this.trail.unshift({ x: this.headX, y: this.headY });
        const maxTrail = Math.max(80, Math.ceil((this.targetSegments * SEG_SPACING) / STEP_DIST) + 25);
        if (this.trail.length > maxTrail) this.trail.length = maxTrail;
      }

      // Steam / Exhaust trail particles for Trains & Rockets
      const creature = SNAKE_CREATURES[this.skinKey] || SNAKE_CREATURES.steam;
      if (creature.kind === 'train' && this.skinKey === 'steam' && this.tick % 4 === 0) {
        this.particles.push({
          x: this.headX - Math.cos(this.heading) * 4,
          y: this.headY - Math.sin(this.heading) * 4,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.9 - Math.random() * 0.6,
          r: 4 + Math.random() * 4,
          color: 'rgba(241, 245, 249, 0.72)',
          life: 24
        });
      } else if (creature.kind === 'rocket' && this.tick % 2 === 0) {
        this.particles.push({
          x: this.headX - Math.cos(this.heading) * 14,
          y: this.headY - Math.sin(this.heading) * 14,
          vx: -Math.cos(this.heading) * 1.4 + (Math.random() - 0.5),
          vy: -Math.sin(this.heading) * 1.4 + (Math.random() - 0.5),
          r: 3 + Math.random() * 3,
          color: this.tick % 4 === 0 ? '#fde047' : '#f97316',
          life: 14
        });
      }

      // Arena Boundary
      const b = this._bounds();
      const pad = 14;
      if (
        this.headX < b.left + pad ||
        this.headX > b.right - pad ||
        this.headY < b.top + pad ||
        this.headY > b.bottom - pad
      ) {
        if (preset.wallBounce) {
          if (this.headX < b.left + pad) {
            this.headX = b.left + pad;
            this.heading = Math.atan2(Math.sin(this.heading), Math.abs(Math.cos(this.heading)));
          } else if (this.headX > b.right - pad) {
            this.headX = b.right - pad;
            this.heading = Math.atan2(Math.sin(this.heading), -Math.abs(Math.cos(this.heading)));
          }
          if (this.headY < b.top + pad) {
            this.headY = b.top + pad;
            this.heading = Math.atan2(Math.abs(Math.sin(this.heading)), Math.cos(this.heading));
          } else if (this.headY > b.bottom - pad) {
            this.headY = b.bottom - pad;
            this.heading = Math.atan2(-Math.abs(Math.sin(this.heading)), Math.cos(this.heading));
          }
          if (this.tick % 12 === 0 && AudioEngine) AudioEngine.boing();
        } else {
          this._handleHazardHit('⚡ Laser Wall!');
          this.headX = Math.max(b.left + pad + 4, Math.min(b.right - pad - 4, this.headX));
          this.headY = Math.max(b.top + pad + 4, Math.min(b.bottom - pad - 4, this.headY));
          this.heading += Math.PI * 0.75;
          if (!this.running) return;
        }
      }

      // Obstacles
      if (this.invulnTimer === 0) {
        for (const obs of this.obstacles) {
          if (Math.hypot(this.headX - obs.x, this.headY - obs.y) < obs.r + 12) {
            this._handleHazardHit('💥 Bumper Hit!');
            if (!this.running) return;
            break;
          }
        }
      }

      // Self-collision
      if (!preset.selfSafe && this.invulnTimer === 0 && this.targetSegments >= 10) {
        const segs = this._sampleSegments();
        for (let i = 6; i < segs.length; i++) {
          if (Math.hypot(this.headX - segs[i].x, this.headY - segs[i].y) < 15) {
            this._handleHazardHit('🐍 Tangled!');
            if (!this.running) return;
            break;
          }
        }
      }

      // Eat Orbs
      let nearest = 999;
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
        const dy = this.headY - orb.y;
        const dist = Math.hypot(dx, dy);
        if (dist < nearest) nearest = dist;

        if (this.magnetTimer > 0 && dist < 170 && dist > 1) {
          orb.x += (dx / dist) * 4.2;
          orb.y += (dy / dist) * 4.2;
        }

        if (dist < 24) {
          this._eatOrb(orb, i);
        }
      }
      this.mouthOpen += ((nearest < 54 ? 1 : 0) - this.mouthOpen) * 0.25;

      while (this.orbs.length < 8) {
        this._spawnOrb();
      }

      for (let i = this.pulseWaves.length - 1; i >= 0; i--) {
        this.pulseWaves[i] += 0.35;
        if (this.pulseWaves[i] > this.targetSegments + 2) this.pulseWaves.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 1.1;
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
      this._spawnBurst(this.headX, this.headY, '#fb7185', 14);
      if (this.shields <= 0) {
        this._finishGame(label);
      } else {
        this._addPopup(this.headX, this.headY - 22, `${label} 🛡️ ${this.shields}`, '#fb7185');
        this._emitScore();
      }
    }

    _eatOrb(orb, idx) {
      this.orbs.splice(idx, 1);
      this.pulseWaves.push(0);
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
        popupText = `🌟 +${pts * this.combo} (+2!)`;
        popColor = '#fde047';
        if (AudioEngine) AudioEngine.correct();
      } else if (orb.kind === 'magnet') {
        pts = 20;
        grow = 1;
        this.magnetTimer = 360;
        popupText = '🧲 MAGNET!';
        popColor = '#f472b6';
        if (AudioEngine) AudioEngine.magic();
      } else if (orb.kind === 'turbo') {
        pts = 20;
        grow = 1;
        this.boostTimer = 210;
        popupText = '⚡ TURBO!';
        popColor = '#38bdf8';
        if (AudioEngine) AudioEngine.magic();
      } else if (orb.kind === 'treasure' && orb.mat) {
        pts = orb.mat.pts;
        grow = 2;
        starGain = orb.mat.stars;
        collectedMaterial = orb.mat.id;
        popupText = `${orb.mat.emoji} +${pts * this.combo}!`;
        popColor = orb.mat.glow;
        if (AudioEngine) AudioEngine.magic();
      } else {
        if (AudioEngine) AudioEngine.chomp();
        if (this.combo >= 2) popupText = `+${pts * this.combo} x${this.combo}!`;
      }

      this.score += pts * this.combo;
      this.targetSegments += grow;
      this.stars += starGain;

      if (this.targetSegments % 10 === 0) {
        this.stars += 1;
        starGain += 1;
        if (AudioEngine) AudioEngine.fanfare();
        this._addPopup(
          this.canvas.width / 2,
          this.canvas.height * 0.25,
          `🎉 LENGTH ${this.targetSegments}! +1 ⭐`,
          '#fde047'
        );
      }

      this._spawnBurst(orb.x, orb.y, popColor, 14);
      this._addPopup(orb.x, orb.y - 12, popupText, popColor);
      this._emitScore({ collectedMaterial, collectedStar: starGain > 0 ? starGain : 0 });
    }

    _spawnBurst(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
        const spd = 1.6 + Math.random() * 3.2;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2.5 + Math.random() * 3.5,
          color,
          life: 20 + Math.random() * 10
        });
      }
    }

    _addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, life: 44 });
    }

    _sampleSegments() {
      const segs = [{ x: this.headX, y: this.headY, angle: this.heading }];
      if (this.trail.length === 0) return segs;

      let targetDist = SEG_SPACING;
      let accDist = 0;
      let prev = { x: this.headX, y: this.headY };

      for (let i = 0; i < this.trail.length && segs.length < this.targetSegments; i++) {
        const pt = this.trail[i];
        const segLen = Math.hypot(pt.x - prev.x, pt.y - prev.y);
        if (accDist + segLen >= targetDist) {
          const remain = targetDist - accDist;
          const t = segLen > 0 ? remain / segLen : 0;
          const sx = prev.x + (pt.x - prev.x) * t;
          const sy = prev.y + (pt.y - prev.y) * t;
          const ang = Math.atan2(prev.y - sy, prev.x - sx);
          segs.push({ x: sx, y: sy, angle: ang });
          prev = { x: sx, y: sy };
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

    _draw2DSegment(ctx, seg, idx, total, creature) {
      let pulseBoost = 0;
      for (const wave of this.pulseWaves) {
        const d = Math.abs(wave - idx);
        if (d < 1.8) pulseBoost = Math.max(pulseBoost, (1 - d / 1.8) * 4.5);
      }

      const sc = getCreatureSegmentStyle(idx, creature, this.tick);
      const r = Math.max(7, 13.5 - (idx / Math.max(14, total)) * 5.2) + pulseBoost;

      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.angle);

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 3, r + 1, r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      if (creature.kind === 'train') {
        // Coupler bar
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(18, 0);
        ctx.stroke();

        // Train coach body
        const cw = 22 + pulseBoost;
        const ch = 16 + pulseBoost * 0.5;
        const grad = ctx.createLinearGradient(0, -ch / 2, 0, ch / 2);
        grad.addColorStop(0, sc.top);
        grad.addColorStop(1, sc.bot);
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-cw / 2, -ch / 2, cw, ch, creature.mode === 'bullet' ? 6 : 3);
        ctx.fill();
        ctx.stroke();

        // Roof & glowing passenger windows
        ctx.fillStyle = creature.mode === 'bullet' ? '#38bdf8' : '#fde047';
        ctx.fillRect(-cw * 0.3, -ch * 0.28, cw * 0.6, ch * 0.56);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-cw * 0.22, -ch * 0.16, cw * 0.16, ch * 0.32);
        ctx.fillRect(cw * 0.06, -ch * 0.16, cw * 0.16, ch * 0.32);
      } else if (creature.kind === 'caterpillar') {
        // Cute little wiggling caterpillar legs
        const wiggle = Math.sin(this.tick * 0.35 + idx) * 2.5;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.lineTo(wiggle, -r - 4);
        ctx.moveTo(0, r * 0.7);
        ctx.lineTo(-wiggle, r + 4);
        ctx.stroke();

        ctx.fillStyle = sc.top;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = creature.accent;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (creature.kind === 'rocket') {
        // Space satellite pod
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -r - 3);
        ctx.lineTo(0, r + 3);
        ctx.stroke();
        ctx.fillStyle = sc.top;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Smooth shaded circle for Snake / Dino / Shark
        if (creature.kind === 'dino' && idx % 2 === 0) {
          ctx.fillStyle = creature.accent;
          ctx.beginPath();
          ctx.moveTo(-4, -r * 0.8);
          ctx.lineTo(0, -r - 5);
          ctx.lineTo(4, -r * 0.8);
          ctx.closePath();
          ctx.fill();
        }
        const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 2, 0, 0, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, sc.top);
        grad.addColorStop(1, sc.bot);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _draw2DHead(ctx, seg, creature) {
      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.angle);

      if (creature.kind === 'train') {
        // Headlight glow cone
        const beam = ctx.createLinearGradient(14, 0, 68, 0);
        beam.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(14, -5);
        ctx.lineTo(68, -22);
        ctx.lineTo(68, 22);
        ctx.lineTo(14, 5);
        ctx.closePath();
        ctx.fill();

        // Locomotive body
        ctx.fillStyle = creature.head;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (creature.mode === 'bullet') {
          ctx.moveTo(-14, -10);
          ctx.lineTo(6, -10);
          ctx.quadraticCurveTo(24, 0, 6, 10);
          ctx.lineTo(-14, 10);
          ctx.closePath();
        } else {
          ctx.roundRect(-14, -10, 28, 20, 4);
        }
        ctx.fill();
        ctx.stroke();

        // Windshield / Boiler accents
        ctx.fillStyle = creature.accent;
        ctx.beginPath();
        ctx.roundRect(-11, -7, 10, 14, 2);
        ctx.fill();

        if (creature.mode === 'steam') {
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(7, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.ellipse(8, 0, 5, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (creature.kind === 'rocket') {
        // Space rocket nose cone
        ctx.fillStyle = creature.accent;
        ctx.beginPath();
        ctx.moveTo(-10, -8);
        ctx.lineTo(-16, -15);
        ctx.lineTo(-2, -9);
        ctx.moveTo(-10, 8);
        ctx.lineTo(-16, 15);
        ctx.lineTo(-2, 9);
        ctx.fill();

        ctx.fillStyle = creature.head;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, -10);
        ctx.lineTo(6, -10);
        ctx.quadraticCurveTo(24, 0, 6, 10);
        ctx.lineTo(-12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(3, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Snake / Caterpillar / Dino / Shark head
        const r = 15.5;
        if (creature.kind === 'snake' && (Math.sin(this.tick * 0.25) > 0.1 || this.mouthOpen > 0.2)) {
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(r * 0.7, 0);
          ctx.lineTo(r + 10, 0);
          ctx.lineTo(r + 14, -4);
          ctx.moveTo(r + 10, 0);
          ctx.lineTo(r + 14, 4);
          ctx.stroke();
        }
        if (creature.kind === 'caterpillar') {
          ctx.strokeStyle = creature.accent;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(6, -6);
          ctx.lineTo(14, -13);
          ctx.moveTo(6, 6);
          ctx.lineTo(14, 13);
          ctx.stroke();
        }
        if (creature.kind === 'shark') {
          ctx.fillStyle = creature.headDark;
          ctx.beginPath();
          ctx.moveTo(0, -r + 2);
          ctx.lineTo(-6, -r - 8);
          ctx.lineTo(6, -r + 3);
          ctx.moveTo(0, r - 2);
          ctx.lineTo(-6, r + 8);
          ctx.lineTo(6, r - 3);
          ctx.fill();
        }

        const grad = ctx.createRadialGradient(2, -4, 2, 0, 0, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, creature.head);
        grad.addColorStop(1, creature.headDark);
        ctx.fillStyle = grad;
        ctx.strokeStyle = this.boostTimer > 0 ? '#38bdf8' : 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(2, 0, r * 1.12, r * 0.96, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Eyes
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(6, side * 7, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(7.5, side * 7, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    _render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const world = SNAKE_WORLDS[this.worldKey] || SNAKE_WORLDS.cyber;
      const creature = SNAKE_CREATURES[this.skinKey] || SNAKE_CREATURES.steam;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (this.shakeFrames > 0) {
        ctx.translate((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
      }

      // 1. Background (2D World or AR Camera)
      const camActive = this.showCamera && this.hasCamera && this.video.readyState >= 2;
      if (camActive) {
        this._drawVideoCover(ctx, w, h);
        ctx.fillStyle = 'rgba(9, 13, 36, 0.34)';
        ctx.fillRect(0, 0, w, h);
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, world.boardBgA);
        bg.addColorStop(1, world.boardBgB);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      const b = this._bounds();

      // 2. Crisp 2D Arena Board & Grid
      ctx.save();
      ctx.fillStyle = camActive ? 'rgba(15, 23, 42, 0.28)' : 'rgba(15, 23, 42, 0.25)';
      ctx.strokeStyle = world.wallGlow;
      ctx.lineWidth = 3.5;
      ctx.shadowColor = world.wallGlow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(b.left, b.top, b.right - b.left, b.bottom - b.top, 18);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Inner grid lines
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(b.left, b.top, b.right - b.left, b.bottom - b.top, 18);
      ctx.clip();
      ctx.strokeStyle = world.gridLine;
      ctx.lineWidth = 1;
      const step = 36;
      for (let gx = b.left; gx < b.right; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, b.top);
        ctx.lineTo(gx, b.bottom);
        ctx.stroke();
      }
      for (let gy = b.top; gy < b.bottom; gy += step) {
        ctx.beginPath();
        ctx.moveTo(b.left, gy);
        ctx.lineTo(b.right, gy);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Obstacles
      for (const obs of this.obstacles) {
        ctx.save();
        ctx.fillStyle = world.pillarSide;
        ctx.strokeStyle = world.wallGlow;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = world.pillarTop;
        ctx.beginPath();
        ctx.arc(obs.x - 3, obs.y - 3, obs.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Point Orbs & Treasures
      for (const orb of this.orbs) {
        const pulse = 1 + Math.sin(orb.phase) * 0.14;
        ctx.save();
        ctx.shadowColor = orb.color;
        ctx.shadowBlur = 12;
        if (orb.kind === 'treasure' && orb.mat && drawTreasureCanvasItem) {
          ctx.translate(orb.x, orb.y);
          drawTreasureCanvasItem(ctx, orb.mat.id, 15 * pulse, this.tick);
        } else if (orb.kind === 'golden' || orb.kind === 'magnet' || orb.kind === 'turbo') {
          ctx.fillStyle = orb.color;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, 14 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '16px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            orb.kind === 'golden' ? '⭐' : orb.kind === 'magnet' ? '🧲' : '⚡',
            orb.x,
            orb.y + 1
          );
        } else {
          const grad = ctx.createRadialGradient(orb.x - 3, orb.y - 3, 2, orb.x, orb.y, 11 * pulse);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, orb.color);
          grad.addColorStop(1, '#0f172a');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, 11 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Snake / Train Segments (tail to head)
      const segments = this._sampleSegments();
      const blinkHide = this.invulnTimer > 0 && Math.floor(this.invulnTimer / 4) % 2 === 1;
      if (!blinkHide) {
        for (let i = segments.length - 1; i >= 1; i--) {
          this._draw2DSegment(ctx, segments[i], i, segments.length, creature);
        }
        if (segments[0]) {
          this._draw2DHead(ctx, segments[0], creature);
        }
      }

      // 6. Pointer Guide & AR Hand Overlay
      if (this.pointer.active) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.headX, this.headY);
        ctx.lineTo(this.pointer.x, this.pointer.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.beginPath();
        ctx.arc(this.pointer.x, this.pointer.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this.arPointer) {
        const px = this.arPointer.x * w;
        const py = this.arPointer.y * h;
        ctx.save();
        ctx.fillStyle = this.arPointer.pinch ? '#38bdf8' : '#fde047';
        ctx.beginPath();
        ctx.arc(px, py, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active Power-up / Shield badges
      const preset = SNAKE_SPEED_PRESETS[this.speed] || SNAKE_SPEED_PRESETS.slow;
      const badges = [];
      if (!preset.wallBounce || !preset.selfSafe) {
        badges.push(`🛡️ ${'❤️'.repeat(Math.max(0, this.shields))}`);
      }
      if (this.magnetTimer > 0) badges.push(`🧲 ${Math.ceil(this.magnetTimer / 60)}s`);
      if (this.boostTimer > 0) badges.push(`⚡ ${Math.ceil(this.boostTimer / 60)}s`);
      if (badges.length > 0) {
        ctx.save();
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        let bx = b.left + 10;
        const by = b.top + 18;
        for (const text of badges) {
          const tw = ctx.measureText(text).width + 16;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.beginPath();
          ctx.roundRect(bx, by - 12, tw, 24, 999);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(text, bx + 8, by);
          bx += tw + 8;
        }
        ctx.restore();
      }

      // 7. Particles & Popups
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life / 14);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (const pop of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life / 18);
        ctx.font = '900 18px system-ui, sans-serif';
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

  app.Snake2DGame = Snake2DGame;
})(window.KidApp = window.KidApp || {});
