import * as THREE from 'three';
import { Effects } from './effects.js';
import {
  LANE_COLORS, LANE_GLOWS, makeNebulaTexture, makeGlowTexture, makeStarTexture,
} from './textures.js';

export const LANE_COUNT = 5;
export const LANE_WIDTH = 1.68;
export const LANE_W = LANE_WIDTH * LANE_COUNT;
export const LANE_HALF = LANE_W / 2;
export const NOTE_Y = 0.95;
export const LANE_FRONT = 2.0;
export const LANE_BACK = -20.0;
export const LANE_LEN = LANE_FRONT - LANE_BACK;
export const LANE_CENTER_Z = (LANE_FRONT + LANE_BACK) / 2;

export const LANE_X = Array.from({ length: LANE_COUNT }, (_, i) => (i - 2) * LANE_WIDTH);

const MENU_POSE = { pos: new THREE.Vector3(0, 10.8, 16.4), look: new THREE.Vector3(0, 1.3, -5.4), fov: 46 };
const PLAY_POSE = { pos: new THREE.Vector3(0, 7.25, 10.8), look: new THREE.Vector3(0, 0.4, -4.8), fov: 40 };
const INTRO_POSE = { pos: new THREE.Vector3(0, 19.5, 29), look: new THREE.Vector3(0, 2.8, -11), fov: 58 };
const FAIL_POSE = { pos: new THREE.Vector3(0, 13.8, 23.5), look: new THREE.Vector3(0, 1.3, -7.0), fov: 52 };

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uDrift;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.12 + aPhase * 9.0) * uDrift;
    p.x += cos(uTime * 0.09 + aPhase * 7.0) * uDrift * 0.6;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (90.0 / max(7.0, -mv.z));
    vColor = aColor;
    vTwinkle = 0.55 + 0.45 * sin(uTime * (0.5 + aPhase * 0.9) + aPhase * 31.0);
  }
`;
const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a;
    if (a < 0.006) discard;
    gl_FragColor = vec4(vColor * (1.0 + a * 0.5), a * vTwinkle);
  }
`;

const LANE_STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPulse;
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vFade;
  void main() {
    vec3 p = position;
    p.z = mod(p.z + uTime * aSpeed + 20.0, 22.0) - 20.0;
    p.x += sin(uTime * 0.4 + aPhase * 12.0) * 0.10;
    p.y += sin(uTime * 0.55 + aPhase * 17.0) * 0.05;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (80.0 / max(1.6, -mv.z));
    vColor = aColor;
    vTwinkle = (0.42 + 0.58 * pow(0.5 + 0.5 * sin(uTime * (1.0 + aPhase * 1.6) + aPhase * 33.0), 1.5)) * (0.78 + uPulse * 0.45);
    vFade = smoothstep(-20.8, -17.0, p.z) * (1.0 - smoothstep(0.4, 2.1, p.z));
  }
`;
const LANE_STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vFade;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.0, d);
    a = pow(a, 1.7);
    if (a < 0.008) discard;
    gl_FragColor = vec4(vColor + vec3(0.2) * smoothstep(0.14, 0.0, d), a * vTwinkle * vFade);
  }
`;

const LANE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  varying vec2 vUv;
  void main() {
    float side = smoothstep(0.0, 0.055, vUv.x) * smoothstep(1.0, 0.945, vUv.x);
    float depthFade = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
    float mask = side * depthFade;
    float scan = pow(max(0.0, sin((vUv.y * 42.0 - uTime * 2.2) * 6.2831853)), 18.0);
    float sweep = pow(max(0.0, sin((vUv.y * 3.0 - uTime * 0.32) * 6.2831853)), 8.0);
    float grain = fract(sin(dot(floor(vUv * vec2(90.0, 160.0)), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 col = vec3(0.006, 0.011, 0.023);
    col += vec3(0.018, 0.055, 0.11) * sweep;
    col += vec3(0.32, 0.72, 1.0) * scan * 0.045 * (0.55 + uPulse);
    col += vec3(0.02, 0.04, 0.08) * grain * 0.35;
    float alpha = 0.76 * mask + scan * 0.05 * mask * (0.6 + uPulse);
    gl_FragColor = vec4(col, alpha);
  }
`;

const EDGE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const EDGE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uColor;
  uniform float uGlow;
  varying vec2 vUv;
  void main() {
    float across = smoothstep(0.5, 0.0, abs(vUv.x - 0.5) * 2.0);
    float along = vUv.y;
    float units = along * 22.0;
    float pulse = pow(max(0.0, sin((units * 0.55 - uTime * 1.8) * 6.2831853)), 14.0);
    float dashes = smoothstep(0.58, 0.5, abs(fract(units / 1.1) - 0.5));
    float fade = smoothstep(0.0, 0.04, along) * smoothstep(1.0, 0.92, along);
    float a;
    vec3 col;
    if (uGlow > 0.5) {
      float g = pow(across, 2.4);
      a = g * (0.13 + pulse * 0.10 + uPulse * 0.08) * (0.35 + 0.65 * fade);
      col = uColor;
    } else {
      a = across * (0.62 + pulse * 0.85 + dashes * 0.26) * (0.62 + uPulse * 0.38) * (0.22 + 0.78 * fade);
      col = mix(uColor, vec3(1.0), 0.48 + pulse * 0.45);
    }
    gl_FragColor = vec4(col, a);
  }
`;

const JUDGE_LINE_FRAG = /* glsl */ `
  uniform float uPulse;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float core = smoothstep(0.5, 0.0, abs(vUv.y - 0.5) * 2.0);
    core = pow(core, 2.2);
    float ends = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
    float a = (core * 0.95 + 0.10) * ends * (0.72 + uPulse * 0.35);
    vec3 col = mix(uColor, vec3(1.0), core * 0.82);
    gl_FragColor = vec4(col, a);
  }
`;

const JUDGE_GLOW_FRAG = /* glsl */ `
  uniform float uPulse;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float dx = abs(vUv.x - 0.5) * 2.0;
    float dy = abs(vUv.y - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - dx), 2.2) * pow(max(0.0, 1.0 - dy), 3.2);
    gl_FragColor = vec4(uColor, a * (0.35 + uPulse * 0.22));
  }
`;

export class AstralScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050c);
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 260);
    this.camPos = MENU_POSE.pos.clone();
    this.camLook = MENU_POSE.look.clone();
    this.camFov = MENU_POSE.fov;
    this.mode = 'menu';
    this.time = 0;
    this.pulse = 0;
    this.intro = 0;
    this.fail = 0;
    this.accent = new THREE.Color('#4fc3ff');
    this._lookTmp = new THREE.Vector3();
    this._lookCurrent = new THREE.Vector3().copy(this.camLook);

    this.receptorPulse = [0, 0, 0, 0, 0];
    this.shake = 0;

    this._buildBackground();
    this._buildLane();
    this._buildReceptors();
    this._buildGate();
    this.effects = new Effects(this.scene, this.camera);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._applyCamera(0, true);
  }

  /* ── background ────────────────────────────────────────────────── */
  _buildBackground() {
    const scene = this.scene;

    // Nebula clouds.
    const tints = ['#4b3cff', '#1b7dff', '#7a3cff', '#1fb6d8', '#ff4fa8'];
    const nebulaPos = [
      [-28, 22, -70, 90], [30, 14, -78, 100], [2, 34, -82, 95], [-46, 2, -68, 72], [46, -4, -72, 76],
    ];
    tints.forEach((tint, i) => {
      const mat = new THREE.SpriteMaterial({
        map: makeNebulaTexture(i + 2, tint), blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, opacity: 0.9,
      });
      const s = new THREE.Sprite(mat);
      s.position.set(nebulaPos[i][0], nebulaPos[i][1], nebulaPos[i][2]);
      s.scale.setScalar(nebulaPos[i][3]);
      s.renderOrder = -8;
      scene.add(s);
    });

    // Bright core glow behind the horizon.
    const coreTex = makeGlowTexture('#6f8cff');
    const core = new THREE.Sprite(new THREE.SpriteMaterial({
      map: coreTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55,
    }));
    core.position.set(0, 5, -55);
    core.scale.set(70, 46, 1);
    core.renderOrder = -7;
    scene.add(core);

    // Astral planet + rings on the right.
    const planet = new THREE.Group();
    planet.position.set(15.5, 13.0, -42);
    const planetMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          float bands = 0.5 + 0.5 * sin(vPos.y * 2.4 + sin(vPos.x * 1.7 + uTime * 0.05) * 0.8);
          float swirl = 0.5 + 0.5 * sin(vPos.x * 3.1 - vPos.z * 2.3 + vPos.y * 1.3);
          vec3 deep = vec3(0.035, 0.05, 0.18);
          vec3 mid = vec3(0.16, 0.18, 0.62);
          vec3 glow = vec3(0.36, 0.72, 1.0);
          vec3 col = mix(deep, mid, bands * 0.75 + swirl * 0.25);
          float rim = pow(1.0 - abs(vNormal.z), 2.6);
          col += glow * rim * 0.8;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.planetMat = planetMat;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(4.6, 64, 40), planetMat);
    planet.add(sphere);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture('#5f79ff'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5,
    }));
    halo.scale.setScalar(20);
    halo.position.z = -0.5;
    planet.add(halo);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0xa7b8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(7.4, 0.07, 8, 160), ringMat1);
    ring1.rotation.set(1.22, 0.1, -0.36);
    planet.add(ring1);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.025, 6, 160), ringMat1.clone());
    ring2.material.opacity = 0.35;
    ring2.rotation.set(1.3, -0.15, -0.3);
    planet.add(ring2);
    scene.add(planet);
    this.planet = planet;

    // Distant orbit rings, upper left.
    const leftRing = new THREE.Mesh(
      new THREE.TorusGeometry(10.5, 0.05, 6, 180),
      new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    leftRing.position.set(-22, 15, -58);
    leftRing.rotation.set(1.15, 0.4, 0.25);
    scene.add(leftRing);
    this.leftRing = leftRing;

    // Background stars.
    const N = 1600;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const phase = new Float32Array(N);
    const palette = [
      [1.0, 1.0, 1.0], [0.72, 0.94, 1.0], [0.66, 0.78, 1.0], [0.86, 0.74, 1.0], [1.0, 0.78, 0.92],
    ];
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 150;
      pos[i * 3 + 1] = -18 + Math.random() * 90;
      pos[i * 3 + 2] = -92 + Math.random() * 70;
      const c = palette[Math.floor(Math.random() * palette.length)];
      const b = 0.45 + Math.random() * 0.55;
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
      size[i] = 0.9 + Math.pow(Math.random(), 3) * 4.2;
      phase[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.bgStarMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }, uDrift: { value: 0.6 },
      },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.bgStars = new THREE.Points(geo, this.bgStarMat);
    this.bgStars.frustumCulled = false;
    this.bgStars.renderOrder = -9;
    scene.add(this.bgStars);

    // Floating foreground motes.
    const M = 150;
    const mPos = new Float32Array(M * 3);
    const mCol = new Float32Array(M * 3);
    const mSize = new Float32Array(M);
    const mPhase = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      mPos[i * 3] = (Math.random() - 0.5) * 30;
      mPos[i * 3 + 1] = Math.random() * 14 - 1;
      mPos[i * 3 + 2] = -24 + Math.random() * 30;
      const b = 0.4 + Math.random() * 0.6;
      mCol[i * 3] = 0.62 * b; mCol[i * 3 + 1] = 0.9 * b; mCol[i * 3 + 2] = 1.0 * b;
      mSize[i] = 1.2 + Math.random() * 3.2;
      mPhase[i] = Math.random();
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    mGeo.setAttribute('aColor', new THREE.BufferAttribute(mCol, 3));
    mGeo.setAttribute('aSize', new THREE.BufferAttribute(mSize, 1));
    mGeo.setAttribute('aPhase', new THREE.BufferAttribute(mPhase, 1));
    this.moteMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }, uDrift: { value: 1.4 },
      },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(mGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 1;
    scene.add(this.motes);
  }

  /* ── lane ──────────────────────────────────────────────────────── */
  _buildLane() {
    const scene = this.scene;

    // Translucent black lane base with faint moving tech bands.
    const laneMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPulse: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: LANE_FRAG,
      transparent: true, depthWrite: false,
    });
    this.laneMat = laneMat;
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W, LANE_LEN), laneMat);
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(0, 0.012, LANE_CENTER_Z);
    lane.renderOrder = 0;
    scene.add(lane);

    // Star particles living inside the lane base.
    const N = 300;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const phase = new Float32Array(N);
    const speed = new Float32Array(N);
    const palette = [
      [0.78, 0.98, 1.0], [0.62, 0.86, 1.0], [0.78, 0.7, 1.0], [0.92, 0.97, 1.0], [1.0, 0.72, 0.9],
    ];
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * (LANE_W - 0.35);
      pos[i * 3 + 1] = 0.06 + Math.random() * 2.0;
      pos[i * 3 + 2] = -20 + Math.random() * 22;
      const c = palette[Math.floor(Math.random() * palette.length)];
      const b = 0.45 + Math.random() * 0.55;
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
      size[i] = 1.2 + Math.pow(Math.random(), 2.2) * 4.0;
      phase[i] = Math.random();
      speed[i] = 0.35 + Math.random() * 1.35;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    this.laneStarMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }, uPulse: { value: 0 },
      },
      vertexShader: LANE_STAR_VERT, fragmentShader: LANE_STAR_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.laneStars = new THREE.Points(geo, this.laneStarMat);
    this.laneStars.frustumCulled = false;
    this.laneStars.renderOrder = 2;
    scene.add(this.laneStars);

    // Edge glow + crisp tech lines on both sides (and nowhere in between).
    this.edgeMats = [];
    for (const side of [-1, 1]) {
      const x = side * (LANE_HALF + 0.015);
      const glowMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uPulse: { value: 0 }, uColor: { value: new THREE.Color('#8fefff') }, uGlow: { value: 1 },
        },
        vertexShader: EDGE_VERT, fragmentShader: EDGE_FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, LANE_LEN), glowMat);
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(x - side * 0.1, 0.026, LANE_CENTER_Z);
      glow.renderOrder = 1;
      scene.add(glow);
      this.edgeMats.push(glowMat);

      const lineMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uPulse: { value: 0 }, uColor: { value: new THREE.Color('#bffcff') }, uGlow: { value: 0 },
        },
        vertexShader: EDGE_VERT, fragmentShader: EDGE_FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.13, LANE_LEN), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.035, LANE_CENTER_Z);
      line.renderOrder = 2;
      scene.add(line);
      this.edgeMats.push(lineMat);
    }

    // Tech ticks along the outer edge.
    const tickGeo = new THREE.PlaneGeometry(0.26, 0.035);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xcdfaff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 40);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const one = new THREE.Vector3(1, 1, 1);
    let ti = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 20; i++) {
        const z = LANE_FRONT - 0.6 - i * 1.1;
        const p = new THREE.Vector3(side * (LANE_HALF + 0.16), 0.036, z);
        m.compose(p, q, one);
        ticks.setMatrixAt(ti++, m);
      }
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.renderOrder = 2;
    scene.add(ticks);
    this.ticks = ticks;

    // Judgment line glow.
    const glowMat = new THREE.ShaderMaterial({
      uniforms: { uPulse: { value: 0 }, uColor: { value: new THREE.Color('#5fdcff') } },
      vertexShader: EDGE_VERT, fragmentShader: JUDGE_GLOW_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.judgeGlowMat = glowMat;
    const jGlow = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W + 2.6, 2.2), glowMat);
    jGlow.rotation.x = -Math.PI / 2;
    jGlow.position.set(0, 0.03, 0.28);
    jGlow.renderOrder = 2;
    scene.add(jGlow);

    const lineMat = new THREE.ShaderMaterial({
      uniforms: { uPulse: { value: 0 }, uColor: { value: new THREE.Color('#bffcff') } },
      vertexShader: EDGE_VERT, fragmentShader: JUDGE_LINE_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.judgeLineMat = lineMat;
    const jLine = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W + 0.8, 0.34), lineMat);
    jLine.rotation.x = -Math.PI / 2;
    jLine.position.set(0, 0.04, 0.02);
    jLine.renderOrder = 3;
    scene.add(jLine);
  }

  _buildReceptors() {
    this.receptors = [];
    const ringGeo = new THREE.RingGeometry(0.46, 0.56, 6);
    const innerGeo = new THREE.RingGeometry(0.2, 0.24, 6);
    for (let i = 0; i < LANE_COUNT; i++) {
      const color = LANE_COLORS[i];
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(LANE_X[i], NOTE_Y, 0.01);
      ring.rotation.z = Math.PI / 6;
      ring.renderOrder = 3;
      this.scene.add(ring);

      const innerMat = mat.clone();
      innerMat.opacity = 0.28;
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.position.copy(ring.position);
      inner.rotation.z = Math.PI / 6;
      inner.renderOrder = 3;
      this.scene.add(inner);

      const floorMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const floor = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 6), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.rotation.z = Math.PI / 6;
      floor.position.set(LANE_X[i], 0.045, 0.02);
      floor.renderOrder = 3;
      this.scene.add(floor);

      this.receptors.push({ mat, ring, inner, innerMat, floor, floorMat, color });
    }
  }

  _buildGate() {
    const z = LANE_BACK - 0.6;
    const pts = [];
    const half = LANE_HALF + 1.0;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = -half + t * half * 2;
      const y = 4.0 + Math.cos((t - 0.5) * Math.PI) * 2.4;
      pts.push(new THREE.Vector3(x, y, z));
    }
    pts.push(new THREE.Vector3(half, 0, z));
    pts.push(new THREE.Vector3(-half, 0, z));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.gateMat = new THREE.LineBasicMaterial({
      color: 0xaef7ff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const gate = new THREE.Line(geo, this.gateMat);
    this.scene.add(gate);
    this.gate = gate;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8fefff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.gateRingMat = ringMat;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.035, 6, 120), ringMat);
    ring.position.set(0, 6.2, z - 2.5);
    this.scene.add(ring);
    this.gateRing = ring;

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.025, 6, 120),
      ringMat.clone(),
    );
    ring2.material.opacity = 0.14;
    ring2.position.set(0, 6.2, z - 4);
    this.scene.add(ring2);
    this.gateRing2 = ring2;
  }

  /* ── camera & state ────────────────────────────────────────────── */
  setMode(mode) {
    this.mode = mode;
    if (mode === 'ready') this.intro = 0;
    if (mode === 'failing') this.fail = 0;
  }

  setAccent(color) {
    this.accent.set(color);
  }

  triggerLane(lane, strength = 1) {
    if (lane >= 0 && lane < LANE_COUNT) this.receptorPulse[lane] = Math.max(this.receptorPulse[lane], strength);
  }

  triggerAll(strength = 1) {
    for (let i = 0; i < LANE_COUNT; i++) this.receptorPulse[i] = Math.max(this.receptorPulse[i], strength);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt, meta) {
    this.time += dt;
    this.pulse = meta.pulse ?? 0;
    const mode = meta.mode ?? this.mode;
    if (this.shake > 0.0005) {
      this.shake *= Math.exp(-dt * 11);
    } else {
      this.shake = 0;
    }
    this._applyCamera(dt, false, mode);

    this.edgeMats.forEach((m) => {
      m.uniforms.uTime.value = this.time;
      m.uniforms.uPulse.value = this.pulse;
    });
    this.laneMat.uniforms.uTime.value = this.time;
    this.laneMat.uniforms.uPulse.value = this.pulse;
    this.laneStarMat.uniforms.uTime.value = this.time;
    this.laneStarMat.uniforms.uPulse.value = this.pulse;
    this.bgStarMat.uniforms.uTime.value = this.time;
    this.moteMat.uniforms.uTime.value = this.time;
    this.judgeGlowMat.uniforms.uPulse.value = this.pulse;
    this.judgeLineMat.uniforms.uPulse.value = this.pulse;
    this.gateMat.opacity = 0.34 + this.pulse * 0.28;
    this.gateRingMat.opacity = 0.16 + this.pulse * 0.2;
    this.gateRing.scale.setScalar(1 + this.pulse * 0.025);
    this.gateRing.rotation.z = this.time * 0.08;
    this.gateRing2.rotation.z = -this.time * 0.05;
    this.planet.rotation.y = Math.sin(this.time * 0.08) * 0.16;
    this.leftRing.rotation.z = 0.25 + this.time * 0.02;
    if (this.planetMat) this.planetMat.uniforms.uTime.value = this.time;

    // Receptor pulses and visuals.
    for (let i = 0; i < LANE_COUNT; i++) {
      const p = this.receptorPulse[i];
      this.receptorPulse[i] = Math.max(0, p - dt * 5.2);
      const r = this.receptors[i];
      const s = 1 + p * 0.22 + this.pulse * 0.035;
      r.ring.scale.setScalar(s);
      r.inner.scale.setScalar(1 + p * 0.4);
      r.floor.scale.setScalar(1 + p * 0.2);
      r.mat.opacity = 0.20 + p * 0.62 + this.pulse * 0.05;
      r.innerMat.opacity = 0.22 + p * 0.5;
      r.floorMat.opacity = 0.18 + p * 0.6;
      r.ring.rotation.z = Math.PI / 6 + Math.sin(this.time * 0.6 + i) * 0.08;
    }
  }

  _applyCamera(dt, instant, mode = this.mode) {
    const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
    const pose = { pos: this._tmpPos || (this._tmpPos = new THREE.Vector3()), look: this._lookTmp, fov: 45 };

    if (mode === 'menu') {
      const t = this.time;
      pose.pos.set(MENU_POSE.pos.x + Math.sin(t * 0.11) * 0.9, MENU_POSE.pos.y + Math.sin(t * 0.17) * 0.25, MENU_POSE.pos.z + Math.cos(t * 0.09) * 0.6);
      pose.look.copy(MENU_POSE.look);
      pose.fov = MENU_POSE.fov;
    } else if (mode === 'ready') {
      const e = easeOut(this.intro);
      pose.pos.lerpVectors(INTRO_POSE.pos, PLAY_POSE.pos, e);
      pose.look.lerpVectors(INTRO_POSE.look, PLAY_POSE.look, e);
      pose.fov = INTRO_POSE.fov + (PLAY_POSE.fov - INTRO_POSE.fov) * e;
    } else if (mode === 'failing') {
      const e = easeOut(this.fail);
      pose.pos.lerpVectors(PLAY_POSE.pos, FAIL_POSE.pos, e);
      pose.look.lerpVectors(PLAY_POSE.look, FAIL_POSE.look, e);
      pose.fov = PLAY_POSE.fov + (FAIL_POSE.fov - PLAY_POSE.fov) * e;
    } else if (mode === 'playing' || mode === 'paused') {
      const t = this.time;
      pose.pos.set(
        PLAY_POSE.pos.x + Math.sin(t * 0.33) * 0.16,
        PLAY_POSE.pos.y + Math.sin(t * 0.47) * 0.07 - this.pulse * 0.03,
        PLAY_POSE.pos.z + Math.sin(t * 0.27) * 0.10 - this.pulse * 0.07,
      );
      pose.look.copy(PLAY_POSE.look);
      pose.fov = PLAY_POSE.fov - this.pulse * 0.35;
    } else {
      // results: hold last framed pose
      pose.pos.copy(this.camPos);
      pose.look.copy(this.camLook);
      pose.fov = this.camFov;
    }

    const k = instant ? 1 : 1 - Math.exp(-dt * (mode === 'menu' ? 1.8 : 6));
    this.camPos.lerp(pose.pos, k);
    this.camLook.lerp(pose.look, k);
    this.camFov += (pose.fov - this.camFov) * k;

    this.camera.position.copy(this.camPos);
    if (this.shake > 0.001) {
      const s = this.shake * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s * 0.5;
    }
    this.camera.fov = this.camFov;
    this.camera.lookAt(this.camLook);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Project a world-space point to client pixels. */
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  getLaneBounds() {
    const l = this.project(-LANE_HALF, NOTE_Y, 0.0).x;
    const r = this.project(LANE_HALF, NOTE_Y, 0.0).x;
    return { left: Math.min(l, r), right: Math.max(l, r) };
  }

  laneFromClientX(clientX, pad = 0.16) {
    const { left, right } = this.getLaneBounds();
    const w = right - left;
    const u = (clientX - left) / w;
    if (u < -pad || u > 1 + pad) return -1;
    const cu = Math.min(0.9999, Math.max(0, u));
    return Math.floor(cu * LANE_COUNT);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
