// Heavy jobs take turns: runs a command when no other one of any session or working copy is running, first come, first served:
//   npm run turn -- npm run check -- --no-phone
//   npm run turn -- node --test tests/city.test.mjs
// Everything over a few seconds goes through here while several agents or sessions work: builds, tests, light, maps, browsers, measurements. One step for each turn.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const LINE = process.env.TURN_LINE ?? path.join(os.tmpdir(), 'pune-turn'); // one for all working copies
// Tickets are files named after the moment and the process that waits. The oldest one whose process still waits or works may go
export const first = (names, waits) =>
  names
    .filter((n) => /^\d+-\d+$/.test(n))
    .sort()
    .find((n) => waits(+n.split('-')[1]));
// The number of a process that is gone may belong to something else by now, so its name is asked for too
const waits = (pid) => {
  try {
    return execFileSync('ps', ['-o', 'command=', '-p', pid], { encoding: 'utf8' }).includes('turn.mjs');
  } catch {
    return false;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (import.meta.main) {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd) {
    console.error('Say what to run:  npm run turn -- npm run build');
    process.exit(1);
  }
  fs.mkdirSync(LINE, { recursive: true });
  const mine = `${String(Date.now()).padStart(15, '0')}-${process.pid}`,
    ticket = path.join(LINE, mine);
  let child;
  process.on('exit', () => fs.rmSync(ticket, { force: true }));
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => (child ? child.kill(s) : process.exit(1)));
  fs.writeFileSync(ticket, [cmd, ...args].join(' '));
  await sleep(100); // somebody who came a moment earlier may not have put down the ticket yet
  for (let told; ; await sleep(500)) {
    const now = first(fs.readdirSync(LINE), waits);
    if (now === mine) break;
    if (now && now !== told) {
      const what = path.join(LINE, now);
      console.error(`waiting for: ${fs.existsSync(what) ? fs.readFileSync(what, 'utf8') : 'the next one'}`);
    }
    told = now;
  }
  child = spawn(cmd, args, { stdio: 'inherit' });
  child.on('error', (e) => {
    console.error(e.message);
    process.exit(1);
  });
  child.on('exit', (code) => process.exit(code ?? 1));
}
