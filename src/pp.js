/**
 * Performance Point (PP) badge artwork.
 *
 * PP keeps the original procedural diamond-sigil language: a chamfered
 * diamond housing wrapped around a tier-specific geometric emblem.  Players
 * build PP from their best chart records, and the profile screen promotes
 * their badge tier as the total climbs.
 */

export const PP_TIERS = [
  { tier: 0, min: 0, name: 'INITIATE', hueA: 200, hueB: 228, hueC: 252 },
  { tier: 1, min: 100, name: 'DRIFTER', hueA: 178, hueB: 208, hueC: 248 },
  { tier: 2, min: 220, name: 'ORBITER', hueA: 156, hueB: 188, hueC: 230 },
  { tier: 3, min: 360, name: 'PULSEMAKER', hueA: 128, hueB: 166, hueC: 210 },
  { tier: 4, min: 540, name: 'NOVA', hueA: 266, hueB: 298, hueC: 340 },
  { tier: 5, min: 760, name: 'QUASAR', hueA: 306, hueB: 338, hueC: 46 },
  { tier: 6, min: 980, name: 'ECLIPSE', hueA: 34, hueB: 62, hueC: 190 },
  { tier: 7, min: 1200, name: 'SINGULARITY', hueA: 44, hueB: 16, hueC: 188 },
];

/** Grade weight applied on top of accuracy when computing chart PP. */
export const PP_GRADE_BONUS = {
  F: 0, D: 0.68, C: 0.76, B: 0.84, A: 0.92, S: 1.0, SS: 1.06, SSS: 1.12, X: 1.2,
};

/** Same accuracy boundaries the game uses for its grade letters. */
export function gradeFromAccuracy(accuracy) {
  const acc = Math.max(0, Math.min(1, Number(accuracy) || 0));
  if (acc >= 0.999999) return 'X';
  if (acc >= 0.99) return 'SSS';
  if (acc >= 0.97) return 'SS';
  if (acc >= 0.93) return 'S';
  if (acc >= 0.86) return 'A';
  if (acc >= 0.78) return 'B';
  if (acc >= 0.68) return 'C';
  if (acc >= 0.55) return 'D';
  return 'F';
}

/**
 * PP earned by a single chart clear.
 * Level sets the ceiling; accuracy and the grade letter scale the yield.
 */
export function chartPP(level, accuracy, grade) {
  const lv = Math.max(1, Number(level) || 1);
  let acc = Number(accuracy);
  if (!Number.isFinite(acc)) acc = 0;
  if (acc > 1) acc /= 100;
  acc = Math.max(0, Math.min(1, acc));
  const key = PP_GRADE_BONUS[grade] !== undefined ? grade : gradeFromAccuracy(acc);
  const bonus = PP_GRADE_BONUS[key] ?? 0;
  if (bonus <= 0 || acc <= 0) return 0;
  return Math.round(lv * 17 * Math.pow(acc, 1.35) * bonus);
}

const TAU = Math.PI * 2;

function wrapHue(h) {
  return ((h % 360) + 360) % 360;
}

function hsl(h, s, l, a = 1) {
  return `hsla(${Math.round(wrapHue(h))}, ${s}%, ${l}%, ${a})`;
}

function hslToHex(h, s, l) {
  const hue = wrapHue(h) / 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  if (sat === 0) {
    const v = Math.round(lig * 255);
    return `#${[v, v, v].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  }
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const channel = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const r = Math.round(channel(hue + 1 / 3) * 255);
  const g = Math.round(channel(hue) * 255);
  const b = Math.round(channel(hue - 1 / 3) * 255);
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** Resolve a PP total into its tier, palette and next-tier progress. */
export function getPPInfo(pp) {
  const total = Math.max(0, Math.round(Number(pp) || 0));
  let tier = PP_TIERS[0];
  for (const t of PP_TIERS) if (total >= t.min) tier = t;
  const next = PP_TIERS[tier.tier + 1] || null;
  const progress = next
    ? Math.max(0, Math.min(1, (total - tier.min) / (next.min - tier.min)))
    : 1;
  return { total, tier, next, progress };
}

/** Colour metadata for a PP tier index (0..7). */
export function ppPalette(tierIndex) {
  const tier = PP_TIERS[Math.max(0, Math.min(PP_TIERS.length - 1, Math.floor(Number(tierIndex) || 0)))];
  const { hueA, hueB, hueC } = tier;
  return {
    rank: tier.tier + 1, tier: tier.tier, cycle: 0, failed: false,
    hueA, hueB, hueC,
    primary: hsl(hueA, 100, 64),
    secondary: hsl(hueB, 100, 68),
    accent: hsl(hueC, 100, 76),
    glow: hsl(hueA, 100, 58),
    primaryHex: hslToHex(hueA, 100, 64),
    secondaryHex: hslToHex(hueB, 100, 68),
    accentHex: hslToHex(hueC, 100, 76),
    glowHex: hslToHex(hueA, 100, 58),
  };
}


function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function diamondPts(rx, ry = rx) {
  return [[0, -ry], [rx, 0], [0, ry], [-rx, 0]];
}

function ngonPts(n, r, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function starPts(points, outer, inner, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i / (points * 2)) * TAU;
    const r = i % 2 === 0 ? outer : inner;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function paintShape(ctx, pts, fill, opts = {}) {
  const {
    stroke = null, lineWidth = 2, glow = null, blur = 14, alpha = 1,
  } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = blur;
  }
  poly(ctx, pts);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

function radial(ctx, r, stops) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

function drawFrame(ctx, pal, opts = {}) {
  const edge = opts.frameColor || pal.glow;
  // Soft aura behind the housing.
  ctx.save();
  ctx.fillStyle = radial(ctx, 122, [
    [0, hsl(pal.hueA, 100, 62, 0.34)],
    [0.52, hsl(pal.hueA, 100, 55, 0.13)],
    [1, hsl(pal.hueA, 100, 50, 0)],
  ]);
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Outer chamfered diamond housing.
  const outer = [[0, -102], [12, -90], [90, -12], [102, 0], [90, 12], [12, 90], [0, 102], [-12, 90], [-90, 12], [-102, 0], [-90, -12], [-12, -90]];
  ctx.save();
  ctx.shadowColor = edge;
  ctx.shadowBlur = 20;
  poly(ctx, outer);
  ctx.fillStyle = linear(ctx, -80, -90, 80, 90, [
    [0, 'rgba(14, 26, 52, 0.96)'],
    [0.46, 'rgba(5, 11, 25, 0.97)'],
    [1, 'rgba(12, 18, 42, 0.96)'],
  ]);
  ctx.fill();
  ctx.restore();

  // Metallic gradient rim.
  ctx.save();
  ctx.lineJoin = 'round';
  const rimGrad = linear(ctx, -92, -92, 92, 92, [
    [0, hsl(pal.hueC, 100, 86)],
    [0.28, pal.secondary],
    [0.62, pal.primary],
    [1, hsl(pal.hueB, 100, 52)],
  ]);
  poly(ctx, outer);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 5;
  ctx.shadowColor = edge;
  ctx.shadowBlur = 14;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  poly(ctx, [[0, -93], [93, 0], [0, 93], [-93, 0]]);
  ctx.stroke();
  ctx.restore();

  // Glass sheen + corner pins.
  ctx.save();
  poly(ctx, [[0, -98], [10, -88], [0, -70], [-54, -20], [-56, -28], [-10, -82]]);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  for (const [x, y] of [[0, -109], [109, 0], [0, 109], [-109, 0]]) {
    paintShape(ctx, diamondPts(4.5), hsl(pal.hueC, 100, 82), { glow: edge, blur: 8 });
  }
  ctx.restore();
}

function drawOrbits(ctx, pal, tier, cycle) {
  const r = 78;
  ctx.save();
  ctx.lineCap = 'round';
  const ringGrad = linear(ctx, -r, -r, r, r, [
    [0, hsl(pal.hueA, 100, 66, 0.9)],
    [0.5, 'rgba(255,255,255,0.22)'],
    [1, hsl(pal.hueB, 100, 68, 0.82)],
  ]);
  for (let i = 0; i < 4; i++) {
    const a0 = i * (TAU / 4) + 0.22;
    const a1 = a0 + (TAU / 4) * 0.54;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 8;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // Circuit ticks and energy pips orbiting the sigil.
  const ticks = 24 + cycle * 4;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * TAU;
    const len = i % 4 === 0 ? 5.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
    ctx.lineTo(Math.cos(a) * (r + 3 + len), Math.sin(a) * (r + 3 + len));
    ctx.strokeStyle = i % 4 === 0 ? pal.accent : hsl(pal.hueA, 90, 70, 0.55);
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.stroke();
  }
  // Tiny diamond pips mark the emblem's tier around the lower arc.
  const pips = Math.max(1, Math.min(8, tier + 1));
  for (let i = 0; i < pips; i++) {
    const a = Math.PI * 0.5 + (i - (pips - 1) / 2) * 0.17;
    const x = Math.cos(a) * (r + 10);
    const y = Math.sin(a) * (r + 10);
    ctx.save();
    ctx.translate(x, y);
    paintShape(ctx, diamondPts(3.3), i === pips - 1 ? pal.accent : pal.primary, {
      glow: pal.glow, blur: 7,
    });
    ctx.restore();
  }
  ctx.restore();
}

function drawCore(ctx, pal) {
  // Shared incandescent heart of every emblem.
  paintShape(ctx, diamondPts(9, 13), linear(ctx, 0, -13, 0, 13, [
    [0, '#ffffff'],
    [0.55, hsl(pal.hueC, 100, 84)],
    [1, pal.primary],
  ]), { glow: '#ffffff', blur: 14 });
  ctx.save();
  ctx.fillStyle = radial(ctx, 9, [
    [0, 'rgba(255,255,255,0.95)'],
    [0.6, hsl(pal.hueA, 100, 60, 0.5)],
    [1, hsl(pal.hueA, 100, 60, 0)],
  ]);
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function fillGrad(ctx, pal) {
  return linear(ctx, -46, -52, 46, 52, [
    [0, hsl(pal.hueC, 100, 88)],
    [0.24, pal.secondary],
    [0.62, pal.primary],
    [1, hsl(pal.hueB, 100, 44)],
  ]);
}

function strokeLight() {
  return 'rgba(255,255,255,0.86)';
}

function drawTierMotif(ctx, pal, tier, cycle) {
  const g = fillGrad(ctx, pal);
  const glow = pal.glow;
  const white = strokeLight();

  // Every emblem gets subtle outer blade accents scaled by prestige cycle.
  if (cycle > 0) {
    ctx.save();
    ctx.strokeStyle = hsl(pal.hueB, 100, 72, 0.6);
    ctx.lineWidth = 1.6;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    for (let i = 0; i < Math.min(4, cycle); i++) {
      const r = 54 + i * 6;
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.55, 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI - 0.55, Math.PI + 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  switch (tier) {
    case 0: {
      // Ascendant lance: sharp triangular keel with an inverted facet.
      paintShape(ctx, [[-38, 32], [0, -56], [38, 32], [0, 14]], g, { stroke: white, lineWidth: 2, glow, blur: 16 });
      paintShape(ctx, [[-20, 25], [0, -36], [20, 25], [0, 11]], 'rgba(4, 10, 24, 0.42)', { stroke: 'rgba(255,255,255,0.45)', lineWidth: 1.2 });
      paintShape(ctx, diamondPts(12, 20), linear(ctx, 0, -22, 0, 22, [[0, '#fff'], [1, pal.secondary]]), { glow: '#fff', blur: 12 });
      break;
    }
    case 1: {
      // Twin wing diamonds: balanced blades with a bright split keel.
      paintShape(ctx, [[-54, -10], [-22, -34], [-12, 0], [-34, 26]], g, { stroke: white, lineWidth: 1.8, glow, blur: 14 });
      paintShape(ctx, [[54, -10], [22, -34], [12, 0], [34, 26]], g, { stroke: white, lineWidth: 1.8, glow, blur: 14 });
      paintShape(ctx, [[0, -52], [30, 0], [0, 52], [-30, 0]], g, { stroke: white, lineWidth: 2.2, glow, blur: 16 });
      paintShape(ctx, [[0, -31], [14, 0], [0, 31], [-14, 0]], 'rgba(3, 8, 20, 0.44)', { stroke: 'rgba(255,255,255,0.55)', lineWidth: 1.2 });
      break;
    }
    case 2: {
      // Hex reactor: hexagonal shield with prism ribs.
      paintShape(ctx, ngonPts(6, 48), g, { stroke: white, lineWidth: 2.2, glow, blur: 16 });
      paintShape(ctx, ngonPts(6, 31, 0), 'rgba(3, 9, 22, 0.5)', { stroke: 'rgba(255,255,255,0.5)', lineWidth: 1.3 });
      ctx.save();
      ctx.strokeStyle = white;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.shadowColor = glow;
      ctx.shadowBlur = 8;
      for (let i = 0; i < 3; i++) {
        const a = i * (TAU / 3) - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
        ctx.stroke();
      }
      ctx.restore();
      paintShape(ctx, diamondPts(8, 12), pal.accent, { glow: '#fff', blur: 10 });
      break;
    }
    case 3: {
      // Swept chevron wings: four layered blades around a crystal spine.
      for (const s of [-1, 1]) {
        paintShape(ctx, [[s * 8, -34], [s * 58, -14], [s * 42, 4], [s * 8, -10]], g, { stroke: white, lineWidth: 1.6, glow, blur: 13 });
        paintShape(ctx, [[s * 8, 12], [s * 52, 18], [s * 34, 38], [s * 8, 26]], g, { stroke: white, lineWidth: 1.5, glow, blur: 12 });
      }
      paintShape(ctx, [[0, -56], [18, 0], [0, 56], [-18, 0]], g, { stroke: white, lineWidth: 2.2, glow, blur: 16 });
      paintShape(ctx, [[0, -30], [7, 0], [0, 30], [-7, 0]], 'rgba(255,255,255,0.5)');
      break;
    }
    case 4: {
      // Eight-point star reactor.
      paintShape(ctx, starPts(4, 58, 20, -Math.PI / 2), g, { stroke: white, lineWidth: 2.1, glow, blur: 18 });
      paintShape(ctx, starPts(4, 34, 12, -Math.PI / 4), 'rgba(6, 12, 28, 0.5)', { stroke: 'rgba(255,255,255,0.55)', lineWidth: 1.2 });
      ctx.save();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.stroke();
      ctx.restore();
      for (const [x, y] of [[0, -46], [46, 0], [0, 46], [-46, 0]]) {
        ctx.save();
        ctx.translate(x, y);
        paintShape(ctx, diamondPts(4.2), '#fff', { glow: pal.glow, blur: 7 });
        ctx.restore();
      }
      break;
    }
    case 5: {
      // Crowned shard: three crown spikes over a faceted gem base.
      paintShape(ctx, [[-44, 30], [-52, -26], [-28, 4], [0, -58], [28, 4], [52, -26], [44, 30]], g, { stroke: white, lineWidth: 2, glow, blur: 16 });
      paintShape(ctx, [[-34, 36], [0, 20], [34, 36], [24, 48], [0, 40], [-24, 48]], 'rgba(5, 10, 24, 0.55)', { stroke: 'rgba(255,255,255,0.5)', lineWidth: 1.2 });
      paintShape(ctx, diamondPts(11, 17), linear(ctx, 0, -17, 0, 17, [[0, '#fff'], [1, pal.accent]]), { glow: '#fff', blur: 11 });
      break;
    }
    case 6: {
      // Orbital halo: dual tilted rings around a central prism.
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = glow;
      ctx.shadowBlur = 10;
      for (const [rot, col, lw] of [[-0.62, pal.primary, 5], [0.62, pal.secondary, 4.2]]) {
        ctx.save();
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, 58, 22, 0, 0, TAU);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      paintShape(ctx, [[0, -46], [22, 0], [0, 46], [-22, 0]], g, { stroke: white, lineWidth: 2.2, glow, blur: 16 });
      paintShape(ctx, [[0, -25], [9, 0], [0, 25], [-9, 0]], 'rgba(255,255,255,0.5)');
      for (const [x, y] of [[49, -30], [-49, 30], [32, 38], [-32, -38]]) {
        ctx.save();
        ctx.translate(x, y);
        paintShape(ctx, diamondPts(4), pal.accent, { glow: pal.glow, blur: 7 });
        ctx.restore();
      }
      break;
    }
    default: {
      // Nova crest: blazing four-point star flanked by crescent wings.
      ctx.save();
      ctx.strokeStyle = pal.secondary;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.shadowColor = glow;
      ctx.shadowBlur = 12;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * 20, 0, 52, s > 0 ? -0.72 : Math.PI - 0.72, s > 0 ? 0.72 : Math.PI + 0.72);
        ctx.stroke();
      }
      ctx.restore();
      paintShape(ctx, starPts(4, 60, 18, -Math.PI / 2), g, { stroke: white, lineWidth: 2.3, glow, blur: 20 });
      paintShape(ctx, diamondPts(13, 21), linear(ctx, 0, -21, 0, 21, [[0, '#fff'], [0.5, pal.accent], [1, pal.primary]]), { glow: '#fff', blur: 14 });
      break;
    }
  }
  drawCore(ctx, pal);
}

/**
 * Draw a PP diamond sigil into a 2D canvas context.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} tier  PP tier index 0..7
 * @param {number} size  logical pixel size (square)
 */
export function drawPPEmblem(ctx, tier, size = 256, opts = {}) {
  const pal = ppPalette(tier);
  const k = size / 256;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas?.width || size, ctx.canvas?.height || size);
  ctx.restore();

  ctx.save();
  ctx.scale(k, k);
  ctx.translate(128, 128);

  drawFrame(ctx, pal, opts);
  ctx.save();
  ctx.translate(0, 2);
  ctx.scale(0.82, 0.82);
  drawOrbits(ctx, pal, pal.tier, pal.cycle);
  drawTierMotif(ctx, pal, pal.tier, pal.cycle);
  ctx.restore();

  ctx.restore();
}

/** Draw into a canvas element and return it. */
export function paintPPEmblem(canvas, tier, opts = {}) {
  if (!canvas) return null;
  const size = opts.size || 256;
  if (canvas.width !== size + 128) canvas.width = size + 128;
  if (canvas.height !== size + 128) canvas.height = size + 128;
  const ctx = canvas.getContext('2d');
  drawPPEmblem(ctx, tier, size + 128, opts);
  return canvas;
}
