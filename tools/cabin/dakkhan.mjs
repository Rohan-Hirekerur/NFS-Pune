// The inside of the Dakkhan 88: a low, angular dashboard that turns to the driver, amber dials, a cassette radio, a thin sports wheel with a red band.
// The windows are those of the model (public/car/retro.glb): measured from its panes.
import { DAKKHAN } from './words.mjs';
import { STUFF, beam, button, column, cup, dial, digit, face, grille, handbrake, knob, lamp, legs, mirror, outside, pedals, seat, sides, stalks, through, turned, wheel } from './parts.mjs'; // prettier-ignore
import { KIND, TURN, arch, facing, lerp, move, round, smooth, spin, v } from './kit.mjs';

const Z = 0.36,
  eye = [-0.1, 1.13, Z],
  hub = [0.34, 0.79, Z],
  tilt = 0.36;
export default function dakkhan(K) {
  const soft = { c: [0.019, 0.0175, 0.0165], rough: 0.8 },
    hard = { c: [0.013, 0.012, 0.0115], rough: 0.55 },
    red = [0.5, 0.012, 0.008],
    liner = { c: [0.07, 0.064, 0.054], rough: 0.95 },
    check = { c: [0.05, 0.043, 0.036], rough: 0.95 },
    amber = [1, 0.27, 0.03],
    rim = facing(hub, [-Math.cos(tilt), Math.sin(tilt), 0]);

  // --- the shell: walls that lean in above the belt
  const pane = (y) => 0.704 - 0.38 * Math.max(0, y - 0.834),
    wall = (y) => pane(y) - 0.036 + 0.01 * smooth(0.82, 0.7, y),
    front = [[0.7, 0.836], [0.7, 0.952], [0.552, 1.068], [0.25, 1.203], [0.12, 1.226], [-0.392, 1.236], [-0.3, 0.843]], // prettier-ignore
    rear = [[-0.452, 0.843], [-0.487, 1.236], [-0.82, 1.234], [-1.185, 1.183], [-1.196, 0.849]]; // prettier-ignore
  sides(K, {
    look: soft,
    side: wall,
    glass: pane,
    outline: [[0.92, 0.35], [0.92, 0.862], [0.885, 0.905], [0.71, 1.066], [0.47, 1.224], [0.35, 1.266], [-1.17, 1.255], [-1.67, 0.87], [-1.67, 0.35]], // prettier-ignore
    windows: [front, rear],
    more: ([, y]) => (y > 0.87 ? { c: liner.c } : undefined),
  });
  K.use(liner, () => {
    K.surf(8, 16, (u, w) => {
      const x = lerp(0.36, -1.2, u),
        a = w * 2 - 1;
      return v(x, lerp(1.268, 1.297, smooth(0, 0.3, u) * smooth(1.05, 0.7, u)) - 0.037 * Math.abs(a) ** 5, a * 0.522); // prettier-ignore
    }, { flip: true }); // prettier-ignore
    K.at(move(0.345, 1.272, 0), () => K.box([0.055, 0.04, 0.94], 0.013, 2));
  });
  for (const s of [1, -1]) {
    K.use(liner, () => K.tube(through([[0.83, 0.862, s * 0.645], [0.6, 1.058, s * 0.558], [0.43, 1.196, s * 0.49], [0.34, 1.268, s * 0.455]], 3), 0.024, 10, { flat: 0.8, caps: false })); // prettier-ignore
    // what is between the pillar and the frame of the door
    K.use(liner, () => {
      const a = through([[0.83, 0.862, s * 0.645], [0.6, 1.058, s * 0.558], [0.43, 1.196, s * 0.49], [0.34, 1.268, s * 0.455]], 3), // prettier-ignore
        b = through([[0.885, 0.893, s * wall(0.893)], [0.7, 1.062, s * wall(1.062)], [0.47, 1.215, s * wall(1.215)], [0.33, 1.27, s * wall(1.25)]], 3); // prettier-ignore
      K.surf(a.length - 1, 2, (u, w) => a[Math.round(u * (a.length - 1))].clone().lerp(b[Math.round(u * (a.length - 1))], w), { flip: s > 0 }); // prettier-ignore
    });
    K.use(soft, () => beam(K, [-0.4, 0.8, s * 0.672], [-0.445, 1.26, s * 0.497], 0.03, 0.12, 0.01, [0, 0, 1]));
    K.use(STUFF.gloss, () => K.at(move(-0.41, 1.13, s * 0.532), () => K.box([0.04, 0.03, 0.02], 0.006, 1)));
    K.use({ c: [0.013, 0.013, 0.014], rough: 0.9 }, () => K.tube([[-0.41, 1.13, s * 0.522], [-0.42, 0.9, s * 0.6], [-0.42, 0.6, s * 0.62]], 0.023, 6, { flat: 0.09, caps: false })); // prettier-ignore
    // the door: cloth with two stripes, an arm rest, a pocket and a handle to wind the window down
    K.use(soft, () => {
      K.at(move(0.2, 0.7, s * 0.655), () => K.box([0.62, 0.055, 0.075], 0.02, 2));
      K.at(move(0.24, 0.5, s * 0.665), () => K.box([0.7, 0.13, 0.05], 0.02, 2));
      K.at(move(0.2, 0.822, s * 0.668), () => K.box([1.1, 0.028, 0.045], 0.012, 2));
    });
    K.use(check, () => K.at(move(0.2, 0.77, s * 0.674), () => K.box([0.72, 0.085, 0.02], 0.006, 1)));
    for (const [y, c] of [[0.779, red], [0.767, [0.45, 0.16, 0.012]]]) K.use({ c, rough: 0.8 }, () => K.at(move(0.2, y, s * 0.6635), () => K.brick(0.71, 0.006, 0.002))); // prettier-ignore
    K.use(STUFF.chrome, () => K.at(move(0.44, 0.775, s * 0.658), () => K.box([0.085, 0.02, 0.012], 0.005, 1)));
    K.at(facing([0.05, 0.625, s * 0.665], [0, 0, -s]), () => {
      K.use(STUFF.hard, () => K.lathe([[0.022, 0], [0.022, 0.006], [0.015, 0.01], [0, 0.011]], 18)); // prettier-ignore
      K.use(STUFF.chrome, () =>
        K.tube(
          [
            [0, 0, 0.012],
            [0.03 * s, 0.02, 0.02],
            [0.075 * s, 0.045, 0.022],
          ],
          0.0055,
          8,
        ),
      );
      K.at(move(0.075 * s, 0.045, 0.022), () => K.use(hard, () => K.lathe([[0.008, 0], [0.0115, 0.01], [0.0105, 0.026], [0, 0.03]], 14))); // prettier-ignore
    });
  }
  // shelf with speakers under the back window, floor, tunnel, the wall before the feet
  K.use(STUFF.carpet, () => {
    K.surf(8, 6, (u, w) => v(lerp(0.95, -1.7, u), 0.3 + (u < 0.06 ? 0.25 * (1 - u / 0.06) : 0), lerp(-0.72, 0.72, w)));
    K.at(move(-0.1, 0.4, 0), () => K.box([1.7, 0.24, 0.22], 0.05, 2));
    K.at(move(0.93, 0.6, 0), () => K.box([0.04, 0.5, 1.4], 0.01, 1));
    K.at(move(-1.42, 0.86, 0), () => K.box([0.56, 0.03, 1.28], 0.01, 1));
  });
  K.use(hard, () => {
    for (const s of [-1, 1]) K.at(move(-1.44, 0.875, s * 0.4).multiply(spin('x', -Math.PI / 2)), () => K.lathe([[0.085, 0], [0.085, 0.012], [0.07, 0.016], [0.06, 0.006], [0, 0.012]], 22)); // prettier-ignore
    K.at(move(-1.68, 0.6, 0), () => K.box([0.03, 0.55, 1.3], 0.01, 1));
  });

  // --- the dashboard
  const strip = (pts, look, n = 3, z0 = -0.672, z1 = 0.672) => {
    const l = through(pts.map(([x, y]) => [x, y, 0]), n); // prettier-ignore
    K.use(look, () => K.surf(l.length - 1, 20, (u, w) => {
      const p = l[Math.round(u * (l.length - 1))];
      return v(p.x, p.y, lerp(z0, z1, w));
    })); // prettier-ignore
  };
  strip([[1.0, 0.85], [0.9, 0.872], [0.78, 0.879], [0.655, 0.876], [0.63, 0.869], [0.622, 0.855], [0.627, 0.846]], soft, 3); // prettier-ignore
  strip(
    [
      [0.627, 0.846],
      [0.645, 0.843],
    ],
    hard,
    1,
  );
  strip([[0.645, 0.844], [0.63, 0.842], [0.625, 0.834], [0.616, 0.755], [0.618, 0.747], [0.627, 0.744]], { c: [0.026, 0.0235, 0.021], rough: 0.7 }); // prettier-ignore
  strip(
    [
      [0.627, 0.745],
      [0.61, 0.738],
      [0.6, 0.715],
      [0.61, 0.65],
      [0.66, 0.57],
      [0.8, 0.5],
    ],
    soft,
  );
  K.use({ c: red, rough: 0.4 }, () => K.at(move(0.6165, 0.752, 0), () => K.brick(0.004, 0.0026, 1.34)));
  const at = (y, z) => facing([lerp(0.616, 0.625, (y - 0.755) / 0.079), y, z], [-1, 0.1, 0]);
  for (const z of [-0.59, 0.59]) K.at(at(0.798, z).multiply(move(0, 0, 0.003)), () => grille(K, 0.085, 0.05));
  // before the passenger: name, clock, glove box with a blessing on it
  K.at(at(0.81, -0.415), () => K.use(STUFF.chrome, () => K.words(DAKKHAN, 0.115, 0.003)));
  K.at(at(0.798, -0.215), () => {
    K.use({ kind: KIND.FACE }, () => K.at(move(0, 0, 0.003), () => K.disc(0.027, undefined, 4)));
    K.at(move(0, 0, 0.0035), () => clock(K));
  });
  K.at(facing([0.6, 0.675, -0.39], [-1, -0.22, 0]), () => {
    K.use(hard, () => K.pad(0.4, 0.115, 0.007, { r: 0.008, e: 0.004 }));
    K.use(STUFF.satin, () => K.at(move(0.14, 0.04, 0.007), () => K.pad(0.045, 0.016, 0.004, { r: 0.003 })));
    K.at(move(-0.06, -0.012, 0.0075), () => face(K, 'bless', 0.2, 0.05));
  });
  // the middle, turned to the driver: vents, radio, sliders, switches
  const mid = facing([0.578, 0.752, 0.03], [-1, 0.17, 0.27]);
  K.at(mid, () => {
    K.at(move(0, -0.015, -0.075), () => K.use(soft, () => K.pad(0.224, 0.25, 0.075, { r: 0.012, e: 0.006 })));
    for (const x of [-0.053, 0.053]) K.at(move(x, 0.077, 0.0025), () => grille(K, 0.09, 0.044));
    // the radio
    K.at(move(0, 0.016, 0), () => {
      K.use(STUFF.gloss, () => K.pad(0.196, 0.058, 0.009, { r: 0.004 }));
      K.at(move(0, 0.0125, 0.0094), () => K.use({ kind: KIND.SCREEN }, () => K.sheet(0.112, 0.028, [0, 0, 1, 0.5])));
      K.at(move(0, -0.011, 0.0092), () => {
        K.use(STUFF.hole, () => K.sheet(0.104, 0.0095));
        K.use(STUFF.satin, () => K.at(move(0, -0.0062, 0.0005), () => K.brick(0.108, 0.0012, 0.002)));
        K.use({ c: [0.02, 0.02, 0.022], rough: 0.4 }, () =>
          K.at(move(0, 0.001, -0.001), () => K.brick(0.098, 0.0062, 0.002)),
        );
      });
      for (const x of [-0.08, 0.08])
        K.at(move(x, 0.002, 0.009), () => knob(K, 0.0115, 0.015, { a: x * 9, mark: [0.9, 0.4, 0.1] }));
      K.at(move(0, -0.0225, 0.0095), () => face(K, 'presets', 0.108, 0.0112));
    });
    const row = mid.clone().multiply(move(0, -0.0325, 0));
    for (const [n, x] of [
      ['before', -0.043],
      ['next', 0.043],
    ]) {
      // prettier-ignore
      K.bone(n, null, row.clone().multiply(move(x, 0, 0)));
      K.hang(n, () => K.at(move(x, -0.0325, 0), () => button(K, 0.042, 0.021, n, { high: 0.008 })));
    }
    K.at(move(0, -0.0325, 0), () => button(K, 0.032, 0.021, 'play', { high: 0.007 }));
    for (const x of [-0.085, 0.085]) K.at(move(x, -0.0325, 0), () => button(K, 0.028, 0.021, x < 0 ? 'hazard' : 'snow', { high: 0.007 })); // prettier-ignore
    // warm and cold
    for (const [i, t] of [-0.055, 0.03, -0.01].entries()) K.at(move(0, -0.062 - i * 0.0185, 0), () => {
      K.at(move(0, 0, 0.0006), () => face(K, i ? 'presets' : 'slide', 0.15, i ? 0.0105 : 0.0125));
      K.use(hard, () => K.at(move(t, 0, 0.005), () => K.box([0.013, 0.014, 0.01], 0.002, 1)));
      K.use({ c: [0.8, 0.8, 0.8] }, () => K.at(move(t, 0, 0.0102), () => K.brick(0.0014, 0.012, 0.0008)));
    }); // prettier-ignore
  });
  // left and right of the wheel
  K.at(facing([0.6, 0.71, 0.615], [-1, -0.1, 0]), () => {
    knob(K, 0.017, 0.02, { a: 0.5, mark: amber });
    K.at(move(-0.046, 0, 0), () => button(K, 0.026, 0.026, 'fan'));
  });

  // --- the dials under their hood
  const cluster = facing([0.582, 0.794, Z], [eye[0] - 0.582, eye[1] - 0.794 - 0.06, 0]);
  K.at(cluster, () => {
    K.use(STUFF.gloss, () => K.at(move(0, 0, -0.004), () => K.sheet(0.4, 0.132)));
    const o = { needle: amber, ring: hard };
    K.at(move(-0.0975, 0, 0), () => dial(K, 'kmh', 'retro kmh', 0.0545, o));
    K.at(move(0.0975, 0, 0), () => dial(K, 'rpm', 'retro rpm', 0.0545, o));
    K.at(move(-0.176, -0.016, 0), () => dial(K, 'fuel', 'retro fuel', 0.0205, { ...o, seg: 24 }));
    K.at(move(0.176, -0.016, 0), () => dial(K, 'temp', 'retro temp', 0.0205, { ...o, seg: 24 }));
    const led = [1, 0.1, 0.02];
    for (let i = 0; i < 3; i++) K.at(move((i - 1) * 0.0185, 0.0125, 0), () => digit(K, i, 0.0195, led));
    K.at(move(0, -0.0085, 0), () => face(K, 'kmh', 0.0155, 0.0155));
    K.at(move(0.006, -0.0345, 0), () => digit(K, 3, 0.018, amber));
    K.at(move(-0.0125, -0.0365, 0), () => digit(K, 4, 0.0115, [0.6, 0.3, 0.1]));
    ['full', 'up', 'brake'].forEach((n, i) => K.at(move((i - 1) * 0.0235, 0.0425, 0), () => lamp(K, n, 0.0145)));
    for (const [n, x, y] of [['tc', -0.176, 0.03], ['abs', 0.165, 0.03], ['esc', 0.186, 0.03]]) K.at(move(x, y, 0), () => lamp(K, n, 0.0145)); // prettier-ignore
    K.use(soft, () => {
      const p = arch(0.42, 0.146, 0.022, 4);
      K.sweep(p, [[0.017, -0.12], [0.015, 0.05], [0.012, 0.0585], [0.006, 0.061], [0.001, 0.058], [-0.001, 0.05], [0, -0.006]], { closed: false }); // prettier-ignore
      K.at(move(0, -0.08, -0.02), () => K.box([0.44, 0.018, 0.07], 0.006, 1));
    });
  });
  // the pressure of the nitrous oxide in a pod of its own, screwed on later by somebody who meant it
  const pod = facing([0.67, 0.917, 0.585], [eye[0] - 0.67, eye[1] - 0.917, eye[2] - 0.585]);
  K.at(pod, () => {
    dial(K, 'nitro', 'retro nitro', 0.0265, { needle: [0.15, 0.55, 1], ring: STUFF.hard, seg: 24 });
    K.use(hard, () => K.lathe([[0.018, -0.045], [0.0275, -0.03], [0.0315, -0.004], [0.0318, 0.012], [0.0302, 0.0135], [0.0288, 0.012], [0.0282, 0]], 26)); // prettier-ignore
  });
  K.use(hard, () =>
    K.tube(
      [
        [0.685, 0.873, 0.592],
        [0.685, 0.895, 0.592],
      ],
      0.013,
      10,
    ),
  );

  // --- wheel and levers
  const thin = { c: [0.022, 0.022, 0.024], rough: 0.32, metal: 0.6 };
  wheel(K, rim, {
    r: 0.183,
    t: 0.0145,
    spokes: [[0, 0.026, 0.019, 0.24], [Math.PI, 0.026, 0.019, 0.24], [-Math.PI / 2, 0.026, 0.019, 0.24]], // prettier-ignore
    spoke: thin,
    band: red,
    stitch: [0.35, 0.35, 0.35],
    pad: { w: 0.112, h: 0.08, high: 0.028, r: 0.014, z: -0.03, dome: 0.003, on: () => K.at(move(0, 0, 0.0312), () => K.use(STUFF.chrome, () => K.words(DAKKHAN, 0.062, 0.0028))) }, // prettier-ignore
  });
  K.at(rim, () =>
    K.hang('wheel', () => {
      // holes in the spokes, as sports wheels have them
      for (const a of [0, Math.PI, -Math.PI / 2])
        for (const [i, r] of [0.082, 0.104, 0.126].entries()) K.at(spin('z', a).multiply(move(r, 0, lerp(-0.0125, 0.0035, i / 2) + 0.0025)), () => K.use(STUFF.hole, () => K.disc(0.0074 - i * 0.0008, undefined, 14))); // prettier-ignore
    }),
  );
  column(K, rim, 0.18);
  stalks(K, rim, -1, { reach: 0.148, up: 0.16 });
  const pivot = facing([0.36, 0.53, 0.035], [-1, 0.12, 0]),
    stick = 0.178;
  K.at(pivot, () => {
    K.use(soft, () => K.at(move(0, -0.01, 0.1), () => K.box([0.19, 0.06, 0.44], 0.02, 2)));
    K.use(hard, () => K.at(move(0, 0.021, 0).multiply(spin('x', -Math.PI / 2)), () => K.sweep(round(0.115, 0.125, 0.012), [[0.006, 0], [0.006, 0.004], [0, 0.006]]))); // prettier-ignore
  });
  K.bone('lever', null, pivot);
  K.at(pivot, () =>
    K.hang('lever', () => {
      // a gaiter in folds
      K.use(STUFF.leather, () => K.at(spin('x', -Math.PI / 2), () => K.surf(9, 16, (u, w) => {
        const a = w * TURN,
          sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))),
          r = lerp(0.056 * lerp(sq, 1, 0.35), 0.012, u ** 0.7) + 0.0028 * Math.sin(u * Math.PI * 9);
        return v(Math.cos(a) * r, Math.sin(a) * r, 0.022 + u * 0.08);
      }, { rv: true, flip: true }))); // prettier-ignore
      K.use(STUFF.chrome, () =>
        K.tube(
          [
            [0, 0.09, 0],
            [0, stick - 0.02, 0],
          ],
          0.0055,
          10,
        ),
      );
      K.at(move(0, stick, 0).multiply(spin('x', -Math.PI / 2)), () => {
        K.use(STUFF.leather, () => K.lathe([[0.01, -0.034], [0.0145, -0.028], [0.0205, -0.012], [0.0235, 0.002], [0.0225, 0.012], [0.0175, 0.0185]], 22)); // prettier-ignore
        K.use({ c: red, rough: 0.35 }, () => K.lathe([[0.0177, 0.018], [0.0165, 0.0202]], 22)); // prettier-ignore
        K.use(STUFF.gloss, () => K.lathe([[0.0165, 0.02], [0, 0.021]], 22)); // prettier-ignore
        K.at(move(0, 0, 0.0214), () => face(K, 'gate', 0.024, 0.024));
      });
    }),
  );
  const brake = facing([-0.1, 0.575, 0.05], [-1, 0, 0]);
  handbrake(K, brake, { long: 0.25 });
  K.at(move(0.12, 0.555, 0.0), () => cup(K));
  // cassettes in the tray: somebody made mix tapes
  for (const [i, c] of [
    [0.35, 0.02, 0.02],
    [0.02, 0.09, 0.3],
    [0.45, 0.3, 0.05],
  ].entries())
    K.at(move(0.215, 0.56 + i * 0.0165, -0.02 + (i % 2) * 0.006).multiply(spin('y', 0.12 * (i - 1))), () => {
      K.use({ c: [0.05, 0.05, 0.055], rough: 0.2 }, () => K.box([0.066, 0.0155, 0.105], 0.002, 1));
      K.use({ c, rough: 0.6 }, () => K.at(move(-0.0335, 0, 0), () => K.brick(0.0006, 0.011, 0.098)));
    });

  // --- seats
  const sport = {
    side: { c: [0.016, 0.0155, 0.0155], rough: 0.7 },
    mid: check,
    pipe: red,
    lean: 0.36,
    w: 0.5,
    high: 0.56,
    deep: 0.5,
  };
  seat(K, [-0.26, 0.55, -Z], { ...sport, head: 0.13 });
  seat(K, [-0.3, 0.55, Z], { ...sport, head: 0.13 });
  for (const z of [-0.3, 0.3]) seat(K, [-1.0, 0.56, z], { ...sport, w: 0.58, deep: 0.42, high: 0.42, head: 0 });
  legs(K, [-0.12, 0.62, Z], [0.33, 0.67, Z], [0.78, 0.4, Z]);
  pedals(K, 0.82, 0.44, Z);

  // --- above
  const glass = facing([0.325, 1.205, 0.03], turned([0.325, 1.205, 0.03], eye));
  mirror(K, glass, { w: 0.205, h: 0.05, foot: [0.37, 1.262, 0.03] });
  for (const s of [-1, 1]) K.use(liner, () => K.at(move(0.28, 1.264, s * 0.265).multiply(spin('z', 0.1)), () => K.box([0.12, 0.012, 0.33], 0.005, 1))); // prettier-ignore
  chillies(K, [0.316, 1.174, 0.03]);
  outside(K, [0.475, 0.908, 0.806], eye, {
    arm: [[0.655, 0.835, 0.668], [0.635, 0.868, 0.715], [0.59, 0.888, 0.75], [0.53, 0.897, 0.775]],
  }); // prettier-ignore
  return {
    eye,
    rim,
    // the mirrors of the model, whose corners are too few for so near, and the end of the wing that they stand on
    hide: [
      [[0.45, 0.836, 0.65], [1, 1, 1]],
      [[0.5, 0.82, 0.59], [0.6, 0.985, 0.65]], // the inner end of the housing, beside the pillar
    ], // prettier-ignore
    stalk: 'L',
    pull: 0.45,
    shoulder: [-0.17, 0.9, Z],
    dials: { kmh: { top: 280 }, rpm: { top: 8 } },
    knob: { bone: 'lever', at: [0, stick, 0], r: 0.0235 },
    brake: { bone: 'handbrake', at: [0, 0.012, -0.2], r: 0.0165 },
    wheel: { radius: 0.183, tube: 0.0145, grip: 0.3 },
    reach: 0.148,
    screen: [0.578, 0.768, 0.03],
    cluster: [0.582, 0.794, Z],
    glass: { front: [[0.88, 0.883, 0.625], [0.36, 1.262, 0.45]], windows: [front, rear], glass: pane, sides: [[-0.35, 0.843, 0.5, 1.236], [-1.19, 0.849, -0.47, 1.236]], roof: 1.28 }, // prettier-ignore
    lcd: true,
  };
}
const clock = (K) => {
  face(K, 'clock', 0.052, 0.052);
  K.use(STUFF.satin, () => K.lathe([[0.03, -0.004], [0.03, 0.002], [0.0285, 0.0035], [0.0268, 0.001]], 28)); // prettier-ignore
};
// Lemon and chillies on a thread: they keep the evil eye away. Changed every Saturday, or should be
function chillies(K, at) {
  const top = move(...at),
    ball = (a, b, seg = 14) => K.surf(8, seg, (u, w) => {
      const t = u * Math.PI,
        r = a * Math.sin(t) ** 0.9;
      return v(Math.cos(w * TURN) * r, -b * Math.cos(t), Math.sin(w * TURN) * r);
    }, { rv: true }); // prettier-ignore
  K.bone('charm', null, top);
  K.bone('charm2', 'charm', top.clone().multiply(move(0, -0.034, 0)));
  K.at(top, () => {
    K.hang('charm', () => K.use({ c: [0.02, 0.02, 0.02], rough: 0.9 }, () => K.tube([[0, 0.012, 0], [0, -0.034, 0]], 0.0009, 5))); // prettier-ignore
    K.at(move(0, -0.034, 0), () =>
      K.hang('charm2', () => {
        K.use({ c: [0.02, 0.02, 0.02], rough: 0.9 }, () =>
          K.tube(
            [
              [0, 0, 0],
              [0, -0.075, 0],
            ],
            0.0009,
            5,
          ),
        );
        for (let i = 0; i < 7; i++) {
          const a = i * 2.05,
            y = -0.006 - i * 0.0042,
            c = Math.cos(a),
            s = Math.sin(a),
            l = 0.027 + 0.004 * Math.sin(i * 3);
          K.use({ c: i === 5 ? [0.35, 0.012, 0.006] : [0.035 + 0.012 * (i % 3), 0.17 + 0.03 * (i % 2), 0.012], rough: 0.28 }, () => // prettier-ignore
            K.tube(through([[c * 0.001, y, s * 0.001], [c * l * 0.4, y - 0.002, s * l * 0.4], [c * l * 0.8, y - 0.008, s * l * 0.8], [c * l, y - 0.017, s * l]], 2), (u) => lerp(0.0036, 0.0007, u ** 1.6), 7)); // prettier-ignore
        }
        K.use({ c: [0.62, 0.45, 0.02], rough: 0.4 }, () => K.at(move(0, -0.058, 0), () => ball(0.0145, 0.0185)));
        K.use({ c: [0.006, 0.006, 0.006], rough: 0.6 }, () => K.at(move(0, -0.081, 0), () => K.box([0.01, 0.007, 0.009], 0.003, 1))); // prettier-ignore
      }),
    );
  });
}
