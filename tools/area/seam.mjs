// Where a new part of the city meets older ones ("joins" in area.json). The older part stays as it is, up to the end of the strip it has built beyond its barricades.
// The new one begins on that line and takes over what it finds there: the height of the ground, and the lines and widths of the streets.
import fs from 'node:fs';
import { ROOT, STEP, TILE, readArea, dataDir } from './world.mjs';
const at = (f) => new URL(f, ROOT),
  file = (id) => at(`${dataDir(id)}seam.json`),
  HOLD = 14, // metres past the line in which the ground still has exactly the old height, so that the cells on both sides of it share their corners
  FADE = 90, // metres in which it goes over to the new height
  EASE = 45, // metres in which a street goes over to its new line and width
  SAME = 2.2, // metres: lines of the same street in both parts are never farther apart, not even in a bend
  PAST = 12; // metres past the line in which an older street that goes on is still followed, so that a bend on the line has one shape
const ease = (v) => 0.5 + 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, v))),
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const inside = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [d, e] = p[j];
    if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};
// the nearest point of a line: how far, where, and in which piece of it
const nearest = (p, x, z) => {
  let m = { d: 1e9 };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
      q = [a[0] + dx * t, a[1] + dz * t],
      d = Math.hypot(q[0] - x, q[1] - z);
    if (d < m.d) m = { d, q, i, t };
  }
  return m;
};
export const toEdge = (p, x, z) => nearest([...p, p[0]], x, z).d;

// What a finished map leaves behind for the parts that join it later. Written by every build. scene: the outline of everything built
export function leaveSeam(id, { scene, edges, dividers }) {
  const n = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(
    file(id),
    JSON.stringify({
      scene,
      dividers: dividers.length > 0,
      edges: edges.map((e) => ({
        name: e.name,
        k: e.k,
        one: e.one,
        c: e.c,
        p: e.p.map((q) => q.map(n)),
        hw: e.hw.map(n),
      })),
    }),
  );
}
// The older parts as the map builder needs them. All empty and false for a part that joins nothing.
export function neighbours(ids) {
  const old = ids.map((id) => {
    const A = readArea(id);
    if (!fs.existsSync(file(id)) || !fs.existsSync(at(`${A.out}.json`)))
      throw new Error(`Build ${id} first: node tools/build-city.mjs --area=${id}`);
    const map = JSON.parse(fs.readFileSync(at(`${A.out}.json`), 'utf8')),
      bin = fs.readFileSync(at(`${A.out}.bin`)),
      [o, n] = map.heights;
    return {
      id,
      A,
      map,
      play: A.play,
      ...JSON.parse(fs.readFileSync(file(id), 'utf8')),
      heights: new Float32Array(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + n * 4)),
    };
  });
  const theirs = (x, z) => old.some((o) => o.scene.some((r) => inside(r, x, z))),
    theirPlay = (x, z) => old.some((o) => inside(o.play, x, z));
  return {
    old,
    theirs,
    theirPlay,
    scenes: old.flatMap((o) => o.scene),
    widths: Object.assign({}, ...old.map((o) => o.A.widths)),
    houses: old.flatMap((o) =>
      o.map.tiles.flatMap((t) =>
        (t.b ?? []).map((b) => Array.from({ length: b.p.length / 2 }, (_, i) => [b.p[i * 2], b.p[i * 2 + 1]])),
      ),
    ),
    // its metro, as Auto.metro wants it
    get rail() {
      const all = old.flatMap(({ map, heights }) =>
          map.landmarks
            .filter((l) => l.k === 'metro')
            .map((l) => {
              const p = Array.from({ length: l.p.length / 2 }, (_, i) => [l.p[i * 2], l.p[i * 2 + 1]]),
                b = map.box,
                // tracks made by hand follow the ground (deckY in tools/landmarks/parts/d.js)
                deck = ([x, z]) =>
                  Math.max(5.2, 11.5 + heights[Math.round((z - b.z0) / STEP) * map.hw + Math.round((x - b.x0) / STEP)]);
              return { p, a: l.top?.[0] ?? deck(p[0]), b: l.top?.at(-1) ?? deck(p.at(-1)) };
            }),
        ),
        ends = all.flatMap(({ p, a, b }) => [
          [...p[0], a],
          [...p.at(-1), b],
        ]);
      return {
        lines: all.map((l) => l.p),
        ends: ends.filter((e, i) => !ends.some((q, j) => i !== j && dist(q, e) < 1)), // where no other piece goes on
        stations: old.flatMap(({ map }) => map.landmarks.filter((l) => l.k === 'station').map((l) => [l.x, l.z])),
      };
    },
    // a landmark that an older part shows already. It lists more than it shows: only those in its own squares are drawn
    has: (l) =>
      old.some(
        ({ map }) =>
          map.landmarks.some((q) => q.k === l.k && Math.hypot(q.x - l.x, q.z - l.z) < 6) &&
          map.tiles.some((t) => l.x >= t.x && l.x < t.x + TILE && l.z >= t.z && l.z < t.z + TILE),
      ) ||
      (l.x !== undefined && theirs(l.x, l.z)),
    // Takes over the height of the ground. All maps share one grid, so corners of cells lie on corners of cells.
    level(heights, box, cols, rows) {
      if (!old.length) return;
      const pins = [],
        fixed = new Uint8Array(heights.length);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const x = box.x0 + i * STEP,
            z = box.z0 + j * STEP;
          for (const o of old) {
            const b = o.map.box;
            if (x < b.x0 || z < b.z0 || x > b.x1 || z > b.z1) continue;
            const d = Math.min(...o.scene.map((r) => toEdge(r, x, z)));
            if (!o.scene.some((r) => inside(r, x, z)) && d > HOLD) continue;
            const v = o.heights[((z - b.z0) / STEP) * o.map.hw + (x - b.x0) / STEP],
              k = j * cols + i;
            if (d < 2 * HOLD) pins.push([x, z, v - heights[k]]);
            heights[k] = v;
            fixed[k] = 1;
            break;
          }
        }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          if (fixed[k]) continue;
          let best = FADE,
            v = 0;
          for (const p of pins) {
            const d = Math.hypot(p[0] - box.x0 - i * STEP, p[1] - box.z0 - j * STEP);
            if (d < best) {
              best = d;
              v = p[2];
            }
          }
          heights[k] += v * ease(best / FADE);
        }
    },
    // Takes over the streets. Gives those that are left to build, and the ones that have no counterpart on the other side: { x, z, name }
    streets(edges) {
      if (!old.length) return { edges, loose: [] };
      const all = old.flatMap((o) => o.edges.map((e) => ({ ...e, own: o }))),
        loose = [],
        out = [];
      for (const e of edges) {
        const there = e.p.map((q) => theirs(...q));
        if (e.p.every((q) => theirPlay(...q))) continue; // wholly inside an older part
        if (!there.includes(true)) {
          out.push(e);
          continue;
        }
        const pin = e.p.map((q, i) => {
          if (!there[i] && !old.some((o) => o.scene.some((r) => toEdge(r, ...q) < PAST))) return null;
          let m = null;
          for (const o of all) {
            if (o.k !== e.k || o.name !== e.name) continue;
            const n = nearest(o.p, ...q);
            if (!there[i] && n.t === (n.i === 1 ? 0 : 1) && (n.i === 1 || n.i === o.p.length - 1)) continue; // it has ended before
            if (n.d < (m?.d ?? SAME)) m = { d: n.d, q: n.q, hw: o.hw[n.i - 1] + (o.hw[n.i] - o.hw[n.i - 1]) * n.t };
          }
          return m;
        });
        // the older part has not built it, so there is a wall or a garden: it ends on the line
        if (pin.filter((m, i) => m && there[i]).length < there.filter(Boolean).length * 0.9) {
          const i = there.indexOf(false),
            run = [];
          for (let k = i; k >= 0 && k < e.p.length && !there[k]; k++) run.push(k);
          loose.push({ x: e.p[Math.max(0, i)][0], z: e.p[Math.max(0, i)][1], name: e.name });
          if (run.length > 2) {
            const from = run[0],
              to = run.at(-1);
            out.push({
              ...e,
              p: run.map((k) => e.p[k]),
              hw: run.map((k) => e.hw[k]),
              room: run.map((k) => e.room[k]),
              a: from ? `${e.a}|${e.b}|cut` : e.a,
              b: to < e.p.length - 1 ? `${e.b}|${e.a}|cut` : e.b,
              len: run.slice(1).reduce((s, k) => s + dist(e.p[k], e.p[k - 1]), 0),
            });
          }
          continue;
        }
        const s = [0];
        for (let i = 1; i < e.p.length; i++) s.push(s[i - 1] + dist(e.p[i], e.p[i - 1]));
        const p = e.p.map((q) => [...q]);
        e.p.forEach((q, i) => {
          let by = 1e9,
            k = -1;
          pin.forEach((m, j) => {
            const d = m ? Math.abs(s[j] - s[i]) : 1e9;
            if (d < by) {
              by = d;
              k = j;
            }
          });
          // the first point past the line follows too, because the street crosses the line between two points
          const w = ease((by - 6) / EASE);
          p[i] = [q[0] + (pin[k].q[0] - e.p[k][0]) * w, q[1] + (pin[k].q[1] - e.p[k][1]) * w];
          e.hw[i] += (pin[k].hw - e.hw[i]) * w;
        });
        e.p = p;
        out.push(e);
      }
      return { edges: out, loose };
    },
  };
}
