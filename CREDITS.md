# Credits — Hollowlight

Hollowlight is a complete, original, single-file offline action-defense game: a lone lantern-bearing knight crosses a mountain kingdom from apricot sunset through moonlit night, crosses the moon bridge into the Hollow, and defends the beacon and the pale-rooted tree against the night assault and its Warden. It runs in a modern desktop browser with no network, external assets, or installation.

## Direction, method, and production

- **Direction and brief:** Aditya Kumar Puri.
- **Production:** original work produced for this project by Capy crew workers running on GMI DeepSeek V4.1 Flash 1214. Gameplay code, procedural art and effects, interface, and synthesized audio were authored in code for this project.
- **Collection:** Pixel Chronicles — the reusable collection of original creations this game belongs to.
- **Reference and inspiration:** the linked Hanamori project was provided as a broad reference for mechanics and feel only. No existing game, map, source, assets, characters, code, or identity from it was copied or reused; Hollowlight is an original game.

## Art references and original characters

- The two landscape paintings supplied by Aditya — the peach-sunset mountain valley with its distant castle and the cavern hollow with its enormous pale-rooted tree — are approved art references. They were adapted and recomposed in the game as embedded, code-processed scene assets, terrain, and lighting; no ownership is claimed over the supplied images themselves. The baked-in traveler was removed, and the knight, lighting, weather, architecture, and gameplay layers were built separately. The raw reference paintings are not included in this repository; only the adapted scenery embedded in the game and the screenshot are present.
- The knight, Sun-bow and Slowing Bell towers, beacon, hounds, moths, the Warden, effects, and HUD are original code-drawn designs for this game.

## Audio

- Music, ambient wind, chimes, bells, bow shots, sword swings, impacts, and the day/night soundscape are synthesized procedurally in the browser with the Web Audio API. No recorded samples, third-party sound libraries, or downloads are used.
- Audio was checked mechanically during production only; **no human listening test was performed**.

## Gameplay screenshot

- `gameplay.png` is a representative 1280×720 PNG captured from the real game renderer in the Hollow, showing the knight striking the Warden, all four towers raised, the beacon, and the pale-rooted tree with the in-game HUD. It was rendered deterministically from the game's own renderer and public game state, with no cheats, edits, overlays, or watermarks.

## Source and rights

- `index.html` is the built standalone game. The editable source under `src/` is the exact build tree for it: nine game modules (`engine`, `loop`, `valley`, `grove`, `knight`, `creatures`, `atmosphere`, `sound`, `hud`), an HTML shell template, and `src/engine/build.py`. It has no third-party game engine or external runtime dependency. Rebuild with `python3 src/engine/build.py --root src --out index.html`.
- The supplied reference paintings remain the property of their provider; they appear only as embedded game scenery adapted for this project. No open-source license is added by this repository, and no license is claimed over the supplied paintings or the original game code and art. All rights remain with their respective owners.
