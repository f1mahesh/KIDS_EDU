/* Shared capture lifecycle and pauses for the motion arcade. */
(function (app) {
  'use strict';

  const glassKey = 'playspark_motion_glass_transparency';
  const glassControls = [];
  let glassLevel = 55;
  try {
    const saved = localStorage.getItem(glassKey) ?? localStorage.getItem('playspark_racer_glass_transparency');
    if (saved !== null && /^\d{1,2}$/.test(saved)) glassLevel = Math.min(80, Math.round(Number(saved) / 5) * 5);
  } catch (_) {
    // The glass slider can still be used for this visit.
  }

  function applyMotionGlass() {
    document.getElementById('legacy-views-host')?.style.setProperty('--motion-glass-alpha', (100 - glassLevel) / 100);
    for (const { slider, output } of glassControls) {
      slider.value = String(glassLevel);
      slider.setAttribute('aria-valuetext', `${glassLevel} percent transparent`);
      output.textContent = `${glassLevel}%`;
    }
  }

  function bindMotionGlass(panel) {
    let slider = panel.querySelector('input[type="range"][data-motion-glass]');
    let output;
    if (slider) {
      output = panel.querySelector(`output[for="${slider.id}"]`);
    } else {
      const section = document.createElement('div');
      section.className = 'motion-glass-setting';
      const heading = document.createElement('div');
      const label = document.createElement('label');
      slider = document.createElement('input');
      slider.id = `${panel.id}-glass`;
      slider.type = 'range';
      slider.min = '0';
      slider.max = '80';
      slider.step = '5';
      label.htmlFor = slider.id;
      label.textContent = 'Liquid glass transparency';
      output = document.createElement('output');
      output.setAttribute('for', slider.id);
      heading.append(label, output);
      section.append(heading, slider);
      panel.querySelector('.arcade-settings-head').after(section);
    }
    glassControls.push({ slider, output });
    slider.addEventListener('input', () => {
      glassLevel = slider.valueAsNumber;
      applyMotionGlass();
      try {
        localStorage.setItem(glassKey, String(glassLevel));
      } catch (_) {
        // Leave the current value in use.
      }
    });
    applyMotionGlass();
  }

  function stopMotionCamera(game) {
    game.motionCapture = null;
    game.stream?.getTracks().forEach((track) => track.stop());
    game.stream = null;
    game.video.srcObject = null;
    game.hasCamera = false;
    if ('hasMic' in game) game.hasMic = false;
  }

  // Both lenses face the player during motion play, so tracking stays mirrored.
  // Require the rear lens when requested to avoid filming the TV instead.
  function openMotionCamera({ audio = false, width = 640, height = 480, frameRate } = {}) {
    const video = {
      facingMode: app.motionCameraFacing === 'environment' ? { exact: 'environment' } : 'user',
      width: { ideal: width },
      height: { ideal: height }
    };
    if (frameRate) video.frameRate = { ideal: frameRate };
    return navigator.mediaDevices.getUserMedia({ video, audio });
  }

  async function captureMotionStream(game, request, options) {
    if (game.motionCapture !== request) return false;
    const stream = await openMotionCamera(options);
    if (game.motionCapture !== request) {
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }
    game.stream = stream;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (game.motionCapture !== request || game.stream !== stream) return;
      stopMotionCamera(game);
      game.onStatus('Camera disconnected. You can keep playing with touch.');
    });
    return true;
  }

  function beginMotionCountdown(game) {
    endMotionCountdown(game);
    const stage = game.canvas.closest('.arcade-fullscreen');
    if (!stage) return;
    const ready = document.createElement('div');
    ready.className = 'motion-ready-stage';
    ready.setAttribute('aria-hidden', 'true');
    const number = document.createElement('strong');
    number.textContent = '3';
    const input = document.createElement('span');
    input.textContent = game.hasCamera ? 'Motion ready' : 'Touch ready';
    ready.append(number, input);
    stage.append(ready);
    game.motionReady = { ready, number, left: 3000, frame: null };
  }

  function endMotionCountdown(game) {
    game.motionReady?.ready.remove();
    game.motionReady = null;
  }

  function isMotionPaused(game, frame) {
    game.motionSettings ??= game.canvas.closest('.arcade-fullscreen')?.querySelector('.arcade-settings-panel');
    const paused = document.hidden || document.body.classList.contains('motion-rules-open') ||
      game.motionSettings?.classList.contains('hidden') === false;
    if (paused && frame !== undefined && 'prevFrame' in game) game.prevFrame = null;
    const countdown = game.motionReady;
    if (countdown && frame !== undefined) {
      if (!paused && countdown.frame !== null) countdown.left -= Math.min(100, frame - countdown.frame);
      countdown.frame = paused ? null : frame;
      if (countdown.left <= 0) endMotionCountdown(game);
      else {
        const seconds = String(Math.ceil(countdown.left / 1000));
        if (countdown.number.textContent !== seconds) countdown.number.textContent = seconds;
      }
    }
    return paused || Boolean(game.motionReady);
  }

  app.motionCameraFacing = 'user';
  app.openMotionCamera = openMotionCamera;
  app.stopMotionCamera = stopMotionCamera;
  app.bindMotionGlass = bindMotionGlass;
  app.captureMotionStream = captureMotionStream;
  app.isMotionPaused = isMotionPaused;
  app.beginMotionCountdown = beginMotionCountdown;
  app.endMotionCountdown = endMotionCountdown;
})(window.KidApp = window.KidApp || {});
