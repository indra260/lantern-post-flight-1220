// Keyboard and mouse. Held keys become a flight input each tick;
// taps (Space, C, P, M, R, Enter, digits) queue as one-shot actions
// the main loop drains. Mouse drag steers for pilots who prefer it.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.taps = [];
    this.mouse = { x: 0, y: 0, down: false, dragX: 0, dragY: 0, clicked: null };
    this.canvas = canvas;
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.mouse.dragX = 0;
      this.mouse.dragY = 0;
    });
  }

  onKeyDown(event) {
    const handled = [
      'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
      'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyC', 'KeyF', 'KeyP', 'KeyM',
      'KeyR', 'KeyQ', 'Enter', 'Escape', 'ShiftLeft', 'ShiftRight',
      'ControlLeft', 'ControlRight',
      'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
    ];
    if (handled.includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    const tapCodes = ['Space', 'KeyC', 'KeyF', 'KeyP', 'KeyM', 'KeyR', 'KeyQ',
      'Enter', 'Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
    if (tapCodes.includes(event.code)) this.taps.push(event.code);
  }

  canvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (event.clientY - rect.top) * (this.canvas.height / rect.height),
    };
  }

  onPointerMove(event) {
    const point = this.canvasPoint(event);
    if (this.mouse.down) {
      this.mouse.dragX = Math.max(-1, Math.min(1, (point.x - this.mouse.downX) / 190));
      this.mouse.dragY = Math.max(-1, Math.min(1, (this.mouse.downY - point.y) / 170));
    }
    this.mouse.x = point.x;
    this.mouse.y = point.y;
  }

  onPointerDown(event) {
    const point = this.canvasPoint(event);
    this.mouse.down = true;
    this.mouse.downX = point.x;
    this.mouse.downY = point.y;
    this.mouse.x = point.x;
    this.mouse.y = point.y;
    this.mouse.clicked = point;
    this.taps.push('Click');
  }

  drainTaps() {
    const taps = this.taps;
    this.taps = [];
    return taps;
  }

  flightInput() {
    const k = this.keys;
    let roll = 0;
    let pitch = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) roll -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) roll += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) pitch += 1;
    if (k.has('ArrowDown') || k.has('KeyS')) pitch -= 1;
    if (this.mouse.down && (Math.abs(this.mouse.dragX) > 0.04 || Math.abs(this.mouse.dragY) > 0.04)) {
      roll = this.mouse.dragX;
      pitch = this.mouse.dragY;
    }
    return {
      roll,
      pitch,
      throttleUp: k.has('ShiftLeft') || k.has('ShiftRight'),
      throttleDown: k.has('ControlLeft') || k.has('ControlRight'),
    };
  }
}

export function regionAt(regions, point) {
  if (!point) return null;
  for (const region of regions) {
    if (point.x >= region.x && point.x <= region.x + region.w
      && point.y >= region.y && point.y <= region.y + region.h) return region.id;
  }
  return null;
}
