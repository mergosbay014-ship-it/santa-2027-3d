/**
 * Procedural Web Audio Engine
 * - Calm New Year background music (celesta music box + warm pads + soft bells) with toggle
 * - Surface-aware footsteps: snow crunch, ice scrape/skate, road tap, wooden porch creak
 * - Interaction SFX: gift pickup, delivery thud, golden cookie chime, snowball scoop/throw/shatter
 * - Ambient winter wind + 2027 fireworks boom & fanfare
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuf = null;
    this.musicEnabled = true;
    this.musicTimer = null;
    this.musicStep = 0;
    this.windGain = null;
    this.iceSlideGain = null;
    this.iceFilter = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.24 : 0.0;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.72;
    this.sfxGain.connect(this.master);

    // 2s white noise buffer for crunch/wind/shatter
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this._startWindAmbience();
    this._startIceScrapeBed();
    this._startMusicLoop();
    this.initialized = true;
  }

  _startWindAmbience() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.045;
    // Slow wind modulation
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoG.gain.value = 110;
    lfo.connect(lfoG);
    lfoG.connect(filter.frequency);
    lfo.start();
    src.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    src.start();
  }

  _startIceScrapeBed() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.iceFilter = this.ctx.createBiquadFilter();
    this.iceFilter.type = 'bandpass';
    this.iceFilter.frequency.value = 2600;
    this.iceFilter.Q.value = 2.8;
    this.iceSlideGain = this.ctx.createGain();
    this.iceSlideGain.gain.value = 0.0;
    src.connect(this.iceFilter);
    this.iceFilter.connect(this.iceSlideGain);
    this.iceSlideGain.connect(this.sfxGain);
    src.start();
  }

  updateIceSlide(speed, onIce) {
    if (!this.initialized || !this.iceSlideGain) return;
    const t = this.ctx.currentTime;
    const target = onIce && speed > 0.6 ? Math.min(0.14, (speed / 10) * 0.14) : 0;
    this.iceSlideGain.gain.setTargetAtTime(target, t, 0.06);
    this.iceFilter.frequency.setTargetAtTime(1900 + Math.min(1800, speed * 240), t, 0.08);
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (this.initialized && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.24 : 0.0, this.ctx.currentTime, 0.18);
    }
    return this.musicEnabled;
  }

  _playCelesta(freq, start, dur = 1.6, vol = 0.22) {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 2, start);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.14;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.musicGain);
    osc.start(start);
    osc2.start(start);
    osc.stop(start + dur + 0.05);
    osc2.stop(start + dur + 0.05);
  }

  _playPadChord(freqs, start, dur = 3.2) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 680;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.11, start + 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    lp.connect(g);
    g.connect(this.musicGain);
    for (const f of freqs) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(lp);
      o.start(start);
      o.stop(start + dur + 0.1);
    }
  }

  _startMusicLoop() {
    // Cozy original winter lullaby in D Major (warm music-box feel)
    const chords = [
      [146.83, 220.00, 293.66, 369.99], // Dmaj
      [123.47, 185.00, 246.94, 293.66], // Bm
      [196.00, 246.94, 293.66, 392.00], // Gmaj
      [110.00, 164.81, 220.00, 277.18], // Amaj
    ];
    // Gentle twinkling melody (Hz, 0 = rest)
    const melody = [
      587.33, 0, 554.37, 440.00,  587.33, 0, 659.25, 739.99,
      659.25, 0, 587.33, 493.88,  440.00, 0, 0, 369.99,
      493.88, 0, 587.33, 659.25,  783.99, 0, 739.99, 659.25,
      554.37, 0, 440.00, 392.00,  440.00, 0, 587.33, 0,
    ];
    const stepMs = 430;
    const tick = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + 0.03;
      const idx = this.musicStep % melody.length;
      if (idx % 8 === 0) {
        const ch = chords[Math.floor(idx / 8) % chords.length];
        this._playPadChord(ch, now, (stepMs * 8) / 1000 + 0.5);
      }
      const note = melody[idx];
      if (note > 0) {
        this._playCelesta(note, now, 1.85, 0.22);
        if (idx % 4 === 0) {
          this._playCelesta(note * 0.5, now, 2.2, 0.10);
        }
      }
      // Subtle distant bell shimmer on beat 1
      if (idx % 8 === 0) {
        this._playCelesta(1174.66, now + 0.01, 2.4, 0.055);
      }
      this.musicStep++;
    };
    tick();
    this.musicTimer = setInterval(tick, stepMs);
  }

  playFootstep(surface = 'snow', speedFactor = 1.0) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const v = 0.22 + Math.min(0.28, speedFactor * 0.2);

    if (surface === 'snow') {
      // Layered crisp snow crunch (low squish + high crystal crackle)
      const s1 = this.ctx.createBufferSource();
      s1.buffer = this.noiseBuf;
      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(750 + Math.random() * 320, now);
      f1.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      f1.Q.value = 1.6;
      const g1 = this.ctx.createGain();
      g1.gain.setValueAtTime(0.001, now);
      g1.gain.linearRampToValueAtTime(v * 0.95, now + 0.02);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      s1.connect(f1); f1.connect(g1); g1.connect(this.sfxGain);
      s1.start(now, Math.random() * 1.4, 0.14);

      const s2 = this.ctx.createBufferSource();
      s2.buffer = this.noiseBuf;
      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'highpass';
      f2.frequency.value = 2600 + Math.random() * 1200;
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.001, now + 0.01);
      g2.gain.linearRampToValueAtTime(v * 0.35, now + 0.035);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      s2.connect(f2); f2.connect(g2); g2.connect(this.sfxGain);
      s2.start(now + 0.01, Math.random() * 1.4, 0.11);
    } else if (surface === 'road') {
      // Crisp hard boot tap on plowed asphalt
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(145 + Math.random() * 30, now);
      o.frequency.exponentialRampToValueAtTime(52, now + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(v * 0.65, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now); o.stop(now + 0.08);
      // Tiny grit
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2.0;
      const gn = this.ctx.createGain();
      gn.gain.setValueAtTime(v * 0.25, now);
      gn.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      s.connect(f); f.connect(gn); gn.connect(this.sfxGain);
      s.start(now, Math.random(), 0.05);
    } else if (surface === 'wood') {
      // Hollow wooden porch step
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(125 + Math.random() * 18, now);
      o.frequency.exponentialRampToValueAtTime(64, now + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(v * 0.85, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now); o.stop(now + 0.12);
    } else if (surface === 'ice') {
      // Short sharp skate click on ice
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 3400 + Math.random() * 800; f.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(v * 0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      s.connect(f); f.connect(g); g.connect(this.sfxGain);
      s.start(now, Math.random(), 0.08);
    }
  }

  playPickupGift() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Wrapping paper rustle
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 1800;
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.001, now);
    gn.gain.linearRampToValueAtTime(0.18, now + 0.04);
    gn.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    s.connect(f); f.connect(gn); gn.connect(this.sfxGain);
    s.start(now, 0.2, 0.24);
    // Warm sparkle triad
    const notes = [587.33, 739.99, 880.00];
    notes.forEach((n, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = n;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.06);
      g.gain.linearRampToValueAtTime(0.14, now + i * 0.06 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.45);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now + i * 0.06); o.stop(now + i * 0.06 + 0.5);
    });
  }

  playDeliverGift() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Soft box thud onto wooden porch
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    const gt = this.ctx.createGain();
    gt.gain.setValueAtTime(0.32, now);
    gt.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(gt); gt.connect(this.sfxGain);
    thud.start(now); thud.stop(now + 0.18);

    // Joyful Santa Cookie reward chime!
    const chord = [587.33, 739.99, 880.00, 1174.66];
    chord.forEach((n, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = n;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.08 + i * 0.07);
      g.gain.linearRampToValueAtTime(0.16, now + 0.1 + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85 + i * 0.08);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now + 0.08 + i * 0.07); o.stop(now + 0.95 + i * 0.08);
    });
  }

  playSnowScoop() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, now);
    f.frequency.exponentialRampToValueAtTime(2200, now + 0.18);
    f.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(now, Math.random(), 0.3);
  }

  playSnowThrow() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, now);
    f.frequency.exponentialRampToValueAtTime(280, now + 0.18);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(now, Math.random(), 0.22);
  }

  playSnowHit() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Soft puffy thud
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, now);
    o.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    const go = this.ctx.createGain();
    go.gain.setValueAtTime(0.26, now);
    go.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(go); go.connect(this.sfxGain);
    o.start(now); o.stop(now + 0.14);
    // Shattering snow burst
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1550; f.Q.value = 1.1;
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.34, now);
    gn.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    s.connect(f); f.connect(gn); gn.connect(this.sfxGain);
    s.start(now, Math.random(), 0.25);
  }

  playFireworkBoom() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(620, now);
    f.frequency.exponentialRampToValueAtTime(90, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(now, Math.random() * 0.5, 0.7);
    // Crackle sparkles
    for (let i = 0; i < 6; i++) {
      const d = 0.08 + Math.random() * 0.45;
      const sc = this.ctx.createBufferSource();
      sc.buffer = this.noiseBuf;
      const fc = this.ctx.createBiquadFilter();
      fc.type = 'highpass'; fc.frequency.value = 3200;
      const gc = this.ctx.createGain();
      gc.gain.setValueAtTime(0.09, now + d);
      gc.gain.exponentialRampToValueAtTime(0.001, now + d + 0.06);
      sc.connect(fc); fc.connect(gc); gc.connect(this.sfxGain);
      sc.start(now + d, Math.random(), 0.08);
    }
  }

  playGrand2027Fanfare() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const fanfare = [
      [293.66, 0.0, 0.5], [369.99, 0.14, 0.5], [440.00, 0.28, 0.6],
      [587.33, 0.44, 1.4], [739.99, 0.56, 1.5], [880.00, 0.70, 1.8],
      [1174.66, 0.88, 2.2],
    ];
    for (const [freq, off, dur] of fanfare) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.18, now + off + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now + off); o.stop(now + off + dur + 0.05);
    }
  }

  playCatMeow(rising = true) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    filt.type = 'bandpass';
    filt.Q.value = 3.2;
    if (rising) {
      o.frequency.setValueAtTime(510, now);
      o.frequency.exponentialRampToValueAtTime(840, now + 0.14);
      o.frequency.exponentialRampToValueAtTime(620, now + 0.34);
      filt.frequency.setValueAtTime(1100, now);
      filt.frequency.exponentialRampToValueAtTime(1650, now + 0.15);
      filt.frequency.exponentialRampToValueAtTime(980, now + 0.34);
    } else {
      o.frequency.setValueAtTime(620, now);
      o.frequency.exponentialRampToValueAtTime(430, now + 0.28);
      filt.frequency.setValueAtTime(1250, now);
      filt.frequency.exponentialRampToValueAtTime(760, now + 0.28);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    o.connect(filt); filt.connect(g); g.connect(this.sfxGain);
    o.start(now); o.stop(now + 0.38);
  }

  playDropItem() {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(68, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g); g.connect(this.sfxGain);
    o.start(now); o.stop(now + 0.18);
  }
}
