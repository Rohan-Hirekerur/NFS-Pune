// Every name the game uses has to exist. Neither the build nor the other tests notice a missing one before that line runs: a merge once took away a variable
// that a newer change needed, everything passed, and the game stopped at the first metre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..');
test('no code of the game uses a name that does not exist', () => {
  const r = spawnSync(process.execPath, ['node_modules/oxlint/bin/oxlint', '-f', 'unix', 'src'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
