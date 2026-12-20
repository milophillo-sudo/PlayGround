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

function hexPath(ctx, r, cut = 0.35, rotation = -Math.PI / 2) {
  const pts = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = rotation + (i * Math.PI * 2) / n;
    const rr = i % 2 === 0 ? r : r * (1 - cut * 0.5);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  // A crystal silhouette: flattened top/bottom points with long side facets.
  const shape = [
    [0, -r],
    [r * 0.74, -r * 0.34],
    [r * 0.66, r * 0.44],
    [0, r],
    [-r * 0.66, r * 0.44],
    [-r * 0.74, -r * 0.34],
  ];
  ctx.beginPath();
  shape.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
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

export function makeNoteTexture(color, kind = 'tap') {
  const c = canvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.translate(128, 128);

  // Outer atmospheric glow.
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 126);
  glow.addColorStop(0, rgba(color, 0.55));
  glow.addColorStop(0.45, rgba(color, 0.16));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(-128, -128, 256, 256);

  // Crystal body.
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  const body = ctx.createLinearGradient(0, -92, 0, 92);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.18, color);
  body.addColorStop(0.7, rgba(color, 0.78));
  body.addColorStop(1, 'rgba(6,12,26,0.95)');
  hexPath(ctx, 92, 0.2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.stroke();
  ctx.restore();

  // Inner glass facet.
  hexPath(ctx, 67, 0.18);
  const inner = ctx.createLinearGradient(0, -60, 0, 60);
  inner.addColorStop(0, 'rgba(255,255,255,0.28)');
  inner.addColorStop(0.5, 'rgba(2,6,16,0.62)');
  inner.addColorStop(1, 'rgba(2,6,16,0.82)');
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(color, 0.9);
  ctx.stroke();

  // Center glyph.
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 16;
  if (kind === 'hold') {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-24 + i * 0, 2 + i * 16);
      ctx.lineTo(0, 20 + i * 16);
      ctx.lineTo(24, 2 + i * 16);
      ctx.stroke();
    }
  } else {
    diamondPath(ctx, 30);
    const core = ctx.createLinearGradient(0, -30, 0, 30);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.55, rgba(color, 0.7));
    core.addColorStop(1, 'rgba(255,255,255,0.25)');
    ctx.fillStyle = core;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
  }
  ctx.restore();

  // Edge notches.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-5, -101, 10, 12);
  ctx.fillRect(-5, 89, 10, 12);

  // Specular slash.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-44, -52);
  ctx.lineTo(-18, -78);
  ctx.stroke();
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
  }

  return tex(c);
}

export function makeHoldBodyTexture(color) {
  const c = canvas(128, 256);
  const ctx = c.getContext('2d');

  const body = ctx.createLinearGradient(0, 0, 128, 0);
  body.addColorStop(0, 'rgba(255,255,255,0)');
  body.addColorStop(0.16, rgba(color, 0.25));
  body.addColorStop(0.5, rgba(color, 0.72));
  body.addColorStop(0.84, rgba(color, 0.25));
  body.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, 128, 256);

  // Side rails.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillRect(12, 0, 3, 256);
  ctx.fillRect(113, 0, 3, 256);

  // Moving chevron.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(34, 176);
  ctx.lineTo(64, 206);
  ctx.lineTo(94, 176);
  ctx.stroke();
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(34, 86);
  ctx.lineTo(64, 116);
  ctx.lineTo(94, 86);
  ctx.stroke();
  ctx.restore();

  return tex(c, { repeat: [1, 1] });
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
