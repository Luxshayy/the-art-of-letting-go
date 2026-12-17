// The entrance: a still lake at dusk between layered hills, with drifting lights
// in the colours of the five worlds rising slowly into the sky.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, createDriftingPetals, createMistPlane, collectUpdaters, glowSprite, CHUNK_END } from '../../effects/common.js';
import { GLSL_NOISE } from '../../utils/noise.js';
import { soundscapes } from '../../audio/soundscapes.js';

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

    this.updaters = collectUpdaters(s);
    this.cam.setPose(new THREE.Vector3(0, 2.2, 22), new THREE.Vector3(0, 9, -100));
  }

  enter() {
    // slow drift forward across the water
    this.cam.pos.set(0, 2.6, 30);
    return this.tween(this.cam.pos, { z: 22, y: 2.2, duration: this.reduced ? 2 : 7, ease: 'sine.out' });
  }

  toSelection(instant = false) {
    const d = instant ? 0 : 3.2;
    this.tween(this.cam.pos, { z: 10, y: 3.4, duration: d, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { y: 20, duration: d, ease: 'sine.inOut' });
  }

  toHome() {
    this.tween(this.cam.pos, { z: 22, y: 2.2, duration: 3, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { y: 9, duration: 3, ease: 'sine.inOut' });
  }

  update(dt) {
    super.update(dt);
    for (const u of this.updaters) u(this.time);
  }
}
