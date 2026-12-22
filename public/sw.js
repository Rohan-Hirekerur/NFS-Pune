// Keeps the whole game on the device, so it runs with no network and no computer.
// Files are stored by content hash: an interrupted download carries on where it stopped, an update fetches only what changed,
// and the old version stays whole until the new one is complete. tools/precache.mjs fills in VERSION when the game is built.
const VERSION = 'dev', FILES = 'pune-files', LISTS = 'pune-lists', SCOPE = self.registration.scope, BASE = new URL(SCOPE).pathname;
const fileKey = (hash) => `${SCOPE}__offline/file/${hash}`, listKey = (v) => `${SCOPE}__offline/list/${v}`, address = (name) => SCOPE + name.split('/').map(encodeURIComponent).join('/');
const sha = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b), 0, 16), (v) => v.toString(16).padStart(2, '0')).join('');
let last = null, listed = null, offered = false;
const tell = async (m) => { last = { t: 'offline', version: VERSION, ...m }; for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(last); };

// The hash check means a file from another version can never slip in, even while a web host is halfway through publishing one.
async function download([name, , hash]) {
  let status = 0; for (const [url, cache] of [[address(name), 'no-cache'], [`${address(name)}?v=${hash}`, 'no-store']]) { const r = await fetch(url, { cache }); status = r.status; if (!r.ok) continue; const body = await r.arrayBuffer(); if ((await sha(body)) === hash) return new Response(body, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream', 'content-length': String(body.byteLength) } }); }
  throw new Error(status === 200 ? `${name} is from another version` : `${name} could not be fetched (${status})`);
}
async function save() {
  const r = await fetch(`${SCOPE}precache.json?v=${VERSION}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`The file list could not be fetched (${r.status})`);
  const list = await r.json(); if (list.version !== VERSION) throw new Error('The file list is from another version');
  const store = await caches.open(FILES), want = new Map(list.files.map((f) => [f[2], f])), missing = async () => { const have = new Set((await store.keys()).map((k) => k.url.split('/').pop())); return [...want.values()].filter((f) => !have.has(f[2])); };
  const size = [...want.values()].reduce((n, f) => n + f[1], 0), queue = await missing(), n = { state: 'saving', done: want.size - queue.length, total: want.size, bytes: size - queue.reduce((s, f) => s + f[1], 0), size, fetched: 0 }; await tell(n);
  const ends = await Promise.allSettled(Array.from({ length: 4 }, async () => { for (let f; (f = queue.shift()); ) { await store.put(fileKey(f[2]), await download(f)); n.done++; n.fetched++; n.bytes += f[1]; await tell(n); } })), bad = ends.find((e) => e.status === 'rejected'); if (bad) throw bad.reason;
  if ((await missing()).length) throw new Error('Some files were removed while saving'); await (await caches.open(LISTS)).put(listKey(VERSION), Response.json(list)); // written last: a list only exists for a complete version
}
async function clean() {
  const lists = await caches.open(LISTS); for (const k of await lists.keys()) if (k.url !== listKey(VERSION)) await lists.delete(k);
  if (self.registration.installing) return; // a newer version is being stored right now; the next clean-up takes the leftovers
  const keep = new Set([...(await names()).values()].map((f) => fileKey(f[2]))); if (!keep.size) return; const store = await caches.open(FILES); for (const k of await store.keys()) if (!keep.has(k.url)) await store.delete(k);
}
const names = async () => listed ?? (await caches.open(LISTS).then((c) => c.match(listKey(VERSION))).then((r) => r?.json()).then((l) => (l ? (listed = new Map(l.files.map((f) => [f[0], f]))) : new Map())));
async function status() { const sizes = new Map([...(await names()).values()].map((f) => [f[2], f[1]])), size = [...sizes.values()].reduce((a, b) => a + b, 0); return sizes.size ? { t: 'offline', version: VERSION, state: 'stored', done: sizes.size, total: sizes.size, bytes: size, size, fetched: last?.fetched ?? 0 } : last; }

if (VERSION === 'dev') { self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister())); } // the development copy only removes itself
else {
  self.addEventListener('install', (e) => e.waitUntil(save().catch(async (err) => { await tell({ ...last, state: 'error', why: err.name === 'QuotaExceededError' ? 'space' : 'network', message: String(err.message ?? err) }); throw err; })));
  self.addEventListener('activate', (e) => e.waitUntil(clean().then(() => self.clients.claim())));
  self.addEventListener('message', (e) => { if (e.data?.t === 'skip') e.waitUntil(self.skipWaiting()); else if (e.data?.t === 'status') e.waitUntil(status().then((m) => m && (e.ports[0] ?? e.source)?.postMessage(m))); });
  self.addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method === 'GET' && u.href.startsWith(SCOPE)) e.respondWith(serve(e.request, u)); }); // anything that is not a GET, such as a timing report, goes straight out
}

async function serve(q, u) {
  const nav = q.mode === 'navigate'; if (nav && !offered && self.registration.waiting && (await self.clients.matchAll({ type: 'window' })).length <= (q.isReloadNavigation ? 1 : 0)) { offered = true; return new Response(SWITCH, { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
  let name; try { name = decodeURIComponent(u.pathname.slice(BASE.length)); } catch { name = ''; }
  const map = await names(), f = map.get(name) ?? (nav ? map.get('index.html') : null); if (!f) return fetch(q); // addresses carry options such as ?gfx=light, so only the path counts
  const store = await caches.open(FILES); let hit = await store.match(fileKey(f[2])); if (!hit) { hit = await download(f).catch(() => null); if (!hit) return fetch(q); await store.put(fileKey(f[2]), hit.clone()).catch(() => {}); }
  return q.headers.has('range') ? part(hit, q.headers.get('range')) : hit;
}
// Audio and video ask for pieces of a file, which stored files do not answer by themselves.
async function part(r, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim()); if (!m || (!m[1] && !m[2])) return r; const b = await r.blob(), n = b.size, a = m[1] ? +m[1] : Math.max(0, n - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1, type = r.headers.get('content-type');
  if (a >= n || a > z) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${n}` } });
  return new Response(b.slice(a, z + 1, type), { status: 206, headers: { 'content-type': type, 'content-length': String(z - a + 1), 'content-range': `bytes ${a}-${z}/${n}`, 'accept-ranges': 'bytes' } });
}
// Shown for an instant when the game is opened and a newer version is already stored: lets that one take over, then loads it.
const SWITCH = `<!doctype html><meta name="theme-color" content="#05060a"><title>Pune Underground</title><style>html{background:#05060a}</style><script>const go=()=>location.reload(),s=navigator.serviceWorker;s.addEventListener('controllerchange',go,{once:true});setTimeout(go,4000);s.getRegistration().then((r)=>r&&r.waiting?r.waiting.postMessage({t:'skip'}):go())</script>`;
