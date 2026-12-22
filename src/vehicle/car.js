// Loads the car, merges it by material, and gives the paint NFSU2-style light streaks.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniform, vec2, vec3, float, reflect, positionWorld, cameraPosition, normalWorld, normalWorldGeometry, smoothstep, fract, floor, hash, mix, step, abs, exp, max, attribute, texture } from 'three/tsl';
import { plateTexture } from '../world/signs.js';
import { LIGHT } from '../quality.js';
const LENGTH = { concept: 4.45 }, HEAD = { concept: [0.75, 0.88, 1], retro: [1, 0.84, 0.6] }; // cars not in LENGTH are stored at real size; the older car has yellower halogen lamps
// Street lamps and shop signs reflected in paint, evaluated analytically so they slide with the car.
export const streaks = (U) => { const I = positionWorld.sub(cameraPosition).normalize(), R = reflect(I, normalWorldGeometry), rel = positionWorld.sub(U.pos), ty = float(7.6).sub(rel.y).div(max(R.y, 0.02)), hx = rel.xz.add(R.xz.mul(ty)), s = hx.dot(U.tan).add(U.s), l = hx.dot(U.right).add(U.lat);
  const c = s.div(13), id = floor(c.add(0.5)), ds = c.sub(id).mul(13), sg = step(0.5, fract(id.mul(0.5))).mul(2).sub(1), dl = l.sub(sg.mul(5.6)); const lamp = exp(ds.mul(ds).mul(0.55).add(dl.mul(dl).mul(0.9)).negate()).mul(step(0.02, R.y));
  const sd = R.dot(vec3(U.right.x, 0, U.right.y)), tl = float(14).sub(U.lat.mul(sd.sign())).div(max(abs(sd), 0.05)), hy = rel.y.add(R.y.mul(tl)), hs = rel.xz.add(R.xz.mul(tl)).dot(U.tan).add(U.s), cell = floor(hs.div(4.6)), h = hash(cell.add(sd.sign().mul(71)).add(900));
  const sign = smoothstep(2.6, 3.1, hy).mul(smoothstep(4.7, 4.2, hy)).mul(step(0.08, fract(hs.div(4.6)))).mul(step(0.3, h)).mul(smoothstep(0.05, 0.25, abs(sd))); const hue = fract(h.mul(7.3)), col = mix(mix(vec3(1, 0.12, 0.08), vec3(1, 0.7, 0.3), step(0.3, hue)), vec3(0.1, 0.55, 1), step(0.72, hue));
  return vec3(1, 0.72, 0.42).mul(lamp).mul(9).add(col.mul(sign).mul(2.2)); };
export const streakUniforms = () => ({ pos: uniform(new THREE.Vector3()), tan: uniform(new THREE.Vector2(1, 0)), right: uniform(new THREE.Vector2(0, 1)), s: uniform(0), lat: uniform(0) });

export async function loadCar(id = 'concept', onProgress) {
  const gltf = await new GLTFLoader().loadAsync(`/car/${id}.glb`, onProgress), src = gltf.scene; src.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3()), scale = LENGTH[id] ? LENGTH[id] / Math.max(size.x, size.z) : 1, alongZ = size.z > size.x;
  const wheels = []; src.traverse((o) => { if (/^Wheel(Front|Rear|Back)[LR]$/.test(o.name)) wheels.push(o); });
  const owner = (o) => { for (let p = o; p; p = p.parent) if (wheels.includes(p)) return p; return null; };
  const parts = new Map(); src.traverse((o) => { if (!o.isMesh) return; const w = owner(o), spin = w && !/BrakePad/.test(o.name) && !/BrakePad/.test(o.parent?.name ?? ''), k = `${w ? w.name : 'body'}|${spin ? 1 : 0}|${o.material.uuid}`; if (!parts.has(k)) parts.set(k, { w, spin, mat: o.material, list: [] }); parts.get(k).list.push(o); });
  return { id, gltf, src, box, size, scale, alongZ, wheels, parts };
}
export function buildCar(data, U, paint = {}) {
  const { id, box, scale, alongZ, parts, wheels } = data, root = new THREE.Group(), body = new THREE.Group(); root.add(body); const centre = LENGTH[id] ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(), front = wheels.find((w) => /FrontL/.test(w.name)).getWorldPosition(new THREE.Vector3());
  // model space -> game space: +x forward, y up, wheels on the ground
  const ang = alongZ ? (front.z > centre.z ? Math.PI / 2 : -Math.PI / 2) : front.x > centre.x ? 0 : Math.PI;
  const M = new THREE.Matrix4().makeRotationY(ang).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z));
  const hubs = {}; for (const w of wheels) { // the model's wheel nodes are not at the axle, so take the centre of the wheel itself
    const p = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()).applyMatrix4(M), steer = new THREE.Group(), spin = new THREE.Group(); steer.position.copy(p); steer.add(spin); root.add(steer); hubs[w.name] = { steer, spin, p, front: /Front/.test(w.name) }; }
  // Three materials cover the whole car; colour, roughness, metalness and lamp type travel with the vertices.
  const st = streaks(U), V = cameraPosition.sub(positionWorld).normalize(), F = float(1).sub(normalWorld.dot(V).clamp(0, 1)).pow(5).mul(0.9).add(0.07), tone = attribute('tone', 'vec3'), rm = attribute('rm', 'vec3');
  const paintM = LIGHT ? new THREE.MeshStandardNodeMaterial({ metalness: 0.55, roughness: 0.24 }) : new THREE.MeshPhysicalNodeMaterial({ metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 }); const uPaint = uniform(new THREE.Color(paint.main ?? 0x1d4dff)); paintM.colorNode = mix(vec3(0.004, 0.0045, 0.006), uPaint, tone.x); paintM.emissiveNode = st.mul(F.add(0.05));
  const glassM = new THREE.MeshStandardNodeMaterial({ color: 0x050608, roughness: 0.03, transparent: true, opacity: 0.72 }); glassM.emissiveNode = st.mul(F);
  const restM = new THREE.MeshStandardNodeMaterial(); restM.colorNode = tone; restM.roughnessNode = rm.x; restM.metalnessNode = rm.y; const uHead = uniform(new THREE.Vector3(...(HEAD[id] ?? HEAD.concept)).multiplyScalar(14)); // lamp type is the whole number nearest rm.z; the remainder (±0.24) dims or brightens that spot of the lens
  const lampIs = (v) => step(abs(rm.z.sub(v)), 0.25); restM.emissiveNode = vec3(1, 0.03, 0.02).mul(U.brake).mul(lampIs(1)).add(uHead.mul(lampIs(2))).add(vec3(1, 0.4, 0.05).mul(0.6).mul(lampIs(3))).mul(rm.z.sub(floor(rm.z.add(0.5))).div(0.24).add(1));
  const plateM = new THREE.MeshBasicNodeMaterial(); plateM.colorNode = texture(plateTexture(paint.plate ?? 'MH 12 PU 2004')).rgb.mul(0.32);
  const lin = (h) => new THREE.Color(h).toArray(), LOOK = [[/^Paint 1|Panel Sides/, 'paint', [1, 0, 0]], [/^Paint 2/, 'paint', [0, 0, 0]], [/Glass/, 'glass'], [/License/, 'plate'], [/Brakelight/, 'rest', [0.03, 0, 0], [0.2, 0, 1]], [/Headlight/, 'rest', [0.5, 0.5, 0.5], [0.1, 0, 2]], [/Signallight/, 'rest', [0.3, 0.12, 0.01], [0.2, 0, 3]], [/Rim/, 'rest', lin(paint.rim ?? 0xb9bec8), [0.22, 1, 0]], [/^Spoke/, 'rest', lin(paint.spoke ?? 0xd9a648), [0.3, 1, 0]], [/^Chrome/, 'rest', [0.72, 0.73, 0.76], [0.12, 1, 0]], [/^Lens/, 'rest', [0.55, 0.55, 0.57], [0.08, 0.1, 0]], [/^Trim/, 'rest', [0.012, 0.012, 0.013], [0.5, 0, 0]], [/Tireside/, 'rest', [0.016, 0.016, 0.017], [0.72, 0, 0]], [/Tiretread/, 'rest', [0.01, 0.01, 0.01], [0.9, 0, 0]], [/^Disc/, 'rest', [0.35, 0.35, 0.36], [0.3, 1, 0]], [/^Brake$/, 'rest', [0.45, 0.02, 0.02], [0.4, 0.2, 0]], [/Mirror/, 'rest', [0.8, 0.8, 0.85], [0.03, 1, 0]], [/Interior 3/, 'rest', lin(paint.main ?? 0x1d4dff).map((v) => v * 0.25), [0.7, 0, 0]], [/Interior|Floormat|Dash/, 'rest', [0.02, 0.02, 0.022], [0.8, 0, 0]], [/./, 'rest', [0.03, 0.03, 0.034], [0.5, 0.6, 0]]];
  const lookOf = (n) => LOOK.find(([re]) => re.test(n || 'x')), groups = new Map(), MATS = { paint: paintM, glass: glassM, rest: restM, plate: plateM };
  for (const { w, spin, mat, list } of parts.values()) {
    if (paint.rival && /Interior|Floormat|Dash|Mechanical|Hardware/.test(mat.name)) continue; // never seen inside a rival's dark glass
    const [, kind, col = [0, 0, 0], r3 = [0.3, 0, 0]] = lookOf(mat.name), hidden = kind === 'glass' || kind === 'plate' || /Interior|Floormat|Dash|Mechanical|Hardware|Brake$/.test(mat.name) || (/^Disc/.test(mat.name) && !spin), k = `${w ? w.name : 'body'}|${spin ? 1 : 0}|${kind}|${hidden ? 1 : 0}`;
    if (!groups.has(k)) groups.set(k, { w, spin, kind, hidden, geos: [] }); const inv = w ? new THREE.Matrix4().makeTranslation(-hubs[w.name].p.x, -hubs[w.name].p.y, -hubs[w.name].p.z) : new THREE.Matrix4();
    for (const o of list) { const shade = o.geometry.attributes.color; /* optional: rgb multiplies the part's colour, w is lamp brightness, 0 to 2 */ let g = o.geometry.clone().applyMatrix4(inv.clone().multiply(M).multiply(o.matrixWorld)); const keep = kind === 'plate' ? ['position', 'normal', 'uv'] : ['position', 'normal']; for (const q of Object.keys(g.attributes)) if (!keep.includes(q)) g.deleteAttribute(q); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); const n = g.attributes.position.count, T = new Float32Array(n * 3), R = new Float32Array(n * 3); for (let i = 0; i < n; i++) { T.set(col, i * 3); R.set(r3, i * 3); if (shade) { for (let c = 0; c < 3; c++) T[i * 3 + c] *= shade.getComponent(i, c); R[i * 3 + 2] += (Math.min(2, shade.getW(i)) - 1) * 0.24 * (r3[2] ? 1 : 0); } } if (kind !== 'plate' && kind !== 'glass') { g.setAttribute('tone', new THREE.BufferAttribute(T, 3)); if (kind === 'rest') g.setAttribute('rm', new THREE.BufferAttribute(R, 3)); } groups.get(k).geos.push(g); }
  }
  for (const { w, spin, kind, hidden, geos } of groups.values()) { const mesh = new THREE.Mesh(mergeGeometries(geos), MATS[kind]); mesh.name = `car ${kind}`; if (hidden) mesh.layers.set(1); (w ? (spin ? hubs[w.name].spin : hubs[w.name].steer) : body).add(mesh); }
  return { root, body, hubs, setPaint: (c) => uPaint.value.set(c), size: { L: LENGTH[id] ?? data.size.x * scale, W: (alongZ ? data.size.x : data.size.z) * scale, H: data.size.y * scale } };
}
