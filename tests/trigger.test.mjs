// The triggers of a PS5 controller, without a controller: a made-up HID device takes the messages, and they are checked byte by byte
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32 as zlib } from 'node:zlib';
import { Triggers, STRENGTHS, SONY, MODELS, signs, feel, effect, report, linkOf, crc32 } from '../src/game/trigger.js';
import { Choices } from '../src/game/choices.js';
import { Pad } from '../src/game/pad.js';
import { CarPhysics } from '../src/vehicle/physics.js';
import { CARS, carById } from '../src/vehicle/cars.js';
import { setting } from '../src/vehicle/handling.js';

const hex = (b) => Buffer.from(b).toString('hex'),
  LOOSE = '0500000000000000000000',
  tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const made = [];
after(() => made.forEach((T) => T.drop('ask'))); // the made-up clock stands still, so a message that waits would wait for ever
class Bus extends EventTarget {
  tell(type, o = {}) {
    this.dispatchEvent(Object.assign(new Event(type), o));
  }
}
function device({ bluetooth = true, productId = MODELS[0], fail, opens = true } = {}) {
  const ids = bluetooth ? [0x31, 0x32] : [0x02];
  return {
    vendorId: SONY,
    productId,
    opened: false,
    got: [],
    fail,
    collections: [
      {
        outputReports: ids.map((reportId) => ({
          reportId,
          items: [{ reportSize: 8, reportCount: bluetooth ? 77 : 47 }],
        })),
      },
    ],
    async open() {
      if (!opens) throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
      this.opened = true;
    },
    sendReport(id, data) {
      if (this.fail) return Promise.reject(Object.assign(new Error('gone'), { name: 'NetworkError' }));
      if (this.hang) return new Promise(() => {});
      this.got.push({ id, data: Uint8Array.from(data), at: this.time?.() });
      return Promise.resolve();
    },
  };
}
// both triggers as the controller has them now
const has = (d) => {
  const { id, data } = d.got.at(-1),
    at = id === 0x31 ? 2 : 0;
  return { right: hex(data.subarray(at + 10, at + 21)), left: hex(data.subarray(at + 21, at + 32)) };
};
async function rig({ d = device(), known = true, level = 'strong', ...more } = {}) {
  const page = new Bus(),
    root = Object.assign(new Bus(), { isSecureContext: more.secure ?? true }),
    hid = Object.assign(new Bus(), {
      list: known && d ? [d] : [],
      window: d ? [d] : [],
      asked: null,
      async getDevices() {
        return this.list;
      },
      async requestDevice(o) {
        this.asked = o;
        clock.t += this.takes ?? 0;
        if (this.error) throw this.error;
        return this.window;
      },
    }),
    clock = { t: 1000 };
  page.hidden = false;
  if (d) d.time = () => clock.t;
  const T = new Triggers({ hid, page, root, windows: false, android: false, now: () => clock.t, ...more });
  made.push(T);
  T.use(level);
  await tick();
  return { T, d, hid, page, root, clock };
}
const car = (o = {}) => ({
    k: { id: 'concept', wheelR: 0.33 },
    mode: 'real',
    gear: 2,
    speed: 20,
    wheelspin: 0,
    skid: [0, 0],
    aid: { abs: 0 },
    real: { w: [60, 60, 60, 60] },
    ...o,
  }),
  hands = (o = {}) => ({ throttle: 0, brake: 0, handbrake: 0, ...o });
// one picture of the game, `ms` after the last one
const picture = async (r, c, h, ms = 40) => {
  r.clock.t += ms;
  r.T.drive(c, h);
  await tick();
};

test('the effects are the documented bytes', () => {
  assert.equal(hex(effect({ kind: 'free' })), LOOSE);
  // steps 5 to 9 at 8: ten bits 11111 00000, and 7 in each of the upper five groups of three bits
  assert.equal(hex(effect({ kind: 'push', zones: [0, 0, 0, 0, 0, 8, 8, 8, 8, 8] })), '21e0030080ff3f00000000');
  // 1 is stored as 0, so only the ten bits tell that it does something
  assert.equal(hex(effect({ kind: 'push', zones: Array(10).fill(1) })), '21ff030000000000000000');
  assert.equal(hex(effect({ kind: 'shake', from: 0, force: 8, hz: 22 })), '26ff03ffffff3f00001600');
  assert.equal(hex(effect({ kind: 'push', zones: Array(10).fill(0) })), LOOSE);
});
test('by cable: 47 bytes, and only the two triggers are named', () => {
  const link = linkOf(device({ bluetooth: false }));
  assert.deepEqual(link, { bluetooth: false, size: 47 });
  const { id, data } = report({ left: { kind: 'free' }, right: { kind: 'shake', from: 0, force: 8, hz: 22 } }, link, 5);
  assert.equal(id, 0x02);
  assert.equal(hex(data), '0c' + '00'.repeat(9) + '26ff03ffffff3f00001600' + LOOSE + '00'.repeat(15));
  assert.equal(linkOf({ collections: [{ outputReports: [{ reportId: 5 }] }] }), null);
  assert.equal(linkOf({}), null);
});
test('over Bluetooth: counted and signed, and vibration, lamp and sound are left alone', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926); // the check value from the textbook
  const free = { left: { kind: 'free' }, right: { kind: 'free' } },
    link = linkOf(device()),
    first = report(free, link, 0);
  assert.equal(first.data.length, 77);
  assert.equal(hex(first.data.subarray(73)), 'e6958432'); // worked out with Python: zlib.crc32(b"\xa2\x31" + the 73 bytes before)
  for (const count of [0, 1, 15, 16, 200]) {
    const { id, data } = report(
      { ...free, left: { kind: 'push', zones: [1, 2, 3, 4, 5, 6, 7, 8, 8, 8] } },
      link,
      count,
    );
    assert.equal(id, 0x31);
    assert.deepEqual([data[0], data[1]], [(count % 16) * 16, 0x10]);
    assert.equal(Buffer.from(data).readUInt32LE(73), zlib(Buffer.from([0xa2, 0x31, ...data.subarray(0, 73)])));
    const body = data.subarray(2, 49);
    assert.equal(body[0], 0x0c); // not 1 and 2, the motors
    body.forEach((b, i) => i && (i < 10 || i > 31) && assert.equal(b, 0, `byte ${i}`)); // 1 and 38 are the switches for lamps and the newer vibration
  }
});
test('each car has its own pedal, and light is softer than strong', () => {
  const s = (id, o = {}) => signs(car({ k: { id, wheelR: 0.33 }, ...o }), hands({ brake: 0.5 }), {}, 0),
    sum = (e) => e.zones.reduce((a, b) => a + b);
  const gt = feel(s('concept'), 'strong').left,
    old = feel(s('retro'), 'strong').left;
  assert.ok(sum(gt) > 2 * sum(old));
  assert.ok(gt.zones[2] >= 5 && old.zones[2] <= 1, 'firm at once against a long soft way');
  for (const { id } of CARS)
    for (const side of ['left', 'right']) {
      const hard = feel(s(id), 'strong')[side],
        soft = feel(s(id), 'light')[side];
      assert.ok(sum(soft) < sum(hard) && sum(soft) > 0);
      hard.zones.forEach((z, i) => assert.ok(z <= 8 && (!i || z >= hard.zones[i - 1])));
    }
  assert.deepEqual(feel(s('concept'), 'off'), { left: { kind: 'free' }, right: { kind: 'free' } });
});
test('ABS pulses, a locked wheel goes slack, spinning wheels take the spring away', () => {
  const f = (c, h, m = {}) => feel(signs(car(c), hands(h), m, 0), 'strong');
  assert.equal(f({ aid: { abs: 0.6 } }, { brake: 1 }).left.kind, 'shake');
  assert.equal(f({ aid: { abs: 0.6 } }, {}).left.kind, 'push');
  assert.equal(f({ real: { w: [0, 0, 55, 55] }, skid: [1, 0] }, { brake: 1 }).left.kind, 'free');
  assert.equal(f({ real: { w: [60, 60, 0, 0] } }, { brake: 0.5, handbrake: 1 }).left.kind, 'push'); // the lever, not the pedal
  assert.equal(f({ mode: 'arcade', real: { w: [0, 0, 0, 0] } }, { brake: 0.5 }).left.kind, 'push'); // left over from the other way of driving
  assert.equal(f({ mode: 'arcade', skid: [0.09, 0] }, { brake: 1 }).left.kind, 'shake');
  assert.equal(f({ wheelspin: 0.5 }, { throttle: 1 }).right.kind, 'free');
  assert.equal(f({ wheelspin: 0.5 }, {}).right.kind, 'push');
  // at the edge it stays what it was
  const m = {};
  const at = (abs) => f({ aid: { abs } }, { brake: 1 }, m).left.kind;
  assert.deepEqual([at(0.04), at(0.06), at(0.04), at(0.01)], ['push', 'shake', 'shake', 'push']);
});
test('a tap at each change of gear, and a harder knock when one is refused', () => {
  const m = {},
    at = (t, gear, refused, brake = 0) => signs(car({ gear, refused }), hands({ brake }), m, t).tap;
  assert.equal(at(0, 2), null, 'the first look is no change');
  const up = at(10, 3);
  assert.ok(up && at(60, 3));
  assert.equal(at(80, 3), null);
  assert.ok(at(100, 2));
  assert.equal(at(300, 2, 0), null);
  const no = at(310, 2, 0.4);
  assert.ok(no.force > up.force);
  assert.ok(at(400, 2, 0.3));
  assert.equal(at(470, 2, 0.2), null, 'once, not as long as the message is shown');
  assert.ok(at(480, 2, 0.5), 'and again when tried again');
  const s = { id: 'retro', foot: true, tap: up };
  assert.equal(feel(s, 'strong').left.kind, 'shake');
  assert.equal(feel({ ...s, foot: false }, 'strong').left.kind, 'push');
});
test('driven for real: both cars, both ways', () => {
  for (const { id } of CARS)
    for (const mode of ['arcade', 'real']) {
      const run = (tune) => {
        const spec = carById(id),
          c = new CarPhysics(spec.spec, { mode, tune: setting(spec, tune) }),
          m = {},
          seen = { left: new Set(), right: new Set(), taps: 0 };
        let t = 0,
          was = null;
        const go = (s, h) => {
          for (let i = 0; i < s * 60; i++, t += 1000 / 60) {
            c.update(1 / 60, { steer: 0, nitro: 0, ...hands(h) });
            const s = signs(c, hands(h), m, t),
              f = feel(s, 'strong');
            seen.left.add(f.left.kind);
            seen.right.add(f.right.kind);
            if (s.tap && s.tap.until !== was) seen.taps++;
            was = s.tap?.until;
          }
        };
        go(7, { throttle: 1 });
        const up = new Set(seen.left);
        seen.left.clear();
        go(1.2, { brake: 1 });
        return { ...seen, up };
      };
      const a = run({ traction: 'off' });
      assert.ok(a.taps >= 1, `${id} ${mode}: ${a.taps} changes of gear`);
      assert.ok(!a.up.has('shake'), 'the brake is quiet while accelerating');
      assert.ok(a.left.has('shake'), `${id} ${mode}: pulses at the limit`);
      // the Sahyadri and the Maval drive all four wheels, and in realistic driving they hold even without traction control
      assert.equal(a.right.has('free'), id === 'retro' || mode === 'arcade', `${id} ${mode}: spins when it starts`);
      if (mode === 'real') assert.ok(run({ abs: 'off' }).left.has('free'), `${id}: locks without ABS`);
    }
});
test('a known controller is found again by itself, and set free first', async () => {
  const r = await rig();
  assert.equal(r.T.state, 'ready');
  assert.equal(r.d.got.length, 1);
  assert.deepEqual(has(r.d), { left: LOOSE, right: LOOSE });
  assert.match(r.T.words, /Bluetooth.* 1 messages sent, 0 failed/);
  assert.equal(r.hid.asked, null);
});
test('sends only what changed, and at most 30 times a second', async () => {
  const r = await rig();
  for (let i = 0; i < 100; i++) await picture(r, car(), hands(), 1000 / 60);
  assert.equal(r.d.got.length, 2);
  // something new in every picture, for a second
  for (let i = 0; i < 60; i++) await picture(r, car({ aid: { abs: i % 2 } }), hands({ brake: 1 }), 1000 / 60);
  assert.ok(r.d.got.length > 10 && r.d.got.length <= 33, `${r.d.got.length}`);
  r.d.got.slice(1).forEach((g, i) => assert.ok(g.at - r.d.got[i].at >= 33));
  const seq = r.d.got.map((g) => g.data[0] >> 4);
  seq.forEach((n, i) => assert.equal(n, i % 16));
});
test('a change that came too soon is sent a moment later, without a new picture', async () => {
  const r = await rig();
  await picture(r, car(), hands());
  await picture(r, car({ wheelspin: 1 }), hands({ throttle: 1 }), 5);
  assert.notEqual(has(r.d).right, LOOSE);
  r.clock.t += 40;
  await tick(50);
  assert.equal(has(r.d).right, LOOSE);
});
test('free at once: menu, garage and pause, hidden, closed, switched off', async () => {
  const ends = {
    'no driving': (r) => r.T.free(),
    hidden: (r) => ((r.page.hidden = true), r.page.tell('visibilitychange')),
    closed: (r) => r.root.tell('pagehide'),
    'switched off': (r) => r.T.use('off'),
  };
  for (const [name, end] of Object.entries(ends)) {
    const r = await rig();
    await picture(r, car(), hands({ brake: 1 }));
    assert.notEqual(has(r.d).left, LOOSE);
    end(r); // in the same moment, inside the 34 ms
    assert.deepEqual(has(r.d), { left: LOOSE, right: LOOSE }, name);
    await tick();
    const n = r.d.got.length;
    if (name !== 'no driving') {
      await picture(r, car(), hands({ brake: 1 }));
      assert.equal(r.d.got.length, n, `${name}: stays free`);
    }
  }
  // back again
  const r = await rig();
  r.page.hidden = true;
  r.page.tell('visibilitychange');
  r.page.hidden = false;
  r.page.tell('visibilitychange');
  await picture(r, car(), hands());
  assert.notEqual(has(r.d).left, LOOSE);
});
test('free also when a message was still on its way', async () => {
  const r = await rig();
  let land;
  const send = r.d.sendReport;
  r.d.sendReport = function (...a) {
    send.apply(this, a);
    return new Promise((ok) => (land = ok));
  };
  await picture(r, car(), hands({ brake: 1 }));
  r.T.free();
  assert.notEqual(has(r.d).left, LOOSE);
  land();
  await tick();
  assert.deepEqual(has(r.d), { left: LOOSE, right: LOOSE });
});
test('the game frees them in every view but driving, and for every other controller', () => {
  const main = readFileSync('src/main.js', 'utf8');
  assert.match(
    main,
    /if \(S\.view === 'drive' && pad\.used && pad\.sony\) triggers\.drive\(P, input\.state\);\s*else triggers\.free\(\);/,
  );
});
test('chosen by hand: the window shows only the two controllers', async () => {
  const r = await rig({ known: false });
  assert.equal(r.T.state, 'ask');
  await r.T.ask();
  assert.deepEqual(r.hid.asked.filters, [
    { vendorId: 0x054c, productId: 0x0ce6 },
    { vendorId: 0x054c, productId: 0x0df2 },
  ]);
  assert.equal(r.T.state, 'ready');
});
test('no device, no WebHID, a refusal: each says so, and nothing breaks', async () => {
  const said = new Set(),
    is = (r, state) => {
      assert.equal(r.T.state, state);
      assert.ok(r.T.words.length > 30);
      said.add(r.T.words);
      r.T.drive(car(), hands());
      r.T.free();
    };
  is({ T: new Triggers({ hid: undefined, root: { isSecureContext: true } }) }, 'none');
  is({ T: new Triggers({ hid: undefined, root: { isSecureContext: false } }) }, 'none');
  let r = await rig({ d: null });
  await r.T.ask();
  is(r, 'empty');
  r = await rig({ d: null, android: true });
  r.hid.takes = 2000;
  await r.T.ask();
  is(r, 'empty');
  r = await rig({ d: null, android: true }); // answered before anybody could have seen a window
  r.hid.takes = 2;
  await r.T.ask();
  is(r, 'phone');
  r = await rig({ known: false });
  r.hid.error = Object.assign(new Error(), { name: 'SecurityError' });
  await r.T.ask();
  is(r, 'finger');
  is(await rig({ d: device({ opens: false }) }), 'refused');
  assert.match([...said].at(-1), /NotAllowedError/);
  is(await rig({ windows: true }), 'cable');
  is(await rig({ d: { ...device(), collections: [] } }), 'strange');
  assert.equal(said.size, 9);
  assert.equal((await rig({ windows: true, d: device({ bluetooth: false }) })).T.state, 'ready');
});
test('switched off, it does not even look for the controller', async () => {
  const r = await rig({ level: 'off' });
  assert.equal(r.d.opened, false);
  r.T.use('light');
  await tick();
  assert.equal(r.T.state, 'ready');
});
test('messages that fail are tried again, then it gives up quietly', async () => {
  const r = await rig();
  r.d.fail = true;
  for (let i = 0; i < 3; i++) await picture(r, car(), hands());
  assert.equal(r.T.state, 'ready');
  r.d.fail = false;
  await picture(r, car(), hands());
  assert.notEqual(has(r.d).left, LOOSE);
  r.d.fail = true;
  for (let i = 0; i < 20; i++) await picture(r, car({ aid: { abs: i % 2 } }), hands({ brake: 1 }));
  assert.equal(r.T.state, 'silent');
  assert.match(r.T.words, /NetworkError/);
  // also when it throws at once, or never answers
  const s = await rig();
  s.d.sendReport = () => {
    throw new Error('closed');
  };
  for (let i = 0; i < 20; i++) await picture(s, car(), hands());
  assert.equal(s.T.state, 'silent');
  const h = await rig();
  h.d.hang = true;
  for (let i = 0; i < 20; i++) await picture(h, car(), hands(), 500);
  assert.equal(h.T.state, 'silent');
});
test('lost in the middle of driving, and back again', async () => {
  const r = await rig();
  await picture(r, car(), hands({ brake: 1 }));
  const n = r.d.got.length;
  r.hid.list = [];
  r.hid.tell('disconnect', { device: r.d });
  assert.equal(r.T.state, 'lost');
  await picture(r, car(), hands());
  assert.equal(r.d.got.length, n);
  r.hid.tell('disconnect', { device: {} });
  const d = device({ bluetooth: false });
  r.hid.list = [d];
  r.hid.tell('connect', { device: d });
  await tick();
  assert.equal(r.T.state, 'ready');
  assert.match(r.T.words, /cable/);
  assert.deepEqual(has(d), { left: LOOSE, right: LOOSE });
});
test('a shake that is running goes on after a message to the triggers', () => {
  const got = [],
    g = {
      connected: true,
      mapping: 'standard',
      buttons: [],
      axes: [0, 0],
      vibrationActuator: { playEffect: (k, e) => (got.push(e), Promise.resolve()) },
    },
    p = new Pad(() => [g]);
  p.poll();
  p.used = true;
  p.again(0);
  assert.equal(got.length, 0);
  p.shake(0.9, 0.5, 400, 1000);
  p.again(1100);
  assert.deepEqual([got[1].duration, got[1].strongMagnitude], [300, 0.9]);
  p.again(1390);
  p.quiet = true;
  p.again(1100);
  assert.equal(got.length, 2);
});
test('the choice is kept, and nonsense falls back', () => {
  const places = [{ id: 'one' }],
    make = (o) => new Choices(places, { get: () => o, set: (v) => Object.assign(o, v) });
  assert.equal(make({}).triggers, 'light');
  assert.equal(make({ triggers: 'steel' }).triggers, 'light');
  for (const [k] of STRENGTHS) assert.equal(make({ triggers: k }).triggers, k);
});
