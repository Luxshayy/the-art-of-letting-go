// Gentle look-around camera. The world sets where the camera stands and what it
// faces (pos / lookTarget, both tweenable); the visitor adds bounded drag, parallax and zoom.
import * as THREE from 'three';
import { clamp, damp, angleDiff } from '../utils/AnimationUtils.js';

const _d = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

function anglesTo(from, to) {
  _d.subVectors(to, from);
  const len = _d.length() || 1;
  _d.divideScalar(len);
  return { yaw: Math.atan2(-_d.x, -_d.z), pitch: Math.asin(clamp(_d.y, -1, 1)) };
}

export class CameraManager {
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.pos = camera.position.clone();
    this.lookTarget = new THREE.Vector3(0, 0, -10);
    this.opts = {
      yaw: [-0.7, 0.7], pitch: [-0.3, 0.35], fovRange: [0.7, 1.08],
      parallax: 0.035, sensitivity: 0.0032, breathe: 0.04, ...opts,
    };
    this.baseFov = camera.fov;
    this.fov = camera.fov; this.fovTarget = camera.fov;
    this.offYaw = 0; this.offPitch = 0; this.tYaw = 0; this.tPitch = 0;
    this.px = 0; this.py = 0; this.tpx = 0; this.tpy = 0;
    this.roll = 0;
    this.followTarget = null;   // Vector3 or Object3D
    this.followWeight = 0;      // 0..1, tween this
    this.userEnabled = true;
    this.shiftY = 0;            // fraction of the screen height to lift the image (writing panel on phones)
    this.reduced = false;
    this.time = 0;
    this._fy = 0; this._fp = 0; this._fInit = false;
  }

  setPose(pos, target) { this.pos.copy(pos); this.lookTarget.copy(target); }
  setLimits(o) { Object.assign(this.opts, o); }

  drag(dx, dy) {
    if (!this.userEnabled) return;
    const s = this.opts.sensitivity * (this.fov / this.baseFov);
    this.tYaw = clamp(this.tYaw + dx * s, this.opts.yaw[0], this.opts.yaw[1]);
    this.tPitch = clamp(this.tPitch + dy * s, this.opts.pitch[0], this.opts.pitch[1]);
  }

  nudge(dyaw, dpitch) { this.drag(dyaw / this.opts.sensitivity, dpitch / this.opts.sensitivity); }

  parallax(nx, ny) { this.tpx = nx; this.tpy = ny; }

  zoom(delta) {
    if (!this.userEnabled) return;
    this.fovTarget = clamp(this.fovTarget * (1 + delta), this.baseFov * this.opts.fovRange[0], this.baseFov * this.opts.fovRange[1]);
  }

  reset() { this.tYaw = 0; this.tPitch = 0; this.fovTarget = this.baseFov; }

  follow(target) { this.followTarget = target; this._fInit = false; }

  update(dt) {
    this.time += dt;
    const k = this.reduced ? 3 : 4;
    this.offYaw = damp(this.offYaw, this.tYaw, k, dt);
    this.offPitch = damp(this.offPitch, this.tPitch, k, dt);
    const par = this.reduced ? 0 : this.opts.parallax;
    this.px = damp(this.px, this.tpx * par, 2, dt);
    this.py = damp(this.py, this.tpy * par, 2, dt);
    this.fov = damp(this.fov, this.fovTarget, 4, dt);

    const base = anglesTo(this.pos, this.lookTarget);
    let yaw = base.yaw - this.offYaw - this.px;
    let pitch = base.pitch + this.offPitch - this.py * 0.6;

    if (this.followTarget && this.followWeight > 0.0001) {
      const tp = this.followTarget.isObject3D ? this.followTarget.getWorldPosition(_d.clone()) : this.followTarget;
      const f = anglesTo(this.pos, tp);
      if (!this._fInit) { this._fy = f.yaw; this._fp = f.pitch; this._fInit = true; }
      // smooth the follow direction itself so jittery targets don't shake the view
      this._fy += angleDiff(this._fy, f.yaw) * (1 - Math.exp(-3.5 * dt));
      this._fp += (f.pitch - this._fp) * (1 - Math.exp(-3.5 * dt));
      const w = this.followWeight;
      yaw = yaw + angleDiff(yaw, this._fy - this.offYaw * 0.5) * w;
      pitch = pitch + (this._fp + this.offPitch * 0.5 - pitch) * w;
    }

    const b = this.reduced ? 0 : this.opts.breathe;
    const cam = this.camera;
    cam.position.set(
      this.pos.x + Math.sin(this.time * 0.21) * b * 0.6,
      this.pos.y + Math.sin(this.time * 0.33) * b,
      this.pos.z + Math.cos(this.time * 0.17) * b * 0.5,
    );
    _e.set(clamp(pitch, -1.45, 1.45), yaw, this.roll + (this.reduced ? 0 : Math.sin(this.time * 0.13) * 0.004));
    cam.quaternion.setFromEuler(_e);
    let dirty = Math.abs(cam.fov - this.fov) > 0.01;
    if (dirty) cam.fov = this.fov;
    if (Math.abs(this.shiftY) > 0.001) {
      const w = window.innerWidth, h = window.innerHeight;
      cam.setViewOffset(w, h, 0, this.shiftY * h, w, h); // also updates the projection
      dirty = false;
    } else if (cam.view?.enabled) { cam.clearViewOffset(); dirty = false; }
    if (dirty) cam.updateProjectionMatrix();
  }
}
