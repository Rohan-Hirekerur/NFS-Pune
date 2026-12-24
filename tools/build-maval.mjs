// Builds public/car/maval.glb, the tall four-wheel drive. Usage: node tools/build-maval.mjs [views]   (reads data/raw/maval_original.glb)
// It takes half a minute. With 40 views instead of 150 it takes ten seconds: good enough to try something, not for the game.
// The source is a drawing with a material for every kind of part and no pictures. Kept are body, bumpers, grille and spokes; the maker's names, the plates, lamps, tyres and brakes are
// taken off and modelled here. What nobody can see is left out, and corners the light does not reach are darkened. Game space: +x front, +y up, +z right, metres.
import fs from 'node:fs';
import earcut from 'earcut';
import { add, carParts, collector, cross, dot, len, lerp, rev, sub, unit, writeCar } from './car-parts.mjs';
const root = new URL('../', import.meta.url),
  { out, part, tri } = collector(),
  { lathe, facet, tyre, disc, caliper, nut, grey } = carParts(tri),
  smooth = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

// ---------- source ----------
// In the drawing x runs from the front bumper to the spare wheel, y from left to right and z up, in units of its own. All places below that are given in units are places in the drawing.
const K = 4.428 / 181.57,
  MID = [115.13, 38.74],
  game = ([x, y, z]) => [(MID[0] - x) * K, z * K, (y - MID[1]) * K];
const parts = (() => {
  const src = fs.readFileSync(new URL('data/raw/maval_original.glb', root)),
    jl = src.readUInt32LE(12),
    J = JSON.parse(src.subarray(20, 20 + jl)),
    read = (i) => {
      const a = J.accessors[i],
        v = J.bufferViews[a.bufferView],
        n = { SCALAR: 1, VEC3: 3 }[a.type],
        [size, get] = { 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] }[
          a.componentType
        ],
        o = 28 + jl + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
        st = v.byteStride ?? n * size;
      return Array.from({ length: a.count }, (_, k) => {
        const r = Array.from({ length: n }, (_, c) => src[get](o + k * st + c * size));
        return n === 1 ? r[0] : r;
      });
    },
    list = [];
  for (const m of J.meshes)
    for (const q of m.primitives) {
      if (q.attributes.NORMAL === undefined || (q.mode ?? 4) !== 4) continue; // the lines of the drawing
      const mat = J.materials[q.material].name,
        P = read(q.attributes.POSITION),
        N = read(q.attributes.NORMAL),
        I = q.indices === undefined ? P.map((_, i) => i) : read(q.indices),
        // what hangs together is one part
        ids = new Map(),
        up = [],
        top = (i) => {
          while (up[i] !== i) i = up[i] = up[up[i]];
          return i;
        },
        at = P.map((p) => {
          const k = p.map((v) => Math.round(v * 500)).join();
          if (!ids.has(k)) ids.set(k, up.push(up.length) - 1);
          return ids.get(k);
        }),
        by = new Map();
      for (let i = 0; i < I.length; i += 3)
        for (const k of [1, 2]) {
          const a = top(at[I[i]]),
            b = top(at[I[i + k]]);
          up[b] = a;
        }
      for (let i = 0; i < I.length; i += 3) {
        const r = top(at[I[i]]);
        if (!by.has(r)) by.set(r, { mat, t: [], lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9] });
        const c = by.get(r),
          p = [0, 1, 2].map((k) => P[I[i + k]]);
        c.t.push({ p, n: [0, 1, 2].map((k) => N[I[i + k]]) });
        for (const v of p)
          for (let a = 0; a < 3; a++) {
            c.lo[a] = Math.min(c.lo[a], v[a]);
            c.hi[a] = Math.max(c.hi[a], v[a]);
          }
      }
      list.push(...by.values());
    }
  return list;
})();

// ---------- what becomes of each part ----------
// null: left out. 'rim': one of the five wheels, kept once. Otherwise [material of the game, colour: rgb times the material's own, brightness of a lamp 0 to 2]
const WHEEL = { front: 50.5, rear: 166.5, z: 16.3, right: 70.05, R: 16.3 * K, q: 11.55 * K, h: 5.55 * K },
  SPARE = [200.4, 38.8, 42.7],
  within = (c, lo, hi) => c.lo.every((v, i) => v >= lo[i]) && c.hi.every((v, i) => v <= hi[i]),
  any = 1e4;
function role(c) {
  const m = c.mat,
    [x, y, z] = c.lo.map((v, i) => (v + c.hi[i]) / 2);
  // wheels
  const rolling = /^(Silver|Rim_Ring|Color_M0[24678]|Color_M03|material)/.test(m);
  if (rolling && within(c, [194.8, 22, 26], [206, 56, 60])) return null;
  if (rolling && c.hi[2] < 32.8 && (c.hi[1] < 13.2 || c.lo[1] > 64.3))
    for (const at of [WHEEL.front, WHEEL.rear])
      if (c.lo[0] > at - 16.6 && c.hi[0] < at + 16.6)
        return at === WHEEL.front && c.lo[1] > 64.3 && /^(Silver|Rim_Ring|Color_M0[268])/.test(m) ? 'rim' : null;
  // names of the maker and of the model: on the grille, on both flanks, at the back
  if (/^Silver/.test(m)) return null;
  if (/^Carpaint/.test(m) && within(c, [31, 30, 42.6], [31.9, 48, 43.8])) return null;
  // plates
  if (/^(Color_M00|material)/.test(m) && c.lo[1] > 29 && c.hi[1] < 48.5 && z < 28 && (x < 26.2 || x > 193.3))
    return null;
  // lamps: only the ring in the headlamps, the frames at the back and the small ones stay
  if (/^Glass_/.test(m) || (m === 'Color_M05' && c.t.length === 3193)) return null;
  if (m === 'material' && c.t.length === 2348) return ['Headlight', [1, 1, 1, 2]];
  if (m === 'material' && x < 33 && z > 35 && z < 43.4) return null;
  if (m === 'Signal_Color') return ['Signallight', [1, 1, 1, 0.8]];
  if (m === 'Color_M00' && x < 33 && z > 36) return ['Signallight', [1.6, 1.6, 1.6, 1.2]];
  if (m === 'Color_M00' && x < 26) return null; // fog lamps
  if (m === 'Color_B06')
    return z > 60
      ? ['Stoplight', [1, 1, 1, 1.4]]
      : z > 30
        ? ['Brakelight', [1, 1, 1, 1.7]]
        : ['Stoplight', [1.2, 1, 1, 0.2]];
  if (x > 192.3 && x < 193.5 && z > 33 && z < 42.1 && (c.hi[1] < 10.7 || c.lo[1] > 66.8) && !/^Carpaint/.test(m))
    return m === 'Color_M08' ? ['Trim', [1, 1, 1, 1]] : null;
  if (m === 'Color_M00') return c.hi[0] > 95 && c.t.length === 51 ? ['Mirror', [1, 1, 1, 1]] : ['Trim', [1, 1, 1, 1]];
  if (m === 'Color_M03') return ['Chrome', [0.6, 0.6, 0.6, 1]];
  if (/^Carpaint/.test(m)) return ['Paint 1', [1, 1, 1, 1]];
  if (m === 'Roof_Color') return ['Paint 2', [1, 1, 1, 1]];
  if (m === 'Black_Tinted_Glass') return ['Glass'];
  if (m === 'Color_M05') return ['Trim', [3.6, 3.6, 3.7, 1]]; // the plate in the middle of each bumper
  if (m === 'Color_M02') return ['Trim', [3, 3, 3.1, 1]]; // side steps
  return ['Trim', [1.7, 1.7, 1.7, 1]]; // bumpers, arches, mirrors, handles
}
const body = [],
  rim = [];
for (const c of parts) {
  const r = role(c);
  if (!r) continue;
  if (r === 'rim') rim.push(c);
  else body.push({ ...c, look: r });
}

// ---------- the name engraved in the mirrors ----------
// The flat front of the mirror housing is cut round its letters. Everything in it that lies on that plane or behind it goes, and one smooth plate closes it.
for (const c of body.filter((c) => c.mat === 'Color_M08' && c.t.length > 3000)) {
  const flat = new Map();
  for (const t of c.t) {
    const u = unit(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
    if (u[0] > -0.7) continue; // looks ahead
    const k = [...u.map((v) => Math.round(v * 50)), Math.round(dot(u, t.p[0]) * 20)].join();
    if (!flat.has(k)) flat.set(k, { u, d: dot(u, t.p[0]), n: 0 });
    flat.get(k).n++;
  }
  const { u, d } = [...flat.values()].sort((a, b) => b.n - a.n)[0], // letters cut a plane into many small triangles
    on = (p) => dot(u, p) - d,
    face = c.t.filter((t) => t.p.every((p) => Math.abs(on(p)) < 0.02)),
    A = unit(cross(u, [0, 0, 1])),
    B = cross(A, u),
    P = face.flatMap((t) => t.p).map((p) => [dot(A, p), dot(B, p)]),
    [a0, a1, b0, b1] = [0, 1].flatMap((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]),
    inside = (p) => {
      const [a, b] = [dot(A, p), dot(B, p)];
      return a > a0 + 0.35 && a < a1 - 0.35 && b > b0 + 0.35 && b < b1 - 0.35 && on(p) < 0.02 && on(p) > -0.6;
    },
    // round the outside, by angle
    hull = [...P]
      .sort((p, q) => p[0] - q[0] || p[1] - q[1])
      .reduce(
        (H, p, _, all) => {
          void all;
          for (const [h, s] of [
            [H[0], 1],
            [H[1], -1],
          ]) {
            while (h.length > 1) {
              const [x, y] = [h.at(-2), h.at(-1)];
              if (((y[0] - x[0]) * (p[1] - x[1]) - (y[1] - x[1]) * (p[0] - x[0])) * s > 1e-9) break;
              h.pop();
            }
            h.push(p);
          }
          return H;
        },
        [[], []],
      ),
    ring = [...hull[0], ...hull[1].reverse().slice(1, -1)].map(
      ([a, b]) =>
      add(add(u.map((v) => v * d), A, a), B, b), // prettier-ignore
    ),
    before = c.t.length;
  c.t = c.t.filter((t) => !face.includes(t) && !t.p.every(inside));
  for (let i = 1; i < ring.length - 1; i++) {
    const t = [ring[0], ring[i], ring[i + 1]];
    if (dot(cross(sub(t[1], t[0]), sub(t[2], t[0])), u) < 0) t.reverse();
    c.t.push({ p: t, n: [u, u, u] });
  }
  console.log('mirror', before, '->', c.t.length);
}

// ---------- which triangles can be seen, from which side, and how much sky each corner sees ----------
// The car is drawn from many directions into a picture of distances. From below the road nobody looks, but the wet road mirrors the car, so a little under the horizon counts.
const T = body.flatMap((c) =>
  c.t.map((t) => {
    const p = t.p.map(game),
      n = t.n.map(([x, y, z]) => unit([-x, z, y])),
      u = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    return { look: c.look, p, n, u: unit(u), area: len(u), front: 0, back: 0 };
  }),
).filter((t) => t.area > 1e-9); // prettier-ignore
const LOOKS = +process.argv[2] || 150,
  VIEWS = Array.from({ length: LOOKS }, (_, i) => {
    const y = lerp(-0.42, 0.995, (i + 0.5) / LOOKS),
      a = i * 2.39996,
      r = Math.sqrt(1 - y * y);
    return [r * Math.cos(a), y, r * Math.sin(a)];
  }),
  SIZE = 1200,
  HALF = 2.62,
  PIXEL = (HALF * 2) / SIZE,
  CENTRE = [0, 0.93, 0],
  // corners that share a place and a direction see the same sky
  corners = new Map();
for (const t of T)
  t.c = t.p.map((p, k) => {
    const key = [...p.map((v) => Math.round(v * 1000)), ...t.n[k].map((v) => Math.round(v * 6))].join();
    if (!corners.has(key)) corners.set(key, { p: add(p, t.n[k], 0.006), n: t.n[k], sky: 0, all: 0 });
    return corners.get(key);
  });
// one triangle into the picture of distances; the nearest wins
function fill(depth, SIZE, F, o) {
  const ax = F[o],
    ay = F[o + 1],
    az = F[o + 2],
    bx = F[o + 3] - ax,
    by = F[o + 4] - ay,
    cx = F[o + 6] - ax,
    cy = F[o + 7] - ay,
    det = bx * cy - by * cx;
  if (Math.abs(det) < 1e-9) return;
  const bz = (F[o + 5] - az) / det,
    cz = (F[o + 8] - az) / det,
    x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 0.5)),
    x1 = Math.min(SIZE - 1, Math.floor(ax + Math.max(0, bx, cx) - 0.5)),
    y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - 0.5)),
    y1 = Math.min(SIZE - 1, Math.floor(ay + Math.max(0, by, cy) - 0.5)),
    way = Math.sign(det),
    all = Math.abs(det);
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5 - ay;
    let inside = false;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - ax,
        u = px * cy - py * cx,
        v = py * bx - px * by;
      if (u * way < 0 || v * way < 0 || (u + v) * way > all) {
        if (inside) break; // past the end of this row
        continue;
      }
      inside = true;
      const z = az + u * bz + v * cz,
        i = y * SIZE + x;
      if (z > depth[i]) depth[i] = z;
    }
  }
}
{
  const depth = new Float32Array(SIZE * SIZE),
    n = T.length,
    P = new Float64Array(T.flatMap((t) => t.p.flat())),
    F = new Float64Array(n * 9),
    solid = T.map((t) => t.look[0] !== 'Glass'); // one can look through the windows
  const free = (x, y, z) => !(depth[Math.floor(y) * SIZE + Math.floor(x)] > z);
  for (const d of VIEWS) {
    const e = unit(cross([0, 1, 0], d)),
      f = cross(d, e),
      flat = (A, i, B, j) => {
        const x = A[i] - CENTRE[0],
          y = A[i + 1] - CENTRE[1],
          z = A[i + 2] - CENTRE[2];
        B[j] = (x * e[0] + y * e[1] + z * e[2] + HALF) / PIXEL;
        B[j + 1] = (x * f[0] + y * f[1] + z * f[2] + HALF) / PIXEL;
        B[j + 2] = x * d[0] + y * d[1] + z * d[2];
      };
    depth.fill(-99);
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      for (let k = 0; k < 9; k += 3) flat(P, o + k, F, o + k);
      if (!solid[t]) continue;
      fill(depth, SIZE, F, o);
    }
    for (let t = 0; t < n; t++) {
      const s = dot(T[t].u, d),
        k = Math.abs(s),
        o = t * 9;
      if (k < 0.1) continue;
      const slack = 0.003 + PIXEL * Math.min(6, Math.sqrt(1 - k * k) / k),
        // the middle, and a place near each corner
        see = (u, v, w) => {
          const c = (i) => (F[o + i] * u + F[o + 3 + i] * v + F[o + 6 + i] * w) / (u + v + w);
          return free(c(0), c(1), c(2) + slack);
        };
      if (see(1, 1, 1) || see(8, 1, 1) || see(1, 8, 1) || see(1, 1, 8)) T[t][s > 0 ? 'front' : 'back'] += k;
    }
    const q = [0, 0, 0];
    if (d[1] > -0.1)
      for (const c of corners.values()) {
        const s = dot(c.n, d);
        if (s < 0.05) continue;
        c.all += s;
        flat(c.p, 0, q, 0);
        if (free(q[0], q[1], q[2] + 0.004 + PIXEL * 2)) c.sky += s;
      }
  }
}
const kept = [],
  twin = new Map();
for (const t of T) {
  const all = t.front + t.back;
  if (all < 0.12) continue;
  // the drawing has many faces twice, once from each side
  const key = t.p
    .map((p) => p.map((v) => Math.round(v * 4000)).join())
    .sort()
    .join('|');
  if (t.front > all * 0.12) {
    const o = twin.get(key);
    if (!o?.some((q) => dot(q, t.u) > 0)) {
      kept.push(t);
      twin.set(key, [...(o ?? []), t.u]);
    }
  } else t.turn = true;
}
for (const t of T)
  if (t.turn) {
    // drawn inside out, and nothing else lies there
    const key = t.p
      .map((p) => p.map((v) => Math.round(v * 4000)).join())
      .sort()
      .join('|');
    if (twin.has(key)) continue;
    twin.set(key, [t.u]);
    kept.push({ ...t, p: rev(t.p), c: rev(t.c), n: rev(t.n).map((n) => n.map((v) => -v)) });
  }
console.log('triangles', T.length, 'seen', kept.length);
for (const t of kept) {
  const [mat, c] = t.look,
    lamp = /light/.test(mat),
    paint = /^Paint/.test(mat);
  tri(
    part('Body', mat),
    ...t.p.map((p, i) => {
      if (!c) return { p, n: t.n[i] };
      const sky = t.c[i].all ? t.c[i].sky / t.c[i].all : 1,
        k = lamp ? 1 : paint ? lerp(0.35, 1, smooth(0, 0.55, sky)) : lerp(0.12, 1, smooth(0, 0.75, sky));
      return { p, n: t.n[i], c: [c[0] * k, c[1] * k, c[2] * k, c[3]] };
    }),
  );
}

// ---------- helpers for what is modelled here ----------
const flat = (p, n) => ({ p, n }),
  // a frame whose +z looks along `to`, with its middle at `o`
  facing = (o, to, up = [0, 1, 0]) => {
    const z = unit(to),
      x = unit(cross(up, z)),
      y = cross(z, x),
      R = (v) => [0, 1, 2].map((i) => x[i] * v[0] + y[i] * v[1] + z[i] * v[2]);
    return (p, n) => ({ p: add(o, R(p)), n: R(n) });
  },
  box = (g, F, [x0, x1], [y0, y1], [z0, z1], c, open = '') => {
    for (const [side, pts, n] of [
      [
        '-x',
        [
          [x0, y0, z0],
          [x0, y1, z0],
          [x0, y1, z1],
          [x0, y0, z1],
        ],
        [-1, 0, 0],
      ],
      [
        '+x',
        [
          [x1, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x1, y0, z1],
        ],
        [1, 0, 0],
      ],
      [
        '-y',
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
          [x0, y0, z1],
        ],
        [0, -1, 0],
      ],
      [
        '+y',
        [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        [0, 1, 0],
      ],
      [
        '-z',
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
        [0, 0, -1],
      ],
      [
        '+z',
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        [0, 0, 1],
      ],
    ])
      // prettier-ignore
      if (!open.includes(side)) facet(g, F, pts, n, c);
  };

// ---------- lamps ----------
// Headlamps: in the ring of the drawing a dark bowl with one large lens under a clear cover
for (const s of [1, -1]) {
  const F = facing(game([32.6, MID[1] + s * 19.1, 39.27]), [1, 0, 0]),
    g = (m) => part('Body', m);
  lathe(g('Chrome'), rev([[0.047, -0.03], [0.054, -0.012], [0.068, 0.004], [0.079, 0.012]]), 40, F, { c: ([r]) => grey(r < 0.05 ? 0.12 : r < 0.06 ? 0.3 : 0.5) }); // prettier-ignore
  lathe(g('Chrome'), rev([[0.0405, 0.006], [0.0425, 0.0105], [0.046, 0.0105], [0.048, 0.004], [0.048, -0.03]]), 36, F, { c: grey(0.8) }); // prettier-ignore
  lathe(g('Headlight'), rev([[0, 0.022], [0.012, 0.0208], [0.022, 0.0175], [0.031, 0.0125], [0.0375, 0.0065], [0.0405, 0]]), 32, F, {
    c: ([r]) => [0.7, 0.7, 0.7, r < 0.013 ? 2 : r < 0.025 ? 1.9 : r < 0.034 ? 1.1 : 0.25],
  }); // prettier-ignore
  lathe(
    g('Cover clear'),
    rev([
      [0, 0.031],
      [0.03, 0.0295],
      [0.055, 0.0255],
      [0.0765, 0.018],
    ]),
    32,
    F,
  );
  // fog lamps in the bumper
  const f = facing(game([25.62, MID[1] + s * 27.4, 24.45]), [1, 0, 0]);
  lathe(g('Chrome'), rev([[0.026, 0.004], [0.031, 0.006], [0.0415, 0.0125], [0.0425, 0.004]]), 28, f, { c: grey(0.45) }); // prettier-ignore
  lathe(g('Headlight'), rev([[0, 0.0085], [0.013, 0.0072], [0.021, 0.0045], [0.0265, 0.0005]]), 24, f, { c: ([r]) => [0.7, 0.7, 0.7, r < 0.015 ? 1.6 : r < 0.023 ? 0.9 : 0.3] }); // prettier-ignore
}
// Tail lamps: the frame of light is that of the drawing. In it two rows of blocks for the brakes, and next to them reversing lamp and indicator
for (const s of [1, -1]) {
  const F = facing(game([192.85, MID[1] + s * 31.35, 37.8]), [-1, 0, 0]),
    // in this frame +x is the left of the car: `out` is the outer half of the lamp
    g = (m) => part('Body', m),
    out = -s,
    col = (a, b) => [a * out, b * out].sort((p, q) => p - q);
  box(g('Trim'), F, [-0.072, 0.072], [-0.095, 0.095], [-0.004, 0], grey(0.6), '-z');
  for (let i = 0; i < 6; i++) {
    const y = -0.079 + i * 0.0318;
    box(
      g('Stoplight'),
      F,
      col(0.008, 0.055),
      [y - 0.013, y + 0.013],
      [0, 0.0065],
      [1.4, 1.1, 1.1, i % 2 ? 1.7 : 1.2],
      '-z',
    );
  }
  box(g('Lens'), F, col(-0.048, -0.002), [0.004, 0.092], [0, 0.005], grey(0.8), '-z');
  for (let i = 0; i < 4; i++) box(g('Chrome'), F, col(-0.044 + i * 0.011, -0.037 + i * 0.011), [0.009, 0.087], [0.005, 0.0062], grey(0.9), '-z'); // prettier-ignore
  box(g('Signallight'), F, col(-0.048, -0.002), [-0.092, -0.006], [0, 0.005], [1.2, 1.2, 1.2, 0.35], '-z');
  for (let i = 0; i < 4; i++) box(g('Signallight'), F, col(-0.044 + i * 0.011, -0.037 + i * 0.011), [-0.087, -0.011], [0.005, 0.0065], [1.7, 1.7, 1.7, 0.7], '-z'); // prettier-ignore
}

// ---------- plates and names ----------
// how far out the paint reaches at a spot of the drawing, seen along one of its axes (0: x, 1: y) from the side `dir`
const surface = (axis, dir, a, b) => {
  const [u, v] = axis ? [0, 2] : [1, 2];
  let best = null;
  for (const c of body)
    if (/^Carpaint/.test(c.mat))
      for (const { p } of c.t) {
        const det = (p[1][u] - p[0][u]) * (p[2][v] - p[0][v]) - (p[1][v] - p[0][v]) * (p[2][u] - p[0][u]),
          s = ((a - p[0][u]) * (p[2][v] - p[0][v]) - (b - p[0][v]) * (p[2][u] - p[0][u])) / det,
          t = ((b - p[0][v]) * (p[1][u] - p[0][u]) - (a - p[0][u]) * (p[1][v] - p[0][v])) / det;
        if (!(s >= 0 && t >= 0 && s + t <= 1)) continue;
        const w = p[0][axis] + s * (p[1][axis] - p[0][axis]) + t * (p[2][axis] - p[0][axis]);
        if (best === null || w * dir > best * dir) best = w;
      }
  return best;
};
for (const [x, z, dir] of [
  [25.5, 24.4, 1],
  [194.05, 21.5, -1], // under the spare wheel
]) {
  const F = facing(game([x, MID[1], z]), [dir, 0, 0]),
    [w, h] = [0.215, 0.054];
  box(part('Body', 'Trim'), F, [-w - 0.006, w + 0.006], [-h - 0.006, h + 0.006], [-0.006, 0.002], grey(1), '-z');
  const q = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]].map(([a, b, u, v]) => ({ ...F([a * w, b * h, 0.0032], [0, 0, 1]), uv: [u, v] })); // prettier-ignore
  tri(part('Body', 'License'), q[0], q[1], q[2]);
  tri(part('Body', 'License'), q[0], q[2], q[3]);
}
// Letters in relief, from the outlines of the font Mukta (Ek Type, SIL OFL), 1000 to the em. मावळ (Maval) and ४×४ (4×4)
const MAVAL = [[219,538,219,343,366,343,366,538],[219,159,183,141,151,138,117,142,87,154,60,173,39,198,25,230,20,268,23,292,41,325,66,341,82,343,82,538,-10,538,-10,642,584,642,584,538,504,538,504,0,366,0,366,238,219,238],[644,538,564,538,564,642,862,642,862,538,782,538,782,0,644,0],[1081,475,1127,472,1160,464,1191,449,1191,538,842,538,842,642,1409,642,1409,538,1329,538,1329,0,1191,0,1191,112,1159,96,1121,89,1070,89,1016,101,968,123,929,155,900,200,884,255,884,315,896,365,920,407,954,439,999,462,1052,474],[1192,338,1171,354,1144,364,1112,368,1086,366,1063,358,1046,346,1033,329,1025,307,1022,281,1025,256,1033,234,1047,218,1066,206,1089,198,1135,198,1154,205,1182,231,1190,249],[1630,455,1687,448,1729,430,1762,406,1789,429,1822,445,1857,453,1857,538,1389,538,1389,642,2157,642,2157,538,1994,538,1994,441,2009,435,2038,418,2065,394,2088,361,2106,321,2116,271,2115,213,2101,155,2074,107,2037,69,1990,43,1936,29,1880,28,1834,38,1797,55,1782,67,1769,57,1730,38,1677,25,1620,25,1566,37,1518,60,1478,95,1448,145,1431,208,1431,277,1445,336,1472,383,1508,418,1553,442,1603,454],[1827,150,1860,133,1886,131,1912,134,1935,145,1953,162,1966,185,1974,216,1975,282,1968,307,1956,326,1925,346,1908,348,1877,340,1855,313,1843,271],[1717,326,1700,338,1679,346,1656,348,1634,345,1614,337,1596,323,1581,302,1572,274,1570,220,1576,187,1586,163,1600,146,1616,136,1633,132,1655,133,1680,147,1696,175]], // prettier-ignore
  FOUR = [[559,493,553,449,536,412,512,380,480,352,403,306,467,265,507,213,520,154,518,131,505,88,479,51,443,23,396,2,342,-10,281,-9,225,3,178,26,143,56,119,93,107,134,108,186,118,215,133,241,154,264,209,303,150,335,116,360,88,389,68,424,56,463,57,517,71,572,97,618,114,639,237,581,216,548,203,517,199,482,203,455,216,431,235,411,283,378,308,364,333,380,380,419,398,442,411,467,415,495,409,533,393,568,369,598,476,658,499,639,536,589,549,560,556,527],[378,158,370,191,348,217,312,240,280,219,256,192,247,155,256,122,280,100,312,93,345,101,369,123],[654,173,779,298,654,424,719,489,844,364,969,488,1034,423,909,298,1034,174,969,109,844,233,719,108],[1633,493,1627,449,1610,412,1586,380,1554,352,1477,306,1541,265,1581,213,1594,154,1592,131,1579,88,1553,51,1517,23,1471,2,1416,-10,1355,-9,1299,3,1252,26,1217,56,1193,93,1181,134,1182,186,1192,215,1207,241,1228,264,1283,303,1224,335,1190,360,1162,389,1142,424,1130,463,1131,517,1145,572,1171,618,1188,639,1311,581,1290,548,1277,517,1273,482,1277,455,1290,431,1309,411,1357,378,1382,364,1407,380,1454,419,1472,442,1485,467,1489,495,1483,533,1467,568,1443,598,1550,658,1573,639,1610,589,1623,560,1630,527],[1452,158,1444,191,1422,217,1386,240,1354,219,1330,192,1321,155,1330,122,1354,100,1386,93,1419,101,1443,123]]; // prettier-ignore
const words = (g, F, shapes, width, high, c) => {
  const L = shapes.map((s) => Array.from({ length: s.length / 2 }, (_, i) => [s[i * 2], s[i * 2 + 1]])),
    all = L.flat(),
    [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))],
    [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))],
    k = width / (x1 - x0),
    P = L.map((l) => l.map(([x, y]) => [(x - (x0 + x1) / 2) * k, (y - (y0 + y1) / 2) * k])),
    area = (l) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - p[1] * l[(i + 1) % l.length][0], 0),
    holds = (l, [x, y]) =>
      l.reduce((o, p, i) => {
        const q = l[(i + 1) % l.length];
        return p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0] ? !o : o;
      }, false),
    // outlines run clockwise, holes the other way
    solid = P.filter((l) => area(l) < 0),
    holes = P.filter((l) => area(l) > 0);
  // the holes of ळ lie in its own outline and in no other
  for (const s of solid) {
    const mine = holes.filter((h) => holds(s, h[0])),
      pts = [...s, ...mine.flat()],
      cut = mine.map((_, i) => s.length + mine.slice(0, i).reduce((n, h) => n + h.length, 0)),
      I = earcut(pts.flat(), cut);
    for (let i = 0; i < I.length; i += 3)
      facet(g, F, [0, 1, 2].map((n) => [...pts[I[i + n]], high]), [0, 0, 1], c); // prettier-ignore
    for (const l of [s, ...mine])
      l.forEach((p, i) => {
        const q = l[(i + 1) % l.length];
        facet(g, F, [[...p, 0], [...q, 0], [...q, high], [...p, high]], [p[1] - q[1], q[0] - p[0], 0], c.map((v, n) => (n < 3 ? v * 0.5 : v))); // prettier-ignore
      });
  }
};
{
  const g = part('Body', 'Chrome');
  words(g, facing(game([surface(0, -1, MID[1] + 3, 43.15), MID[1], 43.15]), [1, 0, 0]), MAVAL, 0.17, 0.004, grey(1));
  // the aerial stands on the left
  for (const [s, x] of [
    [1, 76.2],
    [-1, 71.8],
  ])
    words(g, facing(game([x, surface(1, s, x, 39.4), 39.4]), [0, 0, s]), MAVAL, 0.2, 0.004, grey(1));
  words(g, facing(game([surface(0, 1, 59.5, 31), 59.5, 31]), [-1, 0, 0]), FOUR, 0.15, 0.004, grey(1));
}

// ---------- inside ----------
{
  const g = part('Body', 'Interior 1'),
    F = flat,
    seat = (x, z, w, c = 1) => {
      box(g, F, [x - 0.24, x + 0.26], [0.74, 0.92], [z - w, z + w], grey(1.3 * c), '-y');
      box(g, F, [x - 0.36, x - 0.2], [0.9, 1.42], [z - w, z + w], grey(1.5 * c), '-y');
    };
  box(g, F, [-1.62, 0.72], [0.6, 0.72], [-0.7, 0.7], grey(0.6), '-y');
  for (const s of [1, -1]) {
    seat(-0.02, s * 0.36, 0.24);
    box(g, F, [-0.36, -0.27], [1.45, 1.62], [s * 0.36 - 0.12, s * 0.36 + 0.12], grey(1.6));
  }
  seat(-0.86, 0, 0.62);
  for (const z of [-0.4, 0, 0.4]) box(g, F, [-1.2, -1.12], [1.44, 1.58], [z - 0.11, z + 0.11], grey(1.6));
  box(g, F, [0.42, 0.78], [0.72, 1.17], [-0.7, 0.7], grey(1.1), '-y');
  // steering wheel, on the right
  const W = facing([0.3, 1.12, 0.36], [-0.92, 0.4, 0]);
  for (let i = 0; i < 24; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / 24) * Math.PI * 2),
      at = (t, r, z) => [r * Math.cos(t), r * Math.sin(t), z];
    facet(g, W, [at(a, 0.165, 0.012), at(b, 0.165, 0.012), at(b, 0.192, 0.012), at(a, 0.192, 0.012)], [0, 0, 1], grey(2.4)); // prettier-ignore
    facet(g, W, [at(a, 0.165, -0.012), at(b, 0.165, -0.012), at(b, 0.192, -0.012), at(a, 0.192, -0.012)], [0, 0, -1], grey(1.6)); // prettier-ignore
  }
  box(g, W, [-0.17, 0.17], [-0.03, 0.03], [-0.01, 0.01], grey(2));
}

// ---------- wheels ----------
// One wheel that looks to the right, kept once and hung up four times; the spare one stands at the back door
const WORDS = [
    ['PUNE UNDERGROUND', Math.PI / 2],
    ['255/60 R20', -Math.PI / 2],
  ],
  wheel = (node, F, brakes) => {
    for (const c of rim)
      for (const t of c.t) {
        const p = t.p.map(([x, y, z]) => [(WHEEL.front - x) * K, (z - WHEEL.z) * K, (y - WHEEL.right) * K]),
          n = t.n.map(([x, y, z]) => unit([-x, z, y])),
          hub = /^Color_M0[68]/.test(c.mat),
          barrel = /^Color_M02/.test(c.mat);
        // milled faces are bright, their flanks and the barrel behind them dark
        tri(
          part(node, hub ? 'Trim' : 'Rim'),
          ...p.map((q, i) => {
            const k = hub ? 2.2 : barrel ? 0.22 : lerp(0.16, 1, smooth(0.55, 0.9, n[i][2]));
            return { ...F(q, n[i]), c: grey(k) };
          }),
        );
      }
    tyre(part(node, 'Tireside'), part(node, 'Tiretread'), F, {
      R: WHEEL.R,
      q: WHEEL.q,
      h: WHEEL.h,
      seg: 80,
      pitches: 40,
      size: 0.021,
      text: WORDS,
    });
    if (!brakes) return;
    disc(part(node, 'Disc'), F, { r0: 0.112, r1: 0.182, z0: -0.004, z1: 0.024, hat: 0.088, top: 0.02 });
    caliper(part(`${node}/BrakePad`, 'Brake'), F, { a: 0, r0: 0.12, r1: 0.2, z0: -0.026, z1: 0.054, wide: 0.42 });
    for (let k = 0; k < 5; k++) {
      const a = ((k + 0.5) / 5) * Math.PI * 2;
      nut(part(node, 'Chrome'), F, [0.057 * Math.cos(a), 0.057 * Math.sin(a), 0.06], { size: 0.009, high: 0.014 });
    }
    lathe(part(node, 'Mechanical'), rev([[0, -0.03], [WHEEL.q - 0.01, -0.05]]), 28, F, { c: grey(0.2) }); // prettier-ignore
  };
wheel('Wheel', flat, true);
wheel('Body', ([x, y, z], [a, b, c]) => ({ p: add(game(SPARE), [-z, y, x]), n: [-c, b, a] }), false);

const at = (x, s) => ({ p: [(MID[0] - x) * K, WHEEL.R, s * (WHEEL.right - MID[1]) * K], s });
console.log(
  writeCar(
    new URL('public/car/maval.glb', root),
    out,
    {
      WheelFrontL: at(WHEEL.front, -1),
      WheelFrontR: at(WHEEL.front, 1),
      WheelRearL: at(WHEEL.rear, -1),
      WheelRearR: at(WHEEL.rear, 1),
    },
    { tool: 'tools/build-maval.mjs' },
  ),
);
