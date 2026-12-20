// Lantern Post: Volcano Mail Run — game loop and screen flow.
// Screens: hangar (title + sorties + upgrades) -> flying -> debrief.
// A ?shot=cover|hangar|night|landing query poses a deterministic
// frame for screenshots; normal play never reads it.
import { SORTIES, UPGRADES } from './config.js';
import { buildWorld } from './world.js';
import { newPlane, stepPlane, dropCrate, stepCrate } from './physics.js';
import {
  newCampaign, newSortieState, stepMissions, sortieResult, applyResult,
  buyUpgrade, currentObjective,
} from './missions.js';
import { drawScene } from './render.js';
import {
  drawInstrumentPanel, drawMissionBoard, drawMinimap, drawObjectiveArrow,
  drawTitleScreen, drawDebrief, drawPause, drawMessage,
} from './hud.js';
import { Input, regionAt } from './input.js';
import { LanternAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') || 1220);

const world = buildWorld(seed);
const input = new Input(canvas);
const audio = new LanternAudio();

let campaign = loadCampaign();
let sortieState = newSortieState(campaign);
let plane = newPlane(campaign.levels, sortieState.sortie.fuel);
let screen = 'hangar'; // hangar | flying | paused | debrief
let cameraMode = 'chase';
let time = 0;
let regions = [];
let result = null;
let resultApplied = false;
let stallBeepAt = 0;
let collisionCooldownUntil = 0;
let menuOrbit = 0.6;

function loadCampaign() {
  try {
    const saved = JSON.parse(window.localStorage.getItem('lantern-post-campaign') || 'null');
    if (saved && Array.isArray(saved.stars) && saved.levels) return saved;
  } catch { /* private mode: fly without saving */ }
  return newCampaign();
}

function saveCampaign() {
  try {
    window.localStorage.setItem('lantern-post-campaign', JSON.stringify(campaign));
  } catch { /* saving is a courtesy, never a requirement */ }
}

function startSortie() {
  sortieState = newSortieState(campaign);
  plane = newPlane(campaign.levels, sortieState.sortie.fuel);
  result = null;
  resultApplied = false;
  screen = 'flying';
  audio.wake();
}

function toHangar() {
  sortieState = newSortieState(campaign);
  plane = newPlane(campaign.levels, sortieState.sortie.fuel);
  screen = 'hangar';
  saveCampaign();
}

function poseMenuBackdrop(dt) {
  // The Moth circles Emberwick behind the hangar board, lamps lit.
  menuOrbit += dt * 0.055;
  const radius = 980;
  plane.x = Math.sin(menuOrbit) * radius;
  plane.z = Math.cos(menuOrbit) * radius - 200;
  plane.y = 340 + Math.sin(time * 0.4) * 26;
  plane.heading = menuOrbit + Math.PI / 2 + Math.PI;
  plane.roll = -0.34;
  plane.pitch = 0.03;
  plane.speed = 46;
  plane.throttle = 0.62;
  plane.propAngle += dt * 34;
}

function handleTaps(taps) {
  for (const tap of taps) {
    if (tap === 'KeyM') {
      audio.wake();
      audio.setMuted(!audio.muted);
      continue;
    }
    if (screen === 'hangar') {
      if (tap === 'Enter') startSortie();
      if (tap.startsWith('Digit')) {
        const upgrade = UPGRADES[Number(tap.slice(5)) - 1];
        if (upgrade) tryBuy(upgrade.id);
      }
      if (tap === 'Click') {
        audio.wake();
        const id = regionAt(regions, input.mouse.clicked);
        if (id === 'start') startSortie();
        else if (id && id.startsWith('buy-')) tryBuy(id.slice(4));
      }
    } else if (screen === 'flying') {
      if (tap === 'KeyC') cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
      if (tap === 'KeyF') plane.flaps = !plane.flaps;
      if (tap === 'KeyP' || tap === 'Escape') screen = 'paused';
      if (tap === 'KeyR') startSortie();
      if (tap === 'Space') pilotAction();
    } else if (screen === 'paused') {
      if (tap === 'KeyP' || tap === 'Escape' || tap === 'Enter') screen = 'flying';
      if (tap === 'KeyR') startSortie();
      if (tap === 'KeyQ') toHangar();
    } else if (screen === 'debrief') {
      if (tap === 'Enter' || tap === 'Click') advanceFromDebrief();
      if (tap === 'Escape' && sortieState.failed) toHangar();
    }
  }
}

function tryBuy(id) {
  audio.wake();
  const outcome = buyUpgrade(campaign, id);
  if (outcome.ok) {
    audio.buyClink();
    plane = newPlane(campaign.levels, sortieState.sortie.fuel);
    saveCampaign();
  } else {
    audio.denied();
  }
}

let pendingPhoto = false;
function pilotAction() {
  const objective = currentObjective(sortieState);
  if (!objective) return;
  if (objective.kind === 'drop') {
    if (sortieState.cratesLeft > 0 && !plane.onGround) {
      sortieState.crates.push(dropCrate(plane));
      sortieState.cratesLeft -= 1;
      sortieState.message = 'Crate away — watch the parachute drift.';
      sortieState.messageUntil = sortieState.elapsed + 3;
      audio.tone(520, 0.18, 'triangle', 0.08, 0, 300);
    } else {
      audio.denied();
    }
  } else if (objective.kind === 'photo') {
    pendingPhoto = true;
    audio.cameraClick();
  } else {
    audio.tone(740, 0.12, 'sine', 0.05);
  }
}

function advanceFromDebrief() {
  if (sortieState.failed) {
    startSortie();
    return;
  }
  if (!resultApplied && result) {
    applyResult(campaign, result);
    resultApplied = true;
    saveCampaign();
  }
  toHangar();
}

function checkBalloonCollision() {
  if (time < collisionCooldownUntil) return;
  for (const balloon of world.balloons) {
    const bx = balloon.x + Math.sin(time * balloon.drift) * 120;
    const dist = Math.hypot(plane.x - bx, plane.y - balloon.y, plane.z - balloon.z);
    if (dist < 46) {
      plane.hull -= 16;
      plane.heading += 0.5;
      plane.speed *= 0.82;
      collisionCooldownUntil = time + 2.5;
      sortieState.message = 'Balloon canvas across the wing! Hull dented, pride worse.';
      sortieState.messageUntil = sortieState.elapsed + 4;
      audio.hardImpact();
    }
  }
}

function stepFlying(dt) {
  const flight = input.flightInput();
  const physicsEvents = stepPlane(plane, flight, dt, {
    wind: sortieState.sortie.wind,
    gustPhase: campaign.sortieIndex * 1.7 + 0.6,
    time,
    levels: campaign.levels,
    stormCells: sortieState.sortie.id === 'storm-ferry' ? world.stormCells : [],
  });
  for (const crate of sortieState.crates) {
    const wasLanded = crate.landed;
    stepCrate(crate, dt, sortieState.sortie.wind);
    if (!wasLanded && crate.landed) audio.crateThump();
  }
  const missionEvents = stepMissions(
    sortieState, plane, { photo: pendingPhoto }, dt, physicsEvents,
  );
  pendingPhoto = false;
  for (const event of missionEvents) {
    if (event.type === 'objective') audio.ringChime();
    if (event.type === 'sortie-done') {
      result = sortieResult(campaign, sortieState, plane);
      screen = 'debrief';
      audio.sortieFanfare();
    }
    if (event.type === 'failed') {
      screen = 'debrief';
      audio.hardImpact();
    }
  }
  if (physicsEvents.includes('hard-impact')) audio.hardImpact();
  if (physicsEvents.includes('landed-stopped')) audio.landingRoll();
  if (physicsEvents.includes('stall') && time > stallBeepAt) {
    audio.stallWarn();
    stallBeepAt = time + 0.85;
  }
  if (physicsEvents.includes('chart-edge') && sortieState.elapsed > sortieState.messageUntil) {
    sortieState.message = 'Edge of the chart — the trade wind turns you home.';
    sortieState.messageUntil = sortieState.elapsed + 3.5;
  }
  checkBalloonCollision();
  audio.update(plane, true);
}

function draw() {
  const { objectiveScreen } = drawScene(ctx, W, H, {
    plane, world, sortieState, time, cameraMode,
  });
  if (screen === 'hangar') {
    const hoverId = regionAt(regions, { x: input.mouse.x, y: input.mouse.y });
    regions = drawTitleScreen(ctx, W, H, campaign, hoverId);
  } else {
    drawMissionBoard(ctx, W, H, campaign, sortieState, plane);
    drawMinimap(ctx, W, H, plane, sortieState);
    drawObjectiveArrow(ctx, W, H, plane, sortieState, objectiveScreen);
    drawMessage(ctx, W, H, sortieState);
    drawInstrumentPanel(ctx, W, H, plane, sortieState);
    if (screen === 'paused') drawPause(ctx, W, H);
    if (screen === 'debrief') {
      regions = drawDebrief(ctx, W, H, campaign, sortieState, result, sortieState.failed);
    }
  }
}

// --- Deterministic screenshot poses -------------------------------------
function poseShot(mode) {
  campaign = newCampaign();
  campaign.credits = 640;
  campaign.totalScore = 4820;
  campaign.stars = [3, 2, 3, 0, 0, 0];
  campaign.levels = { engine: 2, wings: 1, tank: 2, hull: 1, rudder: 1 };
  time = 14.25;
  if (mode === 'hangar') {
    campaign.sortieIndex = 3;
    sortieState = newSortieState(campaign);
    plane = newPlane(campaign.levels, 100);
    screen = 'hangar';
    menuOrbit = 2.35;
    poseMenuBackdrop(0);
    return;
  }
  if (mode === 'night') {
    campaign.sortieIndex = 4;
    sortieState = newSortieState(campaign);
    sortieState.objectiveIndex = 1;
    sortieState.score = 420;
    sortieState.elapsed = 96;
    sortieState.message = 'The lighthouse beam marks the turn.';
    sortieState.messageUntil = 999;
    plane = newPlane(campaign.levels, 74);
    Object.assign(plane, {
      x: 680, y: 365, z: -720, heading: 1.94, pitch: 0.02, roll: -0.15,
      speed: 47, throttle: 0.66, fuel: 74,
    });
    screen = 'flying';
    return;
  }
  if (mode === 'landing') {
    campaign.sortieIndex = 5;
    sortieState = newSortieState(campaign);
    sortieState.objectiveIndex = 2;
    sortieState.score = 610;
    sortieState.elapsed = 148;
    sortieState.message = 'Final approach — Emberwick 36, flaps down, mind the crosswind.';
    sortieState.messageUntil = 999;
    plane = newPlane(campaign.levels, 31);
    Object.assign(plane, {
      x: 150, y: 152, z: -540, heading: -0.06, pitch: -0.07, roll: 0.05,
      speed: 29, throttle: 0.34, fuel: 31, flaps: true,
    });
    screen = 'flying';
    return;
  }
  // cover: golden hour, banking toward the gull-climb ring with Mount
  // Sora smoking beyond it and the terraces falling to the sea.
  campaign.sortieIndex = 0;
  sortieState = newSortieState(campaign);
  sortieState.objectiveIndex = 1;
  sortieState.score = 200;
  sortieState.elapsed = 52;
  sortieState.message = 'Ring 2 ahead — Mount Sora smoking beyond the terraces.';
  sortieState.messageUntil = 999;
  plane = newPlane(campaign.levels, 88);
  Object.assign(plane, {
    x: -210, y: 272, z: 700, heading: 0.43, pitch: 0.03, roll: -0.24,
    speed: 49, throttle: 0.68, fuel: 88,
  });
  screen = 'flying';
}

if (shotMode) {
  poseShot(shotMode);
  draw();
  // One more frame after fonts settle, still the same frozen pose.
  requestAnimationFrame(() => draw());
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    handleTaps(input.drainTaps());
    accumulator += dt;
    while (accumulator >= STEP) {
      time += STEP;
      if (screen === 'flying') stepFlying(STEP);
      else if (screen === 'hangar') poseMenuBackdrop(STEP);
      accumulator -= STEP;
    }
    if (screen !== 'flying') audio.update(plane, false);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Exposed for the local smoke harness; harmless in the browser.
window.__lanternPost = { SORTIES, getState: () => ({ screen, campaign, sortieState, plane }) };
