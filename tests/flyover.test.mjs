// Roads above roads and above the river: every flyover and bridge of the city, driven over and under between its real walls and pillars, with traffic on both levels.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { City } from '../src/game/city.js';
import { Town, openNet } from '../src/game/town.js';
import { Deck, deckAt, UP } from '../src/game/deck.js';
import { within } from '../src/game/survey.js';
import { Colliders } from '../src/world/colliders.js';
import { buildTile, Ground } from '../src/world/city/tile.js';
import { readMap } from '../tools/area/join.mjs';
import { makeIndex } from '../tools/area/index.mjs';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  at = (f) => fs.readFileSync(new URL(`../public/areas/${f}`, import.meta.url)),
  maps = makeIndex().map(readMap),
  net = openNet(JSON.parse(at('net.json')), at('net.bin')),
  town = new Town(net),
  decks = [];
for (const m of maps) decks.push(...town.add(m.area, m.json, m.bin).decks.map((d) => ({ d, m })));
// walls and pillars of all squares that a flyover or bridge runs through
const solid = new Colliders(),
  SQUARE = 128;
for (const m of maps) {
  const mine = decks.filter((q) => q.m === m).map((q) => q.d.box);
  if (!mine.length) continue;
  const bin = m.bin.buffer.slice(m.bin.byteOffset, m.bin.byteOffset + m.bin.length),
    ground = new Ground(m.json, bin),
    goesOn = (x, z) => maps.some((o) => o !== m && within(o.json.play, x, z)); // no barricade there
  for (const t of m.json.tiles)
    if (mine.some((b) => t.x < b[2] + 90 && t.x + SQUARE > b[0] - 90 && t.z < b[3] + 90 && t.z + SQUARE > b[1] - 90))
      for (const c of buildTile(m.json, bin, t, ground, goesOn).collide)
        c.length === 5 ? solid.segment(...c) : solid.post(...c);
}
const over = net.dirs.filter((d) => d.up),
  spot = (d, i, lat = 0) => [d.x[i] - d.tz[i] * lat, d.z[i] + d.tx[i] * lat],
  title = (d) => town.road(...spot(d, d.n >> 1), {}, UP).name[1],
  under = (d) => decks.find((q) => q.d.at(...spot(d, d.n >> 1))).d,
  bridge = (d) => d.walk > 0, // only a bridge over the river has a footpath
  // where the city ends so far, a street may have nothing before or behind it
  ends = (d) => [0, d.n - 1].some((i) => town.wall(...spot(d, i)).d < 70);
// how fast a bend allows it from point i on: 0.35 g in it, and braking softly before it
function calm(way, i) {
  let v = 1e9,
    far = 0;
  for (let q = i; q < Math.min(way.length - 4, i + 14); q++) {
    const [a, b, c] = [way[Math.max(0, q - 2)], way[q], way[q + 3]],
      turn = Math.abs(wrap(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))),
      l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (turn > 0.05) v = Math.min(v, Math.sqrt((0.35 * 9.81 * l) / turn + 6 * far));
    far += Math.hypot(way[q + 1][0] - b[0], way[q + 1][1] - b[1]);
  }
  return Math.max(4, v);
}
// steers along points, as fast as `most` metres a second where no bend is. close: looks less far ahead, so it cuts no corner. Gives what happened on the way
function drive(sim, way, most, { seconds = 90, close = false } = {}) {
  const P = sim.player.phys,
    log = { hits: [], step: 0, up: 0, low: 1e9, high: -1e9, names: new Set(), at: 0 };
  for (let k = 0; k < seconds * 60 && log.at < way.length - 3; k++) {
    let best = 1e9;
    for (let q = log.at, end = Math.min(way.length, log.at + 25); q < end; q++) {
      const r = Math.hypot(way[q][0] - P.x, way[q][1] - P.z);
      if (r < best) [best, log.at] = [r, q];
    }
    const to = way[Math.min(way.length - 1, log.at + 2 + Math.round(P.speed / (close ? 9 : 4)))],
      want = Math.min(most, calm(way, log.at)),
      { y } = sim.player,
      [x, z] = [P.x, P.z];
    sim.update(1 / 60, {
      throttle: clamp((want - P.speed) * 0.4 + 0.15, 0, 1),
      brake: clamp((P.speed - want - 0.7) * 0.25, 0, 1),
      steer: clamp(2 * wrap(Math.atan2(to[1] - P.z, to[0] - P.x) - P.h), -1, 1),
      handbrake: 0,
      nitro: 0,
    });
    assert.ok(Math.hypot(P.x - x, P.z - z) < 2, `put back on the road at ${x.toFixed(0)},${z.toFixed(0)}`);
    log.step = Math.max(log.step, Math.abs(sim.player.y - y));
    if (sim.events.some((e) => e.type === 'hit')) log.hits.push(`${P.x.toFixed(0)},${P.z.toFixed(0)}`);
    log.up += sim.world.up;
    const h = sim.player.y - town.height(P.x, P.z);
    log.low = Math.min(log.low, h);
    log.high = Math.max(log.high, h);
    if (sim.player.road) log.names.add(sim.player.road[1]);
  }
  return log;
}
// the street that goes straight on from a lane, and the one that leads straight into it
const straight = (l, f) => l.reduce((a, q) => (!a || Math.abs(f(q)) < Math.abs(f(a)) ? q : a), null),
  ahead = (d) => straight(d.turns.filter((t) => !t.d.up), (t) => t.turn)?.d,
  behind = (d) => straight(net.dirs.filter((q) => !q.up && q.turns.some((t) => t.d === d)), (q) => q.turns.find((t) => t.d === d).turn); // prettier-ignore
const along = (d) => {
  // from the street before it, over the lane, to the street behind it
  const before = behind(d),
    after = ahead(d);
  assert.ok((before && after) || (ends(d) && (before || after)), `${title(d)} is not joined to a street at both ends`);
  const l = [],
    row = [before, d].filter(Boolean);
  // behind it 40 m, over a short street into the next one
  for (let q = after, L = 0; q && L < 40; L += q.L, q = q.turns.find((t) => !t.d.up && Math.abs(t.turn) < 0.8)?.d)
    row.push(q);
  for (const q of row)
    for (let i = 0; i < q.n; i++) {
      const s = i * q.ds;
      if ((q === before && s < q.L - 40) || (q !== before && q !== d && s > 40) || s < q.t0 || s > q.e1) continue;
      l.push(spot(q, i, q.one ? 0 : -q.hw / 2));
    }
  return l;
};

test('a deck knows who is on it and who is under it', () => {
  // 100 m to the east, 5 m up in the middle, 4 m to each side
  const d = new Deck({ p: [0, 0, 60, 0, 100, 0], half: 4, top: [0, 5, 5, 5, 0], tilt: [0.1, 0, 0, 0, 0] }),
    ask = (x, z, y) => deckAt([d], x, z, y)?.y;
  assert.equal(ask(50, 0, 5), 5);
  assert.equal(ask(50, 0, 0.1), undefined, 'under it');
  assert.equal(ask(50, 0), undefined, 'without a height the street counts');
  assert.equal(ask(50, 4.2, 5), undefined, 'beside it');
  assert.ok(Math.abs(ask(0, 2, 0) - 0.2) < 1e-9, 'at its foot it leans like the street');
  assert.ok(ask(-0.9, 0, 0) !== undefined && ask(-1.1, 0, 0) === undefined);
  const { gx, gz } = d.slope({ ...d.at(12, 0) });
  assert.ok(Math.abs(gx - 0.2) < 1e-9 && Math.abs(gz - 0.052) < 1e-3, `${gx} ${gz}`);
});

test('walls up there and walls down here do not get in each other’s way', () => {
  const c = new Colliders(),
    met = (up) => {
      const l = [];
      c.query(5, 0.5, 1, (nx, nz, d, o) => l.push(o.tag), up);
      return l;
    };
  c.segment(0, 0, 10, 0, 'rail');
  c.post(5, 1, 0.3, 'tree');
  assert.deepEqual([met(false), met(true)], [['tree'], ['rail']]);
});

test('every flyover and bridge has its lanes, and they reach the streets level', () => {
  for (const { d, m } of decks) {
    const l = over.filter((q) => under(q) === d);
    assert.ok(l.length > 0 && l.length < 3, `${m.area.id}: ${l.length} lanes on a deck of ${d.L.toFixed(0)} m`);
    if (bridge(d)) assert.equal(l.length, 2, `${title(l[0])} is crossed one way only`);
    for (const [g, s] of [
      [d.segs[0], 0],
      [d.segs.at(-1), d.segs.at(-1).l],
    ])
      // prettier-ignore
      for (const o of [-0.6, 0, 0.6]) {
        const p = [g.x + g.tx * s - g.tz * o * d.half, g.z + g.tz * s + g.tx * o * d.half],
          step = d.height(g.s + s, o * d.half) - town.height(...p);
        assert.ok(Math.abs(step) < 0.12, `${title(l[0])}: a step of ${step.toFixed(2)} m at its foot`);
      }
  }
  for (const d of over) {
    assert.ok((d.live && d.core) || ends(d), `${title(d)} has no traffic`);
    // no pillar and no wall where the traffic keeps
    for (let i = 0; i < d.n; i++)
      for (const lat of [...d.lanes, ...d.narrow]) {
        const [x, z] = spot(d, i, clamp(lat, d.left[i], d.right[i]));
        if (town.deck(x, z, UP)) solid.query(x, z, 0.8, (nx, nz, deep, o) => assert.fail(`${o.tag} in the lane at ${x.toFixed(0)},${z.toFixed(0)}`), true); // prettier-ignore
      }
  }
});

test('the streets beside a ramp keep clear of its walls', () => {
  let seen = 0;
  for (const { d } of decks)
    for (const q of net.dirs) {
      if (q.up || !q.live) continue;
      for (let i = 0; i < q.n; i++) {
        const s = i * q.ds;
        if (s < q.t0 || s > q.e1) continue; // junctions are driven in curves
        for (const lat of [...q.lanes, ...q.narrow]) {
          const [x, z] = spot(q, i, q.left ? clamp(lat, q.left[i], q.right[i]) : lat),
            [bx0, bz0, bx1, bz1] = d.box;
          if (x < bx0 - 40 || x > bx1 + 40 || z < bz0 - 40 || z > bz1 + 40) continue;
          const foot = !!town.deck(x, z, town.height(x, z)); // whoever drives over its first metres is on it already
          seen++;
          solid.query(x, z, 0.8, (nx, nz, deep, o) => ['wall', 'rail'].includes(o.tag) && assert.fail(`a ${o.tag} in the lane at ${x.toFixed(0)},${z.toFixed(0)}`), foot); // prettier-ignore
        }
      }
    }
  assert.ok(seen > 500, `${seen} points looked at`);
});

// the ramp at Nal Stop ends under SNDT station: its tarmac once took a leg away, and the build then gave up on the whole row
test('every station stands on its legs', () => {
  for (const { area, json } of maps)
    for (const q of json.landmarks.filter((l) => l.k === 'station' && l.auto))
      assert.ok((q.legs?.length ?? 0) >= 4 || (q.posts?.length ?? 0) >= 6, `${area.id}: ${q.en} has ${q.legs?.length ?? 0} legs and ${q.posts?.length ?? 0} posts`); // prettier-ignore
});

for (const d of over)
  test(`over the ${title(d)}, ${d.L.toFixed(0)} m to the ${d.x[d.n - 1] < d.x[0] ? 'west' : 'east'}`, () => {
    const way = along(d),
      sim = new City(town, solid, { seed: 3, density: 0 }),
      h = Math.atan2(way[3][1] - way[0][1], way[3][0] - way[0][0]);
    sim.place(...way[0], h);
    const r = drive(sim, way, d.slim ? 9 : 17, { close: d.slim });
    assert.ok(r.at >= way.length - 3, `came only to point ${r.at} of ${way.length}`);
    assert.deepEqual(r.hits, [], 'hit something');
    if (bridge(under(d))) assert.ok(r.high > 2.5 && r.high < 14, `${r.high.toFixed(1)} m above the river`);
    else assert.ok(r.high > 6 && r.high < 7.6, `${r.high.toFixed(1)} m above the street`);
    assert.ok(r.low > -0.2, `${r.low.toFixed(2)} m under the street`);
    assert.ok(r.step < 0.08, `a step of ${r.step.toFixed(2)} m`);
    assert.ok(r.names.has(title(d)), [...r.names].join());
    assert.equal(sim.world.up, false, 'down again at the end');
  });

test('the street under a flyover or bridge is still a street', () => {
  let total = 0;
  for (const { d, m } of decks) {
    // every street that passes under it where it is high, with the streets before and after it
    let done = 0;
    for (const q of net.dirs) {
      if (q.up || !q.live || q.n < 3) continue;
      const free = (x, z) => (d.at(x, z)?.y ?? -1e3) - town.height(x, z) > 5; // by the river streets lie lower than 0
      if (!Array.from({ length: q.n }, (_, i) => spot(q, i)).some((p) => free(...p))) continue;
      const row = [behind(q), q, ahead(q)].filter(Boolean),
        way = [];
      if (row.length < 3) continue;
      for (const r of row)
        for (let i = 0; i < r.n; i++) {
          const s = i * r.ds;
          if (s < r.t0 || s > r.e1 || (r === row[0] && s < r.L - 30) || (r === row[2] && s > 30)) continue;
          way.push(spot(r, i, r.one ? 0 : -r.hw / 2));
        }
      // points close together, or the driver would cut across the island with the pillars where cars turn round
      for (let i = way.length - 1; i > 0; i--) {
        const [a, b] = [way[i - 1], way[i]],
          k = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.4);
        way.splice(i, 0, ...Array.from({ length: k }, (_, j) => a.map((v, c) => v + ((b[c] - v) * (j + 1)) / (k + 1))));
      }
      const sim = new City(town, solid, { seed: 3, density: 0 });
      sim.place(...way[0], Math.atan2(way[2][1] - way[0][1], way[2][0] - way[0][0]));
      const r = drive(sim, way, 5, { seconds: 20 + way.length }),
        name = town.road(...way[way.length >> 1], {}).name?.[1];
      assert.ok(
        r.at >= way.length - 3,
        `${name}: came only to point ${r.at} of ${way.length}, ${sim.player.phys.x.toFixed(0)},${sim.player.phys.z.toFixed(0)}`,
      );
      assert.equal(r.up, 0, `${name}: lifted onto the deck`);
      assert.ok(r.high < 0.3, `${name}: ${r.high.toFixed(1)} m above the street`);
      done++;
    }
    if (!bridge(d)) assert.ok(done >= 2, `${m.area.id}: only ${done} streets under a flyover`);
    total += done;
  }
  assert.ok(total >= 8, `only ${total} streets pass under something`);
});

test('nobody gets off a flyover or bridge but at its ends, and a new start stays up there', () => {
  for (const { d } of decks)
    for (const g of [-1, 1]) {
      const sim = new City(town, solid, { seed: 3, density: 0 }),
        P = sim.player.phys,
        lane = over.find((q) => under(q) === d),
        i = lane.n >> 1;
      sim.place(...spot(lane, i), Math.atan2(lane.tz[i], lane.tx[i]) + g * 0.5, true);
      assert.ok(sim.world.up);
      P.vx = Math.cos(P.h) * 50; // 180 km/h at an angle into the wall or the divider
      P.vz = Math.sin(P.h) * 50;
      for (let k = 0; k < 150; k++) {
        sim.update(1 / 60, { throttle: 1, brake: 0, steer: g * 0.4, handbrake: 0, nitro: 1 });
        const q = d.at(P.x, P.z);
        if (bridge(d) && (!q || Math.min(q.s, d.L - q.s) < 15)) break; // over a short bridge it is at the other end by then
        assert.ok(sim.world.up, `${title(lane)}: fell off after ${(k / 60).toFixed(1)} s`);
      }
      if (bridge(d)) {
        assert.ok(d.at(P.x, P.z), `${title(lane)}: left it beside its end, at ${P.x.toFixed(0)},${P.z.toFixed(0)}`);
        sim.place(...spot(lane, i), Math.atan2(lane.tz[i], lane.tx[i]), true);
      }
      assert.ok(sim.player.y - town.height(P.x, P.z) > 3, `${title(lane)}: too near the foot to say anything`);
      sim.respawn();
      assert.ok(sim.world.up && sim.player.y - town.height(P.x, P.z) > 3, 'put back on the street below');
    }
});

test('traffic on both levels, and nobody stops for the road below', () => {
  const nal = over.find((d) => /Vajpayee/.test(title(d))),
    i = nal.n >> 1,
    sim = new City(town, solid, { seed: 11, density: 1.6 });
  sim.place(...spot(nal, i, nal.left[i]), Math.atan2(nal.tz[i], nal.tx[i]), true);
  let up = 0,
    down = 0,
    seen = 0,
    slow = 0;
  for (let k = 0; k < 60 * 45; k++) {
    // the player stands at the wall up there: whoever is below must not mind
    sim.update(1 / 60, { throttle: 0, brake: 1, steer: 0, handbrake: 1, nitro: 0 });
    if (k % 30) continue;
    for (const t of sim.traffic) {
      if (!t.d) continue;
      const deck = town.deck(t.x, t.z, UP);
      if (!deck) continue;
      const h = t.y - town.height(t.x, t.z);
      if (t.d.up) {
        up++;
        assert.ok(Math.abs(t.y - deck.y) < 0.4, `a ${t.kind} ${(t.y - deck.y).toFixed(1)} m off the deck`);
      } else if (!t.seg && deck.y - town.height(t.x, t.z) > 5) {
        down++;
        assert.ok(h < 0.4, `a ${t.kind} ${h.toFixed(1)} m above its street`);
        seen++;
        slow += t.cause === 2; // PLAYER
      }
    }
  }
  assert.ok(up > 20, `only ${up} sightings on the flyover`);
  assert.ok(down > 20, `only ${down} sightings under it`);
  assert.equal(slow, 0, `${slow} of ${seen} below waited for the player above`);
});
