// The headlamp flasher of the player's car, the "dipper" as everybody calls it. Only what the button means: main.js lets the lamps shine, city.js lets the others answer.
// A short press flashes full beam, and a long one switches it on for good, or off again. The lamps change as the finger lands: waiting to see which of the two it will be would feel like a bad contact.
export const LONG = 0.45, // seconds until a press is a long one
  FLASH = 0.15, // a flash is never shorter
  DARK = 0.09; // between two flashes of one press
export class Dipper {
  constructor() {
    this.off();
  }
  off() {
    this.on = false; // full beam stays on
    this.down = false;
    this.t = 1e9; // since the button was pressed, or since it was let go
    this.more = 0; // flashes that still follow by themselves
    this.kept = false; // this press was a long one and has done its work
    this.began = this.turned = false;
  }
  // down: the button is held. times: how often this car flashes for a short press. Returns whether full beam shines now.
  // began: a press begins in this step, which is what others see. turned: the switch has just been thrown
  update(dt, down, times = 1) {
    this.began = this.turned = false;
    this.t += dt;
    if (down && !this.down) {
      this.t = 0;
      this.more = 0;
      this.kept = false;
      this.began = true;
    } else if (!down && this.down && !this.kept) {
      this.t = Math.min(this.t - FLASH, 0); // what is still missing of the first flash
      this.more = times - 1;
    }
    this.down = down;
    if (this.kept) return this.on;
    if (down) {
      if (this.t < LONG) return !this.on;
      this.on = !this.on;
      this.kept = this.turned = true;
      return this.on;
    }
    if (this.t < 0) return !this.on;
    const n = Math.floor(this.t / (DARK + FLASH));
    return n < this.more && this.t - n * (DARK + FLASH) >= DARK ? !this.on : this.on;
  }
}
