// Horn and headlamps of the player's car: what a press means, and what the others in the street make of it
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { Dipper, LONG, FLASH, DARK } = await import('../src/game/signals.js'),
  { HORNS, Horn, overtones } = await import('../src/game/horn.js'),
  { CARS, carById } = await import('../src/vehicle/cars.js'),
  { City, CityMap } = await import('../src/game/city.js'),
  { Colliders } = await import('../src/world/colliders.js');
const DT = 1 / 60;
// held: how long the button is down, in seconds. Returns when the lamps changed
const press = (d, held, after = 1, times = 1) => {
  const got = [];
  let was = d.on;
  for (let t = 0; t < held + after - 1e-9; t += DT) {
    const on = d.update(DT, t < held - 1e-9, times);
    if (on !== was) got.push([on, t]);
    was = on;
  }
  return got;
};
test('a short press flashes at once, and long enough to be seen', () => {
  for (const held of [DT, 0.1, 0.3]) {
    const d = new Dipper(),
      got = press(d, held);
    assert.deepEqual(got.map((g) => g[0]), [true, false]); // prettier-ignore
    assert.equal(got[0][1], 0, 'it does not wait to see how long the press is');
    assert.ok(Math.abs(got[1][1] - Math.max(held, FLASH)) < 2.5 * DT, `${held}: ${got[1][1]}`);
    assert.equal(d.on, false);
  }
});
test('a long press switches full beam on for good, and the next one off', () => {
  const d = new Dipper();
  assert.deepEqual(press(d, LONG + 0.2).map((g) => g[0]), [true]); // prettier-ignore
  assert.equal(d.on, true);
  // with full beam on, a short press lets it blink
  assert.deepEqual(press(d, 0.1).map((g) => g[0]), [false, true]); // prettier-ignore
  assert.equal(d.on, true);
  const off = press(d, 2);
  assert.deepEqual(off, [[false, 0]], 'dark at once, and it stays so however long the press is');
  assert.equal(d.on, false);
});
test('the switch is reported once for each long press', () => {
  const d = new Dipper();
  let turned = 0,
    began = 0;
  for (let i = 0; i < 120; i++) {
    d.update(DT, i < 90);
    turned += d.turned;
    began += d.began;
  }
  assert.deepEqual([turned, began], [1, 1]);
});
test('the Maval flashes twice for one press, the others once', () => {
  for (const c of CARS) {
    const got = press(new Dipper(), 0.05, 1, c.dip?.times ?? 1);
    assert.equal(got.filter((g) => g[0]).length, c.id === 'maval' ? 2 : 1, c.id);
  }
  // quick presses are answered one by one
  const d = new Dipper(),
    got = [0, 1, 2].flatMap(() => press(d, 0.08, 0.17));
  assert.equal(got.filter((g) => g[0]).length, 3);
  assert.ok(FLASH + DARK < 0.3);
});
test('every car has a horn of its own, and that of the Maval is the lowest and the roughest', () => {
  const m = HORNS.maval;
  for (const { id } of CARS) {
    const h = HORNS[id];
    assert.ok(h, id);
    if (id !== 'maval') assert.ok(Math.min(...m.notes) < Math.min(...h.notes) && m.rough > h.rough, id);
    for (const f of h.notes) {
      const a = overtones(f, h.ring);
      assert.ok(a.every((v) => v > 0 && Number.isFinite(v)));
      assert.ok(a.at(-1) < a[0] * 0.1, 'nothing left at the very top, which would hiss');
    }
  }
});
test('the horn sounds while it is held, and a tap is still a honk', () => {
  const made = [],
    param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {} }),
    node = (o = {}) => ({ gain: param(), detune: param(), frequency: param(), delayTime: param(), connect: (n) => n, ...o }), // prettier-ignore
    c = {
      currentTime: 0,
      createGain: node,
      createDelay: node,
      createBiquadFilter: node,
      createPeriodicWave: () => ({}),
      createOscillator: () => {
        const o = node({ setPeriodicWave() {}, start: (t) => (o.from = t), stop: (t) => (o.to = t) });
        made.push(o);
        return o;
      },
    },
    h = new Horn(c, node());
  h.set(true, 'retro');
  const n = made.length;
  assert.ok(n >= HORNS.retro.notes.length);
  c.currentTime = DT;
  h.set(true, 'retro');
  assert.equal(made.length, n, 'it is not started again in every picture');
  h.set(false, 'retro');
  assert.ok(made.every((o) => o.to - o.from > 0.1 && o.to - o.from < 0.4));
  h.set(true, 'maval');
  h.set(true, 'concept');
  assert.equal(made.filter((o) => o.to === undefined).length, HORNS.concept.notes.length, 'another car, another horn');
});
test('dipped and full beam: more light, never another number of lights', () => {
  for (const c of CARS) assert.ok(c.lamp.full > 3 && c.lamp.full < 7 && c.lamp.quick > 10, c.id);
  assert.ok(carById('maval').lamp.power * carById('maval').lamp.full > 1.3 * carById('concept').lamp.full);
  const main = fs.readFileSync('src/main.js', 'utf8'),
    shine = main.slice(main.indexOf('function shine('), main.indexOf('function signals('));
  assert.ok(!/visible/.test(shine));
});

// --- what the others make of it: one evening on JM Road, driven twice, with and without a signal from the player behind
const json = JSON.parse(fs.readFileSync('public/map/pune.json')),
  map = new CityMap(json, fs.readFileSync('public/map/pune.bin')),
  still = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 };
// The player follows a vehicle that drives freely, 11 m behind it. Returns how far that one gets away from the player's line within three seconds
const follow = (seed, act) => {
  const c = new City(map, new Colliders(), { seed });
  for (let k = 0; k < 40; k++) c.update(1 / 30, still);
  const p = c.player.phys,
    t = c.traffic.find((q) => q.d && !q.k.big && !q.seg && q.v > 5 && q.d.L - q.s > 60 && q.s > 15 && q.d.hw > 3.4);
  if (!t) return null;
  const at = [t.tx, t.tz],
    z = [t.x - t.tx * 11, t.z - t.tz * 11],
    v = t.v;
  let sound = 0;
  for (let k = 0; k < 90; k++) {
    p.reset(z[0] + (at[0] * v * k) / 30, z[1] + (at[1] * v * k) / 30, Math.atan2(at[1], at[0]));
    if (k === 1) act?.(c);
    c.update(1 / 30, still);
    sound += c.events.filter((e) => e.type === 'honk').length;
  }
  return { off: Math.abs((t.x - z[0]) * -at[1] + (t.z - z[1]) * at[0]), sound };
};
test('some of those ahead make room, some honk back, and nobody has to', () => {
  const seeds = Array.from({ length: 24 }, (_, i) => i + 1),
    run = (act) => seeds.map((s) => follow(s, act)).filter(Boolean),
    quiet = run(),
    horn = run((c) => c.signal(false)),
    lamps = run((c) => c.signal(true, carById('maval').dip.force)),
    clear = (l) => l.filter((q) => q.off > 1.6).length / l.length,
    noise = (l) => l.reduce((n, q) => n + q.sound, 0);
  assert.ok(quiet.length > 12, `${quiet.length} tries`);
  assert.ok(clear(horn) > clear(quiet) + 0.15, `horn: ${clear(quiet)} to ${clear(horn)}`);
  assert.ok(clear(lamps) > clear(quiet) + 0.15, `lamps: ${clear(quiet)} to ${clear(lamps)}`);
  assert.ok(clear(horn) < 0.95, 'not a convoy');
  assert.ok(noise(horn) > noise(quiet), `${noise(quiet)} to ${noise(horn)} honks`);
});
test('leaning on the horn does not ask the same ones again and again', () => {
  const c = new City(map, new Colliders(), { seed: 5 });
  let honks = 0;
  for (let k = 0; k < 300; k++) {
    if (k % 6 === 0) c.signal(false);
    c.update(1 / 30, still);
    honks += c.events.filter((e) => e.type === 'honk').length;
  }
  assert.ok(honks < 30, `${honks} in ten seconds`);
});
