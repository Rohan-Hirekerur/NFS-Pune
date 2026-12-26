// Keeps a warm device at 60 pictures a second: fewer pixels when it falls behind, in small steps, and more again once it has cooled down.
// A device that is far from 60 gets 30 instead, evenly, and all its pixels. Before that, a tablet went down to 62 % of the size at once, was still at 36 to 43, and one picture
// stood four times as long as the next (#95).
const WINDOW = 2.995,
  LATE = 0.8, // seconds looked at together, and when a picture counts as late: from 48 a second downwards, or 24
  FAR = 1 / 40, // seconds for a picture from which on 60 is out of reach
  AGAIN = 100, // so many good looks at 30, five minutes, before 60 is tried once more
  PROOF = 0.995, // the first look after a step up on the move is shorter
  SOON = 3, // so many good looks before a step up at 30, where a picture that comes late is hardly noticed
  LONG = 20, // so many good looks one after the other, a minute, before a step up on the move, and so long it is on trial
  MOST = 100;
export class Steady {
  // steps: how many pixels to draw along each side, from the best downwards
  constructor(steps) {
    this.steps = steps;
    this.at = 0;
    this.goal = 60; // pictures a second, 60 or 30
    this.doubt = false; // the last look was far from 60
    this.again = AGAIN;
    this.times = [];
    this.time = this.late = this.good = 0;
    this.wait = 8;
    this.trying = 0; // for how many more looks a step down means that the last one up came too early
    this.climb = LONG;
    this.strict = false; // on trial after a step up on the move: that must not cost a single picture
    this.fresh = false; // its first look
  }
  // For every picture while driving, with the time it took. Returns the new step when it should change, and 'stuck' when there is nothing left to give up.
  // More pixels come back on the move as well (#76), but only after a long good stretch. When they do not hold for a minute, the next try waits twice as long, up to five
  // minutes, so it does not swing up and down.
  drove(dt) {
    this.times.push(dt);
    this.time += dt;
    if (dt > 1 / (this.goal * LATE)) this.late++;
    if (this.time < (this.fresh ? PROOF : WINDOW)) return null;
    // the picture in the middle, not the average: a few long ones, while streets arrive, say nothing about how fast the device is
    const late = this.late / this.times.length,
      each = this.times.sort((a, b) => a - b)[this.times.length >> 1];
    this.times = [];
    this.time = this.late = 0;
    const half = this.goal === 30;
    // What changes a lot needs two looks in a row, because streets that arrive can hold a fast device up for a moment too
    if (!half) {
      const far = late > 0.72 && each > FAR,
        tried = this.strict && !this.at && this.again > AGAIN && late > 0.12;
      if (tried || (far && this.doubt)) return this.slower();
      this.doubt = far;
      if (far) return null;
    } else if (!this.strict) {
      const bad = late > 0.12 && !this.doubt;
      this.doubt = bad;
      if (bad) return null;
    }
    if (late > (this.strict || half ? 0.12 : 0.39)) {
      if (this.trying) {
        // too early: leave it longer next time
        this.wait = Math.min(MOST, this.wait * 2);
        this.climb = Math.min(MOST, this.climb * 2);
      }
      this.trying = 0;
      this.strict = this.fresh = false;
      this.good = 0;
      if (this.at === this.steps.length - 1) return 'stuck';
      this.at = Math.min(this.steps.length - 1, Math.max(this.at + (late > 0.72 ? 2 : 1), this.fit(each)));
      return this.steps[this.at];
    }
    this.fresh = false;
    if (this.trying && !--this.trying) this.strict = false;
    this.good = late < 0.033 ? this.good + 1 : 0;
    if (half && !this.at && this.good >= this.again) {
      // perhaps it was only hot: one short look at 60
      this.goal = 60;
      this.climb = LONG;
      this.again *= 2;
      this.good = 0;
      this.strict = this.fresh = true;
      this.trying = LONG;
      return null;
    }
    if (!this.at || this.good < this.climb) return null;
    this.strict = this.fresh = true;
    return this.up(LONG);
  }
  // The step to go to straight away when a picture takes so long that small steps would lead nowhere, otherwise 0
  fit(each) {
    if (each < (this.goal === 30 ? 1 / 20 : 1 / 25)) return 0;
    const k = this.steps.findIndex((s) => s <= this.steps[this.at] * Math.sqrt(0.92 / this.goal / each));
    return k < 0 ? this.steps.length - 1 : k;
  }
  // 30 a second, and the whole picture again
  slower() {
    this.goal = 30;
    this.good = this.trying = this.at = 0;
    this.climb = SOON;
    this.doubt = this.strict = this.fresh = false;
    return this.steps[0];
  }
  // While the car stands or a menu is open, where the short hitch of a change goes unnoticed
  rest() {
    if (!this.at || this.good < this.wait) return null;
    this.strict = false;
    return this.up(8);
  }
  up(looks) {
    this.good = 0;
    this.trying = looks;
    return this.steps[--this.at];
  }
}
