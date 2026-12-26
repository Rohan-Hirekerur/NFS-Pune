// Parts of the city that touch, as they were built ("joins" in area.json): do their streets, ground and houses fit, and can one drive across?
import test from 'node:test';
import assert from 'node:assert/strict';
import { City } from '../src/game/city.js';
import { Town } from '../src/game/town.js';
import { Colliders } from '../src/world/colliders.js';
import { joinNet, readMap } from '../tools/area/join.mjs';
import { makeIndex } from '../tools/area/index.mjs';
import { seamOf } from '../tools/area/seamcheck.mjs';
const list = makeIndex(),
  pairs = list.flatMap((a) => a.joins.map((id) => [a, list.find((o) => o.id === id)])),
  skip = pairs.length ? false : 'no two parts touch yet',
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cache = new Map(),
  map = (a) => cache.get(a) ?? cache.set(a, readMap(a)).get(a),
  town = (...l) => {
    const t = new Town(joinNet(l.map(map)));
    for (const m of l.map(map)) t.add(m.area, m.json, m.bin);
    return t;
  };
// the ways across, the widest first: streets whose barricade goes, or bridges
const gatesOf = (a, b) => {
    const s = seamOf(map(a), map(b));
    return [...(s.open.length ? s.open : s.bridges)].sort((p, q) => q.hw - p.hw);
  },
  gateOf = (a, b) => gatesOf(a, b)[0];
test('ground, streets and houses fit at the seam', { skip }, () => {
  for (const [a, b] of pairs) {
    const s = seamOf(map(a), map(b)),
      name = `${a.id} at ${b.id}`;
    assert.ok(s.crossings > 0 && s.open.length + s.bridges.length > 0, `${name}: no street goes across`);
    assert.deepEqual(s.heights, [], `${name}: steps in the ground`);
    assert.deepEqual(s.houses, [], `${name}: houses that stand twice`);
    assert.deepEqual(s.bars, [], `${name}: barricades on streets that go on`);
    assert.deepEqual(s.tight, [], `${name}: ends too close to the barricades of the older part`);
    assert.deepEqual(
      s.roads.filter((r) => typeof r.off !== 'number' || r.off > 0.2),
      [],
      `${name}: edges of streets that do not meet`,
    );
  }
});
test('the outlines on the city map do not overlap, and the edge is drawn only where the city ends', { skip }, () => {
  const inside = (p, x, z) =>
    p.reduce((c, [a, b], i) => {
      const [d, e] = p[(i + 1) % p.length];
      return b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a ? !c : c;
    }, false);
  for (const [a, b] of pairs) {
    const { x0, x1, z0, z1 } = b.box;
    let both = 0;
    for (let x = x0; x < x1; x += 7.3)
      for (let z = z0; z < z1; z += 7.3)
        if (a.shape.some((r) => inside(r, x, z)) && b.shape.some((r) => inside(r, x, z))) both++;
    assert.equal(both, 0);
    for (const [p, q] of [
      [a, b],
      [b, a],
    ])
      // prettier-ignore
      for (const r of p.rim)
        for (let i = 1; i < r.length; i++)
          assert.ok(!inside(q.play, (r[i][0] + r[i - 1][0]) / 2, (r[i][1] + r[i - 1][1]) / 2), `${p.id}: ${r[i]}`);
  }
});
test('a car drives from one part into the next without touching an edge', { skip }, () => {
  for (const [a, b] of pairs) {
    const t = town(b, a),
      gate = gateOf(a, b),
      sim = new City(t, new Colliders(), { seed: 3, density: 0, start: b.places[0] }),
      P = sim.player.phys,
      dirs = t.net.dirs.filter((d) => d.live);
    // the lane that leads out through the widest gate, and from there straight on
    let d = null,
      s = 0,
      near = 1e9;
    for (const q of dirs)
      for (let i = 0; i < q.n; i++) {
        const o = t.wall(q.x[i], q.z[i]),
          r = Math.hypot(q.x[i] - gate.x, q.z[i] - gate.z);
        if (r < near && o.d > 0 && q.turns.length) [near, d, s] = [r, q, i * q.ds];
      }
    assert.ok(near < 12, `no street at the gate ${gate.x},${gate.z}`);
    const outward = b.play.reduce((c, q) => [c[0] + q[0] / b.play.length, c[1] + q[1] / b.play.length], [0, 0]),
      way = (q) => q.x[q.n - 1] * (gate.x - outward[0]) + q.z[q.n - 1] * (gate.z - outward[1]);
    if (d.back && way(d.back) > way(d)) [d, s] = [d.back, d.L - s];
    s = Math.max(0, s - 60);
    const at = (q, v) => {
      const i = Math.max(0, Math.min(q.n - 1, Math.round(v / q.ds))),
        l = q.one ? 0 : -q.hw / 2;
      return [q.x[i] - q.tz[i] * l, q.z[i] + q.tx[i] * l, Math.atan2(q.tz[i], q.tx[i])];
    };
    sim.place(...at(d, s));
    const parts = new Set();
    let least = 1e9,
      far = 0;
    for (let k = 0; k < 60 * 30 && far < 400; k++) {
      // the hands: towards a point some metres ahead on the lane
      const ahead = s + 7 + P.speed * 0.4,
        on = d.turns.filter((q) => q.d.live).sort((p, q) => Math.abs(p.turn) - Math.abs(q.turn))[0]?.d,
        [x, z] = ahead <= d.L || !on ? at(d, ahead) : at(on, ahead - d.L + on.t0),
        turn = wrap(Math.atan2(z - P.z, x - P.x) - P.h);
      sim.update(1 / 60, {
        throttle: P.speed < 9 ? 0.6 : 0,
        brake: P.speed > 11 ? 0.4 : 0,
        steer: Math.max(-1, Math.min(1, turn * 2)),
        handbrake: 0,
        nitro: 0,
      });
      const step = P.speed / 60;
      s += step;
      far += step;
      if (s >= d.L) {
        if (!on) break;
        s += on.t0 - d.L;
        d = on;
      }
      if (far < 160) {
        least = Math.min(least, t.wall(P.x, P.z).d);
        parts.add(t.part(P.x, P.z).area.id);
      }
      assert.ok(t.surface(P.x, P.z, sim.player.y), `nothing under the car at ${P.x},${P.z}`);
    }
    assert.ok(far > 160, `the car came only ${Math.round(far)} m`);
    assert.deepEqual([...parts], [b.id, a.id]);
    assert.ok(least > 2, `the edge is ${least.toFixed(1)} m from the way across`);
  }
});
test('traffic runs across and does not get stuck', { skip }, () => {
  for (const [a, b] of pairs) {
    const seen = [];
    // both ways at one of the widest: a one-way street such as FC Road brings hardly anybody back
    for (const gate of gatesOf(a, b).slice(0, 4)) {
      const t = town(b, a),
        sim = new City(t, new Colliders(), { seed: 7, density: 1, start: t.nearestRoadPoint(gate.x, gate.z, 0) }),
        was = new Map(),
        over = { [a.id]: 0, [b.id]: 0 };
      let stuck = 0;
      for (let k = 0; k < 20 * 60 * 5; k++) {
        sim.update(1 / 20, { throttle: 0, brake: 0, steer: 0, handbrake: 1, nitro: 0 });
        for (const v of sim.traffic) {
          if (
            v.d &&
            was.has(v) &&
            was.get(v).area !== v.d.area &&
            Math.hypot(was.get(v).x - v.x, was.get(v).z - v.z) < 5
          )
            over[v.d.area]++;
          if (v.d) was.set(v, { area: v.d.area, x: v.x, z: v.z });
          else was.delete(v);
          stuck = Math.max(stuck, v.stuck ?? 0);
        }
      }
      if (process.env.SAY) console.log(over, stuck);
      assert.ok(stuck < 60, `one stood for ${Math.round(stuck)} s`);
      seen.push(over);
      if (Object.values(over).every((n) => n > 2)) break;
    }
    assert.ok(
      Object.values(seen.at(-1)).every((n) => n > 2),
      `vehicles that drove into each part, at the widest ways across: ${JSON.stringify(seen)}`,
    );
  }
});
