// Deterministic archipelago: an analytic heightfield plus seeded set
// dressing. One seed always grows the same islands, houses, trees and
// lanterns, so screenshots, dossier and smoke test agree byte for byte.

import { BOATS, ISLANDS, RUNWAYS, THERMALS, VILLAGES, WORLD_SEED } from './config.js';

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise from a hashed lattice; no textures, no files.
function latticeHash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function valueNoise(x, z, scale) {
  const gx = x / scale;
  const gz = z / scale;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz);
  const b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1);
  const d = latticeHash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

const smoothstep = (edge0, edge1, value) => {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const dist = Math.hypot(dx, dz);
  if (dist > island.radius * 1.25) return -60;
  const t = Math.max(0, 1 - dist / island.radius);
  // A cone with a soft shoulder; volcanoes dip into a crater at the top.
  let height = island.peak * Math.pow(t, island.volcano ? 1.55 : 1.9);
  if (island.volcano) {
    const crater = Math.exp(-(dist * dist) / (2 * 150 * 150));
    height -= island.peak * 0.16 * crater;
    // Radial gullies, so the cone reads as a volcano and not a party hat.
    const angle = Math.atan2(dz, dx);
    height += Math.sin(angle * 9 + island.x) * 14 * t * (1 - t);
    height += Math.sin(angle * 23 - island.z) * 5 * t * (1 - t);
  }
  height += (valueNoise(x + island.x, z - island.z, 420) - 0.5) * 46 * t;
  height += (valueNoise(x, z, 150) - 0.5) * 13 * t;
  return height;
}

// Raw terrain before the airfields are flattened into it.
export function rawHeight(x, z) {
  let height = -55 + valueNoise(x, z, 900) * 18; // the sea floor
  for (const island of ISLANDS) {
    height = Math.max(height, islandHeight(island, x, z));
  }
  return height;
}

// Where a point sits in a runway's own frame: along and across.
export function runwayFrame(runway, x, z) {
  const dx = x - runway.x;
  const dz = z - runway.z;
  const along = dx * Math.sin(runway.heading) + dz * Math.cos(runway.heading);
  const across = dx * Math.cos(runway.heading) - dz * Math.sin(runway.heading);
  return { along, across };
}

export function terrainHeight(x, z) {
  let height = rawHeight(x, z);
  for (const runway of RUNWAYS) {
    const { along, across } = runwayFrame(runway, x, z);
    const dAlong = Math.max(0, Math.abs(along) - runway.length / 2);
    const dAcross = Math.max(0, Math.abs(across) - runway.width / 2);
    const outside = Math.hypot(dAlong, dAcross);
    if (outside < 340) {
      const blend = 1 - smoothstep(0, 340, outside);
      height = height * (1 - blend) + runway.elevation * blend;
    }
  }
  return height;
}

export function isOnRunway(x, z, margin = 0) {
  for (const runway of RUNWAYS) {
    const { along, across } = runwayFrame(runway, x, z);
    if (Math.abs(along) <= runway.length / 2 + margin
      && Math.abs(across) <= runway.width / 2 + margin) {
      return runway;
    }
  }
  return null;
}

export function nearestIsland(x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const island of ISLANDS) {
    const dist = Math.hypot(x - island.x, z - island.z) - island.radius;
    if (dist < bestDist) { bestDist = dist; best = island; }
  }
  return best;
}

// The thermal column holding a point, with the lift it gives there:
// strongest at the core, fading to the edge and near the top.
export function thermalLiftAt(x, y, z) {
  let best = null;
  for (const column of THERMALS) {
    const dist = Math.hypot(x - column.x, z - column.z);
    if (dist > column.radius || y > column.top) continue;
    const ground = Math.max(terrainHeight(column.x, column.z), 0);
    if (y < ground + 25) continue;
    const core = 1 - (dist / column.radius) ** 2;
    const ceilingFade = Math.min(1, (column.top - y) / 220 + 0.25);
    const lift = column.lift * core * ceilingFade;
    if (!best || lift > best.lift) best = { column, lift };
  }
  return best;
}

// Coastline polygon for the lantern chart: walk rays out from each
// island centre until the heightfield drops under the sea.
export function coastlinePolygon(island, steps = 44) {
  const points = [];
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    let lo = 0;
    let hi = island.radius * 1.3;
    for (let iter = 0; iter < 14; iter++) {
      const mid = (lo + hi) / 2;
      const h = rawHeight(island.x + Math.cos(angle) * mid, island.z + Math.sin(angle) * mid);
      if (h > 1.5) lo = mid; else hi = mid;
    }
    points.push({ x: island.x + Math.cos(angle) * lo, z: island.z + Math.sin(angle) * lo });
  }
  return points;
}

function scatterHouses(random) {
  const houses = [];
  for (const village of VILLAGES) {
    let placed = 0;
    let guard = 0;
    while (placed < village.houses && guard < village.houses * 30) {
      guard += 1;
      const angle = random() * Math.PI * 2;
      const dist = 30 + Math.pow(random(), 0.7) * 300;
      const x = village.x + Math.cos(angle) * dist;
      const z = village.z + Math.sin(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 4 || y > 190 || isOnRunway(x, z, 26)) continue;
      houses.push({
        x, y, z,
        size: 13 + random() * 11,
        roof: ['#b5523c', '#8c4a3a', '#c96f4a', '#7a5c48'][Math.floor(random() * 4)],
        lit: random() > 0.35,
        chimney: random() > 0.45,
        village: village.id,
      });
      placed += 1;
    }
  }
  return houses;
}

function scatterTrees(random) {
  const trees = [];
  let guard = 0;
  while (trees.length < 1050 && guard < 34000) {
    guard += 1;
    const island = ISLANDS[Math.floor(random() * ISLANDS.length)];
    const angle = random() * Math.PI * 2;
    const dist = Math.pow(random(), 0.65) * island.radius * 0.96;
    const x = island.x + Math.cos(angle) * dist;
    const z = island.z + Math.sin(angle) * dist;
    const y = terrainHeight(x, z);
    if (y < 5 || y > 430 || isOnRunway(x, z, 20)) continue;
    // The rice-terrace bands on Terrace Isle stay clear of trees.
    if (island.id === 'terrace' && Math.floor(y / 26) % 2 === 0 && y < 210) continue;
    trees.push({ x, y, z, size: 9 + random() * 13, tone: random(), pine: random() > 0.3 });
  }
  return trees;
}

function scatterLanterns(random) {
  // Festival lanterns strung around the villages and along the strips.
  const lanterns = [];
  for (const village of VILLAGES) {
    for (let i = 0; i < 30; i++) {
      const angle = random() * Math.PI * 2;
      const dist = 40 + random() * 260;
      const x = village.x + Math.cos(angle) * dist;
      const z = village.z + Math.sin(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 3) continue;
      lanterns.push({ x, y: y + 7 + random() * 5, z, phase: random() * Math.PI * 2 });
    }
  }
  for (const runway of RUNWAYS) {
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i <= 8; i++) {
        const along = -runway.length / 2 + (i / 8) * runway.length;
        const across = s * (runway.width / 2 + 7);
        lanterns.push({
          x: runway.x + Math.sin(runway.heading) * along + Math.cos(runway.heading) * across,
          y: runway.elevation + 4,
          z: runway.z + Math.cos(runway.heading) * along - Math.sin(runway.heading) * across,
          phase: i * 0.7 + s,
          strip: runway.id,
        });
      }
    }
  }
  return lanterns;
}

export function buildWorld(seed = WORLD_SEED) {
  const random = mulberry32(seed);
  const houses = scatterHouses(random);
  const trees = scatterTrees(random);
  const lanterns = scatterLanterns(random);
  const coastlines = {};
  for (const island of ISLANDS) coastlines[island.id] = coastlinePolygon(island);
  return { seed, houses, trees, lanterns, coastlines, boats: BOATS, thermals: THERMALS };
}

export function worldFingerprint(world) {
  const sum = (items, pick) => Math.round(items.reduce((acc, item) => acc + pick(item), 0));
  return {
    houses: world.houses.length,
    trees: world.trees.length,
    lanterns: world.lanterns.length,
    boats: world.boats.length,
    thermals: world.thermals.length,
    houseChecksum: sum(world.houses, (h) => h.x * 3 + h.z * 7 + h.size),
    treeChecksum: sum(world.trees, (t) => t.x * 5 - t.z * 11 + t.size),
    soraCrater: Math.round(terrainHeight(2150, 1750)),
    kalaCrater: Math.round(terrainHeight(-2350, -1450)),
    openSea: Math.round(terrainHeight(0, -3400)),
    emberwickLift: Math.round(thermalLiftAt(700, 420, 1150)?.lift * 10) / 10,
  };
}
