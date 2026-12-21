// The LP-3 "Moth" flight model: throttle that stays where you leave
// it, bank-to-turn, a stall that drops the nose, flaps that genuinely
// lower the stall speed, pitch trim, thermal lift, gusts, squall
// shove, fuel, hull and landings judged on sink, speed and centre.

import { BALLOONS, STORM_CELLS, runwayById } from './config.js';
import { isOnRunway, terrainHeight, thermalLiftAt } from './world.js';

export const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
export const lerp = (a, b, t) => a + (b - a) * t;

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export const headingDegrees = (heading) => ((Math.round((heading * 180) / Math.PI) % 360) + 360) % 360;
export const bearingTo = (fromX, fromZ, toX, toZ) => Math.atan2(toX - fromX, toZ - fromZ);
export const distance2d = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);

// Hangar upgrade levels bend the model; level 0 is the stock Moth.
export function planeSpecs(levels = {}) {
  const engine = levels.engine || 0;
  const wings = levels.wings || 0;
  const tank = levels.tank || 0;
  const hull = levels.hull || 0;
  const rudder = levels.rudder || 0;
  return {
    maxSpeed: 74 * (1 + engine * 0.12),
    thrust: 15 * (1 + engine * 0.12),
    stallSpeed: 25 * (1 - wings * 0.07),
    turnRate: 0.62 * (1 + wings * 0.08),
    fuelCapacity: 100 * (1 + tank * 0.3),
    hullCapacity: 100 + hull * 35,
    gustFactor: 1 - rudder * 0.24,
    hardLandingSoftness: 1 + hull * 0.3,
  };
}

export function newPlane(levels = {}, startAltitude = 320) {
  const specs = planeSpecs(levels);
  return {
    x: 0, y: startAltitude, z: -900,
    heading: 0, speed: 46, vy: 0,
    bank: 0, pitch: 0, trim: 0, throttle: 0.62,
    fuel: specs.fuelCapacity, hull: specs.hullCapacity,
    flaps: false, onGround: false, crashed: false, ditched: false,
    stallWarning: false, groundSpeed: 0, lastTouchdown: null,
    propPhase: 0, damageFlash: 0,
    thermalLift: 0, inThermal: null, vario: 0,
  };
}

export function placeOnRunway(plane, runwayId) {
  const runway = runwayById(runwayId);
  const back = runway.length / 2 - 60;
  plane.x = runway.x - Math.sin(runway.heading) * back;
  plane.z = runway.z - Math.cos(runway.heading) * back;
  plane.y = runway.elevation + 2;
  plane.heading = runway.heading;
  plane.speed = 0;
  plane.vy = 0;
  plane.trim = 0;
  plane.throttle = 0;
  plane.onGround = true;
  plane.crashed = false;
  plane.ditched = false;
  return plane;
}

export function placeAirborne(plane, x, y, z, heading, speed = 48) {
  plane.x = x; plane.y = y; plane.z = z;
  plane.heading = heading;
  plane.speed = speed;
  plane.vy = 0;
  plane.trim = 0;
  plane.throttle = 0.64;
  plane.onGround = false;
  plane.crashed = false;
  plane.ditched = false;
  return plane;
}

// Wind the plane actually feels: steady wind, gusts, squall swirl.
// windFrom is the compass direction the wind blows FROM.
export function windAt(plane, env) {
  const gust = Math.sin(env.time * 0.9 + plane.x * 0.001) * 0.35
    + Math.sin(env.time * 2.3 + plane.z * 0.0016) * 0.2;
  let wx = -Math.sin(env.windFrom) * env.wind * (1 + gust * 0.4);
  let wz = -Math.cos(env.windFrom) * env.wind * (1 + gust * 0.4);
  let shove = 0;
  for (const cell of STORM_CELLS) {
    const dist = distance2d(plane.x, plane.z, cell.x, cell.z);
    if (dist < cell.radius) {
      const strength = cell.strength * (1 - dist / cell.radius);
      const swirl = env.time * 0.7 + dist * 0.01;
      wx += Math.cos(swirl) * strength;
      wz += Math.sin(swirl) * strength;
      shove = Math.max(shove, strength);
    }
  }
  return { wx, wz, gust, shove };
}

export function crosswindFor(runway, env) {
  const wx = -Math.sin(env.windFrom) * env.wind;
  const wz = -Math.cos(env.windFrom) * env.wind;
  const rightX = Math.cos(runway.heading);
  const rightZ = -Math.sin(runway.heading);
  return wx * rightX + wz * rightZ;
}

// Grade a touchdown the way the debrief reads it back to the pilot.
export function gradeTouchdown(sinkRate, speed, centreOffset) {
  if (sinkRate < 1.6 && speed < 34 && centreOffset < 60) return 'GREASED';
  if (sinkRate < 3.2 && speed < 42) return 'FIRM';
  if (sinkRate < 5.5) return 'HARD';
  return 'CRASHED';
}

function touchDown(plane, groundY, env, specs, events) {
  const strip = isOnRunway(plane.x, plane.z, 6);
  const sinkRate = Math.max(0, -plane.vy);
  if (groundY <= 1.5 && !strip) {
    plane.ditched = true;
    plane.crashed = true;
    plane.y = 2;
    events.push({ type: 'ditched', sinkRate });
    return;
  }
  if (!strip) {
    // Off-strip ground: survivable only slow, flat and gentle.
    if (sinkRate < 2.2 && plane.speed < 33 && Math.abs(plane.bank) < 0.35) {
      plane.onGround = true;
      plane.y = groundY + 2;
      plane.vy = 0;
      plane.hull -= 12;
      events.push({ type: 'rough-field', sinkRate });
    } else {
      plane.crashed = true;
      plane.y = groundY + 2;
      plane.hull = Math.max(0, plane.hull - 70);
      events.push({ type: 'crashed', sinkRate, where: 'terrain' });
    }
    return;
  }
  const centreOffset = distance2d(plane.x, plane.z, strip.x, strip.z);
  const grade = gradeTouchdown(sinkRate, plane.speed, centreOffset);
  plane.lastTouchdown = { runwayId: strip.id, grade, sinkRate, speed: plane.speed, centreOffset };
  if (grade === 'CRASHED') {
    plane.crashed = true;
    plane.hull = Math.max(0, plane.hull - 80);
    events.push({ type: 'crashed', sinkRate, where: strip.name });
  } else {
    plane.onGround = true;
    plane.vy = 0;
    const damage = grade === 'HARD' ? 26 / specs.hardLandingSoftness
      : grade === 'FIRM' ? 6 / specs.hardLandingSoftness : 0;
    plane.hull -= damage;
    events.push({ type: 'touchdown', grade, runwayId: strip.id, sinkRate, speed: plane.speed, centreOffset });
  }
  plane.y = strip.elevation + 2;
}

// One simulation step. input: { roll, pitch, throttleDelta,
// flapsToggle, trimDelta }. env: { wind, windFrom, time, levels }.
export function stepPlane(plane, input, dt, env) {
  const events = [];
  if (plane.crashed) return events;
  const specs = planeSpecs(env.levels);
  plane.propPhase += dt * (4 + plane.throttle * 46);
  plane.damageFlash = Math.max(0, plane.damageFlash - dt * 2);

  if (input.flapsToggle && !plane.onGround) {
    plane.flaps = !plane.flaps;
    events.push({ type: plane.flaps ? 'flaps-down' : 'flaps-up' });
  }
  plane.throttle = clamp(plane.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  // Pitch trim (T/G): a hands-off climb or descent the pilot dials in.
  if (input.trimDelta) {
    const before = plane.trim;
    plane.trim = clamp(plane.trim + input.trimDelta * dt * 0.55, -0.55, 0.55);
    if (Math.abs(plane.trim - before) > 0.001 && Math.abs(plane.trim) < 0.02) {
      events.push({ type: 'trim-neutral' });
    }
  }

  // Bank and pitch ease toward the pilot's hands; nothing snaps.
  const targetBank = clamp(input.roll || 0, -1, 1) * 0.95;
  plane.bank = lerp(plane.bank, targetBank, 1 - Math.exp(-dt * 3.4));
  const targetPitch = clamp((input.pitch || 0) + plane.trim, -1, 1);
  plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-dt * 2.8));

  const stall = specs.stallSpeed * (plane.flaps ? 0.82 : 1);
  plane.stallWarning = !plane.onGround && plane.speed < stall * 1.18;

  if (plane.onGround) {
    const groundY = terrainHeight(plane.x, plane.z);
    const accel = plane.throttle * specs.thrust - plane.speed * 0.16 - (plane.flaps ? 1.2 : 0);
    plane.speed = clamp(plane.speed + accel * dt, 0, specs.maxSpeed);
    plane.heading += plane.bank * dt * 0.35 * clamp(plane.speed / 22, 0, 1);
    plane.x += Math.sin(plane.heading) * plane.speed * dt;
    plane.z += Math.cos(plane.heading) * plane.speed * dt;
    plane.y = terrainHeight(plane.x, plane.z) + 2;
    plane.vy = 0;
    plane.thermalLift = 0;
    plane.inThermal = null;
    if (plane.speed > stall * 1.12 && plane.pitch > 0.25) {
      plane.onGround = false;
      plane.vy = 3.2;
      events.push({ type: 'takeoff', speed: plane.speed });
    } else if (plane.speed > 26 && groundY <= 1.5) {
      plane.ditched = true;
      plane.crashed = true;
      events.push({ type: 'ditched', sinkRate: 0 });
    }
  } else {
    // Airspeed chases throttle, trades with climb and dive, drags with
    // flaps. Throttle-shut she still glides at a honest best-glide
    // speed — that is what makes a thermal ride possible at all.
    const targetSpeed = 24 + plane.throttle * (specs.maxSpeed - 24);
    plane.speed += (targetSpeed - plane.speed) * dt * 0.55;
    plane.speed -= plane.pitch * dt * 9;
    if (plane.flaps) plane.speed -= dt * 2.4;
    plane.speed = clamp(plane.speed, 6, specs.maxSpeed * 1.12);

    const stalled = plane.speed < stall;
    const liftFactor = clamp(plane.speed / (stall * 1.35), 0, 1);
    let climb = plane.pitch * plane.speed * 0.34 * liftFactor;
    if (stalled) climb -= (stall - plane.speed) * 0.45 + 1.2; // nose drops
    climb -= Math.abs(plane.bank) * 2.6; // banked turns cost height

    // Thermal lift: rising air carries the whole aeroplane up, so a
    // throttle-shut circle in the core still gains height.
    const thermal = thermalLiftAt(plane.x, plane.y, plane.z);
    const wasInThermal = plane.inThermal;
    plane.thermalLift = thermal ? thermal.lift : 0;
    plane.inThermal = thermal ? thermal.column.id : null;
    if (plane.inThermal && plane.inThermal !== wasInThermal && plane.thermalLift > 2) {
      events.push({ type: 'thermal-enter', name: thermal.column.name, lift: plane.thermalLift });
    }
    climb += plane.thermalLift;

    plane.vy = lerp(plane.vy, climb, 1 - Math.exp(-dt * 2.2));
    plane.vario = lerp(plane.vario, plane.vy, 1 - Math.exp(-dt * 1.6));

    const turn = plane.bank * specs.turnRate * clamp(34 / Math.max(plane.speed, 18), 0.55, 1.5);
    plane.heading = wrapAngle(plane.heading + turn * dt);

    const wind = windAt(plane, env);
    const drift = specs.gustFactor;
    plane.x += (Math.sin(plane.heading) * plane.speed + wind.wx * drift) * dt;
    plane.z += (Math.cos(plane.heading) * plane.speed + wind.wz * drift) * dt;
    plane.y += plane.vy * dt;
    plane.y = Math.min(plane.y, 1500);

    // Balloon traffic is solid.
    for (const balloon of BALLOONS) {
      const dist = Math.hypot(plane.x - balloon.x, plane.y - balloon.y, plane.z - balloon.z);
      if (dist < 26 && plane.damageFlash <= 0) {
        plane.hull -= 18;
        plane.damageFlash = 1;
        plane.speed *= 0.82;
        events.push({ type: 'balloon-clipped', hull: plane.hull });
      }
    }

    const groundY = terrainHeight(plane.x, plane.z);
    if (plane.y <= groundY + 2) touchDown(plane, groundY, env, specs, events);
  }

  // Fuel burn follows throttle; an empty tank is a glider problem —
  // unless a thermal is doing the work for free.
  if (plane.throttle > 0.02 && plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.95) * (100 / specs.fuelCapacity));
    if (plane.fuel === 0) events.push({ type: 'fuel-empty' });
  }
  if (plane.hull <= 0 && !plane.crashed) {
    plane.crashed = true;
    events.push({ type: 'hull-gone' });
  }
  plane.groundSpeed = plane.speed;
  return events;
}

// A mail crate: falls, drifts with the wind, thumps into the lamps.
export function stepCrate(crate, dt, env) {
  crate.vy -= 22 * dt;
  crate.vy = Math.max(crate.vy, -26);
  const wind = windAt(crate, env);
  crate.x += (crate.vx + wind.wx * 0.85) * dt;
  crate.z += (crate.vz + wind.wz * 0.85) * dt;
  crate.y += crate.vy * dt;
  crate.spin += dt * 2.4;
  const groundY = Math.max(terrainHeight(crate.x, crate.z), 0);
  if (crate.y <= groundY + 1) {
    crate.y = groundY + 1;
    crate.landed = true;
  }
  return crate;
}

export function releaseCrate(plane) {
  return {
    x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.55,
    vz: Math.cos(plane.heading) * plane.speed * 0.55,
    vy: plane.vy * 0.4 - 1,
    spin: 0, landed: false,
  };
}
