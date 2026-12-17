// Works out what the device can comfortably draw, and keeps watching frame times.

const PRESETS = {
  low:    { name: 'low',    density: 0.4,  pixelRatio: 1.0,  bloom: false, reflections: false, segments: 0.5 },
  medium: { name: 'medium', density: 0.7,  pixelRatio: 1.5,  bloom: true,  reflections: false, segments: 0.75 },
  high:   { name: 'high',   density: 1.0,  pixelRatio: 2.0,  bloom: true,  reflections: true,  segments: 1 },
};

export function detectWebGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const info = { webgl2: !!c.getContext('webgl2') || gl instanceof (window.WebGL2RenderingContext || Object), gpu };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return info;
  } catch { return null; }
}

export class DeviceCapabilities {
  constructor() {
    this.gl = detectWebGL();
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.mobile = this.coarse && Math.min(screen.width, screen.height) < 820;
    this.cores = navigator.hardwareConcurrency || 4;
    this.memory = navigator.deviceMemory || 4;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.autoTier = this.guessTier();
    this.override = null;
    try { this.override = localStorage.getItem('aolg.quality'); } catch { /* storage blocked */ }
    if (this.override === 'auto') this.override = null;
    this._frameAcc = 0; this._frames = 0; this._slowStreak = 0;
    this.onDowngrade = null;
  }

  guessTier() {
    const gpu = (this.gl?.gpu || '').toLowerCase();
    if (!this.gl) return 'low';
    if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) return 'low';
    if (this.mobile) {
      if (this.memory <= 3 || this.cores <= 4 || /mali-4|mali-t|adreno \(tm\) [3-5]/.test(gpu)) return 'low';
      return 'medium';
    }
    if (/intel/.test(gpu) && !/iris xe|arc/.test(gpu)) return 'medium';
    if (this.cores <= 4 && this.memory <= 4) return 'medium';
    return 'high';
  }

  get tier() { return this.override || this.autoTier; }
  get quality() {
    const q = { ...PRESETS[this.tier] };
    if (this.mobile) q.density *= 0.8;
    return q;
  }

  setOverride(v) {
    this.override = v === 'auto' ? null : v;
    try { localStorage.setItem('aolg.quality', v); } catch { /* ignore */ }
  }

  /** Called each frame; quietly steps quality down if the device is struggling. */
  sample(dt) {
    if (this.override) return;
    this._frameAcc += dt; this._frames++;
    if (this._frameAcc < 3) return;
    const fps = this._frames / this._frameAcc;
    this._frameAcc = 0; this._frames = 0;
    if (document.hidden) return;
    if (fps < 38) this._slowStreak++; else this._slowStreak = 0;
    if (this._slowStreak >= 2 && this.autoTier !== 'low') {
      this.autoTier = this.autoTier === 'high' ? 'medium' : 'low';
      this._slowStreak = 0;
      this.onDowngrade?.(this.quality);
    }
  }
}
