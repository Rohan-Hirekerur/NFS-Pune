// The phone on the cable, shared by the tools that use it: adb, what state it is in, and the dev server it loads the game from.
// npm run phone:state    one line: awake, locked, last touched, how warm. Ask this before using the phone.
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..'),
  LOCAL = path.join(ROOT, '.tools/platform-tools/adb');
export const ADB = process.env.ADB ?? (fs.existsSync(LOCAL) ? LOCAL : 'adb'),
  adb = (...a) =>
    execFileSync(ADB, a, { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(),
  // A question to the phone. No answer, or no phone, is an empty text.
  sh = (c) => {
    try {
      return adb('shell', c);
    } catch {
      return '';
    }
  };
// idle: seconds since someone touched the phone, or since a connected controller moved
export function state() {
  const power = sh('dumpsys power | grep -E "mWakefulness=|lastUserActivityTime="');
  if (!power) return { connected: false };
  return {
    connected: true,
    awake: /mWakefulness=Awake/.test(power),
    locked:
      /true/.test(sh('dumpsys window | grep -m1 -oE "(mDreamingLockscreen|isKeyguardShowing)=(true|false)"')) ||
      /deviceLocked=1/.test(sh('dumpsys trust | grep -m1 deviceLocked')),
    idle: Number(/\((\d+) ms/.exec(power)?.[1] ?? 0) / 1000,
    heat: Number(/\d+/.exec(sh('dumpsys battery | grep temperature'))?.[0]) / 10,
    slowed: Number(/\d+/.exec(sh('dumpsys thermalservice | grep -m1 "Thermal Status"'))?.[0]),
  };
}
// Why the phone cannot be used now, in words, or nothing
export const obstacle = (s = state()) =>
  !s.connected
    ? 'no phone connected'
    : !s.awake
      ? 'the phone is asleep. Unlock it and try again'
      : s.locked
        ? 'the phone is locked. Unlock it and try again'
        : '';
// Keeps the screen lit while a tool is at work, as a finger would. A page asks for that too, but Chrome does not always listen, and a dark phone locks itself (25 Dec 2026).
// It wakes a phone that has just gone dark, and never gets past a lock.
export function awake() {
  const poke = () => execFile(ADB, ['shell', 'input keyevent KEYCODE_WAKEUP'], { timeout: 8000 }, () => {});
  poke();
  setInterval(poke, 5000).unref();
}
export const heat = (s = state()) => `battery ${s.heat} C, thermal status ${s.slowed} (0 = cool)`;
// Where the phone finds the dev server. Not localhost: Android looks only at the name and not at the port, takes the page for a part of the installed game
// (localhost:5210), and moves the tab into its window, where the debugger loses it (25 Dec 2026).
export const SITE = 'http://127.0.0.1:5199';
// Opens a new tab in Chrome on the phone and gives back its id for the debugger. Android opens it, as if a link had been tapped: in Chrome 159 a tab that the
// debugger makes is never drawn, and every question that waits for a picture hangs. Needs the server and both links.
export async function tab() {
  const mark = `look=${Date.now()}`,
    list = async () =>
      (await (await fetch('http://127.0.0.1:9333/json/list', { signal: AbortSignal.timeout(3000) })).json()) ?? [],
    // a tab is in the list a moment before it can be spoken to
    answers = (id) =>
      new Promise((r) => {
        const w = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${id}`);
        w.onopen = () => {
          w.close();
          r(true);
        };
        w.onerror = () => r(false);
      });
  sh(
    `am start -a android.intent.action.VIEW -d '${SITE}/areas/index.json?${mark}' --ez create_new_tab true -n com.android.chrome/com.google.android.apps.chrome.Main`,
  );
  for (let i = 0; i < 40; i++) {
    const t = await list().catch(() => []),
      one = t.find((q) => q.type === 'page' && q.url.includes(mark));
    if (one && (await answers(one.id))) {
      const front = sh('dumpsys activity activities | grep topResumedActivity');
      if (!front.includes('WebappActivity')) return one.id;
      await fetch(`http://127.0.0.1:9333/json/close/${one.id}`).catch(() => {});
      throw new Error('the installed game is open on the phone and covers the tab. Close it there and try again');
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome on the phone would not open a tab');
}
// Starts the dev server if none is running, and stops only what it started
export async function server() {
  const open = await new Promise((r) => {
    const s = net.connect(5199, 'localhost', () => {
      s.destroy();
      r(true);
    });
    s.on('error', () => r(false));
  });
  if (!open) {
    const vite = spawn('npx', ['vite', '--port', '5199', '--strictPort'], {
      cwd: ROOT,
      stdio: 'ignore',
      detached: true,
    });
    process.on('exit', () => {
      try {
        process.kill(-vite.pid);
      } catch {
        /* already gone */
      }
    });
    for (const s of ['SIGINT', 'SIGTERM']) if (!process.listenerCount(s)) process.on(s, () => process.exit(1));
  }
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch('http://localhost:5199/')).ok) return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('the dev server does not answer on port 5199');
}
if (import.meta.main) {
  const s = state(),
    t = s.idle < 120 ? `${Math.round(s.idle)} s` : `${Math.round(s.idle / 60)} min`;
  console.log(
    s.connected
      ? `${obstacle(s) || 'awake and unlocked'}. Last touched ${t} ago. ${s.heat} °C${s.slowed ? ', and slowing itself down' : ''}`
      : obstacle(s),
  );
}
