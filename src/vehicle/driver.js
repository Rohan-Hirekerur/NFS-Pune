// Who sits in the car when one looks out of it (src/vehicle/cabin.js): two arms that steer, press the horn, flick the headlamps, change gear and song, and pull the handbrake,
// and everything on the dashboard that moves. Only numbers, no drawing, so the tests can look at it.
// It starts from the skeleton that tools/build-cabin.mjs writes beside the model: bones with the place where they rest, how the hands hold things, and where these things are.
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  smooth = (t) => t * t * (3 - 2 * t),
  toward = (a, b, most) => a + clamp(b - a, -most, most);
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'],
  SWEEP = (270 * Math.PI) / 180, // how far a needle turns from one end of its dial to the other
  LAMPS = ['full', 'brake', 'tc', 'abs', 'esc', 'up', 'nitro'], // the warning lamps, by their number on the model
  DIGITS = 5, // speed: hundreds, tens and ones; the gear; a spare one
  BLANK = 10, // the signs after the digits on the painted sheet: nothing, R and D
  R = 11,
  D = 12;
const REVS = 9, // where the numbers of the dials end is on the rig; this is for a rig without
  FULL_LOCK = 2.5, // how far the steering wheel turns at most, radians. The hands stay where they hold it, so it is less than in a real car
  QUICK = 3.6, // and how much more it turns than the front wheels around the middle, where nearly all driving happens
  SLIP = 0.3, // how much of its turn the hands do not follow, they roll over the rim instead
  FAST = 2.4, // metres per second of a hand that is on its way
  STAY = { gear: 0.22, song: 0.3, horn: 0.12, stalk: 0.1, brake: 0.1 }; // seconds a hand stays there at least
export const wheelTurn = (steer) => Math.sign(steer) * FULL_LOCK * (1 - Math.exp((-Math.abs(steer) * QUICK * 2.2) / FULL_LOCK)); // prettier-ignore
// Which gear lies where, as [to the left or right, ahead or back]: an H with the reverse gear at the far left
const GATE = [[-1, 1], [-1, -1], [0, 1], [0, -1], [1, 1], [1, -1]]; // prettier-ignore

class Hand {
  constructor(side, driver) {
    this.side = side; // 'L' or 'R'
    this.d = driver;
    this.at = 'rim';
    this.k = 1;
    this.time = 0.1;
    this.since = 0; // seconds that it has been there
    this.p = new Vector3();
    this.q = new Quaternion();
    this.fp = new Vector3();
    this.fq = new Quaternion();
    this.pose = Float32Array.from(driver.rig.poses.rim[side]);
    this.was = this.pose.slice();
    this.set = false;
  }
  get there() {
    return this.k >= 1;
  }
  // want: the name of a target. pose: how the fingers are, if not as the target says
  update(dt, want, pose) {
    const { d, side } = this;
    if (want !== this.at) {
      this.fp.copy(this.p);
      this.fq.copy(this.q);
      this.was.set(this.pose);
      this.at = want;
      this.k = 0;
      this.since = 0;
      d.target(side, want, P, Q);
      this.time = clamp(P.distanceTo(this.fp) / FAST, 0.13, 0.28);
    }
    if (this.k < 1) this.k = Math.min(1, this.k + dt / this.time);
    else this.since += dt;
    d.target(side, want, this.p, this.q);
    const to = d.rig.poses[pose ?? d.rig.targets[want]?.pose ?? 'rim'][side],
      open = d.rig.poses.open[side];
    if (this.k < 1) {
      const e = smooth(this.k),
        hump = Math.sin(Math.PI * e),
        far = this.p.distanceTo(this.fp);
      this.p.lerpVectors(this.fp, this.p, e);
      this.p.x -= hump * far * 0.16; // a little back and up on the way, over the rim
      this.p.y += hump * far * 0.1;
      this.q.slerpQuaternions(this.fq, this.q, e);
      for (let i = 0; i < to.length; i++) this.pose[i] = lerp(lerp(this.was[i], to[i], e), open[i], hump * 0.55);
    } else {
      const k = 1 - Math.exp(-dt * 22);
      for (let i = 0; i < to.length; i++) this.pose[i] += (to[i] - this.pose[i]) * k;
    }
  }
}
const P = new Vector3(),
  Q = new Quaternion(),
  ONE = new Vector3(1, 1, 1),
  A = new Matrix4(),
  B = new Matrix4(),
  X = new Vector3(),
  Y = new Vector3(),
  Z = new Vector3(),
  S = new Vector3(),
  E = new Vector3(),
  T = new Vector3(),
  EX = new Vector3(1, 0, 0),
  EZ = new Vector3(0, 0, 1),
  turned = new Quaternion(),
  bend = new Quaternion();

export class Driver {
  constructor(rig) {
    this.rig = rig;
    this.names = new Map(rig.bones.map((b, i) => [b.name, i]));
    const n = rig.bones.length;
    this.rest = rig.bones.map((b) => new Matrix4().fromArray(b.m)); // in the car
    this.undo = this.rest.map((m) => m.clone().invert());
    this.local = rig.bones.map((b, i) => (b.parent < 0 ? this.rest[i].clone() : this.undo[b.parent].clone().multiply(this.rest[i]))); // prettier-ignore
    this.now = this.rest.map((m) => m.clone()); // where every bone is in this picture
    this.skin = Array.from({ length: n }, () => new Matrix4()); // and what that does to the corners
    this.fixed = new Set(); // bones of the arms, which are not worked out from their parent
    this.hang = Object.fromEntries(Object.entries(rig.targets).map(([k, t]) => [k, { bone: this.names.get(t.bone), m: Object.fromEntries(Object.entries(t.m).map(([s, m]) => [s, new Matrix4().fromArray(m)])) }])); // prettier-ignore
    this.rims = { L: new Matrix4().fromArray(rig.rim.L), R: new Matrix4().fromArray(rig.rim.R) };
    this.joints = Object.fromEntries(['L', 'R'].map((s) => [s, FINGERS.flatMap((f) => rig.fingers[f].map((j) => this.names.get(`${s} ${f} ${j}`)))])); // prettier-ignore
    this.arms = Object.fromEntries(['L', 'R'].map((s) => [s, ['upper', 'fore', 'cuff', 'hand'].map((k) => this.names.get(`${s} ${k}`))])); // prettier-ignore
    for (const s of ['L', 'R']) for (const i of this.arms[s]) this.fixed.add(i);
    this.lamps = new Float32Array(LAMPS.length);
    this.digits = new Float32Array(DIGITS).fill(BLANK);
    this.turn = 0; // of the steering wheel, to the right
    this.lever = { x: 0, z: 0 };
    this.lit = {};
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.shown = { rpm: 0, kmh: 0, fuel: 0, temp: 0, nitro: 0 };
    this.timers = { gear: 0, song: 0, horn: 0, stalk: 0, brake: 0 };
    this.push = { horn: 0, next: 0, before: 0, stalk: 0, nitro: 0, brake: 0 };
    this.gear = null;
    this.songs = null;
    this.way = 'next';
    this.hands = { L: new Hand('L', this), R: new Hand('R', this) };
    for (const s of ['L', 'R']) {
      const h = this.hands[s];
      this.target(s, 'rim', h.p, h.q);
    }
    this.update(0, {});
  }
  bone(name) {
    return this.now[this.names.get(name)];
  }
  // Where the wrist of this hand is when it holds or presses something
  target(side, name, p, q) {
    if (name === 'rim') {
      const { radius, grip } = this.rig.wheel,
        a = side === 'L' ? Math.PI - grip : grip;
      A.copy(this.rest[this.names.get('wheel')])
        .multiply(B.makeRotationZ(a - this.turn))
        .multiply(B.makeTranslation(radius, 0, 0))
        .multiply(B.makeRotationZ(this.turn * SLIP))
        .multiply(this.rims[side]);
    } else {
      const t = this.hang[name];
      A.multiplyMatrices(this.now[t.bone], t.m[side]);
    }
    A.decompose(p, q, X);
  }
  // s: { steer, kmh, rpm, gear (a number or 'R'), manual, nitro, boosting, horn, dip, full, handbrake, songs (counts the changes), way (1 or -1), ax, ay, aid, up, time }
  update(dt, s) {
    const { rig, names, timers: t, push, shown } = this,
      ease = (k) => 1 - Math.exp(-dt * k),
      { steer = 0, kmh = 0, rpm = 0, gear = 1, nitro = 1, ax = 0, ay = 0, aid, time = 0 } = s;
    this.turn = wheelTurn(steer);

    // --- what the hands are asked for
    const slot = s.manual || gear === 'R' ? gear : 'D';
    if (this.gear !== null && slot !== this.gear) t.gear = STAY.gear;
    this.gear = slot;
    if (this.songs !== null && s.songs !== undefined && s.songs !== this.songs) {
      t.song = STAY.song;
      this.way = s.way < 0 ? 'before' : 'next';
    }
    this.songs = s.songs ?? this.songs;
    if (s.horn) t.horn = STAY.horn;
    if (s.dip) t.stalk = STAY.stalk;
    if (s.handbrake) t.brake = STAY.brake;
    const { L, R: right } = this.hands,
      flick = rig.stalk, // which hand has the stalk of the headlamps
      left =
        t.brake > 0
          ? 'brake'
          : t.gear > 0
            ? 'gear'
            : t.song > 0
              ? this.way
              : flick === 'L' && t.stalk > 0
                ? 'stalk'
                : t.horn > 0
                  ? 'horn'
                  : 'rim';
    const free = left !== 'horn' && t.horn > 0; // the left hand is busy, so the right one honks
    L.update(dt, left);
    right.update(dt, flick === 'R' && t.stalk > 0 ? 'stalk' : free ? 'horn' : 'rim', s.boosting && !free ? 'thumb' : undefined); // prettier-ignore
    // the time a hand stays begins when it has arrived
    const been = (h, name) => h.at === name && h.there;
    if (been(L, 'gear')) t.gear -= dt;
    if (been(L, 'next') || been(L, 'before')) t.song -= dt;
    if (!s.horn && (been(L, 'horn') || been(right, 'horn'))) t.horn -= dt;
    if (!s.dip && been(flick === 'L' ? L : right, 'stalk')) t.stalk -= dt;
    if (!s.handbrake && been(L, 'brake')) t.brake -= dt;
    // a hand that never gets there because something else came first gives up
    for (const k in t) if (t[k] > 0 && !this._asked(k, L.at, right.at)) t[k] = Math.max(0, t[k] - dt * 0.4);

    // --- what gives under them
    const to = (k, v, quick) => (push[k] += (v - push[k]) * ease(quick));
    to('horn', been(L, 'horn') || been(right, 'horn') ? 1 : 0, 45);
    to('next', been(L, 'next') && t.song > 0.06 ? 1 : 0, 40);
    to('before', been(L, 'before') && t.song > 0.06 ? 1 : 0, 40);
    to('stalk', been(flick === 'L' ? L : right, 'stalk') ? 1 : 0, 40);
    to('nitro', s.boosting ? 1 : 0, 30);
    to('brake', s.handbrake && been(L, 'brake') ? 1 : s.handbrake ? push.brake : 0, 24);
    // the lever goes over when the hand is there. An automatic only knows ahead and back
    const [gx, gz] = slot === 'R' ? (s.manual ? [-1.7, 1] : [0, 1]) : slot === 'D' ? [0, -0.55] : (GATE[slot - 1] ?? [0, 0]); // prettier-ignore
    if (!this.started || been(L, 'gear') || (t.gear <= 0 && L.at !== 'gear')) {
      // through the middle of the H
      const cross = Math.abs(gx - this.lever.x) > 0.15,
        most = this.started ? dt * 16 : 9;
      this.lever.z = toward(this.lever.z, cross ? 0 : gz, most);
      if (!this.started || Math.abs(this.lever.z) < 0.35 || !cross) this.lever.x = toward(this.lever.x, gx, most);
      if (!this.started) this.lever.z = gz;
    }

    // --- needles, with a little weight. They sweep once round when somebody sits down
    this.awake = (this.awake ?? 0) + dt;
    const hello = clamp(1 - Math.abs(this.awake - 0.55) / 0.5, 0, 1),
      face = rig.dials,
      needle = (k, v, top, quick) => {
        shown[k] += (Math.max(clamp(v / top, 0, 1.02), k === 'fuel' || k === 'temp' ? 0 : hello) - shown[k]) * ease(quick); // prettier-ignore
        const i = names.get(k);
        if (i !== undefined) this._turn(i, EZ, -shown[k] * (face[k]?.sweep ?? SWEEP));
      };
    needle('kmh', kmh, face.kmh.top, 14);
    needle('rpm', rpm / 1000, face.rpm?.top ?? REVS, 26);
    needle('fuel', 0.68, 1, 1.5);
    needle('temp', 0.52, 1, 1.2);
    needle('nitro', nitro, 1, 8);

    // --- everything else that turns on its own
    this._turn(names.get('wheel'), EZ, -this.turn);
    this._shift(names.get('horn'), 0, 0, -0.005 * push.horn);
    this._shift(names.get('nos'), 0, 0, -0.003 * push.nitro);
    this._shift(names.get('next'), 0, 0, -0.0022 * push.next);
    this._shift(names.get('before'), 0, 0, -0.0022 * push.before);
    this._turn(names.get('stalk'), EX, 0.13 * push.stalk);
    bend.setFromAxisAngle(EX, -this.lever.z * 0.16);
    turned.setFromAxisAngle(EZ, -this.lever.x * 0.13).multiply(bend);
    this._pose(names.get('lever'), turned);
    this._turn(names.get('handbrake'), EX, rig.pull * push.brake);
    // what hangs from the mirror swings against the car
    const w = this.swing,
      small = Math.min(dt, 0.04);
    for (let i = 0; i < 4; i++)
      for (const [q, v, a] of [
        ['x', 'vx', -ax],
        ['z', 'vz', -ay],
      ]) {
        w[v] += ((a * 0.55 - 9.81 * Math.sin(w[q])) / 0.12 - w[v] * 2.1) * (small / 4);
        w[q] = clamp(w[q] + w[v] * (small / 4), -1.15, 1.15);
      }
    for (const [n, k] of [
      ['charm', 1],
      ['charm2', 0.45],
    ]) {
      const i = names.get(n);
      if (i === undefined) continue;
      bend.setFromAxisAngle(EZ, w.x * k); // ahead
      turned.setFromAxisAngle(EX, -w.z * k).multiply(bend);
      this._pose(i, turned);
    }

    // --- lamps and numbers
    const lamp = (k, on) => {
      if (on) this.lit[k] = time + (k === 'tc' || k === 'abs' || k === 'esc' ? 0.3 : 0);
      this.lamps[LAMPS.indexOf(k)] = on || (this.lit[k] ?? -1) > time || (this.awake > 0.1 && this.awake < 1.3 && k !== 'nitro') ? 1 : 0; // prettier-ignore
    };
    lamp('full', !!s.full);
    lamp('brake', !!s.handbrake);
    lamp('tc', aid?.tc > 0.05);
    lamp('abs', aid?.abs > 0.05);
    lamp('esc', aid?.esc > 0.05);
    lamp('up', !!s.up);
    lamp('nitro', !!s.boosting);
    const v = Math.min(999, Math.round(kmh));
    this.digits[0] = v > 99 ? Math.floor(v / 100) : BLANK;
    this.digits[1] = v > 9 ? Math.floor(v / 10) % 10 : BLANK;
    this.digits[2] = v % 10;
    this.digits[3] = gear === 'R' ? R : gear;
    this.digits[4] = s.manual ? BLANK : gear === 'R' ? BLANK : D;

    // --- bones: first the car's own, then the arms, whose hands hold on to them
    for (let i = 0; i < rig.bones.length; i++) {
      const p = rig.bones[i].parent;
      if (this.fixed.has(i) || this.fixed.has(p) || this.joint?.has(i)) continue;
      const m = this.moved?.[i] ?? this.local[i];
      if (p < 0) this.now[i].copy(m);
      else this.now[i].multiplyMatrices(this.now[p], m);
    }
    if (!this.joint) this.joint = new Set([...this.joints.L, ...this.joints.R]);
    for (const h of [L, right]) {
      if (h.there || dt === 0) this.target(h.side, h.at, h.p, h.q); // held things have moved by now
      this._arm(h, ay);
    }
    for (let i = 0; i < this.now.length; i++) this.skin[i].multiplyMatrices(this.now[i], this.undo[i]);
    this.started = true;
  }
  _asked(k, l, r) {
    return { gear: l === 'gear', song: l === 'next' || l === 'before', horn: l === 'horn' || r === 'horn', stalk: l === 'stalk' || r === 'stalk', brake: l === 'brake' }[k]; // prettier-ignore
  }
  _own(i) {
    this.moved ??= [];
    return (this.moved[i] ??= new Matrix4());
  }
  _pose(i, q) {
    if (i === undefined) return;
    this._own(i).copy(this.local[i]).multiply(B.makeRotationFromQuaternion(q));
  }
  _turn(i, axis, a) {
    if (i !== undefined) this._pose(i, turned.setFromAxisAngle(axis, a));
  }
  _shift(i, x, y, z) {
    if (i !== undefined)
      this._own(i)
        .copy(this.local[i])
        .multiply(B.makeTranslation(x, y, z));
  }
  // Shoulder, elbow and wrist: two bones of fixed length, with the elbow down and out. Who has to reach far leans over
  _arm(h, ay) {
    const { arm, shoulder } = this.rig,
      [upper, fore, cuff, hand] = this.arms[h.side],
      out = h.side === 'L' ? -1 : 1,
      reach = (arm.upper + arm.fore) * 0.985;
    S.fromArray(shoulder);
    S.z += out * arm.wide;
    S.z -= clamp(ay * 0.002, -0.02, 0.02);
    T.copy(h.p).sub(S);
    let d = T.length();
    if (d > reach) {
      S.addScaledVector(T, (d - reach) / d);
      d = reach;
    }
    T.copy(h.p).sub(S).normalize();
    // the elbow lies on a circle round the line from shoulder to wrist
    const a = (arm.upper ** 2 - arm.fore ** 2 + d * d) / (2 * d),
      r = Math.sqrt(Math.max(0, arm.upper ** 2 - a * a));
    X.set(-0.25, -1, out * 0.62);
    X.addScaledVector(T, -X.dot(T)).normalize();
    E.copy(S).addScaledVector(T, a).addScaledVector(X, r);
    A.makeRotationFromQuaternion(h.q);
    Y.setFromMatrixColumn(A, 1); // the back of the hand
    this._along(upper, S, E, X.negate());
    // the forearm turns half way with the hand, the cuff all the way
    Z.copy(X).add(Y);
    this._along(fore, E, h.p, Z.lengthSq() > 0.05 ? Z : X);
    this._along(cuff, h.p, T.copy(h.p).multiplyScalar(2).sub(E), Y);
    this.now[hand].compose(h.p, h.q, ONE);
    const J = this.joints[h.side];
    for (let i = 0; i < J.length; i++) {
      const b = J[i],
        o = i * 3;
      E3.set(h.pose[o], h.pose[o + 1], h.pose[o + 2]);
      A.copy(this.local[b]).multiply(rotation(E3));
      this.now[b].multiplyMatrices(this.now[this.rig.bones[b].parent], A);
    }
  }
  // A bone from a to b: its -z runs along it, y as near to `up` as it can be
  _along(i, a, b, up) {
    const z = Zz.copy(a).sub(b).normalize(),
      x = Xx.copy(up).cross(z).normalize(),
      y = Yy.copy(z).cross(x);
    this.now[i].makeBasis(x, y, z).setPosition(a);
  }
}
const Xx = new Vector3(),
  Yy = new Vector3(),
  Zz = new Vector3(),
  E3 = new Vector3(),
  RM = new Matrix4(),
  Q1 = new Quaternion(),
  Q2 = new Quaternion(),
  EY = new Vector3(0, 1, 0);
// A joint bends round x, and spreads round y before that; z rolls the thumb
export function rotation(e) {
  Q1.setFromAxisAngle(EY, e.y);
  Q2.setFromAxisAngle(EX, e.x);
  Q1.multiply(Q2);
  if (e.z) Q1.multiply(Q2.setFromAxisAngle(EZ, e.z));
  return RM.makeRotationFromQuaternion(Q1);
}
