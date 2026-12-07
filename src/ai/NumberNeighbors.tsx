import { useEffect, useRef, useState } from 'react';
import {
  makeNeighborPuzzle, neighborAnswer, neighborLevels, neighborLimits,
  type NeighborAttempt, type NeighborLevel, type NeighborPuzzle
} from '../../ai-service/contracts/number-neighbors';
import { chooseNeighborPuzzle } from './client';
import { DynamicForm, type FormField } from './DynamicForm';
import { readAiSettings } from './sessionSettings';

const fields: FormField[] = [
  { name: 'level', label: 'Starting level', type: 'select', initial: '2',
    options: neighborLevels.map((level) => ({ value: String(level), label: `Totals up to ${neighborLimits[level]}` })) },
  { name: 'length', label: 'Session length', type: 'select', initial: '5',
    options: [3, 5, 8].map((length) => ({ value: String(length), label: `${length} puzzles` })) },
  { name: 'tutor', label: 'Tutor', type: 'select', initial: 'local',
    options: [{ value: 'local', label: 'Practice' }, { value: 'ai', label: 'Adaptive AI tutor' }] }
];

function answerChoices(puzzle: NeighborPuzzle) {
  const answer = neighborAnswer(puzzle);
  return [...new Set([answer, answer - 1, answer + 1, puzzle.given + puzzle.total])].sort((a, b) => a - b);
}

function CountingFrame({ puzzle }: { puzzle: NeighborPuzzle }) {
  return <div className="neighbors-frame" role="img"
    aria-label={`${puzzle.given} filled spaces and ${neighborAnswer(puzzle)} empty spaces`}>
    {Array.from({ length: puzzle.total }, (_, index) => <span key={index} aria-hidden="true"
      className={index < puzzle.given ? 'neighbors-filled' : ''} />)}
  </div>;
}

type Session = { length: number; adaptive: boolean; puzzle: NeighborPuzzle; history: NeighborAttempt[] };

export function NumberNeighbors({ settingsForm }: { settingsForm: React.RefObject<HTMLFormElement | null> }) {
  const [session, setSession] = useState<Session>();
  const [answer, setAnswer] = useState<number>();
  const [firstAnswer, setFirstAnswer] = useState<number>();
  const [checked, setChecked] = useState<boolean>();
  const [hint, setHint] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef<AbortController>(null);
  const puzzleHeading = useRef<HTMLHeadingElement>(null);
  const complete = session && session.history.length === session.length;
  const puzzle = session?.puzzle;

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (puzzle && !puzzleHeading.current?.closest('[hidden]')) puzzleHeading.current?.focus({ preventScroll: true });
  }, [puzzle, complete]);

  function start(values: Record<string, string>) {
    const adaptive = values.tutor === 'ai';
    if (adaptive && !readAiSettings(settingsForm.current, true).apiKey) {
      setNotice('Enter a shared API key above to start with the adaptive tutor.');
      return;
    }
    setNotice('');
    setSession({ length: Number(values.length), adaptive, history: [],
      puzzle: makeNeighborPuzzle(Number(values.level) as NeighborLevel, false) });
  }

  function check() {
    if (!puzzle || answer === undefined) return;
    setFirstAnswer(firstAnswer ?? answer);
    setChecked(answer === neighborAnswer(puzzle));
  }

  function resetAnswer() {
    setAnswer(undefined);
    setFirstAnswer(undefined);
    setChecked(undefined);
    setHint(false);
  }

  async function next() {
    if (!session || firstAnswer === undefined || pending.current) return;
    const { puzzle, history } = session;
    const missed = firstAnswer !== neighborAnswer(puzzle);
    const attempts = [...history, { puzzle, answer: firstAnswer, missed, usedHint: hint }];
    if (attempts.length === session.length) {
      setSession({ ...session, history: attempts });
      return;
    }

    const recent = attempts.slice(-4);
    const practicePuzzle = () => makeNeighborPuzzle(puzzle.level, missed || hint, recent.map((attempt) => attempt.puzzle));
    const { apiKey, values } = readAiSettings(settingsForm.current, true);
    const controller = new AbortController();
    pending.current = controller;
    setNotice('');
    try {
      let nextPuzzle;
      if (session.adaptive && apiKey) {
        setWaiting(true);
        nextPuzzle = await chooseNeighborPuzzle(values, recent, apiKey, controller.signal);
      } else if (session.adaptive) {
        setNotice('Using a practice puzzle. Check the shared API key and model to reconnect the tutor.');
      }
      if (!controller.signal.aborted) setSession({ ...session, history: attempts, puzzle: nextPuzzle ?? practicePuzzle() });
    } catch {
      if (controller.signal.aborted) return;
      setNotice('The tutor is unavailable. Here’s a practice puzzle.');
      setSession({ ...session, history: attempts, puzzle: practicePuzzle() });
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setWaiting(false);
        resetAnswer();
      }
    }
  }

  if (!session || !puzzle) return <div className="ai-card neighbors-card">
    <h2>Number Neighbors</h2>
    <p>Find how many more you need to reach the total.</p>
    <DynamicForm fields={fields} busy={false} submitLabel="Start playing" onSubmit={start} />
    <p className="ai-privacy">The optional AI tutor uses the shared key. It sees recent puzzle numbers and attempts. Model calls may incur charges.</p>
    {notice && <p className="ai-error" role="alert">{notice}</p>}
  </div>;

  if (complete) {
    const independent = session.history.filter(({ puzzle, answer, usedHint }) =>
      answer === neighborAnswer(puzzle) && !usedHint && !puzzle.visual).length;
    const supported = session.history.filter(({ usedHint, missed, puzzle }) => usedHint || missed || puzzle.visual);
    return <div className="ai-card neighbors-card">
      <h2 ref={puzzleHeading} tabIndex={-1}>Session complete</h2>
      <p>{independent} of {session.length} puzzles solved on the first try without a hint or counting frame.</p>
      {supported.length > 0 && <details>
        <summary>Puzzles to review ({supported.length})</summary>
        <ul>{supported.map(({ puzzle, missed, usedHint }, index) => <li key={index}>
          {puzzle.given} + {neighborAnswer(puzzle)} = {puzzle.total}
          {' · '}{[missed && 'first answer missed', usedHint && 'hint used', puzzle.visual && 'counting frame shown'].filter(Boolean).join(', ')}
        </li>)}</ul>
      </details>}
      <button className="ps-listen" type="button" onClick={() => {
        resetAnswer();
        setNotice('');
        setSession(undefined);
      }}>Play again</button>
    </div>;
  }

  return <div className="ai-card neighbors-card" aria-busy={waiting}>
    <p>Puzzle {session.history.length + 1} of {session.length}</p>
    <h2 ref={puzzleHeading} tabIndex={-1}>You have {puzzle.given}. How many more make {puzzle.total}?</h2>
    <div className="neighbors-equation" aria-hidden="true">{puzzle.given} + ? = {puzzle.total}</div>
    {(hint || puzzle.visual) && <CountingFrame puzzle={puzzle} />}
    <div className="neighbors-choices" role="group" aria-label="Choose an answer">
      {answerChoices(puzzle).map((choice) => <button key={choice} type="button" className="ps-listen"
        aria-pressed={choice === answer} disabled={checked === true || waiting} onClick={() => setAnswer(choice)}>{choice}</button>)}
    </div>
    <div className="neighbors-actions">
      <button type="button" className="ai-primary" disabled={answer === undefined || checked === true || waiting} onClick={check}>Check</button>
      <button type="button" className="ps-listen" disabled={hint || puzzle.visual || checked === true || waiting} onClick={() => setHint(true)}>Hint</button>
      <button type="button" className="ps-listen" disabled={firstAnswer === undefined || waiting} onClick={next}>
        {session.history.length + 1 === session.length ? 'See results' : 'Next'}
      </button>
    </div>
    <p className="neighbors-feedback" role="status">
      {waiting ? 'Choosing your next puzzle…' : checked === true ? 'You found the missing number!' :
        checked === false ? 'Try another number or use the hint.' : hint ? 'Count the empty spaces.' : notice}
    </p>
  </div>;
}
