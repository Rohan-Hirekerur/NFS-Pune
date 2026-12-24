// Shop boards, notices, hoardings and shop interiors, painted offline into atlases.
//   node tools/build-signs.mjs [signs|boards|rooms|logos] [--only=3,14] [--png=dir]     (--only for signs also takes ids)
//   node tools/build-signs.mjs signs --area=<id>   the sheet of an area that has areas/<id>/boards.mjs, into public/areas/<id>/
//   node tools/build-signs.mjs roads --area=<folder> --names=<file>   road boards of another area, over a copy of today's sheet (called by tools/area.mjs)
// The same file runs twice: in Node (downloads, server, encoding) and as a module in one headless Chrome page (drawing).
// Every name and emblem is invented. Fonts (SIL OFL) and models are fetched once into $PUNE_DL.
import { SIGNS, ROOMS, HOUSES, PATYA, ROADS, boardOf, signsOf, sheetKey } from './city/brands.mjs';
import { STREET, painters, emblems } from './city/street.mjs';
const inNode = typeof window === 'undefined';
const FONTS = {
  // alias: Google Fonts query
  baloo8: 'Baloo 2:wght@800',
  yatra: 'Yatra One',
  modak: 'Modak',
  teko7: 'Teko:wght@700',
  mukta: 'Mukta:wght@400',
  mukta6: 'Mukta:wght@600',
  mukta8: 'Mukta:wght@800',
  rozha: 'Rozha One',
  tiro: 'Tiro Devanagari Marathi',
  pop7: 'Poppins:wght@700',
  popi: 'Poppins:ital,wght@1,800',
  anek8: 'Anek Devanagari:wdth,wght@100,800',
  anekc: 'Anek Devanagari:wdth,wght@75,700',
  anekx: 'Anek Devanagari:wdth,wght@125,800',
  kalam: 'Kalam:wght@700',
  amita: 'Amita:wght@700',
  raj: 'Rajdhani:wght@700',
  jaini: 'Jaini',
  gotu: 'Gotu',
  hind7: 'Hind:wght@700',
  tillana: 'Tillana:wght@700',
  laila: 'Laila:wght@700',
  sarp: 'Sarpanch:wght@800',
  vesper: 'Vesper Libre:wght@900',
  nsd8: 'Noto Serif Devanagari:wght@800',
  ranga: 'Ranga:wght@700',
  pacifico: 'Pacifico',
  lobster: 'Lobster',
  bebas: 'Bebas Neue',
  anton: 'Anton',
  play: 'Playfair Display:wght@800',
  playi: 'Playfair Display:ital,wght@1,700',
  cinzel: 'Cinzel:wght@700',
  right: 'Righteous',
  bungee: 'Bungee',
  vibes: 'Great Vibes',
  fredoka: 'Fredoka:wght@600',
  audio: 'Audiowide',
  black: 'Black Ops One',
  rubiki: 'Rubik:ital,wght@1,900',
  lime: 'Limelight',
  jost: 'Jost:wght@400',
  jost6: 'Jost:wght@600',
  nunito: 'Nunito:wght@900',
  mont8: 'Montserrat:wght@800',
};

/* ------------------------------------------------------------------ drawing kit (browser) */
const R = (n, d = 1) => +n.toFixed(d),
  TAU = Math.PI * 2;
let seed = 1;
const rnd = (a = 1, b) => {
  seed = (seed * 16807) % 2147483647;
  const u = seed / 2147483647;
  return b === undefined ? u * a : a + u * (b - a);
};
const pick = (a) => a[Math.floor(rnd(a.length))],
  times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
// Faces whose Marathi rules are incomplete shape correctly as plain Devanagari; some draw Latin digits (see DIGITS).
const HI = new Set(['yatra', 'amita']),
  DIGITS = {
    teko7: 'anekc',
    rozha: 'nsd8',
    pop7: 'mukta8',
    popi: 'kalam',
    raj: 'anekc',
    hind7: 'mukta6',
    sarp: 'anekx',
  };
let mctx,
  uid = 0;
const ink = (t, f, ls = 0) => {
  mctx ??= (() => {
    const c = document.createElement('canvas');
    c.lang = 'mr';
    document.body.append(c);
    c.style.display = 'none';
    return c.getContext('2d');
  })();
  mctx.lang = HI.has(f) ? 'hi' : 'mr';
  mctx.font = `100px ${f}`;
  mctx.letterSpacing = ls * 100 + 'px';
  const m = mctx.measureText(t);
  return {
    l: -m.actualBoundingBoxLeft,
    r: m.actualBoundingBoxRight - ls * 100,
    a: m.actualBoundingBoxAscent,
    d: m.actualBoundingBoxDescent,
  };
};
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hex = (c) => {
    if (c.length === 4) c = c.replace(/[0-9a-f]/gi, '$&$&');
    const n = parseInt(c.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  },
  toHex = (a) =>
    '#' +
    a
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
const mix = (a, b, t) => {
    a = hex(a);
    b = hex(b);
    return toHex(a.map((v, i) => v + (b[i] - v) * t));
  },
  dark = (c, t) => mix(c, '#000000', t),
  lite = (c, t) => mix(c, '#ffffff', t);
const lum = (c) => {
  const [r, g, b] = hex(c);
  return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
};
const grad = (stops, a = 90) => {
  const id = 'g' + uid++,
    t = (a * Math.PI) / 180,
    x = Math.cos(t) / 2,
    y = Math.sin(t) / 2;
  return [
    `<linearGradient id="${id}" x1="${R(0.5 - x, 3)}" y1="${R(0.5 - y, 3)}" x2="${R(0.5 + x, 3)}" y2="${R(0.5 + y, 3)}">${stopsOf(stops)}</linearGradient>`,
    `url(#${id})`,
  ];
};
const radial = (stops, cx = 0.5, cy = 0.5, r = 0.5) => {
  const id = 'g' + uid++;
  return [
    `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stopsOf(stops)}</radialGradient>`,
    `url(#${id})`,
  ];
};
const stopsOf = (s) =>
  s
    .map((v, i) => {
      const [c, o = i / (s.length - 1), a = 1] = Array.isArray(v) ? v : [v];
      return `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
    })
    .join('');
// Text is fitted by its real ink box, so matras above and below never collide with the edge.
// b = [x, y, w, h]; o.f font alias, o.a l|m|r, o.v t|m|b, o.max font size, o.fx list of [dx, dy, attributes]
let last;
function T(t, b, o = {}) {
  const { f = 'mukta8', a = 'm', v = 'm', ls = 0, max = 999, c = '#fff', fx, sk = 0, rot = 0, sx = 1 } = o,
    m = ink(t, f, ls),
    s = Math.min(b[2] / ((m.r - m.l) * sx), b[3] / (m.a + m.d), max / 100),
    w = (m.r - m.l) * s * sx,
    h = (m.a + m.d) * s;
  const x = b[0] + (a === 'l' ? 0 : a === 'r' ? b[2] - w : (b[2] - w) / 2),
    y = b[1] + (v === 't' ? 0 : v === 'b' ? b[3] - h : (b[3] - h) / 2);
  last = { x, y, w, h, x1: x + w, y1: y + h, fs: s * 100, base: y + m.a * s };
  const body = (dx, dy, at) => `<text x="${R(dx / sx - m.l * s, 2)}" y="${R(dy, 2)}" ${at}>${esc(t)}</text>`,
    tr = `translate(${R(x, 2)} ${R(y + m.a * s, 2)})${rot ? ` rotate(${rot} ${R(w / 2)} ${R(-h / 2)})` : ''}${sk ? ` skewX(${-sk})` : ''}${sx !== 1 ? ` scale(${sx} 1)` : ''}`;
  return `<g transform="${tr}" font-family="${f}"${HI.has(f) ? ' lang="hi"' : ''} font-size="${R(s * 100, 2)}"${ls ? ` letter-spacing="${ls}em"` : ''}${o.at ? ' ' + o.at : ''}>${(fx ?? [[0, 0, `fill="${c}"`]]).map((l) => body(...l)).join('')}</g>`;
}
const arcT = (t, cx, cy, r, a0, o = {}) => {
  // text centred on angle a0 (degrees, 0 = top); o.in reads along the bottom
  const { f = 'mukta8', fs = 14, c = '#fff', ls = 0 } = o,
    id = 'p' + uid++,
    s = o.in ? 0 : 1,
    half = 179;
  const p = (d) => {
    const u = ((d - 90) * Math.PI) / 180;
    return `${R(cx + Math.cos(u) * r, 2)} ${R(cy + Math.sin(u) * r, 2)}`;
  };
  return `<path id="${id}" fill="none" d="M${p(a0 + (s ? -half : half))} A${r} ${r} 0 1 ${s} ${p(a0 + (s ? half : -half))}"/><text font-family="${f}" font-size="${fs}" fill="${c}" letter-spacing="${ls}em" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${esc(t)}</textPath></text>`;
};
// letter treatments
// The game shows a board 1.7 times as bright and adds a glow to whatever is then above 1. Pure white letters burn out, and from the car only a blot is left of a Marathi name, whose strokes lie
// close together. So the face of a light letter stays just above that limit. Emblems, tubes and halos may glow as they like.
const lamp = (c, k = 0.42) => (/^#/.test(c) && lum(c) > 0.62 ? dark(c, (lum(c) - 0.62) * k) : c);
const flat = (c) => [[0, 0, `fill="${lamp(c)}"`]];
const block = (c, sh, d = 5, ax = 1, ay = 1) => [
  ...Array.from({ length: d }, (_, i) => [(d - i) * ax, (d - i) * ay, `fill="${sh}"`]),
  [0, 0, `fill="${lamp(c)}"`],
];
const outl = (c, o, w = 5) => [
  [0, 0, `fill="${lamp(c)}" stroke="${o}" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"`],
];
const outblock = (c, o, w, sh, d) => [
  ...Array.from({ length: d }, (_, i) => [
    d - i,
    d - i,
    `fill="${sh}" stroke="${sh}" stroke-width="${w}" stroke-linejoin="round"`,
  ]),
  ...outl(c, o, w),
];
const channel = (c, side = dark(c.startsWith('#') ? c : '#cccccc', 0.55), d = 6, halo) => [
  ...(halo
    ? [[0, 2, `fill="${halo}" stroke="${halo}" stroke-width="10" filter="url(#b9)" opacity=".85"`]]
    : [[4, d + 5, 'fill="#000" opacity=".5" filter="url(#b4)"']]),
  ...Array.from({ length: d }, (_, i) => [(d - i) * 0.45, d - i, `fill="${side}"`]),
  [0, 0, `fill="${lamp(c)}" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"`],
];
// Letters that light up: their light starts beyond a dark edge around every stroke, or it would fill the gaps between them.
const rim = (d, w = 9) => [
  [d * 0.15, d * 0.5, `fill="#000" stroke="#000" stroke-width="${w + d}" stroke-linejoin="round" opacity=".72"`],
];
const haloed = (face, halo, d = 4) => [
  [0, 0, `fill="${halo}" stroke="${halo}" stroke-width="26" filter="url(#b9)" opacity=".8"`],
  ...rim(d, 8),
  ...Array.from({ length: d }, (_, i) => [0, d - i, `fill="${dark('#888888', 0.6)}"`]),
  [0, 0, `fill="${lamp(face)}"`],
];
const litl = (c, d = 5) => [
  [0, 3, `fill="${c}" stroke="${c}" stroke-width="24" filter="url(#b9)" opacity=".48"`],
  ...rim(d),
  ...Array.from({ length: d }, (_, i) => [(d - i) * 0.3, d - i, `fill="${dark(c, 0.62)}"`]),
  [0, 0, `fill="${lamp(c)}"`],
  [0, 0, `fill="${lite(c, 0.4)}" filter="url(#core)" opacity=".45"`],
];
const neon = (c, w = 4.5) => [
  [0, 0, `fill="none" stroke="${c}" stroke-width="${w * 4}" filter="url(#b14)" opacity=".5"`],
  [0, 0, `fill="#000" fill-opacity=".6" stroke="${c}" stroke-width="${w * 1.8}" filter="url(#b2)"`],
  [2, 4, `fill="none" stroke="#000" stroke-opacity=".5" stroke-width="${w}"`],
  [0, 0, `fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`],
  [0, 0, `fill="none" stroke="${lite(c, 0.8)}" stroke-width="${w * 0.42}" stroke-linejoin="round"`],
];
const neonfill = (c) => [
  [0, 0, `fill="${c}" stroke="${c}" stroke-width="16" filter="url(#b9)" opacity=".5"`],
  ...rim(0, 7),
  [0, 0, `fill="${lamp(lite(c, 0.25), 0.5)}"`],
];
const metal = (g, d = 5, side = '#3a2a10') => [
  [5, d + 6, 'fill="#000" opacity=".55" filter="url(#b4)"'],
  ...Array.from({ length: d }, (_, i) => [(d - i) * 0.4, d - i, `fill="${side}"`]),
  [0, 0, `fill="url(#${g})" filter="url(#bev)"`],
];
const sticker = (c) => [
  [1, 1.5, 'fill="#000" opacity=".35"'],
  [0, 0, `fill="${lamp(c)}"`], // a second line never outshines the name above it
];

const DEFS = () => {
  const blur = [2, 4, 9, 14, 30]
    .map(
      (n) =>
        `<filter id="b${n}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${n}"/></filter>`,
    )
    .join('');
  const noise = (id, fx, fy, oct, mat, sd = 3) =>
    `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${fx} ${fy}" numOctaves="${oct}" seed="${sd}"/><feColorMatrix values="${mat}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`;
  const met = {
    gold: ['#fff3c0', '#f0c65a', '#b57a1c', '#ffe597', '#c98f2b', '#8a5712'],
    brass: ['#fff0b8', '#d9ab49', '#9a6a1c', '#f3d27e', '#a87421', '#6d440e'],
    steel: ['#ffffff', '#cfd6dc', '#8e989f', '#f4f7f9', '#aab3ba', '#6d767d'],
    copper: ['#ffe1c4', '#e0915a', '#9c4f22', '#f7b98a', '#a8552a', '#6b2f12'],
    rose: ['#fff0ea', '#eab7a4', '#b67862', '#fbdccf', '#c08470', '#86513f'],
  };
  return `<svg width="0" height="0" style="position:absolute"><defs>${blur}
<filter id="core" x="-10%" y="-10%" width="120%" height="120%"><feMorphology operator="erode" radius="2.2"/><feGaussianBlur stdDeviation="1.8"/></filter>
<filter id="bev" x="-10%" y="-20%" width="120%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b"/><feSpecularLighting in="b" surfaceScale="3.2" specularConstant=".95" specularExponent="18" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feComposite in="SourceGraphic" in2="s" operator="arithmetic" k1="0" k2="1" k3=".75" k4="0"/></filter>
<filter id="emb" x="-10%" y="-20%" width="120%" height="140%"><feDropShadow dx="0" dy="1.4" stdDeviation=".5" flood-color="#fff" flood-opacity=".55"/></filter>
<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="1.7"/></filter>
<filter id="worn" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".05 .09" numOctaves="4" seed="8" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -14 8.2" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
<filter id="shd"><feDropShadow dx="2" dy="4" stdDeviation="3" flood-opacity=".5"/></filter>
${noise('grain', 0.9, 0.9, 2, '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.4 0 0 0 -.55')}${noise('grainl', 0.9, 0.9, 2, '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1.4 0 0 0 -.55', 9)}
${noise('streak', 0.045, 0.0035, 4, '0 0 0 0 .13 0 0 0 0 .09 0 0 0 0 .05 3.4 0 0 0 -1.55', 5)}${noise('dust', 0.012, 0.03, 5, '0 0 0 0 .55 0 0 0 0 .47 0 0 0 0 .36 2.4 0 0 0 -1.05', 7)}
${noise('rust', 0.035, 0.05, 5, '.5 0 0 0 .22 .2 0 0 0 .07 .05 0 0 0 .015 0 7 0 0 -3.6', 11)}${noise('brush', 0.006, 0.55, 3, '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2 0 0 0 -.9', 2)}
${noise('woodg', 0.004, 0.11, 5, '0 0 0 0 .08 0 0 0 0 .035 0 0 0 0 .01 3.2 0 0 0 -1.25', 6)}${noise('blot', 0.008, 0.014, 3, '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 0 0 0 -1.15', 3)}${noise('blotl', 0.007, 0.02, 3, '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.6 0 0 0 -1.2', 13)}
${noise('marb', 0.005, 0.009, 5, '0 0 0 0 .3 0 0 0 0 .3 0 0 0 0 .33 1 0 0 0 0', 21).replace('<feComposite', '<feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 0 0 0 0 0 0 0 0 0 .05 .14 .4 .85 .4 .14 .05 0 0 0 0 0 0 0 0 0 0 0 0 0"/></feComponentTransfer><feComposite')}
${Object.entries(met)
  .map(
    ([k, c]) =>
      `<linearGradient id="${k}" x1="0" y1="0" x2=".25" y2="1">${stopsOf(c.map((v, i) => [v, [0, 0.28, 0.5, 0.56, 0.8, 1][i]]))}</linearGradient>`,
  )
  .join('')}
</defs></svg>`;
};

// board surfaces; every one covers w x h completely
const rect = (x, y, w, h, at) => `<rect x="${R(x, 2)}" y="${R(y, 2)}" width="${R(w, 2)}" height="${R(h, 2)}" ${at}/>`;
const full = (w, h, at) => rect(-3, -3, w + 6, h + 6, at);
const wash = (w, h, n, c = '#fff2d8', op = 0.5) => {
  const [d, u] = radial(
    [
      [c, 0, op],
      [c, 0.45, op * 0.35],
      [c, 1, 0],
    ],
    0.5,
    0,
    0.5,
  );
  return d + times(n, (i) => rect(((i + 0.5) * w) / n - (w / n) * 0.85, -3, (w / n) * 1.7, h * 2.1, `fill="${u}"`));
};
const edge = (w, h, o = 0.35) => {
  const [d, u] = grad([
    ['#ffffff', 0, 0.3],
    ['#ffffff', 0.05, 0.05],
    ['#000000', 0.8, 0],
    ['#000000', 1, o],
  ]);
  return d + full(w, h, `fill="${u}"`);
};
const screws = (w, h, i = 9) =>
  [
    [i, i],
    [w - i, i],
    [i, h - i],
    [w - i, h - i],
  ]
    .map(
      ([x, y]) =>
        `<circle cx="${R(x)}" cy="${R(y)}" r="3.6" fill="#777"/><circle cx="${R(x - 0.8)}" cy="${R(y - 0.8)}" r="2.6" fill="#d8d8d8"/><path d="M${R(x - 2.2)} ${R(y + 1.2)}l4.4-2.4" stroke="#444" stroke-width="1"/>`,
    )
    .join('');
const frame = (w, h, c = '#c9ced2', t = 5) =>
  `<path fill-rule="evenodd" fill="${c}" d="M-3-3H${w + 3}V${h + 3}H-3ZM${t} ${t}V${h - t}H${w - t}V${t}Z"/><path d="M${t} ${h - t}V${t}H${w - t}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.5"/><path d="M1 ${h - 1}V1H${w - 1}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>`;
const S = {
  acp: (w, h, c, o = {}) => {
    const n = o.seams ?? 3;
    return (
      full(w, h, `fill="${c}"`) +
      full(w, h, `filter="url(#brush)" opacity="${o.brush ?? 0.07}"`) +
      times(n - 1, (i) => {
        const x = R(((i + 1) * w) / n);
        return `<path d="M${x}-3V${h + 3}" stroke="#000" stroke-opacity=".55" stroke-width="2"/><path d="M${x + 1.6}-3V${h + 3}" stroke="#fff" stroke-opacity=".22" stroke-width="1"/>`;
      }) +
      (o.wash === 0 ? '' : wash(w, h, o.wash ?? 5, o.wc, o.wo ?? 0.42)) +
      edge(w, h)
    );
  },
  box: (w, h, c, o = {}) => {
    const [d, u] = grad([
        [dark(c, 0.16)],
        [lite(c, 0.1), 0.3],
        [lite(c, 0.16), 0.5],
        [lite(c, 0.06), 0.72],
        [dark(c, 0.2)],
      ]),
      [d2, u2] = grad(
        [
          ['#000000', 0, 0.28],
          ['#000000', 0.05, 0],
          ['#000000', 0.95, 0],
          ['#000000', 1, 0.28],
        ],
        0,
      );
    return (
      d +
      d2 +
      full(w, h, `fill="${u}"`) +
      times(o.tubes ?? 4, (i) => {
        const n = o.tubes ?? 4,
          tw = w / n;
        return rect(tw * i + tw * 0.08, h * 0.3, tw * 0.84, h * 0.4, 'fill="#fff" opacity=".13" filter="url(#b14)"');
      }) +
      full(w, h, `fill="${u2}"`) +
      full(w, h, 'filter="url(#dust)" opacity=".10"') +
      frame(w, h, o.fr ?? '#b9c0c5', o.ft ?? 5)
    );
  },
  flex: (w, h, c1, c2, o = {}) => {
    const [d, u] = grad([c1, c2, ...(o.c3 ? [o.c3] : [])], o.ang ?? 0),
      rays = o.rays
        ? `<g opacity="${o.rays}" transform="translate(${R(w * (o.rx ?? 0.5))} ${R(h * (o.ry ?? 0.5))})">${times(
            18,
            (i) => {
              const a = (i * TAU) / 18,
                b = a + TAU / 40;
              return `<path d="M0 0L${R(Math.cos(a) * 900)} ${R(Math.sin(a) * 900)}L${R(Math.cos(b) * 900)} ${R(Math.sin(b) * 900)}Z" fill="#fff"/>`;
            },
          )}</g>`
        : '';
    return d + full(w, h, `fill="${u}"`) + rays;
  },
  flexover: (w, h) =>
    full(w, h, 'filter="url(#blot)" opacity=".16"') +
    full(w, h, 'filter="url(#blotl)" opacity=".13"') +
    times(
      7,
      (i) =>
        `<circle cx="${R(10 + (i * (w - 20)) / 6)}" cy="7" r="3.4" fill="#d9d9d4"/><circle cx="${R(10 + (i * (w - 20)) / 6)}" cy="7" r="1.6" fill="#222"/>`,
    ) +
    edge(w, h, 0.25),
  enamel: (w, h, c, o = {}) =>
    full(w, h, `fill="${c}"`) +
    full(w, h, 'filter="url(#brush)" opacity=".10"') +
    full(w, h, 'filter="url(#blot)" opacity=".18"') +
    (o.line === 0
      ? ''
      : rect(
          9,
          9,
          w - 18,
          h - 18,
          `fill="none" stroke="${o.line ?? '#fff'}" stroke-width="4" rx="10" filter="url(#rough)"`,
        ) +
        rect(
          16,
          16,
          w - 32,
          h - 32,
          `fill="none" stroke="${o.line2 ?? o.line ?? '#fff'}" stroke-width="1.6" rx="6" filter="url(#rough)"`,
        )),
  wood: (w, h, c = '#6b3a1a', o = {}) => {
    const n = o.planks ?? 4;
    return (
      full(w, h, `fill="${c}"`) +
      times(n, (i) =>
        rect(
          -3,
          (i * h) / n,
          w + 6,
          h / n,
          `fill="${i % 2 ? '#000' : '#fff'}" opacity="${R(0.03 + ((i * 7) % 5) * 0.012, 3)}"`,
        ),
      ) +
      grime(w, h, 'woodg', lum(c) > 0.45 ? 0.4 : 0.85) +
      times(
        n - 1,
        (i) =>
          `<path d="M-3 ${R(((i + 1) * h) / n)}H${w + 3}" stroke="#000" stroke-opacity=".6" stroke-width="2.2"/><path d="M-3 ${R(((i + 1) * h) / n + 1.8)}H${w + 3}" stroke="#fff" stroke-opacity=".12" stroke-width="1"/>`,
      ) +
      (o.wash === 0 ? '' : wash(w, h, o.wash ?? 4, '#ffd9a0', 0.45)) +
      edge(w, h, 0.5)
    );
  },
  slats: (w, h, c = '#7a4a26', o = {}) => {
    const n = o.n ?? 26,
      sw = w / n;
    return (
      full(w, h, 'fill="#120c08"') +
      times(n, (i) => {
        const [d, u] = i
          ? ['', 'url(#slat)']
          : [
              `<linearGradient id="slat"><stop offset="0" stop-color="${lite(c, 0.2)}"/><stop offset=".25" stop-color="${c}"/><stop offset=".8" stop-color="${dark(c, 0.35)}"/><stop offset="1" stop-color="${dark(c, 0.7)}"/></linearGradient>`,
              'url(#slat)',
            ];
        return d + rect(i * sw, -3, sw * 0.78, h + 6, `fill="${u}"`);
      })
        .replaceAll('slat"', 'slat' + uid + '"')
        .replaceAll('#slat)', '#slat' + uid++ + ')') +
      wash(w, h, 5, '#ffdca8', 0.4) +
      edge(w, h, 0.4)
    );
  },
  brick: (w, h, c = '#5a2c20', o = {}) => {
    const bh = 17,
      bw = 52;
    let s = full(w, h, `fill="${dark(c, 0.62)}"`);
    for (let y = -1, r = 0; y < h; y += bh, r++)
      for (let x = (-(r % 2) * bw) / 2 - 1; x < w; x += bw)
        s += rect(x, y, bw - 2.5, bh - 2.5, `rx="1.5" fill="${mix(dark(c, rnd(0.3)), '#8a5b45', rnd(0.18))}"`);
    return (
      s + full(w, h, 'filter="url(#grain)" opacity=".5"') + full(w, h, `fill="#05030a" opacity="${o.dim ?? 0.35}"`)
    );
  },
  turf: (w, h) => {
    let s = full(w, h, 'fill="#12330f"');
    for (let k = 0; k < 5; k++) {
      let p = '';
      for (let i = 0; i < 900; i++) {
        const x = rnd(w),
          y = rnd(-6, h + 14),
          a = rnd(-0.7, 0.7),
          l = rnd(8, 17);
        p += `M${R(x)} ${R(y)}l${R(Math.sin(a) * l)} ${R(-Math.cos(a) * l)}`;
      }
      s += `<path d="${p}" stroke="${['#0f3a10', '#1c5a17', '#2c7a1e', '#46992a', '#79bd45'][k]}" stroke-width="${k > 3 ? 1.1 : 1.9}" opacity="${k > 3 ? 0.7 : 0.95}"/>`;
    }
    return s + full(w, h, 'fill="#04120a" opacity=".38"') + wash(w, h, 4, '#fff4d0', 0.22) + edge(w, h, 0.5);
  },
  granite: (w, h, c = '#17181b') =>
    full(w, h, `fill="${c}"`) +
    full(w, h, 'filter="url(#grainl)" opacity=".28"') +
    full(w, h, 'filter="url(#blotl)" opacity=".08"') +
    (([d, u]) => d + full(w, h, `fill="${u}"`))(
      grad(
        [
          ['#ffffff', 0.2, 0],
          ['#ffffff', 0.34, 0.13],
          ['#ffffff', 0.4, 0.02],
          ['#ffffff', 0.5, 0.1],
          ['#ffffff', 0.56, 0],
        ],
        22,
      ),
    ) +
    edge(w, h, 0.4),
  marble: (w, h, c = '#efece6') =>
    full(w, h, `fill="${c}"`) +
    grime(w, h, 'marb', 0.6) +
    full(w, h, 'filter="url(#blot)" opacity=".10"') +
    edge(w, h, 0.2),
  led: (w, h, dot = 6) => {
    const id = 'd' + uid++;
    return [
      `<pattern id="${id}" width="${dot}" height="${dot}" patternUnits="userSpaceOnUse"><rect width="${dot}" height="${dot}" fill="#050505"/><circle cx="${dot / 2}" cy="${dot / 2}" r="${dot * 0.36}" fill="#1b0f0c"/></pattern><pattern id="${id}m" width="${dot}" height="${dot}" patternUnits="userSpaceOnUse"><circle cx="${dot / 2}" cy="${dot / 2}" r="${dot * 0.44}" fill="#fff"/></pattern><mask id="${id}k"><rect width="${w}" height="${h}" fill="url(#${id}m)"/></mask>`,
      id,
    ];
  },
};
// noise lives in user space, so a random shift keeps two boards from sharing the same dirt
const grime = (w, h, id, o) => {
  const x = Math.floor(rnd(4000)),
    y = Math.floor(rnd(900));
  return `<g transform="translate(${-x} ${-y})">${rect(x - 3, y - 3, w + 6, h + 6, `filter="url(#${id})" opacity="${R(o, 2)}"`)}</g>`;
};
const age = (w, h, o = 1, rust = 1) =>
  grime(w, h, 'streak', 0.34 * o) +
  grime(w, h, 'dust', 0.26 * o) +
  (rust
    ? `<g opacity="${R(rust * 0.9, 2)}">${(([d, u]) => {
        const id = 'k' + uid++;
        return `${d}<mask id="${id}"><path fill="none" stroke="#fff" stroke-width="16" d="M0 0H${w}V${h}H0Z" filter="url(#b4)"/><circle cx="6" cy="${h - 4}" r="30" fill="#fff" filter="url(#b9)"/><circle cx="${w - 8}" cy="4" r="26" fill="#fff" filter="url(#b9)"/><ellipse cx="${R(w * 0.37)}" cy="${h}" rx="50" ry="14" fill="#fff" filter="url(#b4)"/></mask><g mask="url(#${id})">${full(w, h, 'filter="url(#rust)"')}</g>`;
      })(['', ''])}</g>`
    : '');
const bulbs = (x, y, w, h, n, c = '#ffd98a') => {
  const per = 2 * (w + h);
  return times(n, (i) => {
    let d = (i / n) * per,
      px,
      py;
    if (d < w) [px, py] = [x + d, y];
    else if ((d -= w) < h) [px, py] = [x + w, y + d];
    else if ((d -= h) < w) [px, py] = [x + w - d, y + h];
    else [px, py] = [x, y + h - (d - w)];
    return `<circle cx="${R(px)}" cy="${R(py)}" r="7" fill="${c}" opacity=".35" filter="url(#b4)"/><circle cx="${R(px)}" cy="${R(py)}" r="3.4" fill="#fffbe8" stroke="${c}" stroke-width="1.4"/>`;
  });
};

/* ------------------------------------------------------------------ emblems, all drawn here, 100 x 100 */
const P = (d, at) => `<path d="${d}" ${at}/>`,
  C = (x, y, r, at) => `<circle cx="${R(x, 2)}" cy="${R(y, 2)}" r="${R(r, 2)}" ${at}/>`,
  E = (x, y, a, b, at) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" ${at}/>`;
const G = (stops, a) => {
  const [d, u] = grad(stops, a);
  return [d, u];
};
const steam = (x, y, c = '#fff', s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round" opacity=".9">${[-11, 0, 11].map((k) => `<path d="M${k} 0c-6-7 6-10 0-19"/>`).join('')}</g>`;
const coin = (x, y, r, t = '₹') => {
  const [d, u] = radial([['#fff6c8'], ['#f4c542', 0.55], ['#a86c12', 1]], 0.35, 0.3, 0.8);
  return (
    d +
    C(x, y, r, `fill="${u}" stroke="#7a4b0a" stroke-width="${R(r * 0.09, 2)}"`) +
    C(x, y, r * 0.76, `fill="none" stroke="#a5700f" stroke-width="${R(r * 0.08, 2)}"`) +
    T(t, [x - r * 0.55, y - r * 0.55, r * 1.1, r * 1.1], { f: 'pop7', c: '#7a4b0a' })
  );
};
const pagdi = (x, y, s = 1, c = '#b3122a') => {
  const [d, u] = G([lite(c, 0.28), c, dark(c, 0.45)], 70),
    [d2, u2] = G(['#fff0a8', '#e2aa2c', '#9a6411'], 60);
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">${d}${d2}` + // Puneri pagdi: low crown, rolled brim that rises to one side, gold beak in front
    P(
      'M-34 6C-38-14-20-30 2-30c22 0 36 12 36 30 0 5-2 8-5 10z',
      `fill="${u}" stroke="${dark(c, 0.65)}" stroke-width="1.6"`,
    ) +
    P(
      'M-30-8C-16-26 12-30 30-16M-33 0C-18-18 16-22 36-6M-14-25c-3 9-3 20 0 30M8-30c4 10 5 22 2 34',
      `fill="none" stroke="${dark(c, 0.5)}" stroke-width="1.5" opacity=".75"`,
    ) +
    P(
      'M-42 12C-44 1-32-4-18-4 2-4 26-8 40 0c7 4 6 13-2 15-24 5-56 6-72 4-5-1-8-3-8-7z',
      `fill="${u}" stroke="${dark(c, 0.65)}" stroke-width="1.6"`,
    ) +
    P('M-41 13C-22 6 14 8 43 6', `fill="none" stroke="url(#gold)" stroke-width="4.4"`) +
    P('M-8-33c2-10 12-13 19-8 5 4 3 10-2 13-5-2-11-3-17-5z', `fill="${u2}" stroke="#7a4b0a" stroke-width="1.2"`) +
    P('M22-4c4-8 14-9 17-1 1 5-3 10-8 11-6 0-10-4-9-10z', `fill="${u2}" stroke="#7a4b0a" stroke-width="1.2"`) +
    C(30.5, 1, 2.6, 'fill="#fff"') +
    '</g>'
  );
};
const flame = (x, y, s = 1) => {
  const [d, u] = G(['#ffec7a', '#ff8a1c', '#e02a0c'], 90);
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">${d}` +
    P(
      'M0 34C-20 34-26 18-20 4c2 6 6 8 8 8-4-18 4-32 14-44-2 14 14 20 18 34 2-3 3-6 3-10 8 16 4 42-23 42z',
      `fill="${u}"`,
    ) +
    P('M0 34c-10 0-13-9-9-18 2 4 4 4 5 4-1-8 3-14 7-19 0 8 9 13 8 22-1 7-5 11-11 11z', 'fill="#fff3b0"') +
    '</g>'
  );
};
const wadaV = (x, y, r) => {
  const [d, u] = radial([['#f7c25a'], ['#d9821c', 0.6], ['#8f4a0c', 1]], 0.38, 0.3, 0.75);
  let s = d + C(x, y, r, `fill="${u}" stroke="#6b3407" stroke-width="${R(r * 0.05, 2)}"`);
  for (let i = 0; i < 26; i++) {
    const a = rnd(TAU),
      q = rnd(r * 0.85);
    s += E(
      R(x + Math.cos(a) * q),
      R(y + Math.sin(a) * q),
      R(r * rnd(0.04, 0.1), 2),
      R(r * rnd(0.03, 0.07), 2),
      `fill="${pick(['#a85a10', '#ffd98a', '#8a4408', '#5d7a1e'])}" opacity=".75"`,
    );
  }
  return s;
};
const petal = (n, r1, w, c, st, off = 0) =>
  times(
    n,
    (i) =>
      `<path transform="rotate(${R(off + (i * 360) / n)})" d="M0 0C${-w} ${-r1 * 0.35} ${-w * 0.7} ${-r1 * 0.8} 0 ${-r1}C${w * 0.7} ${-r1 * 0.8} ${w} ${-r1 * 0.35} 0 0Z" fill="${c}" stroke="${st}" stroke-width="1.2"/>`,
  );
const idli = (x, y, r = 20) => {
  const [d, u] = radial([['#ffffff'], ['#fbf7ea', 0.6], ['#d5ccb2', 1]], 0.4, 0.25, 0.85);
  return (
    d +
    E(x, y + r * 0.24, r * 1.02, r * 0.62, 'fill="#000" opacity=".22"') +
    E(x, y, r, r * 0.64, `fill="${u}" stroke="#c9bfa3" stroke-width="1"`) +
    E(x - r * 0.15, y - r * 0.2, r * 0.5, r * 0.2, 'fill="#fff" opacity=".8"') +
    times(7, () => C(x + rnd(-r * 0.7, r * 0.7), y + rnd(-r * 0.35, r * 0.4), 0.8, 'fill="#cfc5a8"'))
  );
};
const LOGO = {
  star: () => {
    let s =
      C(50, 50, 49, 'fill="#fff"') +
      C(50, 50, 46.5, 'fill="#0a4a30"') +
      C(50, 50, 32.5, 'fill="#fff"') +
      C(50, 50, 31, 'fill="#0f6b45"') +
      arcT('स्टारपैसा', 50, 50, 36.4, 0, { f: 'pop7', fs: 11.5, ls: 0.02 }) +
      arcT('COFFEE · PUNE', 50, 50, 43.4, 180, { f: 'pop7', fs: 8.6, in: 1, ls: 0.06 }) +
      P('M10.5 50l3.6-2-.3-4 3 2.700 3.600-1.800-1.500 3.800 2.600 3-4-.2-2.200 3.400-.9-3.900z', 'fill="#f4c542"') +
      P('M81.500 50l3.600-2-.3-4 3 2.700 3.600-1.800-1.500 3.800 2.600 3-4-.2-2.200 3.400-.9-3.900z', 'fill="#f4c542"');
    const v = Array.from({ length: 10 }, (_, i) => {
      const a = (i * TAU) / 10 - TAU / 4,
        r = i % 2 ? 10.6 : 26;
      return [50 + Math.cos(a) * r, 51 + Math.sin(a) * r];
    });
    s += P(
      'M' + v.map((p) => p.map((n) => R(n)).join(' ')).join('L') + 'Z',
      'fill="#e9b93a" stroke="#e9b93a" stroke-width="4" stroke-linejoin="round"',
    );
    for (let i = 0; i < 10; i++) {
      const a = v[i],
        b = v[(i + 1) % 10];
      s += coin((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 4);
    }
    for (let i = 0; i < 10; i++) s += coin(...v[i], i % 2 ? 4.2 : 4.8);
    return s + coin(50, 51, 8.6);
  },
  check: (c) =>
    rect(8, 14, 74, 74, `rx="9" fill="none" stroke="${c}" stroke-width="8"`) +
    P(
      'M25 47L46 68 90 12',
      'fill="none" stroke="#c6ff2e" stroke-width="17" stroke-linejoin="miter" stroke-linecap="butt"',
    ),
  bars: (c) =>
    [
      [8, 62],
      [30, 45],
      [52, 28],
      [74, 10],
    ]
      .map(([x, y]) => P(`M${x} 88V${y + 8}l18-8V88z`, `fill="${c}"`))
      .join('') + P('M4 95H96', `stroke="${c}" stroke-width="4"`),
  ma: () => {
    const [d, u] = G(['#ffe26a', '#ffbf10', '#e08a00']);
    return (
      d +
      `<g filter="url(#shd)">${P('M12 42H90M80 42V90M27 42C27 60 27 66 27 71c0 12-16 12-16 2 0-9 12-10 20-7 9 3 30 3 49 0', `fill="none" stroke="${u}" stroke-width="12.500" stroke-linecap="round" stroke-linejoin="round"`)}${P('M27 60C28 34 46 32 53 58 58 32 78 34 80 60', `fill="none" stroke="${u}" stroke-width="11" stroke-linecap="round"`)}</g>` +
      pagdi(53, 23, 0.74)
    );
  },
  pagdi: () => {
    const w = '#fff';
    return (
      C(50, 50, 48, 'fill="#fff"') +
      C(50, 50, 45, 'fill="#c8102e"') +
      P('M30 92C20 70 24 48 40 42h26c12 8 14 30 4 50z', `fill="${w}" stroke="#7a1010" stroke-width="1.6"`) +
      P('M72 58l17 5-16 7z', 'fill="#ffb400" stroke="#8a4a00" stroke-width="1.4"') +
      P('M66 70c9 0 11 12 4 17-6-2-8-10-4-17z', 'fill="#e01525"') +
      C(61, 54, 4.2, 'fill="#111"') +
      C(62.3, 52.7, 1.4, 'fill="#fff"') +
      P('M55 47c4-4 9-4 12-1', 'fill="none" stroke="#111" stroke-width="2.600"') +
      P('M52 68c6-6 12-6 17-3 5-3 9-2 13 3-4 1-8 1-12-1-6 3-12 4-18 1z', 'fill="#1a1a1a"') +
      P('M36 60c-8 8-6 22 2 28M44 66c-5 8-4 16 0 22', 'fill="none" stroke="#c9c9c9" stroke-width="2"') +
      pagdi(48, 33, 0.82)
    );
  },
  wada: (c) => {
    const [d, u] = G(['#8a4a1c', '#5a2c0e']);
    return (
      d +
      P('M50 3L93 38H7z', 'fill="#f6b73c" stroke="#fff" stroke-width="3" stroke-linejoin="round"') +
      P(
        'M7 38H93V46Q82 42 74 47 64 41 56 47 47 42 38 47 28 41 20 47 13 43 7 46z',
        'fill="#d98a26" stroke="#fff" stroke-width="2"',
      ) +
      [
        [50, 17, 5],
        [38, 29, 5],
        [61, 30, 5.5],
      ]
        .map(([x, y, r]) => C(x, y, r, 'fill="#c21f1a"'))
        .join('') +
      P('M47 26l5 2M29 34l5-1M70 34l4 1M54 9l2 3', 'stroke="#2d7a2a" stroke-width="3" stroke-linecap="round"') +
      rect(12, 48, 76, 48, 'fill="#fff"') +
      rect(16, 50, 10, 46, `fill="${u}"`) +
      rect(74, 50, 10, 46, `fill="${u}"`) +
      P('M29 96V70C29 58 38 52 50 52s21 6 21 18v26z', `fill="${u}" stroke="#3a1a06" stroke-width="2"`) +
      P('M50 53V96M33 64H67M31 76H69M31 87H69', 'stroke="#2a1204" stroke-width="2"') +
      [
        [38, 70],
        [44, 70],
        [56, 70],
        [62, 70],
        [38, 82],
        [44, 82],
        [56, 82],
        [62, 82],
      ]
        .map(([x, y]) => C(x, y, 1.9, 'fill="#e6b94a"'))
        .join('') +
      C(47, 78, 2.6, 'fill="none" stroke="#ffd968" stroke-width="1.600"') +
      C(53, 78, 2.6, 'fill="none" stroke="#ffd968" stroke-width="1.600"')
    );
  },
  arrows: () =>
    rect(4, 4, 92, 92, 'rx="14" fill="#ffd21a"') +
    P('M14 30h18v16h16v16h16v16h22v8H56V70H40V54H24V38H14z', 'fill="#0b5a2c"') +
    C(56, 22, 8, 'fill="#0b5a2c"') +
    P('M50 32h13l5 18-7 2-3-8v14l5 0 0 0-9 0-6-6z', 'fill="#0b5a2c"') +
    `<g transform="rotate(38 74 46)">${rect(62, 39, 26, 12, 'rx="6" fill="#b86a1c" stroke="#5a2c06" stroke-width="1.600"')}${P('M64 45H86', 'stroke="#2f8f3a" stroke-width="3.400"')}${P('M66 47.500H84', 'stroke="#e33" stroke-width="2"')}</g>` +
    P('M16 62v20m-7-8l7 9 7-9', 'fill="none" stroke="#0b5a2c" stroke-width="5.500"'),
  cup: (c) =>
    steam(45, 26, c, 1) +
    P('M12 36H76V54C76 74 64 84 44 84S12 74 12 54z', `fill="${c}"`) +
    P('M76 42c20-4 20 26-3 25', `fill="none" stroke="${c}" stroke-width="7"`) +
    P('M6 91H84', `stroke="${c}" stroke-width="6" stroke-linecap="round"`),
  glass: () => {
    const [d, u] = G(['#c98142', '#a55a22', '#7a3a10']);
    return (
      d +
      steam(50, 24, '#fff', 0.95) +
      P('M22 28H78L70 94H30z', 'fill="#fff" opacity=".30" stroke="#fff" stroke-width="3"') +
      P('M25 40H75L69 90H31z', `fill="${u}"`) +
      E(50, 40, 25, 4.5, 'fill="#d9995c"') +
      [33, 42, 50, 58, 67]
        .map((x) =>
          P(`M${x} 46L${R(50 + (x - 50) * 0.8)} 89`, 'stroke="#fff" stroke-opacity=".38" stroke-width="2.600"'),
        )
        .join('') +
      P('M24 30H76', 'stroke="#fff" stroke-width="3"')
    );
  },
  kettle: () => {
    const [d, u] = G(['#f7f9fa', '#c3ccd2', '#7f8a92'], 20);
    return (
      d +
      steam(20, 28, '#fff', 0.7) +
      P('M30 40C10 40 14 22 8 30c4 10 6 26 22 32z', `fill="${u}" stroke="#4c565c" stroke-width="2"`) +
      E(56, 62, 32, 28, `fill="${u}" stroke="#4c565c" stroke-width="2"`) +
      E(56, 36, 17, 5, 'fill="#dfe5e8" stroke="#4c565c" stroke-width="2"') +
      C(56, 28, 5, 'fill="#222"') +
      P('M34 38C32 4 80 4 78 38', 'fill="none" stroke="#333" stroke-width="5"') +
      P('M38 52c3-8 10-12 18-12', 'fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"') +
      T('चहा', [38, 54, 36, 20], { f: 'baloo8', c: '#7a2d0c' })
    );
  },
  kunku: () => {
    const bowl = (x, c) => {
      const [d, u] = G(['#fff0a8', '#e2aa2c', '#8a5a10']);
      return (
        d +
        P(`M${x - 21} 60Q${x} 34 ${x + 21} 60z`, `fill="${c}"`) +
        E(x, 60, 22, 6, `fill="${dark(c, 0.15)}" stroke="#e8b63c" stroke-width="3"`) +
        P(
          `M${x - 22} 61C${x - 20} 84 ${x + 20} 84 ${x + 22} 61C${x + 12} 68 ${x - 12} 68 ${x - 22} 61z`,
          `fill="${u}"`,
        ) +
        P(`M${x - 9} 78h18l4 12h-26z`, `fill="${u}"`) +
        P(`M${x - 5} 45q5-5 10 0`, `fill="none" stroke="${lite(c, 0.4)}" stroke-width="2.400" stroke-linecap="round"`)
      );
    };
    return (
      bowl(27, '#ffc400') +
      bowl(73, '#c80f1e') +
      P('M50 8c7 10 9 14 9 19a9 9 0 0 1-18 0c0-5 2-9 9-19z', 'fill="#e01525" stroke="#ffe14d" stroke-width="2.600"')
    );
  },
  topi: (c) => {
    const [d, u] = G(['#3f9ad0', c, dark(c, 0.35)]);
    return (
      d +
      P('M6 66C10 40 32 24 62 22c18-2 30 10 32 28l1 14C70 58 34 62 8 76z', `fill="${u}"`) +
      P(
        'M5 68C34 54 70 50 96 57l0 14C66 66 34 71 8 84 5 80 4 73 5 68z',
        `fill="${lite(c, 0.16)}" stroke="${dark(c, 0.4)}" stroke-width="1.500"`,
      ) +
      P('M20 56C36 38 60 34 90 42', `fill="none" stroke="${dark(c, 0.35)}" stroke-width="2"`) +
      P('M30 77l0 0', '')
    );
  },
  ring: () => {
    const [d, u] = radial([
      ['#e8a13c', 0.3],
      ['#c9731a', 0.8],
      ['#8f4a0c', 1],
    ]);
    let s =
      d +
      C(50, 52, 45, `fill="${u}"`) +
      P(
        'M50 10c10-2 14 5 22 7 9 3 17 12 18 24 1 9-3 12-2 20-3 10-12 15-19 20-8 3-12-1-20 2-9 1-16-4-23-9-8-6-14-13-13-24 1-8-1-14 5-21 6-9 14-9 20-15 4-2 8-4 12-4z',
        'fill="#ff7cb8"',
      ) +
      P('M20 36c4-8 10-10 16-13', 'fill="none" stroke="#ffc4e0" stroke-width="5" stroke-linecap="round"') +
      C(50, 50, 15.5, 'fill="#a55a12"') +
      C(50, 52, 13.5, 'fill="#ff5a9d"');
    for (let i = 0; i < 30; i++) {
      const a = rnd(TAU),
        q = rnd(20, 35);
      s += `<rect x="-3.600" y="-1.300" width="7.200" height="2.600" rx="1.300" fill="${pick(['#fff', '#ffe14d', '#39c26d', '#c8102e', '#4aa8ff'])}" transform="translate(${R(50 + Math.cos(a) * q)} ${R(49 + Math.sin(a) * q)}) rotate(${R(rnd(180))})"/>`;
    }
    return s;
  },
  pizza: () => {
    let s = C(50, 50, 47, 'fill="#c9802c"') + C(50, 50, 40, 'fill="#ffd05a"');
    for (const [x, y] of [
      [36, 32],
      [64, 34],
      [50, 54],
      [30, 58],
      [70, 62],
      [48, 76],
    ])
      s += C(x, y, 7.5, 'fill="#c8251c" stroke="#8a140e" stroke-width="1.400"');
    for (let i = 0; i < 14; i++) {
      const a = rnd(TAU),
        q = rnd(33);
      s += E(
        R(50 + Math.cos(a) * q),
        R(50 + Math.sin(a) * q),
        3.4,
        1.7,
        `fill="${pick(['#2f8f3a', '#2f8f3a', '#1b1b1b'])}"`,
      );
    }
    return (
      s +
      times(
        8,
        (i) =>
          `<path d="M50 50L${R(50 + 47 * Math.cos((i * TAU) / 8 + 0.2))} ${R(50 + 47 * Math.sin((i * TAU) / 8 + 0.2))}" stroke="#a5661c" stroke-width="1.600"/>`,
      )
    );
  },
  fire: () =>
    flame(50, 34, 0.98) +
    P('M12 62H88L80 94H20z', 'fill="#8a3f1c" stroke="#4a1d0a" stroke-width="2"') +
    P('M34 94V80q16-13 32 0v14z', 'fill="#1a0703"') +
    P('M38 93q12-14 24 0z', 'fill="#ff8a1c"') +
    P('M6 62q8-9 16 0zM78 62q8-9 16 0zM42 62q8-9 16 0z', 'fill="#a8532a"') +
    P('M20 72H80', 'stroke="#c97a4a" stroke-width="2.400" stroke-dasharray="4 5"'),
  leaf: (c = '#2f7d32') => {
    const [d, u] = G([lite(c, 0.45), c, dark(c, 0.25)], 60);
    return (
      d +
      P('M12 88C6 40 34 10 92 8 92 62 66 92 20 84z', `fill="${u}"`) +
      P(
        'M6 96C28 62 50 42 78 22M34 62l-6-22M34 62l26 2M50 46l-4-20M50 46l24 0',
        `fill="none" stroke="${lite(c, 0.8)}" stroke-width="3.400" stroke-linecap="round"`,
      )
    );
  },
  paan: () => {
    const [d, u] = G(['#7fd04a', '#2f9a35', '#0f5a22'], 60);
    return (
      d +
      P(
        'M50 96C46 84 8 72 8 40 8 20 30 10 50 26 70 10 92 20 92 40 92 72 54 84 50 96z',
        `fill="${u}" stroke="#0a3d16" stroke-width="2"`,
      ) +
      P(
        'M50 26V92M50 40C36 40 24 46 16 58M50 40c14 0 26 6 34 18M50 56c-10 1-18 6-24 15M50 56c10 1 18 6 24 15',
        'fill="none" stroke="#c9f0a0" stroke-width="2.400"',
      ) +
      P('M50 26c0-8 4-14 10-20', 'fill="none" stroke="#2f9a35" stroke-width="4.500" stroke-linecap="round"') +
      C(50, 56, 11, 'fill="#c8102e" stroke="#ffd968" stroke-width="2.500"') +
      C(47, 53, 3, 'fill="#ff8a9a"')
    );
  },
  est: (c) =>
    C(50, 50, 47, `fill="none" stroke="${c}" stroke-width="3.500"`) +
    C(50, 50, 41, `fill="none" stroke="${c}" stroke-width="1.500"`) +
    arcT('कॅफे फूडलक · पुणे', 50, 50, 30.5, 0, { f: 'mukta8', fs: 10, c }) +
    arcT('बन मस्का · चहा', 50, 50, 38, 180, { f: 'mukta8', fs: 10, c, in: 1 }) +
    T('स्थापना', [28, 34, 44, 12], { f: 'mukta8', c }) +
    T('१९३५', [23, 48, 54, 21], { f: 'rozha', c }),
  lotus: () => {
    const g = (o, w, h, c) =>
      `<path transform="translate(50 82) rotate(${o})" d="M0 0C${-w} ${-h * 0.4} ${-w * 0.6} ${-h * 0.8} 0 ${-h}C${w * 0.6} ${-h * 0.8} ${w} ${-h * 0.4} 0 0Z" fill="${c}" stroke="#a81e5a" stroke-width="1.400"/>`;
    const [d, u] = G(['#ff9cc6', '#ffd9e8', '#fff'], 90);
    return (
      d +
      [-74, 74, -50, 50].map((o) => g(o, 17, 46, '#f277ab')).join('') +
      [-28, 28].map((o) => g(o, 18, 60, u)).join('') +
      g(0, 19, 68, u) +
      P('M10 86q40 14 80 0', 'fill="none" stroke="#2f8f3a" stroke-width="5" stroke-linecap="round"') +
      C(50, 78, 4, 'fill="#ffd21a"')
    );
  },
  diya: () => {
    const [d, u] = G(['#f0a04a', '#b5561a', '#6b2a08']);
    return (
      d +
      C(50, 32, 28, 'fill="#ffd24a" opacity=".30" filter="url(#b4)"') +
      flame(50, 33, 0.72) +
      P(
        'M4 56C14 62 30 64 50 64s36-2 46-8C92 84 72 94 50 94S8 84 4 56z',
        `fill="${u}" stroke="#4a1a04" stroke-width="1.800"`,
      ) +
      E(50, 59, 40, 6, 'fill="#5a2206"') +
      P('M50 60V54', 'stroke="#fff" stroke-width="5" stroke-linecap="round"') +
      [22, 36, 50, 64, 78].map((x) => C(x, 78 - Math.abs(x - 50) * 0.12, 3.4, 'fill="#ffe08a"')).join('')
    );
  },
  idli: () =>
    E(50, 70, 48, 20, 'fill="#8e999f"') +
    E(50, 67, 48, 20, 'fill="#e9eef0" stroke="#9aa4aa" stroke-width="1.500"') +
    E(50, 67, 38, 14, 'fill="#3f9a3f"') +
    idli(33, 58, 21) +
    idli(62, 52, 21) +
    E(78, 72, 13, 6.5, 'fill="#c9d0d4"') +
    E(78, 71, 10.5, 4.6, 'fill="#d9721c"') +
    steam(48, 32, '#fff', 0.8),
  pot: () => {
    const [d, u] = G(['#fff0a8', '#e8b63c', '#93600f']);
    const tr = (x, y, c, c2) =>
      P(
        `M${x - 9} ${y + 5}L${x} ${y - 7}L${x + 9} ${y + 5}L${x} ${y + 9}z`,
        `fill="${c}" stroke="${c2}" stroke-width="1"`,
      );
    return (
      d +
      tr(38, 34, '#fff2d0', '#c9a45a') +
      tr(58, 33, '#fff2d0', '#c9a45a') +
      tr(48, 24, '#ffb14a', '#b5661a') +
      tr(28, 45, '#8fcf6a', '#4a8a2a') +
      tr(48, 44, '#ffb14a', '#b5661a') +
      tr(69, 45, '#ffd1e0', '#c06a8a') +
      P('M10 52H90C88 72 74 80 50 80S12 72 10 52z', `fill="${u}" stroke="#6b430a" stroke-width="1.800"`) +
      P('M34 80h32l8 14H26z', `fill="${u}" stroke="#6b430a" stroke-width="1.800"`) +
      P('M14 60H86', 'stroke="#8a5a10" stroke-width="2" stroke-dasharray="3 4"')
    );
  },
  dots: (c) =>
    [
      [34, 42, 22, '#6a2fb0'],
      [66, 52, 24, '#7f3cd0'],
      [42, 74, 18, '#5a2496'],
    ]
      .map(([x, y, r, k]) => {
        const [d, u] = radial([['#e2c4ff'], [k, 0.5], [dark(k, 0.5), 1]], 0.35, 0.3, 0.8);
        return d + E(x, y, r * 0.86, r, `fill="${u}"`);
      })
      .join('') +
    P(
      'M34 22C38 8 54 6 64 10M66 28C66 18 64 14 60 9',
      'fill="none" stroke="#4f8a2f" stroke-width="4" stroke-linecap="round"',
    ) +
    P('M62 10c8-9 20-8 26-2-8 7-18 8-26 2z', 'fill="#6fb544"'),
  bag: (c) =>
    P('M36 26V10h28v16', `fill="none" stroke="${c}" stroke-width="6"`) +
    rect(16, 26, 68, 62, `rx="10" fill="${c}"`) +
    P('M30 32v50M44 32v50', 'stroke="#111827" stroke-width="3" opacity=".6"') +
    P('M72 40a14 14 0 1 0 0 26 16 16 0 0 1 0-26z', 'fill="#ffd21a"') +
    C(28, 93, 5, `fill="${c}"`) +
    C(72, 93, 5, `fill="${c}"`),
  crest: (c) => {
    const um = (r) =>
      `<g transform="rotate(${r} 50 56)"><path d="M50 20V92q0 6 6 6t6-6" fill="none" stroke="${c}" stroke-width="3.200"/><path d="M50 12L43 60q7 6 14 0z" fill="${c}"/></g>`;
    return (
      um(48) +
      um(-48) +
      P('M26 34H74V60C74 78 62 86 50 92 38 86 26 78 26 60z', `fill="#14213d" stroke="${c}" stroke-width="3.500"`) +
      T('फ', [36, 46, 28, 32], { f: 'rozha', c }) +
      pagdi(50, 24, 0.56, '#8c1119')
    );
  },
  feet: (c) => {
    const f = (x, y, m) =>
      `<g transform="translate(${x} ${y}) scale(${m} 1)"><path d="M-2 40C-14 40-13 24-9 14-14 0-10-14 2-14 15-14 15 2 10 12 13 26 10 40-2 40z" fill="${c}"/>${[
        [-9, -21, 3.3],
        [-2, -25, 3.5],
        [5, -25, 3.8],
        [13, -21, 5],
      ]
        .map(([a, b, r]) => C(a, b, r, `fill="${c}"`))
        .join('')}</g>`;
    return f(28, 54, -1) + f(72, 40, 1);
  },
  spark: (c) =>
    P('M50 6C28 6 18 22 18 36c0 14 10 20 14 30h36c4-10 14-16 14-30C82 22 72 6 50 6z', 'fill="#ffd21a"') +
    P('M34 72H66M36 80H64M42 88H58', `stroke="${c}" stroke-width="6" stroke-linecap="round"`) +
    P('M54 18L36 42H49L44 60 64 34H51z', 'fill="#c4122f"'),
  mango: () => {
    const [d, u] = radial([['#fff08a'], ['#ffc21c', 0.35], ['#ff8a12', 0.75], ['#e0500c', 1]], 0.38, 0.35, 0.8);
    const id = 'm' + uid++;
    return (
      d +
      `<mask id="${id}"><rect width="100" height="100" fill="#fff"/><circle cx="4" cy="44" r="16" fill="#000"/><circle cx="9" cy="62" r="10" fill="#000"/></mask><g mask="url(#${id})">${P('M44 20C66 12 92 28 93 54 94 78 74 95 52 94 26 93 6 76 6 54 6 34 24 26 44 20z', `fill="${u}"`)}${P('M60 28c14 3 22 12 24 24', 'fill="none" stroke="#fff6c0" stroke-width="5" stroke-linecap="round" opacity=".8"')}</g>` +
      P('M46 21c0-6-2-10-6-14', 'fill="none" stroke="#5a3a12" stroke-width="5" stroke-linecap="round"') +
      P('M48 14C54 2 72-2 84 6 76 18 60 22 48 14z', 'fill="#3f9a35"') +
      P('M50 13q16-7 30-6', 'fill="none" stroke="#bfe89a" stroke-width="1.800"')
    );
  },
  specs: (c) =>
    C(27, 42, 20, `fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="7"`) +
    C(73, 42, 20, `fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="7"`) +
    P('M46 38q4-5 8 0', `fill="none" stroke="${c}" stroke-width="6"`) +
    P(
      'M50 72C44 64 32 64 27 72 22 78 14 78 8 74 14 90 38 92 50 78 62 92 86 90 92 74 86 78 78 78 73 72 68 64 56 64 50 72z',
      `fill="${c}"`,
    ),
  cross: () =>
    P(
      'M36 8H64V36H92V64H64V92H36V64H8V36H36z',
      'fill="#12a150" stroke="#fff" stroke-width="5" stroke-linejoin="round"',
    ),
  times: () => {
    const cap = (r, a, b) =>
      `<g transform="rotate(${r} 50 50)">${rect(4, 36, 46, 28, `fill="${a}"`)}${rect(50, 36, 46, 28, `fill="${b}"`)}<rect x="4" y="36" width="92" height="28" rx="14" fill="none" stroke="#fff" stroke-width="4"/><rect x="14" y="41" width="70" height="6" rx="3" fill="#fff" opacity=".45"/></g>`;
    const id = 'c' + uid++;
    return `<clipPath id="${id}"><rect x="2" y="34" width="96" height="32" rx="16" transform="rotate(45 50 50)"/><rect x="2" y="34" width="96" height="32" rx="16" transform="rotate(-45 50 50)"/></clipPath><g clip-path="url(#${id})">${cap(45, '#ffd21a', '#fff')}${cap(-45, '#19b35a', '#fff')}</g>`;
  },
  wave: (c) =>
    P(
      'M6 40H58C76 40 76 16 60 16 50 16 47 24 50 30M6 56H80C98 56 98 82 80 82 70 82 67 73 71 67M6 72H44C58 72 58 92 45 92 38 92 35 86 38 81',
      `fill="none" stroke="${c}" stroke-width="8.500" stroke-linecap="round"`,
    ),
  dumb: (c) =>
    `<g transform="rotate(-24 50 50)">${rect(26, 45, 48, 10, 'fill="#cfd6dc"')}${[
      [4, 32, 9, 36],
      [14, 22, 14, 56],
      [72, 22, 14, 56],
      [87, 32, 9, 36],
    ]
      .map(([x, y, w, h]) =>
        rect(x, y, w, h, `rx="3" fill="${c}" stroke="#000" stroke-opacity=".5" stroke-width="1.500"`),
      )
      .join('')}</g>`,
  key: () => {
    const g = 'url(#brass)';
    return (
      C(30, 34, 24, `fill="none" stroke="${g}" stroke-width="11"`) +
      P('M46 50L88 92', `stroke="${g}" stroke-width="11"`) +
      P('M70 74l12-12M80 84l10-10', `stroke="${g}" stroke-width="9"`) +
      C(30, 34, 9, 'fill="#ffd21a"') +
      T('पु', [24, 27, 12, 14], { f: 'mukta8', c: '#1b4da1' })
    );
  },
  fort: (c) =>
    P('M2 84L22 48 30 56 44 26H72L82 52 98 84z', `fill="${c}"`) +
    P('M44 26V14h6v6h5V14h6v6h5V14h6V26z', `fill="${c}"`) +
    P('M52 44c0-10 12-10 12 0v12H52z', 'fill="#0d5ea6"') +
    P('M58 14V1', `stroke="${c}" stroke-width="2.400"`) +
    P('M58 1l16 3-7 3 7 3-16 3z', 'fill="#ff7a1a"') +
    P('M20 84L34 62 42 84M66 84L78 62 88 84', 'fill="none" stroke="#0d5ea6" stroke-width="3" opacity=".6"') +
    P('M2 92H98', `stroke="${c}" stroke-width="4"`),
  katta: (c) =>
    `<g transform="translate(6 -2) scale(.42)">${steam(50, 24, c, 1)}${P('M24 30H76L70 92H30z', `fill="${c}"`)}</g><g transform="translate(52 -2) scale(.42)">${steam(50, 24, c, 1)}${P('M24 30H76L70 92H30z', `fill="${c}"`)}</g>` +
    rect(2, 40, 96, 13, `rx="2" fill="${c}"`) +
    rect(10, 56, 80, 38, `fill="${c}"`) +
    P(
      'M10 68H90M10 81H90M36 56V68M64 56V68M24 68V81M50 68V81M76 68V81M36 81V94M64 81V94',
      'stroke="#e4002b" stroke-width="2.600"',
    ),
  waves: (c) =>
    C(66, 30, 15, `fill="${c}"`) +
    P('M28 62C30 40 28 26 22 14', 'fill="none" stroke="#fff" stroke-width="5"') +
    P(
      'M22 14C10 8 2 14 0 24 8 18 16 16 22 14 12 20 10 30 14 38 18 28 20 20 22 14 30 18 36 26 36 36 40 24 34 14 22 14 32 8 42 10 46 18 42 4 28 4 22 14z',
      'fill="#fff"',
    ) +
    P(
      'M0 66q12-12 25 0t25 0 25 0 25 0v8q-12 12-25 0t-25 0-25 0-25 0zM0 84q12-12 25 0t25 0 25 0 25 0v8q-12 12-25 0t-25 0-25 0-25 0z',
      `fill="${c}"`,
    ),
  bead: (c) => {
    const [d, u] = radial([['#e0915a'], ['#8a3f1c', 0.55], ['#3d1606', 1]], 0.4, 0.3, 0.8);
    return (
      d +
      C(50, 50, 46, `fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="1 7.500" stroke-linecap="round"`) +
      C(50, 50, 37, `fill="${u}"`) +
      [-24, -12, 0, 12, 24]
        .map((k) => P(`M50 14Q${50 + k * 2.4} 50 50 86`, 'fill="none" stroke="#2a0d03" stroke-width="3"'))
        .join('') +
      times(26, () => {
        const a = rnd(TAU),
          q = rnd(30);
        return C(50 + Math.cos(a) * q, 50 + Math.sin(a) * q, 2.2, 'fill="#c97a45" opacity=".6"');
      }) +
      C(50, 13, 4, 'fill="#ffd968"') +
      C(50, 87, 4, 'fill="#ffd968"')
    );
  },
  thumb: (c) =>
    C(50, 50, 48, 'fill="#fff"') +
    P(
      'M24 46h14v36H24zM42 46C52 40 52 28 53 18c10-2 14 8 9 24h16c7 0 8 8 3 11 4 4 2 10-3 11 3 4 1 9-4 10 1 5-2 8-7 8H50c-4 0-6-2-8-4z',
      'fill="#0b4ea2"',
    ),
  coin: () => coin(50, 50, 47),
  peacock: () => {
    let s = '';
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 9 - r; i++) {
        const a = ((-80 + (i + r * 0.5) * 20) * Math.PI) / 180,
          q = r ? 32 : 44,
          x = 50 + Math.sin(a) * q,
          y = 66 - Math.cos(a) * q;
        s +=
          P(`M50 72L${R(x)} ${R(y)}`, 'stroke="#1f8a5a" stroke-width="3"') +
          E(R(x), R(y), 7, 7, 'fill="#d9a62c"') +
          C(x, y, 5, 'fill="#1f8a5a"') +
          C(x, y, 2.8, 'fill="#1a3fa8"');
      }
    return (
      s +
      P(
        'M50 92C36 92 34 74 44 66 48 60 44 50 50 46 57 48 56 56 54 62 62 72 62 90 50 92z',
        'fill="#1b55c8" stroke="#ffe08a" stroke-width="1.500"',
      ) +
      C(51, 51, 1.4, 'fill="#fff"') +
      P('M44 51l-6 2 6 1z', 'fill="#ffb400"') +
      P('M50 45l-4-7M50 45v-8M50 45l4-7', 'stroke="#ffe08a" stroke-width="1.500"')
    );
  },
  globe: () => {
    const [d, u] = radial([['#8fd0ff'], ['#2a86d8', 0.6], ['#0a3d7a', 1]], 0.35, 0.3, 0.8);
    return (
      d +
      C(50, 58, 38, `fill="${u}"`) +
      P(
        'M28 40c8-6 16-4 18 2s-6 8-6 14-8 4-12-2-4-10 0-14zM54 34c10-2 22 4 26 14 2 8-6 6-10 12s-2 14-8 12-4-12-8-16-6-20 0-22zM44 76c6-2 12 2 10 8s-10 4-12 0 0-7 2-8z',
        'fill="#5fbf55"',
      ) +
      P(
        'M30 24C22 22 22 8 34 9 38 0 58 0 62 8 74 6 78 20 68 24L66 34H32z',
        'fill="#fff" stroke="#b9c4cc" stroke-width="1.800"',
      ) +
      P('M32 29H67', 'stroke="#c9d2d8" stroke-width="2"') +
      `<g transform="translate(50 60) rotate(-20)"><ellipse rx="52" ry="13" fill="none" stroke="#ffd21a" stroke-width="3" stroke-dasharray="7 5"/></g>` +
      P('M84 34l13-8-3 15-4-4-5 4z', 'fill="#ffd21a"')
    );
  },
  vada: () => {
    const bun = (y, f) => {
      const [d, u] = G(f ? ['#f7cf8a', '#d9953c', '#a55f18'] : ['#d9953c', '#e8b56a']);
      return (
        d +
        (f
          ? P(`M10 ${y}C10 ${y - 40} 90 ${y - 40} 90 ${y}z`, `fill="${u}" stroke="#7a430c" stroke-width="1.600"`)
          : P(
              `M10 ${y}H90C90 ${y + 20} 82 ${y + 22} 74 ${y + 22}H26C16 ${y + 22} 10 ${y + 20} 10 ${y}z`,
              `fill="${u}" stroke="#7a430c" stroke-width="1.600"`,
            ))
      );
    };
    return (
      bun(74, 0) +
      wadaV(50, 58, 27) +
      P('M8 66q10 9 20 0t22 0 22 0 20 0v7H8z', 'fill="#3aa33a"') +
      bun(48, 1) +
      P('M26 24q14-10 30-7', 'fill="none" stroke="#fff3d0" stroke-width="5" stroke-linecap="round" opacity=".8"') +
      P('M66 14c12-8 24-6 30 2-8 2-12 0-18 4-4 2-8 0-12-6z', 'fill="#2f9a35"') +
      P('M96 16q4-3 3-8', 'fill="none" stroke="#2f9a35" stroke-width="2.600"')
    );
  },
  crown: (c = '#f0d58a') =>
    P(
      'M8 76L4 26 28 48 50 10 72 48 96 26 92 76z',
      `fill="url(#gold)" stroke="#7a4b0a" stroke-width="2" stroke-linejoin="round"`,
    ) +
    rect(8, 80, 84, 12, 'rx="3" fill="url(#gold)" stroke="#7a4b0a" stroke-width="1.500"') +
    [
      [4, 24],
      [50, 8],
      [96, 24],
    ]
      .map(([x, y]) => C(x, y, 5, 'fill="#e01525" stroke="#7a4b0a"'))
      .join('') +
    [
      [28, 65],
      [50, 60],
      [72, 65],
    ]
      .map(([x, y]) => C(x, y, 5, 'fill="#1b9a6a" stroke="#fff" stroke-width="1.200"'))
      .join(''),
  hen: () =>
    P(
      'M20 62C14 44 24 34 34 36 34 22 42 12 54 14c12 2 14 12 12 20 14 4 26 0 30-10 4 28-8 52-34 56-22 3-36-4-42-18z',
      'fill="#ffb01c" stroke="#7a3a00" stroke-width="2"',
    ) +
    P('M42 14c-4-8 4-12 7-6 2-8 10-6 8 0 6-4 11 2 5 8z', 'fill="#e01525"') +
    P('M36 24L22 29l13 6z', 'fill="#ff7a00"') +
    C(45, 24, 3.2, 'fill="#111"') +
    P('M44 52c10 12 28 8 34-6-2 22-28 26-34 6z', 'fill="#e07a00"') +
    P('M46 78l-6 14M58 78l8 14M34 92h12M60 92h12', 'stroke="#7a3a00" stroke-width="4" stroke-linecap="round"') +
    P('M2 44H18M0 56H16M4 68H20', 'stroke="#fff" stroke-width="4" stroke-linecap="round"'),
  film: (c) =>
    C(50, 50, 46, `fill="url(#gold)" stroke="#5a3a08" stroke-width="2"`) +
    C(50, 50, 7, 'fill="#1a0b2e"') +
    times(5, (i) =>
      C(50 + Math.cos((i * TAU) / 5 - 1.57) * 26, 50 + Math.sin((i * TAU) / 5 - 1.57) * 26, 11, 'fill="#1a0b2e"'),
    ),
  bread: () => {
    const [d, u] = G(['#f2c06a', '#c9802c', '#8f4f12']);
    return (
      d +
      P(
        'M8 46C2 26 20 18 32 24 38 12 62 12 68 24 82 18 98 28 92 46V84H8z',
        `fill="${u}" stroke="#6b3407" stroke-width="2"`,
      ) +
      P(
        'M20 50C18 38 28 34 36 38M46 34c6-4 14-2 18 4',
        'fill="none" stroke="#ffe6b0" stroke-width="4" stroke-linecap="round"',
      ) +
      P('M36 40V82M64 40V82', 'stroke="#7a430c" stroke-width="2.400"')
    );
  },
  chilli: () => {
    const [d, u] = G(['#ff5a3c', '#d3150f', '#7a0606'], 40);
    const ch = (t) =>
      `<g transform="${t}">${P('M22 14C44 6 60 20 66 40 72 60 84 78 98 86 70 92 40 74 28 48 22 34 18 22 22 14z', `fill="${u}"`)}${P('M34 22c12 0 18 12 24 28', 'fill="none" stroke="#ffb0a0" stroke-width="4" stroke-linecap="round" opacity=".8"')}${P('M14 18c2-8 12-10 18-6-2 6-8 10-16 10zM16 14C12 8 8 6 2 6', 'fill="#3f9a35" stroke="#2f7a28" stroke-width="3.500"')}</g>`;
    return d + ch('translate(104 4) scale(-.92 .92)') + ch('translate(-2 2) scale(.92)');
  },
  book: (c) =>
    P('M50 24C38 12 20 12 6 18V82C20 76 38 78 50 88 62 78 80 76 94 82V18C80 12 62 12 50 24z', `fill="${c}"`) +
    P(
      'M50 24V88M16 32q14-4 26 4M16 46q14-4 26 4M16 60q14-4 26 4M84 32q-14-4-26 4M84 46q-14-4-26 4M84 60q-14-4-26 4',
      'fill="none" stroke="#f7ecd0" stroke-width="3.200"',
    ),
  gem: () => {
    const g = 'url(#gold)';
    return (
      C(50, 60, 34, `fill="none" stroke="${g}" stroke-width="8"`) +
      P('M50 2L70 16 50 40 30 16z', 'fill="#e6f7ff" stroke="#fff" stroke-width="1.500"') +
      P('M30 16H70M42 16L50 40 58 16 50 2z', 'fill="none" stroke="#6ab6d8" stroke-width="1.800"') +
      times(9, (i) => {
        const a = ((30 + i * 15) * Math.PI) / 180;
        return C(50 + Math.cos(a) * 34, 60 + Math.sin(a) * 34, 3, 'fill="#c8102e" stroke="#ffe9a8"');
      })
    );
  },
  wheel: (c) =>
    C(50, 50, 44, `fill="none" stroke="#111" stroke-width="12"`) +
    C(50, 50, 36, `fill="none" stroke="${c}" stroke-width="4"`) +
    times(
      12,
      (i) =>
        `<path d="M50 50L${R(50 + 36 * Math.cos((i * TAU) / 12))} ${R(50 + 36 * Math.sin((i * TAU) / 12))}" stroke="${c}" stroke-width="2.600"/>`,
    ) +
    C(50, 50, 10, `fill="${c}"`) +
    C(50, 50, 4, 'fill="#cc0000"'),
  cake: () =>
    P('M18 92H82L76 58H24z', 'fill="#c2185b"') +
    [30, 42, 54, 66].map((x) => P(`M${x} 60l${R((x - 50) * -0.1)} 31`, 'stroke="#7d0f3a" stroke-width="3"')).join('') +
    P(
      'M14 60C10 46 22 42 26 44 26 30 40 28 44 32 50 20 66 26 66 36 78 32 90 46 84 60z',
      'fill="#fff" stroke="#ffb3d0" stroke-width="2"',
    ) +
    P(
      'M24 54c14 6 38 6 54-2M34 42c10 4 24 4 32 0',
      'fill="none" stroke="#ffb3d0" stroke-width="3" stroke-linecap="round"',
    ) +
    C(54, 20, 8, 'fill="#e01525"') +
    P('M55 12c2-6 6-8 10-9', 'fill="none" stroke="#2f7a28" stroke-width="2.600"'),
  mastani: () => {
    const [d, u] = G(['#ffd98a', '#ffb01c', '#ff8a12']);
    return (
      d +
      P('M26 34H74L64 84H36z', `fill="${u}" stroke="#fff" stroke-width="3"`) +
      P('M36 84H64L68 96H32z', 'fill="#fff"') +
      C(40, 26, 13, 'fill="#fff3d0"') +
      C(60, 26, 13, 'fill="#ffc6dd"') +
      C(50, 15, 11, 'fill="#c9f0a8"') +
      C(50, 4, 5, 'fill="#e01525"') +
      P('M70 32L84 4', 'stroke="#e5097f" stroke-width="5"') +
      P('M34 46q8 6 16 0t16 0', 'fill="none" stroke="#fff" stroke-width="3" opacity=".8"') +
      times(8, () => E(R(rnd(34, 66)), R(rnd(18, 32)), 2, 1.2, `fill="${pick(['#5a8a2a', '#b5661a', '#c8102e'])}"`))
    );
  },
  pad: (c) =>
    P(
      'M26 28H74C92 28 98 52 98 70 98 84 82 86 74 72L68 64H32L26 72C18 86 2 84 2 70 2 52 8 28 26 28z',
      `fill="none" stroke="${c}" stroke-width="5.500"`,
    ) +
    P('M22 48H38M30 40V56', `stroke="${c}" stroke-width="5.500" stroke-linecap="round"`) +
    C(66, 54, 4, 'fill="#ff3df0"') +
    C(76, 44, 4, 'fill="#ff3df0"'),
  tooth: (c) =>
    P(
      'M50 20C38 8 14 10 12 34 11 50 20 56 24 72 27 86 30 94 36 93 44 92 40 66 50 66S56 92 64 93C70 94 73 86 76 72 80 56 89 50 88 34 86 10 62 8 50 20z',
      `fill="#fff" stroke="${c}" stroke-width="5"`,
    ) +
    P('M26 32c2-8 8-10 14-8', `fill="none" stroke="${lite(c, 0.5)}" stroke-width="5" stroke-linecap="round"`) +
    P('M34 46q16 14 32 0', `fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"`),
  pole: () => {
    const id = 'c' + uid++;
    return (
      `<clipPath id="${id}"><rect x="34" y="18" width="32" height="64"/></clipPath>` +
      rect(34, 18, 32, 64, 'fill="#fff"') +
      `<g clip-path="url(#${id})">${[-1, 0, 1, 2, 3].map((i) => P(`M30 ${30 + i * 24}L70 ${10 + i * 24}`, 'stroke="#d3152a" stroke-width="7"') + P(`M30 ${42 + i * 24}L70 ${22 + i * 24}`, 'stroke="#1b4da1" stroke-width="7"')).join('')}</g>` +
      rect(34, 18, 7, 64, 'fill="#fff" opacity=".5"') +
      rect(28, 8, 44, 12, 'rx="5" fill="url(#steel)"') +
      rect(28, 80, 44, 12, 'rx="5" fill="url(#steel)"') +
      C(50, 5, 5, 'fill="url(#steel)"')
    );
  },
  scissors: (c) =>
    P('M20 82L70 10M80 82L30 10', `stroke="${c}" stroke-width="6.500" stroke-linecap="round"`) +
    C(16, 84, 11, `fill="none" stroke="${c}" stroke-width="6"`) +
    C(84, 84, 11, `fill="none" stroke="${c}" stroke-width="6"`) +
    C(50, 40, 3.5, 'fill="#fff"'),
  jasmine: () =>
    [
      [32, 38, 1],
      [68, 32, 0.9],
      [50, 68, 1.1],
    ]
      .map(
        ([x, y, s]) =>
          `<g transform="translate(${x} ${y}) scale(${s})">${petal(6, 26, 11, '#fff', '#b9d6a0')}${C(0, 0, 5, 'fill="#ffe27a"')}</g>`,
      )
      .join('') +
    P('M8 80C2 64 14 56 24 58 26 72 18 80 8 80zM92 70c6-14-4-22-14-22-2 12 4 20 14 22z', 'fill="#3f9a35"'),
  tshirt: (c) => P('M34 12C40 22 60 22 66 12L96 28 86 48 76 43V90H24V43L14 48 4 28z', `fill="${c}"`),
  kolha: () => {
    const g = '#b5682c';
    const ch = (t) =>
      `<g transform="${t}">${P('M0-44C16-44 18-22 14-4 10 14 14 24 12 38 8 48-8 48-12 38-14 24-10 14-14-4-18-22-16-44 0-44z', `fill="${g}" stroke="#5a2c0e" stroke-width="2"`)}${P('M-15-8Q0-28 15-8Q0-16-15-8z', 'fill="#7a3a14" stroke="#ffd968" stroke-width="1.500"')}${P('M0-38V-18', 'stroke="#7a3a14" stroke-width="5"')}${C(0, -18, 5, 'fill="#e01525" stroke="#ffd968" stroke-width="1.500"')}${P('M-9 34Q0 40 9 34', 'fill="none" stroke="#5a2c0e" stroke-width="1.500" stroke-dasharray="2 2"')}</g>`;
    return ch('translate(29 50) rotate(-8)') + ch('translate(71 50) rotate(8)');
  },
  bell: () =>
    P(
      'M50 10C30 10 30 40 24 62L16 74H84L76 62C70 40 70 10 50 10z',
      'fill="url(#gold)" stroke="#7a4b0a" stroke-width="2"',
    ) +
    C(50, 82, 8, 'fill="url(#gold)" stroke="#7a4b0a" stroke-width="2"') +
    C(50, 6, 5, 'fill="none" stroke="#d9a62c" stroke-width="3.500"') +
    P('M24 62H76', 'stroke="#8a5a10" stroke-width="2.500"'),
};
const L = (n, x, y, s, c = '#ffffff', at = '') =>
  `<g transform="translate(${R(x)} ${R(y)}) scale(${R(s / 100, 4)})" ${at}>${LOGO[n](c)}</g>`;
function logoSheet() {
  const k = Object.keys(LOGO),
    n = 11,
    s = 150;
  return `<svg width="${n * s}" height="${Math.ceil(k.length / n) * s}" xmlns="http://www.w3.org/2000/svg">${k.map((v, i) => rect((i % n) * s, Math.floor(i / n) * s, s, s, `fill="${pick(['#0b5d3b', '#8c1119', '#1b4da1', '#333'])}"`) + L(v, (i % n) * s + 15, Math.floor(i / n) * s + 12, 116, '#ffffff') + `<text x="${(i % n) * s + 4}" y="${Math.floor(i / n) * s + 146}" font-size="12" fill="#fff" font-family="monospace">${v}</text>`).join('')}</svg>`;
}

/* ------------------------------------------------------------------ the shop boards: 101 here, the hand-picked ones of the streets in city/street.mjs */
const CW = 4096 / 5,
  CH = 8192 / 42;
// Marathi above English in one box; r = share of the height that goes to Marathi
const two = (m, e, [x, y, w, h], o = {}) => {
  const g = o.g ?? 16,
    h1 = (h - g) * (o.r ?? 0.64);
  return (
    T(m, [x, y, w, h1], { f: o.fm ?? 'mukta8', fx: o.xm, a: o.a, sk: o.sk, max: o.max }) +
    T(e, [x, y + h1 + g, w, h - g - h1], {
      f: o.fe ?? 'pop7',
      fx: o.xe ?? o.xm,
      a: o.a,
      ls: o.ls ?? 0.03,
      sk: o.sk,
      sx: o.sx,
    })
  );
};
const tag = (t, x, y, w, h, c = '#fff', f = 'mukta6', a = 'm', o = {}) => T(t, [x, y, w, h], { f, a, c, ...o });
const strip = (t, x, y, w, h, bg, c, f = 'mukta8', at = '') =>
  rect(x, y, w, h, `fill="${bg}" ${at}`) + tag(t, x + 8, y + h * 0.16, w - 16, h * 0.7, c, f);
const list = (a, x, y, w, h, step, c = '#fff', f = 'mukta6', al = 'm') => {
  const fs = Math.min(
      ...a.map((t) => {
        const m = ink(t, f);
        return Math.min(w / (m.r - m.l), h / (m.a + m.d)) * 100;
      }),
    ),
    t0 = a.map((t) => ink(t, f));
  return a
    .map((t, i) =>
      tag(t, x, y + i * step, w, h, Array.isArray(c) ? c[i] : c, f, al, {
        max: Math.min(fs * 1.12, Math.min(w / (t0[i].r - t0[i].l), h / (t0[i].a + t0[i].d)) * 100),
      }),
    )
    .join('');
};
const veg = (x, y, s = 20) =>
  rect(x, y, s, s, `fill="#fff" stroke="#0b8a2f" stroke-width="${s * 0.13}"`) +
  C(x + s / 2, y + s / 2, s * 0.26, 'fill="#0b8a2f"');
const nonveg = (x, y, s = 20) =>
  rect(x, y, s, s, `fill="#fff" stroke="#8a2a0b" stroke-width="${s * 0.13}"`) +
  P(`M${x + s * 0.24} ${y + s * 0.74}h${s * 0.52}L${x + s / 2} ${y + s * 0.24}z`, 'fill="#8a2a0b"');
const burst = (x, y, r, t, bg = '#ffe100', c = '#c8102e', t2) =>
  P(
    'M' +
      Array.from({ length: 32 }, (_, i) => {
        const a = (i * TAU) / 32,
          q = i % 2 ? r * 0.82 : r;
        return R(x + Math.cos(a) * q) + ' ' + R(y + Math.sin(a) * q);
      }).join('L') +
      'Z',
    `fill="${bg}" stroke="#fff" stroke-width="2"`,
  ) +
  (t2
    ? T(t, [x - r * 0.66, y - r * 0.5, r * 1.32, r * 0.4], { f: 'mukta8', c }) +
      T(t2, [x - r * 0.66, y - r * 0.02, r * 1.32, r * 0.52], { f: 'mukta8', c })
    : T(t, [x - r * 0.66, y - r * 0.4, r * 1.32, r * 0.8], { f: 'mukta8', c }));
const flower = (x, y, r, c) =>
  times(9, (i) =>
    C(
      x + Math.cos((i * TAU) / 9) * r * 0.62,
      y + Math.sin((i * TAU) / 9) * r * 0.62,
      r * 0.42,
      `fill="${dark(c, 0.18)}"`,
    ),
  ) +
  times(7, (i) =>
    C(x + Math.cos((i * TAU) / 7) * r * 0.32, y + Math.sin((i * TAU) / 7) * r * 0.32, r * 0.34, `fill="${c}"`),
  ) +
  C(x, y, r * 0.26, `fill="${lite(c, 0.3)}"`);
const toran = (w, y = 2, r = 8, sag = 13) => {
  let s = '';
  const n = Math.round(w / 102),
    sw = w / n;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      s += flower(R(k * sw + u * sw), R(y + Math.sin(u * Math.PI) * sag), r, (k * 8 + i) % 3 ? '#ff9a14' : '#ffd21a');
    }
    s +=
      P(`M${R(k * sw)} ${y + 4}q-8 14 0 32q8-18 0-32z`, 'fill="#2f8a2a" stroke="#1a5a18" stroke-width="1"') +
      flower(R(k * sw), y + 4, r, '#ff7a14');
  }
  return s;
};
const nimbu = (x, y, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${P('M0-12V50', 'stroke="#222" stroke-width="1.5"')}${[4, 10, 16, 22].map((k, i) => P(`M0 ${k}q${i % 2 ? 9 : -9} 2 ${i % 2 ? 12 : -12} 12q${i % 2 ? -8 : 8} -2 ${i % 2 ? -12 : 12} -8z`, 'fill="#2f9a35" stroke="#1a5a18" stroke-width=".8"')).join('')}${E(0, 37, 8, 9.5, 'fill="#ffe14d" stroke="#a88a10" stroke-width="1"')}${C(0, 51, 4, 'fill="#1b1b1b"')}</g>`;
const scroll = (x, y, s, c, fx = 1, fy = 1) =>
  `<g transform="translate(${R(x)} ${R(y)}) scale(${R(s * fx, 3)} ${R(s * fy, 3)})" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"><path d="M2 40C2 14 16 2 44 2M8 34c2-12 12-20 22-18 8 2 8 13 0 13-4 0-6-3-5-6M30 10c10 0 18 3 24 10M44 2c10 0 14 4 22 4"/><circle cx="70" cy="6" r="2.2" fill="${c}"/></g>`;
const corners = (w, h, s, c, m = 20) =>
  scroll(m, m, s, c) + scroll(w - m, m, s, c, -1) + scroll(m, h - m, s, c, 1, -1) + scroll(w - m, h - m, s, c, -1, -1);
const gecko = (x, y, r = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" fill="#8a7a5c" opacity=".92"><path d="M0-17c4 0 5 5 3 9 3 6 3 14 0 19 1 9 7 11 3 21-1-9-7-10-6-21-3-5-3-13-1-19-3-4-3-9 1-9z"/><path d="M3-3l9-6M-2-3l-9-5M3 8l9 5M-2 8l-9 6" stroke="#8a7a5c" stroke-width="2.2" stroke-linecap="round"/></g>`;
const ticker = (t, x, y, w, h, c = '#ff3b1f', o = {}) => {
  const [d, id] = S.led(w, h, o.dot ?? 5),
    b = [8, h * 0.14, w - 16, h * 0.74],
    f = o.f ?? 'mukta8';
  return `<g transform="translate(${x} ${y})">${d}${rect(0, 0, w, h, `fill="url(#${id})"`)}<g mask="url(#${id}k)">${T(t, b, { f, fx: [[0, 0, `fill="${c}" stroke="${c}" stroke-width="1.5"`]] })}</g>${T(t, b, { f, fx: [[0, 0, `fill="${c}" filter="url(#b9)" opacity=".55"`]] })}<rect width="${w}" height="${h}" fill="none" stroke="#2a2a2a" stroke-width="4"/></g>`;
};
const kites = (x, y, s, n) =>
  times(n, (i) => {
    const c = ['#ffd21a', '#ff4b2b', '#1b9ad6', '#ff7cb8', '#fff'][i % 5];
    return `<g transform="translate(${R(x + i * s * 1.25)} ${R(y + (i % 3) * s * 0.35)}) rotate(${[12, -14, 24, -6][i % 4]}) scale(${s / 40})"><path d="M0-20L17 0 0 22-17 0z" fill="${c}"/><path d="M0-20V22M-17 0Q0-14 17 0" stroke="#000" stroke-opacity=".35" stroke-width="1.5" fill="none"/><path d="M0 22l-6 9h12z" fill="${c}"/></g>`;
  });
const tee = (x, y, s, c, t, tc = '#fff') =>
  L('tshirt', x, y, s, c) + T(t, [x + s * 0.27, y + s * 0.36, s * 0.46, s * 0.28], { f: 'mukta8', c: tc });
const chip = (rot, x, y, w, h, bg, a, at = '') =>
  `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})">${rect(x, y, w, h, `fill="${bg}" ${at}`)}${a.map(([t, dy, th, c, f = 'mukta8']) => tag(t, x + 9, y + dy, w - 18, th, c, f)).join('')}</g>`;
const B = [
  // same order as SIGNS
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4 }) +
    `<g filter="url(#shd)">${L('star', 24, 16, 163)}</g>` +
    two(s.mr, s.en, [212, 26, 575, 112], {
      fm: 'baloo8',
      fe: 'mont8',
      xm: channel('#fff', '#9fb8aa', 6, '#c9ffe0'),
      xe: sticker('#fff'),
      r: 0.7,
      ls: 0.12,
      a: 'l',
    }) +
    tag('कप लहान, बिल मोठे.', 212, 153, 400, 22, '#f4c542', 'kalam', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.28 }) +
    L('check', 34, 24, 146) +
    two(s.mr, s.en, [214, 28, 560, 118], {
      fm: 'popi',
      fe: 'rubiki',
      xm: litl('#ffffff', 5),
      xe: sticker('#c6ff2e'),
      r: 0.66,
      ls: 0.04,
      a: 'l',
    }) +
    tag('“करून टाक ना!”', 520, 158, 262, 22, '#9aa0a6', 'kalam', 'r'),
  (s, w, h) =>
    S.box(w, h, s.bg) +
    L('bars', 44, 34, 122, '#111111') +
    T(s.en, [196, 34, 380, 112], { f: 'nunito', c: '#101010', a: 'l' }) +
    rect(606, 40, 3, 112, 'fill="#101010"') +
    T(s.mr, [626, 44, 166, 66], { f: 'baloo8', c: '#101010' }) +
    tag('आधी दाम, मग सामान', 626, 122, 166, 22, '#c8102e', 'mukta8'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.5 }) +
    L('ma', 30, 14, 158) +
    two(s.mr, s.en, [222, 24, 560, 122], {
      fm: 'baloo8',
      fe: 'fredoka',
      xm: litl('#ffffff', 6),
      xe: sticker('#ffc72c'),
      r: 0.66,
      ls: 0.02,
      a: 'l',
    }) +
    tag('ठीक आहे, खातोय.', 222, 160, 300, 22, '#ffe9a8', 'kalam', 'l') +
    chip(
      -5,
      590,
      40,
      200,
      116,
      '#ffc72c',
      [
        ['मिसळ बर्गर', 14, 40, '#8a0f1c', 'baloo8'],
        ['₹४९ · तर्री वेगळी', 66, 34, '#8a0f1c'],
      ],
      'rx="14" stroke="#fff" stroke-width="4"',
    ),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 1, wo: 0.3 }) +
    times(9, (i) => rect(i * 92 - 4, -3, 42, h + 6, 'fill="#fff" opacity=".10"')) +
    `<g filter="url(#shd)">${L('pagdi', 28, 14, 166)}</g>` +
    T(s.en, [212, 26, 200, 104], { f: 'black', fx: litl('#ffffff', 6), a: 'l' }) +
    T(s.mr, [440, 40, 352, 78], { f: 'anek8', fx: litl('#ffffff', 4), a: 'l' }) +
    strip('बोटं चाटू नका, टिश्यू घ्या.', 212, 146, 400, 32, '#fff', '#b3001b') +
    tag('सदाशिव पेठ रेसिपी', 626, 152, 166, 20, '#ffd21a', 'kalam', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    `<g filter="url(#shd)">${L('wada', 26, 14, 168)}</g>` +
    two(s.mr, s.en, [218, 24, 566, 120], {
      fm: 'baloo8',
      fe: 'right',
      xm: litl('#ffffff', 6),
      xe: sticker('#ffd21a'),
      r: 0.67,
      ls: 0.08,
      a: 'l',
    }) +
    tag('वाडा जुना, चीज नवीन.', 218, 158, 360, 23, '#ffe9d8', 'kalam', 'l') +
    rect(606, 34, 184, 124, 'rx="8" fill="#5a0a0e" stroke="#ffd21a" stroke-width="3"') +
    list(['आत जागा नाही.', 'बाहेर थांबा.', 'वास मोफत.'], 618, 46, 160, 28, 36, ['#fff', '#fff', '#ffd21a'], 'mukta8'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('arrows', 24, 22, 150) +
    T(s.mr, [200, 24, 420, 92], { f: 'popi', fx: outl('#ffffff', '#04401d', 7), a: 'l' }) +
    T(s.en, [200, 126, 420, 42], { f: 'rubiki', fx: outl('#ffd21a', '#04401d', 5), a: 'l', ls: 0.04 }) +
    chip(
      -6,
      638,
      56,
      150,
      78,
      '#ffd21a',
      [
        ['ताजे खा,', 8, 27, '#0b5a2c', 'baloo8'],
        ['खाली उतरा.', 42, 28, '#0b5a2c', 'baloo8'],
      ],
      'rx="8"',
    ),
  (s, w, h) =>
    S.slats(w, h, '#6d3a26') +
    `<g filter="url(#shd)">${rect(28, 22, 152, 150, 'rx="22" fill="#a51f33"')}</g>` +
    L('cup', 50, 40, 112) +
    T(s.mr, [208, 24, 584, 84], { f: 'baloo8', fx: haloed('#fff', '#ffb27a'), a: 'l' }) +
    T(s.en, [208, 118, 380, 48], { f: 'pacifico', fx: sticker('#ffe3c4'), a: 'l' }) +
    tag('गप्पा मोफत. जागा नाही.', 604, 134, 186, 22, '#ffe3c4', 'kalam', 'r'),
  (s, w, h) =>
    S.flex(w, h, '#a30d24', '#ee2b2b', { rays: 0.1, rx: 0.12, c3: '#a30d24' }) +
    L('kunku', 18, 26, 150) +
    T(s.mr, [186, 22, 450, 96], { f: 'rozha', fx: outblock('#ffe14d', '#5a0010', 7, '#3a0008', 5), a: 'l' }) +
    T(s.en, [186, 128, 400, 38], { f: 'play', fx: outl('#fff', '#5a0010', 4), a: 'l', ls: 0.06 }) +
    burst(724, 80, 66, 'वाण', '#ffe14d', '#a30d24', 'संपले!') +
    tag('मिठाई · नमकीन · फरसाण', 604, 156, 200, 22, '#fff', 'mukta8') +
    S.flexover(w, h),
  (s, w, h) =>
    S.acp(w, h, '#e9f0f4', { seams: 5, wo: 0.3, brush: 0.3 }) +
    L('topi', 32, 14, 156, '#12609a') +
    T(s.mr, [214, 30, 400, 72], {
      f: 'gotu',
      fx: [
        [1.5, 3, 'fill="#000" opacity=".25" filter="url(#b2)"'],
        [0, 0, 'fill="#12507b" stroke="#12507b" stroke-width="2.4"'],
      ],
      a: 'l',
    }) +
    T(s.en, [214, 124, 400, 28], { f: 'jost6', c: '#12507b', a: 'l', ls: 0.22 }) +
    rect(640, 34, 2, 124, 'fill="#12507b" opacity=".5"') +
    list(['भाजलेली कॉफी', 'न भाजलेले बिल', 'पुणे ३०'], 660, 42, 134, 23, 40, '#12507b', 'mukta6', 'l'),
  (s, w, h) =>
    S.flex(w, h, '#ff3f8e', '#ff86bd', {}) +
    times(
      26,
      (i) =>
        `<g transform="translate(${R(rnd(w))} ${R(rnd(h))}) rotate(${R(rnd(180))})"><rect width="16" height="5" rx="2.5" fill="${['#fff', '#ffe14d', '#7a1fa0', '#39c2d6'][i % 4]}" opacity=".7"/></g>`,
    ) +
    `<g filter="url(#shd)">${L('ring', 22, 14, 168)}</g>` +
    two(s.mr, s.en, [214, 22, 420, 146], {
      fm: 'modak',
      fe: 'fredoka',
      xm: outblock('#fff', '#8a0f4c', 7, '#8a0f4c', 5),
      xe: outl('#ffe14d', '#8a0f4c', 5),
      r: 0.68,
      a: 'l',
    }) +
    burst(724, 96, 74, 'भोक', '#ffe14d', '#c2185b', 'मोफत!'),
  (s, w, h) =>
    S.brick(w, h, '#54241a', { dim: 0.42 }) +
    `<g filter="url(#shd)">${L('fire', 26, 20, 158)}</g>` +
    T(s.mr, [204, 24, 590, 92], { f: 'anek8', fx: litl('#ff7a1a', 6), a: 'l' }) +
    T(s.en, [204, 130, 400, 34], { f: 'black', c: '#ffd9a8', a: 'l', ls: 0.08 }) +
    tag('बसा · भाजा · बिल भरा', 626, 134, 168, 24, '#ff9a4a', 'kalam', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4, wo: 0.35, brush: 0.4 }) +
    L('leaf', 30, 22, 138, '#2f8a34') +
    T('Naisargik', [196, 20, 400, 104], { f: 'pacifico', fx: channel('#2f7d32', '#153f17', 4), a: 'l' }) +
    T(s.mr, [196, 126, 400, 44], { f: 'nsd8', c: '#4a3a1a', a: 'l' }) +
    ['सीताफळ', 'हापूस', 'जांभूळ', 'चिकू']
      .map(
        (t, i) =>
          C(
            650 + (i % 2) * 86,
            58 + (i >> 1) * 78,
            36,
            `fill="${['#8fb04a', '#ff9f1c', '#7d4a9a', '#a5713d'][i]}" stroke="#fff" stroke-width="4"`,
          ) + tag(t, 621 + (i % 2) * 86, 47 + (i >> 1) * 78, 58, 22, '#fff', 'mukta8'),
      )
      .join(''),
  // red with white raised letters, as over the real corner; without the pale wash, which turns it pink at night
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wash: 0 }) +
    L('est', 28, 26, 142, '#ffffff') +
    T(s.mr, [196, 20, 430, 100], { f: 'anek8', fx: channel('#ffffff', '#8a0d16', 7), a: 'l' }) +
    T(s.en, [198, 134, 250, 30], { f: 'raj', c: '#ffffff', a: 'l', ls: 0.08 }) +
    tag('सन १९३५ पासून गर्दी', 462, 136, 170, 26, '#ffe9c4', 'mukta6', 'l') +
    rect(648, 26, 3, 142, 'fill="#ffffff" opacity=".55"') +
    list(
      ['बन मस्का', 'इराणी चहा', 'डबल ऑम्लेट', 'गर्दी करू नये'],
      666,
      28,
      128,
      25,
      37,
      ['#fff', '#fff', '#fff', '#ffe14d'],
      'mukta8',
    ),
  // white with dark green letters, scrolls, a tiled roof and striped parasols above
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: 0 }) +
    times(16, (i) => rect(i * 52 - 3, -3, 27, 22, 'fill="#2f6fb0"') + rect(i * 52 + 23, -3, 27, 22, 'fill="#ffffff"')) +
    times(33, (i) => C(i * 26 + 10, 19, 13, `fill="${i % 2 ? '#ffffff' : '#2f6fb0'}"`)) +
    rect(-3, h - 16, w + 6, 20, 'fill="#b8454f"') +
    times(42, (i) => P(`M${i * 20} ${h - 16}v20`, 'stroke="#7a2630" stroke-width="2.5"')) +
    L('lotus', 34, 42, 118) +
    scroll(176, 44, 0.9, s.fg) +
    scroll(626, 44, 0.9, s.fg, -1) +
    T(s.en, [250, 44, 304, 78], { f: 'laila', fx: channel(s.fg, '#0c3a22', 4), ls: 0.02 }) +
    T(s.mr, [300, 130, 200, 40], { f: 'baloo8', c: s.fg }) +
    veg(652, 48, 22) +
    tag('शुद्ध शाकाहारी', 682, 48, 116, 23, s.fg, 'mukta8', 'l') +
    list(['एस.पी.डी.पी.', 'फिल्टर कॉफी', 'रांग इथून सुरू'], 652, 82, 144, 24, 30, [s.fg, s.fg, '#b8343f'], 'mukta8', 'l'),
  // white with a maroon script, and the name once more in pink neon in front of a fan
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: s.fg, line2: '#d8b8a0' }) +
    times(9, (i) => {
      const a = ((i - 4) * 19 - 90) * (Math.PI / 180);
      return P(
        `M132 168L${R(132 + Math.cos(a) * 118)} ${R(168 + Math.sin(a) * 118)}`,
        'stroke="#8a7a74" stroke-width="3"',
      );
    }) +
    P('M20 128A118 118 0 0 1 244 128M58 140A80 80 0 0 1 206 140', 'fill="none" stroke="#8a7a74" stroke-width="3"') +
    rect(34, 92, 196, 66, 'rx="8" fill="#2a0c18"') +
    T(s.mr, [46, 98, 172, 54], { f: 'baloo8', fx: neon('#ff5aa8', 3.6) }) +
    T('Rooperi', [262, 22, 350, 110], { f: 'pacifico', fx: channel(s.fg, '#2e0a16', 4) }) +
    tag('सन १९६८ · दाक्षिणात्य पदार्थ', 270, 142, 340, 26, s.fg, 'mukta6') +
    veg(640, 34, 22) +
    tag('शुद्ध शाकाहारी', 670, 34, 120, 23, s.fg, 'mukta8', 'l') +
    tag('टेबल शेअर करावे लागेल.', 640, 78, 152, 24, s.fg, 'mukta6') +
    tag('लागेलच.', 640, 112, 152, 38, '#c2185b', 'kalam'),
  // orange thin round letters on white, all small
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('idli', 22, 20, 156) +
    T('idlishwar', [200, 20, 420, 96], {
      f: 'jost',
      fx: [[0, 0, `fill="${s.fg}" stroke="${s.fg}" stroke-width="2.6"`]],
      a: 'l',
      ls: 0.01,
    }) +
    T(s.mr, [202, 126, 220, 44], { f: 'baloo8', c: s.fg, a: 'l' }) +
    tag('ओट्यावर बसा.', 440, 134, 180, 28, '#4a3a2a', 'kalam', 'l') +
    rect(646, 24, 150, 146, `rx="10" fill="${s.fg}"`) +
    list(['सांबार: पुन्हा मिळेल', 'चटणी: विचार करू', 'वाटी: परत द्यावी'], 656, 40, 130, 26, 42, '#fff', 'mukta8'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5, fr: '#ffc40c', ft: 12 }) +
    L('pot', 26, 36, 122) +
    T(s.mr, [168, 26, 624, 84], { f: 'mukta8', fx: outl('#fff', '#7a0a12', 6), a: 'l' }) +
    T('Gitalé BANDHU', [168, 126, 250, 40], { f: 'play', c: '#ffd21a', a: 'l' }) +
    strip('दुपारी १ ते ४ बंद', 436, 124, 172, 44, '#ffd21a', '#a80d18') +
    tag('आमची कोठेही', 622, 124, 172, 21, '#fff', 'mukta8', 'l') +
    tag('शाखा नाही.', 622, 148, 172, 21, '#fff', 'mukta8', 'l'),
  (s, w, h) =>
    S.wood(w, h, '#3c1712', { planks: 1, wash: 5 }) +
    T(s.en, [60, 30, w - 120, 88], { f: 'playi', fx: metal('rose', 5, '#4a2018'), ls: 0.16 }) +
    T(s.mr, [60, 132, 170, 38], { f: 'nsd8', fx: metal('rose', 1), a: 'l' }) +
    tag('संपूर्ण पुरुष, अर्धी किंमत', w - 380, 138, 320, 28, '#f3cfbe', 'tiro', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4 }) +
    rect(-3, h - 26, w + 6, 30, 'fill="#07602a"') +
    kites(40, h - 46, 30, 21) +
    T('UNITED COLOURS', [40, 24, 470, 42], { f: 'mont8', fx: sticker('#fff'), a: 'l', ls: 0.02 }) +
    T('OF SHANIWAR', [40, 82, 470, 40], { f: 'mont8', fx: sticker('#fff'), a: 'l', ls: 0.02 }) +
    rect(536, 20, 3, 100, 'fill="#fff" opacity=".6"') +
    T('शनिवारचे रंग', [560, 26, 230, 58], { f: 'baloo8', fx: sticker('#ffe14d') }) +
    tag('शनिवार पेठ · दर शनिवारी बंद', 560, 94, 230, 24, '#fff', 'mukta6'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 4 }) +
    T(s.en, [44, 22, 420, 142], { f: 'lobster', fx: block('#fff', '#8a0610', 5, 0.7, 1) }) +
    T(s.mr, [500, 34, 280, 78], { f: 'baloo8', fx: sticker('#fff') }) +
    tag('दोन्ही पायांचे मिळतील.', 500, 126, 280, 30, '#ffe14d', 'mukta8') +
    gecko(478, 40, 28, 0.9),
  (s, w, h) =>
    S.granite(w, h, '#1b1026') +
    L('dots', 40, 26, 138) +
    T(s.en, [212, 36, 560, 80], { f: 'mont8', fx: haloed('#f4ecff', '#a56bff'), ls: 0.2, a: 'l' }) +
    T(s.mr, [212, 132, 330, 38], { f: 'hind7', c: '#dcc8fa', a: 'l' }) +
    tag('डाग जात नाहीत.', 580, 136, 200, 28, '#c3a8ea', 'kalam', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.3 }) +
    times(34, () => C(rnd(w), rnd(h * 0.7), rnd(0.6, 1.9), 'fill="#fff" opacity=".7"')) +
    L('bag', 44, 26, 140) +
    two(s.mr, s.en, [220, 28, 560, 126], {
      fm: 'hind7',
      fe: 'mont8',
      xm: channel('#fff', '#7d8794', 5, '#8fb4ff'),
      xe: sticker('#ffd21a'),
      r: 0.66,
      ls: 0.22,
      a: 'l',
    }) +
    tag('प्रवास रात्रीचा. आवरा सकाळी.', 220, 164, 280, 20, '#c9d4e8', 'mukta6', 'l'),
  (s, w, h) =>
    S.marble(w, h, '#f1ece2') +
    T(s.en, [90, 26, w - 180, 100], { f: 'play', fx: channel('#b3202a', '#5a0d13', 4), ls: 0.01 }) +
    rect(w / 2 - 150, 138, 300, 1.5, 'fill="#8a7a60"') +
    tag('ॲना सोली · मेन्सवेअर · गुरुवारी अर्धा दिवस', w / 2 - 220, 148, 440, 26, '#5a4a38', 'tiro'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 1, wo: 0.4 }) +
    rect(12, 12, w - 24, h - 24, 'fill="none" stroke="#e8d6a0" stroke-width="1.6"') +
    L('crest', 42, 18, 154, '#e8d6a0') +
    T(s.en, [226, 34, 550, 74], { f: 'cinzel', fx: metal('gold', 4), ls: 0.06, a: 'l' }) +
    T('लुई फडके', [226, 124, 170, 44], { f: 'rozha', fx: sticker('#e8d6a0'), a: 'l' }) +
    tag('सदाशिव पेठ — लंडन (लवकरच)', 430, 132, 346, 28, '#f4eccf', 'tiro', 'r'),
  (s, w, h) =>
    S.slats(w, h, '#2b3a5c', { n: 34 }) +
    rect(70, 24, w - 140, h - 48, 'fill="#0e2a5c" stroke="#d7dde8" stroke-width="2"') +
    T(s.en, [110, 38, w - 220, 70], { f: 'play', fx: metal('steel', 4, '#1b2436'), ls: 0.08 }) +
    tag('पेठ इंग्लंड · सदाशिव · नारायण · शनिवार · कसबा', 130, 122, w - 260, 30, '#e3e9f4', 'tiro'),
  (s, w, h) =>
    S.flex(w, h, '#ff5a00', '#ff8a2a') +
    times(8, (i) =>
      rect(i * 110 - 20, h - 24, 62, 30, 'fill="#fff" opacity=".9" transform="skewX(-24) translate(64 0)"'),
    ) +
    L('feet', 28, 14, 146) +
    two(s.mr, s.en, [200, 18, 400, 140], {
      fm: 'anekx',
      fe: 'bebas',
      xm: outblock('#fff', '#7a2600', 6, '#7a2600', 5),
      xe: outl('#1b1b1b', '#fff', 5),
      r: 0.62,
      a: 'l',
      ls: 0.1,
    }) +
    burst(716, 80, 70, 'चालत', '#1b1b1b', '#ffd21a', 'राहा!') +
    S.flexover(w, h),
  (s, w, h) =>
    S.wood(w, h, '#b98a5a', { planks: 3, wash: 4 }) +
    `<g filter="url(#shd)">${T('Mojadi', [60, 20, 430, 156], {
      f: 'vibes',
      fx: [
        [3, 6, 'fill="#000" opacity=".5" filter="url(#b4)"'],
        [0, 3, 'fill="#3a1006" stroke="#3a1006" stroke-width="3"'],
        [0, 0, 'fill="#7a2415" stroke="#7a2415" stroke-width="3"'],
        [0, -1, 'fill="#ffe3bd" opacity=".9" stroke="#ffe3bd" stroke-width=".6"'],
      ],
    })}</g>` +
    T(s.mr, [530, 34, 240, 84], { f: 'yatra', fx: block('#ffe3bd', '#4a120a', 5) }) +
    strip('लग्नाची? घरच्यांना विचारून घ्या.', 520, 128, 260, 38, '#5a1a0c', '#ffe9cf'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4, wo: 0.25, brush: 0.4 }) +
    T('EASTSIDE', [60, 38, 420, 70], { f: 'jost6', fx: channel('#111', '#000', 4), ls: 0.2, a: 'l' }) +
    P('M520 76H610M586 56l26 20-26 20', 'fill="none" stroke="#c8102e" stroke-width="9"') +
    T(s.mr, [640, 38, 140, 76], { f: 'hind7', c: '#111' }) +
    tag('रस्त्याच्या पूर्वेला. नाव पश्चिमेला. दुकान मध्ये.', 60, 134, 720, 30, '#444444', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('spark', 38, 20, 146) +
    two(s.mr, s.en, [206, 24, 440, 124], {
      fm: 'anek8',
      fe: 'mont8',
      xm: litl('#fff', 5),
      xe: sticker('#ffd21a'),
      r: 0.64,
      ls: 0.06,
      a: 'l',
    }) +
    tag('टीव्ही · फ्रिज · मिक्सर · भरवसा', 206, 158, 440, 22, '#ffd9d9', 'mukta6', 'l') +
    `<g transform="translate(676 34)">${rect(0, 0, 116, 72, 'rx="4" fill="#0a0a0a" stroke="#ddd" stroke-width="3"')}${times(7, (i) => rect(4 + i * 15.5, 4, 15.5, 64, `fill="${['#fff', '#ffe100', '#19d3d3', '#19c24a', '#e01fa0', '#e01525', '#1b3fd6'][i]}"`))}${P('M44 74h28l8 12H36z', 'fill="#ccc"')}</g>` +
    tag('EMI: आहे. दया: नाही.', 664, 134, 140, 22, '#fff', 'mukta8'),
  (s, w, h) =>
    S.acp(w, h, '#eb0028', { seams: 1, wo: 0.2 }) +
    C(108, 97, 66, 'fill="none" stroke="#fff" stroke-width="9"') +
    T('१−', [66, 58, 84, 78], { f: 'anek8', c: '#fff' }) +
    T('ONEMINUS', [210, 34, 560, 74], { f: 'jost6', fx: litl('#ffffff', 4), ls: 0.14, a: 'l' }) +
    T(s.mr, [210, 126, 160, 42], { f: 'anek8', c: '#fff', a: 'l' }) +
    tag('सेटल व्हा आता!', 540, 128, 230, 38, '#ffe1e1', 'kalam', 'r'),
  (s, w, h) =>
    S.acp(w, h, '#eceef0', { seams: 4, wo: 0.3, brush: 0.5 }) +
    `<g filter="url(#shd)">${L('mango', 48, 14, 160)}</g>` +
    T(s.mr, [256, 36, 520, 78], { f: 'hind7', fx: channel('#1d1d1f', '#000', 3), a: 'l' }) +
    T(s.en, [256, 132, 260, 34], { f: 'jost', c: '#55575c', a: 'l' }) +
    tag('देवगड · रत्नागिरी · पेटीतच मिळेल', 510, 134, 266, 28, '#e07a00', 'mukta6', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('specs', 36, 14, 172) +
    T(s.en, [236, 30, 540, 84], { f: 'nunito', fx: litl('#fff', 5), a: 'l' }) +
    T(s.mr, [236, 126, 220, 44], { f: 'baloo8', c: '#ffe14d', a: 'l' }) +
    tag('आधी ही पाटी वाचून दाखवा.', 480, 134, 296, 30, '#e4fffd', 'mukta6', 'r'),
  (s, w, h) =>
    S.box(w, h, s.bg) +
    L('specs', 26, 14, 158, '#0a4fa8') +
    two(s.mr, s.en, [206, 24, 390, 120], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: flat('#0a4fa8'),
      xe: flat('#c8102e'),
      r: 0.68,
      a: 'l',
    }) +
    tag('नेत्र तपासणी मोफत · चष्मा नाही', 206, 154, 390, 22, '#444444', 'mukta6', 'l') +
    rect(622, 20, 170, 156, 'fill="#fff" stroke="#222" stroke-width="2"') +
    tag('अ', 630, 28, 154, 42, '#111', 'mukta8') +
    tag('आ इ ई', 630, 80, 154, 27, '#111', 'mukta8') +
    tag('उ ऊ ए ऐ ओ', 630, 118, 154, 19, '#111', 'mukta8') +
    tag('हे वाचता येत असेल तर कशाला आलात?', 630, 150, 154, 14, '#111', 'mukta8'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 2 }) +
    T('ब', [36, 24, 140, 142], { f: 'mukta8', fx: litl('#ffd21a', 6) }) +
    C(204, 122, 13, 'fill="#ffd21a"') +
    T('मार्ट', [236, 24, 220, 102], { f: 'mukta8', fx: litl('#fff', 6), a: 'l' }) +
    tag('B•Mart READY', 236, 146, 220, 27, '#d6ffe4', 'mont8', 'l') +
    rect(500, 26, 290, 142, 'rx="8" fill="#fff"') +
    tag('पिशवी घरून आणा.', 514, 40, 262, 48, '#0c7a43', 'mukta8') +
    tag('पार्किंग विचारू नये.', 514, 104, 262, 46, '#c8102e', 'mukta8'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('times', 28, 22, 150) +
    two(s.mr, s.en, [200, 22, 420, 124], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: flat('#fff'),
      xe: flat('#fff'),
      r: 0.66,
      ls: 0.06,
      a: 'l',
    }) +
    tag('आजार भागिले · औषध गुणिले', 200, 154, 420, 23, '#ffe14d', 'mukta8', 'l') +
    `<g filter="url(#shd)">${L('cross', 662, 24, 104)}</g>` +
    tag('२४ तास*', 644, 136, 140, 26, '#fff', 'mukta8') +
    tag('*दुपारी १ ते ४ सोडून', 644, 166, 140, 15, '#ffd9d9', 'mukta6'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.3 }) +
    L('wave', 44, 32, 130) +
    T(s.en, [214, 30, 390, 112], { f: 'nunito', fx: litl('#fff', 5), a: 'l' }) +
    T(s.mr, [630, 40, 160, 62], { f: 'baloo8', c: '#fff' }) +
    tag('रेंज येईल. थांबा.', 630, 118, 160, 27, '#ffd9d9', 'kalam') +
    tag('“हॅलो? हॅलो? ऐकू येतंय का?”', 214, 154, 390, 22, '#ffd9d9', 'kalam', 'l'),
  (s, w, h) =>
    S.granite(w, h, '#141414') +
    L('dumb', 30, 18, 160, '#ffd200') +
    T(s.mr, [214, 24, 420, 92], { f: 'anekx', fx: metal('gold', 6), a: 'l' }) +
    T(s.en, [214, 130, 420, 38], { f: 'black', c: '#ffd200', a: 'l', ls: 0.1 }) +
    chip(-5, 652, 52, 140, 90, '#ffd200', [
      ['सोन्या म्हणतो:', 10, 26, '#111'],
      ['अजून एक!', 44, 36, '#c8102e'],
    ]),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4 }) +
    C(104, 97, 74, 'fill="#fff"') +
    L('key', 52, 44, 108) +
    two(s.mr, s.en, [204, 26, 580, 116], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: channel('#fff', '#8fa6cf', 5, '#9cc4ff'),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.05,
    }) +
    strip('लंच टाईम: आत्ता', 204, 150, 210, 32, '#ffd21a', '#1b4da1') +
    tag('फॉर्म भरा. पेन घरून आणा.', 430, 154, 354, 24, '#cfe0ff', 'mukta6', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('idli', 28, 18, 158) +
    T(s.mr, [212, 28, 330, 92], { f: 'baloo8', fx: litl('#fff', 5), a: 'l' }) +
    T(s.en, [570, 40, 210, 72], { f: 'playi', fx: sticker('#ffd9a8') }) +
    rect(212, 134, 568, 2, 'fill="#ffb27a"') +
    tag('गरमागरम व्याजदर · चटणी वेगळी', 212, 144, 568, 32, '#ffe3cf', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('bead', 32, 20, 152, '#ffd9ea') +
    two(s.mr, s.en, [214, 24, 570, 124], {
      fm: 'hind7',
      fe: 'mont8',
      xm: litl('#fff', 5),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.16,
    }) +
    tag('१०८ फॉर्म · १०८ सह्या · मग कर्ज', 214, 158, 570, 22, '#ffc4de', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('thumb', 34, 24, 144) +
    T(s.mr, [210, 28, 330, 96], { f: 'anekx', fx: litl('#fff', 6), a: 'l' }) +
    T(s.en, [570, 44, 214, 60], { f: 'mont8', fx: sticker('#ffd21a') }) +
    tag('हो. पण आधी फॉर्म भरा. मग नाही.', 210, 140, 574, 34, '#cfe4ff', 'mukta6', 'l'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('fort', 28, 24, 146) +
    two(s.mr, s.en, [202, 26, 584, 118], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: flat('#fff'),
      xe: flat('#ffe08a'),
      r: 0.66,
      a: 'l',
      ls: 0.06,
    }) +
    tag('एक गड, एक बँक · शाखा: पायथा · लॉकर: बालेकिल्ला', 202, 156, 584, 22, '#dff0ff', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4 }) +
    L('katta', 36, 22, 148) +
    two(s.mr, s.en, [214, 26, 570, 122], {
      fm: 'baloo8',
      fe: 'mont8',
      xm: litl('#fff', 5),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.1,
    }) +
    tag('बसा, बोलू. कर्जाचं नंतर बघू.', 214, 158, 570, 23, '#ffd0d6', 'kalam', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    L('waves', 34, 22, 148, '#ffe000') +
    two(s.mr, s.en, [212, 26, 572, 120], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: litl('#ffe000', 5),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.1,
    }) +
    tag('पुण्यात समुद्र नाही. पण बँक आहे.', 212, 157, 572, 23, '#eaf9ff', 'mukta8', 'l'),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('coin', 34, 28, 138) +
    two(s.mr, s.en, [200, 24, 584, 122], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: flat('#ffd400'),
      xe: flat('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.05,
    }) +
    tag('राष्ट्रीय म्हणजे पुणे. बाकी शाखा.', 200, 156, 584, 23, '#ffc9da', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4 }) +
    C(100, 97, 70, 'fill="none" stroke="#fff" stroke-width="7"') +
    P('M100 50V128M68 100l32 32 32-32', 'fill="none" stroke="#ffd21a" stroke-width="14"') +
    P('M48 146H152', 'stroke="#fff" stroke-width="7"') +
    two(s.mr, s.en, [198, 28, 590, 112], {
      fm: 'mukta8',
      fe: 'mont8',
      xm: litl('#fff', 4),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
    }) +
    tag('शाखा: तळघर · जिना खाली · लिफ्ट बंद आहे', 198, 154, 590, 23, '#c9dcff', 'mukta6', 'l'),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#12489c' }) +
    L('coin', 36, 34, 118) +
    two(s.mr, s.en, [176, 32, 600, 104], {
      fm: 'mukta8',
      fe: 'mukta8',
      xm: block('#12489c', '#aebfdc', 3),
      xe: flat('#c8102e'),
      r: 0.68,
      ls: 0.04,
    }) +
    tag('(मर्यादित) · स्थापना १९५२ · नोंदणी क्र. ४२० · ठेवी सुरक्षित, चप्पल नाही', 176, 146, 600, 22, '#333333', 'mukta6') +
    age(w, h, 0.4, 0.8),
  (s, w, h) =>
    S.flex(w, h, '#0a2f6b', '#1673c4', { rays: 0.07, rx: 0.1 }) +
    L('globe', 22, 12, 166) +
    T(s.mr, [204, 22, 590, 82], { f: 'rozha', fx: outblock('#ffd21a', '#061c42', 6, '#061c42', 4), a: 'l' }) +
    T(s.en, [204, 114, 400, 30], { f: 'play', c: '#fff', a: 'l', ls: 0.04 }) +
    tag('काश्मीर · केरळ · कोथरूड · जेवण आमचे', 204, 154, 400, 25, '#ffe9a8', 'mukta8', 'l') +
    chip(-7, 628, 118, 166, 52, '#e01525', [['थेपले सोबत!', 9, 34, '#fff']]) +
    S.flexover(w, h),
  (s, w, h) =>
    S.flex(w, h, '#ffe04a', '#ffc21a', { rays: 0.3, rx: 0.12 }) +
    L('vada', 18, 8, 172) +
    T(s.mr, [206, 16, 588, 98], { f: 'mukta8', fx: outblock('#b00f16', '#fff', 8, '#5a0606', 5), a: 'l' }) +
    T(s.en, [206, 122, 330, 32], { f: 'anton', c: '#5a0606', a: 'l', ls: 0.06 }) +
    strip('आमची कोठेही शाखा नाही', 556, 122, 238, 34, '#b00f16', '#fff') +
    tag('सकाळी ८ ते १२.३० · संध्या. ५ ते ८ · वडे संपले की संपले', 206, 163, 588, 21, '#7a0a0a', 'mukta8', 'l') +
    S.flexover(w, h),
  (s, w, h) =>
    S.flex(w, h, '#ffb400', '#ffdd3a', { rays: 0.28, rx: 0.86, ry: 0.5 }) +
    T(s.mr, [34, 18, 560, 100], { f: 'baloo8', fx: outblock('#5a0f0f', '#fff', 8, '#5a0f0f', 4), a: 'l' }) +
    T(s.en, [34, 128, 340, 44], { f: 'anton', c: '#c8102e', a: 'l', ls: 0.06 }) +
    strip('नाव मोठे, लक्षण पण मोठे', 392, 134, 216, 34, '#5a0f0f', '#ffdd3a') +
    L('vada', 626, 26, 160) +
    L('crown', 668, 4, 74) +
    S.flexover(w, h),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    times(6, (i) => rect(-20, 30 + i * 26, 220 - i * 16, 5, 'fill="#fff" opacity=".25" transform="skewX(-20)"')) +
    L('hen', 48, 14, 166) +
    two(s.mr, s.en, [236, 26, 550, 122], {
      fm: 'popi',
      fe: 'rubiki',
      xm: litl('#fff', 5),
      xe: sticker('#ffd21a'),
      r: 0.64,
      a: 'l',
      ls: 0.05,
    }) +
    nonveg(236, 158, 21) +
    tag('कुकूऽऽच कू! · सोमवारी आणि श्रावणात बंद', 268, 158, 518, 22, '#ffd9d9', 'mukta8', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 1, wo: 0.2 }) +
    full(w, h, 'fill="#2a0f4a" opacity=".5"') +
    bulbs(16, 15, w - 32, h - 30, 74) +
    L('film', 40, 32, 128) +
    T(s.mr, [192, 30, 420, 84], { f: 'yatra', fx: neonfill('#ff9a2a') }) +
    T(s.en, [192, 126, 420, 38], { f: 'lime', fx: sticker('#ffe9b0'), ls: 0.12 }) +
    ticker('हाऊसफुल्ल', 634, 40, 146, 50, '#ff3b1f') +
    tag('मध्यंतर: १० मि. · समोसा: २ मि.', 634, 106, 146, 22, '#ffcf5a', 'mukta6') +
    tag('मोबाईल बंद ठेवा', 634, 136, 146, 24, '#fff', 'mukta8'),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#7a3408', line2: '#b5661a' }) +
    L('bread', 34, 36, 130) +
    T(s.mr, [192, 26, 420, 92], { f: 'baloo8', fx: block('#7a2408', '#fff3d6', 4), a: 'l' }) +
    T(s.en, [192, 130, 420, 36], { f: 'right', fx: flat('#5a2408'), a: 'l', ls: 0.1 }) +
    list(['✦ खारी', '✦ टोस्ट', '✦ नानकटाई', '✦ पॅटिस'], 646, 32, 140, 21, 27, '#5a2408', 'mukta8', 'l') +
    tag('पाव संध्या. ५ नंतर', 646, 144, 140, 21, '#a30f14', 'mukta8', 'l') +
    age(w, h, 0.8, 1),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('leaf', 34, 32, 122, '#7fd04a') +
    T(s.mr, [186, 22, 420, 96], { f: 'vesper', fx: outl('#fff', '#053d1f', 5), a: 'l' }) +
    T(s.en, [186, 130, 420, 36], { f: 'play', c: '#ffe08a', a: 'l', ls: 0.04 }) +
    veg(640, 34, 34) +
    tag('शुद्ध शाकाहारी', 684, 36, 108, 30, '#fff', 'mukta8', 'l') +
    list(['पावभाजी · पुलाव', 'ज्यूस · मिल्कशेक', 'जैन मिळेल'], 640, 84, 152, 24, 31, '#d6ffe4', 'mukta6', 'l'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    P('M-3-3H180L60 198H-3z', 'fill="#7a2e00"') +
    P('M30 140V44H126', 'fill="none" stroke="#fff" stroke-width="18"') +
    two(s.mr, s.en, [206, 24, 580, 124], {
      fm: 'anek8',
      fe: 'bebas',
      xm: litl('#fff', 6),
      xe: sticker('#5a1f00'),
      r: 0.68,
      a: 'l',
      ls: 0.16,
    }) +
    tag('कोपऱ्यावर वळा. चुकलात तर परत या.', 206, 158, 580, 23, '#fff3e4', 'mukta8', 'l'),
  (s, w, h) =>
    S.flex(w, h, '#7a0505', '#e0220f', { rays: 0.1, rx: 0.1, c3: '#8a0a05' }) +
    L('chilli', 14, 12, 166) +
    T(s.mr, [196, 16, 430, 104], { f: 'ranga', fx: outblock('#ffe14d', '#3a0000', 7, '#1a0000', 5), a: 'l' }) +
    T(s.en, [196, 130, 300, 38], { f: 'anton', c: '#fff', a: 'l', ls: 0.06 }) +
    tag('एक्स्ट्रा पाव ₹१०', 510, 136, 116, 28, '#ffe14d', 'mukta8') +
    rect(644, 20, 152, 156, 'rx="8" fill="#ffe9a8" stroke="#3a0000" stroke-width="3"') +
    [
      ['सौम्य', 1, '#3a8a2a'],
      ['तिखट', 2, '#e08a00'],
      ['पुणेरी', 3, '#d3300f'],
      ['देवा रे!', 5, '#8a0000'],
    ]
      .map(
        ([t, n, c], i) =>
          tag(t, 652, 30 + i * 36, 62, 25, c, 'mukta8', 'l') +
          times(n, (k) => P(`M${722 + k * 14} ${35 + i * 36}q9 4 5 18q-9-6-5-18z`, `fill="${c}"`)),
      )
      .join('') +
    S.flexover(w, h),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#ffcf6a' }) +
    L('kettle', 30, 24, 146) +
    T(s.mr, [198, 26, 588, 84], { f: 'baloo8', fx: block('#ffe3a8', '#1f0a02', 5), a: 'l' }) +
    T(s.en, [198, 118, 588, 28], { f: 'raj', c: '#ffcf6a', a: 'l', ls: 0.1 }) +
    tag('चहाला वेळ नसते, पण वेळेला चहा लागतोच.', 198, 154, 588, 25, '#fff', 'kalam', 'l') +
    age(w, h, 0.55, 0.6),
  (s, w, h) =>
    S.wood(w, h, '#8a5a2c', { planks: 3 }) +
    rect(30, 20, w - 60, h - 40, 'fill="#f1e3bd" opacity=".95"') +
    L('book', 48, 36, 118, '#6a1b10') +
    T(s.mr, [190, 32, 420, 84], { f: 'amita', fx: flat('#6a1b10'), a: 'l' }) +
    T(s.en, [190, 128, 420, 30], { f: 'play', c: '#6a1b10', a: 'l', ls: 0.06 }) +
    times(9, (i) => {
      const d = [0, 8, 3, 12, 0, 6, 10, 2, 7][i];
      return rect(
        634 + i * 15.5,
        62 + d,
        13.5,
        96 - d,
        `fill="${['#a3201a', '#1b4da1', '#d99a1c', '#2f7d32', '#5a2496', '#222', '#c2185b', '#0a7f8f', '#8a5a2c'][i]}" stroke="#000" stroke-opacity=".4"`,
      );
    }) +
    tag('वाचून परत ठेवू नये.', 632, 32, 146, 22, '#6a1b10', 'mukta8'),
  (s, w, h) =>
    S.flex(w, h, '#0a4f22', '#2f9a35', { rays: 0.1, rx: 0.1 }) +
    L('paan', 22, 14, 160) +
    T(s.mr, [202, 18, 390, 100], { f: 'jaini', fx: outblock('#ffe14d', '#06330f', 6, '#06330f', 5), a: 'l' }) +
    T(s.en, [202, 130, 220, 38], { f: 'lobster', c: '#fff', a: 'l' }) +
    tag('साधे · मसाला · फायर · कलकत्ता', 436, 138, 190, 26, '#d6ffb0', 'mukta8') +
    rect(644, 24, 150, 146, 'fill="#fff" stroke="#c8102e" stroke-width="6"') +
    list(['पान येथे खा.', 'थुंकायला', 'घरी जा.'], 656, 40, 126, 32, 41, ['#0a4f22', '#c8102e', '#c8102e'], 'mukta8') +
    S.flexover(w, h) +
    nimbu(612, 12, 0.9),
  (s, w, h) =>
    S.wood(w, h, '#43101c', { planks: 1, wash: 5 }) +
    rect(10, 10, w - 20, h - 20, 'fill="none" stroke="url(#gold)" stroke-width="4"') +
    toran(w, 4, 7, 9) +
    L('gem', 40, 44, 118) +
    T(s.mr, [184, 46, 602, 66], { f: 'nsd8', fx: metal('gold', 5), a: 'l' }) +
    T(s.en, [184, 126, 330, 30], { f: 'cinzel', fx: metal('gold', 1), a: 'l', ls: 0.14 }) +
    tag('शुद्धतेची खात्री · मजुरी विचारू नये', 530, 128, 250, 26, '#ffe9b0', 'tiro', 'r'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3 }) +
    P('M-3 150L820 118V198H-3z', 'fill="#1b1b1b"') +
    `<g filter="url(#shd)">${L('wheel', 36, 20, 146)}</g>` +
    T(s.mr, [212, 22, 440, 86], { f: 'popi', fx: litl('#fff', 5), a: 'l' }) +
    T(s.en, [212, 142, 440, 36], { f: 'rubiki', c: '#fff', a: 'l', ls: 0.06 }) +
    tag('हेल्मेट घाला.', 676, 40, 116, 30, '#ffe14d', 'mukta8') +
    tag('पुणे असलं तरी.', 676, 78, 116, 26, '#fff', 'mukta8') +
    tag('विक्री · सर्व्हिस', 676, 148, 116, 25, '#ddd', 'mukta6'),
  (s, w, h) =>
    S.turf(w, h) +
    `<g filter="url(#shd)">${L('pizza', 28, 20, 154)}</g>` +
    T(s.mr, [206, 24, 360, 96], { f: 'baloo8', fx: litl('#ffffff', 5), a: 'l' }) +
    T(s.en, [206, 132, 360, 40], { f: 'fredoka', fx: litl('#ffd21a', 2), a: 'l', ls: 0.08 }) +
    rect(594, 30, 198, 136, 'rx="6" fill="#111" stroke="#c9a06a" stroke-width="6"') +
    tag('आज काकूंचा दिवस:', 608, 46, 170, 26, '#fff', 'kalam') +
    tag('थालीपीठ पिझ्झा', 608, 82, 170, 30, '#ffd21a', 'kalam') +
    tag('₹१४९', 608, 122, 170, 32, '#7dff9a', 'kalam'),
  (s, w, h) =>
    S.flex(w, h, '#ffc2da', '#ffe3ee') +
    times(18, (i) =>
      P(`M${i * 48 - 10}-3h46l-23 30z`, `fill="${['#ff4b8a', '#ffd21a', '#39c2d6', '#a05ad6'][i % 4]}"`),
    ) +
    L('cake', 34, 30, 146) +
    T(s.mr, [206, 38, 330, 84], { f: 'tillana', fx: block('#a0104f', '#fff', 4), a: 'l' }) +
    T(s.en, [206, 128, 330, 46], { f: 'pacifico', c: '#d6246e', a: 'l' }) +
    rect(566, 50, 226, 124, 'rx="16" fill="#a0104f"') +
    list(
      ['अंडे विरहित मिळेल.', 'नाव केकवर लिहू.', 'शुद्धलेखन तुमचे.'],
      580,
      62,
      198,
      28,
      36,
      ['#fff', '#ffd1e3', '#ffd1e3'],
      'mukta8',
    ) +
    S.flexover(w, h),
  (s, w, h) =>
    S.box(w, h, '#f04a92', { tubes: 5 }) +
    L('mastani', 34, 16, 160) +
    T(s.mr, [204, 24, 440, 90], { f: 'baloo8', fx: outl('#fff', '#8a0f4c', 7), a: 'l' }) +
    T(s.en, [204, 128, 440, 40], { f: 'right', fx: outl('#ffe14d', '#8a0f4c', 5), a: 'l', ls: 0.06 }) +
    list(['आंबा', 'सीताफळ', 'केशर पिस्ता', 'बाजीराव स्पे.'], 672, 28, 120, 27, 36, '#fff', 'mukta8'),
  (s, w, h) =>
    S.brick(w, h, '#1b1430', { dim: 0.5 }) +
    `<g filter="url(#b4)" opacity=".7">${L('pad', 34, 24, 146, '#46f0ff')}</g>` +
    L('pad', 34, 24, 146, '#c9fbff') +
    T(s.mr, [214, 26, 420, 92], { f: 'sarp', fx: neon('#ff3df0', 4), a: 'l' }) +
    T(s.en, [214, 132, 420, 36], { f: 'audio', fx: neonfill('#46f0ff'), a: 'l', ls: 0.06 }) +
    tag('आई बोलावतेय?', 664, 54, 128, 28, '#fff', 'kalam') +
    tag('“५ मिनिटं!”', 664, 94, 128, 34, '#7dff9a', 'kalam'),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#b0347a', line2: '#d98ab4' }) +
    L('scissors', 42, 38, 116, '#7a1450') +
    two(s.mr, s.en, [190, 28, 420, 112], {
      fm: 'laila',
      fe: 'play',
      xm: block('#7a1450', '#fff', 3),
      xe: flat('#b0347a'),
      r: 0.66,
      ls: 0.04,
    }) +
    tag('ब्लाऊज · फॉल पिको · अल्टर', 190, 148, 420, 24, '#4a1a38', 'mukta6') +
    chip(
      4,
      634,
      48,
      150,
      98,
      '#fff',
      [
        ['ब्लाऊज', 10, 32, '#7a1450'],
        ['उद्या मिळेल', 50, 36, '#c8102e'],
      ],
      'stroke="#7a1450" stroke-width="3"',
    ) +
    age(w, h, 0.6, 0.6),
  (s, w, h) =>
    S.wood(w, h, '#430a4a', { planks: 1 }) +
    rect(-3, h - 30, w + 6, 34, 'fill="url(#gold)"') +
    times(
      22,
      (i) =>
        P(`M${i * 38} ${h - 3}l19-25 19 25z`, `fill="${i % 2 ? '#7a0f4c' : '#0f6b4a'}"`) +
        C(i * 38 + 19, h - 10, 4, 'fill="#ffe9a8"'),
    ) +
    L('peacock', 30, 2, 158) +
    T(s.mr, [206, 20, 400, 88], { f: 'jaini', fx: metal('gold', 6), a: 'l' }) +
    T(s.en, [206, 118, 400, 34], { f: 'cinzel', c: '#ffe08a', a: 'l', ls: 0.16 }) +
    tag('येवला · पैठण · पुणे', 634, 32, 158, 30, '#ffe9c4', 'tiro') +
    tag('फक्त बघणाऱ्यांसाठी', 634, 76, 158, 26, '#fff', 'mukta6') +
    tag('दुसरे दुकान.', 634, 112, 158, 28, '#ffd36a', 'mukta8'),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 1, wo: 0.4 }) +
    L('crown', 44, 40, 112) +
    two(s.mr, s.en, [190, 26, 440, 120], {
      fm: 'vesper',
      fe: 'cinzel',
      xm: haloed('#fff1c4', '#f0b24a'),
      xe: sticker('#f0d58a'),
      r: 0.68,
      ls: 0.16,
    }) +
    tag('★ ★ ★ (तीनच, खरे सांगतो)', 190, 156, 440, 24, '#f0d58a', 'mukta6') +
    rect(656, 34, 2, 124, 'fill="#f0d58a" opacity=".5"') +
    list(['LODGING · A/C', 'पार्टी हॉल', 'गरम पाणी ६ ते ८'], 674, 46, 122, 25, 39, '#fff', 'mukta6'),
  // 69 on: the smaller traders
  (s, w, h) =>
    S.flex(w, h, '#ffb400', '#ffd84a', { rays: 0.22, rx: 0.88 }) +
    T(s.mr, [30, 18, 470, 108], { f: 'modak', fx: outblock('#fff', '#161616', 8, '#c8102e', 6), a: 'l' }) +
    T(s.en, [30, 138, 350, 38], { f: 'bungee', c: '#161616', a: 'l' }) +
    tee(520, 24, 100, '#1b4da1', 'पुणे') +
    tee(604, 42, 100, '#c8102e', 'काय?') +
    tee(692, 22, 104, '#161616', 'नको') +
    strip('फिक्स रेट · घासाघीस नाही', 400, 144, 300, 34, '#161616', '#ffd84a') +
    S.flexover(w, h),
  (s, w, h) =>
    S.brick(w, h, '#3a4256', { dim: 0.55 }) +
    T(s.en, [50, 26, 480, 104], { f: 'teko7', fx: litl('#ffffff', 6), ls: 0.1, a: 'l' }) +
    rect(50, 140, 480, 3, 'fill="#e0915a"') +
    tag('जीन्स · जॅकेट · फाटकी जास्त महाग', 50, 152, 480, 26, '#c9d4e8', 'mukta6', 'l') +
    `<g filter="url(#shd)">${rect(588, 26, 190, 144, 'rx="4" fill="#2a4a80"')}${rect(596, 34, 174, 128, 'fill="none" stroke="#e0a050" stroke-width="2.5" stroke-dasharray="8 5"')}${T('डेनिम', [612, 48, 142, 50], { f: 'baloo8', c: '#fff' })}${T('अड्डा', [612, 104, 142, 48], { f: 'baloo8', c: '#ffcf8a' })}</g>`,
  (s, w, h) =>
    S.flex(w, h, '#b5006a', '#ff2f9a', { rays: 0.14, rx: 0.2 }) +
    T('३', [30, 14, 90, 124], { f: 'mukta8', fx: outblock('#ffe14d', '#5a0036', 8, '#5a0036', 5) }) +
    T('टी-शर्ट फक्त', [136, 24, 280, 62], { f: 'mukta8', fx: outl('#fff', '#5a0036', 6), a: 'l' }) +
    T('STREET FASHION', [136, 98, 280, 36], { f: 'bungee', c: '#ffe14d', a: 'l' }) +
    T('₹५००', [436, 12, 210, 128], { f: 'mukta8', fx: outblock('#ffe14d', '#5a0036', 8, '#5a0036', 6) }) +
    tag('धुतल्यावर आटले तर आम्ही ओळखत नाही.', 30, 154, 616, 28, '#fff', 'mukta8') +
    tee(660, 40, 132, '#ffffff', 'FC रोड', '#b5006a') +
    S.flexover(w, h),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    times(
      2,
      (k) =>
        `<g transform="translate(${k ? w - 86 : 86} 97)" fill="none" stroke="#ffd76a" stroke-width="2.6">${times(8, (i) => `<g transform="rotate(${i * 45})"><path d="M0-14q16-20 0-52q-16 32 0 52z"/><circle cy="-70" r="4" fill="#ff7a14" stroke="none"/></g>`)}<circle r="10" fill="#ffd76a"/></g>`,
    ) +
    two(s.mr, s.en, [180, 26, w - 360, 122], {
      fm: 'laila',
      fe: 'cinzel',
      xm: outl('#ffd76a', '#4a041c', 6),
      xe: flat('#fff'),
      r: 0.68,
      ls: 0.14,
    }) +
    tag('सिल्क · कॉटन · नऊवारी · कंटाळलेल्या नवऱ्यांसाठी खुर्ची', 180, 158, w - 360, 22, '#ffd9e4', 'mukta6'),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#ffd21a' }) +
    L('kolha', 34, 26, 142) +
    T(s.mr, [200, 28, 400, 88], { f: 'baloo8', fx: block('#ffd21a', '#0a1a4a', 6), a: 'l' }) +
    T('कोल्हापुरी · KOLHAPURI', [200, 128, 400, 34], { f: 'mukta8', c: '#fff', a: 'l' }) +
    chip(
      -4,
      630,
      44,
      160,
      104,
      '#c8102e',
      [
        ['करकर आवाज', 12, 36, '#fff'],
        ['गॅरंटी!', 54, 40, '#ffd21a'],
      ],
      'rx="8" stroke="#fff" stroke-width="3"',
    ) +
    age(w, h, 0.8, 0.9),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.4 }) +
    L('bag', 44, 26, 140, '#ff8a00') +
    two(s.mr, s.en, [214, 26, 380, 134], {
      fm: 'anekx',
      fe: 'bungee',
      xm: litl('#ff8a00', 6),
      xe: sticker('#fff'),
      r: 0.6,
      a: 'l',
    }) +
    list(['सॅक · ट्रॉली · पर्स', 'चेन रिपेअर', 'आत काय? विचारत नाही'], 620, 44, 172, 27, 40, ['#fff', '#fff', '#ffb45a']),
  (s, w, h) =>
    S.turf(w, h) +
    T(s.mr, [40, 22, 410, 104], { f: 'tillana', fx: block('#ffd27a', '#3a1204', 6) }) +
    T(s.en, [40, 136, 410, 36], { f: 'raj', fx: sticker('#ff9ccb'), ls: 0.14 }) +
    `<g filter="url(#shd)">${[500, 590, 680, 760].map((x, i) => `<g transform="translate(${x} 28)"><path d="M0-30V6" stroke="#ddd" stroke-width="1.5"/><circle cy="12" r="6" fill="url(#gold)"/><path d="M-24 62A24 26 0 0 1 24 62z" fill="url(#gold)" stroke="#7a4b0a"/><circle cy="48" r="7" fill="${['#c8102e', '#0d8c63', '#2a5cd6', '#b5178a'][i]}"/>${[-20, -10, 0, 10, 20].map((k) => `<path d="M${k} 62v${16 - Math.abs(k) * 0.3}" stroke="#d9a62c" stroke-width="1.5"/><circle cx="${k}" cy="${R(80 - Math.abs(k) * 0.3)}" r="4" fill="#fff" stroke="#b9a070"/>`).join('')}</g>`).join('')}</g>` +
    tag('एक घेतला तर दुसरा मिळतोच.', 490, 142, 300, 32, '#fff7dc', 'kalam'),
  (s, w, h) =>
    S.flex(w, h, '#0a0d18', '#0d2a55', { rays: 0.06, rx: 0.9 }) +
    T('मोबाईल कव्हर', [32, 24, 380, 66], { f: 'anek8', fx: neonfill('#39d0ff'), a: 'l' }) +
    burst(500, 74, 66, '₹९९', '#ffe100', '#c8102e') +
    T(s.en, [32, 104, 380, 34], { f: 'audio', c: '#fff', a: 'l' }) +
    ticker('स्क्रीनगार्ड · चार्जर · बॅटरी · रिपेअर', 32, 146, 540, 34, '#46ff7a', { dot: 4 }) +
    times(
      4,
      (i) =>
        `<g transform="translate(${604 + i * 48} ${[34, 22, 34, 22][i]}) rotate(${[-6, 3, -3, 6][i]})">${rect(0, 0, 42, 84, `rx="7" fill="${['#e5097f', '#ffd21a', '#19c24a', '#7a4ad6'][i]}" stroke="#fff" stroke-width="2"`)}${rect(6, 6, 16, 18, 'rx="4" fill="#111"')}${C(14, 12, 3.5, 'fill="#446"')}${C(14, 20, 2.5, 'fill="#446"')}</g>`,
    ) +
    tag('पडला? होतं असं.', 604, 134, 186, 34, '#ffe9a8', 'kalam') +
    S.flexover(w, h),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#7a1f0f', line2: '#c98a4a' }) +
    L('book', 36, 36, 122, '#7a1f0f') +
    two(s.mr, s.en, [182, 30, 430, 110], {
      fm: 'nsd8',
      fe: 'play',
      xm: block('#7a1f0f', '#fff', 3),
      xe: flat('#1b4da1'),
      r: 0.66,
      ls: 0.04,
    }) +
    tag('पाठ्यपुस्तके · वह्या · गाईड · कंपास पेटी', 182, 147, 430, 24, '#5a2408', 'mukta6') +
    rect(634, 34, 152, 124, 'fill="#fffdf2" stroke="#7a1f0f" stroke-width="2"') +
    times(4, (i) => P(`M634 ${62 + i * 24}H786`, 'stroke="#8fc0e8" stroke-width="1.5"')) +
    P('M654 34V158', 'stroke="#e88a8a" stroke-width="1.5"') +
    list(['उघडून वाचू', 'नये. हे', 'ग्रंथालय', 'नाही.'], 662, 37, 118, 22, 24, '#1b3f9a', 'kalam', 'l') +
    age(w, h, 0.6, 0.5),
  (s, w, h) =>
    S.flex(w, h, '#ffe600', '#ffd000') +
    T(s.mr, [28, 14, 584, 76], { f: 'baloo8', fx: block('#0a3fa8', '#fff', 5), a: 'l' }) +
    T('ZEROCKS', [28, 97, 270, 27], { f: 'bungee', c: '#101418', a: 'l', ls: 0.06 }) +
    tag('एका सेकंदात. वीज असेल तर.', 312, 97, 300, 27, '#0b6a35', 'kalam') +
    strip('PRINT · SCAN · LAMINATION · SPIRAL', 28, 130, 584, 26, '#0a3fa8', '#fff', 'mont8') +
    tag('आधार · पॅन · पासपोर्ट फोटो · सातबारा · थिसिस', 28, 161, 584, 23, '#111', 'mukta8') +
    burst(712, 78, 72, '१ पान', '#0b7a3b', '#fff', '₹१') +
    tag('सुट्टे द्या.', 640, 156, 150, 26, '#0a3fa8', 'mukta8') +
    S.flexover(w, h),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('fort', 30, 26, 140) +
    two(s.mr, s.en, [196, 24, 410, 124], {
      fm: 'rozha',
      fe: 'play',
      xm: outl('#fff', '#053d1c', 6),
      xe: flat('#ffe08a'),
      r: 0.7,
      ls: 0.06,
    }) +
    tag('व्हेज · नॉनव्हेज · फॅमिली रूम', 196, 158, 410, 22, '#d6ffe4', 'mukta6') +
    list(
      ['पिठलं भाकरी', 'मटण थाळी', 'सोलकढी', 'वारा मोफत'],
      636,
      32,
      156,
      27,
      36,
      ['#fff', '#fff', '#fff', '#ffe08a'],
      'mukta8',
    ),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#a1240f' }) +
    L('pot', 34, 38, 120) +
    T(s.mr, [180, 28, 380, 92], { f: 'yatra', fx: block('#a1240f', '#f0c36a', 4), a: 'l' }) +
    T('घरगुती · KHANAVAL', [180, 130, 380, 34], { f: 'mukta8', c: '#333', a: 'l' }) +
    rect(588, 28, 200, 138, 'fill="#1b2a22" stroke="#8a5a2c" stroke-width="6"') +
    list(['राईस प्लेट ₹९०', 'पोळ्या मोजून ४', 'उधारी बंद'], 602, 42, 172, 29, 39, ['#fff', '#fff', '#ffe14d'], 'kalam') +
    age(w, h, 0.9, 1),
  (s, w, h) =>
    S.flex(w, h, '#ffce1a', '#ff9a00', { rays: 0.2, rx: 0.84 }) +
    T(s.mr, [28, 16, 540, 104], { f: 'baloo8', fx: outblock('#c00000', '#fff', 8, '#5a0000', 5), a: 'l' }) +
    T(s.en, [28, 130, 340, 40], { f: 'bungee', c: '#5a0000', a: 'l' }) +
    strip('लसूण चटणी वाडवडिलांची', 384, 134, 210, 36, '#5a0000', '#ffce1a') +
    L('vada', 624, 14, 168) +
    S.flexover(w, h) +
    nimbu(598, 12, 0.9),
  (s, w, h) =>
    S.flex(w, h, '#2f7a18', '#7fc43a', { c3: '#3f8f1f' }) +
    times(15, (i) => {
      const x = 566 + i * 17;
      return (
        P(`M${x} 200L${x + 14}-6`, `stroke="${i % 2 ? '#8a6a2a' : '#a8c23a'}" stroke-width="13"`) +
        times(4, (k) => P(`M${R(x + 1 + k * 3.5)} ${170 - k * 48}l12-1`, 'stroke="#4a3a12" stroke-width="2.5"'))
      );
    }) +
    T(s.mr, [28, 20, 520, 94], { f: 'mukta8', fx: outblock('#fff', '#174a08', 7, '#174a08', 4), a: 'l' }) +
    T(s.en, [28, 124, 300, 34], { f: 'anton', c: '#ffe14d', a: 'l', ls: 0.05 }) +
    tag('बर्फ कमी? आधी सांगा.', 344, 126, 204, 30, '#fff', 'mukta8') +
    tag('आले · लिंबू · मीठ · छुम छुम घुंगरू', 28, 165, 520, 20, '#eaffd0', 'mukta6', 'l') +
    S.flexover(w, h),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 4, wo: 0.5, brush: 0.4 }) +
    rect(-3, h - 16, w + 6, 20, 'fill="#0f6b34"') +
    rect(-3, -3, w + 6, 14, 'fill="#0f6b34"') +
    P('M34 128C70 60 150 40 210 66 176 80 90 108 50 146z', 'fill="#e0a040" stroke="#8a4f12" stroke-width="3"') +
    P('M44 130C86 84 140 62 196 66', 'fill="none" stroke="#ffe0a0" stroke-width="4"') +
    E(110, 148, 86, 14, 'fill="#cfd6da" stroke="#8a959b" stroke-width="2"') +
    C(66, 142, 15, 'fill="#fff" stroke="#8a959b" stroke-width="2"') +
    C(102, 146, 13, 'fill="#d9721c" stroke="#8a959b" stroke-width="2"') +
    two(s.mr, s.en, [240, 26, 380, 114], {
      fm: 'anek8',
      fe: 'right',
      xm: channel('#0f6b34', '#053d1c', 5),
      xe: flat('#a30f14'),
      r: 0.66,
      a: 'l',
      ls: 0.1,
    }) +
    tag('साधा · मसाला · कट · २ फूट लांब', 240, 150, 380, 23, '#333', 'mukta6', 'l') +
    list(['इडली', 'उत्तप्पा', 'मेदुवडा', 'कॉफी'], 650, 26, 138, 27, 37, '#0f6b34', 'mukta8'),
  (s, w, h) =>
    S.flex(w, h, '#c23a0c', '#ff7a2a', { rays: 0.12, rx: 0.14 }) +
    times(9, (i) => {
      const x = 40 + (i % 3) * 48,
        y = 46 + Math.floor(i / 3) * 46;
      return `<g transform="translate(${x + (i % 2) * 6} ${y}) rotate(${[-18, 12, -8, 20, -14, 6, 16, -10, 8][i]})">${rect(-24, -15, 48, 30, 'rx="9" fill="#c98a3a" stroke="#6b3407" stroke-width="1.5"')}<path d="M-15 0a8 9 0 1 1 8 9M-9 0a3 3 0 1 1 3 3" fill="none" stroke="#5a2a08" stroke-width="3"/>${[8, 14, 19].map((k) => C(k, (k % 3) * 4 - 5, 1.8, 'fill="#fff0c0"')).join('')}</g>`;
    }) +
    T(s.mr, [196, 22, 440, 96], { f: 'baloo8', fx: outblock('#fff4cf', '#5a1400', 7, '#5a1400', 5), a: 'l' }) +
    T(s.en, [196, 130, 440, 36], { f: 'play', c: '#ffe14d', a: 'l', ls: 0.05 }) +
    rect(654, 28, 140, 136, 'rx="8" fill="#fff4cf"') +
    list(
      ['ताजी बाकरवडी', '११ वाजता.', '११.०५ ला', 'संपते.'],
      662,
      38,
      124,
      25,
      31,
      ['#5a1400', '#5a1400', '#c8102e', '#c8102e'],
      'mukta8',
    ) +
    S.flexover(w, h),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#ffe3a8' }) +
    L('glass', 34, 14, 154) +
    T(s.mr, [200, 26, 400, 100], { f: 'ranga', fx: block('#ffe3a8', '#2a0c02', 6), a: 'l' }) +
    T(s.en, [200, 138, 400, 30], { f: 'raj', c: '#ffcf6a', a: 'l', ls: 0.06 }) +
    rect(628, 36, 158, 120, 'fill="#ffe3a8"') +
    tag('चहा उधार', 640, 45, 134, 36, '#7a1a08', 'mukta8') +
    tag('मिळणार नाही.', 640, 89, 134, 28, '#7a1a08', 'mukta8') +
    tag('सल्ला मिळेल.', 640, 125, 134, 24, '#333', 'mukta8') +
    age(w, h, 0.9, 0.8),
  (s, w, h) =>
    S.box(w, h, '#f6fbf7', { tubes: 5 }) +
    L('cross', 32, 26, 140) +
    T(s.mr, [194, 26, 400, 84], { f: 'mukta8', c: '#0a8a3a', a: 'l' }) +
    T(s.en, [194, 124, 240, 36], { f: 'mont8', c: '#c8102e', a: 'l' }) +
    tag('औषधे · बेबी फूड · सल्ला', 444, 128, 150, 26, '#333', 'mukta6') +
    ticker('उघडे आहे', 620, 30, 172, 62, '#ff3b1f') +
    tag('गोळी दाखवा, नाव सांगू.', 620, 108, 172, 26, '#0a8a3a', 'mukta8') +
    tag('नाव सांगा, गोळी दाखवू.', 620, 142, 172, 26, '#0a8a3a', 'mukta8') +
    gecko(186, 160, -70, 0.8),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 4 }) +
    L('cross', 34, 32, 124) +
    T(s.mr, [184, 26, 260, 84], { f: 'mukta8', c: '#0b4a8f', a: 'l' }) +
    T(s.en, [184, 124, 260, 40], { f: 'mont8', c: '#0b4a8f', a: 'l', ls: 0.2 }) +
    rect(466, 30, 2, 134, 'fill="#0b4a8f" opacity=".5"') +
    ['डॉ. स. ग. आजारे', 'एम.बी.बी.एस. (पुणे)', 'स. ९ ते १ · सं. ६ ते ९', 'इंटरनेट बघून आल्यास दुप्पट फी']
      .map((t, i) =>
        tag(
          t,
          486,
          30 + i * 36,
          300,
          [32, 24, 24, 27][i],
          i === 3 ? '#c8102e' : '#0b4a8f',
          i ? 'mukta6' : 'mukta8',
          'l',
        ),
      )
      .join(''),
  (s, w, h) =>
    S.acp(w, h, '#f2f7f8', { seams: 3, wo: 0.3, brush: 0.3 }) +
    L('tooth', 42, 24, 142, '#0a7f8f') +
    two(s.mr, s.en, [212, 26, 330, 128], {
      fm: 'hind7',
      fe: 'mont8',
      xm: channel('#0a7f8f', '#04454e', 4),
      xe: flat('#333333'),
      r: 0.62,
      a: 'l',
      ls: 0.06,
    }) +
    rect(566, 34, 2, 124, 'fill="#0a7f8f" opacity=".5"') +
    ['डॉ. सौ. दाते', 'दुखणार नाही*', '*आम्हाला']
      .map((t, i) => tag(t, 586, 34 + i * 48, 200, [38, 34, 24][i], i ? '#c8102e' : '#0a5a66', 'mukta8'))
      .join(''),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 3, wo: 0.35 }) +
    L('pole', 26, 14, 166) +
    L('pole', w - 192, 14, 166) +
    two(s.mr, s.en, [190, 24, 440, 120], {
      fm: 'anek8',
      fe: 'bebas',
      xm: litl('#fff', 5),
      xe: sticker('#ff4b4b'),
      r: 0.64,
      ls: 0.2,
    }) +
    tag('राजकारणावर चर्चा करू नये. वस्तरा हातात आहे.', 190, 156, 440, 23, '#d6dbe6', 'mukta6'),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#8a1212' }) +
    corners(w, h, 0.8, '#c98a1c', 24) +
    T('॥ श्री ॥', [w / 2 - 60, 22, 120, 22], { f: 'mukta8', c: '#8a1212' }) +
    T(s.mr, [130, 48, 560, 72], { f: 'mukta8', fx: block('#8a1212', '#e0a82a', 4) }) +
    T(s.en, [150, 131, 250, 28], { f: 'mukta8', c: '#0a3fa8' }) +
    tag('आज रोख, उद्या उधार.', 420, 128, 250, 32, '#8a1212', 'kalam') +
    tag('(“उद्या” कधीच येत नाही)', 420, 163, 250, 15, '#333', 'mukta6') +
    age(w, h, 1, 1.1),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#ffe000' }) +
    times(8, (i) =>
      rect(
        28 + (i % 4) * 34,
        32 + (i >> 2) * 68,
        30,
        58,
        `fill="${['#e01525', '#ff8a00', '#ffe000', '#19a04a', '#1b9ad6', '#7a4ad6', '#ff7cb8', '#f4f1ea'][i]}" stroke="#fff" stroke-width="2"`,
      ),
    ) +
    two(s.mr, s.en, [184, 30, 600, 104], {
      fm: 'mukta8',
      fe: 'anton',
      xm: block('#ffe000', '#041a38', 5),
      xe: flat('#fff'),
      r: 0.68,
      a: 'l',
      ls: 0.05,
    }) +
    tag('नळ · रंग · वायर · स्क्रू (एक पण मिळेल, हसू नका)', 184, 146, 600, 27, '#cfe4ff', 'mukta6', 'l') +
    age(w, h, 0.9, 1),
  (s, w, h) =>
    S.flex(w, h, '#bfe6ff', '#f4fbff', { ang: 90 }) +
    times(16, () => {
      const x = rnd(w),
        y = rnd(h),
        r = rnd(6, 22);
      return (
        C(x, y, r, 'fill="#fff" fill-opacity=".5" stroke="#8fcdf0" stroke-width="1.5"') +
        C(x - r * 0.35, y - r * 0.35, r * 0.22, 'fill="#fff"')
      );
    }) +
    L('tshirt', 34, 24, 140, '#ffffff') +
    P('M112 54l10 12-10 12-10-12z', 'fill="#ffd21a"') +
    two(s.mr, s.en, [196, 26, 410, 118], {
      fm: 'baloo8',
      fe: 'right',
      xm: outl('#0a5f9e', '#fff', 7),
      xe: flat('#e5097f'),
      r: 0.66,
      a: 'l',
      ls: 0.1,
    }) +
    tag('इस्त्री · ड्राय क्लीन · रफू', 196, 154, 410, 24, '#0a3f6e', 'mukta6', 'l') +
    rect(626, 38, 166, 124, 'rx="10" fill="#0a5f9e"') +
    list(['डाग गेला नाही', 'तर कपडा जाईल.', 'उद्या या.'], 636, 50, 146, 30, 39, ['#fff', '#ffe14d', '#fff'], 'mukta8') +
    S.flexover(w, h),
  (s, w, h) =>
    S.flex(w, h, '#0b2f5b', '#1b5aa0') +
    L('book', 34, 34, 126) +
    T(s.mr, [188, 24, 380, 86], { f: 'mukta8', fx: outl('#fff', '#061c38', 6), a: 'l' }) +
    T(s.en, [188, 124, 380, 36], { f: 'mont8', c: '#ffd21a', a: 'l' }) +
    rect(594, 26, 198, 142, 'rx="8" fill="#ffd21a"') +
    list(
      ['AC · Wi-Fi · २४ तास', 'शांतता राखा.', 'घोरू नका.'],
      606,
      40,
      174,
      32,
      42,
      ['#0b2f5b', '#0b2f5b', '#c8102e'],
      'mukta8',
    ) +
    S.flexover(w, h),
  (s, w, h) =>
    S.acp(w, h, s.bg, { seams: 1, wo: 0.3, brush: 0.2 }) +
    P(
      'M56 150V70L110 36 164 70V150M56 150H164M82 150V100H138V150M56 70H164M110 36V70',
      'fill="none" stroke="#e8e2d4" stroke-width="3"',
    ) +
    P('M40 162H180M56 156V168M164 156V168', 'stroke="#c9a06a" stroke-width="2"') +
    T(s.en, [216, 48, 560, 44], { f: 'jost', fx: haloed('#fff', '#ffe2b0', 2), a: 'l', ls: 0.14 }) +
    T(s.mr, [216, 118, 190, 38], { f: 'gotu', c: '#e0b880', a: 'l' }) +
    tag('वास्तुशास्त्र विचारू नये', 440, 122, 336, 30, '#c9c4b4', 'tiro', 'r'),
  (s, w, h) =>
    S.marble(w, h, '#ece5d6') +
    rect(14, 14, w - 28, h - 28, 'fill="none" stroke="#26323f" stroke-width="2"') +
    T('श्री. ग. ना. हिशोबे', [60, 28, 420, 58], { f: 'nsd8', c: '#26323f', a: 'l' }) +
    T('B.Com., F.C.A.', [60, 98, 200, 26], { f: 'play', c: '#26323f', a: 'l' }) +
    T(s.mr + ' · ' + s.en, [60, 136, 420, 32], { f: 'tiro', c: '#5a4a38', a: 'l' }) +
    rect(520, 36, 2, 122, 'fill="#26323f" opacity=".5"') +
    ['आयकर · GST · ऑडिट', '३१ जुलैला येऊ नये.', '३० ला पण नको.']
      .map((t, i) => tag(t, 540, 42 + i * 42, 236, 30, i ? '#8a1212' : '#26323f', i ? 'kalam' : 'mukta8', 'l'))
      .join(''),
  (s, w, h) =>
    S.box(w, h, s.bg, { tubes: 5 }) +
    L('coin', 34, 30, 134) +
    T('ATM', [198, 26, 260, 110], { f: 'mont8', fx: flat('#fff'), a: 'l' }) +
    T(s.mr, [480, 28, 300, 74], { f: 'mukta8', c: '#ffe14d' }) +
    ticker('रोख रक्कम नाही', 480, 112, 306, 54, '#ff3b1f') +
    tag('24×7 · AC चालू · गार्ड झोपलेला', 198, 150, 260, 26, '#dbeaff', 'mukta6', 'l'),
  (s, w, h) =>
    S.brick(w, h, '#2a1a18', { dim: 0.6 }) +
    T(s.mr, [50, 24, 330, 112], { f: 'jaini', fx: neon('#ff4b2b', 5) }) +
    T(s.en, [410, 40, 380, 40], { f: 'black', fx: neonfill('#ffb03a'), ls: 0.04 }) +
    tag('आईला विचारून या.', 410, 98, 380, 48, '#ffffff', 'kalam') +
    tag('नाव कोरण्याआधी: ब्रेकअप होणार नाही ना?', 50, 154, 740, 26, '#ff9a86', 'mukta6'),
  (s, w, h) =>
    S.turf(w, h) +
    `<g filter="url(#shd)">${L('jasmine', 26, 18, 160)}</g>` +
    T(s.mr, [208, 26, 360, 92], { f: 'tillana', fx: litl('#ffffff', 4), a: 'l' }) +
    T(s.en, [208, 128, 360, 44], { f: 'pacifico', fx: litl('#ffd6ea', 2), a: 'l' }) +
    rect(600, 34, 190, 126, 'rx="6" fill="#f3ffe9" stroke="#2c7a1f" stroke-width="4"') +
    list(
      ['गजरा ₹३०', 'हार · बुके', 'भांडण झालंय? ₹५००'],
      612,
      46,
      166,
      29,
      37,
      ['#2c7a1f', '#2c7a1f', '#c2185b'],
      'mukta8',
    ),
  (s, w, h) =>
    S.enamel(w, h, s.bg, { line: '#ffe08a' }) +
    toran(w, 4, 9, 15) +
    L('bell', 40, 50, 112) +
    L('bell', w - 152, 50, 112) +
    T(s.mr, [172, 54, w - 344, 66], { f: 'yatra', fx: metal('gold', 4, '#5a1a04') }) +
    T(s.en, [240, 130, w - 480, 24], { f: 'cinzel', c: '#fff3c4', ls: 0.16 }) +
    tag('चपला स्वतःच्या जबाबदारीवर काढाव्यात. नव्या घालून येऊ नये.', 172, 160, w - 344, 20, '#ffe9c4', 'mukta6'),
  (s, w, h) =>
    S.granite(w, h, '#101210') +
    P('M-3 60L120-3H180L-3 96z M700 200L820 130V96L640 200z', 'fill="#b7ff2a"') +
    L('dumb', 40, 18, 158, '#b7ff2a') +
    two(s.mr, s.en, [220, 24, 380, 134], {
      fm: 'anekx',
      fe: 'teko7',
      xm: litl('#b7ff2a', 6),
      xe: sticker('#fff'),
      r: 0.66,
      a: 'l',
      ls: 0.16,
    }) +
    list(['दंड · बैठका · मुद्गल', 'दूध ₹४० · बदाम ₹१०', 'आरसा मोफत'], 624, 38, 168, 27, 36, '#fff'),
];
// what the boards in city/street.mjs are drawn with
const KIT = {
  T,
  S,
  L,
  R,
  C,
  P,
  E,
  rect,
  full,
  two,
  tag,
  strip,
  list,
  chip,
  burst,
  veg,
  nonveg,
  toran,
  corners,
  ticker,
  age,
  nimbu,
  kites,
  tee,
  flower,
  bulbs,
  gecko,
  pagdi,
  times,
  rnd,
  pick,
  litl,
  channel,
  haloed,
  neon,
  neonfill,
  metal,
  sticker,
  outl,
  outblock,
  block,
  flat,
  dark,
  lite,
  mix,
  lum,
};
Object.assign(LOGO, emblems(KIT));
// near-white boards would burn out under the game's sign lamps, so they are painted a step darker
const calm = (c) => {
  const l = /^#/.test(c ?? '') ? lum(c) : 0;
  return l > 0.62
    ? full(
        CW,
        CH,
        `fill="#39424d" opacity="${R(Math.min(0.24, (l - 0.62) * 0.75), 3)}" style="mix-blend-mode:multiply"`,
      )
    : '';
};
const DARK = [27, 98]; // light shop colour, but the board itself is wood or leaves
const CLEAN = [18, 24, 30, 31]; // boards that stay spotless; the rest collect a season of dust
const SHEET = (n, k, cell) =>
  `<div style="position:relative;width:${CW * k * 2}px;height:${CH * k * Math.ceil(n.length / 2)}px;background:#222">${n.map((i, j) => cell(i, (j % 2) * CW * k, (j >> 1) * CH * k, k)).join('')}</div>`;
// The atlas is drawn in bands of a few rows, so that one Chrome screenshot stays small.
async function signs(o = {}) {
  const list = o.area ? await signsOf(o.area) : SIGNS;
  if (B.length < SIGNS.length) B.push(...painters(KIT, STREET));
  if (B.length !== SIGNS.length) throw Error(`${B.length} boards for ${SIGNS.length} signs`);
  const cell = (i, x, y, k = 1) => {
    seed = 1000 + i * 7919;
    const s = list[i],
      own = s !== SIGNS[i], // a board of the area: what was set for the general one in this place does not count
      paint = own ? painters(KIT, [s])[0] : B[i];
    return `<svg viewBox="0 0 ${CW} ${CH}" style="position:absolute;left:${x}px;top:${y}px;width:${CW * k}px;height:${CH * k}px">${paint(s, CW, CH)}${!own && CLEAN.includes(i) ? '' : grime(CW, CH, 'streak', 0.1)}${!own && DARK.includes(i) ? '' : calm(s.bg)}</svg>`;
  };
  if (o.only) {
    const n = String(o.only)
        .split(',')
        .map((q) => {
          const i = /^\d+$/.test(q) ? +q : boardOf(q, list);
          if (!list[i]) throw Error(`there is no board "${q}"`);
          return i;
        }),
      k = +(o.k ?? 1);
    return {
      w: Math.ceil(CW * k * 2),
      h: Math.ceil(CH * k * Math.ceil(n.length / 2)),
      html: DEFS() + SHEET(n, k, cell),
    };
  }
  const [y0, y1] = o.band; // pixels
  return {
    w: 4096,
    h: y1 - y0,
    W: 4096,
    H: 8192,
    bands: 16,
    out: 'public/tex/signs.webp',
    html:
      DEFS() +
      `<div style="position:relative;overflow:hidden;width:4096px;height:${y1 - y0}px;background:#1a1a1a">${list
        .map((_, i) => {
          const y = Math.floor(i / 5) * CH;
          return y + CH < y0 - 1 || y > y1 + 1 ? '' : cell(i, (i % 5) * CW, y - y0);
        })
        .join('')}</div>`,
  };
}

/* ------------------------------------------------------------------ name plates, notices, road boards, hoardings, posters */
const engrave = (c, hi = '#fff') => [
  [0, 1.6, `fill="${hi}" opacity=".7"`],
  [0, -1, 'fill="#000" opacity=".55"'],
  [0, 0, `fill="${c}"`],
];
const plaster = (w, h, c) =>
  full(w, h, `fill="${c}"`) +
  full(w, h, 'filter="url(#blot)" opacity=".25"') +
  full(w, h, 'filter="url(#grain)" opacity=".18"') +
  full(w, h, 'filter="url(#streak)" opacity=".35"');
const man = (x, y, s, c, arms = 'M-9 2L-22 16M9 2L22-14') =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}" stroke="${c}" stroke-width="2.6" stroke-linecap="round"><circle cy="-16" r="6"/><path d="M-11-6H11L0 9zM-10 24H10L0 9z"/><path d="${arms}M-7 24L-14 40M7 24L12 40" fill="none"/></g>`; // warli figure
const HOUSE = [
  (t, w, h) =>
    S.marble(w, h) +
    rect(9, 9, w - 18, h - 18, 'fill="none" stroke="#b08a3a" stroke-width="3"') +
    T(t, [96, 24, w - 192, 58], {
      f: 'tiro',
      fx: [
        [0, 1.5, 'fill="#fff"'],
        [0, 0, 'fill="#1a1a1a" stroke="#1a1a1a" stroke-width="1.4"'],
      ],
    }) +
    tag('सौ. व श्री. वि. ना. देशपांडे · १९७४', 120, 96, w - 240, 18, '#333333', 'tiro') +
    screws(w, h, 18),
  (t, w, h) =>
    full(w, h, 'fill="url(#brass)"') +
    full(w, h, 'filter="url(#brush)" opacity=".35"') +
    rect(10, 10, w - 20, h - 20, 'rx="6" fill="none" stroke="#5a3a08" stroke-width="2.5"') +
    T(t, [60, 24, w - 120, 70], { f: 'yatra', fx: engrave('#3a2204', '#fff3c0') }) +
    tag('॥ श्री ॥', w / 2 - 40, 102, 80, 14, '#3a2204', 'tiro') +
    screws(w, h, 20) +
    edge(w, h, 0.4),
  (t, w, h) =>
    S.wood(w, h, '#6b3a1a', { planks: 1, wash: 0 }) +
    corners(w, h, 0.75, '#e0a85a', 14) +
    T(t, [90, 26, w - 180, 76], {
      f: 'vesper',
      fx: [
        [0, 4, 'fill="#1a0a02"'],
        [0, 2, 'fill="#1a0a02"'],
        [0, 0, 'fill="#f0c98a"'],
      ],
    }),
  (t, w, h) =>
    S.granite(w, h, '#141518') +
    T(t, [40, 26, w - 80, 58], { f: 'nsd8', fx: metal('gold', 3) }) +
    tag('पार्किंग फक्त सभासदांसाठी. पाहुण्यांनी चालत यावे.', 60, 96, w - 120, 18, '#d9c690', 'mukta6'),
  (t, w, h) =>
    full(w, h, 'fill="#e9eef2"') +
    times(4, (i) => rect(i * 128 + 1, 1, 126, 126, 'fill="#f6f8f8" stroke="#b9c4cc" stroke-width="2"')) +
    `<g transform="translate(64 64)">${petal(8, 44, 14, '#1b55a8', '#fff')}${C(0, 0, 9, 'fill="#ffd21a"')}</g><g transform="translate(${w - 64} 64)">${petal(8, 44, 14, '#1b55a8', '#fff')}${C(0, 0, 9, 'fill="#ffd21a"')}</g>` +
    T(t, [134, 28, w - 268, 72], { f: 'yatra', fx: flat('#143f86') }) +
    edge(w, h, 0.15),
  (t, w, h) => plaster(w, h, '#c9a27a') + T(t, [40, 24, w - 80, 78], { f: 'baloo8', fx: metal('steel', 5, '#3a4046') }),
  (t, w, h) =>
    S.enamel(w, h, '#12489c', { line: '#fff', line2: '#8fb4ea' }) +
    T(t, [32, 24, w - 64, 42], { f: 'mukta8', c: '#fff' }) +
    tag('(मर्यादित) · नोंदणी क्र. पी.एन.ए. ४२०/१९७९', 60, 73, w - 120, 17, '#ffe08a', 'mukta6') +
    tag('फेरीवाले, सेल्समन व नातेवाईक यांना प्रवेश नाही', 40, 95, w - 80, 18, '#ffffff', 'mukta6') +
    age(w, h, 0.7, 1),
  (t, w, h) =>
    S.wood(w, h, '#8a5a34', { planks: 2, wash: 0 }) +
    `<g transform="translate(70 66) rotate(-28)">${rect(-54, -5, 108, 10, 'rx="5" fill="#e8b63c" stroke="#5a3a08" stroke-width="1.5"')}${[-26, -12, 2, 16, 30].map((x) => C(x, 0, 2.2, 'fill="#3a2204"')).join('')}</g><g transform="translate(${w - 62} 64) rotate(24)"><path d="M0 52Q4 0 0-20" stroke="#2f7a3a" stroke-width="3" fill="none"/><ellipse cy="-22" rx="17" ry="28" fill="#2f8a4a"/><ellipse cy="-26" rx="11" ry="16" fill="#d9a62c"/><ellipse cy="-26" rx="8" ry="11" fill="#1b9ad6"/><ellipse cy="-24" rx="4.500" ry="6" fill="#1a2a7a"/></g>` +
    T(t, [128, 26, w - 256, 78], { f: 'amita', fx: block('#fff0cf', '#2a1204', 3) }),
  (t, w, h) =>
    S.acp(w, h, '#23262b', { seams: 1, wash: 3, wo: 0.4 }) +
    T(t, [60, 22, w - 120, 84], { f: 'gotu', fx: haloed('#fff', '#ffd9a0', 2) }),
  (t, w, h) =>
    S.marble(w, h, '#d9d2c0') +
    T(t, [70, 24, w - 140, 66], { f: 'rozha', fx: engrave('#3a2a1a') }) +
    tag('कै. माईंच्या स्मरणार्थ · १९५२', 130, 98, w - 260, 17, '#4a3a28', 'tiro') +
    age(w, h, 1.2, 0),
  (t, w, h) =>
    full(w, h, 'fill="#f4efe0"') +
    full(w, h, 'filter="url(#blot)" opacity=".12"') +
    rect(7, 7, w - 14, h - 14, 'fill="none" stroke="#2f7a3a" stroke-width="5" rx="8"') +
    [
      [60, 40],
      [104, 86],
      [46, 92],
      [w - 60, 40],
      [w - 104, 88],
      [w - 44, 92],
    ]
      .map(
        ([x, y]) =>
          `<g transform="translate(${x} ${y})">${petal(6, 22, 8, '#fff', '#c9c2b0')}${C(0, 0, 5, 'fill="#ff7a14"')}</g>`,
      )
      .join('') +
    T(t, [138, 26, w - 276, 78], { f: 'kalam', fx: flat('#b5410f') }) +
    edge(w, h, 0.15),
  (t, w, h) =>
    plaster(w, h, '#8a4a2c') +
    [40, 84, 128].map((x, i) => man(x, 62, 0.9, '#fff6e4', i % 2 ? undefined : 'M-9 2L-22-14M9 2L22 16')).join('') +
    [w - 40, w - 84, w - 128]
      .map((x, i) => man(x, 62, 0.9, '#fff6e4', i % 2 ? undefined : 'M-9 2L-22-14M9 2L22 16'))
      .join('') +
    T(t, [160, 30, w - 320, 72], { f: 'jaini', fx: flat('#fff6e4') }) +
    times(26, (i) => P(`M${i * 20} 128l10-12 10 12`, 'fill="none" stroke="#fff6e4" stroke-width="2"')),
];
const PATI = [
  // background, ink, second ink, font, extra line, surface
  ['#0d3f9a', '#ffffff', '#ffe14d', 'baloo8', '— हुकुमावरून', 'tin'],
  ['#ffd21a', '#111111', '#c8102e', 'kalam', '(दोनदा वाजवल्यास उघडणार नाही.)', 'tin'],
  ['#0e0e10', '#ffe14d', '#ffffff', 'yatra', 'वामकुक्षी चालू आहे. — जोशी', 'wood'],
  ['#f6f3ea', '#c8102e', '#111111', 'mukta8', 'पंप शेजारी मिळेल. (₹५०)', 'tin'],
  ['#1f6b34', '#ffffff', '#ffe14d', 'tillana', 'देवासाठी विकत घ्यावीत.', 'wood'],
  ['#ffffff', '#111111', '#c8102e', 'baloo8', 'कुत्रा चावतो. मालक बोलतो.', 'tin'],
  ['#101a3a', '#ffe14d', '#ffffff', 'ranga', 'वाद घालू नये. वेळ आहे, इच्छा नाही.', 'wood'],
  ['#ffe14d', '#b00f16', '#111111', 'mukta8', '— पुणेरी पाटी मंडळ', 'tin'],
];
const patya = ([a, b], i, w, h) => {
  const [bg, c1, c2, f, x, kind] = PATI[i],
    hand = (c, d = 2) => [
      [d, d, 'fill="#000" opacity=".28"'],
      [0, 0, `fill="${c}" filter="url(#rough)"`],
    ];
  return (
    (kind === 'wood'
      ? S.wood(w, h, '#7a4a24', { planks: 1, wash: 0 }) +
        rect(14, 14, w - 28, h - 28, `fill="${bg}"`) +
        `<g transform="translate(14 14)">${rect(0, 0, w - 28, h - 28, 'filter="url(#brush)" opacity=".12"')}</g>`
      : S.enamel(w, h, bg, { line: c1 })) +
    T(a, [38, 40, w - 76, 66], { f, fx: hand(c1) }) +
    T(b, [38, 118, w - 76, 58], { f, fx: hand(c2) }) +
    tag(x, 60, 192, w - 120, 24, c1, 'kalam') +
    screws(w, h, 9) +
    age(w, h, 0.8, kind === 'tin' ? 1.1 : 0)
  );
};
const seal = (x, y, r, c, bg) =>
  C(x, y, r, `fill="${bg}" stroke="${c}" stroke-width="2.4"`) +
  C(x, y, r * 0.8, `fill="none" stroke="${c}" stroke-width="1"`) +
  P(
    `M${x - r * 0.5} ${y + r * 0.32}V${y - r * 0.1}Q${x} ${y - r * 0.78} ${x + r * 0.5} ${y - r * 0.1}V${y + r * 0.32}M${x - r * 0.2} ${y + r * 0.32}V${y}Q${x} ${y - r * 0.3} ${x + r * 0.2} ${y}V${y + r * 0.32}`,
    `fill="none" stroke="${c}" stroke-width="2.4"`,
  ) +
  P(
    `M${x - r * 0.62} ${y + r * 0.48}q${r * 0.2}-${r * 0.16} ${r * 0.41} 0t${r * 0.41} 0 ${r * 0.41} 0`,
    `fill="none" stroke="${c}" stroke-width="2.2"`,
  ); // an arch over two rivers, not the civic arms
const roadSpot = (n) =>
  n < 15
    ? [2048 + (n % 5) * 384, 1024 + Math.floor(n / 5) * 124]
    : n < 33
      ? [((n - 15) % 6) * 384, 1664 + Math.floor((n - 15) / 6) * 124]
      : [((n - 33) % 10) * 384, 2048 + Math.floor((n - 33) / 10) * 124]; // below the general sheet, only for areas
// how high a sheet with n road boards is: whole strips of 256, because the game loads it in such pieces (src/render/pack.js)
const roadsHigh = (n) => 2048 + Math.ceil(Math.max(0, n - 33) / 20) * 256;
const roadBoard = ([mr, en], i, w, h) => {
  const bg = i % 5 === 3 ? '#0a6a3c' : i % 7 === 5 ? '#0b3f7c' : '#0c4aa6';
  return (
    full(w, h, `fill="${bg}"`) +
    full(w, h, 'filter="url(#blot)" opacity=".16"') +
    rect(5, 5, w - 10, h - 10, 'rx="7" fill="none" stroke="#fff" stroke-width="3"') +
    seal(35, 44, 21, '#fff', bg) +
    tag('पुणे', 18, 76, 34, 18, '#ffe14d', 'mukta8') +
    rect(66, 16, 1.6, h - 32, 'fill="#fff" opacity=".6"') +
    T(mr, [78, 15, w - 96, 50], { f: 'mukta8', c: '#fff' }) +
    T(en, [78, 74, w - 96, 26], { f: 'mukta6', c: '#fff', max: 32 }) +
    screws(w, h, 11) +
    age(w, h, 0.55, i % 3 ? 0.5 : 1)
  );
};

const uncle = (x, y, s) => {
  const [d, u] = radial([['#e2ab7c'], ['#c98a58', 0.6], ['#8f5a34', 1]], 0.42, 0.35, 0.75),
    [d2, u2] = grad(['#5a6a86', '#1a2030', '#0a0d16']);
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">${d}${d2}` +
    P(
      'M-150 330C-150 210-90 176-40 160H40C90 176 150 210 150 330z',
      'fill="#fbfaf4" stroke="#cfc9b8" stroke-width="2"',
    ) +
    P('M-38 158L0 214 38 158 22 330H-22z', 'fill="#f1ede0"') +
    P('M-40 160L-52 196 0 222 52 196 40 160 0 214z', 'fill="#fff" stroke="#cfc9b8" stroke-width="2"') +
    P('M-54 176Q0 288 54 176', 'fill="none" stroke="url(#gold)" stroke-width="7" stroke-dasharray="9 2.500"') +
    P('M-34 118H34V170Q0 206-34 170z', 'fill="#b87848"') +
    E(-80, 38, 13, 24, 'fill="#c08050"') +
    E(80, 38, 13, 24, 'fill="#c08050"') +
    P('M-78 20C-84-60-40-88 0-88S84-60 78 20C78 90 44 142 0 142S-78 90-78 20z', `fill="${u}"`) +
    P(
      'M-82 24C-92-70-44-112 6-110 60-110 92-68 82 24 76-6 72-30 56-46 20-34-26-40-50-58-66-34-74-8-82 24z',
      'fill="#16130f"',
    ) +
    P(
      'M-50-58C-30-86 10-98 50-88M-66-30C-60-60-50-76-30-90',
      'fill="none" stroke="#4a4238" stroke-width="3" opacity=".8"',
    ) +
    P('M0-58L-4-28H4z', 'fill="#d3150f"') +
    P('M-72 14H72', 'stroke="#c9a84a" stroke-width="5"') +
    P(
      'M-66 8H-8C-6 44-20 62-38 62S-70 46-66 8zM66 8H8C6 44 20 62 38 62S70 46 66 8z',
      `fill="${u2}" stroke="#d9b85a" stroke-width="4"`,
    ) +
    P('M-56 16L-34 14-50 42zM18 16L40 14 24 42z', 'fill="#fff" opacity=".35"') +
    P('M0 34C-10 62-14 72 0 76 14 72 10 62 0 34z', 'fill="#b06c3e"') +
    P('M-52 84C-40 72-12 76 0 82 12 76 40 72 52 84 40 100 14 98 0 92-14 98-40 100-52 84z', 'fill="#17120d"') +
    P('M-34 100Q0 112 34 100 26 126 0 126T-34 100z', 'fill="#fff" stroke="#7a2a1a" stroke-width="3"') +
    P('M-60 92q-8 10-4 20M60 92q8 10 4 20', 'fill="none" stroke="#8f5a34" stroke-width="3"') +
    '</g>'
  );
};
const smallFace = (x, y, r, k) => {
  const skin = ['#d9a070', '#b87848', '#c98a58', '#e0ac7c', '#a5683c'][k % 5];
  return (
    C(x, y, r, `fill="${['#ffe14d', '#8fe0ff', '#ffb0d0', '#b9f08a'][k % 4]}" stroke="#fff" stroke-width="3"`) +
    P(
      `M${x - r * 0.75} ${y + r * 0.66}Q${x} ${y + r * 0.1} ${x + r * 0.75} ${y + r * 0.66}Q${x} ${y + r * 1.25} ${x - r * 0.75} ${y + r * 0.66}z`,
      'fill="#fff"',
    ) +
    E(x, y - r * 0.05, r * 0.42, r * 0.52, `fill="${skin}"`) +
    P(
      `M${x - r * 0.46} ${y - r * 0.08}C${x - r * 0.5} ${y - r * 0.8} ${x + r * 0.5} ${y - r * 0.8} ${x + r * 0.46} ${y - r * 0.08}Q${x} ${y - r * 0.5} ${x - r * 0.46} ${y - r * 0.08}z`,
      'fill="#15110d"',
    ) +
    (k % 2
      ? P(
          `M${x - r * 0.24} ${y + r * 0.16}q${r * 0.24}-${r * 0.12} ${r * 0.48} 0`,
          `stroke="#15110d" stroke-width="${r * 0.11}" fill="none"`,
        )
      : '') +
    (k % 3
      ? C(x - r * 0.16, y - r * 0.06, r * 0.05, 'fill="#111"') + C(x + r * 0.16, y - r * 0.06, r * 0.05, 'fill="#111"')
      : rect(x - r * 0.34, y - r * 0.14, r * 0.28, r * 0.18, 'fill="#111"') +
        rect(x + r * 0.06, y - r * 0.14, r * 0.28, r * 0.18, 'fill="#111"'))
  );
};
const ganesh = (x, y, s) => {
  const g = 'url(#gold)',
    k = 'stroke="#6b3a06" stroke-width="3" stroke-linejoin="round"',
    [d, u] = grad(['#ffcf8a', '#f0964a', '#c05a1c'], 70);
  return (
    `<g transform="translate(${x} ${y}) scale(${s})">${d}` +
    C(0, -10, 168, 'fill="#ffe14d" opacity=".32" filter="url(#b14)"') +
    times(
      28,
      (i) =>
        `<path transform="rotate(${(i * 360) / 28}) translate(0 -150)" d="M-9 0L0-30 9 0z" fill="${i % 2 ? '#ffd968' : '#ff8a1c'}"/>`,
    ) +
    C(0, 0, 146, `fill="#8a0f1c" stroke="${g}" stroke-width="8"`) +
    P(
      'M-52-30C-130-70-150 20-106 58-84 76-60 60-48 40zM52-30C130-70 150 20 106 58 84 76 60 60 48 40z',
      `fill="${u}" ${k}`,
    ) +
    P(
      'M-62-14C-112-34-122 20-94 42-80 50-66 40-60 28zM62-14C112-34 122 20 94 42 80 50 66 40 60 28z',
      'fill="#ff9c8a" opacity=".75"',
    ) +
    P(
      'M-62 4C-66-52-36-74 0-74S66-52 62 4C60 36 40 52 26 60 26 92 10 118-20 124-44 128-60 112-52 96-46 86-32 90-34 102-20 104-10 88-14 62-36 52-60 36-62 4z',
      `fill="${u}" ${k}`,
    ) +
    P('M-6 72q14 4 28-2M-8 86q12 6 26 0M-14 100q10 8 22 4', 'fill="none" stroke="#a5501a" stroke-width="3"') +
    P('M34 50C52 54 62 66 64 82 50 78 38 70 28 62z', `fill="#fffdf2" ${k}`) +
    P('M-34 50c-8 2-14 6-18 12 8 2 16 0 22-6z', `fill="#fffdf2" ${k}`) +
    P(
      'M-42-4C-34-16-20-16-12-4-20 4-34 4-42-4zM42-4C34-16 20-16 12-4 20 4 34 4 42-4z',
      'fill="#fff" stroke="#3a1a04" stroke-width="3"',
    ) +
    C(-26, -5, 5.5, 'fill="#1a0a02"') +
    C(26, -5, 5.5, 'fill="#1a0a02"') +
    P(
      'M-46-20Q-28-32-10-20M46-20Q28-32 10-20',
      'fill="none" stroke="#3a1a04" stroke-width="4" stroke-linecap="round"',
    ) +
    P('M-18-52Q0-30 18-52M-14-60Q0-42 14-60', 'fill="none" stroke="#fff" stroke-width="4"') +
    E(0, -30, 5, 11, 'fill="#d3150f"') +
    P(
      'M-66-58C-40-84 40-84 66-58L56-86C46-92 44-100 40-112 24-116 18-130 0-150-18-130-24-116-40-112-44-100-46-92-56-86z',
      `fill="${g}" ${k}`,
    ) +
    C(0, -98, 11, 'fill="#d3150f" stroke="#fff3c0" stroke-width="3"') +
    C(-32, -84, 6, 'fill="#1b9a6a" stroke="#fff3c0" stroke-width="2"') +
    C(32, -84, 6, 'fill="#1b9a6a" stroke="#fff3c0" stroke-width="2"') +
    C(0, -154, 7, `fill="${g}"`) +
    '</g>'
  );
};
const mangoBig = (x, y, s, r = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" filter="url(#shd)"><g transform="translate(-50 -50)">${LOGO.mango()}</g></g>`;
const tower = (x, y, w, h, c, n, m2) =>
  rect(x, y, w, h, `fill="${c}"`) +
  rect(x + w * 0.82, y, w * 0.18, h, 'fill="#000" opacity=".22"') +
  times(n * m2, (i) => {
    const cw = (w * 0.82) / m2,
      ch = h / n,
      cx = x + (i % m2) * cw,
      cy = y + Math.floor(i / m2) * ch;
    return (
      rect(cx + cw * 0.18, cy + ch * 0.2, cw * 0.64, ch * 0.5, `fill="${rnd() < 0.55 ? '#ffe9a8' : '#4a7fa8'}"`) +
      rect(cx + cw * 0.1, cy + ch * 0.72, cw * 0.8, ch * 0.12, 'fill="#fff" opacity=".8"')
    );
  }) +
  rect(x - 4, y - 10, w + 8, 12, `fill="${dark(c, 0.3)}"`);
const HOARD = [
  (w, h) => {
    const [d, u] = grad(['#ffffff', '#f3efe6', '#ffe9bd']);
    return (
      d +
      full(w, h, `fill="${u}"`) +
      E(700, 452, 330, 34, 'fill="#c9a86a" opacity=".45" filter="url(#b14)"') +
      mangoBig(560, 330, 2.3, -12) +
      mangoBig(880, 330, 2.2, 14) +
      mangoBig(722, 282, 3.1, 2) +
      T('हापूस १७ प्रो', [48, 48, 440, 104], { f: 'hind7', c: '#1d1d1f', a: 'l' }) +
      T('आतापर्यंतचा सर्वात गोड हापूस.', [48, 172, 400, 38], { f: 'mukta6', c: '#55575c', a: 'l' }) +
      T('₹१,४९९', [48, 262, 260, 72], { f: 'mukta8', c: '#e07a00', a: 'l' }) +
      tag('डझनापासून. पेटी वेगळी, कोय मोफत.', 48, 350, 360, 32, '#1d1d1f', 'mukta6', 'l') +
      L('mango', 44, 414, 66) +
      T('हापूस स्टोअर', [122, 422, 240, 46], { f: 'hind7', c: '#1d1d1f', a: 'l' }) +
      tag('एफसी रोड · फक्त मे महिन्यात उघडे', 122, 476, 300, 22, '#777777', 'mukta6', 'l') +
      tag('* बिल पाहून दात आंबल्यास जबाबदार नाही.', 620, 482, 380, 18, '#8a7a5a', 'mukta6', 'r')
    );
  },
  (w, h) => {
    let c = full(w, h, 'fill="#4a0510"');
    for (let i = 0; i < 32; i++)
      c +=
        rect(i * 32, 0, 16, h, `fill="${i % 2 ? '#7a0c1c' : '#93142a'}"`) +
        rect(i * 32 + 16, 0, 5, h, 'fill="#2a0208" opacity=".6"');
    const [d, u] = radial(
      [
        ['#fff3c0', 0, 0.55],
        ['#ffd98a', 0.5, 0.18],
        ['#ffd98a', 1, 0],
      ],
      0.5,
      0.5,
      0.5,
    );
    const mask = (x, y, s, r, sad, k) =>
      `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" filter="url(#shd)"><path d="M-60-60Q0-40 60-60C66 20 40 80 0 84-40 80-66 20-60-60z" fill="${k}" stroke="#3a1a04" stroke-width="3"/>${sad ? '<path d="M-40-14q16-16 32 0M8-14q16-16 32 0" fill="none" stroke="#1a0a02" stroke-width="8" stroke-linecap="round"/><path d="M-26 50q26-30 52 0" fill="none" stroke="#1a0a02" stroke-width="9" stroke-linecap="round"/>' : '<path d="M-42-8q16-22 34 0zM8-8q16-22 34 0z" fill="#1a0a02"/><path d="M-32 24Q0 66 32 24 0 40-32 24z" fill="#1a0a02"/>'}</g>`;
    return (
      c +
      d +
      E(512, 230, 480, 250, `fill="${u}"`) +
      rect(0, 0, w, 20, 'fill="url(#gold)"') +
      tag('रंगपेठ थिएटर्स सादर करीत आहे', 280, 34, 464, 32, '#ffe9b0', 'tiro') +
      T('पुन्हा एकदा', [200, 78, 620, 72], { f: 'amita', fx: outl('#fff', '#2a0208', 10) }) +
      T('सही रे!', [220, 160, 584, 172], { f: 'ranga', fx: outblock('#ffd21a', '#2a0208', 14, '#c8102e', 8) }) +
      mask(112, 226, 1.25, -12, 0, '#ffd98a') +
      mask(914, 226, 1.25, 12, 1, '#e9eef2') +
      tag('दोन अंकी धमाल विनोदी नाटक · प्रयोग क्र. ३,७४२', 200, 346, 624, 34, '#fff', 'mukta8') +
      rect(0, 396, w, 116, 'fill="#14020a" opacity=".92"') +
      tag('नाट्यगृह, जंगली महाराज रस्ता · शनि. रात्री ९.३० · रवि. दु. १२.३०', 40, 408, 944, 36, '#ffd21a', 'mukta8') +
      tag('मोबाईल वाजल्यास नाटक थांबेल. सगळे तुमच्याकडे बघतील.', 140, 458, 744, 32, '#fff', 'mukta6')
    );
  },
  (w, h) =>
    S.flex(w, h, '#7a0a4a', '#ff8a1c', { rays: 0.14, rx: 0.22, c3: '#c8102e' }) +
    toran(w, 8, 17, 30) +
    ganesh(232, 288, 1.16) +
    T('गणपती बाप्पा मोरया!', [440, 82, 560, 104], { f: 'jaini', fx: outblock('#ffe14d', '#4a0510', 10, '#4a0510', 5) }) +
    T('अखिल कट्टा मित्र मंडळ', [440, 208, 560, 66], { f: 'baloo8', fx: outl('#fff', '#4a0510', 8) }) +
    rect(456, 288, 528, 52, 'rx="26" fill="#ffe14d"') +
    tag('वर्ष ७५ वे · सार्वजनिक गणेशोत्सव', 476, 297, 488, 34, '#8a0f1c', 'mukta8') +
    tag('देखावा: “पुण्यात पार्किंग मिळाले!” (काल्पनिक)', 446, 356, 548, 36, '#fff', 'mukta8') +
    tag('डीजे नाही. ढोल-ताशा आहे. खिडक्या सांभाळा.', 446, 404, 548, 30, '#ffe9b0', 'mukta6') +
    tag('वर्गणी दिलेल्यांचे आभार. न दिलेल्यांची यादी मंडपात.', 446, 450, 548, 28, '#ffe9b0', 'mukta6') +
    S.flexover(w, h),
  (w, h) =>
    S.flex(w, h, '#2a1a8a', '#e5127f', { rays: 0.16, rx: 0.2, ry: 0.55, c3: '#ff8a1c' }) +
    times(
      44,
      () =>
        `<g transform="translate(${R(rnd(w))} ${R(rnd(h * 0.8))}) rotate(${R(rnd(180))})">${rect(0, 0, 14, 6, `fill="${pick(['#ffe14d', '#fff', '#46f0ff', '#7dff9a', '#ff7cb8'])}"`)}</g>`,
    ) +
    C(208, 250, 196, 'fill="#ffe14d"') +
    C(208, 250, 184, 'fill="#3a2ac0"') +
    `<clipPath id="unc"><path d="M12 0H404V250A196 196 0 0 1 12 250z"/></clipPath><g clip-path="url(#unc)">${uncle(208, 184, 1.14)}</g>` +
    T('वाढदिवसाच्या', [430, 26, 560, 86], { f: 'mukta8', fx: outblock('#fff', '#1a0a5a', 10, '#1a0a5a', 5) }) +
    T('हार्दिक शुभेच्छा!', [430, 122, 560, 100], { f: 'mukta8', fx: outblock('#ffe14d', '#1a0a5a', 11, '#1a0a5a', 6) }) +
    rect(424, 238, 576, 66, 'fill="#c8102e" stroke="#ffe14d" stroke-width="4"') +
    T('मा. बंडूशेठ पुणेकर', [444, 246, 536, 50], { f: 'mukta8', c: '#fff' }) +
    tag('युवा नेतृत्व (वय ५४) · कोणत्याही पदावर नसलेले', 430, 316, 566, 34, '#fff', 'mukta8') +
    tag('शुभेच्छुक: बंडूशेठ मित्र परिवार, कट्टा शाखा', 430, 360, 566, 30, '#ffe14d', 'mukta8') +
    times(8, (i) => smallFace(462 + i * 72, 448, 33, i)) +
    rect(40, 446, 336, 52, 'fill="#ffe14d"') +
    tag('आपला माणूस. आपला फ्लेक्स.', 52, 454, 312, 36, '#2a1a8a', 'mukta8') +
    S.flexover(w, h),
  (w, h) => {
    let s =
      full(w, h, 'fill="#3a0716"') +
      full(w, h, 'filter="url(#blotl)" opacity=".10"') +
      rect(18, 18, w - 36, h - 36, 'fill="none" stroke="url(#gold)" stroke-width="5"') +
      rect(30, 30, w - 60, h - 60, 'fill="none" stroke="url(#gold)" stroke-width="1.500"') +
      P(
        'M90 482C110 330 176 300 210 210 220 170 214 120 212 88H308C306 120 300 170 310 210 344 300 410 330 430 482z',
        'fill="#14020a"',
      ) +
      P('M212 88H308C306 120 300 170 310 210', 'fill="none" stroke="#5a2a3a" stroke-width="3"');
    const str = (r, n, z, off, c) => {
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (0.12 + (0.76 * i) / n),
          x = 260 + Math.cos(a) * r * 0.82,
          y = 190 + Math.sin(a) * r + off;
        s += C(x, y, z, `fill="${c ?? 'url(#gold)'}" stroke="#6b430a" stroke-width="1"`);
      }
    };
    str(82, 24, 6, 0);
    str(112, 26, 5, 4, '#fdfaf0');
    str(146, 26, 8.5, 8);
    str(190, 34, 7, 12);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.18 + (0.64 * i) / 10),
        x = 260 + Math.cos(a) * 172,
        y = 226 + Math.sin(a) * 212;
      s += `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(90 - (a * 180) / Math.PI)})"><path d="M0-16C14-8 14 12 0 24-14 12-14-8 0-16z" fill="url(#gold)" stroke="#6b430a"/><circle cy="4" r="5" fill="${i % 2 ? '#c8102e' : '#0d8c63'}"/></g>`;
    }
    s += `<g transform="translate(260 372)"><circle r="34" fill="url(#gold)" stroke="#6b430a" stroke-width="2"/>${petal(8, 30, 9, '#ffe9a8', '#8a5a10')}<circle r="10" fill="#c8102e" stroke="#fff3c0" stroke-width="2"/></g>`;
    return (
      s +
      L('gem', 676, 44, 84) +
      T('सुवर्णकार सराफ आणि मंडळी', [470, 138, 500, 76], { f: 'nsd8', fx: metal('gold', 4) }) +
      tag('लग्नसराई महोत्सव', 520, 232, 400, 52, '#ffe9c4', 'amita') +
      rect(560, 300, 320, 2, 'fill="#e8b63c"') +
      tag('आजचा भाव: बसून ऐका.', 500, 318, 440, 44, '#fff', 'mukta8') +
      tag('घडणावळीत ०% सूट · जुने सोने, नवे वाद', 500, 380, 440, 32, '#ffd98a', 'mukta6') +
      tag('लक्ष्मी रोडइतकीच गर्दी, आता जंगली महाराज रोडवर', 500, 428, 440, 28, '#ffd98a', 'mukta6')
    );
  },
  (w, h) => {
    const [d, u] = grad(['#123a7a', '#4a7fc4', '#ffc98a']);
    return (
      d +
      full(w, h, `fill="${u}"`) +
      P('M0 372L120 286 190 330 300 236 420 330 520 280 640 352 1024 300V512H0z', 'fill="#3a5a7a" opacity=".8"') +
      P('M0 410Q300 356 620 400T1024 384V512H0z', 'fill="#2f7a3a"') +
      tower(600, 96, 118, 330, '#e9ddc8', 14, 4) +
      tower(740, 40, 128, 386, '#d9c4a4', 16, 4) +
      tower(890, 130, 112, 296, '#e9ddc8', 12, 4) +
      times(9, (i) => C(590 + i * 52, 430, 24, `fill="${i % 2 ? '#2a6a2a' : '#3f8a35'}"`)) +
      rect(0, 0, 560, h, 'fill="#0a1f48" opacity=".82"') +
      tag('सह्याद्री व्ह्यू हाइट्स', 36, 34, 488, 60, '#ffd98a', 'nsd8', 'l') +
      T('हिंजवडीपासून फक्त', [36, 116, 488, 58], { f: 'mukta8', c: '#fff', a: 'l' }) +
      T('१० मिनिटे*', [36, 186, 488, 106], { f: 'mukta8', fx: block('#ffe14d', '#c8102e', 5), a: 'l' }) +
      rect(36, 312, 440, 54, 'fill="#c8102e"') +
      tag('१, २ आणि “२.५” BHK · ₹९९ लाख पासून**', 48, 320, 416, 38, '#fff', 'mukta8') +
      tag('पार्किंग वेगळे. पाणी वेगळे. हवा मोफत.', 36, 386, 488, 32, '#cfe0ff', 'mukta6', 'l') +
      tag('*रात्री ३ वाजता', 36, 438, 130, 20, '#ffffff', 'mukta6', 'l') +
      tag('**पर्यंत नाही, पासून. चित्र काल्पनिक आहे. टेकडी सध्या तरी खरी आहे.', 36, 470, 488, 18, '#aab9d8', 'mukta6', 'l')
    );
  },
];
const paper = (w, h, c) =>
  full(w, h, `fill="${c}"`) +
  full(w, h, 'filter="url(#blot)" opacity=".14"') +
  full(w, h, 'filter="url(#dust)" opacity=".12"');
const tear = (w, h, t) =>
  times(
    8,
    (i) =>
      rect(
        (i * w) / 8,
        h - 74,
        w / 8,
        74,
        `fill="#fff" stroke="#999" stroke-width="1" ${i === 2 || i === 5 ? 'opacity="0"' : ''}`,
      ) +
      (i === 2 || i === 5
        ? rect((i * w) / 8, h - 74, w / 8, 76, 'fill="#6a5f50"')
        : `<text transform="translate(${R(((i + 0.5) * w) / 8 + 4)} ${h - 6}) rotate(-90)" font-family="mukta6" font-size="13" fill="#222">${t}</text>`),
  );
const POST = [
  (w, h) =>
    paper(w, h, '#ffe14d') +
    rect(0, 0, w, 76, 'fill="#c8102e"') +
    T('गणित!', [16, 10, w - 32, 56], { f: 'mukta8', c: '#fff' }) +
    T('कुलकर्णी सरांचे', [16, 88, w - 32, 34], { f: 'mukta8', c: '#111' }) +
    T('क्लासेस', [16, 128, w - 32, 54], { f: 'baloo8', c: '#0d3f9a' }) +
    tag('८वी ते १२वी · CBSE · SSC', 20, 194, w - 40, 22, '#111', 'mukta8') +
    C(w / 2, 272, 46, 'fill="#c8102e"') +
    T('९८%', [w / 2 - 36, 244, 72, 34], { f: 'mukta8', c: '#fff' }) +
    tag('(एका मुलाला)', w / 2 - 36, 284, 72, 14, '#fff', 'mukta6') +
    tag('पालकांनी बाहेर थांबावे.', 20, 334, w - 40, 24, '#c8102e', 'mukta8'),
  (w, h) =>
    paper(w, h, '#fffaf0') +
    T('घरगुती डबा', [14, 18, w - 28, 56], { f: 'baloo8', c: '#b5320b' }) +
    [0, 1, 2]
      .map((i) => rect(78, 92 + i * 34, 100, 32, 'rx="6" fill="url(#steel)" stroke="#555" stroke-width="1.500"'))
      .join('') +
    P('M70 100V196M186 100V196M70 100Q128 62 186 100', 'fill="none" stroke="#666" stroke-width="5"') +
    tag('४ पोळ्या (मोजून) · भाजी · आमटी · भात', 14, 206, w - 28, 22, '#111', 'mukta8') +
    tag('घरच्यासारखे. म्हणजे कुरकुर नको.', 14, 236, w - 28, 22, '#0f6b34', 'mukta8') +
    tag('महिना ₹२,८००', 40, 266, w - 80, 34, '#b5320b', 'mukta8') +
    tear(w, h, 'डबा: काकू'),
  (w, h) =>
    paper(w, h, '#f4f7ff') +
    T('रूम भाड्याने', [14, 18, w - 28, 46], { f: 'mukta8', c: '#0d3f9a' }) +
    T('देणे आहे', [40, 68, w - 80, 34], { f: 'mukta8', c: '#0d3f9a' }) +
    rect(14, 116, w - 28, 50, 'fill="#e5097f"') +
    T('फक्त मुलींसाठी', [24, 124, w - 48, 34], { f: 'mukta8', c: '#fff' }) +
    list(
      ['रात्री ९ ला गेट बंद', 'नॉनव्हेज चालणार नाही', 'पाहुणे चालणार नाहीत', 'पंखा जपून वापरावा'],
      20,
      180,
      w - 40,
      22,
      30,
      '#222222',
      'kalam',
    ) +
    tear(w, h, 'जोशी काकू'),
  (w, h) =>
    paper(w, h, '#ffffff') +
    rect(0, 0, w, 58, 'fill="#111"') +
    T('हरवले आहे', [20, 10, w - 40, 38], { f: 'mukta8', c: '#ffe14d' }) +
    rect(34, 70, w - 68, 142, 'fill="#cfd9cf"') +
    `<g transform="translate(128 150)"><path d="M-46 60C-56 10-40-14-34-26L-40-62-16-44Q0-50 16-44L40-62 34-26C40-14 56 10 46 60z" fill="#e8a04a" stroke="#6b3a10" stroke-width="2.500"/><path d="M-20-44l4 14M0-47v16M20-44l-4 14M-44 14l16 4M-46 32l16 2M44 14l-16 4M46 32l-16 2" stroke="#a5601c" stroke-width="5" stroke-linecap="round"/><ellipse cx="-15" cy="-14" rx="8" ry="9" fill="#d6ff7a"/><ellipse cx="15" cy="-14" rx="8" ry="9" fill="#d6ff7a"/><path d="M-15-22v16M15-22v16" stroke="#111" stroke-width="4"/><path d="M-5 2h10l-5 6zM0 8q-8 8-14 2M0 8q8 8 14 2M-20 6l-30-4M-20 10l-30 6M20 6l30-4M20 10l30 6" fill="#d3506a" stroke="#3a1a04" stroke-width="1.600"/></g>` +
    T('नाव: बाजीराव', [20, 222, w - 40, 32], { f: 'mukta8', c: '#111' }) +
    list(
      ['हाक मारल्यास दुर्लक्ष करतो.', '(आधीपासूनच.)', 'सापडल्यास त्यालाच विचारा,', 'घरी यायचे आहे का?'],
      16,
      266,
      w - 32,
      21,
      28,
      '#333333',
      'kalam',
    ),
  (w, h) => {
    const [d, u] = grad(['#1a0f3a', '#5a1f5a', '#ff8a4a']);
    return (
      d +
      full(w, h, `fill="${u}"`) +
      C(128, 226, 56, 'fill="#ffd98a"') +
      P('M0 262Q64 236 128 262T256 258V384H0z', 'fill="#1a0a22"') +
      `<g transform="translate(128 214) rotate(28)"><ellipse cy="34" rx="25" ry="29" fill="#8a3f12" stroke="#2a0d03" stroke-width="2.500"/>${rect(-6, -92, 12, 108, 'fill="#5a2a0c" stroke="#2a0d03" stroke-width="1.500"')}<path d="M-3-90V44M0-90V46M3-90V44" stroke="#ffe9b0" stroke-width=".900"/><circle cy="30" r="8" fill="#14060a"/></g>` +
      T('पहाटेची मैफल', [14, 18, w - 28, 54], { f: 'amita', c: '#ffe9b0' }) +
      tag('शास्त्रीय गायन · सतार · तबला', 20, 82, w - 40, 22, '#fff', 'tiro') +
      tag('रविवार, पहाटे ५.३०', 20, 290, w - 40, 32, '#ffd21a', 'mukta8') +
      tag('चहा मोफत. जांभई देऊ नये.', 20, 334, w - 40, 26, '#fff', 'mukta6')
    );
  },
  (w, h) =>
    paper(w, h, '#ff8a1c') +
    T('ढोल-ताशा', [12, 14, w - 24, 62], { f: 'ranga', fx: outblock('#fff', '#5a0a0a', 7, '#5a0a0a', 4) }) +
    T('पथक', [70, 80, w - 140, 46], { f: 'ranga', fx: outl('#ffe14d', '#5a0a0a', 7) }) +
    `<g transform="translate(128 206)">${rect(-62, -44, 124, 88, 'fill="#8a1a1a" stroke="#3a0505" stroke-width="3"')}${times(6, (i) => P(`M${-62 + i * 21}-44l10 88 11-88`, 'fill="none" stroke="#ffe9b0" stroke-width="2.500"'))}${E(-62, 0, 16, 48, 'fill="#fff3d6" stroke="#3a0505" stroke-width="3"')}${E(62, 0, 16, 48, 'fill="#e9d9b8" stroke="#3a0505" stroke-width="3"')}<path d="M-104-44L-64-8" stroke="#5a2a0c" stroke-width="7" stroke-linecap="round"/></g>` +
    tag('नवीन वादक भरती सुरू!', 14, 268, w - 28, 28, '#5a0a0a', 'mukta8') +
    tag('सराव: रोज सं. ७ · नदीपात्र', 14, 304, w - 28, 24, '#111', 'mukta8') +
    tag('(शेजाऱ्यांची क्षमा मागितली आहे)', 14, 340, w - 28, 20, '#111', 'mukta6'),
  (w, h) =>
    paper(w, h, '#ffd6e4') +
    corners(w, h, 0.8, '#b5103a', 12) +
    T('वधू-वर', [40, 34, w - 80, 58], { f: 'yatra', c: '#b5103a' }) +
    T('सूचक मंडळ', [40, 98, w - 80, 38], { f: 'yatra', c: '#b5103a' }) +
    C(98, 196, 40, 'fill="none" stroke="url(#gold)" stroke-width="9"') +
    C(152, 196, 40, 'fill="none" stroke="url(#gold)" stroke-width="9"') +
    list(
      ['पत्रिका जुळल्यास कळवू.', 'IT वाल्यांची वेगळी रांग.', 'फ्लॅट पुण्यात असावा.'],
      24,
      258,
      w - 48,
      26,
      34,
      '#4a0a1a',
      'mukta8',
    ),
  (w, h) => {
    const [d, u] = grad(['#0f3a5a', '#3f8f9a', '#d6f0c4']);
    return (
      d +
      full(w, h, `fill="${u}"`) +
      P('M0 230L60 150 96 180 150 104H206L232 160 256 190V384H0z', 'fill="#1f4a2f"') +
      P('M150 104V84h12v8h10v-8h12v8h10v-8h12v20z', 'fill="#1f4a2f"') +
      P('M178 84V40', 'stroke="#111" stroke-width="3"') +
      P('M178 40l34 7-15 7 15 7-34 5z', 'fill="#ff7a1a"') +
      T('चला सिंहगड!', [14, 16, 150, 60], { f: 'baloo8', c: '#ffe14d', a: 'l' }) +
      tag('दर रविवारी, पहाटे ४', 16, 246, w - 32, 30, '#fff', 'mukta8') +
      list(
        ['वर: पिठलं भाकरी, दही, कांदा भजी', 'खाली: “आपण का आलो?”', 'ट्रॅफिक जाम निश्चित.'],
        16,
        288,
        w - 32,
        23,
        30,
        ['#ffe14d', '#fff', '#fff'],
        'mukta8',
      )
    );
  },
];
const BUS = [
  ['डेक्कन जिमखाना', ['५', '४२', '९४', '१०१अ'], 'बस येईल. कधी, ते विचारू नये.'],
  ['फर्ग्युसन रस्ता', ['३६', '८७', '१४४', '२७८'], 'रांग लावा. (हा विनोद नाही.)'],
];
const bus = ([n, r, t], w, h) =>
  full(w, h, 'fill="#f4f1e4"') +
  rect(0, 0, w, 30, 'fill="#c8102e"') +
  tag('पुणे नगर बस सेवा · थांबा', 60, 5, 250, 21, '#fff', 'mukta8', 'l') +
  rect(14, 5, 34, 18, 'rx="4" fill="#fff"') +
  rect(17, 8, 28, 7, 'fill="#c8102e"') +
  C(22, 24, 4, 'fill="#fff" stroke="#222"') +
  C(40, 24, 4, 'fill="#fff" stroke="#222"') +
  T(n, [16, 40, 300, 52], { f: 'mukta8', c: '#141414', a: 'l' }) +
  tag(t, 16, 101, 300, 19, '#6a6250', 'mukta6', 'l') +
  r
    .map(
      (v, i) =>
        rect(
          336 + (i % 2) * 84,
          38 + (i >> 1) * 42,
          76,
          36,
          `rx="6" fill="${['#c8102e', '#0d3f9a', '#0f6b34', '#e07a00'][i]}"`,
        ) + tag(v, 342 + (i % 2) * 84, 44 + (i >> 1) * 42, 64, 24, '#fff', 'mukta8'),
    )
    .join('') +
  age(w, h, 0.6, 0.5);
// stacked by syllable, the way painters do it: a matra never leaves its letter
const BLADE = [
  [['मे', 'डि', 'क', 'ल'], '#06351a', '#2dff7a', 'cross', 'mukta8', 'neon'],
  [['A', 'T', 'M'], '#0b63ce', '#ffffff', 'coin', 'mont8', 'box'],
  [['लॉ', 'ज'], '#2a0a3a', '#ffb03a', 'crown', 'mukta8', 'neon', 'A/C'],
  [['च', 'हा'], '#7a2d0c', '#ffe3a8', 'glass', 'baloo8', 'box', 'कडक'],
  [['बि', 'र्या', 'णी'], '#c8102e', '#ffe14d', 'fire', 'mukta8', 'box'],
  [['C', 'A', 'F', 'E'], '#14100e', '#ffd9a0', 'cup', 'right', 'neon'],
  [['झे', 'रो', 'क'], '#ffde00', '#0a3fa8', '', 'mukta8', 'box', '₹१'],
  [['T', 'A', 'T', 'T', 'O', 'O'], '#0d0d0f', '#ff3df0', '', 'black', 'neon'],
  [['स', 'लू', 'न'], '#f4f6fa', '#1b3f9a', 'pole', 'mukta8', 'box'],
  [['जि', 'म'], '#101210', '#b7ff2a', 'dumb', 'anekx', 'neon', '५ वा.'],
  [['B', 'O', 'O', 'K', 'S'], '#6a1b10', '#f7e7b4', 'book', 'play', 'box'],
  [['पा', 'न'], '#0a4f22', '#ffe14d', 'paan', 'baloo8', 'box', '२४ तास'],
];
const blade = ([a, bg, c, logo, f, kind, foot], w, h) => {
  const top = logo ? 116 : 22,
    bot = h - (foot ? 58 : 18),
    step = (bot - top) / a.length,
    size = Math.min(step * 0.84, 104);
  const fx =
    kind === 'neon'
      ? neonfill(c)
      : [
          [2, 3, 'fill="#000" opacity=".25"'],
          [0, 0, `fill="${c}"`],
        ];
  return (
    (kind === 'neon'
      ? full(w, h, `fill="${bg}"`) +
        full(w, h, 'filter="url(#grainl)" opacity=".10"') +
        rect(
          8,
          8,
          w - 16,
          h - 16,
          `rx="12" fill="none" stroke="${c}" stroke-width="9" filter="url(#b4)" opacity=".7"`,
        ) +
        rect(8, 8, w - 16, h - 16, `rx="12" fill="none" stroke="${lite(c, 0.6)}" stroke-width="3.500"`)
      : S.box(w, h, bg, { tubes: 1, ft: 6 })) +
    (logo ? L(logo, 24, 24, 80, c) : '') +
    a.map((t, i) => T(t, [18, top + i * step + (step - size) / 2, w - 36, size], { f, fx })).join('') +
    (foot ? T(foot, [22, h - 52, w - 44, 30], { f: 'mukta8', fx }) : '')
  );
};
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const digit = (n, x) => {
  const H = (a, b) => `M${a} ${b}l5-5h26l5 5-5 5h-26z`,
    V = (a, b) => `M${a} ${b}l5 5v24l-5 5-5-5v-24z`,
    k = { a: H(14, 11), g: H(14, 48), d: H(14, 85), f: V(12, 13), b: V(52, 13), e: V(12, 50), c: V(52, 50) };
  return `<g transform="translate(${x} 0)">${rect(0, 0, 64, 96, 'fill="#080404"')}${Object.values(k)
    .map((d) => P(d, 'fill="#240605"'))
    .join(
      '',
    )}${[...SEG[n]].map((s) => P(k[s], 'fill="#ff2a14" filter="url(#b4)" opacity=".75"')).join('')}${[...SEG[n]].map((s) => P(k[s], 'fill="#ff4a2c"')).join('')}</g>`;
};
const metro = (w, h) =>
  full(w, h, 'fill="#f5f6f8"') +
  rect(0, 0, w, 16, 'fill="#0d8c8c"') +
  rect(0, h - 12, w, 12, 'fill="#ff8a1c"') +
  C(66, 66, 40, 'fill="#0d8c8c"') +
  P('M42 82V52l24 22 24-22v30', 'fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"') +
  T('डेक्कन जिमखाना', [128, 28, 430, 74], { f: 'mukta8', c: '#16202c', a: 'l' }) +
  T('Deccan Gymkhana', [584, 40, 300, 46], { f: 'pop7', c: '#16202c', a: 'l' }) +
  rect(906, 30, 102, 72, 'rx="8" fill="#16202c"') +
  tag('फलाट', 916, 36, 82, 20, '#fff', 'mukta6') +
  T('२', [930, 60, 54, 36], { f: 'mukta8', c: '#ffd21a' });

let layout;
const place = () => {
  if (layout) return layout;
  const it = {},
    add = (k, x, y, w, h, f) => {
      it[k] = { r: [x, y, w, h], f };
    };
  for (let i = 0; i < 6; i++) add('hoarding' + i, (i % 4) * 1024, i < 4 ? 0 : 512, 1024, 512, HOARD[i]);
  BLADE.forEach((b, i) => add('blade' + i, 2048 + i * 128, 512, 128, 512, (w, h) => blade(b, w, h)));
  const spots = [
    [3584, 512],
    [3584, 640],
    [3584, 768],
    [3584, 896],
    [3072, 1408],
    [3584, 1408],
    [3072, 1536],
    [3584, 1536],
    [2304, 1664],
    [2816, 1664],
    [2304, 1792],
    [2816, 1792],
  ];
  HOUSES.forEach((t, i) => add('house' + i, ...spots[i], 512, 128, (w, h) => HOUSE[i](t, w, h)));
  POST.forEach((f, i) => add('poster' + i, i * 256, 1024, 256, 384, f));
  PATYA.forEach((p, i) => add('patya' + i, i * 384, 1408, 384, 256, (w, h) => patya(p, i, w, h)));
  // Road boards are 384 x 120, not 512 x 160: at the larger size the sheet would need 9.2 of its 8.4 million pixels. Two spellings of one road share a board.
  const seen = new Map();
  let n = 0;
  Object.values(ROADS).forEach((v, i) => {
    const k = v.join();
    if (seen.has(k)) {
      it['road_' + i] = { r: it['road_' + seen.get(k)].r };
      return;
    }
    seen.set(k, i);
    const [x, y] = roadSpot(n);
    n++;
    add('road_' + i, x, y, 384, 120, (w, h) => roadBoard(v, i, w, h));
  });
  if (n > 33) throw Error('no room for ' + n + ' road boards');
  BUS.forEach((b, i) => add('busstop' + i, 3328, 1664 + i * 128, 512, 128, (w, h) => bus(b, w, h)));
  add('metro', 2304, 1920, 1024, 128, metro);
  add('timer', 3328, 1920, 640, 96, () => times(10, (i) => digit(i, i * 64)));
  const a = Object.entries(it).filter(([, v]) => v.f);
  for (const [
    k,
    {
      r: [x, y, w, h],
    },
  ] of a) {
    if (x < 0 || y < 0 || x + w > 4096 || y + h > 2048) throw Error(k + ' is off the sheet');
    for (const [
      q,
      {
        r: [X, Y, W, H],
      },
    ] of a)
      if (k !== q && x < X + W && X < x + w && y < Y + H && Y < y + h) throw Error(`${k} overlaps ${q}`);
  }
  return (layout = it);
};
const roads = (names) => ({
  w: 4096,
  h: roadsHigh(names.length),
  html:
    DEFS() +
    `<div style="position:relative;overflow:hidden;width:4096px;height:${roadsHigh(names.length)}px">${names
      .map((v, i) => {
        const [x, y] = roadSpot(i);
        seed = 77 + i * 977;
        return `<svg viewBox="0 0 384 120" style="position:absolute;left:${x}px;top:${y}px;width:384px;height:120px">${roadBoard(v, i, 384, 120)}</svg>`;
      })
      .join('')}</div>`,
});
const boardsJson = () => ({
  size: [4096, 2048],
  items: Object.fromEntries(Object.entries(place()).map(([k, v]) => [k, v.r])),
});
function boards(o) {
  const [y0, y1] = o.band;
  return {
    w: 4096,
    h: y1 - y0,
    html:
      DEFS() +
      `<div style="position:relative;overflow:hidden;width:4096px;height:${y1 - y0}px;background:#1a1a1a">${Object.entries(
        place(),
      )
        .filter(([, v]) => v.f && v.r[1] < y1 && v.r[1] + v.r[3] > y0)
        .map(
          ([
            k,
            {
              r: [x, y, w, h],
              f,
            },
          ]) => {
            seed = 77 + k.length * 131 + k.charCodeAt(k.length - 1) * 977;
            return `<svg viewBox="0 0 ${w} ${h}" style="position:absolute;left:${x}px;top:${y - y0}px;width:${w}px;height:${h}px">${f(w, h)}</svg>`;
          },
        )
        .join('')}</div>`,
  };
}

/* ------------------------------------------------------------------ shop interiors: small real scenes, rendered with many jittered lights */
// Models: Poly Haven ids (CC0) and Objaverse/Sketchfab uids (CC BY), fetched once.
const PH =
  'BarberShopChair_01 CashRegister_01 potted_plant_01 potted_plant_02 potted_plant_04 ceiling_fan plastic_monobloc_chair_01 bar_chair_round_01 brass_pot_01 brass_pot_02 book_encyclopedia_set_01 food_apple_01 food_kiwi_01 food_lime_01 food_pomegranate_01 strawberry_chocolate_cake carrot_cake wall_clock wicker_basket_01 tea_set_01 metal_stool_01 hanging_industrial_lamp jug_01'.split(
    ' ',
  );
const OBJ = {
  mannequin: ['000-093', '5e9898a1ac2048d89fbcdfdb55f8c6b0'],
  sneaker: ['000-129', '75c97069e89c4d84ab36922b77a97678'],
  sneaker2: ['000-131', '647fc7d0e3ea47d0a9c325060831ab0c'],
  sandal: ['000-099', 'af3c587256c146baa928c71ffe9eff77'],
};
async function roomKit() {
  const T3 = await import('three'),
    { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'),
    { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js'),
    { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const W = 1024,
    H = 512,
    cv = document.createElement('canvas'),
    r = new T3.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true, antialias: false });
  r.setSize(W, H, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = T3.PCFShadowMap;
  r.toneMapping = T3.NoToneMapping;
  const sc = new T3.Scene(),
    env = new T3.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
  sc.environment = env;
  sc.environmentIntensity = 0.28;
  sc.background = new T3.Color(0x050505);
  const cam = new T3.PerspectiveCamera(36.4, W / H, 0.1, 30);
  cam.position.set(0, 1.5, 4.7);
  cam.lookAt(0, 1.42, 0);
  const lathe = (p, n = 20) =>
    new T3.LatheGeometry(
      p.map(([x, y]) => new T3.Vector2(x, y)),
      n,
    );
  const cloth = (kind) => {
    // garment hanging flat to the viewer, 1 high, origin at the hanger
    const parts = [],
      g = new T3.PlaneGeometry(2, 1, 28, 30),
      p = g.attributes.position,
      long = kind === 'kurta';
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = 0.5 - p.getY(i),
        sh = Math.min(1, v * 9),
        w = long
          ? 0.17 + 0.05 * sh - 0.05 * Math.exp(-((v - 0.42) ** 2) * 30) + v * v * 0.13
          : 0.2 + 0.06 * sh + v * 0.02;
      p.setXYZ(
        i,
        u * w,
        -v - Math.max(0, Math.abs(u) - 0.25) * 0.09 * (1 - sh * 0.4),
        (1 - u * u) * 0.07 + Math.sin(u * 11 + v * 3) * 0.012 * v + Math.sin(u * 5 - v * 9) * 0.01,
      );
    }
    g.computeVertexNormals();
    parts.push(g);
    for (const s of [-1, 1]) {
      const L = long ? 0.55 : 0.27,
        c = new T3.CylinderGeometry(0.062, long ? 0.05 : 0.075, L, 12, 4, true),
        a = long ? 0.2 : 0.62;
      c.applyMatrix4(new T3.Matrix4().makeRotationZ(s * a));
      c.translate(s * (0.215 + (Math.sin(a) * L) / 2), -0.075 - (Math.cos(a) * L) / 2, 0.025);
      parts.push(c);
    }
    const t = new T3.TorusGeometry(0.066, 0.011, 6, 18);
    t.scale(1, 0.55, 1);
    t.translate(0, -0.012, 0.062);
    parts.push(t);
    return merge(parts);
  };
  const merge = (a) => {
    const pos = [],
      nor = [],
      uv = [],
      ix = [];
    let o = 0;
    for (const g of a) {
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
      ix.push(...[...g.index.array].map((v) => v + o));
      o += g.attributes.position.count;
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    return g;
  };
  const side = () => {
    const g = new T3.BoxGeometry(1, 1, 1, 2, 14, 12),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        v = 0.5 - y;
      p.setXYZ(
        i,
        x * (0.75 + v * 0.5) + Math.sin(z * 14 + v * 4) * 0.22 * v,
        y - Math.max(0, Math.abs(z) - 0.12) * 0.28 * (y > 0.3 ? 1 : 0),
        z * (0.82 + v * 0.2),
      );
    }
    g.computeVertexNormals();
    return g;
  };
  const dress = () => {
    const pts = [
        [0.05, 0.72],
        [0.115, 0.7],
        [0.17, 0.66],
        [0.175, 0.5],
        [0.135, 0.32],
        [0.165, 0.16],
        [0.22, -0.1],
        [0.27, -0.42],
      ],
      g = lathe(pts, 56),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        a = Math.atan2(z, x),
        k = 1 + Math.max(0, 0.3 - y) * 0.1 * Math.sin(a * 11);
      p.setXYZ(i, x * k, y, z * k * 0.72);
    }
    g.computeVertexNormals();
    return g;
  };
  const G3 = {
    box: new T3.BoxGeometry(1, 1, 1),
    soft: new RoundedBoxGeometry(1, 1, 1, 3, 0.09),
    cyl: new T3.CylinderGeometry(0.5, 0.5, 1, 28),
    cone: new T3.CylinderGeometry(0.32, 0.5, 1, 24),
    cup: new T3.CylinderGeometry(0.5, 0.38, 1, 24),
    sph: new T3.SphereGeometry(0.5, 22, 16),
    dome: new T3.SphereGeometry(0.5, 24, 12, 0, TAU, 0, Math.PI / 2),
    tor: new T3.TorusGeometry(0.5, 0.06, 10, 40),
    tor2: new T3.TorusGeometry(0.5, 0.025, 8, 48),
    half: new T3.TorusGeometry(0.5, 0.05, 8, 24, Math.PI),
    bottle: lathe([
      [0, 0],
      [0.42, 0],
      [0.5, 0.05],
      [0.5, 0.6],
      [0.42, 0.7],
      [0.2, 0.78],
      [0.17, 0.93],
      [0.2, 0.94],
      [0.2, 1],
      [0, 1],
    ]),
    jar: lathe([
      [0, 0],
      [0.46, 0],
      [0.5, 0.04],
      [0.5, 0.8],
      [0.42, 0.87],
      [0.44, 0.88],
      [0.44, 0.99],
      [0, 1],
    ]),
    sack: lathe(
      [
        [0, 0],
        [0.42, 0],
        [0.52, 0.12],
        [0.54, 0.5],
        [0.48, 0.82],
        [0.54, 0.95],
        [0.5, 1],
        [0.44, 0.9],
        [0, 0.86],
      ],
      24,
    ),
    pot: lathe(
      [
        [0, 0],
        [0.3, 0],
        [0.48, 0.2],
        [0.5, 0.4],
        [0.4, 0.68],
        [0.34, 0.74],
        [0.44, 0.84],
        [0.46, 0.86],
        [0.32, 0.84],
        [0, 0.8],
      ],
      28,
    ),
    tee: cloth('tee'),
    kurta: cloth('kurta'),
    side: side(),
    dress: dress(),
  };
  const M3 = (o, phys) => new (phys ? T3.MeshPhysicalMaterial : T3.MeshStandardMaterial)({ color: 0xffffff, ...o }),
    mats = {
      matte: M3({ roughness: 0.92, envMapIntensity: 0.6 }),
      satin: M3({ roughness: 0.5 }),
      gloss: M3({ roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.1 }, 1),
      metal: M3({ roughness: 0.28, metalness: 1, envMapIntensity: 2.6 }),
      brushed: M3({ roughness: 0.45, metalness: 1, envMapIntensity: 2.4 }),
      gold: M3({ roughness: 0.22, metalness: 1, envMapIntensity: 3.2 }),
      cloth: M3({ roughness: 0.95, side: T3.DoubleSide, sheen: 0.5, sheenRoughness: 0.6, envMapIntensity: 0.6 }, 1),
      glass: M3({
        roughness: 0.04,
        transparent: true,
        opacity: 0.07,
        metalness: 0.1,
        envMapIntensity: 2.4,
        depthWrite: false,
      }),
      jar: M3({ roughness: 0.08, transparent: true, opacity: 0.07, envMapIntensity: 1.5, depthWrite: false }),
      emit: new T3.MeshBasicMaterial({ color: 0xffffff }),
    };
  const inst = new Map(),
    D = new T3.Object3D(),
    col = new T3.Color();
  let mz = 1;
  const add = (g, m, x, y, z, sx, sy = sx, sz = sx, c = '#ffffff', ry = 0, rx = 0, rz = 0, k = 1) => {
    const key = g + '|' + m;
    let l = inst.get(key);
    if (!l) inst.set(key, (l = []));
    D.position.set(x, y, z * mz);
    D.rotation.set(rx * mz, ry * mz, rz);
    D.scale.set(sx, sy, sz);
    D.updateMatrix();
    col.set(c).multiplyScalar(k);
    l.push(D.matrix.clone(), col.clone());
  };
  const boxOn = (m, x, y, z, w, h, d, c, ry = 0, g = 'box') => add(g, m, x, y + h / 2, z, w, h, d, c, ry); // y is the underside
  const canvas = (w, h, f) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.lang = 'mr';
    const g = c.getContext('2d');
    g.lang = 'mr';
    f(g, w, h);
    const t = new T3.CanvasTexture(c);
    t.colorSpace = T3.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const mat = (name, tex, o = {}) => {
    mats[name] = M3({ roughness: 0.6, map: tex, ...o });
    return name;
  };
  const panel = (x, y, z, w, h, f, o = {}) => {
    const t = canvas(o.px ?? 512, Math.round(((o.px ?? 512) * h) / w), f),
      m = o.emit
        ? new T3.MeshBasicMaterial({ map: t, color: new T3.Color(o.emit, o.emit, o.emit) })
        : M3({ map: t, roughness: o.rough ?? 0.5 }),
      q = new T3.Mesh(new T3.PlaneGeometry(w, h), m);
    q.position.set(x, y, z * mz);
    q.rotation.y = o.ry ?? 0;
    if (o.rx) q.rotation.x = o.rx;
    q.receiveShadow = true;
    sc.add(q);
    if (o.frame) {
      const f2 = 0.025;
      boxOn('satin', x, y - h / 2 - f2, z - 0.012, w + f2 * 2, h + f2 * 2, 0.02, o.frame);
    }
    return q;
  };
  const txt = (g, t, x, y, s, f = 'mukta8', c = '#111', al = 'center', max) => {
    g.lang = HI.has(f) ? 'hi' : 'mr';
    g.font = `${s}px ${f}`;
    g.fillStyle = c;
    g.textAlign = al;
    g.textBaseline = 'middle';
    g.fillText(t, x, y, max);
  };
  const files = new T3.LoadingManager();
  files.setURLModifier((u) => window.FILES?.[u] ?? u);
  const loader = new GLTFLoader(files),
    cache = {};
  const model = async (id) =>
    (cache[id] ??= await loader
      .loadAsync(OBJ[id] ? `/dl/models/${OBJ[id][1].slice(0, 7)}.glb` : `/dl/models/${id}/${id}.gltf`)
      .then((g) => {
        const s = g.scene;
        s.updateMatrixWorld(true);
        const skins = [];
        s.traverse((o) => {
          if (o.isSkinnedMesh) skins.push(o);
        });
        for (const o of skins) {
          o.skeleton.update();
          const q = o.geometry.clone(),
            a = q.attributes.position,
            v = new T3.Vector3(),
            pos = new Float32Array(a.count * 3);
          for (let i = 0; i < a.count; i++) {
            v.fromBufferAttribute(a, i);
            o.applyBoneTransform(i, v);
            v.toArray(pos, i * 3);
          }
          q.setAttribute('position', new T3.BufferAttribute(pos, 3));
          q.morphAttributes = {};
          q.deleteAttribute('skinIndex');
          q.deleteAttribute('skinWeight');
          q.computeVertexNormals();
          const m = new T3.Mesh(q, o.material);
          m.name = o.name;
          m.position.copy(o.position);
          m.quaternion.copy(o.quaternion);
          m.scale.copy(o.scale);
          o.parent.add(m);
          o.parent.remove(o);
        }
        s.updateMatrixWorld(true);
        s.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = o.receiveShadow = true;
          }
        });
        return s;
      }));
  const put = async (id, x, y, z, size, ry = 0, o = {}) => {
    // size = height in metres (o.by 'x' = width)
    const s = (await model(id)).clone(true);
    if (o.pick) for (const c of [...s.children]) if (!o.pick.test(c.name)) s.remove(c);
    const g = new T3.Group();
    g.add(s);
    if (o.rx) s.rotation.x = o.rx;
    if (o.rz) s.rotation.z = o.rz;
    g.updateMatrixWorld(true);
    const b = new T3.Box3().setFromObject(g, true),
      c = b.getCenter(new T3.Vector3()),
      e = b.getSize(new T3.Vector3()),
      k = size / (o.by === 'x' ? Math.max(e.x, e.z) : e.y);
    s.position.sub(new T3.Vector3(c.x, o.hang ? b.max.y : b.min.y, c.z));
    g.scale.setScalar(k);
    if (mz < 0) g.scale.z *= -1;
    g.position.set(x, y, z * mz);
    g.rotation.y = ry * mz;
    if (o.tint)
      s.traverse((m) => {
        if (m.isMesh) {
          m.material = m.material.clone();
          m.material.color.set(o.tint);
          if (o.plain) {
            m.material.map = null;
            m.material.roughness = o.plain;
            m.material.metalness = 0;
            m.material.normalMap = null;
          }
        }
      });
    sc.add(g);
    return g;
  };
  const shell = (o) => {
    const w = o.w ?? 5.7,
      h = o.h ?? 2.95,
      d = 6.2,
      mk = (gw, gh, m, x, y, z, rx, ry) => {
        const q = new T3.Mesh(new T3.PlaneGeometry(gw, gh), m);
        q.position.set(x, y, z);
        q.rotation.set(rx, ry, 0);
        q.receiveShadow = true;
        sc.add(q);
        return q;
      };
    const m = (v, rep, ro = 0.85) => {
      if (v.isTexture) {
        const t = v.clone();
        t.wrapS = t.wrapT = T3.RepeatWrapping;
        t.repeat.set(...rep);
        t.needsUpdate = true;
        return M3({ map: t, roughness: ro, envMapIntensity: ro < 0.4 ? 1.6 : 0.7 });
      }
      return M3({ color: v, roughness: ro });
    };
    mk(
      w,
      d,
      m(o.floor, [w / (o.tile ?? 0.6), d / (o.tile ?? 0.6)], o.floorRough ?? 0.22),
      0,
      0,
      d / 2,
      -Math.PI / 2,
      0,
    );
    mk(w, d, m(o.ceil ?? '#e9e7e2'), 0, h, d / 2, Math.PI / 2, 0);
    if (!o.open)
      mk(w, h, m(o.back ?? o.wall, [w / (o.wtile ?? 0.6), h / (o.wtile ?? 0.6)], o.wallRough), 0, h / 2, 0, 0, 0);
    mk(
      d,
      h,
      m(o.wall, [d / (o.wtile ?? 0.6), h / (o.wtile ?? 0.6)], o.wallRough),
      -w / 2,
      h / 2,
      d / 2,
      0,
      Math.PI / 2,
    );
    mk(
      d,
      h,
      m(o.wall, [d / (o.wtile ?? 0.6), h / (o.wtile ?? 0.6)], o.wallRough),
      w / 2,
      h / 2,
      d / 2,
      0,
      -Math.PI / 2,
    );
    if (o.skirt) boxOn('satin', 0, 0, 0.01, w, 0.1, 0.02, o.skirt);
  };
  const tile = (a, b, line, n = 2, vein) =>
    canvas(256, 256, (g, w) => {
      const s = w / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          g.fillStyle = (i + j) % 2 ? a : b;
          g.fillRect(i * s, j * s, s, s);
          if (vein)
            for (let k = 0; k < 7; k++) {
              g.strokeStyle = vein;
              g.globalAlpha = 0.18;
              g.beginPath();
              const x = rnd(w),
                y = rnd(w);
              g.moveTo(x, y);
              g.bezierCurveTo(
                x + rnd(-60, 60),
                y + rnd(-60, 60),
                x + rnd(-90, 90),
                y + rnd(-90, 90),
                x + rnd(-120, 120),
                y + rnd(-120, 120),
              );
              g.lineWidth = rnd(1, 5);
              g.stroke();
              g.globalAlpha = 1;
            }
        }
      g.strokeStyle = line;
      g.lineWidth = 3;
      for (let i = 0; i <= n; i++) {
        g.beginPath();
        g.moveTo(i * s, 0);
        g.lineTo(i * s, w);
        g.moveTo(0, i * s);
        g.lineTo(w, i * s);
        g.stroke();
      }
    });
  const planks = (c, n = 5) =>
    canvas(512, 512, (g, w) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = mix(c, i % 2 ? '#000000' : '#ffffff', rnd(0.02, 0.1));
        g.fillRect(0, (i * w) / n, w, w / n);
        for (let k = 0; k < 70; k++) {
          g.strokeStyle = 'rgba(30,12,2,' + rnd(0.03, 0.16) + ')';
          g.lineWidth = rnd(0.5, 2);
          const y = (i * w) / n + rnd(w / n);
          g.beginPath();
          g.moveTo(0, y);
          g.bezierCurveTo(w * 0.3, y + rnd(-6, 6), w * 0.6, y + rnd(-6, 6), w, y);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.fillRect(0, (i * w) / n, w, 2.5);
      }
    });
  const packs = Array.from({ length: 14 }, (_, i) =>
    mat(
      'pack' + i,
      canvas(128, 160, (g, w, h) => {
        const c = [
            '#c8102e',
            '#ffd21a',
            '#0d3f9a',
            '#0f6b34',
            '#ff7a14',
            '#7a1fa0',
            '#0a7f8f',
            '#e5097f',
            '#f4efe0',
            '#ffffff',
            '#5a2c0e',
            '#b9e04a',
            '#1b1b1b',
            '#8fd0ff',
          ][i],
          k = lum(c) > 0.55 ? '#c8102e' : '#ffffff';
        g.fillStyle = c;
        g.fillRect(0, 0, w, h);
        g.fillStyle = k;
        if (i % 4 === 0) {
          g.beginPath();
          g.ellipse(w / 2, 56, 46, 26, 0, 0, TAU);
          g.fill();
        } else if (i % 4 === 1) g.fillRect(0, 34, w, 40);
        else if (i % 4 === 2) {
          g.beginPath();
          g.moveTo(0, 90);
          g.lineTo(w, 30);
          g.lineTo(w, 74);
          g.lineTo(0, 134);
          g.fill();
        } else {
          g.beginPath();
          g.arc(w / 2, 60, 34, 0, TAU);
          g.fill();
        }
        txt(
          g,
          ['चव', 'मस्त', 'ताजे', 'पुणे', 'शुद्ध', 'खास', 'नवे', 'मऊ', 'जादा', 'सॉफ्ट', 'कडक', 'हर्बल', 'काळे', 'थंड'][i],
          w / 2,
          i % 4 === 2 ? 82 : 57,
          30,
          'mukta8',
          c,
        );
        g.globalAlpha = 0.85;
        g.fillStyle = k;
        for (let j = 0; j < 3; j++) g.fillRect(24, 118 + j * 11, 80 - j * 18, 5);
        g.globalAlpha = 1;
      }),
      { roughness: 0.38 },
    ),
  );
  const lamps = [],
    lamp = (x, z, w, d, c = '#fff4e2', p = 1, y = 2.9) => {
      boxOn('emit', x, y, z, w, 0.03, d, c);
      const l = inst.get('box|emit');
      l[l.length - 1].multiplyScalar(5);
      lamps.push({ x, z, w, d, y: y - 0.03, c, p });
    },
    strip = (x, y, z, w, c = '#fff1d6', k = 4, h = 0.012, d = 0.02) =>
      add('box', 'emit', x, y, z, w, h, d, c, 0, 0, 0, k),
    glowAt = (x, y, z, c, i, dist = 2.2) => {
      const l = new T3.PointLight(c, i, dist, 2);
      l.position.set(x, y, z * mz);
      sc.add(l);
    };
  const finish = async (o = {}) => {
    const N = +(o.n ?? 44);
    for (const [key, l] of inst) {
      const [g, m] = key.split('|'),
        n = l.length / 2,
        im = new T3.InstancedMesh(G3[g], mats[m], n);
      for (let i = 0; i < n; i++) {
        im.setMatrixAt(i, l[i * 2]);
        im.setColorAt(i, l[i * 2 + 1]);
      }
      im.castShadow = !/emit|glass|jar$/.test(m);
      im.receiveShadow = m !== 'emit';
      im.frustumCulled = false;
      if (/glass|jar/.test(m)) im.renderOrder = 5;
      sc.add(im);
    }
    const P0 = lamps.reduce((a, l) => a + l.p, 0) || 1,
      S2 = [0, 1].map(() => {
        const l = new T3.SpotLight(0xffffff, 1, 0, 1.36, 0.5, 1.6);
        l.castShadow = true;
        l.shadow.mapSize.set(1024, 1024);
        l.shadow.camera.near = 0.08;
        l.shadow.camera.far = 9;
        l.shadow.bias = -0.0012;
        l.shadow.normalBias = 0.012;
        sc.add(l, l.target);
        return l;
      });
    const sky = new T3.DirectionalLight(0xffffff, 1);
    sky.castShadow = true;
    sky.shadow.mapSize.set(1024, 1024);
    Object.assign(sky.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.1, far: 16 });
    sky.shadow.bias = -0.0015;
    sky.shadow.normalBias = 0.02;
    sc.add(sky, sky.target);
    sc.add(new T3.HemisphereLight(o.sky ?? 0xfff4e4, o.ground ?? 0x8a7a66, o.amb ?? 0.35));
    const opt = { type: T3.HalfFloatType, depthBuffer: true },
      rt = new T3.WebGLRenderTarget(W, H, opt),
      acc = new T3.WebGLRenderTarget(W, H, {
        type: T3.HalfFloatType,
        generateMipmaps: true,
        minFilter: T3.LinearMipmapLinearFilter,
        depthBuffer: false,
      }),
      qs = new T3.Scene(),
      qc = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      quad = new T3.Mesh(new T3.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    qs.add(quad);
    const addM = new T3.ShaderMaterial({
      uniforms: { t: { value: rt.texture }, k: { value: 1 / N } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'uniform sampler2D t;uniform float k;varying vec2 v;void main(){gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(24.))*k,1.);}',
      blending: T3.CustomBlending,
      blendSrc: T3.OneFactor,
      blendDst: T3.OneFactor,
      blendEquation: T3.AddEquation,
      depthTest: false,
      depthWrite: false,
    });
    const outM = new T3.ShaderMaterial({
      uniforms: { t: { value: acc.texture }, e: { value: o.exp ?? 1 } },
      vertexShader: addM.vertexShader,
      fragmentShader: `uniform sampler2D t;uniform float e;varying vec2 v;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture2D(t,v).rgb,b=vec3(0.);for(int i=2;i<7;i++){vec3 s=textureLod(t,v,float(i)).rgb;b+=max(s-vec3(1.1),vec3(0.))*.05;}c=(c+b)*e*.72;c=aces(c);c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.86);c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4(c+(n-.5)*.014,1.);}`,
      depthTest: false,
    });
    r.autoClear = false;
    r.setRenderTarget(acc);
    r.setClearColor(0, 1);
    r.clear();
    const key = o.key ?? 1,
      hal = (i, b) => {
        let f = 1,
          q = 0;
        while (i > 0) {
          f /= b;
          q += f * (i % b);
          i = Math.floor(i / b);
        }
        return q;
      };
    for (let i = 0; i < N; i++) {
      cam.setViewOffset(W, H, hal(i + 1, 2) - 0.5, hal(i + 1, 3) - 0.5, W, H);
      S2.forEach((l, j) => {
        let q = hal(i * 2 + j + 1, 5) * P0,
          a = lamps[0];
        for (const m of lamps) {
          a = m;
          if ((q -= m.p) <= 0) break;
        }
        const x = a.x + (hal(i * 2 + j + 1, 7) - 0.5) * a.w,
          z = a.z + (hal(i * 2 + j + 1, 11) - 0.5) * a.d;
        l.position.set(x, a.y, z);
        l.target.position.set(x + 0.001, 0, z);
        l.color.set(a.c);
        l.intensity = 5.5 * key * P0;
      });
      const u = hal(i + 1, 2),
        ph = hal(i + 1, 3) * TAU,
        ct = Math.sqrt(1 - u * 0.94),
        st = Math.sqrt(1 - ct * ct);
      sky.position.set(st * Math.cos(ph) * 7, ct * 7 + 0.4, st * Math.sin(ph) * 7 + 3.2);
      sky.target.position.set(0, 0.8, 0.8);
      sky.intensity = o.fill ?? 1.15;
      sky.color.set(o.fillc ?? '#fff3e2');
      r.setRenderTarget(rt);
      r.clear();
      r.render(sc, cam);
      quad.material = addM;
      r.setRenderTarget(acc);
      r.render(qs, qc);
      if (i % 8 === 7) await new Promise((f) => setTimeout(f));
    }
    quad.material = outM;
    r.setRenderTarget(null);
    r.clear();
    r.render(qs, qc);
    return cv;
  };
  return {
    T3,
    r,
    sc,
    add,
    boxOn,
    canvas,
    mat,
    panel,
    txt,
    put,
    shell,
    tile,
    planks,
    packs,
    lamp,
    strip,
    glowAt,
    finish,
    mirror: (f) => {
      mz = -1;
      const p = f();
      return Promise.resolve(p).then(() => {
        mz = 1;
      });
    },
    G3,
    mats,
    M3,
  };
}
const PAL = [
  '#c8102e',
  '#e5097f',
  '#ff8a1c',
  '#ffd21a',
  '#2f9a35',
  '#0a7f8f',
  '#1b4da1',
  '#5a2496',
  '#7a1450',
  '#f4efe0',
  '#1b1b1b',
  '#9aa7b5',
  '#b5682c',
  '#8fd0c4',
  '#ff9cc0',
  '#33506e',
];
// a framed deity picture with a marigold garland and a small red lamp: no Pune shop opens without one
const devhara = (k, x, y, z) => {
  k.panel(
    x,
    y,
    z + 0.03,
    0.3,
    0.38,
    (g, w, h) => {
      const a = g.createLinearGradient(0, 0, 0, h);
      a.addColorStop(0, '#ffcf5a');
      a.addColorStop(1, '#c83a12');
      g.fillStyle = a;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#8a0f1c';
      g.beginPath();
      g.arc(w / 2, h * 0.5, w * 0.3, 0, TAU);
      g.fill();
      g.fillStyle = '#ffb35a';
      g.beginPath();
      g.ellipse(w / 2, h * 0.48, w * 0.15, h * 0.15, 0, 0, TAU);
      g.ellipse(w * 0.32, h * 0.46, w * 0.09, h * 0.1, 0, 0, TAU);
      g.ellipse(w * 0.68, h * 0.46, w * 0.09, h * 0.1, 0, 0, TAU);
      g.fill();
      g.strokeStyle = '#ffb35a';
      g.lineWidth = w * 0.07;
      g.beginPath();
      g.moveTo(w / 2, h * 0.52);
      g.quadraticCurveTo(w * 0.5, h * 0.68, w * 0.4, h * 0.66);
      g.stroke();
      g.fillStyle = '#ffe14d';
      g.beginPath();
      g.moveTo(w * 0.36, h * 0.36);
      g.lineTo(w * 0.5, h * 0.2);
      g.lineTo(w * 0.64, h * 0.36);
      g.fill();
    },
    { frame: '#d9a62c', px: 256 },
  );
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    k.add(
      'sph',
      'matte',
      x - 0.17 + u * 0.34,
      y + 0.2 - Math.sin(u * Math.PI) * 0.3,
      z + 0.06,
      0.042,
      0.042,
      0.042,
      i % 3 ? '#ff8a14' : '#ffd21a',
    );
  }
  k.add('sph', 'emit', x, y + 0.27, z + 0.06, 0.03, 0.03, 0.03, '#ff3010', 0, 0, 0, 4);
};
// the mannequin comes with its arms stretched out: turn everything beyond the shoulder downwards
const armsDown = (k, g) => {
  g.updateMatrixWorld(true);
  const V = k.T3.Vector3,
    inv = g.matrixWorld.clone().invert(),
    sc = g.scale.x;
  g.traverse((m) => {
    if (!m.isMesh) return;
    const M = inv.clone().multiply(m.matrixWorld),
      I = M.clone().invert(),
      q = m.geometry.clone(),
      a = q.attributes.position,
      v = new V();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(M).multiplyScalar(sc);
      const s = Math.sign(v.x),
        u = Math.min(1, Math.max(0, (Math.abs(v.x) - 0.15) / 0.06));
      if (u > 0) {
        const t = 1.34 * u * u * (3 - 2 * u),
          dx = Math.abs(v.x) - 0.165,
          dy = v.y - 1.447;
        v.x = s * (0.165 + dx * Math.cos(t) + dy * Math.sin(t));
        v.y = 1.447 - dx * Math.sin(t) + dy * Math.cos(t);
      }
      v.multiplyScalar(1 / sc).applyMatrix4(I);
      a.setXYZ(i, v.x, v.y, v.z);
    }
    q.computeVertexNormals();
    m.geometry = q;
  });
};
const calendar = (k, x, y, z) =>
  k.panel(
    x,
    y,
    z + 0.012,
    0.3,
    0.44,
    (g, w, h) => {
      g.fillStyle = '#fffdf4';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#c8102e';
      g.fillRect(0, 0, w, h * 0.3);
      k.txt(g, 'डिसेंबर', w / 2, h * 0.16, 60, 'mukta8', '#fff');
      for (let i = 0; i < 31; i++)
        k.txt(
          g,
          String(i + 1).replace(/\d/g, (d) => '०१२३४५६७८९'[d]),
          w * (0.1 + (i % 7) * 0.135),
          h * (0.4 + Math.floor(i / 7) * 0.125),
          32,
          'mukta8',
          i % 7 ? '#222' : '#c8102e',
        );
    },
    { px: 384 },
  );
const foldStack = (k, x, y, z, n, c, w = 0.3, d = 0.34) => {
  for (let i = 0; i < n; i++)
    k.add(
      'soft',
      'cloth',
      x + rnd(-0.008, 0.008),
      y + 0.02 + i * 0.036,
      z + rnd(-0.008, 0.008),
      w * rnd(0.95, 1.03),
      0.038,
      d,
      Array.isArray(c) ? c[i % c.length] : mix(c, '#ffffff', rnd(0.12)),
    );
};
const rack = (k, x0, x1, y, len, pal) => {
  k.add('cyl', 'metal', (x0 + x1) / 2, y + 0.04, 0.36, 0.025, x1 - x0, 0.025, '#dddddd', 0, 0, Math.PI / 2);
  let c = pick(pal),
    n = 0;
  for (let x = x0 + 0.04; x < x1 - 0.03; x += rnd(0.036, 0.052)) {
    if (n-- <= 0) {
      c = pick(pal);
      n = Math.floor(rnd(2, 6));
    }
    const L = len * rnd(0.93, 1.04);
    k.add(
      'side',
      'cloth',
      x,
      y - L / 2,
      0.36 + rnd(-0.015, 0.015),
      rnd(0.03, 0.044),
      L,
      rnd(0.4, 0.47),
      mix(c, rnd() < 0.5 ? '#ffffff' : '#000000', rnd(0.16)),
      rnd(-0.09, 0.09),
    );
    k.add('tor2', 'metal', x, y + 0.035, 0.36, 0.035, 0.05, 0.035, '#dddddd', Math.PI / 2);
  }
};
const shelves = (k, x, w, ys, d = 0.32, c = '#e9e2d4', led = '#fff1d6') => {
  for (const y of ys) {
    k.boxOn('satin', x, y - 0.028, d / 2, w, 0.028, d, c);
    if (led) k.strip(x, y - 0.032, d - 0.03, w - 0.04, led, 3.2, 0.008, 0.014);
  }
};
const jars = (k, x0, x1, y, z, h, cols, st = 0.17) => {
  for (let x = x0; x < x1; x += st) {
    const c = pick(cols);
    k.add('cyl', 'matte', x, y + h * 0.4, z, st * 0.74, h * 0.74, st * 0.74, c);
    k.add('jar', 'jar', x, y, z, st * 0.84, h, st * 0.84, '#eef6f6');
    k.add(
      'cyl',
      'satin',
      x,
      y + h * 0.97,
      z,
      st * 0.78,
      h * 0.12,
      st * 0.78,
      pick(['#c8102e', '#0d3f9a', '#0f6b34', '#e9e9e9']),
    );
  }
};
const fan = (k, x, z) => k.put('ceiling_fan', x, 2.95, z, 1.25, 0.5, { by: 'x', hang: 1 });
const counterGlass = (k, x, z, w, h = 1.05, d = 0.6, base = '#7a4a26', o = {}) => {
  const g0 = o.g0 ?? 0.42;
  k.boxOn('satin', x, 0, z, w, g0, d, base);
  k.boxOn('metal', x, g0, z, w + 0.02, 0.02, d + 0.02, '#cccccc');
  k.boxOn('satin', x, h - 0.03, z, w + 0.03, 0.035, d + 0.03, o.top ?? '#eeeeee');
  k.boxOn('glass', x, g0 + 0.02, z + d / 2 - 0.006, w, h - g0 - 0.05, 0.008, '#cfeeee');
  for (const s of [-1, 1]) k.boxOn('metal', x + (s * w) / 2, g0, z + d / 2 - 0.01, 0.02, h - g0, 0.02, '#dddddd');
  k.boxOn('satin', x, (g0 + h) / 2 - 0.01, z - 0.06, w - 0.03, 0.012, d - 0.2, '#dfeeee');
  k.strip(x, h - 0.045, z + d / 2 - 0.05, w - 0.06, '#fff3dc', 5, 0.012, 0.02);
  k.glowAt(x, h - 0.12, z + 0.1, '#fff0d8', 0.35, 1.1);
};

const ROOM = {
  clothes: async (k) => {
    k.shell({ floor: k.planks('#a9774a'), tile: 1.2, floorRough: 0.3, wall: '#efe9de', skirt: '#d9d0bf' });
    for (let x = -0.98; x < 1; x += 0.07) k.boxOn('satin', x, 0, 0.02, 0.045, 2.95, 0.04, '#8a5a34');
    for (const s of [-1, 1]) {
      const a = s < 0 ? -2.72 : 1.08,
        b = a + 1.64,
        pal =
          s < 0
            ? ['#c8102e', '#e5097f', '#ff8a1c', '#ffd21a', '#7a1450', '#2f9a35', '#0a7f8f', '#f4efe0']
            : ['#1b4da1', '#33506e', '#1b1b1b', '#9aa7b5', '#f4f4f4', '#8a5a34', '#5b6b3a', '#b9c7d6'];
      rack(k, a, b, 2.1, 0.84, pal);
      rack(k, a, b, 1.08, 0.8, pal);
      shelves(k, (a + b) / 2, 1.68, [2.32], 0.4);
      for (let x = a + 0.18; x < b; x += 0.32) foldStack(k, x, 2.32, 0.2, Math.floor(rnd(4, 8)), pick(pal), 0.27);
      for (const x of [a - 0.02, b + 0.02]) k.boxOn('satin', x, 0, 0.22, 0.03, 2.7, 0.44, '#d9d0bf');
      k.strip((a + b) / 2, 2.27, 0.42, 1.6, '#fff1d6', 5);
      k.glowAt((a + b) / 2, 2.2, 0.75, '#fff0d8', 1.1);
    }
    [
      ['kurta', -0.65, '#b32457'],
      ['kurta', 0, '#e09a1c'],
      ['kurta', 0.65, '#0a7f8f'],
    ].forEach(([g, x, c]) => {
      k.add(g, 'cloth', x, 2.36, 0.1, 0.82, 1.0, 0.9, c);
      k.add('tor2', 'metal', x, 2.41, 0.12, 0.05, 0.07, 0.05, '#ddd');
      for (let i = 0; i < 12; i++)
        k.add('sph', 'gold', x, 2.285 - i * 0.043, 0.19 - i * 0.001, 0.013, 0.013, 0.013, '#e8c05a');
      for (let i = 0; i < 17; i++)
        k.add('soft', 'gold', x + (i - 8) * 0.0262, 1.41, 0.13, 0.017, 0.03, 0.012, '#e8c05a');
    });
    shelves(k, 0, 1.96, [0.95, 0.55], 0.36, '#e9e2d4');
    for (const y of [0.95, 0.55])
      for (let i = 0; i < 6; i++)
        foldStack(k, -0.8 + i * 0.32, y, 0.19, Math.floor(rnd(4, 8)), PAL[(i * 3 + (y > 0.8 ? 1 : 6)) % 16], 0.27);
    k.boxOn('satin', 0, 0, 0.18, 1.96, 0.5, 0.36, '#caa77c');
    k.boxOn('satin', 0, 0.72, 1.5, 1.7, 0.05, 0.8, '#f4efe6');
    for (const x of [-0.78, 0.78]) for (const z of [1.16, 1.84]) k.boxOn('metal', x, 0, z, 0.04, 0.72, 0.04, '#333');
    for (let i = 0; i < 10; i++)
      foldStack(
        k,
        -0.66 + (i % 5) * 0.33,
        0.77,
        1.3 + (i > 4) * 0.4,
        Math.floor(rnd(3, 7)),
        PAL[(i * 5) % 16],
        0.28,
        0.34,
      );
    for (const [x, c, ry] of [
      [-1.42, '#c2185b', 0.35],
      [1.42, '#1b7a5a', -0.35],
    ]) {
      armsDown(k, await k.put('mannequin', x, 0.06, 1.2, 1.74, ry, { tint: '#e2d8ca', plain: 0.35 }));
      k.add('dress', 'cloth', x, 0.86, 1.215, 1.06, 1.06, 1.62, c, ry);
      for (let i = 0; i < 40; i++) {
        const a = (i * TAU) / 40;
        k.add(
          'sph',
          'gold',
          x + Math.cos(a) * 0.287,
          0.425,
          1.215 + Math.sin(a) * 0.325,
          0.022,
          0.022,
          0.022,
          '#f0c65a',
        );
      }
      k.add('cyl', 'satin', x, 0.03, 1.2, 0.62, 0.06, 0.62, '#f4efe6');
    }
    k.panel(
      0,
      2.68,
      0.1,
      1.3,
      0.24,
      (g, w, h) => {
        g.fillStyle = '#c8102e';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'सेल! ५०% पर्यंत*', w / 2, h * 0.55, 62, 'mukta8', '#fff');
      },
      { emit: 1.5 },
    );
    for (const x of [-1.8, 0, 1.8]) for (const z of [0.9, 2.2]) k.lamp(x, z, 0.3, 0.3);
    return { exp: 0.86 };
  },
  shoes: async (k) => {
    k.shell({
      floor: k.tile('#d9d2c4', '#d2cabb', '#b9b1a1', 1, '#9a8f7c'),
      wall: '#f2ede4',
      back: '#3a3f47',
      skirt: '#222',
    });
    const sn = ['#ffffff', '#ff7a5a', '#ffe14d', '#7dd6ff', '#b0ff8a', '#ffb0d8', '#555555', '#d9b0ff'];
    for (const [cx, w] of [
      [-1.75, 1.9],
      [0.05, 1.5],
    ]) {
      const ys = [0.52, 0.86, 1.2, 1.54, 1.88, 2.22];
      shelves(k, cx, w, ys, 0.32, '#f4efe6');
      for (const s of [-1, 1]) k.boxOn('satin', cx + s * (w / 2 + 0.015), 0, 0.17, 0.03, 2.6, 0.34, '#f4efe6');
      k.boxOn('satin', cx, 2.52, 0.17, w + 0.06, 0.08, 0.34, '#f4efe6');
      k.glowAt(cx, 1.4, 0.75, '#fff0d8', 1.2);
      for (const y of ys)
        for (let x = cx - w / 2 + 0.16; x < cx + w / 2 - 0.1; x += 0.3) {
          const id = y > 1.8 ? 'sneaker2' : y > 0.9 ? 'sneaker' : 'sandal',
            c = pick(sn);
          for (const d of [-0.055, 0.055])
            await k.put(id, x + d, y, 0.17, 0.27, 0.16 + d + (id === 'sandal' ? 0 : 0), { by: 'x', tint: c });
        }
    }
    for (let i = 0; i < 26; i++)
      k.boxOn(pick(k.packs), -2.62 + (i % 13) * 0.275, i < 13 ? 0.02 : 0.16, 0.2, 0.26, 0.13, 0.3, '#ffffff');
    shelves(k, 1.88, 1.7, [0.95, 1.5, 2.05], 0.36, '#f4efe6');
    for (const s of [-1, 1]) k.boxOn('satin', 1.88 + s * 0.87, 0, 0.18, 0.03, 2.6, 0.36, '#f4efe6');
    k.glowAt(1.9, 1.5, 0.8, '#fff0d8', 1.1);
    for (const y of [0.95, 1.5, 2.05])
      for (let i = 0; i < 4; i++) {
        const x = 1.26 + i * 0.41,
          c = pick(PAL),
          h = rnd(0.22, 0.3);
        k.add('soft', 'satin', x, y + h / 2, 0.19, 0.31, h, 0.15, c);
        k.add('half', 'satin', x, y + h - 0.01, 0.19, 0.17, 0.24, 0.17, dark(c, 0.35));
        k.add('soft', 'gold', x, y + h * 0.62, 0.27, 0.04, 0.03, 0.012, '#e8c05a');
        k.add('soft', 'satin', x, y + h * 0.82, 0.2, 0.318, h * 0.3, 0.156, dark(c, 0.22));
      }
    for (let i = 0; i < 3; i++) {
      const c = ['#c8102e', '#33506e', '#e0a030'][i],
        x = 1.3 + i * 0.55;
      k.add('soft', 'gloss', x, 0.44, 0.3, 0.4, 0.62, 0.26, c);
      for (let j = -1; j < 2; j++) k.boxOn('satin', x + j * 0.1, 0.17, 0.435, 0.02, 0.54, 0.01, dark(c, 0.3));
      k.boxOn('metal', x, 0.75, 0.22, 0.2, 0.14, 0.02, '#ccc');
      for (const s of [-1, 1]) k.add('sph', 'satin', x + s * 0.15, 0.07, 0.3, 0.08, 0.08, 0.08, '#111');
    }
    k.add('soft', 'satin', -0.6, 0.4, 1.75, 1.5, 0.14, 0.46, '#7a2a1a');
    for (const x of [-1.2, 0]) k.boxOn('metal', x, 0, 1.75, 0.05, 0.34, 0.36, '#444');
    await k.put('sneaker', -0.25, 0, 2.0, 0.3, 1, { by: 'x' });
    k.boxOn('glass', 0, 0, 0, 0.01, 0.01, 0.01, '#fff');
    k.panel(
      0.05,
      2.72,
      0.36,
      1.4,
      0.22,
      (g, w, h) => {
        g.fillStyle = '#ffd21a';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'डावा-उजवा एकत्रच मिळेल', w / 2, h * 0.55, 44, 'mukta8', '#111');
      },
      { emit: 1.3 },
    );
    for (const x of [-1.8, 0, 1.8]) for (const z of [1, 2.3]) k.lamp(x, z, 0.6, 0.14);
    return { exp: 1 };
  },
  cafe: async (k) => {
    const brick = k.canvas(512, 512, (g, w) => {
      g.fillStyle = '#2a1a14';
      g.fillRect(0, 0, w, w);
      for (let r = 0; r < 16; r++)
        for (let c = -1; c < 5; c++) {
          g.fillStyle = mix('#8a4a34', pick(['#000000', '#c98a6a', '#5a2a1a']), rnd(0.3));
          g.fillRect(c * 128 + (r % 2) * 64 + 2, r * 32 + 2, 124, 28);
        }
    });
    k.shell({
      floor: k.planks('#6b4a30'),
      tile: 1.4,
      floorRough: 0.32,
      wall: '#d9cdb8',
      back: brick,
      wtile: 1.3,
      ceil: '#2a2622',
    });
    k.boxOn('satin', 0.2, 0, 1.0, 4.4, 0.98, 0.6, '#5a3a24');
    for (let x = -1.96; x < 2.4; x += 0.09) k.boxOn('satin', x, 0.06, 1.31, 0.055, 0.86, 0.025, '#a8794c');
    k.boxOn('gloss', 0.2, 0.98, 1.0, 4.5, 0.05, 0.72, '#efe9dd');
    k.boxOn('metal', -0.9, 1.03, 0.92, 0.78, 0.42, 0.46, '#d9dcdd', 0, 'soft');
    k.boxOn('satin', -0.9, 1.12, 1.16, 0.66, 0.16, 0.03, '#1a1a1a');
    for (const x of [-1.1, -0.9, -0.7]) {
      k.add('cyl', 'metal', x, 1.3, 1.18, 0.07, 0.07, 0.07, '#bbb');
      k.add('cyl', 'satin', x, 1.27, 1.27, 0.03, 0.16, 0.03, '#2a1a10', 0, Math.PI / 2);
      k.add('cup', 'gloss', x, 1.09, 1.2, 0.07, 0.06, 0.07, '#fff');
    }
    for (let i = 0; i < 14; i++)
      k.add('cup', 'gloss', -1.2 + (i % 7) * 0.1, 1.48 + (i > 6) * 0.055, 0.9, 0.085, 0.06, 0.085, '#ffffff');
    for (const x of [-0.45, -0.3]) {
      k.add('cone', 'metal', x, 1.1, 0.95, 0.11, 0.14, 0.11, '#333');
      k.add('cone', 'jar', x, 1.32, 0.95, 0.15, -0.24, 0.15, '#fff');
      k.add('cone', 'matte', x, 1.3, 0.95, 0.13, -0.18, 0.13, '#3a1d0e');
    }
    k.boxOn('glass', 1.35, 1.03, 1.0, 1.3, 0.44, 0.5, '#dff');
    k.boxOn('metal', 1.35, 1.46, 1.0, 1.32, 0.02, 0.52, '#ddd');
    k.boxOn('glass', 1.35, 1.24, 1.0, 1.28, 0.01, 0.46, '#dff');
    k.strip(1.35, 1.45, 1.2, 1.24, '#ffe6b8', 6);
    k.glowAt(1.35, 1.38, 1.1, '#ffe0a8', 0.5, 1);
    await k.put('strawberry_chocolate_cake', 0.9, 1.04, 1.02, 0.3, 0, { by: 'x' });
    await k.put('carrot_cake', 1.35, 1.04, 1.02, 0.3, 0.4, { by: 'x' });
    for (let i = 0; i < 16; i++)
      k.add(
        'soft',
        'satin',
        0.82 + (i % 8) * 0.15,
        1.285,
        0.92 + (i > 7) * 0.16,
        0.1,
        0.06,
        0.1,
        pick(['#d9953c', '#b5682c', '#8a4a1c', '#f0d0a0']),
      );
    for (let i = 0; i < 6; i++)
      k.add('sph', 'satin', 1.7 + (i % 3) * 0.1, 1.09, 0.95 + (i > 2) * 0.12, 0.1, 0.07, 0.1, '#c98a3a');
    shelves(k, -1.7, 1.7, [1.62, 1.98], 0.26, '#7a4a26');
    jars(k, -2.4, -1.4, 1.62, 0.13, 0.24, ['#3a1d0e', '#5a2c14', '#8a5a34', '#2a140a']);
    for (let i = 0; i < 9; i++)
      k.add(
        'cup',
        'gloss',
        -2.42 + i * 0.18,
        2.02,
        0.13,
        0.1,
        0.085,
        0.1,
        pick(['#fff', '#c8102e', '#0b5d3b', '#ffd21a']),
      );
    for (const x of [-1.24, -1.04]) await k.put('tea_set_01', x - 0.02, 1.62, 0.13, 0.18, 0.3, { by: 'x' });
    [
      [-0.35, 'गरम', ['कटिंग ₹२०', 'फिल्टर ₹४५', 'लाटे ₹१८०', 'कॅपे-चिनू ₹१९०']],
      [0.75, 'थंड', ['कोल्ड कॉफी ₹१६०', 'मस्तानी ₹१९०', 'ताक ₹३०', 'पाणी: मागा']],
      [1.85, 'खायला', ['बन मस्का ₹६०', 'खारी ₹४०', 'सँडविच ₹१२०', 'टोमणे: मोफत']],
    ].forEach(([x, t, a]) =>
      k.panel(
        x,
        2.08,
        0.06,
        1.02,
        0.74,
        (g, w, h) => {
          g.fillStyle = '#16130f';
          g.fillRect(0, 0, w, h);
          k.txt(g, t, w / 2, 46, 60, 'baloo8', '#ffcf7a');
          a.forEach((s, i) => k.txt(g, s, 40, 120 + i * 66, 46, 'kalam', '#fff6e4', 'left', w - 70));
        },
        { emit: 0.95, frame: '#8a5a34' },
      ),
    );
    for (const x of [-1.6, -0.4, 0.8, 2]) {
      await k.put('hanging_industrial_lamp', x, 2.95, 1.25, 0.75, 0, { hang: 1 });
      k.add('sph', 'emit', x, 2.25, 1.25, 0.1, 0.1, 0.1, '#ffcf8a', 0, 0, 0, 9);
      k.lamp(x, 1.25, 0.16, 0.16, '#ffd9a0', 1, 2.2);
    }
    for (const x of [-1.5, -0.55, 0.4]) await k.put('bar_chair_round_01', x, 0, 1.75, 0.76);
    await k.put('potted_plant_01', 2.45, 0, 1.55, 1.1);
    await k.put('CashRegister_01', 0.28, 1.03, 1.0, 0.3, 0);
    k.lamp(-1.5, 2.6, 0.5, 0.5, '#ffe2b8', 0.8);
    k.lamp(1.5, 2.6, 0.5, 0.5, '#ffe2b8', 0.8);
    return { exp: 1.2, fill: 0.7, fillc: '#ffd9a8', amb: 0.25 };
  },
  restaurant: async (k) => {
    k.shell({
      floor: k.tile('#c9bfae', '#c2b7a4', '#9a8f7c', 1, '#7a6f5c'),
      wall: k.tile('#f4f1e8', '#efece2', '#cfcabd', 2),
      wallRough: 0.25,
      wtile: 0.5,
    });
    k.boxOn('gloss', 0, 0.95, 0.006, 5.7, 0.06, 0.012, '#a81e1e');
    k.boxOn('gloss', 0, 0, 0.004, 5.7, 0.95, 0.008, '#7f9f8a');
    // serving hatch into a bright kitchen
    k.boxOn('satin', 0.1, 1.05, 0.02, 1.7, 0.95, 0.03, '#1b1b1b');
    k.panel(
      0.1,
      1.52,
      0.045,
      1.6,
      0.86,
      (g, w, h) => {
        const a = g.createLinearGradient(0, 0, 0, h);
        a.addColorStop(0, '#e9f0ea');
        a.addColorStop(1, '#93a39a');
        g.fillStyle = a;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(80,100,90,.35)';
        for (let i = 0; i < 14; i++) {
          g.beginPath();
          g.moveTo(0, i * 24);
          g.lineTo(w, i * 24);
          g.moveTo(i * 40, 0);
          g.lineTo(i * 40, h);
          g.stroke();
        }
      },
      { emit: 0.9 },
    );
    k.strip(0.1, 1.93, 0.1, 1.3, '#f4fff8', 7, 0.025, 0.03);
    k.glowAt(0.1, 1.75, 0.3, '#f0fff4', 0.8, 1.5);
    k.boxOn('metal', 0.1, 1.03, 0.16, 1.8, 0.03, 0.34, '#cfd4d6');
    for (let i = 0; i < 5; i++) {
      const x = -0.6 + i * 0.33;
      k.add('cyl', 'metal', x, 1.13 + (i % 2) * 0.03, 0.13, 0.25, 0.16 + (i % 2) * 0.06, 0.25, '#d0d5d8');
      k.add('dome', 'metal', x, 1.21 + (i % 2) * 0.06, 0.13, 0.26, 0.1, 0.26, '#e0e4e6');
      k.add('sph', 'satin', x, 1.27 + (i % 2) * 0.06, 0.13, 0.03, 0.03, 0.03, '#111');
    }
    for (let i = 0; i < 9; i++) k.add('cyl', 'metal', 0.8, 1.07 + i * 0.012, 0.2, 0.24, 0.008, 0.24, '#d9dde0');
    for (let i = 0; i < 7; i++) {
      k.add('cyl', 'metal', -0.5 + i * 0.2, 1.82, 0.1, 0.012, 0.2, 0.012, '#ccc');
      k.add('sph', 'metal', -0.5 + i * 0.2, 1.7, 0.1, 0.08, 0.05, 0.08, '#ccc');
    }
    k.panel(
      -1.72,
      1.98,
      0.03,
      1.42,
      1.2,
      (g, w, h) => {
        g.fillStyle = '#14301f';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'आजचा मेनू', w / 2, 46, 64, 'kalam', '#ffe14d');
        [
          ['मिसळ पाव', '८०'],
          ['पिठलं भाकरी', '१२०'],
          ['साबुदाणा खिचडी', '७०'],
          ['राईस प्लेट', '१५०'],
          ['मटकी उसळ', '६०'],
          ['ताक', '२५'],
        ].forEach(([a, b], i) => {
          k.txt(g, a, 30, 112 + i * 47, 38, 'kalam', '#fff', 'left');
          k.txt(g, '₹' + b, w - 28, 112 + i * 47, 38, 'kalam', '#ffd9a0', 'right');
        });
        k.txt(g, 'जादा चटणी मागू नये.', w / 2, h - 26, 34, 'kalam', '#ff9a86');
      },
      { frame: '#8a5a34' },
    );
    devhara(k, 1.45, 2.3, 0);
    calendar(k, 2.05, 1.75, 0);
    await k.put('wall_clock', 1.45, 1.66, 0.04, 0.34, 0);
    k.panel(2.05, 2.36, 0.02, 0.7, 0.26, (g, w, h) => {
      g.fillStyle = '#c8102e';
      g.fillRect(0, 0, w, h);
      k.txt(g, 'उधारी बंद', w / 2, h * 0.55, 112, 'mukta8', '#fff');
    });
    for (const [x, z] of [
      [-1.75, 1.0],
      [-0.05, 1.25],
      [1.7, 1.0],
    ]) {
      k.boxOn('metal', x, 0.73, z, 1.15, 0.035, 0.68, '#cfd4d6');
      k.boxOn('metal', x, 0.69, z, 1.1, 0.04, 0.62, '#99a0a4');
      for (const a of [-0.5, 0.5])
        for (const b of [-0.28, 0.28]) k.boxOn('metal', x + a, 0, z + b, 0.035, 0.7, 0.035, '#a9b0b4');
      for (let i = 0; i < 4; i++) {
        const a = x - 0.38 + (i % 2) * 0.72,
          b = z - 0.16 + (i > 1) * 0.34;
        k.add('cup', 'metal', a, 0.82, b, 0.075, 0.11, 0.075, '#dfe3e5');
      }
      k.add('cyl', 'metal', x - 0.1, 0.77, z + 0.06, 0.34, 0.015, 0.34, '#e6e9ea');
      for (const [p, q, c] of [
        [-0.18, 0.02, '#b5320b'],
        [-0.03, 0.1, '#ffce5a'],
        [-0.1, -0.04, '#f6f2e4'],
      ])
        (k.add('cup', 'metal', x + p, 0.79, z + q, 0.1, 0.035, 0.1, '#e6e9ea'),
          k.add('cyl', 'matte', x + p, 0.803, z + q, 0.085, 0.012, 0.085, c));
      k.add('jar', 'satin', x + 0.22, 0.765, z - 0.1, 0.09, 0.2, 0.09, '#e01f1f');
      k.boxOn('satin', x + 0.36, 0.765, z + 0.05, 0.12, 0.09, 0.08, '#1b7a4a');
      await k.put('jug_01', x + 0.02, 0.765, z - 0.2, 0.22, 1);
    }
    for (const [x, z, a] of [
      [-2.25, 1.75, 3.4],
      [-1.3, 1.8, 2.9],
      [0.35, 2.05, 3.1],
      [1.35, 1.8, 3.3],
      [2.2, 1.75, 2.8],
    ])
      await k.put('plastic_monobloc_chair_01', x, 0, z, 0.84, a, { tint: '#b5322a' });
    await fan(k, -0.9, 1.5);
    await fan(k, 1.2, 1.5);
    for (const x of [-1.5, 0.9]) for (const z of [0.7, 2.4]) k.lamp(x, z, 1.2, 0.05, '#f4fbff', 1, 2.86);
    return { exp: 0.76, fillc: '#f4f8ff' };
  },
  electronics: async (k) => {
    k.shell({ floor: k.tile('#e6e6e4', '#e2e2e0', '#c4c4c2', 1), wall: '#e9edf2', back: '#23272e' });
    const scr = [
      ['#1b6ad6', '#8fe0ff', '#ffe14d'],
      ['#e5097f', '#ff8a1c', '#ffe14d'],
      ['#0f6b34', '#b9f08a', '#fff'],
      ['#5a2496', '#ff7cb8', '#46f0ff'],
      ['#c8102e', '#ffb400', '#fff'],
      ['#0a7f8f', '#fff', '#ff7a14'],
    ];
    const tv = (x, y, w, i) => {
      const h = w * 0.5625;
      k.boxOn('satin', x, y, 0.05, w + 0.03, h + 0.03, 0.05, '#0a0a0a');
      k.panel(
        x,
        y + h / 2 + 0.015,
        0.08,
        w,
        h,
        (g, W, H) => {
          const [a, b, c] = scr[i % 6],
            q = g.createLinearGradient(0, 0, W, H);
          q.addColorStop(0, a);
          q.addColorStop(1, b);
          g.fillStyle = q;
          g.fillRect(0, 0, W, H);
          g.fillStyle = c;
          g.globalAlpha = 0.9;
          if (i % 3 === 0) {
            g.beginPath();
            g.arc(W * 0.72, H * 0.32, H * 0.17, 0, TAU);
            g.fill();
            g.fillStyle = dark(a, 0.4);
            g.beginPath();
            g.moveTo(0, H);
            g.lineTo(W * 0.24, H * 0.45);
            g.lineTo(W * 0.42, H * 0.7);
            g.lineTo(W * 0.62, H * 0.38);
            g.lineTo(W, H);
            g.fill();
          } else if (i % 3 === 1)
            for (let j = 0; j < 40; j++) {
              g.beginPath();
              g.fillStyle = pick([c, b, '#fff', a]);
              g.arc(rnd(W), rnd(H), rnd(8, 60), 0, TAU);
              g.globalAlpha = 0.5;
              g.fill();
            }
          else
            for (let j = 0; j < 9; j++) {
              g.beginPath();
              g.moveTo(0, (H * j) / 8);
              g.bezierCurveTo(W * 0.3, (H * j) / 8 - 90, W * 0.6, (H * j) / 8 + 90, W, (H * j) / 8);
              g.lineWidth = 14;
              g.strokeStyle = [c, b, '#fff'][j % 3];
              g.globalAlpha = 0.6;
              g.stroke();
            }
          g.globalAlpha = 1;
        },
        { emit: 1.35 },
      );
      k.glowAt(x, y + h / 2, 0.5, scr[i % 6][0], 0.35, 1.4);
    };
    tv(-1.95, 1.75, 1.35, 0);
    tv(-0.45, 1.75, 1.35, 1);
    tv(1.05, 1.75, 1.35, 2);
    tv(-1.95, 0.9, 1.2, 3);
    tv(-0.45, 0.9, 1.2, 4);
    tv(1.05, 0.9, 1.2, 5);
    shelves(k, 2.3, 0.95, [0.6, 1.1, 1.6, 2.1], 0.32, '#f4f4f4', '#dff0ff');
    for (const y of [0.6, 1.1, 1.6, 2.1])
      for (let i = 0; i < 4; i++)
        y > 1.5
          ? k.boxOn(pick(k.packs), 1.98 + i * 0.2, y, 0.16, 0.17, 0.3, 0.2, '#fff')
          : (k.boxOn('satin', 2.0 + i * 0.22, y, 0.16, 0.17, 0.3, 0.2, '#17181b', 0, 'soft'),
            k.add('cyl', 'metal', 2.0 + i * 0.22, y + 0.1, 0.262, 0.12, 0.01, 0.12, '#444', 0, Math.PI / 2),
            k.add('cyl', 'metal', 2.0 + i * 0.22, y + 0.23, 0.262, 0.06, 0.01, 0.06, '#444', 0, Math.PI / 2));
    k.boxOn('satin', -0.45, 0, 0.22, 4.4, 0.62, 0.4, '#f4f4f4');
    for (let i = 0; i < 12; i++) k.boxOn(k.packs[i % 14], -2.4 + i * 0.36, 0.62, 0.24, 0.3, 0.2, 0.26, '#fff');
    for (const x of [-1.55, 0.35]) {
      k.boxOn('gloss', x, 0.86, 1.45, 1.6, 0.05, 0.66, '#f8f8f8');
      k.boxOn('satin', x, 0, 1.45, 1.4, 0.86, 0.5, '#e2e4e8');
      k.strip(x, 0.84, 1.71, 1.4, '#9fd4ff', 4);
      for (let i = 0; i < 12; i++) {
        const px = x - 0.66 + (i % 6) * 0.265,
          pz = 1.3 + (i > 5) * 0.28;
        k.add('soft', 'satin', px, 0.95, pz, 0.085, 0.17, 0.02, '#15161a', 0, -0.42);
        const c = scr[(i + (x > 0) * 2) % 6][0];
        k.add('box', 'emit', px, 0.952, pz + 0.0115, 0.074, 0.152, 0.004, lite(c, 0.35), 0, -0.42, 0, 1.5);
        k.boxOn('metal', px, 0.91, pz - 0.05, 0.05, 0.06, 0.05, '#bbb');
      }
    }
    await k.put('CashRegister_01', 2.1, 0.9, 1.4, 0.3, -0.2);
    k.boxOn('satin', 2.1, 0, 1.4, 0.9, 0.9, 0.55, '#c4122f');
    k.panel(
      -0.45,
      2.72,
      0.06,
      2.4,
      0.26,
      (g, w, h) => {
        g.fillStyle = '#c4122f';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'हात लावू नये · भाव विचारा · EMI आहे', w / 2, h * 0.55, 36, 'mukta8', '#fff');
      },
      { emit: 1.3 },
    );
    for (const x of [-1.9, 0, 1.9]) for (const z of [1, 2.4]) k.lamp(x, z, 0.6, 0.6, '#f2f8ff');
    return { exp: 0.88, fillc: '#eef5ff', amb: 0.3 };
  },
  books: async (k) => {
    k.shell({ floor: k.planks('#8a5f3a'), tile: 1.2, floorRough: 0.35, wall: '#e9dcc0' });
    const row = (x0, x1, y, z, hmax) => {
      let x = x0,
        c = pick(PAL),
        run = 0,
        hh = 0.2;
      while (x < x1 - 0.02) {
        if (run-- <= 0) {
          c = mix(pick(PAL), '#7a5a3a', rnd(0.35));
          run = Math.floor(rnd(1, 7));
          hh = rnd(0.62, 0.95) * hmax;
        }
        const t = rnd(0.014, 0.042);
        if (rnd() < 0.035) {
          x += rnd(0.02, 0.07);
          continue;
        }
        const d = rnd(0.14, 0.19);
        k.boxOn('satin', x + t / 2, y, z + rnd(-0.012, 0.004), t * 0.94, hh, d, c, 0);
        k.boxOn(
          'satin',
          x + t / 2,
          y + hh * 0.72,
          z + d / 2 - 0.008,
          t * 0.7,
          hh * 0.1,
          0.012,
          lum(c) > 0.5 ? '#5a2408' : '#f0d890',
        );
        x += t;
      }
    };
    for (const [cx, w] of [
      [-2.1, 1.3],
      [-0.7, 1.3],
      [0.7, 1.3],
      [2.1, 1.3],
    ]) {
      k.boxOn('satin', cx, 0, 0.02, w + 0.06, 2.6, 0.03, '#4a2a14');
      for (const s of [-1, 1]) k.boxOn('satin', cx + s * (w / 2 + 0.02), 0, 0.14, 0.035, 2.62, 0.28, '#6b3f20');
      k.boxOn('satin', cx, 2.6, 0.14, w + 0.1, 0.06, 0.3, '#6b3f20');
      for (let i = 0; i < 7; i++) {
        const y = 0.12 + i * 0.355;
        k.boxOn('satin', cx, y - 0.025, 0.14, w, 0.025, 0.26, '#7a4a26');
        row(cx - w / 2 + 0.02, cx + w / 2 - 0.02, y, 0.16, 0.31);
        k.strip(cx, y + 0.325, 0.262, w - 0.04, '#ffe2b0', 1.8, 0.006, 0.01);
      }
    }
    ['कथा-कादंबरी', 'कविता', 'इतिहास', 'स्पर्धा परीक्षा'].forEach((t, i) =>
      k.panel(
        -2.1 + i * 1.4,
        2.76,
        0.2,
        1.05,
        0.19,
        (g, w, h) => {
          g.fillStyle = '#6a1b10';
          g.fillRect(0, 0, w, h);
          k.txt(g, t, w / 2, h * 0.56, 60, 'mukta8', '#ffe9b0');
        },
        { emit: 1 },
      ),
    );
    k.boxOn('satin', -0.2, 0.74, 1.45, 2.6, 0.05, 0.8, '#8a5a34');
    for (const x of [-1.4, 1.0]) for (const z of [1.12, 1.78]) k.boxOn('satin', x, 0, z, 0.06, 0.74, 0.06, '#5a3318');
    for (let i = 0; i < 16; i++) {
      const x = -1.33 + (i % 8) * 0.325,
        z = 1.27 + (i > 7) * 0.36;
      let y = 0.79;
      const n = Math.floor(rnd(2, 8));
      for (let j = 0; j < n; j++) {
        const h = rnd(0.016, 0.035);
        k.boxOn('satin', x + rnd(-0.01, 0.01), y, z, 0.19, h, 0.26, mix(pick(PAL), '#ffffff', 0.1), rnd(-0.12, 0.12));
        y += h;
      }
      k.boxOn(pick(k.packs), x, y, z, 0.185, 0.008, 0.25, '#fff', rnd(-0.1, 0.1));
    }
    await k.put('metal_stool_01', 1.65, 0, 1.5, 0.5, 0.4);
    await k.put('book_encyclopedia_set_01', 1.65, 0.5, 1.5, 0.24, 0.3);
    await k.put('potted_plant_02', 2.4, 0, 1.3, 0.9);
    for (const s of [-1, 1]) k.add('box', 'satin', -1.95 + s * 0.19, 1.2, 0.52, 0.04, 2.5, 0.06, '#a8763f', 0, -0.12);
    for (let i = 0; i < 8; i++)
      k.add('box', 'satin', -1.95, 0.2 + i * 0.29, 0.64 - i * 0.034, 0.38, 0.03, 0.07, '#a8763f');
    for (const x of [-1.9, 0, 1.9]) for (const z of [0.95, 2.3]) k.lamp(x, z, 1.1, 0.1, '#fff0d8');
    await fan(k, 0.9, 1.7);
    return { exp: 0.9, fill: 1.2, fillc: '#ffecd0' };
  },
  medical: async (k) => {
    k.shell({ floor: k.tile('#eef1f1', '#e8ecec', '#c9d0d0', 1), wall: '#f4f8f6', back: '#dfeee6' });
    for (const [cx, w] of [
      [-1.95, 1.5],
      [-0.38, 1.5],
      [1.2, 1.5],
    ]) {
      shelves(k, cx, w, [0.95, 1.2, 1.45, 1.7, 1.95, 2.2, 2.45], 0.28, '#fafcfb', '#f0fff8');
      for (const s of [-1, 1]) k.boxOn('satin', cx + s * (w / 2 + 0.015), 0, 0.15, 0.025, 2.7, 0.3, '#fafcfb');
      k.boxOn('satin', cx, 0, 0.15, w, 0.9, 0.3, '#cfe3d9');
      k.glowAt(cx, 1.7, 0.75, '#f0fff8', 0.9);
      for (const y of [0.95, 1.2, 1.45, 1.7, 1.95, 2.2, 2.45]) {
        let x = cx - w / 2 + 0.05;
        while (x < cx + w / 2 - 0.06) {
          const kind = rnd(),
            n = Math.floor(rnd(2, 5)),
            c = pick(['#ffffff', '#ffffff', '#e8f4ff', '#fff2d6', '#ffe0e6', '#dff6e4']),
            ac = pick(['#c8102e', '#1b4da1', '#0f8a4a', '#ff8a1c', '#7a2aa0', '#0a7f8f']);
          if (kind < 0.72) {
            const wv = rnd(0.05, 0.09),
              h = rnd(0.05, 0.1),
              lay = Math.max(1, Math.floor(rnd(1, 0.19 / h)));
            for (let i = 0; i < n && x < cx + w / 2 - 0.06; i++) {
              for (let j = 0; j < lay; j++) {
                k.boxOn('satin', x, y + j * h, 0.17, wv * 0.95, h * 0.96, 0.13, c);
                k.boxOn('satin', x, y + j * h + h * 0.3, 0.2365, wv * 0.95, h * 0.32, 0.003, ac);
              }
              x += wv;
            }
          } else
            for (let i = 0; i < n && x < cx + w / 2 - 0.06; i++) {
              k.add(
                'bottle',
                'gloss',
                x + 0.01,
                y,
                0.18,
                0.062,
                rnd(0.13, 0.19),
                0.062,
                pick(['#7a3a10', '#8a4a14', '#f4f4f4', '#2f7a4a']),
              );
              k.add('cyl', 'satin', x + 0.01, y + 0.07, 0.18, 0.064, 0.06, 0.064, ac);
              x += 0.07;
            }
          x += rnd(0.012, 0.05);
        }
      }
    }
    k.boxOn('metal', 2.4, 0, 0.34, 0.78, 2.0, 0.6, '#dfe4e6', 0, 'soft');
    k.boxOn('glass', 2.4, 0.2, 0.66, 0.66, 1.6, 0.01, '#e8ffff');
    k.boxOn('satin', 2.4, 0.2, 0.6, 0.66, 1.6, 0.06, '#c4dfe6');
    for (const y of [0.25, 0.65, 1.05, 1.45]) {
      for (let i = 0; i < 6; i++)
        k.boxOn(
          'satin',
          2.14 + i * 0.105,
          y,
          0.65,
          0.085,
          rnd(0.12, 0.24),
          0.05,
          pick(['#fff', '#d6ecff', '#ffe9ee', '#1b9ad6']),
        );
    }
    k.strip(2.4, 1.83, 0.66, 0.6, '#dff6ff', 6);
    counterGlass(k, -0.5, 1.35, 3.7, 1.05, 0.55, '#0f8a4a', { top: '#f4f8f6' });
    for (let i = 0; i < 30; i++)
      k.boxOn(pick(k.packs), -2.2 + (i % 15) * 0.245, i < 15 ? 0.45 : 0.74, 1.42, 0.19, rnd(0.12, 0.2), 0.12, '#fff');
    await k.put('CashRegister_01', 0.8, 1.06, 1.3, 0.3, 0.15);
    jars(k, -2.2, -1.5, 1.06, 1.35, 0.2, ['#ff8a1c', '#c8102e', '#ffd21a', '#7dd36a'], 0.15);
    k.panel(-1.05, 1.27, 1.5, 0.5, 0.36, (g, w, h) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c8102e';
      g.lineWidth = 16;
      g.strokeRect(8, 8, w - 16, h - 16);
      k.txt(g, 'प्रिस्क्रिप्शन दाखवा.', w / 2, h * 0.32, 58, 'mukta8', '#c8102e', 'center', w - 50);
      k.txt(g, 'अंदाज चालत नाही.', w / 2, h * 0.68, 62, 'mukta8', '#0b4a8f', 'center', w - 50);
    });
    for (const [x, y] of [[-0.38, 2.68]]) {
      k.add('box', 'emit', x, y, 0.32, 0.26, 0.08, 0.04, '#2dff7a', 0, 0, 0, 2.4);
      k.add('box', 'emit', x, y, 0.32, 0.08, 0.24, 0.04, '#2dff7a', 0, 0, 0, 2.4);
      k.glowAt(x, y, 0.6, '#2dff7a', 0.5, 1.6);
    }
    for (const x of [-1.6, 0.2, 2]) for (const z of [0.95, 2.3]) k.lamp(x, z, 0.6, 0.6, '#f4fcff');
    return { exp: 0.62, fillc: '#f2fbff' };
  },
  bank: async (k) => {
    k.shell({ floor: k.tile('#d6d9dc', '#cfd3d6', '#a9afb4', 1, '#8a9096'), wall: '#eef1f4', back: '#e4e9ef' });
    k.boxOn('satin', 0, 2.25, 0.06, 5.7, 0.5, 0.12, '#1b4da1');
    ['रोख भरणा', 'पैसे काढणे', 'जेवणाची सुट्टी'].forEach((t, i) => {
      const x = -1.75 + i * 1.6;
      k.panel(
        x,
        2.5,
        0.13,
        1.3,
        0.3,
        (g, w, h) => {
          g.fillStyle = '#1b4da1';
          g.fillRect(0, 0, w, h);
          k.txt(g, `${'१२३'[i]}  ${t}`, w / 2, h * 0.56, 66, 'mukta8', i > 1 ? '#ffe14d' : '#fff');
        },
        { emit: 1.2 },
      );
      k.boxOn('satin', x, 0, 1.0, 1.52, 1.06, 0.5, '#e9e2d4');
      k.boxOn('satin', x, 0.12, 1.262, 1.4, 0.8, 0.02, '#a8794c');
      k.boxOn('gloss', x, 1.06, 1.0, 1.58, 0.04, 0.6, '#33383e');
      k.boxOn('glass', x, 1.1, 1.05, 1.46, 0.8, 0.01, '#e8ffff');
      k.boxOn('metal', x, 1.9, 1.05, 1.5, 0.03, 0.04, '#cfd4d6');
      for (const s of [-0.75, 0.75]) k.boxOn('metal', x + s, 1.1, 1.05, 0.035, 0.82, 0.04, '#cfd4d6');
      k.boxOn('satin', x - 0.3, 1.1, 0.8, 0.46, 0.34, 0.03, '#17181b', 0.3);
      k.boxOn('satin', x - 0.3, 1.1, 0.8, 0.06, 0.06, 0.1, '#17181b');
      k.add('box', 'emit', x - 0.295, 1.275, 0.818, 0.42, 0.28, 0.004, '#8fc0ff', 0.3, 0, 0, 0.9);
      k.add('soft', 'satin', x + 0.22, 1.42, 0.5, 0.5, 0.66, 0.09, '#16202c');
      k.add('soft', 'cloth', x + 0.22, 1.68, 0.5, 0.4, 0.16, 0.13, '#f1ead8');
      k.add('soft', 'cloth', x + 0.22, 1.5, 0.555, 0.4, 0.4, 0.02, '#f1ead8');
      for (const q of [1.36, 1.4])
        k.add('box', 'cloth', x + 0.22, q, 0.568, 0.4, 0.018, 0.004, ['#c8102e', '#1b7a5a', '#1b4da1'][i]);
      if (i < 1) {
        k.boxOn('metal', x + 0.52, 1.1, 0.8, 0.1, 0.13, 0.1, '#c9d0d4');
      } else if (i < 2) {
        k.panel(x + 0.26, 1.27, 1.07, 0.56, 0.26, (g, w, h) => {
          g.fillStyle = '#fffbe8';
          g.fillRect(0, 0, w, h);
          k.txt(g, '५ मिनिटांत येतो.', w / 2, h * 0.34, 66, 'kalam', '#1b4da1', 'center', w - 30);
          k.txt(g, '(सकाळपासून)', w / 2, h * 0.74, 52, 'kalam', '#c8102e');
        });
      } else
        k.panel(x - 0.28, 1.42, 1.07, 0.6, 0.36, (g, w, h) => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
          k.txt(g, 'लंच टाईम', w / 2, h * 0.34, 104, 'mukta8', '#c8102e');
          k.txt(g, '१ ते ४', w / 2, h * 0.72, 86, 'mukta8', '#1b4da1');
        });
      for (let j = 0; j < 5; j++)
        k.boxOn(
          'matte',
          x + 0.42,
          1.1 + j * 0.02,
          0.92,
          0.22,
          0.018,
          0.3,
          pick(['#fff', '#ffe9b0', '#d6ecff']),
          rnd(-0.2, 0.2),
        );
    });
    k.panel(
      2.42,
      1.75,
      0.03,
      0.78,
      0.56,
      (g, w, h) => {
        g.fillStyle = '#111';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'टोकन क्र.', w / 2, 70, 74, 'mukta8', '#ffb400');
        k.txt(g, '४२०', w / 2, 230, 200, 'mukta8', '#ff3b1f');
        k.txt(g, '(तुमचा: ४९८)', w / 2, 334, 46, 'mukta8', '#ff9a86');
      },
      { emit: 1.8 },
    );
    await k.put('wall_clock', 2.42, 2.2, 0.04, 0.3);
    for (const x of [-1.9, -0.95, 0]) {
      k.add('cyl', 'metal', x, 0.5, 1.95, 0.04, 1, 0.04, '#d9b85a');
      k.add('cyl', 'metal', x, 0.01, 1.95, 0.28, 0.025, 0.28, '#d9b85a');
      k.add('sph', 'metal', x, 1.02, 1.95, 0.07, 0.07, 0.07, '#d9b85a');
    }
    for (const x of [-1.42, -0.47])
      for (let i = 0; i < 12; i++) {
        const u = (i - 5.5) / 6;
        k.add('sph', 'cloth', x + u * 0.47, 0.93 - (1 - u * u) * 0.13, 1.95, 0.085, 0.05, 0.05, '#a81e2e');
      }
    for (let i = 0; i < 3; i++) {
      const x = 1.35 + i * 0.56;
      k.add('soft', 'satin', x, 0.45, 1.75, 0.5, 0.06, 0.46, '#1b4da1');
      k.add('soft', 'satin', x, 0.74, 1.98, 0.5, 0.44, 0.06, '#1b4da1', 0, 0.12);
    }
    k.boxOn('metal', 1.9, 0.36, 1.78, 1.7, 0.05, 0.06, '#888');
    for (const x of [1.2, 2.6]) k.boxOn('metal', x, 0, 1.78, 0.05, 0.38, 0.4, '#888');
    await k.put('potted_plant_04', 2.5, 0, 0.7, 0.9);
    await k.put('potted_plant_01', -2.62, 0, 1.6, 1.0);
    for (const x of [-1.9, 0, 1.9]) for (const z of [0.8, 2.2]) k.lamp(x, z, 0.6, 0.6, '#f4f9ff');
    return { exp: 0.76, fillc: '#f2f7ff' };
  },
  jewel: async (k) => {
    k.shell({
      floor: k.tile('#e9dfcf', '#e2d6c2', '#b9a888', 1, '#a8906a'),
      floorRough: 0.15,
      wall: '#5a0f22',
      back: '#6b1428',
      ceil: '#f4e9d4',
    });
    for (const y of [0.02, 2.62]) k.boxOn('gold', 0, y, 0.03, 5.7, 0.05, 0.05, '#e8c05a');
    const bust = (x, y, z, s, n) => {
      k.add('cone', 'cloth', x, y + 0.16 * s, z, 0.3 * s, 0.32 * s, 0.16 * s, ['#64102c', '#a98a62'][n % 2]);
      k.add('cyl', 'cloth', x, y + 0.36 * s, z, 0.1 * s, 0.16 * s, 0.1 * s, ['#64102c', '#a98a62'][n % 2]);
      for (let q = 0; q < 2 + (n % 2); q++) {
        const rr = (0.085 + q * 0.045) * s,
          m = 16 + q * 6;
        for (let i = 0; i <= m; i++) {
          const a = (Math.PI * i) / m;
          k.add(
            'sph',
            'gold',
            x + Math.cos(a) * rr * 1.02,
            y + (0.36 - Math.sin(a) * (0.1 + q * 0.07)) * s,
            z + (0.052 + Math.sin(a) * (0.02 + q * 0.012)) * s,
            0.017 * s,
            0.017 * s,
            0.017 * s,
            '#ffd24a',
          );
        }
      }
      k.add('sph', 'gold', x, y + (0.11 + (n % 2) * -0.04) * s, z + 0.1 * s, 0.05 * s, 0.06 * s, 0.02 * s, '#ffd24a');
      k.add(
        'sph',
        'gloss',
        x,
        y + (0.11 + (n % 2) * -0.04) * s,
        z + 0.112 * s,
        0.022 * s,
        0.026 * s,
        0.014 * s,
        ['#e01030', '#0d9c63', '#e01030'][n % 3],
      );
    };
    for (let c = 0; c < 5; c++) {
      const cx = -2.24 + c * 1.12;
      k.boxOn('satin', cx, 0.95, 0.03, 1.0, 1.55, 0.04, '#2a0810');
      for (const s of [-1, 1]) k.boxOn('gold', cx + s * 0.51, 0.95, 0.14, 0.025, 1.55, 0.28, '#d9ab49');
      for (const y of [0.95, 1.47, 1.99]) {
        k.boxOn('glass', cx, y, 0.15, 1.0, 0.015, 0.24, '#eff');
        k.boxOn('satin', cx, y - 0.02, 0.15, 1.0, 0.02, 0.24, '#7a2a3a');
        for (const d of [-0.26, 0.26]) bust(cx + d, y, 0.14, 1, c + (y > 1.4) + (d > 0));
        k.strip(cx, y + 0.49, 0.22, 0.9, '#ffe6b0', 7);
      }
      k.boxOn('gold', cx, 2.5, 0.14, 1.05, 0.04, 0.3, '#d9ab49');
      k.glowAt(cx, 2.2, 0.6, '#ffdfa0', 0.7, 1.8);
      k.glowAt(cx, 1.4, 0.6, '#ffdfa0', 0.6, 1.6);
    }
    for (const x of [-1.55, 0.1, 1.75]) {
      counterGlass(k, x, 1.35, 1.55, 1.0, 0.55, '#7a1a2e', { top: '#e8c98a', g0: 0.5 });
      for (let i = 0; i < 12; i++) {
        const px = x - 0.64 + (i % 6) * 0.255,
          py = i < 6 ? 0.525 : 0.765,
          pz = 1.38;
        k.add('soft', 'cloth', px, py + 0.02, pz, 0.22, 0.03, 0.2, i % 2 ? '#8a1030' : '#1a2a6a', 0, 0.35);
        if (i % 3 === 0) {
          k.add('tor', 'gold', px, py + 0.06, pz, 0.09, 0.09, 0.09, '#ffd24a', 0, 0.35);
        } else if (i % 3 === 1)
          for (let j = 0; j < 5; j++)
            k.add('tor', 'gold', px - 0.07 + j * 0.035, py + 0.05, pz, 0.03, 0.03, 0.05, '#ffd24a', Math.PI / 2 - 0.2);
        else
          for (const e of [-0.04, 0.04]) {
            k.add('sph', 'gold', px + e, py + 0.06, pz + 0.02, 0.03, 0.045, 0.02, '#ffd24a');
            k.add('sph', 'gloss', px + e, py + 0.085, pz + 0.02, 0.014, 0.014, 0.014, '#e01030');
          }
      }
      k.boxOn('gold', x, 0.02, 1.63, 1.55, 0.03, 0.01, '#d9ab49');
    }
    bust(-1.55, 1.0, 1.3, 1.25, 1);
    bust(1.75, 1.0, 1.3, 1.25, 3);
    for (const x of [-0.75, 0.95]) await k.put('metal_stool_01', x, 0, 2.05, 0.5);
    k.add('cyl', 'gold', 0, 2.75, 1.3, 0.03, 0.4, 0.03, '#e8c05a');
    for (let q = 0; q < 3; q++)
      for (let i = 0; i < 18 - q * 4; i++) {
        const n = 18 - q * 4,
          a = (i * TAU) / n,
          rr = 0.42 - q * 0.11;
        k.add(
          'sph',
          'glass',
          Math.cos(a) * rr,
          2.58 - q * 0.06,
          1.3 + Math.sin(a) * rr * 0.8,
          0.04,
          0.07,
          0.04,
          '#fff',
        );
        k.add(
          'sph',
          'emit',
          Math.cos(a) * rr,
          2.62 - q * 0.06,
          1.3 + Math.sin(a) * rr * 0.8,
          0.028,
          0.034,
          0.028,
          '#ffe0a0',
          0,
          0,
          0,
          5,
        );
      }
    devhara(k, 0, 2.82, 0.05);
    k.lamp(0, 1.3, 0.8, 0.6, '#ffe6bd', 2, 2.5);
    for (const x of [-2, -1, 1, 2]) for (const z of [0.9, 2.3]) k.lamp(x, z, 0.16, 0.16, '#ffe9c4', 0.7);
    return { exp: 1.0, fill: 0.9, fillc: '#ffe4bc', amb: 0.3 };
  },
  sweets: async (k) => {
    k.shell({
      floor: k.tile('#e6dccb', '#dfd3bf', '#b9ab92', 1, '#a89878'),
      wall: k.tile('#fff6e2', '#fdf2da', '#e0d2b4', 2),
      wallRough: 0.3,
      back: '#ffe9bd',
    });
    shelves(k, 0, 5.4, [1.38, 1.76, 2.14], 0.3, '#8a4a1c', '#ffe6b0');
    for (const y of [1.38, 1.76, 2.14])
      jars(
        k,
        -2.6,
        2.6,
        y,
        0.16,
        0.27,
        ['#c9801a', '#a84f0c', '#e0a020', '#6b3410', '#b5843a', '#9a2406', '#5c6b1a', '#d9b46a'],
        0.205,
      );
    for (const x of [-1.7, 0, 1.7]) k.glowAt(x, 1.9, 0.8, '#ffe4b0', 1.1);
    const tray = (x, y, z, i, w = 0.36) => {
      k.boxOn('metal', x, y, z, w, 0.018, 0.3, '#e2e6e8');
      const t = i % 7,
        g = 5;
      for (let a = 0; a < g; a++)
        for (let b = 0; b < 4; b++) {
          const px = x - w / 2 + 0.045 + (a * (w - 0.09)) / (g - 1),
            pz = z - 0.1 + b * 0.068;
          const lv = t === 0 || t === 3 ? 2 : 1;
          for (let q = 0; q < lv; q++) {
            const py = y + 0.042 + q * 0.042 + b * -0.0;
            if (t === 0) k.add('sph', 'matte', px + (q ? 0.02 : 0), py, pz, 0.062, 0.058, 0.062, '#f0941c');
            else if (t === 1) {
              k.add('soft', 'satin', px, py - 0.004, pz, 0.058, 0.036, 0.056, '#f4ecd8');
              k.add('box', 'metal', px, py + 0.015, pz, 0.04, 0.002, 0.04, '#f4f7f9');
            } else if (t === 2) k.add('sph', 'gloss', px, py, pz, 0.06, 0.052, 0.06, '#6b2a0c');
            else if (t === 3) {
              k.add(
                'cyl',
                'satin',
                px + (q ? 0.02 : 0),
                py - 0.004,
                pz,
                0.058,
                0.032,
                0.058,
                '#b5722c',
                0,
                Math.PI / 2,
                0,
              );
              k.add(
                'cyl',
                'satin',
                px + (q ? 0.02 : 0),
                py - 0.004,
                pz + 0.017,
                0.03,
                0.002,
                0.03,
                '#5a2a0c',
                0,
                Math.PI / 2,
                0,
              );
            } else if (t === 4) {
              k.add('soft', 'satin', px, py - 0.006, pz, 0.058, 0.032, 0.056, '#8fbf5a');
              k.add('sph', 'matte', px, py + 0.014, pz, 0.014, 0.008, 0.014, '#c8102e');
            } else if (t === 5) k.add('tor', 'gloss', px, py - 0.01, pz, 0.06, 0.06, 0.1, '#ff9a1c', 0, Math.PI / 2);
            else {
              k.add('cone', 'satin', px, py, pz, 0.056, 0.06, 0.056, '#f8f0dc');
              k.add('sph', 'satin', px, py + 0.03, pz, 0.014, 0.02, 0.014, '#f8f0dc');
            }
          }
        }
      k.panel(
        x,
        y + 0.035,
        z + 0.165,
        0.17,
        0.06,
        (gg, w2, h2) => {
          gg.fillStyle = '#fff';
          gg.fillRect(0, 0, w2, h2);
          k.txt(
            gg,
            ['मोतीचूर', 'काजू कतली', 'गुलाबजाम', 'बाकरवडी', 'पिस्ता बर्फी', 'जिलेबी', 'मोदक'][t],
            w2 / 2,
            h2 * 0.55,
            40,
            'mukta8',
            '#c8102e',
            'center',
            w2 - 12,
          );
        },
        { px: 192, rx: -0.2 },
      );
    };
    for (const [x, w] of [
      [-1.55, 2.2],
      [0.95, 2.6],
    ]) {
      counterGlass(k, x, 1.25, w, 1.12, 0.62, '#c8102e', { top: '#f4efe6', g0: 0.38 });
      const n = Math.floor(w / 0.42);
      for (let i = 0; i < n; i++) {
        const px = x - w / 2 + 0.24 + (i * (w - 0.46)) / (n - 1);
        tray(px, 0.41, 1.36, i * 3 + (x > 0 ? 1 : 0));
        tray(px, 0.76, 1.3, i * 2 + (x > 0 ? 3 : 0));
      }
    }
    for (let i = 0; i < 24; i++) {
      const x = -2.45 + (i % 8) * 0.29;
      k.boxOn(
        pick(['pack0', 'pack4', 'pack1']),
        x,
        1.14 + Math.floor(i / 8) * 0.07,
        1.18,
        0.26,
        0.066,
        0.2,
        '#fff',
        rnd(-0.05, 0.05),
      );
    }
    k.boxOn('metal', 0.3, 1.14, 1.2, 0.3, 0.08, 0.28, '#cfd4d6');
    k.boxOn('metal', 0.3, 1.22, 1.2, 0.26, 0.015, 0.24, '#eef0f1');
    k.add('box', 'emit', 0.3, 1.18, 1.343, 0.16, 0.045, 0.004, '#ff4a2c', 0, 0, 0, 2.5);
    await k.put('CashRegister_01', 0.85, 1.13, 1.2, 0.32, -0.1);
    k.boxOn('satin', 0, 0, 0.3, 5.4, 0.95, 0.5, '#b5722c');
    k.boxOn('gloss', 0, 0.95, 0.3, 5.4, 0.04, 0.54, '#f4efe6');
    await k.put('brass_pot_01', -2.2, 0.99, 0.32, 0.28);
    await k.put('brass_pot_02', -1.7, 0.99, 0.32, 0.24);
    for (let i = 0; i < 3; i++) k.add('jar', 'metal', 0.1 + i * 0.34, 0.99, 0.3, 0.28, 0.32, 0.28, '#dfe4e6');
    k.panel(
      1.95,
      1.18,
      0.4,
      0.9,
      0.3,
      (g, w, h) => {
        g.fillStyle = '#c8102e';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'बाकरवडी संपली.', w / 2, h * 0.34, 62, 'mukta8', '#fff');
        k.txt(g, 'उद्या लवकर या.', w / 2, h * 0.74, 50, 'mukta8', '#ffe14d');
      },
      { emit: 0.9 },
    );
    devhara(k, 0, 2.62, 0);
    k.panel(
      -1.4,
      2.6,
      0.02,
      1.7,
      0.32,
      (g, w, h) => {
        g.fillStyle = '#5a1400';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'दुपारी १ ते ४ बंद', w / 2, h * 0.56, 60, 'mukta8', '#ffe14d');
      },
      { emit: 1 },
    );
    k.panel(
      1.4,
      2.6,
      0.02,
      1.7,
      0.32,
      (g, w, h) => {
        g.fillStyle = '#5a1400';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'चव बघायला मिळणार नाही', w / 2, h * 0.56, 46, 'mukta8', '#fff4cf');
      },
      { emit: 1 },
    );
    for (const x of [-1.8, 0, 1.8]) for (const z of [0.85, 2.2]) k.lamp(x, z, 1.1, 0.06, '#fff6e4', 1, 2.86);
    await fan(k, 1, 1.9);
    return { exp: 0.7, fillc: '#fff0d6' };
  },
  salon: async (k) => {
    const XS = [-1.75, 0, 1.75],
      MW = 1.15;
    k.shell({
      floor: k.tile('#1f2226', '#f0efec', '#8a8a88', 2),
      tile: 1.0,
      floorRough: 0.16,
      wall: '#e6e2da',
      open: 1,
    });
    const wall = (x, y, w, h) => {
      const q = new k.T3.Mesh(new k.T3.PlaneGeometry(w, h), k.M3({ color: '#5a6a70', roughness: 0.7 }));
      q.position.set(x, y, 0);
      q.receiveShadow = true;
      k.sc.add(q);
    };
    wall(0, 0.47, 5.7, 0.94);
    wall(0, 2.575, 5.7, 0.75);
    for (const [a, b] of [
      [-2.85, -1.75 - MW / 2],
      [-1.75 + MW / 2, -MW / 2],
      [MW / 2, 1.75 - MW / 2],
      [1.75 + MW / 2, 2.85],
    ])
      wall((a + b) / 2, 1.57, b - a, 1.26);
    // the mirrors are holes into a mirrored copy of the shop
    const chairs = async () => {
      for (const x of XS)
        await k.put('BarberShopChair_01', x, 0, 1.05, 1.25, Math.PI + (x ? -Math.sign(x) * 0.25 : 0.15));
    };
    await k.mirror(async () => {
      await chairs();
      k.boxOn('matte', 0, 0, 4.2, 5.7, 2.95, 0.05, '#d9d4c8');
      k.boxOn('emit', 0.3, 0.1, 4.15, 1.6, 2.1, 0.02, '#1a2a44');
      for (let i = 0; i < 12; i++)
        k.add(
          'sph',
          'emit',
          rnd(-0.4, 1),
          rnd(0.6, 2),
          4.1,
          0.06,
          0.06,
          0.02,
          pick(['#ffb45a', '#ff5a3c', '#ffe9b0']),
          0,
          0,
          0,
          3,
        );
      k.boxOn('matte', 0, -0.02, 2.1, 5.7, 0.02, 4.2, '#77746e');
      k.boxOn('matte', 0, 2.95, 2.1, 5.7, 0.02, 4.2, '#e4e0d8');
      k.boxOn('matte', -2.86, 0, 2.1, 0.02, 2.95, 4.2, '#d9d4c8');
      k.boxOn('matte', 2.86, 0, 2.1, 0.02, 2.95, 4.2, '#d9d4c8');
      for (const x of [-1.8, 0, 1.8]) k.boxOn('emit', x, 2.88, 1.6, 1.1, 0.03, 0.08, '#ffffff');
    });
    await chairs();
    for (const x of XS) {
      k.boxOn('glass', x, 0.94, 0.012, MW, 1.26, 0.006, '#dff6ff');
      for (const s of [-1, 1]) k.boxOn('gloss', x + s * (MW / 2 + 0.02), 0.92, 0.03, 0.05, 1.3, 0.05, '#1b1b1b');
      for (const y of [0.9, 2.2]) k.boxOn('gloss', x, y, 0.03, MW + 0.09, 0.05, 0.05, '#1b1b1b');
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1])
          k.add(
            'sph',
            'emit',
            x + s * (MW / 2 + 0.02),
            1.02 + i * 0.22,
            0.075,
            0.055,
            0.055,
            0.055,
            '#ffe2b0',
            0,
            0,
            0,
            6,
          );
      k.glowAt(x, 1.6, 0.5, '#ffe0b0', 0.9, 1.8);
      k.boxOn('gloss', x, 0.8, 0.2, 1.4, 0.045, 0.4, '#f4f1ea');
      k.boxOn('satin', x, 0.5, 0.19, 1.3, 0.3, 0.34, '#8a5a34');
      for (let i = 0; i < 9; i++) {
        const c = pick(['#fff', '#ff7cb8', '#1b9ad6', '#7dd36a', '#1b1b1b', '#ffb400', '#5a2496']);
        k.add(
          'bottle',
          'gloss',
          x - 0.56 + i * 0.115 + rnd(0.02),
          0.845,
          0.13 + rnd(0.1),
          rnd(0.05, 0.075),
          rnd(0.15, 0.26),
          rnd(0.05, 0.075),
          c,
        );
      }
      k.add('cyl', 'jar', x + 0.5, 0.92, 0.2, 0.09, 0.15, 0.09, '#8fd0ff');
      for (let i = 0; i < 4; i++)
        k.add(
          'box',
          'satin',
          x + 0.48 + i * 0.014,
          0.96,
          0.2,
          0.008,
          0.2,
          0.03,
          pick(['#111', '#c8102e', '#eee']),
          0,
          0,
          rnd(-0.2, 0.2),
        );
      k.add('soft', 'cloth', x - 0.4, 0.72, 1.02, 0.02, 0.02, 0.02, '#fff');
    }
    k.panel(-0.87, 1.62, 0.02, 0.42, 0.6, (g, w, h) => {
      g.fillStyle = '#ffe14d';
      g.fillRect(0, 0, w, h);
      k.txt(g, 'दरपत्रक', w / 2, 60, 92, 'mukta8', '#c8102e');
      ['केस ₹१००', 'दाढी ₹६०', 'मालिश ₹१५०', 'गॉसिप ₹०'].forEach((t, i) =>
        k.txt(g, t, w / 2, 190 + i * 130, 84, 'mukta8', '#111', 'center', w - 40),
      );
    });
    k.panel(0.87, 1.62, 0.02, 0.42, 0.6, (g, w, h) => {
      g.fillStyle = '#111827';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) {
        const x = w * (0.28 + (i % 2) * 0.44),
          y = h * (0.2 + (i >> 1) * 0.28);
        g.fillStyle = '#d9a070';
        g.beginPath();
        g.ellipse(x, y, 58, 72, 0, 0, TAU);
        g.fill();
        g.fillStyle = '#111';
        g.beginPath();
        if (i % 3 === 0) g.ellipse(x, y - 48, 66, 42, 0, Math.PI, 0);
        else if (i % 3 === 1) {
          g.moveTo(x - 62, y - 14);
          g.quadraticCurveTo(x - 20, y - 130, x + 70, y - 60);
          g.lineTo(x + 58, y - 12);
          g.quadraticCurveTo(x, y - 60, x - 62, y - 14);
        } else g.ellipse(x, y - 40, 64, 58, 0, Math.PI, 0);
        g.fill();
        g.fillRect(x - 26, y + 22, 52, 9);
        g.strokeStyle = '#e6e2da';
        g.lineWidth = 3;
        g.strokeRect(x - 88, y - 116, 176, 220);
      }
    });
    k.panel(
      0,
      2.55,
      0.02,
      2.6,
      0.34,
      (g, w, h) => {
        g.fillStyle = '#c8102e';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'राजकारण व क्रिकेट: चर्चा वेगळा चार्ज', w / 2, h * 0.56, 38, 'mukta8', '#fff');
      },
      { emit: 1.2 },
    );
    devhara(k, 2.45, 2.5, 0);
    for (const x of [-1.8, 0, 1.8]) for (const z of [1.0, 2.3]) k.lamp(x, z, 1.1, 0.06, '#fffaf0', 1, 2.86);
    return { exp: 0.95 };
  },
  grocery: async (k) => {
    k.shell({
      floor: k.tile('#b9ae9a', '#b0a48e', '#877c68', 1, '#6a5f4c'),
      floorRough: 0.4,
      wall: '#cfe0c4',
      back: '#a9c49a',
    });
    const ys = [0.98, 1.27, 1.56, 1.85, 2.14, 2.43];
    shelves(k, 0, 5.5, ys, 0.32, '#7a4a26', null);
    for (const x of [-2.75, -1.38, 0, 1.38, 2.75]) k.boxOn('satin', x, 0.5, 0.16, 0.04, 2.3, 0.32, '#7a4a26');
    ys.forEach((y, r) => {
      let x = -2.68;
      while (x < 2.66) {
        const t = rnd();
        if (t < 0.62) {
          const p = pick(k.packs),
            w = rnd(0.09, 0.16),
            h = rnd(0.15, 0.24),
            n = Math.floor(rnd(2, 6));
          for (let i = 0; i < n && x < 2.62; i++) {
            k.boxOn(p, x + w / 2, y, 0.2 + rnd(-0.01, 0.01), w * 0.95, h, 0.14, '#fff', rnd(-0.05, 0.05));
            x += w;
          }
        } else if (t < 0.84) {
          const c = pick(['#e0b050', '#c8102e', '#f4f4f4', '#8a4a1c', '#2f9a35', '#ff8a1c']),
            n = Math.floor(rnd(3, 6));
          for (let i = 0; i < n && x < 2.62; i++) {
            k.add('bottle', 'gloss', x + 0.04, y, 0.2, 0.08, 0.25, 0.08, c);
            k.add('cyl', 'satin', x + 0.04, y + 0.09, 0.2, 0.082, 0.08, 0.082, '#fff');
            x += 0.088;
          }
        } else {
          for (let i = 0; i < 3 && x < 2.6; i++) {
            k.add('cyl', 'satin', x + 0.06, y + 0.07, 0.2, 0.12, 0.14, 0.12, pick(['#ffd21a', '#c8102e', '#0d3f9a']));
            k.add('cyl', 'metal', x + 0.06, y + 0.142, 0.2, 0.122, 0.008, 0.122, '#ddd');
            x += 0.125;
          }
        }
        x += rnd(0.004, 0.02);
      }
    });
    for (const x of [-1.9, -1.45, -1, 0.9, 1.35, 1.8, 2.25])
      for (let i = 0; i < 11; i++)
        k.add(
          'soft',
          pick(['pack0', 'pack1', 'pack2', 'pack4', 'pack7', 'pack11']),
          x + rnd(-0.01, 0.01),
          2.55 - i * 0.085,
          0.72,
          0.085,
          0.078,
          0.012,
          '#fff',
          rnd(-0.3, 0.3),
        ); // sachet strips
    k.boxOn('satin', 0.1, 0, 1.1, 3.6, 0.92, 0.52, '#6b4a2c');
    k.boxOn('gloss', 0.1, 0.92, 1.1, 3.7, 0.04, 0.62, '#d9cdb4');
    jars(k, -1.6, -0.3, 0.96, 1.05, 0.28, ['#c8102e', '#ff8a1c', '#ffe14d', '#7dd36a', '#ff7cb8', '#8a4a1c'], 0.19);
    k.boxOn('metal', 0.35, 0.96, 1.1, 0.34, 0.1, 0.3, '#c0c6ca');
    k.boxOn('metal', 0.35, 1.06, 1.1, 0.3, 0.015, 0.26, '#e6eaec');
    k.add('box', 'emit', 0.35, 1.0, 1.254, 0.18, 0.05, 0.004, '#ff4a2c', 0, 0, 0, 2.5);
    await k.put('CashRegister_01', 1.1, 0.96, 1.05, 0.3, -0.15);
    await k.put('wicker_basket_01', 1.62, 0.96, 1.1, 0.2);
    for (let i = 0; i < 9; i++)
      k.add(
        'sph',
        'satin',
        1.55 + (i % 3) * 0.07,
        1.12 + (i > 5) * 0.05,
        1.05 + (Math.floor(i / 3) % 2) * 0.08,
        0.075,
        0.09,
        0.075,
        '#f4ecdc',
      );
    [
      ['#f4ead0', 'तांदूळ'],
      ['#e0a83a', 'तूरडाळ'],
      ['#c9a878', 'गहू'],
      ['#6b8a3a', 'मूग'],
      ['#8a3a1c', 'मसूर'],
      ['#fff', 'साखर'],
    ].forEach(([c, t], i) => {
      const x = -2.35 + i * 0.86 + (i > 2 ? 0.25 : 0);
      k.add('sack', 'cloth', x, 0, 1.75, 0.56, 0.6, 0.5, '#cdb487');
      k.add('dome', 'matte', x, 0.5, 1.75, 0.46, 0.22, 0.42, c);
      k.panel(
        x,
        0.72,
        1.86,
        0.24,
        0.13,
        (g, w, h) => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
          k.txt(g, t, w / 2, h * 0.56, 130, 'mukta8', '#0d3f9a', 'center', w - 30);
        },
        { rx: -0.25 },
      );
    });
    devhara(k, -2.35, 2.72, 0.3);
    calendar(k, 2.4, 2.66, 0.33);
    k.panel(0, 2.72, 0.34, 1.9, 0.28, (g, w, h) => {
      g.fillStyle = '#ffe14d';
      g.fillRect(0, 0, w, h);
      k.txt(g, 'आज रोख, उद्या उधार', w / 2, h * 0.56, 54, 'mukta8', '#c8102e');
    });
    for (const x of [-1.4, 1.4]) for (const z of [1.0, 2.3]) k.lamp(x, z, 1.2, 0.05, '#f6fbff', 1, 2.86);
    await fan(k, 0, 2.0);
    return { exp: 0.9, fillc: '#f6f8ff' };
  },
  office: async (k) => {
    const carpet = k.canvas(256, 256, (g, w) => {
      g.fillStyle = '#5b6470';
      g.fillRect(0, 0, w, w);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = pick(['#4a525d', '#6b7582', '#59626e']);
        g.fillRect(rnd(w), rnd(w), 2, 2);
      }
    });
    k.shell({ floor: carpet, floorRough: 0.95, wall: '#e9ecef', back: '#d9dfe4' });
    for (let x = -2.8; x < -1.2; x += 0.06) k.boxOn('satin', x, 0, 0.02, 0.04, 2.95, 0.035, '#8a5f3c');
    shelves(k, 0.55, 2.1, [1.25, 1.65, 2.05], 0.3, '#ffffff', '#f4f9ff');
    for (const y of [1.25, 1.65, 2.05]) {
      let x = -0.45;
      while (x < 1.55) {
        if (rnd() < 0.12) {
          x += rnd(0.1, 0.22);
          continue;
        }
        const w = rnd(0.04, 0.07);
        k.boxOn(
          'satin',
          x,
          y,
          0.16,
          w * 0.94,
          0.31,
          0.24,
          pick(['#1b4da1', '#c8102e', '#2b2f36', '#0a7f8f', '#f0b429', '#7a8a99']),
        );
        k.boxOn('satin', x, y + 0.16, 0.282, w * 0.6, 0.09, 0.003, '#fff');
        x += w;
      }
    }
    k.boxOn('satin', 0.55, 0, 0.2, 2.2, 0.85, 0.4, '#f4f4f2');
    for (const x of [0.02, 0.55, 1.08]) k.boxOn('metal', x, 0.5, 0.41, 0.16, 0.015, 0.02, '#999');
    await k.put('potted_plant_04', 1.4, 0.85, 0.2, 0.34);
    await k.put('wall_clock', -2, 2.1, 0.05, 0.36);
    for (const [x, z] of [
      [-1.55, 1.25],
      [0.1, 1.25],
      [1.75, 1.25],
    ]) {
      k.boxOn('satin', x, 0.72, z, 1.5, 0.035, 0.72, '#d9b88a');
      for (const s of [-0.7, 0.7]) k.boxOn('metal', x + s, 0, z, 0.05, 0.72, 0.6, '#3a3f45');
      k.boxOn('satin', x, 0.755, z - 0.34, 1.5, 0.36, 0.03, '#4a7a9a');
      for (const s of [-0.3, 0.34]) {
        k.boxOn('satin', x + s, 0.86, z - 0.1, 0.56, 0.33, 0.025, '#111', s * -0.3);
        k.add(
          'box',
          'emit',
          x + s,
          1.025,
          z - 0.085,
          0.53,
          0.3,
          0.004,
          pick(['#9cc8ff', '#c8e6ff', '#ffe9c0', '#b8f0d0']),
          s * -0.3,
          0,
          0,
          0.95,
        );
        for (let j = 0; j < 6; j++)
          k.add(
            'box',
            'emit',
            x + s - 0.14 + rnd(0.05),
            1.13 - j * 0.04,
            z - 0.08,
            rnd(0.1, 0.26),
            0.012,
            0.004,
            pick(['#1b4da1', '#333', '#c8102e', '#0f6b34']),
            s * -0.3,
            0,
            0,
            0.7,
          );
        k.boxOn('metal', x + s, 0.755, z - 0.12, 0.16, 0.1, 0.05, '#888');
      }
      k.boxOn('satin', x, 0.757, z + 0.15, 0.42, 0.018, 0.14, '#22252a');
      k.add('soft', 'satin', x + 0.32, 0.77, z + 0.16, 0.06, 0.03, 0.1, '#22252a');
      k.add('cup', 'gloss', x - 0.52, 0.8, z + 0.1, 0.08, 0.09, 0.08, pick(['#c8102e', '#fff', '#ffd21a']));
      for (let j = 0; j < 4; j++)
        k.boxOn('matte', x + 0.56, 0.757 + j * 0.012, z + 0.08, 0.21, 0.011, 0.29, '#fff', rnd(-0.15, 0.15));
      k.add('soft', 'cloth', x, 0.78, z + 0.78, 0.46, 0.56, 0.07, '#23262b', 0, 0.1);
      k.add('soft', 'cloth', x, 0.47, z + 0.58, 0.48, 0.08, 0.46, '#23262b');
      k.add('cyl', 'metal', x, 0.28, z + 0.6, 0.05, 0.32, 0.05, '#777');
      for (let j = 0; j < 5; j++)
        k.add(
          'box',
          'satin',
          x + Math.cos((j * TAU) / 5) * 0.14,
          0.07,
          z + 0.6 + Math.sin((j * TAU) / 5) * 0.14,
          0.28,
          0.03,
          0.04,
          '#222',
          (-j * TAU) / 5,
        );
    }
    k.boxOn('glass', 2.2, 0, 0.75, 0.02, 2.6, 1.3, '#dff');
    k.panel(
      2.25,
      1.75,
      0.03,
      0.9,
      0.62,
      (g, w, h) => {
        g.fillStyle = '#fdfdfd';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'आजची कामे', w * 0.4, 44, 52, 'kalam', '#1b4da1');
        ['१. चहा', '२. मीटिंग', '३. पुन्हा चहा', '४. घरी'].forEach((t, i) =>
          k.txt(g, t, 40, 116 + i * 62, 46, 'kalam', i === 2 ? '#c8102e' : '#222', 'left'),
        );
      },
      { frame: '#b9c0c5' },
    );
    await k.put('potted_plant_01', -2.55, 0, 0.7, 1.25);
    for (const x of [-1.9, 0, 1.9]) for (const z of [0.8, 2.2]) k.lamp(x, z, 0.6, 0.6, '#f4f9ff');
    return { exp: 0.74, fillc: '#f2f7ff' };
  },
  icecream: async (k) => {
    k.shell({
      floor: k.tile('#ffd9e6', '#fff6f8', '#e6bccb', 2),
      tile: 0.8,
      wall: '#fff0f5',
      back: k.tile('#ffffff', '#fdf6f8', '#e9cdd8', 3),
      wallRough: 0.2,
      wtile: 0.6,
    });
    k.boxOn('satin', 0, 2.35, 0.05, 5.7, 0.6, 0.1, '#ff6aa9');
    k.panel(
      -0.1,
      2.66,
      0.11,
      3.4,
      0.42,
      (g, w, h) => {
        g.fillStyle = '#ff6aa9';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'मस्तानी · आईस्क्रीम · ज्यूस', w / 2, h * 0.56, 44, 'baloo8', '#fff');
      },
      { emit: 1.3, px: 640 },
    );
    const glassOf = (x, y, z, s, a, b) => {
      k.add('cup', 'gloss', x, y + 0.1 * s, z, 0.1 * s, 0.2 * s, 0.1 * s, a);
      k.add('sph', 'matte', x - 0.02 * s, y + 0.215 * s, z, 0.075 * s, 0.07 * s, 0.075 * s, b);
      k.add('sph', 'matte', x + 0.025 * s, y + 0.22 * s, z + 0.01, 0.07 * s, 0.066 * s, 0.07 * s, '#fff6e0');
      k.add('sph', 'gloss', x, y + 0.262 * s, z, 0.026 * s, 0.026 * s, 0.026 * s, '#d3102a');
      k.add('cyl', 'satin', x + 0.04 * s, y + 0.25 * s, z - 0.01, 0.01 * s, 0.18 * s, 0.01 * s, '#e5097f', 0, 0, -0.25);
    };
    shelves(k, -1.75, 1.9, [1.25, 1.72], 0.28, '#ffffff', '#ffe0ec');
    for (const y of [1.25, 1.72])
      for (let i = 0; i < 8; i++)
        glassOf(
          -2.55 + i * 0.23,
          y,
          0.15,
          1.15,
          pick(['#ffb01c', '#ff7cb8', '#7dd36a', '#8a4a1c', '#ff5a3c', '#b98ad6']),
          pick(['#ffd9e6', '#fff0c0', '#c9f0a8', '#8a5a34']),
        );
    [
      ['आंबा मस्तानी', '#ffb01c'],
      ['सीताफळ', '#c9e0a0'],
      ['ड्रायफ्रूट', '#d9a878'],
      ['बाजीराव स्पे.', '#ff7cb8'],
    ].forEach(([t, c], i) =>
      k.panel(
        -0.3 + i * 0.68,
        1.72,
        0.02,
        0.6,
        0.92,
        (g, w, h) => {
          const q = g.createLinearGradient(0, 0, 0, h);
          q.addColorStop(0, '#fff');
          q.addColorStop(1, lite(c, 0.5));
          g.fillStyle = q;
          g.fillRect(0, 0, w, h);
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(w * 0.3, h * 0.34);
          g.lineTo(w * 0.7, h * 0.34);
          g.lineTo(w * 0.62, h * 0.74);
          g.lineTo(w * 0.38, h * 0.74);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.45)';
          g.fillRect(w * 0.36, h * 0.37, w * 0.05, h * 0.33);
          for (const [a, b, r, f] of [
            [0.38, 0.3, 0.1, '#fff3d0'],
            [0.6, 0.3, 0.1, lite(c, 0.4)],
            [0.49, 0.22, 0.09, '#ffd9e6'],
            [0.49, 0.125, 0.035, '#d3102a'],
          ]) {
            g.fillStyle = f;
            g.beginPath();
            g.arc(w * a, h * b, w * r, 0, TAU);
            g.fill();
          }
          k.txt(g, t, w / 2, h * 0.85, 76, 'mukta8', '#8a0f4c', 'center', w - 30);
          k.txt(g, '₹' + ['१५०', '१७०', '१९०', '२२०'][i], w / 2, h * 0.945, 60, 'mukta8', '#c8102e');
        },
        { emit: 1.0 },
      ),
    );
    counterGlass(k, -0.35, 1.3, 3.6, 1.12, 0.7, '#ff6aa9', { top: '#ffffff', g0: 0.62 });
    for (let i = 0; i < 12; i++) {
      const x = -1.98 + i * 0.296,
        c = [
          '#ffb01c',
          '#fff3d0',
          '#ff9cc0',
          '#8a4a24',
          '#c9e0a0',
          '#ff5a5a',
          '#b98ad6',
          '#f4e0c0',
          '#7dd0c0',
          '#ffe14d',
          '#5a2c14',
          '#ffd0dc',
        ][i];
      k.boxOn('metal', x, 0.66, 1.36, 0.27, 0.1, 0.4, '#d9dde0');
      for (let j = 0; j < 5; j++)
        k.add(
          'sph',
          'matte',
          x + rnd(-0.07, 0.07),
          0.775,
          1.24 + j * 0.06,
          0.15,
          0.09,
          0.12,
          mix(c, '#ffffff', rnd(0.12)),
        );
      k.add('box', 'metal', x + 0.05, 0.9, 1.4, 0.02, 0.2, 0.008, '#ddd', 0, -0.5, 0.2);
    }
    k.boxOn('satin', 2.15, 0, 1.2, 1.1, 0.95, 0.62, '#7dc43a');
    k.boxOn('metal', 2.15, 0.95, 1.2, 1.14, 0.03, 0.66, '#cfd4d6');
    for (const [id, x, z, n, s, c] of [
      ['food_apple_01', 1.78, 1.36, 8, 0.085],
      ['food_pomegranate_01', 2.12, 1.36, 7, 0.1],
      ['food_lime_01', 2.45, 1.36, 9, 0.06],
      ['food_kiwi_01', 2.45, 1.12, 6, 0.065],
    ])
      for (let i = 0; i < n; i++)
        await k.put(
          id,
          x + ((i % 3) - 1) * s * 1.02 + (i > 5 ? s * 0.5 : 0),
          0.98 + (i > 5 ? s * 0.75 : 0),
          z + ((Math.floor(i / 3) % 2) - 0.5) * s,
          s,
          rnd(6),
        );
    for (const x of [1.8, 2.05]) {
      k.add('cone', 'satin', x, 1.06, 1.02, 0.17, 0.16, 0.17, '#c8102e');
      k.add('cup', 'jar', x, 1.27, 1.02, 0.15, 0.26, 0.15, '#fff');
      k.add('cup', 'gloss', x, 1.23, 1.02, 0.13, 0.16, 0.13, x > 1.9 ? '#ff8a1c' : '#ff9cc0');
      k.add('cyl', 'satin', x, 1.41, 1.02, 0.15, 0.03, 0.15, '#111');
    }
    glassOf(-1.5, 1.13, 1.3, 1.6, '#ffb01c', '#fff3d0');
    glassOf(-1.2, 1.13, 1.3, 1.6, '#ff7cb8', '#ffd9e6');
    await k.put('CashRegister_01', -0.52, 1.13, 1.25, 0.3);
    for (const x of [-1.5, -0.6, 0.4]) {
      k.add('cyl', 'satin', x, 0.62, 2.0, 0.34, 0.07, 0.34, '#39c2c9');
      k.add('cyl', 'metal', x, 0.3, 2.0, 0.04, 0.6, 0.04, '#ddd');
      k.add('cyl', 'metal', x, 0.015, 2.0, 0.34, 0.03, 0.34, '#ddd');
    }
    devhara(k, 2.45, 2.0, 0);
    for (const x of [-1.8, 0, 1.8]) for (const z of [0.9, 2.3]) k.lamp(x, z, 0.6, 0.6, '#fffafa');
    return { exp: 0.64, fillc: '#fff4f6' };
  },
  bikes: async (k) => {
    k.shell({ floor: k.tile('#d4d6d8', '#c9ccce', '#9aa0a4', 1), floorRough: 0.1, wall: '#f0f0ee', back: '#2a2d32' });
    k.boxOn('satin', 0, 2.3, 0.05, 5.7, 0.65, 0.1, '#cc0000');
    k.panel(
      -0.6,
      2.63,
      0.11,
      3.6,
      0.4,
      (g, w, h) => {
        g.fillStyle = '#cc0000';
        g.fillRect(0, 0, w, h);
        k.txt(g, 'आजच बुक करा · टेस्ट राईड (हेल्मेटसह)', w / 2, h * 0.56, 34, 'mukta8', '#fff');
      },
      { emit: 1.4, px: 640 },
    );
    const bike = (x, z, ry, c, scooter, s = 1) => {
      // built from parts: no maker's badge to remove
      const g = new k.T3.Group();
      const M = k.mats,
        mk = (geo, m, px, py, pz, sx, sy, sz, col, rx = 0, ryy = 0, rz = 0) => {
          const q = new k.T3.Mesh(k.G3[geo], m.clone());
          q.material.color.set(col);
          q.position.set(px, py, pz);
          q.scale.set(sx, sy, sz);
          q.rotation.set(rx, ryy, rz);
          q.castShadow = q.receiveShadow = true;
          g.add(q);
        },
        tube = (pts, r, col, m = M.metal) => {
          const q = new k.T3.Mesh(
            new k.T3.TubeGeometry(new k.T3.CatmullRomCurve3(pts.map((p) => new k.T3.Vector3(...p))), 24, r, 10),
            m.clone(),
          );
          q.material.color.set(col);
          q.castShadow = q.receiveShadow = true;
          g.add(q);
        };
      const wr = scooter ? 0.22 : 0.3;
      for (const wx of scooter ? [-0.6, 0.6] : [-0.66, 0.68]) {
        const t = new k.T3.Mesh(new k.T3.TorusGeometry(wr - 0.045, scooter ? 0.055 : 0.05, 14, 40), M.matte.clone());
        t.material.color.set('#141414');
        t.position.set(wx, wr, 0);
        t.castShadow = true;
        g.add(t);
        mk(
          'cyl',
          M.metal,
          wx,
          wr,
          0,
          wr * 1.36,
          scooter ? 0.06 : 0.02,
          wr * 1.36,
          scooter ? '#c9ccd0' : '#33363a',
          Math.PI / 2,
        );
        if (!scooter)
          for (let i = 0; i < 7; i++)
            mk('box', M.metal, wx, wr, 0, 0.025, wr * 1.45, 0.035, '#c0c4c8', 0, 0, (i * Math.PI) / 7);
        mk('cyl', M.metal, wx, wr, 0, 0.1, 0.1, 0.1, '#888', Math.PI / 2);
        mk('cyl', M.metal, wx, wr, 0.05, wr * 0.9, 0.006, wr * 0.9, '#b9bdc0', Math.PI / 2);
      }
      if (scooter) {
        mk('soft', M.gloss, -0.42, 0.56, 0, 0.74, 0.4, 0.34, c);
        mk('sph', M.gloss, -0.66, 0.52, 0, 0.5, 0.44, 0.36, c);
        mk('soft', M.gloss, 0.08, 0.28, 0, 0.62, 0.07, 0.34, dark(c, 0.25));
        mk('soft', M.gloss, 0.47, 0.6, 0, 0.09, 0.74, 0.42, c, 0, 0, 0.22);
        mk('sph', M.gloss, 0.6, 0.4, 0, 0.4, 0.2, 0.2, c);
        mk('soft', M.cloth, -0.36, 0.81, 0, 0.74, 0.11, 0.3, '#1a1a1a');
        mk('soft', M.gloss, 0.36, 1.02, 0, 0.2, 0.18, 0.26, c);
        mk('cyl', M.emit, 0.47, 1.0, 0, 0.14, 0.04, 0.14, '#fffbe8', 0, 0, Math.PI / 2);
        tube(
          [
            [0.32, 1.08, -0.34],
            [0.36, 1.09, 0],
            [0.32, 1.08, 0.34],
          ],
          0.016,
          '#222',
        );
        mk('soft', M.emit, -0.86, 0.6, 0, 0.03, 0.08, 0.18, '#ff2010');
        tube(
          [
            [0.36, 1.09, 0.26],
            [0.4, 1.28, 0.32],
          ],
          0.006,
          '#bbb',
        );
        mk('sph', M.metal, 0.4, 1.3, 0.33, 0.05, 0.09, 0.13, '#222');
        tube(
          [
            [0.36, 1.09, -0.26],
            [0.4, 1.28, -0.32],
          ],
          0.006,
          '#bbb',
        );
        mk('sph', M.metal, 0.4, 1.3, -0.33, 0.05, 0.09, 0.13, '#222');
      } else {
        mk('soft', M.brushed, 0.02, 0.42, 0, 0.38, 0.3, 0.24, '#3a3d42');
        mk('cyl', M.brushed, 0.1, 0.62, 0, 0.17, 0.28, 0.17, '#5a5e64', 0, 0, -0.25);
        for (let i = 0; i < 6; i++)
          mk('cyl', M.metal, 0.07 + i * 0.008, 0.54 + i * 0.034, 0, 0.22, 0.01, 0.22, '#8a8f95', 0, 0, -0.25);
        tube(
          [
            [0.52, 0.95, 0],
            [0.1, 0.82, 0],
            [-0.35, 0.78, 0],
            [-0.6, 0.82, 0],
          ],
          0.025,
          '#1a1a1a',
        );
        tube(
          [
            [0.5, 0.92, 0],
            [0.34, 0.5, 0],
            [0.1, 0.28, 0],
            [-0.25, 0.32, 0],
          ],
          0.025,
          '#1a1a1a',
        );
        for (const z of [-0.07, 0.07]) {
          tube(
            [
              [0.68, 0.3, z],
              [0.52, 0.98, z],
            ],
            0.02,
            '#d9dde0',
          );
          tube(
            [
              [-0.66, 0.3, z * 1.4],
              [-0.15, 0.4, z * 1.2],
            ],
            0.02,
            '#2a2a2a',
          );
          tube(
            [
              [-0.6, 0.36, z * 1.6],
              [-0.5, 0.78, z * 1.6],
            ],
            0.024,
            '#c8102e',
          );
        }
        mk('sph', M.gloss, 0.2, 0.9, 0, 0.56, 0.3, 0.28, c);
        mk('soft', M.gloss, -0.28, 0.72, 0, 0.36, 0.16, 0.2, c, 0, 0, 0.1);
        mk('soft', M.cloth, -0.32, 0.87, 0, 0.72, 0.1, 0.25, '#15161a', 0, 0, 0.04);
        mk('soft', M.gloss, -0.72, 0.84, 0, 0.28, 0.09, 0.16, c, 0, 0, 0.3);
        mk('sph', M.gloss, 0.68, 0.58, 0, 0.5, 0.07, 0.14, c);
        mk('sph', M.gloss, 0.64, 0.96, 0, 0.2, 0.22, 0.2, '#16181c');
        mk('cyl', M.emit, 0.735, 0.96, 0, 0.16, 0.03, 0.16, '#fffbe8', 0, 0, Math.PI / 2);
        mk('soft', M.emit, -0.87, 0.87, 0, 0.03, 0.05, 0.14, '#ff2010');
        tube(
          [
            [0.36, 1.08, -0.36],
            [0.48, 1.06, -0.1],
            [0.48, 1.06, 0.1],
            [0.36, 1.08, 0.36],
          ],
          0.014,
          '#c9ccd0',
        );
        for (const z of [-0.34, 0.34]) {
          mk('cyl', M.matte, 0.37, 1.08, z, 0.034, 0.12, 0.034, '#111', Math.PI / 2);
          tube(
            [
              [0.42, 1.08, z * 0.8],
              [0.4, 1.26, z * 1.05],
            ],
            0.006,
            '#bbb',
          );
          mk('sph', M.metal, 0.4, 1.28, z * 1.08, 0.04, 0.08, 0.12, '#222');
        }
        tube(
          [
            [0.2, 0.46, 0.1],
            [0.26, 0.24, 0.15],
            [0, 0.2, 0.16],
            [-0.35, 0.24, 0.18],
          ],
          0.024,
          '#c9ccd0',
        );
        mk('cyl', M.metal, -0.55, 0.3, 0.18, 0.09, 0.5, 0.09, '#b9bdc0', 0, 0, Math.PI / 2 - 0.16);
      }
      g.scale.setScalar(s);
      g.position.set(x, 0.06, z);
      g.rotation.y = ry;
      k.sc.add(g);
      k.add('cyl', 'satin', x, 0.03, z, 1.75 * s, 0.06, 1.0 * s, '#f4f4f4', ry);
      k.add('tor2', 'emit', x, 0.05, z, 1.72 * s, 1.0 * s, 0.3, '#fff1d6', 0, Math.PI / 2, 0, 1.2);
    };
    bike(-1.75, 1.05, 0.42, '#d3150f', 0);
    bike(0.05, 1.1, -0.35, '#1b4da1', 0);
    bike(1.85, 1.1, 0.3, '#0f8a7a', 1);
    bike(-0.85, 0.45, 0.1, '#e8a81c', 1, 0.86);
    shelves(k, 0.75, 2.4, [1.62, 2.0], 0.3, '#f4f4f4');
    for (const y of [1.62, 2.0])
      for (let i = 0; i < 8; i++) {
        const c = pick(['#c8102e', '#111', '#fff', '#ffd21a', '#1b4da1', '#ff7a14', '#2f9a35']),
          x = -0.3 + i * 0.3;
        k.add('sph', 'gloss', x, y + 0.125, 0.16, 0.22, 0.25, 0.26, c);
        k.add('sph', 'gloss', x, y + 0.12, 0.205, 0.19, 0.11, 0.2, '#14181c');
      }
    for (let i = 0; i < 3; i++)
      k.panel(
        -2.35 + i * 0.62,
        1.72,
        0.02,
        0.54,
        0.78,
        (g, w, h) => {
          const q = g.createLinearGradient(0, 0, w, h);
          q.addColorStop(0, ['#ff7a14', '#1b4da1', '#2f9a35'][i]);
          q.addColorStop(1, '#111');
          g.fillStyle = q;
          g.fillRect(0, 0, w, h);
          k.txt(g, ['मायलेज ६०*', 'EMI ₹१,९९९', 'दसरा ऑफर'][i], w / 2, h * 0.2, 84, 'mukta8', '#fff', 'center', w - 40);
          k.txt(
            g,
            ['*उतारावर', '*फक्त ९९ महिने', '*दसऱ्यानंतर'][i],
            w / 2,
            h * 0.34,
            56,
            'mukta6',
            '#ffe9a8',
            'center',
            w - 40,
          );
          g.strokeStyle = '#fff';
          g.lineWidth = 12;
          for (const x of [0.3, 0.7]) {
            g.beginPath();
            g.arc(w * x, h * 0.72, w * 0.13, 0, TAU);
            g.stroke();
          }
          g.beginPath();
          g.moveTo(w * 0.3, h * 0.72);
          g.lineTo(w * 0.45, h * 0.55);
          g.lineTo(w * 0.62, h * 0.56);
          g.lineTo(w * 0.7, h * 0.72);
          g.moveTo(w * 0.62, h * 0.56);
          g.lineTo(w * 0.58, h * 0.47);
          g.stroke();
        },
        { frame: '#dddddd' },
      );
    await k.put('potted_plant_02', 2.55, 0, 0.5, 0.95);
    for (const x of [-2.1, -1, 0, 1, 2.1]) for (const z of [0.8, 2.1]) k.lamp(x, z, 0.22, 0.22, '#fffaf2');
    return { exp: 1.02 };
  },
  optician: async (k) => {
    k.shell({ floor: k.tile('#e4e0d8', '#dedacf', '#bdb8ac', 1, '#a9a294'), wall: '#f4f8f8', back: '#e6f2f2' });
    const specs = (x, y, z, c, s = 1, ry = 0) => {
      const co = Math.cos(ry),
        si = Math.sin(ry),
        at = (dx, dy, dz) => [x + dx * co + dz * si, y + dy, z - dx * si + dz * co];
      for (const d of [-0.034, 0.034]) {
        k.add('tor', 'gloss', ...at(d * s, 0, 0), 0.054 * s, 0.044 * s, 0.05 * s, c, ry);
        k.add('cyl', 'jar', ...at(d * s, 0, 0), 0.05 * s, 0.002, 0.04 * s, '#bfe0ea', ry, Math.PI / 2);
        k.add('box', 'gloss', ...at(d * 1.88 * s, 0.006 * s, -0.05 * s), 0.004 * s, 0.006 * s, 0.1 * s, c, ry);
      }
      k.add('box', 'gloss', ...at(0, 0.008 * s, 0), 0.018 * s, 0.005 * s, 0.005 * s, c, ry);
    };
    for (const cx of [-1.95, 0.85, 2.15]) {
      const w = cx === -1.95 ? 1.5 : 1.15;
      k.boxOn('satin', cx, 0.85, 0.03, w, 1.75, 0.05, '#ffffff');
      for (let r = 0; r < 8; r++) {
        const y = 0.98 + r * 0.205;
        k.boxOn('glass', cx, y - 0.035, 0.1, w - 0.06, 0.008, 0.1, '#dff');
        k.boxOn('metal', cx, y - 0.035, 0.148, w - 0.06, 0.01, 0.006, '#ccc');
        for (let i = 0, n = Math.floor((w - 0.12) / 0.175); i < n; i++)
          specs(
            cx - w / 2 + 0.15 + i * 0.175,
            y,
            0.12,
            pick(['#111', '#111', '#7a3a14', '#c8102e', '#1b4da1', '#d9a62c', '#5a2496', '#0a7f8f', '#c9ccd0']),
            1.25,
          );
      }
      for (const s of [-1, 1]) k.boxOn('emit', cx + s * (w / 2 + 0.012), 0.85, 0.06, 0.02, 1.75, 0.02, '#ffffff');
      k.glowAt(cx, 1.8, 0.7, '#f4ffff', 0.8, 1.9);
      k.boxOn('satin', cx, 0, 0.16, w, 0.8, 0.32, '#00a19a');
    }
    k.panel(
      -0.42,
      1.72,
      0.03,
      0.92,
      1.36,
      (g, w, h) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        let y = 90;
        [
          ['अ', 150],
          ['आ इ', 112],
          ['ई उ ऊ', 84],
          ['ए ऐ ओ औ', 62],
          ['क ख ग घ ङ', 46],
          ['च छ ज झ ञ', 34],
        ].forEach(([t, s]) => {
          k.txt(g, t, w / 2, y, s, 'mukta8', '#111');
          y += s * 0.6 + 62;
        });
        k.txt(g, 'इथपर्यंत वाचलंत? मग चष्मा नको.', w / 2, h - 34, 28, 'mukta6', '#c8102e');
      },
      { emit: 1.15, frame: '#22262a' },
    );
    k.glowAt(-0.42, 1.7, 0.6, '#ffffff', 0.6, 1.6);
    for (const x of [-1.3, 1.1]) {
      counterGlass(k, x, 1.35, 2.1, 0.95, 0.55, '#f4f4f2', { top: '#ffffff', g0: 0.4 });
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < 9; i++) {
          specs(
            x - 0.88 + i * 0.22,
            r ? 0.74 : 0.48,
            1.42,
            pick(['#111', '#7a3a14', '#c8102e', '#d9a62c', '#1b4da1', '#0a7f8f']),
            1.35,
            rnd(-0.2, 0.2),
          );
          k.boxOn('cloth', x - 0.88 + i * 0.22, r ? 0.7 : 0.43, 1.4, 0.18, 0.012, 0.16, r ? '#e6eef0' : '#24343a');
        }
    }
    k.add('tor', 'metal', -0.9, 1.22, 1.3, 0.3, 0.38, 0.3, '#ddd');
    k.add('cyl', 'metal', -0.9, 1.22, 1.3, 0.28, 0.36, 0.008, '#eef4f6', 0, 0, 0);
    k.boxOn('metal', -0.9, 0.95, 1.3, 0.16, 0.1, 0.12, '#ccc');
    k.boxOn('satin', 1.6, 0.95, 1.3, 0.36, 0.3, 0.36, '#e9ecee', 0, 'soft');
    k.boxOn('satin', 1.6, 1.25, 1.24, 0.26, 0.22, 0.26, '#33383e', 0, 'soft');
    k.add('cyl', 'metal', 1.6, 1.36, 1.42, 0.1, 0.12, 0.1, '#222', 0, Math.PI / 2);
    for (const x of [-1.6, -0.6, 0.9]) await k.put('metal_stool_01', x, 0, 2.05, 0.5, 0.5);
    await k.put('potted_plant_04', 0.02, 0, 0.5, 0.8);
    for (const x of [-1.9, 0, 1.9]) for (const z of [0.9, 2.2]) k.lamp(x, z, 0.6, 0.6, '#f8fdff');
    return { exp: 0.54, fillc: '#f4fbff' };
  },
};
async function rooms(o) {
  // one room per call, or a contact sheet with --only=0,3,5
  const L = String(o.only ?? o.part)
      .split(',')
      .map(Number),
    el = document.createElement('canvas'),
    c = L.length > 1 ? 2 : 1,
    g = el.getContext('2d');
  el.width = 1024 * c;
  el.height = 512 * Math.ceil(L.length / c);
  el.style.display = 'block';
  for (const [j, i] of L.entries())
    try {
      seed = 4242 + i * 101;
      const k = await roomKit(),
        q = await ROOM[ROOMS[i]](k),
        cv = await k.finish({ ...q, n: o.n });
      g.drawImage(cv, (j % c) * 1024, Math.floor(j / c) * 512);
      k.r.dispose();
      k.r.forceContextLoss();
    } catch (e) {
      if (o.only === undefined) throw e;
      console.error(ROOMS[i], e.stack);
    }
  return { w: el.width, h: el.height, el };
}

/* ------------------------------------------------------------------ driver */
if (!inNode)
  window.draw = {
    roads,
    roadSpot,
    roadsHigh,
    signs,
    boards,
    boardsJson,
    rooms,
    logos: () => ({ w: 1650, h: 900, html: DEFS() + logoSheet() }),
  };
else await main();
async function main() {
  const [fs, path, http, os, { fileURLToPath }] = await Promise.all(
    ['node:fs', 'node:path', 'node:http', 'node:os', 'node:url'].map((m) => import(m)),
  );
  const { chromium } = await import('playwright-core'),
    root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
    dl = process.env.PUNE_DL ?? path.join(root, 'data/models/signs');
  const args = process.argv.slice(2),
    what = args.filter((a) => !a.startsWith('--')),
    opt = Object.fromEntries(
      args
        .filter((a) => a.startsWith('--'))
        .map((a) => {
          const [k, v = '1'] = a.slice(2).split('=');
          return [k, v];
        }),
    ),
    jobs = what.length ? what : ['signs', 'boards', 'rooms'];
  // fonts: one alias per face, so a drawing names exactly the cut it wants
  for (const d of ['fonts', 'bands', 'models']) fs.mkdirSync(path.join(dl, d), { recursive: true });
  const cssFile = path.join(dl, 'fonts', 'all.css'),
    key = JSON.stringify(FONTS);
  if (!fs.existsSync(cssFile) || !fs.readFileSync(cssFile, 'utf8').startsWith('/*' + key)) {
    let css = '/*' + key + '*/\n';
    for (const [alias, q] of Object.entries(FONTS)) {
      const t = await (
        await fetch('https://fonts.googleapis.com/css2?family=' + q.replace(/ /g, '+'), {
          headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140 Safari/537.36' },
        })
      ).text();
      let n = 0;
      for (const m of t.matchAll(
        /\/\* (devanagari|latin|latin-ext) \*\/\s*@font-face \{[^}]*?url\((https:[^)]+)\)[^}]*?(unicode-range:[^;]+;)/g,
      )) {
        const f = `${alias}-${m[1]}.woff2`;
        fs.writeFileSync(path.join(dl, 'fonts', f), Buffer.from(await (await fetch(m[2])).arrayBuffer()));
        css += `@font-face{font-family:'${alias}';src:url(data:font/woff2;base64,${fs.readFileSync(path.join(dl, 'fonts', f)).toString('base64')}) format('woff2');${m[3]}}\n`;
        n++;
      }
      if (!n) throw Error('no font files for ' + q);
    }
    fs.writeFileSync(cssFile, css);
    console.log('fonts fetched');
  }
  if (jobs.includes('rooms')) {
    const D = path.join(dl, 'models'),
      ua = { headers: { 'user-agent': 'Mozilla/5.0' } },
      get = async (u, f) => {
        if (fs.existsSync(f)) return;
        const r = await fetch(u, ua);
        if (!r.ok) throw Error(r.status + ' ' + u);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
      };
    for (const id of PH)
      if (!fs.existsSync(path.join(D, id, id + '.gltf'))) {
        const g = (await (await fetch('https://api.polyhaven.com/files/' + id, ua)).json()).gltf['1k'].gltf;
        for (const [f, v] of Object.entries(g.include)) {
          if (f.includes('..')) throw Error('unexpected path ' + f);
          await get(v.url, path.join(D, id, f));
        }
        await get(g.url, path.join(D, id, id + '.gltf'));
      }
    for (const [dir, u] of Object.values(OBJ))
      await get(
        `https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/${dir}/${u}.glb`,
        path.join(D, u.slice(0, 7) + '.glb'),
      );
  }
  // some faces draw ० to ९ with Latin shapes; they borrow the digits of a related face
  const digits = Object.entries(DIGITS)
    .map(
      ([a, from]) =>
        `@font-face{font-family:'${a}';src:url(/dl/fonts/${from}-devanagari.woff2) format('woff2');unicode-range:U+0966-096F}`,
    )
    .join('');
  const html = `<!doctype html><html lang="mr"><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="/dl/fonts/all.css"><style>${digits}body{margin:0;background:#000}svg{display:block}</style><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body lang="mr"><div id="o"></div><script type="module">import '/tools/build-signs.mjs';await Promise.all([...document.fonts].map((f)=>f.load()));window.ready=1</script></html>`;
  const srv = http
    .createServer((q, s) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(html);
      const f = u.startsWith('/dl/')
        ? path.join(dl, u.slice(4))
        : u.startsWith('/three/')
          ? path.join(root, 'node_modules', u)
          : ['/tools/', '/public/', '/areas/'].some((d) => u.startsWith(d))
            ? path.join(root, u)
            : '';
      if (!f || !fs.existsSync(f)) return s.writeHead(404).end();
      s.writeHead(200, {
        'content-type': /\.m?js$/.test(f)
          ? 'text/javascript'
          : f.endsWith('.css')
            ? 'text/css'
            : 'application/octet-stream',
      });
      fs.createReadStream(f).pipe(s);
    })
    .listen(0);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }),
    kill = setTimeout(
      async () => {
        console.log('TIME LIMIT');
        await b.close();
        process.exit(1);
      },
      +(opt.limit ?? 115) * 1000,
    );
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.stack ?? e.message));
  p.on('console', (m) => {
    if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 400));
  });
  p.setDefaultTimeout(110000);
  const shoot = async (j, o) => {
    const r = await p.evaluate(
      async ([j, o]) => {
        const r = await draw[j](o),
          d = document.getElementById('o');
        d.innerHTML = r.html ?? '';
        if (r.el) d.append(r.el);
        return { ...r, html: 0, el: 0 };
      },
      [j, o],
    );
    await p.setViewportSize({ width: r.w, height: r.h });
    await p.waitForTimeout(150);
    return [r, await p.screenshot({ timeout: 100000 })];
  };
  // A big atlas is made in bands (--bands=0-2 renders only those); --pack joins what is on disk.
  const BIG = { signs: [4096, 8192, 16], boards: [4096, 2048, 4], rooms: [4096, 2048, 16] };
  try {
    await p.goto(`http://localhost:${srv.address().port}/`);
    await p.waitForFunction('window.ready');
    const own = what.includes('signs') ? opt.area : undefined; // here --area is the id of an area, for roads a folder
    if (own) {
      if (!fs.existsSync(path.join(root, 'areas', own, 'boards.mjs')))
        throw Error(`areas/${own}/boards.mjs does not exist: ${own} uses the general sheet`);
      jobs.splice(0, jobs.length, 'signs');
    } else if (opt.area) {
      const names = JSON.parse(fs.readFileSync(opt.names)),
        items = Object.fromEntries(
          Object.entries(await p.evaluate(() => draw.boardsJson().items)).filter(([k]) => !k.startsWith('road_')),
        );
      await p.addStyleTag({ content: 'html,body{background:transparent!important}' });
      await p.evaluate((n) => {
        document.getElementById('o').innerHTML = draw.roads(n).html;
      }, names);
      const spots = await p.evaluate((n) => n.map((_, i) => draw.roadSpot(i)), names),
        high = await p.evaluate((n) => draw.roadsHigh(n), names.length),
        pics = [];
      for (const [y0, h] of [[1024, 372], [1664, 372], ...(high > 2048 ? [[2048, high - 2048]] : [])]) {
        await p.setViewportSize({ width: 4096, height: h });
        await p.evaluate((y) => {
          document.getElementById('o').style.marginTop = `-${y}px`;
        }, y0);
        await p.waitForTimeout(150);
        pics.push([y0, (await p.screenshot({ timeout: 100000, omitBackground: true })).toString('base64')]);
      }
      const d = await p.evaluate(
        async ([pics, spots, high]) => {
          const c = document.createElement('canvas');
          c.width = 4096;
          c.height = high;
          const g = c.getContext('2d'),
            img = async (u) => createImageBitmap(await (await fetch(u)).blob());
          g.fillStyle = '#1a1a1a'; // as between the boards of the general sheet
          g.fillRect(0, 0, 4096, high);
          g.drawImage(await img('/public/tex/boards.webp'), 0, 0);
          for (const [y, b] of pics) {
            const i = await img(`data:image/png;base64,${b}`);
            for (const [x, t] of spots)
              if (t >= y && t < y + i.height) g.drawImage(i, x, t - y, 384, 120, x, t, 384, 120);
          }
          const blob = await new Promise((f) => c.toBlob(f, 'image/webp', 0.88));
          return await new Promise((f) => {
            const r = new FileReader();
            r.onload = () => f(r.result.split(',')[1]);
            r.readAsDataURL(blob);
          });
        },
        [pics, spots, high],
      );
      fs.writeFileSync(path.join(opt.area, 'boards.webp'), Buffer.from(d, 'base64'));
      names.forEach((_, i) => {
        items[`road_${i}`] = [...spots[i], 384, 120];
      });
      fs.writeFileSync(
        path.join(opt.area, 'boards.json'),
        JSON.stringify({
          size: [4096, high],
          items,
          file: `/${path.relative(path.join(root, 'public'), path.join(opt.area, 'boards.webp'))}`,
        }),
      );
      console.log(names.length, 'road boards');
      jobs.length = 0;
    }
    for (const j of jobs) {
      const t = Date.now(),
        big = !opt.only && BIG[j];
      if (!big) {
        const [r, png] = await shoot(j, opt);
        fs.writeFileSync(path.join(opt.png ?? '.', j + '.png'), png);
        console.log(j, `${r.w}x${r.h}`, ((Date.now() - t) / 1000).toFixed(1) + ' s');
        continue;
      }
      const [W, H, n] = big,
        [a, z = a] = (opt.bands ?? (opt.pack !== undefined ? '1-0' : `0-${n - 1}`)).split('-').map(Number),
        stem = own ? `${j}-${own}` : j,
        file = (k) => path.join(dl, 'bands', `${stem}-${k}.png`);
      for (let k = a; k <= z; k++) {
        const [, png] = await shoot(j, { ...opt, k: undefined, part: k, band: [(k * H) / n, ((k + 1) * H) / n] });
        fs.writeFileSync(file(k), png);
        console.log(j, 'band', k, ((Date.now() - t) / 1000).toFixed(1) + ' s');
      }
      if (opt.pack !== undefined || !opt.bands) {
        const cols = j === 'rooms' ? 4 : 1,
          d = await p.evaluate(
            async ([W, H, n, stem, cols]) => {
              const c = document.createElement('canvas');
              c.width = W;
              c.height = H;
              const g = c.getContext('2d'),
                bw = W / cols,
                bh = (H / n) * cols;
              for (let k = 0; k < n; k++)
                g.drawImage(
                  await createImageBitmap(await (await fetch(`/dl/bands/${stem}-${k}.png?${Date.now()}`)).blob()),
                  (k % cols) * bw,
                  Math.floor(k / cols) * bh,
                );
              const blob = await new Promise((f) => c.toBlob(f, 'image/webp', 0.88));
              return await new Promise((f) => {
                const r = new FileReader();
                r.onload = () => f(r.result.split(',')[1]);
                r.readAsDataURL(blob);
              });
            },
            [W, H, n, stem, cols],
          );
        const out = path.join(root, own ? `public/areas/${own}` : 'public/tex', j + '.webp');
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, Buffer.from(d, 'base64'));
        console.log(out, W, H, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB');
        const json = own ? { key: await sheetKey(own) } : await p.evaluate((j) => draw[j + 'Json']?.(), j);
        if (json) fs.writeFileSync(out.replace('.webp', '.json'), JSON.stringify(json));
      }
    }
  } catch (e) {
    console.log('FAILED', String(e.stack ?? e).slice(0, 900));
    process.exitCode = 1;
  }
  clearTimeout(kill);
  await b.close();
  srv.close();
}
