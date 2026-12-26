// The street's lamps and shop lights never move, so which ones reach each patch of ground is worked out beforehand, square by square (src/world/city/grid.js).
// Every patch has its lamps right beside it in one table, the strongest first. A pixel reads those of its patch one after the other until there are no more.
// That is what makes them cheap: looking up a number first and then the lamp that belongs to it took a fifth of the whole picture's time on a tablet (docs/history.md).
// The table covers a window around the car, always of the same size, so the city can be as large as it likes.
import { Lighting, LightsNode, DataTexture, HalfFloatType, RGBAFormat } from 'three/webgpu';
import { Fn, float, Loop, If, Break, int, vec2, vec3, ivec2, dot, textureLoad, positionWorld } from 'three/tsl';
import { GRID, TILE, SPAN, FINE, CELL, MOST, BAKED, half, placeOf } from '../world/city/grid.js';
import { surface } from './surface.js';
const SIDE = SPAN * FINE, // patches along the window
  WIDE = SIDE * MOST * 2, // dots of the table along it: two for each lamp
  GAIN = 1.3, // how strong the soft light is that was worked out beforehand
  LEAST = 0.35; // what always arrives of a lamp there: light that finds a way through leaves and round corners
export const LIT = 64; // is added to the reach of the first lamp of a patch whose soft light was worked out beforehand. No lamp reaches that far
// In the shader: the lamps of the patch of ground at xz. at: this place, from the middle of the patch, as the table counts. dot(i, k): two for each lamp,
// [x, y, z, how far it reaches] and [red, green, blue, how fast it fades]. A reach of 0 is the end of the list
export function patchAt(table, xz) {
  const p = xz.sub(vec2(GRID.x0, GRID.z0)).div(CELL).floor().toVar(),
    // counted round the window. The half keeps a chip that divides a little short from landing one window too far
    c = ivec2(p.sub(p.add(0.5).div(SIDE).floor().mul(SIDE))).toVar();
  return {
    at: xz.sub(vec2(GRID.x0, GRID.z0)).sub(p.add(0.5).mul(CELL)).toVar(),
    dot: (i, k) => textureLoad(table, ivec2(c.x.mul(MOST).add(i).mul(2).add(k), c.y)),
  };
}
const lit = new WeakMap(); // shader that is being written -> its surface
class StreetLightsNode extends LightsNode {
  static get type() {
    return 'StreetLightsNode';
  }
  constructor(table, baked) {
    super();
    this.table = table;
    this.baked = baked;
  }
  // the headlamps come this way
  setupDirectLight(builder, node, data) {
    const own = lit.get(builder);
    if (own) own.beam(data);
    else super.setupDirectLight(builder, node, data);
  }
  setupLights(builder, lightNodes) {
    const R = builder.context.reflectedLight,
      { table } = this;
    R.directDiffuse.toStack();
    R.directSpecular.toStack();
    const { irradiance, iblIrradiance, radiance } = builder.context;
    if (this.baked) for (const v of [irradiance, iblIrradiance, radiance]) v?.toStack();
    const own = surface(builder);
    lit.set(builder, own);
    super.setupLights(builder, lightNodes);
    lit.delete(builder);
    const baked = builder.material?.shaded ? null : this.baked;
    Fn(() => {
      const patch = patchAt(table, positionWorld.xz),
        a = patch.dot(0, 0).toVar(),
        share = float(1).toVar();
      // The light that was worked out beforehand (light.js) takes the place of the sky's lamp and of the sky photo, and says how much of each lamp arrives.
      // The list of the lamps says whether there is any, so the two always fit together, and where there is none everything is as it would be without
      if (this.baked) {
        const ground = baked && builder.material?.ground ? baked.ground().toVar() : null; // outside of the If, because it needs to know the pixels beside it
        If(a.w.greaterThanEqual(LIT), () => {
          a.w.subAssign(LIT);
          if (!baked) return;
          const here = (ground ? baked.deck(ground) : baked.air()).toVar();
          share.assign(here.a.mul(1 - LEAST).add(LEAST));
          // the sky photo counts less where little of the sky and of the street can be seen
          const open = dot(here.rgb, vec3(0.2126, 0.7152, 0.0722))
            .mul(8)
            .min(1)
            .toVar();
          radiance?.mulAssign(open);
          irradiance.assign(here.rgb.mul(GAIN));
          iblIrradiance?.mulAssign(open);
        });
      }
      const here = vec3(patch.at.x, positionWorld.y, patch.at.y).toVar(),
        n = int(0).toVar();
      Loop(MOST, () => {
        If(a.w.equal(0), () => {
          Break();
        });
        const b = patch.dot(n, 1).toVar();
        own.lamp(a.xyz.sub(here).toVar(), a.w, b.rgb.mul(share), b.w);
        n.addAssign(1);
        If(n.equal(MOST), () => {
          Break();
        });
        a.assign(patch.dot(n, 0));
      });
      own.done();
      // like film, the brightest spots flatten out instead of burning to white
      const soft = (n, k) =>
        n.assign(
          n.div(
            dot(n, vec3(0.45, 0.4, 0.15))
              .mul(k)
              .add(1),
          ),
        );
      soft(R.directDiffuse, 0.9);
      soft(R.directSpecular, 1);
    }, 'void')();
  }
}
export class StreetLighting extends Lighting {
  constructor() {
    super();
    this.list = new Uint16Array(WIDE * SIDE * 4); // numbers of 16 bits, which are read in half the time
    this.table = new DataTexture(this.list, WIDE, SIDE, RGBAFormat, HalfFloatType);
    this.table.needsUpdate = true;
  }
  // The lamps of one square, from bakeSquares, take its place in the window. Without lamps it is dark
  put(i, j, { cells, lights } = {}) {
    const place = placeOf(i, j),
      x = (place % SPAN) * FINE * MOST * 2,
      y = Math.floor(place / SPAN) * FINE,
      row = FINE * MOST * 8, // numbers along the square
      part = new Uint16Array(row * FINE);
    for (let k = 0; cells && k < FINE * FINE; k++) {
      const o = k * MOST * 8,
        X = GRID.x0 + i * TILE + ((k % FINE) + 0.5) * CELL,
        Z = GRID.z0 + j * TILE + (Math.floor(k / FINE) + 0.5) * CELL,
        baked = cells[k * MOST] >= BAKED;
      let n = 0,
        far = 0; // how far the first one reaches
      for (let m = 0; m < MOST; m++) {
        const id = cells[k * MOST + m] - (baked && !m ? BAKED : 0),
          l = (id - 1) * 8;
        if (id < 1) break;
        if (!lights[l + 3]) continue; // it has fallen (`_shine` in src/world/city/world.js)
        for (let q = 0; q < 8; q++) part[o + n * 8 + q] = half(lights[l + q] - (q === 0 ? X : q === 2 ? Z : 0));
        if (!n++) far = lights[l + 3];
      }
      if (baked) part[o + 3] = half(far + LIT);
    }
    for (let r = 0; r < FINE; r++) this.list.set(part.subarray(r * row, r * row + row), ((y + r) * WIDE + x) * 4);
    // only this square, not eight million bytes for each
    if (this.baked) this.baked.write(this.table, x, y, 0, 0, row / 4, FINE, part);
    else this.table.needsUpdate = true;
  }
  createNode(lights = []) {
    return new StreetLightsNode(this.table, this.baked).setLights(lights);
  }
}
