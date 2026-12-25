// Which kind of tree stands where, and how. The game (trees.js), the light (tools/area/light.mjs) and the tool that keeps crowns out of flyovers
// (tools/area/trees.mjs) all ask `treeAt` with the place and the number v that a tree has in the map, so they always mean the same tree, on every load.
// A row is mostly one kind, with some strangers. How sure it is (25 Dec 2026): the rain trees of JM Road and the banyans at Pataleshwar fairly, those of FC Road
// less, all other streets are a first draft, so nothing that a player reads may claim them. The city has counted its trees with their kinds, but its list
// could not be downloaded. If it ever can, `kindAt` is the only place to change. After any change: `node tools/build-trees.mjs --check`.
const slim = [0.85, 1.1];
// shapes: which of SHAPES in tree-shape.js. size: how wide, and high: how high against that. leaf, bark: the picture on the sheets tree_leaves and tree_bark
// (tools/build-trees.mjs). limb: how light the branches of a distant tree are. paint: the share that has the white and red band of a roadside tree. bloom: the share
// with a few flowers and the share in full flower. Gulmohars are "modest, with rich flowers on a few trees" (user, 25 Dec 2026)
export const KINDS = {
  rain: { mr: 'वर्षावृक्ष', shapes: [0, 1], leaf: 0, bark: 0, size: [0.8, 1.2], high: [0.9, 1.1], limb: 1, paint: 1 },
  banyan: { mr: 'वड', shapes: [2], leaf: 1, bark: 2, size: [0.85, 1.15], high: [0.9, 1.05], limb: 1.9, paint: 0.5 },
  peepal: { mr: 'पिंपळ', shapes: [3], leaf: 2, bark: 2, size: [1.15, 1.45], high: [1, 1.15], limb: 1.9, paint: 0.7 },
  neem: { mr: 'कडुनिंब', shapes: [3], leaf: 3, bark: 1, size: [0.95, 1.25], high: [0.95, 1.15], limb: 1, paint: 0.9 },
  mango: { mr: 'आंबा', shapes: [3], leaf: 4, bark: 1, size: [0.9, 1.15], high: [0.8, 0.92], limb: 0.8, paint: 0.4 },
  gulmohar: {
    mr: 'गुलमोहर',
    shapes: [4],
    leaf: 5,
    bark: 3,
    size: [0.85, 1.15],
    high: [0.9, 1.1],
    limb: 1.7,
    paint: 0.8,
    bloom: [0.65, 0.12],
  },
  copperpod: {
    mr: 'पीतमोहर',
    shapes: [4],
    leaf: 6,
    bark: 3,
    size: slim,
    high: [1.25, 1.5],
    limb: 1.3,
    paint: 0.9,
    bloom: [0.35, 0],
  },
  ashoka: { mr: 'अशोक', shapes: [5], leaf: 7, bark: 1, size: slim, high: [0.85, 1.25], limb: 1, paint: 0.6 },
};
// Where the leaves with this number are on their sheet: [u, v, size]. The rain tree has a quarter of it, the others a sixteenth each.
// 9 and 10 are gulmohar and copper pod with a few flowers, BLOOM away from the plain ones (5 and 6), and 12 is the gulmohar with many, MANY away from it.
// For the bushes: 8 croton, 11 bougainvillea. With that the sheet is full
export const LEAVES = 13;
export const BLOOM = [-0.5, 0],
  MANY = [-0.25, -0.25];
export const FEW = 0.2, // how many of its bunches of leaves have flowers
  FULL = 0.85;
export const leafAt = (i) => {
  if (!i) return [0, 0.5, 0.5];
  const k = i - 1,
    [x, y] = k < 8 ? [2 + (k % 2), k >> 1] : [k % 2, 2 + ((k - 8) >> 1)];
  return [x / 4, 1 - (y + 1) / 4, 0.25];
};
// How often each kind grows where nothing else is said
const ANYWHERE = { neem: 20, copperpod: 17, gulmohar: 16, ashoka: 14, mango: 13, rain: 9, peepal: 6, banyan: 5 };
// Rows along a street: the kinds with how often they stand there, and the line of the street, x and z in turn. The first that is near enough counts.
const REACH = 24; // metres to both sides of the line, where a row does not say more
export const ROWS = [
  ['FC Road', { rain: 94, banyan: 3, peepal: 3 }, [-418, 661, -501, 300, -557, -65, -568, -233, -476, -622, -189, -1177], 55],
  ['JM Road', { rain: 95, banyan: 3, neem: 2 }, [-411, 649, -431, 549, -414, 511, 191, -243, 507, -744]],
  ['Narubhau Limaye Path', { rain: 90, peepal: 10 }, [-497, 324, -476, 336, -355, 355, -334, 385]],
  ['Apte Road', { copperpod: 78, neem: 12, rain: 10 }, [-402, 330, -273, -2, -184, -296]],
  ['Ghole Road', { neem: 74, rain: 16, peepal: 10 }, [-516, -461, -133, -387, 194, -254]],
  ['Shirole Path', { gulmohar: 80, neem: 20 }, [-568, -240, -301, -208, -72, -135, 35, -84]],
  ['Chaturshringi Road', { banyan: 55, rain: 30, neem: 15 }, [-449, -714, -274, -664, 45, -628, 333, -491]],
  ['Shivaji Road', { neem: 60, peepal: 25, rain: 15 }, [388, -926, 417, -851, 466, -787, 608, -705, 660, -659]],
  ['Congress Bhavan Path', { rain: 60, banyan: 25, neem: 15 }, [167, -207, 210, -236, 366, -195, 525, -170, 604, -183, 716, -227]],
  ['Prabhat Road', { gulmohar: 64, rain: 24, copperpod: 12 }, [-1119, 724, -958, 726, -799, 701, -597, 719, -498, 744]],
  ['Bhandarkar Road', { peepal: 66, rain: 22, mango: 12 }, [-672, 300, -496, 332]],
  ['Law College Road', { gulmohar: 54, rain: 36, copperpod: 10 }, [-1846, 584, -1855, 740, -1823, 937, -1764, 1086, -1633, 1334]],
  ['Gulmohar Path', { gulmohar: 95, neem: 5 }, [-1807, 1109, -1915, 1099, -2021, 1082, -2184, 1084]],
  ['Narawane Path', { neem: 70, ashoka: 15, gulmohar: 15 }, [-1957, 1495, -1884, 1403, -1872, 1364, -1868, 1197, -1847, 1159, -1766, 1083]],
  ['Khilare Path', { gulmohar: 70, mango: 15, ashoka: 15 }, [-1456, 1500, -1344, 1455, -1141, 1326, -955, 1169, -855, 1050]],
  ['Karve Road', { neem: 58, ashoka: 20, peepal: 12, rain: 10 }, [-3441, 2411, -3390, 2169, -3270, 2050, -2806, 1906, -2498, 1718, -2228, 1631, -2045, 1552, -1267, 1138, -768, 886, -585, 806, -409, 657]],
  ['Paud Road', { copperpod: 62, neem: 23, ashoka: 15 }, [-5909, 1335, -4786, 1454, -4584, 1497, -4067, 1438, -3951, 1373, -3789, 1333, -3636, 1233, -3360, 1200, -3046, 1098, -2924, 1095, -2885, 1079, -2766, 1101, -2680, 1152, -2554, 1283, -2374, 1509, -2292, 1581, -2215, 1604, -1973, 1516]],
  ['Rambaug Colony Road', { ashoka: 72, mango: 28 }, [-4249, 898, -3962, 890, -3800, 900, -3687, 938, -3427, 1108, -3234, 1042]],
  ['DP Road', { gulmohar: 66, neem: 24, copperpod: 10 }, [-5363, 1875, -5211, 1929, -5172, 1934, -5010, 1927, -4496, 2044, -3817, 2043]],
  ['Bhave Path', { copperpod: 60, mango: 25, neem: 15 }, [-3549, 1682, -3406, 1648, -2625, 1518]],
  ['Mokate Path', { rain: 60, neem: 40 }, [-3794, 2049, -3535, 2026, -3260, 2039]],
  ['Riverside Road', { ashoka: 40, gulmohar: 35, neem: 25 }, [-1198, 1512, -1111, 1545, -978, 1385, -703, 1100, -551, 860, -368, 701, -244, 541]],
].map(([name, kinds, line, reach = REACH]) => ({ name, kinds, line, reach })); // prettier-ignore
// Old trees at temples and corners, within r metres: they come before the rows
const sacred = { banyan: 60, peepal: 40 };
export const SPOTS = [
  { name: 'Pataleshwar', x: 375, z: -711, r: 45, kinds: { banyan: 80, peepal: 20 } },
  { name: 'temple in Shivajinagar', x: 389, z: -650, r: 22, kinds: sacred },
  { name: 'shrine on Chaturshringi Road', x: -491, z: -698, r: 26, kinds: sacred },
  { name: 'Tukaram Paduka', x: -512, z: -447, r: 24, kinds: sacred },
  { name: 'Dashabhuja Ganpati', x: -2231, z: 1606, r: 40, kinds: sacred },
  { name: 'Maruti near Karve Road', x: -2724, z: 1868, r: 30, kinds: sacred },
  { name: 'Shantiban Ganesh', x: -5122, z: 1926, r: 30, kinds: sacred },
  { name: 'Bedekar Ganpati', x: -3035, z: 1008, r: 30, kinds: sacred },
  { name: 'Tuljabhavani', x: -3532, z: 2012, r: 30, kinds: sacred },
  { name: 'under the metro by the river', x: 168, z: -35, r: 12, kinds: { neem: 100 } }, // a wide crown does not fit there
  { name: 'Maruti in Rambaug', x: -4254, z: 889, r: 30, kinds: sacred },
];
// A number from 0 to 1 that belongs to two whole numbers
const dice = (i, j, k = 0) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pick = (kinds, u) => {
  let left = u * Object.values(kinds).reduce((a, b) => a + b, 0);
  for (const k in kinds) if ((left -= kinds[k]) < 0) return k;
  return Object.keys(kinds).at(-1);
};
for (const r of ROWS) {
  const x = r.line.filter((_, i) => i % 2 === 0),
    z = r.line.filter((_, i) => i % 2);
  r.box = [Math.min(...x) - r.reach, Math.min(...z) - r.reach, Math.max(...x) + r.reach, Math.max(...z) + r.reach];
}
const along = ({ box, reach, line: p }, x, z) => {
  if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return false;
  for (let i = 2; i < p.length; i += 2) {
    const bx = p[i] - p[i - 2],
      bz = p[i + 1] - p[i - 1],
      u = Math.max(0, Math.min(1, ((x - p[i - 2]) * bx + (z - p[i - 1]) * bz) / (bx * bx + bz * bz)));
    if (Math.hypot(x - p[i - 2] - bx * u, z - p[i - 1] - bz * u) < reach) return true;
  }
  return false;
};
// Away from these the city is a patchwork: somebody once planted one kind in one lane or society. Patches are about CELL metres wide
const CELL = 85;
function patch(x, z) {
  const i = Math.floor(x / CELL),
    j = Math.floor(z / CELL);
  let best = 1e9,
    kind;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const d = Math.hypot((a + dice(a, b, 1)) * CELL - x, (b + dice(a, b, 2)) * CELL - z);
      if (d < best) {
        best = d;
        kind = pick(ANYWHERE, dice(a, b, 3));
      }
    }
  return kind;
}
// The kind of the tree with the number v at (x, z)
export function kindAt(x, z, v) {
  [x, z] = [x, z].map((q) => Math.round(q * 100) / 100); // as the map keeps it
  const u = dice(Math.round(v * 100), Math.floor(x / 9), Math.floor(z / 9));
  for (const s of SPOTS) if (Math.hypot(x - s.x, z - s.z) < s.r) return pick(s.kinds, u);
  for (const r of ROWS) if (along(r, x, z)) return pick(r.kinds, u);
  return u < 0.8 ? patch(x, z) : pick(ANYWHERE, (u - 0.8) * 5);
}
// The whole tree: its kind, which shape, how far it is turned, how wide and how high it is, and how many of its bunches of leaves have flowers
const between = ([a, b], u) => a + (b - a) * u;
export function treeAt(x, z, v) {
  const kind = kindAt(x, z, v),
    { shapes, size: wide, high, bloom: [few, full] = [0, 0] } = KINDS[kind],
    spring = (v * 37) % 1,
    k = Math.floor(v * 997) % 997,
    size = between(wide, ((k * 7) % 100) / 100);
  return {
    kind,
    shape: shapes[k % shapes.length],
    turn: v * 43,
    size,
    high: size * between(high, ((k * 3) % 20) / 20),
    flowers: spring < full ? FULL : spring < full + few ? FEW : 0,
  };
}
