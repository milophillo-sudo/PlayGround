import * as THREE from 'three';
import { rgba, LANE_COLORS } from './textures.js';
import { LANE_X, LANE_COUNT, HIT_Y, HIT_Z, LANE_HALF } from './layout.js';

const MAX_PARTICLES = 360;
const MAX_RINGS = 24;
const MAX_PILLARS = 8;
const MAX_STARS = 18;
const MAX_STREAKS = 48;
const RING_RATIO = 54 / 64;
const TAU = Math.PI * 2;
const _v = new THREE.Vector3();

/**
 * Screen-space 2D hit effects.
 *
 * Everything is drawn onto a lightweight 2D canvas overlay positioned at the
 * projected screen coordinates of the hit instead of adding transparent 3D
 * meshes/point clouds to the WebGL scene.  Sprites (glows, rings, pillars) are
 * pre-rendered once per colour and blitted with additive compositing.
 */
export class Effects {
  constructor(scene, camera) {
    this.camera = camera;
    this.canvas = document.getElementById('fx-hits');
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.id = 'fx-hits';
      this.canvas.className = 'fx-hits';
      this.canvas.setAttribute('aria-hidden', 'true');
      (document.getElementById('app') || document.body).appendChild(this.canvas);
    }
    this.ctx = this.canvas.getContext('2d', { alpha: true, desynchronized: true });
    this._shown = this.canvas.style.display !== 'none';
    this._sprites = new Map();
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      drag: 1.8, gravity: 0, size: 10, color: '#ffffff',
      kind: 'dot', rot: 0, spin: 0,
    }));
    this.pCursor = 0;
    this.rings = [];
    this.pillars = [];
    this.stars = [];
    this.streaks = [];
    this.laneFlashes = [0, 0, 0, 0, 0];
    this.lineFlashValue = 0;
    this.links = [];
    this.swipeArrows = [];
    this._drawn = false;
    this.w = 1;
    this.h = 1;
    this.resize();
    this._clear();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // Cap DPR on the 2D overlay; hit effects are soft glows so 1.5x is plenty
    // and keeps fill cost low on high-density mobile screens.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._drawn = false;
  }

  /* ── projection helpers ────────────────────────────────────────── */
  _project(x, y, z) {
    _v.set(x, y, z).project(this.camera);
    return {
      x: (_v.x * 0.5 + 0.5) * this.w,
      y: (-_v.y * 0.5 + 0.5) * this.h,
    };
  }

  /** Horizontal pixels per world unit near a world-space point. */
  _pxPerWorld(x, y, z) {
    const a = this._project(x - 0.5, y, z);
    const b = this._project(x + 0.5, y, z);
    return Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
  }

  /* ── pre-rendered 2D sprites ───────────────────────────────────── */
  _sprite(kind, color) {
    const key = `${kind}|${color}`;
    let s = this._sprites.get(key);
    if (s) return s;
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (kind === 'glow') {
      c.width = 64;
      c.height = 64;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,0.98)');
      grad.addColorStop(0.22, rgba(color, 0.92));
      grad.addColorStop(0.58, rgba(color, 0.28));
      grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    } else if (kind === 'ring') {
      c.width = 128;
      c.height = 128;
      g.shadowColor = rgba(color, 1);
      g.shadowBlur = 12;
      g.strokeStyle = rgba(color, 0.95);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(64, 64, 54, 0, TAU);
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(64, 64, 54, 0, TAU);
      g.stroke();
    } else if (kind === 'star') {
      // Four-point nova flare with a coloured aura.
      c.width = 128;
      c.height = 128;
      const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.22, rgba(color, 0.62));
      glow.addColorStop(0.55, rgba(color, 0.18));
      glow.addColorStop(1, rgba(color, 0));
      g.fillStyle = glow;
      g.fillRect(0, 0, 128, 128);
      g.shadowColor = rgba(color, 1);
      g.shadowBlur = 14;
      g.fillStyle = rgba(color, 0.85);
      this._starPath(g, 64, 64, 60, 9, Math.PI / 4);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.98)';
      this._starPath(g, 64, 64, 54, 7, 0);
      g.fill();
    } else if (kind === 'diamond') {
      // Angular crystal shard.
      c.width = 64;
      c.height = 64;
      g.shadowColor = rgba(color, 1);
      g.shadowBlur = 10;
      g.fillStyle = rgba(color, 0.9);
      g.beginPath();
      g.moveTo(32, 5); g.lineTo(57, 32); g.lineTo(32, 59); g.lineTo(7, 32);
      g.closePath();
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.72)';
      g.beginPath();
      g.moveTo(32, 17); g.lineTo(45, 32); g.lineTo(32, 47); g.lineTo(19, 32);
      g.closePath();
      g.fill();
    } else if (kind === 'streak') {
      // Tapered light slash, drawn horizontally then rotated in screen space.
      c.width = 128;
      c.height = 32;
      const sg = g.createLinearGradient(0, 0, 128, 0);
      sg.addColorStop(0, rgba(color, 0));
      sg.addColorStop(0.26, rgba(color, 0.45));
      sg.addColorStop(0.5, 'rgba(255,255,255,0.98)');
      sg.addColorStop(0.74, rgba(color, 0.45));
      sg.addColorStop(1, rgba(color, 0));
      g.shadowColor = rgba(color, 1);
      g.shadowBlur = 10;
      g.fillStyle = sg;
      g.beginPath();
      g.moveTo(0, 16); g.lineTo(30, 9); g.lineTo(98, 9); g.lineTo(128, 16);
      g.lineTo(98, 23); g.lineTo(30, 23);
      g.closePath();
      g.fill();
    } else {
      // Vertical light pillar.
      c.width = 64;
      c.height = 128;
      const hg = g.createLinearGradient(0, 0, 64, 0);
      hg.addColorStop(0, rgba(color, 0));
      hg.addColorStop(0.34, rgba(color, 0.35));
      hg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      hg.addColorStop(0.66, rgba(color, 0.35));
      hg.addColorStop(1, rgba(color, 0));
      g.fillStyle = hg;
      g.fillRect(0, 0, 64, 128);
      g.globalCompositeOperation = 'destination-in';
      const vg = g.createLinearGradient(0, 0, 0, 128);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.12, 'rgba(0,0,0,0.8)');
      vg.addColorStop(0.45, 'rgba(0,0,0,1)');
      vg.addColorStop(0.85, 'rgba(0,0,0,0.8)');
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = vg;
      g.fillRect(0, 0, 64, 128);
    }
    this._sprites.set(key, c);
    return c;
  }

  _starPath(g, cx, cy, outer, inner, rotation) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rotation + (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outer : inner;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  /* ── particles ─────────────────────────────────────────────────── */
  _spawnParticle(x, y, vx, vy, color, size, life, opts = {}) {
    let idx = this.pCursor;
    let placed = false;
    for (let n = 0; n < MAX_PARTICLES; n++) {
      idx = (this.pCursor + n) % MAX_PARTICLES;
      if (!this.particles[idx].active) { placed = true; break; }
    }
    if (!placed) idx = this.pCursor;
    this.pCursor = (idx + 1) % MAX_PARTICLES;
    const p = this.particles[idx];
    p.active = true;
    p.x = x; p.y = y;
    p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life;
    p.drag = opts.drag ?? 1.8;
    p.gravity = opts.gravity ?? 0;
    p.size = size;
    p.color = color;
    p.kind = opts.kind || 'dot';
    p.rot = opts.rot ?? Math.random() * TAU;
    p.spin = opts.spin ?? 0;
  }

  burst(x, y, z, color, count = 22, opts = {}) {
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    const speed = opts.speed ?? 5.5;
    const spread = opts.spread ?? 1;
    const n = Math.min(count, 44);
    const drag = opts.drag ?? 1.9;
    const gravity = (opts.gravity ?? 4.2) * s * 0.45;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.85) * s * 0.52;
      const warm = Math.random() < 0.32;
      this._spawnParticle(
        at.x + (Math.random() - 0.5) * 0.4 * spread * s,
        at.y + (Math.random() - 0.5) * 0.25 * s,
        Math.cos(a) * v,
        Math.sin(a) * v - s * (0.7 + Math.random() * 0.9),
        warm ? '#ffffff' : color,
        (0.1 + Math.random() * 0.2) * s,
        0.38 + Math.random() * 0.42,
        { drag, gravity },
      );
    }
  }

  beamBurst(y, z, color, count = 70) {
    const left = this._project(-LANE_HALF - 0.1, y, z);
    const right = this._project(LANE_HALF + 0.1, y, z);
    const s = this._pxPerWorld(0, y, z);
    const n = Math.min(count, 64);
    const gravity = 1.2 * s * 0.45;
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      const bx = left.x + (right.x - left.x) * u;
      const by = left.y + (right.y - left.y) * u + (Math.random() - 0.5) * s * 0.35;
      const v = (2 + Math.random() * 7) * s * 0.5;
      this._spawnParticle(
        bx, by,
        (Math.random() - 0.5) * s * 1.4,
        -v,
        Math.random() < 0.5 ? '#ffffff' : color,
        (0.1 + Math.random() * 0.2) * s,
        0.55 + Math.random() * 0.75,
        { drag: 1.3, gravity },
      );
    }
  }

  star(x, y, z, color, size = 1, life = 0.42, opts = {}) {
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    if (this.stars.length >= MAX_STARS) this.stars.shift();
    this.stars.push({
      x: at.x, y: at.y, size: size * s, color,
      life, maxLife: life,
      rotation: opts.rotation ?? 0,
      spin: opts.spin ?? 1.8,
      opacity: opts.opacity ?? 0.95,
    });
  }

  streak(x, y, z, angle, length, width, color, life = 0.34, opts = {}) {
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    const speed = (opts.speed ?? 0) * s;
    if (this.streaks.length >= MAX_STREAKS) this.streaks.shift();
    this.streaks.push({
      x: at.x, y: at.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      length: length * s,
      width: width * s,
      color, life, maxLife: life,
      opacity: opts.opacity ?? 0.9,
    });
  }

  /* ── judgement-specific hit effects ────────────────────────────── */
  judgeHit(x, y, z, grade, color = '#bffcff', opts = {}) {
    const wide = !!opts.wide;
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    const spread = wide ? 1.9 : 1;

    if (grade === 'PERFECT') {
      const gold = '#fff3b0';
      const white = '#ffffff';
      // Nova star + counter-rotating second flare.
      this.star(x, y, z, white, wide ? 1.35 : 0.95, 0.44, { spin: 2.6, rotation: 0 });
      this.star(x, y, z, gold, wide ? 0.95 : 0.66, 0.5, { spin: -1.5, rotation: Math.PI / 4, opacity: 0.85 });
      // Triple shockwave: hot core, lane-colour halo, wide flat ripple.
      this.ring(x, y, z, gold, { s0: 0.12, s3: wide ? 2.6 : 1.65, life: 0.36, billboard: true, opacity: 0.95 });
      this.ring(x, y, z, color, { s0: 0.28, s3: wide ? 4.8 : 2.85, life: 0.52, opacity: 0.8 });
      this.ring(x, y, z, white, { s0: 0.2, s3: wide ? 2.9 : 2.05, life: 0.46, billboard: true, opacity: 0.85 });
      // Eight radial light rays.
      for (let i = 0; i < 8; i++) {
        const a = i * (TAU / 8) + 0.22;
        this.streak(x, y, z, a, wide ? 2.4 : 1.4, 0.3, i % 2 ? gold : white, 0.32, { speed: 1.5, opacity: 0.92 });
      }
      // Bright rising sparks.
      const n = wide ? 36 : 24;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const v = (2.8 + Math.random() * 5.4) * s * 0.5;
        const pick = Math.random();
        this._spawnParticle(
          at.x + (Math.random() - 0.5) * 0.35 * spread * s,
          at.y + (Math.random() - 0.5) * 0.25 * s,
          Math.cos(a) * v,
          Math.sin(a) * v - s * (0.9 + Math.random() * 1.1),
          pick < 0.45 ? white : pick < 0.8 ? gold : color,
          (0.09 + Math.random() * 0.2) * s,
          0.4 + Math.random() * 0.45,
          { drag: 1.8, gravity: 2.2 * s * 0.45 },
        );
      }
      this.pillar(x, y + 0.85, z, gold, wide ? 1.6 : 0.52, 2.3, 0.34, 0.5);
      this.flashLine(0.28);
      return;
    }

    if (grade === 'GREAT') {
      const ice = '#cfe1ff';
      // Crisp diamond ring and a narrow cross-dash.
      this.ring(x, y, z, ice, { s0: 0.26, s3: wide ? 3.5 : 1.7, life: 0.42, billboard: true, opacity: 0.85 });
      this.ring(x, y, z, color, { s0: 0.22, s3: wide ? 2.8 : 1.3, life: 0.38, opacity: 0.7 });
      this.streak(x, y, z, 0, wide ? 2.2 : 1.05, 0.2, ice, 0.28, { speed: 1.5, opacity: 0.88 });
      this.streak(x, y, z, Math.PI, wide ? 2.2 : 1.05, 0.2, color, 0.28, { speed: 1.5, opacity: 0.88 });
      this.star(x, y, z, ice, wide ? 0.85 : 0.58, 0.34, { spin: 1.7, rotation: 0.4, opacity: 0.85 });
      // Crystal shards flying outwards.
      const n = wide ? 26 : 16;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const v = (1.8 + Math.random() * 3.8) * s * 0.5;
        const shard = i < (wide ? 8 : 4);
        this._spawnParticle(
          at.x + (Math.random() - 0.5) * 0.28 * spread * s,
          at.y + (Math.random() - 0.5) * 0.2 * s,
          Math.cos(a) * v,
          Math.sin(a) * v - s * (0.35 + Math.random() * 0.7),
          shard ? ice : (Math.random() < 0.5 ? '#ffffff' : color),
          (shard ? 0.14 + Math.random() * 0.08 : 0.08 + Math.random() * 0.15) * s,
          shard ? 0.42 + Math.random() * 0.22 : 0.3 + Math.random() * 0.32,
          {
            drag: 2.1,
            gravity: (shard ? 2.6 : 1.4) * s * 0.45,
            kind: shard ? 'diamond' : 'dot',
            spin: (Math.random() - 0.5) * 9,
          },
        );
      }
      this.flashLine(0.14);
      return;
    }

    if (grade === 'GOOD') {
      const amber = '#ffe9a8';
      // Small warm pulse with a handful of drifting embers.
      this.ring(x, y, z, amber, { s0: 0.2, s3: wide ? 2.2 : 0.95, life: 0.32, billboard: true, opacity: 0.68 });
      const n = wide ? 16 : 7;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const v = (0.6 + Math.random() * 1.5) * s * 0.5;
        this._spawnParticle(
          at.x + (Math.random() - 0.5) * 0.24 * spread * s,
          at.y + (Math.random() - 0.5) * 0.16 * s,
          Math.cos(a) * v,
          -s * (0.45 + Math.random() * 0.7),
          Math.random() < 0.5 ? amber : '#fff7dc',
          (0.06 + Math.random() * 0.1) * s,
          0.32 + Math.random() * 0.28,
          { drag: 2.4, gravity: -1.4 * s * 0.45 },
        );
      }
      return;
    }

    // MISS — red X slash with shattered shards falling away.
    const red = '#ff4d6d';
    const pink = '#ff8fa2';
    this.streak(x, y, z, Math.PI * 0.25, wide ? 3.0 : 1.55, 0.36, red, 0.44, { opacity: 0.95 });
    this.streak(x, y, z, -Math.PI * 0.25, wide ? 3.0 : 1.55, 0.36, pink, 0.44, { opacity: 0.9 });
    this.streak(x - 0.22, y + 0.06, z, Math.PI * 0.25, wide ? 1.4 : 0.72, 0.18, red, 0.36, { opacity: 0.7 });
    this.streak(x + 0.22, y + 0.06, z, -Math.PI * 0.25, wide ? 1.4 : 0.72, 0.18, pink, 0.36, { opacity: 0.7 });
    this.ring(x, y, z, red, { s0: 0.28, s3: wide ? 3.0 : 1.25, life: 0.4, opacity: 0.55 });
    const n = wide ? 30 : 16;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = (1.2 + Math.random() * 3.2) * s * 0.5;
      const shard = i < (wide ? 10 : 6);
      this._spawnParticle(
        at.x + (Math.random() - 0.5) * 0.3 * spread * s,
        at.y + (Math.random() - 0.5) * 0.2 * s,
        Math.cos(a) * v,
        Math.sin(a) * v - s * 0.35,
        shard ? pink : red,
        (shard ? 0.12 + Math.random() * 0.1 : 0.07 + Math.random() * 0.12) * s,
        0.38 + Math.random() * 0.34,
        {
          drag: 1.9,
          gravity: 4.6 * s * 0.55,
          kind: shard ? 'diamond' : 'dot',
          spin: (Math.random() - 0.5) * 11,
        },
      );
    }
  }

  /* ── rings / pillars / flashes ─────────────────────────────────── */
  ring(x, y, z, color, opts = {}) {
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({
      x: at.x, y: at.y, scale: s, color,
      life: opts.life ?? 0.55, maxLife: opts.life ?? 0.55,
      s0: opts.s0 ?? 0.3, s3: opts.s3 ?? 1.7,
      opacity: opts.opacity ?? 0.95,
      flat: !opts.billboard && !opts.vertical,
    });
  }

  pillar(x, y, z, color, w = 1.2, h = 5, life = 0.55, opacity = 0.85) {
    const at = this._project(x, y, z);
    const s = this._pxPerWorld(x, y, z);
    if (this.pillars.length >= MAX_PILLARS) this.pillars.shift();
    this.pillars.push({
      x: at.x, y: at.y, scale: s, color,
      life, maxLife: life, w, h, opacity,
    });
  }

  flashLane(lane, strength = 1) {
    if (lane >= 0 && lane < LANE_COUNT) {
      this.laneFlashes[lane] = Math.max(this.laneFlashes[lane], strength);
    }
  }

  flashLine(strength = 1) {
    this.lineFlashValue = Math.max(this.lineFlashValue, strength);
  }

  /**
   * Golden link connecting the receptors of a simultaneous-hit group.
   * @param {number[]} xs world-space lane x positions, left to right
   */
  goldLink(xs, opts = {}) {
    if (!Array.isArray(xs) || xs.length < 2) return;
    const sorted = [...xs].sort((a, b) => a - b);
    if (this.links.length >= 6) this.links.shift();
    const life = opts.life ?? 0.5;
    this.links.push({
      xs: sorted, life, maxLife: life, elapsed: 0,
      color: opts.color || '#ffd76a',
    });
    for (const x of sorted) {
      this.burst(x, HIT_Y, HIT_Z, '#ffd76a', 9, { speed: 3.2, gravity: 1.6 });
      this.star(x, HIT_Y, HIT_Z, '#ffe89a', 0.48, 0.38, { spin: 3.4, opacity: 0.92 });
    }
    this.star(0, HIT_Y, HIT_Z, '#fff4c2', 1.05, 0.4, { spin: -2.2, rotation: Math.PI / 4, opacity: 0.85 });
  }

  /**
   * Large directional chevrons sweeping across the hit line.  Used for both
   * clean swipes (pink/white) and reversed swipes (amber warning).
   */
  swipeBurst(dir, color = '#ffd6f8', opts = {}) {
    const d = dir < 0 ? -1 : 1;
    if (this.swipeArrows.length >= 6) this.swipeArrows.shift();
    const life = opts.life ?? 0.52;
    this.swipeArrows.push({
      dir: d, color, wrong: !!opts.wrong,
      life, maxLife: life, elapsed: 0,
    });
  }

  /* ── frame update ──────────────────────────────────────────────── */
  update(dt) {
    let active = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      active = true;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'diamond') p.rot += p.spin * dt;
    }

    let w = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life > 0) { this.rings[w++] = r; active = true; }
    }
    this.rings.length = w;

    w = 0;
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      p.life -= dt;
      if (p.life > 0) { this.pillars[w++] = p; active = true; }
    }
    this.pillars.length = w;

    w = 0;
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      st.life -= dt;
      if (st.life > 0) {
        st.rotation += st.spin * dt;
        this.stars[w++] = st;
        active = true;
      }
    }
    this.stars.length = w;

    w = 0;
    for (let i = 0; i < this.streaks.length; i++) {
      const st = this.streaks[i];
      st.life -= dt;
      if (st.life > 0) {
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        this.streaks[w++] = st;
        active = true;
      }
    }
    this.streaks.length = w;

    const decay = Math.exp(-dt * 7.5);
    for (let i = 0; i < LANE_COUNT; i++) {
      if (this.laneFlashes[i] > 0.002) {
        this.laneFlashes[i] *= decay;
        active = true;
      } else {
        this.laneFlashes[i] = 0;
      }
    }
    if (this.lineFlashValue > 0.002) {
      this.lineFlashValue *= Math.exp(-dt * 9);
      active = true;
    } else {
      this.lineFlashValue = 0;
    }

    w = 0;
    for (let i = 0; i < this.links.length; i++) {
      const l = this.links[i];
      l.life -= dt;
      l.elapsed += dt;
      if (l.life > 0) { this.links[w++] = l; active = true; }
    }
    this.links.length = w;

    w = 0;
    for (let i = 0; i < this.swipeArrows.length; i++) {
      const sw = this.swipeArrows[i];
      sw.life -= dt;
      sw.elapsed += dt;
      if (sw.life > 0) { this.swipeArrows[w++] = sw; active = true; }
    }
    this.swipeArrows.length = w;

    if (active) {
      this._render();
      this._drawn = true;
    } else if (this._drawn) {
      this._clear();
      this._drawn = false;
    }
  }

  _clear() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
    // Remove the full-screen 2D canvas from compositing while it is empty.
    if (this._shown) {
      this.canvas.style.display = 'none';
      this._shown = false;
    }
  }

  _render() {
    if (!this._shown) {
      this.canvas.style.display = 'block';
      this._shown = true;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Judgment-line flash, centred on the glowing blue hit line.
    if (this.lineFlashValue > 0.002) {
      const y0 = HIT_Y;
      const z = HIT_Z;
      const a = this._project(-LANE_HALF - 0.55, y0, z);
      const b = this._project(LANE_HALF + 0.55, y0, z);
      const cx = (a.x + b.x) * 0.5;
      const cy = (a.y + b.y) * 0.5;
      const width = Math.hypot(b.x - a.x, b.y - a.y) * 1.08;
      const height = this._pxPerWorld(0, y0, z) * 1.05;
      ctx.globalAlpha = this.lineFlashValue * 0.62;
      const spr = this._sprite('glow', '#bffcff');
      ctx.drawImage(spr, cx - width * 0.5, cy - height * 0.5, width, height);
    }

    // Per-lane receptor flashes, anchored to the projected hit line.
    for (let i = 0; i < LANE_COUNT; i++) {
      const v = this.laneFlashes[i];
      if (v <= 0.002) continue;
      const at = this._project(LANE_X[i], HIT_Y, HIT_Z);
      const s = this._pxPerWorld(LANE_X[i], HIT_Y, HIT_Z);
      const width = s * 1.55;
      const height = s * 0.9;
      ctx.globalAlpha = Math.min(1, v) * 0.55;
      const spr = this._sprite('glow', LANE_COLORS[i]);
      ctx.drawImage(spr, at.x - width * 0.5, at.y - height * 0.5, width, height);
    }

    // Golden links between lanes for simultaneous hits.
    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      const prog = 1 - link.life / link.maxLife;
      const grow = Math.min(1, prog / 0.22);
      const fade = Math.pow(1 - prog, 1.15);
      const a = this._project(link.xs[0], HIT_Y, HIT_Z);
      const b = this._project(link.xs[link.xs.length - 1], HIT_Y, HIT_Z);
      const x0 = a.x, y0 = a.y;
      const x1 = a.x + (b.x - a.x) * grow;
      const y1 = a.y + (b.y - a.y) * grow;
      const s = this._pxPerWorld(0, HIT_Y, HIT_Z);
      const thickness = s * 0.075 * (0.75 + 0.55 * Math.sin(prog * Math.PI));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade * 0.55;
      ctx.strokeStyle = 'rgba(255, 196, 72, 0.6)';
      ctx.lineWidth = thickness * 3.4;
      ctx.shadowColor = '#ffca4f';
      ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      const grad = ctx.createLinearGradient(Math.min(x0, x1), y0, Math.max(x0, x1) + 0.01, y1);
      grad.addColorStop(0, 'rgba(255, 224, 130, 0.35)');
      grad.addColorStop(0.18, '#ffd978');
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.82, '#ffd978');
      grad.addColorStop(1, 'rgba(255, 224, 130, 0.35)');
      ctx.globalAlpha = fade;
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.4, thickness);
      ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.restore();
      for (let k = 0; k < link.xs.length; k++) {
        const span = link.xs[link.xs.length - 1] - link.xs[0] || 1;
        const u = (link.xs[k] - link.xs[0]) / span;
        if (u > grow + 0.001) continue;
        const p = this._project(link.xs[k], HIT_Y, HIT_Z);
        const size = this._pxPerWorld(link.xs[k], HIT_Y, HIT_Z) * (0.3 + 0.18 * Math.sin(prog * Math.PI));
        ctx.save();
        ctx.globalAlpha = fade * 0.95;
        ctx.translate(p.x, p.y);
        ctx.rotate(prog * 2.4 + k);
        ctx.drawImage(this._sprite('star', '#ffe08a'), -size, -size, size * 2, size * 2);
        ctx.restore();
      }
    }

    // Vertical light pillars (swipes).
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      const t = 1 - p.life / p.maxLife;
      const e = 1 - Math.pow(1 - t, 2);
      const width = p.w * p.scale * 0.72 * (1 + 0.5 * t);
      const height = p.h * p.scale * 0.72 * (0.45 + 0.75 * e);
      ctx.globalAlpha = (1 - t) * p.opacity;
      const spr = this._sprite('pillar', p.color);
      ctx.drawImage(spr, p.x - width * 0.5, p.y - height * 0.5, width, height);
    }

    // Expanding rings.
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const prog = 1 - r.life / r.maxLife;
      const e = 1 - Math.pow(1 - prog, 3);
      const radius = (r.s0 + (r.s3 - r.s0) * e) * r.scale;
      const box = radius / RING_RATIO;
      ctx.globalAlpha = (1 - prog) * (1 - prog) * r.opacity;
      const spr = this._sprite('ring', r.color);
      if (r.flat) {
        const ry = box * 0.36;
        ctx.drawImage(spr, r.x - box, r.y - ry, box * 2, ry * 2);
      } else {
        ctx.drawImage(spr, r.x - box, r.y - box, box * 2, box * 2);
      }
    }

    // Nova / crystal star flares.
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const prog = 1 - st.life / st.maxLife;
      const e = 1 - Math.pow(1 - prog, 2);
      const box = st.size * (0.55 + 0.6 * e) * 2;
      ctx.globalAlpha = Math.pow(1 - prog, 1.3) * st.opacity;
      const spr = this._sprite('star', st.color);
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rotation);
      ctx.drawImage(spr, -box * 0.5, -box * 0.5, box, box);
      ctx.restore();
    }

    // Tapered light streaks / slashes.
    for (let i = 0; i < this.streaks.length; i++) {
      const st = this.streaks[i];
      const prog = 1 - st.life / st.maxLife;
      const stretch = 0.65 + 0.55 * prog;
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.angle);
      ctx.globalAlpha = Math.pow(1 - prog, 1.15) * st.opacity;
      const spr = this._sprite('streak', st.color);
      ctx.drawImage(spr, -st.length * stretch * 0.5, -st.width * 0.5, st.length * stretch, st.width);
      ctx.restore();
    }

    // Sweeping directional swipe chevrons.
    for (let i = 0; i < this.swipeArrows.length; i++) {
      const sw = this.swipeArrows[i];
      const prog = 1 - sw.life / sw.maxLife;
      const appear = Math.min(1, prog / 0.08);
      const fade = (1 - prog) * appear;
      const a = this._project(-LANE_HALF, HIT_Y, HIT_Z);
      const b = this._project(LANE_HALF, HIT_Y, HIT_Z);
      const s = this._pxPerWorld(0, HIT_Y, HIT_Z);
      const count = 5;
      for (let k = 0; k < count; k++) {
        const phase = (((sw.elapsed * 2.2 + k / count) % 1) + 1) % 1;
        const u = sw.dir > 0 ? phase : 1 - phase;
        const px = a.x + (b.x - a.x) * u;
        const py = a.y + (b.y - a.y) * u;
        const pulse = Math.sin(phase * Math.PI);
        const alpha = fade * (0.28 + 0.72 * pulse) * (sw.wrong ? 1 : 0.9);
        const size = s * (0.34 + 0.14 * pulse);
        ctx.save();
        ctx.translate(px, py);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(2, size * 0.24);
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = size * 0.85;
        for (let layer = 0; layer < 2; layer++) {
          const off = layer * size * 0.4 * sw.dir;
          if (layer === 1) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.lineWidth = Math.max(1, size * 0.11);
            ctx.shadowBlur = 0;
          }
          ctx.beginPath();
          ctx.moveTo(off - sw.dir * size * 0.3, -size * 0.6);
          ctx.lineTo(off + sw.dir * size * 0.3, 0);
          ctx.lineTo(off - sw.dir * size * 0.3, size * 0.6);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Spark particles (dots and spinning crystal shards).
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const alpha = Math.min(1, t * 1.8);
      const size = p.size * (0.55 + 0.45 * t) * 2;
      if (p.kind === 'diamond') {
        const spr = this._sprite('diamond', p.color);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.drawImage(spr, -size * 0.6, -size * 0.6, size * 1.2, size * 1.2);
        ctx.restore();
      } else {
        ctx.globalAlpha = alpha;
        const spr = this._sprite('glow', p.color);
        ctx.drawImage(spr, p.x - size * 0.5, p.y - size * 0.5, size, size);
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  reset() {
    for (const p of this.particles) p.active = false;
    this.rings.length = 0;
    this.pillars.length = 0;
    this.stars.length = 0;
    this.streaks.length = 0;
    this.laneFlashes.fill(0);
    this.lineFlashValue = 0;
    this.links.length = 0;
    this.swipeArrows.length = 0;
    this._clear();
    this._drawn = false;
  }
}
