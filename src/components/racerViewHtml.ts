export const RACER_START_HOLD_SECONDS = 3;

export const RACER_VIEW_HTML = `
  <section id="view-fun-racer" class="view" aria-label="Apex Hand Racer">
    <div id="racer-cabinet" class="arcade-cabinet arcade-fullscreen racer-cabinet" data-phase="ready">
      <div class="snow-stage-wrap">
        <canvas id="racer-canvas" tabindex="-1" width="960" height="540" aria-label="Chase view of your car and the road"></canvas>
      </div>

      <div class="racer-top">
        <button id="btn-racer-back" type="button" class="racer-button" aria-label="Back to games">← Back</button>
        <div class="racer-route">
          <strong id="racer-track-name">Copper Ridge</strong>
          <progress id="racer-progress" max="100" value="0" aria-label="Course progress"></progress>
        </div>
        <button id="btn-racer-settings" type="button" class="racer-button icon-btn arcade-settings-btn" aria-label="Race settings" aria-controls="racer-settings-panel" aria-expanded="false" title="Settings">⚙</button>

        <div id="racer-settings-panel" class="arcade-settings-panel hidden" role="dialog" aria-label="Race settings">
          <div class="arcade-settings-head">
            <span>Race settings</span>
            <div class="arcade-settings-head-actions">
              <button id="btn-help-racer" type="button" class="racer-button">Rules</button>
              <button type="button" class="racer-button arcade-settings-close" data-close-settings="racer-settings-panel" aria-label="Close settings">✕</button>
            </div>
          </div>
          <div class="racer-glass-setting">
            <div>
              <label for="racer-glass-transparency">Liquid glass transparency</label>
              <output id="racer-glass-value" for="racer-glass-transparency">55%</output>
            </div>
            <input id="racer-glass-transparency" type="range" min="0" max="80" step="5" value="55" aria-valuetext="55 percent transparent" data-motion-glass>
          </div>
          <div class="arcade-settings-group">
            <span class="arcade-settings-label">Difficulty · applies to the next race</span>
            <div class="snow-op-bar">
              <button class="magic-pill active" data-racer-speed="slow" aria-pressed="true">Cruise</button>
              <button class="magic-pill" data-racer-speed="medium" aria-pressed="false">Sport</button>
              <button class="magic-pill" data-racer-speed="fast" aria-pressed="false">Super</button>
            </div>
          </div>
          <div class="arcade-settings-group">
            <span class="arcade-settings-label">Car</span>
            <div class="snow-op-bar">
              <button class="magic-pill active" data-racer-car="racer" aria-pressed="true">GT</button>
              <button class="magic-pill" data-racer-car="police" aria-pressed="false">Interceptor</button>
              <button class="magic-pill" data-racer-car="taxi" aria-pressed="false">Taxi</button>
              <button class="magic-pill" data-racer-car="rocket" aria-pressed="false">Velocity</button>
            </div>
          </div>
          <div class="arcade-settings-group">
            <span class="arcade-settings-label">Course</span>
            <div class="snow-op-bar">
              <button class="magic-pill active" data-racer-track="highway" aria-pressed="true">Copper Ridge</button>
              <button class="magic-pill" data-racer-track="beach" aria-pressed="false">Pacific Point</button>
              <button class="magic-pill" data-racer-track="snow" aria-pressed="false">Alpine Pass</button>
              <button class="magic-pill" data-racer-track="neon" aria-pressed="false">Midnight Metro</button>
            </div>
          </div>
          <div class="arcade-settings-actions">
            <button id="btn-racer-sound" type="button" class="racer-button" aria-label="Game sound" aria-pressed="true">Sound on</button>
            <button id="btn-racer-cam" type="button" class="racer-button" aria-pressed="true">Camera preview</button>
            <button id="btn-racer-restart" type="button" class="racer-button">Restart race</button>
          </div>
        </div>
      </div>

      <div class="racer-telemetry">
        <div class="racer-speed"><strong id="racer-mph">0</strong><span>MPH</span></div>
        <dl class="racer-stats">
          <div><dt>TIME</dt><dd id="racer-timer">1:30</dd></div>
          <div><dt>SCORE</dt><dd id="racer-score">0</dd></div>
          <div><dt>STARS</dt><dd id="racer-stars">0</dd></div>
        </dl>
      </div>

      <div id="racer-ready" class="racer-card">
        <h1>Apex<br> Hand Racer</h1>
        <p>Tilt both hands like a wheel to steer. Push both hands toward the camera for a burst of nitro.</p>
        <button id="btn-racer-start" type="button" class="racer-button racer-primary" aria-describedby="racer-start-hint">
          Start race <span aria-hidden="true">→</span>
          <progress id="racer-start-progress" class="racer-start-progress hidden" max="${RACER_START_HOLD_SECONDS}" value="0" aria-hidden="true"></progress>
        </button>
        <p id="racer-start-hint" class="racer-start-hint">With hand steering on, hold the pointer over Start race for ${RACER_START_HOLD_SECONDS} seconds.</p>
      </div>
      <div id="racer-start-cursor" class="racer-start-cursor hidden" aria-hidden="true"></div>

      <aside class="racer-camera" aria-label="Hand steering">
        <div id="racer-preview" class="racer-preview hidden" aria-hidden="true">
          <video id="racer-video" autoplay muted playsinline></video>
          <i class="racer-palm hidden"></i><i class="racer-palm hidden"></i>
        </div>
        <div class="racer-camera-control">
          <button id="btn-racer-hands" type="button" class="racer-button" aria-pressed="false">Enable hand steering</button>
          <p id="racer-status" role="status">Touch and keys ready</p>
          <p id="racer-push-hint" class="racer-push-hint hidden"></p>
        </div>
      </aside>

      <div id="racer-countdown" class="racer-countdown hidden" aria-hidden="true">3</div>
      <div id="racer-notice" class="racer-notice" aria-hidden="true"></div>
      <div id="racer-finish-banner" class="racer-card racer-finish hidden" role="status">
        <h2 id="racer-finish-title">Race complete</h2>
        <p id="racer-finish-text"></p>
        <button id="btn-racer-play-again" type="button" class="racer-button racer-primary">Race again <span aria-hidden="true">→</span></button>
      </div>

      <div class="racer-controls" aria-label="Driving controls">
        <div class="racer-control-group">
          <button id="btn-racer-left" class="racer-button" type="button" aria-label="Steer left">←</button>
          <button id="btn-racer-right" class="racer-button" type="button" aria-label="Steer right">→</button>
        </div>
        <div class="racer-nitro">
          <span>NITRO</span>
          <meter id="racer-nitro" min="0" max="100" value="58" aria-label="Nitro charge"></meter>
        </div>
        <div class="racer-control-group">
          <button id="btn-racer-brake" class="racer-button" type="button" aria-label="Brake">Brake</button>
          <button id="btn-racer-boost" class="racer-button racer-boost" type="button" aria-label="Use nitro">Nitro</button>
        </div>
      </div>
    </div>
  </section>
`;
