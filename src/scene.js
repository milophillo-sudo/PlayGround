import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createIntentionStage } from './intention-stage.js';

const LANE_COLORS = [
  '#4ff2ff', '#43d8ff', '#6aa8ff', '#9a86ff',
  '#c477ff', '#ff79dc', '#ff7fb5', '#ffb06e',
];

// INTENTION strips the field back to plain white circles on black. The stage
// carries all of the colour, so the lane language stays absolutely readable.
const INTENTION_LANE_COLORS = Array.from({ length: 8 }, () => '#ffffff');

// Sleeve is scarlet, hot, and fractured: cool white glass catches only at the
// needle-bright edges, while the lower field stays in deep crimson smoke.
const SLEEVE_LANE_COLORS = [
  '#ffb3c1', '#ff6f88', '#ff3b5c', '#ff1744',
  '#ff1744', '#ff3b5c', '#ff6f88', '#ffb3c1',
];


// SECULO SECULORUM bathes the field in temple gold, rose and candle cream.
const SECULO_LANE_COLORS = [
  '#ffe6a0', '#ffd166', '#ffb347', '#ff9b6a',
  '#ff8fb8', '#ffd166', '#ffe6a0', '#fff2c4',
];

// ECLIPSE: cyan-green light spilling out of a trapped computer screen.
const ECLIPSE_LANE_COLORS = [
  '#b8fff4', '#57ffe0', '#4ff2ff', '#8dff7a',
  '#8dff7a', '#4ff2ff', '#57ffe0', '#b8fff4',
];

// I MUST SAY NO: yellow police tape flanked by blue and red siren light.
const SAYNO_LANE_COLORS = [
  '#ffe680', '#ffd23f', '#4f9dff', '#ffd23f',
  '#ffd23f', '#4f9dff', '#ffd23f', '#ffe680',
];

// The boss field trades the neon palette for candlelight: mirror-symmetric
// crimson edges, gold inner lanes, and bone-white centres.
const BOSS_LANE_COLORS = [
  '#ff2d55', '#ff5e78', '#ff8a3d', '#ffd166',
  '#ffd166', '#ff8a3d', '#ff5e78', '#ff2d55',
];

// PLANET AND PLANTS: an orbital garden of gold, cyan and rose bands.
const PLANET_LANE_COLORS = [
  '#ffd166', '#ff8ad8', '#6fe8ff', '#b78cff',
  '#b78cff', '#6fe8ff', '#ff8ad8', '#ffd166',
];

// NO TRICK LEFT: the corrupted city's stolen palette -- white edges burned
// down through crimson to a black-red core.
const SECRET_LANE_COLORS = [
  '#ffdfe4', '#ff93a5', '#ff3557', '#b80028',
  '#b80028', '#ff3557', '#ff93a5', '#ffdfe4',
];

// 60 IN: lollipop candy stripes. Playable compact lanes 0..4 map onto physical
// lanes 1..5 so the five-lane field stays centred while outer slots hold the
// pink and mint candy edges.
const SIXTY_IN_LANE_COLORS = [
  '#ff9be3', '#ff7ad9', '#ffd166', '#62f2ff',
  '#b79cff', '#7dffb2', '#ffb06e', '#ffe6a8',
];

const SPACING = 1.75;
const ARC = 0.015;

// ---------------------------------------------------------------- textures
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function glowTexture() {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,255,255,.75)');
  g.addColorStop(0.55, 'rgba(255,255,255,.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c);
}
function ringTexture() {
  const [c, x] = canvas(512, 512);
  const cx = 256;
  x.translate(cx, cx);
  // soft halo
  const halo = x.createRadialGradient(0, 0, 110, 0, 0, 250);
  halo.addColorStop(0, 'rgba(255,255,255,0)');
  halo.addColorStop(0.55, 'rgba(255,255,255,.03)');
  halo.addColorStop(0.76, 'rgba(255,255,255,.14)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = halo; x.beginPath(); x.arc(0, 0, 252, 0, Math.PI * 2); x.fill();

  // dashed crown
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.55)';
  x.lineWidth = 4;
  x.setLineDash([32, 30]);
  x.shadowColor = '#fff';
  x.shadowBlur = 14;
  x.beginPath(); x.arc(0, 0, 227, 0, Math.PI * 2); x.stroke();
  x.restore();

  // main thick ring
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.98)';
  x.lineWidth = 15;
  x.shadowColor = '#fff';
  x.shadowBlur = 26;
  x.beginPath(); x.arc(0, 0, 174, 0, Math.PI * 2); x.stroke();
  x.restore();

  // inner fine ring
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.42)';
  x.lineWidth = 3;
  x.beginPath(); x.arc(0, 0, 126, 0, Math.PI * 2); x.stroke();
  x.restore();

  // cardinal ticks
  for (let i = 0; i < 4; i++) {
    x.save(); x.rotate(i * Math.PI / 2);
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5;
    x.shadowColor = '#fff'; x.shadowBlur = 12;
    x.beginPath(); x.moveTo(0, -226); x.lineTo(0, -196); x.stroke();
    x.restore();
  }
  // center dot
  x.save();
  x.fillStyle = 'rgba(255,255,255,.85)';
  x.shadowColor = '#fff'; x.shadowBlur = 20;
  x.beginPath(); x.arc(0, 0, 5, 0, Math.PI * 2); x.fill();
  x.restore();
  return tex(c);
}
function laneLineTexture() {
  const [c, x] = canvas(96, 1024);
  const grad = x.createLinearGradient(0, 1024, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,.95)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.55)');
  grad.addColorStop(0.78, 'rgba(255,255,255,.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.strokeStyle = grad;
  x.lineWidth = 7;
  x.shadowColor = '#fff';
  x.shadowBlur = 22;
  x.beginPath(); x.moveTo(48, 1024); x.lineTo(48, 6); x.stroke();
  x.shadowBlur = 6;
  x.lineWidth = 2;
  x.strokeStyle = 'rgba(255,255,255,.95)';
  x.beginPath(); x.moveTo(48, 1024); x.lineTo(48, 6); x.stroke();
  return tex(c);
}
function beamTexture() {
  const [c, x] = canvas(192, 1024);
  const g = x.createLinearGradient(0, 1024, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,.34)');
  g.addColorStop(0.5, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 192, 1024);
  const h = x.createLinearGradient(0, 0, 192, 0);
  h.addColorStop(0, 'rgba(255,255,255,0)');
  h.addColorStop(0.32, 'rgba(255,255,255,.5)');
  h.addColorStop(0.5, 'rgba(255,255,255,1)');
  h.addColorStop(0.68, 'rgba(255,255,255,.5)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = h; x.fillRect(0, 0, 192, 1024);
  return tex(c);
}
function noteTexture() {
  const [c, x] = canvas(256, 256);
  const cx = 128;
  x.translate(cx, cx);

  // soft halo so the note reads as a glowing orb at distance
  const halo = x.createRadialGradient(0, 0, 14, 0, 0, 124);
  halo.addColorStop(0, 'rgba(255,255,255,.66)');
  halo.addColorStop(0.42, 'rgba(255,255,255,.2)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = halo; x.beginPath(); x.arc(0, 0, 124, 0, Math.PI * 2); x.fill();

  // broken outer ring: four arcs centred on the diagonals leave clean cardinal
  // windows for the tick marks, giving the note a layered, instrument-like face
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.72)';
  x.lineWidth = 8;
  x.lineCap = 'round';
  x.shadowColor = '#fff'; x.shadowBlur = 18;
  for (let i = 0; i < 4; i++) {
    x.save();
    x.rotate(i * Math.PI / 2 + Math.PI / 4);
    x.beginPath(); x.arc(0, 0, 100, -0.56, 0.56); x.stroke();
    x.restore();
  }
  x.restore();

  // main circle: the note mirrors the ring that marks the hit position
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.98)';
  x.lineWidth = 15;
  x.shadowColor = '#fff'; x.shadowBlur = 28;
  x.beginPath(); x.arc(0, 0, 78, 0, Math.PI * 2); x.stroke();
  x.restore();

  // fine inner orbit, split into soft dashed segments
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.62)';
  x.lineWidth = 3.5;
  x.shadowColor = '#fff'; x.shadowBlur = 10;
  x.setLineDash([20, 9]);
  x.beginPath(); x.arc(0, 0, 52, 0, Math.PI * 2); x.stroke();
  x.restore();

  // cardinal ticks echo the hit ring and frame the core
  for (let i = 0; i < 4; i++) {
    x.save(); x.rotate(i * Math.PI / 2);
    x.strokeStyle = 'rgba(255,255,255,.95)';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.shadowColor = '#fff'; x.shadowBlur = 12;
    x.beginPath(); x.moveTo(0, -112); x.lineTo(0, -92); x.stroke();
    x.restore();
  }

  // small diagonal satellites
  x.save();
  x.fillStyle = 'rgba(255,255,255,.9)';
  x.shadowColor = '#fff'; x.shadowBlur = 10;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    x.beginPath(); x.arc(Math.cos(a) * 66, Math.sin(a) * 66, 3.6, 0, Math.PI * 2); x.fill();
  }
  x.restore();

  // faceted diamond core with a bright centre
  x.save();
  x.rotate(Math.PI / 4);
  const diamond = x.createRadialGradient(0, 0, 2, 0, 0, 36);
  diamond.addColorStop(0, 'rgba(255,255,255,.98)');
  diamond.addColorStop(0.5, 'rgba(255,255,255,.45)');
  diamond.addColorStop(1, 'rgba(255,255,255,.08)');
  x.fillStyle = diamond;
  x.strokeStyle = 'rgba(255,255,255,.92)';
  x.lineWidth = 3.5;
  x.shadowColor = '#fff'; x.shadowBlur = 16;
  const r = 28;
  x.beginPath();
  x.moveTo(0, -r); x.lineTo(r, 0); x.lineTo(0, r); x.lineTo(-r, 0);
  x.closePath(); x.fill(); x.stroke();
  x.restore();

  const core = x.createRadialGradient(0, 0, 0, 0, 0, 18);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.55, 'rgba(255,255,255,.72)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = core;
  x.beginPath(); x.arc(0, 0, 18, 0, Math.PI * 2); x.fill();

  return tex(c);
}
function noteOrbitTexture() {
  // A deliberately asymmetric orbit layer that spins around the note. Its
  // broken arcs and trailing nodes make the rotation legible at a glance.
  const [c, x] = canvas(256, 256);
  x.translate(128, 128);
  x.lineCap = 'round';
  x.shadowColor = '#fff';

  x.save();
  x.strokeStyle = 'rgba(255,255,255,.92)';
  x.lineWidth = 5;
  x.shadowBlur = 14;
  x.beginPath(); x.arc(0, 0, 108, -1.18, 0.28); x.stroke();
  x.restore();

  x.save();
  x.strokeStyle = 'rgba(255,255,255,.58)';
  x.lineWidth = 3;
  x.shadowBlur = 10;
  x.beginPath(); x.arc(0, 0, 116, 0.78, 1.5); x.stroke();
  x.beginPath(); x.arc(0, 0, 100, 2.12, 2.82); x.stroke();
  x.restore();

  x.save();
  x.fillStyle = 'rgba(255,255,255,.95)';
  x.shadowBlur = 12;
  const nodes = [
    [Math.cos(0.5) * 108, Math.sin(0.5) * 108, 3.2],
    [Math.cos(1.72) * 116, Math.sin(1.72) * 116, 2.6],
    [Math.cos(3.04) * 100, Math.sin(3.04) * 100, 2.2],
    [Math.cos(-1.48) * 108, Math.sin(-1.48) * 108, 2.4],
  ];
  for (const [nx, ny, nr] of nodes) {
    x.beginPath(); x.arc(nx, ny, nr, 0, Math.PI * 2); x.fill();
  }
  x.restore();

  return tex(c);
}
function holdTexture() {
  const [c, x] = canvas(128, 512);
  const g = x.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.22, 'rgba(255,255,255,.35)');
  g.addColorStop(0.5, 'rgba(255,255,255,.95)');
  g.addColorStop(0.78, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 512);
  x.fillStyle = 'rgba(255,255,255,.95)'; x.shadowColor = '#fff'; x.shadowBlur = 18;
  x.fillRect(48, 0, 32, 512);
  // soft ends
  const v = x.createLinearGradient(0, 0, 0, 512);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(0.08, 'rgba(255,255,255,1)');
  v.addColorStop(0.92, 'rgba(255,255,255,1)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = v; x.fillRect(0, 0, 128, 512);
  return tex(c);
}
// Hard-edged luminous circle used for tap splash particles and judgement rings.
function circleTexture() {
  const [c, x] = canvas(128, 128);
  x.translate(64, 64);
  x.strokeStyle = 'rgba(255,255,255,.98)';
  x.lineWidth = 11;
  x.shadowColor = '#fff'; x.shadowBlur = 18;
  x.beginPath(); x.arc(0, 0, 36, 0, Math.PI * 2); x.stroke();
  x.shadowBlur = 8;
  x.lineWidth = 3;
  x.strokeStyle = 'rgba(255,255,255,.62)';
  x.beginPath(); x.arc(0, 0, 52, 0, Math.PI * 2); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.92)';
  x.beginPath(); x.arc(0, 0, 7, 0, Math.PI * 2); x.fill();
  return tex(c);
}
// Faceted hollow diamond for the pulse that leaves every hit ring.
function diamondTexture() {
  const [c, x] = canvas(256, 256);
  x.translate(128, 128);
  x.rotate(Math.PI / 4);
  x.shadowColor = '#fff'; x.shadowBlur = 22;
  x.strokeStyle = 'rgba(255,255,255,.98)';
  x.lineWidth = 13;
  x.strokeRect(-66, -66, 132, 132);
  x.shadowBlur = 9;
  x.strokeStyle = 'rgba(255,255,255,.55)';
  x.lineWidth = 4;
  x.strokeRect(-86, -86, 172, 172);
  x.fillStyle = 'rgba(255,255,255,.13)';
  x.fillRect(-58, -58, 116, 116);
  x.fillStyle = 'rgba(255,255,255,.95)';
  x.shadowBlur = 16;
  x.beginPath(); x.arc(0, 0, 9, 0, Math.PI * 2); x.fill();
  return tex(c);
}
// Four-point star used by the orbital stage, celebration zoom-outs, and drops.
function starTexture() {
  const [c, x] = canvas(128, 128);
  x.translate(64, 64);
  x.fillStyle = 'rgba(255,255,255,.98)';
  x.shadowColor = '#fff'; x.shadowBlur = 18;
  x.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 13 : 54;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i) x.lineTo(px, py); else x.moveTo(px, py);
  }
  x.closePath(); x.fill();
  const core = x.createRadialGradient(0, 0, 0, 0, 0, 13);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = core;
  x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.fill();
  return tex(c);
}
// Painted equirectangular planet band for the PLANET AND PLANTS stage.
function planetTexture(seed, palette) {
  const [c, x] = canvas(512, 256);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const base = x.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, palette[0]);
  base.addColorStop(0.42, palette[1]);
  base.addColorStop(0.72, palette[2]);
  base.addColorStop(1, palette[3]);
  x.fillStyle = base; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 16; i++) {
    const y = rand() * 256;
    const h = 3 + rand() * 18;
    x.globalAlpha = 0.18 + rand() * 0.22;
    x.fillStyle = palette[Math.floor(rand() * palette.length)];
    x.beginPath();
    x.ellipse(rand() * 512, y, 90 + rand() * 180, h, 0, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 7; i++) {
    x.globalAlpha = 0.24 + rand() * 0.2;
    x.fillStyle = i % 2 ? '#fff2c8' : palette[i % palette.length];
    x.beginPath();
    x.ellipse(rand() * 512, 34 + rand() * 188, 20 + rand() * 54, 8 + rand() * 16, (rand() - .5) * .4, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
  const limb = x.createRadialGradient(256, 112, 24, 256, 128, 270);
  limb.addColorStop(0, 'rgba(255,255,255,.16)');
  limb.addColorStop(0.58, 'rgba(0,0,0,0)');
  limb.addColorStop(1, 'rgba(2,4,16,.82)');
  x.fillStyle = limb; x.fillRect(0, 0, 512, 256);
  return tex(c);
}
function cityTexture(seed, horizon) {
  const [c, x] = canvas(2048, 512);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  x.clearRect(0, 0, 2048, 512);
  // atmospheric haze behind the silhouette
  const haze = x.createLinearGradient(0, 150, 0, 512);
  haze.addColorStop(0, 'rgba(80,190,255,0)');
  haze.addColorStop(0.7, 'rgba(60,150,255,.09)');
  haze.addColorStop(1, 'rgba(255,110,200,.08)');
  x.fillStyle = haze; x.fillRect(0, 0, 2048, 512);

  let px = -40;
  while (px < 2088) {
    const w = 24 + Math.floor(rand() * 74);
    const h = 90 + Math.floor(rand() * 300);
    const top = 512 - h;
    x.save();
    // dark block mass keeps buildings readable over the nebula
    x.fillStyle = 'rgba(3,8,24,.82)';
    x.fillRect(px, top, w, h);
    // neon rim
    x.strokeStyle = rand() < 0.28 ? 'rgba(255,120,200,.7)' : 'rgba(70,210,255,.55)';
    x.lineWidth = 2;
    x.shadowColor = x.strokeStyle; x.shadowBlur = 10;
    x.strokeRect(px + 1, top + 1, w - 2, h - 2);
    x.shadowBlur = 0;
    // lit windows
    const cols = Math.max(1, Math.floor((w - 10) / 12));
    const rows = Math.max(2, Math.floor((h - 16) / 17));
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if (rand() < 0.64) continue;
        x.fillStyle = rand() < 0.22
          ? 'rgba(255,205,130,.9)'
          : rand() < 0.5 ? 'rgba(120,235,255,.85)' : 'rgba(255,120,195,.8)';
        x.fillRect(px + 6 + cx * 12, top + 9 + ry * 17, 4, 6);
      }
    }
    // antenna / roof light
    if (rand() < 0.45) {
      x.strokeStyle = 'rgba(150,225,255,.65)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px + w * 0.5, top); x.lineTo(px + w * 0.5, top - 18 - rand() * 34); x.stroke();
      x.fillStyle = 'rgba(255,90,150,.95)';
      x.fillRect(px + w * 0.5 - 1.5, top - 22 - rand() * 30, 3, 3);
    }
    x.restore();
    px += w + 3 + Math.floor(rand() * 11);
  }
  if (horizon) {
    const g = x.createLinearGradient(0, 360, 0, 512);
    g.addColorStop(0, 'rgba(255,140,90,0)');
    g.addColorStop(1, 'rgba(255,140,90,.12)');
    x.fillStyle = g; x.fillRect(0, 300, 2048, 212);
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// NO TRICK LEFT: the city after it has been swallowed by the red corruption.
// Broken rooflines, fractured seams, sparse red/white windows and heavy
// horizontal static replace the neon skyline of the normal night city.
function corruptCityTexture(seed, horizon) {
  const [c, x] = canvas(2048, 512);
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  x.clearRect(0, 0, 2048, 512);
  const haze = x.createLinearGradient(0, 120, 0, 512);
  haze.addColorStop(0, 'rgba(255,20,55,0)');
  haze.addColorStop(0.72, 'rgba(190,8,34,.12)');
  haze.addColorStop(1, 'rgba(255,40,70,.2)');
  x.fillStyle = haze; x.fillRect(0, 0, 2048, 512);

  let px = -50;
  while (px < 2100) {
    const w = 26 + Math.floor(rand() * 82);
    const h = 80 + Math.floor(rand() * 330);
    const top = 512 - h;
    x.save();
    // darkened building mass
    x.fillStyle = rand() < 0.35 ? 'rgba(24,2,7,.94)' : 'rgba(10,1,4,.94)';
    x.fillRect(px, top, w, h);
    // bitten-away corners and collapsed sections
    if (rand() < 0.7) {
      x.clearRect(px + w * (rand() < 0.5 ? 0 : 0.6), top, w * 0.4, 12 + rand() * 36);
    }
    if (rand() < 0.4) {
      x.clearRect(px + w * 0.28, top + 20 + rand() * 40, w * 0.32, 6 + rand() * 20);
    }
    // red neon rim, uneven and flickering
    x.strokeStyle = rand() < 0.3 ? 'rgba(255,210,220,.6)' : 'rgba(255,38,68,.72)';
    x.lineWidth = 2;
    x.shadowColor = '#ff1744'; x.shadowBlur = 12;
    x.beginPath();
    x.moveTo(px + 1, top + h);
    x.lineTo(px + 1, top + 4 + rand() * 14);
    x.lineTo(px + w - 2, top + 4 + rand() * 14);
    x.lineTo(px + w - 2, top + h);
    x.stroke();
    x.shadowBlur = 0;
    // cracked diagonal seams across the facade
    if (rand() < 0.55) {
      x.strokeStyle = 'rgba(255,42,74,.5)'; x.lineWidth = 1.5;
      const sx = px + 4 + rand() * (w - 8);
      x.beginPath();
      x.moveTo(sx, top + 10);
      x.lineTo(sx + (rand() - .5) * 28, top + h * (0.35 + rand() * 0.3));
      x.lineTo(sx + (rand() - .5) * 40, top + h);
      x.stroke();
    }
    // windows: mostly dead, a few crimson/white survivors
    const cols = Math.max(1, Math.floor((w - 10) / 13));
    const rows = Math.max(2, Math.floor((h - 16) / 18));
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if (rand() < 0.83) continue;
        x.fillStyle = rand() < 0.2
          ? 'rgba(255,238,240,.9)'
          : rand() < 0.55 ? 'rgba(255,46,78,.9)' : 'rgba(255,112,128,.75)';
        x.fillRect(px + 6 + cx * 13, top + 10 + ry * 18, 5, 7);
      }
    }
    // jagged antenna / mast
    if (rand() < 0.5) {
      x.strokeStyle = 'rgba(255,80,104,.7)'; x.lineWidth = 1.4;
      const ax = px + w * (0.25 + rand() * 0.5);
      const ah = 16 + rand() * 40;
      x.beginPath(); x.moveTo(ax, top + 5); x.lineTo(ax + (rand() - .5) * 16, top - ah); x.stroke();
      x.fillStyle = 'rgba(255,230,234,.92)';
      x.fillRect(ax - 1.5, top - ah, 3, 3);
    }
    x.restore();
    px += w + 3 + Math.floor(rand() * 16);
  }
  // horizontal corruption tears / static bands
  for (let i = 0; i < 24; i++) {
    const y = 30 + rand() * 440;
    x.fillStyle = rand() < 0.3 ? 'rgba(255,235,238,.16)' : 'rgba(255,30,62,.2)';
    x.fillRect(rand() * 1200, y, 120 + rand() * 760, 1 + rand() * 3);
  }
  if (horizon) {
    const g = x.createLinearGradient(0, 330, 0, 512);
    g.addColorStop(0, 'rgba(255,20,55,0)');
    g.addColorStop(1, 'rgba(255,36,70,.2)');
    x.fillStyle = g; x.fillRect(0, 280, 2048, 232);
  }
  const tx = tex(c);
  tx.wrapS = THREE.RepeatWrapping;
  tx.wrapT = THREE.ClampToEdgeWrapping;
  return tx;
}

function clockFaceTexture() {
  const [c, x] = canvas(1024, 1024);
  x.translate(512, 512);
  const haze = x.createRadialGradient(0, 0, 60, 0, 0, 505);
  haze.addColorStop(0, 'rgba(255,255,255,.03)');
  haze.addColorStop(0.55, 'rgba(255,255,255,.01)');
  haze.addColorStop(0.82, 'rgba(255,255,255,.08)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = haze;
  x.beginPath(); x.arc(0, 0, 505, 0, Math.PI * 2); x.fill();

  // outer and inner rims
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 5;
  x.shadowColor = '#fff'; x.shadowBlur = 28;
  x.beginPath(); x.arc(0, 0, 470, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 440, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = 2;
  x.setLineDash([7, 18]);
  x.beginPath(); x.arc(0, 0, 344, 0, Math.PI * 2); x.stroke();
  x.restore();

  // 60 minute ticks, with heavier hour marks
  for (let i = 0; i < 60; i++) {
    const hour = i % 5 === 0;
    x.save();
    x.rotate(i * Math.PI / 30);
    x.strokeStyle = hour ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.3)';
    x.lineWidth = hour ? 7 : 2;
    x.shadowColor = '#fff'; x.shadowBlur = hour ? 18 : 7;
    x.beginPath();
    x.moveTo(0, -468);
    x.lineTo(0, -(hour ? 414 : 444));
    x.stroke();
    x.restore();
  }

  // four cardinal diamonds make the face read as a clock, not an orbit ring
  for (let i = 0; i < 4; i++) {
    x.save();
    x.rotate(i * Math.PI / 2);
    x.fillStyle = 'rgba(255,255,255,.82)';
    x.shadowColor = '#fff'; x.shadowBlur = 22;
    x.beginPath();
    x.moveTo(0, -500); x.lineTo(13, -516); x.lineTo(0, -532); x.lineTo(-13, -516);
    x.closePath(); x.fill();
    x.restore();
  }

  return tex(c);
}

function clockDialTexture() {
  const [c, x] = canvas(512, 512);
  x.translate(256, 256);

  const halo = x.createRadialGradient(0, 0, 40, 0, 0, 250);
  halo.addColorStop(0, 'rgba(255,255,255,.05)');
  halo.addColorStop(0.7, 'rgba(255,255,255,.02)');
  halo.addColorStop(0.92, 'rgba(255,255,255,.16)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = halo;
  x.beginPath(); x.arc(0, 0, 250, 0, Math.PI * 2); x.fill();

  x.strokeStyle = 'rgba(255,255,255,.42)'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 206, 0, Math.PI * 2); x.stroke();

  // 12 hour notches plus a bright pointer blade, so the spin reads clearly.
  for (let i = 0; i < 12; i++) {
    const major = i % 3 === 0;
    x.save();
    x.rotate(i * Math.PI / 6);
    x.strokeStyle = major ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.3)';
    x.lineWidth = major ? 4 : 1.5;
    x.beginPath(); x.moveTo(0, -204); x.lineTo(0, major ? -172 : -188); x.stroke();
    x.restore();
  }
  x.save();
  x.shadowColor = '#fff'; x.shadowBlur = 22;
  x.fillStyle = 'rgba(255,255,255,.95)';
  x.beginPath();
  x.moveTo(-7, -16); x.lineTo(0, -196); x.lineTo(7, -16);
  x.closePath(); x.fill();
  x.beginPath(); x.arc(0, 0, 11, 0, Math.PI * 2); x.fill();
  x.restore();
  return tex(c);
}

function clockHandTexture() {
  const [c, x] = canvas(128, 1024);
  // A tapered light blade: wide at the hub, needle-sharp at the tip.
  const g = x.createLinearGradient(0, 1024, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,.6)');
  g.addColorStop(0.5, 'rgba(255,255,255,.95)');
  g.addColorStop(0.9, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,.2)');
  x.fillStyle = g;
  x.shadowColor = '#fff'; x.shadowBlur = 22;
  x.beginPath();
  x.moveTo(64 - 17, 1010);
  x.lineTo(64 - 6, 120);
  x.lineTo(64, 34);
  x.lineTo(64 + 6, 120);
  x.lineTo(64 + 17, 1010);
  x.closePath();
  x.fill();
  // bright counterweight and tip
  x.shadowBlur = 28;
  x.fillStyle = 'rgba(255,255,255,1)';
  x.beginPath(); x.arc(64, 72, 15, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(64, 942, 20, 0, Math.PI * 2); x.fill();
  return tex(c);
}

function floatNoteTexture() {
  const [c, x] = canvas(256, 256);
  x.translate(128, 128);
  x.shadowColor = '#fff';
  x.shadowBlur = 26;
  x.fillStyle = 'rgba(255,255,255,.98)';
  x.save();
  x.rotate(-0.22);
  // note head
  x.beginPath();
  x.ellipse(-8, 56, 30, 21, -0.18, 0, Math.PI * 2);
  x.fill();
  // stem
  x.fillRect(16, -84, 8, 140);
  // flag
  x.beginPath();
  x.moveTo(24, -84);
  x.bezierCurveTo(82, -62, 86, 6, 38, 32);
  x.bezierCurveTo(68, -6, 56, -50, 24, -60);
  x.closePath();
  x.fill();
  x.restore();
  return tex(c);
}

function pendulumRodTexture() {
  const [c, x] = canvas(64, 1024);
  const g = x.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,255,255,.06)');
  g.addColorStop(0.38, 'rgba(255,255,255,.62)');
  g.addColorStop(0.52, 'rgba(255,255,255,1)');
  g.addColorStop(0.66, 'rgba(255,255,255,.58)');
  g.addColorStop(1, 'rgba(255,255,255,.06)');
  x.fillStyle = g;
  x.shadowColor = '#fff';
  x.shadowBlur = 12;
  x.fillRect(27, 26, 10, 972);
  // finial at the bob end and the pivot counterweight
  x.shadowBlur = 22;
  x.beginPath(); x.arc(32, 44, 15, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(32, 982, 25, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.8)';
  x.lineWidth = 3;
  x.beginPath(); x.arc(32, 982, 25, 0, Math.PI * 2); x.stroke();
  return tex(c);
}

// ---------------------------------------------------------------- gothic set
// The boss stage is a procedural gothic nave. Everything is drawn with canvas
// textures or low-poly primitives so the whole cathedral stays inside the same
// draw-call budget as the neon tracks.
function gothicWindowTexture(seed = 1) {
  const [c, x] = canvas(256, 512);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  x.clearRect(0, 0, 256, 512);
  // pointed arch silhouette
  x.save();
  x.beginPath();
  x.moveTo(12, 512); x.lineTo(12, 206);
  x.bezierCurveTo(18, 104, 82, 38, 128, 10);
  x.bezierCurveTo(174, 38, 238, 104, 244, 206);
  x.lineTo(244, 512); x.closePath();
  x.clip();

  x.fillStyle = 'rgba(4,5,14,.96)'; x.fillRect(0, 0, 256, 512);
  // jewel panes: tall lancets and diamond quarries
  const palette = ['#ff4d6d', '#ff9a5e', '#ffd27a', '#4ff2ff', '#9b6bff', '#ff6fb5'];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 8; row++) {
      const hue = palette[(col + row + seed) % palette.length];
      x.globalAlpha = 0.32 + rand() * 0.28;
      x.fillStyle = hue;
      const x0 = 20 + col * 56 + (row % 2) * 12;
      const y0 = 160 + row * 44;
      x.beginPath();
      x.moveTo(x0 + 22, y0);
      x.lineTo(x0 + 44, y0 + 20);
      x.lineTo(x0 + 22, y0 + 40);
      x.lineTo(x0, y0 + 20);
      x.closePath(); x.fill();
    }
  }
  // glowing lancet at the centre
  const glass = x.createLinearGradient(0, 40, 0, 512);
  glass.addColorStop(0, 'rgba(255,240,190,.9)');
  glass.addColorStop(0.35, 'rgba(255,150,120,.55)');
  glass.addColorStop(1, 'rgba(120,70,190,.32)');
  x.globalAlpha = 1;
  x.fillStyle = glass;
  x.beginPath();
  x.moveTo(102, 512); x.lineTo(102, 190);
  x.quadraticCurveTo(108, 118, 128, 92);
  x.quadraticCurveTo(148, 118, 154, 190);
  x.lineTo(154, 512); x.closePath(); x.fill();

  // lead tracery
  x.strokeStyle = 'rgba(8,8,18,.92)'; x.lineWidth = 7;
  for (let col = 1; col < 4; col++) { x.beginPath(); x.moveTo(20 + col * 56, 150); x.lineTo(20 + col * 56, 512); x.stroke(); }
  for (let row = 1; row < 8; row++) { x.beginPath(); x.moveTo(14, 160 + row * 44); x.lineTo(242, 160 + row * 44); x.stroke(); }
  x.lineWidth = 5;
  x.beginPath(); x.arc(128, 182, 58, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(128, 182, 30, 0, Math.PI * 2); x.stroke();

  // bright stone rim
  x.restore();
  x.save();
  x.strokeStyle = 'rgba(255,226,160,.92)';
  x.lineWidth = 7;
  x.shadowColor = '#ffd27a'; x.shadowBlur = 18;
  x.beginPath();
  x.moveTo(12, 512); x.lineTo(12, 206);
  x.bezierCurveTo(18, 104, 82, 38, 128, 10);
  x.bezierCurveTo(174, 38, 238, 104, 244, 206);
  x.lineTo(244, 512);
  x.stroke();
  x.restore();
  return tex(c);
}

function roseWindowTexture() {
  const [c, x] = canvas(1024, 1024);
  x.translate(512, 512);
  const palette = ['#ff4d6d', '#ffb45e', '#ffd27a', '#4ff2ff', '#9b6bff', '#ff6fb5'];
  // outer halo
  const halo = x.createRadialGradient(0, 0, 260, 0, 0, 500);
  halo.addColorStop(0, 'rgba(255,255,255,0)');
  halo.addColorStop(0.82, 'rgba(255,210,122,.12)');
  halo.addColorStop(1, 'rgba(255,210,122,0)');
  x.fillStyle = halo;
  x.beginPath(); x.arc(0, 0, 500, 0, Math.PI * 2); x.fill();

  // 12 petals
  for (let i = 0; i < 12; i++) {
    x.save();
    x.rotate(i * Math.PI / 6);
    const g = x.createRadialGradient(0, -210, 20, 0, -300, 150);
    g.addColorStop(0, palette[i % palette.length]);
    g.addColorStop(0.62, 'rgba(255,235,190,.75)');
    g.addColorStop(1, 'rgba(20,12,40,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, -118);
    x.bezierCurveTo(116, -206, 96, -356, 0, -414);
    x.bezierCurveTo(-96, -356, -116, -206, 0, -118);
    x.closePath(); x.fill();
    x.strokeStyle = 'rgba(10,8,20,.9)'; x.lineWidth = 7;
    x.stroke();
    x.strokeStyle = 'rgba(255,226,160,.75)'; x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -148); x.quadraticCurveTo(50, -250, 0, -380);
    x.stroke();
    x.restore();
  }
  // concentric rings
  x.strokeStyle = 'rgba(255,226,160,.9)';
  x.shadowColor = '#ffd27a'; x.shadowBlur = 18;
  for (const r of [414, 286, 168, 82]) {
    x.lineWidth = r === 414 ? 12 : 7;
    x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke();
  }
  // 24 small oculi between rings
  for (let i = 0; i < 24; i++) {
    x.save(); x.rotate(i * Math.PI / 12);
    x.fillStyle = palette[i % palette.length];
    x.shadowColor = palette[i % palette.length]; x.shadowBlur = 16;
    x.beginPath(); x.arc(0, -352, 22, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  // central eye
  const core = x.createRadialGradient(0, 0, 0, 0, 0, 78);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.4, 'rgba(255,220,150,.8)');
  core.addColorStop(1, 'rgba(255,90,120,0)');
  x.fillStyle = core;
  x.beginPath(); x.arc(0, 0, 78, 0, Math.PI * 2); x.fill();
  return tex(c);
}

// Dark ashlar stone for the nave walls. The blocks are deliberately low
// contrast: the walls should frame the stained glass, not compete with it.
function naveWallTexture(seed = 1) {
  const [c, x] = canvas(512, 512);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  x.fillStyle = '#090711';
  x.fillRect(0, 0, 512, 512);
  const rows = 8, cols = 5;
  const bw = 512 / cols, bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const v = 16 + rand() * 14;
      x.fillStyle = `rgb(${Math.round(v + 4)},${Math.round(v + 1)},${Math.round(v + 12)})`;
      x.fillRect(col * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      // a faint warm edge catches the candlelight
      x.strokeStyle = `rgba(190,160,190,${0.035 + rand() * 0.04})`;
      x.lineWidth = 1;
      x.strokeRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  // tall pilaster shadows break up the tiling
  for (let i = 0; i < 4; i++) {
    const g = x.createLinearGradient(i * 128, 0, i * 128 + 128, 0);
    g.addColorStop(0, 'rgba(0,0,0,.34)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.22)');
    x.fillStyle = g;
    x.fillRect(i * 128, 0, 128, 512);
  }
  for (let i = 0; i < 80; i++) {
    x.fillStyle = `rgba(255,210,150,${0.01 + rand() * 0.025})`;
    x.fillRect(rand() * 512, rand() * 512, 1 + rand() * 2, 1 + rand() * 2);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function bossClockTexture() {
  const [c, x] = canvas(2048, 2048);
  const cx = 1024;
  x.translate(cx, cx);
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  // deep face wash
  const wash = x.createRadialGradient(0, 0, 80, 0, 0, 980);
  wash.addColorStop(0, 'rgba(60,24,44,.18)');
  wash.addColorStop(0.72, 'rgba(18,8,26,.32)');
  wash.addColorStop(0.95, 'rgba(255,190,100,.1)');
  wash.addColorStop(1, 'rgba(255,190,100,0)');
  x.fillStyle = wash;
  x.beginPath(); x.arc(0, 0, 980, 0, Math.PI * 2); x.fill();

  // rings
  x.save();
  x.strokeStyle = 'rgba(255,226,170,.92)';
  x.shadowColor = '#ffcf6e'; x.shadowBlur = 34;
  for (const [r, w] of [[944, 10], [888, 3], [720, 3], [510, 2], [300, 2]]) {
    x.lineWidth = w;
    x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke();
  }
  x.restore();

  // 60 ticks
  for (let i = 0; i < 60; i++) {
    const hour = i % 5 === 0;
    x.save(); x.rotate(i * Math.PI / 30);
    x.strokeStyle = hour ? 'rgba(255,240,200,.95)' : 'rgba(255,210,130,.45)';
    x.lineWidth = hour ? 13 : 4;
    x.shadowColor = '#ffcf6e'; x.shadowBlur = hour ? 22 : 8;
    x.beginPath(); x.moveTo(0, -936); x.lineTo(0, -(hour ? 836 : 892)); x.stroke();
    x.restore();
  }

  // gothic tracery arcs between hours
  x.save();
  x.strokeStyle = 'rgba(255,210,130,.4)';
  x.lineWidth = 4;
  x.shadowColor = '#ffcf6e'; x.shadowBlur = 10;
  for (let i = 0; i < 24; i++) {
    x.save(); x.rotate(i * Math.PI / 12);
    x.beginPath();
    x.moveTo(-86, -748);
    x.quadraticCurveTo(0, -880, 86, -748);
    x.stroke();
    x.restore();
  }
  x.restore();

  // roman numerals
  x.fillStyle = 'rgba(255,244,215,.97)';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.shadowColor = '#ffcf6e';
  x.shadowBlur = 30;
  x.font = '700 148px Georgia, "Times New Roman", serif';
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    x.save();
    x.translate(Math.cos(a) * 678, Math.sin(a) * 678);
    x.rotate(a + Math.PI / 2);
    x.fillText(n, 0, 0);
    x.restore();
  });

  // central rose
  x.save();
  x.strokeStyle = 'rgba(255,226,170,.7)';
  x.lineWidth = 5;
  x.shadowColor = '#ffcf6e'; x.shadowBlur = 22;
  for (let i = 0; i < 12; i++) {
    x.save(); x.rotate(i * Math.PI / 6);
    x.beginPath();
    x.moveTo(0, -40);
    x.bezierCurveTo(90, -100, 92, -236, 0, -278);
    x.bezierCurveTo(-92, -236, -90, -100, 0, -40);
    x.stroke();
    x.restore();
  }
  x.beginPath(); x.arc(0, 0, 72, 0, Math.PI * 2); x.stroke();
  x.restore();
  return tex(c);
}

// Dark dial backing for the cathedral clock. The face texture is mostly
// transparent tracery, so without this the rose window reads through the
// numerals; a smoky disk keeps the clock legible while the petals frame it.
function bossClockBackTexture() {
  const [c, x] = canvas(1024, 1024);
  const g = x.createRadialGradient(512, 512, 80, 512, 512, 512);
  g.addColorStop(0, 'rgba(12,7,20,.99)');
  g.addColorStop(0.6, 'rgba(10,6,18,.99)');
  g.addColorStop(0.8, 'rgba(24,12,24,.96)');
  g.addColorStop(0.94, 'rgba(88,43,34,.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.beginPath(); x.arc(512, 512, 512, 0, Math.PI * 2); x.fill();
  // faint embers inside the dial
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 180 + Math.random() * 300;
    x.fillStyle = `rgba(255,205,140,${0.02 + Math.random() * 0.05})`;
    x.beginPath();
    x.arc(512 + Math.cos(a) * r, 512 + Math.sin(a) * r, 0.6 + Math.random() * 1.8, 0, Math.PI * 2);
    x.fill();
  }
  return tex(c);
}

function bossFloorTexture() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#07070d'; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(160,140,120,.22)'; x.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke();
    x.beginPath(); x.moveTo(0, i * 128); x.lineTo(512, i * 128); x.stroke();
  }
  x.strokeStyle = 'rgba(255,202,120,.14)';
  x.lineWidth = 1;
  for (let i = -4; i < 8; i++) {
    x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128 + 512, 512); x.stroke();
    x.beginPath(); x.moveTo(i * 128 + 512, 0); x.lineTo(i * 128, 512); x.stroke();
  }
  for (let i = 0; i < 70; i++) {
    x.fillStyle = `rgba(255,220,150,${0.015 + Math.random() * 0.03})`;
    x.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 14);
  return t;
}

// Warm blossom texture for SECULO SECULORUM's flower storm. Petals stay white
// so individual sprites can be tinted pink, cream or gold.
function seculoFlowerTexture() {
  const [c, x] = canvas(128, 128);
  x.translate(64, 64);
  const halo = x.createRadialGradient(0, 0, 4, 0, 0, 62);
  halo.addColorStop(0, 'rgba(255,255,255,.34)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = halo; x.beginPath(); x.arc(0, 0, 62, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < 5; i++) {
    x.save(); x.rotate((i / 5) * Math.PI * 2);
    const g = x.createRadialGradient(0, -18, 2, 0, -20, 25);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.68, 'rgba(255,246,236,.9)');
    g.addColorStop(1, 'rgba(255,220,235,0)');
    x.fillStyle = g;
    x.beginPath(); x.ellipse(0, -22, 14, 24, 0, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  const core = x.createRadialGradient(0, 0, 0, 0, 0, 13);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.5, '#ffd166');
  core.addColorStop(1, 'rgba(255,170,50,0)');
  x.fillStyle = core; x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.fill();
  return tex(c);
}

// Polished honey-marble temple floor with gold inlay lines and a bright aisle.
function seculoFloorTexture() {
  const [c, x] = canvas(512, 1024);
  const base = x.createLinearGradient(0, 0, 0, 1024);
  base.addColorStop(0, '#6b3a0c');
  base.addColorStop(0.42, '#3a1d06');
  base.addColorStop(1, '#1c0c03');
  x.fillStyle = base; x.fillRect(0, 0, 512, 1024);
  // luminous centre aisle
  const aisle = x.createLinearGradient(0, 0, 512, 0);
  aisle.addColorStop(0, 'rgba(255,210,120,0)');
  aisle.addColorStop(0.36, 'rgba(255,210,120,.12)');
  aisle.addColorStop(0.5, 'rgba(255,240,190,.32)');
  aisle.addColorStop(0.64, 'rgba(255,210,120,.12)');
  aisle.addColorStop(1, 'rgba(255,210,120,0)');
  x.fillStyle = aisle; x.fillRect(0, 0, 512, 1024);
  // tile grid
  x.strokeStyle = 'rgba(255,220,150,.18)'; x.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 1024); x.stroke();
  }
  for (let i = 0; i <= 16; i++) {
    x.beginPath(); x.moveTo(0, i * 64); x.lineTo(512, i * 64); x.stroke();
  }
  // diamond inlays
  x.strokeStyle = 'rgba(255,238,190,.34)'; x.lineWidth = 3;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 64 + col * 128 + (row % 2 ? 64 : 0);
      const cy = 64 + row * 128;
      x.beginPath();
      x.moveTo(cx, cy - 38); x.lineTo(cx + 38, cy); x.lineTo(cx, cy + 38); x.lineTo(cx - 38, cy);
      x.closePath(); x.stroke();
    }
  }
  // soft gold dust
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(255,225,160,${0.02 + Math.random() * 0.05})`;
    x.fillRect(Math.random() * 512, Math.random() * 1024, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 9);
  return t;
}

// Sanctuary monstrance / rose window: concentric gold rings, petals and rays.
function seculoRoseTexture() {
  const [c, x] = canvas(512, 512);
  x.translate(256, 256);
  const halo = x.createRadialGradient(0, 0, 18, 0, 0, 250);
  halo.addColorStop(0, 'rgba(255,250,230,.95)');
  halo.addColorStop(0.16, 'rgba(255,224,150,.8)');
  halo.addColorStop(0.42, 'rgba(255,170,70,.34)');
  halo.addColorStop(0.72, 'rgba(255,140,90,.08)');
  halo.addColorStop(1, 'rgba(255,140,90,0)');
  x.fillStyle = halo; x.beginPath(); x.arc(0, 0, 250, 0, Math.PI * 2); x.fill();
  // long rays
  x.save(); x.shadowColor = '#ffe6a8'; x.shadowBlur = 18;
  for (let i = 0; i < 24; i++) {
    x.save(); x.rotate((i / 24) * Math.PI * 2);
    x.fillStyle = i % 3 ? 'rgba(255,224,150,.34)' : 'rgba(255,250,230,.55)';
    x.beginPath();
    x.moveTo(-5, -68); x.lineTo(0, i % 2 ? -236 : -204); x.lineTo(5, -68);
    x.closePath(); x.fill();
    x.restore();
  }
  x.restore();
  // concentric rings
  x.save();
  x.strokeStyle = 'rgba(255,240,200,.5)'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 152, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(255,209,102,.8)'; x.lineWidth = 5;
  x.setLineDash([18, 12]);
  x.beginPath(); x.arc(0, 0, 118, 0, Math.PI * 2); x.stroke();
  x.restore();
  // petal rose
  x.save(); x.shadowColor = '#ffd166'; x.shadowBlur = 20;
  for (let i = 0; i < 12; i++) {
    x.save(); x.rotate((i / 12) * Math.PI * 2);
    const g = x.createRadialGradient(0, -50, 2, 0, -54, 42);
    g.addColorStop(0, 'rgba(255,252,236,.96)');
    g.addColorStop(0.55, 'rgba(255,196,120,.82)');
    g.addColorStop(1, 'rgba(255,140,120,.2)');
    x.fillStyle = g;
    x.beginPath(); x.ellipse(0, -58, 20, 42, 0, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  x.restore();
  const core = x.createRadialGradient(0, 0, 0, 0, 0, 46);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.42, '#fff6d4');
  core.addColorStop(0.8, '#ffd166');
  core.addColorStop(1, 'rgba(255,180,80,0)');
  x.fillStyle = core; x.beginPath(); x.arc(0, 0, 46, 0, Math.PI * 2); x.fill();
  return tex(c);
}


// ECLIPSE computer monitor: a terminal desktop trapped behind scanlines.
function eclipseScreenTexture() {
  const [c, x] = canvas(1024, 640);
  const g = x.createLinearGradient(0, 0, 1024, 640);
  g.addColorStop(0, '#031317');
  g.addColorStop(0.48, '#0a4b45');
  g.addColorStop(1, '#042024');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
  const aura = x.createRadialGradient(512, 310, 10, 512, 310, 460);
  aura.addColorStop(0, 'rgba(166,255,224,.42)');
  aura.addColorStop(0.45, 'rgba(44,241,208,.15)');
  aura.addColorStop(1, 'rgba(4,24,29,0)');
  x.fillStyle = aura; x.fillRect(0, 0, 1024, 640);
  // desktop grid
  x.save(); x.strokeStyle = 'rgba(111,255,225,.16)'; x.lineWidth = 1.5;
  for (let i = 0; i <= 1024; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 640); x.stroke(); }
  for (let i = 0; i <= 640; i += 40) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
  x.restore();
  // watch rings behind the trapped subject
  x.save(); x.translate(512, 316);
  x.strokeStyle = 'rgba(141,255,122,.28)'; x.lineWidth = 3; x.setLineDash([18, 14]);
  x.beginPath(); x.arc(0, 0, 248, 0, Math.PI * 2); x.stroke();
  x.setLineDash([]); x.strokeStyle = 'rgba(111,255,225,.42)'; x.lineWidth = 5;
  x.beginPath(); x.arc(0, 0, 204, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(200,255,160,.36)'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 160, 0, Math.PI * 2); x.stroke();
  x.restore();
  // terminal copy
  x.font = '700 19px monospace'; x.fillStyle = 'rgba(190,255,246,.86)';
  const rows = [
    'ECLIPSE OS  //  BUILD 209.55',
    '> mount /dev/kai',
    '> containment ........ 98%',
    '> eye_link ........... OPEN',
    '> escape_route ....... NULL',
    '> trace 0x2f 0x7a 0x11',
    '> SIGNAL KEEPS CALLING',
  ];
  rows.forEach((line, i) => x.fillText(line, 34, 54 + i * 25));
  x.font = '700 18px monospace'; x.textAlign = 'right'; x.fillStyle = 'rgba(166,255,236,.78)';
  x.fillText('SUBJECT // KAI', 990, 54);
  x.fillText('LINK 0xEC11P5E', 990, 80);
  x.fillStyle = 'rgba(141,255,122,.9)';
  x.fillText('DO NOT DISCONNECT', 990, 106);
  x.textAlign = 'left';
  // status rails
  x.fillStyle = 'rgba(10,42,44,.86)'; x.fillRect(34, 574, 360, 18);
  x.strokeStyle = 'rgba(111,255,225,.6)'; x.lineWidth = 2; x.strokeRect(34, 574, 360, 18);
  x.fillStyle = '#8dff7a'; x.fillRect(37, 577, 270, 12);
  x.fillStyle = 'rgba(200,255,246,.8)'; x.font = '700 15px monospace';
  x.fillText('CONTAINMENT', 418, 588);
  x.fillText('02:09 // OVERFLOW', 780, 588);
  // right-side bot eye motif
  x.save(); x.translate(860, 300);
  x.fillStyle = 'rgba(3,16,24,.8)'; x.strokeStyle = 'rgba(88,245,224,.7)'; x.lineWidth = 4;
  x.beginPath(); x.roundRect(-86, -110, 172, 220, 42); x.fill(); x.stroke();
  x.fillStyle = 'rgba(4,26,34,.95)';
  x.beginPath(); x.roundRect(-64, -76, 128, 52, 20); x.fill();
  x.beginPath(); x.roundRect(-64, 24, 128, 52, 20); x.fill();
  const eg = x.createLinearGradient(0, -70, 0, 70);
  eg.addColorStop(0, '#eafffb'); eg.addColorStop(0.45, '#4ff8ff'); eg.addColorStop(1, '#0a86a8');
  x.fillStyle = eg; x.shadowColor = '#8dff7a'; x.shadowBlur = 28;
  x.beginPath(); x.ellipse(0, -50, 40, 15, 0, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.ellipse(0, 50, 40, 15, 0, 0, Math.PI * 2); x.fill();
  x.restore();
  // scanlines and glass glare
  x.fillStyle = 'rgba(184,255,244,.08)';
  for (let y = 0; y < 640; y += 4) x.fillRect(0, y, 1024, 1.4);
  x.fillStyle = 'rgba(232,255,248,.06)';
  x.beginPath(); x.moveTo(0, 0); x.lineTo(280, 0); x.lineTo(80, 640); x.lineTo(0, 640); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(111,255,225,.55)'; x.lineWidth = 5; x.strokeRect(4, 4, 1016, 632);
  return tex(c);
}

function eclipseWallTexture() {
  const [c, x] = canvas(512, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#03141a'); g.addColorStop(0.55, '#07262a'); g.addColorStop(1, '#020c10');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(79,242,255,.16)'; x.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 32) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke();
  }
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  x.font = '700 11px monospace';
  for (let col = 0; col < 16; col++) {
    let y = 12 + rnd() * 48;
    while (y < 492) {
      const w = 18 + rnd() * 46;
      x.fillStyle = rnd() < 0.25 ? 'rgba(141,255,122,.44)' : 'rgba(111,255,225,.3)';
      x.fillRect(10 + col * 31, y, w, 3);
      y += 13 + rnd() * 24;
    }
  }
  x.fillStyle = 'rgba(184,255,244,.07)';
  for (let y = 0; y < 512; y += 5) x.fillRect(0, y, 512, 1.2);
  return tex(c);
}

function eclipseKeyTexture() {
  const [c, x] = canvas(1024, 320);
  x.fillStyle = '#06171c'; x.fillRect(0, 0, 1024, 320);
  const rows = 4, cols = 15;
  const padX = 26, padY = 18;
  const kw = (1024 - padX * 2) / cols;
  const kh = (320 - padY * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const lit = (r * 7 + k * 3) % 11 === 0;
      x.fillStyle = lit ? 'rgba(141,255,122,.34)' : 'rgba(12,44,50,.9)';
      x.strokeStyle = lit ? 'rgba(141,255,122,.9)' : 'rgba(87,255,224,.46)';
      x.lineWidth = 2;
      const px = padX + k * kw + 4, py = padY + r * kh + 4;
      x.beginPath(); x.roundRect(px, py, kw - 9, kh - 8, 5); x.fill(); x.stroke();
      x.fillStyle = lit ? 'rgba(232,255,248,.9)' : 'rgba(111,255,225,.4)';
      x.fillRect(px + 9, py + kh * 0.42, kw * 0.34, 3);
    }
  }
  return tex(c);
}

// Police tape used around the I MUST SAY NO stage.
function saynoTapeTexture() {
  const [c, x] = canvas(2048, 96);
  const g = x.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, '#ffe873');
  g.addColorStop(0.36, '#ffd23f');
  g.addColorStop(0.74, '#efb51f');
  g.addColorStop(1, '#c48a10');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 96);
  function hazard(y, h) {
    x.save(); x.beginPath(); x.rect(0, y, 2048, h); x.clip();
    x.fillStyle = '#14110d'; x.fillRect(0, y, 2048, h);
    x.fillStyle = '#ffd84d';
    for (let i = -h; i < 2048 + h; i += 38) {
      x.beginPath(); x.moveTo(i, y + h); x.lineTo(i + h, y); x.lineTo(i + h + 17, y); x.lineTo(i + 17, y + h); x.closePath(); x.fill();
    }
    x.restore();
  }
  hazard(0, 12); hazard(84, 12);
  x.fillStyle = '#fff6c4'; x.fillRect(0, 15, 2048, 2.5); x.fillRect(0, 78.5, 2048, 2.5);
  x.fillStyle = '#171208'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 40px "Arial Black", Arial, sans-serif';
  for (let i = 0; i < 8; i++) {
    x.fillText('DO NOT ENTER', 128 + i * 256, 49);
  }
  x.strokeStyle = 'rgba(62,48,6,.85)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 2045, 93);
  return tex(c);
}

function saynoBannerTexture() {
  const [c, x] = canvas(1024, 128);
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffe873');
  g.addColorStop(0.42, '#ffd23f');
  g.addColorStop(1, '#d49a16');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 128);
  function hazard(y, h) {
    x.save(); x.beginPath(); x.rect(0, y, 1024, h); x.clip();
    x.fillStyle = '#151109'; x.fillRect(0, y, 1024, h);
    x.fillStyle = '#ffe066';
    for (let i = -h; i < 1024 + h; i += 36) {
      x.beginPath(); x.moveTo(i, y + h); x.lineTo(i + h, y); x.lineTo(i + h + 16, y); x.lineTo(i + 16, y + h); x.closePath(); x.fill();
    }
    x.restore();
  }
  hazard(0, 13); hazard(115, 13);
  x.strokeStyle = 'rgba(62,48,6,.9)'; x.lineWidth = 4; x.strokeRect(2, 2, 1020, 124);
  x.fillStyle = '#151008'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 64px "Arial Black", Arial, sans-serif';
  x.fillText('I MUST SAY NO', 512, 66);
  x.font = '900 17px monospace'; x.fillStyle = 'rgba(45,34,8,.8)';
  x.fillText('POLICE LINE', 104, 66); x.fillText('DO NOT CROSS', 920, 66);
  return tex(c);
}

// Paired eyes as a graphic motif (no character portrait) for the stage's
// eye-covering tape to sit across.
function saynoEyesTexture() {
  const [c, x] = canvas(1024, 384);
  for (const cx of [286, 738]) {
    const cy = 192;
    x.save(); x.translate(cx, cy);
    // eye white
    const wg = x.createLinearGradient(0, -106, 0, 106);
    wg.addColorStop(0, '#dceeff'); wg.addColorStop(0.5, '#f7fbff'); wg.addColorStop(1, '#a9c4da');
    x.fillStyle = wg;
    x.beginPath();
    x.moveTo(-182, 0);
    x.quadraticCurveTo(0, -146, 182, 0);
    x.quadraticCurveTo(0, 146, -182, 0);
    x.closePath(); x.fill();
    // dark liner
    x.strokeStyle = '#080b16'; x.lineWidth = 18; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-182, 0); x.quadraticCurveTo(0, -146, 182, 0); x.stroke();
    x.lineWidth = 9;
    x.beginPath(); x.moveTo(-182, 0); x.quadraticCurveTo(0, 146, 182, 0); x.stroke();
    // lashes
    x.lineWidth = 10;
    for (let i = 0; i < 6; i++) {
      const a = -0.9 + i * 0.36;
      x.beginPath(); x.moveTo(Math.sin(a) * 154, -Math.cos(a) * 72);
      x.lineTo(Math.sin(a) * 190, -Math.cos(a) * 92); x.stroke();
    }
    // iris with blue neon ring
    const ig = x.createRadialGradient(0, 0, 8, 0, 0, 78);
    ig.addColorStop(0, '#07192f'); ig.addColorStop(0.48, '#1e5da8'); ig.addColorStop(0.82, '#65d7ff'); ig.addColorStop(1, '#0c2440');
    x.fillStyle = ig; x.beginPath(); x.arc(0, 0, 76, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(101,215,255,.85)'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 78, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#030712'; x.beginPath(); x.arc(0, 0, 32, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(-24, -26, 12, 0, Math.PI * 2); x.fill();
    // soft tear bloom
    x.fillStyle = 'rgba(101,215,255,.36)';
    x.beginPath(); x.ellipse(18, 78, 14, 34, 0.2, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  return tex(c);
}

function saynoFloorTexture() {
  const [c, x] = canvas(512, 512);
  const g = x.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#0b0e19'); g.addColorStop(0.55, '#14182a'); g.addColorStop(1, '#070912');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  let seed = 0x5a1a0f;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(160,190,255,.06)' : 'rgba(255,210,63,.05)';
    x.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  x.strokeStyle = 'rgba(86,150,255,.25)'; x.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke();
  }
  // taped cordon lines
  x.save(); x.strokeStyle = '#ffd23f'; x.lineWidth = 16; x.setLineDash([46, 30]);
  x.beginPath(); x.moveTo(0, 52); x.lineTo(512, 52); x.stroke();
  x.beginPath(); x.moveTo(0, 460); x.lineTo(512, 460); x.stroke();
  x.restore();
  x.fillStyle = 'rgba(255,91,110,.32)'; x.fillRect(0, 0, 256, 512);
  x.fillStyle = 'rgba(79,157,255,.32)'; x.fillRect(256, 0, 256, 512);
  return tex(c);
}

// 60 IN: glossy spiral lollipops used as the looping background candy storm.
function lollipopTexture(base, light, dark) {
  const [c, x] = canvas(512, 512);
  // stick
  const stick = x.createLinearGradient(236, 0, 282, 0);
  stick.addColorStop(0, '#f8e7c2');
  stick.addColorStop(0.5, '#fffaf0');
  stick.addColorStop(1, '#c99a58');
  x.fillStyle = stick;
  x.beginPath(); x.roundRect(238, 292, 36, 208, 18); x.fill();
  x.strokeStyle = 'rgba(80,45,22,.35)'; x.lineWidth = 4;
  x.beginPath(); x.roundRect(238, 292, 36, 208, 18); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.55)';
  x.beginPath(); x.roundRect(247, 300, 8, 176, 4); x.fill();

  // candy disc
  const cy = 196, r = 136;
  const g = x.createRadialGradient(210, 146, 12, 256, 204, r * 1.12);
  g.addColorStop(0, light);
  g.addColorStop(0.42, base);
  g.addColorStop(1, dark);
  x.save();
  x.shadowColor = light; x.shadowBlur = 34;
  x.fillStyle = g;
  x.beginPath(); x.arc(256, cy, r, 0, Math.PI * 2); x.fill();
  x.restore();

  // swirl clipped to the disc
  x.save();
  x.beginPath(); x.arc(256, cy, r - 4, 0, Math.PI * 2); x.clip();
  x.lineCap = 'round';
  const spiral = (offset, width, color) => {
    x.beginPath();
    for (let i = 0; i <= 260; i++) {
      const u = i / 260;
      const a = offset + u * Math.PI * 2 * 4.6;
      const rr = 8 + u * (r - 14);
      const px = 256 + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.strokeStyle = color; x.lineWidth = width; x.stroke();
  };
  spiral(0.4, 24, 'rgba(70,25,60,.22)');
  spiral(0.4, 18, 'rgba(255,250,240,.88)');
  spiral(2.7, 14, 'rgba(255,250,240,.55)');
  x.restore();

  // rim, shine and sparkle
  x.strokeStyle = 'rgba(255,255,255,.72)'; x.lineWidth = 8;
  x.beginPath(); x.arc(256, cy, r - 4, 0, Math.PI * 2); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.44)';
  x.beginPath(); x.ellipse(208, 142, 42, 19, -0.58, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,.9)';
  x.beginPath(); x.arc(320, 110, 7, 0, Math.PI * 2); x.fill();
  return tex(c);
}

function candySwirlTexture() {
  const [c, x] = canvas(512, 512);
  x.translate(256, 256);
  x.lineCap = 'round';
  const draw = (color, width, blur, turns, start) => {
    x.save();
    x.strokeStyle = color; x.lineWidth = width;
    x.shadowColor = '#fff'; x.shadowBlur = blur;
    x.beginPath();
    const steps = 360;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = start + u * Math.PI * 2 * turns;
      const rr = 12 + u * 226;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
    x.restore();
  };
  draw('rgba(255,255,255,.9)', 20, 22, 3.6, 0);
  draw('rgba(255,255,255,.32)', 8, 10, 5.2, Math.PI);
  x.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39996;
    const rr = 70 + (i % 5) * 34;
    x.beginPath(); x.arc(Math.cos(a) * rr, Math.sin(a) * rr, 4 + (i % 3) * 2, 0, Math.PI * 2); x.fill();
  }
  return tex(c);
}

// ---------------------------------------------------------------- scene
export function createScene(canvasEl) {
  const isMobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({
    canvas: canvasEl, antialias: !isMobile, powerPreference: 'high-performance',
    alpha: false, stencil: false,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isMobile ? 1.45 : 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03030b);
  scene.fog = new THREE.FogExp2(0x03030b, 0.0115);

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 240);
  camera.position.set(0, 6.7, 17.2);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 1.0, 0.62, 0.22);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // shared textures
  const TEX = {
    glow: glowTexture(), ring: ringTexture(), line: laneLineTexture(),
    beam: beamTexture(), note: noteTexture(), noteOrbit: noteOrbitTexture(),
    hold: holdTexture(), circle: circleTexture(), diamond: diamondTexture(), star: starTexture(),
    planetA: planetTexture(0x51a7e2, ['#b7f5ff', '#5ee7ff', '#7d8bff', '#ff7ad9']),
    planetB: planetTexture(0x8f31c4, ['#ffe3a8', '#ffd166', '#ff8f70', '#c46cff']),
    cityFar: cityTexture(0x1f3c5a, false), cityNear: cityTexture(0x6b2a44, true),
    secretCityFar: corruptCityTexture(0x2f0f3a, false), secretCityNear: corruptCityTexture(0x6a0917, true),
    clockFace: clockFaceTexture(), clockHand: clockHandTexture(), clockDial: clockDialTexture(),
    floatNote: floatNoteTexture(), pendulumRod: pendulumRodTexture(),
    seculoFlower: seculoFlowerTexture(), seculoFloor: seculoFloorTexture(),
    seculoRose: seculoRoseTexture(),
    eclipseScreen: eclipseScreenTexture(), eclipseWall: eclipseWallTexture(),
    eclipseKeys: eclipseKeyTexture(),
    saynoTape: saynoTapeTexture(), saynoBanner: saynoBannerTexture(),
    saynoEyes: saynoEyesTexture(), saynoFloor: saynoFloorTexture(),
    lollipopPink: lollipopTexture('#ff6fce', '#ffe0f7', '#a3268d'),
    lollipopGold: lollipopTexture('#ffc94f', '#fff6c7', '#c97418'),
    lollipopCyan: lollipopTexture('#4fe5ff', '#e2fbff', '#2373c9'),
    lollipopViolet: lollipopTexture('#9b7cff', '#efe6ff', '#4d2eb8'),
    lollipopMint: lollipopTexture('#62f2b5', '#e5fff2', '#1b9a78'),
    candySwirl: candySwirlTexture(),
    gothicA: gothicWindowTexture(1), gothicB: gothicWindowTexture(2),
    rose: roseWindowTexture(), bossClock: bossClockTexture(), bossBack: bossClockBackTexture(),
    bossFloor: bossFloorTexture(), naveSide: naveWallTexture(3), naveEnd: naveWallTexture(7),
  };
  TEX.naveSide.repeat.set(8, 4);
  TEX.naveEnd.repeat.set(5, 5);
  TEX.eclipseWall.wrapS = TEX.eclipseWall.wrapT = THREE.RepeatWrapping;
  TEX.eclipseWall.repeat.set(4, 2.2);
  TEX.saynoFloor.wrapS = TEX.saynoFloor.wrapT = THREE.RepeatWrapping;
  TEX.saynoFloor.repeat.set(5, 5);
  TEX.secretCityFar.repeat.set(1.5, 1);
  TEX.secretCityNear.repeat.set(1.2, 1);

  // ------------------------------------------------------------ background
  const bg = new THREE.Group();
  scene.add(bg);

  function makeStars(count, radius, size, color, opacity) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = radius + Math.random() * radius * 1.8;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.55 + 3;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 20;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      size, map: TEX.glow, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    const p = new THREE.Points(g, m);
    bg.add(p);
    return p;
  }
  const stars = makeStars(1500, 34, 0.32, 0x9cd8ff, 0.7);
  const stars2 = makeStars(650, 70, 0.55, 0xb99cff, 0.5);
  const dust = makeStars(220, 14, 0.09, 0x7ce9ff, 0.45);

  // nebulae
  function nebula(x, y, z, size, color, opacity) {
    const m = new THREE.SpriteMaterial({
      map: TEX.glow, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, z); s.scale.set(size, size, 1);
    bg.add(s); return s;
  }
  const neb1 = nebula(-16, 9, -34, 46, 0x1b4cff, 0.18);
  const neb2 = nebula(18, 1, -40, 54, 0x8e1fff, 0.14);
  const neb3 = nebula(0, 12, -26, 30, 0xff2fa0, 0.07);

  // distant rings
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x4b8dff, wireframe: true, transparent: true, opacity: 0.055, fog: false,
  });
  const bgRings = [];
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(12 + i * 6.5, 0.045, 3, 120), ringMat.clone());
    t.position.set(0, 5, -26 - i * 7);
    t.rotation.set(0.9 + i * 0.16, i * 0.3, 0);
    bg.add(t); bgRings.push(t);
  }

  // floor grid
  const grid = new THREE.GridHelper(90, 45, 0x1ba5d8, 0x13245a);
  grid.position.y = -3.6;
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  grid.material.depthWrite = false;
  bg.add(grid);

  // floating shards
  const shards = [];
  for (let i = 0; i < 14; i++) {
    const geo = i % 2 ? new THREE.IcosahedronGeometry(0.5 + Math.random() * 0.8, 0)
      : new THREE.OctahedronGeometry(0.5 + Math.random() * 0.7, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 ? 0x58ddff : 0xff6fd8, wireframe: true,
      transparent: true, opacity: 0.055 + Math.random() * 0.05, fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    const sx = i % 2 ? 1 : -1;
    m.position.set(sx * (9 + Math.random() * 10), 0.5 + Math.random() * 9, -6 - Math.random() * 14);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    m.userData.spin = new THREE.Vector3((Math.random() - .5) * .3, (Math.random() - .5) * .4, (Math.random() - .5) * .2);
    bg.add(m); shards.push(m);
  }

  // ------------------------------------------------------------ planet stage
  // PLANET AND PLANTS swaps the empty neon void for a small orbital garden:
  // a banded ringed planet, a gold moon, spinning rings and stars that orbit
  // and twinkle in time with the 200 BPM chart. Beat drops kick the whole
  // system outward and fire a bright ring from the main planet.
  const planetRoot = new THREE.Group();
  planetRoot.name = 'planetStage';
  planetRoot.visible = false;
  bg.add(planetRoot);
  const planetMats = [];
  const planetOrbiters = [];
  const planetMakeMat = (mat, base) => {
    mat.transparent = true;
    mat.opacity = base;
    mat.fog = false;
    planetMats.push({ mat, base });
    return mat;
  };
  function buildPlanet(spec) {
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y, spec.z);
    planetRoot.add(group);

    const glowMat = new THREE.SpriteMaterial({
      map: TEX.glow, color: spec.glow, transparent: true, opacity: 0.28,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    planetMats.push({ mat: glowMat, base: 0.28 });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(spec.radius * 5.2, spec.radius * 5.2, 1);
    glow.position.z = -0.2;
    group.add(glow);

    const bodyMat = planetMakeMat(new THREE.MeshBasicMaterial({
      map: spec.map, color: 0xffffff, transparent: true, opacity: 1, fog: false,
    }), 1);
    const body = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 48, 32), bodyMat);
    body.rotation.z = spec.tilt ?? 0.24;
    body.rotation.x = 0.12;
    group.add(body);

    // Saucer-like rings are flattened tori around the planet's equator.
    const ringPivot = new THREE.Group();
    ringPivot.rotation.set(1.08, spec.ringYaw ?? 0.26, spec.ringRoll ?? -0.18);
    group.add(ringPivot);
    const ringDefs = [
      [spec.radius * 1.55, 0.065, spec.ringA, 0.82],
      [spec.radius * 1.95, 0.034, spec.ringB, 0.62],
      [spec.radius * 1.25, 0.027, spec.ringC, 0.68],
    ];
    for (const [r, tube, color, op] of ringDefs) {
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: op, fog: false,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      planetMats.push({ mat, base: op });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 140), mat);
      ringPivot.add(ring);
    }
    const discMat = new THREE.MeshBasicMaterial({
      color: spec.ringA, transparent: true, opacity: 0.075, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    planetMats.push({ mat: discMat, base: 0.075 });
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(spec.radius * 1.24, spec.radius * 1.94, 120),
      discMat,
    );
    disc.rotation.x = Math.PI / 2;
    ringPivot.add(disc);

    const orbit = new THREE.Group();
    orbit.rotation.x = spec.orbitTilt ?? 0.3;
    group.add(orbit);
    const palette = spec.stars;
    for (let i = 0; i < spec.starCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: TEX.star, color: palette[i % palette.length], transparent: true,
        opacity: 0.9, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      });
      planetMats.push({ mat, base: 0.9 });
      const sprite = new THREE.Sprite(mat);
      const a = (i / spec.starCount) * Math.PI * 2 + spec.phase;
      const r = spec.radius * (2.15 + (i % 4) * 0.24);
      sprite.position.set(Math.cos(a) * r, Math.sin(a) * r, (i % 3 - 1) * 0.6);
      const sc = spec.radius * (0.16 + (i % 5) * 0.025);
      sprite.scale.set(sc, sc, 1);
      orbit.add(sprite);
      planetOrbiters.push({ sprite, base: sc, phase: i * 1.71 + spec.phase, mat });
    }
    return { group, body, ringPivot, orbit, glow, glowMat };
  }
  const planetMain = buildPlanet({
    x: -12.4, y: 10.1, z: -33, radius: 4.1, map: TEX.planetA,
    glow: 0x5ee7ff, ringA: 0xffd166, ringB: 0xff7ad9, ringC: 0x6fe8ff,
    ringYaw: 0.34, ringRoll: -0.24, orbitTilt: 0.34, phase: 0.18,
    starCount: 16, stars: [0xffd166, 0x8ff6ff, 0xff9be3, 0xffffff],
  });
  const planetMoon = buildPlanet({
    x: 12.6, y: 12.6, z: -38, radius: 1.75, map: TEX.planetB,
    glow: 0xffd166, ringA: 0xfff0b8, ringB: 0x6fe8ff, ringC: 0xff8ad8,
    ringYaw: -0.3, ringRoll: 0.36, orbitTilt: -0.28, phase: 1.37, tilt: -0.3,
    starCount: 7, stars: [0xffd166, 0xfff3c4, 0xff8ad8],
  });
  const planetDropMat = new THREE.SpriteMaterial({
    map: TEX.ring, color: 0xffd166, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const planetDropRing = new THREE.Sprite(planetDropMat);
  planetDropRing.position.set(-12.4, 10.1, -31.4);
  planetDropRing.renderOrder = -1;
  planetRoot.add(planetDropRing);

  // Centre-field star ring: pops at the playfield centre whenever the chart
  // fires a planetDrop. A luminous ring is orbited by zooming star sprites.
  const planetCenterGroup = new THREE.Group();
  planetCenterGroup.position.set(0, 4.2, -1.2);
  planetCenterGroup.visible = false;
  scene.add(planetCenterGroup);
  const planetCenterRingMat = new THREE.SpriteMaterial({
    map: TEX.ring, color: 0xffd166, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const planetCenterRing = new THREE.Sprite(planetCenterRingMat);
  planetCenterRing.renderOrder = 9;
  planetCenterGroup.add(planetCenterRing);
  const planetCenterGlowMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xfff0b8, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const planetCenterGlow = new THREE.Sprite(planetCenterGlowMat);
  planetCenterGlow.renderOrder = 8;
  planetCenterGroup.add(planetCenterGlow);
  const planetCenterStars = [];
  for (let i = 0; i < 22; i++) {
    const starColor = [0xffd166, 0xffffff, 0x6fe8ff, 0xff8ad8][i % 4];
    const mat = new THREE.SpriteMaterial({
      map: TEX.star, color: starColor, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 10;
    planetCenterGroup.add(sprite);
    planetCenterStars.push({
      sprite, mat,
      angle: (i / 22) * Math.PI * 2 + (i % 5) * 0.19,
      radius: 0.58 + (i % 4) * 0.1,
      size: 0.28 + (i % 3) * 0.09,
      phase: i * 1.37,
    });
  }
  const planetState = {
    dropLife: 0,
    dropPower: 1,
    centerLife: 0,
    centerPower: 1,
  };

  // ------------------------------------------------------------ seculo stage
  // SECULO SECULORUM's golden temple hall: a warm marble floor, two rows of
  // instanced gold columns under a run of arches, a glowing sanctuary rose,
  // drifting blossoms, floating musical notes and beat-driven tweens. The
  // whole set fades in only for its theme so every other track stays untouched.
  const seculoRoot = new THREE.Group();
  seculoRoot.name = 'seculoStage';
  seculoRoot.visible = false;
  bg.add(seculoRoot);

  const seculoMats = [];
  const seculoGlowMats = [];
  function seculoMat(mat, base = 1) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.fog = false;
    seculoMats.push({ mat, base });
    return mat;
  }
  function seculoGlowMat(mat, base, phase = 0) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.fog = false;
    seculoMats.push({ mat, base });
    seculoGlowMats.push({ mat, base, phase });
    return mat;
  }

  const secFloorMat = seculoMat(new THREE.MeshBasicMaterial({
    map: TEX.seculoFloor, color: 0x7a4f1e,
  }), 0.86);
  const secFloor = new THREE.Mesh(new THREE.PlaneGeometry(64, 132), secFloorMat);
  secFloor.rotation.x = -Math.PI / 2;
  secFloor.position.set(0, -3.66, -34);
  secFloor.renderOrder = -11;
  seculoRoot.add(secFloor);

  // deep warm apse behind the sanctuary so the far end never drops to black
  const secBackMat = seculoMat(new THREE.MeshBasicMaterial({
    color: 0x1a0c04, side: THREE.DoubleSide,
  }), 0.9);
  const secBack = new THREE.Mesh(new THREE.PlaneGeometry(64, 44), secBackMat);
  secBack.position.set(0, 12, -66);
  secBack.renderOrder = -12;
  seculoRoot.add(secBack);

  const SECULO_BAYS = 9;
  const secColumnX = 9.4;
  const secDummy = new THREE.Object3D();
  const secShaftMat = seculoMat(new THREE.MeshBasicMaterial({ color: 0x6a461c }), 0.9);
  const secTrimMat = seculoMat(new THREE.MeshBasicMaterial({ color: 0x9e7530 }), 0.82);
  const secShaftGeo = new THREE.CylinderGeometry(0.44, 0.58, 14.6, 10);
  const secShafts = new THREE.InstancedMesh(secShaftGeo, secShaftMat, SECULO_BAYS * 2);
  const secCaps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), secTrimMat, SECULO_BAYS * 2);
  const secBases = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.44, 1.8), secShaftMat, SECULO_BAYS * 2);
  let secColIdx = 0;
  for (let bay = 0; bay < SECULO_BAYS; bay++) {
    const z = 1 - bay * 7;
    for (const side of [-1, 1]) {
      const x = side * secColumnX;
      secDummy.position.set(x, 3.7, z);
      secDummy.rotation.set(0, 0, 0);
      secDummy.scale.set(1, 1, 1);
      secDummy.updateMatrix();
      secShafts.setMatrixAt(secColIdx, secDummy.matrix);
      secDummy.position.set(x, 11.3, z); secDummy.updateMatrix();
      secCaps.setMatrixAt(secColIdx, secDummy.matrix);
      secDummy.position.set(x, -3.4, z); secDummy.updateMatrix();
      secBases.setMatrixAt(secColIdx, secDummy.matrix);
      secColIdx++;
    }
  }
  secShafts.instanceMatrix.needsUpdate = true;
  secCaps.instanceMatrix.needsUpdate = true;
  secBases.instanceMatrix.needsUpdate = true;
  for (const mesh of [secShafts, secCaps, secBases]) {
    mesh.renderOrder = -8;
    mesh.frustumCulled = false;
    seculoRoot.add(mesh);
  }

  // entablature beams along both colonnades
  const secBeamGeo = new THREE.BoxGeometry(1.9, 0.8, 66);
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(secBeamGeo, secTrimMat);
    beam.position.set(side * secColumnX, 11.72, -28);
    beam.renderOrder = -8;
    seculoRoot.add(beam);
  }
  // transverse golden arches spanning the nave between column pairs
  const secArchGeo = new THREE.TorusGeometry(secColumnX, 0.2, 5, 30, Math.PI);
  const secArchMat = seculoMat(new THREE.MeshBasicMaterial({ color: 0x7d5924 }), 0.62);
  for (let bay = 0; bay < SECULO_BAYS; bay++) {
    const arch = new THREE.Mesh(secArchGeo, secArchMat);
    arch.position.set(0, 2.42, 1 - bay * 7);
    arch.renderOrder = -7;
    seculoRoot.add(arch);
  }

  // sanctuary: stepped altar and a radiant rose/monstrance in the apse
  const secAltarGold = seculoMat(new THREE.MeshBasicMaterial({ color: 0xa67a32 }), 0.82);
  const secAltarDark = seculoMat(new THREE.MeshBasicMaterial({ color: 0x35200c }), 0.94);
  const secAltarSteps = [
    [11.5, 0.5, 4.6, -3.14, -52.5, secAltarDark],
    [8.6, 0.56, 3.6, -2.74, -53.0, secAltarGold],
    [5.8, 0.62, 2.7, -2.3, -53.6, secAltarGold],
  ];
  for (const [w, h, d, y, z, mat] of secAltarSteps) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    step.position.set(0, y, z);
    step.renderOrder = -6;
    seculoRoot.add(step);
  }
  const secRoseMat = seculoMat(new THREE.SpriteMaterial({
    map: TEX.seculoRose, color: 0xffd58a,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, fog: false,
  }), 0.58);
  const secRose = new THREE.Sprite(secRoseMat);
  secRose.position.set(0, 8.2, -63.5);
  secRose.scale.set(24, 24, 1);
  secRose.renderOrder = -4;
  seculoRoot.add(secRose);

  const secAuraMat = seculoGlowMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff9a3d,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, fog: false,
  }), 0.1, 0.6);
  const secAura = new THREE.Sprite(secAuraMat);
  secAura.position.set(0, 8.2, -64.5);
  secAura.scale.set(48, 44, 1);
  secAura.renderOrder = -5;
  seculoRoot.add(secAura);

  const secRaysMat = seculoMat(new THREE.SpriteMaterial({
    map: TEX.star, color: 0xffd27a,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, fog: false,
  }), 0.2);
  const secRays = new THREE.Sprite(secRaysMat);
  secRays.position.set(0, 8.2, -62.6);
  secRays.scale.set(36, 36, 1);
  secRays.renderOrder = -3.5;
  seculoRoot.add(secRays);

  // hanging warm lanterns along the aisles
  for (let bay = 0; bay < SECULO_BAYS; bay++) {
    const z = -0.6 - bay * 7;
    for (const side of [-1, 1]) {
      const phase = bay * 1.37 + (side > 0 ? 2.1 : 0);
      const lmat = seculoGlowMat(new THREE.SpriteMaterial({
        map: TEX.glow, color: 0xffc46a,
        transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      }), 0.09, phase);
      const lamp = new THREE.Sprite(lmat);
      lamp.position.set(side * 8.1, 3.4 + (bay % 2) * 1.1, z);
      lamp.scale.set(1.7, 1.7, 1);
      lamp.renderOrder = -3;
      seculoRoot.add(lamp);
    }
  }

  // drifting blossoms: a Points field along the aisles and floor
  const SECULO_FLOWERS = 240;
  const secFlowerPos = new Float32Array(SECULO_FLOWERS * 3);
  const secFlowerBase = new Float32Array(SECULO_FLOWERS * 3);
  const secFlowerCol = new Float32Array(SECULO_FLOWERS * 3);
  const secFlowerPhase = new Float32Array(SECULO_FLOWERS);
  const secFlowerPalette = [
    new THREE.Color(0xffd166), new THREE.Color(0xff9ecb),
    new THREE.Color(0xffb347), new THREE.Color(0xff7ab8),
    new THREE.Color(0xffe2a0),
  ];
  for (let i = 0; i < SECULO_FLOWERS; i++) {
    const side = i % 2 ? 1 : -1;
    let bx, by;
    if (i % 4 === 0) {
      bx = side * (3.6 + Math.random() * 3.0);
      by = -3.25 + Math.random() * 0.9;
    } else if (i % 4 === 3) {
      bx = side * (5.4 + Math.random() * 6.4);
      by = -3.25 + Math.random() * 0.5;
    } else {
      bx = side * (5.0 + Math.random() * 7.2);
      by = -2.4 + Math.random() * 4.6;
    }
    const bz = 1 - Math.random() * 60;
    const o = i * 3;
    secFlowerBase[o] = bx; secFlowerBase[o + 1] = by; secFlowerBase[o + 2] = bz;
    secFlowerPos[o] = bx; secFlowerPos[o + 1] = by; secFlowerPos[o + 2] = bz;
    const col = secFlowerPalette[i % secFlowerPalette.length];
    secFlowerCol[o] = col.r; secFlowerCol[o + 1] = col.g; secFlowerCol[o + 2] = col.b;
    secFlowerPhase[i] = Math.random() * Math.PI * 2;
  }
  const secFlowerGeo = new THREE.BufferGeometry();
  secFlowerGeo.setAttribute('position', new THREE.BufferAttribute(secFlowerPos, 3));
  secFlowerGeo.setAttribute('color', new THREE.BufferAttribute(secFlowerCol, 3));
  const secFlowerMat = new THREE.PointsMaterial({
    size: 0.86, map: TEX.seculoFlower, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.NormalBlending,
    sizeAttenuation: true, fog: false,
  });
  const secFlowers = new THREE.Points(secFlowerGeo, secFlowerMat);
  secFlowers.renderOrder = -10;
  seculoRoot.add(secFlowers);

  // floating musical notes tweening through the hall, plus a pooled burst
  // layer for hits and chart pulses.
  const seculoFloaters = [];
  const secNoteColors = [0xffcf66, 0xffb347, 0xffe2a0, 0xff9ecb];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const mat = new THREE.SpriteMaterial({
      map: TEX.floatNote, color: secNoteColors[i % secNoteColors.length],
      transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      side * (5.6 + Math.random() * 6.2),
      0.8 + Math.random() * 7.4,
      -4 - Math.random() * 46,
    );
    const baseScale = 0.55 + Math.random() * 0.5;
    sprite.scale.set(baseScale, baseScale, 1);
    sprite.renderOrder = -2;
    seculoRoot.add(sprite);
    seculoFloaters.push({
      sprite, mat, bx: sprite.position.x, by: sprite.position.y, bz: sprite.position.z,
      phase: Math.random() * Math.PI * 2, speed: 0.55 + Math.random() * 0.6,
      scale: baseScale, alpha: 0.15 + Math.random() * 0.13,
    });
  }

  const seculoTweens = [];
  for (let i = 0; i < 32; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.seculoFlower, color: 0xffffff,
      transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 8;
    sprite.visible = false;
    scene.add(sprite);
    seculoTweens.push({
      sprite, mat, life: 0, max: 1, from: 0.2, to: 0.7, alpha: 0.9,
      vx: 0, vy: 0, vz: 0, spin: 0,
    });
  }
  let seculoTweenCursor = 0;

  const seculo = {
    root: seculoRoot, mats: seculoMats, glowMats: seculoGlowMats,
    rose: secRose, aura: secAura, rays: secRays,
    flowerGeo: secFlowerGeo, flowerPos: secFlowerPos, flowerBase: secFlowerBase,
    flowerPhase: secFlowerPhase, flowerMat: secFlowerMat,
    floaters: seculoFloaters, tweens: seculoTweens,
    hitBop: new Float32Array(8),
    fade: 0, target: 0, kick: 0, bop: 0, prevBeatPhase: 0,
    bgBase: new THREE.Color(0x03030b), bgWarm: new THREE.Color(0x1b0f04),
    fogBase: new THREE.Color(0x03030b), fogWarm: new THREE.Color(0x241306),
    fogDensity: 0.0115,
  };

  function spawnSeculoTween(pos, map, color, opts = {}) {
    const fx = seculoTweens[seculoTweenCursor = (seculoTweenCursor + 1) % seculoTweens.length];
    fx.mat.map = map;
    fx.mat.color.set(color);
    fx.mat.rotation = opts.rot ?? Math.random() * Math.PI * 2;
    fx.sprite.position.copy(pos);
    fx.life = fx.max = opts.dur ?? 1;
    fx.from = opts.from ?? 0.24;
    fx.to = opts.to ?? 0.7;
    fx.alpha = opts.alpha ?? 0.9;
    fx.spin = opts.spin ?? 0;
    fx.vx = opts.vx ?? 0;
    fx.vy = opts.vy ?? 0;
    fx.vz = opts.vz ?? 0;
    fx.sprite.scale.set(fx.from, fx.from, 1);
    fx.mat.opacity = fx.alpha;
    fx.sprite.visible = true;
    return fx;
  }

  const SECULO_FLOWER_COLORS = [0xffd166, 0xff9ecb, 0xffb347, 0xff7ab8];
  const SECULO_NOTE_COLORS = [0xffcf66, 0xffe2a0, 0xff9ecb, 0x8fe9ff];
  function seculoCue(kind, pos, power = 1) {
    if (boss.palette !== 'seculo' && seculo.fade < 0.03) return;
    const isNote = kind === 'note';
    const palette = isNote ? SECULO_NOTE_COLORS : SECULO_FLOWER_COLORS;
    const color = palette[Math.floor(Math.random() * palette.length)];
    const a = Math.random() * Math.PI * 2;
    const r = 0.18 + Math.random() * 0.46;
    spawnSeculoTween(pos, isNote ? TEX.floatNote : TEX.seculoFlower, color, {
      from: isNote ? 0.24 : 0.14,
      to: isNote ? 0.5 + Math.random() * 0.2 : 0.38 + Math.random() * 0.22,
      dur: isNote ? 1.05 + Math.random() * 0.55 : 0.7 + Math.random() * 0.45,
      alpha: isNote ? 0.72 : 0.62,
      spin: isNote ? (Math.random() - 0.5) * 1.5 : (Math.random() - 0.5) * 2.6,
      vx: Math.cos(a) * r * (1 + power * 0.55),
      vy: (isNote ? 1.45 : 0.65) + Math.random() * 0.7 + power * 0.42,
      vz: (Math.random() - 0.5) * 0.34,
    });
  }
  function seculoHallNote(power = 1) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const pos = new THREE.Vector3(
      side * (6.4 + Math.random() * 4.6),
      2.0 + Math.random() * 5.2,
      -4.5 - Math.random() * 11,
    );
    seculoCue('note', pos, power);
  }
  function seculoHallFlowers(center, count = 4, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const r = 0.35 + Math.random() * 0.75;
      const pos = center.clone();
      pos.x += Math.cos(a) * r;
      pos.y += Math.sin(a) * r * 0.65;
      seculoCue('flower', pos, power);
    }
  }

  // ------------------------------------------------------------ eclipse stage
  // ECLIPSE turns the void into a cyan-green computer desk: a glowing wall of
  // code, a desktop surface with keyboard and tower, and a monitor holding Kai
  // behind the glass. The chart fires eclipseKai at 1:51, flooding the screen
  // and flooding the lanes with light; the 2:09 surge pumps the whole machine.
  const eclipseRoot = new THREE.Group();
  eclipseRoot.name = 'eclipseStage';
  eclipseRoot.visible = false;
  bg.add(eclipseRoot);

  const eclipseMats = [];
  function eclipseMat(mat, base = 1) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.fog = false;
    eclipseMats.push({ mat, base });
    return mat;
  }

  const eclipseWallMat = eclipseMat(new THREE.MeshBasicMaterial({
    map: TEX.eclipseWall, color: 0x9fffe8,
  }), 0.7);
  const eclipseWall = new THREE.Mesh(new THREE.PlaneGeometry(118, 68), eclipseWallMat);
  eclipseWall.position.set(0, 13, -64);
  eclipseWall.renderOrder = -14;
  eclipseRoot.add(eclipseWall);

  const eclipseFloorTex = TEX.eclipseWall.clone();
  eclipseFloorTex.wrapS = eclipseFloorTex.wrapT = THREE.RepeatWrapping;
  eclipseFloorTex.repeat.set(4.5, 4);
  eclipseFloorTex.needsUpdate = true;
  const eclipseFloorMat = eclipseMat(new THREE.MeshBasicMaterial({
    map: eclipseFloorTex, color: 0x66e8cf,
  }), 0.36);
  const eclipseFloor = new THREE.Mesh(new THREE.PlaneGeometry(124, 100), eclipseFloorMat);
  eclipseFloor.rotation.x = -Math.PI / 2;
  eclipseFloor.position.set(0, -3.7, -34);
  eclipseFloor.renderOrder = -13;
  eclipseRoot.add(eclipseFloor);

  // desk slab and glowing neon trim
  const eclipseDeskMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x0d2b2d }), 0.94);
  const eclipseDesk = new THREE.Mesh(new THREE.BoxGeometry(42, 0.72, 11.5), eclipseDeskMat);
  eclipseDesk.position.set(0, -2.66, -25.2);
  eclipseDesk.renderOrder = -9;
  eclipseRoot.add(eclipseDesk);
  const eclipseDeskTrim = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x4ff2ff }), 0.92);
  const eclipseDeskTrimMesh = new THREE.Mesh(new THREE.BoxGeometry(42.5, 0.14, 0.2), eclipseDeskTrim);
  eclipseDeskTrimMesh.position.set(0, -2.29, -19.42);
  eclipseDeskTrimMesh.renderOrder = -8;
  eclipseRoot.add(eclipseDeskTrimMesh);
  const eclipseDeskTrim2 = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x8dff7a }), 0.72);
  const eclipseDeskTrimMesh2 = new THREE.Mesh(new THREE.BoxGeometry(42.5, 0.1, 0.16), eclipseDeskTrim2);
  eclipseDeskTrimMesh2.position.set(0, -3.02, -19.4);
  eclipseDeskTrimMesh2.renderOrder = -8;
  eclipseRoot.add(eclipseDeskTrimMesh2);

  // keyboard resting on the desk
  const eclipseKeysMat = eclipseMat(new THREE.MeshBasicMaterial({
    map: TEX.eclipseKeys, color: 0xd4fff6,
  }), 0.88);
  const eclipseKeys = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 4.4), eclipseKeysMat);
  eclipseKeys.rotation.x = -Math.PI / 2;
  eclipseKeys.position.set(-1.8, -2.25, -21.4);
  eclipseKeys.renderOrder = -5;
  eclipseRoot.add(eclipseKeys);

  // main monitor
  const eclipseMonitor = new THREE.Group();
  eclipseMonitor.position.set(0, 7.1, -29.5);
  eclipseRoot.add(eclipseMonitor);
  const eclipseBezelMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x122c31 }), 0.98);
  const eclipseBezel = new THREE.Mesh(new THREE.BoxGeometry(20.4, 13.1, 1.0), eclipseBezelMat);
  eclipseBezel.renderOrder = -9;
  eclipseMonitor.add(eclipseBezel);
  const eclipseScreenMat = new THREE.MeshBasicMaterial({
    map: TEX.eclipseScreen, color: 0xc8fff4, transparent: true, opacity: 0,
    depthWrite: false, fog: false,
  });
  const eclipseScreen = new THREE.Mesh(new THREE.PlaneGeometry(18.3, 11.2), eclipseScreenMat);
  eclipseScreen.position.z = 0.52;
  eclipseScreen.renderOrder = -7;
  eclipseMonitor.add(eclipseScreen);
  // monitor bezel neon edges
  const eclipseEdgeMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x5fffe1 }), 0.9);
  const eclipseEdgeGeoH = new THREE.BoxGeometry(20.7, 0.17, 0.17);
  const eclipseEdgeGeoV = new THREE.BoxGeometry(0.17, 12.7, 0.17);
  for (const [geo, px, py] of [
    [eclipseEdgeGeoH, 0, 6.45], [eclipseEdgeGeoH, 0, -6.45],
    [eclipseEdgeGeoV, -10.1, 0], [eclipseEdgeGeoV, 10.1, 0],
  ]) {
    const edge = new THREE.Mesh(geo, eclipseEdgeMat);
    edge.position.set(px, py, 0.58);
    edge.renderOrder = -6;
    eclipseMonitor.add(edge);
  }
  // pedestal stand down to the desk
  const eclipseStandMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x0b1d21 }), 0.96);
  const eclipseStand = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.9, 1.5), eclipseStandMat);
  eclipseStand.position.set(0, -7.2, -0.3);
  eclipseStand.renderOrder = -9;
  eclipseMonitor.add(eclipseStand);
  const eclipseStandBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 3.4), eclipseStandMat);
  eclipseStandBase.position.set(0, -9.42, -0.1);
  eclipseStandBase.renderOrder = -9;
  eclipseMonitor.add(eclipseStandBase);

  // Kai trapped behind the glass. A circular alpha mask turns the portrait
  // into a ringed camera feed on the terminal; normal blending keeps Kai
  // readable instead of washing out into an additive white blob.
  const eclipseKaiMask = (() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 640;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, 512, 640);
    const g = x.createRadialGradient(256, 320, 0, 256, 320, 226);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.84, '#ffffff');
    g.addColorStop(0.93, '#b4b4b4');
    g.addColorStop(1, '#000000');
    x.fillStyle = g;
    x.beginPath(); x.arc(256, 320, 226, 0, Math.PI * 2); x.fill();
    return new THREE.CanvasTexture(c);
  })();
  const eclipseKaiMat = new THREE.MeshBasicMaterial({
    alphaMap: eclipseKaiMask, color: 0xb6ffea,
    transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false,
  });
  // Rasterize the portrait through a canvas at explicit SVG dimensions so
  // WebGL receives a full-resolution texture on every browser.
  fetch('./art/kai.svg')
    .then((res) => res.text())
    .then((svg) => {
      const sized = svg.replace('<svg ', '<svg width="720" height="900" ');
      const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 720; c.height = 900;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, 720, 900);
        const kaiTex = new THREE.CanvasTexture(c);
        kaiTex.colorSpace = THREE.SRGBColorSpace;
        eclipseKaiMat.map = kaiTex;
        eclipseKaiMat.needsUpdate = true;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    })
    .catch(() => {});
  const eclipseKaiMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 9.125), eclipseKaiMat);
  eclipseKaiMesh.position.set(0, -0.05, 0.92);
  eclipseKaiMesh.renderOrder = -4;
  eclipseMonitor.add(eclipseKaiMesh);
  const eclipseKaiGlowMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0x39ffd2, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const eclipseKaiGlow = new THREE.Sprite(eclipseKaiGlowMat);
  eclipseKaiGlow.position.set(0, -0.05, 0.9);
  eclipseKaiGlow.scale.set(8.8, 10.4, 1);
  eclipseKaiGlow.renderOrder = -5;
  eclipseMonitor.add(eclipseKaiGlow);

  // screen aura behind the monitor
  const eclipseAuraMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0x36ffe0, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const eclipseAura = new THREE.Sprite(eclipseAuraMat);
  eclipseAura.position.set(0, 7.1, -30.7);
  eclipseAura.scale.set(36, 29, 1);
  eclipseAura.renderOrder = -13;
  eclipseRoot.add(eclipseAura);

  // side data panel on the left
  const eclipseSidePanel = new THREE.Group();
  eclipseSidePanel.position.set(-17.2, 6.1, -28.2);
  eclipseSidePanel.rotation.y = 0.34;
  eclipseRoot.add(eclipseSidePanel);
  const eclipseSideBezelMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x0b2024 }), 0.94);
  const eclipseSideBezel = new THREE.Mesh(new THREE.BoxGeometry(9.8, 12.8, 0.7), eclipseSideBezelMat);
  eclipseSideBezel.renderOrder = -9;
  eclipseSidePanel.add(eclipseSideBezel);
  const eclipseSideMat = eclipseMat(new THREE.MeshBasicMaterial({
    map: TEX.eclipseWall, color: 0x8dff7a,
  }), 0.78);
  const eclipseSide = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 11.8), eclipseSideMat);
  eclipseSide.position.z = 0.42;
  eclipseSide.renderOrder = -7;
  eclipseSidePanel.add(eclipseSide);

  // server tower on the right of the desk
  const eclipseTower = new THREE.Group();
  eclipseTower.position.set(15.4, 1.45, -27.4);
  eclipseRoot.add(eclipseTower);
  const eclipseTowerMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x0d2529 }), 0.95);
  const eclipseTowerBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 7.5, 4.4), eclipseTowerMat);
  eclipseTowerBody.renderOrder = -9;
  eclipseTower.add(eclipseTowerBody);
  const eclipseTowerRings = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 ? 0x8dff7a : 0x4ff2ff, transparent: true, opacity: 0,
      depthWrite: false, fog: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.13, 4, 28), mat);
    ring.position.set(0, 2.25 - i * 2.25, 2.28);
    ring.renderOrder = -5;
    eclipseTower.add(ring);
    eclipseTowerRings.push({ ring, mat, base: 0.86, spin: (i % 2 ? -1 : 1) * (1.1 + i * 0.25) });
  }
  const eclipseTowerLeds = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glow, color: i % 2 ? 0x8dff7a : 0x4ff2ff, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const led = new THREE.Sprite(mat);
    led.position.set(1.6 - i * 0.9, -3.35, 2.36);
    led.scale.set(0.6, 0.6, 1);
    led.renderOrder = -4;
    eclipseTower.add(led);
    eclipseTowerLeds.push({ sprite: led, mat, phase: i * 1.3 });
  }

  // ceilling light bars
  const eclipseLightMat = eclipseMat(new THREE.MeshBasicMaterial({ color: 0x5fffe1 }), 0.4);
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(18, 0.22, 0.34), eclipseLightMat);
    bar.position.set(side * 19, 19.5, -36);
    bar.rotation.z = -side * 0.36;
    bar.renderOrder = -9;
    eclipseRoot.add(bar);
  }

  // floating pixel motes
  const ECLIPSE_DUST = 220;
  const eclDustPos = new Float32Array(ECLIPSE_DUST * 3);
  const eclDustBase = new Float32Array(ECLIPSE_DUST * 3);
  const eclDustCol = new Float32Array(ECLIPSE_DUST * 3);
  const eclDustPhase = new Float32Array(ECLIPSE_DUST);
  const eclPalette = [new THREE.Color(0x4ff2ff), new THREE.Color(0x8dff7a), new THREE.Color(0xb8fff4)];
  let eclSeed = 0xec11f5e;
  const eclRnd = () => {
    eclSeed = (Math.imul(eclSeed, 1664525) + 1013904223) >>> 0;
    return eclSeed / 4294967296;
  };
  for (let i = 0; i < ECLIPSE_DUST; i++) {
    const o = i * 3;
    const bx = (eclRnd() - 0.5) * 68;
    const by = -3.2 + eclRnd() * 30;
    const bz = -50 + eclRnd() * 44;
    eclDustBase[o] = bx; eclDustBase[o + 1] = by; eclDustBase[o + 2] = bz;
    eclDustPos[o] = bx; eclDustPos[o + 1] = by; eclDustPos[o + 2] = bz;
    const col = eclPalette[i % eclPalette.length];
    eclDustCol[o] = col.r; eclDustCol[o + 1] = col.g; eclDustCol[o + 2] = col.b;
    eclDustPhase[i] = eclRnd() * Math.PI * 2;
  }
  const eclDustGeo = new THREE.BufferGeometry();
  eclDustGeo.setAttribute('position', new THREE.BufferAttribute(eclDustPos, 3));
  eclDustGeo.setAttribute('color', new THREE.BufferAttribute(eclDustCol, 3));
  const eclDustMat = new THREE.PointsMaterial({
    size: 0.56, map: TEX.glow, vertexColors: true, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
  });
  const eclDust = new THREE.Points(eclDustGeo, eclDustMat);
  eclDust.renderOrder = -3;
  eclipseRoot.add(eclDust);

  const eclipse = {
    root: eclipseRoot, fade: 0, target: 0, kick: 0, surge: 0,
    kai: 0, kaiTarget: 0, kaiFlare: 0,
    kaiTriggered: false, surgeTriggered: false,
    screenMat: eclipseScreenMat, auraMat: eclipseAuraMat,
    kaiMat: eclipseKaiMat, kaiMesh: eclipseKaiMesh, kaiGlowMat: eclipseKaiGlowMat,
    kaiBase: new THREE.Vector3(0, -0.05, 0.92),
    monitor: eclipseMonitor, sidePanel: eclipseSidePanel, tower: eclipseTower,
    towerRings: eclipseTowerRings, towerLeds: eclipseTowerLeds,
    dustGeo: eclDustGeo, dustPos: eclDustPos, dustBase: eclDustBase,
    dustPhase: eclDustPhase, dustMat: eclDustMat,
    wallTex: TEX.eclipseWall, floorTex: eclipseFloorTex,
    bgBase: new THREE.Color(0x03030b), bgTint: new THREE.Color(0x05252c),
    fogTint: new THREE.Color(0x062a31),
  };

  function eclipseKai(power = 1) {
    eclipse.kaiTarget = 1;
    eclipse.kaiFlare = Math.max(eclipse.kaiFlare, 0.85 + power * 0.45);
    eclipse.kick = Math.max(eclipse.kick, 0.62 + power * 0.42);
    state.zoomKick = Math.min(1.5, state.zoomKick + 0.24 * power);
    state.shake = Math.min(0.2, state.shake + 0.035 * power);
    eclipseRoot.updateWorldMatrix(true, true);
    const pos = eclipseMonitor.localToWorld(new THREE.Vector3(0, 0, 0.9));
    spawnShock(pos, 0x57ffe0, 4.4 * power);
    spawnShock(pos, 0x8dff7a, 2.8 * power);
    spawnBurst(pos, 0x8dff7a, 26, 4.6);
    spawnBurst(pos, 0x4ff2ff, 18, 5.0);
  }
  function eclipseSurge(power = 1) {
    eclipse.surge = Math.max(eclipse.surge, 1);
    eclipse.kick = Math.max(eclipse.kick, 0.82 + power * 0.48);
    eclipse.kaiFlare = Math.max(eclipse.kaiFlare, 0.5);
    state.zoomKick = Math.min(1.5, state.zoomKick + 0.34 * power);
    state.shake = Math.min(0.2, state.shake + 0.03 * power);
    const pos = new THREE.Vector3(0, 7.0, -27.6);
    spawnShock(pos, 0x57ffe0, 5.2 * power);
    spawnShock(pos, 0xb8ff4d, 3.4 * power);
    spawnBurst(pos, 0x57ffe0, 20, 5.2);
  }
  function eclipseReset() {
    eclipse.kai = 0;
    eclipse.kaiTarget = 0;
    eclipse.kaiFlare = 0;
    eclipse.surge = 0;
    eclipse.kick = 0;
    eclipse.kaiTriggered = false;
    eclipse.surgeTriggered = false;
    eclipseKaiMat.opacity = 0;
    eclipseKaiGlowMat.opacity = 0;
  }

  function updateEclipse(dt, t, pulse, beatPhase) {
    const active = !boss.active && boss.theme === 'eclipse';
    if (!active) {
      // Swapping tracks leaves no ghost of the previous stage behind.
      eclipse.fade = 0;
      eclipseRoot.visible = false;
      eclipse.kai = 0;
      eclipse.kaiTarget = 0;
      eclipse.kaiFlare = 0;
      eclipse.kick = 0;
      eclipse.surge = 0;
      eclipse.kaiTriggered = false;
      eclipse.surgeTriggered = false;
      eclipseKaiMat.opacity = 0;
      eclipseKaiGlowMat.opacity = 0;
      return;
    }
    eclipse.target = 1;
    eclipse.fade += (eclipse.target - eclipse.fade) * (1 - Math.exp(-dt * 2.4));
    const f = eclipse.fade;
    eclipseRoot.visible = f > 0.004;
    eclipse.kick *= Math.exp(-dt * 4.0);
    eclipse.surge *= Math.exp(-dt * 1.9);
    eclipse.kaiFlare *= Math.exp(-dt * 2.3);
    // Chart-timed beats anchored to the Eclipse song: Kai appears behind the
    // glass at 1:51 (111s) and the terminal overflows again at 2:09 (129s).
    // The menu's attract loop keeps Kai faintly visible in the monitor.
    if (state.playing) {
      if (t >= 111 && !eclipse.kaiTriggered) {
        eclipse.kaiTriggered = true;
        eclipseKai(1.15);
      } else if (t < 110.7) {
        eclipse.kaiTriggered = false;
      }
      if (t >= 129 && !eclipse.surgeTriggered) {
        eclipse.surgeTriggered = true;
        eclipseSurge(1.05);
      } else if (t < 128.7) {
        eclipse.surgeTriggered = false;
      }
      eclipse.kaiTarget = t >= 111 ? 1 : 0;
    } else {
      eclipse.kaiTarget = 0.82;
      eclipse.kaiTriggered = false;
      eclipse.surgeTriggered = false;
    }
    const kaiRate = eclipse.kaiTarget > eclipse.kai ? 1.7 : 4.6;
    eclipse.kai += (eclipse.kaiTarget - eclipse.kai) * (1 - Math.exp(-dt * kaiRate));
    if (!eclipseRoot.visible) return;

    if (f > 0.03) {
      for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
    }
    scene.background.copy(eclipse.bgBase).lerp(eclipse.bgTint, f);
    scene.fog.color.copy(eclipse.bgBase).lerp(eclipse.fogTint, f);
    scene.fog.density = 0.0115 - f * 0.0019;

    for (const entry of eclipseMats) entry.mat.opacity = entry.base * f;
    TEX.eclipseWall.offset.y = (t * 0.018) % 1;
    eclipseFloorTex.offset.y = (t * 0.03) % 1;

    const kick = eclipse.kick;
    const surge = eclipse.surge;
    const kai = Math.max(0, Math.min(1, eclipse.kai));
    const flare = eclipse.kaiFlare;

    const ms = 1 + pulse * 0.008 + kick * 0.018 + surge * 0.026;
    eclipseMonitor.scale.setScalar(ms);
    eclipseMonitor.rotation.x = Math.sin(t * 0.37) * 0.01;
    eclipseSidePanel.position.y = 6.1 + Math.sin(t * 0.52 + 1.1) * 0.16;
    eclipseSidePanel.rotation.z = Math.sin(t * 0.33) * 0.012;
    eclipseTower.rotation.y = Math.sin(t * 0.41) * 0.05;

    eclipseScreenMat.opacity = f * (0.93 + 0.05 * pulse);
    eclipseScreenMat.color.setRGB(
      0.66 + 0.16 * pulse + 0.14 * surge + 0.08 * kick,
      0.98,
      0.92 - 0.05 * surge,
    );
    eclipseAuraMat.opacity = f * (0.11 + pulse * 0.09 + kick * 0.11 + surge * 0.14);
    const auraS = 34 + pulse * 3 + kick * 4 + surge * 5;
    eclipseAura.scale.set(auraS, auraS * 0.82, 1);

    // Kai pulses behind the glass once the 1:51 event unlocks the screen.
    eclipseKaiMat.opacity = f * kai * Math.min(1, 0.9 + 0.06 * Math.sin(t * 6.4) + flare * 0.18);
    eclipseKaiGlowMat.opacity = f * kai * Math.min(1, 0.11 + pulse * 0.06 + flare * 0.16 + surge * 0.1);
    const ks = 1 + 0.035 * Math.sin(t * 3.2) + pulse * 0.02 + flare * 0.07;
    eclipseKaiMesh.scale.set(ks, ks, 1);
    eclipseKaiMesh.position.x = eclipse.kaiBase.x + Math.sin(t * 43) * 0.05 * flare;
    eclipseKaiMesh.position.y = eclipse.kaiBase.y + Math.cos(t * 37) * 0.04 * flare;
    eclipseKaiMesh.visible = kai > 0.002;

    for (let i = 0; i < eclipseTowerRings.length; i++) {
      const r = eclipseTowerRings[i];
      r.mat.opacity = f * r.base * (0.7 + 0.3 * Math.sin(t * 2.6 + i * 1.4) + pulse * 0.18);
      r.ring.rotation.z += dt * (r.spin + pulse * 1.8 + kick * 2.6);
      const rs = 1 + pulse * 0.07 + kick * 0.12;
      r.ring.scale.set(rs, rs, 1);
    }
    for (const led of eclipseTowerLeds) {
      led.mat.opacity = f * (0.45 + 0.35 * Math.sin(t * 4.2 + led.phase) + 0.15 * pulse);
    }

    for (let i = 0; i < ECLIPSE_DUST; i++) {
      const o = i * 3, ph = eclDustPhase[i];
      const drift = ((t * (0.62 + (i % 5) * 0.11) + ph) % 30);
      eclDustPos[o] = eclDustBase[o] + Math.sin(t * 0.34 + ph) * 1.15;
      eclDustPos[o + 1] = -3.2 + ((eclDustBase[o + 1] + 3.2 + drift) % 30);
      eclDustPos[o + 2] = eclDustBase[o + 2] + Math.cos(t * 0.27 + ph) * 0.9;
    }
    eclipse.dustGeo.attributes.position.needsUpdate = true;
    eclipse.dustMat.opacity = f * (0.4 + pulse * 0.16 + kick * 0.14 + surge * 0.22 + kai * 0.1);
  }

  // ------------------------------------------------------------ sayno stage
  // I MUST SAY NO mirrors the cover: a navy-black street wrapped in yellow
  // DO NOT ENTER tape, paired eyes covered by a bold I MUST SAY NO strip and
  // blue/red police beacons sweeping across the frame. No character portrait.
  const saynoRoot = new THREE.Group();
  saynoRoot.name = 'saynoStage';
  saynoRoot.visible = false;
  bg.add(saynoRoot);

  const saynoMats = [];
  function saynoMat(mat, base = 1) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.fog = false;
    saynoMats.push({ mat, base });
    return mat;
  }

  const saynoFloorMat = saynoMat(new THREE.MeshBasicMaterial({
    map: TEX.saynoFloor, color: 0xc4c9e8,
  }), 0.82);
  const saynoFloorMesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 110), saynoFloorMat);
  saynoFloorMesh.rotation.x = -Math.PI / 2;
  saynoFloorMesh.position.set(0, -3.68, -38);
  saynoFloorMesh.renderOrder = -13;
  saynoRoot.add(saynoFloorMesh);

  // blue and red siren washes in the upper corners
  const saynoBlueAuraMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0x2a7dff, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const saynoBlueAura = new THREE.Sprite(saynoBlueAuraMat);
  saynoBlueAura.position.set(-29, 15, -52);
  saynoBlueAura.scale.set(54, 46, 1);
  saynoBlueAura.renderOrder = -13;
  saynoRoot.add(saynoBlueAura);

  const saynoRedAuraMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff344d, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const saynoRedAura = new THREE.Sprite(saynoRedAuraMat);
  saynoRedAura.position.set(29, 15, -52);
  saynoRedAura.scale.set(54, 46, 1);
  saynoRedAura.renderOrder = -13;
  saynoRoot.add(saynoRedAura);

  // police light bars
  const saynoBlueBarMat = new THREE.MeshBasicMaterial({
    color: 0x7dbbff, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const saynoRedBarMat = new THREE.MeshBasicMaterial({
    color: 0xff6b7e, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  for (const [side, mat] of [[-1, saynoBlueBarMat], [1, saynoRedBarMat]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.62, 0.7), mat);
    bar.position.set(side * 18.5, 18.2, -30);
    bar.rotation.z = side * -0.05;
    bar.renderOrder = -8;
    saynoRoot.add(bar);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.32, 1.0),
      saynoMat(new THREE.MeshBasicMaterial({ color: 0x141827 }), 0.94),
    );
    base.position.set(side * 18.5, 18.68, -30.1);
    base.renderOrder = -9;
    saynoRoot.add(base);
  }
  const saynoBlueLampMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0x3b9dff, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const saynoBlueLamp = new THREE.Sprite(saynoBlueLampMat);
  saynoBlueLamp.position.set(-18.5, 18.2, -28.8);
  saynoBlueLamp.scale.set(18, 14, 1);
  saynoBlueLamp.renderOrder = -7;
  saynoRoot.add(saynoBlueLamp);
  const saynoRedLampMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff3b52, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const saynoRedLamp = new THREE.Sprite(saynoRedLampMat);
  saynoRedLamp.position.set(18.5, 18.2, -28.8);
  saynoRedLamp.scale.set(18, 14, 1);
  saynoRedLamp.renderOrder = -7;
  saynoRoot.add(saynoRedLamp);

  // graphic eyes and the covering banner
  const saynoEyesMat = new THREE.MeshBasicMaterial({
    map: TEX.saynoEyes, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const saynoEyes = new THREE.Mesh(new THREE.PlaneGeometry(26, 9.75), saynoEyesMat);
  saynoEyes.position.set(0, 12.4, -39);
  saynoEyes.renderOrder = -11;
  saynoRoot.add(saynoEyes);

  const saynoBannerMat = new THREE.MeshBasicMaterial({
    map: TEX.saynoBanner, color: 0xffffff, transparent: true, opacity: 0,
    depthWrite: false, fog: false,
  });
  const saynoBanner = new THREE.Mesh(new THREE.PlaneGeometry(32, 4), saynoBannerMat);
  saynoBanner.position.set(0, 11.75, -36.3);
  saynoBanner.rotation.z = -0.078;
  saynoBanner.renderOrder = -9;
  saynoRoot.add(saynoBanner);

  // police tape strips wrapping the whole stage
  const saynoTapes = [];
  function addSaynoTape(spec) {
    const mat = new THREE.MeshBasicMaterial({
      map: TEX.saynoTape, color: spec.color ?? 0xffffff, transparent: true,
      opacity: 0, depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.z = spec.rotZ;
    mesh.renderOrder = spec.order ?? -11;
    saynoRoot.add(mesh);
    saynoTapes.push({
      mesh, mat, baseX: spec.x, baseY: spec.y, rotZ: spec.rotZ,
      phase: spec.phase, sway: spec.sway ?? 0.02, base: spec.base ?? 0.86,
      bob: spec.bob ?? 0.12,
    });
  }
  addSaynoTape({ x: 0, y: 16.4, z: -45, w: 100, h: 4.6, rotZ: -0.23, phase: 0.2, base: 0.84, order: -12 });
  addSaynoTape({ x: 0, y: 1.6, z: -42, w: 104, h: 4.8, rotZ: 0.21, phase: 1.7, base: 0.8, order: -12 });
  addSaynoTape({ x: -25, y: 10.2, z: -38, w: 74, h: 4.3, rotZ: 1.1, phase: 0.9, base: 0.78, order: -11 });
  addSaynoTape({ x: 25, y: 10.2, z: -38, w: 74, h: 4.3, rotZ: -1.14, phase: 2.4, base: 0.78, order: -11 });
  addSaynoTape({ x: 3, y: 22.2, z: -52, w: 92, h: 4.1, rotZ: 0.12, phase: 3.1, base: 0.52, order: -13, color: 0xc9c4b3 });
  addSaynoTape({ x: -2, y: 5.2, z: -49, w: 98, h: 4.2, rotZ: -0.15, phase: 4.4, base: 0.48, order: -13, color: 0xc9c4b3 });

  // drifting hazard confetti / dust
  const SAYNO_DUST = 200;
  const sayDustPos = new Float32Array(SAYNO_DUST * 3);
  const sayDustBase = new Float32Array(SAYNO_DUST * 3);
  const sayDustCol = new Float32Array(SAYNO_DUST * 3);
  const sayDustPhase = new Float32Array(SAYNO_DUST);
  const sayPalette = [
    new THREE.Color(0xffd23f), new THREE.Color(0xffe680),
    new THREE.Color(0x4f9dff), new THREE.Color(0xff5b6e),
  ];
  let saySeed = 0x1a5a790;
  const sayRnd = () => {
    saySeed = (Math.imul(saySeed, 1664525) + 1013904223) >>> 0;
    return saySeed / 4294967296;
  };
  for (let i = 0; i < SAYNO_DUST; i++) {
    const o = i * 3;
    const bx = (sayRnd() - 0.5) * 72;
    const by = -3.2 + sayRnd() * 30;
    const bz = -52 + sayRnd() * 46;
    sayDustBase[o] = bx; sayDustBase[o + 1] = by; sayDustBase[o + 2] = bz;
    sayDustPos[o] = bx; sayDustPos[o + 1] = by; sayDustPos[o + 2] = bz;
    const col = sayPalette[i % sayPalette.length];
    sayDustCol[o] = col.r; sayDustCol[o + 1] = col.g; sayDustCol[o + 2] = col.b;
    sayDustPhase[i] = sayRnd() * Math.PI * 2;
  }
  const sayDustGeo = new THREE.BufferGeometry();
  sayDustGeo.setAttribute('position', new THREE.BufferAttribute(sayDustPos, 3));
  sayDustGeo.setAttribute('color', new THREE.BufferAttribute(sayDustCol, 3));
  const sayDustMat = new THREE.PointsMaterial({
    size: 0.52, map: TEX.glow, vertexColors: true, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
  });
  const sayDust = new THREE.Points(sayDustGeo, sayDustMat);
  sayDust.renderOrder = -3;
  saynoRoot.add(sayDust);

  const sayno = {
    root: saynoRoot, fade: 0, target: 0, kick: 0,
    blueAuraMat: saynoBlueAuraMat, redAuraMat: saynoRedAuraMat,
    blueLampMat: saynoBlueLampMat, redLampMat: saynoRedLampMat,
    blueBarMat: saynoBlueBarMat, redBarMat: saynoRedBarMat,
    eyesMat: saynoEyesMat, bannerMat: saynoBannerMat, banner: saynoBanner,
    tapes: saynoTapes, dustGeo: sayDustGeo, dustPos: sayDustPos,
    dustBase: sayDustBase, dustPhase: sayDustPhase, dustMat: sayDustMat,
    bgBase: new THREE.Color(0x03030b), bgTint: new THREE.Color(0x0b0e1a),
    fogTint: new THREE.Color(0x0c0f1c),
    colorTmp: new THREE.Color(),
  };

  function updateSayno(dt, t, pulse, beatPhase) {
    const active = !boss.active && boss.theme === 'sayno';
    if (!active) {
      // Swapping tracks leaves no ghost of the previous stage behind.
      sayno.fade = 0;
      sayno.target = 0;
      sayno.kick = 0;
      saynoRoot.visible = false;
      return;
    }
    sayno.target = 1;
    sayno.fade += (1 - sayno.fade) * (1 - Math.exp(-dt * 2.4));
    const f = sayno.fade;
    saynoRoot.visible = f > 0.004;
    sayno.kick *= Math.exp(-dt * 4.2);
    if (!saynoRoot.visible) return;

    if (f > 0.03) {
      for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
    }
    const kick = sayno.kick;
    const siren = t * 4.1;
    const blue = Math.pow(0.5 + 0.5 * Math.sin(siren), 1.5);
    const red = Math.pow(0.5 - 0.5 * Math.sin(siren), 1.5);

    scene.background.copy(sayno.bgBase).lerp(sayno.bgTint, f);
    scene.background.lerp(sayno.colorTmp.setHex(0x2a7dff), f * blue * 0.05);
    scene.background.lerp(sayno.colorTmp.setHex(0xff344d), f * red * 0.05);
    scene.fog.color.copy(sayno.bgBase).lerp(sayno.fogTint, f);
    scene.fog.density = 0.0115 - f * 0.0018;

    for (const entry of saynoMats) entry.mat.opacity = entry.base * f;
    TEX.saynoFloor.offset.y = (t * 0.014) % 1;

    saynoBlueAuraMat.opacity = f * (0.08 + blue * 0.22 + kick * 0.1);
    saynoRedAuraMat.opacity = f * (0.08 + red * 0.22 + kick * 0.1);
    const bs = 52 + blue * 6 + pulse * 3;
    const rs = 52 + red * 6 + pulse * 3;
    saynoBlueAura.scale.set(bs, bs * 0.85, 1);
    saynoRedAura.scale.set(rs, rs * 0.85, 1);

    saynoBlueBarMat.opacity = f * (0.5 + blue * 0.45 + kick * 0.25);
    saynoRedBarMat.opacity = f * (0.5 + red * 0.45 + kick * 0.25);
    saynoBlueBarMat.color.setRGB(0.25 + blue * 0.55, 0.48 + blue * 0.42, 1);
    saynoRedBarMat.color.setRGB(1, 0.24 + red * 0.44, 0.36 + red * 0.3);
    saynoBlueLampMat.opacity = f * (0.08 + blue * 0.32 + kick * 0.16);
    saynoRedLampMat.opacity = f * (0.08 + red * 0.32 + kick * 0.16);
    const bls = 15 + blue * 12 + kick * 4;
    const rls = 15 + red * 12 + kick * 4;
    saynoBlueLamp.scale.set(bls, bls * 0.76, 1);
    saynoRedLamp.scale.set(rls, rls * 0.76, 1);

    saynoEyesMat.opacity = f * (0.68 + pulse * 0.1 + kick * 0.1);
    saynoEyes.position.y = 12.4 + Math.sin(t * 0.62) * 0.14;
    saynoEyes.scale.setScalar(1 + pulse * 0.012 + kick * 0.02);

    saynoBannerMat.opacity = f * (0.9 + pulse * 0.08 + kick * 0.06);
    saynoBanner.rotation.z = -0.078 + Math.sin(t * 0.83) * 0.014;
    saynoBanner.scale.setScalar(1 + pulse * 0.016 + kick * 0.028);
    saynoBanner.position.y = 11.75 + Math.sin(t * 0.71 + 0.6) * 0.1;

    for (const tape of saynoTapes) {
      tape.mesh.rotation.z = tape.rotZ + Math.sin(t * 0.43 + tape.phase) * tape.sway;
      tape.mesh.position.y = tape.baseY + Math.sin(t * 0.7 + tape.phase) * tape.bob;
      tape.mesh.position.x = tape.baseX + Math.sin(t * 0.29 + tape.phase) * 0.35;
      tape.mat.opacity = f * tape.base * (0.84 + 0.16 * Math.sin(t * 1.25 + tape.phase) + pulse * 0.1);
    }

    for (let i = 0; i < SAYNO_DUST; i++) {
      const o = i * 3, ph = sayDustPhase[i];
      const drift = ((t * (0.48 + (i % 5) * 0.09) + ph) % 30);
      sayDustPos[o] = sayDustBase[o] + Math.sin(t * 0.38 + ph) * 1.6;
      sayDustPos[o + 1] = -3.2 + ((sayDustBase[o + 1] + 3.2 + drift) % 30);
      sayDustPos[o + 2] = sayDustBase[o + 2] + Math.cos(t * 0.31 + ph) * 1.2;
    }
    sayno.dustGeo.attributes.position.needsUpdate = true;
    sayno.dustMat.opacity = f * (0.42 + pulse * 0.16 + kick * 0.16);
  }

  // ------------------------------------------------------------ 60 IN stage
  // A candy storm for the 60 IN chart: spinning lollipops, neon spirals and
  // the original dizzy chibi REI loop through the back of the field while
  // pastel washes pulse with the section beat. Everything fades in only for
  // this theme so every other track keeps its own backdrop untouched.
  const sixtyInRoot = new THREE.Group();
  sixtyInRoot.name = 'sixtyInStage';
  sixtyInRoot.visible = false;
  bg.add(sixtyInRoot);
  const sixtyIn = {
    target: 0, fade: 0, kick: 0, wasActive: false, prevBeatPhase: 0,
    bgBase: new THREE.Color(0x03030b),
    bgTint: new THREE.Color(0x2d1046),
    fogTint: new THREE.Color(0x24103b),
    colorTmp: new THREE.Color(),
  };
  const sixtyInHaze = [];
  const sixtyInSwirls = [];
  const sixtyInLollipops = [];
  const sixtyInChibis = [];
  const sixtyInSparks = [];

  const hazeDefs = [
    [-17.5, 10.8, -36, 48, 0xff5fb8, 0.2, 0.0],
    [17.5, 12.2, -37, 50, 0x5ee7ff, 0.18, 1.7],
    [0.5, 17.2, -42, 44, 0xffd166, 0.13, 3.1],
    [-5.5, 2.0, -29, 36, 0xb68cff, 0.12, 4.4],
  ];
  for (const [x, y, z, size, color, base, phase] of hazeDefs) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glow, color, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = -8;
    sixtyInRoot.add(sprite);
    sixtyInHaze.push({ sprite, mat, x, size, base, phase });
  }

  const swirlDefs = [
    [-14.6, 8.7, -32, 22, 0xff7ad9, 0.18, 0.21, 0.2],
    [15.4, 12.1, -34, 24, 0x62f2ff, 0.16, -0.17, 1.8],
    [0.8, 4.0, -29, 20, 0xffd166, 0.12, 0.14, 3.2],
    [-9.8, 15.4, -38, 18, 0xb79cff, 0.14, -0.12, 4.1],
    [11.2, 2.2, -26, 16, 0x7dffb2, 0.13, 0.18, 5.3],
  ];
  for (const [x, y, z, size, color, base, spin, phase] of swirlDefs) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.candySwirl, color, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = -7;
    sixtyInRoot.add(sprite);
    sixtyInSwirls.push({ sprite, mat, x, size, base, spin, phase });
  }

  const lolliMaps = [
    TEX.lollipopPink, TEX.lollipopGold, TEX.lollipopCyan,
    TEX.lollipopViolet, TEX.lollipopMint,
  ];
  // x, y, z, size, map, phase, spin, drift, tilt
  const lolliDefs = [
    [-17.2, 4.2, -24, 8.2, 0, 0.2, 0.3, 0.26, 0.32],
    [17.4, 6.2, -25, 8.8, 2, 1.4, -0.26, 0.22, -0.34],
    [-12.2, 13.8, -31, 6.0, 1, 2.7, 0.34, 0.18, 0.28],
    [12.0, 14.9, -30, 6.6, 3, 3.8, -0.3, 0.2, -0.3],
    [-6.8, 2.2, -20, 4.8, 4, 4.6, 0.38, 0.14, 0.22],
    [7.2, 1.7, -21, 5.1, 0, 5.5, -0.35, 0.16, -0.24],
    [-19.2, 10.6, -28, 4.6, 2, 0.9, 0.42, 0.12, -0.3],
    [19.8, 2.8, -24, 5.0, 1, 2.2, -0.4, 0.16, 0.3],
    [-8.8, 16.6, -36, 4.1, 4, 3.3, 0.3, 0.14, -0.18],
    [8.6, 17.0, -37, 4.3, 0, 5.9, -0.32, 0.15, 0.2],
    [-21.0, 5.4, -30, 3.6, 3, 1.1, 0.45, 0.18, 0.26],
    [21.2, 9.0, -31, 3.8, 4, 4.1, -0.44, 0.17, -0.26],
  ];
  for (const [x, y, z, size, mapIndex, phase, spin, drift, tilt] of lolliDefs) {
    const mat = new THREE.SpriteMaterial({
      map: lolliMaps[mapIndex % lolliMaps.length], transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = -5;
    sixtyInRoot.add(sprite);
    sixtyInLollipops.push({
      sprite, mat, home: new THREE.Vector3(x, y, z),
      size, phase, spin, drift, tilt,
    });
  }

  // The original dizzy chibi REI art ships as a transparent vector sprite.
  const chibiTex = new THREE.TextureLoader().load('./art/rei-chibi-dizzy.svg');
  chibiTex.colorSpace = THREE.SRGBColorSpace;
  const chibiDefs = [
    { x: -14.2, y: 9.1, z: -27, w: 8.8, phase: 0.0, dir: 1, speed: 1.58, halo: 0xffd166 },
    { x: 14.3, y: 10.0, z: -29, w: 6.8, phase: 2.1, dir: -1, speed: 1.42, halo: 0x62f2ff },
  ];
  for (const spec of chibiDefs) {
    const haloMat = new THREE.SpriteMaterial({
      map: TEX.ring, color: spec.halo, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(spec.x, spec.y, spec.z - 0.2);
    halo.scale.set(spec.w * 1.42, spec.w * 1.42, 1);
    halo.renderOrder = -6;
    sixtyInRoot.add(halo);
    const mat = new THREE.SpriteMaterial({
      map: chibiTex, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(spec.x, spec.y, spec.z);
    sprite.scale.set(spec.w, spec.w * (4 / 3), 1);
    sprite.renderOrder = -4;
    sixtyInRoot.add(sprite);
    sixtyInChibis.push({ sprite, mat, ...spec, halo, haloMat, h: spec.w * (4 / 3) });
  }

  const sparkColors = [0xff7ad9, 0xffd166, 0x62f2ff, 0xb79cff, 0x7dffb2, 0xffffff];
  for (let i = 0; i < 30; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.star, color: sparkColors[i % sparkColors.length], transparent: true,
      opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = -3;
    sixtyInRoot.add(sprite);
    sixtyInSparks.push({
      sprite, mat,
      cx: i % 2 ? 11.2 : -11.2,
      cy: 5.0 + (i % 7) * 1.7,
      z: -21 - (i % 4) * 3,
      radius: 3.1 + (i % 5) * 1.25,
      angle: i * 2.39996,
      speed: (i % 2 ? -1 : 1) * (0.17 + (i % 5) * 0.035),
      size: 0.5 + (i % 4) * 0.2,
      phase: i * 1.37,
    });
  }

  function updateSixtyIn(dt, t, pulse, beatPhase) {
    const active = !boss.active && boss.theme === '60-in';
    if (!active) {
      if (sixtyIn.wasActive) {
        sixtyInRoot.visible = false;
        const otherTheme = boss.theme === 'eclipse' || boss.theme === 'sayno'
          || boss.theme === 'seculo' || boss.theme === 'no-trick-left';
        if (!otherTheme) {
          scene.background.setHex(0x03030b);
          scene.fog.color.setHex(0x03030b);
          scene.fog.density = 0.0115;
        }
        sixtyIn.wasActive = false;
      }
      sixtyIn.fade = 0;
      sixtyIn.target = 0;
      sixtyIn.kick = 0;
      sixtyInRoot.visible = false;
      return;
    }
    sixtyIn.wasActive = true;
    sixtyIn.target = 1;
    sixtyIn.fade += (1 - sixtyIn.fade) * (1 - Math.exp(-dt * 2.6));
    sixtyIn.kick *= Math.exp(-dt * 4.2);
    const f = sixtyIn.fade;
    sixtyInRoot.visible = f > 0.004;
    if (!sixtyInRoot.visible) return;

    // Own the backdrop while active: hide the regular neon void.
    for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
    if (state.playing && beatPhase < sixtyIn.prevBeatPhase) {
      sixtyIn.kick = Math.max(sixtyIn.kick, 0.42 + pulse * 0.22);
    }
    sixtyIn.prevBeatPhase = beatPhase;
    const kick = sixtyIn.kick;

    const fitX = state.portrait ? 0.3 : 1;
    const fitS = state.portrait ? 0.64 : 1;
    scene.background.copy(sixtyIn.bgBase).lerp(sixtyIn.bgTint, f * (0.4 + pulse * 0.08));
    scene.background.lerp(sixtyIn.colorTmp.setHex(0xff4fc3), f * (0.014 + pulse * 0.03 + kick * 0.04));
    scene.background.lerp(sixtyIn.colorTmp.setHex(0x36d7ff), f * (0.005 + pulse * 0.012));
    scene.fog.color.copy(scene.background);
    scene.fog.density = 0.0115 - f * 0.0012;

    // Pastel sugar glows breathe behind the field.
    for (const h of sixtyInHaze) {
      const breathe = 0.72 + 0.28 * Math.sin(t * 0.55 + h.phase);
      h.sprite.position.x = h.x * fitX;
      const size = h.size * fitS * (1 + 0.05 * Math.sin(t * 0.4 + h.phase) + pulse * 0.035 + kick * 0.04);
      h.sprite.scale.set(size, size, 1);
      h.mat.opacity = f * h.base * (0.34 + 0.2 * breathe + pulse * 0.06 + kick * 0.05);
    }

    // Neon candy spirals turn slowly against the beat.
    for (const s of sixtyInSwirls) {
      s.sprite.position.x = s.x * fitX;
      s.mat.rotation = s.phase + t * s.spin;
      s.mat.opacity = f * s.base * (0.36 + 0.18 * Math.sin(t * 0.6 + s.phase) + pulse * 0.09 + kick * 0.05);
      const size = s.size * fitS * (1 + 0.05 * Math.sin(t * 0.45 + s.phase) + pulse * 0.04);
      s.sprite.scale.set(size, size, 1);
    }

    // Glossy lollipops loop in a bobbing, spinning ring around the lanes.
    for (const l of sixtyInLollipops) {
      const bob = Math.sin(t * 0.74 + l.phase * 1.3) * 0.62;
      const sway = Math.sin(t * 0.42 + l.phase * 0.7) * l.drift * 2.4;
      l.sprite.position.set(
        l.home.x * fitX + sway * fitX,
        l.home.y + bob + pulse * 0.16,
        l.home.z + Math.sin(t * 0.33 + l.phase) * 0.7,
      );
      l.mat.rotation = l.phase + t * l.spin + Math.sin(t * 0.51 + l.phase) * 0.18;
      const size = l.size * fitS * (1 + 0.045 * Math.sin(t * 1.3 + l.phase) + pulse * 0.05 + kick * 0.045);
      l.sprite.scale.set(size, size, 1);
      l.mat.opacity = f * (0.56 + 0.1 * Math.sin(t * 0.8 + l.phase) + pulse * 0.06 + kick * 0.05);
    }

    // Dizzy chibi REI loops along both sides of the field: each copy drifts
    // around her side, tilts her head in a spiral wobble and hops on the beat.
    for (const c of sixtyInChibis) {
      const drift = t * c.speed * c.dir + c.phase;
      const x = c.x * fitX + Math.cos(drift) * 1.9 * fitX;
      const y = c.y + Math.sin(drift * 1.35 + 0.4) * 0.95 + pulse * 0.55;
      const z = c.z + Math.sin(drift * 0.7) * 0.6;
      c.sprite.position.set(x, y, z);
      c.mat.rotation = Math.sin(drift * 0.95) * 0.2 * c.dir
        + Math.sin(t * 2.7 + c.phase) * 0.045;
      const size = c.w * fitS * (1 + 0.055 * Math.sin(drift * 1.1) + pulse * 0.08 + kick * 0.05);
      c.sprite.scale.set(size, size * (4 / 3), 1);
      c.mat.opacity = f * Math.min(1, 0.9 + 0.08 * Math.sin(t * 0.9 + c.phase) + pulse * 0.06);
      c.halo.position.set(x, y - size * 0.08, z - 0.25);
      const hs = size * 1.42 * (1 + pulse * 0.06 + kick * 0.05);
      c.halo.scale.set(hs, hs, 1);
      c.haloMat.rotation = -t * 0.55 * c.dir + c.phase;
      c.haloMat.opacity = f * (0.16 + 0.07 * Math.sin(t * 1.3 + c.phase) + pulse * 0.1 + kick * 0.06);
    }

    // Star sprinkles orbit the chibis in two loose candy constellations.
    for (const s of sixtyInSparks) {
      const a = s.angle + t * s.speed;
      s.sprite.position.set(
        s.cx * fitX + Math.cos(a) * s.radius * fitX,
        s.cy + Math.sin(a) * s.radius * 0.64 * (state.portrait ? 0.72 : 1),
        s.z + Math.sin(a * 1.5) * 0.9,
      );
      const size = s.size * fitS * (0.82 + 0.24 * Math.sin(t * 2.2 + s.phase) + pulse * 0.22 + kick * 0.14);
      s.sprite.scale.set(size, size, 1);
      s.mat.rotation = t * 0.75 * (s.speed < 0 ? -1 : 1) + s.phase;
      s.mat.opacity = f * Math.min(1, 0.34 + 0.26 * Math.abs(Math.sin(t * 1.6 + s.phase)) + pulse * 0.14 + kick * 0.08);
    }
  }

  // ------------------------------------------------------------ secret stage
  // NO TRICK LEFT: the neon city has been stolen and left to rot in crimson.
  // A corrupted skyline breaks apart under a giant sky ring, debris and white
  // particles spiral into the ring's core and disappear, and an autonomous
  // camera score orbits the field without reacting to the hit lanes.
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const secretRoot = new THREE.Group();
  secretRoot.name = 'secretStage';
  secretRoot.visible = false;
  bg.add(secretRoot);

  const secretMats = [];
  const secretMat = (mat, base = 1) => {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.depthTest = false;
    mat.fog = false;
    secretMats.push({ mat, base });
    return mat;
  };

  // Corrupted city layers.
  const sCityFarMat = secretMat(new THREE.MeshBasicMaterial({
    map: TEX.secretCityFar, color: 0xffffff,
  }), 0.66);
  const sCityFar = new THREE.Mesh(new THREE.PlaneGeometry(176, 48), sCityFarMat);
  sCityFar.position.set(-12, 19, -58);
  sCityFar.renderOrder = -14;
  secretRoot.add(sCityFar);

  const sCityNearMat = secretMat(new THREE.MeshBasicMaterial({
    map: TEX.secretCityNear, color: 0xffffff,
  }), 0.88);
  const sCityNear = new THREE.Mesh(new THREE.PlaneGeometry(138, 38), sCityNearMat);
  sCityNear.position.set(14, 12, -43);
  sCityNear.renderOrder = -13.2;
  secretRoot.add(sCityNear);

  // Giant sky ring: a black swallowed core inside a glowing red torus with
  // broken orbiting arcs and a soft crimson halo.
  const secretRingGroup = new THREE.Group();
  secretRingGroup.position.set(0, 13, -41);
  secretRoot.add(secretRingGroup);

  const sRingVoidMat = secretMat(new THREE.MeshBasicMaterial({
    color: 0x020003,
  }), 0.92);
  const sRingVoid = new THREE.Mesh(new THREE.CircleGeometry(9.25, 64), sRingVoidMat);
  sRingVoid.position.z = -0.25;
  sRingVoid.renderOrder = -12.9;
  secretRingGroup.add(sRingVoid);

  const sRingGlowMat = secretMat(new THREE.SpriteMaterial({
    map: TEX.ring, color: 0xff2448, blending: THREE.AdditiveBlending,
  }), 0.2);
  const sRingGlow = new THREE.Sprite(sRingGlowMat);
  sRingGlow.scale.set(33, 33, 1);
  sRingGlow.position.z = -0.4;
  sRingGlow.renderOrder = -12.8;
  secretRingGroup.add(sRingGlow);

  const sRingMainMat = secretMat(new THREE.MeshBasicMaterial({
    color: 0xff2a4d, blending: THREE.AdditiveBlending,
  }), 0.95);
  const sRingMain = new THREE.Mesh(new THREE.TorusGeometry(9.65, 0.5, 8, 96), sRingMainMat);
  sRingMain.renderOrder = -12.5;
  secretRingGroup.add(sRingMain);

  const sRingThinMat = secretMat(new THREE.MeshBasicMaterial({
    color: 0xffdce2, blending: THREE.AdditiveBlending,
  }), 0.62);
  const sRingThin = new THREE.Mesh(new THREE.TorusGeometry(8.15, 0.14, 6, 84), sRingThinMat);
  sRingThin.renderOrder = -12.4;
  secretRingGroup.add(sRingThin);

  const sRingArcMatA = secretMat(new THREE.MeshBasicMaterial({
    color: 0xff4260, blending: THREE.AdditiveBlending,
  }), 0.7);
  const sRingArcA = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.3, 6, 60, Math.PI * 0.62), sRingArcMatA);
  sRingArcA.rotation.z = 0.28;
  sRingArcA.position.z = 0.12;
  sRingArcA.renderOrder = -12.2;
  secretRingGroup.add(sRingArcA);

  const sRingArcMatB = secretMat(new THREE.MeshBasicMaterial({
    color: 0xffe9ed, blending: THREE.AdditiveBlending,
  }), 0.48);
  const sRingArcB = new THREE.Mesh(new THREE.TorusGeometry(12.1, 0.18, 6, 60, Math.PI * 0.42), sRingArcMatB);
  sRingArcB.rotation.z = Math.PI + 0.55;
  sRingArcB.position.z = 0.2;
  sRingArcB.renderOrder = -12.1;
  secretRingGroup.add(sRingArcB);

  const sRingCoreMat = secretMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xffc6d0, blending: THREE.AdditiveBlending,
  }), 0.2);
  const sRingCore = new THREE.Sprite(sRingCoreMat);
  sRingCore.scale.set(10, 10, 1);
  sRingCore.position.z = 0.35;
  sRingCore.renderOrder = -12.0;
  secretRingGroup.add(sRingCore);

  const sAuraAMat = secretMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff1034, blending: THREE.AdditiveBlending,
  }), 0.18);
  const sAuraA = new THREE.Sprite(sAuraAMat);
  sAuraA.position.set(-25, 18, -52);
  sAuraA.scale.set(56, 44, 1);
  sAuraA.renderOrder = -14.5;
  secretRoot.add(sAuraA);
  const sAuraBMat = secretMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff4f66, blending: THREE.AdditiveBlending,
  }), 0.13);
  const sAuraB = new THREE.Sprite(sAuraBMat);
  sAuraB.position.set(23, 8, -47);
  sAuraB.scale.set(48, 38, 1);
  sAuraB.renderOrder = -14.4;
  secretRoot.add(sAuraB);

  // Swallowed white particles: they drift in white spirals toward the sky
  // ring, brighten as they fall inward, then vanish at the swallowed core.
  const SECRET_PARTICLES = 240;
  const sPartPos = new Float32Array(SECRET_PARTICLES * 3);
  const sPartCol = new Float32Array(SECRET_PARTICLES * 3);
  const sPartAngle = new Float32Array(SECRET_PARTICLES);
  const sPartRad = new Float32Array(SECRET_PARTICLES);
  const sPartPhase = new Float32Array(SECRET_PARTICLES);
  const sPartSpeed = new Float32Array(SECRET_PARTICLES);
  const sPartZ = new Float32Array(SECRET_PARTICLES);
  const sPartTwist = new Float32Array(SECRET_PARTICLES);
  let secSeed = 0x5ec7e7;
  const secRnd = () => {
    secSeed = (Math.imul(secSeed, 1664525) + 1013904223) >>> 0;
    return secSeed / 4294967296;
  };
  for (let i = 0; i < SECRET_PARTICLES; i++) {
    sPartAngle[i] = secRnd() * Math.PI * 2;
    sPartRad[i] = 9.6 + secRnd() * 27;
    sPartPhase[i] = secRnd();
    sPartSpeed[i] = 0.07 + secRnd() * 0.09;
    sPartZ[i] = (secRnd() - 0.5) * 15;
    sPartTwist[i] = 1.7 + secRnd() * 2.6;
    const o = i * 3;
    sPartPos[o] = Math.cos(sPartAngle[i]) * sPartRad[i];
    sPartPos[o + 1] = 13 + Math.sin(sPartAngle[i]) * sPartRad[i] * 0.72;
    sPartPos[o + 2] = -41 + sPartZ[i];
  }
  const sPartGeo = new THREE.BufferGeometry();
  sPartGeo.setAttribute('position', new THREE.BufferAttribute(sPartPos, 3));
  sPartGeo.setAttribute('color', new THREE.BufferAttribute(sPartCol, 3));
  const sPartMat = new THREE.PointsMaterial({
    size: 0.62, map: TEX.glow, vertexColors: true, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true, fog: false,
  });
  const sParts = new THREE.Points(sPartGeo, sPartMat);
  sParts.frustumCulled = false;
  sParts.renderOrder = -9.6;
  secretRoot.add(sParts);

  // Destroyed skyline monoliths framing the field; they lean, crack and sink
  // as the corruption progresses through the song.
  const sMonoBodyMat = secretMat(new THREE.MeshBasicMaterial({ color: 0x180309 }), 0.94);
  const sMonoEdgeMat = secretMat(new THREE.LineBasicMaterial({
    color: 0xff304f, blending: THREE.AdditiveBlending,
  }), 0.56);
  const secretMonoliths = [];
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const w = 2.1 + secRnd() * 3.8;
    const h = 4.5 + secRnd() * 13;
    const geo = new THREE.BoxGeometry(w, h, w * 0.9);
    const group = new THREE.Group();
    group.position.set(side * (8.4 + secRnd() * 12), -3.6, -8 - secRnd() * 24);
    const body = new THREE.Mesh(geo, sMonoBodyMat);
    body.position.y = h / 2;
    body.renderOrder = -11;
    group.add(body);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), sMonoEdgeMat);
    edges.position.y = h / 2;
    edges.renderOrder = -10.9;
    group.add(edges);
    secretRoot.add(group);
    secretMonoliths.push({
      group, h, baseX: group.position.x, baseZ: group.position.z, side,
      phase: secRnd() * Math.PI * 2, threshold: 0.08 + secRnd() * 0.72,
      lean: (secRnd() - 0.5) * 0.18, spin: 0.35 + secRnd() * 0.55,
    });
  }

  // City debris caught in the ring's pull.
  const sDebrisDark = secretMat(new THREE.MeshBasicMaterial({ color: 0x26040c }), 0.92);
  const sDebrisRed = secretMat(new THREE.MeshBasicMaterial({ color: 0xff2f50 }), 0.86);
  const sDebrisWhite = secretMat(new THREE.MeshBasicMaterial({ color: 0xffe9ed }), 0.8);
  const sDebrisMats = [sDebrisDark, sDebrisRed, sDebrisWhite];
  const secretDebris = [];
  for (let i = 0; i < 26; i++) {
    const kind = i % 5;
    const geo = kind < 2
      ? new THREE.BoxGeometry(0.55 + secRnd() * 0.9, 0.35 + secRnd() * 0.7, 0.45 + secRnd() * 0.8)
      : kind < 4
        ? new THREE.OctahedronGeometry(0.4 + secRnd() * 0.65, 0)
        : new THREE.TetrahedronGeometry(0.55 + secRnd() * 0.75, 0);
    const mat = sDebrisMats[i % 3];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -10.5;
    secretRoot.add(mesh);
    secretDebris.push({
      mesh, angle: secRnd() * Math.PI * 2, rad: 12 + secRnd() * 22,
      phase: secRnd(), speed: 0.1 + secRnd() * 0.1, zoff: (secRnd() - 0.5) * 18,
      tilt: secRnd() * Math.PI * 2, spin: new THREE.Vector3(
        (secRnd() - 0.5) * 2.4, (secRnd() - 0.5) * 2.0, (secRnd() - 0.5) * 2.6,
      ), base: 0.75 + secRnd() * 0.85,
    });
  }

  // Corrupted static seams and fracture columns in the air.
  const secretStrips = [];
  for (let i = 0; i < 12; i++) {
    const white = i % 4 === 0;
    const mat = new THREE.MeshBasicMaterial({
      color: white ? 0xffeef1 : (i % 3 ? 0xff2547 : 0x8f0b21),
      transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    strip.position.set((i % 2 ? 1 : -1) * (6 + secRnd() * 18), 7 + secRnd() * 12, -18 - secRnd() * 22);
    strip.rotation.z = (secRnd() - 0.5) * 0.45;
    strip.scale.set(0.12 + secRnd() * 0.34, 7 + secRnd() * 22, 1);
    strip.renderOrder = -10.2;
    strip.userData = {
      x: strip.position.x, y: strip.position.y, z: strip.position.z,
      w: strip.scale.x, h: strip.scale.y, rot: strip.rotation.z,
      phase: secRnd() * Math.PI * 2, speed: 0.7 + secRnd() * 1.8,
    };
    secretRoot.add(strip);
    secretStrips.push({ mesh: strip, mat });
  }

  // Corrupted ground grid.
  const secretGrid = new THREE.GridHelper(92, 46, 0xff2748, 0x260108);
  secretGrid.position.set(0, -3.62, -12);
  secretGrid.material.transparent = true;
  secretGrid.material.opacity = 0;
  secretGrid.material.depthWrite = false;
  secretGrid.material.depthTest = false;
  secretGrid.material.fog = false;
  secretGrid.renderOrder = -8.5;
  secretRoot.add(secretGrid);

  const secret = {
    root: secretRoot,
    fade: 0, wasActive: false, kick: 0, glitch: 0,
    destroy: 0, blackout: 0, skyBoost: 0,
    sectionName: '', sectionProgress: 0,
    cityFar: sCityFar, cityNear: sCityNear,
    cityFarMat: sCityFarMat, cityNearMat: sCityNearMat,
    ringGroup: secretRingGroup, ringMain: sRingMain, ringThin: sRingThin,
    ringMainMat: sRingMainMat, ringThinMat: sRingThinMat,
    ringGlowMat: sRingGlowMat, ringVoidMat: sRingVoidMat, ringCoreMat: sRingCoreMat,
    ringArcA: sRingArcA, ringArcB: sRingArcB,
    ringArcMatA: sRingArcMatA, ringArcMatB: sRingArcMatB,
    auraAMat: sAuraAMat, auraBMat: sAuraBMat,
    partGeo: sPartGeo, partPos: sPartPos, partCol: sPartCol,
    partMat: sPartMat, partData: {
      angle: sPartAngle, rad: sPartRad, phase: sPartPhase,
      speed: sPartSpeed, z: sPartZ, twist: sPartTwist,
    },
    monoliths: secretMonoliths, monoBodyMat: sMonoBodyMat, monoEdgeMat: sMonoEdgeMat,
    debris: secretDebris, debrisMats: sDebrisMats,
    strips: secretStrips, grid: secretGrid,
    bgBase: new THREE.Color(0x050106), bgTint: new THREE.Color(0x2a010a),
    colorTmp: new THREE.Color(),
    whiteTmp: new THREE.Color(0xffffff),
  };

  function resetSecret() {
    secret.kick = 0;
    secret.glitch = 0;
    secret.destroy = 0;
    secret.blackout = 0;
    secret.skyBoost = 0;
  }

  function updateSecret(dt, t, pulse) {
    const active = !boss.active && boss.theme === 'no-trick-left';
    if (!active) {
      if (secret.wasActive) {
        secretRoot.visible = false;
        const themedBg = boss.theme === 'sayno' || boss.theme === 'eclipse'
          || boss.theme === 'seculo' || boss.theme === '60-in';
        if (!themedBg) {
          scene.background.setHex(0x03030b);
          scene.fog.color.setHex(0x03030b);
          scene.fog.density = 0.0115;
        }
        secret.wasActive = false;
      }
      secret.fade = 0;
      secret.target = 0;
      secret.kick = 0;
      secret.glitch = 0;
      secretRoot.visible = false;
      return;
    }
    secret.wasActive = true;
    secret.fade += (1 - secret.fade) * (1 - Math.exp(-dt * 2.3));
    const f = secret.fade;
    secretRoot.visible = f > 0.004;
    secret.kick *= Math.exp(-dt * 4.4);
    secret.glitch *= Math.exp(-dt * 5.2);
    if (!secretRoot.visible) return;

    const sec = state.section;
    const secName = sec?.name || '';
    const secP = sec ? clamp01((t - sec.start) / Math.max(0.001, sec.end - sec.start)) : 0;
    // The pre-chart 1.5s → 36s cutscene already corrupts the city slowly; at
    // 36s the chart hands off from that 0.3 corruption base so nothing snaps
    // back when notes and the HUD switch on.
    const overall = t < 36
      ? (state.secretIntro ? clamp01((t - 1.5) / 34.5) * 0.3 : 0)
      : 0.3 + clamp01((t - 36) / (222.985 - 36)) * 0.7;
    secret.sectionName = secName;
    secret.sectionProgress = secP;

    const blackoutTarget = secName === 'BLACKOUT' ? 1 : 0;
    const skyTarget = secName === 'SKY RING' ? 1 : secName === 'NO TRICK' ? 0.75 : 0.24;
    const destroyTarget = clamp01(Math.max(
      overall,
      secName === 'FRACTURE' ? 0.52 + secP * 0.42 : 0,
      secName === 'NO TRICK' ? 0.72 + secP * 0.28 : 0,
    ));
    secret.blackout += (blackoutTarget - secret.blackout) * (1 - Math.exp(-dt * 2.1));
    secret.skyBoost += (skyTarget - secret.skyBoost) * (1 - Math.exp(-dt * 2.0));
    secret.destroy += (destroyTarget - secret.destroy) * (1 - Math.exp(-dt * 1.4));
    const blackout = secret.blackout;
    const sky = secret.skyBoost;
    const destroy = secret.destroy;
    const kick = secret.kick;
    const glitch = secret.glitch;

    // Own the background: hide the neon void and tint the sky blood-red.
    for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
    cityGroup.visible = false;
    scene.background.copy(secret.bgBase);
    scene.background.lerp(secret.bgTint, f * (0.42 + destroy * 0.5 + sky * 0.18));
    scene.background.lerp(secret.colorTmp.setHex(0x7c081d), f * (0.045 + pulse * 0.055 + kick * 0.06) * (1 - blackout * 0.8));
    scene.background.lerp(secret.colorTmp.setHex(0x010002), f * blackout * 0.62);
    scene.fog.color.copy(scene.background);
    scene.fog.density = 0.0115 + f * (0.0020 + destroy * 0.0016) - f * blackout * 0.0009;

    // Shared static opacity pass; animated pieces override their own below.
    for (const entry of secretMats) entry.mat.opacity = entry.base * f;

    // City scrolls and shears; corruption makes it twitch faster and lean.
    const citySpeed = 0.012 + destroy * 0.026 + kick * 0.03;
    TEX.secretCityFar.offset.x = (TEX.secretCityFar.offset.x + dt * citySpeed) % 1;
    TEX.secretCityNear.offset.x = (TEX.secretCityNear.offset.x + dt * citySpeed * 1.9) % 1;
    const cityGlitch = glitch * 0.9 + Math.max(0, pulse - 0.65) * 0.12;
    sCityFarMat.opacity = f * 0.66 * (1 - blackout * 0.5) * (0.86 + 0.14 * Math.sin(t * 0.8));
    sCityNearMat.opacity = f * 0.88 * (1 - blackout * 0.65) * (0.9 + 0.1 * Math.sin(t * 1.1 + 1));
    sCityFar.position.x = -12 + Math.sin(t * 0.17) * 2.1
      + (Math.floor(t * 13) % 2 ? 1 : -1) * cityGlitch * 0.85;
    sCityFar.position.y = 19 + Math.sin(t * 0.23 + 0.4) * 0.35;
    sCityFar.rotation.z = Math.sin(t * 0.07) * 0.012 + destroy * 0.035;
    sCityNear.position.x = 14 + Math.sin(t * 0.13 + 1) * 2.6
      + (Math.floor(t * 19 + 2) % 2 ? 1 : -1) * cityGlitch * 1.4;
    sCityNear.position.y = 12 + Math.sin(t * 0.19 + 1.3) * 0.45;
    sCityNear.rotation.z = -0.012 + Math.sin(t * 0.09 + 1) * 0.014 - destroy * 0.045;

    // Giant sky ring pulses with the beat and swallows the stage during
    // SKY RING / NO TRICK.
    const rp = 1 + sky * 0.2 + kick * 0.07 + pulse * 0.035;
    secretRingGroup.scale.setScalar(rp);
    secretRingGroup.position.set(
      (Math.floor(t * 9) % 2 ? 1 : -1) * glitch * 0.5 + Math.sin(t * 0.29) * 0.35,
      13 + Math.sin(t * 0.43) * 0.45 + sky * 0.4,
      -41,
    );
    secretRingGroup.rotation.z = t * 0.085 + destroy * 0.35;
    sRingVoidMat.opacity = f * (0.9 - blackout * 0.15);
    sRingGlowMat.opacity = f * (0.13 + sky * 0.15 + pulse * 0.08 + kick * 0.1);
    sRingMainMat.opacity = f * (0.86 + sky * 0.1 + pulse * 0.09 + kick * 0.14);
    sRingMainMat.color.setHex(0xff2447).lerp(secret.whiteTmp, 0.08 + pulse * 0.3 + kick * 0.18);
    sRingThinMat.opacity = f * (0.46 + pulse * 0.22 + sky * 0.12);
    sRingArcMatA.opacity = f * (0.6 + pulse * 0.24 + kick * 0.2);
    sRingArcMatB.opacity = f * (0.38 + pulse * 0.18 + sky * 0.12);
    sRingArcA.rotation.z = 0.28 - t * 0.23;
    sRingArcB.rotation.z = Math.PI + 0.55 + t * 0.31;
    sRingCoreMat.opacity = f * (0.09 + sky * 0.1 + kick * 0.22 + pulse * 0.1);
    const coreScale = 8 + sky * 3 + kick * 4 + pulse * 1.6;
    sRingCore.scale.set(coreScale, coreScale, 1);
    sAuraAMat.opacity = f * (0.1 + pulse * 0.06 + blackout * 0.03);
    sAuraBMat.opacity = f * (0.08 + pulse * 0.05);
    sAuraA.position.x = -25 + Math.sin(t * 0.11) * 2.4;
    sAuraB.position.x = 23 + Math.cos(t * 0.13) * 2.6;

    // White particles spiral in and are swallowed by the ring core.
    const flow = 0.72 + destroy * 0.62 + sky * 0.18;
    const pullKick = 1 - Math.min(0.25, kick * 0.12 + pulse * 0.03);
    for (let i = 0; i < SECRET_PARTICLES; i++) {
      const o = i * 3;
      const p = ((t * sPartSpeed[i] * flow + sPartPhase[i]) % 1 + 1) % 1;
      const a = sPartAngle[i] + p * sPartTwist[i] + t * 0.06;
      const r = sPartRad[i] * Math.pow(1 - p, 1.32) * pullKick;
      sPartPos[o] = Math.cos(a) * r * 1.12;
      sPartPos[o + 1] = 13 + Math.sin(a) * r * 0.72;
      sPartPos[o + 2] = -41 + sPartZ[i] * (1 - p) + Math.sin(a * 1.6 + i) * 1.4 * (1 - p);
      // Bright white stream, then extinguished completely at the core.
      const fade = Math.pow(Math.max(0, 1 - p), 0.52) * Math.min(1, p * 9);
      const hot = fade * (0.85 + pulse * 0.25 + kick * 0.3);
      sPartCol[o] = hot;
      sPartCol[o + 1] = hot * 0.94;
      sPartCol[o + 2] = hot * 0.96;
    }
    sPartGeo.attributes.position.needsUpdate = true;
    sPartGeo.attributes.color.needsUpdate = true;
    sPartMat.opacity = f * (0.82 + pulse * 0.12 + kick * 0.12);
    sPartMat.size = 0.56 + sky * 0.12 + kick * 0.14 + pulse * 0.05;

    // Skyline monoliths tilt and collapse as the corruption spreads.
    sMonoBodyMat.opacity = f * 0.94 * (1 - blackout * 0.22);
    sMonoEdgeMat.opacity = f * (0.42 + pulse * 0.1 + kick * 0.22);
    for (let i = 0; i < secretMonoliths.length; i++) {
      const m = secretMonoliths[i];
      const fall = clamp01((destroy - m.threshold) / 0.42);
      const eased = fall * fall * (3 - 2 * fall);
      const g = m.group;
      g.position.x = m.baseX + m.side * eased * 2.4 + Math.sin(t * 0.7 + m.phase) * 0.14 + (Math.floor(t * 17 + i) % 2 ? 1 : -1) * glitch * 0.35 * eased;
      g.position.z = m.baseZ + eased * (3 + (i % 3) * 1.8);
      g.position.y = -3.6 - eased * m.h * 0.72;
      g.rotation.z = m.lean + m.side * eased * (0.58 + (i % 4) * 0.1)
        + Math.sin(t * 0.8 + m.phase) * 0.025;
      g.rotation.x = Math.sin(t * 0.55 + m.phase * 1.3) * 0.035 + eased * 0.28;
      g.scale.y = 1 - eased * 0.18;
    }

    // Debris and city fragments orbit and fall into the sky ring.
    const debrisFlow = 0.55 + destroy * 1.05;
    for (let i = 0; i < secretDebris.length; i++) {
      const d = secretDebris[i];
      const p = ((t * d.speed * debrisFlow + d.phase) % 1 + 1) % 1;
      const a = d.angle + p * 1.55 + t * 0.05;
      const r = d.rad * Math.pow(1 - p, 0.9) * pullKick;
      d.mesh.position.set(
        Math.cos(a) * r * 1.15,
        13 + Math.sin(a) * r * 0.72,
        -41 + d.zoff * (1 - p) + Math.sin(a * 1.3 + d.tilt) * 1.2 * (1 - p),
      );
      const s = d.base * Math.max(0.001, 1 - p) * (0.8 + pulse * 0.12 + kick * 0.18);
      d.mesh.scale.setScalar(s);
      d.mesh.rotation.set(
        d.tilt + t * d.spin.x,
        t * d.spin.y,
        t * d.spin.z,
      );
    }
    const debrisOp = f * (0.86 + pulse * 0.08);
    sDebrisDark.opacity = debrisOp;
    sDebrisRed.opacity = debrisOp;
    sDebrisWhite.opacity = debrisOp;

    // Fracture seams flicker and shear around the sides of the field.
    for (let i = 0; i < secretStrips.length; i++) {
      const st = secretStrips[i];
      const u = st.mesh.userData;
      const flick = 0.35 + 0.65 * Math.abs(Math.sin(t * u.speed * 2.2 + u.phase));
      const energy = 0.06 + pulse * 0.2 + kick * 0.28 + glitch * 0.5 + destroy * 0.16;
      st.mat.opacity = f * Math.min(0.75, energy * flick) * (1 - blackout * 0.25);
      st.mesh.position.x = u.x + (Math.floor(t * 21 + i * 3) % 2 ? 1 : -1) * (glitch * 0.9 + destroy * 0.15);
      st.mesh.position.y = u.y + Math.sin(t * 0.6 + u.phase) * 0.7;
      const stretch = 0.75 + 0.35 * Math.abs(Math.sin(t * 0.9 + u.phase));
      st.mesh.scale.set(u.w, u.h * stretch, 1);
      st.mesh.rotation.z = u.rot + Math.sin(t * 0.4 + u.phase) * 0.06;
    }

    secretGrid.material.opacity = f * (0.15 + pulse * 0.07 + kick * 0.1 + destroy * 0.06) * (1 - blackout * 0.35);
    secretGrid.position.x = Math.sin(t * 0.23) * 0.8 + (Math.floor(t * 11) % 2 ? 1 : -1) * glitch * 0.6;
    secretGrid.position.z = -12 + Math.cos(t * 0.19) * 1.2;
  }

  // Autonomous camera score for the secret stage. It is driven purely by
  // song time, the current section and the beat pulse -- never by which lane
  // the player hits -- then bossPlayFraming keeps the live lane field readable.
  function secretCamera(t, pulse) {
    const amp = state.playing ? 1 : 0.45;
    // Pre-chart cutscene: a wide, slow push-in over the corrupted skyline
    // that is deliberately not tied to the hit line. At 36s the regular
    // autonomous camera takes over (the "reset" cut into gameplay).
    if (state.secretIntro) {
      const introP = clamp01((t - 1.5) / 34.5);
      const eased = introP * introP * (3 - 2 * introP);
      const v = state.view;
      camera.position.set(
        Math.sin(t * 0.33) * 5.2 + Math.sin(t * 0.91 + 0.4) * 0.9,
        v.camY + 5.4 - eased * 4.7 + Math.sin(t * 0.47) * 0.85,
        v.camZ + 9.4 - eased * 8.4 + Math.cos(t * 0.31) * 1.3,
      );
      camera.lookAt(
        Math.sin(t * 0.24 + 0.7) * 1.7,
        6.4 - eased * 2.2 + Math.sin(t * 0.4) * 0.45,
        -9 - eased * 7,
      );
      return (Math.sin(t * 0.43) * 0.055 + Math.sin(t * 0.87 + 0.5) * 0.025) * amp;
    }
    const sec = state.section;
    const secName = sec?.name || '';
    const sp = sec ? clamp01((t - sec.start) / Math.max(0.001, sec.end - sec.start)) : 0;
    const ease = Math.sin(sp * Math.PI);
    const orbitX = Math.sin(t * 0.31) * 1.9 + Math.sin(t * 0.77 + 0.6) * 0.55;
    const driftY = Math.sin(t * 0.27 + 1.1) * 0.7 + Math.sin(t * 0.61) * 0.25;
    const driftZ = Math.cos(t * 0.29) * 1.35 + Math.sin(t * 0.53 + 0.8) * 0.35;
    let lift = 0, pull = 0, pan = 0, rollBase = 0.035;
    switch (secName) {
      case 'CORRUPTION': lift = 0.15; pull = -0.2; pan = Math.sin(t * 0.2) * 0.5; rollBase = 0.022; break;
      case 'CITY': lift = 0.35; pull = -0.5; pan = Math.cos(t * 0.17) * 0.8; break;
      case 'VEIN': lift = 0.1; pull = -0.7; pan = Math.sin(t * 0.24 + 0.5) * 1.1; rollBase = 0.05; break;
      case 'SKY RING': lift = 1.5; pull = -1.1; pan = Math.sin(t * 0.2) * 0.4; rollBase = 0.04; break;
      case 'FRACTURE': lift = 0.45; pull = -0.4; pan = Math.sin(t * 0.55) * 1.4; rollBase = 0.06; break;
      case 'BLACKOUT': lift = -0.35; pull = 1.0; pan = Math.sin(t * 0.16) * 0.6; rollBase = 0.03; break;
      case 'NO TRICK': lift = 0.85; pull = -1.4; pan = Math.sin(t * 0.33) * 1.6; rollBase = 0.075; break;
      default: break;
    }
    const v = state.view;
    camera.position.set(
      orbitX + pan + Math.sin(t * 0.9 + sp * 6) * 0.35 * ease,
      v.camY + driftY + lift * (0.4 + 0.6 * ease) + pulse * 0.1,
      v.camZ - state.zoomKick * 1.05 + driftZ + pull * (0.4 + 0.6 * ease) + Math.cos(t * 0.7) * 0.3,
    );
    camera.position.x *= amp;
    camera.position.y = v.camY + (camera.position.y - v.camY) * amp;
    camera.position.z = v.camZ - state.zoomKick * 1.05 + (camera.position.z - (v.camZ - state.zoomKick * 1.05)) * amp;
    const lookX = Math.sin(t * 0.26 + 0.9) * 0.95 * amp + pan * 0.35;
    const lookY = 4.05 + Math.sin(t * 0.37) * 0.45 * amp
      + (secName === 'SKY RING' ? 0.9 * amp : 0)
      + (secName === 'NO TRICK' ? 0.55 * amp : 0) + pulse * 0.06;
    camera.lookAt(lookX, lookY, -2.0);
    if (secret.glitch > 0.02) {
      camera.position.x += (Math.random() - 0.5) * secret.glitch * 0.3;
      camera.position.y += (Math.random() - 0.5) * secret.glitch * 0.2;
    }
    return (Math.sin(t * 0.47) * rollBase + Math.sin(t * 0.91 + 0.4) * 0.018
      + (secret.glitch > 0.02 ? (Math.random() - 0.5) * secret.glitch * 0.06 : 0)) * amp;
  }

  // ------------------------------------------------------------ city skyline
  // A pair of parallax skyline planes. They are procedural textures, so the
  // whole city is only two draw calls; it scrolls behind the field for the
  // intro / breakdown of the second track without touching the frame budget.
  const cityGroup = new THREE.Group();
  cityGroup.position.z = -1;
  bg.add(cityGroup);
  const cityLayers = [];
  function cityLayer(map, width, height, x, y, z, color) {
    const mat = new THREE.MeshBasicMaterial({
      map, color, transparent: true, opacity: 0, depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    mesh.position.set(x, y, z);
    mesh.renderOrder = -2;
    cityGroup.add(mesh);
    cityLayers.push({ mesh, mat, map, base: y, speed: 0 });
    return mesh;
  }
  cityLayer(TEX.cityFar, 150, 42, -24, 19, -54, 0xa8e4ff);
  cityLayer(TEX.cityNear, 118, 34, 38, 12, -36, 0xffc2a0);
  cityLayers[0].speed = 0.0028;
  cityLayers[1].speed = 0.0062;
  cityGroup.visible = false;

  // ------------------------------------------------------------ gothic nave
  // The boss track's intro is staged inside a cathedral that spans the whole
  // depth of the scene. The nave is built from dark stone planes, emissive
  // stained glass and candle glows, so it reads as 3D while the camera flies
  // through it without adding lights or shadow maps.
  const church = new THREE.Group();
  church.name = 'bossChurch';
  church.visible = false;
  bg.add(church);
  const churchMats = [];
  function churchMat(mat, base = 1) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    churchMats.push({ mat, base });
    return mat;
  }

  const churchFloorMat = churchMat(new THREE.MeshBasicMaterial({
    map: TEX.bossFloor, color: 0xb9a98e, fog: false,
  }), 0.95);
  const churchFloor = new THREE.Mesh(new THREE.PlaneGeometry(48, 116), churchFloorMat);
  churchFloor.rotation.x = -Math.PI / 2;
  churchFloor.position.set(0, -3.64, -26);
  churchFloor.renderOrder = -9;
  church.add(churchFloor);

  // Continuous ashlar walls behind the glass, plus the end wall that holds the
  // rose window. The planes face inward, so the intro's fly-out camera shots
  // still see straight into the nave instead of hitting a black barrier.
  const wallMat = churchMat(new THREE.MeshBasicMaterial({
    map: TEX.naveSide, color: 0xffffff, fog: false,
  }), 0.9);
  const wallGeo = new THREE.PlaneGeometry(78, 34);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(side * 11.62, 10, -27);
    wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    wall.renderOrder = -8;
    church.add(wall);
  }
  const endWallMat = churchMat(new THREE.MeshBasicMaterial({
    map: TEX.naveEnd, color: 0x3a3048, fog: false,
  }), 0.96);
  const endWall = new THREE.Mesh(new THREE.PlaneGeometry(52, 46), endWallMat);
  endWall.position.set(0, 12, -66);
  endWall.renderOrder = -8;
  church.add(endWall);

  // Stone piers and their gold ribs silhouette the nave on both sides.
  const stoneMat = churchMat(new THREE.MeshBasicMaterial({ color: 0x140f1d, fog: false }), 1);
  const pierGeo = new THREE.BoxGeometry(1.35, 18, 1.35);
  for (let bay = 0; bay < 6; bay++) {
    const z = 4 - bay * 11;
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(pierGeo, stoneMat);
      pier.position.set(side * 11.4, 4.2, z);
      pier.renderOrder = -7;
      church.add(pier);
    }
  }

  // Stained-glass lancets alternate textures and glow additively.
  const lancetGeo = new THREE.PlaneGeometry(4.7, 11.4);
  for (let bay = 0; bay < 5; bay++) {
    const z = -1.5 - bay * 11.4;
    for (const side of [-1, 1]) {
      const mat = churchMat(new THREE.MeshBasicMaterial({
        map: bay % 2 ? TEX.gothicB : TEX.gothicA,
        color: side < 0 ? 0xffe2bb : 0xffc4ca,
        transparent: true, depthWrite: false, blending: THREE.NormalBlending, fog: false,
      }), 0.96);
      const windowMesh = new THREE.Mesh(lancetGeo, mat);
      windowMesh.position.set(side * 11.34, 7.4, z);
      windowMesh.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      windowMesh.renderOrder = -5;
      church.add(windowMesh);
    }
  }

  // Rose window above the altar, and the giant clock that becomes the stage.
  const roseMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.rose, color: 0xfff1c8, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.NormalBlending, fog: false,
  }), 0.6);
  // The rose window is mounted behind the clock so the clock reads as the eye
  // of the cathedral instead of a second dial stacked above the first one.
  const roseWindow = new THREE.Sprite(roseMat);
  roseWindow.position.set(0, 12.6, -56);
  roseWindow.scale.set(34, 34, 1);
  roseWindow.renderOrder = -4;
  church.add(roseWindow);

  const roseAuraMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff4d6d, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  }), 0.045);
  const roseAura = new THREE.Sprite(roseAuraMat);
  roseAura.position.set(0, 12.6, -57);
  roseAura.scale.set(44, 44, 1);
  roseAura.renderOrder = -5;
  church.add(roseAura);

  const bossClockGroup = new THREE.Group();
  bossClockGroup.name = 'bossClock';
  bossClockGroup.position.set(0, 10.4, -39);
  church.add(bossClockGroup);

  const bossBackMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.bossBack, color: 0xffffff, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.NormalBlending, fog: false,
  }), 1);
  const bossBack = new THREE.Sprite(bossBackMat);
  bossBack.scale.set(21.6, 21.6, 1);
  bossBack.position.z = -0.06;
  bossBack.renderOrder = -3.5;
  bossClockGroup.add(bossBack);

  const bossFaceMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.bossClock, color: 0xfff3d0, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.NormalBlending, fog: false,
  }), 0.74);
  const bossFace = new THREE.Sprite(bossFaceMat);
  bossFace.scale.set(21, 21, 1);
  bossFace.renderOrder = -3;
  bossClockGroup.add(bossFace);

  const bossAuraMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xff9a5e, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  }), 0.055);
  const bossAura = new THREE.Sprite(bossAuraMat);
  bossAura.scale.set(29, 29, 1);
  bossAura.renderOrder = -4;
  bossClockGroup.add(bossAura);

  function bossHand(map, color, scale, base) {
    const mat = churchMat(new THREE.SpriteMaterial({
      map, color, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    }), base);
    const s = new THREE.Sprite(mat);
    s.center.set(0.5, 0.06);
    s.position.set(0, 0, 0.4);
    s.scale.set(scale, scale * 7.1, 1);
    s.renderOrder = -2;
    bossClockGroup.add(s);
    return s;
  }
  const bossHandSlow = bossHand(TEX.clockHand, 0xffd166, 1.1, 0.72);
  const bossHandFast = bossHand(TEX.clockHand, 0xff4d6d, 0.8, 0.86);
  const bossHubMat = churchMat(new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xfff3d0, transparent: true, depthWrite: false,
    depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  }), 0.38);
  const bossHub = new THREE.Sprite(bossHubMat);
  bossHub.scale.set(2.2, 2.2, 1);
  bossHub.position.z = 0.5;
  bossHub.renderOrder = -1;
  bossClockGroup.add(bossHub);

  // Candles along the aisle: cheap additive sprites with a slow flicker.
  const candles = [];
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 2 - Math.floor(i / 2) * 5.4;
    const mat = churchMat(new THREE.SpriteMaterial({
      map: TEX.glow, color: 0xffca7a, transparent: true, depthWrite: false,
      depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    }), 0.15);
    const candle = new THREE.Sprite(mat);
    candle.position.set(side * (3.6 + (i % 3) * 1.6), -2.7 + (i % 2) * 0.5, z);
    candle.scale.set(0.62, 0.62, 1);
    candle.renderOrder = -4;
    church.add(candle);
    candles.push({ sprite: candle, mat, base: 0.15, phase: i * 1.7 });
  }

  const mistSprites = [];
  for (let i = 0; i < 5; i++) {
    const mat = churchMat(new THREE.SpriteMaterial({
      map: TEX.glow, color: i % 2 ? 0x9b6bff : 0xff9a5e, transparent: true,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    }), 0.018);
    const mist = new THREE.Sprite(mat);
    mist.position.set((i % 2 ? 1 : -1) * (6 + i * 2.2), 1.6 + i * 1.3, -10 - i * 9);
    mist.scale.set(16 + i * 3, 9 + i * 1.5, 1);
    mist.renderOrder = -6;
    church.add(mist);
    mistSprites.push({ sprite: mist, mat, base: 0.018, phase: i * 2.1 });
  }

  // ------------------------------------------------------------ stage
  const stage = new THREE.Group();
  scene.add(stage);
  const laneRoot = new THREE.Group();
  stage.add(laneRoot);
  const noteRoot = new THREE.Group();
  noteRoot.renderOrder = 5;
  stage.add(noteRoot);

  const lanes = [];
  const baseX = [];
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * SPACING;
    baseX.push(x);
    const z = ARC * x * x;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    laneRoot.add(g);

    const color = new THREE.Color(LANE_COLORS[i]);

    const beamMat = new THREE.SpriteMaterial({
      map: TEX.beam, color: color.clone(), transparent: true, opacity: 0.08,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const beam = new THREE.Sprite(beamMat);
    beam.center.set(0.5, 0);
    beam.position.set(0, 0.04, -0.02);
    beam.scale.set(1.16, 12.6, 1);
    beam.renderOrder = 0;
    g.add(beam);

    const lineMat = new THREE.SpriteMaterial({
      map: TEX.line, color: color.clone(), transparent: true, opacity: 0.62,
      depthWrite: false, depthTest: false, blending: THREE.NormalBlending, fog: false,
    });
    const line = new THREE.Sprite(lineMat);
    line.center.set(0.5, 0);
    line.position.set(0, 0.04, 0.02);
    line.scale.set(0.36, 12.4, 1);
    line.renderOrder = 1;
    g.add(line);

    const ringMat = new THREE.SpriteMaterial({
      map: TEX.ring, color: color.clone(), transparent: true, opacity: 0.95,
      depthWrite: false, depthTest: false, blending: THREE.NormalBlending, fog: false,
    });
    const ring = new THREE.Sprite(ringMat);
    ring.position.set(0, 0.02, 0.22);
    ring.scale.set(1.65, 1.65, 1);
    ring.renderOrder = 3;
    g.add(ring);

    // soft glow under the ring
    const glowMat = new THREE.SpriteMaterial({
      map: TEX.glow, color: color.clone(), transparent: true, opacity: 0.13,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(0, -0.02, 0.18);
    glow.scale.set(2.2, 2.2, 1);
    glow.renderOrder = 2;
    g.add(glow);

    // a soft light packet that climbs a hidden lane during a charted flourish
    const ghostMat = new THREE.SpriteMaterial({
      map: TEX.glow, color: color.clone().lerp(new THREE.Color(0xffffff), 0.25),
      transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const ghost = new THREE.Sprite(ghostMat);
    ghost.position.set(0, 0.2, 0.08);
    ghost.scale.set(1.1, 1.1, 1);
    ghost.renderOrder = 4;
    ghost.visible = false;
    g.add(ghost);

    lanes.push({
      group: g, beam, line, ring, glow, ghost, color: color.clone(),
      targetColor: color.clone(), flash: 0, active: 0, baseX: x,
      ghostFx: null, angle: 0, pitch: 0, screenAngle: 0, screen: null,
    });
  }

  // ------------------------------------------------------------ wind
  // In the boss stage any lane that is not playable becomes a stream of wind:
  // ribbons that travel up in Y while sweeping through X and Z and spinning in
  // screen space. During the intro all eight lanes are free, so the empty
  // church fills with moving light instead of a static playfield.
  const windRoot = new THREE.Group();
  windRoot.name = 'bossWind';
  stage.add(windRoot);
  const windStreams = [];
  for (let i = 0; i < 8; i++) {
    const color = new THREE.Color(BOSS_LANE_COLORS[i]);
    const ribbons = [];
    for (let k = 0; k < 6; k++) {
      const mat = new THREE.SpriteMaterial({
        map: TEX.beam, color: color.clone().lerp(new THREE.Color(0xffffff), 0.24 + k * 0.03),
        transparent: true, opacity: 0, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.center.set(0.5, 0.5);
      sprite.renderOrder = 4;
      sprite.visible = false;
      windRoot.add(sprite);
      ribbons.push(sprite);
    }
    const glows = [];
    for (let k = 0; k < 3; k++) {
      const mat = new THREE.SpriteMaterial({
        map: TEX.glow, color: color.clone(),
        transparent: true, opacity: 0, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 5;
      sprite.visible = false;
      windRoot.add(sprite);
      glows.push(sprite);
    }
    windStreams.push({ lane: i, ribbons, glows, power: 0, seed: i * 2.399963 });
  }

  // INTENTION lives in a different world; building it once and fading it in
  // per track keeps the menu and the cathedral completely unaffected.
  const intention = createIntentionStage({
    scene, camera, lanes, stage, TEX,
  });

  // ------------------------------------------------------------ clock
  // CHRONOSTASIS' signature background event. The two lanes that sit outside
  // the playable 4/6-lane field become the clock's hands: lane 0 is the slow
  // hour hand, lane 7 is the fast minute/second hand. They share the lane
  // colors, so the background literally reuses the unused lanes rather than
  // adding an unrelated decoration.
  const clockGroup = new THREE.Group();
  clockGroup.position.set(0, 13.2, -28);
  clockGroup.visible = false;
  bg.add(clockGroup);

  const clockFaceMat = new THREE.SpriteMaterial({
    map: TEX.clockFace, color: 0xfff1c8, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const clockFace = new THREE.Sprite(clockFaceMat);
  clockFace.scale.set(21.6, 21.6, 1);
  clockFace.renderOrder = -5;
  clockGroup.add(clockFace);

  const clockAuraMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xffc85e, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const clockAura = new THREE.Sprite(clockAuraMat);
  clockAura.scale.set(29, 29, 1);
  clockAura.renderOrder = -6;
  clockGroup.add(clockAura);

  const slowColor = new THREE.Color(LANE_COLORS[0]);
  const fastColor = new THREE.Color(LANE_COLORS[7]);
  const clockSlowMat = new THREE.SpriteMaterial({
    map: TEX.clockHand, color: slowColor, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const clockSlow = new THREE.Sprite(clockSlowMat);
  clockSlow.center.set(0.5, 0.07);
  clockSlow.position.set(0, 0, 0.22);
  clockSlow.scale.set(1.02, 6.8, 1);
  clockSlow.renderOrder = -4;
  clockGroup.add(clockSlow);

  const clockFastMat = new THREE.SpriteMaterial({
    map: TEX.clockHand, color: fastColor, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const clockFast = new THREE.Sprite(clockFastMat);
  clockFast.center.set(0.5, 0.07);
  clockFast.position.set(0, 0, 0.26);
  clockFast.scale.set(0.76, 9.6, 1);
  clockFast.renderOrder = -4;
  clockGroup.add(clockFast);

  const clockHubMat = new THREE.SpriteMaterial({
    map: TEX.glow, color: 0xfff3d0, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const clockHub = new THREE.Sprite(clockHubMat);
  clockHub.scale.set(1.9, 1.9, 1);
  clockHub.position.z = 0.3;
  clockHub.renderOrder = -3;
  clockGroup.add(clockHub);

  // Each unused outer lane also carries its own dial. Lane 0 spins with the
  // slow hour hand, lane 7 with the fast minute hand, so the two dormant lanes
  // visibly host the background clock even while the central face is far away.
  function makeLaneDial(lane) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.clockDial, color: new THREE.Color(LANE_COLORS[lane]), transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    // Nudge the dial toward the field so its full ring stays on screen at wide
    // aspect ratios; it still sits inside the unused lane's footprint.
    sprite.position.set(lane === 0 ? 0.86 : -0.86, 7.6, 0.24);
    sprite.scale.set(2.75, 2.75, 1);
    sprite.renderOrder = 2;
    sprite.visible = false;
    lanes[lane].group.add(sprite);
    return sprite;
  }
  const dialSlow = makeLaneDial(0);
  const dialFast = makeLaneDial(7);

  const clock = {
    group: clockGroup, face: clockFace, aura: clockAura, hub: clockHub,
    handSlow: clockSlow, handFast: clockFast, dialSlow, dialFast,
    slowColor, fastColor,
    target: 0, fade: 0, mode: 'off', frozen: false, rate: 1,
    runTime: 0, anchorT: 0, anchorRun: 0,
    slowAngle: 0, fastAngle: 0, slowKick: 0, fastKick: 0, kick: 0,
  };

  // ------------------------------------------------------------ pendulum
  // STASIS gimmick: one lane leaves the playfield and becomes the swinging rod
  // of an antique clock. Its bob passes through a fixed centre target, and the
  // chart schedules one floating note for every time the bob crosses centre.
  const PENDULUM_GOLD = 0xffd166;
  const pendulum = {
    active: false, target: 0, fade: 0,
    period: 2.4146, originT: 0, baseAmp: 0.42,
    pivot: new THREE.Vector3(0, 11.8, 1.2),
    center: new THREE.Vector3(0, 2.6, 1.32),
    length: 9.2, angle: 0.42,
    kick: 0, missFlash: 0,
    times: [], states: [], notes: [],
  };
  const pendRoot = new THREE.Group();
  pendRoot.visible = false;
  scene.add(pendRoot);
  const goldColor = new THREE.Color(PENDULUM_GOLD);
  const goldPale = new THREE.Color(0xfff1c8);
  const redColor = new THREE.Color(0xff335f);

  function swingSprite(map, color, order, scale) {
    const mat = new THREE.SpriteMaterial({
      map, color: color.clone(), transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    sprite.renderOrder = order;
    sprite.visible = false;
    pendRoot.add(sprite);
    return sprite;
  }

  const pendRod = swingSprite(TEX.pendulumRod, goldPale, 5, 1);
  // Anchor at the texture's bottom (the pivot) so the arm rotates from the clock hub.
  pendRod.center.set(0.5, 0);
  const pendPivot = swingSprite(TEX.glow, goldPale, 6, 1.5);
  const pendBobGlow = swingSprite(TEX.glow, goldColor, 7, 2.2);
  const pendBob = swingSprite(TEX.ring, goldPale, 8, 2.0);
  const pendTargetGlow = swingSprite(TEX.glow, goldColor, 6, 3.2);
  // Draw the target over the bob so its ring stays readable at the crossing.
  const pendTarget = swingSprite(TEX.ring, goldPale, 10, 2.9);
  const pendTargetInner = swingSprite(TEX.glow, goldPale, 9, 1.5);

  // Loose notes drifting around the dial while the gimmick runs.
  const floaters = [];
  for (let i = 0; i < 7; i++) {
    const s = swingSprite(TEX.floatNote, goldPale, 6, 1);
    s.userData.r = 2.7 + (i % 3) * 1.1;
    s.userData.scale = 0.8 + (i % 4) * 0.16;
    s.userData.op = 0.42 + (i % 3) * 0.12;
    floaters.push(s);
  }

  function pendulumLayout() {
    const portrait = state.portrait;
    pendulum.pivot.set(0, portrait ? 11.0 : 11.8, 1.2);
    pendulum.length = portrait ? 7.0 : 7.8;
    pendulum.center.set(0, pendulum.pivot.y - pendulum.length, 1.32);
    pendulum.baseAmp = portrait ? 0.27 : 0.42;
    pendPivot.position.copy(pendulum.pivot);
    pendTarget.position.copy(pendulum.center);
    pendTargetGlow.position.copy(pendulum.center);
    pendTargetInner.position.copy(pendulum.center);
  }

  function startPendulum({ start = 0, period = 2.4146, amplitude = 0.42, times = [] } = {}) {
    pendulum.active = true;
    pendulum.target = 1;
    pendulum.period = period || 2.4146;
    pendulum.originT = start;
    pendulum.baseAmp = amplitude || 0.42;
    pendulum.times = times.slice();
    pendulum.states = times.map(() => 'pending');
    pendulum.kick = Math.max(pendulum.kick, 0.5);
    for (const s of pendulum.notes) {
      pendRoot.remove(s);
      s.material.dispose();
    }
    pendulum.notes = pendulum.times.map((nt, i) => {
      const mat = new THREE.SpriteMaterial({
        map: TEX.floatNote, color: goldColor.clone(), transparent: true, opacity: 0,
        depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
      });
      const s = new THREE.Sprite(mat);
      const a = i * 2.399963;
      const r = 3.3 + (i % 3) * 0.85;
      s.userData.off = { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.66 };
      s.renderOrder = 7;
      s.visible = false;
      pendRoot.add(s);
      return s;
    });
    pendulum.fade = Math.max(pendulum.fade, 0.002);
    pendulumLayout();
  }

  function stopPendulum() {
    pendulum.active = false;
    pendulum.target = 0;
    for (const s of pendulum.notes) s.visible = false;
  }

  function pendulumReset() {
    stopPendulum();
    pendulum.fade = 0;
    pendulum.kick = 0;
    pendulum.missFlash = 0;
    pendulum.states = [];
    pendRoot.visible = false;
  }

  function swingResolve(index, kind = 'hit') {
    if (pendulum.states[index] !== undefined) pendulum.states[index] = kind;
    const s = pendulum.notes[index];
    if (s) s.visible = false;
    const pos = pendulum.center;
    if (kind === 'hit') {
      pendulum.kick = 1;
      spawnBurst(pos, PENDULUM_GOLD, 22, 3.4);
      spawnShock(pos, PENDULUM_GOLD, 3.1);
    } else {
      pendulum.missFlash = 1;
      spawnBurst(pos, 0xff335f, 10, 1.5);
      spawnShock(pos, 0xff335f, 1.9);
    }
  }

  function swingWhiff() {
    pendulum.kick = Math.max(pendulum.kick, 0.14);
  }

  const pendV = new THREE.Vector3();
  const pendV2 = new THREE.Vector3();
  function pendulumTargetScreen() {
    camera.updateMatrixWorld();
    pendV.copy(pendulum.center).project(camera);
    pendV2.copy(pendulum.center);
    pendV2.y += 1.5;
    pendV2.project(camera);
    const x = (pendV.x * 0.5 + 0.5) * innerWidth;
    const y = (-pendV.y * 0.5 + 0.5) * innerHeight;
    const y2 = (-pendV2.y * 0.5 + 0.5) * innerHeight;
    return { x, y, radius: Math.max(60, Math.min(118, Math.abs(y - y2))) };
  }

  function updatePendulum(dt, t) {
    pendulum.fade += (pendulum.target - pendulum.fade) * (1 - Math.exp(-dt * 3.1));
    const vis = pendulum.fade > 0.012;
    pendRoot.visible = vis;
    if (!vis) return;

    pendulum.kick = Math.max(0, pendulum.kick - dt * 3.2);
    pendulum.missFlash = Math.max(0, pendulum.missFlash - dt * 2.6);

    const amp = pendulum.baseAmp;
    const theta = amp * Math.cos(((t - pendulum.originT) / pendulum.period) * Math.PI * 2);
    pendulum.angle = theta;
    const bx = Math.sin(theta) * pendulum.length;
    const by = -Math.cos(theta) * pendulum.length;
    pendRod.position.copy(pendulum.pivot);
    pendRod.scale.set(0.5, pendulum.length, 1);
    pendRod.material.rotation = Math.PI + theta;
    pendPivot.position.copy(pendulum.pivot);
    pendBobGlow.position.set(pendulum.pivot.x + bx, pendulum.pivot.y + by, pendulum.pivot.z + 0.12);
    pendBob.position.set(pendulum.pivot.x + bx, pendulum.pivot.y + by, pendulum.pivot.z + 0.16);

    const crossing = Math.max(0, 1 - Math.abs(theta) / Math.max(0.001, amp));
    const bobPulse = 1 + pendulum.kick * 0.22 + crossing * 0.05;
    pendBobGlow.scale.set(2.2 * bobPulse, 2.2 * bobPulse, 1);
    pendBob.scale.set(2.0 * bobPulse, 2.0 * bobPulse, 1);
    pendRod.visible = true;
    pendPivot.visible = true;
    pendBob.visible = true;
    pendBobGlow.visible = true;

    const cf = pendulum.fade;
    const flash = pendulum.missFlash;
    pendRod.material.opacity = cf * 0.62;
    pendPivot.material.opacity = cf * (0.55 + crossing * 0.3);
    pendBobGlow.material.opacity = cf * (0.24 + crossing * 0.16 + pendulum.kick * 0.14);
    pendBob.material.opacity = cf * (0.78 + pendulum.kick * 0.2);
    pendBob.material.color.copy(goldPale).lerp(redColor, flash);
    pendBobGlow.material.color.copy(goldColor).lerp(redColor, flash);

    const tPulse = 1 + crossing * 0.08 + pendulum.kick * 0.14;
    pendTarget.scale.set(2.9 * tPulse, 2.9 * tPulse, 1);
    pendTargetGlow.scale.set(3.2 * tPulse, 3.2 * tPulse, 1);
    pendTargetInner.scale.set(1.5 * tPulse, 1.5 * tPulse, 1);
    pendTarget.material.opacity = cf * (0.5 + crossing * 0.3 + pendulum.kick * 0.18);
    pendTargetGlow.material.opacity = cf * (0.05 + crossing * 0.04 + pendulum.kick * 0.06);
    pendTargetInner.material.opacity = cf * (0.16 + crossing * 0.12);
    pendTarget.material.color.copy(goldPale).lerp(redColor, flash * 0.7);

    for (const n of pendulum.notes) {
      const i = pendulum.notes.indexOf(n);
      const nt = pendulum.times[i];
      const state = pendulum.states[i];
      const lead = nt - t;
      if (state !== 'pending' || lead > 1.55 || lead < -0.35) {
        n.visible = false;
        continue;
      }
      const p = Math.max(0, Math.min(1, 1 - lead / 1.55));
      const e = 1 - Math.pow(1 - p, 3);
      const off = n.userData.off;
      n.position.set(
        pendulum.center.x + off.x * (1 - e),
        pendulum.center.y + off.y * (1 - e) + Math.sin(t * 2.2 + i) * 0.1 * (1 - e),
        pendulum.center.z + 0.14,
      );
      const sc = 1.5 + e * 0.55 + Math.sin(t * 7 + i) * 0.03;
      n.scale.set(sc, sc, 1);
      n.material.opacity = cf * (0.2 + e * 0.78);
      n.visible = true;
    }

    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      const a = t * 0.24 + i * 2.399963;
      const r = f.userData.r;
      f.position.set(
        pendulum.center.x + Math.cos(a) * r,
        pendulum.center.y + Math.sin(a * 1.3) * r * 0.6 + Math.sin(t * 0.9 + i) * 0.24,
        pendulum.center.z + 0.05,
      );
      f.material.rotation = Math.sin(t * 0.5 + i) * 0.32;
      const s = f.userData.scale;
      f.scale.set(s, s, 1);
      f.material.opacity = cf * f.userData.op * (0.55 + 0.45 * Math.sin(t * 1.5 + i * 1.7));
      f.visible = true;
    }
  }

  // ------------------------------------------------------------ notes
  function makeNote(lane, type, free = false) {
    const palette = lanePalette();
    const color = new THREE.Color(palette[lane]);
    const group = new THREE.Group();
    group.renderOrder = 5;
    // Normal notes live inside their lane's moving frame: when the lane fans
    // or tilts, the note positions (and hold bodies) follow the diagonal path.
    // Boss notes are stage-space and follow a curved free-flight path instead.
    if (free) noteRoot.add(group);
    else lanes[lane].group.add(group);

    // Pulsing halo sits behind the note and swells as it meets the hit ring.
    const haloMat = new THREE.SpriteMaterial({
      map: TEX.glow, color: color.clone().lerp(new THREE.Color(0xffffff), 0.2),
      transparent: true, opacity: 0.32, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(1.72, 1.72, 1);
    halo.renderOrder = 3;
    group.add(halo);

    // Spinning broken orbit adds an animated layer around every note.
    const orbitMat = new THREE.SpriteMaterial({
      map: TEX.noteOrbit, color: color.clone().lerp(new THREE.Color(0xffffff), 0.38),
      transparent: true, opacity: 0.5, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const orbit = new THREE.Sprite(orbitMat);
    orbit.scale.set(1.26, 1.26, 1);
    orbit.renderOrder = 5;
    group.add(orbit);

    const headMat = new THREE.SpriteMaterial({
      map: TEX.note, color, transparent: true, opacity: 1,
      depthWrite: false, depthTest: false, blending: THREE.NormalBlending, fog: false,
    });
    const head = new THREE.Sprite(headMat);
    head.scale.set(1.04, 1.04, 1);
    head.renderOrder = 6;
    group.add(head);

    let body = null, tail = null;
    if (type === 'hold') {
      const bodyMat = new THREE.SpriteMaterial({
        map: TEX.hold, color: color.clone().lerp(new THREE.Color(0xffffff), 0.15),
        transparent: true, opacity: 0.72, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      });
      body = new THREE.Sprite(bodyMat);
      body.center.set(0.5, 0.5);
      body.renderOrder = 4;
      group.add(body);

      const tailMat = new THREE.SpriteMaterial({
        map: TEX.note, color: color.clone(), transparent: true, opacity: 0.85,
        depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
      });
      tail = new THREE.Sprite(tailMat);
      tail.scale.set(0.68, 0.68, 1);
      tail.renderOrder = 5;
      group.add(tail);
    }
    return { group, head, halo, orbit, body, tail, color, free: !!free };
  }

  // Free-flight path for boss notes. The note still lands on its lane ring at
  // y = 0, but its approach sweeps through X and Z, so the chart reads as notes
  // crossing the whole clock face instead of falling down eight static wires.
  function freeNotePose(lane, y, seed = 0) {
    const g = lanes[lane].group;
    const f = Math.max(0, Math.min(1, y / 12.2));
    const curve = Math.pow(f, 0.82);
    const sway = Math.sin(seed * 2.17 + y * 0.37) * (1.45 + (seed % 3) * 0.22)
      + Math.sin(seed * 0.73 + y * 0.19) * 0.7;
    const depth = Math.cos(seed * 1.31 + y * 0.29) * 1.4;
    return {
      x: g.position.x + sway * curve,
      y,
      z: g.position.z + 0.24 + depth * curve,
      sway: sway * curve,
    };
  }

  // PLANET DROP doubles converge from the sides toward the centre of the
  // field. Notes live inside their lane frame, so the pose is a local offset
  // that is zero at the hit ring and bows inward (toward the centre lanes) as
  // the note falls. Mirrored pairs read as one closing gesture while still
  // landing exactly on their own lane ring at y = 0.
  function convergePose(lane, y, seed = 0) {
    const base = lanes[lane].baseX;
    const f = Math.max(0, y);
    const curve = Math.pow(Math.min(1, f / 11.5), 0.92);
    const spread = 0.62 + 0.08 * Math.sin(seed * 1.7);
    const x = -base * spread * curve;
    const z = 0.24 + Math.cos(seed * 0.9 + y * 0.22) * 0.38 * Math.min(1, f / 10);
    return { x, y, z };
  }

  // ------------------------------------------------------------ fx
  // particles
  const PMAX = 720;
  const pPos = new Float32Array(PMAX * 3).fill(-999);
  const pCol = new Float32Array(PMAX * 3);
  const pVel = new Float32Array(PMAX * 3);
  const pLife = new Float32Array(PMAX);
  const pMax = new Float32Array(PMAX);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({
    size: 0.3, map: TEX.glow, vertexColors: true, transparent: true,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true, fog: false,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.renderOrder = 9;
  scene.add(points);
  let pCursor = 0;

  function spawnBurst(pos, color, count = 16, power = 3.2) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      const i = pCursor = (pCursor + 1) % PMAX;
      pPos[i * 3] = pos.x + (Math.random() - .5) * 0.15;
      pPos[i * 3 + 1] = pos.y + (Math.random() - .5) * 0.15;
      pPos[i * 3 + 2] = pos.z + (Math.random() - .5) * 0.15;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = power * (0.35 + Math.random() * 0.9);
      pVel[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
      pVel[i * 3 + 1] = Math.cos(ph) * sp + 0.6;
      pVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
      const white = Math.random() < 0.35;
      pCol[i * 3] = white ? 1 : c.r;
      pCol[i * 3 + 1] = white ? 1 : c.g;
      pCol[i * 3 + 2] = white ? 1 : c.b;
      pLife[i] = pMax[i] = 0.35 + Math.random() * 0.5;
    }
  }

  // shockwaves
  const shocks = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.ring, color: 0xffffff, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(0.8, 0.8, 1);
    s.renderOrder = 8;
    s.visible = false;
    scene.add(s);
    shocks.push({ sprite: s, life: 0, max: 0.38 });
  }
  let shockCursor = 0;
  function spawnShock(pos, color, scale = 2.8) {
    const s = shocks[shockCursor = (shockCursor + 1) % shocks.length];
    s.sprite.position.copy(pos);
    s.sprite.material.color.set(color);
    s.sprite.material.opacity = 0.95;
    s.sprite.scale.set(0.7, 0.7, 1);
    s.sprite.visible = true;
    s.life = s.max = 0.38;
    s.scale = scale;
  }

  // Beat echoes: small ring pulses that leave a dormant lane sideways, drag
  // to a stop and fade out. A fixed pool keeps this cheap during dense charts.
  const echoes = [];
  for (let i = 0; i < 54; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.ring, color: 0xffffff, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(0.6, 0.6, 1);
    s.renderOrder = 7;
    s.visible = false;
    stage.add(s);
    echoes.push({ sprite: s, life: 0, max: 1, delay: 0, vx: 0, vy: 0, base: 0.5, alpha: 0.6, spin: 0 });
  }
  let echoCursor = 0;

  // Judgement and tap accents share one tiny sprite pool. Each entry can show
  // a hard-edged circle ripple, a faceted diamond pulse or a four-point star,
  // tweening its scale and drifting outward when a splash is needed.
  const shapeFxs = [];
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.ring, color: 0xffffff, transparent: true, opacity: 0,
      depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 8;
    s.visible = false;
    scene.add(s);
    shapeFxs.push({
      sprite: s, life: 0, max: 1, from: 0.5, to: 2.5, alpha: 1,
      spin: 0, vx: 0, vy: 0, vz: 0,
    });
  }
  let shapeCursor = 0;
  function spawnShape(pos, color, map, opts = {}) {
    const fx = shapeFxs[shapeCursor = (shapeCursor + 1) % shapeFxs.length];
    fx.sprite.material.map = map || TEX.ring;
    fx.sprite.material.color.set(color);
    fx.sprite.position.copy(pos);
    fx.sprite.material.rotation = opts.rot ?? Math.random() * Math.PI * 2;
    fx.life = fx.max = opts.dur ?? 0.42;
    fx.from = opts.from ?? 0.55;
    fx.to = opts.to ?? 2.8;
    fx.alpha = opts.alpha ?? 0.95;
    fx.spin = opts.spin ?? 0;
    fx.vx = opts.vx ?? 0;
    fx.vy = opts.vy ?? 0;
    fx.vz = opts.vz ?? 0;
    fx.sprite.scale.set(fx.from, fx.from, 1);
    fx.sprite.material.opacity = fx.alpha;
    fx.sprite.visible = true;
    return fx;
  }

  // ------------------------------------------------------------ state
  const state = {
    view: {
      rotY: 0, rotZ: 0, tilt: 0, spread: 1, y: 0,
      camZ: 17.2, camY: 6.7, bloom: 0.8, spin: 0.04,
      spacing: SPACING, ring: 1.65,
    },
    target: {
      rotY: 0, rotZ: 0, tilt: 0, spread: 1, y: 0,
      camZ: 17.2, camY: 6.7, bloom: 0.8, spin: 0.04,
      spacing: SPACING, ring: 1.65,
    },
    section: null,
    energy: 0.4,
    keyCount: 8,
    active: new Set([0, 1, 2, 3, 4, 5, 6, 7]),
    pulse: 0,
    shake: 0,
    zoomKick: 0,
    noteSpeed: 8.2,
    time: 0,
    playing: false,
    secretIntro: false,
    gameOver: false,
    gameOverElapsed: 0,
    gameOverFromPos: new THREE.Vector3(0, 6.7, 17.2),
    gameOverFromFov: 46,
    spacing: SPACING,
    ringScale: 1.65,
    portrait: false,
    mouse: new THREE.Vector2(),
    laneXNow: baseX.slice(),
    bpm: 100,
    beatOffset: 0.535,
    energyPulse: 0,
    motion: { style: 'fan', amp: 0.06, speed: 0.5, pitch: 0.03 },
    targetMotion: { style: 'fan', amp: 0.06, speed: 0.5, pitch: 0.03 },
    laneAngle: new Float32Array(8),
    lanePitch: new Float32Array(8),
    screenAngle: new Float32Array(8),
    city: 0,
    cityTarget: 0,
    live: new Set([0, 1, 2, 3, 4, 5, 6, 7]),
  };

  // ------------------------------------------------------------ boss stage
  const boss = {
    active: false, mode: 'off', intro: false, theme: 'untouchable',
    fieldFade: 1, fieldTarget: 1, fieldHidden: false,
    fieldGuard: 0,
    intentFocus: 0, intentFocusTarget: 0,
    churchFade: 0, churchTarget: 0,
    clockFade: 0, clockTarget: 0,
    windBoost: 0, glitch: 0,
    slowAngle: 0, fastAngle: 0, handKick: 0, hubKick: 0,
    palette: 'normal',
  };
  const bossCam = {
    lock: false,
    pos: new THREE.Vector3(0, 6.7, 17.2),
    look: new THREE.Vector3(0, 4.05, 0),
    targetPos: new THREE.Vector3(0, 6.7, 17.2),
    targetLook: new THREE.Vector3(0, 4.05, 0),
    fov: 46, targetFov: 46, roll: 0, targetRoll: 0, rate: 3,
  };

  function lanePalette() {
    if (boss.active) return boss.theme === 'intention' ? INTENTION_LANE_COLORS : BOSS_LANE_COLORS;
    if (boss.theme === 'sleeve') return SLEEVE_LANE_COLORS;
    if (boss.theme === 'planet') return PLANET_LANE_COLORS;
    if (boss.theme === 'seculo') return SECULO_LANE_COLORS;
    if (boss.theme === 'eclipse') return ECLIPSE_LANE_COLORS;
    if (boss.theme === 'sayno') return SAYNO_LANE_COLORS;
    if (boss.theme === 'no-trick-left') return SECRET_LANE_COLORS;
    if (boss.theme === '60-in') return SIXTY_IN_LANE_COLORS;
    return LANE_COLORS;
  }

  function applyBossPalette() {
    const palette = lanePalette();
    if (boss.active) boss.palette = 'boss';
    else if (boss.theme === 'sleeve') boss.palette = 'sleeve';
    else if (boss.theme === 'planet') boss.palette = 'planet';
    else if (boss.theme === 'seculo') boss.palette = 'seculo';
    else if (boss.theme === 'eclipse') boss.palette = 'eclipse';
    else if (boss.theme === 'sayno') boss.palette = 'sayno';
    else if (boss.theme === 'no-trick-left') boss.palette = 'secret';
    else if (boss.theme === '60-in') boss.palette = '60-in';
    else boss.palette = 'normal';
    const pure = boss.palette === 'sleeve' || boss.palette === 'planet'
      || boss.palette === 'seculo' || boss.palette === 'eclipse' || boss.palette === 'sayno'
      || boss.palette === 'secret' || boss.palette === '60-in'
      || (boss.active && boss.theme === 'intention');
    const secColor = state.section?.color;
    for (let i = 0; i < 8; i++) {
      lanes[i].color.set(palette[i]);
      lanes[i].targetColor.copy(lanes[i].color);
      if (!pure && secColor) lanes[i].targetColor.lerp(new THREE.Color(secColor), 0.24);
    }
  }

  function setBoss(mode = 'off', theme = boss.theme) {
    const next = mode || 'off';
    const nextTheme = theme === 'intention' ? 'intention'
      : theme === 'planet' ? 'planet'
      : theme === 'sleeve' ? 'sleeve'
      : theme === 'seculo' ? 'seculo'
      : theme === 'eclipse' ? 'eclipse'
      : theme === 'sayno' ? 'sayno'
      : theme === 'no-trick-left' ? 'no-trick-left'
      : theme === '60-in' ? '60-in' : 'untouchable';
    const themeChanged = boss.theme !== nextTheme;
    boss.theme = nextTheme;
    const isIntent = nextTheme === 'intention';
    boss.mode = next;
    boss.active = next !== 'off';
    boss.intro = next === 'intro' || next === 'preview';
    boss.fieldTarget = next === 'play' || next === 'outro' ? 1 : 0;
    if (theme === 'intention' && next === 'intro') boss.fieldTarget = 1;
    if (isIntent) {
      boss.churchTarget = 0;
      boss.clockTarget = 0;
      if (themeChanged) {
        boss.churchFade = 0;
        boss.clockFade = 0;
        church.visible = false;
        bossClockGroup.visible = false;
      }
      intention.setActive(boss.active);
      if (next === 'preview') intention.setPhase('preview');
      else if (next === 'intro') intention.setPhase('void');
      else if (next === 'play' && boss.intro) intention.setPhase('ocean');
      else if (next === 'outro') intention.setPhase('dawn');
    } else {
      boss.churchTarget = next === 'off' ? 0 : next === 'intro' ? 1 : next === 'preview' ? 0.66 : 0.46;
      boss.clockTarget = next === 'off' ? 0 : next === 'intro' ? 1 : 0.94;
      if (themeChanged || next === 'off') intention.setActive(false);
    }
    if (next === 'off' || next === 'preview') boss.cameraLock = false;
    if (next === 'off' || next === 'preview' || next === 'intro') {
      boss.intentFocus = 0;
      boss.intentFocusTarget = 0;
      boss.fieldGuard = 0;
    }
    if (next === 'intro') {
      // Start the cinematic from a wide shot; the chart's first camera event
      // takes over on the opening downbeat.
      boss.cameraLock = true;
      if (isIntent) {
        bossCam.pos.set(0, 10, 34);
        bossCam.look.set(0, 11, -70);
      } else {
        bossCam.pos.set(0, 12, 34);
        bossCam.look.set(0, 14, -60);
      }
      bossCam.targetPos.copy(bossCam.pos);
      bossCam.targetLook.copy(bossCam.look);
      bossCam.fov = bossCam.targetFov = isIntent ? 52 : 54;
      bossCam.roll = bossCam.targetRoll = 0;
      boss.slowAngle = 0;
      boss.fastAngle = 0;
      boss.glitch = 0;
      boss.windBoost = 0;
      boss.handKick = 0;
      boss.hubKick = 0;
    }
    if (next === 'off' || next === 'preview') {
      // The menu returns to the normal lens: the gameplay framing guard may
      // have widened the camera during the boss stage.
      bossCam.fov = bossCam.targetFov = state.portrait ? 52 : 46;
      bossCam.roll = bossCam.targetRoll = 0;
      bossCam.lock = false;
      camera.fov = bossCam.fov;
      camera.updateProjectionMatrix();
    }
    if (!isIntent) {
      boss.fieldHidden = false;
      noteRoot.visible = true;
    }
    applyBossPalette();
  }

  // INTENTION's dawn is note-less. The lane field stays visible so the ocean
  // and the rainbow sync bar own the frame; only the note layer is switched off.
  function setIntentNoteLayerHidden(on) {
    noteRoot.visible = !on;
  }

  // INTENTION's overture and dawn are lane-less. The flag is folded into the
  // field visibility test below so the regular lane fades still own the rest
  // of the game.
  function setIntentFieldHidden(on) {
    boss.fieldHidden = !!on;
    noteRoot.visible = !on;
  }

  function bossCameraEvent(pos, look, fov = 49, roll = 0, dur = 0.8) {
    boss.cameraLock = true;
    bossCam.targetPos.set(pos[0], pos[1], pos[2]);
    bossCam.targetLook.set(look[0], look[1], look[2]);
    bossCam.targetFov = fov;
    bossCam.targetRoll = roll;
    bossCam.rate = 5.2 / Math.max(0.18, Math.min(2.2, dur));
  }

  // ------------------------------------------------------ gameplay framing
  // The camera score above is authored for looks. This guard keeps the playable
  // field honest: whatever the shot, every live lane ring has to sit in the
  // lower part of the screen (where the player hits), with enough of the lane
  // above it to read the fall. It leaves the authored shot alone whenever that
  // shot already complies, so the direction survives.
  //
  // The boss glides can swing the lens far away from the lane field (the first
  // boss even crosses behind it). When that happens the guard eases the camera
  // back toward the normal gameplay pose, just far enough to make the field
  // playable again, then hands the shot back as the glide returns. This also
  // covers the one-lane and two-lane INTENTION sections, where the field is a
  // thin centre line and is easy to lose at the edge of the frame.
  const RING_TARGET_Y = 0.785;
  const RING_EDGE_NDC = 0.84;   // outer rings stay inside 8%..92% of the width
  const CROWN_EDGE_NDC = 0.93;  // crown stays below the top 3.5% of the frame
  const frameProj = new THREE.Vector3();
  const frameSide = new THREE.Vector3();
  const frameView = new THREE.Vector3();
  const frameCrown = new THREE.Vector3();
  const frameForward = new THREE.Vector3();
  const frameLook = new THREE.Vector3();
  const frameSafePos = new THREE.Vector3();
  const frameSafeLook = new THREE.Vector3(0, 4.05, 0);
  const frameRings = Array.from({ length: 8 }, () => new THREE.Vector3());
  const frameTops = Array.from({ length: 8 }, () => new THREE.Vector3());
  const frameHighs = Array.from({ length: 8 }, () => new THREE.Vector3());

  // The rings hang off the stage, which lifts, tilts and rotates with the
  // section. Read their real world position so the guard measures what the
  // player actually sees, not an idealised lane.
  function collectBossRings() {
    stage.updateWorldMatrix(true, false);
    laneRoot.updateWorldMatrix(false, false);
    for (let i = 0; i < 8; i++) {
      lanes[i].group.updateWorldMatrix(false, false);
      const m = lanes[i].group.matrixWorld;
      frameRings[i].set(0, 0.02, 0.22).applyMatrix4(m);
      frameTops[i].set(0, 6.4, 0.22).applyMatrix4(m);
      frameHighs[i].set(0, 10.5, 0.22).applyMatrix4(m);
    }
  }

  // 0 = the authored shot already frames the field; 1 = the field is behind
  // the lens or so far outside the frame that the safe pose has to take over.
  // Only the current section's lanes count. Preview lanes from the next section
  // can sit far outside a one- or two-lane layout, and letting them drive the
  // guard would yank the camera away from the field the player is actually
  // reading.
  function bossFieldStress() {
    const live = state.active;
    if (!live.size) return 0;
    camera.updateMatrixWorld();
    const ringR = Math.max(0.6, state.view.ring || 1.6);
    const narrow = state.keyCount <= 2;
    let stress = 0;
    let highest = -Infinity;
    for (const i of live) {
      // A ring behind the near plane cannot be rescued by pitch or FOV.
      frameView.copy(frameRings[i]).applyMatrix4(camera.matrixWorldInverse);
      if (frameView.z > -0.6) return 1;

      frameProj.copy(frameRings[i]).project(camera);
      const ax = Math.abs(frameProj.x);
      if (ax > 0.68) stress = Math.max(stress, (ax - 0.68) / 0.1);
      if (frameProj.y < -0.88) stress = Math.max(stress, (-0.88 - frameProj.y) / 0.12);
      if (frameProj.y > 0.22) stress = Math.max(stress, (frameProj.y - 0.22) / 0.15);
      if (frameProj.y > highest) highest = frameProj.y;

      // Keep the hit ring readable even when a glide pulls the lens far back.
      frameSide.copy(frameRings[i]);
      frameSide.x += ringR;
      frameSide.project(camera);
      const diam = Math.hypot(frameSide.x - frameProj.x, frameSide.y - frameProj.y);
      if (diam < 0.12) stress = Math.max(stress, (0.12 - diam) / 0.1);

      // The approach has to read from above the hit line, not from below it.
      frameView.copy(frameTops[i]).applyMatrix4(camera.matrixWorldInverse);
      if (frameView.z > -0.6) return 1;
      frameProj.copy(frameTops[i]).project(camera);
      if (frameProj.y < highest + 0.05) {
        stress = Math.max(stress, (highest + 0.05 - frameProj.y) / 0.3);
      }

      // A one- or two-lane field is only a thin centre line, so its whole fall
      // path has to stay in the frame. Wide fields are allowed to splay past
      // the sides at the far end; the notes still enter along the lane.
      if (narrow) {
        frameView.copy(frameHighs[i]).applyMatrix4(camera.matrixWorldInverse);
        if (frameView.z > -0.6) return 1;
        frameProj.copy(frameHighs[i]).project(camera);
        const highX = Math.abs(frameProj.x);
        if (highX > 0.9) stress = Math.max(stress, (highX - 0.9) / 0.12);
      }
    }
    return Math.min(1, stress);
  }

  // Blend the lens onto the normal gameplay pose. Position and forward target
  // are both interpolated, so handing the shot back to the authored camera is a
  // smooth move rather than a cut.
  function applyGameplayPose(weight) {
    const guard = Math.max(0, Math.min(1, weight));
    if (guard <= 0.001) return;
    const v = state.view;
    frameSafePos.set(
      state.mouse.x * 0.55,
      v.camY + state.mouse.y * 0.18,
      v.camZ - state.zoomKick * 1.05,
    );
    camera.getWorldDirection(frameForward);
    frameLook.copy(camera.position).addScaledVector(frameForward, 40);
    camera.position.lerp(frameSafePos, guard);
    frameLook.lerp(frameSafeLook, guard);
    camera.lookAt(frameLook);
    camera.fov += ((state.portrait ? 52 : 46) - camera.fov) * guard;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function bossPlayFraming(roll = 0, dt = 0.016) {
    if (!state.active.size) return;
    collectBossRings();

    // Ease a "return to playable" weight. Fast when a glide has just broken the
    // frame, slower when the authored shot recovers, so cuts stay smooth.
    const stress = bossFieldStress();
    const guardRate = stress > boss.fieldGuard ? 14 : 2.6;
    boss.fieldGuard += (stress - boss.fieldGuard) * (1 - Math.exp(-dt * guardRate));
    applyGameplayPose(boss.fieldGuard);

    const live = state.active;
    const fovCap = state.portrait ? 68 : 58;
    const rollX = Math.sin(roll) / camera.aspect;
    let fov = Math.max(46, camera.fov);

    if (state.portrait) {
      // A phone cannot afford the wide lateral swings the desktop score uses:
      // the field would leave the narrow frame. Drop the parallax and aim
      // straight down the nave; the loop below sets the pitch.
      camera.position.x = 0;
      frameLook.set(0, camera.position.y, camera.position.z - 40);
      camera.lookAt(frameLook);
    }

    for (let pass = 0; pass < 14; pass++) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const T = Math.tan((fov * Math.PI) / 360);

      // Pitch the camera until the lowest live ring sits on the hit target.
      let low = Infinity;
      for (const i of live) {
        frameProj.copy(frameRings[i]).project(camera);
        if (frameProj.y < low) low = frameProj.y;
      }
      if (low !== Infinity) {
        camera.rotateX(Math.atan(low * T) - Math.atan((1 - 2 * RING_TARGET_Y) * T));
        camera.updateMatrixWorld();
      }

      // Widen the lens if the clock crown or an outer ring broke the frame.
      let factor = 1;
      if (bossClockGroup.visible && boss.clockFade > 0.05) {
        frameCrown.set(0, crownY(), bossClockGroup.position.z).project(camera);
        if (frameCrown.y > CROWN_EDGE_NDC) factor = frameCrown.y / CROWN_EDGE_NDC;
      }
      for (const i of live) {
        frameProj.copy(frameRings[i]).project(camera);
        const edge = Math.abs(frameProj.x + frameProj.y * rollX) / RING_EDGE_NDC;
        if (edge > factor) factor = edge;
      }
      if (factor > 1.002) {
        const widened = 2 * Math.atan(T * Math.min(factor * 1.02, 1.6)) * 180 / Math.PI;
        if (widened <= fovCap + 0.01) {
          fov = Math.max(fov, widened);
          continue;
        }
        if (fov < fovCap) {
          fov = fovCap;
          continue;
        }
        // Wide as allowed and still clipped: step back along the view axis.
        camera.getWorldDirection(frameForward);
        camera.position.addScaledVector(frameForward, -1.1);
        frameLook.copy(camera.position).addScaledVector(frameForward, 40);
        camera.lookAt(frameLook);
        continue;
      }
      break;
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Last resort: if the refined shot still is not playable, take the safe
    // pose outright for this frame rather than showing an unplayable field.
    // This catches authored glides that turn far enough to put the lane end
    // behind the lens, where widening the FOV cannot help.
    if (bossFieldStress() > 0.45) {
      applyGameplayPose(1);
      let low = Infinity;
      for (const i of live) {
        frameProj.copy(frameRings[i]).project(camera);
        if (frameProj.y < low) low = frameProj.y;
      }
      if (low !== Infinity) {
        const T = Math.tan((camera.fov * Math.PI) / 360);
        camera.rotateX(Math.atan(low * T) - Math.atan((1 - 2 * RING_TARGET_Y) * T));
        camera.updateMatrixWorld();
      }
      boss.fieldGuard = 1;
    }
  }

  function crownY() {
    return bossClockGroup.position.y + 10.5 * bossClockGroup.scale.y;
  }

  function bossGlitch(power = 1) {
    boss.glitch = Math.min(1.5, boss.glitch + power);
    if (boss.theme === 'no-trick-left') secret.glitch = Math.min(1.4, secret.glitch + power * 0.7);
    boss.windBoost = Math.min(2.4, boss.windBoost + power * 0.7);
    state.shake = Math.min(0.24, state.shake + power * 0.035);
    state.zoomKick = Math.min(1.5, state.zoomKick + power * 0.3);
    if (boss.theme === 'intention') intention.glitch(power);
  }

  function windFx(power = 1) {
    boss.windBoost = Math.min(2.6, boss.windBoost + power * 0.9);
    boss.glitch = Math.min(1.4, boss.glitch + power * 0.12);
    for (let n = 0; n < 3; n++) {
      const lane = Math.floor(Math.random() * 8);
      const pos = worldPoint(lane, 1 + Math.random() * 7);
      spawnBurst(pos, new THREE.Color(BOSS_LANE_COLORS[lane]).getHex(), 4, 1.4 + power);
    }
  }

  function bossTick(hand = 'fast', power = 1) {
    boss.handKick = Math.max(boss.handKick, 0.35 + power * 0.55);
    if (boss.theme === 'no-trick-left') secret.kick = Math.max(secret.kick, 0.35 + power * 0.55);
    boss.hubKick = Math.max(boss.hubKick, 0.25 + power * 0.4);
    if (boss.theme === 'intention') intention.beat(power);
    if (power > 0.9 && boss.clockFade > 0.3) {
      const pos = bossClockGroup.localToWorld(new THREE.Vector3(0, 0, 0.8));
      spawnShock(pos, hand === 'slow' ? 0xffd166 : 0xff4d6d, 1.1 + power * 0.4);
    }
  }

  function updateWind(dt, t) {
    const gust = 1 + boss.windBoost * 0.85;
    for (const stream of windStreams) {
      let wanted;
      if (!boss.active) wanted = 0;
      else if (boss.theme === 'intention') {
        // INTENTION's stage carries its own motes, flowers and memory wisps.
        // The cathedral's rotated wind ribbons read as glass panes against the
        // ocean, so the separate world never borrows them.
        wanted = 0;
      } else {
        wanted = boss.intro ? 1 : state.active.has(stream.lane) ? 0 : 0.95;
      }
      stream.power += (wanted - stream.power) * (1 - Math.exp(-dt * 2.1));
      const power = stream.power;
      const visible = power > 0.012;
      let laneX = lanes[stream.lane].group.position.x;
      if (!boss.intro) {
        // The 4-lane field parks its unused lanes far off screen. Move their
        // wind to the visible edge of the current field so every empty lane
        // still contributes a gust the player can see.
        const half = (Math.max(4, state.keyCount) - 1) * state.spacing * 0.5;
        const dist = Math.max(1, Math.abs(camera.position.z));
        const halfW = Math.tan(camera.fov * Math.PI / 360) * dist * camera.aspect;
        const edge = Math.min(
          half + state.spacing * (0.55 + (stream.lane % 2) * 0.45),
          halfW * 0.86,
        );
        laneX = stream.lane < 3.5 ? -edge : edge;
      }
      for (let k = 0; k < stream.ribbons.length; k++) {
        const ribbon = stream.ribbons[k];
        ribbon.visible = visible;
        if (!visible) continue;
        if (boss.theme === 'intention') ribbon.material.color.setRGB(0.92, 0.96, 1);
        const phase = t * 1.15 * gust + stream.seed + k * 1.71;
        const cycle = ((t * 1.05 * gust + k * 1.9 + stream.seed * 0.8) % 13 + 13) % 13;
        const y = -1.4 + cycle;
        const edge = Math.max(0, Math.min(1, (y + 1.4) / 2.6)) * Math.max(0, Math.min(1, (12.6 - y) / 3.2));
        ribbon.position.set(
          laneX + Math.sin(phase * 1.07) * (1.15 + cycle * 0.14) + Math.sin(phase * 0.43) * 0.8,
          y,
          0.3 + Math.cos(phase * 0.91) * 1.5 + Math.sin(phase * 0.37) * 0.8,
        );
        ribbon.material.rotation = phase * 1.55;
        const len = 4.2 + 2.8 * Math.abs(Math.sin(phase * 1.3));
        const width = 0.85 + 0.5 * Math.abs(Math.cos(phase * 0.8));
        ribbon.scale.set(width, len, 1);
        ribbon.material.opacity = power * edge * (0.14 + 0.09 * Math.pow(Math.sin(phase * 2.1), 2));
      }
      for (let k = 0; k < stream.glows.length; k++) {
        const glow = stream.glows[k];
        glow.visible = visible;
        if (!visible) continue;
        const phase = t * 0.85 * gust + stream.seed * 1.7 + k * 2.3;
        const y = -0.4 + ((t * 1.35 * gust + k * 4.3 + stream.seed) % 13);
        glow.position.set(
          laneX + Math.sin(phase * 0.83) * 1.5,
          y,
          0.45 + Math.cos(phase * 0.71) * 1.3,
        );
        const sc = 0.22 + 0.1 * Math.sin(phase * 1.6);
        glow.scale.set(sc, sc, 1);
        glow.material.rotation = phase;
        glow.material.opacity = power * 0.075 * (0.55 + 0.45 * Math.sin(phase * 1.3));
      }
    }
  }

  function updateBoss(dt, t) {
    boss.fieldFade += (boss.fieldTarget - boss.fieldFade) * (1 - Math.exp(-dt * 4.2));
    boss.churchFade += (boss.churchTarget - boss.churchFade) * (1 - Math.exp(-dt * 1.5));
    boss.clockFade += (boss.clockTarget - boss.clockFade) * (1 - Math.exp(-dt * 1.7));
    boss.windBoost *= Math.exp(-dt * 1.8);
    boss.glitch *= Math.exp(-dt * 6.2);
    boss.handKick *= Math.exp(-dt * 3.3);
    boss.hubKick *= Math.exp(-dt * 2.8);

    if (boss.active && boss.theme === 'intention') {
      // INTENTION owns the whole background: the neon skyline, the nave and
      // the clock are all hidden while its ocean/void set is on screen.
      for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
      church.visible = false;
      bossClockGroup.visible = false;
      intention.update(dt, t);
      updateWind(dt, t);
      return;
    }

    // The neon skyline dressing belongs to the other tracks. In the nave only
    // the cathedral and the distant stars remain.
    const churchMode = boss.active && boss.churchFade > 0.02;
    for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = !churchMode;

    const cf = boss.churchFade;
    church.visible = cf > 0.008;
    if (church.visible) {
      for (const entry of churchMats) entry.mat.opacity = entry.base * cf;
      // The clock owns the stage, so its face breathes slightly above the nave.
      const kf = boss.clockFade;
      bossBackMat.opacity = kf;
      bossFaceMat.opacity = kf * (0.72 + boss.hubKick * 0.08);
      bossAuraMat.opacity = kf * (0.05 + boss.hubKick * 0.045);
      bossHubMat.opacity = kf * (0.36 + boss.hubKick * 0.2);
      bossHandSlow.material.opacity = kf * (0.62 + boss.handKick * 0.18);
      bossHandFast.material.opacity = kf * (0.76 + boss.handKick * 0.14);
      bossClockGroup.visible = kf > 0.01;
      const pulse = 1 + boss.hubKick * 0.035 + Math.sin(t * 1.8) * 0.004;
      bossFace.scale.set(21 * pulse, 21 * pulse, 1);
      bossAura.scale.set(29 * pulse, 29 * pulse, 1);
      bossHub.scale.set(1.9 * (1 + boss.hubKick * 0.22), 1.9 * (1 + boss.hubKick * 0.22), 1);

      // The hands keep cathedral time: the long hand creeps, the short hand
      // snaps forward whenever the chart plays a bossTick.
      boss.slowAngle += dt * 0.075;
      boss.fastAngle += dt * 0.62;
      bossHandSlow.material.rotation = -boss.slowAngle;
      bossHandFast.material.rotation = -boss.fastAngle;
      bossHandSlow.material.color.set(0xffd166).lerp(white, boss.handKick * 0.65);
      bossHandFast.material.color.set(0xff4d6d).lerp(white, boss.handKick * 0.65);
      bossHandSlow.scale.set(1.1, 1.1 * 7.1, 1);
      bossHandFast.scale.set(0.8, 0.8 * 7.1, 1);

      for (const c of candles) {
        c.mat.opacity = c.base * cf * (0.58 + 0.3 * Math.sin(t * 3.1 + c.phase)
          + 0.12 * Math.sin(t * 9.7 + c.phase * 2.3));
      }
      for (const m of mistSprites) {
        m.mat.opacity = m.base * cf * (0.7 + 0.3 * Math.sin(t * 0.24 + m.phase));
        m.sprite.position.x += Math.sin(t * 0.11 + m.phase) * dt * 0.08;
        m.sprite.position.y += Math.cos(t * 0.09 + m.phase) * dt * 0.05;
      }
      churchFloorMat.map.offset.y = (t * 0.0035) % 1;
    } else {
      bossClockGroup.visible = false;
    }

    updateWind(dt, t);
  }

  // The field is re-framed from the number of playable lanes: fewer lanes get
  // wider spacing and larger rings, so a 4-lane section still owns the screen.
  function frameFor(keys) {
    const aspect = innerWidth / Math.max(1, innerHeight);
    if (state.portrait) {
      if (keys <= 1) return { spacing: 2.3, ring: 2.35 };
      if (keys <= 2) return { spacing: 2.0, ring: 2.05 };
      if (keys <= 3) return { spacing: 1.95, ring: 1.85 };
      if (keys <= 4) return { spacing: 1.72, ring: 1.62 };
      if (keys <= 5) return { spacing: 1.55, ring: 1.46 };
      if (keys <= 6) return { spacing: 1.3, ring: 1.24 };
      return { spacing: 1.02, ring: 1.04 };
    }
    const wide = aspect > 1.9 ? 1.08 : 1;
    if (keys <= 1) return { spacing: 4.2 * wide, ring: 3.15 * wide };
    if (keys <= 2) return { spacing: 3.8 * wide, ring: 2.85 * wide };
    if (keys <= 3) return { spacing: 3.4 * wide, ring: 2.55 * wide };
    if (keys <= 4) return { spacing: 3.15 * wide, ring: 2.35 * wide };
    if (keys <= 5) return { spacing: 2.68 * wide, ring: 2.05 * wide };
    if (keys <= 6) return { spacing: 2.16 * wide, ring: 1.95 * wide };
    return { spacing: 1.75 * wide, ring: 1.65 * wide };
  }

  // Compact odd fields need explicit centring: the 3-lane field owns physical
  // lanes 2-4 around lane 3, and the 5-lane field owns 1-5 around lane 3.
  function laneSlotX(keys, i, spacing, spread = 1) {
    if (keys === 1) return i === 3 ? 0 : (i < 3 ? -1 : 1) * spacing * 4;
    if (keys === 2) {
      if (i === 2) return -spacing * 0.78;
      if (i === 4) return spacing * 0.78;
      return (i - 3.5) * spacing;
    }
    if (keys === 3 && i >= 2 && i <= 4) return (i - 3) * spacing * spread;
    if (keys === 5 && i >= 1 && i <= 5) return (i - 3) * spacing * spread;
    return (i - 3.5) * spacing * spread;
  }

  function rememberFrame(keys, snap = false) {
    const f = frameFor(keys);
    state.spacing = f.spacing;
    state.ringScale = f.ring;
    state.target.spacing = f.spacing;
    state.target.ring = f.ring;
    if (snap) {
      state.view.spacing = f.spacing;
      state.view.ring = f.ring;
    }
  }

  function layout() {
    const w = innerWidth, h = innerHeight;
    const aspect = w / h;
    state.portrait = aspect < 0.92;
    rememberFrame(state.keyCount, true);
    clock.group.position.set(0, state.portrait ? 15.2 : 13.2, -28);
    clock.group.scale.setScalar(state.portrait ? 0.86 : 1);
    // Portrait screens need the cathedral clock pulled back and lifted so the
    // lane rings and incoming notes keep the lower half of the screen.
    bossClockGroup.position.set(0, state.portrait ? 13.4 : 10.4, state.portrait ? -46 : -39);
    bossClockGroup.scale.setScalar(state.portrait ? 0.76 : 1);
    roseWindow.position.set(0, state.portrait ? 15 : 12.6, state.portrait ? -62 : -56);
    roseWindow.scale.set(state.portrait ? 26 : 34, state.portrait ? 26 : 34, 1);
    roseAura.position.set(0, state.portrait ? 15 : 12.6, state.portrait ? -63 : -57);
    roseAura.scale.set(state.portrait ? 36 : 44, state.portrait ? 36 : 44, 1);
    pendulumLayout();
    for (let i = 0; i < 8; i++) {
      const x = laneSlotX(state.keyCount, i, state.spacing);
      lanes[i].baseX = x;
      lanes[i].group.position.x = x;
      lanes[i].group.position.z = ARC * x * x;
      lanes[i].ring.scale.set(state.view.ring, state.view.ring, 1);
      lanes[i].glow.scale.set(state.view.ring * 1.35, state.view.ring * 1.35, 1);
      state.laneXNow[i] = x;
    }
    camera.aspect = aspect;
    camera.fov = state.portrait ? 52 : 46;
    camera.updateProjectionMatrix();
    const base = state.section ? state.section.camZ : 17.2;
    state.target.camZ = base + (state.portrait ? 6.4 : 0);
    state.view.camZ = state.target.camZ;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    intention.layout(state.portrait);
  }
  addEventListener('resize', layout);
  layout();

  addEventListener('pointermove', (e) => {
    state.mouse.x = (e.clientX / innerWidth) * 2 - 1;
    state.mouse.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  function setSection(sec) {
    if (!sec) return;
    const changed = !!state.section && state.section.keys !== sec.keys;
    state.section = sec;
    state.energy = sec.energy;
    state.keyCount = sec.keys;
    if (sec.bpm) setTempo(sec.bpm, sec.beatOffset ?? 0);
    applyBossPalette();
    rememberFrame(sec.keys);
    state.target.rotY = sec.rotY;
    state.target.rotZ = sec.rotZ;
    state.target.tilt = sec.tilt;
    state.target.spread = sec.spread;
    state.target.y = sec.y;
    state.target.camZ = sec.camZ + (state.portrait ? 6.4 : 0);
    state.target.camY = sec.camY;
    state.target.bloom = boss.active
      ? (boss.theme === 'intention'
        ? (boss.intro ? 0.42 : 0.56)
        : (boss.intro ? Math.min(0.38, sec.bloom * 0.45) : Math.min(0.28, sec.bloom * 0.3)))
      : sec.bloom * 0.82;
    state.target.spin = sec.spin;
    state.targetMotion = {
      style: sec.motion || 'fan',
      amp: sec.motionAmp ?? 0.06,
      speed: sec.motionSpeed ?? 0.5,
      pitch: sec.motionPitch ?? 0.03,
    };
    state.cityTarget = sec.city ?? 0;
    // the zoom kick keeps the section change feeling like a camera move,
    // never a hard cut, while the lane spacing eases into its new width
    if (changed) state.zoomKick = Math.min(1.4, state.zoomKick + 0.85);
    const sets = {
      1: [3], 2: [2, 4], 3: [2, 3, 4], 4: [2, 3, 4, 5],
      5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 4, 5, 6, 7],
    };
    state.active = new Set(sets[sec.keys] || sets[8]);
    state.live = new Set(state.active);
    const pureTheme = boss.active
      ? boss.theme === 'intention'
      : boss.theme === 'sleeve' || boss.theme === 'planet' || boss.theme === 'seculo'
        || boss.theme === 'eclipse' || boss.theme === 'sayno' || boss.theme === '60-in';
    for (let i = 0; i < 8; i++) {
      const live = state.active.has(i);
      lanes[i].active = live ? 1 : 0;
      if (!live) lanes[i].ghostFx = null;
      lanes[i].targetColor.copy(lanes[i].color);
      if (!pureTheme) lanes[i].targetColor.lerp(new THREE.Color(sec.color), 0.24);
      if (live) lanes[i].flash = Math.max(lanes[i].flash, 0.22);
    }
    // The clock hands inherit the current colors of the two unused outer
    // lanes, keeping the background event tied to the lane field.
    clock.slowColor.copy(lanes[0].targetColor);
    clock.fastColor.copy(lanes[7].targetColor);
  }

  // Lanes with a note arriving soon are live even before their section starts,
  // so the player never has to wait for a hidden lane to un-hide mid-approach.
  function setPreviewLanes(lanesSet) {
    const next = new Set(state.active);
    for (const lane of lanesSet) next.add(lane);
    let changed = next.size !== state.live.size;
    if (!changed) for (const lane of next) if (!state.live.has(lane)) { changed = true; break; }
    if (!changed) return;
    state.live = next;
    for (const lane of lanesSet) {
      if (!state.active.has(lane)) {
        lanes[lane].flash = Math.max(lanes[lane].flash, 0.34);
        lanes[lane].ghostFx = null;
      }
    }
  }

  function planetDrop(power = 1) {
    const p = Math.max(0.5, power);
    planetState.dropLife = 1.25;
    planetState.dropPower = p;
    planetState.centerLife = 1.85;
    planetState.centerPower = p;
    state.shake = Math.min(0.22, state.shake + 0.015 * p);
    state.zoomKick = Math.min(1.5, state.zoomKick + 0.16 * p);
    const center = new THREE.Vector3(0, 4.2, -1.2);
    spawnShock(center, 0xffd166, 3.2 * p);
    const starCount = 14;
    for (let i = 0; i < starCount; i++) {
      const a = (i / starCount) * Math.PI * 2 + 0.2;
      const color = [0xffd166, 0xffffff, 0x6fe8ff, 0xff8ad8][i % 4];
      spawnShape(
        new THREE.Vector3(center.x + Math.cos(a) * 0.7, center.y + Math.sin(a) * 0.7, center.z + 0.1),
        color, TEX.star,
        {
          from: 0.14, to: 1.15 + p * 0.42, dur: 0.95 + (i % 3) * 0.12,
          alpha: 0.72, spin: (i % 2 ? 1 : -1) * 1.7,
          vx: Math.cos(a) * 2.2 * p, vy: Math.sin(a) * 2.2 * p,
        },
      );
    }
  }

  function updatePlanet(dt, t, pulse, beatPhase) {
    const active = !boss.active && boss.theme === 'planet';
    planetRoot.visible = active;
    if (!active) {
      planetCenterGroup.visible = false;
      planetDropRing.visible = false;
      return;
    }
    const p = planetState;
    p.dropLife = Math.max(0, p.dropLife - dt);
    p.centerLife = Math.max(0, p.centerLife - dt);
    const lateBeat = Math.exp(-(Math.pow(beatPhase, 1.25) * 5.2));
    const dropF = p.dropLife > 0 ? 1 - p.dropLife / 1.25 : 1;
    const dropE = 1 - Math.pow(Math.max(0, 1 - dropF), 2.3);
    const dropKick = p.dropLife > 0 ? (1 - dropF) * p.dropPower : 0;
    const orbitScale = 1 + pulse * 0.045 + dropKick * 0.1;

    planetMain.group.scale.setScalar(orbitScale);
    planetMain.group.position.y = 10.1 + Math.sin(t * 0.7) * 0.18 + pulse * 0.22 - dropKick * 0.24;
    planetMain.group.position.x = -12.4 + Math.sin(t * 0.31) * 0.15;
    planetMain.body.rotation.y += dt * (0.1 + pulse * 0.2);
    planetMain.ringPivot.rotation.y += dt * (0.22 + pulse * 0.8 + dropKick * 1.8);
    planetMain.ringPivot.rotation.z += dt * 0.055;
    planetMain.orbit.rotation.y -= dt * (0.22 + pulse * 0.22);

    const moonScale = 1 + lateBeat * 0.095 + dropKick * 0.12;
    planetMoon.group.scale.setScalar(moonScale);
    planetMoon.group.position.y = 12.6 + Math.sin(t * 0.88 + 1.5) * 0.24 + lateBeat * 0.28;
    planetMoon.group.position.x = 12.6 + Math.cos(t * 0.27) * 0.18;
    planetMoon.body.rotation.y -= dt * (0.16 + lateBeat * 0.22);
    planetMoon.ringPivot.rotation.y -= dt * (0.32 + lateBeat * 0.72 + dropKick * 1.4);
    planetMoon.ringPivot.rotation.z += dt * 0.07;
    planetMoon.orbit.rotation.y += dt * 0.28;

    planetMain.glowMat.opacity = 0.2 + pulse * 0.14 + dropKick * 0.1;
    planetMoon.glowMat.opacity = 0.2 + lateBeat * 0.14 + dropKick * 0.07;
    for (const o of planetOrbiters) {
      o.mat.opacity = 0.58 + 0.34 * Math.max(0, Math.sin(t * 3.1 + o.phase))
        + pulse * 0.1 + dropKick * 0.08;
      const s = o.base * (1 + pulse * 0.14 + Math.sin(t * 4.4 + o.phase) * 0.09 + dropKick * 0.25);
      o.sprite.scale.set(s, s, 1);
      o.sprite.material.rotation = Math.sin(t * 0.9 + o.phase) * 0.4;
    }

    // Drop ring bursts outward from the main planet.
    planetDropRing.visible = p.dropLife > 0;
    if (planetDropRing.visible) {
      const s = (1.4 + dropE * (5.2 + p.dropPower * 2.2)) * orbitScale;
      planetDropRing.scale.set(s, s, 1);
      planetDropMat.opacity = Math.max(0, 1 - dropF) * 0.55;
    }

    // Starry ring at the centre of the field on every planetDrop.
    planetCenterGroup.visible = p.centerLife > 0;
    if (planetCenterGroup.visible) {
      const cf = 1 - p.centerLife / 1.85;
      const ce = 1 - Math.pow(Math.max(0, 1 - cf), 2.1);
      const s = 0.9 + ce * (2.9 + p.centerPower * 1.45);
      planetCenterRing.scale.set(s, s, 1);
      planetCenterGlow.scale.set(s * 0.62, s * 0.62, 1);
      planetCenterRing.material.rotation = t * 0.55;
      planetCenterRingMat.opacity = Math.max(0, 1 - cf) * 0.72;
      planetCenterGlowMat.opacity = Math.max(0, 1 - cf) * 0.18;
      for (const star of planetCenterStars) {
        const twinkle = 0.65 + 0.35 * Math.sin(t * 7 + star.phase);
        const a = star.angle + t * 1.15;
        const radius = s * star.radius * (0.78 + 0.22 * ce);
        star.sprite.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0.08);
        const ss = star.size * (0.6 + ce * 1.2) * twinkle;
        star.sprite.scale.set(ss, ss, 1);
        star.sprite.material.rotation = t * 1.8 + star.phase;
        star.mat.opacity = Math.max(0, 1 - cf) * twinkle;
      }
    }
  }

  function updateSeculo(dt, t, pulse, beatPhase) {
    const active = !boss.active && boss.theme === 'seculo';
    seculo.target = active ? 1 : 0;
    seculo.fade += (seculo.target - seculo.fade) * (1 - Math.exp(-dt * 2.2));
    const f = seculo.fade;
    seculoRoot.visible = f > 0.008;
    seculo.kick *= Math.exp(-dt * 4.2);
    let bop = 0;
    for (let i = 0; i < 8; i++) {
      const b = seculo.hitBop[i] *= Math.exp(-dt * 8.5);
      if (lanes[i]) {
        // Hit-position bop: the landing ring and its glow jump on each hit.
        lanes[i].ring.position.y = 0.02 + b * 0.34;
        lanes[i].glow.position.y = -0.02 + b * 0.22;
      }
      if (b > bop) bop = b;
    }
    seculo.bop = bop;

    // Warm the sky and fog towards sanctuary gold only while the hall is up.
    scene.background.copy(seculo.bgBase).lerp(seculo.bgWarm, f);
    scene.fog.color.copy(seculo.fogBase).lerp(seculo.fogWarm, f);
    scene.fog.density = seculo.fogDensity - f * 0.0018;
    if (f > 0.03) {
      for (const obj of [neb1, neb2, neb3, grid, ...bgRings, ...shards]) obj.visible = false;
    }
    if (f > 0.008) {
      for (const entry of seculoMats) entry.mat.opacity = entry.base * f;
      for (const g of seculoGlowMats) {
        const breathe = 0.7 + 0.3 * Math.sin(t * 1.9 + g.phase) + seculo.kick * 0.4 + pulse * 0.16;
        g.mat.opacity = Math.min(1, g.base * f * breathe);
      }

      // Rose window breathes and the rays turn slowly against it.
      const rp = 1 + pulse * 0.04 + seculo.kick * 0.06;
      secRose.scale.set(24 * rp, 24 * rp, 1);
      secRoseMat.rotation = t * 0.06;
      secRoseMat.opacity = f * (0.52 + pulse * 0.1 + seculo.kick * 0.07);
      secAura.scale.set(44 * (0.96 + seculo.kick * 0.12), 40 * (0.96 + seculo.kick * 0.12), 1);
      secRays.scale.set(32 * rp, 32 * rp, 1);
      secRaysMat.rotation = -t * 0.12;
      secRaysMat.opacity = f * (0.14 + pulse * 0.2 + seculo.kick * 0.18);
      TEX.seculoFloor.offset.y = (t * 0.012) % 1;

      // Flowers sway along the aisles and lift with beat kicks.
      for (let i = 0; i < SECULO_FLOWERS; i++) {
        const o = i * 3, ph = secFlowerPhase[i];
        secFlowerPos[o] = secFlowerBase[o] + Math.sin(t * 0.35 + ph) * 0.55;
        secFlowerPos[o + 1] = secFlowerBase[o + 1]
          + Math.sin(t * 0.62 + ph * 1.7) * 0.36 + pulse * 0.16;
        secFlowerPos[o + 2] = secFlowerBase[o + 2] + Math.cos(t * 0.27 + ph) * 0.4;
      }
      secFlowerGeo.attributes.position.needsUpdate = true;
      secFlowerMat.opacity = f * (0.6 + pulse * 0.1 + seculo.kick * 0.06);

      // Floating musical notes drift through the nave.
      for (const n of seculoFloaters) {
        n.sprite.position.y = n.by + Math.sin(t * n.speed + n.phase) * 0.7;
        n.sprite.position.x = n.bx + Math.sin(t * 0.42 + n.phase * 1.3) * 0.8;
        const sc = n.scale * (0.9 + 0.14 * Math.sin(t * 1.7 + n.phase) + seculo.kick * 0.14);
        n.sprite.scale.set(sc, sc, 1);
        n.mat.opacity = f * n.alpha * (0.72 + 0.28 * Math.sin(t * 1.2 + n.phase));
        n.mat.rotation = Math.sin(t * 0.55 + n.phase) * 0.32;
      }

      // On each musical beat a note or blossom tweens up through the hall.
      if (active && state.playing && beatPhase < seculo.prevBeatPhase) {
        if (Math.random() < 0.4) seculoHallNote(0.6 + seculo.kick * 0.5);
        if (Math.random() < 0.3) {
          seculoHallFlowers(new THREE.Vector3(
            (Math.random() - 0.5) * 7, -2.6 + Math.random() * 1.4, 0.4 + Math.random() * 2.4,
          ), 1, 0.55 + seculo.kick * 0.4);
        }
      }
    }
    seculo.prevBeatPhase = beatPhase;

    // Pooled musical/flower tweens always finish, even after the hall fades.
    for (const fx of seculoTweens) {
      if (fx.life <= 0) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.sprite.visible = false;
        fx.mat.opacity = 0;
        continue;
      }
      const p = 1 - fx.life / fx.max;
      const s = fx.from + (fx.to - fx.from) * (1 - Math.pow(1 - p, 2));
      fx.sprite.scale.set(s, s, 1);
      fx.sprite.position.x += fx.vx * dt;
      fx.sprite.position.y += fx.vy * dt;
      fx.sprite.position.z += fx.vz * dt;
      fx.mat.rotation += fx.spin * dt;
      fx.mat.opacity = Math.sin(Math.min(1, p) * Math.PI) * fx.alpha * f;
    }
    return bop;
  }

  function setCity(level) {
    state.cityTarget = Math.max(0, Math.min(1, level));
  }

  function setClock(mode = 'run', power = 1, at = null) {
    const next = mode || 'off';
    const prev = clock.mode;
    const now = at ?? state.time;
    // Keep the hand position continuous across section events and debug seeks.
    if (prev === 'run' || prev === 'final') {
      clock.anchorRun += Math.max(0, now - clock.anchorT);
    } else if (prev === 'freeze') {
      clock.anchorRun = clock.runTime;
    }
    clock.anchorT = now;
    clock.mode = next;
    if (next === 'off') {
      clock.target = 0;
      clock.frozen = false;
      clock.rate = 1;
    } else {
      clock.target = 1;
      clock.frozen = next === 'freeze';
      clock.rate = next === 'final' ? 1.65 : 1;
      clock.kick = Math.max(clock.kick, 0.25 + power * 0.35);
      // Anchoring to song time (not wall time) makes pause/resume freeze the
      // clock exactly like every other gameplay animation.
    }
  }

  function clockTick(hand = 'fast', power = 1) {
    if (clock.fade < 0.015) return;
    clock.kick = Math.max(clock.kick, 0.2 + power * 0.32);
    if (hand === 'slow') clock.slowKick = Math.max(clock.slowKick, 0.35 + power * 0.55);
    else clock.fastKick = Math.max(clock.fastKick, 0.35 + power * 0.55);
    if (power > 1.05 && clock.fade > 0.3) {
      const pos = clock.group.localToWorld(new THREE.Vector3(0, 0, 0.35));
      spawnShock(pos, hand === 'slow' ? slowColor.getHex() : fastColor.getHex(), 0.9 + power * 0.35);
    }
  }

  function clockReset() {
    clock.target = 0;
    clock.fade = 0;
    clock.mode = 'off';
    clock.frozen = false;
    clock.rate = 1;
    clock.runTime = 0;
    clock.anchorT = 0;
    clock.anchorRun = 0;
    clock.slowAngle = 0;
    clock.fastAngle = 0;
    clock.slowKick = 0;
    clock.fastKick = 0;
    clock.kick = 0;
    clock.group.visible = false;
    clock.dialSlow.visible = false;
    clock.dialFast.visible = false;
  }

  function laneX(i) { return lanes[i].baseX; }
  function laneZ(i) { return ARC * lanes[i].baseX * lanes[i].baseX; }

  function worldPoint(lane, y) {
    return lanes[lane].group.localToWorld(new THREE.Vector3(0, y, 0.2));
  }

  const screenV = new THREE.Vector3();
  const screenV2 = new THREE.Vector3();
  function updateLaneScreen() {
    camera.updateMatrixWorld();
    stage.updateWorldMatrix(true, false);
    for (let i = 0; i < 8; i++) {
      const l = lanes[i];
      l.group.updateWorldMatrix(false, false);
      const m = l.group.matrixWorld;
      screenV.set(0, 0.04, 0.22).applyMatrix4(m).project(camera);
      screenV2.set(0, 11.4, 0.22).applyMatrix4(m).project(camera);
      const x = (screenV.x * 0.5 + 0.5) * innerWidth;
      const y = (-screenV.y * 0.5 + 0.5) * innerHeight;
      const topX = (screenV2.x * 0.5 + 0.5) * innerWidth;
      const topY = (-screenV2.y * 0.5 + 0.5) * innerHeight;
      l.screenAngle = Math.atan2(topX - x, y - topY);
      l.screen = { x, y, topX, topY, angle: l.screenAngle };
    }
  }

  function laneScreenGeometry(i) {
    if (!lanes[i].screen) updateLaneScreen();
    return lanes[i].screen;
  }

  function laneScreenPoints() {
    updateLaneScreen();
    return lanes.map((l) => l.screen);
  }

  function laneScreenXs() {
    return laneScreenPoints().map((p) => p.x);
  }

  function laneScreenAngle(i) {
    if (!lanes[i].screen) updateLaneScreen();
    return lanes[i].screenAngle;
  }

  function setTempo(bpm, offset = 0) {
    state.bpm = bpm || 100;
    state.beatOffset = offset;
  }

  function pressFx(lane) {
    const l = lanes[lane];
    l.flash = Math.max(l.flash, 0.55);
    l.ring.scale.setScalar(state.view.ring * 1.1);
    // Every tap blooms a hard circle splash plus a facet diamond pulse,
    // even on an empty lane, so the hit ring always answers the finger.
    const pos = worldPoint(lane, 0.05);
    const sleeve = boss.palette === 'sleeve';
    const color = sleeve ? 0xff7188 : l.color.getHex();
    spawnBurst(pos, color, 9, sleeve ? 3.0 : 2.6);
    spawnBurst(pos, 0xffffff, 4, 3.1);
    spawnShape(pos, 0xffffff, TEX.ring, {
      from: 0.34, to: 2.0, dur: 0.3, alpha: 0.86,
    });
    spawnShape(pos, color, TEX.diamond, {
      from: 0.36, to: 1.42, dur: 0.38, alpha: 0.74, spin: 1.15,
    });
    if (boss.palette === 'seculo' && !boss.active) {
      seculo.hitBop[lane] = Math.max(seculo.hitBop[lane], 0.6);
      seculo.kick = Math.max(seculo.kick, 0.3);
      seculoCue('flower', pos, 0.5);
    }
    if (boss.palette === '60-in' && !boss.active) {
      sixtyIn.kick = Math.max(sixtyIn.kick, 0.28);
    }
  }

  // Visual-only flourishes for lanes that are not part of the current section.
  // `sweep` sends a light packet up the lane, `bounce` thumps the hidden ring.
  function ghostFx(lane, type = 'sweep') {
    const l = lanes[lane];
    if (!l) return;
    // In the nave the unused lanes are already living wind; a lane-bound
    // ghost packet would fight that effect, so the flourish becomes a gust.
    if (boss.active) { windFx(type === 'bounce' ? 0.35 : 0.2); return; }
    l.ghostFx = { type, t: 0, dur: type === 'bounce' ? 0.85 : 1.15 };
    if (type === 'bounce') {
      l.flash = Math.max(l.flash, 0.65);
      spawnShock(worldPoint(lane, 0.05), l.color.getHex(), 1.7);
    }
  }

  function clearGhosts() {
    for (const l of lanes) {
      l.ghostFx = null;
      l.ghost.visible = false;
      l.ghost.material.opacity = 0;
    }
  }

  function echoFx(lane, dir = 1, power = 1) {
    const l = lanes[lane];
    if (!l) return;
    // In the nave the idle-lane echo becomes another turn of the wind instead
    // of a ring packet, so the outer lanes read as one continuous effect.
    if (boss.active) { windFx(power * 0.28); return; }
    const pos = worldPoint(lane, 0.1 + Math.random() * 0.12);
    const n = 3;
    for (let k = 0; k < n; k++) {
      const e = echoes[echoCursor = (echoCursor + 1) % echoes.length];
      e.sprite.position.copy(pos);
      e.sprite.position.y += k * 0.11;
      e.sprite.position.z += k * 0.05;
      e.sprite.material.color.copy(l.targetColor).lerp(white, 0.12 + k * 0.08);
      e.sprite.material.rotation = Math.random() * Math.PI * 2;
      e.sprite.scale.set(0.45, 0.45, 1);
      e.life = e.max = 1.15 + k * 0.24;
      e.delay = k * 0.075;
      e.vx = dir * (2.4 + power * 1.7) * (1 - k * 0.13) + (Math.random() - 0.5) * 0.5;
      e.vy = 0.45 + power * 0.35 + Math.random() * 0.25;
      e.base = 0.38 + power * 0.38;
      e.alpha = (0.62 - k * 0.13) * Math.min(1, power);
      e.spin = (Math.random() - 0.5) * 1.2;
      e.sprite.visible = false;
    }
    if (boss.palette === 'seculo' && !boss.active) {
      seculoCue('flower', worldPoint(lane, 0.16), power);
      if (power > 0.9) seculoCue('note', worldPoint(lane, 0.2), power * 0.8);
    }
  }

  function pulseFx(power = 1) {
    state.energyPulse = Math.min(1.5, state.energyPulse + 0.35 * power);
    state.shake = Math.min(0.18, state.shake + 0.008 * power);
    if (boss.theme === 'no-trick-left') secret.kick = Math.max(secret.kick, 0.3 + power * 0.55);
    if (boss.theme === '60-in' && !boss.active) sixtyIn.kick = Math.max(sixtyIn.kick, 0.35 + power * 0.45);
    if (boss.active && boss.theme === 'intention') intention.beat(power * 0.85);
    if (boss.palette === 'seculo' && !boss.active) {
      seculo.kick = Math.max(seculo.kick, 0.42 + power * 0.46);
      seculoHallNote(power);
      seculoHallFlowers(new THREE.Vector3(
        (Math.random() - 0.5) * 4.5, -2.4 + Math.random() * 1.2, 0.8,
      ), 2, power);
    }
  }

  function burstFx(lane, power = 1) {
    let pos;
    if (lane === undefined || lane === null) {
      pos = stage.localToWorld(new THREE.Vector3(0, 0.3, 0.25));
      spawnBurst(pos, 0x9ff5ff, Math.round(22 * power), 5.2);
      spawnShock(pos, 0x9ff5ff, 4.2);
    } else {
      pos = worldPoint(lane, 0.08);
      spawnBurst(pos, lanes[lane].targetColor, Math.round(14 + 10 * power), 3.2 + power);
      spawnShock(pos, lanes[lane].targetColor.getHex(), 2.4 + power);
    }
    state.shake = Math.min(0.2, state.shake + 0.02 * power);
    if (boss.palette === '60-in' && !boss.active) sixtyIn.kick = Math.max(sixtyIn.kick, 0.32 + power * 0.38);
    if (boss.palette === 'seculo' && !boss.active) {
      seculo.kick = Math.max(seculo.kick, 0.4 + power * 0.4);
      if (lane !== undefined && lane !== null) {
        seculoHallFlowers(pos, 2, power);
      } else {
        seculoHallFlowers(new THREE.Vector3(0, 1.4, -0.6), 3, power);
        seculoHallNote(power);
      }
    }
  }

  function vibeFx(power = 1) {
    pulseFx(power);
    state.zoomKick = Math.min(1.4, state.zoomKick + 0.22 * power);
    burstFx(null, 0.7 + power * 0.7);
    for (let i = 0; i < 8; i++) {
      if (!state.active.has(i)) echoFx(i, i < 3.5 ? -1 : 1, 0.7 + power * 0.6);
    }
  }

  function motionEvent(style, amp, speed, pitch) {
    state.targetMotion = {
      style: style || 'fan',
      amp: amp ?? 0.08,
      speed: speed ?? 0.6,
      pitch: pitch ?? 0.04,
    };
  }

  function hitFx(lane, quality) {
    const l = lanes[lane];
    l.flash = 1;
    const perfectPlus = quality === 'perfectPlus';
    const seculoHit = boss.palette === 'seculo' && !boss.active;
    if (seculoHit) {
      seculo.hitBop[lane] = 1;
      seculo.kick = Math.max(seculo.kick, perfectPlus ? 0.72 : quality === 'perfect' ? 0.62 : 0.42);
    }
    const perfect = quality === 'perfect' || perfectPlus;
    const great = quality === 'great';
    const good = quality === 'good';
    const bad = quality === 'bad';
    const candyHit = boss.palette === '60-in' && !boss.active;
    if (candyHit) {
      sixtyIn.kick = Math.max(sixtyIn.kick, perfectPlus ? 0.82 : perfect ? 0.68 : great ? 0.52 : 0.4);
    }
    state.shake = Math.min(0.16, state.shake + (perfectPlus ? 0.036 : perfect ? 0.03 : great ? 0.02 : good ? 0.014 : 0.01));
    const pos = worldPoint(lane, 0.05);
    const sleeve = boss.palette === 'sleeve';
    const primary = sleeve ? 0xff7188 : l.color;
    const primaryHex = sleeve ? 0xff7188 : l.color.getHex();
    if (perfect) {
      // PERFECT — wide double circle splash, white ring bloom and a strong
      // faceted diamond pulse that spins as it expands.
      spawnBurst(pos, primary, 26, sleeve ? 5.0 : 4.1);
      spawnBurst(pos, 0xffffff, 12, 5.3);
      spawnShock(pos, primaryHex, sleeve ? 4.0 : 3.8);
      spawnShock(pos, 0xffffff, 2.5);
      spawnShape(pos, 0xffffff, TEX.ring, {
        from: 0.42, to: 4.4, dur: 0.44, alpha: 0.98,
      });
      spawnShape(pos, primaryHex, TEX.ring, {
        from: 0.32, to: 3.25, dur: 0.52, alpha: 0.66,
      });
      spawnShape(pos, 0xffffff, TEX.diamond, {
        from: 0.62, to: 3.45, dur: 0.52, alpha: 0.95, spin: 1.65,
      });
      spawnShape(pos, primaryHex, TEX.star, {
        from: 0.18, to: 2.3, dur: 0.48, alpha: 0.8, spin: -1.2,
      });
      if (perfectPlus) {
        // PERFECT+ (within 20 ms) — S+ palette halo: extra gold/cyan shards
        // and a bright counter-spinning star layered over the PERFECT bloom.
        spawnBurst(pos, 0xffd166, 16, sleeve ? 5.4 : 4.8);
        spawnBurst(pos, 0x65e5ff, 10, sleeve ? 5.8 : 5.2);
        spawnShape(pos, 0xfff6c8, TEX.ring, {
          from: 0.5, to: 4.8, dur: 0.56, alpha: 0.82,
        });
        spawnShape(pos, 0xffd166, TEX.star, {
          from: 0.34, to: 3.2, dur: 0.58, alpha: 0.92, spin: 2.25,
        });
      }
    } else if (great) {
      // GREAT — single crisp circle splash with a counter-spinning diamond.
      spawnBurst(pos, primary, 16, sleeve ? 4.0 : 3.4);
      spawnBurst(pos, 0xffffff, 6, 3.9);
      spawnShock(pos, primaryHex, sleeve ? 3.2 : 2.8);
      spawnShock(pos, 0xffffff, 1.7);
      spawnShape(pos, 0xffffff, TEX.ring, {
        from: 0.36, to: 3.0, dur: 0.36, alpha: 0.9,
      });
      spawnShape(pos, primaryHex, TEX.diamond, {
        from: 0.48, to: 2.35, dur: 0.42, alpha: 0.86, spin: -1.3,
      });
    } else if (good) {
      // GOOD — compact soft-violet ring with a small diamond tick.
      spawnBurst(pos, 0xb7a6ff, 9, 2.7);
      spawnShock(pos, 0xa8a5ff, 2.1);
      spawnShape(pos, 0xd3ccff, TEX.ring, {
        from: 0.3, to: 2.25, dur: 0.32, alpha: 0.8,
      });
      spawnShape(pos, 0xa8a5ff, TEX.diamond, {
        from: 0.36, to: 1.55, dur: 0.36, alpha: 0.7, spin: 0.9,
      });
    } else if (bad) {
      // BAD — orange fractured diamond with a tiny falling ring.
      spawnBurst(pos, 0xff9b6a, 7, 2.0);
      spawnShock(pos, 0xff7a5c, 1.55);
      spawnShape(pos, 0xffb48a, TEX.diamond, {
        from: 0.42, to: 1.65, dur: 0.3, alpha: 0.78, spin: 2.2, vy: -0.5,
      });
      spawnShape(pos, 0xff7a5c, TEX.ring, {
        from: 1.8, to: 0.45, dur: 0.34, alpha: 0.6,
      });
    }
    if (candyHit && perfect) {
      // A lollipop spins out of every sweet hit on the 60 IN candy stage.
      spawnShape(pos, 0xffffff, [TEX.lollipopPink, TEX.lollipopGold, TEX.lollipopCyan, TEX.lollipopMint][lane % 4], {
        from: 0.36, to: 1.72, dur: 0.56, alpha: 0.86, spin: 2.4, vy: 0.75,
      });
    }
    if (sleeve) {
      // Shards leave the hit point as pale scarlet glass; their velocity and
      // brief ember memory distinguish Sleeve from the normal lane bursts.
      spawnBurst(pos, 0xfff0e8, perfect ? 12 : 8, 5.6);
      state.zoomKick = Math.min(1, state.zoomKick + (perfect ? 0.22 : 0.13));
      state.energyPulse = Math.min(1.5, state.energyPulse + 0.42);
    }
    // In INTENTION's libra/halo shots the lens leans toward the lane that just
    // answered, then drifts back to the centre of the four pillars.
    if (boss.active && boss.theme === 'intention') {
      const p = intention.level.phase;
      if (p === 'field' || p === 'pillars' || p === 'halo') {
        boss.intentFocusTarget = (lane - 3.5) * 0.2;
      }
    }
  }
  function missFx(lane) {
    state.shake = Math.min(0.25, state.shake + 0.13);
    const pos = worldPoint(lane, 0.05);
    // MISS — a red ring snaps inward and collapses instead of blooming.
    spawnBurst(pos, 0xff335f, 8, 1.3);
    spawnShock(pos, 0xff335f, 2.0);
    spawnShape(pos, 0xff5577, TEX.ring, {
      from: 2.4, to: 0.22, dur: 0.36, alpha: 0.85,
    });
    spawnShape(pos, 0x8a1834, TEX.diamond, {
      from: 1.15, to: 0.25, dur: 0.4, alpha: 0.7, spin: -1.8, vy: -0.8,
    });
  }

  // ------------------------------------------------------------ update
  const white = new THREE.Color(0xffffff);
  const tmpColor = new THREE.Color();
  let menuClock = 0;

  function animate(dt, songTime, playing) {
    menuClock += dt;
    const t = playing ? songTime : menuClock;
    state.time = t;
    state.playing = playing;
    const v = state.view, tg = state.target;

    // smooth view
    const k = 1 - Math.exp(-dt * 2.2);
    v.rotY += (tg.rotY - v.rotY) * k;
    v.rotZ += (tg.rotZ - v.rotZ) * k;
    v.tilt += (tg.tilt - v.tilt) * k;
    v.spread += (tg.spread - v.spread) * k;
    v.y += (tg.y - v.y) * k;
    v.camZ += (tg.camZ - v.camZ) * k;
    v.camY += (tg.camY - v.camY) * k;
    v.spin += (tg.spin - v.spin) * k;
    v.spacing += (tg.spacing - v.spacing) * (1 - Math.exp(-dt * 3.1));
    v.ring += (tg.ring - v.ring) * (1 - Math.exp(-dt * 3.1));
    bloom.strength += (tg.bloom - bloom.strength) * k;
    state.zoomKick *= Math.exp(-dt * 2.6);
    state.energyPulse *= Math.exp(-dt * 3.2);

    const period = 60 / state.bpm;
    const beatPhase = (((t - state.beatOffset) / period) % 1 + 1) % 1;
    const pulse = Math.exp(-beatPhase * 5.2);
    state.pulse = pulse;

    const m = state.motion, mt = state.targetMotion;
    const mk = 1 - Math.exp(-dt * 2.2);
    m.amp += (mt.amp - m.amp) * mk;
    m.speed += (mt.speed - m.speed) * mk;
    m.pitch += (mt.pitch - m.pitch) * mk;
    m.style = mt.style;
    const clickPulse = state.energyPulse;
    bloom.strength += clickPulse * (boss.active ? 0.1 : 0.32);
    // The boss chart fires many more accents than the lane tracks. Cap the
    // additive bloom so the cathedral stays readable instead of clipping.
    if (boss.active) {
      bloom.strength = Math.min(bloom.strength, boss.theme === 'intention'
        ? (boss.intro ? 0.56 : 0.72)
        : (boss.intro ? 0.5 : 0.38));
    } else if (boss.theme === 'seculo') {
      // Keep the gold hall luminous without clipping the lane field.
      bloom.strength = Math.min(bloom.strength, 0.4);
    } else if (boss.theme === 'eclipse') {
      bloom.strength = Math.min(bloom.strength, 0.48);
    } else if (boss.theme === 'sayno') {
      bloom.strength = Math.min(bloom.strength, 0.42);
    } else if (boss.theme === 'no-trick-left') {
      bloom.strength = Math.min(bloom.strength, 0.46);
    } else if (boss.theme === '60-in') {
      // Keep the candy storm colorful without washing out the lane rings.
      bloom.strength = Math.min(bloom.strength, 0.3);
    }
    updateBoss(dt, t);
    updatePlanet(dt, t, pulse, beatPhase);
    updateSeculo(dt, t, pulse, beatPhase);
    updateEclipse(dt, t, pulse, beatPhase);
    updateSayno(dt, t, pulse, beatPhase);
    updateSecret(dt, t, pulse);
    updateSixtyIn(dt, t, pulse, beatPhase);

    // stage motion
    stage.position.y = v.y + Math.sin(t * 0.65) * 0.035
      + pulse * (boss.palette === 'sleeve' ? 0.16 : 0.03)
      + seculo.bop * 0.12
      + (boss.theme === '60-in' && !boss.active
        ? Math.sin(t * 2.1) * 0.04 + pulse * 0.08 : 0);
    stage.rotation.y = v.rotY + Math.sin(t * 0.22) * 0.02 + Math.sin(t * 0.09) * v.spin
      + (boss.palette === 'sleeve' ? pulse * Math.sin(t * 1.4) * 0.012 : 0)
      + (boss.glitch > 0.01 ? (Math.random() - 0.5) * boss.glitch * 0.012 : 0);
    stage.rotation.z = v.rotZ + Math.sin(t * 0.37) * 0.006
      + (boss.theme === '60-in' && !boss.active ? Math.sin(t * 1.15) * 0.014 : 0)
      + (boss.glitch > 0.01 ? (Math.random() - 0.5) * boss.glitch * 0.01 : 0);
    stage.rotation.x = v.tilt + Math.sin(t * 0.29) * 0.006;

    // lane positions respond to spread and to the active lane count
    for (let i = 0; i < 8; i++) {
      const l = lanes[i];
      // Compact odd lane counts centre their active slots around lane 3;
      // the 1- and 2-lane gimmick fields also spread as a centred group.
      const x = laneSlotX(state.keyCount, i, v.spacing, v.spread);
      l.baseX = x;
      l.group.position.x = x;
      l.group.position.z = ARC * x * x;
      state.laneXNow[i] = x;

      // Lanes fan, slope, wave, and tilt with the section. Notes are parented
      // to the lane frame, so their fall path follows the same diagonal.
      const rel = i - 3.5;
      let angle = 0;
      switch (m.style) {
        case 'fan': angle = -rel * m.amp; break;
        case 'slope': angle = m.amp; break;
        case 'tiltL': angle = m.amp * 1.15; break;
        case 'tiltR': angle = -m.amp * 1.15; break;
        case 'zigzag': angle = (i % 2 ? 1 : -1) * m.amp * 0.95; break;
        case 'wave': angle = Math.sin(t * m.speed + i * 0.72) * m.amp - rel * m.amp * 0.22; break;
        case 'orbit': angle = Math.sin(t * m.speed * 0.72 + rel * 0.38) * m.amp * 0.78 - rel * m.amp * 0.3; break;
        default: angle = -rel * m.amp;
      }
      angle += Math.sin(t * 1.15 + i * 0.55) * m.amp * 0.12 * (0.4 + state.energy);
      angle += pulse * 0.006 * Math.cos(i * 0.9 + 0.4);
      const targetPitch = Math.sin(t * 0.55 + i * 0.7) * m.pitch
        + pulse * m.pitch * 0.32 * Math.sin(i * 0.8 + 0.7)
        + clickPulse * 0.006;
      const lk = 1 - Math.exp(-dt * 3.4);
      l.angle += (angle - l.angle) * lk;
      l.pitch += (targetPitch - l.pitch) * lk;
      state.laneAngle[i] = l.angle;
      state.lanePitch[i] = l.pitch;
      l.group.rotation.z = l.angle;
      l.group.rotation.x = l.pitch;
      l.line.scale.y = 12.4 * Math.cos(l.pitch);
      l.beam.scale.y = 12.6 * Math.cos(l.pitch);

      const live = state.live.has(i);
      let ghostAmp = 0;
      let bounceAmp = 0;
      if (l.ghostFx) {
        const g = l.ghostFx;
        g.t += dt;
        const p = g.t / g.dur;
        if (p >= 1) {
          l.ghostFx = null;
          l.ghost.visible = false;
          l.ghost.material.opacity = 0;
        } else {
          ghostAmp = Math.sin(Math.PI * p);
          if (g.type === 'sweep') {
            l.ghost.visible = true;
            l.ghost.position.set(0, 0.25 + p * 10.5, 0.08);
            const s = 0.85 + 0.55 * ghostAmp;
            l.ghost.scale.set(s, s, 1);
            l.ghost.material.opacity = ghostAmp * 0.8;
            l.ghost.material.color.copy(l.targetColor).lerp(white, 0.3 + ghostAmp * 0.4);
          } else {
            bounceAmp = ghostAmp;
            l.ghost.visible = false;
          }
        }
      }

      const field = boss.active ? boss.fieldFade : 1;
      const lineTarget = (live
        ? (i % 2 ? 0.86 : 0.96) * 0.58
        : ghostAmp * 0.34) * field * (boss.active ? 0.45 : 1);
      const beamTarget = (live
        ? (0.065 + pulse * 0.03)
        : ghostAmp * 0.04) * field * (boss.active ? 0.55 : 1);
      const ringTarget = (live
        ? 0.95
        : bounceAmp * 0.78 + ghostAmp * 0.035) * field;
      const glowK = boss.active ? 0.48 : 1;
      l.line.material.opacity += (lineTarget - l.line.material.opacity) * (1 - Math.exp(-dt * 3.5));
      l.beam.material.opacity += (beamTarget - l.beam.material.opacity) * (1 - Math.exp(-dt * 3.5));
      l.ring.material.opacity += (ringTarget - l.ring.material.opacity) * (1 - Math.exp(-dt * 3.5));
      l.glow.material.opacity += (((live ? 0.14 : ghostAmp * 0.07) + l.flash * 0.3) * field * glowK
        - l.glow.material.opacity) * (1 - Math.exp(-dt * 8));

      l.flash = Math.max(0, l.flash - dt * 3.4);
      const rs = v.ring * (1 + pulse * 0.045 * (0.4 + state.energy) + l.flash * 0.22 + bounceAmp * 0.5);
      l.ring.scale.set(rs, rs, 1);
      l.ring.material.color.copy(l.targetColor).lerp(white, l.flash * 0.8);
      l.glow.material.color.copy(l.targetColor).lerp(white, l.flash * 0.5);
      l.line.material.color.copy(l.targetColor).lerp(white, 0.14 + l.flash * 0.32);
      l.beam.material.color.copy(l.targetColor);
    }
    const showField = (!boss.active || boss.fieldFade > 0.03) && !boss.fieldHidden && !state.secretIntro;
    laneRoot.visible = showField;
    if (state.secretIntro) noteRoot.visible = false;
    updateLaneScreen();
    for (let i = 0; i < 8; i++) {
      const l = lanes[i];
      l.line.material.rotation = -l.screenAngle;
      l.beam.material.rotation = -l.screenAngle;
    }

    // camera
    if (boss.active && boss.cameraLock) {
      // Cinematic camera score: each chart event is a short, fast move that
      // eases out on its own beat, so cuts feel smooth and never drift.
      const bc = bossCam;
      const rate = 1 - Math.exp(-dt * bc.rate);
      bc.pos.lerp(bc.targetPos, rate);
      bc.look.lerp(bc.targetLook, rate);
      bc.fov += (bc.targetFov - bc.fov) * rate;
      bc.roll += (bc.targetRoll - bc.roll) * rate;
      // A hit in the four-pillar / halo shots nudges the lens toward that
      // cardinal lane, then the focus relaxes back to the libra.
      boss.intentFocusTarget *= Math.exp(-dt * 0.8);
      const focusPhase = boss.theme === 'intention' && !boss.intro
        && (intention.level.phase === 'field' || intention.level.phase === 'pillars'
          || intention.level.phase === 'halo');
      const focusWant = focusPhase ? boss.intentFocusTarget : 0;
      boss.intentFocus += (focusWant - boss.intentFocus) * (1 - Math.exp(-dt * 4.6));
      camera.position.copy(bc.pos);
      camera.position.x += boss.intentFocus;
      camera.fov = bc.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(bc.look.x + boss.intentFocus * 0.82, bc.look.y, bc.look.z);
      // Gameplay shots are re-framed so the hit rings never fall off the
      // bottom or leave the sides; the overture keeps its pure cinematic
      // framing. This runs for both boss maps, including INTENTION's 360°
      // libra glides and its one-lane guilt sections.
      if (!boss.intro) bossPlayFraming(bc.roll, dt);
      camera.rotation.z += bc.roll;
      if (boss.glitch > 0.01) {
        camera.position.x += (Math.random() - .5) * boss.glitch * 0.24;
        camera.position.y += (Math.random() - .5) * boss.glitch * 0.2;
        camera.rotation.z += (Math.random() - .5) * boss.glitch * 0.022;
      }
      if (state.shake > 0.0005) {
        camera.position.x += (Math.random() - .5) * state.shake;
        camera.position.y += (Math.random() - .5) * state.shake;
        state.shake *= Math.exp(-dt * 10);
      }
    } else if (boss.theme === 'no-trick-left') {
      // Autonomous secret camera score, then the gameplay framing guard so
      // the lanes stay readable no matter where the orbit drifts.
      const roll = secretCamera(t, state.pulse);
      camera.fov += ((state.portrait ? 52 : 46) - camera.fov) * (1 - Math.exp(-dt * 3));
      camera.updateProjectionMatrix();
      if (state.playing && !state.secretIntro) bossPlayFraming(roll, dt);
      camera.rotation.z += roll;
      if (state.shake > 0.0005) {
        camera.position.x += (Math.random() - .5) * state.shake;
        camera.position.y += (Math.random() - .5) * state.shake;
        state.shake *= Math.exp(-dt * 10);
      }
    } else {
      const camX = state.mouse.x * 0.55;
      const camY = v.camY + state.mouse.y * 0.18;
      camera.position.x += (camX - camera.position.x) * (1 - Math.exp(-dt * 2));
      camera.position.y += (camY - camera.position.y) * (1 - Math.exp(-dt * 2));
      camera.position.z += (v.camZ - state.zoomKick * 1.05 - camera.position.z) * (1 - Math.exp(-dt * 3.4));
      if (state.shake > 0.0005) {
        camera.position.x += (Math.random() - .5) * state.shake;
        camera.position.y += (Math.random() - .5) * state.shake;
        state.shake *= Math.exp(-dt * 10);
      }
      camera.lookAt(0, 4.05, 0);
    }

    // Game over: pull the lens back and up while the chart slows to a stop.
    // This runs after the section/boss camera so it wins on every track.
    if (state.gameOver) {
      state.gameOverElapsed += dt;
      const gp = Math.min(1, state.gameOverElapsed / 2.8);
      const ge = 1 - Math.pow(1 - gp, 3);
      const from = state.gameOverFromPos;
      camera.position.set(
        THREE.MathUtils.lerp(from.x, 0, ge),
        THREE.MathUtils.lerp(from.y, from.y + 11, ge),
        THREE.MathUtils.lerp(from.z, from.z + 27, ge),
      );
      camera.fov = THREE.MathUtils.lerp(state.gameOverFromFov, 60, ge);
      camera.updateProjectionMatrix();
      camera.lookAt(0, 3.1, 0);
      camera.rotation.z += Math.sin(ge * Math.PI) * 0.05;
    }

    // background
    stars.rotation.y += dt * 0.006;
    stars2.rotation.y -= dt * 0.004;
    dust.rotation.y += dt * 0.012;
    neb1.position.x = -16 + Math.sin(t * 0.05) * 2;
    neb2.position.y = 1 + Math.sin(t * 0.07 + 1) * 2;
    for (let i = 0; i < bgRings.length; i++) {
      bgRings[i].rotation.z += dt * (0.02 + i * 0.012);
      bgRings[i].rotation.y += dt * 0.008;
    }
    state.city += (state.cityTarget - state.city) * (1 - Math.exp(-dt * 1.6));
    const secretActive = !boss.active && boss.theme === 'no-trick-left';
    const sixtyInActive = !boss.active && boss.theme === '60-in';
    cityGroup.visible = state.city > 0.012 && !secretActive && !sixtyInActive;
    if (cityGroup.visible) {
      cityGroup.position.x = state.mouse.x * 1.4;
      for (let i = 0; i < cityLayers.length; i++) {
        const layer = cityLayers[i];
        layer.map.offset.x += dt * layer.speed * (0.7 + state.energy * 1.6 + pulse * 0.8);
        layer.mesh.position.y = layer.base + Math.sin(t * 0.17 + i * 1.7) * 0.18;
        layer.mat.opacity = state.city * (i ? 0.42 : 0.3);
      }
    }
    // background clock: slow hour hand + stepped minute hand on the unused
    // outer lanes. The chart only turns it on at motif boundaries.
    clock.fade += (clock.target - clock.fade) * (1 - Math.exp(-dt * 2.6));
    clock.group.visible = clock.fade > 0.008;
    if (clock.group.visible) {
      if (clock.target > 0 && !clock.frozen) {
        clock.runTime = clock.anchorRun + Math.max(0, t - clock.anchorT);
      }
      if (!clock.frozen) {
        const beatSec = 60 / Math.max(1, state.bpm);
        const slowTarget = (clock.runTime / (beatSec * 32)) * Math.PI * 2;
        // The fast hand steps on the song's eighth-note grid, so its ticks
        // land with the music even though the clock has its own visual hub.
        const fastStep = beatSec * (clock.mode === 'final' ? 0.34 : 0.5);
        const fastTarget = Math.floor((t - state.beatOffset) / fastStep) * (Math.PI * 2 / 12);
        clock.slowAngle += (slowTarget - clock.slowAngle) * (1 - Math.exp(-dt * 4));
        clock.fastAngle += (fastTarget - clock.fastAngle) * (1 - Math.exp(-dt * 20));
        clock.handSlow.material.rotation = -clock.slowAngle;
        clock.handFast.material.rotation = -clock.fastAngle;
      }
      clock.slowKick = Math.max(0, clock.slowKick - dt * 3.6);
      clock.fastKick = Math.max(0, clock.fastKick - dt * 4.4);
      clock.kick = Math.max(0, clock.kick - dt * 3.1);
      const cf = clock.fade;
      clock.face.material.opacity = cf * (0.34 + clock.kick * 0.14);
      clock.aura.material.opacity = cf * (0.085 + clock.kick * 0.08);
      clock.hub.material.opacity = cf * (0.5 + clock.kick * 0.45);
      clock.handSlow.material.opacity = cf * (0.72 + clock.slowKick * 0.34);
      clock.handFast.material.opacity = cf * (0.82 + clock.fastKick * 0.28);
      clock.handSlow.material.color.copy(clock.slowColor).lerp(white, clock.slowKick * 0.75);
      clock.handFast.material.color.copy(clock.fastColor).lerp(white, clock.fastKick * 0.75);
      const hs = 1.9 * (1 + clock.kick * 0.26 + Math.sin(t * 7.5) * 0.025);
      clock.hub.scale.set(hs, hs, 1);
      const fs = 1 + clock.kick * 0.012;
      clock.face.scale.set(21.6 * fs, 21.6 * fs, 1);

      clock.dialSlow.visible = true;
      clock.dialFast.visible = true;
      clock.dialSlow.material.rotation = -clock.slowAngle;
      clock.dialFast.material.rotation = -clock.fastAngle;
      clock.dialSlow.material.opacity = cf * (0.3 + clock.slowKick * 0.24);
      clock.dialFast.material.opacity = cf * (0.36 + clock.fastKick * 0.24);
      clock.dialSlow.material.color.copy(clock.slowColor).lerp(white, clock.slowKick * 0.7);
      clock.dialFast.material.color.copy(clock.fastColor).lerp(white, clock.fastKick * 0.7);
    }

    updatePendulum(dt, t);

    for (const s of shards) {
      s.rotation.x += s.userData.spin.x * dt;
      s.rotation.y += s.userData.spin.y * dt;
      s.rotation.z += s.userData.spin.z * dt;
      s.position.y += Math.sin(t * 0.4 + s.position.x) * dt * 0.06;
    }

    // particles
    let activeP = false;
    for (let i = 0; i < PMAX; i++) {
      if (pLife[i] <= 0) continue;
      activeP = true;
      pLife[i] -= dt;
      if (pLife[i] <= 0) {
        pPos[i * 3 + 1] = -999;
        continue;
      }
      pVel[i * 3] *= 0.972;
      pVel[i * 3 + 1] -= 2.4 * dt;
      pVel[i * 3 + 2] *= 0.972;
      pPos[i * 3] += pVel[i * 3] * dt;
      pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      const a = Math.max(0, pLife[i] / pMax[i]);
      pCol[i * 3] *= 0.988;
      pCol[i * 3 + 1] *= 0.988;
      pCol[i * 3 + 2] *= 0.988;
      if (a < 0.25) {
        pCol[i * 3] *= a / 0.25; pCol[i * 3 + 1] *= a / 0.25; pCol[i * 3 + 2] *= a / 0.25;
      }
    }
    if (activeP) {
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
    }

    // shockwaves
    for (const s of shocks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const f = 1 - Math.max(0, s.life / s.max);
      const sc = 0.75 + f * s.scale;
      s.sprite.scale.set(sc, sc, 1);
      s.sprite.material.opacity = (1 - f) * 0.9;
      if (s.life <= 0) s.sprite.visible = false;
    }

    // Tweened shape sprites: circle ripples, diamond pulses and star bursts
    // used by tap splashes, per-judgement hits and the planet drop.
    for (const fx of shapeFxs) {
      if (fx.life <= 0) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.sprite.visible = false;
        continue;
      }
      const p = 1 - fx.life / fx.max;
      const e = 1 - Math.pow(1 - p, 2.2);
      const sc = fx.from + (fx.to - fx.from) * e;
      fx.sprite.scale.set(sc, sc, 1);
      fx.sprite.position.x += fx.vx * dt;
      fx.sprite.position.y += fx.vy * dt;
      fx.sprite.position.z += fx.vz * dt;
      fx.sprite.material.rotation += fx.spin * dt;
      fx.sprite.material.opacity = fx.alpha * Math.pow(Math.max(0, 1 - p), 1.45);
      fx.sprite.visible = true;
    }

    // beat echoes
    for (const e of echoes) {
      if (e.delay > 0) {
        e.delay -= dt;
        if (e.delay > 0) continue;
      }
      if (e.life <= 0) continue;
      e.life -= dt;
      if (e.life <= 0) {
        e.sprite.visible = false;
        continue;
      }
      const p = 1 - e.life / e.max;
      e.vx *= Math.exp(-dt * 2.5);
      e.vy *= Math.exp(-dt * 1.9);
      e.sprite.position.x += e.vx * dt;
      e.sprite.position.y += e.vy * dt;
      e.sprite.material.rotation += e.spin * dt;
      const sc = e.base * (0.7 + p * 1.15);
      e.sprite.scale.set(sc, sc, 1);
      e.sprite.material.opacity = Math.pow(1 - p, 1.55) * e.alpha;
      e.sprite.visible = true;
    }

  }

  function startGameOver() {
    state.gameOver = true;
    state.gameOverElapsed = 0;
    state.gameOverFromPos.copy(camera.position);
    state.gameOverFromFov = camera.fov;
  }

  function resetGameOver() {
    state.gameOver = false;
    state.gameOverElapsed = 0;
  }

  function render() {
    composer.render();
  }

  function dispose() {
    renderer.dispose();
  }

  return {
    scene, camera, stage, noteRoot, state, clock, boss, bloom, laneRoot, windRoot, church,
    intention,
    makeNote, setSection, animate, render, laneX, laneZ, worldPoint,
    laneScreenXs, laneScreenPoints, laneScreenGeometry, laneScreenAngle,
    setPreviewLanes, setCity, setTempo,
    setTheme(theme) {
      boss.theme = theme === 'intention' ? 'intention'
        : theme === 'planet' ? 'planet'
        : theme === 'sleeve' ? 'sleeve'
        : theme === 'seculo' ? 'seculo'
        : theme === 'eclipse' ? 'eclipse'
        : theme === 'sayno' ? 'sayno'
        : theme === 'no-trick-left' ? 'no-trick-left'
        : theme === '60-in' ? '60-in' : 'untouchable';
      applyBossPalette();
    },
    setSecretIntro(on) {
      state.secretIntro = !!on;
      if (state.secretIntro) {
        state.shake = 0;
        state.zoomKick = 0;
        // Every retry starts the cutscene from an intact city and lets the
        // corruption/destruction build again through the 1.5s → 36s intro.
        secret.destroy = 0;
        secret.blackout = 0;
        secret.skyBoost = 0.24;
        secret.kick = 0;
        secret.glitch = Math.max(secret.glitch, 0.25);
        noteRoot.visible = false;
        laneRoot.visible = false;
      } else if (boss.theme === 'no-trick-left') {
        noteRoot.visible = true;
      }
    },
    secretReveal() {
      state.zoomKick = 0;
      state.shake = 0;
      secret.kick = Math.max(secret.kick, 0.5);
      secret.glitch = Math.max(secret.glitch, 0.3);
    },
    setClock, clockTick, clockReset,
    setBoss, bossCameraEvent, bossGlitch, bossTick, windFx, freeNotePose, convergePose,
    startGameOver, resetGameOver,
    setIntentionPhase: (phase) => intention.setPhase(phase),
    intentionPulse: (power) => intention.beat(power),
    setPartner: (id) => intention.setPartner?.(id),
    setChaos: (on) => intention.setChaos?.(on),
    intentionCutscene: (on, side = 'center', dur = 2.2) => intention.setCutscene?.(on, side, dur),
    setIntentFieldHidden, setIntentNoteLayerHidden,
    startPendulum, stopPendulum, swingResolve, swingWhiff, pendulumReset, pendulumTargetScreen,
    pendulum,
    pressFx, hitFx, missFx, ghostFx, echoFx, pulseFx, burstFx, vibeFx, motionEvent,
    planetDrop, seculo, eclipse, sayno,
    eclipseKai, eclipseSurge, eclipseReset,
    clearGhosts, layout, dispose,
    get noteSpeed() { return state.noteSpeed; },
    set noteSpeed(v) { state.noteSpeed = v; },
    get noteScale() { return Math.max(1, Math.min(1.3, state.view.ring / 1.65)); },
  };
}
