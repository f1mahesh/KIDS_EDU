# PlaySpark — Kids Math, English & AR Adventure (PWA)

An interactive, responsive, offline-ready HTML5 Progressive Web App (PWA) for kids featuring **Math** (3D blocks & Times Tables), **English** (K–5 Phonics & Air-Trace writing), **Learning Guides**, and **AR Camera Motion Games**.

## PlaySpark Body AR

Open the **Move** shelf to find Body AR under **Move & Play**. The games support camera, touch and keyboard controls. Bowl in **Challenge → Prism Bowl**, collect sunshine seeds in **Rooftop Rescue**, or finish a butterfly dance in **Magic Wings → Pattern Dance**. The [Body AR guide](./src/body-ar/README.md) covers body tracking, custom routines, local robot avatars and browser checks.

## PlaySpark AR Lab · Living Room Solar System

Open **Move & Play → Living Room Solar System** or visit [ar-lab.html](./ar-lab.html) directly. Meet the Sun, Earth and Mars for free. The [AR Lab guide](./src/ar-lab/README.md) covers setup, camera access, demo mode, checkout, custom models and the printable certificate.

## Playroom (ages 4 and up)

- The home screen groups game tiles under Games, Letters, Numbers, and Move & Play. Select a tile to play directly, with no profile form required.
- **Games → Crayon Club** opens the [drawing books and art studio](https://crayonclub.vivaciousmatch.chatgpt.site/#) inside PlaySpark. It needs an internet connection and has its own sound controls. Tap **Playroom** to return.
- Starter games use five untimed turns with large touch targets, visual cues, and a replayable read-aloud prompt. If a device has no speech voice or sound is turned off, the same questions can be played using pictures, letters, and numbers.
- Each category lists games for the current age group first. In the default ages 4–6 profile, Add/Take Away Blocks, Build a Word, and Jigsaw skip setup and start with beginner defaults. Age settings, learning guides, and progress live under Grown-ups.
- The Move & Play category asks for grown-up help before launching a camera or microphone game from the Playroom. The math check is a nudge, not an account or security control. The device still handles media permissions.
- On phones and tablets, select **Use camera → Back camera** before starting a motion game. For TV play, mirror your screen and place the device sideways below the TV with the back camera facing the players. The controls stay mirrored. The app remembers your choice between games until you reload. If the rear camera is unavailable, play with touch or reopen the game and choose **Front camera**.

### Full-screen hand games

**Air Drawing** and **Glow Strings** use the whole screen. Open **Tools** for game settings and tap **Done** to put them away. Use the corners icon beside Home to enter or leave browser fullscreen where supported. The play surface still fills the browser window if fullscreen is unavailable.

For a group, choose **Use camera → Back camera**, turn the phone sideways and center one player. Start at **1.5×**. Tap the zoom button for **2×** or **3×** if hands look small, or cycle to **1×** if fingertips leave the picture. Keep both hands well lit and other hands outside the player's space. The detector favors larger hands near the center and checks a closer area when it loses track. It cannot tell who owns a hand.

### Air Drawing

Open **Move & Play → Air Drawing**. The **1 finger**, **5 fingers**, and **10 fingers** buttons set the maximum number of brushes. Leave it on **10 fingers** to use any combination on either hand or both hands.

- With **Use camera**, face your palms toward the camera. Extend a finger to draw and curl it back to lift that brush. Tap **Pause** to reposition your hands. **Undo** and **Clear** pause camera drawing until you tap **Draw**.
- With **Play with touch**, draw with as many fingers as the screen supports, or drag with a mouse. With the canvas focused, use the arrow keys to move and Space to lower or lift the brush.
- Rainbow gives each finger its own color. Pick a swatch for one color or tap the size button for Thin, Medium, or Thick lines. **Undo** can even restore a cleared canvas. **Save** downloads a PNG of the drawing without the camera feed. Save before leaving the activity.

### Glow Strings

Open **Move & Play → Glow Strings**. Choose **Use camera**, complete the grown-up check, and hold up both open hands. Five colors connect matching fingertips. Move your hands apart to stretch the strings or bring them closer to see the strings sag.

Choose **Play with touch** to move up to ten glowing ends at once on a supported screen. Pull and release the middle of a string to pluck it. A mouse works too. With the strings focused, press Enter to select the next end, use the arrows to move it, and press Space to pluck.

- **Simple Stretch** draws five steady colored strings with no sound, waves or sparkles. Check it before choosing **Use camera → Back camera** or pick it in **Tools** during play. With one hand in view, the other ends stay pinned. Bring the second hand back to move both ends again.
- **Free Play** lets you make music with all five strings. Faster movements send light waves along a string. Stretching it raises its pitch. Tap the music note to hear the next instrument (Harp, Bells, Guitar, or Piano). Tap the speaker for quiet play or to resume sound. The [instrument recordings](./public/glow-strings/credits.txt) are included in the offline download.
- **Gravity Ball** uses the green string. Lift one end with a finger or tilt your middle fingers on camera. Roll the ball into each of three rings. The left and right arrow keys tilt the string, and Space levels it.
- **Star Catcher** asks you to touch each of five stars with its matching string. Look for the star symbols on the ends. Play at your own pace and choose **Play again** to restart either challenge.

Tap the planet or hold both fists closed briefly in camera mode to cycle through Galaxy, Ocean, Forest, and Neon. Open your hands before switching again. The scene changes without resetting the challenge.

### Phone checks

On a fresh visit, use the category links on Home, open a starter game, complete a round, mute sound, and return via the house button. Open a beginner 2×2 puzzle from Games and verify that declining the grown-up prompt in Move & Play does not request camera or microphone access. To test live story speech and media capture, use a real device on HTTPS.

## Original game collection
- **Interactive 3D Math Blocks**: Drag to rotate 3D cubes on touch or mouse; tap **Animate** to watch addition groups merge, subtraction cubes lift away, or multiplication grids form row-by-row.
- **Adventure Quests**: Starter, Explorer, and Master levels for `+`, `−`, `×`, or Mixed mode, with either 4-choice buttons or a Number Pad.
- **Times Tables Playground (1–12)**: CSS 3D flip flashcards paired with a live 3D cube array explorer and a per-table quiz.
- **60s Speed Blitz**: Fast-paced arcade mode with personal high-score tracking.
- **Trophy Room & Ranks**: Earn stars, build streaks, unlock badges, and level up from *Number Sprout* to *3D Math Wizard* (saved in `localStorage`).
- **Offline PWA**: Open **Grown-ups → Offline Play → Download all games** on the device you want to use offline. The download includes the production app, game assets, and the MediaPipe runtime and hand model. Camera access still uses device permission. Read-aloud depends on the voices available offline on that device.

### Offline play and updates

Use **Check Update & Hard Refresh** in Settings to check the server and reload. A saved offline download stays usable if the replacement download fails. Test this on the production build or Firebase Hosting. Download once, close the app, enable airplane mode, then reopen it and try a touch game and a camera game.

### Jungle Explorer art pipeline

The trail uses prefiltered HDR lighting, a moving shadow volume, cell-culled vegetation, and KTX2 foliage textures. The optional **Place animal in room** button appears after entering camera mode on a browser that reports immersive AR support. It uses floor hit tests, optional light estimation and GPU depth, and touch controls when returning to the trail.

Export replacements as meter-scale GLBs with an origin at the animal's contact point. Bake against the triangulated low-poly mesh with +Y tangent-space normals. Keep base color and emissive in sRGB, and normals and packed occlusion/roughness/metallic (R/G/B) in non-color space. Export tangents. Keep animated heroes near 25K triangles and author `Idle`, `Forage`, and `Alert` clips on the deform rig. The runtime recognizes an unkeyed `Aim` node and a `Breath` morph when present.

The original Blender generator exports to a staging folder by default. To rebuild and compress the jaguar, run the following with Blender and glTF Transform 4.5.0 on `PATH`:

```sh
blender -b --python scripts/create-safari-assets.py -- --output artifacts/jungle-source
gltf-transform weld artifacts/jungle-source/jaguar.glb artifacts/jungle-source/jaguar-welded.glb
gltf-transform simplify artifacts/jungle-source/jaguar-welded.glb artifacts/jungle-source/jaguar-light.glb --ratio 0.19 --error 0.008
gltf-transform draco artifacts/jungle-source/jaguar-light.glb public/jungle/jaguar.glb --method edgebreaker
```

Use UASTC for new normal, ORM, and cutout textures. Use ETC1S for opaque color textures. Install Khronos KTX-Software for the glTF Transform `uastc` and `etc1s` steps. Generate mipmaps and check the result at the game camera distance. Vite bundles the Draco and Basis decoders locally, and the production manifest includes them with the jungle assets. Source foliage, lighting, and ambient audio credits ship in `public/jungle/graphics-credits.txt`.

## Development and production sites

| Site | How updates are published |
| --- | --- |
| [GitHub Pages development](https://f1mahesh.github.io/KIDS_EDU/) | Push to `main`. GitHub Actions publishes the build after tests pass. |
| [Firebase production](https://playspark-edu.web.app/) | Run the manual release command from the commit you want to publish. |

If you saved games offline, use **Check Update & Hard Refresh** on the site you want to update.

### Firebase Hosting and Google sign-in

Open [PlaySpark on Firebase](https://playspark-edu.web.app/) and choose **Grown-ups → Sign in with Google**. Anyone can play as a guest. A grown-up can sign out in the same panel. The Google login uses Firebase Authentication and lasts for the current tab. It does not grant access to the AI backend, bypass a parent check, or sync children's profiles, scores or drawings.

Browser storage belongs to each web address. Using the same address after switching hosts keeps local data available. To move profiles and stars to a different address, unlock **Grown-Ups Device Storage & Backup** on the old site, choose **Save to Files / Download JSON**, then use **Import Restore** on the new site. Import replaces its profiles, so back them up first. Download offline games again on the new address.

### Publish a production release

With Node 24 and the [Firebase CLI](https://firebase.google.com/docs/cli) installed, run these commands from the project root at the revision you want to release.

```sh
firebase login
npm ci
npm test
npm run deploy
```

`.firebaserc` selects `playspark-edu`. The deploy command builds and uploads only `dist/` to Firebase Hosting. Keep `VITE_DEV_UNLOCK=false` for a paid release. Set the public checkout link or separate AI service origin in `.env.local` if needed. Never put provider secrets in a `VITE_` variable.

The hosted app reads Firebase's public web configuration from `/__/firebase/init.json` when Grown-ups opens. The service worker excludes `/__/` so OAuth callbacks and configuration stay out of the offline cache. Google is enabled in Firebase Authentication. When adding a new site, authorize its domain in Authentication and include its hostname in `GrownUpAccount.tsx`. The button artwork comes from [Google’s sign-in assets](https://developers.google.com/identity/branding-guidelines).

### Test sign-in locally

Local builds use guest play by default. To test with fake users, run `firebase emulators:start --project demo-playspark --only auth` in one terminal. In another, run `npx playwright install chromium` once, then `npm run check:auth`. For interactive testing, set `VITE_AUTH_EMULATOR=true` in `.env.local` and run `npm run dev`. The emulator is disabled in production.

### Practice words

Choose a category in **Grown-ups → Practice words**. Games prefer fresh words at the activity’s level, including matching words from Vocabulary Test, and use the bundled phonics curriculum when a category runs short. Run `npm run vocab:refresh` to refresh the samples before a release.

## Local Development & Testing
Install dependencies once and start the Vite dev server:

```bash
npm install
npm run dev
```

Or build and preview the production bundle (required to test the Service Worker):

```bash
npm run build
npx vite preview --port 8080 --host
```

### AI Activity Studio

Select **AI Activity Maker** under the fox on the Playroom homepage to reveal Picture Creation, Puzzles & School Practice, School Project Ideas, and Story Studio. Select it again to hide the choices. Share the homepage link ending in `#playroom-worksheets` to open the choices directly. The standalone worksheet maker is also available at `worksheet-maker.html`.

**Writing Notebook** is also available under Letters. Trace eight practice pages or select **New page** to write freely. Choose lines, a grid, or blank paper. Use touch, a stylus, or a mouse. With the writing area focused, move with the arrow keys and press Space to start or stop a stroke. Hold Shift for larger steps. Pages save in this browser for the current profile. Use Undo to recover a cleared page before leaving the notebook. No AI service is needed.

Choose **Full screen** beside Print to expand the paper. On phones, look for the four corners icon. Select **Exit** or press Escape to return without losing your work. Browsers without native fullscreen use the available browser window.

For in-app generation, choose **BYOK → Image generation** in the AI Studio. See the [AI service setup](./ai-service/README.md) to start the backend, use your own API key, or enable Cognizant nsDeploy.

### Testing on your phone

Use `https://playspark.loca.lt` for public previews. The Body AR games are in the **Move** shelf at `https://playspark.loca.lt/#playroom-move-and-play`. Reuse the existing tunnel if it serves the current build.

If the static server is stopped, build and serve the site in one terminal.

```powershell
npm run build
npx --yes serve dist -l tcp://127.0.0.1:8080
```

If the tunnel is stopped, request the project hostname in a second terminal.

```powershell
npx --yes localtunnel --port 8080 --local-host 127.0.0.1 --subdomain playspark
```

Verify that LocalTunnel assigned `https://playspark.loca.lt` and that the site loads. If it assigns another hostname, stop that tunnel and check for an existing PlaySpark tunnel. Keep both the server and the named tunnel running while testing.
