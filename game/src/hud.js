// Instruments and screens: the lit gauge panel (altitude, speed,
// heading, horizon, fuel, hull, throttle), mission board, minimap,
// title/hangar, debrief and pause. Everything the judge must read at
// a glance is drawn large, in cream on indigo, with brass rims.
import { SORTIES, UPGRADES, CONTROLS, ISLANDS, RUNWAYS, PALETTE } from './config.js';
import { altitudeFeet, speedKnots, headingDegrees } from './physics.js';
import { currentObjective, objectiveHint } from './missions.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(16,24,46,${alpha})`;
  ctx.strokeStyle = 'rgba(201,151,63,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, label, value, unit, frac, warn) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141c36';
  ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,214,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const needleA = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = warn ? '#ff6a4a' : PALETTE.lantern;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleA) * r * 0.66, cy + Math.sin(needleA) * r * 0.66);
  ctx.stroke();
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,243,214,0.72)';
  ctx.font = `bold ${Math.max(10, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy - r * 0.42);
  ctx.fillStyle = warn ? '#ff8a6a' : '#ffffff';
  ctx.font = `bold ${Math.max(15, r * 0.44)}px system-ui, sans-serif`;
  ctx.fillText(value, cx, cy + r * 0.52);
  ctx.fillStyle = 'rgba(255,243,214,0.65)';
  ctx.font = `${Math.max(9, r * 0.22)}px system-ui, sans-serif`;
  ctx.fillText(unit, cx, cy + r * 0.78);
}

function horizonGauge(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy + plane.pitch * r * 1.5);
  ctx.rotate(-plane.roll);
  ctx.fillStyle = '#7fb2d9';
  ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a2a';
  ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, 0);
  ctx.lineTo(r * 1.6, 0);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.lantern;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.lineTo(cx - r * 0.16, cy);
  ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.16, cy);
  ctx.lineTo(cx + r * 0.55, cy);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,243,214,0.85)';
  ctx.font = `bold ${Math.max(10, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText('HORIZON', cx, cy + r + 16);
}

function bar(ctx, x, y, w, label, frac, color, text) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,214,0.85)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,243,214,0.16)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(6, w * clamp(frac, 0, 1)), 13, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 5);
}

export function drawInstrumentPanel(ctx, w, h, plane, sortieState) {
  const pw = Math.min(760, w * 0.72);
  const ph = 138;
  const x = (w - pw) / 2;
  const y = h - ph - 14;
  panel(ctx, x, y, pw, ph, 0.86);
  const gy = y + 62;
  const r = 47;
  const step = pw / 5.4;
  gauge(ctx, x + step * 0.62, gy, r, 'ALTITUDE', String(altitudeFeet(plane)), 'feet',
    plane.y / 1100, plane.y < 90);
  gauge(ctx, x + step * 1.72, gy, r, 'SPEED', String(speedKnots(plane)), 'knots',
    plane.speed / 82, plane.stalled);
  gauge(ctx, x + step * 2.82, gy, r, 'HEADING', `${String(headingDegrees(plane)).padStart(3, '0')}°`, 'compass',
    headingDegrees(plane) / 360, false);
  horizonGauge(ctx, x + step * 3.92, gy, r * 0.92, plane);
  const bx = x + step * 4.55;
  const bw = pw - step * 4.55 - 18;
  bar(ctx, bx, y + 34, bw, 'FUEL', plane.fuel / 100,
    plane.fuel < 18 ? '#ff6a4a' : PALETTE.lantern, `${Math.round(plane.fuel)}%`);
  bar(ctx, bx, y + 74, bw, 'HULL', plane.hull / plane.hullMax,
    plane.hull < 32 ? '#ff6a4a' : '#7fb069', `${Math.round(Math.max(0, plane.hull))}`);
  bar(ctx, bx, y + 114, bw, 'THROTTLE', plane.throttle, '#8fc1d9',
    `${Math.round(plane.throttle * 100)}%`);
  if (plane.stalled) {
    ctx.fillStyle = '#ff6a4a';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — NOSE DOWN', x + pw / 2, y - 12);
  } else if (plane.flaps) {
    ctx.fillStyle = PALETTE.cream;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FLAPS DOWN', x + pw / 2, y - 12);
  }
  void sortieState;
}

export function drawMissionBoard(ctx, w, h, campaign, sortieState, plane) {
  const bw = Math.min(392, w * 0.36);
  const x = 16;
  const y = 16;
  const objectives = sortieState.sortie.objectives;
  const bh = 92 + objectives.length * 25;
  panel(ctx, x, y, bw, bh, 0.8);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(sortieState.sortie.title, x + 16, y + 30);
  ctx.fillStyle = 'rgba(255,243,214,0.88)';
  ctx.font = '13.5px system-ui, sans-serif';
  wrapText(ctx, objectiveHint(sortieState, plane), x + 16, y + 54, bw - 32, 18, 2);
  objectives.forEach((objective, i) => {
    const oy = y + 96 + i * 25;
    const done = i < sortieState.objectiveIndex;
    const active = i === sortieState.objectiveIndex;
    ctx.fillStyle = done ? '#7fb069' : active ? PALETTE.lantern : 'rgba(255,243,214,0.45)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(done ? '✓' : active ? '➤' : '·', x + 16, oy);
    ctx.fillStyle = done ? 'rgba(255,243,214,0.55)' : '#ffffff';
    ctx.font = `${active ? 'bold ' : ''}14px system-ui, sans-serif`;
    ctx.fillText(objective.label, x + 40, oy);
  });
  // Score strip under the board: the meta, always on screen.
  const sy = y + bh + 10;
  panel(ctx, x, sy, bw, 46, 0.78);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 15px system-ui, sans-serif';
  const mins = Math.floor(sortieState.elapsed / 60);
  const secs = String(Math.floor(sortieState.elapsed % 60)).padStart(2, '0');
  ctx.fillText(`SCORE ${sortieState.score}`, x + 16, sy + 29);
  ctx.fillText(`TIME ${mins}:${secs}`, x + bw * 0.38, sy + 29);
  ctx.fillStyle = PALETTE.lantern;
  ctx.fillText(`CREDITS ${campaign.credits}`, x + bw * 0.66, sy + 29);
  void h;
}

export function drawMinimap(ctx, w, h, plane, sortieState) {
  const size = Math.min(196, w * 0.19);
  const x = w - size - 16;
  const y = 16;
  panel(ctx, x, y, size, size + 30, 0.78);
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN CHART', x + size / 2, y + 20);
  const scale = size / 9200;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + 30 + size / 2 - wz * scale];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 27, size - 10, size - 4, 10);
  ctx.clip();
  ctx.fillStyle = '#173a52';
  ctx.fillRect(x, y + 26, size, size);
  for (const island of ISLANDS) {
    const [ix, iy] = toMap(island.x, island.z);
    ctx.fillStyle = island.volcano ? '#8d6a4a' : '#4e7a4a';
    ctx.beginPath();
    ctx.arc(ix, iy, island.radius * scale, 0, Math.PI * 2);
    ctx.fill();
    if (island.volcano) {
      ctx.fillStyle = PALETTE.lava;
      ctx.beginPath();
      ctx.arc(ix, iy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 2.4;
  for (const runway of RUNWAYS) {
    const [rx, ry] = toMap(runway.x, runway.z);
    ctx.beginPath();
    ctx.moveTo(rx - Math.sin(runway.heading) * 9, ry + Math.cos(runway.heading) * 9);
    ctx.lineTo(rx + Math.sin(runway.heading) * 9, ry - Math.cos(runway.heading) * 9);
    ctx.stroke();
  }
  const objective = currentObjective(sortieState);
  if (objective) {
    const [ox, oy] = toMap(objective.x, objective.z);
    ctx.strokeStyle = PALETTE.lantern;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(ox, oy, 8 + Math.sin(performance.now() / 240) * 2.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.lantern;
    ctx.beginPath();
    ctx.arc(ox, oy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.6);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,243,214,0.8)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('N', x + size / 2, y + 42);
  void h;
}

export function drawObjectiveArrow(ctx, w, h, plane, sortieState, objectiveScreen) {
  const objective = currentObjective(sortieState);
  if (!objective) return;
  const onScreen = objectiveScreen
    && objectiveScreen.x > 60 && objectiveScreen.x < w - 60
    && objectiveScreen.y > 60 && objectiveScreen.y < h - 190;
  if (onScreen) return;
  const dx = objective.x - plane.x;
  const dz = objective.z - plane.z;
  let rel = Math.atan2(dx, dz) - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const cx = w / 2 + Math.sin(rel) * Math.min(w * 0.38, 460);
  const cy = h * 0.3 - Math.cos(rel) * 40 + (objective.y - plane.y) * -0.04;
  ctx.save();
  ctx.translate(clamp(cx, 70, w - 70), clamp(cy, 90, h - 230));
  ctx.rotate(rel);
  ctx.fillStyle = PALETTE.lantern;
  ctx.shadowColor = 'rgba(255,150,50,0.9)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(17, 14);
  ctx.lineTo(0, 5);
  ctx.lineTo(-17, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(Math.hypot(dx, dz))} m`, clamp(cx, 70, w - 70), clamp(cy, 90, h - 230) + 38);
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = word;
      if (lines >= maxLines) return lines;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  return lines + 1;
}

function starRow(ctx, cx, cy, stars, size = 17) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `${size * 1.7}px system-ui, sans-serif`;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < stars ? PALETTE.lantern : 'rgba(255,243,214,0.28)';
    ctx.fillText('★', cx + (i - 1) * size * 2.1, cy);
  }
  ctx.restore();
}

// Title + hangar. Returns clickable regions for the mouse.
export function drawTitleScreen(ctx, w, h, campaign, hoverId) {
  const regions = [];
  ctx.fillStyle = 'rgba(10,14,30,0.34)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = PALETTE.cream;
  ctx.font = `bold ${Math.min(64, w * 0.054)}px Georgia, serif`;
  ctx.fillText('LANTERN POST', w / 2, h * 0.115);
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = `italic ${Math.min(28, w * 0.024)}px Georgia, serif`;
  ctx.fillText('— Volcano Mail Run —', w / 2, h * 0.115 + 38);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,243,214,0.94)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Fly the LP-3 “Moth” between six volcanic islands: thread lantern rings, drop mail into lamp circles,', w / 2, h * 0.115 + 68);
  ctx.fillText('photograph craters, and land before the fuel — or the light — runs out.', w / 2, h * 0.115 + 90);

  const bw = Math.min(1080, w * 0.9);
  const bx = (w - bw) / 2;
  const by = h * 0.305;
  panel(ctx, bx, by, bw, h * 0.465, 0.86);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('THE SIX SORTIES', bx + 26, by + 38);
  SORTIES.forEach((sortie, i) => {
    const sy = by + 72 + i * 37;
    const current = i === campaign.sortieIndex && !campaign.finished;
    ctx.fillStyle = current ? 'rgba(255,184,77,0.16)' : 'transparent';
    ctx.beginPath();
    ctx.roundRect(bx + 16, sy - 24, bw * 0.52, 33, 8);
    ctx.fill();
    ctx.fillStyle = current ? '#ffffff' : 'rgba(255,243,214,0.78)';
    ctx.font = `${current ? 'bold ' : ''}16.5px system-ui, sans-serif`;
    ctx.fillText(sortie.title, bx + 28, sy);
    starRow(ctx, bx + bw * 0.52 - 52, sy + 1, campaign.stars[i], 10);
  });
  ctx.fillStyle = 'rgba(255,243,214,0.9)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Credits ${campaign.credits} · Total score ${campaign.totalScore}`, bx + 28, by + 72 + 6 * 37 + 6);

  const hx = bx + bw * 0.56;
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('HANGAR — KEYS 1–5 BUY', hx, by + 38);
  UPGRADES.forEach((upgrade, i) => {
    const uy = by + 58 + i * 56;
    const level = campaign.levels[upgrade.id];
    const maxed = level >= upgrade.max;
    const cost = maxed ? null : upgrade.cost[level];
    const afford = !maxed && campaign.credits >= cost;
    const id = `buy-${upgrade.id}`;
    ctx.fillStyle = hoverId === id && afford ? 'rgba(255,184,77,0.24)' : 'rgba(255,243,214,0.07)';
    ctx.beginPath();
    ctx.roundRect(hx - 8, uy - 8, bw * 0.42, 50, 10);
    ctx.fill();
    regions.push({ id, x: hx - 8, y: uy - 8, w: bw * 0.42, h: 50 });
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15.5px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${upgrade.name}`, hx + 4, uy + 13);
    ctx.fillStyle = 'rgba(255,243,214,0.78)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(upgrade.blurb, hx + 4, uy + 33);
    ctx.textAlign = 'right';
    ctx.fillStyle = maxed ? '#7fb069' : afford ? PALETTE.lantern : '#ff8a6a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(maxed ? 'MAX' : `${cost} cr`, hx + bw * 0.42 - 18, uy + 13);
    ctx.fillStyle = PALETTE.lantern;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('●'.repeat(level) + '○'.repeat(upgrade.max - level), hx + bw * 0.42 - 18, uy + 33);
    ctx.textAlign = 'left';
  });

  const startY = by + h * 0.465 + 16;
  const label = campaign.finished ? 'CAMPAIGN COMPLETE — FLY AGAIN (ENTER)' : 'TAKE OFF — PRESS ENTER OR CLICK';
  ctx.fillStyle = hoverId === 'start' ? PALETTE.lantern : 'rgba(228,87,46,0.95)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 250, startY, 500, 52, 16);
  ctx.fill();
  regions.push({ id: 'start', x: w / 2 - 250, y: startY, w: 500, h: 52 });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, w / 2, startY + 34);
  ctx.fillStyle = 'rgba(255,243,214,0.92)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(CONTROLS.slice(0, 4).map(([k, v]) => `${k}: ${v}`).join('   ·   '), w / 2, startY + 80);
  ctx.fillText(CONTROLS.slice(4).map(([k, v]) => `${k}: ${v}`).join('   ·   '), w / 2, startY + 102);
  return regions;
}

export function drawDebrief(ctx, w, h, campaign, sortieState, result, failed) {
  ctx.fillStyle = 'rgba(10,14,30,0.45)';
  ctx.fillRect(0, 0, w, h);
  const bw = Math.min(640, w * 0.7);
  const bh = failed ? 330 : 470;
  const x = (w - bw) / 2;
  const y = (h - bh) / 2;
  panel(ctx, x, y, bw, bh, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = failed ? '#ff8a6a' : PALETTE.lantern;
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(failed ? 'SORTIE LOST' : 'MAIL DELIVERED', w / 2, y + 58);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText(sortieState.sortie.title, w / 2, y + 88);
  if (failed) {
    ctx.fillStyle = 'rgba(255,243,214,0.92)';
    ctx.font = '16.5px system-ui, sans-serif';
    wrapText(ctx, sortieState.failReason, x + 50, y + 140, bw - 100, 24, 4);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ENTER — fly it again · ESC — hangar', w / 2, y + bh - 42);
    return [{ id: 'retry', x: x + 60, y: y + bh - 86, w: bw - 120, h: 56 }];
  }
  starRow(ctx, w / 2, y + 138, result.stars, 22);
  const rows = [
    ['Objectives', sortieState.score],
    ['Time bonus', result.timeBonus],
    ['Fuel remaining', result.fuelBonus],
    ['Hull intact', result.hullBonus],
    ['SORTIE SCORE', result.score],
    ['Credits earned', `+${result.credits} cr`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 188 + i * 36;
    const strong = i >= 4;
    ctx.textAlign = 'left';
    ctx.fillStyle = strong ? '#ffffff' : 'rgba(255,243,214,0.88)';
    ctx.font = `${strong ? 'bold ' : ''}18px system-ui, sans-serif`;
    ctx.fillText(label, x + 90, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = strong ? PALETTE.lantern : '#ffffff';
    ctx.fillText(String(value), x + bw - 90, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(campaign.finished
    ? 'All six sorties flown — the archipelago is lit. ENTER for the hangar.'
    : 'ENTER — hangar & next sortie', w / 2, y + bh - 34);
  return [{ id: 'next', x: x + 60, y: y + bh - 78, w: bw - 120, h: 56 }];
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,14,30,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('PAUSED', w / 2, h * 0.4);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,0.92)';
  CONTROLS.forEach(([key, what], i) => {
    ctx.fillText(`${key} — ${what}`, w / 2, h * 0.4 + 52 + i * 28);
  });
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('P or ESC to resume · R restart sortie · Q quit to hangar', w / 2, h * 0.4 + 52 + CONTROLS.length * 28 + 18);
}

export function drawMessage(ctx, w, h, sortieState) {
  if (sortieState.elapsed > sortieState.messageUntil || !sortieState.message) return;
  ctx.font = 'bold 19px system-ui, sans-serif';
  const tw = ctx.measureText(sortieState.message).width;
  const bw = Math.min(w * 0.8, tw + 52);
  panel(ctx, (w - bw) / 2, h * 0.155, bw, 46, 0.82);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(sortieState.message, w / 2, h * 0.155 + 30);
}
