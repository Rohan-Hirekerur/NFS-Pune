// Works out simpler versions of a car's parts beside the page (simpler.js). Every version uses the corners that are there already and only joins them in fewer triangles
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier';
onmessage = async ({ data: parts }) => {
  await M.ready;
  const out = parts.map(({ position, traits, wide, index, versions }) =>
    versions.map(({ error, weights }) => {
      const flags = ['ErrorAbsolute', 'Permissive', 'Prune'],
        [ix] = M.simplifyWithAttributes(index, position, 3, traits, wide, weights, null, 0, error, flags);
      return position.length / 3 > 65535 ? ix : Uint16Array.from(ix);
    }),
  );
  postMessage(
    out,
    out.flat().map((ix) => ix.buffer),
  );
};
