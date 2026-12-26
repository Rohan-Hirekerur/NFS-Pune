// The list of areas, public/areas/index.json. The game reads it first: where every part of the city is, whether it is finished or a first draft,
// its streets in outline for the city map, and its start places. Written by npm run area and npm run map: node tools/area/index.mjs
import fs from 'node:fs';
import ClipperLib from 'clipper-lib';
import { ROOT, readArea } from './world.mjs';
import { outside } from '../../src/game/survey.js';
import { outdated } from './light-made.mjs';
const FILE = new URL('public/areas/index.json', ROOT),
  at = (f) => new URL(f, ROOT),
  served = (f) => f.replace(/^public\//, '');
// leaves out points that lie within `e` metres of a straight line
const thin = (p, e) => {
  const a = p[0],
    b = p.at(-1),
    L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = e,
    k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d =
      L < 1
        ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1])
        : Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / L;
    if (d > far) {
      far = d;
      k = i;
    }
  }
  return k ? [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)] : [a, b];
};
// An area comes after those it joins: where both have built, the older one stays as it is. The number says how many steps it is away from an area that joins nothing.
const rank = (id, seen = []) => {
  if (seen.includes(id)) throw new Error(`These areas join each other in a circle: ${[...seen, id].join(' > ')}`);
  return readArea(id).joins.reduce((n, j) => Math.max(n, 1 + rank(j, [...seen, id])), 0);
};
// Parts that touch overlap a little. shape: the outline without what belongs to an older part, so that no two overlap. rim: the edge without the pieces where another part goes on.
const C = ClipperLib,
  toC = (p) => p.map(([x, z]) => ({ X: Math.round(x * 1000), Y: Math.round(z * 1000) })),
  // all the same way round, or two parts that overlap each other would count as none
  ringC = (p) => (C.Clipper.Orientation(toC(p)) ? toC(p) : toC(p).reverse()),
  fromC = (p) => p.map((q) => [Math.round(q.X / 100) / 10, Math.round(q.Y / 100) / 10]);
function borders(a, l) {
  const others = l.filter((o) => o !== a && (a.joins.includes(o.id) || o.joins.includes(a.id)));
  if (!others.length) return {};
  const older = others.filter((o) => a.joins.includes(o.id)),
    c = new C.Clipper(),
    shape = [],
    line = new C.Clipper(),
    rim = new C.PolyTree();
  c.AddPath(toC(a.play), C.PolyType.ptSubject, true);
  for (const o of older) c.AddPath(ringC(o.play), C.PolyType.ptClip, true);
  c.Execute(C.ClipType.ctDifference, shape, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  line.AddPath(toC([...a.play, a.play[0]]), C.PolyType.ptSubject, false);
  for (const o of others) line.AddPath(ringC(o.play), C.PolyType.ptClip, true);
  line.Execute(C.ClipType.ctDifference, rim, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return { shape: shape.map(fromC), rim: C.Clipper.OpenPathsFromPolyTree(rim).map(fromC) };
}
export function makeIndex() {
  const l = [];
  for (const d of fs.readdirSync(at('areas/'), { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const a = readArea(d.name);
    if (!a.out.startsWith('public/') || !fs.existsSync(at(`${a.out}.json`))) continue; // not built yet
    const map = JSON.parse(fs.readFileSync(at(`${a.out}.json`), 'utf8')),
      own = a.out.replace(/[^/]+$/, 'boards.json');
    l.push({
      id: a.id,
      title: a.title,
      mr: a.mr,
      ready: a.ready,
      joins: a.joins,
      rank: rank(a.id),
      map: served(a.out),
      boards: fs.existsSync(at(own)) ? served(own) : 'tex/boards.json',
      box: a.box,
      play: a.play,
      places: a.places ?? map.places,
      roads: map.roads.map((r) => [
        Math.min(r.c, 3),
        ...Array.from({ length: r.p.length / 2 }, (_, i) => [r.p[i * 2], r.p[i * 2 + 1]]),
      ]),
    });
  }
  for (const a of l) Object.assign(a, borders(a, l));
  for (const a of l) {
    const others = l.filter((o) => o !== a && o.shape && (a.joins.includes(o.id) || o.joins.includes(a.id)));
    a.roads = a.roads.flatMap(([c, ...p]) =>
      (others.length
        ? outside(
            p,
            others.flatMap((o) => o.shape),
          )
        : [p]
      ).map((q) => [c, ...thin(q, 3).flat().map(Math.round)]),
    );
  }
  const mid = ({ box: b }) => Math.hypot((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
  return l.sort((a, b) => b.ready - a.ready || mid(a) - mid(b)); // the game starts in the first one: finished, and nearest to the origin on JM Road
}
export const writeIndex = () => {
  const l = makeIndex();
  fs.mkdirSync(new URL('.', FILE), { recursive: true });
  fs.writeFileSync(FILE, `[\n${l.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`);
  return l;
};
if (import.meta.main) {
  console.log(
    writeIndex()
      .map((a) => `${a.id}: ${a.ready ? 'finished' : 'first draft'}`)
      .join('\n'),
  );
  const why = outdated();
  if (why) console.log(`The light of the city is out of date (${why}): npm run light`);
}
