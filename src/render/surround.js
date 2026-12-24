// What the paint, glass and chrome of the cars mirror of the street around them: shop boards, lit shopfronts, lamps, neon and signals, each where it really is.
// The lights are known from the city's triangles (src/world/city/panes.js and emitters.js). For every picture they are drawn into one small map of all directions above the ground, by plain arithmetic: nothing is rendered.
// A pixel of the car then looks up once where its reflection goes, so it costs the same with five lights around as with a hundred.
import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  float,
  mix,
  normalWorldGeometry,
  positionWorld,
  reflect,
  smoothstep,
  texture,
  uniform,
  vec3,
} from 'three/tsl';
import { E } from '../world/city/emitters.js';
import { P, COLS } from '../world/city/panes.js';
import { clear, lit } from './streaks.js';
export const REACH = 58, // metres to the farthest light that is mirrored
  BRIGHT = 8; // the brightest value the map can hold
const FADE = 20, // metres in which a light comes up while the car approaches
  LOOK = 8, // in how many pictures every light is checked for houses in between
  EDGE = 1.03, // the map goes a little beyond the horizon, so that its rim has neighbours
  FAR = 1 / 12, // where nothing shines, the reflection is taken to come from 12 m away
  SWELL = 0.3, // lamps and neon are mirrored larger than life by so many metres on every side: wet air glows around them, and a lamp head alone would only be a dot
  HALO = 0.12, // how strong the soft glow around everything is, and which size of the map it comes from: 12 dots wide
  GLOW = 3,
  VIVID = 1.3, // colours a little stronger than they are
  FAINT = 2e-5;
// The map is a round one, as if a hemisphere were pressed flat from below: straight up is in the middle, the horizon the circle of radius 1. It has no seams, and every
// direction has room enough: 1.2 degrees for a dot at the horizon when it is 96 wide.
export const place = (x, y, z) => [x / (1 + y), z / (1 + y)];
export class Surround {
  // surface(x, z): 3 where a house stands. size: dots along the map. most: lights in it at the same time. near: also shift the reflection by where on the car it is seen, light for light
  constructor(surface, { size = 96, most = 120, near = true } = {}) {
    Object.assign(this, { surface, size, most, near });
    this.squares = [];
    this.turn = 0;
    this.n = 0; // how many lights are in the map
    this.at = uniform(new THREE.Vector3()); // the middle of the car
    this.was = new THREE.Vector3(1e9, 0, 0);
    this.rest = 0;
    const n = size * size;
    this.dir = new Float32Array(n * 4); // for every dot: its direction, and how wide it is
    for (let j = 0, o = 0; j < size; j++)
      for (let i = 0; i < size; i++, o += 4) {
        const a = (((i + 0.5) / size) * 2 - 1) * EDGE,
          b = (((j + 0.5) / size) * 2 - 1) * EDGE,
          r = a * a + b * b;
        this.dir.set([(2 * a) / (1 + r), (1 - r) / (1 + r), (2 * b) / (1 + r), (((2 * EDGE) / size) * 2) / (1 + r)], o);
      }
    this.sum = new Float32Array(n * 5); // light, 1 / distance and weight
    // the map in ever smaller sizes, made here too: a panel that is small on the screen reads a small one, and never flickers
    const sizes = [];
    for (let s = size; s >= 1; s >>= 1) sizes.push({ data: new Uint8Array(s * s * 4), width: s, height: s });
    this.half = sizes.slice(1).map((m) => new Float32Array(m.width * m.width * 4));
    this.texture = new THREE.DataTexture(sizes[0].data, size, size);
    Object.assign(this.texture, {
      name: 'surround',
      mipmaps: sizes,
      generateMipmaps: false,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearMipmapLinearFilter,
      needsUpdate: true,
    });
    this.list = []; // the lights in reach: { L, o, pane, s } with their strength s
    this.used = 0;
    this.strong = new Float32Array(4096);
  }
  // The lights of one square of the city. glow: from emitters. panes: from panes
  add(key, glow, panes, x, z, s) {
    const n = (glow?.length ?? 0) / E,
      m = (panes?.length ?? 0) / P;
    if (n + m) this.squares.push({ key, x: x + s / 2, z: z + s / 2, r: s * 0.71, glow, panes, n, m, seen: new Float32Array(n + m).fill(-1), open: new Float32Array(n + m) }); // prettier-ignore
  }
  drop(key) {
    this.squares = this.squares.filter((s) => s.key !== key);
  }
  // x, y, z: the middle of the car. time: the clock of the signals. While the car stands still, the map is made anew only now and then
  update(x, y, z, dt, time) {
    this.rest += dt;
    const w = this.was,
      moved = Math.hypot(x - w.x, y - w.y, z - w.z);
    if (moved < 0.004 && this.rest < 0.1) return false;
    if (moved > 30) for (const s of this.squares) s.seen.fill(-1); // a jump to another place
    w.set(x, y, z);
    this.at.value.copy(w);
    this.choose(x, y, z, this.rest, time);
    this.rest = 0;
    this.sum.fill(0);
    this.n = 0;
    for (let i = 0; i < this.used; i++) {
      const q = this.list[i],
        k = q.fade * (1 - this.least / q.s);
      if (k < 1e-3) continue;
      this.n++;
      if (q.pane) this.pane(q.L, q.o, k);
      else this.lamp(q.L, q.o, k, lit(q.L, q.o, time));
    }
    this.finish();
    return true;
  }
  // Finds what is in reach and how much it matters. When there is more than the map takes, the weakest are left out. A light is as faint as the first one left
  // out when it takes its place, so nothing appears or disappears at once.
  choose(x, y, z, dt, time) {
    this.used = 0;
    this.turn = (this.turn + 1) % LOOK;
    const ease = Math.min(1, dt * 7),
      take = (L, o, pane, s, i, px, pz, nx, nz, from, weight, d) => {
        const S = s.seen;
        if (S[i] < 0) S[i] = s.open[i] = clear(this.surface, px + nx, pz + nz, x, z, from);
        else if ((i + this.turn) % LOOK === 0) s.open[i] = clear(this.surface, px + nx, pz + nz, x, z, from);
        S[i] += (s.open[i] - S[i]) * ease;
        const f = Math.min(1, (REACH - d) / FADE),
          fade = S[i] * f * f * (3 - 2 * f);
        if (fade * weight < FAINT || this.used >= this.strong.length) return;
        const q = (this.list[this.used] ??= {});
        q.L = L;
        q.o = o;
        q.pane = pane;
        q.fade = fade;
        q.s = this.strong[this.used++] = fade * weight;
      };
    for (const s of this.squares) {
      if (Math.hypot(s.x - x, s.z - z) - s.r > REACH) continue;
      for (let i = 0, o = 0; i < s.m; i++, o += P) {
        const L = s.panes,
          dx = L[o] - x,
          dy = L[o + 1] - y,
          dz = L[o + 2] - z,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > REACH * REACH) continue;
        const nx = -L[o + 4] * L[o + 7],
          nz = L[o + 3] * L[o + 7],
          d = Math.sqrt(d2),
          face = -(dx * nx + dz * nz) / d;
        if (face <= 0.01) continue; // seen from behind
        const light = Math.max(L[o + 11], L[o + 12], L[o + 13], L[o + 14], L[o + 15], L[o + 16]);
        take(L, o, true, s, s.n + i, L[o], L[o + 2], nx * 1.5, nz * 1.5, 0.5, (light * L[o + 5] * L[o + 6] * 4 * face) / (d2 + 9), d); // prettier-ignore
      }
      for (let i = 0, o = 0; i < s.n; i++, o += E) {
        const L = s.glow,
          px = (L[o] + L[o + 3]) / 2,
          pz = (L[o + 2] + L[o + 5]) / 2,
          dx = px - x,
          dy = (L[o + 1] + L[o + 4]) / 2 - y,
          dz = pz - z,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > REACH * REACH) continue;
        const c = lit(L, o, time);
        if (!c) continue;
        const d = Math.sqrt(d2);
        take(
          L,
          o,
          false,
          s,
          i,
          px,
          pz,
          0,
          0,
          2.5,
          (Math.max(c[0], c[1], c[2]) * faced(L, o, dx, dy, dz, d)) / (d2 + 1),
          d,
        );
      }
    }
    this.least = 0;
    if (this.used > this.most) this.least = this.strong.subarray(0, this.used).sort()[this.used - this.most - 1];
  }
  pane(L, o, k) {
    const { x, y, z } = this.was,
      tx = L[o + 3],
      tz = L[o + 4],
      s = L[o + 7];
    this.patch(L[o] - x, L[o + 1] - y, L[o + 2] - z, tx, 0, tz, 0, 1, 0, tz * s, 0, -tx * s, L[o + 5], L[o + 6], L, o + 8, COLS, k); // prettier-ignore
  }
  // A lamp or a piece of neon turns towards the car: a short line, as thick as makes up its area from there
  lamp(L, o, k, colour) {
    const { x, y, z } = this.was,
      cx = (L[o] + L[o + 3]) / 2 - x,
      cy = (L[o + 1] + L[o + 4]) / 2 - y,
      cz = (L[o + 2] + L[o + 5]) / 2 - z,
      d = far(cx, cy, cz) || 1,
      nx = cx / d,
      ny = cy / d,
      nz = cz / d,
      area = faced(L, o, cx, cy, cz, d);
    let ux = (L[o + 3] - L[o]) / 2,
      uy = (L[o + 4] - L[o + 1]) / 2,
      uz = (L[o + 5] - L[o + 2]) / 2;
    const along = ux * nx + uy * ny + uz * nz;
    ux -= along * nx;
    uy -= along * ny;
    uz -= along * nz;
    let l = far(ux, uy, uz);
    const a = Math.max(l, Math.sqrt(area) / 2),
      b = area / (4 * a),
      A = a + SWELL,
      B = b + SWELL;
    if (l < 1e-3) {
      l = far(nz, 0, nx) || 1;
      ux = nz;
      uy = 0;
      uz = Math.abs(ny) > 0.999 ? 1 : -nx;
    }
    ux /= l;
    uy /= l;
    uz /= l;
    this.patch(cx, cy, cz, ux, uy, uz, ny * uz - nz * uy, nz * ux - nx * uz, nx * uy - ny * ux, nx, ny, nz, A, B, colour, 0, 1, k * Math.sqrt((a * b) / (A * B))); // prettier-ignore
  }
  // Adds a flat rectangle to the map: middle c, directions u and v along it, n away from the car, half sizes a and b, n colours along u. Its edges are as soft as a dot is wide, and what is
  // smaller than a dot is as dim as it is on average there. So it glides over the dots without a jump.
  patch(cx, cy, cz, ux, uy, uz, vx, vy, vz, nx, ny, nz, a, b, C, co, cols, k) {
    const N = this.size,
      D = this.dir,
      T = this.sum,
      away = cx * nx + cy * ny + cz * nz;
    if (away < 0.05) return;
    // which dots it can reach: its corners and the middles of its edges, with room for the soft edge
    let i0 = 1e9,
      i1 = -1e9,
      j0 = 1e9,
      j1 = -1e9;
    for (let q = 0; q < 9; q++) {
      const s = ((q % 3) - 1) * a,
        t = (Math.floor(q / 3) - 1) * b,
        px = cx + ux * s + vx * t,
        py = cy + uy * s + vy * t,
        pz = cz + uz * s + vz * t,
        e = Math.max(far(px, py, pz) + py, 0.2 * far(px, 0, pz) + 1e-3);
      i0 = Math.min(i0, px / e);
      i1 = Math.max(i1, px / e);
      j0 = Math.min(j0, pz / e);
      j1 = Math.max(j1, pz / e);
    }
    const dot = (v) => ((v / EDGE + 1) / 2) * N,
      bulge = 0.3 + 0.1 * Math.max(dot(i1) - dot(i0), dot(j1) - dot(j0)); // straight lines are slightly bent in the map
    i0 = Math.max(0, Math.ceil(dot(i0) - 1.5 - bulge));
    i1 = Math.min(N - 1, Math.floor(dot(i1) + 0.5 + bulge));
    j0 = Math.max(0, Math.ceil(dot(j0) - 1.5 - bulge));
    j1 = Math.min(N - 1, Math.floor(dot(j1) + 0.5 + bulge));
    const cu = cx * ux + cy * uy + cz * uz,
      cv = cx * vx + cy * vy + cz * vz;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const o = (j * N + i) * 4,
          dx = D[o],
          dy = D[o + 1];
        if (dy < -0.12) continue; // the corners of the map, which nobody looks at
        const dz = D[o + 2],
          h = dx * nx + dy * ny + dz * nz;
        if (h < 0.02) continue;
        const t = away / h,
          ey = D[o + 3] * t,
          q = Math.abs((dx * vx + dy * vy + dz * vz) * t - cv);
        if (q > b + ey) continue;
        const s = (dx * ux + dy * uy + dz * uz) * t - cu,
          ex = ey / h;
        if (Math.abs(s) > a + ex) continue;
        const w = k * (soft((q + b) / ey) - soft((q - b) / ey)) * (soft((s + a) / ex) - soft((s - a) / ex));
        if (w <= 0) continue;
        // the colour there, between the two nearest ones
        const f = Math.max(0, Math.min(cols - 1, ((s / a + 1) / 2) * cols - 0.5)),
          m = Math.min(cols - 1, Math.floor(f)),
          g = f - m,
          A = co + m * 3,
          B = co + Math.min(cols - 1, m + 1) * 3,
          r0 = C[A] + (C[B] - C[A]) * g,
          g0 = C[A + 1] + (C[B + 1] - C[A + 1]) * g,
          b0 = C[A + 2] + (C[B + 2] - C[A + 2]) * g,
          O = (j * N + i) * 5,
          lum = w * (r0 * 0.3 + g0 * 0.55 + b0 * 0.15);
        T[O] += w * r0;
        T[O + 1] += w * g0;
        T[O + 2] += w * b0;
        T[O + 3] += lum / t;
        T[O + 4] += lum;
      }
  }
  // From sums to bytes: square roots, and all the smaller sizes
  finish() {
    const [big, ...small] = this.texture.mipmaps,
      T = this.sum;
    let N = this.size;
    for (let i = 0, o = 0; i < T.length; i += 5, o += 4) {
      if (!T[i + 4]) {
        T[i + 3] = FAR; // dark, as most of the map is
        big.data[o] = big.data[o + 1] = big.data[o + 2] = 0;
        big.data[o + 3] = FAR * 510 + 0.5;
        continue;
      }
      const l = T[i] * 0.3 + T[i + 1] * 0.55 + T[i + 2] * 0.15;
      for (let k = 0; k < 3; k++) T[i + k] = Math.max(0, l + (T[i + k] - l) * VIVID);
      T[i + 3] = (T[i + 3] + 0.02 * FAR) / (T[i + 4] + 0.02);
      write(big.data, o, T[i], T[i + 1], T[i + 2], T[i + 3]);
    }
    let from = T,
      wide = 5;
    small.forEach((m, l) => {
      const M = m.width,
        to = this.half[l];
      for (let j = 0, o = 0; j < M; j++)
        for (let i = 0; i < M; i++, o += 4) {
          const p = (2 * j * N + 2 * i) * wide,
            r = p + wide,
            q = p + N * wide,
            s = q + wide;
          for (let k = 0; k < 4; k++) to[o + k] = (from[p + k] + from[r + k] + from[q + k] + from[s + k]) / 4;
        }
      if (l === GLOW - 1) blur(to, M);
      for (let o = 0; o < to.length; o += 4) write(m.data, o, to[o], to[o + 1], to[o + 2], to[o + 3]);
      from = to;
      wide = 4;
      N = M;
    });
    this.texture.needsUpdate = true;
  }
  // For a material: the light that a surface mirrors. The graphics chip picks the size of the map by how fast the direction changes from pixel to pixel, so a reflection
  // is always as wide and as dim as it is on average within its pixel.
  seen(normal = normalWorldGeometry) {
    const R = reflect(positionWorld.sub(cameraPosition).normalize(), normal).toVar(),
      rel = positionWorld.sub(this.at),
      spot = (d) => {
        const u = d.normalize();
        return u.xz
          .div(u.y.abs().add(1))
          .div(2 * EDGE)
          .add(0.5); // below the horizon the wet road mirrors the same lights
      },
      // where on the car it is seen shifts the reflection of near lights more than that of far ones
      wide = this.near && texture(this.texture, spot(R)).level(GLOW).toVar(),
      c = texture(this.texture, spot(R.add(rel.mul(wide ? wide.a.mul(0.5) : FAR)))).rgb.toVar();
    return c
      .mul(c)
      .add(wide ? wide.rgb.mul(wide.rgb).mul(HALO) : 0) // from the same look
      .mul(BRIGHT)
      .mul(mix(float(0.3), float(1), smoothstep(-0.08, 0.05, R.y)));
  }
}
// Softens a small map in both directions, or its coarse grid would show in the glow
const blur = (d, M) => {
  for (const step of [4, M * 4])
    for (let a = 0; a < M; a++) {
      const from = a * (step === 4 ? M * 4 : 4);
      for (let k = 0; k < 4; k++) {
        let last = d[from + k];
        for (let i = 0; i < M; i++) {
          const o = from + i * step + k,
            here = d[o],
            next = i < M - 1 ? d[o + step] : here;
          d[o] = (last + 2 * here + next) / 4;
          last = here;
        }
      }
    }
};
const far = (x, y, z) => Math.sqrt(x * x + y * y + z * z), // Math.hypot is many times slower
  soft = (q) => (q <= -1 ? 0 : q >= 1 ? 1 : 0.5 + q * (0.75 - 0.25 * q * q)),
  write = (d, o, r, g, b, near) => {
    d[o + 3] = Math.min(255, near * 510 + 0.5);
    if (r + g + b <= 0) return void (d[o] = d[o + 1] = d[o + 2] = 0);
    d[o] = Math.min(255, Math.sqrt(r / BRIGHT) * 255 + 0.5);
    d[o + 1] = Math.min(255, Math.sqrt(g / BRIGHT) * 255 + 0.5);
    d[o + 2] = Math.min(255, Math.sqrt(b / BRIGHT) * 255 + 0.5);
  };
// How much of a light's area is seen from the car, which lies at -dx, -dy, -dz from it
const faced = (L, o, dx, dy, dz, d) => {
  const face = -(L[o + 6] * dx + L[o + 7] * dy + L[o + 8] * dz) / d;
  return (L[o + 13] ? Math.abs(face) : Math.max(0, face)) + (L[o + 9] - far(L[o + 6], L[o + 7], L[o + 8])) / 4;
};
