// Shop boards: every board chosen by hand exists, the sheets have room for all of them and are up to date, and no board hangs twice within sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SIGNS,
  HEROES,
  GENERIC,
  boardOf,
  twinOf,
  signFor,
  fillerSign,
  replaceBoards,
  signsOf,
  sheetKey,
} from '../tools/city/brands.mjs';
import { STREET, shop } from '../tools/city/street.mjs';
import { readArea, gameDir } from '../tools/area/world.mjs';
import { SIGN_COLS, SIGN_ROWS } from '../src/world/city/tile.js';
const at = (f) => new URL(`../${f}`, import.meta.url),
  ids = fs.readdirSync(at('areas')).filter((d) => !d.includes('.')),
  areas = ids
    .filter((d) => fs.existsSync(at(`areas/${d}/shops.json`)))
    .map((id) => ({ id, ...JSON.parse(fs.readFileSync(at(`areas/${id}/shops.json`))) })),
  own = ids.filter((d) => fs.existsSync(at(`areas/${d}/boards.mjs`)));
const shape = (file, paint) => {
  const b = fs.readFileSync(at(file)),
    i = b.indexOf('VP8 ');
  assert.ok(i > 0, 'a plain WebP picture');
  const [w, h] = [b.readUInt16LE(i + 14) & 0x3fff, b.readUInt16LE(i + 16) & 0x3fff];
  assert.deepEqual([w, h], [4096, 8192], `run: ${paint}`);
  assert.ok(Math.abs(w / SIGN_COLS / (h / SIGN_ROWS) - 4.2) < 0.01, 'a board is 4.2 times as wide as high');
};
test('every board has a name of its own and a place on the sheet', async () => {
  for (const list of [SIGNS, ...(await Promise.all(own.map(signsOf)))]) {
    const names = list.map((s) => s.id ?? s.en);
    assert.equal(new Set(names).size, names.length);
    assert.ok(list.length <= SIGN_COLS * SIGN_ROWS, `${list.length} boards, room for ${SIGN_COLS * SIGN_ROWS}`);
    for (const s of list) if (s.id) assert.ok(s.mr && s.en && s.cat && /^#[0-9a-f]{6}$/.test(s.bg), s.id);
  }
});
test('the painted sheet has the shape the city reads it in', () => {
  shape('public/tex/signs.webp', 'node tools/build-signs.mjs signs');
});
test('an area with boards of its own has a sheet painted from them, and its map uses it', async () => {
  for (const id of ids) {
    const sheet = `${gameDir(id)}signs.webp`,
      mine = own.includes(id),
      paint = `node tools/build-signs.mjs signs --area=${id}`,
      build = `node tools/build-city.mjs --area=${id}`,
      map = `${readArea(id).out}.json`;
    assert.equal(fs.existsSync(at(sheet)), mine, mine ? `run: ${paint}` : `${sheet} is left over: remove it`);
    if (fs.existsSync(at(map)))
      assert.equal(JSON.parse(fs.readFileSync(at(map))).signs, mine ? sheet.slice(6) : undefined, `run: ${build}`);
    if (!mine) continue;
    shape(sheet, paint);
    const { key } = JSON.parse(fs.readFileSync(at(sheet.replace('.webp', '.json'))));
    assert.equal(key, await sheetKey(id), `the boards have changed since the sheet was painted, run: ${paint}`);
  }
});
test('the sheet of road boards is as high as its list says, in whole strips, with every board on it once', () => {
  for (const id of ids.filter((d) => fs.existsSync(at(`${gameDir(d)}boards.json`)))) {
    const { size, items } = JSON.parse(fs.readFileSync(at(`${gameDir(id)}boards.json`))),
      b = fs.readFileSync(at(`${gameDir(id)}boards.webp`)),
      i = b.indexOf('VP8 '),
      names = JSON.parse(fs.readFileSync(at(`${readArea(id).out}.json`))).boardNames,
      spots = names.map((_, k) => items[`road_${k}`]);
    assert.deepEqual([b.readUInt16LE(i + 14) & 0x3fff, b.readUInt16LE(i + 16) & 0x3fff], size, id);
    assert.equal(size[1] % 256, 0, `${id}: src/render/pack.js brings it in strips of 256`);
    assert.ok(names.length > 33 && spots.every((r) => r && r[1] + r[3] <= size[1]), id);
    assert.equal(new Set(spots.map(String)).size, names.length, id);
  }
});
test('a board of an area takes the place of a general one, and that one is never dealt out', () => {
  const board = (id, over, o) =>
      shop(id, 'tea', 'चहा', id, 'tin', 'A', '#000000', '#ffffff', '#ffffff', '', 'baloo8', 'mont8', '', {
        over,
        ...o,
      }),
    generic = SIGNS.findIndex((s) => s.generic && SIGNS.filter((q) => q.generic && q.cat === s.cat).length > 1),
    hero = boardOf(SIGNS[0].en),
    list = replaceBoards(
      [board('a', SIGNS[generic].en), board('b', SIGNS[hero].en), board('c', STREET[0].id, { of: /Made Up/ })],
      'x',
    );
  assert.equal(list.length, SIGNS.length);
  assert.deepEqual(
    [boardOf('a', list), boardOf('b', list), twinOf('Made Up', list)],
    [generic, hero, boardOf(STREET[0].id)],
  );
  assert.equal(boardOf(STREET[0].id, list), -1);
  const replaced = [generic, hero];
  for (let k = 0; k < 400; k++) {
    const r = k / 400;
    for (const street of ['fc', 'jm', 'mid', 'lane'])
      assert.ok(!replaced.includes(fillerSign(street, (k % 20) / 20, Math.floor(k / 20) / 20, list)));
    assert.ok(!replaced.includes(signFor('Cafe Good Luck', 'restaurant', r, list)));
    assert.ok(!replaced.includes(signFor('', SIGNS[generic].cat, r, list)));
  }
  assert.throws(() => replaceBoards([board('a', 'nothing')], 'x'), /x: "a": there is no board "nothing"/);
  assert.throws(() => replaceBoards([board('a', STREET[0].id), board('b', STREET[0].id)], 'x'), /is replaced twice/);
  assert.throws(() => replaceBoards([board(STREET[1].id, STREET[0].id)], 'x'), /already/);
  assert.throws(() => replaceBoards([board('a', STREET[0].id), board('a', STREET[1].id)], 'x'), /already/);
});
test('boards chosen by hand exist, and the same one never hangs twice within 120 m', async () => {
  assert.ok(areas.length);
  for (const { id, shops, upstairs = [] } of areas) {
    const list = await signsOf(id);
    for (const [x, z, board] of shops) assert.ok(boardOf(board, list) >= 0, `${id}: "${board}" at ${x}, ${z}`);
    for (const board of upstairs) assert.ok(boardOf(board, list) >= 0, `${id}: "${board}" upstairs`);
    shops.forEach(([x, z, board], i) => {
      for (const [u, v, other] of shops.slice(i + 1))
        if (other === board) assert.ok(Math.hypot(u - x, v - z) > 120, `${id}: ${board} at ${x}, ${z} and ${u}, ${v}`);
    });
  }
});
test('a famous shop gets its twin, and a draft never deals out the boards picked for a street', () => {
  const name = (i) => SIGNS[i].en;
  assert.equal(name(signFor('Cafe Good Luck', 'restaurant', 0)), 'CAFE FOODLUCK');
  assert.equal(name(twinOf('Union Bank of India')), 'ONION BANK OF INDIA');
  assert.equal(twinOf('Some Other Shop'), -1);
  assert.equal(twinOf(undefined), -1);
  const old = HEROES.length + GENERIC.length;
  for (const street of ['fc', 'jm', 'mid', 'lane'])
    for (let k = 0; k < 400; k++) assert.ok(fillerSign(street, (k % 20) / 20, Math.floor(k / 20) / 20) < old);
});
