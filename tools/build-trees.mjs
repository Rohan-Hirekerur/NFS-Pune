// Works out ahead what the trees need, so that nothing of it costs time when the game starts. Which tree stands where: src/world/city/species.js.
// node tools/build-trees.mjs            the shapes with the shade in their crowns: public/tex/tree_shapes.bin. After a change in src/world/city/tree-shape.js
// node tools/build-trees.mjs pictures   leaves (painted here) and barks (from Poly Haven): public/tex/tree_leaves.webp and tree_bark.webp. Needs Chrome
// node tools/build-trees.mjs --check    counts the kinds in every part of the city, and the trees that reach into a flyover or the metro
import fs from 'node:fs';
import path from 'node:path';
import { SHAPES, makeBush, makeTree } from '../src/world/city/tree-shape.js';
import { pack } from '../src/world/city/tree-file.js';
const TEX = path.join(import.meta.dirname, '../public/tex');

// Lamps cast no shadows, so how much light gets through the other leaves is worked out once for each shape: from every corner a few straight lines
// go out through the crown, and each spray on the way takes some light. What is left becomes one main direction, kept as the normal, and `gaps`:
// the light from all around on average, how much more comes from that direction, and the light from the sky.
// The leaves in `by` cast the shade, so the close and the distant version of a tree are equally bright.
const CUBE = 1.2, // metres
  RAYS = Array.from({ length: 26 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 26,
      r = Math.sqrt(1 - y * y);
    return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
  });
function shadeCrown(g, by = g, cube = CUBE) {
  // 64 cubes along each side with the foot of the tree in the middle, which leaves room for the longest line
  const thick = new Float32Array(64 ** 3),
    key = (x, y, z) =>
      ((Math.floor(x / cube) + 32) << 12) | ((Math.floor(y / cube) + 32) << 6) | (Math.floor(z / cube) + 32),
    { position: P, shade: S } = by.attributes;
  for (let i = 0; i < P.count;) {
    if (S.getX(i) < 0) {
      i++;
      continue;
    }
    // a spray has four corners. About half of it is holes, and it is seen from the side as often as from the front
    const at = (k, a) => P.getComponent(i + k, a),
      area = Math.hypot(at(1, 0) - at(0, 0), at(1, 1) - at(0, 1), at(1, 2) - at(0, 2)) ** 2;
    for (const [u, v] of [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ]) {
      const c = [0, 1, 2].map((a) => at(0, a) + (at(1, a) - at(0, a)) * u + (at(3, a) - at(0, a)) * v);
      thick[key(...c)] += (area * 0.25 * 0.25) / cube ** 3;
    }
    i += 4;
  }
  const { position: p, shade, normal } = g.attributes,
    gaps = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    if (shade.getX(i) < 0) {
      gaps.set([0.6, 0, 0.3], i * 3); // branches of a distant tree
      continue;
    }
    let all = 0,
      sky = 0;
    const to = [0, 0, 0],
      x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    for (const d of RAYS) {
      let sum = 0;
      for (let s = 0.7; s < 12; s++) sum += thick[key(x + d[0] * s * cube, y + d[1] * s * cube, z + d[2] * s * cube)];
      const left = Math.exp(-sum * cube);
      all += left / RAYS.length;
      if (d[1] > 0) sky += (left * d[1] * 4) / RAYS.length;
      for (let a = 0; a < 3; a++) to[a] += (left * d[a] * 3) / RAYS.length;
    }
    const more = Math.hypot(...to);
    gaps.set([all, more, sky], i * 3);
    normal.setXYZ(i, ...(more > 1e-4 ? to.map((v) => v / more) : [0, -1, 0]));
  }
  g.gaps = gaps;
}
export function shapes() {
  const out = {},
    keep = (name, g, light) =>
      (out[name] = {
        tubes: g.tubes,
        quads: g.quads,
        light,
        position: g.attributes.position.array,
        normal: g.attributes.normal.array,
        shade: g.attributes.shade?.array,
        gaps: g.gaps,
      });
  SHAPES.forEach((_, i) => {
    const t = makeTree(i);
    shadeCrown(t.far, t.leaf);
    shadeCrown(t.leaf);
    keep(`wood${i}`, t.wood, { ...t.light, quads: 0 });
    keep(`leaf${i}`, t.leaf, { ...t.light, tubes: 0 });
    keep(`far${i}`, t.far);
  });
  const b = makeBush();
  shadeCrown(b.far, b.near, 0.2);
  shadeCrown(b.near, b.near, 0.2);
  keep('bush', b.near);
  keep('farbush', b.far);
  return out;
}

// --- the pictures. This part runs in the browser. at: leafAt of species.js for each leaf, sources: the barks as addresses
async function paint({ at, sources }) {
  const rng = (seed) => {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5;
      s >>>= 0;
      return s / 4294967296;
    };
  };
  const sheet = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return [c, c.getContext('2d', { willReadFrequently: true })];
    },
    [leaves, L] = sheet(2048, 2048),
    TAU = 6.2832;
  // A leaf from (0, 0) along x. wide: half its width as a share of the length, belly: where it is widest, tip: how long it is drawn out
  // tone: [red, green, blue] at brightness 1, s: brightness of its green
  const leaf = (
    g,
    x,
    y,
    turn,
    long,
    wide,
    s,
    tone,
    { belly = 0.42, heart = 0, bend = 0, ribs = 0, tip = 0, wave = 0, rib = 1.35 } = {},
  ) => {
    const rgb = (k, a = 1) => `rgba(${tone.map((t) => Math.min(255, t * s * k)).join()},${a})`,
      side = (sd, from) => {
        const n = 14,
          round = (t) =>
            Math.pow(Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(belly))), heart ? 0.62 : 0.85);
        for (let i = 0; i <= n; i++) {
          const t = from ? i / n : 1 - i / n,
            // with a tip, the leaf ends early in a thin tail
            body = tip ? Math.max(t < 1 - tip ? round(t / (1 - tip)) : 0, 0.09 * (1 - t)) : round(t),
            w = sd * long * wide * (body + wave * Math.sin(t * 21 + sd) * body),
            px = long * (t - heart * 0.12 * Math.exp(-t * 9) * 2),
            py = w + bend * long * t * t;
          g.lineTo(px, py);
        }
      };
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    for (const sd of [-1, 1]) {
      // the two halves catch the light differently
      g.fillStyle = rgb(sd < 0 ? 0.88 : 1.1);
      g.beginPath();
      g.moveTo(0, 0);
      side(sd, true);
      for (let i = 14; i >= 0; i--) g.lineTo((long * i) / 14, bend * long * (i / 14) ** 2 - sd * 0.4);
      g.fill();
    }
    g.strokeStyle = rgb(rib, 0.75);
    g.lineWidth = Math.max(0.5, long * 0.013);
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 1; i <= 8; i++) g.lineTo((long * i * 0.94) / 8, bend * long * ((i * 0.94) / 8) ** 2);
    g.stroke();
    g.lineWidth = Math.max(0.4, long * 0.006);
    g.strokeStyle = rgb(rib * 0.95, 0.5);
    for (let i = 1; i <= ribs; i++)
      for (const sd of [-1, 1]) {
        const t = i / (ribs + 1.5),
          w = long * wide * Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(belly))) * 0.8;
        g.beginPath();
        g.moveTo(long * t, bend * long * t * t);
        g.lineTo(long * (t + 0.1), bend * long * t * t + sd * w);
        g.stroke();
      }
    g.restore();
  };
  const twig = (g, x, y, a, l, w = 2, c = '#3a2f1c') => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    },
    around = (r, R) => {
      const a = r() * TAU,
        d = Math.sqrt(r()) * R;
      return [256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a];
    },
    // a stalk with leaflets on both sides that get shorter to its ends
    feather = (g, r, x, y, t, long, pairs, each, wide, s0, tone, o = {}) => {
      twig(g, x, y, t, long, o.stalk ?? 1.4, o.colour);
      for (let i = 0; i <= pairs; i++)
        for (const sd of [-1, 1]) {
          const k = i / pairs,
            s = s0 + r() * 34,
            l = each * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.16))) * (0.88 + r() * 0.24);
          leaf(g, x + Math.cos(t) * long * k, y + Math.sin(t) * long * k, t + sd * ((o.open ?? 1.05) + r() * 0.25) * (1 - k * 0.35), l, wide, s, tone, o); // prettier-ignore
        }
    };
  const PAINT = [
    null,
    // banyan: large oval leathery leaves in bunches at the ends of thick twigs
    (g, r) => {
      const T = [0.62, 1, 0.4];
      for (let k = 0; k < 20; k++) {
        const [x, y, a] = around(r, 188);
        twig(g, x, y, a + 3, 60, 4, '#5b5348');
        for (let i = 0; i < 7; i++)
          leaf(g, x, y, a + (i - 3) * 0.78 + r() * 0.4, 58 + r() * 24, 0.27, 62 + r() * 74, T, { ribs: 6, belly: 0.5, rib: 1.7 }); // prettier-ignore
      }
    },
    // peepal: hearts with a long drawn-out tip, on thin stalks, so they hang and tremble
    (g, r) => {
      const T = [0.68, 1, 0.36];
      for (let k = 0; k < 74; k++) {
        const [x, y] = around(r, 192),
          a = 1.57 + (r() - 0.5) * 2.3,
          l = 60 + r() * 24;
        twig(g, x, y, a + 3.14, 26 + r() * 18, 1.6, '#6d6a38');
        leaf(g, x, y, a, l, 0.4, 74 + r() * 86, T, { ribs: 5, belly: 0.3, heart: 1, tip: 0.26, bend: (r() - 0.5) * 0.12, rib: 1.6 }); // prettier-ignore
      }
    },
    // neem: sickle-shaped leaflets along a hanging stalk
    (g, r) => {
      const T = [0.63, 1, 0.28];
      for (let k = 0; k < 34; k++) {
        const [x, y] = around(r, 190),
          t = 1.4 + (r() - 0.5) * 3.4;
        feather(g, r, x - Math.cos(t) * 55, y - Math.sin(t) * 55, t, 118, 7, 40, 0.13, 66 + r() * 78, T, { bend: 0.22, belly: 0.36 }); // prettier-ignore
      }
    },
    // mango: long dark leaves in whorls that hang down, some young ones copper red
    (g, r) => {
      for (let k = 0; k < 19; k++) {
        const [x, y] = around(r, 165),
          young = r() < 0.07;
        for (let i = 0; i < 9; i++)
          leaf(g, x, y, 1.57 + (i - 4) * 0.56 + (r() - 0.5) * 0.3, 84 + r() * 32, 0.115, young ? 58 + r() * 24 : 46 + r() * 62, young ? [1.75, 1, 0.6] : [0.58, 1, 0.42], { ribs: 9, bend: (r() - 0.5) * 0.3, wave: 0.05, rib: 1.7 }); // prettier-ignore
      }
    },
    // gulmohar: ferns, and among them a few of the orange-red flowers. bloom is 2 in May, when they hide nearly all the green
    (g, r, bloom) => {
      const T = [0.66, 1, 0.3];
      for (let k = 0; k < 16; k++) {
        const [x, y] = around(r, 165),
          t = r() * TAU,
          long = 172;
        twig(g, x - Math.cos(t) * 86, y - Math.sin(t) * 86, t, long, 1.8);
        for (let i = 0; i < 12; i++)
          for (const sd of [-1, 1]) {
            const k = i / 11 - 0.5;
            feather(g, r, x + Math.cos(t) * long * k, y + Math.sin(t) * long * k, t + sd * 1.15, 40 * (1 - k * k * 1.6), 9, 7.5, 0.3, 74 + r() * 74, T, { stalk: 0.7 }); // prettier-ignore
          }
      }
      for (let k = 0; bloom && k < (bloom > 1 ? 34 : 5); k++) {
        const [x, y] = around(r, bloom > 1 ? 185 : 205);
        for (let i = 0; i < (bloom > 1 ? 9 : 6); i++) {
          const a = r() * TAU,
            d = r() * (bloom > 1 ? 30 : 17),
            s = 200 + r() * 55;
          for (let p = 0; p < 5; p++)
            leaf(g, x + Math.cos(a) * d, y + Math.sin(a) * d, a + p * 1.257, 12, 0.36, s, [1, 0.17 + r() * 0.1, 0.05], { belly: 0.7, rib: 0.7 }); // prettier-ignore
        }
      }
    },
    // copper pod: ferns too, but coarser and darker, with upright yellow spikes and rusty pods
    (g, r, bloom) => {
      const T = [0.58, 1, 0.34];
      for (let k = 0; k < 16; k++) {
        const [x, y] = around(r, 170),
          t = r() * TAU,
          long = 160;
        twig(g, x - Math.cos(t) * 80, y - Math.sin(t) * 80, t, long, 2, '#4a2f1a');
        for (let i = 0; i < 8; i++)
          for (const sd of [-1, 1]) {
            const k = i / 7 - 0.5;
            feather(g, r, x + Math.cos(t) * long * k, y + Math.sin(t) * long * k, t + sd * 1.1, 50 * (1 - k * k * 1.4), 7, 11.5, 0.3, 56 + r() * 66, T, { stalk: 0.8 }); // prettier-ignore
          }
      }
      for (let k = bloom ? 0 : 3; k < 5; k++) {
        const [x, y] = around(r, 165),
          a = -1.57 + (r() - 0.5) * 0.9,
          pods = k > 2;
        twig(g, x, y, a, 58, 2, '#5a3416');
        for (let i = 0; i < (pods ? 11 : 30); i++) {
          const d = (i / (pods ? 11 : 30)) * 58,
            w = pods ? 0 : (1 - d / 66) * 11;
          if (pods)
            leaf(g, x + Math.cos(a) * d, y + Math.sin(a) * d, a + (i % 2 ? 1 : -1) * 0.8, 24, 0.17, 66 + r() * 34, [1, 0.5, 0.26], {}); // prettier-ignore
          else {
            g.fillStyle = `rgb(${190 + r() * 40},${138 + r() * 30},${18 + r() * 18})`;
            g.beginPath();
            g.arc(
              x + Math.cos(a) * d + (r() - 0.5) * 2 * w,
              y + Math.sin(a) * d + (r() - 0.5) * w,
              3 + r() * 2.6,
              0,
              TAU,
            );
            g.fill();
          }
        }
      }
    },
    // Ashoka: long narrow leaves with wavy edges, all hanging
    (g, r) => {
      for (let k = 0; k < 74; k++) {
        const x = 36 + r() * 440,
          y = 14 + r() * 300 * (1 - Math.abs(x - 256) / 520);
        leaf(g, x, y, 1.57 + (r() - 0.5) * 0.75, 132 + r() * 48, 0.082, 44 + r() * 82, [0.56, 1, 0.36], { ribs: 0, wave: 0.2, bend: (r() - 0.5) * 0.2, rib: 1.9 }); // prettier-ignore
      }
    },
    // croton: broad leaves in yellow, red and dark green
    (g, r) => {
      for (let k = 0; k < 62; k++) {
        const [x, y, a] = around(r, 165),
          kind = r(),
          tone = kind < 0.36 ? [1.35, 1, 0.18] : kind < 0.62 ? [2.5, 0.75, 0.34] : [0.58, 1, 0.34];
        leaf(g, x, y, a + (r() - 0.5), 76 + r() * 30, 0.2, kind < 0.36 ? 92 + r() * 46 : 54 + r() * 38, tone, { ribs: 7, rib: 1.9, wave: 0.07 }); // prettier-ignore
      }
    },
    null,
    null,
    // bougainvillea: three papery bracts together, whose colour comes from the game, and small leaves
    (g, r) => {
      for (let k = 0; k < 120; k++) {
        const [x, y] = around(r, 205),
          a = r() * TAU,
          s = 92 + r() * 96;
        for (let i = 0; i < 3; i++) leaf(g, x, y, a + i * 2.09, 25 + r() * 8, 0.42, s * (0.85 + r() * 0.3), [0.66, 1, 0.34], { ribs: 3, belly: 0.4, rib: 1.25 }); // prettier-ignore
      }
    },
  ];
  // rain tree: sprays of small paired leaflets with gaps between them; each leaflet is pointed, with a pale rib
  {
    const g = L,
      r = rng(5);
    g.save();
    g.scale(2, 2);
    g.lineCap = 'round';
    for (let k = 0; k < 50; k++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 200,
        x = 256 + Math.cos(a) * d,
        y = 256 + Math.sin(a) * d,
        t = a + (r() - 0.5) * 2.2,
        s0 = 62 + r() * 95,
        bend = (r() - 0.5) * 0.09;
      g.strokeStyle = '#3a2f1c';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x - Math.cos(t) * 46, y - Math.sin(t) * 46);
      g.lineTo(x + Math.cos(t) * 46, y + Math.sin(t) * 46);
      g.stroke();
      for (let i = -7; i <= 7; i++)
        for (const sd of [-1, 1]) {
          const s = s0 + r() * 40,
            L = (17 - Math.abs(i) * 0.7) * (0.85 + r() * 0.3),
            W = L * 0.24;
          g.save();
          g.translate(x + Math.cos(t) * i * 6.4, y + Math.sin(t) * i * 6.4);
          g.rotate(t + sd * (1.0 + r() * 0.35) + bend * i);
          g.fillStyle = `rgb(${s * (0.6 + r() * 0.14)},${s},${s * 0.33})`;
          g.beginPath();
          g.moveTo(1, 0);
          g.quadraticCurveTo(L * 0.45, -W * 1.7, L, 0);
          g.quadraticCurveTo(L * 0.45, W * 1.7, 1, 0);
          g.fill();
          g.strokeStyle = `rgba(${s * 0.95},${s * 1.25},${s * 0.55},.55)`;
          g.lineWidth = 0.5;
          g.beginPath();
          g.moveTo(1, 0);
          g.lineTo(L * 0.9, 0);
          g.stroke();
          g.restore();
        }
    }
    g.restore();
  }
  const covered = [];
  at.forEach(([u, v, size], i) => {
    const px = size * 2048,
      x = u * 2048,
      y = (1 - v - size) * 2048;
    const flowers = i === 12 ? 2 : i === 9 || i === 10 ? 1 : 0,
      kind = i === 12 ? 5 : flowers ? i - 4 : i;
    if (PAINT[kind]) {
      // on a sheet of its own first, with a clear edge, so that no kind runs into the next one
      const [c, g] = sheet(512, 512);
      g.lineCap = 'round';
      PAINT[kind](g, rng(11 + kind * 7), flowers);
      L.drawImage(c, 0, 0, 512, 512, x + 5, y + 5, px - 10, px - 10);
    }
    const d = L.getImageData(x, y, px, px).data,
      sum = [0, 0, 0, 0];
    for (let k = 0; k < d.length; k += 4)
      if (d[k + 3] > 92) {
        sum[3]++;
        for (let a = 0; a < 3; a++) sum[a] += d[k + a];
      }
    covered.push(
      `${i}: ${((100 * sum[3]) / (px * px)).toFixed(0)}% ${sum
        .slice(0, 3)
        .map((q) => Math.round(q / sum[3]))
        .join()}`,
    );
  });
  // --- barks side by side, each twice next to itself, because a trunk is two pictures around. [light, how grey, contrast]
  const [barks, B] = sheet(4096, 512),
    LOOK = [null, [0.92, 0.25, 1.15], [2.05, 0.75, 0.9], [1.12, 0.55, 0.9]];
  for (let i = 0; i < sources.length; i++) {
    const img = new Image();
    img.src = sources[i];
    await img.decode();
    const [c, g] = sheet(512, 512),
      q = Math.min(img.width, img.height);
    g.drawImage(img, 0, 0, q, q, 0, 0, 512, 512);
    if (LOOK[i]) {
      const d = g.getImageData(0, 0, 512, 512),
        [light, grey, more] = LOOK[i];
      let mean = 0;
      for (let k = 0; k < d.data.length; k += 4) mean += (d.data[k] + d.data[k + 1] + d.data[k + 2]) / 3;
      mean /= d.data.length / 4;
      for (let k = 0; k < d.data.length; k += 4) {
        const m = (d.data[k] + d.data[k + 1] + d.data[k + 2]) / 3;
        for (let a = 0; a < 3; a++)
          d.data[k + a] = (mean + (d.data[k + a] * (1 - grey) + m * grey - mean) * more) * light;
      }
      g.putImageData(d, 0, 0);
    }
    for (const k of [0, 1]) B.drawImage(c, i * 1024 + k * 512, 0);
  }
  const file = async (c, quality) => {
    const b = new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/webp', quality))).arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  };
  return { covered, leaves: await file(leaves, 0.8), bark: await file(barks, 0.8) };
}
async function pictures() {
  const { chromium } = await import('playwright-core'),
    { LEAVES, leafAt } = await import('../src/world/city/species.js'),
    cache = path.join(import.meta.dirname, '../data/models/bark'), // not in git
    sources = [];
  fs.mkdirSync(cache, { recursive: true });
  for (const id of ['bark_brown_02', 'japanese_camphor_bark', 'chinese_hackberry_bark', 'japanese_zelkova_bark']) {
    const f = path.join(cache, `${id}.jpg`);
    if (!fs.existsSync(f)) {
      const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_diff_1k.jpg`, {
        headers: { 'User-Agent': 'asset-fetch/1.0' },
      });
      if (!r.ok) throw new Error(`${id}: ${r.status}`);
      fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    }
    sources.push(`data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`);
  }
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage(),
      out = await p.evaluate(paint, { at: Array.from({ length: LEAVES }, (_, i) => leafAt(i)), sources });
    console.log(`share covered, and mean colour: ${out.covered.join(' | ')}`);
    for (const k of ['leaves', 'bark']) {
      const f = path.join(TEX, `tree_${k}.webp`);
      fs.writeFileSync(f, Buffer.from(out[k], 'base64'));
      console.log(`${path.relative(process.cwd(), f)} ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
    }
  } finally {
    await b.close();
  }
}
async function check() {
  const { readWorld } = await import('./area/sanity.mjs'),
    { overDecks, overMetro, reaches } = await import('./area/trees.mjs'),
    { treeAt } = await import('../src/world/city/species.js');
  for (const { id } of JSON.parse(fs.readFileSync(path.join(TEX, '../areas/index.json')))) {
    const { json, ground } = readWorld(id),
      y = (x, z) => ground.y(x, z),
      spans = [
        ...overDecks(json.decks ?? [], 0.2),
        ...overMetro(
          json.landmarks.filter((l) => l.k === 'metro'),
          y,
          0.2,
        ),
      ],
      n = {};
    for (const [x, z, kind, v] of json.tiles.flatMap((t) => t.tree)) {
      const k = kind ? 'palm' : treeAt(x, z, v).kind;
      n[k] = (n[k] ?? 0) + 1;
      if (reaches(spans, x, y(x, z) + 0.15, z, v, kind))
        console.log(`${id}: the ${k} at ${x}, ${z} reaches into a deck`);
    }
    console.log(id, JSON.stringify(n));
  }
}
if (process.argv[1] === import.meta.filename) {
  if (process.argv.includes('--check')) await check();
  else if (process.argv[2] === 'pictures') await pictures();
  else {
    const f = path.join(TEX, 'tree_shapes.bin');
    fs.writeFileSync(f, pack(shapes()));
    console.log(`${path.relative(process.cwd(), f)} ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
  }
}
