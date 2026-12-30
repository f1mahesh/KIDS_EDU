# Clone Studio

Open `/clone-studio.html` on the PlaySpark site, or select **Clone Studio** from Move & Play. For local development run `npm run dev` and open the same path on localhost. Camera access requires HTTPS or localhost. The production build includes `clone-studio.html` and the MediaPipe model and WebAssembly assets under `vision/`.

The studio opens the camera only after **Start camera**. **None** is the default backdrop and places clones over the live room. **Fullscreen stage** enlarges the current composition with its selected backdrop, formation and effects. It uses the same camera stream and keeps the same framing. On browsers without page fullscreen, the stage fills the browser viewport.

MediaPipe Tasks Vision uses the GPU first and retries on the CPU if GPU setup or inference fails. Browsers that cannot supply the WebGL support required by the MediaPipe runtime show a recovery message. Stopping, leaving, or changing lenses releases the old camera stream and clears the segmented frame history.

Each processed frame produces one feathered person cutout. The stage stamps the cutout into the selected formation. With **None**, the person in the camera picture counts as the lead. Echo keeps up to 60 reduced-resolution cutouts in memory and spreads the delay across the formation when the requested intervals exceed the available history. **Magic hands-up** loads the pose model on demand.

Backdrops chosen from the device are decoded locally. Camera frames, masks, pose landmarks, and photos stay in the browser. **Take photo** saves a PNG on desktop and opens a local photo preview with save and share controls on mobile. The system share sheet opens only when the user selects **Share photo**.

After `npm run build`, run `node scripts/check-clone-studio.mjs` with Playwright Chromium installed. It uses the real MediaPipe models and a synthetic camera stream. Set `CLONE_STUDIO_SCREENSHOTS` to a writable directory to capture the desktop and narrow-screen layouts.
