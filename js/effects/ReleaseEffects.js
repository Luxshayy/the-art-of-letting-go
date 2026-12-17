// Particle morph: luminous words -> drifting fragments -> a new shape.
import * as THREE from 'three';
import { GLSL_NOISE } from '../utils/noise.js';
import { CHUNK_END, softTexture } from './common.js';

/**
 * start: Float32Array of xy pairs (text), end: Float32Array of xy pairs (target shape).
 * Both are in local units; the returned Points live in a group you orient yourself.
 */
export function createMorph({ start, end, startScale = 1, endScale = 1, size = 0.035, colorA = '#fff4e0', colorB = '#ffc6d2', colorC = '#ffd590' }) {
  const n = start.length / 2;
  const m = end.length / 2;
  const aStart = new Float32Array(n * 3), aEnd = new Float32Array(n * 3), aRnd = new Float32Array(n * 4);
  // shuffle target order so fragments criss-cross instead of sliding sideways
  const order = Array.from({ length: m }, (_, i) => i);
  for (let i = m - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < n; i++) {
    aStart[i * 3] = start[i * 2] * startScale; aStart[i * 3 + 1] = start[i * 2 + 1] * startScale; aStart[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
    const k = order[i % m];
    aEnd[i * 3] = end[k * 2] * endScale + (Math.random() - 0.5) * 0.006;
    aEnd[i * 3 + 1] = end[k * 2 + 1] * endScale + (Math.random() - 0.5) * 0.006;
    aEnd[i * 3 + 2] = (Math.random() - 0.5) * 0.01;
    aRnd.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(aStart, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(aEnd, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(aRnd, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uAppear: { value: 0 }, uBreak: { value: 0 }, uGather: { value: 0 }, uFade: { value: 0 },
      uSize: { value: size }, uPx: { value: Math.min(window.devicePixelRatio, 2) * window.innerHeight * 0.5 },
      uColA: { value: new THREE.Color(colorA) }, uColB: { value: new THREE.Color(colorB) }, uColC: { value: new THREE.Color(colorC) },
      uMap: { value: softTexture() }, uSpread: { value: 1 },
    },
    vertexShader: /* glsl */`
      ${GLSL_NOISE}
      attribute vec3 aEnd; attribute vec4 aRnd;
      uniform float uTime, uAppear, uBreak, uGather, uSize, uPx, uSpread;
      varying float vA; varying float vMix; varying float vG; varying float vSpark;
      void main(){
        vec3 p = position;
        float ap = smoothstep(aRnd.x * 0.55, aRnd.x * 0.55 + 0.45, uAppear);
        // letters loosen from left to right, like a breeze moving through them
        float bd = clamp(p.x * 0.35 + 0.35, 0.0, 0.6) + aRnd.y * 0.15;
        float b = smoothstep(bd, bd + 0.4, uBreak);
        vec3 q = p * 2.2 + aRnd.xyz * 3.0;
        vec3 drift = vec3(snoise(q + uTime * 0.25), snoise(q + 17.0 + uTime * 0.25), snoise(q + 31.0 + uTime * 0.2)) * 0.32 * uSpread;
        drift += vec3(0.25 + aRnd.z * 0.2, 0.18 + aRnd.w * 0.3, (aRnd.x - 0.5) * 0.6) * uSpread;
        vec3 mid = p + drift * b;
        float gd = aRnd.z * 0.35;
        float g = smoothstep(gd, gd + 0.65, uGather);
        float ge = g * g * (3.0 - 2.0 * g);
        // spiral inward while gathering
        float ang = (1.0 - ge) * (2.2 + aRnd.w * 2.0) * step(0.001, uGather);
        vec3 tgt = aEnd;
        vec3 fromC = mid - tgt;
        float c = cos(ang), s = sin(ang);
        fromC.xy = mat2(c, -s, s, c) * fromC.xy;
        vec3 pos = mix(mid, tgt + fromC * (1.0 - ge), ge);
        // keep a quiet shimmer
        pos += vec3(sin(uTime * 2.0 + aRnd.x * 40.0), cos(uTime * 1.7 + aRnd.y * 40.0), 0.0) * 0.004 * (1.0 - ge);
        vA = ap; vMix = b; vG = ge;
        vSpark = 0.6 + 0.4 * sin(uTime * (3.0 + aRnd.w * 4.0) + aRnd.x * 50.0);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uSize * (0.6 + aRnd.y * 0.8) * (1.0 + b * (1.0 - ge) * 0.6) * uPx / max(-mv.z, 0.05);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec3 uColA, uColB, uColC; uniform float uFade;
      varying float vA; varying float vMix; varying float vG; varying float vSpark;
      void main(){
        float a = texture2D(uMap, gl_PointCoord).a;
        vec3 col = mix(uColA, uColB, vMix);
        col = mix(col, uColC, vG * 0.6);
        gl_FragColor = vec4(col * (0.8 + vSpark * 0.5), a * vA * (1.0 - uFade));
        ${CHUNK_END}
      }
    `,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return pts;
}

/** Random points in a soft cloud (used when the visitor releases without words). */
export function cloudPoints(n = 900, w = 0.9, h = 0.35) {
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
    out[i * 2] = Math.cos(a) * r * w * 0.5; out[i * 2 + 1] = Math.sin(a) * r * h * 0.5;
  }
  return out;
}

/** Small CPU burst of petals / sparks at a point (pooled instanced mesh). */
export class Burst {
  constructor({ geometry, color = '#ffd6e0', count = 90, scale = 0.06, gravity = -0.6, emissive = '#000000' }) {
    this.mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, emissive: new THREE.Color(emissive), transparent: true });
    this.mesh = new THREE.InstancedMesh(geometry, this.mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.parts = Array.from({ length: count }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
    this.scale = scale; this.gravity = gravity; this.next = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    this.colors = null;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, zero);
  }
  emit(at, n = 18, speed = 1.2, up = 1, colors = null) {
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = this.next = (this.next + 1) % this.parts.length;
      const q = this.parts[i];
      q.life = 1; q.max = 1.6 + Math.random() * 1.6; q.p.copy(at);
      q.v.set((Math.random() - 0.5) * 2, Math.random() * up + 0.3, (Math.random() - 0.5) * 2).multiplyScalar(speed);
      q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      q.w.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      if (colors) { c.set(colors[Math.floor(Math.random() * colors.length)]); this.mesh.setColorAt(i, c); }
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt, wind = 0.4) {
    let any = false;
    for (let i = 0; i < this.parts.length; i++) {
      const q = this.parts[i];
      if (q.life <= 0) continue;
      any = true;
      q.life -= dt / q.max;
      q.v.y += this.gravity * dt; q.v.multiplyScalar(1 - 1.4 * dt); q.v.x += wind * dt * 0.6;
      q.p.addScaledVector(q.v, dt);
      q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt;
      this._q.setFromEuler(q.r);
      const s = this.scale * Math.min(1, q.life * 3) * (q.life > 0 ? 1 : 0);
      this._s.setScalar(Math.max(s, 0));
      this._m.compose(q.p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    if (any || this._wasAny) this.mesh.instanceMatrix.needsUpdate = true;
    this._wasAny = any;
  }
}
