// The controller, without a controller: made-up button states go in, and pedals, menu steps and shakes are checked
import test from 'node:test';
import assert from 'node:assert/strict';
// what the page hears, so that keys can be pressed here
const heard = {};
globalThis.addEventListener = (n, f) => (heard[n] ??= []).push(f);
globalThis.innerWidth ??= 1000;
globalThis.innerHeight ??= 500;
const { Pad, B, choose, curve, nearest } = await import('../src/game/pad.js'),
  { Input } = await import('../src/game/input.js'),
  { Touch } = await import('../src/game/touch.js');
const make = (o = {}) => ({
  connected: true,
  mapping: 'standard',
  id: 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)',
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })),
  ...o,
});
const press = (g, i, v = 1) => (g.buttons[i] = { value: v, pressed: v > 0.1 }),
  rig = (o) => {
    const g = make(o),
      p = new Pad(() => [null, g]);
    return { g, p, input: new Input(() => {}, null, p) };
  };
const run = (r, t) => {
  let s;
  for (let i = 0; i < t * 60; i++) {
    r.p.poll();
    s = r.input.update(1 / 60);
  }
  return s;
};
test('picks the controller with a known layout, and copes with none', () => {
  const a = make({ mapping: '' }),
    b = make(),
    c = make({ mapping: '', buttons: a.buttons.slice(0, 4) });
  assert.equal(choose([null, a, b]), b);
  assert.equal(choose([a, null]), a);
  assert.equal(choose([c]), null);
  assert.equal(choose(null), null);
  assert.equal(choose([make({ connected: false })]), null);
});
test('triggers are progressive, and each button does its job', () => {
  const r = rig();
  press(r.g, B.r2, 0.4);
  let s = run(r, 1);
  assert.ok(Math.abs(s.throttle - 0.4) < 0.01 && s.brake === 0);
  press(r.g, B.r2, 0);
  press(r.g, B.l2, 0.7);
  s = run(r, 1);
  assert.ok(Math.abs(s.brake - 0.7) < 0.01 && s.throttle < 0.01);
  for (const [b, does] of [
    [B.circle, 'drift'],
    [B.square, 'handbrake'],
  ]) {
    press(r.g, b);
    s = run(r, 0.1);
    assert.deepEqual([s.drift, s.handbrake], does === 'drift' ? [1, 0] : [0, 1]);
    press(r.g, b, 0);
    s = run(r, 0.1);
    assert.deepEqual([s.drift, s.handbrake], [0, 0]);
  }
  press(r.g, B.cross);
  assert.equal(run(r, 0.1).nitro, 1);
  press(r.g, B.cross, 0);
  assert.equal(run(r, 0.1).nitro, 0);
  assert.equal(r.input.lookBack(), false);
  press(r.g, B.r3);
  r.p.poll();
  assert.equal(r.input.lookBack(), true);
});
test('the car is told whether the brake is a trigger, or a key that knows only all or nothing', () => {
  const r = rig();
  press(r.g, B.l2, 1);
  assert.equal(run(r, 0.1).blunt, false, 'a trigger, also when it is right down');
  press(r.g, B.l2, 0.4);
  r.input.down.add('KeyS');
  assert.equal(run(r, 0.1).blunt, true, 'a key');
  r.input.down.clear();
  assert.equal(run(r, 0.1).blunt, false, 'the trigger again');
});
test('steering is fine in the middle, full at the end, and a worn stick does not pull', () => {
  assert.equal(curve(0.08), 0);
  assert.ok(curve(0.12) < 0.02);
  assert.equal(curve(1), 1);
  assert.equal(curve(-1), -1);
  const r = rig();
  r.g.axes[0] = 0.07;
  assert.equal(run(r, 1).steer, 0);
  r.g.axes[0] = -1;
  assert.equal(run(r, 0.1).steer, -1);
  r.g.axes[0] = 0;
  assert.equal(run(r, 1).steer, 0);
  // left and right on the cross change the song, so they must not touch the wheel
  press(r.g, B.right);
  assert.equal(run(r, 1).steer, 0);
});
test('the right stick turns the view smoothly and it comes back', () => {
  const r = rig();
  r.g.axes[2] = 1;
  r.p.poll();
  const a = r.input.look(1 / 60, 20).yaw;
  assert.ok(a > 0 && a < 1);
  let v;
  for (let i = 0; i < 60; i++) v = r.input.look(1 / 60, 20).yaw;
  assert.ok(v > 2.5);
  r.g.axes[2] = 0;
  v = r.input.look(1 / 60, 20).yaw;
  assert.ok(v > 1.5, 'no jump');
  for (let i = 0; i < 120; i++) v = r.input.look(1 / 60, 20).yaw;
  assert.ok(Math.abs(v) < 0.01);
});
test('a press counts once, and the press that chose Drive does not fire the nitro', () => {
  const r = rig();
  press(r.g, B.cross);
  r.p.poll();
  assert.ok(r.p.hit(B.cross));
  r.p.poll();
  assert.ok(!r.p.hit(B.cross));
  r.p.spend();
  assert.equal(run(r, 0.5).nitro, 0);
  press(r.g, B.cross, 0);
  run(r, 0.1);
  press(r.g, B.cross);
  assert.equal(run(r, 0.1).nitro, 1);
});
test('a controller that goes away is noticed once and lets go of the pedals', () => {
  const g = make();
  let l = [g];
  const p = new Pad(() => l),
    input = new Input(() => {}, null, p),
    r = { g, p, input };
  press(g, B.r2);
  assert.equal(run(r, 1).throttle, 1);
  l = [null];
  p.poll();
  assert.ok(p.lost && !p.on);
  p.poll();
  assert.ok(!p.lost);
  for (let i = 0; i < 60; i++) input.update(1 / 60);
  assert.equal(input.state.throttle, 0);
});
test('a controller without a known layout never turns the view by itself', () => {
  const r = rig({ mapping: '', axes: [0, 0, -1, -1] });
  assert.equal(r.p.poll(), false);
  assert.equal(r.input.look(1 / 60, 20).yaw, 0);
});
test('menus: one step per push, repeats while held', () => {
  const r = rig(),
    n = (t) => {
      let k = 0;
      for (let i = 0; i < t * 60; i++) {
        r.p.poll();
        if (r.p.step(1 / 60)) k++;
      }
      return k;
    };
  press(r.g, B.down);
  assert.equal(n(0.3), 1);
  assert.ok(n(0.7) >= 4);
  press(r.g, B.down, 0);
  assert.equal(n(0.2), 0);
  r.g.axes[0] = 0.9;
  r.p.poll();
  assert.equal(r.p.step(1 / 60), 'right');
});
test('menus: moves to the neighbour, not to something far away', () => {
  const at = (x, y) => ({ x, y, w: 90, h: 40 }),
    grid = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) grid.push(at(x * 100, y * 50));
  const go = { x: 0, y: 160, w: 290, h: 50 },
    car = { x: 600, y: 120, w: 120, h: 40 },
    all = [...grid, go, car];
  const m = (i, dx, dy) => nearest(all[i], all, dx, dy);
  assert.equal(m(0, 1, 0), 1);
  assert.equal(m(0, 0, 1), 3);
  assert.equal(m(4, 0, -1), 1);
  assert.equal(m(4, -1, 0), 3);
  assert.equal(m(7, 0, 1), 9);
  assert.equal(m(9, 0, -1), 7);
  assert.equal(m(8, 1, 0), 10);
  assert.equal(m(10, -1, 0), 8);
  assert.equal(m(0, -1, 0), -1);
  assert.equal(m(0, 0, -1), -1);
});
test('a hard hit is not cut short by a soft shake', () => {
  const got = [],
    r = rig({ vibrationActuator: { playEffect: (k, e) => (got.push(e.strongMagnitude), Promise.resolve()) } });
  r.p.poll();
  r.p.shake(1, 1, 300, 0);
  assert.equal(got.length, 0, 'only while the controller is in use');
  r.p.used = true;
  r.p.shake(0.9, 0.5, 300, 0);
  r.p.shake(0.1, 0.1, 100, 50);
  r.p.shake(0.1, 0.1, 100, 400);
  assert.deepEqual(got, [0.9, 0.1]);
});
test('sideways stays in the row, even when a button of another row is closer', () => {
  const on = { x: 640, y: 60, w: 70, h: 44 },
    minus = { x: 400, y: 130, w: 50, h: 44 },
    plus = { x: 720, y: 130, w: 50, h: 44 },
    l = [on, minus, plus];
  assert.equal(nearest(plus, l, -1, 0), 1);
  assert.equal(nearest(minus, l, 1, 0), 2);
  assert.equal(nearest(plus, l, 0, -1), 0);
});

test('the cross: down is the horn, up the headlamps, and neither does anything else', () => {
  const asked = [],
    r = rig();
  r.input.onAction = (a) => asked.push(a);
  for (const [b, does] of [
    [B.down, 'horn'],
    [B.up, 'dip'],
  ]) {
    press(r.g, b);
    const s = run(r, 0.5);
    assert.deepEqual([s.horn, s.dip], does === 'horn' ? [1, 0] : [0, 1]);
    assert.equal(s.steer + s.throttle + s.brake + s.nitro + s.drift + s.handbrake, 0);
    press(r.g, b, 0);
    run(r, 0.1);
    assert.deepEqual([r.input.state.horn, r.input.state.dip], [0, 0]);
  }
  assert.deepEqual(asked, []);
});
test('the left stick pressed in and held puts the car back on the road, once, and a short press does not', () => {
  const asked = [],
    r = rig();
  r.input.onAction = (a) => asked.push(a);
  press(r.g, B.l3);
  run(r, 0.4);
  press(r.g, B.l3, 0);
  run(r, 0.1);
  assert.deepEqual(asked, []);
  press(r.g, B.l3);
  run(r, 2);
  assert.deepEqual(asked, ['reset']);
});

// One picture after another, with the gears asked for in each
const gears = (r, manual, n = 1) =>
  Array.from({ length: n }, () => {
    r.p.poll();
    return r.input.update(1 / 60, manual).shift;
  });
test('L1 and R1 change gear with the manual gearbox, once for each press, and do nothing else', () => {
  const r = rig();
  for (const [b, way] of [
    [B.r1, 1],
    [B.l1, -1],
  ]) {
    press(r.g, b);
    assert.deepEqual(gears(r, true, 4), [way, 0, 0, 0]);
    assert.equal(r.input.state.handbrake + r.input.state.drift, 0);
    assert.equal(r.input.lookBack(), false);
    press(r.g, b, 0);
    assert.deepEqual(gears(r, true, 2), [0, 0]);
  }
  press(r.g, B.r3);
  gears(r, true);
  assert.equal(r.input.lookBack(), true);
});
test('with an automatic they do nothing, so that a thumb looking for a gear pulls no handbrake', () => {
  const r = rig();
  press(r.g, B.r1);
  press(r.g, B.l1);
  r.input.change(1);
  assert.deepEqual(gears(r, false, 3), [0, 0, 0]);
  assert.equal(r.input.state.handbrake + r.input.state.drift, 0);
  assert.equal(r.input.lookBack(), false);
  // nothing is left over for later
  assert.deepEqual(gears(r, true, 2), [0, 0]);
});
test('Space is the handbrake, F and J drift: one beside the arrows, one beside W A S D', () => {
  heard.keydown = [];
  heard.keyup = [];
  globalThis.document ??= {}; // asked which button has the focus
  const p = new Pad(() => []),
    input = new Input(() => {}, null, p),
    key = (on, code) => heard[on].forEach((f) => f({ code, preventDefault() {} }));
  for (const [code, want] of [
    ['Space', [0, 1]],
    ['KeyF', [1, 0]],
    ['KeyJ', [1, 0]],
  ]) {
    key('keydown', code);
    let s = input.update(1 / 60);
    assert.deepEqual([s.drift, s.handbrake], want, code);
    key('keyup', code);
    s = input.update(1 / 60);
    assert.deepEqual([s.drift, s.handbrake], [0, 0], code);
  }
});
test('E is a gear up and Q a gear down, however long they are held', () => {
  heard.keydown = [];
  const p = new Pad(() => []),
    input = new Input((a) => (a === 'up' || a === 'down') && input.change(a === 'up' ? 1 : -1), null, p),
    r = { p, input },
    key = (code, repeat = false) => heard.keydown.forEach((f) => f({ code, repeat, preventDefault() {} }));
  gears(r, true);
  for (const [code, way] of [
    ['KeyE', 1],
    ['KeyQ', -1],
  ]) {
    key(code);
    key(code, true);
    key(code, true);
    assert.deepEqual(gears(r, true, 2), [way, 0]);
  }
  key('KeyE');
  key('KeyE');
  assert.deepEqual(gears(r, true, 2), [2, 0]);
});
test('the gear buttons on the screen work as the finger lands, and leave the steering thumb alone', () => {
  const list = () => ({ all: new Set(), add(c) { this.all.add(c); }, remove(c) { this.all.delete(c); }, toggle() {} }), // prettier-ignore
    on = {},
    part = (o = {}) => ({ style: {}, classList: list(), hidden: false, firstElementChild: { style: {} }, ...o }),
    lever = (g) => {
      const l = part({ dataset: { g } });
      l.closest = (s) => (s === '.lever,.track' ? l : null);
      return l;
    },
    sign = (k) => {
      const l = part({ dataset: { k } });
      l.classList.toggle = (n, v) => l.classList.all[v ? 'add' : 'delete'](n);
      l.closest = (s) => (s === '.sign' ? l : null);
      return l;
    },
    signs = [sign('horn'), sign('dip')],
    up = lever('up'),
    song = lever('next'),
    down = lever('down'),
    parts = { '.stick': part(), '.hint': part(), '.levers': part({ hidden: true, children: [up, down] }) },
    el = part({
      querySelector: (s) => parts[s],
      querySelectorAll: (s) => (s === '.sign' ? signs : []),
      addEventListener: (n, f) => (on[n] = f),
    });
  let html = '';
  globalThis.document = {
    createElement: () => ({
      content: { firstElementChild: el },
      set innerHTML(v) {
        html = v;
      },
    }),
  };
  const got = [],
    touch = new Touch({ append() {} }, (a) => got.push(a)),
    street = { closest: () => null },
    at = (n, id, target, x) => on[n]({ pointerId: id, target, clientX: x, clientY: 300, preventDefault() {} });
  delete globalThis.document;
  assert.ok(html.includes('data-g="up"') && html.includes('data-g="down"'));
  // hidden until the gearbox is manual
  const input = new Input(() => {}, touch, new Pad(() => []));
  input.update(1 / 60, false);
  assert.equal(parts['.levers'].hidden, true);
  input.update(1 / 60, true);
  assert.equal(parts['.levers'].hidden, false);
  at('pointerdown', 1, street, 100);
  at('pointermove', 1, street, 150);
  const steer = touch.state.steer;
  assert.ok(steer > 0.5);
  at('pointerdown', 2, up, 240);
  assert.deepEqual(got, ['up']);
  at('pointermove', 2, up, 200);
  assert.ok(touch.state.steer === steer && touch.fingers.size === 1 && up.classList.all.has('on'));
  at('pointerup', 2, up, 200);
  assert.ok(touch.state.steer === steer && !up.classList.all.has('on'));
  at('pointerdown', 3, down, 240);
  assert.deepEqual(got, ['up', 'down']);
  assert.ok(html.includes('data-g="before"') && html.includes('data-g="next"'));
  at('pointerdown', 4, song, 400);
  assert.deepEqual(got, ['up', 'down', 'next']);
  assert.ok(touch.state.steer === steer && touch.fingers.size === 1);
  // the horn and the headlamps work for as long as the finger stays, wherever it slips to
  assert.ok(html.includes('data-k="horn"') && html.includes('data-k="dip"'));
  for (const [i, k] of ['horn', 'dip'].entries()) {
    at('pointerdown', 5, signs[i], 40);
    at('pointermove', 5, signs[i], 90);
    assert.equal(touch.state[k], 1, k);
    assert.equal(input.update(1 / 60)[k], 1, k);
    assert.ok(signs[i].classList.all.has('on') && touch.state.steer === steer);
    at('pointerup', 5, signs[i], 90);
    assert.equal(touch.state[k], 0, k);
    assert.ok(!signs[i].classList.all.has('on'));
  }
  touch.beam(true);
  assert.ok(signs[1].classList.all.has('lit') && !signs[0].classList.all.has('lit'));
});
