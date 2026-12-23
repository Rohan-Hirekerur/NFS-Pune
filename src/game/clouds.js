// Clouds over the city map: closed where nothing is built yet, thin over a first draft, open over a finished part of the city.
export const COVERED = 0,
  DRAFT = 0.36,
  CLEAR = 1,
  levelOf = (a) => (a.ready ? CLEAR : DRAFT); // how far the clouds are open
const M = 9,
  PAD = 430,
  SHEET = 4600,
  clamp = (v) => Math.max(0, Math.min(1, v)),
  soft = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  }; // metres: one dot of an opening, the rim around it, one repeat of the clouds
// smooth noise from 0 to 1
const dot = (x, z) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  },
  noise = (x, z) => {
    const i = Math.floor(x),
      j = Math.floor(z),
      w = (t) => t * t * (3 - 2 * t),
      u = w(x - i),
      v = w(z - j);
    return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v;
  };
// metres to the edge of a part of the city; below zero inside it
export function edge(p, x, z) {
  let d = Infinity,
    inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j],
      [bx, bz] = p[i],
      ex = bx - ax,
      ez = bz - az,
      t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
// how open the clouds are at a point, with a ragged edge that always leaves the whole drivable part free
export const opening = (p, x, z) => {
  const d = edge(p, x, z);
  if (d < -40) return 1;
  if (d > 200) return 0;
  const n =
    noise(x / 150 + 40, z / 150 + 40) * 0.6 + noise(x / 62 + 9, z / 62 + 9) * 0.28 + noise(x / 27, z / 27) * 0.12;
  return 1 - soft(18, 74, d - n * 125);
};

const layer = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export class Clouds {
  // levels: id of an area -> how far the clouds over it are open right now
  constructor(areas, levels) {
    this.areas = areas;
    this.levels = levels;
    this.cuts = new Map();
    const i = new Image();
    this.sheet = new Promise((ok) => {
      i.onload = () => ok((this.image = i));
      i.onerror = () => ok(null);
    });
    i.src = '/tex/clouds.jpg';
  }
  // one opening: its shape, the glow of the city's lights on the clouds around it, and for a half open one the gaps and the paler drifts between them
  cut(a) {
    if (this.cuts.has(a.id)) return this.cuts.get(a.id);
    const xs = a.play.map((p) => p[0]),
      zs = a.play.map((p) => p[1]),
      x0 = Math.min(...xs) - PAD,
      z0 = Math.min(...zs) - PAD,
      w = Math.ceil((Math.max(...xs) + PAD - x0) / M),
      h = Math.ceil((Math.max(...zs) + PAD - z0) / M),
      hole = layer(w, h),
      glow = layer(w, h),
      gaps = layer(w, h),
      mist = layer(w, h),
      A = new ImageData(w, h),
      B = new ImageData(w, h),
      C = new ImageData(w, h),
      D = new ImageData(w, h);
    for (let j = 0, k = 0; j < h; j++)
      for (let i = 0; i < w; i++, k += 4) {
        const x = x0 + (i + 0.5) * M,
          z = z0 + (j + 0.5) * M,
          d = edge(a.play, x, z);
        A.data[k + 3] = opening(a.play, x, z) * 255;
        const gap = soft(
          0.36,
          0.64,
          noise(x / 210 + 70, z / 210) * 0.55 + noise(x / 85, z / 85 + 30) * 0.3 + noise(x / 36, z / 36) * 0.15,
        );
        C.data[k + 3] = A.data[k + 3] * gap;
        D.data[k] = 158;
        D.data[k + 1] = 174;
        D.data[k + 2] = 208;
        D.data[k + 3] = A.data[k + 3] * (1 - gap) * 0.34;
        const g = Math.exp(d < 0 ? d / 45 : -d / 120) * (1 - soft(PAD * 0.4, PAD, d));
        B.data[k] = 255;
        B.data[k + 1] = 150;
        B.data[k + 2] = 66;
        B.data[k + 3] = g * 150;
      }
    hole.getContext('2d').putImageData(A, 0, 0);
    glow.getContext('2d').putImageData(B, 0, 0);
    gaps.getContext('2d').putImageData(C, 0, 0);
    mist.getContext('2d').putImageData(D, 0, 0);
    const c = { hole, glow, gaps, mist, x: x0, z: z0, w: w * M, h: h * M };
    this.cuts.set(a.id, c);
    return c;
  }
  // `g` covers the screen with `d` dots a pixel; X and Z are where the world's origin is, `s` pixels a metre, `t` seconds of wind
  draw(g, { d, s, X, Z, W, H }, t) {
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#1b2231';
    g.fillRect(0, 0, W, H);
    if (this.image) {
      this.tiles ??= [1, 2, 4, 8].map((n) => {
        const w = this.image.width / n,
          c = layer(w, w);
        c.getContext('2d').drawImage(this.image, 0, 0, w, w);
        return [w, g.createPattern(c, 'repeat')];
      });
      /* shrinking the big one on every frame is slow */ for (const [size, wx, wz, alpha] of [
        [SHEET, 9, 3.5, 1],
        [SHEET * 0.61, 17, -5, 0.4],
      ]) {
        const [px, tile] = this.tiles.findLast(([w]) => w >= size * s * d * 0.9) ?? this.tiles[0],
          k = (size / px) * s;
        tile.setTransform(new DOMMatrix([k, 0, 0, k, X + ((wx * t) % size) * s, Z + ((wz * t) % size) * s]));
        g.globalAlpha = alpha;
        g.fillStyle = tile;
        g.fillRect(0, 0, W, H);
      }
    } // two sheets at different speeds, so the clouds keep changing shape
    g.setTransform(d * s, 0, 0, d * s, d * X, d * Z);
    for (const a of this.areas) {
      const v = this.levels[a.id] ?? 0;
      if (!v) continue;
      const c = this.cut(a);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = v * v;
      g.drawImage(c.glow, c.x, c.z, c.w, c.h);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = v;
      g.drawImage(c.hole, c.x, c.z, c.w, c.h);
      if (v < 1) {
        g.globalAlpha = 2.4 * v * (1 - v);
        g.drawImage(c.gaps, c.x, c.z, c.w, c.h);
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = 4 * v * (1 - v);
        g.drawImage(c.mist, c.x, c.z, c.w, c.h);
      } /* half open: drifts of cloud with gaps between them */
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }
}
