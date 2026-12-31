# Body AR

Open the **Move** shelf to find Body AR under **Move & Play**. Use **All**, **Transform**, **Discover**, or **Challenge** to filter the games. One person can play all activities except Family Challenge, which takes two to four players.

## Playing

Choose **Use camera** for on-device motion tracking, or **Play with buttons** for touch, mouse and keyboard. In camera mode, put the device on a steady surface and move back until your whole body fits. Leave space to move. Use the lens selector before starting or switch lenses from the pause menu. If permission is denied, button play stays available. The speaker toggles spoken cues when browser speech is available.

The camera fills the screen in most activities. Family Challenge and Pattern Dance start with **Fit** so the players and their arms stay visible. Solo play can switch to Fit when the camera crops the player. You can also choose **Fit** or **Fill** yourself. Lava Number Islands keeps a small camera preview in the corner. **Buttons** closes the camera and returns to the regular layout.

Starting the camera asks for a grown-up confirmation. Pause closes the stream, and **Resume camera** opens it again. The camera also pauses after two minutes without play or when you leave the tab.

Choose **Seated play** for hand-based targets and pose alternatives. Catching games place their targets using the player's shoulder position and body size. In the pause menu, enable larger classroom prompts, the hands-up **Next** gesture, or optional smile, blink and pinch effects in solo pose activities. Face and hand effects use local models and work with worker-based tracking. Finishing a pose game unlocks the halo for the current visit. Round results show retry counts and prompts to practise.

| Activity | What to do |
| --- | --- |
| Dinosaur Mirror | Wave, stretch and lift a knee to move the articulated dinosaur. |
| Magic Wings | Complete a butterfly pattern to grow flowers, follow a routine or flap freely. |
| Lava Number Islands | Pick a numbered island and help Pip cross the lava. |
| Robot Dance | Dance with the 3D robot or choose your own rig in Styles. |
| Human Skeleton | Hold a hand over a highlighted spot or tap a circle to identify the bone. |
| Animal Puppet | Guide the joints of a fox puppet and change its accessories. |
| Catch the Planets | Touch the requested planet to collect it and discover a fact. |
| Alphabet Catcher | Choose a word, then use a hand or foot to catch its letters in order. |
| Copy My Pose | Watch the coach, copy the pose and hold for about half a second. |
| Ballet Basics | Wear a virtual tutu, copy four arm shapes and a small plié, and hold each shape for a second. Choose Seated play for the four arm shapes. |
| Virtual Football | Stand in view and move a foot gently through the ball. In button mode, tap the ball. |
| Family Challenge | Each player matches the cue once per round. On a shared touchscreen, pass the turn in player order. |
| Prism Bowl | Play with up to four bowlers. Take an unscored practice roll each, then bowl one frame at a time. |
| Rooftop Rescue | Choose **Challenge**, then step sideways to switch lanes and bend your knees to duck. With buttons, tap a lane or use the arrow keys and hold Duck, Down or Space under arches. Collect 12 sunshine seeds for the garden. |

Ballet Basics uses everyday names for the arm shapes in [The Royal Ballet’s arm-position demonstration](https://www.youtube.com/watch?v=S5HwZJQ8NuA). The camera checks approximate body shapes. Foot turnout, heel position and technique are outside the lesson’s scoring.

### Magic Wings

**Pattern Dance** starts with two alternating poses and works up to three-move patterns. Watch the highlighted pictures, then hold the missing pose for about half a second. Reach up, open your arms wide or bring your hands together in front of your chest. In button mode the winged dancer demonstrates the pattern and you tap a pose to finish it. The circular arrow repeats the demonstration. Each success grows a flower and brings a butterfly into the meadow.

Choose **Follow moves** to play or edit the original routine, or **Free play** to move without a prompt. With the camera on, **Styles → Garden background** switches between the meadow and the room. When the camera cannot find the player, the room becomes visible so you can get back in view.

### Lava Number Islands

Pick a skill from the level menu. Practise counting stars, counting forward and backward, odd and even numbers, skip counting, addition and subtraction, multiplication or missing numbers. Each level has five untimed crossings. Mistakes give hints, and **Play again** varies the questions.

Start in the middle with both hands down. Step a little to either side or stay in the middle. A ring marks the selected island. Hold both hands up for half a second to cross, then lower them before the next choice. In **Seated play** a small lean works. **Recenter** resets the middle to your current position. You can also tap an island or use the left and right arrows followed by Enter or Space. An illustrated version works on devices without WebGL.

### Shared controls

Use Tab, Shift+Tab, Enter and Space to play with a keyboard. Escape pauses a game. The pause menu also lets you restart. A correct answer advances automatically, or press **Next**. Progress and routines live in this session. **Play again** repeats the current settings.

**Make your own routine** lets you edit the guided sequence before playing any pose challenge. Select up to ten moves. In a solo pose game, **Styles** lets you switch to free play and try a crown, glasses or hand stars.

**Robot Dance → Styles → My avatar** accepts a self-contained skinned GLB up to 20 MB with standard Mixamo hips, head, arms, forearms, hands, upper legs, legs and feet. The model is loaded locally and resets when you restart or leave. Rig proportions, bind orientations and outfits vary. No external textures or animation downloads are needed.

### Prism Bowl

Choose the front or rear camera and add one to four players. Nicknames work. Age and gender are optional and set the default avatar. Player details stay in the current session.

Each player gets one practice roll before the match. The named bowler stands inside the large square in the camera preview with their whole body visible. Other players can be in view and should stay outside the square. After practice, hold an open palm for three seconds at **Start Game** or click the button. The lane passes automatically after each practice roll or completed match frame.

Raise either hand in view beside your body. Close your fist and hold briefly until you see **Ball held**. Lean to aim, swing with your fist closed, then open the same palm toward the camera to release. A faster swing adds power. **Recenter aim** repeats calibration and **How to play** opens the steps anytime. For a nearby laptop, choose **Upper body (close)** under Camera framing. Desktop front-camera sessions start with this framing. The camera requests a 4:3 image and the widest available driver zoom. Fixed webcams cannot capture outside their physical field of view. The rear camera also offers 1×, 1.5× and 2× digital zoom. With buttons, use the sliders or focus the lane and use Left, Right and Space.

The virtual bowler mirrors the detected body and bowling hand. Choose a character under **Bowler look**.

After a roll, **Explain last roll** opens a summary and a lane tip. The optional LiteRT-LM coach requires WebGPU and a local compatible `.litertlm` file, such as the GPU build of [Gemma 4 E2B](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm). The coach uses the roll's game statistics to pick a tip on the device. Its runtime loads the first time you ask for a tip. Model weights are supplied separately.

## Running and testing

Use `npm run dev` at the project root. Open the printed localhost address and select **Move**. Phone camera access requires HTTPS when connecting over the network. Use `npm run build` and deploy the contents of `dist` together. The existing **Grown-ups → Offline Play** download includes the HTML, local WASM, pose model and 3D modules. On a direct visit, online games warm their own resources as they load. Speech availability offline depends on the browser and installed voices.

Run `npm test`, then `npm run build` and `npm run check:body`. The browser check starts its own preview, uses Playwright Chromium, and writes captures and JSON to the folder identified by `artifacts/body-ar/evidence.json`. It checks button play and uses synthetic video frames with MediaPipe. It never opens the user's camera.

## Tracking limits

Both front and rear previews act like a mirror when you face the lens. Pose detection runs in a worker where supported, with a throttled main-thread fallback. The data stays in memory. No microphone, video recording, image uploads or account are needed. Pausing, leaving the activity, finishing a round or switching to buttons releases the camera.

The model estimates 33 body landmarks per person. Depth is relative to the hips. Briefly hidden joints are estimated, and hands with low confidence cannot activate targets. Wings use a foreground mask. Detailed limb depth and absolute room tracking are outside this model. Overlapping players can swap places in the tracker. Test lighting, distance, motion and four-player performance on target devices before rollout.
