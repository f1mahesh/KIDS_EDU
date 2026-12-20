import { useEffect, useRef, useState } from 'react';
import { getKidApp, type ActivityItem, type AgeBandId, type PracticeWord } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';

export type FirstGame = 'count' | 'letters' | 'match';

const categories = [
  { id: 'games', label: 'Games', icon: '🎲', color: 'coral', subject: 'fun', starter: 'match' },
  { id: 'letters', label: 'Letters', icon: '🔤', color: 'violet', subject: 'english', starter: 'letters' },
  { id: 'numbers', label: 'Numbers', icon: '🧮', color: 'mint', subject: 'math', starter: 'count' },
  { id: 'move-and-play', label: 'Move & Play', icon: '📷', color: 'sky', subject: null, starter: null }
] as const;

const worksheetTiles = [
  { href: './picture-creation.html', title: 'Picture Creation', icon: '🎨', color: 'coral', description: 'Colouring pages, drawing activities, and comics' },
  { href: './puzzles-school-practice.html', title: 'Puzzles & School Practice', icon: '🧩', color: 'violet', description: 'Mazes, word puzzles, maths, and more' },
  { href: './school-project-ideas.html', title: 'School Project Ideas', icon: '💡', color: 'mint', description: 'Find a project to build, test, or present' },
  { href: './story-studio.html', title: 'Story Studio', icon: '📖', color: 'sky', description: 'Write stories, poems, and sing-along songs' }
];

const makerId = 'playroom-worksheets';

export function clearActivityMakerLink() {
  if (window.location.hash === `#${makerId}`) {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }
}

function ActivityMaker({ notebook, onActivity }: {
  notebook?: ActivityItem; onActivity: (activity: ActivityItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    // Each standalone tool links back to this section of the Playroom.
    function followLink() {
      if (window.location.hash !== `#${makerId}`) return;
      setOpen(true);
      section.current?.scrollIntoView({ block: 'start' });
    }
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, []);

  function toggle() {
    setOpen(!open);
    // Keep the expanded view shareable without adding a Back step for each tap.
    if (open) clearActivityMakerLink();
    else window.history.replaceState(window.history.state, '', `#${makerId}`);
  }

  return <section ref={section} id={makerId} className="ps-maker" aria-labelledby="ps-maker-title">
    <h2>
      <button type="button" className="ps-maker-toggle" onClick={toggle}
        aria-expanded={open} aria-controls="ps-maker-tools" aria-labelledby="ps-maker-title" aria-describedby="ps-maker-description">
        <svg aria-hidden="true" className="ps-maker-pencil" viewBox="0 0 64 56" fill="none"
          stroke="#392c53" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 49c11-8 26 5 37-3 4-3 8-3 14-2" stroke="#7453bf" />
          <path d="M13 5c.7 7 2.5 10 10 11-7.3 1.6-9 3.7-10 11-1-7-3-9.5-10-11C10 15 12 12 13 5Z" fill="#ffcb48" />
          <path d="m21 43 4-14L47 6q3-3 6 0l5 5q3 3 0 6L35 39Z" fill="#ffcb48" />
          <path d="m21 43 4-14 6 4 4 6Z" fill="#fff0d4" />
          <path d="m21 43 2-6 4 4Z" fill="#392c53" />
          <path d="M31 33 47 17" stroke="#dc802e" />
          <path d="m41 12 6-6q3-3 6 0l5 5q3 3 0 6l-6 6Z" fill="#ff9497" />
          <path d="m38 16 4-5 11 11-4 4Z" fill="#eeeaff" />
        </svg>
        <span className="ps-maker-copy">
          <strong id="ps-maker-title">AI Activity Maker</strong>
          <span id="ps-maker-description">Turn any topic into art, puzzles, projects and stories.</span>
        </span>
        <svg className="ps-maker-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none">
          <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </h2>
    <div className="ps-worksheet-grid" id="ps-maker-tools" hidden={!open}>
      {worksheetTiles.map(({ href, title, icon, color, description }) =>
        <a className={`ps-worksheet-tile ps-${color}`} href={href} key={href}>
          <span className="ps-worksheet-icon" aria-hidden="true">{icon}</span>
          <span><strong>{title}</strong><small>{description}</small></span>
          <span className="ps-tile-arrow" aria-hidden="true">›</span>
        </a>)}
      {notebook && <button type="button" className="ps-worksheet-tile ps-notebook-tile" onClick={() => onActivity(notebook)}>
        <span className="ps-worksheet-icon" aria-hidden="true">{notebook.emoji}</span>
        <span><strong>{notebook.title}</strong><small>Write with a pencil or colour pens</small></span>
        <span className="ps-tile-arrow" aria-hidden="true">›</span>
      </button>}
    </div>
  </section>;
}

export const firstGames = {
  count: { icon: '🍎', name: 'Count Apples', color: 'mint', prompt: 'Count the apples. Tap the number.' },
  letters: { icon: '🔤', name: 'Match Letters', color: 'violet', prompt: 'Look at the big letter. Tap the one that matches.' },
  match: { icon: '🦋', name: 'Match Pictures', color: 'coral', prompt: 'Tap the picture that matches.' }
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
  'math-squirrel': ['Help the Squirrel', 'Connect the bridge and solve a number puzzle.'],
  'fun-puzzle': ['Jigsaw Puzzle', 'Move the pieces onto the picture.', '🧩'],
  'fun-racer': ['Race Cars', 'Steer around traffic and race to the finish.'],
  'fun-jungle-explorer': ['Jungle Explorer', 'Find rainforest animals and take their pictures.', '🦜'],
  'fun-space-explorer': ['Space Explorer', 'Fly a spaceship and visit the planets.'],
  'fun-rooftop-rescue': ['Rooftop Rescue', 'Guide a robot and collect seeds for the rooftop garden.'],
  'fun-birds': ['Bird Photo Safari', 'Take pictures of birds with the matching symbol.'],
  'fun-snake': ['3D Snake', 'Move to collect food. Stay away from the edges.'],
  'fun-snake-2d': ['Snake & Train', 'Go toward the food. Stay away from the edges.'],
  'fun-story': ['Ganesha Story', 'Listen to the story. Tap the arrow for the next page.', '📚']
};
export const gameName = (act: ActivityItem) => games[act.id]?.[0] ?? act.title;
export const gamePrompt = (act: ActivityItem) => games[act.id]?.[1] ?? act.shortDesc;
const gameIcon = (act: ActivityItem) => games[act.id]?.[2] ?? act.emoji;

function Tile({ icon, name, color, favorite, onClick, onFavorite }: {
  icon: string; name: string; color: string; favorite?: boolean; onClick: () => void; onFavorite?: () => void;
}) {
  return <div className={`ps-tile-wrap ps-${color}`}>
    <button className="ps-tile" onClick={onClick} type="button">
      <span className="ps-tile-picture" aria-hidden="true">{icon}</span>
      <span className="ps-tile-label">{name}</span>
      <span className="ps-tile-arrow" aria-hidden="true">›</span>
    </button>
    {onFavorite && <button type="button" className="ps-tile-favorite" aria-label={`Favorite ${name}`}
      aria-pressed={favorite} onClick={onFavorite}><span aria-hidden="true">{favorite ? '❤️' : '🤍'}</span></button>}
  </div>;
}
interface PlayroomProps {
  age: AgeBandId;
  activities: ActivityItem[];
  favorites: string[];
  onFavorite: (activityId: string) => void;
  onStart: (game: FirstGame) => void;
  onActivity: (act: ActivityItem) => void;
  speak: (text: string) => void;
}
export function Playroom({ age, activities, favorites, onFavorite, onStart, onActivity, speak }: PlayroomProps) {
  const byId = new Map(activities.map((activity) => [activity.id, activity]));
  const savedGames = favorites.flatMap((id) => {
    const activity = byId.get(id);
    return activity ? [activity] : [];
  });

  return <>
    <section className="ps-hero">
      <div className="ps-hero-text">
        <h1>Ready to play?</h1>
        <p>Count the apples and earn a star!</p>
        <div className="ps-hero-actions">
          <button className="ps-go" onClick={() => onStart('count')} type="button"><span aria-hidden="true">▶</span> Count Apples</button>
          <button className="ps-listen" onClick={() => speak('Tap Count Apples to start. Or pick a game below.')} type="button"><span aria-hidden="true">🔊</span> Listen</button>
        </div>
      </div>
      <div className="ps-hero-art"><img src={`${import.meta.env.BASE_URL}playroom-fox.jpg`} alt="" width={960} height={640} fetchPriority="high" /></div>
    </section>
    <ActivityMaker notebook={byId.get('en-writing-notebook')} onActivity={onActivity} />
    <nav className="ps-worlds" aria-label="Game categories">
      {categories.map(({ id, icon, label }) =>
        <a key={id} href={`#playroom-${id}`}><span aria-hidden="true">{icon}</span>{label}</a>)}
    </nav>
    {savedGames.length > 0 && <section className="ps-category ps-coral" aria-labelledby="playroom-favorites">
      <h2 className="ps-heading" id="playroom-favorites"><span aria-hidden="true">❤️</span>My Favorites</h2>
      <div className="ps-favorites">
        {savedGames.map((activity) => <button className="ps-listen" type="button" key={activity.id} onClick={() => onActivity(activity)}>
          <span aria-hidden="true">{gameIcon(activity)}</span>{gameName(activity)}
        </button>)}
      </div>
    </section>}
    {categories.map(({ id, icon, label, color, subject, starter }) => {
      const ordered = activities.filter((activity) => subject
        ? activity.category === subject && (activity.style !== 'ar' || !getMotionGuide(activity.id))
        : Boolean(getMotionGuide(activity.id)))
        .sort((a, b) => Number(b.ages.includes(age)) - Number(a.ages.includes(age)));
      return <section key={id} id={`playroom-${id}`} className={`ps-category ps-${color}`} aria-labelledby={`playroom-label-${id}`}>
        <h2 className="ps-heading" id={`playroom-label-${id}`}><span aria-hidden="true">{icon}</span>{label}</h2>
        <div className="ps-grid">
          {starter && <Tile {...firstGames[starter]} onClick={() => onStart(starter)} />}
          {ordered.map((activity) => <Tile key={activity.id} icon={gameIcon(activity)} name={gameName(activity)} color={color}
            favorite={favorites.includes(activity.id)} onFavorite={() => onFavorite(activity.id)} onClick={() => onActivity(activity)} />)}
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

function makePictureRound() {
  const library = getKidApp()?.Vocabulary;
  if (!library) return undefined;
  const accepts = ({ word, emoji }: PracticeWord) => Boolean(emoji && emoji !== '📖' && word.length >= 3 && word.length <= 7);
  const [target] = library.take(1, { accepts });
  if (!target) return undefined;
  const candidates = Array.from(new Map(library.pool().filter((entry) => accepts(entry) && entry.emoji !== target.emoji)
    .map((entry) => [entry.emoji, entry])).values());
  const choices = library.take(2, { candidates, record: false });
  choices.splice(Math.floor(Math.random() * (choices.length + 1)), 0, target);
  return { target, choices };
}

export function StarterGame({ game, speak, sound, onWin }: {
  game: FirstGame; speak: (text: string) => void; sound: (correct: boolean) => void; onWin: () => void;
}) {
  const [step, setStep] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState(false);
  const [counted, setCounted] = useState<number[]>([]);
  const [picture, setPicture] = useState<ReturnType<typeof makePictureRound>>();
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (game !== 'match') return;
    let active = true;
    void (getKidApp()?.Vocabulary?.ready ?? Promise.resolve()).then(() => { if (active) setPicture(makePictureRound()); });
    return () => { active = false; };
  }, [game]);
  const round = (step + startAt) % 5;
  const number = numbers[round];
  const [letter, ...other] = letters[round];
  const target = game === 'match' ? picture?.target.emoji ?? '' : letter;
  const choices = game === 'count' ? number.choices.map(String) : game === 'match' ? picture?.choices.map(({ emoji }) => emoji) ?? [] : other;
  const answer = game === 'count' ? String(number.count) : target;
  const nameOf = (token: string) => picture?.choices.find(({ emoji }) => emoji === token)?.word ?? token;
  const prompt = game === 'count' ? firstGames.count.prompt : game === 'letters' ? `Find the letter ${target}.`
    : picture ? `Find the ${picture.target.word}.` : 'Getting pictures…';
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
    const nextRound = step === 4 ? (startAt + 1) % 5 : (round + 1) % 5;
    const nextPicture = game === 'match' ? makePictureRound() : undefined;
    if (nextPicture) setPicture(nextPicture);
    speak(game === 'count' ? firstGames.count.prompt
      : game === 'letters' ? `Find the letter ${letters[nextRound][0]}.`
      : nextPicture ? `Find the ${nextPicture.target.word}.` : firstGames.match.prompt);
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
