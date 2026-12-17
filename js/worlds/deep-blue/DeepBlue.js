// THE DEEP BLUE — a bioluminescent ocean.
// Release: words glow inside an orb; a fish drinks its light and carries it to a glowing school in the deep.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createMotes, collectUpdaters, glowSprite, softTexture, CHUNK_END } from '../../effects/common.js';
import { createTerrain } from '../../effects/vegetation.js';
import { drawText, wipe } from '../../effects/TextCanvas.js';
import { Schools, fishMaterial } from './fish.js';
import { GLSL_NOISE, fbm2 } from '../../utils/noise.js';
import { rng, TAU } from '../../utils/AnimationUtils.js';
import { soundscapes } from '../../audio/soundscapes.js';

const EYE = new THREE.Vector3(0, 0, 10);
const LOOK = new THREE.Vector3(0, 0.8, -20);
const ORB = new THREE.Vector3(1.15, -0.35, 6.6);
const SURFACE = 24;
const UP = new THREE.Vector3(0.15, 1, 0.1).normalize();

function seabed(x, z) {
  const d = Math.hypot(x, z - 5);
  return -6.5 + fbm2(x * 0.03, z * 0.03, 4, 21) * 5 + fbm2(x * 0.15, z * 0.15, 2, 22) * 0.5 - Math.max(0, -z - 30) * 0.12 + Math.max(0, d - 40) * 0.05;
}

export default class DeepBlue extends BaseWorld {
  async build() {
    this.soundscape = soundscapes['deep-blue'];
    this.bloom = { strength: 0.85, radius: 0.7, threshold: 0.55 };
    this.exposure = 1.08;
    const s = this.scene, R = rng(7);
    s.fog = new THREE.FogExp2(new THREE.Color('#0b3f5c'), 0.034);
    this.camera.fov = this.portrait ? 72 : 56; this.camera.far = 600; this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-1.0, 1.0], pitch: [-0.45, 0.7], parallax: 0.035, breathe: 0.08 });

    s.add(new THREE.HemisphereLight('#7fd6e6', '#0a2236', 1.3));
    const top = new THREE.DirectionalLight('#9be8f0', 1.2); top.position.copy(UP).multiplyScalar(30); s.add(top);

    // the water itself: bright Snell's window above, deepening to black-blue below
    this.sky = createSky({ top: '#3cb6c4', mid: '#0f5a7e', horizon: '#0b3f5c', below: '#031423', sunDir: UP, sunColor: '#bff6ff', sunSize: 0.09, sunGlow: 0.8, radius: 500 });
    s.add(this.sky);

    s.add(this._surface());
    this.rays = this._rays(R);
    s.add(this.rays);
    s.add(this._seabed());
    this._rocks(R);
    this._coral(R);
    this.kelp = this._kelp(R); s.add(this.kelp);
    this._glowPlants(R);
    this._jellies(R);

    // fish
    const fmat = fishMaterial({ light: UP, top: '#2f6b86', belly: '#d8f2f4', stripe: '#86f3ff' });
    const bounds = { min: new THREE.Vector3(-30, -4, -45), max: new THREE.Vector3(30, 9, 12) };
    const loop = (cx, cy, cz, rx, ry, rz, sp) => (t, out) => out.set(cx + Math.sin(t * sp) * rx, cy + Math.sin(t * sp * 1.7) * ry, cz + Math.cos(t * sp * 0.8) * rz);
    this.fish = new Schools({
      material: fmat, bounds, reduced: this.reduced,
      schools: [
        { center: new THREE.Vector3(-4, 2, -8), radius: 2.2, count: this.n(70, 30), speed: 1.4, scale: [0.28, 0.4], tints: ['#cfe6ee', '#bcd9e8', '#e1eef2'], glow: 0.08, path: loop(-2, 2, -9, 9, 1.8, 6, 1.0) },
        { center: new THREE.Vector3(6, 4, -18), radius: 2.8, count: this.n(60, 24), speed: 1.2, scale: [0.34, 0.5], tints: ['#9fc6d8', '#b8e0e6', '#a8bfd6'], glow: 0.05, path: loop(4, 4.5, -20, 12, 2.5, 7, 0.7) },
        { center: new THREE.Vector3(0, -1, -4), radius: 1.4, count: this.n(36, 16), speed: 1.7, scale: [0.12, 0.18], tints: ['#ffd9b0', '#ffe9c8', '#f6c49a'], glow: 0.15, path: loop(1, -1.5, -3, 6, 1, 4, 1.5) },
        { center: new THREE.Vector3(-8, 0, -14), radius: 8, count: this.n(10, 5), speed: 0.8, scale: [0.6, 0.95], tints: ['#7f9fb8', '#8db0c0'], glow: 0.04, path: loop(-3, 0.5, -16, 16, 2, 10, 0.35) },
      ],
    });
    s.add(this.fish.mesh);

    // marine snow and drifting light
    s.add(createMotes({ count: this.n(900, 300), box: [[-18, -6, -30], [18, 12, 12]], colors: ['#d8f6ff', '#bfeaf2'], size: [0.012, 0.03], rise: -0.06, sway: 0.4, twinkle: 0.3, sizeAtten: 260, opacity: 0.7 }));
    this.plankton = createMotes({ count: this.n(280, 100), box: [[-14, -6, -24], [14, 6, 11]], colors: ['#6ff7ff', '#9dffea', '#c79bff'], size: [0.02, 0.05], rise: 0.02, sway: 0.7, twinkle: 1, sizeAtten: 240 });
    this.plankton.material.uniforms.uBoost.value = 2.2;
    s.add(this.plankton);

    this._bubbles();
    this._orb();
    this.updaters = collectUpdaters(s);
    this.cam.setPose(EYE, LOOK);
  }

  _surface() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uTime },
      vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);} `,
      fragmentShader: /* glsl */`
        ${GLSL_NOISE}
        uniform float uTime; varying vec3 vW;
        void main(){
          vec2 p = vW.xz * 0.09;
          float n1 = 1.0 - abs(snoise(vec3(p, uTime * 0.18)));
          float n2 = 1.0 - abs(snoise(vec3(p * 2.1 + 3.0, uTime * 0.26)));
          float c = pow(n1, 6.0) * 0.8 + pow(n2, 8.0) * 0.6;
          float d = length(vW.xz - cameraPosition.xz);
          float fade = exp(-d * 0.018);
          vec3 col = vec3(0.5, 0.9, 1.0) * (0.1 + c * 0.75) * fade;
          gl_FragColor = vec4(col, 1.0);
          ${CHUNK_END}
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat);
    m.rotation.x = Math.PI / 2; m.position.y = SURFACE;
    return m;
  }

  _rays(R) {
    const g = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: this.uTime },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);} `,
      fragmentShader: /* glsl */`
        ${GLSL_NOISE}
        uniform float uTime; varying vec2 vUv; varying vec3 vW;
        void main(){
          float edge = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
          float n = snoise(vec3(vUv.x * 3.0 + vW.x * 0.05, uTime * 0.25, vW.z * 0.05)) * 0.5 + 0.5;
          float fall = smoothstep(0.0, 0.85, vUv.y);
          float d = length(vW - cameraPosition);
          float a = edge * fall * (0.35 + n * 0.65) * 0.085 * smoothstep(1.5, 8.0, d);
          gl_FragColor = vec4(vec3(0.6, 0.95, 1.0) * a, 1.0);
          ${CHUNK_END}
        }`,
    });
    for (let i = 0; i < 14; i++) {
      const w = R.range(1.5, 5), h = 46;
      const geo = new THREE.PlaneGeometry(w, h, 1, 1);
      geo.translate(0, -h / 2, 0);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(R.range(-22, 22), SURFACE, R.range(-40, 6));
      m.rotation.set(R.range(-0.12, 0.12), R() * Math.PI, 0.16 + R.range(-0.05, 0.05));
      m.userData.base = m.rotation.z; m.userData.ph = R() * TAU;
      g.add(m);
    }
    return g;
  }

  _seabed() {
    const sand = new THREE.Color('#5e7f86'), dark = new THREE.Color('#203f4e'), green = new THREE.Color('#3f6a5c');
    const geo = createTerrain({
      size: 220, segments: Math.round(150 * this.quality.segments), center: [0, -40], heightFn: seabed,
      colorFn: (x, z, y, c) => { const n = fbm2(x * 0.08, z * 0.08, 3, 31) * 0.5 + 0.5; c.copy(dark).lerp(sand, n).lerp(green, Math.max(0, fbm2(x * 0.2, z * 0.2, 2, 33)) * 0.6); },
    }).geometry;
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime, uUp: { value: UP } },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW;
        void main(){ vC = color; vN = normal; vW = (modelMatrix*vec4(position,1.0)).xyz; vec4 mvPosition = viewMatrix*vec4(vW,1.0); gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uTime; uniform vec3 uUp; varying vec3 vC; varying vec3 vN; varying vec3 vW;
        float caustic(vec2 p, float t){
          float a = 1.0 - abs(snoise(vec3(p * 0.42, t * 0.32)));
          float b = 1.0 - abs(snoise(vec3(p * 0.42 + 7.3, t * 0.27 + 3.0)));
          return pow(a, 7.0) + pow(b, 7.0) * 0.8;
        }
        void main(){
          float diff = max(dot(normalize(vN), uUp), 0.0);
          vec3 col = vC * (0.35 + diff * 0.55);
          float c = caustic(vW.xz + vW.y * 0.3, uTime);
          col += vec3(0.45, 0.9, 0.95) * c * diff * 0.3;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    return new THREE.Mesh(geo, mat);
  }

  _rocks(R) {
    const base = new THREE.IcosahedronGeometry(1, 4);
    const P = base.attributes.position, N = base.attributes.normal;
    const rockH = (v) => 1 + fbm2(v.x * 1.7 + v.z, v.y * 1.7, 3, 5) * 0.35;
    for (let i = 0; i < P.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(P, i).normalize();
      // smooth normals from a finite difference of the displacement
      const e = 0.02, h = rockH(v);
      const t1 = new THREE.Vector3(-v.z, 0, v.x).normalize(); if (t1.lengthSq() < 0.5) t1.set(1, 0, 0);
      const t2 = new THREE.Vector3().crossVectors(v, t1);
      const a = v.clone().addScaledVector(t1, e).normalize(), b = v.clone().addScaledVector(t2, e).normalize();
      const pa = a.multiplyScalar(rockH(a)), pb = b.multiplyScalar(rockH(b)), p0 = v.clone().multiplyScalar(h);
      const nn = new THREE.Vector3().crossVectors(pa.sub(p0), pb.sub(p0)).normalize();
      if (nn.dot(v) < 0) nn.negate();
      N.setXYZ(i, nn.x, nn.y / 0.7, nn.z);
      P.setXYZ(i, p0.x, p0.y * 0.7, p0.z);
    }
    base.normalizeNormals();
    const n = this.n(70, 30);
    const mesh = new THREE.InstancedMesh(base, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#081a22' }), n + 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    const put = (x, z, size) => {
      q.setFromEuler(new THREE.Euler(R.range(-0.3, 0.3), R() * TAU, R.range(-0.3, 0.3)));
      sc.set(size * R.range(0.8, 1.4), size * R.range(0.6, 1.2), size * R.range(0.8, 1.3));
      m.compose(new THREE.Vector3(x, seabed(x, z) + size * 0.1, z), q, sc);
      mesh.setMatrixAt(k, m); mesh.setColorAt(k, c.set(R.pick(['#4a6c76', '#557a7e', '#43626e', '#5d7a74']))); k++;
    };
    // framing rocks
    put(-6.5, 3, 3.2); put(7.5, 0, 3.8); put(-9, -10, 4.5); put(10, -16, 5);
    for (let i = 0; i < n; i++) put(R.range(-30, 30), R.range(-50, 6), R.range(0.3, 2.2));
    mesh.count = k;
    this.scene.add(mesh);
  }

  _coral(R) {
    // branching coral built from tapered segments
    const segs = [];
    const branch = (p, dir, len, r, d) => {
      const g = new THREE.CylinderGeometry(r * 0.6, r, len, 5, 1);
      g.translate(0, len / 2, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.applyQuaternion(q); g.translate(p.x, p.y, p.z);
      segs.push(g);
      const end = p.clone().addScaledVector(dir, len);
      if (d > 0) for (let k = 0; k < 2; k++) {
        const nd = dir.clone().add(new THREE.Vector3(R.range(-0.7, 0.7), R.range(0.1, 0.5), R.range(-0.7, 0.7))).normalize();
        branch(end, nd, len * 0.75, r * 0.7, d - 1);
      } else {
        const tip = new THREE.SphereGeometry(r * 0.9, 5, 4); tip.translate(end.x, end.y, end.z); segs.push(tip);
      }
    };
    for (let k = 0; k < 3; k++) branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(R.range(-0.3, 0.3), 1, R.range(-0.3, 0.3)).normalize(), 0.35, 0.06, 3);
    const merged = mergeSimple(segs);
    const brain = new THREE.SphereGeometry(0.5, 16, 10);
    const bp = brain.attributes.position;
    for (let i = 0; i < bp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(bp, i); const n = 1 + Math.sin(v.x * 26) * Math.sin(v.z * 26) * 0.04; v.multiplyScalar(n); bp.setXYZ(i, v.x, Math.max(v.y, -0.1) * 0.75, v.z); }
    brain.computeVertexNormals();
    const pal = ['#d0727a', '#e39a6a', '#9a6ac0', '#d68aa8', '#5fb3a8', '#e2b46a'];
    for (const [geo, count, scale] of [[merged, this.n(90, 40), [0.6, 1.6]], [brain, this.n(40, 16), [0.4, 1.0]]]) {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#1a0d14' }), count);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const x = R.range(-16, 16), z = R.range(-30, 7);
        if (Math.hypot(x - EYE.x, z - EYE.z) < 2.5) { i--; continue; }
        const s0 = R.range(scale[0], scale[1]);
        q.setFromEuler(new THREE.Euler(0, R() * TAU, 0)); sc.setScalar(s0);
        m.compose(new THREE.Vector3(x, seabed(x, z) - 0.05, z), q, sc);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(R.pick(pal)).multiplyScalar(R.range(0.6, 0.95)));
      }
      this.scene.add(mesh);
    }
  }

  _kelp(R) {
    const n = this.n(110, 40);
    const geo = new THREE.PlaneGeometry(0.45, 1, 1, 14); geo.translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true, transparent: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        uniform float uTime; varying float vY; varying float vX;
        void main(){
          vec3 p = position; vY = p.y; vX = uv.x;
          vec3 base = instanceMatrix[3].xyz;
          float h = length(instanceMatrix[1].xyz);
          float ph = base.x * 0.37 + base.z * 0.21;
          float yy = p.y * h;
          vec4 wp = instanceMatrix * vec4(p, 1.0);
          wp.x += sin(uTime * 0.6 + ph + yy * 0.35) * pow(p.y, 1.4) * 0.9;
          wp.z += cos(uTime * 0.45 + ph + yy * 0.3) * pow(p.y, 1.4) * 0.6;
          vec4 mvPosition = viewMatrix * modelMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        varying float vY; varying float vX;
        void main(){
          float edge = 1.0 - pow(abs(vX - 0.5) * 2.0, 3.0);
          vec3 col = mix(vec3(0.03, 0.05, 0.03), vec3(0.09, 0.16, 0.08), vY) * (0.6 + edge * 0.5);
          col += vec3(0.1, 0.3, 0.22) * pow(vY, 3.0) * 0.5;
          gl_FragColor = vec4(col, 0.92);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      // kelp gathers in forests to the sides and far back
      const side = R.sign();
      const x = side * R.range(4, 22) + R.range(-2, 2), z = R.range(-40, 4);
      q.setFromEuler(new THREE.Euler(0, R() * TAU, 0));
      sc.set(R.range(0.7, 1.3), R.range(5, 13), 1);
      m.compose(new THREE.Vector3(x, seabed(x, z) - 0.2, z), q, sc);
      mesh.setMatrixAt(i, m);
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  _glowPlants(R) {
    const n = this.n(70, 30);
    this.bulbBoost = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.bulbBoost.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.SphereGeometry(1, 10, 8);
    geo.setAttribute('aBoost', this.bulbBoost);
    const ph = new Float32Array(n); for (let i = 0; i < n; i++) ph[i] = R() * TAU;
    geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute float aBoost; attribute float aPh; uniform float uTime;
        varying vec3 vC; varying float vB; varying vec3 vN; varying vec3 vW;
        void main(){
          vC = instanceColor; vB = aBoost + 0.5 + 0.5 * sin(uTime * 1.3 + aPh);
          vec4 wp = modelMatrix * instanceMatrix * vec4(position * (1.0 + aBoost * 0.25), 1.0);
          vW = wp.xyz; vN = normalize(mat3(instanceMatrix) * normal);
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        varying vec3 vC; varying float vB; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float rim = pow(1.0 - abs(dot(normalize(vN), V)), 1.5);
          vec3 col = vC * (0.6 + vB * 0.9) + vC * rim * 0.8;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const bulbs = new THREE.InstancedMesh(geo, mat, n);
    const stalkGeo = new THREE.CylinderGeometry(0.012, 0.02, 1, 4); stalkGeo.translate(0, 0.5, 0);
    const stalks = new THREE.InstancedMesh(stalkGeo, new THREE.MeshLambertMaterial({ color: '#1f4a50', emissive: '#08262a' }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
    this.bulbPos = [];
    for (let i = 0; i < n; i++) {
      const clusterA = R() * TAU, cr = 2 + Math.pow(R(), 1.3) * 16;
      const x = Math.sin(clusterA) * cr * 1.2, z = 6 - Math.abs(Math.cos(clusterA)) * cr * 1.6;
      const y0 = seabed(x, z), h = R.range(0.3, 1.4);
      q.setFromEuler(new THREE.Euler(R.range(-0.25, 0.25), 0, R.range(-0.25, 0.25)));
      sc.set(1, h, 1);
      m.compose(new THREE.Vector3(x, y0, z), q, sc); stalks.setMatrixAt(i, m);
      const top = new THREE.Vector3(0, h, 0).applyQuaternion(q).add(new THREE.Vector3(x, y0, z));
      const r = R.range(0.05, 0.12);
      m.compose(top, new THREE.Quaternion(), sc.set(r, r * 1.2, r)); bulbs.setMatrixAt(i, m);
      bulbs.setColorAt(i, c.set(R() < 0.75 ? R.pick(['#3ff2ff', '#57ffd6', '#7fd8ff']) : R.pick(['#c77dff', '#ff8adf'])));
      this.bulbPos.push(top);
    }
    this.bulbs = bulbs;
    this.scene.add(stalks, bulbs);
  }

  _jellies(R) {
    const n = this.n(14, 6);
    const prof = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(Math.sin(t * Math.PI * 0.5) * (1 - t * 0.08) + (t > 0.9 ? (t - 0.9) * 0.8 : 0), Math.cos(t * Math.PI * 0.5) * 0.8 - 0.1)); }
    const bell = new THREE.LatheGeometry(prof, 24);
    const ph = new Float32Array(n), col = new Float32Array(n * 3);
    const pal = ['#ff9de6', '#b49bff', '#8ff0ff', '#ffc2f0'].map(c => new THREE.Color(c));
    this.jellyList = [];
    for (let i = 0; i < n; i++) {
      ph[i] = R() * TAU; const c = R.pick(pal); col.set([c.r, c.g, c.b], i * 3);
      this.jellyList.push({ p: new THREE.Vector3(R.range(-12, 12), R.range(-3, 9), R.range(-26, 2)), ph: ph[i], s: R.range(0.25, 0.6), drift: R.range(-0.08, 0.08), boost: 0, color: c });
    }
    bell.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
    bell.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    this.jellyBoost = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    bell.setAttribute('aBoost', this.jellyBoost);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute float aPh; attribute vec3 aCol; attribute float aBoost; uniform float uTime;
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vY; varying float vB;
        void main(){
          float pulse = sin(uTime * 1.5 + aPh);
          vec3 p = position;
          float rim = smoothstep(0.7, -0.1, p.y);
          p.xz *= 1.0 + pulse * 0.14 * rim;
          p.y *= 1.0 - pulse * 0.08;
          vY = position.y; vC = aCol; vB = aBoost;
          vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vW = wp.xyz; vN = normalize(mat3(instanceMatrix) * normal);
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vY; varying float vB;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
          float band = 0.5 + 0.5 * sin(atan(vW.z, vW.x) * 0.0 + vY * 18.0);
          vec3 col = vC * (0.08 + f * 0.75 + band * 0.06) * (1.0 + vB * 1.5);
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    this.jellies = new THREE.InstancedMesh(bell, mat, n);
    this.jellies.frustumCulled = false;
    this.scene.add(this.jellies);
    // tentacles: one line set for all
    this.tentPer = 7; this.tentSeg = 12;
    const total = n * this.tentPer * this.tentSeg * 2;
    this.tentPos = new Float32Array(total * 3);
    const tcol = new Float32Array(total * 3);
    let k = 0;
    for (let i = 0; i < n; i++) for (let t = 0; t < this.tentPer; t++) for (let sgi = 0; sgi < this.tentSeg * 2; sgi++) {
      const fade = 1 - Math.floor(sgi / 2) / this.tentSeg;
      const c = this.jellyList[i].color; tcol.set([c.r * fade * 0.6, c.g * fade * 0.6, c.b * fade * 0.6], k * 3); k++;
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.tentPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
    this.tentacles = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
    this.tentacles.frustumCulled = false;
    this.scene.add(this.tentacles);
  }

  _bubbles() {
    const n = 160;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) },
      vertexShader: `#include <fog_pars_vertex>
        varying vec3 vN; varying vec3 vW; void main(){ vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(instanceMatrix)*normal); vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `#include <fog_pars_fragment>
        varying vec3 vN; varying vec3 vW; void main(){ vec3 V=normalize(cameraPosition-vW); float f=pow(1.0-abs(dot(normalize(vN),V)),3.0); vec3 N=normalize(vN); float spec=pow(max(dot(N, normalize(vec3(0.3,1.0,0.4))),0.0),40.0);
        gl_FragColor=vec4(vec3(0.7,0.95,1.0)*(f*0.9+spec*1.2),1.0);
        #include <fog_fragment>
        ${CHUNK_END} }`,
    });
    this.bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat, n);
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleList = Array.from({ length: n }, () => ({ life: 0, p: new THREE.Vector3(), r: 0.03, ph: 0 }));
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.bubbleMesh.setMatrixAt(i, zero);
    this.bubbleNext = 0;
    this.vents = [new THREE.Vector3(-3.5, 0, -2), new THREE.Vector3(4.2, 0, -6), new THREE.Vector3(-1, 0, -14)].map(v => { v.y = seabed(v.x, v.z); return v; });
    this.ventT = 0;
    this.scene.add(this.bubbleMesh);
  }

  spawnBubble(at, r = 0.04, spread = 0.15) {
    const b = this.bubbleList[this.bubbleNext = (this.bubbleNext + 1) % this.bubbleList.length];
    b.life = 1; b.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread));
    b.r = r * (0.5 + Math.random()); b.ph = Math.random() * TAU; b.vy = 0.6 + Math.random() * 0.6;
  }

  _orb() {
    const g = new THREE.Group(); g.position.copy(ORB);
    this.orbMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uTime, uGlow: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: /* glsl */`
        ${GLSL_NOISE}
        uniform float uTime, uGlow; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.2);
          float swirl = snoise(vW * 4.0 + uTime * 0.4) * 0.5 + 0.5;
          vec3 col = vec3(0.45, 0.95, 1.0) * (f * 1.1 + swirl * 0.12) * uGlow;
          gl_FragColor = vec4(col, 1.0);
          ${CHUNK_END}
        }`,
    });
    this.orbShell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 24), this.orbMat);
    g.add(this.orbShell);
    this.orbCore = glowSprite('#8ff4ff', 1.1, 0.75); g.add(this.orbCore);
    // text card that lives inside the orb during the release
    this.textMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, color: '#e6fdff' });
    this.textCard = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), this.textMat);
    this.textCard.renderOrder = 10;
    g.add(this.textCard);
    this.orbCollider = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial()); this.orbCollider.visible = false; g.add(this.orbCollider);
    this.orb = g;
    this.scene.add(g);
  }

  enter() {
    // a slow descent from just beneath the surface
    const tl = this.timeline();
    const d = this.reduced ? 2.5 : 7;
    this.cam.pos.set(0, 13, 14);
    this.cam.lookTarget.set(0, -3, -10);
    for (let i = 0; i < 40; i++) setTimeout(() => this.ready && this.spawnBubble(this.cam.pos.clone().add(new THREE.Vector3(0, -1.5, -2.5)), 0.05, 1.8), i * 60);
    tl.to(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: d, ease: 'sine.inOut' }, 0)
      .to(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: d, ease: 'sine.inOut' }, 0);
    return tl;
  }

  update(dt) {
    super.update(dt);
    const t = this.time;
    for (const u of this.updaters) u(t);
    this.fish.update(dt, t);
    this.spirit?.update(dt, t);
    this._spiritHalo?.();
    this.heroSchool?.update(dt, t);
    // light rays sway
    this.rays.children.forEach(r => { r.rotation.z = r.userData.base + Math.sin(t * 0.15 + r.userData.ph) * 0.04; });
    // jellies drift and pulse upwards
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const tp = this.tentPos; let k = 0;
    this.jellyList.forEach((j, i) => {
      const pulse = Math.max(0, Math.sin(t * 1.5 + j.ph + 0.6));
      j.p.y += (0.05 + pulse * 0.22) * dt * (this.reduced ? 0.6 : 1) - 0.035 * dt;
      j.p.x += Math.sin(t * 0.1 + j.ph) * 0.05 * dt + j.drift * dt;
      if (j.p.y > 13) { j.p.y = -5; j.p.x = THREE.MathUtils.randFloat(-12, 12); j.p.z = THREE.MathUtils.randFloat(-26, -8); }
      j.boost *= Math.exp(-dt * 0.7);
      this.jellyBoost.array[i] = j.boost;
      q.setFromEuler(new THREE.Euler(Math.sin(t * 0.3 + j.ph) * 0.15, t * 0.05, Math.cos(t * 0.25 + j.ph) * 0.15));
      s.setScalar(j.s);
      m.compose(j.p, q, s);
      this.jellies.setMatrixAt(i, m);
      for (let a = 0; a < this.tentPer; a++) {
        const ang = (a / this.tentPer) * TAU;
        let px = j.p.x + Math.cos(ang) * j.s * 0.7, py = j.p.y - j.s * 0.05, pz = j.p.z + Math.sin(ang) * j.s * 0.7;
        for (let sgi = 0; sgi < this.tentSeg; sgi++) {
          const len = j.s * 0.22;
          const nx = px + Math.sin(t * 1.2 + sgi * 0.5 + ang + j.ph) * len * 0.35 - Math.cos(ang) * len * 0.05;
          const ny = py - len;
          const nz = pz + Math.cos(t * 1.0 + sgi * 0.45 + ang) * len * 0.3;
          tp[k++] = px; tp[k++] = py; tp[k++] = pz; tp[k++] = nx; tp[k++] = ny; tp[k++] = nz;
          px = nx; py = ny; pz = nz;
        }
      }
    });
    this.jellies.instanceMatrix.needsUpdate = true;
    this.jellyBoost.needsUpdate = true;
    this.tentacles.geometry.attributes.position.needsUpdate = true;
    // glow plant boosts decay
    const bb = this.bulbBoost.array; let any = false;
    for (let i = 0; i < bb.length; i++) if (bb[i] > 0.001) { bb[i] *= Math.exp(-dt * 0.9); any = true; }
    if (any) this.bulbBoost.needsUpdate = true;
    // bubbles
    this.ventT -= dt;
    if (this.ventT < 0) { this.ventT = 0.25 + Math.random() * 0.6; const v = this.vents[Math.floor(Math.random() * this.vents.length)]; this.spawnBubble(v, 0.035, 0.1); }
    this.bubbleList.forEach((b, i) => {
      if (b.life <= 0) { if (b.wasLive) { this.bubbleMesh.setMatrixAt(i, m.makeScale(0, 0, 0)); b.wasLive = false; } return; }
      b.wasLive = true;
      b.p.y += b.vy * dt; b.p.x += Math.sin(t * 6 + b.ph) * 0.12 * dt; b.p.z += Math.cos(t * 5 + b.ph) * 0.1 * dt;
      b.life -= dt * 0.08;
      if (b.p.y > SURFACE - 2) b.life = 0;
      const wob = 1 + Math.sin(t * 14 + b.ph) * 0.08;
      m.compose(b.p, q.identity(), s.set(b.r * wob, b.r / wob, b.r * wob));
      this.bubbleMesh.setMatrixAt(i, m);
    });
    this.bubbleMesh.instanceMatrix.needsUpdate = true;
    // orb bobs gently
    if (!this.releasing) {
      this.orb.position.set(ORB.x + Math.sin(t * 0.5) * 0.06, ORB.y + Math.sin(t * 0.8) * 0.1, ORB.z);
      this.orbMat.uniforms.uGlow.value = 0.9 + Math.sin(t * 1.3) * 0.15 + (this.hoverOrb ? 0.35 : 0);
      this.orbCore.material.opacity = 0.6 + Math.sin(t * 1.3) * 0.12 + (this.hoverOrb ? 0.2 : 0);
    }
    this.textCard.quaternion.copy(this.camera.quaternion);
    // release observing timer
    if (this._observeUntil && t > this._observeUntil) { this._observeUntil = 0; this.tween(this.cam, { followWeight: 0, duration: 2.5, ease: 'sine.inOut' }); }
  }

  // ---------- interaction ----------
  onHover(ndc) {
    if (this.releasing) return false;
    this.hoverOrb = !!this.pick(ndc, [this.orbCollider]);
    return this.hoverOrb || !!this.pick(ndc, [this.bulbs]) || !!this.pick(ndc, [this.fish.mesh]);
  }

  onTap(ndc) {
    if (this.releasing) return;
    const audio = this.ctx.audio;
    if (this.pick(ndc, [this.orbCollider])) { this.ctx.begin?.(); return; }
    const bulb = this.pick(ndc, [this.bulbs]);
    if (bulb) {
      const p = this.bulbPos[bulb.instanceId];
      this.bulbPos.forEach((b, i) => { const d = b.distanceTo(p); if (d < 2.2) this.bulbBoost.array[i] = Math.max(this.bulbBoost.array[i], 2.4 * (1 - d / 2.2) + (i === bulb.instanceId ? 1 : 0)); });
      this.bulbBoost.needsUpdate = true;
      for (let i = 0; i < 6; i++) this.spawnBubble(p, 0.025, 0.3);
      audio.sfx('touch', { freq: 1318.5 }); audio.sfx('bubble');
      return;
    }
    const fishHit = this.pick(ndc, [this.fish.mesh]);
    if (fishHit) {
      const f = this.fish.fish[fishHit.instanceId];
      f.boost = 1.5;
      this.cam.follow(f.p);
      this.tween(this.cam, { followWeight: 0.55, duration: 1.6, ease: 'sine.inOut' });
      this._observeUntil = this.time + 6;
      audio.sfx('touch', { freq: 987.77 });
      return;
    }
    this.raycaster.setFromCamera(ndc, this.camera);
    const jhit = this.raycaster.intersectObject(this.jellies)[0];
    if (jhit) { this.jellyList[jhit.instanceId].boost = 1.6; audio.sfx('chime', { freq: 1567.98 }); return; }
    // touching open water: a puff of bubbles, and the fish shy away
    const p = this.raycaster.ray.at(3.5, new THREE.Vector3());
    for (let i = 0; i < 14; i++) this.spawnBubble(p, 0.04, 0.4);
    this.fish.flee = { point: p, r: 4, until: this.time + 1.5 };
    audio.sfx('bubbles', { n: 6 });
  }

  focusInteraction() {
    this.cam.userEnabled = false;
    this.cam.reset();
    this.tween(this.cam.pos, { x: 0.6, y: -0.1, z: 8.6, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: ORB.x, y: ORB.y + 0.45, z: ORB.z, duration: 2.4, ease: 'sine.inOut' });
  }
  unfocusInteraction() {
    this.cam.userEnabled = true;
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 2.4, ease: 'sine.inOut' });
  }

  async release(text) {
    this.releasing = true;
    const audio = this.ctx.audio;
    // write inside the orb
    let tex = null, canvas = null;
    if (text) {
      ({ canvas } = drawText(text, { width: 512, height: 256, maxSize: 64, minSize: 22, maxLines: 4, color: '#ffffff', shadow: { color: 'rgba(20,90,120,0.9)', blur: 10 } }));
      tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      this.textMat.map = tex; this.textMat.needsUpdate = true;
    }
    text = null;

    // a glowing school waiting in the deep
    const deep = new THREE.Vector3(-2, -0.5, -24);
    const smat = fishMaterial({ light: UP, top: '#5fd6e6', belly: '#d8ffff', stripe: '#9ffcff', transparent: true });
    smat.uniforms.uOpacity.value = 0;
    const st = { cx: deep.x, cy: deep.y, cz: deep.z };
    this.spirit = new Schools({ material: smat, bounds: { min: new THREE.Vector3(-60, -6, -120), max: new THREE.Vector3(60, 12, 20) }, seed: 99, schools: [
      { center: deep, radius: 1.8, count: this.n(40, 22), speed: 1.3, scale: [0.3, 0.42], tints: ['#bff8ff', '#d8fffb'], glow: 1.8, path: (tt, out) => out.set(st.cx + Math.sin(tt * 1.2) * 1.5, st.cy + Math.sin(tt * 2) * 0.4, st.cz + Math.cos(tt * 1.2) * 1.5) },
    ] });
    this.scene.add(this.spirit.mesh);
    const halo = glowSprite('#6ff4ff', 7, 0); this.scene.add(halo);
    this._spiritHalo = () => { halo.position.copy(this.spirit.schools[0].target); halo.material.opacity = smat.uniforms.uOpacity.value * 0.35; };

    // the fish who will carry it
    const hmat = fishMaterial({ light: UP, top: '#3b7f98', belly: '#e0f6f8', stripe: '#9ffcff', transparent: true });
    this.heroSchool = new Schools({ material: hmat, bounds: { min: new THREE.Vector3(-99, -99, -99), max: new THREE.Vector3(99, 99, 99) }, seed: 5, schools: [
      { center: new THREE.Vector3(-9, 1.5, -4), radius: 0.1, count: 1, speed: 1, scale: [0.42, 0.42], tints: ['#dff2f6'], glow: 0.05 },
    ] });
    const hero = this.heroSchool.fish[0];
    this.scene.add(this.heroSchool.mesh);

    const Q = new THREE.Vector3(0.6, 0.9, 3.2);
    const approach = new THREE.CatmullRomCurve3([new THREE.Vector3(-10, 2.5, -6), new THREE.Vector3(-5, 1.6, -1), new THREE.Vector3(-1.6, 1.1, 2.0), Q.clone().add(new THREE.Vector3(-0.42, 0, 0))]);
    const leave = new THREE.CatmullRomCurve3([Q.clone().add(new THREE.Vector3(-0.42, 0, 0)), Q.clone().add(new THREE.Vector3(0.8, 0.2, -1.2)), new THREE.Vector3(2.5, 0.5, -8), new THREE.Vector3(1, -0.5, -20), deep.clone().add(new THREE.Vector3(1.5, 0.2, 2))]);
    const hs = { a: 0, b: 0, mode: 'approach' };
    const tan = new THREE.Vector3();
    hero.override = (f, dt) => {
      const curve = hs.mode === 'approach' ? approach : leave;
      const u = Math.min(hs.mode === 'approach' ? hs.a : hs.b, 0.999);
      const prev = f.p.clone();
      curve.getPointAt(u, f.p);
      curve.getTangentAt(u, tan);
      f.v.copy(tan).multiplyScalar(Math.max(0.6, prev.distanceTo(f.p) / Math.max(dt, 0.001)));
      if (hs.mode === 'idle') f.v.copy(tan).multiplyScalar(0.6);
    };

    const done = new Promise(resolve => {
      const tl = this.timeline({ onComplete: resolve });
      tl.to(this.textMat, { opacity: tex ? 1 : 0, duration: 2.2, ease: 'sine.out' }, 0.2);
      tl.to(this.orbMat.uniforms.uGlow, { value: 0.7, duration: 2, ease: 'sine.out' }, 0.2);
      tl.to(this.orbCore.material, { opacity: 0.25, duration: 2, ease: 'sine.out' }, 0.2);
      tl.to(this.orbMat.uniforms.uGlow, { value: 1.4, duration: 2, ease: 'sine.inOut' }, 6.5);
      tl.call(() => audio.sfx('chime', { freq: 1046.5 }), null, 0.3);
      // the orb lets go and drifts upward into open water
      tl.call(() => { audio.sfx('bubbles', { n: 10 }); for (let i = 0; i < 16; i++) this.spawnBubble(this.orb.position, 0.035, 0.5); }, null, 2.8);
      tl.to(this.orb.position, { x: Q.x, y: Q.y, z: Q.z, duration: 4.2, ease: 'sine.inOut' }, 2.8);
      tl.to(this.cam.lookTarget, { x: Q.x - 0.3, y: Q.y, z: Q.z, duration: 4.4, ease: 'sine.inOut' }, 2.8);
      // a fish notices, and comes close
      tl.to(hs, { a: 1, duration: 6.2, ease: 'sine.inOut' }, 3.0);
      // it drinks the light
      tl.call(() => audio.sfx('shimmer', { base: 523.25 }), null, 9.0);
      tl.to(this.orb.scale, { x: 0.05, y: 0.05, z: 0.05, duration: 1.6, ease: 'power2.in' }, 9.0);
      tl.to(this.orb.position, { x: Q.x - 0.42, duration: 1.6, ease: 'power2.in' }, 9.0);
      tl.to(this.textMat, { opacity: 0, duration: 1.2, ease: 'sine.in' }, 9.0);
      tl.to(hero, { glow: 2.4, duration: 1.8, ease: 'sine.inOut' }, 9.6);
      tl.to(hero, { scale: 0.5, duration: 1.8, ease: 'sine.inOut' }, 9.6);
      tl.call(() => { this.orb.visible = false; if (tex) { this.textMat.map = null; this.textMat.needsUpdate = true; tex.dispose(); wipe(canvas); } }, null, 10.7);
      // and carries it into the deep
      tl.call(() => { hs.mode = 'leave'; audio.sfx('swell', { notes: [50, 57, 62, 69], dur: 9 }); this.cam.follow(hero.p); }, null, 10.8);
      tl.to(this.cam, { followWeight: 0.8, duration: 2.5, ease: 'sine.inOut' }, 10.8);
      tl.to(hs, { b: 1, duration: 7, ease: 'sine.inOut' }, 10.8);
      tl.to(smat.uniforms.uOpacity, { value: 1, duration: 4, ease: 'sine.inOut' }, 13);
      tl.call(() => { hero.override = null; hero.school = this.spirit.schools[0]; this.spirit.schools[0].members.push(hero); hero.speed = 1.3; }, null, 17.8);
      // the school moves away into the blue
      tl.to(st, { cz: -80, cx: -10, cy: -3, duration: 10, ease: 'sine.in' }, 18.5);
      tl.to(this.cam, { fovTarget: this.cam.baseFov * 0.85, duration: 6, ease: 'sine.inOut' }, 18.5);
      tl.to([smat.uniforms.uOpacity, hmat.uniforms.uOpacity], { value: 0, duration: 4, ease: 'sine.in' }, 24.5);
      tl.to({}, { duration: 0.2 }, 28.5);
    });
    await done;
    this.scene.remove(this.spirit.mesh, this.heroSchool.mesh, halo);
    halo.material.dispose(); this._spiritHalo = null;
    this.spirit.mesh.geometry.dispose(); smat.dispose();
    this.heroSchool.mesh.geometry.dispose(); hmat.dispose();
    this.spirit = null; this.heroSchool = null;
    this.releasing = false;
  }

  afterFarewell() {
    this.cam.userEnabled = true;
    this.orb.visible = true; this.orb.scale.setScalar(0.01); this.orb.position.copy(ORB);
    this.orbMat.uniforms.uGlow.value = 1;
    this.tween(this.orb.scale, { x: 1, y: 1, z: 1, duration: 3, ease: 'sine.out', delay: 1 });
    this.tween(this.cam, { followWeight: 0, fovTarget: this.cam.baseFov, duration: 3.5, ease: 'sine.inOut', onComplete: () => this.cam.follow(null) });
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 3.5, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 3.5, ease: 'sine.inOut' });
  }

  dispose() {
    super.dispose();
  }
}

function mergeSimple(geos) {
  const pos = [], nor = [];
  for (const g of geos) {
    const n = g.index ? g.toNonIndexed() : g;
    pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array);
    g.dispose(); if (n !== g) n.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

void softTexture;
