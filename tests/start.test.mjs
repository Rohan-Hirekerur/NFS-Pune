// The start of the game: when it counts as stuck and when only as slow, what the screen says then, and that nothing it waits for can stay silent. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { watch } from '../src/start.js';
import vite from '../vite.config.js';

// A page with a clock that the test moves on
const page = ({ file = false } = {}) => {
  class El {
    constructor(tag) {
      Object.assign(this, { tag, kids: [], on: {}, textContent: '', className: '', up: null });
      this.names = new Set();
      this.classList = { add: (n) => this.names.add(n), remove: (n) => this.names.delete(n) };
    }
    append(...l) {
      for (const k of l) (this.kids.push(k), (k.up = this));
    }
    remove() {
      this.up.kids = this.up.kids.filter((k) => k !== this);
    }
    all() {
      return [this, ...this.kids.flatMap((k) => k.all())];
    }
    querySelector(tag) {
      return this.all().find((k) => k.tag === tag) ?? null;
    }
    setAttribute() {}
    focus() {}
    addEventListener(n, f) {
      this.on[n] = f;
    }
    get text() {
      return this.all()
        .map((k) => k.textContent)
        .join(' ');
    }
  }
  const boot = new El('section'),
    timers = new Map(),
    on = {},
    listen = (n, f) => (on[n] ??= []).push(f),
    p = { now: 0, reloads: 0, pads: [], boot, on };
  let n = 0;
  p.doc = {
    hidden: false,
    readyState: 'loading',
    scripts: [1],
    getElementById: () => boot,
    createElement: (t) => new El(t),
    querySelectorAll: () => [],
    addEventListener: listen,
  };
  p.win = {
    PUNE_FILE: file,
    document: p.doc,
    performance: { now: () => p.now },
    navigator: { getGamepads: () => p.pads },
    location: { reload: () => p.reloads++ },
    setInterval: (f, ms) => (timers.set(++n, { f, ms, due: p.now + ms }), n),
    clearInterval: (i) => timers.delete(i),
    addEventListener: listen,
  };
  // busy: the page has no turn in this time
  p.pass = (s, each) => {
    for (const end = p.now + s * 1000; p.now < end;) {
      p.now += 50;
      for (const t of [...timers.values()]) if (p.now >= t.due) ((t.due = p.now + t.ms), t.f());
      each?.(p.now / 1000);
    }
  };
  p.busy = (s) => (p.now += s * 1000);
  p.tell = (k, e) => on[k].forEach((f) => f(e));
  p.timers = timers;
  watch(p.win);
  p.w = p.win.startWatch;
  return p;
};
const never = () => new Promise(() => {}),
  turn = () => new Promise((r) => setTimeout(r));

test('a start that gets on, however slowly, never says that it is stuck', () => {
  const p = page();
  p.w.step('game');
  let next = 55;
  p.pass(1200, (s) => {
    assert.equal(p.w.shown, '', `at ${s} s`);
    if (s > next) ((next += 55), p.w.alive());
  });
  p.w.step('compile'); // the first visit: a shader may take long
  p.pass(110);
  assert.equal(p.w.shown, '');
});
test('a start in which nothing moves says so, with the step and what it waits for', () => {
  const p = page();
  p.w.step('menu');
  p.w.wait('the streets', never());
  p.pass(59);
  assert.equal(p.w.shown, '');
  p.pass(3);
  assert.equal(p.w.shown, 'stuck');
  assert.match(p.boot.text, /गेम अडकला आहे.*The game is stuck/);
  assert.match(p.boot.text, /Stuck · last step: menu · waiting for: the streets · 6\d s/);
});
test('a file on its way gets more time, except in the one-file version, which has them all', () => {
  for (const [file, at] of [
    [false, 120],
    [true, 60],
  ]) {
    const p = page({ file });
    p.w.step('game');
    p.w.wait('/map/pune.bin', never());
    p.pass(at - 1);
    assert.equal(p.w.shown, '');
    p.pass(3);
    assert.equal(p.w.shown, 'stuck');
    assert.match(p.boot.text, /waiting for: \/map\/pune\.bin/);
  }
});
test('the message goes away by itself when the start was only slow', async () => {
  const p = page();
  let ok;
  p.w.step('game');
  p.w.wait('the streets', new Promise((r) => (ok = r)));
  p.pass(70);
  assert.equal(p.w.shown, 'stuck');
  ok();
  await turn();
  assert.equal(p.w.shown, '');
  assert.equal(p.boot.kids.length, 0);
  assert.ok(!p.boot.names.has('halted'));
});
test('time in which the page is hidden, or busy itself, does not count', () => {
  const p = page();
  p.w.step('menu');
  p.doc.hidden = true;
  p.pass(600);
  p.doc.hidden = false;
  p.busy(300);
  p.pass(50);
  assert.equal(p.w.shown, '');
  p.pass(15);
  assert.equal(p.w.shown, 'stuck');
});
test('while the one file is being read, every part of it that arrives counts', () => {
  const p = page({ file: true });
  p.pass(900, (s) => {
    if (s % 100 === 0) p.doc.scripts.push(1);
    assert.equal(p.w.shown, '');
  });
  p.pass(130);
  assert.equal(p.w.shown, 'stuck');
  assert.match(p.boot.text, /last step: page .*one file/);
});
test('an error ends the start: the screen names it and the file it came from, and stays', async () => {
  const p = page(),
    e = new TypeError('Failed to fetch');
  p.w.step('menu');
  await p.w.wait('/areas/net.json', Promise.reject(e)).catch(() => {});
  p.w.fail(e);
  p.w.fail(new Error('a later one'));
  p.w.step('streets');
  p.w.done();
  assert.equal(p.w.shown, 'failed');
  assert.match(p.boot.text, /गेम सुरू झाला नाही.*The game did not start/);
  assert.match(p.boot.text, /last step: menu · \/areas\/net\.json: Failed to fetch/);
});
test('it speaks up when the game itself never arrives, or only half of the one file', () => {
  const p = page();
  p.tell('error', { target: { tagName: 'IMG', src: 'x.jpg' } });
  assert.equal(p.w.shown, '', 'a missing picture is no reason');
  p.tell('error', { target: { tagName: 'SCRIPT', src: '/assets/index.js' } });
  assert.equal(p.w.shown, 'failed');
  assert.match(p.boot.text, /index\.js did not arrive/);
  for (const whole of [true, false]) {
    const f = page({ file: true });
    f.w.whole = whole;
    f.doc.readyState = 'interactive';
    f.tell('readystatechange');
    assert.equal(f.w.shown, whole ? '' : 'half');
  }
});
test('without its stylesheet the page shows the message, and the game does not go on behind it', () => {
  const p = page(),
    link = { sheet: null, href: '/assets/index.css', remove: () => (link.gone = true) };
  p.doc.querySelectorAll = () => [link];
  p.pass(122);
  p.w.step('game');
  assert.equal(p.w.shown, 'stuck');
  assert.ok(link.gone);
  assert.match(p.boot.text, /index\.css did not arrive/);
});
test('the button, a key and the controller start the game again', () => {
  const stuck = () => {
    const p = page();
    p.w.step('game');
    p.pass(62);
    return p;
  };
  const a = stuck(),
    button = a.boot.querySelector('button');
  let stopped = 0;
  button.on.click({ stopPropagation: () => stopped++ });
  assert.deepEqual([a.reloads, stopped, button.disabled], [1, 1, true]);

  const b = stuck(),
    key = (code) => ({ code, preventDefault() {}, stopImmediatePropagation() {} });
  b.tell('keydown', key('KeyA'));
  assert.equal(b.reloads, 0);
  b.tell('keydown', key('Enter'));
  assert.equal(b.reloads, 1);

  const c = page(),
    cross = { pressed: true };
  c.w.step('game');
  c.pads = [null, { buttons: [cross] }];
  c.pass(63);
  assert.equal(c.reloads, 0, 'a button that was already down when the message came');
  cross.pressed = false;
  c.pass(0.2);
  cross.pressed = true;
  c.pass(0.2);
  assert.equal(c.reloads, 1);
});
test('once the game runs it is silent and leaves nothing behind', () => {
  const p = page();
  p.w.step('ready');
  p.w.done();
  assert.equal(p.timers.size, 0);
  p.tell('error', { message: 'later' });
  p.w.fail(new Error('later'));
  assert.equal(p.w.shown, '');
});
test('every text is there in both languages, and short', () => {
  for (const [k, [mr, en]] of Object.entries(page().w.SAYS)) {
    assert.match(mr, /[ऀ-ॿ]/, k);
    assert.ok(mr.length < 60 && en.length < 90, k);
  }
});
test('it stands in the page before everything that could hold it up', () => {
  const html = vite.plugins[0].transformIndexHtml.handler(fs.readFileSync('index.html', 'utf8')),
    at = (t) => html.indexOf(t);
  assert.ok(at('charset') < at('startWatch') && at('startWatch') < at('<link'));
  assert.equal(html.match(/<\/script>/g).length, 2, 'nothing in it may close its script early');
  const code = /<script>([\s\S]+?)<\/script>/.exec(html)[1],
    p = page();
  delete p.win.startWatch;
  vm.runInNewContext(code, { window: p.win }); // needs nothing from outside itself
  assert.ok(p.win.startWatch);
});

test('a city builder that fails before it is asked, or answers with rubbish, says so', async () => {
  const made = [];
  globalThis.Worker = class {
    constructor() {
      made.push(this);
    }
    postMessage() {}
  };
  try {
    const { Builder } = await import('../src/world/city/builder.js'),
      open = (b) => b.open({ id: 'a' }, new ArrayBuffer(1), new ArrayBuffer(1), {}),
      early = new Builder();
    made[0].onerror({});
    await assert.rejects(open(early), /did not start/);
    const late = new Builder(),
      answer = open(late);
    made[1].onmessageerror({});
    await assert.rejects(answer, /could not be read/);
  } finally {
    delete globalThis.Worker;
  }
});
test('in the one-file version a part that is missing or refused is an error, not silence', async () => {
  const shim = /^function shim\(\) \{[\s\S]+?^\}/m.exec(fs.readFileSync('tools/single-file.mjs', 'utf8'))[0],
    world = (blocks, Worker) => {
      class HTMLImageElement extends EventTarget {
        set src(v) {}
        get src() {
          return '';
        }
      }
      const w = { document: { readyState: 'complete', getElementById: (id) => blocks[id] ?? null }, HTMLImageElement, Worker }; // prettier-ignore
      Object.assign(w, { fetch, setTimeout, Response, Event, URL: { createObjectURL: () => 'blob:x' }, globalThis: w });
      vm.runInNewContext(`const KEYS = ['a.bin', 'p.webp', 'w.js'];(${shim})()`, w);
      return w;
    };
  const w = world({}, class {});
  await assert.rejects(w.fetch('/a.bin'), /a\.bin is missing from this file/);
  const i = new w.HTMLImageElement();
  await new Promise((ok) => {
    i.addEventListener('error', ok);
    i.src = '/p.webp';
  });
  const text = { dataset: { t: 'text/javascript' }, textContent: 'AAAA', nextSibling: {}, remove() {} },
    r = world(
      { 'f:w.js': text },
      class {
        constructor() {
          throw new Error('not from here');
        }
      },
    ),
    k = new r.Worker('/w.js');
  assert.match((await new Promise((ok) => (k.onerror = ok))).message, /not from here/);
});
