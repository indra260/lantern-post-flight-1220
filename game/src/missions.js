// Sortie bookkeeping: objectives in order, scoring, stars, credits and
// the hangar. Pure state transitions — the renderer only reads this.
import { SORTIES, UPGRADES, RUNWAYS } from './config.js';
import { distance3d } from './physics.js';
import { isOnRunway } from './world.js';

export function newCampaign() {
  return {
    sortieIndex: 0,
    credits: 90,
    totalScore: 0,
    stars: SORTIES.map(() => 0),
    levels: { engine: 0, wings: 0, tank: 0, hull: 0, rudder: 0 },
    finished: false,
  };
}

export function newSortieState(campaign) {
  const sortie = SORTIES[campaign.sortieIndex];
  return {
    sortie,
    objectiveIndex: 0,
    cratesLeft: sortie.objectives.filter((o) => o.kind === 'drop').length + 1,
    crates: [],
    elapsed: 0,
    score: 0,
    message: sortie.brief,
    messageUntil: 7,
    done: false,
    failed: false,
    failReason: '',
    landedRunway: null,
  };
}

export function currentObjective(state) {
  return state.sortie.objectives[state.objectiveIndex] || null;
}

function completeObjective(state, events, note) {
  const objective = currentObjective(state);
  state.score += objective.kind === 'land' ? 300 : 200;
  events.push({ type: 'objective', label: objective.label, note });
  state.objectiveIndex += 1;
  state.message = note;
  state.messageUntil = state.elapsed + 4.5;
  if (state.objectiveIndex >= state.sortie.objectives.length) {
    state.done = true;
    events.push({ type: 'sortie-done' });
  }
  return events;
}

// Called every tick with the plane and any fresh pilot actions.
// actions: { drop: bool, photo: bool } — Space means both, by objective.
export function stepMissions(state, plane, actions, dt, physicsEvents) {
  const events = [];
  if (state.done || state.failed) return events;
  state.elapsed += dt;
  const objective = currentObjective(state);
  if (!objective) return events;

  if (physicsEvents.includes('crashed')) {
    state.failed = true;
    state.failReason = 'The Moth came down hard. The lanterns will be relit tomorrow.';
    events.push({ type: 'failed', reason: state.failReason });
    return events;
  }
  if (plane.fuel <= 0 && plane.onGround && plane.speed < 3 && objective.kind !== 'land') {
    state.failed = true;
    state.failReason = 'Out of fuel and down far from a strip. A fishing boat tows you home.';
    events.push({ type: 'failed', reason: state.failReason });
    return events;
  }

  if (objective.kind === 'ring') {
    if (distance3d(plane, objective) < objective.radius) {
      return completeObjective(state, events, `Through! ${objective.label} lit.`);
    }
  } else if (objective.kind === 'photo') {
    const near = Math.hypot(plane.x - objective.x, plane.z - objective.z) < objective.radius;
    if (actions.photo && near && plane.y < objective.maxAlt && plane.speed < 58) {
      return completeObjective(state, events, `Plate exposed: ${objective.label}.`);
    }
    if (actions.photo && near && plane.y >= objective.maxAlt) {
      state.message = 'Too high — the crater is a coin from here. Descend and retry.';
      state.messageUntil = state.elapsed + 3.5;
    }
  } else if (objective.kind === 'drop') {
    for (const crate of state.crates) {
      if (crate.landed && !crate.counted) {
        crate.counted = true;
        const off = Math.hypot(crate.x - objective.x, crate.z - objective.z);
        if (!crate.splash && off < objective.radius) {
          const bonus = Math.round(120 * (1 - off / objective.radius));
          state.score += bonus;
          return completeObjective(state, events,
            `Crate down ${Math.round(off)} m from the lamps. +${bonus} accuracy.`);
        }
        state.message = crate.splash
          ? 'Splash. The village fishes that one out — drop earlier, into the wind.'
          : `Crate landed ${Math.round(off)} m wide. Circle back and lead it less.`;
        state.messageUntil = state.elapsed + 4.5;
        if (state.cratesLeft <= 0) {
          state.failed = true;
          state.failReason = 'No crates left in the pod. The mail waits for tomorrow.';
          events.push({ type: 'failed', reason: state.failReason });
        }
      }
    }
  } else if (objective.kind === 'land') {
    const runway = isOnRunway(plane.x, plane.z, 4);
    if (plane.onGround && plane.speed < 3 && runway && runway.id === objective.runway) {
      state.landedRunway = runway;
      const centre = Math.hypot(plane.x - runway.x, plane.z - runway.z);
      const bonus = Math.max(0, Math.round(160 - centre * 0.35));
      state.score += bonus;
      return completeObjective(state, events,
        `Down and stopped on ${runway.name}, ${Math.round(centre)} m from the windsock. +${bonus}.`);
    }
    if (plane.onGround && plane.speed < 3 && runway && runway.id !== objective.runway) {
      state.message = `That is ${runway.name}. The medicine is wanted at ${objective.label.replace('Land · ', '')}.`;
      state.messageUntil = state.elapsed + 4;
    }
  }
  return events;
}

export function sortieResult(campaign, state, plane) {
  const sortie = state.sortie;
  const timeBonus = Math.max(0, Math.round((sortie.parSeconds - state.elapsed) * 2));
  const fuelBonus = Math.round(plane.fuel * 1.2);
  const hullBonus = Math.round(Math.max(0, plane.hull) * 0.8);
  const score = state.score + timeBonus + fuelBonus + hullBonus;
  const maxish = sortie.objectives.length * 320 + 420;
  const stars = score > maxish * 0.72 ? 3 : score > maxish * 0.48 ? 2 : 1;
  const credits = sortie.reward + stars * 40 + Math.round(timeBonus / 4);
  return { score, timeBonus, fuelBonus, hullBonus, stars, credits };
}

export function applyResult(campaign, result) {
  const i = campaign.sortieIndex;
  campaign.stars[i] = Math.max(campaign.stars[i], result.stars);
  campaign.credits += result.credits;
  campaign.totalScore += result.score;
  campaign.sortieIndex += 1;
  if (campaign.sortieIndex >= SORTIES.length) {
    campaign.finished = true;
    campaign.sortieIndex = SORTIES.length - 1;
  }
  return campaign;
}

export function buyUpgrade(campaign, id) {
  const upgrade = UPGRADES.find((u) => u.id === id);
  const level = campaign.levels[id] || 0;
  if (!upgrade || level >= upgrade.max) return { ok: false, reason: 'maxed' };
  const cost = upgrade.cost[level];
  if (campaign.credits < cost) return { ok: false, reason: 'credits', cost };
  campaign.credits -= cost;
  campaign.levels[id] = level + 1;
  return { ok: true, cost, level: level + 1 };
}

export function objectiveHint(state, plane) {
  const objective = currentObjective(state);
  if (!objective) return 'Sortie complete';
  const dx = objective.x - plane.x;
  const dz = objective.z - plane.z;
  const dist = Math.round(Math.hypot(dx, dz));
  const bearing = Math.round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360);
  const verb = { ring: 'Fly through', drop: 'Drop over', photo: 'Photograph', land: 'Land at' }[objective.kind];
  return `${verb}: ${objective.label} · ${dist} m · bearing ${String(bearing).padStart(3, '0')}°`;
}

export function runwayById(id) {
  return RUNWAYS.find((r) => r.id === id) || null;
}
