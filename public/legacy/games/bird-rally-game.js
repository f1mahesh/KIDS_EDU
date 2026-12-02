/* Bird Bubble Rally rules, input and round lifecycle. */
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

  class BirdPinch {
    reset() {
      this.state = 'waiting';
      this.closedAt = null;
      this.lastSeen = null;
    }

    sample(hand, aspect, now, allowFire) {
      if (!hand) {
        if (this.lastSeen !== null && now - this.lastSeen > 200) this.reset();
        return null;
      }
      const distance = (a, b) => Math.hypot((hand[a].x - hand[b].x) * aspect, hand[a].y - hand[b].y);
      const palmSize = distance(5, 17);
      if (!Number.isFinite(palmSize) || palmSize < 0.038) {
        this.reset();
        return null;
      }
      if (this.lastSeen !== null && now - this.lastSeen > 200) this.reset();
      this.lastSeen = now;
      const spread = distance(4, 8) / palmSize;
      if (!allowFire) {
        this.state = 'waiting';
        this.closedAt = null;
      }
      if (spread >= 0.57) {
        this.state = allowFire ? 'armed' : 'waiting';
        this.closedAt = null;
      }
      if (this.state === 'armed' && spread < 0.32) {
        this.state = 'pinching';
        this.closedAt = now;
      } else if (this.state === 'pinching' && spread >= 0.38) {
        this.state = 'armed';
      }
      const fire = this.state === 'pinching' && now - this.closedAt >= 30;
      if (fire) this.state = 'held';
      const canAim = this.state !== 'pinching' && this.state !== 'held' && spread >= 0.40;
      return {
        fire,
        aim: canAim ? {
          x: clamp((1 - hand[8].x - 0.12) / 0.76, 0.02, 0.98),
          y: clamp((hand[8].y - 0.08) / 0.84, 0.13, 0.86)
        } : null
      };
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
      this.pinch = new BirdPinch();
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
        if (this.phase === 'play' && event.pointerType === 'mouse') this.aimWithTouch(point(event));
      });
      this.canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary || this.phase !== 'play' || app.isMotionPaused(this)) return;
        this.canvas.focus({ preventScroll: true });
        this.aimWithTouch(point(event));
        this.fire();
      });
      this.canvas.addEventListener('keydown', (event) => {
        if (this.phase !== 'play' || app.isMotionPaused(this)) return;
        if (Object.hasOwn(ARROWS, event.key)) {
          event.preventDefault();
          this.keys.add(event.key);
        } else if (event.code === 'Space' || event.key === 'Enter') {
          event.preventDefault();
          if (!event.repeat) this.fire();
        }
      });
      window.addEventListener('keyup', (event) => this.keys.delete(event.key));
      window.addEventListener('blur', () => this.keys.clear());
    }

    aimWithTouch(point) {
      this.manualUntil = this.clock + 0.75;
      this.aim = point;
      this.handAim = null;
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
      this.nextShot = 0;
      this.lastSecond = null;
      this.aim = { x: 0.5, y: 0.52 };
      this.handAim = null;
      this.manualUntil = 0;
      this.keys.clear();
      this.pinch.reset();
      this.birds = [];
      this.shots = [];
      this.rings = [];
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
      this.pinch.reset();
      this.landmarker?.close();
      this.landmarker = null;
      app.stopMotionCamera(this);
      app.endMotionCountdown(this);
      this.phase = 'closed';
    }

    async enableCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        this.cameraWanted = false;
        this.onStatus('Camera unavailable. Tap a bird to send a bubble.');
        return;
      }
      const request = this.motionCapture = {};
      this.onStatus('Waiting for camera permission…');
      try {
        const granted = await app.captureMotionStream(this, request, {
          video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
          audio: false
        });
        if (!granted || this.motionCapture !== request) return;
        this.video.srcObject = this.stream;
        await this.video.play();
        if (this.motionCapture !== request) return;
        this.onStatus('Getting hand controls ready…');
        const model = await app.createHandLandmarker(1);
        if (this.motionCapture !== request) {
          model.close();
          return;
        }
        this.landmarker = model;
        this.hasCamera = true;
        this.lastVideoTime = -1;
        this.nextSample = 0;
        this.tracked = false;
        this.onStatus('Show one open hand to aim.');
      } catch (_) {
        if (this.motionCapture === request) {
          this.cameraWanted = false;
          app.stopMotionCamera(this);
          this.onStatus('Hand controls unavailable. Tap a bird to send a bubble.');
        }
      }
    }

    sampleCamera(now, allowFire) {
      if (!this.hasCamera || !this.landmarker || this.video.readyState < 2) return;
      if (!allowFire) {
        this.pinch.reset();
        this.handAim = null;
      }
      if (now < this.nextSample || this.video.currentTime === this.lastVideoTime) return;
      this.nextSample = now + 38;
      this.lastVideoTime = this.video.currentTime;
      try {
        const { landmarks } = this.landmarker.detectForVideo(this.video, now);
        const aspect = this.video.videoWidth / this.video.videoHeight;
        const result = this.pinch.sample(landmarks[0], aspect, now, allowFire);
        const tracked = Boolean(result);
        if (tracked !== this.tracked) {
          this.tracked = tracked;
          this.onStatus(tracked ? 'Aim with one finger. Pinch to fire.' : 'Show one open hand to aim.');
        }
        if (result?.aim && allowFire && this.clock >= this.manualUntil) this.handAim = result.aim;
        if (result?.fire && this.clock >= this.manualUntil) this.fire();
        if (!tracked) this.handAim = null;
      } catch (_) {
        this.cameraWanted = false;
        this.landmarker.close();
        this.landmarker = null;
        this.handAim = null;
        app.stopMotionCamera(this);
        this.onStatus('Hand tracking paused. Tap a bird to keep playing.');
      }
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
        tagged: 0, pending: false
      });
    }

    fire() {
      if (this.phase !== 'play' || this.elapsed < this.nextShot || app.isMotionPaused(this)) return;
      this.nextShot = this.elapsed + 0.2;
      const radius = this.scene.birdRadius() * this.config.assist;
      let distance = radius * radius;
      let target = null;
      const { width, height } = this.scene;
      for (const bird of this.birds) {
        if (bird.tagged || bird.pending || bird.x < 0.01 || bird.x > 0.99) continue;
        const d = ((bird.x - this.aim.x) * width) ** 2 + ((bird.y - this.aim.y) * height * 1.25) ** 2;
        if (d < distance) {
          distance = d;
          target = bird;
        }
      }
      if (target) target.pending = true;
      this.shots.push({ ...this.aim, originX: 0.5 + (this.aim.x - 0.5) * 0.38, duration: 0.145, age: 0, target });
      AudioEngine.pop();
    }

    hit(shot) {
      const bird = shot.target;
      const correct = bird?.kind === this.target;
      this.rings.push({ x: shot.x, y: shot.y, good: correct, age: 0, life: correct ? 0.48 : 0.31 });
      if (bird) {
        bird.pending = false;
        bird.tagged = 0.68;
      }
      if (!correct) {
        this.streak = 0;
        this.showNotice(bird ? `Look for ${BIRD_RALLY_SPECIES[this.target].name}` : 'Try another bubble');
        this.report();
        return;
      }

      this.hits++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.score += 100 + Math.min(4, this.streak - 1) * 25;
      this.matched++;
      if (this.matched === this.goal) {
        if (this.config !== MODES.practice && this.stageIndex + 1 === this.config.goals.length) {
          this.report();
          this.finish(true);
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
      this.landmarker?.close();
      this.landmarker = null;
      app.stopMotionCamera(this);
      this.onStatus('Touch controls ready');
      const stars = completed ? 3 : Math.min(2, this.stageIndex);
      this.onFinish({ completed, stars, hits: this.hits, score: this.score, bestStreak: this.bestStreak });
    }

    play(dt) {
      this.elapsed += dt;
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) {
        this.spawnBird();
        this.spawnIn += this.config.gap;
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
      } else if (this.handAim) {
        const blend = 1 - Math.exp(-dt * 24);
        this.aim.x += (this.handAim.x - this.aim.x) * blend;
        this.aim.y += (this.handAim.y - this.aim.y) * blend;
      }
      for (const bird of this.birds) {
        bird.x += bird.direction * bird.speed * dt * (bird.tagged ? 1.4 : 1);
        bird.y = bird.baseY + Math.sin(this.clock * 2.9 + bird.phase) * 0.042;
        if (bird.tagged) bird.tagged += dt;
      }
      this.birds = this.birds.filter((bird) => bird.x > -0.19 && bird.x < 1.19);
      for (const shot of this.shots) {
        shot.age += dt;
        if (shot.target) {
          shot.x = shot.target.x;
          shot.y = shot.target.y;
        }
        if (shot.age >= shot.duration) {
          this.hit(shot);
          if (this.phase !== 'play') break;
        }
      }
      this.shots = this.shots.filter((shot) => shot.age < shot.duration);
      for (const ring of this.rings) ring.age += dt;
      this.rings = this.rings.filter((ring) => ring.age < ring.life);
      if (this.phase !== 'play') return;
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
      if (!document.hidden) this.sampleCamera(now, !paused && this.phase === 'play');
      this.scene.render(this);
      this.raf = requestAnimationFrame((time) => this.frame(time));
    }
  }

  app.BirdRallyGame = BirdRallyGame;
})(window.KidApp = window.KidApp || {});
