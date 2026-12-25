// What both cars have inside, each in its own size and colours: steering wheel, dials, air vents, levers, seats, mirror, the shell round the windows.
// Frames: whatever the driver looks at stands in a frame with x to the right, y up and z towards them (`facing` in kit.mjs).
import { Matrix4 } from 'three';
import { DIGIT, cell } from '../../src/vehicle/dials.js';
import { LAMPS } from '../../src/vehicle/driver.js';
import { facing, KIND, TURN, arch, clamp, lerp, move, round, smooth, spin, v } from './kit.mjs';

// What things are made of. Colours are light, not sRGB
export const STUFF = {
  soft: { c: [0.0165, 0.0165, 0.018], rough: 0.78 }, // grained plastic
  hard: { c: [0.011, 0.011, 0.012], rough: 0.5 },
  gloss: { c: [0.006, 0.006, 0.007], rough: 0.14 },
  rubber: { c: [0.007, 0.007, 0.007], rough: 0.8 },
  hole: { c: [0.0015, 0.0015, 0.0016], rough: 1 },
  leather: { c: [0.014, 0.0135, 0.013], rough: 0.46 },
  satin: { c: [0.42, 0.43, 0.45], rough: 0.34, metal: 1 },
  chrome: { c: [0.72, 0.73, 0.76], rough: 0.12, metal: 1 },
  brass: { c: [0.72, 0.46, 0.13], rough: 0.24, metal: 1 },
  paint: { c: [1, 1, 1], rough: 0.22, paint: 1 },
  carpet: { c: [0.012, 0.012, 0.0135], rough: 1 },
  denim: { c: [0.02, 0.035, 0.075], rough: 0.95 },
};
// Points of a smooth line through `pts`, n on each piece
export const through = (pts, n = 4) => {
  const P = pts.map((p) => v(...p)),
    out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n,
        q = (p, r, s, u) => 0.5 * (2 * r + (s - p) * t + (2 * p - 5 * r + 4 * s - u) * t * t + (3 * r - p - 3 * s + u) * t ** 3); // prettier-ignore
      out.push(v(q(a.x, b.x, c.x, d.x), q(a.y, b.y, c.y, d.y), q(a.z, b.z, c.z, d.z)));
    }
  }
  return out;
};
// A bar from a to b with a cross-section of w by d; x of the section lies towards `side`
export const beam = (K, a, b, w, d, r = 0.006, side = [0, 0, 1], k = 2) => {
  const A = v(...a),
    z = v(...b).sub(A),
    l = z.length(),
    y = z.normalize().clone().cross(v(...side)).normalize(), // prettier-ignore
    x = y.clone().cross(z);
  K.at(new Matrix4().makeBasis(x, y, z).setPosition(A.addScaledVector(z, l / 2)), () => K.box([w, d, l], r, k));
};
const DULL = ['door', 'bless', 'gate']; // printed; everything else is lit from behind
export const face = (K, name, w, h, more) => K.use({ kind: KIND.FACE, slot: DULL.includes(name) ? 1 : 0, ...more }, () => K.sheet(w, h, cell[name])); // prettier-ignore
export const lamp = (K, name, size) => K.use({ kind: KIND.LAMP, slot: LAMPS.indexOf(name) }, () => K.sheet(size, size, cell[name === 'nitro' ? 'nos' : name])); // prettier-ignore
export const digit = (K, slot, w, tint = [1, 1, 1]) => K.use({ kind: KIND.DIGIT, slot, c: tint }, () => K.sheet(w, (w * DIGIT.h) / DIGIT.w, [DIGIT.x, DIGIT.y, DIGIT.x + DIGIT.w, DIGIT.y + DIGIT.h])); // prettier-ignore

// A dial with its ring and its needle. The needle is a bone with that name
export function dial(
  K,
  name,
  sheet,
  r,
  { needle = [1, 0.14, 0.03], ring = STUFF.satin, cap = STUFF.hard, seg = 36 } = {},
) {
  // prettier-ignore
  K.use({ kind: KIND.FACE, slot: 0 }, () => K.disc(r, cell[sheet], seg));
  K.use(ring, () => K.lathe([[r * 1.075, -0.004], [r * 1.075, 0.003], [r * 1.05, 0.0052], [r * 1.01, 0.0045], [r * 0.985, 0.0005]], seg)); // prettier-ignore
  K.bone(name, null, K.m.clone().multiply(move(0, 0, 0.0035)));
  K.hang(name, () =>
    K.at(move(0, 0, 0.0035), () => {
      const l = r * 0.86,
        b = r * 0.2,
        a = r * 0.034;
      K.use({ kind: KIND.GLOW, c: needle }, () =>
        K.at(spin('z', (225 * Math.PI) / 180 - Math.PI / 2), () => {
          const n = v(0, 0, 1),
            q = [[-a, -b], [a, -b], [a * 0.35, l], [-a * 0.35, l]].map(([x, y]) => K.corner(v(x, y, 0), n)); // prettier-ignore
          K.tri(q[0], q[1], q[2]);
          K.tri(q[0], q[2], q[3]);
        }),
      );
      K.use(cap, () => K.lathe([[r * 0.13, -0.001], [r * 0.13, 0.002], [r * 0.09, 0.0035], [0, 0.004]], 14)); // prettier-ignore
    }),
  );
}
// A round air vent whose slats can be seen, tilted by a
export function vent(K, r, { ring = STUFF.satin, slats = 5, tilt = 0.5, body = STUFF.hard, turn = 0 } = {}) {
  K.use(ring, () => K.lathe([[r * 1.2, -0.004], [r * 1.2, 0.004], [r * 1.14, 0.008], [r * 1.02, 0.0085], [r * 0.98, 0.004]], 30)); // prettier-ignore
  K.use(body, () =>
    K.lathe(
      [
        [r * 0.98, 0.004],
        [r * 0.96, -0.02],
      ],
      30,
    ),
  );
  K.use(STUFF.hole, () => K.at(move(0, 0, -0.02), () => K.disc(r * 0.98, undefined, 18)));
  K.at(spin('z', turn), () =>
    K.use(body, () => {
      for (let i = 0; i < slats; i++) {
        const y = ((i + 0.5) / slats - 0.5) * 2 * r * 0.9;
        K.at(move(0, y, -0.004).multiply(spin('x', tilt)), () => K.brick(2 * Math.sqrt(Math.max(0, (r * 0.97) ** 2 - y * y)), 0.0016, 0.013)); // prettier-ignore
      }
      K.box([0.004, r * 1.9, 0.006], 0.001, 1);
    }),
  );
}
// A square one
export function grille(K, w, h, { slats = 5, tilt = 0.55, frame = STUFF.hard, body = STUFF.hard } = {}) {
  const p = round(w, h, 0.006, 3);
  K.use(frame, () => K.sweep(p, [[0.007, -0.002], [0.007, 0.003], [0.005, 0.005], [0.0008, 0.0045], [0, 0.002]])); // prettier-ignore
  K.use(STUFF.hole, () => {
    K.sweep(p, [[0, 0.002], [0, -0.022]]); // prettier-ignore
    K.at(move(0, 0, -0.022), () => K.sheet(w, h));
  });
  K.use(body, () => {
    for (let i = 0; i < slats; i++) K.at(move(0, ((i + 0.5) / slats - 0.5) * h, -0.005).multiply(spin('x', tilt)), () => K.brick(w - 0.002, 0.0018, 0.014)); // prettier-ignore
    for (const x of [-0.25, 0.25]) K.at(move(x * w, 0, -0.009), () => K.brick(0.0016, h * 0.98, 0.012));
    K.at(move(0, 0, 0.001), () => K.box([0.012, 0.007, 0.01], 0.002, 1));
  });
}
// A knob to turn, with grooves and a mark
export function knob(K, r, high, { look = STUFF.hard, ring = STUFF.satin, mark = [0.8, 0.8, 0.8], a = 0.5 } = {}) {
  if (ring) K.use(ring, () => K.lathe([[r * 1.16, 0], [r * 1.16, 0.002], [r * 1.04, 0.003]], 24)); // prettier-ignore
  K.use(look, () => {
    K.surf(1, 40, (u, w) => {
      const q = r * (1 - 0.06 * u) * (Math.round(w * 40) % 2 ? 1 : 0.955);
      return v(Math.cos(w * TURN) * q, Math.sin(w * TURN) * q, u * high * 0.92);
    }, { rv: true, flip: true }); // prettier-ignore
    K.lathe([[r * 0.93, high * 0.92], [r * 0.86, high], [r * 0.7, high], [r * 0.6, high * 0.96], [0, high * 0.96]], 20); // prettier-ignore
  });
  K.use({ c: mark, rough: 0.5 }, () => K.at(spin('z', a).multiply(move(0, r * 0.78, high)), () => K.brick(r * 0.12, r * 0.42, 0.001))); // prettier-ignore
}
// A push button with something printed on it
export function button(K, w, h, sign, { look = STUFF.hard, high = 0.005, size = 0.78, r = 0.0025 } = {}) {
  K.use(look, () => K.pad(w, h, high, { r, e: 0.0014 }));
  if (sign) K.at(move(0, 0, high + 0.0003), () => face(K, sign, Math.min(w, h) * size, Math.min(w, h) * size));
}

// The steering wheel hangs on the bone 'wheel', its pad on 'horn'.
// s: { r, t (radius of the rim's tube), spokes: [[angle, width at the hub, width at the rim, thickness], ...], pad: { w, h, high, r }, band: colour at the top, look, spoke, stitch }
export function wheel(K, frame, s) {
  const N = 72,
    P = Array.from({ length: N }, (_, i) => v(Math.cos((i / N) * TURN) * s.r, Math.sin((i / N) * TURN) * s.r, 0)),
    at = (a) => Math.abs(((a + Math.PI) % TURN) - Math.PI);
  K.bone('wheel', null, frame);
  K.at(frame, () =>
    K.hang('wheel', () => {
      const thumb = (u) => Math.exp(-((at(u * TURN - 0.62) / 0.16) ** 2)) + Math.exp(-((at(u * TURN - Math.PI + 0.62) / 0.16) ** 2)); // prettier-ignore
      K.use(s.look ?? STUFF.leather, () =>
        K.tube(P, (u) => s.t * (1 + (s.rest ?? 0) * thumb(u)), 12, { closed: true }),
      );
      if (s.band)
        K.use(
          { c: s.band, rough: 0.5 },
          () =>
          K.tube(Array.from({ length: 5 }, (_, i) => {
            const a = Math.PI / 2 + (i / 4 - 0.5) * 0.15;
            return v(Math.cos(a) * s.r, Math.sin(a) * s.r, 0);
          }), s.t * 1.035, 12, { caps: false }), // prettier-ignore
        );
      if (s.stitch)
        K.use({ c: s.stitch, rough: 0.8 }, () => {
          // the seam on the inside of the rim, stitch by stitch
          for (let i = 0; i < 120; i++) {
            const a = (i / 120) * TURN;
            K.at(spin('z', a).multiply(move(s.r - s.t * 0.93, 0, s.t * 0.42)).multiply(spin('y', -0.45)), () => K.at(spin('x', 0.5), () => K.brick(0.0012, 0.0042, 0.0012))); // prettier-ignore
          }
        });
      for (const [a, w0, w1, d, look = s.spoke] of s.spokes)
        K.use(look, () => {
          const from = s.pad.w * 0.3,
            to = s.r - s.t * 0.4,
            n = 8;
          K.tube(Array.from({ length: n + 1 }, (_, i) => {
            const t = i / n,
              r = lerp(from, to, t);
            return v(Math.cos(a) * r, Math.sin(a) * r, lerp(s.pad.z + 0.004, 0, smooth(0, 0.9, t)));
          }), (u) => lerp(w0, w1, u) * (1 - 0.22 * Math.sin(Math.PI * u)), 10, { caps: false, flat: d }); // prettier-ignore
        });
      // the hub behind the pad
      K.at(move(0, 0, s.pad.z - 0.045), () => K.use(STUFF.hard, () => K.lathe([[0.034, -0.03], [0.046, 0.02], [0.046, 0.04]], 24))); // prettier-ignore
    }),
  );
  K.bone('horn', 'wheel', frame.clone().multiply(move(0, 0, s.pad.z)));
  K.at(frame.clone().multiply(move(0, 0, s.pad.z)), () =>
    K.hang('horn', () => {
      K.use(s.pad.look ?? STUFF.soft, () => K.pad(s.pad.w, s.pad.h, s.pad.high, { r: s.pad.r, e: 0.009, k: 6, steps: 4, dome: s.pad.dome ?? 0.006 })); // prettier-ignore
      s.pad.on?.();
    }),
  );
}
// The stalk of the headlamps, on this side of the column, and the one of the wipers on the other
export function stalks(K, frame, side, { reach = 0.15, up = 0.2, z = -0.052 } = {}) {
  for (const s of [side, -side]) {
    const y = v(s * Math.cos(up), Math.sin(up), 0.1).normalize(),
      z1 = v(0, 0, 1).addScaledVector(y, -y.z).normalize(),
      m = frame.clone().multiply(new Matrix4().makeBasis(y.clone().cross(z1), y, z1).setPosition(0, 0.012, z)),
      draw = () =>
        K.at(m, () => {
          K.use(STUFF.hard, () => {
            K.tube([[0, 0.03, 0], [0, 0.06, 0], [0, reach * 0.62, 0.002], [0, reach * 0.66, 0.002], [0, reach * 0.7, 0.002], [0, reach, 0.003]], (u) => (u < 0.5 ? 0.0052 : 0.0078), 10); // prettier-ignore
          });
          K.use(
            { c: [0.6, 0.62, 0.65], rough: 0.5 },
            () =>
            K.at(move(0, reach * 0.8, 0.003), () => K.at(spin('x', -Math.PI / 2), () => K.lathe([[0.00795, -0.0015], [0.00795, 0.0015]], 10))), // prettier-ignore
          );
        });
    if (s === side) {
      K.bone('stalk', null, m);
      K.hang('stalk', draw);
    } else draw();
  }
}
// The housing of the steering column, from the wheel to the dashboard
export function column(K, frame, deep) {
  K.at(frame.clone().multiply(move(0, -0.004, -0.05 - deep / 2)), () => K.use(STUFF.soft, () => K.box([0.092, 0.082, deep], 0.02, 2))); // prettier-ignore
}

// A seat with its middle at x (where the backrest meets the cushion), y (top of the cushion), z
export function seat(K, [x, y, z], s) {
  const {
    w = 0.5,
    deep = 0.5,
    high = 0.6,
    lean = 0.3,
    side = STUFF.leather,
    mid = STUFF.carpet,
    pipe,
    head = 0.16,
  } = s;
  const cushion = (l, wide, thick, bolster, look) => {
      // a cushion that lies in the frame: x across, y along it, z out of it. Bolsters along both sides, a few seams across
      const X = [0, 0.06, 0.14, 0.25, 0.3, 0.303, 0.33, 0.333, 0.42, 0.5, 0.6, 0.72, 0.86, 1].flatMap((q) => (q < 1 ? [q - 1, 1 - q] : [0])).sort((a, b) => a - b), // prettier-ignore
        nx = X.length - 1,
        ny = 12,
        wide01 = (u) => X[Math.round(u * nx)],
        f = (u, t, back) => {
          const a = wide01(u),
            e = Math.abs(a),
            q = t * 2 - 1,
            edge = Math.min(1, (1 - e) * 7) ** 0.5 * Math.min(1, (1 - Math.abs(q)) * 9) ** 0.5,
            seam = e < 0.58 ? 0.006 * Math.abs(Math.sin(t * Math.PI * 6)) ** 0.5 : 0,
            up = bolster * smooth(0.5, 0.82, e) + seam;
          return v((a * wide) / 2, t * l, back ? -thick : (thick * 0.4 + up) * edge - thick * 0.4);
        };
      K.surf(nx, ny, (u, t) => f(u, t), {
        more: (u) => {
          const e = Math.abs(wide01(u));
          return { c: e < 0.669 ? look.mid.c : pipe && e < 0.699 ? pipe : look.side.c };
        },
      });
      K.at(move(0, l / 2, -thick * 0.7), () => K.use(side, () => K.box([wide * 0.98, l * 0.98, thick * 0.62], 0.02, 2))); // prettier-ignore
    },
    look = { mid, side };
  K.use({ rough: 0.8 }, () => {
    // along +y of the frame is ahead for the cushion, up for the back
    K.at(new Matrix4().makeBasis(v(0, 0, 1), v(1, 0.09, 0).normalize(), v(-0.09, 1, 0).normalize()).setPosition(x, y, z), () => cushion(deep, w, 0.15, 0.045, look)); // prettier-ignore
    const up = v(-Math.sin(lean), Math.cos(lean), 0),
      out = v(Math.cos(lean), Math.sin(lean), 0);
    K.at(new Matrix4().makeBasis(v(0, 0, -1), up, out).setPosition(x + 0.02, y, z), () => {
      cushion(high, w * 0.98, 0.12, 0.055, look);
      if (head)
        K.at(move(0, high + 0.05 + head / 2, -0.035), () => {
          K.use(side, () => K.box([w * 0.52, head, 0.09], 0.035, 3));
          K.use(STUFF.chrome, () => {
            for (const q of [-0.055, 0.055]) K.tube([[q, -head / 2 - 0.07, 0], [q, -head / 2 + 0.01, 0]], 0.006, 8, { caps: false }); // prettier-ignore
          });
        });
    });
  });
}

// The shell. s: { side(y): how far the wall is from the middle, outline: [[x, y]...], windows: [[[x, y]...], ...], glass(y): how far the pane is }
export function sides(K, s) {
  for (const q of [1, -1]) {
    const at = ([x, y]) => v(x, y, q * s.side(y, x));
    K.use(s.look ?? STUFF.soft, () => K.plate(s.outline, s.windows, { place: at, flip: q > 0, fine: 0.13, more: s.more && ((p) => s.more(p)) })); // prettier-ignore
    for (const w of s.windows) {
      // the depth of the frame between the trim and the glass, then its rubber
      const n = w.length,
        area = w.reduce((a, p, i) => a + p[0] * w[(i + 1) % n][1] - p[1] * w[(i + 1) % n][0], 0),
        ring = area > 0 ? w : [...w].reverse();
      K.use(STUFF.hard, () => {
        for (let i = 0; i < n; i++) {
          const a = ring[i],
            b = ring[(i + 1) % n],
            c = [at(a), at(b), v(b[0], b[1], q * s.glass(b[1])), v(a[0], a[1], q * s.glass(a[1]))],
            m = v(-(b[1] - a[1]), b[0] - a[0], 0).normalize(),
            id = c.map((p) => K.corner(p, m));
          if (q > 0) {
            K.tri(id[0], id[1], id[2]);
            K.tri(id[0], id[2], id[3]);
          } else {
            K.tri(id[0], id[2], id[1]);
            K.tri(id[0], id[3], id[2]);
          }
        }
      });
      K.use(STUFF.rubber, () => K.tube(ring.map((p) => at(p).add(v(0, 0, -q * 0.002))), 0.007, 6, { closed: true })); // prettier-ignore
    }
  }
}
// How a mirror at this place has to stand so that the driver sees the street behind: half way between them and what is behind
export const turned = (at, eye, down = 0.035) => {
  const a = v(...eye).sub(v(...at)).normalize(); // prettier-ignore
  return a.add(v(-1, -down, 0).normalize()).toArray();
};
// A mirror outside, for a car whose own one looks bad from so near: a painted box round the glass on an arm. at: the middle of the glass on the right side
export function outside(K, at, eye, { w = 0.17, h = 0.12, deep = 0.085, arm }) {
  for (const s of [1, -1]) {
    const here = [at[0], at[1], at[2] * s];
    K.at(facing(here, [-1, 0.03, -0.2 * s]), () => {
      const p = round(w, h, h * 0.24, 6);
      K.use({ paint: 1, rough: 0.3 }, () => {
        K.sweep(p, [[-0.05, -deep], [-0.03, -deep * 0.96], [-0.012, -deep * 0.74], [-0.002, -deep * 0.36], [0, -0.012]]); // prettier-ignore
        K.lid(p, -0.05, -deep, { flip: true });
      });
      K.use(STUFF.hard, () => K.sweep(p, [[0, -0.012], [0.0005, 0], [-0.003, 0.0035], [-0.0075, 0.002], [-0.0085, -0.009]])); // prettier-ignore
    });
    K.at(facing(here, turned(here, eye)), () => K.at(move(0, 0, -0.002), () => K.use({ kind: KIND.MIRROR, slot: 1 }, () => K.lid(round(w - 0.014, h - 0.014, h * 0.2, 6), 0, 0, { uv: [0, 0, 1, 1] })))); // prettier-ignore
    K.use(STUFF.hard, () =>
      K.tube(
        arm.map(([x, y, z]) => [x, y, z * s]),
        0.019,
        10,
        { flat: 0.8 },
      ),
    );
  }
}
// The middle mirror and its foot. at: middle of the glass; look: what it looks at, towards the driver
export function mirror(K, frame, { w = 0.24, h = 0.062, foot }) {
  K.at(frame, () => {
    const p = round(w, h, h * 0.42, 6);
    K.use(STUFF.soft, () => {
      K.sweep(p, [[-0.012, -0.026], [0, -0.012], [0, 0.002], [-0.004, 0.0035], [-0.0055, 0.001]]); // prettier-ignore
      K.lid(p, -0.012, -0.026, { flip: true });
    });
    K.use({ kind: KIND.MIRROR }, () => K.lid(p, -0.005, 0.0012, { uv: [0, 0, 1, 1] }));
    K.at(move(0, -h / 2 - 0.006, -0.012), () => K.use(STUFF.hard, () => K.box([0.014, 0.012, 0.012], 0.003, 1)));
  });
  K.use(STUFF.hard, () => K.tube([v(0, 0, -0.026).applyMatrix4(frame), v(...foot)], 0.007, 8));
}
// The two legs in jeans, mostly in the dark
export function legs(K, hip, knee, foot) {
  for (const s of [-1, 1])
    K.use(
      STUFF.denim,
      () =>
      K.tube(through([[hip[0], hip[1], hip[2] + s * 0.09], [lerp(hip[0], knee[0], 0.6), lerp(hip[1], knee[1], 0.7) + 0.01, knee[2] + s * 0.105], [knee[0], knee[1], knee[2] + s * 0.12], [lerp(knee[0], foot[0], 0.5), lerp(knee[1], foot[1], 0.45), knee[2] + s * 0.115], [foot[0], foot[1], foot[2] + s * 0.1]], 4), (u) => lerp(0.082, 0.052, u) * (1 + 0.03 * Math.sin(u * 31)), 14), // prettier-ignore
    );
}
export const pedals = (K, x, y, z) => {
  for (const [dz, w, h] of [
    [-0.12, 0.05, 0.05],
    [0, 0.065, 0.05],
    [0.11, 0.045, 0.12],
  ])
    // prettier-ignore
    K.at(move(x, y, z + dz).multiply(spin('z', 0.6)), () => {
      K.use(STUFF.satin, () => K.box([0.008, h, w], 0.003, 1));
      K.use(STUFF.rubber, () => {
        for (let i = -1; i <= 1; i++) K.at(move(-0.005, (i * h) / 3.4, 0), () => K.box([0.004, h * 0.12, w * 0.8], 0.001, 1)); // prettier-ignore
      });
    });
};
// The lever between the seats lies along -z of its frame
export function handbrake(K, frame, { long, button = STUFF.chrome }) {
  K.at(frame.clone().multiply(move(0, -0.045, -0.02)), () =>
    K.use(STUFF.hard, () => K.box([0.05, 0.07, 0.12], 0.015, 2)),
  );
  K.bone('handbrake', null, frame);
  K.at(frame, () =>
    K.hang('handbrake', () => {
      K.use(STUFF.hard, () =>
        K.tube(
          [
            [0, -0.01, 0.02],
            [0, 0.002, -0.05],
            [0, 0.01, -0.12],
          ],
          0.0085,
          8,
          { caps: false },
        ),
      );
      K.use(STUFF.leather, () => K.tube([[0, 0.009, -0.11], [0, 0.0105, -0.13], [0, 0.0125, -0.18], [0, 0.0145, -long + 0.004], [0, 0.0147, -long]], (u) => 0.0155 + 0.0015 * Math.sin(u * Math.PI), 12)); // prettier-ignore
      K.use(button, () =>
        K.tube(
          [
            [0, 0.0148, -long],
            [0, 0.015, -long - 0.013],
          ],
          0.006,
          8,
        ),
      );
    }),
  );
}
// A glass of cutting chai in a ring
export function cup(K) {
  K.at(spin('x', -Math.PI / 2), () => {
    K.use(STUFF.hard, () => K.lathe([[0.046, -0.03], [0.046, 0.012], [0.042, 0.016], [0.037, 0.012], [0.036, -0.03]], 24)); // prettier-ignore
    K.use({ c: [0.36, 0.13, 0.035], rough: 0.12 }, () => K.surf(5, 28, (u, w) => {
      const r = lerp(0.0215, 0.029, u) * (Math.round(w * 28) % 2 ? 1 : 0.955);
      return v(Math.cos(w * TURN) * r, Math.sin(w * TURN) * r, lerp(-0.02, 0.05, u));
    }, { rv: true, flip: true })); // prettier-ignore
    K.use({ c: [0.45, 0.46, 0.47], rough: 0.05 }, () => K.lathe([[0.029, 0.05], [0.031, 0.066], [0.0298, 0.067], [0.028, 0.051]], 28)); // prettier-ignore
    K.use({ c: [0.4, 0.17, 0.055], rough: 0.25 }, () => K.lathe([[0.0285, 0.051], [0, 0.0515]], 20)); // prettier-ignore
  });
}
export { KIND, TURN, arch, cell, clamp, lerp, move, round, smooth, spin, v };
