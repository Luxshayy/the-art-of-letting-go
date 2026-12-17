// THE SKY OF LANTERNS — a hilltop at night above a still lake, the sky full of rising lanterns.
// Release: words inked on a paper lantern; it lights, lifts, and becomes one small light among the stars.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, collectUpdaters, glowSprite, softTexture, CHUNK_END } from '../../effects/common.js';
import { createGrass, createTerrain } from '../../effects/vegetation.js';
import { drawText, wipe } from '../../effects/TextCanvas.js';
import { GLSL_NOISE, fbm2 } from '../../utils/noise.js';
import { rng, TAU, smoothstep } from '../../utils/AnimationUtils.js';
import { soundscapes } from '../../audio/soundscapes.js';

const EYE = new THREE.Vector3(0, 1.65, 6);
const LOOK = new THREE.Vector3(0, 7, -40);
const LAKE_Y = -34;
const MOON = new THREE.Vector3(-0.55, 0.32, -1).normalize();
const SPOT = new THREE.Vector3(0.55, 0, 1.6);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

function hill(x, z) {
  const edge = smoothstep(-4, -26, z + Math.abs(x) * 0.15);
  return fbm2(x * 0.05, z * 0.05, 3, 41) * 0.6 - edge * 40 + Math.abs(x) * 0.02 * (1 - edge);
}

const LANTERN_V = /* glsl */`
  #include <fog_pars_vertex>
  attribute vec4 aSeed; attribute float aBoost;
  uniform float uTime;
  varying vec2 vUv; varying float vFlick; varying float vBoost; varying vec3 vN; varying vec3 vW;
  void main(){
    vUv = uv;
    vFlick = 0.82 + 0.18 * sin(uTime * (6.0 + aSeed.x * 5.0) + aSeed.y * 40.0) * sin(uTime * 2.3 + aSeed.z * 20.0);
    vBoost = aBoost;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vW = wp.xyz; vN = normalize(mat3(instanceMatrix) * normal);
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const LANTERN_F = /* glsl */`
  #include <fog_pars_fragment>
  varying vec2 vUv; varying float vFlick; varying float vBoost; varying vec3 vN; varying vec3 vW;
  void main(){
    float rib = smoothstep(0.02, 0.0, abs(fract(vUv.x * 8.0) - 0.5) - 0.47);
    float heat = mix(1.25, 0.55, vUv.y);
    vec3 warm = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.75, 0.42), vUv.y * 0.6 + 0.2);
    vec3 V = normalize(cameraPosition - vW);
    float through = 0.65 + 0.35 * abs(dot(normalize(vN), V));
    vec3 col = warm * heat * through * vFlick * (1.0 + vBoost * 0.9) * 1.6;
    col *= 1.0 - rib * 0.45;
    gl_FragColor = vec4(col, 1.0);
    #include <fog_fragment>
    ${CHUNK_END}
  }`;

export default class SkyOfLanterns extends BaseWorld {
  async build() {
    this.soundscape = soundscapes['sky-of-lanterns'];
    this.bloom = { strength: 0.9, radius: 0.75, threshold: 0.42 };
    this.exposure = 1.1;
    const s = this.scene, R = rng(13);
    s.fog = new THREE.FogExp2(new THREE.Color('#161c40'), 0.0017);
    this.camera.fov = this.portrait ? 72 : 55; this.camera.far = 2000; this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-1.0, 1.0], pitch: [-0.35, 0.95], parallax: 0.03 });

    s.add(new THREE.HemisphereLight('#3a4a86', '#0e0f22', 0.9));
    const moon = new THREE.DirectionalLight('#9fb2ff', 0.5); moon.position.copy(MOON).multiplyScalar(50); s.add(moon);

    this.sky = createSky({
      top: '#050820', mid: '#121a46', horizon: '#3b3466', below: '#0c0f26',
      sunDir: MOON, sunColor: '#d8e2ff', sunSize: 0.00045, sunGlow: 0.16, stars: 1.25, milky: 1, cloud: 0.32,
      cloudColor: '#3c3a6c', cloudShade: '#0f1334', cloudSpeed: 0.5, radius: 1500,
    });
    s.add(this.sky);
    const moonGlow = glowSprite('#b9c6ff', 70, 0.07); moonGlow.position.copy(MOON).multiplyScalar(1200); s.add(moonGlow);

    // mountains around the lake
    s.add(createRidge({ radius: 900, height: 230, base: LAKE_Y - 10, top: '#22264f', bottom: '#2c2b58', mist: '#3a3566', seed: 6, freq: 1.6, sharp: 0.7, arc: [-2.2, 2.2] }));
    s.add(createRidge({ radius: 620, height: 140, base: LAKE_Y - 6, top: '#171a3e', bottom: '#1f1f46', mist: '#2f2c5c', seed: 12, freq: 2.4, sharp: 0.6, arc: [-2.2, 2.2] }));
    s.add(createRidge({ radius: 380, height: 60, base: LAKE_Y - 4, top: '#0e1130', bottom: '#14163a', mist: '#262552', seed: 19, freq: 3.4, sharp: 0.4, arc: [-2.2, 2.2] }));

    this._lake();
    // hilltop meadow
    const gA = new THREE.Color('#141a2e'), gB = new THREE.Color('#1f2a3a');
    s.add(createTerrain({ size: 240, segments: Math.round(140 * this.quality.segments), center: [0, -60], heightFn: hill,
      colorFn: (x, z, y, c) => c.copy(gA).lerp(gB, fbm2(x * 0.1, z * 0.1, 2, 3) * 0.5 + 0.5) }));
    this.grass = createGrass({
      count: this.n(14000, 5000), uTime: this.uTime, seed: 3,
      place: (i, r) => { const x = r.range(-14, 14), z = r.range(-7, 8); if (Math.hypot(x - SPOT.x, z - SPOT.z) < 0.7) return null; return { x, y: hill(x, z), z }; },
      height: [0.18, 0.5], width: [0.02, 0.04], root: '#0b1020', tip: '#2b3a4e', dry: '#3a3a4a',
      sunDir: new THREE.Vector3(0, 0.25, -1), sunColor: '#ffb070', ambient: '#3a4570', sway: 0.25, translucency: 0.8,
    });
    s.add(this.grass);
    this._stones(R);

    this._lanterns(R);
    this._heroLantern();
    s.add(createMotes({ count: this.n(80, 30), box: [[-10, 0.2, -6], [10, 2.2, 7]], colors: ['#ffd98a', '#fff0b0'], size: [0.025, 0.05], rise: 0.04, sway: 0.7, twinkle: 1, sizeAtten: 220 }));
    this._shootingStars();
    this.updaters = collectUpdaters(s);
    this.cam.setPose(EYE, LOOK);
  }

  _lake() {
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime, uMoon: { value: MOON } },
      vertexShader: `#include <fog_pars_vertex>
        varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; vec4 mvPosition=viewMatrix*vec4(vW,1.0); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uTime; uniform vec3 uMoon; varying vec3 vW;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float n = snoise(vec3(vW.xz * 0.05, uTime * 0.05)) * 0.5 + snoise(vec3(vW.xz * 0.2, uTime * 0.12)) * 0.25;
          vec3 N = normalize(vec3(n * 0.03, 1.0, n * 0.02));
          vec3 Rf = reflect(-V, N);
          vec3 sky = mix(vec3(0.16, 0.13, 0.3), vec3(0.03, 0.05, 0.16), smoothstep(0.0, 0.4, Rf.y));
          float m = pow(max(dot(Rf, uMoon), 0.0), 400.0) * 1.5;
          vec3 col = sky * 0.75 + vec3(0.85, 0.9, 1.0) * m;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat);
    lake.rotation.x = -Math.PI / 2; lake.position.y = LAKE_Y;
    this.scene.add(lake);
  }

  _stones(R) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#2c3248' }), 9);
    const m = new THREE.Matrix4();
    // a flat stone where the lantern rests, and a few around it
    const list = [[SPOT.x, SPOT.z, 0.55, 0.16], [-2.2, 2.5, 0.4, 0.3], [2.9, 1.2, 0.3, 0.25], [-3.8, -1.5, 0.6, 0.4], [1.9, 3.9, 0.2, 0.15]];
    list.forEach(([x, z, r, h], i) => { m.compose(new THREE.Vector3(x, hill(x, z) - h * 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 3, 0)), new THREE.Vector3(r, h, r * 0.85)); mesh.setMatrixAt(i, m); });
    mesh.count = list.length;
    this.scene.add(mesh);
    SPOT.y = hill(SPOT.x, SPOT.z) + 0.16 * 0.68;
  }

  _lanterns(R) {
    const n = this.n(1100, 360);
    const body = new THREE.CylinderGeometry(0.3, 0.24, 0.72, 12, 1, true);
    const top = new THREE.CylinderGeometry(0.03, 0.3, 0.12, 12, 1, true); top.translate(0, 0.42, 0);
    const geo = mergeTwo(body, top);
    this.lSeed = new Float32Array(n * 4);
    this.lBoost = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.lBoost.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) this.lSeed.set([R(), R(), R(), R()], i * 4);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(this.lSeed, 4));
    geo.setAttribute('aBoost', this.lBoost);
    const mat = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime }, vertexShader: LANTERN_V, fragmentShader: LANTERN_F });
    this.lanternMesh = new THREE.InstancedMesh(geo, mat, n);
    this.lanternMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lanternMesh.frustumCulled = false;
    this.lanternMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3000);
    this.lanterns = [];
    for (let i = 0; i < n; i++) {
      const near = i < n * 0.14;
      const x = near ? R.range(-30, 30) : R.range(-280, 280);
      const z = near ? R.range(-60, -10) : R.range(-520, -50);
      this.lanterns.push({ p: new THREE.Vector3(x, near ? R.range(LAKE_Y + 8, 70) : R.range(LAKE_Y + 5, 190), z), vy: R.range(0.35, 1.1), ph: R() * TAU, sway: R.range(0.2, 0.6), s: R.range(0.95, 1.35), boost: 0, push: new THREE.Vector3() });
    }
    // halos: glow points that also make far lanterns read as light
    const hp = new Float32Array(n * 3);
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage));
    hg.setAttribute('aSeed', new THREE.BufferAttribute(this.lSeed, 4));
    this.hBoost = new THREE.BufferAttribute(this.lBoost.array, 1).setUsage(THREE.DynamicDrawUsage);
    hg.setAttribute('aBoost', this.hBoost);
    const haloMat = (mirror) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.uTime, uMap: { value: softTexture() }, uPx: { value: Math.min(window.devicePixelRatio, 2) }, uLake: { value: LAKE_Y }, uMirror: { value: mirror ? 1 : 0 } },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute vec4 aSeed; attribute float aBoost; uniform float uTime, uPx, uLake, uMirror; varying float vA;
        void main(){
          vec3 p = position;
          vA = (0.75 + 0.25 * sin(uTime * (5.0 + aSeed.x * 4.0) + aSeed.y * 30.0)) * (1.0 + aBoost);
          if (uMirror > 0.5) { p.y = 2.0 * uLake - p.y; p.x += sin(uTime * 0.8 + p.z * 0.1) * 0.6; vA *= 0.35 * step(uLake, position.y); }
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(2.6 * 300.0 * uPx / max(-mvPosition.z, 1.0), 1.5, 220.0) * (uMirror > 0.5 ? 1.3 : 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        uniform sampler2D uMap; uniform float uMirror; varying float vA;
        void main(){
          vec2 pc = gl_PointCoord; if (uMirror > 0.5) pc.y = 0.5 + (pc.y - 0.5) * 0.55;
          float a = texture2D(uMap, pc).a;
          gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * a * vA * 0.55, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    this.halos = new THREE.Points(hg, haloMat(false)); this.halos.frustumCulled = false;
    this.reflections = new THREE.Points(hg, haloMat(true)); this.reflections.frustumCulled = false;
    this.scene.add(this.lanternMesh, this.halos, this.reflections);
  }

  _heroLantern() {
    const g = new THREE.Group();
    const prof = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(0.2 + Math.sin(t * Math.PI) * 0.09 - t * 0.03, t * 0.62)); }
    const geo = new THREE.LatheGeometry(prof, 40);
    this.inkCanvas = document.createElement('canvas'); this.inkCanvas.width = 1536; this.inkCanvas.height = 512;
    this.inkTex = new THREE.CanvasTexture(this.inkCanvas); this.inkTex.colorSpace = THREE.SRGBColorSpace;
    this.paper = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uLight: { value: 0 }, uInk: { value: 0 }, uText: { value: this.inkTex }, uTime: this.uTime, uHover: { value: 0 } },
      vertexShader: `#include <fog_pars_vertex>
        varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uLight, uInk, uTime, uHover; uniform sampler2D uText;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){
          float fib = snoise(vec3(vUv * vec2(60.0, 20.0), 1.0)) * 0.04 + snoise(vec3(vUv * vec2(8.0, 3.0), 2.0)) * 0.05;
          float rib = smoothstep(0.015, 0.0, abs(fract(vUv.x * 10.0) - 0.5) - 0.48);
          vec3 paper = vec3(0.86, 0.8, 0.68) + fib;
          vec3 V = normalize(cameraPosition - vW);
          float lam = max(dot(normalize(vN), normalize(vec3(-0.4, 0.5, 0.6))), 0.0);
          vec3 unlit = paper * vec3(0.9, 0.85, 0.78) * (0.05 + lam * 0.1) + vec3(0.3, 0.2, 0.08) * uHover * 0.18;
          // light spreads upward from the flame
          float spread = smoothstep(uLight * 1.35, uLight * 1.35 - 0.45, vUv.y) * uLight;
          vec3 warm = mix(vec3(1.0, 0.45, 0.14), vec3(1.0, 0.78, 0.45), vUv.y) * (1.6 - vUv.y * 0.7);
          float flick = 0.92 + 0.08 * sin(uTime * 9.0) * sin(uTime * 3.7);
          vec3 col = mix(unlit, warm * vec3(1.0, 0.82, 0.62) * 0.95 * flick, spread);
          col *= 1.0 - rib * 0.35;
          // the words: dark ink at first, then only a faint shadow as the light grows
          float ink = texture2D(uText, vUv).a * uInk;
          col = mix(col, col * 0.12, ink * (1.0 - spread * 0.85));
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const body = new THREE.Mesh(geo, this.paper);
    body.rotation.y = Math.PI;
    g.add(body);
    const frame = new THREE.MeshLambertMaterial({ color: '#2a1c14' });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 6, 40), frame); r1.rotation.x = Math.PI / 2; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 40), frame); r2.rotation.x = Math.PI / 2; r2.position.y = 0.62; g.add(r2);
    this.flame = glowSprite('#ffb15a', 0.25, 0); this.flame.position.y = 0.1; g.add(this.flame);
    this.heroHalo = glowSprite('#ff9a45', 2.6, 0); this.heroHalo.position.y = 0.32; g.add(this.heroHalo);
    this.heroLight = new THREE.PointLight('#ffa050', 0, 9, 1.6); this.heroLight.position.y = 0.3; g.add(this.heroLight);
    this.heroCollider = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 8), new THREE.MeshBasicMaterial()); this.heroCollider.visible = false; this.heroCollider.position.y = 0.32; g.add(this.heroCollider);
    g.position.copy(SPOT);
    this.hero = g;
    this.scene.add(g);
  }

  _shootingStars() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: `uniform float uA; varying vec2 vUv; void main(){ float a = pow(vUv.x, 3.0) * smoothstep(0.5, 0.0, abs(vUv.y - 0.5)); gl_FragColor = vec4(vec3(0.85,0.9,1.0) * a * uA * 1.5, 1.0); ${CHUNK_END} }`,
    });
    this.star = new THREE.Mesh(new THREE.PlaneGeometry(60, 0.6), mat);
    this.star.visible = false;
    this.scene.add(this.star);
    this.starT = 4;
  }

  shoot(dir = null) {
    if (this.star.visible) return;
    const d = dir || new THREE.Vector3(THREE.MathUtils.randFloat(-0.7, 0.7), THREE.MathUtils.randFloat(0.3, 0.7), -1).normalize();
    const p = d.clone().multiplyScalar(700);
    this.star.position.copy(p);
    this.star.lookAt(this.camera.position);
    this.star.rotateZ(THREE.MathUtils.randFloat(-0.6, -0.2) + (Math.random() < 0.5 ? Math.PI : 0));
    this.star.visible = true;
    const u = this.star.material.uniforms.uA;
    const dirv = new THREE.Vector3(1, 0, 0).applyQuaternion(this.star.quaternion);
    const start = p.clone();
    this.tween({ k: 0 }, { k: 1, duration: 1.1, ease: 'sine.in', onUpdate() { const k = this.targets()[0].k; u.value = Math.sin(k * Math.PI); }, onComplete: () => { this.star.visible = false; } });
    this.tween(this.star.position, { x: start.x + dirv.x * 90, y: start.y + dirv.y * 90, z: start.z + dirv.z * 90, duration: 1.1, ease: 'none' });
  }

  enter() {
    // a slow ascent: from looking down at the dark lake up into the lights
    const tl = this.timeline();
    const d = this.reduced ? 2.5 : 7;
    this.cam.pos.set(0, 0.9, 7.5);
    this.cam.lookTarget.set(0, -30, -40);
    tl.to(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: d, ease: 'sine.inOut' }, 0)
      .to(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: d, ease: 'sine.inOut' }, 0);
    return tl;
  }

  update(dt) {
    super.update(dt);
    const t = this.time;
    for (const u of this.updaters) u(t);
    const m = _m, q = _q, e = _e, sc = _s;
    const hp = this.halos.geometry.attributes.position.array;
    const heroP = this.releasing ? this.hero.position : null;
    this.lanterns.forEach((L, i) => {
      L.p.y += L.vy * dt;
      L.p.x += (Math.sin(t * 0.08 + L.ph) * 0.4 + 0.25) * dt;
      L.p.z += Math.cos(t * 0.06 + L.ph) * 0.2 * dt;
      // neighbours react gently to the newly released lantern
      if (heroP) {
        const d = L.p.distanceTo(heroP);
        if (d < 14) { L.boost = Math.max(L.boost, (1 - d / 14) * 0.9); L.push.addScaledVector(_v.subVectors(L.p, heroP).normalize(), (1 - d / 14) * dt * 0.8); }
      }
      L.p.addScaledVector(L.push, dt); L.push.multiplyScalar(Math.exp(-dt * 0.6));
      L.boost *= Math.exp(-dt * 0.5);
      if (L.p.y > 200) { L.p.y = LAKE_Y + 2; L.boost = 0; if (L.p.z > -30) L.p.z -= 30; } // new ones come up from the valley
      this.lBoost.array[i] = L.boost;
      e.set(Math.sin(t * 0.7 + L.ph) * 0.06 * L.sway, 0, Math.cos(t * 0.6 + L.ph) * 0.06 * L.sway);
      q.setFromEuler(e);
      m.compose(L.p, q, sc.setScalar(L.s));
      this.lanternMesh.setMatrixAt(i, m);
      hp[i * 3] = L.p.x; hp[i * 3 + 1] = L.p.y; hp[i * 3 + 2] = L.p.z;
    });
    this.lanternMesh.instanceMatrix.needsUpdate = true;
    this.lBoost.needsUpdate = true; this.hBoost.needsUpdate = true;
    this.halos.geometry.attributes.position.needsUpdate = true;
    // occasional shooting star
    this.starT -= dt;
    if (this.starT < 0) { this.starT = 7 + Math.random() * 12; if (!this.reduced) this.shoot(); }
    if (!this.releasing) this.paper.uniforms.uHover.value += ((this.hoverHero ? 1 : 0) - this.paper.uniforms.uHover.value) * Math.min(1, dt * 4);
    if (this._heroTick) this._heroTick(dt, t);
  }

  onHover(ndc) {
    if (this.releasing) return false;
    this.hoverHero = !!this.pick(ndc, [this.heroCollider]);
    return this.hoverHero || !!this.pick(ndc, [this.lanternMesh]);
  }

  onTap(ndc) {
    if (this.releasing) return;
    const audio = this.ctx.audio;
    if (this.pick(ndc, [this.heroCollider])) { this.ctx.begin?.(); return; }
    const hit = this.pick(ndc, [this.lanternMesh]);
    if (hit) {
      const L = this.lanterns[hit.instanceId];
      L.boost = 1.4; L.push.y += 0.6; L.push.x += (Math.random() - 0.5) * 0.6;
      // the lanterns around it sway in sympathy
      this.lanterns.forEach(o => { const d = o.p.distanceTo(L.p); if (d < 8 && o !== L) o.boost = Math.max(o.boost, (1 - d / 8) * 0.6); });
      audio.sfx('chime', { freq: 1174.7 }); audio.sfx('paper');
      return;
    }
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.raycaster.ray.direction.y > 0.15) { this.shoot(this.raycaster.ray.direction.clone()); audio.sfx('chime', { freq: 1760 }); }
  }

  focusInteraction() {
    this.cam.userEnabled = false; this.cam.reset();
    this.tween(this.cam.pos, { x: 0.3, y: 1.15, z: 3.7, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: SPOT.x, y: SPOT.y + 0.55, z: SPOT.z, duration: 2.4, ease: 'sine.inOut' });
  }
  unfocusInteraction() {
    this.cam.userEnabled = true;
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 2.4, ease: 'sine.inOut' });
  }

  async release(text) {
    this.releasing = true;
    const audio = this.ctx.audio;
    const u = this.paper.uniforms;
    const ink = this.inkCanvas.getContext('2d');
    ink.clearRect(0, 0, 1536, 512);
    if (text) {
      const { canvas } = drawText(text, { width: 440, height: 400, maxSize: 74, minSize: 30, maxLines: 4, color: '#1a120c', family: '"Cormorant", Georgia, serif', style: 'italic', weight: 400 });
      ink.drawImage(canvas, 768 - 220, 70);
      wipe(canvas);
    }
    text = null;
    this.inkTex.needsUpdate = true;
    const g = this.hero;
    const st = { sway: 0, rise: 0 };
    const start = g.position.clone();
    const path = new THREE.CatmullRomCurve3([start.clone(), start.clone().add(new THREE.Vector3(0.1, 1.2, -0.4)), start.clone().add(new THREE.Vector3(-0.6, 5, -5)), new THREE.Vector3(-3, 18, -30), new THREE.Vector3(-6, 45, -70), new THREE.Vector3(-10, 95, -130), new THREE.Vector3(-14, 170, -200)], false, 'centripetal');
    this._gatherCompanions(path); // while the view is on the lantern, out of sight
    this._heroTick = (dt, t) => {
      if (st.rise > 0) path.getPointAt(Math.min(st.rise, 0.999), g.position);
      g.rotation.z = Math.sin(t * 0.9) * 0.05 * st.sway;
      g.rotation.x = Math.cos(t * 0.7) * 0.04 * st.sway;
      this.flame.material.opacity = u.uLight.value * (0.85 + Math.sin(t * 11) * 0.15);
    };
    const done = new Promise(resolve => {
      const tl = this.timeline({ onComplete: resolve });
      tl.to(u.uInk, { value: 1, duration: 2.2, ease: 'sine.out' }, 0.2);
      tl.call(() => audio.sfx('paper'), null, 0.3);
      // the lantern is lit
      tl.call(() => audio.sfx('flame'), null, 2.8);
      tl.to(u.uLight, { value: 1, duration: 3.6, ease: 'sine.inOut' }, 2.8);
      tl.to(this.heroLight, { intensity: 4, duration: 3, ease: 'sine.inOut' }, 2.9);
      tl.to(this.heroHalo.material, { opacity: 0.45, duration: 3, ease: 'sine.inOut' }, 3.2);
      // it lifts
      tl.call(() => { audio.sfx('swell', { notes: [57, 64, 69, 73], dur: 9 }); this.cam.follow(g); }, null, 6.6);
      tl.to(st, { sway: 1, duration: 2 }, 6.6);
      tl.to(this.cam, { followWeight: 0.85, duration: 3, ease: 'sine.inOut' }, 6.8);
      tl.to(st, { rise: 1, duration: this.reduced ? 15 : 20, ease: 'power2.in' }, 6.8);
      tl.to(this.heroLight, { intensity: 0, duration: 4, ease: 'sine.in' }, 9);
      tl.to(this.cam, { fovTarget: this.cam.baseFov * 0.75, duration: 10, ease: 'sine.inOut' }, 14);
      // a small light among many, then a star
      tl.to(this.heroHalo.scale, { x: 22, y: 22, duration: 12, ease: 'sine.in' }, 12);
      tl.to(this.heroHalo.material, { opacity: 0.35, duration: 8, ease: 'sine.inOut' }, 18);
      tl.call(() => audio.sfx('chime', { freq: 2093 }), null, 25.5);
      tl.to(this.heroHalo.material, { opacity: 0, duration: 2.2, ease: 'sine.in' }, 25.5);
      tl.to({}, { duration: 0.2 }, 27.6);
    });
    await done;
    this._heroTick = null;
    ink.clearRect(0, 0, 1536, 512); this.inkTex.needsUpdate = true;
    this.releasing = false;
  }

  /** Bring a few distant lanterns near the path so the released one rises among company. */
  _gatherCompanions(path) {
    const R = rng(Math.floor(Math.random() * 1e6));
    const near = this.lanterns.slice(0, Math.max(14, Math.round(this.lanterns.length * 0.08)));
    near.slice(0, 16).forEach((L, i) => {
      const p = path.getPointAt(0.18 + (i / 16) * 0.55);
      L.p.set(p.x + R.range(-9, 9), p.y - R.range(4, 14), p.z + R.range(-8, 4));
      L.boost = 0;
    });
  }

  afterFarewell() {
    this.cam.userEnabled = true;
    // a fresh, unlit lantern waits on the stone
    const g = this.hero;
    g.position.copy(SPOT); g.rotation.set(0, 0, 0);
    this.paper.uniforms.uLight.value = 0; this.paper.uniforms.uInk.value = 0;
    this.heroHalo.scale.setScalar(2.6); this.heroHalo.material.opacity = 0; this.flame.material.opacity = 0;
    g.scale.setScalar(0.01);
    this.tween(g.scale, { x: 1, y: 1, z: 1, duration: 2.5, ease: 'sine.out', delay: 1.5 });
    this.tween(this.cam, { followWeight: 0, fovTarget: this.cam.baseFov, duration: 4, ease: 'sine.inOut', onComplete: () => this.cam.follow(null) });
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 4, ease: 'sine.inOut' });
  }

  dispose() {
    wipe(this.inkCanvas);
    super.dispose();
  }
}

function mergeTwo(a, b) {
  const parts = [a.toNonIndexed(), b.toNonIndexed()];
  const pos = [], nor = [], uv = [];
  for (const p of parts) { pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); uv.push(...p.attributes.uv.array); p.dispose(); }
  a.dispose(); b.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
