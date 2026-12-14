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
