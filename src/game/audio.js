// Everything here is synthesised: engine, tyres, nitrous, wind, impacts and beeps. The only audio files are the music (music.js).
// Only nitrous may hiss: the player asked for no hiss while accelerating.
import { Music } from './music.js';
export class Audio {
  constructor() {
    this.music = new Music();
    this.ctx = null;
    this.muted = false;
    this.loud = 0.55;
  }
  // 0 to 1, as chosen in the settings. Ears hear steps of volume as equal when the signal grows with the square.
  volume(v) {
    this.loud = 0.86 * v * v;
    if (this.out) this.out.gain.setTargetAtTime(this.loud, this.ctx.currentTime, 0.03);
  }
  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const c = (this.ctx = new AudioContext()),
      out = (this.out = c.createGain()),
      comp = c.createDynamicsCompressor();
    out.gain.value = this.loud;
    out.connect(comp);
    comp.connect(c.destination);
    const shape = c.createWaveShaper(),
      curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = i / 512 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    shape.curve = curve;
    const lp = (this.lp = c.createBiquadFilter());
    lp.type = 'lowpass';
    lp.Q.value = 1.4;
    this.eng = c.createGain();
    this.eng.gain.value = 0;
    shape.connect(lp);
    lp.connect(this.eng);
    this.eng.connect(out);
    this.osc = [
      [0.5, 'sawtooth', 0.34],
      [1, 'sawtooth', 0.42],
      [1.5, 'triangle', 0.24],
      [2, 'square', 0.13],
      [3.02, 'sawtooth', 0.09],
    ].map(([m, type, g]) => {
      const o = c.createOscillator(),
        a = c.createGain();
      o.type = type;
      a.gain.value = g;
      o.connect(a);
      a.connect(shape);
      o.start();
      return { o, m };
    });
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.buf = buf;
    const noise = (type, f, q) => {
      const s = c.createBufferSource(),
        b = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = buf;
      s.loop = true;
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      g.gain.value = 0;
      s.connect(b);
      b.connect(g);
      g.connect(out);
      s.start();
      return { b, g };
    };
    this.music.start(c);
    this.skid = noise('bandpass', 950, 5);
    this.wind = noise('lowpass', 500, 0.5);
    this.nos = noise('highpass', 2600, 0.8);
  }
  // A page may only make sound after the player has pressed something. Tries again when an earlier try came too soon.
  wake() {
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }
  // No music from a game that nobody sees
  hide(on) {
    if (on) this.ctx?.suspend();
    else this.wake();
  }
  update(p, on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      s = (a, v, k = 0.05) => a.setTargetAtTime(v, t, k),
      f = (p.rpm / 60) * 2,
      load = p.shift > 0 ? 0.35 : 1,
      m = this.muted || !on ? 0 : 1;
    for (const { o, m: k } of this.osc) s(o.frequency, f * k, 0.02);
    s(this.lp.frequency, 380 + p.rpm * 0.42 + (p.ax > 1 ? 900 : 0), 0.06);
    s(this.eng.gain, m * load * (0.1 + (p.rpm / 7600) * 0.16));
    const sp = p.speed,
      // wet tyres hiss long before they howl, and the front ones, when they push wide, sound a little higher
      [front, rear] = p.skid,
      slip = Math.max(front * 0.8, rear);
    s(this.skid.g.gain, m * Math.min(0.3, slip * 0.36));
    s(this.skid.b.frequency, 780 + Math.min(sp, 40) * 9 + (front > rear ? 160 : 0));
    s(this.wind.g.gain, m * Math.min(0.24, (sp / 80) ** 2 * 0.4));
    s(this.nos.g.gain, m * (p.boosting ? 0.17 : 0), 0.08);
  }
  hit(v) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain(),
      t = c.currentTime;
    s.buffer = this.buf;
    b.type = 'lowpass';
    b.frequency.setValueAtTime(1800, t);
    b.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    g.gain.setValueAtTime(Math.min(0.9, v * 0.07), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    s.connect(b);
    b.connect(g);
    g.connect(this.out);
    s.start(t, Math.random(), 0.4);
  }
  // Two wheels over a kerb
  thump(v) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime;
    o.frequency.setValueAtTime(88, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(this.out);
    o.start(t);
    o.stop(t + 0.17);
  }
  // Pune's other language. Two notes a little apart; scooters are thin and high, buses deep.
  honk(kind, v) {
    if (!this.ctx || this.muted || v < 0.02) return;
    const c = this.ctx,
      t = c.currentTime,
      [f, d] = /bus|truck/.test(kind)
        ? [210, 0.6]
        : /_r$/.test(kind)
          ? [520, 0.18]
          : kind === 'auto'
            ? [430, 0.22]
            : [370, 0.32],
      n = /_r$|auto/.test(kind) ? 2 : 1,
      lp = c.createBiquadFilter(),
      g = c.createGain();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    g.gain.value = 0;
    for (let i = 0; i < n; i++) {
      const a = t + i * (d + 0.07);
      g.gain.setTargetAtTime(Math.min(0.12, v * 0.16), a, 0.008);
      g.gain.setTargetAtTime(0, a + d, 0.02);
    }
    for (const m of [1, 1.26]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f * m;
      o.connect(lp);
      o.start(t);
      o.stop(t + n * (d + 0.1) + 0.2);
    }
    lp.connect(g);
    g.connect(this.out);
  }
  // the menus: a dry little tick when moving, a deeper one when choosing, and one that falls when going back
  tick(kind) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      t = c.currentTime,
      [f, to, v, d] = { move: [1500, 1100, 0.05, 0.03], press: [620, 930, 0.13, 0.09], back: [700, 430, 0.11, 0.09] }[
        kind
      ],
      o = c.createOscillator(),
      g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(this.out);
    o.start(t);
    o.stop(t + d);
  }
  beep(f = 520, d = 0.16, v = 0.22) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime;
    o.type = 'square';
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(this.out);
    o.start(t);
    o.stop(t + d);
  }
}
