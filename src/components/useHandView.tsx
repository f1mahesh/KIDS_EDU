import { useEffect, useState } from 'react';
import { getKidApp } from '../types/kidapp';
import { canFullscreen, fullscreenElement } from './playFullscreen';
import './handView.css';

const zoomLevels = [1, 1.5, 2, 3];

export function useHandView(camera: boolean, onHome: () => void, onFullscreen: () => void) {
  const [tools, setTools] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(1);
  const [full, setFull] = useState(() => Boolean(fullscreenElement()));
  const rear = camera && getKidApp()?.motionCameraFacing === 'environment';
  const zoom = rear ? zoomLevels[zoomIndex] : 1;
  const label = full ? 'Exit full screen' : 'Enter full screen';
  useEffect(() => {
    const sync = () => setFull(Boolean(fullscreenElement()));
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);
  useEffect(() => setTools(false), [camera]);

  const bar = <div className="hand-bar">
    <button type="button" aria-label="Back to Playroom" title="Home" onClick={onHome}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 3l9 7v10H15v-7H9v7H3Z" /></svg>
    </button>
    {canFullscreen() && <button type="button" aria-label={label} title={label} onClick={onFullscreen}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={full ? 'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6' : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'} />
      </svg>
    </button>}
    {rear && <button type="button" className="hand-zoom" aria-label={'Camera zoom, ' + zoom + '×'}
      title="Change camera zoom" onClick={() => setZoomIndex((zoomIndex + 1) % zoomLevels.length)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6M7 10h6m-3-3v6" /></svg>
      {zoom}×
    </button>}
    <button type="button" aria-expanded={tools} onClick={() => setTools(!tools)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {tools ? <path d="m5 5 14 14M19 5 5 19" /> : <>
          <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
          <circle cx="9" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
        </>}
      </svg>
      {tools ? 'Done' : 'Tools'}
    </button>
  </div>;
  return {
    bar, tools, rear,
    videoProps: { 'data-zoom': zoom, style: { transform: 'scale(' + -zoom + ', ' + zoom + ')' } }
  };
}
