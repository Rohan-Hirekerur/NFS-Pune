// Which squares around the car have the light that was worked out beforehand (tools/area/light.mjs). The worker reads them one at a time out of the file of their
// part of the city, and one at a time they go to the graphics chip (src/render/light.js). A square without it is lit as if there were none anywhere:
// each list of lamps (streetlights.js) says for itself whether it belongs to that light, and changes in the same picture.
import { TILE } from './grid.js';
import { WIDE, placeOf } from '../../render/light.js';
// Metres from the car to the squares that get it: farther than one can see, and so near that no two of them share a place in the window.
// A drive only begins when those within AT_ONCE have it
export const LIT = (WIDE * TILE - TILE) / 2 - 1,
  AT_ONCE = 110;
const key = (l) => `${l.i},${l.j}`;
export class Lit {
  // baked: BakedLight. again(i, j): puts the lamps of a square up again
  constructor(baked, again) {
    Object.assign(this, { baked, again });
    this.files = new Set(); // the parts of the city whose file the worker has
    this.known = new Map(); // `i,j` -> what the worker said about it: few (its lamps) and pictures, or nothing. old: it has to be asked again
    this.queue = []; // the ones whose pictures wait for the graphics chip
    this.shown = []; // whose light is in each place of the window
  }
  // Fetches the file of one part and gives it to the worker. here(): whether that part is still open. A first draft has none yet (tools/area/light-made.mjs)
  async load(area, worker, here) {
    if (area.ready === false) return false;
    try {
      const r = await fetch(`/${area.map}-light.bin`);
      if (!r.ok) throw new Error(`answer ${r.status}`);
      const file = await r.arrayBuffer();
      if (!here()) return false;
      worker.postMessage({ light: { id: area.id, file } }, [file]);
      this.files.add(area.id);
      return true;
    } catch (e) {
      console.warn(`${area.id} has only its lamps: ${e.message}`);
      return false;
    }
  }
  // whether the worker need not be asked about a square
  has(k) {
    return this.known.get(k)?.old === false;
  }
  // Squares for which this holds are asked for again. What is there stays until the answer comes
  forget(which) {
    for (const l of this.known.values()) if (which(l)) l.old = true;
  }
  hear(l) {
    const k = key(l);
    l.old = false;
    this.known.set(k, l);
    this.queue = this.queue.filter((q) => key(q) !== k);
    if (l.few) return this.queue.push(l);
    const p = placeOf(l.i, l.j);
    if (this.shown[p] && key(this.shown[p]) === k) {
      this.shown[p] = null;
      this.again(l.i, l.j);
    }
  }
  // Those that are too far away by now need not go up any more. far(l): whether it is
  tidy(far) {
    this.queue = this.queue.filter((l) => !far(l) || (this.known.delete(key(l)), false));
  }
  // Puts up the light of one square, and says whether there was one
  next() {
    const l = this.queue.shift();
    if (!l) return false;
    const p = placeOf(l.i, l.j),
      was = this.shown[p];
    this.baked.put(l.i, l.j, l);
    l.ground = l.air = l.high = null; // the graphics chip has them now
    this.shown[p] = l;
    if (was && key(was) !== key(l)) {
      this.known.delete(key(was));
      this.again(was.i, was.j);
    }
    this.again(l.i, l.j);
    return true;
  }
  // The lamps that a square still needs beside this light, or nothing where it is not there
  few(i, j) {
    const l = this.shown[placeOf(i, j)];
    return l?.i === i && l.j === j ? l.few : null;
  }
}
