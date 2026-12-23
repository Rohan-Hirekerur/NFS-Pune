import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Music, TRACKS, LAP } from '../src/game/music.js';
import { Choices } from '../src/game/choices.js';
const root = path.join(import.meta.dirname, '..'),
  turn = () => new Promise((r) => setTimeout(r, 5));
// as much of an audio context as the music needs. log: what was started, from which second
function sound() {
  const log = [],
    c = {
      currentTime: 0,
      log,
      playing: new Set(),
      decodeAudioData: async (b) => ({ from: b }),
      destination: {},
      createGain: () => ({
        gain: {
          value: 0,
          cancelScheduledValues() {},
          setTargetAtTime(v) {
            this.goal = v;
          },
        },
        connect(to) {
          this.to = to;
        },
        disconnect() {},
      }),
      createBufferSource: () => {
        const s = {
          connect(g) {
            this.g = g;
          },
          disconnect() {},
          start(_, at) {
            log.push([this.buffer.from, at]);
            c.playing.add(this);
          },
          stop() {
            c.playing.delete(this);
          },
        };
        return s;
      },
    };
  return c;
}
const heard = (c) => [...c.playing].filter((s) => s.g.gain.goal > 0).map((s) => s.buffer.from);
const fake = (t) => {
  const real = globalThis.fetch,
    asked = [];
  globalThis.fetch = async (u) => {
    asked.push(u);
    return { ok: !u.includes('gone'), arrayBuffer: async () => u };
  };
  t.after(() => {
    globalThis.fetch = real;
  });
  return asked;
};

test('one track at a time, and each goes on where it stopped', async (t) => {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({ menu: { file: 'a', loop: 10, gain: 1 }, drive: { file: 'b', loop: 20, gain: 1 } });
  m.start(c);
  await tick();
  assert.deepEqual(c.log, [], 'silent until the player’s choices are known');
  m.tune({ menu: 0.5, drive: 0.5 });
  await tick();
  assert.deepEqual(heard(c), ['a']);
  assert.deepEqual(c.log[0], ['a', LAP]);
  c.currentTime = 13;
  m.play('drive');
  await tick();
  assert.deepEqual(heard(c), ['b']);
  t.mock.timers.tick(1200);
  assert.equal(c.playing.size, 1, 'the other one ends after its fade');
  c.currentTime = 15;
  m.play('menu');
  await tick();
  assert.deepEqual(heard(c), ['a']);
  assert.ok(Math.abs(c.log.at(-1)[1] - (LAP + 3)) < 1e-6, 'goes on after 13 seconds of a loop of 10');
});
test('volume zero stops a track, and setting the driving music lets it be heard for a moment', async (t) => {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({ menu: { file: 'a', loop: 10, gain: 1 }, drive: { file: 'b', loop: 20, gain: 1 } });
  m.tune({ menu: 0.5, drive: 0.5 });
  m.start(c);
  await tick();
  m.sample('drive');
  await tick();
  assert.deepEqual(heard(c), ['b']);
  t.mock.timers.tick(8000);
  await tick();
  assert.deepEqual(heard(c), ['a']);
  m.tune({ menu: 0, drive: 0.5 });
  t.mock.timers.tick(1200);
  assert.equal(c.playing.size, 0);
});
test('a missing file leaves the game silent instead of broken', async (t) => {
  fake(t);
  const c = sound(),
    m = new Music({ menu: { file: 'gone', loop: 1, gain: 1 } });
  m.tune({ menu: 1 });
  m.start(c);
  await turn();
  assert.equal(c.playing.size, 0);
});
test('the tracks are there, small enough, and their files hold the loop with something to spare on both sides', () => {
  for (const t of Object.values(TRACKS)) {
    const b = fs.readFileSync(path.join(root, 'public', t.file));
    assert.ok(b.length < 3e6, `${t.file} is ${b.length} bytes`);
    const seconds = (b.length * 8) / (t.file.includes('rain') ? 128e3 : 160e3);
    assert.ok(
      seconds > t.loop + LAP * 2 - 0.05 && seconds < t.loop + LAP * 2 + 0.2,
      `${t.file}: ${seconds} s for a loop of ${t.loop}`,
    );
  }
});
test('music volumes are kept, and nonsense is not', () => {
  const P = [{ id: 'one', own: 'one' }],
    kept = (o) => ({
      get: () => o,
      set(v) {
        Object.assign(o, v);
      },
    }),
    s = kept({}),
    a = new Choices(P, s);
  assert.ok(a.menuMusic > 0 && a.driveMusic > 0);
  a.set({ driveMusic: 0 });
  assert.equal(new Choices(P, s).driveMusic, 0);
  assert.ok(new Choices(P, kept({ menuMusic: 'loud' })).menuMusic > 0);
});
