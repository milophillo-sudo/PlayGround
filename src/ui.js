import { LANE_COLORS } from './textures.js';
import { paintRankEmblem, rankPalette, rankLetter, GRADE_TO_RANK } from './rank.js';
import { paintPPEmblem, ppPalette, getPPInfo, chartPP, gradeFromAccuracy, PP_TIERS } from './pp.js';
import { RESULT_MUSIC_VARIANTS } from './audio.js';

const BEST_KEY = 'astral-rhythm-best-v1';
const SETTINGS_KEY = 'astral-rhythm-settings-v1';

const GRADE_COLORS = {
  X: '#ffd75e', SSS: '#ffe07a', SS: '#9efcff', S: '#9efcff', A: '#8dffc4', B: '#7aa7ff', C: '#ffd35c', D: '#ff9dae', F: '#ff5470',
};

function fmtScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(7, '0');
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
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
    this.songs = Array.isArray(data.songs) && data.songs.length
      ? data.songs
      : [{ id: 'momentum', song: data.song, analysis: data.analysis, charts: data.charts }];
    const defaultIndex = Math.max(0, this.songs.findIndex((s) => s.id === (data.defaultSong || this.songs[0].id)));
    this.songIndex = defaultIndex;
    this.songData = this.songs[defaultIndex];
    this.difficulty = Object.keys(this.songData.charts)[0];
    this.chart = this.songData.charts[this.difficulty];
    this._songDiff = readJSON('astral-rhythm-song-diff-v1', {});
    this.best = readJSON(BEST_KEY, {});
    this.settings = Object.assign({ offset: 0, volume: 80, noteSpeed: 1, autoPlay: false }, readJSON(SETTINGS_KEY, {}));
    this._cache = {};
    this._judgeTimer = null;
    this._resultAnim = 0;
    this._readyTimer = null;
    this._celebrateTimer = null;
    this._celebration = null;
    this._songLoading = false;
    this._rankInfo = { rank: 0, value: -1, pct: -1, state: '' };
    this._rankUpTimer = null;
    this._swipeTimer = null;
    this.scene = null;
    this._railSig = '';
    this._railResizeBound = false;
    this._resultMusic = { kind: 'pass', index: 0 };
    this._resultMusicSelection = { pass: 0, fail: 0 };
    this.profileOpen = false;

    const $ = (id) => document.getElementById(id);
    this.e = {
      loading: $('screen-loading'), bootFill: $('boot-fill'), bootStatus: $('boot-status'), bootPct: $('boot-pct'),
      menu: $('screen-menu'), hud: $('hud'),
      songSwitch: $('song-tabs'), btnChangeSong: $('btn-change-song'), changeSongNext: $('change-song-next'), difficultyList: $('difficulty-list'),
      diffCards: [],
      heroTitle: $('hero-title'), heroSub: $('hero-sub'), heroCopy: $('hero-copy'),
      kickerId: $('kicker-id'), brandTag: $('brand-tag'),
      waveform: $('waveform'), metaBpm: $('meta-bpm'), metaDuration: $('meta-duration'),
      metaLanes: $('meta-lanes'), metaStart: $('meta-start'), metaMid: $('meta-mid'), metaEnd: $('meta-end'),
      analysisChips: $('analysis-chips'),
      readoutLevel: $('readout-level'), readoutName: $('readout-name'), readoutNotes: $('readout-notes'),
      readoutFill: $('readout-fill'), readoutTaps: $('readout-taps'), readoutHolds: $('readout-holds'),
      readoutSwipes: $('readout-swipes'), readoutBeams: $('readout-beams'),
      noteSpeed: $('note-speed'), noteSpeedVal: $('note-speed-val'),
      offset: $('offset'), offsetVal: $('offset-val'), volume: $('volume'), volumeVal: $('volume-val'),
      autoPlay: $('auto-play'), autoPlayVal: $('auto-play-val'), autoPlayRow: $('auto-play-row'),
      menuClock: $('menu-clock'),
      btnProfile: $('btn-profile'), menuPpValue: $('menu-pp-value'), menuPpTier: $('menu-pp-tier'),
      profile: $('screen-profile'), profileCard: $('profile-card'),
      profileCanvas: $('profile-pp-canvas'), ppEmblemStage: $('pp-emblem-stage'),
      btnProfileClose: $('btn-profile-close'),
      profileTier: $('profile-pp-tier'), profileTierIndex: $('profile-pp-tier-index'),
      profilePpValue: $('profile-pp-value'), profilePpNext: $('profile-pp-next'),
      profilePpNextGap: $('profile-pp-next-gap'), profilePpFill: $('profile-pp-fill'),
      profileLadder: $('profile-pp-ladder'), profileCleared: $('profile-cleared'),
      profileBestGrade: $('profile-best-grade'), profileAvgAcc: $('profile-avg-acc'),
      profileRecords: $('profile-records'),
      score: $('score'), accuracy: $('accuracy'), progress: $('song-progress'),
      comboWrap: $('combo-wrap'), combo: $('combo'),
      gaugeWrap: $('gauge-wrap'), gaugeFill: $('gauge-fill'), gaugeValue: $('gauge-value'), gaugeState: $('gauge-state'),
      rankWrap: $('rank-wrap'), hudRankEmblem: $('hud-rank-emblem'),
      rankLabel: $('rank-label'), rankState: $('rank-state'), rankValue: $('rank-value'), rankFill: $('rank-fill'),
      swipeFeedback: $('swipe-feedback'),
      countPerfect: $('count-perfect'), countGreat: $('count-great'), countGood: $('count-good'), countMiss: $('count-miss'),
      counterEls: {
        perfect: document.querySelector('.counter[data-grade="perfect"]'),
        great: document.querySelector('.counter[data-grade="great"]'),
        good: document.querySelector('.counter[data-grade="good"]'),
        miss: document.querySelector('.counter[data-grade="miss"]'),
      },
      judgePop: $('judge-pop'), judgeText: $('judge-text'), judgeSub: $('judge-sub'),
      hudTrackTitle: $('hud-track-title'), hudDiff: $('hud-diff'), hudBpm: $('hud-bpm'),
      keyHintsWrap: $('key-hints'), keyHints: [...document.querySelectorAll('.key-hint')],
      hudTip: $('hud-tip'),
      ready: $('ready-overlay'), readyWord: $('ready-word'), readySub: $('ready-sub'),
      failed: $('failed-overlay'), fxRed: $('fx-red'), fxFlash: $('fx-flash'),
      celebration: $('celebration'), celebrationWord: $('celebration-word'),
      celebrationSub: $('celebration-sub'), celebrationStars: $('celebration-stars'),
      pause: $('screen-pause'), pauseScore: $('pause-score'), pauseCombo: $('pause-combo'), pauseAcc: $('pause-acc'),
      results: $('screen-results'), resultsCard: $('results-card'),
      resultKicker: $('result-kicker'), resultTrack: $('result-track'), resultScore: $('result-score'),
      resultAccuracy: $('result-accuracy'), resultCombo: $('result-combo'), resultGauge: $('result-gauge'),
      resultPp: $('result-pp'), resultTotalPp: $('result-total-pp'),
      resultGrade: $('result-grade'), gradeRing: $('grade-ring'), newBest: $('new-best'),
      resultRankCanvas: $('result-rank-canvas'),
      resultMusic: $('result-music'), resultMusicName: $('result-music-name'), resultMusicKind: $('result-music-kind'),
      btnResultMusicPrev: $('btn-result-music-prev'), btnResultMusicNext: $('btn-result-music-next'),
      resultPerfect: $('result-perfect'), resultGreat: $('result-great'), resultGood: $('result-good'), resultMiss: $('result-miss'),
      btnStart: $('btn-start'), btnPause: $('btn-pause'), btnResume: $('btn-resume'),
      btnPauseRestart: $('btn-pause-restart'), btnQuit: $('btn-quit'), btnRetry: $('btn-retry'), btnResultsMenu: $('btn-results-menu'),
      startLabel: document.querySelector('#btn-start .start-label'),
      comboPop: null,
    };

    document.documentElement.dataset.song = this.songData.id;
    this._buildSongSwitch();
    this._refreshSongUI();
    this._bind();
    this._startClock();
    this._applySettingsToInputs();
    const defaultDiff = this._defaultDifficulty(this.songData);
    this.selectDifficulty(defaultDiff, false);
    this._buildProfileLadder();
    this._refreshProfileEntry();
  }

  /* ── vertical HUD rails anchored to the judgment line ──────────── */
  setScene(scene) {
    this.scene = scene || null;
    this._railSig = '';
    if (!this._railResizeBound) {
      this._railResizeBound = true;
      window.addEventListener('resize', () => this.layoutRails(true));
    }
    this.layoutRails(true);
  }

  layoutRails(force = false) {
    const hud = this.e.hud;
    if (!hud || !this.scene?.getHitMetrics) return;
    const hit = this.scene.getHitMetrics();
    if (!hit || !Number.isFinite(hit.left)) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sig = `${Math.round(hit.left)}:${Math.round(hit.right)}:${Math.round(hit.y)}:${vw}:${vh}`;
    if (!force && sig === this._railSig) return;
    this._railSig = sig;

    const compact = vw <= 540 || vh <= 540;
    const laneW = Math.max(120, hit.right - hit.left);
    const railLen = Math.round(Math.max(78, Math.min(compact ? 138 : 216, laneW * 0.34, vh * 0.3)));
    const railW = Math.round(Math.max(9, Math.min(15, railLen * 0.065)));
    const gap = Math.round(Math.max(6, Math.min(20, laneW * 0.028)));
    const emblem = Math.round(Math.max(34, Math.min(compact ? 42 : 54, laneW * (compact ? 0.12 : 0.075))));
    const labelW = compact ? 11 : 16;
    const gaugeW = railW + labelW + 5;
    const rankW = Math.max(emblem, railW + 10);
    const gaugeLeft = Math.max(4, Math.round(hit.left - gap - gaugeW));
    const rankLeft = Math.max(4, Math.min(vw - rankW - 4, Math.round(hit.right + gap)));
    const bottom = Math.max(40, Math.round(vh - hit.y - 4));

    const style = hud.style;
    style.setProperty('--rail-len', `${railLen}px`);
    style.setProperty('--rail-width', `${railW}px`);
    style.setProperty('--rail-bottom', `${bottom}px`);
    style.setProperty('--rail-gauge-left', `${gaugeLeft}px`);
    style.setProperty('--rail-rank-left', `${rankLeft}px`);
    style.setProperty('--rail-emblem', `${emblem}px`);
    style.setProperty('--rail-rank-w', `${rankW}px`);
    style.setProperty('--rail-label-w', `${labelW}px`);
  }

  /* ── song / menu ───────────────────────────────────────────────── */
  _defaultDifficulty(song) {
    const keys = Object.keys(song.charts);
    const pref = this._songDiff[song.id];
    if (pref && song.charts[pref]) return pref;
    if (song.id === 'momentum' && song.charts.NM) return 'NM';
    return keys[0];
  }

  _buildSongSwitch() {
    const wrap = this.e.songSwitch;
    if (!wrap) return;
    wrap.innerHTML = '';
    this.songs.forEach((song, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'song-tab';
      btn.dataset.song = song.id;
      btn.dataset.dynamicBound = 'true';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', song.id === this.songData.id ? 'true' : 'false');
      const s = song.song;
      btn.innerHTML = `
        <span class="song-tab-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="song-tab-body">
          <b>${s.title.toUpperCase()}</b>
          <small>${s.subtitle.toUpperCase()} · ${(s.artist || 'ORIGINAL').toUpperCase()}</small>
        </span>
        <span class="song-tab-arrow">↗</span>`;
      btn.addEventListener('pointerenter', () => this.cb.hover?.());
      wrap.appendChild(btn);
    });
  }

  _buildDifficultyCards() {
    const list = this.e.difficultyList;
    if (!list) return;
    list.innerHTML = '';
    for (const [key, chart] of Object.entries(this.songData.charts)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diff-card';
      btn.dataset.diff = key;
      btn.dataset.dynamicBound = 'true';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.innerHTML = `
        <span class="diff-key">${key}</span>
        <span class="diff-body"><b>${chart.label}</b><small>LV.${String(chart.level).padStart(2, '0')} · ${chart.lanes || 5}K</small></span>
        <span class="diff-best"><small>BEST</small><b data-best="${key}">—</b></span>`;
      btn.addEventListener('pointerenter', () => this.cb.hover?.());
      list.appendChild(btn);
    }
    this.e.diffCards = [...list.querySelectorAll('.diff-card')];
  }

  _refreshSongUI() {
    const sd = this.songData;
    const s = sd.song;
    const a = sd.analysis;

    // Waveform.
    const wave = a.waveform || [];
    const max = Math.max(...wave, 0.001);
    this.e.waveform.innerHTML = '';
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

    // Meta readouts.
    const title = String(s.title || '').toUpperCase();
    document.title = `ASTRAL RHYTHM // ${title}`;
    this.e.heroTitle.textContent = title;
    this.e.heroTitle.dataset.text = title;
    this.e.heroSub.innerHTML = `${String(s.subtitle || '').toUpperCase()} <span>//</span> ${String(s.artist || 'ORIGINAL SIGNAL').toUpperCase()}`;
    this.e.metaBpm.textContent = Math.round(s.bpm);
    this.e.metaDuration.textContent = fmtTime(s.duration);
    this.e.metaStart.textContent = '00:00';
    this.e.metaMid.textContent = fmtTime(s.duration / 2);
    this.e.metaEnd.textContent = fmtTime(s.duration);

    const charts = Object.values(sd.charts);
    const lanes = charts[0]?.lanes || 5;
    this.e.metaLanes.textContent = `${lanes} LANES`;
    this.e.brandTag.textContent = `${lanes}K // ${String(s.subtitle || '').toUpperCase()}`;
    const idx = this.songs.indexOf(sd);
    this.e.kickerId.textContent = idx === 0 ? 'ASTRA-001' : `ASTRA-${String(idx + 1).padStart(3, '0')}`;

    this.e.heroCopy.textContent = sd.id === 'camellia'
      ? `Camellia's 230 BPM hardcore transmission. Four lanes, 312 seconds of wired chaos, one unbroken connection.`
      : sd.id === 'rip-me-apart-again'
        ? '100 BPM Frenchcore overload. Four lanes, zero speed changes, and 70% double/triple chordjack pressure locked to every beat drop.'
        : sd.id === 'bpm-rt'
          ? '1962 BPM speedcore overload. One INSANE LV.60 4K chart that opens on a relaxed pulse, then erupts into relentless speedcore bursts.'
          : 'Thread the astral corridor. Five lanes, zero dividers, one continuous signal.';

    // Analysis chips.
    const chips = this.e.analysisChips;
    chips.innerHTML = '';
    const maxNotes = Math.max(...charts.map((c) => c.counts.total));
    const drop = (a.sections || []).find((sec) => /DROP|CLIMAX/i.test(sec.name)) || (a.sections || [])[1] || { name: 'VERSE', bar: 0 };
    const dropTime = (drop.bar || 0) * 4 * (60 / (s.gridBpm || s.bpm || 128));
    const chipTexts = [
      `${Math.round(s.bpm)} BPM LOCK`,
      `${drop.name} ${fmtTime(dropTime)}`,
      `${maxNotes} NOTES MAX`,
    ];
    for (const text of chipTexts) {
      const span = document.createElement('span');
      span.textContent = text;
      chips.appendChild(span);
    }

    // Song tabs.
    this.e.songSwitch?.querySelectorAll('.song-tab').forEach((tab) => {
      const on = tab.dataset.song === sd.id;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    // Explicit "change music" button cycles to the next available track.
    const nextSong = this.songs[(idx + 1) % this.songs.length];
    if (this.e.btnChangeSong && nextSong) {
      const nextTitle = String(nextSong.song.title || '').toUpperCase();
      this.e.btnChangeSong.disabled = this._songLoading;
      this.e.btnChangeSong.setAttribute('aria-label', `Change music to ${nextSong.song.title}`);
      this.e.btnChangeSong.title = `Change music to ${nextSong.song.title}`;
      if (this.e.changeSongNext) this.e.changeSongNext.textContent = `NEXT // ${nextTitle}`;
    }

    this._buildDifficultyCards();
  }

  async selectSong(id, user = false) {
    const song = this.songs.find((s) => s.id === id);
    if (!song) return null;
    const changed = song !== this.songData;
    this.songData = song;
    this.songIndex = this.songs.indexOf(song);
    document.documentElement.dataset.song = song.id;
    this._refreshSongUI();
    if (user && changed) this.cb.hover?.();

    // Notify the host first so the audio source + game data are switched
    // before the difficulty callback prepares a chart.
    const pending = this.cb.song?.(song, user);
    const diff = this._defaultDifficulty(song);
    this.selectDifficulty(diff, false);

    if (pending && typeof pending.then === 'function') {
      this.setSongLoading(true);
      try {
        await pending;
      } finally {
        if (this.songData === song) this.setSongLoading(false);
      }
    }
    return diff;
  }

  setSongLoading(loading) {
    this._songLoading = !!loading;
    this.e.btnStart.disabled = this._songLoading;
    this.e.btnStart.classList.toggle('loading', this._songLoading);
    if (this.e.btnChangeSong) this.e.btnChangeSong.disabled = this._songLoading;
    if (this.e.startLabel) this.e.startLabel.textContent = this._songLoading ? 'LOADING SIGNAL' : 'INITIALIZE';
    this.e.songSwitch?.querySelectorAll('.song-tab').forEach((tab) => {
      tab.classList.toggle('loading', this._songLoading && tab.dataset.song === this.songData.id);
    });
  }

  isSongLoading() {
    return !!this._songLoading;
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
    this.e.difficultyList?.addEventListener('click', (e) => {
      const card = e.target.closest('.diff-card');
      if (card) this.selectDifficulty(card.dataset.diff, true);
    });
    this.e.songSwitch?.addEventListener('click', (e) => {
      const tab = e.target.closest('.song-tab');
      if (tab) this.selectSong(tab.dataset.song, true);
    });
    this.e.btnChangeSong?.addEventListener('click', () => {
      const idx = this.songs.indexOf(this.songData);
      const next = this.songs[(idx + 1) % this.songs.length];
      if (next) this.selectSong(next.id, true);
    });
    this.e.btnStart.addEventListener('click', () => this.cb.start?.());
    this.e.btnPause.addEventListener('click', () => this.cb.pause?.());
    this.e.btnResume.addEventListener('click', () => this.cb.resume?.());
    this.e.btnPauseRestart.addEventListener('click', () => this.cb.restart?.());
    this.e.btnQuit.addEventListener('click', () => this.cb.quit?.());
    this.e.btnRetry.addEventListener('click', () => this.cb.restart?.());
    this.e.btnResultsMenu.addEventListener('click', () => this.cb.menu?.());
    this.e.btnResultMusicPrev?.addEventListener('click', () => this._cycleResultMusic(-1));
    this.e.btnResultMusicNext?.addEventListener('click', () => this._cycleResultMusic(1));
    this.e.btnProfile?.addEventListener('click', () => this.openProfile());
    this.e.btnProfileClose?.addEventListener('click', () => this.closeProfile());
    this.e.profile?.addEventListener('click', (e) => {
      if (e.target === this.e.profile) this.closeProfile();
    });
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
    this.e.autoPlay?.addEventListener('change', () => {
      this.settings.autoPlay = !!this.e.autoPlay.checked;
      this._applySettingsToInputs();
      this.cb.settings?.(this.settings);
    });
    // Button sound feedback for static controls.
    document.querySelectorAll('button').forEach((b) => {
      if (!b.dataset.dynamicBound) b.addEventListener('pointerenter', () => this.cb.hover?.());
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
    const auto = !!this.settings.autoPlay;
    this.settings.autoPlay = auto;
    if (this.e.autoPlay) {
      this.e.autoPlay.checked = auto;
      this.e.autoPlay.setAttribute('aria-checked', auto ? 'true' : 'false');
    }
    if (this.e.autoPlayVal) this.e.autoPlayVal.textContent = auto ? 'ON' : 'OFF';
    this.e.autoPlayRow?.classList.toggle('on', auto);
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
    this.closeProfile();
    this.hideCelebration();
    this.hideSwipeFeedback();
    this.e.menu.classList.remove('hidden');
    this._refreshProfileEntry();
    this.e.hud.classList.add('hidden');
    this.e.pause.classList.add('hidden');
    this.e.results.classList.add('hidden');
    this.e.ready.classList.add('hidden');
    this.e.failed.classList.add('hidden');
    document.body.classList.remove('failing');
    this.e.fxRed.style.opacity = '0';
  }

  hideMenu() {
    this.closeProfile();
    this.e.menu.classList.add('hidden');
  }

  selectDifficulty(diff, user = false) {
    const chart = this.songData.charts[diff];
    if (!chart) return;
    this.difficulty = diff;
    this.chart = chart;
    this._songDiff[this.songData.id] = diff;
    try { localStorage.setItem('astral-rhythm-song-diff-v1', JSON.stringify(this._songDiff)); } catch {}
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
    this._refreshKeyHints(chart.lanes || 5);
    this.cb.difficulty?.(diff, chart, user);
    this._refreshReadout();
  }

  _refreshKeyHints(lanes) {
    if (!this.e.keyHintsWrap) return;
    const keys = lanes === 4 ? ['D', 'F', 'J', 'K'] : ['D', 'F', 'SPACE', 'J', 'K'];
    this.e.keyHintsWrap.innerHTML = '';
    keys.forEach((key, i) => {
      const span = document.createElement('span');
      span.className = 'key-hint';
      span.dataset.lane = String(i);
      span.innerHTML = `<kbd>${key}</kbd>`;
      this.e.keyHintsWrap.appendChild(span);
    });
    this.e.keyHints = [...this.e.keyHintsWrap.querySelectorAll('.key-hint')];
  }

  _hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  _bestKey(diff) {
    return `${this.songData.id}:${diff}`;
  }

  _recordFor(song, diff) {
    const key = `${song.id}:${diff}`;
    if (this.best[key]) return this.best[key];
    // Migrate legacy Momentum-only bests.
    if (song.id === 'momentum' && this.best[diff]) return this.best[diff];
    return null;
  }

  _getBestRecord(diff) {
    return this._recordFor(this.songData, diff);
  }

  _refreshReadout() {
    const c = this.chart;
    if (!c) return;
    this.e.readoutLevel.textContent = `LV.${String(c.level).padStart(2, '0')}`;
    this.e.readoutName.textContent = c.label;
    this.e.readoutNotes.textContent = `${c.counts.total} NOTES`;
    this.e.readoutFill.style.width = `${Math.min(100, (c.level / 28) * 100)}%`;
    this.e.readoutTaps.textContent = c.counts.tap;
    this.e.readoutHolds.textContent = c.counts.hold;
    this.e.readoutSwipes.textContent = c.counts.swipe;
    this.e.readoutBeams.textContent = c.counts.beam;
    this.e.diffCards.forEach((card) => {
      const bestEl = card.querySelector('[data-best]');
      if (!bestEl) return;
      const rec = this._getBestRecord(card.dataset.diff);
      bestEl.textContent = rec ? fmtScore(rec.score) : '—';
    });
  }

  getBest(diff) {
    return this._getBestRecord(diff);
  }

  recordBest(diff, score, accuracy, grade) {
    const key = this._bestKey(diff);
    const prev = this._getBestRecord(diff);
    if (!prev || score > prev.score) {
      this.best[key] = { score: Math.round(score), accuracy, grade };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(this.best)); } catch {}
      this._refreshReadout();
      this._refreshProfileEntry();
      return true;
    }
    return false;
  }

  /* ── profile / Performance Points ──────────────────────────────── */
  _computeProfile() {
    const entries = [];
    for (const song of this.songs) {
      const title = String(song.song?.title || song.id || 'UNKNOWN').toUpperCase();
      for (const [diff, chart] of Object.entries(song.charts || {})) {
        const rec = this._recordFor(song, diff);
        let entry = {
          songId: song.id,
          title,
          diff,
          level: Number(chart.level) || 1,
          label: chart.label || diff,
          score: 0,
          accuracy: 0,
          grade: '—',
          pp: 0,
          cleared: false,
          played: false,
        };
        if (rec) {
          let acc = Number(rec.accuracy);
          if (!Number.isFinite(acc)) acc = 0;
          if (acc > 1) acc /= 100;
          acc = Math.max(0, Math.min(1, acc));
          const stored = typeof rec.grade === 'string' ? rec.grade.toUpperCase() : '';
          const grade = GRADE_TO_RANK[stored] !== undefined ? stored : gradeFromAccuracy(acc);
          const pp = chartPP(entry.level, acc, grade);
          entry = {
            ...entry,
            score: Math.max(0, Math.round(Number(rec.score) || 0)),
            accuracy: acc,
            grade,
            pp,
            cleared: pp > 0,
            played: true,
          };
        }
        entries.push(entry);
      }
    }
    const total = entries.reduce((sum, e) => sum + (e.cleared ? e.pp : 0), 0);
    const cleared = entries.filter((e) => e.cleared);
    let bestGrade = null;
    let accSum = 0;
    for (const e of cleared) {
      if (bestGrade === null || (GRADE_TO_RANK[e.grade] ?? 0) > (GRADE_TO_RANK[bestGrade] ?? 0)) bestGrade = e.grade;
      accSum += e.accuracy;
    }
    const sorted = [...entries].sort((a, b) => {
      if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
      if (b.pp !== a.pp) return b.pp - a.pp;
      return b.level - a.level;
    });
    return {
      entries: sorted,
      total,
      info: getPPInfo(total),
      clearedCount: cleared.length,
      chartCount: entries.length,
      bestGrade,
      avgAccuracy: cleared.length ? accSum / cleared.length : null,
    };
  }

  _refreshProfileEntry() {
    const { total, info } = this._computeProfile();
    const pal = ppPalette(info.tier.tier);
    if (this.e.menuPpValue) this.e.menuPpValue.textContent = total.toLocaleString('en-US');
    if (this.e.menuPpTier) this.e.menuPpTier.textContent = info.tier.name;
    if (this.e.btnProfile) {
      this.e.btnProfile.style.setProperty('--pp-color', pal.primaryHex);
      this.e.btnProfile.style.setProperty('--pp-glow', pal.glowHex);
      this.e.btnProfile.setAttribute('aria-label', `Open player profile — ${total} PP, ${info.tier.name}`);
    }
  }

  _buildProfileLadder() {
    const ladder = this.e.profileLadder;
    if (!ladder) return;
    ladder.innerHTML = '';
    PP_TIERS.forEach((t) => {
      const pip = document.createElement('i');
      pip.dataset.tier = String(t.tier);
      pip.title = `${t.name} // ${t.min} PP`;
      ladder.appendChild(pip);
    });
  }

  _renderProfile() {
    const profile = this._computeProfile();
    const { total, info, entries } = profile;
    const pal = ppPalette(info.tier.tier);
    if (this.e.profileCard) {
      this.e.profileCard.style.setProperty('--pp-color', pal.primaryHex);
      this.e.profileCard.style.setProperty('--pp-color-2', pal.secondaryHex);
      this.e.profileCard.style.setProperty('--pp-glow', pal.glowHex);
    }
    if (this.e.ppEmblemStage) {
      this.e.ppEmblemStage.dataset.tier = String(info.tier.tier);
      this.e.ppEmblemStage.style.setProperty('--pp-color', pal.primaryHex);
      this.e.ppEmblemStage.style.setProperty('--pp-color-2', pal.secondaryHex);
      this.e.ppEmblemStage.style.setProperty('--pp-glow', pal.glowHex);
    }
    paintPPEmblem(this.e.profileCanvas, info.tier.tier, { size: 256 });
    if (this.e.profileTier) this.e.profileTier.textContent = info.tier.name;
    if (this.e.profileTierIndex) {
      this.e.profileTierIndex.textContent = `TIER ${String(info.tier.tier + 1).padStart(2, '0')} / ${String(PP_TIERS.length).padStart(2, '0')}`;
    }
    if (this.e.profilePpValue) this.e.profilePpValue.textContent = total.toLocaleString('en-US');
    if (info.next) {
      if (this.e.profilePpNext) this.e.profilePpNext.textContent = info.next.name;
      if (this.e.profilePpNextGap) {
        const gap = Math.max(0, info.next.min - total);
        this.e.profilePpNextGap.textContent = `${gap.toLocaleString('en-US')} PP TO GO`;
      }
    } else {
      if (this.e.profilePpNext) this.e.profilePpNext.textContent = 'MAX TIER';
      if (this.e.profilePpNextGap) this.e.profilePpNextGap.textContent = 'SINGULARITY REACHED';
    }
    if (this.e.profilePpFill) {
      this.e.profilePpFill.style.transform = `scaleX(${Math.max(0, Math.min(1, info.progress)).toFixed(4)})`;
    }
    if (this.e.profileLadder) {
      this.e.profileLadder.querySelectorAll('i').forEach((pip) => {
        const t = Number(pip.dataset.tier);
        pip.classList.toggle('done', t < info.tier.tier);
        pip.classList.toggle('current', t === info.tier.tier);
      });
    }
    if (this.e.profileCleared) this.e.profileCleared.textContent = `${profile.clearedCount} / ${profile.chartCount}`;
    if (this.e.profileBestGrade) {
      this.e.profileBestGrade.textContent = profile.bestGrade || '—';
      if (profile.bestGrade) this.e.profileBestGrade.dataset.grade = profile.bestGrade;
      else delete this.e.profileBestGrade.dataset.grade;
    }
    if (this.e.profileAvgAcc) {
      this.e.profileAvgAcc.textContent = profile.avgAccuracy === null
        ? '—'
        : `${(profile.avgAccuracy * 100).toFixed(2)}%`;
    }
    const list = this.e.profileRecords;
    if (list) {
      list.innerHTML = '';
      const frag = document.createDocumentFragment();
      for (const entry of entries) {
        const row = document.createElement('div');
        row.className = `pp-record${entry.cleared ? '' : ' empty'}`;
        row.dataset.grade = entry.cleared ? entry.grade : 'NONE';
        row.dataset.song = entry.songId;
        row.dataset.diff = entry.diff;
        row.dataset.pp = String(entry.pp);
        const gradeText = entry.cleared ? entry.grade : '—';
        const detail = entry.cleared
          ? `${fmtScore(entry.score)} · ${(entry.accuracy * 100).toFixed(2)}%`
          : 'NO RECORD';
        row.innerHTML = `
          <span class="pp-record-grade">${gradeText}</span>
          <span class="pp-record-main">
            <b>${entry.title}</b>
            <small>${entry.diff} ${String(entry.level).padStart(2, '0')} // ${String(entry.label).toUpperCase()} · ${detail}</small>
          </span>
          <span class="pp-record-value"><b>${entry.pp}</b><small>PP</small></span>`;
        frag.appendChild(row);
      }
      list.appendChild(frag);
    }
    this._refreshProfileEntry();
    return profile;
  }

  openProfile() {
    if (this.profileOpen) return;
    this.profileOpen = true;
    this._renderProfile();
    this.e.profile?.classList.remove('hidden');
    this.cb.hover?.();
  }

  closeProfile() {
    const wasOpen = this.profileOpen;
    this.profileOpen = false;
    this.e.profile?.classList.add('hidden');
    if (wasOpen) this.cb.hover?.();
  }

  /* ── result music selector ─────────────────────────────────────── */
  _cycleResultMusic(step) {
    const kind = this._resultMusic.kind === 'fail' ? 'fail' : 'pass';
    const list = RESULT_MUSIC_VARIANTS[kind] || [];
    if (!list.length) return;
    const cur = Number(this._resultMusic.index) || 0;
    this._resultMusicSelection[kind] = ((cur + step) % list.length + list.length) % list.length;
    this._applyResultMusic(true);
    this.cb.hover?.();
  }

  _applyResultMusic(play = false) {
    const kind = this._resultMusic.kind === 'fail' ? 'fail' : 'pass';
    const list = RESULT_MUSIC_VARIANTS[kind] || [];
    if (!list.length) {
      if (this.e.resultMusicName) this.e.resultMusicName.textContent = '—';
      return;
    }
    let index = Number(this._resultMusicSelection[kind]) || 0;
    index = ((index % list.length) + list.length) % list.length;
    this._resultMusicSelection[kind] = index;
    this._resultMusic = { kind, index };
    const name = list[index];
    if (this.e.resultMusicName) this.e.resultMusicName.textContent = name;
    if (this.e.resultMusicKind) this.e.resultMusicKind.textContent = kind === 'fail' ? 'FAIL VARIANT' : 'PASS VARIANT';
    if (this.e.resultMusic) this.e.resultMusic.dataset.kind = kind;
    if (play) this.cb.resultMusic?.(kind, index);
  }

  /* ── rank emblem / progression ─────────────────────────────────── */
  _updateRankHud(info, force = false) {
    if (!info) return;
    const rank = Math.max(1, Math.min(8, Number(info.rank) || 1));
    const value = Math.max(0, Math.min(1, Number(info.value) || 0));
    const pct = Math.round(value * 100);
    const prev = this._rankInfo;
    if (force || prev.rank !== rank) {
      const pal = rankPalette(rank);
      if (this.e.rankWrap) {
        this.e.rankWrap.dataset.rank = String(rank);
        this.e.rankWrap.style.setProperty('--rank-color', pal.primaryHex);
        this.e.rankWrap.style.setProperty('--rank-color-2', pal.accentHex);
        this.e.rankWrap.style.setProperty('--rank-glow', pal.glowHex);
        this.e.rankWrap.style.setProperty('--rank-chroma-a', pal.chromaticAHex || '#ff5bd6');
        this.e.rankWrap.style.setProperty('--rank-chroma-b', pal.chromaticBHex || '#5be8ff');
      }
      paintRankEmblem(this.e.hudRankEmblem, rank, { size: 64 });
      if (this.e.rankLabel) this.e.rankLabel.textContent = rankLetter(rank);
      if (this.e.rankState) this.e.rankState.textContent = info.state || '';
      if (!force && prev.rank > 0 && rank > prev.rank) {
        this._pulseRankUp();
        this.cb.rankUp?.(info, prev.rank);
      }
    }
    if (force || prev.pct !== pct) {
      if (this.e.rankFill) this.e.rankFill.style.transform = `scaleY(${value.toFixed(4)})`;
      if (this.e.rankValue) this.e.rankValue.textContent = `${pct}%`;
    }
    this._rankInfo = { rank, value, pct, state: info.state || '' };
  }

  _pulseRankUp() {
    const el = this.e.rankWrap;
    if (!el) return;
    el.classList.remove('rank-up');
    void el.offsetWidth;
    el.classList.add('rank-up');
    clearTimeout(this._rankUpTimer);
    this._rankUpTimer = setTimeout(() => {
      el.classList.remove('rank-up');
      this._rankUpTimer = null;
    }, 980);
  }

  /* ── swipe feedback ────────────────────────────────────────────── */
  showSwipeFeedback(kind, dir = 1) {
    const el = this.e.swipeFeedback;
    if (!el) return;
    const wrong = kind === 'wrong';
    const d = dir < 0 ? -1 : 1;
    const glyph = d < 0 ? '‹' : '›';
    const arrows = glyph.repeat(wrong ? 3 : 4);
    el.innerHTML = `<span class="swipe-arrows" aria-hidden="true">${arrows}</span><b>${wrong ? 'WRONG WAY' : 'SWIPE'}</b>`;
    el.className = `swipe-feedback ${wrong ? 'wrong' : 'ok'} ${d < 0 ? 'dir-left' : 'dir-right'}`;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._swipeTimer);
    this._swipeTimer = setTimeout(() => {
      el.classList.remove('show');
      this._swipeTimer = null;
    }, wrong ? 620 : 430);
  }

  hideSwipeFeedback() {
    clearTimeout(this._swipeTimer);
    this._swipeTimer = null;
    const el = this.e.swipeFeedback;
    if (el) {
      el.className = 'swipe-feedback';
      el.innerHTML = '';
    }
  }

  /* ── HUD ───────────────────────────────────────────────────────── */
  showHud(auto = this.settings.autoPlay) {
    this._cache = {};
    this.e.menu.classList.add('hidden');
    this.e.results.classList.add('hidden');
    this.e.pause.classList.add('hidden');
    this.e.hud.classList.remove('hidden');
    this.hideCelebration();
    this.hideSwipeFeedback();
    const c = this.chart;
    const s = this.songData.song;
    this.e.hudTrackTitle.textContent = String(s.title || '').toUpperCase();
    this.e.hudDiff.textContent = `${this.difficulty} ${String(c.level).padStart(2, '0')}${auto ? ' · AUTO' : ''}`;
    this.e.hudBpm.textContent = `${Math.round(s.bpm)} BPM`;
    this.e.hudTip.classList.remove('fade');
    this.e.judgePop.className = 'judge-pop';
    this.e.judgePop.style.animation = 'none';
    this.e.comboWrap.classList.remove('on', 'pop');
    this.e.countPerfect.textContent = '0';
    this.e.countGreat.textContent = '0';
    this.e.countGood.textContent = '0';
    this.e.countMiss.textContent = '0';
    this.e.score.textContent = '0000000';
    this.e.accuracy.textContent = '0.00%';
    this.e.progress.style.transform = 'scaleX(0)';
    this.e.gaugeWrap.classList.remove('danger');
    this.layoutRails(true);
    this.e.keyHints.forEach((k) => k.classList.remove('on'));
    this._rankInfo = { rank: 0, value: -1, pct: -1, state: '' };
    this.e.rankWrap?.classList.remove('rank-up');
    this._updateRankHud({ rank: 1, grade: 'D', state: 'SYNC', value: 0 }, true);
    this._cache.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
  }

  hideHud() {
    this.e.hud.classList.add('hidden');
  }

  updateHud(g) {
    this.layoutRails();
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
      this.e.gaugeFill.style.transform = `scaleY(${(hp / 100).toFixed(4)})`;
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
    // Live rank emblem + progress gauge (animated rank-ups).
    if (typeof g.getRankInfo === 'function') this._updateRankHud(g.getRankInfo());
    // Fade the tutorial tip after some progress.
    if (!c.tipFaded && g.songTime > 16) {
      c.tipFaded = true;
      this.e.hudTip.classList.add('fade');
    }
  }

  showJudgement(grade, deltaMs, combo, opts = {}) {
    const pop = this.e.judgePop;
    const cls = grade.toLowerCase();
    const wrongWay = !!opts.wrongWay;
    pop.className = 'judge-pop';
    pop.style.animation = 'none';
    void pop.offsetWidth;
    pop.style.animation = '';
    this.e.judgeText.textContent = grade;
    let sub = '';
    if (wrongWay) sub = 'WRONG WAY';
    else if (grade === 'MISS') sub = 'SIGNAL LOST';
    else if (Math.abs(deltaMs) < 14) sub = 'SYNC';
    else sub = `${deltaMs > 0 ? 'LATE' : 'EARLY'} ${deltaMs > 0 ? '+' : '−'}${Math.abs(Math.round(deltaMs))} ms`;
    this.e.judgeSub.textContent = sub;
    pop.classList.add('show', cls);
    if (wrongWay) pop.classList.add('wrong');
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

  /* ── completion celebrations ───────────────────────────────────── */
  showCelebration(outcome, duration = 3000) {
    const el = this.e.celebration;
    if (!el) return;
    const raw = String(outcome || 'CLEAR').toUpperCase();
    const key = raw === 'AP' ? 'ap' : raw === 'FC' ? 'fc' : 'clear';
    const copy = {
      clear: ['CLEAR', 'SIGNAL COMPLETE // RUN CLEARED'],
      fc: ['FULL COMBO', 'ZERO MISS // GOLDEN SYNC'],
      ap: ['ALL PERFECT', 'X RANK // GOLDEN VIBRATO'],
    }[key];
    this.e.celebrationWord.textContent = copy[0];
    this.e.celebrationSub.textContent = copy[1];

    const stars = this.e.celebrationStars;
    stars.innerHTML = '';
    if (key === 'fc' || key === 'ap') {
      const count = key === 'fc' ? 16 : 22;
      for (let i = 0; i < count; i++) {
        const star = document.createElement('i');
        star.className = 'zoom-star';
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.13;
        const dist = 16 + (i % 5) * 8;
        star.style.setProperty('--sx', `${(Math.cos(angle) * dist).toFixed(2)}vmin`);
        star.style.setProperty('--sy', `${(Math.sin(angle) * dist).toFixed(2)}vmin`);
        star.style.setProperty('--ss', (0.55 + (i % 4) * 0.24).toFixed(2));
        star.style.animationDelay = `${((i % 6) * 0.05).toFixed(2)}s`;
        star.style.setProperty('--star-color', key === 'fc'
          ? (i % 2 ? '#ffe58a' : '#ffb300')
          : (i % 6 === 0 ? '#ff4fd8' : i % 6 === 1 ? '#4fe8ff' : i % 2 ? '#fff6c2' : '#ffd75e'));
        stars.appendChild(star);
      }
    }

    document.body.classList.remove('celebrate-clear', 'celebrate-fc', 'celebrate-ap');
    document.body.classList.add(`celebrate-${key}`);
    el.className = `celebration celebrate-${key}`;
    void el.offsetWidth;
    el.classList.remove('hidden');
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
    this._celebration = { outcome: raw, kind: key, started: performance.now(), duration };
    clearTimeout(this._celebrateTimer);
    this._celebrateTimer = setTimeout(() => this.hideCelebration(), duration);
  }

  hideCelebration() {
    clearTimeout(this._celebrateTimer);
    this._celebrateTimer = null;
    this._celebration = null;
    if (this.e.celebration) {
      this.e.celebration.className = 'celebration hidden';
      this.e.celebration.setAttribute('aria-hidden', 'true');
    }
    if (this.e.celebrationStars) this.e.celebrationStars.innerHTML = '';
    document.body.classList.remove('celebrate-clear', 'celebrate-fc', 'celebrate-ap');
  }

  getCelebration() {
    return this._celebration;
  }

  /* ── pause / results ───────────────────────────────────────────── */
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
    const { failed, grade, newBest, outcome } = info;
    this.hideCelebration();
    this.hideSwipeFeedback();
    cancelAnimationFrame(this._resultAnim);
    this.e.failed.classList.add('hidden');
    document.body.classList.remove('failing');
    this.e.fxRed.style.transition = 'opacity .8s ease';
    this.e.fxRed.style.opacity = failed ? '0.25' : '0';
    setTimeout(() => { this.e.fxRed.style.transition = 'opacity .2s linear'; }, 900);

    const card = this.e.resultsCard;
    card.classList.toggle('failed', failed);
    const kickers = { AP: 'ALL PERFECT // X RANK', FC: 'FULL COMBO', CLEAR: 'CLEAR' };
    this.e.resultKicker.textContent = failed ? 'SIGNAL LOST' : (kickers[outcome] || 'RUN COMPLETE');
    const title = String(this.songData.song.title || '').toUpperCase();
    this.e.resultTrack.textContent = `${title} // ${this.difficulty} ${String(this.chart.level).padStart(2, '0')}`;
    this.e.resultAccuracy.textContent = `${(g.getAccuracy() * 100).toFixed(2)}%`;
    this.e.resultCombo.textContent = g.maxCombo;
    this.e.resultGauge.textContent = `${Math.round(g.maxHealth)}%`;
    const runPp = failed ? 0 : chartPP(this.chart.level, g.getAccuracy(), grade);
    const profileTotal = this._computeProfile().total;
    if (this.e.resultPp) {
      this.e.resultPp.textContent = String(runPp);
      this.e.resultPp.dataset.pp = String(runPp);
    }
    if (this.e.resultTotalPp) {
      this.e.resultTotalPp.textContent = profileTotal.toLocaleString('en-US');
      this.e.resultTotalPp.dataset.pp = String(profileTotal);
    }
    this.e.resultPerfect.textContent = g.counts.PERFECT;
    this.e.resultGreat.textContent = g.counts.GREAT;
    this.e.resultGood.textContent = g.counts.GOOD;
    this.e.resultMiss.textContent = g.counts.MISS;
    this.e.resultGrade.textContent = grade;
    const rank = failed ? 0 : (GRADE_TO_RANK[grade] ?? 1);
    const palette = rankPalette(rank);
    const color = failed ? GRADE_COLORS.F : (GRADE_COLORS[grade] || palette.primaryHex);
    this.e.gradeRing.dataset.rank = String(rank);
    this.e.gradeRing.style.setProperty('--grade', color);
    const rgb = this._hexToRgb(color);
    this.e.gradeRing.style.setProperty('--accent-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    paintRankEmblem(this.e.resultRankCanvas, rank, { size: 256, failed });
    this.e.newBest.classList.toggle('hidden', !newBest);

    // Result music: pick the pass/fail bank and resume the saved variant.
    this._resultMusic.kind = failed ? 'fail' : 'pass';
    this._applyResultMusic(true);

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
    this.hideCelebration();
    this.hideSwipeFeedback();
    this.e.fxRed.style.opacity = '0';
  }
}
