// ---------------------------------------------------------------------------
// Tiny procedural WebAudio engine — no external audio files.
// ---------------------------------------------------------------------------
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = localStorage.getItem('sakura-muted') === '1';
    this.musicTimer = null;
    this.nextNote = 0;
    this.step = 0;
    this.noiseBuffer = null;
    this.enabled = false;
    this.tempo = 86;
    this.startedMusic = false;
  }

  unlock() {
    if (this.enabled) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.17;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.55;
    this.sfxGain.connect(this.master);
    this.enabled = true;

    // noise buffer
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('sakura-muted', m ? '1' : '0');
    if (this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(m ? 0 : 0.8, this.ctx.currentTime + 0.2);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  tone({ freq = 440, type = 'sine', dur = 0.2, vol = 0.2, attack = 0.006, slide = 0, delay = 0, bus = null, filter = null, q = 1 }) {
    if (!this.enabled || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = g;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.value = q;
      node.connect(f);
      node = f;
    }
    osc.connect(g);
    node.connect(bus || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.2, vol = 0.2, delay = 0, hp = 300, lp = 4000, type = 'bandpass', bus = null }) {
    if (!this.enabled || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime((hp + lp) / 2, t0);
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || this.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  blip(freq, dur = 0.08, vol = 0.12, type = 'triangle', slide = 0, delay = 0) {
    this.tone({ freq, dur, vol, type, slide, delay, attack: 0.004 });
  }

  // ---- SFX ---------------------------------------------------------------
  click() {
    this.blip(660, 0.06, 0.09, 'triangle', 1.4);
    this.blip(990, 0.05, 0.05, 'sine', 1.2, 0.03);
  }
  select() {
    this.blip(523, 0.1, 0.1, 'triangle', 1.5);
    this.blip(784, 0.14, 0.08, 'sine', 1.2, 0.06);
  }
  back() {
    this.blip(520, 0.09, 0.08, 'triangle', 0.7);
  }
  jump() {
    this.tone({ freq: 300, dur: 0.18, vol: 0.16, type: 'sine', slide: 2.2 });
    this.noise({ dur: 0.1, vol: 0.05, hp: 900, lp: 3000 });
  }
  doubleJump() {
    this.tone({ freq: 520, dur: 0.16, vol: 0.12, type: 'triangle', slide: 1.9 });
    this.tone({ freq: 780, dur: 0.12, vol: 0.06, type: 'sine', slide: 1.4, delay: 0.05 });
  }
  land() {
    this.tone({ freq: 110, dur: 0.13, vol: 0.16, type: 'sine', slide: 0.5 });
    this.noise({ dur: 0.09, vol: 0.08, hp: 200, lp: 800 });
  }
  whoosh() {
    this.noise({ dur: 0.17, vol: 0.1, hp: 600, lp: 5000 });
  }
  hit(heavy = false) {
    this.tone({ freq: heavy ? 160 : 220, dur: heavy ? 0.2 : 0.12, vol: 0.22, type: 'square', slide: 0.45 });
    this.noise({ dur: heavy ? 0.18 : 0.1, vol: 0.2, hp: 500, lp: 7000 });
    this.blip(heavy ? 700 : 900, 0.06, 0.08, 'sawtooth', 0.5);
  }
  cast(power) {
    const base = { foxfire: 440, sakura: 660, thunder: 300, frost: 580, angel: 740, shadow: 260, mochi: 500, star: 620 }[power] || 500;
    for (let i = 0; i < 5; i++) {
      this.tone({ freq: base * (1 + i * 0.22), dur: 0.5, vol: 0.05, type: 'triangle', slide: 1.6, delay: i * 0.06, attack: 0.05 });
    }
    this.noise({ dur: 0.4, vol: 0.06, hp: 800, lp: 5000 });
  }
  powerHit() {
    this.tone({ freq: 90, dur: 0.35, vol: 0.3, type: 'sine', slide: 0.4 });
    this.tone({ freq: 320, dur: 0.25, vol: 0.15, type: 'square', slide: 0.5 });
    this.noise({ dur: 0.35, vol: 0.22, hp: 300, lp: 5000 });
  }
  orb() {
    [660, 880, 1100].forEach((f, i) => this.tone({ freq: f, dur: 0.22, vol: 0.1, type: 'sine', delay: i * 0.06 }));
    this.blip(1320, 0.3, 0.05, 'triangle', 1.1, 0.18);
  }
  heal() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.35, vol: 0.07, type: 'sine', delay: i * 0.08 }));
  }
  pad() {
    this.tone({ freq: 180, dur: 0.32, vol: 0.18, type: 'sine', slide: 3.2 });
    this.tone({ freq: 360, dur: 0.28, vol: 0.08, type: 'triangle', slide: 2.5, delay: 0.04 });
    this.noise({ dur: 0.2, vol: 0.07, hp: 500, lp: 4000 });
  }
  splash() {
    this.noise({ dur: 0.22, vol: 0.08, hp: 500, lp: 3500 });
    this.tone({ freq: 420, dur: 0.12, vol: 0.05, type: 'sine', slide: 0.7 });
  }
  ko() {
    this.tone({ freq: 70, dur: 1.1, vol: 0.3, type: 'sine', slide: 0.35, attack: 0.01 });
    this.tone({ freq: 220, dur: 0.7, vol: 0.12, type: 'triangle', slide: 0.25 });
    this.noise({ dur: 0.7, vol: 0.12, hp: 120, lp: 1200 });
    [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.6, vol: 0.05, type: 'sine', delay: 0.4 + i * 0.12 }));
  }
  roundStart() {
    [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.5, vol: 0.1, type: 'triangle', delay: i * 0.1 }));
  }
  fight() {
    this.tone({ freq: 196, dur: 0.5, vol: 0.2, type: 'sawtooth', slide: 0.8, filter: 'lowpass', q: 1400 });
    this.tone({ freq: 392, dur: 0.6, vol: 0.12, type: 'square', slide: 0.9, filter: 'lowpass', q: 2000 });
    this.noise({ dur: 0.3, vol: 0.1, hp: 200, lp: 3000 });
  }
  victory() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ freq: f, dur: 0.55, vol: 0.1, type: 'triangle', delay: i * 0.11 }));
    this.noise({ dur: 0.15, vol: 0.05, hp: 2000, lp: 9000, delay: 0.5 });
  }
  tick() {
    this.blip(880, 0.05, 0.06, 'sine');
  }

  // ---- music -------------------------------------------------------------
  startMusic() {
    if (!this.enabled || this.startedMusic) return;
    this.startedMusic = true;
    this.nextNote = this.ctx.currentTime + 0.4;
    this.step = 0;
    this.musicTimer = setInterval(() => this._scheduleMusic(), 180);
  }

  _scheduleMusic() {
    if (!this.ctx || this.muted) return;
    const note = 60 / this.tempo / 2; // eighth notes
    const melody = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33];
    const chords = [130.81, 164.81, 174.61, 130.81];
    while (this.nextNote < this.ctx.currentTime + 0.6) {
      const t0 = this.nextNote;
      const s = this.step % 16;
      // plucked melody (sparse)
      if (s % 2 === 0 || s === 5 || s === 11) {
        const idx = (s * 3 + (this.step >> 4)) % melody.length;
        const f = melody[idx] * (this.step % 32 >= 16 ? 1 : 1);
        this._musicTone(f, 0.65, 0.055, t0, 'triangle');
        if (s === 0) this._musicTone(f / 2, 1.3, 0.03, t0, 'sine');
      }
      // bass
      if (s % 8 === 0) {
        const f = chords[(this.step >> 3) % chords.length];
        this._musicTone(f, 1.6, 0.05, t0, 'sine');
      }
      // taiko
      if (s === 0 || s === 6 || s === 10) this._musicThump(t0, s === 0 ? 0.08 : 0.04);
      // shaker
      if (s % 2 === 1) this._musicShaker(t0);
      this.step++;
      this.nextNote += note;
    }
  }

  _musicTone(freq, dur, vol, t0, type) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2600;
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(f);
    f.connect(this.musicGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _musicThump(t0, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.exponentialRampToValueAtTime(45, t0 + 0.15);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t0);
    osc.stop(t0 + 0.3);
  }

  _musicShaker(t0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    src.start(t0);
    src.stop(t0 + 0.08);
  }
}

export const audio = new AudioEngine();
