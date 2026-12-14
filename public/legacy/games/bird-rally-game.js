/* Bird Photo Safari rules, input and round lifecycle. */
(function (app) {
  'use strict';

  const { AudioEngine, BIRD_RALLY_SPECIES, BirdRallyScene } = app;
  const MODES = {
    gentle: { time: 75, goals: [3, 4, 5], speed: 0.16, gap: 1.04, assist: 1.12 },
    dash: { time: 60, goals: [4, 6, 8], speed: 0.22, gap: 0.77, assist: 0.97 },
    practice: { time: Infinity, goals: [4], speed: 0.13, gap: 1.28, assist: 1.23 }
  };
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  const HAND_GRACE = 155;

  function pinchRatio(hand, aspect) {
    if (hand?.length !== 21) return null;
    const distance = (a, b) => Math.hypot(
      (hand[b].x - hand[a].x) * aspect, hand[b].y - hand[a].y,
      ((hand[b].z ?? 0) - (hand[a].z ?? 0)) * aspect
    );
    const palm = Math.max(distance(0, 9), distance(5, 17));
    return Number.isFinite(palm) && palm > 0.018 ? distance(4, 8) / palm : null;
  }

  class BirdCameraGesture {
    reset() {
      this.armed = false;
      this.lastHandAt = -Infinity;
    }

    sample(hand, worldHand, aspect, now, canTakePhoto) {
      if (!canTakePhoto || now - this.lastHandAt > HAND_GRACE) this.reset();
      const index = hand?.[8];
      if (!Number.isFinite(index?.x) || !Number.isFinite(index?.y)) return null;
      const aim = {
        x: clamp((1 - index.x - 0.17) / 0.66, 0.02, 0.98),
        y: clamp((index.y - 0.12) / 0.76, 0.13, 0.86)
      };
      const ratio = pinchRatio(worldHand, 1) ?? pinchRatio(hand, aspect);
      if (!canTakePhoto || !Number.isFinite(ratio)) return { aim, takePhoto: false };
      this.lastHandAt = now;
      const takePhoto = this.armed && ratio < 0.28;
      if (takePhoto) this.armed = false;
      else if (ratio > 0.52) this.armed = true;
      return { aim, takePhoto };
    }
  }

  class BirdRallyGame {
    constructor({ canvas, video, onStatus, onPhase, onScore, onNotice, onFinish }) {
      this.canvas = canvas;
      this.video = video;
      this.onStatus = onStatus;
      this.onPhase = onPhase;
      this.onScore = onScore;
      this.onNotice = onNotice;
      this.onFinish = onFinish;
      this.scene = new BirdRallyScene(canvas);
      this.trigger = new BirdCameraGesture();
      this.videoFrameId = null;
      this.keys = new Set();
      this.phase = 'closed';
      this.mode = 'gentle';
      this.bindInput();
    }

    bindInput() {
      const point = (event) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: clamp((event.clientX - rect.left) / rect.width, 0.02, 0.98),
          y: clamp((event.clientY - rect.top) / rect.height, 0.13, 0.86)
        };
      };
      this.canvas.addEventListener('pointermove', (event) => {
        if (this.phase === 'play' && event.pointerType === 'mouse' && (!this.handAim || event.buttons)) {
          this.aimWithTouch(point(event));
        }
      });
      this.canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary || this.phase !== 'play' || app.isMotionPaused(this)) return;
        this.canvas.focus({ preventScroll: true });
        this.aimWithTouch(point(event));
        this.takePhoto();
      });
      this.canvas.addEventListener('keydown', (event) => {
        if (this.phase !== 'play' || app.isMotionPaused(this)) return;
        if (Object.hasOwn(ARROWS, event.key)) {
          event.preventDefault();
          this.keys.add(event.key);
        } else if (event.code === 'Space' || event.key === 'Enter') {
          event.preventDefault();
          if (!event.repeat) this.takePhoto();
        }
      });
      window.addEventListener('keyup', (event) => this.keys.delete(event.key));
      window.addEventListener('blur', () => this.keys.clear());
    }

    aimWithTouch(point) {
      this.manualUntil = this.clock + 0.22;
      this.aim = point;
      this.handAim = null;
      this.lastAimAt = -Infinity;
    }

    setMode(mode) {
      if (!Object.hasOwn(MODES, mode)) return;
      this.mode = mode;
      if (this.phase === 'ready') this.resetRound();
    }

    open(useCamera) {
      this.stop();
      this.cameraWanted = useCamera;
      this.clock = 0;
      this.setPhase('ready');
      this.resetRound();
      this.onStatus('Touch controls ready');
      if (useCamera) void this.enableCamera();
      this.raf = requestAnimationFrame((now) => this.frame(now));
    }

    setPhase(phase) {
      this.phase = phase;
      this.onPhase(phase);
    }

    resetRound() {
      this.config = MODES[this.mode];
      this.elapsed = 0;
      this.stageIndex = 0;
      this.matched = 0;
      this.score = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.hits = 0;
      this.spawnIndex = 0;
      this.spawnIn = 0.48;
      this.nextPhoto = 0;
      this.lastSecond = null;
      this.aim = { x: 0.5, y: 0.52 };
      this.handAim = null;
      this.lastAimAt = -Infinity;
      this.manualUntil = 0;
      this.keys.clear();
      this.trigger.reset();
      this.birds = [];
      this.photo = null;
      this.finishAt = null;
      this.notice = null;
      this.onNotice('');
      this.spawnBird(0.22);
      this.spawnBird(0.75);
      this.report();
    }

    startRound() {
      if (this.phase === 'closed') return;
      if (this.phase === 'finish' && this.cameraWanted && !this.motionCapture) void this.enableCamera();
      this.resetRound();
      this.setPhase('countdown');
      app.beginMotionCountdown(this);
      this.keys.clear();
      this.canvas.focus({ preventScroll: true });
    }

    stop() {
      if (this.raf != null) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.lastFrame = null;
      this.keys.clear();
      this.releaseHandInput();
      app.endMotionCountdown(this);
      this.phase = 'closed';
    }

    async enableCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        this.cameraWanted = false;
        this.onStatus('Camera unavailable. Tap a bird to take a photo.');
        return;
      }
      const request = this.motionCapture = {};
      this.onStatus('Waiting for camera permission…');
      try {
        const granted = await app.captureMotionStream(this, request, {
          video: {
            facingMode: 'user',
            width: { ideal: 320 },
            height: { ideal: 240 },
            frameRate: { ideal: 30 }
          },
          audio: false
        });
        if (!granted || this.motionCapture !== request) return;
        this.video.srcObject = this.stream;
        await this.video.play();
        if (this.motionCapture !== request) return;
        this.onStatus('Getting hand controls ready…');
        this.cpuRecovery = false;
        await this.loadTrackingModel(request);
      } catch (_) {
        this.handleTrackingFailure(request);
      }
    }

    async loadTrackingModel(request, cpuOnly = false) {
      const model = await app.createHandLandmarker(1, cpuOnly);
      if (this.motionCapture !== request) {
        model.close();
        return;
      }
      this.landmarker = model;
      this.hasCamera = true;
      this.lastVideoTime = -1;
      this.lastVideoCallbackAt = performance.now();
      this.nextSample = 0;
      this.triggerStatus = '';
      this.onStatus('Show a hand to move the pointer.');
      this.queueCameraFrame(request);
    }

    queueCameraFrame(request) {
      if (!this.video.requestVideoFrameCallback || !this.landmarker || this.videoFrameId !== null ||
          this.motionCapture !== request) return;
      this.videoFrameId = this.video.requestVideoFrameCallback((now, frame) => {
        if (this.motionCapture !== request) return;
        this.videoFrameId = null;
        if (!this.landmarker || !this.hasCamera) return;
        this.lastVideoCallbackAt = now;
        if (!document.hidden) this.sampleCamera(now, this.phase === 'play' && !app.isMotionPaused(this), frame.mediaTime);
        this.queueCameraFrame(request);
      });
    }

    releaseHandInput() {
      if (this.videoFrameId !== null) this.video.cancelVideoFrameCallback?.(this.videoFrameId);
      this.videoFrameId = null;
      this.trigger.reset();
      this.handAim = null;
      this.landmarker?.close();
      this.landmarker = null;
      app.stopMotionCamera(this);
    }

    handleTrackingFailure(request) {
      if (this.motionCapture !== request) return;
      this.cameraWanted = false;
      this.releaseHandInput();
      this.onStatus('Hand controls unavailable. Tap a bird to take a photo.');
    }

    sampleCamera(now, canTakePhoto, videoTime = this.video.currentTime) {
      if (!this.hasCamera || !this.landmarker || this.video.readyState < 2 ||
          now < this.nextSample || videoTime === this.lastVideoTime) return;
      this.lastVideoTime = videoTime;
      try {
        const started = performance.now();
        const { landmarks, worldLandmarks } = this.landmarker.detectForVideo(this.video, now);
        // Leave time for the arcade animation when software inference runs slowly.
        const cost = performance.now() - started;
        this.nextSample = now + (cost > 20 ? Math.min(65, cost + 12) : 13);
        const aspect = this.video.videoWidth / this.video.videoHeight;
        const acceptAim = this.clock >= this.manualUntil;
        const result = this.trigger.sample(landmarks?.[0], worldLandmarks?.[0], aspect, now, canTakePhoto && acceptAim);
        if (result && acceptAim) {
          this.updateHandAim(result.aim, now);
          if (result.takePhoto) this.takePhoto();
        } else if (now - this.lastAimAt > HAND_GRACE) {
          this.handAim = null;
        }
        const status = !result && !this.handAim ? 'Show a hand to move the pointer.'
          : this.trigger.armed ? 'Pinch to take a photo.'
          : 'Open your fingers for the next photo.';
        if (status !== this.triggerStatus) {
          this.triggerStatus = status;
          this.onStatus(status);
        }
      } catch (_) {
        const request = this.motionCapture;
        this.landmarker.close();
        this.landmarker = null;
        this.handAim = null;
        this.trigger.reset();
        if (request && !this.cpuRecovery) {
          this.cpuRecovery = true;
          this.onStatus('Switching hand tracking mode…');
          void this.loadTrackingModel(request, true).catch(() => this.handleTrackingFailure(request));
        } else {
          this.handleTrackingFailure(request);
        }
      }
    }

    updateHandAim(point, now) {
      const recent = this.handAim && now - this.lastAimAt <= HAND_GRACE;
      const distance = recent ? Math.hypot(point.x - this.aim.x, point.y - this.aim.y) : Infinity;
      const blend = clamp(0.42 + distance * 7, 0.42, 1);
      this.aim.x += (point.x - this.aim.x) * blend;
      this.aim.y += (point.y - this.aim.y) * blend;
      this.handAim = point;
      this.lastAimAt = now;
    }

    get target() {
      return this.stageIndex % BIRD_RALLY_SPECIES.length;
    }

    get goal() {
      return this.config.goals[this.stageIndex % this.config.goals.length];
    }

    spawnBird(onStageX) {
      const index = this.spawnIndex++;
      const direction = index % 2 ? -1 : 1;
      const kind = index % 3 === 1 ? (this.target + 1 + Math.floor(index / 3) % 2) % 3 : this.target;
      const bands = this.canvas.clientHeight < 435 ? [0.42, 0.57, 0.70, 0.49] : [0.35, 0.55, 0.68, 0.45];
      const y = bands[index % bands.length];
      this.birds.push({
        x: onStageX ?? (direction > 0 ? -0.13 : 1.13),
        y, baseY: y, direction, kind,
        speed: this.config.speed * (0.91 + (index % 5) * 0.05),
        phase: index * 1.4,
        photographed: false
      });
    }

    takePhoto() {
      if (this.phase !== 'play' || this.finishAt !== null || this.elapsed < this.nextPhoto || app.isMotionPaused(this)) return;
      this.nextPhoto = this.elapsed + 0.2;
      const radius = this.scene.birdRadius() * this.config.assist;
      let distance = radius * radius;
      let target = null;
      const { width, height } = this.scene;
      for (const bird of this.birds) {
        if (bird.photographed || bird.x < 0.01 || bird.x > 0.99) continue;
        const d = ((bird.x - this.aim.x) * width) ** 2 + ((bird.y - this.aim.y) * height * 1.25) ** 2;
        if (d < distance) {
          distance = d;
          target = bird;
        }
      }
      this.photo = { ...this.aim, at: this.clock, match: target?.kind === this.target };
      AudioEngine.pop();
      this.scorePhoto(target);
    }

    scorePhoto(bird) {
      const correct = bird?.kind === this.target;
      if (!correct) {
        this.streak = 0;
        this.showNotice(bird ? `Look for ${BIRD_RALLY_SPECIES[this.target].name}` : 'Find a bird in the frame');
        this.report();
        return;
      }

      bird.photographed = true;
      this.hits++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.score += 100 + Math.min(4, this.streak - 1) * 25;
      this.matched++;
      if (this.matched === this.goal) {
        if (this.config !== MODES.practice && this.stageIndex + 1 === this.config.goals.length) {
          this.report();
          this.finishAt = this.clock + 0.7;
          return;
        }
        this.stageIndex++;
        this.matched = 0;
        this.spawnIn = 0;
        this.showNotice(`New flock · ${BIRD_RALLY_SPECIES[this.target].name}`);
        AudioEngine.correct();
      } else if (this.streak > 1 && this.streak % 3 === 0) {
        this.showNotice(`${this.streak} in a row!`);
        AudioEngine.correct();
      } else {
        AudioEngine.flip();
      }
      this.report();
    }

    showNotice(text) {
      this.notice = this.elapsed + 1.27;
      this.onNotice(text);
    }

    report() {
      const seconds = this.config.time === Infinity ? null : Math.max(0, Math.ceil(this.config.time - this.elapsed));
      this.lastSecond = seconds;
      this.onScore({
        target: BIRD_RALLY_SPECIES[this.target],
        matched: this.matched, goal: this.goal,
        wave: this.stageIndex + 1, waves: this.config === MODES.practice ? null : this.config.goals.length,
        score: this.score, streak: this.streak, seconds
      });
    }

    finish(completed) {
      this.setPhase('finish');
      this.onNotice('');
      this.keys.clear();
      this.releaseHandInput();
      this.onStatus('Touch controls ready');
      const stars = completed ? 3 : Math.min(2, this.stageIndex);
      this.onFinish({ completed, stars, hits: this.hits, score: this.score, bestStreak: this.bestStreak });
    }

    play(dt) {
      if (this.finishAt === null) {
        this.elapsed += dt;
        this.spawnIn -= dt;
        if (this.spawnIn <= 0) {
          this.spawnBird();
          this.spawnIn += this.config.gap;
        }
      }
      if (this.keys.size) {
        let x = 0;
        let y = 0;
        for (const key of this.keys) {
          x += ARROWS[key][0];
          y += ARROWS[key][1];
        }
        const distance = Math.max(1, Math.hypot(x, y));
        this.aimWithTouch({
          x: clamp(this.aim.x + dt * 0.62 * x / distance, 0.02, 0.98),
          y: clamp(this.aim.y + dt * 0.62 * y / distance, 0.13, 0.86)
        });
      }
      for (const bird of this.birds) {
        bird.x += bird.direction * bird.speed * dt;
        bird.y = bird.baseY + Math.sin(this.clock * 2.9 + bird.phase) * 0.042;
      }
      this.birds = this.birds.filter((bird) => bird.x > -0.19 && bird.x < 1.19);
      if (this.finishAt !== null) {
        if (this.clock >= this.finishAt) this.finish(true);
        return;
      }
      if (this.notice !== null && this.elapsed >= this.notice) {
        this.notice = null;
        this.onNotice('');
      }
      if (this.config.time !== Infinity && Math.ceil(this.config.time - this.elapsed) !== this.lastSecond) this.report();
      if (this.elapsed >= this.config.time) this.finish(false);
    }

    frame(now) {
      if (this.phase === 'closed') return;
      const dt = this.lastFrame == null ? 0 : Math.max(0, Math.min((now - this.lastFrame) / 1000, 0.05));
      this.lastFrame = now;
      const paused = app.isMotionPaused(this, now);
      if (!paused) {
        this.clock += dt;
        if (this.phase === 'countdown') this.setPhase('play');
        if (this.phase === 'play') this.play(dt);
      } else {
        this.keys.clear();
        this.handAim = null;
      }
      if (paused || this.phase !== 'play') this.trigger.reset();
      if (this.handAim && now - this.lastAimAt > HAND_GRACE) {
        this.handAim = null;
        this.trigger.reset();
      }
      if (!document.hidden && (!this.video.requestVideoFrameCallback || now - this.lastVideoCallbackAt > 90)) {
        this.sampleCamera(now, !paused && this.phase === 'play');
      }
      this.scene.render(this);
      this.raf = requestAnimationFrame((time) => this.frame(time));
    }
  }

  app.BirdRallyGame = BirdRallyGame;
})(window.KidApp = window.KidApp || {});
