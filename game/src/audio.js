// WebAudio soundscape, all synthesised: a puttering engine whose pitch
// follows the throttle, wind over the wings, lantern chimes for rings,
// a soft thump for crates and landings, and a low warning for stall.
// Nothing loads; the first key or click wakes the context.
export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, putter from an LFO.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const putter = ctx.createOscillator();
    putter.frequency.value = 11;
    const putterGain = ctx.createGain();
    putterGain.gain.value = 0.35;
    putter.connect(putterGain);
    putterGain.connect(this.engineGain.gain);
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    putter.start();
    this.engineSub = sub;
    this.engineFilter = filter;

    // Wind: looped noise through a bandpass that opens with speed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
    this.engineOsc.frequency.setTargetAtTime(52 + rpm * 96, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(26 + rpm * 48, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + rpm * 760, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, plane.speed / 520) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + plane.speed * 11, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.14, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  ringChime() {
    // A small lantern-bell arpeggio, brighter each ring of a sortie.
    [880, 1174.7, 1568].forEach((f, i) => this.tone(f, 0.55, 'sine', 0.12, i * 0.09));
    this.tone(2637, 0.3, 'triangle', 0.05, 0.27);
  }

  crateThump() {
    this.tone(96, 0.28, 'sine', 0.22, 0, 48);
    this.tone(660, 0.4, 'sine', 0.08, 0.12);
  }

  cameraClick() {
    this.tone(1900, 0.06, 'square', 0.05);
    this.tone(1200, 0.09, 'square', 0.05, 0.09);
    this.ringChime();
  }

  landingRoll() {
    this.tone(70, 0.5, 'sine', 0.2, 0, 42);
    [523.3, 659.3, 784].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.1, 0.15 + i * 0.12));
  }

  hardImpact() {
    this.tone(58, 0.65, 'sawtooth', 0.2, 0, 30);
    this.tone(140, 0.4, 'square', 0.1, 0.03, 60);
  }

  stallWarn() {
    this.tone(392, 0.16, 'square', 0.045);
  }

  buyClink() {
    this.tone(1318.5, 0.24, 'triangle', 0.1);
    this.tone(1975.5, 0.34, 'triangle', 0.08, 0.08);
  }

  denied() {
    this.tone(220, 0.18, 'square', 0.06);
    this.tone(185, 0.24, 'square', 0.06, 0.14);
  }

  sortieFanfare() {
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(f, 0.85, 'triangle', 0.12, i * 0.16));
    this.tone(1568, 1.1, 'sine', 0.08, 0.66);
  }
}
