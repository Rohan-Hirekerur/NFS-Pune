// A made-up PS5 controller for tests, plugged into an Android phone over USB debugging. The phone treats it like a real one, and it disappears when the test ends.
import { spawn } from 'node:child_process';
const KEY = {
  cross: 'BTN_SOUTH',
  circle: 'BTN_EAST',
  triangle: 'BTN_NORTH',
  square: 'BTN_WEST',
  l1: 'BTN_TL',
  r1: 'BTN_TR',
  create: 'BTN_SELECT',
  options: 'BTN_START',
  l3: 'BTN_THUMBL',
  r3: 'BTN_THUMBR',
};
const CODE = {
    BTN_SOUTH: 0x130,
    BTN_EAST: 0x131,
    BTN_NORTH: 0x133,
    BTN_WEST: 0x134,
    BTN_TL: 0x136,
    BTN_TR: 0x137,
    BTN_TL2: 0x138,
    BTN_TR2: 0x139,
    BTN_SELECT: 0x13a,
    BTN_START: 0x13b,
    BTN_MODE: 0x13c,
    BTN_THUMBL: 0x13d,
    BTN_THUMBR: 0x13e,
  },
  AXIS = { lx: 0, ly: 1, l2: 2, rx: 3, ry: 4, r2: 5, hx: 16, hy: 17 },
  HAT = { left: ['hx', -1], right: ['hx', 1], up: ['hy', -1], down: ['hy', 1] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function controller(adb) {
  const p = spawn(adb, ['shell', 'uinput -'], { stdio: ['pipe', 'pipe', 'pipe'] }),
    say = (o) => p.stdin.write(JSON.stringify({ id: 1, ...o }) + '\n');
  let err = '';
  p.stderr.on('data', (d) => (err += d));
  p.stdout.on('data', (d) => (err += d));
  p.stdin.on('error', () => {});
  const info = (code, minimum, maximum, value) => ({
    code,
    info: { value, minimum, maximum, fuzz: 0, flat: 0, resolution: 0 },
  });
  say({
    command: 'register',
    name: 'DualSense Wireless Controller',
    vid: 0x054c,
    pid: 0x0ce6,
    bus: 'bluetooth',
    ff_effects_max: 16,
    configuration: [
      { type: 100, data: [1, 3, 21] },
      { type: 101, data: Object.values(CODE) },
      { type: 103, data: Object.values(AXIS) },
      { type: 107, data: [0x50] },
    ],
    abs_info: [
      ...['lx', 'ly', 'rx', 'ry'].map((a) => info(AXIS[a], 0, 255, 128)),
      info(AXIS.l2, 0, 255, 0),
      info(AXIS.r2, 0, 255, 0),
      info(AXIS.hx, -1, 1, 0),
      info(AXIS.hy, -1, 1, 0),
    ],
  });
  const send = (...e) => say({ command: 'inject', events: [...e.flat(), 0, 0, 0] }),
    set = (k, v) => {
      if (KEY[k]) send([1, CODE[KEY[k]], v ? 1 : 0]);
      else if (HAT[k]) send([3, AXIS[HAT[k][0]], v ? HAT[k][1] : 0]);
      else if (k === 'l2' || k === 'r2')
        send([3, AXIS[k], Math.round(v * 255)], [1, CODE[k === 'l2' ? 'BTN_TL2' : 'BTN_TR2'], v > 0 ? 1 : 0]);
      else if (k in AXIS) send([3, AXIS[k], Math.round(127.5 + v * 127.5)]);
      else throw new Error(`no such button: ${k}`);
    };
  await sleep(1500);
  if (p.exitCode !== null) throw new Error(`the phone refused the controller: ${err.slice(0, 300)}`);
  // 'cross' presses and lets go; 'r2=1' holds; 'r2=0' lets go; '800' waits that many milliseconds; 'unplug' takes the controller away
  return {
    play: async (t) => {
      for (const w of t.trim().split(/\s+/)) {
        if (/^\d+$/.test(w)) await sleep(+w);
        else if (w === 'unplug') {
          p.stdin.end();
          p.kill();
        } else if (w.includes('=')) {
          const [k, v] = w.split('=');
          set(k, +v);
        } else {
          set(w, 1);
          await sleep(90);
          set(w, 0);
          await sleep(140);
        }
      }
    },
    close: () => {
      try {
        p.stdin.end();
        p.kill();
      } catch {
        /* gone */
      }
    },
    get log() {
      return err;
    },
  };
}
