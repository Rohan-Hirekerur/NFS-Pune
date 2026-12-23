// The list of things the script could not do well: areas/<id>/todo.md. Written again on every run. Ticks, and notes written under an item, stay.
import { toLL } from './world.mjs';
import { PARTS } from './review.mjs';
const KEY = /<!-- (\S+) -->\s*$/,
  OWN = '## Our own notes';
// what a person changed in the file since the last run: { ticks, notes: Map(id -> lines), titles, own }
export function readTodo(text = '') {
  const ticks = new Set(),
    notes = new Map(),
    titles = new Map(),
    i = text.indexOf(`\n${OWN}`),
    own = i < 0 ? '' : text.slice(i + 1 + OWN.length).trim();
  let id = '';
  for (const l of (i < 0 ? text : text.slice(0, i)).split('\n')) {
    const k = /^- \[/.test(l) && KEY.exec(l)?.[1];
    if (k) {
      id = k;
      titles.set(
        k,
        l
          .replace(/^- \[.\]\s*/, '')
          .replace(KEY, '')
          .replace(/^~~|~~.*$/g, '')
          .trim(),
      );
      if (/^- \[x\]/i.test(l)) ticks.add(k);
    } else if (/^\s+- (?!Fix:)/.test(l) && id) notes.set(id, [...(notes.get(id) ?? []), l.trimEnd()]);
    else if (/^#/.test(l)) id = '';
  }
  return { ticks, notes, titles, own };
}
export function writeTodo({ id, title, area, findings, date, source }, before = '') {
  const old = readTodo(before),
    seen = new Set(findings.map((f) => f.id)),
    look = (f) => {
      const l = [];
      if (f.at) l.push(`[in the game](http://localhost:5199/?area=${id}&at=${f.at.join()},0)`);
      if (f.osm) l.push(`[on the map](https://www.openstreetmap.org/${f.osm})`);
      else if (f.at) {
        const [lon, lat] = toLL(...f.at);
        l.push(
          `[on the map](https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=19/${lat.toFixed(5)}/${lon.toFixed(5)})`,
        );
      }
      if (f.at) l.push(`x ${f.at[0]}, z ${f.at[1]}`);
      return l.length ? ` ${l.join(' · ')}` : '';
    };
  const item = (f, shared) =>
      `- [${old.ticks.has(f.id) ? 'x' : ' '}] **${f.what}.** ${f.now}${look(f)} <!-- ${f.id} -->${f.fix && !shared ? `\n  - Fix: ${f.fix.replace(/:$/, '.')}` : ''}${(old.notes.get(f.id) ?? []).map((n) => `\n${n}`).join('')}`,
    open = findings.filter((f) => !old.ticks.has(f.id)),
    gone = [...old.titles].filter(([k]) => !seen.has(k));
  const parts = Object.entries(PARTS)
    .map(([k, t]) => {
      const l = findings.filter((f) => f.part === k);
      if (!l.length) return '';
      const by = new Map();
      for (const f of l) {
        const g = f.fix || f.id;
        by.set(g, [...(by.get(g) ?? []), f]);
      }
      const groups = [...by.values()],
        one = groups.filter((g) => g.length === 1).flat(),
        many = groups.filter((g) => g.length > 1);
      return `## ${t}\n\n${one.map((f) => item(f)).join('\n')}${one.length ? '\n' : ''}${many.map((g) => `${one.length || g !== many[0] ? '\n' : ''}${g[0].fix}\n\n${g.map((f) => item(f, true)).join('\n')}\n`).join('')}`;
    })
    .filter(Boolean);
  return {
    open: open.length,
    text: `# ${title}: what is left to do\n\nA first draft, built by \`npm run area -- ${id}\` on ${date} from OpenStreetMap${source ? ` (${source})` : ''}. It has ${area.km} km of road, ${area.buildings} buildings, ${area.shops} buildings with shops and ${area.signals} junctions with signals. ${area.marathi} of ${area.streets} streets have a Marathi name, ${area.boards} road boards and ${area.public} name boards of public places are up.\n\nThis list is what the script could not build, or had to guess. Tick what is done, and write notes under an item as \`  - text\`: both stay when the script runs again. Settings are in [area.json](area.json), explained in [areas/README.md](../README.md). The links into the game need \`npm run dev\`.\n\n${parts.join('\n')}${gone.length ? `\n## Done\n\n${gone.map(([k, t]) => `- [x] ${t} <!-- ${k} -->${(old.notes.get(k) ?? []).map((n) => `\n${n}`).join('')}`).join('\n')}\n` : ''}\n${OWN}\n\n${old.own || '(Anything we notice while driving goes here.)'}\n`,
  };
}
