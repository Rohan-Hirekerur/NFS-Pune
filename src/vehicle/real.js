// Realistic driving: four wheels, each with its own load, speed and slip, on wet asphalt. The body leans and dives on its springs, and the load on the wheels
// follows it a little later: that delay is what makes the weight felt. The helpers (ABS, traction and stability control) work out what a tyre can take, so they
// hold it there instead of hunting around it. The hands are filtered, so that a thumb or a key can drive.
// Wheels in the order front left, front right, rear left, rear right.
import { G, RPM, clamp, lerp, torque, scale, revs, gearbox, limiter, breath, keep, settle } from './engine.js';
// What the cars are like in this mode, over what stands in cars.js for the arcade one. Masses in kg, lengths in metres, forces in N.
const SHEET = {
  any: {
    peakTorque: 330,
    gears: [3.35, 2.18, 1.6, 1.24, 1.0, 0.82],
    final: 4.1,
    shiftHigh: 6900,
    drag: 0.575,
    roll: 170,
    nitroForce: 3000,
    track: 1.58,
    height: 0.47 /* of the centre of gravity */,
    grip: 0.98,
    lift: 0.55 /* downforce at 1 m/s; it grows with the square of the speed */,
    rear: 0.65 /* share of the engine that goes to the rear wheels */,
    shifts: 0 /* and how much of that the setting between grip and drift moves, for a car too weak to slide on its throttle otherwise */,
    stiffF: 0.52 /* share of the load moving sideways that the front wheels take: more makes the front give way first */,
    gripR: 1.03 /* rear tyres against the front ones */,
    lean: 2.3 /* degrees for each g */,
    dive: 1.3,
    hz: 2.1 /* how fast the body swings */,
    damp: 0.62,
    brakes: 1.12 /* what they can hold, as a share of the weight */,
    brakeF: 0.73,
    lazy: 48 /* Nm with which the engine holds the car back at 5000 revs */,
    lock: 0.3 /* how much of the pull the differential can move from one wheel to the other */,
    wide: 0.12 /* slip angle at which a tyre is at its best, radians */,
    turn: 0.24 /* how much more the tyres hold sideways in a bend with the wheel fully turned; a slide knows nothing of it */,
    hands: 2.7 /* how fast the wheel can be turned, full locks each second */,
    angle: [13, 34] /* the Drift button: how far the car stands across with the wheel straight, and fully turned */,
    kick: 1.9 /* and how hard it may let the clutch bite, as a multiple of what the engine gives */,
    feeds: 1.15 /* the same while the drift goes on: a weak engine needs more to keep the wheels spinning */,
  },
  retro: {
    peakTorque: 218,
    gears: [3.72, 2.4, 1.77, 1.3, 1.0],
    final: 3.25,
    shiftHigh: 6900,
    drag: 0.46,
    roll: 160,
    nitroForce: 2300,
    track: 1.4,
    height: 0.52,
    grip: 0.89,
    lift: 0.25,
    rear: 1,
    stiffF: 0.53,
    gripR: 1.04,
    lean: 4,
    dive: 2,
    hz: 1.6,
    damp: 0.5,
    brakes: 1.02,
    brakeF: 0.725,
    lazy: 85,
    lock: 0.4,
    wide: 0.14,
    turn: 0.24,
    angle: [15, 40],
    kick: 2.2,
  },
  // a diesel that has done its work at 3500 revs, high on soft springs, and pulled out of a bend by all four wheels
  maval: {
    peakTorque: 415,
    gears: [3.9, 2.3, 1.55, 1.16, 0.92, 0.76],
    final: 3.9,
    shiftHigh: 3900,
    drag: 0.86,
    roll: 300,
    nitroForce: 4000,
    track: 1.58,
    height: 0.72,
    grip: 0.845,
    lift: 0.45,
    rear: 0.55,
    shifts: 0.25,
    stiffF: 0.58,
    gripR: 1.05,
    lean: 6,
    dive: 3.2,
    hz: 1.25,
    damp: 0.5,
    brakes: 0.98,
    brakeF: 0.79,
    lazy: 80,
    lock: 0.5,
    wide: 0.16,
    turn: 0.32,
    hands: 2.1,
    angle: [14, 35],
    kick: 2.6,
    feeds: 1.3,
  },
};
const LONG = 0.1 /* slip along the wheel at which a tyre is at its best */,
  // The tyre: best at a slip of 1, nine tenths of that at half the slip, and falling gently to four fifths when the wheel stands still
  C = 1.47,
  B = 1.81,
  CB = C * B,
  WHEEL = 1.1 /* inertia of one wheel */,
  ENGINE = 0.13 /* and of the engine, before the gears make it heavier */,
  FLOOR = 2 /* m/s: slower than this, slip is measured as if it were this fast, which keeps a standing car calm */,
  MAXLOCK = 0.62,
  EDGE = 0.87 /* without ABS: up to here on the pedal the foot holds the wheels short of locking */,
  TRAIL = 0.5 /* on the brakes the tyres hold a little more still, as a share of `turn` */,
  // what a slide slows the car by at least, as a share of its grip: feet off, with the handbrake, and on the brake
  SCRUB = [0.55, 0.65, 0.82];
const pull = (s) => (s < 1e-3 ? CB : Math.sin(C * Math.atan(B * s)) / s);
const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
export function prepare(k, tune) {
  Object.assign(k, SHEET.any, SHEET[k.id]);
  const b = tune.balance / 5,
    s = tune.steering / 5,
    d = tune.downforce / 5,
    L = k.a + k.b,
    W = k.mass * G;
  return {
    L,
    W,
    loadF: (W * k.b) / L,
    loadR: (W * k.a) / L,
    x: [k.a, k.a, -k.b, -k.b],
    y: [-k.track / 2, k.track / 2, -k.track / 2, k.track / 2],
    lean: k.lean / 57.3 / G,
    dive: k.dive / 57.3 / G,
    springs: (2 * k.damp) / (k.hz * 2 * Math.PI),
    stiffF: k.stiffF - 0.11 * b,
    muF: k.grip,
    muR: k.grip * (k.gripR - 0.055 * b),
    rear: k.rear + k.shifts * b,
    brakeF: k.brakeF - 0.04 * b,
    lock: clamp(k.lock + 0.25 * b, 0.05, 0.8),
    lift: k.lift + (d > 0 ? 1.1 : k.lift) * d,
    drag: k.drag * (1 + 0.14 * d),
    hands: k.hands * 1.5 ** s /* full locks each second */,
    reach: k.wide * (0.75 + 0.2 * s),
    low: (k.angle[0] * (1 + 0.2 * b)) / 57.3,
    high: Math.min(
      0.69,
      (k.angle[1] * (1 + 0.2 * b)) / 57.3,
    ) /* no further than the front wheels can steer against it */,
    turn: k.turn * (1 - 0.5 * Math.max(0, b)) /* set up to slide, a car lets go sooner */,
    whirl: 3.6 /* slip of the rear wheels in a led drift with the wheel straight */,
    traction: tune.traction,
    abs: tune.abs === 'on',
    // How far the car may stand across the road before the stability control steps in. Who asks for wheelspin gets a little more room.
    esc: tune.stability === 'on' ? { on: 0.125, sport: 0.18, off: 0.25 }[tune.traction] * (1 + 0.15 * b) : 0,
  };
}
export function start(car) {
  const k = car.k,
    w = car.vf / k.wheelR;
  car.real = {
    w: [w, w, w, w] /* turning speed, rad/s */,
    ax: 0,
    ay: 0,
    grab: 1 /* how far the clutch has closed after a change of gear */,
    back: false,
    rest: 0,
    dir: 0 /* the way a drift led by the button turns, 0 when there is none */,
    out: 0 /* seconds for which such a drift is still being caught */,
    kick: 0,
    turn: 0 /* what the tyres hold sideways beyond the truth just now, as a share */,
    clean: 1 /* 0 in a slide, and back to 1 after it */,
    tail: 0 /* the turning force of the rear wheels, Nm */,
    nose: 1 /* what the front wheels can hold, N */,
    lever: false,
    both: false,
    esc: 0,
    tc: 0,
    abs: 0,
    scrub: 0 /* what a slide costs on top of what the tyres do, as a share of the weight */,
    load: [0, 0, 0, 0],
    slip: [0, 0, 0, 0],
  };
  if (car.manual) return keep(car);
  car.gear = 1;
  while (car.gear < k.gears.length && revs(car, Math.abs(car.vf)) > k.shiftHigh * 0.75) car.gear++;
}
export function step(car, dt, input) {
  const k = car.k,
    m = car.m,
    q = car.real,
    vf = car.vf,
    vr = car.vr,
    r = car.r,
    R = k.wheelR,
    sp = Math.abs(vf),
    v = Math.hypot(vf, vr),
    both = !!(input.handbrake && input.drift);
  // The touch screen has one button for the handbrake and for drifting. Pressed when slow with the wheel fully turned, it is the handbrake.
  if (both && !q.both) q.lever = v < 12.5 && Math.abs(input.steer) > 0.8;
  q.both = both;
  const hb = input.handbrake && (!both || q.lever) ? 1 : 0;
  // The automatic goes into reverse after the car has stood on the brake for a moment, and back when the throttle is pressed.
  q.rest = v < 0.5 && input.brake > 0.1 ? q.rest + dt : 0;
  if (q.rest > 0.15 && input.throttle < 0.1) q.back = true;
  if (input.throttle > 0.1 || vf > 1) q.back = false;
  const reversing = q.back && input.brake > 0.1,
    standing = v < 0.4 && input.throttle < 0.02 && !reversing,
    // the throttle stops a car that rolls backwards before it drives off
    halt = vf < -0.5 && vf > -13 && Math.abs(vr) < -vf * 0.6 && input.throttle > 0.1,
    // A key and a thumb on glass cannot press a little less, so without ABS their brake ends where the wheels would lock
    foot = halt ? input.throttle : input.blunt && !m.abs ? Math.min(input.brake, EDGE) : input.brake;

  // The hands. Full steer asks for the slip at which the front tyres are at their best plus a little, and for the angle of the bend itself.
  const mu = m.muF * (1 - 0.36 * car.offroad),
    beta = v > 3 && vf > 0 ? Math.atan2(vr, vf) * Math.min(1, (v - 3) / 4) : 0,
    lock = Math.min(0.45, m.reach + Math.atan((m.L * mu * (1 + q.turn) * G) / Math.max(v * v, 1))),
    // In a slide the wheel turns by itself to where the car is going: part of the way while it is held, nearly all of it when it is let go. The small
    // angles of a fast bend are left alone.
    loose = (1 - Math.abs(input.steer)) ** 2,
    own = (beta * beta * beta * (0.72 + 0.35 * q.esc)) / (beta * beta + 0.03),
    // small movements count a little more than their share, or a tap on a key would do nothing
    ask = input.steer * (1 + 0.3 * (1 - input.steer * input.steer)),
    aim = clamp(ask * lock + lerp(own, beta * 0.85, loose), -MAXLOCK, MAXLOCK),
    counter = (aim - car.steer) * beta > 0 && Math.abs(beta) > 0.08,
    hand = m.hands * (counter ? 0.45 + Math.abs(beta) : Math.abs(aim) < Math.abs(car.steer) ? lock * 1.4 : lock) * dt;
  // The Drift button is a skilled driver: a kick of the clutch breaks the rear loose, and then the front wheels point where the front axle goes and lean on the
  // road only as much as they can hold. The wheel says how far across, the right foot keeps the rear spinning. Let go, and the same driver catches the car.
  const turned = v > 1 ? Math.atan2(vr, vf) : 0;
  if (input.drift && !hb && v > 5 && vf > 0) {
    const s = Math.sign(input.steer);
    if ((!q.dir && Math.abs(input.steer) > 0.1) || input.steer * q.dir < -0.5) {
      q.dir = !q.dir && Math.abs(turned) > 0.15 ? -Math.sign(turned) : s;
      q.kick = 1;
    }
    if (q.out < 0.8) q.kick = 1;
    q.out = q.dir ? 0.8 : 0;
  } else if (
    !q.dir &&
    m.esc &&
    !hb &&
    v > 6 &&
    vf > 0 &&
    Math.abs(turned) > 0.2 &&
    input.steer * Math.sign(turned) > -0.06
  ) {
    // A slide that began by itself, and a wheel held straight or against it: the driver has had enough of it, and the stability control sees that too
    q.dir = -Math.sign(turned);
    q.out = 0.79;
  } else if (q.dir && ((q.out -= dt) <= 0 || Math.abs(turned) < 0.05 || v < 4 || vf < 0 || hb)) q.dir = 0;
  const led = q.dir !== 0,
    lets = led && q.out < 0.8,
    into = input.steer * q.dir,
    far = lets ? 0 : into > 0 ? lerp(m.low, m.high, into) : m.low * (1 + into * 2),
    // how far the car is from the angle asked for, and how fast it gets there
    short = led ? far + turned * q.dir : 0,
    opens = led ? (r - q.ay / Math.max(v, 5)) * q.dir : 0;
  if (led) {
    // the turning force that the angle asks for, less what the rear wheels do already, is for the front wheels to make
    const wish = k.inertia * (far > 0 || lets ? 26 * short - 9 * opens : 0) - q.tail * q.dir,
      share = clamp(wish / (k.a * Math.max(1, q.nose)), -0.97, 0.97),
      lean = (Math.tan(Math.asin(share) / C) / B) * k.wide,
      go = clamp(Math.atan2(vr + k.a * r, vf) + q.dir * lean, -MAXLOCK, MAXLOCK);
    // on the way out the hands take over again as the car comes straight
    car.steer += clamp(
      lerp(go, aim, lets ? clamp(1.4 - Math.abs(turned) / 0.07, 0, 1) : 0) - car.steer,
      -6 * dt,
      6 * dt,
    );
  } else car.steer += clamp(aim - car.steer, -hand, hand);
  // Wet tyres take a street corner of 10 m no faster than 30 km/h, which is true and hardly to be driven. So the further the wheel is turned, the more all
  // four hold sideways, and on the brakes a little more still. All four alike: the balance stays, small movements stay calm. A slide is on the plain tyres
  // at once and gets the rest back little by little, so that it goes and ends as if there was no such thing.
  const reach = Math.abs(input.steer),
    clean = led || hb ? 0 : 1 - clamp(Math.abs(car.slipR) / k.wide - 1.5, 0, 1),
    // at the pace of a tight corner nothing is at its limit, and a key that is tapped there would only throw the car from side to side
    more = m.turn * clamp((v - 5.5) / 4, 0, 1) * (reach * reach + TRAIL * foot * reach);
  q.clean = Math.min(clean, q.clean + dt / 0.7);
  // it goes slower than it comes, because a car that has let go of the wheel is still in its bend
  q.turn = Math.min(q.turn + (more - q.turn) * ease(dt, more > q.turn ? 12 : 3), m.turn * (1 + TRAIL) * q.clean);
  const cs = Math.cos(car.steer),
    sn = Math.sin(car.steer);

  // The load on each wheel: what the springs and dampers pass on, so it follows the body and not the pedal. A quarter goes straight through the suspension arms.
  const side =
      (clamp(-(car.sway.roll + m.springs * car.sway.rollV) / m.lean, -11, 11) * 0.75 + q.ay * 0.25) / (1 + q.turn),
    along = clamp((car.sway.pitch + m.springs * car.sway.pitchV) / m.dive, -11, 11) * 0.75 + q.ax * 0.25,
    air = m.lift * v * v,
    moved = (k.mass * k.height * along) / m.L,
    front = clamp(m.loadF + air * 0.45 - moved, 0, m.W + air),
    rear = m.W + air - front,
    over = (k.mass * k.height * side) / k.track,
    overF = clamp(over * m.stiffF, -front / 2, front / 2),
    overR = clamp(over * (1 - m.stiffF), -rear / 2, rear / 2),
    N = q.load;
  N[0] = front / 2 + overF;
  N[1] = front / 2 - overF;
  N[2] = rear / 2 + overR;
  N[3] = rear / 2 - overR;

  // Stability control: looks at how far the car stands across its way and how fast that grows, takes the throttle back and brakes the outer front wheel.
  const grows = v > 2.5 ? (car.ay / v - r) * Math.sign(beta) : 0,
    want =
      m.esc && v > 2.5 && !hb && (!led || lets)
        ? clamp((Math.abs(beta) + 0.22 * Math.max(-1, grows) - m.esc) * 9, 0, 1)
        : 0;
  q.esc += (want - q.esc) * ease(dt, 30);
  const outer = vr < 0 ? 0 : 1; // not by beta, which is 0 when the car stands fully across its way

  // Engine and gearbox
  const w = q.w,
    wheels = (((w[0] + w[1]) * (1 - m.rear) + (w[2] + w[3]) * m.rear) / 2) * R,
    ratio = k.gears[car.gear - 1] * k.final,
    turns = scale(k),
    turning = Math.max(0, wheels / R) * RPM * ratio,
    // the clutch slips until the wheels have caught up with the engine. Who drives off in a high gear by hand gets few revs, and a lazy engine
    slips = car.manual ? lerp(k.idle, 4200 * turns, (k.gears[car.gear - 1] / k.gears[0]) ** 2) : 4200 * turns,
    launch = lerp(k.idle, slips, input.throttle),
    slipping = turning < launch;
  q.grab = car.shift > 0 ? 0 : Math.min(1, q.grab + dt * 9);
  const heard = Math.max(car.shift > 0 ? car.rpm : 0, turning, slipping ? launch : 0);
  // held on the brake or the handbrake, the engine runs free
  const free = (hb || input.brake > 0.5) && v < 2;
  car.rpm +=
    (Math.min(free ? lerp(k.idle, k.redline * 1.05, input.throttle) : heard, k.redline + 150) - car.rpm) *
    ease(dt, free ? 4 : 18);
  // Nobody changes down in the middle of a slide, or up because the wheels are spinning: then the engine runs into its limiter.
  if (Math.abs(beta) > 0.2) car.held = Math.max(car.held, 0.35);
  gearbox(
    car,
    dt,
    input,
    Math.max(v, Math.min(wheels, v * 1.3 + 2)),
    input.brake > 0.1 || hb || Math.abs(beta) > 0.14 || car.wheelspin > 0.15,
  );
  const cut = car.manual ? limiter(car, turning) : clamp((k.redline * 1.01 - turning) / (k.redline * 0.03), 0, 1),
    throttle = input.throttle * (1 - q.esc);
  let engine = k.peakTorque * torque(Math.max(turning, launch), k.curve) * throttle * cut * ratio * 0.88;
  if (car.manual) engine *= breath(car, Math.max(turning, launch));
  // Off the throttle the engine holds the car back, less so on the brakes, when the clutch opens.
  if (turning > k.idle)
    engine -=
      (1 - input.throttle) *
      (1 - 0.6 * input.brake) *
      k.lazy *
      (0.3 + (0.7 * turning) / (5000 * turns)) *
      ratio *
      Math.min(1, turning / k.idle - 1);
  engine *= halt ? 0 : q.grab * (1 - hb);
  if (led && !lets && engine > 0) {
    // the kick: for a moment the flywheel gives more than the engine, and half a throttle is enough for it
    q.kick = Math.max(0, q.kick - dt / 0.7);
    engine *= clamp(k.feeds + short * 5 - opens * 0.6, 0.3, k.kick + 1.5 * q.kick) * lerp(1.7, 1, input.throttle);
  }
  const back = led && !lets ? 1 : m.rear;
  if (car.boosting) engine += k.nitroForce * R * cut * (1 - q.esc) * (1 - hb);
  if (reversing) engine = -3600 * input.brake * R * clamp((11.4 + vf) * 1.5, 0, 1);
  const spun = WHEEL + (slipping || hb ? 0 : (ENGINE * ratio * ratio * q.grab) / 4);

  // The wheels, one after the other
  const stop = reversing ? 0 : Math.max(foot, standing ? 0.5 : 0) * k.brakes * m.W * R,
    gripless = 1 - 0.36 * car.offroad,
    apartF = w[0] - w[1],
    apartR = w[2] - w[3];
  let Fx = 0,
    Fy = 0,
    Mz = 0,
    nose = 0,
    tail = 0,
    held = 0,
    asked = 0,
    released = 0,
    pressed = 0;
  for (let i = 0; i < 4; i++) {
    const f = i < 2,
      bx = vf - r * m.y[i],
      by = vr + r * m.x[i],
      vx = f ? bx * cs + by * sn : bx,
      vy = f ? by * cs - bx * sn : by,
      ref = Math.max(Math.abs(vx), Math.abs(w[i]) * R, FLOOR),
      ny = -vy / (ref * k.wide),
      // a tyre that carries more grips more, but not in proportion
      grip = Math.max(0, N[i] * (f ? m.muF : m.muR) * gripless * (1.13 - (0.52 * N[i]) / m.W));
    let T = (engine * (f ? 1 - back : back)) / 2,
      stopping = (stop * (f ? m.brakeF : 1 - m.brakeF)) / 2;
    if (T !== 0) {
      // the differential passes some of the pull from the faster wheel to the slower one
      const other = (f ? apartF : apartR) * (i & 1 ? 45 : -45),
        most = 40 + Math.abs(T) * m.lock;
      T += clamp(other, -most, most);
    }
    if (T > 0 && (m.traction !== 'off' || lets) && !reversing && (!led || lets)) {
      // Traction control: no more than the tyre can pass on with this much slip. Sport lets it spin until the car stands across.
      const some = m.traction === 'on' || lets ? 0.9 : clamp(2.6 - Math.abs(beta) * 16, 0.12, 2),
        n = m.traction === 'on' || lets ? some * Math.sqrt(Math.max(0.08, 1 - ny * ny)) : some,
        most = grip * pull(Math.hypot(n, ny)) * n * R;
      asked += T;
      if (T > most) {
        held += T - most;
        T = most;
      }
    }
    if (led && !lets && !f && T > 0) {
      // Wheels that spin fast push the car along and hardly hold it sideways. So the more the wheel is turned, the less they may spin: that bends the way it goes.
      const n = clamp(lerp(m.whirl, 1.3, Math.abs(input.steer)) + Math.max(0, short - 0.08) * 12, 1.2, 5);
      // what holds the wheel at that speed, and what brings it there in a tenth of a second
      T = Math.min(
        T,
        grip * pull(Math.hypot(n, ny)) * n * R + Math.max(0, (vx * (1 + n * LONG)) / R - w[i]) * spun * 10,
      );
    }
    // ABS holds each wheel just short of its best, and leaves more of the tyre to the bend when there is one. The engine must not lock the wheel either.
    if (m.abs && sp > 1.5 && (stopping > 0 || T < 0)) {
      const n = (f ? 0.9 : 0.8) - (f ? 0.4 : 0.55) * Math.min(1, Math.abs(ny)),
        most = grip * pull(Math.hypot(n, ny)) * n * R;
      T = Math.max(T, -most);
      const left = most + Math.min(0, T);
      pressed += stopping;
      if (stopping > left) {
        released += stopping - left;
        stopping = left;
      }
    }
    // Without ABS a driver feels the wheels before they lock, and a trigger tells nothing of that. So the foot does it: the pedal gives what the tyre can
    // take, however much of it the bend needs, and only its last stretch locks the wheel. A wheel that stands turns again when the pedal is eased a little.
    if (!m.abs && sp > 1.5 && stopping > 0) {
      const n = (f ? 1.05 : 0.8) - (f ? 0.2 : 0.55) * Math.min(1, Math.abs(ny)),
        skids = Math.abs(w[i] * R - vx) / (ref * LONG),
        most =
          Math.max(0, grip * pull(Math.hypot(n, ny)) * n * R + Math.min(0, T)) *
          (1 - 0.8 * clamp((skids - 1.4) / 1.5, 0, 1));
      if (stopping > most) stopping = lerp(most, stopping, clamp((foot - EDGE) / (1 - EDGE), 0, 1));
    }
    if (q.esc > 0.01 && i === outer) stopping = Math.max(stopping, q.esc * grip * pull(Math.hypot(2.2, ny)) * 2.2 * R);
    if (hb && !f) stopping += grip * R * 1.6;
    // The turning speed is solved for the end of the step, because at walking pace the tyre pulls on it far harder than a step is short.
    const s0 = Math.hypot((w[i] * R - vx) / (ref * LONG), ny),
      hold = (grip * pull(s0)) / (LONG * ref),
      inert = (!f || m.rear < 1 ? spun : WHEEL) / dt,
      heavy = inert + R * R * hold;
    let turn = (w[i] * inert + T + R * hold * vx) / heavy;
    const most = stopping / heavy;
    turn = Math.abs(turn) <= most ? 0 : turn - Math.sign(turn) * most;
    w[i] = turn;
    // What the tyre gives now
    const ref1 = Math.max(Math.abs(vx), Math.abs(turn) * R, FLOOR),
      nx = (turn * R - vx) / (ref1 * LONG),
      n1 = -vy / (ref1 * k.wide),
      s = Math.hypot(nx, n1),
      F = grip * pull(s),
      fx = F * nx,
      fy = F * n1 * (1 + q.turn),
      gx = f ? fx * cs - fy * sn : fx,
      gy = f ? fx * sn + fy * cs : fy;
    q.slip[i] = s;
    Fx += gx;
    Fy += gy;
    Mz += m.x[i] * gy - m.y[i] * gx;
    if (f) nose += grip;
    else tail += m.x[i] * gy - m.y[i] * gx;
  }

  q.nose = nose;
  q.tail = tail;

  // The car
  const drag = m.drag * v + (k.roll * (1 + 5 * car.offroad)) / (v + 0.3);
  Fx -= drag * vf;
  Fy -= drag * vr;
  // A tyre that rolls while the car slides at a shallow angle hardly slows it, which is true and feels like ice. So a slide scrubs off speed, unless the
  // right foot keeps it going. It pulls against the way the car goes and turns nothing.
  const astray = Math.abs(Math.atan2(vr - k.b * r, Math.max(sp, 1))),
    lifts = clamp((0.3 - input.throttle) / 0.25, 0, 1),
    across = led && !lets ? 0 : clamp(astray / k.wide - 1.2, 0, 1),
    slides = across * across * (3 - 2 * across) * clamp((v - 3) / 3, 0, 1),
    slows = -(Fx * vf + Fy * vr) / (Math.max(v, 1) * m.W),
    lacks = (share) => clamp(share * mu - slows, 0, 0.4);
  q.scrub +=
    (slides * Math.max(lifts * lacks(SCRUB[hb]), Math.min(1, foot * 2) * lacks(SCRUB[2])) - q.scrub) * ease(dt, 15);
  Fx -= (q.scrub * m.W * vf) / Math.max(v, 1);
  Fy -= (q.scrub * m.W * vr) / Math.max(v, 1);
  // Rubber in the suspension and the give of the tyres calm the tail a little; four stiff discs would swing on after every turn of the wheel.
  if (v > 3) Mz -= k.inertia * 1.6 * Math.min(1, (v - 3) / 5) * (r - q.ay / v);
  q.ax = Fx / k.mass;
  q.ay = Fy / k.mass;
  car.vf = vf + q.ax * dt;
  car.vr = vr + q.ay * dt;
  car.r = r + (Mz / k.inertia) * dt;
  const soon = ease(dt, 12);
  car.ax += (q.ax - car.ax) * soon;
  car.ay += (q.ay - car.ay) * soon;
  settle(car, dt, -q.ay * m.lean, q.ax * m.dive, k.hz, k.damp);

  // What is seen, heard and shown
  const late = ease(dt, 14),
    moving = clamp(v - 0.7, 0, 1),
    s = q.slip;
  for (let a = 0; a < 2; a++) {
    // the wheel that carries more tells more
    const i = a * 2,
      all = N[i] + N[i + 1],
      slip = all > 1 ? (s[i] * N[i] + s[i + 1] * N[i + 1]) / all : 0,
      sliding = Math.max(moving, clamp((Math.max(Math.abs(w[i]), Math.abs(w[i + 1])) * R - v - 1) / 2, 0, 1));
    car.skid[a] += (clamp((slip - 0.75) * 0.4, 0, 1) * sliding - car.skid[a]) * late;
  }
  car.slipR = v > 1 ? Math.atan2(vr - k.b * r, Math.max(sp, 1)) : 0;
  const fast = Math.max(m.rear < 1 ? (w[0] + w[1]) / 2 : 0, (w[2] + w[3]) / 2) * R;
  car.wheelspin += (clamp(((fast - v) / Math.max(v, 3) - 0.1) / 0.9, 0, 2) - car.wheelspin) * late;
  car.turns[0] = ((w[0] + w[1]) / 2) * R;
  car.turns[1] = ((w[2] + w[3]) / 2) * R;
  const tell = ease(dt, 10);
  q.tc += ((asked > 0 ? clamp(held / (0.08 * m.W * R) - 0.05, 0, 1) : 0) - q.tc) * tell;
  q.abs += ((pressed > 0 ? clamp((released / pressed) * 5 - 0.1, 0, 1) : 0) - q.abs) * tell;
  car.aid.tc = q.tc > 0.02 ? q.tc : 0;
  car.aid.abs = q.abs > 0.02 ? q.abs : 0;
  car.aid.esc = q.esc > 0.02 ? q.esc : 0;
}
