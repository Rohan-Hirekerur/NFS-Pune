// Takes pictures of the running game on an Android phone over USB. One tab, closed at the end.
// node tools/phonelook.mjs <out prefix> <query or /path> <views>
// views, separated by ;      name:menu | name:x,z,heading[,height[,pitch]] | name:drive,<seconds> | name:js:<code>
//   name:tap:<x,y> or name:tap:<css selector>    a real touch, which may start full screen and sound. WINDOW=1 begins outside full screen
//   name:pad:<buttons>                           a made-up PS5 controller, see phone-controller.mjs: go:pad:cross 1500 r2=1 lx=0.4 3000 r2=0 lx=0
// Anything longer than a line goes into a file, given as @file: each view starts on a line of its own with @@, and its code may go on below it.
// While pictures are taken the game stands still. In js views, G.step(1, 1 / 30) moves it on by one step. MAX=<seconds> allows more time than 150 s.
import fs from 'node:fs';
import os from 'node:os';
import { controller } from './phone-controller.mjs';
import { ADB, adb, sh, state, server } from './phone-usb.mjs';
const HERE = decodeURIComponent(new URL('.', import.meta.url).pathname),
  LOCK = os.tmpdir() + '/pune-phone.lock',
  [out, query = '', given = 'menu:menu'] = process.argv.slice(2),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  T0 = Date.now(),
  log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1), ...a);
// A ; also stands inside code, so it separates views only where the next one begins
const views = (/^@[^@]/.test(given) ? fs.readFileSync(given.slice(1), 'utf8') : given)
  .split(/@@|;(?=\s*[\w-]+:(?:js:|tap:|pad:|menu\b|drive\b|-?[\d.]+,))/)
  .map((v) => v.trim())
  .filter(Boolean);
for (;;) {
  try {
    fs.mkdirSync(LOCK);
    break;
  } catch {
    try {
      if (Date.now() - fs.statSync(LOCK).mtimeMs > 200000) fs.rmdirSync(LOCK);
    } catch {
      /* just freed */
    }
    await sleep(1000);
  }
}
let id,
  pad,
  over = false;
const free = () => {
    try {
      fs.rmdirSync(LOCK);
    } catch {
      /* gone */
    }
  },
  done = async (code) => {
    if (over) return;
    over = true;
    pad?.close();
    try {
      if (id) await fetch(`http://127.0.0.1:9333/json/close/${id}`, { signal: AbortSignal.timeout(4000) });
    } catch {
      /* gone */
    }
    free();
    process.exit(code);
  };
process.on('SIGINT', () => done(1));
process.on('SIGTERM', () => done(1));
setTimeout(
  () => {
    log('TIME LIMIT');
    done(1);
  },
  1000 * (process.env.MAX ?? 150),
);
if (!state().awake) {
  sh('input keyevent KEYCODE_WAKEUP');
  await sleep(1200);
}
{
  const s = state();
  if (!s.connected || s.locked) {
    log(s.connected ? 'PHONE LOCKED' : 'NO PHONE');
    await done(2);
  }
}
try {
  await server();
  adb('reverse', 'tcp:5199', 'tcp:5199');
  adb('forward', 'tcp:9333', 'localabstract:chrome_devtools_remote');
  sh(
    'am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.android.chrome/com.google.android.apps.chrome.Main',
  );
  await sleep(1200);
  const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:9333/json/version')).json(),
    open = async (u) => {
      const w = new WebSocket(u);
      await new Promise((r, j) => {
        w.onopen = r;
        w.onerror = () => j(new Error('cannot reach Chrome on the phone'));
      });
      return w;
    },
    top = await open(webSocketDebuggerUrl);
  id = await new Promise((r, j) => {
    top.onmessage = (e) => {
      const m = JSON.parse(e.data);
      m.result?.targetId ? r(m.result.targetId) : j(new Error('no tab'));
    };
    top.send(JSON.stringify({ id: 1, method: 'Target.createTarget', params: { url: 'about:blank' } }));
  });
  top.close();
  const ws = await open(`ws://127.0.0.1:9333/devtools/page/${id}`),
    wait = new Map();
  let n = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      wait.get(m.id)?.(m);
      wait.delete(m.id);
    } else if (m.method === 'Runtime.exceptionThrown')
      log(
        'PAGE ERROR',
        (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 700),
      );
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      log(
        m.params.type,
        m.params.args
          .map((a) => a.value ?? a.description)
          .join(' ')
          .slice(0, 700),
      );
  };
  const cmd = (method, params = {}) =>
      new Promise((r) => {
        wait.set(++n, r);
        ws.send(JSON.stringify({ id: n, method, params }));
      }),
    ev = async (js) => {
      const r = await cmd('Runtime.evaluate', {
        expression: `(async()=>{${js}})()`,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.slice(0, 500));
      return r.result?.result?.value;
    };
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Page.bringToFront');
  const other = query.startsWith('/');
  await cmd('Page.navigate', { url: `http://localhost:5199${other ? query : '/?' + query}` });
  await sleep(500);
  await ev(`navigator.wakeLock?.request('screen').catch(()=>{})`).catch(() => 0);
  if (!other) {
    let fail = '';
    while (
      !(await ev(
        `const f=document.getElementById('bootmsg')?.textContent??'';return !!(window.G&&G.ready)||document.querySelector('.halt small')?.textContent||(/^Could|^This browser/.test(f)&&f)`,
      )
        .then((v) => {
          if (typeof v === 'string') fail = v;
          return v;
        })
        .catch(() => false))
    )
      await sleep(400);
    log('marks', await ev('return JSON.stringify(window.bootMarks)'), fail);
    if (fail) await done(1);
  }
  if (!process.env.WINDOW)
    await ev(
      `await Promise.race([document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation.lock('landscape')).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]);await new Promise(r=>setTimeout(r,900))`,
    ); // the phone sometimes never answers about turning sideways
  if (!other && !views.some((v) => /^[\w-]+:(tap|pad):/.test(v))) await ev(`G.menus.start('home')`); // nothing is drawn behind the title
  const PILOT = fs.readFileSync(HERE + 'phone-pilot.js', 'utf8');
  for (const v of views) {
    const i = v.indexOf(':'),
      name = v.slice(0, i),
      at = v.slice(i + 1);
    try {
      if (at.startsWith('js:')) log(name, await ev(at.slice(3)));
      else if (at.startsWith('tap:')) {
        const to = at.slice(4),
          [x, y] = /^\d/.test(to)
            ? to.split(',').map(Number)
            : await ev(
                `const r=document.querySelector(${JSON.stringify(to)}).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]`,
              );
        await cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await sleep(60);
        await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(1100);
      } else if (at.startsWith('pad:')) {
        pad ??= await controller(ADB);
        await pad.play(at.slice(4));
      } else if (at === 'menu')
        await ev(
          `G.freeCam=0;document.getElementById('ui').style.visibility='';G.menus.start('home');await new Promise(r=>setTimeout(r,900))`,
        );
      else if (at.startsWith('drive')) {
        const s = Number(at.split(',')[1] ?? 5);
        await ev(
          PILOT +
            `;G.freeCam=0;document.getElementById('ui').style.visibility='';G.drive();await new Promise(r=>setTimeout(r,${s * 1000}))`,
        );
      } else {
        const [x, z, h, up = 1.7, pit = 0] = at.split(',').map(Number);
        await ev(
          `const y=G.ground.height(${x},${z})+${up};await G.city.ready(${x},${z},200);G.menus.start('home');G.freeCam=1;document.getElementById('ui').style.visibility='hidden';G.S.view='menu';G.sim.place(${x + Math.cos(h) * 9},${z + Math.sin(h) * 9},${h});G.camera.fov=60;G.camera.updateProjectionMatrix();G.camera.position.set(${x},y,${z});G.camera.lookAt(${x + Math.cos(h) * 10},y+${pit * 10},${z + Math.sin(h) * 10});await new Promise(r=>setTimeout(r,700))`,
        );
      }
      const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      fs.writeFileSync(`${out}-${name}.jpg`, Buffer.from(r.result.data, 'base64'));
      if (!other)
        log(
          name,
          await ev(
            `const i=G.renderer.info.render;return JSON.stringify({draws:G.stats?.draws,tris:G.stats?.tris,props:G.pool.shown,squares:G.city.tiles.size,kmh:Math.round(G.sim.player.phys.kmh)})`,
          ),
        );
    } catch (e) {
      log(name, 'FAILED', e.message.slice(0, 400));
    }
  }
  await done(0);
} catch (e) {
  log('FAILED', e.message);
  await done(1);
}
