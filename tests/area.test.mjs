import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { writeTodo, readTodo } from '../tools/area/todo.mjs';
import { bridges, naming, roadNames, publicPlaces } from '../tools/area/auto.mjs';
import { keyPlaces } from '../tools/area/known.mjs';
import { s2token } from '../tools/area/sources.mjs';
import { KIND, SIGNS, signFor } from '../tools/city/brands.mjs';
import { readArea, toLL, toXZ } from '../tools/area/world.mjs';
const area = { km: 1, buildings: 2, shops: 1, signals: 0, streets: 2, marathi: 1, boards: 1, public: 0 },
  F = (id, what, fix = 'Do this.') => ({ id, part: 'roads', weight: 1, what, now: 'As it is.', fix, at: [10, 20] }),
  write = (findings, before) => writeTodo({ id: 'x', title: 'X', area, findings, date: 'today' }, before);
test('ticks, notes under an item and our own notes stay when the list is written again', () => {
  const a = write([F('one', 'First'), F('two', 'Second', 'Do that.'), F('three', 'Third')]);
  assert.equal(a.open, 3);
  const edited = a.text
    .replace(/- \[ \] \*\*Second/, '- [x] **Second')
    .replace(/(<!-- one -->)/, '$1\n  - looked at it, needs a photo')
    .replace('(Anything we notice while driving goes here.)', '- the bakery is on the other side');
  const b = write([F('one', 'First, reworded'), F('two', 'Second', 'Do that.')], edited);
  assert.equal(b.open, 1);
  assert.match(b.text, /- \[x\] \*\*Second/);
  assert.match(b.text, /First, reworded[^\n]*\n(\s+- Fix[^\n]*\n)?\s+- looked at it, needs a photo/);
  assert.match(b.text, /## Done\n\n- \[x\] [^\n]*Third/);
  assert.match(b.text, /the bakery is on the other side/);
  assert.equal(
    write([F('one', 'First, reworded'), F('two', 'Second', 'Do that.')], b.text).text,
    b.text,
    'writing twice changes nothing',
  );
  assert.deepEqual([...readTodo(b.text).ticks].sort(), ['three', 'two']);
});
test('a bridge over a stream lies flat, one over a road is left out together with its ramps', () => {
  const P = new Map([
      [1, [0, 0]],
      [2, [10, 0]],
      [3, [30, 0]],
      [4, [40, 0]],
      [5, [20, -20]],
      [6, [20, 20]],
      [7, [0, 50]],
      [8, [30, 50]],
      [9, [15, 40]],
      [10, [15, 60]],
    ]),
    pts = (w) => w.nodes.map((n) => P.get(n)),
    W = (id, nodes, tags) => ({ id, nodes, tags });
  const r = bridges(
    [
      W(1, [1, 2], { highway: 'primary', bridge: 'yes', layer: '1' }),
      W(2, [2, 3], { highway: 'primary', bridge: 'yes', layer: '1' }),
      W(3, [3, 4], { highway: 'primary' }),
      W(4, [5, 6], { highway: 'secondary' }),
      W(5, [7, 8], { highway: 'residential', bridge: 'yes', layer: '1' }),
      W(6, [9, 10], { waterway: 'stream' }),
    ],
    pts,
  );
  assert.deepEqual([...r.flat], [5]);
  assert.deepEqual(r.high.map((q) => q.w.id).sort(), [1, 2]);
});
test('names: Marathi first where the map has it, and businesses never get a real name', () => {
  assert.deepEqual(naming({ name: 'Paud Road', 'name:mr': 'पौड रस्ता' }), ['पौड रस्ता', 'Paud Road']);
  assert.deepEqual(naming({ name: 'शनिवार वाडा', 'name:en': 'Shaniwar Wada' }), ['शनिवार वाडा', 'Shaniwar Wada']);
  assert.equal(roadNames([{ tags: { highway: 'residential', name: 'Lane 12' } }]).get('Lane 12')[0], 'गल्ली क्र. १२');
  const { keep } = publicPlaces([
    { tags: { name: 'A Library', 'name:mr': 'ग्रंथालय', amenity: 'library' }, at: [0, 0] },
    { tags: { name: 'B Cafe', 'name:mr': 'कॅफे', amenity: 'cafe' }, at: [200, 0] },
    { tags: { name: 'C Hospital', 'name:mr': 'रुग्णालय', amenity: 'hospital' }, at: [400, 0] },
  ]);
  assert.deepEqual(
    keep.map((k) => k.en),
    ['A LIBRARY'],
  );
});
test('what an area is known for comes first on its list, without banks, suburbs and places outside', () => {
  const [lon, lat] = toLL(0, 0),
    P = (id, en, kind, x = 0) => ({ id, en, mr: '', kinds: [kind], links: 3, lon: toLL(x, 0)[0], lat }),
    play = [
      [-600, -600],
      [600, -600],
      [600, 600],
      [-600, 600],
    ],
    l = keyPlaces(
      [
        P('Q1', 'Theatre', 'theatre building'),
        P('Q2', 'Peth', 'neighborhood'),
        P('Q3', 'Fort', 'fort', 1100),
        P('Q4', 'Garden', 'garden', 720),
      ],
      play,
      'X',
    );
  assert.ok(Number.isFinite(lon));
  assert.deepEqual(
    l.map((f) => f.id),
    ['key-places', 'known-Q1'],
  );
  assert.match(l[0].now, /Just outside the edge: Garden, 120 m/);
  assert.equal(keyPlaces(null, play, 'X').length, 1);
  const t = write([F('one', 'First'), ...l]).text;
  assert.ok(
    t.includes('<!-- key-places -->') &&
      readTodo(t.replace(/- \[ \] (.*key-places)/, '- [x] $1')).ticks.has('key-places'),
  );
});
test('all areas share one origin, one height and one grid', () => {
  const [lon, lat] = toLL(1234, -567),
    [x, z] = toXZ(lon, lat);
  assert.ok(Math.abs(x - 1234) < 1e-6 && Math.abs(z + 567) < 1e-6);
  assert.equal(s2token(18.5205, 73.845), '3bc2c');
  for (const id of fs.readdirSync(new URL('../areas/', import.meta.url)).filter((d) => !d.includes('.'))) {
    const { box: b, play } = readArea(id);
    assert.ok((b.x0 + 920) % 128 === 0 && (b.z0 + 900) % 128 === 0, id);
    assert.ok(
      play.every(([x, z]) => x > b.x0 + 85 && x < b.x1 - 85 && z > b.z0 + 85 && z < b.z1 - 85),
      id,
    );
  }
});
test('the tools know no area by name: what is special about one belongs in its area.json', () => {
  const names = fs.readdirSync(new URL('../areas/', import.meta.url)).filter((d) => !d.includes('.') && d !== 'deccan'),
    code = [
      'area.mjs',
      'build-city.mjs',
      ...fs.readdirSync(new URL('../tools/area/', import.meta.url)).map((f) => `area/${f}`),
    ];
  for (const f of code) {
    const t = fs
      .readFileSync(new URL(`../tools/${f}`, import.meta.url), 'utf8')
      .split('\n')
      .filter((l) => !l.startsWith('//'))
      .join('\n')
      .toLowerCase();
    for (const n of names) assert.ok(!t.includes(n), `${f} mentions ${n}`);
  }
});

test('every kind of shop on a map gets a board, also under a name that nobody knows', () => {
  for (const [kind, cat] of Object.entries({ ...KIND, unheardof: 'office' }))
    for (const r of [0, 0.5, 0.999]) {
      const s = SIGNS[signFor('Dharampeth Mahila Multistate', kind, r)];
      assert.equal(s?.cat, cat, `${kind} hangs up ${s?.en}`);
    }
  assert.equal(SIGNS[signFor('Coop Society', 'bank', 0.3)].en, 'MUTHA CO-OP BANK LTD.');
});
