// A pin on the city map: a tap on any street of the city, also of a part that is not loaded (touch in src/game/atlas.js, spot in src/game/town.js),
// and where the car is put once that part is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Atlas } from '../src/game/atlas.js';
import { Town, openNet } from '../src/game/town.js';
import { within } from '../src/game/survey.js';
import { readMap } from '../tools/area/join.mjs';

const at = (f) => new URL(`../public/${f}`, import.meta.url),
  list = JSON.parse(fs.readFileSync(at('areas/index.json'))),
  maps = list.map(readMap),
  json = JSON.parse(fs.readFileSync(at('areas/net.json'))),
  bin = fs.readFileSync(at('areas/net.bin'));
const fresh = (...ids) => {
  const town = new Town(openNet(json, bin));
  for (const id of ids) add(town, id);
  return town;
};
const add = (town, id) => {
  const m = maps.find((q) => q.area.id === id);
  town.add(m.area, m.json, m.bin);
};
// what the city map picks for a tap, without a screen. s: how close it is zoomed in, in pixels a metre
function tap(town, x, z, s = 0.5) {
  let spot = null;
  const map = {
    ground: town,
    areas: list,
    here: list.find((a) => town.has(a.id)),
    spots: list.flatMap((a) => a.places.map((p) => ({ ...p, id: `${a.id}/${p.id}`, own: p.id, area: a }))),
    V: { s },
    pick: (p) => (spot = p),
    street: Atlas.prototype.street,
    whose: Atlas.prototype.whose,
  };
  Atlas.prototype.touch.call(map, x, z);
  return spot;
}
// A place to tap on each street of a part: the middle of the longest piece that has its name. Only where a car can go on that street,
// which is what the part itself says when it is loaded: within a few metres there is a spot on a road of that name.
function streets(m) {
  const own = fresh(m.area.id),
    best = new Map();
  for (const r of m.json.roads) {
    if (r.n < 0 || r.up) continue;
    let L = 0;
    for (let i = 2; i < r.p.length; i += 2) L += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]);
    const i = (r.p.length >> 2) * 2,
      x = r.p[i],
      z = r.p[i + 1],
      name = m.json.names[r.n][1];
    if (L <= (best.get(name)?.L ?? 20) || !within(m.area.play, x, z) || !own.inPlay(x, z)) continue;
    const q = own.nearestRoadPoint(x, z);
    if (Math.hypot(q.x - x, q.z - z) < 8 && own.road(q.x, q.z)?.name?.[1] === name) best.set(name, { name, x, z, L });
  }
  return [...best.values()].sort((a, b) => a.x - b.x);
}
const WANTED = { deccan: ['JM Road', 'FC Road', 'Apte Road'], 'karve-road': ['Karve Road'], kothrud: ['Paud Road'] };
const inBuilding = (m, x, z) => m.json.tiles.some((t) => (t.b ?? []).some((b) => within(ring(b.p), x, z)));
const ring = (p) =>
  Array.isArray(p[0]) ? p : Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);

for (const loaded of list)
  for (const m of maps) {
    if (m.area.id === loaded.id) continue;
    test(`with ${loaded.id} loaded, a tap on a street of ${m.area.id} drops a pin there`, () => {
      const town = fresh(loaded.id),
        // ten or more, spread from west to east, and the ones that were asked for; only where the loaded part has no ground
        all = streets(m).filter((q) => !town.inPlay(q.x, q.z)),
        some = all.filter((q, i) => i % Math.max(1, Math.floor(all.length / 16)) === 0),
        asked = all.filter((q) => WANTED[m.area.id]?.includes(q.name)),
        bad = [];
      assert.ok(some.length >= 10, `${some.length} streets`);
      for (const name of WANTED[m.area.id] ?? []) assert.ok(asked.some((q) => q.name === name), name); // prettier-ignore
      for (const q of new Set([...some, ...asked])) {
        const p = tap(town, q.x, q.z),
          where = `${q.name} at ${q.x.toFixed(0)},${q.z.toFixed(0)}`;
        if (p?.id !== 'street') {
          bad.push(`${where}: no pin`);
          continue;
        }
        // the least that is there after the jump: the part the spot says it is in
        const full = fresh(p.area.id),
          c = full.nearestRoadPoint(p.x, p.z, p.h), // as travel in src/main.js does once the part is there
          r = full.road(c.x, c.z),
          off = Math.hypot(c.x - p.x, c.z - p.z),
          along = Math.cos(c.h) * r.tx + Math.sin(c.h) * r.tz,
          says = [
            p.area.id !== m.area.id && `part ${p.area.id}`,
            p.en !== q.name && `called ${p.en}`,
            !p.mr && 'no Marathi name',
            Math.hypot(p.x - q.x, p.z - q.z) > 12 && 'pin far from the tap',
            off > 8 && `moved ${off.toFixed(0)} m after loading`,
            Math.cos(c.h - p.h) < 0.9 && 'turned after loading',
            r.deep > 0 && 'not on a road',
            Math.abs(along) < 0.9 && 'not along the street',
            !(full.wall(c.x, c.z).d > 1.5) && 'against a wall',
            inBuilding(m, c.x, c.z) && 'in a building',
          ].filter(Boolean);
        if (says.length) bad.push(`${where}: ${says.join(', ')}`);
      }
      assert.deepEqual(bad, []);
    });
  }

test('a tap on a part that is loaded gives the nearest street there, as before', () => {
  const town = fresh('deccan'),
    q = streets(maps.find((m) => m.area.id === 'deccan')).find((s) => s.name === 'FC Road'),
    p = tap(town, q.x, q.z);
  assert.deepEqual([p.area.id, p.en], ['deccan', 'FC Road']);
  assert.ok(town.road(p.x, p.z).deep < 0);
});
// a point of a part that has no street within 60 m
const lonely = (m) => {
  const town = fresh(m.area.id),
    b = m.json.box;
  for (let x = b.x0 + 10; x < b.x1; x += 20)
    for (let z = b.z0 + 10; z < b.z1; z += 20) {
      if (!within(m.area.play, x, z) || !town.inPlay(x, z)) continue;
      const p = town.spot(x, z);
      if (Math.hypot(p.x - x, p.z - z) > 70) return { x, z };
    }
};
test('far from any street: the nearest listed place of a part that is not loaded, and nothing in the loaded one', () => {
  let looked = 0;
  for (const m of maps) {
    const q = lonely(m);
    if (!q) continue;
    looked++;
    const other = list.find((a) => a.id !== m.area.id);
    assert.equal(tap(fresh(m.area.id), q.x, q.z, 2), null);
    const p = tap(fresh(other.id), q.x, q.z, 2);
    assert.ok(p?.own, `${m.area.id}: ${p?.id}`);
  }
  assert.ok(looked, 'no part has a spot far from every street');
});
test('a tap outside the city picks nothing', () => {
  for (const a of list) assert.equal(tap(fresh(a.id), -20000, -20000), null);
});
