// Runs the game on an Android phone over USB and reports real frame timings. Needs USB debugging allowed on the phone.
// Opens one new Chrome tab, talks only to that tab, and closes it at the end. Hard limit 170 s, or as much as MINUTES and LAPS need.
// Args: "query,query,..." [screenshot-prefix] [place,place,...]. Each query is loaded in turn and driven for 6 s from each place. ADB=path to adb.
// FLY=82 lets the camera fly along the longest road and back at so many metres a second, low over the asphalt, and tells whether squares of the city arrive in time.
// The fastest car reaches 82. LAPS=5 does it five times, to see whether memory grows. WAY=file.json flies along [[x, z], ...] instead and takes the car along,
// so that parts of the city open and close on the way: start at a place near its first point. It tells which parts were open, and when the car changed over.
// MINUTES=3 keeps driving afterwards and prints a line every 30 s, to see whether heat slows the phone down.
import fs from 'node:fs';
import { adb, sh, state, obstacle, heat, server } from './phone-usb.mjs';
const [qs = '', shot, at = 'goodluck,fcroad,balgandharva,deccan'] = process.argv.slice(2),
  places = at.split(','),
  way = process.env.WAY ? fs.readFileSync(process.env.WAY, 'utf8') : 'null',
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const phone = state(),
  why = obstacle(phone);
if (why) {
  console.log(`Not now: ${why}.`);
  process.exit(1);
}
console.log('before:', heat(phone));
await server();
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
setTimeout(
  () => {
    console.log('TIME LIMIT');
    done(1);
  },
  170000 + 60000 * (process.env.MINUTES ?? 0) + (process.env.FLY ? 90000 * (process.env.LAPS ?? 1) : 0),
);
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
    await cmd('Page.navigate', { url: `http://localhost:5199/?${q}` });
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
      `await Promise.race([document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation.lock('landscape')).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]);/* the phone sometimes never answers about turning sideways */await new Promise(r=>setTimeout(r,1000));const c=document.createElement('div');c.id='cover';c.textContent='Testing. Please do not touch.';c.style.cssText='position:fixed;inset:0;z-index:99;touch-action:none;display:grid;place-content:start center;padding:6px;font-size:18px;color:#8dff4f';for(const n of ['pointerdown','touchstart','click'])c.addEventListener(n,(e)=>{e.preventDefault();e.stopPropagation()});document.documentElement.requestFullscreen&&document.body.append(c)`,
    );
    // follows whatever road it is on, so any place can be tested without a course
    await ev(
      `const T=G.THREE.MathUtils,w=(a)=>Math.atan2(Math.sin(a),Math.cos(a));G.autopilot=(P)=>{const L=9+P.speed*.55,q=G.ground.nearestRoadPoint(P.x+Math.cos(P.h)*L,P.z+Math.sin(P.h)*L,P.h),e=w(Math.atan2(q.z-P.z,q.x-P.x)-P.h);G.stuck=P.speed<2?(G.stuck??0)+1:0;if(G.stuck>150){G.stuck=0;G.sim.respawn()}return{steer:T.clamp(e*2.4,-1,1),throttle:P.speed<(Math.abs(e)>.35?9:21)?1:0,brake:Math.abs(e)>.5&&P.speed>12?.6:0,handbrake:0,nitro:0}}`,
    );
    for (const [n, at] of places.entries()) {
      // always from behind the car, the view that costs most, not the one the player used last. CAM=1 further back, CAM=2 bonnet
      await ev(`await G.travel('${at}');G.drive();G.S.cam=${Number(process.env.CAM ?? 0)}`);
      await sleep(700);
      console.log(
        `${q || '(default)'} ${at}`.padEnd(34),
        await ev(
          `const T=[],A=[],B=[];let f0=G.frames,l=performance.now(),end=l+6000,x=l,dr=0,tr=0;await new Promise(done=>{const f=()=>{const n=performance.now();if(G.frames!==f0){f0=G.frames;T.push(n-x);x=n;A.push(G.cpu[0]);B.push(G.cpu[1]);dr=Math.max(dr,G.stats?.draws??0);tr=Math.max(tr,G.stats?.tris??0)}n<end?requestAnimationFrame(f):done()};requestAnimationFrame(f)});const q=(a,f)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*f)].toFixed(1),s=G.renderer.getDrawingBufferSize(new G.THREE.Vector2());return (1000*T.length/T.reduce((a,b)=>a+b,0)).toFixed(1)+' fps | ms p50 '+q(T,.5)+' p95 '+q(T,.95)+' p99 '+q(T,.99)+' worst '+q(T,.9999)+' | cpu '+q(A,.5)+'+'+q(B,.5)+' | draws '+dr+' tris '+Math.round(tr/1000)+'k | '+s.x+'x'+s.y+' at '+G.pipe.scenePass.getResolutionScale()+' | squares '+G.city.tiles.size+' | load '+window.bootMarks.at(-1)[1]+' ms | '+G.S.view+' '+Math.round(G.sim.player.phys.kmh)+' km/h'`,
        ),
      );
      if (shot) {
        const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
        fs.writeFileSync(`${shot}${k + 1}-${at}.jpg`, Buffer.from(r.result.data, 'base64'));
      }
    }
  }
  for (let k = 0; process.env.FLY && k < (process.env.LAPS ?? 1); k++)
    console.log(
      `flight ${k + 1}`.padEnd(10),
      await ev(
        `const V=${Number(process.env.FLY)},W=${way},S=W?{along:(r,s)=>{const i=Math.min(W.length-2,Math.max(0,s/r.d|0)),u=s/r.d-i,[a,b]=[W[i],W[i+1]];return {x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u}}}:G.hud.streets,r=W?{en:'the whole way',d:Math.hypot(W[1][0]-W[0][0],W[1][1]-W[0][1]),get len(){return this.d*(W.length-1)}}:[...S.runs].sort((a,b)=>b.len-a.len)[0],seen=[],C=G.city,c=G.camera,N=(t)=>Math.hypot(Math.max(t.x-c.position.x,0,c.position.x-t.x-128),Math.max(t.z-c.position.z,0,c.position.z-t.z-128)),was={...C.took},T=[];let near=1e9,most=0,f0=G.frames,x=performance.now(),t0=x;const at=(s)=>S.along(r,s<r.len?s:2*r.len-s);C.took.worst=0;G.freeCam=1;await new Promise(done=>{const f=()=>{const n=performance.now(),s=(n-t0)/1000*V;if(G.frames!==f0){f0=G.frames;T.push(n-x);x=n;if(s>200)for(const p of C.parts.values())p.map.tiles.forEach((t,k)=>{const q=C.tiles.get(p.id+'/'+k);if(!q||q.meshes.some(o=>o.fresh))near=Math.min(near,N(t))});most=Math.max(most,C.bytes)}const p=at(s),q=at(s+25);c.position.set(p.x,G.ground.height(p.x,p.z)+2.2,p.z);c.lookAt(q.x,G.ground.height(q.x,q.z)+2,q.z);if(W){const P=G.sim.player.phys;P.x=p.x;P.z=p.z;P.h=Math.atan2(q.z-p.z,q.x-p.x);const w=G.around.at?.here.id+' ('+G.around.on.map(a=>a.id).join('+')+')';if(seen.at(-1)?.[1]!==w)seen.push([Math.round(s),w])}s<2*r.len-30?requestAnimationFrame(f):done()};requestAnimationFrame(f)});G.freeCam=0;const q=(a,f)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*f)].toFixed(1),n=C.took.n-was.n,m=performance.memory;return r.en+' '+Math.round(r.len)+' m | '+(W?seen.map(l=>l.join(' m ')).join(', ')+' | ':'')+(1000*T.length/T.reduce((a,b)=>a+b,0)).toFixed(1)+' fps p95 '+q(T,.95)+' p99 '+q(T,.99)+' worst '+q(T,.9999)+' over 34 ms: '+T.filter(v=>v>34).length+' | nearest missing square '+Math.round(near)+' m (seen up to 430) | built '+n+', each '+((C.took.ms-was.ms)/Math.max(1,n)).toFixed(0)+' ms, worst '+C.took.worst.toFixed(0)+' | map opened in '+G.city.builder.took.toFixed(0)+' ms | squares '+C.tiles.size+', at most '+Math.round(most/1e6)+' MB | '+G.renderer.info.memory.geometries+' geometries, page '+Math.round((m?.usedJSHeapSize??0)/1e6)+' MB'`,
      ),
      heat(),
    );
  for (let k = 0; k < 2 * (process.env.MINUTES ?? 0); k++)
    console.log(
      `${(k + 1) * 30} s`.padEnd(8),
      await ev(
        `const T=[];let f0=G.frames,x=performance.now(),end=x+30000;await new Promise(done=>{const f=()=>{const n=performance.now();if(G.frames!==f0){f0=G.frames;T.push(n-x);x=n}n<end?requestAnimationFrame(f):done()};requestAnimationFrame(f)});const q=(a,f)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*f)].toFixed(1),P=G.sim.player.phys;return (1000*T.length/T.reduce((a,b)=>a+b,0)).toFixed(1)+' fps | p95 '+q(T,.95)+' p99 '+q(T,.99)+' worst '+q(T,.9999)+' | over 34 ms: '+T.filter(v=>v>34).length+' | scale '+G.pipe.scenePass.getResolutionScale()+' '+G.S.view+' at '+Math.round(P.x)+','+Math.round(P.z)`,
      ),
      heat(),
    );
  console.log('after:', heat());
  await done(0);
} catch (e) {
  console.log('FAILED', e.message);
  await done(1);
}
