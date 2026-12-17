// THE BUTTERFLY GARDEN — a meadow at golden hour.
// Release: words -> luminous fragments -> a butterfly that circles you and flies into the sunset.
import * as THREE from 'three';
import { BaseWorld } from '../BaseWorld.js';
import { createSky, createRidge, createMotes, createDriftingPetals, createMistPlane, collectUpdaters, glowSprite, petalGeometry, CHUNK_END } from '../../effects/common.js';
import { createGrass, createTree, createTerrain } from '../../effects/vegetation.js';
import { createMorph, cloudPoints, Burst } from '../../effects/ReleaseEffects.js';
import { drawText, samplePoints, wipe } from '../../effects/TextCanvas.js';
import { createFlowerField } from './flora.js';
import { ButterflySwarm, wingAtlas, heroSilhouette, butterflyGeometry, butterflyMaterial, HERO_CELL } from './butterflies.js';
import { fbm2 } from '../../utils/noise.js';
import { rng, smoothstep, TAU } from '../../utils/AnimationUtils.js';
import { soundscapes } from '../../audio/soundscapes.js';

const SUN = new THREE.Vector3(0.32, 0.06, -1).normalize();
const EYE = new THREE.Vector3(0, 1.55, 8);
const LOOK = new THREE.Vector3(0, 1.25, -20);
const FLOWER = new THREE.Vector3(1.05, 0, 4.7);

function ground(x, z) {
  const d = Math.hypot(x, z - 4);
  return fbm2(x * 0.012, z * 0.012, 4, 3) * 7 * smoothstep(14, 90, d) + fbm2(x * 0.09, z * 0.09, 3, 5) * 0.22 + Math.max(0, -z - 60) * 0.06;
}

export default class ButterflyGarden extends BaseWorld {
  async build() {
    this.soundscape = soundscapes['butterfly-garden'];
    this.bloom = { strength: 0.55, radius: 0.65, threshold: 0.8 };
    this.exposure = 1.0;
    const s = this.scene, R = rng(42);
    const fogC = new THREE.Color('#e3bfa6');
    s.fog = new THREE.FogExp2(fogC, 0.0088);
    this.camera.fov = this.portrait ? 70 : 52; this.camera.far = 1200; this.camera.updateProjectionMatrix();
    this.cam.baseFov = this.cam.fov = this.cam.fovTarget = this.camera.fov;
    this.cam.setLimits({ yaw: [-0.95, 0.95], pitch: [-0.4, 0.38], parallax: 0.03 });
    FLOWER.y = ground(FLOWER.x, FLOWER.z);

    // light
    const sun = new THREE.DirectionalLight('#ffd6a4', 2.1); sun.position.copy(SUN).multiplyScalar(50); s.add(sun);
    s.add(new THREE.HemisphereLight('#c9b4dc', '#5c6b34', 1.25));
    s.add(new THREE.AmbientLight('#ffdcc0', 0.25));

    this.sky = createSky({
      top: '#5f5c9c', mid: '#c899b0', horizon: '#ffd3a0', below: '#b9a080',
      sunDir: SUN, sunColor: '#ffdcae', sunSize: 0.0022, sunGlow: 0.85, cloud: 0.42, cloudColor: '#ffd4c0', cloudShade: '#9a7fa6', cloudSpeed: 0.8,
    });
    s.add(this.sky);
    const halo = glowSprite('#ffd09a', 140, 0.28); halo.position.copy(SUN).multiplyScalar(650); s.add(halo);

    // distant hills, hazed in warm air
    s.add(createRidge({ radius: 330, height: 60, base: -4, top: '#a083a7', bottom: '#c49aab', mist: '#f0c4ae', seed: 4, freq: 1.4, sharp: 0.45, arc: [-2.4, 2.4] }));
    s.add(createRidge({ radius: 230, height: 34, base: -3, top: '#8f8a8f', bottom: '#b29a96', mist: '#e9c0a8', seed: 9, freq: 2.2, sharp: 0.3, arc: [-2.4, 2.4] }));
    s.add(createRidge({ radius: 150, height: 12, base: 2, top: '#6f7a4c', bottom: '#8e8a5e', mist: '#ddb999', seed: 15, freq: 9, sharp: 0.1, arc: [-2.4, 2.4], mistHeight: 0.6 }));

    // meadow ground
    const gcol = new THREE.Color(), ga = new THREE.Color('#4f6a2a'), gb = new THREE.Color('#8f9a46'), gc = new THREE.Color('#b8a65a');
    const terrain = createTerrain({
      size: 420, segments: Math.round(170 * this.quality.segments), center: [0, -100], heightFn: ground,
      colorFn: (x, z, y, c) => {
        const n = fbm2(x * 0.05, z * 0.05, 3, 11) * 0.5 + 0.5, m = fbm2(x * 0.2, z * 0.2, 2, 13) * 0.5 + 0.5;
        c.copy(ga).lerp(gb, n).lerp(gc, Math.max(0, m - 0.55) * 1.4);
      },
    });
    s.add(terrain);

    // grass
    const accept = (x, z) => Math.hypot(x - FLOWER.x, z - FLOWER.z) > 0.45 && Math.hypot(x - EYE.x, z - EYE.z) > 0.6;
    this.grass = createGrass({
      count: this.n(36000, 10000), uTime: this.uTime, seed: 7,
      place: (i, r) => {
        const ang = -Math.PI / 2 + r.range(-1.95, 1.95), rad = 0.5 + Math.pow(r(), 1.7) * 44;
        const x = EYE.x + Math.cos(ang) * rad, z = EYE.z + Math.sin(ang) * rad;
        if (!accept(x, z)) return null;
        return { x, y: ground(x, z), z, hs: 1 + rad * 0.012 };
      },
      height: [0.22, 0.6], width: [0.025, 0.05], root: '#33461c', tip: '#b9c45e', dry: '#e2c37a',
      sunDir: SUN, sunColor: '#ffd9a6', ambient: '#7e7a8e', sway: 0.32,
    });
    s.add(this.grass);

    // flowers
    const field = createFlowerField({ count: this.n(2800, 900), uTime: this.uTime, groundFn: ground, origin: EYE, accept, R, sway: 0.5 });
    this.flowers = field.meshes;
    this.flowers.forEach(m => s.add(m));

    // far meadow specks: thousands of tiny flowers in the distance
    s.add(this._specks(this.n(9000, 3000), R));

    // trees
    const tL = createTree({ seed: 3, height: 9, trunkRadius: 0.32, levels: 4, spread: 0.8, lean: new THREE.Vector3(0.12, 0, 0.05), uTime: this.uTime,
      bark: '#4a3a30', leafColors: ['#5f7a33', '#7a8f3e', '#93a04c', '#a7a25a'], blobSize: 0.95, blobsPerTip: 6, groundY: 0, sway: 0.01, leafEmissive: '#1c1a06', sprinkle: 5, sprinkleSize: 0.13 });
    tL.group.position.set(-7.8, ground(-7.8, 1.5), 1.5); s.add(tL.group);
    const tR = createTree({ seed: 11, height: 7.5, trunkRadius: 0.24, levels: 4, spread: 0.9, lean: new THREE.Vector3(-0.1, 0, 0), uTime: this.uTime,
      bark: '#4e3c3a', leafColors: ['#f6d5de', '#f2c1d0', '#fbe6ea', '#eab3c6'], blobSize: 0.72, blobsPerTip: 8, sway: 0.012, leafEmissive: '#2a1a1e', droop: 0.4, sprinkle: 6, sprinkleSize: 0.11 });
    tR.group.position.set(12, ground(12, -13), -13); s.add(tR.group);
    for (let i = 0; i < 9; i++) {
      const x = R.range(-70, 70), z = R.range(-95, -45);
      const t = createTree({ seed: 100 + i, height: R.range(8, 13), trunkRadius: 0.4, levels: 3, spread: 0.85, uTime: this.uTime,
        leafColors: ['#6d7a45', '#7f8a4e', '#8e8f58'], blobSize: 2.0, blobsPerTip: 3, sway: 0.004, leafDetail: 1 });
      t.group.position.set(x, ground(x, z), z); s.add(t.group);
    }

    // haze, petals, pollen, fireflies
    for (let i = 0; i < 3; i++) {
      const m = createMistPlane({ width: 420, height: 26, color: i ? '#ffd7b4' : '#f8c8b0', opacity: 0.26 - i * 0.05, speed: 0.015, scale: 0.01 });
      m.position.set(0, 4 + i * 2, -70 - i * 45); s.add(m);
    }
    s.add(createDriftingPetals({ count: this.n(160, 50), box: [[-16, 0, -26], [16, 7, 9]], wind: [0.55, -0.02, 0.22], fall: 0.18, scale: 0.05,
      colors: ['#ffd9e3', '#fff1f4', '#f7c4d2', '#ffffff'], light: SUN, lightColor: '#ffd8b0', ambient: '#a08aa0' }));
    s.add(createMotes({ count: this.n(520, 160), box: [[-11, 0.2, -14], [11, 4.5, 8]], colors: ['#ffe9b0', '#fff3d0', '#ffd08a'], size: [0.012, 0.03], rise: 0.04, sway: 0.5, twinkle: 0.8, sizeAtten: 260 }));
    this.fireflies = createMotes({ count: this.n(140, 50), box: [[-14, 0.15, -18], [14, 2.0, 6]], colors: ['#fff3a0', '#e8ff9a', '#ffe08a'], size: [0.035, 0.07], rise: 0.05, sway: 0.9, twinkle: 1, sizeAtten: 230 });
    this.fireflies.material.uniforms.uBoost.value = 2.2;
    s.add(this.fireflies);

    this._buildGlowFlower();

    // butterflies
    this.atlas = wingAtlas();
    field.spots.push({ pos: this.flowerHead.clone().add(new THREE.Vector3(0.06, 0.04, 0)), base: FLOWER.clone(), sway: 0.02, taken: false });
    const near = { center: new THREE.Vector3(0, 0, 1), radius: 9, ymin: 0.4, ymax: 2.6, count: this.n(46, 18), scale: [0.075, 0.12], speed: [0.7, 1.2], near: true };
    const mid = { center: new THREE.Vector3(0, 0, -14), radius: 14, ymin: 0.6, ymax: 4.5, count: this.n(70, 26), scale: [0.09, 0.14], speed: [0.9, 1.5], near: true };
    const far = { center: new THREE.Vector3(0, 0, -45), radius: 30, ymin: 1, ymax: 9, count: this.n(90, 30), scale: [0.13, 0.2], speed: [1.1, 1.8] };
    this.swarm = new ButterflySwarm({ zones: [near, mid, far], spots: field.spots, atlas: this.atlas, sunDir: SUN, groundFn: ground, reduced: this.reduced });
    s.add(this.swarm.mesh);

    // touch bursts
    this.burst = new Burst({ geometry: petalGeometry(1, 0.66, true), count: 120, scale: 0.045, gravity: -0.35 });
    s.add(this.burst.mesh);
    this.pollen = new Burst({ geometry: new THREE.IcosahedronGeometry(0.5, 0), count: 80, scale: 0.02, gravity: 0.05, emissive: '#ffcf70' });
    this.pollen.mat.color.set('#ffe7a0');
    s.add(this.pollen.mesh);

    this.updaters = collectUpdaters(s);
    this.cam.setPose(EYE, LOOK);
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  }

  _specks(n, R) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const pal = ['#fff6ec', '#f6b9cf', '#c7a6ec', '#ffd57a', '#ff9f8a', '#fbe3ea'].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + R.range(-2.0, 2.0), r = 30 + Math.pow(R(), 0.8) * 110;
      const x = Math.cos(ang) * r, z = 6 + Math.sin(ang) * r;
      if (fbm2(x * 0.03, z * 0.03, 3, 77) < -0.05) { i--; continue; }
      pos.set([x, ground(x, z) + 0.25, z], i * 3);
      const c = R.pick(pal); col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, sizeAttenuation: true, fog: true, transparent: true, opacity: 0.85, depthWrite: false });
    return new THREE.Points(g, m);
  }

  _buildGlowFlower() {
    const g = new THREE.Group();
    g.position.copy(FLOWER);
    const H = 0.72;
    const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, H * 0.5, 0.02), new THREE.Vector3(0, H, 0)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 10, 0.012, 6), new THREE.MeshLambertMaterial({ color: '#56702e' })));
    this.petalMat = new THREE.MeshLambertMaterial({ color: '#fff3dc', emissive: new THREE.Color('#ffc978'), emissiveIntensity: 0.6, side: THREE.DoubleSide });
    const head = new THREE.Group(); head.position.y = H; g.add(head);
    for (let i = 0; i < 6; i++) {
      const pg = petalGeometry(0.26, 0.12, false);
      const p = new THREE.Mesh(pg, this.petalMat);
      const a = (i / 6) * TAU;
      const holder = new THREE.Group(); holder.rotation.y = a;
      p.position.set(0, 0.13 * Math.cos(0.9), 0.13 * Math.sin(0.9));
      p.rotation.x = 0.9 + (i % 2) * 0.12;
      holder.add(p); head.add(holder);
    }
    const pistilMat = new THREE.MeshBasicMaterial({ color: '#ffe2a0' });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.14, 3), pistilMat);
      c.position.set(Math.cos(a) * 0.02, 0.07, Math.sin(a) * 0.02); c.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
      head.add(c);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 4), new THREE.MeshBasicMaterial({ color: '#fff0b8' }));
      tip.position.set(Math.cos(a) * 0.045, 0.14, Math.sin(a) * 0.045); head.add(tip);
    }
    this.flowerGlow = glowSprite('#ffd38a', 1.3, 0.7); this.flowerGlow.position.y = H + 0.05; g.add(this.flowerGlow);
    this.flowerMotes = createMotes({ count: 40, box: [[-0.5, H - 0.3, -0.5], [0.5, H + 0.9, 0.5]], colors: ['#fff0c0', '#ffd890'], size: [0.012, 0.03], rise: 0.18, sway: 0.15, twinkle: 1, sizeAtten: 220 });
    this.flowerMotes.material.uniforms.uBoost.value = 2;
    g.add(this.flowerMotes);
    this.collider = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial());
    this.collider.visible = false; this.collider.position.y = H; g.add(this.collider);
    this.glowFlower = g; this.flowerHeadObj = head;
    this.flowerHead = FLOWER.clone().add(new THREE.Vector3(0, H, 0));
    this.scene.add(g);
  }

  enter() {
    // rise out of the grass and drift forward into the meadow
    const tl = this.timeline();
    const d = this.reduced ? 2.5 : 6.5;
    this.cam.pos.set(-0.4, 0.42, 11.5);
    this.cam.lookTarget.set(0, 2.2, -20);
    tl.to(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: d, ease: 'sine.inOut' }, 0)
      .to(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: d, ease: 'sine.inOut' }, 0);
    return tl;
  }

  update(dt) {
    super.update(dt);
    const t = this.time;
    for (const u of this.updaters) u(t);
    this.swarm.update(dt, t);
    this.burst.update(dt, 0.6);
    this.pollen.update(dt, 0.3);
    // glow flower breathes
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
    if (!this.releasing) {
      this.petalMat.emissiveIntensity = 0.45 + pulse * 0.35 + (this.hoverFlower ? 0.4 : 0);
      this.flowerGlow.material.opacity = 0.45 + pulse * 0.25 + (this.hoverFlower ? 0.25 : 0);
    }
    this.flowerHeadObj.rotation.z = Math.sin(t * 1.1) * 0.04;
    this.flowerHeadObj.rotation.x = Math.sin(t * 0.8 + 1) * 0.03;
    // grass push decays
    const push = this.grass.material.uniforms.uPush.value;
    push.w *= Math.exp(-dt * 1.5);
    if (this._heroUpdate) this._heroUpdate(dt, t);
  }

  // ---------- interaction ----------
  _ray(ndc) { this.raycaster.setFromCamera(ndc, this.camera); return this.raycaster.ray; }

  onPointerMove(ndc) {
    this.swarm.cursor = this._ray(ndc).clone();
    clearTimeout(this._curT);
    this._curT = setTimeout(() => { this.swarm.cursor = null; }, 1600);
  }

  onHover(ndc) {
    this.hoverFlower = !this.releasing && !!this.pick(ndc, [this.collider]);
    if (this.hoverFlower) return true;
    const hit = this.pick(ndc, this.flowers);
    return !!(hit && hit.distance < 14);
  }

  onTap(ndc) {
    if (this.releasing) return;
    if (this.pick(ndc, [this.collider])) { this.ctx.begin?.(); return; }
    const hit = this.pick(ndc, this.flowers);
    const audio = this.ctx.audio;
    if (hit && hit.distance < 16) {
      const sp = hit.object.userData.species;
      const c = new THREE.Color(); hit.object.getColorAt(hit.instanceId, c);
      this.burst.emit(hit.point, 16, 0.9, 1.2, ['#' + c.getHexString(), '#fff6f0']);
      this.swarm.scatter(hit.point, 2.2);
      this._pushGrass(hit.point);
      audio.sfx('touch', { freq: { daisy: 1046.5, cosmos: 880, tulip: 783.99, lavender: 1174.7, peony: 698.46, wild: 1318.5 }[sp.name] || 988 });
      return;
    }
    const p = this.rayPlane(ndc, this.groundPlane);
    if (p && p.distanceTo(this.camera.position) < 22) {
      p.y = ground(p.x, p.z) + 0.2;
      this.pollen.emit(p, 22, 0.7, 1.4);
      this.swarm.scatter(p, 2.5);
      this._pushGrass(p);
      audio.sfx('touch', { freq: 1567.98 });
    }
  }

  _pushGrass(p) { const u = this.grass.material.uniforms.uPush.value; u.set(p.x, 0, p.z, 0.6); }

  focusInteraction() {
    this.cam.userEnabled = false;
    this._prevLook = this.cam.lookTarget.clone();
    this.tween(this.cam.pos, { x: 0.45, y: 1.5, z: 7.0, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: this.flowerHead.x, y: this.flowerHead.y + 0.55, z: this.flowerHead.z, duration: 2.4, ease: 'sine.inOut' });
    this.cam.reset();
  }

  unfocusInteraction() {
    this.cam.userEnabled = true;
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 2.4, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 2.4, ease: 'sine.inOut' });
  }

  // ---------- release ----------
  async release(text) {
    this.releasing = true;
    const audio = this.ctx.audio;
    const HS = 0.22;          // hero scale (wingspan = 2*HS)
    const W = 1.35;           // text width in world units
    const P = this.flowerHead.clone().add(new THREE.Vector3(0, 0.62, 0));

    // words -> points (the canvas is wiped straight away)
    let start;
    if (text) {
      const { canvas } = drawText(text, { width: 1024, height: 400, maxSize: 112, minSize: 40, maxLines: 4, color: '#ffffff', family: '"Cormorant", Georgia, serif', style: 'italic', weight: 400 });
      start = samplePoints(canvas, { step: 3, max: this.quality.name === 'low' ? 1800 : 3200 });
      wipe(canvas);
    }
    text = null;
    if (!start || start.length < 20) start = cloudPoints(1300, 0.75, 0.3);
    const sil = heroSilhouette();
    const end = samplePoints(sil, { step: 3, max: 2600 });
    wipe(sil);

    const face = new THREE.Quaternion().copy(this.camera.quaternion);
    const group = new THREE.Group(); group.position.copy(P); group.quaternion.copy(face);
    const morph = createMorph({ start, end, startScale: W, endScale: 2 * HS * 1.0, size: 0.026, colorA: '#c9b49a', colorB: '#c88f9c', colorC: '#d4a96a' });
    group.add(morph);
    this.scene.add(group);
    const mu = morph.material.uniforms;

    // the hero butterfly, hidden until the fragments settle into its shape
    const hgeo = butterflyGeometry();
    const hFlap = new THREE.InstancedBufferAttribute(new Float32Array([0]), 1);
    const hGlow = new THREE.InstancedBufferAttribute(new Float32Array([1]), 1);
    hgeo.setAttribute('aFlap', hFlap); hgeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array([HERO_CELL]), 1)); hgeo.setAttribute('aGlow', hGlow);
    const hmat = butterflyMaterial(this.atlas, { sunDir: SUN });
    hmat.transparent = true; hmat.uniforms.uOpacity.value = 0; hmat.depthWrite = true;
    const hero = new THREE.InstancedMesh(hgeo, hmat, 1);
    hero.setMatrixAt(0, new THREE.Matrix4().makeScale(HS, HS, HS));
    hero.frustumCulled = false;
    const rig = new THREE.Object3D();
    rig.position.copy(P);
    const qFace = face.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.PI, 0, 'XYZ')));
    rig.quaternion.copy(qFace);
    rig.add(hero);
    const heroGlow = glowSprite('#ffe2b0', 0.9, 0); rig.add(heroGlow);
    this.scene.add(rig);

    const st = { flapMode: 'still', flapAmp: 0, glow: 0.9, u: 0, u2: 0, orient: 0 };
    // flight path: rise, loop once around the visitor, then away into the sunset
    const C = this.cam.pos.clone();
    const a0 = Math.atan2(P.x - C.x, P.z - C.z);
    const pts = [P.clone(), P.clone().add(new THREE.Vector3(0.25, 0.45, 0.1))];
    // a swoop across the front of the visitor: out to the left, close past, round to the right
    [[-0.85, 2.3, 0.35], [-1.25, 1.5, 0.15], [-0.35, 1.25, 0.45], [0.45, 1.7, 0.2], [0.95, 2.6, 0.55]].forEach(([k, r, h]) => {
      const a = a0 + k;
      pts.push(new THREE.Vector3(C.x + Math.sin(a) * r, C.y + h, C.z + Math.cos(a) * r));
    });
    const away = new THREE.Vector3(SUN.x, 0, SUN.z).normalize();
    const outPts = [6, 16, 38, 80, 150].map((d, i) => C.clone().addScaledVector(away, d).add(new THREE.Vector3(Math.sin(i * 1.7) * d * 0.06, 1.2 + d * 0.11, 0)));
    pts.push(outPts[0]);
    const loopPath = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const awayPath = new THREE.CatmullRomCurve3([pts[pts.length - 2], ...outPts], false, 'centripetal', 0.5);
    const awayStart = pts[pts.length - 2].distanceTo(outPts[0]) / awayPath.getLength();
    let escorts = [];
    const qFly = new THREE.Quaternion(), tan = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
    let flightYaw = 0, flightRoll = 0;

    this._heroUpdate = (dt, t) => {
      if (st.flapMode === 'still') hFlap.array[0] = 0.05;
      else if (st.flapMode === 'slow') hFlap.array[0] = st.flapAmp * (0.5 - 0.5 * Math.cos(t * 2.4));
      else hFlap.array[0] = 0.45 + Math.sin(t * 24) * 0.85;
      hFlap.needsUpdate = true;
      hGlow.array[0] = st.glow; hGlow.needsUpdate = true;
      heroGlow.material.opacity = Math.min(st.glow * 0.45, 0.7) * hmat.uniforms.uOpacity.value;
      if (st.flying) {
        const onAway = st.u2 > 0;
        const path = onAway ? awayPath : loopPath;
        // the away curve starts one point back so the join is smooth
        const u = onAway ? Math.min(awayStart + st.u2 * (1 - awayStart), 0.9999) : Math.min(st.u, 0.9999);
        path.getPointAt(u, rig.position);
        rig.position.y += Math.sin(t * 9) * 0.02 * (onAway ? 0 : 1);
        path.getTangentAt(u, tan);
        const yaw = Math.atan2(tan.x, tan.z);
        let dy = yaw - flightYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        flightYaw += dy * (1 - Math.exp(-6 * dt));
        flightRoll += (THREE.MathUtils.clamp(-dy * 2, -0.7, 0.7) - flightRoll) * (1 - Math.exp(-4 * dt));
        eul.set(-Math.atan2(tan.y, Math.hypot(tan.x, tan.z)) * 0.6, flightYaw, flightRoll);
        qFly.setFromEuler(eul);
        rig.quaternion.slerpQuaternions(qFace, qFly, st.orient);
        // shrink a little with distance so it reads as a speck of light against the sun
        const dist = rig.position.distanceTo(this.camera.position);
        hero.scale.setScalar(1 + Math.max(0, dist - 10) * 0.02);
        heroGlow.scale.setScalar(0.9 + Math.max(0, dist - 4) * 0.06);
      }
    };

    const done = new Promise(resolve => {
      const tl = this.timeline({ onComplete: resolve });
      // 1 — luminous words appear
      tl.call(() => audio.sfx('chime', { freq: 1318.5 }), null, 0.1);
      tl.to(mu.uAppear, { value: 1, duration: 2.4, ease: 'sine.out' }, 0.1);
      tl.to(this.petalMat, { emissiveIntensity: 1.4, duration: 1.2, ease: 'sine.out' }, 0);
      tl.to(this.petalMat, { emissiveIntensity: 0.55, duration: 3, ease: 'sine.inOut' }, 2.2);
      // 2 — they loosen into petal-light
      tl.call(() => audio.sfx('shimmer', { base: 587.33 }), null, 3.0);
      tl.to(mu.uBreak, { value: 1, duration: 3.4, ease: 'sine.inOut' }, 3.0);
      // 3 — and gather into wings
      tl.to(mu.uGather, { value: 1, duration: 3.8, ease: 'sine.inOut' }, 5.8);
      tl.call(() => audio.sfx('swell', { notes: [62, 69, 74, 78], dur: 8 }), null, 6.2);
      tl.to(hmat.uniforms.uOpacity, { value: 1, duration: 1.6, ease: 'sine.inOut' }, 9.0);
      tl.to(mu.uFade, { value: 1, duration: 1.8, ease: 'sine.inOut' }, 9.4);
      // 4 — the butterfly breathes: wings close and open
      tl.call(() => { st.flapMode = 'slow'; }, null, 10.4);
      tl.to(st, { flapAmp: 1.1, duration: 1.2, ease: 'sine.inOut' }, 10.4);
      tl.to(st, { glow: 0.55, duration: 3, ease: 'sine.inOut' }, 10.6);
      // 5 — takes flight, circles the visitor
      tl.call(() => {
        st.flapMode = 'fly'; st.flying = true;
        this.scene.remove(group); morph.geometry.dispose(); morph.material.dispose();
        audio.sfx('whoosh', { dur: 1.4, gain: 0.03 });
        this.cam.follow(rig);
      }, null, 13.0);
      tl.to(st, { orient: 1, duration: 1.4, ease: 'sine.inOut' }, 13.0);
      tl.to(this.cam, { followWeight: 0.72, duration: 2.6, ease: 'sine.inOut' }, 13.1);
      tl.to(st, { u: 1, duration: this.reduced ? 6 : 8.5, ease: 'sine.inOut' }, 13.0);
      tl.to(st, { u2: 1, duration: this.reduced ? 9 : 12, ease: 'power1.in' }, this.reduced ? 19 : 21.5);
      tl.call(() => { escorts = this.swarm.recruit(rig.position, 7, rig.position); audio.sfx('touch', { freq: 1174.7 }); }, null, 17.0);
      tl.to(this.cam, { fovTarget: this.cam.baseFov * 0.8, duration: 7, ease: 'sine.inOut' }, 23);
      // 6 — into the sunset
      tl.to(st, { glow: 1.3, duration: 5, ease: 'sine.in' }, 27);
      tl.to(hmat.uniforms.uOpacity, { value: 0, duration: 3.5, ease: 'sine.in' }, 30);
      tl.call(() => escorts.forEach(b => { b.hidden = true; }), null, 33.4);
      tl.to({}, { duration: 0.3 }, 33.5);
    });

    await done;
    // tidy: return escorts to the garden from out of sight, free the hero
    escorts.forEach(b => {
      b.escort = null; b.hidden = false;
      b.p.set(THREE.MathUtils.randFloatSpread(6), 1.5, EYE.z + 3);
      b.v.set(0, 0, -0.5); b.target = this.swarm._randomIn(b.zone);
    });
    this._heroUpdate = null;
    this.scene.remove(rig);
    hgeo.dispose(); hmat.dispose(); heroGlow.material.dispose();
    this.releasing = false;
  }

  afterFarewell() {
    this.cam.userEnabled = true;
    this.tween(this.cam, { followWeight: 0, fovTarget: this.cam.baseFov, duration: 3.5, ease: 'sine.inOut', onComplete: () => this.cam.follow(null) });
    this.tween(this.cam.pos, { x: EYE.x, y: EYE.y, z: EYE.z, duration: 3.5, ease: 'sine.inOut' });
    this.tween(this.cam.lookTarget, { x: LOOK.x, y: LOOK.y, z: LOOK.z, duration: 3.5, ease: 'sine.inOut' });
  }

  dispose() {
    clearTimeout(this._curT);
    super.dispose();
    this.atlas?.dispose();
  }
}

void CHUNK_END;
