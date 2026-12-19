// The entrance: a still lake at dusk between layered hills, with drifting lights
// in the colours of the five worlds rising slowly into the sky.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, createDriftingPetals, createMistPlane, collectUpdaters, glowSprite, softTexture, CHUNK_END } from '../../effects/common.js';
import { GLSL_NOISE } from '../../utils/noise.js';
import { soundscapes } from '../../audio/soundscapes.js';
import { WORLDS } from '../registry.js';
import { createIsland } from './islands.js';
import { damp } from '../../utils/AnimationUtils.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3();

export default class HomeScene extends BaseWorld {
  async build() {
    this.soundscape = soundscapes.home;
    this.bloom = { strength: 0.45, radius: 0.7, threshold: 0.86 };
    this.exposure = 0.92;
    const s = this.scene;
    const fogColor = new THREE.Color('#b98ea0');
    s.fog = new THREE.FogExp2(fogColor, 0.0042);
    this.camera.fov = this.portrait ? 68 : 52;
    this.camera.far = 1500;
    this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.camera.fov; this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-0.15, 0.15], pitch: [-0.08, 0.1], parallax: 0.05 });

    const sunDir = new THREE.Vector3(0.42, 0.028, -1).normalize();
    this.sky = createSky({
      top: '#151a44', mid: '#4a3c78', horizon: '#d99a92', below: '#2e2648',
      sunDir, sunColor: '#ffb98a', sunSize: 0.0012, sunGlow: 0.55, stars: 0.6, cloud: 0.5,
      cloudColor: '#f4b9b0', cloudShade: '#4c3f70', cloudSpeed: 0.6,
    });
    s.add(this.sky);

    // layered hills, far to near, colours pre-blended with dusk haze
    const layers = [
      { radius: 620, height: 85, base: -6, top: '#8a6c96', bottom: '#b88aa0', mist: '#e0a6a4', seed: 3, freq: 1.6, sharp: 0.6 },
      { radius: 430, height: 55, base: -4, top: '#5d4b7a', bottom: '#8c6b8e', mist: '#c4899b', seed: 7, freq: 2.2, sharp: 0.5 },
      { radius: 260, height: 32, base: -3, top: '#3b3260', bottom: '#5d4a72', mist: '#a07490', seed: 11, freq: 2.8, sharp: 0.35 },
      { radius: 150, height: 16, base: -2.2, top: '#241f44', bottom: '#352c52', mist: '#6e5476', seed: 17, freq: 3.6, sharp: 0.2 },
    ];
    for (const l of layers) s.add(createRidge({ ...l, arc: [-1.25, 1.25], mistHeight: 0.4 }));

    // still lake
    const waterMat = new THREE.ShaderMaterial({
      fog: true, transparent: false,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTime: this.uTime, uSun: { value: sunDir }, uSunColor: { value: new THREE.Color('#ffd0a0') },
        uSkyLow: { value: new THREE.Color('#e9a996') }, uSkyHigh: { value: new THREE.Color('#40366e') }, uDeep: { value: new THREE.Color('#1e1a3c') },
      },
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        varying vec3 vW;
        void main(){ vW = (modelMatrix*vec4(position,1.0)).xyz; vec4 mvPosition = viewMatrix*vec4(vW,1.0); gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        uniform float uTime; uniform vec3 uSun,uSunColor,uSkyLow,uSkyHigh,uDeep; varying vec3 vW;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          vec2 p = vW.xz * 0.08;
          float e = 0.02;
          float n0 = snoise(vec3(p, uTime*0.08)) + 0.5*snoise(vec3(p*3.1, uTime*0.13));
          float nx = snoise(vec3(p+vec2(e,0.0), uTime*0.08)) + 0.5*snoise(vec3((p+vec2(e,0.0))*3.1, uTime*0.13));
          float nz = snoise(vec3(p+vec2(0.0,e), uTime*0.08)) + 0.5*snoise(vec3((p+vec2(0.0,e))*3.1, uTime*0.13));
          vec3 N = normalize(vec3(-(nx-n0)/e*0.012, 1.0, -(nz-n0)/e*0.012));
          vec3 R = reflect(-V, N);
          float fres = 0.04 + 0.96*pow(1.0 - max(dot(V,N),0.0), 5.0);
          vec3 sky = mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.5, R.y));
          float s = max(dot(R, normalize(uSun)), 0.0);
          vec3 col = mix(uDeep, sky, clamp(fres*1.4, 0.0, 1.0));
          col += uSunColor * (pow(s, 400.0)*2.5 + pow(s, 60.0)*0.18);
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          ${CHUNK_END}
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.y = -1.5;
    s.add(water);

    // mist resting on the water
    for (let i = 0; i < 3; i++) {
      const m = createMistPlane({ width: 500, height: 14, color: i === 0 ? '#f4c2b4' : '#d7a4b6', opacity: 0.22 - i * 0.05, speed: 0.02 + i * 0.01, scale: 0.012 });
      m.position.set(0, 3, -90 - i * 70); s.add(m);
    }

    // lights in the five worlds' colours, rising slowly
    const colors = ['#9ef3ff', '#ffd59a', '#ffb070', '#ffc6d6', '#e4eeff'];
    this.motes = createMotes({ count: this.n(520, 160), box: [[-70, -1, -140], [70, 50, 8]], colors, size: [0.25, 0.8], rise: 0.35, sway: 1.2, twinkle: 0.8, sizeAtten: 260 });
    s.add(this.motes);
    // far lanterns: steady warm points over the hills
    s.add(createMotes({ count: this.n(160, 60), box: [[-260, 10, -420], [260, 140, -200]], colors: ['#ffb76b', '#ffcf8a'], size: [1.2, 2.6], rise: 0.4, sway: 2, twinkle: 0.4, sizeAtten: 300 }));
    s.add(createDriftingPetals({ count: this.n(80, 30), box: [[-30, -1, -40], [30, 14, 6]], wind: [0.7, 0, 0.15], fall: 0.25, scale: 0.13, colors: ['#ffd8e2', '#ffe9ee', '#f6c2cf'], light: sunDir, lightColor: '#ffd9b8', ambient: '#6c5a80' }));

    // a soft sun halo for bloom
    const halo = glowSprite('#ffb48a', 120, 0.18);
    halo.position.copy(sunDir).multiplyScalar(700); s.add(halo);

    // light for the islands: low sun behind them, a cool fill from the viewer's side
    s.add(new THREE.HemisphereLight('#d2c2ee', '#6a4a6e', 1.5));
    const bounce = new THREE.DirectionalLight('#e8a6b4', 1.1); bounce.position.set(0, -20, 30); s.add(bounce);
    const sun = new THREE.DirectionalLight('#ffc49a', 2.4); sun.position.set(30, 22, -60); s.add(sun);
    const fill = new THREE.DirectionalLight('#b9b2ff', 0.9); fill.position.set(-20, 30, 50); s.add(fill);

    this.updaters = collectUpdaters(s);

    // the five worlds, floating over the lake
    this.islands = [];
    const density = this.quality.density;
    for (const w of WORLDS) {
      const isl = createIsland(w.id, { uTime: this.uTime, density });
      s.add(isl);
      const ud = isl.userData;
      // a long soft reflection of each island's light on the water
      const refl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTexture(), color: ud.light.color, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      refl.rotation.x = -Math.PI / 2; refl.position.y = -1.45;
      s.add(refl);
      ud.refl = refl; ud.hot = 0; ud.hotT = 0; ud.ph = this.islands.length * 1.37; ud.base = new THREE.Vector3(); ud.R = 1;
      if (this.quality.name !== 'low') {
        const pl = new THREE.PointLight(ud.light.color, 0, 0, 1.6);
        pl.position.set(0, ud.light.y, 0.5); ud.content.add(pl); ud.pl = pl;
      }
      this.islands.push(isl);
    }
    this.hotId = null;
    this.labels = new Map([...document.querySelectorAll('.portal[data-world]')].map(li => [li.dataset.world, li]));
    this.layout();

    this.cam.setPose(this.homePose.pos, this.homePose.look);
  }

  get homePose() { return this.portrait ? this._portraitPose() : { pos: new THREE.Vector3(0, 11, 29), look: new THREE.Vector3(0, window.innerWidth / window.innerHeight > 1.95 ? 27 : 23, -40) }; }
  get selPose() { return { pos: new THREE.Vector3(0, 18.5, 16), look: new THREE.Vector3(0, 9, -40) }; }

  /** On phones the heading's height varies with the screen: step back and tilt until both rows of islands fit below the button. */
  _portraitPose() {
    const fallback = { pos: new THREE.Vector3(0, 14, 26), look: new THREE.Vector3(0, 28, -40) };
    const btn = document.querySelector('#ready')?.getBoundingClientRect();
    if (!btn || !btn.height || !this.islands) return fallback;
    const target = btn.bottom / window.innerHeight + 0.06;
    const cam = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 1000);
    const sy = v => -_p.copy(v).project(cam).y * 0.5 + 0.5;
    for (let z = 26; z <= 46; z += 2) {
      cam.position.set(0, 14, z);
      for (let ly = 22; ly <= 46; ly += 0.5) {
        cam.lookAt(0, ly, -40); cam.updateMatrixWorld();
        const top = Math.min(...this.islands.slice(0, 3).map(i => sy(i.userData.base)));
        if (top < target) continue;
        const bottom = Math.max(...this.islands.slice(3).map(i => sy(_q.copy(i.userData.base).setY(i.userData.base.y - i.userData.R * 1.5))));
        if (bottom <= 0.94) return { pos: cam.position.clone(), look: new THREE.Vector3(0, ly, -40) };
        break;
      }
    }
    return fallback;
  }

  /** Place the islands so they frame well from the selection view, whatever the screen shape. */
  layout() {
    const w = window.innerWidth, h = window.innerHeight, A = w / h;
    const fov = this.portrait ? 68 : 52;
    const cam = new THREE.PerspectiveCamera(fov, A, 0.1, 1000);
    const sp = this.selPose; cam.position.copy(sp.pos); cam.lookAt(sp.look); cam.updateMatrixWorld();
    const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const slots = this.portrait
      ? [{ x: -0.6, y: 0.42, d: 42, f: 0.27 }, { x: 0.0, y: 0.5, d: 48, f: 0.27 }, { x: 0.6, y: 0.42, d: 42, f: 0.27 }, { x: -0.4, y: -0.12, d: 34, f: 0.29 }, { x: 0.4, y: -0.08, d: 35, f: 0.29 }]
      : [{ x: -0.7, y: 0.08, d: 33, f: 0.145 }, { x: -0.35, y: 0.22, d: 39, f: 0.14 }, { x: 0, y: 0.04, d: 35, f: 0.15 }, { x: 0.35, y: 0.2, d: 39, f: 0.14 }, { x: 0.7, y: 0.1, d: 33, f: 0.145 }];
    this.islands.forEach((isl, i) => {
      const sl = slots[i];
      const dir = new THREE.Vector3(sl.x, sl.y, 0.5).unproject(cam).sub(cam.position).normalize();
      const p = cam.position.clone().addScaledVector(dir, sl.d);
      const R = sl.f * sl.d * t * Math.min(A, 1.9);
      p.y = Math.max(p.y, -1.5 + R * 1.7 + 0.8);
      const ud = isl.userData;
      ud.base.copy(p); ud.R = R;
      isl.scale.setScalar(R);
      isl.position.copy(p);
      isl.rotation.y = -Math.atan2(p.x - sp.pos.x, sp.pos.z - p.z) * 0.6;
      // where the island's light would actually be mirrored, seen from the viewer
      const k = (sp.pos.y + 1.5) / (sp.pos.y + p.y + 3);
      ud.refl.position.set(sp.pos.x + (p.x - sp.pos.x) * k, -1.45, sp.pos.z + (p.z - sp.pos.z) * k);
      ud.refl.scale.set(R * 1.1, R * 3.2, 1);
      if (ud.pl) ud.pl.distance = 0;
    });
  }

  onResize() {
    if (!this.islands) return;
    this.layout();
    const st = this.ctx.app?.state;
    if (st === 'home' || st === 'intro') { const hp = this.homePose; window.gsap.killTweensOf([this.cam.pos, this.cam.lookTarget]); this.cam.pos.copy(hp.pos); this.cam.lookTarget.copy(hp.look); }
  }

  setHot(id) {
    if (this.hotId === id) return;
    this.hotId = id;
    for (const [wid, li] of this.labels) li.classList.toggle('hot', wid === id);
    if (id) this.ctx.audio?.sfx?.('touch', { freq: 523.25 + WORLDS.findIndex(w => w.id === id) * 98, gain: 0.25 });
  }

  _islandAt(ndc) {
    const hits = this.pick(ndc, this.islands.map(i => i.userData.hit));
    return hits ? this.islands.find(i => i.userData.hit === hits.object) : null;
  }

  _interactive() { const st = this.ctx.app?.state; return st === 'home' || st === 'selection'; }

  onHover(ndc) {
    if (!this._interactive()) return false;
    const isl = this._islandAt(ndc);
    this.setHot(isl ? isl.userData.id : null);
    return !!isl;
  }

  onTap(ndc) {
    if (!this._interactive()) return;
    const isl = this._islandAt(ndc);
    if (isl) this.ctx.app.enterWorld(isl.userData.id);
  }

  /** Glide toward the chosen island while the veil falls. */
  focusIsland(id) {
    const isl = this.islands?.find(i => i.userData.id === id);
    if (!isl) return;
    this.setHot(id);
    const { base, R } = isl.userData;
    window.gsap.killTweensOf([this.cam.pos, this.cam.lookTarget]);
    this.tween(this.cam.pos, { x: base.x * 0.85, y: base.y + R * 0.9, z: base.z + R * 3.2, duration: 2.2, ease: 'power2.in' });
    this.tween(this.cam.lookTarget, { x: base.x, y: base.y + R * 0.15, z: base.z, duration: 1.6, ease: 'sine.inOut' });
  }

  enter() {
    // slow drift forward across the water
    const hp = this.homePose;
    this.cam.pos.copy(hp.pos).add(new THREE.Vector3(0, 0.6, 9));
    return this.tween(this.cam.pos, { x: hp.pos.x, y: hp.pos.y, z: hp.pos.z, duration: this.reduced ? 2 : 7, ease: 'sine.out' });
  }

  toSelection(instant = false) {
    const d = instant ? 0 : 3;
    const sp = this.selPose;
    window.gsap.killTweensOf([this.cam.pos, this.cam.lookTarget]);
    this.tween(this.cam.pos, { x: sp.pos.x, y: sp.pos.y, z: sp.pos.z, duration: d, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: sp.look.x, y: sp.look.y, z: sp.look.z, duration: d, ease: 'sine.inOut' });
  }

  toHome() {
    const hp = this.homePose;
    window.gsap.killTweensOf([this.cam.pos, this.cam.lookTarget]);
    this.tween(this.cam.pos, { x: hp.pos.x, y: hp.pos.y, z: hp.pos.z, duration: 3, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: hp.look.x, y: hp.look.y, z: hp.look.z, duration: 3, ease: 'sine.inOut' });
  }

  update(dt) {
    super.update(dt);
    for (const u of this.updaters) u(this.time);
    if (!this.islands) return;
    const t = this.time, w = window.innerWidth, h = window.innerHeight;
    const showLabels = this._interactive();
    for (const isl of this.islands) {
      const ud = isl.userData;
      ud.hot = damp(ud.hot, ud.id === this.hotId ? 1 : 0, 5, dt);
      const bob = this.reduced ? 0 : Math.sin(t * 0.45 + ud.ph) * 0.05;
      isl.position.y = ud.base.y + (bob + ud.hot * 0.1) * ud.R;
      isl.scale.setScalar(ud.R * (1 + ud.hot * 0.05));
      ud.content.rotation.y = this.reduced ? 0 : Math.sin(t * 0.11 + ud.ph) * 0.12 + ud.hot * 0.08;
      ud.halo.material.opacity = 0.08 + ud.hot * 0.22;
      for (const m of ud.glows) m.uniforms.uBoost.value = 1 + ud.hot * 0.5;
      if (ud.pl) ud.pl.intensity = (6 + ud.hot * 30) * ud.R * ud.R * 0.06;
      ud.refl.material.opacity = 0.14 + ud.hot * 0.22;
      ud.tick(t);
      const li = this.labels.get(ud.id);
      if (li && showLabels) {
        _p.set(0, -1.62, 0); isl.localToWorld(_p); _p.project(this.camera);
        li.style.transform = `translate3d(${((_p.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-_p.y * 0.5 + 0.5) * h).toFixed(1)}px, 0)`;
      }
    }
  }
}
