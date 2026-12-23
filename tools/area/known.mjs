// What a part of the city is known for. The map lists what stands there, not what people care about. Wikidata knows the places that somebody wrote an article about, with positions and names in Marathi.
// The rest, where people eat, meet and stroll, no database knows: that step is for a person, and it is the first one on the list.
import { toXZ } from './world.mjs';
const DULL =
  /neighbou?rhood|suburb|district|division|constituency|settlement|village|locality|city|taluka|municipal|organi[sz]ation|company|branch|transit|metro|bus station/i; // too large to see, or on the map already
export async function known([w, s, e, n]) {
  const corner = (k, x, y) => `bd:serviceParam wikibase:corner${k} "Point(${x} ${y})"^^geo:wktLiteral.`,
    query = `SELECT ?i ?en ?mr ?c ?kind ?links WHERE { SERVICE wikibase:box { ?i wdt:P625 ?c. ${corner('West', w, s)} ${corner('East', e, n)} } ?i wikibase:sitelinks ?links. FILTER(?links > 0) OPTIONAL { ?i rdfs:label ?en FILTER(lang(?en)="en") } OPTIONAL { ?i rdfs:label ?mr FILTER(lang(?mr)="mr") } OPTIONAL { ?i wdt:P31/rdfs:label ?kind FILTER(lang(?kind)="en") } } LIMIT 500`;
  const r = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`, {
    headers: { 'user-agent': 'open-map-builder/1.0' },
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error(`Wikidata answered ${r.status}`);
  const m = new Map();
  for (const b of (await r.json()).results.bindings) {
    const id = b.i.value.split('/').pop(),
      [lon, lat] = /\(([-\d.]+) ([-\d.]+)\)/.exec(b.c.value).slice(1).map(Number),
      o = m.get(id) ?? {
        id,
        en: b.en?.value ?? '',
        mr: b.mr?.value ?? '',
        kinds: [],
        links: Number(b.links.value),
        lon,
        lat,
      };
    if (b.kind && !o.kinds.includes(b.kind.value)) o.kinds.push(b.kind.value);
    m.set(id, o);
  }
  return [...m.values()].sort((a, b) => b.links - a.links);
}
// list: what known() found, or null when it could not be asked. play: the edge of the drivable part
export function keyPlaces(list, play, title) {
  const xs = play.map((p) => p[0]),
    zs = play.map((p) => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs),
    name = (p) => (p.en && p.mr ? `${p.en} (${p.mr})` : p.en || p.mr);
  const all = (list ?? [])
      .filter((p) => (p.en || p.mr) && !p.kinds.some((k) => DULL.test(k)))
      .map((p) => {
        const [x, z] = toXZ(p.lon, p.lat).map(Math.round);
        return { ...p, at: [x, z], out: Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1)) };
      }),
    near = all.filter((p) => p.out < 60),
    edge = all.filter((p) => p.out >= 60 && p.out < 400);
  return [
    {
      id: 'key-places',
      part: 'places',
      weight: 99,
      what: `Decide together what ${title} is known for`,
      now: `${
        !list
          ? 'Wikidata could not be asked this time.'
          : near.length
            ? `Wikidata knows ${near
                .slice(0, 12)
                .map((p) => p.en || p.mr)
                .join(', ')}. It does not know where people eat, meet and stroll.`
            : 'Wikidata knows no place here. People who live there do.'
      }${edge.length ? ` Just outside the edge: ${edge.map((p) => `${name(p)}, ${Math.round(p.out)} m`).join('; ')}. Moving the edge (\`"play"\` in area.json) would take ${edge.length === 1 ? 'it' : 'them'} in.` : ''}`,
      fix: 'Search the web for what people come here for: food and tea, shops, temples, theatres, gardens, hills, statues, festivals, old stories and local jokes. Show the user the list with a suggestion for each (real name for a public place, an invented twin for a business, a sign, or a joke), agree on it, and write it down as notes here. An area cannot be opened before this is ticked.',
    },
    ...near.map((p) => ({
      id: `known-${p.id}`,
      part: 'places',
      weight: 8 + Math.min(2, p.links / 10),
      what: `Well known: ${name(p)}${p.kinds.length ? `, ${p.kinds[0]}` : ''}`,
      now: 'Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off.',
      fix: 'Look at it in the game and compare with photos on Wikimedia Commons. Would someone from here recognise it? If not, it needs a gate, a sign or a model of its own:',
      at: p.at,
    })),
  ];
}
