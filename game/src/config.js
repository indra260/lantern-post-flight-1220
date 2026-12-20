// Lantern Post: Volcano Mail Run — world data, sorties and upgrades.
// One fictional volcanic archipelago at dusk. Units: metres, seconds,
// knots on the dials. Heading 0 is north (+z), clockwise, as pilots read it.

export const WORLD = {
  seaLevel: 0,
  bound: 4600, // soft edge of the chart; the wind pushes you home past it
  gravity: 9.81,
  dayNames: ['late afternoon', 'golden hour', 'dusk', 'blue hour', 'lantern night', 'first light'],
};

export const PALETTE = {
  ink: '#10182e',
  indigo: '#1d2a52',
  duskSky: '#f2a65a',
  horizonGlow: '#ffd9a0',
  seaDeep: '#14425e',
  seaShallow: '#2e7d8c',
  sand: '#e8c98a',
  terraceLight: '#7fb069',
  terraceDark: '#4e7a4a',
  jungle: '#2f5d3a',
  rock: '#6b5d54',
  ash: '#8d857e',
  lava: '#ff7b3f',
  lantern: '#ffb84d',
  cream: '#fff3d6',
  signalRed: '#e4572e',
  brass: '#c9973f',
};

// Six islands, each with its own silhouette: home strip, two volcanoes,
// a terraced farming island, a lighthouse rock and the far ferry strip.
export const ISLANDS = [
  { name: 'Emberwick Home', x: 0, z: 0, radius: 1050, peak: 150, volcano: 0, village: 'Emberwick', hue: 0 },
  { name: 'Mount Sora', x: 2100, z: 1700, radius: 1250, peak: 640, volcano: 1, village: 'Sora Steps', hue: 1 },
  { name: 'Terrace Isle', x: -1900, z: 1500, radius: 1100, peak: 300, volcano: 0, village: 'Paddy Lane', hue: 2 },
  { name: 'Lantern Rock', x: 1500, z: -1500, radius: 620, peak: 210, volcano: 0, village: 'Beacon Row', hue: 3 },
  { name: 'Mount Kala', x: -2300, z: -1300, radius: 1350, peak: 720, volcano: 1, village: 'Ashfall', hue: 4 },
  { name: 'Far Ferry Isle', x: 300, z: 3300, radius: 1000, peak: 240, volcano: 0, village: 'North Ferry', hue: 5 },
];

// Grass strips. heading is the runway direction in radians (0 = north).
export const RUNWAYS = [
  { id: 'home', name: 'Emberwick Strip 36', x: 0, z: 120, heading: 0, length: 620, width: 64, elevation: 26 },
  { id: 'terrace', name: 'Paddy Lane Strip 09', x: -1900, z: 1320, heading: Math.PI / 2, length: 540, width: 56, elevation: 34 },
  { id: 'ferry', name: 'North Ferry Strip 18', x: 300, z: 3180, heading: Math.PI, length: 580, width: 60, elevation: 30 },
  { id: 'beacon', name: 'Beacon Row Strip 27', x: 1500, z: -1620, heading: -Math.PI / 2, length: 460, width: 52, elevation: 40 },
];

export const LIGHTHOUSE = { x: 1680, z: -1280, height: 120 };

// Villages sit on the shore terraces; each house is placed by the seeded
// scatter in world.js, these anchors only say where the lamps cluster.
export const VILLAGES = [
  { name: 'Emberwick', x: 260, z: -260, houses: 26 },
  { name: 'Sora Steps', x: 1560, z: 1180, houses: 20 },
  { name: 'Paddy Lane', x: -1620, z: 1780, houses: 22 },
  { name: 'Beacon Row', x: 1330, z: -1330, houses: 14 },
  { name: 'Ashfall', x: -1760, z: -820, houses: 18 },
  { name: 'North Ferry', x: 620, z: 2980, houses: 20 },
];

// The six sorties. Objective kinds: ring (fly through), drop (release a
// crate over the lamp circle), photo (low pass, press Space), land (put
// her down on the named strip). timeOfDay 0..1 drives sky and lamps.
export const SORTIES = [
  {
    id: 'ring-run',
    title: 'Sortie 1 · First Rings over Emberwick',
    brief: 'Thread 5 lantern rings north of home strip before the light goes.',
    timeOfDay: 0.32, wind: 2.5, fuel: 100, parSeconds: 150, reward: 120,
    objectives: [
      { kind: 'ring', x: 0, y: 210, z: 780, radius: 62, label: 'Ring 1 · harbour mouth' },
      { kind: 'ring', x: 260, y: 300, z: 1350, radius: 58, label: 'Ring 2 · gull climb' },
      { kind: 'ring', x: 700, y: 420, z: 1900, radius: 56, label: 'Ring 3 · Sora shoulder' },
      { kind: 'ring', x: 380, y: 330, z: 2450, radius: 54, label: 'Ring 4 · downwind turn' },
      { kind: 'ring', x: -60, y: 240, z: 1900, radius: 58, label: 'Ring 5 · homeward' },
    ],
  },
  {
    id: 'mail-drop',
    title: 'Sortie 2 · Mail for Three Villages',
    brief: 'Drop a crate into each lamp circle. Space releases; lead the target.',
    timeOfDay: 0.45, wind: 4, fuel: 100, parSeconds: 210, reward: 170,
    objectives: [
      { kind: 'drop', x: 260, y: 60, z: -260, radius: 120, label: 'Crate · Emberwick green' },
      { kind: 'drop', x: -1620, y: 80, z: 1780, radius: 120, label: 'Crate · Paddy Lane' },
      { kind: 'drop', x: 1560, y: 110, z: 1180, radius: 120, label: 'Crate · Sora Steps' },
    ],
  },
  {
    id: 'volcano-survey',
    title: 'Sortie 3 · Volcano Survey',
    brief: 'Photograph both craters low and slow. Space fires the camera.',
    timeOfDay: 0.55, wind: 5.5, fuel: 100, parSeconds: 240, reward: 220,
    objectives: [
      { kind: 'photo', x: 2100, y: 760, z: 1700, radius: 340, maxAlt: 980, label: 'Photo · Mount Sora crater' },
      { kind: 'photo', x: -2300, y: 850, z: -1300, radius: 360, maxAlt: 1080, label: 'Photo · Mount Kala crater' },
      { kind: 'ring', x: -700, y: 380, z: 200, radius: 56, label: 'Ring · ash gate home' },
    ],
  },
  {
    id: 'storm-ferry',
    title: 'Sortie 4 · Storm Ferry North',
    brief: 'A squall line sits over the channel. Ferry the medicine to North Ferry and land.',
    timeOfDay: 0.62, wind: 11, fuel: 100, parSeconds: 270, reward: 280,
    objectives: [
      { kind: 'ring', x: 120, y: 340, z: 1500, radius: 60, label: 'Ring · squall gap' },
      { kind: 'ring', x: 480, y: 300, z: 2350, radius: 58, label: 'Ring · ferry approach' },
      { kind: 'land', runway: 'ferry', x: 300, y: 30, z: 3180, radius: 300, label: 'Land · North Ferry Strip 18' },
    ],
  },
  {
    id: 'lantern-night',
    title: 'Sortie 5 · Lantern Night',
    brief: 'Night rings by lamp-light only. The lighthouse beam marks the turn.',
    timeOfDay: 0.85, wind: 3.5, fuel: 100, parSeconds: 240, reward: 330,
    objectives: [
      { kind: 'ring', x: 900, y: 320, z: -700, radius: 58, label: 'Ring · dark water' },
      { kind: 'ring', x: 1680, y: 300, z: -1280, radius: 56, label: 'Ring · lighthouse turn' },
      { kind: 'drop', x: 1330, y: 70, z: -1330, radius: 120, label: 'Crate · Beacon Row lamps' },
      { kind: 'ring', x: 500, y: 280, z: -500, radius: 58, label: 'Ring · homeward dark' },
    ],
  },
  {
    id: 'dawn-landing',
    title: 'Sortie 6 · Dawn Precision',
    brief: 'First light, thin fuel, one exact landing back on Emberwick 36.',
    timeOfDay: 0.97, wind: 6, fuel: 62, parSeconds: 210, reward: 420,
    objectives: [
      { kind: 'ring', x: -500, y: 360, z: 900, radius: 54, label: 'Ring · dawn gate' },
      { kind: 'ring', x: 0, y: 220, z: -650, radius: 52, label: 'Ring · final approach' },
      { kind: 'land', runway: 'home', x: 0, y: 26, z: 120, radius: 320, label: 'Land · Emberwick Strip 36' },
    ],
  },
];

// Hangar upgrades, bought with sortie credits between flights. Each has
// three levels; the effect text is what physics.js actually applies.
export const UPGRADES = [
  { id: 'engine', name: 'Brassheart Engine', icon: 'ENG', max: 3, cost: [140, 260, 420],
    blurb: '+12% thrust and top speed per level' },
  { id: 'wings', name: 'Long Lantern Wings', icon: 'WNG', max: 3, cost: [120, 230, 380],
    blurb: 'Lower stall speed, gentler turns per level' },
  { id: 'tank', name: 'Copper Saddle Tank', icon: 'TNK', max: 3, cost: [110, 210, 340],
    blurb: '+30% fuel burn time per level' },
  { id: 'hull', name: 'Riveted Ash Hull', icon: 'HUL', max: 3, cost: [130, 240, 390],
    blurb: '+35 hull and softer hard landings per level' },
  { id: 'rudder', name: 'Storm Rudder', icon: 'RDR', max: 3, cost: [100, 200, 330],
    blurb: 'Cuts gust shove and drift per level' },
];

export const PLANE = {
  name: 'LP-3 “Moth”',
  maxSpeed: 72, // m/s at full throttle, before upgrades
  stallSpeed: 21,
  cruiseThrottle: 0.62,
  turnRate: 0.62, // rad/s at full bank
  pitchRate: 0.55,
  climbRate: 13,
};

export const CONTROLS = [
  ['← → or A D', 'bank and turn'],
  ['↑ ↓ or W S', 'climb / descend'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Space', 'drop crate · take photo'],
  ['F', 'flaps / air brake'],
  ['C', 'chase ⇄ cockpit camera'],
  ['Mouse drag', 'steer (optional)'],
  ['P · M · R', 'pause · mute · restart sortie'],
];
