// Shop boards: every board chosen by hand exists, the sheet has room for all of them, and no board hangs twice within sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SIGNS, HEROES, GENERIC, boardOf, twinOf, signFor, fillerSign } from '../tools/city/brands.mjs';
import { STREET } from '../tools/city/street.mjs';
import { SIGN_COLS, SIGN_ROWS } from '../src/world/city/tile.js';
const at = (f) => new URL(`../${f}`, import.meta.url),
  areas = fs
    .readdirSync(at('areas'))
    .filter((d) => fs.existsSync(at(`areas/${d}/shops.json`)))
    .map((id) => ({ id, ...JSON.parse(fs.readFileSync(at(`areas/${id}/shops.json`))) }));
test('every board has a name of its own and a place on the sheet', () => {
  const names = SIGNS.map((s) => s.id ?? s.en);
  assert.equal(new Set(names).size, names.length);
  assert.ok(SIGNS.length <= SIGN_COLS * SIGN_ROWS, `${SIGNS.length} boards, room for ${SIGN_COLS * SIGN_ROWS}`);
  for (const s of STREET) assert.ok(s.mr && s.en && s.cat && /^#[0-9a-f]{6}$/.test(s.bg), s.id);
});
test('the painted sheet has the shape the city reads it in', () => {
  const b = fs.readFileSync(at('public/tex/signs.webp')),
    i = b.indexOf('VP8 ');
  assert.ok(i > 0, 'a plain WebP picture');
  const [w, h] = [b.readUInt16LE(i + 14) & 0x3fff, b.readUInt16LE(i + 16) & 0x3fff];
  assert.deepEqual([w, h], [4096, 8192], 'run: node tools/build-signs.mjs signs');
  assert.ok(Math.abs(w / SIGN_COLS / (h / SIGN_ROWS) - 4.2) < 0.01, 'a board is 4.2 times as wide as high');
});
test('boards chosen by hand exist, and the same one never hangs twice within 120 m', () => {
  assert.ok(areas.length);
  for (const { id, shops, upstairs } of areas) {
    for (const [x, z, board] of shops) assert.ok(boardOf(board) >= 0, `${id}: "${board}" at ${x}, ${z}`);
    for (const board of upstairs) assert.ok(boardOf(board) >= 0, `${id}: "${board}" upstairs`);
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
