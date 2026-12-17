// Butterflies: painted wing atlas, instanced flapping shader, and a behaviour
// simulation (wander, hover, land, bask, take off, court, flee, escort).
import * as THREE from 'three';
import { rng, TAU, damp, clamp } from '../../utils/AnimationUtils.js';
import { CHUNK_END } from '../../effects/common.js';
import { windOffsetCPU } from '../../effects/vegetation.js';

export const ATLAS_COLS = 4, ATLAS_ROWS = 2;
export const HERO_CELL = 7;

// ---------- Wing atlas ----------
function wingPaths(g, s) {
  // body at x=0, head at top (y=0). One forewing + one hindwing.
  const fore = new Path2D();
  fore.moveTo(0.02 * s, 0.46 * s);
  fore.bezierCurveTo(0.1 * s, 0.18 * s, 0.55 * s, 0.02 * s, 0.94 * s, 0.07 * s);
  fore.bezierCurveTo(0.99 * s, 0.2 * s, 0.86 * s, 0.4 * s, 0.7 * s, 0.5 * s);
  fore.bezierCurveTo(0.5 * s, 0.56 * s, 0.2 * s, 0.53 * s, 0.02 * s, 0.52 * s);
  fore.closePath();
  const hind = new Path2D();
  hind.moveTo(0.02 * s, 0.5 * s);
  hind.bezierCurveTo(0.3 * s, 0.48 * s, 0.7 * s, 0.52 * s, 0.74 * s, 0.68 * s);
  hind.bezierCurveTo(0.78 * s, 0.86 * s, 0.5 * s, 0.97 * s, 0.33 * s, 0.94 * s);
  hind.bezierCurveTo(0.16 * s, 0.9 * s, 0.05 * s, 0.75 * s, 0.02 * s, 0.6 * s);
  hind.closePath();
  return { fore, hind };
}

function veins(g, s, color, width) {
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
  const rays = [[0.92, 0.08], [0.8, 0.2], [0.72, 0.34], [0.6, 0.46], [0.7, 0.7], [0.6, 0.85], [0.4, 0.92], [0.25, 0.86]];
  for (const [x, y] of rays) {
    g.beginPath(); g.moveTo(0.02 * s, 0.5 * s);
    g.quadraticCurveTo((x * 0.5) * s, (0.5 + (y - 0.5) * 0.4) * s, x * s, y * s); g.stroke();
  }
}

function paintCell(g, s, kind) {
  const { fore, hind } = wingPaths(g, s);
  const both = new Path2D(); both.addPath(fore); both.addPath(hind);
  g.save();
  g.clip(both);
  const R = rng(kind * 13 + 1);
  const radial = (stops, cx = 0.05, cy = 0.5, r = 0.95) => {
    const gr = g.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, r * s);
    stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  };
  const border = (color, w, dots = null) => {
    g.lineWidth = w; g.strokeStyle = color; g.stroke(fore); g.stroke(hind);
    if (dots) {
      g.fillStyle = dots;
      for (let i = 0; i < 26; i++) {
        const t = i / 26;
        const x = (0.5 + 0.45 * Math.cos(-1.4 + t * 2.6)) * s, y = (0.5 + 0.47 * Math.sin(-1.4 + t * 2.6)) * s;
        if (g.isPointInPath(both, x, y)) { g.beginPath(); g.arc(x, y, s * 0.008 + R() * s * 0.006, 0, TAU); g.fill(); }
      }
    }
  };
  switch (kind) {
    case 0: // monarch-like amber
      radial([[0, '#ffb24a'], [0.6, '#f08a24'], [1, '#c45a12']]);
      veins(g, s, 'rgba(25,14,8,0.9)', s * 0.016);
      border('#1c120c', s * 0.07, 'rgba(255,250,235,0.95)');
      break;
    case 1: // morpho blue
      radial([[0, '#9fe6ff'], [0.35, '#3eb2ff'], [0.75, '#1b55d6'], [1, '#0b1f5a']]);
      veins(g, s, 'rgba(10,30,80,0.35)', s * 0.008);
      border('#0b1230', s * 0.08);
      break;
    case 2: // brimstone lemon
      radial([[0, '#f7f9c0'], [0.6, '#fff09a'], [1, '#e8d670']]);
      veins(g, s, 'rgba(150,140,60,0.35)', s * 0.006);
      g.fillStyle = '#f0903a'; g.beginPath(); g.arc(0.5 * s, 0.3 * s, s * 0.018, 0, TAU); g.arc(0.45 * s, 0.75 * s, s * 0.016, 0, TAU); g.fill();
      break;
    case 3: // cream white with grey tips
      radial([[0, '#ffffff'], [0.7, '#f6f1e6'], [1, '#d8d2c8']]);
      g.fillStyle = 'rgba(60,60,70,0.85)'; g.beginPath(); g.ellipse(0.88 * s, 0.1 * s, 0.16 * s, 0.1 * s, -0.4, 0, TAU); g.fill();
      g.beginPath(); g.arc(0.5 * s, 0.32 * s, 0.03 * s, 0, TAU); g.fill();
      veins(g, s, 'rgba(120,120,130,0.25)', s * 0.006);
      break;
    case 4: // rose-lilac
      radial([[0, '#fde3f0'], [0.45, '#f6aed0'], [0.85, '#c79cf2'], [1, '#8f72c8']]);
      veins(g, s, 'rgba(120,70,140,0.35)', s * 0.008);
      border('rgba(255,255,255,0.65)', s * 0.03);
      break;
    case 5: // swallowtail cream with black bands
      radial([[0, '#fff6cf'], [1, '#f1df9c']]);
      g.strokeStyle = '#1a1510'; g.lineWidth = s * 0.05;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo((0.15 + i * 0.16) * s, 0.02 * s); g.lineTo((0.05 + i * 0.12) * s, 0.55 * s); g.stroke(); }
      border('#1a1510', s * 0.09, '#fff4c8');
      g.fillStyle = '#ff8a3c'; g.beginPath(); g.arc(0.2 * s, 0.88 * s, s * 0.03, 0, TAU); g.fill();
      g.fillStyle = '#5aa8ff'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc((0.38 + i * 0.12) * s, (0.86 - i * 0.06) * s, s * 0.02, 0, TAU); g.fill(); }
      break;
    case 6: { // peacock eyes
      radial([[0, '#d65a3a'], [0.7, '#a5302a'], [1, '#5a1a1a']]);
      const eye = (x, y, r) => { [['#1a1a2a', 1], ['#3d7bd6', 0.78], ['#f3e3a0', 0.55], ['#1a1a2a', 0.38]].forEach(([c, k]) => { g.fillStyle = c; g.beginPath(); g.arc(x * s, y * s, r * k * s, 0, TAU); g.fill(); }); };
      eye(0.72, 0.18, 0.12); eye(0.45, 0.78, 0.1);
      border('#3a1a14', s * 0.05);
      break;
    }
    case 7: // the released butterfly: luminous pearl, rose and gold
      radial([[0, '#fffaf0'], [0.35, '#ffe7c4'], [0.7, '#ffc2cf'], [1, '#f39fb9']]);
      veins(g, s, 'rgba(255,214,140,0.95)', s * 0.012);
      border('rgba(255,236,200,0.95)', s * 0.035, 'rgba(255,255,255,1)');
      break;
    default: break;
  }
  // soft shading towards the body
  const sh = g.createLinearGradient(0, 0, s * 0.35, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, 0, s, s);
  g.restore();
}

let atlasCanvas = null;
export function wingAtlas() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s * ATLAS_COLS; c.height = s * ATLAS_ROWS;
  const g = c.getContext('2d');
  for (let k = 0; k < ATLAS_COLS * ATLAS_ROWS; k++) {
    g.save(); g.translate((k % ATLAS_COLS) * s, Math.floor(k / ATLAS_COLS) * s);
    paintCell(g, s, k);
    g.restore();
  }
  atlasCanvas = c;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  return tex;
}

/** Canvas of the hero butterfly seen from above (both wings), for particle targets. */
export function heroSilhouette() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s * 2; c.height = s;
  const g = c.getContext('2d');
  const sx = (HERO_CELL % ATLAS_COLS) * s, sy = Math.floor(HERO_CELL / ATLAS_COLS) * s;
  g.drawImage(atlasCanvas, sx, sy, s, s, s, 0, s, s);
  g.save(); g.translate(s, 0); g.scale(-1, 1); g.drawImage(atlasCanvas, sx, sy, s, s, 0, 0, s, s); g.restore();
  return c;
}

// ---------- Geometry ----------
export function butterflyGeometry() {
  const wing = (side) => {
    const g = new THREE.PlaneGeometry(1, 1, 3, 3);
    g.rotateX(Math.PI / 2); // into XZ plane, v=1 -> +z (head)
    g.translate(0.5, 0, 0);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i);
      // slight natural camber
      P.setY(i, Math.sin(x * Math.PI) * 0.03 - x * z * 0.04);
      if (side < 0) P.setX(i, -x);
    }
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    return g;
  };
  const parts = [wing(1), wing(-1)];
  const body = new THREE.CapsuleGeometry(0.035, 0.6, 3, 6);
  body.rotateX(Math.PI / 2); body.translate(0, -0.01, -0.02);
  parts.push(body);
  const sides = [1, -1, 0];
  const pos = [], nor = [], uv = [], side = [];
  parts.forEach((g, k) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const P = ng.attributes.position, N = ng.attributes.normal, U = ng.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U.getX(i), U.getY(i));
      side.push(sides[k]);
    }
    g.dispose(); if (ng !== g) ng.dispose();
  });
  // antennae as two thin quads
  const ant = [[0.0, 0.0, 0.32], [0.1, 0.06, 0.62], [0.11, 0.06, 0.62], [0.01, 0.0, 0.32]];
  for (const sg of [1, -1]) {
    const q = ant.map(([x, y, z]) => [x * sg, y, z]);
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); nor.push(0, 1, 0); uv.push(0, 0); side.push(0); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  return geo;
}

export function butterflyMaterial(atlas, { sunDir, sunColor = '#ffd9a8', ambient = '#8a7a9a' }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, transparent: false,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uAtlas: { value: atlas }, uGrid: { value: new THREE.Vector2(ATLAS_COLS, ATLAS_ROWS) },
      uSun: { value: sunDir.clone().normalize() }, uSunColor: { value: new THREE.Color(sunColor) }, uAmbient: { value: new THREE.Color(ambient) },
      uOpacity: { value: 1 }, uGlowColor: { value: new THREE.Color('#ffd7a8') },
    },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute float aSide; attribute float aFlap; attribute float aCell; attribute float aGlow;
      uniform vec2 uGrid;
      varying vec2 vUv; varying float vSide; varying vec3 vN; varying vec3 vW; varying float vGlow;
      void main(){
        vec3 p = position; vec3 n = normal;
        if (aSide != 0.0) {
          // hindwing lags slightly behind the forewing for a softer stroke
          float a = aSide * (aFlap + (p.z < 0.0 ? -0.12 : 0.0) * sin(aFlap * 2.0));
          float c = cos(a), s = sin(a);
          p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
          n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
        }
        vec2 cell = vec2(mod(aCell, uGrid.x), uGrid.y - 1.0 - floor(aCell / uGrid.x));
        vUv = (cell + clamp(uv, 0.002, 0.998)) / uGrid;
        vSide = aSide; vGlow = aGlow;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform sampler2D uAtlas; uniform vec3 uSun, uSunColor, uAmbient, uGlowColor; uniform float uOpacity;
      varying vec2 vUv; varying float vSide; varying vec3 vN; varying vec3 vW; varying float vGlow;
      void main(){
        vec3 base;
        if (vSide == 0.0) { base = vec3(0.07, 0.055, 0.05); }
        else {
          vec4 t = texture2D(uAtlas, vUv);
          if (t.a < 0.5) discard;
          base = t.rgb;
        }
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float diff = abs(dot(N, uSun)) * 0.65 + 0.35;
        float trans = pow(max(dot(-V, uSun), 0.0), 2.0) * (vSide == 0.0 ? 0.0 : 1.0);
        vec3 col = base * (uAmbient * 0.7 + uSunColor * diff * 0.8) + base * uSunColor * trans * 0.6;
        col += mix(base, uGlowColor, 0.4) * vGlow * 0.75;
        gl_FragColor = vec4(col, uOpacity);
        #include <fog_fragment>
        ${CHUNK_END}
      }
    `,
  });
}

// ---------- Behaviour ----------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4();
const _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const COMMON_CELLS = [0, 0, 1, 2, 2, 3, 3, 3, 4, 4, 5, 6];

export class ButterflySwarm {
  /**
   * zones: [{ center: Vector3, radius, ymin, ymax, count, scale:[a,b], speed:[a,b] }]
   * spots: landing spots [{ pos: Vector3, base: Vector3 (instance base for wind), sway }]
   */
  constructor({ zones, spots, atlas, sunDir, groundFn, seed = 9, reduced = false }) {
    const R = this.R = rng(seed);
    this.spots = spots; this.groundFn = groundFn; this.reduced = reduced;
    this.list = [];
    for (const z of zones) {
      for (let i = 0; i < z.count; i++) {
        const p = this._randomIn(z);
        this.list.push({
          p, v: new THREE.Vector3(R.range(-1, 1), 0, R.range(-1, 1)).multiplyScalar(0.3),
          target: this._randomIn(z), zone: z, state: 'fly', timer: R.range(2, 8),
          phase: R() * TAU, rate: R.range(7, 11), flap: 0.5, speed: R.range(z.speed[0], z.speed[1]),
          scale: R.range(z.scale[0], z.scale[1]), cell: R.pick(COMMON_CELLS), wseed: R() * 100,
          yaw: R() * TAU, pitch: 0, roll: 0, spot: null, partner: null, escort: null, glow: 0, hidden: false,
        });
      }
    }
    // pre-place some as already resting on flowers
    for (const b of this.list) {
      if (b.zone.near && R() < 0.3 && spots.length) {
        const s = this._nearSpot(b.p, 30);
        if (s && !s.taken) { s.taken = true; b.spot = s; b.state = 'landed'; b.p.copy(s.pos); b.timer = R.range(2, 14); }
      }
    }
    const geo = butterflyGeometry();
    const n = this.list.length;
    this.aFlap = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aCell = new THREE.InstancedBufferAttribute(new Float32Array(this.list.map(b => b.cell)), 1);
    this.aGlow = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.aFlap.setUsage(THREE.DynamicDrawUsage); this.aGlow.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlap', this.aFlap); geo.setAttribute('aCell', this.aCell); geo.setAttribute('aGlow', this.aGlow);
    this.material = butterflyMaterial(atlas, { sunDir });
    this.mesh = new THREE.InstancedMesh(geo, this.material, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.cursor = null; // THREE.Ray when the pointer is over the canvas
    this.courtT = 4;
  }

  _randomIn(z) {
    const a = this.R() * TAU, r = Math.sqrt(this.R()) * z.radius;
    const x = z.center.x + Math.cos(a) * r, zz = z.center.z + Math.sin(a) * r;
    return new THREE.Vector3(x, this.groundFn(x, zz) + this.R.range(z.ymin, z.ymax), zz);
  }

  _nearSpot(p, maxD) {
    let best = null, bd = maxD * maxD;
    for (let k = 0; k < 14; k++) {
      const s = this.spots[Math.floor(this.R() * this.spots.length)];
      if (s.taken) continue;
      const d = s.pos.distanceToSquared(p);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  scatter(point, radius = 2.5) {
    for (const b of this.list) {
      if (b.p.distanceTo(point) > radius) continue;
      if (b.state === 'landed' || b.state === 'approach') this.takeOff(b);
      _v.subVectors(b.p, point).setY(0).normalize();
      b.v.addScaledVector(_v, 1.6).y += 0.8;
      b.target.copy(b.p).addScaledVector(_v, 3).setY(b.p.y + 1);
    }
  }

  takeOff(b) {
    if (b.spot) { b.spot.taken = false; b.spot = null; }
    b.state = 'fly';
    b.v.set(this.R.range(-0.4, 0.4), 1.1, this.R.range(-0.4, 0.4)).multiplyScalar(b.speed);
    b.target = this._randomIn(b.zone);
    b.rate = this.R.range(9, 13);
  }

  update(dt, t) {
    const R = this.R;
    // occasional courtship pair: two butterflies spiralling around each other
    this.courtT -= dt;
    if (this.courtT < 0) {
      this.courtT = R.range(6, 12);
      const a = R.pick(this.list), c = R.pick(this.list);
      if (a !== c && a.state === 'fly' && c.state === 'fly' && !a.escort && !c.escort && a.zone === c.zone) {
        a.partner = c; c.partner = a; a.timer = c.timer = R.range(4, 7);
      }
    }
    const flapSpeed = this.reduced ? 0.6 : 1;
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      b.timer -= dt;
      if (b.state === 'landed') {
        const s = b.spot;
        const sw = windOffsetCPU(s.base.x, s.base.z, t) * s.sway;
        b.p.set(s.pos.x + sw * 0.95, s.pos.y, s.pos.z + sw * 0.3);
        // basking: wings slowly open and close, with the odd quick flick
        b.flap = 1.05 + Math.sin(t * 0.9 + b.wseed) * 0.38 + (Math.sin(t * 7 + b.wseed) > 0.985 ? 0.2 : 0);
        b.yaw += Math.sin(t * 0.2 + b.wseed) * dt * 0.1;
        b.pitch = damp(b.pitch, 0, 4, dt); b.roll = damp(b.roll, 0, 4, dt);
        if (b.timer < 0 || this._cursorNear(b.p, 0.9)) this.takeOff(b);
      } else {
        // steering target
        if (b.escort) {
          const e = b.escort;
          const ang = t * e.spin + e.phase;
          b.target.copy(e.leader).add(_w.set(Math.cos(ang) * e.r, Math.sin(ang * 1.3) * e.r * 0.4 + e.dy, Math.sin(ang) * e.r));
        } else if (b.partner) {
          const o = b.partner;
          const ang = t * 3 + (b.wseed > o.wseed ? Math.PI : 0);
          b.target.copy(o.p).add(_w.set(Math.cos(ang) * 0.35, 0.15 + Math.sin(t * 2) * 0.1, Math.sin(ang) * 0.35));
          if (b.timer < 0) { b.partner = null; o.partner = null; b.target = this._randomIn(b.zone); }
        }
        _v.subVectors(b.target, b.p);
        const dist = _v.length();
        const sp = b.escort ? b.escort.speed : b.speed * (b.state === 'approach' ? clamp(dist * 1.5, 0.15, 1) : 1);
        _v.multiplyScalar(sp / Math.max(dist, 0.001));
        // organic wander
        _v.x += Math.sin(t * 0.83 + b.wseed) * sp * 0.6;
        _v.z += Math.cos(t * 0.71 + b.wseed * 1.3) * sp * 0.6;
        _v.y += Math.sin(t * 1.1 + b.wseed * 2.1) * sp * 0.35;
        if (this._cursorNear(b.p, 1.3)) {
          const away = this._awayFromCursor(b.p);
          _v.addScaledVector(away, 3.2);
        }
        b.v.x = damp(b.v.x, _v.x, b.escort ? 3 : 1.6, dt);
        b.v.y = damp(b.v.y, _v.y, b.escort ? 3 : 1.6, dt);
        b.v.z = damp(b.v.z, _v.z, b.escort ? 3 : 1.6, dt);
        // flutter: each downstroke lifts, each upstroke sinks a little
        b.phase += b.rate * TAU * dt * flapSpeed;
        const stroke = Math.sin(b.phase);
        b.p.addScaledVector(b.v, dt);
        b.p.y += stroke * 0.35 * dt * (b.escort ? 0.5 : 1);
        b.flap = 0.45 + stroke * 0.85;
        const gy = this.groundFn(b.p.x, b.p.z) + 0.12;
        if (b.p.y < gy) { b.p.y = gy; b.v.y = Math.abs(b.v.y); }
        // orientation follows velocity
        const hs = Math.hypot(b.v.x, b.v.z);
        if (hs > 0.02) {
          const ny = Math.atan2(b.v.x, b.v.z);
          let dy = ny - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          b.yaw += dy * (1 - Math.exp(-5 * dt));
          b.roll = damp(b.roll, clamp(-dy * 1.2, -0.6, 0.6), 4, dt);
        }
        b.pitch = damp(b.pitch, clamp(-Math.atan2(b.v.y, hs + 0.001) * 0.6, -0.6, 0.6), 4, dt);

        if (!b.escort && !b.partner && dist < (b.state === 'approach' ? 0.05 : 0.45)) {
          if (b.state === 'approach') {
            b.state = 'landed'; b.timer = R.range(3, 15); b.flap = 1.2;
          } else if (b.zone.near && R() < 0.4 && this.spots.length) {
            const s = this._nearSpot(b.p, 12);
            if (s) { s.taken = true; b.spot = s; b.state = 'approach'; b.target = s.pos.clone(); }
            else b.target = this._randomIn(b.zone);
          } else {
            b.target = this._randomIn(b.zone);
          }
        }
        if (b.state === 'approach' && b.spot) b.target.copy(b.spot.pos);
      }
      // write instance
      _e.set(b.pitch, b.yaw, b.roll);
      _q.setFromEuler(_e);
      _s.setScalar(b.hidden ? 0 : b.scale);
      _m.compose(b.p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.aFlap.array[i] = b.flap;
      this.aGlow.array[i] = b.glow;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aFlap.needsUpdate = true;
    this.aGlow.needsUpdate = true;
  }

  _cursorNear(p, r) {
    if (!this.cursor) return false;
    return this.cursor.distanceSqToPoint(p) < r * r;
  }
  _awayFromCursor(p) {
    const c = this.cursor.closestPointToPoint(p, _w);
    return _s.subVectors(p, c).normalize();
  }

  /** Pick n flying butterflies nearest to a point to accompany a leader. */
  recruit(point, n, leader) {
    const free = this.list.filter(b => !b.escort && b.zone.near).sort((a, b) => a.p.distanceToSquared(point) - b.p.distanceToSquared(point)).slice(0, n);
    free.forEach((b, i) => {
      if (b.state !== 'fly') this.takeOff(b);
      if (b.partner) { b.partner.partner = null; b.partner = null; }
      b.escort = { leader, r: 0.6 + i * 0.22, spin: 0.8 + this.R() * 0.6, phase: (i / n) * TAU, dy: this.R.range(-0.3, 0.4), speed: 2.6 };
    });
    return free;
  }

  release(list) {
    for (const b of list) { b.escort = null; b.target = this._randomIn(b.zone); }
  }
}
