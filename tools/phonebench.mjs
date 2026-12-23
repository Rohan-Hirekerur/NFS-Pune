// What a picture costs, on an Android phone over USB: processor time to prepare it, and graphics time for the picture itself, the mirror and the rest.
// Draws the same still pictures again and again as fast as they go, so clock speed, traffic and heat matter much less than in tools/phonerun.mjs.
// Usage: node tools/phonebench.mjs [variants.json] [query] [screenshot-prefix]      Needs the dev server. ROUNDS=6
// variants.json: [["name", "code that turns it on", "code that turns it off"], ...]. They run in turn within one page, a few frames each, which is the only fair way
// to compare: two page loads differ by more than most savings. Without it, the picture is measured without each of its parts, one after the other.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [file = '', qs = 'area=deccan', shot] = process.argv.slice(2),
  LOCAL = decodeURIComponent(new URL('../.tools/platform-tools/adb', import.meta.url).pathname),
  ADB = process.env.ADB ?? (fs.existsSync(LOCAL) ? LOCAL : 'adb'),
  adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', timeout: 15000 }).trim(),
  sh = (c) => {
    try {
      return adb('shell', c);
    } catch {
      return '';
    }
  },
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heat = () => {
  const t = sh('dumpsys battery | grep temperature').match(/\d+/)?.[0],
    s = sh('dumpsys thermalservice | grep -m1 "Thermal Status"').match(/\d+/)?.[0];
  return `battery ${t / 10} C, thermal status ${s} (0 = cool)`;
};
if (!/Awake/.test(sh('dumpsys power | grep mWakefulness='))) {
  console.log('The phone screen is off. Unlock it and try again.');
  process.exit(1);
}
if (/true/.test(sh('dumpsys window | grep -m1 -oE "(mDreamingLockscreen|isKeyguardShowing)=(true|false)"'))) {
  console.log('The phone is locked. Unlock it and try again.');
  process.exit(1);
}
console.log('before:', heat());
adb('reverse', 'tcp:5199', 'tcp:5199');
adb('forward', 'tcp:9333', 'localabstract:chrome_devtools_remote');
let id;
const done = async (code) => {
  try {
    if (id) await fetch(`http://127.0.0.1:9333/json/close/${id}`);
  } catch {
    /* tab already gone */
  }
  try {
    adb('forward', '--remove', 'tcp:9333');
    adb('reverse', '--remove', 'tcp:5199');
  } catch {
    /* unplugged */
  }
  process.exit(code);
};
setTimeout(() => {
  console.log('TIME LIMIT');
  done(1);
}, 170000);
const hide = (names) => [
    `no ${names.join(', ')}`,
    `const S=new Set(${JSON.stringify(names)});G.hid=[];for(const t of G.city.tiles.values())for(const o of t.meshes)if(S.has(o.name)){G.hid.push([o,o.layers.mask]);o.layers.mask=0}`,
    'for(const [o,m] of G.hid)o.layers.mask=m',
  ],
  ROUNDS = process.env.ROUNDS ?? 6;
const VARIANTS = file
  ? JSON.parse(fs.readFileSync(file, 'utf8'))
  : [
      ['everything', ''],
      hide(['road']),
      hide(['walk', 'land']),
      hide(['wall']),
      hide(['shop', 'sign', 'board']),
      hide(['tone0', 'tone1', 'fine']),
      [
        'no trees',
        'G.hid=[];G.scene.traverse((o)=>{if(/leaves|trees|bushes|trunks/.test(o.name)){G.hid.push(o);o.layers.mask=0}})',
        'for(const o of G.hid)o.layers.mask=2',
      ],
      ['no vehicles or people', 'G.pool.group.visible=false', 'G.pool.group.visible=true'],
    ];
try {
  sh(
    'am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.android.chrome/com.google.android.apps.chrome.Main',
  );
  await sleep(1500);
  const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:9333/json/version')).json(),
    top = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r, j) => {
    top.onopen = r;
    top.onerror = () => j(new Error('could not reach Chrome on the phone'));
  });
  id = await new Promise((r, j) => {
    top.onmessage = (e) => {
      const m = JSON.parse(e.data);
      m.result?.targetId ? r(m.result.targetId) : j(new Error('Chrome would not open a tab'));
    };
    top.send(JSON.stringify({ id: 1, method: 'Target.createTarget', params: { url: 'about:blank' } }));
  });
  top.close();
  const ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${id}`);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = () => j(new Error('could not reach the tab'));
  });
  let n = 0;
  const wait = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      wait.get(m.id)?.(m);
      wait.delete(m.id);
    } else if (m.method === 'Runtime.exceptionThrown')
      console.log(
        'PAGE ERROR',
        (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 400),
      );
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      console.log(
        m.params.type,
        m.params.args
          .map((a) => a.value ?? a.description)
          .join(' ')
          .slice(0, 400),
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
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.slice(0, 400));
      return r.result?.result?.value;
    };
  await cmd('Runtime.enable');
  await cmd('Page.enable');
  await cmd('Page.bringToFront');
  for (const [k, q] of qs.split(',').entries()) {
    await cmd('Page.navigate', { url: `http://localhost:5199/?hold&perf&${q}` });
    await sleep(400);
    const t0 = Date.now();
    while (!(await ev('return !!(window.G&&G.ready)').catch(() => false))) {
      if (Date.now() - t0 > 90000)
        throw new Error(
          'did not finish loading: ' +
            (await ev('return JSON.stringify(window.bootMarks)+document.body.innerText.slice(0,200)')),
        );
      await sleep(300);
    }
    await ev(
      `await Promise.race([document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation.lock('landscape')).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]);await new Promise(r=>setTimeout(r,900))`,
    );
    const out =
      await ev(`const NF=G.renderer._nodes.nodeFrame,B=G.renderer.backend,rp=G.pipe.rp,dev=B.device,names=new Map();G.menus.start('home');G.freeCam=1;G.S.view='menu';
      const V=${JSON.stringify(VARIANTS)}.map(([n,on,off])=>({n,on:new Function(on),off:new Function(off??''),cpu:[],gpu:new Map(),f:0,wall:0}));
      if(B.trackTimestamp&&!B.hooked){B.hooked=1;const old=B.beginRender.bind(B);B.beginRender=(c)=>{old(c);names.set(B.get(c).timestampUID,c.width===G.refl.reflector.getRenderTarget(G.refl.reflector.getVirtualCamera(G.camera)).width?'mirror':/s4/.test('s'+c.sampleCount)?'picture':'rest')}}
      for(const [x,z,h] of (await (await fetch('/areas/index.json')).json()).find(a=>a.id===(new URLSearchParams(location.search).get('area')??a.id)).places.slice(0,3).map(p=>[p.x,p.z,p.h])){await G.city.ready(x,z,200);const y=G.ground.height(x,z)+1.6;G.sim.place(x+Math.cos(h)*7,z+Math.sin(h)*7,h);const set=()=>{G.camera.fov=70;G.camera.updateProjectionMatrix();G.camera.position.set(x,y,z);G.camera.lookAt(x+Math.cos(h)*10,y,z+Math.sin(h)*10);G.camera.updateMatrixWorld()};
        const draw=()=>{set();G.frame(0);NF.update();const t=performance.now();rp.render();return performance.now()-t};
        for(let i=0;i<10;i++)draw();await dev.queue.onSubmittedWorkDone();
        for(let b=0;b<${ROUNDS};b++)for(const v of b%2?[...V].reverse():V){v.on();draw();draw();await dev.queue.onSubmittedWorkDone();if(B.trackTimestamp)await G.renderer.resolveTimestampsAsync('render');names.clear();
          const w0=performance.now();for(let i=0;i<4;i++){v.cpu.push(draw());v.f++}await dev.queue.onSubmittedWorkDone();v.wall+=performance.now()-w0;
          if(B.trackTimestamp){await G.renderer.resolveTimestampsAsync('render');for(const [u,n] of names)try{if(B.hasTimestampQuery(u))v.gpu.set(n,(v.gpu.get(n)??0)+B.getTimestamp(u))}catch{}}names.clear();v.d=G.renderer.info.render;v.draws=v.d.drawCalls;v.off();}}
      return JSON.stringify(V.map(v=>{v.cpu.sort((a,b)=>a-b);const q=(f)=>+v.cpu[Math.floor(v.cpu.length*f)].toFixed(2);return{n:v.n,cpu:q(.5),low:q(.15),wall:+(v.wall/v.f).toFixed(2),gpu:Object.fromEntries([...v.gpu].map(([n,x])=>[n,+(x/v.f).toFixed(2)]))}}))`);
    for (const r of JSON.parse(out))
      console.log(
        r.n.padEnd(22),
        `processor ${String(r.cpu).padEnd(5)} low ${String(r.low).padEnd(5)}| graphics ${Object.entries(r.gpu)
          .map(([n, v]) => n + ' ' + v)
          .join('  ')} | frame ${r.wall}`,
      );
    if (shot) {
      const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
      fs.writeFileSync(`${shot}${k + 1}.jpg`, Buffer.from(r.result.data, 'base64'));
    }
  }
  console.log('after:', heat());
  await done(0);
} catch (e) {
  console.log('FAILED', e.message);
  await done(1);
}
