// The queue for heavy jobs: one at a time, in the order in which they came, and a job that died does not hold up the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { first } from '../tools/turn.mjs';
const TOOL = path.join(import.meta.dirname, '../tools/turn.mjs');

test('the oldest ticket goes first, and those of dead processes are passed over', () => {
  const names = ['000000000000300-7', '000000000000100-9', '000000000000200-8', '.DS_Store'];
  assert.equal(
    first(names, () => true),
    '000000000000100-9',
  );
  assert.equal(
    first(names, (pid) => pid !== 9),
    '000000000000200-8',
  );
  assert.equal(
    first(names, () => false),
    undefined,
  );
});

test('three jobs at once run one after the other, and their results come through', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'turn-')),
    log = path.join(dir, 'log'),
    line = path.join(dir, 'line');
  fs.mkdirSync(line);
  fs.writeFileSync(path.join(line, '000000000000001-1'), 'left behind'); // process 1 lives, but it is no job
  const job = (n, code) =>
      new Promise((done) =>
        spawn(
          process.execPath,
          [
            TOOL,
            process.execPath,
            '-e',
            `const f = require('fs'), l = ${JSON.stringify(log)}; f.appendFileSync(l, '<${n}'); setTimeout(() => { f.appendFileSync(l, '${n}>'); process.exit(${code}); }, 250)`,
          ],
          { env: { ...process.env, TURN_LINE: line }, stdio: 'ignore' },
        ).on('exit', done),
      ),
    codes = await Promise.all([job('a', 0), job('b', 3), job('c', 0)]);
  assert.deepEqual(codes, [0, 3, 0]);
  assert.match(fs.readFileSync(log, 'utf8'), /^(<(\w)\2>){3}$/, 'no two at the same time');
  assert.deepEqual(fs.readdirSync(line), ['000000000000001-1'], 'nobody leaves a ticket behind');
  fs.rmSync(dir, { recursive: true });
});
