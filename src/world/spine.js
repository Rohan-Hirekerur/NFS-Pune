// JM Road's centre line. s = metres along it in traffic direction, lat = metres to the right of it.
export const HALF = 7.5; // carriageway half width
export const KERB = 0.16;
export class Spine {
  constructor(map) {
    const a = map.spine,
      n = a.length / 3;
    this.n = n;
    this.p = a;
    this.clear = map.clear;
    this.s = new Float32Array(n);
    for (let i = 1; i < n; i++)
      this.s[i] = this.s[i - 1] + Math.hypot(a[i * 3] - a[i * 3 - 3], a[i * 3 + 2] - a[i * 3 - 1]);
    this.length = this.s[n - 1];
  }
  seg(s) {
    let lo = 0,
      hi = this.n - 2;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.s[m] <= s) lo = m;
      else hi = m - 1;
    }
    return lo;
  }
  tangentAt(i) {
    const a = Math.max(0, i - 1),
      b = Math.min(this.n - 1, i + 1),
      dx = this.p[b * 3] - this.p[a * 3],
      dz = this.p[b * 3 + 2] - this.p[a * 3 + 2],
      L = Math.hypot(dx, dz);
    return [dx / L, dz / L];
  }
  at(s, lat = 0) {
    s = Math.max(0, Math.min(this.length, s));
    const i = this.seg(s),
      t = (s - this.s[i]) / (this.s[i + 1] - this.s[i]),
      p = this.p,
      l = (k) => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * t;
    const [ax, az] = this.tangentAt(i),
      [bx, bz] = this.tangentAt(i + 1);
    let tx = ax + (bx - ax) * t,
      tz = az + (bz - az) * t;
    const L = Math.hypot(tx, tz);
    tx /= L;
    tz /= L;
    return {
      x: l(0) - tz * lat,
      y: l(1),
      z: l(2) + tx * lat,
      tx,
      tz,
      heading: Math.atan2(tz, tx),
      grade: (p[i * 3 + 4] - p[i * 3 + 1]) / (this.s[i + 1] - this.s[i]),
    };
  }
  // hint = last known segment, which makes per-frame lookups cheap
  project(x, z, hint = -1) {
    const p = this.p;
    let best = 1e18,
      bi = 0,
      bt = 0;
    const scan = (a, b) => {
      for (let i = Math.max(0, a); i < Math.min(this.n - 1, b); i++) {
        const ax = p[i * 3],
          az = p[i * 3 + 2],
          dx = p[i * 3 + 3] - ax,
          dz = p[i * 3 + 5] - az,
          t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))),
          ex = x - ax - t * dx,
          ez = z - az - t * dz,
          d = ex * ex + ez * ez;
        if (d < best) {
          best = d;
          bi = i;
          bt = t;
        }
      }
    };
    if (hint >= 0) scan(hint - 12, hint + 13);
    if (hint < 0 || best > 3600) scan(0, this.n - 1);
    const i = bi * 3,
      dx = p[i + 3] - p[i],
      dz = p[i + 5] - p[i + 2];
    return {
      i: bi,
      s: this.s[bi] + bt * (this.s[bi + 1] - this.s[bi]),
      lat: Math.sign(dx * (z - p[i + 2]) - dz * (x - p[i])) * Math.sqrt(best),
      y: p[i + 1] + bt * (p[i + 4] - p[i + 1]),
    };
  }
}
