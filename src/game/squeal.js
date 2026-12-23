// The tyres of the player's car, from recordings: a long howl for the rear in a drift, a second, rougher one for the front, and spinning wheels.
import { late } from './roar.js';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// How loud and how high each of the three is. front, rear: how much an axle slides, 0 to 1. spin: driven wheels turning too fast. v: metres per second
export function scream({ front, rear, spin, v, slip = 0 }) {
  const fast = clamp(v / 6),
    burn = clamp(spin * 1.6) * clamp(1.25 - v / 26);
  return {
    // nothing in a normal bend, all of it in a drift
    howl: {
      gain: ease(clamp((rear - 0.08) / 0.5)) * fast * (1 - 0.6 * burn),
      rate: 0.84 + 0.2 * clamp(v / 38) + 0.1 * clamp(slip),
    },
    // full brakes slide by a tenth and can be heard, a front that pushes wide says so clearly
    lock: { gain: (1 - Math.exp(-Math.max(0, front - 0.03) / 0.11)) * fast, rate: 0.86 + 0.16 * clamp(v / 40) },
    // the engine is loud on the spot, so there the wheels are too
    burn: { gain: burn * (1 + 0.35 * clamp(1.5 - v / 4)), rate: 0.7 + 0.14 * clamp(spin) },
  };
}
const ease = (t) => t * t * (3 - 2 * t);
export class Squeal {
  constructor(c, out, tyres) {
    this.c = c;
    this.tyres = tyres;
    this.level = c.createGain();
    this.level.gain.value = 0;
    this.level.connect(out);
    this.drift = 0;
    this.ready = fetch(tyres.file)
      .then((r) => {
        if (!r.ok) throw new Error(tyres.file);
        return r.arrayBuffer();
      })
      .then((b) => c.decodeAudioData(b))
      .then((b) => this.run(b))
      .catch(() => null);
  }
  run(buffer) {
    this.buffer = buffer;
    this.late = late(buffer);
    this.now = {};
    for (const k of ['howl', 'lock', 'burn']) {
      const [at, long] = this.tyres[k],
        s = this.c.createBufferSource(),
        g = this.c.createGain();
      g.gain.value = 0;
      s.buffer = buffer;
      s.loop = true;
      s.loopStart = at + this.late;
      s.loopEnd = at + this.late + long;
      s.connect(g);
      g.connect(this.level);
      s.start(0, at + this.late + Math.random() * long * 0.8);
      this.now[k] = { s, g };
    }
  }
  // the bangs for the exhaust are in the same file
  get pops() {
    return this.buffer && { buffer: this.buffer, late: this.late, list: this.tyres.pops };
  }
  update(p, loud) {
    if (!this.now) return;
    const t = this.c.currentTime,
      say = scream(p),
      // rubber never holds one note
      waver = 1 + 0.018 * Math.sin(t * 5.1) + 0.014 * Math.sin(t * 13.7 + 2);
    this.level.gain.setTargetAtTime(loud, t, 0.03);
    for (const [k, { s, g }] of Object.entries(this.now)) {
      const { gain, rate } = say[k];
      g.gain.setTargetAtTime(gain * this.tyres.gain[k], t, gain > g.gain.value ? 0.03 : 0.09);
      s.playbackRate.setTargetAtTime(rate * waver, t, 0.06);
    }
  }
}
