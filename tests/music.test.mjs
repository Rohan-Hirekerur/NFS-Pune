import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Music, TRACKS, LAP, PAUSED } from '../src/game/music.js';
import { Menus, Trail } from '../src/game/menus.js';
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
          setTargetAtTime(v, _, speed) {
            this.goal = v;
            this.speed = speed;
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
          start(_, at, length) {
            log.push([this.buffer.from, at]);
            this.length = length;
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
test('an opening is heard once, from its first stroke, and never again', async (t) => {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({ menu: { file: 'a', intro: 6, loop: 10, gain: 1 }, drive: { file: 'b', loop: 20, gain: 1 } });
  m.start(c);
  m.tune({ menu: 0.5, drive: 0.5 });
  await tick();
  const [first] = c.playing;
  assert.deepEqual(c.log[0], ['a', LAP]);
  assert.ok(first.g.gain.speed < 0.02, 'no fade over the first stroke');
  assert.ok(first.loopStart > 6 && Math.abs(first.loopEnd - first.loopStart - 10) < 1e-9);
  const away = async (from, to) => {
    c.currentTime = from;
    m.play('drive');
    t.mock.timers.tick(1200);
    c.currentTime = to;
    m.play('menu');
    await tick();
    return c.log.filter((l) => l[0] === 'a').at(-1)[1];
  };
  await tick();
  assert.ok(Math.abs((await away(4, 5)) - (LAP + 4)) < 1e-6, 'left during the opening: goes on there');
  // 4 seconds in, then 15 more: 19 seconds, which is 3 into the second round
  const at = await away(20, 21);
  assert.ok(Math.abs(at - (LAP + 9)) < 1e-6 && at > 6, `goes on in the part that repeats, not at ${at}`);
  assert.ok([...c.playing].find((s) => s.buffer.from === 'a').g.gain.speed > 0.1, 'and fades in');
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
test('the pause menu holds the music back, except while its volume is being set', async (t) => {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({ menu: { file: 'a', loop: 10, gain: 1 }, drive: { file: 'b', loop: 20, gain: 1 } }),
    loud = () => [...c.playing].find((s) => s.buffer.from === 'a').g.gain.goal;
  m.tune({ menu: 0.5, drive: 0.5 });
  m.start(c);
  await tick();
  assert.equal(loud(), 0.5);
  m.play('menu', 0.3);
  assert.ok(Math.abs(loud() - 0.15) < 1e-9);
  m.sample('menu');
  assert.equal(loud(), 0.5);
  t.mock.timers.tick(8000);
  await tick();
  assert.ok(Math.abs(loud() - 0.15) < 1e-9, 'and it goes back');
  m.play('menu', 1);
  assert.equal(loud(), 0.5);
});
// The screens of the game, the real way between them, and nothing drawn. Each step is heard at once: what plays, and how loud
async function screens(t) {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = globalThis.document;
  globalThis.document = { body: { dataset: {} }, activeElement: null };
  t.after(() => (globalThis.document = real));
  const c = sound(),
    m = new Music({
      menu: { file: 'm', intro: 6, loop: 10, gain: 1 },
      drive: ['a', 'b'].map((file) => ({ file, loop: 200, gain: 1 })),
    }),
    screen = { enter() {}, leave() {} },
    menus = Object.assign(Object.create(Menus.prototype), {
      trail: new Trail(),
      screens: new Proxy({}, { get: () => screen }),
      memory: new Map(),
      world: (view) => m.screen(view),
    });
  for (const k of ['paint', 'hint', 'focus', 'first', 'guard', 'sound']) menus[k] = () => {};
  menus.where = () => ({});
  menus.hud = { tip() {} };
  const settle = async () => {
      t.mock.timers.tick(1200);
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    playing = () => [...c.playing].filter((s) => s.g.gain.goal > 0).map((s) => [s.buffer.from, s.g.gain.goal]),
    to = async (f) => {
      f();
      await settle();
      return playing();
    };
  m.tune({ menu: 0.5, drive: 0.8 });
  m.start(c);
  await settle();
  return { c, m, menus, to, settle, playing };
}
test('a pause turns the driving song down and leaves it running, also behind the screens opened from it', async (t) => {
  const { c, menus, to } = await screens(t),
    low = [['a', 0.8 * PAUSED]];
  assert.ok(PAUSED >= 0.45 && PAUSED <= 0.5);
  assert.deepEqual(await to(() => menus.start('drive')), [['a', 0.8]]);
  const [song] = c.playing,
    started = c.log.length;
  c.currentTime = 9;
  assert.deepEqual(await to(() => menus.start('pause')), low);
  assert.ok(song.g.gain.speed > 0.1, 'turned down smoothly');
  for (const n of ['settings', 'garage', 'setup', 'map']) {
    assert.deepEqual(await to(() => menus.go(n)), low, n);
    assert.deepEqual(await to(() => menus.back()), low);
  }
  assert.deepEqual(await to(() => menus.back()), [['a', 0.8]], 'on the road again');
  assert.deepEqual(await to(() => menus.go('map')), low, 'the map opened while driving');
  assert.deepEqual(await to(() => menus.back()), [['a', 0.8]]);
  assert.ok([...c.playing].includes(song) && c.log.length === started, 'the same song, never started again');
});
test('the title, the main menu and what opens from it keep the track of the menus', async (t) => {
  const { c, menus, to, playing } = await screens(t),
    menu = [['m', 0.5]];
  assert.deepEqual(playing(), menu);
  assert.deepEqual(c.log[0], ['m', LAP], 'from its opening');
  assert.deepEqual(await to(() => menus.start('home')), menu);
  for (const n of ['garage', 'settings', 'map']) {
    assert.deepEqual(await to(() => menus.go(n)), menu, n);
    await to(() => menus.back());
  }
  await to(() => menus.start('drive'));
  await to(() => menus.start('pause'));
  assert.deepEqual(await to(() => menus.start('home')), menu, 'out of the pause menu to the main menu');
});
test('a game that opens again on the pause screen has the driving song, turned down', async (t) => {
  const { menus, to } = await screens(t);
  assert.deepEqual(await to(() => (menus.start('pause'), menus.go('settings'))), [['a', 0.8 * PAUSED]]);
});
test('setting a volume from the pause menu is heard as it will be, and then the pause is quiet again', async (t) => {
  const { m, menus, to, settle, playing } = await screens(t),
    low = [['a', 0.8 * PAUSED]],
    over = async () => {
      t.mock.timers.tick(7000);
      await settle();
      return playing();
    };
  await to(() => menus.start('drive'));
  await to(() => menus.start('pause'));
  await to(() => menus.go('settings'));
  assert.deepEqual(await to(() => m.sample('drive')), [['a', 0.8]], 'the real level on the road');
  assert.deepEqual(await over(), low);
  assert.deepEqual(await to(() => m.sample('menu')), [['m', 0.5]]);
  assert.deepEqual(await over(), low);
  await to(() => m.sample('drive'));
  assert.deepEqual(await to(() => menus.start('drive')), [['a', 0.8]], 'driving on does not wait for the sample');
  assert.deepEqual(await over(), [['a', 0.8]]);
});
test('a song that ends during a pause is followed by the next one, turned down too', async (t) => {
  const { c, menus, to, settle, playing } = await screens(t);
  await to(() => menus.start('drive'));
  await to(() => menus.start('pause'));
  const [song] = c.playing;
  c.playing.delete(song);
  song.onended();
  await settle();
  assert.deepEqual(playing(), [['b', 0.8 * PAUSED]]);
});
test('the game tells the music every change of screen, skips songs only on the road, and is silent out of sight', () => {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8'),
    main = read('src/main.js');
  assert.match(main, /audio\.music\.screen\(view\)/);
  const act = main.slice(main.indexOf('const onAction'));
  assert.ok(act.indexOf("if (S.view !== 'drive') return;") < act.indexOf("audio.music.skip('drive'"));
  assert.match(main, /audio\.hide\(document\.hidden\)/);
  assert.match(read('src/game/audio.js'), /if \(on\) this\.ctx\?\.suspend\(\)/);
});
test('songs take turns: each to its end, once, and a new game begins with the one that was not heard last', async (t) => {
  const asked = fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    open = async (last) => {
      const c = sound(),
        known = [],
        m = new Music({
          menu: { file: 'a', loop: 10, gain: 1 },
          drive: [
            { file: 'b', loop: 20, gain: 1 },
            { file: 'c', loop: 30, gain: 1 },
          ],
        });
      m.follow('drive', last, (song, fresh) => known.push(song.file + (fresh ? '' : ' goes on')));
      m.tune({ menu: 0.5, drive: 0.5 });
      m.start(c);
      m.play('drive');
      await tick();
      return { c, m, known };
    },
    { c, m, known } = await open(''),
    [b] = c.playing;
  assert.deepEqual(heard(c), ['b']);
  assert.ok(!b.loop && Math.abs(b.length - 20) < 1e-9, 'from the first sound to the last');
  assert.ok(b.g.gain.speed < 0.02, 'the first word is not faded over');
  // a pause in the middle is not an end
  c.currentTime = 5;
  m.play('menu');
  t.mock.timers.tick(1200);
  b.onended();
  m.play('drive');
  await tick();
  const [again] = [...c.playing].filter((s) => s.buffer.from === 'b');
  assert.ok(Math.abs(c.log.at(-1)[1] - (LAP + 5)) < 1e-6 && Math.abs(again.length - 15) < 1e-6);
  t.mock.timers.tick(1200);
  c.playing.delete(again);
  again.onended();
  await tick();
  assert.deepEqual(heard(c), ['c']);
  assert.deepEqual(c.log.at(-1), ['c', LAP]);
  const [last] = c.playing;
  c.playing.delete(last);
  last.onended();
  await tick();
  assert.deepEqual(c.log.at(-1), ['b', LAP], 'and round again, from the beginning');
  assert.equal(asked.filter((f) => f === 'b').length, 2, 'a song that is over does not stay in memory');
  assert.deepEqual(known, ['b', 'b goes on', 'c', 'b'], 'and the game is told, so that it can show the name');
  assert.deepEqual(heard((await open('b')).c), ['c']);
  assert.deepEqual(heard((await open('gone long ago')).c), ['b']);
});
test('the player skips to the next song and back, also faster than a song can be unpacked', async (t) => {
  fake(t);
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({
      drive: ['a', 'b', 'c'].map((file) => ({ file, loop: 20, gain: 1 })),
      menu: { file: 'm', loop: 9, gain: 1 },
    }),
    unpacked = () => m.songs.drive.filter((s) => s.buffer).map((s) => s.file);
  m.tune({ menu: 0.5, drive: 0.5 });
  m.start(c);
  m.play('drive');
  await tick();
  c.currentTime = 7;
  assert.equal(m.skip('drive').file, 'b', 'its name is known at once');
  assert.deepEqual(heard(c), [], 'the last one stops at once');
  await tick();
  assert.deepEqual(heard(c), ['b']);
  assert.equal(m.skip('drive', -1).file, 'a');
  await tick();
  assert.deepEqual(c.log.at(-1), ['a', LAP], 'from its beginning, not from where it was left');
  assert.equal(m.skip('drive', -1).file, 'c', 'round the other way');
  m.skip('drive');
  m.skip('drive');
  await tick();
  assert.deepEqual(heard(c), ['b'], 'only the last one asked for is heard');
  assert.deepEqual(unpacked(), ['b'], 'and only that one stays in memory');
  m.skip('drive');
  m.skip('drive', -1);
  await tick();
  assert.deepEqual(heard(c), ['b'], 'there and back');
  assert.equal(m.skip('menu').file, 'm', 'a track that is alone goes on');
});
test('a song that is wanted while it is being unpacked is heard as soon as it is ready', async (t) => {
  fake(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    },
    c = sound(),
    m = new Music({ menu: { file: 'm', loop: 9, gain: 1 }, drive: { file: 'a', loop: 20, gain: 1 } });
  m.tune({ menu: 0.5, drive: 0.5 });
  m.start(c);
  await tick();
  t.mock.timers.tick(2600); // now the driving song is fetched ahead of time
  m.play('drive');
  await tick();
  assert.deepEqual(heard(c), ['a']);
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
  for (const t of Object.values(TRACKS).flat()) {
    const b = fs.readFileSync(path.join(root, 'public', t.file));
    assert.ok(b.length < 3.5e6, `${t.file} is ${b.length} bytes`);
    const seconds = (b.length * 8) / 160e3,
      played = (t.intro ?? 0) + t.loop;
    assert.ok(
      seconds > played + LAP * 2 - 0.05 && seconds < played + LAP * 2 + 0.2,
      `${t.file}: ${seconds} s for ${played}`,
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
