// All sounds of the game. The car is made of recordings: the engine in roar.js, the tyres in squeal.js, the horns, also those of the traffic, in horn.js, crashes in clatter.js. The music is in music.js; nitrous, wind, kerbs, the low thump of a crash and beeps are computed here.
// Pulling in a gear must not hiss, as the player asked: only nitrous does, and the turbo for half a second when it lets go of its air.
import { Music } from './music.js';
import { Roar, REDLINE } from './roar.js';
import { Squeal } from './squeal.js';
import { Horn } from './horn.js';
import { Clatter } from './clatter.js';
import { VOICES, TYRES, HORNS, CRASH } from './voices.js';
const CAR = 0.62, // engine and tyres next to everything else
  DULL = -11; // dB, what the windows take from the high notes
export class Audio {
  constructor() {
    this.music = new Music();
    this.ctx = null;
    this.muted = false;
    this.loud = 0.55;
    this.own = 1;
    this.indoors = false;
  }
  // 0 to 1, as chosen in the settings. Ears hear steps of volume as equal when the signal grows with the square.
  // car: the player's own car next to everything else; 0.8 is the balance it was mixed for
  volume(v, car = 0.8) {
    this.loud = 0.86 * v * v;
    this.own = (car / 0.8) ** 2;
    if (!this.out) return;
    this.out.gain.setTargetAtTime(this.loud, this.ctx.currentTime, 0.03);
    this.mine.gain.setTargetAtTime(this.own, this.ctx.currentTime, 0.03);
  }
  // c: another place to play into, for measuring
  start(c = this.ctx ?? new AudioContext()) {
    if (this.ctx) {
      this.wake();
      return;
    }
    this.ctx = c;
    const out = (this.out = c.createGain()),
      comp = c.createDynamicsCompressor();
    out.gain.value = this.loud;
    // only the loudest moments are held down, or a screeching tyre would push the engine away
    comp.threshold.value = -13;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    // From the driver's seat the street is behind glass (inside). The music has a way of its own, it plays in the car
    const glass = (this.glass = c.createBiquadFilter());
    glass.type = 'highshelf';
    glass.frequency.value = 1700;
    glass.gain.value = this.indoors ? DULL : 0;
    out.connect(glass);
    glass.connect(comp);
    comp.connect(c.destination);
    // everything that the player's own car does
    const mine = (this.mine = c.createGain());
    mine.gain.value = this.own;
    mine.connect(out);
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
      g.connect(mine);
      s.start();
      return { b, g };
    };
    this.music.start(c);
    this.squeal = new Squeal(c, mine, TYRES);
    this.roar = new Roar(c, mine, VOICES, buf, () => this.squeal.pops);
    this.roar.car(this.car);
    this.hooter = new Horn(c, mine, out, HORNS);
    this.clatter = new Clatter(c, out, CRASH);
    this.scrub = noise('bandpass', 950, 1.2);
    this.wind = noise('lowpass', 500, 0.5);
    this.nos = noise('highpass', 2600, 0.8);
  }
  // on: the ears are in the car
  inside(on) {
    if (on === this.indoors) return;
    this.indoors = on;
    this.glass?.gain.setTargetAtTime(on ? DULL : 0, this.ctx.currentTime, 0.08);
  }
  // A page may only make sound after the player has pressed something. Tries again when an earlier try came too soon.
  wake() {
    if (this.ctx?.state === 'suspended' && !this.left) this.ctx.resume();
  }
  // The player has left the game: silent, whatever is tapped, until they come back
  leave(on) {
    this.left = on;
    this.hide(on);
  }
  // No music from a game that nobody sees
  hide(on) {
    if (on) this.ctx?.suspend();
    else this.wake();
  }
  // p: the car (physics.js). foot: how far the accelerator is pressed
  update(p, on, foot = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      s = (a, v, k = 0.05) => a.setTargetAtTime(v, t, k),
      m = this.muted || !on ? 0 : 1,
      sp = p.speed,
      [front, rear] = p.skid;
    this.demo = null;
    this.voice(p.k.id);
    this.roar.update({ rpm: p.rpm, throttle: foot, gear: p.gear, slide: Math.max(rear, p.wheelspin) }, m * CAR);
    // a start with the foot down chirps in the arcade mode, even when the wheels hold
    const start = p.mode === 'arcade' && foot > 0.9 && p.gear === 1 && p.vf > 0.2 ? 0.34 * Math.max(0, 1 - sp / 8) : 0,
      spin = Math.max(start, p.wheelspin);
    this.squeal.update({ front, rear, spin, v: sp, slip: Math.abs(p.driftAngle) }, m * CAR);
    this.clatter.scrape(m && p.rub > 3 ? p.rub : 0);
    // wet tyres rush long before they howl
    s(this.scrub.g.gain, m * Math.min(0.09, Math.max(front, rear) * 0.2) * Math.min(1, sp / 8));
    s(this.scrub.b.frequency, 620 + Math.min(sp, 40) * 9);
    s(this.wind.g.gain, m * Math.min(0.24, (sp / 80) ** 2 * 0.4));
    s(this.nos.g.gain, m * (p.boosting ? 0.17 : 0), 0.08);
  }
  // Which car is heard, by its id. May be called before there is any sound.
  voice(id) {
    this.car = id;
    return this.roar?.car(id);
  }
  // In the garage: two stabs at the accelerator, and it dies down again
  show(id) {
    if (!this.ctx) return;
    this.demo = null;
    Promise.resolve(this.voice(id)).then(() => {
      if (this.car === id) this.demo = { from: this.ctx.currentTime + 0.05, rpm: 950, was: this.ctx.currentTime };
    });
  }
  // While its volume is being set. Pressing again does not start it over.
  sample(id) {
    if (!this.demo || this.ctx.currentTime - this.demo.from > 2) this.show(id);
  }
  // Every frame while nobody drives
  parade() {
    const d = this.demo;
    if (!d) return;
    const now = this.ctx.currentTime,
      t = now - d.from,
      foot = (t > 0.35 && t < 0.62) || (t > 1.1 && t < 1.95) ? 1 : 0,
      loud = Math.min(1, Math.max(0, t / 0.12)) * Math.min(1, Math.max(0, (4.6 - t) / 1.2));
    const red = VOICES[this.car].red ?? REDLINE;
    d.rpm += ((foot ? red * 1.21 : 950) - d.rpm) * (1 - Math.exp(-(now - d.was) * (foot ? 2.6 : 1.7)));
    d.rpm = Math.min(d.rpm, red + 50);
    d.was = now;
    this.roar.update({ rpm: d.rpm, throttle: foot, gear: 1 }, this.muted ? 0 : loud * CAR);
    if (t > 4.8) this.demo = null;
  }
  // Leaving the garage in the middle of it
  hush() {
    if (!this.demo) return;
    this.demo = null;
    this.roar.update({ rpm: 950, throttle: 0, gear: 1 }, 0);
  }
  // Something is hit, or falls over. of: what it is made of, v: how hard, in m/s, at: { kg, far, side, falls } as in clatter.js
  crash(of, v, at) {
    if (this.ctx && !this.muted) this.clatter.hit(of, v, at);
  }
  // What goes through the car when it hits something. v: how much speed it cost, in m/s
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
    g.gain.setValueAtTime(Math.min(0.8, 0.05 + v * 0.07), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    s.connect(b);
    b.connect(g);
    g.connect(this.mine);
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
    g.connect(this.mine);
    o.start(t);
    o.stop(t + 0.17);
  }
  // The player's own horn, for as long as the button is held
  horn(on, id) {
    this.hooter?.set(on && !this.muted, id);
  }
  // Somebody in the traffic honks, v: how loud, at: { who, far, side } as in horn.js
  honk(kind, v, at) {
    if (this.ctx && !this.muted && v > 0.02) this.hooter.honk(kind, Math.min(0.75, v), at);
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
