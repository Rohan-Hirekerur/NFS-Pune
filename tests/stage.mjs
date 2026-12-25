// The open city for tests, in the same process and without a screen: the real worker builds the squares, and they are put up as in the game.
import fs from 'node:fs';
globalThis.self ??= globalThis;
globalThis.location ??= new URL('http://localhost/');
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const anything = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything),
  apply: () => anything,
  set: () => true,
});
globalThis.document ??= {
  createElement: () => ({ getContext: () => anything, addEventListener() {}, removeEventListener() {} }),
  createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }),
};
// worker.js talks through these two names. Its answers are handed over one by one, as slowly as a test wants
export const answers = [];
globalThis.onmessage = null;
globalThis.postMessage = (m) => answers.push(m);
let ear;
globalThis.Worker = class {
  constructor(url) {
    ear = this;
    this.up = import(url.href);
  }
  async postMessage(m) {
    await this.up;
    globalThis.onmessage({ data: m });
  }
};
export const THREE = await import('three/webgpu'),
  { CityWorld, BUILD, KEEP, ROOM } = await import('../src/world/city/world.js'),
  { Builder } = await import('../src/world/city/builder.js'),
  { StreetLighting } = await import('../src/render/streetlights.js'),
  { TILE, GRID, SPAN, WINDOW, placeOf, squareOf } = await import('../src/world/city/grid.js'),
  { Colliders } = await import('../src/world/colliders.js'),
  { Streaks } = await import('../src/render/streaks.js'),
  { Props } = await import('../src/world/props.js'),
  { Town } = await import('../src/game/town.js'),
  { Wreck } = await import('../src/world/wreck.js'),
  { reflector } = await import('three/tsl');

export const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  list = JSON.parse(fs.readFileSync('public/areas/index.json')),
  builder = new Builder(),
  ground = new Town({ reach() {} }), // no traffic
  // opens a part of the city, as the page does
  open = async (id) => {
    const area = list.find((a) => a.id === id),
      { map, land } = await pumped(
        builder.open(
          area,
          read(`public/${area.map}.json`),
          read(`public/${area.map}.bin`),
          JSON.parse(fs.readFileSync(`public/${area.boards}`)),
        ),
      );
    ground.add(area, map, land);
    return city.add(area, map);
  };
export const scene = new THREE.Scene(),
  colliders = new Colliders(),
  lamps = new StreetLighting(),
  streaks = new Streaks(() => 0),
  pack = new Props(
    JSON.parse(fs.readFileSync('public/props/props.json')),
    read('public/props/props.bin'),
    new THREE.DataArrayTexture(),
  ),
  props = pack.pool({ scene }),
  city = new CityWorld({ scene, builder, refl: reflector(), streaks, lamps, colliders, props }),
  wreck = new Wreck({ scene, city, colliders, ground, box: pack.box }),
  camera = new THREE.PerspectiveCamera(60, 2, 0.25, 520);
export const rest = () => new Promise((r) => setTimeout(r)),
  hear = () => {
    while (answers.length) ear.onmessage({ data: answers.shift() });
  },
  // hands over the worker's answers while something waits for them. It ends in any case, or a test that fails never does
  pumped = async (there) => {
    const pump = setInterval(hear, 1);
    try {
      return await there;
    } finally {
      clearInterval(pump);
    }
  },
  // one picture with the car at x, z
  frame = (x, z) => {
    hear();
    camera.position.set(x, 40, z);
    camera.updateMatrixWorld();
    city.update(camera, x, z);
  },
  // pictures until nothing is left to do
  settle = async (x, z) => {
    for (let calm = 0; calm < 12; calm++) {
      await rest();
      if (answers.length || city.waiting.length || city.fresh.length || city.gone.length || city.bytes > ROOM) calm = 0;
      frame(x, z);
    }
  },
  // the squares around a place, all of them
  stand = async (x, z) => {
    await pumped(city.ready(x, z, 210));
    await settle(x, z);
  };
