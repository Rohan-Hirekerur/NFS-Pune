// The street's lamps and shop lights never move, so which ones reach each patch of ground is worked out beforehand, square by square (src/world/city/grid.js).
// A pixel looks up its patch and shades only those few lights. Nothing runs per frame, and it works on WebGL 2 as well.
// The tables cover a window around the car, always of the same size, so the city can be as large as it likes.
import { Lighting, LightsNode, DataTexture, FloatType, UnsignedByteType, RGBAFormat } from 'three/webgpu';
import {
  Fn,
  float,
  mix,
  Loop,
  If,
  Break,
  int,
  vec2,
  vec3,
  vec4,
  ivec2,
  dot,
  textureLoad,
  positionWorld,
  positionView,
  cameraViewMatrix,
  directPointLight,
} from 'three/tsl';
import { GRID, SPAN, FINE, CELL, MOST, ROW, placeOf } from '../world/city/grid.js';
const SIDE = SPAN * FINE; // patches along the window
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
    // the light that was worked out beforehand (light.js): it takes the place of the sky's lamp and of the sky photo, and says how much of each lamp arrives
    const baked = builder.material?.shaded ? null : this.baked?.here(!!builder.material?.ground);
    Fn(() => {
      const share = float(1).toVar();
      if (baked) {
        const here = baked.toVar();
        If(this.baked.on.greaterThan(0.5), () => {
          const B = this.baked;
          share.assign(mix(B.least, 1, here.a));
          // the sky photo counts less where little of the sky and of the street can be seen
          const open = dot(here.rgb, vec3(0.2126, 0.7152, 0.0722))
            .mul(8)
            .min(1)
            .toVar();
          radiance?.mulAssign(open);
          irradiance.assign(here.rgb.mul(B.gain));
          iblIrradiance?.mulAssign(open.mul(B.city));
        });
      }
      // which patch, counted round the window. The half keeps a chip that divides a little short from landing one window too far
      const p = positionWorld.xz.sub(vec2(GRID.x0, GRID.z0)).div(CELL).floor().toVar(),
        c = ivec2(p.sub(p.add(0.5).div(SIDE).floor().mul(SIDE))).toVar(),
        row = c.y.div(FINE).mul(SPAN).add(c.x.div(FINE)).toVar();
      Loop(MOST, ({ i }) => {
        const id = int(
          textureLoad(g.cellTex, ivec2(c.x.mul(MOST / 4).add(int(i).div(4)), c.y))
            .element(int(i).mod(4))
            .mul(255)
            .add(0.5),
        ).toVar();
        If(id.equal(0), () => {
          Break();
        });
        const a = textureLoad(g.tableTex, ivec2(id.sub(1).mul(2), row)).toVar(),
          b = textureLoad(g.tableTex, ivec2(id.sub(1).mul(2).add(1), row)),
          v = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz.sub(positionView).toVar();
        If(dot(v, v).lessThan(a.w.mul(a.w)), () => {
          builder.lightsNode.setupDirectLight(
            builder,
            this,
            directPointLight({ color: b.rgb.mul(share), lightVector: v, cutoffDistance: a.w, decayExponent: b.w }),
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
    this.table = new Float32Array(SPAN * SPAN * ROW * 8);
    this.grid = {
      cellTex: tex(this.cells, (SIDE * MOST) / 4, SIDE, UnsignedByteType),
      tableTex: tex(this.table, ROW * 2, SPAN * SPAN, FloatType),
    };
  }
  // The lamps of one square, from bakeSquares, take its place in the window. Without lamps it is dark
  put(i, j, { cells, lights } = {}) {
    const place = placeOf(i, j),
      at = (Math.floor(place / SPAN) * FINE * SIDE + (place % SPAN) * FINE) * MOST,
      n = FINE * MOST;
    for (let r = 0; r < FINE; r++) {
      const o = at + r * SIDE * MOST;
      if (cells) this.cells.set(cells.subarray(r * n, r * n + n), o);
      else this.cells.fill(0, o, o + n);
    }
    if (lights) this.table.set(lights, place * ROW * 8);
    this.grid.cellTex.needsUpdate = this.grid.tableTex.needsUpdate = true;
  }
  createNode(lights = []) {
    return new StreetLightsNode(this.grid, this.baked).setLights(lights);
  }
}
