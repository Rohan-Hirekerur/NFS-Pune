// What a lamp gives to the surface that is being drawn. It is the sum that three.js does (PhysicalLightingModel, PhongLightingModel) with the same result, but written
// for many lamps on a small graphics chip: in the directions of the city, so that no lamp has to be turned into those of the camera, with one number wherever the library
// works out the same thing in three colours, and with everything that is the same for all lamps worked out once.
import { PhongLightingModel } from 'three/webgpu';
import {
  If,
  cameraPosition,
  cameraViewMatrix,
  clearcoatNormalView,
  clearcoatRoughness,
  diffuseColor,
  diffuseContribution,
  dot,
  float,
  normalWorld,
  positionWorld,
  roughness,
  specularColorBlended,
  vec3,
  vec4,
} from 'three/tsl';
const DULLEST = 0.045, // as smooth as a surface can be for a lamp, which has no size: as in three.js
  F0 = 0.04, // what everything but metal mirrors when seen from the front
  RARE = ['sheen', 'iridescence', 'anisotropy', 'transmission', 'retroreflection', 'diffuseRoughness'];
// How strongly a surface mirrors a lamp, before its colour. N: its normal, V: the way to the eye, rough: from 0 to 1.
// Gives a function of NL (surface and lamp, 0 to 1), nl (the same, not cut off) and h (one divided by the length of the way to the eye and that to the lamp together)
function mirror(N, V, rough) {
  const r2 = rough.max(DULLEST).mul(rough.max(DULLEST)).toVar(),
    a2 = r2.mul(r2).toVar(),
    b2 = a2.oneMinus().toVar(),
    nv = dot(N, V).toVar(),
    NV = nv.clamp().toVar(),
    k = b2.mul(NV).mul(NV).add(a2).sqrt().toVar();
  return (NL, nl, h) => {
    const NH = nl.add(nv).mul(h).clamp().toVar(),
      q = NH.mul(NH).mul(b2).oneMinus().toVar(),
      seen = NL.mul(k)
        .add(NV.mul(b2.mul(NL).mul(NL).add(a2).sqrt()))
        .max(1e-6);
    return a2.div(
      q
        .mul(q)
        .mul(seen)
        .mul(2 * Math.PI),
    );
  };
}
// The surface of the material that is being built. lamp(): adds a lamp of the street. beam(): adds a light of three.js. done(): puts the sum where three.js expects it
export function surface(builder) {
  const model = builder.context.lightingModel,
    R = builder.context.reflectedLight,
    physical = 'clearcoat' in model,
    // A model with a formula of its own, such as the leaves, keeps it, and so does what the city does not have
    own = physical ? RARE.some((k) => model[k] === true) : model.direct !== PhongLightingModel.prototype.direct || model.specular, // prettier-ignore
    metal = physical && !(builder.material.metalnessNode?.isConstNode && builder.material.metalnessNode.value === 0);
  // lamps fade as in three.js. v: the way to the lamp, d2: its length squared
  const reach = (v, d2, range, colour, decay) => {
    const x = d2.div(range.mul(range)).toVar(),
      end = x.mul(x).oneMinus().toVar();
    return colour.mul(d2.max(0.01).log2().mul(decay.mul(-0.5)).exp2().mul(end.mul(end)));
  };
  if (own)
    return {
      lamp(v, range, colour, decay) {
        const d2 = dot(v, v).toVar();
        If(d2.lessThan(range.mul(range)), () => {
          model.direct(
            {
              lightDirection: cameraViewMatrix.mul(vec4(v.mul(d2.inverseSqrt()), 0)).xyz.toVar(),
              lightColor: reach(v, d2, range, colour, decay).toVar(),
              reflectedLight: R,
            },
            builder,
          );
        });
      },
      beam: (data) => model.direct({ ...data, reflectedLight: R }, builder),
      done() {},
    };
  const N = normalWorld.toVar(),
    V = physical ? cameraPosition.sub(positionWorld).normalize().toVar() : null,
    coat = physical && model.clearcoat === true,
    C = coat ? vec4(clearcoatNormalView, 0).mul(cameraViewMatrix).xyz.toVar() : null,
    gloss = physical ? mirror(N, V, roughness) : null,
    lacquer = coat ? mirror(C, V, clearcoatRoughness) : null,
    dull = vec3(0).toVar(), // light that the colour of the surface sends back
    shine = physical ? vec3(0).toVar() : null, // and what is mirrored, for metal without its colour
    rim = metal ? vec3(0).toVar() : null; // and what even metal mirrors without its colour, seen very flat
  // E: the light that arrives, to: the way to the lamp, of length 1. nl: surface and lamp
  const add = (E, to, nl) => {
    const NL = nl.min(1).toVar();
    if (!physical) return void dull.addAssign(E.mul(NL.max(0)));
    const lv = dot(V, to).toVar(),
      h = lv.mul(2).add(2).max(1e-4).inverseSqrt().toVar(),
      VH = lv.add(1).mul(h).clamp().toVar(),
      F = VH.mul(-5.55473).sub(6.98316).mul(VH).exp2().toVar(),
      f = F.mul(1 - F0)
        .add(F0)
        .toVar();
    if (coat) {
      const cl = dot(C, to).clamp().toVar();
      model.clearcoatSpecularDirect.addAssign(E.mul(cl.mul(lacquer(cl, cl, h)).mul(f)));
    }
    const on = coat ? E.mul(NL.max(0)).toVar() : E.mul(NL).toVar(),
      g = gloss(coat ? NL.max(0) : NL, NL, h).toVar();
    dull.addAssign(on.mul(f.oneMinus()));
    if (metal) {
      shine.addAssign(on.mul(g.mul(F.oneMinus())));
      rim.addAssign(on.mul(g.mul(F)));
    } else shine.addAssign(on.mul(g.mul(f)));
  };
  return {
    lamp(v, range, colour, decay) {
      const d2 = dot(v, v).toVar(),
        nl = dot(N, v).toVar(),
        near = d2.lessThan(range.mul(range));
      If(coat ? near : near.and(nl.greaterThan(0)), () => {
        const one = d2.inverseSqrt().toVar();
        add(reach(v, d2, range, colour, decay).toVar(), v.mul(one).toVar(), nl.mul(one));
      });
    },
    // most of the picture lies outside of the headlamps
    beam({ lightDirection, lightColor }) {
      const E = lightColor.toVar();
      If(dot(E, vec3(1)).greaterThan(1e-4), () => {
        const to = vec4(lightDirection, 0).mul(cameraViewMatrix).xyz.toVar(),
          nl = dot(N, to).toVar();
        if (coat) add(E, to, nl);
        else If(nl.greaterThan(0), () => add(E, to, nl));
      });
    },
    done() {
      R.directDiffuse.addAssign(dull.mul(physical ? diffuseContribution : diffuseColor.rgb).mul(float(1 / Math.PI)));
      if (!physical) return;
      const colour = metal ? shine.mul(specularColorBlended).add(rim) : shine;
      R.directSpecular.addAssign(colour.mul(model.multiScatteringCompensation));
    },
  };
}
