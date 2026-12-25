// When nobody plays: slow shots of the car where it stands, one after the other, while the city goes on around it (user, 24 Dec 2026).
// Any key, touch or button ends them, and that first press does nothing else. After some minutes the picture stands still, so that a phone can cool down.
import { $, both } from './dom.js';
export const WAIT = 30, // seconds without any input until they begin
  STILL = 300, // seconds of shots until the picture stands still
  DIP = 0.28; // the picture is dark for as long as this around a cut
const mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => mix(t, t * t * (3 - 2 * t), 0.6),
  turn = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
// Every shot: how long it is, whether it needs free sky above it, and where the camera is at the time t from 0 to 1. Metres in the frame of the car: x ahead, y above the road, z to its right.
// c: { L, W, H, wheel: [x, y, z] of the front right one }. Gives [x, y, z of the camera, x, y, z it looks at, angle of view]. The other side of the car is the same with z turned round
export const SHOTS = [
  // low along the side, from the back to the front
  { name: 'side', time: 9, at: (t, c) => [mix(-c.L * 0.75, c.L * 0.7, t), 0.42, c.W / 2 + 1.9, mix(-0.9, 1.1, t), c.H * 0.42, 0, 50] }, // prettier-ignore
  // a front wheel, with the street in the paint above it
  { name: 'wheel', time: 8, at: (t, c) => [c.wheel[0] + mix(1.25, 0.1, t), 0.34, c.wheel[2] + mix(0.95, 1.3, t), c.wheel[0] - 0.1, c.wheel[1] + 0.16, c.wheel[2], 42] }, // prettier-ignore
  // into its headlamps, across the road. Closer, and their glare is all there is to see
  { name: 'front', time: 9, at: (t, c) => [c.L / 2 + 5.4, mix(0.4, 0.62, t), mix(-3.4, 0.9, t), 0.6, c.H * 0.45, 0, 36] }, // prettier-ignore
  // its tail lamps on the wet road
  { name: 'tail', time: 9, at: (t, c) => [...one(c.L / 2 + 3.1, mix(2.62, 3.3, t), 0.38), -0.8, c.H * 0.4, 0, 44] },
  // once round a corner of the car, at the height of the eyes
  { name: 'round', time: 11, at: (t, c) => [...one(c.L / 2 + 3.3, mix(0.35, 1.35, t), mix(1.75, 1.35, t)), 0.1, c.H * 0.42, 0, 42] }, // prettier-ignore
  // up from behind until the street lies below
  { name: 'high', time: 10, sky: true, at: (t, c) => [...one(c.L / 2 + mix(3.4, 4.6, t), mix(2.5, 2.05, t), mix(1.3, 5.2, t)), 0, c.H * 0.35, 0, 48] }, // prettier-ignore
  // from the tail along the flank, close to the paint, with the street ahead
  { name: 'paint', time: 8, at: (t, c) => [-c.L / 2 - mix(0.3, 0.55, t), c.H * 0.58, c.W / 2 + mix(0.95, 0.6, t), c.L * 0.36, c.H * 0.54, c.W * 0.4, 46] }, // prettier-ignore
  // from far down the street through a long lens: traffic passes in between
  {
    name: 'far',
    time: 10,
    far: true,
    at: (t, c) => [17, 1.15, mix(2.7, 1.7, t), 0, c.H * 0.45, mix(-0.5, 0.2, t), 17],
  },
];
function one(r, a, y) {
  const [x, z] = turn(r, a);
  return [x, y, z];
}
// The point of a shot in the city. car: { x, z, h }, side: 1 or -1. Heights stay above the road
export const placed = ([x, y, z, lx, ly, lz, fov], { x: X, z: Z, h }, side) => {
  const c = Math.cos(h),
    s = Math.sin(h);
  z *= side;
  lz *= side;
  return { x: X + c * x - s * z, y, z: Z + s * x + c * z, lx: X + c * lx - s * lz, ly, lz: Z + s * lx + c * lz, fov };
};
export class Idle {
  // open(x, z, high): the camera may stand there, high: up where the trees have their crowns. sight(x, z): one can look through there. where(): the street, as { mr, en }
  // changed(state): '' the ordinary view, 'shots' or 'still'
  constructor({ open, sight, where, changed = () => {}, wait = WAIT, random = Math.random }) {
    Object.assign(this, { open, sight, where, changed, wait, random });
    this.state = '';
    this.quiet = 0; // seconds since somebody did something
    this.run = 0; // seconds of shots
    this.bag = [];
    this.shot = null;
    this.rest = 0;
    this.eaten = new Set(); // keys and fingers that ended the shots: whatever else comes from them means nothing
    this.el = globalThis.document ? $('<p class="here" hidden></p>') : null;
  }
  get on() {
    return this.state !== '';
  }
  // Somebody did something. True when that ended the shots
  touch() {
    this.quiet = 0;
    if (!this.on) return false;
    this.stop();
    return true;
  }
  stop() {
    this.quiet = this.run = 0;
    this.shot = null;
    if (this.on) this.turnTo('');
  }
  turnTo(state) {
    this.state = state;
    if (this.el) {
      this.el.hidden = !state;
      if (state === 'shots') this.el.innerHTML = both(this.where());
      document.body.classList.toggle('idling', !!state);
    }
    this.changed(state);
  }
  // Listens before everybody else, so it has to be made before the menus and the controls
  listen(target = globalThis) {
    const stop = (e) => {
        e.stopImmediatePropagation();
        if (e.cancelable) e.preventDefault();
      },
      on = (n, f) => target.addEventListener(n, f, { capture: true, passive: false }),
      begins = (id) => (e) => {
        if (this.eaten.has(id(e))) return stop(e); // a key that is held repeats itself
        if (!this.touch()) return;
        this.eaten.add(id(e));
        stop(e);
      };
    on('keydown', begins((e) => e.code)); // prettier-ignore
    on('keyup', (e) => this.eaten.delete(e.code) && stop(e));
    on('pointerdown', begins((e) => e.pointerId)); // prettier-ignore
    for (const n of ['pointerup', 'pointercancel'])
      on(n, (e) => {
        if (!this.eaten.delete(e.pointerId)) return;
        stop(e);
        this.click = e.timeStamp; // the click that follows belongs to it
      });
    on('click', (e) => e.timeStamp - (this.click ?? -1e9) < 60 && stop(e));
    on('wheel', () => this.touch());
    // a mouse that is moved, not one that trembles
    on('pointermove', (e) => {
      if (this.eaten.has(e.pointerId)) return stop(e);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.touch();
    });
  }
  // may: the car stands and nobody presses anything. Gives where the camera is, or null for the ordinary view
  update(dt, may, car) {
    if (!may) {
      this.stop();
      return null;
    }
    this.quiet += dt;
    if (!this.on) {
      if (this.quiet < this.wait || !this.next(car)) return null;
      this.turnTo('shots');
    }
    this.run += dt;
    this.t += dt;
    if (this.state === 'shots' && this.run > STILL && this.t > 1 && this.t < this.shot.time - 1) this.turnTo('still');
    // the next one, also when a bus stops where the camera is
    const now = this.look(car);
    if (this.t >= this.shot.time || !this.open(now.x, now.z, this.shot.sky)) {
      if (!this.next(car)) {
        this.stop();
        return null;
      }
      return this.look(car);
    }
    return now;
  }
  look(car) {
    const { shot, t } = this,
      p = placed(shot.at(ease(Math.min(1, t / shot.time)), car), car, this.side);
    p.light = Math.min(1, t / DIP, (shot.time - t) / DIP);
    return p;
  }
  // Every shot once in another order, then again. One that has a wall or a tree in its way is left out
  next(car) {
    for (let tries = 0; tries < SHOTS.length * 2; tries++) {
      if (!this.bag.length) {
        this.bag = [...SHOTS];
        if (this.shot && this.bag.length > 1) this.bag = this.bag.filter((s) => s !== this.shot);
      }
      const [shot] = this.bag.splice(Math.floor(this.random() * this.bag.length), 1),
        first = this.random() < 0.5 ? 1 : -1;
      for (const side of [first, -first])
        if (this.free(shot, car, side)) {
          Object.assign(this, { shot, side, t: 0 });
          return true;
        }
    }
    return false;
  }
  free(shot, car, side) {
    for (let i = 0; i <= 8; i++) {
      const p = placed(shot.at(i / 8, car), car, side);
      if (!this.open(p.x, p.z, shot.sky)) return false;
      const d = Math.hypot(car.x - p.x, car.z - p.z),
        n = Math.ceil(d / 0.8);
      for (let k = 1; k < n && d * (1 - k / n) > car.W * 0.6; k++)
        if (!this.sight(mix(p.x, car.x, k / n), mix(p.z, car.z, k / n))) return false;
    }
    return true;
  }
}
