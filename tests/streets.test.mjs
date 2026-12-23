// A made-up player drives the real streets of Deccan without a screen, in both ways of driving, with a thumb, with keys and with a controller.
// It shows that a person could get a car through the city. The driver is deliberately no better than a person and knows nothing about any car:
// if a run fails, look at the car first. Each failure says where it happened, how fast, and what the hands were doing just before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { City, CityMap } from '../src/game/city.js';
import { Colliders } from '../src/world/colliders.js';
import { Input } from '../src/game/input.js';
import { B } from '../src/game/pad.js';
import { CARS } from '../src/vehicle/cars.js';
import { changeUp, revs } from '../src/vehicle/engine.js';
import { MODES, RANGE, setting } from '../src/vehicle/handling.js';

const json = JSON.parse(fs.readFileSync(new URL('../public/map/pune.json', import.meta.url))),
  bin = fs.readFileSync(new URL('../public/map/pune.bin', import.meta.url)),
  map = new CityMap(json, bin),
  net = map.net,
  solid = new Colliders();
for (const t of json.tiles) for (const b of t.b ?? []) solid.polygon(b.p, 'building');

const DT = 1 / 60,
  G = 9.81,
  DEG = 180 / Math.PI,
  STEP = 1.5; // metres between the points of the route
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  nameOf = (d) => (d.name < 0 ? '' : json.names[d.name][1]);

// ---------------------------------------------------------------- the route
// Places to pass, by street and position: the map is rebuilt now and then, so ids are never assumed.
// North up FC Road, across on Shirole Path and Apte Road to Ghole Road, south-west down JM Road, and in again by the lanes.
const VIA = [
  ['FC Road', -503, 280],
  ['FC Road', -567, -204],
  ['Madhavrao Shirole Path', -323, -214],
  ['Apte Road', -197, -247],
  ['Ghole Road', 119, -284],
  ['JM Road', -7, -1],
  ['JM Road', 7, -20],
  ['Shirole Road', -150, -20],
];
const off = (d, x, z) => {
  let m = 1e9;
  for (let i = 0; i < d.n; i++) m = Math.min(m, Math.hypot(d.x[i] - x, d.z[i] - z));
  return m;
};
// the shortest legal way from one direction of road to any of the wanted ones, never turning back on itself
function way(from, wanted) {
  const cost = new Map([[from, 0]]),
    back = new Map(),
    open = new Set([from]);
  while (open.size) {
    let d = null;
    for (const q of open) if (!d || cost.get(q) < cost.get(d)) d = q;
    open.delete(d);
    if (wanted.has(d)) {
      const l = [];
      for (let q = d; q !== from; q = back.get(q)) l.unshift(q);
      return l;
    }
    for (const t of d.turns) {
      if (!t.d.live || Math.abs(t.turn) > 2.4) continue;
      const c = cost.get(d) + d.L;
      if (c >= (cost.get(t.d) ?? 1e9)) continue;
      cost.set(t.d, c);
      back.set(t.d, d);
      open.add(t.d);
    }
  }
  return null;
}
function plan() {
  const near = VIA.map(([name, x, z]) => {
    const l = net.dirs.filter((d) => d.live && nameOf(d) === name),
      best = Math.min(...l.map((d) => off(d, x, z)));
    assert.ok(best < 60, `no ${name} near ${x},${z}`);
    return new Set(l.filter((d) => off(d, x, z) < best + 3));
  });
  // a two-way street can be entered either way: take the start that gives the shorter drive
  let chain = null,
    low = 1e9;
  for (const first of near[0]) {
    const l = [first];
    for (let i = 1; i < near.length; i++) {
      const leg = way(l.at(-1), near[i]);
      if (!leg) break;
      l.push(...leg);
      if (i === near.length - 1) {
        const L = l.reduce((a, d) => a + d.L, 0);
        if (L < low) {
          low = L;
          chain = l;
        }
      }
    }
  }
  assert.ok(chain, 'no legal way through the places on the list');
  // the line a driver keeps: the left half of a two-way road, the middle of a one-way one, and a smooth curve through each junction
  const raw = [];
  let prev = null;
  for (const d of chain) {
    const own = [];
    for (let i = 0; i < d.n; i++) {
      const s = i * d.ds;
      if (s < d.t0 || s > d.e1) continue;
      let lat = d.one ? 0 : -d.hw / 2;
      if (d.tight) {
        const a = d.left[i],
          b = d.right[i];
        lat = a > b ? (a + b) / 2 : clamp(lat, a, b);
      }
      own.push({ x: d.x[i] - d.tz[i] * lat, z: d.z[i] + d.tx[i] * lat, tx: d.tx[i], tz: d.tz[i] });
    }
    if (!own.length) continue;
    if (prev) {
      const q = own[0],
        k = Math.hypot(q.x - prev.x, q.z - prev.z) * 0.4;
      for (let u = 0.1; u < 1; u += 0.1) {
        const v = 1 - u,
          at = (a, b, c, e) => v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * e;
        raw.push({
          x: at(prev.x, prev.x + prev.tx * k, q.x - q.tx * k, q.x),
          z: at(prev.z, prev.z + prev.tz * k, q.z - q.tz * k, q.z),
        });
      }
    }
    raw.push(...own);
    prev = own.at(-1);
  }
  // evenly spaced
  const P = [{ x: raw[0].x, z: raw[0].z }];
  for (let i = 1; i < raw.length; i++) {
    let a = P.at(-1),
      r = Math.hypot(raw[i].x - a.x, raw[i].z - a.z);
    while (r >= STEP) {
      a = { x: a.x + ((raw[i].x - a.x) * STEP) / r, z: a.z + ((raw[i].z - a.z) * STEP) / r };
      P.push(a);
      r -= STEP;
    }
  }
  const n = P.length,
    at = (i) => P[clamp(i, 0, n - 1)];
  P.forEach((p, i) => (p.h = Math.atan2(at(i + 1).z - at(i - 1).z, at(i + 1).x - at(i - 1).x)));
  return P;
}
const ROUTE = plan(),
  LENGTH = (ROUTE.length - 1) * STEP;

// The speed to be at, everywhere: what the bend allows at a calm share of g, and early enough to brake for the next one
const SHARE = 0.35,
  TOP = 22,
  SPEED = (() => {
    const n = ROUTE.length,
      v = ROUTE.map((p, i) => {
        const a = ROUTE[Math.max(0, i - 4)],
          b = ROUTE[Math.min(n - 1, i + 4)],
          turn = Math.abs(wrap(b.h - a.h));
        return turn < 0.01 ? TOP : clamp(Math.sqrt((SHARE * G * 8 * STEP) / turn), 4, TOP);
      });
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * SHARE * G * STEP));
    return v;
  })();

// ---------------------------------------------------------------- the driver
const LATE = Math.round(0.15 / DT), // pictures between seeing and doing
  SWING = 2 / 0.15, // how fast a thumb or a stick can travel: full left to full right in 0.15 s
  TAP = 0.2; // one round of tapping a key, in seconds
globalThis.addEventListener ??= () => {}; // the game's own Input listens for keys; here they are pressed by hand

// What a person wants to do (steer -1..1, pedals 0..1) goes through the real Input, so keys and thumbs are eased exactly as in the game
function hands(kind) {
  const hand = { steer: 0, gas: 0, stop: 0 },
    since = { gas: 1, stop: 1, gear: 1 },
    hits = new Set(),
    touch = { state: { steer: 0, throttle: 0, brake: 0, handbrake: 0, nitro: 0, active: true }, gears() {} },
    pad = {
      on: kind === 'pad',
      axis: () => hand.steer,
      value: (i) => (i === B.r2 ? hand.gas : i === B.l2 ? hand.stop : 0),
      held: () => false,
      hit: (i) => hits.has(i),
    },
    input = new Input(() => {}, kind === 'thumb' ? touch : null, pad);
  let clock = 0;
  return (want, v, slide, car) => {
    clock += DT;
    // by hand: up when the light comes on, down when the lower gear would still be well below the red line
    hits.clear();
    since.gear += DT;
    if (car.manual && since.gear > 0.3) {
      const low = car.gear > 1 ? revs(car, car.vf, car.gear - 1) : 1e9,
        way = changeUp(car) ? 1 : low < car.k.redline * (hand.stop ? 0.62 : 0.45) ? -1 : 0;
      if (way) since.gear = 0;
      if (way && kind === 'pad') hits.add(way > 0 ? B.r1 : B.l1);
      else if (way) input.change(way);
    }
    let gas, stop;
    // a foot comes off when the tail steps out
    const calm = Math.abs(slide) > 0.25 ? 0 : 1;
    if (kind === 'pad') {
      gas = calm * clamp((want.speed - v) * 0.4 + 0.2, 0, 1);
      stop = clamp((v - want.speed - 0.7) * 0.25, 0, 1);
    } else {
      // a button is on or off, and is not let go sooner than a finger can
      const press = (k, on) => {
        since[k] += DT;
        if (on !== !!hand[k] && since[k] >= 0.15) {
          since[k] = 0;
          return on ? 1 : 0;
        }
        return hand[k];
      };
      gas = press('gas', !!calm && v < want.speed - (hand.gas ? 0 : 0.6));
      stop = press('stop', v > want.speed + (hand.stop ? 0.3 : 1.2));
    }
    hand.gas = gas;
    hand.stop = stop;
    if (kind === 'keys') {
      const w = Math.abs(want.steer),
        down = w > 0.08 && clock % TAP < w * TAP;
      input.down.clear();
      if (down) input.down.add(want.steer > 0 ? 'KeyD' : 'KeyA');
      if (gas) input.down.add('KeyW');
      if (stop) input.down.add('KeyS');
    } else {
      // where the hand has to be for that much steering: a person knows how the controller answers
      const w = Math.abs(want.steer),
        to = w < 0.01 ? 0 : Math.sign(want.steer) * (kind === 'pad' ? 0.1 + 0.9 * w ** (1 / 1.5) : w ** (1 / 1.35));
      hand.steer += clamp(to - hand.steer, -SWING * DT, SWING * DT);
      if (kind === 'thumb') {
        touch.state.steer = Math.sign(hand.steer) * Math.abs(hand.steer) ** 1.35;
        touch.state.throttle = gas;
        touch.state.brake = stop;
      }
    }
    return input.update(DT, car.manual);
  };
}

// ---------------------------------------------------------------- one drive
const city = new City(map, solid, { density: 0 });

function drive(car, mode, kind, tune = {}) {
  const p = city.player.phys;
  p.setup(car.spec, { mode, tune: setting(car, tune) });
  city.place(ROUTE[0].x, ROUTE[0].z, ROUTE[0].h);
  const use = hands(kind),
    queue = Array.from({ length: LATE }, () => ({ steer: 0, speed: 0 })),
    limit = LENGTH / 6, // an average of 22 km/h
    r = {
      arrived: false,
      time: 0,
      off: 0,
      hits: 0,
      slide: 0,
      swings: 0,
      backed: 0,
      mean: 0,
      at: 0,
      bad: null,
      traces: {},
    },
    trail = [];
  let i = 0,
    side = 0,
    slow = 0,
    back = 0,
    lastHit = -9,
    offTime = 0,
    k = 0;
  const trace = (why) => (r.traces[why] ??= [...trail]);
  for (; k * DT < limit; k++) {
    // how far along: the nearest point a little ahead of the last one
    let best = 1e9,
      j = i;
    for (let q = i; q < Math.min(ROUTE.length, i + 20); q++) {
      const d = Math.hypot(ROUTE[q].x - p.x, ROUTE[q].z - p.z);
      if (d < best) {
        best = d;
        j = q;
      }
    }
    i = j;
    if (i >= ROUTE.length - 4) {
      r.arrived = true;
      break;
    }
    if (best > 30) {
      r.bad = `lost the route, ${best.toFixed(0)} m from it`;
      break;
    }
    // look about a second ahead
    const v = p.speed,
      ahead = ROUTE[Math.min(ROUTE.length - 1, i + Math.round(Math.max(6, v * 0.9) / STEP))],
      L = Math.max(1, Math.hypot(ahead.x - p.x, ahead.z - p.z)),
      alpha = wrap(Math.atan2(ahead.z - p.z, ahead.x - p.x) - p.h),
      wantR = (Math.max(v, 3) * 2 * Math.sin(alpha)) / L,
      slide = v > 4 ? Math.atan2(p.vr, p.vf) : 0;
    queue.push({
      steer: clamp(2 * alpha + 0.3 * (wantR - p.r), -1, 1),
      speed: SPEED[Math.min(ROUTE.length - 1, i + Math.round((v * 0.5) / STEP))],
    });
    let want = queue.shift();
    // stuck against something: back out with the wheel the other way, as anyone would
    slow = v < 0.6 && back <= 0 && k * DT > 3 ? slow + DT : 0;
    if (slow > 2) {
      back = 1.5;
      slow = 0;
      r.backed++;
      trace('stuck');
    }
    let input = use(want, v, slide, p);
    if (back > 0) {
      back -= DT;
      input = { throttle: 0, brake: 1, steer: alpha > 0 ? -1 : 1, handbrake: 0, nitro: 0 };
    }
    const x = p.x,
      z = p.z;
    city.update(DT, input);
    if (!Number.isFinite(p.x + p.z + p.h + p.vx + p.vz + p.r)) {
      r.bad = `invalid numbers after ${(k * DT).toFixed(1)} s`;
      trace('bad');
      break;
    }
    if (Math.hypot(p.x - x, p.z - z) > 5) r.bad = 'put back on the road: it went into a building';
    if (map.surface(p.x, p.z) !== 2) {
      r.off++;
      if ((offTime += DT) > 1) trace('off');
    } else offTime = 0;
    if (city.events.some((e) => e.type === 'hit') && city.time - lastHit > 1) {
      lastHit = city.time;
      r.hits++;
      trace(`hit ${r.hits}`);
    }
    if (p.speed > 4 && back <= 0) {
      const a = Math.abs(Math.atan2(p.vr, p.vf)) * DEG;
      r.slide = Math.max(r.slide, a);
      if (a > 60) trace('spin');
    }
    // the car itself swinging from one way to the other
    if (Math.abs(p.r) > 0.15 && Math.sign(p.r) !== side) {
      if (side) r.swings++;
      side = Math.sign(p.r);
    }
    if (k % 30 === 0) {
      trail.push(
        `  ${(i * STEP).toFixed(0)} m at ${p.x.toFixed(0)},${p.z.toFixed(0)} ${p.kmh.toFixed(0)} km/h (wanted ${(want.speed * 3.6).toFixed(0)}) slide ${(slide * DEG).toFixed(0)}° steer ${input.steer.toFixed(2)} gas ${input.throttle.toFixed(1)} brake ${input.brake.toFixed(1)}${map.surface(p.x, p.z) === 2 ? '' : ' OFF'}`,
      );
      if (trail.length > 7) trail.shift();
    }
  }
  r.time = k * DT;
  r.at = i * STEP;
  r.off = (100 * r.off) / Math.max(1, k);
  r.mean = (r.at / Math.max(1, r.time)) * 3.6;
  if (!r.arrived) trace('end');
  return r;
}

const spot = (s) => {
  const p = ROUTE[Math.min(ROUTE.length - 1, Math.round(s / STEP))],
    road = map.road(p.x, p.z);
  return `${s.toFixed(0)} m, ${road?.name?.[1] ?? 'junction'} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`;
};

// ---------------------------------------------------------------- the tests
test('the route is a fair drive through Deccan', () => {
  // real turns: the way changes by more than 55 degrees within 30 m
  let turns = 0,
    until = -1,
    straight = 0,
    from = 0;
  const reach = Math.round(30 / STEP);
  ROUTE.forEach((p, i) => {
    if (i > until && i + reach < ROUTE.length && Math.abs(wrap(ROUTE[i + reach].h - p.h)) > 55 / DEG) {
      turns++;
      until = i + reach;
    }
    if (Math.abs(wrap(p.h - ROUTE[from].h)) > 10 / DEG) from = i;
    straight = Math.max(straight, (i - from) * STEP);
  });
  const offRoad = ROUTE.filter((p) => map.surface(p.x, p.z) !== 2).length / ROUTE.length;
  // the line itself must leave a car's width to every wall, or a hit would say nothing about the car
  const walled = ROUTE.filter((p) => {
    let n = 0;
    solid.query(p.x, p.z, 1.3, () => n++);
    return n;
  });
  console.log(
    `route: ${LENGTH.toFixed(0)} m, ${turns} turns, longest straight ${straight.toFixed(0)} m, ${(offRoad * 100).toFixed(1)} % of the line off the road`,
  );
  assert.ok(LENGTH > 1500 && LENGTH < 2600, `the route is ${LENGTH.toFixed(0)} m long`);
  assert.ok(turns >= 6, `only ${turns} real turns`);
  assert.ok(straight > 150, `the longest straight is ${straight.toFixed(0)} m`);
  assert.ok(offRoad < 0.01, 'the line itself leaves the road');
  assert.ok(!walled.length, `the line runs into a wall at ${walled[0]?.x.toFixed(0)},${walled[0]?.z.toFixed(0)}`);
});

test('a normal player can drive both cars through the city, in both ways, with a thumb, keys and a controller', () => {
  const bad = [];
  for (const car of CARS)
    for (const [mode] of MODES)
      for (const kind of ['thumb', 'keys', 'pad']) {
        const r = drive(car, mode, kind),
          name = `${car.id} ${mode} ${kind}`,
          why = [];
        console.log(
          `${name.padEnd(20)} ${r.arrived ? 'arrived' : 'FAILED '} ${r.time.toFixed(0).padStart(3)} s  ${r.mean.toFixed(0)} km/h  off ${r.off.toFixed(1)} %  hits ${r.hits}  slide ${r.slide.toFixed(0)}°  swings/km ${((r.swings * 1000) / Math.max(1, r.at)).toFixed(0)}  backed out ${r.backed}`,
        );
        if (!r.arrived) why.push([`did not arrive: ${r.bad ?? 'out of time'} (${spot(r.at)})`, 'end']);
        else if (r.bad) why.push([r.bad, 'end']);
        if (r.off >= 5) why.push([`off the road ${r.off.toFixed(1)} % of the time`, 'off']);
        if (r.hits > 2) why.push([`${r.hits} hits against walls`, 'hit 1']);
        if (r.slide > 60) why.push([`spun: ${r.slide.toFixed(0)}° of slide`, 'spin']);
        for (const [text, key] of why) bad.push([`${name}: ${text}`, ...(r.traces[key] ?? [])].join('\n'));
      }
  assert.ok(!bad.length, `\n${bad.join('\n')}`);
});

test('at the ends of every setting the car still gets there', () => {
  const ends = [
    ...['balance', 'steering', 'downforce'].flatMap((id) => [{ [id]: -RANGE }, { [id]: RANGE }]),
    { traction: 'off' },
    { stability: 'off' },
    { gearbox: 'manual' },
  ];
  const only = { arcade: ['brake', 'gas', 'both', 'handbrake'].map((entry) => ({ entry })), real: [{ abs: 'off' }] };
  const bad = [];
  for (const car of CARS)
    for (const [mode] of MODES)
      for (const tune of [...ends, ...only[mode]]) {
        // the car's own value is what the first test has driven already
        if (Object.entries(tune).every(([k, v]) => setting(car)[k] === v)) continue;
        const r = drive(car, mode, 'pad', tune);
        if (r.arrived && !/invalid/.test(r.bad ?? '')) continue;
        const what = `${car.id} ${mode} ${JSON.stringify(tune)}: ${r.bad ?? 'out of time'} (${spot(r.at)})`;
        bad.push([what, ...(r.traces.bad ?? r.traces.end ?? [])].join('\n'));
      }
  assert.ok(!bad.length, `\n${bad.join('\n')}`);
});
