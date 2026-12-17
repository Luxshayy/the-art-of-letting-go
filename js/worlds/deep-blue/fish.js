// Fish: instanced swimming shader + schooling (boids) simulation.
import * as THREE from 'three';
import { rng, TAU, clamp } from '../../utils/AnimationUtils.js';
import { CHUNK_END } from '../../effects/common.js';

/** A slender fish along +z (head at +z), with tail and fins. */
export function fishGeometry() {
  const body = new THREE.SphereGeometry(0.5, 14, 10);
  const P = body.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const t = z + 0.5; // 0 tail .. 1 head
    const taper = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.04)), 0.7);
    x *= 0.22 * taper; y *= 0.42 * taper; z *= 1.0;
    if (t > 0.6) y -= (t - 0.6) * 0.03;
    P.setXYZ(i, x, y, z);
  }
  body.computeVertexNormals();
  const parts = [body];
  // tail fin
  const tail = new THREE.BufferGeometry();
  tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.42, 0, 0.26, -0.72, 0, 0.02, -0.6, 0, 0, -0.42, 0, 0.02, -0.6, 0, -0.24, -0.7], 3));
  tail.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0).map((_, i) => (i % 3 === 0 ? 1 : 0)), 3));
  tail.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0.5), 2));
  parts.push(tail);
  // dorsal fin
  const dors = new THREE.BufferGeometry();
  dors.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.16, 0.12, 0, 0.3, -0.02, 0, 0.15, -0.16], 3));
  dors.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  dors.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 2));
  parts.push(dors);
  const pos = [], nor = [], fin = [];
  parts.forEach((g, k) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const A = ng.attributes.position, N = ng.attributes.normal;
    for (let i = 0; i < A.count; i++) { pos.push(A.getX(i), A.getY(i), A.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); fin.push(k === 0 ? 0 : 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(fin, 1));
  return g;
}

export function fishMaterial({ light = new THREE.Vector3(0, 1, 0), top = '#2b5f7a', belly = '#cfe8ee', stripe = '#7ff6ff', transparent = false }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, transparent,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uLight: { value: light.clone().normalize() },
      uTop: { value: new THREE.Color(top) }, uBelly: { value: new THREE.Color(belly) }, uStripe: { value: new THREE.Color(stripe) },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute float aFin; attribute vec4 aSwim; attribute vec3 aTint; attribute float aGlow;
      uniform float uTime;
      varying vec3 vN; varying vec3 vL; varying float vY; varying float vZ; varying vec3 vTint; varying float vGlow; varying float vFin; varying vec3 vW;
      void main(){
        vec3 p = position;
        float tailw = smoothstep(0.45, -0.75, p.z);
        float wave = sin(p.z * 5.0 - aSwim.x) * aSwim.y;
        p.x += wave * (0.15 + tailw * 1.2);
        vY = position.y; vZ = position.z; vTint = aTint; vGlow = aGlow; vFin = aFin;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform vec3 uLight, uTop, uBelly, uStripe; uniform float uOpacity, uTime;
      varying vec3 vN; varying float vY; varying float vZ; varying vec3 vTint; varying float vGlow; varying float vFin; varying vec3 vW;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float side = smoothstep(-0.12, 0.14, vY);
        vec3 col = mix(uBelly, uTop, side) * vTint;
        float stripe = smoothstep(0.03, 0.0, abs(vY - 0.02)) * smoothstep(-0.45, 0.2, vZ);
        float diff = max(dot(N, uLight), 0.0) * 0.6 + 0.4;
        float rim = pow(1.0 - abs(dot(N, V)), 2.5);
        vec3 c = col * diff + rim * vec3(0.3, 0.6, 0.7) * 0.5;
        c = mix(c, vTint * 0.9, vFin * 0.5);
        c += uStripe * stripe * (0.25 + vGlow * 1.5);
        c += uStripe * vGlow * (0.35 + rim * 0.8);
        float a = uOpacity * mix(1.0, 0.65, vFin);
        gl_FragColor = vec4(c, a);
        #include <fog_fragment>
        ${CHUNK_END}
      }
    `,
  });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _f = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3(), _a = new THREE.Vector3();

/** Several schools sharing one instanced mesh. */
export class Schools {
  constructor({ schools, material, bounds, seed = 4, reduced = false }) {
    const R = this.R = rng(seed);
    this.bounds = bounds; this.reduced = reduced;
    this.fish = []; this.schools = [];
    for (const s of schools) {
      const sc = { center: s.center.clone(), target: s.center.clone(), radius: s.radius, speed: s.speed, members: [], loner: !!s.loner, t: R() * 100, path: s.path };
      for (let i = 0; i < s.count; i++) {
        const f = {
          p: s.center.clone().add(new THREE.Vector3(R.range(-1, 1), R.range(-0.5, 0.5), R.range(-1, 1)).multiplyScalar(s.radius)),
          v: new THREE.Vector3(R.range(-1, 1), 0, R.range(-1, 1)).normalize().multiplyScalar(s.speed),
          school: sc, scale: R.range(s.scale[0], s.scale[1]), phase: R() * TAU, amp: R.range(0.06, 0.1),
          speed: s.speed * R.range(0.85, 1.15), tint: new THREE.Color(R.pick(s.tints)), glow: s.glow ?? 0, boost: 0, hidden: false,
        };
        sc.members.push(f); this.fish.push(f);
      }
      this.schools.push(sc);
    }
    const n = this.fish.length;
    const geo = fishGeometry();
    this.aSwim = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.aTint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.aGlow = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.fish.forEach((f, i) => { this.aTint.setXYZ(i, f.tint.r, f.tint.g, f.tint.b); this.aGlow.setX(i, f.glow); });
    this.aSwim.setUsage(THREE.DynamicDrawUsage); this.aGlow.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aSwim', this.aSwim); geo.setAttribute('aTint', this.aTint); geo.setAttribute('aGlow', this.aGlow);
    this.mesh = new THREE.InstancedMesh(geo, material, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.flee = null; // { point, until }
  }

  update(dt, t) {
    const b = this.bounds;
    for (const sc of this.schools) {
      sc.t += dt * (0.08 + sc.speed * 0.02);
      // school leader wanders along a gentle lissajous loop
      if (sc.path) sc.path(sc.t, sc.target);
    }
    const flee = this.flee && this.flee.until > t ? this.flee : null;
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      const sc = f.school;
      _a.set(0, 0, 0);
      if (f.override) {
        // scripted fish (used in the release)
        f.override(f, dt, t);
      } else {
        // cohesion toward school target + loose formation
        _v.subVectors(sc.target, f.p);
        const dist = _v.length();
        _a.addScaledVector(_v.normalize(), clamp(dist / sc.radius, 0.2, 2) * 0.9);
        // alignment / separation with a few neighbours (cheap sampling)
        const mem = sc.members;
        for (let k = 0; k < 6; k++) {
          const o = mem[(i * 7 + k * 13 + Math.floor(t * 2)) % mem.length];
          if (o === f) continue;
          _v.subVectors(f.p, o.p);
          const d2 = _v.lengthSq();
          if (d2 < 0.25 * f.scale * 8) _a.addScaledVector(_v, 1.6 / Math.max(d2, 0.02));
          _a.addScaledVector(o.v, 0.08);
        }
        // stay in the water volume
        if (f.p.y < b.min.y) _a.y += (b.min.y - f.p.y) * 2;
        if (f.p.y > b.max.y) _a.y -= (f.p.y - b.max.y) * 2;
        if (flee) {
          _v.subVectors(f.p, flee.point);
          const d = _v.length();
          if (d < flee.r) _a.addScaledVector(_v.normalize(), (flee.r - d) * 6);
        }
        f.v.addScaledVector(_a, dt * 1.6);
        // occasional individual dart
        if (Math.sin(t * 0.7 + f.phase * 13) > 0.995) f.v.addScaledVector(_v.set(Math.sin(f.phase), 0, Math.cos(f.phase)), 0.3);
        const sp = f.v.length();
        const want = f.speed * (flee ? 2.2 : 1);
        f.v.multiplyScalar((sp + (want - sp) * Math.min(1, dt * 1.5)) / Math.max(sp, 0.0001));
        f.v.y *= 0.96;
        f.p.addScaledVector(f.v, dt);
      }
      // tail beat speeds up with velocity
      const sp = f.v.length();
      f.phase += dt * (5 + sp * 9) * (this.reduced ? 0.6 : 1);
      this.aSwim.setXYZW(i, f.phase, f.amp * (0.6 + Math.min(sp, 2) * 0.4), 0, 0);
      this.aGlow.setX(i, f.glow + f.boost);
      f.boost *= Math.exp(-dt * 0.8);
      // orientation from velocity
      _v.copy(f.v).normalize();
      if (_v.lengthSq() > 0.5) {
        _q.setFromUnitVectors(_f, _v);
        f.q = f.q || _q.clone();
        f.q.slerp(_q, Math.min(1, dt * 4));
      }
      _s.setScalar(f.hidden ? 0 : f.scale);
      _m.compose(f.p, f.q || _q, _s);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aSwim.needsUpdate = true;
    this.aGlow.needsUpdate = true;
    this.mesh.material.uniforms.uTime.value = t;
  }

  nearest(point, filter = () => true) {
    let best = null, bd = Infinity;
    for (const f of this.fish) { if (!filter(f)) continue; const d = f.p.distanceToSquared(point); if (d < bd) { bd = d; best = f; } }
    return best;
  }
}
