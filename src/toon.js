import * as THREE from 'three';
import {
  BODY_COLORS, HAIR_COLORS, OUTFIT_COLORS, EYE_COLORS,
  resolveColor, resolveEntry, getPower, PERSONALITIES,
} from './data.js';
import {
  eyeWhiteTexture, irisTexture, eyeStateTexture, mouthTexture, blushTexture,
  glowTexture, cssOf,
} from './textures.js';

// ---------------------------------------------------------------------------
// Shared, cached resources
// ---------------------------------------------------------------------------
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x43304a, side: THREE.BackSide });
const GRADIENT = (() => {
  const data = new Uint8Array([80, 150, 215, 255]);
  const t = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const geoCache = new Map();
function G(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const sphere = () => G('sphere', () => new THREE.SphereGeometry(1, 20, 16));
const plane = () => G('plane', () => new THREE.PlaneGeometry(1, 1));
const capsule = (r, len) => G(`capsule-${r}-${len}`, () => new THREE.CapsuleGeometry(r, len, 5, 12));
const box = (w, h, d) => G(`box-${w}-${h}-${d}`, () => new THREE.BoxGeometry(w, h, d));
const cone = (r, h, seg = 10) => G(`cone-${r}-${h}-${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const cyl = (rt, rb, h, seg = 16, open = false) => G(`cyl-${rt}-${rb}-${h}-${seg}-${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const torus = (r, t, rs = 24, ts = 8, arc = Math.PI * 2) => G(`torus-${r}-${t}-${rs}-${ts}-${arc}`, () => new THREE.TorusGeometry(r, t, ts, rs, arc));
const ring = (ri, ro) => G(`ring-${ri}-${ro}`, () => new THREE.RingGeometry(ri, ro, 32));

const EXPR = {
  neutral: { eye: 'normal', open: 1, brow: 0, browY: 0, mouth: 'smile', mouthScale: 1, blush: 0.16, tilt: 0, look: 1 },
  happy: { eye: 'happy', open: 1, brow: 0, browY: 0.02, mouth: 'grin', mouthScale: 1, blush: 0.55, tilt: 0.06, look: 0 },
  excited: { eye: 'happy', open: 1, brow: 0, browY: 0.03, mouth: 'grin', mouthScale: 1.1, blush: 0.5, tilt: 0.08, look: 0 },
  wink: { eye: 'wink', open: 1, brow: 0, browY: 0, mouth: 'smirk', mouthScale: 1, blush: 0.35, tilt: 0.08, look: 0 },
  smug: { eye: 'smug', open: 1, brow: 0.12, browY: 0.01, mouth: 'smirk', mouthScale: 1, blush: 0.24, tilt: 0.09, look: 0.5 },
  angry: { eye: 'normal', open: 0.82, brow: 1, browY: -0.02, mouth: 'frown', mouthScale: 0.9, blush: 0.22, tilt: -0.04, look: 1 },
  determined: { eye: 'normal', open: 0.9, brow: 0.75, browY: -0.01, mouth: 'smirk', mouthScale: 0.9, blush: 0.2, tilt: 0, look: 1 },
  hurt: { eye: 'x', open: 0.4, brow: 1, browY: 0.03, mouth: 'open', mouthScale: 0.95, blush: 0.28, tilt: -0.12, look: 0 },
  surprised: { eye: 'normal', open: 1.14, brow: 0, browY: 0.07, mouth: 'o', mouthScale: 0.9, blush: 0.2, tilt: 0.06, look: 1 },
  sleepy: { eye: 'normal', open: 0.34, brow: 0, browY: 0.02, mouth: 'small', mouthScale: 0.9, blush: 0.16, tilt: 0.12, look: 0 },
  cast: { eye: 'normal', open: 0.88, brow: 0.8, browY: -0.01, mouth: 'grin', mouthScale: 1.1, blush: 0.4, tilt: -0.03, look: 1 },
  ko: { eye: 'x', open: 1, brow: 0, browY: 0.02, mouth: 'open', mouthScale: 1, blush: 0, tilt: 0.2, look: 0 },
  dizzy: { eye: 'spiral', open: 1, brow: 0, browY: 0.02, mouth: 'o', mouthScale: 0.8, blush: 0.1, tilt: 0.1, look: 0 },
  sad: { eye: 'normal', open: 0.9, brow: 1, browY: -0.03, mouth: 'sad', mouthScale: 0.9, blush: 0.2, tilt: -0.05, look: 0 },
  grumpy: { eye: 'normal', open: 0.7, brow: 1, browY: -0.02, mouth: 'frown', mouthScale: 0.8, blush: 0.1, tilt: -0.03, look: 0.7 },
};

const MOUTH_MATS = new Map();
function mouthMat(kind) {
  if (!MOUTH_MATS.has(kind)) {
    MOUTH_MATS.set(kind, new THREE.MeshBasicMaterial({
      map: mouthTexture(kind), transparent: true, alphaTest: 0.02, depthWrite: false,
    }));
  }
  return MOUTH_MATS.get(kind);
}

const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let toonCounter = 0;

export class Toon {
  constructor(config, opts = {}) {
    this.id = ++toonCounter;
    this.config = config;
    this.preview = !!opts.preview;
    this.group = new THREE.Group();
    this.group.name = 'toon-' + this.id;
    this.visual = new THREE.Group();
    this.group.add(this.visual);
    this.materials = [];
    this.ownedMats = new Set();
    this.time = Math.random() * 10;

    this.bodyColor = resolveColor(BODY_COLORS, config.body);
    this.hairColor = resolveColor(HAIR_COLORS, config.hair);
    this.outfitColor = resolveColor(OUTFIT_COLORS, config.outfitColor);
    this.eyeColor = resolveColor(EYE_COLORS, config.eye);
    this.power = getPower(config.power);
    this.personality = resolveEntry(PERSONALITIES, config.personality);

    this.baseMood = this.personality.mood;
    this.mood = this.baseMood;
    this.moodHold = 0;
    this.blinkTimer = 1.5 + Math.random() * 3;
    this.blink = 1;
    this.lookAt = null;
    this.earTwitch = 2 + Math.random() * 3;
    this.earFlick = 0;
    this.earFlickTimer = 1 + Math.random() * 2.5;
    this.idleHopT = 2.5 + Math.random() * 4;
    this.idleHop = 0;
    this.landBounce = 0;
    this._wasGrounded = true;

    this.motion = { speed: 0, grounded: true, vy: 0, water: false, dash: 0, boost: 0 };
    this.attackAnim = null;
    this.castAnim = null;
    this.hurtTimer = 0;
    this.koPose = false;
    this.koT = 0;
    this.victoryPose = false;
    this.victoryT = 0;
    this.spinAngle = 0;
    this.bowT = 0;
    this.flipT = 0;
    this.auraOn = false;

    this._build();
    this.visual.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
        o.frustumCulled = false;
      }
    });
    this.faceParts.forEach((o) => { o.castShadow = false; });
  }

  // -------------------------------------------------------------------------
  // material + geometry helpers
  // -------------------------------------------------------------------------
  mat(hex, opts = {}) {
    const m = new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: GRADIENT,
      ...opts,
    });
    this.materials.push(m);
    return m;
  }

  basic(hex, opts = {}) {
    const m = new THREE.MeshBasicMaterial({ color: hex, ...opts });
    this.materials.push(m);
    return m;
  }

  addOutline(mesh, k = 1.06) {
    if (!mesh.geometry) return null;
    const o = new THREE.Mesh(mesh.geometry, OUTLINE_MAT);
    o.position.copy(mesh.position);
    o.rotation.copy(mesh.rotation);
    o.scale.copy(mesh.scale).multiplyScalar(k);
    o.castShadow = false;
    o.receiveShadow = false;
    if (mesh.parent) mesh.parent.add(o);
    return o;
  }

  ellipsoid(parent, x, y, z, sx, sy, sz, material, outline = false, k = 1.05) {
    const m = new THREE.Mesh(sphere(), material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    if (outline) this.addOutline(m, k);
    return m;
  }

  capsulePart(parent, x, y, z, r, len, material, rot = [0, 0, 0], outline = false) {
    const m = new THREE.Mesh(capsule(r, len), material);
    m.position.set(x, y, z);
    m.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(m);
    if (outline) this.addOutline(m, 1.13);
    return m;
  }

  // -------------------------------------------------------------------------
  // build
  // -------------------------------------------------------------------------
  _build() {
    const c = this.config;
    const skin = this.mat(this.bodyColor);
    const hair = this.mat(this.hairColor);
    const outfit = this.mat(this.outfitColor);
    const trim = this.mat(0xfff8ee);
    const dark = this.mat(0x4a3548);
    const gold = this.mat(0xf2c96b, { emissive: 0x5a430c, emissiveIntensity: 0.25 });
    this.skinMat = skin;

    const visual = this.visual;

    // ---- legs -------------------------------------------------------------
    this.legGroups = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.185, 0.58, 0);
      visual.add(g);
      const leg = new THREE.Mesh(capsule(0.15, 0.2), skin);
      leg.position.y = -0.19;
      g.add(leg);
      this.addOutline(leg, 1.12);
      const foot = new THREE.Mesh(sphere(), skin);
      foot.position.set(0, -0.37, 0.06);
      foot.scale.set(0.175, 0.145, 0.22);
      g.add(foot);
      this.addOutline(foot, 1.06);
      this.legGroups.push(g);
    }

    // ---- body -------------------------------------------------------------
    this.body = new THREE.Mesh(sphere(), skin);
    this.body.position.y = 0.96;
    this.body.scale.set(0.47, 0.49, 0.42);
    visual.add(this.body);
    this.addOutline(this.body, 1.045);

    // little tummy highlight
    const tummy = new THREE.Mesh(sphere(), this.mat(0xffffff, { transparent: true, opacity: 0.18 }));
    tummy.position.set(0, 0.9, 0.385);
    tummy.scale.set(0.26, 0.22, 0.04);
    tummy.castShadow = false;
    visual.add(tummy);
    this.faceParts = this.faceParts || [];
    this.faceParts.push(tummy);

    // ---- arms -------------------------------------------------------------
    this.armGroups = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.44, 1.16, 0);
      visual.add(g);
      const arm = new THREE.Mesh(capsule(0.13, 0.25), skin);
      arm.position.y = -0.2;
      arm.rotation.z = s * 0.06;
      g.add(arm);
      this.addOutline(arm, 1.13);
      const hand = new THREE.Mesh(sphere(), skin);
      hand.position.set(0, -0.4, 0.02);
      hand.scale.setScalar(0.15);
      g.add(hand);
      this.addOutline(hand, 1.07);
      this.armGroups.push(g);
      g.userData.side = s;
    }

    // ---- head -------------------------------------------------------------
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.84, 0);
    visual.add(this.headGroup);
    const head = new THREE.Mesh(sphere(), skin);
    head.scale.set(0.81, 0.77, 0.69);
    this.headGroup.add(head);
    this.addOutline(head, 1.04);
    this.headMesh = head;

    // hair cap top/back
    const cap = new THREE.Mesh(
      G('haircap', () => new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hair,
    );
    cap.scale.set(0.825, 0.79, 0.71);
    cap.position.set(0, 0.035, -0.035);
    cap.rotation.x = -0.1;
    this.headGroup.add(cap);
    this.hairCap = cap;

    const backHair = new THREE.Mesh(sphere(), hair);
    backHair.scale.set(0.76, 0.62, 0.44);
    backHair.position.set(0, -0.12, -0.33);
    this.headGroup.add(backHair);

    // bangs
    this.bangs = [];
    const bangPos = [
      [-0.34, 0.36, 0.53, 0.22, 0.14, 0.1, 0.25],
      [-0.1, 0.42, 0.57, 0.2, 0.16, 0.1, 0.1],
      [0.16, 0.41, 0.57, 0.19, 0.15, 0.1, -0.15],
      [0.4, 0.34, 0.52, 0.18, 0.13, 0.09, -0.32],
    ];
    for (const [x, y, z, sx, sy, sz, rz] of bangPos) {
      const b = new THREE.Mesh(sphere(), hair);
      b.position.set(x, y, z);
      b.scale.set(sx, sy, sz);
      b.rotation.z = rz;
      this.headGroup.add(b);
      this.bangs.push(b);
    }
    // side strands
    for (const s of [-1, 1]) {
      const strand = new THREE.Mesh(sphere(), hair);
      strand.position.set(s * 0.61, -0.06, 0.19);
      strand.scale.set(0.13, 0.34, 0.16);
      strand.rotation.z = s * 0.12;
      this.headGroup.add(strand);
    }

    // ahoge
    const ahogePts = [
      new THREE.Vector3(0, 0.73, 0.02),
      new THREE.Vector3(0.03, 0.9, 0.04),
      new THREE.Vector3(0.16, 0.98, 0.02),
      new THREE.Vector3(0.25, 0.9, -0.01),
    ];
    const ahogeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ahogePts), 12, 0.025, 6, false);
    this.ahoge = new THREE.Mesh(ahogeGeo, hair);
    this.ahoge.castShadow = true;
    this.headGroup.add(this.ahoge);

    // hair styles
    if (c.hairStyle === 'twintails') {
      this.tailGroups = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.62, 0.18, -0.12);
        this.headGroup.add(pivot);
        const tie = new THREE.Mesh(sphere(), this.mat(0xff9cbd));
        tie.scale.set(0.13, 0.13, 0.13);
        pivot.add(tie);
        const tail = new THREE.Mesh(capsule(0.13, 0.52), hair);
        tail.position.set(s * 0.08, -0.32, -0.04);
        tail.rotation.z = s * 0.16;
        pivot.add(tail);
        this.addOutline(tail, 1.1);
        this.tailGroups.push(pivot);
      }
    } else if (c.hairStyle === 'long') {
      const backLong = new THREE.Mesh(capsule(0.4, 0.7), hair);
      backLong.position.set(0, -0.35, -0.34);
      backLong.scale.set(1, 1, 0.65);
      this.headGroup.add(backLong);
      this.addOutline(backLong, 1.06);
    } else if (c.hairStyle === 'spiky') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(cone(0.13, 0.42, 6), hair);
        spike.position.set(Math.cos(a) * 0.42, 0.55 + Math.sin(a) * 0.08, Math.sin(a) * 0.38 - 0.05);
        spike.rotation.set(Math.PI * 0.5 * Math.cos(a) * 0.6, 0, -Math.cos(a) * 0.7 + Math.PI * 0.5);
        spike.rotation.z = Math.cos(a) * 0.9;
        spike.rotation.x = Math.sin(a) * 0.9;
        this.headGroup.add(spike);
      }
    } else if (c.hairStyle === 'bun') {
      const bun = new THREE.Mesh(sphere(), hair);
      bun.position.set(0, 0.78, -0.12);
      bun.scale.set(0.28, 0.24, 0.24);
      this.headGroup.add(bun);
      const tie = new THREE.Mesh(torus(0.17, 0.035, 16, 6), this.mat(0xff9cbd));
      tie.rotation.x = Math.PI / 2;
      tie.position.set(0, 0.6, -0.1);
      this.headGroup.add(tie);
    }

    // ---- ears -------------------------------------------------------------
    this.earGroups = [];
    this._buildEars();
    // ---- face -------------------------------------------------------------
    this._buildFace();
    // ---- accessories ------------------------------------------------------
    this._buildHeadwear();
    this._buildFaceAccessory();
    this._buildBack();
    this._buildOutfit();

    this.faceParts = this.faceParts.filter(Boolean);
  }

  _buildEars() {
    const c = this.config;
    const skin = this.skinMat;
    const inner = this.mat(0xffb3c8);
    const earKind = c.ear;
    if (earKind === 'none') return;
    const H = this.headGroup;
    if (earKind === 'bunny') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.33, 0.63, -0.02);
        g.rotation.z = s * 0.18;
        H.add(g);
        const ear = new THREE.Mesh(capsule(0.175, 0.66), skin);
        ear.position.y = 0.48;
        g.add(ear);
        this.addOutline(ear, 1.1);
        const inn = new THREE.Mesh(capsule(0.1, 0.48), inner);
        inn.position.set(0, 0.5, 0.1);
        g.add(inn);
        this.earGroups.push({ g, side: s, kind: 'bunny' });
      }
    } else if (earKind === 'cat' || earKind === 'fox') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.45, 0.6, 0.0);
        g.rotation.z = s * 0.2;
        H.add(g);
        const ear = new THREE.Mesh(cone(0.255, 0.58, 7), skin);
        ear.position.y = 0.25;
        g.add(ear);
        this.addOutline(ear, 1.1);
        const inn = new THREE.Mesh(cone(0.15, 0.36, 7), inner);
        inn.position.set(0, 0.2, 0.1);
        g.add(inn);
        this.earGroups.push({ g, side: s, kind: earKind });
      }
      if (earKind === 'fox') {
        const tailPivot = new THREE.Group();
        tailPivot.position.set(0.3, 0.85, -0.5);
        tailPivot.rotation.x = -0.7;
        this.visual.add(tailPivot);
        const tail = new THREE.Mesh(capsule(0.2, 0.68), skin);
        tail.position.set(0, 0.14, 0);
        tailPivot.add(tail);
        this.addOutline(tail, 1.08);
        const tip = new THREE.Mesh(sphere(), this.mat(0xfff8ee));
        tip.scale.setScalar(0.23);
        tip.position.set(0, 0.56, 0);
        tailPivot.add(tip);
        this.foxTail = tailPivot;
      }
    } else if (earKind === 'mouse') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.55, 0.58, -0.04);
        g.rotation.z = s * 0.12;
        H.add(g);
        const ear = new THREE.Mesh(sphere(), skin);
        ear.scale.set(0.3, 0.3, 0.14);
        g.add(ear);
        this.addOutline(ear, 1.07);
        const inn = new THREE.Mesh(sphere(), inner);
        inn.scale.set(0.19, 0.19, 0.08);
        inn.position.z = 0.11;
        g.add(inn);
        this.earGroups.push({ g, side: s, kind: 'mouse' });
      }
    } else if (earKind === 'dog') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.64, 0.2, -0.02);
        g.rotation.z = s * 0.55;
        H.add(g);
        const ear = new THREE.Mesh(capsule(0.165, 0.38), this.mat(new THREE.Color(this.bodyColor).multiplyScalar(0.82).getHex()));
        ear.position.y = -0.18;
        g.add(ear);
        this.addOutline(ear, 1.1);
        this.earGroups.push({ g, side: s, kind: 'dog' });
      }
    } else if (earKind === 'bear') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.52, 0.6, -0.03);
        H.add(g);
        const ear = new THREE.Mesh(sphere(), skin);
        ear.scale.setScalar(0.26);
        g.add(ear);
        const inn = new THREE.Mesh(sphere(), inner);
        inn.scale.set(0.15, 0.15, 0.08);
        inn.position.z = 0.16;
        g.add(inn);
        this.earGroups.push({ g, side: s, kind: 'bear' });
      }
    } else if (earKind === 'horns') {
      const hornMat = this.mat(0xf3d9b0, { emissive: 0x332211, emissiveIntensity: 0.1 });
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.38, 0.6, 0.02);
        g.rotation.z = s * -0.45;
        H.add(g);
        const h = new THREE.Mesh(cone(0.145, 0.52, 8), hornMat);
        h.position.y = 0.26;
        g.add(h);
        this.addOutline(h, 1.1);
        this.earGroups.push({ g, side: s, kind: 'horns' });
      }
    } else if (earKind === 'elf') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(s * 0.73, 0.0, 0.0);
        g.rotation.z = s * -1.2;
        H.add(g);
        const ear = new THREE.Mesh(cone(0.15, 0.46, 6), skin);
        ear.position.y = 0.18;
        g.add(ear);
        this.addOutline(ear, 1.1);
        this.earGroups.push({ g, side: s, kind: 'elf' });
      }
    }
  }

  _buildFace() {
    const H = this.headGroup;
    const whiteMat = new THREE.MeshBasicMaterial({
      map: eyeWhiteTexture(), transparent: true, alphaTest: 0.02, depthWrite: false,
    });
    this.materials.push(whiteMat);
    const irisMat = new THREE.MeshBasicMaterial({
      map: irisTexture(this.eyeColor), transparent: true, alphaTest: 0.02, depthWrite: false,
    });
    this.materials.push(irisMat);
    this.faceParts = this.faceParts || [];

    this.eyeGroups = [];
    this.eyeStates = [];
    this.irises = [];
    const glintMat = this.basic(0xffffff, { transparent: true, opacity: 0.95, depthWrite: false });
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.30, 0.055, 0.665);
      H.add(g);
      const white = new THREE.Mesh(plane(), whiteMat);
      white.scale.set(0.43, 0.49, 1);
      g.add(white);
      const iris = new THREE.Mesh(plane(), irisMat);
      iris.scale.set(0.245, 0.315, 1);
      iris.position.z = 0.006;
      g.add(iris);
      // starry catchlights, the secret ingredient for extra cuteness
      const glintA = new THREE.Mesh(plane(), glintMat);
      glintA.scale.set(0.062, 0.082, 1);
      glintA.position.set(-0.055, 0.085, 0.015);
      glintA.rotation.z = -0.25;
      g.add(glintA);
      const glintB = new THREE.Mesh(plane(), glintMat);
      glintB.scale.set(0.03, 0.038, 1);
      glintB.position.set(0.06, -0.07, 0.015);
      g.add(glintB);
      this.faceParts.push(white, iris, glintA, glintB);
      this.eyeGroups.push(g);
      this.irises.push(iris);

      const st = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({
        map: eyeStateTexture('happy'), transparent: true, alphaTest: 0.02, depthWrite: false, opacity: 0,
      }));
      st.scale.set(0.39, 0.39, 1);
      st.position.set(s * 0.30, 0.055, 0.67);
      H.add(st);
      this.faceParts.push(st);
      this.eyeStates.push(st);
    }

    // brows
    this.brows = [];
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(capsule(0.022, 0.14), this.mat(0x4a3040));
      brow.rotation.z = Math.PI / 2 + s * 0.12;
      brow.position.set(s * 0.30, 0.35, 0.645);
      H.add(brow);
      this.brows.push(brow);
      this.faceParts.push(brow);
    }

    // mouth
    this.mouth = new THREE.Mesh(plane(), mouthMat('smile').clone());
    this.mouth.material.transparent = true;
    this.materials.push(this.mouth.material);
    this.mouth.scale.set(0.35, 0.26, 1);
    this.mouth.position.set(0, -0.255, 0.66);
    H.add(this.mouth);
    this.faceParts.push(this.mouth);

    // blush
    const bmat = new THREE.MeshBasicMaterial({
      map: blushTexture(), transparent: true, depthWrite: false, opacity: 0.3,
    });
    this.materials.push(bmat);
    this.blushes = [];
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(plane(), bmat);
      b.scale.set(0.29, 0.15, 1);
      b.position.set(s * 0.475, -0.145, 0.56);
      b.rotation.y = s * 0.62;
      H.add(b);
      this.blushes.push(b);
      this.faceParts.push(b);
    }

    // whiskers for cat/fox, even without accessory (subtle)
    if (this.config.ear === 'cat' || this.config.ear === 'fox' || this.config.ear === 'mouse') {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const w = new THREE.Mesh(box(0.03, 0.012, 0.012), this.mat(0x6b4a5e, { transparent: true, opacity: 0.5 }));
          w.position.set(s * 0.54, -0.22 + i * 0.07, 0.59);
          w.rotation.z = s * (0.08 + i * 0.1);
          w.rotation.y = s * 0.5;
          w.scale.x = 0.7;
          H.add(w);
        }
      }
    }
  }

  _buildHeadwear() {
    const kind = this.config.headwear;
    const H = this.headGroup;
    if (kind === 'none') return;
    const gold = this.mat(0xf2c96b, { emissive: 0x5a430c, emissiveIntensity: 0.4 });
    if (kind === 'halo') {
      const halo = new THREE.Mesh(torus(0.34, 0.038, 28, 8), gold);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.96;
      H.add(halo);
      this.halo = halo;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(0xffe08a), color: 0xffe08a, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7,
      }));
      glow.scale.set(1.5, 1.5, 1);
      glow.position.y = 0.96;
      H.add(glow);
      this.faceParts.push(glow);
    } else if (kind === 'crown') {
      const band = new THREE.Mesh(cyl(0.26, 0.3, 0.16, 14), gold);
      band.position.y = 0.68;
      H.add(band);
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Mesh(cone(0.09, 0.2, 5), gold);
        sp.position.set((i - 1) * 0.17, 0.84, 0);
        H.add(sp);
      }
    } else if (kind === 'wizard') {
      const brim = new THREE.Mesh(cyl(0.62, 0.66, 0.07, 20), this.mat(0x5d6bb5));
      brim.position.y = 0.55;
      brim.rotation.x = -0.06;
      H.add(brim);
      const hat = new THREE.Mesh(cone(0.44, 0.95, 16), this.mat(0x5d6bb5));
      hat.position.set(0.02, 1.02, 0);
      hat.rotation.z = -0.1;
      H.add(hat);
      const star = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(0xffe08a), color: 0xffe08a, transparent: true, depthWrite: false,
      }));
      star.scale.set(0.22, 0.22, 1);
      star.position.set(0.04, 0.98, 0.34);
      H.add(star);
      this.faceParts.push(star);
    } else if (kind === 'samurai') {
      const hat = new THREE.Mesh(cone(0.92, 0.34, 24), this.mat(0xd8b985));
      hat.position.y = 0.63;
      H.add(hat);
      this.addOutline(hat, 1.025);
      const band = new THREE.Mesh(cyl(0.48, 0.5, 0.05, 18), this.mat(0xe7dcc2));
      band.position.y = 0.5;
      H.add(band);
      const charm = new THREE.Mesh(sphere(), this.mat(0xe75d68));
      charm.scale.setScalar(0.06);
      charm.position.set(0.4, 0.5, 0.38);
      H.add(charm);
    } else if (kind === 'headband') {
      const band = new THREE.Mesh(cyl(0.755, 0.755, 0.15, 24, true), this.mat(0xfff8ee));
      band.position.y = 0.34;
      H.add(band);
      const knot = new THREE.Mesh(sphere(), this.mat(0xe75d68));
      knot.scale.set(0.11, 0.11, 0.08);
      knot.position.set(0.65, 0.3, -0.28);
      H.add(knot);
      for (const s of [-1, 1]) {
        const ribbon = new THREE.Mesh(box(0.1, 0.45, 0.02), this.mat(0xe75d68));
        ribbon.position.set(0.65 + s * 0.08, 0.05, -0.38);
        ribbon.rotation.z = s * 0.35;
        ribbon.rotation.x = 0.2;
        H.add(ribbon);
        if (!this.ribbons) this.ribbons = [];
        this.ribbons.push(ribbon);
      }
    } else if (kind === 'flower') {
      const group = new THREE.Group();
      group.position.set(0.55, 0.4, 0.28);
      group.rotation.z = -0.4;
      H.add(group);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(sphere(), this.mat(0xff9cbd));
        petal.scale.set(0.1, 0.055, 0.035);
        petal.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
        petal.rotation.z = a;
        group.add(petal);
      }
      const center = new THREE.Mesh(sphere(), this.mat(0xffe38a));
      center.scale.setScalar(0.07);
      center.position.z = 0.03;
      group.add(center);
      const leaf = new THREE.Mesh(sphere(), this.mat(0x6fae7c));
      leaf.scale.set(0.07, 0.03, 0.14);
      leaf.position.set(-0.1, -0.06, 0.02);
      group.add(leaf);
    } else if (kind === 'beanie') {
      const cap = new THREE.Mesh(sphere(), this.mat(this.outfitColor));
      cap.scale.set(0.76, 0.52, 0.72);
      cap.position.y = 0.32;
      H.add(cap);
      const brim = new THREE.Mesh(cyl(0.75, 0.75, 0.13, 22, true), this.mat(this.outfitColor));
      brim.position.y = 0.16;
      H.add(brim);
      const pom = new THREE.Mesh(sphere(), this.mat(0xfff8ee));
      pom.scale.setScalar(0.13);
      pom.position.y = 0.86;
      H.add(pom);
    } else if (kind === 'strawhat') {
      const straw = this.mat(0xefd49a);
      const brim = new THREE.Mesh(cyl(0.92, 0.98, 0.07, 24), straw);
      brim.position.y = 0.53;
      brim.rotation.x = -0.05;
      H.add(brim);
      const crown = new THREE.Mesh(cyl(0.42, 0.58, 0.36, 20), straw);
      crown.position.y = 0.73;
      H.add(crown);
      const band = new THREE.Mesh(cyl(0.565, 0.59, 0.1, 20, true), this.mat(0xe76587));
      band.position.y = 0.62;
      H.add(band);
      const bow = new THREE.Mesh(sphere(), this.mat(0xe76587));
      bow.scale.set(0.14, 0.08, 0.06);
      bow.position.set(0.5, 0.63, 0.2);
      H.add(bow);
      this.addOutline(brim, 1.025);
    } else if (kind === 'ribbonbow') {
      const bow = new THREE.Group();
      bow.position.set(0.52, 0.66, 0.16);
      bow.rotation.z = -0.35;
      bow.rotation.y = -0.3;
      H.add(bow);
      const ribbonMat = this.mat(0xff7fa8);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(sphere(), ribbonMat);
        loop.scale.set(0.24, 0.16, 0.06);
        loop.position.set(s * 0.2, 0.05, 0);
        loop.rotation.z = s * 0.4;
        bow.add(loop);
        const tail = new THREE.Mesh(box(0.1, 0.36, 0.035), ribbonMat);
        tail.position.set(s * 0.1, -0.19, 0);
        tail.rotation.z = s * 0.24;
        bow.add(tail);
      }
      const knot = new THREE.Mesh(sphere(), this.mat(0xffd0df));
      knot.scale.set(0.08, 0.08, 0.05);
      bow.add(knot);
      this.bowPivot = bow;
    }
  }

  _buildFaceAccessory() {
    const kind = this.config.face;
    if (kind === 'none') return;
    const H = this.headGroup;
    if (kind === 'glasses' || kind === 'shades') {
      const rimMat = kind === 'shades' ? this.mat(0x2c2438) : this.mat(0x5a4258);
      for (const s of [-1, 1]) {
        if (kind === 'shades') {
          const lens = new THREE.Mesh(plane(), this.mat(0x2c2438, { transparent: true, opacity: 0.86 }));
          lens.scale.set(0.39, 0.25, 1);
          lens.position.set(s * 0.30, 0.06, 0.69);
          H.add(lens);
        }
        const rim = new THREE.Mesh(torus(0.19, 0.022, 20, 6), rimMat);
        rim.scale.y = 0.82;
        rim.position.set(s * 0.30, 0.055, 0.69);
        H.add(rim);
      }
      const bridge = new THREE.Mesh(box(0.16, 0.025, 0.025), rimMat);
      bridge.position.set(0, 0.08, 0.69);
      H.add(bridge);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(box(0.2, 0.02, 0.02), rimMat);
        arm.position.set(s * 0.56, 0.08, 0.5);
        arm.rotation.y = s * -0.9;
        H.add(arm);
      }
    } else if (kind === 'monocle') {
      const rim = new THREE.Mesh(torus(0.18, 0.02, 20, 6), this.mat(0xd9b55a));
      rim.position.set(-0.29, 0.08, 0.69);
      H.add(rim);
      const glass = new THREE.Mesh(plane(), this.mat(0xbfe8ff, { transparent: true, opacity: 0.18 }));
      glass.scale.set(0.34, 0.34, 1);
      glass.position.set(-0.29, 0.08, 0.688);
      H.add(glass);
      const chain = new THREE.Mesh(box(0.012, 0.44, 0.012), this.mat(0xd9b55a));
      chain.position.set(-0.55, -0.16, 0.58);
      chain.rotation.z = 0.4;
      H.add(chain);
    } else if (kind === 'eyepatch') {
      const patch = new THREE.Mesh(sphere(), this.mat(0x3d3149));
      patch.scale.set(0.19, 0.17, 0.03);
      patch.position.set(-0.29, 0.06, 0.66);
      H.add(patch);
      const strap = new THREE.Mesh(cyl(0.77, 0.77, 0.045, 20, true), this.mat(0x3d3149));
      strap.position.y = 0.2;
      strap.rotation.z = 0.22;
      H.add(strap);
    } else if (kind === 'foxmask') {
      const mask = new THREE.Group();
      mask.position.set(0.56, 0.26, 0.4);
      mask.rotation.set(0.15, 0.25, -0.3);
      H.add(mask);
      const face = new THREE.Mesh(sphere(), this.mat(0xfffaf4));
      face.scale.set(0.22, 0.27, 0.05);
      mask.add(face);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(cone(0.09, 0.2, 5), this.mat(0xfffaf4));
        ear.position.set(s * 0.14, 0.26, 0);
        ear.rotation.z = s * 0.3;
        mask.add(ear);
        const mark = new THREE.Mesh(plane(), this.mat(0xc94f5c, { transparent: true }));
        mark.scale.set(0.06, 0.02, 1);
        mark.position.set(s * 0.1, 0.02, 0.052);
        mark.rotation.z = s * 0.4;
        mask.add(mark);
      }
      const nose = new THREE.Mesh(sphere(), this.mat(0xc94f5c));
      nose.scale.setScalar(0.03);
      nose.position.set(0, -0.08, 0.06);
      mask.add(nose);
    } else if (kind === 'whiskers') {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const w = new THREE.Mesh(box(0.3, 0.014, 0.014), this.mat(0x6b4a5e, { transparent: true, opacity: 0.8 }));
          w.position.set(s * 0.6, -0.16 + i * 0.07, 0.58);
          w.rotation.z = s * (0.1 + i * 0.08);
          w.rotation.y = s * 0.6;
          H.add(w);
        }
      }
    } else if (kind === 'mustache') {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(sphere(), this.mat(0x4a3040));
        m.scale.set(0.13, 0.05, 0.04);
        m.position.set(s * 0.12, -0.17, 0.67);
        m.rotation.z = s * -0.25;
        H.add(m);
      }
    }
  }

  _buildBack() {
    const kind = this.config.back;
    if (kind === 'none') return;
    if (kind === 'cape') {
      const pivot = new THREE.Group();
      pivot.position.set(0, 1.34, -0.34);
      this.visual.add(pivot);
      const g = new THREE.PlaneGeometry(1.0, 1.7, 8, 10);
      // widen the bottom
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = (0.85 - y) / 1.7;
        pos.setX(i, pos.getX(i) * (0.55 + t * 1.0));
        pos.setZ(i, -Math.sin(t * Math.PI * 0.5) * 0.05);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      const cape = new THREE.Mesh(g, this.mat(this.outfitColor, { side: THREE.DoubleSide }));
      cape.position.y = -0.82;
      pivot.add(cape);
      this.addOutline(cape, 1.02);
      const trim = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.12), this.mat(0xfff8ee, { side: THREE.DoubleSide }));
      trim.position.set(0, -1.65, 0.001);
      pivot.add(trim);
      this.capePivot = pivot;
      this.capeMesh = cape;
      this.capeBase = g.attributes.position.array.slice();
    } else if (kind === 'angelwings') {
      this.wings = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.22, 1.28, -0.38);
        this.visual.add(pivot);
        const wingMat = this.mat(0xfffaf0, { emissive: 0x776633, emissiveIntensity: 0.18, side: THREE.DoubleSide });
        for (let i = 0; i < 4; i++) {
          const feather = new THREE.Mesh(sphere(), wingMat);
          const ang = 0.35 + i * 0.28;
          feather.scale.set(0.5 - i * 0.06, 0.13, 0.035);
          feather.position.set(s * (0.28 + i * 0.14), 0.16 + i * 0.06, 0);
          feather.rotation.z = s * ang;
          pivot.add(feather);
        }
        // little glow
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTexture(0xfff0c0), color: 0xfff6d5, transparent: true,
          blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
        }));
        glow.scale.set(1.5, 1.0, 1);
        glow.position.set(s * 0.55, 0.25, -0.05);
        pivot.add(glow);
        this.faceParts.push(glow);
        this.wings.push({ pivot, side: s });
      }
    } else if (kind === 'demonwings') {
      this.wings = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.18, 1.3, -0.4);
        this.visual.add(pivot);
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0.9, 0.45);
        shape.lineTo(0.72, 0.12);
        shape.lineTo(1.05, 0.02);
        shape.lineTo(0.7, -0.16);
        shape.lineTo(0.82, -0.42);
        shape.lineTo(0.35, -0.32);
        shape.lineTo(0.1, -0.55);
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        const wing = new THREE.Mesh(geo, this.mat(0x6b3e7a, { side: THREE.DoubleSide, emissive: 0x220a2a, emissiveIntensity: 0.5 }));
        wing.scale.x = s;
        wing.position.z = -0.02;
        pivot.add(wing);
        this.addOutline(wing, 1.02);
        for (let i = 0; i < 3; i++) {
          const bone = new THREE.Mesh(box(0.55, 0.035, 0.035), this.mat(0x3a2440));
          bone.position.set(s * 0.3, 0.15 - i * 0.17, 0.01);
          bone.rotation.z = s * (0.12 - i * 0.1);
          pivot.add(bone);
        }
        this.wings.push({ pivot, side: s });
      }
    } else if (kind === 'scarf') {
      const neck = new THREE.Mesh(torus(0.31, 0.09, 20, 8), this.mat(this.outfitColor));
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 1.48, 0.02);
      this.visual.add(neck);
      const pivot = new THREE.Group();
      pivot.position.set(0.2, 1.45, -0.28);
      this.visual.add(pivot);
      for (const s of [-1, 1]) {
        const tail = new THREE.Mesh(box(0.14, 1.05, 0.035), this.mat(this.outfitColor));
        tail.position.set(s * 0.08, -0.5, 0);
        tail.rotation.z = s * 0.18;
        pivot.add(tail);
      }
      this.scarfPivot = pivot;
    } else if (kind === 'satchel') {
      const bag = new THREE.Mesh(box(0.4, 0.32, 0.18), this.mat(0x9d6b4c));
      bag.position.set(0.5, 0.78, -0.18);
      bag.rotation.y = 0.4;
      this.visual.add(bag);
      const flap = new THREE.Mesh(box(0.42, 0.14, 0.19), this.mat(0xb9855f));
      flap.position.set(0.5, 0.9, -0.17);
      flap.rotation.y = 0.4;
      this.visual.add(flap);
      const strap = new THREE.Mesh(torus(0.58, 0.03, 24, 6), this.mat(0x8a5a3d));
      strap.rotation.set(0.2, 0.7, 0.4);
      strap.position.set(0, 1.08, 0);
      this.visual.add(strap);
    }
  }

  _buildOutfit() {
    const kind = this.config.outfit;
    if (kind === 'default') return;
    const V = this.visual;
    const col = this.outfitColor;
    const outfit = this.mat(col);
    const trim = this.mat(0xfff8ee);
    const gold = this.mat(0xf2c96b, { emissive: 0x4d3808, emissiveIntensity: 0.2 });

    if (kind === 'dress' || kind === 'magical') {
      const skirt = new THREE.Mesh(cyl(0.34, 0.72, 0.5, 20, true), outfit);
      skirt.position.y = 0.68;
      V.add(skirt);
      this.addOutline(skirt, 1.03);
      const hem = new THREE.Mesh(torus(0.71, 0.035, 30, 6), trim);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.44;
      V.add(hem);
      const bodice = new THREE.Mesh(cyl(0.38, 0.42, 0.34, 18, true), outfit);
      bodice.position.y = 1.13;
      V.add(bodice);
      const collar = new THREE.Mesh(torus(0.3, 0.05, 20, 7), trim);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.47;
      V.add(collar);
      if (kind === 'magical') {
        const bow = new THREE.Group();
        bow.position.set(0, 1.3, 0.44);
        V.add(bow);
        for (const s of [-1, 1]) {
          const loop = new THREE.Mesh(sphere(), this.mat(0xff8fb5));
          loop.scale.set(0.13, 0.09, 0.05);
          loop.position.x = s * 0.1;
          loop.rotation.z = s * 0.4;
          bow.add(loop);
        }
        const knot = new THREE.Mesh(sphere(), gold);
        knot.scale.setScalar(0.05);
        bow.add(knot);
        // frilly hem bumps
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const frill = new THREE.Mesh(sphere(), trim);
          frill.scale.set(0.09, 0.05, 0.03);
          frill.position.set(Math.cos(a) * 0.7, 0.42, Math.sin(a) * 0.7);
          V.add(frill);
        }
      }
    } else if (kind === 'medieval') {
      const tunic = new THREE.Mesh(cyl(0.47, 0.54, 0.56, 18), outfit);
      tunic.position.y = 0.96;
      V.add(tunic);
      this.addOutline(tunic, 1.035);
      const belt = new THREE.Mesh(torus(0.53, 0.045, 26, 6), this.mat(0x5b4136));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.83;
      V.add(belt);
      const buckle = new THREE.Mesh(box(0.14, 0.14, 0.04), gold);
      buckle.position.set(0, 0.83, 0.54);
      V.add(buckle);
      for (const s of [-1, 1]) {
        const shoulder = new THREE.Mesh(sphere(), this.mat(0x8c8aa8));
        shoulder.scale.set(0.18, 0.13, 0.2);
        shoulder.position.set(s * 0.5, 1.3, 0);
        V.add(shoulder);
      }
      const collar = new THREE.Mesh(torus(0.3, 0.06, 20, 7), trim);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.4;
      V.add(collar);
    } else if (kind === 'angelrobe') {
      const robe = new THREE.Mesh(cyl(0.48, 0.62, 0.85, 20), this.mat(0xfff8ee));
      robe.position.y = 0.82;
      V.add(robe);
      const sash = new THREE.Mesh(torus(0.56, 0.05, 28, 6), gold);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 1.04;
      sash.rotation.z = 0.1;
      V.add(sash);
      const neck = new THREE.Mesh(torus(0.3, 0.055, 20, 7), gold);
      neck.rotation.x = Math.PI / 2;
      neck.position.y = 1.4;
      V.add(neck);
      for (const s of [-1, 1]) {
        const sleeve = new THREE.Mesh(cyl(0.15, 0.2, 0.28, 12), this.mat(0xfff8ee));
        sleeve.position.set(s * 0.48, 1.1, 0);
        V.add(sleeve);
      }
    } else if (kind === 'demonarmor') {
      const chest = new THREE.Mesh(cyl(0.5, 0.53, 0.5, 16), this.mat(0x4d3b5a));
      chest.position.y = 1.04;
      V.add(chest);
      this.addOutline(chest, 1.03);
      const belt = new THREE.Mesh(torus(0.52, 0.05, 24, 6), this.mat(0x2f2438));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.82;
      V.add(belt);
      for (const s of [-1, 1]) {
        const pad = new THREE.Mesh(cone(0.19, 0.3, 6), this.mat(0x6d4a5e));
        pad.position.set(s * 0.52, 1.34, 0);
        pad.rotation.z = s * -0.7;
        V.add(pad);
      }
      const gem = new THREE.Mesh(sphere(), this.mat(0xff6a86, { emissive: 0xff3366, emissiveIntensity: 0.7 }));
      gem.scale.setScalar(0.08);
      gem.position.set(0, 1.14, 0.5);
      V.add(gem);
    } else if (kind === 'hoodie') {
      const hoodie = new THREE.Mesh(sphere(), outfit);
      hoodie.scale.set(0.52, 0.5, 0.46);
      hoodie.position.y = 0.98;
      V.add(hoodie);
      const hood = new THREE.Mesh(torus(0.53, 0.12, 24, 8), outfit);
      hood.rotation.x = Math.PI / 2;
      hood.position.set(0, 1.42, -0.16);
      V.add(hood);
      const zip = new THREE.Mesh(box(0.02, 0.6, 0.02), trim);
      zip.position.set(0, 0.98, 0.46);
      V.add(zip);
      for (const s of [-1, 1]) {
        const string = new THREE.Mesh(box(0.02, 0.26, 0.02), trim);
        string.position.set(s * 0.1, 1.24, 0.45);
        V.add(string);
        const pocket = new THREE.Mesh(box(0.22, 0.14, 0.02), this.mat(0xd9b79b));
        pocket.position.set(s * 0.2, 0.78, 0.43);
        V.add(pocket);
      }
      // hood ears
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(cone(0.13, 0.26, 6), outfit);
        ear.position.set(s * 0.38, 1.62, -0.22);
        ear.rotation.z = s * 0.4;
        V.add(ear);
      }
    } else if (kind === 'ninja') {
      const wrap = new THREE.Mesh(cyl(0.5, 0.52, 0.62, 16), this.mat(0x41435c));
      wrap.position.y = 0.94;
      V.add(wrap);
      const belt = new THREE.Mesh(torus(0.53, 0.05, 24, 6), this.mat(0xe2c27a));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.82;
      V.add(belt);
      const neck = new THREE.Mesh(torus(0.3, 0.07, 20, 7), this.mat(0x5a5d7a));
      neck.rotation.x = Math.PI / 2;
      neck.position.y = 1.42;
      V.add(neck);
      for (const s of [-1, 1]) {
        const band = new THREE.Mesh(cyl(0.14, 0.14, 0.12, 10, true), trim);
        band.position.set(s * 0.5, 1.0, 0);
        V.add(band);
      }
      const emblem = new THREE.Mesh(sphere(), this.mat(0xe2c27a));
      emblem.scale.set(0.07, 0.07, 0.02);
      emblem.position.set(0, 1.1, 0.5);
      V.add(emblem);
    }

    // socks / shoes for everything but default
    if (kind !== 'hoodie') {
      for (const s of [-1, 1]) {
        const sock = new THREE.Mesh(cyl(0.17, 0.18, 0.13, 12), trim);
        sock.position.set(s * 0.19, 0.24, 0.02);
        V.add(sock);
      }
    }
  }

  // -------------------------------------------------------------------------
  // public animation API
  // -------------------------------------------------------------------------
  setMood(mood, hold = 0) {
    this.mood = mood;
    this.moodHold = hold;
  }

  setBaseMood(mood) {
    this.baseMood = mood;
    if (this.moodHold <= 0) this.mood = mood;
  }

  playAttack(kind = 'punch') {
    this.attackAnim = { kind, t: 0, dur: kind === 'kick' ? 0.52 : 0.4 };
    this.setMood('determined', 0.45);
  }

  playCast(style = 'raise', duration = 1.2) {
    this.castAnim = { style, t: 0, dur: duration };
    this.setMood('cast', duration);
  }

  playHurt() {
    this.hurtTimer = 0.42;
    this.setMood('hurt', 0.55);
  }

  playKO() {
    this.koPose = true;
    this.koT = 0;
    this.castAnim = null;
    this.attackAnim = null;
    this.setMood('ko');
  }

  playVictory() {
    this.victoryPose = true;
    this.victoryT = 0;
    this.koPose = false;
    this.visual.rotation.x = 0;
    this.setMood('happy');
  }

  resetPose() {
    this.attackAnim = null;
    this.castAnim = null;
    this.hurtTimer = 0;
    this.koPose = false;
    this.koT = 0;
    this.victoryPose = false;
    this.victoryT = 0;
    this.visual.rotation.set(0, 0, 0);
    this.visual.position.y = 0;
    this.visual.scale.set(1, 1, 1);
    this.spinAngle = 0;
    if (this.foxTail) this.foxTail.rotation.x = -0.7;
    this.setMood(this.baseMood);
  }

  setPowerAura(on) {
    if (on === this.auraOn) return;
    this.auraOn = on;
    if (on) {
      if (!this.auraGroup) {
        const color = this.power.color;
        const group = new THREE.Group();
        const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 32), new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        ring1.rotation.x = -Math.PI / 2;
        ring1.position.y = 0.04;
        group.add(ring1);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTexture(color), color, transparent: true,
          blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
        }));
        glow.scale.set(3.0, 3.0, 1);
        glow.position.y = 1.1;
        group.add(glow);
        this.auraGroup = group;
        this.auraRing = ring1;
        this.auraGlow = glow;
        this.visual.add(group);
        this.faceParts.push(glow);
      }
      this.auraGroup.visible = true;
    } else if (this.auraGroup) {
      this.auraGroup.visible = false;
    }
  }

  // -------------------------------------------------------------------------
  // per-frame animation
  // -------------------------------------------------------------------------
  update(dt, lookTarget = null) {
    this.time += dt;
    const t = this.time;
    const m = this.motion;
    const speed = clamp(m.speed, 0, 1.6);
    const motionAmt = clamp(speed, 0, 1);

    if (this.moodHold > 0) {
      this.moodHold -= dt;
      if (this.moodHold <= 0) this.mood = this.baseMood;
    }

    if (this.attackAnim) {
      this.attackAnim.t += dt / this.attackAnim.dur;
      if (this.attackAnim.t >= 1) this.attackAnim = null;
    }
    if (this.castAnim) {
      this.castAnim.t += dt / this.castAnim.dur;
      if (this.castAnim.t >= 1) this.castAnim = null;
    }
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    if (this.koPose) this.koT += dt;
    if (this.victoryPose) this.victoryT += dt;
    if (this.flipT > 0) {
      this.flipT -= dt;
    }
    if (!m.grounded && this._wasGrounded) {
      this.landBounce = Math.max(this.landBounce, 0.06);
    }
    if (m.grounded && !this._wasGrounded) {
      this.landBounce = 0.22;
    }
    this._wasGrounded = m.grounded;
    this.landBounce = Math.max(0, this.landBounce - dt);
    this.earFlickTimer -= dt;
    if (this.earFlickTimer <= 0) {
      this.earFlick = 0.42;
      this.earFlickTimer = 1.8 + Math.random() * 3.4;
    }
    this.earFlick = Math.max(0, this.earFlick - dt);
    if (this.idleHop > 0) this.idleHop = Math.max(0, this.idleHop - dt);
    if (m.grounded && motionAmt < 0.05 && !this.koPose && !this.victoryPose && !this.attackAnim && !this.castAnim) {
      this.idleHopT -= dt;
      if (this.idleHopT <= 0) {
        this.idleHop = 0.5;
        this.idleHopT = 3 + Math.random() * 5;
      }
    }

    // --- target pose -------------------------------------------------------
    const T = {
      armLx: 0.02 + Math.sin(t * 1.6) * 0.05, armLz: -0.08 + Math.sin(t * 1.8) * 0.04,
      armRx: 0.02 - Math.sin(t * 1.6 + 0.7) * 0.05, armRz: 0.08 - Math.sin(t * 1.8 + 0.5) * 0.04,
      legLx: 0, legRx: 0, legLz: 0, legRz: 0,
      bodyY: Math.sin(t * 2.1) * 0.018,
      bodyX: Math.sin(t * 0.9) * 0.01, bodyZ: Math.sin(t * 1.05) * 0.01, bodyRotY: Math.sin(t * 0.72) * 0.035,
      headX: Math.sin(t * 1.3) * 0.025, headY: 0, headZ: Math.sin(t * 1.1) * 0.03,
      visualX: Math.sin(t * 0.8) * 0.014, visualY: 0,
      scaleY: 1 + Math.sin(t * 2.1) * 0.012, scaleXZ: 1 - Math.sin(t * 2.1) * 0.006,
    };
    if (this.idleHop > 0) {
      const p = 1 - this.idleHop / 0.5;
      T.visualY += Math.sin(p * Math.PI) * 0.14;
      T.scaleY *= 1 + Math.sin(p * Math.PI * 2) * 0.045;
      T.armLz -= Math.sin(p * Math.PI) * 0.22;
      T.armRz += Math.sin(p * Math.PI) * 0.22;
    }
    if (this.landBounce > 0) {
      const b = Math.sin((this.landBounce / 0.22) * Math.PI);
      T.scaleY *= 1 - b * 0.13;
      T.scaleXZ *= 1 + b * 0.08;
      T.visualY -= b * 0.025;
    }

    if (!m.grounded) {
      const rising = m.vy > 0;
      T.legLx = rising ? -0.5 : 0.3;
      T.legRx = rising ? 0.25 : -0.4;
      T.armLz = -1.2;
      T.armRz = 1.2;
      T.armLx = -0.4;
      T.armRx = -0.4;
      T.visualY = 0;
      T.scaleY = rising ? 1.05 : 0.97;
    } else if (motionAmt > 0.05) {
      const phase = t * 12;
      T.legLx = Math.sin(phase) * 0.78 * motionAmt;
      T.legRx = -Math.sin(phase) * 0.78 * motionAmt;
      T.armLx = -Math.sin(phase) * 0.62 * motionAmt;
      T.armRx = Math.sin(phase) * 0.62 * motionAmt;
      T.armLz = -0.15;
      T.armRz = 0.15;
      T.bodyX = -0.15 * motionAmt;
      T.bodyRotY = Math.sin(phase) * 0.1 * motionAmt;
      T.visualX = Math.sin(phase) * 0.035 * motionAmt;
      T.visualY = Math.abs(Math.sin(phase)) * 0.06;
      T.headX = -0.06 - Math.abs(Math.sin(phase)) * 0.03;
      T.headZ = Math.sin(phase) * 0.05 * motionAmt;
      T.bodyY = Math.abs(Math.sin(phase * 2)) * 0.035;
    }

    if (m.water) {
      T.legLx = Math.sin(t * 7) * 0.3;
      T.legRx = -Math.sin(t * 7) * 0.3;
    }

    if (m.dash > 0) {
      T.bodyX = -0.42;
      T.armLx = 0.9;
      T.armRx = 0.9;
      T.armLz = -0.9;
      T.armRz = 0.9;
      T.legLx = 0.5;
      T.legRx = -0.5;
    }

    if (this.flipT > 0) {
      const p = 1 - this.flipT / 0.6;
      this.visual.rotation.x = -p * Math.PI * 2;
    }

    // attack
    if (this.attackAnim) {
      const a = this.attackAnim;
      const p = clamp(a.t, 0, 1);
      const punch = Math.sin(Math.min(1, p * 1.6) * Math.PI);
      if (a.kind === 'punch') {
        T.armRx = -1.85 * punch;
        T.armRz = 0.25;
        T.armLx = 0.5 * punch;
        T.armLz = -0.3;
        T.bodyRotY = -0.45 * punch;
        T.bodyX = -0.1 * punch;
        T.headX = -0.08 * punch;
      } else if (a.kind === 'hook') {
        T.armLx = -1.55 * punch;
        T.armLz = -0.55;
        T.armRx = 0.4 * punch;
        T.bodyRotY = 0.65 * punch;
        T.bodyX = -0.08 * punch;
      } else if (a.kind === 'kick') {
        const spin = Math.min(1, p * 1.25);
        this.visual.rotation.y = spin * Math.PI * 2;
        T.legRx = -1.4 * punch;
        T.legRz = 0.2;
        T.armLz = -1.4;
        T.armRz = 1.4;
        T.visualY = Math.sin(p * Math.PI) * 0.35;
        T.bodyZ = 0.25 * punch;
      }
    } else if (!this.castAnim && !this.koPose && !this.victoryPose) {
      this.visual.rotation.y = damp(this.visual.rotation.y, 0, 12, dt);
    }

    if (this.hurtTimer > 0) {
      T.visualX = -0.28;
      T.headX = -0.35;
      T.armLz = -0.9;
      T.armRz = 0.9;
      T.armLx = 0.3;
      T.armRx = 0.3;
      T.legLx = -0.2;
      T.legRx = 0.25;
    }

    // cast styles
    if (this.castAnim) {
      const a = this.castAnim;
      const p = clamp(a.t, 0, 1);
      const ease = Math.sin(Math.min(1, p * 1.35) * Math.PI);
      T.armLz = -0.1; T.armRz = 0.1;
      T.armLx = 0; T.armRx = 0;
      if (a.style === 'forward') {
        T.armLx = -1.5 * ease;
        T.armRx = -1.5 * ease;
        T.armLz = -0.35;
        T.armRz = 0.35;
        T.bodyX = -0.12 * ease;
        T.headX = -0.1 * ease;
        T.visualY = Math.sin(t * 20) * 0.01;
      } else if (a.style === 'raise') {
        T.armLz = -2.1 * ease;
        T.armRz = 2.1 * ease;
        T.armLx = -0.5 * ease;
        T.armRx = -0.5 * ease;
        T.headX = 0.28 * ease;
        T.bodyY = Math.sin(p * Math.PI) * 0.18;
        T.visualY = Math.sin(p * Math.PI) * 0.1;
      } else if (a.style === 'spin') {
        T.armLz = -1.6 * ease;
        T.armRz = 1.6 * ease;
        this.visual.rotation.y = p * Math.PI * 4;
        T.armLx = -0.6 * ease;
        T.armRx = -0.6 * ease;
        T.visualY = Math.sin(p * Math.PI) * 0.2;
      } else if (a.style === 'stomp') {
        T.legRx = -1.2 * Math.sin(p * Math.PI * 1.5);
        T.bodyX = 0.12;
        T.armLz = -0.8;
        T.armRz = 0.8;
        T.armLx = -0.4;
        T.armRx = -0.4;
      } else if (a.style === 'pray') {
        T.armLx = -1.15 * ease;
        T.armRx = -1.15 * ease;
        T.armLz = 0.65 * ease;
        T.armRz = -0.65 * ease;
        T.headX = 0.22 * ease;
        T.bodyY = Math.sin(p * Math.PI) * 0.06;
      } else if (a.style === 'vanish') {
        T.armLz = -1.7 * ease;
        T.armRz = 1.7 * ease;
        T.bodyX = -0.2 * ease;
        T.visualY = Math.sin(p * Math.PI) * 0.15;
      } else if (a.style === 'dance') {
        T.armLz = -1.8 + Math.sin(p * 18) * 0.5;
        T.armRz = 1.8 - Math.sin(p * 18) * 0.5;
        T.legLx = Math.sin(p * 18) * 0.3;
        T.legRx = -Math.sin(p * 18) * 0.3;
        T.visualY = Math.abs(Math.sin(p * 18)) * 0.12;
        T.bodyRotY = Math.sin(p * 9) * 0.2;
      }
      if (!this.attackAnim) this.visual.rotation.y = damp(this.visual.rotation.y, 0, 6, dt);
    }

    // KO
    if (this.koPose) {
      const fall = Math.min(1, this.koT / 0.55);
      T.visualX = 0;
      this.visual.rotation.x = damp(this.visual.rotation.x, -Math.PI / 2, 8, dt);
      this.visual.position.y = damp(this.visual.position.y, 0.05, 8, dt);
      T.armLz = -1.4;
      T.armRz = 1.4;
      T.legLx = 0.15;
      T.legRx = -0.15;
      T.headX = -0.2;
      if (fall >= 1) {
        this.visual.position.y = 0.05 + Math.sin(t * 6) * 0.02;
      }
    } else if (!this.victoryPose) {
      this.visual.rotation.x = damp(this.visual.rotation.x, 0, 10, dt);
    }

    // victory
    if (this.victoryPose) {
      const hop = Math.abs(Math.sin(this.victoryT * 5.2));
      T.visualY = hop * 0.32;
      T.armLz = -2.4;
      T.armRz = 2.4;
      T.armLx = -0.3;
      T.armRx = -0.3;
      T.legLx = -0.2 - hop * 0.2;
      T.legRx = 0.2 + hop * 0.2;
      T.headX = 0.08;
      T.bodyRotY = Math.sin(this.victoryT * 2.6) * 0.15;
      T.scaleY = 1 + hop * 0.04;
    }

    // apply smooth pose
    const k = this.attackAnim ? 26 : 13;
    const armL = this.armGroups[0];
    const armR = this.armGroups[1];
    const legL = this.legGroups[0];
    const legR = this.legGroups[1];
    armL.rotation.x = damp(armL.rotation.x, T.armLx, k, dt);
    armR.rotation.x = damp(armR.rotation.x, T.armRx, k, dt);
    armL.rotation.z = damp(armL.rotation.z, T.armLz, k, dt);
    armR.rotation.z = damp(armR.rotation.z, T.armRz, k, dt);
    legL.rotation.x = damp(legL.rotation.x, T.legLx, k, dt);
    legR.rotation.x = damp(legR.rotation.x, T.legRx, k, dt);
    legL.rotation.z = damp(legL.rotation.z, T.legLz, 10, dt);
    legR.rotation.z = damp(legR.rotation.z, T.legRz, 10, dt);
    this.visual.position.x = damp(this.visual.position.x, T.visualX, 12, dt);
    if (!this.koPose && !this.victoryPose) {
      this.visual.position.y = damp(this.visual.position.y, T.visualY + T.bodyY, 16, dt);
    }
    this.visual.rotation.z = damp(this.visual.rotation.z, T.bodyZ, 8, dt);
    if (!this.attackAnim && !this.castAnim) {
      this.visual.rotation.x = damp(this.visual.rotation.x, T.bodyX, 10, dt);
    }
    if (!this.attackAnim && !this.castAnim) {
      this.body.rotation.y = damp(this.body.rotation.y, T.bodyRotY, 10, dt);
      this.body.rotation.z = damp(this.body.rotation.z, T.bodyZ, 10, dt);
    } else {
      this.body.rotation.y = damp(this.body.rotation.y, T.bodyRotY, 20, dt);
      this.body.rotation.z = damp(this.body.rotation.z, T.bodyZ * 0.5, 12, dt);
    }
    if (!this.attackAnim && !this.castAnim) {
      this.body.scale.y = damp(this.body.scale.y, 0.52 * T.scaleY, 10, dt);
      this.body.scale.x = damp(this.body.scale.x, 0.5 * T.scaleXZ, 10, dt);
      this.body.scale.z = damp(this.body.scale.z, 0.44 * T.scaleXZ, 10, dt);
    }
    this.body.position.y = 0.98 + (this.koPose ? 0 : Math.sin(t * 2.1) * 0.008);

    // head look
    const head = this.headGroup;
    let lookYaw = 0;
    let lookPitch = 0;
    if (lookTarget && !this.koPose) {
      const hp = new THREE.Vector3();
      head.getWorldPosition(hp);
      const dir = new THREE.Vector3().subVectors(lookTarget, hp);
      const q = new THREE.Quaternion();
      this.group.getWorldQuaternion(q);
      dir.applyQuaternion(q.invert());
      lookYaw = Math.atan2(dir.x, dir.z);
      lookPitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    } else if (!this.koPose) {
      lookYaw = Math.sin(t * 0.37) * 0.3;
      lookPitch = Math.sin(t * 0.23 + 1) * 0.08;
    }
    const expr = EXPR[this.mood] || EXPR.neutral;
    const yawClamp = clamp(lookYaw, -0.6, 0.6) * expr.look;
    const pitchClamp = clamp(lookPitch, -0.4, 0.4) * expr.look;
    if (!this.koPose && !this.victoryPose) {
      head.rotation.y = damp(head.rotation.y, yawClamp, 8, dt);
      head.rotation.x = damp(head.rotation.x, pitchClamp * 0.55 + T.headX, 8, dt);
      head.rotation.z = damp(head.rotation.z, T.headZ + expr.tilt, 7, dt);
    } else {
      head.rotation.y = damp(head.rotation.y, 0, 5, dt);
      head.rotation.x = damp(head.rotation.x, this.koPose ? -0.35 : 0.1, 5, dt);
      head.rotation.z = damp(head.rotation.z, this.koPose ? 0.25 : 0, 5, dt);
    }

    // iris look
    const ix = clamp(lookYaw, -0.5, 0.5) * 0.055 * expr.look;
    const iy = clamp(lookPitch, -0.5, 0.5) * 0.045 * expr.look;
    for (const iris of this.irises) {
      iris.position.x = damp(iris.position.x, ix, 10, dt);
      iris.position.y = damp(iris.position.y, iy, 10, dt);
    }

    // face expression
    this._updateFace(dt, expr, t);

    // ears
    const twitch = Math.sin(t * 2.4) * 0.05;
    const flick = this.earFlick > 0 ? Math.sin(this.earFlick * 46) * 0.32 : 0;
    for (const e of this.earGroups) {
      if (e.kind === 'bunny') {
        e.g.rotation.x = -0.08 + Math.sin(t * 2.2 + e.side) * 0.05 + motionAmt * 0.1 + flick * 0.5;
        e.g.rotation.z = e.side * 0.18 + Math.sin(t * 1.8 + e.side) * 0.05 + flick * e.side * 0.6;
        if (m.vy < -3) e.g.rotation.x = 0.38;
      } else if (e.kind === 'cat' || e.kind === 'fox') {
        e.g.rotation.z = e.side * 0.2 + twitch * e.side + flick * e.side * 0.8;
        e.g.rotation.x = Math.sin(t * 1.6 + e.side) * 0.04 + flick * 0.5;
      } else if (e.kind === 'mouse') {
        const wiggle = Math.sin(t * 1.4 + e.side) * 0.06 + flick * 0.7;
        e.g.rotation.z = e.side * (0.12 + wiggle);
        e.g.rotation.x = Math.sin(t * 2.1 + e.side) * 0.05;
      } else if (e.kind === 'dog') {
        e.g.rotation.z = e.side * (0.55 + Math.sin(t * 5 + e.side) * 0.07 * (1 + motionAmt) + flick * 0.5);
        e.g.rotation.x = Math.sin(t * 4 + e.side) * 0.09 * (0.4 + motionAmt) + flick * 0.4;
      } else if (e.kind === 'bear') {
        e.g.rotation.z = twitch * e.side * 0.4 + flick * e.side * 0.5;
      } else if (e.kind === 'horns') {
        e.g.rotation.z = e.side * -0.45;
      }
    }
    if (this.foxTail) {
      this.foxTail.rotation.z = Math.sin(t * 2.2) * 0.14 + motionAmt * Math.sin(t * 8) * 0.1;
      this.foxTail.rotation.x = -0.7 + Math.sin(t * 1.7) * 0.05;
    }
    if (this.tailGroups) {
      for (let i = 0; i < this.tailGroups.length; i++) {
        const p = this.tailGroups[i];
        p.rotation.x = Math.sin(t * 2 + i) * 0.07 + motionAmt * 0.15;
        p.rotation.z = (i === 0 ? -1 : 1) * (0.04 + Math.sin(t * 1.8 + i) * 0.05);
      }
    }
    if (this.ahoge) {
      this.ahoge.rotation.z = Math.sin(t * 2.5) * 0.12 + motionAmt * 0.15;
      this.ahoge.rotation.x = Math.sin(t * 1.8) * 0.05;
    }
    if (this.ribbons) {
      this.ribbons.forEach((r, i) => {
        r.rotation.x = 0.2 + Math.sin(t * 3 + i) * 0.15 + motionAmt * 0.3;
      });
    }
    if (this.bowPivot) {
      this.bowPivot.rotation.z = -0.35 + Math.sin(t * 2.5) * 0.05 + motionAmt * 0.08;
      this.bowPivot.rotation.x = Math.sin(t * 2.1) * 0.04;
    }
    if (this.scarfPivot) {
      this.scarfPivot.rotation.x = -0.15 - motionAmt * 0.5 + Math.sin(t * 3) * 0.05;
      this.scarfPivot.rotation.z = Math.sin(t * 2.2) * 0.08;
    }
    if (this.capePivot) {
      this.capePivot.rotation.x = -0.12 - motionAmt * 0.55 + Math.sin(t * 2.8) * 0.03;
      this.capePivot.rotation.z = Math.sin(t * 2.1) * 0.03;
      if (this.capeMesh) {
        const pos = this.capeMesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const bx = this.capeBase[i * 3];
          const by = this.capeBase[i * 3 + 1];
          const t2 = (0.85 - by) / 1.7;
          pos.setZ(i, -Math.sin(t2 * Math.PI * 0.5) * 0.05 + Math.sin(t * 3.2 + t2 * 5 + bx * 2) * 0.03 * t2);
          pos.setX(i, bx + Math.sin(t * 2.4 + by * 3) * 0.02 * t2);
        }
        pos.needsUpdate = true;
      }
    }
    if (this.wings) {
      for (const w of this.wings) {
        const flap = Math.sin(t * 2.4 + (w.side > 0 ? 0.3 : 0)) * 0.12;
        const k2 = this.config.back === 'angelwings' ? 1 : 0.6;
        w.pivot.rotation.z = w.side * (0.15 + flap * k2) + (m.vy > 2 ? w.side * 0.35 : 0);
        w.pivot.rotation.y = w.side * Math.sin(t * 1.4) * 0.05;
      }
    }
    if (this.halo) {
      this.halo.rotation.z += dt * 0.6;
      this.halo.position.y = 0.96 + Math.sin(t * 1.8) * 0.03;
    }
    if (this.auraOn && this.auraGroup) {
      this.auraGroup.visible = true;
      const pulse = 0.5 + Math.sin(t * 6) * 0.18;
      this.auraRing.scale.setScalar(1 + Math.sin(t * 3.4) * 0.12);
      this.auraRing.material.opacity = pulse;
      this.auraGlow.material.opacity = 0.28 + Math.sin(t * 4) * 0.12;
    }

    if (this.flipT <= 0 && !this.attackAnim && !this.koPose) {
      this.visual.rotation.x = damp(this.visual.rotation.x, 0, 12, dt);
    }
    if (!this.attackAnim && !this.castAnim) {
      this.visual.rotation.y = damp(this.visual.rotation.y, 0, 10, dt);
    }
  }

  _updateFace(dt, expr, t) {
    // blink
    if (expr.eye === 'normal' || expr.eye === 'smug') {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blink = Math.max(0.06, this.blink - dt * 14);
        if (this.blink <= 0.07) {
          this.blinkTimer = 2 + Math.random() * 3.8;
        }
      } else {
        this.blink = Math.min(1, this.blink + dt * 9);
      }
    } else {
      this.blink = 1;
    }
    const eyeScaleY = expr.open * this.blink;
    for (let i = 0; i < 2; i++) {
      const g = this.eyeGroups[i];
      const st = this.eyeStates[i];
      let showState = false;
      let state = 'happy';
      if (expr.eye === 'happy') { showState = true; state = 'happy'; }
      else if (expr.eye === 'x') { showState = true; state = 'x'; }
      else if (expr.eye === 'spiral') { showState = true; state = 'spiral'; }
      else if (expr.eye === 'wink') {
        showState = i === 0;
        state = 'happy';
      }
      if (showState) {
        st.material.map = eyeStateTexture(state);
        st.material.opacity = 1;
        g.visible = false;
      } else {
        st.material.opacity = 0;
        g.visible = true;
        g.scale.y = damp(g.scale.y, eyeScaleY, 20, dt);
        g.scale.x = damp(g.scale.x, 1, 12, dt);
        if (expr.eye === 'smug') {
          g.scale.y = damp(g.scale.y, i === 0 ? 0.62 : 0.9, 12, dt);
          g.rotation.z = damp(g.rotation.z, i === 0 ? -0.1 : 0.06, 12, dt);
        } else if (expr.eye === 'angry' || expr.eye === 'determined') {
          g.rotation.z = damp(g.rotation.z, i === 0 ? 0.12 : -0.12, 12, dt);
        } else {
          g.rotation.z = damp(g.rotation.z, 0, 12, dt);
        }
      }
    }

    // brows
    const browTarget = expr.brow;
    for (let i = 0; i < 2; i++) {
      const b = this.brows[i];
      const side = i === 0 ? -1 : 1;
      b.position.y = damp(b.position.y, 0.34 + expr.browY, 12, dt);
      b.rotation.z = damp(b.rotation.z, Math.PI / 2 + side * (0.1 + browTarget * 0.42), 12, dt);
      b.material.opacity = 1;
      b.visible = expr.eye !== 'happy' && expr.eye !== 'wink';
    }

    // mouth
    if (this._mouthKind !== expr.mouth) {
      this._mouthKind = expr.mouth;
      this.mouth.material.map = mouthTexture(expr.mouth);
      this.mouth.material.needsUpdate = true;
    }
    const ms = expr.mouthScale;
    this.mouth.scale.x = damp(this.mouth.scale.x, 0.33 * ms, 12, dt);
    this.mouth.scale.y = damp(this.mouth.scale.y, 0.245 * ms, 12, dt);

    // blush
    const bl = expr.blush;
    for (const b of this.blushes) this._blushMat = b.material;
    if (this._blushMat) this._blushMat.opacity = damp(this._blushMat.opacity, bl, 8, dt);

    // body squash from hurt
    if (this.hurtTimer > 0) {
      this.visual.scale.x = damp(this.visual.scale.x, 1.08, 18, dt);
      this.visual.scale.y = damp(this.visual.scale.y, 0.94, 18, dt);
    } else {
      this.visual.scale.x = damp(this.visual.scale.x, 1, 8, dt);
      this.visual.scale.y = damp(this.visual.scale.y, 1, 8, dt);
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of this.materials) {
      if (m.map && m.userData?.ownMap) m.map.dispose();
      m.dispose();
    }
    this.materials.length = 0;
  }
}
