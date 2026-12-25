// What the light of the city (tools/area/light.mjs) was last worked out from, written down in areas/light.json, so that it can be seen in a moment whether it
// still belongs to the houses, lamps, shops and trees of today: { made: one number over all of it, files: { area: number over its file }, squares: { 'i,j': stamp } }
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { ROOT } from './world.mjs';
const at = (f) => new URL(f, ROOT);
export const lightFile = (area) => at(`public/${area.map}-light.bin`),
  // the parts of the city that have it: all that are finished
  finished = () => JSON.parse(fs.readFileSync(at('public/areas/index.json'), 'utf8')).filter((a) => a.ready),
  number = (...parts) => {
    const h = createHash('sha1');
    for (const p of parts) h.update(p);
    return h.digest('hex').slice(0, 16);
  };
// a file of code and all that it is built on
function code(file, seen = new Map()) {
  if (seen.has(file.href)) return seen;
  const text = fs.readFileSync(file, 'utf8');
  seen.set(file.href, text);
  for (const [, f] of text.matchAll(/(?:from|import) '(\.[^']+\.m?js)'/g)) code(new URL(f, file), seen);
  return seen;
}
// One number over everything that has a say in it. Another one does not mean that the light is different, but that one has to look, which npm run light does
export function made() {
  const list = finished();
  return number(
    ...code(at('tools/area/light.mjs')).values(),
    fs.readFileSync(at('public/props/props.json')),
    ...list.flatMap((a) => [
      `${a.id} ${a.rank}`,
      ...[`${a.map}.json`, `${a.map}.bin`, a.boards].map((f) => fs.readFileSync(at(`public/${f}`))),
    ]),
  );
}
export const readMade = () => {
    try {
      return JSON.parse(fs.readFileSync(at('areas/light.json'), 'utf8'));
    } catch {
      return { made: '', files: {}, squares: {} };
    }
  },
  // one square a line, so that git shows which have changed
  writeMade = ({ made, files, squares }) =>
    fs.writeFileSync(
      at('areas/light.json'),
      `{\n  "made": ${JSON.stringify(made)},\n  "files": ${JSON.stringify(files)},\n  "squares": {\n${Object.keys(
        squares,
      )
        .sort()
        .map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(squares[k])}`)
        .join(',\n')}\n  }\n}\n`,
    ),
  sumOf = (area) => (fs.existsSync(lightFile(area)) ? number(fs.readFileSync(lightFile(area))) : '');
// Says what is wrong, or nothing
export function outdated() {
  const was = readMade();
  for (const a of finished()) {
    if (!was.files[a.id]) return `${a.id} has no light yet`;
    if (was.files[a.id] !== sumOf(a)) return `the light of ${a.id} is not the one that areas/light.json tells of`;
  }
  if (!was.made) return 'some squares are still missing';
  if (was.made !== made()) return 'the map, its houses, lamps or trees, or the tool itself have changed since';
  return '';
}
