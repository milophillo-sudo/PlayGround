import * as THREE from 'three';
import { createWorld, disposeWorld } from './world.js';
import { Game } from './game.js';
import { Toon } from './toon.js';
import { drawPortrait } from './textures.js';
import { audio } from './audio.js';
import {
  BODY_COLORS, HAIR_COLORS, EYE_COLORS, OUTFIT_COLORS,
  HAIR_STYLES, EAR_OPTIONS, HEADWEAR_OPTIONS, BACK_OPTIONS,
  FACE_OPTIONS, OUTFIT_OPTIONS, PERSONALITIES, POWERS, ARENAS,
  THEME_SETS,
  NAMES, STORAGE_KEY, defaultConfig, randomConfig, resolveEntry, getPower,
} from './data.js';

// ---------------------------------------------------------------------------
// tiny helpers
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clone = (v) => JSON.parse(JSON.stringify(v));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const isTouch = (navigator.maxTouchPoints || 0) > 0 || matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

// ---------------------------------------------------------------------------
// persistent state
// ---------------------------------------------------------------------------
function freshState() {
  return {
    p1: defaultConfig(0),
    p2: defaultConfig(1),
    mode: 'solo',
    difficulty: 'normal',
    arena: 'sakura',
    tab: 'body',
  };
}

function loadState() {
  const base = freshState();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw) return base;
    return {
      p1: { ...base.p1, ...(raw.p1 || {}) },
      p2: { ...base.p2, ...(raw.p2 || {}) },
      mode: raw.mode === '2p' ? '2p' : 'solo',
      difficulty: ['easy', 'normal', 'hard'].includes(raw.difficulty) ? raw.difficulty : 'normal',
      arena: ARENAS.some((a) => a.id === raw.arena) ? raw.arena : 'sakura',
      tab: raw.tab || 'body',
    };
  } catch {
    return base;
  }
}

const state = loadState();
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* storage may be unavailable */ }
}

const cfgFor = (slot) => (slot === 0 ? state.p1 : state.p2);

// ---------------------------------------------------------------------------
// three.js shell
// ---------------------------------------------------------------------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

let world = createWorld(state.arena);
let scene = world.scene;
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 320);

// ---------------------------------------------------------------------------
// camera staging
// ---------------------------------------------------------------------------
const camPosition = new THREE.Vector3(7.2, 5.7, 17.8);
const camTarget = new THREE.Vector3(7.2, 2.3, 7.6);
const camGoalPos = new THREE.Vector3();
const camGoalTarget = new THREE.Vector3();
let shakeAmount = 0;
let appMode = 'title'; // title | setup | customize | battle | results
let elapsed = 0;

function cameraGoals(dt) {
  if (appMode === 'battle' || appMode === 'results') {
    const fighters = game.fighters;
    if (fighters.length === 2) {
      const a = fighters[0].pos;
      const b = fighters[1].pos;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.z = clamp(mid.z, -16, 17);
      const sep = a.distanceTo(b);
      const introZoom = game.state === 'intro' ? 1 + clamp(game.introT, 0, 3.5) * 0.045 : 1;
      if (camera.aspect < 0.82) {
        // Portrait phones: lift the camera high so the foreground trees never
        // hide the fight, and widen just enough to keep both toons framed.
        const back = (22.0 + clamp(sep, 0, 20) * 0.55) * introZoom;
        const height = 26.0 + clamp(sep, 0, 20) * 0.80;
        camGoalPos.set(mid.x, height, mid.z + back);
        camGoalTarget.set(mid.x, 0.9, mid.z + 1.0);
        return;
      }
      const aspectPad = Math.max(1, Math.min(4, 1.42 / Math.max(0.42, camera.aspect)));
      const back = (13.0 + clamp(sep, 0, 18) * 0.36) * introZoom * aspectPad;
      const height = 7.6 + clamp(sep, 0, 18) * 0.08;
      camGoalPos.set(mid.x, height, mid.z + back);
      camGoalTarget.set(mid.x, mid.y + 1.6, mid.z + 1.2);
      return;
    }
  }
  if (appMode === 'customize') {
    if (camera.aspect < 0.82) {
      camGoalPos.set(-9.0, 4.4, 18.8);
      camGoalTarget.set(-9.0, 0.35, 9.4);
    } else {
      camGoalPos.set(-9.0, 5.2, 18.2);
      camGoalTarget.set(-9.0, 2.05, 9.2);
    }
    return;
  }
  if (appMode === 'setup') {
    camGoalPos.set(7.3, 5.55, 17.4);
    camGoalTarget.set(7.3, 2.35, 7.4);
    return;
  }
  // title — a gentle drift
  camGoalPos.set(7.2 + Math.sin(elapsed * 0.12) * 0.75, 5.65, 17.8);
  camGoalTarget.set(7.2 + Math.sin(elapsed * 0.09) * 0.28, 2.35, 7.5);
}

function updateCamera(dt) {
  cameraGoals(dt);
  const posK = 1 - Math.exp(-3.2 * dt);
  const lookK = 1 - Math.exp(-4.4 * dt);
  camPosition.lerp(camGoalPos, posK);
  camTarget.lerp(camGoalTarget, lookK);
  camera.position.copy(camPosition);
  if (shakeAmount > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shakeAmount * 0.65;
    camera.position.y += (Math.random() - 0.5) * shakeAmount * 0.5;
    camera.position.z += (Math.random() - 0.5) * shakeAmount * 0.35;
    shakeAmount *= Math.exp(-7 * dt);
  } else {
    shakeAmount = 0;
  }
  camera.lookAt(camTarget);
}

// keep a stable camera aspect on resize
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  updateRotateHint();
  if (showcase.length) layoutShowcase();
}

function updateRotateHint() {
  const hint = $('rotate-hint');
  if (!hint) return;
  const portrait = window.innerHeight > window.innerWidth * 1.08;
  hint.classList.toggle('hidden', !(isTouch && portrait && appMode === 'battle'));
}

// ---------------------------------------------------------------------------
// showcase characters (title / setup / customize)
// ---------------------------------------------------------------------------
let showcase = [];
let showcaseMode = 'title';
let previewToon = null;
let previewSpin = 0.15;
let previewDrag = null;

function disposeShowcase() {
  for (const t of showcase) {
    scene.remove(t.group);
    t.dispose();
  }
  showcase = [];
}

const SHOWCASE_BACK_SPOT = { x: 4.4, z: 7.9, rot: 0.18 };

function placeShowcase(t, i) {
  if (i === 0) {
    // On wide screens the title card covers the left half, so slide P1 into
    // the clear spotlight on the right; portrait keeps a tighter framing.
    const wide = camera.aspect > 1.35;
    t.group.position.set(wide ? 10.5 : 8.2, 0, wide ? 6.6 : 7.0);
    t.group.rotation.y = -0.16;
    return;
  }
  const spot = SHOWCASE_BACK_SPOT;
  t.group.position.set(spot.x, 0, spot.z);
  t.group.rotation.y = spot.rot;
}

function refreshShowcase() {
  disposeShowcase();
  if (appMode === 'battle' || appMode === 'results') return;
  const cfgs = [state.p1, state.p2];
  showcase = cfgs.map((cfg, i) => {
    const t = new Toon({ ...cfg }, { preview: true });
    t.setBaseMood(resolveEntry(PERSONALITIES, cfg.personality).mood);
    scene.add(t.group);
    t.group.visible = false;
    placeShowcase(t, i);
    return t;
  });
  layoutShowcase();
}

function layoutShowcase() {
  if (!showcase.length) return;
  if (appMode === 'customize') {
    showcase.forEach((t) => { t.group.visible = false; });
  } else if (appMode === 'title' || appMode === 'setup') {
    showcase.forEach((t, i) => {
      t.group.visible = i === 0;
      placeShowcase(t, i);
    });
  } else {
    showcase.forEach((t) => { t.group.visible = false; });
  }
}

function disposePreview() {
  if (previewToon) {
    scene.remove(previewToon.group);
    previewToon.dispose();
    previewToon = null;
  }
}

function rebuildPreview() {
  disposePreview();
  if (appMode !== 'customize') return;
  const cfg = cfgFor(currentSlot);
  previewToon = new Toon({ ...cfg }, { preview: true });
  previewToon.setBaseMood(resolveEntry(PERSONALITIES, cfg.personality).mood);
  previewToon.group.position.set(-9.0, 0, 9.4);
  previewToon.group.rotation.y = previewSpin;
  previewToon.group.visible = true;
  scene.add(previewToon.group);
}

function refreshCharacters() {
  refreshShowcase();
  if (appMode === 'customize') rebuildPreview();
}

// ---------------------------------------------------------------------------
// screen switching
// ---------------------------------------------------------------------------
const screens = ['screen-title', 'screen-setup', 'screen-customize', 'screen-results'];

function setScreen(name) {
  for (const id of screens) {
    const el = $(id);
    const on = id === `screen-${name}`;
    el.classList.toggle('active', on);
  }
}

function hideAllScreens() {
  for (const id of screens) $(id).classList.remove('active');
}

// ---------------------------------------------------------------------------
// UI bridge used by Game
// ---------------------------------------------------------------------------
let currentMode = state.mode;
let announceTimer = 0;
let cutinTimer = 0;
let hintTimer = 0;
let hintShownAt = 0;
const bubbles = [];
const floaters = [];

function projectToScreen(pos) {
  const v = pos.clone();
  v.project(camera);
  if (v.z > 1 || v.z < -1) return null;
  return {
    x: (v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    depth: v.z,
  };
}

function drawAllPortraits() {
  drawPortrait($('setup-canvas-1'), state.p1, 300);
  drawPortrait($('setup-canvas-2'), state.p2, 300);
  drawPortrait($('hud-canvas-1'), state.p1, 200);
  drawPortrait($('hud-canvas-2'), state.p2, 200);
}

function powerMarkup(power) {
  return `<span class="fc-power-icon">${esc(power.icon)}</span><span>${esc(power.name)}</span>`;
}

function tagMarkup(cfg) {
  const tags = [
    resolveEntry(PERSONALITIES, cfg.personality).name,
    resolveEntry(EAR_OPTIONS, cfg.ear).name,
    resolveEntry(HEADWEAR_OPTIONS, cfg.headwear).name,
    resolveEntry(OUTFIT_OPTIONS, cfg.outfit).name,
  ];
  return tags.map((t) => `<span>${esc(t)}</span>`).join('');
}

const ui = {
  setupFight(configs, mode) {
    currentMode = mode;
    const names = [configs[0].name, configs[1].name];
    const powers = [getPower(configs[0].power), getPower(configs[1].power)];
    for (let i = 0; i < 2; i++) {
      $(`hud-name-${i + 1}`).textContent = names[i].toUpperCase();
      $(`hud-power-${i + 1}`).textContent = `${powers[i].icon} ${powers[i].name}`;
      const tag = $(`hud-tag-${i + 1}`);
      tag.textContent = i === 0 ? 'P1' : mode === '2p' ? 'P2' : 'CPU';
      $('hud').classList.remove('hidden');
    }
    drawPortrait($('hud-canvas-1'), configs[0], 200);
    drawPortrait($('hud-canvas-2'), configs[1], 200);
    $('hud').querySelectorAll('.hud-wins i').forEach((el) => el.classList.remove('on'));
    $('hud-power-name').textContent = world.displayName || 'ARENA';
    $('controls-hint').querySelector('.hint-p2').style.display = mode === '2p' ? '' : 'none';
    this.setControlsHint(false);
  },

  setArena(w) {
    $('hud-power-name').textContent = w?.displayName || 'ARENA';
    document.body.dataset.arena = w?.mapId || 'sakura';
  },

  setHudVisible(v) {
    $('hud').classList.toggle('hidden', !v);
  },

  setRound(round) {
    $('hud-round').textContent = `ROUND ${round}`;
  },

  setWins(fighters) {
    for (let i = 0; i < 2; i++) {
      const marks = $(`wins-${i + 1}`).querySelectorAll('i');
      marks.forEach((m, k) => m.classList.toggle('on', k < (fighters[i]?.wins || 0)));
    }
  },

  updateHud(fighters, timer) {
    if (!fighters || fighters.length < 2) return;
    for (let i = 0; i < 2; i++) {
      const f = fighters[i];
      const hp = clamp(f.hp / f.maxHp, 0, 1) * 100;
      const sp = clamp(f.energy / 100, 0, 1) * 100;
      $(`hp-${i + 1}`).style.width = `${hp}%`;
      $(`hp-lag-${i + 1}`).style.width = `${hp}%`;
      $(`sp-${i + 1}`).style.width = `${sp}%`;
      const card = $(`hud-p${i + 1}`);
      card.classList.toggle('low', hp <= 28);
      card.classList.toggle('ready', f.energy >= 100);
      const chip = $(`status-${i + 1}`);
      let text = '';
      let cls = '';
      if (f.stun > 0) { text = 'STUNNED'; cls = 'slow'; }
      else if (f.slow > 0) { text = 'CHILLED'; cls = 'slow'; }
      else if (f.boost > 0) { text = 'BOOST'; cls = 'boost'; }
      chip.textContent = text;
      chip.className = `status-chip${text ? ' on' : ''}${cls ? ` ${cls}` : ''}`;
    }
    const secs = Math.max(0, Math.ceil(timer));
    const timerEl = $('hud-timer');
    timerEl.textContent = String(secs);
    timerEl.classList.toggle('danger', secs <= 10 && game.state === 'fight');
  },

  setControlsHint(on) {
    const hint = $('controls-hint');
    clearTimeout(hintTimer);
    if (on) {
      hint.classList.remove('faded');
      hintShownAt = performance.now();
      hintTimer = setTimeout(() => hint.classList.add('faded'), 6500);
    } else {
      hint.classList.add('faded');
    }
  },

  announce(main, sub = '', duration = 1.2, kind = '', color = '') {
    const el = $('announce');
    el.querySelector('.ann-main').textContent = main;
    el.querySelector('.ann-sub').textContent = sub;
    el.className = kind || '';
    el.style.setProperty('--pw', color || '#ffd66e');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => el.classList.remove('show'), Math.max(250, duration * 1000));
  },

  flash(color = '#fff', duration = 0.25) {
    const el = $('flash');
    el.style.background = color;
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), Math.max(60, duration * 1000));
  },

  cutin(index, power) {
    const f = game.fighters[index];
    if (!f || !power) return;
    const el = $('power-cutin');
    el.classList.remove('show', 'p1', 'p2');
    el.classList.add(index === 0 ? 'p1' : 'p2');
    el.style.setProperty('--cut', power.css || '#ffd66e');
    $('cutin-power').textContent = String(power.name || '').toUpperCase();
    $('cutin-jp').textContent = power.jp || '';
    $('cutin-fighter').textContent = f.config.name.toUpperCase();
    drawPortrait($('cutin-canvas'), f.config, 280);
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(cutinTimer);
    cutinTimer = setTimeout(() => el.classList.remove('show'), 1000);
  },

  shake(amount = 0.3) {
    shakeAmount = Math.max(shakeAmount, amount);
  },

  say(index, text) {
    if (!text) return;
    const old = $('bubbles').querySelector(`.bubble[data-index="${index}"]`);
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = `bubble${index === 1 ? ' p2' : ''}`;
    el.dataset.index = String(index);
    el.textContent = text;
    el.style.opacity = '0';
    $('bubbles').appendChild(el);
    const record = { el, index, life: 1.9 };
    bubbles.push(record);
  },

  floater(worldPos, text, kind = '') {
    if (!worldPos) return;
    const el = document.createElement('div');
    el.className = `floater${kind ? ` ${kind}` : ''}`;
    el.textContent = text;
    el.style.opacity = '0';
    $('floaters').appendChild(el);
    floaters.push({ el, pos: worldPos.clone(), maxLife: 1.15, life: 1.15 });
  },

  ready(index) {
    const f = game.fighters[index];
    if (!f) return;
    ui.floater(f.pos.clone().add(new THREE.Vector3(0, 3.35, 0)), 'SPECIAL READY!', 'info');
  },

  combo(index, count) {
    if (count < 2) return;
    const el = $(`combo-p${index + 1}`);
    el.innerHTML = `COMBO <b>×${count}</b>`;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 950);
  },

  showResults({ winner, fighters }) {
    appMode = 'results';
    updateRotateHint();
    document.body.classList.remove('in-battle');
    const loser = fighters.find((f) => f !== winner) || fighters[0];
    $('results-title').textContent = `${winner.config.name.toUpperCase()} WINS!`;
    $('results-score').textContent = `${winner.wins} – ${loser.wins}`;
    drawPortrait($('results-canvas'), winner.config, 360);
    const col = (f) => {
      const p = getPower(f.config.power);
      const s = f.stats;
      return `<div class="rs-col">
        <h4>${esc(f.config.name.toUpperCase())}</h4>
        <div class="rs-power">${esc(p.icon)} ${esc(p.name)}</div>
        <div class="rs-row"><span>Damage dealt</span><b>${Math.round(s.damage)}</b></div>
        <div class="rs-row"><span>Hits landed</span><b>${s.hits}</b></div>
        <div class="rs-row"><span>Best combo</span><b>×${s.maxCombo || 0}</b></div>
        <div class="rs-row"><span>Orbs collected</span><b>${s.orbs}</b></div>
        <div class="rs-row"><span>Powers cast</span><b>${s.casts}</b></div>
      </div>`;
    };
    $('results-stats').innerHTML = col(winner) + col(loser);
    setScreen('results');
    $('hud').classList.add('hidden');
    $('touch-controls').classList.add('hidden');
    $('btn-pause').classList.add('hidden');
    for (const b of bubbles) b.el.remove();
    bubbles.length = 0;
  },
};

// create the game after ui exists
const game = new Game({ scene, world, ui });

// ---------------------------------------------------------------------------
// arena switching
// ---------------------------------------------------------------------------
function renderArenaCards() {
  const wrap = $('arena-cards');
  wrap.innerHTML = ARENAS.map((a) => `
    <button class="arena-card${a.id === state.arena ? ' on' : ''}" data-arena="${a.id}"
      style="--ar:${a.css}" aria-pressed="${a.id === state.arena ? 'true' : 'false'}"
      title="${esc(a.desc)}">
      <span class="arena-icon">${esc(a.icon)}</span>
      <span class="arena-copy"><b>${esc(a.name.toUpperCase())}</b><small>${esc(a.tag)} · ${esc(a.jp)}</small></span>
      <span class="arena-check">✓</span>
    </button>`).join('');
  wrap.querySelectorAll('.arena-card').forEach((btn) => {
    btn.addEventListener('click', () => selectArena(btn.dataset.arena));
  });
}

function updateArenaCards() {
  for (const b of $('arena-cards').querySelectorAll('.arena-card')) {
    const on = b.dataset.arena === state.arena;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function switchArena(id) {
  if (!ARENAS.some((a) => a.id === id) || id === world.mapId) return;
  disposeShowcase();
  disposePreview();
  const old = world;
  world = createWorld(id);
  scene = world.scene;
  game.setWorld(world);
  disposeWorld(old);
  ui.setArena(world);
  if (appMode === 'title' || appMode === 'setup') refreshShowcase();
  if (appMode === 'customize') rebuildPreview();
}

function selectArena(id) {
  if (!ARENAS.some((a) => a.id === id)) return;
  if (state.arena !== id) {
    state.arena = id;
    saveState();
    switchArena(id);
    updateSetup();
  }
  audio.select();
}

// ---------------------------------------------------------------------------
// setup screen
// ---------------------------------------------------------------------------
function updateSetup() {
  for (let i = 0; i < 2; i++) {
    const cfg = cfgFor(i);
    const key = i + 1;
    $(`setup-name-${key}`).textContent = cfg.name.toUpperCase();
    $(`setup-tags-${key}`).innerHTML = tagMarkup(cfg);
    $(`setup-power-${key}`).innerHTML = powerMarkup(getPower(cfg.power));
    drawPortrait($(`setup-canvas-${key}`), cfg, 300);
  }
  $('fc-p2-ribbon').textContent = state.mode === '2p' ? 'P2' : 'CPU';
  for (const b of $('mode-seg').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.mode === state.mode);
  }
  for (const b of $('diff-seg').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.diff === state.difficulty);
  }
  updateArenaCards();
  $('diff-wrap').style.display = state.mode === '2p' ? 'none' : '';
  $('setup-note').textContent = state.mode === '2p'
    ? 'Local duel · First to 2 rounds wins · 60 seconds per round'
    : 'First to 2 rounds wins · 60 seconds per round';
}

function openSetup() {
  game.stop();
  disposePreview();
  appMode = 'setup';
  setScreen('setup');
  hideBattleChrome();
  updateRotateHint();
  updateSetup();
  refreshShowcase();
  audio.select();
}

// ---------------------------------------------------------------------------
// customize screen
// ---------------------------------------------------------------------------
let currentSlot = 0;
let currentTab = state.tab || 'body';
const TABS = [
  { id: 'body', label: 'BODY', icon: '🎨' },
  { id: 'ears', label: 'EARS', icon: '🐰' },
  { id: 'face', label: 'FACE', icon: '😺' },
  { id: 'outfit', label: 'OUTFIT', icon: '👗' },
  { id: 'back', label: 'BACK', icon: '🪽' },
  { id: 'vibe', label: 'VIBE', icon: '🌙' },
  { id: 'power', label: 'POWER', icon: '✨' },
  { id: 'art', label: 'BASE ART', icon: '🖼️' },
];

function refreshPreviewMeta() {
  const cfg = cfgFor(currentSlot);
  $('cz-preview-name').textContent = cfg.name.toUpperCase();
  $('cz-preview-sub').textContent =
    `${resolveEntry(PERSONALITIES, cfg.personality).name} · ${resolveEntry(EAR_OPTIONS, cfg.ear).name} ears`;
  $('cz-slot-chip').textContent = currentSlot === 0 ? 'P1' : 'P2';
  $('cz-slot-chip').style.background = currentSlot === 0 ? '' : '#6b8fd6';
  $('cz-name').value = cfg.name;
  $('btn-cz-done').innerHTML = `SAVE &amp; DONE <span class="btn-glyph">✓</span>`;
}

function commitConfig() {
  saveState();
  refreshPreviewMeta();
  rebuildPreview();
  updateSetup();
}

function themeMatches(cfg, set) {
  return Object.keys(set).every((key) => cfg[key] === set[key]);
}

function themeSection() {
  const cfg = cfgFor(currentSlot);
  const cards = THEME_SETS.map((t) => {
    const on = themeMatches(cfg, t.set);
    return `<button class="theme-card${on ? ' on' : ''}" data-theme-id="${t.id}" aria-pressed="${on ? 'true' : 'false'}" style="--th:${t.css}" title="${esc(t.desc)}">
      <span class="theme-icon">${esc(t.icon)}</span>
      <span class="theme-copy">
        <b>${esc(t.name)}<em>${esc(t.jp)}</em></b>
        <small>${esc(t.desc)}</small>
      </span>
    </button>`;
  }).join('');
  return `<div class="cz-section"><h3 class="cz-section-title">THEMED SETS</h3><div class="theme-grid">${cards}</div></div>
    <p class="cz-note">One tap dresses your toon from ears to power. Your fighter's name stays the same.</p>`;
}

function applyTheme(id) {
  const theme = THEME_SETS.find((t) => t.id === id);
  if (!theme) return;
  Object.assign(cfgFor(currentSlot), theme.set);
  commitConfig();
  renderCustomizeContent();
  audio.select();
}

function swatchSection(title, list, value, key) {
  const swatches = list.map((c) => `
    <button class="swatch-wrap" data-key="${key}" data-id="${c.id}" title="${esc(c.name)}">
      <span class="swatch${c.id === value ? ' on' : ''}" style="background:${c.css}"></span>
      <span class="swatch-label">${esc(c.name)}</span>
    </button>`).join('');
  return `<div class="cz-section"><h3 class="cz-section-title">${esc(title)}</h3><div class="swatch-grid">${swatches}</div></div>`;
}

function optSection(title, list, value, key) {
  const cards = list.map((o) => `
    <button class="opt-card${o.id === value ? ' on' : ''}" data-key="${key}" data-id="${o.id}">
      <span class="opt-icon">${esc(o.icon)}</span>
      <span class="opt-name">${esc(o.name)}</span>
    </button>`).join('');
  return `<div class="cz-section"><h3 class="cz-section-title">${esc(title)}</h3><div class="opt-grid">${cards}</div></div>`;
}

function personalitySection() {
  const cfg = cfgFor(currentSlot);
  const cards = PERSONALITIES.map((p) => `
    <button class="opt-card${p.id === cfg.personality ? ' on' : ''}" data-key="personality" data-id="${p.id}" title="${esc(p.blurb)}">
      <span class="opt-icon">${esc(p.icon)}</span>
      <span class="opt-name">${esc(p.name)}</span>
      <span class="opt-name" style="opacity:.65;font-weight:400">${esc(p.blurb.split('.')[0])}</span>
    </button>`).join('');
  return `<div class="cz-section"><h3 class="cz-section-title">PERSONALITY</h3><div class="opt-grid">${cards}</div></div>
    <p class="cz-note">Personality changes idle mood, taunt lines, and how your toon emotes between hits.</p>`;
}

function powerSection() {
  const cfg = cfgFor(currentSlot);
  const cards = POWERS.map((p) => {
    const stats = [
      ['POWER', p.stats?.[0] ?? 0.6],
      ['RANGE', p.stats?.[1] ?? 0.6],
      ['EASE', p.stats?.[2] ?? 0.6],
    ].map(([label, v]) => `<span class="power-stat">${label}<i><b style="width:${Math.round(v * 100)}%"></b></i></span>`).join('');
    return `<button class="power-card${p.id === cfg.power ? ' on' : ''}" data-key="power" data-id="${p.id}" style="--pw:${p.css}">
      <span class="power-icon-wrap">${esc(p.icon)}</span>
      <span>
        <span class="power-name">${esc(p.name)}<span class="power-tagline"> · ${esc(p.jp)}</span></span>
        <span class="power-tagline">${esc((p.tags || []).join(' · '))}</span>
      </span>
      <span class="power-desc">${esc(p.desc)}</span>
      <span class="power-stats">${stats}</span>
    </button>`;
  }).join('');
  return `<div class="cz-section"><h3 class="cz-section-title">SPECIAL POWER</h3><div class="power-list">${cards}</div></div>
    <p class="cz-note">Charge the yellow SPECIAL bar by landing hits and grabbing orbs. At 100% press G / . or the SP button.</p>`;
}

function artSection() {
  return `<div class="cz-section">
    <h3 class="cz-section-title">YOUR BASE ART</h3>
    <div class="cz-art-row">
      ${[1, 2, 3, 4].map((n) => `<img src="./assets/base/base${n}.png" alt="Imported base toon sketch ${n}" />`).join('')}
      <p class="cz-art-note">These four supplied sketches are the visual base of Sakura Scrap. Every 3D toon is built procedurally from the same rounded, big-headed toon language — then coloured and dressed your way.</p>
    </div>
  </div>
  <div class="cz-section">
    <h3 class="cz-section-title">DRESS-UP TIPS</h3>
    <p class="cz-note">Combine angel halos with demon wings for a fallen-angel look, or a kasa hat and ninja wrap for a tiny wandering samurai. Powers are independent of outfits, so any toon can wield any of the eight powers.</p>
    <div class="cz-art-row">
      <button class="btn small" data-random-now="1">🎲 SURPRISE ME</button>
      <button class="btn small ghost" data-open-art="1">VIEW FULL SKETCHES</button>
    </div>
  </div>`;
}

function renderCustomizeContent() {
  const cfg = cfgFor(currentSlot);
  let html = '';
  switch (currentTab) {
    case 'body':
      html += swatchSection('BODY COLOUR', BODY_COLORS, cfg.body, 'body');
      html += swatchSection('HAIR COLOUR', HAIR_COLORS, cfg.hair, 'hair');
      html += swatchSection('EYE COLOUR', EYE_COLORS, cfg.eye, 'eye');
      html += optSection('HAIR STYLE', HAIR_STYLES, cfg.hairStyle, 'hairStyle');
      break;
    case 'ears':
      html += optSection('ANIMAL EARS', EAR_OPTIONS, cfg.ear, 'ear');
      html += optSection('HEADWEAR', HEADWEAR_OPTIONS, cfg.headwear, 'headwear');
      break;
    case 'face':
      html += optSection('FACE ACCESSORY', FACE_OPTIONS, cfg.face, 'face');
      html += `<p class="cz-note">Expressions are animated in 3D: blinks, happy eyes, surprise, hurt, smug, sleepy, and KO spirals. Accessories sit on top of that.</p>`;
      break;
    case 'outfit':
      html += optSection('OUTFIT STYLE', OUTFIT_OPTIONS, cfg.outfit, 'outfit');
      html += swatchSection('OUTFIT COLOUR', OUTFIT_COLORS, cfg.outfitColor, 'outfitColor');
      break;
    case 'back':
      html += optSection('BACK ITEM', BACK_OPTIONS, cfg.back, 'back');
      html += `<p class="cz-note">Angel wings, demon wings, capes and scarves all sway and react to your movement.</p>`;
      break;
    case 'vibe':
      html += themeSection();
      html += personalitySection();
      break;
    case 'power':
      html += powerSection();
      break;
    case 'art':
      html += artSection();
      break;
    default:
      html += swatchSection('BODY COLOUR', BODY_COLORS, cfg.body, 'body');
  }
  $('cz-content').innerHTML = html;

  $('cz-content').querySelectorAll('[data-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.key;
      const id = btn.dataset.id;
      if (!key || !id) return;
      cfgFor(currentSlot)[key] = id;
      if (key === 'personality') {
        // keep a matching face/colour vibe without touching explicit choices
      }
      commitConfig();
      renderCustomizeContent();
      audio.select();
    });
  });
  const randomBtn = $('cz-content').querySelector('[data-random-now]');
  if (randomBtn) randomBtn.addEventListener('click', randomizeCurrent);
  $('cz-content').querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeId));
  });
  const artBtn = $('cz-content').querySelector('[data-open-art]');
  if (artBtn) artBtn.addEventListener('click', showBaseArt);
}

function renderTabs() {
  const nav = $('cz-tabs');
  nav.innerHTML = TABS.map((t) =>
    `<button data-tab="${t.id}" class="${t.id === currentTab ? 'on' : ''}">${t.icon} ${t.label}</button>`,
  ).join('');
  nav.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      currentTab = b.dataset.tab;
      state.tab = currentTab;
      saveState();
      renderTabs();
      renderCustomizeContent();
      audio.click();
    });
  });
}

function openCustomize(slot, from = 'setup') {
  currentSlot = slot;
  customizeReturn = from;
  appMode = 'customize';
  setScreen('customize');
  hideBattleChrome();
  updateRotateHint();
  layoutShowcase();
  renderTabs();
  refreshPreviewMeta();
  rebuildPreview();
  renderCustomizeContent();
  audio.select();
}

let customizeReturn = 'setup';

function randomizeCurrent() {
  const cfg = randomConfig(cfgFor(currentSlot));
  Object.assign(cfgFor(currentSlot), cfg);
  commitConfig();
  renderCustomizeContent();
  audio.select();
}

function showBaseArt() {
  showModal(`
    <div class="eyebrow" style="justify-content:center">IMPORTED BASE ART · きゃら</div>
    <h2>THE ORIGINAL SKETCHES</h2>
    <div class="modal-body">
      <p>These four character sheets are the supplied visual base for Sakura Scrap. The 3D toons use the same big-head proportions, tiny limbs, round paws, and soft toon palette.</p>
    </div>
    <div class="sketch-grid">
      ${[1, 2, 3, 4].map((n) => `<figure><img src="./assets/base/base${n}.png" alt="Base toon sketch ${n}" /><figcaption>BASE SHEET ${n}</figcaption></figure>`).join('')}
    </div>
  `);
}

// ---------------------------------------------------------------------------
// modal / pause
// ---------------------------------------------------------------------------
function showModal(html) {
  $('modal-content').innerHTML = html;
  $('modal').classList.remove('hidden');
  audio.click();
}

function closeModal() {
  $('modal').classList.add('hidden');
}

function showHowTo() {
  showModal(`
    <div class="eyebrow" style="justify-content:center">HOW TO PLAY · あそびかた</div>
    <h2>SAKURA SCRAP</h2>
    <div class="modal-body">
      <p>Two toons, one floating sakura island, first to <b>two round wins</b> takes the match. Rounds last 60 seconds — or end early with a K.O.</p>
      <p>Land attacks to build the yellow SPECIAL bar, grab glowing orbs for health and energy, and use jump pads to launch across the river. Water is slippery — knock your rival in for a splashy opening.</p>
    </div>
    <h3 class="modal-h3">CONTROLS</h3>
    <div class="modal-grid">
      <div><b>P1 — WASD</b>move · <span class="key">F</span>attack · <span class="key">G</span>special · <span class="key">SPACE</span>jump (double) · <span class="key">SHIFT</span>dash</div>
      <div><b>P2 — ARROWS</b>move · <span class="key">,</span>attack · <span class="key">.</span>special · <span class="key">/</span>jump · <span class="key">R-SHIFT</span>dash</div>
      <div><b>TOUCH</b>Left joystick moves. Buttons: ATK, SP, JUMP, DASH.</div>
      <div><b>GENERAL</b><span class="key">ESC</span>/<span class="key">P</span> pause · ♪ toggles sound</div>
    </div>
    <h3 class="modal-h3">THE ARENAS</h3>
    <div class="modal-body">
      <p><b>Sakura Meadow</b> — petal skies, a torii shrine, koi and a lazy blue river. <b>Coral Cove</b> — warm sand, leaning palms, crabs, gulls and a glittering lagoon. <b>Crystal Hollow</b> — singing geodes, glowing mushrooms, bats and a river of lava that burns if you linger.</p>
      <p>Cross the bridge, bounce on the jump pads, dodge falling petals or meteors, and collect boost orbs. Every power has its own cut-in and role: Foxfire homes, Petal Cyclone heals, Raijin stuns, Frost slows, Halo blesses, Shadow teleports, Mochi rains, and Star Shower covers the arena.</p>
    </div>
    <h3 class="modal-h3">CUSTOMIZE</h3>
    <div class="modal-body">
      <p>Open CHARACTERS or CUSTOMIZE to recolour your toon, add bunny/cat/dog/fox ears, halos, crowns, capes, angel and demon wings, medieval, ninja, magical and furry outfits, plus animated face accessories and eight powers. The VIBE tab also has six one-tap themed sets — Sakura Angel, Shadow Oni, Moon Ronin, Frost Kitsune, Mochi Dream and Festival Neko.</p>
    </div>
  `);
}

let pauseVisible = false;

function setPause(v) {
  if (appMode !== 'battle') v = false;
  pauseVisible = v;
  game.paused = v;
  $('pause-screen').classList.toggle('hidden', !v);
  $('btn-pause').classList.toggle('active', v);
  if (v) {
    $('btn-pause').textContent = '▶';
    $('btn-pause').setAttribute('aria-label', 'Resume');
  } else {
    $('btn-pause').textContent = '❚❚';
    $('btn-pause').setAttribute('aria-label', 'Pause');
  }
}

function hideBattleChrome() {
  document.body.classList.remove('in-battle');
  $('hud').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  $('btn-pause').classList.add('hidden');
  $('pause-screen').classList.add('hidden');
  $('announce').classList.remove('show');
  $('power-cutin').classList.remove('show');
  clearTimeout(cutinTimer);
  $('screen-results').classList.remove('active');
  for (const b of bubbles) b.el.remove();
  bubbles.length = 0;
  for (const f of floaters) f.el.remove();
  floaters.length = 0;
  setPause(false);
}

// ---------------------------------------------------------------------------
// battle flow
// ---------------------------------------------------------------------------
function startBattle() {
  audio.unlock();
  closeModal();
  disposePreview();
  disposeShowcase();
  hideAllScreens();
  hideBattleChrome();
  appMode = 'battle';
  currentMode = state.mode;
  document.body.classList.add('in-battle');
  game.start([clone(state.p1), clone(state.p2)], { mode: state.mode, difficulty: state.difficulty });
  $('btn-pause').classList.remove('hidden');
  if (isTouch) $('touch-controls').classList.remove('hidden');
  $('battle-ui').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  updateRotateHint();
}

function rematch() {
  audio.unlock();
  hideAllScreens();
  hideBattleChrome();
  appMode = 'battle';
  document.body.classList.add('in-battle');
  game.rematch();
  $('btn-pause').classList.remove('hidden');
  if (isTouch) $('touch-controls').classList.remove('hidden');
  updateRotateHint();
}

function goTitle() {
  game.stop();
  disposePreview();
  hideAllScreens();
  hideBattleChrome();
  appMode = 'title';
  setScreen('title');
  refreshShowcase();
  updateRotateHint();
  audio.back();
}

// ---------------------------------------------------------------------------
// title / setup / customize buttons
// ---------------------------------------------------------------------------
function bindUI() {
  $('btn-sound').addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    updateSoundButton();
  });

  $('btn-play').addEventListener('click', () => {
    audio.unlock();
    audio.select();
    openSetup();
  });
  $('btn-chars').addEventListener('click', () => {
    audio.unlock();
    openCustomize(0, 'title');
  });
  $('btn-howto').addEventListener('click', showHowTo);
  $('btn-setup-back').addEventListener('click', goTitle);

  $('mode-seg').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      state.mode = b.dataset.mode;
      saveState();
      updateSetup();
      audio.select();
    });
  });
  $('diff-seg').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      state.difficulty = b.dataset.diff;
      saveState();
      updateSetup();
      audio.select();
    });
  });

  document.querySelectorAll('.edit-btn').forEach((b) => {
    b.addEventListener('click', () => openCustomize(Number(b.dataset.slot), 'setup'));
  });

  $('btn-fight').addEventListener('click', startBattle);

  $('btn-cz-back').addEventListener('click', () => {
    if (customizeReturn === 'title') goTitle();
    else openSetup();
    audio.back();
  });
  $('btn-cz-done').addEventListener('click', () => {
    saveState();
    updateSetup();
    if (customizeReturn === 'title') goTitle();
    else openSetup();
    audio.select();
  });
  $('btn-cz-random').addEventListener('click', randomizeCurrent);
  $('btn-cz-art').addEventListener('click', showBaseArt);

  $('cz-name').addEventListener('input', (e) => {
    const value = e.target.value.trim().slice(0, 10);
    cfgFor(currentSlot).name = value || 'Toon';
    $('cz-preview-name').textContent = cfgFor(currentSlot).name.toUpperCase();
    updateSetup();
    saveState();
  });

  $('btn-rematch').addEventListener('click', rematch);
  $('btn-change').addEventListener('click', openSetup);
  $('btn-results-menu').addEventListener('click', goTitle);

  $('btn-pause').addEventListener('click', () => setPause(!pauseVisible));
  $('btn-resume').addEventListener('click', () => { setPause(false); audio.click(); });
  $('btn-pause-rematch').addEventListener('click', () => { setPause(false); rematch(); });
  $('btn-pause-characters').addEventListener('click', () => { setPause(false); openSetup(); });
  $('btn-pause-menu').addEventListener('click', goTitle);

  $('btn-modal-close').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (e) => {
    if (e.target === $('modal')) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (appMode === 'battle') {
        e.preventDefault();
        setPause(!pauseVisible);
      } else if (!$('modal').classList.contains('hidden')) {
        closeModal();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && appMode === 'battle' && !pauseVisible) setPause(true);
  });

  // customize preview rotation
  const czMain = document.querySelector('.cz-main');
  czMain.addEventListener('pointerdown', (e) => {
    if (appMode !== 'customize') return;
    if (e.target.closest('.cz-panel') || e.target.closest('button') || e.target.closest('input')) return;
    previewDrag = { x: e.clientX, y: e.clientY };
    try { czMain.setPointerCapture?.(e.pointerId); } catch { /* synthetic or already-released pointer */ }
  });
  window.addEventListener('pointermove', (e) => {
    if (!previewDrag || appMode !== 'customize') return;
    const dx = e.clientX - previewDrag.x;
    previewDrag.x = e.clientX;
    previewDrag.y = e.clientY;
    previewSpin += dx * 0.012;
    if (previewToon) previewToon.group.rotation.y = previewSpin;
  });
  window.addEventListener('pointerup', () => { previewDrag = null; });
  window.addEventListener('pointercancel', () => { previewDrag = null; });

  // touch joystick
  const joy = $('joystick');
  const knob = $('joy-knob');
  let joyId = null;
  const moveJoy = (e) => {
    if (joyId == null) return;
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = rect.width * 0.32;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    game.setTouchAxes(dx / max, dy / max);
  };
  joy.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    try { joy.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
    moveJoy(e);
  });
  joy.addEventListener('pointermove', moveJoy);
  const releaseJoy = () => {
    joyId = null;
    knob.style.transform = 'translate(-50%, -50%)';
    game.setTouchAxes(0, 0);
  };
  joy.addEventListener('pointerup', releaseJoy);
  joy.addEventListener('pointercancel', releaseJoy);
  joy.addEventListener('lostpointercapture', releaseJoy);

  document.querySelectorAll('.act').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (appMode !== 'battle') return;
      audio.unlock();
      game.pressTouch(btn.dataset.action);
      btn.classList.add('press');
      setTimeout(() => btn.classList.remove('press'), 110);
    });
  });

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

  // unlock audio on first real gesture
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true });
}

function updateSoundButton() {
  const b = $('btn-sound');
  b.classList.toggle('muted', audio.muted);
  b.textContent = '♪';
  b.title = audio.muted ? 'Unmute sound' : 'Mute sound';
}

// ---------------------------------------------------------------------------
// frame loop
// ---------------------------------------------------------------------------
function updateOverlays(dt) {
  // speech bubbles
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.life -= dt;
    const f = game.fighters[b.index];
    if (!f || b.life <= 0) {
      b.el.remove();
      bubbles.splice(i, 1);
      continue;
    }
    const p = projectToScreen(f.pos.clone().add(new THREE.Vector3(0, 3.3, 0)));
    if (!p) { b.el.style.opacity = '0'; continue; }
    b.el.style.left = `${p.x}px`;
    b.el.style.top = `${p.y}px`;
    b.el.style.opacity = String(clamp(b.life * 2.4, 0, 1));
  }
  // damage / heal floaters
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    if (f.life <= 0) {
      f.el.remove();
      floaters.splice(i, 1);
      continue;
    }
    const t = 1 - f.life / f.maxLife;
    const p = projectToScreen(f.pos.clone().add(new THREE.Vector3(0, t * 1.2, 0)));
    if (!p) { f.el.style.opacity = '0'; continue; }
    f.el.style.left = `${p.x}px`;
    f.el.style.top = `${p.y}px`;
    f.el.style.opacity = String(clamp(1 - Math.max(0, t - 0.55) * 2.1, 0, 1));
    f.el.style.transform = `translate(-50%, -100%) scale(${1 + Math.max(0, 0.25 - t) * 1.4})`;
  }
}

let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0.0005, raw));
  elapsed += dt;

  world.update(dt, elapsed);

  if (appMode === 'battle' || appMode === 'results') {
    game.update(dt * game.timeScale, dt);
  } else if (appMode === 'customize') {
    if (previewToon) previewToon.update(dt, null);
  } else {
    for (const t of showcase) {
      t.update(dt, null);
      t.group.position.y = Math.sin(elapsed * 1.7 + t.id) * 0.02;
    }
  }

  updateCamera(dt);
  updateOverlays(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
bindUI();
renderArenaCards();
ui.setArena(world);
drawAllPortraits();
updateSetup();
refreshShowcase();
updateSoundButton();
updateRotateHint();
onResize();
setScreen('title');

// Small debug handle for local verification and tinkering from the console.
window.__sakura = {
  game, state, ui, camera, startBattle, openSetup, goTitle, selectArena,
  get world() { return world; },
  get scene() { return scene; },
};

requestAnimationFrame((t) => {
  last = t;
  frame(t);
  setTimeout(() => $('loading').classList.add('done'), 350);
});
