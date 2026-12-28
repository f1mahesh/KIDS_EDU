import { useState, type CSSProperties } from 'react';
import { isMobileDevice } from '../pwa/device';
import type { ActivityItem, MotionCameraFacing } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';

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
  const [facing, setFacing] = useState(initialFacing);
  const showCameraChoice = isMobileDevice(navigator);
  const strings = activity.id === 'fun-glow-strings';
  return (
    <section className="ps-motion-guide" style={{ '--motion-accent': guide.color } as CSSProperties}>
      <div className="ps-motion-intro">
        <span className="ps-motion-icon" aria-hidden="true">{activity.emoji}</span>
        <div>
          <p className="ps-motion-goal">{guide.goal}</p>
          <p className="ps-motion-touch">{strings && simpleStretch ? 'Move one hand or both. Each fingertip holds a colored string.' : guide.touch}</p>
        </div>
      </div>
      {strings && !checking && <label className="ps-simple-stretch">
        <input type="checkbox" checked={simpleStretch} onChange={e => onSimpleStretch(e.target.checked)} />
        <span><strong>Simple Stretch</strong> · No sound, waves or sparkles</span>
      </label>}
      {checking ? (
        <form className="ps-camera-form ps-motion-check" onSubmit={(event) => {
          event.preventDefault();
          onPlayCamera(showCameraChoice ? facing : 'user');
        }}>
          <div>
            <p>Ask a grown-up before using the {('microphone' in guide) ? 'camera and microphone' : 'camera'}. Leave space to move comfortably.</p>
            {showCameraChoice && <>
              <fieldset className="ps-camera-choice">
                <legend className="sr-only">Choose a camera</legend>
                <label>
                  <input type="radio" name="camera-facing" value="user" checked={facing === 'user'}
                    autoFocus={initialFacing === 'user'} onChange={() => setFacing('user')} />
                  Front camera
                </label>
                <label>
                  <input type="radio" name="camera-facing" value="environment" checked={facing === 'environment'}
                    autoFocus={initialFacing === 'environment'} onChange={() => setFacing('environment')} />
                  Back camera
                </label>
              </fieldset>
              <p className="ps-camera-tip" aria-live="polite">
                {facing === 'environment' && ['fun-air-drawing', 'fun-glow-strings', 'fun-boxing', 'fun-brick-breaker'].includes(activity.id)
                  ? 'Place the phone sideways. Center one player and tap zoom to keep other people out of view.'
                  : facing === 'environment'
                  ? 'Mirror your screen. Place your device below the TV with the back camera facing the players.'
                  : 'Playing on a TV? Choose the back camera when mirroring your screen.'}
              </p>
            </>}
          </div>
          <div>
            <label htmlFor="ps-grownup-answer">Grown-up check. What is 4 + 5?</label>
            <input id="ps-grownup-answer" inputMode="numeric" autoComplete="off" autoFocus={!showCameraChoice}
              value={answer} onChange={(event) => onAnswer(event.target.value)}
              aria-invalid={error} aria-describedby={error ? 'ps-motion-error' : undefined} />
            {error && <p id="ps-motion-error" role="alert">That isn’t quite right. Try again or play with touch.</p>}
            <div className="ps-motion-actions">
              <button type="submit" className="ps-motion-primary">Play with motion</button>
              <button type="button" className="ps-listen" onClick={onPlayTouch}>Play with touch</button>
            </div>
          </div>
        </form>
      ) : (
        <div className="ps-motion-actions">
          <button type="button" className="ps-motion-primary" onClick={onPlayTouch}>Play with touch</button>
          <button type="button" className="ps-listen" onClick={onListen}>🔊 Hear rules</button>
          <button type="button" className="ps-listen" onClick={onCheck}>Use camera</button>
        </div>
      )}
      <details className="ps-motion-details">
        <summary>How to play</summary>
        <ol className="ps-motion-rules">
          {guide.rules.map((rule) => <li key={rule}>{rule}</li>)}
        </ol>
        <p><strong>With camera</strong> {guide.motion}</p>
      </details>
    </section>
  );
}
