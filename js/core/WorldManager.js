// Loads, swaps and disposes worlds. Only one world exists at a time.
import { byId } from '../worlds/registry.js';

export class WorldManager {
  constructor(app) {
    this.app = app;
    this.current = null;
    this.currentId = null;
    this.busy = false;
  }

  context(meta) {
    const a = this.app;
    return { app: a, renderer: a.scenes.renderer, audio: a.audio, quality: a.device.quality, reducedMotion: a.reducedMotion, ui: a.ui, meta, device: a.device, begin: () => a.openWriting() };
  }

  /** Swap to a new world behind the veil. kind: 'home' or a world id. */
  async swap(kind, { label = '', veil = true } = {}) {
    if (this.busy) return false;
    this.busy = true;
    const a = this.app;
    const meta = kind === 'home' ? { id: 'home', name: 'The Art of Letting Go' } : byId(kind);
    try {
      if (veil) await a.ui.veilIn(label, kind === 'home' ? 1.0 : 1.2);
      a.ui.setTheme(kind === 'home' ? null : kind);
      this._disposeCurrent();

      let mod;
      try {
        mod = kind === 'home' ? await import('../worlds/home/HomeScene.js') : await meta.load();
      } catch (e) {
        throw new Error(`Couldn't load ${meta?.name || kind}. Check your connection and try again.`, { cause: e });
      }
      const World = mod.default;
      const world = new World(this.context(meta));
      await world.init();
      await a.scenes.warm(world);
      this.current = world; this.currentId = kind;
      a.scenes.setActive(world);
      a.input.setTarget({ camera: world.cam, world });
      a.input.enabled = true;
      a.audio.playAmbience(world.soundscape, 3.5);
      world.entrance = world.enter?.() || null; // note: gsap tweens are thenables, never return them from async fns
      if (veil) a.ui.veilOut(kind === 'home' ? 1.6 : 2.2);
      this.busy = false;
      return true;
    } catch (err) {
      console.error('[world]', err);
      this.busy = false;
      this._disposeCurrent();
      a.ui.setTheme(null);
      a.ui.toast(err.message || 'That world could not open. Please try another.');
      if (kind !== 'home') {
        // recover to the entrance so the visitor is never stuck behind the veil
        await this.swap('home', { veil: false });
        a.ui.veilOut(1.2);
        a.setState('selection');
        this.current?.toSelection?.(true);
      } else {
        a.ui.veilOut(1);
      }
      return false;
    }
  }

  _disposeCurrent() {
    const w = this.current;
    if (!w) return;
    this.app.scenes.setActive(null);
    this.app.input.setTarget(null);
    try { w.dispose(); } catch (e) { console.warn('[world dispose]', e); }
    this.current = null; this.currentId = null;
    this.app.scenes.renderer.renderLists.dispose();
  }
}
