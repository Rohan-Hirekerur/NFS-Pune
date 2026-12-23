// The way that the made-up drivers of the tests take: the shortest legal one through some places, and the line in the lane that a person would keep.
import assert from 'node:assert/strict';
export const STEP = 1.5; // metres between the points of the route
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const off = (d, x, z) => {
  let m = 1e9;
  for (let i = 0; i < d.n; i++) m = Math.min(m, Math.hypot(d.x[i] - x, d.z[i] - z));
  return m;
};
// the shortest legal way from one direction of road to any of the wanted ones, never turning back on itself
function way(from, wanted) {
  const cost = new Map([[from, 0]]),
    back = new Map(),
    open = new Set([from]);
  while (open.size) {
    let d = null;
    for (const q of open) if (!d || cost.get(q) < cost.get(d)) d = q;
    open.delete(d);
    if (wanted.has(d)) {
      const l = [];
      for (let q = d; q !== from; q = back.get(q)) l.unshift(q);
      return l;
    }
    for (const t of d.turns) {
      if (!t.d.live || Math.abs(t.turn) > 2.4) continue;
      const c = cost.get(d) + d.L;
      if (c >= (cost.get(t.d) ?? 1e9)) continue;
      cost.set(t.d, c);
      back.set(t.d, d);
      open.add(t.d);
    }
  }
  return null;
}
// The line a driver keeps through the places on the list, [street, x, z] each, as evenly spaced points with a heading
export function route(net, via, nameOf) {
  const near = via.map(([name, x, z]) => {
    const l = net.dirs.filter((d) => d.live && nameOf(d) === name),
      best = Math.min(...l.map((d) => off(d, x, z)));
    assert.ok(best < 60, `no ${name} near ${x},${z}`);
    return new Set(l.filter((d) => off(d, x, z) < best + 3));
  });
  // a two-way street can be entered either way: take the start that gives the shorter drive
  let chain = null,
    low = 1e9;
  for (const first of near[0]) {
    const l = [first];
    for (let i = 1; i < near.length; i++) {
      const leg = way(l.at(-1), near[i]);
      if (!leg) break;
      l.push(...leg);
      if (i === near.length - 1) {
        const L = l.reduce((a, d) => a + d.L, 0);
        if (L < low) {
          low = L;
          chain = l;
        }
      }
    }
  }
  assert.ok(chain, 'no legal way through the places on the list');
  // the line a driver keeps: the left half of a two-way road, the middle of a one-way one, and a smooth curve through each junction
  const raw = [];
  let prev = null;
  for (const d of chain) {
    const own = [];
    for (let i = 0; i < d.n; i++) {
      const s = i * d.ds;
      if (s < d.t0 || s > d.e1) continue;
      let lat = d.one ? 0 : -d.hw / 2;
      if (d.tight) {
        const a = d.left[i],
          b = d.right[i];
        lat = a > b ? (a + b) / 2 : clamp(lat, a, b);
      }
      own.push({ x: d.x[i] - d.tz[i] * lat, z: d.z[i] + d.tx[i] * lat, tx: d.tx[i], tz: d.tz[i] });
    }
    if (!own.length) continue;
    if (prev) {
      const q = own[0],
        k = Math.hypot(q.x - prev.x, q.z - prev.z) * 0.4;
      for (let u = 0.1; u < 1; u += 0.1) {
        const v = 1 - u,
          at = (a, b, c, e) => v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * e;
        raw.push({
          x: at(prev.x, prev.x + prev.tx * k, q.x - q.tx * k, q.x),
          z: at(prev.z, prev.z + prev.tz * k, q.z - q.tz * k, q.z),
        });
      }
    }
    raw.push(...own);
    prev = own.at(-1);
  }
  // evenly spaced
  const P = [{ x: raw[0].x, z: raw[0].z }];
  for (let i = 1; i < raw.length; i++) {
    let a = P.at(-1),
      r = Math.hypot(raw[i].x - a.x, raw[i].z - a.z);
    while (r >= STEP) {
      a = { x: a.x + ((raw[i].x - a.x) * STEP) / r, z: a.z + ((raw[i].z - a.z) * STEP) / r };
      P.push(a);
      r -= STEP;
    }
  }
  const n = P.length,
    at = (i) => P[clamp(i, 0, n - 1)];
  P.forEach((p, i) => (p.h = Math.atan2(at(i + 1).z - at(i - 1).z, at(i + 1).x - at(i - 1).x)));
  return P;
}
