# PlaySpark AR Lab · Living Room Solar System

The game is a separate Vite entry at `ar-lab.html`. The Playroom links to it from Move & Play. It shares the site's production service worker. It runs locally without an account, API service, microphone or external assets.

## Start and build

From the repository root with Node.js 22.18+ or 24 and npm installed, run

```sh
npm ci
npm run dev
```

Append `/ar-lab.html` to the printed origin. For a fixed local port use the following command after installing dependencies.

```sh
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5189 --strictPort
```

- [Free game](http://127.0.0.1:5189/ar-lab.html) starts with three tappable friends. Select **Start Quest** and follow the spoken or visible Mars clue. Try Earth for a hint. Select Mars to earn a star. The fact leads to a replay or a parent check.
- [Demo bypass / test mode](http://127.0.0.1:5189/ar-lab.html?demo=unlock) works on the dev server. The shortcut leaves the saved purchase flag untouched. The alternative `VITE_DEV_UNLOCK=true` in `.env.local` enables demo mode in *any build* until removed and rebuilt. Leave it off in production.
- **Parents** opens a fresh math check. Once unlocked, set a nickname and choose an age. Ages 3–4 see three choices, ages 5–6 get additional order clues and ages 7+ use fewer hints. All three missions can be played in any order. Finish Explorer Mode, Quiz Hunt and Distance Order for 26 stars. Open **Choose Quest → Certificate** to print again. Choose **Save as PDF** in the browser's print dialog where available.
- Stars count unique completed steps, including across replays. Incomplete missions resume at the next clue. The Sun is a star and the Moon orbits Earth, so the order challenge uses just the eight planets. On-screen sizes and positions help with tapping and do not represent astronomical scale.

Build and preview the static site with

```sh
npm run build
npm run preview
```

Deploy the **contents of `dist/`** to a static HTTPS origin. Keep all relative paths together including the shared chunks, fonts, worker and `offline-assets.json`. GitHub Pages builds this folder in the existing workflow. The game also works below a repository subpath or on Firebase Hosting. A direct first visit warms the local game resources in production. The existing Playroom **Grown-ups → Offline Play** download also includes the game. Checkout needs connectivity. Available offline speech voices vary by device.

## Camera and controls

- On a computer, choose **AR Mode → Start Quest** and allow the webcam. The selfie view acts like a mirror. All choices stay on screen. Click or tap a planet or its name. Missing a planet briefly highlights the names.
- For camera-based pointing, select **Use hands**. Hold one index fingertip over a planet until the ring fills (about 0.85 seconds). Move away to try again. Select **Hands on** to switch off hand recognition. It runs locally using the same stream and Playroom hand model. Mouse and touch work throughout.
- Camera-capable phones and tablets default to AR. Starting play requests camera access and, when required, motion permission. Clear the play area with a grown-up first. Allow camera access only on a trusted HTTPS origin or localhost. A phone visiting an unsecured LAN IP can use the table.
- The rear camera stays unmirrored. Turn gently, swipe sideways or press the left and right arrows. Tap a planet or its name. Tap **AR Mode** again to recenter. Orientation looks around a virtual arc. Only WebXR tracks movement through the room. On supported browsers **Place** starts immersive AR with a DOM overlay. Point at a clear floor and wait for **Place** to light up. Tap to anchor the arc. Session exit, camera denial or interruption returns to the table.
- In table mode drag to orbit, pinch or use a wheel to zoom, and use the curved arrow to restore framing. Tap a planet or its name. Tab and Enter activate the same choices. Muting stops voice and chimes. If WebGL 2 is unavailable, a simplified name-and-color selection remains playable.
- The app does not capture stills, record video or upload frames. It uses the browser's speech service, which may use an online voice. To use local narration put files under `public/narration/` and add relative paths to `recordings` in `utils/audio.ts`. For example use `'solar.preview.0': './narration/first-clue.mp3'` or `'solar.mars.fact': './narration/mars.wav'`. Personalized speech uses synthesis. Keep text copy in sync with recordings.

## Parent and store configuration

1. Set `VITE_CHECKOUT_URL` in `.env.local` to your actual HTTPS checkout page, or set the GitHub Actions repository variable of the same name. Restart Vite or rebuild. The button stays disabled without an HTTPS URL. No live checkout URL is included.
2. Set `LICENSE_PATTERN` in `components/UnlockModal.tsx` to match the keys your store issues. The example accepts `PSAR-` followed by four groups of five letters or digits. Use `PSAR-12345-ABCDE-67890-FGHIJ` for an activation test in an isolated browser profile.
3. **This is a format check only.** Anyone can construct a matching key or edit local storage. A math question is a parent prompt. Neither mechanism proves payment or adult identity. Use issuer verification if proof of purchase or revocation becomes a requirement. Never embed a private store secret in a Vite variable.
4. The optional nickname, age, mute setting, one profile's progress and unlock belong to this browser and origin. Clearing data removes them. The license key itself is discarded. Restore access by entering it again through **Parents**. For a fresh test remove only `playspark_ar_unlocked`, `playspark_ar_muted`, `playspark_ar_solar` and `playspark_ar_profile` from browser storage. A blocked storage write shows a warning.

## Extend the world

- `config/quests.ts` defines each friend's display name, base color, material style, identifying hint, clue, fact and optional model. Give a new world a unique ID, add its definition to `worlds`, then open `ar-lab.html?world=your-id`. Use three preview choices, up to nine full choices and nonempty mission target lists of existing IDs. The third list sets teaching order. The templates support `{name}`, `{clue}`, `{hint}` and `{last}`. These three interaction types can teach a new set of objects without scene code.
- To swap in a Blender or appropriately licensed Sketchfab asset, export a **self-contained GLB**, Y up with its front toward +Z. Apply transforms and embed textures. Use ordinary glTF PBR materials, no Draco, Meshopt or KTX decoder dependencies. Keep the model compact and remove unused scene objects. Save as `public/ar-models/mars.glb`. Add `model: './ar-models/mars.glb'` to the Mars definition and rebuild. Relative paths work on subpath deployments.
- `scene/toys.ts` centers and scales the model inside the original interaction radius. The existing procedural toy remains if loading fails. Models are displayed as static meshes with the same gentle sway, tap response and particles. The path does not play imported animation clips. Test the silhouette, tap surface and label clearance on a phone.
- `scene/SpaceScene.ts` owns the renderer, interaction and cleanup. `scene/RoomCamera.ts` owns camera streams, sensors, placement and session cleanup. `App.tsx` coordinates missions, dialogs, voice, saved progress and mode selection.

## Repeatable checks

With the fixed-port development server running, use a second terminal at the project root.

```sh
npx playwright install --no-shell chromium
npm run check:ar
npm test
```

The browser check uses temporary profiles, a synthetic camera stream and intercepted browser speech calls. It writes its screenshots, sample PDF, motion clip and checks under `artifacts/ar-lab/`. To test the production service worker, serve the build on a separate origin and set `LAB_URL` to the full game URL and `LAB_PRODUCTION=1` before running the check. Use real iOS Safari and Android Chrome devices for the remaining sensor, camera, placement, audio and frame-rate checks.
