/* Arcade race simulation and input arbitration. */
(function (app) {
  'use strict';

  const { AudioEngine, pickRandomTreasure, RacerHands, RacerScene, RacerTracks, RacerCars, racerRoadCenter } = app;
  const PRESETS = {
    slow: { top: 25, length: 1400, duration: 90, trafficGap: 190 },
    medium: { top: 34, length: 1750, duration: 75, trafficGap: 145 },
    fast: { top: 43, length: 1950, duration: 60, trafficGap: 120 }
  };
  const LANES = [-3.52, 0, 3.52];
  const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowdown: 'brake', s: 'brake', arrowup: 'boost', w: 'boost', ' ': 'boost' };

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function ease(from, to, rate, dt) {
    return from + (to - from) * (1 - Math.exp(-rate * dt));
  }

  class CarRacerGame {
    constructor({ canvas, video, startGesture, onStatus, onScore, onPhase, onFinish }) {
      this.canvas = canvas;
      this.scene = new RacerScene(canvas);
      this.hands = new RacerHands(video, onStatus);
      this.onScore = onScore;
      this.onPhase = onPhase;
      this.onFinish = onFinish;
      this.startGesture = startGesture;
      this.keys = new Set();
      this.touch = new Set();
      this.phase = 'closed';
      this.bindPointer();
      window.addEventListener('blur', () => {
        this.clearControls();
        this.clearStartGesture();
      });
    }

    bindPointer() {
      const steer = (event) => {
        const bounds = this.canvas.getBoundingClientRect();
        this.pointerSteer = clamp(((event.clientX - bounds.left) / bounds.width - 0.5) * 2.4, -1, 1);
      };
      this.canvas.addEventListener('pointerdown', (event) => {
        if (this.phase !== 'race' || this.pointerId != null || event.button !== 0) return;
        this.pointerId = event.pointerId;
        this.canvas.setPointerCapture(event.pointerId);
        steer(event);
      });
      this.canvas.addEventListener('pointermove', (event) => {
        if (event.pointerId === this.pointerId) steer(event);
      });
      this.canvas.addEventListener('lostpointercapture', (event) => {
        if (event.pointerId === this.pointerId) this.pointerId = null;
      });
    }

    key(event, pressed) {
      const key = event.key.toLowerCase();
      const action = Object.hasOwn(KEYS, key) ? KEYS[key] : null;
      if (!action) return;
      if (!pressed) this.keys.delete(key);
      if (this.phase !== 'race' || (pressed && app.isMotionPaused(this))) return;
      if (pressed && action === 'boost' && event.target?.closest?.('button') && key === ' ') return;
      event.preventDefault();
      if (!pressed) return;
      this.keys.add(key);
      if (action === 'boost' && !event.repeat) this.triggerBoost();
    }

    setControl(control, pressed) {
      if (pressed) this.touch.add(control);
      else this.touch.delete(control);
    }

    clearControls() {
      this.keys.clear();
      this.touch.clear();
      const pointer = this.pointerId;
      this.pointerId = null;
      if (pointer != null && this.canvas.hasPointerCapture(pointer)) this.canvas.releasePointerCapture(pointer);
    }

    stage(speedKey, carKey, trackKey) {
      this.setSpeed(speedKey);
      this.setCar(carKey);
      this.setTrack(trackKey);
      this.reset();
      this.setPhase('ready');
      if (!this.raf) {
        this.lastFrame = null;
        this.raf = requestAnimationFrame((now) => this.frame(now));
      }
    }

    start({ nativeFullscreen = true } = {}) {
      if (this.phase === 'closed') return;
      this.reset();
      this.setPhase('countdown');
      if (nativeFullscreen) this.enterFullscreen();
      this.startEngine();
    }

    clearStartHold() {
      this.startHoldSince = null;
      if (!this.startGesture) return;
      this.startGesture.progress.value = 0;
      this.startGesture.progress.classList.add('hidden');
      this.startGesture.button.classList.remove('is-hand-target');
    }

    clearStartGesture() {
      this.startGesture?.cursor.classList.add('hidden');
      this.clearStartHold();
    }

    updateStartGesture(now, paused) {
      if (!this.startGesture) return;
      const { stage, button, cursor, progress } = this.startGesture;
      const { hands, lastSeen } = this.hands;
      const [hand] = hands;
      if (paused || hands.length !== 1 || now - lastSeen > 190 ||
          !Number.isFinite(hand.x) || !Number.isFinite(hand.y)) {
        this.clearStartGesture();
        return;
      }

      const bounds = stage.getBoundingClientRect();
      const target = button.getBoundingClientRect();
      if (!bounds.width || !bounds.height || !target.width || !target.height) {
        this.clearStartGesture();
        return;
      }
      if (now - this.startGestureFrame > 190) this.clearStartHold();
      this.startGestureFrame = now;
      // A palm can reach the screen edges without having to leave the camera frame.
      const x = clamp((hand.x - 0.16) / 0.68, 0, 1) * bounds.width;
      const y = clamp((hand.y - 0.14) / 0.72, 0, 1) * bounds.height;
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      cursor.classList.remove('hidden');
      const clientX = x + bounds.left;
      const clientY = y + bounds.top;
      if (clientX < target.left || clientX > target.right || clientY < target.top || clientY > target.bottom) {
        this.clearStartHold();
        return;
      }

      this.startHoldSince ??= now;
      button.classList.add('is-hand-target');
      progress.classList.remove('hidden');
      progress.value = Math.min(progress.max, (now - this.startHoldSince) / 1000);
      if (progress.value >= progress.max && lastSeen === now) {
        AudioEngine.pop();
        this.start({ nativeFullscreen: false });
      }
    }

    enterFullscreen() {
      if (document.fullscreenElement || this.fullscreenRequest) return;
      const target = this.canvas.closest('.ps-app');
      if (!target?.requestFullscreen) return;
      this.fullscreenRequest = true;
      target.requestFullscreen().then(() => {
        this.fullscreenTarget = target;
        if (this.phase === 'closed') this.leaveFullscreen();
      }, () => {
        // The race still fills the viewport if native fullscreen is unavailable.
      }).finally(() => {
        this.fullscreenRequest = false;
      });
    }

    leaveFullscreen() {
      const target = this.fullscreenTarget;
      this.fullscreenTarget = null;
      if (target && document.fullscreenElement === target) document.exitFullscreen().catch(() => {});
    }

    reset() {
      this.clearControls();
      this.racePreset = this.preset;
      this.length = this.racePreset.length;
      this.timeLimit = this.racePreset.duration;
      this.elapsed = 0;
      this.wallClock = 0;
      this.countdown = 3;
      this.nextHud = 0;
      this.x = 0;
      this.cameraX = 0;
      this.speed = 0;
      this.yaw = 0;
      this.steer = 0;
      this.lateralSpeed = 0;
      this.distance = 0;
      this.braking = false;
      this.nitro = 0.58;
      this.boost = 0;
      this.boostCamera = 0;
      this.impact = 0;
      this.score = 0;
      this.stars = 0;
      this.notice = '';
      this.noticeTime = 0;
      this.items = [];
      this.nextTraffic = 102;
      this.nextPickup = 60;
      this.wave = 0;
      this.populate();
      this.emitScore();
    }

    setPhase(phase) {
      this.clearStartGesture();
      this.phase = phase;
      this.onPhase(phase);
    }

    setSpeed(key) {
      this.preset = Object.hasOwn(PRESETS, key) ? PRESETS[key] : PRESETS.slow;
      if (this.phase === 'ready') this.reset();
    }

    setCar(key) {
      this.carKey = Object.hasOwn(RacerCars, key) ? key : 'racer';
    }

    setTrack(key) {
      this.trackKey = Object.hasOwn(RacerTracks, key) ? key : 'highway';
      return RacerTracks[this.trackKey].name;
    }

    toggleCamera() {
      if (this.hands.active) {
        this.clearStartGesture();
        this.hands.stop();
      }
      else this.hands.start();
    }

    toggleCameraView() {
      this.hands.visible = !this.hands.visible;
      return this.hands.visible;
    }

    stop() {
      this.phase = 'closed';
      this.clearStartGesture();
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.clearControls();
      this.hands.stop();
      this.stopEngine();
      this.leaveFullscreen();
    }

    startEngine() {
      if (this.engine || AudioEngine.isMuted()) return;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      const context = new Context();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      oscillator.type = 'sawtooth';
      filter.frequency.value = 170;
      gain.gain.value = 0;
      oscillator.connect(filter).connect(gain).connect(context.destination);
      oscillator.start();
      this.engine = { context, oscillator, gain, filter };
      context.resume().catch(() => {});
    }

    stopEngine() {
      if (!this.engine) return;
      const { context, oscillator } = this.engine;
      this.engine = null;
      oscillator.stop();
      context.close().catch(() => {});
    }

    updateEngine(paused) {
      if (!this.engine) return;
      const { context, oscillator, gain, filter } = this.engine;
      const now = context.currentTime;
      const gearSpeed = this.speed % 11;
      oscillator.frequency.setTargetAtTime(33 + gearSpeed * 3.1 + Math.floor(this.speed / 11) * 3, now, 0.09);
      filter.frequency.setTargetAtTime(110 + gearSpeed * 14 + (this.boost > 0 ? 130 : 0), now, 0.12);
      gain.gain.setTargetAtTime(paused || AudioEngine.isMuted() ? 0 : 0.026 + this.speed * 0.0005, now, 0.08);
    }

    canBoost() {
      return this.phase === 'race' && this.boost === 0 && this.nitro >= 0.25 && !this.braking;
    }

    triggerBoost(fromGesture = false) {
      if (!this.canBoost() || app.isMotionPaused(this)) return;
      this.nitro -= 0.25;
      this.boost = 1.65;
      this.notify(fromGesture ? 'PUSH BOOST' : 'NITRO');
      AudioEngine.pop();
    }

    populate() {
      const horizon = Math.min(this.length - 14, this.distance + 360);
      while (this.nextPickup <= horizon) {
        const index = Math.round((this.nextPickup - 60) / 59);
        const type = ['nitro', 'treasure', 'star', 'treasure'][index % 4];
        const material = type === 'treasure' ? pickRandomTreasure() : null;
        const x = LANES[[1, 2, 0, 1, 0, 2][index % 6]];
        this.items.push({ type, material, x, z: this.nextPickup });
        this.nextPickup += 59;
      }
      while (this.nextTraffic <= horizon) {
        const x = LANES[this.wave % LANES.length];
        this.items.push({
          type: 'traffic', x, z: this.nextTraffic, paint: this.wave % 4,
          speed: this.racePreset.top * (0.46 + (this.wave % 3) * 0.075), passed: false
        });
        this.nextTraffic += this.racePreset.trafficGap;
        this.wave++;
      }
    }

    notify(message) {
      this.notice = message;
      this.noticeTime = this.elapsed + 1.35;
    }

    collect(item) {
      item.collected = true;
      if (item.type === 'nitro') {
        this.nitro = Math.min(1, this.nitro + 0.37);
        this.score += 30;
        this.notify('NITRO REFILL +30');
        AudioEngine.pop();
      } else if (item.type === 'treasure') {
        this.score += item.material.pts;
        this.stars += item.material.stars;
        this.notify(`${item.material.short} +${item.material.pts}`);
        AudioEngine.magic();
        this.emitScore({ collectedMaterial: item.material.id });
      } else {
        this.score += 20;
        this.stars++;
        this.notify('STAR +20');
        AudioEngine.correct();
        this.emitScore({ collectedStar: true });
      }
    }

    drive(dt) {
      this.elapsed += dt;
      this.impact = Math.max(0, this.impact - dt);
      const controls = new Set([...this.touch, ...Array.from(this.keys, (key) => KEYS[key])]);
      this.braking = controls.has('brake');
      this.boost = this.braking ? 0 : Math.max(0, this.boost - dt);
      const manual = Number(controls.has('right')) - Number(controls.has('left'));
      const steering = controls.has('left') || controls.has('right') ? manual : this.pointerId != null ? this.pointerSteer : this.hands.steer;
      this.steer = ease(this.steer, steering, 13, dt);

      const offRoad = Math.abs(this.x) > 5.0;
      const targetSpeed = this.braking ? 7 : offRoad ? this.racePreset.top * 0.52 : this.racePreset.top + (this.boost > 0 ? 12 : 0);
      const acceleration = this.braking ? 17 : offRoad ? 12 : this.boost > 0 ? 22 : 7.5;
      this.speed += clamp(targetSpeed - this.speed, -acceleration * dt, acceleration * dt);
      this.boostCamera = ease(this.boostCamera, Number(this.boost > 0), 6, dt);
      const track = RacerTracks[this.trackKey];
      const z = this.distance;
      const curve = (racerRoadCenter(z + 8, track) + racerRoadCenter(z - 8, track) - 2 * racerRoadCenter(z, track)) / 64;
      // Soft steering assist limits curvature drift at lower speeds.
      const slip = curve * this.speed * this.speed * -0.26;
      const steerSpeed = this.steer * Math.min(7.0, this.speed * (this.braking ? 0.31 : 0.24));
      this.lateralSpeed = ease(this.lateralSpeed, steerSpeed + slip, this.braking ? 4.7 : 8.2, dt);
      this.x = clamp(this.x + this.lateralSpeed * dt, -6.35, 6.35);
      this.cameraX = ease(this.cameraX, this.x, 4, dt);
      this.yaw = ease(this.yaw, this.steer * (this.braking ? 0.47 : 0.32) + this.lateralSpeed * 0.022, 7, dt);
      if (Math.abs(this.x) > 6.29 && this.speed > 9 && !this.impact) this.collision('BARRIER');
      this.distance = Math.min(this.length, z + this.speed * dt);

      for (const item of this.items) {
        if (item.type === 'traffic') {
          item.z += item.speed * dt;
          const gap = item.z - this.distance;
          const separation = Math.abs(this.x - item.x);
          if (Math.abs(gap) < 3.6 && separation < 1.77 && !this.impact) {
            this.collision('TRAFFIC');
            item.passed = true;
            this.lateralSpeed += (this.x >= item.x ? 1 : -1) * 2.8;
          } else if (gap < -3.6 && !item.passed) {
            item.passed = true;
            if (separation < 3.5) {
              this.score += 10;
              this.nitro = Math.min(1, this.nitro + 0.05);
              this.notify('CLEAN PASS +10');
            }
          }
        } else if (!item.collected && Math.abs(item.z - this.distance) < 2 && Math.abs(item.x - this.x) < 1.26) {
          this.collect(item);
        }
      }
      this.items = this.items.filter((item) => !item.collected && item.z > this.distance - 12);
      this.populate();

      if (this.distance >= this.length || this.elapsed >= this.timeLimit) this.finish();
    }

    collision(message) {
      this.speed *= 0.54;
      this.impact = 0.66;
      this.boost = 0;
      this.notify(message);
      AudioEngine.crack();
    }

    finish() {
      this.setPhase('finish');
      this.clearControls();
      this.stopEngine();
      this.hands.stop();
      this.emitScore();
      this.onFinish({ score: this.score, stars: this.stars, elapsed: this.elapsed, completed: this.distance >= this.length });
    }

    emitScore(extra = {}) {
      this.onScore({
        score: this.score, stars: this.stars, mph: Math.round(this.speed * 2.237),
        timeLeft: Math.max(0, Math.ceil(this.timeLimit - this.elapsed)),
        progress: Math.floor(this.distance / this.length * 100), nitro: Math.floor(this.nitro * 100),
        steer: this.steer, count: Math.ceil(this.countdown),
        boosting: this.boost > 0, boostReady: this.canBoost(),
        notice: this.noticeTime > this.elapsed ? this.notice : '',
        ...extra
      });
    }

    frame(now) {
      this.raf = null;
      if (this.phase === 'closed') return;
      const dt = this.lastFrame == null ? 0 : Math.min((now - this.lastFrame) / 1000, 0.1);
      this.lastFrame = now;
      const paused = app.isMotionPaused(this, now);
      this.wallClock += dt;
      if (this.hands.sample(now, !paused && this.phase === 'race')) this.triggerBoost(true);
      if (this.phase === 'ready') this.updateStartGesture(now, paused);
      if (!paused) {
        if (this.phase === 'countdown') {
          this.countdown = Math.max(0, this.countdown - dt);
          if (this.countdown === 0) {
            this.setPhase('race');
            this.notify('GO');
            AudioEngine.pop();
          }
        } else if (this.phase === 'race') {
          for (let remaining = dt; remaining > 0 && this.phase === 'race'; remaining -= 1 / 60) {
            this.drive(Math.min(remaining, 1 / 60));
          }
        }
      } else {
        this.clearControls();
      }
      this.updateEngine(paused);
      if (now >= this.nextHud) {
        this.emitScore();
        this.nextHud = now + 90;
      }
      this.scene.render(this);
      this.raf = requestAnimationFrame((time) => this.frame(time));
    }
  }

  app.CarRacerGame = CarRacerGame;
})(window.KidApp = window.KidApp || {});
