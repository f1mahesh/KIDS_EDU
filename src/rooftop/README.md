# Runner worlds

Open Body AR, choose **Challenge**, then **Rooftop Rescue**. Choose Rooftop, Bunny trail or Jungle run on the briefing screen. Each world has a 60-second course at normal speed and a goal of 12 collectibles. Bumps briefly slow the runner.

With buttons, select a lane or use Left and Right or A and D. Hold Duck, Down, S or Space under arches. In the trail and jungle worlds, press Jump, Up or W to clear hurdles. Pause with P or Escape.

With the camera, stand centered with shoulders and feet visible for calibration. Step sideways to change lanes, bend your knees gently to duck and raise both hands to jump. The live inset shows the detected pose and current lane. Tracking pauses when the player leaves view. Camera frames remain on the device.

On the briefing screen, hold one open palm toward the camera for three seconds to start the run. A progress bar shows the hold. The Start run button remains available. The hand model runs only on the briefing screen.

Game sound plays in sync with footsteps, jumps, pickups and impacts. The sound button mutes it. The optional clap bonus asks for microphone permission after a grown-up confirms. MediaPipe Audio Classifier uses the local YAMNet model to detect clapping or applause. A detected clap briefly widens the collection range. Audio stays on the device and is discarded after classification. Pausing or leaving stops the microphone.

The pose and audio workers load local assets. The audio model comes from the [MediaPipe YAMNet model distribution](https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite). The build preparation script copies the version-matched WASM runtimes from the installed MediaPipe packages.

Run the runner tests with `node --test src/rooftop/*.test.mjs`. After building, run `node scripts/check-rooftop.mjs` with a Playwright Chromium installation. Set `PLAYSPARK_CHROME` to use a specific Chromium executable and `PLAYSPARK_CAPTURE` to save screenshots to an existing directory.
