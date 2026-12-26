// What gives way when a car hits it (src/world/give.js): it leaves its square with everything that belongs to it, comes to rest somewhere sensible, and returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GIVES } from '../src/world/give.js';
import { lives } from '../src/world/folk.js';
import { CarPhysics } from '../src/vehicle/physics.js';
import { CARS } from '../src/vehicle/cars.js';
import { E } from '../src/world/city/emitters.js';
import { CELL, FINE, GRID, MOST, SPAN, TILE, placeOf } from '../src/world/city/grid.js';
import { THREE, city, colliders, ground, lamps, open, props, stand, wreck } from './stage.mjs';
const { LIT } = await import('../src/render/streetlights.js'),
  { DataUtils } = THREE;
const HERE = [-481, 404],
  DT = 1 / 60;
await open('deccan');
await stand(...HERE);
const tiles = [...city.tiles.values()],
  things = tiles.flatMap((t) => t.things),
  of = (kind) => things.filter((q) => q.kind === kind),
  solid = new Set([...colliders.grid.values()].flat()),
  posts = (q) => [...solid].filter((o) => o.thing === q),
  push = (q, v, w) => {
    const ux = Math.cos(w) * v,
      uz = Math.sin(w) * v;
    return wreck.hit(q, { ux, uz, x: q.x - Math.cos(w) * 0.5, z: q.z - Math.sin(w) * 0.5 });
  },
  still = () => {
    let s = 0;
    for (; s < 12 && (wreck.due.length || [...wreck.bodies.values()].some((o) => !o.rest)); s += DT)
      wreck.update(DT, [], null, 0, []);
    return s;
  },
  // the places of the lamps that shine on a square, as the graphics chip reads them
  burning = ({ i, j }) => {
    const side = SPAN * FINE,
      p = placeOf(i, j),
      found = new Map();
    for (let b = 0; b < FINE; b++)
      for (let a = 0; a < FINE; a++)
        for (let m = 0; m < MOST; m++) {
          const o = (((Math.floor(p / SPAN) * FINE + b) * side + (p % SPAN) * FINE + a) * MOST + m) * 8,
            [x, , z, far] = Array.from(lamps.list.subarray(o, o + 4), DataUtils.fromHalfFloat);
          if (!(far % LIT)) break;
          const at = [GRID.x0 + i * TILE + (a + 0.5) * CELL + x, GRID.z0 + j * TILE + (b + 0.5) * CELL + z];
          found.set(at.map((v) => v.toFixed(1)).join(), at);
        }
    return [...found.values()];
  },
  // everything that a broken thing changes in the picture
  picture = () => ({
    drawn: tiles.map((t) => t.meshes.map((o) => o.geometry.index.array.slice())),
    glow: tiles.map((t) => t.glow.slice()),
    lamps: lamps.list.slice(),
    props: props.cells.map((c) => c.d.slice()),
  });

test('every kind that gives way stands in the city, with posts of its own', () => {
  for (const kind of Object.keys(GIVES)) {
    if (kind === 'mini') continue; // none is parked in the street yet
    assert.ok(of(kind).length, `no ${kind}`);
  }
  const n = new Map();
  for (const o of solid) if (o.thing) n.set(o.thing, (n.get(o.thing) ?? 0) + 1);
  for (const q of things) {
    if (q.kind === 'dog') continue; // the car never met them, and they leap aside anyway
    assert.ok(n.get(q) >= 1, `${q.kind} at ${q.x},${q.z} has no post`);
    if (!lives(q.kind)) assert.ok(q.kg > 0 && q.of, q.kind);
  }
  for (const o of solid)
    if (o.thing) assert.ok(Math.hypot(o.ax - o.thing.x, o.az - o.thing.z) < 1.8, `${o.thing.kind}: a post far from it`);
});
test('trees, houses, walls and the edge of the map stand whatever happens', () => {
  const hard = new Map();
  for (const o of solid) if (!o.thing) hard.set(o.tag, (hard.get(o.tag) ?? 0) + 1);
  for (const tag of ['tree', 'building', 'wall']) assert.ok(hard.get(tag) > 50, `${tag}: ${hard.get(tag)}`);
  for (const tag of ['lamp', 'signal', 'bike', 'car', 'person'])
    assert.ok(!hard.has(tag), `a ${tag} that belongs to nothing`);
});
test('the triangles of a thing are its own, and no two things share any', () => {
  for (const t of tiles) {
    const by = new Map(); // mesh -> stretches of its triangles
    const ropes = new Set(t.things.flatMap((q) => q.ropes));
    for (const [tris, q] of [...t.things.map((q) => [q.tris, q]), ...[...ropes].map((r) => [r.tris, null])])
      for (const [name, [from, to]] of Object.entries(tris)) {
        by.set(name, [...(by.get(name) ?? []), [from, to]]);
        if (!q) continue;
        const { attributes, index } = t.meshes.find((o) => o.name === name).geometry,
          p = attributes.position.array;
        for (let i = from; i < to; i++) {
          const v = index.array[i] * 3,
            far = Math.hypot(p[v] - q.x, p[v + 2] - q.z);
          assert.ok(far < 9, `${q.kind}: a corner in ${name} is ${far} m away`);
        }
      }
    for (const [name, l] of by) {
      l.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < l.length; i++) assert.ok(l[i][0] >= l[i - 1][1], `${name}: two things share triangles`);
      // and what is left of the mesh uses none of their corners, or cutting them out would be seen elsewhere
      const ix = t.meshes.find((o) => o.name === name).geometry.index.array,
        mine = new Set();
      for (const [a, b] of l) for (let i = a; i < b; i++) mine.add(ix[i]);
      let k = 0;
      for (let i = 0; i < ix.length; i++) {
        while (k < l.length && i >= l[k][1]) k++;
        if (k < l.length && i >= l[k][0]) continue;
        assert.ok(!mine.has(ix[i]), `${name}: a corner of a thing is used by something else`);
      }
    }
  }
});
test('a fallen lamp leaves no light behind: not on the road, not in the haze, not in the mirrors', () => {
  const lit = of('lamp').filter((q) => q.light && Math.hypot(q.x - HERE[0], q.z - HERE[1]) < 250);
  assert.ok(lit.length > 60, `${lit.length} lamps`);
  let glows = 0;
  for (const q of lit.slice(0, 60)) {
    const t = city.tiles.get(q.key),
      g = city.places.filter((p) => {
        const l = p && city._lights(p).lights;
        for (let k = 0; k < (l?.length ?? 0); k += 8)
          if (Math.abs(l[k] - q.light[0]) < 0.3 && Math.abs(l[k + 2] - q.light[1]) < 0.3) return true;
        return false;
      });
    assert.ok(g.length, `the light of the lamp at ${q.x},${q.z} is in no list`);
    // the lights within a metre of its head
    const near = () => {
      const l = [];
      for (let k = 0; k < t.glow.length; k += E)
        if (Math.hypot(t.glow[k] - q.light[0], t.glow[k + 2] - q.light[1]) < 1 && t.glow[k + 1] > q.y + 4) l.push(k);
      return l;
    };
    const before = near().filter((k) => t.glow[k + 9] > 0);
    glows += before.length;
    push(q, 15, 1);
    for (const k of before) assert.deepEqual([...t.glow.slice(k + 6, k + 13)], [0, 0, 0, 0, 0, 0, 0]);
    for (const p of g) {
      const l = city._lights(p).lights,
        on = burning(p);
      for (let k = 0; k < l.length; k += 8) {
        const mine = Math.abs(l[k] - q.light[0]) < 0.3 && Math.abs(l[k + 2] - q.light[1]) < 0.3;
        assert.equal(!on.some(([x, z]) => Math.hypot(x - l[k], z - l[k + 2]) < 0.04), mine, 'only this lamp is out');
      }
    }
    if (q.tris.haze) {
      const ix = t.meshes.find((o) => o.name === 'haze').geometry.index.array.subarray(...q.tris.haze);
      assert.equal(new Set(ix).size, 1, 'its cone in the haze is gone');
    }
    // and what lies there does not glow
    for (const o of wreck.bodies.get(q).meshes) {
      const c = o.geometry.attributes.tint?.array;
      if (c) for (let i = 3; i < c.length; i += 4) assert.equal(c[i], 0);
    }
    wreck.clear();
  }
  assert.ok(glows >= 60, `${glows} lamp heads glow`);
});
test('whatever breaks comes to rest soon, on the ground and outside of the houses, and returns exactly as it was', () => {
  const before = picture();
  let n = 0;
  for (const kind of Object.keys(GIVES))
    for (const [i, q] of of(kind).slice(0, 24).entries()) {
      const inside = ground.surface(q.x, q.z) === 3;
      if (!push(q, [4, 12, 22][i % 3], i * 2.4)) continue; // its neighbour was faster
      const s = still();
      for (const o of wreck.bodies.values()) {
        const at = `${o.thing.kind} at ${o.x.toFixed(1)},${o.z.toFixed(1)}`,
          up = o.y - ground.height(o.x, o.z);
        assert.ok(o.rest, `${at} still moves after ${s} s`);
        assert.ok(up > -0.05 && up < 1.6, `${at} rests ${up} m above the ground`);
        if (!inside && o.thing === q) assert.notEqual(ground.surface(o.x, o.z), 3, `${at} is inside a house`);
        assert.ok(Math.hypot(o.x - o.thing.x, o.z - o.thing.z) < 50, `${at} flew too far`);
      }
      n += wreck.bodies.size;
      wreck.clear();
    }
  assert.ok(n > 300, `${n} things`);
  assert.deepEqual(picture(), before);
  assert.deepEqual([city.out.size, wreck.group.children.length, things.filter((q) => q.off).length], [0, 0, 0]);
});
test('two-wheelers fall like dominoes', () => {
  const row = of('scooter').concat(of('moped'), of('pulsar'), of('classic'));
  let most = 0;
  for (const q of row.slice(0, 400)) {
    if (!push(q, 6, q.h + Math.PI / 2)) continue;
    still();
    most = Math.max(most, wreck.bodies.size);
    for (const o of wreck.bodies.values()) if (o.how === 'tip') assert.ok(o.a > 0.8 && o.a < 1.3, `${o.a}`);
    wreck.clear();
  }
  assert.ok(most >= 4, `at most ${most} fell`);
});
test('a parked car that is hit howls with its lights for nine seconds, and never more than two at once', () => {
  const cars = things.filter((q) => GIVES[q.kind]?.of === 'car').slice(0, 3),
    heard = new Map();
  assert.equal(cars.length, 3);
  for (const q of cars) push(q, 8, 0.4);
  for (let s = 0; s < 11; s += DT) {
    wreck.update(DT, [], null, 0, []);
    for (const e of wreck.events) if (e.type === 'howl') heard.set(e.who, [...(heard.get(e.who) ?? []), s]);
  }
  assert.equal(heard.size, 2);
  for (const l of heard.values()) assert.ok(l.length > 18 && l.length < 24 && l.at(-1) < 9.1, `${l.length} until ${l.at(-1)}`); // prettier-ignore
  wreck.clear();
});
test('a car that drives into a lamp loses a little speed and leaves it lying, until the car is far away', () => {
  const q = of('lamp').find((l) => l.light && ground.surface(l.x, l.z) !== 3),
    p = new CarPhysics(CARS[0].spec),
    way = { colliders: { query: (x, z, r, hit, up) => colliders.query(x, z, r, (nx, nz, d, o) => o.thing === q && hit(nx, nz, d, o), up) } }, // prettier-ignore
    eye = new THREE.PerspectiveCamera();
  p.reset(q.x - 6, q.z, 0);
  p.vx = p.vf = 80 / 3.6;
  p.model.start(p);
  let hits = 0;
  for (let k = 0; k < 90; k++) {
    p.update(DT, { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 }, way);
    hits += p.broke.length;
    wreck.update(DT, p.broke.map((b) => ({ type: 'break', ...b })), p, q.y, [], eye); // prettier-ignore
  }
  assert.equal(hits, 1);
  assert.ok(p.kmh > 55 && p.kmh < 75, `${p.kmh} km/h`);
  assert.equal(posts(q).length, 1);
  assert.ok(q.off && wreck.bodies.get(q).a > 0.5);
  const drive = (d) => {
    p.x = q.x + d;
    for (let k = 0; k < 40; k++) wreck.update(DT, [], p, q.y, [], eye);
  };
  drive(400);
  assert.ok(q.off, 'it still lies there');
  drive(460);
  assert.ok(!q.off && !wreck.bodies.size && !wreck.group.children.length, 'it stands again');
});
test('what lies on the road is cleared away once nobody looks, and the traffic pushes the rest aside', () => {
  const q = of('bench')[0],
    o = push(q, 5, 0),
    eye = new THREE.PerspectiveCamera(),
    d = ground.road(q.x, q.z, {}) ?? { ax: q.x, az: q.z };
  still();
  // onto the middle of a road
  let at = null;
  for (let r = 0; r < 60 && !at; r += 1)
    for (let w = 0; w < 6.28 && !at; w += 0.3) {
      const x = d.ax + Math.cos(w) * r,
        z = d.az + Math.sin(w) * r;
      if (ground.surface(x, z) === 2) at = [x, z];
    }
  [o.x, o.z] = at;
  const car = { x: at[0] + 30, z: at[1], h: 0, k: { axles: [0], radius: 0.9 } },
    look = (x) => {
      eye.position.set(car.x, 2, car.z);
      eye.lookAt(car.x + x, 2, car.z);
      eye.updateMatrixWorld();
      for (let k = 0; k < 200; k++) wreck.update(DT, [], car, 0, [], eye);
    };
  look(-10);
  assert.ok(!o.gone && wreck.shapes.length === 1, 'it stays while it can be seen');
  look(10);
  assert.ok(o.gone && !wreck.shapes.length && q.off, 'and is gone when the camera turned away');
  wreck.clear();
  const w = push(q, 5, 0);
  still();
  const bus = { d: 1, x: w.x - 3, y: w.y, z: w.z, h: 0, tx: 1, tz: 0, v: 8, half: 5, wide: 1.2, balls: [0, 2], k: { g: 5 } }, // prettier-ignore
    x = w.x;
  for (let k = 0; k < 30; k++) {
    bus.x += bus.v * DT;
    wreck.update(DT, [], null, 0, [bus]);
  }
  assert.ok(Math.hypot(w.x - x, w.z - bus.z) > 1, 'the bus moved it');
  assert.ok(bus.v > 6);
  wreck.clear();
});
test('a square that is built again keeps what is broken on it, and one that leaves takes it along', async () => {
  const q = of('lamp').find((l) => l.light && l.ropes.length),
    t = city.tiles.get(q.key),
    [part, index] = q.key.split('/');
  push(q, 10, 0);
  still();
  const gaps = t.gaps.size;
  assert.ok(gaps > 2);
  city.stale.add(q.key);
  city.builder.order([['tile', part, Number(index)]]);
  await stand(...HERE);
  const now = city.tiles.get(q.key);
  assert.notEqual(now, t);
  assert.ok(now.things.includes(q) && q.off && city.out.has(q));
  assert.equal(now.gaps.size, gaps);
  assert.ok(wreck.bodies.has(q));
  city.drop(q.key);
  for (let k = 0; k < 40; k++) wreck.update(DT, [], null, 0, []);
  assert.deepEqual([wreck.bodies.size, wreck.ropes.size, wreck.group.children.length, city.out.size], [0, 0, 0, 0]);
});
