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

  const songs = Array.isArray(data.songs) && data.songs.length
    ? data.songs
    : [{ id: 'momentum', song: data.song, analysis: data.analysis, charts: data.charts }];
  const requestedSong = url.searchParams.get('song')?.toLowerCase();
  const initialSong = songs.find((s) => s.id === requestedSong)
    || songs.find((s) => s.id === (data.defaultSong || songs[0].id))
    || songs[0];
  const audio = new AudioEngine(`./${initialSong.song.audio}`);
  await audio.load();
  bootUi.setBoot(92, 'MAPPING LANES');
  await nextFrame();

  const notes = new NoteManager(scene.scene, scene.camera);
  let game = null;
  let ui = null;

  const callbacks = {
    song(songData, user) {
      if (game) game.setSong(songData);
      const pending = audio.loadSource(`./${songData.song.audio}`);
      if (user && audio.ctx) audio.sfx('hover');
      return pending;
    },
    difficulty(diff, chart, user) {
      scene.setAccent(chart.color);
      if (game) game._prepareChart(diff);
      if (user && audio.ctx) audio.sfx('hover');
    },
    start() {
      if (!game || game.state !== 'idle' || ui.isSongLoading()) return;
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
    rankUp() {
      if (audio.ctx) audio.sfx('rankUp');
    },
    resultMusic(kind, index) {
      audio.unlock().then(() => {
        if (game && game.state === 'results') audio.playResultMusic(kind, index);
      });
    },
    hover() { if (audio.ctx) audio.sfx('hover'); },
  };

  ui = new UI(data, callbacks);
  ui.setScene(scene);
  game = new Game({ scene, notes, audio, ui, data });
  game.setSettings(ui.settings);
  await ui.selectSong(initialSong.id, false);
  const requestedDiff = url.searchParams.get('diff')?.toUpperCase();
  if (requestedDiff && ui.songData.charts[requestedDiff]) {
    ui.selectDifficulty(requestedDiff, false);
  }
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
    if (ui.profileOpen) {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        ui.closeProfile();
      }
      return;
    }
    if (game.state === 'idle') {
      const diffKeys = Object.keys(ui.songData.charts);
      if (/^Digit[1-4]$/.test(e.code)) {
        const key = diffKeys[Number(e.code.slice(-1)) - 1];
        if (key) { audio.unlock(); ui.selectDifficulty(key, true); }
      } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
        const idx = songs.indexOf(ui.songData);
        const next = songs[(idx + (e.code === 'KeyE' ? 1 : songs.length - 1)) % songs.length];
        if (next) { audio.unlock(); ui.selectSong(next.id, true); }
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        audio.unlock();
        ui.openProfile();
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (game.state === 'idle' && !ui.isSongLoading()) { audio.unlock(); game.start(ui.difficulty); }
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
      case 'celebrating': return 'results';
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
    selectSong: async (id, bot) => {
      if (bot !== undefined) game.setBot(bot);
      return ui.selectSong(id, false);
    },
    start: (diff, bot) => {
      if (diff) ui.selectDifficulty(diff, false);
      if (bot !== undefined) game.setBot(bot);
      if (game.state === 'results' || game.state === 'paused' || game.state === 'failing' || game.state === 'celebrating') {
        game.state = 'idle';
      }
      game.start(ui.difficulty);
    },
    warp: (t, keepBot = true) => game.warp(t, keepBot),
    seek: (t) => game.seek(t),
    setBot: (on) => game.setBot(on),
    fail: () => game.failNow(),
    finish: (outcome) => {
      if (outcome === 'AP') {
        for (const n of game.notesList) {
          if (!n.judged) game._judge(n, 'PERFECT', 0, { auto: true });
        }
      }
      game.finish(false);
    },
    celebration: () => ui.getCelebration(),
    profile: () => ui._computeProfile(),
    state: () => ({
      state: game.state, song: ui.songData.id, diff: ui.difficulty, lanes: game.laneCount,
      songTime: game.songTime, score: game.displayScore, combo: game.combo,
      health: game.health, counts: game.counts, celebration: ui.getCelebration(),
    }),
  };
}

boot().catch((err) => {
  console.error(err);
  const status = $('boot-status');
  if (status) status.textContent = 'BOOT FAILURE // ' + (err?.message || 'UNKNOWN');
});
