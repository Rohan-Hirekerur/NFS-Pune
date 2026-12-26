// A light drizzle (#13): fine streaks in the air around the camera, seen where light falls on them, and small rings where drops meet the wet road. What the weather does
// is worked out in src/game/weather.js. One draw, and nothing is moved here: every drop has a place of its own in a box that repeats itself in all directions, and the
// graphics chip shows the piece of it around the camera. So drops stay where they are in the city while the car drives through them.
// While it is switched off none of this exists: the drops and their shader are only made when the player asks for rain.
import * as THREE from 'three/webgpu';
import {
  Break,
  Fn,
  If,
  Loop,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  exp,
  float,
  hash,
  int,
  ivec2,
  ivec4,
  length,
  mix,
  positionGeometry,
  renderGroup,
  screenSize,
  smoothstep,
  step,
  texture,
  textureLoad,
  uniform,
  uniformArray,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { GRID, TILE, SPAN, FINE, CELL, MOST, BAKED } from '../world/city/grid.js';
import { LAYERS } from '../world/city/light-file.js';
import { LIGHT } from '../quality.js';
import { FALL, Shelter, Weather, under } from '../game/weather.js';
const DROPS = LIGHT ? 1400 : 4800,
  BOX = [32, 10, 32], // metres, after which the drops repeat themselves
  AHEAD = 10, // how far before the camera the middle of the box is, and how far above it
  ABOVE = 2.6,
  FAR = [10, 16], // metres from the middle, over which the drops fade out towards the edge of the box
  NEAR = [1.2, 4.5], // and from the camera
  ROOFS = 6, // so many pieces of flyover and metro are known at the same time
  SHOT = 1 / 45, // seconds of its way that a drop is seen at once, as on a film
  THICK = 0.0019, // half the width of a streak, in metres. Hardly ever as wide as a dot of the screen: then it is one dot wide and as much fainter
  DOT = 0.75, // half of what counts as one dot
  // how bright: in the light of lamps, in the soft light of shops and boards, and in the player's own beam
  LAMP = 0.11,
  SOFT = 0.32,
  BEAM = 0.05;
export const wet = uniform(new THREE.Vector3()).setGroup(renderGroup); // how hard it rains on the road here, the clock of the rings, and how clearly one sees them

// --- on the ground. Every square of the road waits its turn for a drop, which falls somewhere else in it each time
const RING = 0.62, // metres along such a square
  WIDE = 0.21, // how far a ring runs before it is gone
  BEAT = 1.25, // drops a second in each square, at most
  TURNS = 64; // after so many everything repeats, so that the numbers stay small
// Which way the water leans at a place on the ground, as east and south. away: metres from the camera. down: how steeply one looks at it. Null where it is left out
export const rings = LIGHT
  ? null
  : (xz, away, down) =>
      Fn(() => {
        const out = vec2(0).toVar();
        If(wet.x.greaterThan(0).and(away.lessThan(17)), () => {
          // As wide as a dot of the screen at least, and as much flatter: a ring that is too fine to be drawn would sparkle
          const wide = away.mul(1.15).div(screenSize.y).div(down.max(0.05)).mul(0.75).add(0.013).toVar(),
            calm = smoothstep(17, 6, away).mul(float(0.028).div(wide).min(1)).toVar();
          for (const [k, shift] of [0, 0.37].entries()) {
            const at = xz.div(RING).add(shift).toVar(),
              square = at.floor().toVar(),
              id = square.x.mod(128).add(square.y.mod(128).mul(128)).toVar(),
              t = wet.y.mul(BEAT).add(hash(id.add(k * 16384)).mul(TURNS)).toVar(), // prettier-ignore
              turn = t.floor().mod(TURNS),
              age = t.fract().toVar(),
              luck = hash(id.add(turn.mul(16384)).add(k * 16384 * TURNS)).toVar(), // one number, three uses
              spot = vec2(luck.mul(61).fract(), luck.mul(977).fract()).sub(0.5).mul(1 - (2 * WIDE) / RING), // prettier-ignore
              d = at.sub(square).sub(0.5).sub(spot).mul(RING).toVar(),
              r = length(d).max(0.001).toVar(),
              x = r.sub(age.sqrt().mul(WIDE)).div(wide).toVar(),
              fade = age
                .oneMinus()
                .mul(age.oneMinus())
                .mul(smoothstep(WIDE, WIDE * 0.7, r));
            out.addAssign(
              d
                .div(r)
                .mul(x)
                .mul(exp(x.mul(x).negate()))
                .mul(fade)
                .mul(step(luck, wet.x.mul(0.75))),
            );
          }
          out.mulAssign(calm.mul(wet.z).mul(3.4));
        });
        return out;
      })().toVar();

// --- in the air
const mod = (v) => v - Math.floor(v);
export class Rain {
  // lamps: StreetLighting. ground: Town
  constructor({ scene, camera, lamps, ground }) {
    Object.assign(this, { scene, camera, lamps });
    this.weather = new Weather();
    this.shelter = new Shelter(ground);
    this.cover = 0; // how much of the rain a roof keeps off the road here
    this.mesh = null;
    this.drawn = false; // whether the graphics chip has its shader
  }
  _make() {
    const g = new THREE.InstancedBufferGeometry(),
      seed = new Float32Array(DROPS * 4);
    let s = 20261226;
    for (let i = 0; i < seed.length; i++) seed[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = DROPS;
    const v4 = () => new THREE.Vector4(),
      u = (this.u = {
        rain: uniform(0),
        from: uniform(new THREE.Vector3()), // where the box is cut, as a share of it
        fallen: uniform(v4()),
        middle: uniform(new THREE.Vector3()), // of the box, seen from the camera
        wind: uniform(new THREE.Vector3()), // the air, seen from the camera
        lamp: uniform(new THREE.Vector3()), // the player's headlamps, seen from the camera: where, whither, what
        ahead: uniform(new THREE.Vector3(1, 0, 0)),
        beam: uniform(new THREE.Vector4()),
        roof: uniformArray(Array.from({ length: ROOFS }, v4), 'vec4'), // start of a piece seen from the camera, its direction
        size: uniformArray(Array.from({ length: ROOFS }, v4), 'vec4'), // how long, half its width, its height at both ends
        roofs: uniform(0),
      }),
      m = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        side: THREE.DoubleSide,
        forceSinglePass: true, // or it would be drawn twice
      }),
      light = varying(vec3(0), 'rainLight'),
      place = varying(vec2(0), 'rainPlace');
    m.name = 'drizzle';
    m.vertexNode = Fn(() => {
      const seed = attribute('seed', 'vec4'),
        kind = int(seed.w.mul(FALL.length)).toVar(),
        q = positionGeometry.xy,
        box = vec3(...BOX),
        p = seed.xyz.add(u.from).add(vec3(0, u.fallen.element(kind), 0)).fract().sub(0.5).mul(box).toVar(), // prettier-ignore
        at = p.add(u.middle).toVar(), // seen from the camera, in the directions of the city
        a = cameraViewMatrix.mul(vec4(at, 0)).xyz.toVar(),
        away = length(at).toVar(),
        out = vec4(2, 2, 2, 1).toVar(), // nowhere
        seen = smoothstep(FAR[1], FAR[0], length(p.xz))
          .mul(smoothstep(NEAR[0], NEAR[1], away))
          .mul(step(seed.w.mul(FALL.length).fract(), u.rain))
          .toVar(),
        wide = cameraProjectionMatrix.element(0).element(0).reciprocal().toVar();
      place.assign(vec2(q.x, q.y));
      light.assign(vec3(0));
      If(
        seen
          .greaterThan(0)
          .and(a.z.lessThan(-0.7))
          .and(a.x.abs().lessThan(a.z.negate().mul(wide).add(1))),
        () => {
          // under a roof it is dry
          Loop({ start: int(0), end: int(u.roofs), type: 'int', condition: '<' }, ({ i }) => {
            const r = u.roof.element(i),
              z = u.size.element(i),
              dx = at.x.sub(r.x),
              dz = at.z.sub(r.y),
              s = dx.mul(r.z).add(dz.mul(r.w)).toVar(),
              o = dz.mul(r.z).sub(dx.mul(r.w)).abs();
            seen.mulAssign(
              smoothstep(z.y.sub(0.7), z.y, o)
                .max(step(s, 0))
                .max(step(z.x, s))
                .max(step(mix(z.z, z.w, s.div(z.x)), at.y)),
            );
          });
          If(seen.greaterThan(0), () => {
            light.assign(this._light(at, seed).mul(seen));
            // The way it goes while the picture is taken, seen from the car. The longer that is, the less light every bit of it sends
            const way = u.wind
                .sub(vec3(0, vec4(...FALL).element(kind), 0))
                .mul(SHOT)
                .toVar(),
              b = cameraViewMatrix.mul(vec4(at.sub(way), 0)).xyz.toVar(),
              rows = screenSize.y.mul(0.5).toVar();
            b.z.assign(b.z.min(-0.5));
            const A = cameraProjectionMatrix.mul(vec4(a, 1)).toVar(),
              B = cameraProjectionMatrix.mul(vec4(b, 1)).toVar(),
              look = screenSize.x.div(screenSize.y),
              P = A.xy.div(A.w).mul(vec2(look, 1)).mul(rows).toVar(), // in dots
              Q = B.xy.div(B.w).mul(vec2(look, 1)).mul(rows).toVar(),
              d = Q.sub(P).toVar(),
              l = length(d).max(0.01).toVar(),
              n = d.div(l).toVar(),
              real = cameraProjectionMatrix.element(1).element(1).mul(THICK).mul(rows).div(A.w).toVar(),
              w = real.max(DOT).toVar(),
              C = mix(A, B, q.y).toVar();
            light.mulAssign(real.div(w).mul(float(FALL[1] * SHOT).div(length(way).max(FALL[0] * SHOT)).pow(0.55))); // prettier-ignore
            // soft edges need room: the quad is twice as wide as the streak, and a dot longer at both ends
            C.xy.addAssign(
              vec2(n.y.negate(), n.x)
                .mul(q.x.mul(w).mul(2))
                .add(n.mul(q.y.mul(2).sub(1).mul(DOT)))
                .div(rows)
                .div(vec2(look, 1))
                .mul(C.w),
            );
            out.assign(C);
          });
        },
      );
      return out;
    })();
    m.colorNode = light.mul(
      exp(place.x.mul(place.x).mul(-4)) // across
        .mul(place.y.mul(place.y.oneMinus()).mul(4).sqrt()), // and towards both ends
    );
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'drizzle';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.layers.set(1);
    this.mesh.onBeforeRender = () => (this.drawn = true);
    this.scene.add(this.mesh);
  }
  // The light that a drop at `at` (seen from the camera) sends to the camera. A drop is a lens: it is brightest where a lamp stands behind it
  _light(at, seed) {
    const { grid, baked } = this.lamps,
      u = this.u,
      SIDE = SPAN * FINE,
      sum = vec3(0).toVar(),
      world = at.add(cameraPosition).toVar(),
      look = at.normalize().toVar(),
      // the patch of the street below, as in streetlights.js
      p = world.xz.sub(vec2(GRID.x0, GRID.z0)).div(CELL).floor().toVar(),
      c = ivec2(p.sub(p.add(0.5).div(SIDE).floor().mul(SIDE))).toVar(),
      row = c.y.div(FINE).mul(SPAN).add(c.x.div(FINE)).toVar(),
      ids = ivec4(
        textureLoad(grid.cellTex, ivec2(c.x.mul(MOST / 4), c.y))
          .mul(255)
          .add(0.5),
      ).toVar(), // the four strongest are enough
      share = float(1).toVar();
    If(ids.x.greaterThanEqual(BAKED), () => {
      ids.x.subAssign(BAKED);
      if (!baked) return;
      const flat = baked._place(world).toVar(),
        above = world.y.sub(texture(baked.high, flat).level(0).r),
        t = above.max(0).sqrt().sub(1).clamp(0, LAYERS - 1).toVar(), // prettier-ignore
        low = t.floor().min(LAYERS - 2),
        layer = (k) => texture(baked.layers, flat).depth(int(k)).level(0),
        here = baked._light(mix(layer(low), layer(low.add(1)), t.sub(low))).toVar();
      share.assign(here.a);
      sum.assign(here.rgb.mul(SOFT));
    });
    const q = p.add(0.5).div(FINE).floor().add(0.5),
      own = world
        .sub(vec3(GRID.x0, 0, GRID.z0))
        .sub(vec3(q.x, 0, q.y).mul(TILE))
        .toVar();
    Loop(4, ({ i }) => {
      const id = ids.element(int(i)).toVar();
      If(id.equal(0), () => {
        Break();
      });
      const a = textureLoad(grid.tableTex, ivec2(id.sub(1).mul(2), row)).toVar(),
        v = a.xyz.sub(own).toVar(),
        d2 = dot(v, v).toVar();
      If(d2.lessThan(a.w.mul(a.w)), () => {
        const b = textureLoad(grid.tableTex, ivec2(id.sub(1).mul(2).add(1), row)).rgb,
          to = v.div(d2.sqrt()).toVar(),
          end = d2.div(a.w.mul(a.w)).oneMinus();
        sum.addAssign(
          b
            .mul(share)
            .mul(LAMP)
            .mul(end.mul(end))
            .div(d2.add(2))
            .mul(smoothstep(-0.05, 0.55, to.y).mul(0.9).add(0.1)) // a lamp shines down
            .mul(dot(to, look).max(0).pow(8).mul(3).add(0.5)),
        );
      });
    });
    const v = at.sub(u.lamp).toVar(),
      d = length(v).max(0.5).toVar(),
      on = smoothstep(u.beam.w, mix(u.beam.w, 1, 0.6), dot(v, u.ahead).div(d));
    sum.addAssign(u.beam.rgb.mul(on).div(d.pow(1.35)).mul(BEAM));
    // no two drops are alike
    const luck = seed.x.mul(37).fract();
    return sum.mul(luck.mul(luck).mul(1.5).add(0.45));
  }
  // Once for every picture. wish: the player's choice. dry: true in the garage. car: the player's (buildCar). vx, vz: how it moves. y: its road
  update(dt, step, { wish, dry, car, vx, vz, y }) {
    const W = this.weather,
      rain = W.update(dt, step, wish);
    wet.value.x = 0;
    if (wish !== 'off' && !this.mesh) this._make();
    if (!this.mesh) return;
    // Until it has been drawn once it is there, with no drop in sight. So its shader is made while the game starts or the settings are open, not when the first drops fall
    this.mesh.visible = !dry && (rain > 0 || !this.drawn);
    if (!this.mesh.visible) return;
    const u = this.u,
      e = this.camera.matrixWorld.elements,
      c = [e[12], e[13], e[14]],
      flat = Math.hypot(e[8], e[10]) || 1,
      m = [c[0] - (e[8] / flat) * AHEAD, c[1] + ABOVE, c[2] - (e[10] / flat) * AHEAD];
    u.rain.value = rain;
    u.middle.value.set(m[0] - c[0], ABOVE, m[2] - c[2]);
    u.from.value.set(mod((W.gone[0] - m[0]) / BOX[0]), mod(-m[1] / BOX[1]), mod((W.gone[1] - m[2]) / BOX[2]));
    u.fallen.value.fromArray(W.fallen.map((f) => mod(-f / BOX[1])));
    u.wind.value.set(W.wind[0] - vx, 0, W.wind[1] - vz);
    {
      const { position: p, rotation } = car.root,
        { lights: at } = car.info,
        [l] = car.beams,
        ch = Math.cos(rotation.y),
        sh = -Math.sin(rotation.y);
      u.lamp.value.set(p.x + ch * at.x - c[0], p.y + at.y - c[1], p.z + sh * at.x - c[2]);
      u.ahead.value.set(ch * 24, l.target.position.y - at.y, sh * 24).normalize();
      const k = l.intensity * car.beams.length;
      u.beam.value.set(l.color.r * k, l.color.g * k, l.color.b * k, Math.cos(l.angle));
    }
    const near = this.shelter.near(m[0], m[2], FAR[1], ROOFS);
    u.roofs.value = near.length;
    near.forEach((r, i) => {
      u.roof.array[i].set(r.x - c[0], r.z - c[2], r.tx, r.tz);
      u.size.array[i].set(r.l, r.half, r.top - c[1], r.end - c[1]);
    });
    const { x, z } = car.root.position;
    this.cover += ((under(near, x, y + 1, z) ? 1 : 0) - this.cover) * Math.min(1, step * 4);
    // at speed nobody can make out a ring: it would only sparkle
    const clear = 1 - 0.85 * Math.min(1, Math.max(0, Math.hypot(vx, vz) - 4) / 14);
    wet.value.set(rain * (1 - this.cover), mod((W.time * BEAT) / TURNS) * (TURNS / BEAT), clear);
  }
}
