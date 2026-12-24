// Marathi lettering for a new area: its road boards on a sheet of their own, and the outlines for the name boards of public places and stations.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { dataDir, gameDir, ROOT } from './world.mjs';
const root = decodeURIComponent(ROOT.pathname),
  node = (file, a) =>
    new Promise((ok, no) =>
      execFile('node', [path.join(root, file), ...a], { cwd: root, timeout: 110000, maxBuffer: 1e8 }, (e, out, err) =>
        e || /FAILED|TIME LIMIT/.test(out)
          ? no(new Error((/FAILED.*/.exec(out)?.[0] ?? err ?? '').slice(0, 300) || String(e)))
          : ok(out),
      ),
    );
export async function paintArea(id, cfg, map) {
  const D = path.join(root, dataDir(id)),
    G = path.join(root, gameDir(id)),
    names = JSON.stringify(map.boardNames),
    had = path.join(D, 'boards.names.json');
  if (
    map.boardNames.length &&
    !(fs.existsSync(`${G}boards.webp`) && fs.existsSync(had) && fs.readFileSync(had, 'utf8') === names)
  ) {
    fs.writeFileSync(had, names);
    try {
      await node('tools/build-signs.mjs', ['roads', `--area=${G}`, `--names=${had}`]);
    } catch (e) {
      fs.unlinkSync(had);
      throw e;
    }
  }
  const T = [];
  for (const p of cfg.public) if (p.mr) T.push([p.mr, p.mr, 'mukta', 1.7], [`${p.mr}E`, p.en, 'mukta', 1.9]);
  for (const l of map.landmarks)
    if (l.k === 'station') {
      if (l.auto) T.push([l.n, l.n, 'mukta', 2.6], [`${l.n}E`, l.en.toUpperCase(), 'mukta', 2.6]);
    } else if (l.en) {
      // a gate brings its own lettering: name, English name, single lines in Marathi, and in "say" lines with a key of their own
      T.push([l.n, l.n, 'mukta', 1.7], [`${l.n}E`, l.en, 'mukta', 1.9]);
      for (const t of [l.sub, l.short, l.rule]) if (t) T.push([t, t, 'mukta', 2]);
      for (const [k, t] of Object.entries(l.say ?? {})) T.push([k, t, 'mukta', 1.9]);
    }
  const L = path.join(D, 'letters.json'),
    K = path.join(D, 'letters.texts.json'),
    old = fs.existsSync(L) ? JSON.parse(fs.readFileSync(L)) : {},
    was = fs.existsSync(K) ? JSON.parse(fs.readFileSync(K)) : {},
    want = T.filter(([k, t]) => t && !(old[k] && was[k] === t));
  const fresh = want.length ? await (await import('../landmarks/letters.mjs')).bake(want) : {},
    out = {};
  for (const [k] of T) if (fresh[k] ?? old[k]) out[k] = fresh[k] ?? old[k];
  fs.writeFileSync(L, JSON.stringify(out));
  fs.writeFileSync(K, JSON.stringify(Object.fromEntries(T.map(([k, t]) => [k, t]))));
  return { boards: map.boardNames.length, letters: Object.keys(out).length };
}
