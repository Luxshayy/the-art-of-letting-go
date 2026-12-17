// Soundscape recipes. Each builds layers on a Bed (see AudioManager).
import { mtof } from '../core/AudioManager.js';

const R = Math.random;

/** A distant bird phrase: a few short frequency sweeps. */
function bird(bed, { base = 3000, n = null, gain = 0.035 } = {}) {
  const c = bed.ctx; const t0 = bed.now() + 0.05;
  const pan = (R() - 0.5) * 1.6;
  const p = c.createStereoPanner(); p.pan.value = pan; p.connect(bed.out);
  const count = n ?? 2 + Math.floor(R() * 5);
  const kind = Math.floor(R() * 3);
  for (let i = 0; i < count; i++) {
    const t = t0 + i * (0.09 + R() * 0.1);
    const o = c.createOscillator(); o.type = 'sine';
    const f0 = base * (0.85 + R() * 0.4);
    if (kind === 0) { o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + 0.07); }
    else if (kind === 1) { o.frequency.setValueAtTime(f0 * 1.4, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + 0.09); }
    else { o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.15, t + 0.04); o.frequency.linearRampToValueAtTime(f0 * 0.95, t + 0.1); }
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * (0.6 + R() * 0.4), t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.14);
  }
  setTimeout(() => { try { p.disconnect(); } catch { /* ignore */ } }, 2500);
}

/** Crickets / cicada shimmer. */
function cricket(bed, { freq = 4300, gain = 0.012 } = {}) {
  const c = bed.ctx; const t0 = bed.now();
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.8; p.connect(bed.out);
  const chirps = 2 + Math.floor(R() * 3);
  for (let k = 0; k < chirps; k++) {
    const t = t0 + k * 0.45;
    const o = c.createOscillator(); o.frequency.value = freq * (0.95 + R() * 0.1);
    const am = c.createOscillator(); am.frequency.value = 28 + R() * 10;
    const amg = c.createGain(); amg.gain.value = 0.5;
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.linearRampToValueAtTime(0, t + 0.22);
    const vca = c.createGain(); vca.gain.value = 0.5;
    am.connect(amg); amg.connect(vca.gain);
    o.connect(vca); vca.connect(g); g.connect(p);
    o.start(t); am.start(t); o.stop(t + 0.25); am.stop(t + 0.25);
  }
  setTimeout(() => { try { p.disconnect(); } catch { /* ignore */ } }, 3000);
}

/** Long, low whale-like call far away in the water. */
function whale(bed) {
  const c = bed.ctx, t = bed.now();
  const o = c.createOscillator(); o.type = 'sine';
  const f = 110 + R() * 90;
  o.frequency.setValueAtTime(f, t);
  o.frequency.linearRampToValueAtTime(f * (1.5 + R() * 0.6), t + 2.2);
  o.frequency.linearRampToValueAtTime(f * (0.9 + R() * 0.2), t + 5.5);
  const vib = c.createOscillator(); vib.frequency.value = 4.5; const vg = c.createGain(); vg.gain.value = 4;
  vib.connect(vg); vg.connect(o.frequency);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const g = c.createGain(); g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.05, t + 1.5); g.gain.linearRampToValueAtTime(0.035, t + 4); g.gain.linearRampToValueAtTime(0, t + 6);
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.4;
  o.connect(lp); lp.connect(g); g.connect(p); p.connect(bed.out);
  o.start(t); vib.start(t); o.stop(t + 6.2); vib.stop(t + 6.2);
}

function bell(bed, freq, gain = 0.03, dur = 4) {
  const c = bed.ctx, t = bed.now();
  const g = c.createGain(); g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.2;
  g.connect(p); p.connect(bed.out);
  [1, 2.756, 5.404].forEach((m, i) => {
    const o = c.createOscillator(); o.frequency.value = freq * m;
    const og = c.createGain(); og.gain.value = 1 / (1 + i * 2.5);
    o.connect(og); og.connect(g); o.start(t); o.stop(t + dur);
  });
}

function bubble(bed, gain = 0.03) {
  const c = bed.ctx, t = bed.now();
  const o = c.createOscillator(); const f = 250 + R() * 700;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.1);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.4;
  o.connect(g); g.connect(p); p.connect(bed.out); o.start(t); o.stop(t + 0.16);
}

function rustle(bed, gain = 0.02, freq = 3000) {
  const c = bed.ctx, t = bed.now();
  const s = c.createBufferSource(); s.buffer = bed.am.noise.white;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq * (0.7 + R() * 0.6); f.Q.value = 0.9;
  const g = c.createGain(); const d = 0.8 + R() * 1.6;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + d * 0.4); g.gain.linearRampToValueAtTime(0, t + d);
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.6;
  s.connect(f); f.connect(g); g.connect(p); p.connect(bed.out); s.start(t, R() * 3); s.stop(t + d + 0.05);
}

/** Sparse melodic notes from a pentatonic set — the "music" layer, never a tune. */
function drift(bed, notes, { gain = 0.022, dur = 5, type = 'sine' } = {}) {
  const n = notes[Math.floor(R() * notes.length)];
  const c = bed.ctx, t = bed.now();
  const o = c.createOscillator(); o.type = type; o.frequency.value = mtof(n);
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = mtof(n) * 2.001;
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const g2 = c.createGain(); g2.gain.value = 0.25;
  const p = c.createStereoPanner(); p.pan.value = (R() - 0.5) * 1.2;
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(p); p.connect(bed.out);
  o.start(t); o2.start(t); o.stop(t + dur); o2.stop(t + dur);
}

export const soundscapes = {
  home(bed) {
    bed.noise({ color: 'pink', type: 'bandpass', freq: 500, Q: 0.5, gain: 0.05, lfoRate: 0.04, lfoDepth: 250, gainLfo: 0.025 });
    bed.pad({ notes: [50, 57, 62, 66, 69], wave: 'sine', gain: 0.05, cutoff: 1100, detune: 6 });
    bed.every(5, 11, () => drift(bed, [74, 76, 78, 81, 83, 86], { gain: 0.016, dur: 6 }), 3);
  },

  'butterfly-garden'(bed) {
    // soft wind through grass and leaves
    bed.noise({ color: 'pink', type: 'bandpass', freq: 700, Q: 0.4, gain: 0.07, lfoRate: 0.05, lfoDepth: 400, gainLfo: 0.04, gainLfoRate: 0.06, panLfo: 0.5 });
    bed.noise({ color: 'white', type: 'highpass', freq: 5200, Q: 0.3, gain: 0.006, gainLfo: 0.004, gainLfoRate: 0.11 });
    bed.pad({ notes: [53, 60, 65, 69, 72], wave: 'triangle', gain: 0.03, cutoff: 900, detune: 5 });
    bed.every(2.5, 7, () => bird(bed, { base: 2600 + R() * 2200 }), 1.5);
    bed.every(6, 14, () => cricket(bed, { freq: 5200, gain: 0.006 }), 4);
    bed.every(6, 12, () => rustle(bed, 0.025, 2200), 3);
    bed.every(7, 13, () => drift(bed, [72, 74, 77, 79, 81, 84], { gain: 0.014, dur: 6 }), 5);
  },

  'deep-blue'(bed) {
    bed.noise({ color: 'brown', type: 'lowpass', freq: 260, Q: 0.6, gain: 0.22, lfoRate: 0.03, lfoDepth: 90, gainLfo: 0.06, gainLfoRate: 0.05 });
    bed.noise({ color: 'pink', type: 'bandpass', freq: 420, Q: 1.2, gain: 0.04, lfoRate: 0.08, lfoDepth: 160, panLfo: 0.6 });
    bed.pad({ notes: [38, 45, 52, 57, 62], wave: 'sine', gain: 0.06, cutoff: 600, detune: 9, breath: 0.03 });
    bed.every(14, 30, () => whale(bed), 6);
    bed.every(1.2, 4.5, () => { const n = 1 + Math.floor(R() * 4); for (let i = 0; i < n; i++) setTimeout(() => bed.alive && bubble(bed, 0.018), i * 90); }, 1);
    bed.every(8, 16, () => drift(bed, [69, 71, 74, 76, 78, 81], { gain: 0.012, dur: 8 }), 6);
  },

  'sky-of-lanterns'(bed) {
    bed.noise({ color: 'pink', type: 'bandpass', freq: 380, Q: 0.5, gain: 0.07, lfoRate: 0.035, lfoDepth: 200, gainLfo: 0.04, gainLfoRate: 0.05, panLfo: 0.4 });
    bed.pad({ notes: [45, 52, 57, 61, 64, 68], wave: 'sine', gain: 0.05, cutoff: 1000, detune: 6, breath: 0.04 });
    bed.every(3, 8, () => cricket(bed, { freq: 3900, gain: 0.008 }), 1);
    bed.every(9, 18, () => rustle(bed, 0.012, 3400), 5);
    bed.every(6, 12, () => bell(bed, mtof([81, 83, 85, 88, 90][Math.floor(R() * 5)]), 0.012, 5), 4);
  },

  'river-of-memories'(bed) {
    // flowing water: layered noise with fast shimmer modulation
    const w1 = bed.noise({ color: 'pink', type: 'bandpass', freq: 900, Q: 0.5, gain: 0.08, lfoRate: 0.11, lfoDepth: 300 });
    bed.lfo(w1.gain.gain, 2.7, 0.02);
    bed.noise({ color: 'white', type: 'bandpass', freq: 2600, Q: 0.8, gain: 0.018, lfoRate: 0.3, lfoDepth: 900, panLfo: 0.5 });
    bed.noise({ color: 'brown', type: 'lowpass', freq: 300, Q: 0.5, gain: 0.07 });
    bed.pad({ notes: [55, 62, 67, 71, 74], wave: 'triangle', gain: 0.026, cutoff: 800, detune: 5 });
    bed.every(4, 10, () => bird(bed, { base: 3200 + R() * 1500, gain: 0.025 }), 3);
    bed.every(5, 11, () => rustle(bed, 0.02, 2600), 2);
    bed.every(7, 14, () => drift(bed, [74, 76, 79, 81, 83, 86], { gain: 0.013, dur: 6, type: 'triangle' }), 5);
  },

  'quiet-winter'(bed) {
    bed.noise({ color: 'pink', type: 'bandpass', freq: 520, Q: 0.6, gain: 0.08, lfoRate: 0.025, lfoDepth: 300, gainLfo: 0.05, gainLfoRate: 0.04, panLfo: 0.6 });
    bed.noise({ color: 'white', type: 'highpass', freq: 7000, Q: 0.2, gain: 0.004, gainLfo: 0.003, gainLfoRate: 0.07 });
    bed.pad({ notes: [50, 57, 62, 64, 69], wave: 'sine', gain: 0.045, cutoff: 900, detune: 5, breath: 0.035 });
    bed.every(10, 20, () => rustle(bed, 0.018, 1600), 5);
    bed.every(9, 17, () => bell(bed, mtof([86, 88, 90, 93][Math.floor(R() * 4)]), 0.008, 6), 6);
  },
};
