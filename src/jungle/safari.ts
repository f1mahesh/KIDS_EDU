import { animals, asset, stopDistance } from './animals';
import { SafariCamera } from './camera';
import { Forest } from './forest';
import type { SafariHost, SafariProfileStore } from './register';
import './safari.css';

type Recording = { file: string; author: string; source: string; license: string; licenseUrl: string; edits: string };
type Phase = 'walk' | 'search' | 'found' | 'complete';

class Calls {
  private pan?: StereoPannerNode;
  private audio?: HTMLAudioElement;
  private source?: AudioBufferSourceNode;
  private gain?: GainNode;
  private pending?: AbortController;
  private ambience?: HTMLAudioElement;
  private ambiencePan?: StereoPannerNode;
  private ambienceGain?: GainNode;
  private bearing = 0;

  constructor(private context?: AudioContext) {}

  unlock() {
    try {
      this.context ??= new AudioContext();
      void this.context.resume().catch(() => {});
    } catch {
      // Play in mono through the audio element when Web Audio is unavailable.
    }
  }

  background(enabled: boolean) {
    if (!enabled) {
      this.ambience?.pause();
      return;
    }
    const context = this.context;
    if (!context || context.state === 'closed') return;
    if (!this.ambience) {
      const ambience = new Audio(asset('rainforest-ambience.mp3'));
      ambience.loop = true;
      const source = context.createMediaElementSource(ambience);
      const gain = context.createGain();
      gain.gain.value = .17;
      if (typeof context.createStereoPanner === 'function') {
        this.ambiencePan = context.createStereoPanner();
        source.connect(this.ambiencePan).connect(gain);
      } else source.connect(gain);
      gain.connect(context.destination);
      this.ambienceGain = gain;
      this.ambience = ambience;
    }
    if (this.ambience.paused) void this.ambience.play().catch(() => {});
  }

  ambienceDirection(look: number) {
    if (this.context && this.ambiencePan) {
      this.ambiencePan.pan.setTargetAtTime(Math.sin(-look) * .32, this.context.currentTime, .25);
    }
  }

  play(file: string, direction: number) {
    this.stop();
    this.bearing = direction;
    const context = this.context;
    if (!context || context.state === 'closed') {
      this.playInMono(file);
      return;
    }
    const request = new AbortController();
    this.pending = request;
    void fetch(asset(file), { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error('Animal call unavailable.');
      return response.arrayBuffer();
    }).then(data => context.decodeAudioData(data)).then(buffer => {
      if (request.signal.aborted) return;
      this.source = context.createBufferSource();
      this.source.buffer = buffer;
      this.gain = context.createGain();
      this.gain.gain.value = .63;
      if (typeof context.createStereoPanner === 'function') {
        this.pan = context.createStereoPanner();
        this.source.connect(this.pan).connect(this.gain);
        this.direction(this.bearing);
      } else this.source.connect(this.gain);
      this.gain.connect(context.destination);
      this.source.start();
    }).catch(() => {
      if (!request.signal.aborted) this.playInMono(file);
    });
  }

  private playInMono(file: string) {
    this.audio = new Audio(asset(file));
    this.audio.volume = .63;
    void this.audio.play().catch(() => {});
  }

  direction(direction: number) {
    this.bearing = direction;
    if (this.pan) this.pan.pan.value = direction;
  }

  stop() {
    this.pending?.abort();
    this.pending = undefined;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    if (this.source) {
      this.source.stop();
      this.source.disconnect();
    }
    this.pan?.disconnect();
    this.gain?.disconnect();
    this.audio = undefined;
    this.source = undefined;
    this.pan = undefined;
    this.gain = undefined;
  }

  dispose() {
    this.stop();
    this.background(false);
    this.ambience?.removeAttribute('src');
    this.ambience?.load();
    this.ambiencePan?.disconnect();
    this.ambienceGain?.disconnect();
    void this.context?.close().catch(() => {});
  }
}

export async function startSafari(mount: HTMLElement, wantsCamera: boolean, profiles: SafariProfileStore,
  host: SafariHost, signal: AbortSignal, audio?: AudioContext) {
  mount.innerHTML = `
    <div class="safari">
      <header class="safari-header"><h2>Jungle Explorer</h2><span data-count class="safari-count">0 / 5</span>
        <button type="button" data-book>Field journal</button>
        <button type="button" data-sound aria-pressed="false">Sound on</button>
        <button type="button" data-room hidden>Place animal in room</button>
      </header>
      <section data-trail aria-label="Rainforest trail">
        <div class="safari-stage">
          <canvas aria-label="First-person rainforest trail"></canvas>
          <div class="safari-reticle" aria-hidden="true" hidden></div>
          <video class="safari-video" playsinline muted hidden></video>
        </div>
        <p class="safari-status" role="status">Loading the rainforest…</p>
        <div class="safari-controls">
          <button type="button" data-touch hidden>Use touch</button>
          <button type="button" data-walk data-primary>Walk</button>
          <button type="button" data-left aria-label="Look left" hidden>←</button>
          <button type="button" data-right aria-label="Look right" hidden>→</button>
          <button type="button" data-listen hidden>Hear clue</button>
          <button type="button" data-photo data-primary hidden>Photo</button>
          <button type="button" data-next data-primary hidden>Continue</button>
        </div>
      </section>
      <section class="safari-journal" hidden aria-label="Field journal">
        <header><h3>Field journal</h3><button type="button" data-close>Back to trail</button>
          <button type="button" data-replay hidden>Replay trail</button></header>
        <div class="safari-entries"></div>
      </section>
      <details class="safari-credits"><summary>Wildlife credits</summary>
        <p>Scarlet Macaw by <a href="https://vinish.dev/free-3d-models/birds">vinish.dev</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), simplified for PlaySpark. Rainforest lighting and ground textures from <a href="https://polyhaven.com/a/rainforest_trail">Poly Haven</a>. Photographed leaves from <a href="https://ambientcg.com/view?id=LeafSet023">ambientCG</a>. Rainforest ambience by <a href="https://commons.wikimedia.org/wiki/File:Walk_in_the_rainforest.ogg">ezwa</a>.</p><ul></ul></details>
      <div class="safari-room" hidden>
        <p data-room-status role="status"></p>
        <div><button type="button" data-move-animal>Move animal</button><button type="button" data-exit-room>Exit room view</button></div>
      </div>
    </div>`;
  const get = <T extends HTMLElement>(selector: string) => mount.querySelector<T>(selector)!;
  const button = (name: string) => get<HTMLButtonElement>(`[data-${name}]`);
  const canvas = get<HTMLCanvasElement>('canvas');
  const video = get<HTMLVideoElement>('video');
  const status = get('.safari-status');
  const reticle = get('.safari-reticle');
  const journal = get('.safari-journal');
  const trail = get('[data-trail]');
  const calls = new Calls(audio);
  const photos = new Map<string, string>();
  const recordings = new Map<string, Recording>();
  const keys = new Set<string>();
  let phase: Phase = 'walk';
  let forest: Forest | undefined;
  let camera: SafariCamera | undefined;
  let walkPointer: number | undefined;
  let drag: { id: number; x: number } | undefined;
  let frame = 0;
  let lastTime = 0;
  let index = 0;
  let distance = 0;
  let visibleDistance = 0;
  let look = 0;
  let ready = false;
  let book = false;
  let roomActive = false;

  const refreshAmbience = () => calls.background(ready && !roomActive && !book && !document.hidden && !host.AudioEngine.isMuted());

  function announce(text: string) {
    if (status.textContent !== text) status.textContent = text;
  }

  function say(text: string) {
    host.AudioEngine.speak(text, 'gentle');
  }

  function muteUi() {
    const muted = host.AudioEngine.isMuted();
    button('sound').textContent = muted ? 'Sound off' : 'Sound on';
    button('sound').setAttribute('aria-pressed', String(muted));
    if (muted) calls.stop();
    refreshAmbience();
    button('listen').disabled = muted || !recordings.has(animals[index].id);
  }

  function playCall(animal: typeof animals[number], direction = 0) {
    const recording = recordings.get(animal.id);
    if (recording && !host.AudioEngine.isMuted()) calls.play(recording.file, direction);
  }

  function refresh() {
    get('[data-count]').textContent = `${index + Number(phase === 'found' || phase === 'complete')} / ${animals.length}`;
    button('walk').hidden = phase !== 'walk';
    button('walk').disabled = !ready;
    for (const action of ['left', 'right', 'listen', 'photo']) button(action).hidden = phase !== 'search';
    button('next').hidden = phase !== 'found' && phase !== 'complete';
    button('next').textContent = phase === 'complete' ? 'Replay trail' : 'Continue';
    button('touch').hidden = !camera;
    reticle.hidden = phase !== 'search';
    muteUi();
  }

  function showBook(open: boolean) {
    book = open;
    trail.hidden = open;
    journal.hidden = !open;
    keys.clear();
    walkPointer = undefined;
    calls.stop();
    refreshAmbience();
    if (!open) {
      camera?.reset();
      button('book').focus();
      return;
    }
    button('replay').hidden = phase !== 'complete';
    const grid = get('.safari-entries');
    grid.replaceChildren();
    const found = profiles.profile.jungleDiscoveries ?? [];
    for (const animal of animals.filter(item => found.includes(item.id))) {
      const entry = document.createElement('article');
      entry.className = 'safari-entry';
      const image = document.createElement('img');
      image.alt = animal.name;
      image.src = photos.get(animal.id) ?? asset(`${animal.id}.jpg`);
      const title = document.createElement('h4');
      title.textContent = animal.name;
      const fact = document.createElement('p');
      fact.textContent = animal.fact;
      const hear = document.createElement('button');
      hear.type = 'button';
      hear.textContent = 'Hear call';
      hear.disabled = !recordings.has(animal.id);
      hear.onclick = () => { calls.unlock(); playCall(animal); };
      const read = document.createElement('button');
      read.type = 'button';
      read.textContent = 'Read fact';
      read.onclick = () => say(`${animal.name}. ${animal.fact}`);
      entry.append(image, title, fact, hear, read);
      grid.append(entry);
    }
    if (!grid.childElementCount) grid.textContent = 'Take your first animal photo to start your journal.';
    button('close').focus();
  }

  function useTouch(message: string) {
    camera?.close();
    camera = undefined;
    video.hidden = true;
    refresh();
    announce(message);
  }

  function move(amount: number) {
    if (phase !== 'walk' || !ready || book) return;
    distance = Math.min(stopDistance(index), distance + amount);
  }

  function turn(amount: number) {
    if (phase === 'search') look = Math.max(-1.12, Math.min(1.12, look + amount));
  }

  function takePhoto() {
    if (phase !== 'search' || book || !forest) return;
    forest.draw(visibleDistance, look, index, true, 0);
    if (!forest.framed(index)) {
      announce(animals[index].clue + ' Put the animal in the frame.');
      return;
    }
    phase = 'found';
    const animal = animals[index];
    photos.set(animal.id, forest.photo());
    const profile = profiles.profile;
    const discoveries = profile.jungleDiscoveries ?? [];
    if (!discoveries.includes(animal.id)) {
      profiles.save({ ...profile, jungleDiscoveries: [...discoveries, animal.id] });
      window.dispatchEvent(new CustomEvent('kidapp:state-change'));
    }
    calls.stop();
    say(`${animal.name}. ${animal.fact}`);
    announce(`${animal.name}! ${animal.fact}`);
    refresh();
  }

  function replay() {
    index = 0;
    distance = visibleDistance = look = 0;
    phase = 'walk';
    camera?.reset();
    if (book) showBook(false);
    refresh();
    announce('Walk in place or hold Walk.');
  }

  function advance() {
    if (phase === 'complete') {
      replay();
      return;
    }
    if (phase !== 'found') return;
    if (index === animals.length - 1) {
      phase = 'complete';
      announce('You found all five rainforest animals!');
      refresh();
      showBook(true);
      return;
    }
    index++;
    look = 0;
    phase = 'walk';
    camera?.reset();
    announce('Walk in place or hold Walk.');
    refresh();
  }

  function loop(now: number) {
    if (signal.aborted || !forest) return;
    const dt = lastTime ? Math.min(.10, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (!book && !roomActive && !document.hidden) {
      if (phase !== 'complete') camera?.sample(now, phase, {
        step: () => move(.85), look: turn, photo: takePhoto, continue: advance
      });
      if (phase === 'walk') {
        if (walkPointer !== undefined || keys.has('ArrowUp')) move(dt * 3.4);
        visibleDistance = Math.min(distance, visibleDistance + dt * 4.8);
        if (visibleDistance >= stopDistance(index)) {
          phase = 'search';
          announce(animals[index].clue);
          playCall(animals[index], animals[index].side * .8);
          refresh();
        }
      }
      if (keys.has('ArrowLeft')) turn(-dt * 1.38);
      if (keys.has('ArrowRight')) turn(dt * 1.38);
      forest.draw(visibleDistance, look, index, phase !== 'walk', dt);
      calls.ambienceDirection(look);
      if (phase === 'search') {
        calls.direction(Math.max(-1, Math.min(1, forest.bearing(index) - look)));
        reticle.dataset.framed = String(forest.framed(index));
      }
    }
    frame = requestAnimationFrame(loop);
  }

  const on = { signal };
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    camera?.close();
    calls.dispose();
    host.AudioEngine.stopSpeech();
    forest?.dispose();
    mount.replaceChildren();
  }, { once: true });

  mount.addEventListener('pointerdown', () => { calls.unlock(); refreshAmbience(); }, on);
  document.addEventListener('visibilitychange', refreshAmbience, on);
  button('room').addEventListener('click', () => {
    if (!forest || !ready || roomActive) return;
    roomActive = true;
    useTouch('Opening room view…');
    keys.clear();
    walkPointer = undefined;
    calls.stop();
    const overlay = get('.safari-room');
    const roomStatus = get('[data-room-status]');
    const room = forest.enterRoom(index, overlay, message => { roomStatus.textContent = message; }, signal);
    void Promise.resolve(room).then(() => {
      if (!signal.aborted) announce('Back on the trail. Touch controls are ready.');
    }, () => {
      if (!signal.aborted) announce('Room view is unavailable. You can keep playing on the trail.');
    }).finally(() => {
      roomActive = false;
      if (!signal.aborted) refreshAmbience();
    });
  }, on);
  button('walk').addEventListener('pointerdown', event => {
    button('walk').setPointerCapture(event.pointerId);
    walkPointer = event.pointerId;
    move(.24);
  }, on);
  for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button('walk').addEventListener(ending, () => { walkPointer = undefined; }, on);
  }
  button('walk').addEventListener('click', event => { if (event.detail === 0) move(.85); }, on);
  canvas.addEventListener('pointerdown', event => {
    if (phase !== 'search') return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX };
  }, on);
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    turn((event.clientX - drag.x) * 2.8 / canvas.clientWidth);
    drag.x = event.clientX;
  }, on);
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; }, on);
  document.addEventListener('keydown', event => {
    if (book || roomActive || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement &&
      event.target.closest('input, textarea, select, [contenteditable], [role="dialog"]'))) return;
    if (!['ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) return;
    if (event.code === 'Space' && (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    calls.unlock();
    refreshAmbience();
    keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) takePhoto();
  }, on);
  document.addEventListener('keyup', event => keys.delete(event.code), on);
  window.addEventListener('blur', () => { keys.clear(); walkPointer = undefined; }, on);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      walkPointer = undefined;
      calls.stop();
    } else camera?.reset();
  }, on);
  window.addEventListener('kidapp:state-change', muteUi, on);
  button('sound').addEventListener('click', () => { host.AudioEngine.toggleMute(); muteUi(); }, on);
  button('touch').addEventListener('click', () => useTouch('Touch controls ready.'), on);
  button('left').addEventListener('click', () => turn(-.23), on);
  button('right').addEventListener('click', () => turn(.23), on);
  button('listen').addEventListener('click', () => {
    calls.unlock();
    playCall(animals[index], animals[index].side * .8);
  }, on);
  button('photo').addEventListener('click', takePhoto, on);
  button('next').addEventListener('click', advance, on);
  button('book').addEventListener('click', () => showBook(!book), on);
  button('close').addEventListener('click', () => showBook(false), on);
  button('replay').addEventListener('click', replay, on);

  refresh();
  try {
    forest = new Forest(canvas);
    const manifest = fetch(asset('recordings.json'), { signal }).then(response => response.ok ? response.json() : {})
      .catch(() => ({})) as Promise<Record<string, Recording>>;
    const [credits] = await Promise.all([manifest, forest.load(signal)]);
    if (signal.aborted) return;
    for (const animal of animals) {
      const credit = credits[animal.id];
      if (!credit) continue;
      recordings.set(animal.id, credit);
      const item = document.createElement('li');
      const source = document.createElement('a');
      const license = document.createElement('a');
      source.href = credit.source;
      source.textContent = `${animal.name} — ${credit.author}`;
      license.href = credit.licenseUrl;
      license.textContent = credit.license;
      item.append(source, ' · ', license, ` · ${credit.edits}`);
      get('.safari-credits ul').append(item);
    }
    ready = true;
    if (wantsCamera) {
      void navigator.xr?.isSessionSupported('immersive-ar').then(supported => {
        if (supported && !signal.aborted) button('room').hidden = false;
      }).catch(() => undefined);
    }
    if (wantsCamera) {
      video.hidden = false;
      camera = new SafariCamera(video, host, text => { if (phase === 'walk') announce(text); },
        () => useTouch('Camera controls are unavailable. You can keep playing with touch.'));
      void camera.open();
    } else announce('Hold Walk or press and hold the Up arrow.');
    refresh();
    frame = requestAnimationFrame(loop);
  } catch (error) {
    if (!signal.aborted) {
      forest?.dispose();
      forest = undefined;
      announce('The 3D rainforest could not load. Return home and try again.');
      console.error(error);
    }
  }
}
