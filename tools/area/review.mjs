// Looks over a finished draft and lists what the script could not build, or had to guess. Each finding says what, where, what stands there now, and how to put it right.
// { id, part, weight, what, now, fix, at: [x, z], osm: 'way/123' }. The id stays the same from one run to the next, so that ticks and notes survive.
import { naming, ROADLIKE } from './auto.mjs';
const R = Math.round,
  plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`,
  some = (l, n = 12) => l.slice(0, n).join(', ') + (l.length > n ? ` and ${l.length - n} more` : '');
export const PARTS = {
  roads: 'Streets: wrong or missing',
  places: 'Places people would recognise',
  names: 'Names and signs',
  looks: 'Smaller things',
};
export function review(o) {
  const {
      A,
      osm,
      ways,
      nodesT,
      nodes,
      pts,
      centroid,
      inPlay,
      at,
      ground,
      dist,
      edges,
      buildings,
      stats,
      landmarks,
      SITES,
      SPAN,
      LINE,
      NAMED,
      nameFor,
      keys,
      boards,
      SIG,
      signals,
      found,
      pois,
      SIGNS,
      places,
      gEdges,
      graph,
      UP,
      RIVER,
      bars,
      nearest,
      CLASS,
      km,
    } = o,
    F = [],
    add = (part, weight, id, what, now, fix, pos, ref) =>
      F.push({ id, part, weight: R(weight * 10) / 10, what, now, fix, at: pos?.map(R), osm: ref }),
    len = (p) => p.slice(1).reduce((s, q, i) => s + dist(q, p[i]), 0),
    mid = (p) => p[p.length >> 1],
    label = (g) => {
      const [mr, en] = naming(g);
      return en && mr ? `${en} (${mr})` : en || mr || 'no name';
    },
    where = (x, z) => {
      const n = nearest(x, z, 60)?.e,
        e = n?.name
          ? n
          : edges.reduce(
              (b, q) => {
                const d = Math.min(...q.p.map((r) => dist(r, [x, z])));
                return q.name && d < b.d ? { d, e: q } : b;
              },
              { d: 1e9 },
            ).e;
      return e?.name ? nameFor(e.name)[1] : '';
    };

  // --- streets
  const high = new Map();
  for (const { w, over } of SPAN.high) {
    const p = pts(w);
    if (UP.has(w.id)) continue;
    if (!p.some(([x, z]) => inPlay(x, z))) continue;
    const k = w.tags.name ?? `over ${over.tags.name ?? over.tags.railway ?? 'another road'}`,
      q = high.get(k) ?? { w, L: 0, p, over };
    q.L += len(p);
    high.set(k, q);
  }
  for (const [k, q] of high)
    add(
      'roads',
      9,
      `flyover-${q.w.id}`,
      `Flyover left out: ${k}, ${R(q.L)} m`,
      'The road stops at both ends of it, behind barricades or as a dead end.',
      'If the road underneath can be left out: lift the ground with `"rises"` in area.json, as for Garware Bridge in areas/deccan. To drive over and under it: `"flyovers"`, see areas/README.md.',
      mid(q.p),
      `way/${q.w.id}`,
    );
  for (const w of ways)
    if (ROADLIKE.test(w.tags.highway) && w.tags.tunnel === 'yes') {
      const p = pts(w);
      if (p.some(([x, z]) => inPlay(x, z)))
        add(
          'roads',
          8,
          `tunnel-${w.id}`,
          `Underpass left out: ${label(w.tags)}, ${R(len(p))} m`,
          'Nothing: the road stops at both ends.',
          'Needs new work in the game (a road below the ground).',
          mid(p),
          `way/${w.id}`,
        );
    }
  {
    const up = new Map(),
      root = (n) => {
        while (up.has(n) && up.get(n) !== n) n = up.get(n);
        return n;
      };
    // with the lanes of flyovers and bridges. Those cut a street into pieces: only the first is still in `edges`
    for (const e of graph.edges) {
      up.set(e.a, up.get(e.a) ?? e.a);
      up.set(e.b, up.get(e.b) ?? e.b);
      up.set(root(e.a), root(e.b));
    }
    const G = new Map();
    for (const e of graph.edges) {
      if (!edges[e.id]) continue;
      const r = root(e.a),
        g = G.get(r) ?? { L: 0, e };
      g.L += edges[e.id].len;
      if (edges[e.id].len > edges[g.e.id].len) g.e = e;
      G.set(r, g);
    }
    const l = [...G.values()]
      .sort((a, b) => b.L - a.L)
      .slice(1)
      .filter((g) => g.L > 30);
    for (const g of l) {
      const e = edges[g.e.id];
      add(
        'roads',
        5 + Math.min(3, g.L / 200),
        `island-${e.a}-${e.b}`,
        `${R(g.L)} m of street around ${nameFor(e.name)[1] || `an unnamed lane${where(...mid(e.p)) ? ` near ${where(...mid(e.p))}` : ''}`} is cut off from the rest`,
        'No traffic reaches it and you cannot drive to it.',
        'Usually a missing link in the map data, or a road that only joins outside the area. Move the edge (`"play"`) to include the link or to leave the piece out:',
        mid(e.p),
      );
    }
  }
  for (const e of edges) {
    if (e.c[2] > 1) continue;
    let run = 0,
      worst = null;
    for (let i = 1; i < e.p.length; i++) {
      const tight = e.room[i] < e.c[0] * 0.68 && inPlay(...e.p[i]);
      run = tight ? run + dist(e.p[i], e.p[i - 1]) : 0;
      if (run > 18 && run > (worst?.run ?? 0)) worst = { run, p: e.p[i], hw: e.room[i] };
    }
    if (worst)
      add(
        'roads',
        5 + (1 - e.c[2]),
        `narrow-${e.a}-${e.b}`,
        `${nameFor(e.name)[1] || `An unnamed road near ${where(...worst.p) || 'the edge'}`} is squeezed to ${(worst.hw * 2).toFixed(1)} m for ${R(worst.run)} m`,
        `Houses on the map stand in the way, so the road became narrower than the usual ${(e.c[0] * 2).toFixed(0)} m.`,
        'Check on the map which is wrong. A house that is in the way: `"clear": [["house", x, z, radius]]`. A road that really is narrow: `"widths": {"Road name": [half width, footpath, importance]}`:',
        worst.p,
      );
  }
  {
    const steep = [];
    for (const e of edges) {
      if (e.c[2] > 2) continue;
      for (let i = 3; i < e.p.length; i++) {
        const L = len(e.p.slice(i - 3, i + 1)),
          g = Math.abs(ground(...e.p[i]) - ground(...e.p[i - 3])) / L;
        if (g > 0.1 && inPlay(...e.p[i])) steep.push({ g, p: e.p[i], e });
      }
    }
    steep.sort((a, b) => b.g - a.g);
    const l = steep.filter((s, i) => !steep.slice(0, i).some((q) => dist(q.p, s.p) < 90)).slice(0, 6);
    for (const s of l)
      add(
        'roads',
        3 + s.g * 10,
        `steep-${s.e.a}-${s.e.b}`,
        `Steep: ${R(s.g * 100)}% on ${nameFor(s.e.name)[1] || `a lane near ${where(...s.p) || 'the edge'}`}`,
        'The ground follows the height data, which sees roofs and trees as well.',
        'If the street is not that steep, add the opposite bump with `"rises"` (h may be negative):',
        s.p,
      );
  }
  for (const s of SIG)
    if (!signals.some((q) => dist([q.x, q.z], s.c) < 2))
      add(
        'roads',
        4,
        `signal-${R(s.c[0] / 10)}-${R(s.c[1] / 10)}`,
        `Signals left out near ${where(...s.c) || 'a junction'}`,
        'Traffic crosses here without lights.',
        'The junction is drawn in a way the script does not follow, often because its arms are very short. Look at it on the map first.',
        s.c,
      );
  {
    const l = SIG.length ? [] : ['none'];
    if (l.length)
      add(
        'roads',
        3,
        'signals-none',
        'The map knows no traffic signals here',
        'No junction has lights.',
        'If there are signals in reality, add them to OpenStreetMap; the next `--download` brings them in.',
      );
  }

  // --- places
  const done = (x, z) =>
      SITES.some(
        (s) => dist([s.x ?? s.p[0], s.z ?? s.p[1]], [x, z]) < 30 && !['metro', 'skywalk', 'pump'].includes(s.k),
      ),
    rank = (g) =>
      (g.wikidata || g.wikipedia ? 5 : 0) +
      (g.tourism && /attraction|museum|artwork|viewpoint|theme_park|zoo/.test(g.tourism) ? 4 : 0) +
      (g.historic ? 4 : 0) +
      (/theatre|planetarium|arts_centre/.test(g.amenity ?? '') ? 5 : 0) +
      (g.amenity === 'place_of_worship' ? 2.5 : 0) +
      (/^(college|university|marketplace|townhall|bus_station)$/.test(g.amenity ?? '') ? 3 : 0) +
      (/^(stadium|sports_centre)$/.test(g.leisure ?? '') ? 3 : 0) +
      (/^(park|garden)$/.test(g.leisure ?? '') ? 2 : 0) +
      (g.amenity === 'hospital' || g.amenity === 'cinema' || g.shop === 'mall' ? 2 : 0) +
      (g.man_made === 'tower' || g.man_made === 'water_tower' ? 2 : 0),
    kind = (g) =>
      (g.historic && g.historic !== 'yes'
        ? g.historic
        : (g.tourism ??
          (g.amenity === 'place_of_worship'
            ? ({
                hindu: 'temple',
                muslim: 'mosque',
                christian: 'church',
                buddhist: 'vihar',
                jain: 'Jain temple',
                sikh: 'gurudwara',
              }[g.religion] ?? 'place of worship')
            : g.amenity) ??
          g.leisure ??
          g.man_made ??
          g.shop ??
          'place')
      ).replaceAll('_', ' ');
  const P = [];
  for (const e of osm) {
    const g = e.tags;
    if (!g?.name || e.type === 'relation' || g.highway || g.boundary || g.railway || g.public_transport || g.route)
      continue;
    const v = rank(g),
      p = e.type === 'node' ? nodes.get(e.id) : centroid(pts(e));
    if (v < 2 || !p || !Number.isFinite(p[0]) || !o.inScene(...p) || done(...p)) continue;
    const road = Math.min(...edges.filter((q) => q.c[2] < 3).map((q) => Math.min(...q.p.map((r) => dist(r, p))))),
      size =
        e.type === 'way'
          ? Math.sqrt(
              Math.abs(
                pts(e).reduce((s, a, i, l) => {
                  const b = l[(i + 1) % l.length];
                  return s + a[0] * b[1] - b[0] * a[1];
                }, 0) / 2,
              ),
            )
          : 0;
    P.push({
      e,
      g,
      p,
      v: v + Math.min(2, size / 60) - Math.max(0, (road - 25) / 40),
      size,
      road,
      block: at(...p) === 3,
    });
  }
  P.sort((a, b) => b.v - a.v);
  const uniq = P.filter(
    (q, i) => !P.slice(0, i).some((r) => r.g.name === q.g.name || (r.e.type !== q.e.type && dist(r.p, q.p) < 15)),
  );
  const big = uniq.filter((q) => q.v > 2.6).slice(0, 20),
    small = uniq.filter((q) => !big.includes(q));
  for (const q of big)
    add(
      'places',
      q.v,
      `place-${q.e.type}-${q.e.id}`,
      `${label(q.g)}, ${kind(q.g)}${q.road > 90 ? ' (far from the road)' : ''}`,
      q.block
        ? 'A plain building without its own look.'
        : /park|garden/.test(q.g.leisure ?? '')
          ? 'Grass and trees, without its own gate or statues.'
          : 'Nothing marks it.',
      q.v > 6
        ? 'These are worth a model of their own, in tools/landmarks/parts, with their position in sites_hand.js there. Photos: Wikimedia Commons:'
        : 'For these a gate, a sign or a small shrine is enough. `"landmarks"` in area.json places a model that exists already, for example `{"k": "shrine", "x": 0, "z": 0, "h": 0}`:',
      q.p,
      `${q.e.type}/${q.e.id}`,
    );
  if (small.length)
    add(
      'places',
      1,
      'places-more',
      `${plural(small.length, 'smaller place has', 'smaller places have')} nothing of their own yet`,
      `${some(
        small.map((q) => `${label(q.g)}, ${kind(q.g)} (${R(q.p[0])}, ${R(q.p[1])})`),
        16,
      )}.`,
      'Optional. A wall, a gate or a sign where you pass close by.',
    );
  const water = ways.filter(
    (w) =>
      (w.tags.waterway || w.tags.natural === 'water') &&
      pts(w).some(([x, z]) => inPlay(x, z) && RIVER.shore(x, z) > 25), // the Mutha is drawn (river.mjs)
  );
  if (water.length)
    add(
      'places',
      4,
      'water',
      `Water is not drawn: ${plural(water.length, 'stream or pond', 'streams and ponds')}${water.some((w) => w.tags.name) ? ` (${some([...new Set(water.filter((w) => w.tags.name).map((w) => label(w.tags)))], 6)})` : ''}`,
      'Dry land, and the small bridges over it look like ordinary street.',
      'Needs new work in the game: a ditch or a water surface, and railings on the small bridges.',
      mid(pts(water.sort((a, b) => len(pts(b)) - len(pts(a)))[0])),
      `way/${water[0].id}`,
    );
  if (LINE.sites.length) {
    const lost = found.filter((f) => f.k === 'pier'),
      plain = LINE.sites
        .filter(
          (s) =>
            s.k === 'station' &&
            !A.sites.some((q) => q.k === 'station' && q.look && Math.hypot(q.x - s.x, q.z - s.z) < 40),
        )
        .map((s) => s.en);
    add(
      'places',
      lost.length > 4 ? 5 : 2,
      'metro',
      `The metro line was built from the map: ${plural(LINE.sites.filter((s) => s.k === 'metro').length, 'piece')} and ${plural(LINE.sites.filter((s) => s.k === 'station').length, 'station')}`,
      `${lost.length ? `${plural(lost.length, 'pillar')} had no room beside the tarmac and ${lost.length === 1 ? 'is' : 'are'} missing. ` : ''}${found
        .filter((f) => f.k === 'legs')
        .map((f) => `${f.t} has fewer legs than it should, with road on both sides. `)
        .join(
          '',
        )}${plain.length ? `The usual blue-green shell, without what is special about the station: ${plain.join(', ')}. ` : ''}${A.landmarks.some((l) => l.k === 'metrogate') ? '' : 'The street entrances are missing. '}The lifts are missing.`,
      'Compare with photos. Entrances are placed with `metrogate` under `landmarks` in area.json: n is the Marathi name of the station, h the way out to the street, side where the road runs (1 right, -1 left).',
      lost[0] ? [lost[0].x, lost[0].z] : [LINE.sites[0].x, LINE.sites[0].z],
    );
  }

  // --- names and signs
  const live = [...new Set(edges.filter((e) => e.name && e.p.some(([x, z]) => inPlay(x, z))).map((e) => e.name))],
    bare = live.filter((n) => !/[ऀ-ॿ]/.test(nameFor(n)[0] ?? ''));
  if (bare.length)
    add(
      'names',
      6,
      'road-names',
      `${plural(bare.length, 'street has', 'streets have')} no Marathi name on the map`,
      'They have no road board, and only the English name appears on screen.',
      `Fill in \`"names"\` in area.json: ${some(
        bare.map((n) => `\`"${n}": ["", "${NAMED.get(n)?.[1] ?? n}"]\``),
        40,
      )}`,
    );
  const unboarded = live.filter((n) => !bare.includes(n) && !keys.some((k) => nameFor(k)[0] === nameFor(n)[0]));
  if (unboarded.length)
    add(
      'names',
      2,
      'road-boards',
      `${plural(unboarded.length, 'street has', 'streets have')} no road board: only the ${o.ROADS_MOST} biggest fit on the sheet`,
      'Their names still appear on screen.',
      `A larger sheet, or shared ones. Without a board: ${some(
        unboarded.map((n) => nameFor(n)[1]),
        12,
      )}.`,
    );
  const none = keys.filter((_, i) => !boards.some((b) => b.k === i));
  if (none.length)
    add(
      'names',
      1.5,
      'board-spots',
      `${plural(none.length, 'road board')} found no corner to stand on`,
      'Painted, but not standing anywhere.',
      `${some(none.map((n) => nameFor(n)[1]))}. Free a spot with \`"clear"\`, or leave it.`,
    );
  const pub = A.public.filter((p) => p.mr);
  if (pub.length)
    add(
      'names',
      5,
      'public-check',
      `Check the real names on ${plural(pub.length, 'public place')}`,
      `Taken from the map as they are: ${some(
        pub.map((p) => `${p.mr} / ${p.en}`),
        20,
      )}.`,
      'Correct them under `"public"` in area.json. Remove any that turns out to be a private business.',
    );
  for (const f of found.filter((q) => q.k === 'seam'))
    add(
      'roads',
      4,
      `seam-${R(f.x)}-${R(f.z)}`,
      `${f.t || 'A lane'} ends where the older part begins`,
      'That part has not built this street, so it stops at a wall or a garden.',
      'Leave it if the place looks right. Otherwise move the `play` outline of this area.',
      [f.x, f.z],
    );
  for (const f of found.filter((q) => q.k === 'noroom'))
    add(
      'names',
      3,
      `noroom-${f.t}`,
      `No room for the name board of ${f.t}`,
      'It has no board.',
      'Move its `x` and `z` in `"public"` nearer to a wide footpath, or free a spot with `"clear"`.',
      [f.x, f.z],
    );
  {
    const civ = osm
      .filter(
        (e) =>
          e.tags &&
          /^(college|university|theatre|library|police|post_office)$/.test(e.tags.amenity ?? '') &&
          e.tags.name &&
          !naming(e.tags)[0],
      )
      .map((e) => ({ e, p: e.type === 'node' ? nodes.get(e.id) : centroid(pts(e)) }))
      .filter((q) => inPlay(...q.p));
    if (civ.length)
      add(
        'names',
        4,
        'public-names',
        `${plural(civ.length, 'public place has', 'public places have')} no Marathi name on the map`,
        'They have no name board.',
        `Add those worth a board to \`"public"\` in area.json as \`{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}\`: ${some(
          civ.map((q) => `${naming(q.e.tags)[1]} (${R(q.p[0])}, ${R(q.p[1])})`),
          14,
        )}.`,
      );
  }
  if (places)
    add(
      'names',
      5,
      'places-lines',
      `The ${plural(places.length, 'start place')} need a check and a line with some humour`,
      `${places.map((p) => `${p.en}: "${p.line}"`).join('; ')}.`,
      'Edit `"places"` in area.json (`mr`, `en`, `line`, and `x, z, h` if the spot is dull).',
      places[0] && [places[0].x, places[0].z],
    );
  {
    const brands = new Map();
    for (const e of osm) {
      const g = e.tags;
      if (!g?.brand && !g?.['brand:wikidata']) continue;
      const p = e.type === 'node' ? nodes.get(e.id) : centroid(pts(e));
      if (!o.inScene(...p) || g.amenity === 'fuel' || g.amenity === 'atm') continue;
      const n = g.brand ?? g.name;
      if (n && !o.isHero(n) && !o.isHero(g.name ?? '')) brands.set(n, (brands.get(n) ?? 0) + 1);
    }
    const l = [...brands].sort((a, b) => b[1] - a[1]);
    if (l.length)
      add(
        'names',
        4,
        'parodies',
        `${plural(l.length, 'well-known shop')} here ${l.length === 1 ? 'has' : 'have'} no parody yet`,
        'Each became a general shop of the same kind.',
        `Invent one for the best of them in \`HEROES\` (tools/city/brands.mjs), then paint it: \`node tools/build-signs.mjs signs\`. They are: ${some(
          l.map(([n, c]) => (c > 1 ? `${n} (${c})` : n)),
          24,
        )}.`,
      );
  }
  {
    const odd = new Map();
    for (const p of pois)
      if (!o.isHero(p.name) && !o.KNOWN[p.kind]) {
        const q = odd.get(p.kind) ?? [];
        q.push(p.name);
        odd.set(p.kind, q);
      }
    const l = [...odd].filter(([k]) => k !== 'office' && k !== 'yes').sort((a, b) => b[1].length - a[1].length);
    if (l.length)
      add(
        'names',
        2,
        'shop-kinds',
        `${plural(l.length, 'kind of shop is', 'kinds of shop are')} unknown to the game`,
        'They became offices.',
        `Add them to \`KIND\` in tools/city/brands.mjs: ${some(
          l.map(([k, n]) => `${k} (${n.length})`),
          20,
        )}.`,
      );
  }

  // --- smaller things
  const n = buildings.length || 1,
    rough = buildings.filter((b) => b.guess).sort((a, b) => b.a - a.a);
  if (rough.length > n * 0.03)
    add(
      'looks',
      rough.length > n * 0.5 ? 6 : 2,
      'heights',
      `${R((rough.length / n) * 100)}% of the buildings have a guessed height`,
      stats.raster
        ? 'Three floors, or one if small.'
        : 'Nothing measured covers this area, so all have three floors, or one if small.',
      rough[0]
        ? `The largest: ${some(rough.slice(0, 5).map((b) => `${b.name || 'no name'} (${R(b.c[0])}, ${R(b.c[1])})`))}. The number of floors can be added on OpenStreetMap ("building:levels").`
        : '',
      rough[0]?.c,
    );
  const stops = found.filter((f) => f.k === 'busstop');
  if (stops.length)
    add(
      'looks',
      1.5,
      'bus-stops',
      `${plural(stops.length, 'bus stop')} without a shelter`,
      'No footpath wide enough was found next to them.',
      `${some(stops.map((s) => s.t || `${R(s.x)}, ${R(s.z)}`))}. Free a spot with \`"clear"\`.`,
      [stops[0].x, stops[0].z],
    );
  if (A.play.length < 9)
    add(
      'looks',
      1.5,
      'edge',
      `The edge of the area is a plain rectangle: ${plural(bars.length, 'street ends', 'streets end')} at a barricade`,
      'It is not where one would stop, for example at a river or a main road.',
      'Draw a better edge: `"play"` in area.json is a list of corners [x, z].',
    );
  const parks = ways
    .filter((w) => w.tags.leisure === 'pitch' || w.tags.leisure === 'playground')
    .filter((w) => pts(w).some(([x, z]) => inPlay(x, z)));
  if (parks.length > 2)
    add(
      'looks',
      1,
      'pitches',
      `${plural(parks.length, 'playground and pitch', 'playgrounds and pitches')} are plain grass`,
      'Grass and trees.',
      'Goal posts, nets and floodlights would be new small models.',
    );
  return {
    area: {
      km,
      buildings: buildings.length,
      shops: buildings.filter((b) => b.shop).length,
      signals: signals.length,
      streets: live.length,
      marathi: live.length - bare.length,
      boards: boards.length,
      public: landmarks.filter((l) => l.k === 'naav').length,
      metro: LINE.sites.length,
      places: places?.length ?? 0,
    },
    findings: F.sort((a, b) => b.weight - a.weight),
  };
}
