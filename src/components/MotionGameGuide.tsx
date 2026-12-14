import type { CSSProperties } from 'react';
import type { ActivityItem } from '../types/kidapp';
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
  activity: ActivityItem;
  guide: Guide;
  checking: boolean;
  answer: string;
  error: boolean;
  onCheck: () => void;
  onAnswer: (answer: string) => void;
  onListen: () => void;
  onPlayCamera: () => void;
  onPlayTouch: () => void;
}

export function MotionGameGuide({
  activity, guide, checking, answer, error, onCheck, onAnswer, onListen, onPlayCamera, onPlayTouch
}: MotionGameGuideProps) {
  return (
    <section className="ps-motion-guide" style={{ '--motion-accent': guide.color } as CSSProperties}>
      <div className="ps-motion-intro">
        <span className="ps-motion-icon" aria-hidden="true">{activity.emoji}</span>
        <div>
          <p className="ps-motion-goal">{guide.goal}</p>
          <p className="ps-motion-touch">{guide.touch}</p>
        </div>
      </div>
      {checking ? (
        <form className="ps-camera-form ps-motion-check" onSubmit={(event) => {
          event.preventDefault();
          onPlayCamera();
        }}>
          <p>Ask a grown-up before using the {('microphone' in guide) ? 'camera and microphone' : 'camera'}. Leave space to move comfortably.</p>
          <label htmlFor="ps-grownup-answer">Grown-up check. What is 4 + 5?</label>
          <input id="ps-grownup-answer" inputMode="numeric" autoComplete="off" autoFocus value={answer} onChange={(event) => onAnswer(event.target.value)}
            aria-invalid={error} aria-describedby={error ? 'ps-motion-error' : undefined} />
          {error && <p id="ps-motion-error" role="alert">That isn’t quite right. Try again or play with touch.</p>}
          <div className="ps-motion-actions">
            <button type="submit" className="ps-motion-primary">Play with motion</button>
            <button type="button" className="ps-listen" onClick={onPlayTouch}>Play with touch</button>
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
