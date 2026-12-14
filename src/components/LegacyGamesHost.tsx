import React from 'react';
import { LEGACY_VIEWS_HTML } from './legacyViewsHtml';

const gameViews = LEGACY_VIEWS_HTML + `
  <section id="view-jungle-explorer" class="view" aria-label="Jungle Explorer">
    <button type="button" class="back-btn" data-action="go-home">← Home</button>
    <div id="jungle-explorer-mount"></div>
  </section>
  <section id="view-space-explorer" class="view" aria-label="Space Explorer">
    <div id="space-explorer-mount">
      <button type="button" class="back-btn" data-action="go-home">← Home</button>
    </div>
  </section>
  <section id="view-rooftop-rescue" class="view" aria-label="Rooftop Rescue">
    <div id="rooftop-rescue-mount"></div>
  </section>`;

interface LegacyGamesHostProps {
  visible: boolean;
}

export const LegacyGamesHost = React.memo(
  function LegacyGamesHost({ visible }: LegacyGamesHostProps) {
    return (
      <div
        id="legacy-views-host"
        className={visible ? 'block' : 'hidden'}
        dangerouslySetInnerHTML={{ __html: gameViews }}
      />
    );
  },
  (prev, next) => prev.visible === next.visible
);
