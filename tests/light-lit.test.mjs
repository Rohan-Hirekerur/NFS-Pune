// The light that was worked out beforehand on its way into the game: out of the file (worker.js), into the window around the car (lit.js), and which lamps the
// ground is left with. Without a screen: what would go to the graphics chip is written down here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.self ??= globalThis;
globalThis.location ??= new URL('http://localhost/');
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const anything = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything),
  apply: () => anything,
  set: () => true,
});
globalThis.document ??= {
  createElement: () => ({ getContext: () => anything, addEventListener() {}, removeEventListener() {} }),
  createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }),
};
const answers = [];
globalThis.onmessage = null;
globalThis.postMessage = (m) => answers.push(m);
const { BAKED, MOST, TILE, GRID, half, squareOf } = await import('../src/world/city/grid.js'),
  { pack, SOFT, SHADE, AIR, LAYERS, LEVELS } = await import('../src/world/city/light-file.js'),
  { StreetLighting } = await import('../src/render/streetlights.js'),
  { BakedLight, WIDE } = await import('../src/render/light.js'),
  { Lit, LIT } = await import('../src/world/city/lit.js'),
  { CityWorld, KEEP } = await import('../src/world/city/world.js'),
  { Streaks } = await import('../src/render/streaks.js'),
  { reflector } = await import('three/tsl'),
  { DataUtils, Scene } = await import('three/webgpu');
await import('../src/world/city/worker.js');
const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  flat = (i, j, v) => ({
    i,
    j,
    soft: new Uint8Array(SOFT * SOFT * 3).fill(v),
    shade: new Uint8Array(SHADE * SHADE).fill(200),
    air: new Uint8Array(AIR * AIR * 4 * LAYERS).fill(v),
  }),
  tell = async (m) => {
    answers.length = 0;
    globalThis.onmessage({ data: m });
    while (m.order && !answers.at(-1)?.done) await new Promise((r) => setTimeout(r, 1));
    return answers;
  },
  area = JSON.parse(fs.readFileSync('public/areas/index.json')).find((a) => a.id === 'deccan'),
  [i, j] = squareOf(-540, -60);

test('the worker hands over a square with its light, and one without says so', async () => {
  const [o] = await tell({ open: { id: area.id, rank: 0, json: read(`public/${area.map}.json`), bin: read(`public/${area.map}.bin`), boards: JSON.parse(fs.readFileSync(`public/${area.boards}`)) } }); // prettier-ignore
  assert.ok(o.map);
  const file = pack([flat(i, j, 40), flat(i + 1, j, 40)]);
  await tell({ light: { id: area.id, file: file.buffer } });
  const got = [...(await tell({ order: [['ground', i, j], ['light', i, j], ['light', i + 5, j], ['done']] }))]; // prettier-ignore
  const [{ ground }, { light }, none] = got;
  assert.deepEqual({ ...none.light, ms: 0 }, { i: i + 5, j, ms: 0 });
  assert.equal(light.ground.length, LEVELS);
  assert.ok(light.ground[0].length === SHADE * SHADE * 4 && light.ground[0][3] === 200);
  assert.ok(light.high.every((h) => Math.abs(DataUtils.fromHalfFloat(h)) < 60));
  assert.ok(new Set(light.high).size > 5, 'the ground of Pune is not flat');
  // the lamps of the street stay, those of the shops are in the light
  assert.ok(light.few.lights.length < ground.lights.length && light.few.lights.length > 0);
  for (let k = 0; k < light.few.cells.length; k += MOST) assert.ok(light.few.cells[k] >= BAKED);
  assert.ok(ground.cells.every((c) => c < BAKED));
  assert.equal(ground.few, undefined);
});
test('a file that is none leaves the city with its lamps', async () => {
  const [a] = await tell({ light: { id: area.id, file: new TextEncoder().encode('<!doctype html>').buffer } });
  assert.match(a.error, /deccan has only its lamps/);
});

const glow = (a, b, n) => ({ i: a, j: b, few: { cells: new Uint8Array(22 * 22 * MOST).fill(n), lights: new Float32Array(8) }, ground: [], air: null, high: null }), // prettier-ignore
  window = () => {
    const said = [],
      put = [],
      lit = new Lit({ put: (a, b) => put.push(`${a},${b}`) }, (a, b) => said.push(`${a},${b}`));
    return { lit, said, put };
  };
test('one square for each picture, and its lamps change in the same one', () => {
  const { lit, said, put } = window();
  lit.hear(glow(3, 4, 1));
  lit.hear(glow(4, 4, 2));
  assert.equal(lit.few(3, 4), null);
  assert.ok(lit.next());
  assert.deepEqual([put, said], [['3,4'], ['3,4']]);
  assert.equal(lit.few(3, 4).cells[0], 1);
  assert.equal(lit.few(4, 4), null);
  assert.ok(lit.next() && !lit.next());
});
test('a square whose place in the window is taken goes back to its lamps, and is asked for again', () => {
  const { lit, said } = window();
  lit.hear(glow(3, 4, 1));
  lit.next();
  lit.hear(glow(3 + WIDE, 4, 2));
  lit.next();
  assert.deepEqual(said, ['3,4', '3,4', `${3 + WIDE},4`]);
  assert.equal(lit.few(3, 4), null);
  assert.ok(!lit.has('3,4') && lit.has(`${3 + WIDE},4`));
  // it can only happen to squares that are both farther away than one sees
  assert.ok(2 * LIT < (WIDE - 1) * TILE && LIT > 430);
});
test('what is there stays until something newer comes, also when that is nothing', () => {
  const { lit, said } = window();
  lit.hear(glow(3, 4, 1));
  lit.next();
  lit.forget((l) => l.i === 3);
  assert.ok(!lit.has('3,4') && lit.few(3, 4));
  lit.hear({ i: 3, j: 4 });
  assert.ok(lit.has('3,4'));
  assert.equal(lit.few(3, 4), null);
  assert.deepEqual(said, ['3,4', '3,4']);
});
test('only the piece of a texture that is new goes to the graphics chip, and it lands in the right place', () => {
  const calls = [],
    textures = new Map(),
    baked = new BakedLight({
      initTexture: (t) => textures.set(t, { texture: t }),
      backend: {
        get: (t) => textures.get(t) ?? {},
        device: { queue: { writeTexture: (to, data, how, size) => calls.push({ to, data, how, size }) } },
      },
    });
  baked.put(-1, 9, {
    ground: Array.from({ length: LEVELS }, (_, l) => new Uint8Array((SHADE >> l) ** 2 * 4)),
    air: new Uint8Array(AIR * AIR * 4 * LAYERS),
    high: new Uint16Array(AIR * AIR),
  });
  assert.deepEqual(calls.map((c) => [...c.to.origin, c.to.mipLevel, ...c.size]), [[1792, 256, 0, 0, 256, 256, 1], [896, 128, 0, 1, 128, 128, 1], [448, 64, 0, 2, 64, 64, 1], [224, 32, 0, 3, 32, 32, 1], [112, 16, 0, 4, 16, 16, 1], [448, 64, 0, 0, 64, 64, 4], [448, 64, 0, 0, 64, 64, 1]]); // prettier-ignore
  for (const { data, how, size } of calls) assert.equal(how.bytesPerRow * size[1] * size[2], data.byteLength);
  // the lamps too: the numbers and the places of one square
  calls.length = 0;
  const S = new StreetLighting();
  S.baked = baked;
  S.put(2, 3, { cells: new Uint8Array(22 * 22 * MOST).fill(3), lights: new Float32Array(24).fill(21) });
  assert.deepEqual(calls.map((c) => [...c.to.origin, ...c.size]), [[2 * 22 * MOST * 2, 66, 0, 22 * MOST * 2, 22, 1]]); // prettier-ignore
  assert.equal(calls[0].how.bytesPerRow * 22, calls[0].data.byteLength);
  assert.ok(calls[0].data.every((v, k) => k % 8 !== 3 || v === half(21)));
});

// A city without houses: only its lamps and its light. order: what it last asked the worker for. found: whether there is a file with light
const town = async (found) => {
  // the pictures of roads and walls never arrive, and nobody looks at them here
  globalThis.fetch = (file) =>
    file.startsWith('/tex/')
      ? new Promise(() => {})
      : Promise.resolve({ ok: found, status: 404, arrayBuffer: async () => new ArrayBuffer(8) });
  const sent = [],
    builder = { order: (o) => (builder.last = o), close() {}, worker: { postMessage: (m) => sent.push(m) }, last: [] },
    lamps = new StreetLighting(),
    put = [];
  lamps.baked = { put: (a, b) => put.push(`${a},${b}`), write() {} };
  const city = new CityWorld({ scene: new Scene(), builder, refl: reflector(), streaks: new Streaks(() => 0), lamps, colliders: {} }); // prettier-ignore
  city.sheets[0].show = async () => {};
  city.mid = [40, 60];
  const box = { x0: -920, z0: -900, x1: 3000, z1: 1000 };
  await city.add({ id: 'a', map: 'map/a' }, { box, play: [], bars: [], tiles: [] }).light;
  const cells = (n) => new Uint8Array(22 * 22 * MOST).fill(n),
    // nine lamps, each as red as its number
    lights = Float32Array.from({ length: 9 * 8 }, (_, k) => [40, 5, 60, 20, (k >> 3) + 1, 0, 0, 1.7][k % 8]),
    camera = { position: { x: 40, y: 5, z: 60 } };
  city.trees.update = () => {};
  return {
    city,
    lights,
    put,
    sent,
    asked: (what) => builder.last.filter((o) => o[0] === what).map((o) => o.slice(1).join()),
    ground: (a, b) => city._hear({ ground: { i: a, j: b, cells: cells(5), lights } }),
    light: (a, b) => city._hear({ light: { i: a, j: b, few: { cells: cells(9), lights } } }),
    frame: (x = 40, z = 60) => city.update(camera, x, z),
    // the number of the first lamp in a patch of the square, as the ground reads it
    first: (a, b) => DataUtils.fromHalfFloat(lamps.list[((((b % 11) + 11) % 11) * 22 * 242 + (((a % 11) + 11) % 11) * 22) * MOST * 8 + 4]), // prettier-ignore
  };
};
test('the city asks for light only as far as one sees, and shines with its lamps until it is there', async () => {
  const t = await town(true),
    [a, b] = squareOf(40, 60);
  assert.equal(t.sent[0].light.id, 'a');
  const [near, far] = ['light', 'ground'].map((w) => t.asked(w));
  assert.ok(near.includes(`${a},${b}`) && near.length > 30 && near.length < far.length, `${near.length} and ${far.length}`); // prettier-ignore
  t.ground(a, b);
  assert.equal(t.first(a, b), 5);
  t.light(a, b);
  assert.equal(t.first(a, b), 5, 'not before the pictures are there');
  t.frame();
  assert.deepEqual([t.first(a, b), t.put.length], [9, 1]);
  // the same when the light is there before the lamps are
  t.light(a + 1, b);
  t.frame();
  t.ground(a + 1, b);
  assert.equal(t.first(a + 1, b), 9);
  t.city.request(40, 60);
  assert.ok(!t.asked('light').includes(`${a},${b}`), 'nothing is asked for twice');
  // off and on again, to compare
  t.city.bake(false);
  assert.equal(t.first(a, b), 5);
  t.city.bake(true);
  assert.equal(t.first(a, b), 9);
  // the garage has its own lamps only, and the street gets its light back
  t.city.indoors([{ i: 3, j: 40, cells: new Uint8Array(22 * 22 * MOST).fill(2), lights: t.lights }]);
  assert.deepEqual([t.first(3, 40), t.first(a, b)], [2, 0]);
  t.city.indoors(null);
  assert.deepEqual([t.first(3, 40), t.first(a, b), t.first(a + 1, b)], [0, 9, 9]);
  // far away nothing of it stays
  t.frame(40 + KEEP + 2 * TILE, 60);
  assert.equal(t.first(a, b), 0);
});
test('without a file with light nobody asks for any', async (q) => {
  q.mock.method(console, 'warn', () => {});
  const t = await town(false),
    [a, b] = squareOf(40, 60);
  assert.equal(t.sent.length, 0);
  assert.deepEqual(t.asked('light'), []);
  t.ground(a, b);
  t.frame();
  assert.equal(t.first(a, b), 5);
});
