// Downloads the CC0 Poly Haven textures and night sky the game uses. Safe to re-run: existing files are kept.
import fs from 'node:fs';
const T = {
    asphalt: 'asphalt_02',
    worn: 'worn_asphalt',
    pavers: 'concrete_pavers_02',
    plaster: 'concrete_wall_004',
    bark: 'bark_brown_02',
    soil: 'forrest_ground_01',
  },
  ONLY_COLOUR = new Set(['plaster', 'bark', 'soil']);
const get = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(40000), headers: { 'User-Agent': 'asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r;
};
const save = async (u, f) => {
  if (fs.existsSync(f)) return `${f} kept`;
  fs.writeFileSync(f, Buffer.from(await (await get(u)).arrayBuffer()));
  return `${f} ${Math.round(fs.statSync(f).size / 1024)} KB`;
};
const jobs = Object.entries(T).map(async ([n, id]) => {
  const j = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
  const pick = (k) => j[k]?.['1k']?.jpg?.url;
  const want = { diff: pick('Diffuse'), nor: pick('nor_gl'), rough: pick('Rough') };
  if (ONLY_COLOUR.has(n)) {
    delete want.nor;
    delete want.rough;
  }
  const miss = Object.entries(want)
    .filter(([, u]) => !u)
    .map(([k]) => k);
  return [
    ...(await Promise.all(
      Object.entries(want)
        .filter(([, u]) => u)
        .map(([k, u]) => save(u, `public/tex/${n}_${k}.jpg`)),
    )),
    ...(miss.length ? [`${id} missing ${miss} (has ${Object.keys(j)})`] : []),
  ];
});
jobs.push(
  (async () => {
    const j = await (await get('https://api.polyhaven.com/files/cobblestone_street_night')).json();
    return [await save(j.hdri['1k'].hdr.url, 'public/env/night.hdr')];
  })(),
);
for (const r of await Promise.allSettled(jobs))
  console.log(r.status === 'fulfilled' ? r.value.join('\n') : `FAILED ${r.reason}`);
