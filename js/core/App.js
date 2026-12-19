// Application state machine: the single source of truth for what the visitor can do.
import { SceneManager } from './SceneManager.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from './AudioManager.js';
import { UIManager } from './UIManager.js';
import { WorldManager } from './WorldManager.js';
import { DeviceCapabilities } from '../utils/DeviceCapabilities.js';
import { byId } from '../worlds/registry.js';
import { wait } from '../utils/AnimationUtils.js';

const TRANSITIONS = {
  boot: ['intro', 'home', 'fallback'],
  intro: ['home'],
  home: ['selection', 'loading'],
  selection: ['home', 'loading'],
  loading: ['exploring', 'selection', 'home'],
  exploring: ['writing', 'loading', 'returning'],
  writing: ['exploring', 'releasing', 'returning'],
  releasing: ['farewell'],
  farewell: ['exploring', 'returning', 'loading'],
  returning: ['home', 'selection'],
  fallback: [],
};

export class App {
  constructor() {
    this.state = 'boot';
    this.device = new DeviceCapabilities();
    let calm = null;
    try { calm = localStorage.getItem('aolg.calm'); } catch { /* ignore */ }
    this.reducedMotion = calm === null ? this.device.reducedMotion : calm === '1';
    document.body.classList.toggle('calm', this.reducedMotion);
    this.audio = new AudioManager();
    this.introSignal = { skipped: false };
  }

  setState(next) {
    if (next === this.state) return true;
    if (!TRANSITIONS[this.state]?.includes(next)) {
      console.warn(`[state] blocked ${this.state} → ${next}`);
      return false;
    }
    this.state = next;
    this.ui.setState(next);
    return true;
  }

  async start() {
    this.ui = new UIManager(this);
    if (!this.device.gl) {
      this.ui.hideLoader();
      this.setState('fallback');
      this.ui.showFallback();
      return;
    }
    this.scenes = new SceneManager(document.getElementById('scene'), this.device);
    this.scenes.onContextLost = () => this.ui.toast('The display paused for a moment. It will come back on its own.');
    this.scenes.onContextRestored = () => this.restartWorld(true);
    this.device.onDowngrade = q => { this.scenes.applyQuality(q); };
    this.input = new InputManager(this.scenes.canvas);
    this.worlds = new WorldManager(this);

    // audio may only start after a real gesture
    const unlock = () => { this.audio.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: false, passive: true });
    window.addEventListener('keydown', unlock, { once: false });

    this.scenes.start();
    const ok = await this.worlds.swap('home', { veil: false });
    this.ui.hideLoader();
    if (!ok) return;

    let visited = false;
    try { visited = localStorage.getItem('aolg.visited') === '1'; localStorage.setItem('aolg.visited', '1'); } catch { /* ignore */ }
    if (!visited && !this.reducedMotion) {
      this.setState('intro');
      await this.ui.playIntro(this.introSignal);
      this.finishIntro();
    } else {
      await wait(400);
      this.setState('home');
      this.ui.showTitle();
    }
  }

  finishIntro() {
    if (this.state !== 'intro') return;
    this.introSignal.skipped = true;
    this.ui.hideIntro();
    this.setState('home');
    setTimeout(() => this.ui.showTitle(), 300);
    this._focusReady();
  }

  /** Keep keyboard focus on something visible after a screen changes. */
  _focusReady(delay = 700) {
    setTimeout(() => {
      const a = document.activeElement;
      if (!a || a === document.body || !a.offsetParent || a.closest('[hidden]')) document.querySelector('#ready')?.focus({ preventScroll: true });
    }, delay);
  }

  get world() { return this.worlds?.current?.meta?.id !== 'home' ? this.worlds?.current : null; }
  get home() { return this.worlds?.currentId === 'home' ? this.worlds.current : null; }

  openSelection() {
    if (this.state !== 'home') return;
    this.audio.unlock();
    this.setState('selection');
    this.home?.toSelection?.();
    this.audio.sfx('touch', { freq: 659.25 });
    setTimeout(() => document.querySelector('.portal-btn')?.focus({ preventScroll: true }), 900);
  }

  async enterWorld(id) {
    if (!['home', 'selection', 'farewell', 'exploring'].includes(this.state)) return;
    const meta = byId(id);
    if (!meta) return;
    this.audio.unlock();
    this.audio.sfx('swell', { notes: [55, 62, 67, 71], dur: 5 });
    if (this.state === 'home' || this.state === 'selection') this.home?.focusIsland?.(id);
    this.setState('loading');
    this.ui.hideFarewell();
    const ok = await this.worlds.swap(id, { label: meta.entering });
    if (!ok) return;
    this.setState('exploring');
    this.ui.showWorldInfo(meta);
    setTimeout(() => {
      const f = document.activeElement;
      if (this.state === 'exploring' && (!f || f === document.body || !f.offsetParent)) document.querySelector('.begin-btn')?.focus({ preventScroll: true });
    }, 600);
  }

  async restartWorld(silent = false) {
    const id = this.worlds.currentId;
    if (!id) return;
    if (id === 'home') { await this.worlds.swap('home', { veil: !silent }); return; }
    if (this.state === 'releasing') return;
    if (this.state === 'writing') this.cancelWriting();
    this.state = 'exploring'; // allow reload from any calm state
    await this.enterWorld(id);
  }

  async _leave(target) {
    if (!['exploring', 'farewell', 'writing'].includes(this.state)) {
      if (target === 'home' && this.state === 'selection') { this.setState('home'); this.home?.toHome?.(); this._focusReady(); }
      return;
    }
    if (this.state === 'writing') { this.ui.closeWriting(); }
    this.ui.hideFarewell();
    this.setState('returning');
    const ok = await this.worlds.swap('home', { label: '' });
    this.state = 'returning';
    this.setState(target);
    if (ok && target === 'selection') this.home?.toSelection?.(true);
    if (target === 'home') { this.ui.showTitle(); this._focusReady(); }
    if (target === 'selection') setTimeout(() => document.querySelector('.portal-btn')?.focus({ preventScroll: true }), 1200);
  }

  goHome() { this._leave('home'); }
  goSelection() { this._leave('selection'); }

  openWriting() {
    if (this.state !== 'exploring' || !this.world) return;
    this.setState('writing');
    this.input.enabled = false;
    // an unfinished entrance would otherwise keep steering the camera
    window.gsap.killTweensOf([this.world.cam.pos, this.world.cam.lookTarget]);
    this.world.focusInteraction();
    // on tall screens the panel covers the lower half: lift the scene so the object stays in view
    const tall = window.innerHeight > window.innerWidth * 1.15;
    window.gsap.to(this.world.cam, { shiftY: tall ? 0.2 : 0, duration: 1.8, ease: 'sine.inOut', overwrite: 'auto' });
    this.audio.duck(0.6);
    this.audio.sfx('open');
    this.ui.openWriting(this.world.meta);
  }

  cancelWriting() {
    if (this.state !== 'writing') return;
    this.ui.closeWriting();
    if (this.world) window.gsap.to(this.world.cam, { shiftY: 0, duration: 1.8, ease: 'sine.inOut', overwrite: 'auto' });
    this.world?.unfocusInteraction();
    this.audio.duck(1);
    this.input.enabled = true;
    this.setState('exploring');
    document.querySelector('.begin-btn')?.focus({ preventScroll: true });
  }

  async confirmRelease(raw) {
    if (this.state !== 'writing' || !this.world) return;
    // the words live only in this local variable, then in the world's GPU textures for the sequence
    let text = (raw || '').trim().slice(0, 280);
    this.setState('releasing');
    this.ui.closeWriting();
    this.audio.duck(1, 3);
    const world = this.world;
    window.gsap.to(world.cam, { shiftY: 0, duration: 2.4, ease: 'sine.inOut', overwrite: 'auto' });
    const skipT = setTimeout(() => this.ui.showSkip(true), 2500);
    try {
      await world.release(text);
    } catch (e) {
      console.error('[release]', e);
    }
    text = null;
    clearTimeout(skipT);
    this.ui.showSkip(false);
    if (this.world !== world) return;
    this.setState('farewell');
    this.ui.showFarewell(world.meta);
  }

  skipRelease() {
    if (this.state !== 'releasing') return;
    this.world?.hurry();
    this.ui.showSkip(false);
  }

  stayInWorld() {
    if (this.state !== 'farewell') return;
    this.ui.hideFarewell();
    this.world?.afterFarewell();
    this.input.enabled = true;
    this.setState('exploring');
  }

  setQuality(v) {
    this.device.setOverride(v);
    this.scenes.applyQuality(this.device.quality);
    if (this.world && this.state === 'exploring') this.ui.toast('Detail level changed. Restart the world to see every change.', 4000);
  }

  setCalm(on) {
    this.reducedMotion = on;
    document.body.classList.toggle('calm', on);
    try { localStorage.setItem('aolg.calm', on ? '1' : '0'); } catch { /* ignore */ }
    if (this.worlds?.current) { this.worlds.current.reduced = on; this.worlds.current.cam.reduced = on; }
  }
}
