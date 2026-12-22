// Pune, free roam: loads the city, draws it, and connects the player, the traffic and the screens.
import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { uniform, vec3, float, mix, smoothstep, step, fract, hash, floor, positionWorldDirection, atan } from 'three/tsl';
import { TOUCH, WEBGL, LIGHT, ULTRA, STEPS, GPU, pixelRatio, sceneScale } from './quality.js';
import { noise2 } from './world/noise.js';
import { StreetLighting } from './render/streetlights.js';
import { makeReflection, streaked } from './render/reflection.js';
import { makePipeline } from './render/pipeline.js';
import { Effects } from './render/effects.js';
import { skyMesh } from './render/sky.js';
import { Packer } from './render/pack.js';
import { Steady } from './render/steady.js';
import { Streaks } from './render/streaks.js';
import { Colliders } from './world/colliders.js';
import { CityWorld } from './world/city/world.js';
import { time as signalTime } from './world/city/materials.js';
import { loadProps } from './world/props.js';
import { loadCar, buildCar, streakUniforms } from './vehicle/car.js';
import { CARS, carById } from './vehicle/cars.js';
import { SPEC } from './vehicle/physics.js';
import { City, CityMap } from './game/city.js';
import { Input } from './game/input.js';
import { Pad, PadMenu, B } from './game/pad.js';
import { Touch } from './game/touch.js';
import { Audio } from './game/audio.js';
import { Hud } from './game/hud.js';
import { setupOffline } from './offline.js';
import { loadAreas } from './areas.js';
import { garage, reopen } from './keep.js';
const Q = new URLSearchParams(location.search), marks = (window.bootMarks = []), mark = (t) => marks.push([t, Math.round(performance.now())]);
const fail = (t) => { let b = document.getElementById('boot'); if (!b) { b = document.createElement('div'); b.id = 'boot'; b.innerHTML = '<p id="bootmsg"></p>'; document.body.append(b); } document.getElementById('bootmsg').textContent = t; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), calm = matchMedia('(prefers-reduced-motion: reduce)'), get = async (u, kind) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} is missing`); return r[kind](); };

async function boot() {
  const pad = new Pad(); addEventListener('gamepadconnected', () => {}); pad.poll(); // from the first moment, so that the phone gives the buttons to the game
  if (WEBGL && !document.createElement('canvas').getContext('webgl2')) return fail('This browser has no WebGPU or WebGL 2. Please open the game in a current version of Chrome.');
  const { areas, here } = await loadAreas(get);
  const [map, bin, boards] = await Promise.all([get(`/${here.map}.json`, 'json'), get(`/${here.map}.bin`, 'arrayBuffer'), get(`/${here.boards}`, 'json').catch(() => ({ size: [4096, 2048], items: {} }))]); map.boards = boards;
  const ground = new CityMap(map, bin), colliders = new Colliders(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.25, 520), audio = new Audio(), S = { view: 'menu', cam: 0, camH: 0, shake: 0, menuT: 0, boom: 1 }, spot = (id) => { const p = Q.has('at') ? Object.fromEntries(['x', 'z', 'h'].map((k, i) => [k, Number(Q.get('at').split(',')[i] ?? 0)])) : (here.places.find((q) => q.id === id) ?? here.places[0]); return p; };
  const hud = new Hud(document.getElementById('ui'), map, { areas, here }, { start: () => { audio.start(); if (TOUCH) goFull(); drive(); }, paint: (c) => G.car?.setPaint(c), car: (id) => useCar(id), place: (id) => travel(id), resume: () => { if (TOUCH) goFull(); drive(); }, pause: () => pause(), area: (area, place) => { garage.set({ area, place }); setTimeout(() => reopen({ area, at: null }), 60); /* another part of the city starts afresh, so that this one leaves the memory */ }, teleport: async (id) => { if (TOUCH) goFull(); await travel(id); drive(); }, menu: toMenu, mirror: (on) => (streaked.value = on ? 1 : 0), traffic: (d) => G.sim?.setDensity(d * (LIGHT ? 0.75 : 1)), sound: (on) => (audio.muted = !on) });
  document.getElementById('boot')?.remove(); mark('menu'); hud.progress(0.02, 'Laying the roads'); await new Promise((r) => setTimeout(r, 30));
  const renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'high-performance', forceWebGL: WEBGL, trackTimestamp: Q.has('perf') }), street = (renderer.lighting = new StreetLighting()), fit = () => { renderer.setPixelRatio(pixelRatio(innerWidth, innerHeight)); renderer.setSize(innerWidth, innerHeight, false); /* the stylesheet stretches the canvas, so no gap shows while a phone hides its browser bar */ }; fit(); await renderer.init();
  const drawn = async () => { if (WEBGL) { renderer.backend.gl.finish(); await new Promise((r) => setTimeout(r)); } else await renderer.backend.device.queue.onSubmittedWorkDone(); }; // resolves once the GPU has caught up
  const packer = new Packer(renderer);
  const G = (window.G = { renderer, packer, scene, camera, map, ground, colliders, S, THREE, hud, audio, frames: 0, stats: { draws: 0, tris: 0, d0: 0 } });

  // --- night sky: city glow at the horizon, broken cloud above, and the hills to the west with their few lights
  scene.fog = new THREE.FogExp2(0x0d1524, 0.0044); { const D = positionWorldDirection, up = D.y, az = atan(D.z, D.x), hill = noise2(vec3(az.mul(2.1), 3.7, 0).xy).mul(0.035).add(noise2(vec3(az.mul(6), 9.1, 0).xy).mul(0.012)).add(0.052).mul(smoothstep(0.2, -0.5, D.x)), sky = mix(vec3(0.05, 0.03, 0.024), vec3(0.004, 0.007, 0.016), smoothstep(-0.02, 0.42, up)).add(vec3(0.03, 0.02, 0.018).mul(smoothstep(0.1, 0.8, noise2(D.xz.div(up.max(0.08)).mul(0.7)))).mul(smoothstep(0.02, 0.2, up))), c = vec3(az.mul(150), up.mul(150), 0).xy, lit = step(0.985, hash(floor(c.x).add(floor(c.y).mul(371)).add(5000))).mul(smoothstep(0.5, 0.1, fract(c).sub(0.5).length())).mul(step(up, hill.mul(0.7))); scene.add(skyMesh(mix(sky, vec3(0.011, 0.012, 0.017).add(vec3(1, 0.62, 0.3).mul(lit).mul(0.6)), smoothstep(hill, hill.sub(0.004), up)))); }
  scene.add(new THREE.HemisphereLight(0x55628a, 0x40301f, 1.55));

  // --- the city, nearest streets first
  const props = await loadProps(), pool = props.pool({ scene, max: LIGHT ? 110 : 170, near: LIGHT ? 26 : 40, far: LIGHT ? 150 : 210 }), refl = makeReflection(scene, camera), streaks = new Streaks(ground.surface.bind(ground)), city = new CityWorld({ scene, map, bin, refl, streaks, colliders, props: pool }); for (const k of pool.kind) k.lods[1].m.layers.set(1); // distant vehicles are left out of the puddles
  await city.first; G.grid = street.bake(city.lights, 8); mark('lights'); const home = spot(hud.place); city.request(home.x, home.z); const env = new HDRLoader().loadAsync('/env/night.hdr'), cars = new Map(), model = (id) => { if (!cars.has(id)) cars.set(id, loadCar(id).then((data) => { const U = { ...streakUniforms(), brake: uniform(2.2) }, c = buildCar(data, U, { main: hud.paint }); const at = carById(id).lights; c.U = U; c.info = carById(id); c.root.visible = false; for (const sd of LIGHT ? [0] : [-1, 1]) { const l = new THREE.SpotLight(id === 'retro' ? 0xffdfb0 : 0xdfeaff, LIGHT ? 400 : 210, 70, LIGHT ? 0.43 : 0.4, 0.75, 1.35); l.position.set(at.x, at.y, sd * at.z); l.target.position.set(24, -1.5, sd * 1.4); c.root.add(l, l.target); } scene.add(c.root); return c; })); return cars.get(id); };
  await city.ready(home.x, home.z, 210, (f) => hud.progress(0.04 + f * 0.36)); mark('streets'); { const e = await env; e.mapping = THREE.EquirectangularReflectionMapping; scene.environment = e; scene.environmentIntensity = 0.35; } city.request(home.x, home.z);
  const sim = new City(ground, colliders, { seed: Math.floor(Math.random() * 1e6) + 1, density: hud.density * (LIGHT ? 0.75 : 1), start: home }), P = sim.player.phys; let player = (G.car = await model(hud.car)); player.root.visible = true; const fx = new Effects(scene), pipe = makePipeline(renderer, scene, camera, sceneScale(innerWidth, innerHeight)), steady = new Steady(STEPS), sharpen = () => pipe.scenePass.setResolutionScale(sceneScale(innerWidth, innerHeight) * steady.steps[steady.at]); { const paint = pipe.rp.render.bind(pipe.rp); pipe.rp.render = () => { if (streaked.value) streaks.draw(renderer, camera); paint(); }; } Object.assign(G, { steady, city, sim, pool, props, refl, streaks, streaked, fx, pipe }); mark('cars');
  addEventListener('resize', () => { fit(); sharpen(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  async function useCar(id) { const c = await model(id); if (hud.car !== id) return; for (const m of cars.values()) (await m).root.visible = false; c.root.visible = true; c.setPaint(hud.paint); wear(c); pose(0); }
  function wear(c) { player = G.car = c; P.k = { ...SPEC, ...c.info.spec }; [sim.body.half, sim.body.wide] = c.info.half; } wear(player); // each car has its own handling and size

  // --- where things stand on the hills
  const slope = { x: 0, z: 0 }, tilt = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), line = { s: 0, x: 0, z: 0 };
  const pose = (dt) => {
    const c = sim.player, k = dt ? Math.min(1, dt * 7) : 1, e = 5, h = ground.height.bind(ground), gx = (h(P.x + e, P.z) - h(P.x - e, P.z)) / (2 * e), gz = (h(P.x, P.z + e) - h(P.x, P.z - e)) / (2 * e), ch = Math.cos(P.h), sh = Math.sin(P.h), U = player.U; slope.x += (gx - slope.x) * k; slope.z += (gz - slope.z) * k; // eased, because the height map has creases
    player.root.position.set(P.x, c.y, P.z); player.root.rotation.set(-Math.atan(slope.z * ch - slope.x * sh), -P.h, Math.atan(slope.x * ch + slope.z * sh), 'YXZ'); player.body.rotation.set(clamp(-P.ay * 0.0065, -0.075, 0.075), 0, clamp(P.ax * 0.0055, -0.05, 0.04)); for (const w of Object.values(player.hubs)) { if (w.front) w.steer.rotation.y = -P.steer; w.spin.rotation.z -= (P.vf / P.k.wheelR) * dt; }
    refl.target.position.set(P.x, c.y - c.lift, P.z); refl.target.quaternion.setFromUnitVectors(Z, tilt.set(-slope.x, 1, -slope.z).normalize());
    const s = ground._near(P.x, P.z); if (s >= 0) { const A = ground.segs, ex = A[s + 2] - A[s], ez = A[s + 3] - A[s + 1], L = Math.hypot(ex, ez) || 1, f = ex * ch + ez * sh < 0 ? -1 : 1, tx = (ex / L) * f, tz = (ez / L) * f; line.s += (P.x - line.x) * tx + (P.z - line.z) * tz; line.x = P.x; line.z = P.z; U.s.value = line.s % 5200; U.lat.value = clamp((P.x - A[s]) * -tz + (P.z - A[s + 1]) * tx, -9, 9); U.tan.value.set(tx, tz); U.right.value.set(-tz, tx); } U.pos.value.copy(player.root.position);
  };
  // the camera never goes into a building, behind a compound wall or under a hill
  const clear = (x, z) => { let ok = ground.surface(x, z) !== 3; if (ok) colliders.query(x, z, 0.4, (nx, nz, d, o) => { if (o.tag === 'building' || o.tag === 'wall') ok = false; }); return ok; }, boom = (dx, dz, D) => { for (let i = 2; i <= 8; i++) if (!clear(P.x + dx * D * (i / 8), P.z + dz * D * (i / 8))) return Math.max(0.3, (i - 1.4) / 8); return 1; };

  // --- screens
  const onAction = (a) => { if (a === 'mute') { audio.muted = !audio.muted; hud.sound(!audio.muted); } if (S.view === 'pause' && a === 'pause') return drive(); if (S.view !== 'drive') return; if (a === 'pause' || (a === 'blur' && !Q.has('hold') && !Q.has('report'))) pause(); if (a === 'camera') S.cam = (S.cam + 1) % 3; if (a === 'reset') { sim.respawn(); S.camH = P.h; fx.clear(); } }, touch = TOUCH ? new Touch(document.getElementById('ui'), onAction) : null, input = new Input(onAction, touch, pad), padMenu = new PadMenu(hud, pad, onAction);
  // the controller is in use from its first press until the screen, the mouse or a key is used
  const usePad = (on) => { pad.used = on; hud.padUsed(on ? (pad.sony ? 'sony' : 'other') : ''); }; for (const n of ['pointerdown', 'keydown']) addEventListener(n, (e) => { if (pad.used && e.isTrusted) usePad(false); }, true);
  const readPad = (dt) => { if (pad.poll()) { usePad(true); if (pad.hits.size) audio.wake(); } if (pad.lost && pad.used) { usePad(false); if (S.view === 'drive') pause(); /* its battery ran out, or it went out of range */ } if (!pad.on) return; if (S.view !== 'drive') padMenu.update(dt, S.view); else if (pad.hit(B.options)) pause(); else if (pad.hit(B.create)) hud.openMap(); else { if (pad.hit(B.triangle)) onAction('camera'); if (pad.hit(B.up)) onAction('reset'); } };
  // phones: fill the screen sideways and keep it awake while driving
  const goFull = () => { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); };
  if (TOUCH) { document.body.classList.add('is-touch'); const away = () => { if (S.view === 'drive' && !Q.has('hold')) pause(); }; document.addEventListener('visibilitychange', () => document.hidden && away()); document.addEventListener('fullscreenchange', () => document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches || away()); }
  function drive() { if (S.view === 'menu') { S.camH = P.h; S.boom = 1; sim.sign.on = -1; } S.view = 'drive'; hud.show('drive'); touch?.show(true); }
  function pause() { S.view = 'pause'; hud.show('pause'); touch?.show(false); audio.update(P, false); }
  function toMenu() { S.view = 'menu'; sim.respawn(); fx.clear(); hud.show('menu'); touch?.show(false); audio.update(P, false); }
  // Go somewhere else: dip to black, wait for its streets if they are still being built, and come back
  let trip = 0; async function travel(id) { const n = ++trip, p = spot(id); S.fade = 0; city.request(p.x, p.z); await new Promise((r) => setTimeout(r, 260)); await city.ready(p.x, p.z, 130); if (n !== trip) return; sim.place(p.x, p.z, p.h); S.camH = p.h; fx.clear(); pose(0); frame(1 / 60); S.fade = 1; }
  Object.assign(G, { drive, pause, toMenu, travel, useCar });

  const look = new THREE.Vector3(), HOLD = { throttle: 0, brake: 0, steer: -0.6, handbrake: 1, nitro: 0 }, fov = (f) => { if (Math.abs(f - camera.fov) > 0.04) { camera.fov = f; camera.updateProjectionMatrix(); } }, bodies = [], moving = [], shapes = [];
  function frame(dt) {
    readPad(dt); const live = S.view !== 'pause', step = live ? dt : 0; if (live) { const inp = S.view === 'drive' ? input.update(dt) : HOLD; if (G.autopilot && S.view === 'drive') Object.assign(inp, G.autopilot(P)); sim.update(dt, inp); signalTime.value = sim.time; } pose(step); player.U.brake.value = S.view === 'drive' && P.vf > 1 && input.state.brake > 0.1 ? 9 : 2.2; pipe.U.fade.value += ((S.fade ?? 1) * (!here.ready && S.view !== 'menu' ? 0.76 : 1) - pipe.U.fade.value) * Math.min(1, dt * 14);
    const y = player.root.position.y; bodies.length = 0; bodies.push({ id: 0, x: P.x, y, z: P.z, h: P.h, l: player.info.half[0] * 2, w: player.info.half[1] * 1.95, phys: P }); for (const t of sim.traffic) if (t.d && Math.hypot(t.x - P.x, t.z - P.z) < 90) bodies.push({ id: t.id + 1, x: t.x, y: t.y, z: t.z, h: t.h, l: t.half * 2.05, w: t.wide * 2 });
    if (S.view === 'drive') for (const e of sim.events) { if (e.type === 'hit') { S.shake = Math.min(1, S.shake + e.v * 0.05); if (pad.used) pad.shake(0.25 + e.v * 0.07, 0.3 + e.v * 0.05, Math.min(420, 120 + e.v * 22)); else if (TOUCH && e.v > 2) navigator.vibrate?.(Math.min(60, e.v * 6)); audio.hit(e.v); if (e.x !== undefined) fx.burst(e.x, y, e.z, e.v); } else if (e.type === 'honk') { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < 60) audio.honk(e.kind, e.v / (1 + d * 0.12)); } else if (e.type === 'road') hud.road(e.name); }
    fx.update(step, bodies, camera); if (S.view === 'drive') { audio.update(P, true); hud.update({ x: P.x, z: P.z, h: P.h, kmh: P.speed * 3.6, rpm: P.rpm, gear: P.vf < -0.5 ? 'R' : P.gear, nitro: P.nitro, boosting: P.boosting, driftAngle: P.speed > 5 ? wrap(Math.atan2(P.vz, P.vx) - P.h) : 0, time: sim.time }); }
    if (S.view === 'drive' && pad.used) { const slip = P.speed > 6 ? Math.abs(wrap(Math.atan2(P.vz, P.vx) - P.h)) : 0; if (P.boosting) pad.shake(0.12, 0.34, 140); else if (slip > 0.2 && slip < 2.2) pad.shake(0.05, Math.min(0.42, 0.1 + slip * 0.4), 140); }
    S.shake = Math.max(0, S.shake - dt * 2.6); if (!G.freeCam) {
      if (S.view === 'menu') { S.menuT += dt; const an = P.h + 0.72 + Math.sin(S.menuT * 0.16) * 0.42, wide = camera.aspect > 1.1 ? 1.5 : 0; camera.position.set(P.x + Math.cos(an) * 6.1, 0, P.z + Math.sin(an) * 6.1); camera.position.y = Math.max(y + 1.05, ground.height(camera.position.x, camera.position.z) + 0.6); look.set(P.x + Math.sin(an) * -wide, y + 0.75, P.z - Math.cos(an) * -wide); camera.lookAt(look); fov(46); }
      else { // it follows the direction of travel, so the nose swings out in a slide
        const back = input.lookBack(), V = input.look(dt, P.speed), dir = P.speed > 5 && P.vf > 0 ? Math.atan2(P.vz, P.vx) : P.h, mixH = P.h + wrap(dir - P.h) * 0.72; S.camH += wrap(mixH - S.camH) * Math.min(1, dt * 7); const b = pipe.U.boost.value, D = [5.5 + P.speed * 0.016 + b * 0.5, 8.2 + P.speed * 0.02, -0.9][S.cam], H = [1.62, 2.7, 1.05][S.cam], h = (S.cam === 2 ? P.h : S.camH) + (back ? Math.PI : 0) + V.yaw, far = 7 - 5.5 * Math.min(1, Math.abs(V.yaw) * 1.2), j = (S.shake * 0.12 + b * 0.012 + Math.max(0, P.speed - 45) * 0.0003) * (calm.matches ? 0 : 1), rx = (Math.random() - 0.5) * j, ry = (Math.random() - 0.5) * j, ch = Math.cos(h), sh = Math.sin(h);
        const want = S.cam === 2 ? 1 : boom(-ch, -sh, D); S.boom = want < S.boom ? want : S.boom + (want - S.boom) * Math.min(1, dt * 3); const d = D * S.boom, x = P.x - ch * d + rx, z = P.z - sh * d; camera.position.set(x, Math.max(y + H + Math.max(0, V.pitch) * 3.2 * S.boom + Math.min(0, V.pitch) * 1.4 + (1 - S.boom) * 0.8, ground.height(x, z) + 0.55 + (S.cam === 2 ? 0 : 0.35)) + ry, z); look.set(P.x + ch * far, y + [0.95, 0.9, 0.85][S.cam] - Math.min(0, V.pitch) * 7 - (S.cam === 2 ? Math.max(0, V.pitch) * 3 : 0) + ry + (S.cam === 2 ? 1 : 0.6) * (slope.x * ch + slope.z * sh) * 7, P.z + sh * far); camera.lookAt(look); camera.rotateZ(clamp(P.r * -0.012, -0.03, 0.03)); fov(60 + P.speed * 0.3 + b * 9);
      }
    }
    camera.updateMatrixWorld(); city.update(camera); for (let i = moving.length = 0; i < sim.traffic.length; i++) { const t = sim.traffic[i]; if (!t.d) continue; const m = (shapes[i] ??= { s: 1 }); m.kind = t.kind; m.x = t.x; m.y = t.y; m.z = t.z; m.h = t.h; m.hue = t.hue; m.pitch = t.pitch; m.roll = t.roll ?? 0; m.brake = t.brake; moving.push(m); } pool.update(camera, moving); refl.target.updateMatrixWorld(); if (streaked.value) { streaks.begin(camera, refl.target, dt, sim.time, scene.fog.density); streaks.vehicle({ x: P.x, y: player.root.position.y, z: P.z, h: P.h }, player.info.half[0] * 0.96, 0.62, player.info.half[1] * 0.9, player.lamps.glow(player.U.brake.value)); for (const t of moving) if ((t.x - P.x) ** 2 + (t.z - P.z) ** 2 < 14000) { const b = props.box[t.kind]; if (b) streaks.vehicle(t, b[3] * 0.94, b[4] * 0.46, b[5] * 0.86, props.lamps(t.kind, t.brake)); } } const on = S.view === 'drive'; pipe.U.speed.value = on ? clamp((P.speed - 14) / 52, 0, 1) : 0; pipe.U.boost.value += ((on && P.boosting ? 1 : 0) - pipe.U.boost.value) * Math.min(1, dt * 6);
  }
  G.frame = frame;
  // --- compile every shader now, including things behind the camera, so nothing stalls mid-drive
  pose(0); frame(1 / 60); mark('compile'); const probe = city.probe(), culled = [], shown = []; scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } }); fx.dark.mesh.visible = fx.glow.mesh.visible = true; for (const k of pool.kind) for (const l of k.lods) if (!l.m.visible) { l.m.visible = true; shown.push(l.m); }
  const from = performance.now(), tick = setInterval(() => hud.progress(0.42 + 0.55 * (1 - Math.exp(-(performance.now() - from) / 9000)), 'Lighting the street'), 200);
  await pipe.scenePass.compileAsync(renderer); mark('mirror'); { const vc = refl.reflector.getVirtualCamera(camera), rt = refl.reflector.getRenderTarget(vc), old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); await renderer.compileAsync(scene, vc); renderer.setRenderTarget(old); } mark('first frame');
  pipe.rp.render(); await drawn(); culled.forEach((o) => (o.frustumCulled = true)); shown.forEach((m) => (m.visible = false)); scene.remove(probe); // look all round once, so first-use costs land here and not in the drive
  G.freeCam = 1; for (let a = 0; a < 4; a++) { camera.position.set(P.x, sim.player.y + 2, P.z); camera.lookAt(P.x + Math.cos(a * 1.571) * 10, sim.player.y + 2.4, P.z + Math.sin(a * 1.571) * 10); frame(0); pipe.rp.render(); await drawn(); } while (await packer.step()); G.freeCam = 0; clearInterval(tick);
  frame(1 / 60); pipe.rp.render(); await drawn(); mark('ready'); hud.ready(); G.ready = true; setupOffline((s) => hud.offline(s)); /* only now, so saving does not slow down loading */ for (const c of CARS) if (c.id !== hud.car) setTimeout(() => model(c.id), 1500);
  G.step = async (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { frame(dt); pipe.rp.render(); await drawn(); } }; if (Q.has('hold')) return;

  // fewer pixels while this device cannot keep up, for instance when it is hot
  let last = performance.now(); const times = []; renderer.setAnimationLoop(() => { const now = performance.now(); if ((LIGHT || TOUCH) && !Q.has('uncapped') && now - last < 10.5) return; /* 120 Hz phones: 60 steady beats 120 that overheats */ const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; packer.step(); /* pictures that arrived late */ frame(dt); const t1 = performance.now(); if (hud.full.hidden) pipe.rp.render(); /* the city map covers the whole screen */ G.frames++; { const i = renderer.info.render, o = G.stats; o.draws = i.drawCalls - o.d0; o.tris = i.triangles; o.d0 = renderer.info.autoReset ? 0 : i.drawCalls; } G.cpu = [t1 - now, performance.now() - t1]; if (!Q.has('scale')) { const on = S.view === 'drive', to = (on && raw < 1 && document.hasFocus() && steady.drove(raw)) || ((!on || P.speed < 0.5) && steady.rest()); if (to === 'stuck') { if (!LIGHT) hud.note(ULTRA ? 'This computer is struggling with Ultra graphics. Full will run smoother.' : 'This device is struggling with Full graphics. Light will run smoother.'); } else if (to) sharpen(); }
    if (Q.has('report') && S.view === 'drive' && times.push(raw * 1000) === 600) report(times.splice(0)); });
  // only when served by tools/phone.mjs: sends frame timings back to the computer that serves the game
  const report = (t) => { const a = t.slice().sort((x, y) => x - y), q = (f) => +a[Math.floor(a.length * f)].toFixed(1); fetch('/report', { method: 'POST', body: JSON.stringify({ at: [Math.round(P.x), Math.round(P.z)], tiles: city.tiles.size, fps: +(1000 / (t.reduce((x, y) => x + y, 0) / t.length)).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: a.at(-1).toFixed(0), scale: pipe.scenePass.getResolutionScale(), pixels: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray(), screen: [innerWidth, innerHeight, devicePixelRatio], light: LIGHT, api: WEBGL ? 'WebGL 2' : 'WebGPU', gpu: GPU, draws: renderer.info.render.drawCalls, tris: renderer.info.render.triangles, cpu: G.cpu.map((v) => +v.toFixed(1)), loadMs: marks.at(-1)[1] }) }).catch(() => {}); };
}
boot().catch((e) => { console.error(e); fail(`Could not start: ${e.message}`); });
