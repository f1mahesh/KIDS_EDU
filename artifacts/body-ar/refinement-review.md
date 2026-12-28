# PlaySpark Body AR review

The highest priorities are deliberate camera activation, visible players and scoring that reflects what a child actually did. These findings came from the existing production build in Chromium with simulated camera streams, plus isolated checks of the pose and game logic. No physical camera, children’s footage or external service was used. The review did not change the app.

## 1. Make camera restart explicit

**Observed in Chromium.** Pause stopped the stream as expected. Tapping the empty area outside the dialog created a second, active stream without pressing Resume. Returning to All activities stopped it. The pause dialog routes dismissal to the same action as Resume. Body AR also has its own camera entry points, separate from the grown-up prompt in the Playroom motion guide.

**Recommendation.** Keep capture off until an explicit **Resume camera** action. Give the player a **Continue with buttons** option. Apply the same grown-up decision to the setup screen, the in-game Camera switch and a direct visit to Body AR. Keep browser permission separate from that decision.

**Check.** A backdrop tap, Escape, closing help or returning from a hidden tab must not start a stream. Resume should open one stream. No camera request should occur in button-only play.

Sources include [dialog and session controls](../../src/body-ar/main.tsx), [pause and capture](../../src/body-ar/stage.ts) and the [existing motion guide](../../src/components/MotionGameGuide.tsx).

## 2. Keep the game fullscreen while fitting the players

**Observed in Chromium.** A 1040 × 480 synthetic camera feed on a 390 × 844 portrait viewport put the four player markers at horizontal positions −493, −36, 418 and 874 pixels. The game accepted a four-person wave even though every marker was outside the display. Fit moved them to 48, 146, 244 and 341 pixels. The two screenshots show different prompts because the game advanced during the check.

| Fullscreen with Fill | Fullscreen with Fit |
| --- | --- |
| <img src="./review-family-fill.png" width="225" alt="Only the inner arms and part of two players appear in the cropped view"> | <img src="./review-family-fit.png" width="225" alt="All four players and their markers are inside the camera area"> |

**Recommendation.** Start Family Challenge in Fit. Offer a landscape hint if players look small. For other games, track the required body parts in the visible rectangle and offer Fit if they fall outside it. Preserve a manual choice. Use the available space above or below a fitted feed for instructions.

**Check.** All selected players and their markers should be visible before group scoring begins. Test both camera directions, turning the screen during play, and narrow portrait screens.

Sources include [framing and status](../../src/body-ar/stage.ts) and [pose projection](../../src/body-ar/tracking/players.ts).

## 3. Make ABC and planet progress meaningful

**Observed in Chromium.** A test tapped by position alone, ignoring all target labels. The first three taps were centre, left, right. Adding centre then right for longer words completed every word in the current set. The planet activity uses the same fixed order. This is a property of the game design, not evidence that any child has used the shortcut.

**Recommendation.** Shuffle the choices once per question, keep them still while the child reaches, and vary the starting positions on replay. For a stronger learning check, repeat a missed letter later with new distractors and a new position.

**Check.** Each question must still have one correct answer. A fixed tap sequence should fail across varied rounds. The positions must not change from frame to frame.

Source is [Round.choices and target placement](../../src/body-ar/game.ts).

## 4. Count new movement evidence

**Observed in a controlled logic test.** One recorded pose held in the tracker cache was enough to catch a letter or planet. The contact threshold is 135 ms, and the pose can be reused for up to 180 ms. An isolated two-player test also awarded both contributions when one simulated person disappeared from one side and reappeared on the other. In Chromium, four consecutive Arms down steps could be completed by standing still.

**Recommendation.** Require at least two fresh detections for a catch. Keep smoothing for drawing. Start group turns with everyone present, preserve earned progress during a brief dropout, and recheck the lineup before finishing. For consecutive identical moves, either teach a sustained hold or ask for a release between repetitions.

**Check.** A single stale detection must not score. A valid sustained reach should still work on slower phones. One person moving between empty player positions must not complete a group challenge.

Sources include [tracking freshness and slot assignment](../../src/body-ar/tracking/players.ts), [frame updates](../../src/body-ar/stage.ts) and [contact and hold rules](../../src/body-ar/game.ts).

## 5. Adapt targets to the player's reach

**Design estimate.** On the same portrait layout, a centered 300-pixel test figure needed about 157 pixels of reach from its shoulder to register the first planet. Its illustrated arm measured about 87 pixels. A 500-pixel figure could reach from the same standing position. This uses the app’s mannequin, not measured child proportions.

**Recommendation.** Let the player raise or extend a hand once. Use the observed reach to position targets and offer a seated, hands-only mode. Never require calibration to play with buttons.

**Check on physical devices.** Try a small player, a seated player, a mixed-height pair, four players, a slow phone and a camera switch. Measure whether everyone can reach the targets comfortably without needing to move the device. Include iPhone Safari and Android Chrome before drawing conclusions about field performance.
