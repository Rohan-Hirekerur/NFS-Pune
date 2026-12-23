import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CarPhysics } from '../src/vehicle/physics.js';
import { CARS } from '../src/vehicle/cars.js';
import { revs } from '../src/vehicle/engine.js';
import { Colliders } from '../src/world/colliders.js';
import { Spine, HALF } from '../src/world/spine.js';
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o });
const run = (c, t, i, w) => {
  for (let k = 0; k < t * 60; k++) c.update(1 / 60, typeof i === 'function' ? i(k / 60, c) : i, w);
  return c;
};
const map = JSON.parse(fs.readFileSync(new URL('../public/map/jm.json', import.meta.url))),
  spine = new Spine(map);
test('0-100 km/h feels quick but not silly', () => {
  const c = new CarPhysics();
  let t = 0;
  while (c.kmh < 100 && t < 20) {
    c.update(1 / 60, I({ throttle: 1 }));
    t += 1 / 60;
  }
  console.log('  0-100', t.toFixed(2), 's');
  assert.ok(t > 3 && t < 6.5, `${t}`);
});
test('top speed, and nitrous raises it', () => {
  const a = run(new CarPhysics(), 45, I({ throttle: 1 })),
    v = a.kmh;
  run(a, 5, I({ throttle: 1, nitro: 1 }));
  console.log('  top', v.toFixed(0), 'nitro', a.kmh.toFixed(0));
  assert.ok(v > 200 && v < 270, `${v}`);
  assert.ok(a.kmh > v + 8);
  assert.ok(a.nitro < 0.15);
});
test('the gearbox follows the right foot', () => {
  for (const spec of [{}, { mass: 1120, inertia: 1440, wheelR: 0.306, peakTorque: 325, final: 4.2 }]) {
    const hold = (kmh, t) => {
      const c = new CarPhysics(spec);
      let n = 0,
        g = 1;
      run(c, t, (s, q) => {
        if (q.gear !== g) {
          n++;
          g = q.gear;
        }
        return I({ throttle: Math.max(0, Math.min(1, (kmh - q.kmh) * 0.08 + 0.12)) });
      });
      return { c, n };
    };
    for (const [kmh, low] of [
      [30, 2],
      [50, 3],
      [80, 4],
    ]) {
      const { c, n } = hold(kmh, 25);
      console.log('  steady', kmh, 'km/h: gear', c.gear, Math.round(c.rpm), 'rpm,', n, 'changes');
      assert.ok(Math.abs(c.kmh - kmh) < 8, `${c.kmh}`);
      assert.ok(c.gear >= low && c.rpm < 3600, `${kmh}: gear ${c.gear} at ${c.rpm}`);
      assert.ok(n <= low + 5, `${n} changes`);
    }
    const f = new CarPhysics(spec),
      up = [];
    let g = 1;
    run(f, 14, (t, q) => {
      if (q.gear > g) {
        up.push(Math.round(q.kmh));
        g = q.gear;
      }
      assert.ok(q.gear >= g, 'changed down while speeding up');
      return I({ throttle: 1 });
    });
    console.log('  flat out, up at', up.join(' '), 'km/h');
    assert.ok(up[0] > 42 && up[0] < 62 && up[1] < 95 && up[2] < 130, up.join());
    const k = hold(50, 20).c,
      was = k.gear;
    run(k, 0.7, I({ throttle: 1 }));
    assert.ok(k.gear < was, 'kicks down');
    run(k, 9, I());
    run(k, 4, I({ brake: 0.5 }));
    assert.equal(k.gear, 1);
  }
});
// Every gear change on the way: [second, gear before, gear after, revs after it]
const changes = (c, list) => {
  const out = [];
  let t = 0;
  for (const [s, o] of list)
    for (let i = 0; i < s * 60; i++) {
      const g = c.gear;
      c.update(1 / 60, I(o));
      t += 1 / 60;
      if (c.gear !== g) out.push([t, g, c.gear, revs(c, c.vf)]);
    }
  return out;
};
const at = (info, mode, kmh) => {
  const c = new CarPhysics(info.spec, { mode, tune: info.tune });
  run(c, 40, (s, q) => I({ throttle: q.kmh < kmh ? 1 : 0.15 }));
  return c;
};
for (const mode of ['arcade', 'real'])
  test(`the gearbox while slowing down (${mode})`, () => {
    for (const info of CARS) {
      const name = `${info.id}: `;
      // hard brakes: down one by one, early enough to help, never beyond what the engine takes
      const c = at(info, mode, 160),
        top = c.gear,
        hard = changes(c, [[6, { brake: 1 }]]);
      assert.equal(c.gear, 1);
      assert.ok(hard.length === top - 1 && hard.every(([, a, b]) => b === a - 1), name + JSON.stringify(hard));
      assert.ok(hard[0][0] < 1.9, `${name}the first after ${hard[0][0]} s`);
      for (const [, , g, r] of hard) assert.ok(r < 5500 && (g === 1 || r > 4500), `${name}${r} revs in gear ${g}`);
      for (let i = 1; i < hard.length; i++) assert.ok(hard[i][0] - hard[i - 1][0] > 0.27, name + 'too hurried');
      // gentle brakes: the same, but quietly
      const soft = changes(at(info, mode, 70), [[9, { brake: 0.18 }]]);
      assert.ok(soft.length && soft.every(([, a, b, r]) => b < a && r < 3200), name + JSON.stringify(soft));
      // lifting for a moment changes nothing; rolling along for longer changes up
      const l = at(info, mode, 100),
        g = l.gear;
      assert.equal(changes(l, [[1, {}]]).length, 0, name + 'lets go of the gear');
      run(l, 6, I());
      assert.ok(l.gear > g, name + 'never changes up');
      // after hard brakes it is ready: the foot comes down and nothing goes up
      const b = at(info, mode, 140),
        out = changes(b, [[1.2, { brake: 1 }], [0.6, {}], [1, { throttle: 1 }]]); // prettier-ignore
      assert.ok(out.length && out.every(([, x, y]) => y < x), name + JSON.stringify(out));
    }
  });
test('a stab at the brake leaves the gear alone, and a floored pedal goes straight to the right one', () => {
  for (const info of CARS) {
    assert.equal(changes(at(info, 'arcade', 100), [[0.3, { brake: 1 }], [0.3, {}]]).length, 0, info.id); // prettier-ignore
    const c = at(info, 'arcade', 60);
    run(c, 60, (s, q) => I({ throttle: Math.max(0, Math.min(1, (62 - q.kmh) * 0.08 + 0.12)) }));
    const from = c.gear,
      kick = changes(c, [[0.8, { throttle: 1 }]]);
    assert.ok(
      from >= 4 && kick.length === 1 && kick[0][2] <= from - 2 && kick[0][0] < 0.3,
      `${from}: ${JSON.stringify(kick)}`,
    );
  }
});
test('brakes from 100 km/h in a believable distance and stays stopped', () => {
  const c = run(new CarPhysics(), 0.1, I());
  c.vx = c.vf = 27.8;
  const x = c.x;
  let d;
  run(c, 4, (t, k) => {
    if (d === undefined && k.vf < 0.5) d = k.x - x;
    return I({ brake: d === undefined ? 1 : 0 });
  });
  console.log('  100-0', d.toFixed(1), 'm');
  assert.ok(d > 25 && d < 50, `${d}`);
  assert.ok(c.speed < 0.5);
});
test('steering right turns right, left mirrors it', () => {
  const go = (s) => {
    const c = new CarPhysics();
    c.vx = 20;
    return run(c, 1.2, I({ throttle: 0.4, steer: s }));
  };
  const r = go(1),
    l = go(-1);
  assert.ok(r.h > 0.3 && r.z > 1);
  assert.ok(Math.abs(r.h + l.h) < 1e-6 && Math.abs(r.z + l.z) < 1e-6);
});
test('grips without the handbrake, drifts with it, and recovers', () => {
  const g = new CarPhysics();
  g.vx = 25;
  let mg = 0;
  run(g, 1.5, (t, c) => {
    mg = Math.max(mg, Math.abs(c.driftAngle));
    return I({ throttle: 0.5, steer: 0.7 });
  });
  const d = new CarPhysics();
  d.vx = 25;
  let md = 0;
  run(d, 1.6, (t, c) => {
    md = Math.max(md, Math.abs(c.driftAngle));
    return I({ throttle: 1, steer: 0.9, handbrake: t < 0.55 ? 1 : 0 });
  });
  console.log('  grip', (mg * 57.3).toFixed(0), 'drift', (md * 57.3).toFixed(0), 'deg');
  assert.ok(md > 0.3 && md < 1.4, `${md}`);
  assert.ok(md > mg * 1.8);
  run(d, 2.5, I({ throttle: 0.6 }));
  assert.ok(Math.abs(d.driftAngle) < 0.12, `${d.driftAngle}`);
});
test('never passes through a wall, even at 250 km/h', () => {
  const w = new Colliders();
  w.segment(50, -100, 50, 100, 'wall');
  for (const ang of [0, 0.3, 0.8]) {
    const c = new CarPhysics();
    c.reset(0, 0, ang);
    c.vx = 70 * Math.cos(ang);
    c.vz = 70 * Math.sin(ang);
    run(c, 3, I({ throttle: 1, nitro: 1 }), { colliders: w });
    assert.ok(c.x < 50, `${ang}: ${c.x}`);
  }
});
test('random inputs never produce invalid state', () => {
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const w = { colliders: new Colliders() };
  for (let i = 0; i < 40; i++) w.colliders.post(rnd() * 200 - 100, rnd() * 200 - 100, 0.5, 't');
  const c = new CarPhysics();
  let i = I();
  for (let k = 0; k < 60 * 120; k++) {
    if (k % 20 === 0)
      i = I({
        throttle: rnd(),
        brake: rnd() > 0.8 ? 1 : 0,
        steer: rnd() * 2 - 1,
        handbrake: rnd() > 0.85 ? 1 : 0,
        nitro: rnd() > 0.7 ? 1 : 0,
      });
    c.update(1 / 60, i, w);
    assert.ok([c.x, c.z, c.h, c.vx, c.vz, c.r, c.rpm].every(Number.isFinite));
    assert.ok(c.speed < 95 && Math.abs(c.r) < 8, `${c.speed} ${c.r}`);
  }
});
test('road lookups agree both ways', () => {
  for (let s = 5; s < spine.length - 5; s += 13)
    for (const lat of [-6, 0, 6]) {
      const p = spine.at(s, lat),
        q = spine.project(p.x, p.z);
      assert.ok(Math.abs(q.s - s) < 0.8 && Math.abs(q.lat - lat) < 0.2, `${s} ${lat} -> ${q.s} ${q.lat}`);
    }
});
test('no building stands on the carriageway', () => {
  const w = new Colliders();
  map.buildings.forEach((b) => w.polygon(b.p, b.id));
  const bad = new Set();
  for (let s = 0; s < spine.length; s += 1)
    for (const lat of [-HALF, 0, HALF]) {
      const p = spine.at(s, lat);
      w.query(p.x, p.z, 1, (a, b, c, o) => bad.add(o.tag));
    }
  assert.deepEqual([...bad], []);
});
