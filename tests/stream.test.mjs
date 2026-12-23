// Squares of the city come and go around the car (src/world/city/world.js). The real worker builds them here, in the same process and without a screen.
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
// worker.js talks through these two names. Its answers are handed over one by one, as slowly as a test wants
const answers = [];
globalThis.onmessage = null;
globalThis.postMessage = (m) => answers.push(m);
let ear;
globalThis.Worker = class {
  constructor(url) {
    ear = this;
    this.up = import(url.href);
  }
  async postMessage(m) {
    await this.up;
    globalThis.onmessage({ data: m });
  }
};
const THREE = await import('three/webgpu'),
  { CityWorld, BUILD, KEEP, ROOM } = await import('../src/world/city/world.js'),
  { StreetLighting } = await import('../src/render/streetlights.js'),
  { TILE, SPAN, WINDOW, placeOf } = await import('../src/world/city/grid.js'),
  { Colliders } = await import('../src/world/colliders.js'),
  { Streaks } = await import('../src/render/streaks.js'),
  { Props } = await import('../src/world/props.js'),
  { reflector } = await import('three/tsl');

const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  map = JSON.parse(fs.readFileSync('public/areas/kothrud/map.json'));
map.boards = JSON.parse(fs.readFileSync('public/areas/kothrud/boards.json'));
const scene = new THREE.Scene(),
  colliders = new Colliders(),
  lamps = new StreetLighting(),
  streaks = new Streaks(() => 0),
  props = new Props(
    JSON.parse(fs.readFileSync('public/props/props.json')),
    read('public/props/props.bin'),
    new THREE.DataArrayTexture(),
  ).pool({ scene }),
  city = new CityWorld({
    scene,
    map,
    bin: read('public/areas/kothrud/map.bin'),
    refl: reflector(),
    streaks,
    lamps,
    colliders,
    props,
  }),
  camera = new THREE.PerspectiveCamera(60, 2, 0.25, 520);
let freed = 0;
const near = (t, x, z) => CityWorld.near(t, x, z, TILE),
  rest = () => new Promise((r) => setTimeout(r)),
  hear = () => {
    while (answers.length) ear.onmessage({ data: answers.shift() });
  },
  // one picture with the car at x, z
  frame = (x, z) => {
    hear();
    camera.position.set(x, 40, z);
    camera.updateMatrixWorld();
    city.update(camera, x, z);
  },
  // pictures until nothing is left to do
  settle = async (x, z) => {
    for (let calm = 0; calm < 12; calm++) {
      await rest();
      if (answers.length || city.waiting.length || city.fresh.length || city.gone.length || city.bytes > ROOM) calm = 0;
      frame(x, z);
    }
  },
  count = () => ({
    squares: [...city.tiles.keys()].sort((a, b) => a - b).join(),
    bytes: city.bytes,
    meshes: city.group.children.length,
    solid: colliders.count,
    cells: colliders.grid.size,
    props: props.cells.reduce((n, c) => n + c.n, 0),
    trees: [...city.trees.squares.values()].reduce((n, s) => n + s.tall.length + s.low.length, 0),
    lights: streaks.squares.reduce((n, s) => n + s.n, 0),
  }),
  // everything that has to be true wherever the car is
  check = (x, z) => {
    for (const [k, t] of map.tiles.entries()) {
      if (near(t, x, z) > BUILD - 30) continue;
      const s = city.tiles.get(k);
      assert.ok(s, `square ${t.i},${t.j} is missing at ${x},${z}`);
      for (const g of s.ground) assert.equal(city.places[placeOf(g.i, g.j)], g, `lamps of ${g.i},${g.j}`);
    }
    assert.ok(city.bytes <= ROOM, `${Math.round(city.bytes / 1e6)} MB`);
    assert.equal(
      city.bytes,
      [...city.tiles.values()].reduce((n, t) => n + t.bytes, 0),
    );
  };

test('squares come and go with the car, and nothing of those that left stays behind', { timeout: 120000 }, async () => {
  const [a, b] = [
      [-5000, 1450],
      [-3050, 1600],
    ],
    stand = async ([x, z]) => {
      const there = city.ready(x, z, 210),
        pump = setInterval(hear, 1);
      await there;
      clearInterval(pump);
      await settle(x, z);
      check(x, z);
      return count();
    };
  const pump = setInterval(hear, 1);
  await city.first;
  clearInterval(pump);
  const start = await stand(a);
  assert.ok(start.squares.split(',').length < map.tiles.length, 'not the whole area stands');
  city.group.children.forEach((o) => o.geometry.addEventListener('dispose', () => freed++));
  // to the other end, with stops, and back the same way
  for (let k = 1; k <= 5; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / 5,
      z = a[1] + ((b[1] - a[1]) * k) / 5;
    await settle(x, z);
    check(x, z);
  }
  assert.ok(freed > 100, `only ${freed} meshes were freed`);
  for (let k = 4; k >= 0; k--) await settle(a[0] + ((b[0] - a[0]) * k) / 5, a[1] + ((b[1] - a[1]) * k) / 5);
  check(...a);
  // farther squares may be other ones than at the start, but what stands is whole and nothing else is left
  const end = count(),
    own = new Set(city.tiles.keys());
  assert.ok(end.meshes === [...city.tiles.values()].reduce((n, t) => n + t.meshes.length, 0));
  for (const [what, keys] of Object.entries({
    props: props.chunks.keys(),
    trees: city.trees.squares.keys(),
    solid: colliders.cells.keys(),
    lights: streaks.squares.map((s) => s.key),
  }))
    for (const k of keys) assert.ok(own.has(k), `${what} of square ${k} stayed behind`);
  for (const k of own) city.drop(k);
  city._free();
  const gone = count();
  assert.deepEqual(
    { ...gone, squares: '' },
    { squares: '', bytes: 0, meshes: 0, solid: 0, cells: 0, props: 0, trees: 0, lights: 0 },
  );
  assert.equal(city.places.filter(Boolean).length, 0);
  // and the first place looks as it did
  city.mid = [1e9, 0];
  assert.deepEqual(await stand(a), start);
});
test('a square is drawn once before it can be seen, a little at a time', async () => {
  const [x, z] = [-5000, 1450];
  for (const k of [...city.tiles.keys()].filter((k) => near(map.tiles[k], x, z) < 200)) city.drop(k);
  city.request(x, z);
  let most = 0,
    n = 0;
  for (let calm = 0; calm < 12; calm++) {
    await rest();
    if (answers.length || city.waiting.length || city.fresh.length) calm = 0;
    frame(x, z);
    n += city.warm.length;
    if (city.warm.length > 1)
      most = Math.max(
        most,
        city.warm.reduce((s, f) => s + f.bytes, 0),
      );
    for (const f of city.warm) assert.ok(f.o.visible && !f.o.frustumCulled);
    for (const f of city.fresh) assert.ok(!f.o.visible);
  }
  assert.ok(n > 20 && most <= 6e5, `${n} meshes, ${most} bytes at once`);
  for (const t of city.tiles.values())
    for (const { geometry: g } of t.meshes) {
      const { center, radius } = g.boundingSphere;
      g.computeBoundingSphere();
      assert.ok(center.distanceTo(g.boundingSphere.center) < 0.01 && Math.abs(radius - g.boundingSphere.radius) < 0.01);
    }
  for (const t of city.tiles.values()) for (const o of t.meshes) assert.ok(o.frustumCulled && !o.fresh);
});
test('in the garage its own lamps are in the window, and the street gets its place back', () => {
  const ground = [{ i: 3, j: 4, cells: new Uint8Array(22 * 22 * 8).fill(1), lights: new Float32Array(8).fill(5) }],
    p = placeOf(3, 4),
    kerb = () => city.edge.image.data[Math.floor(p / SPAN) * TILE * WINDOW + (p % SPAN) * TILE + 60 * WINDOW + 60];
  // a square whose place the garage takes
  const t = [...city.tiles.values()].find(
      (s) => s.ground.some((g) => placeOf(g.i, g.j) === p) && near(s, ...city.mid) < BUILD,
    ),
    before = t && kerb();
  city.indoors(ground);
  assert.equal(city.places[p], ground[0]);
  assert.equal(kerb(), 0);
  city.indoors(null);
  if (t) {
    assert.ok(t.ground.includes(city.places[p]));
    assert.equal(kerb(), before);
  }
  assert.ok(KEEP + BUILD <= WINDOW - TILE, 'no two squares that stand near the car share a place');
});
