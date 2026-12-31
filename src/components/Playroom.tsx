import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, Check, Compass, Heart, Palette, Play, Rabbit, Volume2 } from 'lucide-react';
import type { ActivityItem, AgeBandId } from '../types/kidapp';
import { getMotionGuide } from './motionGuides';
import { Fox, GameArt, PaperPlane } from './SketchbookArt';
import { firstGames, type FirstGame } from './starterRounds';
import { FavoriteTile } from './FavoriteTile';
import { activities as bodyActivities, bodyFavoriteId, rooftop, stepPiano, type BodyActivity } from '../body-ar/activities';

const BodyTile = lazy(() => import('../body-ar/BodyAR').then(module => ({ default: module.BodyTile })));
const BodyAR = lazy(() => import('../body-ar/BodyAR').then(module => ({ default: module.BodyAR })));
const rooftopCatalogId = bodyFavoriteId(rooftop);
const rooftopLink = '#playroom-rooftop';
const pianoCatalogId = bodyFavoriteId(stepPiano);
const pianoLink = '#playroom-step-piano';

const shelves = [
  { id: 'letters', label: 'Learn', Icon: BookOpen, color: 'violet' },
  { id: 'create', label: 'Create', Icon: Palette, color: 'coral' },
  { id: 'move-and-play', label: 'Move', Icon: Rabbit, color: 'mint' },
  { id: 'games', label: 'Explore', Icon: Compass, color: 'sky' },
  { id: 'favorites', label: 'Favorites', Icon: Heart, color: 'gold' }
] as const;

const sections = [
  { id: 'letters', label: 'Letters', shelf: 'letters', color: 'violet' },
  { id: 'numbers', label: 'Numbers', shelf: 'letters', color: 'mint' },
  { id: 'create', label: 'Art & writing', shelf: 'create', color: 'coral' },
  { id: 'move-and-play', label: 'Move & Play', shelf: 'move-and-play', color: 'mint' },
  { id: 'move-and-learn', label: 'Move & Learn', shelf: 'move-and-play', color: 'violet' },
  { id: 'games', label: 'Games & discoveries', shelf: 'games', color: 'sky' }
] as const;

const scrollSections = [...sections, { id: 'favorites', shelf: 'favorites' }] as const;

function sectionFor(activity: ActivityItem) {
  // The old catalog ID still resolves saved favorites. Body AR owns the game tile.
  if (activity.id === rooftopCatalogId || activity.id === pianoCatalogId) return 'body-ar';
  if (['en-writing-notebook', 'fun-crayon-club', 'fun-color-by-number', 'fun-air-drawing'].includes(activity.id)) return 'create';
  if (['fun-jungle-explorer', 'fun-space-explorer', 'fun-birds', 'fun-snake'].includes(activity.id)) return 'games';
  if (getMotionGuide(activity.id)) return activity.category === 'fun' ? 'move-and-play' : 'move-and-learn';
  return activity.category === 'english' ? 'letters' : activity.category === 'math' ? 'numbers' : 'games';
}

const starters: FirstGame[] = ['count', 'letters', 'match'];

const worksheetTiles = [
  { id: 'picture-creation', title: 'Picture Creation', description: 'Colouring pages, drawing activities, and comics' },
  { id: 'puzzles-school-practice', title: 'Puzzles & School Practice', description: 'Mazes, word puzzles, maths, and more' },
  { id: 'school-project-ideas', title: 'School Project Ideas', description: 'Find a project to build, test, or present' },
  { id: 'story-studio', title: 'Story Studio', description: 'Write stories, poems, and sing-along songs' }
];

export function TilePicture({ id }: { id: string }) {
  const src = new URL(`../previews/${id}.webp`, import.meta.url).href;
  return <img className="ps-tile-picture" src={src} alt="" width={640} height={376} loading="lazy" />;
}

const makerId = 'playroom-worksheets';
const moveLink = '#playroom-move-and-play';

function scrollToSection(anchor: string, behavior: ScrollBehavior = 'auto', focus = false) {
  const target = document.getElementById(anchor);
  if (focus) target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start', behavior });
}

export function clearPlayroomLink() {
  const hash = window.location.hash;
  if (hash === rooftopLink || hash === pianoLink || hash === '#' + makerId || scrollSections.some(section => hash === '#playroom-' + section.id)) {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }
}

function ActivityMaker({renderTile}: {renderTile: (id: string) => ReactNode}) {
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
    <div className="ps-grid ps-worksheet-grid" id="ps-maker-tools" hidden={!open}>
      {worksheetTiles.map(tool => renderTile(tool.id))}
    </div>
  </section>;
}

const games: Record<string, [string, string]> = {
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
  'math-magic': ['Mix Magic', 'Drag things into the bowl.'],
  'math-blitz': ['Fast Math', 'Pick the right answer before the time runs out.'],
  'math-runner': ['Run with Numbers', 'Jump and duck. Pick the right number.'],
  'math-snow': ['Catch Snow', 'Catch the right snow number.'],
  'math-rock': ['Smash Rocks', 'Hit the targets and collect gems.'],
  'math-squirrel': ['Help the Squirrel', 'Connect the bridge and solve a number puzzle.'],
  'fun-puzzle': ['Jigsaw Puzzle', 'Move the pieces onto the picture.'],
  'fun-racer': ['Race Cars', 'Steer around traffic and race to the finish.'],
  'fun-jungle-explorer': ['Jungle Explorer', 'Find rainforest animals and take their pictures.'],
  'fun-space-explorer': ['Space Explorer', 'Fly a spaceship and visit the planets.'],
  'fun-birds': ['Bird Photo Safari', 'Take pictures of birds with the matching symbol.'],
  'fun-snake': ['3D Snake', 'Move to collect food. Stay away from the edges.'],
  'fun-snake-2d': ['Snake & Train', 'Go toward the food. Stay away from the edges.'],
  'fun-story': ['Ganesha Story', 'Listen to the story. Tap the arrow for the next page.']
};
export const gameName = (act: ActivityItem) => games[act.id]?.[0] ?? act.title;
export const gamePrompt = (act: ActivityItem) => games[act.id]?.[1] ?? act.shortDesc;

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

  const [activeShelf, setActiveShelf] = useState<typeof shelves[number]['id']>('letters');
  const [selectedBody, selectBody] = useState<Exclude<BodyActivity, {href:string}>>();
  const bodyTrigger = useRef<HTMLElement|null>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const room = content.current!;
    const header = room.closest('.ps-app')?.querySelector('.ps-top');
    let frame = 0;
    function trackScroll() {
      frame = 0;
      const activationLine = (header?.getBoundingClientRect().bottom ?? 0) + 22;
      let current: typeof shelves[number]['id'] = 'letters';
      for (const { id, shelf } of scrollSections) {
        const section = document.getElementById(`playroom-${id}`);
        if (!section || section.getBoundingClientRect().top > activationLine) break;
        current = shelf;
      }
      setActiveShelf(current);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(trackScroll);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(room);
    if (header) observer.observe(header);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    function followLink() {
      const rooftopRequested = window.location.hash === rooftopLink;
      const pianoRequested = window.location.hash === pianoLink;
      const anchor = rooftopRequested || pianoRequested ? moveLink.slice(1) : window.location.hash.slice(1);
      if (!scrollSections.some(section => anchor === 'playroom-' + section.id)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        scrollToSection(anchor);
        if (rooftopRequested || pianoRequested) {
          window.history.replaceState(window.history.state, '', moveLink);
          selectBody(rooftopRequested ? rooftop : stepPiano);
        }
      });
    }
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => {
      window.removeEventListener('hashchange', followLink);
      cancelAnimationFrame(frame);
    };
  }, []);

  function renderTile(id: string) {
    const favorite = favorites.includes(id);
    const onToggle = () => onFavorite(id);
    const body = bodyActivities.find(activity => bodyFavoriteId(activity) === id);
    if (body) return <Suspense key={id} fallback={null}>
      <BodyTile activity={body} favorite={favorite} onFavorite={onToggle}
        onOpen={(activity, trigger) => { bodyTrigger.current = trigger; selectBody(activity); }}/>
    </Suspense>;

    const starter = starters.find(game => id === 'starter-' + game);
    if (starter) {
      const {name, color} = firstGames[starter];
      return <FavoriteTile key={id} name={name} favorite={favorite} onFavorite={onToggle}>
        <button type="button" className={'ps-tile ps-cover ps-' + color} onClick={() => onStart(starter)}>
          <GameArt game={starter}/><Play aria-hidden="true" size={20} fill="currentColor"/>{name}
        </button>
      </FavoriteTile>;
    }

    const tool = worksheetTiles.find(tile => tile.id === id);
    const activity = byId.get(id);
    const name = tool?.title ?? (id === 'ar-lab' ? 'Living Room Solar System' : activity && gameName(activity));
    if (!name) return null;
    const label = <><TilePicture id={id}/><span className="ps-tile-label">{name}{tool && <small>{tool.description}</small>}</span></>;
    return <FavoriteTile key={id} name={name} favorite={favorite} onFavorite={onToggle}>
      {tool || id === 'ar-lab'
        ? <a className={tool ? 'ps-worksheet-tile ps-tile' : 'ps-tile'} href={id === 'ar-lab' ? './ar-lab.html#play' : './' + id + '.html'}>{label}</a>
        : <button className="ps-tile" data-id={id} type="button" onClick={() => onActivity(activity!)}>{label}</button>}
    </FavoriteTile>;
  }

  const savedGames = favorites.map(renderTile).filter(Boolean);
  return <div className="ps-library">
    <nav className="ps-worlds" aria-label="More to play">
      {shelves.map(({ id, Icon, color, label }) =>
        <a key={id} className={`ps-${color}`} href={`#playroom-${id}`} aria-current={activeShelf === id ? 'location' : undefined}
          onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            const anchor = `playroom-${id}`;
            window.history.replaceState(window.history.state, '', `#${anchor}`);
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            scrollToSection(anchor, reducedMotion ? 'auto' : 'smooth', event.detail === 0);
          }}>
          <span className="ps-nav-icon" aria-hidden="true"><Icon/></span>
          <span>{label}</span>
          {activeShelf === id && <span className="ps-nav-check" aria-hidden="true"><Check/></span>}
        </a>)}
    </nav>
    <div className="ps-library-content" ref={content}>
      <section className="ps-picks" aria-labelledby="ps-welcome">
        <div className="ps-greeting">
          <Fox/>
          <h1 id="ps-welcome">Pick a <span>game!</span></h1>
          {canListen && <button className="ps-read" type="button" aria-label="Listen"
            onClick={() => speak('Pick a game. Count apples, match letters, or match pictures.')}><Volume2 aria-hidden="true"/></button>}
          <PaperPlane/>
        </div>
        <div className="ps-covers">
          {starters.map(game => renderTile('starter-' + game))}
        </div>
      </section>
      <ActivityMaker renderTile={renderTile}/>
      {sections.map(({ id, label, color }) => {
        const ordered = activities.filter(activity => sectionFor(activity) === id)
          .sort((a, b) => Number(b.ages.includes(age)) - Number(a.ages.includes(age)));
        return <section key={id} tabIndex={-1} id={`playroom-${id}`}
          className={`ps-category ps-${color}`} aria-labelledby={`playroom-label-${id}`}>
          <h2 className="ps-heading" id={`playroom-label-${id}`}>{label}</h2>
          {id === 'move-and-play' && <>
            <Suspense fallback={<p role="status">Loading Body AR games…</p>}>
              <BodyAR selected={selectedBody} select={selectBody} rememberTrigger={bodyTrigger}
                favorites={favorites} onFavorite={onFavorite}/>
            </Suspense>
            <h3 className="ps-movement-heading">More movement games</h3>
          </>}
          <div className="ps-grid">
            {id === 'games' && renderTile('ar-lab')}
            {ordered.map(activity => renderTile(activity.id))}
          </div>
        </section>;
      })}
      <section className="ps-category ps-coral ps-favorites-section" id="playroom-favorites" tabIndex={-1} aria-labelledby="ps-saved-title">
        <h2 className="ps-heading" id="ps-saved-title"><Heart aria-hidden="true" fill="#ff9fa1"/>My Favorites</h2>
        {savedGames.length > 0
          ? <div className="ps-grid">{savedGames}</div>
          : <div className="ps-empty-favorites">
              <Fox/>
              <p>Tap the <Heart role="img" aria-label="heart" fill="#ff9fa1"/> on a game to save it here.</p>
            </div>}
      </section>
    </div>
  </div>;
}
