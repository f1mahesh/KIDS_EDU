import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { House, Maximize, Minimize, Settings, Volume2, VolumeX } from 'lucide-react';
import { Spark } from './components/SketchbookArt';
import { AiStudio } from './ai/AiStudio';
import { AdaptiveOverlay } from './components/AdaptiveOverlay';
import { ChartsInsightsView } from './components/ChartsInsightsView';
import { CrayonClub } from './components/CrayonClub';
import { LegacyGamesHost } from './components/LegacyGamesHost';
import { LetterTracingGame } from './components/drawing/LetterTracingGame';
import { ColorByNumberGame } from './components/drawing/ColorByNumberGame';
import { PwaSettingsView } from './components/PwaSettingsView';
import { GrownUpAccount } from './components/GrownUpAccount';
import { Dialog as CameraDialog } from './components/CameraSetup';
import { MotionGameGuide, MotionRules } from './components/MotionGameGuide';
import { getMotionGuide, getMotionGuideByView } from './components/motionGuides';
import { canFullscreen, enterFullscreen, exitFullscreen, fullscreenElement } from './components/playFullscreen';
import { usePwaSetup } from './pwa/usePwaSetup';
import { ActivityItem, AgeBandId, HelpTopicData, KidProfile, MotionCameraFacing, getKidApp } from './types/kidapp';
import { clearPlayroomLink, gameName, gamePrompt, Playroom, TilePicture } from './components/Playroom';
import { firstGames, type FirstGame } from './components/starterRounds';
import { StarterGame } from './components/StarterGame';
import './playroom.css';

const TokenTrain = lazy(() => import('./components/token-train/TokenTrain'));
const WritingNotebook = lazy(() => import('./components/drawing/WritingNotebook'));
const GlowStrings = lazy(() => import('./components/glow-strings/GlowStrings'));
const AirDrawing = lazy(() => import('./components/air-drawing/AirDrawing'));
const BoxingBag = lazy(() => import('./components/boxing/BoxingBag'));
const BrickBreaker = lazy(() => import('./components/brick-breaker/BrickBreaker'));

type NavTab = 'home' | 'charts' | 'settings' | 'ai';

const THEME_STORAGE_KEY = 'playspark_glass_theme';
const TRANSPARENCY_STORAGE_KEY = 'playspark_glass_transparency';

const AVATAR_OPTIONS = ['🦁', '🐼', '🦊', '🐸', '🦄', '🤖'];

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [transparencyPct, setTransparencyPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(TRANSPARENCY_STORAGE_KEY));
      return Number.isFinite(saved) && saved >= 10 && saved <= 95 ? saved : 55;
    } catch {
      return 55;
    }
  });
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [legacyView, setLegacyView] = useState('home');
  const [starter, setStarter] = useState<FirstGame | null>(null);
  const [legacyGame, setLegacyGame] = useState<ActivityItem | null>(null);
  const [cameraChoice, setCameraChoice] = useState<ActivityItem | null>(null);
  const [motionInput, setMotionInput] = useState<'touch' | 'camera'>('touch');
  const [simpleStretch, setSimpleStretch] = useState(false);
  const [checkingMotion, setCheckingMotion] = useState(false);
  const [grownupAnswer, setGrownupAnswer] = useState('');
  const [grownupError, setGrownupError] = useState(false);
  const homeFocus = useRef<HTMLButtonElement>(null);
  const appShell = useRef<HTMLDivElement>(null);
  const currentView = useRef('home');
  const ownedFullscreenView = useRef<string | null>(null);
  const [tick, setTick] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);

  // Overlays
  const [profileOpen, setProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftAvatar, setDraftAvatar] = useState('🦁');
  const [draftAge, setDraftAge] = useState<AgeBandId>('4-6');
  const [helpOverlay, setHelpOverlay] = useState<{ topic: string; data?: HelpTopicData } | null>(
    null
  );

  const { pwaStatus, triggerInstallPrompt, checkAndHardRefresh } = usePwaSetup(isDark, {
    id: 'playspark-kids-edu',
    name: 'PlaySpark — Math, English & AR Games',
    shortName: 'PlaySpark',
    description:
      'Interactive 3D Math, K-5 English Phonics, Learning Guides, and AR Camera Motion Games for kids.',
    glyph: '✨',
    accentFrom: '#4F46E5',
    accentMid: '#0EA5E9',
    accentTo: '#10B981'
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);

    const t = Math.min(95, Math.max(10, transparencyPct)) / 100;
    const surfaceAlpha = Math.max(0.08, 0.92 - t * 0.84).toFixed(2);
    const elevatedAlpha = Math.max(0.14, 0.95 - t * 0.81).toFixed(2);
    const capsuleAlpha = Math.max(0.06, 0.82 - t * 0.78).toFixed(2);
    const activeAlpha = Math.max(0.28, 0.9 - t * 0.62).toFixed(2);
    const blurPx = Math.round(28 - t * 16);

    root.style.setProperty(
      '--lg-surface',
      isDark ? `rgba(28, 28, 34, ${surfaceAlpha})` : `rgba(255, 255, 255, ${surfaceAlpha})`
    );
    root.style.setProperty(
      '--lg-surface-elevated',
      isDark ? `rgba(38, 38, 46, ${elevatedAlpha})` : `rgba(255, 255, 255, ${elevatedAlpha})`
    );
    root.style.setProperty(
      '--lg-capsule-bg',
      isDark ? `rgba(22, 24, 34, ${capsuleAlpha})` : `rgba(255, 255, 255, ${capsuleAlpha})`
    );
    root.style.setProperty(
      '--lg-active-bg',
      isDark ? `rgba(99, 102, 241, ${activeAlpha})` : `rgba(79, 70, 229, ${activeAlpha})`
    );
    root.style.setProperty('--lg-blur', `${blurPx}px`);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
      localStorage.setItem(TRANSPARENCY_STORAGE_KEY, String(transparencyPct));
    } catch {
      // ignore storage errors
    }
  }, [isDark, transparencyPct]);

  const syncFromBridge = useCallback(() => {
    const app = getKidApp();
    if (!app) return;
    setMuted(app.AudioEngine.isMuted());
    setVoiceOn(app.AudioEngine.isVoiceOn());
    setTick((t) => t + 1);
  }, []);

  const openMotionGuide = useCallback((activity: ActivityItem) => {
    setGrownupAnswer('');
    setGrownupError(false);
    setCheckingMotion(false);
    setCameraChoice(activity);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const initBridge = () => {
      const app = getKidApp();
      if (cancelled) return;
      if (!app || typeof app.boot !== 'function') {
        retry = setTimeout(initBridge, 40);
        return;
      }
      app.boot();
      syncFromBridge();
    };

    initBridge();

    const onReady = () => initBridge();
    const onStateChange = () => syncFromBridge();
    const onStorageChange = () => syncFromBridge();
    const onViewChange = (e: Event) => {
      const detail = (e as CustomEvent<{ view: string; inGameplay: boolean }>).detail;
      if (!detail) return;
      currentView.current = detail.view;
      if (ownedFullscreenView.current && ownedFullscreenView.current !== detail.view) {
        ownedFullscreenView.current = null;
        if (fullscreenElement() === appShell.current) exitFullscreen();
      }
      setHelpOverlay(null);
      setLegacyView(detail.view);
      if (detail.view === 'home') {
        setActiveTab('home');
        setLegacyGame(null);
        window.scrollTo(0, 0);
        requestAnimationFrame(() => homeFocus.current?.focus({ preventScroll: true }));
      } else if (detail.view === 'trophies') {
        setActiveTab('charts');
      }
    };
    const onHelp = (e: Event) => {
      const detail = (e as CustomEvent<{ topic: string; data: HelpTopicData }>).detail;
      if (detail) setHelpOverlay(detail);
    };
    const onHelpClose = () => setHelpOverlay(null);
    const onMotionGuide = (event: Event) => {
      const activity = (event as CustomEvent<ActivityItem>).detail;
      if (!activity || !getMotionGuide(activity.id)) return;
      event.preventDefault();
      openMotionGuide(activity);
    };

    window.addEventListener('kidapp:ready', onReady);
    window.addEventListener('kidapp:state-change', onStateChange);
    window.addEventListener('kidapp:storage-change', onStorageChange);
    window.addEventListener('kidapp:view-change', onViewChange);
    window.addEventListener('kidapp:help', onHelp);
    window.addEventListener('kidapp:help-close', onHelpClose);
    window.addEventListener('kidapp:motion-guide', onMotionGuide);

    return () => {
      cancelled = true;
      clearTimeout(retry);
      window.removeEventListener('kidapp:ready', onReady);
      window.removeEventListener('kidapp:state-change', onStateChange);
      window.removeEventListener('kidapp:storage-change', onStorageChange);
      window.removeEventListener('kidapp:view-change', onViewChange);
      window.removeEventListener('kidapp:help', onHelp);
      window.removeEventListener('kidapp:help-close', onHelpClose);
      window.removeEventListener('kidapp:motion-guide', onMotionGuide);
    };
  }, [openMotionGuide, syncFromBridge]);

  const app = getKidApp();
  const bridge = app?.bridge;
  const profile: KidProfile = bridge?.profileStore.profile ?? {
    name: '',
    avatar: '🦁',
    ageBand: '4-6',
    stars: 0,
    hearts: 0,
    solved: 0,
    bestStreak: 0,
    arcadeBest: 0,
    rockBest: 0,
    favorites: [],
    recent: [],
    puzzleCompleted: [],
    treasures: { stone: 0, bronze: 0, gold: 0, jewel: 0, diamond: 0 },
    stats: {
      add: { attempts: 0, correct: 0, hints: 0 },
      sub: { attempts: 0, correct: 0, hints: 0 },
      mul: { attempts: 0, correct: 0, hints: 0 },
      en: { attempts: 0, correct: 0, hints: 0 }
    }
  };
  const activities = app?.ACTIVITIES ?? [];
  const ageBands = app?.AGE_BANDS ?? [];
  const savedProfiles = Object.entries(bridge?.profileStore.store.profiles ?? {}).filter(
    ([, p]) => p.name
  );

  // Force re-read when tick increments
  void tick;

  const isLegacyActive = legacyView !== 'home' && legacyView !== 'trophies';
  const isTokenTrain = legacyView === 'en-token-train';
  const isNotebook = legacyView === 'en-writing-notebook';
  const isCrayonClub = legacyView === 'fun-crayon-club';
  const MotionCanvas = legacyView === 'fun-glow-strings' ? GlowStrings
    : legacyView === 'fun-air-drawing' ? AirDrawing
    : legacyView === 'fun-boxing' ? BoxingBag
    : legacyView === 'fun-brick-breaker' ? BrickBreaker : null;
  const DrawingGame = legacyView === 'en-precision-trace' ? LetterTracingGame
    : legacyView === 'fun-color-by-number' ? ColorByNumberGame : null;
  const showLegacyHost = isLegacyActive && !DrawingGame && !isTokenTrain && !isNotebook && !MotionCanvas && !isCrayonClub;

  const openProfileModal = () => {
    setDraftName(profile.name || '');
    setDraftAvatar(profile.avatar || '🦁');
    setDraftAge(profile.ageBand || '4-6');
    setProfileOpen(true);
  };

  const handleSaveProfile = () => {
    if (!bridge) return;
    bridge.profileStore.saveNameAndAvatar(draftName, draftAvatar, draftAge);
    app?.AudioEngine.pop();
    setProfileOpen(false);
    syncFromBridge();
  };

  const speak = (line: string) => app?.AudioEngine.speak(line, 'gentle');
  const awardStar = () => {
    if (bridge) {
      const currentProfile = bridge.profileStore.profile;
      bridge.profileStore.save({ ...currentProfile, stars: currentProfile.stars + 1 });
    }
    syncFromBridge();
  };

  const switchToTab = (tab: NavTab) => {
    app?.AudioEngine.stopSpeech();
    setStarter(null);
    setLegacyGame(null);
    bridge?.goHome();
    setActiveTab(tab);
    window.scrollTo(0, 0);
    if (tab === 'home') requestAnimationFrame(() => homeFocus.current?.focus({ preventScroll: true }));
  };

  const startStarter = (game: FirstGame) => {
    setStarter(game);
    app?.AudioEngine.pop();
    speak(firstGames[game].prompt);
    window.scrollTo(0, 0);
  };

  const fillScreen = (view: string) => {
    const target = appShell.current;
    if (!target || fullscreenElement()) return;
    void enterFullscreen(target).then(() => {
      if (currentView.current === view) ownedFullscreenView.current = view;
      else if (fullscreenElement() === target) exitFullscreen();
    }).catch(() => {
      // The fixed play surface still fills the available browser viewport.
    });
  };

  const startLegacy = (activity: ActivityItem, input?: 'camera' | 'touch') => {
    if (!bridge) return;
    setLegacyGame(activity);
    // Unlock live notes during the play gesture, before the camera starts.
    if (activity.id === 'fun-glow-strings' && !simpleStretch) app?.AudioEngine.getContext();
    setMotionInput(input ?? 'touch');
    const quick = activity.style === 'touch' && (activity.action === 'start-setup' || profile.ageBand === '4-6');
    window.scrollTo(0, 0);
    bridge.launchActivity(activity.id, quick, input);
    const guide = input && getMotionGuide(activity.id);
    if (guide && (guide.view !== 'funRacer' || input === 'camera')) fillScreen(guide.view);
    // Let games with their own opening narration keep the floor.
    if (!input && !['fun-story', 'en-builder', 'math-blitz', 'en-token-train'].includes(activity.id) &&
      !(quick && activity.action === 'start-setup') && activity.style === 'touch') {
      speak(gamePrompt(activity));
    }
  };

  const pickActivity = (activity: ActivityItem) => {
    if (getMotionGuide(activity.id)) {
      openMotionGuide(activity);
      return;
    }
    startLegacy(activity);
  };

  const toggleSound = () => {
    app?.AudioEngine.toggleMute();
    if (app?.AudioEngine.isMuted()) app.AudioEngine.stopSpeech();
    bridge?.syncStoryMute();
    syncFromBridge();
  };
  const toggleVoice = () => {
    app?.AudioEngine.toggleVoice();
    syncFromBridge();
  };

  const showPlayroom = activeTab === 'home' && !starter && !isLegacyActive;
  const showBack = !showPlayroom;
  const activeGuide = getMotionGuideByView(legacyView);
  const selectedGuide = cameraChoice && getMotionGuide(cameraChoice.id);
  const fullscreen = Boolean(activeGuide);
  const inGameRules = activeGuide && activeGuide.help === helpOverlay?.topic ? activeGuide : undefined;

  useEffect(() => {
    // Returning from a game should show the top of Home, even if the maker was open.
    if (!showPlayroom && !isNotebook) clearPlayroomLink();
  }, [showPlayroom, isNotebook]);

  // Notebook and motion games own their full-screen surfaces and controls.
  const showExpand = !fullscreen && !isNotebook && (isLegacyActive || Boolean(starter));
  const toggleExpand = () => {
    const root = appShell.current;
    if (!root) return;
    setExpanded(!expanded);
    if (expanded) {
      if (fullscreenElement() === root) exitFullscreen();
    } else if (canFullscreen() && !fullscreenElement()) {
      // The in-window layout also works when the browser declines native full screen.
      void enterFullscreen(root).catch(() => {});
    }
  };

  useEffect(() => {
    if (!showExpand) {
      setExpanded(false);
      return;
    }
    const root = appShell.current;
    const sync = () => {
      if (!fullscreenElement()) setExpanded(false);
      else if (fullscreenElement() === root && !root?.classList.contains('ps-expanded')) exitFullscreen();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !fullscreenElement()) setExpanded(false);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('keydown', escape);
      if (fullscreenElement() === root && !getMotionGuideByView(currentView.current)) exitFullscreen();
    };
  }, [showExpand]);

  useEffect(() => {
    document.body.classList.toggle('motion-rules-open', Boolean(inGameRules || (cameraChoice && activeGuide)));
    return () => document.body.classList.remove('motion-rules-open');
  }, [activeGuide, cameraChoice, inGameRules]);

  const hearRules = (guide: NonNullable<typeof activeGuide>) => {
    speak([guide.goal, guide.touch, ...guide.rules].join(' '));
  };

  const closeMotionGuide = () => {
    app?.AudioEngine.stopSpeech();
    setCameraChoice(null);
  };

  const closeHelp = () => {
    if (inGameRules) app?.AudioEngine.stopSpeech();
    setHelpOverlay(null);
  };

  const startMotion = (input: 'camera' | 'touch', facing?: MotionCameraFacing) => {
    if (!cameraChoice) return;
    if (input === 'camera' && grownupAnswer.trim() !== '9') {
      setGrownupError(true);
      return;
    }
    if (app && input === 'camera' && facing) app.motionCameraFacing = facing;
    closeMotionGuide();
    startLegacy(cameraChoice, input);
  };

  return (
    <div ref={appShell} className={`ps-app ${showPlayroom ? 'ps-home' : ''} ${showExpand && expanded ? 'ps-expanded' : ''} ${isDark ? 'ps-night' : ''} ${fullscreen ? 'ps-fullscreen' : ''} ${isCrayonClub ? 'ps-club' : ''}`}>
      <div id="confetti-layer" aria-hidden="true" />
      {!fullscreen && <header className="ps-top">
        <div className="ps-top-inner">
          <button ref={homeFocus} type="button" className={showBack ? 'ps-control ps-home-button' : 'ps-brand'} onClick={() => switchToTab('home')} aria-label={showBack ? 'Back to Playroom' : 'PlaySpark Home'}>
            {showBack ? <><House aria-hidden="true"/>Home</> : <><Spark/><span>Play<b>Spark</b></span></>}
          </button>
          <div className="ps-top-actions">
            {showPlayroom && profile.stars > 0 && <span className="ps-stars" aria-label={`${profile.stars} stars`}>⭐ {profile.stars}</span>}
            {showExpand && <button type="button" className="ps-control ps-expand"
              aria-label={expanded ? 'Exit full screen' : 'Enter full screen'} onClick={toggleExpand}>
              {expanded ? <Minimize aria-hidden="true"/> : <Maximize aria-hidden="true"/>}
              <span>{expanded ? 'Exit full screen' : 'Full screen'}</span>
            </button>}
            {!isCrayonClub && <button type="button" className="ps-control ps-sound" onClick={toggleSound} aria-label="Mute sound" aria-pressed={muted}>
              {muted ? <VolumeX aria-hidden="true"/> : <Volume2 aria-hidden="true"/>}
              <span className="ps-sound-label" aria-hidden="true">{muted ? 'Sound off' : 'Sound on'}</span>
            </button>}
            {showPlayroom && <button type="button" className="ps-control ps-grown" onClick={() => switchToTab('settings')} aria-label="Grown-up settings">
              <Settings aria-hidden="true"/><span className="ps-grown-label">Grown-ups</span>
            </button>}
          </div>
        </div>
      </header>}

      <main className={`ps-content ${isLegacyActive ? 'ps-legacy' : ''}`}>
        {showPlayroom && <Playroom age={profile.ageBand} activities={activities} favorites={profile.favorites} onFavorite={(id) => {
          bridge?.profileStore.toggleFavorite(id);
          syncFromBridge();
        }}
          onStart={startStarter} onActivity={pickActivity} speak={speak} canListen={!muted && voiceOn} />}
        {starter && <StarterGame key={starter} game={starter} speak={speak} canListen={!muted && voiceOn}
          sound={(correct) => correct ? app?.AudioEngine.correct() : app?.AudioEngine.pop()}
          onWin={awardStar} />}
        {DrawingGame && <DrawingGame speak={speak} onWin={awardStar} onCorrect={() => app?.AudioEngine.correct()} />}
        {isCrayonClub && <CrayonClub />}
        {isTokenTrain && <Suspense fallback={<p role="status">Opening Token Train…</p>}>
          <TokenTrain speak={speak} onWin={awardStar} onCorrect={() => app?.AudioEngine.correct()} />
        </Suspense>}
        {isNotebook && bridge && <Suspense fallback={<p role="status">Opening Writing Notebook…</p>}>
          <WritingNotebook key={bridge.profileStore.store.activeId} profileId={bridge.profileStore.store.activeId}
            speak={speak} voiceOn={voiceOn} />
        </Suspense>}
        {MotionCanvas && app && <Suspense fallback={<p role="status">Opening {legacyGame?.title}…</p>}>
          <MotionCanvas camera={motionInput === 'camera'} muted={muted} onSound={toggleSound} onHome={() => switchToTab('home')}
            simpleStretch={simpleStretch} onSimpleStretch={setSimpleStretch}
            onFullscreen={() => fullscreenElement() ? exitFullscreen() : fillScreen(legacyView)}
            onHelp={() => setHelpOverlay({ topic: legacyView })}
            onTouch={() => setMotionInput('touch')}
            onCamera={() => {
              openMotionGuide(app.ACTIVITY_BY_ID[legacyView]);
              setCheckingMotion(true);
            }} />
        </Suspense>}
        {showLegacyHost && !fullscreen && legacyGame && <div className="ps-coach">
          <span className="ps-coach-icon" aria-hidden="true">{legacyGame.emoji}</span>
          <div><p>{gameName(legacyGame)}</p><small>{gamePrompt(legacyGame)}</small></div>
          {!muted && voiceOn && <button type="button" className="ps-read" aria-label="Hear how to play"
            onClick={() => speak(gamePrompt(legacyGame))}><Volume2 aria-hidden="true"/></button>}
        </div>}
        {legacyGame?.action === 'start-setup' && legacyView === 'play' && <button type="button"
          className="ps-listen ps-game-options" onClick={() => bridge?.launchActivity(legacyGame.id)}>
          ⚙ Game options
        </button>}
        {activeTab === 'settings' && !isLegacyActive && <section className="ps-adults">
          <h1 className="ps-room-title">Grown-ups</h1>
          <GrownUpAccount />
          <p>Choose an age, manage profiles, or see what your child has played.</p>
          <div className="ps-adult-actions">
            <button type="button" className="ps-listen" onClick={openProfileModal}>👤 Profile & age</button>
            <button type="button" className="ps-listen" onClick={() => switchToTab('charts')}>⭐ Progress</button>
            <button type="button" className="ps-listen" onClick={toggleVoice} aria-label="Read-aloud voice" aria-pressed={voiceOn}>🗣️ Voice {voiceOn ? 'on' : 'off'}</button>
            <button type="button" className="ps-listen" onClick={() => switchToTab('ai')}>✦ AI Studio</button>
            <button type="button" className="ps-listen" onClick={() => bridge?.openLearn('math')}>📘 Math guides</button>
            <button type="button" className="ps-listen" onClick={() => bridge?.openLearn('english')}>📕 Letter guides</button>
          </div>
          {app?.Vocabulary && <label className="ps-vocabulary-category">Practice words
            <select value={app.Vocabulary.getCategory()} onChange={(event) => {
              app.Vocabulary.setCategory(event.target.value);
              syncFromBridge();
            }}>
              {app.Vocabulary.categories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>}
          <PwaSettingsView pwaStatus={pwaStatus} onTriggerInstall={triggerInstallPrompt} onCheckAndHardRefresh={checkAndHardRefresh}
            isDark={isDark} onToggleTheme={() => setIsDark(!isDark)} transparencyPct={transparencyPct}
            onChangeTransparency={setTransparencyPct} profile={profile} onStoreUpdated={syncFromBridge} />
        </section>}
        {activeTab === 'ai' && !isLegacyActive && <AiStudio />}
        {activeTab === 'charts' && !isLegacyActive && <ChartsInsightsView profile={profile} onOpenProfileModal={openProfileModal}
          onPracticeTopic={(key) => { if (key === 'en') bridge?.openWorld('english'); else bridge?.launchActivity(`math-${key}`); }} />}
        <LegacyGamesHost visible={showLegacyHost} />
      </main>

      {cameraChoice && selectedGuide && <CameraDialog key={cameraChoice.id} onClose={closeMotionGuide} label={gameName(cameraChoice)}>
        <TilePicture id={cameraChoice.id}/>
        <section><h2>{gameName(cameraChoice)}</h2>
          <MotionGameGuide activity={cameraChoice} guide={selectedGuide}
            simpleStretch={simpleStretch} onSimpleStretch={setSimpleStretch}
            checking={checkingMotion} answer={grownupAnswer} error={grownupError}
            onCheck={() => setCheckingMotion(true)}
            onAnswer={(answer) => { setGrownupAnswer(answer); setGrownupError(false); }}
            onListen={() => hearRules(selectedGuide)}
            initialFacing={app?.motionCameraFacing ?? 'user'}
            onPlayCamera={(facing) => startMotion('camera', facing)} onPlayTouch={() => startMotion('touch')} />
        </section>
      </CameraDialog>}
      {/* ADAPTIVE OVERLAY: KID NAME, AGE & AVATAR PICKER */}
      <AdaptiveOverlay
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Profile & age"

      >
        <div className="flex flex-col gap-4">
          <p className="text-xs opacity-75">
            We save your stars, scores, and progress report right on this device.
          </p>

          <div>
            <label htmlFor="react-kid-name" className="mb-1 block text-xs font-extrabold">
              Kid&apos;s Name
            </label>
            <input
              id="react-kid-name"
              type="text"
              maxLength={20}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveProfile();
              }}
              placeholder="Enter name (e.g. Maya)"
              className="min-h-[48px] w-full rounded-2xl border border-slate-400/35 bg-white/70 px-3.5 text-sm font-bold outline-none focus:border-indigo-500 dark:bg-black/25"
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-extrabold">
              Age Stage (Tailors Games For You)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ageBands.map((band) => {
                const active = draftAge === band.id;
                return (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => setDraftAge(band.id)}
                    className={`min-h-[54px] rounded-2xl border p-2 text-center text-xs font-extrabold transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/20'
                        : 'border-slate-400/25 bg-black/5 dark:bg-white/5'
                    }`}
                  >
                    <div>
                      {band.emoji} {band.short}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-extrabold">Pick Your Buddy</div>
            <div className="grid grid-cols-6 gap-2">
              {AVATAR_OPTIONS.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setDraftAvatar(av)}
                  className={`flex min-h-[48px] items-center justify-center rounded-2xl border text-2xl transition ${
                    draftAvatar === av
                      ? 'border-indigo-500 bg-indigo-500/20 scale-105'
                      : 'border-slate-400/25 bg-black/5 dark:bg-white/5'
                  }`}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          {savedProfiles.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-extrabold">Switch Saved Profile</div>
              <div className="flex flex-wrap gap-2">
                {savedProfiles.map(([id, p]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      bridge?.profileStore.switchProfile(id);
                      setProfileOpen(false);
                      syncFromBridge();
                    }}
                    className="liquid-glass min-h-[44px] rounded-full px-3 text-xs font-bold"
                  >
                    {p.avatar || '🦁'} {p.name} ({p.stars}⭐)
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveProfile}
            className="min-h-[48px] w-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 active:scale-[0.98]"
          >
            Save profile
          </button>
        </div>
      </AdaptiveOverlay>

      {/* ADAPTIVE OVERLAY: CONTEXTUAL HELP */}
      <AdaptiveOverlay
        open={Boolean(helpOverlay)}
        onClose={closeHelp}
        title={inGameRules ? 'Rules and controls' : helpOverlay?.data?.title ?? '❓ Quick Help'}

      >
        {inGameRules ? (
          <div className="ps-motion-guide">
            <MotionRules guide={inGameRules} />
            <div className="ps-motion-actions">
              <button type="button" className="ps-motion-primary" onClick={closeHelp}>Keep playing</button>
              <button type="button" className="ps-listen" onClick={() => hearRules(inGameRules)}>Hear rules</button>
              <button type="button" className="ps-listen" onClick={toggleSound} aria-label="Game sound" aria-pressed={!muted}>
                {muted ? 'Sound off' : 'Sound on'}
              </button>
            </div>
          </div>
        ) : helpOverlay?.data && (
          <div className="flex flex-col gap-4">
            <div
              className="text-sm leading-relaxed [&_li]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: helpOverlay.data.body }}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setHelpOverlay(null);
                  bridge?.openLearn('math');
                }}
                className="liquid-glass min-h-[48px] rounded-full px-4 text-xs font-bold"
              >
                📚 Open Learning Guides
              </button>
              <button
                type="button"
                onClick={() => setHelpOverlay(null)}
                className="min-h-[48px] rounded-full bg-indigo-600 px-5 text-xs font-extrabold text-white"
              >
                Got It!
              </button>
            </div>
          </div>
        )}
      </AdaptiveOverlay>
    </div>
  );
}
