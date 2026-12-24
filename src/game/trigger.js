// The triggers of a PS5 controller push back: the brake pedal of each car, wheels that lock or spin, and a tap at every change of gear.
// Buttons and vibration stay with the Gamepad API (pad.js), which cannot do this. So this file writes to the controller itself, over WebHID, and never reads from it.
//   signs()    what the car does, as few plain words      feel()     what both triggers do about it
//   report()   that as bytes, for the cable or Bluetooth  Triggers   the connection: only what changed, at most 30 times a second, and free whenever nobody drives
// Where the bytes are described (looked up, not copied):
//   github.com/torvalds/linux/blob/master/drivers/hid/hid-playstation.c              the messages, their numbers and their signature
//   github.com/libsdl-org/SDL/blob/main/src/joystick/hidapi/SDL_hidapi_ps5.c         where the triggers are in them
//   gist.github.com/Nielk1/6d54cc2c00d2201ccb8c2720ad7538db                          the effects
export const STRENGTHS = [
  ['off', 'Off', 'The triggers of a PS5 controller stay loose'],
  ['light', 'Light', 'The brake and the accelerator of a PS5 controller push back a little'],
  ['strong', 'Strong', 'The brake and the accelerator of a PS5 controller push back like pedals'],
];
export const SONY = 0x054c,
  MODELS = [0x0ce6 /* DualSense */, 0x0df2 /* DualSense Edge */];

// --- the feeling
// How hard each pedal pushes back over its way, in ten steps from loose to pressed: 0 not at all, 8 as hard as it can.
const PEDALS = {
  // any car that has none of its own: firm at once
  default: { brake: [0, 3, 5, 7, 7, 8, 8, 8, 8, 8], gas: [0, 1, 1, 1, 2, 2, 2, 2, 3, 3], beat: 16 },
  retro: { brake: [0, 0, 1, 1, 1, 2, 2, 3, 4, 5], gas: [0, 1, 1, 1, 1, 1, 1, 2, 2, 2], beat: 11 },
  maval: { brake: [0, 1, 1, 2, 2, 3, 3, 4, 5, 6], gas: [0, 1, 1, 2, 2, 2, 3, 3, 3, 4], beat: 7 },
};
const FREE = { kind: 'free' },
  TAP = { ms: 60, force: 5, hz: 40 } /* a change of gear */,
  KNOCK = { ms: 150, force: 8, hz: 22 }; /* a gear that was refused */
// What there is to feel now. `memo` belongs to the caller and starts empty: it holds the gear, a running tap, and keeps a sign from flickering at its edge.
export function signs(car, hands, memo, now) {
  const edge = (name, v, on, off) => (memo[name] = v > (memo[name] ? off : on)),
    [front, rear] = car.skid,
    foot = hands.brake > 0.1,
    w = car.real?.w,
    v = car.speed;
  // Arcade driving has no ABS. Its front tyres sing when the pedal is right down, and that is the same limit.
  edge('abs', foot ? (car.mode === 'real' ? car.aid.abs : front) : 0, 0.05, 0.025);
  // a wheel that stands while the car moves; the handbrake locks the rear ones, which says nothing about the pedal
  const slowest =
    foot && car.mode === 'real' && w ? Math.min(w[0], w[1], ...(hands.handbrake ? [] : [w[2], w[3]])) : 1e3;
  edge('locked', v > 2.5 ? 1 - (Math.abs(slowest) * car.k.wheelR) / v : 0, 0.85, 0.6);
  edge('spin', hands.throttle > 0.1 ? Math.max(car.wheelspin, rear - 0.25) : 0, 0.12, 0.05);
  const refused = car.refused ?? 0;
  if (refused > (memo.refused ?? 0)) memo.tap = { ...KNOCK, until: now + KNOCK.ms };
  else if (
    memo.gear !== undefined &&
    memo.gear !== car.gear &&
    !(memo.tap?.force === KNOCK.force && now < memo.tap.until)
  )
    memo.tap = { ...TAP, until: now + TAP.ms };
  memo.refused = refused;
  memo.gear = car.gear;
  if (memo.tap && now >= memo.tap.until) memo.tap = null;
  return { id: car.k.id, foot, abs: memo.abs, locked: memo.locked, spin: memo.spin, tap: memo.tap ?? null };
}
export function feel(s, level) {
  if (level === 'off') return { left: FREE, right: FREE };
  const pedal = PEDALS[s.id] ?? PEDALS.default,
    hard = (n) => (level === 'light' ? Math.ceil(n / 2) : n),
    push = (zones) => ({ kind: 'push', zones: zones.map(hard) }),
    // from the first step on, so that a resting finger feels it too
    shake = (force, hz) => ({ kind: 'shake', from: 0, force: hard(force), hz }),
    tap = s.tap && shake(s.tap.force, s.tap.hz);
  return {
    left: (s.foot && tap) || (s.locked ? FREE : s.abs ? shake(6, pedal.beat) : push(pedal.brake)),
    right: tap || (s.spin ? FREE : push(pedal.gas)),
  };
}

// --- the bytes
// One trigger takes 11 bytes: the kind of effect, a bit for each of the ten steps that does something, and three bits for how much it does there
export function effect(e) {
  const b = new Uint8Array(11),
    zones =
      e.kind === 'push'
        ? e.zones
        : e.kind === 'shake'
          ? Array.from({ length: 10 }, (_, i) => (i < e.from ? 0 : e.force))
          : [];
  let on = 0,
    much = 0;
  zones.forEach((n, i) => {
    if (n < 1) return;
    on |= 1 << i;
    much |= (Math.min(8, n) - 1) << (3 * i);
  });
  if (!on) {
    b[0] = 0x05;
    return b;
  }
  b[0] = e.kind === 'push' ? 0x21 : 0x26;
  for (let i = 0; i < 2; i++) b[1 + i] = on >> (8 * i);
  for (let i = 0; i < 4; i++) b[3 + i] = much >> (8 * i);
  if (e.kind === 'shake') b[9] = e.hz;
  return b;
}
export function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}
// The message without its number, which WebHID wants apart. The controller changes only what the first byte names: 4 the right trigger, 8 the left one.
// Motors, lamp, sound and microphone have bits of their own, and those stay 0. link: { bluetooth, size }; count: grows by one with each message.
export function report({ left, right }, link, count = 0) {
  const id = link.bluetooth ? 0x31 : 0x02,
    data = new Uint8Array(link.bluetooth ? 77 : link.size),
    at = link.bluetooth ? 2 : 0;
  data[at] = 0x04 | 0x08;
  data.set(effect(right), at + 10);
  data.set(effect(left), at + 21);
  if (link.bluetooth) {
    data[0] = (count & 15) << 4;
    data[1] = 0x10;
    // over the air each message is signed, together with two bytes that are not in `data`
    new DataView(data.buffer).setUint32(73, crc32([0xa2, id, ...data.subarray(0, 73)]), true);
  }
  return { id, data };
}
// How this controller is connected: its own list of messages tells. null: it takes neither.
export function linkOf(device) {
  const all = (l) => (l ?? []).flatMap((c) => [...(c.outputReports ?? []), ...all(c.children)]),
    list = all(device?.collections),
    usb = list.find((r) => r.reportId === 0x02);
  if (list.some((r) => r.reportId === 0x31)) return { bluetooth: true, size: 77 };
  if (!usb) return null;
  const bits = (usb.items ?? []).reduce((n, i) => n + (i.reportSize ?? 0) * (i.reportCount ?? 0), 0);
  return { bluetooth: false, size: Math.max(47, Math.ceil(bits / 8)) };
}

// --- the connection
const GAP = 34 /* ms between two messages */,
  STUCK = 1000 /* ms after which a message counts as lost */,
  ENOUGH = 5; /* failures in a row before it gives up */
const agent = () => globalThis.navigator?.userAgent ?? '';
export class Triggers {
  constructor({
    hid = globalThis.navigator?.hid,
    page = globalThis.document,
    root = globalThis,
    windows = /windows/i.test(agent()),
    android = /android/i.test(agent()),
    now = () => performance.now(),
  } = {}) {
    Object.assign(this, { hid, windows, android, now });
    this.secure = root.isSecureContext !== false;
    this.level = 'off';
    this.state = hid ? 'ask' : 'none';
    this.device = this.link = this.sent = null;
    this.next = this.pack(FREE, FREE);
    this.memo = {};
    this.count = this.failed = this.strikes = 0;
    this.last = -Infinity;
    this.busy = this.away = this.opening = false;
    this.why = '';
    this.changed = () => {}; // the state is another one
    this.after = () => {}; // a message has arrived
    if (!hid) return;
    // Nobody may be left with stiff triggers: a page that is hidden or closed draws no more pictures, so this cannot wait for the next one
    const leave = () => {
        this.away = true;
        this.free();
      },
      back = () => (this.away = false);
    page?.addEventListener?.('visibilitychange', () => (page.hidden ? leave() : back()));
    root.addEventListener?.('pagehide', leave);
    root.addEventListener?.('pageshow', back);
    hid.addEventListener?.('connect', () => this.find());
    hid.addEventListener?.('disconnect', (e) => e.device === this.device && this.drop('lost'));
  }
  // Off, light or strong. A controller that was allowed before is found again without asking.
  use(level) {
    if (level === this.level) return;
    this.level = level;
    if (level === 'off') this.free();
    else this.find();
  }
  async find() {
    if (!this.hid || this.device || this.opening || this.level === 'off') return;
    try {
      const d = this.pick(await this.hid.getDevices());
      if (d) await this.open(d);
    } catch {
      /* then it has to be chosen by hand */
    }
  }
  pick(list) {
    const l = [...(list ?? [])].filter((d) => d.vendorId === SONY && MODELS.includes(d.productId));
    return l.find(linkOf) ?? l[0];
  }
  // Opens the browser's window. Must run inside a tap or a click.
  async ask() {
    if (!this.hid) return;
    const asked = this.now();
    try {
      const list = await this.hid.requestDevice({
          filters: MODELS.map((productId) => ({ vendorId: SONY, productId })),
        }),
        d = this.pick(list);
      if (!d) {
        // Nobody closes a window that fast: an Android without access to such devices (seen with One UI 9.0) makes Chrome answer without showing one
        if (!this.device) this.say(this.android && this.now() - asked < 300 ? 'phone' : 'empty');
        return;
      }
      if (d !== this.device) this.drop('ask');
      await this.open(d);
    } catch (e) {
      this.why = e?.name ?? '';
      if (!this.device) this.say(e?.name === 'SecurityError' ? 'finger' : 'refused');
    }
  }
  async open(d) {
    if (this.opening || this.device) return;
    const link = linkOf(d);
    if (!link) return this.say('strange');
    // The first message over Bluetooth makes the controller report its buttons in another form. Linux, Android and macOS understand it, Chrome on Windows does not.
    if (link.bluetooth && this.windows) return this.say('cable');
    this.opening = true;
    try {
      if (!d.opened) await d.open();
      Object.assign(this, { device: d, link, sent: null, strikes: 0, count: 0, failed: 0, busy: false });
      this.say('ready');
      this.pump(true); // whatever it was left with
    } catch (e) {
      this.why = e?.name ?? '';
      this.say('refused');
    } finally {
      this.opening = false;
    }
  }
  drop(state) {
    this.device = this.link = this.sent = null;
    this.busy = false;
    this.say(state);
  }
  say(state) {
    this.state = state;
    this.changed();
  }
  // Once for every picture while the player drives with the controller
  drive(car, hands) {
    if (!this.device || this.level === 'off' || this.away) return this.free();
    const f = feel(signs(car, hands, this.memo, this.now()), this.level);
    this.want(this.pack(f.left, f.right));
  }
  // And whenever not. Costs nothing when they are free already.
  free() {
    this.memo = {};
    if (this.next.free) return this.pump(!this.strikes);
    this.want(this.pack(FREE, FREE), true);
  }
  pack(left, right) {
    return { left, right, free: left === FREE && right === FREE, key: `${effect(left)}|${effect(right)}` };
  }
  want(next, urgent = false) {
    this.next = next;
    this.pump(urgent);
  }
  // Sends what is wanted now, if the controller does not have it yet. One message at a time; what was wanted in the meantime is never sent.
  pump(urgent = false) {
    if (!this.device || this.next.key === this.sent) return;
    const t = this.now(),
      wait = this.last + (this.busy ? STUCK : urgent ? 0 : GAP) - t;
    clearTimeout(this.timer);
    if (wait > 0) {
      this.timer = setTimeout(() => this.pump(), wait);
      return;
    }
    // the one before never came back
    if (this.busy) {
      this.failed++;
      if (++this.strikes >= ENOUGH) return this.drop('silent');
    }
    const { device, next } = this,
      token = (this.busy = {}),
      done = (error) => {
        if (this.busy !== token || this.device !== device) return;
        this.busy = false;
        if (error) {
          this.failed++;
          this.why = error.name ?? '';
          if (++this.strikes >= ENOUGH) return this.drop('silent');
        } else {
          this.sent = next.key;
          this.strikes = 0;
          this.after();
        }
        this.pump(!error && this.next.free);
      };
    this.last = t;
    try {
      const { id, data } = report(next, this.link, this.count++);
      device.sendReport(id, data).then(
        () => done(),
        (e) => done(e ?? {}),
      );
    } catch (e) {
      done(e ?? {});
    }
  }
  // For the settings: how it stands, in words that help to find a fault from afar
  get words() {
    const over = this.link?.bluetooth ? 'over Bluetooth' : 'by cable',
      why = this.why ? ` (${this.why})` : '';
    return {
      none: this.secure
        ? 'This browser cannot reach the triggers. Chrome and Edge can, on a computer and on Android 17 or later.'
        : 'Not possible in this version of the game. The browser allows it only for the game from its web address.',
      ask: 'Not connected yet. Pair the controller or plug it in, press Connect, and choose it in the window that opens.',
      empty: this.android
        ? 'No controller was chosen. If Chrome asks for access to HID devices, allow it, come back and press Connect again.'
        : 'No controller was chosen. Was the list empty? Then pair the controller or plug it in, and try again.',
      phone:
        'This phone does not let Chrome reach the triggers. An update of the phone may change that. Everything else on the controller works.',
      finger: 'The browser wants a finger, the mouse or a key for this. Press Connect again that way.',
      cable: 'Found over Bluetooth. On Windows it works by cable only, because the buttons would stop working.',
      strange: 'This controller was found, but it does not take messages for its triggers.',
      refused: `The controller was found, but it does not open${why}. Close other programs that use it, and try again.`,
      silent: `The controller does not take the messages any more${why}. Switch it off and on, and try again.`,
      lost: 'The controller went away. It is found again by itself when it is back.',
      ready: `Connected ${over}. ${this.count} messages sent, ${this.failed} failed${this.failed ? why : ''}. You feel it while driving.`,
    }[this.state];
  }
}
