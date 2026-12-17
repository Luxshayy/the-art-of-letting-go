// One WebGL renderer for the whole experience. Only the active scene is drawn.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class SceneManager {
  constructor(canvas, device) {
    this.canvas = canvas;
    this.device = device;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: device.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setClearColor(0x131529, 1);
    this.active = null;
    this.clock = new THREE.Clock();
    this.time = 0;
    this.running = false;
    this.frameHooks = new Set();
    this.contextLost = false;

    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.contextLost = true; this.onContextLost?.(); });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.onContextRestored?.(); });

    this.applyQuality(device.quality);
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.visualViewport?.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.clock.getDelta(); });
  }

  applyQuality(q) {
    this.quality = q;
    const pr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this._buildComposer();
    this.resize();
  }

  _buildComposer() {
    this.composer?.dispose?.();
    this.composer = null; this.bloomPass = null;
    if (!this.quality.bloom) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: this.quality.name === 'high' ? 4 : 0 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.6, 0.6, 0.8);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    if (this.active) this._configureForWorld(this.active);
  }

  _configureForWorld(world) {
    const b = world.bloom || { strength: 0.5, radius: 0.6, threshold: 0.85 };
    if (this.bloomPass) {
      this.bloomPass.strength = b.strength;
      this.bloomPass.radius = b.radius;
      this.bloomPass.threshold = b.threshold;
    }
    if (this.renderPass) { this.renderPass.scene = world.scene; this.renderPass.camera = world.camera; }
    this.renderer.toneMappingExposure = world.exposure ?? 1;
  }

  setActive(world) {
    this.active = world;
    if (world) {
      this._configureForWorld(world);
      this.resize();
    }
  }

  /** Pre-compile shaders so the first visible frame doesn't stutter. */
  async warm(world) {
    try {
      if (this.renderer.compileAsync) await this.renderer.compileAsync(world.scene, world.camera);
      else this.renderer.compile(world.scene, world.camera);
    } catch (e) { console.warn('[render] precompile skipped', e); }
  }

  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.composer?.setPixelRatio?.(this.renderer.getPixelRatio());
    const cam = this.active?.camera;
    if (cam) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
    this.active?.onResize?.(w, h);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _frame() {
    if (this.contextLost) return;
    let dt = this.clock.getDelta();
    if (dt > 0.1) dt = 0.1; // tab switches, hitches
    this.time += dt;
    this.device.sample(dt);
    for (const fn of this.frameHooks) fn(dt, this.time);
    const w = this.active;
    if (!w || !w.ready) return;
    try {
      w.update(dt, this.time);
    } catch (e) {
      console.error('[world update]', e);
    }
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(w.scene, w.camera);
  }
}
