// How the light of the scene becomes the colours of the screen. Plain arithmetic, so that the tests can do it without a graphics chip. `table` works it out once,
// and the graphics chip only looks it up. The user chose this one of four on 25 December 2026, because neon and lamps keep their colour (docs/history.md).
// The curve is the GT7 operator for ordinary screens, from https://blog.selfshadow.com/publications/s2025-shading-course/ (MIT, (c) 2025 Polyphony Digital Inc.), changed as said below.
// The MIT licence asks for this with every copy: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"),
// to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
// of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE
// AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
// OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  mix = (a, b, t) => a + (b - a) * t,
  smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  // rows of a matrix times a colour
  times = (m, [r, g, b]) => m.map((w) => w[0] * r + w[1] * g + w[2] * b),
  luma = ([r, g, b]) => r * 0.299 + g * 0.587 + b * 0.114,
  screen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** 0.41666 - 0.055),
  WIDE = [
    [0.6274, 0.3293, 0.0433],
    [0.0691, 0.9195, 0.0113],
    [0.0164, 0.088, 0.8956],
  ],
  NARROW = [
    [1.6605, -0.5876, -0.0728],
    [-0.1246, 1.1329, -0.0083],
    [-0.0182, -0.1006, 1.1187],
  ];

// GT7: 1 is 100 cd/m2, and the white of the screen is 250. Two fifths of it bend each channel alone, three fifths keep the colour (ICtCp) and bend only the brightness.
// Two things differ from the original: colour fades between 0.8 and 1.2 of white instead of 0.98 and 1.16, which left an edge around lamps, and the last step below.
const WHITE = 2.5,
  toPq = (v) => {
    const y = (Math.max(v, 0) / 100) ** 0.1593017578125;
    return ((0.8359375 + 18.8515625 * y) / (1 + 18.6875 * y)) ** 78.84375;
  },
  fromPq = (v) => {
    const n = clamp(v) ** (1 / 78.84375);
    return 100 * (Math.max(n - 0.8359375, 0) / (18.8515625 - 18.6875 * n)) ** (1 / 0.1593017578125);
  },
  toIctcp = ([r, g, b]) => {
    const l = toPq((r * 1688 + g * 2146 + b * 262) / 4096),
      m = toPq((r * 683 + g * 2951 + b * 462) / 4096),
      s = toPq((r * 99 + g * 309 + b * 3688) / 4096);
    return [(l + m) / 2, (6610 * l - 13613 * m + 7003 * s) / 4096, (17933 * l - 17390 * m - 543 * s) / 4096];
  },
  fromIctcp = ([i, t, p]) => {
    const l = fromPq(i + 0.00860904 * t + 0.11103 * p),
      m = fromPq(i - 0.00860904 * t - 0.11103 * p),
      s = fromPq(i + 0.560031 * t - 0.320627 * p);
    return [
      3.43661 * l - 2.50645 * m + 0.0698454 * s,
      -0.79133 * l + 1.9836 * m - 0.192271 * s,
      -0.0259499 * l - 0.0989137 * m + 1.12486 * s,
    ].map((v) => Math.max(v, 0));
  },
  WHITE_I = toIctcp([WHITE, WHITE, WHITE])[0],
  // foot, straight middle and a shoulder that comes to rest at white
  bend = (v) => {
    const mid = 0.538,
      straight = 0.444,
      k = (straight - 1) / (0.25 - 1);
    if (v >= straight * WHITE)
      return WHITE * (straight + k) - WHITE * k * Math.exp(straight / k) * Math.exp(-v / (k * WHITE));
    return mix(mid * (v / mid) ** 1.28, v, smooth(0, mid, v));
  };
function gt7(c) {
  const wide = times(WIDE, c),
    [i, t, p] = toIctcp(wide),
    each = wide.map(bend),
    chroma = 1 - smooth(0.8, 1.2, i / WHITE_I),
    kept = fromIctcp([toIctcp(each)[0], t * chroma, p * chroma]);
  // What the smaller colour space of the web cannot show is moved towards grey of the same brightness. Cutting it off instead, as is usual, turned pink into purple.
  const o = times(
      NARROW,
      each.map((v, k) => Math.min(mix(v, kept[k], 0.6), WHITE) / WHITE),
    ),
    grey = clamp(o[0] * 0.2126 + o[1] * 0.7152 + o[2] * 0.0722),
    room = Math.min(1, ...o.map((v) => (v > 1 ? (1 - grey) / (v - grey) : v < 0 ? grey / (grey - v) : 1)));
  return o.map((v) => clamp(mix(grey, v, room)));
}

// GAIN, FOOT_AT: worked out so that dark road (0.01 to 0.05) and lit wall (0.1 to 0.4) are on average as bright as with the curve before it (ACES), which a test checks.
// REACH: light comes near this strength but never passes it, so lamps keep their colour for longer. COOL and WARM are added to the shadows and to the highlights.
const GAIN = 3.807,
  FOOT_AT = 0.0178,
  REACH = 1.2,
  COLOUR = 1.1,
  COOL = [-0.012, 0.004, 0.012],
  WARM = [0.018, 0.006, -0.016];
// Linear light in, what the screen shows out: 0 to 1, a little below or above where the split tone pushes it. Vignette and grain come afterwards.
export function look(c) {
  // Foot and reach go by how strong the light is altogether and change all three channels alike, so the hue stays.
  const strength = Math.hypot(...c) / Math.sqrt(3),
    k = (GAIN * (strength / (strength + FOOT_AT))) / (1 + strength / REACH),
    o = gt7(c.map((v) => v * k)).map(screen),
    l = luma(o),
    rich = o.map((v) => mix(l, v, COLOUR)),
    t = smooth(0.05, 0.6, luma(rich));
  return rich.map((v, i) => v + mix(COOL[i], WARM[i], t));
}

// The table: SIZE nodes each way. They lie close together in the dark, like the stops of a camera, and run on evenly down to 0. PEAK is the brightest light they tell apart.
export const SIZE = 32,
  PEAK = 64,
  FOOT = 200;
export const place = (v) => Math.log2(1 + Math.min(v, PEAK) * FOOT) / Math.log2(1 + PEAK * FOOT);
export function table(size = SIZE) {
  const level = Array.from({ length: size }, (_, i) => ((1 + PEAK * FOOT) ** (i / (size - 1)) - 1) / FOOT),
    out = new Float32Array(size ** 3 * 4);
  let n = 0;
  for (const b of level)
    for (const g of level)
      for (const r of level) {
        out.set(look([r, g, b]), n);
        out[n + 3] = 1;
        n += 4;
      }
  return out;
}
// A number as the graphics chip keeps it in 16 bits. Only for what the table holds: close to 0 to 1
export function half(v) {
  const sign = v < 0 ? 0x8000 : 0,
    a = Math.abs(v);
  if (a < 2 ** -14) return sign | Math.round(a * 2 ** 24);
  const e = Math.floor(Math.log2(a));
  return sign | (((e + 15) << 10) + Math.round((a / 2 ** e - 1) * 1024));
}
export const chart = () => Uint16Array.from(table(), half);
