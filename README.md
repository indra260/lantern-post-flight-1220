# Lantern Post: Volcano Mail Run — 6 sorties, 21 objectives, 6 islands, 4 strips, 5 upgrades, lit instruments

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261220-1200/indra260/lantern-post-flight-1220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261220-1200/indra260/lantern-post-flight-1220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Fly the LP-3 “Moth”, a brass-and-canvas mail plane, between six volcanic
islands at dusk. Thread lantern rings, drop crates into lamp circles,
photograph smoking craters low and slow, ferry medicine through a squall
line, and put her down on grass strips before the fuel — or the light —
runs out. Credits from each sortie buy hangar upgrades that change how
she flies: engine, wings, tank, hull and storm rudder.

## What is in the game

- **6 sorties, 21 objectives** — ring runs, mail drops, volcano survey
  photos, a storm ferry, lantern night and a dawn precision landing,
  each with its own time of day, wind, par time and reward.
- **6 islands, 4 grass strips, 6 villages** — two smoking volcanoes,
  rice terraces, a striped lighthouse with a sweeping beam, 120 houses
  with lit windows and 821 seeded trees, all deterministic from one seed.
- **A flight model with decisions** — throttle that stays where you
  leave it, bank-to-turn, stall with a dropping nose, flaps, gusts and
  storm shove, fuel burn, hull damage, balloon collisions, ditching,
  and landings judged on sink rate, speed and distance from the windsock.
- **Lit instruments** — altitude, speed and heading gauges, an artificial
  horizon, fuel/hull/throttle bars, a mission board, a lantern chart
  minimap and an objective arrow, in chase or cockpit camera.
- **5 hangar upgrades × 3 levels**, star ratings per sortie, score,
  credits and a saved campaign.
- **Synthesised sound** — engine putter that follows the throttle, wind,
  lantern-bell ring chimes, crate thumps and landing rolls, all WebAudio,
  no audio files.

## Controls

| Keys | Action |
| --- | --- |
| ← → or A D | bank and turn |
| ↑ ↓ or W S | climb / descend |
| Shift / Ctrl | throttle up / down |
| Space | drop crate · take survey photo |
| F | flaps / air brake |
| C | chase ⇄ cockpit camera |
| Mouse drag | steer (optional) |
| 1–5 in the hangar | buy upgrades |
| P · M · R | pause · mute · restart sortie |

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts          # http://localhost:8080
```

or serve `game/` with any static HTTP server and open `index.html`.
Hand-in program (Node 22): `MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes the dossier.

## Layout

- `game/src/config.js` — islands, strips, villages, sorties, upgrades
- `game/src/world.js` — deterministic heightfield, biomes, set dressing
- `game/src/physics.js` — flight model, stall, gusts, landings, crates
- `game/src/missions.js` — objectives, scoring, stars, hangar
- `game/src/render.js` — custom 3D projection: terrain, rings, the Moth
- `game/src/hud.js` — lit gauges, mission board, chart, hangar, debrief
- `game/src/audio.js` — WebAudio engine, wind and chimes
- `game/src/input.js` — keyboard and mouse
- `game/src/main.js` — loop, screen flow, screenshot poses
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — kit library

MIT licensed. An original game: its own islands, aeroplane, names and
sounds, built for the make.fun best flight game bounty of 20 Dec 2026.
