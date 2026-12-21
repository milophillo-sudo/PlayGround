export const RESULT_MUSIC_VARIANTS = {
  fail: ['DIMINISH', 'ECHO', 'ORCHESTRA'],
  pass: ['ECHO', 'ORCHESTRA', 'RESPITE', 'E# > F > G > D', 'CHIPTUNE'],
};

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const TAU = Math.PI * 2;

function tone(t, freq, dur, type = 'triangle', gain = 0.04, extra = {}) {
  return { t, freq, dur, type, gain, ...extra };
}

function chord(t, notes, dur, type = 'triangle', gain = 0.03, extra = {}) {
  const out = [];
  for (const m of notes) {
    const base = typeof m === 'number' ? { freq: midiHz(m), ...extra } : { freq: midiHz(m.note), ...m, ...extra };
    out.push(tone(t + (base.delay || 0), base.freq, dur, base.type || type, base.gain ?? gain, base));
  }
  return out;
}

function noise(t, dur, gain = 0.04, from = 1800, to = 300, extra = {}) {
  return { t, dur, gain, from, to, noise: true, ...extra };
}

function echoTrail(events, delays = [0.18, 0.36, 0.54], decay = 0.52) {
  const out = [];
  for (const ev of events) {
    if (ev.noise || ev.echo === false) continue;
    let g = (ev.gain ?? 0.04) * decay;
    for (const d of (ev.echo || delays)) {
      if (g < 0.004) break;
      out.push({ ...ev, t: ev.t + d, gain: g, dur: ev.dur * 0.86, attack: 0.02, release: Math.min(0.3, ev.dur * 0.7) });
      g *= decay;
    }
  }
  return out;
}

function buildFailPattern(variant) {
  if (variant === 'ECHO') {
    const melody = [57, 60, 64, 69, 67, 64, 60, 59, 57, 60, 64, 69, 68, 64, 60, 57];
    const lead = melody.map((m, i) => tone(
      i * 0.36, midiHz(m), 0.42, i % 3 === 0 ? 'triangle' : 'sine', 0.036,
      { echo: [0.36, 0.72, 1.08], release: 0.22 },
    ));
    const low = [45, 43, 41, 40].map((m, i) => tone(i * 1.44, midiHz(m), 1.55, 'sine', 0.03, { attack: 0.22, release: 0.5, echo: false }));
    return { duration: 5.76, notes: [...lead, ...low] };
  }
  if (variant === 'ORCHESTRA') {
    const notes = [];
    const chords = [
      [45, 52, 57, 60], // A minor
      [41, 48, 53, 57], // F major
      [40, 47, 52, 56], // E major
      [38, 45, 50, 53], // D minor-ish
    ];
    chords.forEach((ch, i) => {
      const t = i * 1.8;
      notes.push(...chord(t, ch, 2.1, 'sawtooth', 0.018, { attack: 0.14, release: 0.55, detune: -5, echo: false }));
      notes.push(...chord(t + 0.02, ch, 2.1, 'triangle', 0.023, { attack: 0.1, release: 0.6, detune: 6, echo: false }));
      notes.push(noise(t, 0.5, 0.05, 260, 55, { q: 0.5, attack: 0.01 }));
      notes.push(tone(t, midiHz(ch[0] - 12), 0.8, 'sine', 0.045, { glide: midiHz(ch[0] - 24), release: 0.3, echo: false }));
    });
    const bell = [76, 72, 71, 69].map((m, i) => tone(i * 1.8 + 0.35, midiHz(m), 1.0, 'sine', 0.022, { release: 0.7, echo: [0.45, 0.9] }));
    return { duration: 7.2, notes: [...notes, ...bell] };
  }
  // DIMINISH — slow falling lament.
  const melody = [69, 67, 65, 64, 62, 60, 59, 57];
  const notes = [];
  melody.forEach((m, i) => {
    const t = i * 0.72;
    notes.push(tone(t, midiHz(m), 0.82, 'sawtooth', 0.024, { glide: midiHz(m - 1), attack: 0.03, release: 0.4, echo: [0.45, 0.9] }));
    notes.push(tone(t, midiHz(m - 12), 0.85, 'triangle', 0.028, { attack: 0.02, release: 0.45, echo: false }));
    notes.push(tone(t, midiHz(m - 24), 0.9, 'sine', 0.032, { attack: 0.04, release: 0.5, echo: false }));
  });
  for (let i = 0; i < 4; i++) {
    notes.push(noise(i * 1.44, 1.3, 0.035, 900 - i * 150, 90, { q: 0.6, attack: 0.35 }));
  }
  return { duration: 5.76, notes: [...notes, ...echoTrail(notes.filter((n) => n.type === 'sawtooth'))] };
}

function buildPassPattern(variant) {
  if (variant === 'ORCHESTRA') {
    const notes = [];
    const chords = [
      [48, 55, 60, 64, 67], // C
      [47, 55, 59, 62, 67], // G/B
      [45, 52, 57, 60, 64], // Am
      [41, 48, 53, 57, 60, 65], // F
    ];
    chords.forEach((ch, i) => {
      const t = i * 1.9;
      notes.push(...chord(t, ch, 2.2, 'sawtooth', 0.017, { attack: 0.09, release: 0.5, detune: -4, echo: false }));
      notes.push(...chord(t + 0.015, ch, 2.2, 'triangle', 0.024, { attack: 0.07, release: 0.55, detune: 5, echo: false }));
      notes.push(noise(t, 0.42, 0.05, 340, 70, { q: 0.5, attack: 0.008 }));
      notes.push(tone(t, midiHz(ch[0] - 12), 0.65, 'sine', 0.042, { release: 0.25, echo: false }));
    });
    const melody = [76, 79, 83, 86, 84, 83, 79, 76, 74, 79, 81, 83, 81, 76, 72, 79];
    melody.forEach((m, i) => {
      const t = 0.35 + i * 0.46;
      notes.push(tone(t, midiHz(m), 0.42, 'triangle', 0.028, { release: 0.25, echo: [0.22, 0.44] }));
    });
    return { duration: 7.6, notes };
  }
  if (variant === 'RESPITE') {
    const notes = [];
    const pads = [
      [48, 55, 64, 67, 71], // Cmaj7
      [45, 52, 60, 64, 71], // Am7
      [41, 48, 57, 60, 64], // Fmaj7
      [43, 50, 59, 62, 67], // G
    ];
    pads.forEach((ch, i) => {
      const t = i * 1.85;
      notes.push(...chord(t, ch, 2.3, 'sine', 0.035, { attack: 0.5, release: 0.9, echo: false }));
      notes.push(...chord(t + 0.04, ch.slice(1, 4), 2.2, 'triangle', 0.018, { attack: 0.6, release: 0.9, echo: false }));
    });
    const air = [76, 79, 83, 81, 79, 76, 74, 79, 81, 84, 83, 79];
    air.forEach((m, i) => {
      notes.push(tone(0.45 + i * 0.62, midiHz(m), 0.8, 'sine', 0.022, { attack: 0.04, release: 0.55, echo: [0.32, 0.64] }));
    });
    for (let i = 0; i < 4; i++) notes.push(noise(i * 1.85 + 0.2, 1.5, 0.018, 5200, 2200, { q: 1.2, attack: 0.6, filterType: 'highpass' }));
    return { duration: 7.4, notes };
  }
  if (variant.startsWith('E#')) {
    // E# > F > G > D — prism bell phrase with a rising lift.
    const notes = [];
    const phrase = [77, 77, 79, 74]; // E#5, F5, G5, D5
    const phrase2 = [77, 77, 79, 86]; // resolve D -> D6
    const playPhrase = (seq, t0, gain = 0.05) => {
      seq.forEach((m, i) => {
        const t = t0 + i * 0.34;
        notes.push(tone(t, midiHz(m), 0.5, 'sine', gain, { release: 0.35, echo: [0.17, 0.34, 0.51], attack: 0.008 }));
        notes.push(tone(t, midiHz(m + 12), 0.22, 'triangle', gain * 0.34, { release: 0.2, echo: false }));
        notes.push(tone(t, midiHz(m - 12), 0.45, 'triangle', gain * 0.42, { release: 0.3, echo: false }));
      });
    };
    playPhrase(phrase, 0.08);
    playPhrase(phrase, 1.62);
    playPhrase(phrase2, 3.16);
    playPhrase(phrase2, 4.7, 0.042);
    const pads = [
      [53, 60, 65, 69], // F (E#) based
      [55, 62, 67, 71], // G
      [50, 57, 62, 65], // D
    ];
    pads.forEach((ch, i) => {
      notes.push(...chord(0.05 + i * 1.54, ch, 1.75, 'triangle', 0.018, { attack: 0.14, release: 0.5, echo: false }));
    });
    return { duration: 6.35, notes };
  }
  if (variant === 'CHIPTUNE') {
    const notes = [];
    const step = 0.15;
    const lead = [72, 76, 79, 84, 79, 76, 72, 76, 74, 77, 81, 86, 81, 77, 74, 77, 71, 74, 79, 83, 79, 74, 71, 74, 72, 76, 79, 84, 88, 84, 79, 76];
    const bass = [48, 48, 45, 45, 41, 41, 43, 43];
    for (let i = 0; i < 32; i++) {
      const t = i * step;
      notes.push(tone(t, midiHz(lead[i]), step * 0.82, 'square', 0.022, { attack: 0.005, release: 0.04, echo: i % 4 === 0 ? [0.15, 0.3] : false }));
      if (i % 2 === 0) notes.push(tone(t, midiHz(bass[(i / 2) % bass.length]), step * 1.7, 'triangle', 0.05, { attack: 0.006, release: 0.08, echo: false }));
      if (i % 4 === 2) notes.push(tone(t, midiHz(lead[i] - 12), step * 0.7, 'square', 0.014, { attack: 0.004, release: 0.03, echo: false }));
      if (i % 2 === 1) notes.push(noise(t, 0.06, 0.026, 6000, 1800, { q: 1.4, attack: 0.004 }));
      if (i % 8 === 0) notes.push(noise(t, 0.16, 0.04, 450, 90, { q: 0.5, attack: 0.004 }));
    }
    return { duration: 32 * step + 0.2, notes };
  }
  // ECHO — default pass: bright echoing arpeggio.
  const melody = [60, 64, 67, 72, 71, 67, 64, 62, 60, 64, 67, 72, 74, 72, 67, 64];
  const lead = melody.map((m, i) => tone(
    i * 0.4, midiHz(m), 0.46, i % 4 === 0 ? 'triangle' : 'sine', 0.042,
    { echo: [0.2, 0.4, 0.6, 0.8], release: 0.22 },
  ));
  const bed = [];
  [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]].forEach((ch, i) => {
    bed.push(...chord(i * 1.6, ch, 1.8, 'sine', 0.024, { attack: 0.16, release: 0.5, echo: false }));
  });
  return { duration: 6.4, notes: [...lead, ...bed] };
}

export class AudioEngine {
  constructor(src) {
    this.audio = new Audio();
    this.src = src;
    this.audio.preload = 'auto';
    this.audio.volume = 0.8;
    this.ctx = null;
    this.master = null;
    this.volume = 0.8;
    this.rate = 1;
    this._noise = null;
    this.onEnded = null;
    this.resultMusic = null;
    this._resultBus = null;
    this._resultTimer = null;
    this._resultToken = 0;
    this.audio.addEventListener('ended', () => this.onEnded?.());
  }

  async load() {
    return this.loadSource(this.src);
  }

  /** Switch the backing audio source (song select). Safe to call rapidly. */
  async loadSource(src) {
    if (!src) return;
    if (src === this._loadedSrc && this.audio.readyState >= 1) return;
    this.stop();
    this._loadToken = (this._loadToken || 0) + 1;
    const token = this._loadToken;
    this.src = src;
    this._loadedSrc = null;

    // Fetch as a typed blob so playback and seeking work even when the host
    // serves .mp3 files as application/octet-stream without range support.
    let nextUrl = null;
    let ready = false;
    try {
      const res = await fetch(src, { cache: 'force-cache' });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (token !== this._loadToken) return;
        nextUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
        ready = true;
      }
    } catch { /* fall back to the original URL */ }
    if (token !== this._loadToken) {
      if (nextUrl) URL.revokeObjectURL(nextUrl);
      return;
    }
    if (ready) {
      if (this._blobUrl) URL.revokeObjectURL(this._blobUrl);
      this._blobUrl = nextUrl;
      this.audio.src = this._blobUrl;
    } else {
      this.audio.src = src;
    }
    this.audio.load?.();
    if (this.audio.readyState >= 1) {
      this._loadedSrc = src;
      return;
    }
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      this.audio.addEventListener('loadedmetadata', finish, { once: true });
      this.audio.addEventListener('error', finish, { once: true });
      setTimeout(finish, 3000);
    });
    if (token === this._loadToken) this._loadedSrc = src;
  }

  async unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch { /* sfx are optional */ }
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    this.audio.volume = this.volume;
  }

  async play(offset = 0) {
    try {
      this.audio.currentTime = offset;
      this.audio.playbackRate = 1;
      this.rate = 1;
      if ('preservesPitch' in this.audio) this.audio.preservesPitch = true;
      await this.audio.play();
    } catch (err) {
      console.warn('Audio play was blocked, using fallback clock.', err);
    }
  }

  pause() { try { this.audio.pause(); } catch {} }
  resume() { this.audio.play().catch(() => {}); }
  stop() { try { this.audio.pause(); } catch {} }

  reset() {
    this.stopResultMusic();
    this.stop();
    try { this.audio.currentTime = 0; } catch {}
    this.setRate(1);
    if ('preservesPitch' in this.audio) this.audio.preservesPitch = true;
  }

  /* ── post-song result music (procedural WebAudio arrangements) ──── */
  _ensureNoise() {
    if (this._noise || !this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * 1.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  static variantsFor(kind) {
    return [...(RESULT_MUSIC_VARIANTS[String(kind || '').toLowerCase() === 'fail' ? 'fail' : 'pass'])];
  }

  _scheduleResultTone(bus, at, ev, scale = 1) {
    const ctx = this.ctx;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = ev.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, ev.freq), at);
      if (ev.glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, ev.glide), at + ev.dur);
      if (ev.detune) osc.detune.setValueAtTime(ev.detune, at);
      const peak = Math.max(0.0002, (ev.gain ?? 0.04) * scale);
      const attack = Math.min(ev.attack ?? 0.012, Math.max(0.004, ev.dur * 0.6));
      const release = ev.release ?? Math.min(0.25, ev.dur * 0.6);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + attack);
      g.gain.setValueAtTime(peak, at + Math.max(attack + 0.005, ev.dur - release));
      g.gain.exponentialRampToValueAtTime(0.0001, at + ev.dur + release);
      osc.connect(g); g.connect(bus);
      osc.start(at); osc.stop(at + ev.dur + release + 0.06);
    } catch {}
  }

  _scheduleResultNoise(bus, at, ev, scale = 1) {
    const ctx = this.ctx;
    const buf = this._ensureNoise();
    if (!buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = ev.filterType || 'bandpass';
      filt.Q.value = ev.q ?? 0.8;
      filt.frequency.setValueAtTime(Math.max(30, ev.from ?? 1600), at);
      if (ev.to) filt.frequency.exponentialRampToValueAtTime(Math.max(30, ev.to), at + ev.dur);
      const g = ctx.createGain();
      const peak = Math.max(0.0002, (ev.gain ?? 0.04) * scale);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + (ev.attack ?? 0.015));
      g.gain.exponentialRampToValueAtTime(0.0001, at + ev.dur + 0.03);
      src.connect(filt); filt.connect(g); g.connect(bus);
      src.start(at); src.stop(at + ev.dur + 0.08);
    } catch {}
  }

  /**
   * Loop one of the result-screen music variants.
   * @param {'fail'|'pass'|null} kind
   * @param {number|string} variant index or variant name
   */
  playResultMusic(kind, variant = 0) {
    if (kind == null) { this.stopResultMusic(); return null; }
    const k = String(kind).toLowerCase() === 'fail' ? 'fail' : 'pass';
    const list = RESULT_MUSIC_VARIANTS[k];
    let idx = typeof variant === 'number' ? Math.floor(variant) : list.findIndex((v) => v.toUpperCase() === String(variant).toUpperCase());
    if (!Number.isFinite(idx) || idx < 0) idx = 0;
    idx %= list.length;
    const name = list[idx];
    this.stopResultMusic();
    this.resultMusic = { kind: k, variant: name, index: idx };
    if (!this.ctx || !this.master) return this.resultMusic;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.24);
    bus.connect(this.master);
    this._resultBus = bus;
    const token = ++this._resultToken;
    const pattern = k === 'fail' ? buildFailPattern(name) : buildPassPattern(name);
    const scheduleLoop = (startAt) => {
      if (token !== this._resultToken) return;
      for (const ev of pattern.notes) {
        const at = startAt + Math.max(0, ev.t);
        if (at < ctx.currentTime - 0.08) continue;
        if (ev.noise) this._scheduleResultNoise(bus, at, ev);
        else this._scheduleResultTone(bus, at, ev);
      }
      const wait = Math.max(180, Math.round(pattern.duration * 1000));
      this._resultTimer = setTimeout(() => scheduleLoop(startAt + pattern.duration), wait);
    };
    scheduleLoop(ctx.currentTime + 0.07);
    return this.resultMusic;
  }

  stopResultMusic() {
    this._resultToken = (this._resultToken || 0) + 1;
    if (this._resultTimer) {
      clearTimeout(this._resultTimer);
      this._resultTimer = null;
    }
    const bus = this._resultBus;
    this._resultBus = null;
    if (bus && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
        bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        setTimeout(() => { try { bus.disconnect(); } catch {} }, 260);
      } catch { try { bus.disconnect(); } catch {} }
    }
    this.resultMusic = null;
  }

  get time() { return this.audio.currentTime || 0; }
  get duration() { return this.audio.duration || 0; }
  get playing() { return !this.audio.paused && !this.audio.ended; }

  setRate(rate) {
    const r = Math.max(0.08, Math.min(2, rate));
    if (Math.abs(r - this.rate) < 0.004) return;
    this.rate = r;
    try {
      if ('preservesPitch' in this.audio) this.audio.preservesPitch = r > 0.8;
      this.audio.playbackRate = r;
    } catch {}
  }

  /* ── synthesized SFX ───────────────────────────────────────────── */
  _tone(freq, dur, type = 'sine', gain = 0.06, when = 0, slideTo = null) {
    if (!this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch {}
  }

  _noiseBurst(dur, gain = 0.08, freqFrom = 1800, freqTo = 300, when = 0, q = 0.7) {
    if (!this.ctx || !this.master) return;
    try {
      const buf = this._ensureNoise();
      if (!buf) return;
      const t0 = this.ctx.currentTime + when;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.Q.value = q;
      filt.frequency.setValueAtTime(freqFrom, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t0 + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt); filt.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.02);
    } catch {}
  }

  sfx(name, opts = {}) {
    if (!this.ctx) return;
    switch (name) {
      case 'tap': {
        const f = 620 + (opts.lane ?? 2) * 75;
        this._tone(f, 0.075, 'triangle', 0.045, 0, f * 0.72);
        this._tone(f * 2, 0.04, 'sine', 0.02);
        break;
      }
      case 'perfect':
        this._tone(1320, 0.11, 'sine', 0.032, 0, 1760);
        break;
      case 'great':
        this._tone(990, 0.09, 'sine', 0.026, 0, 1320);
        break;
      case 'good':
        this._tone(660, 0.08, 'triangle', 0.024);
        break;
      case 'miss':
        this._tone(170, 0.16, 'sawtooth', 0.035, 0, 85);
        this._noiseBurst(0.12, 0.025, 420, 180);
        break;
      case 'swipe':
        this._noiseBurst(0.26, 0.085, opts.dir < 0 ? 3200 : 2600, opts.dir < 0 ? 500 : 600, 0, 0.9);
        this._tone(520, 0.18, 'sine', 0.03, 0, 880);
        break;
      case 'beam':
        this._tone(92, 0.5, 'sine', 0.12, 0, 48);
        this._tone(520, 0.32, 'triangle', 0.04, 0, 1040);
        this._noiseBurst(0.5, 0.075, 5200, 420, 0, 0.5);
        break;
      case 'holdTick':
        this._tone(1480, 0.03, 'sine', 0.014);
        break;
      case 'ready':
        this._tone(440, 0.16, 'triangle', 0.05);
        this._tone(660, 0.2, 'triangle', 0.045, 0.14);
        break;
      case 'go':
        this._tone(880, 0.34, 'sine', 0.065, 0, 1320);
        this._noiseBurst(0.35, 0.035, 3000, 800);
        break;
      case 'fail':
        this._tone(320, 1.2, 'sawtooth', 0.07, 0, 42);
        this._tone(160, 1.4, 'square', 0.035, 0.05, 30);
        this._noiseBurst(1.2, 0.09, 1200, 80, 0, 0.4);
        break;
      case 'start':
        this._noiseBurst(0.45, 0.055, 500, 4200, 0, 0.8);
        this._tone(300, 0.3, 'sine', 0.04, 0, 900);
        break;
      case 'hover':
        this._tone(1100, 0.035, 'sine', 0.016);
        break;
      case 'rankUp':
        this._tone(783.99, 0.14, 'triangle', 0.05, 0, 1174.66);
        this._tone(1046.5, 0.16, 'triangle', 0.05, 0.08, 1318.51);
        this._tone(1318.51, 0.24, 'sine', 0.06, 0.16, 1567.98);
        this._tone(1567.98, 0.5, 'sine', 0.045, 0.22, 2093.0);
        this._noiseBurst(0.36, 0.03, 5200, 9000, 0.14, 1.4);
        break;
      case 'wrongWay':
        this._tone(294, 0.1, 'square', 0.04, 0, 220);
        this._tone(220, 0.16, 'square', 0.035, 0.09, 146.8);
        this._noiseBurst(0.16, 0.025, 520, 180, 0, 0.8);
        break;
      case 'goldLink':
        this._tone(1567.98, 0.12, 'sine', 0.03, 0, 1567.98);
        this._tone(2093.0, 0.16, 'sine', 0.026, 0.04, 2093.0);
        this._tone(2637.02, 0.2, 'sine', 0.02, 0.08, 2637.02);
        break;
      case 'swipeOk':
        this._noiseBurst(0.2, 0.05, opts.dir < 0 ? 3600 : 2800, opts.dir < 0 ? 700 : 800, 0, 1.0);
        this._tone(700, 0.15, 'triangle', 0.028, 0, 1200);
        break;
      case 'clear':
        this._tone(523.25, 0.28, 'triangle', 0.055, 0, 783.99);
        this._tone(659.25, 0.3, 'triangle', 0.045, 0.11, 987.77);
        this._tone(1046.5, 0.55, 'sine', 0.055, 0.22, 1567.98);
        this._noiseBurst(0.45, 0.028, 2400, 5200, 0.18, 1.0);
        break;
      case 'fc':
        // Golden full-combo fanfare.
        this._tone(523.25, 0.2, 'triangle', 0.06, 0, 783.99);
        this._tone(659.25, 0.22, 'triangle', 0.055, 0.13, 987.77);
        this._tone(783.99, 0.24, 'triangle', 0.055, 0.26, 1174.66);
        this._tone(1046.5, 0.75, 'sine', 0.065, 0.4, 2093.0);
        this._tone(1567.98, 0.6, 'sine', 0.04, 0.46, 1567.98);
        this._tone(2093.0, 0.7, 'sine', 0.028, 0.52, 2637.02);
        this._noiseBurst(0.85, 0.04, 3600, 9000, 0.38, 1.4);
        break;
      case 'ap':
        // All-perfect rainbow finale: fast rising arpeggio + sparkle tail.
        this._tone(523.25, 0.16, 'triangle', 0.055, 0.0, 659.25);
        this._tone(659.25, 0.16, 'triangle', 0.055, 0.08, 783.99);
        this._tone(783.99, 0.16, 'triangle', 0.055, 0.16, 1046.5);
        this._tone(1046.5, 0.18, 'triangle', 0.055, 0.24, 1318.51);
        this._tone(1318.51, 0.2, 'triangle', 0.055, 0.32, 1567.98);
        this._tone(1567.98, 0.95, 'sine', 0.075, 0.42, 3135.96);
        this._tone(2093.0, 0.8, 'sine', 0.045, 0.5, 4186.01);
        this._tone(2637.02, 0.7, 'sine', 0.035, 0.6, 2637.02);
        this._tone(130.81, 0.75, 'sine', 0.085, 0.0, 65.41);
        this._noiseBurst(1.1, 0.05, 4200, 11000, 0.42, 1.6);
        break;
      default: break;
    }
  }
}
