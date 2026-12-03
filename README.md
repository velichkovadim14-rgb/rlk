# Turbo Circuit — 3D Karting

A 3D kart racing game that runs in the browser, built with [three.js](https://threejs.org).
Everything (models, textures, music and sound effects) is generated in code, so the whole game ships as **one HTML file**.

## Play

Open `dist/index.html` in a modern browser (Chrome, Edge, Firefox or Safari). No server is needed.

## Features

- **12 karts** with four chassis styles (sport, formula, buggy, muscle) and different speed, acceleration, handling and weight
- **8 tracks** in 8 settings: countryside, tropical beach, desert canyon, autumn forest, alpine snow, neon city at night, volcano at dusk and a sunset coast. They have hills, curbs, boost pads, grandstands, scenery and dynamic lighting with shadows
- **5 game modes**
  - **Quick Race**: one race against up to 11 AI rivals
  - **Grand Prix**: 4-race cups (Bronze, Gold, All-Star with all 8 tracks) with points and trophies
  - **Time Trial**: race alone against the clock; your best lap is saved as a ghost
  - **Elimination**: the kart in last place is knocked out every 20 seconds
  - **Checkpoint Rush**: every checkpoint adds time; see how far you get
- **Main menu** with a live racing scene behind it, a **garage / kart select** with a 3D showroom, track select with map previews, records, and a how-to-play screen
- **Settings menu**: graphics quality (Low to Ultra), field of view, camera distance and mode, camera shake, minimap, FPS counter, master/music/effects volume, AI difficulty (Easy to Expert), laps, number of rivals, km/h or mph, steering assist, auto-accelerate, driver name
- Drifting with mini-turbo boosts (blue, then orange, then purple sparks), rocket starts, bumping between karts (heavy karts push light ones), off-road slowdown, AI rivals that drift and fight for position
- Keyboard, gamepad and touch controls

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate | W / ↑ | RT / A |
| Brake / reverse | S / ↓ | LT / X |
| Steer | A D / ← → | Left stick |
| Drift | Space / Shift | RB / LB / B |
| Look behind | B | Y |
| Camera | C | Back |
| Pause | Esc / P | Start |

## Development

```bash
npm install
npm run build      # bundles src/ into dist/index.html
npm run watch      # rebuild on change
npm run validate   # check track layouts for overlaps and tight corners
node tools/sim.mjs dunes 90   # headless AI simulation on a track
```

Source layout:

- `src/data.js`: karts, tracks, themes, cups, modes
- `src/trackPath.js`: track centre line, projection and racing line
- `src/track.js`: builds the 3D world (road, terrain, scenery, sky, lights)
- `src/kartModel.js`: procedural kart and driver models
- `src/kart.js`: kart physics, drifting, boosts, lap tracking
- `src/ai.js`: AI drivers
- `src/race.js`: race session, game-mode rules, camera, HUD
- `src/main.js`: menus, settings, showroom, race flow
- `src/audio.js`: synthesised engine, effects and music
