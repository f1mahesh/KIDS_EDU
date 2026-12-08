# PlaySpark — Kids Math, English & AR Adventure (PWA)

An interactive, responsive, offline-ready HTML5 Progressive Web App (PWA) for kids featuring **Math** (3D blocks & Times Tables), **English** (K–5 Phonics & Air-Trace writing), **Learning Guides**, and **AR Camera Motion Games**.

## Playroom (ages 4 and up)

- The home screen groups game tiles under Games, Letters, Numbers, and Move & Play. Select a tile to play directly, with no profile form required.
- Starter games use five untimed turns with large touch targets, visual cues, and a replayable read-aloud prompt. If a device has no speech voice or sound is turned off, the same questions can be played using pictures, letters, and numbers.
- Each category lists games for the current age group first. In the default ages 4–6 profile, Add/Take Away Blocks, Build a Word, and Jigsaw skip setup and start with beginner defaults. Age settings, learning guides, and progress live under Grown-ups.
- The Move & Play category asks for grown-up help before launching a camera or microphone game from the Playroom. The math check is a nudge, not an account or security control. The device still handles media permissions.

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

Use **Check Update & Hard Refresh** in Settings to check the server and reload. A saved offline download stays usable if the replacement download fails. Test this on the production build or GitHub Pages. Download once, close the app, enable airplane mode, then reopen it and try a touch game and a camera game.

## Hosting on GitHub Pages
All asset, bundle, and service-worker paths are relative (`./` with `base: './'` in `vite.config.ts`), so it works out of the box on both root domains and repository subpaths (e.g. `https://<username>.github.io/<repo>/`):

1. Push this repository to GitHub (`main` branch).
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, select **GitHub Actions** as the source.
4. The workflow in `.github/workflows/deploy.yml` automatically builds `dist/` (`npm ci && npm run build`) and publishes your Liquid Glass PWA on every push!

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

Select **Make a worksheet** on the Playroom homepage, or open `worksheet-maker.html` directly on your PlaySpark site. Choose an activity, topic, and age, then use your preferred AI tool to generate the printable worksheet. The standalone page works on static hosting.

For in-app generation, choose **BYOK → Image generation** in the AI Studio. See the [AI service setup](./ai-service/README.md) to start the backend, use your own API key, or enable Cognizant nsDeploy.

### Testing on Your Phone (Same Wi-Fi)
1. Start the local server on port `8080`:
   ```powershell
   npx --yes serve . -l 8080
   ```
2. Find your PC's IPv4 address (e.g., `ipconfig`) and open `http://<YOUR_PC_IP>:8080` in your phone's browser (allow port `8080` in Windows Firewall if prompted).

> **Important Note for Testing Camera AR on iPhone:**  
> iOS Safari blocks camera and microphone access (`getUserMedia`) over plain `http://` LAN IP addresses (non-camera modes like Word Builder Board, Math Quests, and Learning Guides work over HTTP). To test **Letter Blaster AR** or other camera games with the live camera on iPhone, start an **HTTPS tunnel** in a second terminal pointing to port `8080`:

- **Using `localtunnel` via `npx` (no extra install):**
  ```powershell
  npx localtunnel --port 8080 --subdomain playspark
  ```
  This requests `https://playspark.loca.lt` (if taken, try `playspark-kids`, `playspark-ar`, `playspark-fun`, or `playspark3d`).  
  *(Tip: On first visit from your phone, if `loca.lt` asks for a tunnel password, enter your PC's public IP shown at `https://loca.lt/mytunnelpassword` on your PC.)*

- **Or using `ngrok`:**
  ```powershell
  winget install Ngrok.Ngrok
  ngrok http 8080
  ```
  Then open the generated `https://...` URL on your iPhone.
