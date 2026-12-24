// The looks to choose from (`?tone=` in the address): how the light of the scene becomes the colours of the screen. Plain arithmetic, so that the tests can do it without a graphics chip.
// Each look is a curve and its own night grade. `table` works a whole look out once, and the graphics chip only looks it up, so all of them cost the same.
//
// Ported from others:
// - AgX: by Troy Sobotka, after Benjamin Wrensch's short version, as in three.js (MIT, (c) 2010-2026 three.js authors).
// - Tony McMapface: a coarser copy of the table by Tomasz Stachowiak, https://github.com/h3r2tic/tony-mc-mapface (MIT or Apache-2.0, (c) 2023 Tomasz Stachowiak).
// - GT7: the operator for ordinary screens from https://blog.selfshadow.com/publications/s2025-shading-course/ (MIT, (c) 2025 Polyphony Digital Inc.).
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

// The curves take linear light and give linear light between 0 and 1.
const ACES_IN = [
    [0.59719, 0.35458, 0.04823],
    [0.076, 0.90834, 0.01566],
    [0.0284, 0.13383, 0.83777],
  ],
  ACES_OUT = [
    [1.60475, -0.53108, -0.07367],
    [-0.10208, 1.10813, -0.00605],
    [-0.00327, -0.07276, 1.07602],
  ];
function aces(c) {
  const fit = times(
    ACES_IN,
    c.map((v) => v / 0.6),
  ).map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (v * 0.983729 + 0.432951) + 0.238081));
  return times(ACES_OUT, fit).map((v) => clamp(v));
}

const AGX_IN = [
    [0.856627153315983, 0.0951212405381588, 0.0482516061458583],
    [0.137318972929847, 0.761241990602591, 0.101439036467562],
    [0.11189821299995, 0.0767994186031903, 0.811302368396859],
  ],
  AGX_OUT = [
    [1.1271005818144368, -0.11060664309660323, -0.016493938717834573],
    [-0.1413297634984383, 1.157823702216272, -0.016493938717834257],
    [-0.14132976349843826, -0.11060664309660294, 1.2519364065950405],
  ];
function agx(c) {
  const s = times(AGX_IN, times(WIDE, c)).map((v) => {
    const x = clamp((Math.log2(Math.max(v, 1e-10)) + 12.47393) / 16.5);
    return (((((15.5 * x - 40.14) * x + 31.96) * x - 6.868) * x + 0.4298) * x + 0.1191) * x - 0.00232;
  });
  return times(
    NARROW,
    times(AGX_OUT, s).map((v) => Math.max(v, 0) ** 2.2),
  ).map((v) => clamp(v));
}

// The table of Tony McMapface has 48 nodes each way. These are 12, evenly spaced in the root of x / (x + 1); each value is a root as well, in 12 bits, two characters of base 64.
// Read with a smooth curve through the nodes it is 1.3 of 255 steps off on average, most in the weakest channel of a pure colour.
const SIDE = 12;
let nodes;
function unpack() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',
    s = TONY.join('');
  return Float64Array.from(
    { length: s.length / 2 },
    (_, i) => (abc.indexOf(s[i * 2]) * 64 + abc.indexOf(s[i * 2 + 1])) / 4095,
  );
}
function tony(c) {
  nodes ??= unpack();
  const at = c.map((v) => Math.sqrt(v / (v + 1)) * (SIDE - 1)),
    from = at.map((v) => Math.min(SIDE - 2, Math.floor(v))),
    weights = at.map((v, k) => {
      const f = v - from[k],
        w = [
          (((2 - f) * f - 1) * f) / 2,
          ((3 * f - 5) * f * f + 2) / 2,
          (((4 - 3 * f) * f + 1) * f) / 2,
          ((f - 1) * f * f) / 2,
        ];
      // past the first and the last node the line goes on straight
      if (from[k] === 0) ((w[1] += 2 * w[0]), (w[2] -= w[0]), (w[0] = 0));
      if (from[k] === SIDE - 2) ((w[2] += 2 * w[3]), (w[1] -= w[3]), (w[3] = 0));
      return w;
    }),
    sum = [0, 0, 0];
  for (let z = 0; z < 4; z++)
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const w = weights[0][x] * weights[1][y] * weights[2][z],
          node = (((from[2] + z - 1) * SIDE + from[1] + y - 1) * SIDE + from[0] + x - 1) * 3;
        if (w) for (let k = 0; k < 3; k++) sum[k] += w * nodes[node + k];
      }
  return sum.map((v) => clamp(v) ** 2);
}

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

// gain, foot: worked out so that dark road (0.01 to 0.05) and lit wall (0.1 to 0.4) are on average as bright as with aces, which a test checks. Light much weaker than the foot goes darker still, by `deep`.
// reach: light comes near this strength but never passes it, so lamps keep their colour for longer. cool and warm are added to the shadows and to the highlights.
const SPLIT = { cool: [-0.012, 0.004, 0.012], warm: [0.018, 0.006, -0.016] };
export const LOOKS = {
  // the picture as it has always been; src/render/pipeline.js works out the same without a table
  aces: {
    curve: aces,
    gain: 1,
    foot: 0,
    deep: 0,
    reach: Infinity,
    colour: 1.14,
    cool: [-0.012, 0.012, 0.022],
    warm: [0.022, 0.008, -0.02],
  },
  agx: { curve: agx, gain: 1.558, foot: 0.5333, deep: 0.3, reach: 40, colour: 1.32, ...SPLIT },
  tony: { curve: tony, gain: 2.335, foot: 0.1195, deep: 1, reach: 6, colour: 1.3, ...SPLIT },
  gt7: { curve: gt7, gain: 3.807, foot: 0.0178, deep: 1, reach: 1.2, colour: 1.1, ...SPLIT },
};
export const lookNamed = (name) => (Object.hasOwn(LOOKS, name ?? '') ? name : 'aces');

// Linear light in, what the screen shows out: 0 to 1, a little below or above where the split tone pushes it. Vignette and grain come afterwards.
export function look(name, c) {
  const { curve, gain, foot, deep, reach, colour, cool, warm } = LOOKS[name];
  // Foot and reach go by how strong the light is altogether and change all three channels alike, so the hue stays.
  const strength = Math.hypot(...c) / Math.sqrt(3),
    k = (gain * (deep ? (strength / (strength + foot)) ** deep : 1)) / (1 + strength / reach),
    o = curve(c.map((v) => v * k)).map(screen),
    l = luma(o),
    rich = o.map((v) => mix(l, v, colour)),
    t = smooth(0.05, 0.6, luma(rich));
  return rich.map((v, i) => v + mix(cool[i], warm[i], t));
}

// The table: SIZE nodes each way. They lie close together in the dark, like the stops of a camera, and run on evenly down to 0. PEAK is the brightest light they tell apart.
export const SIZE = 32,
  PEAK = 64,
  FOOT = 200;
export const place = (v) => Math.log2(1 + Math.min(v, PEAK) * FOOT) / Math.log2(1 + PEAK * FOOT);
export function table(name, size = SIZE) {
  const level = Array.from({ length: size }, (_, i) => ((1 + PEAK * FOOT) ** (i / (size - 1)) - 1) / FOOT),
    out = new Float32Array(size ** 3 * 4);
  let n = 0;
  for (const b of level)
    for (const g of level)
      for (const r of level) {
        out.set(look(name, [r, g, b]), n);
        out[n + 3] = 1;
        n += 4;
      }
  return out;
}

// prettier-ignore
const TONY = [
  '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',
  'WS1lStWl1lSvXc1mS4Y51oTHbB1rTdd41uT+hs1zUvmv14V6t02DX13B1tbO910ahC///W/FiR6oc5iX6oc7ir6pdAjM6pdKj/6rdZlK6sdu',
  'm16veOpP6ye/s462gOyz7Aij7+6xn2///X/E/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/U/e/5/U/f/5/V/7/6/x',
  'ApBcSrGGBfSoMMBpSjSeCDScY3CzSLfhD+R2mkFpRiuHIGRY2CL0Rw8sSGT4/tetbt///W/GA8GQSsGIGPSpMMGQSjSeGVScY3GgSLfhG9R3',
  'mlH5RkuHJpRa2CMyRz8sSnT6/te5bt///W/GBkMRSqGPMRSoMOMPSkSdMNSdY3MKSNfiMLR6mlMdRouINTRg2CPXR68rUIT//sfdbv///W/G',
  'CeSZScGcSaScMOSbScScSbSbY0SQSPffSCR+mhR5RuuDSFRn17TKSB8lWkUE/qgaby///W/GDjYeR9GxYeR+MJYfR/SIYiSEYlYhSIfKYOR+',
  'mJX1RwtrXiRt1mXxSL8ZZ0UO/nh2bz///W/GFYecRZHsecRaMVeeReR0eiRlX7ekRveteiR7lmeFR8s/dgR+09dFSf8Dd2Uk/jjxcB///W/G',
  'H0kVQ7JYkWQ8NCkZRCRzkeRMXTkhRZdpkkRuk3kfSLsJj1Skz/jATM7ciuVM/cmVcb///W/GLGqNQzMFqOQ1OsqRQ8ScqWRIXFqZRZcnqdRz',
  'jOqiSbrCqYTYyxpdUf6codWe/Op0dG///W/GPqwBRmQPwCRpR4wERwUdwHR+X6wKSScTwOSwhuwTTeopwbUlxLwLWX5Cu9Y1+wuheb///W/F',
  'Wg1nUqWy1nUsXp1oUzZF1qVBbK1sVVeB1wVzhy11Wgm015Xlt22DZW3B1uce910bhx///W/FiZ6pdpig6pdriz6qdwjU6rd5kH6seHlQ6tec',
  'm66we7pU6zfqs863g3y17AjH7+6yoQ///X/E/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/U/e/5/U/f/5/V/7/6/x',
  'ATCZZGF+CcZBL9CkY2SLC5YyYnDkYjfNEpYEmIGQXetoInW61hMPWo8aSXXo/vexdy///W/GBBGcZJGDGcZEL/GcY4SLGjYyYnG0YkfNHUYE',
  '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',
  'nl63jip366kItX6/lFzD7Fm58B64rE///X/F/e/5/T/e/5/T/e/5/T/e/5/T/e/5/T/e/5/U/e/5/U/e/5/U/e/5/U/f/5/U/f/5/V/7/6/x',
  'AAI2uAFdI2t0K9I4tUQfI/sqWSJSsPcpJ5sHjoK7ryrMMtq2y7Plo+6gUtnA/VfrnP///W/HBuKYuHFwKYt8LIKXtcQmKbsxWVKpsScqLKsI',
  'joMDryrMNnq2y6QOo+6gVGnB/Vf1nQ///W/HDoODubGmOCuQLmN+tyQ4N7tDWeN+sZctOTsIjpO7r0rMQEq4y5SEpB6gWQnE/WgUnU///W/H',
  'FgS2urHwSzuiMOStuGRUSktZWtScsjcxSjsGjqS9r1rKTpq7y2U7pE6fYLnK/XhJnZ///W/HHOYRunJAYPuhM9YLuQRzYAttXFXws3c2XksD',
  'jpXxrxrIYGq9yxYqpI6ca1nS/YiZnj///W/HJHd+ttKfd+tsN2d/tpSVd/thXid3tIdIdesPjmdTrnrEdXq+yodPpN6YeUnd/akInw///W/H',
  'MIkGsfNGkHsePskHscTckIsaYEkKsWdikNsPjtj2rmrBjkq/yeiypW6Qivnt/cmhoH///W/HPtqarFQYqarFSSqbrEVQqdrEZIqgrEd7qlrD',
  'jxqvrCrCrCrByRpopi5/oboA/Wp6oP///W/HSNwYntSswZntUFwZntWWwanuZdwcnwdewen1ibwioDo7wvogxGwoo84lvQoD+4uioX///W/H',
  'Yt1wksY91wkuZs1xkxa/1yk3c211lBfb15lQi82Blonp2MmNuI2PnC2+2Cob9z0mph///X/Gj46zlhj+60likQ61lmkv62ltlf65l4mj68mH',
  'oE69mcqR7Am8tq7EnyzM7JpV8D69s7///X/F/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/f/5/U/g/5/V/7/6/x',
  'BvNR1iFlNQ1XKuNP05P8NP0IVRNXzTbFNwyyhrOjyopJP6yMxZSXw15SWvuI+9glsS///W/ICzOP1qGBON1fK/OL1BQGOK0QVXOPzYbIOky1',
  'hsPTyppKQkyNxZS4w25SXFuI+9gvsT///W/IE3Q01+HMQy10LqQt1VQiQo0lVpQmznbRQyy7hvRXyqpLSbyPxYUXw45QYEuK+9hLsV///W/I',
  'HKUi2TI1Ug2KMlUa1tRMUQ0+WHUHz/bfUHzDh0UdyppMVRyQxXWvw65OZuuN++h7sZ///W/IJFZJ2eKeZG2WN0Y+1/R/Yy1WWuYj0Zb2YUzR',
  'h7YZympMY+yPxUZ9w95LcEuS++jEsg///W/ILReT2MMUeS2IPEeO17S4eG1gXYd20xcZdezriCdKyjpKddyIxPd/w/5FfJuY+/krsp///W/I',
  'Nljy04OZjy03Qmjy00T5jz0uYFj00kdDjm0BigjEy0pIizx6xKi+xA49jIug/Am5s3///W/IRgp5zLSEp5zLTqp5zJWMp6zGZlp7zDd2p+y9',
  'jFqCyzpTpjx6xEpLxB4yoTut/Ap/tM///W/IWWwQxQWuwQxQXzwRxPZnwSxPcKwUxOfiwYxNj4wfxLphwsxIxExDxD4fvLvA+5ufti///W/I',
  'aI2AsSaX2AsSbE2BsTcR2CsVeB2DsYgd2Fsejr2HspoB2Ns/uW2dtp292Uuc9z0ttv///X/Hkr6zp2kw60p3lB60p6lg62p/mO64qHnR67qT',
  'ow7Aqmq57JrEuH7Mruzc7Rs88F7Gvv///Y/G/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/f/5/U/g/5/V/7/6/x',
  'GeUn8IILUl8CL3Uf7vQOUX7PU7UP6hZ2UP5mfdUl47mOVh4quWXR4S3Raq2h+Kiiy8///X/KG9VJ8MIlVH8GMLVA7zQcU47UVEUw6lZ8Uu5p',
  'fhVB49mPV64ruWXn4S3Ra62i+Jiqy8///X/KIRWt8WJrWq8QNBWh7+RDWW7fVeWN6yaOWG51frWT5CmTXE4suXYn4U3Rbq2j+JjBy+///X/K',
  'KWZI8iLaZF8dOJY+8NR+Yv7vWJYh7EauYV6Hf8YX5LmaY84tuYaS4V3Pc82l+JjrzA///X/KMucV8rNkcS8nP1cK8ZTEb+8AXEbq7XbZbZ6e',
  'gTbN5Xmkbh4uuZco4V3Oey2o+JkpzE///X/KO1gU8uPlgR8rRogJ8gUmf78LYEfq7pcPfR60g5e55qmwe34uuZfq4S3KhR2r+JmAzJ///X/K',
  'RXk48dR7k38bThkz8VWAks8JZOkf7ydQkF7Ihvjk6FnAjH4xuYjh4L3Gkj2u+In7zR///X/KT7py7SUXpy7SVnpz7RXqp07Oafp17KeVpx6/',
  'inpf6anuoy5KuZoZ392/o42x+Gqnzd///X/KY2vm5dZIvm5dZ+vm5cbZvn5bdcvo5ZgMvr5Wj1vv5Romvz5GutvL4C25uw2z+Duizx///X/J',
  'fo143Ifz143IgT153IhL163Hif183HkU1/3Gm22D3FqV2L3CvV2a2+2z2x2y910l0N///X/JmX6+wlmb6+wlmq6/wnnE6/wqns7Awuol7Cw2',
  'p27FxBrv7JxRux7Sxuz27hym8I7Y0R///Y/I/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/U/e/5/V/f/5/V/f/5/V/f/5/V/g/5/W/7/6/x',
  'SgjB/ZS+i+/YUVi0/WWbik/SZHiO/KcSh0+9gGhX+lkdhE96qbhc9VywjS9H8On17g///Y/OSvjO/ZTNjL/ZUjjB/XWnix/TZRib/LcaiB++',
  'gMhk+mkhhP97qdhm9Vywja9H8On77h///Y/OTQj4/bTyjz/aVNjn/YXMjX/UZujB/Ncxin/AgeiJ+pkthy9/qiiE9Xyyjz9I8OoK7h///Y/O',
  'UIk9/dUkk6/dV5ku/bYEkY/XafkC/QdYjo/Eg7jI+tlCit+Fqri49ayzkd9I8Nom7j///Y/OVymY/gWJmV/gXLmM/eY3l+/bbhlg/UeQlF/J',
  'hekn+0ldkH+Oq4kE9ey2lc9J8NpP7k///Y/OXzoQ/jYGoN/iZAoG/hadn5/fcdnl/afUnD/PiXmi+8mJl/+arKlt9jy5m09J8MqL7n///Y/O',
  'aIqo/kaYqm/kbJqg/jcZqV/heJqF/dgZpu/WjdpH/Em6oh+mrjn+9sy9or9J8Lrf7q///Y/OcDtv/icRtt/ic7tq/ieCtj/hf2tU/eiKs9/Z',
  'kssj/NoAr4+ysQrH98zFrO9H8KtX7u///Y/Oe4xF/OfExF/OfmxF/PgixF/Ph7xF/QjvxC/PmHw4/LpUwd+8tUvp+RzRu49F8HwK7z///Y/O',
  'jX1Z+Mje1Z+Mj01a+Nka1b+NlS1c+Omi1e+PoS1h+Pqy1l+Qun1o+Nz7059Z8E0m77///Y/OtK7E8MtN7E8MtW7F8Mtm7F8Mt/7G8Nuj7I8N',
  'vY7L8Nwm7O8Nyg7V8N1x7j8N8E8B8D///Z/N/f/5/W/f/5/W/f/5/W/f/5/W/f/5/W/f/5/W/f/5/W/f/5/W/f/5/W/g/5/W/h/5/X/7/6/y',
  '+//l//+//l//+//l//+//l//+//l///A/l///A/l///B/l///C/l///D/m///J/m///7/y/6+//l//+//l//+//l//+//l//+//l///A/l//',
  '/A/l///B/l///C/l///D/m///J/m///7/y/6+//l//+//l//+//l//+//l//+//l///A/l///A/l///B/l///C/l///D/m///J/m///7/y/6',
  '+//l//+//l//+//l//+//l//+//l///A/l///A/l///B/l///C/l///E/m///J/m///7/y/6+//l//+//l//+//l//+//l///A/l///A/l//',
  '/A/l///B/l///C/l///E/m///J/m///7/y/6+//l//+//l//+//l//+//l///A/l///A/l///A/l///B/l///C/l///E/m///J/m///7/y/6',
  '+//l///A/l///A/l///A/l///A/l///A/l///A/l///B/l///C/l///E/m///J/m///7/y/6/A/l///A/l///A/l///A/l///A/l///A/l//',
  '/B/l///B/l///C/m///E/m///J/m///7/y/6/A/l///A/l///A/l///A/l///B/l///B/l///B/m///C/m///D/m///F/m///K/n///7/y/6',
  '/B/m///B/m///B/m///B/m///C/m///C/m///C/m///D/m///E/m///F/m///K/n///7/y/6/F/n///F/n///F/n///F/n///F/n///F/n//',
  '/F/n///G/n///G/n///I/n///M/o///7/z/6/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/2/6/7/3/6/7/7/7/7',
];
