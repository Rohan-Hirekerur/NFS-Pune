// The driving display: speed, gear and nitrous, the name plates of the streets, the drift angle, and the round map.
import { $, clamp, calm, FONT } from './dom.js';
import { marathi } from './names.js';
const AIDS = [
  ['tc', 'TC'],
  ['abs', 'ABS'],
  ['esc', 'ESC'],
];
const A0 = 215,
  A1 = -35,
  arc = (r, a, b) => {
    const p = (d) => [100 + r * Math.cos((d * Math.PI) / 180), 100 - r * Math.sin((d * Math.PI) / 180)],
      [x0, y0] = p(a),
      [x1, y1] = p(b);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a - b) > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
export class Hud {
  // streets: StreetMap; map(): opens the city map
  constructor({ streets, map }) {
    this.streets = streets;
    this.at = { x: 0, z: 0, h: 0 };
    this.last = {};
    this.lit = [0, 0, 0];
    this.tick = 0;
    this.build(map);
    addEventListener('resize', () => {
      if (!this.hud.hidden) this.sizeMini();
    });
  }
  build(map) {
    this.hud = $(
      `<section class="hud" hidden><p class="works" hidden><span lang="mr">काम चालू आहे, गैरसोयीबद्दल क्षमस्व</span><b></b></p><div class="msg" role="status"></div><div class="plate" role="status"><span lang="mr"></span><b></b></div><div class="song" role="status"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.500l11-2.500v13.500h-2V7.500L11 9v9.500H9zM3 18.500a4 3 0 1 0 8 0 4 3 0 1 0-8 0zM12 15.500a4 3 0 1 0 8 0 4 3 0 1 0-8 0z"/></svg><p><span lang="mr"></span><b></b></p></div><div class="slide" aria-hidden="true"><b></b><small>drift</small></div><div class="dial" aria-hidden="true"><svg viewBox="0 0 200 200"><path d="${arc(92, A0, A1)}" class="rim"/><path class="redzone"/><g></g><path d="${arc(97, A0, A1)}" class="nosbg" pathLength="100"/><path d="${arc(97, A0, A1)}" class="nos" pathLength="100"/></svg><i class="needle"></i><div class="gear">1</div><div class="speed"><b>0</b><small>km/h</small></div><p class="aids">${AIDS.map(([k, n]) => `<b data-aid="${k}">${n}</b>`).join('')}</p><svg class="full" viewBox="0 0 24 24"><path d="M13 5.500c5.500 0 8.500 2.700 8.500 6.500s-3 6.500-8.500 6.500c-1.300-1.800-2-4-2-6.500s.700-4.700 2-6.500zM2.500 6.500h5.500M2.500 10.200h5M2.500 13.800h5M2.500 17.500h5.500"/></svg></div></section>`,
    );
    this.mini = $('<button class="mini" hidden aria-label="Open the map"><canvas></canvas></button>');
    this.mini.onclick = map;
    const q = (s) => this.hud.querySelector(s);
    this.el = {
      msg: q('.msg'),
      plate: q('.plate'),
      mr: q('.plate span'),
      en: q('.plate b'),
      song: q('.song'),
      slide: q('.slide'),
      angle: q('.slide b'),
      nos: q('.nos'),
      needle: q('.needle'),
      speed: q('.speed b'),
      gear: q('.gear'),
      full: q('.full'),
      aids: AIDS.map(([k]) => q(`[data-aid=${k}]`)),
      ticks: q('.dial g'),
      red: q('.redzone'),
    };
  }
  // The dial of this car: a number for every thousand revs up to its red line, and red from half a thousand below the last one it reaches
  engine(redline) {
    this.top = Math.ceil(redline / 1000);
    const red = Math.floor(redline / 500) / 2 - 0.5,
      at = (v) => A0 + ((A1 - A0) * v) / this.top;
    this.el.red.setAttribute('d', arc(83, at(red), A1));
    this.el.ticks.innerHTML = Array.from({ length: this.top + 1 }, (_, i) => {
      const a = (at(i) * Math.PI) / 180,
        c = Math.cos(a),
        s = -Math.sin(a);
      return `<line x1="${100 + c * 78}" y1="${100 + s * 78}" x2="${100 + c * 88}" y2="${100 + s * 88}" class="${i >= red ? 'red' : ''}"/><text x="${100 + c * 66}" y="${104 + s * 66}">${i}</text>`;
    }).join('');
  }
  // here: the part of the city the car is in. A first draft has a board from the road works
  enter(here) {
    const w = this.hud.querySelector('.works');
    w.hidden = here.ready;
    w.querySelector('b').textContent = `${here.title} is still being built`;
    this.hud.classList.toggle('draft', !here.ready);
  }
  show(on) {
    this.hud.hidden = this.mini.hidden = !on;
    if (on && (!this.M || this.M.css !== this.mini.clientWidth)) this.sizeMini();
  }
  // the first drive after opening the game: which keys or buttons do what, for a few seconds
  tip(html) {
    if (this.tipped || !html) return;
    this.tipped = true;
    const t = $(`<p class="tip" role="status">${html}</p>`);
    this.hud.append(t);
    setTimeout(() => t.classList.add('gone'), 7000);
    setTimeout(() => t.remove(), 7600);
  }
  say(t, k = '', ms = 1100) {
    const m = this.el.msg;
    m.textContent = t;
    m.className = `msg show ${k}`;
    clearTimeout(this.mt);
    if (ms) this.mt = setTimeout(() => (m.className = 'msg'), ms);
  }
  road(name) {
    if (!name) return;
    const e = this.el,
      [, en] = name,
      mr = marathi(name);
    if (en === this.lastRoad && e.plate.classList.contains('show')) return;
    this.lastRoad = en;
    clearTimeout(this.pt);
    const put = () => {
      e.mr.textContent = mr;
      e.mr.hidden = !mr;
      e.en.textContent = en;
      // a long name is written smaller, as on a real board
      e.plate.style.setProperty('--fit', 1);
      const css = getComputedStyle(e.plate),
        room = e.plate.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
        wide = Math.max(e.mr.scrollWidth, e.en.scrollWidth);
      if (wide > room + 1) e.plate.style.setProperty('--fit', Math.max(0.6, (room / wide) * 0.99).toFixed(3));
      e.plate.classList.add('show');
      this.pt = setTimeout(() => e.plate.classList.remove('show'), 2500);
    };
    if (e.plate.classList.contains('show')) {
      e.plate.classList.remove('show');
      this.pt = setTimeout(put, 170);
    } else put();
  }
  // the name of the song that begins, beside the round map
  song({ mr, en }) {
    const e = this.el.song;
    e.querySelector('span').textContent = mr;
    e.querySelector('b').textContent = en;
    e.classList.add('show');
    clearTimeout(this.st);
    this.st = setTimeout(() => e.classList.remove('show'), 3200);
  }
  set(k, v, f) {
    if (this.last[k] !== v) {
      this.last[k] = v;
      f(v);
    }
  }
  // Every frame. Touches the page only where a value changed, and redraws the round map on every second frame.
  update(s) {
    const e = this.el,
      a = this.at;
    a.x = s.x;
    a.z = s.z;
    a.h = s.h;
    this.set('sp', Math.round(s.kmh), (v) => (e.speed.textContent = v));
    this.set('g', s.gear, (v) => (e.gear.textContent = v));
    this.set('up', !!s.changeUp, (v) => e.gear.classList.toggle('up', v));
    this.set('no', s.refused > 0, (v) => e.gear.classList.toggle('no', v));
    this.set('n', Math.round(s.nitro * 100), (v) => (e.nos.style.strokeDasharray = `${v} 100`));
    this.set('b', !!s.boosting, (v) => e.nos.classList.toggle('on', v));
    this.set('fb', !!s.full, (v) => e.full.classList.toggle('on', v));
    this.set(
      'r',
      Math.round(-A0 - ((A1 - A0) * clamp(s.rpm / 1000, 0, this.top)) / this.top),
      (v) => (e.needle.style.transform = `rotate(${v}deg)`),
    );
    const d = Math.round(Math.abs(s.driftAngle ?? 0) * 57.3),
      sliding = d > (this.last.dr ? 8 : 14) && s.kmh > 25;
    this.set('dr', sliding, (v) => e.slide.classList.toggle('show', v));
    if (sliding) this.set('da', d, (v) => (e.angle.textContent = `${v}°`));
    // the warning lamps of a real dashboard: lit while a helper is at work, and long enough to be seen
    AIDS.forEach(([k], i) => {
      if ((s.aid?.[k] ?? 0) > 0.05) this.lit[i] = s.time + 0.3;
      this.set(k, !!s.aid && this.lit[i] > s.time, (v) => e.aids[i].classList.toggle('on', v));
    });
    if ((this.tick ^= 1)) this.drawMini(s);
  }
  // a part of the city has come: it is painted now, not in the picture in which the car needs it
  paint() {
    if (this.M) this.sizeMini();
  }
  sizeMini() {
    const c = this.mini.firstElementChild,
      dpr = Math.min(3, devicePixelRatio || 1),
      css = this.mini.clientWidth || 116,
      k = Math.min(1.15, 0.58 * dpr);
    const size = Math.round(css * dpr);
    if (c.width !== size || c.height !== size) c.width = c.height = size; // setting it empties the map until it is drawn again
    // every open part of the city is painted once; each frame only copies turned pieces of them
    const had = this.M?.k === k ? this.M.bases : new Map(),
      bases = new Map();
    for (const p of this.streets.parts.values()) {
      const B = p.box;
      let base = had.get(p);
      if (!base) {
        base = Object.assign(document.createElement('canvas'), {
          width: Math.ceil((B.x1 - B.x0) * k),
          height: Math.ceil((B.z1 - B.z0) * k),
        });
        const g = base.getContext('2d');
        g.scale(k, k);
        g.translate(-B.x0, -B.z0);
        this.streets.roads(g, 2.2, p);
      }
      bases.set(p, base);
    }
    this.M = {
      g: c.getContext('2d'),
      n: c.width,
      dpr,
      css,
      k,
      turn: this.streets.turn,
      range: this.M?.range ?? 140,
      bases,
    };
    this.last.mx = undefined;
  }
  drawMini(s) {
    if (this.M && this.M.turn !== this.streets.turn) this.sizeMini();
    const M = this.M,
      L = this.last;
    if (!M) return;
    const want = calm.matches ? 150 : 115 + clamp(s.kmh, 0, 180) * 0.5;
    M.range += (want - M.range) * 0.04;
    const time = s.time,
      beat = time === undefined ? 0 : Math.floor(time * 4);
    if (
      L.mx !== undefined &&
      Math.abs(L.mx - s.x) + Math.abs(L.mz - s.z) < 0.25 &&
      Math.abs(L.mh - s.h) < 0.004 &&
      L.beat === beat &&
      Math.abs(want - M.range) < 0.5
    )
      return;
    L.mx = s.x;
    L.mz = s.z;
    L.mh = s.h;
    L.beat = beat;
    const { g, n, dpr } = M,
      cx = n / 2,
      cy = n * 0.6,
      k = n / 2 / M.range,
      th = -Math.PI / 2 - s.h,
      co = Math.cos(th),
      si = Math.sin(th),
      R = n / 2,
      C = this.streets,
      seen = (x, z, f, pad) => {
        const dx = (x - s.x) * k,
          dz = (z - s.z) * k,
          px = cx + dx * co - dz * si,
          py = cy + dx * si + dz * co;
        if (Math.hypot(px - R, py - R) < R + pad) f(px, py);
      };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#090c12';
    g.fillRect(0, 0, n, n);
    g.translate(cx, cy);
    g.rotate(th);
    g.scale(k, k);
    for (const [{ box: B }, base] of M.bases) g.drawImage(base, B.x0 - s.x, B.z0 - s.z, B.x1 - B.x0, B.z1 - B.z0);
    g.translate(-s.x, -s.z);
    g.strokeStyle = '#ff5139';
    g.lineWidth = 4.4;
    g.stroke(C.bars);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const u = dpr * clamp(M.css / 130, 0.9, 1.3);
    for (const m of C.shields)
      seen(m.x, m.z, (x, y) => Math.hypot(x - cx, y - cy) > 20 * u && C.shield(g, m.t, x, y, 11 * u), 14 * u);
    for (const m of C.marks) seen(m.x, m.z, (x, y) => C.badge(g, m.k, x, y, 8 * u), 10 * u);
    const fx = Math.cos(s.h),
      fz = Math.sin(s.h);
    for (const m of C.signals)
      seen(
        m.x,
        m.z,
        (x, y) => {
          g.fillStyle = 'rgba(4,6,10,.85)';
          g.beginPath();
          g.arc(x, y, 5 * u, 0, 7);
          g.fill();
          g.fillStyle = C.lamp(m, time, fx, fz);
          g.beginPath();
          g.arc(x, y, 3.3 * u, 0, 7);
          g.fill();
        },
        6 * u,
      );
    C.arrow(g, cx, cy, -Math.PI / 2, 8 * u);
    const na = th - Math.PI / 2,
      nr = R - 9 * u;
    g.fillStyle = 'rgba(6,8,13,.8)';
    g.beginPath();
    g.arc(R + Math.cos(na) * nr, R + Math.sin(na) * nr, 7 * u, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `800 ${10 * u}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', R + Math.cos(na) * nr, R + Math.sin(na) * nr + 0.5 * u);
  }
}
