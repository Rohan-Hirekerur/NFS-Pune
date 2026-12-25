// Turns freely licensed 3D models into the prop pack in public/props (see CREDITS.md for the sources).
// Usage: node tools/build-models.mjs [all | name,name,...]   (env: MODELS=folder for downloaded sources and per-kind cache, LIMIT=seconds)
// Without names only what is missing from the cache is built. After LIMIT seconds it packs what it has; run it again to continue. The same file runs in Node and inside one headless Chrome page.
if (typeof window === 'undefined') await node();
else window.build = build;

async function node() {
  const [http, fs, path, os, url] = await Promise.all(
    ['http', 'fs', 'path', 'os', 'url'].map((m) => import(/* @vite-ignore */ `node:${m}`).then((x) => x.default)),
  );
  const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..'),
    dir = process.env.MODELS ?? path.join(root, 'data/models/props'),
    cache = path.join(dir, 'cache'),
    out = path.join(root, 'public/props'),
    { chromium } = await import('playwright-core');
  const { KINDS, SOURCES, LAYERS } = specs(),
    all = process.argv[2] === 'all',
    only = all ? [] : (process.argv[2]?.split(',') ?? []),
    kinds = Object.keys(KINDS);
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(out, { recursive: true });
  const get = async (u, f) => {
    if (fs.existsSync(f)) return;
    const r = await fetch(u, { headers: { 'user-agent': 'asset-fetch/1.0' } });
    if (!r.ok) throw new Error(`${r.status} ${u}`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  };
  for (const [k, s] of Object.entries(SOURCES))
    if (s.uid)
      await get(
        `https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/${s.dir}/${s.uid}.glb`,
        path.join(dir, k + '.glb'),
      );
    else if (s.ph) {
      const d = path.join(dir, s.ph),
        f = path.join(d, s.ph + '.gltf');
      if (fs.existsSync(f)) continue;
      const j = (await (await fetch('https://api.polyhaven.com/files/' + s.ph)).json()).gltf['1k'].gltf;
      for (const i in j.include) {
        const t = path.normalize(path.join(d, i));
        if (t.startsWith(d)) await get(j.include[i].url, t);
      }
      await get(j.url, f);
    } else if (s.page) {
      // Sketchfab hands it out only after a login, so it is fetched by hand
      const f = path.join(dir, k + '.glb');
      if (!fs.existsSync(f)) throw new Error(`Download ${s.page} as GLB and put it at ${f}`);
    } else await get(s.font, path.join(dir, k + '.ttf'));
  const todo = kinds.filter((k) => all || only.includes(k) || !fs.existsSync(path.join(cache, k + '.json'))),
    layers = Object.keys(LAYERS).filter(
      (l) => all || only.includes(l) || !fs.existsSync(path.join(cache, l + '.webp')),
    );
  const html = `<!doctype html><meta charset=utf-8><script type=importmap>{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type=module src="/tools/build-models.mjs"></script>`,
    type = { js: 'text/javascript', mjs: 'text/javascript', gltf: 'application/json', jpg: 'image/jpeg' };
  const srv = http
    .createServer((q, s) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(html);
      if (q.method === 'POST') {
        const b = [];
        q.on('data', (d) => b.push(d)).on('end', () => {
          fs.writeFileSync(path.join(cache, path.basename(u)), Buffer.concat(b));
          s.end();
        });
        return;
      }
      const f = u.startsWith('/src/') ? path.join(dir, u.slice(5)) : path.join(root, u);
      if (!fs.existsSync(f)) return s.writeHead(404).end();
      s.writeHead(200, { 'content-type': type[f.split('.').pop()] ?? 'application/octet-stream' });
      fs.createReadStream(f).pipe(s);
    })
    .listen(0);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }),
    p = await b.newPage();
  p.on('pageerror', (e) => console.log('PAGE', e.message));
  p.on('console', (m) => m.type() === 'log' && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`);
  await p.waitForFunction('window.build', null, { timeout: 20000 });
  const t0 = Date.now(),
    bad = await p.evaluate(([k, l, s]) => window.build(k, l, s), [todo, layers, +(process.env.LIMIT ?? 85)]);
  await b.close();
  srv.close();
  console.log(
    `${todo.length} kinds, ${layers.length} layers in ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    bad.length ? 'NOT DONE ' + bad.join(' ') : '',
  );
  // pack: only layers that some kind really uses are kept
  const js = {},
    used = ['signs'];
  for (const k of kinds) {
    const f = path.join(cache, k + '.json');
    if (!fs.existsSync(f)) {
      console.log('missing', k);
      continue;
    }
    js[k] = JSON.parse(fs.readFileSync(f));
    for (const l of js[k].layers) if (!used.includes(l)) used.push(l);
  }
  const chunks = [],
    res = { size: 512, skins: used.length, kinds: {} };
  let at = 0;
  const put = (buf) => {
    const o = at;
    chunks.push(buf);
    at += buf.length;
    const pad = (4 - (at % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      at += pad;
    }
    return o;
  };
  for (const k in js) {
    const raw = fs.readFileSync(path.join(cache, k + '.bin')),
      map = js[k].layers.map((l) => used.indexOf(l));
    res.kinds[k] = {
      box: js[k].box.map((v) => +v.toFixed(3)),
      lods: js[k].lods.map((L) => {
        const o = {};
        for (const a in L) {
          const [s, n, w] = L[a],
            buf = Buffer.from(raw.subarray(s, s + n * (a === 'i' ? w : a === 'p' || a === 'uv' ? 4 : 1)));
          if (a === 'm') for (let i = 0; i < n; i += 4) buf[i] = map[buf[i]];
          o[a] = a === 'i' ? [put(buf), n, w] : [put(buf), n];
        }
        return o;
      }),
    };
  }
  fs.writeFileSync(path.join(out, 'props.bin'), Buffer.concat(chunks));
  fs.writeFileSync(path.join(out, 'props.json'), JSON.stringify(res));
  for (const f of fs.readdirSync(out)) if (/^skin-/.test(f)) fs.unlinkSync(path.join(out, f));
  let img = 0;
  used.forEach((l, i) => {
    const f = path.join(out, `skin-${String(i).padStart(2, '0')}.webp`);
    fs.copyFileSync(path.join(cache, l + '.webp'), f);
    img += fs.statSync(f).size;
  });
  for (const k in res.kinds)
    console.log(
      k.padEnd(10),
      res.kinds[k].lods
        .map((l) => `${l.i[1] / 3} tri / ${l.p[1] / 3} v`)
        .join('  |  ')
        .padEnd(44),
      res.kinds[k].box.join(' '),
    );
  console.log('layers', used.map((l, i) => i + ':' + l).join(' '));
  const wrong = check(res, Buffer.concat(chunks));
  console.log(
    wrong.length ? 'CHECK FAILED\n  ' + wrong.join('\n  ') : `check passed: ${Object.keys(res.kinds).length} kinds`,
  );
  console.log(`props.bin ${(at / 1e6).toFixed(2)} MB, skins ${(img / 1e6).toFixed(2)} MB`);
}

// sizes in metres [length, height, width] each kind must come close to, then: whole index range, unit normals, known skins, no empty level
function check(res, bin) {
  const want = {
      auto: [2.6, 1.7, 1.4],
      bus: [10.5, 2.8, 2.5],
      amby: [4.3, 1.6, 1.8],
      fiat: [3.6, 1.45, 1.45],
      retro: [4.4, 1.3, 1.7],
      sedan: [4.4, 1.45, 1.75],
      hatch: [3.9, 1.5, 1.75],
      nano: [3.1, 1.65, 1.6],
      truck: [6, 2.7, 2.4],
      mini: [3.5, 1.8, 1.7],
      scooter: [1.85, 1.35, 0.8],
      moped: [1.85, 1.35, 0.75],
      pulsar: [2, 1.25, 0.9],
      classic: [2.05, 1.2, 0.75],
      bhel: [1.5, 2.6, 1.8],
      stall: [1.6, 2, 2.1],
      busstop: [1.35, 2.2, 3.5],
      postbox: [0.5, 1.6, 0.5],
      dpbox: [0.55, 1.4, 1.1],
      bench: [0.65, 0.8, 1.8],
      bin: [0.45, 1.6, 1.2],
      dog: [0.95, 0.65, 0.25],
      cow: [2.2, 1.2, 0.6],
      palm: [6, 11, 6],
      pumpunit: [0.6, 1.7, 0.9],
      tank: [1.1, 1.5, 1.1],
      ac: [0.4, 0.66, 0.85],
      dish: [0.6, 0.65, 0.7],
      barrier: [1.75, 1.15, 1.6],
      cone: [0.45, 0.7, 0.45],
      chairs: [2, 0.88, 2],
    },
    bad = [];
  for (const k in res.kinds) {
    const { box: b, lods } = res.kinds[k],
      size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]],
      w = want[k] ?? (/^person/.test(k) ? [k === 'person0' ? 1 : 0.42, 1.65, 0.55] : [2, 1.75, 0.85]);
    size.forEach((v, i) => {
      if (v < w[i] * 0.62 || v > w[i] * 1.55)
        bad.push(`${k}: ${'length height width'.split(' ')[i]} ${v.toFixed(2)} m, expected about ${w[i]}`);
    });
    if (Math.abs(b[1]) > 0.06 && k !== 'ac') bad.push(`${k}: lowest point at ${b[1]}`);
    if (lods.length !== 2 || !lods[1].i[1] || lods[1].i[1] >= lods[0].i[1])
      bad.push(`${k}: levels ${lods.map((l) => l.i[1] / 3)}`);
    lods.forEach((L, q) => {
      const n = L.p[1] / 3,
        at = (A, a) =>
          new A(bin.buffer.slice(bin.byteOffset + a[0], bin.byteOffset + a[0] + a[1] * A.BYTES_PER_ELEMENT)),
        I = at(L.i[2] === 4 ? Uint32Array : Uint16Array, L.i),
        N = at(Int8Array, L.n),
        M = at(Uint8Array, L.m),
        P = at(Float32Array, L.p),
        U = at(Float32Array, L.uv);
      if (
        L.n[1] !== n * 4 ||
        L.uv[1] !== n * 2 ||
        L.c[1] !== n * 4 ||
        L.m[1] !== n * 4 ||
        [L.p, L.n, L.uv, L.c, L.m, L.i].some((a) => a[0] % 4)
      )
        bad.push(`${k} ${q}: array lengths or alignment`);
      if (I.some((v) => v >= n)) bad.push(`${k} ${q}: index out of range`);
      if (P.some((v) => !Number.isFinite(v)) || U.some((v) => !Number.isFinite(v))) bad.push(`${k} ${q}: not a number`);
      let odd = 0,
        light = [0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const l = Math.hypot(N[i * 4], N[i * 4 + 1], N[i * 4 + 2]) / 127;
        if (l < 0.96 || l > 1.04) odd++;
        if (M[i * 4] >= res.skins || M[i * 4 + 3] > 3) bad.push(`${k} ${q}: skin or light`);
        else light[M[i * 4 + 3]]++;
      }
      if (odd) bad.push(`${k} ${q}: ${odd} normals not unit length`);
      if (
        /^(auto|bus|amby|fiat|retro|sedan|hatch|nano|truck|mini|scooter|moped|pulsar|classic)(_r)?$/.test(k) &&
        (!light[1] || !light[2])
      )
        bad.push(`${k} ${q}: no ${light[1] ? 'tail' : 'head'} lamp`);
    });
  }
  return bad;
}

// ------------------------------------------------------------------ page side
async function build(kinds, layers, limit) {
  const t0 = performance.now(),
    late = () => performance.now() - t0 > limit * 1000;
  const T = await import('three'),
    { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'),
    { MeshoptSimplifier: Simp } = await import('/node_modules/meshoptimizer/meshopt_simplifier.js'),
    { MeshoptEncoder: Enc } = await import('/node_modules/meshoptimizer/meshopt_encoder.js');
  await Simp.ready;
  await Enc.ready;
  const { KINDS, SOURCES, LAYERS, FONTS } = specs(),
    lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    bad = [],
    files = new Map(),
    ld = new GLTFLoader();
  for (const f of FONTS) {
    const x = new FontFace(f, `url(/src/${f}.ttf)`);
    await x.load();
    document.fonts.add(x);
  }
  const source = (id) => {
    if (!files.has(id)) {
      const s = SOURCES[id];
      files.set(
        id,
        ld.loadAsync(s.ph ? `/src/${s.ph}/${s.ph}.gltf` : `/src/${id}.glb`).then((g) => {
          g.scene.updateMatrixWorld(true);
          const mats = {},
            maps = {};
          g.scene.traverse((o) => {
            if (o.isMesh) mats[o.material.name] = o.material;
          });
          return { scene: g.scene, mats, maps };
        }),
      );
    }
    return files.get(id);
  };
  const canvas = (w, h = w) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: true });
  };
  // colour at a texture coordinate, linear light
  const sampler = (s, m) => {
    if (!(m.name in s.maps)) {
      const i = m.map?.image;
      if (!i) s.maps[m.name] = null;
      else {
        const g = canvas(256);
        g.drawImage(i, 0, 0, 256, 256);
        s.maps[m.name] = g.getImageData(0, 0, 256, 256).data;
      }
    }
    const d = s.maps[m.name],
      k = m.color ?? new T.Color(1, 1, 1);
    return (u, v) => {
      if (!d) return [k.r, k.g, k.b, 1];
      const x = Math.min(255, Math.floor((u - Math.floor(u)) * 256)),
        y = Math.min(255, Math.floor((v - Math.floor(v)) * 256)),
        i = (y * 256 + x) * 4;
      return [lin(d[i] / 255) * k.r, lin(d[i + 1] / 255) * k.g, lin(d[i + 2] / 255) * k.b, d[i + 3] / 255];
    };
  };

  // ---- triangle soup: P position, N normal, U uv, C colour + paint mask, M layer/rough/metal/light, all per corner
  const names = [],
    layerId = (l) => {
      let i = names.indexOf(l);
      if (i < 0) {
        i = names.length;
        names.push(l);
      }
      return i;
    };
  const soup = () => ({ P: [], N: [], U: [], C: [], M: [] }),
    count = (g) => g.P.length / 9;
  const slot = (l) => {
    const [name, i = '0'] = l.split('/');
    return { name, r: LAYERS[name].slots?.[+i]?.rect ?? [0, 0, 1, 1] };
  };
  function put(g, p, n, uv, L) {
    // one triangle with a look: { l layer/slot, c tint, p paint (1 vehicle, 0.5 clothes), r rough, m metal, g light type (3 = always on, strength e up to 3 kept in the metal byte), uv }
    const flat = !L.l,
      s = slot(L.l ?? 'signs'),
      [x, y, w, h] = s.r,
      id = layerId(s.name),
      full = w === 1 && h === 1,
      cu = (uv[0] + uv[2] + uv[4]) / 3,
      cv = (uv[1] + uv[3] + uv[5]) / 3,
      fu = Math.floor(cu),
      fv = Math.floor(cv),
      c = L.c ?? [1, 1, 1];
    for (let k = 0; k < 3; k++) {
      g.P.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
      g.N.push(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]);
      if (flat) g.U.push(0.004, 0.004);
      else {
        let u = uv[k * 2] - fu,
          v = uv[k * 2 + 1] - fv;
        if (!full) {
          u = Math.min(1, Math.max(0, u));
          v = Math.min(1, Math.max(0, v));
        }
        g.U.push(x + u * w, y + v * h);
      }
      g.C.push(c[0], c[1], c[2], L.p ?? 0);
      g.M.push(id, L.r ?? 0.6, L.g === 3 ? (L.e ?? 1) / 3 : (L.m ?? 0), L.g ?? 0);
    }
  }
  const join = (...gs) => {
    const o = soup();
    for (const g of gs) for (const k in o) for (let i = 0; i < g[k].length; i++) o[k].push(g[k][i]);
    return o;
  };
  const pick = (g, f) => {
    const o = soup(),
      n = count(g);
    for (let i = 0; i < n; i++)
      if (f(i)) {
        for (const [k, s] of [
          ['P', 9],
          ['N', 9],
          ['U', 6],
          ['C', 12],
          ['M', 12],
        ])
          for (let j = i * s; j < i * s + s; j++) o[k].push(g[k][j]);
      }
    return o;
  };
  const face = (P, i) => {
    const o = i * 9,
      ax = P[o + 3] - P[o],
      ay = P[o + 4] - P[o + 1],
      az = P[o + 5] - P[o + 2],
      bx = P[o + 6] - P[o],
      by = P[o + 7] - P[o + 1],
      bz = P[o + 8] - P[o + 2];
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  };
  // new normals averaged over neighbours that meet at less than the crease angle
  function smooth(g, crease = 50) {
    const n = count(g),
      F = [],
      at = new Map(),
      cos = Math.cos((crease * Math.PI) / 180),
      key = (i) => `${Math.round(g.P[i] * 2e3)},${Math.round(g.P[i + 1] * 2e3)},${Math.round(g.P[i + 2] * 2e3)}`;
    for (let i = 0; i < n; i++) {
      const f = face(g.P, i),
        l = Math.hypot(...f) || 1e-12;
      F.push([f[0] / l, f[1] / l, f[2] / l, l]);
      for (let k = 0; k < 3; k++) {
        const q = key(i * 9 + k * 3);
        if (!at.has(q)) at.set(q, []);
        at.get(q).push(i);
      }
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const o = i * 9 + k * 3,
          a = F[i];
        let x = 0,
          y = 0,
          z = 0;
        for (const j of at.get(key(o))) {
          const b = F[j];
          if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] >= cos) {
            x += b[0] * b[3];
            y += b[1] * b[3];
            z += b[2] * b[3];
          }
        }
        const l = Math.hypot(x, y, z) || 1;
        g.N[o] = x / l;
        g.N[o + 1] = y / l;
        g.N[o + 2] = z / l;
      }
    return g;
  }

  // ---- shapes built in code, in final metres
  const shapes = {
    soup,
    join,
    put,
    smooth,
    pick,
    count,
    canvas,
    quad(
      g,
      a,
      b,
      c,
      d,
      L,
      uv = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    ) {
      const f = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        e = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
        n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]],
        l = Math.hypot(...n) || 1,
        N = n.map((v) => v / l);
      put(g, [...a, ...b, ...c], [...N, ...N, ...N], [...uv[0], ...uv[1], ...uv[2]], L);
      put(g, [...a, ...c, ...d], [...N, ...N, ...N], [...uv[0], ...uv[2], ...uv[3]], L);
    },
    box(g, [x, y, z], [a, b, c], L) {
      const v = (i, j, k) => [x + i * a, y + j * b, z + k * c];
      for (const s of [-1, 1]) {
        this.quad(g, v(s, -1, s), v(s, -1, -s), v(s, 1, -s), v(s, 1, s), L);
        this.quad(g, v(-s, -1, s), v(s, -1, s), v(s, 1, s), v(-s, 1, s), L);
        this.quad(g, v(-1, s, s), v(1, s, s), v(1, s, -s), v(-1, s, -s), L);
      }
    },
    // closed rings of equal length, joined into a skin
    loft(g, rings, L, cap = true) {
      const t = soup(),
        look = typeof L === 'function' ? L : () => L,
        n = rings[0].length;
      for (let i = 0; i + 1 < rings.length; i++)
        for (let k = 0; k < n; k++) {
          const a = rings[i][k],
            b = rings[i][(k + 1) % n],
            c = rings[i + 1][(k + 1) % n],
            d = rings[i + 1][k];
          this.quad(t, a, b, c, d, look(i, k), [
            [k / n, i / (rings.length - 1)],
            [(k + 1) / n, i / (rings.length - 1)],
            [(k + 1) / n, (i + 1) / (rings.length - 1)],
            [k / n, (i + 1) / (rings.length - 1)],
          ]);
        }
      if (cap)
        for (const [r, s, i] of [
          [rings[0], 1, 0],
          [rings[rings.length - 1], 0, rings.length - 2],
        ]) {
          const c = [0, 1, 2].map((q) => r.reduce((w, v) => w + v[q], 0) / n);
          for (let k = 0; k < n; k++) {
            const a = r[k],
              b = r[(k + 1) % n];
            put(
              t,
              s ? [...c, ...b, ...a] : [...c, ...a, ...b],
              [0, 1, 0, 0, 1, 0, 0, 1, 0],
              [0.5, 0.5, 0, 0, 1, 0],
              look(i, k),
            );
          }
        }
      smooth(t, 58);
      for (const k in t) for (const v of t[k]) g[k].push(v);
    },
    // a limb through points [x, y, z, radius, second radius], ends rounded
    limb(g, pts, L, n = 8, round = 1) {
      const p = pts.map((q) => [...q]);
      const V = (a, b) => {
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          l = Math.hypot(...d) || 1;
        return d.map((v) => v / l);
      };
      const rings = [],
        ring = (c, d, r, r2) => {
          const up = Math.abs(d[1]) > 0.85 ? [1, 0, 0] : [0, 1, 0],
            s = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]],
            sl = Math.hypot(...s),
            S = s.map((v) => v / sl),
            Q = [d[1] * S[2] - d[2] * S[1], d[2] * S[0] - d[0] * S[2], d[0] * S[1] - d[1] * S[0]];
          return Array.from({ length: n }, (_, i) => {
            const a = (i / n) * Math.PI * 2,
              u = Math.cos(a) * r,
              v = Math.sin(a) * r2;
            return [0, 1, 2].map((k) => c[k] + S[k] * u + Q[k] * v);
          });
        };
      p.forEach((q, i) => {
        const d = V(p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]),
          r = q[3],
          r2 = q[4] ?? r;
        if (i === 0 && round)
          rings.push(
            ring(
              [0, 1, 2].map((k) => q[k] - d[k] * r * 0.6),
              d,
              r * 0.55,
              r2 * 0.55,
            ),
          );
        rings.push(ring(q, d, r, r2));
        if (i === p.length - 1 && round)
          rings.push(
            ring(
              [0, 1, 2].map((k) => q[k] + d[k] * r * 0.6),
              d,
              r * 0.55,
              r2 * 0.55,
            ),
          );
      });
      this.loft(g, rings, L);
    },
    ball(g, [x, y, z], [a, b, c], L, n = 10, m = 6, lo = -1) {
      const rings = [];
      for (let i = 0; i <= m; i++) {
        const t = Math.asin(lo) + (i / m) * (Math.PI / 2 - Math.asin(lo)),
          r = Math.max(0.02, Math.cos(t));
        rings.push(
          Array.from({ length: n }, (_, k) => {
            const q = (k / n) * Math.PI * 2;
            return [x + Math.cos(q) * r * a, y + Math.sin(t) * b, z - Math.sin(q) * r * c];
          }),
        );
      }
      this.loft(g, rings, L);
    },
    // a strip of cloth through points, w = half width vector
    ribbon(g, pts, L) {
      const t = soup();
      for (let i = 0; i + 1 < pts.length; i++) {
        const [a, w] = pts[i],
          [b, v] = pts[i + 1],
          q = (p, d, s) => p.map((c, k) => c + d[k] * s);
        this.quad(t, q(a, w, -1), q(a, w, 1), q(b, v, 1), q(b, v, -1), L);
      }
      smooth(t, 70);
      for (const k in t) for (const c of t[k]) g[k].push(c);
    },
    // plain wheel for the far level: tread, tyre walls and a hub plate, or a rim with four bars; along z it rolls sideways
    wheel(g, x, y, z, r, hw, { hub, spoke, along }) {
      const n = 10,
        R = { c: [0.012, 0.012, 0.0125], r: 0.85 },
        at = (k, q, s) => {
          const a = (k / n) * Math.PI * 2,
            u = Math.cos(a) * q,
            w = s * hw;
          return along ? [x + w, y + Math.sin(a) * q, z - u] : [x + u, y + Math.sin(a) * q, z + w];
        },
        r1 = r * (spoke ? 0.88 : 0.64),
        t = soup();
      for (let k = 0; k < n; k++) {
        this.quad(t, at(k, r, 1), at(k, r, -1), at(k + 1, r, -1), at(k + 1, r, 1), R);
        for (const s of [1, -1]) {
          const q = [at(k, r1, s), at(k, r, s), at(k + 1, r, s), at(k + 1, r1, s)];
          if (s < 0) q.reverse();
          this.quad(t, ...q, R);
          if (!spoke) {
            const c = at(0, 0, s * 0.8),
              a = at(k, r1, s * 0.9),
              b = at(k + 1, r1, s * 0.9),
              m = [0, 0, 0, 0, 0, 0, 0, 0, 0].map((_, i) => (i % 3 === (along ? 0 : 2) ? s : 0));
            put(t, s > 0 ? [...c, ...a, ...b] : [...c, ...b, ...a], m, [0, 0, 0, 0, 0, 0], hub);
          }
        }
      }
      if (spoke)
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI,
            d = r * 0.035,
            p = (e, o) => {
              const u = Math.cos(a) * e - Math.sin(a) * o,
                v = Math.sin(a) * e + Math.cos(a) * o;
              return along ? [x, y + v, z - u] : [x + u, y + v, z];
            };
          this.quad(t, p(-r1, -d), p(r1, -d), p(r1, d), p(-r1, d), hub);
        }
      for (const k in t) for (const v of t[k]) g[k].push(v);
      return g;
    },
    // two bones of length l1 and l2 from a to b, bent towards pole: returns the joint
    bend(a, b, l1, l2, pole) {
      const d = b.map((v, i) => v - a[i]),
        L = Math.hypot(...d),
        m = Math.min(L, (l1 + l2) * 0.999),
        u = d.map((v) => v / L),
        h = (l1 * l1 - l2 * l2 + m * m) / (2 * m),
        e = Math.sqrt(Math.max(0, l1 * l1 - h * h)),
        k = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2],
        p = pole.map((v, i) => v - u[i] * k),
        n = Math.hypot(...p);
      return a.map((v, i) => v + u[i] * h + (p[i] / n) * e);
    },
    // seated rider: hip, grip and foot are points of the right-hand side (+z), the left mirrors them
    rider(
      g,
      {
        hip,
        grip,
        foot,
        lean = 0.2,
        helmet,
        knee = [0.6, 0.7, 0.5],
        trousers,
        shoe = [0.02, 0.018, 0.016],
        skin,
        hair,
        sleeve = 0.5,
      },
    ) {
      const cloth = { c: [0.9, 0.9, 0.9], p: 0.5, r: 0.85 },
        legs = { c: trousers, r: 0.9 },
        flesh = { c: skin, r: 0.6 },
        d = [Math.sin(lean), Math.cos(lean)],
        [hx, hy] = hip,
        up = (t, f = 0) => [hx + d[0] * t + d[1] * f, hy + d[1] * t - d[0] * f],
        ring = (t, f, a, b) =>
          Array.from({ length: 12 }, (_, i) => {
            const q = (i / 12) * Math.PI * 2,
              [x, y] = up(t, f + Math.cos(q) * a);
            return [x, y, Math.sin(q) * b];
          });
      this.loft(
        g,
        [
          ring(-0.1, -0.01, 0.07, 0.11),
          ring(-0.05, -0.01, 0.12, 0.17),
          ring(0.04, 0, 0.125, 0.172),
          ring(0.16, 0.005, 0.112, 0.155),
          ring(0.3, 0.01, 0.122, 0.172),
          ring(0.42, 0, 0.115, 0.195),
          ring(0.485, -0.01, 0.085, 0.17),
          ring(0.52, -0.01, 0.055, 0.075),
        ],
        (i) => (i < 1 ? legs : cloth),
      );
      const [nx, ny] = up(0.53, 0),
        [cx, cy] = [nx + 0.035, ny + 0.155];
      this.limb(
        g,
        [
          [nx, ny - 0.03, 0, 0.055],
          [cx - 0.02, cy - 0.08, 0, 0.05],
        ],
        flesh,
        8,
      );
      this.ball(g, [cx, cy, 0], [0.098, 0.125, 0.078], flesh, 12, 8);
      this.ball(g, [cx + 0.095, cy - 0.015, 0], [0.018, 0.024, 0.014], flesh, 6, 3);
      if (helmet) {
        const shell = { c: helmet.c, p: helmet.p ?? 0, r: 0.22 };
        this.ball(g, [cx - 0.012, cy + 0.028, 0], [0.138, 0.13, 0.118], shell, 14, 7, helmet.full ? -0.95 : -0.22);
        if (helmet.full) {
          const v = [];
          for (let k = 0; k <= 6; k++) {
            const a = -1.15 + (k / 6) * 2.3;
            v.push([
              [cx - 0.012 + Math.cos(a) * 0.146, cy + 0.03, Math.sin(a) * 0.126],
              [0, 0.043, 0],
            ]);
          }
          this.ribbon(g, v, { c: [0.012, 0.013, 0.016], r: 0.08 });
        } else
          this.ball(g, [cx + 0.115, cy + 0.045, 0], [0.05, 0.012, 0.085], { c: [0.012, 0.012, 0.014], r: 0.3 }, 10, 3);
      } else
        (this.ball(g, [cx - 0.014, cy + 0.02, 0], [0.104, 0.122, 0.087], { c: hair, r: 0.7 }, 12, 6, 0.05),
          this.ball(g, [cx - 0.045, cy + 0.005, 0], [0.072, 0.1, 0.08], { c: hair, r: 0.7 }, 10, 6));
      for (const s of [1, -1]) {
        const z = (p) => [p[0], p[1], p[2] * s],
          [ux, uy] = up(0.455, 0),
          sh = [ux, uy, 0.185 * s],
          hand = z(grip),
          el = this.bend(sh, hand, 0.29, 0.27, [-0.35, -1, 0.55 * s]),
          cut = el.map((v, i) => sh[i] + (v - sh[i]) * Math.min(1, sleeve * 1.7)),
          wrist = hand.map((v, i) => v + (el[i] - v) * 0.16);
        this.limb(
          g,
          [
            [...sh, 0.062],
            [...sh.map((v, i) => v + (el[i] - v) * 0.5), 0.053],
            [...cut, 0.05],
          ],
          cloth,
          8,
        );
        this.limb(
          g,
          [
            [...cut, 0.042],
            [...el, 0.04],
            [...el.map((v, i) => v + (wrist[i] - v) * 0.45), 0.036],
            [...wrist, 0.026],
          ],
          sleeve > 1 ? cloth : flesh,
          7,
        );
        this.ball(g, [hand[0], hand[1] + 0.005, hand[2]], [0.042, 0.032, 0.05], flesh, 7, 4);
        const hp = [hx + 0.01, hy - 0.03, 0.088 * s],
          ankle = z([foot[0] - 0.05, foot[1] + 0.09, foot[2]]),
          kn = this.bend(hp, ankle, 0.44, 0.42, [knee[0], knee[1], knee[2] * s]);
        this.limb(
          g,
          [
            [...hp, 0.092],
            [...hp.map((v, i) => v + (kn[i] - v) * 0.5), 0.08],
            [...kn, 0.06],
            [...kn.map((v, i) => v + (ankle[i] - v) * 0.35), 0.058],
            [...ankle, 0.045],
          ],
          legs,
          9,
        );
        const f = z(foot);
        this.limb(
          g,
          [
            [f[0] - 0.08, f[1] + 0.045, f[2], 0.036, 0.04],
            [f[0] + 0.02, f[1] + 0.04, f[2], 0.042, 0.036],
            [f[0] + 0.12, f[1] + 0.025, f[2], 0.038, 0.024],
          ],
          { c: shoe, r: 0.5 },
          8,
        );
      }
      return g;
    },
    // moves, turns (about y, degrees) and scales a finished soup
    move(g, [x, y, z], turn = 0, s = 1) {
      const a = (turn * Math.PI) / 180,
        C = Math.cos(a),
        S = Math.sin(a),
        o = { ...g, P: [], N: [] };
      for (let i = 0; i < g.P.length; i += 3) {
        const [px, py, pz] = [g.P[i] * s, g.P[i + 1] * s, g.P[i + 2] * s];
        o.P.push(x + px * C + pz * S, y + py, z - px * S + pz * C);
        o.N.push(g.N[i] * C + g.N[i + 2] * S, g.N[i + 1], -g.N[i] * S + g.N[i + 2] * C);
      }
      return o;
    },
  };

  // ---- which triangles can be seen from outside, counted in pixels for front and back faces
  const gl = new T.WebGLRenderer({ canvas: document.createElement('canvas') }),
    RES = 480,
    GRID = 5,
    rt = new T.WebGLRenderTarget(RES * GRID, RES * GRID),
    idMat = new T.ShaderMaterial({
      side: T.DoubleSide,
      glslVersion: T.GLSL3,
      vertexShader:
        'flat out int id; void main(){ id = gl_VertexID / 3 + 1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'flat in int id; layout(location=0) out highp vec4 o; void main(){ o = vec4(float(id & 255), float((id >> 8) & 255), float(id >> 16), gl_FrontFacing ? 255. : 128.) / 255.; }',
      blending: T.NoBlending,
    }),
    px = new Uint8Array((RES * GRID) ** 2 * 4),
    px32 = new Uint32Array(px.buffer);
  gl.autoClear = false;
  function seen(g, els = [3, 20, 46]) {
    const n = count(g),
      F = new Uint32Array(n + 1),
      B = new Uint32Array(n + 1),
      geo = new T.BufferGeometry(),
      dirs = [];
    for (const e of els)
      for (let i = 0; i < 8; i++) dirs.push([((i + (e % 2) * 0.5) / 8) * Math.PI * 2, (e * Math.PI) / 180]);
    dirs.push([0.3, 1.45]); // all views go into one picture, so it is read back once
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(g.P), 3));
    geo.computeBoundingSphere();
    const { center: c, radius: R } = geo.boundingSphere,
      m = new T.Mesh(geo, idMat),
      s = new T.Scene(),
      cam = new T.OrthographicCamera(-R, R, R, -R, 0.01, R * 4);
    m.frustumCulled = false;
    s.add(m);
    gl.setClearColor(0, 0);
    rt.scissorTest = false;
    rt.viewport.set(0, 0, RES * GRID, RES * GRID);
    gl.setRenderTarget(rt);
    gl.clear();
    dirs.slice(0, GRID * GRID).forEach(([a, t], i) => {
      cam.position.set(
        c.x + Math.cos(a) * Math.cos(t) * R * 2,
        c.y + Math.sin(t) * R * 2,
        c.z + Math.sin(a) * Math.cos(t) * R * 2,
      );
      cam.lookAt(c);
      rt.viewport.set((i % GRID) * RES, Math.floor(i / GRID) * RES, RES, RES);
      gl.setRenderTarget(rt);
      gl.render(s, cam);
    });
    gl.readRenderTargetPixels(rt, 0, 0, RES * GRID, RES * GRID, px);
    for (let j = 0; j < px32.length; j++) {
      const v = px32[j];
      if (v) (v >>> 24 > 200 ? F : B)[v & 0xffffff]++;
    }
    geo.dispose();
    return { F, B };
  }
  // drops hidden triangles; with sides = true also turns or doubles those seen from behind, so the game can cull back faces
  function cull(g, min, sides, els) {
    const { F, B } = seen(g, els),
      o = soup(),
      n = count(g);
    for (let i = 0; i < n; i++) {
      const f = F[i + 1],
        b = B[i + 1];
      if (f + b < min) continue;
      const p = g.P.slice(i * 9, i * 9 + 9),
        N = g.N.slice(i * 9, i * 9 + 9),
        fn = face(g.P, i),
        emit = (flip) => {
          const q = flip ? [0, 2, 1] : [0, 1, 2],
            s = flip ? -1 : 1,
            l = (Math.hypot(...fn) || 1) * s;
          for (const k of q) {
            for (let j = 0; j < 3; j++) o.P.push(p[k * 3 + j]);
            const d = (N[k * 3] * fn[0] + N[k * 3 + 1] * fn[1] + N[k * 3 + 2] * fn[2]) / l,
              w = d < -0.15 ? -1 : 1;
            for (let j = 0; j < 3; j++) o.N.push(N[k * 3 + j] * w);
            o.U.push(g.U[(i * 3 + k) * 2], g.U[(i * 3 + k) * 2 + 1]);
            for (let j = 0; j < 4; j++) {
              o.C.push(g.C[(i * 3 + k) * 4 + j]);
              o.M.push(g.M[(i * 3 + k) * 4 + j]);
            }
          }
        };
      if (!sides) emit(false);
      else {
        const t = f + b;
        if (f >= t * 0.1 && f >= 3) emit(false);
        if (b > t * 0.1 && b >= 3) emit(true);
        if (f < 3 && b < 3) emit(b > f);
      }
    }
    return o;
  }

  // ---- shared vertices and simplification
  function weld(g) {
    const map = new Map(),
      I = [],
      P = [],
      A = [],
      K = [],
      n = g.P.length / 3,
      q = (v, s) => Math.round(v * s);
    for (let i = 0; i < n; i++) {
      const p = i * 3,
        u = i * 2,
        c = i * 4,
        m = g.M,
        id = (m[c] << 24) ^ (q(m[c + 1], 20) << 16) ^ (q(m[c + 2], 4) << 12) ^ (m[c + 3] << 8) ^ q(g.C[c + 3], 3),
        key = `${q(g.P[p], 4e3)},${q(g.P[p + 1], 4e3)},${q(g.P[p + 2], 4e3)},${q(g.N[p], 12)},${q(g.N[p + 1], 12)},${q(g.N[p + 2], 12)},${q(g.U[u], 1024)},${q(g.U[u + 1], 1024)},${q(g.C[c], 24)},${q(g.C[c + 1], 24)},${q(g.C[c + 2], 24)},${id}`;
      let v = map.get(key);
      if (v === undefined) {
        v = P.length / 3;
        map.set(key, v);
        P.push(g.P[p], g.P[p + 1], g.P[p + 2]);
        A.push(
          g.N[p],
          g.N[p + 1],
          g.N[p + 2],
          g.U[u],
          g.U[u + 1],
          Math.sqrt(g.C[c]),
          Math.sqrt(g.C[c + 1]),
          Math.sqrt(g.C[c + 2]),
          g.C[c + 3],
        );
        K.push(id, m[c], m[c + 1], m[c + 2], m[c + 3]);
      }
      I.push(v);
    }
    const J = [];
    for (let i = 0; i < I.length; i += 3)
      if (I[i] !== I[i + 1] && I[i] !== I[i + 2] && I[i + 1] !== I[i + 2]) J.push(I[i], I[i + 1], I[i + 2]);
    return { I: J, P, A, K };
  }
  function simplify(
    g,
    target,
    { err = 0.02, nw = 0.5, uw = 1.5, cw = 1, flags = ['Prune', 'Permissive'], free = false } = {},
  ) {
    if (count(g) <= target) return g;
    const w = weld(g),
      nv = w.P.length / 3,
      lock = new Uint8Array(nv),
      at = new Map();
    if (!free)
      for (let i = 0; i < nv; i++) {
        const k = `${Math.round(w.P[i * 3] * 4e3)},${Math.round(w.P[i * 3 + 1] * 4e3)},${Math.round(w.P[i * 3 + 2] * 4e3)}`,
          o = at.get(k);
        if (o === undefined) at.set(k, i);
        else if (
          w.K[o * 5] !== w.K[i * 5] ||
          Math.hypot(w.A[o * 9 + 3] - w.A[i * 9 + 3], w.A[o * 9 + 4] - w.A[i * 9 + 4]) > 0.004
        )
          lock[i] = lock[o] = 2;
      }
    const I = new Uint32Array(w.I),
      P = new Float32Array(w.P),
      A = new Float32Array(w.A),
      [n] = Simp.simplifyWithUpdate(
        I,
        P,
        3,
        A,
        9,
        [nw, nw, nw, uw, uw, cw, cw, cw, cw],
        lock,
        Math.round(target) * 3,
        err,
        flags,
      );
    const o = soup();
    for (let i = 0; i < n; i++) {
      const v = I[i],
        l = Math.hypot(A[v * 9], A[v * 9 + 1], A[v * 9 + 2]) || 1;
      o.P.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      o.N.push(A[v * 9] / l, A[v * 9 + 1] / l, A[v * 9 + 2] / l);
      o.U.push(A[v * 9 + 3], A[v * 9 + 4]);
      for (let k = 0; k < 3; k++) o.C.push(Math.min(1, Math.max(0, A[v * 9 + 5 + k])) ** 2);
      o.C.push(Math.min(1, Math.max(0, A[v * 9 + 8])));
      o.M.push(w.K[v * 5 + 1], w.K[v * 5 + 2], w.K[v * 5 + 3], w.K[v * 5 + 4]);
    }
    return o;
  }

  shapes.simplify = simplify;
  shapes.cull = (g, min) => cull(g, min, false);
  // outermost x (dir 1 front, -1 rear) of the surface around a point of the side view
  shapes.surf = (g, dir, y, z, dy = 0.06, dz = 0.12) => {
    let b = null;
    for (let i = 0; i < g.P.length; i += 9) {
      const Y = [g.P[i + 1], g.P[i + 4], g.P[i + 7]],
        Z = [g.P[i + 2], g.P[i + 5], g.P[i + 8]];
      if (Math.min(...Y) > y + dy || Math.max(...Y) < y - dy || Math.min(...Z) > z + dz || Math.max(...Z) < z - dz)
        continue;
      for (let k = 0; k < 9; k += 3) {
        const x = g.P[i + k];
        if (b === null || x * dir > b * dir) b = x;
      }
    }
    return b ?? 0;
  };
  // a flat picture on a face; side is one of +x -x +z -z, size in half metres, rect in pixels of the 'signs' layer
  shapes.sign = (g, side, [x, y, z], w, h, [rx, ry, rw, rh], L) => {
    const u0 = rx / 512,
      u1 = (rx + rw) / 512,
      v0 = ry / 512,
      v1 = (ry + rh) / 512,
      [dx, dz] = { '+x': [0, -1], '-x': [0, 1], '+z': [1, 0], '-z': [-1, 0] }[side],
      p = (a, b) => [x + dx * w * a, y + h * b, z + dz * w * a];
    shapes.quad(g, p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), { l: 'signs', r: 0.6, ...L }, [
      [u0, v1],
      [u1, v1],
      [u1, v0],
      [u0, v0],
    ]);
  };

  // ---- one kind: load, orient, dress, reduce, store
  const make = async (kind) => {
    const k = KINDS[kind],
      clock = [performance.now()],
      tick = () => clock.push(performance.now());
    names.length = 0;
    let g = soup();
    if (k.src) {
      const s = await source(k.src),
        tris = [],
        v = new T.Vector3(),
        nm = new T.Matrix3(),
        box = new T.Box3(),
        rig = k.rig && s.scene.getObjectByName(k.rig),
        bone = (re) => {
          let b;
          rig.traverse((o) => {
            if (!b && re.test(o.name)) b = o;
          });
          return b;
        };
      let a = ((k.yaw ?? 0) * Math.PI) / 180;
      if (rig) {
        const L = bone(/L_Thigh/)
          .getWorldPosition(new T.Vector3())
          .sub(bone(/R_Thigh/).getWorldPosition(new T.Vector3()))
          .setY(0)
          .normalize();
        a = Math.atan2(L.x, -L.z);
        for (const [re, deg] of k.pose ?? []) {
          const b = bone(re),
            p = b.parent.getWorldQuaternion(new T.Quaternion()),
            w = new T.Quaternion().setFromAxisAngle(L, (deg * Math.PI) / 180);
          b.quaternion.premultiply(p.clone().invert().multiply(w).multiply(p));
          s.scene.updateMatrixWorld(true);
        }
      }
      const inRig = (o) => {
          while (o && o !== rig) o = o.parent;
          return !!o;
        },
        turn = new T.Matrix4().makeRotationY(a);
      if (k.tip)
        turn.multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...k.tip.map((d) => (d * Math.PI) / 180))));
      s.scene.traverse((o) => {
        if (
          !o.isMesh ||
          (rig && !inRig(o)) ||
          k.drop?.test(o.name) ||
          k.dropMat?.test(o.material.name) ||
          (k.keep && !k.keep.test(o.name))
        )
          return;
        const q = o.geometry,
          ix = q.index,
          n = (ix ? ix.count : q.attributes.position.count) / 3,
          M = turn.clone().multiply(o.matrixWorld),
          P = [],
          N = [],
          sk = o.isSkinnedMesh;
        if (sk) o.skeleton.update();
        nm.getNormalMatrix(M);
        for (let i = 0; i < q.attributes.position.count; i++) {
          o.getVertexPosition(i, v);
          v.applyMatrix4(M);
          P.push(v.x, v.y, v.z);
          if (q.attributes.normal) {
            v.fromBufferAttribute(q.attributes.normal, i).applyMatrix3(nm).normalize();
            N.push(v.x, v.y, v.z);
          } else N.push(0, 0, 0);
        }
        const uv = q.attributes.uv,
          bones = sk ? o.skeleton.bones.map((b) => b.name) : null,
          part = {
            name: o.name,
            mat: o.material.name,
            at: sampler(s, o.material),
            color: o.material.color,
            bare: !q.attributes.normal || sk,
          };
        for (let i = 0; i < n; i++) {
          const t = { part, p: [], n: [], uv: [] };
          for (let c = 0; c < 3; c++) {
            const j = ix ? ix.getX(i * 3 + c) : i * 3 + c;
            t.p.push(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
            t.n.push(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]);
            t.uv.push(uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0);
            if (bones && c === 0) {
              const W = q.attributes.skinWeight,
                S = q.attributes.skinIndex;
              let b = 0;
              for (let e = 1; e < 4; e++) if (W.getComponent(j, e) > W.getComponent(j, b)) b = e;
              t.bone = bones[S.getComponent(j, b)];
            }
          }
          if (
            !k.clip ||
            k.clip((t.p[0] + t.p[3] + t.p[6]) / 3, (t.p[1] + t.p[4] + t.p[7]) / 3, (t.p[2] + t.p[5] + t.p[8]) / 3)
          )
            tris.push(t);
        }
      });
      const size = () => {
          box.makeEmpty();
          for (const t of tris) for (let c = 0; c < 9; c += 3) box.expandByPoint(v.set(t.p[c], t.p[c + 1], t.p[c + 2]));
          return box;
        },
        b = size(),
        S = k.len ? k.len / (b.max.x - b.min.x) : k.wide ? k.wide / (b.max.z - b.min.z) : k.tall / (b.max.y - b.min.y),
        sy = k.high ? k.high / ((b.max.y - b.min.y) * S) : 1,
        sz = k.slim ?? 1,
        ox = (b.min.x + b.max.x) / 2,
        oz = (b.min.z + b.max.z) / 2,
        oy = b.min.y;
      for (const t of tris) {
        for (let c = 0; c < 9; c += 3) {
          t.p[c] = (t.p[c] - ox) * S;
          t.p[c + 1] = (t.p[c + 1] - oy) * S * sy;
          t.p[c + 2] = (t.p[c + 2] - oz) * S * sz;
          if (sz !== 1) {
            const l = Math.hypot(t.n[c], t.n[c + 1], t.n[c + 2] / sz) || 1;
            t.n[c] /= l;
            t.n[c + 1] /= l;
            t.n[c + 2] /= sz * l;
          }
        }
        const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = t.p,
          f = face(t.p, 0),
          l = Math.hypot(...f) || 1;
        t.x = (x0 + x1 + x2) / 3;
        t.y = (y0 + y1 + y2) / 3;
        t.z = (z0 + z1 + z2) / 3;
        t.f = f.map((q) => q / l);
        t.area = l / 2;
        t.u = (t.uv[0] + t.uv[2] + t.uv[4]) / 3;
        t.v = (t.uv[1] + t.uv[3] + t.uv[5]) / 3;
        t.name = t.part.name;
        t.mat = t.part.mat;
        t.col = () => t.part.at(t.u, t.v);
      }
      // cuts: triangles are divided there, so that a colour can end on a clean line. A height, or a function that is 0 on the line
      for (const y of k.cuts ?? []) {
        const off = typeof y === 'function' ? y : (p) => p[1] - y;
        for (let i = tris.length - 1; i >= 0; i--) {
          const t = tris[i],
            up = [0, 3, 6].map((c) => off(t.p.slice(c, c + 3)) > 0),
            n = up.filter(Boolean).length;
          if (n % 3 === 0) continue;
          const o = up.findIndex((q) => q === (n === 1)),
            C = [o, (o + 1) % 3, (o + 2) % 3].map((c) => ({
              p: t.p.slice(c * 3, c * 3 + 3),
              n: t.n.slice(c * 3, c * 3 + 3),
              uv: t.uv.slice(c * 2, c * 2 + 2),
            })),
            mix = (a, b) => {
              const q = off(a.p) / (off(a.p) - off(b.p)),
                m = (A, B) => A.map((v, j) => v + (B[j] - v) * q);
              return { p: m(a.p, b.p), n: m(a.n, b.n), uv: a.uv };
            },
            D = mix(C[0], C[1]),
            E = mix(C[0], C[2]),
            mk = (...v) => {
              const T3 = { ...t, p: v.flatMap((q) => q.p), n: v.flatMap((q) => q.n), uv: v.flatMap((q) => q.uv) };
              T3.x = (v[0].p[0] + v[1].p[0] + v[2].p[0]) / 3;
              T3.y = (v[0].p[1] + v[1].p[1] + v[2].p[1]) / 3;
              T3.z = (v[0].p[2] + v[1].p[2] + v[2].p[2]) / 3;
              return T3;
            };
          tris.splice(i, 1, mk(C[0], D, E), mk(D, C[1], C[2]), mk(D, C[2], E));
        }
      }
      const raw = tris.length;
      for (const t of tris) {
        const L = k.look ? k.look(t) : { c: t.col() };
        if (!L) continue;
        if (L.uv)
          t.uv = [0, 1, 2].flatMap((c) =>
            L.uv(t.p[c * 3], t.p[c * 3 + 1], t.p[c * 3 + 2], t.uv[c * 2], t.uv[c * 2 + 1]),
          );
        put(g, t.p, t.n, t.uv, L);
      }
      if (k.smooth || tris[0]?.part.bare) smooth(g, k.smooth ?? 50);
      if (k.log) console.log(kind, 'raw', raw, 'kept', count(g));
    }
    tick();
    if (k.add) g = (await k.add(g, shapes, kind)) ?? g;
    const n0 = count(g),
      px0 = k.px ?? 6;
    if (!k.open) g = cull(g, px0, false, k.els);
    tick();
    const n1 = count(g),
      glow = (x, on) => pick(x, (i) => x.M[i * 12 + 3] > 0 === on),
      near = simplify(g, k.near, { err: k.err ?? 0.01, ...k.simp });
    tick();
    let far;
    if (k.farAdd) far = await k.farAdd(near, shapes);
    else {
      const W = (k.wheels?.at ?? []).flatMap(([x, z, r, hw, y = r]) =>
          z && !k.wheels.along
            ? [
                [x, z, r, hw, y],
                [x, -z, r, hw, y],
              ]
            : [[x, z, r, hw, y]],
        ),
        al = k.wheels?.along,
        body = W.length
          ? pick(
              near,
              (i) =>
                !W.some(([x, z, r, hw, y]) =>
                  [0, 3, 6].every((c) => {
                    const p = near.P.slice(i * 9 + c, i * 9 + c + 3);
                    return (
                      Math.hypot(al ? p[2] - z : p[0] - x, p[1] - y) < r * 1.05 &&
                      Math.abs(al ? p[0] - x : p[2] - z) < hw * 1.4 + 0.02
                    );
                  }),
                ),
            )
          : near,
        disc = soup();
      for (const [x, z, r, hw, y] of W) shapes.wheel(disc, x, y, z, r, hw, k.wheels);
      const all = cull(body, k.farPx ?? 60, false, k.els),
        kept = k.hold ? pick(all, (i) => k.hold(all, i)) : soup(),
        base = k.hold ? pick(all, (i) => !k.hold(all, i)) : all,
        L = cull(glow(near, true), 4, false, k.els),
        nl = count(L);
      far = join(
        disc,
        kept,
        simplify(glow(base, false), k.far - Math.min(nl, k.lamps ?? 60), {
          err: 0.12,
          uw: 0.7,
          nw: 0.25,
          cw: 0.7,
          free: true,
          ...k.simpFar,
        }),
        simplify(L, k.lamps ?? 60, { err: 0.1, nw: 0.1, flags: ['Permissive'], free: true }),
      );
    }
    tick();
    const lods = [near, far].map((x) => (k.open ? x : cull(x, 2, true, k.els)));
    tick();
    // store
    const parts = [];
    let at = 0;
    const add = (a) => {
        const o = at;
        parts.push(a);
        at += a.byteLength;
        const pad = (4 - (at % 4)) % 4;
        if (pad) {
          parts.push(new Uint8Array(pad));
          at += pad;
        }
        return o;
      },
      box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < lods[0].P.length; i++) {
      box[i % 3] = Math.min(box[i % 3], lods[0].P[i]);
      box[3 + (i % 3)] = Math.max(box[3 + (i % 3)], lods[0].P[i]);
    }
    const meta = lods.map((x) => {
      const w = weld(x),
        I = new Uint32Array(w.I),
        [remap, n] = Enc.reorderMesh(I, true, true),
        p = new Float32Array(n * 3),
        nn = new Int8Array(n * 4),
        uv = new Float32Array(n * 2),
        c = new Uint8Array(n * 4),
        m = new Uint8Array(n * 4);
      for (let i = 0; i < remap.length; i++) {
        const j = remap[i];
        if (j === 0xffffffff) continue;
        const A = w.A,
          l = Math.hypot(A[i * 9], A[i * 9 + 1], A[i * 9 + 2]) || 1;
        p.set(w.P.slice(i * 3, i * 3 + 3), j * 3);
        for (let q = 0; q < 3; q++) {
          nn[j * 4 + q] = Math.round((A[i * 9 + q] / l) * 127);
          c[j * 4 + q] = Math.round(Math.min(1, A[i * 9 + 5 + q]) * 255);
        }
        c[j * 4 + 3] = Math.round(A[i * 9 + 8] * 255);
        uv.set([A[i * 9 + 3], A[i * 9 + 4]], j * 2);
        m.set(
          [w.K[i * 5 + 1], Math.round(w.K[i * 5 + 2] * 255), Math.round(w.K[i * 5 + 3] * 255), w.K[i * 5 + 4]],
          j * 4,
        );
      }
      const ii = n < 65536 ? new Uint16Array(I) : I;
      return {
        p: [add(p), p.length],
        n: [add(nn), nn.length],
        uv: [add(uv), uv.length],
        c: [add(c), c.length],
        m: [add(m), m.length],
        i: [add(ii), ii.length, ii.BYTES_PER_ELEMENT],
      };
    });
    await fetch(`/${kind}.bin`, { method: 'POST', body: new Blob(parts) });
    await fetch(`/${kind}.json`, { method: 'POST', body: JSON.stringify({ box, layers: [...names], lods: meta }) });
    console.log(
      kind.padEnd(10),
      `${n0} -> visible ${n1} -> ${count(lods[0])} / ${count(lods[1])}   load, cull, near, far, sides, store ms: ${
        (tick(),
        clock
          .slice(1)
          .map((t, i) => Math.round(t - clock[i]))
          .join(' '))
      }`,
    );
  };
  for (const l of layers)
    try {
      if (late()) {
        bad.push(l);
        continue;
      }
      const L = LAYERS[l],
        g = canvas(512);
      g.fillStyle = L.fill ?? '#808080';
      g.fillRect(0, 0, 512, 512);
      for (const s of L.slots ?? []) {
        const [x, y, w, h] = (s.rect ?? [0, 0, 1, 1]).map((v) => v * 512);
        if (s.src) {
          const S = await source(s.src),
            im = S.mats[s.mat]?.[s.map ?? 'map']?.image;
          if (!im) throw new Error(`no texture ${s.src} ${s.mat}: ${Object.keys(S.mats)}`);
          const t = canvas(w, h);
          t.imageSmoothingQuality = 'high';
          if (s.under) {
            t.fillStyle = s.under;
            t.fillRect(0, 0, w, h);
          }
          t.drawImage(
            im,
            ...(s.crop
              ? [s.crop[0] * im.width, s.crop[1] * im.height, s.crop[2] * im.width, s.crop[3] * im.height]
              : [0, 0, im.width, im.height]),
            0,
            0,
            w,
            h,
          );
          if (s.px) {
            const d = t.getImageData(0, 0, w, h),
              D = d.data;
            for (let i = 0; i < D.length; i += 4) {
              const r = s.px(D[i], D[i + 1], D[i + 2], ((i / 4) % w) / w, Math.floor(i / 4 / w) / h, D[i + 3]);
              if (r) {
                D[i] = r[0];
                D[i + 1] = r[1];
                D[i + 2] = r[2];
                D[i + 3] = r[3] ?? 255;
              }
            }
            t.putImageData(d, 0, 0);
          }
          s.draw?.(t, w, h);
          g.clearRect(x, y, w, h);
          g.drawImage(t.canvas, x, y);
        }
      }
      L.draw?.(g, shapes);
      const blob = await new Promise((r) => g.canvas.toBlob(r, 'image/webp', L.q ?? 0.86));
      await fetch(`/${l}.webp`, { method: 'POST', body: blob });
    } catch (e) {
      bad.push(l);
      console.log('layer', l, e.stack);
    }
  for (const k of kinds)
    try {
      if (late()) bad.push(k);
      else await make(k);
    } catch (e) {
      bad.push(k);
      console.log(k, e.stack);
    }
  return bad;
}

// ------------------------------------------------------------------ what goes in
function specs() {
  const S = (uid, dir) => ({ uid, dir }),
    G = 'https://raw.githubusercontent.com/google/fonts/main/ofl/';
  const SOURCES = {
      auto: S('51e82b5a013e4eb182a5ba69cef13b5a', '000-025'),
      bus: S('14fe03d792914d51b6c6250b393c44fd', '000-154'),
      amby: S('a84ef7126b2b43adb7b4b28a4d42e5fb', '000-028'),
      fiat: S('1fc5596cd7124e4ebb2e23b1d4439fc6', '000-019'),
      retro: S('eea2763894544966b76463b0923266c0', '000-036'),
      sedan: { page: 'https://sketchfab.com/3d-models/honda-city-2017-75671276d4da476294202a5dc050a99e' },
      hatch: S('055ff8a21b8d4d279debca089e2fafcd', '000-125'),
      nano: S('b40695a12723449dbdc5976700c8f1b6', '000-045'),
      truck: S('3be03b6a43aa41898c9ca806b8787052', '000-149'),
      mini: S('d5d938791b30473498507ade5ad92066', '000-053'),
      scooter: S('5e9b5072b2224ba982366490ad5f31d9', '000-082'),
      moped: S('5e3ba0954ffc4a8f853c86cb7fdaa91b', '000-032'),
      pulsar: S('36d04d99171e4d59b540c25d8650dbd5', '000-099'),
      classic: S('4b76c94d593b4dc297d91c5c545193da', '000-060'),
      bhel: S('b8449c559da9434fbcdfcfcc92a5a082', '000-036'),
      stall: S('c2106d6c043f486c8f17275c315326d8', '000-080'),
      busstop: S('f0e7ff79b95d461bb69f5e927b5db062', '000-105'),
      postbox: S('59fba50057104b9c9322e4827813ab05', '000-111'),
      bench: S('01a5b64427984632bb44242da3813bb1', '000-016'),
      dog: S('a89b49b3d9c647a8805d8d5287f47f48', '000-116'),
      cow: S('99d333e3b4e4470a8d7d38436489c001', '000-042'),
      palm: S('8c5d6b661b2f4c37834d87cd187eb907', '000-020'),
      pump: S('2e0a62feaaa1437b80883571ebc4780e', '000-005'),
      tank: S('b4de261f3ad94b1c8d91070fbdca3d08', '000-059'),
      ac: S('54c589e52a8e4809866c8c97b7584e4d', '000-005'),
      dish: S('929f056abe02416da19d7b1aa805d235', '000-122'),
      cones: S('23c4dfca76a24bf0b21894847867af2a', '000-044'),
      people: S('f2616c6a06c44841bf1ddf5e9486571e', '000-142'),
      dpbox: { ph: 'utility_box_02' },
      chair: { ph: 'plastic_monobloc_chair_01' },
      mukta: { font: G + 'mukta/Mukta-ExtraBold.ttf' },
      yatra: { font: G + 'yatraone/YatraOne-Regular.ttf' },
      rozha: { font: G + 'rozhaone/RozhaOne-Regular.ttf' },
    },
    FONTS = ['mukta', 'yatra', 'rozha'];
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)),
    lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
  // Texture alpha: 255 = may take the instance paint, 128 = keeps its own colour (0 would lose the colour when the image is decoded)
  const own = (r, g, b) => [r, g, b, 128],
    neutral = (test, ref) => (r, g, b, x, y) => {
      if (!test(r, g, b, x, y)) return own(r, g, b);
      const v = Math.min(255, Math.max(0, (lum(r, g, b) / ref) * 235));
      return [v, v, v, 255];
    };
  const redTo = (to, test, ref) => {
    const n = neutral(test, ref);
    return (r, g, b, x, y) =>
      r > 90 && r > g * 2.4 && r > b * 2.2 ? own(...to.map((v) => (v * r) / 200)) : n(r, g, b, x, y);
  };
  const GLASS = { c: hex('#1a2126'), r: 0.07 },
    CHROME = { c: hex('#c9ccd0'), r: 0.16, m: 1 },
    RUBBER = { c: hex('#1c1c1d'), r: 0.85 },
    BLACK = { c: hex('#131314'), r: 0.6 },
    HEAD = { c: hex('#f4f1e6'), r: 0.15, g: 1 },
    TAIL = { c: hex('#d01512'), r: 0.2, g: 2 },
    AMBER = { c: hex('#e07a10'), r: 0.25 },
    STEEL = { c: hex('#8f9396'), r: 0.4, m: 0.8 };
  const Q = [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5],
    ],
    four = (src, mats, px = []) => mats.map((mat, i) => ({ src, mat, rect: Q[i], px: px[i], under: '#000' }));
  // pictures drawn for the pack, [x, y, width, height] in the 'signs' layer; its top left corner stays white for plain colours
  const A = {
    win: [0, 24, 512, 88],
    route: [0, 120, 252, 40],
    ad: [384, 120, 128, 200],
    plateW: [0, 168, 120, 28],
    plateY: [128, 168, 120, 28],
    twoW: [0, 204, 64, 48],
    twoY: [72, 204, 64, 48],
    horn: [0, 260, 250, 40],
    bless: [0, 308, 250, 40],
    stop: [0, 356, 250, 40],
    phone: [144, 204, 100, 48],
    wet: [256, 120, 124, 136],
    dry: [256, 262, 124, 136],
    bin1: [0, 404, 250, 75],
    bin2: [256, 404, 250, 75],
  };
  // The notices on the bins, for the road and for the footpath
  const BINS = [
    ['गाडी कचऱ्यात', 'टाकू नये.'], // Do not dispose of your car here.
    ['कचरा आत टाका.', 'नेम चुकला तर उचला.'], // Rubbish goes inside. If you miss, pick it up.
  ];
  const say = (g, text, x, y, w, size, color, font = 'mukta', align = 'center') => {
    g.font = `${size}px ${font}`;
    const m = g.measureText(text).width;
    if (m > w) g.font = `${(size * w) / m}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  const board = (g, [x, y, w, h], text, bg, fg, font, border) => {
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 2;
      g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    }
    say(g, text, x + w / 2, y + h * 0.55, w - 14, h * 0.72, fg, font);
  };
  function drawSigns(g) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 512, 512);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    {
      const [x, y, w, h] = A.win,
        q = g.createLinearGradient(0, y, 0, y + h);
      q.addColorStop(0, '#f3f6ee');
      q.addColorStop(0.18, '#c9cdbf');
      q.addColorStop(1, '#5c5a52');
      g.fillStyle = q;
      g.fillRect(x, y, w, h);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = '#10141c';
        g.fillRect(i * 64 + 6, y + 20, 52, 34);
        g.fillStyle = '#d9b13a';
        g.fillRect(i * 64 + 61, y + 6, 2.5, h);
      }
      for (let i = 0; i < 16; i++) {
        const cx = i * 32 + 16;
        g.fillStyle = '#25405e';
        g.fillRect(cx - 12, y + 58, 24, 30);
        if (rnd() < 0.62) {
          g.fillStyle = ['#8d2f2b', '#d8d2c4', '#3d6a8c', '#b98a3a', '#4b5a48', '#6b3c5a'][Math.floor(rnd() * 6)];
          g.beginPath();
          g.ellipse(cx, y + 76, 12, 20, 0, 0, 7);
          g.fill();
          g.fillStyle = '#6e4630';
          g.beginPath();
          g.ellipse(cx, y + 48, 6.5, 8.5, 0, 0, 7);
          g.fill();
          g.fillStyle = '#120e0c';
          g.beginPath();
          g.ellipse(cx, y + 44, 7.2, 7, 0, Math.PI, 0);
          g.fill();
        }
      }
    }
    board(g, A.route, '१०३ कोथरूड – स्वारगेट', '#0b0a08', '#ffb02a', 'mukta');
    {
      const [x, y, w, h] = A.ad,
        q = g.createLinearGradient(0, y, 0, y + h);
      q.addColorStop(0, '#f5a623');
      q.addColorStop(1, '#c2371d');
      g.fillStyle = q;
      g.fillRect(x, y, w, h);
      say(g, 'कडक', x + w / 2, y + 32, w - 14, 44, '#fff6dc', 'yatra');
      say(g, 'अमृततुल्य', x + w / 2, y + 70, w - 12, 34, '#fff6dc', 'yatra');
      g.fillStyle = '#f7efe0';
      g.beginPath();
      g.moveTo(x + 40, y + 100);
      g.lineTo(x + 88, y + 100);
      g.lineTo(x + 80, y + 164);
      g.lineTo(x + 48, y + 164);
      g.fill();
      g.fillStyle = '#a8622c';
      g.beginPath();
      g.moveTo(x + 42.5, y + 112);
      g.lineTo(x + 85.5, y + 112);
      g.lineTo(x + 79, y + 161);
      g.lineTo(x + 49, y + 161);
      g.fill();
      say(g, 'एक घोट, पुणेरी थाट', x + w / 2, y + 183, w - 10, 20, '#fff6dc');
    }
    const plate = ([x, y, w, h], bg, a, b) => {
      g.fillStyle = bg;
      g.fillRect(x, y, w, h);
      g.strokeStyle = '#111';
      g.lineWidth = 2;
      g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      if (b) {
        say(g, a, x + w / 2, y + h * 0.3, w - 10, h * 0.46, '#111');
        say(g, b, x + w / 2, y + h * 0.74, w - 8, h * 0.5, '#111');
      } else say(g, a, x + w / 2, y + h * 0.56, w - 10, h * 0.86, '#111');
    };
    plate(A.plateW, '#ecebe4', 'MH 12 XQ 0000');
    plate(A.plateY, '#e8b51c', 'MH 12 XQ 0000');
    plate(A.twoW, '#ecebe4', 'MH 12', 'XQ 0000');
    plate(A.twoY, '#e8b51c', 'MH 12', 'XQ 0000');
    board(g, A.horn, 'हॉर्न ओके प्लीज', '#1b3f8a', '#ffd23a', 'yatra', '#ffd23a');
    board(g, A.bless, 'आईचा आशीर्वाद', '#111111', '#f2efe4', 'yatra');
    board(g, A.stop, 'बस थांबा', '#a3181c', '#ffffff', 'mukta', '#ffffff');
    board(g, A.phone, 'पुणे', '#e9e7df', '#a3181c', 'yatra');
    // the twin bins: what goes in on each of them, and a notice on both sides of the plate above
    for (const [r, word, small, dark] of [
      [A.wet, 'ओला', 'WET', '#14592a'],
      [A.dry, 'सुका', 'DRY', '#173c7d'],
    ]) {
      const [x, y, w, h] = r;
      g.fillStyle = '#eef0ea';
      g.fillRect(x, y, w, h);
      say(g, word, x + w / 2, y + 38, w - 14, 56, dark, 'mukta');
      say(g, 'कचरा', x + w / 2, y + 82, w - 14, 42, dark, 'mukta');
      g.fillStyle = dark;
      g.fillRect(x, y + 106, w, 30);
      say(g, small, x + w / 2, y + 123, w - 14, 24, '#eef0ea', 'mukta');
    }
    for (const [r, lines] of [
      [A.bin1, BINS[0]],
      [A.bin2, BINS[1]],
    ]) {
      const [x, y, w, h] = r;
      board(g, r, '', '#f3ecd6', '#8f1518', 'mukta', '#8f1518');
      lines.forEach((l, i) =>
        say(
          g,
          l,
          x + w / 2,
          y + h * (lines.length > 1 ? 0.31 + i * 0.41 : 0.54),
          w - 18,
          lines.length > 1 ? 30 : 36,
          '#8f1518',
          'mukta',
        ),
      );
    }
  }
  const flat = (g, h, f) => {
    g.save();
    g.translate(0, h);
    g.scale(h, -h);
    f();
    g.restore();
  }; // most source pictures are stored upside down: draw upright in 0..1
  const text1 = (g, text, x, y, w, size, color, font, align) => {
    g.save();
    g.translate(x, y);
    g.scale(1 / 512, 1 / 512);
    say(g, text, 0, 0, w * 512, size * 512, color, font, align);
    g.restore();
  };
  const fill = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const drawBhel = (g, w, h) =>
    flat(g, h, () => {
      const T = (...a) => text1(g, ...a);
      fill(g, '#eef1f5', 0.178, 0.158, 0.665, 0.098);
      T('पुणेरी', 0.3, 0.209, 0.21, 0.09, '#c4141a', 'rozha');
      T('भेळ', 0.487, 0.209, 0.125, 0.09, '#12734a', 'rozha');
      T('सेंटर', 0.715, 0.209, 0.2, 0.09, '#1d3f9c', 'rozha');
      fill(g, '#eef1f5', 0.2, 0.315, 0.625, 0.062);
      T('भेळ · पाणीपुरी', 0.39, 0.349, 0.33, 0.062, '#b3151b', 'mukta');
      T('SPDP', 0.71, 0.349, 0.2, 0.062, '#1d3f9c', 'mukta');
      fill(g, '#b9a56a', 0.414, 0.497, 0.05, 0.036);
      fill(g, '#eef1f5', 0.158, 0.775, 0.7, 0.2);
      T('पुणेरी भेळ', 0.374, 0.888, 0.375, 0.17, '#f2c21c', 'yatra');
      T('पुणेरी भेळ', 0.368, 0.881, 0.375, 0.17, '#d3231b', 'yatra');
      T('ओली भेळ', 0.725, 0.812, 0.15, 0.055, '#12734a', 'mukta');
      T('पाणीपुरी', 0.725, 0.875, 0.15, 0.055, '#7a4a22', 'mukta');
      T('SPDP', 0.725, 0.935, 0.15, 0.055, '#1d3f9c', 'mukta');
    });
  const drawStall = (g, w, h) =>
    flat(g, h, () => {
      const T = (...a) => text1(g, ...a);
      fill(g, '#dba70f', 0.484, 0.014, 0.315, 0.045);
      T('पुणेरी चाट स्टॉल', 0.663, 0.039, 0.25, 0.046, '#1d3f9c', 'rozha');
      fill(g, '#e9e8e2', 0.812, 0.024, 0.152, 0.15);
      T('मेनू', 0.888, 0.04, 0.1, 0.026, '#1d3f9c', 'mukta');
      [
        ['ओली भेळ', '४०₹'],
        ['शेवपुरी', '५०₹'],
        ['पाणीपुरी', '३०₹'],
        ['SPDP', '६०₹'],
        ['रगडा पॅटिस', '६०₹'],
        ['दहीपुरी', '५०₹'],
      ].forEach(([a, b], i) => {
        T(a, 0.82, 0.064 + i * 0.0185, 0.09, 0.02, '#a3181c', 'mukta', 'left');
        T(b, 0.957, 0.064 + i * 0.0185, 0.04, 0.02, '#a3181c', 'mukta', 'right');
      });
    });
  const drawPump = (g, w, h) =>
    flat(g, h, () => {
      const T = (...a) => text1(g, ...a),
        B = '#1d3fa4',
        W = '#cfcdc8';
      fill(g, B, 0.055, 0.045, 0.185, 0.29);
      fill(g, B, 0.06, 0.335, 0.215, 0.065);
      g.fillStyle = '#e9e9e4';
      g.beginPath();
      g.moveTo(0.163, 0.075);
      g.bezierCurveTo(0.225, 0.17, 0.235, 0.2, 0.225, 0.23);
      g.arc(0.163, 0.225, 0.062, 0, Math.PI);
      g.bezierCurveTo(0.09, 0.2, 0.1, 0.17, 0.163, 0.075);
      g.fill();
      T('पेट्रोल', 0.165, 0.362, 0.19, 0.085, '#e9e9e4', 'mukta');
      fill(g, '#d6d6d3', 0.645, 0.296, 0.058, 0.072);
      fill(g, W, 0.05, 0.45, 0.44, 0.04);
      T('पुणे पेट्रोल पंप', 0.268, 0.471, 0.4, 0.05, '#a3181c', 'mukta');
      for (const [x, y] of [
        [0.111, 0.527],
        [0.32, 0.527],
        [0.087, 0.592],
        [0.296, 0.592],
      ]) {
        fill(g, W, x - 0.017, y - 0.026, 0.034, 0.052);
        T('₹', x, y, 0.04, 0.045, B, 'mukta');
      }
      for (const x of [0.09, 0.296]) {
        fill(g, W, x - 0.019, 0.63, 0.036, 0.05);
        T('L', x, 0.657, 0.04, 0.045, B, 'mukta');
      }
      fill(g, W, 0.093, 0.725, 0.125, 0.036);
      T('डिझेल', 0.155, 0.744, 0.12, 0.045, B, 'mukta');
      fill(g, W, 0.3, 0.725, 0.18, 0.036);
      T('पेट्रोल', 0.389, 0.744, 0.16, 0.045, B, 'mukta');
      fill(g, '#d3d2cd', 0.035, 0.81, 0.455, 0.055);
      T('शुद्ध इंधन · अचूक माप', 0.262, 0.838, 0.42, 0.055, B, 'mukta');
    });
  const SEAT = [
      [0, 0.21, 0.19, 0.315],
      [0.4, 0.18, 0.56, 0.275],
      [0.4, 0.265, 0.5, 0.33],
    ],
    PANEL = [
      [0, 0.43, 0.32, 0.605],
      [0.3, 0.43, 0.545, 0.61],
      [0.16, 0.83, 0.43, 1],
      [0.675, 0.43, 0.86, 0.5],
      [0, 0.085, 0.19, 0.14],
      [0.4, 0.12, 0.61, 0.185],
      [0.42, 0.885, 0.57, 0.975],
      [0.7, 0.78, 0.78, 1],
      [0.81, 0.69, 0.9, 0.815],
      [0.64, 0.135, 0.75, 0.185],
    ];
  // the maker's name and marks on the body panels, painted over
  const noName = (g, w) => {
    g.fillStyle = '#e1e1e1';
    for (const p of [
      [92, 18, 160, 34, 160, 56, 92, 38],
      [352, 44, 414, 10, 424, 20, 362, 58],
      [148, 196, 158, 200, 138, 268, 122, 266],
      [266, 196, 278, 196, 298, 264, 284, 264],
      [34, 286, 50, 286, 50, 320, 34, 320],
      [444, 382, 466, 358, 474, 364, 454, 390],
      [438, 124, 480, 124, 480, 164, 438, 164],
      [330, 300, 376, 300, 376, 330, 350, 330],
    ]) {
      g.beginPath();
      for (let i = 0; i < 8; i += 2) g.lineTo((p[i] / 512) * w, (p[i + 1] / 512) * w);
      g.fill();
    }
  };
  const near8 = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) < 26,
    inBox = (x, y, [a, b, c, d]) => x > a && x < c && y > b && y < d,
    tintOf = (f) => (r, g, b) => {
      const v = lum(r, g, b);
      return [v * f[0], v * f[1], v * f[2]].map((q) => Math.min(255, q));
    };
  const LAYERS = {
    signs: { fill: '#ffffff', draw: drawSigns, q: 0.92 },
    lights: { slots: [{ src: 'retro', mat: 'headlights' }] },
    chassis: { slots: [{ src: 'retro', mat: 'bottom_v2' }] },
    // the wheels carry the maker's sign in the middle
    sedan: {
      slots: [
        { src: 'sedan', mat: 'Lamp_1Material', rect: Q[0] },
        {
          src: 'sedan',
          mat: 'ban_Material',
          rect: Q[1],
          draw: (g, w, h) => {
            g.fillStyle = '#77797d';
            for (const [x, y] of [
              [0.742, 0.242],
              [0.247, 0.747],
              [0.75, 0.75],
            ]) {
              g.beginPath();
              g.arc(x * w, y * h, 0.034 * w, 0, 7);
              g.fill();
            }
          },
        },
      ],
    },
    tyres: {
      slots: [
        { src: 'retro', mat: 'tier_1t', rect: Q[0] },
        { src: 'truck', mat: 'material', rect: Q[1] },
        { src: 'fiat', mat: 'TIRE', rect: Q[2] },
        { src: 'bench', mat: 'Woods', rect: Q[3] },
      ],
    },
    amby: { slots: [{ src: 'amby', mat: 'blinn1', px: neutral((r, g, b) => g > r * 1.6 && g > b * 1.6, 28) }] },
    fiat: {
      slots: [
        {
          src: 'fiat',
          mat: 'Material_1440',
          px: neutral(
            (r, g, b, x, y) => near8(r, g, b) && lum(r, g, b) > 60 && !inBox(x, y, [0.585, 0.075, 0.7, 0.215]),
            136,
          ),
        },
      ],
    },
    hatch: {
      slots: [
        {
          src: 'hatch',
          mat: 'MODERNHATCH_body',
          px: neutral(
            (r, g, b, x, y) =>
              lum(r, g, b) > 118 &&
              !inBox(x, y, [0.77, 0, 1, 0.225]) &&
              !inBox(x, y, [0.18, 0.935, 0.33, 1]) &&
              !inBox(x, y, [0.45, 0.3, 0.56, 0.53]),
            198,
          ),
        },
      ],
    },
    mini: {
      slots: [
        {
          src: 'mini',
          mat: 'blinn1SG',
          px: redTo(
            [196, 104, 18],
            (r, g, b, x, y) =>
              lum(r, g, b) > 168 &&
              r - b < 34 &&
              (y > 0.28 || x < 0.3) &&
              x < 0.7 &&
              !inBox(x, y, [0.58, 0.79, 0.67, 0.84]),
            226,
          ),
          draw: (g, w, h) => {
            fill(g, '#2b2b2c', w * 0.68, h * 0.448, w * 0.052, h * 0.066);
          },
        },
      ],
    },
    scooter: {
      slots: [
        {
          src: 'scooter',
          mat: 'Vespa',
          px: neutral((r, g, b, x, y) => r > 60 && r > g * 1.9 && r > b * 1.7 && y > 0.17 && x < 0.76, 62),
          draw: (g, w, h) => {
            fill(g, '#5a4632', w * 0.72, h * 0.25, w * 0.13, h * 0.17);
            fill(g, '#cfcdc4', w * 0.886, h * 0.755, w * 0.104, h * 0.1);
            for (const [x, y] of [
              [0.0575, 0.6175],
              [0.3675, 0.6575],
            ])
              fill(g, 'rgba(190,190,190,1)', w * (x - 0.011), h * (y - 0.011), w * 0.022, h * 0.022);
          },
        },
      ],
    },
    moped: { slots: [{ src: 'moped', mat: 'BIKE' }] },
    pulsar: {
      slots: four(
        'pulsar',
        ['aluminio', 'aluminio_0', 'plastico_0', 'caucho'],
        [
          (r, g, b) => (r > 150 && b < 90 ? own(74, 76, 80) : own(34, 35, 38)),
          (r, g, b) => (r > 180 && b < 90 ? own(120, 122, 126) : own(r * 0.8, g * 0.8, b * 0.8)),
          (r, g, b) =>
            r > 150 && b < 90 ? own(176, 178, 182) : lum(r, g, b) > 120 ? own(r, g, b) : [225, 225, 225, 255],
          (r, g, b) => (r > 120 ? own(44, 44, 46) : own(22, 22, 23)),
        ],
      ).map((q, i) => (i === 2 ? { ...q, draw: noName } : q)),
    },
    classic: {
      slots: four(
        'classic',
        ['MTA_Llanta', 'MTA_Metales', 'MTA_Pintura_Metalica', 'MTA_Asiento'],
        [
          () => own(20, 20, 21),
          (r, g, b) => (r > 120 && g < 80 ? own(120, 122, 126) : own(r, g, b)),
          neutral((r, g, b) => r > 60 && r > g * 2, 58),
        ],
      ),
    },
    bhel: { slots: [{ src: 'bhel', mat: 'Bhel_puri_PNG_png', under: '#8f9499', draw: drawBhel }], q: 0.9 },
    stall: { slots: [{ src: 'stall', mat: 'checkerTexture', draw: drawStall }], q: 0.9 },
    stall2: {
      slots: [
        {
          src: 'stall',
          mat: 'plate',
          rect: Q[0],
          under: '#c9c7c0',
          draw: (g, w, h) =>
            flat(g, h, () => {
              for (const [x, y] of [
                [0.6, 0.045],
                [0.6, 0.18],
                [0.875, 0.705],
                [0.875, 0.84],
              ])
                fill(g, '#cdcfce', x, y, 0.08, 0.085);
              fill(g, '#a01212', 0.54, 0.553, 0.062, 0.034);
            }),
        },
        {
          src: 'moped',
          mat: 'BIKE',
          rect: Q[1],
          px: (r, g, b, x, y) => {
            const v = lum(r, g, b);
            if (SEAT.some((q) => inBox(x, y, q))) return own(v * 0.3, v * 0.29, v * 0.28);
            if (v > 12 && v < 170 && r < b * 1.35 && PANEL.some((q) => inBox(x, y, q))) {
              const w = Math.min(228, 128 + v * 1.05);
              return [w, w, w, 255];
            }
            return own(r, g, b);
          },
          draw: (g, w, h) => {
            const c = (q, x, y, a, b) => fill(g, q, x * w, y * h, a * w, b * h);
            c('#c0c0c0', 0.428, 0.885, 0.1, 0.09);
            c('#bcbcbc', 0.12, 0.49, 0.105, 0.075);
            c('#bcbcbc', 0.225, 0.885, 0.095, 0.03);
            c('#c9c8c0', 0.842, 0.628, 0.05, 0.062);
            c('#22252a', 0.812, 0.64, 0.028, 0.045);
          },
        },
      ],
    },
    postbox: { slots: [{ src: 'postbox', mat: 'initialShadingGroup' }] },
    cow: { slots: [{ src: 'cow', mat: 'tornado_cow_material' }] },
    pump: { slots: [{ src: 'pump', mat: 'Bowser_AO_surfaceShader1SG_polySurface67SG', draw: drawPump }], q: 0.9 },
    street: {
      slots: [
        { src: 'dpbox', mat: 'utility_box_02', rect: Q[0] },
        { src: 'dish', mat: 'Checker', rect: Q[1], px: tintOf([1.5, 1.5, 1.48]) },
        { src: 'palm', mat: 'palm02', rect: Q[2], px: tintOf([0.78, 0.72, 0.64]) },
        { src: 'ac', mat: 'Lisanne_Brush', rect: Q[3] },
      ],
    },
    cones: {
      slots: [
        { src: 'cones', mat: 'None.001', rect: Q[0] },
        { src: 'cones', mat: 'warning_sing', rect: Q[1] },
      ],
    },
  };
  const plain = (t) => ({ c: t.col(), r: 0.6 }),
    PAINT = { c: [0.86, 0.86, 0.86], p: 1, r: 0.3 },
    gray = (v, r = 0.6, m = 0) => ({ c: [v, v, v], r, m });
  // The people pack colours everything from one palette picture: its zones tell skin, hair, cloth and small details apart, the bones tell which garment.
  const CLOTH = { c: [0.9, 0.9, 0.9], p: 0.5, r: 0.88 },
    person =
      ({
        top = CLOTH,
        legs,
        shoe = { c: hex('#1d1814'), r: 0.6 },
        skin = '#8d5e41',
        hair = '#14100e',
        sleeve = /UpperArm/,
        drape,
        hem = 0,
      }) =>
      (t) => {
        if (/phone/i.test(t.name)) return BLACK;
        const b = t.bone ?? '',
          kind = t.v > 0.62 ? (t.u < 0.69 ? 'skin' : 'hair') : t.u < 0.73 ? 'cloth' : 'detail',
          S = { c: hex(skin), r: 0.6 };
        if (/Head/.test(b))
          return kind === 'skin'
            ? S
            : kind === 'hair'
              ? { c: hex(hair), r: 0.6 }
              : { c: t.col().map((v) => v * 0.6), r: 0.5 };
        if (/Neck/.test(b)) return kind === 'hair' ? { c: hex(hair), r: 0.6 } : S;
        if (/Hand|Finger/.test(b)) return S;
        if (/Forearm/.test(b)) return sleeve.test('Forearm') ? top : S;
        if (/UpperArm/.test(b)) return sleeve.test('UpperArm') ? top : S;
        if (/Foot|Toe/.test(b)) return kind === 'skin' && !shoe.over ? S : shoe;
        if (/Thigh|Calf|Pelvis|Spine/.test(b) && (hem ? t.y < hem : t.v > 0.25 || /Calf/.test(b))) return legs;
        return drape?.(t) ?? top;
      };
  // a skirt hanging from the hips, h = body height; pleats for a saree
  const skirt = (g, sh, h, y0, y1, r0, r1, look, pleat = 0) => {
    let x = 0,
      z = 0,
      n = 0;
    for (let i = 0; i < g.P.length; i += 3)
      if (g.P[i + 1] > h * 0.53 && g.P[i + 1] < h * 0.6 && Math.abs(g.P[i + 2]) < 0.2) {
        x += g.P[i];
        z += g.P[i + 2];
        n++;
      }
    x /= n || 1;
    z /= n || 1;
    const N = pleat ? 26 : 16;
    sh.loft(
      g,
      Array.from({ length: 6 }, (_, i) => {
        const t = i / 5,
          y = h * (y0 + (y1 - y0) * t);
        return Array.from({ length: N }, (_, k) => {
          const a = (k / N) * Math.PI * 2,
            w = 1 + (k % 2 ? pleat * t : 0);
          return [
            x + Math.cos(a) * (r0[0] + (r1[0] - r0[0]) * t) * w,
            y,
            z + Math.sin(a) * (r0[1] + (r1[1] - r0[1]) * t) * w,
          ];
        });
      }),
      look,
      false,
    );
    return [x, z];
  };
  const PEOPLE = { src: 'people', near: 1700, far: 260, smooth: 60, err: 0.02 },
    GOLD = { c: hex('#b98a2e'), r: 0.4 };
  // number plates sit on the surface wherever that is
  const plates = (g, sh, y0, y1, r0 = 'plateW', r1 = r0, w = 0.25, h = 0.06) => {
    if (y0) sh.sign(g, '+x', [sh.surf(g, 1, y0, 0) + 0.012, y0, 0], w, h, A[r0]);
    if (y1) sh.sign(g, '-x', [sh.surf(g, -1, y1, 0) - 0.012, y1, 0], w, h, A[r1]);
  };
  const tag = (g, sh, y) => {
    const x = sh.surf(g, -1, y, 0) - 0.012;
    sh.box(g, [x + 0.006, y, 0], [0.004, 0.068, 0.093], BLACK);
    sh.sign(g, '-x', [x, y, 0], 0.09, 0.065, A.twoW);
  };
  const lamps = (g, sh, dir, y, z, hw, hh, L) => {
    for (const q of [z, -z]) {
      const x = sh.surf(g, dir, y, q, 0.03, 0.03);
      sh.box(g, [x, y, q], [0.02, hh, hw], L);
    }
  };
  const lens = (t) => {
    const [r, g, b] = t.col();
    return Math.max(r, g, b) < 0.02 ? 0 : r > g * 2.2 ? 2 : r > b * 2.4 ? 0 : 1;
  }; // red, amber or clear glass in the shared picture of lamps
  // Coconut palm crown: ribs that arch over, each with n narrow leaflets a side, kinked half way and hanging. Every frond has its own dice, so both levels get the same shape.
  const crown = (g) => {
    let t = [0, -1, 0];
    for (let i = 0; i < g.P.length; i += 3) if (g.P[i + 1] > t[1]) t = g.P.slice(i, i + 3);
    return [t[0], t[1] - 0.05, t[2]];
  };
  // the source trunk still carries old leaf ribs: keep what is close to its axis, and stand it on the origin
  const bareTrunk = (g, sh) => {
    const mean = (lo, hi) => {
        let x = 0,
          z = 0,
          n = 0;
        for (let i = 0; i < g.P.length; i += 3)
          if (g.P[i + 1] >= lo && g.P[i + 1] <= hi) {
            x += g.P[i];
            z += g.P[i + 2];
            n++;
          }
        return [x / n, z / n];
      },
      H = crown(g)[1],
      [x, z] = mean(H * 0.57, H * 0.66),
      [bx, bz] = mean(-1, 0.1),
      o = sh.pick(g, (i) => {
        const c = (k) => (g.P[i * 9 + k] + g.P[i * 9 + 3 + k] + g.P[i * 9 + 6 + k]) / 3;
        return c(1) < H * 0.65 || Math.hypot(c(0) - x, c(2) - z) < 0.16;
      });
    return sh.move(o, [-bx, 0, -bz]);
  };
  const fronds = (g, sh, [X, Y, Z], n, wide) => {
    const unit = (v) => {
        const l = Math.hypot(...v) || 1;
        return v.map((q) => q / l);
      },
      mix = (...p) => [0, 1, 2].map((k) => p.reduce((q, [v, w]) => q + v[k] * w, 0)),
      F = 19;
    for (let f = 0; f < F; f++) {
      let seed = 977 * (f + 3);
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 5; i++) rnd();
      const old = f / (F - 1),
        a = f * 2.4 + rnd() * 0.5,
        L = 3.5 + rnd() * 1.1 - (1 - old) * 0.5,
        lift = 1.3 - old * 1.75 + rnd() * 0.25,
        bend = 1.0 + rnd() * 0.55 - old * 0.35,
        C = Math.cos(a),
        S = Math.sin(a),
        roll = (rnd() - 0.5) * 0.5,
        sway = (rnd() - 0.5) * 0.5,
        dry = f > F - 3,
        tone = (dry ? [0.085, 0.06, 0.028] : [0.05 + 0.012 * old, 0.09, 0.03]).map((v) => v * (0.75 + rnd() * 0.4)),
        M = 24,
        pts = [[X + C * 0.05, Y, Z + S * 0.05]],
        dirs = [];
      for (let i = 0; i <= M; i++) {
        const e = Math.max(-1.45, lift - bend * (i / M) ** 1.3 * 1.25),
          h = a + sway * (i / M) ** 2,
          d = [Math.cos(e) * Math.cos(h), Math.sin(e), Math.cos(e) * Math.sin(h)];
        dirs.push(d);
        if (i < M) pts.push(mix([pts[i], 1], [d, L / M]));
      }
      const spot = (t) => {
          const q = Math.min(M - 1e-3, t * M),
            i = Math.floor(q),
            w = q - i;
          return [mix([pts[i], 1 - w], [pts[i + 1], w]), dirs[i]];
        },
        side = unit([-S, roll, C]),
        R = n > 12 ? 8 : 4;
      sh.ribbon(
        g,
        Array.from({ length: R }, (_, i) => {
          const t = i / (R - 1),
            w = 0.045 * (1.12 - t);
          return [spot(t)[0], side.map((v) => v * w)];
        }),
        { c: tone.map((v) => v * 1.15), r: 0.75 },
      );
      for (let i = 0; i < n; i++)
        for (const s of [-1, 1]) {
          const t = 0.13 + ((i + 0.5 + (rnd() - 0.5) * 0.7) / n) * 0.87,
            [p, T] = spot(t),
            len =
              (0.35 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86))) *
              (0.8 + rnd() * 0.35) *
              (dry ? 0.75 : 1),
            fwd = 0.45 + t * 0.75,
            d1 = unit(mix([T, fwd], [side, s], [[0, -1, 0], 0.12 + rnd() * 0.25 + old * 0.15])),
            d2 = unit(mix([d1, 1], [[0, -1, 0], 0.75 + rnd() * 0.7])),
            w = unit(mix([T, 1], [d1, -(T[0] * d1[0] + T[1] * d1[1] + T[2] * d1[2])])).map(
              (v) => v * wide * (0.8 + rnd() * 0.4),
            ),
            mid = mix([p, 1], [d1, len * 0.48]),
            A = mix([mid, 1], [w, 1]),
            B = mix([mid, 1], [w, -1]),
            tip = mix([mid, 1], [d2, len * 0.55]);
          const nrm = (d) => {
              let q = unit([d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]]);
              if (q[1] < 0) q = q.map((v) => -v);
              return unit(mix([q, 1], [[C * 0.4, 0.5, S * 0.4], 1]));
            },
            n1 = nrm(d1),
            n2 = nrm(d2),
            look = { c: tone.map((v) => v * (0.65 + rnd() * 0.65)), r: 0.72 },
            O = [0, 0, 0, 0, 0, 0];
          sh.put(g, [...p, ...A, ...B], [...n1, ...n1, ...n1], O, look);
          sh.put(g, [...A, ...tip, ...B], [...n1, ...n2, ...n1], O, look);
        }
    }
    for (let i = 0; i < 7; i++)
      sh.ball(
        g,
        [X + Math.cos(i * 0.9) * 0.22, Y - 0.22 - (i % 2) * 0.12, Z + Math.sin(i * 0.9) * 0.22],
        [0.12, 0.15, 0.12],
        { c: i % 3 ? [0.06, 0.08, 0.025] : [0.12, 0.07, 0.03], r: 0.6 },
        n > 12 ? 6 : 4,
        n > 12 ? 4 : 2,
      );
    return g;
  };
  const FLESH = hex('#7d5036');
  const KINDS = {
    auto: {
      src: 'auto',
      yaw: -90,
      len: 2.6,
      near: 6200,
      far: 1100,
      wheels: {
        hub: gray(0.45, 0.4, 0.6),
        at: [
          [-0.915, 0.67, 0.185, 0.085],
          [0.95, 0, 0.27, 0.076],
        ],
      },
      hold: (g, i) => Math.abs(g.M[i * 12 + 1] - 0.07) < 1e-6,
      // as in Pune: hood of black rexine, black body, yellow only round the windscreen and as a belt behind the doors
      cuts: [0.575, 0.7, 1.49, (p) => p[0] - 0.33, (p) => p[0] + 0.6],
      look(t) {
        const yellow = { c: hex('#e0a010'), r: 0.35 };
        switch (t.mat) {
          case 'Canopy':
            return t.x > 0.33 && t.y < 1.49 ? yellow : { c: hex('#17181a'), r: 0.45 };
          case 'body':
            return (t.x > 0.33 ? t.y > 0.7 && t.x < 0.95 : t.x < -0.6 && t.y > 0.575)
              ? yellow
              : { c: hex('#121315'), r: 0.28 };
          case 'conopy_trim':
            return { c: hex('#1b1b1c'), r: 0.6 };
          case 'Windscreens':
            return t.x > 0.3 && Math.abs(t.f[0]) > 0.5 ? null : GLASS;
          case 'Visor':
            return yellow;
          case 'headlight_glass':
            return HEAD;
          case 'upholstery':
            return { c: hex('#5a1418'), r: 0.55 };
          case 'Metal_trim':
            return t.x > 0.9 ? CHROME : { c: hex('#7d8084'), r: 0.35, m: 0.8 };
          case 'Tyres': {
            const v = t.col()[0];
            return t.y > 0.6 ? CHROME : v > 0.2 ? gray(0.45, 0.4, 0.6) : RUBBER;
          }
          default:
            return { c: hex('#2a2a2c'), r: 0.6 };
        }
      },
      add(g, sh) {
        lamps(g, sh, -1, 0.5, 0.44, 0.055, 0.035, TAIL);
        lamps(g, sh, 1, 0.65, 0.47, 0.05, 0.022, AMBER);
        for (const [side, z] of [
          ['+z', 0.64],
          ['-z', -0.622],
        ])
          sh.sign(g, side, [-0.93, 0.637, z], 0.17, 0.04, A.plateY);
        sh.sign(g, '-x', [-1.325, 0.5, 0], 0.13, 0.085, A.twoY);
        sh.sign(g, '-x', [sh.surf(g, -1, 0.78, 0) - 0.015, 0.78, 0], 0.36, 0.055, A.bless);
        return sh.rider(g, {
          hip: [-0.02, 0.75],
          grip: [0.4, 0.95, 0.27],
          foot: [0.36, 0.42, 0.14],
          lean: 0.02,
          skin: FLESH,
          hair: hex('#16110f'),
          trousers: hex('#6b5a3c'),
          knee: [0.6, 0.8, 0.4],
        });
      },
    },
    bus: {
      src: 'bus',
      yaw: 0,
      len: 10.5,
      near: 8800,
      far: 1300,
      wheels: {
        hub: gray(0.42, 0.45, 0.5),
        at: [
          [-2.06, 0.96, 0.442, 0.115],
          [2.805, 0.89, 0.443, 0.13],
        ],
      },
      drop: /^Object_2$/,
      look(t) {
        const red = { c: hex('#a3161b'), r: 0.35 },
          cream = { c: hex('#e9e2cf'), r: 0.4 };
        switch (t.mat) {
          case 'glass':
            if (t.name === 'Object_3') return { ...BLACK };
            return Math.abs(t.f[2]) > 0.6 && t.y > 1.1
              ? {
                  l: 'signs',
                  g: 3,
                  e: 0.75,
                  r: 0.1,
                  uv: (x, y) => [
                    ((x + 5.25) / 5.25) % 2,
                    (A.win[1] + 2 + (1 - Math.min(1, Math.max(0, (y - 1.2) / 1.05))) * (A.win[3] - 4)) / 512,
                  ],
                }
              : GLASS;
          case 'standard':
          case 'standard11':
            return t.y > 1.12 ? cream : red;
          case 'standard21':
            return t.y > 2.3 ? cream : red;
          case 'standard2':
            return cream;
          case 'black':
            return BLACK;
          case 'chrome':
            return { c: hex('#8d9094'), r: 0.3, m: 0.9 };
          case 'material':
          case 'material_4': {
            const [r, , b] = t.col();
            return b > r * 1.6 ? gray(0.42, 0.45, 0.5) : RUBBER;
          }
          case 'standard111':
          case 'standard1111':
            return t.x < -4.9 ? TAIL : AMBER;
          case 'standard11111':
            return t.x < -4.9 ? { c: hex('#d8d8d2'), r: 0.2 } : CHROME;
          case 'light':
            return { c: hex('#fff3d0'), r: 0.4, g: 3, e: 2 };
          default:
            return {
              c: t
                .col()
                .slice(0, 3)
                .map((v) => v * 0.7),
              r: 0.7,
            };
        }
      },
      add(g, sh) {
        sh.sign(g, '+x', [sh.surf(g, 1, 2.4, 0) + 0.02, 2.4, 0], 0.72, 0.1, A.route, { g: 3, e: 2.2 });
        sh.sign(g, '-x', [sh.surf(g, -1, 2.3, 0) - 0.02, 2.3, 0], 0.55, 0.09, A.route, { g: 3, e: 1.6 });
        lamps(g, sh, 1, 0.68, 0.92, 0.12, 0.075, HEAD);
        lamps(g, sh, -1, 0.95, 1.05, 0.07, 0.12, TAIL);
        plates(g, sh, 0.5, 0.62, 'plateY');
      },
    },
    amby: {
      src: 'amby',
      len: 4.3,
      near: 6500,
      far: 1200,
      wheels: {
        hub: gray(0.4, 0.35, 0.7),
        at: [
          [-1.07, 0.762, 0.33, 0.1],
          [1.44, 0.765, 0.33, 0.1],
        ],
      },
      look(t) {
        if (t.mat === 'blinn2') return GLASS;
        const [r, g, b] = t.col(),
          L = { l: 'amby', p: 1, r: 0.3 };
        if (t.x > 1.75 && t.y > 0.55 && t.y < 0.95 && Math.abs(t.z) > 0.4 && Math.min(r, g, b) > 0.6) return HEAD;
        if (t.x < -1.7 && r > 0.5 && g < 0.1) return TAIL;
        if (Math.min(r, g, b) > 0.25 && Math.max(r, g, b) - Math.min(r, g, b) < 0.08) return { ...L, m: 0.85, r: 0.2 };
        return L;
      },
      add: (g, sh) => plates(g, sh, 0.42, 0.62),
    },
    fiat: {
      src: 'fiat',
      yaw: 180,
      len: 3.6,
      near: 6000,
      far: 1100,
      wheels: {
        hub: gray(0.5, 0.35, 0.7),
        at: [
          [-1.01, 0.6, 0.25, 0.086],
          [1.19, 0.61, 0.25, 0.077],
        ],
      },
      look(t) {
        switch (t.mat) {
          case 'glass':
            return GLASS;
          case 'void':
            return BLACK;
          case 'bumpers__0':
            return CHROME;
          case 'material':
            return { c: hex('#b9bcbf'), r: 0.3, m: 0.8 };
          case 'TIRE':
            return { l: 'tyres/2', r: 0.9, c: [1.6, 1.6, 1.6].map((v) => Math.min(1, v)) };
          case 'Material_1476':
            return { l: 'fiat', r: 0.15, g: t.x > 0 ? (t.u > 0.59 && t.u < 0.7 && t.v > 0.115 ? 1 : 0) : 2 };
          default:
            return t.y > 1.28 && t.f[1] > 0.7 ? PAINT : { l: 'fiat', p: 1, r: 0.25 };
        }
      },
      add: (g, sh) => plates(g, sh, 0.34, 0.5),
    },
    retro: {
      src: 'retro',
      yaw: 180,
      len: 4.4,
      near: 6800,
      far: 1200,
      wheels: {
        hub: gray(0.45, 0.4, 0.6),
        at: [
          [-1.15, 0.676, 0.26, 0.078],
          [1.39, 0.676, 0.26, 0.078],
        ],
      },
      look(t) {
        switch (t.mat) {
          case 'body':
            return PAINT;
          case 'glass':
            return Math.abs(t.x) > 1.85 ? null : GLASS;
          case 'interior_void':
            return BLACK;
          case 'tier_1t':
            return { l: 'tyres/0', r: 0.9 };
          case 'headlights':
            return { l: 'lights', r: 0.15, g: t.x > 1.6 ? (lens(t) === 1 ? 1 : 0) : lens(t) === 2 ? 2 : 0 };
          case 'headlights_glass':
            return { l: 'lights', r: 0.2 };
          default:
            return { l: 'chassis', r: 0.45 };
        }
      },
      add: (g, sh) => plates(g, sh, 0.42, 0.62),
    },
    sedan: {
      src: 'sedan',
      yaw: 90,
      len: 4.44,
      near: 6800,
      far: 1250,
      wheels: {
        hub: gray(0.42, 0.35, 0.5),
        at: [
          [-1.322, 0.72, 0.32, 0.095],
          [1.308, 0.72, 0.32, 0.095],
        ],
      },
      drop: /^(shadow|license|rearEmblem|frontLampGlass|grilleEmblem)/,
      look(t) {
        switch (t.mat) {
          case 'Body':
            return PAINT;
          case 'Kaca':
            return GLASS;
          case 'Chrome':
            return { ...CHROME, c: hex('#a9acb0') };
          case 'ban_Material':
            return { l: 'sedan/1', r: 0.6 };
          case 'Lamp_1Material': {
            const [r, g] = t.col(),
              head = t.v < 0.21 && t.u > 0.4,
              tail = t.v > 0.74 && r > g * 2.5;
            return { l: 'sedan/0', r: head || tail ? 0.12 : 0.45, g: head && r > 0.25 ? 1 : tail ? 2 : 0 };
          }
          default:
            return BLACK;
        }
      },
      add: (g, sh) => plates(g, sh, 0.5, 0.86),
    },
    hatch: {
      src: 'hatch',
      yaw: 180,
      len: 3.9,
      near: 6000,
      far: 1200,
      dropMat: /INTERIOR/,
      look(t) {
        if (t.mat === 'GLASS') return /headlights/.test(t.name) ? { ...HEAD, c: hex('#cfd3d6') } : GLASS;
        const tail = t.x < -1 && t.u > 0.03 && t.u < 0.1 && t.v > 0.72 && t.v < 0.84;
        return { l: 'hatch', p: 1, r: tail ? 0.15 : /wheel/.test(t.name) ? 0.5 : 0.28, g: tail ? 2 : 0 };
      },
      add: (g, sh) => plates(g, sh, 0.42, 0.78),
    },
    nano: {
      src: 'nano',
      yaw: 180,
      len: 3.1,
      slim: 0.88, // the model is 1.7 m wide, the real car 1.5 m
      near: 6400,
      far: 1200,
      wheels: {
        hub: gray(0.4, 0.4, 0.6),
        at: [
          [-1.21, 0.655, 0.241, 0.066],
          [1.058, 0.655, 0.241, 0.066],
        ],
      },
      dropMat: /leath|leadh|lether|sedacky|speaker|wood|kuze|carpet|display|plastic_mat_red|radio|klimat/,
      look(t) {
        const front = t.x > 0.9;
        switch (t.mat) {
          case 'carpaint':
            return PAINT;
          case 'Transparent_Glass':
            return GLASS;
          case 'Architectural_Glass':
            return null; // over the lamps
          case 'chrome':
            // the maker's emblem on the bonnet, the tailgate and the hubs
            if (Math.abs(t.z) < 0.12 && Math.abs(t.x) > 1 && t.y > 0.45) return null;
            if (Math.abs(t.z) > 0.45 && t.y < 0.55) return null;
            return front && t.y > 0.3 && t.y < 0.95 ? HEAD : CHROME;
          case 'chrome_red':
          case 'red_glass':
            return front ? AMBER : TAIL;
          case 'chrome_orage':
            return AMBER;
          case 'Matal_solid_paint_black':
            return gray(0.4, 0.4, 0.6);
          case 'pneu':
            return RUBBER;
          default:
            return BLACK;
        }
      },
      add: (g, sh) => plates(g, sh, 0.42, 0.46),
    },
    truck: {
      src: 'truck',
      yaw: 180,
      len: 6,
      near: 6500,
      far: 1200,
      wheels: {
        hub: gray(0.35, 0.5, 0.4),
        at: [
          [-1.47, 0.914, 0.345, 0.118],
          [1.98, 0.89, 0.347, 0.096],
        ],
      },
      dropMat: /LIGHTS_GLASS/,
      look(t) {
        switch (t.mat) {
          case 'BODY':
            return t.x > 1.25 ? PAINT : { c: hex('#cfccc2'), r: 0.5 };
          case 'LIGHT':
            return { l: 'lights', r: 0.15, g: t.x > 1.5 ? (lens(t) === 1 ? 1 : 0) : lens(t) === 2 ? 2 : 0 };
          case 'GLASS':
            return GLASS;
          case 'VOID':
          case 'PLASTIC':
          case '07_-_Default':
            return BLACK;
          case 'METALL':
            return { c: hex('#7a7d80'), r: 0.5, m: 0.6 };
          case 'material':
            return { l: 'tyres/1', r: 0.5, c: [0.55, 0.55, 0.55] };
          case 'TIRE':
            return { l: 'tyres/0', r: 0.9 };
          default:
            return { l: 'chassis', r: 0.6 };
        }
      },
      add(g, sh) {
        sh.sign(g, '-x', [sh.surf(g, -1, 1.0, 0) - 0.02, 1.02, 0], 0.62, 0.1, A.horn);
        plates(g, sh, 0.5, 0.62, 'plateY');
      },
    },
    mini: {
      src: 'mini',
      yaw: 90,
      len: 3.5,
      near: 7000,
      far: 1500,
      wheels: {
        hub: gray(0.32, 0.5, 0.3),
        at: [
          [-1.028, 0.636, 0.255, 0.077],
          [1.025, 0.638, 0.255, 0.076],
        ],
      },
      look(t) {
        const [r, g, b] = t.col(),
          in1 = (a, c, d, e) => t.u > a && t.v > c && t.u < d && t.v < e;
        if (in1(0.31, 0.71, 0.61, 0.8)) return GLASS;
        if (in1(0.585, 0.795, 0.66, 0.835)) return HEAD;
        if (r > 0.3 && g < 0.08) return AMBER;
        return { l: 'mini', p: 1, r: 0.55 };
      },
      add(g, sh) {
        lamps(g, sh, -1, 0.56, 0.58, 0.075, 0.045, TAIL);
        plates(g, sh, 0.42, 0.42, 'plateY');
      },
    },
    scooter: {
      src: 'scooter',
      yaw: 90,
      len: 1.85,
      near: 3400,
      far: 760,
      dropMat: /Socle/,
      look(t) {
        const [r, g, , a] = t.col();
        if (a < 0.4 || (t.v < 0.07 && t.u > 0.32 && t.u < 0.67)) return null;
        if (t.u > 0.11 && t.u < 0.18 && t.v > 0.49 && t.v < 0.57) return HEAD;
        if (t.x < -0.55 && t.v > 0.1 && t.v < 0.24 && t.u < 0.37 && r > 0.25 && g < 0.1) return TAIL;
        return { l: 'scooter', p: 1, r: 0.4 };
      },
      add(g, sh) {
        sh.box(g, [sh.surf(g, -1, 0.62, 0, 0.04, 0.04) - 0.005, 0.62, 0], [0.015, 0.03, 0.05], TAIL);
        tag(g, sh, 0.42);
      },
    },
    moped: {
      src: 'moped',
      yaw: 180,
      len: 1.85,
      near: 4200,
      far: 900,
      look: (t) => ({ l: 'stall2/1', p: 1, r: 0.45 }),
      add(g, sh) {
        sh.box(g, [sh.surf(g, 1, 1.07, 0, 0.02, 0.02) - 0.004, 1.07, 0], [0.012, 0.035, 0.06], HEAD);
        for (const s of [1, -1]) {
          const m = [0, 0, 0, 0];
          let q;
          for (let i = 0; i < g.P.length; i += 3)
            if (g.P[i + 1] > 1.24 && g.P[i + 2] * s > 0.05) {
              m[3]++;
              for (let k = 0; k < 3; k++) m[k] += g.P[i + k];
            }
          if (!m[3]) continue;
          for (let k = 0; k < 3; k++) m[k] /= m[3];
          for (let i = 0; i < g.P.length; i += 3)
            if (g.P[i + 1] > 1.04 && g.P[i + 1] < 1.14 && g.P[i + 2] * s > 0.05) {
              const d = Math.abs(g.P[i + 2] - m[2] * 0.8) + Math.abs(g.P[i] - m[0]) * 0.5;
              if (!q || d < q[3]) q = [g.P[i], g.P[i + 1], g.P[i + 2], d];
            }
          if (q)
            sh.limb(
              g,
              [
                [q[0], q[1] - 0.01, q[2], 0.007],
                [m[0], m[1] - 0.02, m[2], 0.007],
              ],
              BLACK,
              5,
              0,
            );
        }
        sh.box(g, [sh.surf(g, -1, 0.68, 0, 0.03, 0.03), 0.68, 0], [0.015, 0.03, 0.06], TAIL);
        tag(g, sh, 0.5);
      },
    },
    pulsar: {
      src: 'pulsar',
      yaw: -90,
      len: 2,
      near: 5000,
      far: 620,
      look(t) {
        switch (t.mat) {
          case 'glass':
            return t.x > 0.45 && t.y > 0.73 && t.y < 0.93 && Math.abs(t.z) < 0.1 ? HEAD : GLASS;
          case 'aluminio':
            return { l: 'pulsar/0', r: 0.4, m: 0.5 };
          case 'aluminio_0':
            return { l: 'pulsar/1', r: 0.35, m: 0.7 };
          case 'plastico':
            return { c: hex('#1d1e20'), r: 0.5 };
          case 'plastico_0':
            return { l: 'pulsar/2', p: 1, r: 0.25 };
          case 'caucho':
            return { l: 'pulsar/3', r: 0.85 };
          default:
            return t.x > 0.35 ? (Math.abs(t.z) < 0.14 ? HEAD : AMBER) : Math.abs(t.z) < 0.09 ? TAIL : AMBER;
        }
      },
      add(g, sh) {
        tag(g, sh, 0.62);
      },
    },
    classic: {
      src: 'classic',
      yaw: 180,
      len: 2.05,
      near: 5000,
      far: 640,
      look(t) {
        const [r, g] = t.col();
        switch (t.mat) {
          case 'MTA_Llanta':
            return { l: 'classic/0', r: 0.9 };
          case 'MTA_Asiento':
            return { l: 'classic/3', r: 0.55 };
          case 'MTA_Metales':
            return { l: 'classic/1', r: 0.3, m: 0.8 };
          case 'MTA_Pintura_Metalica':
            return { l: 'classic/2', p: 1, r: 0.22 };
          case 'MTA_Motor':
            return { c: hex('#8e9296'), r: 0.4, m: 0.7 };
          case 'MTA_Metales_2':
            return CHROME;
          case 'MTA_Cadena':
            return gray(0.18, 0.4, 0.8);
          case 'MTA_Luces':
            return g > 0.6 ? HEAD : g < 0.12 ? TAIL : AMBER;
          default:
            return gray(0.02, 0.7);
        }
      },
      add(g, sh) {
        tag(g, sh, 0.5);
      },
    },
    bhel: {
      src: 'bhel',
      yaw: 90,
      wide: 1.8,
      near: 2600,
      far: 280,
      wheels: {
        hub: gray(0.05, 0.6),
        along: 1,
        at: [
          [-0.29, -0.507, 0.25, 0.05],
          [-0.28, 0.49, 0.24, 0.05],
          [0.488, -0.507, 0.25, 0.05],
          [0.488, 0.49, 0.24, 0.05],
        ],
      },
      look(t) {
        if (/material/.test(t.mat)) return t.mat === 'Color_Material' ? { c: hex('#8d959c'), r: 0.45, m: 0.3 } : RUBBER;
        if (/Bhel/.test(t.mat)) return { l: 'bhel', r: 0.5, g: 3, e: 0.5 };
        if (/1_Default/.test(t.mat)) return { c: hex('#8d9196'), r: 0.4, m: 0.7 };
        if (/Granite/.test(t.mat)) return gray(0.3);
        return { c: hex('#9ba3a8'), r: 0.4, m: 0.4 };
      },
      add(g, sh) {
        const b = [0, 0];
        for (let i = 0; i < g.P.length; i += 3) b[0] = Math.max(b[0], g.P[i + 1]);
        sh.box(g, [0.05, b[0] * 0.79, 0], [0.018, 0.018, 0.55], { c: [1, 0.96, 0.86], g: 3, e: 3 });
        const X = sh.surf(g, 1, 1.4, 0) + 0.07;
        for (const z of [-0.45, 0.45]) {
          sh.ball(g, [X, 1.6, z], [0.04, 0.052, 0.04], { c: [1, 0.5, 0.15], g: 3, e: 1.8 }, 8, 5);
          sh.box(g, [X, 1.69, z], [0.005, 0.05, 0.005], BLACK);
        }
      },
    },
    stall: {
      src: 'stall',
      yaw: 0,
      wide: 2.1,
      near: 4200,
      far: 480,
      wheels: {
        hub: { c: hex('#7d4a45'), r: 0.6 },
        spoke: 1,
        along: 1,
        at: [-0.3, 0.3].flatMap((x) => [
          [x, -0.483, 0.335, 0.02, 0.36],
          [x, 0.245, 0.34, 0.02, 0.36],
        ]),
      },
      clip: (x, y, z) => Math.abs(x) < 330 && Math.abs(z) < 480 && y > 0 && (y > 290 || Math.abs(z) < 300),
      dropMat: /vendor|environ/,
      look: (t) =>
        t.mat === 'plate'
          ? t.col()[3] < 0.3
            ? null
            : { l: 'stall2/0', r: 0.45 }
          : { l: 'stall', r: 0.7, ...(/banner/.test(t.name) ? { g: 3, e: 0.35 } : {}) },
      add(g, sh) {
        let y = 0;
        for (let i = 0; i < g.P.length; i += 3)
          if (Math.abs(g.P[i]) > 0.7 && Math.abs(g.P[i + 2]) > 0.8) y = Math.max(y, g.P[i + 1]);
        sh.ball(g, [0.1, y - 0.3, 0.1], [0.045, 0.058, 0.045], { c: [1, 0.5, 0.15], g: 3, e: 1.8 }, 8, 5);
        sh.box(g, [0.1, y - 0.14, 0.1], [0.005, 0.12, 0.005], BLACK);
      },
    },
    busstop: {
      src: 'busstop',
      yaw: 90,
      wide: 3.5,
      near: 1700,
      far: 300,
      dropMat: /floor|trash/,
      look: (t) =>
        t.mat === 'screen'
          ? {
              l: 'signs',
              g: 3,
              e: 0.9,
              uv: (x, y, z, u, v) => [
                (A.ad[0] + 2 + ((u * 2) % 1 || 0) * 124) / 512,
                (A.ad[1] + 2 + (1 - v) * 196) / 512,
              ],
            }
          : t.mat === 'glass'
            ? { c: hex('#33464a'), r: 0.08 }
            : { c: hex('#8b9094'), r: 0.4, m: 0.6 },
    },
    postbox: { src: 'postbox', yaw: 90, tall: 1.6, near: 1600, far: 200, look: () => ({ l: 'postbox', r: 0.45 }) },
    dpbox: { src: 'dpbox', tall: 1.4, near: 1200, far: 100, yaw: 90, look: () => ({ l: 'street/0', r: 0.6 }) },
    bench: {
      src: 'bench',
      yaw: 90,
      wide: 1.8,
      near: 1300,
      far: 160,
      look: (t) =>
        t.mat === 'Woods'
          ? { l: 'tyres/3', r: 0.6 }
          : t.mat === 'Metal'
            ? gray(0.05, 0.5, 0.5)
            : { c: hex('#6b4230'), r: 0.7 },
    },
    // Twin bins of 60 litres on a steel frame, green for wet and blue for dry waste. They face the road (+x)
    bin: {
      near: 900,
      far: 110,
      open: true,
      add(g, sh) {
        const steel = { c: hex('#7d8488'), r: 0.4, m: 0.7 },
          // a rectangle with cut corners at a height
          ring = (y, z, a, b, r) =>
            [
              [a, b - r], [a - r, b], [r - a, b], [-a, b - r], [-a, r - b], [r - a, -b], [a - r, -b], [a, r - b],
            ].map(([x, s]) => [x, y, z - s]); // prettier-ignore
        for (const [z, body, lid, sign] of [
          [0.27, '#1d7034', '#124a22', A.wet],
          [-0.27, '#1c4c94', '#123264', A.dry],
        ]) {
          const B = { c: hex(body), r: 0.42 },
            L = { c: hex(lid), r: 0.38 },
            low = [0.3, 0.15, 0.175],
            high = [0.94, 0.19, 0.215];
          sh.loft(g, [ring(low[0], z, low[1], low[2], 0.04), ring(high[0], z, high[1], high[2], 0.05)], B);
          sh.loft(g, [ring(0.93, z, 0.205, 0.23, 0.05), ring(0.97, z, 0.205, 0.23, 0.05), ring(1.15, z, 0.15, 0.2, 0.05), ring(1.2, z, 0.08, 0.15, 0.04)], L); // prettier-ignore
          // the flap, a little darker, leaning with the lid
          const f = (y, s) => [0.209 - (0.055 * (y - 0.97)) / 0.18, y, z + s];
          sh.quad(g, f(0.985, 0.15), f(0.985, -0.15), f(1.125, -0.13), f(1.125, 0.13), { c: hex('#0b0c0c'), r: 0.5 });
          const [x, y, w, h] = sign,
            at = (Y, s) => [low[1] + ((high[1] - low[1]) * (Y - low[0])) / (high[0] - low[0]) + 0.004, Y, z + s];
          sh.quad(g, at(0.46, 0.13), at(0.46, -0.13), at(0.745, -0.13), at(0.745, 0.13), { l: 'signs', r: 0.5 }, [
            [x / 512, (y + h) / 512],
            [(x + w) / 512, (y + h) / 512],
            [(x + w) / 512, y / 512],
            [x / 512, y / 512],
          ]);
        }
        for (const z of [-0.555, 0.555]) {
          sh.box(g, [0, 0.83, z], [0.02, 0.83, 0.02], steel);
          sh.box(g, [0, 0.01, z], [0.14, 0.01, 0.045], steel);
        }
        sh.box(g, [0, 0.27, 0], [0.12, 0.012, 0.54], steel);
        sh.box(g, [0, 1.48, 0], [0.012, 0.17, 0.54], steel);
        sh.sign(g, '+x', [0.014, 1.48, 0], 0.52, 0.156, A.bin1);
        sh.sign(g, '-x', [-0.014, 1.48, 0], 0.52, 0.156, A.bin2);
      },
    },
    dog: {
      src: 'dog',
      yaw: 180,
      len: 0.95,
      near: 1900,
      far: 260,
      look(t) {
        const h = t.y / 0.64,
          n = Math.sin(t.x * 23 + t.z * 31) * 0.5 + Math.sin(t.y * 41 - t.x * 17) * 0.5,
          c =
            t.x > 0.36 && h > 0.72
              ? '#5b3c25'
              : t.f[1] < -0.35 && h > 0.25 && h < 0.75
                ? '#cfb08a'
                : h < 0.14
                  ? '#d3b896'
                  : h < 0.42
                    ? '#b98a5c'
                    : t.f[1] > 0.6
                      ? '#8a5a33'
                      : '#a06d40';
        return { c: hex(c).map((v) => v * (1 + n * 0.12)), r: 0.95 };
      },
    },
    cow: { src: 'cow', yaw: 90, len: 2.2, near: 3000, far: 360, look: () => ({ l: 'cow', r: 0.85 }) },
    palm: {
      src: 'palm',
      tall: 10,
      near: 4200,
      dropMat: /leaf/,
      look: () => ({ l: 'street/2', r: 0.95 }),
      add(g, sh) {
        g = bareTrunk(g, sh);
        return fronds(g, sh, crown(g), 21, 0.04);
      },
      farAdd(near, sh) {
        const wood = near.M[((near.P.reduce((b, y, i) => (i % 3 === 1 && y < near.P[b] ? i : b), 1) / 3) >> 0) << 2],
          trunk = sh.pick(near, (i) => near.M[i * 12] === wood);
        return fronds(sh.simplify(trunk, 70, { err: 0.1, free: true, nw: 0.2, uw: 0.4 }), sh, crown(trunk), 12, 0.06);
      },
    },
    pumpunit: {
      src: 'pump',
      tall: 1.7,
      near: 2300,
      far: 260,
      dropMat: /initialShading/,
      look: (t) => ({ l: 'pump', r: 0.4, ...(t.v > 0.2 && t.v < 0.57 && t.u < 0.52 ? { g: 3, e: 0.5 } : {}) }),
    },
    tank: {
      src: 'tank',
      tall: 1.5,
      near: 900,
      farAdd(g, sh) {
        const o = sh.soup();
        sh.loft(
          o,
          [
            [0, 0.53],
            [0.3, 0.555],
            [0.33, 0.52],
            [0.36, 0.555],
            [0.7, 0.555],
            [0.73, 0.52],
            [0.76, 0.555],
            [1.1, 0.55],
            [1.31, 0.32],
            [1.36, 0.26],
            [1.49, 0.24],
          ].map(([y, r]) =>
            Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * 6.2832) * r, y, Math.sin((i / 12) * 6.2832) * r]),
          ),
          { c: hex('#17181a'), r: 0.5 },
        );
        return o;
      },
      look: () => ({ c: hex('#17181a'), r: 0.5 }),
    },
    ac: {
      near: 200,
      far: 60,
      add(g, sh) {
        const W = { c: hex('#c9cbc6'), r: 0.5 },
          ph = (a, b, c, d) => [
            [a, d],
            [c, d],
            [c, b],
            [a, b],
          ],
          y0 = 0.1,
          y1 = 0.66;
        sh.box(g, [0, (y0 + y1) / 2, 0], [0.145, 0.28, 0.4], W);
        sh.quad(
          g,
          [0.15, y0, 0.4],
          [0.15, y0, -0.4],
          [0.15, y1, -0.4],
          [0.15, y1, 0.4],
          { l: 'street/3', r: 0.5 },
          ph(0.045, 0.285, 0.64, 0.885),
        );
        sh.quad(
          g,
          [0.14, y0, -0.405],
          [-0.14, y0, -0.405],
          [-0.14, y1, -0.405],
          [0.14, y1, -0.405],
          { l: 'street/3', r: 0.5 },
          ph(0.74, 0.285, 0.955, 0.885),
        );
        for (const z of [-0.28, 0.28]) {
          sh.box(g, [0, 0.085, z], [0.2, 0.018, 0.02], gray(0.2, 0.5, 0.6));
          sh.box(g, [-0.19, 0.0, z], [0.012, 0.1, 0.02], gray(0.2, 0.5, 0.6));
        }
        sh.limb(
          g,
          [
            [-0.05, 0.2, -0.41, 0.014],
            [-0.1, 0.12, -0.47, 0.014],
            [-0.18, 0.1, -0.48, 0.014],
          ],
          gray(0.75),
          5,
        );
      },
    },
    dish: { src: 'dish', wide: 0.7, near: 900, far: 130, look: () => ({ l: 'street/1', r: 0.6 }) },
    barrier: {
      src: 'cones',
      keep: /Object_19/,
      wide: 1.6,
      high: 1.15,
      near: 900,
      far: 120,
      look: (t) => ({
        l: 'cones/1',
        r: 0.55,
        ...(t.u > 0.37 && t.u < 0.68 && t.v < 0.72 ? { uv: (x, y, z, u, v) => [(u - 0.37) * 1.2, v] } : {}),
      }),
    },
    cone: { src: 'cones', keep: /Object_3$/, tall: 0.7, near: 260, far: 60, look: () => ({ l: 'cones/0', r: 0.6 }) },
    chairs: {
      src: 'chair',
      tall: 0.88,
      near: 2400,
      far: 420,
      look: () => ({ c: [0.85, 0.85, 0.85], p: 0.5, r: 0.45 }),
      add(g, sh) {
        const one = sh.simplify(sh.cull(g, 3), 480, { err: 0.03 }),
          o = sh.soup(),
          W = { c: hex('#d9d6cc'), r: 0.45 };
        [
          [0.72, 0.03, 180],
          [-0.7, 0.12, 8],
          [0.06, 0.74, 95],
          [-0.1, -0.76, -84],
        ].forEach(([x, z, t]) => {
          const c = sh.move(one, [x, 0, z], t);
          for (const k in o) for (const v of c[k]) o[k].push(v);
        });
        const ring = (y, r) =>
          Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * 6.2832) * r, y, Math.sin((i / 14) * 6.2832) * r]);
        sh.loft(o, [ring(0.7, 0.42), ring(0.735, 0.44), ring(0.745, 0.43)], W);
        for (let i = 0; i < 4; i++) {
          const a = i * 1.5708 + 0.785;
          sh.limb(
            o,
            [
              [Math.cos(a) * 0.2, 0.7, Math.sin(a) * 0.2, 0.028],
              [Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33, 0.02],
            ],
            W,
            5,
            0,
          );
        }
        return o;
      },
    },
  };
  Object.assign(KINDS, {
    person0: {
      ...PEOPLE,
      rig: 'rig_CharRoot002',
      tall: 1.72,
      pose: [
        [/L_Thigh/, -25],
        [/R_Thigh/, 17],
        [/L_Calf/, 7],
        [/R_Calf/, 24],
        [/L_UpperArm/, 17],
        [/R_UpperArm/, -17],
        [/L_Forearm/, -14],
        [/R_Forearm/, -22],
      ],
      look: person({ legs: { c: hex('#23262e'), r: 0.9 }, sleeve: /UpperArm|Forearm/, hem: 0.9 }),
      cuts: [0.9],
    },
    person1: {
      ...PEOPLE,
      rig: 'rig_CharRoot',
      tall: 1.6,
      cuts: [0.6],
      look: person({
        hem: 0.6,
        legs: { c: hex('#d8cfbd'), r: 0.9 },
        skin: '#96674a',
        shoe: { c: hex('#5a3a22'), r: 0.6 },
      }),
      add(g, sh) {
        const h = 1.6,
          [x, z] = skirt(g, sh, h, 0.62, 0.31, [0.115, 0.15], [0.175, 0.21], CLOTH),
          S = { c: hex('#c9a24a'), r: 0.9 };
        const side = (q) => [
          [
            [x - 0.135, h * 0.56, z + 0.1 * q],
            [0, 0, 0.055 * q],
          ],
          [
            [x - 0.13, h * 0.7, z + 0.1 * q],
            [0, 0, 0.055 * q],
          ],
          [
            [x - 0.1, h * 0.79, z + 0.095 * q],
            [0, 0.01, 0.05 * q],
          ],
          [
            [x - 0.01, h * 0.835, z + 0.092 * q],
            [0, 0.012, 0.045 * q],
          ],
          [
            [x + 0.08, h * 0.8, z + 0.08 * q],
            [0.01, 0.03, 0.03 * q],
          ],
          [
            [x + 0.125, h * 0.765, z + 0.045 * q],
            [0, 0.045, 0.01 * q],
          ],
        ];
        sh.ribbon(
          g,
          [
            ...side(1),
            [
              [x + 0.135, h * 0.755, z],
              [0, 0.048, 0],
            ],
            ...side(-1).reverse(),
          ],
          S,
        );
      },
    },
    person2: {
      ...PEOPLE,
      rig: 'rig_CharRoot004',
      tall: 1.74,
      look: person({ legs: { c: hex('#c9c3b4'), r: 0.9 }, sleeve: /UpperArm|Forearm/, skin: '#7c5138' }),
    },
    person3: {
      ...PEOPLE,
      rig: 'rig_CharRoot001',
      tall: 1.58,
      near: 1900,
      cuts: [0.98],
      look: person({
        hem: 0.5,
        top: { c: hex('#7d2230'), r: 0.85 },
        legs: CLOTH,
        skin: '#8a5c42',
        shoe: { c: hex('#3a2416'), r: 0.6 },
        drape: (t) => (t.y < 0.98 || t.z < 0.16 - (t.y - 0.98) * 0.75 ? CLOTH : null),
      }),
      add(g, sh) {
        const h = 1.58,
          [x, z] = skirt(g, sh, h, 0.64, 0.025, [0.115, 0.145], [0.18, 0.21], (i, k) => (i === 4 ? GOLD : CLOTH), 0.07);
        sh.ribbon(
          g,
          [
            [
              [x + 0.125, h * 0.64, z + 0.06],
              [0, 0.05, 0.03],
            ],
            [
              [x + 0.15, h * 0.74, z - 0.02],
              [0, 0.05, 0.045],
            ],
            [
              [x + 0.07, h * 0.82, z - 0.09],
              [0, 0.02, 0.06],
            ],
            [
              [x - 0.03, h * 0.835, z - 0.11],
              [0, 0, 0.065],
            ],
            [
              [x - 0.13, h * 0.74, z - 0.1],
              [0, 0, 0.09],
            ],
            [
              [x - 0.165, h * 0.5, z - 0.09],
              [0, 0, 0.11],
            ],
            [
              [x - 0.18, h * 0.32, z - 0.09],
              [0, 0, 0.115],
            ],
          ],
          CLOTH,
        );
      },
    },
    person4: {
      ...PEOPLE,
      rig: 'rig_CharRoot003',
      tall: 1.7,
      look: person({ legs: { c: hex('#3b4252'), r: 0.9 }, skin: '#7a4f36', hem: 0.88 }),
      cuts: [0.88],
    },
    person5: {
      ...PEOPLE,
      rig: 'rig_CharRoot005',
      tall: 1.55,
      cuts: [0.95],
      look: person({
        hem: 0.5,
        legs: CLOTH,
        hair: '#77736e',
        skin: '#8f6248',
        top: { c: hex('#cfc6b4'), r: 0.9 },
        drape: (t) => (t.y < 0.95 || t.z < 0.14 - (t.y - 0.95) * 0.75 ? CLOTH : null),
      }),
      add(g, sh) {
        skirt(g, sh, 1.55, 0.63, 0.025, [0.125, 0.155], [0.18, 0.215], (i) => (i === 4 ? GOLD : CLOTH), 0.07);
      },
    },
  });
  const ridden = (k, o) => ({
    ...KINDS[k],
    near: KINDS[k].near + 900,
    far: KINDS[k].far + 260,
    add: (g, sh) => {
      if (o.stand)
        g = sh.pick(g, (i) => {
          const x = (g.P[i * 9] + g.P[i * 9 + 3] + g.P[i * 9 + 6]) / 3,
            y = Math.min(g.P[i * 9 + 1], g.P[i * 9 + 4], g.P[i * 9 + 7]);
          return x < -0.32 || x > 0.36 || y > 0.2;
        });
      KINDS[k].add(g, sh);
      return sh.rider(g, { skin: hex('#85573c'), hair: hex('#14100e'), trousers: hex('#262a33'), ...o });
    },
  });
  Object.assign(KINDS, {
    scooter_r: ridden('scooter', {
      stand: 1,
      hip: [-0.22, 0.86],
      grip: [0.36, 1.02, 0.29],
      foot: [0.2, 0.33, 0.13],
      lean: 0.06,
      helmet: { c: hex('#1a1b1d') },
      knee: [0.7, 0.6, 0.35],
    }),
    pulsar_r: ridden('pulsar', {
      hip: [-0.2, 0.86],
      grip: [0.36, 1.0, 0.3],
      foot: [-0.12, 0.36, 0.17],
      lean: 0.32,
      helmet: { c: hex('#7a1b16'), full: true },
      trousers: hex('#1f2a44'),
      sleeve: 1.1,
    }),
    classic_r: ridden('classic', {
      hip: [-0.25, 0.84],
      grip: [0.3, 1.0, 0.32],
      foot: [0.02, 0.36, 0.2],
      lean: 0.1,
      trousers: hex('#5a4a36'),
    }),
  });
  return { KINDS, SOURCES, LAYERS, FONTS };
}
