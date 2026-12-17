// Shared lifecycle for every world. Each world extends this and fills in
// build(), enter(), update(), release() and its own interactions.
import * as THREE from 'three';
import { CameraManager } from '../core/CameraManager.js';

export class BaseWorld {
  /** @param {object} ctx  { renderer, audio, quality, reducedMotion, ui, meta } */
  constructor(ctx) {
    this.ctx = ctx;
    this.meta = ctx.meta;
    this.quality = ctx.quality;
    this.reduced = ctx.reducedMotion;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000);
    this.cam = new CameraManager(this.camera);
    this.cam.reduced = this.reduced;
    this.ready = false;
    this.time = 0;
    this.releasing = false;
    this.uTime = { value: 0 };
    this.raycaster = new THREE.Raycaster();
    this._timelines = new Set();
    this._extraDisposables = new Set();
    this.bloom = { strength: 0.55, radius: 0.6, threshold: 0.82 };
    this.exposure = 1;
  }

  /** Density helper: scale counts by quality, never below min. */
  n(count, min = 1) { return Math.max(min, Math.round(count * this.quality.density)); }

  get portrait() { return window.innerHeight > window.innerWidth * 1.05; }

  async init(progress = () => {}) {
    await this.build(progress);
    this.ready = true;
  }

  // ----- to implement -----
  async build() {}
  /** Return a gsap timeline for the cinematic entrance. */
  enter() { return null; }
  update(dt) { this.time += dt; this.uTime.value = this.time; this.cam.update(dt); }
  onHover() { return false; }
  onTap() {}
  /** Called when the writing panel opens: frame the interaction point. */
  focusInteraction() {}
  /** Writing was cancelled: relax the camera again. */
  unfocusInteraction() {}
  /** Play the release. `text` may be empty. Resolve when the farewell should appear. */
  async release() {}
  /** Return the world to exploring after a farewell. */
  afterFarewell() {}
  resetView() { this.cam.reset(); }

  // ----- helpers -----
  timeline(opts) {
    const tl = window.gsap.timeline(opts);
    this._timelines.add(tl);
    tl.eventCallback('onComplete', ((orig) => () => { orig?.(); })(opts?.onComplete));
    return tl;
  }

  tween(target, vars) {
    const t = window.gsap.to(target, vars);
    this._timelines.add(t);
    return t;
  }

  /** Speeds up any running cinematic (used by "Skip ahead"). */
  hurry(factor = 8) {
    for (const t of this._timelines) if (t.isActive()) window.gsap.to(t, { timeScale: factor, duration: 0.6, ease: 'power1.in' });
  }

  disposable(obj) { this._extraDisposables.add(obj); return obj; }

  pick(ndc, objects, recursive = false) {
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.intersectObjects(objects, recursive)[0] || null;
  }

  rayPlane(ndc, plane) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, p) ? p : null;
  }

  /** Convert world position to screen pixels. */
  toScreen(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight, behind: p.z > 1 };
  }

  dispose() {
    this.ready = false;
    for (const t of this._timelines) t.kill();
    this._timelines.clear();
    const seenTex = new Set();
    this.scene.traverse(o => {
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture && !seenTex.has(v)) { seenTex.add(v); v.dispose(); }
        if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture && !seenTex.has(u.value)) { seenTex.add(u.value); u.value.dispose(); }
        m.dispose();
      }
      if (o.isInstancedMesh) o.dispose?.();
      o.dispose?.();
    });
    for (const d of this._extraDisposables) { try { d.dispose?.(); } catch { /* ignore */ } }
    this._extraDisposables.clear();
    if (this.scene.background?.isTexture) this.scene.background.dispose();
    this.scene.clear();
  }
}
