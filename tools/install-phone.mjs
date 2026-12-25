// Puts the whole game on an Android phone over USB, so it later runs with no computer and no network.
// The phone opens http://localhost:5210 through the cable. Chrome treats localhost as secure, so it allows WebGPU and lets public/sw.js store every file.
// Changes nothing else on the phone, opens one Chrome tab, and at the end removes only the two USB links it made. Env: ADB=path to adb, ANDROID_SERIAL=which phone.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const PORT = 5210, // always this one: the phone keeps the game and the player's choices under this address
  SITE = `http://localhost:${PORT}`,
  dist = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../dist')),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  say = (t) => console.log(t),
  undo = [];
const finish = async (code, text) => {
  if (text) say(text);
  for (const f of undo.splice(0).reverse())
    try {
      await f();
    } catch {
      /* cable already out */
    }
  process.exit(code);
};
const stop = (text) => finish(1, `\n${text}\n`);
process.on('SIGINT', () =>
  finish(130, '\nStopped. Whatever is already on the phone stays there, and the next run carries on from it.'),
);
const read = (n) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dist, n), 'utf8'));
  } catch {
    return null;
  }
};

// --- the built game
const list = read('precache.json');
if (!list || !fs.existsSync(path.join(dist, 'index.html')))
  await stop(`There is no finished build in ${dist}.\nRun this first:  npm run build`);
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
};
const known = new Map(list.files.map(([n, size, hash]) => [n, { size, hash }])),
  sent = new Set();
const server = http.createServer((q, r) => {
  let name;
  try {
    name = decodeURIComponent(new URL(q.url, SITE).pathname).slice(1) || 'index.html';
  } catch {
    return r.writeHead(400).end();
  }
  if (q.method === 'POST' && name === 'report') {
    q.resume();
    return r.writeHead(204).end();
  }
  const f = known.get(name);
  if ((q.method !== 'GET' && q.method !== 'HEAD') || (!f && name !== 'sw.js' && name !== 'precache.json'))
    return r.writeHead(404).end('Not found'); // only listed files, so nothing outside the build can be asked for
  const etag = f ? `"${f.hash}"` : undefined,
    head = {
      'content-type': TYPE[path.extname(name)] ?? 'application/octet-stream',
      'cache-control': f && name !== 'index.html' ? 'no-cache' : 'no-store',
      ...(etag ? { etag } : {}),
    };
  if (etag && q.headers['if-none-match'] === etag) {
    sent.add(f.hash);
    return r.writeHead(304, head).end();
  }
  fs.readFile(path.join(dist, name), (e, b) => {
    if (e) return r.writeHead(500).end('The build changed. Start again.');
    r.writeHead(200, { ...head, 'content-length': b.length });
    r.end(q.method === 'HEAD' ? undefined : b, () => f && sent.add(f.hash));
  });
});

// --- adb: use one that matches a server that is already running, because a different version would restart it under other programs
const running = await new Promise((r) => {
  const s = net.connect(5037, '127.0.0.1', () => s.write('000chost:version'));
  let b = '';
  s.on('data', (d) => {
    b += d;
    if (b.length >= 12) {
      s.destroy();
      r(parseInt(b.slice(8, 12), 16));
    }
  });
  s.on('error', () => r(0));
  s.setTimeout(2000, () => {
    s.destroy();
    r(0);
  });
});
const home = process.env.HOME ?? '',
  places = process.env.ADB
    ? [process.env.ADB]
    : [
        'adb',
        `${home}/Library/Android/sdk/platform-tools/adb`,
        `${home}/Android/Sdk/platform-tools/adb`,
        '/opt/homebrew/bin/adb',
        '/usr/local/bin/adb',
        new URL('../.tools/platform-tools/adb', import.meta.url).pathname.replace(/%20/g, ' '),
      ];
const found = places
    .map((p) => {
      try {
        return [
          p,
          Number(
            /version 1\.0\.(\d+)/.exec(
              execFileSync(p, ['version'], { encoding: 'utf8', stdio: 'pipe', timeout: 20000 }),
            )?.[1],
          ),
        ];
      } catch {
        return null;
      }
    })
    .filter(Boolean),
  ADB = found.find(([, v]) => !running || v === running)?.[0];
if (!found.length)
  await stop(
    'This needs "adb", the small Android tool that talks to the phone over USB.\nGet it from https://developer.android.com/tools/releases/platform-tools and unpack it (on a Mac with Homebrew: brew install android-platform-tools).\nThen run:  ADB=/path/to/platform-tools/adb npm run phone:install',
  );
if (!ADB)
  await stop(
    `Another program is using a different version of adb (${running}), and mine would interrupt it.\nClose that program, or point to its adb:  ADB=/path/to/adb npm run phone:install`,
  );
let serial = process.env.ANDROID_SERIAL;
const adb = (...a) =>
    execFileSync(ADB, [...(serial ? ['-s', serial] : []), ...a], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
  sh = (c) => {
    try {
      return adb('shell', c);
    } catch {
      return '';
    }
  };
const until = async (test, seconds, hint) => {
  let shown = '';
  for (const end = Date.now() + seconds * 1000; ; await sleep(1000)) {
    const bad = await test();
    if (!bad) return;
    if (bad !== shown) say((shown = bad));
    if (Date.now() > end) await stop(hint);
  }
};
await until(
  () => {
    const all = execFileSync(ADB, ['devices'], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] })
        .split('\n')
        .slice(1)
        .map((l) => l.trim().split(/\s+/))
        .filter((l) => l[1] && (!serial || l[0] === serial)),
      ok = all.filter((l) => l[1] === 'device');
    if (ok.length === 1) {
      serial = ok[0][0];
      return '';
    }
    if (ok.length > 1)
      return `More than one phone is connected. Unplug the others, or run again with ANDROID_SERIAL set to one of: ${ok.map((l) => l[0]).join(', ')}`;
    if (all.some((l) => l[1] === 'unauthorized')) return 'Look at the phone and tap Allow on "Allow USB debugging?".';
    return 'No phone found yet. Connect it with a USB cable that carries data, and turn on USB debugging (Settings, Developer options).';
  },
  90,
  'Gave up waiting for the phone. Nothing was changed. Run this again when it is connected.',
);
await until(
  () =>
    !/Awake/.test(sh('dumpsys power | grep mWakefulness='))
      ? 'The phone screen is off. Please unlock the phone.'
      : /true/.test(sh('dumpsys window | grep -m1 -oE "(mDreamingLockscreen|isKeyguardShowing)=(true|false)"'))
        ? 'The phone is locked. Please unlock it.'
        : /deviceLocked=1/.test(sh('dumpsys trust | grep -m1 deviceLocked'))
          ? 'The phone is locked. Please unlock it.'
          : '',
  90,
  'The phone stayed locked. Nothing was changed. Unlock it and run this again.',
);

// --- links
await new Promise((r) =>
  server
    .once('error', (e) =>
      stop(
        e.code === 'EADDRINUSE'
          ? `Something on this computer already uses port ${PORT}. Is this already running in another window?`
          : e.message,
      ),
    )
    .listen(PORT, '127.0.0.1', r),
);
const close = () => {
  server.close();
  server.closeAllConnections();
};
undo.push(close);
let linked = false;
const unlink = () => {
  if (linked) {
    linked = false;
    adb('reverse', '--remove', `tcp:${PORT}`);
  }
};
if (
  !adb('reverse', '--list')
    .split('\n')
    .some((l) => l.includes(` tcp:${PORT} tcp:${PORT}`))
) {
  adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  linked = true;
  undo.push(unlink);
}
const dev = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
undo.push(() => adb('forward', '--remove', `tcp:${dev}`));
const tabs = async () => {
  try {
    return (await (await fetch(`http://127.0.0.1:${dev}/json`, { signal: AbortSignal.timeout(4000) })).json()).filter(
      (t) => t.type === 'page',
    );
  } catch {
    return null;
  }
};

// --- open the game
const before = new Set((await tabs())?.map((t) => t.id));
say(
  `\nSending the game to the phone: ${list.files.length} files, ${(list.bytes / 1e6).toFixed(0)} MB. Keep the screen on and leave the cable in.`,
);
const opened = sh(`am start -a android.intent.action.VIEW -d ${SITE}/ -p com.android.chrome 2>&1`);
if (/Error|unable to resolve/i.test(opened)) await stop(`Chrome did not open on the phone:\n${opened}`);
let tab = null;
for (let i = 0; i < 20 && !tab; i++) {
  await sleep(1000);
  const t = (await tabs())?.filter((x) => x.url.startsWith(SITE));
  tab = t?.find((x) => !before.has(x.id)) ?? (i > 8 ? t?.[0] : null);
}
let ws = null,
  n = 0;
const wait = new Map();
const attach = async () => {
  ws?.close();
  ws = new WebSocket(`ws://127.0.0.1:${dev}/devtools/page/${tab.id}`);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = () => j(new Error('no connection'));
  });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      wait.get(m.id)?.(m);
      wait.delete(m.id);
    }
  };
};
const cmd = (method, params = {}) =>
  new Promise((r, j) => {
    const id = ++n,
      t = setTimeout(() => {
        wait.delete(id);
        j(new Error('the phone did not answer'));
      }, 20000);
    wait.set(id, (m) => {
      clearTimeout(t);
      r(m);
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (js) => {
  const r = await cmd('Runtime.evaluate', {
    expression: `(async()=>{${js}})()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.result?.exceptionDetails)
    throw new Error(r.result.exceptionDetails.exception?.description?.slice(0, 300) ?? 'page error');
  return r.result?.result?.value;
};
if (tab)
  try {
    await attach();
  } catch {
    tab = null;
  }
// One copy is enough: a tab from an earlier time would go on showing the version of that day
if (tab)
  for (const t of (await tabs()) ?? [])
    if (t.id !== tab.id && t.url.startsWith(`${SITE}/`))
      await fetch(`http://127.0.0.1:${dev}/json/close/${t.id}`).catch(() => {});

// Ask the workers on the phone directly, so this does not depend on what the menu shows.
const STATE = `if(!navigator.serviceWorker)return{none:1};const r=await navigator.serviceWorker.getRegistration();if(!r)return{ready:!!(window.G&&G.ready)};const q=(w)=>w?new Promise((ok)=>{const c=new MessageChannel();c.port1.onmessage=(e)=>ok(e.data);w.postMessage({t:'status'},[c.port2]);setTimeout(ok,3000)}):null;const [a,b,c]=await Promise.all([q(r.active),q(r.waiting),q(r.installing)]);return{active:a,waiting:b,installing:c}`;
let shown = '',
  since = Date.now(),
  forced = false,
  pushed = false,
  whole = false;
const line = (done, bytes) => {
  const t = `  ${done} of ${known.size} files on the phone${bytes ? `, ${(bytes / 1e6).toFixed(0)} MB` : ''}`;
  if (t !== shown) {
    say((shown = t));
    since = Date.now();
    hinted = false;
  }
};
let hinted = false;
const started = Date.now();
while (!whole) {
  await sleep(1000);
  let s = null;
  if (tab)
    try {
      s = await ev(STATE);
    } catch {
      try {
        await attach();
      } catch {
        /* try again in a second */
      }
    }
  if (s?.none) await stop('Chrome on the phone does not allow storing the game here. Is this an incognito tab?');
  if (s?.active?.version === list.version && s.active.state === 'stored') {
    whole = true;
    line(known.size, list.bytes);
    break;
  }
  if (s?.waiting?.version === list.version && !pushed) {
    pushed = true;
    await ev(
      `const r=await navigator.serviceWorker.getRegistration();navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});r.waiting.postMessage({t:'skip'})`,
    ).catch(() => {});
    continue;
  } // an older copy was there; let the new one take over
  if (s?.installing) line(s.installing.done ?? 0, s.installing.bytes);
  else if (!tab) {
    line(new Set([...known.values()].map((f) => f.hash)).size === sent.size ? known.size : sent.size);
    if (sent.size >= new Set([...known.values()].map((f) => f.hash)).size) break;
  }
  if (s && !s.active && !s.installing && !s.waiting && !forced && (s.ready || Date.now() - started > 90000)) {
    forced = true;
    await ev(`navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})`).catch(() => {});
  } // the page did not ask for it by itself
  if (s?.active && s.active.version !== list.version && !s.installing && !s.waiting && !forced) {
    forced = true;
    await ev(`(await navigator.serviceWorker.getRegistration()).update().catch(()=>{})`).catch(() => {});
  }
  if (Date.now() - since > 45000 && !hinted) {
    hinted = true;
    forced = false;
    say(
      /Awake/.test(sh('dumpsys power | grep mWakefulness='))
        ? '  Nothing has moved for a while. Please check that the game is open in front on the phone and the cable is in.'
        : '  The phone screen went off, which pauses the download. Please wake it.',
    );
  }
  if (Date.now() - since > 240000)
    await stop(
      'This is taking too long, so I stopped. The files already on the phone are kept: run this again to carry on.',
    );
}

// --- prove that it works alone
let proven = false;
if (whole) {
  say('\nEverything is stored. Cutting the link to this computer and starting the game again to check…');
  close();
  unlink();
  try {
    await cmd('Page.enable');
    await cmd('Page.navigate', { url: `${SITE}/?app` });
    await sleep(1500);
    const t0 = Date.now();
    let r = null;
    while (Date.now() - t0 < 120000) {
      r = await ev(
        `return{ready:!!(window.G&&G.ready),sw:!!navigator.serviceWorker.controller,text:((document.querySelector('.halt small')??document.getElementById('bootmsg'))?.textContent??document.body?.innerText??'').slice(0,160),title:document.title}`,
      ).catch(() => null);
      if (r?.ready) break;
      await sleep(1000);
    }
    proven = !!(r?.ready && r.sw);
    if (proven) say('  It started with no computer. All good.');
    else
      say(
        `  The files are stored, but the game had not finished starting after two minutes. The phone shows: ${r?.text || r?.title || 'nothing'}`,
      );
  } catch (e) {
    say(`  I could not check that from here (${e.message}).`);
  }
} else say('\nEvery file was sent, but I could not look inside Chrome to confirm that it was stored.');
say(`
${proven ? 'The game now lives on the phone. You can unplug it and close this computer.' : 'To check by yourself: turn on flight mode, open the game again, and see if it starts.'}

For an icon on the home screen, on the phone (do this while the phone is online, Chrome may need it):
  1. In Chrome, stay on the tab with the game (${SITE}).
  2. Tap the three dots, then "Add to home screen", then "Install" (or "Add").
  3. Start "Pune UG" from the home screen. It opens full screen, sideways.

Later, to get a newer version: connect the phone and run this again. Only changed files are sent.
Do not clear Chrome's data for "localhost", or the game has to be sent again.
`);
await finish(proven ? 0 : 1);
