// Joining and cutting the outlines of streets, footpaths and houses, with the Clipper library, in millimetres. The result is the library's own, point for point; only the way there is shorter:
// its two lists are sorted by a heap and by one sort instead of a search from the start for each entry, and large cuts are kept in data/areas/<id>/cuts, so that a map
// built again after a change to a sign or a landmark does not cut all its streets again. The name of a file there is a hash of what went in, so an old one is never used for new streets.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import C from 'clipper-lib';

const swap = (h, i, j) => ([h[i], h[j]] = [h[j], h[i]]);
const faster = {
  // where edges begin: highest first, and of two at the same height the one that came last
  InsertLocalMinima(lm) {
    (this.fresh ??= []).push(lm);
  },
  sortMinima() {
    if (!this.fresh?.length) return;
    const l = this.fresh.reverse();
    for (let q = this.m_MinimaList; q !== null; q = q.Next) l.push(q);
    l.sort((a, b) => b.Y - a.Y);
    l.forEach((q, i) => (q.Next = l[i + 1] ?? null));
    this.m_MinimaList = l[0];
    this.fresh = null;
  },
  // heights still to be visited: highest first, each only once
  InsertScanbeam(Y) {
    if (this.waiting.has(Y)) return;
    this.waiting.add(Y);
    const h = this.beams;
    let i = h.push(Y) - 1;
    for (let up; i > 0 && h[(up = (i - 1) >> 1)] < h[i]; i = up) swap(h, i, up);
  },
  PopScanbeam(Y) {
    const h = this.beams;
    if (!h.length) {
      Y.v = 0;
      return false;
    }
    Y.v = h[0];
    this.waiting.delete(h[0]);
    const last = h.pop();
    if (h.length) {
      h[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1,
          big = l + 1 < h.length && h[l + 1] > h[l] ? l + 1 : l;
        if (l >= h.length || h[big] <= h[i]) break;
        swap(h, i, big);
        i = big;
      }
    }
    return true;
  },
};
for (const K of [C.ClipperBase, C.Clipper]) {
  const P = K.prototype,
    { Reset, Clear } = P;
  Object.assign(P, faster, {
    Reset() {
      this.sortMinima();
      this.beams = [];
      this.waiting = new Set();
      Reset.call(this);
    },
    Clear() {
      this.fresh = null;
      Clear.call(this);
    },
  });
}

const S = 1000,
  LARGE = 2000; // points from which a cut is worth keeping
export const U = C.ClipType.ctUnion,
  I = C.ClipType.ctIntersection,
  D = C.ClipType.ctDifference;
let store = null;
const used = new Set();
// Keeps large cuts in this folder. tidy() afterwards throws out those that the last map did not need
export function keepIn(folder) {
  store = folder;
  fs.mkdirSync(store, { recursive: true });
}
export function tidy() {
  if (store)
    for (const f of fs.readdirSync(store))
      if (/^[0-9a-f]{40}\.json$/.test(f) && !used.has(f)) fs.unlinkSync(`${store}/${f}`);
}
const flat = (l) => l.map((p) => p.flatMap((q) => [q.X, q.Y])),
  full = (l) => l.map((p) => Array.from({ length: p.length / 2 }, (_, i) => ({ X: p[2 * i], Y: p[2 * i + 1] })));
function kept(what, lists, work) {
  if (!store || lists.reduce((n, l) => n + l.reduce((m, p) => m + p.length, 0), 0) < LARGE) return work();
  const f = `${createHash('sha1')
    .update(JSON.stringify([what, ...lists.map(flat)]))
    .digest('hex')}.json`;
  used.add(f);
  if (fs.existsSync(`${store}/${f}`)) return full(JSON.parse(fs.readFileSync(`${store}/${f}`)));
  const out = work();
  // under another name first: a build that is stopped half way must not leave half a file
  fs.writeFileSync(`${store}/${f}.part`, JSON.stringify(flat(out)));
  fs.renameSync(`${store}/${f}.part`, `${store}/${f}`);
  return out;
}
export const op = (type, a, b = []) =>
  kept(`cut ${type}`, [a, b], () => {
    const c = new C.Clipper(),
      out = new C.Paths();
    c.AddPaths(a, C.PolyType.ptSubject, true);
    if (b.length) c.AddPaths(b, C.PolyType.ptClip, true);
    c.Execute(type, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    return out;
  });
// wider by d metres all round, or narrower
export const grow = (p, d) =>
  kept(`grow ${d}`, [p], () => {
    const o = new C.ClipperOffset(2, 40),
      out = new C.Paths();
    o.AddPaths(p, C.JoinType.jtRound, C.EndType.etClosedPolygon);
    o.Execute(out, d * S);
    return out;
  });
