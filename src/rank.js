/**
 * Procedural rank badges.
 *
 * Every rank is a tech letter — D, C, B, A, S, SS, SSS and the all-perfect X
 * (F when failed) — set inside a chamfered diamond housing.  The badge is
 * drawn entirely on canvas with layered gradients, neon rim light,
 * holographic slits and a faceted circuit plate so the same generator feeds
 * the in-play HUD emblem and the results card.  X adds a gold chromatic
 * ghost treatment that pairs with the CSS vibrato animation.
 */

export const GRADE_TO_RANK = { F: 0, D: 1, C: 2, B: 3, A: 4, S: 5, SS: 6, SSS: 7, X: 8 };
export const RANK_LETTERS = ['F', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'X'];

export function rankLetter(rank) {
  const n = Math.max(0, Math.min(RANK_LETTERS.length - 1, Math.floor(Number(rank) || 0)));
  return RANK_LETTERS[n];
}

const TAU = Math.PI * 2;
const LETTER_FONT = '"Spin Cycle", "Chakra Petch", "Arial Black", sans-serif';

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

/** Colour + tier metadata for a rank index (0 = failed, 1+ = letter badges). */
export function rankPalette(rank) {
  const n = Math.max(0, Math.floor(Number(rank) || 0));
  if (n <= 0) {
    return {
      rank: 0, tier: -1, cycle: 0, failed: true, chromatic: false,
      hueA: 352, hueB: 318, hueC: 12,
      primary: '#ff5b77', secondary: '#ff9fb1', accent: '#ffd8e0', glow: '#ff2146',
      primaryHex: '#ff5b77', secondaryHex: '#ff9fb1', accentHex: '#ffd8e0', glowHex: '#ff2146',
      chromaticAHex: '#ff5bd6', chromaticBHex: '#5be8ff',
    };
  }
  const tier = (n - 1) % 8;
  const cycle = Math.floor((n - 1) / 8);
  let hueA;
  let hueB;
  let hueC;
  if (n === 8) {
    // X (all perfect): molten gold with hot magenta / cyan chromatic edges.
    hueA = 46; hueB = 24; hueC = 196;
  } else if (n === 7) {
    // Top result grade (SSS) burns gold with a prismatic edge.
    hueA = 44; hueB = 16; hueC = 188;
  } else if (n === 6) {
    hueA = 302; hueB = 334; hueC = 48;
  } else {
    hueA = wrapHue(186 + (n - 1) * 24);
    hueB = wrapHue(hueA + 58);
    hueC = wrapHue(hueA + 132);
  }
  return {
    rank: n, tier, cycle, failed: false, chromatic: n === 8,
    hueA, hueB, hueC,
    primary: hsl(hueA, 100, 64),
    secondary: hsl(hueB, 100, 68),
    accent: hsl(hueC, 100, 76),
    glow: hsl(hueA, 100, 58),
    primaryHex: hslToHex(hueA, 100, 64),
    secondaryHex: hslToHex(hueB, 100, 68),
    accentHex: hslToHex(hueC, 100, 76),
    glowHex: hslToHex(hueA, 100, 58),
    chromaticAHex: '#ff4fd8',
    chromaticBHex: '#4fe8ff',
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

/** Outer chamfered diamond housing with a faceted circuit plate inside. */
function drawFrame(ctx, pal, opts = {}) {
  const edge = opts.frameColor || pal.glow;
  const sheen = opts.compact ? 0.05 : 0.08;

  // Soft aura behind the badge.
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
  ctx.shadowBlur = opts.compact ? 12 : 20;
  poly(ctx, outer);
  ctx.fillStyle = linear(ctx, -80, -90, 80, 90, [
    [0, 'rgba(14, 26, 52, 0.97)'],
    [0.46, 'rgba(4, 9, 22, 0.98)'],
    [1, 'rgba(12, 18, 42, 0.97)'],
  ]);
  ctx.fill();
  ctx.restore();

  // Inner faceted base plate where the rank letter sits.
  const panel = [[0, -82], [10, -72], [72, -10], [82, 0], [72, 10], [10, 72], [0, 82], [-10, 72], [-72, 10], [-82, 0], [-72, -10], [-10, -72]];
  ctx.save();
  poly(ctx, panel);
  ctx.fillStyle = linear(ctx, 0, -82, 0, 82, [
    [0, hsl(pal.hueA, 70, 22, 0.68)],
    [0.42, 'rgba(4, 9, 22, 0.88)'],
    [1, hsl(pal.hueB, 75, 18, 0.72)],
  ]);
  ctx.fill();
  ctx.clip();

  // Circuit etching + energy bloom inside the plate.
  ctx.fillStyle = radial(ctx, 68, [
    [0, hsl(pal.hueA, 100, 58, 0.2)],
    [0.68, hsl(pal.hueA, 100, 50, 0.05)],
    [1, 'rgba(0, 0, 0, 0)'],
  ]);
  ctx.fillRect(-90, -90, 180, 180);

  ctx.strokeStyle = hsl(pal.hueA, 80, 68, 0.11);
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    const y = i * 13;
    ctx.beginPath();
    ctx.moveTo(-90, y);
    ctx.lineTo(90, y);
    ctx.stroke();
  }
  ctx.strokeStyle = hsl(pal.hueB, 90, 70, 0.08);
  for (let i = -3; i <= 3; i++) {
    const x = i * 24;
    ctx.beginPath();
    ctx.moveTo(x, -90);
    ctx.lineTo(x, 90);
    ctx.stroke();
  }
  ctx.restore();

  // Inner plate edge highlight.
  ctx.save();
  poly(ctx, panel);
  ctx.strokeStyle = hsl(pal.hueA, 100, 78, opts.failed ? 0.18 : 0.32);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // X rank gets an RGB-split chromatic rim behind the gold housing.
  if (pal.chromatic) {
    for (const [dx, color, alpha] of [[-3.4, '#ff4fd8', 0.72], [3.4, '#4fe8ff', 0.72]]) {
      ctx.save();
      ctx.translate(dx, 0);
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = opts.compact ? 7 : 14;
      poly(ctx, outer);
      ctx.stroke();
      ctx.restore();
    }
  }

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
  ctx.shadowBlur = opts.compact ? 8 : 14;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  poly(ctx, diamondPts(93));
  ctx.stroke();
  ctx.restore();

  // Glass sheen + cardinal corner pins.
  ctx.save();
  poly(ctx, [[0, -98], [10, -88], [0, -70], [-54, -20], [-56, -28], [-10, -82]]);
  ctx.fillStyle = `rgba(255,255,255,${sheen})`;
  ctx.fill();
  for (const [x, y] of [[0, -109], [109, 0], [0, 109], [-109, 0]]) {
    paintShape(ctx, diamondPts(4.2), hsl(pal.hueC, 100, 82), {
      glow: edge, blur: opts.compact ? 4 : 8,
    });
  }
  // Tiny angular side chevrons on the chamfered bevel.
  ctx.strokeStyle = hsl(pal.hueC, 100, 80, 0.75);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 78, -21);
    ctx.lineTo(s * 90, -9);
    ctx.lineTo(s * 78, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 78, 21);
    ctx.lineTo(s * 90, 9);
    ctx.lineTo(s * 78, -3);
    ctx.stroke();
  }
  ctx.restore();
}

/** Orbital arcs and circuit ticks that frame the diamond housing. */
function drawOrbits(ctx, pal, tier, cycle, compact) {
  const r = 96;
  ctx.save();
  ctx.lineCap = 'round';
  if (pal.failed) {
    // Shattered orbital arcs for a failed run.
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = compact ? 5 : 11;
    for (let i = 0; i < 5; i++) {
      const a0 = i * (TAU / 5) + 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a0 + 0.6);
      ctx.strokeStyle = i % 2 ? pal.secondary : pal.primary;
      ctx.lineWidth = compact ? 2 : 2.6;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const ringGrad = linear(ctx, -r, -r, r, r, [
    [0, hsl(pal.hueA, 100, 68, 0.9)],
    [0.5, 'rgba(255,255,255,0.2)'],
    [1, hsl(pal.hueB, 100, 68, 0.82)],
  ]);
  for (let i = 0; i < 4; i++) {
    const a0 = i * (TAU / 4) + 0.2;
    const a1 = a0 + (TAU / 4) * 0.56;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = compact ? 1.8 : 2.3;
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = compact ? 4 : 8;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Circuit ticks orbiting the housing. Extra cycles add finer ticks.
  const ticks = compact ? 16 : 24 + cycle * 4;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * TAU;
    const major = i % 4 === 0;
    const len = major ? 6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
    ctx.lineTo(Math.cos(a) * (r + 3 + len), Math.sin(a) * (r + 3 + len));
    ctx.strokeStyle = major ? pal.accent : hsl(pal.hueA, 90, 70, 0.5);
    ctx.lineWidth = major ? (compact ? 1.3 : 1.9) : 1;
    if (major && !compact) {
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 5;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Tiny tier pips along the lower arc (one per progression step).
  const pips = Math.max(1, Math.min(8, tier + 1));
  if (!compact) {
    for (let i = 0; i < pips; i++) {
      const a = Math.PI * 0.5 + (i - (pips - 1) / 2) * 0.16;
      const x = Math.cos(a) * (r + 11);
      const y = Math.sin(a) * (r + 11);
      ctx.save();
      ctx.translate(x, y);
      paintShape(ctx, diamondPts(3), i === pips - 1 ? pal.accent : pal.primary, {
        glow: pal.glow, blur: 6,
      });
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Draw the oversized tech rank letter at the heart of the badge. */
function drawRankLetter(ctx, pal, compact) {
  const text = rankLetter(pal.rank);
  const glyphCount = text.length;

  // Measure at a fixed logical font size, then squash into the diamond plate.
  ctx.save();
  ctx.font = `100px ${LETTER_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(text);
  const boxL = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : metrics.width / 2;
  const boxR = Number.isFinite(metrics.actualBoundingBoxRight) ? metrics.actualBoundingBoxRight : metrics.width / 2;
  // With textAlign center both boxes measure outward from the anchor.
  const inkW = Math.max(1, boxL + boxR);
  const asc = metrics.actualBoundingBoxAscent || 64;
  const desc = metrics.actualBoundingBoxDescent || 0;
  const inkH = Math.max(1, asc + desc);
  const baseY = (asc - desc) / 2;

  // Target boxes stay inside the diamond's |x| + |y| <= 97 silhouette.
  const targets = glyphCount === 1
    ? { w: 88, h: 94 }
    : glyphCount === 2
      ? { w: 118, h: 78 }
      : { w: 130, h: 66 };
  const sx = targets.w / inkW;
  const sy = targets.h / inkH;
  const shiftX = (boxL - boxR) / 2;

  ctx.translate(shiftX, compact ? 0 : -1);
  ctx.scale(sx, sy);

  // Chromatic ghosting keeps the letter feeling holographic.  X pushes the
  // split wider and uses hot magenta / cyan so the gold core vibrates.
  ctx.save();
  if (pal.chromatic) {
    ctx.globalAlpha = 0.66;
    ctx.fillStyle = '#ff4fd8';
    ctx.fillText(text, -(compact ? 2.6 : 5.6) / sx, baseY + 0.7);
    ctx.fillStyle = '#4fe8ff';
    ctx.fillText(text, (compact ? 2.6 : 5.6) / sx, baseY - 0.5);
  } else {
    ctx.globalAlpha = pal.failed ? 0.35 : 0.52;
    ctx.fillStyle = hsl(pal.hueB, 100, 62, 0.85);
    ctx.fillText(text, (compact ? 1.4 : 3.2) / sx, baseY);
    ctx.fillStyle = hsl(pal.hueC, 100, 72, 0.75);
    ctx.fillText(text, -(compact ? 1.4 : 3.2) / sx, baseY);
  }
  ctx.restore();

  // Extruded block depth.
  const depth = compact ? 2.2 : 5;
  ctx.save();
  ctx.fillStyle = pal.failed ? 'rgba(58, 6, 18, 0.96)' : hsl(pal.hueB, 92, 20, 0.96);
  for (let i = Math.ceil(depth); i >= 1; i--) {
    ctx.fillText(text, 0, baseY + i * (compact ? 1 : 0.9));
  }
  ctx.restore();

  // Neon dark outline / glow.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.failed ? 'rgba(72, 8, 22, 0.95)' : hsl(pal.hueA, 95, 30, 0.96);
  ctx.lineWidth = (compact ? 5.5 : 9.5) / Math.max(0.7, sx * 0.55 + sy * 0.45);
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = compact ? 9 : 22;
  ctx.strokeText(text, 0, baseY);
  ctx.restore();

  // Main metallic fill. Holo slits are only added at large sizes.
  ctx.save();
  const top = baseY - asc;
  const bottom = baseY + desc;
  const fills = pal.chromatic
    ? [
      [0, '#ffffff'],
      [0.14, '#fff8c8'],
      [0.3, '#ffe884'],
      [0.46, '#ffd85c'],
      [0.52, '#ffc83d'],
      [0.545, 'rgba(255, 196, 60, 0.14)'],
      [0.57, '#ffd35a'],
      [0.72, '#ffbd3d'],
      [0.82, '#eda021'],
      [0.855, 'rgba(226, 142, 22, 0.18)'],
      [0.88, '#d68818'],
      [1, '#8f4a00'],
    ]
    : compact
      ? [
        [0, '#ffffff'],
        [0.22, hsl(pal.hueC, 100, 88)],
        [0.5, pal.secondary],
        [0.78, pal.primary],
        [1, hsl(pal.hueB, 100, 46)],
      ]
      : [
        [0, '#ffffff'],
        [0.14, hsl(pal.hueC, 100, 90)],
        [0.34, pal.secondary],
        [0.5, pal.primary],
        [0.535, hsl(pal.hueA, 100, 52)],
        [0.552, hsl(pal.hueA, 100, 46, 0.16)],
        [0.572, hsl(pal.hueA, 100, 58)],
        [0.76, hsl(pal.hueB, 100, 60)],
        [0.84, hsl(pal.hueB, 100, 52)],
        [0.855, hsl(pal.hueB, 100, 48, 0.18)],
        [0.878, hsl(pal.hueB, 100, 44)],
        [1, hsl(pal.hueB, 100, 32)],
      ];
  ctx.fillStyle = linear(ctx, 0, top, 0, bottom, fills);
  ctx.fillText(text, 0, baseY);
  ctx.restore();

  // Crisp inner bevel highlight.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.failed ? 'rgba(255, 220, 226, 0.72)' : 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = (compact ? 0.8 : 1.5) / Math.max(0.7, sx * 0.55 + sy * 0.45);
  ctx.strokeText(text, 0, baseY);
  ctx.restore();

  // Slanted gloss cut across the top of the glyphs.
  ctx.save();
  const gloss = linear(ctx, -inkW * 0.55, top, inkW * 0.35, top + inkH * 0.62, [
    [0, 'rgba(255,255,255,0.3)'],
    [0.42, 'rgba(255,255,255,0.06)'],
    [0.62, 'rgba(255,255,255,0)'],
  ]);
  ctx.fillStyle = gloss;
  ctx.globalAlpha = 0.32;
  ctx.fillText(text, 0, baseY);
  ctx.restore();

  // Tier accent sparks tucked at the sides of the letter.
  if (!compact && pal.tier >= 5 && !pal.failed) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * (targets.w / 2 + 12), -2);
      ctx.rotate(Math.PI / 4);
      paintShape(ctx, diamondPts(4.2), pal.accent, { glow: pal.glow, blur: 7 });
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}

/** Failed rank: cracked F badge with shattered fragments. */
function drawFailedEmblem(ctx, pal, compact) {
  drawRankLetter(ctx, pal, compact);

  // Jagged crack slicing through the plate and letter.
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'round';
  const crack = [[14, -86], [4, -52], [20, -28], [2, -4], [16, 20], [0, 46], [-8, 62], [-4, 86]];
  ctx.strokeStyle = 'rgba(18, 3, 9, 0.92)';
  ctx.lineWidth = compact ? 3.4 : 5.6;
  poly(ctx, crack);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 232, 238, 0.82)';
  ctx.lineWidth = compact ? 1 : 1.6;
  ctx.save();
  ctx.translate(3, -1);
  poly(ctx, crack);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  if (compact) return;

  // Fallen shards around the housing.
  for (const [x, y, r, rot] of [[-62, 42, 6.5, 0.5], [58, -48, 5.5, -0.4], [-46, -56, 4.2, 0.2], [66, 34, 4, 0.9], [30, 74, 4.2, 0.3]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    paintShape(ctx, diamondPts(r, r * 1.4), 'rgba(255, 120, 145, 0.8)', {
      glow: pal.glow, blur: 8,
    });
    ctx.restore();
  }
  // Hollow red core pulse behind the crack.
  ctx.save();
  ctx.fillStyle = radial(ctx, 16, [
    [0, 'rgba(255, 230, 235, 0.8)'],
    [0.45, 'rgba(255, 70, 100, 0.42)'],
    [1, 'rgba(255, 30, 70, 0)'],
  ]);
  ctx.beginPath();
  ctx.arc(2, 4, 16, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a rank badge into a 2D canvas context.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number|string} rank  numeric level, or a grade key such as 'S'
 * @param {number} size  logical pixel size (square)
 * @param {{frame?: boolean, failed?: boolean}} opts
 */
export function drawRankEmblem(ctx, rank, size = 256, opts = {}) {
  let n = typeof rank === 'string' ? (GRADE_TO_RANK[rank] ?? 1) : Number(rank);
  if (!Number.isFinite(n)) n = 1;
  if (opts.failed) n = 0;
  const pal = rankPalette(n);
  const k = size / 256;
  const compact = !!opts.compact || size <= 200;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas?.width || size, ctx.canvas?.height || size);
  ctx.restore();

  ctx.save();
  ctx.scale(k, k);
  ctx.translate(128, 128);

  const framed = opts.frame !== false;
  if (framed) {
    drawOrbits(ctx, pal, pal.tier, pal.cycle, compact);
    drawFrame(ctx, pal, { ...opts, compact });
  }

  ctx.save();
  const scale = framed ? 0.92 : 1;
  ctx.scale(scale, scale);
  if (pal.failed) drawFailedEmblem(ctx, pal, compact);
  else drawRankLetter(ctx, pal, compact);
  ctx.restore();

  ctx.restore();
}

/** Draw into a canvas element and return it (handy for results cards). */
export function paintRankEmblem(canvas, rank, opts = {}) {
  if (!canvas) return null;
  const size = opts.size || 256;
  if (canvas.width !== size + 128) canvas.width = size + 128;
  if (canvas.height !== size + 128) canvas.height = size + 128;
  const ctx = canvas.getContext('2d');
  drawRankEmblem(ctx, rank, size + 128, opts);
  return canvas;
}
