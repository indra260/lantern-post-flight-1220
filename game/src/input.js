// Keyboard and mouse-drag steering. Held keys are polled each frame;
// one-shot actions (drop/photo, flaps, camera, pause) are queued as
// presses so a tap between frames is never lost.

export function createInput(target) {
  const held = new Set();
  const pressed = new Set();
  const drag = { active: false, startX: 0, startY: 0, dx: 0, dy: 0 };

  const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyC', 'KeyP', 'KeyM', 'KeyR',
    'KeyT', 'KeyG',
    'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Enter',
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Escape',
  ]);

  function onKeyDown(event) {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onPointerDown(event) {
    drag.active = true;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.dx = 0;
    drag.dy = 0;
    pressed.add('PointerTap');
  }
  function onPointerMove(event) {
    if (!drag.active) return;
    drag.dx = (event.clientX - drag.startX) / 160;
    drag.dy = (event.clientY - drag.startY) / 160;
  }
  function onPointerUp() {
    drag.active = false;
    drag.dx = 0;
    drag.dy = 0;
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerup', onPointerUp);

  const clampUnit = (v) => Math.min(1, Math.max(-1, v));

  return {
    // Flight controls for physics.stepPlane.
    flightControls() {
      let roll = 0;
      let pitch = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) roll -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) roll += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) pitch += 1;
      if (held.has('ArrowDown') || held.has('KeyS')) pitch -= 1;
      if (drag.active) {
        roll = clampUnit(roll + drag.dx);
        pitch = clampUnit(pitch - drag.dy);
      }
      let throttleDelta = 0;
      if (held.has('ShiftLeft') || held.has('ShiftRight')) throttleDelta += 0.55;
      if (held.has('ControlLeft') || held.has('ControlRight')) throttleDelta -= 0.55;
      // Pitch trim: T trims nose-up, G nose-down, hands-off either way.
      let trimDelta = 0;
      if (held.has('KeyT')) trimDelta += 1;
      if (held.has('KeyG')) trimDelta -= 1;
      return { roll, pitch, throttleDelta, trimDelta };
    },
    wasPressed(code) { return pressed.has(code); },
    consumePresses() {
      const snapshot = new Set(pressed);
      pressed.clear();
      return snapshot;
    },
    anyPress() { return pressed.size > 0; },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('pointerup', onPointerUp);
    },
  };
}

export const CONTROL_LINES = [
  '← → or A D: bank and turn',
  '↑ ↓ or W S: climb / descend',
  'Shift / Ctrl: throttle up / down',
  'Space: drop crate · take survey photo',
  'F: flaps / air brake · T/G: pitch trim',
  'C: chase ⇄ cockpit camera',
  'Mouse drag: steer (optional)',
  '1–5 in the hangar: buy upgrades',
  'P · M · R: pause · mute · restart sortie',
];
