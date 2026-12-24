// A first draft of a new part of the city, and a list of what still needs a person.
//   npm run area -- "Kothrud"                 finds it, downloads its data, builds it
//   npm run area -- "Kothrud" --at=18.5074,73.8077 --size=1200     the middle (from any map) and the size in metres, if the default is not the part you want
//   npm run area -- kothrud                   builds it again after a change in areas/kothrud/area.json. Add --download for fresh map data
//   npm run area                              lists the areas, and brings the city map and the network of streets up to date after "ready" was changed in an area.json
// A finished area has to pass the checks of tools/area/sanity.mjs, or both refuse.
// The draft is part of the game at once, under thin clouds on the city map. `"ready": true` in its area.json takes the clouds away.
// Afterwards: npm run dev and open http://localhost:5199/?area=kothrud, or npm run check -- --area=kothrud for pictures and speed on the phone.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as W from './area/world.mjs';
import * as From from './area/sources.mjs';
import { publicPlaces } from './area/auto.mjs';
import { known, keyPlaces } from './area/known.mjs';
import { writeTodo } from './area/todo.mjs';
import { makeIndex, writeIndex } from './area/index.mjs';
import { readWorld, sanity, refusal, asFindings } from './area/sanity.mjs';
const ROOT = path.join(import.meta.dirname, '..');
process.chdir(ROOT);
const args = process.argv.slice(2),
  opt = Object.fromEntries(
    args
      .filter((a) => a.startsWith('--'))
      .map((a) => {
        const [k, v = '1'] = a.slice(2).split('=');
        return [k, v];
      }),
  ),
  name = args.find((a) => !a.startsWith('--')),
  T0 = Date.now(),
  step = (t) => console.log(`${String(Math.round((Date.now() - T0) / 1000)).padStart(4)} s  ${t}`),
  J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const run = (file, a) =>
  new Promise((ok) => {
    const p = spawn('node', [file, ...a], { cwd: ROOT });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => ok({ code, out }));
  });
// one field a line, lists of things one a line, so that it can be edited by hand and compared in git
const save = (f, o) =>
  fs.writeFileSync(
    f,
    `{\n${Object.entries(o)
      .filter(([, v]) => v !== undefined)
      .map(
        ([k, v]) =>
          `  ${JSON.stringify(k)}: ${
            ['public', 'places', 'rises', 'clear', 'sites', 'landmarks'].includes(k) && v.length
              ? `[\n${v.map((q) => `    ${JSON.stringify(q)}`).join(',\n')}\n  ]`
              : k === 'names' && Object.keys(v).length
                ? `{\n${Object.entries(v)
                    .map(([n, q]) => `    ${JSON.stringify(n)}: ${JSON.stringify(q)}`)
                    .join(',\n')}\n  }`
                : JSON.stringify(v)
          }`,
      )
      .join(',\n')}\n}\n`,
  );
const stop = (t) => {
  console.log(t);
  process.exit(1);
};

if (!name) {
  const refused = makeIndex()
    .filter((a) => a.ready)
    .flatMap((a) => {
      const faults = sanity(readWorld(a.id));
      return faults.length ? [refusal(a.id, faults)] : [];
    });
  if (refused.length) stop(refused.join('\n'));
  writeIndex();
  (await import('./area/join.mjs')).writeNet(); // the network counts the areas in the order of the list, and a finished one moves up
  for (const d of fs.readdirSync('areas', { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const a = J(`areas/${d.name}/area.json`),
      f = `areas/${d.name}/todo.md`,
      t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    console.log(
      `${d.name.padEnd(18)} ${a.title}, ${a.ready ? 'finished' : 'first draft'}${a.auto === false ? '' : `, ${(t.match(/^- \[ \]/gm) ?? []).length} things to do: ${f}`}`,
    );
  }
  process.exit(0);
}
const id = name
  .toLowerCase()
  .normalize('NFD')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');
if (!id) stop(`"${name}" cannot be used as a name. Write it in Latin letters.`);
const FILE = `areas/${id}/area.json`,
  D = W.dataDir(id),
  G = W.gameDir(id),
  fresh = !fs.existsSync(FILE);
let cfg = fresh ? null : J(FILE);

// --- where
if (fresh) {
  const size = Number(opt.size ?? 1200);
  if (!(size >= 500 && size <= 1800))
    stop(
      "The size has to be between 500 and 1800 metres. Today's area is about 1500, and the phone holds 60 frames a second with that.",
    );
  let at,
    full = name,
    mr;
  if (opt.at) at = opt.at.split(',').map(Number);
  else {
    const l = await From.find(/pune/i.test(name) ? name : `${name}, Pune`);
    if (!l.length) stop(`"${name}" is not on the map. Give its middle: --at=18.5074,73.8077`);
    at = [l[0].lat, l[0].lon];
    full = l[0].name;
    mr = l[0].mr || undefined;
  }
  if (!(at.length === 2 && at.every(Number.isFinite)))
    stop('--at takes a latitude and a longitude, for example --at=18.5074,73.8077');
  const [x, z] = W.toXZ(at[1], at[0]).map((v) => Math.round(v / 8) * 8),
    h = Math.round(size / 16) * 8,
    pad = W.SCENE_PAD + 8,
    lo = (v, o) => o + Math.floor((v - o) / W.TILE) * W.TILE,
    hi = (v, o) => o + Math.ceil((v - o) / W.TILE) * W.TILE,
    box = {
      x0: lo(x - h - pad, W.GRID.x0),
      z0: lo(z - h - pad, W.GRID.z0),
      x1: hi(x + h + pad, W.GRID.x0),
      z1: hi(z + h + pad, W.GRID.z0),
    },
    a = W.toLL(box.x0 - 220, box.z1 + 220),
    b = W.toLL(box.x1 + 220, box.z0 - 220);
  cfg = {
    title: name.replace(/,.*/, ''),
    mr,
    ready: false,
    middle: { x, z },
    bbox: [...a, ...b].map((v) => Math.round(v * 1e5) / 1e5),
    box,
    play: [
      [x - h, z - h],
      [x + h, z - h],
      [x + h, z + h],
      [x - h, z + h],
    ],
  };
  step(
    `${full}: ${size} by ${size} m around ${at.map((v) => v.toFixed(4))}, ${(Math.hypot(x, z) / 1000).toFixed(1)} km from JM Road`,
  );
}

// --- downloads, all three at once
const RAW = { osm: `${D}osm.json`, terrain: `${D}terrain`, heights: `${D}heights`, ...cfg.raw };
fs.mkdirSync(D, { recursive: true });
const need = (f) => opt.download || !fs.existsSync(f),
  put = (f, r) => {
    fs.writeFileSync(`${f}.bin`, Buffer.from(r.data.buffer));
    fs.writeFileSync(`${f}.json`, JSON.stringify(r.meta));
  },
  jobs = [];
if (need(RAW.osm))
  jobs.push(
    From.osm(cfg.bbox).then((r) => {
      fs.writeFileSync(RAW.osm, JSON.stringify(r));
      step(`streets, houses and shops: ${r.elements.length} things from ${r.source}`);
    }),
  );
if (need(`${RAW.terrain}.bin`))
  jobs.push(
    From.terrain(cfg.bbox).then((r) => {
      put(RAW.terrain, r);
      step('height of the ground');
    }),
  );
if (need(`${RAW.heights}.bin`) && !(fs.existsSync(`${D}heights.none`) && !opt.download))
  jobs.push(
    From.heights(cfg.bbox, 'data/areas').then((r) => {
      if (r) {
        put(RAW.heights, r);
        step('heights of the buildings');
      } else {
        fs.writeFileSync(`${D}heights.none`, '');
        step('no building heights for this area: they will be guessed');
      }
    }),
  );
if (cfg.auto !== false && need(`${D}known.json`))
  jobs.push(
    known(cfg.bbox)
      .then((l) => {
        fs.writeFileSync(`${D}known.json`, JSON.stringify(l));
        step(`places somebody wrote about: ${l.length}`);
      })
      .catch((e) => step(`well known places: ${e.message}. Asked again next time`)),
  );
await Promise.all(jobs).catch((e) =>
  stop(`Download failed: ${e.message}\nWhat arrived is kept. Run the same command again.`),
);
if (cfg.auto === false) {
  console.log('The downloads are complete. This is the map of the game itself: build it with npm run map');
  process.exit(0);
}

// --- settings of a new area: real names of public places come from the map, to be checked by a person
const osm = J(RAW.osm);
if (fresh) {
  const N = new Map(osm.elements.filter((e) => e.type === 'node').map((e) => [e.id, W.toXZ(e.lon, e.lat)])),
    inside = ([x, z]) => {
      const p = cfg.play;
      return x > p[0][0] - 30 && x < p[1][0] + 30 && z > p[0][1] - 30 && z < p[2][1] + 30;
    },
    l = osm.elements
      .filter((e) => e.tags?.name && e.type !== 'relation')
      .map((e) => {
        const q = e.type === 'node' ? [N.get(e.id)] : e.nodes.map((n) => N.get(n)).filter(Boolean);
        return { tags: e.tags, at: [0, 1].map((i) => q.reduce((s, v) => s + v[i], 0) / q.length) };
      })
      .filter((e) => inside(e.at));
  cfg.public = publicPlaces(l).keep;
  fs.mkdirSync(`areas/${id}`, { recursive: true });
  save(FILE, cfg);
  step(`${FILE} written, with ${cfg.public.length} public places`);
}

// --- build, paint, try out
const build = async () => {
  const r = await run('tools/build-city.mjs', [`--area=${id}`, `${D}plan.svg`]);
  if (r.code) stop(`The builder stopped:\n${r.out.slice(-1500)}`);
  return r;
};
const paint = async () => {
  const { paintArea } = await import('./area/paint.mjs');
  try {
    return await paintArea(id, cfg, J(`${G}map.json`));
  } catch (e) {
    return {
      failed: String(e.message ?? e)
        .split('\n')[0]
        .slice(0, 200),
    };
  }
};
await build();
step('streets, houses, shops, trees and people');
if (!cfg.places) {
  cfg.places = J(`${G}map.json`).places;
  save(FILE, cfg);
}
const painted = await paint();
if (painted.letters) {
  const m = J(`${G}map.json`);
  m.letters = J(`${D}letters.json`);
  fs.writeFileSync(`${G}map.json`, JSON.stringify(m));
}
step(
  painted.failed
    ? `name boards not painted: ${painted.failed}`
    : `${painted.boards} road boards and ${painted.letters} names painted`,
);
const { area, findings } = J(`${D}map.findings.json`);
if (painted.failed)
  findings.unshift({
    id: 'paint',
    part: 'names',
    weight: 9,
    what: 'The name boards could not be painted',
    now: "Road boards show the names of today's area, and boards of public places are empty.",
    fix: `The reason was: ${painted.failed}. Painting needs Google Chrome on this computer. Then run the same command again.`,
  });
findings.push(...keyPlaces(fs.existsSync(`${D}known.json`) ? J(`${D}known.json`) : null, cfg.play, cfg.title));
const { tryout } = await import('./area/tryout.mjs');
findings.push(...tryout(`${G}map`));
step('traffic tried out');
const faults = sanity(readWorld(id));
findings.push(...asFindings(faults));
if (cfg.ready && faults.length) stop(refusal(id, faults));
step(`sanity checks: ${faults.length} faults`);
const map = J(`${G}map.json`);
{
  const r = await run('tools/preview.mjs', [
    `--map=${G}map`,
    `${D}preview.png`,
    ...map.places.slice(0, 4).map((p) => `${p.x},${p.z},${p.h},2.2`),
  ]);
  step(r.code ? `no preview: ${r.out.slice(-200)}` : 'preview pictures (shapes only)');
}

writeIndex();
const { writeNet } = await import('./area/join.mjs');
writeNet();
step('on the city map, and its streets in the traffic of the whole city');

// --- the list
findings.sort((a, b) => b.weight - a.weight);
const F = `areas/${id}/todo.md`,
  { text, open } = writeTodo(
    {
      id,
      title: cfg.title,
      area,
      findings,
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      source: osm.date ? `state of ${osm.date.slice(0, 10)}` : '',
    },
    fs.existsSync(F) ? fs.readFileSync(F, 'utf8') : '',
  );
fs.writeFileSync(F, text);
console.log(
  `\n${cfg.title}: ${area.km} km of road, ${area.buildings} buildings, ${area.signals} junctions with signals, ${area.marathi} of ${area.streets} streets with a Marathi name.\n${open} things to do, the most important first in each part: ${F}\n${findings
    .slice(0, 5)
    .map((f) => `  - ${f.what}`)
    .join(
      '\n',
    )}\nPictures  ${D}preview.png, ${D}plan.svg\nDrive it  npm run dev, then http://localhost:5199/?area=${id}\nPhone     npm run check -- --area=${id}`,
);
