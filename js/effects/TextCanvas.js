// Turns the visitor's words into pixels (for textures) or points (for particles).
// Canvases are wiped as soon as they've been used — nothing is kept.

export function wrapLines(ctx, text, maxWidth, maxLines = 6) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
    // break very long single words
    while (ctx.measureText(line).width > maxWidth && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
      lines.push(line.slice(0, cut)); line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}

/**
 * Draws text centred on a canvas. Font size shrinks until it fits.
 * Returns { canvas, lines, fontSize }.
 */
export function drawText(text, {
  width = 1024, height = 512, family = '"Cormorant", Georgia, serif', style = 'italic', weight = 400,
  maxSize = 96, minSize = 30, color = '#ffffff', lineHeight = 1.2, padding = 0.08, maxLines = 5,
  background = null, canvas = null, shadow = null, align = 'center',
} = {}) {
  const c = canvas || document.createElement('canvas');
  c.width = width; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, width, height);
  if (background) { g.fillStyle = background; g.fillRect(0, 0, width, height); }
  const innerW = width * (1 - padding * 2), innerH = height * (1 - padding * 2);
  let size = maxSize, lines = [];
  for (; size >= minSize; size -= 4) {
    g.font = `${style} ${weight} ${size}px ${family}`;
    lines = wrapLines(g, text, innerW, maxLines);
    if (lines.length * size * lineHeight <= innerH) break;
  }
  g.font = `${style} ${weight} ${size}px ${family}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = color;
  if (shadow) { g.shadowColor = shadow.color; g.shadowBlur = shadow.blur; }
  const total = lines.length * size * lineHeight;
  const x = align === 'center' ? width / 2 : width * padding;
  lines.forEach((l, i) => g.fillText(l, x, height / 2 - total / 2 + size * lineHeight * (i + 0.5)));
  return { canvas: c, lines, fontSize: size };
}

/** Sample opaque pixels of a canvas into centred points (x right, y up), unit = canvas width. */
export function samplePoints(canvas, { step = 3, max = 6000, threshold = 120 } = {}) {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const { width: w, height: h } = canvas;
  const data = g.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4 + 3] > threshold) pts.push((x - w / 2) / w, (h / 2 - y) / w);
    }
  }
  // thin evenly if too many
  let out = pts;
  const n = pts.length / 2;
  if (n > max) {
    out = [];
    const keep = max / n;
    let acc = 0;
    for (let i = 0; i < n; i++) { acc += keep; if (acc >= 1) { acc -= 1; out.push(pts[i * 2], pts[i * 2 + 1]); } }
  }
  return new Float32Array(out);
}

export function wipe(canvas) {
  if (!canvas) return;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 1;
}
