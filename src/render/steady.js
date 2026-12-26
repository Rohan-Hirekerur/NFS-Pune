// Keeps a warm device at 60 pictures a second: fewer pixels when it falls behind, in small steps, and more again once it has cooled down.
const WINDOW = 2.995,
  LATE = 1 / 48, // seconds looked at together, and when a picture counts as late
  PROOF = 0.995, // the first look after a step up on the move is shorter
  LONG = 20, // so many good looks one after the other, a minute, before a step up on the move, and so long it is on trial
  MOST = 100;
export class Steady {
  // steps: how many pixels to draw along each side, from the best downwards
  constructor(steps) {
    this.steps = steps;
    this.at = 0;
    this.n = this.time = this.late = this.good = 0;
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
    this.n++;
    this.time += dt;
    if (dt > LATE) this.late++;
    if (this.time < (this.fresh ? PROOF : WINDOW)) return null;
    const late = this.late / this.n,
      each = this.time / this.n;
    this.n = this.time = this.late = 0;
    if (late > (this.strict ? 0.12 : 0.39)) {
      if (this.trying) {
        // too early: leave it longer next time
        this.wait = Math.min(MOST, this.wait * 2);
        this.climb = Math.min(MOST, this.climb * 2);
      }
      this.trying = 0;
      this.strict = this.fresh = false;
      this.good = 0;
      if (this.at === this.steps.length - 1) return 'stuck';
      const down = this.at + (late > 0.72 ? 2 : 1),
        fit =
          each > 1 / 25
            ? this.steps.findIndex((s) => s <= this.steps[this.at] * Math.sqrt(1 / 55 / each))
            : 0; /* far too slow: go straight to what it can manage */
      this.at = Math.min(this.steps.length - 1, fit < 0 ? this.steps.length : Math.max(down, fit));
      return this.steps[this.at];
    }
    this.fresh = false;
    if (this.trying && !--this.trying) this.strict = false;
    this.good = late < 0.033 ? this.good + 1 : 0;
    if (!this.at || this.good < this.climb) return null;
    this.strict = this.fresh = true;
    return this.up(LONG);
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
