/* Webcam input for the virtual steering wheel. */
(function (app) {
  'use strict';

  const bundle = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
  const wasm = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
  const model = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  async function createHandLandmarker(numHands, cpuOnly = false) {
    const { FilesetResolver, HandLandmarker } = await import(bundle);
    const vision = await FilesetResolver.forVisionTasks(wasm);
    const create = (delegate) => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: 'VIDEO',
      numHands
    });
    if (cpuOnly) return create('CPU');
    try {
      return await create('GPU');
    } catch (_) {
      return create('CPU');
    }
  }

  function palmSpan(hand, aspect) {
    const distance = (a, b) => Math.hypot((hand[a].x - hand[b].x) * aspect, hand[a].y - hand[b].y);
    return (distance(0, 9) + distance(5, 17)) / 2;
  }

  class RacerHands {
    constructor(video, onStatus) {
      this.video = video;
      this.onStatus = onStatus;
      this.session = 0;
      this.hands = [];
      this.steer = 0;
      this.active = false;
      this.visible = true;
      this.state = 'off';
      this.resetPush();
    }

    status(state, text) {
      if (this.state === state) return;
      this.state = state;
      this.onStatus(state, text);
    }

    load() {
      if (!this.loading) {
        this.loading = createHandLandmarker(2).catch((error) => {
          this.loading = null;
          throw error;
        });
      }
      return this.loading;
    }

    async start() {
      if (this.active) return;
      this.active = true;
      const session = ++this.session;
      this.status('loading', 'Waiting for camera permission…');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
          audio: false
        });
        if (session !== this.session) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        this.stream = stream;
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (session === this.session) this.fail('Camera disconnected. Touch and keys are ready.');
        });
        this.video.srcObject = stream;
        await this.video.play();
        if (session !== this.session) return;
      } catch (_) {
        if (session === this.session) this.fail('Camera unavailable. Touch and keys are ready.');
        return;
      }

      this.status('model', 'Loading hand tracking…');
      try {
        const landmarker = await this.load();
        if (session !== this.session) return;
        this.landmarker = landmarker;
        this.lastVideoTime = -1;
        this.nextSample = 0;
        this.lastSeen = -Infinity;
        this.status('searching', 'Hold your hands up like a steering wheel.');
      } catch (_) {
        if (session === this.session) this.fail('Hand tracking unavailable. Touch and keys are ready.');
      }
    }

    release() {
      ++this.session;
      this.active = false;
      this.stream?.getTracks().forEach((track) => track.stop());
      this.stream = null;
      this.video.srcObject = null;
      this.landmarker = null;
      this.hands = [];
      this.steer = 0;
      this.mode = 0;
      this.resetPush();
    }

    fail(text) {
      this.release();
      this.status('error', text);
    }

    stop() {
      this.release();
      this.status('off', 'Touch and keys ready');
    }

    sample(now, allowBoost) {
      if (!allowBoost) this.resetPush();
      if (!this.landmarker) return false;
      if (this.video.readyState < 2) {
        this.clearHands();
        return false;
      }
      if (now < this.nextSample || this.video.currentTime === this.lastVideoTime) {
        if (now - this.lastSeen > 190 && this.mode) this.clearHands();
        return false;
      }
      this.nextSample = now + 42;
      this.lastVideoTime = this.video.currentTime;
      try {
        const { landmarks } = this.landmarker.detectForVideo(this.video, now);
        const aspect = this.video.videoWidth / this.video.videoHeight;
        this.hands = landmarks.map((hand) => ({
          x: 1 - hand[9].x, y: hand[9].y, span: palmSpan(hand, aspect)
        })).sort((a, b) => a.x - b.x);
        const [left, right] = this.hands;
        if (!left) {
          this.resetPush();
          if (now - this.lastSeen > 190) this.clearHands();
          return false;
        }
        this.lastSeen = now;
        const twoHands = right && right.x - left.x > 0.12;
        const position = twoHands
          ? Math.atan2((right.y - left.y) * this.video.videoHeight, (right.x - left.x) * this.video.videoWidth)
          : left.x - 0.5;
        const deadZone = twoHands ? 0.075 : 0.045;
        const fullTurn = twoHands ? 0.51 : 0.29;
        this.mode = twoHands ? 2 : 1;
        this.steer = Math.sign(position) * Math.min(1, Math.max(0, (Math.abs(position) - deadZone) / (fullTurn - deadZone)));
        this.status(twoHands ? 'two' : 'one', twoHands ? 'Two hands detected · tilt to steer' : 'One hand detected · slide left or right');
        if (twoHands && allowBoost) return this.detectPush(now, left, right, position);
        this.resetPush();
      } catch (_) {
        this.fail('Tracking interrupted. Touch and keys are ready.');
      }
      return false;
    }

    resetPush() {
      this.pushBaseline = null;
      this.pushStarted = null;
      this.pushHeld = null;
      this.pushHeightChanged = null;
      this.pushState = 'idle';
    }

    detectPush(now, left, right, angle) {
      if (Math.min(left.span, right.span) < 0.035 || !Number.isFinite(left.span + right.span)) {
        this.resetPush();
        return false;
      }
      const centerY = (left.y + right.y) / 2;
      if (!this.pushBaseline) {
        this.pushBaseline = { left: left.span, right: right.span, centerY, since: now };
      }
      const baseline = this.pushBaseline;
      const leftRatio = left.span / baseline.left;
      const rightRatio = right.span / baseline.right;
      const growth = Math.min(leftRatio, rightRatio);
      if (this.pushState === 'return') {
        if (Math.max(leftRatio, rightRatio) < 1.13) this.resetPush();
        return false;
      }

      // A forward push enlarges both palms while keeping the wheel roughly level.
      const atWheelHeight = Math.abs(centerY - baseline.centerY) < 0.10;
      this.pushHeightChanged = atWheelHeight ? null : (this.pushHeightChanged ?? now);
      if (this.pushHeightChanged !== null && now - this.pushHeightChanged > 850) {
        this.resetPush();
        return false;
      }
      const aligned = Math.abs(angle) < 0.25 && atWheelHeight;
      const balanced = Math.abs(leftRatio - rightRatio) < 0.26;
      const movingForward = aligned && balanced && growth > 1.09;
      if (now - baseline.since >= 210 && movingForward) {
        this.pushStarted ??= now;
        if (now - this.pushStarted > 600) {
          this.resetPush();
          return false;
        }
        this.pushState = 'pushing';
        this.pushHeld = growth >= 1.22 ? (this.pushHeld ?? now) : null;
        if (this.pushHeld !== null && now - this.pushHeld >= 72) {
          this.pushState = 'return';
          return true;
        }
        return false;
      }

      this.pushStarted = null;
      this.pushHeld = null;
      this.pushState = now - baseline.since >= 210 ? 'ready' : 'idle';
      if (aligned && balanced) {
        baseline.left += (left.span - baseline.left) * 0.09;
        baseline.right += (right.span - baseline.right) * 0.09;
        baseline.centerY += (centerY - baseline.centerY) * 0.09;
      }
      return false;
    }

    clearHands() {
      this.steer = 0;
      this.mode = 0;
      this.hands = [];
      this.resetPush();
      this.status('searching', 'Show your hands to steer.');
    }
  }

  app.createHandLandmarker = createHandLandmarker;
  app.RacerHands = RacerHands;
})(window.KidApp = window.KidApp || {});
