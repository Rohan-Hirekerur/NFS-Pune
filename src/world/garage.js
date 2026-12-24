// The garage: a workshop somewhere under Pune, wet floor, tube lights, neon, and the notices of its owner. Built like a square of the city, from the same materials, so it costs no new shaders.
// It stands 600 m beyond the edge of the whole city. Whatever hides, sorts and lights the streets by distance then works for it as well, and the two never see each other.
import { GeoCore } from './geo-core.js';
import { GLOW, pack, col, u8 } from './city/tile.js';
import { emitters } from './city/emitters.js';
import { panes } from './city/panes.js';
const X0 = -10,
  X1 = 10,
  Z0 = -9.6,
  Z1 = 7.2,
  TOP = 4.7,
  U4 = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  glow = (r, g, b) => [GLOW + r, GLOW + g, GLOW + b];
const CREAM = [0.44, 0.38, 0.27],
  GREEN = [0.03, 0.15, 0.13],
  LINE = [0.6, 0.4, 0.05],
  STEEL = [0.2, 0.21, 0.23],
  DARK = [0.035, 0.037, 0.045],
  WOOD = [0.24, 0.13, 0.06],
  RED = [0.42, 0.03, 0.02],
  RUBBER = [0.012, 0.012, 0.014],
  WHITE = [0.6, 0.6, 0.58];
export const BAY = {
  car: { x: 0, z: 0, h: 0 },
  others: [
    { x: -3.4, z: -7.1, h: 0.12 },
    { x: 2.2, z: -7.1, h: -0.08 },
  ],
  in: { x0: X0 + 0.5, x1: X1 - 0.5, z0: -5.7, z1: Z1 - 0.45, top: 3.3 },
}; // where the chosen car and the others stand, and where the camera may go: inside the walls and below the tubes
// Where the camera is, seen from the middle of the room: on a circle around the car, pulled in where a wall is closer
export function bayCamera(yaw, pitch, aspect) {
  const b = BAY.in,
    D = aspect > 1.4 ? 6.1 : 8,
    x = Math.cos(yaw) * Math.cos(pitch) * D,
    z = Math.sin(yaw) * Math.cos(pitch) * D,
    q = Math.min(
      1,
      (x > 0 ? b.x1 : -b.x0) / Math.max(1e-6, Math.abs(x)),
      (z > 0 ? b.z1 : -b.z0) / Math.max(1e-6, Math.abs(z)),
    );
  return { x: x * q, y: Math.max(0.3, Math.min(b.top, 0.7 + Math.sin(pitch) * D)), z: z * q };
}
// boards: public/tex/boards.json. Everything is worked out about the middle of the room and then moved to `at`.
export function buildGarage(boards, at) {
  const S = new GeoCore({ tone: 3 }),
    floor = new GeoCore({ pk: 4 }),
    board = new GeoCore({ glow: 1 }),
    props = [],
    lights = [],
    box = (x, y, z, w, h, d, tone, t = [1, 0]) => S.box([x, y + h / 2, z], [w / 2, h / 2, d / 2], t, { tone }),
    lamp = (x, y, z, r, g, b, k, range) =>
      lights.push({ x: x + at.x, y: y + at.y, z: z + at.z, r: r * k, g: g * k, b: b * k, range, decay: 1.7 });
  // a flat piece of wall. side: which way it faces. a and b run along it, y0 and y1 up it
  const wall = (side, d, a, b, y0, y1, tone, G = S, uv = U4, ex = { tone }) => {
    const P = { e: (s, y) => [d, y, -s], w: (s, y) => [d, y, s], s: (s, y) => [s, y, d], n: (s, y) => [-s, y, d] }[
        side
      ],
      [p, q] = side === 'e' || side === 'n' ? [-b, -a] : [a, b];
    G.quad(P(p, y0), P(q, y0), P(q, y1), P(p, y1), uv, ex);
  };
  const picture = (name, side, d, mid, y, w, light) => {
    const r = boards.items[name];
    if (!r) return;
    const [BW, BH] = boards.size,
      u0 = r[0] / BW,
      u1 = (r[0] + r[2]) / BW,
      v1 = 1 - r[1] / BH,
      v0 = 1 - (r[1] + r[3]) / BH,
      h = (w * r[3]) / r[2];
    wall(
      side,
      d,
      mid - w / 2,
      mid + w / 2,
      y,
      y + h,
      0,
      board,
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
      { glow: light },
    );
  };

  // --- floor: the wet asphalt of the streets, with a yellow bay for the car and one along the back
  for (let x = X0; x < X1; x += 4)
    for (let z = Z0; z < Z1; z += 4.2) {
      const a = Math.min(X1, x + 4),
        b = Math.min(Z1, z + 4.2);
      floor.quad([x, 0, b], [a, 0, b], [a, 0, z], [x, 0, z], U4, { pk: [0, 0, 0, 0] });
    }
  const stripe = (x, z, w, d) =>
    floor.quad(
      [x - w / 2, 0.012, z + d / 2],
      [x + w / 2, 0.012, z + d / 2],
      [x + w / 2, 0.012, z - d / 2],
      [x - w / 2, 0.012, z - d / 2],
      U4,
      { pk: [0.5, 0.5, 2 / 255, 0] },
    );
  for (const s of [-1, 1]) {
    stripe(0, s * 1.75, 6.2, 0.1);
    stripe(s * 3.05, 0, 0.1, 3.4);
  }
  stripe(0, -5.75, 19, 0.1);
  // --- walls: oil paint as high as a hand reaches, limewash above, a line between
  for (const [side, d, a, b] of [
    ['e', X0, Z0, Z1],
    ['w', X1, Z0, Z1],
    ['s', Z0, X0, X1],
    ['n', Z1, X0, X1],
  ]) {
    wall(side, d, a, b, 0, 1.5, GREEN);
    wall(side, d + { e: 0.01, w: -0.01, s: 0, n: 0 }[side], a, b, 1.5, 1.58, LINE);
    wall(side, d, a, b, 1.58, TOP, CREAM);
  }
  for (const x of [-10, -5, 0, 5, 10])
    for (const z of [Z0, Z1]) {
      box(x, 0, z, 0.42, TOP, 0.42, [0.3, 0.26, 0.2]);
      box(x, 0, z, 0.46, 1.2, 0.46, DARK);
    }
  // --- roof: steel beams under corrugated sheet
  S.quad([X0, TOP, Z0], [X1, TOP, Z0], [X1, TOP, Z1], [X0, TOP, Z1], U4, { tone: [0.05, 0.052, 0.06] });
  for (let z = Z0 + 0.3; z < Z1; z += 0.6) box((X0 + X1) / 2, TOP - 0.05, z, X1 - X0, 0.05, 0.16, [0.075, 0.078, 0.09]);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) {
    box(x, TOP - 0.42, (Z0 + Z1) / 2, 0.06, 0.32, Z1 - Z0, STEEL);
    for (const y of [TOP - 0.44, TOP - 0.12]) box(x, y, (Z0 + Z1) / 2, 0.24, 0.04, Z1 - Z0, STEEL);
  }
  S.tube(
    [
      [X0, 3.75, Z0 + 0.35, 0.07],
      [X1, 3.75, Z0 + 0.35, 0.07],
    ],
    7,
    { tone: RED },
  );
  S.tube(
    [
      [X0 + 0.3, 3.9, Z0, 0.05],
      [X0 + 0.3, 3.9, Z1, 0.05],
    ],
    6,
    { tone: STEEL },
  );
  // --- light: tubes in two rows over the car, one row over the others, neon along the walls
  for (const z of [-2.3, 2.3])
    for (const x of [-3.3, 0, 3.3]) {
      box(x, 3.62, z, 2.1, 0.07, 0.3, WHITE);
      box(x, 3.56, z - 0.07, 1.95, 0.045, 0.045, glow(6.5, 7.6, 8.4));
      box(x, 3.56, z + 0.07, 1.95, 0.045, 0.045, glow(6.5, 7.6, 8.4));
      for (const s of [-0.8, 0.8]) box(x + s, 3.69, z, 0.015, 0.62, 0.015, DARK);
    }
  for (const x of [-5.6, -1]) {
    box(x, 3.4, -7.2, 1.6, 0.06, 0.14, WHITE);
    box(x, 3.35, -7.2, 1.5, 0.045, 0.045, glow(5.2, 6, 6.4));
  }
  box(0, 3.3, Z0 + 0.09, 18.6, 0.05, 0.05, glow(9, 0.5, 5.2));
  box(X0 + 0.09, 3.3, (Z0 + Z1) / 2, 0.05, 0.05, Z1 - Z0 - 0.8, glow(9, 0.5, 5.2));
  box(0, 3.3, Z1 - 0.09, 18.6, 0.05, 0.05, glow(0.6, 5.2, 9));
  box(X1 - 0.09, 3.9, (Z0 + Z1) / 2, 0.05, 0.05, Z1 - Z0 - 0.8, glow(0.6, 5.2, 9));
  for (const z of [-2.3, 2.3]) for (const x of [-2.2, 2.2]) lamp(x, 3.45, z, 0.86, 0.94, 1, 21, 13);
  lamp(-3.3, 3.2, -7.2, 0.86, 0.94, 1, 13, 9);
  lamp(2.6, 3.1, Z0 + 0.7, 1, 0.12, 0.6, 30, 10);
  lamp(3, 3.1, Z1 - 0.7, 0.12, 0.6, 1, 30, 10);
  lamp(X0 + 1.4, 2.5, 2.4, 1, 0.62, 0.3, 24, 7);
  // --- the shutter to the street, closed: it is late
  box(X1 - 0.16, 3.42, 0, 0.3, 0.5, 6.1, [0.1, 0.16, 0.24]);
  for (const s of [-1, 1]) box(X1 - 0.1, 0, s * 2.98, 0.2, 3.5, 0.14, STEEL);
  for (let y = 0; y < 3.42; y += 0.114)
    for (const [a, b, t] of [
      [0.03, 0.09, [0.13, 0.2, 0.29]],
      [0.09, 0.03, [0.08, 0.13, 0.2]],
    ]) {
      const o = a < b ? 0 : 0.057;
      S.quad(
        [X1 - a, y + o, -2.9],
        [X1 - a, y + o, 2.9],
        [X1 - b, y + o + 0.057, 2.9],
        [X1 - b, y + o + 0.057, -2.9],
        U4,
        { tone: t },
      );
    }
  picture('patya3', 'w', X1 - 0.03, -4.3, 1.75, 1.35, 0.5);
  picture('poster5', 'w', X1 - 0.03, 4.3, 1.65, 0.85, 0.45);
  // --- the bench: tools on the wall, a vice, a red cabinet, a warm bulb
  box(X0 + 0.48, 0.86, 2.3, 0.86, 0.07, 5, WOOD);
  for (const z of [0, 2.3, 4.6]) box(X0 + 0.48, 0, z, 0.7, 0.86, 0.09, STEEL);
  box(X0 + 0.48, 0.25, 2.3, 0.7, 0.04, 4.8, STEEL);
  box(X0 + 0.03, 1.72, 2.3, 0.05, 1.15, 4.4, [0.05, 0.09, 0.11]);
  for (let i = 0; i < 11; i++) {
    const h = 0.2 + 0.05 * i;
    box(X0 + 0.07, 2.76 - h, 0.45 + i * 0.17, 0.02, h, 0.032, [0.42, 0.43, 0.45]);
    box(X0 + 0.07, 2.74, 0.45 + i * 0.17, 0.022, 0.055, 0.062, [0.42, 0.43, 0.45]);
  }
  for (let i = 0; i < 6; i++) {
    box(X0 + 0.08, 2.25, 2.6 + i * 0.28, 0.04, 0.2, 0.05, i % 2 ? RED : [0.5, 0.32, 0.02]);
    box(X0 + 0.08, 2.02, 2.6 + i * 0.28, 0.02, 0.24, 0.02, STEEL);
  }
  box(X0 + 0.55, 0.93, 0.4, 0.2, 0.2, 0.32, [0.06, 0.13, 0.24]);
  for (const [z, h, t] of [
    [1.3, 0.24, [0.5, 0.33, 0.02]],
    [1.62, 0.3, RED],
    [3.4, 0.2, [0.04, 0.2, 0.4]],
    [3.62, 0.28, [0.08, 0.3, 0.1]],
    [4.2, 0.16, WHITE],
  ])
    S.tube(
      [
        [X0 + 0.42, 0.93, z, 0.09],
        [X0 + 0.42, 0.93 + h, z, 0.09],
        [X0 + 0.42, 0.93 + h, z, 0],
      ],
      9,
      { tone: t },
    );
  for (let i = 0; i < 5; i++) box(X0 + 0.42, 0.12 + i * 0.21, 5.7, 0.62, 0.19, 0.9, i % 2 ? [0.36, 0.025, 0.02] : RED);
  box(X0 + 0.42, 1.18, 5.7, 0.66, 0.03, 0.94, DARK);
  box(X0 + 0.7, 2.55, 2.4, 0.014, 1.2, 0.014, DARK);
  S.tube(
    [
      [X0 + 0.7, 2.42, 2.4, 0.02],
      [X0 + 0.7, 2.47, 2.4, 0.05],
      [X0 + 0.7, 2.55, 2.4, 0.03],
    ],
    8,
    { tone: glow(9, 5.4, 2) },
  );
  picture('blade3', 'e', X0 + 0.03, -1.2, 1.7, 0.42, 1.5);
  // --- tyres on their rack, oil drums, and what the owner thinks of visitors
  const tyre = (x, y, z) =>
    S.tube(
      Array.from({ length: 15 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return [x + Math.cos(a) * 0.23, y + Math.sin(a) * 0.23, z, 0.095];
      }),
      7,
      { tone: RUBBER },
    );
  for (const y of [0.42, 1.12, 1.82]) {
    for (const z of [Z0 + 0.3, Z0 + 0.62]) box(5.6, y - 0.36, z, 4.2, 0.035, 0.04, STEEL);
    for (let i = 0; i < 8; i++)
      for (const z of [Z0 + 0.36, Z0 + 0.57]) if ((i * 7 + y * 10) % 9 > 1.2) tyre(3.86 + i * 0.5, y, z);
  }
  for (const x of [3.5, 5.6, 7.7]) box(x, 0, Z0 + 0.46, 0.05, 2.3, 0.5, STEEL);
  for (const [x, z, t] of [
    [8.6, Z0 + 0.7, [0.03, 0.12, 0.3]],
    [9.25, Z0 + 1.1, [0.3, 0.1, 0.03]],
    [8.75, Z0 + 1.38, [0.03, 0.12, 0.3]],
  ])
    S.tube(
      [
        [x, 0, z, 0.29],
        [x, 0.3, z, 0.29],
        [x, 0.31, z, 0.305],
        [x, 0.33, z, 0.29],
        [x, 0.88, z, 0.29],
        [x, 0.88, z, 0],
      ],
      14,
      { tone: t },
    );
  picture('hoarding0', 's', Z0 + 0.03, -5.4, 1.75, 2.6, 0.4);
  picture('patya7', 's', Z0 + 0.03, -1.6, 1.8, 1.2, 0.45);
  picture('poster6', 's', Z0 + 0.03, 0.9, 1.7, 0.8, 0.4);
  picture('poster2', 's', Z0 + 0.03, 1.8, 1.7, 0.8, 0.4);
  picture('patya0', 'n', Z1 - 0.03, -6.6, 1.8, 1.5, 0.45);
  picture('hoarding3', 'n', Z1 - 0.03, -2.4, 1.75, 2.7, 0.4);
  picture('blade5', 'n', Z1 - 0.03, 1.2, 1.4, 0.42, 1.5);
  picture('poster7', 'n', Z1 - 0.03, 3, 1.7, 0.85, 0.4);
  picture('patya6', 'n', Z1 - 0.03, 6.8, 1.8, 1.4, 0.45);
  for (const [k, x, z, h, hue = 0.5] of [
    ['classic', 8.7, 4.9, 2.6, 0.1],
    ['scooter', 8.2, 6.2, 2.2, 0.7],
    ['pulsar', 6.7, 6.4, 1.9, 0.2],
    ['tank', 9.3, 3.7, 0],
    ['cone', 8.7, -4.5, 0],
    ['cone', 9.2, -4, 1],
    ['cone', -8.9, -4.8, 2],
    ['chairs', -7.4, 6, 0.9],
    ['dog', -8.3, 4.2, 0.5],
  ])
    props.push([k, x + at.x, at.y, z + at.z, h, 1, hue]);

  const move = (g) => {
      for (let i = 0; i < g.pos.length; i += 3) {
        g.pos[i] += at.x;
        g.pos[i + 1] += at.y;
        g.pos[i + 2] += at.z;
      }
      return g;
    },
    meshes = [
      pack('road', move(floor), { pk: u8(floor.extra.pk.d) }),
      pack('tone0', move(S), { c: col(S.extra.tone.d) }),
      pack('board', move(board), { uv: Float32Array.from(board.uv), g: Float32Array.from(board.extra.glow.d) }),
    ];
  return {
    meshes,
    props,
    lights,
    glow: emitters(meshes),
    panes: panes(meshes, { boards }),
    x: at.x + X0,
    z: at.z + Z0,
    size: X1 - X0,
  }; // x, z and size: the square it takes up
}
