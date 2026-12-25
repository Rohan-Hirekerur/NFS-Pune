// How the hands hold what is in the car: where the wrist is when they do, and how far each finger bends. The driver (src/vehicle/driver.js) goes from one to the other.
import { Matrix4 } from 'three';
import { FINGERS } from '../../src/vehicle/driver.js';
import { ARM, JOINTS, angles, arm, close, posed, readHand } from './hands.mjs';
import { move, spin, v } from './kit.mjs';
const PALM = [0, -0.017, -0.084], // where the palm is, in the frame of the wrist: a bar lies that far below plus its radius
  D = Math.PI / 180,
  basis = (x, y, z) => new Matrix4().makeBasis(v(...x), v(...y), v(...z)),
  other = (s) => (s === 'L' ? 1 : -1);
const OPEN = { index: [3, 12, 14, 8], middle: [0, 14, 16, 8], ring: [4, 16, 18, 10], pinky: [9, 16, 20, 10], thumb: [[0, 0, 0], [4], [6]] }, // prettier-ignore
  POINT = { index: [0, 14, 12, 6], middle: [0, 62, 84, 44], ring: [1, 68, 86, 46], pinky: [3, 70, 84, 44], thumb: [[20, -8, 10], [26], [30]] }, // prettier-ignore
  FLAT = { index: [4, 4, 8, 4], middle: [0, 4, 8, 4], ring: [4, 6, 10, 6], pinky: [10, 8, 12, 8], thumb: [[0, 0, 0], [2], [4]] }, // prettier-ignore
  HOOK = { index: [2, 30, 34, 18], middle: [0, 36, 40, 20], ring: [2, 40, 44, 24], pinky: [5, 40, 46, 26], thumb: [[6, 0, 0], [12], [14]] }; // prettier-ignore

// K: the kit with the car in it. c: what the car said about itself. Puts the arms in and returns the rig for the driver
export function rigOf(K, c, look) {
  const hands = { L: readHand('L'), R: readHand('R') };
  for (const s of ['L', 'R']) arm(K, s, hands[s], look);
  const rest = (n) => K.bones.get(n).m.clone(),
    poses = {},
    pose = (name, f) =>
      (poses[name] = Object.fromEntries(['L', 'R'].map((s) => [s, angles(s, f(s)).map((a) => +a.toFixed(4))]))),
    tip = (s, name, finger) => v().setFromMatrixPosition(posed(hands[s], poses[name][s])[`${finger} tip`]);

  // --- the rim. Its frame: x outwards, y along the rim against the clock, z to the driver. The palm lies on it from outside and behind, the fingers go round it
  const { tube, radius, grip } = c.wheel,
    alpha = 36 * D,
    beta = 17 * D,
    rim = {},
    bars = {};
  for (const s of ['L', 'R']) {
    const q = other(s),
      m = basis([0, -1, 0], [1, 0, 0], [0, 0, 1])
        .multiply(spin('x', alpha))
        .multiply(spin('y', -q * beta))
        .multiply(move(-PALM[0], -PALM[1] + tube * 0.92, -PALM[2]));
    rim[s] = m;
    const u = m.clone().invert();
    bars[s] = { p: v(0, 0, 0).applyMatrix4(u), d: v(0, 1, 0).transformDirection(u), r: tube }; // prettier-ignore
  }
  const hold = { spread: { index: 3, middle: 0, ring: 1, pinky: 3 }, thumb: c.thumb ?? [[18, 2, 4], [14, 0, 0], [12]] };
  pose('rim', (s) => close(hands[s], s, bars[s], hold));
  pose('open', () => OPEN);
  pose('point', () => POINT);
  pose('flat', () => FLAT);
  pose('hook', () => HOOK);
  // the right thumb comes over to the red button: the angles that bring it a little inside the rim, found by trying
  const held = close(hands.R, 'R', bars.R, hold),
    where = (thumb) => v().setFromMatrixPosition(posed(hands.R, angles('R', { ...held, thumb }))['thumb tip']).applyMatrix4(rim.R), // prettier-ignore
    goal = v(-0.042, 0.02, 0.014);
  let press = hold.thumb,
    best = 1e9;
  for (let x = -20; x <= 50; x += 5)
    for (let y = -40; y <= 40; y += 8)
      for (let z = -20; z <= 20; z += 10)
        for (let k = 0; k <= 45; k += 9) {
          const t = [[x, y, z], [k], [k * 0.8]],
            d = where(t).distanceTo(goal) + (Math.abs(x) + Math.abs(y) + Math.abs(z)) * 1.2e-4;
          if (d < best) [best, press] = [d, t];
        }
  pose('thumb', (s) => ({ ...close(hands[s], s, bars[s], hold), thumb: press }));

  // --- a ball under the palm, a bar in the fist
  const over = (r) => ({ p: v(0, PALM[1] - r, PALM[2] - 0.004), d: v(1, 0, 0), r });
  pose('knob', (s) => close(hands[s], s, over(c.knob.r), { spread: { index: 6, middle: 0, ring: 4, pinky: 9 }, thumb: [[14, -6, 6], [26], [26]], most: [70, 70, 45] })); // prettier-ignore
  pose('bar', (s) => close(hands[s], s, over(c.brake.r), { spread: { index: 2, middle: 0, ring: 1, pinky: 3 }, thumb: [[26, 0, 0], [30], [24]] })); // prettier-ignore

  const targets = {},
    target = (name, bone, how, f) => (targets[name] = { bone, pose: how, m: Object.fromEntries(['L', 'R'].map((s) => [s, f(s, other(s)).toArray().map((a) => +a.toFixed(5))])) }); // prettier-ignore
  target('gear', 'lever', 'knob', (s, q) =>
    move(...c.knob.at)
      .multiply(spin('y', q * 0.12))
      .multiply(spin('x', -0.5))
      .multiply(spin('z', q * -0.18))
      .multiply(move(0, -PALM[1] + c.knob.r * 0.86, -PALM[2])),
  );
  target('brake', 'handbrake', 'bar', (s) =>
    move(...c.brake.at)
      .multiply(s === 'L' ? basis([0, 0, -1], [0, 1, 0], [1, 0, 0]) : basis([0, 0, 1], [0, 1, 0], [-1, 0, 0]))
      .multiply(spin('z', other(s) * 0.12))
      .multiply(move(0, -PALM[1] + c.brake.r * 0.9, -PALM[2])),
  );
  for (const n of ['next', 'before'])
    target(n, n, 'point', (s, q) => {
      const m = spin('y', q * -0.3)
          .multiply(spin('x', -0.32))
          .multiply(spin('z', q * -0.45)),
        t = tip(s, 'point', 'index');
      return move(0, 0, 0.0135)
        .multiply(m)
        .multiply(move(-t.x, -t.y, -t.z));
    });
  target('horn', 'horn', 'flat', (s, q) =>
    move(q * -0.012, -0.006, c.horn ?? 0.036)
      .multiply(spin('z', q * -0.42))
      .multiply(spin('x', 66 * D))
      .multiply(move(0, 0.026, 0.056)),
  );
  // the stalk: the hand stays where it is and the long fingers go round behind the rim. Its frame (y along the stalk, z to the driver) lies like the hand that is beside it
  target('stalk', 'stalk', 'hook', (s) => {
    const t = tip(s, 'hook', 'index');
    return move(-0.004, c.reach - 0.004, -0.011)
      .multiply(spin('x', -0.06))
      .multiply(move(-t.x, -t.y, -t.z));
  });

  return {
    poses,
    targets,
    rim: Object.fromEntries(['L', 'R'].map((s) => [s, rim[s].toArray().map((a) => +a.toFixed(5))])),
    fingers: Object.fromEntries(FINGERS.map((f) => [f, JOINTS[f]])),
    wheel: { radius, grip },
    dials: c.dials,
    stalk: c.stalk,
    pull: c.pull,
    arm: ARM,
    shoulder: c.shoulder,
    // where the right thumb ends, in the frame of the wheel at rest: the button for the nitrous oxide goes there
    press: (() => {
      const m = spin('z', grip)
        .multiply(move(radius, 0, 0))
        .multiply(rim.R);
      return tip('R', 'thumb', 'thumb').applyMatrix4(m).toArray();
    })(),
    bones: () => [...K.bones.values()].map((b) => ({ name: b.name, parent: b.parent ? K.bones.get(b.parent).i : -1, m: rest(b.name).toArray().map((a) => +a.toFixed(6)) })), // prettier-ignore
  };
}
