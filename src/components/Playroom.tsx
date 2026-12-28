import { useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Heart, Palette, Play, Rabbit, Volume2 } from 'lucide-react';
import type { ActivityItem, AgeBandId } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';
import { Fox, GameArt, PaperPlane } from './SketchbookArt';
import { firstGames, type FirstGame } from './starterRounds';

const shelves = [
  { id: 'letters', label: 'Learn', Icon: BookOpen, color: 'violet' },
  { id: 'create', label: 'Create', Icon: Palette, color: 'coral' },
  { id: 'move-and-play', label: 'Move', Icon: Rabbit, color: 'mint' },
  { id: 'games', label: 'Explore', Icon: Compass, color: 'sky' },
  { id: 'favorites', label: 'Favorites', Icon: Heart, color: 'coral' }
] as const;

const phoneScreen = typeof window !== 'undefined'
  ? window.matchMedia('(max-width: 600px), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)')
  : null;

const sections = [
  { id: 'letters', label: 'Letters', shelf: 'letters', color: 'violet' },
  { id: 'numbers', label: 'Numbers', shelf: 'letters', color: 'mint' },
  { id: 'create', label: 'Art & writing', shelf: 'create', color: 'coral' },
  { id: 'move-and-play', label: 'Move & Play', shelf: 'move-and-play', color: 'mint' },
  { id: 'move-and-learn', label: 'Move & Learn', shelf: 'move-and-play', color: 'violet' },
  { id: 'games', label: 'Games & discoveries', shelf: 'games', color: 'sky' }
] as const;

function sectionFor(activity: ActivityItem) {
  if (['en-writing-notebook', 'fun-crayon-club', 'fun-color-by-number', 'fun-air-drawing'].includes(activity.id)) return 'create';
  if (['fun-jungle-explorer', 'fun-space-explorer', 'fun-rooftop-rescue', 'fun-birds', 'fun-snake'].includes(activity.id)) return 'games';
  if (getMotionGuide(activity.id)) return activity.category === 'fun' ? 'move-and-play' : 'move-and-learn';
  return activity.category === 'english' ? 'letters' : activity.category === 'math' ? 'numbers' : 'games';
}

const starters: FirstGame[] = ['count', 'letters', 'match'];

const worksheetTiles = [
  { href: './picture-creation.html', title: 'Picture Creation', icon: '🎨', color: 'coral', description: 'Colouring pages, drawing activities, and comics' },
  { href: './puzzles-school-practice.html', title: 'Puzzles & School Practice', icon: '🧩', color: 'violet', description: 'Mazes, word puzzles, maths, and more' },
  { href: './school-project-ideas.html', title: 'School Project Ideas', icon: '💡', color: 'mint', description: 'Find a project to build, test, or present' },
  { href: './story-studio.html', title: 'Story Studio', icon: '📖', color: 'sky', description: 'Write stories, poems, and sing-along songs' }
];

const makerId = 'playroom-worksheets';

export function clearPlayroomLink() {
  const hash = window.location.hash;
  if (hash === '#' + makerId || hash === '#playroom-favorites' || sections.some(section => hash === '#playroom-' + section.id)) {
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
    if (!open) window.history.replaceState(window.history.state, '', `#${makerId}`);
    else if (window.location.hash === '#' + makerId) clearPlayroomLink();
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

const games: Record<string, [string, string, string?]> = {
  'en-trace': ['Draw Letters', 'Use your finger to trace the letter.'],
  'en-pop': ['Pop Letters', 'Listen, then pop the letter you hear.'],
  'en-builder': ['Build a Word', 'Put the letters in the empty boxes.'],
  'en-clap': ['Clap Sounds', 'Listen to the sounds. Clap or use the tap button.'],
  'en-blaster': ['Catch Letters', 'Find the next letter to build the word.'],
  'en-runner': ['Run to a Word', 'Pick the gate that matches the sound.', '🔤'],
  'math-add': ['Add Blocks', 'Put the blocks together. How many are there?'],
  'math-sub': ['Take Away Blocks', 'Take some blocks away. How many are left?'],
  'math-mul': ['Make Groups', 'Count how many blocks are in the groups.'],
  'math-tables': ['Times Tables', 'Tap the card to turn it over.'],
  'math-magic': ['Mix Magic', 'Drag things into the bowl.', '🫧'],
  'math-blitz': ['Fast Math', 'Pick the right answer before the time runs out.'],
  'math-runner': ['Run with Numbers', 'Jump and duck. Pick the right number.'],
  'math-snow': ['Catch Snow', 'Catch the right snow number.'],
  'math-rock': ['Smash Rocks', 'Hit the targets and collect gems.', '🪨'],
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
const gameIcon = (act: ActivityItem) => act.id === 'fun-air-drawing' ? '🖌️' : games[act.id]?.[2] ?? act.emoji;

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
      aria-pressed={favorite} onClick={onFavorite}><Heart aria-hidden="true" size={22} fill={favorite ? 'currentColor' : 'none'}/></button>}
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
  canListen?: boolean;
}
export function Playroom({ age, activities, favorites, onFavorite, onStart, onActivity, speak, canListen = true }: PlayroomProps) {
  const byId = new Map(activities.map(activity => [activity.id, activity]));
  const savedGames = favorites.flatMap(id => byId.get(id) ?? []);
  const [phone, setPhone] = useState(phoneScreen?.matches ?? false);
  const [selected, setSelected] = useState<typeof shelves[number]['id']>('letters');
  const shelf = !phone && selected === 'favorites' ? 'letters' : selected;
  const library = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => setPhone(phoneScreen?.matches ?? false);
    phoneScreen?.addEventListener('change', update);
    return () => phoneScreen?.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    // Support existing links from the standalone activities, including Numbers.
    function followLink() {
      const anchor = window.location.hash.slice(1);
      const link = sections.find(section => anchor === 'playroom-' + section.id);
      if (!link && anchor !== 'playroom-favorites') return;
      setSelected(link?.shelf ?? 'favorites');
      requestAnimationFrame(() => {
        if (!library.current) return;
        const scrollToShelf = link ? link.id === link.shelf : phoneScreen?.matches;
        const target = scrollToShelf ? library.current : document.getElementById(anchor);
        target?.scrollIntoView({ block: 'start' });
      });
    }
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, []);

  function activityTile(activity: ActivityItem, color: string) {
    return <Tile key={activity.id} icon={gameIcon(activity)} name={gameName(activity)} color={color}
      favorite={favorites.includes(activity.id)} onFavorite={() => onFavorite(activity.id)} onClick={() => onActivity(activity)} />;
  }

  return <>
    <section className="ps-picks" aria-labelledby="ps-welcome">
      <div className="ps-greeting">
        <Fox/>
        <h1 id="ps-welcome">Pick a <span>game!</span></h1>
        {canListen && <button className="ps-read" type="button" aria-label="Listen"
          onClick={() => speak('Pick a game. Count apples, match letters, or match pictures.')}><Volume2 aria-hidden="true"/></button>}
        <PaperPlane/>
      </div>
      <div className="ps-covers">
        {starters.map(game => <button type="button" className={`ps-cover ps-${firstGames[game].color}`} key={game}
          onClick={() => onStart(game)}>
          <GameArt game={game}/>
          <span aria-hidden="true"><Play size={20} fill="currentColor"/></span>
          {firstGames[game].name}
        </button>)}
      </div>
    </section>
    <ActivityMaker notebook={byId.get('en-writing-notebook')} onActivity={onActivity}/>
    {!phone && savedGames.length > 0 && <section className="ps-category ps-coral" aria-labelledby="playroom-favorites">
      <h2 className="ps-heading" id="playroom-favorites"><Heart aria-hidden="true" fill="#ff9fa1"/>My Favorites</h2>
      <div className="ps-favorites">
        {savedGames.map(activity => <button className="ps-listen" type="button" key={activity.id} onClick={() => onActivity(activity)}>
          <span aria-hidden="true">{gameIcon(activity)}</span>{gameName(activity)}
        </button>)}
      </div>
    </section>}
    <div ref={library} className={phone ? 'ps-library ps-phone-library' : 'ps-library'}>
      <nav className="ps-worlds" aria-label="More to play">
        {shelves.filter(item => phone || item.id !== 'favorites').map(({ id, Icon, color, label }) =>
          <a key={id} className={`ps-${color}`} href={`#playroom-${id}`} aria-current={shelf === id ? 'location' : undefined}
            onClick={event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              setSelected(id);
              window.history.replaceState(window.history.state, '', `#playroom-${id}`);
              requestAnimationFrame(() => library.current?.scrollIntoView({ block: 'start' }));
            }}>
            <Icon aria-hidden="true"/>{label}
          </a>)}
      </nav>
      {shelf === 'favorites' && <section className="ps-category ps-coral" id="playroom-favorites" aria-labelledby="ps-saved-title">
        <h2 className="ps-heading" id="ps-saved-title"><Heart aria-hidden="true" fill="#ff9fa1"/>My Favorites</h2>
        {savedGames.length > 0
          ? <div className="ps-grid">{savedGames.map(activity => activityTile(activity, 'coral'))}</div>
          : <div className="ps-empty-favorites">
              <Fox/>
              <p>Tap the <Heart role="img" aria-label="heart" fill="#ff9fa1"/> on a game to save it here.</p>
            </div>}
      </section>}
      {sections.map(({ id, label, color, shelf: group }) => {
        const ordered = activities.filter(activity => sectionFor(activity) === id)
          .sort((a, b) => Number(b.ages.includes(age)) - Number(a.ages.includes(age)));
        return <section key={id} hidden={group !== shelf} id={`playroom-${id}`} className={`ps-category ps-${color}`} aria-labelledby={`playroom-label-${id}`}>
          <h2 className="ps-heading" id={`playroom-label-${id}`}>{label}</h2>
          <div className="ps-grid">
            {id === 'move-and-play' && <Tile icon="🦖" name="Body AR" color="mint"
              onClick={() => window.location.assign('./body-ar.html')} />}
            {id === 'games' && <Tile icon="🪐" name="Living Room Solar System" color="violet"
              onClick={() => window.location.assign('./ar-lab.html')} />}
            {ordered.map(activity => activityTile(activity, color))}
          </div>
        </section>;
      })}
    </div>
  </>;
}
