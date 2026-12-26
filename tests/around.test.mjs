// Which parts of the city are open around the car: src/game/around.js, with made-up parts in a row, each 2 km long.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Around, OPEN, CLOSE, AGAIN } from '../src/game/around.js';
const row = (...ids) =>
  ids.map((id, i) => ({
    id,
    title: id,
    joins: i ? [ids[i - 1]] : [],
    box: { x0: i * 2000, x1: i * 2000 + 2000, z0: 0, z1: 1000 },
  }));
const rest = () => new Promise((r) => setTimeout(r));
// slow: parts that arrive only when they are told to
const make = (areas, slow = {}) => {
  const log = [],
    open = new Set(),
    a = new Around({
      areas,
      most: 3,
      load: async (q) => {
        log.push(`load ${q.id}`);
        await slow[q.id]?.();
        return q.id;
      },
      put: async (q, got) => {
        assert.equal(got, q.id);
        assert.ok(open.size < 3, 'no more than three at a time');
        open.add(q.id);
      },
      take: (q) => open.delete(q.id),
    });
  a.on.push(areas[0]);
  open.add(areas[0].id);
  return { a, log, open, now: () => [...open].sort().join('') };
};
test('the next part opens long before the car gets there, and only one that is far away is closed', async () => {
  const l = row('a', 'b', 'c', 'd'),
    { a, log, now } = make(l),
    go = async (from, to) => {
      const seen = [];
      for (let x = from; from < to ? x <= to : x >= to; x += from < to ? 20 : -20) {
        a.update(l[Math.min(3, Math.floor(x / 2000))], x, 500, 0.3);
        await rest();
        if (now() !== seen.at(-1)?.[1]) seen.push([x, now()]);
      }
      return seen;
    };
  const there = await go(500, 7500);
  assert.deepEqual(
    there.map((s) => s[1]),
    ['a', 'ab', 'abc', 'bc', 'bcd', 'cd'],
  );
  const b = there[1][0];
  assert.ok(b > 2000 - OPEN && b < 2000 - OPEN + 100, `opened at ${b}`);
  assert.ok(there[3][0] > 2000 + CLOSE, `closed at ${there[3][0]}`);
  assert.deepEqual(log, ['load b', 'load c', 'load d']);
  // to and fro across a border opens nothing again
  for (let i = 0; i < 5; i++) {
    await go(5500, 6500);
    await go(6500, 5500);
  }
  assert.equal(log.length, 3);
});
test('parts that do not touch are never open together', async () => {
  const [a, b] = row('a', 'b'),
    far = { ...row('c')[0], box: { x0: 2100, x1: 3000, z0: 0, z1: 1000 } };
  b.joins = [];
  const t = make([a, b, far]);
  for (let k = 0; k < 10; k++) {
    t.a.update(a, 1900, 500, 0.3);
    await rest();
  }
  assert.equal(t.now(), 'a');
  // a jump over the map: the old one goes when the car has left it
  t.a.at = { here: b, x: 3000, z: 500 };
  await t.a.open(b);
  assert.equal(t.now(), 'ab');
  t.a.tidy();
  assert.equal(t.now(), 'b');
});
test('a part that does not come is asked for again later, and nothing else suffers', async () => {
  const l = row('a', 'b');
  let up = false;
  const t = make(l, {
      b: async () => {
        if (!up) throw new Error('no network');
      },
    }),
    warn = console.warn;
  console.warn = () => {};
  try {
    for (let s = 0; s < AGAIN - 1; s += 0.3) {
      t.a.update(l[0], 1900, 500, 0.3);
      await rest();
    }
    assert.deepEqual([t.now(), t.log.length], ['a', 1]);
    await assert.rejects(t.a.open(l[1]), /no network/); // the player asks for it on the map: at once, and with an answer
    up = true;
    for (let s = 0; s < 3; s += 0.3) {
      t.a.update(l[0], 1900, 500, 0.3);
      await rest();
    }
    assert.equal(t.now(), 'ab');
  } finally {
    console.warn = warn;
  }
});
test('a jump while the next part is still on its way: it is asked for once, and what nobody needs any more stays out', async () => {
  const l = row('a', 'b', 'c', 'd');
  let come;
  const late = () => new Promise((r) => (come = r)),
    t = make(l, { b: late });
  t.a.update(l[0], 1900, 500, 0.3);
  const again = t.a.open(l[1]);
  await rest();
  assert.deepEqual(t.log, ['load b']);
  // on to the last part, before b is there
  t.a.at = { here: l[3], x: 7500, z: 500 };
  await t.a.open(l[3]);
  come();
  await again;
  t.a.tidy();
  assert.equal(t.now(), 'd');
});
test('a full house makes room, also for a jump', async () => {
  const l = row('a', 'b', 'c', 'd').map((q, i) => ({ ...q, box: { x0: i * 100, x1: i * 100 + 100, z0: 0, z1: 100 } })),
    t = make(l);
  for (let k = 0; k < 20; k++) {
    t.a.update(l[0], 50, 50, 0.3);
    await rest();
  }
  assert.equal(t.now(), 'abc', 'the nearest three, and no changing about');
  assert.equal(t.log.length, 2);
  t.a.at = { here: l[3], x: 350, z: 50 };
  await t.a.open(l[3]);
  assert.equal(t.now(), 'bcd');
});
test('a jump to the edge of a part also brings the one that is seen from there', () => {
  const square = (id, x0, x1, joins = []) => ({
      id,
      joins,
      box: { x0: 0, x1: 4000, z0: 0, z1: 1000 }, // they overlap, as those of parts that wrap around each other
      play: [[x0, 0], [x1, 0], [x1, 1000], [x0, 1000]], // prettier-ignore
    }),
    l = [square('a', 0, 1000), square('b', 1000, 2000, ['a']), square('c', 2000, 3000, ['b']), square('d', 0, 1000)],
    { a } = make(l),
    ids = (area, x) => a.seen(area, x, 500).map((q) => q.id);
  assert.deepEqual(ids(l[0], 500), []);
  assert.deepEqual(ids(l[0], 900), ['b']);
  assert.deepEqual(ids(l[1], 1900), ['c']);
  assert.deepEqual(ids(l[1], 1100), ['a'], 'not one that this part does not touch');
});
