// Shapes for the inside of the cars (tools/build-cabin.mjs): everything is a triangle that knows its bone, colour and surface. No textures but the dials.
// The frame of the car: +x ahead, +y up, +z right, metres. `K.at(matrix, () => ...)` puts whatever is made inside into another frame.
import { Matrix4, Vector3 } from 'three';
import earcut from 'earcut';
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z),
  lerp = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  TURN = Math.PI * 2;
// A frame whose z looks along `to`, with y as near to `up` as it can be, standing at o
export const facing = (o, to, up = [0, 1, 0]) => {
  const z = v(...to).normalize(),
    x = v(...up)
      .cross(z)
      .normalize(),
    y = z.clone().cross(x);
  return new Matrix4().makeBasis(x, y, z).setPosition(...o);
};
export const move = (x, y, z) => new Matrix4().makeTranslation(x, y, z),
  spin = (axis, a) => new Matrix4()[`makeRotation${axis.toUpperCase()}`](a);
// What a corner is drawn with. PLAIN: colour only. The others are drawn by the second material: FACE looks up the painted sheet, LAMP is a FACE that somebody switches,
// DIGIT shows a number, SCREEN the song, MIRROR what is behind the car, GLOW is colour that shines by itself
export const KIND = { PLAIN: 0, FACE: 1, LAMP: 2, DIGIT: 3, SCREEN: 4, MIRROR: 5, GLOW: 6 };

// Paths for `sweep`: a rectangle with round corners, and one that is open below, from the left foot over the top to the right one
export function round(w, h, r, k = 4) {
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5);
  const out = [];
  for (const [x, y, a] of [
    [1, -1, -1],
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
  ])
    // prettier-ignore
    for (let i = 0; i <= k; i++) {
      const t = ((a + i / k) * Math.PI) / 2;
      out.push([x * (w / 2 - r) + r * Math.cos(t), y * (h / 2 - r) + r * Math.sin(t), Math.cos(t), Math.sin(t)]);
    }
  return out;
}
export function arch(w, h, r, k = 5) {
  const out = [[w / 2, -h / 2, 1, 0]];
  for (const [x, a] of [
    [1, 0],
    [-1, 1],
  ])
    // prettier-ignore
    for (let i = 0; i <= k; i++) {
      const t = ((a + i / k) * Math.PI) / 2;
      out.push([x * (w / 2 - r) + r * Math.cos(t), h / 2 - r + r * Math.sin(t), Math.cos(t), Math.sin(t)]);
    }
  return [...out, [-w / 2, -h / 2, -1, 0]];
}

export class Kit {
  constructor() {
    this.m = new Matrix4();
    // corners: place, direction, colour (light, not sRGB), roughness, metal, how much it is the car's own paint, kind, slot, place on the sheet, bones and their weights
    this.P = [];
    this.N = [];
    this.C = [];
    this.S = [];
    this.U = [];
    this.J = [];
    this.W = [];
    this.I = [];
    this.bones = new Map();
    this.look = { c: [0.03, 0.03, 0.03], rough: 0.6, metal: 0, paint: 0, kind: 0, slot: 0 };
    this.bone('root', null, new Matrix4());
    this.on = [[0, 1]];
  }
  // A part that moves. m: where it rests, in the car. Returns its number
  bone(name, parent, m) {
    const i = this.bones.size;
    this.bones.set(name, { i, name, parent, m: m.clone() });
    return i;
  }
  // Whatever is made in f hangs on this bone
  hang(name, f) {
    const was = this.on;
    this.on = [[this.bones.get(name).i, 1]];
    f();
    this.on = was;
  }
  at(m, f) {
    const was = this.m;
    this.m = was.clone().multiply(m);
    f();
    this.m = was;
  }
  // colour as light, 0 to 1
  use(look, f) {
    const was = this.look;
    this.look = { ...was, ...look };
    if (!f) return;
    f();
    this.look = was;
  }
  corner(p, n, { c, uv, on } = {}) {
    const q = p.clone().applyMatrix4(this.m),
      d = n.clone().transformDirection(this.m),
      L = this.look,
      b = on ?? this.on;
    if (![q.x, q.y, q.z, d.x, d.y, d.z].every(Number.isFinite)) throw new Error('bad corner');
    this.P.push(q.x, q.y, q.z);
    this.N.push(d.x, d.y, d.z);
    this.C.push(...(c ?? L.c));
    this.S.push(L.rough, L.metal, L.paint, L.kind, L.slot);
    this.U.push(...(uv ?? [0, 0]));
    for (let k = 0; k < 4; k++) {
      this.J.push(b[k]?.[0] ?? 0);
      this.W.push(b[k]?.[1] ?? 0);
    }
    return this.P.length / 3 - 1;
  }
  tri(a, b, c) {
    if (a !== b && b !== c && a !== c) this.I.push(a, b, c);
  }

  // A surface from f(u, v), both 0 to 1, nu by nv pieces. It looks towards du x dv, or the other way with `flip`. f gives a Vector3; it may be smooth all round (ru, rv).
  // more(u, v): colour, sheet or bones of a corner
  surf(nu, nv, f, { ru = false, rv = false, flip = false, more } = {}) {
    const G = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => f(i / nu, j / nv))),
      at = (i, j) => {
        i = ru ? (i + nu) % nu : clamp(i, 0, nu);
        j = rv ? (j + nv) % nv : clamp(j, 0, nv);
        return G[i][j];
      },
      ids = [];
    for (let i = 0; i <= nu; i++) {
      ids.push([]);
      for (let j = 0; j <= nv; j++) {
        const du = at(i + 1, j)
            .clone()
            .sub(at(i - 1, j)),
          dv = at(i, j + 1)
            .clone()
            .sub(at(i, j - 1));
        // at a point where everything meets, the neighbours know the direction
        if (du.lengthSq() < 1e-12) du.copy(at(i + 1, clamp(j + (j ? -1 : 1), 0, nv)).clone().sub(at(i - 1, clamp(j + (j ? -1 : 1), 0, nv)))); // prettier-ignore
        if (dv.lengthSq() < 1e-12) dv.copy(at(clamp(i + (i ? -1 : 1), 0, nu), j + 1).clone().sub(at(clamp(i + (i ? -1 : 1), 0, nu), j - 1))); // prettier-ignore
        const n = du.cross(dv);
        if (n.lengthSq() < 1e-18) n.set(0, 1, 0);
        n.normalize();
        if (flip) n.negate();
        ids[i].push(this.corner(G[i][j], n, more?.(i / nu, j / nv)));
      }
    }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const [a, b, c, d] = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
        if (flip) {
          this.tri(a, c, b);
          this.tri(a, d, c);
        } else {
          this.tri(a, b, c);
          this.tri(a, c, d);
        }
      }
  }
  // Turned round the z axis. prof: [[radius, z], ...]; the outside is on the right of the way it is drawn: up along the side, then to the middle. Sharp corners: give the point twice
  lathe(prof, seg = 24, { more, a0 = 0, a1 = TURN } = {}) {
    let from = 0;
    for (let k = 1; k <= prof.length; k++) {
      if (k < prof.length && (prof[k][0] !== prof[k - 1][0] || prof[k][1] !== prof[k - 1][1])) continue;
      const part = prof.slice(from, k);
      from = k;
      if (part.length < 2) continue;
      const n = part.length - 1;
      this.surf(
        n,
        seg,
        (u, w) => {
          const [r, z] = part[Math.round(u * n)],
            a = lerp(a0, a1, w);
          return v(r * Math.cos(a), r * Math.sin(a), z);
        },
        { rv: a1 - a0 > 6.28, flip: true, more },
      );
    }
  }
  // A round bar along points. r: its radius, a number or a function of 0 to 1. closed: a ring
  tube(pts, r, seg = 8, { closed = false, caps = true, more, flat = 1 } = {}) {
    const P = pts.map((p) => (p.isVector3 ? p : v(...p))),
      n = P.length,
      R = typeof r === 'function' ? r : () => r,
      T = P.map((p, i) => {
        const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
          b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        return b.clone().sub(a).normalize();
      });
    // a frame that is carried along without turning
    let x = Math.abs(T[0].y) < 0.9 ? v(0, 1, 0) : v(1, 0, 0);
    const X = T.map((t) => (x = x.clone().addScaledVector(t, -x.dot(t)).normalize())),
      m = closed ? n : n - 1;
    this.surf(
      m,
      seg,
      (u, w) => {
        const i = Math.round(u * m) % n,
          a = w * TURN,
          y = T[i].clone().cross(X[i]);
        return P[i].clone().addScaledVector(X[i], R(u) * Math.cos(a)).addScaledVector(y, R(u) * flat * Math.sin(a)); // prettier-ignore
      },
      { ru: closed, rv: true, more },
    );
    if (closed || !caps) return;
    for (const [i, s, u] of [
      [0, -1, 0],
      [n - 1, 1, 1],
    ]) {
      const c = P[i].clone().addScaledVector(T[i], s * R(u) * 0.55),
        y = T[i].clone().cross(X[i]);
      this.surf(
        3,
        seg,
        (q, w) => {
          const a = w * TURN * s,
            e = (q * Math.PI) / 2;
          return P[i].clone().lerp(c, Math.sin(e)).addScaledVector(X[i], R(u) * Math.cos(e) * Math.cos(a)).addScaledVector(y, R(u) * flat * Math.cos(e) * Math.sin(a)); // prettier-ignore
        },
        { rv: true, more: more && (() => more(u, 0)) },
      );
    }
  }
  // A box with round edges, in the middle of the frame. s: its size [x, y, z], r: radius of the edges, k: pieces round an edge
  box([X, Y, Z], r = 0.004, k = 2, { bend } = {}) {
    const h = [X / 2, Y / 2, Z / 2];
    r = Math.min(r, ...h.map((q) => q * 0.999));
    const cuts = (q) => {
      const l = [];
      for (let i = 0; i <= k; i++) l.push(-q + r * (1 - Math.cos((i / k) * Math.PI / 2)) * 1); // prettier-ignore
      return [...l, ...l.map((t) => -t).reverse()];
    };
    for (let a = 0; a < 3; a++)
      for (const s of [1, -1]) {
        const b = (a + 1) % 3,
          c = (a + 2) % 3,
          B = cuts(h[b]),
          D = cuts(h[c]),
          ids = B.map((p) =>
            D.map((q) => {
              const o = [0, 0, 0];
              o[a] = s * h[a];
              o[b] = p;
              o[c] = q;
              const inner = o.map((t, i) => clamp(t, -(h[i] - r), h[i] - r)),
                n = v(...o.map((t, i) => t - inner[i]));
              if (n.lengthSq() < 1e-14) n.setComponent(a, s);
              n.normalize();
              const e = v(...inner).addScaledVector(n, r);
              return this.corner(bend ? bend(e) : e, n);
            }),
          );
        for (let i = 0; i < B.length - 1; i++)
          for (let j = 0; j < D.length - 1; j++) {
            const q = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
            if (s < 0) q.reverse();
            this.tri(q[0], q[1], q[2]);
            this.tri(q[0], q[2], q[3]);
          }
      }
  }
  // A profile [[outwards, z], ...] led along a path in the plane, drawn like that of `lathe`. path: from `round` or `arch`: [[x, y, nx, ny], ...], against the clock
  sweep(path, prof, { closed = true, more } = {}) {
    const m = closed ? path.length : path.length - 1;
    let from = 0;
    for (let k = 1; k <= prof.length; k++) {
      if (k < prof.length && (prof[k][0] !== prof[k - 1][0] || prof[k][1] !== prof[k - 1][1])) continue;
      const part = prof.slice(from, k),
        n = part.length - 1;
      from = k;
      if (n < 1) continue;
      this.surf(
        n,
        m,
        (u, w) => {
          const [o, z] = part[Math.round(u * n)],
            [x, y, a, b] = path[Math.round(w * m) % path.length];
          return v(x + a * o, y + b * o, z);
        },
        { rv: closed, flip: true, more },
      );
    }
  }
  // The flat lid of such a path, looking along +z, or away
  lid(path, out, z, { flip = false, uv } = {}) {
    const n = v(0, 0, flip ? -1 : 1),
      Q = path.map(([x, y, a, b]) => [x + a * out, y + b * out]),
      [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(...Q.map((q) => q[k])), Math.max(...Q.map((q) => q[k]))]),
      put = ([x, y]) => this.corner(v(x, y, z), n, uv && { uv: [lerp(uv[0], uv[2], (x - x0) / (x1 - x0)), lerp(uv[3], uv[1], (y - y0) / (y1 - y0))] }), // prettier-ignore
      c = put([(x0 + x1) / 2, (y0 + y1) / 2]),
      ids = Q.map(put);
    ids.forEach((a, i) => (flip ? this.tri(c, ids[(i + 1) % ids.length], a) : this.tri(c, a, ids[(i + 1) % ids.length]))); // prettier-ignore
  }
  // A sharp little box of 12 triangles, or 10 without the side at -z, for things of a millimetre
  brick(X, Y, Z, open = false) {
    for (let a = 0; a < 3; a++)
      for (const s of [1, -1]) {
        if (open && a === 2 && s < 0) continue;
        const n = v().setComponent(a, s),
          b = (a + 1) % 3,
          c = (a + 2) % 3,
          h = [X / 2, Y / 2, Z / 2],
          q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, r]) => this.corner(v().setComponent(a, s * h[a]).setComponent(b, p * h[b]).setComponent(c, r * h[c]), n)); // prettier-ignore
        if (s < 0) q.reverse();
        this.tri(q[0], q[1], q[2]);
        this.tri(q[0], q[2], q[3]);
      }
  }
  // A cushion, button or pad: w by h with round corners r, `high` thick, its front edge rounded by e. It stands on z = 0
  pad(w, h, high, { r = 0.004, e = 0.002, k = 3, steps = 3, dome = 0, lid } = {}) {
    const path = round(w, h, r, k),
      prof = [[0, 0]];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      prof.push([-e * (1 - Math.cos(a)), high - e + e * Math.sin(a)]);
    }
    this.sweep(path, prof);
    const [o, z] = prof.at(-1),
      f = () => {
        if (!dome) return this.lid(path, o, z, lid);
        const m = path.length;
        this.surf(3, m, (u, t) => {
          const [x, y, a, b] = path[Math.round(t * m) % m];
          return v((x + a * o) * (1 - u), (y + b * o) * (1 - u), z + dome * (1 - (1 - u) ** 2));
        }, { rv: true, flip: true }); // prettier-ignore
      };
    lid?.look ? this.use(lid.look, f) : f();
  }
  // A flat sheet that looks along +z, w by h, with its part of the painted sheet [u0, v0, u1, v1] (v down)
  sheet(w, h, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
    const n = v(0, 0, 1),
      q = [[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]].map(([x, y, a, b]) => this.corner(v((x * w) / 2, (y * h) / 2, 0), n, { uv: [a, b] })); // prettier-ignore
    this.tri(q[0], q[1], q[2]);
    this.tri(q[0], q[2], q[3]);
  }
  // A round one
  disc(r, [u0, v0, u1, v1] = [0, 0, 1, 1], seg = 32) {
    const n = v(0, 0, 1),
      put = (x, y) =>
        this.corner(v(x * r, y * r, 0), n, { uv: [lerp(u0, u1, (x + 1) / 2), lerp(v1, v0, (y + 1) / 2)] }),
      m = put(0, 0),
      ring = Array.from({ length: seg }, (_, i) => put(Math.cos((i / seg) * TURN), Math.sin((i / seg) * TURN)));
    ring.forEach((a, i) => this.tri(m, a, ring[(i + 1) % seg]));
  }
  // A plate with holes: outline and holes as [[x, y], ...] in the frame, then bent by place([x, y]) => Vector3. It looks along +z of the frame, or away with flip.
  // Cut into pieces no longer than `fine`, so that the shade in its corners has somewhere to live
  plate(outline, holes = [], { place = ([x, y]) => v(x, y, 0), flip = false, fine = 0.09, more } = {}) {
    const flat = [...outline, ...holes.flat()],
      cut = holes.map((_, i) => outline.length + holes.slice(0, i).reduce((n, h) => n + h.length, 0)),
      I = earcut(flat.flat(), cut);
    let T = [];
    for (let i = 0; i < I.length; i += 3) T.push([flat[I[i]], flat[I[i + 1]], flat[I[i + 2]]]);
    // the longest side is halved until all are short. A side is always halved in the same place, from both of its triangles, so nothing opens
    for (let again = true; again;) {
      again = false;
      T = T.flatMap((t) => {
        const L = [0, 1, 2].map((k) => Math.hypot(t[k][0] - t[(k + 1) % 3][0], t[k][1] - t[(k + 1) % 3][1])),
          k = L.indexOf(Math.max(...L));
        if (L[k] <= fine) return [t];
        again = true;
        const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]],
          m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        return [[a, m, c], [m, b, c]]; // prettier-ignore
      });
    }
    const e = 1e-3,
      seen = new Map(),
      at = (p) => {
        const k = p.map((q) => Math.round(q * 1e5)).join();
        if (!seen.has(k)) {
          const o = place(p),
            n = place([p[0] + e, p[1]]).sub(o).cross(place([p[0], p[1] + e]).sub(o)).normalize(); // prettier-ignore
          seen.set(k, this.corner(o, flip ? n.negate() : n, more?.(p)));
        }
        return seen.get(k);
      };
    for (const t of T) {
      const s = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
      if (s > 0 !== flip) this.tri(at(t[0]), at(t[1]), at(t[2]));
      else this.tri(at(t[0]), at(t[2]), at(t[1]));
    }
  }
  // Letters in relief, from outlines as tools/landmarks/letters.mjs traces them: [[x, y, x, y, ...], ...], holes turn the other way. They stand on z = 0, `width` wide
  words(shapes, width, high) {
    const L = shapes.map((s) => Array.from({ length: s.length / 2 }, (_, i) => [s[i * 2], s[i * 2 + 1]])),
      all = L.flat(),
      [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))]),
      k = width / (x1 - x0),
      Q = L.map((l) => l.map(([x, y]) => [(x - (x0 + x1) / 2) * k, (y - (y0 + y1) / 2) * k])),
      area = (l) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - p[1] * l[(i + 1) % l.length][0], 0),
      holds = (l, [x, y]) =>
        l.reduce((o, p, i) => {
          const q = l[(i + 1) % l.length];
          return p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0] ? !o : o;
        }, false),
      way = Math.sign(area(Q.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b)))),
      solid = Q.filter((l) => area(l) * way > 0),
      holes = Q.filter((l) => area(l) * way < 0);
    for (const s of solid) {
      const mine = holes.filter((h) => holds(s, h[0]));
      this.plate(s, mine, { place: ([x, y]) => v(x, y, high), fine: 9 });
      for (const l of [s, ...mine]) {
        const turn = way < 0 ? 1 : -1;
        l.forEach((p, i) => {
          const q = l[(i + 1) % l.length],
            n = v((p[1] - q[1]) * turn, (q[0] - p[0]) * turn, 0).normalize(),
            a = [this.corner(v(...p, 0), n), this.corner(v(...q, 0), n), this.corner(v(...q, high), n), this.corner(v(...p, high), n)]; // prettier-ignore
          if (turn < 0) a.reverse();
          this.tri(a[0], a[2], a[1]);
          this.tri(a[0], a[3], a[2]);
        });
      }
    }
  }
}

// ---------- shade, worked out ahead ----------
// Boxes in boxes over all triangles, so that a ray only looks at a few of them. P, I: corners as they stand while the car is driven
export class Rays {
  constructor(P, I) {
    const n = I.length / 3;
    this.T = new Float64Array(n * 9);
    const mid = new Float64Array(n * 3);
    for (let t = 0; t < n; t++)
      for (let a = 0; a < 3; a++) {
        const [p, q, r] = [0, 1, 2].map((k) => P[I[t * 3 + k] * 3 + a]);
        this.T.set([p], t * 9 + a);
        this.T.set([q - p], t * 9 + 3 + a);
        this.T.set([r - p], t * 9 + 6 + a);
        mid[t * 3 + a] = (p + q + r) / 3;
      }
    this.order = Array.from({ length: n }, (_, i) => i);
    this.boxes = [];
    const make = (from, to) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (let k = from; k < to; k++)
        for (let c = 0; c < 3; c++)
          for (let a = 0; a < 3; a++) {
            const q = P[I[this.order[k] * 3 + c] * 3 + a];
            lo[a] = Math.min(lo[a], q);
            hi[a] = Math.max(hi[a], q);
          }
      const b = { lo, hi, from, to, a: null, b: null },
        i = this.boxes.push(b) - 1;
      if (to - from > 6) {
        const s = hi.map((q, a) => q - lo[a]),
          a = s.indexOf(Math.max(...s)),
          half = (from + to) >> 1,
          part = this.order.slice(from, to).sort((x, y) => mid[x * 3 + a] - mid[y * 3 + a]);
        for (let k = 0; k < part.length; k++) this.order[from + k] = part[k];
        b.a = make(from, half);
        b.b = make(half, to);
      }
      return i;
    };
    make(0, n);
  }
  // Distance to what is hit first within `far`, or Infinity
  hit(ox, oy, oz, dx, dy, dz, far = 1e9) {
    const { T, boxes, order } = this,
      ix = 1 / dx,
      iy = 1 / dy,
      iz = 1 / dz,
      todo = [0];
    let best = far;
    while (todo.length) {
      const b = boxes[todo.pop()],
        x0 = (b.lo[0] - ox) * ix,
        x1 = (b.hi[0] - ox) * ix,
        y0 = (b.lo[1] - oy) * iy,
        y1 = (b.hi[1] - oy) * iy,
        z0 = (b.lo[2] - oz) * iz,
        z1 = (b.hi[2] - oz) * iz,
        near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0),
        end = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
      if (!(near <= end)) continue;
      if (b.a !== null) {
        // the nearer half last, so that it is looked at first
        const [m, q] = [boxes[b.a], boxes[b.b]],
          k = Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > Math.abs(dz) ? 0 : Math.abs(dy) > Math.abs(dz) ? 1 : 2,
          first = m.lo[k] + m.hi[k] < q.lo[k] + q.hi[k] === [dx, dy, dz][k] > 0;
        if (first) todo.push(b.b, b.a);
        else todo.push(b.a, b.b);
        continue;
      }
      for (let k = b.from; k < b.to; k++) {
        const o = order[k] * 9,
          e1x = T[o + 3],
          e1y = T[o + 4],
          e1z = T[o + 5],
          e2x = T[o + 6],
          e2y = T[o + 7],
          e2z = T[o + 8],
          px = dy * e2z - dz * e2y,
          py = dz * e2x - dx * e2z,
          pz = dx * e2y - dy * e2x,
          det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const sx = ox - T[o],
          sy = oy - T[o + 1],
          sz = oz - T[o + 2],
          u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y,
          qy = sz * e1x - sx * e1z,
          qz = sx * e1y - sy * e1x,
          w = (dx * qx + dy * qy + dz * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (t > 1e-5 && t < best) best = t;
      }
    }
    return best < far ? best : Infinity;
  }
}
