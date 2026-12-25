// The way through the screens, the choices kept on the device, and the garage. All of it without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Trail } from '../src/game/menus.js';
import { Choices, TRAFFIC, CAMERAS, behind } from '../src/game/choices.js';
import { NOTICES } from '../src/game/title.js';
import { hints, table, reminder } from '../src/game/keys.js';
import { beside } from '../src/game/lines.js';
import { CARS, COLOURS } from '../src/vehicle/cars.js';
import { figures } from '../src/vehicle/figures.js';
import { MODES, CONTROLS, RANGE, STOCK, setting, shown, wordOf } from '../src/vehicle/handling.js';
import { buildGarage, bayCamera, BAY } from '../src/world/garage.js';

const PLACES = [
    { id: 'one', en: 'One' },
    { id: 'two', en: 'Two' },
  ],
  store = (o = {}) => ({
    o,
    get: () => o,
    set(v) {
      Object.assign(o, v);
    },
  });

test('Back goes one step up, and from pause into the car', () => {
  const t = new Trail();
  assert.equal(t.back(), false);
  t.start('home');
  assert.equal(t.back(), false);
  assert.equal(t.top, 'home');
  t.open('map');
  t.open('map');
  assert.deepEqual(t.list, ['home', 'map']);
  t.open('settings');
  t.back();
  assert.equal(t.top, 'map');
  t.back();
  assert.equal(t.top, 'home');
  t.start('pause');
  t.open('garage');
  assert.equal(t.base, 'pause');
  t.back();
  assert.equal(t.top, 'pause');
  assert.equal(t.back(), true);
  assert.equal(t.top, 'drive');
  assert.equal(t.back(), false);
  t.open('map');
  assert.equal(t.base, 'drive');
  t.back();
  assert.equal(t.top, 'drive'); // the map opened from the car leads back to the car
});

test('choices survive a reload, and nonsense falls back to something that works', () => {
  const s = store(),
    c = new Choices(PLACES, s);
  c.set({ place: 'two', car: CARS[1].id, traffic: 'rush', camera: 'high', volume: 0.3, sound: false });
  const d = new Choices(PLACES, s);
  assert.equal(d.spot.en, 'Two');
  assert.equal(d.car, CARS[1].id);
  assert.equal(d.density, 1);
  assert.equal(d.view, 1);
  assert.equal(d.volume, 0.3);
  assert.equal(d.sound, false);
  const bad = new Choices(
    PLACES,
    store({
      place: 'gone',
      car: 'gone',
      paints: { [CARS[0].id]: 99 },
      traffic: 'gone',
      camera: 7,
      volume: 'loud',
      sound: 'yes',
      shake: null,
    }),
  );
  assert.equal(bad.place, 'one');
  assert.equal(bad.car, CARS[0].id);
  assert.ok(COLOURS[bad.colour]);
  assert.ok(TRAFFIC.some((q) => q[0] === bad.traffic));
  assert.ok(CAMERAS[bad.view]);
  assert.equal(bad.volume, 0.8);
  assert.equal(bad.sound, true);
  assert.equal(bad.shake, true);
});

test('a new player gets the Maval, and so does whoever last drove a car that is gone', () => {
  assert.equal(new Choices(PLACES, store()).car, 'maval');
  assert.deepEqual(
    CARS.map((c) => c.id),
    ['maval', 'retro'],
  );
  // whoever has chosen a car keeps it
  assert.equal(new Choices(PLACES, store({ car: 'retro' })).car, 'retro');
  // the Sahyadri, taken out on 24 Dec 2026
  const old = new Choices(
    PLACES,
    store({ car: 'concept', paints: { concept: 2 }, setups: { concept: { balance: 3 } } }),
  );
  assert.equal(old.car, 'maval');
  assert.equal(old.own, false);
});

test('every car keeps its own handling, and nonsense falls back to how it was built', () => {
  const s = store(),
    c = new Choices(PLACES, s),
    [one, two] = CARS;
  assert.equal(c.handling, 'arcade');
  assert.equal(c.own, false);
  c.set({ handling: 'real', car: one.id });
  c.tune('balance', 4);
  c.tune('traction', 'off');
  assert.equal(c.own, true);
  c.set({ car: two.id });
  assert.equal(c.own, false);
  assert.deepEqual(c.setup, setting(two));
  const d = new Choices(PLACES, s);
  assert.equal(d.handling, 'real');
  d.set({ car: one.id });
  assert.deepEqual([d.setup.balance, d.setup.traction, d.setup.steering], [4, 'off', 0]);
  d.tune(null);
  assert.equal(d.own, false);
  const bad = new Choices(
    PLACES,
    store({
      handling: 'gone',
      setups: { [one.id]: { balance: 99, steering: 'much', traction: 'gone', entry: null, abs: 1 } },
    }),
  );
  bad.set({ car: one.id });
  assert.equal(bad.handling, 'arcade');
  assert.deepEqual(bad.setup, setting(one));
});

test('the handling panel offers what the way of driving understands, and says what each value does', () => {
  for (const [mode, name, text] of MODES) {
    assert.ok(name.length > 3 && text.length > 20);
    const l = shown(mode).map((c) => c.id);
    assert.equal(l.includes('entry'), mode === 'arcade');
    assert.equal(l.includes('abs'), mode === 'real');
  }
  for (const c of CONTROLS) {
    assert.ok(c.id in STOCK);
    for (const v of c.options ? c.options.map((o) => o[0]) : [-RANGE, 0, RANGE]) assert.ok(wordOf(c, v).length > 5);
    if (c.ends) for (const t of c.ends) assert.match(t, /[\u0900-\u097f]/);
  }
});

test('the figures in the garage come from the physics and are believable', () => {
  for (const c of CARS)
    for (const [mode] of MODES)
      for (const own of [{}, { downforce: RANGE, traction: 'off', abs: 'off' }]) {
        const f = figures(c, mode, setting(c, own));
        assert.ok(f.sprint > 2.5 && f.sprint < 10, `${c.id} ${mode} 0 to 100 in ${f.sprint}`);
        assert.ok(f.top > (c.id === 'maval' ? 150 : 180) && f.top < 330, `${c.id} ${f.top} km/h`);
        assert.ok(f.stop > 25 && f.stop < 75, `${c.id} ${mode} stops in ${f.stop} m`);
        assert.ok(f.mass > 800 && f.mass < 2000);
      }
});

test('the gearbox is a choice of each car, and the figures in the garage stay those of the automatic', () => {
  for (const [mode] of MODES) assert.ok(shown(mode).some((c) => c.id === 'gearbox'));
  const c = new Choices(PLACES, store());
  assert.equal(c.setup.gearbox, 'auto');
  c.tune('gearbox', 'manual');
  assert.ok(c.own && c.setup.gearbox === 'manual');
  c.set({ car: CARS[1].id });
  assert.equal(c.setup.gearbox, 'auto');
  for (const car of CARS)
    for (const [mode] of MODES)
      assert.deepEqual(figures(car, mode, setting(car, { gearbox: 'manual' })), figures(car, mode, setting(car)));
});

test('the controls page tells what changes gear, what drifts and what pulls the handbrake', () => {
  for (const [kind, l] of [
    ['sony', { R1: 'Gear up', L1: 'Gear down' }],
    ['other', { RB: 'Gear up', LB: 'Gear down', B: 'Drift', X: 'Handbrake' }],
    ['keys', { E: 'Gear up', Q: 'Gear down', 'F or J': 'Drift', Space: 'Handbrake' }],
  ])
    for (const [key, does] of Object.entries(l)) assert.ok(table(kind).includes(`<kbd>${key}</kbd><span>${does}`), key);
  assert.match(table('sony'), /aria-label="Circle".*?<span>Drift.*?aria-label="Square".*?<span>Handbrake/s);
  assert.match(table('touch'), /Gear up and down/);
});

test('every screen has its hints, for keys and for both kinds of controller', () => {
  for (const k of ['keys', 'sony', 'other']) {
    for (const n of [
      'choose',
      'change',
      'back',
      'areas',
      'zoom',
      'tabs',
      'turn',
      ...(k === 'keys' ? [] : ['map', 'me']),
    ])
      assert.ok(hints([n], k).length > 10, `${n} for ${k}`);
    assert.ok(table(k).length > 100);
    assert.ok(reminder(k).length > 10);
  }
  assert.ok(table('touch').length > 100);
});

test('left and right go from value to value, past what cannot be chosen, and stop at the ends', () => {
  const row = (t) => [...t].map((c) => ({ on: c === 'O', off: c === 'x' })),
    go = (t, d, round) => beside(row(t), d, round);
  assert.deepEqual([go('.O.', 1), go('.O.', -1)], [2, 0]);
  assert.deepEqual([go('..O', 1), go('O..', -1)], [-1, -1]);
  assert.deepEqual([go('Ox.', 1), go('.xO', -1), go('Oxx', 1)], [2, 0, -1]);
  // Cross and Enter go round, so that one button is enough for on and off
  assert.deepEqual([go('.O', 1, true), go('O.', 1, true), go('.xO', 1, true), go('Oxx', 1, true)], [0, 1, 0, -1]);
  // nothing chosen yet, and nothing to choose
  assert.deepEqual([go('...', 1), go('...', -1), go('xxx', 1), go('', 1)], [0, 2, -1, -1]);
});

test('no screen lends its looks to a tile of the main menu', () => {
  const css = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'),
    menus = fs.readFileSync(new URL('../src/game/menus.js', import.meta.url), 'utf8'),
    tiles = [...menus.matchAll(/\$\{tile\('(\w+)'/g)].map((m) => m[1]);
  assert.equal(tiles.length, 4);
  // a tile carries its name as a class, and so does the screen behind it: a rule for `.garage` alone would reach both
  for (const t of tiles) assert.doesNotMatch(css, new RegExp(`(^|[,}\\n])\\s*\\.${t}(:\\w+)?\\s*[,{]`), t);
});
test('the notices on the title are in both languages and short enough', () => {
  assert.ok(NOTICES.length >= 5);
  for (const [mr, en] of NOTICES) {
    assert.match(mr, /[\u0900-\u097f]/);
    assert.match(en, /^[\x20-\x7e’]+$/);
    assert.ok(mr.length < 60 && en.length < 60);
  }
});

test('from behind, the road is seen over the roof of any car', () => {
  for (const tall of [1.2, 1.34, 1.6, 1.85, 2]) {
    // where the line from the camera over the front edge of the roof meets the road, in metres ahead of the car's middle
    const [close, high] = behind(tall).map(({ back, up }) => (up * (back + 0.3)) / (up - tall) - back);
    assert.ok(close > 8 && close < 22 && high < close, `${tall} m: ${close.toFixed(1)} and ${high.toFixed(1)}`);
    const [a, b] = behind(tall);
    assert.ok(b.up - a.up > 0.6 && b.back - a.back > 2, 'the two are clearly different');
  }
});

test('the title picture is there and light enough to be the first thing seen', () => {
  const n = fs.statSync('public/art/title.jpg').size;
  assert.ok(n > 40e3 && n < 300e3, `${n} bytes`);
});

test('nothing in the garage stands in a car, or between the camera and the car', () => {
  const g = buildGarage(JSON.parse(fs.readFileSync('public/tex/boards.json')), { x: 0, y: 0, z: 0 }),
    T = [];
  assert.ok(g.lights.length > 3 && g.props.length > 5);
  for (const l of g.lights) assert.ok(Object.values(l).every(Number.isFinite));
  for (const m of g.meshes) {
    assert.ok(m.i.length > 30 && m.p.every(Number.isFinite), m.mat);
    if (m.mat !== 'road')
      for (let k = 0; k < m.i.length; k += 3)
        T.push([0, 1, 2].map((q) => [...m.p.subarray(m.i[k + q] * 3, m.i[k + q] * 3 + 3)]));
  }
  for (const c of [BAY.car, ...BAY.others])
    for (const [k, x, , z] of g.props)
      assert.ok(Math.abs(x - c.x) > 2.7 || Math.abs(z - c.z) > 1.5, `${k} stands in a car`);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const hit = (o, d, [a, b, c]) => {
    const e = sub(b, a),
      f = sub(c, a),
      p = cross(d, f),
      D = dot(e, p);
    if (Math.abs(D) < 1e-9) return false;
    const s = sub(o, a),
      u = dot(s, p) / D,
      q = cross(s, e),
      v = dot(d, q) / D,
      t = dot(f, q) / D;
    return u >= 0 && v >= 0 && u + v <= 1 && t > 0 && t < 1;
  };
  for (const aspect of [2.17, 0.5])
    for (let yaw = 0; yaw < 6.28; yaw += 0.1)
      for (const pitch of [-0.35, 0, 0.12, 0.4, 0.75]) {
        const c = bayCamera(yaw, pitch, aspect),
          o = [c.x, c.y, c.z],
          at = `at ${yaw.toFixed(1)}, ${pitch}, ${aspect}`,
          d = [-c.x, 0.6 - c.y, -c.z];
        assert.ok(Math.hypot(c.x, c.z) > 4 || c.y > 3, `the camera is in the car ${at}`);
        assert.ok(!T.some((t) => hit(o, d, t)), `something hides the car ${at}`);
        for (const [k, x, , z] of g.props) {
          const n = d[0] * d[0] + d[2] * d[2],
            t = Math.max(0, Math.min(1, ((x - c.x) * d[0] + (z - c.z) * d[2]) / n));
          assert.ok(
            Math.hypot(c.x + d[0] * t - x, c.z + d[2] * t - z) > (k === 'cone' ? 0.35 : 0.7) || c.y > 2,
            `${k} stands before the camera ${at}`,
          );
        }
      }
});
