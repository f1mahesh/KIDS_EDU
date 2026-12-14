/* Games Hub Controller — Manages AR & Arcade Games (Snow, Squirrel, Rock, Runner, Magic) */

(function (app) {
  'use strict';

  const { AudioEngine, $, launchConfetti, MagicMixerGame, NumberRunnerGame, RockBlasterGame, SnowClapGame, SquirrelBridgeGame, CarRacerGame, Snake3DGame, Snake2DGame, PicturePuzzleGame } = app;
  const { BirdRallyGame } = app;

class GamesHubController {
  constructor({ profileStore, showView, goBack, refreshHeader, stopMathTimer, closeArcadeSettings }) {
    this.profileStore = profileStore;
    this.showView = showView;
    this.goBack = goBack || ((fallback) => showView(fallback));
    this.refreshHeader = refreshHeader;
    this.stopMathTimer = stopMathTimer;
    this.closeArcadeSettings = closeArcadeSettings;

    this.snowGame = null;
    this.squirrelGame = null;
    this.rockGame = null;
    this.runnerGame = null;
    this.racerGame = null;
    this.birdGame = null;
    this.jungleSession = null;
    this.spaceSession = null;
    this.rooftopSession = null;
    this.snakeGame = null;
    this.snake2dGame = null;
    this.magicMixer = new MagicMixerGame({
      profileStore,
      showView,
      refreshHeader,
      stopMathTimer
    });
    this.picturePuzzle = new PicturePuzzleGame({
      profileStore,
      refreshHeader
    });
    this.puzzleReturnView = 'funGames';

    this.snowOp = 'add';
    this.snowSpeed = 'slow';
    this.snowTheme = 'snow-num';

    this.sqOp = 'add';
    this.sqSpeed = 'slow';
    this.sqQuizMode = false;

    this.rockSpeed = 'slow';
    this.rockPack = 'mix';

    this.runnerOp = 'add';
    this.runnerSpeed = 'slow';
    this.runnerWorld = 'jungle';

    this.racerSpeed = 'slow';
    this.racerCar = 'racer';
    this.racerTrack = 'highway';

    this.snakeSpeed = 'slow';
    this.snakeSkin = 'dragon';
    this.snakeWorld = 'cyber';
    this.snakeMode = 'endless';

    this.snake2dSpeed = 'slow';
    this.snake2dSkin = 'steam';
    this.snake2dWorld = 'cyber';
    this.snake2dMode = 'endless';

    this._bindEvents();
  }

  stopAll(exceptView = '') {
    if (exceptView !== 'snow' && this.snowGame) this.snowGame.stop();
    if (exceptView !== 'squirrel' && this.squirrelGame) this.squirrelGame.stop();
    if (exceptView !== 'rock' && this.rockGame) this.rockGame.stop();
    if (exceptView !== 'runner' && this.runnerGame) this.runnerGame.stop();
    if (exceptView !== 'funRacer' && this.racerGame) this.racerGame.stop();
    if (exceptView !== 'funBirds') this.birdGame?.stop();
    if (exceptView !== 'jungleExplorer') {
      this.jungleSession?.abort();
      this.jungleSession = null;
    }
    if (exceptView !== 'funSnake' && this.snakeGame) this.snakeGame.stop();
    if (exceptView !== 'spaceExplorer') {
      this.spaceSession?.abort();
      this.spaceSession = null;
    }
    if (exceptView !== 'rooftopRescue') {
      this.rooftopSession?.abort();
      this.rooftopSession = null;
    }
    if (exceptView !== 'funSnake2d' && this.snake2dGame) this.snake2dGame.stop();
    if (exceptView !== 'puzzle' && this.picturePuzzle) this.picturePuzzle.stop();
  }

  getActiveRunner() {
    if ($('view-runner').classList.contains('active') && this.runnerGame) {
      return this.runnerGame;
    }
    return null;
  }

  getActiveRacer() {
    if ($('view-fun-racer').classList.contains('active') && this.racerGame) {
      return this.racerGame;
    }
    return null;
  }

  getActiveSnake() {
    if ($('view-fun-snake') && $('view-fun-snake').classList.contains('active') && this.snakeGame) {
      return this.snakeGame;
    }
    return null;
  }

  getActiveSnake2d() {
    if ($('view-fun-snake-2d') && $('view-fun-snake-2d').classList.contains('active') && this.snake2dGame) {
      return this.snake2dGame;
    }
    return null;
  }

  getActivePuzzle() {
    if ($('view-puzzle').classList.contains('active') && this.picturePuzzle) {
      return this.picturePuzzle;
    }
    return null;
  }

  _bindEvents() {
    this._bindSnowEvents();
    this._bindSquirrelEvents();
    this._bindRockEvents();
    this._bindRunnerEvents();
    this._bindRacerEvents();
    this._bindBirdEvents();
    this._bindSnakeEvents();
    this._bindSnake2dEvents();
    this._bindPuzzleEvents();
  }

  // --- Snow Clap AR ---
  _initSnowGame() {
    if (this.snowGame) return this.snowGame;
    this.snowGame = new SnowClapGame({
      canvas: $('snow-canvas'),
      onStatus: (msg) => {
        $('snow-status').textContent = msg;
      },
      onScore: (info) => {
        $('snow-score').textContent = info.score;
        $('snow-combo').textContent = `x${info.combo}`;
        $('snow-timer').textContent = info.timeLeft;
        $('snow-stars').textContent = info.stars;
        $('snow-left-readout').textContent = `✋ Left: ${info.heldLeft !== null ? info.heldLeft : '--'}`;
        $('snow-right-readout').textContent = `Right: ${info.heldRight !== null ? info.heldRight : '--'} 🤚`;
        $('btn-snow-clap').disabled = !(info.heldLeft !== null && info.heldRight !== null);

        if (info.collectedMaterial) {
          this.profileStore.awardTreasure(info.collectedMaterial, true);
          this.refreshHeader();
        }
        if (info.lastExpr) {
          this.profileStore.profile.stars += 2;
          this.profileStore.recordAttempt(this.snowOp, true);
          this.refreshHeader();
          launchConfetti(18);
        }
      },
      onFinish: (res) => {
        AudioEngine.fanfare();
        launchConfetti(40);
        const msg = `🏆 Time Up! Score: ${res.score} • +${res.stars} ⭐`;
        $('snow-status').textContent = `${msg} Tap Restart to play again!`;
        $('snow-finish-text').textContent = msg;
        $('snow-finish-banner').classList.remove('hidden');
        if (res.score > this.profileStore.profile.arcadeBest) {
          this.profileStore.profile.arcadeBest = res.score;
          this.profileStore.save();
        }
      }
    });
    return this.snowGame;
  }

  openSnow(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    $('snow-finish-banner').classList.add('hidden');
    const game = this._initSnowGame();
    game.cameraInput = input !== 'touch';
    $('snow-score').textContent = '0';
    $('snow-combo').textContent = 'x1';
    $('snow-timer').textContent = this.snowSpeed === 'slow' ? '90' : '60';
    $('snow-stars').textContent = '0';
    $('snow-left-readout').textContent = '✋ Left: --';
    $('snow-right-readout').textContent = 'Right: -- 🤚';
    $('btn-snow-clap').disabled = true;
    this.showView('snow');
    game.start(this.snowOp, this.snowSpeed, this.snowTheme);
  }

  _bindSnowEvents() {
    document.querySelectorAll('[data-action="open-snow"]').forEach((el) => {
      el.addEventListener('click', () => this.openSnow());
    });
    $('btn-snow-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('math');
    });
    $('btn-snow-clap').addEventListener('click', () => {
      if (this.snowGame) this.snowGame.triggerClap();
    });
    const restart = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      $('snow-finish-banner').classList.add('hidden');
      if (this.snowGame) this.snowGame.start(this.snowOp, this.snowSpeed, this.snowTheme);
    };
    $('btn-snow-restart').addEventListener('click', restart);
    $('btn-snow-play-again').addEventListener('click', restart);

    document.querySelectorAll('[data-snow-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snowOp = btn.dataset.snowOp;
        document.querySelectorAll('[data-snow-op]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snowGame) this.snowGame.setOperation(this.snowOp);
      });
    });
    document.querySelectorAll('[data-snow-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snowSpeed = btn.dataset.snowSpeed;
        document.querySelectorAll('[data-snow-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snowGame) this.snowGame.setSpeed(this.snowSpeed);
      });
    });
    document.querySelectorAll('[data-snow-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snowTheme = btn.dataset.snowTheme;
        document.querySelectorAll('[data-snow-theme]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snowGame) this.snowGame.setTheme(this.snowTheme);
      });
    });
  }

  // --- Squirrel Bridge AR ---
  _initSquirrelGame() {
    if (this.squirrelGame) return this.squirrelGame;
    this.squirrelGame = new SquirrelBridgeGame({
      canvas: $('squirrel-canvas'),
      onStatus: (msg) => {
        $('sq-status').textContent = msg;
      },
      onScore: (info) => {
        $('sq-score').textContent = info.score;
        $('sq-crossed').textContent = info.crossed;
        $('sq-stars').textContent = info.stars;
        if (info.problem) {
          $('sq-expr').textContent = `${info.problem.a} ${info.problem.sym} ${info.problem.b}`;
        }
        if (info.collectedMaterial) {
          this.profileStore.awardTreasure(info.collectedMaterial, true);
          this.refreshHeader();
        }
        if (info.completedRound) {
          this.profileStore.awardTreasure(null, false);
          this.profileStore.profile.stars += 2;
          this.profileStore.recordAttempt(this.sqOp, true);
          this.refreshHeader();
          launchConfetti(24);
        }
      }
    });
    return this.squirrelGame;
  }

  openSquirrel(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    const game = this._initSquirrelGame();
    game.cameraInput = input !== 'touch';
    $('sq-score').textContent = '0';
    $('sq-crossed').textContent = '0';
    $('sq-stars').textContent = '0';
    this.showView('squirrel');
    game.start(this.sqOp, this.sqSpeed);
  }

  _bindSquirrelEvents() {
    document.querySelectorAll('[data-action="open-squirrel"]').forEach((el) => {
      el.addEventListener('click', () => this.openSquirrel());
    });
    $('btn-squirrel-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('math');
    });
    $('btn-sq-connect').addEventListener('click', () => {
      if (this.squirrelGame) this.squirrelGame.connectNow();
    });
    $('btn-sq-next').addEventListener('click', () => {
      AudioEngine.pop();
      if (this.squirrelGame) this.squirrelGame.nextRound();
    });
    $('btn-sq-mode').addEventListener('click', () => {
      this.sqQuizMode = !this.sqQuizMode;
      $('btn-sq-mode').textContent = this.sqQuizMode ? '🌰 Math Quiz Mode' : '🌉 Stretch & Cross';
      AudioEngine.pop();
      if (this.squirrelGame) this.squirrelGame.setQuizMode(this.sqQuizMode);
    });
    $('btn-sq-cam').addEventListener('click', () => {
      if (!this.squirrelGame) return;
      const on = this.squirrelGame.toggleCameraView();
      $('btn-sq-cam').textContent = on ? '📷 Cam' : '🌴 Jungle';
      AudioEngine.pop();
    });
    $('btn-sq-cal').addEventListener('click', () => {
      if (this.squirrelGame) this.squirrelGame.recalibrate();
      AudioEngine.pop();
    });
    document.querySelectorAll('[data-sq-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sqOp = btn.dataset.sqOp;
        document.querySelectorAll('[data-sq-op]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.squirrelGame) this.squirrelGame.setOperation(this.sqOp);
      });
    });
    document.querySelectorAll('[data-sq-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sqSpeed = btn.dataset.sqSpeed;
        document.querySelectorAll('[data-sq-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.squirrelGame) this.squirrelGame.setSpeed(this.sqSpeed);
      });
    });
  }

  // --- Rock Blaster AR ---
  _initRockGame() {
    if (this.rockGame) return this.rockGame;
    this.rockGame = new RockBlasterGame({
      canvas: $('rock-canvas'),
      onStatus: (msg) => {
        $('rock-status').textContent = msg;
      },
      onScore: (info) => {
        $('rock-score').textContent = info.score;
        $('rock-blasted').textContent = info.blasted;
        $('rock-timer').textContent = info.timeLeft;
        if (info.collectedMaterial) {
          this.profileStore.awardTreasure(info.collectedMaterial, true);
          this.refreshHeader();
        }
        const profile = this.profileStore.profile;
        if (info.score > (profile.rockBest || 0)) {
          profile.rockBest = info.score;
          $('rock-best').textContent = info.score;
          this.profileStore.save();
        }
        if (info.lastPoints >= 50) {
          launchConfetti(16);
        }
      },
      onFinish: (res) => {
        AudioEngine.fanfare();
        launchConfetti(40);
        const starsWon = Math.max(1, Math.floor(res.blasted / 3));
        this.profileStore.profile.stars += starsWon;
        this.profileStore.save();
        this.refreshHeader();
        const msg = `🏆 Time Up! ${res.score} pts (${res.blasted} blasted) • +${starsWon} ⭐`;
        $('rock-status').textContent = msg;
        $('rock-finish-text').textContent = msg;
        $('rock-finish-banner').classList.remove('hidden');
      }
    });
    return this.rockGame;
  }

  openRock(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    $('rock-finish-banner').classList.add('hidden');
    const game = this._initRockGame();
    game.cameraInput = input !== 'touch';
    $('rock-score').textContent = '0';
    $('rock-blasted').textContent = '0';
    $('rock-timer').textContent = this.rockSpeed === 'slow' ? '90' : '60';
    $('rock-best').textContent = this.profileStore.profile.rockBest || 0;
    this.showView('rock');
    game.start(this.rockSpeed, this.rockPack);
  }

  _bindRockEvents() {
    document.querySelectorAll('[data-action="open-rock"]').forEach((el) => {
      el.addEventListener('click', () => this.openRock());
    });
    $('btn-rock-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('math');
    });
    const restart = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      $('rock-finish-banner').classList.add('hidden');
      if (this.rockGame) this.rockGame.start(this.rockSpeed, this.rockPack);
    };
    $('btn-rock-restart').addEventListener('click', restart);
    $('btn-rock-play-again').addEventListener('click', restart);
    $('btn-rock-cam').addEventListener('click', () => {
      if (!this.rockGame) return;
      const on = this.rockGame.toggleCameraView();
      $('btn-rock-cam').textContent = on ? '📷 Cam + Galaxy' : '🌌 Full Galaxy';
      AudioEngine.pop();
    });
    document.querySelectorAll('[data-rock-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.rockSpeed = btn.dataset.rockSpeed;
        document.querySelectorAll('[data-rock-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.rockGame) this.rockGame.setSpeed(this.rockSpeed);
      });
    });
    document.querySelectorAll('[data-rock-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.rockPack = btn.dataset.rockPack;
        document.querySelectorAll('[data-rock-pack]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.rockGame) this.rockGame.setPack(this.rockPack);
      });
    });
  }

  // --- Number Runner AR ---
  _initRunnerGame() {
    if (this.runnerGame) return this.runnerGame;
    this.runnerGame = new NumberRunnerGame({
      canvas: $('runner-canvas'),
      getAvatar: () => this.profileStore.profile.avatar || '🦁',
      onStatus: (msg) => {
        $('runner-status').textContent = msg;
      },
      onScore: (info) => {
        $('runner-score').textContent = info.score;
        $('runner-streak').textContent = info.streak;
        $('runner-timer').textContent = info.timeLeft;
        $('runner-stars').textContent = info.stars;
        if (info.collectedMaterial) {
          this.profileStore.awardTreasure(info.collectedMaterial, true);
          this.refreshHeader();
        }
        if (info.solvedOp) {
          const profile = this.profileStore.profile;
          if (info.correct) {
            profile.stars += 1;
            if (info.streak > profile.bestStreak) {
              profile.bestStreak = info.streak;
            }
            launchConfetti(14);
          }
          this.profileStore.recordAttempt(info.solvedOp, Boolean(info.correct));
          this.refreshHeader();
        }
      },
      onFinish: (res) => {
        AudioEngine.fanfare();
        launchConfetti(40);
        const msg = `🏆 Time Up! ${res.score} pts • +${res.stars} ⭐`;
        $('runner-status').textContent = `${msg} Tap Restart to run again!`;
        $('runner-finish-text').textContent = msg;
        $('runner-finish-banner').classList.remove('hidden');
      }
    });
    return this.runnerGame;
  }

  openRunner(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    $('runner-finish-banner').classList.add('hidden');
    const game = this._initRunnerGame();
    game.cameraInput = input !== 'touch';
    $('runner-score').textContent = '0';
    $('runner-streak').textContent = '0';
    $('runner-timer').textContent = this.runnerSpeed === 'slow' ? '90' : '60';
    $('runner-stars').textContent = '0';
    this.showView('runner');
    game.start(this.runnerOp, this.runnerSpeed, this.runnerWorld);
  }

  _bindRunnerEvents() {
    document.querySelectorAll('[data-action="open-runner"]').forEach((el) => {
      el.addEventListener('click', () => this.openRunner());
    });
    $('btn-runner-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('math');
    });
    const restart = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      $('runner-finish-banner').classList.add('hidden');
      if (this.runnerGame) this.runnerGame.start(this.runnerOp, this.runnerSpeed, this.runnerWorld);
    };
    $('btn-runner-restart').addEventListener('click', restart);
    $('btn-runner-play-again').addEventListener('click', restart);
    $('btn-runner-cam').addEventListener('click', () => {
      if (!this.runnerGame) return;
      const on = this.runnerGame.toggleCameraView();
      $('btn-runner-cam').textContent = on ? '📷 Cam + World' : '🏃 Full World';
      AudioEngine.pop();
    });
    $('btn-runner-cal').addEventListener('click', () => {
      if (this.runnerGame) this.runnerGame.recalibrate();
      AudioEngine.pop();
    });
    $('btn-runner-left').addEventListener('click', () => {
      if (this.runnerGame) this.runnerGame.moveLane(-1);
    });
    $('btn-runner-right').addEventListener('click', () => {
      if (this.runnerGame) this.runnerGame.moveLane(1);
    });
    $('btn-runner-jump').addEventListener('click', () => {
      if (this.runnerGame) this.runnerGame.jump();
    });
    $('btn-runner-duck').addEventListener('click', () => {
      if (this.runnerGame) this.runnerGame.duck();
    });

    document.querySelectorAll('[data-runner-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.runnerOp = btn.dataset.runnerOp;
        document.querySelectorAll('[data-runner-op]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.runnerGame) this.runnerGame.setOperation(this.runnerOp);
      });
    });
    document.querySelectorAll('[data-runner-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.runnerSpeed = btn.dataset.runnerSpeed;
        document.querySelectorAll('[data-runner-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.runnerGame) this.runnerGame.setSpeed(this.runnerSpeed);
      });
    });
    document.querySelectorAll('[data-runner-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.runnerWorld = btn.dataset.runnerWorld;
        document.querySelectorAll('[data-runner-world]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.runnerGame) this.runnerGame.setWorld(this.runnerWorld);
      });
    });
  }

  // --- Apex Hand Racer ---
  _initRacerGame() {
    if (this.racerGame) return this.racerGame;
    const cabinet = $('racer-cabinet');
    const canvas = $('racer-canvas');
    const preview = $('racer-preview');
    const palms = preview.querySelectorAll('.racer-palm');
    const handButton = $('btn-racer-hands');
    const countdown = $('racer-countdown');
    const pushHint = $('racer-push-hint');
    const nitroButton = $('btn-racer-boost');
    const timeLabel = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const game = new CarRacerGame({
      canvas,
      video: $('racer-video'),
      startGesture: {
        stage: cabinet,
        button: $('btn-racer-start'),
        cursor: $('racer-start-cursor'),
        progress: $('racer-start-progress')
      },
      onStatus: (state, message) => {
        const active = state !== 'off' && state !== 'error';
        handButton.setAttribute('aria-pressed', String(active));
        handButton.textContent = active ? 'Turn off hand steering' : 'Enable hand steering';
        $('racer-status').textContent = message;
      },
      onPhase: (phase) => {
        cabinet.dataset.phase = phase;
        $('racer-ready').classList.toggle('hidden', phase !== 'ready');
        countdown.classList.toggle('hidden', phase !== 'countdown');
        $('racer-finish-banner').classList.toggle('hidden', phase !== 'finish');
        if (phase === 'countdown') canvas.focus({ preventScroll: true });
      },
      onScore: (info) => {
        $('racer-score').textContent = info.score;
        $('racer-mph').textContent = info.mph;
        $('racer-timer').textContent = timeLabel(info.timeLeft);
        $('racer-stars').textContent = info.stars;
        $('racer-progress').value = info.progress;
        $('racer-nitro').value = info.nitro;
        cabinet.classList.toggle('racer-boosting', info.boosting);
        nitroButton.disabled = !info.boostReady;
        const pushState = game.hands.pushState;
        const hint = pushState === 'return' ? 'Pull hands back to reset'
          : info.boostReady && pushState === 'pushing' ? 'Keep pushing forward'
          : info.boostReady && pushState === 'ready' ? 'Push both hands to boost'
          : '';
        if (pushHint.textContent !== hint) pushHint.textContent = hint;
        pushHint.classList.toggle('hidden', !hint);
        countdown.textContent = info.count;
        $('racer-notice').textContent = info.notice;
        preview.classList.toggle('hidden', !game.hands.visible || !game.hands.stream || game.hands.video.readyState < 2);
        palms.forEach((dot, index) => {
          const palm = game.hands.hands[index];
          dot.classList.toggle('hidden', !palm);
          if (palm) {
            dot.style.left = `${palm.x * 100}%`;
            dot.style.top = `${palm.y * 100}%`;
          }
        });
        if (info.collectedMaterial) {
          this.profileStore.awardTreasure(info.collectedMaterial, true);
          this.refreshHeader();
        }
        if (info.collectedStar) {
          this.profileStore.profile.stars += 1;
          this.profileStore.save();
          this.refreshHeader();
        }
      },
      onFinish: (res) => {
        if (res.completed) {
          AudioEngine.fanfare();
          launchConfetti(40);
        }
        $('racer-finish-title').textContent = res.completed ? 'Finish line' : 'Time’s up';
        $('racer-finish-text').textContent = `${res.score} points · ${res.stars} stars · ${res.elapsed.toFixed(1)}s`;
        $('btn-racer-play-again').focus({ preventScroll: true });
      }
    });
    this.racerGame = game;
    return game;
  }

  openRacer(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    const game = this._initRacerGame();
    this.showView('funRacer');
    game.stage(this.racerSpeed, this.racerCar, this.racerTrack);
    $('racer-track-name').textContent = game.setTrack(this.racerTrack);
    if (input === 'camera' && !game.hands.active) game.toggleCamera();
    this.syncRacerSound();
  }

  syncRacerSound() {
    const soundButton = $('btn-racer-sound');
    const enabled = !AudioEngine.isMuted();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.textContent = enabled ? 'Sound on' : 'Sound off';
  }

  _bindRacerEvents() {
    document.querySelectorAll('[data-action="open-fun-racer"]').forEach((el) => {
      el.addEventListener('click', () => this.openRacer());
    });
    $('btn-racer-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('funGames');
    });
    const start = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.racerGame?.start();
    };
    $('btn-racer-start').addEventListener('click', start);
    $('btn-racer-restart').addEventListener('click', start);
    $('btn-racer-play-again').addEventListener('click', start);
    $('btn-racer-hands').addEventListener('click', () => this.racerGame?.toggleCamera());
    $('btn-racer-sound').addEventListener('click', () => {
      AudioEngine.toggleMute();
      if (AudioEngine.isMuted()) {
        AudioEngine.stopSpeech();
      } else if (['countdown', 'race'].includes(this.racerGame?.phase)) {
        this.racerGame.startEngine();
      }
      this.syncRacerSound();
    });
    $('btn-racer-cam').addEventListener('click', (event) => {
      if (!this.racerGame) return;
      const visible = this.racerGame.toggleCameraView();
      event.currentTarget.setAttribute('aria-pressed', String(visible));
      AudioEngine.pop();
    });
    $('btn-racer-boost').addEventListener('click', () => this.racerGame?.triggerBoost());

    for (const action of ['left', 'right', 'brake']) {
      const button = $(`btn-racer-${action}`);
      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        button.setPointerCapture(event.pointerId);
        this.racerGame?.setControl(action, true);
      });
      button.addEventListener('lostpointercapture', () => this.racerGame?.setControl(action, false));
      for (const type of ['keydown', 'keyup']) {
        button.addEventListener(type, (event) => {
          if (event.key !== ' ' && event.key !== 'Enter') return;
          event.preventDefault();
          event.stopPropagation();
          this.racerGame?.setControl(action, type === 'keydown');
        });
      }
      button.addEventListener('blur', () => this.racerGame?.setControl(action, false));
    }

    const bindChoice = (name, choose) => {
      const buttons = document.querySelectorAll(`[data-racer-${name}]`);
      buttons.forEach((button) => button.addEventListener('click', () => {
        for (const choice of buttons) {
          choice.classList.toggle('active', choice === button);
          choice.setAttribute('aria-pressed', String(choice === button));
        }
        AudioEngine.pop();
        choose(button.dataset[`racer${name[0].toUpperCase()}${name.slice(1)}`]);
      }));
    };
    bindChoice('speed', (speed) => {
      this.racerSpeed = speed;
      this.racerGame?.setSpeed(speed);
    });
    bindChoice('car', (car) => {
      this.racerCar = car;
      this.racerGame?.setCar(car);
    });
    bindChoice('track', (track) => {
      this.racerTrack = track;
      if (this.racerGame) $('racer-track-name').textContent = this.racerGame.setTrack(track);
    });
  }

  openJungleExplorer(input) {
    this.showView('jungleExplorer');
    this.jungleSession?.abort();
    const session = new AbortController();
    this.jungleSession = session;
    const mount = $('jungle-explorer-mount');
    mount.textContent = 'Loading the rainforest…';
    app.loadJungleExplorer(mount, input === 'camera', this.profileStore, session.signal).catch((error) => {
      if (!session.signal.aborted) {
        console.error(error);
        mount.textContent = 'The rainforest could not open. Go home and try again.';
      }
    });
  }

  openRooftopRescue(input) {
    this.showView('rooftopRescue');
    this.rooftopSession?.abort();
    const session = new AbortController();
    this.rooftopSession = session;
    const mount = $('rooftop-rescue-mount');
    mount.innerHTML = '<div class="rr-loading"><button type="button" data-rooftop-exit>← Back</button> <span role="status">Opening Rooftop Rescue…</span></div>';
    mount.addEventListener('click', (event) => {
      if (event.target.closest('[data-rooftop-exit]')) this.goBack('home');
    }, { signal: session.signal });
    app.loadRooftopRescue(mount, input === 'camera', session.signal).catch((error) => {
      if (session.signal.aborted) return;
      console.error(error);
      mount.querySelector('.rr-loading [role="status"]').textContent = 'The 3D game could not open. Go back and try again.';
    });
  }

  openSpaceExplorer(input) {
    this.showView('spaceExplorer');
    this.spaceSession?.abort();
    const session = new AbortController();
    this.spaceSession = session;
    const mount = $('space-explorer-mount');
    mount.innerHTML = '<div class="sx-loading"><button type="button" class="back-btn" data-action="go-home">← Home</button> <span role="status">Preparing your spacecraft…</span></div>';
    mount.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="go-home"]')) this.showView('home');
    }, { signal: session.signal });
    app.loadSpaceExplorer(mount, input === 'camera', session.signal).catch((error) => {
      if (session.signal.aborted) return;
      console.error(error);
      mount.querySelector('[role="status"]').textContent = 'Space Explorer could not open. Go home and try again.';
    });
  }

  openBirds(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    this.showView('funBirds');
    this._initBirdGame().open(input === 'camera');
  }

  _initBirdGame() {
    if (this.birdGame) return this.birdGame;
    const stage = $('birds-cabinet');
    const video = $('birds-video');
    const progress = $('birds-progress');
    this.birdGame = new BirdRallyGame({
      canvas: $('birds-canvas'),
      video,
      onPhase: (phase) => {
        stage.dataset.phase = phase;
        $('birds-ready').classList.toggle('hidden', phase !== 'ready');
        $('birds-finish').classList.toggle('hidden', phase !== 'finish');
        if (phase === 'finish') $('btn-birds-replay').focus({ preventScroll: true });
      },
      onStatus: (message) => {
        $('birds-status').textContent = message;
        video.classList.toggle('hidden', !video.srcObject);
      },
      onScore: (info) => {
        stage.style.setProperty('--bird-mark', info.target.body);
        $('birds-target-icon').textContent = info.target.glyph;
        $('birds-target-name').textContent = info.target.name;
        $('birds-wave').textContent = info.waves ? `Flock ${info.wave} of ${info.waves}` : `Flock ${info.wave}`;
        $('birds-progress-text').textContent = `${info.matched} of ${info.goal}`;
        progress.max = info.goal;
        progress.value = info.matched;
        $('birds-score').textContent = info.score;
        $('birds-streak').textContent = info.streak;
        $('birds-time').textContent = info.seconds === null
          ? '∞'
          : `${Math.floor(info.seconds / 60)}:${String(info.seconds % 60).padStart(2, '0')}`;
      },
      onNotice: (notice) => {
        $('birds-notice').textContent = notice;
      },
      onFinish: ({ completed, stars, hits, score, bestStreak }) => {
        $('birds-result-title').textContent = completed ? 'All flocks photographed!' : 'Time’s up';
        const reward = stars ? ` · ${stars} ${stars === 1 ? 'star' : 'stars'} earned` : '';
        $('birds-result').textContent = `${hits} photos · ${score} points · Best streak ${bestStreak}${reward}`;
        if (stars) {
          this.profileStore.profile.stars += stars;
          this.profileStore.save();
          this.refreshHeader();
        }
        if (completed) {
          AudioEngine.fanfare();
          if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) launchConfetti(34);
        }
      }
    });
    return this.birdGame;
  }

  _bindBirdEvents() {
    document.querySelectorAll('[data-action="open-fun-birds"]').forEach((el) => {
      el.addEventListener('click', () => this.openBirds());
    });
    $('btn-birds-back').addEventListener('click', () => this.goBack('funGames'));
    for (const id of ['btn-birds-start', 'btn-birds-replay', 'btn-birds-restart']) {
      $(id).addEventListener('click', () => {
        this.closeArcadeSettings();
        this.birdGame?.startRound();
      });
    }
    const modes = document.querySelectorAll('[data-birds-mode]');
    for (const button of modes) {
      button.addEventListener('click', () => {
        this.birdGame?.setMode(button.dataset.birdsMode);
        for (const choice of modes) {
          choice.classList.toggle('active', choice === button);
          choice.setAttribute('aria-pressed', String(choice === button));
        }
        AudioEngine.pop();
      });
    }
  }

  _handleSnakeScore(prefix, info) {
    $(`${prefix}-score`).textContent = info.score;
    $(`${prefix}-length`).textContent = info.length;
    $(`${prefix}-combo`).textContent = `x${info.combo}`;
    $(`${prefix}-stars`).textContent = info.stars;
    if (info.playMode === 'timed') {
      $(`${prefix}-mode-icon`).textContent = '⏱️';
      $(`${prefix}-mode-stat`).textContent = `${info.timeLeft}s`;
    } else {
      const best = Math.max(info.score, this.profileStore.profile.snakeBest || 0);
      $(`${prefix}-mode-icon`).textContent = '🏆';
      $(`${prefix}-mode-stat`).textContent = best;
    }
    if (info.score > (this.profileStore.profile.snakeBest || 0)) {
      this.profileStore.profile.snakeBest = info.score;
      this.profileStore.save();
    }
    if (info.collectedMaterial) {
      this.profileStore.awardTreasure(info.collectedMaterial, true);
      this.refreshHeader();
    }
    if (info.collectedStar) {
      this.profileStore.profile.stars += info.collectedStar;
      this.profileStore.save();
      this.refreshHeader();
    }
  }

  _handleSnakeFinish(prefix, res) {
    AudioEngine.fanfare();
    launchConfetti(40);
    if (res.score > (this.profileStore.profile.snakeBest || 0)) {
      this.profileStore.profile.snakeBest = res.score;
      this.profileStore.save();
    }
    const msg = `${res.reason || '🐍 Run Complete!'} ${res.score} pts • Len ${res.length} • +${res.stars} ⭐`;
    $(`${prefix}-status`).textContent = msg;
    $(`${prefix}-finish-text`).textContent = msg;
    $(`${prefix}-finish-banner`).classList.remove('hidden');
  }

  // --- Neon Snake 3D AR (Fun Games) ---
  _initSnakeGame() {
    if (this.snakeGame) return this.snakeGame;
    this.snakeGame = new Snake3DGame({
      canvas: $('snake-canvas'),
      onStatus: (msg) => {
        $('snake-status').textContent = msg;
      },
      onScore: (info) => this._handleSnakeScore('snake', info),
      onFinish: (res) => this._handleSnakeFinish('snake', res)
    });
    return this.snakeGame;
  }

  openSnake(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    $('snake-finish-banner').classList.add('hidden');
    const game = this._initSnakeGame();
    game.cameraInput = input !== 'touch';
    $('snake-score').textContent = '0';
    $('snake-length').textContent = '7';
    $('snake-combo').textContent = 'x1';
    $('snake-stars').textContent = '0';
    if (this.snakeMode === 'timed') {
      $('snake-mode-icon').textContent = '⏱️';
      $('snake-mode-stat').textContent = '90s';
    } else {
      $('snake-mode-icon').textContent = '🏆';
      $('snake-mode-stat').textContent = this.profileStore.profile.snakeBest || 0;
    }
    this.showView('funSnake');
    game.start(this.snakeSpeed, this.snakeSkin, this.snakeWorld, this.snakeMode);
  }

  _bindSnakeEvents() {
    document.querySelectorAll('[data-action="open-fun-snake"]').forEach((el) => {
      el.addEventListener('click', () => this.openSnake());
    });
    $('btn-snake-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('funGames');
    });
    const restart = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      $('snake-finish-banner').classList.add('hidden');
      if (this.snakeGame) {
        this.snakeGame.start(this.snakeSpeed, this.snakeSkin, this.snakeWorld, this.snakeMode);
      }
    };
    $('btn-snake-restart').addEventListener('click', restart);
    $('btn-snake-play-again').addEventListener('click', restart);
    $('btn-snake-cam').addEventListener('click', () => {
      if (!this.snakeGame) return;
      const mode = this.snakeGame.toggleCameraView();
      $('btn-snake-cam').textContent = mode === 'chase' ? '🎥 Chase 3D' : '🛸 Sky 3D';
      AudioEngine.pop();
    });
    $('btn-snake-ar').addEventListener('click', () => {
      if (!this.snakeGame) return;
      const on = this.snakeGame.toggleARBackdrop();
      $('btn-snake-ar').textContent = on ? '📷 AR Cam On' : '🌌 Full 3D';
      AudioEngine.pop();
    });
    $('btn-snake-boost').addEventListener('click', () => {
      if (this.snakeGame) this.snakeGame.triggerBoost();
    });

    const bindTurnHold = (btn, dir) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.snakeGame) this.snakeGame.setManualTurn(dir);
      });
      const stopTurn = () => {
        if (this.snakeGame) this.snakeGame.setManualTurn(0);
      };
      btn.addEventListener('pointerup', stopTurn);
      btn.addEventListener('pointercancel', stopTurn);
      btn.addEventListener('pointerleave', stopTurn);
    };
    bindTurnHold($('btn-snake-left'), -1);
    bindTurnHold($('btn-snake-right'), 1);

    document.querySelectorAll('[data-snake-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snakeSpeed = btn.dataset.snakeSpeed;
        document.querySelectorAll('[data-snake-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snakeGame) this.snakeGame.setSpeed(this.snakeSpeed);
      });
    });
    document.querySelectorAll('[data-snake-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snakeMode = btn.dataset.snakeMode;
        document.querySelectorAll('[data-snake-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        $('snake-finish-banner').classList.add('hidden');
        if (this.snakeGame) this.snakeGame.setPlayMode(this.snakeMode);
      });
    });
    document.querySelectorAll('[data-snake-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snakeSkin = btn.dataset.snakeSkin;
        document.querySelectorAll('[data-snake-skin]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snakeGame) this.snakeGame.setSkin(this.snakeSkin);
      });
    });
    document.querySelectorAll('[data-snake-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snakeWorld = btn.dataset.snakeWorld;
        document.querySelectorAll('[data-snake-world]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snakeGame) this.snakeGame.setWorld(this.snakeWorld);
      });
    });
  }

  // --- Snake & Train 2D (Fun Games) ---
  _initSnake2dGame() {
    if (this.snake2dGame) return this.snake2dGame;
    this.snake2dGame = new Snake2DGame({
      canvas: $('snake2d-canvas'),
      onStatus: (msg) => {
        $('snake2d-status').textContent = msg;
      },
      onScore: (info) => this._handleSnakeScore('snake2d', info),
      onFinish: (res) => this._handleSnakeFinish('snake2d', res)
    });
    return this.snake2dGame;
  }

  openSnake2d(input) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    $('snake2d-finish-banner').classList.add('hidden');
    const game = this._initSnake2dGame();
    game.cameraInput = input !== 'touch';
    if (input) game.showCamera = input === 'camera';
    $('snake2d-score').textContent = '0';
    $('snake2d-length').textContent = '7';
    $('snake2d-combo').textContent = 'x1';
    $('snake2d-stars').textContent = '0';
    if (this.snake2dMode === 'timed') {
      $('snake2d-mode-icon').textContent = '⏱️';
      $('snake2d-mode-stat').textContent = '90s';
    } else {
      $('snake2d-mode-icon').textContent = '🏆';
      $('snake2d-mode-stat').textContent = this.profileStore.profile.snakeBest || 0;
    }
    $('btn-snake2d-ar').textContent = game.showCamera ? '📷 AR Cam On' : '📷 AR Cam Off';
    this.showView('funSnake2d');
    game.start(this.snake2dSpeed, this.snake2dSkin, this.snake2dWorld, this.snake2dMode);
  }

  _bindSnake2dEvents() {
    document.querySelectorAll('[data-action="open-fun-snake-2d"]').forEach((el) => {
      el.addEventListener('click', () => this.openSnake2d());
    });
    $('btn-snake2d-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack('funGames');
    });
    const restart = () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      $('snake2d-finish-banner').classList.add('hidden');
      if (this.snake2dGame) {
        this.snake2dGame.start(this.snake2dSpeed, this.snake2dSkin, this.snake2dWorld, this.snake2dMode);
      }
    };
    $('btn-snake2d-restart').addEventListener('click', restart);
    $('btn-snake2d-play-again').addEventListener('click', restart);
    $('btn-snake2d-ar').addEventListener('click', async () => {
      if (!this.snake2dGame) return;
      const on = await this.snake2dGame.toggleARBackdrop();
      $('btn-snake2d-ar').textContent = on ? '📷 AR Cam On' : '📷 AR Cam Off';
      AudioEngine.pop();
    });
    $('btn-snake2d-boost').addEventListener('click', () => {
      if (this.snake2dGame) this.snake2dGame.triggerBoost();
    });

    const bindPadDir = (btn, ax, ay) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.snake2dGame) this.snake2dGame.setPadAxis(ax, ay);
      });
      const stopPad = () => {
        if (this.snake2dGame) this.snake2dGame.setPadAxis(0, 0);
      };
      btn.addEventListener('pointerup', stopPad);
      btn.addEventListener('pointercancel', stopPad);
      btn.addEventListener('pointerleave', stopPad);
    };
    bindPadDir($('btn-snake2d-left'), -1, 0);
    bindPadDir($('btn-snake2d-right'), 1, 0);
    bindPadDir($('btn-snake2d-up'), 0, -1);
    bindPadDir($('btn-snake2d-down'), 0, 1);

    document.querySelectorAll('[data-snake2d-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snake2dSpeed = btn.dataset.snake2dSpeed;
        document.querySelectorAll('[data-snake2d-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snake2dGame) this.snake2dGame.setSpeed(this.snake2dSpeed);
      });
    });
    document.querySelectorAll('[data-snake2d-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snake2dMode = btn.dataset.snake2dMode;
        document.querySelectorAll('[data-snake2d-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        $('snake2d-finish-banner').classList.add('hidden');
        if (this.snake2dGame) this.snake2dGame.setPlayMode(this.snake2dMode);
      });
    });
    document.querySelectorAll('[data-snake2d-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snake2dSkin = btn.dataset.snake2dSkin;
        document.querySelectorAll('[data-snake2d-skin]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snake2dGame) this.snake2dGame.setSkin(this.snake2dSkin);
      });
    });
    document.querySelectorAll('[data-snake2d-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.snake2dWorld = btn.dataset.snake2dWorld;
        document.querySelectorAll('[data-snake2d-world]').forEach((b) => b.classList.toggle('active', b === btn));
        AudioEngine.pop();
        if (this.snake2dGame) this.snake2dGame.setWorld(this.snake2dWorld);
      });
    });
  }

  // --- Picture Puzzle ---
  openPuzzle(fromView = 'funGames', quick = false) {
    AudioEngine.pop();
    this.stopMathTimer();
    this.closeArcadeSettings();
    this.puzzleReturnView = fromView || 'funGames';
    this.showView('puzzle');
    this.picturePuzzle.open();
    if (quick) {
      this.picturePuzzle.setDifficulty('easy');
      this.picturePuzzle.setMode('jigsaw');
      this.picturePuzzle.startPuzzlePlay();
    }
  }

  _bindPuzzleEvents() {
    document.querySelectorAll('[data-action="open-puzzle"]').forEach((el) => {
      el.addEventListener('click', () => this.openPuzzle(el.dataset.puzzleFrom || 'funGames'));
    });
    $('btn-puzzle-back').addEventListener('click', () => {
      AudioEngine.pop();
      this.closeArcadeSettings();
      this.goBack(this.puzzleReturnView || 'funGames');
    });
  }
}

  app.GamesHubController = GamesHubController;
})(window.KidApp = window.KidApp || {});
