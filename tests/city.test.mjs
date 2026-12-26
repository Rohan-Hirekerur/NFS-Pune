import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { City, CityMap, signalState, KINDS, COUNT, FAR } from '../src/game/city.js';
import { Colliders } from '../src/world/colliders.js';
const json = JSON.parse(fs.readFileSync(new URL('../public/map/pune.json', import.meta.url))),
  bin = fs.readFileSync(new URL('../public/map/pune.bin', import.meta.url)),
  map = new CityMap(json, bin),
  net = map.net,
  DT = 1 / 30,
  DEG = 180 / Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  I = (o) => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o }),
  nameOf = (d) => (d.name < 0 ? '' : json.names[d.name][1]);
const town = () => {
    const c = new Colliders();
    for (const t of json.tiles) for (const b of t.b ?? []) c.polygon(b.p, 'building');
    return c;
  },
  solid = town();
// roads are found by name and position: the map is rebuilt now and then, so ids and counts are never assumed
const on = (name, f = 0.5) => {
  const l = net.dirs.filter((d) => nameOf(d) === name && d.live && d.hw > 5).sort((a, b) => a.z[0] - b.z[0]),
    d = l[Math.floor(l.length * f)],
    i = d.n >> 1;
  return map.nearestRoadPoint(d.x[i], d.z[i], Math.atan2(d.tz[i], d.tx[i]));
};
const depth = (a, b) => {
  let m = 1e9;
  for (const p of [a, b])
    for (const q of [0, Math.PI / 2]) {
      const ux = Math.cos(p.h + q),
        uz = Math.sin(p.h + q),
        R = (o) =>
          o.half * Math.abs(Math.cos(o.h) * ux + Math.sin(o.h) * uz) +
          o.wide * Math.abs(-Math.sin(o.h) * ux + Math.cos(o.h) * uz);
      m = Math.min(m, R(a) + R(b) - Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz));
    }
  return m;
}; // how far two boxes are inside each other
const lane = (t) => {
  let b = 1e9,
    r = null;
  const d = t.d;
  for (let i = 0; i < d.n; i++) {
    const q = Math.hypot(d.x[i] - t.x, d.z[i] - t.z);
    if (q < b) {
      b = q;
      r = i;
    }
  }
  return { lat: (t.x - d.x[r]) * -d.tz[r] + (t.z - d.z[r]) * d.tx[r], tx: d.tx[r], tz: d.tz[r] };
}; // measured from the road itself, not from what the vehicle believes

const tell = (t) =>
  `${t.kind} at ${t.x.toFixed(0)},${t.z.toFixed(0)} road ${t.d.id}>${t.n?.id} ${t.seg ? 'junction' : 'road'} s${t.s.toFixed(1)}/${t.out.toFixed(1)} u${t.u.toFixed(1)}/${t.C.L.toFixed(1)} lat ${t.lat.toFixed(1)}>${t.want.toFixed(1)}>${t.nlat.toFixed(1)} v${t.v.toFixed(1)} cause ${t.cause} by ${t.lead?.kind ?? '-'} go ${t.go} stuck ${t.stuck.toFixed(1)} off ${t.off.toFixed(1)}`;
// Drives the city and checks the rules of the road on every step
function watch(c, secs, drive) {
  const T = c.traffic,
    was = T.map((t) => ({ x: t.x, z: t.z, h: t.h })),
    over = new Map(),
    r = {
      steps: 0,
      cpu: 0,
      worst: 0,
      v: 0,
      moving: 0,
      near: 0,
      pops: 0,
      deep: 0,
      long: 0,
      turn: 0,
      kerb: 0,
      red: 0,
      amber: 0,
      green: 0,
      late: 0,
      stops: 0,
      events: {},
      stuck: 0,
      side: 0,
    },
    halted = new Set(),
    lines = new Map();
  for (let k = 0; k < secs / DT; k++) {
    const input = drive ? drive(c, k) : I(),
      t0 = performance.now();
    c.update(DT, input);
    const ms = performance.now() - t0;
    r.cpu += ms;
    r.worst = Math.max(r.worst, ms);
    r.steps++;
    for (const e of c.events) r.events[e.type] = (r.events[e.type] ?? 0) + 1;
    const p = c.player.phys,
      hit = c.events.some((e) => e.type === 'hit');
    if (hit) r.lastHit = c.time;
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      if (!t.d) continue;
      const o = was[i],
        moved = Math.hypot(t.x - o.x, t.z - o.z),
        far = Math.hypot(t.x - p.x, t.z - p.z),
        at = `${t.kind} at ${t.x.toFixed(1)},${t.z.toFixed(1)} t=${c.time.toFixed(1)}`;
      assert.ok(Number.isFinite(t.x + t.z + t.h + t.y + t.pitch + t.v), at);
      if (moved > 2) {
        r.pops++;
        // a scooter that stood where the player is put back on the road makes room, and may turn up close by
        assert.ok(moved > 20 || c.reset > c.time - 0.1, `jumped ${moved.toFixed(1)} m: ${at}`);
        assert.ok(
          far > 90 ||
            (t.x - p.x) * Math.cos(p.h) + (t.z - p.z) * Math.sin(p.h) < 0 ||
            c.time < 0.1 ||
            c.reset > c.time - 0.1,
          `appeared ${far.toFixed(0)} m ahead: ${at}`,
        );
        lines.delete(t);
      } else {
        const a = Math.abs(wrap(t.h - o.h)) * DEG;
        r.turn = Math.max(r.turn, a);
        assert.ok(a < 20, `turned ${a.toFixed(0)} degrees in one step: ${at}`);
      }
      assert.notEqual(map.surface(t.x, t.z), 3, `inside a building: ${at}`);
      if (map.surface(t.x, t.z) !== 2) r.kerb++;
      if (!t.seg && Math.abs(t.off) < 0.3) {
        const q = lane(t),
          h = t.h - t.spin;
        assert.ok(Math.cos(h) * q.tx + Math.sin(h) * q.tz > 0.6, `against the traffic: ${at}`);
        assert.ok(!t.d.one || t.d.back === undefined);
        if (!t.d.one && q.lat > 0.1) {
          r.side++;
          assert.ok(far < 45, `right of the centre line (${q.lat.toFixed(2)}): ${at}`);
        }
        if (t.k.big) assert.ok(t.d.hw >= 4.95, `${at} is in a lane`);
      }
      const s = !t.seg && t.d.stop;
      if (s) {
        const q = s.line - t.s - t.half,
          st = signalState(s.sig, s.k, c.time),
          b = lines.get(t);
        if (b?.d === t.d && b.q > 0 && q <= 0) {
          r[st.state]++;
          if (st.state === 'red' && (json.signals.length, s.sig.app.length * 11.5 - st.left) > 0) r.late++;
        }
        if (q > 0 && q < 40 && st.state === 'red' && t.v < 0.3 && !halted.has(t)) {
          halted.add(t);
          r.stops++;
        }
        if (t.v > 2) halted.delete(t);
        lines.set(t, { d: t.d, q });
      } else lines.delete(t);
      if (far < FAR) r.near++;
      r.v += t.v;
      if (t.v > 0.5) r.moving++;
      r.stuck = Math.max(r.stuck, t.root === 5 ? 0 : t.stuck);
      o.x = t.x;
      o.z = t.z;
      o.h = t.h;
    }
    if (k % 3 === 0)
      for (let i = 0; i < T.length; i++)
        for (let j = i + 1; j < T.length; j++) {
          const a = T[i],
            b = T[j];
          if (!a.d || !b.d || Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 13) continue;
          const m = depth(a, b),
            key = i * 1000 + j;
          if (m > r.deep) {
            r.deep = m;
            r.pair = `${a.kind}/${b.kind} at ${a.x.toFixed(0)},${a.z.toFixed(0)} t=${c.time.toFixed(1)}`;
          }
          if (m > 0.5 && !(r.lastHit > c.time - 6)) {
            const s = (over.get(key) ?? 0) + DT * 3;
            over.set(key, s);
            r.long = Math.max(r.long, s);
            assert.ok(s < 0.75, `overlap ${m.toFixed(2)} m t=${c.time.toFixed(1)}: ${tell(a)} | ${tell(b)}`);
          } else over.delete(key);
        }
  }
  const n = r.steps * T.length;
  r.pop = r.near / r.steps;
  r.mean = r.v / n;
  r.flow = r.v / Math.max(1, r.moving);
  r.kerb = (100 * r.kerb) / n;
  return r;
}
const show = (name, r) =>
  console.log(
    `  ${name}: update ${(r.cpu / r.steps).toFixed(3)} ms mean, ${r.worst.toFixed(1)} ms worst | ${r.pop.toFixed(1)} alive | ${r.mean.toFixed(1)} m/s mean, ${r.flow.toFixed(1)} when moving | line crossed on green ${r.green}, amber ${r.amber}, red ${r.red}; stops ${r.stops} | deepest overlap ${r.deep.toFixed(2)} m (${r.pair ?? '-'}), longest > 0.5 m ${r.long.toFixed(1)} s | sharpest step ${r.turn.toFixed(1)} deg | off the tarmac ${r.kerb.toFixed(2)}% | new arrivals ${r.pops} | longest wait ${r.stuck.toFixed(1)} s | ${JSON.stringify(r.events)}`,
  );
const common = (r) => {
  assert.ok(r.pop > COUNT * 0.88 && r.pop <= COUNT, `${r.pop} alive`);
  assert.ok(r.mean > 2 && r.mean < 12, `mean speed ${r.mean}`);
  assert.ok(r.kerb < 1.5, `${r.kerb}% off the road`);
  assert.ok(r.red <= (r.green + r.amber) * 0.05 + 1, `${r.red} crossed on red, ${r.green} on green`);
};

// Shortest legal way between two roads, then a plain driver who follows it, holds his lane and brakes for others
const between = (a, b) => {
  const best = new Map([[a, 0]]),
    from = new Map(),
    open = new Set([a]);
  while (open.size) {
    let d = null;
    for (const q of open) if (!d || best.get(q) < best.get(d)) d = q;
    open.delete(d);
    if (d === b) break;
    for (const t of d.turns) {
      const w = best.get(d) + t.d.L;
      if (w < (best.get(t.d) ?? 1e9)) {
        best.set(t.d, w);
        from.set(t.d, d);
        open.add(t.d);
      }
    }
  }
  if (!best.has(b)) return null;
  const l = [b];
  while (l[0] !== a) l.unshift(from.get(l[0]));
  return l;
};
// first and last piece of a one-way street that starts at its most northern (-1) or southern (1) point
const street = (name, g) => {
  let d = net.dirs
    .filter((q) => nameOf(q) === name && q.live && q.one && q.hw > 5)
    .reduce((a, b) => (g * (a.z[0] - b.z[0]) > 0 ? a : b));
  const a = d;
  for (
    let n;
    (n = d.turns
      .filter((t) => nameOf(t.d) === name && t.d.live && Math.abs(t.turn) < 0.8)
      .sort((p, q) => Math.abs(p.turn) - Math.abs(q.turn))[0]?.d);
  )
    d = n;
  return [a, d];
};
const long = (w) => w.reduce((s, d) => s + d.L, 0),
  joinJM = (from) =>
    net.dirs
      .filter((d) => nameOf(d) === 'JM Road' && d.live && d.hw > 5)
      .sort((a, b) => a.z[0] - b.z[0])
      .find((d) => between(from, d)); // JM Road itself begins outside the area, so a round trip joins it a little further down
const pilot = (way) => {
  const P = [];
  for (const d of way)
    for (let i = 0; i < d.n; i++) {
      const s = i * d.ds;
      if (s < d.t0 || s > d.e1) continue;
      const l = -d.hw * 0.42;
      P.push([d.x[i] - d.tz[i] * l, d.z[i] + d.tx[i] * l, d.hw]);
    }
  let at = 0,
    idle = 0;
  return (c) => {
    const p = c.player.phys,
      v = p.speed;
    let b = 1e9;
    for (let k = 0; k < 60; k++) {
      const q = P[(at + k) % P.length],
        w = Math.hypot(q[0] - p.x, q[1] - p.z) + k * 0.2;
      if (w < b) {
        b = w;
        at = (at + k) % P.length;
        k = 0;
      }
    }
    const goal = P[(at + Math.ceil((5 + v * 0.55) / 2.5)) % P.length],
      later = P[(at + Math.ceil((9 + v * 1.8) / 2.5)) % P.length],
      a = wrap(Math.atan2(goal[1] - p.z, goal[0] - p.x) - p.h),
      curl = Math.abs(wrap(Math.atan2(later[1] - goal[1], later[0] - goal[0]) - p.h));
    let near = 1e9;
    const ch = Math.cos(p.h),
      sh = Math.sin(p.h);
    for (const t of c.traffic) {
      const dx = t.x - p.x,
        dz = t.z - p.z,
        f = dx * ch + dz * sh,
        l = -dx * sh + dz * ch;
      if (f > 0 && f < 45 && Math.abs(l) < 1.4 + t.wide) near = Math.min(near, f - t.half - 2.3);
    }
    const want = Math.min(goal[2] > 5 ? 17 : 9, 4 + 9 / (0.25 + curl), Math.sqrt(12 * Math.max(0, near - 2.5)));
    idle = v < 0.7 ? idle + DT : 0;
    c.lost = Math.max(c.lost ?? 0, b);
    if (idle > 25 || b > 30) {
      idle = 0;
      const q = P[(at + 4) % P.length];
      c.reset = c.time + DT;
      c.resets = (c.resets ?? 0) + 1;
      c.place(q[0], q[1], Math.atan2(P[(at + 6) % P.length][1] - q[1], P[(at + 6) % P.length][0] - q[0]));
    }
    return I({
      steer: Math.max(-1, Math.min(1, a * 2.4)),
      throttle: v < want ? Math.min(1, (want - v) * 0.4) : 0,
      brake: v > want + 0.5 && v > 0.5 ? Math.min(1, (v - want) * 0.25) : 0,
    });
  };
};

test('heights and surface decode', () => {
  const H = new Float32Array(
      bin.buffer.slice(bin.byteOffset + json.heights[0], bin.byteOffset + json.heights[0] + json.heights[1] * 4),
    ),
    rle = new Uint16Array(
      bin.buffer.slice(bin.byteOffset + json.surface[0], bin.byteOffset + json.surface[0] + json.surface[1] * 2),
    );
  assert.equal(H.length, json.hw * json.hh);
  let n = 0;
  for (let i = 1; i < rle.length; i += 2) n += rle[i];
  assert.equal(n, map.cells.length);
  for (const [i, j] of [
    [3, 5],
    [90, 100],
    [60, 180],
    [json.hw - 2, json.hh - 2],
  ]) {
    const x = json.box.x0 + i * json.step,
      z = json.box.z0 + j * json.step,
      a = H[j * json.hw + i],
      b = H[j * json.hw + i + 1],
      c = H[(j + 1) * json.hw + i],
      d = H[(j + 1) * json.hw + i + 1];
    assert.ok(Math.abs(map.height(x, z) - a) < 1e-3);
    assert.ok(Math.abs(map.height(x + json.step / 2, z + json.step / 2) - (a + b + c + d) / 4) < 1e-3);
  }
  for (const l of json.landmarks)
    assert.ok(Math.abs(map.height(l.x, l.z) - l.y) < 0.03, `${l.k}: ${map.height(l.x, l.z)} ${l.y}`); // the map builder's own answer
  let road = 0,
    all = 0;
  for (const e of json.graph.edges)
    for (let i = 0; i < e.p.length; i += 2) {
      all++;
      road += map.surface(e.p[i], e.p[i + 1]) === 2;
    }
  assert.ok(road / all > 0.99, `${road}/${all}`);
  assert.equal(map.surface(-5000, 0), 0);
  let shop = 0,
    m = 0;
  for (const t of json.tiles)
    for (const b of t.b ?? []) {
      let x = 0,
        z = 0;
      for (let i = 0; i < b.p.length; i += 2) {
        x += b.p[i];
        z += b.p[i + 1];
      }
      m++;
      shop += map.surface((2 * x) / b.p.length, (2 * z) / b.p.length) === 3;
    }
  assert.ok(shop / m > 0.8, `${shop}/${m}`);
  const e = json.graph.edges[0],
    g = map.slope(e.p[0], e.p[1]);
  assert.ok(
    Math.abs(g.gx - (map.height(e.p[0] + 3, e.p[1]) - map.height(e.p[0] - 3, e.p[1])) / 6) < 1e-9 &&
      Math.hypot(g.gx, g.gz) < 0.2,
  );
});
test('road names, reset points and the edge of the area', () => {
  for (const name of ['FC Road', 'JM Road']) {
    const p = on(name),
      r = map.road(p.x, p.z);
    assert.equal(r.name[1], name);
    assert.ok(r.d < r.hw && Math.abs(Math.hypot(r.tx, r.tz) - 1) < 1e-6);
    assert.ok(map.inPlay(p.x, p.z));
    assert.equal(map.surface(p.x, p.z), 2);
    assert.equal(map.lift(p.x, p.z), 0);
    assert.ok(Math.abs(p.y - map.height(p.x, p.z)) < 1e-6);
  }
  assert.equal(map.road(-5000, -5000), null);
  assert.ok(!map.inPlay(-5000, 0) && !map.inPlay(json.box.x0 + 1, json.box.z0 + 1));
  let s = 7;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i++) {
    const x = json.box.x0 + rnd() * (json.box.x1 - json.box.x0),
      z = json.box.z0 + rnd() * (json.box.z1 - json.box.z0),
      h = rnd() * 6.283,
      p = map.nearestRoadPoint(x, z, h);
    assert.ok(map.inPlay(p.x, p.z), `${p.x},${p.z}`);
    assert.equal(map.surface(p.x, p.z), 2, `${p.x},${p.z}`);
    let b = 1e9,
      D,
      k;
    for (const d of net.dirs)
      for (let j = 0; j < d.n; j++) {
        const q =
          Math.hypot(d.x[j] - p.x, d.z[j] - p.z) + (d.tx[j] * Math.cos(p.h) + d.tz[j] * Math.sin(p.h) > 0.97 ? 0 : 50);
        if (q < b) {
          b = q;
          D = d;
          k = j;
        }
      }
    const lat = (p.x - D.x[k]) * -D.tz[k] + (p.z - D.z[k]) * D.tx[k];
    assert.ok(lat < 0.2 || b > D.hw, `right half: ${lat}`);
  }
});
test('signals: one approach at a time, and the pause between greens is amber only', () => {
  for (const s of json.signals) {
    let gap = 0;
    const seen = new Set();
    for (let t = 0; t < 120; t += 0.05) {
      const st = s.app.map((_, k) => signalState(s, k, t)),
        g = st.filter((q) => q.state === 'green').length;
      assert.ok(g <= 1);
      assert.ok(st.filter((q) => q.state !== 'red').length === 1);
      st.forEach((q, k) => {
        if (q.state === 'green') seen.add(k);
        assert.ok(q.left > 0 && signalState(s, k, t + q.left + 1e-6).state !== q.state);
      });
      gap = g ? 0 : gap + 0.05;
      assert.ok(gap <= 2.56);
    }
    assert.equal(seen.size, s.app.length);
  }
});
test('FC and JM Road are whole, joined both ways, and no turn goes the wrong way', () => {
  const jm = street('JM Road', -1),
    fc = street('FC Road', 1);
  assert.ok(long(between(...jm)) > 1100 && long(between(...fc)) > 1100, 'cut in two');
  assert.ok(between(jm[1], fc[0]), 'no way from JM to FC Road');
  const back = joinJM(fc[1]);
  assert.ok(back && long(between(back, jm[1])) > 700, 'no way from FC to JM Road');
  for (const d of net.dirs) {
    const e = json.graph.edges.find((q) => q.id === d.id);
    assert.ok(e);
    if (e.one) assert.ok(Math.hypot(d.x[0] - e.p[0], d.z[0] - e.p[1]) < 0.01);
    assert.ok(d.t0 + d.t1 < d.L, `${d.id}`);
  }
});
test('five minutes parked on JM Road, near a signal', () => {
  const c = new City(map, solid, { seed: 1, start: on('JM Road', 0.62) }),
    r = watch(c, 300);
  show('parked', r);
  common(r);
  assert.ok(r.stops > 10 && r.green > 20, `${r.stops} stops, ${r.green} on green`);
  assert.ok(r.events.honk > 3);
});
// Round by FC and JM Road. from: which piece of road to start at, if not the top of JM Road
const drive = (seed, secs, from) => {
  const [a, b] = street('JM Road', -1),
    [f, g] = street('FC Road', 1),
    back = joinJM(g),
    all = [between(back, b), between(b, f).slice(1), between(f, g).slice(1), between(g, back).slice(1, -1)].flat(),
    n = from ? all.findIndex(from) : 0,
    way = [...all.slice(n), ...all.slice(0, n)],
    s = way[0],
    c = new City(map, solid, { seed, start: map.nearestRoadPoint(s.x[4], s.z[4], Math.atan2(s.tz[4], s.tx[4])) });
  let d = 0,
    x = c.player.phys.x,
    z = c.player.phys.z;
  const names = new Set(),
    go = pilot(way),
    r = watch(c, secs, (q, k) => {
      const p = q.player.phys,
        m = Math.hypot(p.x - x, p.z - z);
      if (m < 5) d += m;
      x = p.x;
      z = p.z;
      for (const e of q.events) if (e.type === 'road') names.add(e.name[1]);
      return go(q, k);
    });
  return { r, d, names, c };
};
test('five minutes driving round FC and JM Road', () => {
  const { r, d, names, c } = drive(2, 300);
  show('driving', r);
  console.log(`  drove ${d.toFixed(0)} m, ${c.resets ?? 0} resets, on ${[...names].join(', ')}`);
  common(r);
  assert.ok(d > 1500, `${d} m`);
  assert.ok(names.has('JM Road'));
});
// Here lanes get tighter, short pieces of road lie between two junctions and two streams meet: vehicles wedged into each other in every third traffic (#34).
// watch() fails when two are more than half a metre inside each other for 0.75 s
test('no wedges in the queues at the lower end of JM Road, whatever the traffic', () => {
  for (const seed of [3, 7, 8, 12]) {
    const { r } = drive(seed, 100, (d) => nameOf(d) === 'JM Road' && d.z[0] > 250);
    show(`traffic ${seed}`, r);
    common(r);
  }
});
test('queues build on red and clear on green', () => {
  const S = net.dirs.filter((d) => d.stop && d.one && d.hw > 5 && nameOf(d) === 'JM Road').sort((a, b) => b.L - a.L)[0];
  const p = map.nearestRoadPoint(S.x[S.n - 1], S.z[S.n - 1], 0);
  let q = 0,
    best = 0,
    greens = 0,
    cleared = 0;
  const wait = { bike: [], car: [] },
    mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  for (const seed of [1, 2]) {
    const c = new City(map, solid, { seed, start: { x: p.x + 60, z: p.z, h: 0 } });
    let was = 'x',
      line = [],
      gone = new Set(),
      at = new Map();
    for (let k = 0; k < 90 / DT; k++) {
      c.update(DT, I());
      const st = signalState(S.stop.sig, S.stop.k, c.time).state;
      if (st !== was) {
        if (st === 'green') {
          line = c.traffic.filter((t) => t.d === S && !t.seg && t.v < 1 && S.stop.line - t.s < 45 && t.s < S.stop.line);
          for (const t of line) wait[KINDS[t.kind].bike ? 'bike' : 'car'].push(S.stop.line - t.s - t.half);
          gone = new Set();
          best = Math.max(best, line.length);
        }
        if (was === 'green' && line.length) {
          greens++;
          q += line.length;
          cleared += line.filter((t) => gone.has(t)).length;
        }
        was = st;
      }
      for (const t of line) if (t.d !== S || t.s + t.half > S.stop.line) gone.add(t);
    }
  }
  console.log(
    `  ${greens} greens, ${q} waiting, ${cleared} got away, longest queue ${best}; bikes stood ${mean(wait.bike).toFixed(1)} m from the line, the rest ${mean(wait.car).toFixed(1)} m`,
  );
  assert.ok(greens >= 2 && best >= 3);
  assert.ok(cleared / q > 0.75, `${cleared}/${q}`);
});
test('slides refill nitrous, driving straight does not', () => {
  const gain = (side) => {
    const c = new City(map, solid, { seed: 1, density: 0, start: on('JM Road') }),
      p = c.player.phys;
    p.nitro = 0.2;
    for (let k = 0; k < 30; k++) {
      p.vx = 14 * Math.cos(p.h) - side * Math.sin(p.h);
      p.vz = 14 * Math.sin(p.h) + side * Math.cos(p.h);
      c.update(DT, I());
    }
    return p.nitro - 0.2;
  };
  assert.ok(Math.abs(gain(0)) < 1e-6);
  assert.ok(gain(7) > 0.02);
});
test('the same seed gives the same evening', () => {
  const go = (seed) => {
    const c = new City(map, solid, { seed, start: on('JM Road') });
    for (let k = 0; k < 900; k++) c.update(DT, I({ throttle: 0.4, steer: Math.sin(k / 40) * 0.1 }));
    return JSON.stringify([c.player.phys.x, c.traffic.map((t) => [t.kind, t.x, t.z, t.h, t.v, t.hue])]);
  };
  const a = go(5);
  assert.equal(a, go(5));
  assert.notEqual(a, go(6));
});
test('the mix looks like Pune, and scales with density', () => {
  const c = new City(map, solid, { seed: 1 }),
    n = (f) => c.traffic.filter(f).length / c.traffic.length;
  assert.equal(c.traffic.length, COUNT);
  assert.ok(Math.abs(n((t) => KINDS[t.kind].bike) - 0.45) < 0.05);
  assert.ok(Math.abs(n((t) => t.kind === 'auto') - 0.2) < 0.04);
  assert.ok(c.traffic.some((t) => t.kind === 'bus'));
  assert.equal(new City(map, solid, { density: 0.5 }).traffic.length, COUNT / 2);
  assert.equal(c.mode, 'roam');
  assert.equal(c.cars[0], c.player);
});
test('traffic can be thinned and filled again while driving', () => {
  const c = new City(map, solid, { seed: 5, density: 0.5, start: on('FC Road') });
  for (const d of [0.24, 1, 0.5]) {
    c.setDensity(d);
    for (let k = 0; k < 25 / DT; k++) c.update(DT, I());
    const n = Math.round(COUNT * d);
    assert.equal(c.traffic.length, n);
    assert.ok(
      c.traffic.filter((t) => t.d).length >= n * 0.8,
      `${d}: ${c.traffic.filter((t) => t.d).length} of ${n} on the road`,
    );
    assert.ok(
      c.traffic.every((t) => !t.lead || t.lead.player || c.traffic.includes(t.lead)),
      'nobody follows a vehicle that is gone',
    );
  }
});
test('bumps shove both, are reported, and traffic brakes, honks and drives back to its lane', () => {
  let tried = 0;
  for (const seed of [1, 2, 3, 4]) {
    const c = new City(map, solid, { seed, start: on('JM Road', 0.6) });
    for (let k = 0; k < 150; k++) c.update(DT, I());
    const p = c.player.phys,
      t = c.traffic.find(
        (q) =>
          q.kind !== 'bus' &&
          q.d.hw > 5 &&
          !q.seg &&
          q.d.L - q.s > 25 &&
          q.s > 12 &&
          q.v > 4 &&
          !c.traffic.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 9),
      );
    if (!t) continue;
    tried++;
    const side = t.lat > 0 ? -1 : 1;
    p.reset(t.x - t.tz * side * 3.2, t.z + t.tx * side * 3.2, t.h - side * 0.5);
    p.vx = Math.cos(p.h) * 12;
    p.vz = Math.sin(p.h) * 12;
    let hit = null,
      off = 0,
      honks = 0,
      slow = 99;
    const v0 = t.v;
    const look = () => {
      honks += c.events.some((e) => e.type === 'honk' && e.who === t.id);
      if (hit) slow = Math.min(slow, t.v);
    };
    for (let k = 0; k < 40; k++) {
      c.update(DT, I());
      look();
      hit ??= c.events.find((e) => e.type === 'hit') ?? null;
      off = Math.max(off, Math.abs(t.off));
    }
    assert.ok(hit && hit.v > 1.5 && Math.hypot(hit.x - t.x, hit.z - t.z) < 25, 'no hit');
    assert.ok(off > 0.08, `pushed ${off}`);
    p.reset(t.x - 60 * t.tx, t.z - 60 * t.tz, 0);
    let k = 0;
    for (; k < 1500 && (Math.abs(t.off) > 0.1 || Math.abs(t.spin) > 0.05); k++) {
      const was = Math.abs(t.off);
      c.update(DT, I());
      look();
      // it never moves sideways by itself while it stands
      if (t.v === 0 && !t.push) assert.ok(Math.abs(Math.abs(t.off) - was) < 1e-6);
    }
    assert.ok(k < 1500, `still ${t.off} off after ${k} pictures: ${tell(t)}`);
    assert.ok(honks > 0 && slow < v0 * 0.5, `${honks} honks, from ${v0} to ${slow} m/s`);
  }
  assert.ok(tried > 1);
});
test('the player stays in the area, out of buildings, and hears names and horns', () => {
  const c = new City(map, new Colliders(), { seed: 3, start: on('FC Road') }),
    p = c.player.phys,
    seen = [];
  for (let k = 0; k < 60; k++) {
    c.update(DT, I());
    seen.push(...c.events.filter((e) => e.type === 'road').map((e) => e.name[1]));
  }
  assert.deepEqual(seen, ['FC Road']);
  for (const [x, z] of json.play)
    for (const h of [0, 2, 4]) {
      p.reset(x, z, h);
      p.vx = Math.cos(h) * 30;
      p.vz = Math.sin(h) * 30;
      for (let k = 0; k < 30; k++) {
        c.update(DT, I({ throttle: 1 }));
        assert.ok(map.wall(p.x, p.z).d > 0.6, `out at ${p.x},${p.z}`);
      }
    }
  const b = json.tiles
    .flatMap((t) => t.b ?? [])
    .find((q) => {
      let x = 0,
        z = 0;
      for (let i = 0; i < q.p.length; i += 2) {
        x += q.p[i];
        z += q.p[i + 1];
      }
      q.c = [(2 * x) / q.p.length, (2 * z) / q.p.length];
      return map.wall(...q.c).d > 20 && map.surface(...q.c) === 3;
    });
  p.reset(...b.c, 0);
  for (let k = 0; k < 15; k++) c.update(DT, I());
  assert.equal(map.surface(p.x, p.z), 2);
  assert.ok(!c.traffic.some((t) => depth(t, { x: p.x, z: p.z, h: p.h, half: 2.2, wide: 0.9 }) > 0.2));
});
