import * as THREE from 'three';
import { rgba, LANE_COLORS } from './textures.js';
import { LANE_X, HIT_Y, HIT_Z, LANE_HALF } from './layout.js';

const MAX_PARTICLES = 360;
const MAX_RINGS = 24;
const MAX_PILLARS = 8;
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
    }));
    this.pCursor = 0;
    this.rings = [];
    this.pillars = [];
    this.laneFlashes = [0, 0, 0, 0, 0];
    this.lineFlashValue = 0;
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
    if (lane >= 0 && lane < 5) {
      this.laneFlashes[lane] = Math.max(this.laneFlashes[lane], strength);
    }
  }

  flashLine(strength = 1) {
    this.lineFlashValue = Math.max(this.lineFlashValue, strength);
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

    const decay = Math.exp(-dt * 7.5);
    for (let i = 0; i < 5; i++) {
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
    for (let i = 0; i < 5; i++) {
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

    // Spark particles.
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const alpha = Math.min(1, t * 1.8);
      const size = p.size * (0.55 + 0.45 * t) * 2;
      ctx.globalAlpha = alpha;
      const spr = this._sprite('glow', p.color);
      ctx.drawImage(spr, p.x - size * 0.5, p.y - size * 0.5, size, size);
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  reset() {
    for (const p of this.particles) p.active = false;
    this.rings.length = 0;
    this.pillars.length = 0;
    this.laneFlashes.fill(0);
    this.lineFlashValue = 0;
    this._clear();
    this._drawn = false;
  }
}
