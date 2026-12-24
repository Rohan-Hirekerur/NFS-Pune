// A map, made ready for questions: what lies at a point, how high the ground is, which road is there. The worker does this while a part of the city is opened
// (src/world/city/worker.js), because it takes too long in the middle of a drive. The tools and the tests let CityMap do it on the spot.
export const CELL = 32, // metres along a cell of the grid in which roads are looked up
  REACH = 30; // how far from the middle of a road counts as near it
export const within = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [d, e] = p[j];
    if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};
// cells: what lies on each square metre. segs: all roads as straight pieces, 7 numbers each. from, list: in every cell of the grid the pieces that can be nearest there
export function survey(json, buf) {
  if (ArrayBuffer.isView(buf)) buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); // Node hands over a Buffer
  const { box } = json,
    W = Math.round(box.x1 - box.x0),
    H = Math.round(box.z1 - box.z0),
    cells = new Uint8Array(W * H),
    rle = new Uint16Array(buf, json.surface[0], json.surface[1]);
  for (let i = 0, o = 0; i < rle.length; i += 2) {
    if (rle[i]) cells.fill(rle[i], o, o + rle[i + 1]);
    o += rle[i + 1];
  }
  const fine = new Map(json.graph.edges.map((e) => [e.id, e])),
    segs = [],
    gw = Math.ceil(W / CELL) + 1,
    gh = Math.ceil(H / CELL) + 1,
    pairs = []; // cell, piece
  json.roads.forEach((r, id) => {
    if (r.up) return; // a flyover is not on the ground (deck.js)
    const p = fine.get(id)?.p ?? r.p;
    for (let i = 2; i < p.length; i += 2) {
      const k = segs.length / 7;
      segs.push(p[i - 2], p[i - 1], p[i], p[i + 1], r.w, id, r.c);
      const g = (v, o, d) => Math.floor((v + d - o) / CELL),
        a1 = Math.min(gw - 1, g(Math.max(p[i - 2], p[i]), box.x0, REACH)),
        b1 = Math.min(gh - 1, g(Math.max(p[i - 1], p[i + 1]), box.z0, REACH));
      for (let a = Math.max(0, g(Math.min(p[i - 2], p[i]), box.x0, -REACH)); a <= a1; a++)
        for (let b = Math.max(0, g(Math.min(p[i - 1], p[i + 1]), box.z0, -REACH)); b <= b1; b++)
          pairs.push(b * gw + a, k);
    }
  });
  const from = new Int32Array(gw * gh + 1),
    list = new Int32Array(pairs.length / 2);
  for (let i = 0; i < pairs.length; i += 2) from[pairs[i] + 1]++;
  for (let i = 1; i < from.length; i++) from[i] += from[i - 1];
  const at = from.slice();
  for (let i = 0; i < pairs.length; i += 2) list[at[pairs[i]]++] = pairs[i + 1];
  return {
    cells,
    heights: new Float32Array(buf.slice(json.heights[0], json.heights[0] + json.heights[1] * 4)),
    segs: Float32Array.from(segs),
    gw,
    from,
    list,
  };
}
// The part of a line that is not inside any of these outlines, as one or more lines of [x, z]. A line that enters one goes on to the first point inside.
export function outside(line, outlines) {
  const out = [];
  let run = [];
  line.forEach((q, i) => {
    if (!outlines.some((o) => within(o, ...q))) {
      if (!run.length && i) run.push(line[i - 1]);
      run.push(q);
    } else if (run.length) {
      out.push([...run, q]);
      run = [];
    }
  });
  if (run.length > 1) out.push(run);
  return out;
}
