// Synthesised audio: engine, skids, effects and procedural music (WebAudio, no files).
import { settings } from './settings.js';

class AudioSystem {
  constructor() {
    this.ctx = null;
    this.music = null;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.connect(this.master);
    // noise buffer
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = settings.masterVolume;
    this.sfx.gain.value = settings.sfxVolume;
    this.mus.gain.value = settings.musicVolume * 0.55;
  }

  // ---------------- engine ----------------
  startEngine() {
    if (!this.ctx || this.engine) return;
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.sfx);
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 2;
    filt.connect(out);
    const o1 = c.createOscillator(); o1.type = 'sawtooth';
    const o2 = c.createOscillator(); o2.type = 'square';
    const o3 = c.createOscillator(); o3.type = 'sine';
    const g1 = c.createGain(); g1.gain.value = 0.35;
    const g2 = c.createGain(); g2.gain.value = 0.18;
    const g3 = c.createGain(); g3.gain.value = 0.5;
    o1.connect(g1).connect(filt); o2.connect(g2).connect(filt); o3.connect(g3).connect(filt);
    // skid noise
    const skid = c.createBufferSource(); skid.buffer = this.noise; skid.loop = true;
    const skf = c.createBiquadFilter(); skf.type = 'bandpass'; skf.frequency.value = 2200; skf.Q.value = 3;
    const skg = c.createGain(); skg.gain.value = 0;
    skid.connect(skf).connect(skg).connect(this.sfx);
    // wind / boost rush
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 600;
    const wg = c.createGain(); wg.gain.value = 0;
    wind.connect(wf).connect(wg).connect(this.sfx);
    // offroad rumble
    const rum = c.createBufferSource(); rum.buffer = this.noise; rum.loop = true;
    const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 180;
    const rg = c.createGain(); rg.gain.value = 0;
    rum.connect(rf).connect(rg).connect(this.sfx);
    [o1, o2, o3, skid, wind, rum].forEach(n => n.start());
    this.engine = { out, filt, o1, o2, o3, skg, wg, wf, rg, nodes: [o1, o2, o3, skid, wind, rum] };
  }

  updateEngine(speedRatio, throttle, drifting, boosting, offroad, speed) {
    const e = this.engine;
    if (!e) return;
    const t = this.ctx.currentTime;
    // fake gears
    const gears = [0, 0.22, 0.42, 0.62, 0.8, 1.2];
    let g = 1; while (g < gears.length - 1 && speedRatio > gears[g]) g++;
    const lo = gears[g - 1], hi = gears[g];
    const inGear = Math.min(1, Math.max(0, (speedRatio - lo) / (hi - lo)));
    const rpm = 0.25 + inGear * 0.75 * (0.7 + throttle * 0.3);
    const f = 48 + rpm * 120 + (boosting ? 20 : 0);
    e.o1.frequency.setTargetAtTime(f, t, 0.04);
    e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
    e.o3.frequency.setTargetAtTime(f * 0.25, t, 0.04);
    e.filt.frequency.setTargetAtTime(500 + rpm * 1600 + throttle * 600, t, 0.05);
    e.out.gain.setTargetAtTime(0.16 + throttle * 0.12, t, 0.08);
    e.skg.gain.setTargetAtTime(drifting ? 0.16 : 0, t, 0.05);
    e.wg.gain.setTargetAtTime(Math.min(0.25, speed * 0.004) + (boosting ? 0.25 : 0), t, 0.1);
    e.wf.frequency.setTargetAtTime(400 + speed * 30 + (boosting ? 1500 : 0), t, 0.1);
    e.rg.gain.setTargetAtTime(offroad ? Math.min(0.5, speed * 0.03) : 0, t, 0.05);
  }

  stopEngine() {
    if (!this.engine) return;
    const e = this.engine;
    e.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    e.skg.gain.value = 0; e.wg.gain.value = 0; e.rg.gain.value = 0;
    setTimeout(() => e.nodes.forEach(n => { try { n.stop(); } catch (er) { /* ignore */ } }), 300);
    this.engine = null;
  }

  // ---------------- one shots ----------------
  beep(freq = 440, dur = 0.18, type = 'square', vol = 0.25) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }

  noiseBurst(dur, freq, vol, type = 'lowpass', sweepTo = null) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(name, arg = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'click': this.beep(900, 0.05, 'triangle', 0.15); break;
      case 'hover': this.beep(1300, 0.03, 'sine', 0.06); break;
      case 'back': this.beep(500, 0.07, 'triangle', 0.15); break;
      case 'count': this.beep(440, 0.35, 'square', 0.18); break;
      case 'go': this.beep(880, 0.7, 'square', 0.2); break;
      case 'wall': this.noiseBurst(0.25, 400, Math.min(0.6, 0.1 + arg * 0.03)); this.beep(70, 0.15, 'sine', Math.min(0.5, arg * 0.04)); break;
      case 'bump': this.noiseBurst(0.15, 700, Math.min(0.4, arg * 0.05)); break;
      case 'boost': this.noiseBurst(0.9, 300, 0.35, 'lowpass', 3000); this.beep(220, 0.3, 'sawtooth', 0.08); break;
      case 'drift': this.beep(600 + arg * 250, 0.12, 'triangle', 0.12); break;
      case 'hop': this.noiseBurst(0.08, 1200, 0.1); break;
      case 'lap': this.beep(660, 0.12, 'triangle', 0.2); setTimeout(() => this.beep(990, 0.25, 'triangle', 0.2), 120); break;
      case 'finallap': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 'triangle', 0.2), i * 110)); break;
      case 'checkpoint': this.beep(1200, 0.1, 'sine', 0.2); setTimeout(() => this.beep(1600, 0.15, 'sine', 0.2), 80); break;
      case 'eliminated': [400, 300, 200].forEach((f, i) => setTimeout(() => this.beep(f, 0.2, 'sawtooth', 0.15), i * 150)); break;
      case 'finish': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 'square', 0.14), i * 140)); break;
    }
  }

  // ---------------- music ----------------
  startMusic(kind = 'menu') {
    if (!this.ctx) return;
    if (this.music && this.music.kind === kind) return;
    this.stopMusic();
    const bpm = kind === 'menu' ? 104 : 132;
    const step = 60 / bpm / 4;
    const prog = kind === 'menu' ? [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] : [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]];
    const m = { kind, step, prog, next: this.ctx.currentTime + 0.1, i: 0 };
    m.timer = setInterval(() => this.schedule(m), 50);
    this.music = m;
  }

  stopMusic() {
    if (this.music) { clearInterval(this.music.timer); this.music = null; }
  }

  schedule(m) {
    const c = this.ctx;
    while (m.next < c.currentTime + 0.2) {
      const i = m.i, t = m.next;
      const bar = Math.floor(i / 16) % 4, st = i % 16;
      const chord = m.prog[bar];
      const race = m.kind === 'race';
      // drums
      if (st % 4 === 0) this.kick(t);
      if (race && (st === 4 || st === 12)) this.snare(t);
      if (!race && st === 8) this.snare(t, 0.12);
      if (st % 2 === 0 || race) this.hat(t, st % 4 === 2 ? 0.07 : 0.035);
      // bass
      const bassPat = race ? [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0] : [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
      if (bassPat[st]) this.tone(t, midi(chord[0] - 24 + (st >= 8 && race ? 0 : 0)), m.step * 1.6, 'sawtooth', 0.11, 500);
      // arp
      const arp = race ? [0, 1, 2, 1, 0, 2, 1, 2] : [0, 1, 2, 1];
      if (race || st % 2 === 0) {
        const n = chord[arp[(st >> (race ? 0 : 1)) % arp.length]] + (race ? 12 : 12);
        this.tone(t, midi(n), m.step * 0.9, race ? 'square' : 'triangle', race ? 0.035 : 0.05, race ? 2400 : 1800);
      }
      // pad
      if (st === 0) chord.forEach(n => this.tone(t, midi(n), m.step * 15, 'sine', 0.03, 1200, 0.3));
      m.next += m.step;
      m.i++;
    }
  }

  tone(t, f, dur, type, vol, cutoff, attack = 0.005) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl).connect(g).connect(this.mus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  kick(t) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const g = c.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.mus); o.start(t); o.stop(t + 0.3);
  }

  snare(t, vol = 0.18) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    s.connect(f).connect(g).connect(this.mus); s.start(t, Math.random()); s.stop(t + 0.2);
  }

  hat(t, vol) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(this.mus); s.start(t, Math.random()); s.stop(t + 0.08);
  }
}

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

export const audio = new AudioSystem();
