// What a crash sounds like, all from recordings (CRASH in voices.js, cut by tools/sound/build.mjs): metal, wood, glass, plastic, a two-wheeler that falls over, and bodywork
// that scrapes along a wall. A heavy thing sounds lower than a light one, a hard hit is louder and brighter than a soft one, and no recording follows itself.
import { late } from './roar.js';
const LOUD = 2.2, // next to an engine that idles
  MOST = 10, // sounds at the same time; more only make it louder
  AGAIN = 0.1; // seconds before the same material is heard once more
// What the recorded things weigh, in kg. A heavier one sounds lower and louder
const WEIGHT = { pole: 200, sheet: 90, car: 1100, bike: 110, wood: 180, glass: 230, plastic: 15 };
// What is heard when something is hit or falls, by what it is made of (`of` in src/world/give.js): recordings, and how loud each of them is
const MADE = {
  pole: { pole: 1, sheet: 0.35 },
  sheet: { sheet: 1 },
  glass: { glass: 1, sheet: 0.5 },
  wood: { wood: 1 },
  plastic: { plastic: 1 },
  bike: { bike: 1, sheet: 0.3 },
  car: { car: 1 },
  big: { car: 1, sheet: 0.5 },
  wall: { car: 1.1 },
};
export class Clatter {
  constructor(c, out, sounds) {
    Object.assign(this, { c, out, sounds });
    this.last = new Map(); // material -> { n: which recording, t: when }
    this.now = [];
    this.ready = fetch(sounds.file)
      .then((r) => {
        if (!r.ok) throw new Error(sounds.file);
        return r.arrayBuffer();
      })
      .then((b) => c.decodeAudioData(b))
      .then((b) => {
        this.late = late(b);
        this.buffer = b;
        this._drag();
      })
      .catch(() => null);
  }
  // of: what it is made of. v: how hard, in metres per second. kg: its weight. far: metres. side: -1 left to 1 right. falls: it hits the ground, not the car
  hit(of, v, { kg, far = 0, side = 0, falls = false } = {}) {
    if (!this.buffer) return 0;
    const loud = (LOUD * Math.min(1, 0.08 + v / 20)) / (1 + far * 0.09);
    let n = 0;
    for (const [what, k] of Object.entries(MADE[of] ?? {})) {
      const name = falls && what === 'pole' ? 'fall' : what,
        big = Math.min(1.3, Math.max(0.8, ((kg ?? WEIGHT[what]) / WEIGHT[what]) ** 0.15));
      n += this._play(name, loud * k * big * (falls ? 0.85 : 1), (0.94 + Math.random() * 0.12) / big, far, side, v);
    }
    return n;
  }
  _play(name, gain, rate, far, side, v) {
    const l = this.sounds[name],
      t = this.c.currentTime,
      was = this.last.get(name);
    if (!l || gain < 0.02 || (was && t - was.t < AGAIN)) return 0;
    this.now = this.now.filter((end) => end > t);
    if (this.now.length >= MOST) return 0;
    let n = Math.floor(Math.random() * l.length);
    if (was && l.length > 1 && n === was.n) n = (n + 1) % l.length;
    this.last.set(name, { n, t });
    const [at, long] = l[n],
      s = this.c.createBufferSource(),
      air = this.c.createBiquadFilter(),
      g = this.c.createGain(),
      pan = this.c.createStereoPanner();
    s.buffer = this.buffer;
    s.playbackRate.value = rate;
    air.type = 'lowpass';
    air.frequency.value = (1800 + 9000 * Math.min(1, v / 12)) / (1 + far * 0.04);
    g.gain.value = gain;
    pan.pan.value = side * 0.7;
    s.connect(air);
    air.connect(g);
    g.connect(pan);
    pan.connect(this.out);
    s.start(t, at + this.late, long);
    this.now.push(t + long / rate);
    return 1;
  }
  // The scraping runs all the time and is silent until something scrapes
  _drag() {
    const [at, long] = this.sounds.scrape[0],
      s = this.c.createBufferSource(),
      g = this.c.createGain();
    s.buffer = this.buffer;
    s.loop = true;
    s.loopStart = at + this.late;
    s.loopEnd = at + this.late + long;
    g.gain.value = 0;
    s.connect(g);
    g.connect(this.out);
    s.start(this.c.currentTime, s.loopStart);
    this.drag = { s, g: g.gain };
  }
  // Every frame. v: how fast the car slides along something, 0 when it touches nothing
  scrape(v) {
    if (!this.drag) return;
    const t = this.c.currentTime;
    this.drag.g.setTargetAtTime(v > 0 ? Math.min(0.8, v * 0.04) : 0, t, v > 0 ? 0.02 : 0.07);
    if (v > 0) this.drag.s.playbackRate.setTargetAtTime(0.7 + Math.min(v, 40) * 0.012, t, 0.05);
  }
}
