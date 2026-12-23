// The list of areas, public/areas/index.json. The game reads it first: where every part of the city is, whether it is finished or a first draft,
// its streets in outline for the city map, and its start places. Written by npm run area and npm run map: node tools/area/index.mjs
import fs from 'node:fs';
import { ROOT, readArea } from './world.mjs';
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
        ...thin(
          Array.from({ length: r.p.length / 2 }, (_, i) => [r.p[i * 2], r.p[i * 2 + 1]]),
          3,
        )
          .flat()
          .map(Math.round),
      ]),
    });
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
if (import.meta.main)
  console.log(
    writeIndex()
      .map((a) => `${a.id}: ${a.ready ? 'finished' : 'first draft'}`)
      .join('\n'),
  );
