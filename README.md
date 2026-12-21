# Lantern Post: Volcano Mail Run — 9 sorties, 36 objectives, 6 islands, 4 grass strips, 5 upgrades, 2 smoking volcanoes, 6 thermals, lit instruments

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261220-1200/indra260/lantern-post-flight-1220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261220-1200/indra260/lantern-post-flight-1220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Fly the LP-3 “Moth”, a brass-and-canvas mail plane, between six volcanic
islands at dusk, dawn and deep night. Thread lantern rings, drop crates
into lamp circles, photograph smoking craters low and slow, ferry
medicine through a squall line, fly the lantern night by lighthouse
beam, rescue Ashfall when Mount Kala smokes harder, finish the Lantern
Festival circuit, then ride dawn thermals throttle-shut on the First
Light Thermal Post. Credits from each sortie buy hangar upgrades that
change how she flies: engine, wings, tank, hull and storm rudder.

## What is in the game

- **9 sorties, 36 objectives** — 21 lantern rings, 5 mail drops,
  3 survey photos, 5 grass-strip landings and 2 thermal rides, each
  sortie with its own time of day, wind, par time and reward.
- **6 islands, 4 grass strips, 6 villages** — two smoking volcanoes
  with drifting ash plumes, lava streaks and breathing crater glow,
  rice terraces, a striped lighthouse whose beam sweeps the night
  sortie, 109 houses with lit windows and chimney smoke, 1,050 seeded
  trees, 252 festival lanterns, 7 mail boats with foam wakes and
  5 wheeling gull flocks, all deterministic from one seed.
- **6 thermal columns** — visible spirals of rising air over sunlit
  slopes and dark ash. Circle in the core and the Moth climbs with the
  throttle shut; the variometer readout and beeps tell you how well
  you are centred, and the chart marks every column.
- **A flight model with decisions** — throttle that stays where you
  leave it, bank-to-turn with wingtip vapour ribbons in a hard bank,
  pitch trim (T/G) for hands-off climbs, stall with a dropping nose
  and a horn (flaps genuinely lower the stall speed 18% for short
  grass), gusts and squall-cell shove with rain streaks, wind-drifted
  crates under little parachutes, fuel burn, hull damage, balloon
  traffic, ditching, and landings graded GREASED, FIRM or HARD on sink
  rate, speed and distance from the windsock.
- **Lit instruments** — altitude, speed and heading gauges, an
  artificial horizon with variometer, fuel/hull/throttle bars, a
  mission board with thermal-ride progress, a lantern chart with named
  island coastlines, volcano marks and thermal spirals, an objective
  arrow, stall, crosswind, trim and thermal-lift warnings, in chase or
  cockpit camera.
- **5 hangar upgrades × 3 levels**, star ratings per sortie, score,
  credits and a saved campaign.
- **Synthesised sound** — engine putter that follows the throttle,
  wind, lantern-bell ring chimes, variometer beeps that rise with the
  lift, crate thumps, camera shutter, stall horn and landing rolls,
  all WebAudio, no audio files.
- **Smooth-shaded world** — a custom 3D projection renderer: terrain
  and sea shade continuously by height, slope, contour band and haze
  (no tiles), and the Moth is drawn as a built aeroplane — tailplane
  and fin to camera, dihedral wings with a lantern string, propeller
  disc on the nose where it belongs.

## Controls

| Keys | Action |
| --- | --- |
| ← → or A D | bank and turn |
| ↑ ↓ or W S | climb / descend |
| Shift / Ctrl | throttle up / down |
| Space | drop crate · take survey photo |
| F | flaps / air brake |
| T / G | pitch trim nose-up / nose-down |
| C | chase ⇄ cockpit camera |
| Mouse drag | steer (optional) |
| ↑ ↓ in the hangar | choose sortie |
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

- `game/src/config.js` — islands, grass strips, villages, thermals, boats, sorties, upgrades
- `game/src/world.js` — deterministic heightfield, coastlines, thermal lift, set dressing
- `game/src/physics.js` — flight model, stall, trim, thermals, gusts, landings, crates
- `game/src/missions.js` — objectives incl. thermal rides, scoring, stars, hangar economy
- `game/src/render.js` — custom 3D projection: terrain, boats, flocks, rings, the Moth
- `game/src/hud.js` — lit gauges, variometer, mission board, chart, hangar, debrief
- `game/src/audio.js` — WebAudio engine, wind, variometer and chimes
- `game/src/input.js` — keyboard and mouse
- `game/src/main.js` — loop, screen flow, screenshot poses
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — kit library

MIT licensed. An original game: its own islands, aeroplane, names and
sounds, built for the make.fun best flight game bounty of 20 Dec 2026.
