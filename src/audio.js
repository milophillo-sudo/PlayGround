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
    this.stop();
    try { this.audio.currentTime = 0; } catch {}
    this.setRate(1);
    if ('preservesPitch' in this.audio) this.audio.preservesPitch = true;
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
      if (!this._noise) {
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this._noise = buf;
      }
      const t0 = this.ctx.currentTime + when;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noise;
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
