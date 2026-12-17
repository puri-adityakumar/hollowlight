# Hollowlight

**[▶ Play Hollowlight in your browser →](https://puri-adityakumar.github.io/hollowlight/)**

Hollowlight is a short, original, single-page knight action-defense game. A lone lantern-bearing knight holds a beacon through sunset and violet dusk, crosses the moon bridge into a cavern hollow, rebuilds the defense beneath a pale-rooted tree, and breaks the Warden to bring dawn home. The whole game — code, art, and synthesized audio — lives in one self-contained offline HTML file with no network requests, external assets, or install.

![Hollowlight — the knight strikes the Warden in the Hollow, with all four towers raised](gameplay.png)

## Play

- **Live (GitHub Pages):** [https://puri-adityakumar.github.io/hollowlight/](https://puri-adityakumar.github.io/hollowlight/)
- **Offline:** open [`index.html`](index.html) in a modern desktop browser. Press **Enter** or click **Begin the Watch** on the title screen to start.

A keyboard is recommended; mouse clicks also attack. The full run takes a few minutes and ends with a victory screen that lets you walk the valley again. If the light falls, retry the current region from its checkpoint without reloading the page.

### Controls

| Input | Action |
|---|---|
| **WASD** or **arrow keys** | Move left/right and into or out of the terrain strip |
| **J** or click the scene | Attack the nearest foe in reach; hold for quick repeat slashes |
| **Space** | Dash with a brief window of safety through telegraphed blows |
| **E** | Build or upgrade the nearest socket, begin the watch at the beacon, or wake the root |
| **Q** | Swap build type: Sun-bow or Slowing Bell |
| **Esc** or **P** | Pause / resume |
| **M** | Sound on/off |
| **R** | Restart from the current checkpoint |
| **Enter** | Confirm, retry after defeat, or begin a new watch after victory |

### First moves

At the sunset valley, walk to a glowing socket and press **E** to raise a **Sun-bow** (3 sparks), or **Q** to swap to a **Slowing Bell** first. Press **E** again on a built socket to upgrade it to Lv2 when you have 4 sparks. Then walk to the central beacon and press **E** to begin the watch. Sparks come from fallen foes, floating pickups, and an optional secluded wisp.

### The journey

1. **The Last Watch** — two flanking valley waves at sunset, with a 12-second gap to gather sparks and build.
2. **The Moon Path** — after the second wave, a luminous bridge reveals at the far right; cross it.
3. **The Hollow** — rebuild defenses under the pale-rooted tree and hold against a mixed assault.
4. **The Warden** — a telegraphed boss wakes at the root; read its strikes, dash through, and break it before the root falls.
5. **Dawn** — wake the last light at the root and bring warm morning back to the valley, with a free replay.

Checkpoints restart the current region (valley start or the entrance to the Hollow) with saved sparks and a fresh beacon. Build costs are 3 sparks for a Sun-bow or Slowing Bell and 4 to upgrade to Lv2.

## Repository layout

```
index.html                     built standalone game (open or serve directly)
gameplay.png                   representative 1280×720 still from the real game
src/engine/build.py            Python 3 build script; inlines all nine units
src/engine/index.template.html HTML shell used by the build
src/engine/engine.js           canvas, input, layout, adaptive backing store
src/loop/loop.js               game loop, rules, waves, checkpoints, objectives
src/valley/valley.js           sunset-to-dawn valley scenes and lighting
src/grove/grove.js             the Hollow and pale-rooted tree scenes
src/knight/knight.js           knight movement, attack, dash, animation
src/creatures/creatures.js     hounds, moths, Warden and their behaviors
src/atmosphere/atmosphere.js   particles, weather, sky and effect layers
src/sound/sound.js             procedural Web Audio music and sound effects
src/hud/hud.js                 in-game HUD, prompt, pause, victory and defeat overlays
CREDITS.md                     full credits, provenance and rights notes
```

The game has no third-party engine, fonts, libraries, or runtime dependencies.

## Rebuild from source

Only Python 3 is required (standard library only). From the repository root:

```bash
python3 src/engine/build.py --root src --out index.html
```

The script validates the nine source units, inlines them into the template, and overwrites `index.html`. A clean rebuild is byte-identical to the committed game:

- SHA-256: `34a1ebc5b508e0986765f6f601ee0f72cc308b497e152e94a976ab8a5d9edc6a`
- MD5: `badc57d78d01ff91cd02082e95d13ac9`
- Size on disk: 2,317,963 bytes (the build prints the 2,317,850-character HTML string count)

Check unit presence without building:

```bash
python3 src/engine/build.py --root src --check
```

To try the local build in a browser, open `index.html` directly or serve the folder with `python3 -m http.server 8000` and visit `http://localhost:8000/`.

### Rebuild verification

The committed `index.html` was rebuilt from the `src/` tree in a clean temporary directory and compared byte-for-byte (`cmp`) with the original game build; the SHA-256 above matches. The game is fully offline at runtime: a scan of the built page finds no `http(s)` URLs and no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, or `sendBeacon` calls.

## Credits and rights

- **Direction:** Aditya Kumar Puri.
- **Production:** original work produced with AI assistance by Capy crew workers running on GMI DeepSeek V4.1 Flash 1214.
- **Inspiration:** the linked Hanamori project was provided as a broad reference for mechanics and feel only. No code, map, assets, characters, or identity from it were copied or reused.
- **Art:** the two landscape paintings supplied by Aditya were adapted and recomposed as embedded, code-processed game scenery; ownership of the supplied paintings remains with their provider. The knight, towers, beacon, hounds, moths, Warden, effects, and HUD are original code-drawn designs.
- **Audio:** music, ambience, and effects are synthesized procedurally in the browser with the Web Audio API. No samples or third-party sound libraries are used. Audio was checked mechanically only; no human listening test was performed.
- **Rights:** this repository adds no open-source license. All rights in the original code and art remain with their respective owners; the supplied reference paintings remain the property of their provider.

See [`CREDITS.md`](CREDITS.md) for full credits and provenance.
