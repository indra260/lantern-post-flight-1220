// Lantern Post: Volcano Mail Run — campaign data for the archipelago.
// Nine sorties over six islands. Every number the title and README
// claim is counted from these tables and asserted by the smoke test,
// so the enumeration can never drift away from the game itself.

export const WORLD_SEED = 1220;
export const SEA_LEVEL = 0;

// x grows east, z grows north, y is altitude in metres.
// Heading 0 flies north (+z); headings increase clockwise, compass-style.
export const ISLANDS = [
  { id: 'emberwick', name: 'Emberwick', x: 0, z: 0, radius: 1550, peak: 215, tint: 0.0 },
  { id: 'terrace', name: 'Terrace Isle', x: -2150, z: 1500, radius: 1250, peak: 275, tint: 0.35 },
  { id: 'farferry', name: 'Far Ferry', x: -950, z: 3050, radius: 1080, peak: 195, tint: 0.6 },
  { id: 'sora', name: 'Mt Sora', x: 2150, z: 1750, radius: 1450, peak: 640, volcano: true, tint: 0.15 },
  { id: 'kala', name: 'Mt Kala', x: -2350, z: -1450, radius: 1400, peak: 705, volcano: true, tint: 0.5 },
  { id: 'lantern', name: 'Lantern Rock', x: 1950, z: -1650, radius: 980, peak: 250, tint: 0.8 },
];

export const VOLCANOES = ISLANDS.filter((island) => island.volcano);

// Grass strips. Heading is the landing direction: you touch down
// flying along it, short of the centre, graded against the windsock.
export const RUNWAYS = [
  { id: 'emberwick', name: 'Emberwick Strip 36', short: 'Emberwick 36', x: -180, z: -320, heading: 0.0, length: 520, width: 46, elevation: 36 },
  { id: 'terrace', name: 'Terrace Strip 04', short: 'Terrace 04', x: -2180, z: 1080, heading: 0.42, length: 470, width: 42, elevation: 62 },
  { id: 'farferry', name: 'Far Ferry Strip 33', short: 'Far Ferry 33', x: -980, z: 2680, heading: -0.32, length: 450, width: 42, elevation: 40 },
  { id: 'beacon', name: 'Beacon Row Strip 09', short: 'Beacon 09', x: 1720, z: -1320, heading: 0.92, length: 440, width: 40, elevation: 54 },
];

export const VILLAGES = [
  { id: 'emberwick-town', name: 'Emberwick Town', x: 380, z: -140, houses: 26 },
  { id: 'terrace-town', name: 'Terrace Town', x: -1980, z: 1420, houses: 20 },
  { id: 'ferry-town', name: 'Far Ferry Town', x: -800, z: 3020, houses: 18 },
  { id: 'beacon-row', name: 'Beacon Row', x: 1880, z: -1420, houses: 16 },
  { id: 'ashfall', name: 'Ashfall', x: -1620, z: -980, houses: 14 },
  { id: 'sora-foot', name: 'Sora Foot', x: 1420, z: 1180, houses: 15 },
];

export const LIGHTHOUSE = { x: 2140, z: -1180, height: 64, name: 'Lantern Rock Light' };

// Moored observation balloons: pretty, and solid if you clip one.
export const BALLOONS = [
  { x: 900, y: 330, z: 500, hue: '#e4572e' },
  { x: -1200, y: 380, z: 2100, hue: '#f2a541' },
  { x: 1250, y: 380, z: -1900, hue: '#d1495b' },
  { x: -600, y: 420, z: -1900, hue: '#e4572e' },
];

// Squall cells that shove the plane and streak the windscreen.
export const STORM_CELLS = [
  { x: -1500, z: 2450, radius: 620, strength: 9 },
  { x: 600, z: 2750, radius: 540, strength: 7 },
  { x: -1750, z: -650, radius: 560, strength: 8 },
];

// Thermal columns: warm air rising off sunlit slopes and dark ash.
// Circle inside one and the Moth climbs with the throttle shut —
// the variometer sings, the fuel gauge rests.
export const THERMALS = [
  { id: 'emberwick-lift', name: 'Emberwick lift', x: 700, z: 1150, radius: 190, lift: 7.5, top: 980 },
  { id: 'sora-shoulder', name: 'Sora shoulder lift', x: 1750, z: 2350, radius: 210, lift: 9, top: 1250 },
  { id: 'terrace-lift', name: 'Terrace lift', x: -1850, z: 1850, radius: 180, lift: 6.5, top: 900 },
  { id: 'kala-ash', name: 'Kala ash lift', x: -1950, z: -1050, radius: 200, lift: 8.5, top: 1180 },
  { id: 'ferry-lift', name: 'Far Ferry lift', x: -650, z: 2650, radius: 170, lift: 6, top: 850 },
  { id: 'beacon-lift', name: 'Beacon lift', x: 1550, z: -950, radius: 175, lift: 6.8, top: 920 },
];

// Mail boats working the channels between the islands, wakes and all.
export const BOATS = [
  { x: 1050, z: -350, heading: 0.7, sail: '#f3e5cf' },
  { x: -950, z: 350, heading: 2.4, sail: '#e8b04e' },
  { x: 450, z: 2150, heading: -0.5, sail: '#f3e5cf' },
  { x: -1450, z: -1850, heading: 1.1, sail: '#d1495b' },
  { x: 2450, z: 450, heading: 3.0, sail: '#f3e5cf' },
  { x: -350, z: -2350, heading: 0.2, sail: '#7fc4e8' },
  { x: 1250, z: 3050, heading: 2.0, sail: '#f3e5cf' },
];

// Gull flocks that wheel over the harbours at first and last light.
export const FLOCKS = [
  { x: 420, y: 300, z: 520, radius: 260, count: 9, phase: 0.4 },
  { x: -1750, y: 360, z: 1250, radius: 300, count: 11, phase: 2.1 },
  { x: 1900, y: 340, z: -1050, radius: 240, count: 8, phase: 4.0 },
  { x: -800, y: 330, z: 2850, radius: 280, count: 10, phase: 1.2 },
  { x: 1350, y: 520, z: 1600, radius: 320, count: 9, phase: 5.3 },
];

const ring = (name, x, y, z) => ({ kind: 'ring', name, x, y, z, radius: 62 });
const drop = (name, x, z) => ({ kind: 'drop', name, x, z, radius: 95 });
const photo = (name, islandId) => {
  const island = ISLANDS.find((i) => i.id === islandId);
  return { kind: 'photo', name, x: island.x, y: island.peak, z: island.z, radius: 780, islandId };
};
const land = (runwayId) => {
  const strip = RUNWAYS.find((r) => r.id === runwayId);
  return { kind: 'land', name: strip.name, x: strip.x, z: strip.z, runwayId, radius: strip.length / 2 };
};
const thermal = (thermalId) => {
  const column = THERMALS.find((t) => t.id === thermalId);
  return {
    kind: 'thermal', name: `Thermal · ${column.name}`,
    x: column.x, y: 420, z: column.z, radius: column.radius, thermalId,
  };
};

// timeOfDay: 0 = dawn, 0.5 = midday, 0.78 = dusk, 1 = deep night.
export const SORTIES = [
  {
    id: 1, name: 'First Rings over Emberwick', timeOfDay: 0.76, wind: 2.5, windFrom: 0.5,
    parSeconds: 150, reward: 320, startRunway: 'emberwick', airborne: true,
    briefing: 'Five lantern rings at dusk. Mount Sora is smoking beyond the terraces — thread the rings, mind the stall.',
    objectives: [
      ring('Ring 1 · harbour mouth', 280, 185, 680),
      ring('Ring 2 · gull climb', 680, 265, 1080),
      ring('Ring 3 · Sora shoulder', 1180, 395, 1520),
      ring('Ring 4 · downwind turn', 1520, 320, 880),
      ring('Ring 5 · homeward', 620, 235, 180),
    ],
  },
  {
    id: 2, name: 'Mail for Three Villages', timeOfDay: 0.22, wind: 4, windFrom: 2.4,
    parSeconds: 240, reward: 430, startRunway: 'emberwick', airborne: false,
    briefing: 'Crates for Emberwick and Terrace Town. A crate drifts with the wind — release early, release upwind.',
    objectives: [
      drop('Crate · Emberwick Town lamps', 380, -140),
      ring('Ring · terrace gate', -1250, 330, 1150),
      drop('Crate · Terrace Town lamps', -1980, 1420),
      ring('Ring · ferry reach', -1450, 360, 2250),
    ],
  },
  {
    id: 3, name: 'Volcano Survey', timeOfDay: 0.55, wind: 5, windFrom: 1.1,
    parSeconds: 260, reward: 520, startRunway: 'emberwick', airborne: true,
    briefing: 'Photograph the Sora crater low and slow, then put her down on the Terrace grass.',
    objectives: [
      ring('Ring · ash gate', 1050, 430, 1250),
      photo('Photo · Sora crater', 'sora'),
      ring('Ring · crater rim', 1650, 560, 2150),
      land('terrace'),
    ],
  },
  {
    id: 4, name: 'Storm Ferry North', timeOfDay: 0.42, wind: 9, windFrom: 3.6,
    parSeconds: 280, reward: 610, startRunway: 'terrace', airborne: true,
    briefing: 'Medicine for Far Ferry through the squall line. The cells shove hard — keep speed on and land into wind.',
    objectives: [
      ring('Ring · squall gate', -1550, 380, 2350),
      drop('Crate · Far Ferry lamps', -800, 3020),
      ring('Ring · gust line', -1250, 340, 2750),
      land('farferry'),
    ],
  },
  {
    id: 5, name: 'Lantern Night', timeOfDay: 0.98, wind: 3, windFrom: 5.2,
    parSeconds: 250, reward: 640, startRunway: 'emberwick', airborne: true,
    briefing: 'Fly the dark by lantern ring and lighthouse beam. Beacon Row is waiting for its crate.',
    objectives: [
      ring('Ring · dark water', 1050, 300, -650),
      ring('Ring · lighthouse turn', 1750, 330, -1050),
      drop('Crate · Beacon Row lamps', 1880, -1420),
      ring('Ring · homeward dark', 700, 320, -500),
    ],
  },
  {
    id: 6, name: 'Dawn Precision', timeOfDay: 0.06, wind: 6, windFrom: 4.4,
    parSeconds: 190, reward: 580, startRunway: 'beacon', airborne: true,
    briefing: 'Two gates and a short grass strip at first light. Flaps down, crosswind honest, grease it.',
    objectives: [
      ring('Ring · dawn gate', 800, 320, -350),
      ring('Ring · final approach', -60, 210, -880),
      land('emberwick'),
    ],
  },
  {
    id: 7, name: 'Ashfall Rescue', timeOfDay: 0.68, wind: 7, windFrom: 2.9,
    parSeconds: 270, reward: 720, startRunway: 'emberwick', airborne: true,
    briefing: 'Mount Kala is smoking harder. Drop supplies into Ashfall and photograph the crater before the ash closes in.',
    objectives: [
      ring('Ring · ashfall climb', -950, 420, -750),
      drop('Crate · Ashfall lamps', -1620, -980),
      photo('Photo · Kala crater', 'kala'),
    ],
  },
  {
    id: 8, name: 'Lantern Festival Finale', timeOfDay: 0.9, wind: 3.5, windFrom: 0.9,
    parSeconds: 240, reward: 850, startRunway: 'emberwick', airborne: true,
    briefing: 'The festival circuit: two rings over the lit villages, a portrait of the lighthouse, and a landing at Beacon Row.',
    objectives: [
      ring('Ring · festival gate', 650, 330, 350),
      ring('Ring · lighthouse waltz', 1820, 360, -980),
      { kind: 'photo', name: 'Photo · Lantern Rock Light', x: LIGHTHOUSE.x, y: 150, z: LIGHTHOUSE.z, radius: 700, islandId: 'lantern' },
      land('beacon'),
    ],
  },
  {
    id: 9, name: 'First Light Thermal Post', timeOfDay: 0.14, wind: 3, windFrom: 1.8,
    parSeconds: 300, reward: 900, startRunway: 'emberwick', airborne: true,
    briefing: 'Dawn mail on rising air: ride two thermals throttle-shut, thread the high post, and glide her home to Emberwick grass.',
    objectives: [
      ring('Ring · harbour thermal gate', 350, 280, 750),
      thermal('emberwick-lift'),
      ring('Ring · Sora high post', 1400, 560, 1900),
      thermal('sora-shoulder'),
      land('emberwick'),
    ],
  },
];

export const UPGRADES = [
  { id: 'engine', name: 'Brassheart Engine', blurb: '+12% thrust and top speed per level', baseCost: 420 },
  { id: 'wings', name: 'Long Lantern Wings', blurb: 'Lower stall speed, gentler turns per level', baseCost: 230 },
  { id: 'tank', name: 'Copper Saddle Tank', blurb: '+30% fuel endurance per level', baseCost: 340 },
  { id: 'hull', name: 'Riveted Ash Hull', blurb: '+35 hull and softer hard landings per level', baseCost: 240 },
  { id: 'rudder', name: 'Storm Rudder', blurb: 'Cuts gust shove and drift per level', baseCost: 200 },
];
export const MAX_UPGRADE_LEVEL = 3;
export const upgradeCost = (upgrade, level) => Math.round(upgrade.baseCost * (1 + level * 0.85));

export function campaignTotals() {
  const kinds = { ring: 0, drop: 0, photo: 0, land: 0, thermal: 0 };
  let objectives = 0;
  for (const sortie of SORTIES) {
    objectives += sortie.objectives.length;
    for (const objective of sortie.objectives) kinds[objective.kind] += 1;
  }
  return {
    sorties: SORTIES.length,
    objectives,
    kinds,
    islands: ISLANDS.length,
    volcanoes: VOLCANOES.length,
    strips: RUNWAYS.length,
    villages: VILLAGES.length,
    upgrades: UPGRADES.length,
    thermals: THERMALS.length,
    boats: BOATS.length,
    flocks: FLOCKS.length,
  };
}

export const runwayById = (id) => RUNWAYS.find((r) => r.id === id);
export const islandById = (id) => ISLANDS.find((i) => i.id === id);
export const thermalById = (id) => THERMALS.find((t) => t.id === id);

// Sky palettes keyed by time of day; render.js blends between stops.
export const SKY_STOPS = [
  { at: 0.0, top: '#2e4a7a', mid: '#e8906f', low: '#f7c489', sun: '#ffd9a0', haze: 'rgba(247,196,137,', light: 0.82 },
  { at: 0.25, top: '#3d7ac2', mid: '#8fc3e8', low: '#dceef7', sun: '#fff3d6', haze: 'rgba(220,238,247,', light: 1.0 },
  { at: 0.55, top: '#3570b8', mid: '#7fb6e4', low: '#d8ecf6', sun: '#fff6de', haze: 'rgba(216,236,246,', light: 1.0 },
  { at: 0.76, top: '#3b3f6e', mid: '#c96f4a', low: '#f2a65a', sun: '#ffb347', haze: 'rgba(242,166,90,', light: 0.78 },
  { at: 0.9, top: '#141c3a', mid: '#2c3560', low: '#57406b', sun: '#e8ecf7', haze: 'rgba(44,53,96,', light: 0.5 },
  { at: 1.0, top: '#0a1028', mid: '#1b2447', low: '#33294f', sun: '#e8ecf7', haze: 'rgba(27,36,71,', light: 0.44 },
];
