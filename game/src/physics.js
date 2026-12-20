// Flight model: throttle, bank, pitch, stall, gusts, fuel, hull and
// the landing/crash verdict. Pure functions of state + input + dt, so
// the node smoke test can fly the same aeroplane the browser does.
import { PLANE, WORLD } from './config.js';
import { terrainHeight, isOnRunway } from './world.js';

export function upgradeEffects(levels) {
  return {
    thrust: 1 + 0.12 * (levels.engine || 0),
    stall: PLANE.stallSpeed * (1 - 0.09 * (levels.wings || 0)),
    turn: PLANE.turnRate * (1 + 0.07 * (levels.wings || 0)),
    fuelBurn: 1 / (1 + 0.3 * (levels.tank || 0)),
    hullMax: 100 + 35 * (levels.hull || 0),
    landingGrace: 1 + 0.35 * (levels.hull || 0),
    gustCut: 1 - 0.22 * (levels.rudder || 0),
  };
}

export function newPlane(levels = {}, fuel = 100) {
  const fx = upgradeEffects(levels);
  return {
    x: 0, y: 300, z: -1150, // airborne south of home, heading north
    heading: 0, pitch: 0.02, roll: 0,
    speed: 44, throttle: PLANE.cruiseThrottle,
    fuel, hull: fx.hullMax, hullMax: fx.hullMax,
    verticalSpeed: 0, stalled: false, onGround: false,
    flaps: false, shake: 0, propAngle: 0,
  };
}

export function headingDegrees(plane) {
  const deg = ((plane.heading * 180) / Math.PI) % 360;
  return Math.round((deg + 360) % 360);
}

export function speedKnots(plane) {
  return Math.round(plane.speed * 1.944);
}

export function altitudeFeet(plane) {
  return Math.round(plane.y * 3.281);
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function stepPlane(plane, input, dt, env) {
  // env: { wind, gustPhase, levels, stormCells }
  const fx = upgradeEffects(env.levels || {});
  const events = [];

  // Throttle: Shift/Ctrl move it, it stays where the pilot leaves it.
  if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Bank -> turn. Roll answers fast, heading follows the bank, and a
  // stalled wing stops answering until the nose drops.
  const targetRoll = clamp(input.roll, -1, 1) * 0.95;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 5.2);
  const authority = plane.stalled ? 0.25 : 1;
  plane.heading += Math.sin(plane.roll) * fx.turn * authority * dt
    * clamp(plane.speed / 40, 0.55, 1.25);

  // Pitch: elevator input, trimmed toward level when hands-off.
  const targetPitch = clamp(input.pitch, -1, 1) * 0.46;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * (input.pitch ? 3.4 : 1.1));
  if (plane.stalled) plane.pitch -= dt * 0.55; // nose drops, as it should

  // Speed: thrust against drag, gravity trades height for speed.
  const maxSpeed = PLANE.maxSpeed * fx.thrust;
  const thrustAccel = plane.throttle * 11 * fx.thrust;
  const drag = 0.0019 * plane.speed * plane.speed * (plane.flaps ? 1.9 : 1);
  const gravityAccel = -Math.sin(plane.pitch) * WORLD.gravity * 0.92;
  plane.speed = clamp(plane.speed + (thrustAccel - drag + gravityAccel) * dt,
    plane.onGround ? 0 : 6, maxSpeed * 1.18);

  plane.stalled = plane.speed < fx.stall && !plane.onGround;
  if (plane.stalled) events.push('stall');

  // Fuel burn follows throttle; an empty tank is a glider with opinions.
  if (plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.05 + plane.throttle * 0.33) * fx.fuelBurn);
    if (plane.fuel === 0) events.push('fuel-empty');
  }

  // Wind: steady drift plus gusts that shove the airframe sideways.
  const gust = Math.sin(env.time * 0.9 + env.gustPhase) * env.wind * 0.55
    + Math.sin(env.time * 2.7 + env.gustPhase * 2) * env.wind * 0.3;
  let stormShove = 0;
  for (const cell of env.stormCells || []) {
    const d = Math.hypot(plane.x - cell.x, plane.z - cell.z);
    if (d < cell.radius && Math.abs(plane.y - cell.y) < 340) {
      stormShove = (1 - d / cell.radius) * 14 * fx.gustCut;
      events.push('storm');
    }
  }
  const driftX = (env.wind * 0.55 + gust * fx.gustCut) * dt;
  const driftZ = (gust * 0.4 - stormShove * 0.3) * dt;
  plane.shake = clamp(Math.abs(gust) / 26 + stormShove / 30, 0, 0.8);

  // Integrate position along the nose.
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  const horizontal = Math.cos(plane.pitch) * plane.speed;
  const prevY = plane.y;
  plane.x += sinH * horizontal * dt + driftX;
  plane.z += cosH * horizontal * dt + driftZ;
  plane.y += Math.sin(plane.pitch) * plane.speed * dt
    + (plane.stalled ? -7.5 * dt : 0)
    + stormShove * Math.sin(env.time * 3.1) * dt * 0.7;
  plane.verticalSpeed = dt > 0 ? (plane.y - prevY) / dt : 0;
  plane.propAngle += dt * (6 + plane.throttle * 46);

  // Soft chart edge: the trade wind turns you home instead of a wall.
  const distHome = Math.hypot(plane.x, plane.z);
  if (distHome > WORLD.bound) {
    const push = (distHome - WORLD.bound) / distHome;
    plane.x -= plane.x * push * dt * 2.2;
    plane.z -= plane.z * push * dt * 2.2;
    events.push('chart-edge');
  }

  // Ground contact: landing, ditching, or the other thing.
  const ground = terrainHeight(plane.x, plane.z);
  const floorY = Math.max(ground, 0) + 3.2;
  if (plane.y <= floorY) {
    const runway = isOnRunway(plane.x, plane.z, 6);
    const sink = -plane.verticalSpeed;
    const gentle = sink < 4.6 * fx.landingGrace && plane.speed < 40;
    if (runway && gentle && Math.abs(plane.roll) < 0.35) {
      plane.y = floorY;
      plane.onGround = true;
      plane.pitch *= 0.6;
      plane.speed = Math.max(0, plane.speed - dt * (plane.flaps ? 16 : 9));
      plane.throttle = Math.min(plane.throttle, 0.18);
      events.push(plane.speed < 3 ? 'landed-stopped' : 'rolling');
    } else if (ground < 1.5 && sink < 3.4 * fx.landingGrace && plane.speed < 34) {
      plane.y = floorY;
      plane.onGround = true;
      plane.speed = Math.max(0, plane.speed - dt * 22);
      plane.hull -= dt * 2.2; // salt water is patient, not kind
      events.push('ditched');
    } else {
      const impact = clamp((sink - 2) * 9 + Math.max(0, plane.speed - 38) * 1.6, 6, 130);
      plane.hull -= impact;
      plane.y = floorY + 1.5;
      plane.pitch = Math.abs(plane.pitch) * 0.4;
      plane.speed *= 0.45;
      events.push(plane.hull <= 0 ? 'crashed' : 'hard-impact');
    }
  } else if (plane.y > floorY + 6) {
    plane.onGround = false;
  }

  if (plane.hull <= 0 && !events.includes('crashed')) events.push('crashed');
  return events;
}

export function dropCrate(plane) {
  return {
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vy: plane.verticalSpeed - 1,
    vz: Math.cos(plane.heading) * plane.speed * 0.92,
    landed: false, splash: false, spin: 0,
  };
}

export function stepCrate(crate, dt, wind) {
  if (crate.landed) return crate;
  crate.vy -= WORLD.gravity * 0.62 * dt; // canvas parachute, mostly
  crate.vy = Math.max(crate.vy, -11);
  crate.vx += (wind * 0.5 - crate.vx) * dt * 0.35;
  crate.x += crate.vx * dt;
  crate.y += crate.vy * dt;
  crate.z += crate.vz * dt;
  crate.spin += dt * 1.4;
  const ground = terrainHeight(crate.x, crate.z);
  if (crate.y <= Math.max(ground, 0) + 1.5) {
    crate.y = Math.max(ground, 0) + 1.5;
    crate.landed = true;
    crate.splash = ground < 1.5;
  }
  return crate;
}

export function distance3d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
