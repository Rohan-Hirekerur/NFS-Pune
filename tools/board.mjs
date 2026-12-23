// The project board on GitHub, from the command line.
// npm run board                          what is on it, column by column
// npm run board -- 5 "In progress"       moves issue 5 to that column
// npm run board -- new Later city "A title" "What it is about"     a new issue with a label, in that column
// Needs GitHub's own tool, `gh`: on the path or in .tools/gh/. Log in once with:  gh auth login --web --git-protocol https --scopes project
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const OWN = path.join(import.meta.dirname, '../.tools/gh/bin/gh'),
  GH = fs.existsSync(OWN) ? OWN : 'gh',
  stop = (t) => {
    console.error(t);
    process.exit(1);
  },
  gh = (...a) => {
    try {
      return execFileSync(GH, a, { encoding: 'utf8', cwd: path.join(import.meta.dirname, '..') }).trim();
    } catch (e) {
      stop(e.code === 'ENOENT' ? 'gh is missing: https://cli.github.com' : 'GitHub did not do it, see above.');
    }
  };
const [what, ...rest] = process.argv.slice(2),
  OWNER = 'Rohan-Hirekerur',
  BOARD = '1',
  at = [BOARD, '--owner', OWNER, '--format', 'json'];
const column = (name) => {
  const f = JSON.parse(gh('project', 'field-list', ...at)).fields.find((q) => q.name === 'Status'),
    o = f.options.find((q) => q.name.toLowerCase() === name?.toLowerCase());
  return o ? { field: f.id, option: o.id, name: o.name } : stop(`Columns: ${f.options.map((q) => q.name).join(', ')}`);
};
const move = (item, c) =>
  gh(
    'project',
    'item-edit',
    '--id',
    item,
    '--project-id',
    JSON.parse(gh('project', 'view', ...at)).id,
    '--field-id',
    c.field,
    '--single-select-option-id',
    c.option,
  );
if (what === 'new') {
  const [col, label, title, body = ''] = rest;
  if (!title) stop('npm run board -- new Later city "A title" "What it is about"');
  const c = column(col),
    url = gh('issue', 'create', '--title', title, '--body', body, '--label', label).split('\n').pop();
  move(JSON.parse(gh('project', 'item-add', ...at, '--url', url)).id, c);
  console.log(`${c.name}: ${url}`);
} else {
  const items = JSON.parse(gh('project', 'item-list', ...at, '--limit', '500')).items;
  if (what) {
    const i = items.find((q) => q.content.number === Number(what)) ?? stop(`Issue ${what} is not on the board`),
      c = column(rest[0]);
    move(i.id, c);
    console.log(`#${what} ${i.title}: ${i.status ?? 'no column'} -> ${c.name}`);
  } else
    for (const s of ['In progress', 'To try', 'Next', 'Later', 'On hold', 'Ideas']) {
      const l = items.filter((q) => q.status === s);
      if (l.length)
        console.log(
          `${s}\n${l.map((q) => `  #${q.content.number} ${q.title}  (${(q.labels ?? []).filter((n) => n !== 'enhancement').join(', ')})`).join('\n')}`,
        );
    }
}
