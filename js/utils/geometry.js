// Tiny geometry helpers (merge with per-part colour/tint attributes).
import * as THREE from 'three';

/**
 * Merge parts into one non-indexed geometry.
 * parts: [{ geo, color?: THREE.Color|string, tint?: number, matrix?: THREE.Matrix4 }]
 * Adds `color` (vertex colour) and `aTint` (0 = keep vertex colour, 1 = multiply by instance colour).
 */
export function mergeParts(parts) {
  const pos = [], nor = [], col = [], tint = [], uv = [];
  const c = new THREE.Color();
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    c.set(p.color ?? '#ffffff');
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      col.push(c.r, c.g, c.b);
      tint.push(p.tint ?? 0);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

export const M = {
  t: (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z),
  r: (x, y, z) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)),
  s: (x, y, z) => new THREE.Matrix4().makeScale(x, y ?? x, z ?? x),
  /** compose right-to-left: M.chain(a, b, c) = a * b * c */
  chain: (...ms) => ms.reduce((acc, m) => acc.multiply(m), new THREE.Matrix4()),
};
