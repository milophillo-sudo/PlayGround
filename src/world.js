import * as THREE from 'three';
import {
  grassTexture, pathTexture, petalTexture, glowTexture, sparkTexture, bannerTexture,
  makeCanvas, canvasTexture, cssOf, paperTexture,
} from './textures.js';

export const ARENA_RADIUS = 27.5;

// River edge functions (shared with gameplay)
export const riverTop = (x) => -4.4 + Math.sin(x * 0.17) * 0.9 + Math.sin(x * 0.51 + 1.2) * 0.28;
export const riverBottom = (x) => 4.4 + Math.sin(x * 0.15 + 2.1) * 0.9 + Math.sin(x * 0.47) * 0.24;

export function isOnBridge(x, z) {
  return Math.abs(x) < 3.05 && Math.abs(z) < 8.6;
}
export function bridgeHeight(x, z) {
  if (!isOnBridge(x, z)) return null;
  const t = Math.min(1, Math.abs(z) / 8.6);
  return 0.16 + 0.7 * Math.cos((t * Math.PI) / 2) ** 1.4;
}
export function surfaceHeight(x, z) {
  const b = bridgeHeight(x, z);
  return b == null ? 0 : b;
}
export function isWater(x, z) {
  if (isOnBridge(x, z)) return false;
  if (Math.abs(x) > 45) return false;
  return z > riverTop(x) + 0.15 && z < riverBottom(x) - 0.15;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const choose = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------------------
function bandGeometry(x0, x1, topFn, botFn, y, segments = 90) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= segments; i++) {
    const x = x0 + ((x1 - x0) * i) / segments;
    const t = topFn(x);
    const b = botFn(x);
    pos.push(x, y, t, x, y, b);
    uv.push(i / segments, 0, i / segments, 1);
    if (i < segments) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function ribbonGeometry(x0, x1, edgeFn, width, y, side = 1, segments = 80) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= segments; i++) {
    const x = x0 + ((x1 - x0) * i) / segments;
    const e = edgeFn(x);
    pos.push(x, y, e, x, y, e + width * side);
    uv.push(i / segments, 0, i / segments, 1);
    if (i < segments) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rockGeometry(seed = 1) {
  return new THREE.DodecahedronGeometry(seed, 0);
}

// ---------------------------------------------------------------------------
export function createWorld() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffd9e8, 62, 155);
  const animItems = [];
  const trees = [];
  const lanternGlows = [];
  const butterflies = [];
  const koi = [];
  const flags = [];
  const clouds = [];
  const orbs = [];
  const pads = [];
  const motes = [];
  const tempObj = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // ---- lights ------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xffe3ee, 0x5d8b58, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
  sun.position.set(24, 34, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xb8d9ff, 0.75);
  rim.position.set(-20, 16, -28);
  scene.add(rim);
  const bounce = new THREE.DirectionalLight(0xffd0b0, 0.35);
  bounce.position.set(0, -10, 12);
  scene.add(bounce);

  // ---- sky ---------------------------------------------------------------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x6fc0ef) },
      midColor: { value: new THREE.Color(0xffcfe6) },
      horizonColor: { value: new THREE.Color(0xffefcf) },
      sunDir: { value: new THREE.Vector3(-0.55, 0.18, -0.82).normalize() },
      sunColor: { value: new THREE.Color(0xfff3cf) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 topColor, midColor, horizonColor, sunColor, sunDir;
      varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.42, 0.62, h));
        col = mix(col, topColor, smoothstep(0.6, 0.98, h));
        float d = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += sunColor * pow(d, 18.0) * 0.55;
        col += sunColor * pow(d, 4.0) * 0.12;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), skyMat);
  scene.add(sky);

  // sun sprite
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(0xfff3cf), color: 0xfff3cf, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  }));
  sunSprite.scale.set(55, 55, 1);
  sunSprite.position.set(-90, 44, -160);
  scene.add(sunSprite);

  // ---- distant mountains -------------------------------------------------
  const mountainMatA = new THREE.MeshStandardMaterial({ color: 0xa6b9d8, roughness: 1, flatShading: true, fog: true });
  const mountainMatB = new THREE.MeshStandardMaterial({ color: 0x8fa4c8, roughness: 1, flatShading: true, fog: true });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd(-0.12, 0.12);
    const r = rnd(105, 160);
    const h = rnd(14, 36);
    const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(16, 34), h, 5), i % 2 ? mountainMatA : mountainMatB);
    m.position.set(Math.cos(a) * r, -10 + h / 2, Math.sin(a) * r);
    m.rotation.y = rnd(0, Math.PI);
    scene.add(m);
  }

  // ---- island ------------------------------------------------------------
  const grassTex = grassTexture();
  grassTex.anisotropy = 8;
  const cliffTex = (() => {
    const c = makeCanvas(512, 256);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#8a6b52');
    g.addColorStop(0.35, '#755943');
    g.addColorStop(1, '#4b3a34');
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(${Math.random() > 0.5 ? '56,42,38' : '160,128,96'},${rnd(0.05, 0.2)})`;
      x.fillRect(rnd(0, 512), rnd(0, 256), rnd(2, 22), rnd(1, 5));
    }
    for (let i = 0; i < 22; i++) {
      x.fillStyle = `rgba(96,140,84,${rnd(0.06, 0.18)})`;
      x.beginPath();
      x.ellipse(rnd(0, 512), rnd(10, 120), rnd(10, 60), rnd(4, 18), rnd(-0.3, 0.3), 0, Math.PI * 2);
      x.fill();
    }
    return canvasTexture(c, true);
  })();
  cliffTex.wrapS = cliffTex.wrapT = THREE.RepeatWrapping;
  cliffTex.repeat.set(8, 2);
  const cliffMat = new THREE.MeshStandardMaterial({ map: cliffTex, roughness: 1, flatShading: true });
  const grassTopMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 });
  const islandSide = new THREE.Mesh(new THREE.CylinderGeometry(46, 33, 9, 72, 3, false), [cliffMat, grassTopMat, cliffMat]);
  islandSide.position.y = -4.5;
  islandSide.receiveShadow = true;
  scene.add(islandSide);
  const top = new THREE.Mesh(new THREE.CircleGeometry(45.9, 80), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.005;
  top.receiveShadow = true;
  scene.add(top);

  // rim of mossy rocks
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x7b6350, roughness: 1, flatShading: true });
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const r = 45.4;
    const rock = new THREE.Mesh(rockGeometry(1), rimMat);
    rock.position.set(Math.cos(a) * r, rnd(-0.2, 0.25), Math.sin(a) * r);
    rock.scale.set(rnd(0.8, 1.8), rnd(0.5, 1.1), rnd(0.8, 1.8));
    rock.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    scene.add(rock);
  }

  // ---- river -------------------------------------------------------------
  const riverMatBed = new THREE.MeshStandardMaterial({ color: 0x3f7164, roughness: 1 });
  const bed = new THREE.Mesh(
    bandGeometry(-45.8, 45.8, (x) => riverTop(x) + 0.5, (x) => riverBottom(x) - 0.5, -0.12, 100),
    riverMatBed,
  );
  bed.receiveShadow = true;
  scene.add(bed);

  const waterUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(0x3b8fb5) },
    uShallow: { value: new THREE.Color(0x9fe4e6) },
    uSun: { value: new THREE.Color(0xfff2cc) },
  };
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vW;
      void main(){
        vUv = uv;
        vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uSun;
      varying vec2 vUv;
      varying vec3 vW;
      void main(){
        float w1 = sin(vW.x * 0.85 + uTime * 1.7) * 0.5 + 0.5;
        float w2 = sin(vW.z * 2.1 - uTime * 2.4 + vW.x * 0.55) * 0.5 + 0.5;
        float w3 = sin((vW.x + vW.z) * 3.2 + uTime * 3.1) * 0.5 + 0.5;
        vec3 col = mix(uDeep, uShallow, clamp(w1 * 0.55 + w2 * 0.35 + 0.1, 0.0, 1.0));
        float glint = smoothstep(0.82, 0.99, w3 * w2);
        col = mix(col, uSun, glint * 0.75);
        float edge = smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        gl_FragColor = vec4(col, 0.78 * (0.55 + 0.45 * edge));
      }`,
  });
  const water = new THREE.Mesh(
    bandGeometry(-45.8, 45.8, riverTop, riverBottom, 0.06, 120),
    waterMat,
  );
  water.renderOrder = 2;
  scene.add(water);

  // sandy banks + foam
  const bankMat = new THREE.MeshStandardMaterial({ color: 0xdcc9a0, roughness: 1 });
  const bankTop = new THREE.Mesh(ribbonGeometry(-45.8, 45.8, riverTop, 1.1, 0.012, -1, 90), bankMat);
  const bankBottom = new THREE.Mesh(ribbonGeometry(-45.8, 45.8, riverBottom, 1.1, 0.012, 1, 90), bankMat);
  bankTop.receiveShadow = true;
  bankBottom.receiveShadow = true;
  scene.add(bankTop, bankBottom);

  const foamMat = new THREE.MeshBasicMaterial({ color: 0xfffdf4, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const foamTop = new THREE.Mesh(ribbonGeometry(-45.8, 45.8, riverTop, 0.26, 0.075, -1, 100), foamMat);
  const foamBottom = new THREE.Mesh(ribbonGeometry(-45.8, 45.8, riverBottom, 0.26, 0.075, 1, 100), foamMat);
  foamTop.renderOrder = 3;
  foamBottom.renderOrder = 3;
  scene.add(foamTop, foamBottom);

  // river stones
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 1, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const x = rnd(-42, 42);
    const z = rnd(riverTop(x) - 0.6, riverBottom(x) + 0.6);
    const s = rnd(0.25, 0.8);
    const rock = new THREE.Mesh(rockGeometry(1), stoneMat);
    rock.position.set(x, rnd(-0.02, 0.16), z);
    rock.scale.set(s, s * 0.55, s);
    rock.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    scene.add(rock);
  }

  // koi
  const koiColors = [0xff8b4d, 0xfff3e2, 0xffb35c, 0xf15c5c];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.32, 4, 8), new THREE.MeshToonMaterial({ color: koiColors[i % koiColors.length] }));
    body.rotation.z = Math.PI / 2;
    body.scale.set(1, 0.85, 0.8);
    g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 4), new THREE.MeshToonMaterial({ color: koiColors[i % koiColors.length] }));
    tail.position.x = -0.42;
    tail.rotation.z = Math.PI / 2;
    g.add(tail);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshToonMaterial({ color: 0xfff8ee }));
    spot.position.set(0.08, 0.07, 0.05);
    g.add(spot);
    g.position.set(rnd(-30, 30), 0.14, rnd(riverTop(0) + 1, riverBottom(0) - 1));
    g.scale.setScalar(rnd(0.9, 1.5));
    scene.add(g);
    koi.push({
      g, baseZ: g.position.z, phase: rnd(0, 6), speed: rnd(0.25, 0.55) * (Math.random() > 0.5 ? 1 : -1),
      x: g.position.x,
    });
  }
  // koi ripples
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 20), rippleMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(rnd(-30, 30), 0.09, rnd(riverTop(0), riverBottom(0)));
    ring.userData.t = rnd(0, 3);
    scene.add(ring);
    animItems.push((dt) => {
      ring.userData.t += dt;
      const p = ring.userData.t % 3;
      ring.scale.setScalar(0.6 + p * 0.65);
      ring.material.opacity = Math.max(0, 0.42 * (1 - p / 3));
    });
  }

  // ---- bridge ------------------------------------------------------------
  buildBridge(scene);

  // ---- paths / decals ----------------------------------------------------
  const pathMat = new THREE.MeshBasicMaterial({ map: pathTexture(), transparent: true, depthWrite: false });
  const addPath = (x, z, sx, sz, rot = 0) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pathMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rot;
    p.position.set(x, 0.018, z);
    p.scale.set(sx, sz, 1);
    p.renderOrder = 1;
    scene.add(p);
  };
  addPath(0, 10.6, 8.5, 7, 0);
  addPath(0, -11.2, 8.5, 7, 0);
  addPath(0, -17, 6.5, 13, 0);
  addPath(-9, 9.5, 5, 4.4, 0.2);
  addPath(9, 9.5, 5, 4.4, -0.2);
  addPath(0, 17.5, 5.4, 5, 0);
  addPath(-15, 13, 4, 3, 0.4);
  addPath(15, 13, 4, 3, -0.4);

  // spawn flower rings
  for (const [x, z, col] of [[-9, 9.5, 0xffa8c4], [9, 9.5, 0x9ecbff]]) {
    const ringM = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.45, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    ringM.rotation.x = -Math.PI / 2;
    ringM.position.set(x, 0.02, z);
    ringM.renderOrder = 2;
    scene.add(ringM);
  }

  // ---- torii + shrine ----------------------------------------------------
  buildTorii(scene, 0, -18.5, 1);
  buildShrine(scene, 0, -26, 1);
  buildBanner(scene, -8.6, -11.5, 'SAKURA', '#e75d68', flags);
  buildBanner(scene, 8.6, -11.5, 'MATSURI', '#4cc2b5', flags);
  buildBanner(scene, -20, 4, 'CHIBI', '#f2c96b', flags);

  // lanterns
  for (const [x, z, s] of [[-4.6, -9.6, 0.9], [4.6, -9.6, 0.9], [-4.4, 10.6, 0.8], [4.4, 10.6, 0.8], [-12, -14, 1.1], [12.5, -14.5, 1.0], [-23, 12, 0.9], [23, 8, 0.9]]) {
    lanternGlows.push(buildLantern(scene, x, z, s));
  }

  // ---- trees -------------------------------------------------------------
  const cherrySpots = [
    [-13.5, -10.5, 1.2], [15.5, -11, 1.35], [-22, -4, 1.0], [21.5, 2, 1.1],
    [-9, -23, 1.25], [10.5, -22.5, 1.15], [-25, 14, 1.25], [25.5, 16, 1.15],
    [-18, -18, 0.9], [19, -20, 0.85], [-27, -13, 0.9], [28, -5, 0.85],
  ];
  for (const [x, z, s] of cherrySpots) trees.push(makeCherryTree(scene, x, z, s));
  for (const [x, z, s] of [[-20, 16, 1.1], [22, 19, 1.0], [-27, 2, 0.9], [27, 9, 0.85], [-6, 24, 0.9], [7, 25, 0.85]]) {
    trees.push(makeGreenTree(scene, x, z, s));
  }
  makeBamboo(scene, 18, -6, trees);
  makeBamboo(scene, -21, 7.5, trees);

  // ---- grass + flowers (instanced) ---------------------------------------
  const grassGeo = new THREE.ConeGeometry(0.05, 0.34, 3);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, 520);
  grassInst.receiveShadow = true;
  grassInst.frustumCulled = false;
  for (let i = 0; i < 520; i++) {
    let x, z, tries = 0;
    do {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 43;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      tries++;
    } while (tries < 8 && (isWater(x, z) || Math.abs(x) < 3.2 || Math.abs(z) < 1.2));
    const s = rnd(0.55, 1.5);
    tempObj.position.set(x, 0.12 * s, z);
    tempObj.rotation.set(rnd(-0.18, 0.18), rnd(0, 6.28), rnd(-0.18, 0.18));
    tempObj.scale.set(rnd(0.7, 1.4), s, rnd(0.7, 1.4));
    tempObj.updateMatrix();
    grassInst.setMatrixAt(i, tempObj.matrix);
    tmpColor.setHSL(0.26 + rnd(-0.04, 0.04), rnd(0.35, 0.6), rnd(0.38, 0.58));
    grassInst.setColorAt(i, tmpColor);
  }
  scene.add(grassInst);

  const flowerGeo = new THREE.SphereGeometry(0.075, 6, 5);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, 260);
  flowerInst.frustumCulled = false;
  const flowerCols = [0xffb3c8, 0xfff4d8, 0xffe28a, 0xd8c4ff, 0xff8fae, 0xb6e8ff];
  for (let i = 0; i < 260; i++) {
    let x, z, tries = 0;
    do {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.sqrt(Math.random()) * 36;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      tries++;
    } while (tries < 10 && isWater(x, z));
    tempObj.position.set(x, rnd(0.06, 0.16), z);
    tempObj.rotation.set(0, rnd(0, 6.28), 0);
    tempObj.scale.setScalar(rnd(0.7, 1.4));
    tempObj.updateMatrix();
    flowerInst.setMatrixAt(i, tempObj.matrix);
    flowerInst.setColorAt(i, tmpColor.setHex(choose(flowerCols)));
  }
  scene.add(flowerInst);

  // ---- rocks -------------------------------------------------------------
  const rockMats = [
    new THREE.MeshStandardMaterial({ color: 0x9b968c, roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x817c78, roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xaaa294, roughness: 1, flatShading: true }),
  ];
  for (let i = 0; i < 22; i++) {
    const a = rnd(0, Math.PI * 2);
    const r = rnd(9, 31);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isWater(x, z)) continue;
    const s = rnd(0.25, 1.1);
    const rock = new THREE.Mesh(rockGeometry(1), choose(rockMats));
    rock.position.set(x, s * 0.25, z);
    rock.scale.set(s, s * rnd(0.5, 0.85), s);
    rock.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // boundary stones
  const boundInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), rockMats[1], 40);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = ARENA_RADIUS + 0.7;
    tempObj.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
    tempObj.rotation.set(a, a * 2, 0);
    tempObj.scale.set(0.8, 0.5, 0.8);
    tempObj.updateMatrix();
    boundInst.setMatrixAt(i, tempObj.matrix);
  }
  boundInst.castShadow = true;
  boundInst.receiveShadow = true;
  scene.add(boundInst);

  // ---- jump pads ---------------------------------------------------------
  for (const [x, z] of [[-14, 13], [14, 13], [0, -12.5]]) pads.push(buildJumpPad(scene, x, z));
  // ---- boost orbs --------------------------------------------------------
  const orbSpecs = [
    [-9.5, 3.5, 'power'], [9.5, 3.5, 'power'], [0, -2.5, 'heal'],
    [-17, -11, 'power'], [17, -12, 'heal'], [0, 19, 'power'],
  ];
  orbSpecs.forEach(([x, z, kind], i) => orbs.push(buildOrb(scene, x, z, kind, i)));

  // ---- picnic ------------------------------------------------------------
  buildPicnic(scene, -19.5, 16.5, 0.4);

  // ---- clouds ------------------------------------------------------------
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfff4f5, roughness: 1, flatShading: true, transparent: true, opacity: 0.95 });
  const cloudMat2 = new THREE.MeshStandardMaterial({ color: 0xffe4ef, roughness: 1, flatShading: true, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let j = 0; j < n; j++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(rnd(2.2, 4.2), 10, 7), i % 2 ? cloudMat : cloudMat2);
      blob.position.set(j * rnd(2.5, 4) - n * 1.6, rnd(-0.8, 0.8), rnd(-1.4, 1.4));
      blob.scale.y = rnd(0.55, 0.8);
      g.add(blob);
    }
    const a = rnd(0, Math.PI * 2);
    const r = rnd(50, 110);
    g.position.set(Math.cos(a) * r, rnd(18, 40), Math.sin(a) * r);
    g.scale.setScalar(rnd(1.1, 2.0));
    scene.add(g);
    clouds.push({ g, speed: rnd(0.1, 0.25) });
  }

  // ---- birds -------------------------------------------------------------
  const birdCanvas = makeCanvas(64, 32);
  {
    const x = birdCanvas.getContext('2d');
    x.strokeStyle = '#6b5a72';
    x.lineWidth = 3;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(6, 22);
    x.quadraticCurveTo(20, 6, 32, 20);
    x.quadraticCurveTo(44, 6, 58, 22);
    x.stroke();
  }
  const birdTex = canvasTexture(birdCanvas);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: birdTex, transparent: true, depthWrite: false, color: 0x6b5a72, opacity: 0.7 }));
    s.scale.set(1.6, 0.8, 1);
    s.position.set(rnd(-50, 50), rnd(16, 27), rnd(-60, -10));
    scene.add(s);
    animItems.push((dt, time) => {
      s.position.x += dt * 0.6;
      s.position.y += Math.sin(time * 0.4 + i) * dt * 0.15;
      if (s.position.x > 60) s.position.x = -60;
    });
  }

  // ---- butterflies -------------------------------------------------------
  const wingMatPink = new THREE.MeshBasicMaterial({ color: 0xffb6d0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const wingMatBlue = new THREE.MeshBasicMaterial({ color: 0xb8d8ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 3, 6), new THREE.MeshBasicMaterial({ color: 0x5a4258 }));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.16, 8), i % 2 ? wingMatPink : wingMatBlue);
      w.scale.set(1, 1.35, 1);
      w.position.x = s * 0.13;
      w.rotation.y = s * 0.5;
      g.add(w);
      wings.push(w);
    }
    const angle = rnd(0, 6.28);
    const r = rnd(8, 24);
    g.position.set(Math.cos(angle) * r, rnd(0.8, 2.0), Math.sin(angle) * r);
    g.scale.setScalar(rnd(0.8, 1.4));
    scene.add(g);
    butterflies.push({ g, wings, phase: rnd(0, 6), cx: g.position.x, cz: g.position.z, radius: rnd(1, 3), y: g.position.y });
  }

  // ---- floating motes ----------------------------------------------------
  const moteCanvas = makeCanvas(32, 32);
  {
    const x = moteCanvas.getContext('2d');
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,250,210,1)');
    g.addColorStop(0.4, 'rgba(255,236,160,.65)');
    g.addColorStop(1, 'rgba(255,236,160,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
  }
  const moteTex = canvasTexture(moteCanvas);
  for (let i = 0; i < 44; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: moteTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: rnd(0.35, 0.8) }));
    s.scale.setScalar(rnd(0.12, 0.32));
    const a = rnd(0, 6.28);
    const r = rnd(6, 30);
    s.position.set(Math.cos(a) * r, rnd(0.4, 3), Math.sin(a) * r);
    scene.add(s);
    motes.push({ s, base: s.position.clone(), phase: rnd(0, 6.28), speed: rnd(0.3, 0.9) });
  }

  // ---- falling petals ----------------------------------------------------
  const petalGeo = new THREE.PlaneGeometry(0.15, 0.1);
  const petalMat = new THREE.MeshBasicMaterial({
    map: petalTexture(0xffa8c4), transparent: true, side: THREE.DoubleSide,
    depthWrite: false, alphaTest: 0.05,
  });
  const PETALS = 190;
  const petalsMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETALS);
  petalsMesh.frustumCulled = false;
  const petalData = [];
  for (let i = 0; i < PETALS; i++) {
    const a = rnd(0, 6.28);
    const r = Math.sqrt(Math.random()) * 38;
    petalData.push({
      x: Math.cos(a) * r, y: rnd(1, 16), z: Math.sin(a) * r,
      vy: rnd(0.35, 0.9), sway: rnd(0.4, 1.4), phase: rnd(0, 6.28),
      rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28), spin: rnd(0.5, 2.2),
      scale: rnd(0.6, 1.5),
    });
    tmpColor.setHex(choose([0xffa8c4, 0xffc4d8, 0xffdce9, 0xff8fb3]));
    petalsMesh.setColorAt(i, tmpColor);
  }
  scene.add(petalsMesh);

  // ---- waterfall at river mouths ----------------------------------------
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        float stripe = sin(vUv.x*40.0 + sin(vUv.y*8.0)*2.0) * 0.5 + 0.5;
        float flow = fract(vUv.y*1.6 + uTime*1.1 + vUv.x*0.1);
        float a = smoothstep(0.0,0.3,flow)*smoothstep(1.0,0.55,flow);
        vec3 col = mix(vec3(0.55,0.82,0.95), vec3(1.0), stripe*0.55 + a*0.4);
        gl_FragColor = vec4(col, 0.55*a + 0.2*stripe);
      }`,
  });
  for (const s of [-1, 1]) {
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 26), fallMat);
    fall.position.set(s * 46.2, -9, 0);
    fall.rotation.y = s * Math.PI / 2;
    scene.add(fall);
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(0xffffff), transparent: true, opacity: 0.4, depthWrite: false }));
    mist.scale.set(12, 8, 1);
    mist.position.set(s * 47, -19, 0);
    scene.add(mist);
  }

  // ---- contact shadow helpers? real shadows are on ----------------------

  // =========================================================================
  // update
  // =========================================================================
  let lastTime = 0;
  function update(dt, time) {
    lastTime = time;
    waterUniforms.uTime.value = time;
    fallMat.uniforms.uTime.value = time;
    skyMat.uniforms.sunDir.value.set(Math.sin(time * 0.008 - 0.6), 0.18, -Math.cos(time * 0.008 - 0.6)).normalize();

    // petals
    for (let i = 0; i < PETALS; i++) {
      const p = petalData[i];
      p.y -= dt * p.vy;
      p.x += Math.sin(time * p.sway + p.phase) * dt * 0.5;
      p.z += Math.cos(time * p.sway * 0.8 + p.phase) * dt * 0.3;
      p.rx += dt * p.spin;
      p.rz += dt * p.spin * 0.6;
      if (p.y < 0.05) {
        p.y = rnd(9, 17);
        const a = rnd(0, 6.28);
        const r = Math.sqrt(Math.random()) * 38;
        p.x = Math.cos(a) * r;
        p.z = Math.sin(a) * r;
      }
      tempObj.position.set(p.x, p.y, p.z);
      tempObj.rotation.set(p.rx, p.ry, p.rz);
      tempObj.scale.setScalar(p.scale);
      tempObj.updateMatrix();
      petalsMesh.setMatrixAt(i, tempObj.matrix);
    }
    petalsMesh.instanceMatrix.needsUpdate = true;

    // trees sway
    for (const t of trees) {
      if (!t) continue;
      t.group.rotation.z = Math.sin(time * 0.6 + t.phase) * 0.012;
      t.group.rotation.x = Math.cos(time * 0.5 + t.phase) * 0.008;
    }

    // orbs
    for (const o of orbs) {
      if (!o.active) {
        o.respawn -= dt;
        if (o.respawn <= 0) {
          o.active = true;
          o.group.visible = true;
          o.spawnT = 0;
        }
        continue;
      }
      o.spawnT += dt;
      const pop = Math.min(1, o.spawnT * 3);
      o.group.scale.setScalar(pop * (1 + Math.sin(time * 3 + o.phase) * 0.04));
      o.group.position.y = o.baseY + Math.sin(time * 1.8 + o.phase) * 0.16;
      o.group.rotation.y += dt * 1.2;
      if (o.star) o.star.rotation.z += dt * 2;
      if (o.ring) o.ring.rotation.z += dt * 0.7;
    }

    // pads
    for (const p of pads) {
      if (p.cool > 0) {
        p.cool -= dt;
        p.disc.material.opacity = 0.18;
        p.ring.material.opacity = 0.18;
        p.arrows.visible = false;
      } else {
        p.disc.material.opacity = 0.5 + Math.sin(time * 4 + p.phase) * 0.2;
        p.ring.material.opacity = 0.65;
        p.arrows.visible = true;
        p.arrows.position.y = 0.9 + Math.sin(time * 3 + p.phase) * 0.12;
        p.arrows.rotation.y += dt * 1.5;
      }
      p.ring.rotation.z += dt * 0.8;
    }

    // lanterns glow pulse
    for (const g of lanternGlows) {
      g.material.opacity = 0.32 + Math.sin(time * 2.2 + g.position.x) * 0.08;
    }

    // koi
    for (const k of koi) {
      k.x += dt * k.speed;
      if (k.x > 40) k.x = -40;
      if (k.x < -40) k.x = 40;
      k.g.position.x = k.x;
      k.g.position.z = k.baseZ + Math.sin(time * 0.8 + k.phase) * 0.5;
      k.g.position.y = 0.15 + Math.sin(time * 1.5 + k.phase) * 0.02;
      const targetRot = k.speed > 0 ? 0 : Math.PI;
      k.g.rotation.y = dampAngle(k.g.rotation.y, targetRot, 1 - Math.exp(-4 * dt));
      k.g.rotation.z = Math.sin(time * 4 + k.phase) * 0.08;
    }

    // butterflies
    for (const b of butterflies) {
      b.phase += dt;
      const a = b.phase * 0.35;
      b.g.position.x = b.cx + Math.cos(a) * b.radius;
      b.g.position.z = b.cz + Math.sin(a * 1.3) * b.radius;
      b.g.position.y = b.y + Math.sin(b.phase * 2.2) * 0.3;
      b.g.rotation.y = -a * 0.8;
      for (let i = 0; i < b.wings.length; i++) {
        b.wings[i].rotation.y = (i === 0 ? -1 : 1) * (0.4 + Math.sin(time * 14 + b.phase) * 0.6);
      }
    }

    // clouds
    for (const c of clouds) {
      c.g.position.x += dt * c.speed;
      if (c.g.position.x > 120) c.g.position.x = -120;
    }

    // flags
    for (const f of flags) {
      f.g.rotation.y = Math.sin(time * 1.6 + f.phase) * 0.12;
      f.cloth.rotation.x = Math.sin(time * 2.2 + f.phase) * 0.05;
    }

    // motes
    for (const m of motes) {
      m.s.position.x = m.base.x + Math.sin(time * m.speed + m.phase) * 0.9;
      m.s.position.y = m.base.y + Math.sin(time * m.speed * 1.4 + m.phase) * 0.5;
      m.s.position.z = m.base.z + Math.cos(time * m.speed * 0.8 + m.phase) * 0.9;
      m.s.material.opacity = 0.25 + (Math.sin(time * 2 + m.phase) * 0.5 + 0.5) * 0.55;
    }

    for (const fn of animItems) fn(dt, time);
  }

  function dampAngle(a, b, t) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  return {
    scene,
    sun,
    update,
    orbs,
    pads,
    spawns: [{ x: -9, z: 9.5, facing: Math.PI / 2 }, { x: 9, z: 9.5, facing: -Math.PI / 2 }],
    heroSpots: [{ x: -3.2, z: 8.6, facing: 0.35 }, { x: 3.2, z: 8.6, facing: -0.35 }],
  };
}

// ---------------------------------------------------------------------------
// bridge
// ---------------------------------------------------------------------------
function buildBridge(scene) {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6a4a, roughness: 0.9 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x7a4f38, roughness: 0.9 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd94f52, roughness: 0.75 });
  const redDark = new THREE.MeshStandardMaterial({ color: 0xa93b42, roughness: 0.75 });
  const group = new THREE.Group();
  scene.add(group);

  const deckAt = (z) => bridgeHeight(0, z) ?? 0.2;
  const step = 0.54;
  for (let z = -8.2; z <= 8.2; z += step) {
    const y = bridgeHeight(0, z) ?? 0.2;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.13, step * 0.92), Math.random() > 0.5 ? woodMat : woodDark);
    plank.position.set(0, y, z);
    const slope = (deckAt(z + 0.3) - deckAt(z - 0.3)) / 0.6;
    plank.rotation.x = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }
  // side beams
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const z0 = -8.2 + i * 1.4;
      const z1 = Math.min(8.2, z0 + 1.4);
      const y0 = bridgeHeight(0, z0) ?? 0.2;
      const y1 = bridgeHeight(0, z1) ?? 0.2;
      const len = Math.hypot(z1 - z0, y1 - y0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.4, len), redDark);
      beam.position.set(s * 3.0, (y0 + y1) / 2 - 0.12, (z0 + z1) / 2);
      beam.rotation.x = Math.atan2(y1 - y0, z1 - z0);
      beam.castShadow = true;
      group.add(beam);
    }
    // railing posts
    for (let i = 0; i < 9; i++) {
      const z = -7.6 + i * 1.9;
      const y = bridgeHeight(0, z) ?? 0.2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.95, 8), redMat);
      post.position.set(s * 3.0, y + 0.44, z);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), redDark);
      cap.position.set(s * 3.0, y + 0.94, z);
      group.add(cap);
    }
    // top rail segments
    for (let i = 0; i < 9; i++) {
      const z0 = -8.2 + i * 1.85;
      const z1 = z0 + 1.85;
      const y0 = (bridgeHeight(0, z0) ?? 0.2) + 0.9;
      const y1 = (bridgeHeight(0, z1) ?? 0.2) + 0.9;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, Math.hypot(z1 - z0, y1 - y0)), redMat);
      rail.position.set(s * 3.0, (y0 + y1) / 2, (z0 + z1) / 2);
      rail.rotation.x = Math.atan2(y1 - y0, z1 - z0);
      rail.castShadow = true;
      group.add(rail);
    }
  }
  // entry stone steps
  for (const zs of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const stepM = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.12, 0.7), new THREE.MeshStandardMaterial({ color: 0xc3b8a5, roughness: 1 }));
      stepM.position.set(0, 0.08 + i * 0.1, zs * (8.6 + (1 - i) * 0.66));
      stepM.receiveShadow = true;
      group.add(stepM);
    }
  }
  return group;
}

// ---------------------------------------------------------------------------
// torii gate
// ---------------------------------------------------------------------------
function buildTorii(scene, x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  const red = new THREE.MeshStandardMaterial({ color: 0xe0524a, roughness: 0.7 });
  const redD = new THREE.MeshStandardMaterial({ color: 0xb73b3d, roughness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: 0x3b2f3a, roughness: 0.8 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xfff3dd, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.6, 10), black);
    base.position.set(s * 4.4, 0.3, 0);
    g.add(base);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 8.4, 12), red);
    pillar.position.set(s * 4.4, 4.4, 0);
    pillar.castShadow = true;
    g.add(pillar);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.5, 0.55), redD);
  nuki.position.y = 6.6;
  nuki.castShadow = true;
  g.add(nuki);
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.4, 0.45), red);
  shimaki.position.y = 7.55;
  g.add(shimaki);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.5, 0.7), black);
  kasagi.position.y = 8.15;
  kasagi.castShadow = true;
  g.add(kasagi);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.7), black);
    tip.position.set(s * 7.0, 8.28, 0);
    tip.rotation.z = s * 0.13;
    g.add(tip);
  }
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 0.16), cream);
  plaque.position.set(0, 7.55, 0.28);
  g.add(plaque);
  const plaqueRim = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 0.1), black);
  plaqueRim.position.set(0, 7.55, 0.22);
  g.add(plaqueRim);
  const plaqueText = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.55), new THREE.MeshBasicMaterial({ map: textTexture('SAKURA', '#5a3b46'), transparent: true }));
  plaqueText.position.set(0, 7.55, 0.375);
  g.add(plaqueText);
  // hanging lanterns
  for (const s of [-1, 1]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5), black);
    rope.position.set(s * 3.1, 6.1, 0.2);
    g.add(rope);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffaa55, emissiveIntensity: 0.6 }));
    lantern.scale.y = 1.25;
    lantern.position.set(s * 3.1, 5.35, 0.2);
    g.add(lantern);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), black);
    band.position.set(s * 3.1, 5.65, 0.2);
    g.add(band);
  }
  // rope with paper streamers
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8.5, 6), cream);
  rope.rotation.z = Math.PI / 2;
  rope.position.y = 6.6;
  g.add(rope);
  for (let i = 0; i < 5; i++) {
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.7), new THREE.MeshBasicMaterial({ color: 0xfffdf5, side: THREE.DoubleSide }));
    paper.position.set(-3.2 + i * 1.6, 6.15, 0.06);
    paper.rotation.z = (i % 2 ? 1 : -1) * 0.08;
    g.add(paper);
  }
  return g;
}

function textTexture(text, color = '#5a3b46') {
  const c = makeCanvas(256, 128);
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 128);
  x.fillStyle = color;
  x.font = '900 58px Fredoka, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 128, 68);
  return canvasTexture(c);
}

// ---------------------------------------------------------------------------
// shrine
// ---------------------------------------------------------------------------
function buildShrine(scene, x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  const red = new THREE.MeshStandardMaterial({ color: 0xc94a49, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf7efdf, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b3040, roughness: 0.8, flatShading: true });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5e42, roughness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xbbb2a2, roughness: 1 });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 7), stone);
  platform.position.y = 0.4;
  platform.receiveShadow = true;
  platform.castShadow = true;
  g.add(platform);
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 0.7), stone);
    step.position.set(0, 0.1 + i * 0.2, 4.1 + (2 - i) * 0.55);
    step.receiveShadow = true;
    g.add(step);
  }
  const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 5), white);
  hall.position.set(0, 2.4, -0.3);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);
  for (const sx of [-3.1, 3.1]) {
    for (const sz of [2.0, -2.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 3.5, 8), red);
      p.position.set(sx, 2.35, sz);
      p.castShadow = true;
      g.add(p);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.4, 0.5), red);
  beam.position.set(0, 4.0, 2.15);
  g.add(beam);
  // roof
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 3.6), dark);
  roofL.position.set(0, 4.8, 1.55);
  roofL.rotation.x = -0.38;
  roofL.castShadow = true;
  g.add(roofL);
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 3.6), dark);
  roofR.position.set(0, 4.8, -2.15);
  roofR.rotation.x = 0.38;
  roofR.castShadow = true;
  g.add(roofR);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.45, 0.6), dark);
  ridge.position.set(0, 5.62, -0.3);
  g.add(ridge);
  for (const s of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), dark);
    finial.position.set(s * 4.9, 5.8, -0.3);
    finial.rotation.z = s * 0.25;
    g.add(finial);
  }
  // offering box + bell
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.9), wood);
  box.position.set(0, 1.2, 2.9);
  box.castShadow = true;
  g.add(box);
  const slots = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.05), dark);
  slots.position.set(0, 1.5, 3.36);
  g.add(slots);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), new THREE.MeshStandardMaterial({ color: 0xe8d5a6 }));
  rope.position.set(0, 3.0, 2.4);
  g.add(rope);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b25c, metalness: 0.4, roughness: 0.5 }));
  bell.position.set(0, 3.95, 2.35);
  g.add(bell);
  return g;
}

function buildBanner(scene, x, z, text, bg, flags) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 6), new THREE.MeshStandardMaterial({ color: 0x6b5142 }));
  pole.position.y = 3.1;
  pole.castShadow = true;
  g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 4.4), new THREE.MeshBasicMaterial({ map: bannerTexture(text, bg), side: THREE.DoubleSide }));
  cloth.position.set(0.64, 3.7, 0);
  cloth.castShadow = true;
  g.add(cloth);
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 5), new THREE.MeshStandardMaterial({ color: 0x6b5142 }));
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0.6, 5.9, 0);
  g.add(topBar);
  flags.push({ g, cloth, phase: rnd(0, 6) });
}

function buildLantern(scene, x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  const stone = new THREE.MeshStandardMaterial({ color: 0xb0a89a, roughness: 1 });
  const moss = new THREE.MeshStandardMaterial({ color: 0x7f9a6e, roughness: 1 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.3, 6), stone);
  base.position.y = 0.15;
  base.castShadow = true;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 1.6, 6), stone);
  pole.position.y = 1.0;
  pole.castShadow = true;
  g.add(pole);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.2, 6), stone);
  plate.position.y = 1.85;
  g.add(plate);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffb45a, emissiveIntensity: 0.75 });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), lampMat);
  lamp.position.y = 2.2;
  g.add(lamp);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(0xffcf8a), color: 0xffcf8a, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38,
  }));
  glow.scale.set(1.6, 1.6, 1);
  glow.position.y = 2.2;
  g.add(glow);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.42, 6), stone);
  roof.position.y = 2.75;
  roof.castShadow = true;
  g.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), stone);
  finial.position.y = 3.0;
  g.add(finial);
  const mossy = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), moss);
  mossy.scale.set(1.2, 0.35, 0.8);
  mossy.position.set(0.1, 0.1, 0.4);
  g.add(mossy);
  return glow;
}

// ---------------------------------------------------------------------------
// trees
// ---------------------------------------------------------------------------
function makeCherryTree(scene, x, z, scale) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4a3a, roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 3.4, 8), trunkMat);
  trunk.position.y = 1.7;
  trunk.rotation.z = rnd(-0.06, 0.06);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);
  const branchMat = new THREE.MeshStandardMaterial({ color: 0x7a523f, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6), branchMat);
    const a = (i / 3) * Math.PI * 2 + rnd(-0.3, 0.3);
    b.position.set(Math.cos(a) * 0.7, 3.6 + i * 0.12, Math.sin(a) * 0.7);
    b.rotation.z = Math.cos(a) * 0.85;
    b.rotation.x = Math.sin(a) * 0.85;
    b.castShadow = true;
    g.add(b);
  }
  const shades = [0xffb6cd, 0xffa8c4, 0xffc8d9, 0xff98bb, 0xffd5e2];
  const canopy = new THREE.Group();
  canopy.position.y = 4.5;
  g.add(canopy);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : rnd(0.8, 1.9);
    const blob = new THREE.Mesh(
      new THREE.SphereGeometry(rnd(0.9, 1.5), 12, 9),
      new THREE.MeshStandardMaterial({ color: choose(shades), roughness: 1, flatShading: true }),
    );
    blob.position.set(Math.cos(a) * r, rnd(-0.2, 1.1) + (i === 0 ? 0.8 : 0), Math.sin(a) * r);
    blob.scale.y = rnd(0.7, 0.95);
    blob.castShadow = true;
    blob.receiveShadow = true;
    canopy.add(blob);
  }
  // fallen petal carpet
  const carpet = new THREE.Mesh(
    new THREE.CircleGeometry(rnd(2.2, 3.4), 20),
    new THREE.MeshBasicMaterial({ color: 0xffb6cd, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.y = 0.025;
  carpet.renderOrder = 2;
  g.add(carpet);
  // hanging blossoms
  for (let i = 0; i < 3; i++) {
    const petal = new THREE.Sprite(new THREE.SpriteMaterial({ map: petalTexture(0xffb0c8), transparent: true, depthWrite: false, opacity: 0.9 }));
    petal.scale.set(0.2, 0.16, 1);
    petal.position.set(rnd(-1.8, 1.8), rnd(2.6, 4.2), rnd(-1.8, 1.8));
    g.add(petal);
  }
  return { group: canopy, phase: rnd(0, 6) };
}

function makeGreenTree(scene, x, z, scale) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x73503f, roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 3.2, 8), trunkMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  g.add(trunk);
  const canopy = new THREE.Group();
  canopy.position.y = 4.1;
  g.add(canopy);
  const cols = [0x74b26a, 0x83c476, 0x639e5d, 0x92ce83];
  for (let i = 0; i < 5; i++) {
    const blob = new THREE.Mesh(
      new THREE.SphereGeometry(rnd(0.9, 1.6), 10, 8),
      new THREE.MeshStandardMaterial({ color: choose(cols), roughness: 1, flatShading: true }),
    );
    const a = (i / 5) * Math.PI * 2;
    blob.position.set(Math.cos(a) * rnd(0.4, 1.5), rnd(-0.3, 1.0), Math.sin(a) * rnd(0.4, 1.5));
    blob.scale.y = 0.9;
    blob.castShadow = true;
    canopy.add(blob);
  }
  return { group: canopy, phase: rnd(0, 6) };
}

function makeBamboo(scene, x, z, trees) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x7fb86a, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x6fae66, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const h = rnd(4, 7);
    const bx = rnd(-1.4, 1.4);
    const bz = rnd(-1.4, 1.4);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, h, 6), stalkMat);
    stalk.position.set(bx, h / 2, bz);
    stalk.rotation.z = rnd(-0.08, 0.08);
    stalk.castShadow = true;
    g.add(stalk);
    for (let j = 0; j < 3; j++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 3), leafMat);
      leaf.position.set(bx + rnd(-0.4, 0.4), h * (0.55 + j * 0.14), bz + rnd(-0.4, 0.4));
      leaf.rotation.set(rnd(-0.6, 0.6), rnd(0, 6), rnd(-0.8, 0.8));
      leaf.scale.set(0.7, 0.5, 1.4);
      leaf.castShadow = true;
      g.add(leaf);
    }
  }
  trees.push({ group: g, phase: rnd(0, 6) });
}

// ---------------------------------------------------------------------------
// jump pads / orbs / picnic
// ---------------------------------------------------------------------------
function buildJumpPad(scene, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const stone = new THREE.MeshStandardMaterial({ color: 0xbfb6a8, roughness: 1 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.22, 24), stone);
  base.position.y = 0.11;
  base.receiveShadow = true;
  g.add(base);
  const discMat = new THREE.MeshBasicMaterial({ color: 0x6ff2dc, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.16, 28), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.235;
  disc.renderOrder = 3;
  g.add(disc);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9ffff0, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.07, 8, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.26;
  g.add(ring);
  const arrows = new THREE.Group();
  arrows.position.y = 0.9;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 4), new THREE.MeshBasicMaterial({ color: 0x9ffff0 }));
    arrow.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6);
    arrows.add(arrow);
  }
  g.add(arrows);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(0x6ff2dc), color: 0x6ff2dc, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4,
  }));
  glow.scale.set(4, 2.2, 1);
  glow.position.y = 0.4;
  g.add(glow);
  return { group: g, pos: new THREE.Vector3(x, 0, z), disc, ring, arrows, cool: 0, phase: rnd(0, 6), radius: 1.35 };
}

function buildOrb(scene, x, z, kind, index) {
  const isPower = kind === 'power';
  const color = isPower ? 0xffd45c : 0xff8fb5;
  const g = new THREE.Group();
  const baseY = 1.5 + (index % 2) * 0.2;
  g.position.set(x, baseY, z);
  scene.add(g);
  const coreMat = new THREE.MeshBasicMaterial({ color });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), coreMat);
  g.add(core);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(color), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75,
  }));
  glow.scale.set(1.7, 1.7, 1);
  g.add(glow);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = Math.PI / 2.4;
  g.add(ring);
  let star = null;
  if (isPower) {
    star = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(0xfff1b0, true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    star.scale.set(0.5, 0.5, 1);
    g.add(star);
  } else {
    // heal cross
    for (const rot of [0, Math.PI / 2]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      bar.rotation.z = rot;
      bar.position.z = 0.27;
      g.add(bar);
    }
  }
  return {
    group: g, kind, active: true, respawn: 0, baseY, phase: rnd(0, 6), spawnT: 1,
    pos: new THREE.Vector3(x, baseY, z), star, ring, radius: 1.25,
    x, z,
  };
}

function buildPicnic(scene, x, z, rot) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  scene.add(g);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 2.4), new THREE.MeshStandardMaterial({ color: 0xff8fa9, roughness: 1 }));
  blanket.position.y = 0.04;
  blanket.receiveShadow = true;
  g.add(blanket);
  const checker = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.045, 2.0), new THREE.MeshStandardMaterial({ color: 0xfff4ea, roughness: 1 }));
  checker.position.y = 0.045;
  g.add(checker);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.65), new THREE.MeshStandardMaterial({ color: 0xb38555, roughness: 0.9 }));
  basket.position.set(0.9, 0.3, -0.4);
  basket.rotation.y = 0.3;
  basket.castShadow = true;
  g.add(basket);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8a5e3b }));
  handle.position.set(0.9, 0.58, -0.4);
  handle.rotation.set(0, 0.3, 0);
  g.add(handle);
  // dango plate
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.06, 16), new THREE.MeshStandardMaterial({ color: 0xfff8ee }));
  plate.position.set(-0.8, 0.08, 0.3);
  g.add(plate);
  for (let i = 0; i < 3; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 5), new THREE.MeshStandardMaterial({ color: 0xd9b985 }));
    stick.rotation.z = Math.PI / 2;
    stick.position.set(-0.8, 0.17, 0.15 + i * 0.14);
    g.add(stick);
    for (let j = 0; j < 3; j++) {
      const dango = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: [0xffd9e8, 0xfff4e2, 0xb7e6c8][j] }));
      dango.position.set(-1.02 + j * 0.18, 0.17, 0.15 + i * 0.14);
      g.add(dango);
    }
  }
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 9), new THREE.MeshStandardMaterial({ color: 0x7fa8a0 }));
  teapot.scale.y = 0.8;
  teapot.position.set(0.4, 0.2, 0.7);
  g.add(teapot);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 6), new THREE.MeshStandardMaterial({ color: 0x7fa8a0 }));
  spout.rotation.z = 1.0;
  spout.position.set(0.62, 0.26, 0.7);
  g.add(spout);
  return g;
}
