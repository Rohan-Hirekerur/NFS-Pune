// The street's lamps and shop lights never move, so which ones reach each patch of ground is worked out beforehand, square by square (src/world/city/grid.js).
// A pixel looks up its patch and shades only those few lights. Nothing runs per frame, and it works on WebGL 2 as well.
// The tables cover a window around the car, always of the same size, so the city can be as large as it likes.
import { Lighting, LightsNode, DataTexture, HalfFloatType, UnsignedByteType, RGBAFormat } from 'three/webgpu';
import {
  Fn,
  float,
  Loop,
  If,
  Break,
  int,
  vec2,
  vec3,
  vec4,
  ivec2,
  ivec4,
  dot,
  textureLoad,
  positionWorld,
  positionView,
  cameraViewMatrix,
  directPointLight,
} from 'three/tsl';
import { GRID, TILE, SPAN, FINE, CELL, MOST, ROW, BAKED, half, placeOf } from '../world/city/grid.js';
const SIDE = SPAN * FINE, // patches along the window
  GAIN = 1.3, // how strong the soft light is that was worked out beforehand
  LEAST = 0.35; // what always arrives of a lamp there: light that finds a way through leaves and round corners
const tex = (d, w, h, type) => {
  const t = new DataTexture(d, w, h, RGBAFormat, type);
  t.needsUpdate = true;
  return t;
};
class StreetLightsNode extends LightsNode {
  static get type() {
    return 'StreetLightsNode';
  }
  constructor(grid, baked) {
    super();
    this.grid = grid;
    this.baked = baked;
  }
  setupLights(builder, lightNodes) {
    const R = builder.context.reflectedLight,
      g = this.grid;
    R.directDiffuse.toStack();
    R.directSpecular.toStack();
    const { irradiance, iblIrradiance, radiance } = builder.context;
    if (this.baked) for (const v of [irradiance, iblIrradiance, radiance]) v?.toStack();
    super.setupLights(builder, lightNodes);
    if (!g) return;
    const baked = builder.material?.shaded ? null : this.baked;
    Fn(() => {
      // which patch, counted round the window. The half keeps a chip that divides a little short from landing one window too far
      const p = positionWorld.xz.sub(vec2(GRID.x0, GRID.z0)).div(CELL).floor().toVar(),
        c = ivec2(p.sub(p.add(0.5).div(SIDE).floor().mul(SIDE))).toVar(),
        row = c.y.div(FINE).mul(SPAN).add(c.x.div(FINE)).toVar(),
        // the numbers of four lamps at a time: hardly any patch has more than three
        four = (k) => ivec4(textureLoad(g.cellTex, ivec2(c.x.mul(MOST / 4).add(k), c.y)).mul(255).add(0.5)), // prettier-ignore
        ids = four(0).toVar(),
        share = float(1).toVar();
      // The light that was worked out beforehand (light.js) takes the place of the sky's lamp and of the sky photo, and says how much of each lamp arrives.
      // The list of the lamps says whether there is any, so the two always fit together, and where there is none everything is as it would be without
      if (this.baked) {
        const ground = baked && builder.material?.ground ? baked.ground().toVar() : null; // outside of the If, because it needs to know the pixels beside it
        If(ids.x.greaterThanEqual(BAKED), () => {
          ids.x.subAssign(BAKED);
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
      // from the middle of the square, as the table counts
      const q = p.add(0.5).div(FINE).floor().add(0.5),
        here = positionWorld
          .sub(vec3(GRID.x0, 0, GRID.z0))
          .sub(vec3(q.x, 0, q.y).mul(TILE))
          .toVar();
      Loop(MOST, ({ i }) => {
        If(int(i).equal(4), () => {
          ids.assign(four(1));
        });
        const id = ids.element(int(i).mod(4)).toVar();
        If(id.equal(0), () => {
          Break();
        });
        const a = textureLoad(g.tableTex, ivec2(id.sub(1).mul(2), row)).toVar(),
          b = textureLoad(g.tableTex, ivec2(id.sub(1).mul(2).add(1), row)),
          v = a.xyz.sub(here).toVar();
        If(dot(v, v).lessThan(a.w.mul(a.w)), () => {
          builder.lightsNode.setupDirectLight(
            builder,
            this,
            directPointLight({
              color: b.rgb.mul(share),
              lightVector: cameraViewMatrix.mul(vec4(v, 0)).xyz,
              cutoffDistance: a.w,
              decayExponent: b.w,
            }),
          );
        });
      });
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
    this.cells = new Uint8Array(SIDE * SIDE * MOST);
    this.table = new Uint16Array(SPAN * SPAN * ROW * 8); // numbers of 16 bits, which are read in half the time. Places count from the middle of the square
    this.grid = {
      cellTex: tex(this.cells, (SIDE * MOST) / 4, SIDE, UnsignedByteType),
      tableTex: tex(this.table, ROW * 2, SPAN * SPAN, HalfFloatType),
    };
  }
  // The lamps of one square, from bakeSquares, take its place in the window. Without lamps it is dark
  put(i, j, { cells, lights } = {}) {
    const place = placeOf(i, j),
      at = (Math.floor(place / SPAN) * FINE * SIDE + (place % SPAN) * FINE) * MOST,
      n = FINE * MOST,
      row = place * ROW * 8;
    for (let r = 0; r < FINE; r++) {
      const o = at + r * SIDE * MOST;
      if (cells) this.cells.set(cells.subarray(r * n, r * n + n), o);
      else this.cells.fill(0, o, o + n);
    }
    if (lights) {
      const X = GRID.x0 + (i + 0.5) * TILE,
        Z = GRID.z0 + (j + 0.5) * TILE;
      for (let k = 0; k < lights.length; k++)
        this.table[row + k] = half(lights[k] - (k % 8 === 0 ? X : k % 8 === 2 ? Z : 0));
    }
    const { cellTex, tableTex } = this.grid;
    if (!this.baked) {
      cellTex.needsUpdate = tableTex.needsUpdate = true;
      return;
    }
    // only this square, not a million bytes for each
    const part = new Uint8Array(FINE * n);
    for (let r = 0; r < FINE; r++) part.set(this.cells.subarray(at + r * SIDE * MOST, at + r * SIDE * MOST + n), r * n);
    this.baked.write(cellTex, (at % (SIDE * MOST)) / 4, Math.floor(at / (SIDE * MOST)), 0, 0, n / 4, FINE, part);
    if (lights?.length) this.baked.write(tableTex, 0, place, 0, 0, lights.length / 4, 1, this.table.slice(row, row + lights.length)); // prettier-ignore
  }
  createNode(lights = []) {
    return new StreetLightsNode(this.grid, this.baked).setLights(lights);
  }
}
