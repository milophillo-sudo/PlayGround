// WebAudio engine: exact transport time, suspend-safe pause, tiny hit clicks.
// Which of the four result themes a rank earns:
// 1 subdued relax for below A, 2 echo/tech/bell for A clears,
// 3 fuller echoes + orchestra for S/S+, 4 all of it plus upbeat chiptune for P.
export function resultThemeForRank(rank) {
  const key = String(rank || 'F').toUpperCase();
  if (key === 'P') return 4;
  if (key === 'S+' || key === 'S') return 3;
  if (key === 'A+' || key === 'A') return 2;
  return 1;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.gain = null;
    this.startAt = 0;
    this.offset = 0;
    this.duration = 0;
    this.loaded = false;
    this.muted = false;
    this.hitGain = null;
    this.stinger = null;
    this.stingerGain = null;
    this.cache = new Map();
    this.resultNodes = [];
    this.resultTimer = 0;
    this.resultToken = 0;
    this.resultKind = 0;
    this.resultRank = null;
    this.staticNodes = [];
    // Menu preview transport, kept separate from the gameplay source/gain so
    // switching selections never disturbs an active chart run.
    this.previewSource = null;
    this.previewGain = null;
    this.previewRange = null;
    this.previewWanted = false;
    this.previewTimer = 0;
  }

  async load(url, onProgress) {
    let buffer = this.cache.get(url);
    if (!buffer) {
      const res = await fetch(url);
      if (!res.ok) throw new Error('audio fetch failed: ' + res.status);
      const total = Number(res.headers.get('content-length')) || 1150000;
      let data;
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        onProgress?.(0);
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          onProgress?.(Math.min(0.94, got / total));
        }
        data = new Uint8Array(got);
        let off = 0;
        for (const c of chunks) { data.set(c, off); off += c.length; }
      } else {
        data = new Uint8Array(await res.arrayBuffer());
      }
      onProgress?.(0.95);
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      buffer = await this.ctx.decodeAudioData(data.buffer);
      this.cache.set(url, buffer);
    }
    if (!this.gain) {
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.92;
      this.gain.connect(this.ctx.destination);
    }
    if (!this.hitGain) {
      this.hitGain = this.ctx.createGain();
      this.hitGain.gain.value = 0.5;
      this.hitGain.connect(this.ctx.destination);
    }
    onProgress?.(1);
    return buffer;
  }

  // Decoding is async, so the caller decides when a decoded buffer becomes the
  // live transport. That keeps a slow load from a track the player already
  // abandoned from overwriting the one they are waiting on.
  setBuffer(buffer) {
    if (!buffer) return;
    this.buffer = buffer;
    this.duration = buffer.duration;
    this.loaded = true;
  }

  async preload(url) {
    try {
      await this.load(url);
      return true;
    } catch {
      return false;
    }
  }

  // Must be called from a user gesture. Decodes happen on load, but mobile
  // browsers only let the context run after resume() and a silent source.
  async unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      } catch { return; }
    }
    if (this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch { /* noop */ }
    }
    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch { /* noop */ }
    // A preview requested before the first gesture can start now that the
    // context is actually running.
    this.tryPreview();
  }

  // ------------------------------------------------------------ menu preview
  // Loop a short window from the selected song's best part. The preview has
  // its own gain and never touches the chart transport.
  startPreview(start = 0, end = 16, volume = 0.42) {
    if (this.previewWanted && this.previewRange
      && Math.abs(this.previewRange.start - start) < 0.001
      && Math.abs(this.previewRange.end - end) < 0.001
      && Math.abs(this.previewRange.volume - volume) < 0.001) {
      this.tryPreview();
      return;
    }
    this.previewWanted = false;
    this.stopPreviewSource();
    this.previewRange = { start, end, volume };
    this.previewWanted = true;
    this.tryPreview();
  }

  stopPreview() {
    this.previewWanted = false;
    clearTimeout(this.previewTimer);
    this.previewTimer = 0;
    this.stopPreviewSource();
  }

  stopPreviewSource() {
    const src = this.previewSource;
    this.previewSource = null;
    if (src) {
      src.onended = null;
      try { src.stop(); } catch { /* noop */ }
      try { src.disconnect(); } catch { /* noop */ }
    }
  }

  tryPreview() {
    if (!this.previewWanted || !this.previewRange || !this.buffer || !this.ctx) return;
    if (this.previewSource) return;
    if (this.ctx.state !== 'running') {
      // Called from a gesture chain usually; if suspended, wait for unlock().
      this.ctx.resume().then(() => {
        if (this.previewWanted && this.ctx.state === 'running') this.tryPreview();
      }).catch(() => {});
      return;
    }
    this.playPreviewSegment();
  }

  playPreviewSegment() {
    if (!this.previewWanted || !this.previewRange || !this.buffer || !this.ctx) return;
    const { start, end, volume } = this.previewRange;
    const duration = Math.max(1.2, Math.min(end, this.buffer.duration) - start);
    if (duration <= 0) return;
    if (!this.previewGain) {
      this.previewGain = this.ctx.createGain();
      this.previewGain.gain.value = 0;
      this.previewGain.connect(this.ctx.destination);
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = false;
    const g = this.previewGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0.0001, now);
    g.linearRampToValueAtTime(volume, now + 0.32);
    g.setValueAtTime(volume, now + Math.max(0.34, duration - 1.4));
    g.linearRampToValueAtTime(0.0001, now + duration);
    src.connect(this.previewGain);
    src.onended = () => {
      if (this.previewSource !== src) return;
      this.previewSource = null;
      try { src.disconnect(); } catch { /* noop */ }
      if (!this.previewWanted) return;
      // Brief breath between loops so the restart reads as a preview, not a
      // hard jump cut.
      this.previewTimer = setTimeout(() => {
        this.previewTimer = 0;
        if (this.previewWanted) this.playPreviewSegment();
      }, 1100);
    };
    this.previewSource = src;
    try { src.start(now, start, duration); } catch {
      this.previewSource = null;
      try { src.disconnect(); } catch { /* noop */ }
    }
  }

  // One-shot celebration audio (Full Recall) on its own gain, independent of
  // the chart transport and the lane hit clicks.
  playStinger(url, volume = 0.8) {
    if (this.muted) return;
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    }
    const buffer = this.cache.get(url);
    if (!buffer) {
      this.load(url)
        .then(() => {
          if (this.ctx?.state !== 'running') this.ctx?.resume?.().catch(() => {});
          this.playStinger(url, volume);
        })
        .catch(() => {});
      return;
    }
    this.stopStinger();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.onended = () => {
      if (this.stinger === src) {
        this.stinger = null;
        this.stingerGain = null;
      }
      try { gain.disconnect(); } catch { /* noop */ }
    };
    this.stinger = src;
    this.stingerGain = gain;
    src.start();
  }

  stopStinger() {
    if (this.stinger) {
      try { this.stinger.stop(); } catch { /* noop */ }
      try { this.stinger.disconnect(); } catch { /* noop */ }
      this.stinger = null;
    }
    if (this.stingerGain) {
      try { this.stingerGain.disconnect(); } catch { /* noop */ }
      this.stingerGain = null;
    }
  }

  // One short burst of beat-synced TV static for the secret unlock cut.
  playStaticBurst({ bpm = 90, duration = 0.78, volume = 0.32, delay = 0 } = {}) {
    if (this.muted) return;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
      catch { return; }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    for (const n of this.staticNodes) {
      try { if (typeof n.stop === 'function') n.stop(); } catch { /* noop */ }
      try { n.disconnect(); } catch { /* noop */ }
    }
    this.staticNodes = [];
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02 + Math.max(0, delay);
    const beat = 60 / Math.max(30, bpm);
    const len = Math.max(0.2, duration);

    const samples = Math.floor(ctx.sampleRate * (len + 0.12));
    const noise = ctx.createBuffer(1, samples, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.65;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    for (let t = 0; t * beat < len; t++) {
      const st = now + t * beat;
      const amp = volume * (t === 0 ? 1 : 0.76);
      const end = Math.min(now + len, st + beat * 0.8);
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.exponentialRampToValueAtTime(amp, st + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      // A low pulse under each static hit ties the noise to a music beat.
      const thump = ctx.createOscillator();
      const tg = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(96, st);
      thump.frequency.exponentialRampToValueAtTime(48, st + 0.16);
      tg.gain.setValueAtTime(0.0001, st);
      tg.gain.exponentialRampToValueAtTime(volume * 0.7, st + 0.01);
      tg.gain.exponentialRampToValueAtTime(0.0001, st + 0.2);
      thump.connect(tg); tg.connect(ctx.destination);
      thump.start(st); thump.stop(st + 0.24);
      this.staticNodes.push(thump, tg);
    }
    gain.gain.setValueAtTime(0.0001, now + len + 0.02);
    src.connect(hp); hp.connect(bp); bp.connect(gain); gain.connect(ctx.destination);
    src.start(now); src.stop(now + len + 0.08);
    this.staticNodes.push(src, hp, bp, gain);
  }

  stopResultMusic() {
    this.resultToken++;
    clearTimeout(this.resultTimer);
    this.resultTimer = 0;
    for (const n of this.resultNodes) {
      try { if (typeof n.stop === 'function') n.stop(); } catch { /* noop */ }
      try { n.disconnect(); } catch { /* noop */ }
    }
    this.resultNodes = [];
  }

  playResultTheme(rank, options = {}) {
    // Failed runs always get the subdued theme regardless of accuracy.
    const kind = options.failed ? 1 : resultThemeForRank(rank);
    if (this.muted) return kind;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); }
      catch { return kind; }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.stopResultMusic();
    const token = this.resultToken;
    this.resultKind = kind;
    this.resultRank = rank;
    this.resultFailed = !!options.failed;
    this.scheduleResultCycle(kind, token);
    return kind;
  }

  scheduleResultCycle(kind, token) {
    const ctx = this.ctx;
    if (!ctx || token !== this.resultToken) return;
    const cycleNodes = [];
    const track = (node) => { cycleNodes.push(node); this.resultNodes.push(node); return node; };
    const now = ctx.currentTime + 0.06;
    const master = ctx.createGain();
    master.gain.value = kind === 1 ? 0.28 : 0.34;
    master.connect(ctx.destination);
    track(master);

    // Echo bus shared by the tech, bell, orchestral and chiptune layers.
    let echoIn = null;
    if (kind >= 2) {
      echoIn = ctx.createGain();
      echoIn.gain.value = 1;
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = kind === 4 ? 0.34 : (kind === 3 ? 0.46 : 0.4);
      const feedback = ctx.createGain();
      feedback.gain.value = kind === 4 ? 0.3 : (kind === 3 ? 0.4 : 0.32);
      const wet = ctx.createGain();
      wet.gain.value = kind === 4 ? 0.42 : (kind === 3 ? 0.44 : 0.34);
      echoIn.connect(delay);
      delay.connect(feedback); feedback.connect(delay);
      delay.connect(wet); wet.connect(master);
      track(echoIn); track(delay); track(feedback); track(wet);
    }

    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const tone = ({
      freq = 440, at = now, dur = 0.3, type = 'sine', gain = 0.08,
      attack = 0.012, release = 0.14, pan = 0, slideTo = null, echo = 0,
      detune = 0, filterFreq = null, vibrato = 0,
    } = {}) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, at);
      if (detune) osc.detune.setValueAtTime(detune, at);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + Math.max(0.005, attack));
      g.gain.setValueAtTime(Math.max(0.0002, gain), at + Math.max(attack, dur - release * 0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur + release);
      let head = osc;
      if (filterFreq) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterFreq, at);
        head.connect(filter); head = filter; track(filter);
      }
      let tail = g;
      if (pan && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        g.connect(panner); tail = panner; track(panner);
      }
      head.connect(g); tail.connect(master);
      if (echo && echoIn) {
        const eg = ctx.createGain();
        eg.gain.value = echo;
        tail.connect(eg); eg.connect(echoIn); track(eg);
      }
      if (vibrato) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = vibrato;
        lg.gain.value = freq * 0.008;
        lfo.connect(lg); lg.connect(osc.frequency);
        lfo.start(at); lfo.stop(at + dur + release + 0.05);
        track(lfo); track(lg);
      }
      osc.start(at); osc.stop(at + dur + release + 0.06);
      track(osc); track(g);
    };
    const noise = (at, dur, gain, freq = 5200, type = 'highpass') => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(at); src.stop(at + dur + 0.03);
      track(src); track(f); track(g);
    };
    const kick = (at, gain = 0.16) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(128, at);
      o.frequency.exponentialRampToValueAtTime(44, at + 0.14);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      o.connect(g); g.connect(master); o.start(at); o.stop(at + 0.24);
      track(o); track(g);
    };

    if (kind === 1) {
      // 1 — relax and a bit diminish: soft pads, sparse descending plucks.
      const beat = 60 / 70;
      const bars = 8;
      const chords = [[57, 60, 64, 67], [53, 57, 60, 64]];
      chords.forEach((chord, ci) => {
        const at = now + ci * beat * 4;
        for (const m of chord) {
          tone({ freq: mtof(m), at, dur: beat * 3.8, type: 'sine', gain: 0.036, attack: 0.55, release: 1.25, detune: (Math.random() - 0.5) * 5 });
          tone({ freq: mtof(m - 12), at, dur: beat * 3.6, type: 'triangle', gain: 0.022, attack: 0.5, release: 1.1 });
        }
      });
      const melody = [69, 67, 64, 62, 60, 57, 59, 55];
      melody.forEach((m, i) => {
        const at = now + i * beat;
        const decay = 1 - i / (melody.length + 1);
        tone({ freq: mtof(m), at, dur: 0.3, type: 'sine', gain: 0.068 * decay, attack: 0.02, release: 0.7, pan: (i % 2 ? 0.22 : -0.22) });
        tone({ freq: mtof(m - 12), at: at + beat * 0.5, dur: 0.2, type: 'triangle', gain: 0.024 * decay, attack: 0.02, release: 0.45, echo: 0.12, pan: (i % 2 ? -0.18 : 0.18) });
      });
      tone({ freq: mtof(45), at: now, dur: beat * 7.4, type: 'sine', gain: 0.045, attack: 0.6, release: 1.4 });
      this.scheduleResultNext(kind, token, beat * bars, cycleNodes);
      return;
    }

    if (kind === 2 || kind === 3) {
      const beat = 60 / (kind === 3 ? 104 : 108);
      const bars = kind === 3 ? 16 : 14;
      const scale = [69, 72, 76, 72, 74, 77, 76, 72, 69, 72, 76, 79, 77, 76, 74, 72];
      // Tech arpeggio.
      for (let i = 0; i < bars; i++) {
        const at = now + i * beat * 0.5;
        const m = scale[i % scale.length];
        tone({
          freq: mtof(m), at, dur: beat * 0.34, type: i % 4 === 2 ? 'square' : 'sawtooth',
          gain: 0.035, attack: 0.008, release: 0.11, filterFreq: 1500 + (i % 3) * 420,
          echo: kind === 3 ? 0.46 : 0.3, pan: Math.sin(i * 0.7) * 0.3,
          detune: kind === 3 ? 5 : 0,
        });
      }
      // Bells on the bar.
      const bells = [81, 76, 84, 79, 81, 88];
      for (let i = 0; i < 7; i++) {
        const at = now + i * beat * 2;
        const m = bells[i % bells.length];
        tone({ freq: mtof(m), at, dur: 0.68, type: 'sine', gain: 0.075, attack: 0.005, release: 0.8, echo: kind === 3 ? 0.56 : 0.4, pan: i % 2 ? 0.26 : -0.26 });
        tone({ freq: mtof(m) * 2.01, at, dur: 0.4, type: 'sine', gain: 0.024, attack: 0.004, release: 0.55, echo: kind === 3 ? 0.38 : 0.24, pan: i % 2 ? -0.2 : 0.2 });
        if (kind === 3) {
          tone({ freq: mtof(m - 12), at: at + beat * 0.75, dur: 0.55, type: 'sine', gain: 0.04, attack: 0.01, release: 0.7, echo: 0.5, pan: i % 2 ? 0.34 : -0.34 });
          tone({ freq: mtof(m + 12), at: at + beat * 1.25, dur: 0.38, type: 'triangle', gain: 0.022, attack: 0.01, release: 0.55, echo: 0.55, pan: i % 2 ? -0.3 : 0.3 });
        }
      }
      // Bass pulse.
      const bass = [45, 45, 48, 43, 41, 41, 43, 45];
      for (let i = 0; i < 8; i++) {
        const at = now + i * beat * 1.5;
        tone({ freq: mtof(bass[i]), at, dur: beat * 1.05, type: 'sawtooth', gain: 0.062, attack: 0.02, release: 0.16, filterFreq: 360 });
      }
      // Light hat ticks.
      for (let i = 0; i < bars * 2; i++) {
        noise(now + i * beat * 0.5, 0.035, i % 2 ? 0.018 : 0.026, 7200);
      }

      if (kind === 3) {
        // Orchestra: detuned string pads with a slow bowed swell under the
        // tech/bell material, plus a second wave of echoes.
        const chords = [
          [48, 55, 60, 64], [45, 52, 57, 60],
          [41, 48, 53, 57], [43, 50, 55, 59],
        ];
        chords.forEach((chord, ci) => {
          const at = now + ci * beat * 4;
          for (const m of chord) {
            for (const det of [-7, 7]) {
              tone({
                freq: mtof(m), at, dur: beat * 3.7, type: 'sawtooth', gain: 0.017,
                attack: 0.5, release: 0.9, detune: det, filterFreq: 1350, echo: 0.26,
                pan: det < 0 ? -0.3 : 0.3, vibrato: 4.7,
              });
            }
          }
          tone({ freq: mtof(chord[0] - 12), at, dur: beat * 3.5, type: 'triangle', gain: 0.04, attack: 0.35, release: 0.8 });
        });
      }
      this.scheduleResultNext(kind, token, beat * bars, cycleNodes);
      return;
    }

    // kind === 4 — P rank: echo/tech/bell + orchestra + upbeat chiptune.
    const beat = 60 / 132;
    const bars = 16;
    const chords = [
      [48, 55, 60, 64], [45, 52, 57, 60],
      [41, 48, 53, 57], [43, 50, 55, 59],
    ];
    chords.forEach((chord, ci) => {
      const at = now + ci * beat * 4;
      for (const m of chord) {
        for (const det of [-8, 8]) {
          tone({
            freq: mtof(m), at, dur: beat * 3.6, type: 'sawtooth', gain: 0.018,
            attack: 0.22, release: 0.55, detune: det, filterFreq: 1500, echo: 0.34,
            pan: det < 0 ? -0.32 : 0.32, vibrato: 5.2,
          });
        }
      }
      tone({ freq: mtof(chord[0] - 12), at, dur: beat * 3.5, type: 'triangle', gain: 0.045, attack: 0.12, release: 0.4 });
    });

    // Upbeat chiptune lead arpeggio (square) + pulse bass.
    const chipLead = [81, 76, 72, 76, 79, 76, 72, 67, 69, 72, 76, 81, 79, 76, 74, 72];
    for (let i = 0; i < bars * 2; i++) {
      const at = now + i * beat * 0.5;
      const m = chipLead[i % chipLead.length];
      tone({
        freq: mtof(m), at, dur: beat * 0.32, type: 'square', gain: 0.032,
        attack: 0.004, release: 0.06, echo: 0.46, pan: i % 2 ? 0.2 : -0.2,
      });
      if (i % 4 === 3) {
        tone({ freq: mtof(m + 12), at: at + beat * 0.125, dur: beat * 0.14, type: 'square', gain: 0.018, attack: 0.003, release: 0.045 });
      }
    }
    const chipBass = [45, 45, 52, 45, 48, 48, 55, 48, 41, 41, 48, 41, 43, 43, 50, 43];
    for (let i = 0; i < bars * 2; i++) {
      const at = now + i * beat * 0.5;
      tone({
        freq: mtof(chipBass[i % chipBass.length] - 12), at, dur: beat * 0.3,
        type: 'square', gain: 0.04, attack: 0.004, release: 0.05, filterFreq: 780,
      });
    }

    // Bell melody, doubled with echoes.
    const bells = [88, 84, 91, 86, 88, 93, 91, 88];
    for (let i = 0; i < bars; i++) {
      const at = now + i * beat;
      const m = bells[i % bells.length];
      tone({ freq: mtof(m), at, dur: 0.36, type: 'sine', gain: 0.062, attack: 0.004, release: 0.55, echo: 0.54, pan: i % 2 ? 0.3 : -0.3 });
      tone({ freq: mtof(m) * 2.01, at, dur: 0.22, type: 'sine', gain: 0.022, attack: 0.004, release: 0.38, echo: 0.4 });
      if (i % 2 === 1) {
        tone({ freq: mtof(m - 12), at: at + beat * 0.5, dur: 0.32, type: 'triangle', gain: 0.032, attack: 0.008, release: 0.5, echo: 0.5 });
      }
    }

    // Tech arpeggio sparkle.
    const tech = [72, 76, 79, 84, 79, 76, 74, 77];
    for (let i = 0; i < bars * 2; i++) {
      const at = now + i * beat * 0.5;
      tone({
        freq: mtof(tech[i % tech.length]), at, dur: beat * 0.26, type: 'sawtooth',
        gain: 0.022, attack: 0.005, release: 0.08, filterFreq: 2200, echo: 0.32,
      });
    }

    // Chiptune drums: kick on 1/3, snare noise on 2/4, fast hats.
    for (let i = 0; i < bars; i++) {
      const at = now + i * beat;
      kick(at, 0.15);
      if (i % 4 === 2) kick(at + beat * 0.5, 0.1);
      if (i % 2 === 1) noise(at, 0.09, 0.055, 1900, 'bandpass');
      for (let h = 0; h < 4; h++) noise(at + h * beat * 0.25, 0.025, h === 2 ? 0.028 : 0.017, 8200);
    }
    this.scheduleResultNext(kind, token, beat * bars, cycleNodes);
  }

  scheduleResultNext(kind, token, totalSeconds, cycleNodes) {
    this.resultTimer = setTimeout(() => {
      if (token !== this.resultToken) return;
      for (const n of cycleNodes) {
        try { if (typeof n.stop === 'function') n.stop(); } catch { /* noop */ }
        try { n.disconnect(); } catch { /* noop */ }
      }
      this.resultNodes = this.resultNodes.filter((n) => !cycleNodes.includes(n));
      this.scheduleResultCycle(kind, token);
    }, Math.max(200, totalSeconds * 1000 - 140));
  }

  async start(at = 0, options = {}) {
    if (!this.loaded) return;
    if (!this.ctx) throw new Error('no audio context');
    if (this.ctx.state !== 'running') await this.ctx.resume();
    // Gameplay audio always owns the speakers: silence any menu preview.
    this.stopPreview();
    this.stop();
    this.source = this.ctx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.connect(this.gain);
    const when = this.ctx.currentTime + 0.12;
    this.startAt = when;
    this.offset = at;
    // fade the long tail so results arrive without dead air
    try {
      const fadeStart = Math.max(0, (options.fadeStart ?? this.duration - 6.7) - at);
      const fadeEnd = Math.max(0.05, (options.fadeEnd ?? this.duration - 4.7) - at);
      this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.gain.gain.setValueAtTime(0.92, this.ctx.currentTime);
      this.gain.gain.setValueAtTime(0.92, when + fadeStart);
      this.gain.gain.linearRampToValueAtTime(0.0, when + fadeEnd);
    } catch { /* noop */ }
    this.source.start(when, at);
  }

  stop() {
    if (this.source) {
      try { this.source.stop(); } catch { /* noop */ }
      this.source.disconnect();
      this.source = null;
    }
  }

  // Tape-stop used by the game-over sequence. Lowering playbackRate drops the
  // pitch and tempo together, which reads as the song losing power.
  pitchDrop(target = 0.5, seconds = 2.4) {
    if (!this.ctx || !this.source) return;
    const now = this.ctx.currentTime;
    try {
      const rate = this.source.playbackRate;
      rate.cancelScheduledValues(now);
      rate.setValueAtTime(Math.max(0.05, rate.value || 1), now);
      rate.linearRampToValueAtTime(Math.max(0.05, target), now + seconds);
    } catch { /* noop */ }
    try {
      if (this.gain) {
        const g = this.gain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.02, g.value || 0.92), now);
        g.linearRampToValueAtTime(0, now + seconds + 0.6);
      }
    } catch { /* noop */ }
  }

  pause() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume();
  }

  get time() {
    if (!this.ctx) return 0;
    return this.ctx.currentTime - this.startAt + this.offset;
  }

  get paused() {
    return !!this.ctx && this.ctx.state === 'suspended';
  }

  click(lane = 3, power = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    const base = 360 * Math.pow(2, lane / 12);
    o.frequency.setValueAtTime(base * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(base * 0.75, t + 0.035);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035 * power, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(g); g.connect(this.hitGain);
    o.start(t); o.stop(t + 0.07);
  }

  thud() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(this.hitGain);
    o.start(t); o.stop(t + 0.2);
  }
}
