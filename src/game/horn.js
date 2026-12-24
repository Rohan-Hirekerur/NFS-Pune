// The horn of the player's car, for as long as the button is held. Computed: a disc horn is a steel plate that a magnet strikes a few hundred times a second,
// so it is a row of overtones that hardly get weaker up to where the plate itself rings, and cars carry two or three of them, tuned apart.
export const HORNS = {
  // notes in Hz, where the plate rings, how loud (measured with tools/sound/listen.mjs, scene horn: the three are 2 to 3 dB above their engine under power), and how rough (0 clean, 1 hoarse)
  concept: { notes: [415, 523], ring: 2700, gain: 0.31, rough: 0.1 },
  retro: { notes: [349, 440], ring: 2100, gain: 0.225, rough: 0.25 },
  // three of them, lower, louder and hoarse: it wants to get past
  maval: { notes: [277, 349, 440], ring: 2350, gain: 0.235, rough: 0.6 },
};
const LEAST = 0.11, // a tap is still a honk
  TONES = 26;
// The strength of every overtone of one note
export const overtones = (f, ring) =>
  Array.from({ length: TONES }, (_, i) => {
    const n = i + 1,
      r = (n * f) / ring;
    return (n ** -0.55 * (0.35 + 1.5 * Math.exp(-(((r - 1) / 0.42) ** 2)))) / (1 + (r / 2.1) ** 6);
  });
export class Horn {
  // out: where the sounds of the player's own car go
  constructor(c, out) {
    this.c = c;
    this.waves = {};
    // the houses on both sides answer, a little later and duller
    const near = c.createDelay(0.5),
      far = c.createDelay(0.5),
      dull = c.createBiquadFilter(),
      a = c.createGain(),
      b = c.createGain();
    near.delayTime.value = 0.07;
    far.delayTime.value = 0.19;
    dull.type = 'lowpass';
    dull.frequency.value = 1500;
    a.gain.value = 0.2;
    b.gain.value = 0.11;
    this.bus = c.createGain();
    this.bus.connect(out);
    this.bus.connect(dull);
    dull.connect(near).connect(a).connect(out);
    dull.connect(far).connect(b).connect(out);
  }
  wave(id) {
    return (this.waves[id] ??= HORNS[id].notes.map((f) => {
      const a = overtones(f, HORNS[id].ring),
        re = new Float32Array(TONES + 1),
        im = new Float32Array(TONES + 1);
      // all struck at once, but not quite: without this it is one sharp click after the other
      a.forEach((v, i) => {
        re[i + 1] = v * Math.cos(i * i * 0.37);
        im[i + 1] = v * Math.sin(i * i * 0.37);
      });
      return this.c.createPeriodicWave(re, im);
    }));
  }
  // Every frame. on: the button is held. id: the car
  set(on, id) {
    const t = this.c.currentTime;
    if (this.now && (!on || this.now.id !== id)) {
      const { g, all, from } = this.now,
        end = Math.max(t, from + LEAST);
      g.gain.setTargetAtTime(0, end, 0.014);
      for (const o of all) {
        o.detune.setTargetAtTime(-70, end, 0.03); // the plates run down
        o.stop(end + 0.12);
      }
      this.now = null;
    }
    if (!on || this.now) return;
    const h = HORNS[id] ?? HORNS.concept,
      g = this.c.createGain(),
      all = [];
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(h.gain, t, 0.007);
    g.connect(this.bus);
    this.wave(HORNS[id] ? id : 'concept').forEach((w, i) => {
      // the rough ones are two that do not quite agree
      for (const side of h.rough > 0.2 ? [-1, 1] : [0]) {
        const o = this.c.createOscillator();
        o.setPeriodicWave(w);
        o.frequency.value = h.notes[i];
        o.detune.setValueAtTime(-120, t);
        o.detune.setTargetAtTime(side * h.rough * (9 + i * 4), t, 0.012);
        o.connect(g);
        o.start(t);
        all.push(o);
      }
    });
    this.now = { id, g, all, from: t };
  }
}
