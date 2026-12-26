// Joins the parts, positions, lettering and statue into src/world/city/landmarks.js. Edit parts/*.js, then run: node tools/landmarks/build.mjs
import fs from 'node:fs';
const D = new URL('./parts/', import.meta.url),
  R = (f) => fs.readFileSync(new URL(f, D), 'utf8'),
  J = (f) => JSON.parse(fs.readFileSync(new URL('./' + f, import.meta.url)));
const gen = J('sites.json').filter((s) => s.k !== 'metro' || !s.p.some((v, i) => i % 2 && v > 795)),
  o = (s) =>
    `  ${JSON.stringify(s)
      .replace(/"([a-z]\w*)":/g, '$1: ')
      .replace(/"/g, "'")
      .replace(/,/g, ', ')
      .replace(/([\d'\]]), (?=-?[\d.]|\[)/g, '$1,')},`;
const hand = R('sites_hand.js');
let js = [
  R('a.js'),
  R('b.js'),
  R('c.js'),
  R('d.js').trimEnd(),
  R('e.js').trimEnd(),
  R('f.js').trimEnd(),
  R('g.js').trimEnd(),
  R('h.js').trimEnd(),
  R('i.js').trimEnd(),
  R('j.js').trimEnd(),
  R('k.js').trimEnd(),
  R('n.js').trimEnd(),
  R('l.js').trimEnd(),
  R('m.js').trimEnd(),
  R('o.js').trimEnd(),
  R('p.js').trimEnd(),
  R('sites_head.js').trimEnd(),
  'export const SITES = [',
  hand.trimEnd(),
  ...gen.map(o),
  '];',
  R('tail.js').trimEnd(),
  '',
  '// ===== baked data: lettering outlines (Mukta, Yatra One, Rozha One; units 1/200 em) and the statues =====',
  'const LETTERS = {',
  ...Object.entries(J('letters.json')).map(([k, v]) => `  ${k}: '${v}',`),
  '};',
  `const STATUE = '${J('statue.json')}';`,
  `const KARVE = '${J('karve.json')}';`,
  `const SHIVAJI_HORSE = '${J('shivaji-horse.json')}';`,
  `const SHIVAJI_RIDER = '${J('shivaji-rider.json')}';`,
  `const SHIVAJI_HEAD = '${J('shivaji-head.json')}';`,
  '',
].join('\n');
const out = process.argv[2] ?? new URL('../../src/world/city/landmarks.js', import.meta.url);
fs.writeFileSync(out, js);
console.log(String(out), js.length);
