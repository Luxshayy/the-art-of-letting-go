// THE RIVER OF MEMORIES — a slow river at dusk under cherry trees.
// Release: words on a petal; it falls from the branch, touches the water, and is carried into the mist.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, createDriftingPetals, createMistPlane, collectUpdaters, glowSprite, petalGeometry, CHUNK_END } from '../../effects/common.js';
import { createGrass, createTree, createTerrain } from '../../effects/vegetation.js';
import { Burst } from '../../effects/ReleaseEffects.js';
import { drawText, wipe } from '../../effects/TextCanvas.js';
import { GLSL_NOISE, fbm2 } from '../../utils/noise.js';
import { rng, smoothstep, TAU } from '../../utils/AnimationUtils.js';
import { soundscapes } from '../../audio/soundscapes.js';

const WY = -0.28;                          // water level
const HALF = 3.4;                          // river half-width
const cx = z => -1 + 4 * Math.sin(z * 0.03); // river centre line
const EYE = new THREE.Vector3(4.2, 1.6, 6);
const LOOK = new THREE.Vector3(-2.5, 0.4, -30);
const SUN = new THREE.Vector3(0.5, 0.06, -1).normalize();
const HERO_AT = new THREE.Vector3(); // set from the hero tree's blossom tips
const RIPPLES = 8;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

function ground(x, z) {
  const d = Math.abs(x - cx(z));
  const bank = -0.95 + smoothstep(2.6, 5.2, d) * 1.15;
  const hills = smoothstep(9, 40, d) * (2.5 + fbm2(x * 0.03, z * 0.03, 3, 5) * 5);
  return bank + hills + fbm2(x * 0.2, z * 0.2, 2, 9) * 0.08 * smoothstep(3, 6, d);
}

export default class RiverOfMemories extends BaseWorld {
  async build() {
    this.soundscape = soundscapes['river-of-memories'];
    this.bloom = { strength: 0.6, radius: 0.7, threshold: 0.7 };
    this.exposure = 1.0;
    const s = this.scene, R = rng(21);
    s.fog = new THREE.FogExp2(new THREE.Color('#b6a0c4'), 0.0115);
    this.camera.fov = this.portrait ? 70 : 54; this.camera.far = 1500; this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-1.0, 1.0], pitch: [-0.5, 0.45], parallax: 0.03 });

    s.add(new THREE.HemisphereLight('#c9b6e6', '#3b3350', 1.05));
    const sun = new THREE.DirectionalLight('#ffc2b0', 1.1); sun.position.copy(SUN).multiplyScalar(60); s.add(sun);

    s.add(createSky({ top: '#2c2d5c', mid: '#6d5b8f', horizon: '#f3b8b4', below: '#a58aa8', sunDir: SUN, sunColor: '#ffcfa8',
      sunSize: 0.0018, sunGlow: 0.75, stars: 0.35, cloud: 0.5, cloudColor: '#f6c3c0', cloudShade: '#7d6890', cloudSpeed: 0.6 }));
    s.add(createRidge({ radius: 420, height: 70, base: -6, top: '#8a7aa6', bottom: '#b49fbf', mist: '#c4aac6', seed: 4, freq: 1.8, arc: [-1.9, 1.9], sharp: 0.3 }));
    s.add(createRidge({ radius: 260, height: 34, base: -4, top: '#6f6290', bottom: '#9d89b0', mist: '#b9a0c2', seed: 9, freq: 2.6, arc: [-1.9, 1.9], sharp: 0.2 }));

    const gA = new THREE.Color('#4f5a46'), gB = new THREE.Color('#6d6a58'), mud = new THREE.Color('#3a3038');
    s.add(createTerrain({ size: 320, segments: Math.round(170 * this.quality.segments), center: [0, -110], heightFn: ground,
      colorFn: (x, z, y, c) => { c.copy(gA).lerp(gB, fbm2(x * 0.08, z * 0.08, 2, 3) * 0.5 + 0.5); c.lerp(mud, smoothstep(0.0, -0.6, y)); } }));
    this._water();
    s.add(createGrass({
      count: this.n(26000, 9000), uTime: this.uTime, seed: 4,
      place: (i, r) => { const z = i % 3 ? r.range(-12, 12) : r.range(-34, -12), x = cx(z) + r.sign() * r.range(3.3, 13); const y = ground(x, z); if (y < WY + 0.05) return null; return { x, y, z, hs: Math.abs(x - cx(z)) < 4 ? 0.7 : 1 }; },
      height: [0.16, 0.42], width: [0.02, 0.04], root: '#2c3530', tip: '#7c8e72', dry: '#8f8a86',
      sunDir: SUN, sunColor: '#ffc0a8', ambient: '#8c8aa8', sway: 0.28, translucency: 0.9,
    }));
    this._trees(R);
    this._floaters(R);
    this._heroPetal();

    s.add(createDriftingPetals({ count: this.n(240, 80), box: [[-14, -0.2, -36], [14, 7, 10]], wind: [-0.25, -0.02, -0.35], fall: 0.16, scale: 0.05,
      colors: ['#ffd9e3', '#fff1f4', '#f7c4d2', '#f3b0c4'], light: SUN, lightColor: '#ffd0c0', ambient: '#9a86a6' }));
    s.add(createMotes({ count: this.n(140, 50), box: [[-9, 0, -20], [9, 2.5, 7]], colors: ['#fff0c8', '#ffe0ec'], size: [0.02, 0.045], rise: 0.03, sway: 0.6, twinkle: 1, sizeAtten: 240 }));
    for (let i = 0; i < 4; i++) {
      const z = -55 - i * 22;
      const m = createMistPlane({ width: 90, height: 9, color: i % 2 ? '#e8c6d2' : '#d8c0d8', opacity: 0.5 - i * 0.06, speed: 0.02, scale: 0.03 });
      m.position.set(cx(z), WY + 2.4, z); s.add(m);
    }
    this.burst = new Burst({ geometry: petalGeometry(1, 0.66, true), color: '#ffe0ea', count: 70, scale: 0.05, gravity: -0.25 });
    s.add(this.burst.mesh);

    this.updaters = collectUpdaters(s);
    this.cam.setPose(EYE, LOOK);
  }

  _water() {
    this.ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0));
    this.ripI = 0;
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime, uSun: { value: SUN }, uRip: { value: this.ripples },
        uZen: { value: new THREE.Color('#4f4a82') }, uHor: { value: new THREE.Color('#c98fa6') }, uSunCol: { value: new THREE.Color('#ffd2b0') }, uDeep: { value: new THREE.Color('#1d1b30') } },
      vertexShader: `#include <fog_pars_vertex>
        varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; vec4 mvPosition=viewMatrix*vec4(vW,1.0); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uTime; uniform vec3 uSun, uZen, uHor, uSunCol, uDeep; uniform vec4 uRip[${RIPPLES}];
        varying vec3 vW;
        void main(){
          vec2 p = vW.xz;
          float c = -1.0 + 4.0 * sin(p.y * 0.03);
          float off = p.x - c;
          vec2 f = vec2(off, p.y + uTime * 0.5);
          float n1 = snoise(vec3(f * vec2(0.8, 0.3), uTime * 0.12));
          float n2 = snoise(vec3(f * vec2(2.8, 1.0), uTime * 0.25));
          vec3 N = vec3(n1 * 0.05 + n2 * 0.025, 1.0, n2 * 0.04 + n1 * 0.02);
          float rip = 0.0;
          for (int i = 0; i < ${RIPPLES}; i++) {
            vec4 r = uRip[i];
            float age = uTime - r.z;
            if (age > 0.0 && age < 7.0) {
              vec2 dv = p - r.xy; dv.y += age * 0.45; // ripples drift with the current
              float d = length(dv);
              float front = age * 0.85;
              float env = smoothstep(front + 0.5, front, d) * smoothstep(front - 2.2, front, d) * exp(-age * 0.6) * r.w;
              float w = sin((d - front) * 15.0) * env;
              N.xz += normalize(dv + 1e-4) * w * 0.22;
              rip += abs(w);
            }
          }
          N = normalize(N);
          vec3 V = normalize(cameraPosition - vW);
          vec3 Rf = reflect(-V, N);
          vec3 sky = mix(uHor, uZen, smoothstep(0.0, 0.45, Rf.y));
          float sd = max(dot(Rf, uSun), 0.0);
          sky += uSunCol * (pow(sd, 90.0) * 1.3 + pow(sd, 8.0) * 0.18);
          // the banks and blossoms mirrored near the edges
          float edge = smoothstep(1.6, HALF_W, abs(off));
          float bl = smoothstep(0.1, 0.6, snoise(vec3(p * 0.35, 3.0)) * 0.5 + 0.5);
          vec3 bankRefl = mix(vec3(0.17, 0.15, 0.2), vec3(0.72, 0.5, 0.6), bl * 0.55);
          vec3 refl = mix(sky, bankRefl, edge * 0.85);
          float fres = clamp(0.15 + 0.7 * pow(1.0 - max(dot(N, V), 0.0), 3.0), 0.0, 0.85);
          vec3 col = mix(uDeep, refl, fres);
          col += uSunCol * rip * 0.12;
          // a faint foam line where water meets the bank
          col += vec3(0.9, 0.85, 0.95) * smoothstep(HALF_W - 0.25, HALF_W, abs(off)) * smoothstep(HALF_W + 0.5, HALF_W, abs(off)) * 0.06;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`.replaceAll('HALF_W', HALF.toFixed(2)),
    });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat);
    w.rotation.x = -Math.PI / 2; w.position.set(0, WY, -150);
    this.water = w;
    this.scene.add(w);
  }

  ripple(x, z, strength = 1) {
    this.ripples[this.ripI].set(x, z, this.time, strength);
    this.ripI = (this.ripI + 1) % RIPPLES;
  }

  _trees(R) {
    const blossom = ['#ffd6e2', '#f9c2d3', '#ffe8ef', '#f4b0c6', '#fff4f7'];
    const spots = [[6.2, -3.2, -0.3, 1.05], [-7.6, -3, 0.3, 1], [8.2, -14, -0.2, 0.9], [-8, -18, 0.2, 1.1], [8.6, -27, -0.3, 1], [-7.4, -33, 0.3, 0.9], [8.8, -43, -0.2, 1], [-8.2, -52, 0.2, 1]];
    const count = Math.min(spots.length, this.n(spots.length, 5));
    for (let i = 0; i < count; i++) {
      const [ox, z, lean, k] = spots[i];
      const x = cx(z) + ox;
      const t = createTree({ seed: 30 + i * 7, height: 6.5 * k, trunkRadius: 0.24, levels: 4, spread: 0.95, lean: new THREE.Vector3(lean, 0, 0), uTime: this.uTime,
        bark: '#3e2f33', leafColors: blossom, blobSize: 0.42, blobsPerTip: 15, sway: 0.012, droop: 0.5, leafEmissive: '#3a2430', sprinkle: 7, sprinkleSize: 0.085, leafDetail: i === 0 ? 2 : 1 });
      t.group.position.set(x, ground(x, z) - 0.1, z);
      this.scene.add(t.group);
      if (i === 0) { this.heroTree = t.group; this.heroTips = t.tips; }
    }
    // the petal hangs from the lowest blossom tip that reaches over the water
    const want = new THREE.Vector3(cx(-2.4) + 3.0, 2.3, -1.6);
    let best = null, bestScore = Infinity;
    for (const tip of this.heroTips) {
      const w = tip.clone().add(this.heroTree.position);
      const score = w.distanceTo(want) + Math.max(0, w.y - 3.0) * 2;
      if (score < bestScore) { bestScore = score; best = w; }
    }
    HERO_AT.copy(best).add(new THREE.Vector3(0, -0.45, 0));
  }

  _floaters(R) {
    const n = this.n(260, 90);
    const g = petalGeometry(1, 0.66, true); g.rotateX(-Math.PI / 2);
    this.floatMesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#2a1a22' }), n);
    this.floatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.floatMesh.frustumCulled = false;
    const c = new THREE.Color(), cols = ['#ffd9e3', '#fff1f4', '#f7c4d2', '#f3b0c4'];
    this.floaters = [];
    for (let i = 0; i < n; i++) {
      this.floaters.push({ z: R.range(-130, 12), u: R.range(-0.92, 0.92), rot: R() * TAU, spin: R.range(-0.25, 0.25), s: R.range(0.07, 0.12), ph: R() * TAU, push: new THREE.Vector2() });
      this.floatMesh.setColorAt(i, c.set(R.pick(cols)));
    }
    this.scene.add(this.floatMesh);
  }

  _heroPetal() {
    const g = new THREE.Group();
    this.inkCanvas = document.createElement('canvas'); this.inkCanvas.width = 512; this.inkCanvas.height = 640;
    this.inkTex = new THREE.CanvasTexture(this.inkCanvas); this.inkTex.colorSpace = THREE.SRGBColorSpace;
    this.petalMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uInk: { value: 0 }, uGlow: { value: 0.25 }, uText: { value: this.inkTex }, uOpacity: { value: 1 }, uTime: this.uTime },
      vertexShader: `#include <fog_pars_vertex>
        varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uInk, uGlow, uOpacity, uTime; uniform sampler2D uText;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){
          // shape uv: x in [-0.41, 0.41], y in [0, 1] (tip at 1)
          float edge = smoothstep(0.0, 0.32, 0.41 - abs(vUv.x) - (vUv.y > 0.8 ? (vUv.y - 0.8) * 0.9 : 0.0));
          vec3 base = mix(vec3(0.93, 0.46, 0.64), vec3(1.0, 0.76, 0.84), edge);
          base = mix(base, vec3(0.9, 0.42, 0.6), smoothstep(0.3, 0.0, vUv.y) * 0.8);
          float vein = smoothstep(0.012, 0.0, abs(vUv.x - sin(vUv.y * 3.0) * 0.02)) * 0.08;
          base -= vein;
          vec3 L = normalize(vec3(-0.3, 0.6, 0.7));
          float lam = 0.55 + 0.45 * abs(dot(normalize(vN), L));
          vec3 col = base * lam * 0.62 + vec3(1.0, 0.62, 0.75) * uGlow * 0.55 * (0.5 + 0.5 * edge);
          vec2 tuv = vec2(0.5 - vUv.x / 0.74, 1.0 - (vUv.y - 0.08) / 0.84); // the petal hangs tip-down
          float ink = 0.0;
          if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) ink = texture2D(uText, tuv).a * uInk;
          col = mix(col, vec3(0.3, 0.1, 0.2), ink * 0.95);
          gl_FragColor = vec4(col, uOpacity);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const petal = new THREE.Mesh(petalGeometry(1, 0.66, true), this.petalMat);
    petal.scale.setScalar(0.4);
    petal.rotation.x = -0.35; // a little cupped towards the light
    petal.rotation.z = Math.PI; // base up, held by the stem
    petal.position.y = -0.2; // hang from the stem
    g.add(petal);
    this.petal = petal;
    this.stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.5, 5), new THREE.MeshLambertMaterial({ color: '#5a3a3c' }));
    this.stem.position.y = 0.2; g.add(this.stem);
    this.petalGlow = glowSprite('#ff9fc0', 1.3, 0.12); this.petalGlow.renderOrder = 5; this.petalGlow.position.y = -0.2; g.add(this.petalGlow);
    this.heroCollider = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial()); this.heroCollider.visible = false; this.heroCollider.position.y = -0.2; g.add(this.heroCollider);
    g.position.copy(HERO_AT);
    g.lookAt(EYE.x, HERO_AT.y, EYE.z);
    this.hero = g;
    this.heroRest = { pos: g.position.clone(), quat: g.quaternion.clone() };
    this.scene.add(g);
  }

  enter() {
    // the view drifts down the bank towards the water, as if arriving on foot
    const tl = this.timeline();
    const d = this.reduced ? 2.5 : 6.5;
    this.cam.pos.set(7, 3.2, 13);
    this.cam.lookTarget.set(-4, 3, -30);
    tl.to(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: d, ease: 'sine.inOut' }, 0)
      .to(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: d, ease: 'sine.inOut' }, 0)
      .call(() => this.ripple(cx(-6) + 1, -6, 0.8), null, d * 0.6);
    return tl;
  }

  update(dt) {
    super.update(dt);
    const t = this.time;
    for (const u of this.updaters) u(t);
    this.burst.update(dt, -0.2);
    // petals on the water drift with the current
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      const speed = 0.5 * (1 - f.u * f.u * 0.6);
      f.z -= speed * dt;
      f.rot += f.spin * dt;
      f.u += f.push.x * dt / HALF; f.z += f.push.y * dt;
      f.push.multiplyScalar(Math.exp(-dt * 1.5));
      f.u = Math.max(-0.95, Math.min(0.95, f.u));
      if (f.z < -135) { f.z = 14; f.u = (Math.random() * 2 - 1) * 0.9; }
      const x = cx(f.z) + f.u * HALF;
      _e.set(Math.sin(t * 1.2 + f.ph) * 0.06, f.rot, Math.cos(t * 1.1 + f.ph) * 0.06);
      _m.compose(_v.set(x, WY + 0.012 + Math.sin(t * 1.5 + f.ph) * 0.006, f.z), _q.setFromEuler(_e), _s.setScalar(f.s));
      this.floatMesh.setMatrixAt(i, _m);
    }
    this.floatMesh.instanceMatrix.needsUpdate = true;
    if (!this.releasing && this.hero) {
      // the petal sways gently on its stem
      this.hero.rotation.z = Math.sin(t * 0.9) * 0.05;
      this.petalMat.uniforms.uGlow.value += (((this.hoverHero ? 0.45 : 0.25) + Math.sin(t * 1.4) * 0.04) - this.petalMat.uniforms.uGlow.value) * Math.min(1, dt * 3);
    }
    if (this._heroTick) this._heroTick(dt, t);
  }

  _pushFloaters(x, z, r = 2.2, k = 1) {
    for (const f of this.floaters) {
      const fx = cx(f.z) + f.u * HALF;
      const dx = fx - x, dz = f.z - z, d = Math.hypot(dx, dz);
      if (d < r && d > 0.001) f.push.set(f.push.x + dx / d * (1 - d / r) * k, f.push.y + dz / d * (1 - d / r) * k);
    }
  }

  onHover(ndc) {
    if (this.releasing) return false;
    this.hoverHero = !!this.pick(ndc, [this.heroCollider]);
    return this.hoverHero;
  }

  onTap(ndc) {
    if (this.releasing) return;
    if (this.pick(ndc, [this.heroCollider])) { this.ctx.begin?.(); return; }
    const p = this.rayPlane(ndc, new THREE.Plane(new THREE.Vector3(0, 1, 0), -WY));
    if (p && Math.abs(p.x - cx(p.z)) < HALF && p.distanceTo(this.camera.position) < 60) {
      this.ripple(p.x, p.z, 1);
      this._pushFloaters(p.x, p.z, 2.4, 1.2);
      this.ctx.audio.sfx('ripple');
      return;
    }
    // touching the bank or trees shakes loose a few petals
    if (p) {
      this.raycaster.setFromCamera(ndc, this.camera);
      const at = this.raycaster.ray.at(Math.min(9, p.distanceTo(this.camera.position)), new THREE.Vector3());
      at.y = Math.max(at.y, 1.5);
      this.burst.emit(at, 10, 0.6, 0.5, ['#ffd9e3', '#fff1f4', '#f7c4d2']);
      this.ctx.audio.sfx('whoosh', { dur: 0.7, gain: 0.02 });
      this.ctx.audio.sfx('touch', { freq: 1046.5 });
    }
  }

  focusInteraction() {
    this.cam.userEnabled = false; this.cam.reset();
    const look = HERO_AT.clone().add(new THREE.Vector3(0, -0.2, 0));
    const toCam = new THREE.Vector3(EYE.x - HERO_AT.x, 0, EYE.z - HERO_AT.z).normalize();
    const pos = look.clone().addScaledVector(toCam, this.portrait ? 1.25 : 1.1).add(new THREE.Vector3(0, 0.05, 0));
    this.tween(this.cam.pos, { x: pos.x, y: pos.y, z: pos.z, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: look.x, y: look.y, z: look.z, duration: 2.4, ease: 'sine.inOut' });
  }
  unfocusInteraction() {
    this.cam.userEnabled = true;
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 2.4, ease: 'sine.inOut' });
  }

  async release(text) {
    this.releasing = true;
    const audio = this.ctx.audio;
    const u = this.petalMat.uniforms;
    const ink = this.inkCanvas.getContext('2d');
    ink.clearRect(0, 0, 512, 640);
    if (text) {
      const { canvas } = drawText(text, { width: 430, height: 440, maxSize: 96, minSize: 30, maxLines: 6, color: '#fff', family: '"Cormorant", Georgia, serif', style: 'italic', weight: 400, padding: 0.04 });
      ink.drawImage(canvas, 41, 110);
      wipe(canvas);
    }
    text = null;
    this.inkTex.needsUpdate = true;

    const g = this.hero;
    const lz = HERO_AT.z + 0.6, land = new THREE.Vector3(cx(lz) + 1.7, WY + 0.015, lz);
    const start = g.position.clone();
    const fall = new THREE.CatmullRomCurve3([start, start.clone().add(new THREE.Vector3(-0.25, -0.5, 0.15)), new THREE.Vector3((start.x + land.x) / 2 + 0.3, 0.9, (start.z + land.z) / 2 + 0.25), land.clone().add(new THREE.Vector3(0.15, 0.35, 0.1)), land]);
    const st = { fall: 0, flow: 0, flat: 0, z: land.z, u: (land.x - cx(land.z)) / HALF };
    const qRest = g.quaternion.clone();
    const qFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0.4, 0));
    const startZ = land.z, endZ = -88;
    this._heroTick = (dt, t) => {
      if (st.flow <= 0) {
        if (st.fall > 0) fall.getPointAt(Math.min(st.fall, 1), g.position);
        // flutter while falling, settling flat onto the water
        const fl = Math.sin(st.fall * Math.PI) ;
        _q.copy(qRest).slerp(qFlat, st.flat);
        g.quaternion.copy(_q);
        g.rotateZ(Math.sin(t * 3.1) * 0.35 * fl);
        g.rotateX(Math.sin(t * 2.3 + 1) * 0.25 * fl);
      } else {
        st.z = startZ + (endZ - startZ) * st.flow;
        st.u += (-0.1 - st.u) * Math.min(1, dt * 0.15);
        g.position.set(cx(st.z) + st.u * HALF, WY + 0.015 + Math.sin(t * 1.4) * 0.006, st.z);
        g.quaternion.copy(qFlat); g.rotateY(t * 0.05);
        // the petal leaves a soft wake
        if ((this._wakeT = (this._wakeT || 0) - dt) < 0) { this._wakeT = 1.6; this.ripple(g.position.x, g.position.z, 0.35); }
        // keep it readable as a small light as it drifts away
        const dist = g.position.distanceTo(this.camera.position);
        this.petalGlow.scale.setScalar(Math.max(0.9, dist * 0.06));
        // far away, let the glow sit just above the water so banks don't swallow it
        g.updateMatrixWorld();
        this.petalGlow.position.copy(g.worldToLocal(_v.copy(g.position).add(_s.set(0, Math.min(0.6, dist * 0.008), 0))));
        this.petalGlow.material.depthTest = dist < 20;
      }
    };

    const done = new Promise(resolve => {
      const tl = this.timeline({ onComplete: resolve });
      tl.to(u.uInk, { value: 1, duration: 2.2, ease: 'sine.out' }, 0.2);
      tl.to(u.uGlow, { value: 0.3, duration: 2.4, ease: 'sine.inOut' }, 0.2);
      tl.to(u.uGlow, { value: 0.6, duration: 4, ease: 'sine.inOut' }, 10);
      tl.to(this.petalGlow.material, { opacity: 0.85, duration: 6, ease: 'sine.inOut' }, 12);
      tl.to(this.petalGlow.material, { opacity: 0.3, duration: 2.4 }, 0.2);
      tl.call(() => audio.sfx('shimmer', { base: 783.99 }), null, 0.4);
      // it lets go of the branch
      tl.call(() => { audio.sfx('whoosh', { dur: 0.9, gain: 0.025 }); audio.sfx('touch', { freq: 1174.7 }); this.stem.visible = false; this.cam.follow(g); this.burst.emit(HERO_AT.clone().add(new THREE.Vector3(0, 0.45, 0)), 8, 0.4, 0.3, ['#ffd9e3', '#fff1f4']); }, null, 3.6);
      tl.to(this.cam, { followWeight: 0.55, duration: 2.5, ease: 'sine.inOut' }, 3.6);
      tl.to(this.petal.position, { y: 0, duration: 1.2 }, 3.6);
      tl.to(this.petalGlow.position, { y: 0, duration: 1.2 }, 3.6);
      tl.to(st, { fall: 1, duration: this.reduced ? 3 : 5.2, ease: 'sine.inOut' }, 3.7);
      tl.to(st, { flat: 1, duration: 4.5, ease: 'sine.inOut' }, 4.4);
      tl.to(this.petal.scale, { x: 0.3, y: 0.3, z: 0.3, duration: 5, ease: 'sine.inOut' }, 4);
      tl.to(this.petal.rotation, { x: 0, duration: 4, ease: 'sine.inOut' }, 4);
      tl.to(this.petalGlow.scale, { x: 0.9, y: 0.9, duration: 5, ease: 'sine.inOut' }, 4);
      tl.to(this.cam.pos, { x: EYE.x - 0.2, y: EYE.y + 0.15, z: EYE.z - 0.6, duration: 5, ease: 'sine.inOut' }, 3.8);
      // it touches the water: the words soften away
      tl.call(() => { this.ripple(land.x, land.z, 1.3); this._pushFloaters(land.x, land.z, 2.5, 0.8); audio.sfx('ripple'); audio.sfx('chime', { freq: 1046.5 }); }, null, 3.7 + (this.reduced ? 3 : 5.2));
      tl.to(u.uInk, { value: 0, duration: 3.5, ease: 'sine.inOut' }, 9.2);
      // carried downstream; the camera walks a little way along the bank
      tl.to(st, { flow: 1, duration: this.reduced ? 16 : 21, ease: 'power1.inOut' }, 9.4);
      tl.call(() => audio.sfx('swell', { notes: [55, 62, 67, 71], dur: 10 }), null, 10);
      tl.to(this.cam, { followWeight: 0.82, duration: 4, ease: 'sine.inOut' }, 9.4);
      tl.to(this.cam.pos, { x: 3.3, y: 2.7, z: 3.2, duration: 14, ease: 'sine.inOut' }, 10);
      tl.to(this.cam, { fovTarget: this.cam.baseFov * 0.8, duration: 12, ease: 'sine.inOut' }, 14);
      tl.to(u.uOpacity, { value: 0, duration: 4, ease: 'sine.in' }, 26.5);
      tl.to(this.petalGlow.material, { opacity: 0, duration: 4, ease: 'sine.in' }, 26.5);
      tl.to({}, { duration: 0.5 }, 30.4);
    });
    await done;
    this._heroTick = null;
    ink.clearRect(0, 0, 512, 640); this.inkTex.needsUpdate = true;
    this.releasing = false;
  }

  afterFarewell() {
    this.cam.userEnabled = true;
    // a new petal opens on the branch
    const g = this.hero;
    g.position.copy(this.heroRest.pos); g.quaternion.copy(this.heroRest.quat);
    this.petal.position.y = -0.2; this.petalGlow.position.set(0, -0.2, 0); this.stem.visible = true;
    const u = this.petalMat.uniforms;
    u.uInk.value = 0; u.uGlow.value = 0.25; u.uOpacity.value = 0;
    this.petal.scale.setScalar(0.05); this.petal.rotation.x = -0.35;
    this.tween(this.petal.scale, { x: 0.4, y: 0.4, z: 0.4, duration: 3, ease: 'sine.out', delay: 1.5 });
    this.tween(u.uOpacity, { value: 1, duration: 2, delay: 1.5 });
    this.petalGlow.scale.setScalar(1.3); this.petalGlow.material.depthTest = true;
    this.tween(this.petalGlow.material, { opacity: 0.12, duration: 3, delay: 1.5 });
    this.tween(this.cam, { followWeight: 0, fovTarget: this.cam.baseFov, duration: 4, ease: 'sine.inOut', onComplete: () => this.cam.follow(null) });
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 4.5, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 4.5, ease: 'sine.inOut' });
  }

  dispose() {
    wipe(this.inkCanvas);
    super.dispose();
  }
}
