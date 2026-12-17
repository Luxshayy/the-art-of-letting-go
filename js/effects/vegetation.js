// Wind-animated vegetation: grass fields, instanced plants, procedural trees.
import * as THREE from 'three';
import { mergeParts } from '../utils/geometry.js';
import { rng } from '../utils/AnimationUtils.js';
import { CHUNK_END } from './common.js';
import { GLSL_NOISE } from '../utils/noise.js';

export const WIND_GLSL = /* glsl */`
  vec2 windOffset(vec2 p, float t){
    float a = sin(t*1.3 + p.x*0.35 + p.y*0.22)*0.6 + sin(t*2.3 + p.x*0.9 - p.y*0.5)*0.22 + sin(t*0.45 + p.x*0.07 + p.y*0.05)*0.55;
    return uWindDir * a;
  }
`;
export function windOffsetCPU(x, z, t) {
  return Math.sin(t * 1.3 + x * 0.35 + z * 0.22) * 0.6 + Math.sin(t * 2.3 + x * 0.9 - z * 0.5) * 0.22 + Math.sin(t * 0.45 + x * 0.07 + z * 0.05) * 0.55;
}

/**
 * Lambert material that sways in the wind. Works with InstancedMesh + vertex colours.
 * mode 'local': bends by height inside the instance (stems, flowers).
 * mode 'rigid': whole instance drifts by its height above groundY (leaf clusters).
 */
export function windyMaterial({ uTime, windDir = new THREE.Vector2(1, 0.3).normalize(), sway = 0.12, mode = 'local', groundY = 0, ...params }) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
  const uniforms = { uTime, uWindDir: { value: windDir }, uSway: { value: sway }, uGroundY: { value: groundY } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aTint; uniform float uTime; uniform vec2 uWindDir; uniform float uSway; uniform float uGroundY;
        ${WIND_GLSL}`)
      .replace('#include <color_vertex>', `
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          vColor = vec4(1.0);
          #ifdef USE_COLOR
            vColor.rgb *= color.rgb;
          #endif
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb = mix(vColor.rgb, vColor.rgb * instanceColor.rgb, aTint);
          #endif
        #endif`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        vec3 iBase = vec3(0.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          iBase = instanceMatrix[3].xyz;
        #endif
        vec4 wp = modelMatrix * mvPosition;
        vec3 wBase = (modelMatrix * vec4(iBase, 1.0)).xyz;
        ${mode === 'rigid'
          ? 'float hh = max(wBase.y - uGroundY, 0.0); wp.xz += windOffset(wBase.xz, uTime) * hh * uSway;'
          : 'float hh = max(wp.y - wBase.y, 0.0); wp.xz += windOffset(wBase.xz, uTime) * hh * hh * uSway; wp.y -= hh*hh*uSway*0.15*abs(windOffset(wBase.xz,uTime).x);'}
        mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => `windy-${mode}`;
  return mat;
}

// ---------- Grass ----------
function bladeGeometry(segs = 4) {
  const pos = [], idx = [], ys = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = 0.5 * (1 - t) * (1 - t * 0.2);
    pos.push(-w, t, 0, w, t, 0);
    ys.push(t, t);
    if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aY', new THREE.Float32BufferAttribute(ys, 1));
  g.setIndex(idx);
  return g;
}

/**
 * A field of grass blades. place(i, rnd) must return {x, y, z} (or null to skip).
 */
export function createGrass({
  count = 10000, place, height = [0.25, 0.6], width = [0.03, 0.06], uTime,
  root = '#2f4a1c', tip = '#b6c25a', dry = '#cdb56a', sunDir = new THREE.Vector3(0, 1, 0), sunColor = '#ffd9a0',
  ambient = '#6a7a8a', windDir = new THREE.Vector2(1, 0.3).normalize(), sway = 0.35, seed = 2, translucency = 1,
}) {
  const base = bladeGeometry(4);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.aY = base.attributes.aY;
  const off = new Float32Array(count * 3), prm = new Float32Array(count * 4);
  const R = rng(seed);
  let n = 0;
  for (let i = 0; i < count; i++) {
    const p = place(i, R);
    if (!p) continue;
    off.set([p.x, p.y, p.z], n * 3);
    prm.set([R() * Math.PI * 2, R.range(height[0], height[1]) * (p.hs ?? 1), R.range(width[0], width[1]), R()], n * 4);
    n++;
  }
  g.instanceCount = n;
  g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  g.setAttribute('aParams', new THREE.InstancedBufferAttribute(prm, 4));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime, uWindDir: { value: windDir }, uSway: { value: sway },
      uRoot: { value: new THREE.Color(root) }, uTip: { value: new THREE.Color(tip) }, uDry: { value: new THREE.Color(dry) },
      uSun: { value: sunDir.clone().normalize() }, uSunColor: { value: new THREE.Color(sunColor) }, uAmbient: { value: new THREE.Color(ambient) },
      uTrans: { value: translucency }, uPush: { value: new THREE.Vector4(0, -100, 0, 0) },
    },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec3 aOffset; attribute vec4 aParams; attribute float aY;
      uniform float uTime, uSway; uniform vec2 uWindDir; uniform vec4 uPush;
      varying float vY; varying float vVar; varying vec3 vW;
      ${WIND_GLSL}
      void main(){
        float rot = aParams.x, h = aParams.y, w = aParams.z;
        vec3 p = position;
        p.x *= w; p.y *= h;
        // natural lean + curve
        p.z += aY * aY * h * 0.25 * (aParams.w - 0.3);
        float c = cos(rot), s = sin(rot);
        p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
        vec2 wo = windOffset(aOffset.xz, uTime) * uSway;
        float bend = aY * aY;
        p.xz += wo * bend * h;
        p.y -= length(wo) * bend * h * 0.25;
        // gentle push away from a point (visitor's touch)
        vec2 d = aOffset.xz - uPush.xz;
        float pd = length(d);
        p.xz += normalize(d + 0.0001) * bend * h * uPush.w * smoothstep(1.4, 0.0, pd);
        vec3 wpos = aOffset + p;
        vY = aY; vVar = aParams.w; vW = wpos;
        vec4 mvPosition = viewMatrix * modelMatrix * vec4(wpos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform vec3 uRoot, uTip, uDry, uSun, uSunColor, uAmbient; uniform float uTrans;
      varying float vY; varying float vVar; varying vec3 vW;
      void main(){
        vec3 tipC = mix(uTip, uDry, smoothstep(0.65, 1.0, vVar));
        vec3 col = mix(uRoot, tipC, smoothstep(0.0, 1.0, vY));
        col *= 0.85 + vVar * 0.3;
        vec3 V = normalize(cameraPosition - vW);
        float back = pow(max(dot(-V, uSun), 0.0), 3.0);
        float ao = mix(0.45, 1.0, vY);
        vec3 lit = col * (uAmbient + uSunColor * 0.75) * ao;
        lit += uSunColor * tipC * back * vY * vY * 0.9 * uTrans;
        gl_FragColor = vec4(lit, 1.0);
        #include <fog_fragment>
        ${CHUNK_END}
      }
    `,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Trees ----------
/**
 * Procedural broadleaf / blossom tree. Returns { group, tips } where tips are world-ish
 * local points at branch ends (useful for landing spots).
 */
export function createTree({
  seed = 1, height = 7, trunkRadius = 0.28, levels = 4, spread = 0.75, lean = new THREE.Vector3(0, 0, 0),
  bark = '#4a3a33', leafColors = ['#6f8a3a', '#8aa04a', '#a3a85a'], blobSize = 1.1, blobsPerTip = 4,
  uTime, sway = 0.012, groundY = 0, droop = 0, leafEmissive = '#000000', leafDetail = 1, smallBlobs = false, sprinkle = 0, sprinkleSize = 0.09,
}) {
  const R = rng(seed);
  const parts = [], tips = [];
  const up = new THREE.Vector3(0, 1, 0);

  function branch(start, dir, len, rad, depth) {
    const mid = start.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(R.range(-0.15, 0.15), R.range(-0.05, 0.1), R.range(-0.15, 0.15)).multiplyScalar(len));
    const end = start.clone().addScaledVector(dir, len);
    end.y -= droop * len * (levels - depth) * 0.08;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const tube = new THREE.TubeGeometry(curve, 5, rad, 6, false);
    // taper: shrink radius toward the end
    const P = tube.attributes.position;
    const pts = curve.getSpacedPoints(5);
    for (let i = 0; i < P.count; i++) {
      const ring = Math.floor(i / 7);
      const t = ring / 5;
      const c = pts[Math.min(ring, 5)];
      const k = 1 - t * 0.45;
      P.setXYZ(i, c.x + (P.getX(i) - c.x) * k, c.y + (P.getY(i) - c.y) * k, c.z + (P.getZ(i) - c.z) * k);
    }
    tube.computeVertexNormals();
    parts.push({ geo: tube, color: bark });
    if (depth <= 0) { tips.push(end); return; }
    const kids = depth === levels ? 3 : R.int(2, 3);
    for (let k = 0; k < kids; k++) {
      const a = (k / kids) * Math.PI * 2 + R.range(-0.5, 0.5);
      const tilt = spread * R.range(0.6, 1.15);
      const nd = dir.clone().applyAxisAngle(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), tilt).add(up.clone().multiplyScalar(0.25)).normalize();
      const from = depth === levels ? curve.getPoint(R.range(0.65, 0.95)) : end;
      branch(from, nd, len * R.range(0.6, 0.75), rad * 0.62, depth - 1);
    }
  }
  const trunkDir = up.clone().add(lean).normalize();
  branch(new THREE.Vector3(0, -0.3, 0), trunkDir, height * 0.45, trunkRadius, levels);

  const group = new THREE.Group();
  const trunkGeo = mergeParts(parts);
  parts.forEach(p => p.geo.dispose());
  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(trunk);

  // foliage blobs
  const blob = new THREE.IcosahedronGeometry(1, leafDetail + 1);
  const bp = blob.attributes.position, bn = blob.attributes.normal;
  for (let i = 0; i < bp.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(bp, i);
    // smooth, slightly upward-facing normals read as soft foliage rather than facets
    const nn = v.clone().normalize(); nn.y = nn.y * 0.7 + 0.35; nn.normalize();
    bn.setXYZ(i, nn.x, nn.y, nn.z);
    const n = 1 + 0.18 * Math.sin(v.x * 4.1 + seed) * Math.sin(v.y * 3.7) * Math.sin(v.z * 5.3 + seed);
    v.multiplyScalar(n); bp.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  const colorAttr = new Float32Array(bp.count * 3).fill(1);
  blob.setAttribute('color', new THREE.BufferAttribute(colorAttr, 3));
  blob.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(bp.count).fill(1), 1));

  const total = tips.length * blobsPerTip;
  const leafMat = windyMaterial({ uTime, sway, mode: 'rigid', groundY, emissive: new THREE.Color(leafEmissive) });
  const leaves = new THREE.InstancedMesh(blob, leafMat, total);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
  let i = 0;
  for (const tip of tips) {
    for (let k = 0; k < blobsPerTip; k++) {
      const p = tip.clone().add(new THREE.Vector3(R.range(-1, 1), R.range(-0.5, 0.8), R.range(-1, 1)).multiplyScalar(blobSize * 0.9));
      const sc = blobSize * R.range(0.55, 1.05) * (smallBlobs ? 0.6 : 1);
      q.setFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3));
      s.set(sc, sc * R.range(0.75, 1), sc);
      m.compose(p, q, s);
      leaves.setMatrixAt(i, m);
      c.set(leafColors[Math.floor(R() * leafColors.length)]);
      // lighter towards the top: cheap sky occlusion
      const lift = THREE.MathUtils.clamp((p.y / height) * 0.35 + 0.8, 0.75, 1.15);
      c.multiplyScalar(lift);
      leaves.setColorAt(i, c);
      i++;
    }
  }
  leaves.count = i;
  // loose blossoms/leaves around the clusters soften the silhouette
  if (sprinkle > 0) {
    const n = Math.round(i * sprinkle);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const tmp = new THREE.Matrix4(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tq = new THREE.Quaternion();
    for (let k = 0; k < n; k++) {
      leaves.getMatrixAt(Math.floor(R() * i), tmp); tmp.decompose(tp, tq, ts);
      const dir = new THREE.Vector3(R.range(-1, 1), R.range(-0.6, 1), R.range(-1, 1)).normalize();
      tp.addScaledVector(dir, ts.x * R.range(0.85, 1.25));
      pos.set([tp.x, tp.y, tp.z], k * 3);
      c.set(leafColors[Math.floor(R() * leafColors.length)]).multiplyScalar(R.range(0.95, 1.15));
      col.set([c.r, c.g, c.b], k * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pm = new THREE.PointsMaterial({ size: sprinkleSize, vertexColors: true, map: petalDot(), transparent: true, alphaTest: 0.35, depthWrite: true, fog: true });
    group.add(new THREE.Points(pg, pm));
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.computeBoundingSphere();
  group.add(leaves);
  group.userData.leaves = leaves;
  return { group, tips };
}

let _dot = null;
function petalDot() {
  if (_dot) return _dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.ellipse(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12, 12, 8, a, 0, Math.PI * 2); g.fill(); }
  _dot = new THREE.CanvasTexture(c); _dot.colorSpace = THREE.SRGBColorSpace; _dot.dispose = () => {};
  return _dot;
}

/** Large ground plane with vertex-coloured noise; heightFn(x, z) gives the shape. */
export function createTerrain({ size = 400, segments = 160, heightFn, colorFn, material = null, center = [0, 0] }) {
  const g = new THREE.PlaneGeometry(size, size, segments, segments);
  g.rotateX(-Math.PI / 2);
  const P = g.attributes.position;
  const cols = new Float32Array(P.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) + center[0], z = P.getZ(i) + center[1];
    const y = heightFn(x, z);
    P.setXYZ(i, x, y, z);
    colorFn(x, z, y, c);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material || new THREE.MeshLambertMaterial({ vertexColors: true }));
  return mesh;
}

export { GLSL_NOISE };
