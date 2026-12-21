// Lantern Post: Volcano Mail Run — game loop and screen flow.
// Hangar -> sortie -> debrief, with screenshot poses (?shot=cover,
// hangar, night, landing) that stage real renders of the game's own
// code for the bounty dossier.

import { createAudio } from './audio.js';
import { SORTIES, WORLD_SEED, runwayById } from './config.js';
import { drawDebrief, drawFlightHud, drawHangar, drawPaused } from './hud.js';
import { createInput } from './input.js';
import {
  applyResult, buyUpgrade, currentObjective, failSortie, handleTouchdown,
  loadCampaign, saveCampaign, sortieResult, startSortie, updateSortie,
} from './missions.js';
import {
  bearingTo, newPlane, placeAirborne, placeOnRunway, planeSpecs, stepPlane, windAt,
} from './physics.js';
import { drawScene } from './render.js';
import { buildWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || WORLD_SEED;
const world = buildWorld(seed);
const input = createInput(window);
const audio = createAudio();
const storage = (() => { try { return window.localStorage; } catch { return null; } })();

let campaign = loadCampaign(storage);
let screen = 'hangar';
let selectedSortie = Math.min(campaign.unlocked, SORTIES.length);
let plane = newPlane(campaign.levels, 345);
let sortieState = startSortie(1);
let cameraMode = 'chase';
let notice = '';
let result = null;
let resultApplied = false;
let endTimer = 0;
let stallHornTimer = 0;
let particles = [];
let shotTime = null;

function env() {
  return {
    wind: sortieState.sortie.wind,
    windFrom: sortieState.sortie.windFrom,
    time: shotTime !== null ? shotTime : sortieState.elapsed,
    levels: campaign.levels,
  };
}

function burst(colour, count = 26) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 60 + Math.random() * 190;
    particles.push({
      x: canvas.width / 2, y: canvas.height * 0.42,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40,
      size: 3 + Math.random() * 4, life: 0.9, maxLife: 0.9,
      colour, alpha: 0.9,
    });
  }
}

function beginSortie(sortieId) {
  sortieState = startSortie(sortieId);
  plane = newPlane(campaign.levels);
  const sortie = sortieState.sortie;
  if (sortie.airborne) {
    const first = sortie.objectives[0];
    const runway = runwayById(sortie.startRunway);
    const heading = bearingTo(runway.x, runway.z, first.x, first.z);
    const startY = first.kind === 'ring' ? first.y : 340;
    placeAirborne(
      plane,
      first.x - Math.sin(heading) * 980,
      startY,
      first.z - Math.cos(heading) * 980,
      heading,
      48,
    );
  } else {
    placeOnRunway(plane, sortie.startRunway);
  }
  result = null;
  resultApplied = false;
  endTimer = 0;
  particles = [];
  screen = 'flying';
  audio.unlock();
}

function finishToDebrief() {
  result = sortieResult(sortieState, plane);
  if (!resultApplied) {
    applyResult(campaign, sortieState, result);
    saveCampaign(storage, campaign);
    resultApplied = true;
    if (result.finished) audio.sortieFanfare();
  }
  screen = 'debrief';
}

function handleFlightEvents(events) {
  for (const event of events) {
    if (event.type === 'objective-complete') {
      audio.ringBell(event.points > 300);
      burst('rgba(255,196,92,ALPHA)');
    } else if (event.type === 'thermal-enter') {
      audio.thermalChime();
      sortieState.banner = `Rising air — ${event.name}, +${event.lift.toFixed(1)} m/s. Circle in it.`;
      sortieState.bannerUntil = sortieState.elapsed + 3.5;
    } else if (event.type === 'thermal-ridden') {
      burst('rgba(190,240,200,ALPHA)');
    } else if (event.type === 'trim-neutral') audio.trimClick();
    else if (event.type === 'crate-released') audio.crateRelease();
    else if (event.type === 'crate-landed') audio.crateThump(event.hit);
    else if (event.type === 'photo-taken') audio.shutter();
    else if (event.type === 'photo-refused') audio.refused();
    else if (event.type === 'flaps-down' || event.type === 'flaps-up') audio.flaps();
    else if (event.type === 'touchdown') {
      audio.touchdown(event.grade);
      const landed = handleTouchdown(sortieState, event);
      if (landed && landed.type === 'objective-complete') {
        audio.ringBell(event.grade === 'GREASED');
        burst('rgba(190,230,170,ALPHA)');
      }
    } else if (event.type === 'takeoff') {
      sortieState.banner = 'Airborne. The lanterns are lit for you.';
      sortieState.bannerUntil = sortieState.elapsed + 3.5;
    } else if (event.type === 'crashed' || event.type === 'ditched' || event.type === 'hull-gone') {
      audio.crash();
      failSortie(sortieState, event.type === 'ditched'
        ? 'Ditched in the swell. The mail is damp, the Moth is sorry.'
        : 'Down hard. The Moth will fly again after the riveters finish.');
    } else if (event.type === 'balloon-clipped') {
      audio.crash();
      sortieState.banner = 'You clipped a balloon — hull damage!';
      sortieState.bannerUntil = sortieState.elapsed + 3.5;
    } else if (event.type === 'fuel-empty') {
      sortieState.banner = 'Tank empty — glide her toward a strip, or find a thermal.';
      sortieState.bannerUntil = sortieState.elapsed + 5;
    }
  }
}

function updateFlying(dt, presses) {
  const controls = input.flightControls();
  if (presses.has('KeyF')) controls.flapsToggle = true;
  const actions = { actionPressed: presses.has('Space') };
  const steps = 2;
  const subDt = dt / steps;
  for (let i = 0; i < steps; i++) {
    const prev = { x: plane.x, y: plane.y, z: plane.z };
    const stepControls = i === 0 ? controls : { ...controls, flapsToggle: false };
    const physicsEvents = stepPlane(plane, stepControls, subDt, env());
    handleFlightEvents(physicsEvents);
    const missionEvents = updateSortie(
      sortieState, plane, prev, subDt, env(),
      i === 0 ? actions : { actionPressed: false },
    );
    handleFlightEvents(missionEvents);
    if (sortieState.finished || sortieState.failed) break;
  }
  if (plane.stallWarning && !plane.onGround) {
    stallHornTimer -= dt;
    if (stallHornTimer <= 0) {
      audio.stallHorn();
      stallHornTimer = 0.55;
    }
  }
  if (sortieState.finished || sortieState.failed) {
    endTimer += dt;
    if (endTimer > 2.6) finishToDebrief();
  }
}

function updateHangar(presses) {
  // The Moth circles Emberwick behind the hangar board.
  const t = performance.now() / 1000;
  plane.x = Math.sin(t * 0.07) * 850;
  plane.z = Math.cos(t * 0.07) * 850;
  plane.y = 345 + Math.sin(t * 0.4) * 18;
  plane.heading = Math.atan2(Math.cos(t * 0.07), -Math.sin(t * 0.07));
  plane.bank = 0.32;
  plane.speed = 47;
  plane.throttle = 0.62;
  plane.propPhase += 0.5;
  if (presses.has('ArrowUp') || presses.has('KeyW')) {
    selectedSortie = Math.max(1, selectedSortie - 1);
  }
  if (presses.has('ArrowDown') || presses.has('KeyS')) {
    selectedSortie = Math.min(campaign.unlocked, selectedSortie + 1);
  }
  for (let i = 1; i <= 5; i++) {
    if (presses.has(`Digit${i}`)) {
      const outcome = buyUpgrade(campaign, ['engine', 'wings', 'tank', 'hull', 'rudder'][i - 1]);
      if (outcome.ok) {
        notice = `${outcome.name} fitted at level ${outcome.level} for ${outcome.cost} cr.`;
        audio.upgradeClink();
        saveCampaign(storage, campaign);
      } else {
        notice = `Cannot fit that yet: ${outcome.reason}.`;
        audio.refused();
      }
    }
  }
  if (presses.has('Enter') || presses.has('PointerTap')) {
    notice = '';
    beginSortie(selectedSortie);
  }
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

// Screenshot poses: staged states of the real game, frozen mid-sortie.
function stageShot(name) {
  shotTime = 9.49;
  if (name === 'hangar') {
    campaign = {
      credits: 1480, totalScore: 4820, unlocked: 9,
      stars: { 1: 3, 2: 2, 3: 3, 4: 2 },
      levels: { engine: 2, wings: 1, tank: 2, hull: 1, rudder: 1 },
    };
    selectedSortie = 5;
    sortieState = startSortie(1);
    plane = newPlane(campaign.levels, 345);
    placeAirborne(plane, 760, 345, 1020, 0.7, 49);
    plane.bank = 0.18;
    screen = 'hangar-shot';
    return;
  }
  if (name === 'night') {
    sortieState = startSortie(5);
    sortieState.objectiveIndex = 1;
    sortieState.score = 200;
    sortieState.elapsed = 96;
    sortieState.banner = 'The lighthouse beam marks the turn.';
    sortieState.bannerUntil = 9999;
    plane = newPlane(campaign.levels);
    placeAirborne(plane, 1500, 330, -520, 2.7, 47);
    plane.bank = -0.3;
    plane.vario = 1.2;
    plane.fuel = 74;
    screen = 'flying-shot';
    return;
  }
  if (name === 'landing') {
    sortieState = startSortie(6);
    sortieState.objectiveIndex = 2;
    sortieState.score = 400;
    sortieState.elapsed = 148;
    sortieState.banner = 'Final approach — Emberwick 36, flaps down, mind the crosswind.';
    sortieState.bannerUntil = 9999;
    plane = newPlane(campaign.levels);
    placeAirborne(plane, -178, 128, -905, 0.02, 29);
    plane.flaps = true;
    plane.throttle = 0.34;
    plane.fuel = 31;
    plane.pitch = 0.12;
    plane.vario = -1.8;
    screen = 'flying-shot';
    return;
  }
  // cover: banked toward Ring 3 with Sora smoking beyond the terraces
  sortieState = startSortie(1);
  sortieState.objectiveIndex = 2;
  sortieState.score = 400;
  sortieState.elapsed = 52;
  sortieState.banner = 'Ring 3 ahead — Mount Sora smoking beyond the terraces.';
  sortieState.bannerUntil = 9999;
  plane = newPlane(campaign.levels);
  placeAirborne(plane, 760, 358, 1080, 0.76, 49);
  plane.bank = 0.34;
  plane.vario = 2.4;
  plane.fuel = 88;
  plane.throttle = 0.68;
  screen = 'flying-shot';
}
const shotName = params.get('shot');
if (shotName) stageShot(shotName);

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  const presses = input.consumePresses();
  const frozen = screen.endsWith('-shot');

  if (!frozen) {
    if (presses.has('KeyM')) {
      notice = audio.toggleMute() ? 'Sound off.' : 'Sound on.';
    }
    if (screen === 'hangar') updateHangar(presses);
    else if (screen === 'flying') {
      if (presses.has('KeyP') || presses.has('Escape')) screen = 'paused';
      else if (presses.has('KeyC')) cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
      else if (presses.has('KeyR')) beginSortie(sortieState.sortie.id);
      else updateFlying(dt, presses);
    } else if (screen === 'paused') {
      if (presses.has('KeyP') || presses.has('Escape') || presses.has('Enter')) screen = 'flying';
    } else if (screen === 'debrief') {
      if (presses.has('KeyR')) beginSortie(sortieState.sortie.id);
      else if (presses.has('Enter') || presses.has('PointerTap')) {
        selectedSortie = Math.min(campaign.unlocked, sortieState.sortie.id + (result && result.finished ? 1 : 0));
        screen = 'hangar';
      }
    }
    particles = particles.filter((particle) => {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 130 * dt;
      return particle.life > 0;
    });
  }

  const time = shotTime !== null ? shotTime : now / 1000;
  const specs = planeSpecs(campaign.levels);
  drawScene(ctx, {
    world,
    plane,
    objective: screen === 'hangar' || screen === 'hangar-shot' ? null : currentObjective(sortieState),
    crates: sortieState.crates,
    particles,
    time,
    wind: windAt(plane, env()),
    cameraMode,
    timeOfDay: sortieState.sortie.timeOfDay,
    width: canvas.width,
    height: canvas.height,
  });

  if (screen === 'hangar' || screen === 'hangar-shot') {
    drawHangar(ctx, { campaign, selected: selectedSortie, notice, width: canvas.width, height: canvas.height });
  } else {
    drawFlightHud(ctx, {
      state: sortieState, plane, world, specs, env: env(),
      width: canvas.width, height: canvas.height,
    });
    if (screen === 'paused') drawPaused(ctx, canvas.width, canvas.height);
    if (screen === 'debrief' && result) {
      drawDebrief(ctx, { state: sortieState, result, width: canvas.width, height: canvas.height });
    }
  }
  audio.updateFlight(plane, screen === 'flying', dt);
  window.__lantern = { screen, plane, sortieState, campaign };
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
