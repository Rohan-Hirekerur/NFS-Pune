// The phone on the cable, shared by the tools that use it: adb, what state it is in, and the dev server it loads the game from.
// npm run phone:state    one line: awake, locked, last touched, how warm. Ask this before using the phone.
import { execFileSync, spawn } from 'node:child_process';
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
export const heat = (s = state()) => `battery ${s.heat} C, thermal status ${s.slowed} (0 = cool)`;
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
