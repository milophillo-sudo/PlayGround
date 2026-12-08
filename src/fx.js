import * as THREE from 'three';
import { glowTexture, sparkTexture, petalTexture, canvasTexture, makeCanvas } from './textures.js';

// ---------------------------------------------------------------------------
// Lightweight VFX layer: sparks, rings, slashes, beams, ghosts, confetti.
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.sprites = [];
    this.rings = [];
    this.meshes = [];
    this.ghosts = [];
    this.confettiBits = [];
    this.time = 0;
    this._lightningTex = null;
    this._confettiMats = new Map();
  }

  update(dt) {
    this.time += dt;
    // sprites
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const p = this.sprites[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.removeFromParent();
        p.sprite.material.dispose();
        this.sprites.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.max;
      p.vel.y -= (p.gravity || 0) * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      if (p.drag) p.vel.multiplyScalar(1 - p.drag * dt);
      const scale = p.from + (p.to - p.from) * t;
      p.sprite.scale.set(scale * (p.aspectX || 1), scale, 1);
      p.sprite.material.opacity = p.opacity * (1 - t) * (p.fadeIn ? Math.min(1, t * 6) : 1);
      if (p.spin) p.sprite.material.rotation += p.spin * dt;
    }
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.removeFromParent();
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.max;
      const sc = r.from + (r.to - r.from) * Math.max(0, t);
      r.mesh.scale.setScalar(sc);
      r.mesh.material.opacity = r.opacity * (1 - t);
      if (r.spin) r.mesh.rotation.z += r.spin * dt;
      if (r.rise) r.mesh.position.y += r.rise * dt;
      if (r.mesh.userData.follow) r.mesh.position.copy(r.mesh.userData.follow).add(r.mesh.userData.offset || new THREE.Vector3());
    }
    // generic meshes
    for (let i = this.meshes.length - 1; i >= 0; i--) {
      const m = this.meshes[i];
      m.life -= dt;
      if (m.life <= 0) {
        m.obj.removeFromParent();
        if (m.dispose !== false) {
          m.obj.traverse?.((o) => {
            if (o.isMesh) {
              o.geometry?.dispose?.();
              o.material?.dispose?.();
            }
            if (o.isSprite) o.material?.dispose?.();
          });
        }
        this.meshes.splice(i, 1);
        continue;
      }
      const t = 1 - m.life / m.max;
      if (m.update) m.update(t, m.obj, dt);
      else {
        m.obj.scale.setScalar(m.from + (m.to - m.from) * t);
        m.obj.traverse?.((o) => {
          if (o.material) o.material.opacity = (1 - t) * (m.opacity ?? 1);
        });
      }
    }
    // ghosts
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= dt;
      if (g.life <= 0) {
        g.obj.removeFromParent();
        g.obj.traverse((o) => {
          if (o.isMesh) o.material.dispose();
        });
        this.ghosts.splice(i, 1);
        continue;
      }
      const t = 1 - g.life / g.max;
      g.obj.traverse((o) => {
        if (o.isMesh) {
          o.material.opacity = 0.35 * (1 - t);
        }
      });
    }
    // confetti
    for (let i = this.confettiBits.length - 1; i >= 0; i--) {
      const c = this.confettiBits[i];
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.removeFromParent();
        this.confettiBits.splice(i, 1);
        continue;
      }
      c.vel.y -= 3.2 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.z += c.spin.z * dt;
      c.mesh.material.opacity = Math.min(1, c.life * 2);
      if (c.mesh.position.y < 0.02) {
        c.mesh.position.y = 0.02;
        c.vel.set(0, 0, 0);
        c.spin.multiplyScalar(0.8);
      }
    }
  }

  // ---- basics ------------------------------------------------------------
  sprite(map, color, pos, opts = {}) {
    const mat = new THREE.SpriteMaterial({
      map, color, transparent: true, depthWrite: false,
      blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
      opacity: opts.opacity ?? 1,
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    const scale = opts.scale ?? 0.5;
    s.scale.set(scale, scale, 1);
    this.scene.add(s);
    const life = opts.life ?? 0.5;
    this.sprites.push({
      sprite: s, life, max: life,
      vel: opts.vel ? opts.vel.clone() : new THREE.Vector3(),
      gravity: opts.gravity ?? 0, drag: opts.drag ?? 0,
      from: opts.from ?? scale, to: opts.to ?? scale * 0.2,
      opacity: opts.opacity ?? 1, spin: opts.spin ?? 0,
      fadeIn: opts.fadeIn ?? false, aspectX: opts.aspectX ?? 1,
    });
    return s;
  }

  burst(pos, color, opts = {}) {
    const count = opts.count ?? 10;
    const speed = opts.speed ?? 4;
    const size = opts.size ?? 0.35;
    const life = opts.life ?? 0.5;
    const star = opts.star ?? false;
    const map = star ? sparkTexture(color, true) : sparkTexture(color, false);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const s = Math.sqrt(1 - u * u);
      const vel = new THREE.Vector3(Math.cos(a) * s, u * (opts.up ?? 0.6) + 0.3, Math.sin(a) * s).multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      if (opts.dir) {
        vel.x += opts.dir.x * speed * 0.7;
        vel.z += opts.dir.z * speed * 0.7;
      }
      this.sprite(map, color, pos, {
        scale: size * (0.6 + Math.random() * 0.7), from: size, to: size * 0.1,
        life: life * (0.6 + Math.random() * 0.7), vel,
        gravity: opts.gravity ?? 8, drag: opts.drag ?? 1.5, spin: (Math.random() - 0.5) * 8,
      });
    }
    if (opts.glow !== false) {
      this.sprite(glowTexture(color), color, pos, {
        scale: size * 5, from: size * 5, to: size * 9, life: life * 0.6, opacity: 0.5,
      });
    }
  }

  petals(pos, color = 0xffa8c4, count = 12, opts = {}) {
    const map = petalTexture(color);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const vel = new THREE.Vector3(Math.cos(a) * (1 + Math.random() * 3), 1 + Math.random() * 3, Math.sin(a) * (1 + Math.random() * 3));
      if (opts.dir) vel.addScaledVector(opts.dir, 2);
      this.sprite(map, 0xffffff, pos, {
        scale: 0.25 + Math.random() * 0.2, from: 0.3, to: 0.05,
        life: 0.8 + Math.random() * 0.8, vel,
        gravity: 2.5, drag: 0.8, spin: (Math.random() - 0.5) * 6, additive: false,
      });
    }
  }

  ring(pos, color, opts = {}) {
    const from = opts.from ?? 0.2;
    const to = opts.to ?? 3;
    const geo = new THREE.RingGeometry(0.84, 1, 48);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      blending: opts.normal ? THREE.NormalBlending : THREE.AdditiveBlending,
      opacity: opts.opacity ?? 0.75,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.rotation.x = opts.vertical ? 0 : -Math.PI / 2;
    if (opts.vertical) mesh.rotation.z = opts.angle || 0;
    mesh.scale.setScalar(from);
    this.scene.add(mesh);
    const life = opts.life ?? 0.5;
    this.rings.push({ mesh, life, max: life, from, to, opacity: opts.opacity ?? 0.75, spin: opts.spin ?? 0, rise: opts.rise ?? 0 });
    return mesh;
  }

  slash(pos, facing, color, opts = {}) {
    const geo = new THREE.TorusGeometry(1, 0.055, 6, 24, Math.PI * 1.15);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      opacity: 0.9, side: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    group.position.copy(pos);
    group.rotation.y = facing;
    const arc = new THREE.Mesh(geo, mat);
    arc.rotation.z = -Math.PI * 0.2;
    arc.position.z = 0.4;
    arc.scale.setScalar(opts.scale ?? 1);
    group.add(arc);
    const arc2 = new THREE.Mesh(geo, mat.clone());
    arc2.rotation.z = Math.PI * 0.75;
    arc2.position.z = 0.3;
    arc2.scale.setScalar((opts.scale ?? 1) * 0.8);
    group.add(arc2);
    this.scene.add(group);
    const from = (opts.scale ?? 1) * 0.7;
    const to = (opts.scale ?? 1) * 1.55;
    this.meshes.push({
      obj: group, life: opts.life ?? 0.32, max: opts.life ?? 0.32,
      update: (t) => {
        const sc = from + (to - from) * t;
        group.scale.setScalar(sc);
        mat.opacity = 0.9 * (1 - t);
        arc2.material.opacity = 0.7 * (1 - t);
        group.rotation.z = -0.6 + t * 1.2;
      },
    });
  }

  beam(start, end, color, opts = {}) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(opts.width ?? 0.12, opts.width ?? 0.12, len, 8, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    this.scene.add(mesh);
    this.meshes.push({
      obj: mesh, life: opts.life ?? 0.35, max: opts.life ?? 0.35,
      update: (t) => {
        mat.opacity = 0.9 * (1 - t);
        mesh.scale.x = mesh.scale.z = 1 + t * 1.5;
      },
    });
    this.ring(start, color, { from: 0.2, to: (opts.width ?? 0.12) * 20, life: 0.4, vertical: true });
  }

  lightningTexture() {
    if (this._lightningTex) return this._lightningTex;
    const c = makeCanvas(256, 1024);
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 1024);
    const drawBolt = (offset, width, alpha) => {
      x.strokeStyle = `rgba(255,245,190,${alpha})`;
      x.lineWidth = width;
      x.shadowColor = 'rgba(255,220,80,1)';
      x.shadowBlur = 22;
      x.beginPath();
      let px = 128 + offset;
      x.moveTo(px, 0);
      for (let y = 0; y < 1024; y += 58) {
        px = 128 + offset + (Math.random() - 0.5) * 100;
        x.lineTo(px, y);
      }
      x.stroke();
    };
    drawBolt(0, 20, 0.35);
    drawBolt(0, 6, 1);
    drawBolt(10, 2, 1);
    this._lightningTex = canvasTexture(c);
    return this._lightningTex;
  }

  lightning(pos, color = 0xfff0a0, opts = {}) {
    const tex = this.lightningTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, color,
    });
    const height = opts.height ?? 14;
    const group = new THREE.Group();
    group.position.copy(pos);
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, height), mat);
      p.position.y = height / 2;
      p.rotation.y = (i * Math.PI) / 2 + 0.4;
      group.add(p);
    }
    this.scene.add(group);
    this.meshes.push({
      obj: group, life: opts.life ?? 0.45, max: opts.life ?? 0.45,
      update: (t) => {
        mat.opacity = (1 - t) * 1.2;
        group.scale.x = 1 + t * 0.4;
      },
    });
    this.burst(pos.clone().add(new THREE.Vector3(0, 0.2, 0)), color, { count: 18, speed: 7, size: 0.5, life: 0.6, up: 1.2 });
    this.ring(pos, color, { from: 0.2, to: opts.radius ?? 3.4, life: 0.45 });
    this.sprite(glowTexture(0xfff2b0), 0xfff2b0, pos.clone().add(new THREE.Vector3(0, 2.5, 0)), {
      scale: 9, from: 4, to: 11, life: 0.3, opacity: 0.8,
    });
  }

  explosion(pos, color, opts = {}) {
    this.burst(pos, color, { count: opts.count ?? 16, speed: opts.speed ?? 6, size: opts.size ?? 0.5, life: 0.7, up: 1 });
    this.ring(pos, color, { from: 0.2, to: opts.radius ?? 2.2, life: 0.5, opacity: 0.85 });
    this.sprite(glowTexture(color), color, pos, { scale: (opts.radius ?? 2.2) * 1.6, from: 1, to: (opts.radius ?? 2.2) * 2.2, life: 0.4, opacity: 0.7 });
  }

  impact(pos, color, opts = {}) {
    const heavy = !!opts.heavy;
    const count = heavy ? 24 : 13;
    this.burst(pos, color, {
      count, speed: heavy ? 9.5 : 6, size: heavy ? 0.62 : 0.42,
      life: heavy ? 0.62 : 0.5, up: 1.2, dir: opts.dir,
    });
    this.burst(pos, 0xffffff, {
      count: heavy ? 9 : 5, speed: 4.6, size: 0.28, life: 0.32, up: 1, glow: false,
    });
    this.ring(pos, color, { from: 0.15, to: heavy ? 3.1 : 2.0, life: 0.36, opacity: 0.9 });
    this.ring(pos, color, { from: 0.6, to: heavy ? 4.2 : 2.6, life: 0.5, opacity: 0.42, vertical: true });
    this.sprite(glowTexture(color), color, pos, {
      scale: heavy ? 5.4 : 3.5, from: heavy ? 1.4 : 0.9, to: heavy ? 6.4 : 4.2,
      life: 0.24, opacity: 0.75,
    });
    // stretched impact streaks
    const streaks = heavy ? 8 : 5;
    for (let i = 0; i < streaks; i++) {
      const a = (i / streaks) * Math.PI * 2 + Math.random() * 0.5;
      const s = this.sprite(sparkTexture(color, true), color, pos, {
        scale: heavy ? 0.85 : 0.6, from: heavy ? 1.1 : 0.75, to: 0.05,
        life: 0.26 + Math.random() * 0.15, opacity: 0.9,
        vel: new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.6, Math.sin(a))
          .multiplyScalar(heavy ? 7 : 4.5),
        aspectX: 0.24,
      });
      s.material.rotation = -a;
    }
    if (heavy) {
      this.ring(new THREE.Vector3(pos.x, 0.06, pos.z), color, {
        from: 0.5, to: 3.6, life: 0.5, opacity: 0.55,
      });
    }
  }

  powerCharge(pos, color) {
    const base = pos.clone();
    base.y = 0.05;
    this.ring(base, color, { from: 0.5, to: 4.6, life: 0.75, opacity: 0.9 });
    this.ring(base, color, { from: 0.2, to: 3.0, life: 0.55, opacity: 0.7, vertical: true });
    for (let i = 0; i < 3; i++) {
      this.ring(base.clone().add(new THREE.Vector3(0, 1.0 + i * 0.8, 0)), color, {
        from: 0.3, to: 2.4 + i * 0.5, life: 0.55 + i * 0.1, opacity: 0.55, rise: 1.4,
      });
    }
    const geo = new THREE.CylinderGeometry(0.55, 1.15, 12, 18, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const pillar = new THREE.Mesh(geo, mat);
    pillar.position.copy(base).add(new THREE.Vector3(0, 6, 0));
    this.scene.add(pillar);
    this.meshes.push({
      obj: pillar, life: 0.9, max: 0.9,
      update: (t) => {
        pillar.scale.x = pillar.scale.z = 1 + t * 0.9;
        pillar.rotation.y += 0.06;
        mat.opacity = 0.34 * (1 - t);
      },
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.sprite(sparkTexture(0xffffff, true), color, base.clone().add(new THREE.Vector3(Math.cos(a) * 1.1, 0.2, Math.sin(a) * 1.1)), {
        scale: 0.7, from: 0.25, to: 1.0, life: 0.7 + Math.random() * 0.3,
        vel: new THREE.Vector3(Math.cos(a) * 1.3, 3.4 + Math.random() * 3, Math.sin(a) * 1.3),
        gravity: -2, opacity: 0.9,
      });
    }
  }

  ghost(toon, color) {
    const clone = toon.visual.clone(true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    clone.traverse((o) => {
      if (o.isMesh) {
        o.material = mat.clone();
        o.castShadow = false;
      } else if (o.isSprite) {
        o.visible = false;
      }
    });
    clone.position.copy(toon.group.position);
    clone.rotation.copy(toon.group.rotation);
    this.scene.add(clone);
    const life = 0.34;
    this.ghosts.push({ obj: clone, life, max: life });
  }

  confetti(center, colors = [0xff8fb5, 0xffe38a, 0x8fd8ff, 0xb9a1ff, 0x9ff0cf]) {
    for (let i = 0; i < 90; i++) {
      const col = colors[i % colors.length];
      if (!this._confettiMats.has(col)) {
        this._confettiMats.set(col, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true }));
      }
      const geo = new THREE.PlaneGeometry(0.18, 0.1);
      const m = new THREE.Mesh(geo, this._confettiMats.get(col));
      m.position.set(center.x + (Math.random() - 0.5) * 14, center.y + 5 + Math.random() * 5, center.z + (Math.random() - 0.5) * 10);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.scene.add(m);
      this.confettiBits.push({
        mesh: m, life: 4 + Math.random() * 2,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, -0.4 - Math.random(), (Math.random() - 0.5) * 1.6),
        spin: new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8),
      });
    }
  }

  clear() {
    for (const p of this.sprites) {
      p.sprite.removeFromParent();
      p.sprite.material.dispose();
    }
    this.sprites.length = 0;
    for (const r of this.rings) {
      r.mesh.removeFromParent();
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
    }
    this.rings.length = 0;
    for (const m of this.meshes) {
      m.obj.removeFromParent();
      m.obj.traverse?.((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
    }
    this.meshes.length = 0;
    for (const g of this.ghosts) {
      g.obj.removeFromParent();
      g.obj.traverse((o) => { if (o.isMesh) o.material.dispose(); });
    }
    this.ghosts.length = 0;
    for (const c of this.confettiBits) c.mesh.removeFromParent();
    this.confettiBits.length = 0;
  }
}
