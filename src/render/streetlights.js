// The street's lamps and shop lights never move, so which ones reach each patch of ground is worked out once at load.
// A pixel looks up its patch and shades only those few lights. Nothing runs per frame, and it works on WebGL 2 as well.
import { Lighting, LightsNode, DataTexture, FloatType, RGBAFormat } from 'three/webgpu';
import {
  Fn,
  Loop,
  If,
  Break,
  int,
  vec2,
  vec3,
  vec4,
  ivec2,
  dot,
  clamp,
  textureLoad,
  positionWorld,
  positionView,
  cameraViewMatrix,
  directPointLight,
} from 'three/tsl';
const CELL = 6;
// lights: [{ x, y, z, r, g, b, range, decay }] with colour already multiplied by intensity
export function bakeGrid(lights, max) {
  const per = Math.ceil(max / 4),
    X = lights.map((l) => l.x),
    Z = lights.map((l) => l.z),
    far = Math.max(...lights.map((l) => l.range)) + CELL * 2,
    x0 = Math.min(...X) - far,
    z0 = Math.min(...Z) - far,
    w = Math.ceil((Math.max(...X) + far - x0) / CELL),
    h = Math.ceil((Math.max(...Z) + far - z0) / CELL);
  const lists = new Map();
  lights.forEach((l, id) => {
    const a = Math.floor((l.x - l.range - x0) / CELL),
      b = Math.floor((l.x + l.range - x0) / CELL),
      c = Math.floor((l.z - l.range - z0) / CELL),
      d = Math.floor((l.z + l.range - z0) / CELL);
    for (let j = c; j <= d; j++)
      for (let i = a; i <= b; i++) {
        const cx = x0 + (i + 0.5) * CELL,
          cz = z0 + (j + 0.5) * CELL,
          nx = Math.max(0, Math.abs(cx - l.x) - CELL / 2),
          nz = Math.max(0, Math.abs(cz - l.z) - CELL / 2),
          near = Math.hypot(nx, nz);
        if (near >= l.range) continue;
        const k = j * w + i;
        if (!lists.has(k)) lists.set(k, []);
        lists.get(k).push([id + 1, ((l.r + l.g + l.b) * (1 - near / l.range) ** 2) / (near * near + 9)]);
      }
  });
  const cells = new Float32Array(w * per * h * 4);
  let most = 0;
  for (const [k, list] of lists) {
    most = Math.max(most, list.length);
    list.sort((a, b) => b[1] - a[1]);
    const i = k % w,
      j = (k - i) / w;
    list.slice(0, max).forEach(([id], n) => (cells[(j * w * per + i * per) * 4 + n] = id));
  }
  const n = lights.length,
    table = new Float32Array(n * 2 * 4);
  lights.forEach((l, i) => {
    table.set([l.x, l.y, l.z, l.range], i * 4);
    table.set([l.r, l.g, l.b, l.decay], (n + i) * 4);
  });
  return { cells, table, n, w, h, per, x0, z0, max, most };
}
const tex = (d, w, h) => {
  const t = new DataTexture(d, w, h, RGBAFormat, FloatType);
  t.needsUpdate = true;
  return t;
};
class StreetLightsNode extends LightsNode {
  static get type() {
    return 'StreetLightsNode';
  }
  constructor(grid) {
    super();
    this.grid = grid;
  }
  setupLights(builder, lightNodes) {
    const R = builder.context.reflectedLight,
      g = this.grid;
    R.directDiffuse.toStack();
    R.directSpecular.toStack();
    super.setupLights(builder, lightNodes);
    if (!g) return;
    Fn(() => {
      const c = ivec2(
        clamp(positionWorld.xz.sub(vec2(g.x0, g.z0)).div(CELL).floor(), vec2(0), vec2(g.w - 1, g.h - 1)),
      ).toVar(); // the outermost patches are always empty
      Loop(g.max, ({ i }) => {
        const id = int(
          textureLoad(g.cellTex, ivec2(c.x.mul(g.per).add(int(i).div(4)), c.y)).element(int(i).mod(4)),
        ).toVar();
        If(id.equal(0), () => {
          Break();
        });
        const a = textureLoad(g.tableTex, ivec2(id.sub(1), 0)).toVar(),
          b = textureLoad(g.tableTex, ivec2(id.sub(1), 1)),
          v = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz.sub(positionView).toVar();
        If(dot(v, v).lessThan(a.w.mul(a.w)), () => {
          builder.lightsNode.setupDirectLight(
            builder,
            this,
            directPointLight({ color: b.rgb, lightVector: v, cutoffDistance: a.w, decayExponent: b.w }),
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
  bake(lights, max) {
    const g = bakeGrid(lights, max);
    g.cellTex = tex(g.cells, g.w * g.per, g.h);
    g.tableTex = tex(g.table, g.n, 2);
    this.grid = g;
    return g;
  }
  createNode(lights = []) {
    return new StreetLightsNode(this.grid).setLights(lights);
  }
}
