// Custom 3D projection renderer on a 2D canvas: sky by time of day,
// a heightfield archipelago drawn far-to-near, villages, strips, lantern
// rings, and the LP-3 Moth herself in chase or cockpit view.
import { ISLANDS, RUNWAYS, PALETTE } from './config.js';
import { terrainHeight, biomeColor, hash2, volcanoSmoke } from './world.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function hexRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
export function mixHex(a, b, t) {
  const pa = hexRgb(a);
  const pb = hexRgb(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * clamp(t, 0, 1)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// Sky keyframes across the campaign's day: afternoon to lantern night
// to first light. timeOfDay 0..1 picks a point on this ramp.
const SKY_KEYS = [
  { t: 0.0, top: '#3a6ea8', mid: '#8fc1d9', low: '#f6d9a8', sun: '#fff2cf' },
  { t: 0.4, top: '#35507e', mid: '#c97e5a', low: '#ffd9a0', sun: '#ffe9b0' },
  { t: 0.62, top: '#2b3560', mid: '#a85d68', low: '#f2a65a', sun: '#ffb84d' },
  { t: 0.8, top: '#10182e', mid: '#24305c', low: '#5a4a72', sun: '#e8ecff' },
  { t: 0.93, top: '#1d2a52', mid: '#7a5a7e', low: '#f0a868', sun: '#ffd9a0' },
  { t: 1.0, top: '#3a6ea8', mid: '#a8c8dc', low: '#ffe3b0', sun: '#fff2cf' },
];

export function skyAt(timeOfDay) {
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (timeOfDay >= SKY_KEYS[i].t && timeOfDay <= SKY_KEYS[i + 1].t) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const t = (timeOfDay - a.t) / Math.max(0.0001, b.t - a.t);
  return {
    top: mixHex(a.top, b.top, t), mid: mixHex(a.mid, b.mid, t),
    low: mixHex(a.low, b.low, t), sun: mixHex(a.sun, b.sun, t),
    night: timeOfDay > 0.72 && timeOfDay < 0.94,
  };
}

export function makeCamera(plane, mode, w, h, time) {
  const pitch = plane.pitch * (mode === 'cockpit' ? 0.92 : 0.68);
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  const fwd = { x: sinH * Math.cos(pitch), y: Math.sin(pitch), z: cosH * Math.cos(pitch) };
  const right = { x: cosH, y: 0, z: -sinH };
  const up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const shakeX = Math.sin(time * 31) * plane.shake * 5;
  const shakeY = Math.cos(time * 37) * plane.shake * 4;
  let pos;
  if (mode === 'cockpit') {
    pos = { x: plane.x + fwd.x * 5, y: plane.y + 2.4, z: plane.z + fwd.z * 5 };
  } else {
    pos = {
      x: plane.x - fwd.x * 52 + shakeX * 0.1,
      y: plane.y - fwd.y * 52 + 15 + shakeY * 0.1,
      z: plane.z - fwd.z * 52,
    };
  }
  return {
    pos, fwd, right, up,
    focal: h * 1.18,
    cx: w / 2 + shakeX, cy: h * 0.46 + shakeY,
    roll: plane.roll * (mode === 'cockpit' ? 0.82 : 0.5),
    heading: plane.heading,
  };
}

export function project(cam, p) {
  const dx = p.x - cam.pos.x;
  const dy = p.y - cam.pos.y;
  const dz = p.z - cam.pos.z;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 4) return null;
  let sx = (cam.focal * cx) / cz;
  let sy = -(cam.focal * cy) / cz;
  const cosR = Math.cos(-cam.roll);
  const sinR = Math.sin(-cam.roll);
  const rx = sx * cosR - sy * sinR;
  const ry = sx * sinR + sy * cosR;
  sx = rx; sy = ry;
  return { x: cam.cx + sx, y: cam.cy + sy, dist: cz, scale: cam.focal / cz };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, w, h, sky, plane, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.78);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.52, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  if (sky.night) {
    ctx.fillStyle = 'rgba(255,244,214,0.9)';
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 7) * w;
      const sy = hash2(i, 13) * h * 0.5;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.35 + tw * 0.6;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Sun (or moon) hangs toward the west; it slides as you turn.
  const sunBearing = -1.15; // west-northwest
  let rel = sunBearing - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.5) {
    const sx = w / 2 + Math.tan(rel) * h * 1.1;
    const sy = h * (sky.night ? 0.2 : 0.34) - plane.pitch * h * 0.7;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.34);
    glow.addColorStop(0, sky.sun);
    glow.addColorStop(0.16, 'rgba(255,184,77,0.55)');
    glow.addColorStop(1, 'rgba(255,184,77,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - h * 0.34, sy - h * 0.34, h * 0.68, h * 0.68);
    ctx.beginPath();
    ctx.arc(sx, sy, sky.night ? 21 : 30, 0, Math.PI * 2);
    ctx.fillStyle = sky.sun;
    ctx.fill();
    if (sky.night) {
      ctx.beginPath();
      ctx.arc(sx + 10, sy - 6, 17, 0, Math.PI * 2);
      ctx.fillStyle = sky.top;
      ctx.fill();
    }
  }
}

function drawClouds(ctx, cam, world, sky, plane) {
  const items = [];
  for (const cloud of world.clouds) {
    // Wrap clouds around the plane so the sky never empties.
    let x = cloud.x;
    let z = cloud.z;
    while (x - plane.x > 4500) x -= 9000;
    while (x - plane.x < -4500) x += 9000;
    while (z - plane.z > 4500) z -= 9000;
    while (z - plane.z < -4500) z += 9000;
    const p = project(cam, { x, y: cloud.y, z });
    if (p && p.dist > 500) items.push({ p, cloud });
  }
  items.sort((a, b) => b.p.dist - a.p.dist);
  for (const { p, cloud } of items) {
    const rw = cloud.scale * p.scale * 0.52;
    if (rw < 8 || p.y > cam.cy + 130) continue;
    const alpha = clamp(0.62 - p.dist / 8000, 0.08, 0.38);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sky.night ? '#2a3560' : mixHex('#ffffff', '#f2a65a', cloud.shade * 0.65);
    for (let i = 0; i < 4; i++) {
      const ox = (i - 1.5) * rw * 0.42;
      const oy = Math.sin(i * 2.4 + cloud.shade * 9) * rw * 0.07;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, rw * (0.42 - Math.abs(i - 1.5) * 0.07), rw * 0.115, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

const ROW_DISTANCES = [26, 48, 78, 118, 170, 238, 324, 434, 574, 748, 962, 1226, 1554, 1968, 2498, 3178, 4060];
const COL_STEPS = 32;

function drawTerrain(ctx, cam, plane, timeOfDay, sky) {
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  const grid = [];
  for (const dist of ROW_DISTANCES) {
    const row = [];
    for (let c = 0; c <= COL_STEPS; c++) {
      const lateral = (c / COL_STEPS - 0.5) * dist * 3.1;
      const x = plane.x + sinH * dist + cosH * lateral;
      const z = plane.z + cosH * dist - sinH * lateral;
      const y = Math.max(terrainHeight(x, z), -2);
      row.push({ x, y, z, dist, screen: project(cam, { x, y, z }) });
    }
    grid.push(row);
  }
  // Far rows first so nearer ground paints over the haze.
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < COL_STEPS; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c + 1];
      const e = grid[r + 1][c];
      if (!a.screen || !b.screen || !d.screen || !e.screen) continue;
      const midH = (a.y + b.y + d.y + e.y) / 4;
      const slope = Math.abs(b.y - a.y) / Math.max(20, ROW_DISTANCES[r] * 0.14)
        + Math.abs(e.y - a.y) / Math.max(20, ROW_DISTANCES[r + 1] - ROW_DISTANCES[r]);
      let color = biomeColor(a.x, a.z, midH, slope, timeOfDay);
      // Per-cell light variation so fields and slopes model in the sun.
      // Water stays smooth; only land gets the patchwork.
      if (midH >= 1.5 && color.startsWith('rgb')) {
        const m = color.match(/\d+/g).map(Number);
        const shade = 0.945 + hash2(Math.floor(a.x / 430), Math.floor(a.z / 430)) * 0.11
          - clamp(slope, 0, 1) * 0.13;
        color = `rgb(${m.map((v) => Math.round(clamp(v * shade, 0, 255))).join(',')})`;
      } else if (color.startsWith('#')) {
        const m = hexRgb(color);
        const shade = 0.945 + hash2(Math.floor(a.x / 430), Math.floor(a.z / 430)) * 0.11
          - clamp(slope, 0, 1) * 0.13;
        color = `rgb(${m.map((v) => Math.round(clamp(v * shade, 0, 255))).join(',')})`;
      }
      const haze = clamp((a.dist - 1100) / 4200, 0, 0.55);
      if (haze > 0 && color.startsWith('rgb')) {
        const m = color.match(/\d+/g).map(Number);
        const low = hexRgb('#e8a868');
        const mixed = m.map((v, i) => Math.round(v + (low[i] - v) * haze));
        color = `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
      }
      poly(ctx, [a.screen, b.screen, d.screen, e.screen], color);
      // Sun glitter on the water cells.
      if (midH < 1.5 && hash2(Math.floor(a.x / 160), Math.floor(a.z / 160)) > 0.62) {
        ctx.globalAlpha = 0.16;
        poly(ctx, [a.screen, b.screen, d.screen, e.screen], '#ffe9b0');
        ctx.globalAlpha = 1;
      }
      // Terrace step lines on farmed slopes.
      if (midH > 12 && midH < 215 && r < 9) {
        ctx.strokeStyle = 'rgba(24,48,30,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.screen.x, a.screen.y);
        ctx.lineTo(b.screen.x, b.screen.y);
        ctx.stroke();
      }
    }
  }
  void sky;
}

function drawRunway(ctx, cam, runway, time) {
  const sin = Math.sin(runway.heading);
  const cos = Math.cos(runway.heading);
  const corner = (along, across) => project(cam, {
    x: runway.x + sin * along + cos * across,
    y: runway.elevation + 1.2,
    z: runway.z + cos * along - sin * across,
  });
  const hl = runway.length / 2;
  const hw = runway.width / 2;
  const corners = [corner(-hl, -hw), corner(-hl, hw), corner(hl, hw), corner(hl, -hw)];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4148');
  poly(ctx, [corner(-hl, -hw * 0.82), corner(-hl, hw * 0.82), corner(hl, hw * 0.82), corner(hl, -hw * 0.82)], '#4a5058');
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = '#fff3d6';
  for (let along = -hl + 30; along < hl - 20; along += 56) {
    const p1 = corner(along, 0);
    const p2 = corner(along + 26, 0);
    if (!p1 || !p2) continue;
    ctx.lineWidth = clamp(p1.scale * 2.4, 1, 7);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  for (const end of [-hl + 14, hl - 14]) {
    for (let i = -2; i <= 2; i++) {
      const p1 = corner(end, i * hw * 0.34);
      const p2 = corner(end + (end < 0 ? 34 : -34), i * hw * 0.34);
      if (!p1 || !p2) continue;
      ctx.lineWidth = clamp(p1.scale * 3, 1, 8);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }
  // Edge lanterns, blinking in sequence toward the threshold.
  for (let along = -hl; along <= hl; along += 62) {
    for (const side of [-hw - 5, hw + 5]) {
      const p = corner(along, side);
      if (!p) continue;
      const blink = 0.55 + 0.45 * Math.sin(time * 4 - along * 0.02);
      ctx.globalAlpha = blink;
      ctx.fillStyle = PALETTE.lantern;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 2.6, 1.2, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawHouse(ctx, cam, house, night) {
  const base = project(cam, house);
  if (!base || base.dist > 3000) return;
  const wpx = house.w * base.scale;
  if (wpx < 2.5) return;
  const hpx = house.tall * base.scale;
  ctx.fillStyle = night ? '#4a4038' : '#e8dcc0';
  ctx.fillRect(base.x - wpx / 2, base.y - hpx, wpx, hpx);
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(base.x - wpx * 0.62, base.y - hpx);
  ctx.lineTo(base.x, base.y - hpx - wpx * 0.34);
  ctx.lineTo(base.x + wpx * 0.62, base.y - hpx);
  ctx.closePath();
  ctx.fill();
  if (house.lit && wpx > 7) {
    ctx.fillStyle = PALETTE.lantern;
    const cols = Math.max(1, Math.floor(wpx / 11));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < 2; j++) {
        if (hash2(house.x + i * 3, house.z + j * 7) > 0.42) {
          ctx.fillRect(base.x - wpx / 2 + 3 + i * 11, base.y - hpx + 4 + j * (hpx / 2), 3.4, 4.2);
        }
      }
    }
  }
}

function drawTree(ctx, cam, tree) {
  const base = project(cam, tree);
  if (!base || base.dist > 2200) return;
  const hpx = tree.size * base.scale;
  if (hpx < 3) return;
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = clamp(base.scale * 1.4, 1, 4);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x + tree.lean * hpx, base.y - hpx * 0.55);
  ctx.stroke();
  ctx.fillStyle = hash2(tree.x, tree.z) > 0.5 ? '#2f5d3a' : '#3d7048';
  ctx.beginPath();
  ctx.moveTo(base.x + tree.lean * hpx, base.y - hpx);
  ctx.lineTo(base.x - hpx * 0.34, base.y - hpx * 0.42);
  ctx.lineTo(base.x + hpx * 0.34, base.y - hpx * 0.42);
  ctx.closePath();
  ctx.fill();
}

function drawLighthouse(ctx, cam, world, time, night) {
  const lh = world.lighthouse;
  const baseY = terrainHeight(lh.x, lh.z);
  const base = project(cam, { x: lh.x, y: baseY, z: lh.z });
  const top = project(cam, { x: lh.x, y: baseY + lh.height, z: lh.z });
  if (!base || !top) return;
  const wpx = clamp(16 * base.scale, 3, 90);
  for (let i = 0; i < 5; i++) {
    const y1 = base.y + (top.y - base.y) * (i / 5);
    const y2 = base.y + (top.y - base.y) * ((i + 1) / 5);
    const taper = 1 - i * 0.11;
    ctx.fillStyle = i % 2 ? PALETTE.signalRed : '#fff3d6';
    ctx.fillRect(base.x - (wpx / 2) * taper, y2, wpx * taper, y1 - y2);
  }
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(top.x - wpx * 0.34, top.y - wpx * 0.3, wpx * 0.68, wpx * 0.34);
  const beamOn = night || Math.sin(time * 0.7) > 0.2;
  if (beamOn) {
    const angle = time * 0.55;
    const reach = wpx * 15;
    const grad = ctx.createLinearGradient(top.x, top.y, top.x + Math.cos(angle) * reach, top.y + Math.sin(angle) * reach * 0.24);
    grad.addColorStop(0, 'rgba(255,217,160,0.5)');
    grad.addColorStop(1, 'rgba(255,217,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + Math.cos(angle) * reach, top.y + Math.sin(angle) * reach * 0.24 - wpx * 0.8);
    ctx.lineTo(top.x + Math.cos(angle) * reach, top.y + Math.sin(angle) * reach * 0.24 + wpx * 0.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(top.x, top.y, clamp(wpx * 0.2, 2, 9), 0, Math.PI * 2);
  ctx.fill();
}

export function drawRing(ctx, cam, objective, time, active) {
  const centre = project(cam, objective);
  if (!centre) return null;
  const r = objective.radius * centre.scale;
  if (r < 4) return centre;
  const pulse = 1 + Math.sin(time * 3.2) * 0.035;
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(-cam.roll * 0.6);
  ctx.strokeStyle = active ? PALETTE.lantern : 'rgba(255,217,160,0.4)';
  ctx.lineWidth = clamp(r * 0.075, 2, 15);
  ctx.shadowColor = 'rgba(255,150,50,0.85)';
  ctx.shadowBlur = active ? 22 : 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * pulse, r * 0.94 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = active ? '#fff3d6' : 'rgba(255,243,214,0.45)';
  ctx.lineWidth = clamp(r * 0.026, 1, 5);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.9 * pulse, r * 0.85 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Twelve hanging lanterns around the hoop, lit in travelling order.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + time * 0.35;
    const lx = Math.cos(a) * r * pulse;
    const ly = Math.sin(a) * r * 0.94 * pulse;
    const lit = ((i + Math.floor(time * 5)) % 12) < 8;
    ctx.fillStyle = lit ? PALETTE.lantern : '#8a6a3a';
    ctx.beginPath();
    ctx.arc(lx, ly + clamp(r * 0.05, 2, 9), clamp(r * 0.055, 2, 10), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return centre;
}

function drawDropTarget(ctx, cam, objective, time) {
  const ground = Math.max(terrainHeight(objective.x, objective.z), 0);
  const centre = project(cam, { x: objective.x, y: ground + 2, z: objective.z });
  if (!centre) return null;
  const r = objective.radius * centre.scale;
  ctx.strokeStyle = PALETTE.lantern;
  ctx.lineWidth = clamp(r * 0.05, 2, 9);
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath();
  ctx.ellipse(centre.x, centre.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Light pillar so the circle reads from altitude.
  const top = project(cam, { x: objective.x, y: ground + 260, z: objective.z });
  if (top) {
    const grad = ctx.createLinearGradient(0, top.y, 0, centre.y);
    grad.addColorStop(0, 'rgba(255,184,77,0)');
    grad.addColorStop(1, 'rgba(255,184,77,0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(centre.x - clamp(r * 0.16, 3, 42), top.y, clamp(r * 0.32, 6, 84), centre.y - top.y);
  }
  return centre;
}

function drawBalloon(ctx, cam, balloon, time) {
  const bob = Math.sin(time * 0.5 + balloon.x) * 14;
  const p = project(cam, { x: balloon.x + Math.sin(time * balloon.drift) * 120, y: balloon.y + bob, z: balloon.z });
  if (!p || p.dist > 3400) return;
  const r = clamp(34 * p.scale, 3, 120);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#fff3d6' : balloon.hue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * (1 - Math.abs(i - 2) * 0.18), r * 1.16, 0, Math.PI * (i / 5), Math.PI * ((i + 1) / 5));
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * (1 - Math.abs(i - 2) * 0.18), r * 1.16, 0, Math.PI + Math.PI * (i / 5), Math.PI + Math.PI * ((i + 1) / 5));
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16,24,46,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95);
  ctx.lineTo(p.x - r * 0.2, p.y + r * 1.5);
  ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95);
  ctx.lineTo(p.x + r * 0.2, p.y + r * 1.5);
  ctx.stroke();
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(p.x - r * 0.24, p.y + r * 1.5, r * 0.48, r * 0.36);
}

function drawFlock(ctx, cam, flock, time) {
  const cx = flock.x + Math.sin(time * 0.07 + flock.phase) * 620;
  const cz = flock.z + Math.cos(time * 0.05 + flock.phase) * 620;
  for (let i = 0; i < flock.count; i++) {
    const row = Math.floor(i / 2);
    const side = i % 2 ? 1 : -1;
    const p = project(cam, {
      x: cx + side * row * 17, y: flock.y + Math.sin(time * 2 + i) * 5,
      z: cz - row * 21,
    });
    if (!p || p.dist > 2600) continue;
    const s = clamp(7 * p.scale, 2, 26);
    const flap = Math.sin(time * 9 + i * 1.7) * s * 0.55;
    ctx.strokeStyle = 'rgba(16,24,46,0.85)';
    ctx.lineWidth = clamp(s * 0.16, 1, 3.4);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.25, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.25, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawStorm(ctx, cam, cell, time, active) {
  const p = project(cam, cell);
  if (!p || p.dist > 4200) return;
  const r = cell.radius * p.scale;
  ctx.globalAlpha = active ? 0.62 : 0.4;
  ctx.fillStyle = '#232c47';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(p.x + (i - 2.5) * r * 0.3, p.y + Math.sin(i * 3.1) * r * 0.08,
      r * 0.34, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#bcd6e8';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 26; i++) {
    const rx = p.x + (hash2(i, Math.floor(time * 3)) - 0.5) * r * 1.7;
    const ry = p.y + r * 0.12 + hash2(i, 99) * r * 0.85;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 7, ry + 24);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (active && Math.sin(time * 0.9 + cell.x) > 0.93) {
    ctx.strokeStyle = '#ffe9b0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    let lx = p.x;
    let ly = p.y + r * 0.1;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 5; i++) {
      lx += (hash2(i, Math.floor(time * 7)) - 0.5) * r * 0.22;
      ly += r * 0.17;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  }
}

function drawCrate(ctx, cam, crate) {
  const p = project(cam, crate);
  if (!p) return;
  const s = clamp(7 * p.scale, 2, 34);
  if (!crate.landed) {
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 1.7, s * 1.15, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,24,46,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - s * 1.1, p.y - s * 1.7);
    ctx.lineTo(p.x, p.y);
    ctx.moveTo(p.x + s * 1.1, p.y - s * 1.7);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = crate.splash ? '#5a6a72' : '#a8743c';
  ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.82);
  ctx.strokeStyle = '#6e4a24';
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s * 0.82);
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(p.x, p.y - s * 0.7, clamp(s * 0.16, 1.5, 5), 0, Math.PI * 2);
  ctx.fill();
}

// The Moth, drawn big in chase view: built, not a silhouette — wings
// with lantern tips, riveted fuselage, glass canopy, cargo pod, prop.
export function drawPlaneChase(ctx, w, h, plane, time) {
  const cx = w / 2;
  const cy = h * 0.635 - plane.pitch * h * 0.16;
  const s = Math.min(w, h) / 560;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.78);
  ctx.scale(s, s * 0.8); // foreshorten: a chase view, not a plan view
  // Exhaust puffs trailing toward the camera.
  for (let i = 0; i < 5; i++) {
    const life = ((time * 1.7 + i / 5) % 1);
    ctx.globalAlpha = 0.2 * (1 - life) * (0.4 + plane.throttle);
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath();
    ctx.ellipse((i % 2 ? 26 : -26) + Math.sin(i * 9) * 8, 66 + life * 90, 12 + life * 30, 8 + life * 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Main wing with dihedral and striped tips.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, 6);
    ctx.lineTo(side * 238, -34);
    ctx.lineTo(side * 252, -12);
    ctx.lineTo(side * 30, 38);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, -36, 0, 40);
    grad.addColorStop(0, '#f4e3bb');
    grad.addColorStop(1, '#c9973f');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,58,20,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.signalRed;
    ctx.beginPath();
    ctx.moveTo(side * 206, -28);
    ctx.lineTo(side * 238, -34);
    ctx.lineTo(side * 252, -12);
    ctx.lineTo(side * 214, -4);
    ctx.closePath();
    ctx.fill();
    // Wing ribs.
    ctx.strokeStyle = 'rgba(90,58,20,0.3)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(side * (30 + i * 36), 30 - i * 8);
      ctx.lineTo(side * (34 + i * 36), -2 - i * 6);
      ctx.stroke();
    }
  };
  wing(-1);
  wing(1);
  // Tailplane and fin.
  ctx.fillStyle = '#e8cf9a';
  ctx.beginPath();
  ctx.moveTo(-92, 96);
  ctx.lineTo(92, 96);
  ctx.lineTo(76, 118);
  ctx.lineTo(-76, 118);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.signalRed;
  ctx.beginPath();
  ctx.moveTo(-7, 58);
  ctx.lineTo(0, -2);
  ctx.lineTo(10, 58);
  ctx.lineTo(16, 112);
  ctx.lineTo(-14, 112);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('LP-3', 0, 92);
  // Fuselage, tapering to the tail, brass spine catching the light.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#8a5a2a');
  body.addColorStop(0.42, '#e8b96a');
  body.addColorStop(0.58, '#fff0c8');
  body.addColorStop(1, '#9a6a34');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(34, -92, 38, -30, 26, 40);
  ctx.bezierCurveTo(18, 84, 10, 108, 0, 118);
  ctx.bezierCurveTo(-10, 108, -18, 84, -26, 40);
  ctx.bezierCurveTo(-38, -30, -34, -92, 0, -118);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,20,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Rivet lines.
  ctx.fillStyle = 'rgba(90,58,20,0.55)';
  for (let y = -84; y < 96; y += 18) {
    ctx.beginPath();
    ctx.arc(-24 + Math.abs(y) * 0.06, y, 1.8, 0, Math.PI * 2);
    ctx.arc(24 - Math.abs(y) * 0.06, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Glass canopy with the pilot's silhouette and a lit dash glow.
  const glass = ctx.createLinearGradient(0, -104, 0, -38);
  glass.addColorStop(0, '#bfe3ea');
  glass.addColorStop(0.55, '#3a6ea8');
  glass.addColorStop(1, '#1d2a52');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -70, 21, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(16,24,46,0.85)';
  ctx.beginPath();
  ctx.arc(0, -76, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-11, -68, 22, 18);
  ctx.fillStyle = 'rgba(255,184,77,0.85)';
  ctx.fillRect(-13, -46, 26, 4);
  ctx.strokeStyle = 'rgba(255,243,214,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -70, 21, 36, 0, Math.PI * 1.08, Math.PI * 1.62);
  ctx.stroke();
  // Cargo pod with its lantern, slung under the belly.
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.ellipse(0, 44, 19, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#54381e';
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(0, 44, 2, 0, 44, 34);
  lampGlow.addColorStop(0, 'rgba(255,217,160,0.95)');
  lampGlow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(0, 44, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(0, 44, 7, 0, Math.PI * 2);
  ctx.fill();
  // Propeller disc at the nose, blurred by speed.
  ctx.save();
  ctx.translate(0, -122);
  ctx.globalAlpha = 0.16 + plane.throttle * 0.14;
  ctx.fillStyle = '#2a2f3a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 88, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.75;
  ctx.rotate(plane.propAngle % Math.PI);
  ctx.fillStyle = '#3c2c1a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // Navigation lanterns: red port, green starboard, white tail.
  const blink = Math.sin(time * 5.2) > 0.55 ? 1 : 0.35;
  const nav = (x, y, color, a) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  nav(-250, -22, '#ff4a3a', 0.95);
  nav(250, -22, '#3aff7a', 0.95);
  nav(0, 116, '#ffffff', blink);
  ctx.restore();
}

export function drawCockpitFrame(ctx, w, h, plane, time) {
  // Nose, coaming and pillars; the gauges themselves live in hud.js.
  ctx.fillStyle = '#2a2118';
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h);
  ctx.quadraticCurveTo(w * 0.5, h * 0.72, w * 0.7, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a5a2a';
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h);
  ctx.quadraticCurveTo(w * 0.5, h * 0.78, w * 0.56, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.92)';
  ctx.lineWidth = Math.max(14, w * 0.018);
  ctx.beginPath();
  ctx.moveTo(w * 0.015, h);
  ctx.quadraticCurveTo(w * 0.06, h * 0.4, w * 0.2, -10);
  ctx.moveTo(w * 0.985, h);
  ctx.quadraticCurveTo(w * 0.94, h * 0.4, w * 0.8, -10);
  ctx.stroke();
  // Yoke that moves with the roll input.
  const yokeX = w / 2 + plane.roll * w * 0.03;
  const yokeY = h * 0.9;
  ctx.strokeStyle = '#17120c';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(yokeX, yokeY);
  ctx.stroke();
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(plane.roll * 0.9);
  ctx.strokeStyle = '#3c2c1a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.045, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.restore();
  void time;
}

export function drawScene(ctx, w, h, view) {
  const { plane, world, sortieState, time, cameraMode } = view;
  const timeOfDay = sortieState.sortie.timeOfDay;
  const sky = skyAt(timeOfDay);
  const cam = makeCamera(plane, cameraMode, w, h, time);
  drawSky(ctx, w, h, sky, plane, time);
  drawClouds(ctx, cam, world, sky, plane);
  drawTerrain(ctx, cam, plane, timeOfDay, sky);
  for (const runway of RUNWAYS) drawRunway(ctx, cam, runway, time);

  // Set dressing sorted far-to-near so villages layer correctly.
  const dressing = [];
  for (const house of world.houses) dressing.push({ kind: 'house', item: house, d: Math.hypot(house.x - plane.x, house.z - plane.z) });
  for (const tree of world.trees) dressing.push({ kind: 'tree', item: tree, d: Math.hypot(tree.x - plane.x, tree.z - plane.z) });
  dressing.sort((a, b) => b.d - a.d);
  for (const entry of dressing) {
    if (entry.d > 3000) continue;
    if (entry.kind === 'house') drawHouse(ctx, cam, entry.item, sky.night);
    else drawTree(ctx, cam, entry.item);
  }
  drawLighthouse(ctx, cam, world, time, sky.night);

  // Volcano smoke and the lava eye of each crater.
  for (const island of ISLANDS) {
    if (!island.volcano) continue;
    for (const puff of volcanoSmoke(island, time)) {
      const p = project(cam, puff);
      if (!p) continue;
      ctx.globalAlpha = puff.alpha;
      ctx.fillStyle = sky.night ? '#3a4266' : '#e8ddd2';
      ctx.beginPath();
      ctx.arc(p.x, p.y, puff.r * p.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const crater = project(cam, { x: island.x, y: island.peak * 0.86, z: island.z });
    if (crater && crater.dist < 3600) {
      const glow = ctx.createRadialGradient(crater.x, crater.y, 1, crater.x, crater.y, 46 * crater.scale + 8);
      glow.addColorStop(0, 'rgba(255,140,60,0.95)');
      glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(crater.x, crater.y, 46 * crater.scale + 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const balloon of world.balloons) drawBalloon(ctx, cam, balloon, time);
  for (const flock of world.flocks) drawFlock(ctx, cam, flock, time);
  // Squall cells only exist on the storm ferry; other sorties fly clear.
  if (sortieState.sortie.id === 'storm-ferry') {
    for (const cell of world.stormCells) drawStorm(ctx, cam, cell, time, true);
  }

  // Objectives: the active one blazes, the rest wait as faint hoops.
  let objectiveScreen = null;
  sortieState.sortie.objectives.forEach((objective, i) => {
    if (i < sortieState.objectiveIndex) return;
    const active = i === sortieState.objectiveIndex;
    if (!active && Math.hypot(objective.x - plane.x, objective.z - plane.z) > 1900) return;
    if (objective.kind === 'ring' || objective.kind === 'photo') {
      const p = drawRing(ctx, cam, objective, time, active);
      if (active) objectiveScreen = p;
    } else if (objective.kind === 'drop') {
      const p = drawDropTarget(ctx, cam, objective, time);
      if (active) objectiveScreen = p;
    } else if (objective.kind === 'land' && active) {
      objectiveScreen = project(cam, objective);
      if (objectiveScreen) {
        ctx.strokeStyle = PALETTE.lantern;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(objectiveScreen.x, objectiveScreen.y, 26 + Math.sin(time * 4) * 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  for (const crate of sortieState.crates) drawCrate(ctx, cam, crate);

  if (cameraMode === 'cockpit') drawCockpitFrame(ctx, w, h, plane, time);
  else drawPlaneChase(ctx, w, h, plane, time);

  // Soft vignette to seat the frame.
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vignette.addColorStop(0, 'rgba(10,14,30,0)');
  vignette.addColorStop(1, 'rgba(10,14,30,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  return { cam, objectiveScreen, sky };
}
