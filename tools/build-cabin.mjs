// Makes the inside of the player's cars for the camera behind the steering wheel (#29): public/car/<id>_cabin.bin, drawn by src/vehicle/cabin.js.
//   node tools/build-cabin.mjs [maval|retro]        --quick: without the shade, to look at a shape
// A file: length of the text (4 bytes), a text with the skeleton and where the arrays are, the arrays.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { Matrix4 } from 'three';
import { Kit, KIND, move, spin } from './cabin/kit.mjs';
import { rigOf } from './cabin/grip.mjs';
import { STUFF } from './cabin/parts.mjs';
import { shade } from './cabin/shade.mjs';
const CARS = {
    maval: ['maval', { skin: [0.2, 0.093, 0.05], sleeve: [0.022, 0.028, 0.045], cuff: [0.014, 0.018, 0.03] }],
    retro: ['dakkhan', { skin: [0.2, 0.093, 0.05], sleeve: [0.05, 0.02, 0.012], cuff: [0.014, 0.012, 0.012] }],
  },
  quick = process.argv.includes('--quick'),
  want = process.argv.slice(2).filter((a) => !a.startsWith('--')),
  out = process.env.CABIN_OUT ?? fileURLToPath(new URL('../public/car', import.meta.url));

for (const id of want.length ? want : Object.keys(CARS)) {
  const t0 = Date.now(),
    [file, look] = CARS[id],
    K = new Kit(),
    car = (await import(`./cabin/${file}.mjs`)).default(K),
    rig = rigOf(K, car, look);
  // the red button for the nitrous oxide, under the right thumb
  const at = car.rim.clone().multiply(new Matrix4().makeTranslation(rig.press[0], rig.press[1], rig.press[2]));
  K.bone('nos', 'wheel', at);
  K.at(at.multiply(move(0, 0, -0.0125)), () => {
    K.hang('wheel', () => {
      K.use(STUFF.hard, () => K.lathe([[0.0125, -0.02], [0.0125, 0.0015], [0.0108, 0.003], [0.0096, 0.003], [0.0092, 0]], 20)); // prettier-ignore
      K.at(spin('z', rig.wheel.grip), () => K.use(STUFF.hard, () => K.tube([[0.004, 0, -0.012], [car.wheel.radius - Math.hypot(rig.press[0], rig.press[1]), 0, -0.006 - rig.press[2] * 0.3]], 0.0075, 8, { flat: 0.6 }))); // prettier-ignore
    });
    K.hang('nos', () => K.use({ c: [0.55, 0.006, 0.01], rough: 0.25 }, () => K.lathe([[0.009, 0], [0.009, 0.0045], [0.0072, 0.0062], [0, 0.0066]], 18))); // prettier-ignore
  });
  rig.bones = rig.bones();
  const { front, sides, glass, roof } = car.glass,
    z = sides.map((w) => +glass((w[1] + w[3]) / 2).toFixed(3));
  write(id, K, { ...rig, eye: car.eye, lcd: !!car.lcd, hide: car.hide, windows: { front, sides, z, roof } }, quick ? null : await shade(K, rig, car)); // prettier-ignore
  console.log(id, `${K.P.length / 3} corners, ${K.I.length / 3} triangles, ${K.bones.size} bones, ${((Date.now() - t0) / 1000).toFixed(1)} s`); // prettier-ignore
}

function write(id, K, rig, S) {
  const n = K.P.length / 3,
    a = {
      position: new Float32Array(K.P),
      // direction, and how much it is the car's own paint
      normal: new Int8Array(n * 4),
      // colour as the root of the light, so that dark ones have steps too, and roughness
      colour: new Uint8Array(n * 4),
      // which bones, and how much of each
      bones: new Uint8Array(K.J),
      weights: new Uint8Array(n * 4),
      // how much it sees of the windscreen, of the left and of the right windows, and how open it is
      shade: new Uint8Array(n * 4),
      // how much of the dials and of the screen; metal
      glow: new Uint8Array(n * 4),
      // place on the painted sheet, kind and slot
      sheet: new Uint16Array(n * 4),
    };
  // black plastic is dark grey, or nothing of its shape is seen at night
  const lift = ([r, g, b]) => 1 + 1.3 * Math.exp(-(r + g + b) * 5),
    byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let i = 0; i < n; i++) {
    const more = lift(K.C.slice(i * 3, i * 3 + 3));
    for (let k = 0; k < 3; k++) {
      a.normal[i * 4 + k] = Math.round(K.N[i * 3 + k] * 127);
      a.colour[i * 4 + k] = byte(Math.sqrt(K.C[i * 3 + k] * more));
    }
    const [rough, metal, paint, kind, slot] = K.S.slice(i * 5, i * 5 + 5);
    a.normal[i * 4 + 3] = Math.round(paint * 127);
    a.colour[i * 4 + 3] = byte(rough);
    let rest = 255;
    for (let k = 3; k > 0; k--) rest -= a.weights[i * 4 + k] = byte(K.W[i * 4 + k]);
    a.weights[i * 4] = rest;
    const [f = 0.3, l = 0.1, r = 0.1, open = 1, dials = 0, screen = 0] = S ? S.subarray(i * 6, i * 6 + 6) : [];
    a.shade.set([byte(f), byte(l * 2), byte(r * 2), byte(open)], i * 4);
    a.glow.set([byte(Math.sqrt(dials / 40)), byte(Math.sqrt(screen / 40)), byte(metal), 0], i * 4);
    a.sheet.set([Math.round(K.U[i * 2] * 65535), Math.round(K.U[i * 2 + 1] * 65535), kind, slot], i * 4);
  }
  // triangles that shine or show something come last; the second mesh draws them
  const flat = [],
    lit = [];
  for (let t = 0; t < K.I.length; t += 3) (K.S[K.I[t] * 5 + 3] === KIND.PLAIN ? flat : lit).push(K.I[t], K.I[t + 1], K.I[t + 2]); // prettier-ignore
  a.index = new Uint32Array([...flat, ...lit]);
  const parts = {};
  let o = 0;
  for (const [k, q] of Object.entries(a)) {
    parts[k] = [o, q.length];
    o += Math.ceil(q.byteLength / 4) * 4;
  }
  let head = JSON.stringify({ n, plain: flat.length, parts, rig });
  head += ' '.repeat((4 - (Buffer.byteLength(head) % 4)) % 4);
  const h = Buffer.from(head),
    b = Buffer.alloc(4 + h.length + o);
  b.writeUInt32LE(h.length, 0);
  h.copy(b, 4);
  for (const [k, q] of Object.entries(a)) Buffer.from(q.buffer, q.byteOffset, q.byteLength).copy(b, 4 + h.length + parts[k][0]); // prettier-ignore
  fs.writeFileSync(`${out}/${id}_cabin.bin`, b);
}
