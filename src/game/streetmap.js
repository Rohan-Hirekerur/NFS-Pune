// The city as line art: shared by the round map while driving and the full city map.
import { outside, within } from './survey.js';
import { FONT, clamp } from './dom.js';
import { marathi } from './names.js';
const HERITAGE = '#ffc861';
export const KINDS = {
  // glyphs on a 24 px grid
  pump: [
    'पेट्रोल पंप',
    '#ff7a5c',
    'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15zM7 6.5v4h5v-4zM15 9.5h1.2v6.3a2 2 0 0 0 4 0V9l-3-3-1 1 1.6 1.7v7.1a.6.6 0 0 1-1.2 0V8.2H15z',
  ],
  statue: [
    'संभाजी महाराज पुतळा',
    HERITAGE,
    'M12 3a2.4 2.4 0 1 1 0 4.8A2.4 2.4 0 0 1 12 3zM8.4 15l1.1-6.4h5l1.1 6.4zM6 16h12v4.5H6z',
  ],
  temple: [
    'जंगली महाराज मंदिर',
    HERITAGE,
    'M12 2l1 3c3 2.4 4 5.4 4 9H7c0-3.600 1-6.600 4-9zM5 15h14v2H5zM6.500 17.500h3.500V21H6.500zM14 17.500h3.500V21H14z',
  ],
  cave: ['पाताळेश्वर लेणी', HERITAGE, 'M3 20v-8a9 8 0 0 1 18 0v8h-3.500v-7h-2v7h-2.500v-7h-2v7H8.500v-7h-2v7z'],
  shrine: [
    'ज्ञानेश्वर पादुका',
    HERITAGE,
    'M12 3a5.500 5.500 0 0 1 5 6H7a5.500 5.500 0 0 1 5-6zM7.500 10h9v8h-9zM5 19h14v2H5z',
  ],
  balgandharva: [
    'बालगंधर्व रंगमंदिर',
    '#cf9bff',
    'M4 4h16v3.500H4zM4.500 8.500H9c0 5-1.500 8.500-4.500 10.500zM19.500 8.500H15c0 5 1.500 8.500 4.500 10.500zM8.500 18h7v2.500h-7z',
  ],
  fcgate: ['फर्ग्युसन महाविद्यालय', '#7cc0ff', 'M12 4l10 5-10 5L2 9zM6 12.500l6 3 6-3v4c-3.500 2.700-8.500 2.700-12 0z'],
  fergusson: [
    'मुख्य इमारत',
    HERITAGE,
    'M12 3 2 8v2h20V8L12 3ZM4 11h2.5v7H4v-7Zm4.5 0H11v7H8.5v-7Zm4.5 0h2.5v7H13v-7Zm4.5 0H20v7h-2.5v-7ZM2 19h20v2H2v-2Z',
  ],
  station: [
    'मेट्रो स्थानक',
    '#b58cff',
    'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-2.5l-1.3-2H8.800L7.5 21H5l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-1 4v5h12V7H6Zm2 6.5a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Zm8 0a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Z',
  ],
  busstand: [
    'डेक्कन बसस्थानक',
    '#ff8f7a',
    'M5 4h14a2 2 0 0 1 2 2v11h-2v2.5h-3V17H8v2.5H5V17H3V6a2 2 0 0 1 2-2Zm0 3v5h14V7H5Zm1.5 6.5a1.200 1.200 0 1 0 0 2.4 1.200 1.200 0 0 0 0-2.4Zm11 0a1.200 1.200 0 1 0 0 2.4 1.200 1.200 0 0 0 0-2.4Z',
  ],
  postoffice: ['टपाल कार्यालय', '#ff8f7a', 'M3 5h18v14H3V5Zm2.5 2 6.5 5 6.5-5h-13ZM5 9v8h14V9l-7 5.5L5 9Z'],
  tukaram: ['तुकाराम पादुका मंदिर', HERITAGE, 'M12 2l4 7h-1v3h3v8H6v-8h3V9H8l4-7Zm-1 11v7h2v-7h-2Z'],
};
export const bounds = (P) => {
  const xs = P.map((p) => p[0]),
    zs = P.map((p) => p[1]),
    b = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  return { ...b, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
};
// the streets of one part of the city by importance, and the edge of its drivable part. roads: [importance, x, z, x, z, …]
const trace = ({ play, shape, rim: outline }, roads) => {
  const lines = [0, 1, 2, 3].map(() => new Path2D()),
    edge = new Path2D(),
    rim = new Path2D();
  for (const [c, ...p] of roads) {
    const l = lines[clamp(c, 0, 3)];
    l.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) l.lineTo(p[i], p[i + 1]);
  }
  for (const p of shape ?? [play]) {
    p.forEach((q, i) => edge[i ? 'lineTo' : 'moveTo'](...q));
    edge.closePath();
  }
  if (!outline) return { lines, edge, rim: edge };
  for (const p of outline) p.forEach((q, i) => rim[i ? 'lineTo' : 'moveTo'](...q));
  return { lines, edge, rim };
};
export class StreetMap {
  // areas: all parts of the city, in outline
  constructor(areas) {
    this.areas = areas;
    this.outlines = new Map(areas.map((a) => [a, trace(a, a.roads)]));
    this.parts = new Map(); // those that are open: area -> what is drawn from its map
    this.glyphs = {};
    for (const [k, v] of Object.entries(KINDS)) this.glyphs[k] = new Path2D(v[2]);
    {
      const b = bounds(areas.flatMap((a) => a.play)),
        m = areas.length > 1 ? 260 : 0;
      this.area = { x0: b.x0 - m, x1: b.x1 + m, z0: b.z0 - m * 2.4 /* room for the signs */, z1: b.z1 + m };
    } // the whole map: every part of the city, and some clouds around them
  }
  // A part of the city that is open is drawn from its map, with every lane, the signals and the names. area: its line in the list
  open(area, map) {
    const others = this.areas.filter(
        (a) => a !== area && a.shape && (a.joins.includes(area.id) || area.joins.includes(a.id)),
      ),
      theirs = others.flatMap((a) => a.shape), // streets run on into the next part, which draws them itself
      line = (r) => Array.from({ length: r.p.length / 2 }, (_, i) => [r.p[i * 2], r.p[i * 2 + 1]]),
      p = { map, box: map.box };
    p.near = trace(
      area,
      theirs.length
        ? map.roads.flatMap((r) => outside(line(r), theirs).map((l) => [r.c, ...l.flat()]))
        : map.roads.map((r) => [r.c, ...r.p]),
    );
    p.marks = (map.landmarks ?? []).filter((l) => KINDS[l.k]);
    p.signals = map.signals ?? [];
    p.runs = this.chain(map);
    p.shields = p.runs
      .filter((r) => r.shield && r.len > 60)
      .flatMap((r) => {
        const n = Math.max(1, Math.round(r.len / 190));
        return Array.from({ length: n }, (_, i) => {
          const m = (i + 0.5) / n,
            near = (q) => Math.min(...[...p.signals, ...p.marks].map((o) => Math.hypot(o.x - q.x, o.z - q.z))),
            [a, b, c] = [0, 60, -60].map((o) => this.along(r, m * r.len + o));
          return { t: r.shield, ...(near(a) > 55 ? a : near(b) > near(c) ? b : c) };
        });
      }); // clear of the signal dots and icons
    this.parts.set(area, p);
    this._all();
  }
  close(area) {
    if (this.parts.delete(area)) this._all();
  }
  _all() {
    const l = [...this.parts.values()];
    for (const k of ['marks', 'signals', 'runs', 'shields']) this[k] = l.flatMap((p) => p[k]);
    this.runs.sort((a, b) => a.c - b.c || b.len - a.len);
    this.all = this.areas.map((a) => this.parts.get(a)?.near ?? this.outlines.get(a));
    this.bars = new Path2D(); // the barricades that stand: none where another part is open
    for (const [area, { map }] of this.parts)
      for (const b of map.bars ?? []) {
        if ([...this.parts.keys()].some((a) => a !== area && within(a.play, b.x, b.z))) continue;
        this.bars.moveTo(b.x - b.tz * b.hw, b.z + b.tx * b.hw);
        this.bars.lineTo(b.x + b.tz * b.hw, b.z - b.tx * b.hw);
      }
    this.away = new Path2D();
    this.away.rect(
      this.area.x0 - 9e3,
      this.area.z0 - 9e3,
      this.area.x1 - this.area.x0 + 18e3,
      this.area.z1 - this.area.z0 + 18e3,
    );
    for (const t of this.all) this.away.addPath(t.edge);
    this.turn = (this.turn ?? 0) + 1; // counts the changes
  }
  // joins the short pieces between junctions into whole roads, so that names can be written along them
  chain(map) {
    const out = [],
      by = new Map();
    for (const r of map.roads)
      // a flyover has the same line as the street below, whose name is written there already
      if (r.n >= 0 && !r.up) {
        if (!by.has(r.n)) by.set(r.n, []);
        by.get(r.n).push({ c: r.c, p: Array.from({ length: r.p.length / 2 }, (_, i) => [r.p[i * 2], r.p[i * 2 + 1]]) });
      }
    const dir = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    for (const [n, segs] of by) {
      const name = map.names[n],
        mr = marathi(name),
        shield = { 'FC Road': 'FC', 'JM Road': 'JM' }[name[1]];
      while (segs.length) {
        const s = segs.pop();
        let p = s.p,
          c = s.c;
        for (let end = 0; end < 2; end++) {
          for (;;) {
            const t = p.at(-1),
              d = dir(p.at(-2), t);
            let best = null;
            segs.forEach((q, i) => {
              for (const rev of [false, true]) {
                const a = rev ? [...q.p].reverse() : q.p;
                if (Math.hypot(a[0][0] - t[0], a[0][1] - t[1]) > 2) continue;
                const e = dir(a[0], a[1]),
                  k = d[0] * e[0] + d[1] * e[1];
                if (k > 0.75 && (!best || k > best.k)) best = { k, i, a };
              }
            });
            if (!best) break;
            c = Math.min(c, segs[best.i].c);
            segs.splice(best.i, 1);
            p = [...p, ...best.a.slice(1)];
          }
          p = [...p].reverse();
        }
        const at = [0];
        for (let i = 1; i < p.length; i++)
          at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
        out.push({ n, c, p, at, len: at.at(-1), mr, en: name[1], shield });
      }
    }
    return out.sort((a, b) => a.c - b.c || b.len - a.len);
  }
  along(r, s) {
    s = clamp(s, 0, r.len);
    let i = 1;
    while (i < r.at.length - 1 && r.at[i] < s) i++;
    const t = (s - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1);
    return { x: r.p[i - 1][0] + (r.p[i][0] - r.p[i - 1][0]) * t, z: r.p[i - 1][1] + (r.p[i][1] - r.p[i - 1][1]) * t };
  }
  // draws in metres; `px` is the size of one screen pixel in metres. one: only this part of the city, on nothing
  roads(g, px, one) {
    const parts = one ? [one.near] : this.all;
    g.lineCap = g.lineJoin = 'round';
    const st = (l, c, w, min) => {
      g.strokeStyle = c;
      g.lineWidth = Math.max(w, min * px);
      g.stroke(l);
    };
    g.fillStyle = '#10151f';
    for (const p of parts) g.fill(p.edge);
    for (const { lines: L } of parts) {
      st(L[3], '#3a4352', 4, 0.9);
      st(L[2], '#55607a', 6, 1.2);
      st(L[1], '#9aa5bd', 8.5, 1.9);
      st(L[0], 'rgba(255,150,50,.13)', 30, 9);
      st(L[0], 'rgba(255,150,50,.22)', 20, 6);
      st(L[0], '#ffd9a0', 11, 2.8);
    }
    g.fillStyle = 'rgba(5,7,11,.72)';
    g.fill(this.away, 'evenodd');
    g.setLineDash([9 * px, 7 * px]);
    for (const p of parts) st(p.rim, 'rgba(255,255,255,.26)', 0, 1);
    g.setLineDash([]);
    g.lineCap = 'butt';
    if (!one) st(this.bars, '#ff5139', 3, 2);
  }
  badge(g, k, x, y, r) {
    g.fillStyle = 'rgba(6,8,13,.86)';
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.strokeStyle = KINDS[k][1];
    g.lineWidth = r * 0.1;
    g.stroke();
    g.save();
    g.translate(x, y);
    const s = (r * 1.32) / 24;
    g.scale(s, s);
    g.translate(-12, -12);
    g.fillStyle = KINDS[k][1];
    g.fill(this.glyphs[k], 'evenodd');
    g.restore();
  }
  shield(g, t, x, y, h) {
    const w = h * 1.55;
    g.fillStyle = '#ffb454';
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.22);
    g.fill();
    g.fillStyle = '#160d02';
    g.font = `800 ${h * 0.82}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, x, y + h * 0.05);
  }
  arrow(g, x, y, a, r) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(r * 1.15, 0);
    g.lineTo(-r * 0.85, r * 0.78);
    g.lineTo(-r * 0.4, 0);
    g.lineTo(-r * 0.85, -r * 0.78);
    g.closePath();
    g.lineWidth = r * 0.5;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(4,6,10,.9)';
    g.stroke();
    g.fillStyle = '#8dff4f';
    g.fill();
    g.restore();
  }
  // Same formula as the traffic and the lamps in the street. Picks the approach that faces the way the car is going.
  lamp(s, t, fx, fz) {
    let k = -1,
      best = 0.5;
    for (const a of s.app) {
      const d = a.tx * fx + a.tz * fz;
      if (d > best) {
        best = d;
        k = a.k;
      }
    }
    if (k < 0 || t === undefined) return '#c9a24a';
    const c = s.app.length * 11.5,
      u = (((t + s.off) % c) - k * 11.5 + c) % c;
    return u < 9 ? '#54f07d' : u < 11.5 ? '#ffb43a' : '#ff4a3a';
  }
}
