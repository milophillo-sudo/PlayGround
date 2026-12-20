import { LANE_COLORS } from './textures.js';

const BEST_KEY = 'astral-rhythm-best-v1';
const SETTINGS_KEY = 'astral-rhythm-settings-v1';

const GRADE_COLORS = {
  SSS: '#ffe07a', SS: '#9efcff', S: '#9efcff', A: '#8dffc4', B: '#7aa7ff', C: '#ffd35c', D: '#ff9dae', F: '#ff5470',
};

function fmtScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(7, '0');
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

export class UI {
  constructor(data, callbacks) {
    this.data = data;
    this.cb = callbacks;
    this.chart = data.charts.NM;
    this.difficulty = 'NM';
    this.best = readJSON(BEST_KEY, {});
    this.settings = Object.assign({ offset: 0, volume: 80, noteSpeed: 1 }, readJSON(SETTINGS_KEY, {}));
    this._cache = {};
    this._judgeTimer = null;
    this._resultAnim = 0;
    this._readyTimer = null;

    const $ = (id) => document.getElementById(id);
    this.e = {
      loading: $('screen-loading'), bootFill: $('boot-fill'), bootStatus: $('boot-status'), bootPct: $('boot-pct'),
      menu: $('screen-menu'), hud: $('hud'),
      diffCards: [...document.querySelectorAll('.diff-card')],
      waveform: $('waveform'), metaBpm: $('meta-bpm'), metaDuration: $('meta-duration'),
      readoutLevel: $('readout-level'), readoutName: $('readout-name'), readoutNotes: $('readout-notes'),
      readoutFill: $('readout-fill'), readoutTaps: $('readout-taps'), readoutHolds: $('readout-holds'),
      readoutSwipes: $('readout-swipes'), readoutBeams: $('readout-beams'),
      noteSpeed: $('note-speed'), noteSpeedVal: $('note-speed-val'),
      offset: $('offset'), offsetVal: $('offset-val'), volume: $('volume'), volumeVal: $('volume-val'),
      menuClock: $('menu-clock'),
      score: $('score'), accuracy: $('accuracy'), progress: $('song-progress'),
      comboWrap: $('combo-wrap'), combo: $('combo'),
      gaugeWrap: $('gauge-wrap'), gaugeFill: $('gauge-fill'), gaugeValue: $('gauge-value'), gaugeState: $('gauge-state'),
      countPerfect: $('count-perfect'), countGreat: $('count-great'), countGood: $('count-good'), countMiss: $('count-miss'),
      counterEls: {
        perfect: document.querySelector('.counter[data-grade="perfect"]'),
        great: document.querySelector('.counter[data-grade="great"]'),
        good: document.querySelector('.counter[data-grade="good"]'),
        miss: document.querySelector('.counter[data-grade="miss"]'),
      },
      judgePop: $('judge-pop'), judgeText: $('judge-text'), judgeSub: $('judge-sub'),
      hudDiff: $('hud-diff'), hudBpm: $('hud-bpm'),
      keyHints: [...document.querySelectorAll('.key-hint')],
      hudTip: $('hud-tip'),
      ready: $('ready-overlay'), readyWord: $('ready-word'), readySub: $('ready-sub'),
      failed: $('failed-overlay'), fxRed: $('fx-red'), fxFlash: $('fx-flash'),
      pause: $('screen-pause'), pauseScore: $('pause-score'), pauseCombo: $('pause-combo'), pauseAcc: $('pause-acc'),
      results: $('screen-results'), resultsCard: $('results-card'),
      resultKicker: $('result-kicker'), resultTrack: $('result-track'), resultScore: $('result-score'),
      resultAccuracy: $('result-accuracy'), resultCombo: $('result-combo'), resultGauge: $('result-gauge'),
      resultGrade: $('result-grade'), gradeRing: $('grade-ring'), newBest: $('new-best'),
      resultPerfect: $('result-perfect'), resultGreat: $('result-great'), resultGood: $('result-good'), resultMiss: $('result-miss'),
      btnStart: $('btn-start'), btnPause: $('btn-pause'), btnResume: $('btn-resume'),
      btnPauseRestart: $('btn-pause-restart'), btnQuit: $('btn-quit'), btnRetry: $('btn-retry'), btnResultsMenu: $('btn-results-menu'),
      comboPop: null,
    };

    this._buildWaveform();
    this._bind();
    this._startClock();
    this._applySettingsToInputs();
  }

  /* ── boot / menu ───────────────────────────────────────────────── */
  _buildWaveform() {
    const wave = this.data.analysis.waveform;
    const max = Math.max(...wave, 0.001);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < wave.length; i++) {
      const bar = document.createElement('span');
      bar.className = 'wave-bar';
      const h = Math.max(0.08, Math.pow(wave[i] / max, 0.72));
      bar.style.height = `${(6 + h * 94).toFixed(1)}%`;
      bar.style.animationDelay = `${(-(i * 37) % 3200)}ms`;
      frag.appendChild(bar);
    }
    this.e.waveform.appendChild(frag);
    const s = this.data.song;
    this.e.metaBpm.textContent = Math.round(s.bpm);
    const dur = Math.round(s.duration);
    this.e.metaDuration.textContent = `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}`;
  }

  _startClock() {
    const tick = () => {
      const d = new Date();
      const pad = (v) => String(v).padStart(2, '0');
      if (this.e.menuClock) this.e.menuClock.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    };
    tick();
    this._clock = setInterval(tick, 1000);
  }

  _bind() {
    this.e.diffCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.selectDifficulty(card.dataset.diff, true);
      });
    });
    this.e.btnStart.addEventListener('click', () => this.cb.start?.());
    this.e.btnPause.addEventListener('click', () => this.cb.pause?.());
    this.e.btnResume.addEventListener('click', () => this.cb.resume?.());
    this.e.btnPauseRestart.addEventListener('click', () => this.cb.restart?.());
    this.e.btnQuit.addEventListener('click', () => this.cb.quit?.());
    this.e.btnRetry.addEventListener('click', () => this.cb.restart?.());
    this.e.btnResultsMenu.addEventListener('click', () => this.cb.menu?.());
    this.e.noteSpeed.addEventListener('input', () => {
      this.settings.noteSpeed = Number(this.e.noteSpeed.value);
      this._applySettingsToInputs();
      this.cb.settings?.(this.settings);
    });
    this.e.offset.addEventListener('input', () => {
      this.settings.offset = Number(this.e.offset.value);
      this._applySettingsToInputs();
      this.cb.settings?.(this.settings);
    });
    this.e.volume.addEventListener('input', () => {
      this.settings.volume = Number(this.e.volume.value);
      this._applySettingsToInputs();
      this.cb.settings?.(this.settings);
    });
    // Button sound feedback.
    document.querySelectorAll('button').forEach((b) => {
      b.addEventListener('pointerenter', () => this.cb.hover?.());
    });
  }

  _applySettingsToInputs() {
    const speed = Math.min(2, Math.max(0.5, Number(this.settings.noteSpeed) || 1));
    this.settings.noteSpeed = speed;
    this.e.noteSpeed.value = String(speed);
    this.e.noteSpeedVal.textContent = `${speed.toFixed(2)}×`;
    this.e.offset.value = String(this.settings.offset);
    this.e.offsetVal.textContent = `${this.settings.offset > 0 ? '+' : ''}${this.settings.offset} ms`;
    this.e.volume.value = String(this.settings.volume);
    this.e.volumeVal.textContent = `${this.settings.volume}%`;
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch {}
  }

  setBoot(pct, text) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    this.e.bootFill.style.width = `${p}%`;
    this.e.bootPct.textContent = `${p}%`;
    if (text) this.e.bootStatus.textContent = text;
  }

  hideLoading() {
    this.e.loading.style.transition = 'opacity .5s ease';
    this.e.loading.style.opacity = '0';
    setTimeout(() => this.e.loading.classList.add('hidden'), 520);
  }

  showMenu() {
    this.e.menu.classList.remove('hidden');
    this.e.hud.classList.add('hidden');
    this.e.pause.classList.add('hidden');
    this.e.results.classList.add('hidden');
    this.e.ready.classList.add('hidden');
    this.e.failed.classList.add('hidden');
    document.body.classList.remove('failing');
    this.e.fxRed.style.opacity = '0';
  }

  hideMenu() {
    this.e.menu.classList.add('hidden');
  }

  selectDifficulty(diff, user = false) {
    const chart = this.data.charts[diff];
    if (!chart) return;
    this.difficulty = diff;
    this.chart = chart;
    this.e.diffCards.forEach((card) => {
      const on = card.dataset.diff === diff;
      card.classList.toggle('selected', on);
      card.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const root = document.documentElement.style;
    root.setProperty('--accent', chart.color);
    root.setProperty('--accent-2', chart.accent);
    const rgb = this._hexToRgb(chart.color);
    root.setProperty('--accent-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    this.cb.difficulty?.(diff, chart, user);
    this._refreshReadout();
  }

  _hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  _refreshReadout() {
    const c = this.chart;
    this.e.readoutLevel.textContent = `LV.${String(c.level).padStart(2, '0')}`;
    this.e.readoutName.textContent = c.label;
    this.e.readoutNotes.textContent = `${c.counts.total} NOTES`;
    this.e.readoutFill.style.width = `${Math.min(100, (c.level / 12) * 100)}%`;
    this.e.readoutTaps.textContent = c.counts.tap;
    this.e.readoutHolds.textContent = c.counts.hold;
    this.e.readoutSwipes.textContent = c.counts.swipe;
    this.e.readoutBeams.textContent = c.counts.beam;
    this.e.diffCards.forEach((card) => {
      const bestEl = card.querySelector('[data-best]');
      const rec = this.best[card.dataset.diff];
      bestEl.textContent = rec ? fmtScore(rec.score) : '—';
    });
  }

  getBest(diff) {
    return this.best[diff] || null;
  }

  recordBest(diff, score, accuracy, grade) {
    const prev = this.best[diff];
    if (!prev || score > prev.score) {
      this.best[diff] = { score: Math.round(score), accuracy, grade };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(this.best)); } catch {}
      this._refreshReadout();
      return true;
    }
    return false;
  }

  /* ── HUD ───────────────────────────────────────────────────────── */
  showHud() {
    this._cache = {};
    this.e.menu.classList.add('hidden');
    this.e.results.classList.add('hidden');
    this.e.pause.classList.add('hidden');
    this.e.hud.classList.remove('hidden');
    const c = this.chart;
    this.e.hudDiff.textContent = `${this.difficulty} ${String(c.level).padStart(2, '0')}`;
    this.e.hudBpm.textContent = `${Math.round(this.data.song.bpm)} BPM`;
    this.e.hudTip.classList.remove('fade');
    this.e.judgePop.className = 'judge-pop';
    this.e.judgePop.style.animation = 'none';
    this.e.comboWrap.classList.remove('on', 'pop');
    this.e.countPerfect.textContent = '0';
    this.e.countGreat.textContent = '0';
    this.e.countGood.textContent = '0';
    this.e.countMiss.textContent = '0';
    this.e.score.textContent = '0000000';
    this.e.accuracy.textContent = '100.00%';
    this.e.progress.style.transform = 'scaleX(0)';
    this.e.gaugeWrap.classList.remove('danger');
    this.e.keyHints.forEach((k) => k.classList.remove('on'));
    this._cache.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
  }

  hideHud() {
    this.e.hud.classList.add('hidden');
  }

  updateHud(g) {
    const c = this._cache;
    const score = Math.round(g.displayScore);
    if (c.score !== score) { c.score = score; this.e.score.textContent = fmtScore(score); }
    const acc = g.getAccuracy() * 100;
    const accText = `${acc.toFixed(2)}%`;
    if (c.acc !== accText) { c.acc = accText; this.e.accuracy.textContent = accText; }
    const hp = Math.max(0, Math.min(100, g.health));
    const hpKey = Math.round(hp * 10);
    if (c.hpKey !== hpKey) {
      c.hpKey = hpKey;
      this.e.gaugeFill.style.transform = `scaleX(${(hp / 100).toFixed(4)})`;
      this.e.gaugeValue.textContent = `${Math.round(hp)}%`;
      const state = hp > 85 ? 'OVERDRIVE' : hp > 60 ? 'STABLE' : hp > 30 ? 'CAUTION' : 'CRITICAL';
      this.e.gaugeState.textContent = state;
      this.e.gaugeWrap.classList.toggle('danger', hp <= 30);
    }
    const combo = g.combo;
    if (c.combo !== combo) {
      c.combo = combo;
      this.e.combo.textContent = combo;
      this.e.comboWrap.classList.toggle('on', combo > 0);
    }
    const prog = g.getProgress();
    const pKey = Math.round(prog * 2000);
    if (c.prog !== pKey) {
      c.prog = pKey;
      this.e.progress.style.transform = `scaleX(${prog.toFixed(4)})`;
    }
    const counts = g.counts;
    for (const grade of ['PERFECT', 'GREAT', 'GOOD', 'MISS']) {
      if (c.counts[grade] !== counts[grade]) {
        c.counts[grade] = counts[grade];
        const key = grade.toLowerCase();
        const el = this.e[`count${grade[0]}${grade.slice(1).toLowerCase()}`];
        if (el) el.textContent = counts[grade];
        const row = this.e.counterEls[key];
        if (row) {
          row.classList.remove('bump');
          void row.offsetWidth;
          row.classList.add('bump');
        }
      }
    }
    // Fade the tutorial tip after some progress.
    if (!c.tipFaded && g.songTime > 16) {
      c.tipFaded = true;
      this.e.hudTip.classList.add('fade');
    }
  }

  showJudgement(grade, deltaMs, combo) {
    const pop = this.e.judgePop;
    const cls = grade.toLowerCase();
    pop.className = 'judge-pop';
    pop.style.animation = 'none';
    void pop.offsetWidth;
    pop.style.animation = '';
    this.e.judgeText.textContent = grade;
    let sub = '';
    if (grade === 'MISS') sub = 'SIGNAL LOST';
    else if (Math.abs(deltaMs) < 14) sub = 'SYNC';
    else sub = `${deltaMs > 0 ? 'LATE' : 'EARLY'} ${deltaMs > 0 ? '+' : '−'}${Math.abs(Math.round(deltaMs))} ms`;
    this.e.judgeSub.textContent = sub;
    pop.classList.add('show', cls);
    // Restart counter/combo pops.
    if (combo > 0) {
      this.e.comboWrap.classList.remove('pop');
      void this.e.comboWrap.offsetWidth;
      this.e.comboWrap.classList.add('pop');
    }
  }

  setKeyHint(lane, on) {
    const el = this.e.keyHints[lane];
    if (el) el.classList.toggle('on', on);
  }

  showReady() {
    clearTimeout(this._readyTimer);
    const el = this.e.ready;
    el.classList.add('hidden');
    this.e.readyWord.textContent = 'READY';
    this.e.readyWord.dataset.text = 'READY';
    this.e.readySub.textContent = 'SYNCING ASTRAL FIELD';
    void el.offsetWidth;
    el.classList.remove('hidden');
  }

  showGo() {
    const el = this.e.ready;
    const word = this.e.readyWord;
    word.textContent = 'GO';
    word.dataset.text = 'GO';
    word.style.animation = 'none';
    void word.offsetWidth;
    word.style.animation = '';
    this.e.readySub.textContent = 'STREAM ONLINE';
    clearTimeout(this._readyTimer);
    this._readyTimer = setTimeout(() => el.classList.add('hidden'), 700);
  }

  hideReady() {
    clearTimeout(this._readyTimer);
    this.e.ready.classList.add('hidden');
  }

  showFailed() {
    const el = this.e.failed;
    el.classList.add('hidden');
    void el.offsetWidth;
    el.classList.remove('hidden');
    document.body.classList.add('failing');
  }

  hideFailed() {
    this.e.failed.classList.add('hidden');
    document.body.classList.remove('failing');
  }

  setFailRed(p) {
    this.e.fxRed.style.opacity = String(Math.max(0, Math.min(1, p)));
  }

  flashScreen() {
    const el = this.e.fxFlash;
    el.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('on')));
  }

  showPause(g) {
    this.e.pauseScore.textContent = fmtScore(g.displayScore);
    this.e.pauseCombo.textContent = g.combo;
    this.e.pauseAcc.textContent = `${(g.getAccuracy() * 100).toFixed(2)}%`;
    this.e.pause.classList.remove('hidden');
  }

  hidePause() {
    this.e.pause.classList.add('hidden');
  }

  showResults(g, info) {
    const { failed, grade, newBest } = info;
    cancelAnimationFrame(this._resultAnim);
    this.e.failed.classList.add('hidden');
    document.body.classList.remove('failing');
    this.e.fxRed.style.transition = 'opacity .8s ease';
    this.e.fxRed.style.opacity = failed ? '0.25' : '0';
    setTimeout(() => { this.e.fxRed.style.transition = 'opacity .2s linear'; }, 900);

    const card = this.e.resultsCard;
    card.classList.toggle('failed', failed);
    this.e.resultKicker.textContent = failed ? 'SIGNAL LOST' : 'RUN COMPLETE';
    this.e.resultTrack.textContent = `MOMENTUM // ${this.difficulty} ${String(this.chart.level).padStart(2, '0')}`;
    this.e.resultAccuracy.textContent = `${(g.getAccuracy() * 100).toFixed(2)}%`;
    this.e.resultCombo.textContent = g.maxCombo;
    this.e.resultGauge.textContent = `${Math.round(g.maxHealth)}%`;
    this.e.resultPerfect.textContent = g.counts.PERFECT;
    this.e.resultGreat.textContent = g.counts.GREAT;
    this.e.resultGood.textContent = g.counts.GOOD;
    this.e.resultMiss.textContent = g.counts.MISS;
    this.e.resultGrade.textContent = grade;
    const color = failed ? GRADE_COLORS.F : (GRADE_COLORS[grade] || '#9efcff');
    this.e.gradeRing.style.setProperty('--grade', color);
    this.e.gradeRing.style.setProperty('--accent-rgb', this._hexToRgb(color).r + ',' + this._hexToRgb(color).g + ',' + this._hexToRgb(color).b);
    this.e.newBest.classList.toggle('hidden', !newBest);

    this.e.results.classList.remove('hidden');
    // Re-trigger card animation.
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';

    const target = Math.round(g.displayScore);
    const start = performance.now();
    const duration = 1100;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      this.e.resultScore.textContent = fmtScore(target * e);
      if (p < 1) this._resultAnim = requestAnimationFrame(tick);
    };
    this._resultAnim = requestAnimationFrame(tick);
  }

  hideResults() {
    cancelAnimationFrame(this._resultAnim);
    this.e.results.classList.add('hidden');
  }

  resetOverlays() {
    this.hideReady();
    this.hideFailed();
    this.hidePause();
    this.hideResults();
    this.e.fxRed.style.opacity = '0';
  }
}
