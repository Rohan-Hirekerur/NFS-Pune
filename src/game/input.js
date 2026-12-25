// Keyboard, controller and touch, joined into one set of pedals. Keys ease in and out so digital steering still feels progressive.
const KEYS = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
  drift: ['KeyF', 'KeyJ'] /* beside the arrows, and beside W A S D */,
  nitro: ['ShiftLeft', 'ShiftRight', 'KeyN'],
  horn: ['KeyH'],
  dip: ['KeyL'],
  back: ['KeyB'], // looks over the shoulder
};
import { turn } from './touch.js';
import { B, curve } from './pad.js';
const SURE = 0.7; // seconds the left stick is held in until the car goes back on the road: who only steers hard must not be moved
export class Input {
  constructor(onAction, touch, pad) {
    this.touch = touch;
    this.pad = pad;
    this.down = new Set();
    this.state = {
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: 0,
      drift: 0,
      nitro: 0,
      horn: 0,
      dip: 0,
      shift: 0,
      blunt: false,
    };
    this.stuck = 0;
    this.manual = false;
    this.wish = 0; // gears asked for since the last picture, up is positive
    this.eye = { yaw: 0, pitch: 0 };
    const act = {
      Escape: 'pause',
      KeyP: 'pause',
      KeyR: 'reset',
      KeyC: 'camera',
      KeyM: 'mute',
      KeyE: 'up',
      KeyQ: 'down',
      Comma: 'before',
      Period: 'next',
    };
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      if (act[e.code] && !e.repeat) onAction(act[e.code]);
      if (Object.values(KEYS).flat().includes(e.code)) {
        this.down.add(e.code);
        if (!/^(BUTTON|INPUT)$/.test(document.activeElement?.tagName ?? '')) e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => {
      this.down.clear();
      this.wish = 0;
      onAction('blur');
    });
    this.onAction = onAction;
    this.mouse = { yaw: 0, pitch: 0, held: false };
    this.idle = 9;
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.target.id === 'view') this.mouse.held = true;
    });
    addEventListener('pointerup', () => (this.mouse.held = false));
    addEventListener('pointermove', (e) => {
      if (this.mouse.held) turn(this.mouse, e.movementX / innerWidth, e.movementY / innerHeight);
    });
  }
  // Where the player is looking, relative to straight ahead. Let go while driving, and after a moment the view comes back by itself.
  look(dt, speed) {
    const e = this.eye,
      k = 1 - Math.exp(-dt * 9),
      p = this.pad,
      l =
        this.touch?.look.held || (this.touch && (this.touch.look.yaw || this.touch.look.pitch))
          ? this.touch.look
          : this.mouse;
    e.yaw += (curve(p.axis(2), 1.3) * 2.7 - e.yaw) * k;
    e.pitch += (curve(p.axis(3), 1.3) * 0.7 - e.pitch) * k;
    if (Math.abs(e.yaw) + Math.abs(e.pitch) > 0.004) return e;
    /* the right stick swings the view, and it swings back when let go */ if (l.held) this.idle = 0;
    else if ((this.idle += dt) > 0.6 && speed > 2.5) {
      const k = Math.exp(-dt * 4.5);
      l.yaw = Math.abs(l.yaw) < 0.003 ? 0 : l.yaw * k;
      l.pitch = Math.abs(l.pitch) < 0.003 ? 0 : l.pitch * k;
    }
    return l;
  }
  lookBack() {
    return KEYS.back.some((c) => this.down.has(c)) || this.pad.held(B.r3);
  }
  // One press of a key or of a button on the screen: 1 is a gear up, -1 a gear down
  change(way) {
    if (this.manual) this.wish += way;
  }
  // manual: the player changes gear
  update(dt, manual = false) {
    this.manual = manual;
    this.touch?.gears(manual);
    const on = (k) => (KEYS[k].some((c) => this.down.has(c)) ? 1 : 0),
      s = this.state,
      ease = (k, v, up, dn) => {
        s[k] += Math.max(-dn * dt, Math.min(up * dt, v - s[k]));
      };
    let steer = on('right') - on('left'),
      thr = on('throttle'),
      br = on('brake'),
      hb = on('handbrake'),
      dr = on('drift'),
      no = on('nitro'),
      ho = on('horn'),
      di = on('dip'),
      analog = false;
    const p = this.pad;
    if (p.on) {
      const x = curve(p.axis(0));
      if (x) {
        steer = x;
        analog = true;
      }
      thr = Math.max(thr, p.value(B.r2));
      br = Math.max(br, p.value(B.l2));
      if (p.held(B.square)) hb = 1;
      if (p.held(B.circle)) dr = 1;
      if (p.hit(B.r1)) this.change(1);
      if (p.hit(B.l1)) this.change(-1);
      if (p.held(B.cross)) no = 1;
      if (p.held(B.down)) ho = 1;
      if (p.held(B.up)) di = 1;
    }
    const was = this.stuck;
    this.stuck = p.on && p.held(B.l3) ? was + dt : 0;
    if (was < SURE && this.stuck >= SURE) this.onAction('reset');
    const t = this.touch?.state;
    if (t?.active) {
      thr = Math.max(thr, t.throttle);
      br = Math.max(br, t.brake);
      hb = Math.max(hb, t.handbrake);
      dr = Math.max(dr, t.drift);
      no = Math.max(no, t.nitro);
      ho = Math.max(ho, t.horn);
      di = Math.max(di, t.dip);
      if (t.steer || !steer) {
        s.steer += (t.steer - s.steer) * Math.min(1, dt * 16);
        analog = true;
        steer = s.steer;
      }
    }
    if (analog) s.steer = steer;
    else
      ease(
        'steer',
        steer,
        steer && Math.sign(steer) !== Math.sign(s.steer) ? 9 : 4.2,
        steer && Math.sign(steer) !== Math.sign(s.steer) ? 9 : steer ? 4.2 : 6.5,
      );
    // the brake comes from something that is either on or off, not from a trigger
    if (br > 0) s.blunt = br > (p.on ? p.value(B.l2) : 0);
    ease('throttle', thr, 7, 9);
    ease('brake', br, 7, 12);
    s.handbrake = hb;
    s.drift = dr;
    s.nitro = no;
    s.horn = ho;
    s.dip = di;
    s.shift = manual ? this.wish : 0;
    this.wish = 0;
    return s;
  }
}
