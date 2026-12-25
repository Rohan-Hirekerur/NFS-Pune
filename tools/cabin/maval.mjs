// The inside of the Maval: an upright dashboard with a panel in the colour of the car, round vents, a screen for the songs, a high gear lever.
// The windows are those of the model (public/car/maval.glb): measured from its panes.
import { MAVAL, FOUR } from './words.mjs';
import { STUFF, beam, button, column, cup, dial, digit, face, handbrake, knob, lamp, legs, mirror, pedals, seat, sides, stalks, through, turned, vent, wheel } from './parts.mjs'; // prettier-ignore
import { KIND, TURN, arch, facing, lerp, move, round, smooth, spin, v } from './kit.mjs';

const Z = 0.36, // the driver sits on the right
  eye = [-0.14, 1.5, Z],
  hub = [0.305, 1.125, Z],
  tilt = 0.38; // of the steering wheel, away from upright
export default function maval(K) {
  const cloth = { c: [0.017, 0.0175, 0.019], rough: 0.95 },
    orange = [0.62, 0.16, 0.012],
    toMe = [-Math.cos(tilt), Math.sin(tilt), 0],
    rim = facing(hub, toMe);

  // --- the shell
  const front = [[0.605, 1.225], [-0.128, 1.235], [-0.14, 1.618], [0.478, 1.618], [0.51, 1.55]], // prettier-ignore
    rear = [[-0.36, 1.238], [-0.975, 1.238], [-0.975, 1.635], [-0.355, 1.635]], // prettier-ignore
    back = [[-1.125, 1.24], [-1.665, 1.24], [-1.665, 1.68], [-1.125, 1.68]], // prettier-ignore
    wall = (y) => 0.705 - 0.045 * smooth(1.6, 1.78, y) + 0.012 * smooth(1.2, 0.95, y);
  K.use(STUFF.soft, () =>
    sides(K, {
      side: wall,
      glass: () => 0.75,
      outline: [[0.86, 0.6], [0.86, 1.18], [0.8, 1.245], [0.61, 1.74], [-1.79, 1.76], [-1.83, 0.6]], // prettier-ignore
      windows: [front, rear, back],
      more: ([x, y]) => (y > 1.56 && x < 0.55 ? { c: [0.05, 0.05, 0.052] } : undefined),
    }),
  );
  // the roof and the beam over the windscreen
  K.use({ c: [0.052, 0.052, 0.054], rough: 0.95 }, () => {
    K.surf(8, 16, (u, w) => {
      const x = lerp(0.6, -1.8, u),
        a = w * 2 - 1;
      return v(x, lerp(1.712, 1.772, smooth(0, 0.35, u)) - 0.105 * Math.abs(a) ** 7, a * 0.712); // prettier-ignore
    }, { flip: true }); // prettier-ignore
    K.at(move(0.585, 1.722, 0), () => K.box([0.085, 0.06, 1.4], 0.018, 2));
  });
  // pillars, thick and with a handle to pull oneself up
  for (const s of [1, -1]) {
    K.use(STUFF.soft, () => K.tube(through([[0.79, 1.2, s * 0.735], [0.72, 1.4, s * 0.725], [0.625, 1.63, s * 0.705], [0.575, 1.75, s * 0.69]], 4), () => 0.05, 12, { flat: 0.62, caps: false })); // prettier-ignore
    K.use(STUFF.hard, () => K.tube(through([[0.735, 1.31, s * 0.705], [0.7, 1.33, s * 0.665], [0.655, 1.44, s * 0.655], [0.625, 1.535, s * 0.655], [0.62, 1.56, s * 0.69]], 4), 0.0125, 8)); // prettier-ignore
    // the pillar between the doors, with the belt
    K.use(STUFF.soft, () => beam(K, [-0.25, 1.15, s * 0.7], [-0.25, 1.7, s * 0.675], 0.055, 0.17, 0.012, [0, 0, 1]));
    K.use(STUFF.gloss, () => K.at(move(-0.25, 1.52, s * 0.665), () => K.box([0.045, 0.03, 0.02], 0.006, 1)));
    K.use({ c: [0.013, 0.013, 0.015], rough: 0.9 }, () => K.tube([[-0.25, 1.52, s * 0.655], [-0.28, 1.2, s * 0.64], [-0.3, 0.92, s * 0.63]], 0.023, 6, { flat: 0.09, caps: false })); // prettier-ignore
    // the door: a panel with an arm rest, a strip in the car's colour, a pull, a speaker
    K.use(STUFF.soft, () => {
      K.at(move(0.24, 1.04, s * 0.7), () => K.box([0.78, 0.075, 0.09], 0.024, 2));
      K.at(move(0.24, 0.86, s * 0.71), () => K.box([0.8, 0.2, 0.05], 0.02, 2));
      K.at(move(-0.67, 1.03, s * 0.7), () => K.box([0.62, 0.07, 0.08], 0.022, 2));
    });
    K.use(STUFF.paint, () => K.at(move(0.3, 1.135, s * 0.706), () => K.box([0.6, 0.052, 0.02], 0.007, 1)));
    K.use(STUFF.satin, () => K.at(move(0.42, 1.135, s * 0.69), () => K.box([0.1, 0.018, 0.014], 0.006, 1)));
    K.at(facing([0.42, 0.84, s * 0.683], [0, 0, -s]), () => {
      K.use(STUFF.hard, () => K.lathe([[0.076, 0], [0.076, 0.004], [0.068, 0.007], [0.064, 0.003], [0, 0.009]], 28)); // prettier-ignore
    });
    K.at(facing([0.3, 1.0785, s * 0.69], [0, 1, 0], [0, 0, 1]), () => {
      for (const x of [-0.045, 0, 0.045]) K.at(move(x, 0, 0), () => button(K, 0.026, 0.034, 'window'));
    });
  }
  // the back wall with its door, the spare wheel outside, the floor and what is under the dashboard
  K.use(STUFF.soft, () => {
    const q = [[-0.57, 1.25], [0.57, 1.25], [0.57, 1.64], [-0.57, 1.64]]; // prettier-ignore
    K.plate([[-0.75, 0.6], [0.75, 0.6], [0.72, 1.76], [-0.72, 1.76]], [q], { place: ([z, y]) => v(-1.78, y, z), flip: false, fine: 0.2 }); // prettier-ignore
  });
  K.use(STUFF.carpet, () => {
    K.surf(8, 6, (u, w) => v(lerp(0.9, -1.8, u), 0.6 + (u < 0.06 ? 0.3 * (1 - u / 0.06) : 0), lerp(-0.76, 0.76, w))); // prettier-ignore
    K.at(move(0.16, 0.7, 0), () => K.box([1.1, 0.26, 0.24], 0.05, 2)); // the tunnel
    K.at(move(0.84, 0.84, 0), () => K.box([0.04, 0.7, 1.5], 0.01, 1));
  });

  // --- the dashboard: a pad on top, the panel in the car's colour, a lower half
  const w0 = 0.705,
    strip = (pts, look, n = 3, z0 = -w0, z1 = w0) => {
      const l = through(pts.map(([x, y]) => [x, y, 0]), n); // prettier-ignore
      K.use(look, () => K.surf(l.length - 1, 20, (u, w) => {
        const p = l[Math.round(u * (l.length - 1))];
        return v(p.x, p.y, lerp(z0, z1, w));
      })); // prettier-ignore
    };
  strip([[0.9, 1.19], [0.8, 1.226], [0.7, 1.232], [0.6, 1.228], [0.562, 1.216], [0.553, 1.198], [0.561, 1.187]], STUFF.soft, 4); // prettier-ignore
  strip(
    [
      [0.561, 1.187],
      [0.572, 1.185],
    ],
    STUFF.hard,
    1,
  );
  strip([[0.572, 1.186], [0.556, 1.184], [0.5505, 1.176], [0.5445, 1.1], [0.546, 1.092], [0.556, 1.089]], STUFF.paint); // prettier-ignore
  strip([[0.556, 1.09], [0.545, 1.085], [0.533, 1.07], [0.523, 1.02], [0.535, 0.95], [0.6, 0.86], [0.72, 0.8]], STUFF.soft); // prettier-ignore
  K.use(STUFF.satin, () =>
    K.tube(
      [
        [0.5505, 1.0885, -0.7],
        [0.5505, 1.0885, 0.7],
      ],
      0.0026,
      6,
      { caps: false },
    ),
  );
  // stitches along the pad
  K.use({ c: orange, rough: 0.8 }, () => {
    for (let i = 0; i < 90; i++) {
      const z = lerp(-0.69, 0.69, i / 89);
      if (Math.abs(z - Z) > 0.2) K.at(move(0.5605, 1.2165, z).multiply(spin('z', -0.6)), () => K.brick(0.0013, 0.0016, 0.0062)); // prettier-ignore
    }
  });
  const wallAt = (y, z, lean = 0.08) => facing([y > 1.09 ? lerp(0.5445, 0.5505, (y - 1.1) / 0.076) : 0.526, y, z], [-1, lean, 0]); // prettier-ignore
  for (const z of [-0.625, 0.625, -0.175]) K.at(wallAt(1.139, z).multiply(move(0, 0, 0.002)), () => vent(K, 0.0385, { turn: z > 0 ? 0.4 : -0.2 })); // prettier-ignore
  // the name in relief before the passenger, and 4x4 on the glove box
  K.at(wallAt(1.139, -0.4).multiply(move(0, 0, 0.0005)), () => K.use(STUFF.satin, () => K.words(MAVAL, 0.17, 0.0045)));
  K.at(facing([0.526, 1.0, -0.4], [-1, -0.12, 0]), () => {
    K.use(STUFF.hard, () => K.pad(0.4, 0.125, 0.006, { r: 0.012, e: 0.004 }));
    K.use(STUFF.satin, () => K.at(move(0, 0.045, 0.006), () => K.pad(0.07, 0.014, 0.004, { r: 0.004 })));
    K.at(move(0.135, -0.035, 0.0062), () => K.use(STUFF.satin, () => K.words(FOUR, 0.05, 0.0025)));
    K.at(move(-0.075, -0.027, 0.0065), () => face(K, 'door', 0.168, 0.042));
  });
  // the middle: screen, keys below it, three knobs, sockets
  const mid = facing([0.532, 1.148, 0.022], [-1, 0.16, 0.12]);
  K.at(mid, () => {
    K.use(STUFF.gloss, () => K.pad(0.226, 0.122, 0.017, { r: 0.01, e: 0.004 }));
    K.at(move(0, 0.006, 0.0174), () => K.use({ kind: KIND.SCREEN }, () => K.sheet(0.2, 0.1)));
  });
  const keys = mid.clone().multiply(move(0, -0.083, 0.008));
  K.at(keys, () => {
    K.at(move(0, 0, -0.012), () => K.use(STUFF.hard, () => K.pad(0.226, 0.036, 0.012, { r: 0.006 })));
    for (const [n, x, sign] of [
      ['before', -0.04, 'before'],
      ['next', 0.04, 'next'],
    ]) {
      // prettier-ignore
      const m = keys.clone().multiply(move(x, 0, 0));
      K.bone(n, null, m);
      K.hang(n, () => K.at(move(x, 0, 0), () => button(K, 0.036, 0.024, sign, { high: 0.006 })));
    }
    button(K, 0.03, 0.024, 'play');
    for (const [x, sign] of [[-0.085, 'hazard'], [0.085, 'four']]) K.at(move(x, 0, 0), () => button(K, 0.034, 0.024, sign)); // prettier-ignore
  });
  for (const [z, sign] of [
    [-0.075, 'snow'],
    [0.02, 'fan'],
    [0.115, 'window'],
  ])
    // prettier-ignore
    K.at(facing([0.52, 1.012, z], [-1, 0.05, 0]), () => {
      knob(K, 0.0235, 0.022, { a: z * 7, mark: orange });
      K.at(move(0, 0.0355, 0.0006), () => face(K, sign, 0.013, 0.013));
    });
  K.at(facing([0.55, 0.93, 0.02], [-1, -0.35, 0]), () => {
    K.use(STUFF.hard, () => K.pad(0.24, 0.05, 0.006, { r: 0.01 }));
    for (const x of [-0.07, 0, 0.07]) K.at(move(x, 0, 0.006), () => K.use(STUFF.gloss, () => K.lathe([[0.015, 0], [0.015, 0.003], [0.012, 0.0035], [0.011, 0]], 18))); // prettier-ignore
  });
  // right of the wheel: switches and the lamp dial
  K.at(facing([0.524, 1.03, 0.615], [-1, 0.05, 0]), () => {
    knob(K, 0.02, 0.018, { a: 0.6 });
    for (const [x, sign] of [[-0.05, 'tc'], [-0.083, 'full']]) K.at(move(x, 0, 0), () => button(K, 0.027, 0.03, sign)); // prettier-ignore
  });

  // --- the dials: two large ones, numbers between them, under a hood
  const cluster = facing([0.512, 1.137, Z], [eye[0] - 0.512, eye[1] - 1.137 - 0.05, 0]),
    amber = [1, 0.2, 0.03];
  K.at(cluster, () => {
    K.use(STUFF.gloss, () => K.at(move(0, 0, -0.004), () => K.sheet(0.335, 0.136)));
    K.at(move(-0.106, 0, 0), () => dial(K, 'rpm', 'maval rpm', 0.0565, { needle: amber }));
    K.at(move(0.106, 0, 0), () => dial(K, 'kmh', 'maval kmh', 0.0565, { needle: amber }));
    // speed in figures, below it the gear, above it the lamps
    for (let i = 0; i < 3; i++) K.at(move((i - 1) * 0.0195, 0.0145, 0), () => digit(K, i, 0.0205));
    K.at(move(0, -0.0065, 0), () => face(K, 'kmh', 0.016, 0.016));
    K.at(move(-0.0225, -0.032, 0), () => digit(K, 3, 0.018, [1, 0.42, 0.06]));
    K.at(move(-0.0375, -0.034, 0), () => digit(K, 4, 0.0115, [0.55, 0.6, 0.7]));
    K.at(move(0.018, -0.0325, 0), () => dial(K, 'nitro', 'maval nitro', 0.0195, { needle: [0.15, 0.55, 1], seg: 24 }));
    ['full', 'up', 'brake'].forEach((n, i) => K.at(move((i - 1) * 0.024, 0.044, 0), () => lamp(K, n, 0.0145)));
    for (const [n, x, y] of [['tc', -0.158, 0.05], ['abs', -0.158, 0.032], ['esc', 0.158, 0.05]]) K.at(move(x, y, 0), () => lamp(K, n, 0.0145)); // prettier-ignore
    // the housing
    K.use(STUFF.soft, () => {
      const p = arch(0.35, 0.146, 0.05, 6);
      K.sweep(p, [[0.016, -0.1], [0.015, 0.035], [0.012, 0.043], [0.006, 0.046], [0.001, 0.043], [-0.001, 0.036], [0, -0.006]], { closed: false }); // prettier-ignore
      K.at(move(0, -0.081, -0.02), () => K.box([0.37, 0.018, 0.06], 0.006, 1));
    });
  });

  // --- wheel and levers
  wheel(K, rim, {
    r: 0.187,
    t: 0.0162,
    rest: 0.1,
    spokes: [[0.06, 0.03, 0.022, 0.42], [Math.PI - 0.06, 0.03, 0.022, 0.42], [-Math.PI / 2 - 0.34, 0.017, 0.015, 0.6], [-Math.PI / 2 + 0.34, 0.017, 0.015, 0.6]], // prettier-ignore
    spoke: STUFF.satin,
    stitch: orange,
    pad: { w: 0.138, h: 0.112, high: 0.03, r: 0.042, z: -0.028, on: () => K.at(move(0, 0.002, 0.0362), () => K.use(STUFF.chrome, () => K.words(MAVAL, 0.07, 0.0035))) }, // prettier-ignore
  });
  K.at(rim, () =>
    K.hang('wheel', () => {
      for (const s of [-1, 1])
        K.at(move(s * 0.1, 0.004, -0.004), () => {
          K.use(STUFF.gloss, () => K.pad(0.044, 0.05, 0.012, { r: 0.012 }));
          if (s < 0) ['next', 'play', 'before'].forEach((n, i) => K.at(move(0, (1 - i) * 0.0145, 0.0123), () => face(K, n, 0.011, 0.011))); // prettier-ignore
        });
    }),
  );
  column(K, rim, 0.16);
  stalks(K, rim, 1, { reach: 0.15, up: 0.16 });
  // the gear lever stands high, beside it the short one for low gears
  const pivot = facing([0.37, 0.86, 0.03], [-1, 0.1, 0]);
  K.at(pivot, () => {
    K.use(STUFF.hard, () => K.at(move(0, 0.0, 0.03), () => K.box([0.2, 0.05, 0.26], 0.02, 2)));
    K.use(STUFF.satin, () => K.at(move(0, 0.024, 0).multiply(spin('x', -Math.PI / 2)), () => K.sweep(round(0.1, 0.1, 0.02), [[0.006, 0], [0.006, 0.004], [0, 0.006]]))); // prettier-ignore
  });
  const stick = 0.19;
  K.bone('lever', null, pivot);
  K.at(pivot, () =>
    K.hang('lever', () => {
      K.use(STUFF.leather, () => K.at(spin('x', -Math.PI / 2), () => K.lathe([[0.048, 0.024], [0.04, 0.04], [0.036, 0.046], [0.031, 0.06], [0.022, 0.078], [0.019, 0.084], [0.012, 0.1]], 16))); // prettier-ignore
      K.use(STUFF.chrome, () =>
        K.tube(
          [
            [0, 0.05, 0],
            [0, stick - 0.02, 0],
          ],
          0.0062,
          10,
        ),
      );
      K.at(move(0, stick, 0).multiply(spin('x', -Math.PI / 2)), () => {
        K.use(STUFF.leather, () => K.lathe([[0.011, -0.03], [0.017, -0.024], [0.0235, -0.01], [0.0258, 0.002], [0.0245, 0.013], [0.019, 0.0205]], 22)); // prettier-ignore
        K.use(STUFF.satin, () => K.lathe([[0.0195, 0.02], [0.0195, 0.0215], [0.0165, 0.0225]], 22)); // prettier-ignore
        K.use(STUFF.gloss, () => K.lathe([[0.0165, 0.0222], [0, 0.0232]], 22)); // prettier-ignore
        K.at(move(0, 0, 0.0236), () => face(K, 'gate', 0.024, 0.024));
      });
    }),
  );
  K.at(facing([0.27, 0.87, 0.075], [-1, 0.2, 0]), () => {
    K.use(STUFF.hard, () =>
      K.tube(
        [
          [0, 0, 0],
          [0, 0.07, 0],
          [0, 0.12, 0],
        ],
        (u) => (u > 0.9 ? 0.011 : 0.0055),
        8,
      ),
    );
  });
  // the handbrake between the seats, and a place for the tea
  const brake = facing([-0.1, 0.88, 0.055], [-1, 0, 0]);
  handbrake(K, brake, { long: 0.25 });
  K.at(move(0.13, 0.84, -0.05), () => cup(K));

  // --- where people sit
  const cover = { side: cloth, mid: { c: [0.03, 0.031, 0.034] }, pipe: orange, lean: 0.24, w: 0.5, high: 0.62 };
  seat(K, [-0.33, 0.9, -Z], cover);
  seat(K, [-0.36, 0.9, Z], cover);
  for (const z of [-0.33, 0.33]) seat(K, [-1.2, 0.9, z], { ...cover, w: 0.6, high: 0.55, head: 0.12 });
  legs(K, [-0.16, 0.95, Z], [0.29, 0.97, Z], [0.66, 0.68, Z]);
  pedals(K, 0.7, 0.72, Z);

  // --- above: mirror, blinds, lamp
  const glass = facing([0.505, 1.632, 0.02], turned([0.505, 1.632, 0.02], eye));
  mirror(K, glass, { w: 0.25, h: 0.066, foot: [0.59, 1.7, 0.02] });
  for (const s of [-1, 1]) K.use({ c: [0.045, 0.045, 0.047], rough: 0.95 }, () => K.at(move(0.485, 1.705, s * 0.39).multiply(spin('z', 0.16)), () => K.box([0.17, 0.016, 0.42], 0.007, 1))); // prettier-ignore
  K.at(facing([0.42, 1.7, 0.02], [-0.1, -1, 0], [1, 0, 0]), () => K.use(STUFF.hard, () => K.pad(0.1, 0.07, 0.016, { r: 0.012, e: 0.006 }))); // prettier-ignore

  // --- a little Ganpati in brass on the dashboard, facing the driver
  K.at(move(0.655, 1.2335, 0.03).multiply(spin('y', -Math.PI / 2 + 0.35)), () => ganpati(K));
  // and a saffron tassel at the mirror
  tassel(K, [0.497, 1.594, 0.02]);
  return {
    eye,
    rim,
    stalk: 'R',
    pull: 0.42,
    shoulder: [-0.2, 1.27, Z],
    dials: { kmh: { top: 240 }, rpm: { top: 6 } },
    knob: { bone: 'lever', at: [0, stick, 0], r: 0.0255 },
    brake: { bone: 'handbrake', at: [0, 0.012, -0.2], r: 0.0165 },
    wheel: { radius: 0.187, tube: 0.0162, grip: 0.3 },
    reach: 0.15,
    screen: [0.532, 1.148, 0.022],
    cluster: [0.512, 1.137, Z],
    // where light comes in. sides: the windows as [x, y, x, y] of two corners, for the light that slides through the car
    glass: { front: [[0.76, 1.25, 0.75], [0.585, 1.69, 0.7]], windows: [front, rear, back], glass: () => 0.75, sides: [[-0.13, 1.235, 0.55, 1.618], [-0.975, 1.238, -0.355, 1.635]], roof: 1.72 }, // prettier-ignore
  };
}

// Seated, 7 cm high: seat, belly, folded legs, four arms, large ears, trunk to the left, crown. Looks along +z
export function ganpati(K) {
  const ball = (x, y, z, a, b, c, n = 12) =>
    K.surf(8, n, (u, w) => {
      const t = u * Math.PI;
      return v(x + a * Math.sin(t) * Math.cos(w * TURN), y - b * Math.cos(t), z + c * Math.sin(t) * Math.sin(w * TURN));
    }, { rv: true }); // prettier-ignore
  const up = (m, prof, seg) => K.at(m.multiply(spin('x', -Math.PI / 2)), () => K.lathe(prof, seg));
  K.use({ c: [0.2, 0.012, 0.014], rough: 0.5 }, () =>
    K.at(move(0, 0.004, 0), () => K.box([0.062, 0.008, 0.046], 0.003, 1)),
  );
  K.use(STUFF.brass, () => {
    up(move(0, 0.008, 0), [[0.026, 0], [0.027, 0.003], [0.022, 0.005], [0.022, 0.008], [0.026, 0.011], [0.024, 0.014], [0, 0.0145]], 20); // prettier-ignore
    ball(0, 0.036, 0.001, 0.0135, 0.0145, 0.0125); // belly
    ball(0.0125, 0.026, 0.007, 0.0125, 0.0055, 0.0095, 10); // knees
    ball(-0.0125, 0.026, 0.007, 0.0125, 0.0055, 0.0095, 10);
    ball(0, 0.0565, 0.002, 0.0092, 0.0095, 0.0088); // head
    for (const s of [-1, 1]) {
      ball(s * 0.0135, 0.0572, -0.001, 0.0072, 0.0088, 0.0016, 10); // ears
      K.tube(
        through(
          [
            [s * 0.0115, 0.044, 0],
            [s * 0.0205, 0.041, 0.002],
            [s * 0.022, 0.05, 0.004],
            [s * 0.0215, 0.0565, 0.004],
          ],
          3,
        ),
        0.0026,
        6,
      ); // raised arms
      K.tube(
        through(
          [
            [s * 0.0115, 0.041, 0.003],
            [s * 0.0185, 0.033, 0.009],
            [s * 0.0135, 0.0325, 0.016],
          ],
          3,
        ),
        0.0027,
        6,
      );
      ball(s * 0.0215, 0.0595, 0.004, 0.0034, 0.0034, 0.0034, 8);
    }
    ball(-0.0125, 0.0345, 0.0165, 0.0036, 0.003, 0.0036, 8); // the modak
    K.tube(
      through(
        [
          [0, 0.0555, 0.0095],
          [0.0008, 0.049, 0.0135],
          [0.0005, 0.0425, 0.0148],
          [-0.004, 0.0385, 0.0152],
          [-0.0085, 0.0395, 0.0152],
        ],
        3,
      ),
      (u) => lerp(0.0042, 0.0018, u),
      8,
    ); // the trunk
    up(move(0, 0.0635, 0.001), [[0.0088, 0], [0.0095, 0.0018], [0.0078, 0.004], [0.0066, 0.009], [0.0042, 0.0135], [0.0018, 0.0165], [0.0021, 0.018], [0, 0.0205]], 14); // prettier-ignore
  });
}
// A tassel with beads, swinging from the mirror
function tassel(K, at) {
  const top = move(...at);
  K.bone('charm', null, top);
  K.bone('charm2', 'charm', top.clone().multiply(move(0, -0.062, 0)));
  K.at(top, () => {
    K.hang('charm', () => {
      K.use({ c: [0.5, 0.12, 0.006], rough: 0.8 }, () =>
        K.tube(
          [
            [0, 0.012, 0],
            [0, -0.062, 0],
          ],
          0.0013,
          6,
        ),
      );
      K.use(STUFF.brass, () => K.at(move(0, -0.034, 0).multiply(spin('x', -Math.PI / 2)), () => K.lathe([[0.001, -0.0075], [0.0062, -0.004], [0.0072, 0], [0.0062, 0.004], [0.001, 0.0075]], 14))); // prettier-ignore
      K.use({ c: [0.4, 0.012, 0.012], rough: 0.35 }, () => K.at(move(0, -0.047, 0).multiply(spin('x', -Math.PI / 2)), () => K.lathe([[0.001, -0.005], [0.0048, -0.0025], [0.0052, 0], [0.0048, 0.0025], [0.001, 0.005]], 12))); // prettier-ignore
    });
    K.at(move(0, -0.062, 0), () =>
      K.hang('charm2', () => {
        K.use(STUFF.brass, () => K.at(spin('x', -Math.PI / 2), () => K.lathe([[0.0085, -0.012], [0.0088, -0.006], [0.0065, -0.001], [0.0012, 0.0015]], 14))); // prettier-ignore
        K.use({ rough: 0.9 }, () => {
          for (let i = 0; i < 26; i++) {
            const a = i * 2.4,
              r = 0.0075 * Math.sqrt((i + 0.5) / 26),
              x = Math.cos(a) * r,
              z = Math.sin(a) * r,
              l = 0.05 + 0.006 * Math.sin(i * 5.1);
            K.use({ c: i % 5 === 2 ? [0.72, 0.3, 0.02] : [0.66, 0.145 + 0.03 * Math.sin(i), 0.004] }, () => K.tube([[x, -0.008, z], [x * 1.25, -0.03, z * 1.25], [x * 1.5, -0.01 - l, z * 1.5]], 0.0013, 4, { caps: false })); // prettier-ignore
          }
        });
      }),
    );
  });
}
