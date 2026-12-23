// Bakes shaped text into polygon outlines: draw big in Chrome, trace the edge, simplify, pack.
import fs from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright-core';
const F =
  (process.env.FONTS ?? decodeURIComponent(new URL('../../data/models/signs/fonts', import.meta.url).pathname)) + '/'; // the fonts tools/build-signs.mjs uses
// Adds only the texts that letters.json does not have yet. To draw one again, delete it there first.
// [[key, text, font, tolerance], ...] -> { key: outlines }
export async function bake(T) {
  const srv = http
    .createServer((q, s) => {
      if (q.url === '/')
        return s.writeHead(200, { 'content-type': 'text/html;charset=utf-8' }).end('<meta charset=utf-8><body>');
      if (!fs.existsSync(F + q.url.slice(1))) return s.writeHead(404).end();
      s.writeHead(200).end(fs.readFileSync(F + q.url.slice(1)));
    })
    .listen(0);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] }),
    p = await b.newPage();
  p.on('pageerror', (e) => console.log(e));
  await p.goto(`http://localhost:${srv.address().port}/`);
  const out = await p.evaluate(async (T) => {
    for (const [n, f] of [
      ['mukta', 'mukta8'],
      ['yatra', 'yatra'],
      ['rozha', 'rozha'],
    ])
      for (const [part, range] of [
        ['devanagari', 'U+900-97F,U+200C-200D,U+20A8,U+20B9,U+25CC'],
        ['latin', 'U+0-FF,U+2013-2026'],
      ]) {
        const ff = new FontFace(n, `url(/${f}-${part}.woff2)`, { unicodeRange: range });
        await ff.load();
        document.fonts.add(ff);
      }
    const S = 200,
      R = {};
    for (const [key, text, font, tol = 1] of T) {
      const c = document.createElement('canvas'),
        x = c.getContext('2d', { willReadFrequently: true });
      x.font = `${S}px ${font}`;
      const w = Math.ceil(x.measureText(text).width),
        pad = 30;
      c.width = w + pad * 2;
      c.height = S * 1.9;
      x.font = `${S}px ${font}`;
      x.fillStyle = '#fff';
      const base = Math.round(S * 1.25);
      x.fillText(text, pad, base);
      const W = c.width,
        H = c.height,
        d = x.getImageData(0, 0, W, H).data,
        A = (i, j) => d[(j * W + i) * 4 + 3] / 255 - 0.5;
      // marching squares, edges keyed by grid edge so segments chain without searching
      const next = new Map(),
        pos = new Map(),
        eh = (i, j) => (j * W + i) * 2,
        ev = (i, j) => (j * W + i) * 2 + 1;
      const put = (k, x, y) => pos.set(k, [x, y]);
      for (let j = 0; j < H - 1; j++)
        for (let i = 0; i < W - 1; i++) {
          const a = A(i, j),
            b = A(i + 1, j),
            e = A(i + 1, j + 1),
            f = A(i, j + 1),
            m = (a > 0) | ((b > 0) << 1) | ((e > 0) << 2) | ((f > 0) << 3);
          if (m === 0 || m === 15) continue;
          const t = eh(i, j),
            bt = eh(i, j + 1),
            l = ev(i, j),
            r = ev(i + 1, j);
          if (a > 0 !== b > 0) put(t, i + a / (a - b), j);
          if (f > 0 !== e > 0) put(bt, i + f / (f - e), j + 1);
          if (a > 0 !== f > 0) put(l, i, j + a / (a - f));
          if (b > 0 !== e > 0) put(r, i + 1, j + b / (b - e));
          const seg = {
            1: [[l, t]],
            2: [[t, r]],
            3: [[l, r]],
            4: [[r, bt]],
            5: [
              [l, t],
              [r, bt],
            ],
            6: [[t, bt]],
            7: [[l, bt]],
            8: [[bt, l]],
            9: [[bt, t]],
            10: [
              [t, r],
              [bt, l],
            ],
            11: [[bt, r]],
            12: [[r, l]],
            13: [[r, t]],
            14: [[t, l]],
          }[m];
          for (const [u, v] of seg) next.set(u, v);
        }
      const loops = [],
        done = new Set();
      for (const s of next.keys()) {
        if (done.has(s)) continue;
        const L = [];
        let k = s;
        while (k !== undefined && !done.has(k)) {
          done.add(k);
          L.push(pos.get(k));
          k = next.get(k);
        }
        if (L.length > 12) loops.push(L);
      }
      const dp = (L, e) => {
        const n = L.length;
        let far = 0,
          fd = 0;
        for (let i = 0; i < n; i++) {
          const q = Math.hypot(L[i][0] - L[0][0], L[i][1] - L[0][1]);
          if (q > fd) {
            fd = q;
            far = i;
          }
        }
        const keep = new Uint8Array(n + 1);
        keep[0] = keep[far] = keep[n] = 1;
        const Q = (i) => L[i % n],
          go = (a, b) => {
            let m = 0,
              k = -1;
            const [ax, ay] = Q(a),
              [bx, by] = Q(b),
              l = Math.hypot(bx - ax, by - ay) || 1e-9;
            for (let i = a + 1; i < b; i++) {
              const q = Math.abs((Q(i)[0] - ax) * (by - ay) - (Q(i)[1] - ay) * (bx - ax)) / l;
              if (q > m) {
                m = q;
                k = i;
              }
            }
            if (m > e) {
              keep[k] = 1;
              go(a, k);
              go(k, b);
            }
          };
        go(0, far);
        go(far, n);
        return L.filter((_, i) => keep[i]);
      };
      const area = (L) =>
        L.reduce((s, p, i) => {
          const q = L[(i + 1) % L.length];
          return s + p[0] * q[1] - q[0] * p[1];
        }, 0) / 2;
      const C = loops
        .map((L) => dp(L, tol).map(([x, y]) => [Math.round(x - pad), Math.round(base - y)]))
        .filter((L) => L.length > 2 && Math.abs(area(L)) > 30)
        .map((L) => ({ L, a: area(L) }));
      const sgn = Math.sign(C.reduce((m, c) => (Math.abs(c.a) > Math.abs(m.a) ? c : m), C[0]).a),
        inside = (p, L) => {
          let r = false;
          for (let i = 0, j = L.length - 1; i < L.length; j = i++)
            if (
              L[i][1] > p[1] !== L[j][1] > p[1] &&
              p[0] < ((L[j][0] - L[i][0]) * (p[1] - L[i][1])) / (L[j][1] - L[i][1]) + L[i][0]
            )
              r = !r;
          return r;
        };
      const outs = C.filter((c) => Math.sign(c.a) === sgn),
        hol = C.filter((c) => Math.sign(c.a) !== sgn),
        ord = [];
      for (const o of outs) {
        ord.push([0, o.L]);
        for (const h of hol)
          if (!h.u && inside(h.L[0], o.L)) {
            h.u = 1;
            ord.push([1, h.L]);
          }
      }
      R[key] = { w, ord };
    }
    return R;
  }, T);
  await b.close();
  srv.close();
  const enc = {};
  let pts = 0;
  for (const [k, r] of Object.entries(out)) {
    const B = [],
      i16 = (v) => B.push(v & 255, (v >> 8) & 255);
    i16(r.w);
    for (const [h, L0] of r.ord) {
      const L = [];
      L0.forEach((p, i) => {
        const q = L0[(i + 1) % L0.length],
          n = Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / 120));
        for (let s = 0; s < n; s++)
          L.push([Math.round(p[0] + ((q[0] - p[0]) * s) / n), Math.round(p[1] + ((q[1] - p[1]) * s) / n)]);
      });
      pts += L.length;
      i16(L.length | (h << 15));
      i16(L[0][0]);
      i16(L[0][1]);
      for (let i = 1; i < L.length; i++) B.push((L[i][0] - L[i - 1][0]) & 255, (L[i][1] - L[i - 1][1]) & 255);
    }
    enc[k] = Buffer.from(B).toString('base64');
  }
  return Object.defineProperty(enc, 'info', { value: { pts, out } });
}
if (process.argv[1] === decodeURIComponent(new URL(import.meta.url).pathname)) {
  const had = JSON.parse(fs.readFileSync(new URL('./letters.json', import.meta.url))),
    T = JSON.parse(fs.readFileSync(new URL('./texts.json', import.meta.url))).filter((t) => !had[t[0]]),
    enc = await bake(T),
    { pts, out } = enc.info;
  fs.writeFileSync(new URL('./letters.json', import.meta.url), JSON.stringify({ ...had, ...enc }));
  console.log(Object.keys(enc).length, 'texts', pts, 'points', JSON.stringify(enc).length, 'bytes');
  for (const k in enc)
    console.log(
      k,
      out[k].w,
      out[k].ord.reduce((s, o) => s + o[1].length, 0),
    );
}
