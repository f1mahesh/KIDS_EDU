import type { ActivityItem, MotionCameraFacing } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';

import { PlayModes } from './CameraSetup';

type Guide = NonNullable<ReturnType<typeof getMotionGuide>>;

export function MotionRules({ guide }: { guide: Guide }) {
  return (
    <>
      <p className="ps-motion-goal">{guide.goal}</p>
      <ol className="ps-motion-rules">
        {guide.rules.map((rule) => <li key={rule}>{rule}</li>)}
      </ol>
      <dl className="ps-motion-controls">
        <div><dt>Motion</dt><dd>{guide.motion}</dd></div>
        <div><dt>Touch</dt><dd>{guide.touch}</dd></div>
      </dl>
    </>
  );
}

interface MotionGameGuideProps {
  simpleStretch: boolean;
  onSimpleStretch: (enabled: boolean) => void;
  activity: ActivityItem;
  guide: Guide;
  checking: boolean;
  answer: string;
  error: boolean;
  onCheck: () => void;
  onAnswer: (answer: string) => void;
  onListen: () => void;
  initialFacing: MotionCameraFacing;
  onPlayCamera: (facing: MotionCameraFacing) => void;
  onPlayTouch: () => void;
}

export function MotionGameGuide({
  simpleStretch, onSimpleStretch,
  activity, guide, checking, answer, error, onCheck, onAnswer, onListen, initialFacing, onPlayCamera, onPlayTouch
}: MotionGameGuideProps) {
  const strings = activity.id === 'fun-glow-strings';
  const cameraHint = ['fun-air-drawing', 'fun-glow-strings', 'fun-boxing', 'fun-brick-breaker'].includes(activity.id)
    ? 'With the rear camera, place the phone sideways. Center one player and tap zoom to keep others out of view.'
    : 'For TV play, mirror your screen and point the rear camera toward the players.';
  return <>
    <p>{guide.goal}</p>
    {strings && <label className="ba-setting">
      <input type="checkbox" checked={simpleStretch} onChange={e => onSimpleStretch(e.target.checked)}/>
      Simple Stretch · No sound, waves or sparkles
    </label>}
    <details className="ps-motion-details">
      <summary>How to play</summary>
      <ol className="ps-motion-rules">{guide.rules.map(rule => <li key={rule}>{rule}</li>)}</ol>
      <p><strong>With camera</strong> {guide.motion}</p>
      <p><strong>With buttons</strong> {guide.touch}</p>
      <p>{cameraHint}</p>
      <button type="button" onClick={onListen}>Hear rules</button>
    </details>
    <PlayModes initialRear={initialFacing === 'environment'} checking={checking} onCheck={onCheck}
      start={(camera, rear) => camera ? onPlayCamera(rear ? 'environment' : 'user') : onPlayTouch()}>
      <div className="ps-camera-form">
        {'microphone' in guide && <p>This game also uses the microphone to hear claps.</p>}
        <label htmlFor="ps-grownup-answer">Grown-up check. What is 4 + 5?</label>
        <input id="ps-grownup-answer" inputMode="numeric" autoComplete="off" autoFocus value={answer}
          onChange={event => onAnswer(event.target.value)} aria-invalid={error}
          aria-describedby={error ? 'ps-motion-error' : undefined}/>
        {error && <p id="ps-motion-error" role="alert">Try again or play with buttons.</p>}
      </div>
    </PlayModes>
  </>;
}
