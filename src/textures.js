import * as THREE from 'three';

export const LANE_COLORS = ['#5ee7ff', '#7f9dff', '#d5fbff', '#b07bff', '#ff7bd5'];
export const LANE_GLOWS = ['#24c8ff', '#3f6dff', '#9fefff', '#8a4dff', '#ff3fbd'];

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgba(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, opts = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  t.needsUpdate = true;
  return t;
}

function chamferRect(ctx, x, y, w, h, cut = 10) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

function diamondPath(ctx, r) {
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
}

/**
 * Thin rectangular note bar (3:1).  The silhouette is a crisp chamfered
 * rectangle so it reads clearly on narrow mobile lanes while staying light.
 */
export function makeNoteTexture(color, kind = 'tap') {
  const W = 384, H = 128;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');

  // Soft elliptical aura behind the bar.
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, 0.38);
  const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 190);
  glow.addColorStop(0, rgba(color, 0.5));
  glow.addColorStop(0.55, rgba(color, 0.13));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Main thin bar body.
  const x = 16, y = 31, w = 352, h = 66, cut = 12;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  chamferRect(ctx, x, y, w, h, cut);
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, 'rgba(255,255,255,0.98)');
  body.addColorStop(0.16, rgba(color, 0.96));
  body.addColorStop(0.52, rgba(color, 0.68));
  body.addColorStop(1, 'rgba(5,10,24,0.94)');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.stroke();
  ctx.restore();

  // Inner glass strip.
  chamferRect(ctx, x + 12, y + 12, w - 24, h - 24, 6);
  const inner = ctx.createLinearGradient(0, y + 12, 0, y + h - 12);
  inner.addColorStop(0, 'rgba(255,255,255,0.22)');
  inner.addColorStop(0.45, 'rgba(2,6,16,0.34)');
  inner.addColorStop(1, 'rgba(2,6,16,0.66)');
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rgba(color, 0.85);
  ctx.stroke();

  // Top gloss edge.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillRect(x + 20, y + 5, w - 40, 2.5);
  ctx.restore();

  // Bright end caps.
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillRect(x + 7, y + 13, 3.5, h - 26);
  ctx.fillRect(x + w - 10.5, y + 13, 3.5, h - 26);
  ctx.restore();

  // Center glyph.
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.strokeStyle = 'rgba(255,255,255,0.94)';
  if (kind === 'hold') {
    // Twin downward chevrons: keep holding the bar.
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const oy of [-9, 9]) {
      ctx.beginPath();
      ctx.moveTo(-20, oy - 7);
      ctx.lineTo(0, oy + 8);
      ctx.lineTo(20, oy - 7);
      ctx.stroke();
    }
  } else {
    // Slim center diamond and flanking dashes.
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(0, -12);
    ctx.lineTo(24, 0);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-74, -2.5, 32, 5);
    ctx.fillRect(42, -2.5, 32, 5);
  }
  ctx.restore();

  return tex(c);
}

export function makeWideTexture(kind, color) {
  const c = canvas(1024, 256);
  const ctx = c.getContext('2d');
  const dir = kind === 'swipeL' ? -1 : 1;

  if (kind === 'beam') {
    const glow = ctx.createLinearGradient(0, 0, 0, 256);
    glow.addColorStop(0, 'rgba(255,255,255,0)');
    glow.addColorStop(0.36, rgba(color, 0.18));
    glow.addColorStop(0.5, 'rgba(255,255,255,0.82)');
    glow.addColorStop(0.64, rgba(color, 0.18));
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1024, 256);

    // Core ribbon.
    const band = ctx.createLinearGradient(0, 0, 1024, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.08, rgba(color, 0.5));
    band.addColorStop(0.24, 'rgba(255,255,255,0.98)');
    band.addColorStop(0.5, '#ffffff');
    band.addColorStop(0.76, 'rgba(255,255,255,0.98)');
    band.addColorStop(0.92, rgba(color, 0.5));
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 116, 1024, 24);

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillRect(0, 126, 1024, 4);
    ctx.restore();

    // Vertical energy filaments.
    for (let i = 0; i < 26; i++) {
      const x = 30 + i * 38 + ((i * 53) % 19);
      const h = 34 + ((i * 47) % 80);
      const a = 0.12 + ((i * 29) % 45) / 100;
      const g = ctx.createLinearGradient(0, 128 - h, 0, 128 + h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, rgba(color, a));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 128 - h, 1.5, h * 2);
    }

    // Center sigil.
    ctx.save();
    ctx.translate(512, 128);
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 30;
    diamondPath(ctx, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.restore();

    // Crisp upper/lower rails keep the beam a clean rectangle.
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillRect(8, 102, 1008, 2);
    ctx.fillRect(8, 152, 1008, 2);
  } else {
    // Swipe ribbon.
    const band = ctx.createLinearGradient(0, 0, 1024, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.06, rgba(color, 0.15));
    band.addColorStop(0.22, rgba(color, 0.72));
    band.addColorStop(0.5, 'rgba(255,255,255,0.98)');
    band.addColorStop(0.78, rgba(color, 0.72));
    band.addColorStop(0.94, rgba(color, 0.15));
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 108, 1024, 40);

    // Chevrons.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 20;
    for (let i = 0; i < 9; i++) {
      const x = 96 + i * 108;
      const fade = 1 - Math.abs(x - 512) / 700;
      ctx.globalAlpha = 0.25 + fade * 0.75;
      ctx.beginPath();
      ctx.moveTo(x - 22 * dir, 96);
      ctx.lineTo(x + 22 * dir, 128);
      ctx.lineTo(x - 22 * dir, 160);
      ctx.stroke();
    }
    ctx.restore();

    // Direction caps.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let s = 0; s < 2; s++) {
      const x = s ? 970 : 54;
      ctx.fillStyle = rgba(color, 0.8);
      ctx.shadowColor = color;
      ctx.shadowBlur = 30;
      ctx.beginPath();
      ctx.moveTo(x + 18 * dir, 128);
      ctx.lineTo(x - 12 * dir, 92);
      ctx.lineTo(x - 12 * dir, 164);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp rails.
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillRect(8, 105, 1008, 2);
    ctx.fillRect(8, 149, 1008, 2);
  }

  return tex(c);
}

export function makeHoldBodyTexture(color) {
  const c = canvas(128, 256);
  const ctx = c.getContext('2d');

  // Translucent colour channel.
  const body = ctx.createLinearGradient(0, 0, 128, 0);
  body.addColorStop(0, 'rgba(255,255,255,0)');
  body.addColorStop(0.14, rgba(color, 0.10));
  body.addColorStop(0.5, rgba(color, 0.36));
  body.addColorStop(0.86, rgba(color, 0.10));
  body.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, 128, 256);

  // Outer white rails + inner coloured rails.
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(9, 0, 4, 256);
  ctx.fillRect(115, 0, 4, 256);
  ctx.fillStyle = rgba(color, 0.9);
  ctx.fillRect(17, 0, 1.5, 256);
  ctx.fillRect(109.5, 0, 1.5, 256);
  ctx.restore();

  // Center energy lane.
  ctx.fillStyle = rgba(color, 0.5);
  ctx.fillRect(63, 0, 2, 256);

  // Flowing chevrons.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.86)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 12;
  for (const y of [64, 192]) {
    ctx.beginPath();
    ctx.moveTo(36, y - 22);
    ctx.lineTo(64, y + 6);
    ctx.lineTo(92, y - 22);
    ctx.stroke();
  }
  ctx.restore();

  // Tech tick between chevrons.
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(24, 127, 80, 2);

  return tex(c, { repeat: [1, 1] });
}

/**
 * Rectangular receptor frame drawn on the same 3:1 footprint as the notes
 * (384x128 artwork with 128 padding) so notes lock cleanly inside it.
 * Used upright at the judgment line and flat as a floor pad.
 */
export function makeReceptorTexture(color) {
  const W = 384, H = 144;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');

  // Faint interior plate.
  chamferRect(ctx, 20, 16, 344, 112, 14);
  const fill = ctx.createLinearGradient(0, 16, 0, 128);
  fill.addColorStop(0, 'rgba(255,255,255,0.05)');
  fill.addColorStop(0.5, rgba(color, 0.16));
  fill.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = fill;
  ctx.fill();

  // Outer lane-coloured frame.
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = rgba(color, 0.95);
  ctx.lineWidth = 4;
  chamferRect(ctx, 20, 16, 344, 112, 14);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 1.5;
  chamferRect(ctx, 27, 23, 330, 98, 10);
  ctx.stroke();

  // White corner brackets just outside the frame.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.lineCap = 'square';
  const corners = [[8, 6, 1, 1], [376, 6, -1, 1], [8, 138, 1, -1], [376, 138, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 32, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 26);
    ctx.stroke();
  }
  ctx.restore();

  // Center alignment ticks.
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(170, 70, 44, 4);
  ctx.fillStyle = rgba(color, 0.92);
  ctx.fillRect(154, 69, 12, 6);
  ctx.fillRect(218, 69, 12, 6);

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(188, 2, 8, 9);
  ctx.fillRect(188, 133, 8, 9);

  return tex(c);
}

export function makeGlowTexture(color) {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.18, rgba(color, 0.8));
  g.addColorStop(0.48, rgba(color, 0.25));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return tex(c);
}

export function makeArrowTexture(color) {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.translate(64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.moveTo(-26, -28);
  ctx.lineTo(18, 0);
  ctx.lineTo(-26, 28);
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-44, -28);
  ctx.lineTo(0, 0);
  ctx.lineTo(-44, 28);
  ctx.stroke();
  return tex(c);
}

export function makePillarTexture(color) {
  const c = canvas(128, 256);
  const ctx = c.getContext('2d');
  const h = ctx.createLinearGradient(0, 0, 128, 0);
  h.addColorStop(0, 'rgba(255,255,255,0)');
  h.addColorStop(0.34, rgba(color, 0.16));
  h.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  h.addColorStop(0.66, rgba(color, 0.16));
  h.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 128, 256);
  const v = ctx.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.22, 'rgba(0,0,0,1)');
  v.addColorStop(0.72, 'rgba(0,0,0,1)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 128, 256);
  return tex(c);
}

export function makeNebulaTexture(seed = 1, tint = '#4d5bff') {
  const size = 256;
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = size * (0.2 + rand() * 0.6);
    const y = size * (0.2 + rand() * 0.6);
    const r = size * (0.08 + rand() * 0.24);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(tint, 0.05 + rand() * 0.08));
    g.addColorStop(0.5, rgba(tint, 0.02 + rand() * 0.04));
    g.addColorStop(1, rgba(tint, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return tex(c);
}

export function makeSoftParticleTexture() {
  const c = canvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(210,250,255,0.8)');
  g.addColorStop(0.6, 'rgba(120,220,255,0.18)');
  g.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return tex(c);
}

export function makeStarTexture() {
  const c = canvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(190,245,255,0.9)');
  g.addColorStop(0.5, 'rgba(120,200,255,0.15)');
  g.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(220,252,255,0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(32, 2); ctx.lineTo(32, 62);
  ctx.moveTo(2, 32); ctx.lineTo(62, 32);
  ctx.stroke();
  return tex(c);
}

export function makeWideGradientTexture(color) {
  const c = canvas(64, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, rgba(color, 0.8));
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  return tex(c);
}
