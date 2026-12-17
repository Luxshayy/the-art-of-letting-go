// Flowers for the garden: several species built from simple parts, instanced,
// placed in drifting beds, and swaying with the shared wind field.
import * as THREE from 'three';
import { mergeParts, M } from '../../utils/geometry.js';
import { petalGeometry } from '../../effects/common.js';
import { windyMaterial } from '../../effects/vegetation.js';
import { fbm2 } from '../../utils/noise.js';

const STEM = '#4f6b2a', STEM_DARK = '#3d5522';

function stem(h, r = 0.007) {
  const g = new THREE.CylinderGeometry(r * 0.8, r, h, 5, 4, true);
  g.translate(0, h / 2, 0);
  // gentle curve
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / h; P.setX(i, P.getX(i) + Math.sin(y * 1.6) * h * 0.05); }
  return g;
}
function leaf(len = 0.12, wid = 0.035) {
  const g = petalGeometry(len, wid * 2, false);
  return g;
}

function petalRing(n, len, wid, tilt, y, color, cup = 0, twist = 0) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + twist;
    const g = petalGeometry(len, wid, true);
    // petal points along +y; lay it outward along +z then tilt up
    parts.push({
      geo: g, color, tint: 1,
      matrix: M.chain(M.t(0, y, 0), M.r(0, a, 0), M.r(Math.PI / 2 - tilt, 0, 0), M.t(0, len * 0.5, 0), M.r(cup, 0, 0)),
    });
  }
  return parts;
}

/** Species definitions. Each returns merged geometry (stem + head) and a colour palette. */
export function flowerSpecies() {
  const list = [];
  // 1 — daisy / chamomile
  {
    const H = 0.42;
    const parts = [{ geo: stem(H), color: STEM }];
    parts.push({ geo: leaf(0.1, 0.03), color: STEM_DARK, matrix: M.chain(M.t(0, H * 0.3, 0), M.r(1.1, 0.3, 0)) });
    parts.push(...petalRing(14, 0.06, 0.022, 0.18, H, '#ffffff', 0));
    parts.push({ geo: new THREE.SphereGeometry(0.017, 8, 5), color: '#f3c23a', matrix: M.chain(M.t(0, H + 0.004, 0), M.s(1, 0.55, 1)) });
    list.push({ name: 'daisy', geo: mergeParts(parts), head: H, colors: ['#fffaf2', '#fff4f6', '#fdf1dc', '#ffffff'], weight: 1.2, scale: [0.8, 1.3] });
  }
  // 2 — cosmos (wide soft petals)
  {
    const H = 0.62;
    const parts = [{ geo: stem(H, 0.006), color: STEM }];
    parts.push(...petalRing(8, 0.085, 0.06, 0.32, H, '#ffffff', 0.15));
    parts.push({ geo: new THREE.SphereGeometry(0.016, 8, 5), color: '#e8b432', matrix: M.chain(M.t(0, H + 0.006, 0), M.s(1, 0.7, 1)) });
    list.push({ name: 'cosmos', geo: mergeParts(parts), head: H, colors: ['#f7b7cf', '#f39ec0', '#fbe0ea', '#e98bb4', '#fff1f5'], weight: 1.2, scale: [0.8, 1.35] });
  }
  // 3 — tulip cup
  {
    const H = 0.48;
    const parts = [{ geo: stem(H, 0.009), color: STEM }];
    parts.push({ geo: leaf(0.22, 0.05), color: STEM_DARK, matrix: M.chain(M.t(0, 0.05, 0), M.r(0.35, 0, 0)) });
    parts.push({ geo: leaf(0.2, 0.045), color: STEM_DARK, matrix: M.chain(M.t(0, 0.04, 0), M.r(-0.4, 2.2, 0)) });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = petalGeometry(0.11, 0.07, false);
      parts.push({ geo: g, color: '#ffffff', tint: 1, matrix: M.chain(M.t(0, H, 0), M.r(0, a, 0), M.t(0, 0, 0.018), M.r(-0.18 - (i % 2) * 0.08, 0, 0), M.t(0, 0.055, 0)) });
    }
    list.push({ name: 'tulip', geo: mergeParts(parts), head: H + 0.1, colors: ['#ff9f8a', '#ffd7b0', '#f57a8e', '#fff0d8', '#f7a6b8'], weight: 0.8, scale: [0.85, 1.2] });
  }
  // 4 — lavender spikes
  {
    const H = 0.55;
    const parts = [];
    for (let s = 0; s < 3; s++) {
      const ox = (s - 1) * 0.03, lean = (s - 1) * 0.18;
      parts.push({ geo: stem(H, 0.004), color: STEM, matrix: M.chain(M.t(ox, 0, 0), M.r(0, 0, lean)) });
      for (let k = 0; k < 12; k++) {
        const y = H * (0.62 + k * 0.032);
        const a = k * 2.4;
        parts.push({ geo: new THREE.IcosahedronGeometry(0.011 - k * 0.0004, 0), color: '#ffffff', tint: 1, matrix: M.chain(M.r(0, 0, lean), M.t(ox + Math.cos(a) * 0.008, y, Math.sin(a) * 0.008)) });
      }
    }
    list.push({ name: 'lavender', geo: mergeParts(parts), head: H, colors: ['#9f86d6', '#b49ae6', '#8a73c4', '#c2a8ef'], weight: 1.4, scale: [0.8, 1.25] });
  }
  // 5 — ranunculus / peony puff
  {
    const H = 0.5;
    const parts = [{ geo: stem(H, 0.008), color: STEM }];
    parts.push({ geo: leaf(0.12, 0.04), color: STEM_DARK, matrix: M.chain(M.t(0, H * 0.4, 0), M.r(1.0, 1.5, 0)) });
    parts.push(...petalRing(9, 0.07, 0.07, 0.85, H, '#ffffff', -0.2));
    parts.push(...petalRing(7, 0.055, 0.06, 1.15, H + 0.01, '#ffffff', -0.35, 0.4));
    parts.push({ geo: new THREE.SphereGeometry(0.03, 8, 6), color: '#ffffff', tint: 1, matrix: M.t(0, H + 0.02, 0) });
    list.push({ name: 'peony', geo: mergeParts(parts), head: H + 0.03, colors: ['#ffc9a8', '#ffe2b8', '#ffb3b8', '#fff3e2', '#f9c27a'], weight: 0.7, scale: [0.85, 1.25] });
  }
  // 6 — tiny wild clusters (forget-me-not / yarrow)
  {
    const H = 0.3;
    const parts = [{ geo: stem(H, 0.004), color: STEM }];
    for (let k = 0; k < 9; k++) {
      const a = k * 2.1, r = 0.02 + (k % 3) * 0.012;
      parts.push({ geo: new THREE.IcosahedronGeometry(0.01, 0), color: '#ffffff', tint: 1, matrix: M.t(Math.cos(a) * r, H + Math.sin(k) * 0.01, Math.sin(a) * r) });
    }
    list.push({ name: 'wild', geo: mergeParts(parts), head: H, colors: ['#a9c9ff', '#fff6d8', '#ffd0e4', '#d6c4ff'], weight: 1.6, scale: [0.8, 1.3] });
  }
  return list;
}

/**
 * Place flowers in drifting beds. accept(x, z) filters positions; groundFn gives height.
 * Returns { meshes, spots } where spots are butterfly landing points.
 */
export function createFlowerField({ count, uTime, groundFn, origin, accept, R, sway = 0.55, spotRadius = 16 }) {
  const species = flowerSpecies();
  const totalW = species.reduce((a, s) => a + s.weight, 0);
  const meshes = [], spots = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  species.forEach((sp, si) => {
    const n = Math.round(count * sp.weight / totalW);
    const mat = windyMaterial({ uTime, sway, mode: 'local', side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(sp.geo, mat, n);
    mesh.userData.species = sp;
    let placed = 0, tries = 0;
    while (placed < n && tries < n * 30) {
      tries++;
      const ang = -Math.PI / 2 + R.range(-1.9, 1.9);
      const r = 2.0 + Math.pow(R(), 1.5) * 42;
      const x = origin.x + Math.cos(ang) * r, z = origin.z + Math.sin(ang) * r;
      if (!accept(x, z)) continue;
      // each species likes its own patches
      const bed = fbm2(x * 0.085 + si * 7.3, z * 0.085 - si * 3.1, 3, si + 1);
      if (bed < 0.05 + (r < 6 ? -0.25 : 0)) continue;
      const y = groundFn(x, z);
      const sc = R.range(sp.scale[0], sp.scale[1]) * (r < 4 ? 0.75 : r > 25 ? 1.25 : 1);
      p.set(x, y - 0.01, z);
      q.setFromEuler(new THREE.Euler(R.range(-0.12, 0.12), R() * Math.PI * 2, R.range(-0.12, 0.12)));
      s.setScalar(sc);
      m4.compose(p, q, s);
      mesh.setMatrixAt(placed, m4);
      c.set(R.pick(sp.colors)).offsetHSL(R.range(-0.015, 0.015), R.range(-0.05, 0.02), R.range(-0.04, 0.04));
      mesh.setColorAt(placed, c);
      if (r < spotRadius && R() < 0.5) {
        const hh = sp.head * sc;
        spots.push({ pos: new THREE.Vector3(x, y + hh + 0.015, z), base: new THREE.Vector3(x, y, z), sway: hh * hh * sway, taken: false });
      }
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    meshes.push(mesh);
  });
  return { meshes, spots };
}
