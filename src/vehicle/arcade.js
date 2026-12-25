// Arcade driving. No tyre is simulated here: the model decides how far the car should turn and how far it should hang sideways, and brings it
// there quickly and smoothly. So it can neither push wide nor snap round, and what the hands ask for is what happens. It has two halves:
//   grip   the hands set the bend, and the car follows its nose
//   drift  the front wheels hold and lead, the rear ones spin: the hands bend the path of the front axle and set the angle, and the tail swings round it
// `mix` slides from one half to the other. Who starts a drift also decides what ends it: with the Drift button it lasts as long as the button is
// held; begun in any other way it lives on the throttle, and ends when the wheel is straightened, turned against it, or the foot comes off.
// A handbrake turn is a third thing: the car comes round once, half a turn, and stands.
import { G, clamp, lerp, torque, scale, revs, gearbox, limiter, breath, keep, settle } from './engine.js';
const DEG = Math.PI / 180;
// What a car is like in this way of driving. Angles in degrees, times in seconds, grip in g.
const STYLE = {
  // rivals and any car without a line of its own: planted, slides only when told to, and is quick to come back. A car to be driven by the player needs
  // a `turn` of its own; the rivals of a race have none, because they steer for the bends that this one takes
  default: {
    grip: 1.39,
    air: 0.11 /* extra grip at 130 km/h, as a share */,
    power: 1 /* share of the engine that reaches the road */,
    drag: 1.08,
    bite: 1 /* rear grip under power */,
    turn: 0 /* how much more than `grip` a bend may ask for with the wheel fully turned; a drift knows nothing of it */,
    hands: 0.03 /* how long the wheels take to follow the hands */,
    tail: 4 /* how far the tail hangs out at full grip */,
    angle: [14, 42] /* drift with the wheel a little turned, and fully */,
    swing: 2.1 /* fastest swing into a drift, radians per second */,
    back: 5.4 /* how eagerly it comes straight again */,
    fade: 0.45 /* how long a drift lives on without throttle */,
    pull: 0.8 /* engine in a drift */,
    rear: 1 /* share of the engine that goes to the rear wheels */,
    lean: 3,
    dive: 1 /* how far the nose goes down on the brakes and up under power */,
    hz: 1.7 /* how fast the body swings */,
  },
  // light on its feet: slides readily, further, and leans more
  retro: {
    grip: 1.31,
    air: 0.09,
    power: 0.84,
    drag: 1,
    bite: 0.96,
    turn: 0.33,
    hands: 0.034,
    tail: 6,
    angle: [16, 50],
    swing: 2.5,
    back: 4.5,
    fade: 0.65,
    pull: 0.95,
    rear: 1,
    lean: 4.5,
    dive: 1,
    hz: 1.7,
  },
  // tall and heavy: jumps off the line on all four wheels, leans far, and slides only when a button tells it to
  maval: {
    grip: 1.24,
    air: 0.08,
    power: 1,
    drag: 1.25,
    bite: 0.91,
    turn: 0.42,
    hands: 0.045,
    tail: 3,
    angle: [14, 41],
    swing: 2,
    back: 4.6,
    fade: 0.4,
    pull: 1.05,
    rear: 0.55,
    lean: 6.6,
    dive: 1.6,
    hz: 1.3,
  },
};
const LOCK = 0.27 /* tightest bend of the front wheels, 1/m */,
  SLOW = 6.5 /* m/s, below this no drift lives */,
  TRAIL = 0.8 /* on the brakes a bend may ask for more still, as a share of `turn` */,
  SCRUB = 0.55 /* what the last bit of the wheel slows the car by in a bend at the limit, as a share of `turn`, in g */,
  WHIRL = 3 /* radians per second in a handbrake turn */,
  DRAG = 60; /* Nm with which the engine holds the car back at 5000 revs, when the player chooses the gear */
export function prepare(k, tune) {
  const s = STYLE[k.id] ?? STYLE.default,
    b = tune.balance / 5,
    d = tune.downforce / 5,
    h = tune.steering / 5,
    wide = 1 + (b > 0 ? 0.24 : 0.3) * b;
  return {
    grip: s.grip * (1 - 0.09 * b) * G,
    air: (s.air + 0.09 * d) / 36 ** 2,
    drag: k.drag * s.drag * (1 + 0.075 * d),
    power: s.power,
    bite: s.bite * (1 - 0.1 * b),
    turn: s.turn,
    hands: s.hands * 2.3 ** -h,
    ask: 0.98 + 0.13 * h /* share of the grip that full lock asks for */,
    tail: s.tail * (1 + 0.4 * b) * DEG,
    low: s.angle[0] * wide * DEG,
    high: s.angle[1] * wide * DEG,
    keep: 0.17 - 0.06 * b /* with less wheel than this a drift on the throttle is over */,
    swing: s.swing * (1 + 0.15 * b + 0.15 * h),
    into: 4.6 * (1 + 0.2 * h) /* how eagerly it goes to the angle asked for */,
    back: s.back * (1 - 0.3 * b),
    fade: s.fade * (1 + (b > 0 ? 1.5 : 0.4) * b),
    tire: Math.max(0, -b - 0.1) * 0.6 /* set up for grip, a drift dies away by itself */,
    pull: s.pull,
    rear: s.rear,
    lean: (s.lean * DEG) / (s.grip * G),
    leans: Math.max(0.1, s.lean * 1.1 * DEG) /* and no further, radians */,
    dive: s.dive,
    hz: s.hz,
    spin: { on: 0, sport: 0.18, off: 9 }[tune.traction] /* wheelspin that traction control lets through */,
    slide: { on: 0, sport: 0.45, off: 0.75 }[tune.traction] /* how much of a drift the engine alone may start */,
    esc: tune.stability !== 'off',
    byBrake: tune.entry === 'brake' || tune.entry === 'both',
    byGas: tune.entry === 'gas' || tune.entry === 'both',
  };
}
export function start(car) {
  if (car.manual) keep(car);
  car.aid.abs = 0; // no such thing here, and the other model may have left it lit
  car.arcade = {
    hand: 0 /* where the front wheels are, -1 to 1 */,
    mix: 0 /* 0 grips, 1 drifts */,
    on: false,
    button: false /* the Drift button leads it */,
    over: false /* it is on its way out */,
    calm: 0 /* just out of a drift: the hands still steer against it, and must not throw the car the other way */,
    dir: 1 /* the way the drift turns */,
    hold: 0 /* how much of its angle a drift still has */,
    size: 1 /* 1, or less for a slide that only the engine began */,
    age: 0,
    left: 0 /* what is still to turn in a handbrake turn, radians */,
    whirl: false,
    held: 0 /* how long the handbrake has been on */,
    from: 0 /* and how fast the car was when it was pulled */,
    lost: false /* spinning because nobody caught it, not because the driver wanted to */,
    loose: 0 /* what gets away without stability control, radians */,
    brake: 0 /* how long the brake has been down */,
    lift: 0 /* how long the throttle has been up */,
    bent: [false, false] /* whether the wheel was turned when the brake went down, and when the throttle came up */,
    armed: 0 /* a tap on the brake waits this long for the throttle */,
    kick: 0 /* the first push of the nitrous */,
    r: car.r /* the yaw rate this model left behind: what differs from it came from a knock */,
    knock: 0,
  };
}
function begin(q, dir, size = 1) {
  q.on = true;
  q.dir = dir;
  q.size = size;
  q.hold = 1;
  q.age = 0;
  q.loose = 0;
  q.over = q.button = false;
}
// Watches the feet for whatever may start a drift
function entries(q, m, dt, input, v, slip, over) {
  const side = Math.sign(q.hand),
    turn = Math.abs(q.hand),
    gas = input.throttle > 0.4;
  if (input.brake > 0.3) {
    if (q.brake === 0) q.bent[0] = turn > 0.3;
    q.brake += dt;
  } else {
    // a short stab in a bend, not the long press before one
    if (q.brake > 0.06 && q.brake < 0.36 && q.bent[0] && turn > 0.3) q.armed = 0.25;
    q.brake = 0;
  }
  q.armed = Math.max(0, q.armed - dt);
  const tapped = m.byBrake && q.armed > 0 && gas,
    lifted = m.byGas && gas && q.lift > 0.07 && q.lift < 0.45 && q.bent[1] && turn > 0.3;
  if (input.throttle < 0.15) {
    if (q.lift === 0) q.bent[1] = turn > 0.3;
    q.lift += dt;
  } else if (gas) q.lift = 0;
  // rolling backwards after a turn is no drift
  if ((q.on && q.size === 1 && !q.over) || Math.abs(slip) > 1.3) return;
  if (((input.handbrake || input.drift) && turn > 0.1 && v > SLOW + 0.5) || ((tapped || lifted) && v > 9)) {
    q.armed = 0;
    begin(q, side);
  } else if (!q.on && !q.calm && m.slide && gas && over > 0.12 && turn > 0.35 && v > 4.5 && v < 22)
    begin(q, side, m.slide);
}
export function step(car, dt, input) {
  const k = car.k,
    m = car.m,
    q = car.arcade,
    vf = car.vf,
    vr = car.vr,
    sp = Math.abs(vf),
    v = Math.hypot(vf, vr),
    hb = input.handbrake ? 1 : 0,
    dr = input.drift ? 1 : 0,
    was = car.r,
    gas = input.throttle,
    surf = 1 - 0.3 * car.offroad,
    grip = m.grip * surf * (1 + m.air * v * v) * (1 - 0.1 * input.brake);
  q.hand += (clamp(input.steer, -1, 1) - q.hand) * Math.min(1, dt / m.hands);
  // engine and gearbox
  const wheel = q.mix > 0.5 ? v : sp,
    // reversing is done in the lowest gear, whichever one the hand has left in for driving on
    back = car.manual && vf < -0.5 && vf > -11.5 && q.mix === 0,
    gear = back ? 1 : car.gear,
    wheelRpm = revs(car, wheel, gear),
    ratio = k.gears[gear - 1] * k.final,
    reversing = input.brake > 0.1 && gas < 0.1 && vf < 1.2 && !q.on && !hb,
    free = lerp(k.idle, k.redline * 0.8, gas),
    want = Math.max(
      k.idle,
      gear === 1 && wheel < 9
        ? Math.min(free, k.idle + 4200 * scale(k)) * (1 - wheel / 9) + wheelRpm * (wheel / 9)
        : wheelRpm * (1 + 0.2 * q.mix * gas) /* the rear wheels spin in a drift */,
    );
  // held on the brake or the handbrake, the engine runs free
  const idles = (hb || input.brake > 0.5) && v < 2;
  car.rpm +=
    (Math.min(idles ? lerp(k.idle, k.redline * 1.05, gas) : want, k.redline + 150) - car.rpm) *
    Math.min(1, dt * (idles ? 4 : 16));
  gearbox(car, dt, input, wheel, input.brake > 0.1 || hb || q.on);
  let drive = 0;
  if (car.shift === 0 && gas > 0 && wheelRpm < k.redline * 1.02)
    drive = (k.peakTorque * m.power * torque(car.rpm, k.curve) * ratio * 0.88 * gas) / k.wheelR;
  // The hand may leave the engine at the limiter, or in a gear that is too high for it. Off the throttle a low gear holds the car back more than a high one.
  const cut = car.manual ? limiter(car, wheelRpm) : 1;
  if (car.manual) drive *= cut * breath(car, car.rpm);
  const holds =
    car.manual && !back
      ? (DRAG * (0.3 + 0.7 * (Math.min(wheelRpm, k.redline) / (5000 * scale(k)))) * ratio) / k.wheelR
      : 500;
  // Turned far, the wheel asks for more than the grip that all the rest is made of, so tight corners can be driven. Small movements do not, and straight on
  // the car stays as calm as it is. On the brakes there is a little more, so that slowing down late still helps the car round.
  const turned = Math.abs(q.hand),
    corner = grip * (1 + m.turn * (turned * turned + TRAIL * input.brake * turned)),
    // what the driven tyres can take; a bend leaves them less. Counted a little against the car, so that the throttle still swings the tail where it did
    share = clamp((car.r * vf) / lerp(grip, corner, 0.92), -1, 1),
    load = k.mass * G * (k.a / (k.a + k.b)) + car.ax * k.mass * 0.19,
    takes = (load, grips) => load * grips * m.bite * surf * Math.sqrt(1 - 0.55 * share * share),
    rear = takes(load, k.gripR),
    // driven at both ends, the car pulls until one of them has had enough
    hook = m.rear < 1 ? Math.min(rear / m.rear, takes(k.mass * G - load, k.gripF) / (1 - m.rear)) : rear,
    over = drive / hook - 1;
  const spins = clamp(over, 0, m.spin);
  car.aid.tc += ((over > m.spin + 0.02 && !q.on ? 1 : 0) - car.aid.tc) * Math.min(1, dt * 12);
  // spinning wheels push less than wheels that hold
  if (over > 0) drive = hook * (1 - 0.14 * Math.min(1, spins));
  const slip = v > 1 ? -Math.atan2(vr, vf) : 0; // the nose is this far to the right of the way it goes
  entries(q, m, dt, input, v, slip, over);

  // --- a drift: which angle, and is it over? ---
  let aim = 0,
    esc = 0;
  // The touch screen has one button for the handbrake and for drifting, and it brings the throttle along. Pressed when slow and held down, it means
  // the handbrake; a drift that has slowed down while the button is held must not be thrown round by this.
  if (!hb) q.held = 0;
  else if ((q.held += dt) <= dt) q.from = v;
  const pulled = gas < 0.3 || (q.held > 0.3 && q.from < 12.5 && Math.abs(q.hand) > 0.9);
  if (!q.whirl && hb && pulled && Math.abs(slip) < 1.3 && Math.abs(q.hand) > 0.7 && v > 3.5 && v < 19.5) {
    if (!q.on) begin(q, Math.sign(q.hand));
    q.whirl = true;
    q.left = Math.PI * 1.02 - Math.max(0, slip * q.dir);
  }
  if (q.whirl) {
    // round once, then wait for the driver; letting go of the lever ends it sooner
    q.left -= car.r * q.dir * dt;
    if (v < 1.2 || (!hb && !q.lost) || ((gas > 0.3 || q.lost) && q.left < 0.3)) {
      q.whirl = q.lost = false;
      // only a tap: that was the start of a drift
      q.on = v > SLOW && Math.abs(slip) < 1;
    }
  } else if (q.on) {
    if (dr) q.button = true;
    else if (q.button) q.over = true;
    // With the button held, steering well over to the other side throws the car into a drift that way. Without it, that only straightens the car:
    // it is what everybody does to end a slide.
    if (q.hand * q.dir < -0.5 && (hb || dr)) {
      q.dir = -q.dir;
      q.age = 0;
    }
    q.age += dt;
    const into = q.hand * q.dir,
      alive = !q.over && (gas > 0.25 || hb || dr) && !(q.size < 1 && over < 0 && v > 17) && q.age * m.tire < 1;
    q.hold = clamp(
      q.hold + (alive ? dt / 0.15 : (-dt * (1 + 1.5 * input.brake)) / m.fade),
      0,
      clamp((v - SLOW) / 2, 0, 1),
    );
    const wild = into > 0.92 && (gas > 0.3 || hb) && q.size === 1;
    if (m.esc) esc = wild && slip * q.dir > m.high * 0.9 ? 1 : 0;
    else q.loose = clamp(q.loose + (wild ? 0.55 : -1.6) * dt, 0, 1.2);
    // The hands set the angle, and the right foot adds the last fifth of it. While the button is held, a straight wheel keeps the car at its least angle.
    const angle = q.over
      ? 0
      : into > m.keep
        ? lerp(m.low, m.high, (into - m.keep) / (1 - m.keep))
        : dr
          ? m.low * Math.min(1, 1 + (into - m.keep) / (0.5 + m.keep))
          : 0;
    if (angle > 0)
      aim = q.dir * ((angle * lerp(0.8, 1, clamp((gas - 0.3) / 0.5, 0, 1)) + hb * 0.12) * q.size * q.hold + q.loose);
    if (Math.abs(slip) > 1.32 && !m.esc) {
      q.whirl = q.lost = true;
      q.left = Math.PI - Math.abs(slip);
      q.dir = Math.sign(slip);
    } else if (((aim === 0 || q.hold === 0) && Math.abs(slip) < 0.075) || Math.abs(slip) > 1.5) {
      q.on = q.over = false;
      q.calm = 1;
    }
  }
  q.calm = Math.max(0, q.calm - dt / 0.4);
  q.mix = clamp(q.mix + (q.on ? dt / 0.07 : -dt / 0.1), 0, 1);

  // --- grip: the hands set the bend, the car follows its nose ---
  const most = Math.min(LOCK, (m.ask * corner * (1 - 0.25 * clamp((v - 36) / 34, 0, 1))) / Math.max(1, vf * vf)),
    led = q.hand * q.dir < 0 ? q.hand * (1 - q.calm) : q.hand,
    // small movements count a little more than their share: a tap on a key must move the car, and full lock stays full lock
    ask = led * (1 + 0.35 * (1 - led * led)),
    bend = clamp(ask * most, -corner / Math.max(1, vf * vf), corner / Math.max(1, vf * vf)),
    // the tail hangs out a little, more under power and on the brakes
    tail = m.tail * (1 + 0.3 * gas + input.brake * (m.esc ? 0.5 : 1.3)) * share * (vf > 0 ? 1 : 0),
    calm = k.b * car.r - sp * tail,
    astray = v > 3 && vf > 0 ? Math.atan2(vr, vf) - Math.atan2(calm, Math.max(sp, 3)) : 0,
    stray = Math.sign(astray) * Math.max(0, Math.abs(astray) - 0.07);
  if (m.esc && !q.on && Math.abs(stray) > 0.12) esc = 1;
  // after a handbrake turn the car still rolls backwards for a moment: the wheels must not turn it back
  const rGrip = bend * vf * (vf < 0 && gas > 0.1 ? 0 : 1) + stray * (m.esc ? 5 : 2),
    aGrip = clamp(car.r * vf + (calm - vr) * 9, -corner, corner);

  // --- drift: the path bends with the hands and a little with the nose, and the car turns to the angle asked for ---
  const u = Math.max(v, 5);
  let aAcross, aAlong, rDrift;
  if (q.whirl) {
    aAcross = 0;
    aAlong = -0.72 * G * surf * Math.min(1, v);
    rDrift = q.dir * clamp(q.left * 5, 0, WHIRL);
  } else {
    // Turned against a slide, the front wheels only point where the car goes: they lead it to the other side as far as it is straight again
    const against = clamp(-q.hand * Math.sign(slip), 0, 1),
      leads = q.hand * (against ? 1 - 0.8 * Math.min(1, Math.abs(slip) / 0.45) : 1);
    aAcross = 0.8 * grip * (0.76 * leads + 0.24 * clamp(slip / 0.35, -1, 1));
    const out = Math.abs(aim) < Math.abs(slip) && aim * slip >= 0,
      quick = out && !(hb || dr) ? 1 + 0.4 * Math.max(against, q.over ? 0.6 : 0) : 1;
    rDrift = aAcross / u + clamp((aim - slip) * (out ? m.back * quick : m.into), -m.swing * quick, m.swing * quick);
    aAlong =
      (Math.min(drive, hook * 0.8) * m.pull * Math.cos(slip)) / k.mass -
      (0.1 + 0.42 * Math.abs(Math.sin(slip))) * G * Math.min(1, v / 20) -
      hb * (gas > 0.3 ? 0.06 : 0.35) * G;
  }
  // the car is quick to do what the hands ask, but a knock from traffic or a wall must still be felt, so that dies away slowly
  q.knock = clamp(q.knock + car.r - q.r, -3, 3) * (1 - Math.min(1, dt / (m.esc ? 0.2 : 0.35)));
  car.r += (lerp(rGrip, rDrift, q.mix) + q.knock - car.r) * Math.min(1, dt / lerp(0.035, 0.085, q.mix));
  q.r = car.r;

  // --- speed ---
  // the last bit of the wheel costs speed, so a bend taken too fast gets tighter by itself
  const scrub = SCRUB * m.turn * G * share * share * clamp(turned * 2.5 - 1.5, 0, 1) * (1 - q.mix);
  q.kick = car.boosting ? Math.max(0, q.kick - dt / 0.5) : 1;
  // the limiter holds the nitrous too, but in the highest gear, where nobody can change up, it pushes on as with the automatic
  const push =
      (car.boosting ? (k.nitroForce * (1 + 0.9 * q.kick)) / k.mass : 0) * (car.gear < k.gears.length ? cut : 1),
    stop =
      input.brake * k.brake * surf * (reversing ? 0 : 1) +
      k.roll * (1 + 5 * car.offroad) +
      (gas < 0.05 ? holds : 0) /* the engine holds back */ +
      scrub * k.mass,
    air = (m.drag * v) / k.mass;
  let ax = push - Math.sign(vf) * Math.min(1, sp / 0.6) * ((stop + (1 - q.mix) * hb * 3600) / k.mass) - air * vf,
    ay = lerp(aGrip, 0, q.mix);
  ax += (1 - q.mix) * (reversing ? (vf > -11 ? (-k.reverse * input.brake) / k.mass : 0) : drive / k.mass);
  if (q.mix > 0 && v > 0.01) {
    const c = vf / v,
      s = vr / v;
    ax += q.mix * (aAlong * c - aAcross * s);
    ay += q.mix * (aAlong * s + aAcross * c);
  }
  car.vf = vf + ax * dt;
  // the front axle stays on its line and the tail swings round it, instead of the whole car turning on the spot
  car.vr = vr + ay * dt - (q.whirl ? 0 : q.mix * k.a * (car.r - was));
  if (gas < 0.02 && !reversing && Math.abs(car.vf) < 0.12) car.vf = 0;
  car.ax += (ax - car.ax) * Math.min(1, dt * 10);
  car.ay += (ay - car.ay) * Math.min(1, dt * 10);

  // --- what is seen and heard ---
  // the front wheels show the bend while gripping, and point the way the car goes in a drift
  const shown = lerp(Math.atan(bend * (k.a + k.b)), clamp(-slip * 0.8 + q.hand * 0.2, -0.62, 0.62), q.mix);
  car.steer += (shown - car.steer) * Math.min(1, dt * 30);
  car.slipR = Math.atan2(vr - k.b * car.r, Math.max(sp, 3));
  car.aid.esc += (esc - car.aid.esc) * Math.min(1, dt * 12);
  // what a bend asks for beyond the grip does not lean the body any further, or a tall car would look as if it fell over
  const lean = lerp(grip / corner, 1, q.mix);
  settle(
    car,
    dt,
    clamp(-car.ay * m.lean * lean, -m.leans, m.leans),
    clamp(car.ax * 0.0055, -0.055, 0.04) * m.dive,
    m.hz,
  );
  const fast = Math.min(1, v / 5);
  // what the rear wheels turn faster than the road, as a share of the speed
  car.wheelspin = Math.max(spins, q.whirl || q.over ? 0 : q.mix * gas * (1 - hb) * 0.4);
  car.turns[0] = m.rear < 1 ? vf * (1 + spins) : vf;
  car.turns[1] = hb && v > 1 ? 0 : vf * (1 + car.wheelspin);
  car.skid[0] = clamp((input.brake - 0.8) * 0.5, 0, 0.1) * fast * (vf > 1 ? 1 : 0);
  car.skid[1] = Math.min(
    1,
    fast * (q.mix * clamp(0.35 + Math.abs(slip) * 0.9, 0, 1) + (1 - q.mix) * (hb * 0.45 + 0.06 * share * share)) +
      (v < 14 ? Math.min(1, car.wheelspin) * 0.7 : 0),
  );
}
