// Procedural audio: every sound here is synthesised live with the Web Audio API,
// so there are no audio files to license, download, or go missing.
// Each world provides a "soundscape" recipe (see js/audio/soundscapes.js).

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function makeNoiseBuffer(ctx, color, seconds = 6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'white') d[i] = w * 0.5;
      else if (color === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { // brown
        last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2;
      }
    }
    // crossfade the loop seam
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) { const t = i / fade; d[len - fade + i] = d[len - fade + i] * (1 - t) + d[i] * t; }
  }
  return buf;
}

function makeImpulse(ctx, seconds = 4, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/** A running soundscape. Owns its nodes and timers and can fade itself away. */
class Bed {
  constructor(am) {
    this.am = am; this.ctx = am.ctx; this.alive = true;
    this.out = this.ctx.createGain(); this.out.gain.value = 0;
    this.out.connect(am.dry);
    this.send = this.ctx.createGain(); this.send.gain.value = 0.55;
    this.out.connect(this.send); this.send.connect(am.reverb);
    this.nodes = []; this.timers = new Set();
  }
  now() { return this.ctx.currentTime; }
  keep(n) { this.nodes.push(n); return n; }
  panner(pan = 0) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; return this.keep(p); }

  lfo(param, rate, depth, offset = null, type = 'sine') {
    const o = this.keep(this.ctx.createOscillator()); o.type = type; o.frequency.value = rate;
    const g = this.keep(this.ctx.createGain()); g.gain.value = depth;
    if (offset !== null) param.value = offset;
    o.connect(g); g.connect(param); o.start(this.now() + Math.random() * 0.1);
    return o;
  }

  /** Filtered noise layer: wind, water, surf, hiss. */
  noise({ color = 'pink', type = 'lowpass', freq = 800, Q = 0.7, gain = 0.2, lfoRate = 0, lfoDepth = 0, gainLfo = 0, gainLfoRate = 0.07, pan = 0, panLfo = 0 } = {}) {
    const src = this.keep(this.ctx.createBufferSource());
    src.buffer = this.am.noise[color]; src.loop = true;
    src.loopStart = 0; src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const f = this.keep(this.ctx.createBiquadFilter()); f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = this.keep(this.ctx.createGain()); g.gain.value = gain;
    const p = this.panner(pan);
    src.connect(f); f.connect(g); g.connect(p); p.connect(this.out);
    if (lfoRate) this.lfo(f.frequency, lfoRate, lfoDepth);
    if (gainLfo) this.lfo(g.gain, gainLfoRate, gainLfo);
    if (panLfo) this.lfo(p.pan, 0.03 + Math.random() * 0.03, panLfo);
    src.start(this.now(), Math.random() * 4);
    return { src, filter: f, gain: g };
  }

  /** Slow, breathing chord pad. */
  pad({ notes = [57, 64, 69], wave = 'sine', gain = 0.05, cutoff = 1200, detune = 7, breath = 0.05 } = {}) {
    const f = this.keep(this.ctx.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.4;
    const g = this.keep(this.ctx.createGain()); g.gain.value = gain;
    f.connect(g); g.connect(this.out);
    this.lfo(f.frequency, 0.03 + Math.random() * 0.02, cutoff * 0.35);
    notes.forEach((n, i) => {
      for (const d of [-detune, detune]) {
        const o = this.keep(this.ctx.createOscillator()); o.type = wave;
        o.frequency.value = mtof(n); o.detune.value = d + (Math.random() - 0.5) * 3;
        const og = this.keep(this.ctx.createGain()); og.gain.value = 0.5 / notes.length;
        this.lfo(og.gain, breath * (0.6 + Math.random() * 0.8), 0.35 / notes.length);
        o.connect(og); og.connect(f); o.start(this.now() + i * 0.4);
      }
    });
    return { filter: f, gain: g };
  }

  /** Repeats fn at random intervals while the bed is alive. */
  every(minS, maxS, fn, firstDelay = null) {
    const tick = () => {
      if (!this.alive) return;
      try { fn(); } catch (e) { console.warn('[audio]', e); }
      schedule();
    };
    const schedule = (d) => {
      const ms = (d ?? (minS + Math.random() * (maxS - minS))) * 1000;
      const id = setTimeout(() => { this.timers.delete(id); tick(); }, ms);
      this.timers.add(id);
    };
    schedule(firstDelay ?? minS * Math.random());
  }

  fadeIn(seconds = 3, level = 1) {
    const t = this.now();
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(level, t + seconds);
  }

  stop(seconds = 2.5) {
    if (!this.alive) return;
    this.alive = false;
    this.timers.forEach(clearTimeout); this.timers.clear();
    const t = this.now();
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + seconds);
    setTimeout(() => {
      for (const n of this.nodes) { try { n.stop?.(); } catch { /* already stopped */ } try { n.disconnect(); } catch { /* ignore */ } }
      try { this.out.disconnect(); this.send.disconnect(); } catch { /* ignore */ }
      this.nodes.length = 0;
    }, seconds * 1000 + 200);
  }
}

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.bed = null;
    this.recipe = null;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('aolg.audio') || 'null'); } catch { /* ignore */ }
    this.enabled = saved?.enabled ?? true;
    this.volume = saved?.volume ?? 0.7;
    this.listeners = new Set();
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  get audible() { return this.ready && this.enabled; }

  _save() { try { localStorage.setItem('aolg.audio', JSON.stringify({ enabled: this.enabled, volume: this.volume })); } catch { /* ignore */ } }
  _emit() { this.listeners.forEach(fn => fn(this)); }
  onChange(fn) { this.listeners.add(fn); }

  /** Must be called from a user gesture (click / key / touch). */
  async unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC({ latencyHint: 'playback' });
        this.ctx = ctx;
        this.master = ctx.createGain(); this.master.gain.value = 0;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
        this.master.connect(comp); comp.connect(ctx.destination);
        this.dry = ctx.createGain(); this.dry.connect(this.master);
        this.reverb = ctx.createConvolver(); this.reverb.buffer = makeImpulse(ctx, 4.5, 2.4);
        const rvGain = ctx.createGain(); rvGain.gain.value = 0.6;
        this.reverb.connect(rvGain); rvGain.connect(this.master);
        this.noise = { white: makeNoiseBuffer(ctx, 'white'), pink: makeNoiseBuffer(ctx, 'pink'), brown: makeNoiseBuffer(ctx, 'brown') };
        this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.9;
        this.sfxBus.connect(this.dry);
        this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.7;
        this.sfxBus.connect(this.sfxSend); this.sfxSend.connect(this.reverb);
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
      this._applyLevel(1.5);
      if (this.recipe && !this.bed) this._startBed(this.recipe);
      this._emit();
    } catch (e) {
      console.warn('[audio] unavailable:', e);
    }
  }

  _applyLevel(seconds = 0.6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this.enabled ? this.volume * this.volume : 0;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(target, t + seconds);
  }

  async setEnabled(on) {
    this.enabled = on; this._save();
    if (on) await this.unlock(); else this._applyLevel(0.6);
    this._emit();
  }

  setVolume(v) { this.volume = v; this._save(); this._applyLevel(0.3); this._emit(); }

  /** Crossfades to a world's soundscape. recipe(bed, helpers) builds layers on a Bed. */
  playAmbience(recipe, fade = 3) {
    this.recipe = recipe;
    if (this.bed) { this.bed.stop(2.5); this.bed = null; }
    if (this.ctx && this.ctx.state === 'running') this._startBed(recipe, fade);
  }

  _startBed(recipe, fade = 3) {
    if (!recipe) return;
    const bed = new Bed(this);
    try { recipe(bed, this); } catch (e) { console.warn('[audio] soundscape failed', e); }
    bed.fadeIn(fade);
    this.bed = bed;
  }

  stopAmbience(fade = 2) { this.recipe = null; this.bed?.stop(fade); this.bed = null; }

  /** Duck the ambience a little (e.g. while writing). */
  duck(amount = 0.55, seconds = 1.5) { this.bed?.fadeIn(seconds, amount); }

  // ---------- one-shot voices (shared by all worlds) ----------
  _voice(dest = this.sfxBus) { return dest; }

  tone({ freq = 880, dur = 2, gain = 0.08, type = 'sine', attack = 0.01, pan = 0, partials = [1], glide = 0, when = 0, dest = null, filter = 0 }) {
    if (!this.audible) return;
    const c = this.ctx, t = c.currentTime + when;
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner(); p.pan.value = pan;
    let head = g;
    if (filter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; g.connect(f); head = f; }
    head.connect(p); p.connect(dest || this.sfxBus);
    partials.forEach((m, i) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(freq * m, t);
      if (glide) o.frequency.exponentialRampToValueAtTime(freq * m * glide, t + dur * 0.8);
      const og = c.createGain(); og.gain.value = 1 / (1 + i * 1.6);
      o.connect(og); og.connect(g);
      o.start(t); o.stop(t + dur + 0.05);
    });
    setTimeout(() => { try { p.disconnect(); } catch { /* ignore */ } }, (when + dur + 0.3) * 1000);
  }

  noiseBurst({ dur = 0.3, gain = 0.06, freq = 2400, Q = 1, type = 'bandpass', pan = 0, attack = 0.01, when = 0, sweep = 0, color = 'white' }) {
    if (!this.audible) return;
    const c = this.ctx, t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noise[color];
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = Q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner(); p.pan.value = pan;
    s.connect(f); f.connect(g); g.connect(p); p.connect(this.sfxBus);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }

  /** Named effects used across worlds. */
  sfx(name, o = {}) {
    if (!this.audible) return;
    const r = () => Math.random();
    const pan = o.pan ?? (r() - 0.5) * 0.6;
    switch (name) {
      case 'touch': // soft glassy pluck when touching something
        this.tone({ freq: o.freq || [784, 880, 988, 1175][Math.floor(r() * 4)], dur: 1.8, gain: 0.05, partials: [1, 2.01, 3.98], pan });
        break;
      case 'open': // the writing panel opens
        [0, 0.12, 0.26].forEach((w, i) => this.tone({ freq: [523.25, 659.25, 783.99][i], dur: 2.6, gain: 0.035, partials: [1, 2], when: w, pan: (i - 1) * 0.3 }));
        break;
      case 'shimmer': { // the transformation begins
        const base = o.base || 659.25;
        const scale = [1, 1.125, 1.25, 1.5, 1.6875, 2, 2.25, 2.5, 3];
        for (let i = 0; i < 9; i++) this.tone({ freq: base * scale[i], dur: 2.8, gain: 0.028, partials: [1, 3.01], when: i * 0.11 + r() * 0.04, pan: (r() - 0.5) * 0.9 });
        this.noiseBurst({ dur: 2.4, gain: 0.02, freq: 6000, Q: 0.6, type: 'highpass', attack: 0.8 });
        break;
      }
      case 'swell': // warm pad swell for the climax
        (o.notes || [60, 67, 72, 76]).forEach((n, i) => this.tone({ freq: mtof(n), dur: o.dur || 7, gain: 0.03, type: 'triangle', attack: 2.2, partials: [1, 2], when: i * 0.2, filter: 1800, pan: (i % 2 ? 0.25 : -0.25) }));
        break;
      case 'bubble':
        this.tone({ freq: 280 + r() * 600, dur: 0.18, gain: 0.07, glide: 2.4, attack: 0.005, pan });
        break;
      case 'bubbles':
        for (let i = 0; i < (o.n || 8); i++) this.tone({ freq: 300 + r() * 700, dur: 0.16, gain: 0.05, glide: 2.2, attack: 0.004, when: i * 0.07 + r() * 0.08, pan: (r() - 0.5) * 0.8 });
        break;
      case 'paper':
        for (let i = 0; i < 4; i++) this.noiseBurst({ dur: 0.12 + r() * 0.1, gain: 0.03, freq: 2500 + r() * 2500, Q: 0.8, when: i * 0.09 + r() * 0.05, pan });
        break;
      case 'whoosh':
        this.noiseBurst({ dur: o.dur || 1.6, gain: o.gain || 0.05, freq: 400, Q: 0.7, sweep: 4, attack: (o.dur || 1.6) * 0.5, color: 'pink', pan });
        break;
      case 'ripple':
        this.tone({ freq: 420 + r() * 200, dur: 0.6, gain: 0.05, glide: 0.6, attack: 0.005, pan });
        this.noiseBurst({ dur: 0.4, gain: 0.02, freq: 1400, Q: 2, pan });
        break;
      case 'chime':
        this.tone({ freq: o.freq || 1318.5, dur: 3.5, gain: 0.04, partials: [1, 2.76, 5.4], pan });
        break;
      case 'flame':
        this.noiseBurst({ dur: 1.2, gain: 0.05, freq: 900, Q: 0.6, type: 'lowpass', attack: 0.15, color: 'brown', pan });
        this.tone({ freq: 220, dur: 2.5, gain: 0.03, type: 'triangle', attack: 0.5, filter: 700 });
        break;
      case 'crunch':
        for (let i = 0; i < 3; i++) this.noiseBurst({ dur: 0.07, gain: 0.04, freq: 3200 + r() * 1500, Q: 1.4, when: i * 0.03 + r() * 0.02, pan });
        break;
      default: break;
    }
  }
}

export { mtof };
