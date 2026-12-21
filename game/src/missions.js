// Sortie flow: sequential objectives, scoring, stars, credits and the
// hangar. Pure state transitions — main.js feeds it plane events and
// render.js/hud.js only read it, so the smoke test can fly whole
// sorties headlessly through this module alone.

import { SORTIES, UPGRADES, campaignTotals, runwayById, upgradeCost } from './config.js';
import { bearingTo, distance2d, headingDegrees, releaseCrate, stepCrate } from './physics.js';
import { terrainHeight } from './world.js';

export { campaignTotals };

export function newCampaign() {
  return {
    credits: 640,
    totalScore: 0,
    stars: {}, // sortieId -> 0..3
    levels: { engine: 0, wings: 0, tank: 0, hull: 0, rudder: 0 },
    unlocked: 1,
  };
}

export function loadCampaign(storage) {
  try {
    const raw = storage && storage.getItem('lantern-post-campaign');
    if (!raw) return newCampaign();
    const parsed = JSON.parse(raw);
    const fresh = newCampaign();
    return { ...fresh, ...parsed, levels: { ...fresh.levels, ...(parsed.levels || {}) } };
  } catch {
    return newCampaign();
  }
}

export function saveCampaign(storage, campaign) {
  try {
    if (storage) storage.setItem('lantern-post-campaign', JSON.stringify(campaign));
  } catch { /* private mode: the campaign simply does not persist */ }
}

export function buyUpgrade(campaign, upgradeId) {
  const upgrade = UPGRADES.find((u) => u.id === upgradeId);
  if (!upgrade) return { ok: false, reason: 'unknown upgrade' };
  const level = campaign.levels[upgradeId] || 0;
  if (level >= 3) return { ok: false, reason: 'already at level 3' };
  const cost = upgradeCost(upgrade, level);
  if (campaign.credits < cost) return { ok: false, reason: 'not enough credits', cost };
  campaign.credits -= cost;
  campaign.levels[upgradeId] = level + 1;
  return { ok: true, cost, level: level + 1, name: upgrade.name };
}

export function startSortie(sortieId) {
  const sortie = SORTIES.find((s) => s.id === sortieId) || SORTIES[0];
  return {
    sortie,
    objectiveIndex: 0,
    score: 0,
    elapsed: 0,
    crates: [],
    cratesLeft: sortie.objectives.filter((o) => o.kind === 'drop').length + 1,
    photosTaken: 0,
    thermalSeconds: 0,
    thermalGain: 0,
    finished: false,
    failed: false,
    failReason: '',
    banner: sortie.briefing,
    bannerUntil: 7,
    lastGrade: '',
    log: [],
  };
}

export const currentObjective = (state) => state.sortie.objectives[state.objectiveIndex] || null;

export function objectiveReadout(state, plane) {
  const objective = currentObjective(state);
  if (!objective) return null;
  const dist = Math.round(distance2d(plane.x, plane.z, objective.x, objective.z));
  const bearing = headingDegrees(bearingTo(plane.x, plane.z, objective.x, objective.z));
  const verb = {
    ring: 'Fly through', drop: 'Drop the crate on', photo: 'Photograph',
    land: 'Land at', thermal: 'Ride the rising air of',
  }[objective.kind];
  return {
    objective, dist, bearing, verb,
    label: `${verb}: ${objective.name} · ${dist} m · bearing ${String(bearing).padStart(3, '0')}°`,
  };
}

function completeObjective(state, points, note) {
  const objective = currentObjective(state);
  state.score += points;
  state.log.push({ name: objective.name, points, note });
  state.objectiveIndex += 1;
  state.thermalSeconds = 0;
  state.banner = note;
  state.bannerUntil = state.elapsed + 4.5;
  if (state.objectiveIndex >= state.sortie.objectives.length) {
    state.finished = true;
    state.banner = 'Sortie complete — bring her home to the hangar.';
    state.bannerUntil = state.elapsed + 6;
  }
  return { type: 'objective-complete', objective, points, note, finished: state.finished };
}

// Ring check: crossing the ring's disc, not merely touching its centre.
// A segment-sphere fallback catches fast passes between frames.
export function ringCrossing(state, plane, prev) {
  const objective = currentObjective(state);
  if (!objective || objective.kind !== 'ring') return null;
  const distNow = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z);
  if (distNow < objective.radius * 0.92) {
    const centred = 1 - distNow / objective.radius;
    return { points: 200 + Math.round(centred * 120), centred };
  }
  const dx = plane.x - prev.x;
  const dy = plane.y - prev.y;
  const dz = plane.z - prev.z;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq > 0) {
    const t = Math.max(0, Math.min(1,
      ((objective.x - prev.x) * dx + (objective.y - prev.y) * dy + (objective.z - prev.z) * dz) / lengthSq));
    const closest = Math.hypot(
      prev.x + dx * t - objective.x,
      prev.y + dy * t - objective.y,
      prev.z + dz * t - objective.z,
    );
    if (closest < objective.radius * 0.92) return { points: 210, centred: 0.3 };
  }
  return null;
}

// Thermal objective: stay in the named column's rising air, circling,
// until the variometer has paid out three seconds of real lift.
export const THERMAL_SECONDS_NEEDED = 3;
export function thermalProgress(state, plane, dt) {
  const objective = currentObjective(state);
  if (!objective || objective.kind !== 'thermal') return null;
  const inside = plane.inThermal === objective.thermalId && plane.thermalLift > 1.6;
  if (inside) {
    state.thermalSeconds += dt;
    state.thermalGain += plane.thermalLift * dt;
  } else {
    state.thermalSeconds = Math.max(0, state.thermalSeconds - dt * 0.5);
  }
  if (state.thermalSeconds >= THERMAL_SECONDS_NEEDED) {
    const points = 260 + Math.round(Math.min(140, state.thermalGain * 4));
    return { points, gain: Math.round(state.thermalGain) };
  }
  return null;
}

// Photo framing: closer, lower and slower frames the crater better.
export function photoFraming(state, plane) {
  const objective = currentObjective(state);
  if (!objective || objective.kind !== 'photo') return null;
  const dist = distance2d(plane.x, plane.z, objective.x, objective.z);
  const heightAbove = plane.y - objective.y;
  if (dist > objective.radius) return { ok: false, reason: `too far — ${Math.round(dist)} m from the subject` };
  if (heightAbove < 40) return { ok: false, reason: 'too low over the crater' };
  if (heightAbove > 520) return { ok: false, reason: 'too high — descend for the survey' };
  if (plane.speed > 58) return { ok: false, reason: 'too fast — throttle back for the shutter' };
  const framing = 1 - Math.abs(heightAbove - 240) / 520;
  return { ok: true, points: 240 + Math.round(framing * 160), dist: Math.round(dist), heightAbove: Math.round(heightAbove) };
}

export function dropQuality(objective, crate) {
  const dist = distance2d(crate.x, crate.z, objective.x, objective.z);
  if (dist <= objective.radius) {
    return { hit: true, dist: Math.round(dist), points: 260 + Math.round((1 - dist / objective.radius) * 140) };
  }
  return { hit: false, dist: Math.round(dist), points: 0 };
}

// Feed one frame of flight into the sortie. Returns events for audio/HUD.
export function updateSortie(state, plane, prev, dt, env, actions) {
  const events = [];
  if (state.finished || state.failed) return events;
  state.elapsed += dt;
  const objective = currentObjective(state);
  if (!objective) return events;

  if (objective.kind === 'ring') {
    const crossing = ringCrossing(state, plane, prev);
    if (crossing) {
      events.push(completeObjective(state, crossing.points,
        crossing.centred > 0.55 ? 'Dead centre — the lanterns flare.' : 'Through the ring.'));
    }
  }

  if (objective.kind === 'thermal') {
    const ride = thermalProgress(state, plane, dt);
    if (ride) {
      events.push({ type: 'thermal-ridden', gain: ride.gain });
      events.push(completeObjective(state, ride.points,
        `Rode the thermal +${ride.gain} m, throttle shut. The mail flies free.`));
    }
  }

  if (actions.actionPressed) {
    if (objective.kind === 'drop') {
      if (state.cratesLeft > 0 && !plane.onGround) {
        state.cratesLeft -= 1;
        state.crates.push(releaseCrate(plane));
        events.push({ type: 'crate-released', left: state.cratesLeft });
        state.banner = 'Crate away — watch the drift.';
        state.bannerUntil = state.elapsed + 3;
      } else {
        state.banner = state.cratesLeft <= 0 ? 'No crates left in the hold.' : 'You are on the ground.';
        state.bannerUntil = state.elapsed + 3;
      }
    } else if (objective.kind === 'photo') {
      const shot = photoFraming(state, plane);
      if (shot && shot.ok) {
        state.photosTaken += 1;
        events.push({ type: 'photo-taken', points: shot.points });
        events.push(completeObjective(state, shot.points,
          `Survey photo framed at ${shot.dist} m, ${shot.heightAbove} m over the subject.`));
      } else if (shot) {
        state.banner = `Shutter held: ${shot.reason}.`;
        state.bannerUntil = state.elapsed + 3;
        events.push({ type: 'photo-refused', reason: shot.reason });
      }
    }
  }

  // Crates in flight resolve against the current drop objective.
  for (const crate of state.crates) {
    if (crate.landed || crate.resolved) continue;
    stepCrate(crate, dt, env);
    if (crate.landed) {
      crate.resolved = true;
      const target = currentObjective(state);
      if (target && target.kind === 'drop') {
        const quality = dropQuality(target, crate);
        if (quality.hit) {
          events.push({ type: 'crate-landed', hit: true, dist: quality.dist });
          events.push(completeObjective(state, quality.points,
            `Crate in the lamp circle, ${quality.dist} m from the mark.`));
        } else {
          events.push({ type: 'crate-landed', hit: false, dist: quality.dist });
          state.banner = `Crate down ${quality.dist} m off the lamps.${state.cratesLeft > 0 ? ' One more in the hold.' : ''}`;
          state.bannerUntil = state.elapsed + 4;
          if (state.cratesLeft <= 0) {
            state.failed = true;
            state.failReason = 'Out of crates with mail still aboard.';
          }
        }
      }
    }
  }

  return events;
}

// Landing objectives resolve from physics touchdown events.
export function handleTouchdown(state, event) {
  const objective = currentObjective(state);
  if (!objective || objective.kind !== 'land') return null;
  if (event.runwayId !== objective.runwayId) {
    state.banner = `Down at ${runwayById(event.runwayId).name} — the mail wants ${objective.name}. Take off again.`;
    state.bannerUntil = state.elapsed + 5;
    return { type: 'wrong-strip' };
  }
  const gradePoints = { GREASED: 420, FIRM: 320, HARD: 200 }[event.grade] || 200;
  const centreBonus = Math.max(0, 120 - Math.round(event.centreOffset / 2));
  state.lastGrade = event.grade;
  return completeObjective(state, gradePoints + centreBonus,
    `${event.grade} at ${objective.name} — sink ${event.sinkRate.toFixed(1)} m/s, ${Math.round(event.centreOffset)} m from the windsock.`);
}

export function failSortie(state, reason) {
  if (state.finished || state.failed) return;
  state.failed = true;
  state.failReason = reason;
  state.banner = reason;
  state.bannerUntil = state.elapsed + 8;
}

// Stars: finishing earns one; par time and a clean hull earn the rest.
export function sortieResult(state, plane) {
  const sortie = state.sortie;
  const timeBonus = Math.max(0, Math.round((sortie.parSeconds - state.elapsed) * 2));
  const hullBonus = Math.round(Math.max(0, plane.hull));
  const total = state.score + (state.finished ? timeBonus + hullBonus : 0);
  let stars = 0;
  if (state.finished) {
    stars = 1;
    if (state.elapsed <= sortie.parSeconds * 1.25) stars += 1;
    if (plane.hull >= 70 && state.elapsed <= sortie.parSeconds) stars += 1;
  }
  const credits = state.finished ? sortie.reward + stars * 60 : Math.round(state.score / 8);
  return { total, timeBonus, hullBonus, stars, credits, finished: state.finished };
}

export function applyResult(campaign, state, result) {
  campaign.totalScore += result.total;
  campaign.credits += result.credits;
  if (result.finished) {
    const previous = campaign.stars[state.sortie.id] || 0;
    campaign.stars[state.sortie.id] = Math.max(previous, result.stars);
    campaign.unlocked = Math.max(campaign.unlocked, Math.min(SORTIES.length, state.sortie.id + 1));
  }
  return campaign;
}

export const groundBelow = (plane) => Math.max(0, Math.round(plane.y - terrainHeight(plane.x, plane.z)));
