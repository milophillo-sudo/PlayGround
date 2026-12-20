import { AstralScene } from './scene.js';
import { NoteManager } from './notes.js';
import { AudioEngine } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function loadData(ui) {
  ui.setBoot(8, 'ESTABLISHING ASTRA LINK');
  const res = await fetch('./assets/charts/charts.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load chart data (${res.status})`);
  const data = await res.json();
  ui.setBoot(34, 'DECODING SIGNAL STRUCTURE');
  await nextFrame();
  return data;
}

async function boot() {
  const url = new URL(location.href);
  const canvas = $('stage');
  const scene = new AstralScene(canvas);
  scene.render();

  // We need the chart data before building the UI, but the loader UI is plain DOM.
  let bootUi = {
    setBoot(pct, text) {
      const fill = $('boot-fill'), status = $('boot-status'), pctEl = $('boot-pct');
      if (fill) fill.style.width = `${pct}%`;
      if (status && text) status.textContent = text;
      if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
    },
  };

  let data;
  try {
    data = await loadData(bootUi);
  } catch (err) {
    bootUi.setBoot(100, 'SIGNAL ERROR // RETRY REQUIRED');
    console.error(err);
    const status = $('boot-status');
    if (status) status.textContent = 'FAILED TO LOAD CHARTS — SERVE OVER HTTP';
    return;
  }

  bootUi.setBoot(56, 'CALIBRATING FONTS');
  await Promise.all([
    document.fonts.load('28px "Spin Cycle"'),
    document.fonts.load('600 16px "Chakra Petch"'),
    document.fonts.load('400 16px "Chakra Petch"'),
  ]).catch(() => {});
  await document.fonts.ready.catch(() => {});
  bootUi.setBoot(76, 'LOADING AUDIO SIGNAL');

  const audio = new AudioEngine(`./${data.song.audio}`);
  await audio.load();
  bootUi.setBoot(92, 'MAPPING FIVE LANES');
  await nextFrame();

  const notes = new NoteManager(scene.scene, scene.camera);
  let game = null;
  let ui = null;

  const callbacks = {
    selectDifficulty(diff, chart, user) {
      scene.setAccent(chart.color);
      if (game) game._prepareChart(diff);
      if (user && audio.ctx) audio.sfx('hover');
    },
    start() {
      if (!game || game.state !== 'idle') return;
      audio.unlock();
      game.start(ui.difficulty);
    },
    pause() { game?.pause(); },
    resume() { game?.resume(); },
    restart() { game?.restart(); },
    quit() { game?.quitToMenu(); },
    menu() { game?.quitToMenu(); },
    settings(settings) {
      game?.setSettings(settings);
      ui.saveSettings();
    },
    hover() { if (audio.ctx) audio.sfx('hover'); },
  };

  ui = new UI(data, callbacks);
  game = new Game({ scene, notes, audio, ui, data });
  game.setSettings(ui.settings);
  ui.selectDifficulty(url.searchParams.get('diff')?.toUpperCase() || 'NM', false);
  game._prepareChart(ui.difficulty);
  if (url.searchParams.get('bot') === '1' || url.searchParams.get('auto') === '1') {
    game.setBot(true);
  }

  bootUi.setBoot(100, 'ASTRAL FIELD ONLINE');
  await new Promise((r) => setTimeout(r, 380));
  ui.showMenu();
  ui.hideLoading();

  if (url.searchParams.get('autostart') === '1') {
    setTimeout(() => { if (game.state === 'idle') game.start(ui.difficulty); }, 500);
  }

  // ── global keyboard shortcuts for menus ─────────────────────────
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' && e.code !== 'Escape') return;
    if (game.state === 'idle') {
      if (e.code === 'Digit1') { audio.unlock(); ui.selectDifficulty('EZ', true); }
      else if (e.code === 'Digit2') { audio.unlock(); ui.selectDifficulty('NM', true); }
      else if (e.code === 'Digit3') { audio.unlock(); ui.selectDifficulty('HD', true); }
      else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (game.state === 'idle') { audio.unlock(); game.start(ui.difficulty); }
      }
    } else if (game.state === 'results') {
      if (e.code === 'Enter') { e.preventDefault(); game.start(game.diff); }
      else if (e.code === 'Escape') { e.preventDefault(); game.quitToMenu(); }
    } else if (game.state === 'paused') {
      if (e.code === 'Enter') { e.preventDefault(); game.resume(); }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') game.pause();
  });

  // ── render loop ──────────────────────────────────────────────────
  let last = performance.now();
  const modeFor = (state) => {
    switch (state) {
      case 'idle': return 'menu';
      case 'ready': return 'ready';
      case 'playing': return 'playing';
      case 'paused': return 'paused';
      case 'failing': return 'failing';
      case 'results': return 'results';
      default: return 'menu';
    }
  };

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.0005, (now - last) / 1000));
    last = now;
    game.update(now, dt);
    const mode = modeFor(game.state);
    scene.shake = Math.max(scene.shake, game.shake);
    game.shake = 0;
    scene.update(dt, { pulse: scene.pulse, mode });
    scene.effects.update(dt);
    if (game.state === 'playing' || game.state === 'failing' || game.state === 'paused') {
      ui.updateHud(game);
    }
    scene.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Debug / automation API.
  window.__astral = {
    game, scene, ui, audio, notes, data,
    start: (diff, bot) => {
      if (diff) ui.selectDifficulty(diff, false);
      if (bot !== undefined) game.setBot(bot);
      if (game.state === 'results' || game.state === 'paused' || game.state === 'failing') {
        game.state = 'idle';
      }
      game.start(ui.difficulty);
    },
    warp: (t, keepBot = true) => game.warp(t, keepBot),
    seek: (t) => game.seek(t),
    setBot: (on) => game.setBot(on),
    fail: () => game.failNow(),
    state: () => ({ state: game.state, songTime: game.songTime, score: game.displayScore, combo: game.combo, health: game.health, counts: game.counts }),
  };
}

boot().catch((err) => {
  console.error(err);
  const status = $('boot-status');
  if (status) status.textContent = 'BOOT FAILURE // ' + (err?.message || 'UNKNOWN');
});
