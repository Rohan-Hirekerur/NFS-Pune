// Keeps a warm device at 60 pictures a second: fewer pixels when it falls behind, in small steps, and more again once it has cooled down.
const WINDOW = 180, LATE = 1 / 48; // pictures looked at together (3 s), and when one of them counts as late
export class Steady {
  // steps: how many pixels to draw along each side, from the best downwards
  constructor(steps) { this.steps = steps; this.at = 0; this.n = this.late = this.good = 0; this.wait = 8; this.trying = false; }
  // For every picture while driving, with the time it took. Returns the new step when it should change, and 'stuck' when there is nothing left to give up.
  drove(dt) {
    if (dt > LATE) this.late++; if (++this.n < WINDOW) return null; const late = this.late; this.n = this.late = 0;
    if (late > 70) { if (this.trying) this.wait = Math.min(100, this.wait * 2); /* too early: leave it longer next time */ this.trying = false; this.good = 0; if (this.at === this.steps.length - 1) return 'stuck'; this.at = Math.min(this.steps.length - 1, this.at + (late > 130 ? 2 : 1)); return this.steps[this.at]; }
    this.good = late < 6 ? this.good + 1 : 0; if (this.good > 8) this.trying = false; return null;
  }
  // While the car stands or a menu is open, where the short hitch of a change goes unnoticed
  rest() { if (!this.at || this.good < this.wait) return null; this.good = 0; this.trying = true; return this.steps[--this.at]; }
}
