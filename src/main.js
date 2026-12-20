import { TRACKS, DEFAULT_TRACK_ID, TRACK_BY_ID, CHAOS_CHARTS } from './tracks.js';
import { PARTNERS, MISSING, BAND, STORY_EPISODES, getPartner, applyPartnerCss } from './partners.js';
import { createScene } from './scene.js';
import { AudioEngine } from './audio.js';
import { chartDifficulty, formatChartDifficulty } from './difficulty.js';
import { rankGlyph } from './rank-glyphs.js';

// ---------------------------------------------------------------- constants
const KEYMAP = {
  KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyJ: 4, KeyK: 5, KeyL: 6, Semicolon: 7,
  Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad7: 6, Numpad8: 7,
};
const ACTIVE = {
  1: [3], 2: [2, 4], 3: [2, 3, 4], 4: [2, 3, 4, 5],
  5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 4, 5, 6, 7],
};
const HIT_WINDOW = 0.185;
const EARLY_WINDOW = 0.16;
const WIN = { perfectPlus: 0.02, perfect: 0.045, great: 0.09, good: 0.135, bad: 0.185 };
const SCORE = { perfectPlus: 3000, perfect: 3000, great: 2000, good: 1000, bad: 300 };
const WEIGHT = { perfectPlus: 1, perfect: 1, great: 0.85, good: 0.55, bad: 0.25, miss: 0 };
// MAX is a live deduction meter: PERFECT+ is free, everything else costs.
const MAX_COST = { perfectPlus: 0, perfect: 1, great: 2, good: 3, bad: 4, miss: 5 };
const BEST_KEY = 'cryout-best-v2';
const LEGACY_BEST_KEY = 'cryout-best-v1';
const LANE_LEAD = 2.05; // notes become tappable before their section starts
const COMBO_CAP = 512; // enough samples to keep the whole trace for both tracks

// ---------------------------------------------------------------- dom
const $ = (id) => document.getElementById(id);
const dom = {
  canvas: $('scene'), hud: $('hud'), pads: [...document.querySelectorAll('.pad')],
  centerPad: $('centerPad'),
  start: $('startScreen'), startBtn: $('startBtn'), startLabel: $('startBtnLabel'),
  loadFill: $('loadFill'), startLanes: $('startLanes'), startTrack: $('startTrack'),
  startLength: $('startLength'), startLevel: $('startLevel'), trackCards: [...document.querySelectorAll('.track-card')],
  score: $('score'), maxReadout: $('maxReadout'), acc: $('acc'), maxCombo: $('maxCombo'), progress: $('progressFill'),
  progressGlow: $('progressGlow'), section: $('sectionName'), time: $('timeLabel'),
  keys: $('keysCount'), energy: $('energyFill'), comboHud: $('comboHud'), comboNum: $('comboNum'),
  judge: $('judge'), judgeTiming: $('judgeTiming'), pauseBtn: $('pauseBtn'), pause: $('pauseScreen'), result: $('resultScreen'),
  celebration: $('clearCelebration'), ceTitle: $('ceTitle'), ceSub: $('ceSub'),
  ceKicker: $('ceKicker'), ceBanner: $('ceBanner'), ceBannerText: $('ceBannerText'),
  ceStars: $('ceStars'),
  toast: $('toast'), rank: $('rank'), finalScore: $('finalScore'), maxResult: $('maxResult'), finalAcc: $('finalAcc'),
  cPerfectPlus: $('cPerfectPlus'), cPerfect: $('cPerfect'), cGreat: $('cGreat'), cGood: $('cGood'), cBad: $('cBad'),
  cMiss: $('cMiss'), fMaxCombo: $('fMaxCombo'), fcBadge: $('fcBadge'), resultTag: $('resultTag'),
  bestScoreLabel: $('bestScoreLabel'), bestBadge: $('bestBadge'), bestNote: $('bestNote'),
  bestLine: $('bestLine'), hudTrack: $('hudTrack'), hudBpm: $('hudBpm'), clearCount: $('clearCount'),
  resultTrack: $('resultTrack'), resultDiff: $('resultDiff'), resultBpm: $('resultBpm'),
  footTrack: $('footTrack'), footLanes: $('footLanes'),
  barPerfectPlus: $('barPerfectPlus'), barPerfect: $('barPerfect'), barGreat: $('barGreat'), barGood: $('barGood'),
  barBad: $('barBad'), barMiss: $('barMiss'), peakCombo: $('peakCombo'),
  comboLine: $('comboLine'), comboFill: $('comboFill'), accRing: $('accRing'),
  scoreDelta: $('scoreDelta'), resultLoading: $('resultLoading'), loadTrack: $('loadTrack'),
  loadProgress: $('loadProgress'), loadPct: $('loadPct'), loadRank: $('loadRank'),
  flash: $('flash'), bossGlitch: $('bossGlitch'), bossCaption: $('bossCaption'),
  bcKicker: $('bcKicker'), bcTitle: $('bcTitle'), bcSub: $('bcSub'),
  eclipseText: $('eclipseText'),
  guilt: $('guiltHud'), guiltFill: $('guiltFill'), guiltPct: $('guiltPct'),
  guiltCopy: $('guiltCopy'), heartbeat: $('heartbeat'),
  intentText: $('intentGlitchText'), intentTextSub: $('intentGlitchSub'),
  yellow: $('yellowVignette'), rainbow: $('rainbowWash'), whiteout: $('whiteout'),
  syncEl: document.querySelector('.sync'),
  partnerButtons: [...document.querySelectorAll('.partner-chip')],
  partnerOptions: [...document.querySelectorAll('.pc-option')],
  partnerChangeBtn: $('partnerChangeBtn'), partnerMobileBtn: $('partnerMobileBtn'),
  partnerScreen: $('partnerScreen'), partnerCloseBtn: $('partnerCloseBtn'),
  partnerConfirmBtn: $('partnerConfirmBtn'), partnerZoomBtn: $('partnerZoomBtn'),
  partnerZoomLabel: $('partnerZoomLabel'), partnerHeroArt: $('partnerHeroArt'),
  partnerHeroNum: $('partnerHeroNum'), partnerHeroName: $('partnerHeroName'),
  partnerHeroRole: $('partnerHeroRole'), partnerHeroFile: $('partnerHeroFile'),
  partnerHeroTagline: $('partnerHeroTagline'), partnerHeroQuote: $('partnerHeroQuote'),
  partnerHeroStory: $('partnerHeroStory'), partnerHeroAcc: $('partnerHeroAcc'),
  partnerStory: $('partnerStory'), partnerName: $('partnerName'), partnerRole: $('partnerRole'),
  partnerQuote: $('partnerQuote'), partnerPortrait: $('partnerPortrait'),
  partnerPortraitMobile: $('partnerPortraitMobile'), partnerNameMobile: $('partnerNameMobile'),
  partnerRoleMobile: $('partnerRoleMobile'),
  partnerFile: $('partnerFile'), partnerAcc: $('partnerAccessories'),
  storyBtn: $('storyBtn'), storyScreen: $('storyScreen'), storyClose: $('storyClose'),
  storyCards: $('storyCards'), storyLore: $('storyLore'), storyEpisodes: $('storyEpisodes'),
  modeRow: $('modeRow'), modeNormal: $('modeNormal'), modeChaos: $('modeChaos'),
  storyCard: $('storyCard'), scChapter: $('scChapter'), scTitle: $('scTitle'),
  scSub: $('scSub'), scName: $('scName'), scPortrait: $('scPortrait'),
  modBtn: $('modBtn'), modScreen: $('modScreen'), modClose: $('modClose'),
  modCount: $('modCount'), modItems: [...document.querySelectorAll('.mod-item')],
  featureCover: $('featureCover'), featureTitle: $('featureTitle'), featureArtist: $('featureArtist'),
  featureBpm: $('featureBpm'), featureDifficulty: $('featureDifficulty'), featureBlurb: $('featureBlurb'),
  featureLanes: $('featureLanes'), trackList: $('trackList'), trackPrev: $('trackPrev'), trackNext: $('trackNext'),
  ready: $('readyScreen'), energyPct: $('energyPct'), energyReflection: $('energyReflection'),
  settingsBtn: $('settingsBtn'), settingsScreen: $('settingsScreen'), settingsClose: $('settingsClose'),
  autoplayToggle: $('autoplayToggle'), noteSpeedRange: $('noteSpeedRange'), noteSpeedValue: $('noteSpeedValue'),
  ceBloom: $('ceBloom'),
  secretUnlock: $('secretUnlock'),
};

// ---------------------------------------------------------------- state
const scene = createScene(dom.canvas);
const audio = new AudioEngine();
const PARTNER_KEY = 'cryout-partner-v1';
let partner = getPartner((() => {
  try { return localStorage.getItem(PARTNER_KEY) || 'kai'; } catch { return 'kai'; }
})());
let partnerZoomed = false;
let partnerDialogOpener = null;
let chaosMode = false;
let selectedTrack = TRACK_BY_ID[DEFAULT_TRACK_ID] || TRACKS[0];
let chart = selectedTrack.chart;
let storyTimer = 0;
let storyGlideTimer = 0;
let noteObjects = [];
let swingNotes = [];
let swingMode = false;
let gameState = 'boot'; // boot | menu | playing | paused | results
let currentSection = null;
let sectionIndex = 0;
let chartEnd = chart.song.chartEnd;
let trackDuration = chart.song.duration;
let loadToken = 0;
let resultToken = 0;
let secretTransitionToken = 0;
let secretStaticTimer = 0;
let secretIntro = false;
let secretIntroEnd = 36;
let secretIntroCardCursor = 0;
// Title cards for the 1.5s → 36s secret cutscene. They play over the corrupted
// city before the chart (and the HUD) switch on at 36s.
const SECRET_INTRO_CARDS = [
  { t: 2.9, kicker: 'NO TRICK LEFT // 0:01.5', title: 'THE LAST SLEEVE', sub: 'RED SIGNAL // CORRUPTION ONLINE', hold: 3.2 },
  { t: 13.4, kicker: 'SECTION 01 // CORRUPTION', title: 'THE CITY REMEMBERS', sub: 'EVERY LIGHT BEGINS TO FAIL', hold: 3.4 },
  { t: 24.8, kicker: 'SECTION 02 // SKY RING', title: 'SOMETHING IS LISTENING', sub: 'WHITE PARTICLES SWALLOWED ABOVE', hold: 3.4 },
];
let celebrationTimer = 0;
let lastPrefetch = null;
let comboHistory = [];
let comboClock = 0;
let vibeTimer = 0;
let bossIntro = false;
let captionTimer = 0;
let glitchTimer = 0;
let intentTextTimer = 0;
let intentCinematic = false;
const SECRET_UNLOCK_KEY = 'cryout-secret-unlock-v1';
let secretUnlocked = (() => {
  try { return localStorage.getItem(SECRET_UNLOCK_KEY) === 'true'; } catch { return false; }
})();

// INTENTION's HUD is event-driven: the chart raises the guilt bar, the
// heartbeat, the whiteouts and the dawn filters, and this state keeps them in
// sync with the song. The guilt meter only exists for that one track.
const intent = {
  phase: 'off',
  guiltOn: false,
  guilt: 100,
  fakeGuilt: false,
  fakeValue: 14,
  fakeBase: 14,
  fakeStart: 0,
  heartOn: false,
  heartBpm: 150,
  hbAcc: 0,
  hbBeat: -1,
  screenGlitch: false,
  glitchAcc: 0,
  forceSync: false,
  notesHidden: false,
};

// The game-over sequence slows the chart clock to a stop, drops the music's
// pitch, pulls the camera out and paints the red flatline before results.
const gameOver = {
  active: false,
  elapsed: 0,
  wallStart: 0,
  t0: 0,
  visualT: 0,
  finished: false,
};

// Menu modifiers. Persisted so a practice setup survives a reload, but never
// allowed to write personal bests.
const MODS_KEY = 'cryout-mods-v1';
const MOD_IDS = ['suddenFail', 'perfectPlay', 'noFail'];
const mods = (() => {
  const base = { suddenFail: false, perfectPlay: false, noFail: false };
  try {
    const raw = JSON.parse(localStorage.getItem(MODS_KEY) || '{}');
    for (const id of MOD_IDS) base[id] = !!raw[id];
  } catch { /* storage unavailable */ }
  // The three modifiers are mutually exclusive: NO FAIL protects the run,
  // while SUDDEN FAIL and ASTONISHING PLAY end it on stricter and stricter
  // judgements. Never restore a contradictory combination.
  if (base.noFail) { base.suddenFail = false; base.perfectPlay = false; }
  if (base.suddenFail) { base.noFail = false; base.perfectPlay = false; }
  if (base.perfectPlay) { base.noFail = false; base.suddenFail = false; }
  return base;
})();
function modsActive() { return MOD_IDS.some((id) => mods[id]); }
function saveMods() {
  try { localStorage.setItem(MODS_KEY, JSON.stringify(mods)); } catch { /* storage unavailable */ }
}

// Play settings are persisted independently from challenge modifiers.
const SETTINGS_KEY = 'cryout-settings-v1';
const settings = (() => {
  const base = { autoplay: false, noteSpeed: 1 };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    base.autoplay = !!raw.autoplay;
    const speed = Number(raw.noteSpeed);
    if (Number.isFinite(speed)) base.noteSpeed = Math.max(0.5, Math.min(2, speed));
  } catch { /* storage unavailable */ }
  return base;
})();
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
const FULL_RECALL_URL = './audio/full-recall.mp3';
let readyToken = 0;
let readyTimer = 0;
function chartNoteTotal() {
  return chart.notes.length + (chart.swings?.length || 0);
}
function chartMaxCombo(chartData = chart) {
  // The chart maximum is the total number of comboable judgments. Holds count
  // as one judgment each, matching stats.maxCombo's hit/miss accounting.
  return (chartData.notes?.length || 0) + (chartData.swings?.length || 0);
}
function scoreFor(_maxCombo, total = chartNoteTotal()) {
  const judgedGoodNotes = stats.perfectPlus + stats.perfect + stats.great + stats.good;
  return total > 0 ? Math.round((judgedGoodNotes / total) * 1000000) : 0;
}
function maxPenaltyFor(state = stats) {
  let penalty = 0;
  for (const [kind, cost] of Object.entries(MAX_COST)) penalty += (state[kind] || 0) * cost;
  return penalty;
}
function setMaxBadge(el, penalty) {
  if (!el) return;
  const text = penalty > 0 ? `[ MAX - ${penalty} ]` : 'MAX';
  if (el.textContent !== text) el.textContent = text;
  el.classList.toggle('is-max', penalty === 0);
  el.classList.toggle('has-deduction', penalty > 0);
  el.setAttribute('aria-label', penalty > 0 ? `MAX minus ${penalty}` : 'MAX');
}

const stats = {
  score: 0, combo: 0, maxCombo: 0, judged: 0, weight: 0,
  perfectPlus: 0, perfect: 0, great: 0, good: 0, bad: 0, miss: 0, dropped: 0,
  health: 100,
};
const held = new Array(8).fill(false);
const holdNote = new Array(8).fill(null);
// Taps are not tied to lanes. Every pointer or key press claims exactly one
// note: the pending note closest to the hit line. A second finger claims the
// next-closest note, which makes two-note chords a two-finger tap without ever
// letting a single tap clear a whole stack.
const touchPoints = new Set();
const keysHeld = new Set();
const padFlashTimers = new Array(8).fill(0);
function inputHeld() { return touchPoints.size > 0 || keysHeld.size > 0; }
function touching() { return inputHeld(); }
let toastTimer = 0;
let ghostCursor = 0;
let eventCursor = 0;

// ---------------------------------------------------------------- personal best
function readBestMap() {
  const map = {};
  let hadLegacy = false;
  try {
    const legacy = localStorage.getItem(LEGACY_BEST_KEY);
    if (legacy) {
      map.cryout = JSON.parse(legacy);
      hadLegacy = true;
    }
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (raw) Object.assign(map, JSON.parse(raw) || {});
  } catch { /* ignore */ }
  // A run that never scored is not a personal best. Older builds could store
  // one from a seek/skip, so prune those entries when loading.
  for (const [id, best] of Object.entries(map)) {
    if (!best || typeof best !== 'object' || !(Number(best.score) > 0)) {
      delete map[id];
      continue;
    }
    best.score = Math.round(Number(best.score));
    best.acc = Number.isFinite(best.acc) ? best.acc : 0;
    best.maxCombo = Number.isFinite(best.maxCombo) ? best.maxCombo : 0;
    // Keep older saved emblems in sync with the rank rules: P is a perfect
    // 1,000,000 / 100% run, S+ is reserved for a full combo. Legacy P emblems
    // meant max-combo/precision, so without the perfect score they fall back
    // to the accuracy rank instead of keeping P.
    if (best.score === 1000000 && best.acc === 100) best.rank = 'P';
    else if (best.full) best.rank = 'S+';
    else {
      best.rank = best.acc >= 98 ? 'S'
        : best.acc >= 96 ? 'A+'
        : best.acc >= 93 ? 'A'
        : best.acc >= 90 ? 'B+'
        : best.acc >= 86 ? 'B'
        : best.acc >= 76 ? 'C'
        : best.acc >= 50 ? 'D' : 'F';
    }
  }
  // Persist the migrated/merged map under v2; the legacy key is left intact
  // so older builds and the original cryout entry are never dropped.
  if (hadLegacy) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(map)); } catch { /* storage unavailable */ }
  }
  return map;
}

let bestMap = readBestMap();
let personalBest = bestMap[selectedTrack.id] || null;

// FC / AP / CLEAR progress is kept separately from personal bests. Challenge
// runs (SUDDEN FAIL / ASTONISHING PLAY) are assisted for PB purposes, but a
// full combo or all-perfect still has to be recorded so the player's progress
// is never lost when they toggle FC-only or AP-only play.
const PROGRESS_KEY = 'cryout-progress-v1';
function readProgressMap() {
  const map = {};
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    if (!raw || typeof raw !== 'object') return map;
    for (const [id, entry] of Object.entries(raw)) {
      if (!entry || typeof entry !== 'object') continue;
      map[id] = {
        cleared: !!entry.cleared,
        fc: !!entry.fc,
        ap: !!entry.ap,
        bestAcc: Number.isFinite(entry.bestAcc) ? entry.bestAcc : 0,
        at: Number.isFinite(entry.at) ? entry.at : 0,
      };
    }
  } catch { /* storage unavailable */ }
  return map;
}
let progressMap = readProgressMap();
function saveProgressMap() {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressMap)); } catch { /* storage unavailable */ }
}
function recordProgress(key, { cleared = false, fc = false, ap = false, acc = 0 }) {
  if (!cleared && !fc && !ap) return progressMap[key] || null;
  const prev = progressMap[key] || { cleared: false, fc: false, ap: false, bestAcc: 0, at: 0 };
  const next = {
    cleared: prev.cleared || cleared,
    fc: prev.fc || fc,
    ap: prev.ap || ap,
    bestAcc: Math.max(prev.bestAcc || 0, Number.isFinite(acc) ? acc : 0),
    at: Date.now(),
  };
  progressMap[key] = next;
  saveProgressMap();
  return next;
}
function progressFor(id) {
  return progressMap[id] || null;
}

function bestIdFor() {
  if (chaosMode && selectedTrack.id === 'intention') return 'intention-chaos';
  if (selectedTrack.id === 'no-trick-left') return 'no-trick-left-secret';
  return selectedTrack.id;
}
function songTimeFor(t) {
  // AudioEngine.time runs on the absolute transport clock. The secret starts
  // at 0:01.5 (secretStart) and the track keeps its absolute chart timing, so
  // the first chart note at 36.54s lines up without any extra offset.
  return t;
}
function isChaos() {
  return !!chaosMode && selectedTrack.id === 'intention';
}
function chartFor(track, chaos = false) {
  if (chaos && track.id === 'intention' && CHAOS_CHARTS.intention) return CHAOS_CHARTS.intention;
  return track.chart;
}

function parsePortrait(path) {
  return path || './art/kai.svg';
}

function renderPartner() {
  applyPartnerCss(partner);
  document.body.classList.toggle('partner-kai', partner.id === 'kai');
  document.body.classList.toggle('partner-rei', partner.id === 'rei');
  document.body.dataset.partner = partner.id;
  for (const btn of dom.partnerButtons) {
    const on = btn.dataset.partner === partner.id;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  for (const btn of dom.partnerOptions) {
    const on = btn.dataset.partner === partner.id;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  if (dom.partnerName) dom.partnerName.textContent = partner.name;
  if (dom.partnerRole) dom.partnerRole.textContent = partner.role;
  if (dom.partnerQuote) dom.partnerQuote.textContent = partner.quote;
  if (dom.partnerFile) dom.partnerFile.textContent = partner.file;
  if (dom.partnerAcc) dom.partnerAcc.textContent = partner.accessories;
  if (dom.partnerStory) {
    dom.partnerStory.innerHTML = partner.story.map((line) => `<p>${line}</p>`).join('');
  }
  const portrait = parsePortrait(partner.portrait);
  const hero = parsePortrait(partner.hero || partner.portrait);
  if (dom.partnerPortrait) {
    dom.partnerPortrait.src = portrait;
    dom.partnerPortrait.alt = `${partner.name} — ${partner.role.toLowerCase()}, portrait`;
  }
  if (dom.partnerPortraitMobile) {
    dom.partnerPortraitMobile.src = portrait;
    dom.partnerPortraitMobile.alt = '';
  }
  if (dom.partnerHeroArt) {
    dom.partnerHeroArt.src = hero;
    dom.partnerHeroArt.alt = `${partner.name} — ${partner.role.toLowerCase()}, full body`;
  }
  if (dom.partnerHeroNum) dom.partnerHeroNum.textContent = partner.num;
  if (dom.partnerHeroName) dom.partnerHeroName.textContent = partner.name;
  if (dom.partnerHeroRole) dom.partnerHeroRole.textContent = partner.role;
  if (dom.partnerHeroFile) dom.partnerHeroFile.textContent = partner.file;
  if (dom.partnerHeroTagline) dom.partnerHeroTagline.textContent = partner.tagline;
  if (dom.partnerHeroQuote) dom.partnerHeroQuote.textContent = partner.quote;
  if (dom.partnerHeroAcc) dom.partnerHeroAcc.textContent = partner.accessories;
  if (dom.partnerHeroStory) {
    dom.partnerHeroStory.innerHTML = partner.story.map((line) => `<p>${line}</p>`).join('');
  }
  if (dom.partnerMobileBtn) dom.partnerMobileBtn.setAttribute('aria-label', `Change partner — currently ${partner.name}`);
  if (dom.partnerNameMobile) dom.partnerNameMobile.textContent = partner.name;
  if (dom.partnerRoleMobile) dom.partnerRoleMobile.textContent = partner.role;
  if (dom.partnerZoomBtn) {
    dom.partnerZoomBtn.setAttribute('aria-label', partnerZoomed ? `Show full body of ${partner.name}` : `Magnify ${partner.name} character art`);
  }
  for (const stage of document.querySelectorAll('.partner-panel, .partner-mobile')) {
    stage.classList.remove('switching');
    void stage.offsetWidth;
    stage.classList.add('switching');
  }
  if (dom.startBtn && audio.loaded) {
    dom.startLabel.textContent = isChaos() ? 'ENTER CHAOS' : 'START SESSION';
  }
  scene.setPartner?.(partner.id);
}

function selectPartner(id) {
  const next = PARTNERS.find((p) => p.id === id);
  if (!next || next.id === partner.id) return;
  partner = next;
  try { localStorage.setItem(PARTNER_KEY, next.id); } catch { /* storage unavailable */ }
  setPartnerZoom(false);
  renderPartner();
  toast(`${next.name} // ${next.role}`, 1200);
}

// ---------------------------------------------------------------- modifiers
function applyModsUI() {
  const count = MOD_IDS.filter((id) => mods[id]).length;
  for (const item of dom.modItems) {
    const on = !!mods[item.dataset.mod];
    item.classList.toggle('active', on);
    item.setAttribute('aria-checked', String(on));
  }
  document.body.classList.toggle('mods-active', count > 0);
  dom.modBtn?.classList.toggle('has-mods', count > 0);
  if (dom.modCount) {
    dom.modCount.textContent = String(count);
    dom.modCount.hidden = count === 0;
  }
}

function setMod(id, on) {
  if (!MOD_IDS.includes(id)) return;
  mods[id] = !!on;
  // NO FAIL is the opposite of the two fail-out challenge modifiers, and
  // SUDDEN FAIL / ASTONISHING PLAY are different strictness tiers, so only one
  // modifier can be armed at a time. Choosing one clears the others instead of
  // leaving a run in an ambiguous state.
  if (mods[id]) {
    for (const other of MOD_IDS) if (other !== id) mods[other] = false;
  }
  saveMods();
  applyModsUI();
}

// Move keyboard focus into a dialog once its fade-in makes the target
// focusable. Child transitions can keep computed visibility hidden for a beat,
// so retry briefly instead of dropping focus on the floor.
function focusWhenVisible(getTarget, tries = 0) {
  const el = getTarget();
  if (!el || !el.isConnected) return;
  if (getComputedStyle(el).visibility !== 'hidden') {
    el.focus({ preventScroll: true });
    if (document.activeElement === el) return;
  }
  if (tries < 24) setTimeout(() => focusWhenVisible(getTarget, tries + 1), 50);
}

function openMods() {
  if (gameState !== 'menu' && gameState !== 'boot') return;
  dom.modScreen?.classList.add('show');
  dom.modScreen?.setAttribute('aria-hidden', 'false');
  dom.modBtn?.setAttribute('aria-expanded', 'true');
  syncPreview();
  focusWhenVisible(() => (dom.modScreen?.classList.contains('show') ? dom.modItems[0] : null));
}

function closeMods() {
  dom.modScreen?.classList.remove('show');
  dom.modScreen?.setAttribute('aria-hidden', 'true');
  dom.modBtn?.setAttribute('aria-expanded', 'false');
  dom.modBtn?.focus({ preventScroll: true });
  syncPreview();
}

// ---------------------------------------------------------------- settings
function applySettingsUI() {
  if (dom.autoplayToggle) {
    dom.autoplayToggle.classList.toggle('active', settings.autoplay);
    dom.autoplayToggle.setAttribute('aria-checked', String(settings.autoplay));
  }
  if (dom.noteSpeedRange) dom.noteSpeedRange.value = String(settings.noteSpeed);
  if (dom.noteSpeedValue) dom.noteSpeedValue.textContent = settings.noteSpeed.toFixed(2) + '×';
  dom.settingsBtn?.classList.toggle('has-setting', settings.autoplay || Math.abs(settings.noteSpeed - 1) > 0.001);
}
function setAutoplay(on) {
  settings.autoplay = !!on;
  saveSettings();
  applySettingsUI();
}
function setNoteSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return;
  settings.noteSpeed = Math.max(0.5, Math.min(2, Math.round(speed * 20) / 20));
  saveSettings();
  applySettingsUI();
  // Apply immediately to the live chart section as well.
  noteSpeed = SPEED * settings.noteSpeed * ((currentSection && currentSection.noteSpeed) || 1);
}
function openSettings() {
  if (gameState !== 'menu' && gameState !== 'boot') return;
  dom.modScreen?.classList.remove('show');
  dom.modScreen?.setAttribute('aria-hidden', 'true');
  dom.modBtn?.setAttribute('aria-expanded', 'false');
  dom.settingsScreen?.classList.add('show');
  dom.settingsScreen?.setAttribute('aria-hidden', 'false');
  dom.settingsBtn?.setAttribute('aria-expanded', 'true');
  syncPreview();
  focusWhenVisible(() => (dom.settingsScreen?.classList.contains('show') ? dom.autoplayToggle : null));
}
function closeSettings() {
  dom.settingsScreen?.classList.remove('show');
  dom.settingsScreen?.setAttribute('aria-hidden', 'true');
  dom.settingsBtn?.setAttribute('aria-expanded', 'false');
  dom.settingsBtn?.focus({ preventScroll: true });
  syncPreview();
}

// ---------------------------------------------------------------- partner change
// Full-body partner key art is reserved for this dialog. The menu panels keep
// the compact portrait, and the magnifier lens is only reachable from here.
function partnerFocusables() {
  if (!dom.partnerScreen) return [];
  return [...dom.partnerScreen.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
}

function setPartnerZoom(on) {
  partnerZoomed = !!on;
  dom.partnerScreen?.classList.toggle('magnified', partnerZoomed);
  if (dom.partnerZoomBtn) {
    dom.partnerZoomBtn.setAttribute('aria-pressed', String(partnerZoomed));
    dom.partnerZoomBtn.setAttribute('aria-label', partnerZoomed
      ? `Show full body of ${partner.name}`
      : `Magnify ${partner.name} character art`);
    dom.partnerZoomBtn.title = partnerZoomed ? 'Show full body' : 'Magnify character';
  }
  if (dom.partnerZoomLabel) dom.partnerZoomLabel.textContent = partnerZoomed ? 'FULL BODY' : 'MAGNIFY';
}

function openPartnerChange(opener = null) {
  if (!dom.partnerScreen || (gameState !== 'menu' && gameState !== 'boot')) return;
  partnerDialogOpener = opener || dom.partnerChangeBtn || dom.partnerMobileBtn || document.activeElement;
  dom.modScreen?.classList.remove('show');
  dom.modScreen?.setAttribute('aria-hidden', 'true');
  dom.modBtn?.setAttribute('aria-expanded', 'false');
  dom.settingsScreen?.classList.remove('show');
  dom.settingsScreen?.setAttribute('aria-hidden', 'true');
  dom.settingsBtn?.setAttribute('aria-expanded', 'false');
  dom.storyScreen?.classList.remove('show');
  dom.storyScreen?.setAttribute('aria-hidden', 'true');
  dom.partnerScreen.classList.add('show');
  dom.partnerScreen.setAttribute('aria-hidden', 'false');
  dom.partnerChangeBtn?.setAttribute('aria-expanded', 'true');
  dom.partnerMobileBtn?.setAttribute('aria-expanded', 'true');
  setPartnerZoom(false);
  syncPreview();
  focusWhenVisible(() => {
    if (!dom.partnerScreen?.classList.contains('show')) return null;
    return dom.partnerOptions.find((el) => el.classList.contains('active')) || dom.partnerCloseBtn;
  });
}

function closePartnerChange() {
  const wasOpen = !!dom.partnerScreen?.classList.contains('show');
  dom.partnerScreen?.classList.remove('show');
  dom.partnerScreen?.setAttribute('aria-hidden', 'true');
  dom.partnerChangeBtn?.setAttribute('aria-expanded', 'false');
  dom.partnerMobileBtn?.setAttribute('aria-expanded', 'false');
  setPartnerZoom(false);
  if (wasOpen && partnerDialogOpener?.focus) partnerDialogOpener.focus({ preventScroll: true });
  partnerDialogOpener = null;
  syncPreview();
}

function renderStoryScreen() {
  if (!dom.storyCards) return;
  const cards = PARTNERS.map((p) => `
    <article class="story-char" style="--char:${p.accent};--char2:${p.accent2}">
      <div class="story-char-art"><img src="${parsePortrait(p.portrait)}" alt="${p.name}"/></div>
      <div class="story-char-copy">
        <span>${p.num} / ${p.role}</span>
        <b>${p.name}</b>
        <em>${p.tagline}</em>
        <p>${p.story[0]}</p>
        <q>${p.quote}</q>
      </div>
    </article>`).join('');
  const missing = `
    <article class="story-char missing" style="--char:${MISSING.accent};--char2:#65e5ff">
      <div class="story-char-art glitch"><img src="${parsePortrait(MISSING.portrait)}" alt="Unknown missing member"/></div>
      <div class="story-char-copy">
        <span>${MISSING.num} / ${MISSING.role}</span>
        <b>${MISSING.name}</b>
        <em>SIGNAL NOT FOUND</em>
        <p>The third chair is still set. The jacket still smells like rain. REI will not move it, and KAI will not ask why.</p>
        <q>${MISSING.quote}</q>
      </div>
    </article>`;
  dom.storyCards.innerHTML = cards + missing;
  if (dom.storyLore) dom.storyLore.textContent = BAND.lore;
  if (dom.storyEpisodes) {
    dom.storyEpisodes.innerHTML = STORY_EPISODES.map((e) => `
      <article class="story-ep${e.boss ? ' boss' : ''}" style="--ep:${e.color}">
        <div class="story-ep-head"><span>${e.ep}</span><em>${e.tag}</em></div>
        <b>${e.title}</b>
        <p>${e.body}</p>
        <i aria-hidden="true"></i>
      </article>`).join('');
  }
}

function storyFocusables() {
  if (!dom.storyScreen) return [];
  return [...dom.storyScreen.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
}
function openStory() {
  renderStoryScreen();
  dom.storyScreen?.classList.add('show');
  dom.storyScreen?.setAttribute('aria-hidden', 'false');
  syncPreview();
  focusWhenVisible(() => (
    dom.storyScreen?.classList.contains('show') ? (dom.storyClose || storyFocusables()[0]) : null
  ));
}
function closeStory() {
  const wasOpen = !!dom.storyScreen?.classList.contains('show');
  dom.storyScreen?.classList.remove('show');
  dom.storyScreen?.setAttribute('aria-hidden', 'true');
  if (wasOpen) dom.storyBtn?.focus({ preventScroll: true });
  syncPreview();
}

function hideStoryCard() {
  clearTimeout(storyTimer);
  clearTimeout(storyGlideTimer);
  dom.storyCard?.classList.remove('on', 'nova', 'glide-left', 'glide-right', 'glide-up');
  dom.storyCard?.setAttribute('aria-hidden', 'true');
  scene.intentionCutscene?.(false);
}

function showStoryCard(ev) {
  if (!dom.storyCard) return;
  const char = ev.partner === 'nova' ? MISSING : getPartner(ev.partner || partner.id);
  clearTimeout(storyTimer);
  clearTimeout(storyGlideTimer);
  dom.scChapter.textContent = ev.chapter || char.file;
  dom.scTitle.textContent = ev.title || char.name;
  dom.scSub.textContent = ev.sub || char.quote;
  dom.scName.textContent = char.name;
  dom.scPortrait.src = parsePortrait(char.portrait);
  dom.scPortrait.alt = `${char.name} memory frame`;
  dom.storyCard.classList.toggle('nova', char.id === 'nova');
  dom.storyCard.classList.remove('glide-left', 'glide-right', 'glide-up');
  if (ev.glide === 'left') dom.storyCard.classList.add('glide-left');
  else if (ev.glide === 'right') dom.storyCard.classList.add('glide-right');
  else if (ev.glide === 'up') dom.storyCard.classList.add('glide-up');
  dom.storyCard.setAttribute('aria-hidden', 'false');
  void dom.storyCard.offsetWidth;
  dom.storyCard.classList.add('on');
  if (ev.glide) {
    scene.intentionCutscene?.(true, ev.glide, ev.glideDur || 2.2);
    storyGlideTimer = setTimeout(() => scene.intentionCutscene?.(false), (ev.glideDur || 2.2) * 1000);
  }
  storyTimer = setTimeout(() => {
    dom.storyCard.classList.remove('on');
    dom.storyCard.setAttribute('aria-hidden', 'true');
    scene.intentionCutscene?.(false);
  }, Math.max(1.2, ev.hold ?? 3) * 1000);
}

function applyChartSelection() {
  chart = chartFor(selectedTrack, chaosMode);
  chartEnd = chart.song.chartEnd;
  trackDuration = chart.song.duration || selectedTrack.duration;
  document.body.classList.toggle('chaos-mode', isChaos());
  scene.setBoss(selectedTrack.boss ? 'preview' : 'off', selectedTrack.theme || 'untouchable');
  scene.setTheme?.(selectedTrack.theme || 'untouchable');
  scene.setChaos?.(isChaos());
  if (isChaos()) scene.setIntentionPhase?.('chaos');
  scene.setSection(chart.sections[0]);
  scene.setTempo(chart.song.bpm, chart.song.beatOffset);
  scene.setCity(chart.sections[0].city || 0);
  scene.setPreviewLanes(new Set());
  buildNotes();
  resetGame();
  if (selectedTrack.id === 'chronostasis' && !chaosMode) scene.setClock('run', 0.4);
}

function setChaosMode(on) {
  if (gameState !== 'menu' && gameState !== 'boot') return;
  const next = !!on && selectedTrack.id === 'intention';
  if (next === chaosMode) return;
  chaosMode = next;
  applyChartSelection();
  applyTrackUI();
  renderBest();
  toast(chaosMode
    ? 'CHAOS // 1200 NOTES · 150 HOLDS · NO OVERTURE'
    : 'INTENTION // STANDARD FIELD', 2200);
}

function isCleared(best) {
  return !!best && (best.acc || 0) >= 50;
}

function renderSecretCard() {
  const card = dom.trackCards.find((item) => item.dataset.track === 'no-trick-left');
  if (!card) return;
  card.hidden = !secretUnlocked;
  card.setAttribute('aria-hidden', String(!secretUnlocked));
  // Keep the picker count in step with the cards that can actually be browsed.
  const visibleCount = TRACKS.filter((track) => !track.secret || secretUnlocked).length;
  const count = $('trackCount');
  if (count) count.textContent = String(visibleCount).padStart(2, '0');
}

function renderBest() {
  renderSecretCard();
  personalBest = bestMap[bestIdFor()] || null;
  const text = personalBest
    ? `${String(personalBest.score).padStart(7, '0')} · ${personalBest.rank || '—'}`
    : '—';
  if (dom.bestScoreLabel) dom.bestScoreLabel.textContent = text;
  if (dom.bestLine) dom.bestLine.innerHTML = `PERSONAL BEST <b>${text}</b>`;
  for (const card of dom.trackCards) {
    const id = card.dataset.track;
    const key = id === 'no-trick-left' ? 'no-trick-left-secret' : id;
    const best = bestMap[key]
      || (id === 'intention' && chaosMode ? bestMap['intention-chaos'] : null);
    const prog = progressMap[key]
      || (id === 'intention' ? progressMap['intention-chaos'] : null);
    const marks = [];
    if (prog?.ap) marks.push('AP');
    else if (prog?.fc) marks.push('FC');
    const bits = [];
    if (best) bits.push(`Personal best ${best.score} · ${(best.acc || 0).toFixed(2)}%`);
    if (prog?.ap) bits.push('All Perfect');
    else if (prog?.fc) bits.push('Full Combo');
    const tag = card.querySelector('.tc-best');
    if (tag) {
      tag.textContent = best
        ? `PB ${best.rank || '—'}${marks.length ? ` · ${marks.join(' · ')}` : ''}`
        : marks.join(' · ');
      tag.title = bits.join(' · ');
    }
    // Rank emblem and FC / AP chips sit to the right of every song row.
    const rankEl = card.querySelector('.tc-rank');
    if (rankEl) {
      if (best) {
        const ach = marks.length ? `<span class="tc-ach">${marks.join(' · ')}</span>` : '';
        rankEl.innerHTML = `<span class="tc-rank-glyph">${rankGlyph(best.rank || '—')}</span>${ach}`;
      } else if (marks.length) {
        rankEl.innerHTML = `<span class="tc-ach">${marks.join(' · ')}</span>`;
      } else {
        rankEl.innerHTML = '';
      }
      rankEl.classList.toggle('has-rank', !!best);
      rankEl.classList.toggle('has-ach', marks.length > 0);
      rankEl.setAttribute('aria-label', bits.length ? bits.join(' · ') : 'No saved result');
    }
    card.classList.toggle('cleared', isCleared(best) || !!prog?.cleared);
    card.classList.toggle('fc-mark', !!prog?.fc && !prog?.ap);
    card.classList.toggle('ap-mark', !!prog?.ap);
  }
  // The clear counter keeps the seven original clear categories. Later
  // selectable tracks (SECULO, ECLIPSE, I MUST SAY NO) are exposed and keep
  // their own progress without changing the seven-category denominator.
  const extraTracks = new Set(['seculo', 'eclipse', 'i-must-say-no', 'no-trick-left', '60-in']);
  const clearTracks = TRACKS.filter((t) => !extraTracks.has(t.id));
  if (dom.clearCount) {
    const cleared = clearTracks.filter((t) => isCleared(bestMap[t.id])
      || !!progressMap[t.id]?.cleared
      || (t.id === 'intention' && (isCleared(bestMap['intention-chaos'])
        || !!progressMap['intention-chaos']?.cleared))).length;
    dom.clearCount.textContent = `${cleared} / ${clearTracks.length} CLEARED`;
    dom.clearCount.classList.toggle('all', cleared === clearTracks.length);
  }
}

// ---------------------------------------------------------------- build
scene.setSection(chart.sections[0]);
scene.setTempo(chart.song.bpm, chart.song.beatOffset);
scene.setCity(chart.sections[0].city || 0);
scene.setBoss(selectedTrack.boss ? 'preview' : 'off', selectedTrack.theme || 'untouchable');
scene.setTheme?.(selectedTrack.theme || 'untouchable');

function clearNoteObjects() {
  for (const n of noteObjects) {
    n.group.removeFromParent();
    n.head.material.dispose();
    if (n.halo) n.halo.material.dispose();
    if (n.orbit) n.orbit.material.dispose();
    if (n.body) n.body.material.dispose();
    if (n.tail) n.tail.material.dispose();
  }
  noteObjects = [];
}

function buildNotes() {
  clearNoteObjects();
  swingNotes = (chart.swings || []).map((data, index) => ({
    t: data.t, index, state: 'pending',
  }));
  const freeNotes = !!chart.song.freeNotes;
  const compact = !!chart.song.compactLanes;
  const laneAt = (lane, t) => {
    if (!compact) return lane;
    const sec = findSection(t).sec;
    const active = activeLanesFor(sec.keys);
    return active[lane] ?? lane;
  };
  noteObjects = chart.notes.map((data, index) => {
    const lane = laneAt(data.lane, data.t);
    const created = scene.makeNote(lane, data.type, freeNotes);
    created.group.visible = false;
    return {
      data, index, lane, logicalLane: data.lane, type: data.type, free: freeNotes,
      state: 'pending', endTime: data.t + (data.dur || 0),
      group: created.group, head: created.head, halo: created.halo, orbit: created.orbit,
      body: created.body, tail: created.tail,
      color: created.color, tickAt: data.t,
    };
  });
}

function resetGame() {
  gameOver.active = false;
  gameOver.finished = false;
  gameOver.elapsed = 0;
  gameOver.visualT = 0;
  document.body.classList.remove('game-over');
  scene.resetGameOver();
  for (const n of noteObjects) {
    n.state = 'pending';
    n.tickAt = n.data.t;
    n.group.visible = false;
    n.group.position.set(0, 0, 0);
    n.head.visible = true;
    n.head.scale.set(1.04, 1.04, 1);
    n.head.material.opacity = 1;
    n.head.material.rotation = 0;
    if (n.halo) {
      n.halo.visible = true;
      n.halo.scale.set(1.72, 1.72, 1);
      n.halo.material.opacity = 0.32;
    }
    if (n.orbit) {
      n.orbit.visible = true;
      n.orbit.scale.set(1.26, 1.26, 1);
      n.orbit.material.opacity = 0.5;
      n.orbit.material.rotation = 0;
    }
    if (n.body) {
      n.body.visible = true;
      n.body.scale.set(0.52, 1, 1);
      n.body.position.y = 0.5;
      n.body.material.opacity = 0.72;
      n.tail.visible = true;
      n.tail.position.y = 1;
      n.tail.material.rotation = 0;
    }
  }
  Object.assign(stats, {
    score: 0, combo: 0, maxCombo: 0, judged: 0, weight: 0,
    perfectPlus: 0, perfect: 0, great: 0, good: 0, bad: 0, miss: 0, dropped: 0, health: 100,
  });
  held.fill(false);
  holdNote.fill(null);
  touchPoints.clear();
  keysHeld.clear();
  ghostCursor = 0;
  eventCursor = 0;
  comboHistory = [];
  comboClock = 0;
  vibeTimer = 0;
  hideStoryCard();
  setEclipseText(false);
  scene.clearGhosts();
  scene.clockReset();
  scene.eclipseReset?.();
  endPendulum();
  scene.pendulumReset();
  resetIntentHud();
  for (const n of swingNotes) n.state = 'pending';
  sectionIndex = 0;
  currentSection = null;
  updateSection(chart.sections[0], true);
  updateHUD(0);
  setCombo(0, false);
  dom.judge.className = '';
  for (const p of dom.pads) p.classList.remove('pressed');
  dom.flash.classList.remove('on');
}

function activeLanesFor(keys) {
  return ACTIVE[keys] || ACTIVE[8];
}

function lanesAhead(t) {
  const lanes = new Set();
  for (const n of noteObjects) {
    if (n.state !== 'pending') continue;
    const dt = n.data.t - t;
    if (dt < LANE_LEAD && dt > -HIT_WINDOW) lanes.add(n.lane);
  }
  return lanes;
}

// ---------------------------------------------------------------- ui helpers
function pad2(n) { return String(n).padStart(2, '0'); }
function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}

function updateHUD(t) {
  if (t - comboClock >= 0.32) {
    comboClock = t;
    comboHistory.push(stats.combo);
    if (comboHistory.length > COMBO_CAP) comboHistory.shift();
  }
  dom.score.textContent = String(stats.score).padStart(7, '0');
  setMaxBadge(dom.maxReadout, maxPenaltyFor(stats));
  const acc = stats.judged ? (stats.weight / stats.judged) * 100 : 100;
  dom.acc.textContent = acc.toFixed(2) + '%';
  dom.maxCombo.textContent = stats.maxCombo;
  const p = Math.max(0, Math.min(1, t / chartEnd));
  dom.progress.style.width = (p * 100).toFixed(2) + '%';
  dom.progressGlow.style.left = (p * 100).toFixed(2) + '%';
  const secs = Math.max(0, Math.min(trackDuration, t));
  dom.time.textContent = `${fmtTime(secs)} / ${fmtTime(trackDuration)}`;
  const gauge = intent.forceSync ? 100 : Math.max(0, Math.min(100, stats.health));
  dom.energy.style.height = gauge.toFixed(1) + '%';
  if (dom.energyReflection) dom.energyReflection.style.height = gauge.toFixed(1) + '%';
  if (dom.energyPct) dom.energyPct.textContent = Math.round(gauge) + '%';
}

function judgeKindFor(offset) {
  const a = Math.abs(offset);
  if (a <= WIN.perfectPlus) return 'perfectPlus';
  if (a <= WIN.perfect) return 'perfect';
  if (a <= WIN.great) return 'great';
  if (a <= WIN.good) return 'good';
  return 'bad';
}

function timingForOffset(offset) {
  if (Math.abs(offset) < 0.001) return '';
  return offset < 0 ? 'EARLY' : 'LATE';
}

function judgeLabel(kind) {
  return kind === 'perfectPlus' ? 'PERFECT+'
    : kind === 'perfect' ? 'PERFECT'
    : kind === 'great' ? 'GREAT'
    : kind === 'good' ? 'GOOD'
    : kind === 'bad' ? 'BAD'
    : 'MISS';
}

function showJudge(kind, text, timing = '') {
  const el = dom.judge;
  el.textContent = text || kind.toUpperCase();
  el.className = kind;
  // restart the CSS animation
  void el.offsetWidth;
  el.classList.add('pop');
  const timingEl = dom.judgeTiming;
  if (timingEl) {
    timingEl.textContent = timing ? `<${timing}>` : '';
    timingEl.className = timing ? timing.toLowerCase() : '';
    if (timing) {
      void timingEl.offsetWidth;
      timingEl.classList.add('pop');
    }
  }
}

function setCombo(value, bump = true) {
  stats.combo = value;
  if (value > stats.maxCombo) stats.maxCombo = value;
  // Score is based only on PERFECT/GREAT/GOOD judgements over all chart notes.
  stats.score = scoreFor();
  dom.comboNum.textContent = value;
  dom.maxCombo.textContent = stats.maxCombo;
  if (value >= 2) {
    dom.comboHud.classList.add('on');
  } else {
    dom.comboHud.classList.remove('on');
  }
  if (value >= 2 && bump) {
    dom.comboHud.classList.remove('bump');
    void dom.comboHud.offsetWidth;
    dom.comboHud.classList.add('bump');
  }
}

function toast(text, duration = 1300) {
  dom.toast.textContent = text;
  dom.toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('on'), duration);
}

function setBossIntro(on) {
  bossIntro = on;
  document.body.classList.toggle('boss-intro', on);
  if (!on) hideCaption();
}

// INTENTION is played without HUD copy. Only the overture and dawn are
// cinematics, so only those may keep their title cards; every gameplay caption,
// score readout, judgement word and lane label stays out of the frame.
function setIntentPresentation(on, cinematic = false) {
  const active = on && selectedTrack.theme === 'intention';
  document.body.classList.toggle('intent-clean', active);
  setIntentCinematic(active && cinematic);
}

function setIntentCinematic(on) {
  intentCinematic = !!on && selectedTrack.theme === 'intention';
  document.body.classList.toggle('intent-cutscene', intentCinematic);
  if (!intentCinematic) hideCaption();
}

function hideCaption() {
  clearTimeout(captionTimer);
  if (!dom.bossCaption) return;
  dom.bossCaption.classList.remove('on');
  dom.bossCaption.setAttribute('aria-hidden', 'true');
}

// ECLIPSE's own timed screen copy at 2:09 (129s). This is original terminal
// text written for the stage, not a transcription of the song's lyrics.
let eclipseTextOn = false;
function setEclipseText(on) {
  const next = !!on;
  if (!dom.eclipseText || eclipseTextOn === next) return;
  eclipseTextOn = next;
  dom.eclipseText.classList.toggle('on', next);
  dom.eclipseText.setAttribute('aria-hidden', String(!next));
}
function updateEclipseText(t) {
  const active = selectedTrack.id === 'eclipse'
    && (gameState === 'playing' || gameState === 'paused' || gameState === 'gameover')
    && t >= 129 && t < 134.8;
  setEclipseText(active);
}

// Menu previews loop the selected track's best 16-second window on their own
// transport. Gameplay, modals and dialogs silence the preview.
function syncPreview() {
  const blockingModal = dom.modScreen?.classList.contains('show')
    || dom.settingsScreen?.classList.contains('show')
    || dom.storyScreen?.classList.contains('show')
    || dom.partnerScreen?.classList.contains('show');
  if (gameState === 'menu' && audio.loaded && !blockingModal
    && !dom.secretUnlock?.classList.contains('on')
    && Array.isArray(selectedTrack.preview)) {
    const [start, end] = selectedTrack.preview;
    audio.startPreview(start, end, 0.42);
  } else {
    audio.stopPreview();
  }
}

function showCaption(ev) {
  if (!dom.bossCaption) return;
  // INTENTION keeps its title cards only inside the overture and dawn
  // cinematics. Every other big mid-song phrase (THE OCEAN REMEMBERS, READY,
  // STATIC...) would cover the field the player is reading, so it stays in the
  // timeline but is never painted.
  if (selectedTrack.theme === 'intention' && !intentCinematic) return;
  clearTimeout(captionTimer);
  dom.bcKicker.textContent = ev.kicker || '';
  dom.bcTitle.textContent = ev.title || '';
  dom.bcSub.textContent = ev.sub || '';
  dom.bossCaption.setAttribute('aria-hidden', 'false');
  dom.bossCaption.classList.remove('on');
  void dom.bossCaption.offsetWidth;
  dom.bossCaption.classList.add('on');
  const hold = ev.hold ?? 3.4;
  if (hold > 0) {
    captionTimer = setTimeout(() => {
      dom.bossCaption.classList.remove('on');
      dom.bossCaption.setAttribute('aria-hidden', 'true');
    }, hold * 1000);
  }
}

function glitchScreen(power = 1) {
  if (!dom.bossGlitch) return;
  dom.bossGlitch.classList.remove('on');
  void dom.bossGlitch.offsetWidth;
  dom.bossGlitch.classList.add('on');
  clearTimeout(glitchTimer);
  glitchTimer = setTimeout(() => dom.bossGlitch.classList.remove('on'), 340);
}

// ---------------------------------------------------------------- intention HUD
const HEARTBEAT_Y = ['70%', '50%', '30%'];
const HEARTBEAT_POS = ['bottom', 'middle', 'top'];
function setHeartbeatPosition(index) {
  if (!dom.heartbeat) return;
  const i = ((index % 3) + 3) % 3;
  dom.heartbeat.style.setProperty('--hb-y', HEARTBEAT_Y[i]);
  dom.heartbeat.dataset.beat = String(i);
  dom.heartbeat.dataset.position = HEARTBEAT_POS[i];
}

function paintGuilt() {
  const value = Math.max(0, Math.min(100, intent.fakeGuilt ? intent.fakeValue : intent.guilt));
  if (dom.guiltFill) dom.guiltFill.style.width = value.toFixed(1) + '%';
  if (dom.guiltPct) dom.guiltPct.textContent = String(Math.round(value));
}

function setIntentNotesHidden(on) {
  if (intent.notesHidden === on) return;
  intent.notesHidden = on;
  scene.setIntentNoteLayerHidden(on);
}

function showIntentText(text, sub = '', hold = 3.2) {
  if (!dom.intentText) return;
  clearTimeout(intentTextTimer);
  const span = dom.intentText.querySelector('span');
  if (span) {
    span.textContent = text || 'INTENTIONS';
    span.setAttribute('data-text', text || 'INTENTIONS');
  }
  if (dom.intentTextSub) dom.intentTextSub.textContent = sub || '';
  dom.intentText.classList.remove('on');
  void dom.intentText.offsetWidth;
  dom.intentText.classList.add('on');
  if (hold > 0) {
    intentTextTimer = setTimeout(() => dom.intentText.classList.remove('on'), hold * 1000);
  }
}

function clearIntentClasses() {
  for (const cls of ['guilt-on', 'guilt-fake', 'heartbeat-on', 'static-on', 'static-heavy',
    'distort-on', 'bright-on', 'intent-whiteout', 'intent-black', 'intent-yellow', 'intent-glitch']) {
    document.body.classList.remove(cls);
  }
  dom.heartbeat?.classList.remove('on', 'beat');
  dom.intentText?.classList.remove('on');
  dom.whiteout?.classList.remove('on');
  dom.yellow?.classList.remove('on');
  dom.rainbow?.classList.remove('on');
  dom.syncEl?.classList.remove('rainbow');
}

function resetIntentHud() {
  clearTimeout(intentTextTimer);
  clearIntentClasses();
  hideStoryCard();
  intent.phase = 'off';
  intent.guiltOn = false;
  intent.guilt = 100;
  intent.fakeGuilt = false;
  intent.fakeValue = 14;
  intent.fakeBase = 14;
  intent.fakeStart = 0;
  intent.heartOn = false;
  intent.heartBpm = 150;
  intent.hbAcc = 0;
  intent.hbBeat = -1;
  intent.screenGlitch = false;
  intent.glitchAcc = 0;
  intent.forceSync = false;
  if (dom.heartbeat) {
    dom.heartbeat.classList.remove('on', 'beat');
    dom.heartbeat.style.setProperty('--hb-y', '70%');
    dom.heartbeat.dataset.beat = '0';
    dom.heartbeat.dataset.position = 'bottom';
  }
  if (intent.notesHidden) {
    intent.notesHidden = false;
    document.body.classList.remove('intent-field-hidden');
    scene.setIntentNoteLayerHidden(false);
  }
  if (dom.guiltCopy) dom.guiltCopy.textContent = 'CONSISTENT PERFECTS KEEP IT FULL';
  paintGuilt();
}

function applyIntentHud(ev) {
  const on = ev.on !== false;
  switch (ev.hud) {
    case 'clear':
      clearIntentClasses();
      intent.guiltOn = false;
      intent.fakeGuilt = false;
      intent.heartOn = false;
      intent.screenGlitch = false;
      intent.forceSync = false;
      if (intent.notesHidden) setIntentNotesHidden(false);
      break;
    case 'black':
      // The 3D stage itself goes to black for the guilt sections; the class
      // only tints the HUD so the lanes stay readable on the pure void.
      document.body.classList.toggle('intent-black', on);
      break;
    case 'guilt':
      intent.guiltOn = on;
      intent.fakeGuilt = false;
      if (on) intent.guilt = ev.value ?? 100;
      document.body.classList.toggle('guilt-on', on);
      document.body.classList.remove('guilt-fake');
      if (dom.guiltCopy) dom.guiltCopy.textContent = 'CONSISTENT PERFECTS KEEP IT FULL';
      paintGuilt();
      break;
    case 'fakeGuilt':
      intent.fakeGuilt = on;
      intent.guiltOn = on;
      if (on) {
        intent.fakeBase = ev.value ?? 14;
        intent.fakeValue = intent.fakeBase;
        intent.fakeStart = audio.time;
      }
      document.body.classList.toggle('guilt-fake', on);
      document.body.classList.toggle('guilt-on', on);
      if (dom.guiltCopy) dom.guiltCopy.textContent = 'IT WILL NOT REFILL';
      paintGuilt();
      break;
    case 'heartbeat':
      intent.heartOn = on;
      if (ev.bpm) intent.heartBpm = ev.bpm;
      intent.hbAcc = 0;
      if (on) {
        intent.hbBeat = -1;
        setHeartbeatPosition(0);
      } else {
        intent.hbBeat = -1;
      }
      dom.heartbeat?.classList.toggle('on', on);
      document.body.classList.toggle('heartbeat-on', on);
      break;
    case 'glitch':
      intent.screenGlitch = on;
      document.body.classList.toggle('intent-glitch', on);
      break;
    case 'text':
      if (selectedTrack.theme === 'intention'
        && String(ev.text || '').trim().toUpperCase() !== 'INTENTION') break;
      if (on) showIntentText(ev.text, ev.sub, ev.hold ?? 3.2);
      else dom.intentText?.classList.remove('on');
      break;
    case 'static':
      document.body.classList.toggle('static-on', on);
      document.body.classList.toggle('static-heavy', on && (ev.power ?? 0) >= 0.9);
      // The memory movement keeps a thin, transparent veil; the later STATIC
      // section is the one that thickens into real interference.
      document.body.classList.toggle('static-soft', on && (ev.power ?? 0) < 0.9);
      break;
    case 'distort':
      document.body.classList.toggle('distort-on', on);
      break;
    case 'bright':
      document.body.classList.toggle('bright-on', on);
      break;
    case 'white':
      dom.whiteout?.classList.toggle('on', on);
      document.body.classList.toggle('intent-whiteout', on);
      break;
    case 'notes':
      // Keep the silent false-guilt window visually empty. DAWN's clear event
      // turns the note layer back on at 204.5.
      setIntentNotesHidden(!on);
      break;
    case 'yellow':
      document.body.classList.toggle('intent-yellow', on);
      dom.yellow?.classList.toggle('on', on);
      break;
    case 'rainbow':
      intent.forceSync = on;
      dom.syncEl?.classList.toggle('rainbow', on);
      dom.rainbow?.classList.toggle('on', on);
      if (on) dom.energy.style.height = '100%';
      break;
    default:
      break;
  }
}

function applyIntentEvent(ev) {
  if (ev.mode === 'phase') {
    intent.phase = ev.phase;
    scene.setIntentionPhase(ev.phase);
    // Only the DAWN boundary changes note visibility. The original INTENTION
    // dawn is note-less; the CHAOS remix keeps DAWN playable to the fade. Other
    // phases must not undo the silent false-guilt note-layer hide.
    if (ev.phase === 'dawn') setIntentNotesHidden(!chart.song.chaos);
    return;
  }
  if (ev.mode === 'hud') applyIntentHud(ev);
}

function intentJudged(kind) {
  if (!intent.guiltOn || intent.fakeGuilt) return;
  const gain = (kind === 'perfectPlus' || kind === 'perfect') ? 1.35
    : kind === 'great' ? 0.95
    : kind === 'good' ? 0.5
    : kind === 'bad' ? -2.2
    : -6;
  intent.guilt = Math.max(mods.noFail ? 1 : 0, Math.min(100, intent.guilt + gain));
  paintGuilt();
}

function updateIntent(dt, t) {
  if (intent.guiltOn && !intent.fakeGuilt) {
    // The bar drains faster while a stream is coming and slows down when the
    // chart thins out, so sparse phrases never punish the player for waiting.
    let ahead = 0;
    for (const n of noteObjects) {
      if (n.state === 'pending' && n.data.t >= t && n.data.t < t + 2.4) ahead++;
    }
    const density = ahead / 2.4;
    const drain = 0.5 + Math.min(1.5, density * 0.55);
    intent.guilt = Math.max(mods.noFail ? 1 : 0, Math.min(100, intent.guilt - drain * dt));
    paintGuilt();
  }
  if (intent.fakeGuilt) {
    // Tie the decorative drain to the song clock, not frame time, so it still
    // reaches the shatter point on slow devices.
    const age = Math.max(0, audio.time - intent.fakeStart);
    intent.fakeValue = Math.max(2.6, intent.fakeBase - age * 0.5);
    paintGuilt();
  }
  if (intent.heartOn) {
    intent.hbAcc += dt;
    const interval = 60 / Math.max(40, intent.heartBpm);
    if (intent.hbAcc >= interval) {
      intent.hbAcc %= interval;
      // bottom → middle → top on successive beats, then repeat. The CSS
      // transition carries the line between positions while the ripple and
      // ECG flash fire on the beat itself.
      intent.hbBeat = (intent.hbBeat + 1) % 3;
      setHeartbeatPosition(intent.hbBeat);
      const el = dom.heartbeat;
      if (el) {
        // Restart the beat animation without forcing a synchronous layout.
        // The CSS animations are transform/opacity driven; a one-frame gap is
        // enough to replay them and avoids the full-screen reflow that used to
        // hitch the game on every heartbeat.
        el.classList.remove('beat');
        setTimeout(() => { if (intent.heartOn) el.classList.add('beat'); }, 18);
      }
    }
  } else {
    intent.hbAcc = 0;
  }
  if (intent.screenGlitch) {
    intent.glitchAcc += dt;
    if (intent.glitchAcc > 0.52 + Math.random() * 0.4) {
      intent.glitchAcc = 0;
      scene.bossGlitch(0.32 + Math.random() * 0.3);
      glitchScreen(0.45);
    }
  }
}

function updateSection(sec, force = false) {
  if (!sec || (!force && sec === currentSection)) return;
  currentSection = sec;
  scene.setSection(sec);
  if (sec.bpm) scene.setTempo(sec.bpm, sec.beatOffset ?? 0);
  noteSpeed = SPEED * settings.noteSpeed * (sec.noteSpeed || 1);
  dom.section.textContent = sec.name;
  dom.keys.textContent = sec.keys;
  if (dom.hudBpm && sec.bpm) dom.hudBpm.textContent = `${Number(sec.bpm).toFixed(1).replace(/\.0$/, '')} BPM`;
  const active = new Set(activeLanesFor(sec.keys));
  for (const pad of dom.pads) {
    const lane = Number(pad.dataset.lane);
    const live = active.has(lane);
    pad.classList.toggle('active', live);
    pad.classList.toggle('sleep', !live);
    pad.setAttribute('aria-hidden', String(!live));
    pad.tabIndex = live ? 0 : -1;
  }
  document.documentElement.style.setProperty('--cyan', sec.color);
  document.documentElement.style.setProperty('--magenta', sec.accent);
  if (!force) {
    // The boss overture uses full-screen title cards instead of lane toasts.
    if (!(selectedTrack.boss && sec.intro)) toast(`${sec.name} // ${sec.keys} LANES`, 1100);
    scene.state.shake = Math.min(0.12, scene.state.shake + 0.035);
  }
}

function findSection(t) {
  const ss = chart.sections;
  for (let i = ss.length - 1; i >= 0; i--) {
    if (t >= ss[i].start) return { index: i, sec: ss[i] };
  }
  return { index: 0, sec: ss[0] };
}

// ---------------------------------------------------------------- judging
function judgeHit(note, offset) {
  const kind = judgeKindFor(offset);
  const timing = timingForOffset(offset);
  const perfect = kind === 'perfectPlus' || kind === 'perfect';

  stats[kind]++;
  stats.judged++;
  stats.weight += WEIGHT[kind];
  stats.health = Math.min(100, stats.health + (perfect ? 1.1 : kind === 'great' ? .8 : kind === 'good' ? .4 : -1.6));
  intentJudged(kind);

  if (kind === 'bad') {
    setCombo(0, false);
  } else {
    setCombo(stats.combo + 1);
  }

  if (note.type === 'hold') {
    note.state = 'holding';
    note.endTime = note.data.t + note.data.dur;
    note.tickAt = audio.time;
    note.head.visible = false;
    holdNote[note.lane] = note;
  } else {
    note.state = 'done';
    note.group.visible = false;
  }

  showJudge(kind, judgeLabel(kind), timing);
  scene.hitFx(note.lane, kind);
  audio.click(note.lane, kind === 'perfectPlus' ? 0.56 : perfect ? 0.52 : 0.38);
  // Full-combo means no BAD and no MISS, so SUDDEN FAIL ends on a BAD.
  // ASTONISHING PLAY demands perfection: ANY judgement below PERFECT/PERFECT+
  // (GREAT, GOOD, BAD, or a later MISS) immediately ends the run.
  if (mods.perfectPlay && !perfect) startGameOver();
  else if (mods.suddenFail && kind === 'bad') startGameOver();
}

function missNote(note) {
  if (note.state !== 'pending') return;
  note.state = 'miss';
  note.group.visible = false;
  stats.miss++;
  stats.judged++;
  stats.health = Math.max(mods.noFail ? 1 : 0, stats.health - 5);
  setCombo(0, false);
  showJudge('miss', 'MISS');
  scene.missFx(note.lane);
  audio.thud();
  intentJudged('miss');
  if (mods.suddenFail || mods.perfectPlay) startGameOver();
}

function dropHold(note) {
  if (note.state !== 'holding') return;
  note.state = 'dropped';
  note.group.visible = false;
  holdNote[note.lane] = null;
  stats.dropped++;
  stats.miss++;
  stats.judged++;
  stats.health = Math.max(mods.noFail ? 1 : 0, stats.health - 4);
  setCombo(0, false);
  showJudge('miss', 'HOLD LOST');
  scene.missFx(note.lane);
  audio.thud();
  intentJudged('miss');
  if (mods.suddenFail || mods.perfectPlay) startGameOver();
}

function completeHold(note) {
  if (note.state !== 'holding') return;
  note.state = 'done';
  note.group.visible = false;
  holdNote[note.lane] = null;
  stats.health = Math.min(100, stats.health + 1.2);
  scene.pressFx(note.lane);
  scene.hitFx(note.lane, 'great');
}

function nearestNote(t, lane = null) {
  let best = null;
  let bestAbs = Infinity;
  for (const n of noteObjects) {
    if (n.state !== 'pending') continue;
    if (lane !== null && n.lane !== lane) continue;
    const d = t - n.data.t;
    if (d < -EARLY_WINDOW || d > HIT_WINDOW) continue;
    const a = Math.abs(d);
    // `<` (not `<=`) keeps the first note on a tied chord: the next finger
    // then claims the second one instead of stacking both on one tap.
    if (a < bestAbs - 1e-6) { bestAbs = a; best = n; }
  }
  return best;
}

function flashPad(lane) {
  const pad = dom.pads[lane];
  if (!pad) return;
  pad.classList.add('pressed');
  clearTimeout(padFlashTimers[lane]);
  padFlashTimers[lane] = setTimeout(() => pad.classList.remove('pressed'), 90);
}

function hitNote(note, t) {
  flashPad(note.lane);
  scene.pressFx(note.lane);
  judgeHit(note, t - note.data.t);
}

// Global tap: ignores the lane under the finger and always takes the single
// note closest to the timing line.
function pressGlobal() {
  if (gameState !== 'playing' || secretIntro) return;
  const t = audio.time;
  if (t < 0) return;
  const best = nearestNote(t);
  if (!best) {
    audio.click(3, 0.07);
    return;
  }
  hitNote(best, t);
}

// Kept for automated tests and the keyboard fallback: a lane-scoped tap still
// takes only one note.
function pressLane(lane) {
  if (gameState !== 'playing' || secretIntro) return;
  const t = audio.time;
  if (t < 0) return;
  const best = nearestNote(t, lane);
  if (!best) {
    scene.pressFx(lane);
    audio.click(lane, 0.1);
    return;
  }
  hitNote(best, t);
}

function releaseHolds() {
  if (settings.autoplay) return;
  if (gameState !== 'playing' || inputHeld()) return;
  const active = holdNote.filter((n) => n && n.state === 'holding');
  for (const n of active) {
    holdNote[n.lane] = null;
    if (audio.time < n.endTime - 0.12) dropHold(n);
    else completeHold(n);
  }
}

function releaseLane(lane) {
  if (gameState !== 'playing') return;
  const n = holdNote[lane];
  if (!n) return;
  // Another finger or key still held keeps every active hold alive.
  if (touching()) return;
  holdNote[lane] = null;
  if (audio.time < n.endTime - 0.12) dropHold(n);
  else completeHold(n);
}

// ---------------------------------------------------------------- pendulum
// The STASIS gimmick is judged separately from the lane notes: the bob crosses
// the centre on a fixed swing grid, and the player taps the centre target.
function startPendulum(ev) {
  if (!swingNotes.length) return;
  swingMode = true;
  scene.startPendulum({
    start: ev.t,
    period: ev.period ?? 2.4146,
    amplitude: ev.amplitude ?? 0.42,
    times: swingNotes.map((n) => n.t),
  });
  document.body.classList.add('pendulum');
  dom.centerPad.classList.add('show');
  dom.centerPad.setAttribute('aria-hidden', 'false');
  alignCenterPad();
  toast('STASIS // TAP THE CENTRE', 1800);
}

function endPendulum() {
  swingMode = false;
  scene.stopPendulum();
  document.body.classList.remove('pendulum');
  if (dom.centerPad) {
    dom.centerPad.classList.remove('show', 'pressed');
    dom.centerPad.setAttribute('aria-hidden', 'true');
  }
}

function alignCenterPad() {
  if (!swingMode || !dom.centerPad) return;
  const p = scene.pendulumTargetScreen();
  const size = Math.max(140, p.radius * 2);
  dom.centerPad.style.left = p.x.toFixed(1) + 'px';
  dom.centerPad.style.top = p.y.toFixed(1) + 'px';
  dom.centerPad.style.width = size.toFixed(1) + 'px';
  dom.centerPad.style.height = size.toFixed(1) + 'px';
}

function judgeSwing(note, offset) {
  const kind = judgeKindFor(offset);
  const timing = timingForOffset(offset);
  const perfect = kind === 'perfectPlus' || kind === 'perfect';

  note.state = 'done';
  stats[kind]++;
  stats.judged++;
  stats.weight += WEIGHT[kind];
  stats.health = Math.min(100, stats.health + (perfect ? 1.2 : kind === 'great' ? .9 : kind === 'good' ? .5 : -1.4));

  if (kind === 'bad') setCombo(0, false);
  else setCombo(stats.combo + 1);

  showJudge(kind, judgeLabel(kind), timing);
  scene.swingResolve(note.index, 'hit');
  audio.click(3, kind === 'perfectPlus' ? 0.6 : perfect ? 0.56 : 0.4);
  if (mods.perfectPlay && !perfect) startGameOver();
  else if (mods.suddenFail && kind === 'bad') startGameOver();
}

function missSwing(note) {
  if (note.state !== 'pending') return;
  note.state = 'miss';
  stats.miss++;
  stats.judged++;
  stats.health = Math.max(mods.noFail ? 1 : 0, stats.health - 5);
  setCombo(0, false);
  showJudge('miss', 'MISS');
  scene.swingResolve(note.index, 'miss');
  audio.thud();
  if (mods.suddenFail || mods.perfectPlay) startGameOver();
}

function updateSwing(t) {
  if (!swingMode) return;
  for (const n of swingNotes) {
    if (n.state === 'pending' && t > n.t + HIT_WINDOW) missSwing(n);
  }
}

function swingTap() {
  if (gameState !== 'playing' || !swingMode) return;
  const t = audio.time;
  let best = null;
  let bestAbs = Infinity;
  for (const n of swingNotes) {
    if (n.state !== 'pending') continue;
    const d = t - n.t;
    if (d < -EARLY_WINDOW || d > HIT_WINDOW) continue;
    const a = Math.abs(d);
    if (a < bestAbs) { bestAbs = a; best = n; }
  }
  if (!best) {
    scene.swingWhiff();
    audio.click(3, 0.1);
    return;
  }
  judgeSwing(best, t - best.t);
}

// ---------------------------------------------------------------- note render
const SPEED = 8.4;
let noteSpeed = SPEED;

function updateNotes(t) {
  const ns = scene.noteScale;
  for (const n of noteObjects) {
    if (n.state === 'pending') {
      const y = (n.data.t - t) * noteSpeed;
      if (n.free) {
        // Boss notes fly along a curved stage-space path and converge on the
        // lane ring exactly at the hit line.
        const pose = scene.freeNotePose(n.lane, y, n.index);
        n.group.position.set(pose.x, pose.y, pose.z);
      } else if (n.data.converge) {
        // PLANET DROP mirrored doubles bow inward toward the centre lanes on
        // approach while landing exactly on their own lane ring at y = 0.
        const pose = scene.convergePose(n.lane, y, n.index);
        n.group.position.set(pose.x, pose.y, pose.z);
      } else {
        // local lane space: the lane frame supplies the diagonal world position
        n.group.position.set(0, y, 0.24);
      }
      const visible = y < 14.5 && y > -1.3;
      n.group.visible = visible;
      const phase = n.index * 1.37;
      // The note breathes on its own phase and tightens/flares as it reaches
      // the hit ring, so the approach reads as a living hit-circle rather than
      // a static sprite sliding down the lane.
      const near = Math.max(0, 1 - Math.abs(y) / 2.6);
      const breathe = Math.sin(t * 3.2 + phase);
      const headScale = (1.02 + 0.04 * breathe + near * 0.12) * ns;
      n.head.visible = true;
      n.head.scale.set(headScale, headScale, 1);
      n.head.material.rotation = Math.sin(t * 0.9 + phase) * 0.05;
      if (n.halo) {
        n.halo.visible = visible;
        const haloScale = (1.72 + 0.2 * Math.sin(t * 2.4 + phase * 1.7) + near * 0.72) * ns;
        n.halo.scale.set(haloScale, haloScale, 1);
        n.halo.material.opacity = (0.28 + 0.12 * breathe + near * 0.34) * (n.free ? 0.8 : 1);
      }
      if (n.orbit) {
        n.orbit.visible = visible;
        const orbitScale = (1.26 + 0.07 * Math.sin(t * 2.1 + phase) + near * 0.2) * ns;
        n.orbit.scale.set(orbitScale, orbitScale, 1);
        n.orbit.material.rotation = t * (n.free ? 1.35 : 0.95) * (n.index % 2 ? -1 : 1) + phase;
        n.orbit.material.opacity = (0.42 + near * 0.4) * (n.free ? 0.85 : 1);
      }
      if (n.body) {
        const len = n.data.dur * noteSpeed;
        const shimmer = Math.sin(t * 4.2 + phase);
        n.body.visible = visible;
        n.tail.visible = visible;
        n.body.scale.set((0.52 + 0.03 * shimmer) * ns, len, 1);
        n.body.position.y = len / 2;
        n.body.material.rotation = n.free ? 0 : -scene.laneScreenAngle(n.lane);
        n.body.material.opacity = 0.64 + 0.14 * shimmer;
        const tailScale = (0.68 + 0.05 * Math.sin(t * 3.6 + phase)) * ns;
        n.tail.scale.set(tailScale, tailScale, 1);
        n.tail.position.y = len;
        n.tail.material.rotation = t * 1.1 * (n.index % 2 ? -1 : 1);
        n.tail.material.opacity = 0.78 + 0.14 * Math.sin(t * 5 + phase);
      }
      if (t > n.data.t + HIT_WINDOW && gameState === 'playing') missNote(n);
    } else if (n.state === 'holding') {
      if (!settings.autoplay && !held[n.lane] && !touching()) { dropHold(n); continue; }
      if (t >= n.endTime - 0.02) {
        completeHold(n);
        continue;
      }
      const remain = Math.max(0, (n.endTime - t) * noteSpeed);
      n.group.visible = true;
      if (n.free) {
        const pose = scene.freeNotePose(n.lane, 0, n.index);
        n.group.position.set(pose.x, 0.02, pose.z);
      } else {
        n.group.position.set(0, 0.02, 0.24);
      }
      n.head.visible = false;
      const heldPulse = 0.5 + 0.5 * Math.sin(t * 9);
      if (n.halo) {
        n.halo.visible = true;
        const haloScale = (1.55 + 0.2 * heldPulse) * ns;
        n.halo.scale.set(haloScale, haloScale, 1);
        n.halo.material.opacity = 0.48 + 0.24 * heldPulse;
      }
      if (n.orbit) {
        n.orbit.visible = true;
        const orbitScale = (1.18 + 0.08 * Math.sin(t * 7)) * ns;
        n.orbit.scale.set(orbitScale, orbitScale, 1);
        n.orbit.material.rotation = t * 2.4;
        n.orbit.material.opacity = 0.62 + 0.2 * heldPulse;
      }
      if (n.body) {
        const shimmer = Math.sin(t * 8);
        n.body.visible = remain > 0.03;
        n.body.scale.set((0.54 + 0.04 * shimmer) * ns, remain, 1);
        n.body.position.y = remain / 2;
        n.body.material.rotation = n.free ? 0 : -scene.laneScreenAngle(n.lane);
        n.body.material.opacity = 0.78 + 0.16 * shimmer;
        n.tail.visible = remain > 0.4;
        const tailScale = (0.7 + 0.06 * shimmer) * ns;
        n.tail.scale.set(tailScale, tailScale, 1);
        n.tail.position.y = remain;
        n.tail.material.rotation = t * 2.2;
        n.tail.material.opacity = 0.82 + 0.14 * shimmer;
      }
      if (t > n.tickAt) {
        n.tickAt = t + 0.12;
        stats.health = Math.min(100, stats.health + 0.06);
      }
    } else {
      n.group.visible = false;
    }
  }
}

// Autoplay performs the same hit path as the player, one frame before the
// note passes the line, so it produces honest PERFECT+ judgements in demos.
function autoPlayStep(t) {
  if (!settings.autoplay) return;
  if (gameState !== 'playing') return;
  if (swingMode) {
    for (const n of swingNotes) {
      if (n.state === 'pending' && t >= n.t - 0.004) judgeSwing(n, 0);
    }
  }
  for (const n of noteObjects) {
    if (n.state === 'pending' && t >= n.data.t - 0.004) hitNote(n, n.data.t);
  }
}

// ---------------------------------------------------------------- game flow
function showReady() {
  const el = dom.ready;
  if (!el) return;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  el.setAttribute('aria-hidden', 'false');
}
function hideReady() {
  clearTimeout(readyTimer);
  readyTimer = 0;
  dom.ready?.classList.remove('show');
  dom.ready?.setAttribute('aria-hidden', 'true');
}

async function startGame() {
  if (!audio.loaded) return;
  if (gameState === 'ready') return;
  audio.stopPreview();
  audio.stopResultMusic?.();
  const token = ++readyToken;
  resultToken++;
  hideCelebration();
  hideReady();
  dom.modScreen?.classList.remove('show');
  dom.modScreen?.setAttribute('aria-hidden', 'true');
  dom.modBtn?.setAttribute('aria-expanded', 'false');
  dom.settingsScreen?.classList.remove('show');
  dom.settingsScreen?.setAttribute('aria-hidden', 'true');
  dom.settingsBtn?.setAttribute('aria-expanded', 'false');
  dom.storyScreen?.classList.remove('show');
  dom.storyScreen?.setAttribute('aria-hidden', 'true');
  dom.partnerScreen?.classList.remove('show');
  dom.partnerScreen?.setAttribute('aria-hidden', 'true');
  dom.partnerChangeBtn?.setAttribute('aria-expanded', 'false');
  dom.partnerMobileBtn?.setAttribute('aria-expanded', 'false');
  dom.start.classList.remove('show');
  dom.result.classList.remove('show');
  dom.resultLoading.classList.remove('show');
  dom.pause.classList.remove('show');
  // Resume the audio context inside the click gesture before the two-second
  // READY lead-in, otherwise mobile browsers may keep it suspended afterwards.
  // Fire-and-forget: resume() can take a moment on slow devices, and the READY
  // lead-in itself gives it time to settle before the transport starts.
  audio.unlock().catch(() => {});
  if (token !== readyToken) return;
  document.body.classList.toggle('chaos-mode', isChaos());
  hideCaption();
  hideStoryCard();
  dom.bossGlitch?.classList.remove('on');
  if (selectedTrack.boss && !isChaos()) {
    scene.setBoss('intro', selectedTrack.theme || 'untouchable');
    setBossIntro(true);
  } else if (selectedTrack.boss) {
    // CHAOS has no overture: the chart opens on the playfield with notes and
    // the flying particle layer already live.
    scene.setBoss('play', 'intention');
    setBossIntro(false);
  } else {
    scene.setBoss('off', selectedTrack.theme || 'untouchable');
    setBossIntro(false);
  }
  // setBoss('off') resets the stage palette to 'normal', so re-apply the
  // selected theme after it. Without this, Sleeve loses its scarlet lane
  // palette (and its shard hit effects) for the entire run.
  scene.setTheme?.(selectedTrack.theme || 'untouchable');
  setIntentPresentation(selectedTrack.theme === 'intention', !isChaos());
  resetGame();
  if (isChaos()) {
    scene.setBoss('play', 'intention');
    scene.setChaos?.(true);
    // CHAOS starts inside the storm: no void/overture field hide survives a
    // retry, and the stage is already in its chaos phase on the first frame.
    scene.setIntentFieldHidden(false);
    scene.setIntentNoteLayerHidden(false);
    scene.setIntentionPhase('chaos');
  } else {
    scene.setChaos?.(false);
  }
  // The secret starts at 0:01.5 of its audio with no READY lead-in. Its first
  // 34.5 seconds are a corrupted-city cutscene (static, camera, destruction)
  // with no notes or HUD; at 36s the field resets and the chart begins while
  // the background animation keeps running.
  const isSecret = !!selectedTrack.secret;
  const secretStart = isSecret ? (selectedTrack.secretStart ?? 1.5) : 0;
  const introEnd = isSecret ? (selectedTrack.secretIntroEnd ?? 36) : 0;
  const hasSecretIntro = isSecret && secretStart < introEnd;
  secretIntroEnd = introEnd;
  secretIntroCardCursor = 0;
  clearTimeout(secretStaticTimer);
  secretStaticTimer = 0;
  setSecretIntro(hasSecretIntro);
  if (isSecret) {
    gameState = 'starting';
    document.body.classList.add('playing');
    if (hasSecretIntro) {
      scene.setPreviewLanes(new Set());
      dom.hud.classList.add('hidden');
      dom.hud.setAttribute('aria-hidden', 'true');
    } else {
      dom.hud.classList.remove('hidden');
      dom.hud.setAttribute('aria-hidden', 'false');
    }
  } else {
    // READY: a full two-second animated lead-in before the chart transport starts.
    gameState = 'ready';
    document.body.classList.remove('playing');
    dom.hud.classList.add('hidden');
    dom.hud.setAttribute('aria-hidden', 'true');
    showReady();
    await new Promise((resolve) => { readyTimer = setTimeout(resolve, 2000); });
    if (token !== readyToken || gameState !== 'ready') return;
    hideReady();
    gameState = 'starting';
    dom.hud.classList.remove('hidden');
    dom.hud.setAttribute('aria-hidden', 'false');
    document.body.classList.add('playing');
  }
  try {
    await audio.start(secretStart, { fadeStart: selectedTrack.fadeStart, fadeEnd: selectedTrack.fadeEnd });
    if (token !== readyToken) return;
    gameState = 'playing';
    if (isSecret) {
      // 0:01.5 static glitch, synced to the new track's first beat.
      triggerSecretStatic(token);
      if (!hasSecretIntro) toast(`LISTEN // ${chart.sections[0].keys} LANES`, 1500);
    } else if (!selectedTrack.boss) {
      toast(`LISTEN // ${chart.sections[0].keys} LANES`, 1500);
    }
  } catch (err) {
    console.error(err);
    if (token !== readyToken) return;
    gameState = 'menu';
    clearTimeout(secretStaticTimer);
    secretStaticTimer = 0;
    setSecretIntro(false);
    dom.secretUnlock?.classList.remove('on', 'static', 'beat');
    dom.secretUnlock?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('playing', 'secret-unlock');
    dom.hud.classList.add('hidden');
    dom.start.classList.add('show');
    dom.startLabel.textContent = 'AUDIO ERROR';
    toast('AUDIO COULD NOT START', 3000);
  }
}

function pauseGame() {
  if (gameState !== 'playing') return;
  gameState = 'paused';
  audio.stopPreview();
  audio.pause();
  dom.pause.classList.add('show');
}

async function resumeGame() {
  if (gameState !== 'paused') return;
  audio.resume();
  dom.pause.classList.remove('show');
  gameState = 'playing';
}

function quitToMenu() {
  resultToken++;
  readyToken++;
  secretTransitionToken++;
  clearTimeout(secretStaticTimer);
  secretStaticTimer = 0;
  hideReady();
  hideCelebration();
  audio.stopStinger();
  audio.stopResultMusic?.();
  setSecretIntro(false);
  dom.secretUnlock?.classList.remove('on', 'static', 'beat');
  dom.secretUnlock?.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('secret-unlock');
  dom.settingsScreen?.classList.remove('show');
  dom.settingsScreen?.setAttribute('aria-hidden', 'true');
  dom.settingsBtn?.setAttribute('aria-expanded', 'false');
  dom.partnerScreen?.classList.remove('show');
  dom.partnerScreen?.setAttribute('aria-hidden', 'true');
  dom.partnerChangeBtn?.setAttribute('aria-expanded', 'false');
  dom.partnerMobileBtn?.setAttribute('aria-expanded', 'false');
  setPartnerZoom(false);
  gameState = 'menu';
  gameOver.active = false;
  gameOver.finished = false;
  gameOver.elapsed = 0;
  document.body.classList.remove('game-over');
  scene.resetGameOver();
  audio.stop();
  audio.resume();
  dom.pause.classList.remove('show');
  dom.result.classList.remove('show');
  dom.resultLoading.classList.remove('show');
  dom.hud.classList.add('hidden');
  dom.hud.setAttribute('aria-hidden', 'true');
  dom.start.classList.add('show');
  document.body.classList.remove('playing');
  scene.setSection(chart.sections[0]);
  scene.setTempo(chart.song.bpm, chart.song.beatOffset);
  scene.setCity(chart.sections[0].city || 0);
  scene.setBoss(selectedTrack.boss ? 'preview' : 'off', selectedTrack.theme || 'untouchable');
  scene.setPreviewLanes(new Set());
  setBossIntro(false);
  setIntentPresentation(false);
  hideCaption();
  hideStoryCard();
  dom.bossGlitch?.classList.remove('on');
  resetIntentHud();
  scene.setChaos?.(isChaos());
  for (const n of noteObjects) n.group.visible = false;
  held.fill(false);
  holdNote.fill(null);
  touchPoints.clear();
  keysHeld.clear();
  ghostCursor = 0;
  eventCursor = 0;
  scene.clearGhosts();
  scene.clockReset();
  endPendulum();
  scene.pendulumReset();
  if (selectedTrack.id === 'chronostasis') scene.setClock('run', 0.4);
  for (const p of dom.pads) p.classList.remove('pressed', 'active', 'sleep');
  document.documentElement.style.setProperty('--cyan', '#5ee7ff');
  document.documentElement.style.setProperty('--magenta', '#ff5fd2');
  setEclipseText(false);
  syncPreview();
}

function rankFor(acc, judged, full = false, score = 0) {
  if (judged === 0) return 'F';
  // P requires exact maximum score and exact 100% accuracy.
  if (score === 1000000 && acc === 100) return 'P';
  // S+ requires a complete, no-miss/no-bad combo.
  if (full) return 'S+';
  if (acc >= 98) return 'S';
  if (acc >= 96) return 'A+';
  if (acc >= 93) return 'A';
  if (acc >= 90) return 'B+';
  if (acc >= 86) return 'B';
  if (acc >= 76) return 'C';
  if (acc >= 50) return 'D';
  return 'F';
}

function comboGraphPath(history, peak) {
  const w = 320, h = 116;
  const pts = history.length ? history : [0, 0, 0, 0];
  const max = Math.max(1, peak, ...pts);
  const step = w / Math.max(1, pts.length - 1);
  let line = '';
  for (let i = 0; i < pts.length; i++) {
    const x = i * step;
    const y = h - (pts[i] / max) * (h - 10);
    line += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  const fill = `${line}L${w} ${h}L0 ${h}Z`;
  return { line, fill };
}

function flashScreen(power = 1, amount = 1) {
  dom.flash.style.opacity = String(Math.min(0.42 * amount, (0.16 + power * 0.18) * amount));
  dom.flash.classList.add('on');
  clearTimeout(vibeTimer);
  vibeTimer = setTimeout(() => {
    dom.flash.style.opacity = '';
    dom.flash.classList.remove('on');
  }, 180);
}

function animateNumber(el, to, duration, formatter) {
  const from = 0;
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatter(Math.round(from + (to - from) * eased));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function showResults(data) {
  const { rank, acc, full, isBest, prevBest, judgeTotals } = data;
  dom.rank.innerHTML = rankGlyph(rank);
  dom.finalScore.textContent = '0000000';
  dom.finalAcc.textContent = '0.00%';
  animateNumber(dom.finalScore, data.score, 900, (n) => String(n).padStart(7, '0'));
  animateNumber(dom.fMaxCombo, data.maxCombo, 700, (n) => String(n));
  const accStart = performance.now();
  const accTick = (now) => {
    const p = Math.min(1, (now - accStart) / 900);
    const value = acc * (1 - Math.pow(1 - p, 3));
    dom.finalAcc.textContent = value.toFixed(2) + '%';
    dom.accRing.style.setProperty('--acc', value.toFixed(2) + '%');
    if (p < 1) requestAnimationFrame(accTick);
  };
  requestAnimationFrame(accTick);

  const counts = data.counts || {};
  dom.cPerfectPlus.textContent = counts.perfectPlus || 0;
  dom.cPerfect.textContent = counts.perfect || 0;
  dom.cGreat.textContent = counts.great || 0;
  dom.cGood.textContent = counts.good || 0;
  dom.cBad.textContent = counts.bad || 0;
  dom.cMiss.textContent = counts.miss || 0;
  setMaxBadge(dom.maxResult, data.maxPenalty ?? maxPenaltyFor(counts));
  const total = Math.max(1, judgeTotals);
  dom.barPerfectPlus.style.width = (((counts.perfectPlus || 0) / total) * 100).toFixed(1) + '%';
  dom.barPerfect.style.width = (((counts.perfect || 0) / total) * 100).toFixed(1) + '%';
  dom.barGreat.style.width = (((counts.great || 0) / total) * 100).toFixed(1) + '%';
  dom.barGood.style.width = (((counts.good || 0) / total) * 100).toFixed(1) + '%';
  dom.barBad.style.width = (((counts.bad || 0) / total) * 100).toFixed(1) + '%';
  dom.barMiss.style.width = (((counts.miss || 0) / total) * 100).toFixed(1) + '%';

  const graph = comboGraphPath(comboHistory, stats.maxCombo);
  dom.comboLine.setAttribute('d', graph.line);
  dom.comboFill.setAttribute('d', graph.fill);
  dom.peakCombo.textContent = stats.maxCombo;

  dom.resultTrack.textContent = `${selectedTrack.title}${isChaos() ? ' // CHAOS' : ''}`;
  dom.resultDiff.textContent = isChaos() ? 'CHAOS' : formatChartDifficulty(chart);
  dom.resultBpm.textContent = isChaos() ? (chart.song.bpmLabel || 'CHAOS') : (selectedTrack.bpmLabel || `${selectedTrack.bpm} BPM`);
  dom.footTrack.textContent = selectedTrack.shortTitle;
  dom.footLanes.textContent = isChaos() ? '8 · 6 · 4' : selectedTrack.laneLabel;
  dom.resultTag.textContent = data.failed ? 'SIGNAL LOST // GAME OVER'
    : data.autoplay ? (data.ap ? 'AUTOPLAY // ALL PERFECT · DEMO · NOT RECORDED'
      : full ? 'AUTOPLAY // FULL COMBO · DEMO · NOT RECORDED'
      : 'AUTOPLAY // DEMO RUN · NOT RECORDED')
    : data.assisted ? (data.ap ? 'ASSISTED // ALL PERFECT · PRACTICE · NOT RECORDED'
      : full ? 'ASSISTED // FULL COMBO · PRACTICE · NOT RECORDED'
      : 'ASSISTED RUN // PRACTICE · NOT RECORDED')
    : data.ap ? 'ALL PERFECT // FIELD MASTERED'
    : full ? 'FULL COMBO // FIELD MASTERED'
    : !data.cleared ? 'SIGNAL LOST // TRY AGAIN'
    : isChaos() ? 'CHAOS // OCEAN BROKEN OPEN'
    : selectedTrack.boss ? (selectedTrack.clearTag || 'THE UNTOUCHABLE // FELLED')
    : 'CLEARED // SIGNAL COMPLETE';
  dom.fcBadge.classList.toggle('on', full);
  dom.fcBadge.classList.toggle('ap', !!data.ap);
  dom.fcBadge.textContent = data.ap ? 'ALL PERFECT' : 'FULL COMBO';
  dom.bestBadge.classList.toggle('on', isBest);

  const best = bestMap[bestIdFor()] || null;
  const prog = progressMap[bestIdFor()] || null;
  const marks = prog ? (prog.ap ? 'AP' : prog.fc ? 'FC' : '') : '';
  dom.bestNote.innerHTML = best
    ? `${String(best.score).padStart(7, '0')} · ${best.rank || '—'}${marks ? ` · ${marks}` : ''}`
    : (data.autoplay || data.assisted ? (marks || 'NOT RECORDED') : (marks || 'FIRST RUN'));
  const gap = Math.max(0, (best?.score || 0) - data.score);
  dom.scoreDelta.textContent = data.autoplay
    ? (data.ap ? 'AUTOPLAY // ALL PERFECT' : full ? 'AUTOPLAY // FULL COMBO' : 'AUTOPLAY // NOT RECORDED')
    : data.assisted
    ? (data.ap ? 'ASSISTED // ALL PERFECT' : full ? 'ASSISTED // FULL COMBO' : 'ASSISTED // NOT RECORDED')
    : isBest
    ? (prevBest ? `NEW BEST +${String(Math.max(0, data.score - prevBest.score)).padStart(5, '0')}`
      : data.cleared ? 'FIRST CLEAR' : 'FIRST SCORE')
    : !data.scored ? 'NO SCORE RECORDED'
    : gap > 0 ? `PB GAP ${String(gap).padStart(5, '0')}` : 'PB MATCHED';

  dom.result.classList.remove('show');
  void dom.result.offsetWidth;
  dom.result.classList.add('show');
  setTimeout(() => { dom.resultLoading.classList.remove('show'); }, 60);
  dom.resultLoading.setAttribute('aria-hidden', 'true');
  audio.playResultTheme?.(data.rank, { failed: data.failed, full: data.full, ap: data.ap });
}

function startGameOver() {
  if (gameOver.active || (gameState !== 'playing' && gameState !== 'paused')) return;
  audio.stopPreview();
  setEclipseText(false);
  gameOver.active = true;
  gameOver.finished = false;
  gameOver.elapsed = 0;
  gameOver.wallStart = performance.now();
  gameOver.t0 = songTimeFor(audio.time);
  gameOver.visualT = gameOver.t0;
  gameState = 'gameover';
  audio.pitchDrop(0.5, 2.4);
  scene.startGameOver();
  document.body.classList.add('game-over');
  clearTimeout(toastTimer);
  dom.toast.classList.remove('on');
  hideCaption();
  endPendulum();
  dom.pause.classList.remove('show');
}

function updateGameOver() {
  // Wall-clock, not frame time: the sequence still lasts 3.7s on a device
  // that drops frames instead of stretching the flatline for half a minute.
  gameOver.elapsed = (performance.now() - gameOver.wallStart) / 1000;
  // The chart clock keeps moving but decelerates to a full stop. Notes that
  // were approaching the line glide in and freeze instead of snapping away.
  const p = Math.min(1, gameOver.elapsed / 2.7);
  const eased = 1 - Math.pow(1 - p, 2.3);
  gameOver.visualT = gameOver.t0 + 1.3 * eased;
  if (!gameOver.finished && gameOver.elapsed >= 3.7) {
    gameOver.finished = true;
    finishGame(true);
  }
}

function hideCelebration() {
  clearTimeout(celebrationTimer);
  celebrationTimer = 0;
  audio.stopStinger();
  const c = dom.celebration;
  if (!c) return;
  c.classList.remove('show', 'is-clear', 'is-fc', 'is-ap');
  c.setAttribute('aria-hidden', 'true');
  if (dom.ceStars) dom.ceStars.innerHTML = '';
  if (dom.ceBanner) dom.ceBanner.classList.remove('on');
  if (dom.ceBannerText) dom.ceBannerText.textContent = '';
}

function showCelebration(data) {
  const c = dom.celebration;
  if (!c) return;
  const ap = !!data.ap;
  const fc = !!data.full;
  const kind = ap ? 'ap' : fc ? 'fc' : 'clear';
  c.classList.remove('show', 'is-clear', 'is-fc', 'is-ap');
  c.classList.add('is-' + kind);
  if (dom.ceKicker) dom.ceKicker.textContent = ap ? 'FULL RECALL // PERFECT' : fc ? 'FULL RECALL' : 'TRACK COMPLETE';
  if (dom.ceTitle) dom.ceTitle.textContent = ap ? 'ALL PERFECT' : fc ? 'FULL COMBO' : 'CLEAR';
  if (dom.ceSub) dom.ceSub.textContent = `${isChaos() ? 'INTENTION // CHAOS' : selectedTrack.shortTitle} · ${data.acc.toFixed(2)}%`;
  if (dom.ceBanner) dom.ceBanner.classList.toggle('on', fc || ap);
  if (dom.ceBannerText) dom.ceBannerText.textContent = ap ? 'ALL PERFECT' : fc ? 'FULL COMBO' : 'TRACK CLEAR';
  // FC and AP zoom many stars out from the action; AP gets the larger gold
  // galaxy while CLEAR stays a single white ring pulse.
  const count = ap ? 54 : fc ? 36 : 0;
  if (dom.ceStars) {
    const stars = [];
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.62;
      const spread = 24 + Math.random() * 58;
      const dx = (Math.cos(a) * spread).toFixed(1);
      const dy = (Math.sin(a) * spread).toFixed(1);
      const x = (50 + Math.cos(a) * (3 + Math.random() * 7)).toFixed(1);
      const y = (50 + Math.sin(a) * (3 + Math.random() * 5)).toFixed(1);
      const size = (8 + Math.random() * (ap ? 19 : 14)).toFixed(1);
      const dur = (0.9 + Math.random() * 1.15).toFixed(2);
      const delay = (Math.random() * 0.7).toFixed(2);
      const rot = Math.round(Math.random() * 360);
      stars.push(`<span style="--x:${x}%;--y:${y}%;--dx:${dx}vmin;--dy:${dy}vmin;--s:${size}px;--d:${dur}s;--delay:${delay}s;--rot:${rot}deg"></span>`);
    }
    dom.ceStars.innerHTML = stars.join('');
  }
  c.setAttribute('aria-hidden', 'false');
  void c.offsetWidth;
  c.classList.add('show');
  if (fc || ap) audio.playStinger(FULL_RECALL_URL, 0.82);
}

function startResultLoading(data, token) {
  dom.result.classList.remove('show');
  dom.resultLoading.classList.add('show');
  dom.resultLoading.setAttribute('aria-hidden', 'false');
  dom.loadTrack.textContent = `${selectedTrack.shortTitle} // ${isChaos() ? 'CHAOS' : formatChartDifficulty(chart)}`;
  dom.loadRank.innerHTML = '';
  dom.loadProgress.style.width = '0%';
  dom.loadPct.textContent = '00%';

  const start = performance.now();
  const duration = 1650;
  const tick = (now) => {
    if (token !== resultToken) return;
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    dom.loadProgress.style.width = (eased * 100).toFixed(1) + '%';
    dom.loadPct.textContent = String(Math.round(eased * 100)).padStart(2, '0') + '%';
    if (p < 1) requestAnimationFrame(tick);
    else {
      dom.loadRank.innerHTML = rankGlyph(data.rank);
      setTimeout(() => {
        if (token === resultToken) showResults(data);
      }, 280);
    }
  };
  requestAnimationFrame(tick);
}

function setSecretIntro(active) {
  secretIntro = !!active;
  document.body.classList.toggle('secret-intro', secretIntro);
  scene.setSecretIntro?.(secretIntro);
}

function updateSecretIntro(t) {
  while (secretIntroCardCursor < SECRET_INTRO_CARDS.length
    && SECRET_INTRO_CARDS[secretIntroCardCursor].t <= t) {
    showCaption(SECRET_INTRO_CARDS[secretIntroCardCursor++]);
  }
}

function revealSecretChart() {
  setSecretIntro(false);
  secretIntroCardCursor = SECRET_INTRO_CARDS.length;
  hideCaption();
  scene.secretReveal?.();
  dom.hud.classList.remove('hidden');
  dom.hud.setAttribute('aria-hidden', 'false');
  const sec = chart.sections[0];
  updateSection(sec, true);
  toast(`${sec.name} // ${sec.keys} LANES`, 1600);
}

// The 0:01.5 screen glitch: black cut + one beat of music-synced TV static
// over the new track, then the corrupted city is revealed underneath.
function triggerSecretStatic(token) {
  clearTimeout(secretStaticTimer);
  secretStaticTimer = 0;
  dom.secretUnlock?.classList.add('on', 'static', 'beat');
  dom.secretUnlock?.setAttribute('aria-hidden', 'false');
  document.body.classList.add('secret-unlock');
  audio.playStaticBurst?.({ bpm: 90, duration: 0.78, volume: 0.32, delay: 0.12 });
  secretStaticTimer = setTimeout(() => {
    secretStaticTimer = 0;
    if (token !== readyToken) return;
    dom.secretUnlock?.classList.remove('beat', 'static', 'on');
    dom.secretUnlock?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('secret-unlock');
  }, 1180);
}

function cancelSecretTransition() {
  secretTransitionToken++;
  clearTimeout(secretStaticTimer);
  secretStaticTimer = 0;
  dom.secretUnlock?.classList.remove('on', 'static', 'beat');
  dom.secretUnlock?.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('secret-unlock');
}

// Unlocking the hidden track is a hard cut: black screen, one beat of
// music-synced static at 0:01.5, then straight into NO TRICK LEFT with no
// READY card. startGame owns the 1.5s static and the 36s chart reveal.
async function playSecretUnlockTransition() {
  const token = ++secretTransitionToken;
  audio.stopPreview();
  audio.stopStinger();
  audio.stopResultMusic?.();
  audio.stop();
  hideCelebration();
  hideReady();
  dom.result.classList.remove('show');
  dom.resultLoading.classList.remove('show');
  dom.pause.classList.remove('show');
  dom.start.classList.remove('show');
  dom.hud.classList.add('hidden');
  dom.hud.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('playing', 'game-over', 'chaos-mode');
  setSecretIntro(false);
  setIntentPresentation(false);
  setBossIntro(false);
  hideCaption();
  hideStoryCard();
  scene.resetGameOver();

  dom.secretUnlock?.classList.add('on');
  dom.secretUnlock?.setAttribute('aria-hidden', 'false');
  document.body.classList.add('secret-unlock');
  // Decode the hidden track under the black screen so the teleport never
  // lands on a loading or preview screen.
  gameState = 'menu';
  await selectTrack('no-trick-left', { autoLoad: true });
  if (token !== secretTransitionToken) return;
  await startGame();
}

function finishGame(failed = false) {
  if (gameState !== 'playing' && gameState !== 'paused' && gameState !== 'gameover') return;
  gameState = 'results';
  audio.stopPreview();
  audio.stopResultMusic?.();
  setEclipseText(false);
  audio.stop();
  audio.resume();
  gameOver.active = false;
  scene.resetGameOver();
  document.body.classList.remove('game-over');
  dom.hud.classList.add('hidden');
  dom.hud.setAttribute('aria-hidden', 'true');
  dom.pause.classList.remove('show');
  document.body.classList.remove('playing');
  document.body.classList.remove('chaos-mode');
  setIntentPresentation(false);
  setBossIntro(false);
  hideCelebration();

  const acc = stats.judged ? (stats.weight / stats.judged) * 100 : 100;
  comboHistory.push(stats.combo);
  if (comboHistory.length > COMBO_CAP) comboHistory.shift();
  const full = !failed && stats.miss === 0 && stats.bad === 0 && stats.judged > 0;
  const ap = full && (stats.perfectPlus + stats.perfect) === stats.judged;
  const runScore = scoreFor();
  const rank = rankFor(acc, stats.judged, full, runScore);
  const scored = runScore > 0 && !failed;
  const cleared = scored && (full || acc >= 50);
  const autoplayRun = settings.autoplay;
  // Only NO FAIL and autoplay are assistance: they make the run easier or
  // play it for the player, so they never touch personal bests or progress.
  // SUDDEN FAIL (FC-only) and ASTONISHING PLAY (AP-only) are the opposite —
  // they make the run stricter, so legitimate ranks earned under them save.
  const assisted = mods.noFail || autoplayRun;
  const bestKey = bestIdFor();
  const prevBest = bestMap[bestKey] || null;
  // Skipping to the end (or never touching a lane) must not overwrite a real
  // personal best with a zero-score run. A failed run is not a clear either,
  // and an assisted/autoplay run is practice, never a record. FC / AP / CLEAR
  // progress is saved independently for challenge runs.
  const isBest = !assisted && scored && (!prevBest
    || runScore > prevBest.score
    || (runScore === prevBest.score && acc > prevBest.acc));
  if (isBest) {
    bestMap[bestKey] = { score: runScore, acc, rank, maxCombo: stats.maxCombo, full, ap, at: Date.now() };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(bestMap)); } catch { /* storage unavailable */ }
  }
  if (!assisted) recordProgress(bestKey, { cleared, fc: full, ap, acc });

  // Unlock the hidden ending by failing at least ten times on ONE TRICK LEFT
  // in a run that never reaches the chart's maximum combo.
  const unlockQualified = selectedTrack.id === 'sleeve'
    && stats.miss >= 10 && stats.maxCombo !== chartMaxCombo(chart);
  const wasUnlocked = secretUnlocked;
  if (unlockQualified) {
    secretUnlocked = true;
    try { localStorage.setItem(SECRET_UNLOCK_KEY, 'true'); } catch { /* storage unavailable */ }
  }
  renderSecretCard();
  renderBest();

  // The first qualifying ONE TRICK LEFT run cuts straight into the secret
  // track. Replaying after unlock keeps the regular results flow.
  if (unlockQualified && !wasUnlocked) {
    playSecretUnlockTransition();
    return;
  }

  const data = {
    score: runScore, acc, rank, full, ap, isBest, prevBest, scored, cleared, failed,
    assisted, autoplay: autoplayRun, maxCombo: stats.maxCombo,
    maxPenalty: maxPenaltyFor(stats), counts: { ...stats }, judgeTotals: stats.judged,
  };

  const token = ++resultToken;
  if (!failed && cleared) {
    showCelebration(data);
    // The celebration holds the frame for a full three seconds, then hands
    // straight over to the results card so cleared runs land on results at
    // the three-second mark. The compile screen remains for failed runs.
    celebrationTimer = setTimeout(() => {
      celebrationTimer = 0;
      if (token !== resultToken) return;
      hideCelebration();
      dom.resultLoading.classList.remove('show');
      dom.resultLoading.setAttribute('aria-hidden', 'true');
      showResults(data);
    }, 3000);
  } else {
    startResultLoading(data, token);
  }
}
function retryGame() {
  resultToken++;
  audio.stopResultMusic?.();
  hideCelebration();
  dom.result.classList.remove('show');
  startGame();
}

function alignPads(ahead = new Set()) {
  // Pad strips are visual affordances for the live lanes; input is global, but
  // a lane with an incoming note is still surfaced before its section starts.
  const active = new Set(currentSection ? activeLanesFor(currentSection.keys) : []);
  for (const lane of ahead) active.add(lane);
  for (let i = 0; i < 8; i++) {
    const g = scene.laneScreenGeometry(i);
    const left = i > 0 ? g.x - scene.laneScreenGeometry(i - 1).x : g.x - scene.laneScreenGeometry(1).x;
    const right = i < 7 ? scene.laneScreenGeometry(i + 1).x - g.x : g.x - scene.laneScreenGeometry(6).x;
    // Fill the whole gap between neighbouring lanes. The strip boundaries meet
    // (and slightly overlap) at the midpoint, so a thumb landing between two
    // lanes still hits one of them instead of an invisible dead zone.
    const gap = Math.max(26, (Math.abs(left) + Math.abs(right)) * 0.5);
    const width = Math.max(48, Math.min(240, gap * 1.1));
    // The strip is anchored at the hit circle and runs straight up the lane;
    // a small tail below the ring gives thumbs somewhere to land naturally.
    const bottom = g.y + 26;
    const top = Math.max(6, Math.min(bottom - 110, g.topY));
    const height = Math.max(110, bottom - top);
    const p = dom.pads[i];
    const transform = `translate(-50%,-100%) rotate(${g.angle.toFixed(4)}rad)`;
    p.style.left = g.x.toFixed(1) + 'px';
    p.style.top = bottom.toFixed(1) + 'px';
    p.style.width = width.toFixed(1) + 'px';
    p.style.height = height.toFixed(1) + 'px';
    p.style.transform = transform;
    const live = active.has(i);
    if (p.classList.contains('sleep') === live) p.classList.toggle('sleep', !live);
    p.setAttribute('aria-hidden', String(!live));
  }
  alignCenterPad();
}

function refreshSection(t) {
  const found = findSection(t);
  if (found.index !== sectionIndex || currentSection === null) {
    sectionIndex = found.index;
    updateSection(found.sec);
  }
}

function eventLane(lane, t) {
  if (!chart.song.compactLanes) return lane;
  const sec = findSection(t).sec;
  return activeLanesFor(sec.keys)[lane] ?? lane;
}

function updateGhostEvents(t) {
  const list = chart.ghosts || [];
  while (ghostCursor < list.length && list[ghostCursor].t <= t) {
    const g = list[ghostCursor++];
    scene.ghostFx(eventLane(g.lane, g.t), g.type);
  }
}

function updateChartEvents(t) {
  const list = chart.events || [];
  while (eventCursor < list.length && list[eventCursor].t <= t) {
    const ev = list[eventCursor++];
    switch (ev.type) {
      case 'echo': {
        const lane = eventLane(ev.lane, ev.t);
        scene.echoFx(lane, ev.dir ?? (lane < 3.5 ? -1 : 1), ev.power ?? 1);
        break;
      }
      case 'pulse': scene.pulseFx(ev.power ?? 1); break;
      case 'burst': scene.burstFx(eventLane(ev.lane ?? 2, ev.t), ev.power ?? 1); break;
      case 'lane_change':
        scene.pulseFx(ev.keys >= 4 ? 0.5 : 0.32);
        break;
      case 'vibe':
        scene.vibeFx(ev.power ?? 1);
        // PLANET's soft pastel field already blooms hard at the drop; keep
        // its white flash to a glint so the next converging doubles stay dark
        // against the lane rings instead of disappearing in a full whiteout.
        flashScreen(ev.power ?? 1, selectedTrack.theme === 'planet' ? 0.3 : 1);
        break;
      case 'motion': scene.motionEvent(ev.style, ev.amp, ev.speed, ev.pitch); break;
      case 'planetDrop':
        scene.planetDrop(ev.power ?? 1);
        break;
      case 'clock':
        scene.setClock(ev.mode, ev.power ?? 1, ev.t);
        if (ev.mode !== 'freeze') endPendulum();
        break;
      case 'clockTick': scene.clockTick(ev.hand, ev.power ?? 1); break;
      case 'pendulum':
        if (ev.mode === 'start') startPendulum(ev);
        else endPendulum();
        break;
      case 'bossCamera':
        scene.bossCameraEvent(ev.pos, ev.look, ev.fov, ev.roll, ev.dur);
        break;
      case 'bossGlitch':
        scene.bossGlitch(ev.power ?? 1);
        glitchScreen(ev.power ?? 1);
        flashScreen((ev.power ?? 1) * 0.6);
        break;
      case 'bossTick':
        scene.bossTick(ev.hand, ev.power ?? 1);
        break;
      case 'bossPhase':
        scene.setBoss(ev.mode === 'play' ? 'play' : 'outro', selectedTrack.theme);
        if (ev.mode === 'play') {
          setBossIntro(false);
          if (selectedTrack.theme === 'intention') setIntentCinematic(false);
          else toast('CLOCK STAGE // FREE FIELD', 1700);
        } else {
          if (selectedTrack.theme === 'intention') setIntentCinematic(true);
          else hideCaption();
        }
        break;
      case 'intent':
        applyIntentEvent(ev);
        break;
      case 'wind':
        scene.windFx(ev.power ?? 1);
        break;
      case 'caption':
        showCaption(ev);
        break;
      case 'cutscene':
        showStoryCard(ev);
        break;
      default: break;
    }
  }
}

// ---------------------------------------------------------------- input
// Lane keys are accepted as a convenience, but the destination lane is chosen
// by the chart: the closest note to the hit line always answers first.
function keyDown(e) {
  if (dom.partnerScreen?.classList.contains('show')) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closePartnerChange();
    } else if (e.code === 'Tab') {
      const items = partnerFocusables();
      if (items.length) {
        e.preventDefault();
        const at = items.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (at <= 0 ? items.length - 1 : at - 1)
          : (at < 0 || at === items.length - 1 ? 0 : at + 1);
        items[next].focus({ preventScroll: true });
      }
    }
    return;
  }
  if (e.code === 'Escape' && dom.settingsScreen?.classList.contains('show')) {
    e.preventDefault();
    closeSettings();
    return;
  }
  if (dom.settingsScreen?.classList.contains('show')) return;
  if (e.code === 'Escape' && dom.modScreen?.classList.contains('show')) {
    e.preventDefault();
    closeMods();
    return;
  }
  if (dom.modScreen?.classList.contains('show')) return;
  // The Band File is a modal archive: while it is open, Escape closes it and
  // menu hotkeys (P / C) must not switch partners or modes behind the overlay.
  if (dom.storyScreen?.classList.contains('show')) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeStory();
    } else if (e.code === 'Tab') {
      const items = storyFocusables();
      if (items.length) {
        e.preventDefault();
        const at = items.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (at <= 0 ? items.length - 1 : at - 1)
          : (at < 0 || at === items.length - 1 ? 0 : at + 1);
        items[next].focus({ preventScroll: true });
      }
    }
    return;
  }
  if (e.code === 'Escape') {
    if (gameState === 'playing') { e.preventDefault(); pauseGame(); }
    else if (gameState === 'paused') { e.preventDefault(); resumeGame(); }
    return;
  }
  if ((gameState === 'menu' || gameState === 'boot') && e.code === 'KeyP') {
    e.preventDefault();
    const i = PARTNERS.findIndex((p) => p.id === partner.id);
    selectPartner(PARTNERS[(i + 1) % PARTNERS.length].id);
    return;
  }
  if ((gameState === 'menu' || gameState === 'boot') && e.code === 'KeyC' && selectedTrack.id === 'intention') {
    e.preventDefault();
    setChaosMode(!chaosMode);
    return;
  }
  if (e.code === 'Space') {
    if (gameState === 'playing' && swingMode) {
      e.preventDefault();
      if (!e.repeat) swingTap();
    }
    return;
  }
  if (e.repeat) return;
  if (KEYMAP[e.code] === undefined) return;
  e.preventDefault();
  if (gameState !== 'playing') return;
  if (keysHeld.has(e.code)) return;
  keysHeld.add(e.code);
  pressGlobal();
}

function keyUp(e) {
  if (KEYMAP[e.code] === undefined) return;
  keysHeld.delete(e.code);
  releaseHolds();
}

document.addEventListener('keydown', keyDown, { passive: false });
document.addEventListener('keyup', keyUp);

function overGameUi(target) {
  return !!(target?.closest?.('#pauseBtn, #centerPad, .overlay, #startScreen, #resultScreen, #pauseScreen'));
}

// One capture-phase listener owns every tap. Pads are visuals and accessible
// buttons now; the finger can land anywhere in the playfield.
function pointerDown(e) {
  if (gameState !== 'playing' || secretIntro) return;
  if (overGameUi(e.target)) return;
  e.preventDefault();
  try { e.target.setPointerCapture?.(e.pointerId); } catch { /* noop */ }
  touchPoints.add(e.pointerId);
  if (swingMode) swingTap();
  else pressGlobal();
}

function pointerUp(e) {
  touchPoints.delete(e.pointerId);
  releaseHolds();
}

window.addEventListener('pointerdown', pointerDown, { capture: true, passive: false });
window.addEventListener('pointerup', pointerUp, { capture: true, passive: true });
window.addEventListener('pointercancel', pointerUp, { capture: true, passive: true });
// The first menu gesture unlocks WebAudio so the selected track's preview
// can start without waiting for the START button.
function unlockMenuAudio() {
  if (gameState !== 'boot' && gameState !== 'menu') return;
  if (!audio.ctx || audio.ctx.state !== 'running') audio.unlock().catch(() => {});
}
window.addEventListener('pointerdown', unlockMenuAudio, { capture: true, passive: true });
document.addEventListener('click', unlockMenuAudio, { capture: true });
window.addEventListener('blur', () => {
  touchPoints.clear();
  keysHeld.clear();
  releaseHolds();
});

for (const pad of dom.pads) {
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
}

if (dom.centerPad) {
  const down = (e) => {
    e.preventDefault();
    if (gameState !== 'playing' || !swingMode || secretIntro) return;
    touchPoints.add(e.pointerId);
    dom.centerPad.classList.add('pressed');
    swingTap();
  };
  const up = (e) => {
    e.preventDefault();
    touchPoints.delete(e.pointerId);
    dom.centerPad.classList.remove('pressed');
    releaseHolds();
  };
  dom.centerPad.addEventListener('pointerdown', down, { passive: false });
  dom.centerPad.addEventListener('pointerup', up, { passive: false });
  dom.centerPad.addEventListener('pointercancel', up, { passive: false });
  dom.centerPad.addEventListener('lostpointercapture', up, { passive: false });
  dom.centerPad.addEventListener('contextmenu', (e) => e.preventDefault());
}

dom.startBtn.addEventListener('click', () => {
  if (gameState === 'boot' || gameState === 'menu') startGame();
});
for (const card of dom.trackCards) {
  card.addEventListener('click', () => {
    if (gameState !== 'boot' && gameState !== 'menu') return;
    if (card.dataset.track === selectedTrack.id) return;
    selectTrack(card.dataset.track);
  });
}
function browseTrack(step) {
  if (gameState !== 'boot' && gameState !== 'menu') return;
  const available = TRACKS.filter((track) => !track.secret || secretUnlocked);
  const index = available.findIndex((track) => track.id === selectedTrack.id);
  const nextIndex = (index < 0 ? 0 : (index + step + available.length) % available.length);
  selectTrack(available[nextIndex].id);
}
dom.trackPrev?.addEventListener('click', () => browseTrack(-1));
dom.trackNext?.addEventListener('click', () => browseTrack(1));
for (const btn of dom.partnerButtons) {
  btn.addEventListener('click', () => {
    if (gameState !== 'boot' && gameState !== 'menu') return;
    selectPartner(btn.dataset.partner);
  });
}
dom.modeNormal?.addEventListener('click', () => setChaosMode(false));
dom.modeChaos?.addEventListener('click', () => setChaosMode(true));
dom.storyBtn?.addEventListener('click', () => {
  if (gameState !== 'boot' && gameState !== 'menu') return;
  openStory();
});
dom.storyClose?.addEventListener('click', closeStory);
dom.storyScreen?.addEventListener('click', (e) => {
  if (e.target === dom.storyScreen) closeStory();
});
dom.partnerChangeBtn?.addEventListener('click', () => openPartnerChange(dom.partnerChangeBtn));
dom.partnerMobileBtn?.addEventListener('click', () => openPartnerChange(dom.partnerMobileBtn));
dom.partnerCloseBtn?.addEventListener('click', closePartnerChange);
dom.partnerConfirmBtn?.addEventListener('click', closePartnerChange);
dom.partnerScreen?.addEventListener('click', (e) => {
  if (e.target === dom.partnerScreen) closePartnerChange();
});
dom.partnerZoomBtn?.addEventListener('click', () => setPartnerZoom(!partnerZoomed));
for (const opt of dom.partnerOptions) {
  opt.addEventListener('click', () => {
    if (gameState !== 'boot' && gameState !== 'menu') return;
    selectPartner(opt.dataset.partner);
  });
}
dom.modBtn?.addEventListener('click', openMods);
dom.modClose?.addEventListener('click', closeMods);
dom.modScreen?.addEventListener('click', (e) => {
  if (e.target === dom.modScreen) closeMods();
});
for (const item of dom.modItems) {
  item.addEventListener('click', () => setMod(item.dataset.mod, !mods[item.dataset.mod]));
}
dom.settingsBtn?.addEventListener('click', openSettings);
dom.settingsClose?.addEventListener('click', closeSettings);
dom.settingsScreen?.addEventListener('click', (e) => {
  if (e.target === dom.settingsScreen) closeSettings();
});
dom.autoplayToggle?.addEventListener('click', () => setAutoplay(!settings.autoplay));
dom.noteSpeedRange?.addEventListener('input', () => setNoteSpeed(dom.noteSpeedRange.value));
dom.pauseBtn.addEventListener('click', pauseGame);
$('resumeBtn').addEventListener('click', resumeGame);
$('restartBtn').addEventListener('click', () => { dom.pause.classList.remove('show'); startGame(); });
$('quitBtn').addEventListener('click', quitToMenu);
$('retryBtn').addEventListener('click', retryGame);
$('menuBtn').addEventListener('click', quitToMenu);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState === 'playing') pauseGame();
});
addEventListener('blur', () => {
  if (gameState === 'playing') pauseGame();
});
dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- track select
function revealTrackCard(card) {
  const list = dom.trackList;
  if (!list) return;
  const listRect = list.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const top = cardRect.top - listRect.top + list.scrollTop;
  const bottom = top + cardRect.height;
  const viewTop = list.scrollTop;
  const viewBottom = viewTop + list.clientHeight;
  const pad = 6;
  let target = viewTop;
  if (top - pad < viewTop) target = top - pad;
  else if (bottom + pad > viewBottom) target = bottom + pad - list.clientHeight;
  if (Math.abs(target - viewTop) < 1) return;
  target = Math.max(0, Math.min(list.scrollHeight - list.clientHeight, target));
  list.scrollTop = target;
}

function applyTrackUI() {
  const t = selectedTrack;
  const chaos = isChaos();
  if (dom.startTrack) dom.startTrack.textContent = chaos ? 'INTENTION // CHAOS' : t.shortTitle;
  if (dom.startLength) dom.startLength.textContent = fmtTime(t.duration);
  if (dom.startLevel) dom.startLevel.textContent = chaos ? 'CHAOS' : formatChartDifficulty(chart);
  if (dom.startLanes) dom.startLanes.textContent = chaos ? '8 · 6 · 4' : t.laneLabel;
  if (dom.hudTrack) dom.hudTrack.textContent = chaos ? 'INTENTION // CHAOS' : t.shortTitle;
  if (dom.hudBpm) dom.hudBpm.textContent = chaos ? (chart.song.bpmLabel || 'CHAOS') : (t.bpmLabel || `${t.bpm} BPM`);
  if (dom.loadTrack) dom.loadTrack.textContent = `${chaos ? 'INTENTION CHAOS' : t.shortTitle} // ${chaos ? 'CHAOS' : formatChartDifficulty(chart)}`;
  if (dom.featureCover) {
    dom.featureCover.src = chaos ? './art/covers/intention.svg' : `./art/covers/${t.id}.svg`;
    dom.featureCover.alt = `${chaos ? 'INTENTION // CHAOS' : t.title} cover`;
  }
  if (dom.featureTitle) dom.featureTitle.textContent = chaos ? 'INTENTION // CHAOS' : t.title;
  if (dom.featureArtist) dom.featureArtist.textContent = t.artist;
  if (dom.featureBpm) dom.featureBpm.textContent = chaos ? (chart.song.bpmLabel || 'CHAOS') : (t.bpmLabel || `${t.bpm} BPM`);
  if (dom.featureDifficulty) dom.featureDifficulty.textContent = chaos ? 'CHAOS' : formatChartDifficulty(chart);
  if (dom.featureBlurb) dom.featureBlurb.textContent = chaos ? '1200 notes · 150 holds · 204.5s DAWN' : t.blurb;
  if (dom.featureLanes) dom.featureLanes.textContent = chaos ? '8 · 6 · 4' : t.laneLabel;
  document.body.classList.toggle('boss-track', !!t.boss);
  document.body.classList.toggle('chaos-mode', chaos);
  const canChaos = t.id === 'intention';
  if (dom.modeRow) dom.modeRow.classList.toggle('show', canChaos);
  if (dom.modeNormal) {
    dom.modeNormal.classList.toggle('active', canChaos && !chaos);
    dom.modeNormal.setAttribute('aria-pressed', String(canChaos && !chaos));
  }
  if (dom.modeChaos) {
    dom.modeChaos.classList.toggle('active', chaos);
    dom.modeChaos.setAttribute('aria-pressed', String(chaos));
    dom.modeChaos.disabled = !canChaos;
  }
  if (audio.loaded && dom.startLabel) dom.startLabel.textContent = chaos ? 'ENTER CHAOS' : 'START SESSION';
  for (const card of dom.trackCards) {
    const meta = TRACK_BY_ID[card.dataset.track];
    if (meta) card.style.setProperty('--card-accent', meta.accent);
    const on = card.dataset.track === t.id;
    const difficultyTag = card.querySelector('.tc-difficulty');
    if (difficultyTag) difficultyTag.textContent = on && chaos ? 'CHAOS' : chartDifficulty(meta.chart);
    card.classList.toggle('active', on);
    card.setAttribute('aria-selected', String(on));
    if (on) revealTrackCard(card);
  }
  document.documentElement.style.setProperty('--track-accent', chaos ? '#ff3b5c' : t.accent);
  renderBest();
}

async function selectTrack(id, { autoLoad = true } = {}) {
  const next = TRACK_BY_ID[id];
  if (!next) return;
  audio.stopPreview();
  audio.stopResultMusic?.();
  setEclipseText(false);
  selectedTrack = next;
  chaosMode = false;
  chart = chartFor(next, false);
  chartEnd = chart.song.chartEnd;
  trackDuration = next.duration;
  applyTrackUI();
  setBossIntro(false);
  setIntentPresentation(false);
  clearTimeout(secretStaticTimer);
  secretStaticTimer = 0;
  setSecretIntro(false);
  hideCaption();
  hideStoryCard();
  scene.setChaos?.(false);
  dom.bossGlitch?.classList.remove('on');
  scene.setBoss(next.boss ? 'preview' : 'off', next.theme || 'untouchable');
  scene.setTheme?.(next.theme || 'untouchable');
  scene.setSection(chart.sections[0]);
  scene.setTempo(chart.song.bpm, chart.song.beatOffset);
  scene.setCity(chart.sections[0].city || 0);
  scene.setPreviewLanes(new Set());
  buildNotes();
  resetGame();
  // Show the clock as a menu preview for CHRONOSTASIS; every other track keeps
  // the background clean. Gameplay re-arms it from the chart's motif events.
  if (next.id === 'chronostasis') scene.setClock('run', 0.4);
  if (!autoLoad) return;
  gameState = 'boot';
  dom.startBtn.disabled = true;
  await loadAudio(next);
}

async function loadAudio(track = selectedTrack) {
  const token = ++loadToken;
  dom.startLabel.textContent = 'DECODING AUDIO';
  dom.loadFill.style.width = '0%';
  try {
    const buffer = await audio.load(track.audio, (p) => {
      if (token !== loadToken) return;
      dom.loadFill.style.width = Math.round(p * 100) + '%';
    });
    if (token !== loadToken) return;
    audio.setBuffer(buffer);
    // Warm the FC / AP Full Recall stinger so the celebration starts on time.
    audio.preload(FULL_RECALL_URL);
    dom.loadFill.style.width = '100%';
    dom.startLabel.textContent = isChaos() ? 'ENTER CHAOS' : 'START SESSION';
    dom.startBtn.disabled = false;
    gameState = 'menu';
    syncPreview();
  } catch (err) {
    if (token !== loadToken) return;
    console.error(err);
    dom.startLabel.textContent = 'AUDIO UNAVAILABLE';
    toast('COULD NOT LOAD AUDIO', 4000);
    gameState = 'menu';
  }
}

buildNotes();
resetGame();
gameState = 'boot';
renderPartner();
applyTrackUI();
applyModsUI();
applySettingsUI();
loadAudio(selectedTrack);

// ---------------------------------------------------------------- loop
let last = performance.now();
let menuT = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  menuT += dt;

  if (gameState === 'playing') {
    const absoluteT = audio.time;
    const t = songTimeFor(absoluteT);
    if (secretIntro && t >= secretIntroEnd) revealSecretChart();
    if (secretIntro) {
      // Pre-chart cutscene: no chart events, notes, HUD or input. The city,
      // particles, sky ring and autonomous camera keep animating.
      updateSecretIntro(t);
      scene.animate(dt, t, true);
      alignPads(new Set());
      if (t >= chartEnd) finishGame();
    } else {
      refreshSection(t);
      const ahead = lanesAhead(t);
      scene.setPreviewLanes(ahead);
      updateGhostEvents(t);
      updateChartEvents(t);
      updateIntent(dt, t);
      updateSwing(t);
      autoPlayStep(t);
      updateNotes(t);
      updateHUD(t);
      updateEclipseText(t);
      scene.animate(dt, t, true);
      alignPads(ahead);
      const failed = !mods.noFail && (stats.health <= 0.001
        || (intent.guiltOn && !intent.fakeGuilt && intent.guilt <= 0.001));
      if (t >= chartEnd) finishGame();
      else if (failed) startGameOver();
    }
  } else if (gameState === 'gameover') {
    updateGameOver();
    updateNotes(gameOver.visualT);
    updateEclipseText(gameOver.visualT);
    scene.animate(dt, gameOver.visualT, true);
    alignPads(new Set());
  } else if (gameState === 'paused') {
    const t = songTimeFor(audio.time);
    updateEclipseText(t);
    scene.animate(dt, t, true);
  } else if (gameState === 'results') {
    setEclipseText(false);
    scene.animate(dt, menuT, false);
  } else {
    setEclipseText(false);
    scene.animate(dt, menuT, false);
  }

  scene.render();
  requestAnimationFrame(frame);
}

// exposed for automated smoke tests / tinkering
window.__cryout = {
  audio, stats, scene, pressLane, pressGlobal, releaseLane, selectTrack,
  selectPartner, setChaosMode, showStoryCard, startGame, retryGame,
  settings, setAutoplay, setNoteSpeed, openSettings, closeSettings,
  rankFor, scoreFor, chartNoteTotal, rankGlyph,
  judgeKindFor, timingForOffset, maxPenaltyFor, maxPenalty: maxPenaltyFor,
  mods, setMod, modsActive, openMods, closeMods,
  get chart() { return chart; },
  get partner() { return partner; },
  get chaos() { return isChaos(); },
  get notes() { return noteObjects; },
  get swings() { return swingNotes; },
  get swingMode() { return swingMode; },
  swingTap,
  get state() { return gameState; },
  get best() { return personalBest; },
  get progress() { return progressMap; },
  get intent() { return intent; },
  get lastResult() { return dom.result; },
};

requestAnimationFrame(frame);
