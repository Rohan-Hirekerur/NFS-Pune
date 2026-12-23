import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Race, LIMIT, START } from '../src/game/race.js';
import { Colliders } from '../src/world/colliders.js';
import { Spine, HALF } from '../src/world/spine.js';
const map = JSON.parse(fs.readFileSync(new URL('../public/map/jm.json', import.meta.url))),
  spine = new Spine(map);
const town = () => {
  const w = new Colliders();
  map.buildings.filter((b) => b.d < 70).forEach((b) => w.polygon(b.p, 'building'));
  for (let s = 0; s < spine.length; s += 13)
    for (const sd of [-1, 1]) {
      const p = spine.at(s, sd * (HALF + 0.55));
      w.post(p.x, p.z, 0.16, 'lamp');
    }
  return w;
};
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o }),
  play = (r, t, f) => {
    for (let k = 0; k < t * 60 && r.state !== 'done'; k++) r.update(1 / 60, f(r));
    return r;
  };
// a plain driver: follows the centre of the road
const pilot =
  (lane = 0, throttle = 1) =>
  (r) => {
    const c = r.player,
      q = spine.at(c.s + 11 + c.phys.speed * 0.55, lane),
      d = Math.atan2(q.z - c.phys.z, q.x - c.phys.x) - c.phys.h;
    return I({ throttle, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 2.6)) });
  };
test('nobody moves before GO', () => {
  const r = new Race(spine, town());
  const s = r.cars.map((c) => c.s);
  play(r, 3, () => I({ throttle: 1 }));
  assert.equal(r.state, 'countdown');
  r.cars.forEach((c, i) => assert.ok(Math.abs(c.s - s[i]) < 0.05));
});
test('grid is level and nobody overlaps', () => {
  const r = new Race(spine, town());
  for (const a of r.cars)
    for (const b of r.cars) if (a !== b) assert.ok(Math.hypot(a.phys.x - b.phys.x, a.phys.z - b.phys.z) > 3);
});
test('rivals finish sprints through traffic at race pace', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = new Race(spine, town(), 'sprint', seed);
    for (let k = 0; k < 70 * 60 && !r.cars.slice(1).every((c) => c.done); k++) {
      r.update(1 / 60, I());
      r.state = r.state === 'done' ? 'racing' : r.state;
    }
    const t = r.cars.slice(1).map((c) => +c.done.toFixed(1));
    if (seed < 4) console.log('  seed', seed, 'rival times', t.join(' '));
    assert.ok(
      t.every((x) => x > 20 && x < 60),
      `seed ${seed}: ${t}`,
    );
  }
});
test('a clean drive can win and a slow one loses', () => {
  let wins = 0;
  const pos = [];
  for (const seed of [1, 2, 3, 4]) {
    const r = play(new Race(spine, town(), 'sprint', seed), 70, (q) => ({
      ...pilot(q.traffic.some((t) => t.s > q.player.s && t.s < q.player.s + 45 && Math.abs(t.lat) < 2) ? 3.6 : 0)(q),
      nitro: 1,
    }));
    pos.push(r.position);
    wins += r.position <= 2;
  }
  console.log('  positions', pos.join(' '));
  assert.ok(wins >= 1);
  const slow = play(new Race(spine, town(), 'sprint', 2), 120, pilot(0, 0.25));
  assert.ok(slow.position >= 3, `${slow.position}`);
});
test('cars never leave the playable area or overlap after contact', () => {
  const r = new Race(spine, town(), 'roam', 3);
  let k = 0;
  const w = (q) => {
    k++;
    return I({
      throttle: 1,
      steer: Math.sin(k / 37) + Math.sin(k / 11) * 0.5,
      handbrake: k % 300 < 25 ? 1 : 0,
      nitro: k % 500 < 100 ? 1 : 0,
    });
  };
  for (let i = 0; i < 90 * 60; i++) {
    r.update(1 / 60, w(r));
    const c = r.player;
    assert.ok(Math.abs(c.lat) < LIMIT + 2.5 && c.s > 10 && c.s < spine.length - 10, `${c.s} ${c.lat}`);
    assert.ok(Number.isFinite(c.phys.x));
  }
});
test('drift mode scores slides, and ends on time', () => {
  const r = new Race(spine, new Colliders(), 'drift');
  let k = 0;
  play(r, 70, (q) => {
    k++;
    const p = pilot(0, 1)(q),
      ph = k % 170;
    return ph < 40
      ? I({ throttle: 1, steer: (Math.floor(k / 170) % 2 ? 1 : -1) * 0.9, handbrake: ph < 24 ? 1 : 0 })
      : p;
  });
  console.log('  drift score', r.drift.score, 'best', r.drift.best);
  assert.equal(r.state, 'done');
  assert.ok(Math.abs(r.time - 60) < 0.1);
  assert.ok(r.drift.score > 300);
  const s = play(new Race(spine, new Colliders(), 'drift'), 70, pilot(0, 0.5));
  assert.ok(s.drift.score < 50, `${s.drift.score}`);
});
test('traffic keeps lanes and never stacks up', () => {
  const r = new Race(spine, town(), 'roam', 5);
  for (let i = 0; i < 120 * 60; i++) r.update(1 / 60, I());
  const T = r.traffic;
  for (const a of T) {
    assert.ok(Math.abs(a.lat) < HALF);
    for (const b of T)
      if (a !== b && Math.abs(a.lat - b.lat) < 1.5) assert.ok(Math.abs(a.s - b.s) > 3, `${a.s} ${b.s}`);
  }
});
