// Floating islands for the entrance: a living miniature of each world, hovering over the lake.
// Every island is built in unit space (top radius ~1) and scaled by the home scene's layout.
import * as THREE from 'three';
import { fbm2, GLSL_NOISE } from '../../utils/noise.js';
import { rng, TAU } from '../../utils/AnimationUtils.js';
import { mergeParts, M } from '../../utils/geometry.js';
import { createMotes, glowSprite, softTexture, CHUNK_END } from '../../effects/common.js';

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const col = c => new THREE.Color(c);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ---------------------------------------------------------------- shaders
function waterMaterial({ deep, shallow, glint, flow = 0, opacity = 1, uTime }) {
  return new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1, side: THREE.DoubleSide,
    uniforms: { uTime, uDeep: { value: col(deep) }, uShallow: { value: col(shallow) }, uGlint: { value: col(glint) }, uFlow: { value: flow }, uOpacity: { value: opacity }, uBoost: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vP;
      void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      ${GLSL_NOISE}
      uniform float uTime, uFlow, uOpacity, uBoost; uniform vec3 uDeep, uShallow, uGlint;
      varying vec2 vUv; varying vec3 vP;
      void main(){
        vec2 p = mix(vP.xz * 4.0, vec2(vUv.y * 9.0 - uTime * 1.4, vUv.x * 2.2), uFlow);
        float n = snoise(vec3(p, uTime * 0.35));
        float n2 = snoise(vec3(p * 2.3 + 7.0, uTime * 0.5));
        float caustic = pow(1.0 - abs(n * 0.6 + n2 * 0.4), 7.0);
        vec3 c = mix(uDeep, uShallow, 0.5 + 0.5 * n) + uGlint * caustic;
        float edge = mix(1.0, smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x), uFlow);
        gl_FragColor = vec4(c * uBoost, uOpacity * edge);
        ${CHUNK_END}
      }`,
  });
}

function fallMaterial({ color, foam, uTime }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime, uColor: { value: col(color) }, uFoam: { value: col(foam) }, uBoost: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      ${GLSL_NOISE}
      uniform float uTime, uBoost; uniform vec3 uColor, uFoam; varying vec2 vUv;
      void main(){
        float y = vUv.y;
        float n = snoise(vec3(vUv.x * 7.0, y * 2.6 - uTime * 1.7, uTime * 0.2));
        float n2 = snoise(vec3(vUv.x * 21.0, y * 6.0 - uTime * 2.8, 3.0));
        float streak = smoothstep(-0.3, 0.9, n * 0.7 + n2 * 0.5);
        float edge = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float fade = smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.35, 1.0, y));
        vec3 c = mix(uColor, uFoam, streak);
        gl_FragColor = vec4(c * uBoost * (0.35 + 0.8 * streak) * edge * fade, 1.0);
        ${CHUNK_END}
      }`,
  });
}

/** Strip along a polyline. ref: vector the side direction is perpendicular to (up for a stream, outward for a fall). */
function ribbon(points, width, ref, widthFn = () => 1) {
  const pos = [], uv = [], idx = [];
  const side = new THREE.Vector3(), tan = new THREE.Vector3();
  const n = points.length;
  for (let i = 0; i < n; i++) {
    tan.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    side.crossVectors(tan, ref).normalize().multiplyScalar(width * 0.5 * widthFn(i / (n - 1)));
    const p = points[i];
    pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
    uv.push(0, i / (n - 1), 1, i / (n - 1));
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- island body
/**
 * Top surface (smooth) + hanging rock underside (faceted, banded like strata).
 * o: { seed, depth, soil, height(x,z,f,a), top(x,z,f,color), soilColor, rock: [a,b,c] }
 */
function islandBody(o) {
  const S = 60, NR = 8, NK = 11, seed = o.seed;
  const edge = new Float32Array(S);
  for (let j = 0; j < S; j++) {
    const a = j / S * TAU;
    edge[j] = 1 + 0.12 * fbm2(Math.cos(a) * 1.2 + seed * 3.1, Math.sin(a) * 1.2, 3, seed) + 0.035 * Math.sin(a * 5 + seed);
  }
  const edgeAt = a => edge[((Math.round(a / TAU * S) % S) + S) % S];
  const H = (x, z, f, a) => o.height(x, z, f, a) - 0.06 * Math.pow(f, 7);

  // top
  const tp = [], tc = [], ti = [];
  const add = (arr, carr, x, y, z, c) => { arr.push(x, y, z); carr.push(c.r, c.g, c.b); };
  add(tp, tc, 0, H(0, 0, 0, 0), 0, o.top(0, 0, 0, _c));
  for (let i = 1; i <= NR; i++) {
    const f = Math.pow(i / NR, 0.85);
    for (let j = 0; j < S; j++) {
      const a = j / S * TAU, r = f * edge[j], x = Math.cos(a) * r, z = Math.sin(a) * r;
      add(tp, tc, x, H(x, z, f, a), z, o.top(x, z, f, _c));
    }
  }
  for (let j = 0; j < S; j++) ti.push(0, 1 + (j + 1) % S, 1 + j);
  for (let i = 1; i < NR; i++) {
    const a0 = 1 + (i - 1) * S, a1 = 1 + i * S;
    for (let j = 0; j < S; j++) { const j1 = (j + 1) % S; ti.push(a0 + j, a0 + j1, a1 + j1, a0 + j, a1 + j1, a1 + j); }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  tg.setIndex(ti); tg.computeVertexNormals();
  const top = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));

  // underside
  const up = [], uc = [], ui = [];
  const [rA, rB, rC] = o.rock.map(col), soil = col(o.soilColor);
  const tipX = 0.12 * fbm2(seed, 1, 2, seed), tipZ = 0.12 * fbm2(1, seed, 2, seed);
  for (let k = 0; k <= NK; k++) {
    for (let j = 0; j < S; j++) {
      const a = j / S * TAU, e = edge[j];
      const yE = H(Math.cos(a) * e, Math.sin(a) * e, 1, a);
      let r, y, t = 0;
      if (k === 0) { r = e; y = yE; } else if (k === 1) { r = e * 0.985; y = yE - o.soil; } else {
        t = (k - 1) / (NK - 1);
        const n = fbm2(a * 1.6 + seed, t * 3.2, 3, seed + 11);
        r = e * Math.pow(1 - t, 0.8) * (1 + 0.2 * n);
        y = yE - o.soil - o.depth * Math.pow(t, 1.05) * (1 + 0.22 * fbm2(Math.cos(a) * 2.1, Math.sin(a) * 2.1 + t * 4, 2, seed + 3));
      }
      const x = Math.cos(a) * r + tipX * t * t, z = Math.sin(a) * r + tipZ * t * t;
      if (k <= 1) _c.copy(k === 0 ? soil.clone().lerp(o.top(x, z, 1, new THREE.Color()), 0.4) : soil);
      else {
        _c.copy(rA).lerp(rB, smooth(0, 0.6, t)).lerp(rC, smooth(0.45, 1, t));
        const band = 0.5 + 0.5 * Math.sin(y * 11 + fbm2(a * 2, y * 3, 2, seed) * 3);
        _c.multiplyScalar(0.78 + 0.34 * band);
      }
      add(up, uc, x, y, z, _c);
    }
  }
  for (let k = 0; k < NK; k++) {
    const a0 = k * S, a1 = (k + 1) * S;
    for (let j = 0; j < S; j++) { const j1 = (j + 1) % S; ui.push(a0 + j, a1 + j, a1 + j1, a0 + j, a1 + j1, a0 + j1); }
  }
  const ug = new THREE.BufferGeometry();
  ug.setAttribute('position', new THREE.Float32BufferAttribute(up, 3));
  ug.setAttribute('color', new THREE.Float32BufferAttribute(uc, 3));
  ug.setIndex(ui); ug.computeVertexNormals();
  const under = new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true, side: THREE.DoubleSide }));

  const tipY = Math.min(...up.filter((_, i) => i % 3 === 1));
  /** a point on the hanging rock: ring k (2..NK-1), random angle */
  const underPoint = (R, kMin = 3, kMax = NK - 2) => {
    const k = R.int(kMin, kMax), j = R.int(0, S - 1), i = (k * S + j) * 3;
    return { p: new THREE.Vector3(up[i], up[i + 1], up[i + 2]), a: j / S * TAU, t: (k - 1) / (NK - 1) };
  };
  /** a point on the top surface within fraction fMax of the edge */
  const topPoint = (R, fMax = 0.85, fMin = 0) => {
    const a = R() * TAU, f = Math.sqrt(fMin * fMin + R() * (fMax * fMax - fMin * fMin));
    const r = f * edgeAt(a), x = Math.cos(a) * r, z = Math.sin(a) * r;
    return new THREE.Vector3(x, H(x, z, f, a), z);
  };
  const surfaceAt = (x, z) => { const a = Math.atan2(z, x), f = Math.hypot(x, z) / edgeAt(a); return H(x, z, Math.min(1, f), a); };
  const rimPoint = a => { const e = edgeAt(a); return new THREE.Vector3(Math.cos(a) * e, H(Math.cos(a) * e, Math.sin(a) * e, 1, a), Math.sin(a) * e); };
  return { top, under, tipY, underPoint, topPoint, surfaceAt, rimPoint, edgeAt };
}

// ---------------------------------------------------------------- props
const solid = (parts, { flat = true, rough = 0.9, emissive = null, side = THREE.FrontSide } = {}) => {
  const m = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, flatShading: flat, side }));
  if (emissive) { m.material.emissive = col(emissive); m.material.emissiveIntensity = 1; }
  return m;
};

function hangingRoots(body, R, n, color) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const { p } = body.underPoint(R, 1, 3);
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    const len = R.range(0.25, 0.6), pts = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      pts.push(p.clone().addScaledVector(out, 0.04 * Math.sin(t * 3) + t * 0.05).add(new THREE.Vector3(Math.sin(t * 5 + i) * 0.03, -t * len, Math.cos(t * 4 + i) * 0.03)));
    }
    parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.012 * R.range(0.7, 1.3), 4), color });
  }
  return solid(parts, { flat: false });
}

function debris(R, n, colors, spread = 1.6) {
  const g = new THREE.Group();
  const items = [];
  for (let i = 0; i < n; i++) {
    const s = R.range(0.035, 0.085);
    const m = solid([{ geo: new THREE.DodecahedronGeometry(1, 0), color: R.pick(colors), matrix: M.s(s, s * R.range(0.7, 1.4), s) }]);
    const a = R() * TAU, d = R.range(1.15, spread);
    const base = new THREE.Vector3(Math.cos(a) * d, R.range(-1.1, -0.2), Math.sin(a) * d);
    m.position.copy(base); m.rotation.set(R() * 3, R() * 3, R() * 3);
    g.add(m); items.push({ m, base, ph: R() * TAU, sp: R.range(0.3, 0.6) });
  }
  g.userData.tick = t => { for (const it of items) { it.m.position.y = it.base.y + Math.sin(t * it.sp + it.ph) * 0.06; it.m.rotation.y += 0.002; } };
  return g;
}

function blobCanopy(R, center, count, size, colors) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const s = size * R.range(0.6, 1.05);
    const off = new THREE.Vector3(R.gauss() * size * 1.1, R.gauss() * size * 0.55, R.gauss() * size * 1.1);
    parts.push({ geo: new THREE.IcosahedronGeometry(1, 1), color: R.pick(colors), matrix: M.chain(M.t(center.x + off.x, center.y + off.y, center.z + off.z), M.s(s, s * 0.82, s)) });
  }
  return parts;
}

function trunk(base, h, r0, lean, color) {
  const parts = [];
  const segs = 4;
  let p = base.clone(), dir = new THREE.Vector3(lean.x, 1, lean.z).normalize();
  for (let i = 0; i < segs; i++) {
    const len = h / segs, rA = r0 * (1 - i / segs * 0.6), rB = r0 * (1 - (i + 1) / segs * 0.6);
    const g = new THREE.CylinderGeometry(rB, rA, len * 1.08, 7);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mid = p.clone().addScaledVector(dir, len / 2);
    parts.push({ geo: g, color, matrix: new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)) });
    p.addScaledVector(dir, len);
    dir.x += (i % 2 ? -1 : 1) * lean.x * 0.6; dir.normalize();
  }
  return { parts, tip: p };
}

function grassField(body, R, count, colors, hRange = [0.05, 0.11], fMax = 0.97, avoid = null) {
  const pos = [], cl = [];
  const lo = col(colors[0]), hi = col(colors[1]);
  for (let i = 0; i < count; i++) {
    const p = body.topPoint(R, fMax);
    if (avoid?.(p)) continue;
    const h = R.range(...hRange), w = 0.012, a = R() * TAU, lean = R.range(-0.4, 0.4);
    const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    pos.push(p.x - dx, p.y, p.z - dz, p.x + dx, p.y, p.z + dz, p.x + Math.cos(a + 1.57) * lean * h * 0.4, p.y + h, p.z + Math.sin(a + 1.57) * lean * h * 0.4);
    const v = R.range(0.8, 1.15);
    cl.push(lo.r * v, lo.g * v, lo.b * v, lo.r * v, lo.g * v, lo.b * v, hi.r * v, hi.g * v, hi.b * v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  // normals of flat blades flicker; light them as if they faced the sky
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return m;
}

function dots(body, R, count, colors, size, fMax = 0.92, lift = 0.02, avoid = null, basic = true) {
  const geo = new THREE.IcosahedronGeometry(size, 0);
  const mat = basic ? new THREE.MeshBasicMaterial({ color: '#ffffff' }) : new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  const m = new THREE.InstancedMesh(geo, mat, count);
  const mx = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const p = body.topPoint(R, fMax);
    if (avoid?.(p)) continue;
    const s = R.range(0.7, 1.3);
    mx.compose(p.add(new THREE.Vector3(0, lift * R.range(0.6, 1.6), 0)), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    m.setMatrixAt(n, mx); m.setColorAt(n, _c.set(R.pick(colors))); n++;
  }
  m.count = n;
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  return m;
}

function motes(opts) { const m = createMotes(opts); m.frustumCulled = false; return m; }

// ---------------------------------------------------------------- the five islands
const BUILDERS = {
  'deep-blue'(isl, R, q) {
    const notchA = 0.35;
    const body = islandBody({
      seed: 4, depth: 1.25, soil: 0.08, rock: ['#2c5a6a', '#1b3a4d', '#0c1b2b'], soilColor: '#5d6f6a',
      height: (x, z, f, a) => {
        const r = Math.hypot(x, z);
        const notch = Math.exp(-Math.pow(angDist(a, notchA) / 0.22, 2)) * smooth(0.5, 0.7, f);
        const rim = 0.12 + 0.05 * fbm2(x * 3, z * 3, 2, 9);
        const basin = r < 0.5 ? -0.03 : r < 0.74 ? -0.03 + (rim + 0.03) * smooth(0.5, 0.74, r) : rim - (r - 0.74) * 0.2;
        return basin * (1 - notch) + (-0.03 - f * 0.02) * notch;
      },
      top: (x, z, f, c) => {
        const r = Math.hypot(x, z);
        c.set('#3f7f86').lerp(col('#c9c3a6'), smooth(0.55, 0.75, r) * 0.6).lerp(col('#5d6f6a'), smooth(0.8, 1, f));
        return c.multiplyScalar(0.9 + 0.2 * fbm2(x * 5, z * 5, 2, 3));
      },
    });
    isl.add(body.top, body.under);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.66, 48), waterMaterial({ deep: '#0b6d86', shallow: '#3fd7e0', glint: '#d4ffff', uTime: isl.uTime }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.0; isl.add(pool); isl.glows.push(pool.material);
    // channel + waterfall over the notch
    const lip = body.rimPoint(notchA); lip.y = -0.035;
    const out = new THREE.Vector3(Math.cos(notchA), 0, Math.sin(notchA));
    const chan = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; chan.push(out.clone().multiplyScalar(0.5 + t * (lip.length() - 0.5)).setY(0.005 - t * 0.04)); }
    const stream = new THREE.Mesh(ribbon(chan, 0.2, new THREE.Vector3(0, 1, 0)), waterMaterial({ deep: '#0b6d86', shallow: '#56e6ec', glint: '#e6ffff', flow: 1, uTime: isl.uTime }));
    isl.add(stream);
    isl.add(waterfall(isl, lip, out, 2.0, 0.18, '#3fd8e6', '#e8ffff'));
    // coral around the shore
    isl.add(dots(body, R, q(70, 24), ['#ff7fc8', '#7ff6ff', '#b98bff', '#ffd1f0'], 0.032, 0.84, 0.02, p => Math.hypot(p.x, p.z) < 0.62));
    // crystals glowing out of the rock
    const parts = [];
    for (let i = 0; i < 16; i++) {
      const { p } = body.underPoint(R, 2, 8);
      const dir = new THREE.Vector3(p.x, -0.5, p.z).normalize();
      const len = R.range(0.08, 0.2);
      parts.push({ geo: new THREE.OctahedronGeometry(1, 0), color: R.pick(['#1fe4ff', '#45c8ff', '#8f6bff']), matrix: new THREE.Matrix4().compose(p.clone().addScaledVector(dir, len * 0.25), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(len * 0.22, len, len * 0.22)) });
    }
    const crystals = new THREE.Mesh(mergeParts(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
    isl.add(crystals);
    // jellyfish drifting in the air above the pool
    const jellies = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const c = i % 2 ? '#ffb0e6' : '#a6f6ff';
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 8, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
      g.add(bell);
      bell.material.opacity = 0.55; bell.scale.y = 0.75;
      const tparts = [];
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; tparts.push(new THREE.Vector3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04), new THREE.Vector3(Math.cos(a) * 0.03 + Math.sin(k) * 0.02, -0.18 - k % 2 * 0.05, Math.sin(a) * 0.03)); }
      const tent = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tparts), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.45 }));
      g.add(tent);
      const glow = glowSprite(c, 0.55, 0.65); g.add(glow);
      isl.add(g);
      jellies.push({ g, ph: i * 1.7, r: 0.25 + i * 0.12, h: 0.55 + i * 0.22 });
    }
    isl.tick.push(t => { for (const j of jellies) { j.g.position.set(Math.cos(t * 0.12 + j.ph) * j.r, j.h + Math.sin(t * 0.7 + j.ph) * 0.08, Math.sin(t * 0.12 + j.ph) * j.r); j.g.scale.y = 1 + Math.sin(t * 2.2 + j.ph) * 0.12; } });
    isl.add(motes({ count: q(60, 20), box: [[-0.6, 0, -0.6], [0.6, 1.8, 0.6]], colors: ['#bffaff', '#7ff6ff'], size: [0.06, 0.16], rise: 0.12, sway: 0.08, twinkle: 0.6, sizeAtten: 260 }));
    isl.add(debris(R, 4, ['#2c5a6a', '#1b3a4d']));
    isl.light = { color: '#7ff0ff', y: 0.6 };
  },

  'butterfly-garden'(isl, R, q) {
    const body = islandBody({
      seed: 9, depth: 1.15, soil: 0.1, rock: ['#7a5a3c', '#5a4030', '#2f2320'], soilColor: '#5a4230',
      height: (x, z, f) => 0.1 * (1 - f * f) + 0.05 * fbm2(x * 2, z * 2, 3, 2),
      top: (x, z, f, c) => c.set('#6f8f3a').lerp(col('#b8b452'), 0.5 + 0.5 * fbm2(x * 3, z * 3, 3, 4)).multiplyScalar(0.92 + 0.12 * fbm2(x * 9, z * 9, 2, 5)),
    });
    isl.add(body.top, body.under);
    const treeAt = new THREE.Vector3(-0.32, 0, -0.18); treeAt.y = body.surfaceAt(treeAt.x, treeAt.z);
    const tr = trunk(treeAt, 0.62, 0.05, new THREE.Vector3(0.12, 0, 0.05), '#4a3a2a');
    const tree = solid([...tr.parts, ...blobCanopy(R, tr.tip.clone().add(new THREE.Vector3(0, 0.08, 0)), 9, 0.24, ['#7f9a3a', '#9fb04a', '#c9b45a', '#6e8a35'])]);
    isl.add(tree);
    isl.add(grassField(body, R, q(900, 300), ['#4d6a2a', '#c4c66a']));
    isl.add(dots(body, R, q(190, 70), ['#fff3f3', '#f3a3c0', '#c7a6e8', '#ffd27a', '#ffffff'], 0.022, 0.93, 0.08));
    isl.add(hangingRoots(body, R, 14, '#3a2c22'));
    // butterflies circling the tree
    const wing = new THREE.ShapeGeometry(new THREE.Shape().moveTo(0, 0).bezierCurveTo(0.05, 0.06, 0.11, 0.05, 0.1, 0).bezierCurveTo(0.1, -0.05, 0.04, -0.05, 0, 0));
    const flies = [];
    const palette = ['#ff9f43', '#8fd3ff', '#fff3a0', '#ffffff', '#f6a8d8', '#ffc36b'];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: palette[i % palette.length], side: THREE.DoubleSide });
      const L = new THREE.Mesh(wing, m), Rr = new THREE.Mesh(wing, m);
      Rr.scale.x = -1;
      const lw = new THREE.Group(), rw = new THREE.Group(); lw.add(L); rw.add(Rr);
      g.add(lw, rw); g.scale.setScalar(0.9);
      isl.add(g);
      flies.push({ g, lw, rw, ph: R() * TAU, r: R.range(0.3, 0.9), h: R.range(0.25, 0.9), sp: R.range(0.25, 0.5) * R.sign() });
    }
    isl.tick.push(t => {
      for (const f of flies) {
        const a = t * f.sp + f.ph;
        f.g.position.set(treeAt.x + 0.2 + Math.cos(a) * f.r, f.h + Math.sin(t * 1.3 + f.ph) * 0.08, treeAt.z + 0.1 + Math.sin(a) * f.r * 0.8);
        f.g.rotation.y = -a + (f.sp > 0 ? 0 : Math.PI);
        const flap = Math.sin(t * 14 + f.ph) * 1.1;
        f.lw.rotation.y = flap; f.rw.rotation.y = -flap;
      }
    });
    isl.add(motes({ count: q(50, 18), box: [[-1, 0.05, -1], [1, 1.3, 1]], colors: ['#ffe39a', '#fff1c0'], size: [0.06, 0.14], rise: 0.04, sway: 0.15, twinkle: 1, sizeAtten: 260 }));
    isl.add(debris(R, 4, ['#7a5a3c', '#5a4030']));
    isl.light = { color: '#ffd59a', y: 0.8 };
  },

  'sky-of-lanterns'(isl, R, q) {
    const body = islandBody({
      seed: 17, depth: 1.35, soil: 0.08, rock: ['#4a4670', '#2c2a4c', '#14142a'], soilColor: '#2c2a3c',
      height: (x, z, f) => 0.16 * (1 - f * f) + 0.06 * fbm2(x * 2.4, z * 2.4, 3, 8),
      top: (x, z, f, c) => c.set('#2b3c46').lerp(col('#46565c'), 0.5 + 0.5 * fbm2(x * 3, z * 3, 3, 6)),
    });
    isl.add(body.top, body.under);
    isl.add(grassField(body, R, q(500, 160), ['#1e2a34', '#5a6a6a'], [0.04, 0.08]));
    // standing stones in a loose ring
    const stones = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + 0.3, r = 0.58, x = Math.cos(a) * r, z = Math.sin(a) * r, h = R.range(0.1, 0.2);
      stones.push({ geo: new THREE.BoxGeometry(0.06, h, 0.05), color: '#6a6a80', matrix: M.chain(M.t(x, body.surfaceAt(x, z) + h * 0.45, z), M.r(R.range(-0.1, 0.1), a, R.range(-0.1, 0.1))) });
    }
    isl.add(solid(stones));
    // a resting lantern at the centre
    const home = lanternMesh('#ffcf8a');
    home.position.set(0, body.surfaceAt(0, 0) + 0.06, 0.05); isl.add(home);
    const homeGlow = glowSprite('#ffb06a', 0.9, 0.7); homeGlow.position.copy(home.position); isl.add(homeGlow);
    // lanterns rising out of the island, forever
    const N = q(34, 14);
    const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.032, 0.085, 8), new THREE.MeshBasicMaterial({ color: '#ffd59a' }), N);
    inst.frustumCulled = false;
    const hpos = new Float32Array(N * 3), hcol = new Float32Array(N * 3);
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hpos, 3)); hg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
    const halos = new THREE.Points(hg, new THREE.PointsMaterial({ map: softTexture(), size: 1.4, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halos.frustumCulled = false;
    isl.add(inst, halos);
    const L = [];
    for (let i = 0; i < N; i++) { const p = body.topPoint(R, 0.7); L.push({ x: p.x, z: p.z, y0: p.y, age: R() * 14, life: R.range(11, 16), sp: R.range(0.22, 0.34), ph: R() * TAU }); }
    const mx = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), hc = col('#ff9a45');
    let last = 0;
    isl.tick.push(t => {
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
      L.forEach((l, i) => {
        l.age += dt;
        if (l.age > l.life) { const p = body.topPoint(R, 0.7); l.x = p.x; l.z = p.z; l.y0 = p.y; l.age = 0; }
        const k = l.age / l.life;
        const y = l.y0 + 0.05 + l.age * l.sp * 0.75;
        const x = l.x + Math.sin(l.age * 0.5 + l.ph) * 0.12 * k * 3, z = l.z + Math.cos(l.age * 0.4 + l.ph) * 0.1 * k * 3;
        const fade = smooth(0, 0.08, k) * (1 - smooth(0.6, 1, k));
        sc.setScalar(0.2 + 0.8 * fade);
        mx.compose(_v.set(x, y, z), qq, sc); inst.setMatrixAt(i, mx);
        hpos[i * 3] = x; hpos[i * 3 + 1] = y; hpos[i * 3 + 2] = z;
        hcol[i * 3] = hc.r * fade; hcol[i * 3 + 1] = hc.g * fade; hcol[i * 3 + 2] = hc.b * fade;
      });
      inst.instanceMatrix.needsUpdate = true; hg.attributes.position.needsUpdate = true; hg.attributes.color.needsUpdate = true;
    });
    isl.add(debris(R, 5, ['#4a4670', '#2c2a4c']));
    isl.light = { color: '#ffb46a', y: 0.5 };
  },

  'river-of-memories'(isl, R, q) {
    const fallA = 0.3;
    const body = islandBody({
      seed: 23, depth: 1.2, soil: 0.09, rock: ['#8d7f86', '#5e5260', '#2e2533'], soilColor: '#5c4a48',
      height: (x, z, f, a) => {
        const notch = Math.exp(-Math.pow(angDist(a, fallA) / 0.2, 2)) * smooth(0.6, 0.95, f);
        return (0.12 * (1 - f * f) + 0.04 * fbm2(x * 2.4, z * 2.4, 3, 12)) * (1 - notch * 0.7);
      },
      top: (x, z, f, c) => {
        c.set('#6f8c54').lerp(col('#97a865'), 0.5 + 0.5 * fbm2(x * 3, z * 3, 3, 14));
        const petals = smooth(0.25, 0.6, fbm2(x * 4 + 3, z * 4, 3, 21));
        return c.lerp(col('#f0bccb'), petals * 0.75);
      },
    });
    isl.add(body.top, body.under);
    // a stream winding from a spring near the tree to the edge, then falling
    const lip = body.rimPoint(fallA);
    const ctrl = [new THREE.Vector3(-0.45, 0, -0.35), new THREE.Vector3(-0.1, 0, -0.15), new THREE.Vector3(0.05, 0, 0.3), lip.clone().multiplyScalar(0.8), lip.clone()];
    const curve = new THREE.CatmullRomCurve3(ctrl);
    const pts = curve.getPoints(40).map(p => { p.y = body.surfaceAt(p.x, p.z) + 0.012; return p; });
    pts[pts.length - 1].y = lip.y + 0.005;
    const stream = new THREE.Mesh(ribbon(pts, 0.14, new THREE.Vector3(0, 1, 0), t => 0.5 + 0.5 * Math.min(1, t * 3)), waterMaterial({ deep: '#7f86b8', shallow: '#ffd6e2', glint: '#ffffff', flow: 1, opacity: 0.95, uTime: isl.uTime }));
    stream.renderOrder = 2;
    isl.add(stream); isl.glows.push(stream.material);
    const out = new THREE.Vector3(Math.cos(fallA), 0, Math.sin(fallA));
    isl.add(waterfall(isl, lip, out, 1.9, 0.13, '#d8a8d8', '#fff0f6'));
    // cherry tree
    const treeAt = new THREE.Vector3(-0.42, 0, -0.5); treeAt.y = body.surfaceAt(treeAt.x, treeAt.z);
    const tr = trunk(treeAt, 0.55, 0.05, new THREE.Vector3(0.18, 0, 0.1), '#3e2c30');
    isl.add(solid([...tr.parts, ...blobCanopy(R, tr.tip.clone().add(new THREE.Vector3(0.04, 0.05, 0.04)), 11, 0.24, ['#f5b6c9', '#f9cfdc', '#ee9fb8', '#ffe1ea'])]));
    const near = p => curve.getPoints(20).some(c => Math.hypot(c.x - p.x, c.z - p.z) < 0.11);
    isl.add(grassField(body, R, q(650, 220), ['#45603a', '#a9bd78'], [0.04, 0.09], 0.96, near));
    isl.add(dots(body, R, q(90, 30), ['#ffe3ec', '#f6b2c8', '#ffffff'], 0.018, 0.9, 0.04, near));
    isl.add(hangingRoots(body, R, 10, '#3a2a2c'));
    isl.add(motes({ count: q(70, 24), box: [[-1, -0.3, -1], [1, 1.4, 1]], colors: ['#ffd1de', '#ffe6ee', '#f6b2c8'], size: [0.06, 0.12], rise: -0.08, sway: 0.2, twinkle: 0.2, sizeAtten: 260, blending: THREE.NormalBlending }));
    isl.add(debris(R, 4, ['#8d7f86', '#5e5260']));
    isl.light = { color: '#ffc6d6', y: 0.7 };
  },

  'quiet-winter'(isl, R, q) {
    const body = islandBody({
      seed: 31, depth: 1.3, soil: 0.07, rock: ['#7d8aa8', '#4b5674', '#232a44'], soilColor: '#c9d4ea',
      height: (x, z, f) => 0.14 * (1 - f * f) + 0.05 * fbm2(x * 2, z * 2, 3, 30),
      top: (x, z, f, c) => c.set('#dfe7f6').lerp(col('#a9b9da'), 0.5 + 0.5 * fbm2(x * 3, z * 3, 3, 31)),
    });
    body.top.material.roughness = 0.7;
    isl.add(body.top, body.under);
    // cabin
    const cab = new THREE.Vector3(0.12, 0, -0.18); cab.y = body.surfaceAt(cab.x, cab.z);
    const cabin = solid([
      { geo: new THREE.BoxGeometry(0.26, 0.16, 0.2), color: '#4a3a34', matrix: M.t(cab.x, cab.y + 0.08, cab.z) },
      { geo: new THREE.ConeGeometry(0.2, 0.13, 4, 1), color: '#eef3fc', matrix: M.chain(M.t(cab.x, cab.y + 0.22, cab.z), M.r(0, Math.PI / 4, 0), M.s(1, 1, 0.78)) },
      { geo: new THREE.BoxGeometry(0.03, 0.08, 0.03), color: '#3a302c', matrix: M.t(cab.x + 0.07, cab.y + 0.27, cab.z - 0.03) },
    ]);
    isl.add(cabin);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.045), new THREE.MeshBasicMaterial({ color: '#ffd08a' }));
    win.position.set(cab.x + 0.04, cab.y + 0.085, cab.z + 0.101); isl.add(win);
    const win2 = win.clone(); win2.position.x = cab.x - 0.06; isl.add(win2);
    const warm = glowSprite('#ffb86a', 0.6, 0.7); warm.position.set(cab.x, cab.y + 0.09, cab.z + 0.13); isl.add(warm);
    // pines with snow on their shoulders
    const parts = [];
    for (let i = 0; i < 13; i++) {
      const p = body.topPoint(R, 0.88);
      if (Math.hypot(p.x - cab.x, p.z - cab.z) < 0.28) continue;
      const s = R.range(0.7, 1.25);
      parts.push({ geo: new THREE.CylinderGeometry(0.012, 0.018, 0.08, 5), color: '#3a2c26', matrix: M.chain(M.t(p.x, p.y + 0.04 * s, p.z), M.s(s)) });
      for (let k = 0; k < 3; k++) {
        const y = p.y + (0.08 + k * 0.08) * s, r = (0.11 - k * 0.028) * s, h = 0.14 * s;
        parts.push({ geo: new THREE.ConeGeometry(r, h, 7), color: k % 2 ? '#22413a' : '#1c3632', matrix: M.t(p.x, y + h / 2, p.z) });
        parts.push({ geo: new THREE.ConeGeometry(r * 0.72, h * 0.42, 7), color: '#eef3fc', matrix: M.t(p.x, y + h * 0.78, p.z) });
      }
    }
    isl.add(solid(parts));
    // icicles under the rim
    const ice = [];
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU, e = body.edgeAt(a) * 0.97, len = R.range(0.06, 0.22);
      const x = Math.cos(a) * e, z = Math.sin(a) * e, y = body.surfaceAt(x * 0.99, z * 0.99) - 0.07;
      ice.push({ geo: new THREE.ConeGeometry(0.014, len, 5), color: R.pick(['#cfe6ff', '#e8f4ff', '#a9cff5']), matrix: M.chain(M.t(x, y - len / 2, z), M.r(Math.PI, 0, 0)) });
    }
    const icicles = solid(ice, { rough: 0.2, emissive: '#2a3a5a' });
    isl.add(icicles);
    isl.add(motes({ count: q(140, 50), box: [[-1.3, -1.6, -1.3], [1.3, 1.6, 1.3]], colors: ['#ffffff', '#e4eeff'], size: [0.05, 0.12], rise: -0.12, sway: 0.15, twinkle: 0.2, sizeAtten: 260, blending: THREE.NormalBlending }));
    isl.add(debris(R, 4, ['#7d8aa8', '#4b5674']));
    isl.light = { color: '#cfe0ff', y: 0.8 };
  },
};

function lanternMesh(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.1, 8), new THREE.MeshBasicMaterial({ color }));
  g.add(body);
  return g;
}

function waterfall(isl, lip, out, len, width, color, foam) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(lip.clone().addScaledVector(out, 0.03 + 0.2 * Math.sqrt(t) + t * 0.08).add(new THREE.Vector3(0, -t * len, 0)));
  }
  const mat = fallMaterial({ color, foam, uTime: isl.uTime });
  const m = new THREE.Mesh(ribbon(pts, width, out, t => 1 + t * 0.9), mat);
  m.renderOrder = 3;
  isl.glows.push(mat);
  const mist = glowSprite(foam, 0.9, 0.35); mist.position.copy(pts[9]); isl.add(mist);
  return m;
}

/**
 * Build the island for a world id. Returns an Object3D with:
 *   userData: { id, tick(t), hit (Mesh for raycasts), tipY, glows (materials with uBoost) }
 */
export function createIsland(id, { uTime, density = 1 }) {
  const root = new THREE.Group();
  const content = new THREE.Group();
  root.add(content);
  const isl = {
    uTime, tick: [], glows: [], light: null,
    add: (...o) => content.add(...o),
  };
  const R = rng(id.length * 131 + id.charCodeAt(0));
  const q = (n, min = 1) => Math.max(min, Math.round(n * density));
  BUILDERS[id](isl, R, q);
  content.traverse(o => { if (o.userData.tick) isl.tick.push(o.userData.tick); });
  const updaters = [];
  content.traverse(o => { if (o.userData.update) updaters.push(o.userData.update); });

  // glow beneath and above, for bloom and a sense of light
  const halo = glowSprite(isl.light.color, 3.2, 0.1); halo.position.y = 0.2; content.add(halo);

  const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.45, 2.9, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = -0.4; root.add(hit);

  root.userData = {
    id, hit, content, halo, light: isl.light, glows: isl.glows,
    tick: t => { for (const f of isl.tick) f(t); for (const u of updaters) u(t); },
  };
  return root;
}
