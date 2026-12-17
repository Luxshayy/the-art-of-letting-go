// Painted (Canvas 2D) previews for the world portals. Cheap, crisp, no image files.
import { fbm2, valueNoise2 } from './noise.js';
import { rng } from './AnimationUtils.js';

function grad(g, w, h, stops, x0 = 0, y0 = 0, x1 = 0, y1 = h) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function glow(g, x, y, r, color, alpha = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = alpha; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
}
function ridge(g, w, h, yBase, amp, freq, seed, fill, sharp = 0.4) {
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    const u = x / w;
    const n = fbm2(u * freq, seed, 5, seed) * 0.5 + 0.5;
    const r = 1 - Math.abs(fbm2(u * freq * 1.7 + 3, seed, 3, seed + 2));
    g.lineTo(x, yBase - amp * (n * (1 - sharp) + r * n * sharp * 1.3));
  }
  g.lineTo(w, h); g.closePath(); g.fillStyle = fill; g.fill();
}

const painters = {
  'deep-blue'(g, w, h) {
    const R = rng(11);
    grad(g, w, h, [[0, '#57d3d8'], [0.16, '#1b8aa6'], [0.5, '#0a3d63'], [1, '#03101f']]);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = w * (0.1 + i * 0.17 + R() * 0.05);
      const gr = g.createLinearGradient(0, 0, 0, h * 0.85);
      gr.addColorStop(0, 'rgba(180,250,255,0.22)'); gr.addColorStop(1, 'rgba(180,250,255,0)');
      g.fillStyle = gr; g.beginPath();
      g.moveTo(x - w * 0.02, 0); g.lineTo(x + w * 0.03, 0); g.lineTo(x + w * 0.16 + R() * 20, h * 0.85); g.lineTo(x + w * 0.04, h * 0.85); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    ridge(g, w, h, h * 0.84, h * 0.1, 3, 4, '#062238', 0.6);
    ridge(g, w, h, h * 0.94, h * 0.08, 5, 7, '#03121f', 0.5);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { // glowing plants
      const x = R() * w, y = h * (0.86 + R() * 0.1), ht = h * (0.06 + R() * 0.1);
      g.strokeStyle = 'rgba(90,230,230,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - ht * 0.5, x + R() * 8 - 4, y - ht); g.stroke();
      glow(g, x + 2, y - ht, 7 + R() * 6, R() < 0.3 ? 'rgba(220,120,255,0.9)' : 'rgba(110,255,240,0.9)');
    }
    for (let i = 0; i < 3; i++) { // jellyfish
      const x = w * (0.2 + R() * 0.6), y = h * (0.25 + R() * 0.3), r = 7 + R() * 8;
      glow(g, x, y, r * 3, 'rgba(255,150,230,0.35)');
      g.fillStyle = 'rgba(255,200,240,0.55)'; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(255,190,240,0.35)'; g.lineWidth = 0.8;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * r * 0.35, y); g.bezierCurveTo(x + k * r * 0.4 + 4, y + r * 1.5, x + k * r * 0.3 - 4, y + r * 2.5, x + k * r * 0.4, y + r * 3.5); g.stroke(); }
    }
    for (let i = 0; i < 26; i++) { // school of glowing fish
      const x = w * 0.55 + Math.cos(i * 0.7) * w * 0.25 + R() * 14, y = h * 0.58 + Math.sin(i * 1.3) * h * 0.06 + R() * 10;
      glow(g, x, y, 5, 'rgba(160,255,250,0.85)');
      g.fillStyle = 'rgba(220,255,255,0.9)'; g.beginPath(); g.ellipse(x, y, 3.2, 1.3, 0.1, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(200,250,255,${R() * 0.5})`; g.fillRect(R() * w, R() * h, 1.2, 1.2); }
    g.globalCompositeOperation = 'source-over';
  },

  'butterfly-garden'(g, w, h) {
    const R = rng(5);
    grad(g, w, h, [[0, '#7d6d9e'], [0.32, '#d59aa6'], [0.52, '#f6c48c'], [0.6, '#ffe2ae'], [1, '#ffe2ae']]);
    glow(g, w * 0.62, h * 0.56, w * 0.7, 'rgba(255,222,160,0.8)');
    glow(g, w * 0.62, h * 0.57, w * 0.09, 'rgba(255,250,230,1)');
    ridge(g, w, h, h * 0.6, h * 0.06, 2.5, 3, '#b48aa0', 0.2);
    ridge(g, w, h, h * 0.64, h * 0.05, 3.5, 8, '#8f8a78', 0.2);
    ridge(g, w, h, h * 0.7, h * 0.04, 4, 12, '#5f7448', 0.1);
    // tree on the left
    g.fillStyle = '#3c3a2c';
    g.beginPath(); g.moveTo(w * 0.1, h * 0.75); g.quadraticCurveTo(w * 0.16, h * 0.5, w * 0.12, h * 0.3); g.lineTo(w * 0.15, h * 0.3); g.quadraticCurveTo(w * 0.2, h * 0.5, w * 0.16, h * 0.75); g.fill();
    for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, d = R(); glow(g, w * 0.13 + Math.cos(a) * d * w * 0.22, h * 0.26 + Math.sin(a) * d * h * 0.1, 14 + R() * 10, R() < 0.5 ? 'rgba(90,110,60,0.6)' : 'rgba(180,170,90,0.45)'); }
    grad(g, w, h * 0.0, []);
    const gg = g.createLinearGradient(0, h * 0.68, 0, h);
    gg.addColorStop(0, '#7d8f4c'); gg.addColorStop(1, '#2f3f22');
    g.fillStyle = gg; g.fillRect(0, h * 0.7, w, h * 0.3);
    for (let i = 0; i < 260; i++) { // grass + flowers
      const x = R() * w, y = h * 0.7 + Math.pow(R(), 0.8) * h * 0.3, s = (y - h * 0.68) / (h * 0.32);
      g.strokeStyle = `rgba(${150 + R() * 60},${170 + R() * 40},${70 + R() * 30},0.6)`; g.lineWidth = 0.8 + s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y - 6 - s * 14); g.stroke();
      if (R() < 0.45) { g.fillStyle = R() < 0.3 ? '#fff3f3' : R() < 0.5 ? '#f3a3c0' : R() < 0.7 ? '#c7a6e8' : '#ffd27a'; g.beginPath(); g.arc(x, y - 6 - s * 14, 1 + s * 2.6, 0, Math.PI * 2); g.fill(); }
    }
    const butter = ['#ff9f43', '#8fd3ff', '#fff3a0', '#ffffff', '#f6a8d8'];
    for (let i = 0; i < 9; i++) {
      const x = w * (0.2 + R() * 0.7), y = h * (0.3 + R() * 0.45), s = 3 + R() * 5;
      g.fillStyle = butter[i % butter.length];
      g.beginPath(); g.ellipse(x - s * 0.6, y, s * 0.7, s * 0.45, -0.6, 0, Math.PI * 2); g.ellipse(x + s * 0.6, y, s * 0.7, s * 0.45, 0.6, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 50; i++) glow(g, R() * w, h * (0.3 + R() * 0.5), 2 + R() * 3, 'rgba(255,230,160,0.8)');
    g.globalCompositeOperation = 'source-over';
  },

  'sky-of-lanterns'(g, w, h) {
    const R = rng(21);
    grad(g, w, h, [[0, '#060a22'], [0.45, '#16204a'], [0.66, '#3a3466'], [0.72, '#5a3f66'], [1, '#0a0f24']]);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(230,235,255,${R() * 0.8})`; const s = R() * 1.4 + 0.3; g.fillRect(R() * w, R() * h * 0.65, s, s); }
    ridge(g, w, h, h * 0.7, h * 0.12, 2.6, 5, '#1d1f45', 0.6);
    ridge(g, w, h, h * 0.74, h * 0.08, 3.6, 9, '#121633', 0.5);
    grad(g, w, 0, []);
    const lake = g.createLinearGradient(0, h * 0.74, 0, h);
    lake.addColorStop(0, '#2a2a55'); lake.addColorStop(1, '#0b0f26');
    g.fillStyle = lake; g.fillRect(0, h * 0.745, w, h * 0.3);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const depth = R(); const x = R() * w, y = h * (0.08 + depth * 0.6), s = 1 + (1 - depth) * 0 + depth * 4;
      glow(g, x, y, s * 4, 'rgba(255,170,70,0.55)');
      g.fillStyle = 'rgba(255,214,140,0.95)'; g.beginPath(); g.ellipse(x, y, s * 0.6, s * 0.8, 0, 0, Math.PI * 2); g.fill();
      if (y > h * 0.4) glow(g, x, h * 1.49 - y, s * 2.4, 'rgba(255,160,70,0.25)');
    }
    g.globalCompositeOperation = 'source-over';
    ridge(g, w, h, h * 0.98, h * 0.08, 6, 13, '#05081a', 0.2);
  },

  'river-of-memories'(g, w, h) {
    const R = rng(8);
    grad(g, w, h, [[0, '#8c86b5'], [0.3, '#e3a9b8'], [0.5, '#fbd3c0'], [1, '#fbd3c0']]);
    glow(g, w * 0.5, h * 0.5, w * 0.6, 'rgba(255,230,210,0.7)');
    ridge(g, w, h, h * 0.52, h * 0.06, 2.4, 2, '#b79ab4', 0.3);
    ridge(g, w, h, h * 0.56, h * 0.05, 3.4, 6, '#94859e', 0.3);
    g.fillStyle = '#5d6b55'; g.fillRect(0, h * 0.555, w, h);
    // river in perspective
    const rv = g.createLinearGradient(0, h * 0.55, 0, h);
    rv.addColorStop(0, '#fbe0d4'); rv.addColorStop(0.3, '#c9a7c0'); rv.addColorStop(1, '#5d6c8f');
    g.fillStyle = rv; g.beginPath();
    g.moveTo(w * 0.47, h * 0.555); g.lineTo(w * 0.53, h * 0.555);
    g.bezierCurveTo(w * 0.6, h * 0.7, w * 0.95, h * 0.8, w * 1.05, h); g.lineTo(-w * 0.1, h);
    g.bezierCurveTo(w * 0.1, h * 0.8, w * 0.42, h * 0.7, w * 0.47, h * 0.555); g.fill();
    g.globalAlpha = 0.5; glow(g, w * 0.5, h * 0.58, w * 0.25, 'rgba(255,240,230,1)'); g.globalAlpha = 1;
    for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(255,240,240,0.25)'; g.lineWidth = 0.7; const y = h * (0.6 + R() * 0.38); const x = w * 0.5 + (R() - 0.5) * (y - h * 0.5) * 1.6; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.stroke(); }
    // blossoms
    const blossoms = (cx, cy, rad) => {
      g.strokeStyle = '#3e2f35'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx < w / 2 ? 0 : w, cy + rad); g.quadraticCurveTo(cx, cy + rad * 0.6, cx + (cx < w / 2 ? rad : -rad), cy); g.stroke();
      for (let i = 0; i < 120; i++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad; const c = R() < 0.4 ? '#ffe3ec' : R() < 0.6 ? '#f6b2c8' : '#f9cad8'; g.fillStyle = c; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * 0.7, 2 + R() * 3, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    };
    blossoms(w * 0.08, h * 0.12, w * 0.36);
    blossoms(w * 0.95, h * 0.2, w * 0.3);
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,215,228,0.85)'; g.beginPath(); g.ellipse(R() * w, R() * h, 2.2, 1.3, R() * 3, 0, Math.PI * 2); g.fill(); }
  },

  'quiet-winter'(g, w, h) {
    const R = rng(31);
    grad(g, w, h, [[0, '#0c1430'], [0.45, '#22345e'], [0.62, '#5a6f98'], [1, '#5a6f98']]);
    for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(230,240,255,${R() * 0.6})`; g.fillRect(R() * w, R() * h * 0.5, 1, 1); }
    glow(g, w * 0.7, h * 0.18, w * 0.35, 'rgba(200,220,255,0.35)');
    g.fillStyle = '#f2f6ff'; g.beginPath(); g.arc(w * 0.7, h * 0.18, w * 0.055, 0, Math.PI * 2); g.fill();
    ridge(g, w, h, h * 0.6, h * 0.16, 2.6, 4, '#8e9ec2', 0.7);
    ridge(g, w, h, h * 0.65, h * 0.08, 3.5, 7, '#56688f', 0.5);
    const snow = g.createLinearGradient(0, h * 0.66, 0, h);
    snow.addColorStop(0, '#9fb2d6'); snow.addColorStop(1, '#e4ecfa');
    g.fillStyle = snow; g.fillRect(0, h * 0.66, w, h);
    const tree = (x, y, s, c) => {
      g.fillStyle = c;
      for (let k = 0; k < 5; k++) { const ty = y - k * s * 0.55, tw = s * (1 - k * 0.17); g.beginPath(); g.moveTo(x, ty - s * 0.9); g.lineTo(x + tw * 0.55, ty); g.lineTo(x - tw * 0.55, ty); g.fill(); }
      g.fillStyle = 'rgba(235,242,255,0.75)';
      for (let k = 0; k < 5; k++) { const ty = y - k * s * 0.55, tw = s * (1 - k * 0.17); g.beginPath(); g.moveTo(x, ty - s * 0.9); g.lineTo(x + tw * 0.2, ty - s * 0.45); g.lineTo(x - tw * 0.3, ty - s * 0.35); g.fill(); }
    };
    for (let i = 0; i < 22; i++) tree(R() * w, h * (0.66 + R() * 0.03), 8 + R() * 8, '#2c3d5c');
    glow(g, w * 0.32, h * 0.655, 18, 'rgba(255,190,110,0.9)');
    g.fillStyle = '#ffd59a'; g.fillRect(w * 0.31, h * 0.648, 4, 3);
    tree(w * 0.05, h * 0.95, 46, '#1b2740'); tree(w * 0.92, h * 0.98, 56, '#1b2740'); tree(w * 0.8, h * 0.82, 26, '#24324f');
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + R() * 0.6})`; g.beginPath(); g.arc(R() * w, R() * h, R() * 1.6 + 0.4, 0, Math.PI * 2); g.fill(); }
  },
};

export function paintPreview(canvas, id) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = 240, h = 344;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  try { painters[id]?.(g, w, h); } catch (e) { console.warn('[preview]', id, e); g.fillStyle = '#2a2850'; g.fillRect(0, 0, w, h); }
  // soft vignette
  const v = g.createRadialGradient(w / 2, h * 0.55, h * 0.2, w / 2, h * 0.55, h * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,10,30,0.45)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  void valueNoise2;
}
