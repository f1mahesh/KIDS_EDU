import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Lightbulb, RotateCcw, Volume2 } from 'lucide-react';
import { getKidApp } from '../types/kidapp';
import { firstGames, makeRound, roundCount, type FirstGame } from './starterRounds';
import { Fox, Fruit } from './SketchbookArt';
import './starter.css';

export function StarterGame({ game, speak, sound, onWin, canListen }: {
  game: FirstGame; speak: (text: string) => void; sound: (correct: boolean) => void; onWin: () => void; canListen: boolean;
}) {
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState(0);
  const [round, setRound] = useState(() => makeRound(game, 0, 0));
  const [picked, setPicked] = useState('');
  const [help, setHelp] = useState(false);
  const [marks, setMarks] = useState<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const right = picked === round.target;
  const last = step === roundCount - 1;
  const feedback = right ? round.success : help ? round.hint(picked, marks.length) : '';
  const gameInfo = firstGames[game];

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (right) next.current?.focus({ preventScroll: true });
  }, [right]);

  function mark(index: number) {
    const undo = marks.includes(index);
    const updated = undo ? marks.filter(value => value !== index) : [...marks, index];
    setMarks(updated);
    setPicked('');
    speak(undo ? `Mark removed. ${updated.length} marked.` : String(updated.length));
  }

  function choose(choice: string) {
    if (right) return;
    setPicked(choice);
    const correct = choice === round.target;
    setHelp(!correct);
    sound(correct);
    speak(correct ? round.success : round.hint(choice, marks.length));
    if (correct && last) onWin();
  }

  function advance() {
    const nextStep = last ? 0 : step + 1;
    const nextReplay = last ? replay + 1 : replay;
    const upcoming = makeRound(game, nextStep, nextReplay, getKidApp()?.Vocabulary);
    setStep(nextStep);
    setReplay(nextReplay);
    setRound(upcoming);
    setPicked('');
    setHelp(false);
    setMarks([]);
    speak(upcoming.prompt);
    heading.current?.focus({ preventScroll: true });
  }

  return <section className={`ps-practice ps-${gameInfo.color}`} aria-labelledby="ps-game-name">
    <div className="ps-progress">
      <h1 ref={heading} id="ps-game-name" tabIndex={-1}>{game === 'count' && last ? 'Count Pears' : gameInfo.name}</h1>
      <div className="ps-steps" role="img" aria-label={`${step + Number(right)} of ${roundCount} complete`}>
        {Array.from({ length: roundCount }, (_, i) => <span key={i} className={i < step + Number(right) ? 'done' : ''}>
          {i < step + Number(right) && <Check aria-hidden="true"/>}
        </span>)}
      </div>
    </div>
    <div className="ps-instruction">
      <p>{round.prompt}</p>
      {canListen && <button type="button" className="ps-read" aria-label="Listen"
        onClick={() => speak(feedback || round.prompt)}><Volume2 aria-hidden="true"/></button>}
    </div>
    {game === 'count' ? <div className="ps-target" role="group" aria-label={last ? 'Pears to count' : 'Apples to count'}>
      {Array.from({ length: round.count }, (_, i) => {
        const order = marks.indexOf(i) + 1;
        return <button type="button" key={i} disabled={right}
          aria-label={`Count ${round.fruit} ${i + 1}${order ? ', mark ' + order : ''}`}
          aria-pressed={Boolean(order)} onClick={() => mark(i)}>
          <Fruit pear={last} />
          {order > 0 && <span aria-hidden="true">{order}</span>}
        </button>;
      })}
    </div> : <div className="ps-target" role="img" aria-label={round.nameOf(round.target)}>{round.target}</div>}
    <div className="ps-answers" role="group" aria-label="Pick one">
      {round.choices.map(choice => <button key={choice} type="button" aria-label={round.nameOf(choice)}
        disabled={right} className={choice === picked ? right ? 'is-right' : 'is-try' : ''}
        onClick={() => choose(choice)}>{choice}{right && choice === picked && <Check aria-hidden="true"/>}</button>)}
    </div>
    <div className="ps-response">
      <div className="ps-feedback" role="status" aria-atomic="true">
        {feedback && <><Fox/><span>{feedback}</span></>}
      </div>
      {right ? <button ref={next} type="button" className="ps-go" onClick={advance}>
        {last ? <><RotateCcw aria-hidden="true"/> Play again</> : <>Next <ArrowRight aria-hidden="true"/></>}
      </button> : <button type="button" className="ps-listen" aria-pressed={help} onClick={() => {
        setHelp(!help);
        if (!help) speak(round.hint(picked, marks.length));
      }}><Lightbulb aria-hidden="true"/>{help ? 'Hide hint' : 'Hint'}</button>}
    </div>
  </section>;
}
