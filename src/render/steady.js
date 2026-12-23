// Keeps a warm device at 60 pictures a second: fewer pixels when it falls behind, in small steps, and more again once it has cooled down.
const WINDOW = 2.995,
  LATE = 1 / 48; // seconds looked at together, and when a picture counts as late
export class Steady {
  // steps: how many pixels to draw along each side, from the best downwards
  constructor(steps) {
    this.steps = steps;
    this.at = 0;
    this.n = this.time = this.late = this.good = 0;
    this.wait = 8;
    this.trying = false;
  }
  // For every picture while driving, with the time it took. Returns the new step when it should change, and 'stuck' when there is nothing left to give up.
  drove(dt) {
    this.n++;
    this.time += dt;
    if (dt > LATE) this.late++;
    if (this.time < WINDOW) return null;
    const late = this.late / this.n,
      each = this.time / this.n;
    this.n = this.time = this.late = 0;
    if (late > 0.39) {
      if (this.trying) this.wait = Math.min(100, this.wait * 2);
      /* too early: leave it longer next time */ this.trying = false;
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
    this.good = late < 0.033 ? this.good + 1 : 0;
    if (this.good > 8) this.trying = false;
    return null;
  }
  // While the car stands or a menu is open, where the short hitch of a change goes unnoticed
  rest() {
    if (!this.at || this.good < this.wait) return null;
    this.good = 0;
    this.trying = true;
    return this.steps[--this.at];
  }
}
