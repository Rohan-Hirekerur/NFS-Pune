// The city map, where the player chooses where to drive. Streets at the bottom, clouds over them, names and pins on top.
// Every part of the city has a tab with its places. A tap on any street of the city works as well, loaded or not.
import { $, clamp, calm, both, FONT } from './dom.js';
import { Clouds, levelOf, COVERED } from './clouds.js';
import { bounds, KINDS } from './streetmap.js';
import { marathi } from './names.js';
import { within } from './survey.js';
import { garage as store } from '../keep.js';
import { nearest } from './pad.js';
import { Room, sides, spread } from './labels.js';
const ARROW = 'M10 0L-7.500 6.800L-3.500 0L-7.500 -6.800Z',
  WAY = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const called = (n) => (n ? { mr: marathi(n), en: n[1] } : { mr: 'गल्ली', en: 'A lane without a name' });
const works = (a) => (a.ready ? '' : '<i class="works-mark" title="Still being built"></i>');
export const far = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);
export class Atlas {
  // streets: StreetMap; areas and here: the parts of the city and the one the car is in; ground: finds streets by position; at: where the car is, kept up to date by the driving display; go(spot): drive from there
  constructor({ streets, areas, here, ground, at, go, back }) {
    Object.assign(this, { streets, areas, here, ground, at, go, back });
    this.spots = areas.flatMap((a) => a.places.map((p) => ({ ...p, id: `${a.id}/${p.id}`, own: p.id, area: a })));
    this.el =
      $(`<section class="screen city" aria-label="City map" hidden><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>
      <div class="pins" aria-hidden="true">${this.spots.map((p) => `<button tabindex="-1" data-p="${p.id}"><i></i><span lang="mr">${p.mr}</span></button>`).join('')}<div class="mine" hidden><i></i></div>${areas.length > 1 ? areas.map((a) => `<button tabindex="-1" class="part ${a.ready ? '' : 'draft'}" data-area="${a.id}"><b lang="mr">${a.mr ?? a.title}</b><small>${a.mr ? a.title : ''}${a.ready ? '' : '<em>Still being built</em>'}</small></button>`).join('') : ''}<svg class="me" viewBox="-12 -12 24 24"><path d="${ARROW}"/></svg></div>
      <header class="top"><button class="back" data-back><i></i>Back</button><div class="tabs" role="group" aria-label="Parts of the city">${areas.map((a) => `<button data-area="${a.id}" aria-pressed="false"><span lang="mr">${a.mr ?? a.title}</span><b>${a.mr ? a.title : ''}${works(a)}</b></button>`).join('')}</div></header>
      <nav><button data-z="1.5" aria-label="Zoom in">+</button><button data-z="0.667" aria-label="Zoom out">−</button><button data-z="me" aria-label="Show my car"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 2l8 19-8-5-8 5z" fill="currentColor"/></svg></button>${areas.length > 1 ? '<button data-z="all" aria-label="Show the whole city"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.400"/></svg></button>' : ''}</nav>
      <div class="card"><button data-step="-1" aria-label="Previous place">‹</button><div class="spot" role="status"><div></div><p></p></div><button data-step="1" aria-label="Next place">›</button><button class="there first" disabled></button></div></section>`);
    const f = this.el,
      q = (s) => f.querySelector(s),
      [cv, sky, ink] = f.querySelectorAll('canvas'),
      V = (this.V = {
        g: cv.getContext('2d'),
        sky: sky.getContext('2d'),
        ink: ink.getContext('2d'),
        layers: [cv, sky, ink],
        s: 0.5,
        x: 0,
        z: 0,
        pick: null,
        area: here,
        fingers: new Map(),
        box: q('.pins'),
        pins: [...f.querySelectorAll('.pins [data-p]')],
        mine: q('.mine'),
        parts: [...f.querySelectorAll('.part')].map((b) => {
          const a = areas.find((k) => k.id === b.dataset.area);
          return { b, a, at: bounds(a.play) };
        }),
        me: q('.me'),
        tabs: [...f.querySelectorAll('.tabs button')],
        head: q('.top'),
        card: q('.card'),
        nav: q('nav'),
        names: q('.spot div'),
        line: q('.spot p'),
        there: q('.there'),
      });
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { p, area, z, step } = b.dataset;
      if (b === V.there) this.press();
      else if (p) this.pick(this.spots.find((k) => k.id === p));
      else if (area) this.showPart(area);
      else if (step) this.step(+step);
      else if (z === 'me') this.glide(this.at.x, this.at.z, Math.max(V.s, 0.5));
      else if (z === 'all') this.glide(...this.middle, 0);
      else if (z) this.glide(V.x, V.z, V.s * z);
    });
    // one finger or the mouse moves the map, two fingers or the wheel zoom about the point between them, and a tap picks a street
    const mid = () => {
      const [a, b] = [...V.fingers.values()];
      return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, d: 0 };
    };
    ink.addEventListener('pointerdown', (e) => {
      ink.setPointerCapture(e.pointerId);
      V.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      V.tap = V.fingers.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
      V.from = mid();
      cancelAnimationFrame(V.anim);
    });
    ink.addEventListener('pointermove', (e) => {
      const p = V.fingers.get(e.pointerId);
      if (!p) return;
      if (V.tap) {
        if (Math.hypot(e.clientX - V.tap.x, e.clientY - V.tap.y) < 9) return;
        V.tap = null;
        V.from = { ...mid() };
      }
      p.x = e.clientX;
      p.y = e.clientY;
      const m = mid(),
        o = V.from;
      V.x -= (m.x - o.x) / V.s;
      V.z -= (m.y - o.y) / V.s;
      if (m.d && o.d) this.zoomAt(m.x, m.y, m.d / o.d);
      V.from = m;
      this.later();
    });
    for (const n of ['pointerup', 'pointercancel'])
      ink.addEventListener(n, (e) => {
        V.fingers.delete(e.pointerId);
        if (V.fingers.size) V.from = mid();
        else if (V.tap && n === 'pointerup' && e.timeStamp - V.tap.t < 600)
          this.touch(V.x + (V.tap.x - V.cx) / V.s, V.z + (V.tap.y - V.cy) / V.s);
      });
    ink.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        cancelAnimationFrame(V.anim);
        this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
        this.later();
      },
      { passive: false },
    );
    addEventListener('resize', () => {
      if (!f.hidden) {
        this.size();
        this.later();
      }
    });
  }
  // The car has come to another part of the city
  settle(here) {
    this.here = here;
  }
  // mode: 'home' or 'pause'. chosen: the place the car already waits at
  enter({ mode, chosen }) {
    const V = this.V;
    this.mode = mode;
    V.leaving = false;
    this.el.hidden = false;
    this.size();
    V.s = V.whole >= 0.5 ? V.whole : clamp(V.w / 1230, 0.32, 0.5);
    V.x = this.at.x;
    V.z = this.at.z;
    V.area = this.here;
    this.pick(chosen ? this.spots.find((p) => p.area === this.here && p.own === chosen) : null, false);
    this.open();
    this.wind();
    this.later();
  }
  leave() {
    this.el.hidden = true;
    cancelAnimationFrame(this.V.anim);
  }

  // --- choosing
  // spot: one of the places, a street the player tapped, or nothing: then the card says where the car is
  pick(spot, move = true) {
    const V = this.V;
    if (V.leaving) return;
    V.pick = spot ?? null;
    V.moved = false;
    const area = spot?.area ?? this.here,
      away = area !== this.here,
      here = spot ?? this.street(this.at.x, this.at.z);
    this.tabTo(spot ? area : this.V.area);
    V.names.innerHTML = both(here);
    V.line.textContent = !spot
      ? 'You are here. Pick a place, or tap any street'
      : away && !area.ready
        ? 'A first draft: parts are missing or wrong'
        : `${spot.line}${away || this.mode === 'home' ? '' : `. ${far(Math.hypot(spot.x - this.at.x, spot.z - this.at.z))} from here`}`;
    V.there.disabled = !spot;
    V.there.innerHTML = !spot
      ? 'Pick a place'
      : away
        ? `Open ${area.short ?? area.title.split(' ')[0]}`
        : this.mode === 'home'
          ? 'Drive from here'
          : 'Go here';
    V.pins.forEach((b) => b.classList.toggle('on', b.dataset.p === spot?.id));
    V.mine.hidden = !spot || !!spot.own;
    V.words = null; // the name of the chosen place is always shown, so others may have to move aside
    if (spot && move) this.glide(spot.x, spot.z, Math.max(V.s, 0.3));
    else this.later();
  }
  street(x, z) {
    return called(this.ground.road(x, z)?.name);
  }
  // The part to open for a spot: the one whose street it is. A street may run past the edge of its own part, then it is the oldest one that reaches there
  whose({ x, z, area }) {
    const own = this.areas.find((a) => a.id === area),
      on = this.areas.filter((a) => within(a.play, x, z)).sort((a, b) => a.rank - b.rank);
    return on.includes(own) ? own : (on[0] ?? own);
  }
  // A tap on the map: the nearest street there. Far from any street of a part that is not loaded: the nearest place of its list
  touch(x, z) {
    const on = this.ground.inPlay(x, z);
    if (on || this.areas.some((a) => !this.ground.has(a.id) && within(a.play, x, z))) {
      const p = this.ground.spot(x, z),
        there = this.ground.has(p.area);
      if (Math.hypot(p.x - x, p.z - z) < Math.max(30, 34 / this.V.s)) {
        this.pick(
          {
            id: 'street',
            ...(there ? this.street(p.x, p.z) : called(p.name)),
            line: 'A spot of your own',
            x: p.x,
            z: p.z,
            h: p.h,
            area: there ? this.ground.part(p.x, p.z).area : this.whose(p),
          },
          false,
        );
        return;
      }
      if (on) return;
    }
    const a = this.areas.find((q) => {
      const b = bounds(q.play);
      return q !== this.here && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
    });
    if (a)
      this.pick(
        this.spots
          .filter((p) => p.area === a)
          .sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0],
      );
  }
  press() {
    const V = this.V,
      p = V.pick;
    if (!p || V.leaving) return;
    if (p.area !== this.here) {
      V.leaving = true;
      V.there.disabled = true;
      V.there.textContent = 'Opening…';
    }
    this.go(p);
  }
  // That part of the city could not be loaded
  lost(p) {
    this.V.leaving = false;
    this.pick(p, false);
    this.V.line.textContent = `${p.area.title} could not be loaded. Is there a connection?`;
  }
  step(n) {
    const l = this.spots.filter((p) => p.area === this.V.area),
      i = l.findIndex((p) => p.id === this.V.pick?.id);
    this.pick(l[i < 0 ? (n > 0 ? 0 : l.length - 1) : (i + n + l.length) % l.length]);
  }
  // the next part of the city: L1 and R1, or Q and E
  tab(n) {
    const i = this.areas.indexOf(this.V.area);
    this.showPart(this.areas[(i + n + this.areas.length) % this.areas.length].id);
  }
  tabTo(a) {
    const V = this.V;
    V.area = a;
    for (const b of V.tabs) {
      const on = b.dataset.area === a.id;
      if (on && b.getAttribute('aria-pressed') !== 'true') b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      b.setAttribute('aria-pressed', on);
    }
  }
  // up, down, left and right go to the next place that way
  move(d) {
    const V = this.V,
      l = this.spots.filter((p) => p.area === V.area),
      from = V.pick ?? this.at,
      dot = (p) => ({ x: p.x, y: p.z, w: 0, h: 0 }),
      i = nearest(dot(from), l.filter((p) => p.id !== V.pick?.id).map(dot), ...WAY[d]);
    const to = l.filter((p) => p.id !== V.pick?.id)[i];
    if (to) this.pick(to);
    return true;
  }
  stick(x, y, dt) {
    if (x || y) {
      const V = this.V;
      V.moved = true;
      cancelAnimationFrame(V.anim);
      V.x += (x * dt * 900) / V.s;
      V.z += (y * dt * 900) / V.s;
      this.later();
    }
  }
  // about the middle, drifting towards the chosen place
  zoom(v, dt) {
    const V = this.V,
      p = !V.moved && V.pick;
    cancelAnimationFrame(V.anim);
    this.zoomAt(V.cx, V.cy, Math.exp(v * dt * 1.9));
    if (p) {
      V.x += (p.x - V.x) * 0.15;
      V.z += (p.z - V.z) * 0.15;
    }
    this.later();
  }
  key(e) {
    const z = { Equal: 1.4, NumpadAdd: 1.4, Minus: 0.7, NumpadSubtract: 0.7 }[e.code];
    if (!z) return false;
    this.glide(this.V.x, this.V.z, this.V.s * z);
    return true;
  }
  extra() {
    this.glide(this.at.x, this.at.z);
  } // triangle

  // --- clouds
  // They open over whatever was built or finished since the map was last looked at
  open() {
    const V = this.V,
      now = Object.fromEntries(this.areas.map((a) => [a.id, levelOf(a)])),
      old = store.get().seen ?? { [this.areas[0].id]: true },
      seen = Object.fromEntries(this.areas.map((a) => [a.id, a.id in old ? levelOf({ ready: old[a.id] }) : COVERED])),
      news = this.areas.filter((a) => seen[a.id] < now[a.id]);
    this.clouds ??= new Clouds(this.areas, { ...now });
    Object.assign(this.clouds.levels, now);
    store.set({ seen: Object.fromEntries(this.areas.map((a) => [a.id, a.ready])) });
    V.news = null;
    if (!news.length) return;
    V.s = V.whole;
    [V.x, V.z] = this.middle;
    V.line.textContent = `New on the map: ${news.map((a) => a.title).join(', ')}`;
    if (!calm.matches) {
      V.news = { t0: performance.now() + 900, from: seen, to: now, list: news };
      for (const a of news) this.clouds.levels[a.id] = seen[a.id];
    }
  }
  // moves the clouds while the map is open, thirty times a second
  wind() {
    const V = this.V;
    let last = 0;
    cancelAnimationFrame(V.blow);
    const step = (t) => {
      if (this.el.hidden) return;
      V.blow = requestAnimationFrame(step);
      if (t - last < 31) return;
      last = t;
      const n = V.news;
      if (n) {
        const f = clamp((t - n.t0) / 2600, 0, 1),
          e = f * f * (3 - 2 * f);
        for (const a of n.list) {
          const v = n.from[a.id];
          this.clouds.levels[a.id] = v + (n.to[a.id] - v) * e;
        }
        if (f === 1) V.news = null;
      }
      if (!calm.matches && !V.due) this.drawSky();
    };
    V.blow = requestAnimationFrame(step);
    this.clouds.sheet.then(() => this.later());
  }
  drawSky() {
    const V = this.V;
    this.clouds.draw(
      V.sky,
      { d: V.sd, s: V.s, X: V.cx - V.x * V.s, Z: V.cy - V.z * V.s, W: V.W, H: V.H },
      calm.matches ? 0 : performance.now() / 1000,
    );
  }

  // --- moving about. V.w and V.h: the open part of the screen, between the tabs and the card; V.cx, V.cy: its middle; V.x, V.z: what is there; V.s: pixels a metre
  size() {
    const V = this.V,
      W = innerWidth,
      H = innerHeight,
      d = Math.min(2, devicePixelRatio || 1),
      A = this.streets.area,
      top = V.head.getBoundingClientRect().bottom,
      foot = V.card.getBoundingClientRect().top;
    Object.assign(V, { W, H, d, sd: Math.min(1.25, d), w: W, h: foot - top, cx: W / 2, cy: (top + foot) / 2, top });
    V.layers.forEach((c, i) => {
      const k = i === 1 ? V.sd : d;
      /* clouds are soft: fewer dots do */ c.width = W * k;
      c.height = H * k;
    });
    // how much room the names of places and the signs of the parts take. A hidden one has no size
    V.box.classList.remove('wide');
    V.parts.forEach((p) => (p.b.hidden = false));
    V.pins.forEach((b) => b.classList.remove('mute'));
    V.sizes = V.pins.map((b) => (b.lastElementChild.offsetWidth || 90) + 2);
    for (const p of V.parts) Object.assign(p, { mx: p.b.offsetWidth / 2 + 10, my: p.b.offsetHeight / 2 + 6 });
    const n = V.nav.getBoundingClientRect();
    V.zooms = { x: (n.left + n.right) / 2, y: (n.top + n.bottom) / 2, w: n.width, h: n.height };
    V.words = null;
    V.whole = Math.min((V.h - 24) / (A.z1 - A.z0), (V.w - 24) / (A.x1 - A.x0));
  }
  zoomAt(px, py, f) {
    const V = this.V,
      s = clamp(V.s * f, V.whole, 3),
      ox = px - V.cx,
      oy = py - V.cy;
    V.x += ox / V.s - ox / s;
    V.z += oy / V.s - oy / s;
    V.s = s;
  }
  // A long way is a short flight: up, across the clouds, and down again.
  glide(x, z, s = this.V.s) {
    const V = this.V;
    s = clamp(s, V.whole, 3);
    cancelAnimationFrame(V.anim);
    this.hold();
    const a = { x: V.x, z: V.z, s: V.s },
      way = Math.hypot(x - a.x, z - a.z) * Math.min(s, a.s),
      up = Math.max(0, Math.log((way * 1.25) / V.w)),
      ms = 260 + clamp(way - V.w * 0.6, 0, 1500) * 0.7,
      t0 = performance.now(),
      step = () => {
        const t = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / ms),
          e = up ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
        V.x = a.x + (x - a.x) * e;
        V.z = a.z + (z - a.z) * e;
        V.s = Math.max(V.whole, a.s * (s / a.s) ** e * Math.exp(-up * Math.sin(Math.PI * e)));
        this.draw();
        if (t < 1) V.anim = requestAnimationFrame(step);
      };
    step();
  }
  // shows one part of the city as a whole, with its first place chosen
  showPart(id) {
    const V = this.V,
      { at, a } = V.parts.find((p) => p.a.id === id) ?? { a: this.here, at: bounds(this.here.play) },
      s = Math.min((V.h - 20) / (at.z1 - at.z0), (V.w - 60) / (at.x1 - at.x0));
    if (V.leaving) return;
    if (V.pick?.area !== a)
      this.pick(
        this.spots.find((p) => p.area === a),
        false,
      );
    this.tabTo(a);
    this.glide(at.x, at.z, s);
  }
  later() {
    const V = this.V;
    V.due ??= requestAnimationFrame(() => {
      V.due = null;
      if (!this.el.hidden) this.draw();
    });
  }
  // The map never slides off the screen, but the middle of every part of the city can be in the middle of the screen
  hold() {
    const V = this.V,
      A = this.streets.area,
      keep = (v, a, b, size, m) => {
        const half = (size / 2 - 30) / V.s;
        return clamp(v, Math.min(a + half, ...m), Math.max(b - half, ...m));
      };
    V.x = keep(
      V.x,
      A.x0,
      A.x1,
      V.w,
      V.parts.map((p) => p.at.x),
    );
    V.z = keep(
      V.z,
      A.z0,
      A.z1,
      V.h,
      V.parts.map((p) => p.at.z),
    );
  }
  get middle() {
    const A = this.streets.area;
    return [(A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2];
  }
  draw() {
    this.hold();
    const V = this.V,
      { d, s } = V,
      C = this.streets,
      X = (x) => V.cx + (x - V.x) * s,
      Y = (z) => V.cy + (z - V.z) * s,
      wide = s < 0.2,
      move = (e, x, y, more = '') => (e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${more}`);
    let g = V.g;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = '#070a10';
    g.fillRect(0, 0, V.W, V.H);
    g.setTransform(d * s, 0, 0, d * s, d * X(0), d * Y(0));
    C.roads(g, 1 / s);
    this.drawSky();
    g = V.ink;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, V.W, V.H);
    if (!wide)
      for (const m of C.signals) {
        g.fillStyle = '#070a10';
        g.beginPath();
        g.arc(X(m.x), Y(m.z), 5, 0, 7);
        g.fill();
        g.fillStyle = '#ffcf4a';
        g.beginPath();
        g.arc(X(m.x), Y(m.z), 3.2, 0, 7);
        g.fill();
      }
    for (const p of V.parts) p.on = p.a === V.area ? s <= V.whole * 1.6 : wide || (p.a !== this.here && s < 0.45);
    // farther away the names come closer together, so they are laid out again sooner than when zooming in
    if (!V.words || V.turn !== C.turn || s < V.wordsAt * 0.985 || s > V.wordsAt * 1.1) {
      V.words = this.letter(s, wide);
      V.wordsAt = s;
      V.turn = C.turn;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.wordSpacing = '1.5px';
    for (const n of V.words) {
      const x = X(n.x),
        y = Y(n.z);
      if (x < -150 || y < -150 || x > V.W + 150 || y > V.H + 150) continue;
      g.save();
      g.translate(x, y);
      g.rotate(n.a);
      g.font = n.font;
      g.strokeStyle = 'rgba(7,10,16,.92)';
      g.lineWidth = 4;
      g.strokeText(n.t, 0, 0);
      g.fillStyle = n.ink;
      g.fillText(n.t, 0, 0);
      g.restore();
    }
    if (!wide) for (const m of C.marks) C.badge(g, m.k, X(m.x), Y(m.z), 10);
    move(V.me, X(this.at.x), Y(this.at.z), ` rotate(${this.at.h.toFixed(3)}rad)`);
    if (!V.mine.hidden) move(V.mine, X(V.pick.x), Y(V.pick.z));
    V.box.classList.toggle('wide', wide);
    V.pins.forEach((b, i) => {
      const left = V.side[i] < 0;
      b.classList.toggle('left', left);
      b.classList.toggle('mute', !V.side[i]);
      b.classList.toggle('near', this.near(i));
      move(b, X(this.spots[i].x), Y(this.spots[i].z), left ? ' translateX(calc(32px - 100%))' : '');
    });
    // signs over the parts of the city while they are too small to read
    const signs = this.signs(X, Y, wide);
    V.parts.forEach(({ b }, i) => {
      b.hidden = !signs[i];
      if (signs[i]) move(b, signs[i].x, signs[i].y, ' translate(-50%,-50%)');
    });
  }
  // Seen from far away, the places of the part that is looked at keep their names, as long as that part does not wear its sign
  near(i) {
    const V = this.V;
    return !!V.side[i] && this.spots[i].area === V.area && !V.parts.some((p) => p.on && p.a === V.area);
  }
  // Where the sign of each part stands on the screen, or null. From far away also those of parts beyond the edge, which then share the room there (#23)
  signs(X, Y, wide) {
    const V = this.V,
      // above its part, or below it
      at = V.parts.map((p) => p.on && { x: X(p.at.x), y: Y(p.at.z0) - p.my + 4, low: Y(p.at.z1) + p.my - 4, w: p.mx * 2 - 16, h: p.my * 2 - 8 }); // prettier-ignore
    if (!wide) return at;
    const taken = [V.zooms];
    this.spots.forEach((p, i) => {
      if (p !== V.pick && !this.near(i)) return;
      const x = X(p.x),
        y = Y(p.z);
      taken.push({ x, y, w: 22, h: 22 }, { x: x + V.side[i] * (14 + V.sizes[i] / 2), y, w: V.sizes[i], h: 22 });
    });
    const own = (i) => (V.parts[i].a === V.area ? 0 : Math.hypot(at[i].x - V.cx, at[i].y - V.cy)),
      order = at.flatMap((a, i) => (a ? [i] : [])).sort((a, b) => own(a) - own(b)),
      free = spread(
        order.map((i) => at[i]),
        taken,
        { x: V.w / 2, y: V.top + V.h / 2, w: V.w - 12, h: V.h - 8 },
      );
    return at.map((_, i) => free[order.indexOf(i)] ?? null);
  }
  // Chooses where names fit at this zoom. Works in map space, so names stay put while the map is dragged.
  letter(s, wide) {
    const V = this.V,
      g = V.ink,
      C = this.streets,
      out = [],
      room = new Room(),
      icons = new Room();
    g.wordSpacing = '1.5px';
    if (!wide)
      for (const p of V.parts) if (p.on) room.hold(p.at.x * s, p.at.z0 * s - p.my + 4, p.mx * 2 - 16, p.my * 2 - 8);
    room.hold(this.at.x * s, this.at.z * s, 24, 24);
    if (!wide) for (const m of C.marks) icons.hold(m.x * s, m.z * s, 22, 22);
    // places first: the chosen one, then those of the part that is looked at
    const rank = (p) => (p === V.pick ? 0 : p.area === V.area ? 1 : 2),
      order = this.spots.map((_, i) => i).sort((a, b) => rank(this.spots[a]) - rank(this.spots[b]) || a - b),
      side = sides(
        room,
        order.map((i) => {
          const p = this.spots[i];
          return { x: p.x * s, y: p.z * s, w: V.sizes[i], must: p === V.pick };
        }),
        icons,
      );
    V.side = [];
    order.forEach((i, n) => (V.side[i] = side[n]));
    if (wide) return out; // no street names from so far away
    for (const m of C.marks) room.hold(m.x * s, m.z * s, 22, 22);
    const marks = () => {
      if (s < 0.75) return;
      g.font = `600 12px ${FONT}`;
      for (const m of C.marks) {
        const t = KINDS[m.k][0],
          w = g.measureText(t).width;
        if (!room.take(m.x * s, m.z * s + 19, w + 6, 16)) continue;
        out.push({ x: m.x, z: m.z + 19 / s, a: 0, t, font: g.font, ink: KINDS[m.k][1] });
      }
    };
    let done = false;
    for (const r of C.runs) {
      if (r.c > 1 && !done) {
        marks();
        done = true;
      }
      const big = r.c === 0,
        font = `${big ? 700 : 600} ${[15, 13, 12, 11.5][r.c]}px ${FONT}`,
        n = Math.max(1, Math.floor((r.len * s) / (big ? 370 : 560))),
        gap = r.len / n;
      g.font = font;
      // both names where they fit, otherwise Marathi alone, otherwise the short English name of the two main roads
      slot: for (let i = 0; i < n; i++)
        for (const t of r.c < 2 && r.mr ? [`${r.mr}  ${r.en}`, r.mr, ...(r.shield ? [r.en] : [])] : [r.mr || r.en]) {
          const w = g.measureText(t).width,
            need = w / s;
          if (need > r.len * 1.08) continue;
          for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
            const at = (i + 0.5) * gap + (off * Math.min(gap, r.len - need * 0.9)) / 9;
            if (at - need / 2 < -need * 0.05 || at + need / 2 > r.len + need * 0.05) continue;
            const a = C.along(r, at - need / 2),
              b = C.along(r, at + need / 2),
              m = C.along(r, at),
              len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            if (Math.abs(((m.x - a.x) * (b.z - a.z) - (m.z - a.z) * (b.x - a.x)) / len) * s > 5) continue;
            let an = Math.atan2(b.z - a.z, b.x - a.x);
            if (an > Math.PI / 2) an -= Math.PI;
            else if (an <= -Math.PI / 2) an += Math.PI;
            const x = (a.x + b.x) / 4 + m.x / 2,
              z = (a.z + b.z) / 4 + m.z / 2;
            if (!room.take(x * s, z * s, w + 8, big ? 19 : 16, an)) continue;
            out.push({ x, z, a: an, t, font, ink: big ? '#ffe6bf' : r.c === 1 ? '#e4e9f2' : '#aab4c6' });
            continue slot;
          }
        }
    }
    if (!done) marks();
    return out;
  }
}
