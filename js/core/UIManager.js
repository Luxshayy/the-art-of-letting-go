// All DOM: portals, HUD, menu, writing panel, farewell, veil, toast.
import { WORLDS } from '../worlds/registry.js';
import { paintPreview } from '../utils/previews.js';
import { wait } from '../utils/AnimationUtils.js';

const $ = (s, r = document) => r.querySelector(s);

export class UIManager {
  constructor(app) {
    this.app = app;
    this.el = {
      body: document.body,
      loader: $('#loader'), intro: $('#intro'), veil: $('#veil'), veilLabel: $('#veil .veil-label'),
      ready: $('#ready'), portals: $('.portals'),
      hudHome: $('.hud-home'), hudWorlds: $('.hud-worlds'), sound: $('.hud-sound'), menuBtn: $('.hud-menu'), menu: $('#menu'),
      volume: $('#volume'), quality: $('#quality'), calm: $('#calm'),
      worldName: $('.world-name'), worldTagline: $('.world-tagline'), hint: $('.world-hint'), begin: $('.begin-btn'),
      writing: $('#writing'), form: $('#writing form'), question: $('#writing-q'), textarea: $('#thought'),
      skip: $('#skip-release'), farewell: $('#farewell'), farewellMsg: $('.farewell-msg'),
      toast: $('#toast'), fallback: $('#fallback'),
    };
    this._buildPortals();
    this._wire();
  }

  _buildPortals() {
    const frag = document.createDocumentFragment();
    for (const w of WORLDS) {
      const li = document.createElement('li');
      li.className = 'portal';
      li.innerHTML = `
        <button class="portal-btn" type="button" data-world="${w.id}" aria-label="Enter ${w.name}. ${w.description}">
          <span class="portal-window" style="--portal-glow:${w.glow}"><canvas aria-hidden="true"></canvas></span>
          <span class="portal-text">
            <span class="portal-name">${w.name}</span>
            <span class="portal-desc">${w.description}</span>
          </span>
        </button>`;
      paintPreview(li.querySelector('canvas'), w.id);
      frag.appendChild(li);
    }
    this.el.portals.appendChild(frag);
  }

  _wire() {
    const { el, app } = this;
    el.ready.addEventListener('click', () => app.openSelection());
    el.portals.addEventListener('click', e => {
      const b = e.target.closest('.portal-btn');
      if (!b) return;
      b.classList.add('chosen');
      setTimeout(() => b.classList.remove('chosen'), 2400);
      app.enterWorld(b.dataset.world);
    });
    // subtle parallax inside portal windows
    el.portals.addEventListener('pointermove', e => {
      const b = e.target.closest('.portal-btn'); if (!b || e.pointerType !== 'mouse') return;
      const r = b.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      const c = b.querySelector('.portal-window');
      c.style.setProperty('--px', `${-nx * 10}px`); c.style.setProperty('--py', `${-ny * 10}px`);
    });
    el.portals.addEventListener('pointerout', e => {
      const b = e.target.closest('.portal-btn'); if (!b) return;
      const c = b.querySelector('.portal-window'); c.style.setProperty('--px', '0px'); c.style.setProperty('--py', '0px');
    });

    el.hudHome.addEventListener('click', () => app.goHome());
    el.hudWorlds.addEventListener('click', () => app.goSelection());
    el.sound.addEventListener('click', () => app.audio.setEnabled(!app.audio.enabled));
    el.menuBtn.addEventListener('click', () => this.toggleMenu());
    el.menu.addEventListener('click', e => {
      const a = e.target.closest('[data-action]')?.dataset.action;
      if (!a) return;
      this.toggleMenu(false);
      if (a === 'reset-view') app.world?.resetView();
      if (a === 'restart') app.restartWorld();
      if (a === 'worlds') app.goSelection();
    });
    document.addEventListener('pointerdown', e => {
      if (!el.menu.hidden && !el.menu.contains(e.target) && !el.menuBtn.contains(e.target)) this.toggleMenu(false);
    });
    el.volume.value = Math.round(app.audio.volume * 100);
    el.volume.addEventListener('input', () => { app.audio.setVolume(el.volume.value / 100); if (!app.audio.enabled) app.audio.setEnabled(true); });
    el.quality.value = app.device.override || 'auto';
    el.quality.addEventListener('change', () => app.setQuality(el.quality.value));
    el.calm.checked = app.reducedMotion;
    el.calm.addEventListener('change', () => app.setCalm(el.calm.checked));

    app.audio.onChange(a => {
      const on = a.enabled;
      el.sound.setAttribute('aria-pressed', String(on));
      el.sound.setAttribute('aria-label', on ? 'Mute sound' : 'Turn sound on');
    });
    el.sound.setAttribute('aria-pressed', String(app.audio.enabled));
    el.sound.setAttribute('aria-label', app.audio.enabled ? 'Mute sound' : 'Turn sound on');

    el.begin.addEventListener('click', () => app.openWriting());

    el.form.addEventListener('submit', e => { e.preventDefault(); app.confirmRelease(el.textarea.value); });
    el.writing.addEventListener('click', e => {
      const a = e.target.closest('[data-writing]')?.dataset.writing;
      if (a === 'cancel') app.cancelWriting();
      if (a === 'silent') app.confirmRelease('');
      if (e.target === el.writing) app.cancelWriting();
    });
    el.textarea.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); app.confirmRelease(el.textarea.value); }
    });
    el.skip.addEventListener('click', () => app.skipRelease());
    el.farewell.addEventListener('click', e => {
      const a = e.target.closest('[data-farewell]')?.dataset.farewell;
      if (a === 'stay') app.stayInWorld();
      if (a === 'worlds') app.goSelection();
    });

    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!el.menu.hidden) { this.toggleMenu(false); el.menuBtn.focus(); return; }
      if (app.state === 'writing') app.cancelWriting();
      else if (app.state === 'intro') app.finishIntro();
    });
  }

  toggleMenu(force) {
    const open = force ?? this.el.menu.hidden;
    this.el.menu.hidden = !open;
    this.el.menuBtn.setAttribute('aria-expanded', String(open));
    if (open) this.el.menu.querySelector('button, input, select')?.focus({ preventScroll: true });
  }

  setState(s) { this.el.body.dataset.state = s; }

  hideLoader() { this.el.loader.classList.add('gone'); setTimeout(() => this.el.loader.remove(), 1600); }

  // ----- Intro -----
  async playIntro(signal) {
    const { intro } = this.el;
    intro.hidden = false;
    const lines = intro.querySelectorAll('.intro-line');
    intro.querySelector('.intro-skip').onclick = () => this.app.finishIntro();
    for (const l of lines) {
      if (signal.skipped) break;
      l.classList.add('on'); await wait(3600);
      if (signal.skipped) break;
      l.classList.remove('on'); await wait(1400);
    }
  }
  hideIntro() {
    const { intro } = this.el;
    intro.querySelectorAll('.intro-line').forEach(l => l.classList.remove('on'));
    intro.style.transition = 'opacity 1s'; intro.style.opacity = '0';
    setTimeout(() => { intro.hidden = true; intro.style.opacity = ''; }, 1000);
  }

  showTitle() { this.el.body.classList.add('title-in'); }

  // ----- Veil -----
  async veilIn(label = '', duration = 1.1) {
    const v = this.el.veil;
    this.el.veilLabel.textContent = label;
    v.classList.add('on');
    v.classList.toggle('labelled', !!label);
    await new Promise(res => window.gsap.to(v, { opacity: 1, duration, ease: 'sine.inOut', onComplete: res }));
  }
  async veilOut(duration = 1.8) {
    const v = this.el.veil;
    v.classList.remove('labelled');
    await new Promise(res => window.gsap.to(v, { opacity: 0, duration, ease: 'sine.inOut', onComplete: res }));
    v.classList.remove('on');
  }
  setTheme(id) {
    if (id) this.el.body.dataset.world = id; else delete this.el.body.dataset.world;
    this.el.body.classList.toggle('in-world', !!id);
  }

  // ----- In world -----
  showWorldInfo(meta) {
    this.el.worldName.textContent = meta.name;
    this.el.worldTagline.textContent = meta.tagline;
    this.el.begin.textContent = meta.begin;
    this.el.hint.textContent = meta.hint;
    clearTimeout(this._hintT);
    this.el.hint.classList.add('on');
    this._hintT = setTimeout(() => this.el.hint.classList.remove('on'), 9000);
  }

  openWriting(meta) {
    const { writing, question, textarea } = this.el;
    question.textContent = meta.question;
    textarea.value = '';
    writing.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => writing.classList.add('open')));
    setTimeout(() => textarea.focus({ preventScroll: true }), 350);
  }
  closeWriting() {
    const { writing, textarea } = this.el;
    writing.classList.remove('open');
    textarea.value = ''; // discard immediately
    textarea.blur();
    setTimeout(() => { if (!writing.classList.contains('open')) writing.hidden = true; }, 900);
  }

  showSkip(on) { this.el.skip.hidden = !on; }

  showFarewell(meta) {
    const { farewell, farewellMsg } = this.el;
    farewellMsg.innerHTML = '';
    meta.farewell.split(' ').forEach((w, i) => {
      const s = document.createElement('span'); s.className = 'w'; s.textContent = w;
      s.style.transitionDelay = `${0.25 + i * 0.12}s`;
      farewellMsg.append(s, ' ');
    });
    farewell.hidden = false;
    farewell.classList.remove('actions');
    requestAnimationFrame(() => requestAnimationFrame(() => farewell.classList.add('open')));
    clearTimeout(this._fwT);
    this._fwT = setTimeout(() => {
      farewell.classList.add('actions');
      farewell.querySelector('[data-farewell="stay"]').focus({ preventScroll: true });
    }, 2600 + meta.farewell.split(' ').length * 120);
  }
  hideFarewell() {
    const { farewell } = this.el;
    clearTimeout(this._fwT);
    farewell.classList.remove('open', 'actions');
    setTimeout(() => { if (!farewell.classList.contains('open')) farewell.hidden = true; }, 2400);
  }

  toast(msg, ms = 5000) {
    const t = this.el.toast;
    t.textContent = msg; t.hidden = false;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { t.hidden = true; }, ms);
  }

  showFallback() {
    const { fallback } = this.el;
    fallback.hidden = false;
    const form = fallback.querySelector('form'), msg = fallback.querySelector('.fallback-msg');
    form.addEventListener('submit', e => {
      e.preventDefault();
      form.classList.add('fading');
      setTimeout(() => { form.querySelector('textarea').value = ''; form.classList.remove('fading'); msg.textContent = "You are allowed to begin again, even when the past still exists."; }, 6200);
    });
  }
}
