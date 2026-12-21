// Lit instruments and screens: mission board, lantern chart with named
// coastlines and thermal marks, altitude/speed/heading gauges,
// artificial horizon, variometer, fuel/hull/throttle bars, the hangar
// and the debrief.

import { ISLANDS, RUNWAYS, SORTIES, THERMALS, UPGRADES, upgradeCost } from './config.js';
import { CONTROL_LINES } from './input.js';
import { THERMAL_SECONDS_NEEDED, currentObjective, objectiveReadout } from './missions.js';
import { clamp, crosswindFor, headingDegrees } from './physics.js';

const PANEL = 'rgba(13,20,36,0.88)';
const PANEL_EDGE = 'rgba(255,196,92,0.65)';
const INK = '#f4ecd9';
const MUTED = '#b9c2d4';
const GOLD = '#ffc45c';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

export const formatClock = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

function drawMissionBoard(ctx, state, plane) {
  const sortie = state.sortie;
  const readout = objectiveReadout(state, plane);
  const rows = sortie.objectives.length;
  const height = 118 + rows * 27;
  panel(ctx, 18, 18, 392, height);
  text(ctx, `Sortie ${sortie.id} · ${sortie.name}`, 38, 52, 21, GOLD, 800);
  if (readout) {
    const words = readout.label.split(' ');
    let line = '';
    let lineY = 80;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > 340 && line) {
        text(ctx, line, 38, lineY, 16.5, INK, 600);
        line = word;
        lineY += 22;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    text(ctx, line, 38, lineY, 16.5, INK, 600);
  } else {
    text(ctx, state.finished ? 'All objectives complete.' : '—', 38, 80, 16.5, INK, 600);
  }
  let y = 132;
  sortie.objectives.forEach((objective, index) => {
    const done = index < state.objectiveIndex;
    const active = index === state.objectiveIndex && !state.finished;
    const marker = done ? '✓' : active ? '➤' : '·';
    text(ctx, marker, 38, y, 16, done ? '#8fe3a8' : active ? GOLD : MUTED, 800);
    text(ctx, objective.name, 62, y, 16.5, done ? MUTED : active ? INK : '#cfd6e4', active ? 800 : 600);
    // Thermal objectives show their ride progress as a filling bar.
    if (active && objective.kind === 'thermal') {
      const fraction = clamp(state.thermalSeconds / THERMAL_SECONDS_NEEDED, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(62, y + 6, 220, 6, 3);
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.roundRect(62, y + 6, 220 * fraction, 6, 3);
      ctx.fill();
    }
    y += 27;
  });
  panel(ctx, 18, 26 + height, 392, 46);
  text(ctx, `SCORE ${state.score}`, 38, 56 + height, 17, INK, 800);
  text(ctx, `TIME ${formatClock(state.elapsed)}`, 196, 56 + height, 17, INK, 800);
  const par = state.elapsed <= sortie.parSeconds ? `PAR ${formatClock(sortie.parSeconds)}` : 'OVER PAR';
  text(ctx, par, 398, 56 + height, 15, state.elapsed <= sortie.parSeconds ? MUTED : '#ff9d7a', 700, 'right');
}

// Label offsets so island names never sit on top of each other.
const CHART_LABEL_OFFSETS = {
  emberwick: [4, 30], terrace: [-4, 4], farferry: [0, -12],
  sora: [10, 17], kala: [0, 17], lantern: [6, 16],
};

function drawLanternChart(ctx, world, plane, objective, width) {
  const w = 196;
  const h = 196;
  const x = width - w - 18;
  const y = 18;
  panel(ctx, x, y, w, h);
  text(ctx, 'LANTERN CHART', x + w / 2, y + 26, 14.5, GOLD, 800, 'center');
  const mapX = x + 12;
  const mapY = y + 36;
  const mapW = w - 24;
  const mapH = h - 48;
  ctx.fillStyle = '#16324e';
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 8);
  ctx.fill();
  const worldToMap = (wx, wz) => [
    mapX + ((wx + 3900) / 7800) * mapW,
    mapY + (1 - (wz + 3900) / 7800) * mapH,
  ];
  const chartLabels = [];
  for (const island of ISLANDS) {
    const coast = world.coastlines[island.id];
    ctx.fillStyle = island.volcano ? '#8a6a52' : '#4d7a4e';
    ctx.beginPath();
    coast.forEach((point, i) => {
      const [mx, my] = worldToMap(point.x, point.z);
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.fill();
    const [cx, cy] = worldToMap(island.x, island.z);
    if (island.volcano) {
      ctx.fillStyle = '#ff8c42';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx - 5.5, cy + 4);
      ctx.lineTo(cx + 5.5, cy + 4);
      ctx.closePath();
      ctx.fill();
    }
    const label = island.name.replace(' Isle', '').replace('Mount ', 'Mt ');
    const [ox, oy] = CHART_LABEL_OFFSETS[island.id] || [0, 4];
    chartLabels.push({ label, x: cx + ox, y: cy + oy });
  }
  // Thermal columns as small rising-air spirals on the chart.
  for (const column of THERMALS) {
    const [mx, my] = worldToMap(column.x, column.z);
    ctx.strokeStyle = 'rgba(255,214,150,0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(mx, my, 4.2, 0.4, Math.PI * 1.7);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,150,0.9)';
    ctx.beginPath();
    ctx.arc(mx, my, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const runway of RUNWAYS) {
    const [mx, my] = worldToMap(runway.x, runway.z);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(runway.heading);
    ctx.fillStyle = '#f2e3b8';
    ctx.fillRect(-1.6, -7, 3.2, 14);
    ctx.restore();
  }
  // Island names last, on a dark halo, so no coastline or strip
  // marker can paint over them.
  for (const { label, x: lx, y: ly } of chartLabels) {
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,18,32,0.62)';
    const labelW = ctx.measureText(label).width + 6;
    ctx.beginPath();
    ctx.roundRect(lx - labelW / 2, ly - 9, labelW, 13, 4);
    ctx.fill();
    text(ctx, label, lx, ly, 10.5, '#eef3e2', 700, 'center');
  }
  if (objective) {
    const [ox, oy] = worldToMap(objective.x, objective.z);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, 7 + Math.sin(performance.now() / 280) * 1.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  const [px, py] = worldToMap(plane.x, plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function gauge(ctx, cx, cy, radius, label, value, unit, needleFraction) {
  ctx.fillStyle = '#101c33';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = radius * (i % 5 === 0 ? 0.78 : 0.86);
    ctx.strokeStyle = 'rgba(244,236,217,0.75)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.94, cy + Math.sin(angle) * radius * 0.94);
    ctx.stroke();
  }
  const needleAngle = Math.PI * 0.75 + clamp(needleFraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * radius * 0.8, cy + Math.sin(needleAngle) * radius * 0.8);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, cx, cy - radius * 0.42, 12.5, MUTED, 800, 'center');
  text(ctx, value, cx, cy + radius * 0.52, 27, INK, 800, 'center');
  text(ctx, unit, cx, cy + radius * 0.78, 11.5, MUTED, 600, 'center');
}

function bar(ctx, x, y, w, label, fraction, valueText, colour) {
  text(ctx, label, x, y + 4, 13.5, MUTED, 800);
  text(ctx, valueText, x + w, y + 4, 13.5, INK, 700, 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y + 10, w, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y + 10, Math.max(0, w * clamp(fraction, 0, 1)), 9, 4.5);
  ctx.fill();
}

function drawInstruments(ctx, plane, specs, env, width, height) {
  const panelW = 736;
  const panelH = 148;
  const x = (width - panelW) / 2;
  const y = height - panelH - 16;
  panel(ctx, x, y, panelW, panelH, 18);
  const feet = Math.max(0, Math.round(plane.y * 3.281));
  const knots = Math.round(plane.speed * 1.944);
  const heading = headingDegrees(plane.heading);
  gauge(ctx, x + 92, y + 74, 60, 'ALTITUDE', String(feet), 'feet', feet / 4200);
  gauge(ctx, x + 248, y + 74, 60, 'SPEED', String(knots), 'knots', knots / 170);
  gauge(ctx, x + 404, y + 74, 60, 'HEADING', `${String(heading).padStart(3, '0')}°`, 'compass', heading / 360);

  // Artificial horizon.
  const hx = x + 540;
  const hy = y + 62;
  const hr = 44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.bank);
  const pitchOffset = clamp(plane.pitch, -1, 1) * 20 + clamp(plane.vy, -12, 12) * 0.8;
  ctx.fillStyle = '#7fb6e4';
  ctx.fillRect(-hr * 1.4, -hr * 1.4 + pitchOffset, hr * 2.8, hr * 1.4);
  ctx.fillStyle = '#8a6a48';
  ctx.fillRect(-hr * 1.4, pitchOffset, hr * 2.8, hr * 1.4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hr * 1.4, pitchOffset);
  ctx.lineTo(hr * 1.4, pitchOffset);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 24, hy);
  ctx.lineTo(hx - 7, hy);
  ctx.lineTo(hx, hy + 6);
  ctx.lineTo(hx + 7, hy);
  ctx.lineTo(hx + 24, hy);
  ctx.stroke();
  // Variometer readout under the horizon: climb in feet per minute.
  const fpm = Math.round((plane.vario || 0) * 197);
  const varioLabel = `VARIO ${fpm >= 0 ? '+' : ''}${fpm} fpm`;
  text(ctx, varioLabel, hx, y + 132, 12.5, fpm > 120 ? '#8fe3a8' : MUTED, 800, 'center');

  const barX = x + 612;
  const barW = 104;
  bar(ctx, barX, y + 18, barW, 'FUEL', plane.fuel / specs.fuelCapacity,
    `${Math.round((plane.fuel / specs.fuelCapacity) * 100)}%`,
    plane.fuel / specs.fuelCapacity < 0.18 ? '#ff7a5c' : '#f2b04e');
  bar(ctx, barX, y + 60, barW, 'HULL', plane.hull / specs.hullCapacity,
    String(Math.max(0, Math.round(plane.hull))),
    plane.hull / specs.hullCapacity < 0.3 ? '#ff7a5c' : '#8fe3a8');
  bar(ctx, barX, y + 102, barW, 'THROTTLE', plane.throttle,
    `${Math.round(plane.throttle * 100)}%`, '#7fc4e8');

  // Warnings and state readouts above the panel.
  const warnings = [];
  if (plane.stallWarning && !plane.onGround) warnings.push(['STALL — NOSE DOWN, THROTTLE UP', '#ff7a5c']);
  if (plane.thermalLift > 1.6 && !plane.onGround) {
    warnings.push([`THERMAL LIFT +${plane.thermalLift.toFixed(1)} m/s — CIRCLE IN IT`, '#8fe3a8']);
  }
  if (plane.flaps) warnings.push(['FLAPS DOWN', GOLD]);
  if (Math.abs(plane.trim || 0) > 0.06) {
    warnings.push([`TRIM ${plane.trim > 0 ? 'NOSE-UP' : 'NOSE-DOWN'} ${Math.round(Math.abs(plane.trim) * 100)}%`, '#bcd8f2']);
  }
  if (plane.fuel <= 0) warnings.push(['TANK EMPTY — GLIDE HER IN', '#ff7a5c']);
  else if (plane.fuel / specs.fuelCapacity < 0.15) warnings.push(['LOW FUEL', '#ffb27a']);
  if (env.wind >= 6) {
    const cross = Math.abs(crosswindFor(RUNWAYS[0], env));
    warnings.push([`WIND ${Math.round(env.wind * 1.944)} KT · CROSSWIND ${Math.round(cross * 1.944)} KT`, '#bcd8f2']);
  }
  warnings.forEach(([label, colour], i) => {
    text(ctx, label, x + 6, y - 14 - i * 24, 15.5, colour, 800, 'left');
  });
}

function drawBanner(ctx, state, width) {
  if (state.elapsed > state.bannerUntil || !state.banner) return;
  // The pill lives in the free sky between mission board and chart.
  const left = 428;
  const right = width - 228;
  const centreX = (left + right) / 2;
  ctx.font = '700 17.5px system-ui, sans-serif';
  const words = state.banner.split(' ');
  const lines = [''];
  for (const word of words) {
    const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(trial).width > right - left - 40 && lines.length < 2) lines.push(word);
    else lines[lines.length - 1] = trial;
  }
  const w = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 44;
  const h = lines.length > 1 ? 62 : 42;
  panel(ctx, centreX - w / 2, 26, w, h, 21);
  lines.forEach((line, i) => {
    text(ctx, line, centreX, 26 + h / 2 + 6 + i * 22 - (lines.length - 1) * 11, 17.5, INK, 700, 'center');
  });
}

function drawObjectiveArrow(ctx, plane, objective, width, height) {
  if (!objective) return;
  const targetBearing = Math.atan2(objective.x - plane.x, objective.z - plane.z);
  let relative = targetBearing - plane.heading;
  while (relative > Math.PI) relative -= Math.PI * 2;
  while (relative < -Math.PI) relative += Math.PI * 2;
  if (Math.abs(relative) < 0.35) return; // it is in front of you already
  const cx = width / 2;
  const cy = height * 0.34;
  const radius = 92;
  const ax = cx + Math.sin(relative) * radius;
  const ay = cy - Math.cos(relative) * radius * 0.55;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(relative);
  ctx.fillStyle = 'rgba(255,196,92,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 10);
  ctx.lineTo(0, 4);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawFlightHud(ctx, view) {
  const { state, plane, world, specs, env, width, height } = view;
  drawMissionBoard(ctx, state, plane);
  drawLanternChart(ctx, world, plane, currentObjective(state), width);
  drawBanner(ctx, state, width);
  drawObjectiveArrow(ctx, plane, currentObjective(state), width, height);
  drawInstruments(ctx, plane, specs, env, width, height);
  if (plane.damageFlash > 0) {
    ctx.fillStyle = `rgba(220,60,40,${plane.damageFlash * 0.22})`;
    ctx.fillRect(0, 0, width, height);
  }
}

export function drawHangar(ctx, view) {
  const { campaign, selected, width, height } = view;
  ctx.fillStyle = 'rgba(10,16,30,0.42)';
  ctx.fillRect(0, 0, width, height);
  text(ctx, 'LANTERN POST', width / 2, 82, 64, INK, 900, 'center');
  text(ctx, '— Volcano Mail Run —', width / 2, 122, 30, GOLD, 800, 'center');
  text(ctx, 'Fly the LP-3 “Moth” between six volcanic islands: thread lantern rings, drop mail into lamp circles,',
    width / 2, 154, 17.5, INK, 600, 'center');
  text(ctx, 'photograph smoking craters, ride dawn thermals, and land on grass before the fuel — or the light — runs out.',
    width / 2, 178, 17.5, INK, 600, 'center');

  const panelX = width / 2 - 520;
  const panelY = 200;
  const panelW = 1040;
  const panelH = 356;
  panel(ctx, panelX, panelY, panelW, panelH, 18);
  text(ctx, 'THE NINE SORTIES', panelX + 34, panelY + 42, 19, GOLD, 800);
  text(ctx, 'HANGAR — KEYS 1–5 BUY', panelX + 560, panelY + 42, 19, GOLD, 800);
  SORTIES.forEach((sortie, i) => {
    const y = panelY + 76 + i * 29;
    const locked = sortie.id > campaign.unlocked;
    if (sortie.id === selected) {
      ctx.fillStyle = 'rgba(255,196,92,0.18)';
      ctx.beginPath();
      ctx.roundRect(panelX + 20, y - 22, 500, 28, 8);
      ctx.fill();
    }
    const stars = campaign.stars[sortie.id] || 0;
    text(ctx, `Sortie ${sortie.id} · ${sortie.name}`, panelX + 34, y, 17,
      locked ? MUTED : sortie.id === selected ? INK : '#dbe2ef', sortie.id === selected ? 800 : 600);
    for (let s = 0; s < 3; s++) {
      text(ctx, '★', panelX + 448 + s * 24, y, 16, s < stars ? GOLD : 'rgba(185,194,212,0.4)', 800, 'center');
    }
    if (locked) text(ctx, 'locked', panelX + 404, y, 13, MUTED, 600, 'right');
  });
  text(ctx, `Credits ${campaign.credits} · Total score ${campaign.totalScore} · ↑↓ choose sortie`,
    panelX + 34, panelY + panelH - 20, 16.5, GOLD, 700);

  UPGRADES.forEach((upgrade, i) => {
    const y = panelY + 64 + i * 56;
    const level = campaign.levels[upgrade.id] || 0;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(panelX + 548, y - 8, 458, 48, 10);
    ctx.fill();
    text(ctx, `${i + 1}. ${upgrade.name}`, panelX + 566, y + 14, 17, INK, 800);
    text(ctx, upgrade.blurb, panelX + 566, y + 34, 13.5, MUTED, 600);
    const costLabel = level >= 3 ? 'MAX' : `${upgradeCost(upgrade, level)} cr`;
    text(ctx, costLabel, panelX + 988, y + 14, 16, GOLD, 800, 'right');
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = s < level ? GOLD : 'rgba(185,194,212,0.35)';
      ctx.beginPath();
      ctx.arc(panelX + 976 - (2 - s) * 20, y + 30, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const buttonW = 460;
  const buttonX = width / 2 - buttonW / 2;
  const buttonY = panelY + panelH + 20;
  ctx.fillStyle = '#d95f33';
  ctx.beginPath();
  ctx.roundRect(buttonX, buttonY, buttonW, 52, 14);
  ctx.fill();
  text(ctx, 'TAKE OFF — PRESS ENTER OR CLICK', width / 2, buttonY + 35, 20, '#ffffff', 900, 'center');
  CONTROL_LINES.slice(0, 4).forEach((line, i) => {
    const colX = i < 2 ? width / 2 - 340 : width / 2 + 40;
    const rowY = buttonY + 80 + (i % 2) * 22;
    text(ctx, line, colX, rowY, 14, MUTED, 600);
  });
  if (view.notice) text(ctx, view.notice, width / 2, buttonY - 10, 16, '#ffb27a', 700, 'center');
}

export function drawDebrief(ctx, view) {
  const { state, result, width, height } = view;
  ctx.fillStyle = 'rgba(10,16,30,0.55)';
  ctx.fillRect(0, 0, width, height);
  const panelW = 640;
  const panelH = 430;
  const x = width / 2 - panelW / 2;
  const y = height / 2 - panelH / 2;
  panel(ctx, x, y, panelW, panelH, 20);
  const title = result.finished ? 'SORTIE COMPLETE' : 'SORTIE LOST';
  text(ctx, title, width / 2, y + 62, 36, result.finished ? GOLD : '#ff9d7a', 900, 'center');
  text(ctx, `Sortie ${state.sortie.id} · ${state.sortie.name}`, width / 2, y + 94, 18, INK, 700, 'center');
  if (!result.finished && state.failReason) {
    text(ctx, state.failReason, width / 2, y + 124, 16, MUTED, 600, 'center');
  }
  let rowY = y + 158;
  for (const entry of state.log.slice(-6)) {
    text(ctx, entry.name, x + 48, rowY, 16, INK, 600);
    text(ctx, `+${entry.points}`, x + panelW - 48, rowY, 16, GOLD, 800, 'right');
    rowY += 27;
  }
  rowY += 8;
  const lines = [
    ['Time', `${formatClock(state.elapsed)} (par ${formatClock(state.sortie.parSeconds)})`],
    ['Time bonus', `+${result.timeBonus}`],
    ['Hull bonus', `+${result.hullBonus}`],
    ['Score', String(result.total)],
    ['Credits earned', `+${result.credits} cr`],
  ];
  for (const [label, value] of lines) {
    text(ctx, label, x + 48, rowY, 16.5, MUTED, 600);
    text(ctx, value, x + panelW - 48, rowY, 16.5, INK, 800, 'right');
    rowY += 28;
  }
  for (let s = 0; s < 3; s++) {
    text(ctx, '★', width / 2 - 44 + s * 44, y + panelH - 66, 36,
      s < result.stars ? GOLD : 'rgba(185,194,212,0.35)', 900, 'center');
  }
  text(ctx, 'ENTER — back to the hangar · R — fly it again', width / 2, y + panelH - 26, 15.5, MUTED, 600, 'center');
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(10,16,30,0.5)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 280, height / 2 - 170, 560, 340, 20);
  text(ctx, 'PAUSED', width / 2, height / 2 - 104, 38, GOLD, 900, 'center');
  CONTROL_LINES.forEach((line, i) => {
    text(ctx, line, width / 2, height / 2 - 52 + i * 27, 16.5, INK, 600, 'center');
  });
  text(ctx, 'P or ESC — resume', width / 2, height / 2 + 140, 15.5, MUTED, 600, 'center');
}
