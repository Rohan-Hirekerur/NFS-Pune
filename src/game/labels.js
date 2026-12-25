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
