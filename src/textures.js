import * as THREE from 'three';
import { BODY_COLORS, HAIR_COLORS, OUTFIT_COLORS, EYE_COLORS, resolveColor } from './data.js';

// ---------------------------------------------------------------------------
// Canvas + texture helpers
// ---------------------------------------------------------------------------
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function canvasTexture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

const cache = new Map();
const cached = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
};

export function cssOf(hex) {
  return '#' + new THREE.Color(hex).getHexString();
}

export function mixHex(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

// ---------------------------------------------------------------------------
// Eyes
// ---------------------------------------------------------------------------
export function eyeWhiteTexture() {
  return cached('eye-white', () => {
    const c = makeCanvas(180, 200);
    const x = c.getContext('2d');
    x.clearRect(0, 0, 180, 200);
    // soft almond eye shape
    x.beginPath();
    x.moveTo(16, 120);
    x.bezierCurveTo(14, 58, 55, 24, 92, 22);
    x.bezierCurveTo(132, 22, 166, 60, 164, 118);
    x.bezierCurveTo(156, 158, 122, 174, 92, 174);
    x.bezierCurveTo(58, 174, 28, 156, 16, 120);
    x.closePath();
    const g = x.createLinearGradient(0, 20, 0, 180);
    g.addColorStop(0, '#fffdfb');
    g.addColorStop(0.62, '#fff6f6');
    g.addColorStop(1, '#f3dfe6');
    x.fillStyle = g;
    x.fill();
    x.lineWidth = 6;
    x.strokeStyle = '#4a3040';
    x.lineJoin = 'round';
    x.stroke();
    // upper lash
    x.beginPath();
    x.moveTo(20, 112);
    x.bezierCurveTo(26, 48, 62, 26, 94, 26);
    x.bezierCurveTo(130, 26, 158, 56, 162, 108);
    x.lineWidth = 12;
    x.lineCap = 'round';
    x.stroke();
    // outer lashes
    x.beginPath();
    x.moveTo(155, 48);
    x.quadraticCurveTo(171, 36, 176, 22);
    x.lineWidth = 6;
    x.stroke();
    x.beginPath();
    x.moveTo(140, 34);
    x.quadraticCurveTo(152, 22, 154, 10);
    x.stroke();
    return canvasTexture(c);
  });
}

export function irisTexture(hex) {
  return cached('iris-' + hex, () => {
    const c = makeCanvas(140, 160);
    const x = c.getContext('2d');
    x.clearRect(0, 0, 140, 160);
    const col = new THREE.Color(hex);
    const dark = '#' + col.clone().multiplyScalar(0.42).getHexString();
    const mid = '#' + col.getHexString();
    const light = '#' + col.clone().lerp(new THREE.Color(0xffffff), 0.62).getHexString();
    const g = x.createLinearGradient(0, 20, 0, 150);
    g.addColorStop(0, dark);
    g.addColorStop(0.38, mid);
    g.addColorStop(0.74, mid);
    g.addColorStop(1, light);
    x.beginPath();
    x.ellipse(70, 80, 56, 74, 0, 0, Math.PI * 2);
    x.fillStyle = g;
    x.fill();
    x.lineWidth = 7;
    x.strokeStyle = dark;
    x.stroke();
    // lower glow
    x.beginPath();
    x.ellipse(70, 118, 38, 20, 0, 0, Math.PI * 2);
    x.fillStyle = light;
    x.globalAlpha = 0.8;
    x.fill();
    x.globalAlpha = 1;
    // pupil
    x.beginPath();
    x.ellipse(70, 82, 23, 36, 0, 0, Math.PI * 2);
    x.fillStyle = '#2e1f2c';
    x.fill();
    // highlights
    x.beginPath();
    x.ellipse(51, 56, 17, 21, -0.35, 0, Math.PI * 2);
    x.fillStyle = '#ffffff';
    x.fill();
    x.beginPath();
    x.ellipse(87, 112, 8, 10, 0, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,.9)';
    x.fill();
    x.beginPath();
    x.arc(85, 58, 5, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.fill();
    return canvasTexture(c);
  });
}

export function eyeStateTexture(kind) {
  return cached('eye-state-' + kind, () => {
    const c = makeCanvas(180, 180);
    const x = c.getContext('2d');
    x.strokeStyle = '#4a3040';
    x.lineCap = 'round';
    x.lineWidth = 12;
    if (kind === 'happy') {
      x.beginPath();
      x.arc(90, 112, 52, Math.PI * 1.13, Math.PI * 1.87);
      x.stroke();
    } else if (kind === 'closed') {
      x.beginPath();
      x.arc(90, 60, 48, Math.PI * 0.16, Math.PI * 0.84);
      x.stroke();
    } else if (kind === 'x') {
      x.lineWidth = 13;
      x.beginPath();
      x.moveTo(55, 55); x.lineTo(125, 125);
      x.moveTo(125, 55); x.lineTo(55, 125);
      x.stroke();
    } else if (kind === 'spiral') {
      x.lineWidth = 8;
      x.beginPath();
      for (let i = 0; i < 70; i++) {
        const a = i * 0.32;
        const r = 4 + i * 0.9;
        const px = 90 + Math.cos(a) * r;
        const py = 90 + Math.sin(a) * r;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.stroke();
    }
    return canvasTexture(c);
  });
}

// ---------------------------------------------------------------------------
// Mouth shapes
// ---------------------------------------------------------------------------
export function mouthTexture(kind) {
  return cached('mouth-' + kind, () => {
    const c = makeCanvas(160, 120);
    const x = c.getContext('2d');
    x.clearRect(0, 0, 160, 120);
    x.strokeStyle = '#58324a';
    x.fillStyle = '#58324a';
    x.lineCap = 'round';
    x.lineJoin = 'round';
    if (kind === 'smile' || kind === 'smirk' || kind === 'sad') {
      x.lineWidth = 9;
      x.beginPath();
      if (kind === 'smile') {
        x.arc(80, 46, 42, Math.PI * 0.16, Math.PI * 0.84);
      } else if (kind === 'smirk') {
        x.arc(66, 44, 38, Math.PI * 0.2, Math.PI * 0.8);
        x.lineTo(120, 46);
      } else {
        x.arc(80, 98, 42, Math.PI * 1.16, Math.PI * 1.84);
      }
      x.stroke();
    } else if (kind === 'open') {
      x.beginPath();
      x.ellipse(80, 66, 34, 40, 0, 0, Math.PI * 2);
      x.fill();
      x.beginPath();
      x.ellipse(80, 92, 20, 16, 0, 0, Math.PI * 2);
      x.fillStyle = '#f08aa5';
      x.fill();
    } else if (kind === 'grin') {
      x.beginPath();
      x.moveTo(32, 48);
      x.quadraticCurveTo(80, 120, 128, 48);
      x.quadraticCurveTo(80, 70, 32, 48);
      x.closePath();
      x.fill();
      x.beginPath();
      x.ellipse(80, 84, 22, 13, 0, 0, Math.PI * 2);
      x.fillStyle = '#f08aa5';
      x.fill();
      x.fillStyle = '#fffaf4';
      x.beginPath();
      x.moveTo(48, 52); x.lineTo(60, 70); x.lineTo(66, 53); x.closePath(); x.fill();
      x.beginPath();
      x.moveTo(112, 52); x.lineTo(100, 70); x.lineTo(94, 53); x.closePath(); x.fill();
    } else if (kind === 'o') {
      x.beginPath();
      x.ellipse(80, 66, 21, 27, 0, 0, Math.PI * 2);
      x.fill();
      x.beginPath();
      x.ellipse(80, 78, 11, 10, 0, 0, Math.PI * 2);
      x.fillStyle = '#f08aa5';
      x.fill();
    } else if (kind === 'cat') {
      x.lineWidth = 8;
      x.beginPath();
      x.moveTo(40, 52);
      x.quadraticCurveTo(58, 82, 80, 54);
      x.quadraticCurveTo(102, 82, 120, 52);
      x.stroke();
    } else if (kind === 'small') {
      x.beginPath();
      x.arc(80, 62, 20, Math.PI * 0.12, Math.PI * 0.88);
      x.lineWidth = 8;
      x.stroke();
    }
    return canvasTexture(c);
  });
}

export function blushTexture() {
  return cached('blush', () => {
    const c = makeCanvas(200, 120);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 200, 0);
    g.addColorStop(0, 'rgba(255,120,150,0)');
    g.addColorStop(0.35, 'rgba(255,120,150,.55)');
    g.addColorStop(0.65, 'rgba(255,120,150,.55)');
    g.addColorStop(1, 'rgba(255,120,150,0)');
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(100, 60, 96, 42, 0, 0, Math.PI * 2);
    x.fill();
    return canvasTexture(c);
  });
}

// ---------------------------------------------------------------------------
// FX sprites
// ---------------------------------------------------------------------------
export function glowTexture(hex = 0xffffff) {
  return cached('glow-' + hex, () => {
    const c = makeCanvas(128, 128);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    const col = new THREE.Color(hex);
    const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
    g.addColorStop(0, `rgba(255,255,255,.95)`);
    g.addColorStop(0.18, `rgba(${rgb},.75)`);
    g.addColorStop(0.55, `rgba(${rgb},.22)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return canvasTexture(c);
  });
}

export function sparkTexture(hex = 0xffffff, star = false) {
  return cached('spark-' + hex + (star ? '-star' : ''), () => {
    const c = makeCanvas(128, 128);
    const x = c.getContext('2d');
    const col = new THREE.Color(hex);
    const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
    x.translate(64, 64);
    if (star) {
      x.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 58 : 24;
        x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      x.closePath();
    } else {
      x.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        x.quadraticCurveTo(Math.cos(a + 0.5) * 12, Math.sin(a + 0.5) * 12, Math.cos(a) * 62, Math.sin(a) * 62);
        x.quadraticCurveTo(Math.cos(a + 2.6) * 12, Math.sin(a + 2.6) * 12, 0, 0);
      }
    }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, `rgba(${rgb},1)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fill();
    x.shadowColor = `rgba(${rgb},1)`;
    x.shadowBlur = 18;
    x.fill();
    return canvasTexture(c);
  });
}

export function petalTexture(hex = 0xffa8c4) {
  return cached('petal-' + hex, () => {
    const c = makeCanvas(64, 64);
    const x = c.getContext('2d');
    const col = new THREE.Color(hex);
    const light = '#' + col.clone().lerp(new THREE.Color(0xffffff), 0.5).getHexString();
    const dark = '#' + col.clone().multiplyScalar(0.85).getHexString();
    const g = x.createLinearGradient(0, 8, 0, 56);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    x.beginPath();
    x.moveTo(32, 6);
    x.bezierCurveTo(56, 16, 58, 42, 32, 58);
    x.bezierCurveTo(6, 42, 8, 16, 32, 6);
    x.closePath();
    x.fillStyle = g;
    x.fill();
    x.beginPath();
    x.moveTo(32, 16);
    x.quadraticCurveTo(38, 34, 32, 50);
    x.strokeStyle = 'rgba(255,255,255,.5)';
    x.lineWidth = 2;
    x.stroke();
    return canvasTexture(c);
  });
}

export function softDiscTexture() {
  return cached('soft-disc', () => {
    const c = makeCanvas(128, 128);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(40,30,50,.5)');
    g.addColorStop(0.55, 'rgba(40,30,50,.22)');
    g.addColorStop(1, 'rgba(40,30,50,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return canvasTexture(c);
  });
}

// ---------------------------------------------------------------------------
// Environment textures
// ---------------------------------------------------------------------------
export function grassTexture() {
  return cached('grass', () => {
    const size = 1024;
    const c = makeCanvas(size, size);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#a8d98b');
    g.addColorStop(0.35, '#93cd7c');
    g.addColorStop(0.7, '#87c673');
    g.addColorStop(1, '#9bd382');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    // soft meadow patches
    for (let i = 0; i < 90; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = 20 + Math.random() * 130;
      const rg = x.createRadialGradient(px, py, 0, px, py, r);
      const tone = Math.random() > 0.5 ? '132,196,108' : '171,222,143';
      rg.addColorStop(0, `rgba(${tone},.22)`);
      rg.addColorStop(1, `rgba(${tone},0)`);
      x.fillStyle = rg;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // grass flecks
    for (let i = 0; i < 5200; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const h = 3 + Math.random() * 9;
      x.strokeStyle = Math.random() > 0.45 ? 'rgba(88,152,79,.5)' : 'rgba(190,231,153,.6)';
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + (Math.random() - 0.5) * 5, py - h);
      x.stroke();
    }
    // tiny flowers
    for (let i = 0; i < 320; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = 1.4 + Math.random() * 2.2;
      x.fillStyle = ['rgba(255,244,214,.95)', 'rgba(255,187,211,.9)', 'rgba(255,228,130,.9)', 'rgba(214,191,255,.85)'][Math.floor(Math.random() * 4)];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        x.beginPath();
        x.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, r * 0.85, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(255,205,90,.95)';
      x.beginPath();
      x.arc(px, py, r * 0.55, 0, Math.PI * 2);
      x.fill();
    }
    // subtle vignette to focus the arena
    const vg = x.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
    vg.addColorStop(0, 'rgba(80,140,72,0)');
    vg.addColorStop(1, 'rgba(74,128,66,.26)');
    x.fillStyle = vg;
    x.fillRect(0, 0, size, size);
    const t = canvasTexture(c);
    t.anisotropy = 8;
    return t;
  });
}

export function sandTexture() {
  return cached('sand', () => {
    const size = 1024;
    const c = makeCanvas(size, size);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#ffe7b8');
    g.addColorStop(0.34, '#ffdc9e');
    g.addColorStop(0.68, '#f8d395');
    g.addColorStop(1, '#ffe6b4');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    // wind ripples
    x.lineWidth = 2;
    for (let i = 0; i < 120; i++) {
      const y = Math.random() * size;
      x.strokeStyle = `rgba(${Math.random() > 0.5 ? '255,247,218' : '206,164,102'},${0.08 + Math.random() * 0.12})`;
      x.beginPath();
      for (let px = 0; px <= size; px += 28) {
        const py = y + Math.sin(px * 0.018 + i) * 9 + Math.sin(px * 0.05 + i * 2) * 3;
        if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.stroke();
    }
    // grains and tiny shells
    for (let i = 0; i < 5200; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = 1 + Math.random() * 2.4;
      x.fillStyle = `rgba(${Math.random() > 0.45 ? '255,250,232' : '190,146,92'},${0.18 + Math.random() * 0.35})`;
      x.beginPath();
      x.arc(px, py, r, 0, Math.PI * 2);
      x.fill();
    }
    for (let i = 0; i < 22; i++) {
      const px = 40 + Math.random() * (size - 80);
      const py = 40 + Math.random() * (size - 80);
      const rr = 5 + Math.random() * 6;
      x.strokeStyle = 'rgba(255,250,238,.6)';
      x.lineWidth = 2.4;
      x.beginPath();
      x.arc(px, py, rr, Math.PI * 1.05, Math.PI * 1.95);
      x.stroke();
      x.beginPath();
      x.moveTo(px - rr, py);
      x.lineTo(px + rr, py);
      x.stroke();
    }
    return canvasTexture(c, true);
  });
}

export function caveTexture() {
  return cached('cave', () => {
    const size = 1024;
    const c = makeCanvas(size, size);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#2a2140');
    g.addColorStop(0.42, '#221a35');
    g.addColorStop(0.72, '#1b152b');
    g.addColorStop(1, '#2b203f');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    // cracked basalt plates
    x.strokeStyle = 'rgba(10,7,18,.7)';
    for (let i = 0; i < 70; i++) {
      x.lineWidth = 1 + Math.random() * 4;
      x.beginPath();
      let px = Math.random() * size;
      let py = Math.random() * size;
      x.moveTo(px, py);
      for (let j = 0; j < 5; j++) {
        px += (Math.random() - 0.5) * 120;
        py += (Math.random() - 0.5) * 120;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    // crystal dust + faint mineral veins
    for (let i = 0; i < 30; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const rr = 22 + Math.random() * 90;
      const rg = x.createRadialGradient(px, py, 0, px, py, rr);
      const tone = Math.random() > 0.5 ? '150,105,255' : '80,205,230';
      rg.addColorStop(0, `rgba(${tone},.16)`);
      rg.addColorStop(1, `rgba(${tone},0)`);
      x.fillStyle = rg;
      x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    for (let i = 0; i < 1700; i++) {
      x.fillStyle = `rgba(${Math.random() > 0.4 ? '190,170,255' : '120,230,240'},${0.05 + Math.random() * 0.22})`;
      x.beginPath();
      x.arc(Math.random() * size, Math.random() * size, 0.8 + Math.random() * 2.2, 0, Math.PI * 2);
      x.fill();
    }
    return canvasTexture(c, true);
  });
}

export function pathTexture() {
  return cached('path', () => {
    const c = makeCanvas(256, 256);
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 256);
    const g = x.createRadialGradient(128, 128, 20, 128, 128, 126);
    g.addColorStop(0, 'rgba(226,203,164,.92)');
    g.addColorStop(0.62, 'rgba(222,197,156,.8)');
    g.addColorStop(0.86, 'rgba(216,190,148,.35)');
    g.addColorStop(1, 'rgba(216,190,148,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(128, 128, 126, 0, Math.PI * 2);
    x.fill();
    for (let i = 0; i < 280; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 110;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      x.fillStyle = `rgba(${Math.random() > 0.5 ? '160,132,96' : '246,227,191'},${0.15 + Math.random() * 0.3})`;
      x.beginPath();
      x.arc(px, py, 1 + Math.random() * 2.5, 0, Math.PI * 2);
      x.fill();
    }
    return canvasTexture(c);
  });
}

export function paperTexture(hex = 0xfff6ea) {
  return cached('paper-' + hex, () => {
    const c = makeCanvas(128, 128);
    const x = c.getContext('2d');
    x.fillStyle = cssOf(hex);
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      x.fillStyle = `rgba(120,90,70,${Math.random() * 0.05})`;
      x.fillRect(Math.random() * 128, Math.random() * 128, 1.6, 1.6);
    }
    return canvasTexture(c);
  });
}

export function bannerTexture(text, bg = '#e75d68', fg = '#fff6ea') {
  return cached('banner-' + text + bg, () => {
    const c = makeCanvas(128, 512);
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, 128, 512);
    x.fillStyle = fg;
    x.font = '900 62px Fredoka, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const chars = text.split('');
    chars.forEach((ch, i) => {
      x.fillText(ch, 64, 80 + i * 76);
    });
    x.strokeStyle = 'rgba(255,255,255,.5)';
    x.lineWidth = 6;
    x.strokeRect(10, 10, 108, 492);
    return canvasTexture(c);
  });
}

// ---------------------------------------------------------------------------
// 2D portrait for HUD / cards / title
// ---------------------------------------------------------------------------
export function drawPortrait(canvas, config, size = 320) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = size;
  canvas.width = W * dpr;
  canvas.height = W * dpr;
  const x = canvas.getContext('2d');
  x.scale(dpr, dpr);
  x.clearRect(0, 0, W, W);

  const bodyC = resolveColor(BODY_COLORS, config.body);
  const hairC = resolveColor(HAIR_COLORS, config.hair);
  const outfitC = resolveColor(OUTFIT_COLORS, config.outfitColor);
  const eyeC = resolveColor(EYE_COLORS, config.eye);
  const line = '#4a3040';
  const cx = W / 2;
  const cy = W * 0.53;
  const r = W * 0.29;

  // background
  const bg = x.createRadialGradient(cx, cy - r * 0.4, 10, cx, cy, W * 0.62);
  bg.addColorStop(0, '#fff8f2');
  bg.addColorStop(0.6, '#ffe6ef');
  bg.addColorStop(1, '#e8d9f5');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, W);
  // sakura dots
  for (let i = 0; i < 16; i++) {
    const px = Math.random() * W;
    const py = Math.random() * W;
    const s = 2 + Math.random() * 4;
    x.fillStyle = `rgba(255,143,180,${0.15 + Math.random() * 0.2})`;
    x.beginPath();
    x.arc(px, py, s, 0, Math.PI * 2);
    x.fill();
  }

  const hexCss = (h) => cssOf(h);
  const shade = (h, k) => cssOf(new THREE.Color(h).multiplyScalar(k));

  // body
  x.beginPath();
  x.ellipse(cx, cy + r * 1.85, r * 0.72, r * 0.62, 0, Math.PI, 0);
  x.fillStyle = hexCss(bodyC);
  x.strokeStyle = line;
  x.lineWidth = W * 0.025;
  x.fill();
  x.stroke();
  // outfit collar / hint
  if (config.outfit !== 'default') {
    x.beginPath();
    x.ellipse(cx, cy + r * 1.5, r * 0.56, r * 0.4, 0, 0, Math.PI * 2);
    x.fillStyle = hexCss(outfitC);
    x.fill();
    x.stroke();
  }

  const headCircle = (radius, fill, stroke = line) => {
    x.beginPath();
    x.arc(cx, cy, radius, 0, Math.PI * 2);
    x.fillStyle = fill;
    x.fill();
    if (stroke) {
      x.strokeStyle = stroke;
      x.lineWidth = W * 0.026;
      x.stroke();
    }
  };

  // ears behind head
  const earPaint = (fill, inner) => {
    x.strokeStyle = line;
    x.lineWidth = W * 0.026;
    x.fillStyle = fill;
    if (config.ear === 'bunny') {
      for (const s of [-1, 1]) {
        x.save();
        x.translate(cx + s * r * 0.46, cy - r * 0.86);
        x.rotate(s * 0.18);
        x.beginPath();
        x.ellipse(0, 0, r * 0.17, r * 0.52, 0, 0, Math.PI * 2);
        x.fill(); x.stroke();
        x.fillStyle = inner;
        x.beginPath();
        x.ellipse(0, 0, r * 0.08, r * 0.38, 0, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = fill;
        x.restore();
      }
    } else if (config.ear === 'cat' || config.ear === 'fox') {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.5, cy - r * 0.72);
        x.lineTo(cx + s * r * 0.78, cy - r * 1.22);
        x.lineTo(cx + s * r * 0.9, cy - r * 0.58);
        x.closePath();
        x.fill(); x.stroke();
      }
    } else if (config.ear === 'dog') {
      for (const s of [-1, 1]) {
        x.save();
        x.translate(cx + s * r * 0.86, cy - r * 0.32);
        x.rotate(s * 0.55);
        x.beginPath();
        x.ellipse(0, 0, r * 0.2, r * 0.46, 0, 0, Math.PI * 2);
        x.fill(); x.stroke();
        x.restore();
      }
    } else if (config.ear === 'bear') {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.arc(cx + s * r * 0.72, cy - r * 0.8, r * 0.25, 0, Math.PI * 2);
        x.fill(); x.stroke();
      }
    } else if (config.ear === 'mouse') {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.arc(cx + s * r * 0.78, cy - r * 0.72, r * 0.34, 0, Math.PI * 2);
        x.fill(); x.stroke();
        x.fillStyle = inner;
        x.beginPath();
        x.arc(cx + s * r * 0.78, cy - r * 0.72, r * 0.2, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = fill;
      }
    } else if (config.ear === 'horns') {
      x.fillStyle = '#f3d9b0';
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.5, cy - r * 0.8);
        x.quadraticCurveTo(cx + s * r * 0.9, cy - r * 1.28, cx + s * r * 0.72, cy - r * 1.34);
        x.quadraticCurveTo(cx + s * r * 0.66, cy - r * 1.02, cx + s * r * 0.36, cy - r * 0.82);
        x.closePath();
        x.fill(); x.stroke();
      }
    } else if (config.ear === 'elf') {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.9, cy);
        x.lineTo(cx + s * r * 1.4, cy - r * 0.3);
        x.lineTo(cx + s * r * 0.92, cy + r * 0.24);
        x.closePath();
        x.fill(); x.stroke();
      }
    }
  };
  earPaint(hexCss(bodyC), 'rgba(255,150,180,.6)');

  // head
  headCircle(r, hexCss(bodyC));

  // hair cap
  x.save();
  x.beginPath();
  x.arc(cx, cy, r * 1.02, Math.PI * 1.06, Math.PI * 1.94);
  x.lineTo(cx + r * 0.75, cy - r * 0.14);
  x.quadraticCurveTo(cx, cy - r * 0.5, cx - r * 0.75, cy - r * 0.14);
  x.closePath();
  x.fillStyle = hexCss(hairC);
  x.fill();
  x.strokeStyle = line;
  x.lineWidth = W * 0.026;
  x.stroke();
  // bangs
  x.beginPath();
  x.moveTo(cx - r * 0.86, cy - r * 0.4);
  x.quadraticCurveTo(cx - r * 0.5, cy - r * 0.06, cx - r * 0.24, cy - r * 0.48);
  x.quadraticCurveTo(cx, cy - r * 0.1, cx + r * 0.24, cy - r * 0.5);
  x.quadraticCurveTo(cx + r * 0.52, cy - r * 0.1, cx + r * 0.86, cy - r * 0.42);
  x.quadraticCurveTo(cx + r * 0.9, cy - r * 0.72, cx + r * 0.66, cy - r * 0.82);
  x.quadraticCurveTo(cx, cy - r * 1.16, cx - r * 0.62, cy - r * 0.82);
  x.closePath();
  x.fillStyle = hexCss(hairC);
  x.fill(); x.stroke();
  // side strands
  x.beginPath();
  x.moveTo(cx - r * 0.94, cy - r * 0.1);
  x.quadraticCurveTo(cx - r * 1.06, cy + r * 0.52, cx - r * 0.78, cy + r * 0.74);
  x.quadraticCurveTo(cx - r * 0.82, cy + r * 0.2, cx - r * 0.6, cy - r * 0.02);
  x.closePath();
  x.fillStyle = hexCss(hairC);
  x.fill(); x.stroke();
  x.beginPath();
  x.moveTo(cx + r * 0.94, cy - r * 0.1);
  x.quadraticCurveTo(cx + r * 1.06, cy + r * 0.52, cx + r * 0.78, cy + r * 0.74);
  x.quadraticCurveTo(cx + r * 0.82, cy + r * 0.2, cx + r * 0.6, cy - r * 0.02);
  x.closePath();
  x.fillStyle = hexCss(hairC);
  x.fill(); x.stroke();
  if (config.hairStyle === 'twintails' || config.hairStyle === 'long') {
    for (const s of [-1, 1]) {
      x.beginPath();
      x.ellipse(cx + s * r * 1.02, cy + r * 0.34, r * 0.22, r * 0.6, s * 0.15, 0, Math.PI * 2);
      x.fillStyle = hexCss(hairC);
      x.fill(); x.stroke();
    }
  }
  x.restore();

  // eyes
  const ex = r * 0.42;
  const ey = cy + r * 0.12;
  for (const s of [-1, 1]) {
    x.save();
    x.translate(cx + s * ex, ey);
    // sclera
    x.beginPath();
    x.ellipse(0, 0, r * 0.24, r * 0.3, 0, 0, Math.PI * 2);
    x.fillStyle = '#fffdfb';
    x.fill();
    x.strokeStyle = line;
    x.lineWidth = W * 0.022;
    x.stroke();
    // iris
    const irisR = r * 0.17;
    const ig = x.createLinearGradient(0, -irisR, 0, irisR);
    ig.addColorStop(0, shade(eyeC, 0.6));
    ig.addColorStop(1, cssOf(new THREE.Color(eyeC).lerp(new THREE.Color(0xffffff), 0.5)));
    x.beginPath();
    x.ellipse(0, r * 0.02, irisR, irisR * 1.24, 0, 0, Math.PI * 2);
    x.fillStyle = ig;
    x.fill();
    x.beginPath();
    x.ellipse(0, r * 0.03, irisR * 0.5, irisR * 0.72, 0, 0, Math.PI * 2);
    x.fillStyle = '#2e1f2c';
    x.fill();
    x.beginPath();
    x.arc(-irisR * 0.32, -irisR * 0.45, irisR * 0.3, 0, Math.PI * 2);
    x.fillStyle = '#fff';
    x.fill();
    x.beginPath();
    x.arc(irisR * 0.36, irisR * 0.5, irisR * 0.13, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,.9)';
    x.fill();
    // lash
    x.beginPath();
    x.arc(0, 0, r * 0.27, Math.PI * 1.08, Math.PI * 1.9);
    x.lineWidth = W * 0.02;
    x.strokeStyle = line;
    x.stroke();
    x.restore();
  }

  // blush
  x.fillStyle = 'rgba(255,125,158,.35)';
  for (const s of [-1, 1]) {
    x.beginPath();
    x.ellipse(cx + s * r * 0.67, cy + r * 0.36, r * 0.18, r * 0.09, 0, 0, Math.PI * 2);
    x.fill();
  }
  // mouth
  x.beginPath();
  x.arc(cx, cy + r * 0.36, r * 0.13, Math.PI * 0.15, Math.PI * 0.85);
  x.strokeStyle = line;
  x.lineWidth = W * 0.02;
  x.lineCap = 'round';
  x.stroke();

  // face accessories
  if (config.face === 'glasses' || config.face === 'shades' || config.face === 'monocle') {
    x.strokeStyle = config.face === 'shades' ? '#2c2438' : '#5a4258';
    x.lineWidth = W * 0.018;
    if (config.face === 'monocle') {
      x.beginPath();
      x.arc(cx + ex, ey, r * 0.32, 0, Math.PI * 2);
      x.strokeStyle = '#c9a34c';
      x.lineWidth = W * 0.02;
      x.stroke();
    } else {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.ellipse(cx + s * ex, ey, r * 0.3, r * 0.3, 0, 0, Math.PI * 2);
        if (config.face === 'shades') {
          x.fillStyle = 'rgba(40,34,54,.88)';
          x.fill();
        }
        x.stroke();
      }
      x.beginPath();
      x.moveTo(cx - ex + r * 0.28, ey);
      x.lineTo(cx + ex - r * 0.28, ey);
      x.stroke();
    }
  }
  if (config.face === 'eyepatch') {
    x.fillStyle = '#3d3149';
    x.beginPath();
    x.arc(cx - ex, ey, r * 0.3, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#3d3149';
    x.lineWidth = W * 0.016;
    x.beginPath();
    x.moveTo(cx - ex - r * 0.3, ey - r * 0.2);
    x.lineTo(cx - r * 0.98, cy - r * 0.4);
    x.moveTo(cx - ex + r * 0.3, ey - r * 0.2);
    x.lineTo(cx + r * 0.98, cy - r * 0.4);
    x.stroke();
  }
  if (config.face === 'mustache') {
    x.fillStyle = line;
    x.beginPath();
    x.ellipse(cx - r * 0.13, cy + r * 0.5, r * 0.18, r * 0.07, -0.2, 0, Math.PI * 2);
    x.ellipse(cx + r * 0.13, cy + r * 0.5, r * 0.18, r * 0.07, 0.2, 0, Math.PI * 2);
    x.fill();
  }
  if (config.face === 'whiskers' || config.ear === 'cat' || config.ear === 'fox') {
    x.strokeStyle = 'rgba(90,60,80,.5)';
    x.lineWidth = W * 0.008;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        x.beginPath();
        x.moveTo(cx + s * r * 0.4, cy + r * 0.3 + i * r * 0.1);
        x.lineTo(cx + s * r * 0.9, cy + r * 0.22 + i * r * 0.12);
        x.stroke();
      }
    }
  }
  if (config.face === 'foxmask') {
    x.save();
    x.translate(cx + r * 0.86, cy - r * 0.5);
    x.rotate(0.35);
    x.fillStyle = '#fffaf4';
    x.strokeStyle = '#c94f5c';
    x.lineWidth = W * 0.012;
    x.beginPath();
    x.ellipse(0, 0, r * 0.25, r * 0.32, 0, 0, Math.PI * 2);
    x.fill(); x.stroke();
    x.fillStyle = '#c94f5c';
    x.beginPath();
    x.moveTo(-r * 0.18, -r * 0.2); x.lineTo(-r * 0.28, -r * 0.46); x.lineTo(-r * 0.04, -r * 0.26); x.closePath(); x.fill();
    x.beginPath();
    x.moveTo(r * 0.18, -r * 0.2); x.lineTo(r * 0.28, -r * 0.46); x.lineTo(r * 0.04, -r * 0.26); x.closePath(); x.fill();
    x.restore();
  }

  // headwear
  if (config.headwear === 'halo') {
    x.strokeStyle = '#f5c94c';
    x.lineWidth = W * 0.024;
    x.beginPath();
    x.ellipse(cx, cy - r * 1.32, r * 0.46, r * 0.13, 0, 0, Math.PI * 2);
    x.stroke();
  } else if (config.headwear === 'crown') {
    x.fillStyle = '#f5c94c';
    x.strokeStyle = line;
    x.lineWidth = W * 0.018;
    x.beginPath();
    x.moveTo(cx - r * 0.52, cy - r * 0.86);
    x.lineTo(cx - r * 0.52, cy - r * 1.16);
    x.lineTo(cx - r * 0.26, cy - r * 0.96);
    x.lineTo(cx, cy - r * 1.28);
    x.lineTo(cx + r * 0.26, cy - r * 0.96);
    x.lineTo(cx + r * 0.52, cy - r * 1.16);
    x.lineTo(cx + r * 0.52, cy - r * 0.86);
    x.closePath();
    x.fill(); x.stroke();
  } else if (config.headwear === 'wizard') {
    x.fillStyle = '#5d6bb5';
    x.strokeStyle = line;
    x.lineWidth = W * 0.022;
    x.beginPath();
    x.moveTo(cx - r * 0.8, cy - r * 0.72);
    x.quadraticCurveTo(cx, cy - r * 0.95, cx + r * 0.8, cy - r * 0.72);
    x.quadraticCurveTo(cx, cy - r * 0.82, cx - r * 0.8, cy - r * 0.72);
    x.fill(); x.stroke();
    x.beginPath();
    x.moveTo(cx - r * 0.55, cy - r * 0.82);
    x.lineTo(cx + r * 0.2, cy - r * 1.75);
    x.quadraticCurveTo(cx + r * 0.45, cy - r * 1.2, cx + r * 0.55, cy - r * 0.82);
    x.closePath();
    x.fill(); x.stroke();
    x.fillStyle = '#f5c94c';
    x.beginPath();
    x.arc(cx + r * 0.2, cy - r * 1.3, r * 0.1, 0, Math.PI * 2);
    x.fill();
  } else if (config.headwear === 'samurai') {
    x.fillStyle = '#d8b985';
    x.strokeStyle = line;
    x.lineWidth = W * 0.02;
    x.beginPath();
    x.moveTo(cx - r * 1.12, cy - r * 0.68);
    x.quadraticCurveTo(cx, cy - r * 1.4, cx + r * 1.12, cy - r * 0.68);
    x.quadraticCurveTo(cx, cy - r * 1.02, cx - r * 1.12, cy - r * 0.68);
    x.fill(); x.stroke();
  } else if (config.headwear === 'headband') {
    x.fillStyle = '#f5f0ff';
    x.fillRect(cx - r * 0.92, cy - r * 0.65, r * 1.84, r * 0.18);
    x.fillStyle = '#e75d68';
    x.beginPath();
    x.moveTo(cx + r * 0.8, cy - r * 0.6);
    x.lineTo(cx + r * 1.3, cy - r * 0.45);
    x.lineTo(cx + r * 1.1, cy - r * 0.2);
    x.closePath();
    x.fill();
  } else if (config.headwear === 'flower') {
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      x.fillStyle = '#ff9cbd';
      x.beginPath();
      x.arc(cx + r * 0.8 + Math.cos(a) * r * 0.12, cy - r * 0.62 + Math.sin(a) * r * 0.12, r * 0.1, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#ffe38a';
    x.beginPath();
    x.arc(cx + r * 0.8, cy - r * 0.62, r * 0.07, 0, Math.PI * 2);
    x.fill();
  } else if (config.headwear === 'beanie') {
    x.fillStyle = cssOf(outfitC);
    x.strokeStyle = line;
    x.lineWidth = W * 0.022;
    x.beginPath();
    x.arc(cx, cy - r * 0.15, r * 0.92, Math.PI * 1.05, Math.PI * 1.95);
    x.closePath();
    x.fill(); x.stroke();
    x.beginPath();
    x.arc(cx, cy - r * 1.05, r * 0.13, 0, Math.PI * 2);
    x.fillStyle = '#fff6ea';
    x.fill(); x.stroke();
  } else if (config.headwear === 'strawhat') {
    x.fillStyle = '#efd49a';
    x.strokeStyle = line;
    x.lineWidth = W * 0.022;
    x.beginPath();
    x.ellipse(cx, cy - r * 0.78, r * 1.22, r * 0.24, 0, 0, Math.PI * 2);
    x.fill(); x.stroke();
    x.beginPath();
    x.ellipse(cx, cy - r * 0.94, r * 0.62, r * 0.32, 0, Math.PI, Math.PI * 2);
    x.fill(); x.stroke();
    x.strokeStyle = '#d95e79';
    x.lineWidth = W * 0.035;
    x.beginPath();
    x.ellipse(cx, cy - r * 0.86, r * 0.62, r * 0.18, 0, 0, Math.PI);
    x.stroke();
  } else if (config.headwear === 'ribbonbow') {
    const bowX = cx + r * 0.62;
    const bowY = cy - r * 0.88;
    x.fillStyle = '#ff7fa8';
    x.strokeStyle = line;
    x.lineWidth = W * 0.022;
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(bowX, bowY);
      x.quadraticCurveTo(bowX + s * r * 0.42, bowY - r * 0.3, bowX + s * r * 0.5, bowY + r * 0.02);
      x.quadraticCurveTo(bowX + s * r * 0.42, bowY + r * 0.22, bowX, bowY);
      x.closePath();
      x.fill(); x.stroke();
    }
    x.beginPath();
    x.arc(bowX, bowY, r * 0.12, 0, Math.PI * 2);
    x.fillStyle = '#ffd0df';
    x.fill(); x.stroke();
  }

  // frame
  x.strokeStyle = 'rgba(74,48,64,.25)';
  x.lineWidth = W * 0.02;
  x.strokeRect(W * 0.02, W * 0.02, W * 0.96, W * 0.96);
}
