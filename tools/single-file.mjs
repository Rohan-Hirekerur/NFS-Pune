// Packs the built game into one HTML file that runs from the Downloads folder: copy it to a tablet, phone or laptop and open it in Chrome. No server, no network.
// Usage: npm run file            builds, then writes release/Pune-Underground.html. `npm run release` publishes it on GitHub
//        node tools/single-file.mjs [output.html]      packs the build that is already in dist/
import fs from 'node:fs';
import path from 'node:path';
const dist = path.join(import.meta.dirname, '../dist'),
  out = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../release/Pune-Underground.html')),
  read = (n) => fs.readFileSync(path.join(dist, n));
if (!fs.existsSync(path.join(dist, 'precache.json'))) {
  console.error('There is no finished build. Run: npm run build');
  process.exit(1);
}
const list = JSON.parse(read('precache.json')),
  names = list.files.map((f) => f[0]),
  html = read('index.html').toString(),
  main = /src="\/(assets\/index-[^"]+\.js)"/.exec(html)[1],
  css = /href="\/(assets\/index-[^"]+\.css)"/.exec(html)[1];
const SKIP = (n) =>
    n === 'index.html' ||
    n === main ||
    n === css ||
    n.startsWith('icons/') ||
    n.endsWith('.webmanifest') ||
    n === 'map/jm.json',
  pack = names.filter((n) => !SKIP(n)); // the last one is only for tests
const TYPE = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
};
const code = read(main).toString(),
  style = read(css).toString();
if (/<\/script/i.test(code) || /<\/style/i.test(style)) {
  console.error('The build contains a closing tag, which would cut the file short.');
  process.exit(1);
}

// Runs before the game: hands it the packed files whenever it asks for one by its usual address
function shim() {
  globalThis.PUNE_FILE = true;
  const files = new Map(),
    wait = new Map(),
    sleep = () => new Promise((r) => setTimeout(r, 15)),
    real = globalThis.fetch.bind(globalThis);
  const key = (u) => {
    u = String(u?.url ?? u);
    if (/^(blob|data):/.test(u)) return null;
    for (const k of KEYS) if (u.endsWith(`/${k}`)) return k;
    return null;
  };
  // each file is a block of text further down this page, so it may still be arriving
  const blob = (k) => {
    if (!wait.has(k))
      wait.set(
        k,
        (async () => {
          let e;
          while (!(e = document.getElementById(`f:${k}`)) || (!e.nextSibling && document.readyState === 'loading')) {
            if (!e && document.readyState !== 'loading') throw new Error(`${k} is missing from this file`);
            await sleep();
          }
          const b = await (await real(`data:${e.dataset.t};base64,${e.textContent}`)).blob();
          e.remove();
          files.set(k, URL.createObjectURL(b));
          return b;
        })(),
      );
    return wait.get(k);
  };
  globalThis.fetch = async (u, o) => {
    const k = key(u);
    if (!k) return real(u, o);
    const b = await blob(k);
    return new Response(b, { status: 200, headers: { 'content-type': b.type, 'content-length': String(b.size) } });
  };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(u) {
      const k = key(u);
      if (!k) return src.set.call(this, u);
      blob(k).then(
        () => src.set.call(this, files.get(k)),
        () => this.dispatchEvent(new Event('error')),
      );
    },
  });
  const W = globalThis.Worker;
  globalThis.Worker = class {
    constructor(u) {
      /* a page opened from storage may not start module workers, and the built worker needs no imports */ this.q = [];
      const k = key(u);
      blob(k)
        .then(() => {
          if (this.ended) return;
          const w = (this.w = new W(files.get(k)));
          w.onmessage = (e) => this.onmessage?.(e);
          w.onmessageerror = (e) => this.onmessageerror?.(e);
          w.onerror = (e) => this.onerror?.(e);
          for (const m of this.q.splice(0)) w.postMessage(...m);
        })
        .catch((e) => this.onerror?.(e));
    }
    postMessage(...m) {
      this.w ? this.w.postMessage(...m) : this.q.push(m);
    }
    terminate() {
      this.ended = true;
      this.w?.terminate();
    }
  };
}
fs.mkdirSync(path.dirname(out), { recursive: true });
const fd = fs.openSync(out, 'w'),
  put = (s) => fs.writeSync(fd, s);
put(
  html
    .replace(/\s*<script type="module"[^>]*><\/script>/, '')
    .replace(/\s*<link rel="(stylesheet|manifest|icon|apple-touch-icon)"[^>]*>/g, '')
    .replace(
      '</head>',
      () =>
        `<link rel="icon" href="data:image/svg+xml;base64,${read('icons/icon.svg').toString('base64')}"><style>${style}</style></head>`,
    )
    .replace('</body></html>', '')
    .trimEnd(),
);
put(`\n<script>const KEYS = ${JSON.stringify(pack)};(${shim})();</script>\n`);
for (const n of pack)
  put(
    `<script type="text/plain" id="f:${n}" data-t="${TYPE[path.extname(n)] ?? 'application/octet-stream'}">${read(n).toString('base64')}</script>\n`,
  );
put(`<script type="module">${code}</script>\n<script>startWatch.whole = true;</script>\n</body></html>\n`);
fs.closeSync(fd);
console.log(
  `${out}: ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${pack.length} files inside, version ${list.version}`,
);
