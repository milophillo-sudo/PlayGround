import { LANE_X, LANE_COUNT, LANE_HALF, HIT_Y, HIT_Z } from './scene.js';
import { LANE_COLORS } from './textures.js';

const KEY_MAPS = {
  5: { KeyD: 0, KeyF: 1, Space: 2, KeyJ: 3, KeyK: 4 },
  4: { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 },
};

const WINDOWS = {
  EZ: { perfect: 56, great: 112, good: 172 },
  NM: { perfect: 46, great: 92, good: 148 },
  HD: { perfect: 38, great: 82, good: 132 },
  IN: { perfect: 34, great: 74, good: 120 },
};
const APPROACH = { EZ: 2.45, NM: 2.15, HD: 1.88, IN: 1.62 };
const MISS_PENALTY = { EZ: 7, NM: 9, HD: 11, IN: 13 };
const HIT_GAIN = { PERFECT: 1.5, GREAT: 1.0, GOOD: 0.5 };
const GRADE_FACTOR = { PERFECT: 1, GREAT: 0.72, GOOD: 0.4, MISS: 0 };
const START_HEALTH = 65;
const SWIPE_PENDING_MS = 140;
const SIM_WINDOW_S = 0.012;
const LINK_WINDOW_S = 0.18;

// Rank-gap ladder.  The live meter fills one complete bar per rank and then
// resets: D -> C -> B -> A -> S -> SS -> SSS -> X.  Each rank owns the
// accuracy band below its successor, and X sits at a perfect 100%.
const RANK_LADDER = [
  { rank: 1, grade: 'D', state: 'SYNC', min: 0, max: 0.68 },
  { rank: 2, grade: 'C', state: 'PHASE', min: 0.68, max: 0.78 },
  { rank: 3, grade: 'B', state: 'LOCK', min: 0.78, max: 0.86 },
  { rank: 4, grade: 'A', state: 'RESONANCE', min: 0.86, max: 0.93 },
  { rank: 5, grade: 'S', state: 'ASCEND', min: 0.93, max: 0.97 },
  { rank: 6, grade: 'SS', state: 'ECLIPSE', min: 0.97, max: 0.99 },
  { rank: 7, grade: 'SSS', state: 'SINGULARITY', min: 0.99, max: 1 },
  { rank: 8, grade: 'X', state: 'TRANSCEND', min: 1, max: 1 },
];

const isWide = (n) => n.type === 'beam' || n.type === 'swipeL' || n.type === 'swipeR';
const isSwipe = (n) => n.type === 'swipeL' || n.type === 'swipeR';

export class Game {
  constructor({ scene, notes, audio, ui, data }) {
    this.scene = scene;
    this.notes = notes;
    this.effects = scene.effects;
    this.audio = audio;
    this.ui = ui;
    this.data = data;
    const songs = Array.isArray(data.songs) && data.songs.length
      ? data.songs
      : [{ id: 'momentum', song: data.song, analysis: data.analysis, charts: data.charts }];
    this.songData = songs.find((s) => s.id === (data.defaultSong || songs[0].id)) || songs[0];

    this.state = 'idle';
    this.diff = 'NM';
    this.laneCount = 5;
    this.keyMap = KEY_MAPS[5];
    this.pendingResult = null;
    this.celebrateStart = 0;
    this.autoPlay = false;
    this.wantAuto = false;
    this.audioOffset = 0;
    this.noteSpeed = 1;
    this.songTime = 0;
    this.noteClock = 0;
    this.lastNow = 0;
    this.readyStart = 0;
    this.audioStartAt = 0;
    this.failStart = 0;
    this.fallback = false;
    this.pausedFor = 0;
    this.shake = 0;

    this.keyDown = [false, false, false, false, false];
    this.activePointers = new Map();
    this.pointerGestures = new Map();
    this.pendingSwipes = [];
    this.audioEnded = false;

    // Scroll-velocity map (piecewise-constant multiplier with integrated
    // distance so note positions stay continuous across SV changes).
    this._svTimes = [0];
    this._svMults = [1];
    this._svIntegrals = [0];
    this._scrollAt = (t) => this._integralScroll(t);

    this._bindInput();

    this.audio.onEnded = () => {
      this.audioEnded = true;
      if (this.state === 'playing') this.finish(false);
    };
  }

  /* ── chart setup ───────────────────────────────────────────────── */
  setSong(songData) {
    if (!songData) return;
    this.songData = songData;
  }

  _prepareChart(diff) {
    const chart = this.songData.charts[diff];
    if (!chart) return;
    const lanes = chart.lanes || 5;
    this.laneCount = lanes;
    this.keyMap = KEY_MAPS[lanes] || KEY_MAPS[5];
    this.scene.setLaneCount(lanes);
    this.notes.setLaneCount(lanes);
    this.keyDown.fill(false);
    this.diff = diff;
    this.chart = chart;
    this.windows = WINDOWS[diff] || WINDOWS.HD;
    this.approach = (APPROACH[diff] || APPROACH.HD) / this.noteSpeed;
    this.notesList = chart.notes.map((src) => {
      const n = { ...src };
      n.judged = false; n.missed = false; n.holdActive = false; n.holdBroken = false;
      n.grade = null; n.spawned = false; n.spawnedView = false; n.view = null; n.skipView = false;
      n.earned = 0; n.ticksDone = 0; n.held = false;
      n.pending = false; n.linkFired = false; n.wrongWay = false;
      n.simGroup = -1; n.simPeers = null;
      if (n.type === 'hold') {
        n.weight = 1600;
        n.headShare = 0.35; n.tickShare = 0.5; n.tailShare = 0.15;
        n.ticksTotal = Math.max(2, Math.round((n.end - n.t) / 0.16));
        n.tickStep = (n.end - n.t) / n.ticksTotal;
      } else if (isWide(n)) {
        n.weight = 1500;
      } else {
        n.weight = 1000;
      }
      return n;
    });
    this.totalWeight = this.notesList.reduce((a, n) => a + n.weight, 0);
    this.lastNoteEnd = this.notesList.reduce((a, n) => Math.max(a, n.end ?? n.t), 0);
    const song = this.songData.song;
    const songDur = song.duration || this.audio.duration || 140;
    this.endTime = Math.min(songDur - 0.15, this.lastNoteEnd + 3.2);
    // The visual beat pulse follows the audio grid when a track carries a
    // separate display BPM (for example BPM=RT at 1962 BPM with a 245.25 BPM grid).
    this.beat = 60 / (song.gridBpm || song.bpm || 128);
    this.offset = song.offset || 0;
    this._buildSimGroups();

    // Build the scroll-velocity timeline for this chart and hand it to the
    // note renderer. Charts without SV data stay at a steady 1.0x.
    this._buildScrollMap(chart.sv);
    this.notes.setScrollFn(this._scrollAt);
  }

  /** Group notes sharing a chart timestamp for simultaneous-hit linking. */
  _buildSimGroups() {
    const sorted = [...this.notesList].sort((a, b) => a.t - b.t);
    let groupId = 0;
    let i = 0;
    while (i < sorted.length) {
      let j = i + 1;
      while (j < sorted.length && Math.abs(sorted[j].t - sorted[i].t) <= SIM_WINDOW_S) j++;
      if (j - i > 1) {
        const peers = sorted.slice(i, j);
        for (const n of peers) {
          n.simGroup = groupId;
          n.simPeers = peers;
        }
        groupId++;
      }
      i = j;
    }
  }

  _buildScrollMap(events) {
    const raw = Array.isArray(events) ? events : [];
    const changes = [];
    for (const e of raw) {
      if (!e) continue;
      const t = Number(e.t);
      const mult = Number(e.mult);
      if (!Number.isFinite(t) || !Number.isFinite(mult)) continue;
      changes.push({ t, mult: Math.max(0.25, Math.min(4, mult)) });
    }
    changes.sort((a, b) => a.t - b.t);

    // Coalesce simultaneous events (last one wins) and skip no-op changes.
    const clean = [];
    for (const e of changes) {
      if (clean.length && Math.abs(clean[clean.length - 1].t - e.t) < 1e-6) {
        clean[clean.length - 1] = e;
      } else if (!clean.length || Math.abs(clean[clean.length - 1].mult - e.mult) > 1e-9) {
        clean.push(e);
      }
    }

    const times = [0];
    const mults = [1];
    const integrals = [0];
    let prevT = 0;
    let mult = 1;
    let acc = 0;
    for (const e of clean) {
      if (e.t <= 0) {
        mult = e.mult;
        mults[0] = mult;
        continue;
      }
      acc += mult * (e.t - prevT);
      prevT = e.t;
      mult = e.mult;
      times.push(e.t);
      mults.push(mult);
      integrals.push(acc);
    }
    this._svTimes = times;
    this._svMults = mults;
    this._svIntegrals = integrals;
  }

  _svIndexAt(t) {
    const times = this._svTimes;
    if (t <= times[0]) return 0;
    let lo = 0;
    let hi = times.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (times[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Integrated scroll distance S(t) = ∫0..t mult(τ) dτ. */
  _integralScroll(t) {
    if (t <= 0) return t * this._svMults[0];
    const i = this._svIndexAt(t);
    return this._svIntegrals[i] + this._svMults[i] * (t - this._svTimes[i]);
  }

  /** Current scroll multiplier at time t (used by tests / debug readouts). */
  scrollMultAt(t) {
    return this._svMults[this._svIndexAt(t)];
  }

  scrollPos(t) {
    return this._integralScroll(t);
  }

  _resetRun() {
    this.songTime = 0; this.noteClock = 0; this.lastNow = 0;
    this.displayScore = 0; this.earned = 0;
    this.combo = 0; this.maxCombo = 0;
    this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
    this.health = START_HEALTH; this.maxHealth = START_HEALTH;
    this.fallback = false; this.pausedFor = 0; this.audioEnded = false;
    this.timeScale = 1;
    this.shake = 0;
    this.keyDown.fill(false);
    this.activePointers.clear();
    this._cancelPendingSwipes();
    this.pointerGestures.clear();
    this.audio.reset();
    this.effects.reset();
    this.notes.setChart(this.notesList);
    this.ui.resetOverlays();
    this.scene.fail = 0;
  }

  /* ── lifecycle ─────────────────────────────────────────────────── */
  start(diff = this.diff) {
    if (this.state === 'ready' || this.state === 'playing' || this.state === 'failing') return;
    this.scene.setMode('ready');
    this._prepareChart(diff);
    this._resetRun();
    this.scene.setMode('ready');
    this.scene.setAccent(this.chart.color);
    this.scene.intro = 0;
    this.state = 'ready';
    this.autoPlay = this.wantAuto;
    this.ui.showHud(this.autoPlay);
    this.ui.showReady();
    this.audio.unlock().then(() => {
      this.audio.setVolume((this.ui.settings.volume ?? 80) / 100);
      this.audio.sfx('ready');
      this.audio.sfx('start');
    });
    this.readyStart = performance.now();
    this.audioStartAt = this.readyStart + 2250;
  }

  _beginPlaying() {
    this.state = 'playing';
    this.audio.play(0);
    this.audioStartPerf = performance.now();
    this.songTime = -(this.audioOffset / 1000);
    this.ui.showGo();
    this.audio.sfx('go');
    this.scene.intro = 1;
    this.scene.setMode('playing');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this._cancelPendingSwipes();
    this.pointerGestures.clear();
    this.audio.pause();
    this.ui.showPause(this);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.hidePause();
    this.audio.resume();
    this.audioStartPerf = performance.now();
    this.scene.setMode('playing');
  }

  restart() {
    if (this.state === 'results' || this.state === 'paused' || this.state === 'failing' || this.state === 'playing' || this.state === 'ready' || this.state === 'celebrating') {
      this.state = 'idle';
      this.pendingResult = null;
      this.scene.setMode('ready');
      this.start(this.diff);
    }
  }

  quitToMenu() {
    this.state = 'idle';
    this.pendingResult = null;
    this.autoPlay = false;
    this.audio.reset();
    this.ui.hideHud();
    this.ui.resetOverlays();
    this.ui.showMenu();
    this._prepareChart(this.ui.difficulty);
    this.notes.setChart([]);
    this.effects.reset();
    this.scene.setMode('menu');
    this.scene.setAccent(this.chart.color);
    this.ui.selectDifficulty(this.ui.difficulty, false);
  }

  setSettings(settings) {
    this.audioOffset = Number(settings.offset) || 0;
    this.noteSpeed = Math.min(2, Math.max(0.5, Number(settings.noteSpeed) || 1));
    if (this.chart) this.approach = (APPROACH[this.diff] || APPROACH.HD) / this.noteSpeed;
    this.audio.setVolume((Number(settings.volume) || 0) / 100);
    const auto = !!settings.autoPlay;
    this.wantAuto = auto;
    this.autoPlay = auto;
  }

  setBot(on) {
    this.wantAuto = !!on;
    this.autoPlay = !!on;
  }

  /* ── scoring helpers ───────────────────────────────────────────── */
  targetScore() {
    return Math.max(0, Math.min(1000000, (this.earned / this.totalWeight) * 1000000));
  }

  /**
   * Accuracy is (PERFECT + GREAT × 0.5) over every note in the chart.
   * GOOD and MISS award no accuracy credit.  Keeping the denominator fixed
   * to the full chart also means 100% is only possible with an all-perfect
   * run, which is what unlocks the X rank.
   */
  getAccuracy() {
    const total = this.notesList ? this.notesList.length : 0;
    if (!total || !this.counts) return 0;
    const credit = this.counts.PERFECT + this.counts.GREAT * 0.5;
    return Math.max(0, Math.min(1, credit / total));
  }

  getProgress() {
    return Math.max(0, Math.min(1, this.songTime / this.endTime));
  }

  getGrade() {
    const total = this.notesList ? this.notesList.length : 0;
    if (total > 0 && this.counts.PERFECT === total) return 'X';
    const acc = this.getAccuracy();
    if (acc >= 0.99) return 'SSS';
    if (acc >= 0.97) return 'SS';
    if (acc >= 0.93) return 'S';
    if (acc >= 0.86) return 'A';
    if (acc >= 0.78) return 'B';
    if (acc >= 0.68) return 'C';
    if (acc >= 0.55) return 'D';
    return 'F';
  }

  /** Live rank-gap state shown by the HUD emblem and vertical rank meter. */
  getRankInfo() {
    const accuracy = this.getAccuracy();
    let tier = RANK_LADDER[0];
    for (const step of RANK_LADDER) {
      if (accuracy + 1e-9 >= step.min) tier = step;
    }
    const span = tier.max - tier.min;
    const value = span > 0
      ? Math.max(0, Math.min(1, (accuracy - tier.min) / span))
      : 1;
    return {
      rank: tier.rank,
      grade: tier.grade,
      state: tier.state,
      value: tier.rank >= RANK_LADDER.length ? 1 : value,
      accuracy,
    };
  }

  /* ── main update ───────────────────────────────────────────────── */
  update(now, dt) {
    this.now = now;
    this.lastNow = now;
    const scene = this.scene;
    const beat = this.beat || (60 / 128);

    if (this.state === 'ready') {
      const progress = Math.min(1, Math.max(0, (now - this.readyStart) / 2250));
      const e = Math.min(1, progress / 0.86);
      scene.intro = 1 - Math.pow(1 - e, 3);
      if (now >= this.audioStartAt) this._beginPlaying();
      scene.pulse = 0;
      return;
    }

    if (this.state === 'playing') {
      this._updateClock(now, dt);
      const bp = (((this.songTime - this.offset) / beat) % 1 + 1) % 1;
      scene.pulse = Math.pow(1 - bp, 5) * 0.85 + 0.15;

      this._updatePendingSwipes(now);
      if (this.state !== 'playing') return;
      this._updateHolds();
      this._updateAuto();
      this._updateMisses();
      if (this.state !== 'playing') return;

      // Smooth dynamic score.
      const target = this.targetScore();
      const k = 1 - Math.exp(-dt * 9.5);
      this.displayScore += (target - this.displayScore) * k;
      if (Math.abs(target - this.displayScore) < 0.5) this.displayScore = target;

      this.noteClock = this.songTime;
      this.notes.update(this.songTime, this.approach, this.noteClock, dt);

      if (this.songTime >= this.endTime) {
        this.finish(false);
      }
      return;
    }

    if (this.state === 'failing') {
      const elapsed = now - this.failStart;
      const p = Math.min(1, Math.max(0, elapsed / 1700));
      const e = 1 - Math.pow(1 - p, 3);
      scene.fail = e;
      this.timeScale = 1 - 0.9 * e;
      this.songTime += dt * this.timeScale;
      this.noteClock += dt * this.timeScale;
      scene.pulse = 0.05;
      this.audio.setRate(this.timeScale);
      const red = Math.min(1, elapsed / 900);
      this.ui.setFailRed(red * 0.95);
      this.ui.updateHud(this);
      const k = 1 - Math.exp(-dt * 6);
      this.displayScore += (this.targetScore() - this.displayScore) * k;
      this._updateHolds(true);
      this.notes.update(this.songTime, this.approach, this.noteClock, dt);
      if (elapsed >= 2650) this._finalizeFail();
      return;
    }

    if (this.state === 'celebrating') {
      scene.pulse = 0.2;
      if (now - this.celebrateStart >= 3000) this._finalizeResults();
      return;
    }

    if (this.state === 'paused') {
      scene.pulse = 0;
    }
  }

  _updateClock(now, dt) {
    if (this.fallback) {
      this.songTime += dt;
      return;
    }
    if (this.audio.paused) {
      this.pausedFor += dt;
      // Give play() a moment to start before falling back to the perf clock.
      if (now - this.audioStartPerf > 700) {
        this.fallback = true;
        this.audio.stop();
      }
      return;
    }
    this.pausedFor = 0;
    this.songTime = this.audio.time - this.audioOffset / 1000;
  }

  _updateAuto() {
    if (!this.autoPlay) return;
    const W = this.windows;
    for (const n of this.notesList) {
      if (n.judged) continue;
      const dtNote = n.t - this.songTime;
      if (dtNote <= 0.032 && dtNote > -W.good / 1000 - 0.08) {
        this._judge(n, 'PERFECT', dtNote * 1000, { auto: true });
        if (this.state !== 'playing') return;
      }
    }
  }

  _updateMisses() {
    const limit = this.windows.good / 1000;
    for (const n of this.notesList) {
      if (n.judged || n.pending) continue;
      if (this.songTime - n.t > limit) {
        this._judge(n, 'MISS', -999, { miss: true });
        if (this.state !== 'playing') return;
      }
    }
  }

  /** Cancel any pending swipe gestures without judging them (pause/fail/blur). */
  _cancelPendingSwipes(note = null) {
    if (!this.pendingSwipes.length) return;
    if (note) {
      for (const entry of this.pendingSwipes) {
        if (entry.note === note) entry.note.pending = false;
      }
      this.pendingSwipes = this.pendingSwipes.filter((entry) => entry.note !== note);
      return;
    }
    for (const entry of this.pendingSwipes) entry.note.pending = false;
    this.pendingSwipes.length = 0;
  }

  _updatePendingSwipes(now) {
    if (!this.pendingSwipes.length) return;
    const due = [];
    for (const entry of this.pendingSwipes) {
      if (now - entry.startedAt >= SWIPE_PENDING_MS) due.push(entry);
    }
    for (const entry of due) {
      if (this.state !== 'playing') break;
      this._resolveSwipe(entry, 0);
    }
  }

  _updateHolds(silent = false) {
    for (const n of this.notesList) {
      if (!n.holdActive) continue;
      let held = true;
      if (n.holdSource === 'key') held = !!this.keyDown[n.holdKey];
      else if (n.holdSource === 'pointer') held = this.activePointers.has(n.holdPointer);
      if (!held && n.holdSource !== 'auto') {
        // Releasing during the final moments of a hold (within the same
        // tolerance as the GOOD timing window) completes it instead of
        // breaking it. Only releasing earlier counts as a hold miss.
        const releaseGrace = Math.max(0.14, this.windows.good / 1000);
        if (n.end - this.songTime <= releaseGrace) this._completeHold(n, silent);
        else this._breakHold(n, silent);
        continue;
      }
      while (n.ticksDone < n.ticksTotal && this.songTime >= n.t + (n.ticksDone + 1) * n.tickStep) {
        n.ticksDone++;
        const award = (n.weight * n.tickShare) / n.ticksTotal;
        this.earned += award; n.earned += award;
        if (!silent) {
          this.health = Math.min(100, this.health + 0.14);
          this.maxHealth = Math.max(this.maxHealth, this.health);
          if (n.ticksDone % 2 === 1) {
            this.effects.flashLane(n.lane, 0.3);
            this.effects.burst(LANE_X[n.lane], HIT_Y, HIT_Z, LANE_COLORS[n.lane], 3, { speed: 1.6, gravity: 1.2 });
            this.audio.sfx('holdTick');
          }
        }
      }
      if (this.songTime >= n.end) {
        this._finalizeHold(n, silent);
        continue;
      }
    }
  }

  /* ── input ─────────────────────────────────────────────────────── */
  _syncLaneHints() {
    const count = this.laneCount;
    const on = new Array(count).fill(false);
    for (let i = 0; i < count; i++) on[i] = this.keyDown[i];
    for (const lane of this.activePointers.values()) {
      if (lane >= 0 && lane < count) on[lane] = true;
    }
    for (let i = 0; i < count; i++) this.ui.setKeyHint(i, on[i]);
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.state === 'playing') { e.preventDefault(); this.pause(); }
        else if (this.state === 'paused') { e.preventDefault(); this.resume(); }
        return;
      }
      if (this.state !== 'playing') return;
      const lane = this.keyMap[e.code];
      if (lane === undefined) return;
      e.preventDefault();
      if (e.repeat || this.keyDown[lane]) return;
      this.keyDown[lane] = true;
      this._syncLaneHints();
      this.pressLane(lane, 'key');
    });
    window.addEventListener('keyup', (e) => {
      const lane = this.keyMap[e.code];
      if (lane === undefined) return;
      this.keyDown[lane] = false;
      this._syncLaneHints();
    });
    window.addEventListener('blur', () => {
      this.keyDown.fill(false);
      this.activePointers.clear();
      this.pointerGestures.clear();
      this._cancelPendingSwipes();
      this._syncLaneHints();
    });

    window.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      const target = e.target;
      if (target && target.closest && target.closest('button, input, .screen, .overlay-screen')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this.audio.unlock();
      const lane = this.scene.laneFromClientX(e.clientX);
      this.activePointers.set(e.pointerId, lane);
      this.pointerGestures.set(e.pointerId, {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startAt: performance.now(),
      });
      this._syncLaneHints();
      this.pressLane(lane, 'pointer', e.pointerId, e);
    }, { passive: false });

    // Sliding a finger (or held mouse button) across lanes hits every lane it
    // crosses, so fast left/right streams can be played with one continuous
    // swipe instead of a series of separate taps.
    window.addEventListener('pointermove', (e) => {
      if (this.state !== 'playing' || !this.activePointers.has(e.pointerId)) return;
      if (e.cancelable) e.preventDefault();
      const gesture = this.pointerGestures.get(e.pointerId);
      if (gesture) {
        gesture.lastX = e.clientX;
        gesture.lastY = e.clientY;
        this._checkSwipeDirection(e.pointerId, e.clientX - gesture.startX, e.clientY - gesture.startY);
        if (this.state !== 'playing') return;
      }
      const next = this.scene.laneFromClientX(e.clientX);
      const prev = this.activePointers.get(e.pointerId);
      if (next === prev) return;
      this.activePointers.set(e.pointerId, next);
      this._syncLaneHints();
      if (next < 0) return;
      // If a very fast swipe skips over a lane, fire the skipped lanes in the
      // direction of travel so the gesture still catches every note.
      const step = next > prev ? 1 : -1;
      if (prev >= 0) {
        for (let lane = prev + step; lane !== next; lane += step) {
          this.pressLane(lane, 'pointer', e.pointerId, e);
          if (this.state !== 'playing') return;
        }
      }
      this.pressLane(next, 'pointer', e.pointerId, e);
    }, { passive: false });

    const release = (e) => {
      const hadPointer = this.activePointers.has(e.pointerId);
      const hadGesture = this.pointerGestures.has(e.pointerId);
      if (!hadPointer && !hadGesture) return;
      // A quick tap (or pointer cancel) resolves a pending swipe without a
      // directional flick; it is graded by timing like a wide tap.
      this._resolvePendingForPointer(e.pointerId, 0);
      this.activePointers.delete(e.pointerId);
      this.pointerGestures.delete(e.pointerId);
      this._syncLaneHints();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _swipeThresholdPx() {
    const { left, right } = this.scene.getLaneBounds();
    return Math.max(18, (right - left) * 0.11);
  }

  _checkSwipeDirection(pointerId, dx, dy) {
    if (!this.pendingSwipes.length) return;
    const threshold = this._swipeThresholdPx();
    if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 0.75) return;
    this._resolvePendingForPointer(pointerId, dx > 0 ? 1 : -1);
  }

  _resolvePendingForPointer(pointerId, dir) {
    if (!this.pendingSwipes.length) return;
    const matches = this.pendingSwipes.filter((entry) => entry.pointerId === pointerId);
    for (const entry of matches) {
      if (this.state !== 'playing') {
        entry.note.pending = false;
        this.pendingSwipes = this.pendingSwipes.filter((e) => e !== entry);
        continue;
      }
      this._resolveSwipe(entry, dir);
    }
  }

  _startPendingSwipe(note, lane, pointerId, event) {
    if (note.pending) return;
    const deltaMs = (this.songTime - note.t) * 1000;
    const gesture = this.pointerGestures.get(pointerId);
    const entry = {
      note,
      pointerId,
      lane,
      deltaMs,
      startX: event?.clientX ?? gesture?.startX ?? 0,
      startY: event?.clientY ?? gesture?.startY ?? 0,
      startedAt: performance.now(),
    };
    note.pending = true;
    this.pendingSwipes.push(entry);
    // If the pointer already travelled far enough while sliding across lanes,
    // resolve the flick immediately instead of waiting for the timeout.
    if (gesture) {
      const dx = gesture.lastX - gesture.startX;
      const dy = gesture.lastY - gesture.startY;
      const threshold = this._swipeThresholdPx();
      if (Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * 0.75) {
        this._resolveSwipe(entry, dx > 0 ? 1 : -1);
      }
    }
  }

  _resolveSwipe(entry, dir) {
    const idx = this.pendingSwipes.indexOf(entry);
    if (idx >= 0) this.pendingSwipes.splice(idx, 1);
    const note = entry.note;
    note.pending = false;
    if (this.state !== 'playing' || note.judged) return;

    const W = this.windows;
    const ad = Math.abs(entry.deltaMs);
    let grade;
    if (ad <= W.perfect) grade = 'PERFECT';
    else if (ad <= W.great) grade = 'GREAT';
    else if (ad <= W.good) grade = 'GOOD';
    else grade = 'MISS';

    const expectedDir = note.type === 'swipeL' ? -1 : 1;
    const wrongWay = dir !== 0 && dir !== expectedDir;
    // Reversing the arrow is penalised to GREAT at best — never upgraded
    // from a sloppier timing grade.
    if (wrongWay && grade === 'PERFECT') grade = 'GREAT';

    this._judge(note, grade, entry.deltaMs, {
      source: 'pointer',
      lane: entry.lane,
      pointerId: entry.pointerId,
      wrongWay,
      swipeDir: dir || expectedDir,
      swipeGesture: dir !== 0,
    });
  }

  pressLane(lane, source = 'key', pointerId = null, event = null) {
    if (this.state !== 'playing') return;
    const fxLane = lane >= 0 ? lane : Math.floor(this.laneCount / 2);
    this.scene.triggerLane(fxLane, lane >= 0 ? 0.85 : 0.55);
    this.effects.flashLane(fxLane, lane >= 0 ? 0.7 : 0.3);
    this.audio.sfx('tap', { lane: fxLane });

    const note = this._findCandidate(lane);
    if (!note) return;
    if (source === 'pointer' && isSwipe(note)) {
      this._startPendingSwipe(note, lane, pointerId, event);
      return;
    }
    const deltaMs = (this.songTime - note.t) * 1000;
    const W = this.windows;
    const ad = Math.abs(deltaMs);
    let grade;
    if (ad <= W.perfect) grade = 'PERFECT';
    else if (ad <= W.great) grade = 'GREAT';
    else if (ad <= W.good) grade = 'GOOD';
    else grade = 'MISS';
    this._judge(note, grade, deltaMs, { source, lane, pointerId });
  }

  _findCandidate(lane) {
    const W = this.windows;
    const time = this.songTime;
    let best = null;
    let bestAbs = Infinity;
    for (const n of this.notesList) {
      if (n.judged) continue;
      const dt = time - n.t;
      if (dt < -W.good / 1000 || dt > W.good / 1000) continue;
      if (!isWide(n) && n.lane !== lane) continue;
      const abs = Math.abs(dt);
      if (abs < bestAbs) { bestAbs = abs; best = n; }
    }
    return best;
  }

  /* ── judgement ─────────────────────────────────────────────────── */
  _judge(note, grade, deltaMs, opts = {}) {
    if (note.judged) return;
    if (note.pending) {
      note.pending = false;
      this._cancelPendingSwipes(note);
    }
    const factor = GRADE_FACTOR[grade];
    const hold = note.type === 'hold';
    const wide = isWide(note);
    const wrongWay = !!opts.wrongWay;
    const x = wide ? 0 : LANE_X[note.lane];
    const color = wide ? (note.type === 'beam' ? '#bfefff' : '#ff9be1') : LANE_COLORS[note.lane];

    note.judged = true;
    note.grade = grade;
    note.judgeTime = this.songTime;
    note.source = opts.source || 'auto';
    note.wrongWay = wrongWay;

    this.counts[grade]++;

    if (grade === 'MISS') {
      note.missed = true;
      this.combo = 0;
      this.health = Math.max(0, this.health - (MISS_PENALTY[this.diff] ?? MISS_PENALTY.HD));
      this.ui.showJudgement('MISS', deltaMs, 0);
      this.audio.sfx('miss');
      this.effects.judgeHit(x, HIT_Y, HIT_Z, 'MISS', '#ff4d6d', { wide });
      if (wide) this.effects.flashLine(0.4);
      this.notes.onMiss(note);
      this.shake = Math.max(this.shake, wide ? 0.25 : 0.1);
    } else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.health = Math.min(100, this.health + HIT_GAIN[grade]);
      this.maxHealth = Math.max(this.maxHealth, this.health);
      const share = hold ? note.headShare : 1;
      const award = note.weight * factor * share;
      this.earned += award; note.earned += award;

      this.ui.showJudgement(grade, deltaMs, this.combo, { wrongWay });
      if (wrongWay) this.audio.sfx('wrongWay');
      else this.audio.sfx(grade.toLowerCase());

      const power = grade === 'PERFECT' ? 1 : grade === 'GREAT' ? 0.72 : 0.42;
      if (note.type === 'beam') {
        this.scene.triggerAll(1);
        this.effects.judgeHit(0, HIT_Y, HIT_Z, grade, '#bfefff', { wide: true });
        this.effects.beamBurst(HIT_Y, HIT_Z, '#bfefff', grade === 'PERFECT' ? 90 : 64);
        this.effects.ring(0, HIT_Y, HIT_Z, '#ffffff', { s0: 0.5, s3: 2.6, life: 0.55, billboard: true, opacity: 0.9 });
        this.effects.flashLine(1);
        this.audio.sfx('beam');
        this.shake = Math.max(this.shake, 0.36 * power);
        this.ui.flashScreen();
        this.notes.onHit(note);
      } else if (isSwipe(note)) {
        const expectedDir = note.type === 'swipeL' ? -1 : 1;
        const shownDir = wrongWay ? (opts.swipeDir || expectedDir) : expectedDir;
        const swipeColor = wrongWay ? '#ffd35c' : '#ff9be1';
        const swipeAccent = wrongWay ? '#fff1b0' : '#ffd0f2';
        this.scene.triggerAll(wrongWay ? 0.5 : 0.85);
        this.effects.judgeHit(0, HIT_Y, HIT_Z, grade, swipeColor, { wide: true });
        for (let i = 0; i < this.laneCount; i++) {
          const bx = LANE_X[i];
          const c = wrongWay ? '#ffd35c' : LANE_COLORS[i];
          this.effects.burst(bx, HIT_Y, HIT_Z, c, wrongWay ? 3 : 5, { speed: 4.4, gravity: 2.2 });
          this.effects.flashLane(i, wrongWay ? 0.35 : 0.6);
        }
        this.effects.pillar(-shownDir * 1.6, HIT_Y + 1.6, HIT_Z, swipeColor, 2.4, 5.0, 0.5, 0.75);
        this.effects.pillar(shownDir * 1.6, HIT_Y + 1.6, HIT_Z, swipeAccent, 2.4, 5.0, 0.5, 0.6);
        this.effects.ring(0, HIT_Y, HIT_Z, swipeColor, { s0: 0.5, s3: 4.6, life: 0.62, opacity: 0.9 });
        this.effects.flashLine(wrongWay ? 0.35 : 0.7);
        this.effects.swipeBurst(shownDir, wrongWay ? '#ffd35c' : '#ffd6f8', { wrong: wrongWay });
        if (wrongWay) {
          this.ui.showSwipeFeedback('wrong', shownDir);
          this.shake = Math.max(this.shake, 0.28 * power);
        } else {
          this.ui.showSwipeFeedback('ok', expectedDir);
          this.audio.sfx('swipeOk', { dir: expectedDir });
          this.audio.sfx('swipe', { dir: expectedDir });
          this.shake = Math.max(this.shake, 0.22 * power);
        }
        this.notes.onHit(note);
      } else {
        this.scene.triggerLane(note.lane, 1);
        this.effects.judgeHit(x, HIT_Y, HIT_Z, grade, LANE_COLORS[note.lane]);
        this.effects.flashLane(note.lane, grade === 'PERFECT' ? 1 : grade === 'GREAT' ? 0.75 : 0.5);
        this.shake = Math.max(this.shake, 0.1 * power);
        if (hold) {
          note.holdActive = true;
          note.holdSource = opts.source === 'auto' ? 'auto' : opts.source;
          note.holdKey = opts.lane;
          note.holdPointer = opts.pointerId;
          this.notes.startHold(note);
        } else {
          this.notes.onHit(note);
        }
      }
      this._maybeGoldLink(note);
    }

    if (this.health <= 0 && this.state === 'playing') this.startFail();
  }

  /**
   * Reward simultaneous notes hit within LINK_WINDOW_S of each other with a
   * golden link spanning their lanes.  Fires once per group, and only when
   * every peer was hit cleanly (no misses or wrong-way swipes).
   */
  _maybeGoldLink(note) {
    const peers = note.simPeers;
    if (!peers || peers.length < 2 || note.linkFired) return;
    let minT = Infinity;
    let maxT = -Infinity;
    for (const p of peers) {
      if (!p.judged) return;
      if (p.grade === 'MISS' || p.wrongWay) return;
      if (!Number.isFinite(p.judgeTime)) return;
      if (p.judgeTime < minT) minT = p.judgeTime;
      if (p.judgeTime > maxT) maxT = p.judgeTime;
    }
    if (maxT - minT > LINK_WINDOW_S) return;
    for (const p of peers) p.linkFired = true;

    const pts = peers
      .filter((p) => !isWide(p))
      .map((p) => ({ lane: p.lane, x: LANE_X[p.lane] }))
      .sort((a, b) => a.x - b.x);
    if (pts.length < 2) return;
    this.effects.goldLink(pts.map((p) => p.x));
    for (const p of pts) {
      this.scene.triggerLane(p.lane, 0.7);
      this.effects.flashLane(p.lane, 0.5);
    }
    this.effects.flashLine(0.35);
    this.audio.sfx('goldLink');
  }

  _completeHold(note, silent = false) {
    // Grant any remaining ticks before the tail payout so an on-time (or
    // slightly early, within tolerance) release keeps full hold credit.
    while (note.ticksDone < note.ticksTotal) {
      note.ticksDone++;
      const award = (note.weight * note.tickShare) / note.ticksTotal;
      this.earned += award; note.earned += award;
      if (!silent) {
        this.health = Math.min(100, this.health + 0.14);
        this.maxHealth = Math.max(this.maxHealth, this.health);
      }
    }
    this._finalizeHold(note, silent);
  }

  _breakHold(note, silent = false) {
    note.holdActive = false;
    note.holdBroken = true;
    // A broken hold reclassifies its head judgement as a miss so every chart
    // note always contributes exactly once to the accuracy denominator.
    if (note.grade && note.grade !== 'MISS' && this.counts[note.grade] > 0) {
      this.counts[note.grade]--;
    }
    if (note.grade !== 'MISS') this.counts.MISS++;
    note.grade = 'MISS';
    note.missed = true;
    this.combo = 0;
    this.health = Math.max(0, this.health - (MISS_PENALTY[this.diff] ?? MISS_PENALTY.HD) * 0.6);
    if (!silent) {
      this.ui.showJudgement('MISS', 0, 0);
      this.audio.sfx('miss');
      this.effects.judgeHit(LANE_X[note.lane], HIT_Y, HIT_Z, 'MISS', '#ff4d6d');
    }
    this.notes.breakHold(note);
    if (this.health <= 0 && this.state === 'playing') this.startFail();
  }

  _finalizeHold(note, silent = false) {
    note.holdActive = false;
    const award = note.weight * note.tailShare;
    this.earned += award; note.earned += award;
    if (!silent) {
      this.health = Math.min(100, this.health + 0.7);
      this.maxHealth = Math.max(this.maxHealth, this.health);
      this.effects.burst(LANE_X[note.lane], HIT_Y, HIT_Z, '#ffffff', 14, { speed: 4.2 });
      this.effects.ring(LANE_X[note.lane], HIT_Y, HIT_Z, LANE_COLORS[note.lane], {
        s0: 0.3, s3: 1.8, life: 0.45, billboard: true, opacity: 0.85,
      });
      this.effects.flashLane(note.lane, 0.7);
      this.audio.sfx('perfect');
    }
    this.notes.endHold(note);
  }

  /* ── fail / finish ─────────────────────────────────────────────── */
  startFail() {
    if (this.state === 'failing' || this.state === 'results') return;
    this.state = 'failing';
    this.failStart = performance.now();
    this.timeScale = 1;
    this.scene.setMode('failing');
    this.scene.fail = 0;
    this.ui.hideReady();
    this.ui.showFailed();
    this.audio.sfx('fail');
    this.audio.setRate(1);
    for (const n of this.notesList) {
      if (n.holdActive) {
        n.holdActive = false;
        this.notes.endHold(n);
      }
    }
  }

  _finalizeFail() {
    this.state = 'results';
    this.autoPlay = false;
    this.audio.stop();
    this.displayScore = this.targetScore();
    this.ui.setFailRed(0.25);
    this.ui.updateHud(this);
    this.ui.showResults(this, { failed: true, grade: 'F', newBest: false });
    this.scene.setMode('results');
  }

  finish(failed = false) {
    if (this.state !== 'playing') return;
    // Leave the playing state first so accounting for leftover notes never
    // triggers a fail transition on top of the completion celebration.
    this.state = 'celebrating';
    this.autoPlay = false;
    this.audio.stop();
    this.songTime = Math.max(this.songTime, this.lastNoteEnd);
    // Ensure any hold is closed out silently (no late SFX/effect spam).
    for (const n of this.notesList) {
      if (n.holdActive) this._finalizeHold(n, true);
    }
    // Account for every remaining note so results always reflect the full
    // chart, but without firing miss sounds or hit effects at the finish line.
    for (const n of this.notesList) {
      if (n.judged) continue;
      n.judged = true;
      n.grade = 'MISS';
      n.missed = true;
      this.counts.MISS++;
      this.combo = 0;
      this.notes.onMiss(n);
    }
    this.displayScore = this.targetScore();
    this.ui.updateHud(this);
    this.ui.hideReady();

    const totalJudged = this.counts.PERFECT + this.counts.GREAT + this.counts.GOOD + this.counts.MISS;
    const outcome = totalJudged > 0 && this.counts.PERFECT === totalJudged
      ? 'AP'
      : this.counts.MISS === 0 ? 'FC' : 'CLEAR';
    const grade = this.getGrade();
    const newBest = this.ui.recordBest(this.diff, Math.round(this.displayScore), this.getAccuracy(), grade);
    this.pendingResult = { failed: false, grade, newBest, outcome };

    this.state = 'celebrating';
    this.autoPlay = false;
    this.celebrateStart = performance.now();
    this.scene.setMode('results');
    this.ui.showCelebration(outcome, 3000);
    if (this.audio.ctx) {
      this.audio.sfx(outcome === 'AP' ? 'ap' : outcome === 'FC' ? 'fc' : 'clear');
    }
    const burstColor = outcome === 'AP' ? '#ffd166' : outcome === 'FC' ? '#ffe07a' : '#bfefff';
    this.effects.beamBurst(HIT_Y, HIT_Z, burstColor, outcome === 'AP' ? 90 : 60);
    this.effects.flashLine(1);
    this.ui.flashScreen();
  }

  _finalizeResults() {
    if (this.state !== 'celebrating') return;
    this.state = 'results';
    this.autoPlay = false;
    this.celebrateStart = 0;
    const result = this.pendingResult || {
      failed: false, grade: this.getGrade(), newBest: false, outcome: 'CLEAR',
    };
    this.pendingResult = null;
    this.ui.showResults(this, result);
    this.scene.setMode('results');
  }

  failNow() {
    if (this.state === 'playing') {
      this.health = 0;
      this.startFail();
    }
  }

  /* ── debug helpers (also used for automated verification) ─────── */
  seek(t) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    // Offline/static servers may not support HTTP range requests, so seek
    // hands the clock to the deterministic performance timer.
    this.fallback = true;
    this.audio.stop();
    this.songTime = t;
    this.noteClock = t;
    this.audioStartPerf = performance.now();
    this.pausedFor = 0;
  }

  /**
   * Instantly simulate an all-perfect run up to time t, then continue from
   * there (with bot mode optionally enabled). Useful for screenshots/tests.
   */
  warp(t, keepBot = true) {
    if (this.state !== 'playing') return;
    if (!this.autoPlay) this.autoPlay = true;
    this._cancelPendingSwipes();
    this.pointerGestures.clear();
    this.earned = 0;
    this.combo = 0; this.maxCombo = 0;
    this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
    this.health = START_HEALTH; this.maxHealth = START_HEALTH;
    for (const n of this.notesList) {
      n.judged = false; n.missed = false; n.holdActive = false; n.holdBroken = false;
      n.earned = 0; n.ticksDone = 0; n.spawned = false; n.view = null; n.skipView = false; n.holdSource = null;
      n.pending = false; n.linkFired = false; n.wrongWay = false; n.judgeTime = -Infinity;
      n.grade = null;
    }
    this.notes.setChart(this.notesList);
    for (const n of this.notesList) {
      const endT = n.end ?? n.t;
      if (endT <= t - 0.06) {
        n.judged = true; n.grade = 'PERFECT'; n.skipView = true;
        this.counts.PERFECT++;
        this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.health = Math.min(100, this.health + HIT_GAIN.PERFECT);
        this.maxHealth = Math.max(this.maxHealth, this.health);
        this.earned += n.weight; n.earned = n.weight;
        if (n.type === 'hold') n.ticksDone = n.ticksTotal;
      } else if (n.type === 'hold' && n.t <= t - 0.04 && endT > t) {
        n.judged = true; n.grade = 'PERFECT'; n.holdActive = true; n.holdSource = 'auto';
        this.counts.PERFECT++;
        this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.health = Math.min(100, this.health + HIT_GAIN.PERFECT);
        this.maxHealth = Math.max(this.maxHealth, this.health);
        this.earned += n.weight * n.headShare; n.earned = n.weight * n.headShare;
        n.ticksDone = Math.min(n.ticksTotal, Math.floor((t - n.t) / n.tickStep));
        this.earned += (n.weight * n.tickShare * n.ticksDone) / n.ticksTotal;
      } else if (n.t < t - 0.25) {
        // Within approach window but not yet due — allow it to spawn normally.
        n.skipView = false;
      }
    }
    this.seek(t);
    this.displayScore = this.targetScore();
    this.notes.reset();
    for (const n of this.notesList) { n.spawned = false; n.view = null; }
    this.effects.reset();
    if (!keepBot) this.autoPlay = false;
  }
}
