// Custom 3D projection renderer: smooth-shaded heightfield terrain,
// smoking volcanoes, a sweeping lighthouse beam, lantern rings,
// thermal columns, mail boats, gull flocks and the Moth herself
// drawn as a built aeroplane. No engine, no assets — every pixel is
// projected from the same deterministic world the physics flies.

import { BALLOONS, BOATS, FLOCKS, ISLANDS, LIGHTHOUSE, RUNWAYS, SKY_STOPS, THERMALS, VOLCANOES } from './config.js';
import { clamp, lerp } from './physics.js';
import { terrainHeight, valueNoise } from './world.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mixRgb = (a, b, t) => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
];
const rgbCss = (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
const shade = (c, factor) => c.map((v) => clamp(Math.round(v * factor), 0, 255));

// Blend the sky palette for a time of day (0 dawn … 1 deep night).
export function skyPalette(timeOfDay) {
  const stops = SKY_STOPS;
  let lower = stops[0];
  let upper = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (timeOfDay >= stops[i].at && timeOfDay <= stops[i + 1].at) {
      lower = stops[i];
      upper = stops[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, upper.at - lower.at);
  const t = clamp((timeOfDay - lower.at) / span, 0, 1);
  const blend = (key) => mixRgb(hexToRgb(lower[key]), hexToRgb(upper[key]), t);
  return {
    top: blend('top'), mid: blend('mid'), low: blend('low'), sun: blend('sun'),
    light: lerp(lower.light, upper.light, t),
    night: clamp((timeOfDay - 0.82) / 0.18, 0, 1),
    dusk: clamp(1 - Math.abs(timeOfDay - 0.76) / 0.16, 0, 1),
  };
}

// Camera rig: chase sits back and a little above so the Moth reads as
// an aeroplane in a landscape, not a decal filling the frame.
export function makeCamera(plane, mode, width, height) {
  const fwdX = Math.sin(plane.heading);
  const fwdZ = Math.cos(plane.heading);
  const rightX = Math.cos(plane.heading);
  const rightZ = -Math.sin(plane.heading);
  const back = mode === 'cockpit' ? 2 : 50;
  const up = mode === 'cockpit' ? 3.2 : 14;
  const camX = plane.x - fwdX * back;
  const camZ = plane.z - fwdZ * back;
  let camY = plane.y + up;
  if (mode !== 'cockpit') camY = Math.max(camY, terrainHeight(camX, camZ) + 9);
  return {
    x: camX, y: camY, z: camZ,
    heading: plane.heading, fwdX, fwdZ, rightX, rightZ,
    pitchDown: mode === 'cockpit' ? 0.045 : 0.12,
    roll: mode === 'cockpit' ? -plane.bank * 0.85 : -plane.bank * 0.55,
    focal: height * 1.06,
    cx: width / 2, cy: height / 2,
    width, height, mode,
  };
}

// World point -> screen point, or null behind the camera.
export function project(camera, x, y, z) {
  const dx = x - camera.x;
  const dy = y - camera.y;
  const dz = z - camera.z;
  const side = dx * camera.rightX + dz * camera.rightZ;
  const ahead = dx * camera.fwdX + dz * camera.fwdZ;
  if (ahead < 4) return null;
  const cosP = Math.cos(camera.pitchDown);
  const sinP = Math.sin(camera.pitchDown);
  const up = dy * cosP + ahead * sinP;
  const depth = ahead * cosP - dy * sinP;
  if (depth < 4) return null;
  let sx = camera.cx + (side * camera.focal) / depth;
  let sy = camera.cy - (up * camera.focal) / depth;
  if (camera.roll !== 0) {
    const rx = sx - camera.cx;
    const ry = sy - camera.cy;
    const cosR = Math.cos(camera.roll);
    const sinR = Math.sin(camera.roll);
    sx = camera.cx + rx * cosR - ry * sinR;
    sy = camera.cy + rx * sinR + ry * cosR;
  }
  return { x: sx, y: sy, depth, scale: camera.focal / depth };
}

function drawSky(ctx, camera, palette, plane, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, camera.height);
  gradient.addColorStop(0, rgbCss(palette.top));
  gradient.addColorStop(0.52, rgbCss(palette.mid));
  gradient.addColorStop(0.78, rgbCss(palette.low));
  gradient.addColorStop(1, rgbCss(shade(palette.low, 0.82)));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, camera.width, camera.height);

  // Stars fade in with the night; positions are a fixed hash of direction.
  if (palette.night > 0.05) {
    for (let i = 0; i < 150; i++) {
      const az = valueNoise(i * 3.1, 7, 1) * Math.PI * 2;
      const el = 0.12 + valueNoise(3, i * 2.7, 1) * 0.75;
      let rel = az - plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.1) continue;
      const sx = camera.cx + Math.tan(rel) * camera.focal;
      const sy = camera.cy - Math.tan(el - camera.pitchDown) * camera.focal;
      const twinkle = 0.6 + 0.4 * Math.sin(time * 2 + i * 1.7);
      ctx.fillStyle = `rgba(235,240,255,${0.85 * palette.night * twinkle})`;
      ctx.fillRect(sx, sy, i % 9 === 0 ? 2.4 : 1.5, i % 9 === 0 ? 2.4 : 1.5);
    }
  }

  // Sun by day and dusk, moon by night — both ride the heading.
  const sunAzimuth = 4.15; // west-ish: dusk sorties fly into the light
  let rel = sunAzimuth - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sx = camera.cx + Math.tan(rel) * camera.focal;
    const elevation = palette.night > 0.5 ? 0.42 : 0.16 + (1 - palette.dusk) * 0.3;
    const sy = camera.cy - Math.tan(elevation - camera.pitchDown) * camera.focal;
    const radius = palette.night > 0.5 ? 30 : 44;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, radius * 4.2);
    glow.addColorStop(0, rgbCss(palette.sun, palette.night > 0.5 ? 0.5 : 0.85));
    glow.addColorStop(1, rgbCss(palette.sun, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - radius * 4.2, sy - radius * 4.2, radius * 8.4, radius * 8.4);
    ctx.fillStyle = rgbCss(palette.sun);
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
    if (palette.night > 0.5) {
      ctx.fillStyle = rgbCss(palette.top, 0.92);
      ctx.beginPath();
      ctx.arc(sx + radius * 0.45, sy - radius * 0.18, radius * 0.86, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Drifting cloud banks: clustered puffs at fixed world anchors.
  ctx.fillStyle = rgbCss(mixRgb(palette.low, [255, 255, 255], 0.35), 0.34 - palette.night * 0.2);
  for (let i = 0; i < 26; i++) {
    const anchorX = (valueNoise(i * 7.3, 1, 1) - 0.5) * 9000 + Math.sin(time * 0.004 + i) * 120;
    const anchorZ = (valueNoise(2, i * 5.9, 1) - 0.5) * 9000;
    const anchorY = 620 + valueNoise(i, 9, 1) * 320;
    const point = project(camera, anchorX, anchorY, anchorZ);
    if (!point || point.depth > 7000) continue;
    const w = 250 * point.scale;
    const h = 26 * point.scale;
    if (w < 8) continue;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, w, h, 0, 0, Math.PI * 2);
    ctx.ellipse(point.x - w * 0.45, point.y + h * 0.4, w * 0.62, h * 0.8, 0, 0, Math.PI * 2);
    ctx.ellipse(point.x + w * 0.5, point.y + h * 0.35, w * 0.58, h * 0.75, 0, 0, Math.PI * 2);
    ctx.ellipse(point.x - w * 0.12, point.y - h * 0.55, w * 0.5, h * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

const SEA_DEEP = [24, 74, 110];
const SEA_SHALLOW = [46, 128, 150];
const SAND = [222, 199, 148];
const GRASS_LOW = [96, 152, 84];
const GRASS_HIGH = [70, 122, 72];
const TERRACE_A = [128, 172, 92];
const TERRACE_B = [196, 178, 96];
const FOREST = [48, 98, 62];
const ROCK = [122, 108, 96];
const ASH = [74, 66, 64];
const CRATER_GLOW = [232, 102, 44];

function terrainColour(x, z, height, slope, palette, time) {
  let colour;
  if (height < 1.2) {
    const depthShade = clamp(1 - Math.abs(height) / 70, 0.25, 1);
    colour = mixRgb(SEA_DEEP, SEA_SHALLOW, depthShade);
    // Sun glitter path on the water.
    const glitter = valueNoise(x * 0.6 + time * 14, z * 0.6, 26);
    if (glitter > 0.86) colour = mixRgb(colour, palette.sun, 0.35 * (1 - palette.night));
    if (height > -2.5) colour = mixRgb(colour, [235, 242, 238], 0.55); // foam line
  } else if (height < 7) {
    colour = SAND;
  } else {
    const terrace = ISLANDS[1];
    const nearTerrace = Math.hypot(x - terrace.x, z - terrace.z) < terrace.radius * 0.92;
    if (nearTerrace && height < 225) {
      colour = Math.floor(height / 24) % 2 === 0 ? TERRACE_A : TERRACE_B;
    } else if (height < 150) {
      colour = mixRgb(GRASS_LOW, GRASS_HIGH, clamp(height / 150, 0, 1));
    } else if (height < 300) {
      colour = mixRgb(GRASS_HIGH, FOREST, clamp((height - 150) / 150, 0, 1));
    } else if (height < 470) {
      colour = mixRgb(FOREST, ROCK, clamp((height - 300) / 170, 0, 1));
    } else {
      colour = mixRgb(ROCK, ASH, clamp((height - 470) / 180, 0, 1));
    }
    // Contour shading: faint bands every 45 m so slopes read as land.
    const band = Math.abs(((height / 45) % 1) - 0.5);
    if (band > 0.46) colour = shade(colour, 0.93);
    for (const volcano of VOLCANOES) {
      const dist = Math.hypot(x - volcano.x, z - volcano.z);
      if (dist < 210) {
        const heat = clamp(1 - dist / 210, 0, 1);
        colour = mixRgb(colour, CRATER_GLOW, heat * heat * (0.55 + palette.night * 0.45));
      }
    }
    const grain = valueNoise(x, z, 90);
    colour = shade(colour, 0.92 + grain * 0.16);
  }
  colour = shade(colour, palette.light * clamp(1.06 - slope * 0.55, 0.55, 1.12));
  return colour;
}

function drawTerrain(ctx, camera, palette, time) {
  const rows = 52;
  const cols = 72;
  const depths = [];
  for (let i = 0; i < rows; i++) depths.push(24 * Math.pow(6800 / 24, i / (rows - 1)));
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const depth = depths[r];
    const halfWidth = depth * 1.02 + 30;
    const rowPoints = [];
    for (let c = 0; c <= cols; c++) {
      const lateral = -halfWidth + (c / cols) * halfWidth * 2;
      const wx = camera.x + camera.fwdX * depth + camera.rightX * lateral;
      const wz = camera.z + camera.fwdZ * depth + camera.rightZ * lateral;
      const wy = Math.max(terrainHeight(wx, wz), 0);
      rowPoints.push({ wx, wz, wy, screen: project(camera, wx, wy, wz) });
    }
    grid.push(rowPoints);
  }
  const hazeColour = mixRgb(palette.low, palette.mid, 0.45);
  for (let r = rows - 2; r >= 0; r--) {
    const depth = depths[r];
    const hazeT = clamp(Math.pow(depth / 6800, 1.35) * 0.92, 0, 0.92);
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c];
      const e = grid[r + 1][c + 1];
      if (!a.screen || !b.screen || !d.screen || !e.screen) continue;
      const meanHeight = (a.wy + b.wy + d.wy + e.wy) / 4;
      const slope = clamp(Math.abs(e.wy - a.wy) / Math.max(30, depth * 0.24), 0, 1);
      let colour = terrainColour((a.wx + e.wx) / 2, (a.wz + e.wz) / 2, meanHeight, slope, palette, time);
      colour = mixRgb(colour, hazeColour, hazeT);
      ctx.fillStyle = rgbCss(colour);
      ctx.strokeStyle = rgbCss(colour);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.screen.x, a.screen.y);
      ctx.lineTo(b.screen.x, b.screen.y);
      ctx.lineTo(e.screen.x, e.screen.y);
      ctx.lineTo(d.screen.x, d.screen.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function groundPolygon(ctx, camera, corners, fill) {
  const points = corners.map(([x, y, z]) => project(camera, x, y, z));
  if (points.some((p) => !p)) return null;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fill();
  return points;
}

function drawRunways(ctx, camera, palette, time, activeRunwayId) {
  for (const runway of RUNWAYS) {
    const centre = project(camera, runway.x, runway.elevation, runway.z);
    if (!centre || centre.depth > 5200) continue;
    const sinH = Math.sin(runway.heading);
    const cosH = Math.cos(runway.heading);
    const corner = (along, across, lift = 0.6) => [
      runway.x + sinH * along + cosH * across,
      runway.elevation + lift,
      runway.z + cosH * along - sinH * across,
    ];
    const halfL = runway.length / 2;
    const halfW = runway.width / 2;
    // Pale mown grass, unmistakably a strip and not a road.
    groundPolygon(ctx, camera,
      [corner(-halfL, -halfW), corner(-halfL, halfW), corner(halfL, halfW), corner(halfL, -halfW)],
      rgbCss(shade([206, 196, 138], palette.light)));
    groundPolygon(ctx, camera,
      [corner(-halfL, -halfW * 0.55), corner(-halfL, halfW * 0.55), corner(halfL, halfW * 0.55), corner(halfL, -halfW * 0.55)],
      rgbCss(shade([188, 178, 116], palette.light)));
    // Threshold bars and centreline dashes.
    for (const end of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const along = end * (halfL - 16);
        groundPolygon(ctx, camera,
          [corner(along - 9, i * 7 - 2.4, 0.9), corner(along - 9, i * 7 + 2.4, 0.9),
           corner(along + 9, i * 7 + 2.4, 0.9), corner(along + 9, i * 7 - 2.4, 0.9)],
          'rgba(250,248,238,0.95)');
      }
    }
    for (let i = 0; i < 7; i++) {
      const along = -halfL + 60 + i * ((runway.length - 120) / 6);
      groundPolygon(ctx, camera,
        [corner(along - 13, -1.8, 0.9), corner(along - 13, 1.8, 0.9),
         corner(along + 13, 1.8, 0.9), corner(along + 13, -1.8, 0.9)],
        'rgba(250,248,238,0.8)');
    }
    // Windsock beside the threshold, streaming with the breeze.
    const sockBase = corner(-halfL + 30, halfW + 16, 0);
    const basePoint = project(camera, sockBase[0], runway.elevation, sockBase[2]);
    const topPoint = project(camera, sockBase[0], runway.elevation + 13, sockBase[2]);
    if (basePoint && topPoint && centre.depth < 2600) {
      ctx.strokeStyle = 'rgba(240,240,235,0.9)';
      ctx.lineWidth = Math.max(1, 0.5 * centre.scale);
      ctx.beginPath();
      ctx.moveTo(basePoint.x, basePoint.y);
      ctx.lineTo(topPoint.x, topPoint.y);
      ctx.stroke();
      const flutter = Math.sin(time * 6) * 0.12;
      const sockLength = 11 * centre.scale;
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.moveTo(topPoint.x, topPoint.y);
      ctx.lineTo(topPoint.x + sockLength, topPoint.y + sockLength * (0.16 + flutter));
      ctx.lineTo(topPoint.x, topPoint.y + 2.6 * centre.scale);
      ctx.closePath();
      ctx.fill();
    }
    if (runway.id === activeRunwayId) {
      // Approach lanterns: a lit funnel down the final.
      for (let i = 1; i <= 5; i++) {
        const along = -halfL - i * 95;
        const y = runway.elevation + i * 17;
        for (const side of [-1, 1]) {
          const [lx, , lz] = corner(along, side * (halfW + 10 + i * 3));
          const point = project(camera, lx, y, lz);
          if (!point) continue;
          const pulse = 0.75 + 0.25 * Math.sin(time * 4 - i * 0.9);
          ctx.fillStyle = `rgba(255,190,90,${0.9 * pulse})`;
          ctx.beginPath();
          ctx.arc(point.x, point.y, Math.max(2, 2.6 * point.scale), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawSmokePlumes(ctx, camera, palette, time, wind) {
  for (const volcano of VOLCANOES) {
    const craterY = terrainHeight(volcano.x, volcano.z);
    // Lava streaks down the cone.
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const angle = i * 1.37 + volcano.x * 0.001;
      ctx.strokeStyle = `rgba(240,110,46,${0.5 + palette.night * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      let started = false;
      for (let s = 0; s <= 6; s++) {
        const dist = 60 + s * 68;
        const x = volcano.x + Math.cos(angle + s * 0.05) * dist;
        const z = volcano.z + Math.sin(angle + s * 0.05) * dist;
        const point = project(camera, x, terrainHeight(x, z) + 3, z);
        if (!point) { started = false; continue; }
        if (!started) { ctx.moveTo(point.x, point.y); started = true; }
        else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
    }
    // The plume: puffs rise, swell and drift downwind, looping.
    for (let i = 24; i >= 0; i--) {
      const phase = (i / 25 + time * 0.016) % 1;
      const rise = phase * 460;
      const driftX = wind.wx * phase * 26 + Math.sin(time * 0.5 + i) * 14 * phase;
      const driftZ = wind.wz * phase * 26;
      const point = project(camera,
        volcano.x + driftX, craterY + 26 + rise, volcano.z + driftZ);
      if (!point || point.depth > 7500) continue;
      const radius = (26 + phase * 130) * point.scale;
      if (radius < 2) continue;
      const alpha = 0.36 * (1 - phase * 0.75) * (1 - palette.night * 0.35);
      const grey = Math.round(lerp(96, 196, phase) * (0.55 + palette.light * 0.45));
      ctx.fillStyle = `rgba(${grey},${grey - 4},${grey - 8},${alpha})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.arc(point.x - radius * 0.55, point.y + radius * 0.22, radius * 0.68, 0, Math.PI * 2);
      ctx.arc(point.x + radius * 0.55, point.y + radius * 0.18, radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crater glow breathing at the summit.
    const glowPoint = project(camera, volcano.x, craterY + 14, volcano.z);
    if (glowPoint) {
      const pulse = 0.7 + 0.3 * Math.sin(time * 1.8 + volcano.x);
      const radius = 52 * glowPoint.scale * pulse;
      const glow = ctx.createRadialGradient(glowPoint.x, glowPoint.y, 2, glowPoint.x, glowPoint.y, Math.max(6, radius));
      glow.addColorStop(0, `rgba(255,140,60,${0.55 + palette.night * 0.35})`);
      glow.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(glowPoint.x - radius, glowPoint.y - radius, radius * 2, radius * 2);
    }
  }
}

function drawLighthouse(ctx, camera, palette, time) {
  const baseY = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const base = project(camera, LIGHTHOUSE.x, baseY, LIGHTHOUSE.z);
  if (!base || base.depth > 6500) return;
  const lampY = baseY + LIGHTHOUSE.height;
  const lamp = project(camera, LIGHTHOUSE.x, lampY, LIGHTHOUSE.z);
  if (!lamp) return;
  const w = Math.max(2.2, 7.5 * base.scale);
  // Striped tower, stacked bands so it reads at any distance.
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y0 = baseY + (LIGHTHOUSE.height * i) / bands;
    const y1 = baseY + (LIGHTHOUSE.height * (i + 1)) / bands;
    const p0 = project(camera, LIGHTHOUSE.x, y0, LIGHTHOUSE.z);
    const p1 = project(camera, LIGHTHOUSE.x, y1, LIGHTHOUSE.z);
    if (!p0 || !p1) continue;
    const taper = 1 - i * 0.055;
    ctx.fillStyle = i % 2 === 0
      ? rgbCss(shade([238, 232, 220], 0.45 + palette.light * 0.55))
      : rgbCss(shade([196, 64, 48], 0.45 + palette.light * 0.55));
    ctx.fillRect(p1.x - (w * taper) / 2, p1.y, w * taper, p0.y - p1.y + 1);
  }
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(lamp.x - w * 0.42, lamp.y - w * 0.85, w * 0.84, w * 0.85);
  ctx.beginPath();
  ctx.moveTo(lamp.x - w * 0.55, lamp.y - w * 0.85);
  ctx.lineTo(lamp.x, lamp.y - w * 1.5);
  ctx.lineTo(lamp.x + w * 0.55, lamp.y - w * 0.85);
  ctx.closePath();
  ctx.fill();
  // The beam sweeps the water; at dusk and night it is the landmark.
  const beamStrength = 0.25 + palette.night * 0.75 + palette.dusk * 0.3;
  const azimuth = time * 0.45;
  for (const flip of [0, Math.PI]) {
    const endX = LIGHTHOUSE.x + Math.sin(azimuth + flip) * 1150;
    const endZ = LIGHTHOUSE.z + Math.cos(azimuth + flip) * 1150;
    const end = project(camera, endX, Math.max(terrainHeight(endX, endZ), 0) + 6, endZ);
    if (!end) continue;
    const spread = Math.max(6, 90 * end.scale);
    const gradient = ctx.createLinearGradient(lamp.x, lamp.y, end.x, end.y);
    gradient.addColorStop(0, `rgba(255,226,150,${0.5 * beamStrength})`);
    gradient.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y - w * 0.4);
    ctx.lineTo(end.x, end.y - spread);
    ctx.lineTo(end.x, end.y + spread);
    ctx.closePath();
    ctx.fill();
  }
  const glowR = Math.max(10, 46 * lamp.scale);
  const lampGlow = ctx.createRadialGradient(lamp.x, lamp.y - w * 0.4, 1, lamp.x, lamp.y - w * 0.4, glowR);
  lampGlow.addColorStop(0, `rgba(255,236,170,${0.95 * beamStrength})`);
  lampGlow.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(lamp.x - glowR, lamp.y - w * 0.4 - glowR, glowR * 2, glowR * 2);
}

// Mail boats: hull, sail and a foam wake on the channels.
function drawBoats(ctx, camera, palette, time) {
  for (const boat of BOATS) {
    const drift = Math.sin(time * 0.05 + boat.x) * 30;
    const bx = boat.x + Math.sin(boat.heading) * drift;
    const bz = boat.z + Math.cos(boat.heading) * drift;
    const point = project(camera, bx, 2, bz);
    if (!point || point.depth > 4600) continue;
    const s = point.scale;
    if (s < 0.02) continue;
    // Wake: two foam lines trailing astern.
    ctx.strokeStyle = `rgba(235,244,246,${0.5 * (1 - palette.night * 0.6)})`;
    ctx.lineWidth = Math.max(1, 1.4 * s);
    for (const side of [-1, 1]) {
      const sternX = bx - Math.sin(boat.heading) * 90 + Math.cos(boat.heading) * side * 26;
      const sternZ = bz - Math.cos(boat.heading) * 90 - Math.sin(boat.heading) * side * 26;
      const stern = project(camera, sternX, 1, sternZ);
      if (!stern) continue;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(stern.x, stern.y);
      ctx.stroke();
    }
    const bob = Math.sin(time * 1.1 + boat.z) * 0.8 * s;
    // Hull.
    ctx.fillStyle = rgbCss(shade([122, 82, 52], 0.45 + palette.light * 0.55));
    ctx.beginPath();
    ctx.moveTo(point.x - 13 * s, point.y + bob);
    ctx.lineTo(point.x + 13 * s, point.y + bob);
    ctx.lineTo(point.x + 8 * s, point.y + 5 * s + bob);
    ctx.lineTo(point.x - 8 * s, point.y + 5 * s + bob);
    ctx.closePath();
    ctx.fill();
    // Mast and sail.
    ctx.strokeStyle = 'rgba(70,52,36,0.9)';
    ctx.lineWidth = Math.max(1, 0.7 * s);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y + bob);
    ctx.lineTo(point.x, point.y - 26 * s + bob);
    ctx.stroke();
    ctx.fillStyle = rgbCss(shade(hexToRgb(boat.sail), 0.5 + palette.light * 0.5));
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - 26 * s + bob);
    ctx.lineTo(point.x + 11 * s, point.y - 2 * s + bob);
    ctx.lineTo(point.x, point.y - 2 * s + bob);
    ctx.closePath();
    ctx.fill();
    // Stern lantern, lit at dusk and night.
    if (palette.night > 0.1 || palette.dusk > 0.3) {
      ctx.fillStyle = `rgba(255,190,90,${0.5 + palette.night * 0.5})`;
      ctx.beginPath();
      ctx.arc(point.x - 12 * s, point.y - 4 * s + bob, Math.max(1.4, 1.8 * s), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Gull flocks wheeling in a loose V over the harbours.
function drawFlocks(ctx, camera, palette, time) {
  ctx.strokeStyle = `rgba(245,248,250,${0.85 - palette.night * 0.55})`;
  ctx.lineCap = 'round';
  for (const flock of FLOCKS) {
    const angle = time * 0.11 + flock.phase;
    const cx = flock.x + Math.cos(angle) * flock.radius * 0.4;
    const cz = flock.z + Math.sin(angle) * flock.radius * 0.4;
    for (let i = 0; i < flock.count; i++) {
      const rank = Math.ceil(i / 2);
      const side = i === 0 ? 0 : (i % 2 === 0 ? 1 : -1);
      const bx = cx - Math.cos(angle) * rank * 26 + Math.cos(angle + Math.PI / 2) * side * rank * 22;
      const bz = cz - Math.sin(angle) * rank * 26 + Math.sin(angle + Math.PI / 2) * side * rank * 22;
      const by = flock.y + Math.sin(time * 0.7 + i * 1.4 + flock.phase) * 9;
      const point = project(camera, bx, by, bz);
      if (!point || point.depth > 3800) continue;
      const wing = Math.max(2, 5.5 * point.scale);
      const flap = Math.sin(time * 7 + i * 1.1) * wing * 0.45;
      ctx.lineWidth = Math.max(1, 0.55 * point.scale);
      ctx.beginPath();
      ctx.moveTo(point.x - wing, point.y - flap);
      ctx.quadraticCurveTo(point.x - wing * 0.3, point.y + wing * 0.18, point.x, point.y);
      ctx.quadraticCurveTo(point.x + wing * 0.3, point.y + wing * 0.18, point.x + wing, point.y - flap);
      ctx.stroke();
    }
  }
}

// Thermal columns: stacked translucent rings spiralling upward, with
// drifting seed motes — visible rising air you can aim a circle at.
function drawThermals(ctx, camera, palette, time, activeThermalId) {
  for (const column of THERMALS) {
    const ground = Math.max(terrainHeight(column.x, column.z), 0);
    const base = project(camera, column.x, ground + 30, column.z);
    if (!base || base.depth > 5600) continue;
    const active = column.id === activeThermalId;
    const strength = active ? 1 : 0.45;
    for (let i = 0; i < 7; i++) {
      const phase = (i / 7 + time * 0.055) % 1;
      const y = ground + 40 + phase * (column.top - ground - 80);
      const point = project(camera, column.x, y, column.z);
      if (!point) continue;
      const radius = column.radius * (0.45 + phase * 0.5) * point.scale;
      if (radius < 3) continue;
      const alpha = (1 - phase) * 0.34 * strength * (1 - palette.night * 0.55);
      ctx.strokeStyle = `rgba(255,214,150,${alpha})`;
      ctx.lineWidth = Math.max(1.2, radius * 0.035);
      ctx.beginPath();
      ctx.ellipse(point.x, point.y, radius, radius * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      // A mote riding the spiral.
      const moteAngle = time * 1.6 + i * 2.4;
      const mx = point.x + Math.cos(moteAngle) * radius * 0.8;
      const my = point.y + Math.sin(moteAngle) * radius * 0.19;
      ctx.fillStyle = `rgba(255,230,180,${alpha * 2.2})`;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.3, radius * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
    if (active) {
      const top = project(camera, column.x, column.top - 60, column.z);
      if (top) drawObjectiveLabel(ctx, top.x, top.y - 18, `Thermal · ${column.name}`);
    }
  }
}

function drawSetDressing(ctx, camera, world, palette, time) {
  const items = [];
  for (const tree of world.trees) {
    const point = project(camera, tree.x, tree.y, tree.z);
    if (point && point.depth < 3000) items.push({ kind: 'tree', item: tree, point });
  }
  for (const house of world.houses) {
    const point = project(camera, house.x, house.y, house.z);
    if (point && point.depth < 3400) items.push({ kind: 'house', item: house, point });
  }
  for (const lantern of world.lanterns) {
    const point = project(camera, lantern.x, lantern.y, lantern.z);
    if (point && point.depth < 2400) items.push({ kind: 'lantern', item: lantern, point });
  }
  items.sort((a, b) => b.point.depth - a.point.depth);
  const windowGlow = 0.25 + palette.night * 0.75 + palette.dusk * 0.45;
  for (const { kind, item, point } of items) {
    if (kind === 'tree') {
      const h = item.size * point.scale * 1.7;
      if (h < 1.6) continue;
      const tone = shade([44 + item.tone * 30, 96 + item.tone * 34, 56], 0.4 + palette.light * 0.6);
      ctx.fillStyle = rgbCss(tone);
      ctx.beginPath();
      if (item.pine) {
        ctx.moveTo(point.x, point.y - h);
        ctx.lineTo(point.x - h * 0.34, point.y);
        ctx.lineTo(point.x + h * 0.34, point.y);
      } else {
        ctx.arc(point.x, point.y - h * 0.55, h * 0.42, 0, Math.PI * 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgbCss(shade(tone, 0.72));
      ctx.fillRect(point.x - h * 0.045, point.y - h * 0.16, h * 0.09, h * 0.16);
    } else if (kind === 'house') {
      const w = item.size * point.scale;
      const h = w * 0.62;
      if (w < 2) continue;
      ctx.fillStyle = rgbCss(shade([232, 220, 196], 0.42 + palette.light * 0.58));
      ctx.fillRect(point.x - w / 2, point.y - h, w, h);
      ctx.fillStyle = rgbCss(shade(hexToRgb(item.roof), 0.42 + palette.light * 0.58));
      ctx.beginPath();
      ctx.moveTo(point.x - w * 0.62, point.y - h);
      ctx.lineTo(point.x, point.y - h - w * 0.42);
      ctx.lineTo(point.x + w * 0.62, point.y - h);
      ctx.closePath();
      ctx.fill();
      if (item.lit && w > 5) {
        ctx.fillStyle = `rgba(255,196,96,${windowGlow})`;
        ctx.fillRect(point.x - w * 0.3, point.y - h * 0.68, w * 0.2, h * 0.34);
        ctx.fillRect(point.x + w * 0.12, point.y - h * 0.68, w * 0.2, h * 0.34);
      }
      // Chimney smoke curling up at dusk, when the stoves are lit.
      if (item.chimney && w > 9 && palette.night < 0.8) {
        for (let p = 0; p < 3; p++) {
          const phase = ((time * 0.14 + p / 3 + item.x * 0.01) % 1 + 1) % 1;
          ctx.fillStyle = `rgba(226,222,216,${0.34 * (1 - phase)})`;
          ctx.beginPath();
          ctx.arc(point.x + w * 0.28 + phase * w * 0.5,
            point.y - h - w * 0.42 - phase * w * 1.1,
            w * (0.1 + phase * 0.16), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      const flicker = 0.72 + 0.28 * Math.sin(time * 3.1 + item.phase * 4);
      const r = Math.max(1.1, 1.7 * point.scale);
      ctx.fillStyle = `rgba(255,178,84,${(0.35 + palette.night * 0.6 + palette.dusk * 0.3) * flicker})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBalloons(ctx, camera, palette, time) {
  for (const balloon of BALLOONS) {
    const bob = Math.sin(time * 0.5 + balloon.x) * 6;
    const point = project(camera, balloon.x, balloon.y + bob, balloon.z);
    if (!point || point.depth > 4200) continue;
    const r = 17 * point.scale;
    if (r < 2) continue;
    for (let stripe = -2; stripe <= 2; stripe++) {
      ctx.fillStyle = stripe % 2 === 0 ? balloon.hue : '#f3e5cf';
      ctx.beginPath();
      ctx.ellipse(point.x + stripe * r * 0.36, point.y, r * 0.4, r * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(60,44,32,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(point.x - r * 0.4, point.y + r * 0.95);
    ctx.lineTo(point.x - r * 0.24, point.y + r * 1.55);
    ctx.moveTo(point.x + r * 0.4, point.y + r * 0.95);
    ctx.lineTo(point.x + r * 0.24, point.y + r * 1.55);
    ctx.stroke();
    ctx.fillStyle = '#7a5c3e';
    ctx.fillRect(point.x - r * 0.3, point.y + r * 1.55, r * 0.6, r * 0.42);
  }
}

function drawObjective(ctx, camera, objective, palette, time) {
  if (!objective) return;
  if (objective.kind === 'ring') {
    const centre = project(camera, objective.x, objective.y, objective.z);
    if (!centre) return;
    const radius = objective.radius * centre.scale;
    const pulse = 1 + Math.sin(time * 2.6) * 0.03;
    ctx.strokeStyle = 'rgba(255,196,92,0.95)';
    ctx.lineWidth = Math.max(2, radius * 0.045);
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,160,0.5)';
    ctx.lineWidth = Math.max(1, radius * 0.1);
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Guide chevrons inside the ring, pointing the way through.
    ctx.strokeStyle = 'rgba(255,226,160,0.75)';
    ctx.lineWidth = Math.max(1.6, radius * 0.035);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const cy = centre.y + radius * (0.34 - i * 0.34) + Math.sin(time * 3 - i) * radius * 0.03;
      const w = radius * (0.3 - i * 0.05);
      ctx.beginPath();
      ctx.moveTo(centre.x - w, cy + radius * 0.13);
      ctx.lineTo(centre.x, cy - radius * 0.13);
      ctx.lineTo(centre.x + w, cy + radius * 0.13);
      ctx.stroke();
    }
    // Lanterns strung around the ring, chasing.
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2 + time * 0.25;
      const lx = centre.x + Math.cos(angle) * radius * pulse;
      const ly = centre.y + Math.sin(angle) * radius * pulse;
      const lit = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.9);
      ctx.fillStyle = `rgba(255,190,90,${lit})`;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.6, radius * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    drawObjectiveLabel(ctx, centre.x, centre.y - radius - 14, objective.name);
  } else if (objective.kind === 'drop') {
    const groundY = Math.max(terrainHeight(objective.x, objective.z), 0);
    const corners = [];
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2;
      corners.push([
        objective.x + Math.cos(angle) * objective.radius,
        groundY + 1.2,
        objective.z + Math.sin(angle) * objective.radius,
      ]);
    }
    const points = corners.map(([x, y, z]) => project(camera, x, y, z));
    if (points.every(Boolean)) {
      ctx.strokeStyle = 'rgba(255,196,92,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
      for (let i = 0; i < 28; i += 2) {
        const flicker = 0.6 + 0.4 * Math.sin(time * 4 + i);
        ctx.fillStyle = `rgba(255,190,90,${flicker})`;
        ctx.beginPath();
        ctx.arc(points[i].x, points[i].y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Light pillar so the circle reads from altitude.
    const base = project(camera, objective.x, groundY, objective.z);
    const top = project(camera, objective.x, groundY + 240, objective.z);
    if (base && top) {
      const gradient = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      gradient.addColorStop(0, 'rgba(255,196,92,0.4)');
      gradient.addColorStop(1, 'rgba(255,196,92,0)');
      ctx.fillStyle = gradient;
      const w = Math.max(3, objective.radius * 0.5 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.lineTo(top.x + w * 0.4, top.y);
      ctx.lineTo(top.x - w * 0.4, top.y);
      ctx.closePath();
      ctx.fill();
      drawObjectiveLabel(ctx, top.x, top.y - 10, objective.name);
    }
  } else if (objective.kind === 'photo') {
    const centre = project(camera, objective.x, objective.y + 90, objective.z);
    if (!centre) return;
    const size = clamp(320 * centre.scale, 34, 240);
    ctx.strokeStyle = 'rgba(255,240,200,0.95)';
    ctx.lineWidth = 3;
    const arm = size * 0.34;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(centre.x + sx * size, centre.y + sy * size - sy * arm);
      ctx.lineTo(centre.x + sx * size, centre.y + sy * size);
      ctx.lineTo(centre.x + sx * size - sx * arm, centre.y + sy * size);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,90,70,${0.6 + 0.4 * Math.sin(time * 4)})`;
    ctx.beginPath();
    ctx.arc(centre.x + size - 14, centre.y - size + 14, 5, 0, Math.PI * 2);
    ctx.fill();
    drawObjectiveLabel(ctx, centre.x, centre.y - size - 16, objective.name);
  } else if (objective.kind === 'land') {
    const runway = RUNWAYS.find((r) => r.id === objective.runwayId);
    const centre = project(camera, runway.x, runway.elevation + 30, runway.z);
    if (centre) drawObjectiveLabel(ctx, centre.x, centre.y - 26, objective.name);
  }
  // Thermal objectives are labelled by drawThermals itself.
}

function drawObjectiveLabel(ctx, x, y, text) {
  ctx.font = '600 15px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = 'rgba(16,22,38,0.72)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 15, w, 27, 13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,92,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffe9bd';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 1);
}

function drawCrates(ctx, camera, crates) {
  for (const crate of crates) {
    const point = project(camera, crate.x, crate.y, crate.z);
    if (!point) continue;
    const s = Math.max(2, 4.4 * point.scale);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(crate.landed ? 0 : Math.sin(crate.spin) * 0.5);
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = Math.max(1, s * 0.12);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(-s / 2, -s / 2);
    ctx.lineTo(s / 2, s / 2);
    ctx.moveTo(s / 2, -s / 2);
    ctx.lineTo(-s / 2, s / 2);
    ctx.stroke();
    if (!crate.landed) {
      // Little mail parachute.
      ctx.fillStyle = 'rgba(243,229,207,0.92)';
      ctx.beginPath();
      ctx.ellipse(0, -s * 1.05, s * 0.95, s * 0.42, 0, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const particle of particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = particle.colour.replace('ALPHA', String(alpha * particle.alpha));
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

// The Moth from behind and slightly above: tailplane and fin nearest
// the camera, dihedral wings with a lantern string and vapour ribbons
// in a hard bank, canopy, and the propeller disc up at the nose.
export function drawPlane(ctx, camera, plane, time) {
  const centre = project(camera, plane.x, plane.y, plane.z);
  if (!centre) return;
  const unit = centre.scale; // pixels per metre at the plane
  const span = 16.5 * unit;
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(plane.bank * 0.5);
  const pitchShift = -plane.pitch * unit * 1.6;
  ctx.translate(0, pitchShift);

  const cream = '#f0e2c4';
  const creamShade = '#d9c49c';
  const red = '#d1493b';
  const brass = '#b98a3e';

  // Wingtip vapour ribbons when she is banked hard or pulling.
  const vapour = clamp((Math.abs(plane.bank) - 0.22) * 1.6, 0, 0.75)
    + clamp((plane.thermalLift || 0) / 22, 0, 0.3);
  if (vapour > 0.04) {
    for (const side of [-1, 1]) {
      const tipX = side * span * 0.5;
      const tipY = -0.8 * unit;
      const grad = ctx.createLinearGradient(tipX, tipY, tipX * 0.62, tipY + 10 * unit);
      grad.addColorStop(0, `rgba(245,248,252,${vapour})`);
      grad.addColorStop(1, 'rgba(245,248,252,0)');
      ctx.strokeStyle = grad;
      ctx.lineCap = 'round';
      for (const [off, width] of [[0, 0.5], [1.6, 0.3]]) {
        ctx.lineWidth = Math.max(1.4, width * unit);
        ctx.beginPath();
        ctx.moveTo(tipX, tipY + off * unit * 0.4);
        ctx.quadraticCurveTo(
          tipX * 0.88, tipY + 4.5 * unit,
          tipX * (0.62 + off * 0.05), tipY + (8.5 + off * 1.6) * unit,
        );
        ctx.stroke();
      }
    }
  }

  // Propeller disc at the nose (far end, drawn first).
  const noseY = -4.6 * unit;
  ctx.fillStyle = 'rgba(52,46,40,0.36)';
  ctx.beginPath();
  ctx.ellipse(0, noseY, 2.9 * unit, 0.72 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52,46,40,0.75)';
  ctx.lineWidth = Math.max(1.4, 0.22 * unit);
  const bladeAngle = plane.propPhase % Math.PI;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeAngle) * 2.85 * unit, noseY + Math.sin(bladeAngle) * 0.7 * unit);
  ctx.lineTo(-Math.cos(bladeAngle) * 2.85 * unit, noseY - Math.sin(bladeAngle) * 0.7 * unit);
  ctx.stroke();
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.arc(0, noseY, Math.max(2, 0.34 * unit), 0, Math.PI * 2);
  ctx.fill();

  // Wings with dihedral, red tips, aileron lines.
  for (const side of [-1, 1]) {
    const tipX = side * span * 0.5;
    const tipY = -1.15 * unit - Math.abs(plane.bank) * side * unit * 0.4;
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(side * 0.7 * unit, -2.5 * unit);
    ctx.lineTo(tipX, tipY - 0.55 * unit);
    ctx.lineTo(tipX, tipY + 0.75 * unit);
    ctx.lineTo(side * 0.7 * unit, -0.55 * unit);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.moveTo(side * span * 0.4, tipY - 0.42 * unit);
    ctx.lineTo(tipX, tipY - 0.55 * unit);
    ctx.lineTo(tipX, tipY + 0.75 * unit);
    ctx.lineTo(side * span * 0.4, tipY + 0.62 * unit);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,60,0.55)';
    ctx.lineWidth = Math.max(1, 0.09 * unit);
    ctx.beginPath();
    ctx.moveTo(side * span * 0.18, -1.95 * unit);
    ctx.lineTo(side * span * 0.38, tipY + 0.28 * unit);
    ctx.stroke();
    // Flaps drop visibly on the trailing edge.
    if (plane.flaps) {
      ctx.fillStyle = creamShade;
      ctx.beginPath();
      ctx.moveTo(side * 1.1 * unit, -0.5 * unit);
      ctx.lineTo(side * span * 0.34, tipY + 0.72 * unit);
      ctx.lineTo(side * span * 0.34, tipY + 1.35 * unit);
      ctx.lineTo(side * 1.1 * unit, 0.35 * unit);
      ctx.closePath();
      ctx.fill();
    }
    // Lantern string along the trailing edge.
    for (let i = 1; i <= 6; i++) {
      const t = i / 7;
      const lx = side * (0.9 * unit + t * (span * 0.5 - 0.9 * unit));
      const ly = -0.55 * unit + t * (tipY + 0.75 * unit + 0.55 * unit) + Math.sin(t * Math.PI) * 0.22 * unit;
      const flicker = 0.7 + 0.3 * Math.sin(time * 4.2 + i * 1.3 + side);
      ctx.fillStyle = `rgba(255,186,92,${flicker})`;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.6, 0.17 * unit), 0, Math.PI * 2);
      ctx.fill();
    }
    // Navigation light at the tip; the white strobe blinks double.
    ctx.fillStyle = side < 0 ? 'rgba(255,70,60,0.95)' : 'rgba(70,255,140,0.95)';
    ctx.beginPath();
    ctx.arc(tipX, tipY + 0.1 * unit, Math.max(2, 0.22 * unit), 0, Math.PI * 2);
    ctx.fill();
  }
  const strobePhase = (time * 1.4) % 1;
  if (strobePhase < 0.06 || (strobePhase > 0.12 && strobePhase < 0.18)) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(0, 4.95 * unit, Math.max(2.6, 0.34 * unit), 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage: tapered spine from nose to tail.
  const fuselage = ctx.createLinearGradient(-1.1 * unit, 0, 1.1 * unit, 0);
  fuselage.addColorStop(0, creamShade);
  fuselage.addColorStop(0.5, cream);
  fuselage.addColorStop(1, creamShade);
  ctx.fillStyle = fuselage;
  ctx.beginPath();
  ctx.moveTo(0, noseY + 0.3 * unit);
  ctx.bezierCurveTo(1.05 * unit, -3.4 * unit, 1.0 * unit, -0.6 * unit, 0.55 * unit, 2.2 * unit);
  ctx.bezierCurveTo(0.3 * unit, 3.6 * unit, 0.18 * unit, 4.4 * unit, 0, 4.7 * unit);
  ctx.bezierCurveTo(-0.18 * unit, 4.4 * unit, -0.3 * unit, 3.6 * unit, -0.55 * unit, 2.2 * unit);
  ctx.bezierCurveTo(-1.0 * unit, -0.6 * unit, -1.05 * unit, -3.4 * unit, 0, noseY + 0.3 * unit);
  ctx.fill();
  ctx.strokeStyle = brass;
  ctx.lineWidth = Math.max(1.2, 0.16 * unit);
  ctx.beginPath();
  ctx.moveTo(0, noseY + 0.7 * unit);
  ctx.lineTo(0, 4.5 * unit);
  ctx.stroke();

  // Canopy with the pilot's silhouette.
  ctx.fillStyle = '#274b73';
  ctx.beginPath();
  ctx.ellipse(0, -1.55 * unit, 0.62 * unit, 1.25 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,225,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-0.2 * unit, -1.95 * unit, 0.26 * unit, 0.62 * unit, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath();
  ctx.arc(0, -1.15 * unit, 0.3 * unit, 0, Math.PI * 2);
  ctx.fill();

  // Tailplane and fin nearest the camera.
  for (const side of [-1, 1]) {
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(side * 0.3 * unit, 3.5 * unit);
    ctx.lineTo(side * 3.1 * unit, 4.35 * unit);
    ctx.lineTo(side * 3.1 * unit, 5.15 * unit);
    ctx.lineTo(side * 0.3 * unit, 4.65 * unit);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = red;
    ctx.fillRect(side > 0 ? 2.45 * unit : -3.1 * unit, 4.18 * unit, 0.65 * unit, 0.92 * unit);
  }
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(0, 2.9 * unit);
  ctx.lineTo(0.14 * unit, 4.9 * unit);
  ctx.lineTo(-0.14 * unit, 4.9 * unit);
  ctx.closePath();
  ctx.fill();
  const tailFlicker = 0.75 + 0.25 * Math.sin(time * 5);
  ctx.fillStyle = `rgba(255,210,130,${tailFlicker})`;
  ctx.beginPath();
  ctx.arc(0, 4.95 * unit, Math.max(2, 0.24 * unit), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Soft shadow blob on the ground below, for height judgement.
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const shadow = project(camera, plane.x + 14, groundY + 1, plane.z - 8);
  if (shadow && plane.y - groundY < 420) {
    const fade = clamp(1 - (plane.y - groundY) / 420, 0, 1);
    ctx.fillStyle = `rgba(20,30,26,${0.3 * fade})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, span * 0.42 * (shadow.scale / unit), span * 0.1 * (shadow.scale / unit), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCockpitFrame(ctx, camera, plane, time) {
  const { width, height } = camera;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(plane.bank * 0.12);
  ctx.translate(-width / 2, -height / 2);
  const noseY = height * 0.78;
  ctx.fillStyle = 'rgba(52,46,40,0.3)';
  ctx.beginPath();
  ctx.ellipse(width / 2, noseY - height * 0.1, width * 0.16, height * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  const blade = plane.propPhase % Math.PI;
  ctx.strokeStyle = 'rgba(52,46,40,0.8)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(width / 2 + Math.cos(blade) * width * 0.155, noseY - height * 0.1 + Math.sin(blade) * height * 0.04);
  ctx.lineTo(width / 2 - Math.cos(blade) * width * 0.155, noseY - height * 0.1 - Math.sin(blade) * height * 0.04);
  ctx.stroke();
  ctx.fillStyle = '#e8d9b8';
  ctx.beginPath();
  ctx.moveTo(width * 0.4, height);
  ctx.quadraticCurveTo(width * 0.46, noseY, width / 2, noseY - height * 0.06);
  ctx.quadraticCurveTo(width * 0.54, noseY, width * 0.6, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b98a3e';
  ctx.beginPath();
  ctx.arc(width / 2, noseY - height * 0.1, 9, 0, Math.PI * 2);
  ctx.fill();
  // Windscreen frame and a strung lantern for luck.
  ctx.strokeStyle = 'rgba(43,47,58,0.92)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height);
  ctx.quadraticCurveTo(width * 0.1, height * 0.24, width * 0.3, height * 0.08);
  ctx.lineTo(width * 0.7, height * 0.08);
  ctx.quadraticCurveTo(width * 0.9, height * 0.24, width * 0.94, height);
  ctx.stroke();
  const sway = Math.sin(time * 2.2 + plane.bank * 3) * 16;
  ctx.strokeStyle = 'rgba(43,47,58,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2, height * 0.08);
  ctx.lineTo(width / 2 + sway, height * 0.16);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,186,92,0.95)';
  ctx.beginPath();
  ctx.arc(width / 2 + sway, height * 0.175, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Rain streaks inside squall cells and ash motes near the volcanoes.
function drawWeather(ctx, camera, plane, wind, time) {
  if (wind.shove > 1.2) {
    ctx.strokeStyle = `rgba(210,228,245,${clamp(wind.shove / 14, 0.15, 0.55)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const seedX = valueNoise(i * 3.7, Math.floor(time * 9), 1);
      const seedY = valueNoise(5, i * 2.9 + Math.floor(time * 9), 1);
      const x = seedX * camera.width;
      const y = seedY * camera.height;
      ctx.moveTo(x, y);
      ctx.lineTo(x - wind.wx * 2.2, y + 22 + plane.speed * 0.35);
    }
    ctx.stroke();
  }
  for (const volcano of VOLCANOES) {
    const dist = Math.hypot(plane.x - volcano.x, plane.z - volcano.z);
    if (dist > 1500) continue;
    ctx.fillStyle = 'rgba(120,112,108,0.5)';
    for (let i = 0; i < 46; i++) {
      const seedX = valueNoise(i * 6.1, Math.floor(time * 3), 1);
      const seedY = valueNoise(8, i * 4.3 + Math.floor(time * 3), 1);
      ctx.beginPath();
      ctx.arc(seedX * camera.width, seedY * camera.height, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawScene(ctx, view) {
  const { world, plane, objective, crates, particles, time, wind } = view;
  const camera = makeCamera(plane, view.cameraMode, view.width, view.height);
  const palette = skyPalette(view.timeOfDay);
  drawSky(ctx, camera, palette, plane, time);
  drawTerrain(ctx, camera, palette, time);
  drawBoats(ctx, camera, palette, time);
  drawRunways(ctx, camera, palette, time, objective && objective.kind === 'land' ? objective.runwayId : null);
  drawSetDressing(ctx, camera, world, palette, time);
  drawLighthouse(ctx, camera, palette, time);
  drawBalloons(ctx, camera, palette, time);
  drawSmokePlumes(ctx, camera, palette, time, wind);
  drawThermals(ctx, camera, palette, time, objective && objective.kind === 'thermal' ? objective.thermalId : null);
  drawFlocks(ctx, camera, palette, time);
  drawObjective(ctx, camera, objective, palette, time);
  drawCrates(ctx, camera, crates || []);
  if (view.cameraMode === 'cockpit') drawCockpitFrame(ctx, camera, plane, time);
  else drawPlane(ctx, camera, plane, time);
  drawWeather(ctx, camera, plane, wind, time);
  drawParticles(ctx, particles || []);
  // Gentle vignette to seat the frame.
  const vignette = ctx.createRadialGradient(
    view.width / 2, view.height / 2, view.height * 0.55,
    view.width / 2, view.height / 2, view.height * 1.05,
  );
  vignette.addColorStop(0, 'rgba(10,14,26,0)');
  vignette.addColorStop(1, 'rgba(10,14,26,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, view.width, view.height);
  return { camera, palette };
}
