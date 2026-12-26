// Room for names on the city map (atlas.js): every name, sign and dot takes up a box, turned like its street, and whatever comes later must not touch one. In pixels, counted from the middle of the map, so names stay put while it is dragged.
const CELL = 160;
export class Room {
  constructor() {
    this.cells = new Map();
  }
  // x, y: the middle; w, h: how long and how high; a: how far it is turned. Gives false, and takes nothing, when something is there already
  take(x, y, w, h, a = 0) {
    if (!this.free(x, y, w, h, a)) return false;
    this.hold(x, y, w, h, a);
    return true;
  }
  // takes the room, whatever is there
  hold(x, y, w, h, a = 0) {
    const b = box(x, y, w, h, a);
    for (const k of keys(b)) {
      const l = this.cells.get(k);
      if (l) l.push(b);
      else this.cells.set(k, [b]);
    }
  }
  free(x, y, w, h, a = 0) {
    const b = box(x, y, w, h, a);
    for (const k of keys(b)) for (const o of this.cells.get(k) ?? []) if (touch(b, o)) return false;
    return true;
  }
}
const box = (x, y, w, h, a) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return {
    x,
    y,
    c,
    s,
    w: w / 2,
    h: h / 2,
    X: (Math.abs(c) * w + Math.abs(s) * h) / 2,
    Y: (Math.abs(s) * w + Math.abs(c) * h) / 2,
  };
};
function* keys(b) {
  for (let i = Math.floor((b.x - b.X) / CELL); i <= Math.floor((b.x + b.X) / CELL); i++)
    for (let j = Math.floor((b.y - b.Y) / CELL); j <= Math.floor((b.y + b.Y) / CELL); j++) yield `${i},${j}`;
}
// Two turned boxes are apart if there is a gap along one of their four sides
const apart = (p, q, x, y) => {
  const far = Math.abs(x * p.c + y * p.s),
    side = Math.abs(y * p.c - x * p.s),
    c = Math.abs(p.c * q.c + p.s * q.s),
    s = Math.abs(p.c * q.s - p.s * q.c);
  return far >= p.w + q.w * c + q.h * s || side >= p.h + q.w * s + q.h * c;
};
export function touch(p, q) {
  const x = q.x - p.x,
    y = q.y - p.y;
  if (Math.abs(x) >= p.X + q.X || Math.abs(y) >= p.Y + q.Y) return false;
  return !apart(p, q, x, y) && !apart(q, p, x, y);
}

// Where the name of each place stands: to the right of its mark, else to the left, else nowhere until one zooms in.
// spots: { x, y, w } in the order of their importance, w: how wide the name is; `must`: this one is always shown. icons: a Room with what a name covers only when there is no other way. Gives 1, -1 or 0 for each
const MARK = 22,
  GAP = 14,
  HIGH = 21;
export function sides(room, spots, icons = new Room()) {
  for (const p of spots) room.hold(p.x, p.y, MARK, MARK);
  return spots.map((p) => {
    const at = (d) => [p.x + d * (GAP + p.w / 2), p.y, p.w, HIGH];
    const d =
      [1, -1].find((d) => icons.free(...at(d)) && room.free(...at(d))) ?? [1, -1].find((d) => room.free(...at(d)));
    if (d) {
      room.hold(...at(d));
      return d;
    }
    if (p.must) room.hold(...at(1));
    return p.must ? 1 : 0;
  });
}

// Where the signs of the parts of the city stand on the screen: each where it wants to, or as near to that as there is room. In the frame, beside whatever is in `taken` and beside the signs before it.
// All of them are { x, y, w, h } around a middle, in pixels. low: how far down a sign may stand instead, when there is no room where it wants to be. Gives { x, y } for each sign, or null when nothing is free nearby: farther off it would seem to name another part
const BESIDE = 6,
  NEARBY = 90;
export function spread(signs, taken, frame) {
  const boxes = [...taken];
  const place = (x, y, w, h) => {
    const mx = (frame.w - w) / 2,
      my = (frame.h - h) / 2,
      inside = (v, m, r) => Math.max(m - r, Math.min(m + r, v)),
      X = inside(x, frame.x, mx),
      Y = inside(y, frame.y, my),
      xs = [X],
      ys = [Y];
    for (const b of boxes)
      for (const d of [-1, 1]) {
        xs.push(b.x + d * ((w + b.w) / 2 + BESIDE));
        ys.push(b.y + d * ((h + b.h) / 2 + BESIDE));
      }
    let best = null,
      way = NEARBY;
    for (const u of xs)
      for (const v of ys) {
        const l = Math.hypot(u - X, v - Y);
        if (l >= way || Math.abs(u - frame.x) > mx || Math.abs(v - frame.y) > my) continue;
        if (boxes.some((b) => Math.abs(u - b.x) < (w + b.w) / 2 && Math.abs(v - b.y) < (h + b.h) / 2)) continue;
        best = { x: u, y: v };
        way = l;
      }
    if (best) boxes.push({ ...best, w, h });
    return best;
  };
  return signs.map(({ x, y, w, h, low }) => place(x, y, w, h) ?? (low === undefined ? null : place(x, low, w, h)));
}
