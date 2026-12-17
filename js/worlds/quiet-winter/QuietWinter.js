// THE QUIET WINTER — a moonlit clearing in a snowy pine forest.
// Release: words pressed into the snow; a breeze, heavier snow, and the surface is smooth again.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, createMistPlane, collectUpdaters, glowSprite, CHUNK_END } from '../../effects/common.js';
import { createTerrain } from '../../effects/vegetation.js';
import { drawText, wipe } from '../../effects/TextCanvas.js';
import { mergeParts, M } from '../../utils/geometry.js';
import { GLSL_NOISE, fbm2 } from '../../utils/noise.js';
import { rng, smoothstep } from '../../utils/AnimationUtils.js';
import { soundscapes } from '../../audio/soundscapes.js';

const EYE_H = 1.65;
const START = new THREE.Vector3(0, 0, 6);
const LOOK = new THREE.Vector3(0, 1.4, -30);
const MOON = new THREE.Vector3(0.38, 0.42, -1).normalize();
const WALK_R = 8.5;
const PRINTS = 80;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

function ground(x, z) {
  const r = Math.hypot(x, z + 2);
  return fbm2(x * 0.05, z * 0.05, 3, 17) * 1.4 * smoothstep(7, 28, r) + fbm2(x * 0.3, z * 0.3, 2, 4) * 0.06 + smoothstep(18, 60, r) * 3;
}

const SNOW_V = /* glsl */`
  #include <fog_pars_vertex>
  varying vec3 vW; varying vec3 vN;
  void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const SNOW_F = /* glsl */`
  #include <fog_pars_fragment>
  ${GLSL_NOISE}
  uniform vec3 uMoon; uniform float uTime;
  varying vec3 vW; varying vec3 vN;
  void main(){
    vec3 N = normalize(vN + vec3(snoise(vW * 1.3) * 0.06, 0.0, snoise(vW * 1.3 + 7.0) * 0.06));
    vec3 V = normalize(cameraPosition - vW);
    float lam = max(dot(N, uMoon), 0.0);
    vec3 shade = vec3(0.22, 0.3, 0.5);
    vec3 lit = vec3(0.78, 0.86, 1.0);
    vec3 col = mix(shade, lit, smoothstep(0.0, 0.8, lam)) * 0.85;
    col += vec3(0.1, 0.14, 0.24) * (1.0 - N.y); // sky bounce
    // glints that catch the moon as the view moves
    vec3 cell = floor(vW * 28.0);
    float h = hash13(cell);
    float glint = step(0.993, h) * pow(max(dot(reflect(-uMoon, N), V), 0.0), 3.0) * (0.6 + 0.4 * sin(uTime * 2.0 + h * 90.0 + dot(V, vec3(40.0))));
    col += vec3(0.9, 0.95, 1.0) * glint * 2.2 * smoothstep(40.0, 4.0, length(cameraPosition - vW));
    gl_FragColor = vec4(col, 1.0);
    #include <fog_fragment>
    ${CHUNK_END}
  }`;

export default class QuietWinter extends BaseWorld {
  async build() {
    this.soundscape = soundscapes['quiet-winter'];
    this.bloom = { strength: 0.5, radius: 0.6, threshold: 0.78 };
    this.exposure = 1.0;
    const s = this.scene, R = rng(5);
    s.fog = new THREE.FogExp2(new THREE.Color('#25335a'), 0.028);
    this.camera.fov = this.portrait ? 70 : 54; this.camera.far = 1500; this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-1.1, 1.1], pitch: [-0.5, 0.6], parallax: 0.025 });

    s.add(new THREE.HemisphereLight('#7f96d4', '#2a3460', 1.9));
    const moon = new THREE.DirectionalLight('#c4d6ff', 2.6); moon.position.copy(MOON).multiplyScalar(60); s.add(moon);

    s.add(createSky({ top: '#070c22', mid: '#16244c', horizon: '#3b4f80', below: '#1b2547', sunDir: MOON, sunColor: '#dfe8ff',
      sunSize: 0.00065, sunGlow: 0.32, stars: 1.1, milky: 0.6, cloud: 0.18, cloudColor: '#56689a', cloudShade: '#1b2548', cloudSpeed: 0.4 }));
    const mg = glowSprite('#c4d4ff', 120, 0.06); mg.position.copy(MOON).multiplyScalar(1000); s.add(mg);
    s.add(createRidge({ radius: 520, height: 120, base: -4, top: '#506a9c', bottom: '#2a3a66', mist: '#2c3c66', seed: 8, freq: 2, snow: 1, snowColor: '#a9bde4', arc: [-2.6, 2.6], sharp: 0.7 }));
    s.add(createRidge({ radius: 300, height: 50, base: -2, top: '#33466f', bottom: '#25345c', mist: '#27375f', seed: 15, freq: 3, snow: 0.7, snowColor: '#8ea4cf', arc: [-2.6, 2.6], sharp: 0.5 }));

    this.snowMat = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMoon: { value: MOON }, uTime: this.uTime }, vertexShader: SNOW_V, fragmentShader: SNOW_F });
    this.terrain = createTerrain({ size: 260, segments: Math.round(180 * this.quality.segments), center: [0, -40], heightFn: ground, colorFn: (x, z, y, c) => c.set('#ffffff'), material: this.snowMat });
    s.add(this.terrain);
    this._forest(R);

    this.snow = createMotes({ count: this.n(2600, 900), box: [[-18, -1, -26], [18, 12, 10]], colors: ['#ffffff', '#e6eeff', '#dce6ff'], size: [0.025, 0.06], rise: -0.55, sway: 0.5, twinkle: 0.3, opacity: 0.9, blending: THREE.NormalBlending, sizeAtten: 300 });
    this.heavy = createMotes({ count: this.n(4200, 1400), box: [[-12, -1, -14], [12, 9, 10]], colors: ['#ffffff', '#eef3ff'], size: [0.035, 0.08], rise: -0.9, sway: 0.9, twinkle: 0.15, opacity: 0, blending: THREE.NormalBlending, seed: 7, sizeAtten: 300 });
    s.add(this.snow, this.heavy);
    for (let i = 0; i < 3; i++) {
      const m = createMistPlane({ width: 200, height: 10, color: '#5a70a6', opacity: 0.22 - i * 0.04, speed: 0.01, scale: 0.02 });
      m.position.set(0, 0.5 + i, -32 - i * 18); s.add(m);
    }
    this._prints();
    this._writing();
    this.walkTo = null;
    this.feet = START.clone();
    this.updaters = collectUpdaters(s);
    this.cam.setPose(this._eye(START), LOOK);
  }

  _eye(p) { return new THREE.Vector3(p.x, ground(p.x, p.z) + EYE_H, p.z); }

  _forest(R) {
    // one pine: stacked drooping tiers, snow on the upper faces
    const parts = [{ geo: new THREE.CylinderGeometry(0.06, 0.12, 1.4, 6), color: '#2a221f', matrix: M.t(0, 0.7, 0) }];
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const r = 1.5 * (1 - t * 0.78), h = 1.15 - t * 0.45, y = 0.9 + i * 0.9;
      const cone = new THREE.ConeGeometry(r, h, 9, 1, true);
      parts.push({ geo: cone, color: '#24463f', matrix: M.chain(M.t(0, y, 0), M.r(0, i * 0.7, 0)) });
      const cap = new THREE.ConeGeometry(r * 0.9, h * 0.55, 9, 1, true);
      parts.push({ geo: cap, color: '#dfe8fa', matrix: M.chain(M.t(0, y + h * 0.26, 0), M.r(0, i * 0.7 + 0.3, 0)) });
    }
    parts.push({ geo: new THREE.ConeGeometry(0.22, 0.6, 7), color: '#e8eefb', matrix: M.t(0, 0.9 + tiers * 0.9 - 0.1, 0) });
    const geo = mergeParts(parts);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const n = this.n(260, 110);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const c = new THREE.Color();
    let k = 0;
    for (let tries = 0; k < n && tries < n * 6; tries++) {
      const a = R() * Math.PI * 2, r = R.range(9, 70) * (0.6 + 0.4 * R());
      const x = Math.sin(a) * r, z = -2 + Math.cos(a) * r;
      if (Math.hypot(x, z + 2) < 10.5) continue;     // keep the clearing open
      if (z > 10 && Math.abs(x) < 10) continue;      // and the view behind the visitor less crowded
      const s = R.range(0.75, 1.55) * (r > 30 ? 1.3 : 1);
      _m.compose(_v.set(x, ground(x, z) - 0.2, z), _q.setFromAxisAngle(_v.clone().set(0, 1, 0), R() * 6.28), _s.set(s * R.range(0.85, 1.1), s, s * R.range(0.85, 1.1)));
      mesh.setMatrixAt(k, _m);
      mesh.setColorAt(k, c.setHSL(0.6, 0.15, R.range(0.75, 1)));
      k++;
    }
    mesh.count = k;
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
    this.pines = mesh;
  }

  _prints() {
    const g = new THREE.PlaneGeometry(0.16, 0.32); g.rotateX(-Math.PI / 2);
    const born = new Float32Array(PRINTS).fill(-1000);
    this.printBorn = new THREE.InstancedBufferAttribute(born, 1);
    g.setAttribute('aBorn', this.printBorn);
    this.printMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime, uFill: { value: 0 } },
      vertexShader: `#include <fog_pars_vertex>
        attribute float aBorn; uniform float uTime; varying vec2 vUv; varying float vAge;
        void main(){ vUv = uv; vAge = uTime - aBorn; vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        uniform float uFill; varying vec2 vUv; varying float vAge;
        void main(){
          vec2 p = vUv - 0.5;
          float sole = smoothstep(0.5, 0.36, length(vec2(p.x * 2.4, (p.y - 0.12) * 1.5)));
          float heel = smoothstep(0.5, 0.34, length(vec2(p.x * 2.6, (p.y + 0.27) * 2.6)));
          float a = max(sole, heel) * 0.42 * smoothstep(0.0, 0.4, vAge) * (1.0 - smoothstep(40.0, 90.0, vAge)) * (1.0 - uFill);
          gl_FragColor = vec4(vec3(0.16, 0.22, 0.4), a);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    this.printMesh = new THREE.InstancedMesh(g, this.printMat, PRINTS);
    this.printMesh.frustumCulled = false;
    for (let i = 0; i < PRINTS; i++) this.printMesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.printI = 0; this.stepSide = 1; this.stepAcc = 0;
    this.scene.add(this.printMesh);
  }

  _footprint(p, dir) {
    const side = (this.stepSide = -this.stepSide);
    const right = _v.set(-dir.z, 0, dir.x).multiplyScalar(0.13 * side);
    const x = p.x + right.x, z = p.z + right.z;
    _q.setFromAxisAngle(_s.set(0, 1, 0), Math.atan2(dir.x, dir.z) + Math.PI);
    _m.compose(_v.set(x, ground(x, z) + 0.01, z), _q, _s.set(1, 1, 1));
    this.printMesh.setMatrixAt(this.printI, _m);
    this.printBorn.array[this.printI] = this.time;
    this.printI = (this.printI + 1) % PRINTS;
    this.printMesh.instanceMatrix.needsUpdate = true;
    this.printBorn.needsUpdate = true;
    this.ctx.audio.sfx('crunch', { pan: side * 0.2 });
  }

  _writing() {
    // a subdivided patch that hugs the snow; the words are shaded into it as grooves
    this.inkCanvas = document.createElement('canvas'); this.inkCanvas.width = 1024; this.inkCanvas.height = 512;
    this.inkTex = new THREE.CanvasTexture(this.inkCanvas);
    this.patchMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uText: { value: this.inkTex }, uPress: { value: 0 }, uCover: { value: 0 }, uTime: this.uTime, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 512) } },
      vertexShader: `#include <fog_pars_vertex>
        varying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = viewMatrix * modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform sampler2D uText; uniform float uPress, uCover, uTime; uniform vec2 uTexel;
        varying vec2 vUv;
        float depth(vec2 uv){ return texture2D(uText, uv).a; }
        void main(){
          float reveal = 1.0 - smoothstep(uPress * 1.15 - 0.12, uPress * 1.15, vUv.x);
          // snow settles unevenly into the grooves
          float n = snoise(vec3(vUv * vec2(14.0, 7.0), 2.0)) * 0.5 + 0.5;
          float fill = smoothstep(n - 0.2, n + 0.05, uCover * 1.25);
          float d = depth(vUv) * reveal * (1.0 - fill);
          float dx = depth(vUv + vec2(uTexel.x * 3.0, uTexel.y * 3.0)) * reveal * (1.0 - fill);
          float rim = clamp((d - dx) * 3.0, -1.0, 1.0);
          vec3 shadow = vec3(0.13, 0.19, 0.38);
          vec3 lit = vec3(0.92, 0.96, 1.0);
          vec3 col = rim > 0.0 ? shadow : lit;
          float a = d * 0.62 + abs(rim) * 0.35;
          gl_FragColor = vec4(mix(shadow, col, abs(rim)), clamp(a, 0.0, 0.85));
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    this.patch = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6, 32, 16), this.patchMat);
    this.patch.visible = false;
    this.scene.add(this.patch);
  }

  /** Lay the writing patch on the snow just in front of where the visitor stands. */
  _placePatch() {
    const fwd = _v.copy(this.cam.lookTarget).sub(this.camera.position); fwd.y = 0; fwd.normalize();
    const c = this.feet.clone().addScaledVector(fwd, 2.2);
    const yaw = Math.atan2(fwd.x, fwd.z);
    const P = this.patch.geometry.attributes.position;
    const base = new THREE.PlaneGeometry(3.2, 1.6, 32, 16).attributes.position;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI);
    const p = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      // the plane lies flat, text reading from the visitor's side
      p.set(base.getX(i), 0, -base.getY(i)).applyQuaternion(q).add(c);
      P.setXYZ(i, p.x, ground(p.x, p.z) + 0.012, p.z);
    }
    P.needsUpdate = true;
    this.patch.geometry.computeBoundingSphere();
    this.patchCenter = c;
  }

  enter() {
    // the view lowers from the treetops into the clearing as snow begins
    const tl = this.timeline();
    const d = this.reduced ? 2.5 : 7;
    const eye = this._eye(START);
    this.cam.pos.set(eye.x, eye.y + 9, eye.z + 6);
    this.cam.lookTarget.set(0, 4, -30);
    tl.to(this.cam.pos, { x: eye.x, y: eye.y, z: eye.z, duration: d, ease: 'sine.inOut' }, 0)
      .to(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: d, ease: 'sine.inOut' }, 0);
    return tl;
  }

  update(dt) {
    super.update(dt);
    const t = this.time;
    for (const u of this.updaters) u(t);
    // walking
    if (this.walkTo && !this.releasing) {
      const to = (this._to ||= new THREE.Vector3()).copy(this.walkTo).sub(this.feet); to.y = 0;
      const dist = to.length();
      if (dist < 0.05) { this.walkTo = null; }
      else {
        const stepLen = Math.min(dist, dt * 1.15);
        const dir = to.normalize();
        this.feet.addScaledVector(dir, stepLen);
        this.stepAcc += stepLen;
        if (this.stepAcc > 0.62) { this.stepAcc = 0; this._footprint(this.feet, dir); }
        const eye = this._eye(this.feet);
        const bob = Math.sin(this.feet.distanceTo(this.walkStart) * 5.1) * 0.025;
        this.cam.pos.set(eye.x, eye.y + bob, eye.z);
        // keep looking the same way while walking
        this.cam.lookTarget.addScaledVector(dir, stepLen);
      }
    }
  }

  onHover(ndc) {
    if (this.releasing) return false;
    const p = this._snowPoint(ndc);
    return !!p;
  }

  _snowPoint(ndc) {
    // march along the view ray until it dips below the snow (cheaper than a mesh raycast)
    this.raycaster.setFromCamera(ndc, this.camera);
    const { origin, direction } = this.raycaster.ray;
    if (direction.y > -0.02) return null;
    const p = new THREE.Vector3();
    for (let t = 0.5; t < 22; t += 0.2) {
      p.copy(origin).addScaledVector(direction, t);
      if (p.y < ground(p.x, p.z)) return p;
    }
    return null;
  }

  onTap(ndc) {
    if (this.releasing) return;
    const p = this._snowPoint(ndc);
    if (!p) { this.ctx.audio.sfx('chime', { freq: 1567.98 }); return; }
    // walk there, staying inside the clearing
    const off = _v.set(p.x, 0, p.z + 2);
    if (off.length() > WALK_R) off.setLength(WALK_R);
    this.walkTo = new THREE.Vector3(off.x, 0, off.z - 2);
    this.walkStart = this.feet.clone();
  }

  focusInteraction() {
    this.walkTo = null;
    this.cam.userEnabled = false; this.cam.reset();
    this._placePatch();
    const c = this.patchCenter;
    const eye = this._eye(this.feet);
    this.tween(this.cam.pos, { x: eye.x, y: eye.y - 0.15, z: eye.z, duration: 2.2, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: c.x, y: ground(c.x, c.z), z: c.z, duration: 2.2, ease: 'sine.inOut' });
  }
  unfocusInteraction() {
    this.cam.userEnabled = true;
    const eye = this._eye(this.feet);
    const fwd = _v.copy(this.patchCenter).sub(this.feet); fwd.y = 0; fwd.normalize();
    const look = this.feet.clone().addScaledVector(fwd, 36); look.y = LOOK.y;
    this.tween(this.cam.pos, { x: eye.x, y: eye.y, z: eye.z, duration: 2.2, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: look.x, y: look.y, z: look.z, duration: 2.2, ease: 'sine.inOut' });
  }

  async release(text) {
    this.releasing = true;
    const audio = this.ctx.audio;
    const u = this.patchMat.uniforms;
    const ink = this.inkCanvas.getContext('2d');
    ink.clearRect(0, 0, 1024, 512);
    if (text) {
      const { canvas } = drawText(text, { width: 1024, height: 512, maxSize: 120, minSize: 44, maxLines: 4, color: '#fff', family: '"Cormorant", Georgia, serif', style: 'italic', weight: 400, shadow: { color: '#fff', blur: 6 }, padding: 0.06 });
      ink.drawImage(canvas, 0, 0);
      wipe(canvas);
    }
    text = null;
    this.inkTex.needsUpdate = true;
    u.uPress.value = 0; u.uCover.value = 0;
    this.patch.visible = true;
    const snowU = this.snow.material.uniforms, heavyU = this.heavy.material.uniforms;
    const printU = this.printMat.uniforms;

    const done = new Promise(resolve => {
      const tl = this.timeline({ onComplete: resolve });
      // the words are pressed in, one stroke after another
      tl.to(u.uPress, { value: 1, duration: this.reduced ? 2 : 3.4, ease: 'none' }, 0.3);
      for (let i = 0; i < 7; i++) tl.call(() => audio.sfx('crunch', { pan: -0.3 + i * 0.1 }), null, 0.4 + i * 0.45);
      // a breeze moves through the clearing
      tl.call(() => audio.sfx('whoosh', { dur: 3.2, gain: 0.06 }), null, 5.2);
      tl.to(snowU.uSway, { value: 2.2, duration: 2.5, ease: 'sine.inOut' }, 5.2);
      tl.to(snowU.uSway, { value: 0.5, duration: 4, ease: 'sine.inOut' }, 9);
      // heavier snow begins to fall
      tl.to(heavyU.uOpacity, { value: 0.95, duration: 3, ease: 'sine.inOut' }, 6.2);
      tl.to(heavyU.uSway, { value: 1.6, duration: 2, ease: 'sine.inOut' }, 6.2);
      tl.to(this.scene.fog, { density: 0.042, duration: 4, ease: 'sine.inOut' }, 6.2);
      tl.call(() => audio.sfx('swell', { notes: [50, 57, 62, 66], dur: 10 }), null, 7);
      // lift the gaze a little so the falling snow shows against the trees, words still in view
      const fwd = this.patchCenter.clone().sub(this.feet).setY(0).normalize();
      const mid = this.patchCenter.clone().addScaledVector(fwd, 3.2);
      tl.to(this.cam.lookTarget, { x: mid.x, y: ground(mid.x, mid.z) + 0.55, z: mid.z, duration: 4, ease: 'sine.inOut' }, 6.4);
      // the snow fills the words until the surface is smooth again
      tl.to(u.uCover, { value: 1, duration: this.reduced ? 6 : 9, ease: 'sine.inOut' }, 7.5);
      tl.to(printU.uFill, { value: 1, duration: 8, ease: 'sine.inOut' }, 8);
      tl.to(heavyU.uOpacity, { value: 0, duration: 4, ease: 'sine.inOut' }, 16.5);
      tl.to(this.scene.fog, { density: 0.028, duration: 4, ease: 'sine.inOut' }, 16.5);
      tl.call(() => audio.sfx('chime', { freq: 1174.7 }), null, 17);
      // the view rises slowly to the moon over the trees
      const eye = this._eye(this.feet);
      const moonLook = eye.clone().addScaledVector(MOON, 40);
      tl.to(this.cam.lookTarget, { x: (moonLook.x + this.patchCenter.x) / 2, y: moonLook.y * 0.55, z: (moonLook.z + this.patchCenter.z) / 2 - 10, duration: 6, ease: 'sine.inOut' }, 16.5);
      tl.to(this.cam.pos, { y: eye.y, duration: 4, ease: 'sine.inOut' }, 16.5);
      tl.to({}, { duration: 0.5 }, 21.5);
    });
    await done;
    this.patch.visible = false;
    ink.clearRect(0, 0, 1024, 512); this.inkTex.needsUpdate = true;
    // footprints are gone with the words; start fresh
    this.printBorn.array.fill(-1000); this.printBorn.needsUpdate = true;
    this.printMat.uniforms.uFill.value = 0;
    this.releasing = false;
  }

  afterFarewell() {
    this.cam.userEnabled = true;
    const eye = this._eye(this.feet);
    const look = new THREE.Vector3(this.feet.x, LOOK.y, this.feet.z - 36);
    this.tween(this.cam.pos, { x: eye.x, y: eye.y, z: eye.z, duration: 4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: look.x, y: look.y, z: look.z, duration: 4, ease: 'sine.inOut' });
  }

  resetView() {
    super.resetView();
    this.walkTo = null;
  }

  dispose() {
    wipe(this.inkCanvas);
    super.dispose();
  }
}
