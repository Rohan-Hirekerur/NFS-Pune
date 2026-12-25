// The screens and the way between them. Three starting points: the main menu, the car, and pause. The city map, the garage and the settings open on top of any of them,
// and Back always goes one step up: with the button, Escape, circle, or the phone's own Back.
import { $, both } from './dom.js';
import { nearest, B, curve } from './pad.js';
import { hints, reminder } from './keys.js';
import { carById } from '../vehicle/cars.js';
import { TOUCH } from '../quality.js';
import { screenful } from '../screen.js';
// Which screens are open, the last one on top
export class Trail {
  constructor(base = 'title') {
    this.list = [base];
  }
  get base() {
    return this.list[0];
  }
  get top() {
    return this.list.at(-1);
  }
  start(base) {
    this.list = [base];
  }
  open(n) {
    if (this.top !== n) this.list.push(n);
  }
  // true when there was somewhere to go back to. Pause leads back to the car; the title and the main menu lead nowhere.
  back() {
    if (this.list.length > 1) this.list.pop();
    else if (this.base === 'pause') this.list = ['drive'];
    else return false;
    return true;
  }
}
const ICON = {
  drive:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.400"/><path d="M3.300 10.600c4 1.200 5.500 .5 6.400 .4M20.700 10.600c-4 1.200-5.500 .5-6.400 .4M12 14.400V21"/>',
  map: '<path d="M12 21.500s-7-6.200-7-11.500a7 7 0 0 1 14 0c0 5.300-7 11.500-7 11.500z"/><circle cx="12" cy="10" r="2.500"/>',
  garage: '<path d="M3 21V9.500L12 4l9 5.500V21M7 21v-8h10v8M7 17h10"/>',
  settings:
    '<path d="M3 7h9M17 7h4M3 17h4M12 17h9"/><circle cx="14.500" cy="7" r="2.500"/><circle cx="9.500" cy="17" r="2.500"/>',
  setup: '<path d="M12 3a9 9 0 1 0 9 9M12 12l6.500-6.500M12 12h.01M15 3.500l5.500 .1.1 5.400"/>',
  home: '<path d="M4 12h11M10 7l5 5-5 5M20 4v16"/>',
  leave: '<path d="M13 4H5v16h8M10 12h11M17 8l4 4-4 4"/>',
};
const icon = (k) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`,
  DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] },
  ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const tile = (k, mr, en, go) =>
  `<button class="tile ${k}" data-go="${go ?? k}">${icon(k)}<span lang="mr">${mr}</span><b>${en}</b><small></small></button>`;
const box = (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};
export class Menus {
  // screens: title, atlas, garage, setup, settings. where(): the street or place the car is at. world(view, room): 'menu', 'drive' or 'pause', and whether the garage is open. sound(kind): a small noise
  // quit(on): the player leaves the game, or has come back after all
  constructor(
    root,
    { choices, hud, title, atlas, garage, setup, settings, where, world, sound = () => {}, quit = () => {} },
  ) {
    Object.assign(this, { choices, hud, where, world, sound, quit });
    this.trail = new Trail();
    this.kind = TOUCH ? 'touch' : 'keys';
    this.memory = new Map();
    const plain = (el, more) => ({
      el,
      enter() {
        this.el.hidden = false;
      },
      leave() {
        this.el.hidden = true;
      },
      ...more,
    });
    const home = plain(
      $(
        `<section class="screen home" aria-label="Main menu" hidden><header class="logo"><h1>PUNE<span>UNDERGROUND</span></h1></header><div class="corner"><p class="news" role="status" hidden><span></span><button data-raw hidden></button></p><button class="exit" data-go="leave" aria-label="Leave the game" title="Leave the game">${icon('leave')}</button></div><nav class="tiles" aria-label="Main menu">${tile('drive', 'चला', 'Drive')}${tile('map', 'नकाशा', 'City map')}${tile('garage', 'गॅरेज', 'Garage')}${tile('settings', 'सेटिंग्ज', 'Settings')}</nav></section>`,
      ),
      { hints: ['choose'] },
    );
    const pause = plain(
      $(
        `<section class="screen pause" aria-label="Paused" hidden><div class="acts"><h2><span lang="mr">जरा थांबा</span>Paused</h2><button data-go="drive" class="first">${icon('drive')}Resume</button><button data-go="map">${icon('map')}City map</button><button data-go="setup">${icon('setup')}Handling</button><button data-go="garage">${icon('garage')}Garage</button><button data-go="settings">${icon('settings')}Settings</button><button data-go="home">${icon('home')}Main menu</button></div><div class="board"><span lang="mr"></span><b></b></div><p class="news" role="status" hidden><span></span><button data-raw hidden></button></p></section>`,
      ),
      { hints: ['choose', 'map', 'back'] },
    );
    // Nobody in Maharashtra says "I am going" at the door, but "येऊ का?": shall I come? And a guest in Pune has had tea already. No word here says whether a man or a woman plays
    const leave = plain(
        $(
          `<section class="screen leave" aria-label="Leave the game" hidden><div class="ask-leave"><h2><span lang="mr">निघालात?</span>Leaving already?</h2><p><span lang="mr">चहा घेऊनच आला असाल.</span>You must have had your tea before you came.</p><div><button class="first" data-back><span lang="mr">थांबू थोडं</span><b>Stay</b></button><button data-go="bye" data-raw><span lang="mr">येऊ का?</span><b>Leave</b></button></div></div></section>`,
        ),
        { hints: ['choose', 'back'] },
      ),
      bye = plain(
        $(
          `<section class="screen bye" aria-label="Goodbye" hidden><h2><span lang="mr">या परत. एक ते चार सोडून.</span>Come again. Not between one and four.</h2><p>You can close the game now.</p><button class="first" data-go="home"><span lang="mr">परत आत</span><b>Back inside</b></button></section>`,
        ),
        {
          enter() {
            this.el.hidden = false;
            quit(true);
          },
          leave() {
            this.el.hidden = true;
            quit(false);
          },
        },
      );
    atlas.hints = ['choose', 'areas', 'zoom', 'me', 'back'];
    this.screens = {
      title,
      home,
      pause,
      leave,
      bye,
      map: atlas,
      garage,
      setup,
      settings,
      drive: { enter: () => hud.show(true), leave: () => hud.show(false) },
    };
    this.foot = $('<p class="hints" aria-hidden="true"></p>');
    root.append(
      hud.hud,
      hud.mini,
      home.el,
      pause.el,
      leave.el,
      bye.el,
      garage.el,
      setup.el,
      settings.el,
      atlas.el,
      this.foot,
    );
    // Phones lose full screen easily; any button brings it back. Installing the game needs the tap for itself, so those buttons are left alone.
    root.addEventListener('click', (e) => {
      const b = e.target.closest?.('button');
      if (!b) return;
      if (TOUCH && !b.closest('.touch') && b.dataset.raw === undefined) screenful.enter();
      if (b.closest('.screen')) sound('press');
      if (b.dataset.back !== undefined) this.back();
      else if (b.dataset.go) this.go(b.dataset.go);
    });
    addEventListener('keydown', (e) => this.key(e), true);
    for (const n of ['pointerup', 'keydown']) addEventListener(n, () => this.guard());
    addEventListener('popstate', () => {
      this.armed = false;
      if (this.leaving) return;
      this.back(true);
    });
  }
  get top() {
    return this.trail.top;
  }
  get base() {
    return this.trail.base;
  }
  get screen() {
    return this.screens[this.trail.top];
  }

  // --- from screen to screen
  go(n) {
    if (this.busy) return;
    if (['title', 'home', 'pause', 'drive', 'bye'].includes(n)) this.start(n);
    else {
      this.remember();
      this.change(() => this.trail.open(n));
    }
  }
  start(base) {
    this.change(() => this.trail.start(base));
  }
  // hard: the phone's own Back, which also stops the car
  back(hard = false) {
    if (this.busy) return;
    if (this.top === 'drive') {
      if (hard) this.start('pause');
      return;
    }
    const was = this.top;
    this.change(() => this.trail.back());
    if (was !== this.top) this.sound('back');
  }
  change(f) {
    const was = this.top,
      old = this.screen;
    f();
    const now = this.top;
    if (was === now) return;
    old.leave();
    document.body.dataset.view = now;
    this.paint(now);
    this.screen.enter(
      now === 'map'
        ? { mode: this.base === 'home' ? 'home' : 'pause', chosen: this.base === 'home' && this.where().chosen }
        : undefined,
    );
    this.hint();
    this.world(
      this.base === 'drive' && now !== 'drive'
        ? 'pause'
        : ({ drive: 'drive', pause: 'pause', bye: 'pause' }[this.base] ?? 'menu'),
      this.trail.list.includes('garage'),
    );
    if (now === 'drive') {
      document.activeElement?.blur?.();
      if (!this.toured && this.kind !== 'touch') {
        this.toured = true;
        this.hud.tip(reminder(this.kind));
      }
    } else this.focus(this.memory.get(now)?.isConnected ? this.memory.get(now) : this.first());
    this.guard();
  }
  remember() {
    const at = document.activeElement;
    if (this.screen.el?.contains(at)) this.memory.set(this.top, at);
  }
  // the small words on the tiles, and the board on the pause screen
  paint(n) {
    const el = this.screens[n].el,
      c = this.choices,
      spot = this.where();
    if (n === 'home') {
      const say = {
        drive: spot.en,
        map: 'Where to?',
        garage: carById(c.car).name,
        settings: 'Graphics, sound, controls',
      };
      for (const [k, t] of Object.entries(say)) el.querySelector(`.${k} small`).textContent = t;
      this.memory.delete('home');
    }
    if (n === 'pause') {
      const b = el.querySelector('.board');
      b.innerHTML = both(spot);
      this.memory.delete('pause');
    }
  }
  // The phone's Back button walks through the browser's history, so one entry is kept there for it to take away
  guard() {
    // Not for the question whether to leave either: a page may close itself only while this is the only entry
    if (this.armed || ['title', 'bye', 'leave'].includes(this.top) || (this.top === 'home' && this.base === 'home'))
      return;
    try {
      history.pushState({ step: 1 }, '');
      this.armed = true;
    } catch {
      /* a page opened from storage may not */
    }
  }
  // before the page is loaded again: takes that entry away, so that Back does not lead to a game that is gone
  async unguard() {
    this.leaving = true;
    if (!this.armed) return;
    await new Promise((ok) => {
      addEventListener('popstate', ok, { once: true });
      setTimeout(ok, 300);
      history.back();
    });
  }

  // --- moving about with keys or a controller. It works on whatever the page shows, so new buttons need nothing here
  items() {
    return [
      ...this.screen.el.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),[tabindex="0"],a[href]'),
    ].filter((e) => e.getClientRects().length);
  }
  first() {
    const s = this.screen;
    return (
      s.first ?? s.el?.querySelector('.first:not(:disabled),.tile') ?? s.el?.querySelector('button:not(:disabled)')
    );
  }
  focus(e) {
    e?.focus({ preventScroll: true });
    e?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  move(d) {
    if (this.screen.move) {
      if (this.screen.move(d) !== false) this.sound('move');
      return;
    }
    const l = this.items(),
      at = document.activeElement;
    if (!l.includes(at)) return this.focus(this.first());
    const boxes = l.map(box),
      i = nearest(boxes[l.indexOf(at)], boxes, ...DIR[d]);
    if (i >= 0) {
      this.focus(l[i]);
      this.sound('move');
    }
  }
  press() {
    const s = this.screen,
      at = document.activeElement;
    if (this.top === 'title' || this.top === 'map') {
      s.press();
      this.sound('press');
    } else if (s.press?.()) return;
    else if (this.items().includes(at)) at.click();
    else this.focus(this.first());
  }
  tab(n) {
    if (this.screen.tab) {
      this.screen.tab(n);
      this.sound('move');
    }
  }
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const top = this.top,
      take = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.guard();
      };
    if (top === 'title') return;
    if (top === 'drive') {
      if (e.code === 'Tab') {
        take();
        if (!e.repeat) this.go('map');
      } else if (e.code === 'KeyG') {
        take();
        if (!e.repeat) this.go('setup');
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Backspace') {
      take();
      if (!e.repeat) this.back();
    } else if (ARROWS[e.code]) {
      take();
      this.move(ARROWS[e.code]);
    } else if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'PageUp' || e.code === 'PageDown') {
      take();
      this.tab(/Q|Up/.test(e.code) ? -1 : 1);
    } else if (
      (e.code === 'Enter' || e.code === 'Space') &&
      (this.screen.lines?.at || !this.items().includes(document.activeElement))
    ) {
      take();
      if (!e.repeat) this.press();
    } else if (this.screen.key?.(e)) take();
  }
  // A controller was picked up ('sony' or 'other') or put down (''): hints change, and the thumb controls step aside
  padUsed(kind) {
    const k = kind || (TOUCH ? 'touch' : 'keys');
    if (this.kind === k) return;
    this.kind = k;
    document.body.classList.toggle('pad-on', !!kind);
    this.screens.settings.kind = kind;
    if (this.top === 'settings' && this.screen.at === 'controls') this.screen.fill();
    this.hint();
    if (kind && this.screen.el && !this.screen.el.contains(document.activeElement)) this.focus(this.first());
  }
  hint() {
    const t = this.kind === 'touch' || this.top === 'title' ? '' : hints(this.screen.hints ?? [], this.kind);
    this.foot.innerHTML = t;
    this.foot.hidden = !t;
    document.body.classList.toggle('hinted', !!t);
  }

  // --- news: a new version, offline play, a device that cannot keep up. text: what to say, or nothing. label and act: a button for it
  news({ text = '', label = '', act = null } = {}, on = ['home', 'pause']) {
    for (const n of on) {
      const p = this.screens[n].el.querySelector('.news'),
        b = p.querySelector('button');
      p.hidden = !text && !act;
      p.querySelector('span').textContent = text;
      b.hidden = !act;
      b.textContent = label;
      b.onclick = act;
    }
  }
  // Takes what src/offline.js reports, plus its `install` and `update`. Both must run inside a tap, so they are called straight from the button. The settings show everything, the main menu only what matters now, and the pause screen only a new version or a fault.
  offline({ state, why, done = 0, total = 0, bytes = 0, size = 0, updating, installable, install, update } = {}) {
    const part = size ? bytes / size : total ? done / total : 0,
      pc = `${Math.floor(Math.max(0, Math.min(1, part)) * 100)}%`,
      newer = state === 'update' && update,
      act = newer ? () => update() : installable && install ? () => install() : null,
      label = newer ? 'Restart to update' : 'Add to home screen';
    const text =
      {
        saving: updating
          ? `Saving a new version, ${pc}`
          : `Saving for offline play, ${pc}${size ? ` of ${Math.round(size / 1e6)} MB` : ''}`,
        ready: 'Ready to play without internet',
        update: 'A new version is ready',
        error:
          why === 'space' ? 'Not enough free space for offline play' : 'Offline copy interrupted. Trying again soon',
        unavailable: {
          address: 'Offline play needs a secure (https) address',
          certificate: 'Offline play needs a trusted certificate',
          browser: 'This browser cannot store the game',
          file: 'Runs from this file, no internet needed',
        }[why],
      }[state] ?? '';
    const all = { kind: state ?? '', text, label, act };
    this.screens.settings.offline(all);
    if (this.warned) return;
    this.news(state === 'ready' || state === 'unavailable' ? { act, label } : all, ['home']);
    this.news(newer || state === 'error' ? { text, label: newer ? label : '', act: newer ? act : null } : {}, [
      'pause',
    ]);
  }
  warn(text) {
    this.warned = true;
    this.news({ text, label: 'Settings', act: () => this.go('settings') });
  }
}

// A controller in the menus
export class PadMenu {
  constructor(menus, pad) {
    this.menus = menus;
    this.pad = pad;
  }
  update(dt) {
    const p = this.pad,
      m = this.menus,
      s = m.screen,
      d = p.step(dt),
      on = (f) => {
        p.spend();
        f();
      };
    if (m.top === 'title') {
      if (p.hits.size) on(() => m.press());
      return;
    }
    if (m.top === 'bye') {
      if (p.hit(B.cross)) on(() => m.press());
      return;
    }
    if (p.hit(B.circle)) return on(() => m.back());
    if (p.hit(B.options)) return on(() => (m.base === 'home' || m.top === 'pause' ? m.go('drive') : m.back()));
    if (p.hit(B.create)) return on(() => (m.top === 'map' ? m.back() : m.go('map')));
    if (p.hit(B.cross)) return on(() => m.press());
    if (p.hit(B.l1) || p.hit(B.r1)) m.tab(p.hit(B.l1) ? -1 : 1);
    if (p.hit(B.triangle)) s.extra?.();
    if (d) m.move(d);
    const z = p.value(B.r2) - p.value(B.l2);
    s.stick?.(curve(p.axis(2), 1.3), curve(p.axis(3), 1.3), dt);
    if (Math.abs(z) > 0.06) s.zoom?.(z, dt);
  }
}
