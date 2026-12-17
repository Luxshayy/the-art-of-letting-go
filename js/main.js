// Entry point.
import { App } from './core/App.js';

function boot() {
  if (!window.gsap) {
    document.querySelector('.loader-text').textContent = 'Something needed to draw the worlds did not load. Please refresh the page.';
    console.error('[boot] GSAP missing (vendor/gsap.min.js)');
    return;
  }
  const app = new App();
  window.__aolg = app; // handy for debugging in the console; holds no visitor text
  app.start().catch(err => {
    console.error('[boot]', err);
    document.querySelector('.loader-text').textContent = 'The worlds could not start. Please refresh the page.';
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
