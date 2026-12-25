// The inside of the player's car, for the camera behind the steering wheel (#29). tools/build-cabin.mjs makes the model and works out its shade, driver.js moves hands, needles and lamps.
// It is only drawn while somebody looks out of the car, never in the wet road, and with a material of its own: what shines outside is added up once for each picture into light from ahead,
// from the left and from the right, and every corner of the model knows how much it sees of each. The two strongest street lamps are worked out for every pixel, so their light slides over the
// dashboard and stops where the roof, a pillar or the door is in the way.
import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  attribute,
  cameraProjectionMatrix,
  cross,
  exp,
  float,
  max,
  min,
  mix,
  modelWorldMatrix,
  normalize,
  reflect,
  select,
  smoothstep,
  step,
  texture,
  uniform,
  uniformArray,
  uvec4,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { WEBGL } from '../quality.js';
import { COLS } from '../world/city/panes.js';
import { lit } from '../render/streaks.js';
import { Driver, DIGITS, LAMPS } from './driver.js';
import { DIGIT, paint, paintSong } from './dials.js';
export const TOPS = { maval: { kmh: 240, rpm: 6, red: 4.5 }, retro: { kmh: 280, rpm: 8, red: 7.4 } }; // where the dials end, and where the red begins
const BONES = 64, // room for the bones of either car
  LAMP = 2, // street lamps that slide through the car
  BEHIND = 8, // headlamps in the mirror
  NEAR = 0.03, // metres before the eye where the cabin begins
  DEPTH = 0.03, // it lies in the first part of the depth, before the whole city, so that both are exact
  // how bright: what comes in from the street, the sliding light, the dials, the screen
  SOFT = 2.2,
  HARD = 45,
  DIAL = 1.15,
  SONG = 0.8,
  TYPES = { position: Float32Array, normal: Int8Array, colour: Uint8Array, bones: Uint8Array, weights: Uint8Array, shade: Uint8Array, glow: Uint8Array, sheet: Uint16Array, index: Uint32Array }; // prettier-ignore

// The file as tools/build-cabin.mjs writes it
export function unpack(buffer) {
  const size = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))),
    a = {};
  for (const [k, [from, n]] of Object.entries(head.parts)) a[k] = new TYPES[k](buffer, 4 + size + from, n);
  return { ...head, a };
}
export const loadCabin = async (id) => {
  const r = await fetch(`/car/${id}_cabin.bin`);
  if (!r.ok) throw new Error(`/car/${id}_cabin.bin ${r.status}`);
  return unpack(await r.arrayBuffer());
};

// One for the game: the materials, and whatever they need to know. `fit` puts the inside of a car into it
export class Cabin {
  constructor(around, anisotropy = 8) {
    this.around = around;
    this.skin = Array.from({ length: BONES }, () => new THREE.Matrix4());
    const colour = () => uniform(new THREE.Color(0, 0, 0)),
      u = (this.u = {
        view: uniform(new THREE.Matrix4()).onObjectUpdate(({ object, camera }, self) =>
          self.value.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld),
        ), // worked out here with all digits: three kilometres from the middle of the map the graphics chip would shake the dashboard
        eye: uniform(new THREE.Vector3()),
        paint: colour(),
        front: colour(),
        left: colour(),
        right: colour(),
        dials: colour(), // the glow of the dials on what is before them
        song: colour(),
        at: uniformArray(Array.from({ length: LAMP }, () => new THREE.Vector4(0, 9, 0, 0)), 'vec4'), // prettier-ignore
        of: uniformArray(
          Array.from({ length: LAMP }, () => new THREE.Vector4()),
          'vec4',
        ),
        behind: uniformArray(
          Array.from({ length: BEHIND }, () => new THREE.Vector4()),
          'vec4',
        ),
        lamps: uniformArray(Array.from({ length: LAMPS.length }, () => 0), 'float'), // prettier-ignore
        digits: uniformArray(Array.from({ length: DIGITS }, () => 0), 'float'), // prettier-ignore
        // the windows: x, y and half the width below and above, then two rectangles for the sides, and how far they are from the middle
        low: uniform(new THREE.Vector3()),
        high: uniform(new THREE.Vector3()),
        one: uniform(new THREE.Vector4()),
        two: uniform(new THREE.Vector4()),
        wide: uniform(new THREE.Vector2()),
        lcd: uniform(0),
      }),
      sheet = (this.sheets = {}),
      flat = (t) => Object.assign(t, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy }),
      canvas = document.createElement('canvas');
    paint(canvas, TOPS);
    sheet.dials = flat(new THREE.CanvasTexture(canvas));
    this.board = document.createElement('canvas');
    paintSong(this.board, {});
    sheet.song = flat(new THREE.CanvasTexture(this.board));

    // --- corners
    const M = uniformArray(this.skin, 'mat4'),
      j = uvec4(attribute('bones', 'vec4').mul(255).add(0.5)),
      w = attribute('weights', 'vec4'),
      moved = (v) =>
        M.element(j.x)
          .mul(v)
          .mul(w.x)
          .add(M.element(j.y).mul(v).mul(w.y), M.element(j.z).mul(v).mul(w.z), M.element(j.w).mul(v).mul(w.w)).xyz,
      own = moved(vec4(attribute('position', 'vec3'), 1)).toVar(),
      p = varying(own, 'cabinP'),
      n0 = varying(moved(vec4(attribute('dir', 'vec4').xyz, 0)), 'cabinN'),
      tone = attribute('tone', 'vec4'),
      c0 = varying(mix(tone.rgb.mul(tone.rgb), u.paint, attribute('dir', 'vec4').w), 'cabinC'),
      rough = varying(tone.a, 'cabinR'),
      sees = varying(attribute('shade', 'vec4').mul(vec4(1, 0.5, 0.5, 1)), 'cabinS'),
      glow = varying(attribute('glow', 'vec4'), 'cabinG'),
      seen = u.view.mul(vec4(own, 1)),
      clip = cameraProjectionMatrix.mul(seen),
      far = seen.z.negate(),
      deep = far.sub(NEAR).mul(DEPTH),
      vertex = vec4(clip.xy, WEBGL ? deep.mul(2).sub(far) : deep, far);

    // --- light. How much of a lamp comes through the windows to p
    const soft = (x, a, b, e) => smoothstep(a, a.add(e), x).mul(smoothstep(b, b.sub(e), x)),
      through = (d) => {
        const rise = u.high.y.sub(u.low.y),
          back = u.low.x.sub(u.high.x),
          den = d.x.mul(rise).add(d.y.mul(back)),
          t = u.low.x.sub(p.x).mul(rise).add(u.low.y.sub(p.y).mul(back)).div(max(den, 1e-4)), // prettier-ignore
          k = p.y.add(d.y.mul(t)).sub(u.low.y).div(rise),
          half = mix(u.low.z, u.high.z, k),
          ahead = step(1e-4, den)
            .mul(step(0, t))
            .mul(soft(k, float(0), float(1), float(0.07)))
            .mul(smoothstep(half, half.sub(0.05), abs(p.z.add(d.z.mul(t))))),
          pane = (r, wide) => {
            const s = wide.mul(select(d.z.greaterThan(0), 1, -1)).sub(p.z).div(select(abs(d.z).lessThan(1e-4), 1e-4, d.z)), // prettier-ignore
              x = p.x.add(d.x.mul(s)),
              y = p.y.add(d.y.mul(s));
            return step(0, s)
              .mul(soft(x, r.x, r.z, float(0.05)))
              .mul(soft(y, r.y, r.w, float(0.03)));
          },
          beside = select(d.z.greaterThan(0), sees.z, sees.y);
        return ahead
          .mul(smoothstep(0, 0.1, sees.x))
          .add(max(pane(u.one, u.wide.x), pane(u.two, u.wide.y)).mul(smoothstep(0, 0.07, beside)));
      },
      light = (base, shiny, metal) => {
        const n = normalize(n0).toVar(),
          v = normalize(u.eye.sub(p)).toVar(),
          r = max(shiny, 0.08),
          a2 = r.pow(4).toVar(),
          around = u.front
            .mul(sees.x)
            .add(u.left.mul(sees.y), u.right.mul(sees.z))
            .add(u.front.add(u.left, u.right).mul(sees.w).mul(0.035))
            .add(u.dials.mul(glow.x.mul(glow.x)), u.song.mul(glow.y.mul(glow.y)))
            .toVar(),
          fresnel = float(1).sub(n.dot(v).clamp(0, 1)).pow(5),
          shine = mix(vec3(0.04), base, metal).add(fresnel.mul(float(1).sub(r).mul(0.5))).toVar(), // prettier-ignore
          sum = around.mul(base.mul(float(1).sub(metal))).toVar();
        for (let i = 0; i < LAMP; i++) {
          const at = u.at.element(i),
            of = u.of.element(i),
            to = at.xyz.sub(p).toVar(),
            d = normalize(to).toVar(),
            face = n.dot(d).clamp(0, 1),
            h = normalize(d.add(v)),
            q = n.dot(h).clamp(0, 1),
            peak = a2.div(q.mul(q).mul(a2.sub(1)).add(1).pow(2).mul(4)).min(6);
          sum.addAssign(of.rgb.mul(through(to).mul(face)).mul(base.mul(float(1).sub(metal)).add(shine.mul(peak))));
        }
        // chrome, glass and lacquer mirror the windows and what is behind them
        const m = reflect(v.negate(), n).toVar(),
          panes = u.front
            .mul(smoothstep(0.1, 0.8, m.x))
            .add(u.left.mul(smoothstep(0.2, 0.9, m.z.negate())), u.right.mul(smoothstep(0.2, 0.9, m.z)))
            .add(u.front.add(u.left, u.right).mul(0.08))
            .mul(smoothstep(-0.45, 0.25, m.y))
            .mul(sees.w);
        sum.addAssign(
          panes
            .add(around.mul(0.5))
            .mul(shine)
            .mul(mix(1.6, 0.5, r)),
        );
        return sum;
      };
    const material = (name, colour) => {
      const m = new THREE.MeshBasicNodeMaterial();
      m.name = name;
      m.fog = false;
      m.lights = false;
      m.vertexNode = vertex;
      m.colorNode = Fn(() => vec4(colour(), 1))();
      return m;
    };
    this.solid = material('cabin', () => light(c0, rough, glow.z));

    // --- what is printed, lit or mirrored
    const of = attribute('sheet', 'vec4'),
      place = varying(of.xy, 'cabinU'),
      kind = varying(of.z.mul(65535), 'cabinK'),
      slot = of.w.mul(65535).add(0.5),
      is = (k) => abs(kind.sub(k)).lessThan(0.5),
      on = varying(select(abs(of.z.mul(65535).sub(2)).lessThan(0.5), u.lamps.element(slot.toInt()), select(abs(of.z.mul(65535).sub(3)).lessThan(2.5).and(abs(of.z.mul(65535).sub(3)).greaterThan(1.5)), of.w.mul(65535), 0)), 'cabinL'), // prettier-ignore
      number = varying(select(abs(of.z.mul(65535).sub(3)).lessThan(0.5), u.digits.element(slot.toInt()), 0), 'cabinD');
    this.faces = material('cabin faces', () => {
      const out = vec3(0).toVar(),
        c = texture(sheet.dials, vec2(place.x.add(number.mul(DIGIT.w)), place.y)).rgb.toVar(),
        song = texture(sheet.song, place).rgb;
      If(is(5), () => {
        out.assign(this.mirror(p, n0, u, on)); // slot 1 is one outside
      })
        .ElseIf(is(4), () => {
          out.assign(song.mul(SONG).add(light(vec3(0.004), float(0.2), float(0)).mul(0.5)));
        })
        .ElseIf(is(6), () => {
          out.assign(c0.mul(1.5));
        })
        .ElseIf(is(3), () => {
          out.assign(c.mul(c0).mul(1.7));
        })
        .ElseIf(is(2), () => {
          out.assign(c.mul(mix(0.012, 2.4, on)));
        })
        .Else(() => {
          // dials and signs shine by themselves; stickers, whose slot is 1, wait for a lamp
          out.assign(mix(c.mul(DIAL), light(c.mul(0.8), float(0.45), float(0)), on));
        });
      return out;
    });
    this.root = new THREE.Group();
    this.root.visible = false;
    this.root.name = 'cabin';
    this.meshes = [this.solid, this.faces].map((m) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
      mesh.name = m.name;
      mesh.frustumCulled = false;
      mesh.renderOrder = -5; // first, because it hides a third of the city
      mesh.layers.set(1);
      this.root.add(mesh);
      return mesh;
    });
    this.cars = new Map();
    this.song = { mr: 'पुणे अंडरग्राउंड', en: 'Pune Underground' };
  }

  // What a mirror shows: the sky and the street behind as the car's paint sees them and the lamps of who drives there. The middle one sees it all through the back window
  mirror(p, n0, u, outside) {
    const n = normalize(n0),
      m = reflect(normalize(p.sub(u.eye)), n).toVar(),
      world = normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz),
      out = max(this.around.seen(world).sub(0.03), 0).mul(2.6).add(mix(vec3(0.009, 0.0075, 0.006), vec3(0.006, 0.0075, 0.014), smoothstep(-0.02, 0.12, m.y))).toVar(); // prettier-ignore
    for (let i = 0; i < BEHIND; i++) {
      const q = u.behind.element(i),
        to = q.xyz.sub(p),
        d = to.length(),
        side = cross(normalize(to), m).length().mul(d), // metres beside the lamp
        size = d.mul(0.0035).add(0.09),
        k = exp(side.div(size).pow(2).negate()).add(exp(side.div(size.mul(4.5)).negate()).mul(0.12)).mul(step(m.dot(to), 0).oneMinus()); // prettier-ignore
      out.addAssign(mix(vec3(1.6, 0.05, 0.03), vec3(2.6, 2.4, 2), step(0, q.w)).mul(k.mul(min(abs(q.w), 1))));
    }
    // the frame of the back window and two head rests before it
    const t = float(-1.7).sub(p.x).div(min(m.x, -0.05)),
      y = p.y.add(m.y.mul(t)),
      z = p.z.add(m.z.mul(t)),
      open = smoothstep(0.62, 0.58, abs(z)).mul(smoothstep(u.low.y.add(-0.02), u.low.y.add(0.03), y)).mul(smoothstep(u.high.y.add(0.01), u.high.y.sub(0.03), y)); // prettier-ignore
    return out.mul(mix(0.06, 1, max(open, outside)));
  }

  // The geometry of a car, once
  add(id, data) {
    const { a, plain, rig } = data,
      set = (n, size, whole = true) => new THREE.BufferAttribute(n, size, whole),
      shared = {
        position: set(a.position, 3, false),
        dir: set(a.normal, 4),
        tone: set(a.colour, 4),
        bones: set(a.bones, 4),
        weights: set(a.weights, 4),
        shade: set(a.shade, 4),
        glow: set(a.glow, 4),
      },
      make = (from, to, more) => {
        const g = new THREE.BufferGeometry();
        for (const [k, q] of Object.entries({ ...shared, ...more })) g.setAttribute(k, q);
        g.setIndex(new THREE.BufferAttribute(a.index.slice(from, to), 1));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
        return g;
      },
      driver = new Driver(rig);
    if (rig.bones.length > BONES) throw new Error(`${id} has ${rig.bones.length} bones`);
    this.cars.set(id, { id, rig, driver, geometry: [make(0, plain), make(plain, undefined, { sheet: set(a.sheet, 4) })] }); // prettier-ignore
  }
  // Puts this car's inside into its body. car: from buildCar
  fit(id, car) {
    const c = this.cars.get(id);
    if (!c) return;
    this.car = c;
    this.meshes.forEach((m, i) => (m.geometry = c.geometry[i]));
    car.body.add(this.root);
    const { front, sides, z } = c.rig.windows,
      u = this.u;
    u.low.value.fromArray(front[0]);
    u.high.value.fromArray(front[1]);
    u.one.value.fromArray(sides[0]);
    u.two.value.fromArray(sides[1]);
    u.wide.value.set(z[0], z[1]);
    u.paint.value = car.paint.value;
    u.dials.value.setRGB(...(c.rig.lcd ? [1, 0.36, 0.07] : [0.55, 0.62, 0.8])).multiplyScalar(0.5);
    u.song.value.setRGB(...(c.rig.lcd ? [0.1, 0.5, 0.2] : [0.2, 0.16, 0.6])).multiplyScalar(0.55);
    this.play(this.song);
  }
  // Another song: it stands on the radio
  play(song) {
    this.song = song;
    if (!this.car) return;
    paintSong(this.board, { ...song, lcd: this.car.rig.lcd });
    this.sheets.song.needsUpdate = true;
  }
  get eye() {
    return this.car.rig.eye;
  }
  // s: what the driver does (driver.js). body: the body of the car, already where it stands. eye: from where one looks, in the car. traffic: who may be seen in the mirror
  update(dt, s, body, eye, traffic, time) {
    const { driver } = this.car,
      u = this.u;
    driver.update(dt, s);
    driver.skin.forEach((m, i) => this.skin[i].copy(m));
    for (let i = 0; i < LAMPS.length; i++) u.lamps.array[i] = driver.lamps[i];
    for (let i = 0; i < DIGITS; i++) u.digits.array[i] = driver.digits[i];
    u.eye.value.copy(eye);
    body.updateWorldMatrix(true, false);
    this.shine(inv.copy(body.matrixWorld).invert(), time);
    this.follow(traffic, body);
  }
  // Adds up what shines outside. It comes from the same list as what the paint mirrors
  shine(M, time) {
    const { list, used } = this.around,
      { front, left, right, at, of } = this.u,
      sum = [0, 0, 0, 0, 0, 0, 0, 0, 0],
      best = this.best;
    for (const b of best) b.s = 0;
    for (let i = 0; i < used; i++) {
      const { L, o, pane, fade } = list[i];
      let r, g, b, area, x, y, z;
      if (pane) {
        r = g = b = 0;
        for (let k = 0; k < COLS; k++) {
          r += L[o + 8 + k * 3] / COLS;
          g += L[o + 9 + k * 3] / COLS;
          b += L[o + 10 + k * 3] / COLS;
        }
        area = 4 * L[o + 5] * L[o + 6];
        [x, y, z] = [L[o], L[o + 1], L[o + 2]];
      } else {
        const c = lit(L, o, time);
        if (!c) continue;
        [r, g, b] = c;
        area = L[o + 9] * 0.5;
        [x, y, z] = [(L[o] + L[o + 3]) / 2, (L[o + 1] + L[o + 4]) / 2, (L[o + 2] + L[o + 5]) / 2];
      }
      q.set(x, y, z).applyMatrix4(M); // in the car
      const X = q.x,
        Y = q.y - 1.2,
        Z = q.z,
        d2 = X * X + Y * Y + Z * Z,
        d = Math.sqrt(d2) || 1,
        k = (fade * area) / (d2 + 6),
        level = Math.max(0, 1 - (Y / d) ** 2 * 1.2), // a roof is above
        a = k * level * Math.max(0, X / d) ** 0.8,
        l = k * level * Math.max(0, -Z / d),
        e = k * level * Math.max(0, Z / d);
      sum[0] += r * a;
      sum[1] += g * a;
      sum[2] += b * a;
      sum[3] += r * l;
      sum[4] += g * l;
      sum[5] += b * l;
      sum[6] += r * e;
      sum[7] += g * e;
      sum[8] += b * e;
      // the strongest ones that may shine in, by what they give and not from behind
      const s = k * Math.max(r, g, b) * Math.max(0, Math.min(1, X / d + 0.45)) * (Y > 0 ? 1 : 0.2);
      for (let n = 0; n < best.length; n++)
        if (s > best[n].s) {
          const last = best.pop();
          best.splice(n, 0, Object.assign(last, { s, x: q.x, y: q.y, z: q.z, r: r * k, g: g * k, b: b * k }));
          break;
        }
    }
    front.value.setRGB(sum[0], sum[1], sum[2]).multiplyScalar(SOFT);
    // the car's own headlamps on the wet road before it
    front.value.r += 0.12;
    front.value.g += 0.115;
    front.value.b += 0.105;
    left.value.setRGB(sum[3], sum[4], sum[5]).multiplyScalar(SOFT);
    right.value.setRGB(sum[6], sum[7], sum[8]).multiplyScalar(SOFT);
    // one that is only just among them is as faint as the first one that is not, so none jumps
    const least = best[LAMP].s;
    for (let i = 0; i < LAMP; i++) {
      const b = best[i],
        k = b.s > 0 ? ((b.s - least) / b.s) * HARD : 0;
      at.array[i].set(b.x, b.y, b.z, 0);
      of.array[i].set(b.r * k, b.g * k, b.b * k, 0);
    }
  }
  // The nearest headlamps and tail lamps behind the car
  follow(traffic, body) {
    const B = body.matrixWorld.elements,
      found = this.found;
    found.length = 0;
    for (const t of traffic) {
      if (!t.d) continue;
      const x = t.x - B[12],
        z = t.z - B[14],
        ahead = x * B[0] + z * B[2];
      if (ahead > -2 || ahead < -90 || Math.abs(x * B[8] + z * B[10]) > 14) continue;
      found.push({ t, ahead });
    }
    found.sort((a, b) => b.ahead - a.ahead);
    for (let i = 0; i < BEHIND; i++) {
      const f = found[i >> 1],
        v = this.u.behind.array[i];
      if (!f) {
        v.w = 0;
        continue;
      }
      const { t } = f,
        c = Math.cos(t.h),
        s = Math.sin(t.h),
        comes = c * B[0] + s * B[2] > 0, // it follows, so its headlamps are seen
        single = t.wide < 0.55,
        w = single ? 0 : (i & 1 ? 1 : -1) * t.wide * 0.72,
        l = comes ? t.half : -t.half;
      q.set(t.x + c * l - s * w, (t.y ?? 0) + 0.75, t.z + s * l + c * w).applyMatrix4(inv);
      const near = Math.min(1, (90 + f.ahead) / 25);
      v.set(q.x, q.y, q.z, single && i & 1 ? 0 : comes ? near : -near);
    }
  }
  best = Array.from({ length: LAMP + 1 }, () => ({ s: 0, x: 0, y: 9, z: 0, r: 0, g: 0, b: 0 }));
  found = [];
}
const inv = new THREE.Matrix4(),
  q = new THREE.Vector3();
