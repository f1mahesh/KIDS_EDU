import { useRef, useState } from 'react';
import type { ActivityItem, AgeBandId } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';

export type FirstGame = 'count' | 'letters' | 'match';

const categories = [
  { id: 'games', label: 'Games', icon: '🎲', color: 'coral', subject: 'fun', starter: 'match' },
  { id: 'letters', label: 'Letters', icon: '🔤', color: 'violet', subject: 'english', starter: 'letters' },
  { id: 'numbers', label: 'Numbers', icon: '🧮', color: 'mint', subject: 'math', starter: 'count' },
  { id: 'move-and-play', label: 'Move & Play', icon: '📷', color: 'sky', subject: null, starter: null }
] as const;

export const firstGames = {
  count: { icon: '🍎', name: 'Count Apples', color: 'mint', prompt: 'Count the apples. Tap the number.' },
  letters: { icon: '🔤', name: 'Match Letters', color: 'violet', prompt: 'Look at the big letter. Tap the one that matches.' },
  match: { icon: '🦋', name: 'Match Pictures', color: 'coral', prompt: 'Look at the big picture. Tap the one that matches.' }
} as const;

const games: Record<string, [string, string, string?]> = {
  'en-trace': ['Draw Letters', 'Use your finger to trace the letter.'],
  'en-pop': ['Pop Letters', 'Listen, then pop the letter you hear.'],
  'en-builder': ['Build a Word', 'Put the letters in the empty boxes.'],
  'en-clap': ['Clap Sounds', 'Listen to the sounds. Clap or use the tap button.'],
  'en-blaster': ['Catch Letters', 'Find the next letter to build the word.'],
  'en-runner': ['Run to a Word', 'Pick the gate that matches the sound.'],
  'math-add': ['Add Blocks', 'Put the blocks together. How many are there?'],
  'math-sub': ['Take Away Blocks', 'Take some blocks away. How many are left?'],
  'math-mul': ['Make Groups', 'Count how many blocks are in the groups.'],
  'math-tables': ['Times Tables', 'Tap the card to turn it over.'],
  'math-magic': ['Mix Magic', 'Drag things into the bowl.', '🫧'],
  'math-blitz': ['Fast Math', 'Pick the right answer before the time runs out.'],
  'math-runner': ['Run with Numbers', 'Jump and duck. Pick the right number.'],
  'math-snow': ['Catch Snow', 'Catch the right snow number.'],
  'math-rock': ['Smash Rocks', 'Hit the targets and collect gems.'],
  'math-squirrel': ['Help the Squirrel', 'Stretch out to build a bridge.'],
  'fun-puzzle': ['Jigsaw Puzzle', 'Move the pieces onto the picture.', '🧩'],
  'fun-racer': ['Apex Hand Racer', 'Tilt your hands to steer and race to the finish.'],
  'fun-snake': ['3D Snake', 'Move to collect food. Stay away from the edges.'],
  'fun-snake-2d': ['Snake & Train', 'Go toward the food. Stay away from the edges.'],
  'fun-story': ['Ganesha Story', 'Listen to the story. Tap the arrow for the next page.', '📚']
};
export const gameName = (act: ActivityItem) => games[act.id]?.[0] ?? act.title;
export const gamePrompt = (act: ActivityItem) => games[act.id]?.[1] ?? act.shortDesc;
const gameIcon = (act: ActivityItem) => games[act.id]?.[2] ?? act.emoji;

export function Fox() {
  return (
    <svg className="ps-fox" viewBox="0 0 300 215" fill="none" aria-hidden="true">
      <circle cx="155" cy="112" r="92" fill="#FFD964"/>
      <circle cx="155" cy="112" r="75" stroke="#FFE99E" strokeWidth="2" strokeDasharray="5 8"/>
      <path d="M54 89l5 14 15 4-15 5-5 14-5-14-15-5 15-4 5-14ZM250 46l5 14 15 5-15 4-5 15-5-15-14-4 14-5 5-14Z" fill="#FFF"/>
      <circle cx="251" cy="151" r="7" fill="#FF9AAC"/>
      <circle cx="79" cy="45" r="5" fill="#BCAFED"/>
      <ellipse cx="155" cy="190" rx="71" ry="9" fill="#D48B23" opacity=".21"/>
      <path d="M194 165c32 10 58-8 59-42 13 20 12 44-3 56-14 13-39 15-66 5l10-19Z" fill="#F28038"/>
      <path d="M251 151c7-12 3-25 2-28 8 10 11 22 8 32l-10-4Z" fill="#FFF5DA"/>
      <path d="M122 144c-9 22-13 44 18 47h33c27 0 24-20 12-47h-63Z" fill="#EF7432"/>
      <path d="M144 156h24c15 9 12 22 8 32h-43c-5-13-2-26 11-32Z" fill="#FFF5DA"/>
      <path d="M107 104c-11-10-20-45-16-67 24 5 44 16 53 34a87 87 0 0 1 23 0c10-18 30-29 54-34 3 22-5 57-18 67l-96 0Z" fill="#ED6D32"/>
      <path d="M99 50c13 5 24 11 33 23l-21 13c-8-9-11-27-12-36Zm113 0c-13 5-24 11-33 23l21 13c8-9 11-27 12-36Z" fill="#FDBA86"/>
      <path d="M88 126c14-38 35-57 68-57s55 19 69 57c-11 20-40 35-69 35s-58-15-68-35Z" fill="#FF923F"/>
      <path d="M88 126c25-11 48-4 68 19 21-23 44-30 69-19-11 20-40 36-69 36s-57-15-68-36Z" fill="#FFF5DA"/>
      <path d="M148 140q8-5 16 0q3 6-8 9q-11-3-8-9Z" fill="#392750"/>
      <path d="M120 120q6-8 13 0m46 0q6-8 13 0m-42 33q6 5 12 0" stroke="#392750" strokeWidth="3.5" strokeLinecap="round"/>
      <ellipse cx="115" cy="135" rx="8" ry="4" fill="#F4A18E"/>
      <ellipse cx="196" cy="135" rx="8" ry="4" fill="#F4A18E"/>
    </svg>
  );
}

function Tile({ icon, name, color, onClick }: { icon: string; name: string; color: string; onClick: () => void }) {
  return <button className={`ps-tile ps-${color}`} onClick={onClick} type="button">
    <span className="ps-tile-picture" aria-hidden="true">{icon}</span>
    <span className="ps-tile-label">{name}</span>
    <span className="ps-tile-arrow" aria-hidden="true">›</span>
  </button>;
}
interface PlayroomProps {
  age: AgeBandId;
  activities: ActivityItem[];
  onStart: (game: FirstGame) => void;
  onActivity: (act: ActivityItem) => void;
  onAskAi: () => void;
  speak: (text: string) => void;
}
export function Playroom({ age, activities, onStart, onActivity, onAskAi, speak }: PlayroomProps) {
  return <>
    <section className="ps-hero">
      <div className="ps-hero-text">
        <p className="ps-kicker">✦ THE PLAYROOM</p>
        <h1>Let’s play!</h1>
        <div className="ps-hero-actions">
          <button className="ps-listen" onClick={() => speak('Pick a picture to play! Explore games, letters, numbers, or games you can play by moving.')} type="button"><span aria-hidden="true">🔊</span> Pick a picture</button>
          <button className="ps-listen ps-ask-ai" onClick={onAskAi} type="button"><span aria-hidden="true">✦</span> Ask AI</button>
        </div>
      </div>
      <Fox />
    </section>
    <section className="ps-worksheet-promo" aria-labelledby="playroom-worksheet-heading">
      <div>
        <h2 id="playroom-worksheet-heading">AI Worksheet Maker</h2>
        <p>Create printable colouring pages, puzzles, and practice sheets for home or the classroom.</p>
      </div>
      <a className="ps-go" href="./worksheet-maker.html">Make a worksheet</a>
    </section>
    <nav className="ps-worlds" aria-label="Game categories">
      {categories.map(({ id, icon, label }) =>
        <a key={id} href={`#playroom-${id}`}><span aria-hidden="true">{icon}</span>{label}</a>)}
    </nav>
    {categories.map(({ id, icon, label, color, subject, starter }) => {
      const matching = activities.filter((activity) => subject
        ? activity.category === subject && activity.style !== 'ar'
        : Boolean(getMotionGuide(activity.id)));
      const ordered = matching.sort((a, b) => Number(b.ages.includes(age)) - Number(a.ages.includes(age)));
      return <section key={id} id={`playroom-${id}`} className={`ps-category ps-${color}`} aria-labelledby={`playroom-label-${id}`}>
        <h2 className="ps-heading" id={`playroom-label-${id}`}><span aria-hidden="true">{icon}</span>{label}</h2>
        <div className="ps-grid">
          {starter && <Tile {...firstGames[starter]} onClick={() => onStart(starter)} />}
          {ordered.map((activity) =>
            <Tile key={activity.id} icon={gameIcon(activity)} name={gameName(activity)} color={color}
              onClick={() => onActivity(activity)} />)}
        </div>
      </section>;
    })}
  </>;
}

const numbers = [
  { count: 2, choices: [1, 2, 3] }, { count: 4, choices: [4, 2, 3] }, { count: 3, choices: [1, 4, 3] },
  { count: 1, choices: [3, 1, 5] }, { count: 5, choices: [5, 4, 2] }
];
const letters = [['A','M','A','S'], ['B','B','D','P'], ['S','C','A','S'], ['M','N','M','T'], ['T','T','L','H']];
const pictures = [['🦋','🐝','🦋','🐞'], ['🐸','🐸','🐢','🦎'], ['🐧','🦆','🦉','🐧'], ['🍉','🍓','🍉','🍒'], ['🚂','🚂','🚗','🚲']];
const pictureNames: Record<string, string> = { '🦋':'butterfly', '🐝':'bee', '🐞':'ladybug', '🐸':'frog', '🐢':'turtle', '🦎':'lizard', '🐧':'penguin', '🦆':'duck', '🦉':'owl', '🍉':'watermelon', '🍓':'strawberry', '🍒':'cherries', '🚂':'train', '🚗':'car', '🚲':'bicycle' };

export function StarterGame({ game, speak, sound, onWin }: {
  game: FirstGame; speak: (text: string) => void; sound: (correct: boolean) => void; onWin: () => void;
}) {
  const [step, setStep] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState(false);
  const [counted, setCounted] = useState<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const round = (step + startAt) % 5;
  const number = numbers[round];
  const [target, ...other] = (game === 'letters' ? letters : pictures)[round];
  const choices = game === 'count' ? number.choices.map(String) : other;
  const answer = game === 'count' ? String(number.count) : target;
  const nameOf = (token: string) => pictureNames[token] ?? token;
  const prompt = game === 'count' ? firstGames.count.prompt : game === 'letters' ? `Find the letter ${target}.` : `Find the ${nameOf(target)}.`;
  function choose(choice: string) {
    if (right || wrong.includes(choice)) return;
    if (choice === answer) {
      setRight(true);
      sound(true);
      speak(step === 4 ? 'You did it!' : 'You found it!');
      if (step === 4) onWin();
      requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
    } else {
      setWrong([...wrong, choice]);
      sound(false);
      speak('Try another one.');
    }
  }
  function advance() {
    if (step === 4) { setStep(0); setStartAt((startAt + 1) % 5); }
    else setStep(step + 1);
    setRight(false);
    setWrong([]);
    setCounted([]);
    speak(firstGames[game].prompt);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }
  return <section className={`ps-starter ps-${firstGames[game].color}`}>
    <h1 ref={heading} tabIndex={-1}>{firstGames[game].name}</h1>
    <div className="ps-steps" aria-label={`${step + Number(right)} of 5 stars`}>
      {numbers.map((_, i) => <span aria-hidden="true" key={i}>{i < step + Number(right) ? '⭐' : '☆'}</span>)}
    </div>
    <button type="button" className="ps-listen" onClick={() => speak(prompt)}><span aria-hidden="true">🔊</span> {prompt}</button>
    {game === 'count' ? <div className="ps-target" aria-label="Apples to count">
      {Array.from({ length: number.count }, (_, i) => <button type="button" key={i}
        aria-label={`Count apple ${i + 1}`} aria-pressed={counted.includes(i)} onClick={() => {
          if (counted.includes(i)) return;
          setCounted([...counted, i]);
          speak(String(counted.length + 1));
        }}>🍎{counted.includes(i) && <span aria-hidden="true">✓</span>}</button>)}
    </div> : <div className="ps-target" aria-label={nameOf(target)}>{target}</div>}
    <div className="ps-answers">
      {choices.map((choice) => <button key={choice} type="button" aria-label={nameOf(choice)}
        disabled={right || wrong.includes(choice)} className={right && choice === answer ? 'is-right' : wrong.includes(choice) ? 'is-wrong' : ''}
        onClick={() => choose(choice)}>{choice}</button>)}
    </div>
    <div className="ps-feedback" role="status">
      {right ? (step === 4 ? '⭐ You did it!' : '✓ You found it!') : wrong.length ? 'Try another one' : ''}
    </div>
    {right && <button ref={next} type="button" className="ps-go" onClick={advance}>
      {step === 4 ? '↻ Play again' : 'Next →'}
    </button>}
  </section>;
}
