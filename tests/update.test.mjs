// Telling the player about a newer version: the numbers of the releases, when GitHub is asked, and what is offered. Every answer here is made up, and nothing is ever sent.
import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { Update, parts, newer, label, notes, release, LATEST, DOWNLOADS, FRESH } from '../src/game/update.js';
import { Choices } from '../src/game/choices.js';

globalThis.fetch = () => assert.fail('a test must not ask GitHub');
const answer = (tag, more = {}) => ({
  tag_name: tag,
  body: 'Rain drops on the car.\n\nDownload Pune-Underground.html, then open it in Chrome. It needs no internet.\n\n',
  assets: [
    {
      name: 'Pune-Underground.html',
      size: 124265912,
      browser_download_url: `${DOWNLOADS}${tag}/Pune-Underground.html`,
    },
  ],
  ...more,
});
// an Update with a clock, a store and a GitHub of its own
function game(own = 'v2026.12.25-5', latest = 'v2026.12.26', more = {}) {
  const t = { ms: 1000, asked: [], store: {}, on: true, latest: answer(latest), status: 200 };
  t.update = new Update({
    build: { tag: own, day: '26 Dec 2026', commit: 'abc1234' },
    on: () => t.on,
    now: () => t.ms,
    read: (k) => t.store[k],
    write: (k, v) => (t.store[k] = v),
    get: async (url, o) => {
      t.asked.push([url, o]);
      return { ok: t.status === 200, status: t.status, json: async () => t.latest };
    },
    ...more,
  });
  return t;
}

test('versions are compared by day and counter, as numbers', () => {
  assert.deepEqual(parts('v2026.12.24-10'), [2026, 12, 24, 10]);
  assert.deepEqual(parts('2026.12.25'), [2026, 12, 25, 1]);
  assert.ok(newer('v2026.12.24-10', 'v2026.12.24-9'));
  assert.ok(!newer('v2026.12.24-9', 'v2026.12.24-10'));
  assert.ok(newer('v2026.12.25', 'v2026.12.24-12'));
  assert.ok(newer('v2026.12.25-2', 'v2026.12.25') && !newer('v2026.12.25', 'v2026.12.25-1'));
  assert.ok(newer('v2027.1.1', 'v2026.12.31-4') && newer('v2026.10.1', 'v2026.9.30'));
  // the ending of the tag does not say which is newer: a trial that turned out good keeps it
  assert.ok(newer('v2026.12.24-5-experimental', 'v2026.12.24-4'));
  assert.ok(!newer('v2026.12.24-5', 'v2026.12.24-5-experimental'));
  for (const t of ['', undefined, 'main', 'v1.0', 'v2026.12.25-5-beta']) {
    assert.equal(parts(t), null);
    assert.ok(!newer(t, 'v2026.12.25') && !newer('v2026.12.25', t));
  }
});

test('a copy says which it is', () => {
  assert.equal(label({ tag: 'v2026.12.25-5' }), 'Version 2026.12.25-5');
  assert.equal(label({ tag: 'v2026.12.26-experimental' }), 'Version 2026.12.26 (experimental)');
  assert.equal(label({ tag: 'main', day: '26 Dec 2026', commit: 'abc1234' }), 'Built 26 Dec 2026 (abc1234)');
  assert.equal(label(), 'Not a release'); // no build at all, as here
});

test('the notes of a release become a few words of plain text', () => {
  assert.equal(notes(answer('v2026.12.26').body), 'Rain drops on the car.');
  assert.equal(
    notes(
      '## New\n- <b>Rain</b> on the [car](https://x.test)\n<img src=x onerror="alert(1)">\n<script>alert(2)</script><!-- note -->\n**and** `snow`',
    ),
    'New Rain on the car and snow',
  );
  assert.equal(notes('a <img onerror=x> b <script>never closed'), 'a b');
  // whatever is left over is shown as words: the card never builds HTML from an answer
  assert.doesNotMatch(
    fs.readFileSync(new URL('../src/game/prompt.js', import.meta.url), 'utf8'),
    /innerHTML|insertAdjacent/,
  );
  assert.equal(notes('Speed < 100 and > 50.'), 'Speed < 100 and > 50.');
  assert.equal(notes(null), '');
  const long = notes(`${'A new street. '.repeat(30)}`);
  assert.ok(long.length <= 172 && long.endsWith('street. …'), long);
  const one = notes(`Take a seat: ${'hands, dials and mirrors, '.repeat(20)}`);
  assert.ok(one.length <= 172 && /[a-z] …$/.test(one), one);
});

test('only a finished stable release with its file from this repository is offered', () => {
  const good = release(answer('v2026.12.26'));
  assert.deepEqual([good.number, good.mb, good.news], ['2026.12.26', 124, 'Rain drops on the car.']);
  assert.equal(release(answer('v2026.12.24-5-experimental')).number, '2026.12.24-5');
  for (const a of [
    null,
    {},
    answer('nightly'),
    answer('v2026.12.26', { prerelease: true }),
    answer('v2026.12.26', { draft: true }),
    answer('v2026.12.26', { assets: [] }),
    answer('v2026.12.26', {
      assets: [{ name: 'Pune-Underground.html', size: 1, browser_download_url: 'https://example.test/x.html' }],
    }),
  ])
    assert.equal(release(a), null);
});

test('asked in the main menu, and an answer counts for ten minutes', async () => {
  const t = game();
  assert.equal(t.update.offer, null);
  await t.update.at('home');
  assert.equal(t.asked.length, 1);
  assert.equal(t.asked[0][0], LATEST);
  assert.equal(t.asked[0][1].referrerPolicy, 'no-referrer');
  assert.equal(t.update.offer.number, '2026.12.26');
  await t.update.at('settings');
  t.ms += FRESH - 1;
  await t.update.at('home');
  assert.equal(t.asked.length, 1);
  assert.equal(t.update.offer.number, '2026.12.26'); // and it stays until it is dealt with
  t.latest = answer('v2026.12.27');
  t.ms += 1;
  await t.update.at('home');
  assert.equal(t.asked.length, 2);
  assert.equal(t.update.offer.number, '2026.12.27');
});

test('never while driving or paused, and nothing is asked there', async () => {
  const t = game();
  for (const s of ['title', 'drive', 'pause', 'garage', 'settings', 'map', 'bye']) {
    await t.update.at(s);
    assert.equal(t.update.offer, null, s);
  }
  assert.equal(t.asked.length, 0);
  await t.update.at('home');
  for (const s of ['drive', 'pause', 'map']) {
    await t.update.at(s);
    assert.equal(t.update.offer, null, s);
  }
  assert.equal(t.update.take(), undefined);
});

test('no connection, an error, a limit reached or a slow answer: nothing is said', async () => {
  let asked = 0;
  const lost = game(undefined, undefined, {
    get: async () => {
      asked++;
      throw new TypeError('Failed to fetch');
    },
  });
  await lost.update.at('home');
  await lost.update.at('home');
  assert.equal(lost.update.offer, null);
  assert.equal(asked, 2); // nothing was answered, so the next visit tries again
  const slow = game(undefined, undefined, {
    wait: 5,
    get: (url, { signal }) => new Promise((ok, no) => signal.addEventListener('abort', () => no(signal.reason))),
  });
  await slow.update.at('home');
  assert.equal(slow.update.offer, null);
  assert.equal(slow.update.asking, false);
  for (const status of [403, 404, 500]) {
    const t = game();
    t.status = status;
    await t.update.at('home');
    await t.update.at('home');
    assert.equal(t.update.offer, null);
    assert.equal(t.asked.length, 1, `${status} is an answer: not asked again for ten minutes`);
  }
  const broken = game(undefined, undefined, {
    get: async () => ({ ok: true, json: async () => JSON.parse('<html>') }),
  });
  await broken.update.at('home');
  assert.equal(broken.update.offer, null);
  // what was known stays when a later question fails
  const t = game();
  await t.update.at('home');
  t.status = 403;
  t.ms += FRESH;
  await t.update.at('home');
  assert.equal(t.update.offer.number, '2026.12.26');
});

test('nothing for who has the newest, or a newer experimental one', async () => {
  for (const [own, latest] of [
    ['v2026.12.26', 'v2026.12.26'],
    ['v2026.12.26-2-experimental', 'v2026.12.26'],
    ['v2026.12.24-10', 'v2026.12.24-9'],
    ['v2026.12.24-5-experimental', 'v2026.12.24-5-experimental'],
  ]) {
    const t = game(own, latest);
    await t.update.at('home');
    assert.equal(t.update.offer, null, `${own} and ${latest}`);
  }
  const t = game('v2026.12.25-6-experimental', 'v2026.12.26');
  await t.update.at('home');
  assert.ok(t.update.offer); // an older trial is told of the newer stable one
});

test('a build without a number never asks', async () => {
  for (const own of ['', 'main', 'feature/x']) {
    const t = game(own);
    await t.update.at('home');
    assert.equal(t.asked.length, 0);
    assert.equal(t.update.offer, null);
  }
});

test('later lasts until the game is opened again, skipping leaves out one version only', async () => {
  const t = game();
  await t.update.at('home');
  t.update.later();
  assert.equal(t.update.offer, null);
  t.latest = answer('v2026.12.27');
  t.ms += FRESH;
  await t.update.at('home');
  assert.equal(t.update.offer, null);
  assert.deepEqual(t.store, {});
  const again = game();
  again.store = t.store;
  await again.update.at('home');
  assert.ok(again.update.offer);
  again.update.skip();
  assert.equal(again.update.offer, null);
  const next = game();
  Object.assign(next.store, again.store);
  await next.update.at('home');
  assert.equal(next.update.offer, null);
  next.latest = answer('v2026.12.26-2');
  next.ms += FRESH;
  await next.update.at('home');
  assert.equal(next.update.offer.number, '2026.12.26-2');
});

test('switched off, nothing is asked or shown; it is on for a new player and is remembered', async () => {
  const kept = {},
    store = { get: () => kept, set: (v) => Object.assign(kept, v) },
    places = [{ id: 'one' }],
    c = new Choices(places, store);
  assert.equal(c.updates, true);
  c.set({ updates: false });
  assert.equal(new Choices(places, store).updates, false);
  const t = game();
  t.on = false;
  await t.update.at('home');
  assert.equal(t.asked.length, 0);
  t.on = true;
  await t.update.at('home');
  assert.ok(t.update.offer);
  t.on = false;
  assert.equal(t.update.offer, null);
});

test('get it gives the file of the release, once it is offered', async () => {
  const t = game();
  await t.update.at('home');
  assert.equal(t.update.take(), `${DOWNLOADS}v2026.12.26/Pune-Underground.html`);
  assert.equal(t.update.taken, true);
  assert.ok(t.update.offer); // the card stays, to say how to open the file
});

test('a copy that is saving or has saved a new version of itself gets no second prompt', async () => {
  const t = game();
  await t.update.at('home');
  for (const s of [{ state: 'saving', updating: true }, { state: 'update' }]) {
    t.update.offline(s);
    assert.equal(t.update.offer, null, s.state);
  }
  // the first saving of a copy is not a new version
  for (const state of ['saving', 'ready', 'unavailable', 'error']) {
    t.update.offline({ state, updating: false });
    assert.ok(t.update.offer, state);
  }
});
