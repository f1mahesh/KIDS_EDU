import { useEffect, useRef, useState } from 'react';
import { getKidApp, type StoryAction, type StoryScene, type StoryWord } from '../../types/kidapp';
import { actionLine, endingClue, makeWordRound, openingLines, type WordRound } from './deck';
import { track, TrainMap, type StationNode, type StationShape } from './TrainMap';
import './tokenTrain.css';

type Audio = { speak: (text: string) => void; onCorrect: () => void };
type LevelProps = Audio & { next: () => void; shape: StationShape; onShapeChange: (shape: StationShape) => void };
const levels = ['Build words', 'Link an action', 'Finish the story'];
const taskSizes = [3, 5, 8] as const;
type TaskSize = typeof taskSizes[number];
const defaultTaskSize: TaskSize = 3;
const wordPauseMs = 1200;

function Listen({ prompt, speak }: { prompt: string; speak: Audio['speak'] }) {
  return <button type="button" className="tt-light" aria-label={`Listen. ${prompt}`} onClick={() => speak(prompt)}>
    <span aria-hidden="true">🔊</span> Listen
  </button>;
}

function WordLevel({ round, progress, taskSize, onTaskSize, speak, onCorrect, next, shape, onShapeChange }: LevelProps & {
  round: WordRound; progress: number; taskSize: TaskSize; onTaskSize: (size: TaskSize) => void;
}) {
  const [stops, setStops] = useState<string[]>([]);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const result = stops.length === 2 ? stops.join('') : '';
  const good = result === round.word;
  const prompt = `Make ${round.word}. Tap two stops in order, or drag a link between their dots.`;

  useEffect(() => () => {
    if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
  }, []);

  function arrange(pieces: string[]) {
    if (advanceTimer.current !== null) return;
    setStops(pieces);
    if (pieces.length === 2 && pieces.join('') === round.word) {
      advanceTimer.current = setTimeout(next, wordPauseMs);
      onCorrect();
      speak(`You made ${round.word}!`);
    }
  }

  function choose(stop: string) {
    arrange(stops.includes(stop) ? stops.filter((piece) => piece !== stop) : [...stops, stop]);
  }

  const nodes = round.stops.map((stop, i): StationNode => ({
    id: stop,
    type: 'station',
    position: { x: i, y: 0.5 },
    data: {
      label: stop, order: stops.indexOf(stop) + 1, selected: stops.includes(stop), train: good && stops[1] === stop,
      choose: good ? undefined : () => choose(stop)
    }
  }));
  const edges = stops.length === 2
    ? [track(stops[0], stops[1], { active: good })] : [];

  return <>
    <div className="tt-instructions">
      <div>
        <p className="tt-word-target"><span aria-hidden="true">{round.picture}</span> Make <strong>{round.word}</strong></p>
        <p role="status" aria-atomic="true">
          {result ? <><strong>{result}</strong> · {good ? 'You got it!' : 'Try swapping.'}</>
            : stops.length ? <>First stop <strong>{stops[0]}</strong></> : 'Tap two stops in order.'}
        </p>
      </div>
      <Listen prompt={prompt} speak={speak} />
    </div>
    <TrainMap nodes={nodes} edges={edges} mode="word" shape={shape} onShapeChange={onShapeChange}
      onLink={good ? undefined : (first, second) => arrange([first, second])}
      settings={<label className="tt-task-setting">Words per task
        <select value={taskSize} disabled={good} onChange={(event) => {
          const size = taskSizes.find((option) => String(option) === event.target.value);
          if (size) onTaskSize(size);
        }}>
          {taskSizes.map((size) => <option key={size} value={size} disabled={size < progress}>{size}</option>)}
        </select>
      </label>} />
    <div className="tt-actions">
      <button type="button" className="tt-light" disabled={good || stops.length === 0} onClick={() => arrange([])}>Clear track</button>
    </div>
  </>;
}

function StoryChoice({ start, choices, answer, prompt, choiceLine, onPick, speak, onCorrect, shape, onShapeChange }: {
  start: { label: string; picture?: string };
  choices: readonly StoryWord[];
  answer?: string;
  prompt: string;
  choiceLine: (word: string) => string;
  onPick: (word: string) => void;
} & Omit<LevelProps, 'next'>) {
  const [selected, setSelected] = useState<string>();
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const complete = Boolean(selected && (!answer || selected === answer));

  useEffect(() => () => {
    if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
  }, []);

  function pick(word: string) {
    if (advanceTimer.current !== null) return;
    setSelected(word);
    if (answer && word !== answer) return;
    advanceTimer.current = setTimeout(() => onPick(word), wordPauseMs);
    if (answer) onCorrect();
    else speak(choiceLine(word));
  }

  const nodes: StationNode[] = [{
    id: 'start', type: 'station', position: { x: 0, y: 0.5 },
    data: { ...start, train: !complete }
  }, ...choices.map((choice, index): StationNode => ({
    id: choice.word, type: 'station', position: { x: 1, y: index },
    data: {
      label: choice.word, picture: answer ? undefined : choice.emoji, selected: selected === choice.word,
      train: complete && selected === choice.word, choose: complete ? undefined : () => pick(choice.word)
    }
  }))];

  return <>
    <div className="tt-instructions">
      <p role="status" aria-atomic="true">
        {selected && complete ? choiceLine(selected) : selected ? 'Try the other word.' : answer ? 'Use the picture to pick the last word.' : 'Pick what the animal does.'}
      </p>
      <Listen prompt={prompt} speak={speak} />
    </div>
    <TrainMap nodes={nodes} edges={selected && complete ? [track('start', selected, { active: true })] : []}
      mode="routes" shape={shape} onShapeChange={onShapeChange}
      onLink={complete ? undefined : (_, word) => pick(word)} />
  </>;
}

function StoryCard({ lines, picture, pictureLabel, lastLine }: {
  lines: string[]; picture: string; pictureLabel?: string; lastLine?: string;
}) {
  return <div className="tt-story">
    <span role={pictureLabel ? 'img' : undefined} aria-label={pictureLabel} aria-hidden={pictureLabel ? undefined : true}
      className="tt-story-picture">{picture}{pictureLabel && <small aria-hidden="true">Clue</small>}</span>
    <div>
      {lines.map((line) => <p key={line}>{line}</p>)}
      {lastLine && <p className="tt-story-line">{lastLine}</p>}
    </div>
  </div>;
}


const recap = [
  ['Node', 'A stop on the map.'],
  ['Token', 'A piece of text. A model can use a whole word or part of a word. We picked our own splits for the game.'],
  ['LLM', 'Short for large language model. An LLM uses the words so far to guess what comes next. You used the action and picture to finish the story.']
];

type Session = { rounds: WordRound[]; scene: StoryScene };

function chooseRounds(count: number, current: WordRound[] = []): WordRound[] {
  const library = getKidApp()?.Vocabulary;
  if (!library || count <= current.length) return current;
  const used = current.map(({ word }) => word);
  const added = library.storyDetails(count - current.length, used).map((entry, index) => makeWordRound(entry, current.length + index));
  return [...current, ...added];
}

function makeSession(count: TaskSize): Session | undefined {
  const library = getKidApp()?.Vocabulary;
  if (!library) return undefined;
  const scene = library.storyScene();
  if (!scene) return undefined;
  const curriculum = new Map(library.pool('all').map((entry) => [entry.word, entry]));
  const firstWords = [scene, ...scene.actions.map(({ place }) => place)];
  const startingRounds = firstWords.map((entry, index) => makeWordRound({ ...curriculum.get(entry.word), ...entry }, index));
  return { rounds: chooseRounds(count, startingRounds), scene };
}

export default function TokenTrain({ speak, onCorrect, onWin }: Audio & { onWin: () => void }) {
  const [session, setSession] = useState<Session>();
  const [level, setLevel] = useState(0);
  const [round, setRound] = useState(0);
  const [action, setAction] = useState<StoryAction>();
  const [taskSize, setTaskSize] = useState<TaskSize>(defaultTaskSize);
  const [shape, setShape] = useState<StationShape>('rounded');
  const title = useRef<HTMLHeadingElement>(null);
  const awarded = useRef(false);
  const done = level === levels.length;
  const hasSession = Boolean(session);

  useEffect(() => {
    let active = true;
    void (getKidApp()?.Vocabulary?.ready ?? Promise.resolve()).then(() => { if (active) setSession(makeSession(defaultTaskSize)); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hasSession || !title.current) return;
    title.current.focus({ preventScroll: true });
    if (title.current.getBoundingClientRect().top < 75) {
      title.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [hasSession, level, round]);

  function finish(story: string) {
    if (awarded.current) return;
    awarded.current = true;
    setLevel(levels.length);
    onWin();
    speak(story);
  }

  if (!session) return <p role="status">Getting words…</p>;
  const goal = Math.min(taskSize, session.rounds.length);
  const { scene } = session;
  const opening = openingLines(scene, session.rounds.slice(0, level === 0 ? round : goal));
  const actionText = action ? actionLine(scene, action.word) : '';
  const lastLine = action ? `${actionText} ${endingClue(action)} ${action.place.word}.` : '';
  const story = [...opening, lastLine].join(' ');

  return <section className="tt-game" aria-labelledby="tt-title">
    <header className="tt-header"><h1 id="tt-title"><span aria-hidden="true">🚂</span> Token Train</h1>
      <p>Link words to tell a story.</p>
    </header>
    <ol className="tt-levels" aria-label="Story steps">
      {levels.map((label, i) => <li key={label} aria-current={level === i ? 'step' : undefined}>
        <span aria-hidden="true">{level > i ? '✓' : i + 1}</span> {label}
      </li>)}
    </ol>
    <div className="tt-board">
      <h2 ref={title} tabIndex={-1}>{done ? 'Your story is ready!' : level === 0 ? `Build ${goal} story words` : levels[level]}
        {level === 0 && <span className="tt-round">{round + 1} of {goal}</span>}
      </h2>
      <StoryCard lines={done ? opening : level === 2 ? [] : opening.slice(0, 1)} picture={level === 2 && action ? action.place.emoji : scene.emoji}
        pictureLabel={level === 2 && action ? `Picture clue: ${action.place.word}` : undefined}
        lastLine={done ? lastLine : level === 2 && action ? `${actionText} ${endingClue(action)} …` : undefined} />
      {level === 0 && <WordLevel key={round} round={session.rounds[round]} progress={round + 1} taskSize={taskSize}
        speak={speak} onCorrect={onCorrect} shape={shape} onShapeChange={setShape} onTaskSize={(count) => {
          setTaskSize(count);
          if (count > session.rounds.length) setSession({ ...session, rounds: chooseRounds(count, session.rounds) });
        }} next={() => {
          if (round + 1 < goal) setRound(round + 1);
          else setLevel(1);
        }} />}
      {level === 1 && <StoryChoice key="action" start={{ label: `The ${scene.word}`, picture: scene.emoji }} choices={scene.actions}
        prompt={`What does the ${scene.word} do? Link it to ${scene.actions[0].word} or ${scene.actions[1].word}.`}
        choiceLine={(word) => `${actionLine(scene, word)}.`} speak={speak} onCorrect={onCorrect} shape={shape} onShapeChange={setShape}
        onPick={(word) => {
          const choice = scene.actions.find((entry) => entry.word === word);
          if (!choice) return;
          setAction(choice);
          setLevel(2);
        }} />}
      {level === 2 && action && <StoryChoice key="ending" start={{ label: `${endingClue(action)} …` }}
        choices={scene.actions.map(({ place }) => place)} answer={action.place.word}
        prompt={`${actionText} ${endingClue(action)} … Find the ${action.place.word} to finish the story.`}
        choiceLine={() => lastLine} speak={speak} onCorrect={onCorrect} shape={shape} onShapeChange={setShape} onPick={() => finish(story)} />}
      {done && <>
        <p className="tt-story-star">⭐ You earned a star.</p>
        <div className="tt-actions">
          <button type="button" className="tt-primary" onClick={() => speak(story)}>🔊 Read my story</button>
          <button type="button" className="tt-primary" onClick={() => {
            awarded.current = false;
            setSession(makeSession(taskSize) ?? session);
            setRound(0);
            setLevel(0);
            setAction(undefined);
          }}>Play again</button>
        </div>
        <details className="tt-story-recap"><summary>How does this connect to AI?</summary>
          <dl className="tt-recap">{recap.map(([term, meaning]) => <div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>)}</dl>
        </details>
      </>}
    </div>
  </section>;
}
