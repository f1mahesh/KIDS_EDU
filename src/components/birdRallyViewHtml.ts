export const BIRD_RALLY_CARD_HTML = `
  <button class="mode-card mode-bird-rally" data-action="open-fun-birds" data-activity-id="fun-birds">
    <div class="mode-icon">🐦</div>
    <div class="mode-info"><h2>Bird Photo Safari</h2><p>Take pictures of birds with the matching symbol</p></div>
    <span class="mode-arrow" aria-hidden="true">▶</span>
  </button>
`;

export const BIRD_RALLY_VIEW_HTML = `
  <section id="view-fun-birds" class="view" aria-label="Bird Photo Safari">
    <div id="birds-cabinet" class="arcade-cabinet arcade-fullscreen birds-cabinet" data-phase="ready">
      <div class="snow-stage-wrap birds-stage">
        <canvas id="birds-canvas" width="960" height="540" tabindex="0" aria-label="Bird Photo Safari. Use arrow keys to aim and Space to take a photo."></canvas>
      </div>

      <div class="arcade-top-overlay birds-top">
        <div class="arcade-marquee">
          <button id="btn-birds-back" class="back-btn glass-back" type="button" aria-label="Back to Playroom">← Home</button>
          <div class="arcade-hud birds-stats">
            <div class="hud-chip"><span>TIME</span> <strong id="birds-time">1:15</strong></div>
            <div class="hud-chip"><span>SCORE</span> <strong id="birds-score">0</strong></div>
            <div class="hud-chip"><span>STREAK</span> <strong id="birds-streak">0</strong></div>
          </div>
          <button id="btn-birds-settings" class="icon-btn glass-pill arcade-settings-btn" type="button" aria-label="Bird Photo Safari settings" aria-controls="birds-settings-panel" aria-expanded="false">⚙</button>
        </div>

        <div id="birds-settings-panel" class="arcade-settings-panel hidden" role="dialog" aria-label="Bird Photo Safari settings">
          <div class="arcade-settings-head">
            <span>Photo settings</span>
            <div class="arcade-settings-head-actions">
              <button id="btn-help-birds" type="button" class="mini-btn glass-pill">Rules</button>
              <button type="button" class="icon-btn glass-pill arcade-settings-close" data-close-settings="birds-settings-panel" aria-label="Close settings">✕</button>
            </div>
          </div>
          <div class="arcade-settings-group">
            <span class="arcade-settings-label">Flight pace · next round</span>
            <div class="snow-op-bar">
              <button type="button" class="magic-pill active" data-birds-mode="gentle" aria-pressed="true">Cozy</button>
              <button type="button" class="magic-pill" data-birds-mode="dash" aria-pressed="false">Dash</button>
              <button type="button" class="magic-pill" data-birds-mode="practice" aria-pressed="false">Untimed practice</button>
            </div>
          </div>
          <button id="btn-birds-restart" class="mini-btn glass-pill" type="button">Start a new round</button>
        </div>
      </div>

      <div id="birds-mission" class="birds-mission hud-chip" aria-label="Current flock">
        <span id="birds-target-icon" class="birds-mark" aria-hidden="true">✦</span>
        <div class="birds-mission-copy">
          <strong id="birds-target-name">Sunwing</strong>
          <div class="birds-progress"><span id="birds-wave">Flock 1 of 3</span><span id="birds-progress-text">0 of 3</span></div>
          <progress id="birds-progress" value="0" max="3" aria-label="Matching birds photographed"></progress>
        </div>
      </div>

      <div id="birds-ready" class="birds-card hud-chip">
        <h1>Bird Photo Safari</h1>
        <p>Tap a bird with the matching symbol. With camera controls, point to frame it and pinch for a photo.</p>
        <button id="btn-birds-start" class="birds-primary" type="button">Start round <span aria-hidden="true">→</span></button>
      </div>

      <div id="birds-finish" class="birds-card hud-chip hidden">
        <h2 id="birds-result-title">Round complete</h2>
        <p id="birds-result"></p>
        <button id="btn-birds-replay" class="birds-primary" type="button">Play again <span aria-hidden="true">→</span></button>
      </div>

      <p id="birds-notice" class="birds-notice" role="status"></p>
      <div class="birds-input hud-chip">
        <video id="birds-video" class="hidden" muted autoplay playsinline aria-hidden="true"></video>
        <span id="birds-status" role="status">Touch controls ready</span>
      </div>
    </div>
  </section>
`;
