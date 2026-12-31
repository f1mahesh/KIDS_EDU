# Step Piano

Open **Move → Body AR → Challenge → Step Piano**. Choose **Read the notes** or **Free play**. Camera play needs a clear space and a steady device with shoulders and feet visible. Stand still for calibration, then move a foot into any gold square on the mirrored preview. Each foot triggers independently, so two different keys can sound together. Leave and reenter a square to repeat. Recalibrate if you change position. The camera closes on pause, completion, switching to keys, or leaving. Video stays on the device.

Tap the five keys or use 1–5 or the displayed note letters. The **Key set** menu offers C, G, F, D and B♭ major, D, E and A minor, C pentatonic, and high C major. Changing sets resets the current challenge and updates the pitches, staff, camera labels and audio. For a sharp or flat, use its letter key or the numbered shortcut. The note challenge has three untimed original exercises. **Hear pattern** plays the remaining notes. An incorrect note gives a retry cue. Free play has no target or score.

## Design brief

Players become the pianist by stepping on imaginary keys. The main action is lifting and landing a foot. Players can also listen, read the staff, or tap. Each short phrase rewards a correct note with sound and a visual response. The game has no time limit. Players can retry immediately and switch to buttons at any time.

## Core loop

Read or hear the next note, step into its zone, and land. A matching note advances the phrase. A different note sounds and prompts a retry. Completing three phrases ends the concert. Free play accepts any note.

## Level plan

Five natural notes from C4 to G4 share a calibrated horizontal area. The first two phrases use neighboring notes. The third introduces skips. The preview shows the zone boundaries and estimated body joints. Low-confidence feet pause step detection. The player can recalibrate or switch to keys at any time.

## Implementation and checks

The local MediaPipe pose pipeline supplies landmarks. A lift and landing must cross a height threshold and a short cooldown. The tracker mirrors horizontal coordinates and scales zones to the calibrated shoulder width. Camera perspective and occlusion can affect accuracy. Use a level camera and good lighting.

Piano samples come from the CC0 Versilian Community Sample Library recordings in `public/glow-strings`, with a synthesized fallback. See that directory’s `credits.txt`.

Run `node --test src/step-piano/piano.test.mjs` for tracker and game tests. Run `npm run build` for the production bundle.
