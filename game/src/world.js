// Deterministic archipelago: heightfield, biome colours, scattered
// houses/trees/balloons/birds. Same seed, same islands, every load —
// so a screenshot and a replay always show the same world.
import { ISLANDS, RUNWAYS, VILLAGES, LIGHTHOUSE, PALETTE } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function hash2(x, z) {
  let h = Math.imul(Math.round(x * 10), 374761393) + Math.imul(Math.round(z * 10), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ridgeNoise(x, z) {
  // Two octaves of value noise, stretched so ridges run like old lava flows.
  const n1 = Math.sin(x * 0.0016 + Math.sin(z * 0.0011) * 2.1) * Math.cos(z * 0.0013);
  const n2 = Math.sin(x * 0.006 + z * 0.004) * Math.cos(z * 0.005 - x * 0.003);
  return n1 * 0.65 + n2 * 0.35;
}

function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const d = Math.hypot(dx, dz) / island.radius;
  if (d > 1.35) return -40;
  let h;
  if (island.volcano) {
    // Cone with a crater dip at the very top.
    const cone = Math.max(0, 1 - d);
    h = island.peak * Math.pow(cone, 1.35);
    const crater = Math.exp(-(d * d) / 0.012) * island.peak * 0.16;
    h -= crater;
  } else {
    h = island.peak * Math.exp(-d * d * 2.4);
  }
  h += ridgeNoise(x, z) * 26 * Math.max(0, 1 - d);
  h += (hash2(Math.floor(x / 90), Math.floor(z / 90)) - 0.5) * 7 * Math.max(0, 1 - d);
  // Shore shelf: flatten the last metres so beaches read as beaches.
  if (h > 0 && h < 14) h = 4 + h * 0.55;
  return h - 6;
}

function runwayBlend(x, z) {
  // Returns {height, weight} when (x,z) is near a strip, else null.
  let best = null;
  for (const r of RUNWAYS) {
    const dx = x - r.x;
    const dz = z - r.z;
    const sin = Math.sin(r.heading);
    const cos = Math.cos(r.heading);
    const along = dx * sin + dz * cos;
    const across = dx * cos - dz * sin;
    const halfL = r.length / 2 + 130;
    const halfW = r.width / 2 + 110;
    if (Math.abs(along) < halfL && Math.abs(across) < halfW) {
      const t = Math.max(Math.abs(along) / halfL, Math.abs(across) / halfW);
      const weight = Math.min(1, Math.max(0, (1 - t) * 2.2));
      if (!best || weight > best.weight) best = { height: r.elevation, weight, runway: r, along, across };
    }
  }
  return best;
}

export function terrainHeight(x, z) {
  let h = -26;
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih > h) h = ih;
  }
  const blend = runwayBlend(x, z);
  if (blend) h = h * (1 - blend.weight) + blend.height * blend.weight;
  return h;
}

export function isOnRunway(x, z, pad = 0) {
  for (const r of RUNWAYS) {
    const dx = x - r.x;
    const dz = z - r.z;
    const sin = Math.sin(r.heading);
    const cos = Math.cos(r.heading);
    const along = dx * sin + dz * cos;
    const across = dx * cos - dz * sin;
    if (Math.abs(along) <= r.length / 2 + pad && Math.abs(across) <= r.width / 2 + pad) return r;
  }
  return null;
}

function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function biomeColor(x, z, h, slope, timeOfDay) {
  const night = timeOfDay > 0.72 && timeOfDay < 0.95 ? 0.45 : 0;
  let base;
  if (h < 1.5) {
    base = night
      ? mix('#12283f', '#1d4258', Math.min(1, -h / 30))
      : mix(PALETTE.seaShallow, PALETTE.seaDeep, Math.min(1, -h / 30));
    return base;
  }
  else if (h < 9) base = PALETTE.sand;
  else if (h < 210) {
    // Rice terraces: alternating bands stepped by height.
    const band = Math.floor(h / 17) % 2 === 0;
    base = band ? PALETTE.terraceLight : PALETTE.terraceDark;
    if (slope > 0.55) base = PALETTE.jungle;
  } else if (h < 420) base = slope > 0.5 ? PALETTE.rock : PALETTE.jungle;
  else base = mix(PALETTE.ash, PALETTE.rock, Math.min(1, slope));
  if (night) base = mix('#16203f', base.startsWith('#') ? base : '#3a5a4a', 1 - night);
  return base;
}

// --- Scattered set dressing, placed once from the seed -----------------

function scatterVillage(village, rng) {
  const houses = [];
  for (let i = 0; i < village.houses; i++) {
    const a = rng() * Math.PI * 2;
    const r = 30 + rng() * 230;
    const x = village.x + Math.cos(a) * r;
    const z = village.z + Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < 3 || isOnRunway(x, z, 30)) continue;
    houses.push({
      x, z, y: h, w: 10 + rng() * 11, d: 9 + rng() * 9,
      tall: 7 + rng() * 7, rot: rng() * Math.PI, lit: rng() > 0.25,
      roof: rng() > 0.5 ? '#a44a2a' : '#7a3b2e',
    });
  }
  return houses;
}

function scatterTrees(rng) {
  const trees = [];
  for (let i = 0; i < 900; i++) {
    const island = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * island.radius * 0.92;
    const x = island.x + Math.cos(a) * r;
    const z = island.z + Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < 8 || h > 330 || isOnRunway(x, z, 26)) continue;
    trees.push({ x, z, y: h, size: 13 + rng() * 17, lean: (rng() - 0.5) * 0.24 });
  }
  return trees;
}

export function buildWorld(seed = 1220) {
  const rng = makeRng(seed);
  const houses = VILLAGES.flatMap((v) => scatterVillage(v, rng));
  const trees = scatterTrees(rng);
  const balloons = [
    { x: 650, y: 430, z: 950, drift: 0.11, hue: '#e4572e' },
    { x: -950, y: 520, z: 650, drift: 0.08, hue: '#2e7d8c' },
    { x: 1050, y: 470, z: -350, drift: 0.13, hue: '#c9973f' },
    { x: -450, y: 560, z: 2150, drift: 0.09, hue: '#7fb069' },
  ];
  const flocks = [
    { x: 300, y: 300, z: 1100, phase: 0.4, count: 9 },
    { x: -1200, y: 420, z: 300, phase: 2.2, count: 11 },
    { x: 1500, y: 380, z: 400, phase: 4.1, count: 8 },
  ];
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 9000, z: (rng() - 0.5) * 9000,
      y: 780 + rng() * 520, scale: 240 + rng() * 460, shade: rng(),
    });
  }
  const stormCells = [
    { x: 60, y: 520, z: 1750, radius: 520 },
    { x: 620, y: 560, z: 2650, radius: 460 },
    { x: -900, y: 540, z: -300, radius: 420 },
  ];
  return { houses, trees, balloons, flocks, clouds, stormCells, lighthouse: LIGHTHOUSE };
}

export function volcanoSmoke(island, t) {
  // Deterministic puffs rising from a crater, looping every 14 seconds.
  const puffs = [];
  for (let i = 0; i < 9; i++) {
    const life = ((t / 14) + i / 9) % 1;
    puffs.push({
      x: island.x + life * 190 + Math.sin(i * 7.3) * 26,
      y: island.peak * 0.86 + life * 300,
      z: island.z - life * 70 + Math.cos(i * 5.1) * 22,
      r: 42 + life * 150,
      alpha: 0.34 * (1 - life),
    });
  }
  return puffs;
}
