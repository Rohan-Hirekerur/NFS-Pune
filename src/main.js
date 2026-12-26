// Pune, free roam: loads the city, draws it, and connects the player, the traffic and the screens.
import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {
  uniform,
  vec3,
  float,
  mix,
  smoothstep,
  step,
  fract,
  hash,
  floor,
  positionWorldDirection,
  atan,
} from 'three/tsl';
import { TOUCH, WEBGL, LIGHT, ULTRA, STEPS, GPU, pixelRatio, sceneScale, setQuality } from './quality.js';
import { noise2 } from './world/noise.js';
import { StreetLighting } from './render/streetlights.js';
import { BAKED, BakedLight } from './render/light.js';
import { makeReflection } from './render/reflection.js';
import { makePipeline, screenColours } from './render/pipeline.js';
import { Effects } from './render/effects.js';
import { skyMesh } from './render/sky.js';
import { Packer } from './render/pack.js';
import { Steady } from './render/steady.js';
import { Streaks } from './render/streaks.js';
import { Rain } from './render/rain.js';
import { Surround } from './render/surround.js';
import { Cabin, loadCabin } from './vehicle/cabin.js';
import { Colliders } from './world/colliders.js';
import { CityWorld, TOGETHER } from './world/city/world.js';
import { Builder } from './world/city/builder.js';
import { bakeSquares } from './world/city/grid.js';
import { time as signalTime, thin } from './world/city/materials.js';
import { Sight } from './world/city/mood.js';
import { buildGarage, bayCamera, BAY } from './world/garage.js';
import { loadProps } from './world/props.js';
import { Wreck } from './world/wreck.js';
import { loadCar, buildCar } from './vehicle/car.js';
import { Dipper } from './game/signals.js';
import { CARS, carById } from './vehicle/cars.js';
import { enough, simpler } from './vehicle/simpler.js';
import { changeUp } from './vehicle/engine.js';
import { City } from './game/city.js';
import { Town, openNet } from './game/town.js';
import { Around } from './game/around.js';
import { Input } from './game/input.js';
import { Pad, B } from './game/pad.js';
import { Triggers } from './game/trigger.js';
import { Touch } from './game/touch.js';
import { Audio } from './game/audio.js';
import { Hud } from './game/hud.js';
import { StreetMap } from './game/streetmap.js';
import { Atlas } from './game/atlas.js';
import { Title } from './game/title.js';
import { Bay } from './game/bay.js';
import { Setup } from './game/setup.js';
import { Settings } from './game/settings.js';
import { Menus, PadMenu } from './game/menus.js';
import { Idle } from './game/idle.js';
import { Update } from './game/update.js';
import { card } from './game/prompt.js';
import { Choices, CAMERAS, COCKPIT, behind } from './game/choices.js';
import { screenful } from './screen.js';
import { setupOffline } from './offline.js';
import { loadAreas } from './areas.js';
import { baton, reopen } from './keep.js';
const Q = new URLSearchParams(location.search),
  marks = (window.bootMarks = []),
  { startWatch } = window, // src/start.js. Whatever the start waits for goes through its wait()
  mark = (t) => {
    marks.push([t, Math.round(performance.now())]);
    startWatch.step(t);
  };
startWatch.step('game');
let title;
const fail = (t, error = t, kind) => {
  if (title) title.fail(t);
  else document.getElementById('bootmsg').textContent = t;
  startWatch.fail(error, kind);
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  calm = matchMedia('(prefers-reduced-motion: reduce)'),
  get = (u, kind) =>
    startWatch.wait(
      u,
      (async () => {
        const r = await fetch(u);
        if (!r.ok) throw new Error(`${u} is missing`);
        return r[kind]();
      })(),
    );

async function boot() {
  const pad = new Pad(),
    triggers = new Triggers();
  triggers.after = () => pad.again();
  addEventListener('gamepadconnected', () => {});
  pad.poll(); // from the first moment, so that the phone gives the buttons to the game
  if (WEBGL && !document.createElement('canvas').getContext('webgl2'))
    return fail(
      'This browser has no WebGPU or WebGL 2. Please open the game in a current version of Chrome.',
      'no WebGPU or WebGL 2',
      'browser',
    );
  const audio = new Audio();
  title = new Title({ pressed: () => audio.start() });
  const early = setInterval(() => {
    if (pad.poll() && pad.hits.size) title.press();
  }, 60); // a controller can start the game too
  const loaded = await loadAreas(get),
    { areas } = loaded,
    next = baton.take(), // next: what the player was doing before the page had to be loaded again
    builder = new Builder(),
    files = async (a) => {
      const [json, bin, boards] = await Promise.all([
        get(`/${a.map}.json`, 'arrayBuffer'),
        get(`/${a.map}.bin`, 'arrayBuffer'),
        get(`/${a.boards}`, 'json').catch(() => ({ size: [4096, 2048], items: {} })),
      ]);
      return startWatch.wait(`the map of ${a.id}`, builder.open(a, json, bin, boards));
    };
  let { here } = loaded; // the part of the city the car is in
  const colours = screenColours();
  const coming = Promise.all([files(here), get('/areas/net.json', 'json'), get('/areas/net.bin', 'arrayBuffer')]);
  const [{ map, land }, net, lanes] = await coming;
  const ground = new Town(openNet(net, lanes)),
    colliders = new Colliders(),
    scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.25, 520),
    choices = new Choices(here.places),
    S = {
      view: 'menu',
      room: false,
      inside: false,
      cam: choices.view,
      camH: 0,
      shake: 0,
      menuT: 0,
      boom: 1,
      eye: { yaw: 0, pitch: 0 },
      songs: 0, // counts the changes, for the hand on the radio
      way: 1,
    },
    home =
      Q.has('at') || next?.at
        ? Object.fromEntries(['x', 'z', 'h'].map((k, i) => [k, Number((next?.at ?? Q.get('at').split(','))[i] ?? 0)]))
        : choices.spot;

  ground.add(here, map, land);

  // --- the screens. They may only change after everything is loaded, so what they call can be defined further down
  const streets = new StreetMap(areas),
    hud = new Hud({ streets, map: () => menus.go('map') }),
    atlas = new Atlas({
      streets,
      areas,
      here,
      ground,
      at: Object.assign(hud.at, { x: home.x, z: home.z, h: home.h }),
      go: (p) => goTo(p),
    }),
    arrive = (a) => {
      here = a;
      hud.enter(a);
      atlas.settle(a);
      choices.places = a.places;
    };
  streets.open(here, map);
  arrive(here);
  const where = () => {
    const c = here.places.find((q) => Math.hypot(q.x - hud.at.x, q.z - hud.at.z) < 25);
    return c ? { mr: c.mr, en: c.en, chosen: c.id } : atlas.street(hud.at.x, hud.at.z);
  };
  const set = (k, v) => {
      choices.set({ [k]: v });
      if (k === 'full') v ? screenful.enter() : screenful.leave();
      else if (k === 'traffic') G.sim.setDensity(choices.density * (LIGHT ? 0.75 : 1));
      else if (k === 'handling') handle();
      else tune();
      if (k === 'driveMusic' && v) audio.music.sample('drive');
      else if (k === 'menuMusic') audio.music.sample('menu');
      else if (k === 'carVolume' && v) audio.sample(choices.car);
    },
    heard = (v) => (choices.sound ? audio.loud * v * v : 0),
    tune = () => {
      S.cam = choices.view;
      audio.muted = !choices.sound;
      audio.volume(choices.volume, choices.carVolume);
      audio.music.tune({ menu: heard(choices.menuMusic), drive: heard(choices.driveMusic) });
      pad.quiet = !choices.shake;
      triggers.use(choices.triggers);
    };
  let cabin = null; // the inside of the car, with a radio in it
  const tell = (song) => {
    hud.song(song);
    cabin?.play(song);
  };
  audio.music.follow('drive', choices.song, (song, fresh) => {
    if (song.file !== choices.song) choices.set({ song: song.file });
    if (fresh) tell(song);
  });
  tune();
  const settings = new Settings({
    choices,
    set,
    triggers,
    restart: async (level) => {
      baton.pass({ go: 'settings', from: menus.base, at: [hud.at.x, hud.at.z, hud.at.h] });
      await menus.unguard();
      setQuality(level);
    },
  });
  const bay = new Bay({
    choices,
    car: (id) => useCar(id),
    rev: () => audio.show(choices.car),
    paint: () => G.car.setPaint(choices.paint),
    turn: (dx, dy) => {
      S.eye.yaw += dx * 5;
      S.eye.pitch = clamp(S.eye.pitch + dy * 1.6, -0.35, 0.75);
      S.eye.rest = 0;
    },
  });
  const setup = new Setup({
    choices,
    set: (id, v) => {
      choices.tune(id, v);
      handle();
    },
    drive: (mode) => set('handling', mode),
  });
  // when nobody plays, the camera goes round the car
  const idle = new Idle({
    where,
    open: (x, z, high) => vacant(x, z, high),
    sight: (x, z) => clear(x, z, ['building', 'wall', 'tree', 'car']),
    changed: (state) => {
      screenful.awake(state !== 'still'); // a phone that nobody touches may go to sleep then
      if (state) return;
      S.camH = G.sim.player.phys.h;
      S.boom = 1;
    },
  });
  idle.listen();
  document.getElementById('ui').append(idle.el);
  const update = new Update({ on: () => choices.updates, changed: () => offer?.() });
  let offer = null; // draws the card of a newer version
  const menus = new Menus(document.getElementById('ui'), {
    choices,
    hud,
    title,
    atlas,
    garage: bay,
    setup,
    settings,
    where,
    world: (view, room) => {
      world(view, room);
      update.at(menus.top);
    },
    sound: (k) => audio.tick(k),
    quit: (on) => quit(on),
  });
  offer = card(update, menus);
  // Leaving the game: silent, out of full screen, and the window closes where the browser lets a page do that. Where it does not, the goodbye stays, and nothing is drawn behind it
  function quit(on) {
    audio.leave(on);
    screenful.awake(!on);
    if (!on) {
      if (choices.full && !TOUCH) screenful.enter(); // on a phone every button does that
      return;
    }
    screenful.leave();
    setTimeout(() => menus.top === 'bye' && window.close(), 1600); // long enough to read it
  }
  mark('menu');
  title.progress(0.02, 'Laying the roads');
  await new Promise((r) => setTimeout(r, 30));
  const renderer = new THREE.WebGPURenderer({
      canvas: document.getElementById('view'),
      antialias: false,
      powerPreference: 'high-performance',
      forceWebGL: WEBGL,
      trackTimestamp: Q.has('perf'),
    }),
    street = (renderer.lighting = new StreetLighting()),
    fit = () => {
      renderer.setPixelRatio(pixelRatio(innerWidth, innerHeight));
      renderer.setSize(
        innerWidth,
        innerHeight,
        false,
      ); /* the stylesheet stretches the canvas, so no gap shows while a phone hides its browser bar */
    };
  fit();
  {
    // without it the game would go on to its menu over a black city
    const lost = renderer.onDeviceLost;
    renderer.onDeviceLost = (i) => {
      lost.call(renderer, i);
      if (!title.loaded)
        fail(`Could not start: the graphics chip stopped: ${i.message}`, `the graphics chip stopped: ${i.message}`);
    };
    const compile = renderer.compileAsync;
    renderer.compileAsync = (scene, camera, target = null) =>
      compile.call(renderer, scene, camera, target, () => startWatch.alive());
  }
  if (BAKED) street.baked = new BakedLight(renderer);
  await startWatch.wait('the graphics chip', renderer.init());
  const drawn = async () => {
    if (WEBGL) {
      renderer.backend.gl.finish();
      await new Promise((r) => setTimeout(r));
    } else await startWatch.wait('the picture', renderer.backend.device.queue.onSubmittedWorkDone());
  }; // resolves once the GPU has caught up
  const packer = new Packer(renderer);
  const G = (window.G = {
    renderer,
    packer,
    scene,
    camera,
    get map() {
      return city.parts.get(here.id).map;
    },
    ground,
    colliders,
    S,
    THREE,
    hud,
    menus,
    choices,
    audio,
    frames: 0,
    stats: { draws: 0, tris: 0, d0: 0 },
  });

  // --- night sky: city glow at the horizon, broken cloud above, and the hills to the west with their few lights
  scene.fog = new THREE.FogExp2(0x0d1524, 0.0044);
  {
    const D = positionWorldDirection,
      up = D.y,
      az = atan(D.z, D.x),
      hill = noise2(vec3(az.mul(2.1), 3.7, 0).xy)
        .mul(0.035)
        .add(noise2(vec3(az.mul(6), 9.1, 0).xy).mul(0.012))
        .add(0.052)
        .mul(smoothstep(0.2, -0.5, D.x)),
      sky = mix(vec3(0.05, 0.03, 0.024), vec3(0.004, 0.007, 0.016), smoothstep(-0.02, 0.42, up)).add(
        vec3(0.03, 0.02, 0.018)
          .mul(smoothstep(0.1, 0.8, noise2(D.xz.div(up.max(0.08)).mul(0.7))))
          .mul(smoothstep(0.02, 0.2, up)),
      ),
      c = vec3(az.mul(150), up.mul(150), 0).xy,
      lit = step(0.985, hash(floor(c.x).add(floor(c.y).mul(371)).add(5000)))
        .mul(smoothstep(0.5, 0.1, fract(c).sub(0.5).length()))
        .mul(step(up, hill.mul(0.7)));
    scene.add(
      skyMesh(
        mix(
          sky,
          vec3(0.011, 0.012, 0.017).add(vec3(1, 0.62, 0.3).mul(lit).mul(0.6)),
          smoothstep(hill, hill.sub(0.004), up),
        ),
      ),
    );
  }
  scene.add(new THREE.HemisphereLight(0x55628a, 0x40301f, 1.55));

  // --- the city, nearest streets first
  const props = await startWatch.wait('/props/', loadProps()),
    pool = props.pool({ scene, max: LIGHT ? 110 : 170, near: LIGHT ? 26 : 40, far: LIGHT ? 150 : 210 }),
    refl = makeReflection(scene, camera),
    // for the lights, which may shine across a flyover while the car is on it
    seen = (x, z) => ground.surface(x, z, G.sim?.player.y),
    streaks = new Streaks(seen),
    pond = new Streaks(seen, { of: streaks, long: 2.4 }), // the same lights in the river, whose water lies deeper than the road
    river = new THREE.Object3D(),
    surround = new Surround(seen, LIGHT ? { size: 64, most: 60, near: false } : { size: 96, most: 120 }),
    inner = (cabin = new Cabin(surround)),
    city = new CityWorld({ scene, builder, refl, streaks, pond, surround, lamps: street, colliders, props: pool });
  river.rotation.x = -Math.PI / 2; // like the mirror, it looks up
  city.add(here, map);
  for (const k of pool.kind) k.lods[1].m.layers.set(1); // distant vehicles are left out of the puddles
  const shop = { x: (map.box.x0 + map.box.x1) / 2, y: 0, z: Math.max(...areas.map((a) => a.box.z1)) + 600 },
    room = buildGarage(map.boards, shop),
    roomLamps = bakeSquares(room.lights);
  city.stand('garage', room, room.x, room.z, room.size); // the garage, beyond the edge of the city
  city.request(home.x, home.z);
  const env = startWatch.wait('/env/night.hdr', new HDRLoader().loadAsync('/env/night.hdr')),
    HALO = LIGHT ? 400 : 210, // how strong a beam of headlamps is
    // dipped, and full beam: how far it reaches, how high it points 24 m ahead, and half its width. Full beam is wide as well: the car itself hides from the player whatever is straight ahead, so what shows it are the walls, trees and people on both sides
    BEAM = { far: 70, aim: -1.5, wide: LIGHT ? 0.43 : 0.4 },
    FULL = { far: 170, aim: 0.7, wide: LIGHT ? 0.55 : 0.52 },
    cars = new Map(),
    built = [],
    model = (id) => {
      if (!cars.has(id))
        cars.set(
          id,
          Promise.all([
            startWatch.wait(`/car/${id}.glb`, loadCar(id)),
            startWatch.wait(`/car/${id}_cabin.bin`, loadCabin(id)),
          ]).then(([data, inside]) => {
            inner.add(id, inside);
            const U = { brake: uniform(2.2) },
              c = buildCar(data, U, surround, { main: choices.paintOf(id) }, inside.rig);
            const { lights: at, lamp } = carById(id);
            c.U = U;
            c.info = carById(id);
            c.root.visible = false;
            c.beams = [];
            for (const sd of LIGHT ? [0] : [-1, 1]) {
              const l = new THREE.SpotLight(lamp.beam, HALO * lamp.power, BEAM.far, BEAM.wide, 0.75, 1.35);
              l.position.set(at.x, at.y, sd * at.z);
              l.target.position.set(24, BEAM.aim, sd * 1.4);
              l.visible = false;
              c.beams.push(l);
              c.root.add(l, l.target);
            }
            scene.add(c.root);
            built.push(c);
            simpler(c).catch((e) => console.warn(e)); // without it the car is drawn in full
            return c;
          }),
        );
      return cars.get(id);
    };
  {
    let far = 0;
    const more = (f) => {
      title.progress(0.04 + f * 0.36);
      if (f > far) startWatch.alive();
      far = Math.max(far, f);
    };
    await startWatch.wait('the streets', city.ready(home.x, home.z, 210, more));
    await startWatch.wait('/tex/ boards', city.parts.get(here.id).painted);
    await startWatch.wait('/tex/tree_shapes.bin', city.trees.there);
  }
  mark('streets');
  {
    const e = await env;
    e.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = e;
    scene.environmentIntensity = 0.35;
  }
  const sim = new City(ground, colliders, {
      seed: Math.floor(Math.random() * 1e6) + 1,
      density: choices.density * (LIGHT ? 0.75 : 1),
      start: home,
    }),
    P = sim.player.phys;
  let player = (G.car = await model(choices.car));
  const fx = new Effects(scene),
    wreck = new Wreck({ scene, city, colliders, ground, box: props.box }), // what lies about after a crash
    pipe = makePipeline(
      renderer,
      scene,
      camera,
      await startWatch.wait('the colours', colours),
      sceneScale(innerWidth, innerHeight),
    ),
    drizzle = new Rain({ scene, camera, lamps: street, ground }),
    steady = new Steady(STEPS),
    sharpen = () => pipe.scenePass.setResolutionScale(sceneScale(innerWidth, innerHeight) * steady.steps[steady.at]);
  {
    const paint = pipe.rp.render.bind(pipe.rp);
    pipe.rp.render = () => {
      streaks.draw(renderer, camera);
      if (river.visible) pond.draw(renderer, camera);
      paint();
    };
  }
  Object.assign(G, { thin, steady, cabin, city, sim, wreck, pool, props, refl, streaks, surround, fx, pipe, drizzle });
  mark('cars');
  addEventListener('resize', () => {
    fit();
    sharpen();
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  const rest = (ms) => new Promise((r) => setTimeout(r, ms)),
    first = async () => {
      frame(0);
      pipe.rp.render();
      await drawn();
    }; // whatever is seen for the first time is prepared while the picture is dark
  async function useCar(id) {
    const c = await model(id),
      dark = S.room;
    if (choices.car !== id || c === player) return;
    if (dark) {
      S.fade = 0;
      await rest(150);
      if (choices.car !== id) return;
    }
    c.setPaint(choices.paint);
    wear(c);
    dress();
    pose(0);
    if (dark) {
      await first();
      S.fade = 1;
    }
  }
  // In the garage all cars stand there, on the street only the chosen one. Only its headlamps are lights: another number of lights would mean preparing every material again.
  function dress() {
    const rest = CARS.filter((c) => c !== player.info); // each of the others keeps its place at the back
    for (const c of built) {
      const on = c === player;
      c.root.visible = on || S.room;
      for (const l of c.beams) l.visible = on;
      shine(c, 0);
      if (S.room) park(c, on ? BAY.car : BAY.others[rest.indexOf(c.info)]);
    }
  }
  // k: 0 dipped, 1 full beam. The same lights shine farther, higher and stronger: one light more would mean preparing every material again
  function shine(c, k) {
    const { lamp } = c.info,
      mix = (what) => BEAM[what] + (FULL[what] - BEAM[what]) * k;
    c.full = k;
    for (const l of c.beams) {
      l.intensity = HALO * lamp.power * (S.room ? 0.07 : 1 + (lamp.full - 1) * k);
      l.distance = mix('far');
      l.angle = mix('wide');
      l.target.position.y = mix('aim');
    }
    c.lamps.head(1 + 0.9 * k);
  }
  // The horn and the headlamps, as the player's thumb wants them
  function signals(dt) {
    const drives = S.view === 'drive',
      { info } = player,
      { horn, dip } = input.state,
      { times = 1, force = 1 } = info.dip ?? {};
    audio.horn(drives && horn > 0, info.id);
    if (drives && horn > 0 && !S.horn) sim.signal(false, force);
    S.horn = drives && horn > 0;
    if (S.view === 'menu') dipper.off();
    const full = drives ? dipper.update(dt, dip > 0, times) : dipper.on;
    if (drives && dipper.began) sim.signal(true, force);
    if (drives && dipper.turned) {
      if (pad.used) pad.shake(0, 0.35, 45);
      else if (TOUCH && choices.shake) navigator.vibrate?.(14);
    }
    touch?.beam(dipper.on);
    const want = full && !S.room ? 1 : 0;
    if (player.full !== want) {
      const k = player.full + (want - player.full) * (1 - Math.exp(-dt * info.lamp.quick));
      shine(player, Math.abs(k - want) < 0.02 ? want : k);
    }
  }
  function park(c, b) {
    c.root.position.set(shop.x + b.x, shop.y, shop.z + b.z);
    c.root.rotation.set(0, -b.h, 0, 'YXZ');
    c.body.rotation.set(0, 0, 0);
    for (const w of Object.values(c.hubs)) if (w.front) w.steer.rotation.y = 0.3;
  }
  // Into the garage and out again, through the dark
  let door = 0;
  async function enter(inside) {
    const n = ++door;
    S.fade = 0;
    audio.hush();
    await rest(190);
    if (n !== door) return;
    S.room = inside;
    city.indoors(inside ? roomLamps : null);
    if (inside) Object.assign(S.eye, { yaw: 0.66, pitch: 0.12, y: 0.66, p: 0.12, rest: 0 });
    dress();
    pose(0);
    await first();
    if (n !== door) return;
    S.fade = 1;
    if (inside) audio.show(player.info.id);
  }
  // How the car drives: the player's choice, which counts in free roam. A race brings its own way of driving,
  // and of this setting only the gearbox comes along: both kinds may race.
  function handle() {
    P.setup(player.info.spec, { mode: choices.handling, tune: choices.setup });
    hud.engine(P.k.redline);
  }
  function wear(c) {
    player = G.car = c;
    inner.fit(c.info.id, c);
    handle();
    [sim.body.half, sim.body.wide] = c.info.half;
    if (S.room) audio.show(c.info.id);
    else audio.voice(c.info.id);
  }
  wear(player);
  dress(); // each car has its own handling and size

  // --- where things stand on the hills
  const slope = { x: 0, z: 0 },
    tilt = new THREE.Vector3(),
    Z = new THREE.Vector3(0, 0, 1);
  const pose = (dt) => {
    if (S.room) {
      park(player, BAY.car);
      refl.target.position.set(shop.x, shop.y, shop.z);
      refl.target.quaternion.setFromUnitVectors(Z, tilt.set(0, 1, 0));
      return;
    }
    const c = sim.player,
      k = dt ? Math.min(1, dt * 7) : 1,
      { gx, gz } = ground.slope(P.x, P.z, c.y, 5),
      ch = Math.cos(P.h),
      sh = Math.sin(P.h);
    slope.x += (gx - slope.x) * k;
    slope.z += (gz - slope.z) * k; // eased, because the height map has creases
    player.root.position.set(P.x, c.y, P.z);
    player.root.rotation.set(
      -Math.atan(slope.z * ch - slope.x * sh) + c.bank,
      -P.h,
      Math.atan(slope.x * ch + slope.z * sh) + c.tip,
      'YXZ',
    );
    player.body.rotation.set(P.sway.roll, 0, P.sway.pitch);
    for (const w of Object.values(player.hubs)) {
      if (w.front) w.steer.rotation.y = -P.steer;
      w.spin.rotation.z -= (P.turns[w.front ? 0 : 1] / P.k.wheelR) * dt;
    }
    refl.target.position.set(P.x, c.y - c.lift, P.z);
    refl.target.quaternion.setFromUnitVectors(Z, tilt.set(-slope.x, 1, -slope.z).normalize());
  };
  // the camera never goes into a building, behind a compound wall or under a hill
  const clear = (x, z, solid = ['building', 'wall']) => {
      let ok = ground.surface(x, z, sim.player.y) !== 3;
      const wall = (nx, nz, d, o) => {
        if (solid.includes(o.tag)) ok = false;
      };
      if (ok) colliders.query(x, z, 0.4, wall, sim.world.up);
      return ok;
    },
    // for the camera when nobody plays: not in a wall, a post, a parked or passing vehicle, nor up in a crown
    vacant = (x, z, high) => {
      let ok = ground.surface(x, z, sim.player.y) !== 3;
      if (ok) colliders.query(x, z, 0.45, () => (ok = false), sim.world.up);
      if (ok)
        for (const t of sim.traffic) {
          if (!t.d || Math.abs(t.x - x) + Math.abs(t.z - z) > 14) continue;
          const c = Math.cos(t.h),
            s = Math.sin(t.h),
            dx = x - t.x,
            dz = z - t.z;
          if (Math.abs(dx * c + dz * s) < t.half + 0.5 && Math.abs(dz * c - dx * s) < t.wide + 0.4) ok = false;
        }
      return ok && !(high && (sim.world.up || city.trees.near(x, z, 6.5) || ground.deck(x, z, sim.player.y + 6)));
    },
    boom = (dx, dz, D) => {
      for (let i = 2; i <= 8; i++)
        if (!clear(P.x + dx * D * (i / 8), P.z + dz * D * (i / 8))) return Math.max(0.3, (i - 1.4) / 8);
      return 1;
    };

  // --- from screen to screen
  const onAction = (a) => {
      if (a === 'mute') {
        set('sound', !choices.sound);
        if (menus.top === 'settings') settings.fill();
        return;
      }
      if (S.view !== 'drive') return;
      if (a === 'pause' || (a === 'blur' && !Q.has('hold') && !Q.has('report'))) menus.start('pause');
      if (a === 'up' || a === 'down') input.change(a === 'up' ? 1 : -1);
      if (a === 'next' || a === 'before') {
        S.songs++;
        S.way = a === 'next' ? 1 : -1;
        tell(
          choices.sound && choices.driveMusic
            ? audio.music.skip('drive', a === 'next' ? 1 : -1)
            : { mr: 'संगीत बंद आहे', en: 'Music is off, see Settings' },
        );
      }
      if (a === 'camera') set('camera', CAMERAS[(choices.view + 1) % CAMERAS.length][0]);
      if (a === 'reset') {
        sim.respawn();
        S.camH = P.h;
        fx.clear();
      }
    },
    touch = TOUCH ? new Touch(document.getElementById('ui'), onAction) : null,
    input = new Input(onAction, touch, pad),
    padMenu = new PadMenu(menus, pad),
    dipper = new Dipper();
  // the controller is in use from its first press until the screen, the mouse or a key is used
  const usePad = (on) => {
    pad.used = on;
    menus.padUsed(on ? (pad.sony ? 'sony' : 'other') : '');
  };
  for (const n of ['pointerdown', 'keydown'])
    addEventListener(
      n,
      (e) => {
        if (pad.used && e.isTrusted) usePad(false);
      },
      true,
    );
  for (const n of ['pointerup', 'keydown']) addEventListener(n, () => audio.start()); // sound may only begin inside a tap or a key press
  let ended = false; // the shots, by a button that has not been let go yet
  const readPad = (dt) => {
    if (pad.poll()) {
      usePad(true);
      if (pad.hits.size) audio.wake();
      ended = idle.touch() || ended;
    }
    if (ended) {
      ended = pad.on && (pad.was.some(Boolean) || Math.hypot(pad.axis(0), pad.axis(1)) > 0.4);
      pad.spend();
      pad.hits.clear();
      if (pad.on) return;
    }
    if (pad.lost && pad.used) {
      usePad(false);
      if (S.view === 'drive') menus.start('pause'); /* its battery ran out, or it went out of range */
    }
    if (!pad.on) return;
    if (S.view !== 'drive') padMenu.update(dt);
    else if (pad.hit(B.options)) menus.start('pause');
    else if (pad.hit(B.create)) menus.go('map');
    else if (pad.hit(B.touch)) menus.go('setup');
    else {
      if (pad.hit(B.triangle)) onAction('camera');
      if (pad.hit(B.left)) onAction('before');
      if (pad.hit(B.right)) onAction('next');
    }
  };
  // Leaving full screen or the game stops the car. Holding Escape does it on a computer, a swipe on a phone.
  {
    const away = () => {
      if (S.view === 'drive' && !Q.has('hold')) menus.start('pause');
    };
    if (TOUCH) document.addEventListener('visibilitychange', () => document.hidden && away());
    document.addEventListener('visibilitychange', () => audio.hide(document.hidden));
    document.addEventListener('fullscreenchange', () => {
      if (menus.top === 'settings' && settings.at === 'display') settings.fill();
      if (!screenful.on) away();
    });
  }
  // view: 'menu' (the city goes on, the camera circles the car), 'drive', or 'pause' (everything stands still). room: the garage is open
  function world(view, room) {
    const was = S.view;
    idle.stop();
    if (room !== S.inside) {
      S.inside = room;
      enter(room);
    }
    if (was === view) return;
    S.view = view;
    audio.music.screen(view);
    touch?.show(view === 'drive');
    if (view === 'drive') {
      if (was === 'menu') {
        S.camH = P.h;
        S.boom = 1;
        sim.sign.on = null;
      }
      return;
    }
    audio.update(P, false);
    if (view === 'menu') {
      sim.respawn();
      fx.clear();
    }
  }
  const drive = () => menus.start('drive'),
    pause = () => menus.start('pause'),
    toMenu = () => menus.start('home');
  // The next picture in which the city has nothing to put up, or the fourth from now
  const raf = () => new Promise((r) => (Q.has('hold') ? setTimeout(r) : requestAnimationFrame(r))),
    picture = async () => {
      for (let i = 0; i < 4; i++) {
        await raf();
        if (!city.busy) return;
      }
    },
    // the boards of a part of the city, a strip for each picture. In the dark it may be quicker
    strips = (url, t) => {
      let n = 0;
      return packer.strips(url, t, () => (S.fade === 0 && ++n % 4 ? undefined : picture()));
    },
    around = new Around({
      areas,
      most: TOGETHER,
      load: files,
      // one step for each picture, because the player may be driving
      put: async (a, { map, land }) => {
        for (const step of [
          () => ground.add(a, map, land),
          () => city.add(a, map, strips),
          () => streets.open(a, map),
          () => hud.paint(),
        ]) {
          step();
          await picture();
        }
      },
      take: (a) => {
        city.close(a.id);
        ground.remove(a.id);
        streets.close(a);
      },
    });
  around.on.push(here);
  const DUSK = 0.9, // how bright a first draft is
    sight = new Sight(),
    under = {}; // the road under the car, or the last one it was on
  S.dusk = here.ready ? 1 : DUSK;
  // Go somewhere else: dip to black, wait for its streets if they are still being built, and come back. to: a place, or its id. area: the part of the city it is in.
  // One that is not loaded yet is opened first, and those that are far from it are closed.
  let trip = 0;
  async function travel(to, dip = 260, area = here) {
    const n = ++trip;
    let p = typeof to === 'string' ? area.places.find((q) => q.id === to) : to;
    S.fade = 0;
    S.away = true;
    around.at = { here: area, x: p.x, z: p.z };
    const reach = async () => {
      await around.open(area);
      if (n !== trip) return;
      // without a network, or when it takes too long, the drive begins without them
      const beside = around.seen(area, p.x, p.z).map((a) => around.open(a).catch((e) => console.warn(e.message)));
      await Promise.race([Promise.all(beside), rest(4000)]);
      if (n !== trip) return;
      await city.ready(p.x, p.z, 210);
      await city.parts.get(area.id).painted;
    };
    try {
      await Promise.all([reach(), rest(dip)]);
    } finally {
      if (n === trip) S.away = false;
    }
    if (n !== trip) return;
    if (area !== here) arrive(area);
    // a spot of the player's own was picked without the ground of its part: now that it is there, put the car right
    if (p.id === 'street') p = { ...p, ...ground.nearestRoadPoint(p.x, p.z, p.h) };
    ground.road(p.x, p.z, under);
    S.dusk = sight.jump(under.imp, here.ready ? 1 : DUSK);
    wreck.clear();
    sim.place(p.x, p.z, p.h);
    around.tidy();
    city.free();
    S.camH = p.h;
    fx.clear();
    pose(0);
    frame(1 / 60);
    S.fade = 1;
  }
  // From the city map, to any part of the city
  async function goTo(p) {
    menus.busy = true;
    S.fade = pipe.U.fade.value = 0;
    try {
      await travel(p, 0, p.area);
      choices.set({ area: p.area.id, ...(p.own && { place: p.own }) });
    } catch (e) {
      console.error(e);
      S.fade = 1;
      menus.busy = false;
      return atlas.lost(p); // no network, and that part has never been here before
    }
    menus.busy = false;
    menus.start('drive');
  }
  Object.assign(G, { drive, pause, toMenu, travel, useCar, around, idle });

  // swing: how much of the way it looks where the car goes and not where it points. pull: falls back under power, and closes up under braking
  const VIEW = {
    arcade: { swing: 0.76, turn: 7, fov: 0.3, boost: 9, blur: 1, pull: 0.055 },
    real: { swing: 0.5, turn: 8.5, fov: 0.17, boost: 5, blur: 0.6, pull: 0.035 },
  };
  const covered = ['map', 'title', 'bye'], // screens that hide the city, so it is not drawn
    look = new THREE.Vector3(),
    HOLD = { throttle: 0, brake: 0, steer: -0.6, handbrake: 1, nitro: 0 },
    fov = (f) => {
      if (Math.abs(f - camera.fov) > 0.04) {
        camera.fov = f;
        camera.updateProjectionMatrix();
      }
    },
    bodies = [],
    moving = [],
    shapes = [];
  // Which parts of the city are open, and in which one the car is. A first draft and small streets are a little darker, which comes and goes slowly
  let seconds = 0,
    over = 0;
  function roam(dt) {
    ground.road(P.x, P.z, under, sim.player.y);
    S.dusk = sight.step(S.dusk, under.imp, here.ready ? 1 : DUSK, P.x, P.z, dt);
    const { area } = ground.part(P.x, P.z);
    over = area === here ? 0 : over + dt;
    if (over > 0.5) {
      arrive(area);
      choices.set({ area: area.id });
    }
    if ((seconds += dt) < 0.3) return;
    around.update(here, P.x, P.z, seconds);
    seconds = 0;
  }
  // Where something is heard from
  function whence(e) {
    const far = Math.hypot(e.x - P.x, e.z - P.z);
    return { far, side: Math.sin(Math.atan2(e.z - P.z, e.x - P.x) - P.h) * Math.min(1, far / 6) };
  }
  // A hit is felt by how much speed it cost: in the picture, in the hands, and by a low thump. The view goes on for a moment while the car already slows down
  function felt({ force, nx = 0, nz = 0 }) {
    const k = 1 - Math.exp(-force / 6);
    S.shake = Math.min(1, S.shake + 0.04 + k * 0.7);
    if (pad.used) pad.shake(0.2 + k * 0.8, 0.3 + k * 0.6, 110 + k * 320);
    else if (TOUCH && choices.shake) navigator.vibrate?.(10 + k * 50);
    audio.hit(force);
    jolt.vx -= nx * Math.min(force, 12);
    jolt.vz -= nz * Math.min(force, 12);
  }
  const jolt = { x: 0, z: 0, vx: 0, vz: 0 };
  function settle(dt) {
    const t = Math.min(dt, 1 / 30);
    for (const [q, v] of [['x', 'vx'], ['z', 'vz']]) {
      jolt[v] += (-170 * jolt[q] - 18 * jolt[v]) * t;
      jolt[q] = clamp(jolt[q] + jolt[v] * t, -0.45, 0.45);
    } // prettier-ignore
  }
  // Nobody plays: the car stands, or the main menu is open, and no key, thumb or button is held
  const PEDALS = ['throttle', 'brake', 'steer', 'handbrake', 'drift', 'nitro', 'horn', 'dip'],
    lonely = () =>
      G.ready &&
      !S.away &&
      !menus.busy &&
      !G.autopilot &&
      ((S.view === 'drive' && P.speed < 0.6 && !PEDALS.some((k) => Math.abs(input.state[k]) > 0.05)) ||
        (menus.top === 'home' && !S.room)),
    stance = { wheel: [1.3, 0.35, 0.8] },
    posed = () => {
      const { L, W, H } = player.size,
        w = player.hubs.WheelFrontR.p;
      stance.wheel[0] = w.x;
      stance.wheel[1] = w.y;
      stance.wheel[2] = w.z;
      return Object.assign(stance, { L, W, H, x: P.x, z: P.z, h: P.h });
    };
  // From the driver's seat: fixed to the body of the car, but the head has a will of its own. It leans out of the bend and nods under braking, takes up part of what the springs do,
  // and looks where the car goes. V: where the player looks. back: over the shoulder
  const COCKPIT_FOV = 61,
    head = { x: 0, y: 0, z: 0, roll: 0, yaw: 0, pitch: 0, glance: 0, turn: 0 },
    seat = new THREE.Vector3(),
    gaze = new THREE.Quaternion(),
    facing = new THREE.Euler(0, 0, 0, 'YXZ'),
    ahead = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2); // the car looks along x, a camera along -z
  function sit(dt, V, back) {
    const free = choices.head && !calm.matches ? 1 : 0,
      ease = (k, v, quick) => (head[k] += (v - head[k]) * (1 - Math.exp(-dt * quick))),
      fast = clamp((P.speed - 4) / 8, 0, 1),
      slide = P.vf > 3 ? wrap(Math.atan2(P.vz, P.vx) - P.h) : 0,
      hand = inner.car.driver.hands.L.at,
      j = free * (S.shake * 0.035 + Math.max(0, P.speed - 30) * 0.00004 + (P.boosting ? 0.0012 : 0));
    ease('z', clamp(-P.ay * 0.0042, -0.045, 0.045) * free, 5);
    ease('x', clamp(-P.ax * 0.005, -0.035, 0.05) * free, 5);
    ease('y', -Math.abs(head.z) * 0.15, 8);
    ease('roll', clamp(P.ay * 0.0042, -0.045, 0.045) * free, 4);
    ease('pitch', clamp(P.ax * 0.0035, -0.035, 0.02) * free, 5);
    ease('yaw', (clamp(slide * 0.7, -0.5, 0.5) * fast + clamp(P.steer * 0.35, -0.16, 0.16)) * (free ? 1 : 0.6), 5);
    ease('glance', hand === 'gear' || hand === 'brake' ? 1 : hand === 'next' || hand === 'before' ? 0.8 : 0, 7);
    ease('turn', back ? 1 : 0, 12);
    const [ex, ey, ez] = inner.eye,
      yaw = head.yaw + V.yaw - head.glance * 0.07 * free - head.turn * 2.75, // over the left shoulder, because the driver sits on the right
      aside = Math.sin(Math.min(Math.abs(yaw), Math.PI) * 0.5);
    seat.set(
      ex + head.x + jolt.x * 0.08 * free + aside * 0.06 + (Math.random() - 0.5) * j,
      ey + head.y + (Math.random() - 0.5) * j,
      ez + head.z - head.turn * 0.24 + jolt.z * 0.08 * free,
    );
    player.root.updateMatrixWorld(true);
    camera.position.copy(seat).applyMatrix4(player.body.matrixWorld);
    // down on the dashboard a little, up to the player from there
    facing.set(-0.145 + head.pitch - V.pitch * 0.9 - head.glance * 0.075 * free, -yaw, -head.roll);
    player.body.getWorldQuaternion(camera.quaternion);
    // half of what the springs do stays in the car
    gaze.setFromAxisAngle(Z, -P.sway.pitch * 0.5 * free);
    camera.quaternion.multiply(gaze).multiply(ahead).multiply(gaze.setFromEuler(facing));
  }
  const drives = {};
  // The driver's hands and the dashboard follow what the car does
  function inside(dt, on) {
    inner.root.visible = on;
    for (const m of player.aside) m.visible = !on;
    player.calm.value = on ? 1 : 0;
    document.body.classList.toggle('cockpit', on);
    audio.inside(on);
    if (!on) return;
    const { state } = input;
    Object.assign(drives, {
      steer: P.steer,
      kmh: P.speed * 3.6,
      rpm: P.rpm,
      gear: S.rev ? 'R' : P.gear,
      manual: P.manual,
      nitro: P.nitro,
      boosting: P.boosting,
      horn: S.horn,
      dip: S.view === 'drive' && state.dip > 0,
      full: dipper.on,
      handbrake: state.handbrake > 0.3,
      songs: S.songs,
      way: S.way,
      ax: P.ax,
      ay: P.ay,
      aid: choices.handling === 'real' ? P.aid : null,
      up: changeUp(P),
      time: sim.time,
    });
    seat.copy(camera.position).applyMatrix4(undo.copy(player.body.matrixWorld).invert());
    inner.update(dt, drives, player.body, seat, sim.traffic, sim.time);
  }
  const undo = new THREE.Matrix4();
  function frame(dt) {
    readPad(dt);
    if (S.view !== 'drive') audio.parade();
    const live = S.view !== 'pause' && !S.room,
      step = live ? dt : 0;
    if (live) {
      const inp = S.view === 'drive' ? input.update(dt, P.manual) : HOLD;
      if (G.autopilot && S.view === 'drive') Object.assign(inp, G.autopilot(P));
      sim.update(dt, inp);
      signalTime.value = sim.time;
    }
    if (!S.room) wreck.update(step, sim.events, P, sim.player.y, sim.traffic, camera);
    signals(dt);
    pose(step);
    if (G.ready && !S.away) roam(dt);
    hud.at.x = P.x;
    hud.at.z = P.z;
    hud.at.h = P.h;
    player.U.brake.value = S.view === 'drive' && P.vf > 1 && input.state.brake > 0.1 ? 9 : 2.2;
    const shot = Q.has('hold') && !idle.on ? null : idle.update(dt, lonely(), posed());
    pipe.U.fade.value +=
      ((S.fade ?? 1) * (S.view === 'menu' || S.room ? 1 : S.dusk) * (shot?.light ?? 1) - pipe.U.fade.value) *
      Math.min(1, dt * 14);
    const y = player.root.position.y;
    bodies.length = 0;
    for (const c of built)
      if (c.root.visible)
        bodies.push({
          id: c === player ? 0 : -1,
          x: c.root.position.x,
          y: c.root.position.y,
          z: c.root.position.z,
          h: -c.root.rotation.y,
          l: c.info.half[0] * 2,
          w: c.info.half[1] * 1.95,
          phys: S.room ? undefined : P,
        });
    if (!S.room)
      for (const t of sim.traffic)
        if (t.d && Math.hypot(t.x - P.x, t.z - P.z) < 90)
          bodies.push({ id: t.id + 1, x: t.x, y: t.y, z: t.z, h: t.h, l: t.half * 2.05, w: t.wide * 2 });
    if (!S.room) bodies.push(...wreck.shadows);
    if (S.view === 'drive')
      for (const e of sim.events) {
        if (e.type === 'hit') {
          felt(e);
          if (!e.of) continue; // somebody who had nowhere to go
          audio.crash(e.of, e.v, { kg: e.kg, ...whence(e) });
          fx.burst(e.x, y, e.z, e.v, e.of, P.vx * 0.4, P.vz * 0.4);
        } else if (e.type === 'break') {
          felt(e);
          audio.crash(e.thing.of, e.v, { kg: e.thing.kg, ...whence(e) });
          fx.burst(e.x, y, e.z, e.v * 0.6, e.thing.of, P.vx * 0.5, P.vz * 0.5);
        } else if (e.type === 'kerb') {
          S.shake = Math.min(1, S.shake + e.v * 0.16);
          pad.shake(0.35 * e.v, 0.2 * e.v, 90);
          audio.thump(e.v);
        } else if (e.type === 'honk') {
          const at = whence(e);
          if (at.far < 60) audio.honk(e.kind, e.v / (1 + at.far * 0.12), { who: e.who, ...at });
        } else if (e.type === 'road') hud.road(e.name);
      }
    // what falls over or bumps into something on its own
    if (S.view === 'drive')
      for (const e of wreck.events) {
        const at = whence(e);
        if (at.far > 70) continue;
        if (e.type === 'howl') audio.honk(e.kind, 0.75 / (1 + at.far * 0.1), { who: e.who, ...at, as: [0.2] });
        else if (e.type === 'thud') {
          audio.crash(e.of, e.v, { kg: e.kg, falls: true, ...at });
          fx.burst(e.x, e.y, e.z, Math.min(e.v, 8) * 0.5, e.of, 0, 0, 0.1);
          if (e.force > 0.3) felt(e);
        }
      }
    // sparks where the car scrapes along a wall
    if (S.view === 'drive' && P.rub > 5 && Math.random() < step * P.rub * 1.5)
      fx.burst(P.rubs.x, y, P.rubs.z, 1.2, 'car', P.vx * 0.5, P.vz * 0.5, 0.5);
    fx.update(step, bodies, camera);
    // backwards in a spin is not reverse gear
    S.rev = P.vf < -0.5 && (S.rev || (input.state.brake > 0.1 && !input.state.handbrake));
    if (S.view === 'drive') {
      audio.update(P, true, input.state.throttle);
      hud.update({
        x: P.x,
        z: P.z,
        h: P.h,
        kmh: P.speed * 3.6,
        rpm: P.rpm,
        gear: S.rev ? 'R' : P.gear,
        changeUp: changeUp(P),
        refused: P.refused,
        nitro: P.nitro,
        full: dipper.on,
        boosting: P.boosting,
        driftAngle: P.speed > 5 ? wrap(Math.atan2(P.vz, P.vx) - P.h) : 0,
        time: sim.time,
        aid: choices.handling === 'real' ? P.aid : null,
      });
    }
    if (S.view === 'drive' && pad.used) {
      const [front, rear] = P.skid,
        most = Math.max(front, rear);
      if (P.boosting) pad.shake(0.12, 0.34, 140);
      else if (choices.handling === 'real' && P.aid.abs > 0.05) pad.shake(0.28, 0.12, 70);
      else if (most > 0.12) pad.shake(rear * 0.1, 0.06 + most * 0.34, 140); // sliding tyres are felt before they are heard
    }
    if (S.view === 'drive' && pad.used && pad.sony) triggers.drive(P, input.state);
    else triggers.free();
    S.shake = Math.max(0, S.shake - dt * 2.6);
    settle(step);
    if (!G.freeCam) {
      if (S.room) {
        // round the car, never through a wall. Left alone, it turns by itself
        const E = S.eye,
          k = Math.min(1, dt * 9);
        E.rest += dt;
        if (E.rest > 4 && !calm.matches) E.yaw += dt * 0.1;
        E.y += (E.yaw - E.y) * k;
        E.p += (E.pitch - E.p) * k;
        const at = bayCamera(E.y, E.p, camera.aspect);
        camera.position.set(shop.x + at.x, shop.y + at.y, shop.z + at.z);
        look.set(shop.x, shop.y + 0.42, shop.z);
        camera.lookAt(look);
        // the handling panel takes the right half, so the car makes room
        S.aside = (S.aside ?? 0) + ((menus.top === 'setup' ? 1 : 0) - (S.aside ?? 0)) * Math.min(1, dt * 5);
        camera.rotateY(-0.27 * S.aside * Math.min(1, camera.aspect / 2));
        fov(43);
      } else if (shot) {
        const at = (x, z, h, least) => Math.max(ground.height(x, z, y) + h, least);
        camera.position.set(shot.x, at(shot.x, shot.z, shot.y, y - 2), shot.z);
        look.set(shot.lx, y + shot.ly, shot.lz);
        camera.lookAt(look);
        fov(shot.fov);
      } else if (S.view === 'menu') {
        S.menuT += dt;
        const an = P.h + 0.72 + Math.sin(S.menuT * 0.16) * 0.42,
          wide = camera.aspect > 1.1 ? 1.5 : 0;
        camera.position.set(P.x + Math.cos(an) * 6.1, 0, P.z + Math.sin(an) * 6.1);
        camera.position.y = Math.max(y + 1.05, ground.height(camera.position.x, camera.position.z, y) + 0.6);
        look.set(P.x + Math.sin(an) * -wide, y + 0.75, P.z - Math.cos(an) * -wide);
        camera.lookAt(look);
        fov(46);
      } else if (S.cam === COCKPIT) {
        sit(dt, input.look(dt, P.speed), input.lookBack());
        fov(COCKPIT_FOV + (calm.matches ? 0 : P.speed * 0.07 + pipe.U.boost.value * 2));
      } else {
        // it follows the direction of travel, so the nose swings out in a slide
        const back = input.lookBack(),
          V = input.look(dt, P.speed),
          dir = P.speed > 5 && P.vf > 0 ? Math.atan2(P.vz, P.vx) : P.h,
          W = VIEW[choices.handling],
          mixH = P.h + wrap(dir - P.h) * W.swing;
        S.camH += wrap(mixH - S.camH) * Math.min(1, dt * W.turn);
        S.pull = (S.pull ?? 0) + (clamp(P.ax, -10, 7) * W.pull - (S.pull ?? 0)) * Math.min(1, dt * 3.5);
        const b = pipe.U.boost.value,
          [ex, ey] = player.info.eye,
          [near, high] = behind(player.size.H),
          D = [near.back + P.speed * 0.016 + b * 0.5 + S.pull, high.back + P.speed * 0.02 + S.pull, -ex][S.cam],
          H = [near.up, high.up, ey][S.cam],
          h = (S.cam === 2 ? P.h : S.camH) + (back ? Math.PI : 0) + V.yaw,
          far = 7 - 5.5 * Math.min(1, Math.abs(V.yaw) * 1.2),
          j = (S.shake * 0.12 + b * 0.012 + Math.max(0, P.speed - 45) * 0.0003) * (calm.matches ? 0 : 1),
          rx = (Math.random() - 0.5) * j,
          ry = (Math.random() - 0.5) * j,
          ch = Math.cos(h),
          sh = Math.sin(h);
        const want = S.cam === 2 ? 1 : boom(-ch, -sh, D);
        S.boom = want < S.boom ? want : S.boom + (want - S.boom) * Math.min(1, dt * 3);
        const d = D * S.boom,
          push = calm.matches ? 0 : S.cam === 2 ? 0.2 : 1,
          x = P.x - ch * d + rx + jolt.x * push,
          z = P.z - sh * d + jolt.z * push;
        camera.position.set(
          x,
          Math.max(
            y + H + Math.max(0, V.pitch) * 3.2 * S.boom + Math.min(0, V.pitch) * 1.4 + (1 - S.boom) * 0.8,
            ground.height(x, z, y) + 0.55 + (S.cam === 2 ? 0 : 0.35),
          ) + ry,
          z,
        );
        look.set(
          P.x + ch * far,
          y +
            [near.aim, high.aim, ey - 0.2][S.cam] -
            Math.min(0, V.pitch) * 7 -
            (S.cam === 2 ? Math.max(0, V.pitch) * 3 - P.sway.pitch * far * 0.7 : 0) +
            ry +
            (S.cam === 2 ? 1 : 0.6) * (slope.x * ch + slope.z * sh) * 7,
          P.z + sh * far,
        );
        camera.lookAt(look);
        camera.rotateZ(clamp(P.r * -0.012, -0.03, 0.03) - (S.cam === 2 ? P.sway.roll * 0.6 : 0));
        fov(60 + P.speed * W.fov + b * W.boost);
      }
    }
    camera.updateMatrixWorld();
    {
      const at = G.freeCam ? camera.position : P;
      city.update(camera, at.x, at.z, !covered.includes(menus.top));
    }
    for (let i = (moving.length = 0); !S.room && i < sim.traffic.length; i++) {
      const t = sim.traffic[i];
      if (!t.d) continue;
      const m = (shapes[i] ??= { s: 1 });
      m.kind = t.kind;
      m.x = t.x;
      m.y = t.y;
      m.z = t.z;
      m.h = t.h;
      m.hue = t.hue;
      m.pitch = t.pitch;
      m.roll = t.roll ?? 0;
      m.brake = t.brake;
      moving.push(m);
    }
    if (!S.room) moving.push(...wreck.shapes);
    pool.update(camera, moving);
    refl.target.updateMatrixWorld();
    streaks.begin(camera, refl.target, dt, sim.time, scene.fog.density);
    {
      const y = S.room ? null : city.river(P.x, P.z);
      river.visible = y !== null;
      if (river.visible) {
        river.position.y = y;
        pond.begin(camera, river, dt, sim.time, scene.fog.density);
      }
    }
    {
      const p = player.root.position;
      surround.update(p.x, p.y + 0.6, p.z, dt, sim.time);
    }
    drizzle.update(dt, step, { wish: choices.drizzle, dry: S.room, car: player, vx: P.vx, vz: P.vz, y: sim.player.y }); // prettier-ignore
    const sits = S.cam === COCKPIT && S.view !== 'menu' && !S.room && !shot && !G.freeCam;
    inside(step, sits);
    for (const c of built)
      if (c.root.visible) {
        const p = c.root.position;
        streaks.vehicle(
          { x: p.x, y: p.y, z: p.z, h: -c.root.rotation.y },
          c.info.half[0] * 0.96,
          Math.max(0.62, c.size.H * 0.47),
          c.info.half[1] * 0.9,
          c.lamps.glow(c.U.brake.value),
        );
      }
    for (const t of moving)
      if (!t.dark && (t.x - P.x) ** 2 + (t.z - P.z) ** 2 < 14000) {
        const b = props.box[t.kind];
        if (b) streaks.vehicle(t, b[3] * 0.94, b[4] * 0.46, b[5] * 0.86, props.lamps(t.kind, t.brake));
      }
    const on = S.view === 'drive';
    pipe.U.speed.value = on && !sits ? clamp((P.speed - 14) / 52, 0, 1) * VIEW[choices.handling].blur : 0;
    {
      // the short blur in the middle of the picture. The car itself stays sharp, and so does the view from the driver's seat
      const { flow, lens, car } = pipe.U,
        high = Math.tan((camera.fov * Math.PI) / 360),
        own = look.set(P.x, sim.player.y + player.size.H * 0.5, P.z).applyMatrix4(camera.matrixWorldInverse),
        away = Math.max(1, -own.z) * 2 * high,
        dot = (Math.max(0.3, own.length() - player.size.L / 2) * 2 * high) / pipe.scenePass.renderTarget.height;
      player.plain?.(!S.room && !sits && enough(dot, player.isPlain()));
      flow.value = on && !sits ? (P.speed / 60) * clamp((P.speed - 8) / 8, 0, 1) * pipe.mid : 0; // all of it from 60 km/h, none in slow traffic
      lens.value.set(high * camera.aspect, high);
      if (own.z > -1)
        car.value.set(0.5, 1, 0.5, 0.3); // from the bonnet only its own edge is seen
      else
        car.value.set(
          0.5 + own.x / away / camera.aspect,
          0.5 - own.y / away,
          (player.info.half[1] * 1.5) / away / camera.aspect,
          player.size.H / away,
        );
    }
    pipe.U.boost.value += ((on && P.boosting ? (sits ? 0.25 : 1) : 0) - pipe.U.boost.value) * Math.min(1, dt * 6);
  }
  G.frame = frame;
  // --- compile every shader now, including things behind the camera, so nothing stalls mid-drive
  pose(0);
  frame(1 / 60);
  inner.root.visible = true;
  mark('compile');
  const probe = city.probe(),
    culled = [],
    shown = [];
  scene.traverse((o) => {
    if (o.isMesh && o.frustumCulled) {
      o.frustumCulled = false;
      culled.push(o);
    }
  });
  fx.dark.mesh.visible = fx.glow.mesh.visible = true;
  for (const k of pool.kind)
    for (const l of k.lods)
      if (!l.m.visible) {
        l.m.visible = true;
        shown.push(l.m);
      }
  const from = performance.now(),
    tick = setInterval(
      () => title.progress(0.42 + 0.55 * (1 - Math.exp(-(performance.now() - from) / 9000)), 'Lighting the street'),
      200,
    );
  await pipe.scenePass.compileAsync(renderer);
  mark('mirror');
  {
    const vc = refl.reflector.getVirtualCamera(camera),
      rt = refl.reflector.getRenderTarget(vc),
      old = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    await renderer.compileAsync(scene, vc);
    renderer.setRenderTarget(old);
  }
  mark('first frame');
  pipe.rp.render();
  await drawn();
  culled.forEach((o) => (o.frustumCulled = true));
  shown.forEach((m) => (m.visible = false));
  scene.remove(probe); // look all round once, so first-use costs land here and not in the drive
  G.freeCam = 1;
  for (let a = 0; a < 4; a++) {
    camera.position.set(P.x, sim.player.y + 2, P.z);
    camera.lookAt(P.x + Math.cos(a * 1.571) * 10, sim.player.y + 2.4, P.z + Math.sin(a * 1.571) * 10);
    frame(0);
    pipe.rp.render();
    await drawn();
  }
  while (await packer.step());
  G.freeCam = 0;
  clearInterval(tick);
  frame(1 / 60);
  pipe.rp.render();
  await drawn();
  mark('ready');
  startWatch.done();
  clearInterval(early);
  G.ready = true;
  title.ready(() => {
    menus.start(next?.go === 'drive' ? 'drive' : (next?.from ?? 'home'));
    if (next?.go === 'settings') menus.go('settings');
  });
  setupOffline((s) => {
    update.offline(s);
    menus.offline(s);
  });
  /* only now, so saving does not slow down loading, and one after the other */ CARS.filter(
    (c) => c.id !== choices.car,
  ).forEach((c, i) => setTimeout(() => model(c.id).then(() => S.room && dress()), 1500 * (i + 1)));
  G.step = async (n, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      frame(dt);
      pipe.rp.render();
      await drawn();
    }
  };
  if (Q.has('hold')) return;

  // fewer pixels while this device cannot keep up, for instance when it is hot
  let last = performance.now(),
    held = '';
  const times = [];
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    // 120 Hz phones: 60 steady beats 120 that overheats. And what cannot hold 60 gets 30, evenly (steady.js)
    if ((LIGHT || TOUCH || steady.goal < 60) && !Q.has('uncapped') && now - last < 1000 / steady.goal - 6.2) return;
    const raw = (now - last) / 1000,
      dt = Math.min(0.05, raw);
    last = now;
    // after minutes in which nobody came the picture stands still, and only the controller is still listened to
    if (idle.state === 'still' && held === 'still') return void readPad(dt);
    held = idle.state;
    packer.step();
    /* pictures that arrived late */ frame(dt);
    const t1 = performance.now();
    if (!covered.includes(menus.top)) pipe.rp.render();
    G.frames++;
    {
      const i = renderer.info.render,
        o = G.stats;
      o.draws = i.drawCalls - o.d0;
      o.tris = i.triangles;
      o.d0 = renderer.info.autoReset ? 0 : i.drawCalls;
    }
    G.cpu = [t1 - now, performance.now() - t1];
    if (!Q.has('scale')) {
      const on = S.view === 'drive',
        to = (on && raw < 1 && document.hasFocus() && steady.drove(raw)) || ((!on || P.speed < 0.5) && steady.rest());
      if (to === 'stuck') {
        if (!LIGHT)
          menus.warn(
            ULTRA
              ? 'This computer is struggling with Ultra graphics. Full will run smoother.'
              : 'This device is struggling with Full graphics. Light will run smoother.',
          );
      } else if (to) sharpen();
    }
    if (Q.has('report') && S.view === 'drive' && times.push(raw * 1000) === 600) report(times.splice(0));
  });
  // only when served by tools/phone.mjs: sends frame timings back to the computer that serves the game
  const report = (t) => {
    const a = t.slice().sort((x, y) => x - y),
      q = (f) => +a[Math.floor(a.length * f)].toFixed(1);
    fetch('/report', {
      method: 'POST',
      body: JSON.stringify({
        at: [Math.round(P.x), Math.round(P.z)],
        tiles: city.tiles.size,
        fps: +(1000 / (t.reduce((x, y) => x + y, 0) / t.length)).toFixed(1),
        p50: q(0.5),
        p95: q(0.95),
        p99: q(0.99),
        worst: a.at(-1).toFixed(0),
        scale: pipe.scenePass.getResolutionScale(),
        pixels: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray(),
        screen: [innerWidth, innerHeight, devicePixelRatio],
        light: LIGHT,
        api: WEBGL ? 'WebGL 2' : 'WebGPU',
        gpu: GPU,
        draws: renderer.info.render.drawCalls,
        tris: renderer.info.render.triangles,
        cpu: G.cpu.map((v) => +v.toFixed(1)),
        loadMs: marks.at(-1)[1],
      }),
    }).catch(() => {});
  };
}
// a message that is still there now stays until the player starts again
if (!startWatch.shown)
  boot().catch((e) => {
    console.error(e);
    fail(`Could not start: ${e.message}`, e);
  });
