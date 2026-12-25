// Horns, all from recordings (HORNS in voices.js, cut by tools/sound/build.mjs): the player's own, for as long as the button is held, and those of the traffic, Pune's other language.
import { late } from './roar.js';
const LEAST = 0.11, // a tap is still a honk
  END = 0.016; // a horn stops within a few hundredths of a second
// What the traffic honks with, and in which rhythm: [sounds, seconds of each honk, seconds between them]
const TALK = {
  bike: { with: ['scooter', 'scooter', 'beep'], as: [[0.12], [0.1, 0.08, 0.1], [0.24], [0.1, 0.07, 0.1, 0.07, 0.1]] },
  auto: { with: ['beep', 'scooter'], as: [[0.11, 0.1, 0.11], [0.11, 0.1, 0.11, 0.1, 0.11], [0.2]] },
  car: { with: ['small', 'small', 'saloon'], as: [[0.32], [0.13, 0.1, 0.3], [0.16, 0.12, 0.16], [0.55]] },
  big: { with: ['bus', 'truck'], as: [[0.75], [0.3, 0.12, 0.7], [1.1]] },
};
const kindOf = (k) => (/bus|truck/.test(k) ? 'big' : /_r$/.test(k) ? 'bike' : k === 'auto' ? 'auto' : 'car');
// How one vehicle honks: always with the same horn, a little higher or lower than the next one. who: its number. r: 0 to 1, by chance
export function manner(kind, who, r) {
  const t = TALK[kindOf(kind)],
    own = (n) => (((who + 1) * n) % 1 + 1) % 1; // prettier-ignore
  return {
    id: kind === 'bus' ? 'bus' : kind === 'truck' ? 'truck' : t.with[Math.floor(own(0.618034) * t.with.length)],
    rate: 0.93 + 0.15 * own(0.754878),
    beats: t.as[Math.floor(r * t.as.length)],
  };
}
export class Horn {
  // own: where the sounds of the player's car go. street: where all others go
  constructor(c, own, street, sounds) {
    Object.assign(this, { c, street, sounds });
    // the houses on both sides answer, a little later and duller
    const near = c.createDelay(0.5),
      far = c.createDelay(0.5),
      dull = c.createBiquadFilter(),
      a = c.createGain(),
      b = c.createGain();
    near.delayTime.value = 0.055;
    far.delayTime.value = 0.13;
    dull.type = 'lowpass';
    dull.frequency.value = 1300;
    a.gain.value = 0.1;
    b.gain.value = 0.06;
    this.bus = c.createGain();
    this.bus.connect(own);
    this.bus.connect(dull);
    dull.connect(near);
    dull.connect(far);
    near.connect(a);
    far.connect(b);
    a.connect(own);
    b.connect(own);
    this.ready = fetch(sounds.file)
      .then((r) => {
        if (!r.ok) throw new Error(sounds.file);
        return r.arrayBuffer();
      })
      .then((b) => c.decodeAudioData(b))
      .then((b) => {
        this.late = late(b);
        this.buffer = b;
      })
      .catch(() => null);
  }
  // Presses the horn `id` at time t. Returns how to let it go
  press(id, t, { rate = 1, gain = 1, out }) {
    const [at, long, loop, speed, loud] = this.sounds[id],
      s = this.c.createBufferSource(),
      g = this.c.createGain(),
      from = at + this.late;
    s.buffer = this.buffer;
    s.playbackRate.value = speed * rate;
    if (loop) {
      s.loop = true;
      s.loopStart = from + loop;
      s.loopEnd = from + long;
    }
    g.gain.value = loud * gain;
    s.connect(g);
    g.connect(out);
    if (loop) s.start(t, from);
    else s.start(t, from, long);
    return (end) => {
      g.gain.setTargetAtTime(0, end, END);
      s.stop(end + END * 8);
    };
  }
  // Every frame. on: the button is held. id: the car
  set(on, id) {
    if (!this.buffer) return;
    const t = this.c.currentTime;
    if (this.now && (!on || this.now.id !== id)) {
      this.now.end(Math.max(t, this.now.from + LEAST));
      this.now = null;
    }
    if (!on || this.now) return;
    this.now = { id, from: t, end: this.press(this.sounds[id] ? id : 'small', t, { gain: 1.15, out: this.bus }) };
  }
  // Somebody else honks. far: metres. side: -1 left to 1 right. v: how loud, 0 to 1. as: a rhythm of its own
  honk(kind, v, { who = 0, far = 0, side = 0, as } = {}) {
    if (!this.buffer) return;
    const c = this.c,
      { id, rate, beats } = manner(kind, who, as ? 0 : Math.random()),
      air = c.createBiquadFilter(),
      pan = c.createStereoPanner();
    // the air and the vehicles in between take the edge off
    air.type = 'lowpass';
    air.frequency.value = 1500 + 7500 * Math.exp(-far / 18);
    pan.pan.value = side * 0.7;
    air.connect(pan);
    pan.connect(this.street);
    let t = c.currentTime + 0.01;
    (as ?? beats).forEach((long, i) => {
      if (i % 2 === 0) this.press(id, t, { rate, gain: v, out: air })(t + long);
      t += long;
    });
  }
}
