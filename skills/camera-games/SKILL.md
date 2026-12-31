---
name: camera-games
description: Use the Body AR launch format and front/rear camera selection when adding or updating any PlaySpark camera-enabled game.
---

# Camera games

Use the Body AR dialog and play controls in `src/components/CameraSetup.tsx` for Playroom launches, favorites and camera setup. Show the game's cover, title, instructions and game-specific options. Use `PlayModes` for camera confirmation, lens selection and the camera-free action. Use `ModeButtons` inside an existing settings form that needs native validation.

Offer front and rear lenses on phones, tablets and desktops before requesting camera access. Pass the selection through to the actual media request and retain it when resuming a round. Keep existing grown-up checks and camera-free controls available. Verify the requested facing mode with a simulated camera, and check that taking the camera-free route opens no stream.

Wrap every Playroom activity tile in `FavoriteTile`. Reuse its stable favorite ID and launch behavior in My Favorites.
