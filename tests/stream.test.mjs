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
  { Builder } = await import('../src/world/city/builder.js'),
  { StreetLighting } = await import('../src/render/streetlights.js'),
  { TILE, GRID, SPAN, WINDOW, placeOf, squareOf } = await import('../src/world/city/grid.js'),
  { Colliders } = await import('../src/world/colliders.js'),
  { Streaks } = await import('../src/render/streaks.js'),
  { Props } = await import('../src/world/props.js'),
  { reflector } = await import('three/tsl');

const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  list = JSON.parse(fs.readFileSync('public/areas/index.json')),
  builder = new Builder(),
  // opens a part of the city, as the page does
  open = async (id) => {
    const area = list.find((a) => a.id === id),
      { map } = await builder.open(
        area,
        read(`public/${area.map}.json`),
        read(`public/${area.map}.bin`),
        JSON.parse(fs.readFileSync(`public/${area.boards}`)),
      );
    return city.add(area, map);
  };
const scene = new THREE.Scene(),
  colliders = new Colliders(),
  lamps = new StreetLighting(),
  streaks = new Streaks(() => 0),
  props = new Props(
    JSON.parse(fs.readFileSync('public/props/props.json')),
    read('public/props/props.bin'),
    new THREE.DataArrayTexture(),
  ).pool({ scene }),
  city = new CityWorld({ scene, builder, refl: reflector(), streaks, lamps, colliders, props }),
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
    squares: [...city.tiles.keys()].sort().join(),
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
    for (const { id, map } of city.parts.values())
      for (const [k, t] of map.tiles.entries())
        if (near(t, x, z) <= BUILD - 30)
          assert.ok(city.tiles.has(`${id}/${k}`), `${id}: square ${t.i},${t.j} is missing at ${x},${z}`);
    const [i, j] = squareOf(x, z);
    for (let a = i - 6; a <= i + 6; a++)
      for (let b = j - 6; b <= j + 6; b++) {
        if (near({ x: GRID.x0 + a * TILE, z: GRID.z0 + b * TILE }, x, z) > BUILD - 30) continue;
        const g = city.grounds.get(`${a},${b}`);
        assert.ok(g && city.places[placeOf(a, b)] === g, `the lamps of ${a},${b} are missing at ${x},${z}`);
      }
    assert.ok(city.bytes <= ROOM, `${Math.round(city.bytes / 1e6)} MB`);
    assert.equal(
      city.bytes,
      [...city.tiles.values()].reduce((n, t) => n + t.bytes, 0),
    );
  };

// one triangle, as buildTile gives it
const tri = () => ({
  p: new Float32Array(9),
  n: new Int8Array(12),
  i: Uint16Array.from([0, 1, 2]),
  uv: new Float32Array(6),
  g: new Float32Array(3),
});
test(
  'squares come and go with the car, and nothing of those that left stays behind',
  { timeout: 120000 },
  async (q) => {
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
    q.after(() => clearInterval(pump)); // or a test that fails never ends
    const { map } = await open('kothrud');
    clearInterval(pump);
    const start = await stand(a);
    assert.ok(start.squares.split(',').length < map.tiles.length, 'not the whole area stands');
    const painted = [...city.tiles.values()].filter((t) => t.meshes.some((o) => o.name === 'board')).length;
    assert.ok(painted > 5, `only ${painted} squares have road boards, notices or hoardings`); // they once got lost on the way to the worker, and nobody noticed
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
    city.free();
    const gone = count();
    assert.deepEqual(
      { ...gone, squares: '' },
      { squares: '', bytes: 0, meshes: 0, solid: 0, cells: 0, props: 0, trees: 0, lights: 0 },
    );
    // and the first place looks as it did
    city.mid = [1e9, 0];
    assert.deepEqual(await stand(a), start);
  },
);
test('a square is drawn once before it can be seen, a little at a time', async () => {
  const [x, z] = [-5000, 1450];
  for (const k of [...city.tiles.keys()].filter((k) => near(city.tiles.get(k), x, z) < 200)) city.drop(k);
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
  // the square whose place the garage takes
  const street = city.places[p],
    before = kerb();
  assert.ok(near(street, ...city.mid) < BUILD);
  city.indoors(ground);
  assert.equal(city.places[p], ground[0]);
  assert.equal(kerb(), 0);
  city.indoors(null);
  assert.equal(city.places[p], street);
  assert.equal(kerb(), before);
  assert.ok(KEEP + BUILD <= WINDOW - TILE, 'no two squares that stand near the car share a place');
});
test('another part of the city opens beside the first one, and leaves nothing behind when it closes', async (q) => {
  const pump = setInterval(hear, 1),
    here = [-5000, 1450],
    there = [-481, 404];
  q.after(() => clearInterval(pump));
  await settle(...here);
  const garage = { meshes: [], props: [], glow: new Float32Array(0) };
  city.stand(
    'garage',
    { ...garage, meshes: [{ ...tri(), mat: 'board', uv: new Float32Array(6).fill(0.75) }] },
    0,
    5000,
    20,
  );
  await open('deccan');
  assert.deepEqual([...city.parts.keys()], ['kothrud', 'deccan']);
  await city.ready(...there, 210);
  await settle(...there);
  check(...there);
  const boards = (id) => city.sheets.find((q) => q.part === id).mats.board;
  let seen = 0;
  for (const [k, t] of city.tiles)
    for (const o of t.meshes)
      if (o.name === 'board' && t.part) {
        assert.equal(o.material, boards(t.part), `${k} shows the boards of another part`);
        seen++;
      }
  assert.ok(seen > 5, `${seen} squares with road boards, notices or hoardings`);
  assert.equal(city.tiles.get('garage').meshes[0].material, boards('kothrud'));
  // the picture in the garage is as many pixels below the top of either sheet, though the sheets differ in height
  const down = (id) =>
      (1 - city.tiles.get('garage').meshes[0].geometry.attributes.uv.getY(0)) * city.parts.get(id).map.boards.size[1],
    hung = down('kothrud');
  assert.notEqual(city.parts.get('kothrud').map.boards.size[1], city.parts.get('deccan').map.boards.size[1]);
  city.close('kothrud');
  assert.ok(Math.abs(down('deccan') - hung) < 0.01, `${down('deccan')} pixels down instead of ${hung}`);
  await settle(...there);
  check(...there);
  assert.ok([...city.tiles.values()].every((t) => t.part !== 'kothrud'));
  assert.equal(city.tiles.get('garage').meshes[0].material, boards('deccan'), 'the garage keeps its boards');
  assert.equal(city.sheets.filter((q) => !q.part).length, 2);
  // the other way round: back to where it began, with only Kothrud open
  await open('kothrud');
  await city.ready(...here, 210);
  city.close('deccan');
  await settle(...here);
  check(...here);
  assert.ok([...city.tiles.values()].every((t) => t.part !== 'deccan'));
  clearInterval(pump);
  for (const k of [...city.tiles.keys()]) city.drop(k);
  assert.deepEqual([city.bytes, city.group.children.length, colliders.count], [0, 0, 0]);
});
