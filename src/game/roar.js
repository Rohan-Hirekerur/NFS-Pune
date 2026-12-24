// The engine of the player's car, from recordings. Each voice (voices.js, cut by tools/sound/build.mjs) is a row of short loops at fixed revs, some pulling, some coasting.
// All loops of a voice run at once and always turn as fast as the crankshaft, so they stay in step, and only the ones next to the present revs are heard.
// On top of that: gear changes, the limiter, a blip when changing down, crackle in the exhaust after lifting off, and the turbo.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => t * t * (3 - 2 * t);
export const REDLINE = 7600, // of a car whose voice does not name another (`red`)
  LIMIT = 1.005; // share of it where the ignition is cut
// Shares and speeds of a row of loops [at, long, rpm, fit] when the recording turns at r
export function row(loops, r) {
  let i = 0;
  while (i < loops.length - 1 && r >= loops[i + 1][2]) i++;
  const b = loops[i + 1],
    t = b ? clamp(Math.log(r / loops[i][2]) / Math.log(b[2] / loops[i][2])) : 0,
    k = ease(clamp((t - 0.2) / 0.6)),
    // loops that fit each other add up like one sound, others like two
    e = b ? 0.5 + 0.5 * clamp(b[3]) : 1;
  return loops.map(([, , rpm], j) => ({ rate: r / rpm, gain: j === i ? (1 - k) ** e : j === i + 1 ? k ** e : 0 }));
}
// An MP3 begins with a short silence that every decoder makes a little different. Each file starts with a click at MARK seconds, which tells how much it is.
export const MARK = 0.03;
export function late(buffer) {
  const d = buffer.getChannelData(0),
    n = Math.min(d.length, Math.round(buffer.sampleRate * 0.2));
  let top = 0,
    i = 0;
  for (let j = 0; j < n; j++)
    if (Math.abs(d[j]) > top) {
      top = Math.abs(d[j]);
      i = j;
    }
  return i / buffer.sampleRate - MARK;
}
export class Roar {
  // voices: from voices.js. noise: a buffer of noise. pops: () => { buffer, late, list }, short bangs of an exhaust
  constructor(c, out, voices, noise, pops) {
    Object.assign(this, { c, voices, noise, pops, id: '', bank: {} });
    const gain = (v) => {
        const g = c.createGain();
        g.gain.value = v;
        return g;
      },
      filter = (type, f, q = 0.7, db = 0) => {
        const b = c.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        b.gain.value = db;
        return b;
      },
      shape = c.createWaveShaper(),
      curve = new Float32Array(2049);
    // loud explosions are rounded off a little more on one side, as in a silencer
    for (let i = 0; i < curve.length; i++) {
      const x = (i / 1024 - 1) * 2.2;
      curve[i] = (Math.tanh(x + 0.18) - Math.tanh(0.18)) * 0.62;
    }
    shape.curve = curve;
    this.gain = gain;
    this.filter = filter;
    this.pull = gain(0);
    this.coast = gain(0);
    this.mouth = filter('lowpass', 2000, 0.6);
    this.body = filter('lowshelf', 130, 0.7, 5);
    this.bite = filter('peaking', 1900, 0.8, 3);
    this.level = gain(0);
    this.pull.connect(shape);
    this.coast.connect(shape);
    // rounding off unevenly leaves a constant part behind, which would only push the loudspeaker out
    const floor = filter('highpass', 34);
    shape.connect(floor);
    floor.connect(this.body);
    this.body.connect(this.bite);
    this.bite.connect(this.mouth);
    this.mouth.connect(this.level);
    this.level.connect(out);
    // The street answers: two walls, one a little farther away
    for (const [t, side, v] of [
      [0.061, -0.8, 0.16],
      [0.097, 0.8, 0.12],
    ]) {
      const d = c.createDelay(0.2),
        p = c.createStereoPanner(),
        dark = filter('lowpass', 1500),
        g = gain(v);
      d.delayTime.value = t;
      p.pan.value = side;
      this.level.connect(d);
      d.connect(dark);
      dark.connect(g);
      g.connect(p);
      p.connect(out);
    }
    this.out = out;
    // the turbo sings two notes, very quietly
    this.sing = gain(0);
    this.sing.connect(out);
    this.reed = [1, 1.507].map((m, i) => {
      const o = c.createOscillator(),
        g = gain(i ? 0.35 : 1);
      o.frequency.value = 2000;
      o.connect(g);
      g.connect(this.sing);
      o.start();
      return { o, m };
    });
    Object.assign(this, {
      foot: 0,
      gear: 1,
      boost: 0,
      bark: 0,
      blip: 0,
      was: 0,
      high: 0,
      beat: 0,
      sag: 0,
      dead: false,
      t: 0,
    });
  }
  // Which car is heard. The other one fades out when the new one is ready.
  car(id) {
    if (this.id === id || !this.voices[id]) return;
    this.id = id;
    const v = this.voices[id];
    this.bank[id] ??= fetch(v.file)
      .then((r) => {
        if (!r.ok) throw new Error(v.file);
        return r.arrayBuffer();
      })
      .then((b) => this.c.decodeAudioData(b))
      .catch(() => null);
    return this.bank[id].then((b) => b && this.id === id && this.run(v, b));
  }
  run(v, buffer) {
    const old = this.now,
      c = this.c,
      t = c.currentTime + 0.02,
      skip = late(buffer),
      begin = (loops, to) =>
        loops.map(([at, long, rpm]) => {
          const s = c.createBufferSource(),
            g = this.gain(0);
          s.buffer = buffer;
          s.loop = true;
          s.loopStart = at + skip;
          s.loopEnd = at + skip + long;
          s.playbackRate.value = 1000 / rpm;
          s.connect(g);
          g.connect(to);
          s.start(t, at + skip);
          return { s, g };
        });
    this.now = { v, on: begin(v.on, this.pull), off: begin(v.off, this.coast) };
    if (old)
      for (const { s, g } of [...old.on, ...old.off]) {
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0, t, 0.03);
        s.stop(t + 0.25);
      }
  }
  // p: { rpm, throttle, gear, slide }: revs of the engine, the right foot 0 to 1, and how much the driven wheels slide. loud: 0 is silent
  update(p, loud) {
    const n = this.now,
      c = this.c,
      t = c.currentTime,
      dt = clamp(t - this.t, 0, 0.1),
      set = (a, v, k) => a.setTargetAtTime(v, t, k);
    this.t = t;
    if (!n) return;
    const v = n.v,
      foot = clamp(p.throttle),
      rev = clamp(p.rpm / (v.red ?? REDLINE), 0, 1.03);
    // gear changes: up cuts the engine for a moment and it comes back with a bark, down gives it a short push
    if (p.gear > this.gear && loud) {
      this.cut = t + 0.13;
      this.bark = 1;
      if (rev > 0.55) this.pop(0.03, 0.55 + 0.4 * rev);
      if (this.boost > 0.25) this.flutter(this.boost * 0.8);
      this.clack(0.5);
    } else if (p.gear < this.gear && loud) {
      this.blip = 1;
      this.clack(0.35);
    }
    this.gear = p.gear;
    const off = t < (this.cut ?? 0);
    if (!off) this.bark *= Math.exp(-dt / 0.22);
    this.blip *= Math.exp(-dt / 0.11);
    // The limiter cuts the ignition ten times a second: the revs fall, and it catches again with a crack in the exhaust.
    // Held on one note instead, an engine on the spot sounds like a scream. A car may turn close to its red line at top speed, which must not set it off.
    const limit = rev > LIMIT && foot > 0.3;
    this.beat = limit ? this.beat + dt * 10.5 : 0;
    const dead = limit && this.beat % 1 < 0.45,
      want = off || dead ? 0 : Math.max(foot, this.blip * 0.8);
    if (dead && !this.dead && loud && Math.random() < 0.75) this.pop(0.02, 0.22 + Math.random() * 0.3);
    this.dead = dead;
    this.sag = dead ? Math.min(0.09, this.sag + dt * 1.7) : this.sag * Math.exp(-dt / 0.035);
    this.foot += (want - this.foot) * (1 - Math.exp(-dt / (limit ? 0.016 : want > this.foot ? 0.035 : 0.06)));
    const pull = this.foot;
    // lifting off at high revs: what is left burns in the exhaust
    if (foot > 0.6) this.high = Math.max(this.high * Math.exp(-dt / 0.4), rev);
    if (foot < 0.2 && this.was >= 0.2 && loud) {
      if (this.high > 0.55) this.crackle(this.high);
      if (this.boost > 0.45) this.flutter(this.boost);
    }
    if (foot < 0.2) this.high *= Math.exp(-dt / 0.3);
    this.was = foot;
    // no engine holds a note like an organ, and the revs swing while the wheels scrabble for grip
    const swing =
        (0.003 + clamp(p.slide ?? 0) * foot * 0.026) * (Math.sin(t * 11.3) + Math.sin(t * 17.9 + 1) * 0.7) +
        0.004 * Math.sin(t * 2.3) * Math.sin(t * 0.9),
      r = Math.max(600, p.rpm * (1 - this.sag) * (1 + swing + this.bark * 0.012)) * v.k;
    for (const [loops, now] of [
      [v.on, n.on],
      [v.off, n.off],
    ])
      row(loops, r).forEach(({ rate, gain }, i) => {
        set(now[i].s.playbackRate, rate, 0.018);
        set(now[i].g.gain, gain, 0.02);
      });
    set(this.pull.gain, pull ** 0.8 * (1 + this.bark * 0.25), 0.012);
    set(this.coast.gain, (1 - pull) ** 0.8 * v.coast * (dead ? 0.35 : 1), limit ? 0.01 : 0.02);
    set(this.mouth.frequency, 700 + 1500 * rev + pull * (1500 + 5200 * rev * rev), 0.03);
    set(this.level.gain, loud * v.gain * (0.5 + 0.62 * rev) * (0.72 + 0.28 * pull), 0.03);
    // the turbo needs a moment to wake up, and is gone at once
    const push = v.turbo ? pull * clamp((rev - 0.3) / 0.45) : 0;
    this.boost += (push - this.boost) * (1 - Math.exp(-dt / (push > this.boost ? 0.55 : 0.16)));
    for (const { o, m } of this.reed) set(o.frequency, (1900 + 4300 * this.boost + 900 * rev) * m, 0.05);
    set(this.sing.gain, loud * (v.turbo ?? 0) * 0.016 * this.boost ** 1.6, 0.05);
  }
  pop(wait, v) {
    const p = this.pops?.();
    if (!p) return;
    const c = this.c,
      t = c.currentTime + wait,
      [at, long] = p.list[Math.floor(Math.random() * p.list.length)],
      s = c.createBufferSource(),
      g = this.gain(v * (this.now.v.pops ?? 1));
    s.buffer = p.buffer;
    s.playbackRate.value = 0.8 + Math.random() * 0.45;
    s.connect(g);
    g.connect(this.level);
    s.start(t, at + p.late, long);
  }
  crackle(high) {
    const n = Math.round((high - 0.45) * 11 * (0.6 + Math.random() * 0.6));
    for (let i = 0, t = 0.06; i < n; i++) {
      this.pop(t, (0.35 + Math.random() * 0.55) * (1 - i / (n + 2)));
      t += 0.03 + Math.random() ** 2 * 0.2;
    }
  }
  // The air that the closed throttle sends back through the turbo: a flutter that slows down. Heard when the foot comes off and at every change up.
  flutter(v) {
    const c = this.c,
      t = c.currentTime + 0.02,
      s = c.createBufferSource(),
      b = this.filter('bandpass', 2300, 2.2),
      g = this.gain(0);
    s.buffer = this.noise;
    s.loop = true;
    b.frequency.setValueAtTime(2700, t);
    b.frequency.exponentialRampToValueAtTime(1300, t + 0.5);
    for (let i = 0, a = t, step = 0.034; i < 9; i++) {
      g.gain.setTargetAtTime(0.3 * v * 0.8 ** i, a, 0.003);
      g.gain.setTargetAtTime(0.0001, a + step * 0.45, 0.007);
      a += step;
      step *= 1.13;
    }
    s.connect(b);
    b.connect(g);
    g.connect(this.level);
    s.start(t, Math.random());
    s.stop(t + 0.62);
  }
  // The gear lever
  clack(v) {
    const c = this.c,
      t = c.currentTime,
      o = c.createOscillator(),
      g = this.gain(0);
    o.type = 'triangle';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.05);
    g.gain.setValueAtTime(v * 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
    o.connect(g);
    g.connect(this.level);
    o.start(t);
    o.stop(t + 0.08);
  }
}
