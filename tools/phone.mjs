// Serves the built game to phones on the same Wi-Fi. Browsers only allow WebGPU on secure pages, so this makes its own certificate.
// Shares nothing but the dist folder. Frame timings the phone sends back are added to data/phone-reports.jsonl.
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  dist = path.join(root, 'dist'),
  PORT = 5200,
  crt = path.join(root, '.cert'),
  log = path.join(root, 'data/phone-reports.jsonl');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('Nothing built yet. Run: npm run phone');
  process.exit(1);
}
const ip =
  process.env.HOST_IP ??
  Object.entries(os.networkInterfaces())
    .filter(([n]) => /^(en|eth|wl)/.test(n))
    .flatMap(([, a]) => a)
    .find((a) => a.family === 'IPv4' && !a.internal)?.address;
if (!ip) {
  console.error('This computer is not on a network. Join the same Wi-Fi as the phone and try again.');
  process.exit(1);
}
const key = path.join(crt, `${ip}.key`),
  pem = path.join(crt, `${ip}.crt`),
  fresh = fs.existsSync(pem) && Date.now() - fs.statSync(pem).mtimeMs < 300 * 864e5;
if (!fresh) {
  fs.mkdirSync(crt, { recursive: true, mode: 0o700 });
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '365',
      '-subj',
      '/CN=Pune Underground',
      '-addext',
      `subjectAltName=IP:${ip}`,
      '-keyout',
      key,
      '-out',
      pem,
    ],
    { stdio: 'pipe' },
  );
  fs.chmodSync(key, 0o600);
}
const TYPE = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.glb': 'model/gltf-binary',
    '.hdr': 'application/octet-stream',
    '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.wasm': 'application/wasm',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
  },
  files = new Map();
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else if (e.isFile() && !e.name.startsWith('.')) {
      const ext = path.extname(f),
        raw = fs.readFileSync(f),
        zip = /js|css|json|glb|hdr|html/.test(ext);
      files.set('/' + path.relative(dist, f).split(path.sep).join('/'), {
        type: TYPE[ext] ?? 'application/octet-stream',
        raw,
        gz: zip ? zlib.gzipSync(raw) : null,
        keep: /assets\//.test(f),
      });
    }
  }
};
walk(dist);
https
  .createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(pem) }, (q, r) => {
    const u = new URL(q.url, 'https://x');
    if (q.method === 'POST' && u.pathname === '/report') {
      let b = '';
      q.on('data', (d) => {
        b += d;
        if (b.length > 4000) q.destroy();
      });
      q.on('end', () => {
        try {
          const o = JSON.parse(b);
          fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n');
          console.log(
            `${o.fps} fps, 95% of frames under ${o.p95} ms, ${o.api} ${o.gpu}, ${o.pixels?.join('x')} at ${o.scale}`,
          );
        } catch {
          /* ignore anything that is not a report */
        }
        r.writeHead(204).end();
      });
      return;
    }
    if (u.pathname === '/' && !u.searchParams.has('report')) return r.writeHead(302, { location: '/?report' }).end();
    const f = files.get(u.pathname === '/' ? '/index.html' : u.pathname);
    if (!f || (q.method !== 'GET' && q.method !== 'HEAD')) return r.writeHead(404).end('Not found');
    const gz = f.gz && /gzip/.test(q.headers['accept-encoding'] ?? ''),
      body = gz ? f.gz : f.raw;
    r.writeHead(200, {
      'content-type': f.type,
      'content-length': body.length,
      vary: 'accept-encoding',
      'cache-control': f.keep ? 'max-age=31536000, immutable' : 'no-cache',
      ...(gz ? { 'content-encoding': 'gzip' } : {}),
    });
    r.end(q.method === 'HEAD' ? undefined : body);
  })
  .listen(PORT, ip, () =>
    console.log(
      `\nOn your phone, on the same Wi-Fi, open:\n\n  https://${ip}:${PORT}\n\nChrome warns that the certificate is not known, because this computer made it. Tap Advanced, then Proceed.\nPress Ctrl+C to stop sharing.\n`,
    ),
  )
  .on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is this already running?` : e.message);
    process.exit(1);
  });
