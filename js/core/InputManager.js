// Pointer, touch, wheel and keyboard input for the canvas. Separates taps from drags,
// handles pinch zoom, and forwards everything to the active world + camera.
import * as THREE from 'three';

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.pointers = new Map();
    this.ndc = new THREE.Vector2(0, 0);
    this.hasPointer = false;
    this.target = null; // { camera: CameraManager, world }
    this.enabled = true;
    this.dragging = false;
    this.keys = new Set();
    this._pinch = 0;

    const opt = { passive: false };
    this._handlers = [
      [canvas, 'pointerdown', e => this.down(e), opt],
      [window, 'pointermove', e => this.move(e), opt],
      [window, 'pointerup', e => this.up(e), opt],
      [window, 'pointercancel', e => this.cancel(e), opt],
      [canvas, 'wheel', e => this.wheel(e), opt],
      [canvas, 'contextmenu', e => e.preventDefault(), opt],
      [window, 'keydown', e => this.keydown(e)],
      [window, 'keyup', e => this.keys.delete(e.key)],
      [window, 'blur', () => { this.keys.clear(); this.pointers.clear(); this.dragging = false; }],
      // stop iOS from scrolling/zooming the page while exploring
      [canvas, 'touchmove', e => e.preventDefault(), opt],
      [document, 'gesturestart', e => e.preventDefault(), opt],
    ];
    for (const [el, ev, fn, o] of this._handlers) el.addEventListener(ev, fn, o);
  }

  setTarget(t) { this.target = t; this.pointers.clear(); this.dragging = false; }

  _ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    return this.ndc;
  }

  down(e) {
    if (!this.enabled || !this.target) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 });
    if (this.pointers.size === 2) this._pinch = this._pinchDist();
    this.target.world?.onPointerDown?.(this._ndc(e), e);
  }

  move(e) {
    if (!this.target) return;
    if (e.target !== this.canvas && !this.pointers.has(e.pointerId)) return;
    const n = this._ndc(e);
    this.hasPointer = e.pointerType === 'mouse';
    const p = this.pointers.get(e.pointerId);
    const cam = this.target.camera;
    if (p && this.enabled) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      p.moved += Math.abs(dx) + Math.abs(dy);
      if (this.pointers.size === 2) {
        const d = this._pinchDist();
        if (this._pinch > 0) cam?.zoom((this._pinch - d) / 400);
        this._pinch = d;
      } else if (p.moved > 6) {
        this.dragging = true;
        document.body.dataset.cursor = 'grabbing';
        cam?.drag(-dx, dy);
      }
    }
    if (e.pointerType === 'mouse' && !this.dragging) {
      cam?.parallax(n.x, n.y);
      const hover = this.enabled ? this.target.world?.onHover?.(n) : null;
      document.body.dataset.cursor = hover ? 'pointer' : '';
    }
    this.target.world?.onPointerMove?.(n, !!p);
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this._pinch = 0;
    const quick = performance.now() - p.t < 600;
    if (this.enabled && p.moved < 10 && quick && this.pointers.size === 0) {
      this.target?.world?.onTap?.(this._ndc(e), e);
    }
    if (this.pointers.size === 0) { this.dragging = false; document.body.dataset.cursor = ''; }
  }

  cancel(e) { this.pointers.delete(e.pointerId); if (!this.pointers.size) this.dragging = false; }

  wheel(e) {
    e.preventDefault();
    if (!this.enabled) return;
    this.target?.camera?.zoom(Math.sign(e.deltaY) * 0.06);
  }

  _pinchDist() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  keydown(e) {
    if (!this.enabled || !this.target?.camera) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    const step = 0.09;
    const cam = this.target.camera;
    switch (e.key) {
      case 'ArrowLeft': cam.nudge(-step, 0); e.preventDefault(); break;
      case 'ArrowRight': cam.nudge(step, 0); e.preventDefault(); break;
      case 'ArrowUp': cam.nudge(0, step); e.preventDefault(); break;
      case 'ArrowDown': cam.nudge(0, -step); e.preventDefault(); break;
      case '+': case '=': cam.zoom(-0.08); break;
      case '-': case '_': cam.zoom(0.08); break;
      default: break;
    }
  }

  dispose() { for (const [el, ev, fn, o] of this._handlers) el.removeEventListener(ev, fn, o); }
}
