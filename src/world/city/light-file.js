// The light that was worked out beforehand (tools/area/light.mjs), written small: one file for each part of the city, of which one square at a time can be read.
// No graphics here: the worker, the tools and the tests use it too.
// How it gets small: every picture is split into a coarse one and what has to be added to it at 1, 2, 4 ... dots (a wavelet, the 5/3 one of JPEG 2000). What has to be
// added is nearly always nothing, and it is written in steps too small to see. An arithmetic coder then writes each yes or no with as few bits as its odds allow.
// The file: "PULT", version, length of the head, 4 bytes each; the head as JSON; the odds at the start of a square, a byte each; the squares one after the other.
import { GRID, TILE } from './grid.js';
export const VERSION = 1,
  SOFT = 128, // dots along a square for the soft light on the ground
  SHADE = 256, // for how much of the lamps' light arrives there
  AIR = 64, // for the light in the air
  LAYERS = 4; // and at how many heights that is known
// How coarse the steps are, in 255ths. tint: the colour of the light beside its brightness, where the eye sees less. The file says which were used
export const STEPS = { shade: 32, soft: 2.5, tint: 4, air: 3, airTint: 5, share: 32 };
const MAGIC = 0x544c5550,
  COARSE = 8, // dots along the coarsest picture of all
  BLOCK = 4, // dots along a patch that one word leaves out when nothing is to be added in it
  DEAD = 0.62, // what is smaller than this share of a step counts as nothing
  ONE = 16; // pictures are kept in whole numbers, this many to one 255th

// The pictures of a square. kind: whose odds they share. gain: how much finer the steps are, because a mistake there shows in several heights
const PLANES = [
  { n: SHADE, step: 'shade', kind: 0, gain: 1 },
  { n: SOFT, step: 'soft', kind: 1, gain: 1 },
  { n: SOFT, step: 'tint', kind: 2, gain: 1 },
  { n: SOFT, step: 'tint', kind: 2, gain: 1 },
];
[0.5, 0.5, Math.SQRT1_2, Math.SQRT1_2].forEach((gain, l) =>
  PLANES.push(
    { n: AIR, step: 'air', kind: 3 + l, gain },
    { n: AIR, step: 'airTint', kind: 7 + l, gain },
    { n: AIR, step: 'airTint', kind: 7 + l, gain },
    { n: AIR, step: 'share', kind: 11 + l, gain },
  ),
);
const DEPTH = 5, // halvings from the finest picture to the coarsest
  ZERO = 9, // odds for "nothing here", by how much there is around the dot
  MORE = 14, // for "even more than that", in two groups
  FLAG = 6, // for "nothing in this patch"
  BAND = ZERO + 2 * MORE + FLAG,
  KIND = DEPTH * 2 * BAND + MORE,
  ODDS = 15 * KIND;
const GROUP = Uint8Array.from({ length: 256 }, (_, s) => [1, 2, 3, 5, 8, 12, 18, 30, 999].findIndex((v) => s < v));

// --- one picture into bands and back. In the picture d of n x n dots the coarse part ends up at the top left
function split(d, n) {
  const line = new Float32Array(n);
  for (let m = n; m > COARSE; m /= 2)
    for (const [along, next] of [
      [1, n],
      [n, 1],
    ])
      // prettier-ignore
      for (let r = 0; r < m; r++) {
        const h = m / 2,
          at = (i) => d[r * next + i * along];
        for (let i = 0; i < h; i++) line[h + i] = at(2 * i + 1) - 0.5 * (at(2 * i) + at(Math.min(m - 2, 2 * i + 2)));
        for (let i = 0; i < h; i++) line[i] = at(2 * i) + 0.25 * (line[h + Math.max(0, i - 1)] + line[h + i]);
        for (let i = 0; i < m; i++) d[r * next + i * along] = line[i];
      }
}
const spare = new Int16Array(SHADE * SHADE);
function join(d, n) {
  for (let m = 2 * COARSE; m <= n; m *= 2) {
    const h = m / 2;
    // down, whole rows at a time, into the spare picture
    for (let r = 0; r < h; r++) {
      const o = 2 * r * m,
        a = r * n,
        p = (h + (r ? r - 1 : 0)) * n,
        q = (h + r) * n;
      for (let c = 0; c < m; c++) spare[o + c] = d[a + c] - ((d[p + c] + d[q + c] + 2) >> 2);
    }
    for (let r = 0; r < h; r++) {
      const o = (2 * r + 1) * m,
        a = (h + r) * n,
        p = o - m,
        q = r < h - 1 ? o + m : p;
      for (let c = 0; c < m; c++) spare[o + c] = d[a + c] + ((spare[p + c] + spare[q + c]) >> 1);
    }
    // and across, back into the picture
    for (let r = 0; r < m; r++) {
      const o = r * m,
        a = r * n;
      let was = spare[o + h],
        left = spare[o] - ((was + 1) >> 1);
      d[a] = left;
      for (let i = 1, t = a + 1; i < h; i++, t += 2) {
        const add = spare[o + h + i],
          right = spare[o + i] - ((was + add + 2) >> 2);
        d[t] = was + ((left + right) >> 1);
        d[t + 1] = right;
        was = add;
        left = right;
      }
      d[a + m - 1] = was + left;
    }
  }
}
// How strongly a dot of each band shows in the end, so that a step is worth the same everywhere. LOW: coarse, HIGH: added, 0 for the finest
const [LOW, HIGH] = [1, 0].map((low) =>
  Array.from({ length: DEPTH }, (_, k) => {
    // the shape of one dot in a row of 256, found by going back from it
    let d = new Float64Array(SHADE >> (k + 1));
    d[d.length / 2] = 1;
    for (let first = !low; d.length < SHADE; first = false) {
      const h = d.length,
        o = new Float64Array(2 * h),
        L = first ? new Float64Array(h) : d,
        H = first ? d : new Float64Array(h);
      for (let i = 0; i < h; i++) o[2 * i] = L[i] - 0.25 * (H[Math.max(0, i - 1)] + H[i]);
      for (let i = 0; i < h; i++) o[2 * i + 1] = H[i] + 0.5 * (o[2 * i] + o[Math.min(2 * h - 2, 2 * i + 2)]);
      d = o;
    }
    return Math.hypot(...d);
  }),
);
// The size of a step in one band, in whole numbers of the picture. Slow changes get finer steps, because in them the eye sees every edge of a step
const size = (step, k, right, down) =>
    (ONE * step * (k ? 0.7 : 1)) / ((right ? HIGH : LOW)[k] * (down ? HIGH : LOW)[k]),
  sizeCoarse = (step, depth) => (ONE * step * 0.35) / LOW[depth - 1] ** 2;

// --- the arithmetic coder: writer and reader agree on the odds of every question. odds: how often the answer was no, of 4096
class Out {
  constructor(odds) {
    Object.assign(this, { odds, bytes: [], low: 0, range: 0x7fffffff });
    this.no = new Float64Array(ODDS); // how often the answers were no and yes, to find good odds to start with
    this.yes = new Float64Array(ODDS);
  }
  bit(c, v) {
    const p = this.odds[c],
      b = (this.range >>> 12) * p;
    if (v) {
      this.low += b;
      this.range -= b;
      this.odds[c] = p - (p >> 5);
      this.yes[c]++;
    } else {
      this.range = b;
      this.odds[c] = p + ((4096 - p) >> 5);
      this.no[c]++;
    }
    this._shift();
  }
  // a question that is open: half and half
  even(v) {
    this.range >>>= 1;
    if (v) this.low += this.range;
    this._shift();
  }
  // a whole number from 0, with the odds that begin at c
  number(c, v) {
    for (let k = 0; k < MORE; k++) {
      this.bit(c + k, v > k);
      if (v <= k) return;
    }
    const w = v - MORE + 1,
      bits = 31 - Math.clz32(w);
    for (let b = 0; b < bits; b++) this.even(1);
    this.even(0);
    for (let b = bits - 1; b >= 0; b--) this.even((w >> b) & 1);
  }
  _shift() {
    while (this.range < 0x800000) {
      this._byte();
      this.range *= 256;
    }
  }
  _byte() {
    if (this.low >= 0x80000000) {
      let k = this.bytes.length - 1;
      while (this.bytes[k] === 255) this.bytes[k--] = 0;
      this.bytes[k]++;
      this.low -= 0x80000000;
    }
    this.bytes.push(Math.floor(this.low / 0x800000));
    this.low = (this.low % 0x800000) * 256;
  }
  end() {
    for (let k = 0; k < 4; k++) this._byte();
    // all of it one bit later, so that the reader can take whole bytes: its numbers are 31 bits long, because longer ones are slow
    return Uint8Array.from([...this.bytes, 0], (b, k) => (b >> 1) | ((this.bytes[k - 1] & 1) << 7));
  }
}
class In {
  constructor(odds, bytes) {
    Object.assign(this, { odds, bytes, at: 4, range: 0x7fffffff });
    this.code = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
  }
  bit(c) {
    const p = this.odds[c],
      b = (this.range >>> 12) * p,
      v = this.code >= b;
    if (v) {
      this.code -= b;
      this.range -= b;
      this.odds[c] = p - (p >> 5);
    } else {
      this.range = b;
      this.odds[c] = p + ((4096 - p) >> 5);
    }
    this._shift();
    return v;
  }
  even() {
    this.range >>>= 1;
    const v = this.code >= this.range;
    if (v) this.code -= this.range;
    this._shift();
    return v;
  }
  number(c) {
    let k = 0;
    while (k < MORE && this.bit(c + k)) k++;
    return k < MORE ? k : this.rest();
  }
  // the end of a number that is MORE or larger
  rest() {
    let bits = 0,
      w = 1;
    while (this.even()) bits++;
    for (; bits > 0; bits--) w = w * 2 + (this.even() ? 1 : 0);
    return MORE - 1 + w;
  }
  _shift() {
    while (this.range < 0x800000) {
      this.code = (this.code << 8) | this.bytes[this.at++];
      this.range <<= 8;
    }
  }
}

// --- the bands of a picture in whole steps, the coarse ones first
const depthOf = (n) => Math.log2(n / COARSE),
  W = SHADE / 2 + 2; // dots from row to row in what follows
// How many steps there were at each dot of the band at hand, with a rim of nothing around it, and of the one before it, which is half as fine
const bands = [0, 1, 2].map(() => [new Uint8Array(W * (W + 1)), new Uint8Array(W * (W + 1))]);
// which odds count in a band. way: 1 changes to the right, 2 down, 3 both
const oddsOf = (kind, k, way) => kind * KIND + (k * 2 + (way === 3 ? 1 : 0)) * BAND;
// a dot of the coarsest picture is about like the ones left of it and above it
const guess = (d, n, x, y) => {
  const o = y * n + x;
  return x && y ? (d[o - 1] + d[o - n]) >> 1 : x ? d[o - 1] : y ? d[o - n] : 0;
};
// what is known around a patch before it is read: 0 to 5
const around = (now, coarse, e, f) => {
  const s =
    now[e - 1] + now[e + W - 1] + now[e + 2 * W - 1] + now[e + 3 * W - 1] + now[e - W] + now[e - W + 1] + now[e - W + 2] + now[e - W + 3]; // prettier-ignore
  return (s > 2 ? 2 : s ? 1 : 0) + (coarse[f] + coarse[f + 1] + coarse[f + W] + coarse[f + W + 1] ? 3 : 0);
};
const nothing = new Uint8Array(W * (W + 1));

// Writes the picture d, which split has cut into bands
function write(io, { n, kind, gain }, step, d) {
  const depth = depthOf(n),
    unit = sizeCoarse(step * gain, depth),
    read = new Int16Array(n * COARSE); // the coarsest picture as the reader will have it
  for (let y = 0; y < COARSE; y++)
    for (let x = 0; x < COARSE; x++) {
      const g = guess(read, n, x, y),
        k = Math.round((d[y * n + x] * ONE - g) / unit);
      io.number((kind + 1) * KIND - MORE, Math.abs(k));
      if (k) io.even(k < 0);
      read[y * n + x] = g + Math.round(k * unit);
    }
  for (let k = depth - 1; k >= 0; k--)
    for (let way = 1; way < 4; way++) {
      const m = n >> (k + 1),
        from = (way >> 1) * m * n + (way & 1) * m,
        u = size(step * gain, k, way & 1, way >> 1) / ONE,
        c = oddsOf(kind, k, way),
        pair = bands[way - 1].reverse(),
        now = pair[0].fill(0),
        coarse = k < depth - 1 ? pair[1] : nothing,
        steps = (x, y) => Math.floor(Math.abs(d[from + y * n + x]) / u + 1 - DEAD);
      for (let Y = 0; Y < m; Y += BLOCK)
        for (let X = 0; X < m; X += BLOCK) {
          let any = false;
          for (let k = 0; k < BLOCK * BLOCK; k++) any ||= steps(X + (k % BLOCK), Y + Math.floor(k / BLOCK)) > 0;
          io.bit(
            c + ZERO + 2 * MORE + around(now, coarse, (Y + 1) * W + X + 1, ((Y >> 1) + 1) * W + (X >> 1) + 1),
            any,
          );
          if (!any) continue;
          for (let y = Y; y < Y + BLOCK; y++)
            for (let x = X; x < X + BLOCK; x++) {
              const g = (y + 1) * W + x + 1,
                r = GROUP[2 * (now[g - 1] + now[g - W] + coarse[((y >> 1) + 1) * W + (x >> 1) + 1]) + now[g - W - 1] + now[g - W + 1]], // prettier-ignore
                a = steps(x, y);
              io.bit(c + r, a);
              if (!a) continue;
              io.number(c + ZERO + (r > 5 ? MORE : 0), a - 1);
              io.even(d[from + y * n + x] < 0);
              now[g] = Math.min(20, a);
            }
        }
    }
}
// Reads it again, for join. The same as above; the questions are written out here, because a phone reads squares while it drives: this takes a third less time.
function read(io, { n, kind, gain }, step, d) {
  const depth = depthOf(n),
    unit = sizeCoarse(step * gain, depth),
    { odds, bytes } = io;
  for (let y = 0; y < COARSE; y++)
    for (let x = 0; x < COARSE; x++) {
      const a = io.number((kind + 1) * KIND - MORE);
      d[y * n + x] = guess(d, n, x, y) + Math.round((a && io.even() ? -a : a) * unit);
    }
  let { range, code, at } = io;
  for (let k = depth - 1; k >= 0; k--)
    for (let way = 1; way < 4; way++) {
      const m = n >> (k + 1),
        from = (way >> 1) * m * n + (way & 1) * m,
        u = size(step * gain, k, way & 1, way >> 1),
        c = oddsOf(kind, k, way),
        pair = bands[way - 1].reverse(),
        now = pair[0].fill(0, 0, (m + 1) * W),
        coarse = k < depth - 1 ? pair[1] : nothing;
      for (let y = 0; y < m; y++) d.fill(0, from + y * n, from + y * n + m);
      for (let Y = 0; Y < m; Y += BLOCK)
        for (let X = 0; X < m; X += BLOCK) {
          let q = c + ZERO + 2 * MORE + around(now, coarse, (Y + 1) * W + X + 1, ((Y >> 1) + 1) * W + (X >> 1) + 1),
            p = odds[q],
            b = (range >>> 12) * p;
          if (code < b) {
            range = b;
            odds[q] = p + ((4096 - p) >> 5);
            if (range < 0x800000) {
              code = (code << 8) | bytes[at++];
              range <<= 8;
            }
            continue;
          }
          code -= b;
          range -= b;
          odds[q] = p - (p >> 5);
          while (range < 0x800000) {
            code = (code << 8) | bytes[at++];
            range <<= 8;
          }
          for (let y = Y; y < Y + BLOCK; y++) {
            let g = (y + 1) * W + X + 1,
              f = ((y >> 1) + 1) * W + (X >> 1) + 1,
              left = now[g - 1],
              l = now[g - W - 1],
              t = now[g - W];
            for (let x = 0; x < BLOCK; x++, g++) {
              const r = now[g - W + 1],
                group = GROUP[2 * (left + t + coarse[f + (x >> 1)]) + l + r];
              l = t;
              t = r;
              left = 0;
              q = c + group;
              p = odds[q];
              b = (range >>> 12) * p;
              if (code < b) {
                range = b;
                odds[q] = p + ((4096 - p) >> 5);
                while (range < 0x800000) {
                  code = (code << 8) | bytes[at++];
                  range <<= 8;
                }
                continue;
              }
              code -= b;
              range -= b;
              odds[q] = p - (p >> 5);
              while (range < 0x800000) {
                code = (code << 8) | bytes[at++];
                range <<= 8;
              }
              // how many steps
              let a = 1;
              q = c + ZERO + (group > 5 ? MORE : 0);
              for (; a <= MORE; a++, q++) {
                p = odds[q];
                b = (range >>> 12) * p;
                const no = code < b;
                if (no) {
                  range = b;
                  odds[q] = p + ((4096 - p) >> 5);
                } else {
                  code -= b;
                  range -= b;
                  odds[q] = p - (p >> 5);
                }
                while (range < 0x800000) {
                  code = (code << 8) | bytes[at++];
                  range <<= 8;
                }
                if (no) break;
              }
              if (a > MORE) {
                Object.assign(io, { range, code, at });
                a = io.rest() + 1;
                ({ range, code, at } = io);
              }
              now[g] = left = a > 20 ? 20 : a;
              // up or down
              range >>>= 1;
              const o = from + y * n + X + x;
              if (code >= range) {
                code -= range;
                d[o] = -a * u;
              } else d[o] = a * u;
              if (range < 0x800000) {
                code = (code << 8) | bytes[at++];
                range <<= 8;
              }
            }
          }
        }
    }
  Object.assign(io, { range, code, at });
}

// --- from a square to its pictures and back
// Brightness and two differences of colour instead of red, green and blue, which are nearly the same everywhere
function toPlanes({ soft, shade, air }) {
  const D = PLANES.map(({ n }) => new Float32Array(n * n)),
    N = AIR * AIR,
    colour = (a, k, p, o) => {
      const [r, g, b] = [a[k], a[k + 1], a[k + 2]];
      D[p][o] = (r + 2 * g + b) / 4;
      D[p + 1][o] = (r - b) / 2;
      D[p + 2][o] = (2 * g - r - b) / 4;
    };
  for (let o = 0; o < SHADE * SHADE; o++) D[0][o] = shade[o] - 255;
  for (let o = 0; o < SOFT * SOFT; o++) colour(soft, o * 3, 1, o);
  for (let l = 0; l < LAYERS; l++)
    for (let o = 0; o < N; o++) {
      const k = (l * N + o) * 4;
      colour(air, k, 4 + l * 4, o);
      D[7 + l * 4][o] = air[k + 3] - 255;
    }
  // the heights are much alike too: all together, the lower two against the upper two, and the two of each pair against each other
  for (let p = 4; p < 8; p++)
    for (let o = 0; o < N; o++) {
      const [a, b, c, d] = [D[p][o], D[p + 4][o], D[p + 8][o], D[p + 12][o]];
      D[p][o] = (a + b + c + d) / 4;
      D[p + 4][o] = (a + b - c - d) / 4;
      D[p + 8][o] = (a - b) / 2;
      D[p + 12][o] = (c - d) / 2;
    }
  return D;
}
const pictures = PLANES.map(({ n }) => new Int16Array(n * n)); // reading a square makes nothing new but what it hands over
function fromPlanes(D) {
  const shade = new Uint8ClampedArray(SHADE * SHADE),
    soft = new Uint8ClampedArray(SOFT * SOFT * 3),
    N = AIR * AIR,
    air = new Uint8ClampedArray(N * 4 * LAYERS),
    half = ONE / 2,
    bits = Math.log2(ONE),
    white = 255 * ONE + half;
  const S = D[0];
  for (let o = 0; o < shade.length; o++) shade[o] = (S[o] + white) >> bits;
  const colour = (a, k, step, Y, U, V) => {
    for (let o = 0; o < Y.length; o++, k += step) {
      const y = Y[o] + half,
        v = V[o],
        u = U[o];
      a[k] = (y - v + u) >> bits;
      a[k + 1] = (y + v) >> bits;
      a[k + 2] = (y - v - u) >> bits;
    }
  };
  colour(soft, 0, 3, D[1], D[2], D[3]);
  for (let p = 4; p < 8; p++) {
    const [A, B, C, E] = [D[p], D[p + 4], D[p + 8], D[p + 12]];
    for (let o = 0; o < N; o++) {
      const s = A[o] + B[o],
        t = A[o] - B[o],
        c = C[o],
        e = E[o];
      A[o] = s + c;
      B[o] = s - c;
      C[o] = t + e;
      E[o] = t - e;
    }
  }
  for (let l = 0; l < LAYERS; l++) {
    const P = D[7 + l * 4];
    colour(air, l * N * 4, 4, D[4 + l * 4], D[5 + l * 4], D[6 + l * 4]);
    for (let o = 0, k = l * N * 4 + 3; o < N; o++, k += 4) air[k] = (P[o] + white) >> bits;
  }
  const plain = (a) => new Uint8Array(a.buffer);
  return { soft: plain(soft), shade: plain(shade), air: plain(air) };
}
// What nobody can see may look like anything, so it gets what costs least, a blur of what is around it.
// w: 1 where a dot counts, 0 where it is to be filled. Each is filled from the smallest patch of 2, 4, 8 ... dots around it that knows something
function blur(d, w, n) {
  if (n === 1) return;
  const h = n / 2,
    c = new Float32Array(h * h),
    v = new Float32Array(h * h);
  for (let o = 0; o < n * n; o++) {
    const k = (Math.floor(o / n) >> 1) * h + ((o % n) >> 1);
    c[k] += d[o] * w[o];
    v[k] += w[o];
  }
  for (let k = 0; k < c.length; k++) if (v[k]) c[k] /= v[k];
  const known = v.map((k) => Math.min(1, k));
  blur(c, known, h);
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      if (w[r * n + q]) continue;
      // between the four patches that are nearest
      const y = (r >> 1) * h,
        x = q >> 1,
        Y = Math.max(0, Math.min(h - 1, (r >> 1) + (r & 1 ? 1 : -1))) * h,
        X = Math.max(0, Math.min(h - 1, x + (q & 1 ? 1 : -1)));
      d[r * n + q] = (9 * c[y + x] + 3 * (c[y + X] + c[Y + x]) + c[Y + X]) / 16;
    }
}
// 1 for every dot of a square that somebody can see, or that lies beside one, because the graphics chip mixes neighbours
function visible(hidden, { i, j }, n) {
  const N = n + 2,
    s = TILE / n,
    a = new Uint8Array(N * N),
    o = new Float32Array(n * n);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      a[r * N + c] = hidden(GRID.x0 + i * TILE + (c - 0.5) * s, GRID.z0 + j * TILE + (r - 0.5) * s) ? 0 : 1;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) o[r * n + c] ||= a[(r + y) * N + c + x];
  return o;
}
// a number that changes when a byte does (FNV)
function sum(b) {
  let h = 0x811c9dc5;
  for (let k = 0; k < b.length; k++) h = Math.imul(h ^ b[k], 0x01000193);
  return h >>> 0;
}

// squares: [{ i, j, soft, shade, air }] as Baker.square gives them, with i and j in the grid of the whole city. Gives the file.
// stamp: says what it was made from. hidden(x, z): true where nobody can see the ground, which is inside a house (Ground.kind is 3); that saves about 7 %.
// kept: a LightFile whose squares stay as they are, before the new ones. Then its odds count for all, so that nothing has to be written again
export function pack(squares, { stamp = '', hidden, steps = STEPS, kept } = {}) {
  const old = [...(kept?.squares.values() ?? [])];
  if (old.length) steps = kept.steps;
  const all = squares.map((s) => {
      const D = toPlanes(s);
      if (hidden) {
        const seen = { [SHADE]: visible(hidden, s, SHADE), [SOFT]: visible(hidden, s, SOFT) };
        for (let p = 0; p < 4; p++) blur(D[p], seen[PLANES[p].n], PLANES[p].n);
      }
      PLANES.forEach(({ n }, p) => split(D[p], n));
      return D;
    }),
    code = (D, odds) => {
      const io = new Out(Uint16Array.from(odds, (v) => v * 16));
      PLANES.forEach((plane, p) => write(io, plane, steps[plane.step], D[p]));
      return io;
    },
    no = new Float64Array(ODDS).fill(0.5),
    n = new Float64Array(ODDS).fill(1);
  // once with even odds, to count the answers, and once more with the odds that come out
  for (const D of old.length ? [] : all) {
    const io = code(D, new Uint8Array(ODDS).fill(128));
    for (let c = 0; c < ODDS; c++) {
      no[c] += io.no[c];
      n[c] += io.no[c] + io.yes[c];
    }
  }
  const odds = old.length
      ? Uint8Array.from(kept.odds, (v) => v / 16)
      : Uint8Array.from(no, (v, c) => Math.max(2, Math.min(253, Math.round((v / n[c]) * 256)))),
    list = [...old, ...squares],
    parts = [...old.map((s) => s.bytes), ...all.map((D) => code(D, odds).end())],
    head = new TextEncoder().encode(
      JSON.stringify({
        stamp,
        steps,
        odds: sum(odds),
        squares: list.map(({ i, j }, k) => [i, j, parts[k].length, sum(parts[k])]),
      }),
    ),
    out = new Uint8Array(12 + head.length + ODDS + parts.reduce((s, p) => s + p.length, 0)),
    view = new DataView(out.buffer);
  [MAGIC, VERSION, head.length].forEach((v, k) => view.setUint32(k * 4, v, true));
  let at = 12;
  for (const p of [head, odds, ...parts]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export class LightFile {
  // data: the whole file, as an ArrayBuffer or as bytes
  constructor(data) {
    const b = data instanceof Uint8Array ? data : new Uint8Array(data),
      view = new DataView(b.buffer, b.byteOffset, b.length);
    if (b.length < 12 || view.getUint32(0, true) !== MAGIC) throw Error('this is not a file with light');
    const version = view.getUint32(4, true);
    if (version !== VERSION)
      throw Error(`the light is written in version ${version}, but the game reads version ${VERSION}`);
    const from = 12 + view.getUint32(8, true);
    let head;
    try {
      head = JSON.parse(new TextDecoder().decode(b.subarray(12, from)));
    } catch {
      throw Error('the file with light is damaged at its beginning');
    }
    this.stamp = head.stamp; // what it was made from
    this.steps = head.steps;
    const odds = b.subarray(from, from + ODDS);
    if (sum(odds) !== head.odds) throw Error('the file with light is damaged at its beginning');
    this.odds = Uint16Array.from(odds, (v) => v * 16);
    this.squares = new Map(); // 'i,j' -> { i, j, bytes, check }
    let at = from + ODDS;
    for (const [i, j, length, check] of head.squares) {
      this.squares.set(`${i},${j}`, { i, j, bytes: b.subarray(at, at + length), check });
      at += length;
    }
    if (at !== b.length) throw Error(`the file with light is damaged: it has ${b.length} bytes instead of ${at}`);
  }
  has(i, j) {
    return this.squares.has(`${i},${j}`);
  }
  // One square: { i, j, soft, shade, air } as it was baked, or null when the file does not have it
  square(i, j) {
    const s = this.squares.get(`${i},${j}`);
    if (!s) return null;
    if (sum(s.bytes) !== s.check) throw Error(`the light of square ${i},${j} is damaged`);
    const io = new In(this.odds.slice(), s.bytes);
    PLANES.forEach((plane, p) => {
      read(io, plane, this.steps[plane.step], pictures[p]);
      join(pictures[p], plane.n);
    });
    return { i, j, ...fromPlanes(pictures) };
  }
}

// The ground of one square for the graphics chip: [256, 128, 64, 32, 16 dots along it], each as bytes with the soft light in red, green and blue and the shade in alpha.
// The soft light has half as many dots, so what lies between them is filled in evenly. A byte is too coarse for that in the dark, where one more is already a tenth
// brighter. So what is left over decides how many dots of each 4 x 4 are rounded up, and no edge can be seen where one byte ends and the next begins.
export const LEVELS = 5;
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  wide = [0, 1].map(() => new Uint32Array(SHADE * SOFT)); // the soft light, wide but not yet high: red and blue in one number, green in another
export function levels({ soft, shade }) {
  const [RB, G] = wide,
    out = [new Uint32Array(SHADE * SHADE)];
  for (let r = 0; r < SOFT; r++) {
    const a = r * SOFT * 3,
      o = r * SHADE;
    let rb = soft[a] | (soft[a + 2] << 16),
      g = soft[a + 1];
    RB[o] = rb * 4;
    G[o] = g * 4;
    for (let c = 1, k = a + 3; c < SOFT; c++, k += 3) {
      const rb2 = soft[k] | (soft[k + 2] << 16),
        g2 = soft[k + 1];
      RB[o + 2 * c - 1] = 3 * rb + rb2;
      G[o + 2 * c - 1] = 3 * g + g2;
      RB[o + 2 * c] = rb + 3 * rb2;
      G[o + 2 * c] = g + 3 * g2;
      rb = rb2;
      g = g2;
    }
    RB[o + SHADE - 1] = rb * 4;
    G[o + SHADE - 1] = g * 4;
  }
  for (let r = 0; r < SHADE; r++) {
    const near = (r >> 1) * SHADE,
      far = Math.max(0, Math.min(SOFT - 1, (r >> 1) + (r & 1 ? 1 : -1))) * SHADE,
      o = r * SHADE;
    for (let c = 0; c < SHADE; c++) {
      const add = PATTERN[(r & 3) * 4 + (c & 3)],
        rb = (3 * RB[near + c] + RB[far + c] + add * 0x10001) >>> 4,
        g = (3 * G[near + c] + G[far + c] + add) >> 4;
      out[0][o + c] = (rb & 0xff00ff) | (g << 8) | (shade[o + c] << 24);
    }
  }
  // each of the smaller ones is the mean of four dots, two colours of a dot at a time
  for (let l = 1, n = SHADE / 2; l < LEVELS; l++, n /= 2) {
    const from = out[l - 1],
      to = new Uint32Array(n * n);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const k = (r * n * 2 + c) * 2,
          [p, q, s, t] = [from[k], from[k + 1], from[k + 2 * n], from[k + 2 * n + 1]],
          add = PATTERN[(r & 1) * 4 + (c & 1)] >> 2, // 0 to 3, so that nothing gets brighter from one to the next
          rb = ((p & 0xff00ff) + (q & 0xff00ff) + (s & 0xff00ff) + (t & 0xff00ff) + add * 0x10001) >>> 2,
          ga = ((p >>> 8) & 0xff00ff) + ((q >>> 8) & 0xff00ff) + ((s >>> 8) & 0xff00ff) + ((t >>> 8) & 0xff00ff);
        to[r * n + c] = (rb & 0xff00ff) | ((((ga + add * 0x10001) >>> 2) & 0xff00ff) << 8);
      }
    out.push(to);
  }
  return out.map((a) => new Uint8Array(a.buffer));
}
