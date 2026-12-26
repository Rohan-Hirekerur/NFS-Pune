// The drizzle: when it rains and how much, where the drops are, what keeps them off the street, and the player's choice. Without any drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FALL, Shelter, Weather, roofs, under } from '../src/game/weather.js';
import { Choices, DRIZZLE } from '../src/game/choices.js';
import { Deck } from '../src/game/deck.js';

const STEP = 1 / 30,
  // lets time go by, and calls look(seconds, rain) after every step
  run = (w, seconds, wish, look = () => {}, moves = true) => {
    for (let t = STEP; t < seconds + 1e-6; t += STEP) look(t, w.update(STEP, moves ? STEP : 0, wish));
  },
  row =
    (s = 1) =>
    () =>
      (s = (s * 16807) % 2147483647) / 2147483647,
  map = (f) => JSON.parse(fs.readFileSync(new URL(`../public/${f}.json`, import.meta.url)));

test('switched off it never rains, and nothing moves', () => {
  const w = new Weather(row());
  run(w, 3600, 'off', (_, rain) => assert.equal(rain, 0));
  assert.deepEqual([w.gone, w.fallen, w.time], [[0, 0], FALL.map(() => 0), 0]);
});

test('switched on it rains at once and does not stop, switched off it is over at once', () => {
  const w = new Weather(row());
  run(w, 2, 'on');
  assert.equal(w.rain, 1);
  run(w, 3600, 'on', (_, rain) => assert.equal(rain, 1));
  run(w, 2, 'off');
  assert.equal(w.rain, 0);
});

test('a choice made while the street stands still counts too, but no drop moves', () => {
  const w = new Weather(row());
  run(w, 2, 'on', undefined, false);
  assert.equal(w.rain, 1);
  assert.deepEqual(
    w.fallen,
    FALL.map(() => 0),
  );
  const s = new Weather(row());
  run(s, 3600, 'sometimes', undefined, false);
  assert.equal(s.rain, 0, 'the clock of the weather stands still as well');
});

test('now and then: minutes dry, a few minutes of drizzle, and it comes and goes in about 20 seconds', () => {
  for (const seed of [1, 7, 99]) {
    const w = new Weather(row(seed)),
      spells = [];
    let was = 0,
      since = 0,
      full = 0;
    run(w, 3 * 3600, 'sometimes', (t, rain) => {
      assert.ok(rain >= 0 && rain <= 1 && Math.abs(rain - was) < STEP / 15, `${was} to ${rain}`);
      full += rain === 1 ? STEP : 0;
      if (!was !== !rain) {
        spells.push({ wet: !rain, s: t - since });
        since = t;
      }
      was = rain;
    });
    assert.ok(!spells[0].wet && spells[0].s < 60, 'one soon sees what the choice does');
    for (const { wet, s } of spells.slice(1)) assert.ok(wet ? s > 110 && s < 310 : s > 150 && s < 430, `${wet} ${s}`);
    assert.ok(spells.length > 15, `${spells.length} changes in three hours`);
    assert.ok(full > 1800 && full < 3 * 1800, `${full} s of rain in three hours`);
  }
});

test('rain that was chosen while it rains goes on without a gap', () => {
  const w = new Weather(row());
  run(w, 2, 'on');
  run(w, 60, 'sometimes', (_, rain) => assert.equal(rain, 1));
});

test('drops fall, larger ones faster, and the breeze is light and never jumps', () => {
  const w = new Weather(row());
  let was = null;
  run(w, 600, 'on', () => {
    const [x, z] = w.wind;
    assert.ok(Math.hypot(x, z) < 1.5);
    if (was) assert.ok(Math.hypot(x - was[0], z - was[1]) < 0.05);
    was = [x, z];
  });
  w.fallen.forEach((f, i) => assert.ok(Math.abs(f / 600 - FALL[i]) < 0.1));
  assert.ok(FALL.every((f, i) => !i || f > FALL[i - 1]));
});

test('it stays dry under both flyovers of Karve Road and under the metro, and rains beside and above them', () => {
  const json = map('areas/karve-road/map'),
    all = roofs(json);
  for (const d of json.decks) {
    const deck = new Deck(d);
    let n = 0;
    for (let s = 40; s < deck.L - 40; s += 15) {
      const g = deck.segs.findLast((q) => q.s <= s),
        [x, z] = [g.x + g.tx * (s - g.s), g.z + g.tz * (s - g.s)],
        y = deck.height(s),
        own = roofs({ decks: [d] });
      assert.ok(under(own, x, y - 3, z), `${s} m`);
      assert.ok(!under(own, x, y + 0.5, z), `the road up there is wet, ${s} m`);
      assert.ok(!under(own, x - g.tz * (d.half + 6), y - 3, z + g.tx * (d.half + 6)), `beside it, ${s} m`);
      n++;
    }
    assert.ok(n > 10);
  }
  const tracks = json.landmarks.filter((l) => l.k === 'metro');
  assert.ok(tracks.length > 20);
  for (const l of tracks)
    for (let i = 2; i < l.p.length; i += 2) {
      const mid = (k) => (l.p[i + k] + l.p[i + k - 2]) / 2;
      assert.ok(under(all, mid(0), l.top[i / 2] - 5, mid(1)), `${l.x}, ${l.z}`);
    }
  assert.ok(roofs(map('map/pune')).length >= 15, 'the metro over JM Road, which has no heights in the map');
});

test('the nearest roofs are found, few enough, also when parts of the city come and go', () => {
  const karve = { json: map('areas/karve-road/map') },
    deccan = { json: map('map/pune') },
    town = { parts: [deccan] },
    s = new Shelter(town),
    p = [-1463.3, 1254.8]; // Nal Stop: road, flyover, metro
  assert.equal(s.near(...p, 16, 6).length, 0);
  town.parts = [deccan, karve];
  const near = s.near(...p, 16, 6);
  assert.ok(near.length >= 2 && near.length <= 6);
  let most = 0;
  for (const json of [karve.json, deccan.json])
    for (const l of json.landmarks) if (l.k === 'metro') most = Math.max(most, s.near(l.x, l.z, 16, 99).length);
  assert.ok(most <= 6, `${most} pieces at one place, more than the drops know`);
  town.parts = [deccan];
  assert.equal(s.near(...p, 16, 6).length, 0);
  assert.equal(s.known.size, 1);
});

test('the setting: now and then for a new player, what was chosen is kept on the device, and nonsense falls back to the first', () => {
  const kept = {},
    store = { get: () => kept, set: (v) => Object.assign(kept, v) },
    places = [{ id: 'one' }],
    c = new Choices(places, store);
  assert.equal(c.drizzle, 'sometimes');
  assert.deepEqual(
    DRIZZLE.map((q) => q[0]),
    ['off', 'sometimes', 'on'],
  );
  for (const [, name, text] of DRIZZLE) assert.ok(name && text.length > 10);
  c.set({ drizzle: 'off' });
  assert.equal(new Choices(places, store).drizzle, 'off', 'whoever wants it dry keeps it dry');
  assert.equal(new Choices(places, { get: () => ({ drizzle: 'storm' }) }).drizzle, 'sometimes');
});
