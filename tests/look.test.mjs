// The looks behind `?tone=` (src/render/look.js): today's picture stays as it is, and the others are as bright, never turn round, and keep the colour of neon and lamps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FOOT, LOOKS, PEAK, SIZE, look, lookNamed, place, table } from '../src/render/look.js';
const names = Object.keys(LOOKS),
  others = names.filter((n) => n !== 'aces'),
  clip = (o) => o.map((v) => Math.min(1, Math.max(0, v))),
  times = (c, v) => c.map((q) => q * v),
  luma = ([r, g, b]) => r * 0.299 + g * 0.587 + b * 0.114,
  apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) * 255,
  // how much light the screen sends out for a value
  shines = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  // from dark to bright in even steps of exposure
  ramp = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from * (to / from) ** (i / n)),
  colours = {
    grey: [1, 1, 1],
    red: [1, 0, 0],
    green: [0, 1, 0],
    blue: [0, 0, 1],
    sodium: [1, 0.4, 0.107],
    pink: [1, 0.05, 0.45],
    shop: [1, 0.93, 0.82],
  },
  many = [];
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 4000; i++) {
  const strength = 2 ** (-9 + 14 * random()),
    pure = random();
  many.push([0, 0, 0].map(() => strength * (1 - pure * random())));
}
// the way the graphics chip reads the table: straight between the eight nodes around a colour
function read(t, c) {
  const at = c.map((v) => place(v) * (SIZE - 1)),
    from = at.map((v) => Math.min(SIZE - 2, Math.floor(v))),
    o = [0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const [r, g, b] = [i & 1, (i >> 1) & 1, i >> 2],
      w = [r, g, b].reduce((s, up, k) => s * (up ? at[k] - from[k] : 1 - at[k] + from[k]), 1),
      node = (((from[2] + b) * SIZE + from[1] + g) * SIZE + from[0] + r) * 4;
    for (let k = 0; k < 3; k++) if (w) o[k] += w * t[node + k];
  }
  return o;
}
const tables = Object.fromEntries(names.map((n) => [n, table(n)]));

// Written out once more after three.js (ToneMappingFunctions.js, ColorSpaceFunctions.js) and the last lines of pipeline.js
function today([r, g, b]) {
  const [x, y, z] = [r / 0.6, g / 0.6, b / 0.6],
    fit = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081),
    R = fit(0.59719 * x + 0.35458 * y + 0.04823 * z),
    G = fit(0.076 * x + 0.90834 * y + 0.01566 * z),
    B = fit(0.0284 * x + 0.13383 * y + 0.83777 * z),
    o = clip([
      1.60475 * R - 0.53108 * G - 0.07367 * B,
      -0.10208 * R + 1.10813 * G - 0.00605 * B,
      -0.00327 * R - 0.07276 * G + 1.07602 * B,
    ]).map((v) => (v <= 0.0031308 ? v * 12.92 : v ** 0.41666 * 1.055 - 0.055)),
    l = luma(o),
    t = Math.min(1, Math.max(0, (l - 0.05) / 0.55)),
    s = t * t * (3 - 2 * t);
  return o.map((v, i) => l + (v - l) * 1.14 + [-0.012, 0.012, 0.022][i] * (1 - s) + [0.022, 0.008, -0.02][i] * s);
}

test("aces is today's picture, and what the game shows without being asked", () => {
  for (const c of many) assert.ok(apart(look('aces', c), today(c)) < 0.01, `${c}`);
  for (const n of [null, undefined, '', 'nonsense', 'toString']) assert.equal(lookNamed(n), 'aces');
  // the numbers in the shader are still the ones compared with here
  const shader = fs.readFileSync(new URL('../src/render/pipeline.js', import.meta.url), 'utf8');
  for (const part of [
    'ACESFilmicToneMapping, THREE.SRGBColorSpace',
    'mix(vec3(l), o, 1.14)',
    'mix(vec3(-0.012, 0.012, 0.022), vec3(0.022, 0.008, -0.02), smoothstep(0.05, 0.6, l))',
  ])
    assert.ok(shader.includes(part), part);
});

test('the table shows what the arithmetic says', () => {
  for (const n of names) {
    const off = many.map((c) => apart(clip(read(tables[n], c)), clip(look(n, c)))).sort((a, b) => a - b),
      dark = many.filter((c) => Math.max(...c) < 0.1).map((c) => apart(clip(read(tables[n], c)), clip(look(n, c))));
    assert.ok(dark.length > 500);
    assert.ok(Math.max(...dark) < 1, `${n}: ${Math.max(...dark)} of 255 off in the dark`);
    assert.ok(off[Math.floor(off.length * 0.95)] < 2, `${n}: ${off[Math.floor(off.length * 0.95)]} of 255 off`);
  }
  assert.ok(many.every((c) => apart(clip(read(tables.aces, c)), clip(today(c))) < 1));
  // as the shader finds its place in it
  assert.equal(place(0), 0);
  assert.equal(place(PEAK), 1);
  assert.equal(place(1), Math.log2(1 + FOOT) / Math.log2(1 + PEAK * FOOT));
});

test('nothing breaks at no light, very strong light and pure colours', () => {
  for (const n of names)
    for (const c of Object.values(colours))
      for (const v of [0, 1e-9, 1e-4, 1, 64, 1e3, 1e6]) {
        const o = look(n, times(c, v));
        assert.ok(
          o.every((q) => Number.isFinite(q) && q > -0.2 && q < 1.3),
          `${n} ${c} x ${v}: ${o}`,
        );
      }
  for (const n of names) assert.ok(tables[n].every(Number.isFinite));
});

test('more light is never darker', () => {
  for (const n of names)
    for (const [k, c] of Object.entries(colours)) {
      let last = [-1, -1];
      for (const v of [0, ...ramp(0.0005, 60, 700)]) {
        const light = times(c, v),
          now = [look(n, light), read(tables[n], light)].map((o) => {
            const [r, g, b] = clip(o).map(shines);
            return r * 0.2126 + g * 0.7152 + b * 0.0722;
          });
        // of the light of white, a fraction that the eye does not notice in either
        now.forEach((l, i) =>
          assert.ok(l > last[i] - [0.0002, 0.006][i], `${n} ${k} falls at ${v}: ${last[i]} to ${l}`),
        );
        last = now.map((l, i) => Math.max(l, last[i]));
      }
    }
});

test('dark road and lit wall are as bright as today, and black is at least as deep', () => {
  const lamps = [
      [1, 1, 1],
      [1, 0.8, 0.55],
      [0.8, 0.95, 1.1],
    ],
    grey = (n, v) => luma(clip(look(n, [v, v, v]))),
    mean = (n, from, to) => {
      const l = ramp(from, to, 16).flatMap((v) => lamps.map((c) => luma(clip(look(n, times(c, v))))));
      return (l.reduce((s, v) => s + v, 0) / l.length) * 255;
    };
  for (const n of others) {
    for (const [what, from, to] of [
      ['road', 0.01, 0.05],
      ['wall', 0.1, 0.4],
    ]) {
      const off = mean(n, from, to) - mean('aces', from, to);
      assert.ok(Math.abs(off) < 1, `${n}: the ${what} is ${off} of 255 off`);
    }
    for (const v of [0, 0.002, 0.005, 0.01]) assert.ok(grey(n, v) <= grey('aces', v), `${n} at ${v}`);
    assert.ok(grey(n, 0.02) > 15 / 255, `${n} shows nothing in the shadows`);
  }
});

// Hue and strength of a colour on the screen as the eye sees it (Oklab)
function seen(o) {
  const [r, g, b] = clip(o).map(shines),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
    x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { hue: (Math.atan2(y, x) * 180) / Math.PI, chroma: Math.hypot(x, y) };
}
test('neon and lamps keep their colour', () => {
  // how far the hue may turn; a colour that is nearly white has none to keep
  const allowed = { 0.5: 6, 2: 12, 8: 25 },
    turn = (n, c, v) => {
      const light = times(c, v),
        is = seen(look(n, light)),
        // the same colour at a strength that no curve has to bend
        was = seen(c.map((q) => (q * 0.5 <= 0.0031308 ? q * 6.46 : 1.055 * (q * 0.5) ** (1 / 2.4) - 0.055))),
        d = is.hue - was.hue;
      return is.chroma < 0.06 ? 0 : Math.abs(d - 360 * Math.round(d / 360));
    },
    worst = (n, v) => Math.max(...['red', 'green', 'blue', 'sodium'].map((k) => turn(n, colours[k], v)));
  for (const v of [0.5, 2, 8]) {
    for (const n of others) assert.ok(worst(n, v) < allowed[v], `${n} at ${v}: ${worst(n, v)} degrees`);
    if (v > 1) assert.ok(worst('aces', v) > allowed[v], `aces at ${v} is no worse: ${worst('aces', v)}`);
  }
});
