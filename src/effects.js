import * as THREE from 'three';
import { LANE_COLORS, makePillarTexture, hexToRgb } from './textures.js';

const MAX_PARTICLES = 700;

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.time = 0;
    this._tmpColor = new THREE.Color();
    this._initParticles();
    this._initRings();
    this._initPillars();
    this._initFlashes();
  }

  _initParticles() {
    this.pPos = new Float32Array(MAX_PARTICLES * 3);
    this.pCol = new Float32Array(MAX_PARTICLES * 3);
    this.pSize = new Float32Array(MAX_PARTICLES);
    this.pAlpha = new Float32Array(MAX_PARTICLES);
    this.pState = new Array(MAX_PARTICLES).fill(null).map(() => ({
      active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, drag: 1.5, gravity: 0, size: 10,
    }));
    this.pCursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -8), 60);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (42.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float a = smoothstep(0.5, 0.0, d);
          a = pow(a, 1.6);
          if (a < 0.008) discard;
          gl_FragColor = vec4(vColor + vec3(0.25) * smoothstep(0.16, 0.0, d), a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.scene.add(this.points);
  }

  _spawnParticle(x, y, z, vx, vy, vz, color, size, life, opts = {}) {
    let placed = false;
    let idx = this.pCursor;
    for (let n = 0; n < MAX_PARTICLES; n++) {
      idx = (this.pCursor + n) % MAX_PARTICLES;
      if (!this.pState[idx].active) { placed = true; break; }
    }
    if (!placed) idx = this.pCursor;
    this.pCursor = (idx + 1) % MAX_PARTICLES;
    const s = this.pState[idx];
    s.active = true;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.life = life; s.maxLife = life;
    s.drag = opts.drag ?? 1.8;
    s.gravity = opts.gravity ?? 2.2;
    s.size = size;
    this.pPos[idx * 3] = x; this.pPos[idx * 3 + 1] = y; this.pPos[idx * 3 + 2] = z;
    this.pCol[idx * 3] = color.r; this.pCol[idx * 3 + 1] = color.g; this.pCol[idx * 3 + 2] = color.b;
    this.pSize[idx] = size;
    this.pAlpha[idx] = 1;
  }

  burst(x, y, z, color, count = 22, opts = {}) {
    const c = this._tmpColor.set(color);
    const speed = opts.speed ?? 5.5;
    const spread = opts.spread ?? 1;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - up * up));
      const v = speed * (0.35 + Math.random() * 0.85);
      const warm = Math.random() < 0.32;
      const col = warm ? { r: 1, g: 1, b: 1 } : c;
      this._spawnParticle(
        x + (Math.random() - 0.5) * 0.4 * spread,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * r * v,
        Math.abs(up) * v * 0.9 + 1.2,
        Math.sin(a) * r * v * 0.6 - (opts.pushBack ?? 0),
        col,
        6 + Math.random() * 11,
        0.45 + Math.random() * 0.55,
        { drag: opts.drag ?? 1.9, gravity: opts.gravity ?? 4.2 },
      );
    }
  }

  beamBurst(y, z, color, count = 70) {
    const c = this._tmpColor.set(color);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 8.2;
      const v = 2 + Math.random() * 7;
      this._spawnParticle(
        x, y + Math.random() * 0.4, z,
        (Math.random() - 0.5) * 2.2, v, (Math.random() - 0.5) * 1.5,
        Math.random() < 0.5 ? { r: 1, g: 1, b: 1 } : c,
        7 + Math.random() * 13,
        0.6 + Math.random() * 0.8,
        { drag: 1.3, gravity: 1.2 },
      );
    }
  }

  _initRings() {
    this.rings = [];
    const geo = new THREE.RingGeometry(0.84, 1.0, 56);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      this.rings.push({ mesh, active: false, life: 0, maxLife: 1, s0: 0.2, s3: 1.5, billboard: false, opacity: 1 });
    }
    this.ringCursor = 0;
  }

  ring(x, y, z, color, opts = {}) {
    let r = null;
    for (let n = 0; n < this.rings.length; n++) {
      const cand = this.rings[(this.ringCursor + n) % this.rings.length];
      if (!cand.active) { r = cand; this.ringCursor = (this.ringCursor + n + 1) % this.rings.length; break; }
    }
    if (!r) { r = this.rings[this.ringCursor]; this.ringCursor = (this.ringCursor + 1) % this.rings.length; }
    r.active = true;
    r.life = opts.life ?? 0.55;
    r.maxLife = r.life;
    r.s0 = opts.s0 ?? 0.3;
    r.s3 = opts.s3 ?? 1.7;
    r.billboard = opts.billboard ?? false;
    r.opacity = opts.opacity ?? 0.95;
    r.mesh.position.set(x, y, z);
    r.mesh.material.color.set(color);
    r.mesh.material.opacity = r.opacity;
    r.mesh.scale.setScalar(r.s0);
    if (r.billboard) {
      r.mesh.quaternion.copy(this.camera.quaternion);
    } else if (opts.vertical) {
      r.mesh.rotation.set(0, 0, 0);
    } else {
      r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    }
    r.mesh.visible = true;
  }

  _initPillars() {
    this.pillars = [];
    const texA = makePillarTexture('#9fefff');
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: texA, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.pillars.push({ mesh, active: false, life: 0, maxLife: 1, w: 1, h: 4, opacity: 0.8 });
    }
    this.pillarCursor = 0;
  }

  pillar(x, y, z, color, w = 1.2, h = 5, life = 0.55, opacity = 0.85) {
    let p = null;
    for (let n = 0; n < this.pillars.length; n++) {
      const cand = this.pillars[(this.pillarCursor + n) % this.pillars.length];
      if (!cand.active) { p = cand; this.pillarCursor = (this.pillarCursor + n + 1) % this.pillars.length; break; }
    }
    if (!p) { p = this.pillars[this.pillarCursor]; this.pillarCursor = (this.pillarCursor + 1) % this.pillars.length; }
    p.active = true;
    p.life = life; p.maxLife = life; p.w = w; p.h = h; p.opacity = opacity;
    p.mesh.position.set(x, y, z);
    p.mesh.material.color.set(color);
    p.mesh.material.opacity = opacity;
    p.mesh.scale.set(w, h * 0.4, 1);
    p.mesh.quaternion.copy(this.camera.quaternion);
    p.mesh.visible = true;
  }

  _initFlashes() {
    this.laneFlashes = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: makePillarTexture(LANE_COLORS[i]), color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(-3.36 + i * 1.68, 0.045, -1.8);
      mesh.scale.set(1.5, 4.6, 1);
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.laneFlashes.push({ mesh, opacity: 0 });
    }
    const lineGeo = new THREE.PlaneGeometry(9.4, 1.1);
    const lineMat = new THREE.MeshBasicMaterial({
      map: makePillarTexture('#bffcff'), color: 0xffffff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.lineFlash = new THREE.Mesh(lineGeo, lineMat);
    this.lineFlash.rotation.x = -Math.PI / 2;
    this.lineFlash.position.set(0, 0.05, 0.04);
    this.lineFlash.renderOrder = 3;
    this.scene.add(this.lineFlash);
    this.lineFlashValue = 0;
  }

  flashLane(lane, strength = 1) {
    if (lane >= 0 && lane < 5) this.laneFlashes[lane].opacity = Math.max(this.laneFlashes[lane].opacity, strength);
  }

  flashLine(strength = 1) {
    this.lineFlashValue = Math.max(this.lineFlashValue, strength);
  }

  update(dt) {
    this.time += dt;
    // particles
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.pState[i];
      if (!s.active) continue;
      any = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.pAlpha[i] = 0;
        continue;
      }
      const k = Math.exp(-s.drag * dt);
      s.vx *= k; s.vz *= k;
      s.vy = s.vy * k - s.gravity * dt;
      this.pPos[i * 3] += s.vx * dt;
      this.pPos[i * 3 + 1] += s.vy * dt;
      this.pPos[i * 3 + 2] += s.vz * dt;
      const t = s.life / s.maxLife;
      this.pAlpha[i] = Math.min(1, t * 1.8);
      this.pSize[i] = s.size * (0.55 + 0.45 * t);
    }
    if (any || this._hadParticles) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.aAlpha.needsUpdate = true;
      this.points.geometry.attributes.aSize.needsUpdate = true;
      this.points.geometry.attributes.aColor.needsUpdate = true;
    }
    this._hadParticles = any;

    // rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; r.mesh.visible = false; continue; }
      const p = 1 - r.life / r.maxLife;
      const e = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(r.s0 + (r.s3 - r.s0) * e);
      r.mesh.material.opacity = (1 - p) * (1 - p) * r.opacity;
      if (r.billboard) r.mesh.quaternion.copy(this.camera.quaternion);
    }
    // pillars
    for (const p of this.pillars) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; continue; }
      const t = 1 - p.life / p.maxLife;
      const e = 1 - Math.pow(1 - t, 2);
      p.mesh.scale.set(p.w * (1 + 0.5 * t), p.h * (0.45 + 0.75 * e), 1);
      p.mesh.material.opacity = (1 - t) * p.opacity;
    }
    // lane flashes
    const decay = Math.exp(-dt * 7.5);
    for (const f of this.laneFlashes) {
      if (f.opacity <= 0.002) { f.mesh.material.opacity = 0; continue; }
      f.opacity *= decay;
      f.mesh.material.opacity = f.opacity * 0.55;
    }
    if (this.lineFlashValue > 0.002) {
      this.lineFlashValue *= Math.exp(-dt * 9);
      this.lineFlash.material.opacity = this.lineFlashValue * 0.6;
    } else {
      this.lineFlash.material.opacity = 0;
      this.lineFlashValue = 0;
    }
  }

  reset() {
    for (const s of this.pState) s.active = false;
    this.pAlpha.fill(0);
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
    for (const r of this.rings) { r.active = false; r.mesh.visible = false; }
    for (const p of this.pillars) { p.active = false; p.mesh.visible = false; }
    for (const f of this.laneFlashes) { f.opacity = 0; f.mesh.material.opacity = 0; }
    this.lineFlashValue = 0;
    this.lineFlash.material.opacity = 0;
  }
}
