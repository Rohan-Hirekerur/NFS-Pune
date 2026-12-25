// Sound without a speaker: a stand-in for the browser's audio keeps every level that the game sets
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const param = (value = 0) => ({
    value,
    setTargetAtTime(v) {
      this.value = v;
    },
    setValueAtTime(v) {
      this.value = v;
    },
    cancelScheduledValues() {},
    exponentialRampToValueAtTime() {},
  }),
  sources = [],
  node = (o = {}) => ({
    to: [],
    connect(n) {
      this.to.push(n);
      if (n) n.from = this;
      return n;
    },
    start() {},
    stop() {},
    ...o,
  }),
  // the click with which every sound file starts comes a little late, as from a real decoder
  LATE = 0.021;
class Context {
  currentTime = 0;
  sampleRate = 8000;
  destination = node();
  createGain = () => node({ gain: param(1) });
  createDynamicsCompressor = () =>
    node({ threshold: param(), ratio: param(), attack: param(), release: param(), knee: param() });
  createWaveShaper = () => node();
  createOscillator = () => node({ frequency: param() });
  createBiquadFilter = () => node({ frequency: param(), Q: param(), gain: param() });
  createDelay = () => node({ delayTime: param() });
  createStereoPanner = () => node({ pan: param() });
  createBuffer = (c, n, sampleRate) => ({ sampleRate, noise: true, getChannelData: () => new Float32Array(n) });
  createBufferSource() {
    const s = node({ playbackRate: param(1) });
    sources.push(s);
    return s;
  }
  async decodeAudioData() {
    const d = new Float32Array(8000);
    d[Math.round((MARK + LATE) * 8000)] = 1;
    return { sampleRate: 8000, getChannelData: () => d };
  }
}
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
const { Audio } = await import('../src/game/audio.js'),
  { LIMIT, MARK, REDLINE, late, row } = await import('../src/game/roar.js'),
  { scream } = await import('../src/game/squeal.js'),
  { VOICES, TYRES, CRASH } = await import('../src/game/voices.js'),
  { CARS, carById } = await import('../src/vehicle/cars.js'),
  { GIVES } = await import('../src/world/give.js'),
  { CarPhysics } = await import('../src/vehicle/physics.js');
const a = new Audio(),
  c = new Context();
a.voice('retro');
a.start(c);
await a.squeal.ready;
await a.clatter.ready;
await a.voice('retro');
await a.roar.bank.retro;
await new Promise((r) => setTimeout(r, 5));
const car = (o) => ({ k: { id: 'retro' }, mode: 'arcade', rpm: 6000, gear: 3, speed: 40, vf: 40, skid: [0, 0], wheelspin: 0, driftAngle: 0, boosting: false, ...o }), // prettier-ignore
  // some pictures one after another, 60 in a second
  drive = (o, foot = 1, n = 40) => {
    for (let i = 0; i < n; i++) {
      c.currentTime += 1 / 60;
      a.update(car(o), true, foot);
    }
  },
  // loudness of all noise that reaches above 2 kHz
  hiss = (o, foot) => {
    drive(o, foot);
    return sources
      .filter((s) => s.buffer.noise)
      .reduce((t, s) => {
        const f = s.to[0];
        return t + (f.type === 'highpass' || f.frequency.value > 2000 ? f.to[0].gain.value : 0);
      }, 0);
  };
// how often the turbo lets go of its air
const breaths = (o, foot, n) => {
  const from = sources.length;
  drive(o, foot, n);
  return sources.slice(from).filter((s) => s.buffer.noise).length;
};
test('accelerating in a gear does not hiss, at any speed', () => {
  for (const speed of [0, 5, 20, 40, 70])
    for (const rpm of [1500, 4000, 7500]) {
      const from = sources.length;
      assert.equal(hiss({ speed, rpm }), 0);
      assert.ok(sources.slice(from).every((s) => !s.buffer.noise));
    }
});
test('nitrous still does', () => {
  assert.ok(hiss({ boosting: true }) > 0.1);
  assert.equal(hiss({}), 0);
});
test('the turbo breathes out once at a change up, and only when it had pressure', (t) => {
  // the voice that is loaded has no turbo, so it borrows one
  const { v } = a.roar.now;
  a.roar.now.v = { ...v, turbo: 1 };
  t.after(() => (a.roar.now.v = v));
  drive({ rpm: 7000 }, 1, 120);
  assert.equal(breaths({ gear: 4 }), 1);
  assert.equal(breaths({ gear: 3 }), 0); // changing down
  drive({ rpm: 1800 }, 1, 120);
  assert.equal(breaths({ rpm: 1800, gear: 4 }), 0);
  drive({ rpm: 1800, gear: 3 }, 1, 120);
});
test('the engine pulls louder than it rolls, and is silent when nobody drives', () => {
  drive({}, 1);
  const pull = a.roar.level.gain.value,
    on = a.roar.pull.gain.value;
  drive({}, 0);
  assert.ok(pull > a.roar.level.gain.value && a.roar.level.gain.value > 0.1);
  assert.ok(on > 0.95 && a.roar.pull.gain.value < 0.05 && a.roar.coast.gain.value > 0.4);
  a.update(car(), false);
  assert.equal(a.roar.level.gain.value, 0);
  assert.equal(a.squeal.level.gain.value, 0);
});
test('from the driver’s seat the street is duller, the music is not', () => {
  assert.equal(a.glass.gain.value, 0);
  a.inside(true);
  assert.ok(a.glass.gain.value < -6);
  // engine, tyres, horns and crashes go through the glass, the music does not
  assert.ok(a.mine.to.includes(a.out) && a.out.to.length === 1 && a.out.to[0] === a.glass);
  const heard = (n, seen = new Set()) => n === a.glass || (!seen.has(n) && seen.add(n) && (n?.to ?? []).some((q) => heard(q, seen))); // prettier-ignore
  assert.ok(heard(a.mine));
  const song = { ...a.music.tracks.menu, buffer: {}, at: 0 };
  a.music.begin('menu', song);
  assert.ok(song.out.to.includes(c.destination) && !heard(song.out));
  a.inside(false);
  assert.equal(a.glass.gain.value, 0);
});
// Share of the pull and pitch of the loops, picture by picture
const watch = (o, n = 60) => {
  const pull = [],
    pitch = [];
  drive(o, 1, 60);
  for (let i = 0; i < n; i++) {
    drive(o, 1, 1);
    pull.push(a.roar.pull.gain.value);
    pitch.push(a.roar.now.on[0].s.playbackRate.value);
  }
  return {
    cuts: pull.filter((v, i) => v < 0.5 && pull[i - 1] >= 0.5).length,
    fall: 1 - Math.min(...pitch) / Math.max(...pitch),
  };
};
test('held at the limiter on the spot, the engine bounces and does not hold a note', () => {
  const { cuts, fall } = watch({ rpm: 7750, gear: 1, speed: 0, vf: 0 });
  assert.ok(cuts >= 8 && cuts <= 12, `${cuts} cuts in a second`);
  assert.ok(fall > 0.04 && fall < 0.12, `the revs fall by ${fall}`);
});
test('flat out at top speed no car reaches the limiter', () => {
  for (const mode of ['arcade', 'real'])
    for (const { id, spec, tune } of CARS) {
      const p = new CarPhysics(spec, { mode, tune });
      for (let i = 0; i < 50 * 60; i++) p.update(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: 0, nitro: 1 });
      assert.ok(p.rpm < p.k.redline * LIMIT, `${id} ${mode}: ${p.rpm}`);
      assert.equal(VOICES[id].red ?? REDLINE, p.k.redline, `${id}: the voice knows the red line of the car`);
      if (id === 'retro') assert.equal(watch({ rpm: p.rpm, gear: p.gear }).cuts, 0);
    }
});
test('lifting off at high revs crackles, at low revs it does not', () => {
  const bangs = (rpm) => {
    drive({ rpm }, 1, 60);
    const n = sources.length;
    drive({ rpm }, 0, 5);
    return sources.slice(n).filter((s) => !s.buffer.noise).length;
  };
  assert.ok(bangs(7300) >= 2);
  drive({ rpm: 2000 }, 1, 200);
  assert.equal(bangs(2000), 0);
});
test('all loops of an engine turn at the speed of the crankshaft, and only neighbours are heard', () => {
  for (const [id, v] of Object.entries(VOICES))
    for (const loops of [v.on, v.off]) {
      for (let i = 1; i < loops.length; i++) assert.ok(loops[i][2] > loops[i - 1][2], id);
      for (let rpm = 600; rpm < REDLINE + 200; rpm += 50) {
        const l = row(loops, rpm * v.k),
          loud = l.filter((q) => q.gain > 0),
          sum = loud.reduce((s, q) => s + q.gain, 0);
        assert.ok(loud.length >= 1 && loud.length <= 2 && sum > 0.99 && sum < 1.42, `${id} at ${rpm}: ${sum}`);
        // in step: a loop at half the revs runs twice as fast
        for (const [j, q] of l.entries()) assert.ok(Math.abs(q.rate * loops[j][2] - rpm * v.k) < 1e-6);
      }
    }
});
test('every loop holds whole turns of the engine, so that it closes without a jump', () => {
  for (const [id, v] of Object.entries(VOICES))
    for (const [, long, rpm] of [...v.on, ...v.off]) {
      const n = (long * rpm) / 120;
      assert.ok(Math.abs(n - Math.round(n)) < 0.002, `${id} ${rpm}: ${n} cycles`);
    }
});
test('every car has a voice, and the files are small', () => {
  for (const { id } of CARS) assert.ok(VOICES[id], id);
  for (const { file } of [...Object.values(VOICES), TYRES]) {
    const size = fs.statSync(new URL(`../public${file}`, import.meta.url)).size;
    assert.ok(size > 50e3 && size < 400e3, `${file}: ${size}`);
  }
  assert.ok(TYRES.pops.length > 5);
});
test('the car has a volume of its own, which leaves horns and menus alone', () => {
  const master = a.out.gain.value;
  a.volume(0.8, 0.8);
  assert.equal(a.mine.gain.value, 1);
  a.volume(0.8, 0.4);
  assert.ok(Math.abs(a.mine.gain.value - 0.25) < 1e-9);
  a.volume(0.8, 0);
  assert.equal(a.mine.gain.value, 0);
  assert.ok(a.out.gain.value > 0.5);
  for (const n of [a.roar.level, a.squeal.level, a.wind.g, a.nos.g, a.scrub.g]) assert.ok(n.to.includes(a.mine));
  a.volume(0.8, 0.8);
  assert.ok(master > 0);
});
test('setting the volume of the car lets it be heard, once and not again with every press', async () => {
  a.sample('retro');
  await new Promise((r) => setTimeout(r, 5));
  const d = a.demo;
  assert.ok(d);
  for (let i = 0; i < 40; i++) {
    c.currentTime += 1 / 60;
    a.parade();
  }
  assert.ok(a.roar.level.gain.value > 0.1);
  a.sample('retro');
  assert.equal(a.demo, d);
  a.hush();
  assert.equal(a.roar.level.gain.value, 0);
});
test('the silence that a decoder puts in front is found', async () => {
  assert.ok(Math.abs(late(await c.decodeAudioData()) - LATE) < 0.0002);
});
// What the tyres say while the real driving model drives
const heard = (list, mode) => {
  const info = { spec: {} },
    p = new CarPhysics(info.spec, { mode, tune: info.tune }),
    top = { howl: 0, lock: 0, burn: 0 };
  for (const [s, o] of list)
    for (let i = 0; i < s * 60; i++) {
      p.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o });
      if (o.listen) {
        const q = scream({ front: p.skid[0], rear: p.skid[1], spin: p.wheelspin, v: p.speed });
        for (const k in top) top[k] = Math.max(top[k], q[k].gain);
      }
    }
  return top;
};
for (const mode of ['arcade', 'real'])
  test(`tyres (${mode}): silent in an ordinary bend, howling in a slide`, () => {
    const bend = heard([[3.4, { throttle: 0.7 }], [2, { throttle: 0.35, steer: 0.3, listen: true }]], mode), // prettier-ignore
      slide = heard([[4, { throttle: 1 }], [0.6, { throttle: 0.3, steer: 1, handbrake: 1, listen: true }]], mode); // prettier-ignore
    assert.ok(Math.max(bend.howl, bend.lock, bend.burn) < 0.03, JSON.stringify(bend));
    assert.ok(slide.howl > 0.8, JSON.stringify(slide));
  });
test('full brakes are heard in the arcade mode', () => {
  const l = heard([[4, { throttle: 1 }], [1, { brake: 1, listen: true }]], 'arcade'); // prettier-ignore
  assert.ok(l.lock > 0.3 && l.howl < 0.1, JSON.stringify(l));
});
test('held on the brake, the engine revs freely', () => {
  for (const mode of ['arcade', 'real']) {
    const p = new CarPhysics({}, { mode });
    let slow = 0;
    for (let i = 0; i < 90; i++) {
      p.update(1 / 60, { throttle: 1, brake: 1, steer: 0, handbrake: 0, nitro: 0 });
      if (i === 6) slow = p.rpm;
    }
    assert.ok(slow < 4500 && p.rpm > 7400, `${mode}: ${slow} then ${p.rpm}`);
    assert.ok(p.speed < 1.5, `${mode} rolls away at ${p.speed}`);
  }
});
test('everything that gives way is heard, a hard hit louder than a soft one, a heavy thing lower than a light one', () => {
  const kinds = new Set([...Object.values(GIVES).map((g) => g.of), 'wall', 'big']),
    // the recordings that one hit plays: how loud and at what speed
    play = (of, v, at) => {
      c.currentTime += 3;
      const n = sources.length;
      a.crash(of, v, at);
      return sources.slice(n).map((s) => ({ gain: s.to[0].to[0].gain.value, rate: s.playbackRate.value }));
    },
    most = (l, k) => Math.max(...l.map((s) => s[k]));
  for (const of of kinds) {
    const [soft, hard, far] = [play(of, 3), play(of, 25), play(of, 25, { far: 40 })];
    assert.ok(soft.length && hard.length, of);
    assert.ok(most(hard, 'gain') > 1.5 * most(soft, 'gain') && most(far, 'gain') < 0.4 * most(hard, 'gain'), of);
  }
  assert.ok(most(play('sheet', 9, { kg: 20 }), 'rate') > most(play('sheet', 9, { kg: 400 }), 'rate') * 1.1);
  assert.equal(play(undefined, 9).length, 0);
});
test('no recording of a crash follows itself, and a heap of them stays a handful', () => {
  for (const [what, l] of Object.entries(CRASH)) {
    if (!Array.isArray(l) || l.length < 2) continue;
    let was = -1;
    for (let i = 0; i < 30; i++) {
      c.currentTime += 3;
      assert.equal(a.clatter._play(what, 1, 1, 0, 0, 9), 1);
      const { n } = a.clatter.last.get(what);
      assert.notEqual(n, was, what);
      was = n;
    }
  }
  c.currentTime += 3;
  let n = 0;
  for (let i = 0; i < 40; i++) {
    c.currentTime += 0.02;
    n += a.clatter.hit(['pole', 'sheet', 'glass', 'wood', 'bike', 'car'][i % 6], 9);
  }
  assert.ok(n >= 6 && a.clatter.now.length <= 10, `${n}`);
});
test('bodywork scrapes only while it touches something', () => {
  drive({ rub: 0 });
  assert.equal(a.clatter.drag.g.value, 0);
  drive({ rub: 15 });
  assert.ok(a.clatter.drag.g.value > 0.3);
  a.update(car({ rub: 15 }), false);
  assert.equal(a.clatter.drag.g.value, 0);
});
