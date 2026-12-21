// Synthesised sound, no audio files: a puttering engine that follows
// the throttle, wind that follows the airspeed, lantern bells for
// rings, a variometer that beeps faster in lift, a crate thump, a
// camera shutter and a stall horn.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let varioTimer = 0;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtor) return false;
    ctx = new AudioCtor();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLength = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < noiseLength; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // brownish wind
      data[i] = last * 3.2;
    }
    windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();
    return true;
  }

  function tone(freq, duration, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!ensureContext() || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noiseBurst(duration, volume, filterFreq) {
    if (!ensureContext() || muted) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    unlock() { ensureContext(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    // Continuous engine + wind + variometer, called every frame.
    updateFlight(plane, flying, dt = 0.016) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const engineLevel = flying ? 0.015 + plane.throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(engineLevel, now, 0.12);
      engineOsc.frequency.setTargetAtTime(48 + plane.throttle * 74 + Math.sin(now * 31) * 2.5, now, 0.06);
      const windLevel = flying ? Math.min(0.14, plane.speed * 0.0016) : 0;
      windGain.gain.setTargetAtTime(windLevel, now, 0.2);
      windFilter.frequency.setTargetAtTime(320 + plane.speed * 9, now, 0.2);
      // Variometer: in real lift, beeps climb in pitch and rate —
      // the glider pilot's ears, borrowed for the mail run.
      if (flying && !plane.onGround && (plane.thermalLift || 0) > 1.8) {
        varioTimer -= dt;
        if (varioTimer <= 0) {
          const lift = plane.thermalLift;
          tone(720 + lift * 90, 0.09, 'sine', 0.045);
          varioTimer = Math.max(0.16, 0.62 - lift * 0.055);
        }
      }
    },
    ringBell(centred = false) {
      tone(centred ? 1568 : 1318, 0.55, 'sine', 0.18);
      tone(centred ? 2093 : 1760, 0.7, 'sine', 0.1, null, 0.07);
      if (centred) tone(2637, 0.8, 'sine', 0.07, null, 0.14);
    },
    thermalChime() {
      tone(1046, 0.4, 'sine', 0.1);
      tone(1318, 0.5, 'sine', 0.09, null, 0.1);
      tone(1568, 0.65, 'sine', 0.08, null, 0.2);
    },
    crateRelease() { tone(660, 0.35, 'triangle', 0.08, 220); },
    crateThump(hit) {
      noiseBurst(0.22, hit ? 0.32 : 0.2, 300);
      if (hit) { tone(880, 0.4, 'sine', 0.12); tone(1174, 0.5, 'sine', 0.09, null, 0.08); }
    },
    shutter() {
      noiseBurst(0.05, 0.25, 4200);
      setTimeout(() => noiseBurst(0.07, 0.2, 3200), 90);
      tone(1046, 0.35, 'sine', 0.08, null, 0.16);
    },
    refused() { tone(220, 0.22, 'square', 0.05, 185); },
    flaps() { noiseBurst(0.3, 0.1, 900); },
    trimClick() { tone(880, 0.06, 'triangle', 0.05); },
    touchdown(grade) {
      noiseBurst(grade === 'GREASED' ? 0.25 : 0.45, grade === 'GREASED' ? 0.14 : 0.3, 500);
      if (grade === 'GREASED') { tone(784, 0.5, 'sine', 0.1); tone(1046, 0.6, 'sine', 0.09, null, 0.1); }
    },
    crash() {
      noiseBurst(0.9, 0.45, 260);
      tone(110, 0.9, 'sawtooth', 0.16, 42);
    },
    stallHorn() { tone(494, 0.16, 'square', 0.045); },
    upgradeClink() {
      tone(1568, 0.3, 'triangle', 0.12);
      tone(2093, 0.42, 'triangle', 0.1, null, 0.06);
    },
    sortieFanfare() {
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.55, 'triangle', 0.13, null, i * 0.13));
    },
  };
}
