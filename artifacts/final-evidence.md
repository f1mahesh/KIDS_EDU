# PlaySpark AR Lab verification

[Design and game loop](ar-lab/design.md) · [Setup, licensing and models](../src/ar-lab/README.md) · [Capture manifest](ar-lab/evidence.json)

The local entry is [ar-lab.html](http://127.0.0.1:5189/ar-lab.html). Tap a toy, its name, or focus a name and press Enter. In table mode drag to orbit, pinch or scroll to zoom, and reset framing with the curved arrow. Rear-camera mode accepts turns, arrows and horizontal swipes. Tap the selected AR button to recalibrate.

## Desktop camera and touch follow-up

At 1280 × 800 the previous phone camera arc clipped the Sun and Mars on desktop and hid both names. The [desktop camera test](ar-lab/round-3/webcam.png) now places all three fully in frame. The two-color input has red on its left and blue on its right. The desktop selfie view reverses those sides. The [rear camera test](ar-lab/round-3/camera-simulation.png) keeps them as supplied.

The production browser check verified a missed click, a direct click on each desktop mesh, and a touchscreen tap on Mars after using the arrows and a swipe. A simulated index tip at camera x = 21% selected Mars at screen x = 79% after the dwell interval. Separately, the bundled hand detector loaded against a test stream. Real hands, room lighting and physical phone sensors remain untested.

## Game and browser checks

- `npm run build` ran strict TypeScript, Vite and offline manifest generation. The static output includes the AR entry, separate GLTFLoader and shared Three.js. Vite reports the existing legacy script warnings and a shared Three.js chunk above 500 kB. `npm test` passed 80 existing tests.
- [Playwright checks](../scripts/check-ar-lab.mjs) use real input and a fresh context per scenario. The production run used `LAB_URL=http://127.0.0.1:4190/ar-lab.html`, `LAB_PRODUCTION=1` and `npm run check:ar`. See [results](ar-lab/round-3/checks.json). Two intentional wrong guesses recovered. Four previews and 26 full-game questions completed. The checks also cover gate errors, a rejected key, format activation, personalized speech requests, resume after reload, camera denial, mute, keyboard, touch, reduced motion, replay and offline reload.
- [Start screen](ar-lab/round-3/start.png) · [Phone](ar-lab/round-3/phone.png) · [Wrong answer](ar-lab/round-3/wrong.png) · [Touch recovery](ar-lab/round-3/wrong-phone.png) · [Certificate](ar-lab/round-3/certificate.pdf). A single A4 landscape page contains the sample nickname, 26 earned stars and date.
- [Camera simulation](ar-lab/round-3/camera-simulation.png) uses a canvas stream, simulated motion permission and a controlled pose. Mars becomes reachable by swiping, the track stops on completion, replay reopens AR and changing to the table stops the new track. The harness excludes real laptop sensor events from the synthetic pose. The separate XR module checks used simulated hit tests and session events.
- [Unpaused recording](ar-lab/round-3/success.webm) covers the clue, contact, bounce, expanding pastel particles, fact, settling and parent card. On reduced motion the game retains the fact and star without the bounce and particles. Speech calls and chime oscillator creation were instrumented. Per-device voice quality and playback latency were not measured.
- Additional checks opened the Playroom tile, verified the production demo guard, used the ages 3–4 hints and inspected short landscape and 320 px wide layouts. The test suite uses a stable pose for repeatable captures plus unscripted render frames for the recorded action.

## Rendering

The Three.js inspector captured actual named game states in development on Intel Iris Xe hardware. The separate production playthrough runs with the development hooks removed. Materials and geometry come from [toy meshes](../src/ar-lab/scene/toys.ts) and [procedural painting](../src/ar-lab/scene/surfaces.ts). There are no external asset generation jobs. The table uses soft radial contact shadows, hemisphere/key/rim lighting, no shadow maps and no post-processing. Raycasting uses the visible mesh surfaces. No collision simulation is needed.

| State | Calls | Triangles | Geometries | Textures | DPR |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Desktop preview](ar-lab/round-3/desktop-preview.png) | 29 | 27,856 | 11 | 11 | 1 |
| [Phone preview](ar-lab/round-3/mobile-preview.png) | 29 | 27,856 | 11 | 11 | 2 |
| [Desktop Explorer](ar-lab/round-3/desktop-explorer.png) | 84 | 72,234 | 31 | 28 | 1 |
| [Phone Explorer](ar-lab/round-3/mobile-explorer.png) | 84 | 72,234 | 31 | 28 | 2 |

## Visual review

This is a new activity with no prior baseline. Scores use the Three.js graphics skill’s 0–3 anchors and the four active-play captures. The low color entropy reflects the deliberately broad cream surface. The background remains quiet for visual matching. Derived performance signals concern rendering cost on the test computer. No device FPS claim is made.

| Category | Score | Observed evidence |
| --- | ---: | --- |
| Art direction | 2.5 | Matched rounded forms, paper studio, tactile planets and typography |
| Hero | 2.5 | Expressive eyes and tilted faces with molded rays and clouds |
| Challenge objects | 2.5 | Craters, rings, land and storms help distinguish answers |
| Interactions | 2.5 | Players see both the chosen planet's response and what they learned |
| Environment | 2 | Two orbit lines and shadows separate the floating objects from the studio |
| Materials | 2.5 | Painted PBR surfaces, relief, gloss and grain |
| Lighting | 2.5 | Directional highlights, filled shadow sides and grounded toys |
| Motion | 2 | Particles disperse over one second and leave the target readable |
| Interface | 2.5 | Single clue, replay, glass controls, accessible label targets |
| Performance evidence | 2.5 | Hardware diagnostics, responsive captures and production playthrough |

Mean 2.4. Remaining checks include iOS orientation permissions, real ARCore floor placement, device audio, sustained mobile frame rate and testing with children. Checkout is disabled without a configured store URL. Format checking cannot verify payment. No deployment or purchase was performed.

# Rooftop Rescue verification

PlaySpark lists Rooftop Rescue under **Explore**. The game uses an original courier robot, reusable rooftop scenery, and a greenhouse finish. The deterministic course targets a roughly 60-second clean run with a goal of 12 seeds. Bumps cost speed, and either delivery result can be retried.

## Checks

- `npm run build` passed and produced the game chunk, pose worker, and offline asset manifest in `dist/`.
- `npm test` passed all 44 tests. The new tests exercise the clean route, bump recovery, mirrored sidesteps, crouch recognition, and standing calibration.
- Desktop Chromium verified the normal PlaySpark launch, pickup scoring, keyboard lane changes, held duck, pause, and resume. The first 1280 × 720 browser attempt exceeded its finish deadline in software WebGL. A controlled-frame run verified delivery, score reset on retry, and back navigation.
- The 390 × 844 browser check verified a touch lane change, held duck, touch cancellation, and HUD fit. The MediaPipe worker and its compatibility fallback initialized using a simulated webcam. In the production app, an empty camera feed blocked the start and switching to touch stopped the media track.
- The actual course and HUD were inspected in desktop Chromium. Renderer samples using software WebGL measured 42 draw calls and 191,922 triangles at the 1280 × 720 finish, and 53 draw calls and 210,874 triangles at 390 × 844 mid-run. Both diagnostic samples used a pixel ratio of 1. The sampled draws fell from 169–184 before geometry batching. These captures establish render complexity. Physical frame pacing and motion-to-screen latency remain unmeasured.

## Visual review

| Area | Score out of 3 | Observation |
| --- | ---: | --- |
| Art direction | 2.5 | Pastel city, warm sky, planters, and courier palette carry through gameplay and the HUD. |
| Player | 2.5 | The robot has an articulated silhouette, courier pack, crouch pose, and finish wave. |
| Obstacles | 2.5 | Low arches use high-contrast downward chevrons. Planters fill the lane with a distinct shape. |
| Rewards | 2.5 | Gold seeds are visible along the route and drive the HUD tally and pickup feedback. |
| Environment | 2.5 | Planters, railings, layered city blocks, and the greenhouse frame the route. |
| Materials | 2 | Painted metals, colored paving, garden surfaces, and glass use a shared stylized palette. |
| Lighting | 2.5 | Warm directional light, cool fill, fog, and contact shadows keep the runner and route readable. |
| Motion and feedback | 2 | The scene blends lane and crouch changes and has dedicated pickup and bump feedback. |
| Interface | 2 | The HUD uses compact route and seed indicators, with separate pause, calibration, and delivery states. |
| Performance evidence | 2 | Renderer counts and software-browser captures cover desktop and portrait layouts. Live hardware timing is open. |

Average visual review score is 2.3. This is a new game, so the review has no prior visual baseline. Captures and real-input checks cover the current build. The course and pose tests provide the repeatable automated regression checks.

## Body AR

[Design and progression](./game-progress.md) · [Player and setup guide](../src/body-ar/README.md) · [Capture manifest](./body-ar/evidence.json) · [Production checks](./body-ar/play-2/results.json)

The new entry is body-ar.html, accessible through Playroom → Move & Play → Body AR. No external art or paid API is needed. Original model geometry lives in src/body-ar/avatars/toys.ts. The illustrations and overlay primitives live in src/body-ar/art.ts. Only the robot and dinosaur need the lazy-loaded Three.js environment. A GLB loader is requested only if a player chooses a local character.

### Evidence

- The production build passed with TypeScript checks. Vite reported its existing non-module legacy script notices and large shared Three.js chunk warning. Body AR JavaScript is approximately 53 KB before compression and 21 KB compressed. The offline manifest includes the new entry, model, WASM, worker and 3D chunks.
- npm test passed 109 tests, including 13 for Body AR. npm run check:body started a temporary production preview, completed all ten games through visible controls, reopened every game, exercised touch, keyboard, denied permission, custom routines, read-aloud dispatch, pause, camera cleanup, four players and offline robot reload. No browser errors were recorded in that run. A separate navigation check followed the Playroom link and returned to Move & Play.
- The Playwright harness uses artificial camera streams with the real local MediaPipe runtime. Single-player wings and four-player matching advanced through live pose recognition. The checks include non-empty canvas pixels after a completed move. The camera is projected inside a letterboxed video rectangle. Collision checks use landmark distance and time, with an additional displacement check for a kick. Pose holds require 480 ms. Frame deltas are capped at 100 ms.
- The development renderer diagnostic reported 82 draw calls and 27,248 triangles for the dinosaur and 75 calls and 28,984 triangles for the robot. Synthetic Mixamo rig tests verified bone direction changes, reset and invalid-file rejection. Physical phone frame rates, player overlap, real Mixamo export variants and Safari remain unverified.

| Screen | Captures |
| --- | --- |
| Activity chooser | [Desktop](./body-ar/play-2/desktop-hub.png) · [Phone](./body-ar/play-2/hub-phone.png) |
| Dinosaur motion | [Rest](./body-ar/play-2/desktop-dino.png) · [Move](./body-ar/play-2/dino-moving.png) · [Matched](./body-ar/play-2/dino-after.png) |
| Robot and puppet | [Robot](./body-ar/play-2/mobile-robot.png) · [Crown and crossed arms](./body-ar/play-2/robot-hug.png) · [Fox](./body-ar/play-2/puppet.png) |
| Learning | [Anatomy](./body-ar/play-2/skeleton.png) · [Planets](./body-ar/play-2/planets.png) · [Letter retry](./body-ar/play-2/mobile-retry.png) · [Word result](./body-ar/play-2/mobile-finish.png) |
| Pose games | [Coach](./body-ar/play-2/mobile-copy.png) · [Camera denied](./body-ar/play-2/landscape.png) · [Four players](./body-ar/play-2/desktop-family.png) |
| Mask and wing movement | [Folded](./body-ar/play-2/mobile-wings.png) · [Open](./body-ar/play-2/wings-next.png) |
| Football | [Ready](./body-ar/play-2/football.png) · [Kick](./body-ar/play-2/football-moving.png) · [Goal](./body-ar/play-2/football-after.png) |

### Visual review

This is a new activity. There is no prior Body AR baseline. Reviewer scores use a 0–3 scale.

| Area | Score | Basis |
| --- | --- | --- |
| Art direction | 2.5 | Toy shapes, illustrated activities and matching cues |
| Characters | 2.5 | Detailed articulated robot and dinosaur, expressive fox |
| Challenge cues | 2 | Visible reach targets, coach and pose demonstrations |
| Interactions | 2.5 | Limb contacts, per-player progress, anatomy explanations and word feedback |
| Surroundings | 2 | Themed stage margins keep the video area readable |
| Materials | 2 | Layered toy surfaces and gradient-painted figures |
| Lighting | 2 | Environment reflections, key and rim lighting on the 3D rigs |
| Motion | 2 | Pose interpolation, arm-linked wings and curved ball trajectory |
| Interface | 2.5 | Clear input selection, pause, free play and routine editing |
| Performance evidence | 2 | Renderer statistics and software-browser coverage, pending real-device timing |

The design used Calm Kids Web and the Three.js game director, gameplay systems, graphics builder, game UI designer and QA release skills. The local browser harness exercises production controls without adding a debug API to the game.

## Body AR garden and islands

Open **Move & Play → Body AR**. [Magic Wings](body-ar/play-3/desktop-pattern.png) starts with Pattern Dance, with the original editable routine and free play in the same activity. A correct final pose grows a flower in the [completed meadow](body-ar/play-3/desktop-pattern-garden.png). In camera mode, Styles also lets the player switch the [garden background](body-ar/play-3/wings-next.png) off.

[Lava Number Islands](body-ar/play-3/desktop-lava.png) offers seven levels. Step or lean to choose a platform, then raise both hands. Touch or arrow keys and Enter work too. A successful answer raises stepping stones for [Pip’s jump](body-ar/play-3/desktop-lava-moving.png) and [landing](body-ar/play-3/desktop-lava-landed.png). The WebGL scene caps pixel ratio at 1.5, draws at up to 30 frames per second and pauses when the game does. An illustrated scene provides the same number choices when WebGL is unavailable.

- `npm test` passed 122 tests, including 420 generated math questions across seven levels, missing frames and held inputs.
- `npm run build` passed TypeScript and generated the offline package. Vite reported the existing legacy script and large shared Three.js bundle warnings.
- `npm run check:body` completed all twelve activities, replay, keyboard and touch input, permission denial, camera pause and offline reload. The [browser report](body-ar/play-3/results.json) and [capture list](body-ar/evidence.json) cover desktop and phone layouts. Active camera checks used the local MediaPipe model and a simulated stream. They included a centre crossing followed by a lateral move and another crossing.

The checks used Chromium on this computer. Real children, physical cameras, differences in room lighting, and performance on phones still need playtesting.
