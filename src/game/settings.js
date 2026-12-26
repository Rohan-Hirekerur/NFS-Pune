// The settings page. Each kind of setting has its own tab, and every choice works at once, except graphics, which need a restart.
import { $ } from './dom.js';
import { Lines } from './lines.js';
import { TRAFFIC, CAMERAS, DRIZZLE } from './choices.js';
import { MODES } from '../vehicle/handling.js';
import { STRENGTHS } from './trigger.js';
import { table } from './keys.js';
import { LEVEL, WEBGL, TOUCH, GPU } from '../quality.js';
import { screenful } from '../screen.js';
import { CREDITS, SOURCES, credit } from './credits.js';
import { TRACKS } from './music.js';
import { carById } from '../vehicle/cars.js';
import { BUILD, parts, label } from './update.js';
export const LEVELS = [
  ...(TOUCH ? [] : [['ultra', 'Ultra', 'Drawn larger than the screen, then scaled down. For gaming laptops']]),
  ['full', 'Full', TOUCH ? 'Everything, for strong phones and tablets' : 'Everything, in every pixel of the screen'],
  ['light', 'Light', 'Fewer lights and thinner trees, for older phones and warm laptops'],
];
const TABS = [
  ['display', 'चित्र', 'Display'],
  ['game', 'खेळ', 'Game'],
  ['sound', 'आवाज', 'Sound'],
  ['controls', 'नियंत्रण', 'Controls'],
  ['about', 'माहिती', 'About'],
];
const ONOFF = [
  [true, 'On', ''],
  [false, 'Off', ''],
];
const pick = (name, list, now, off = () => false) =>
  `<div class="pick" role="group">${list.map(([k, n]) => `<button tabindex="-1" data-set="${name}" data-v="${k}" aria-pressed="${k === now}" ${off(k) ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
const line = (name, title) => `data-line="${name}" tabindex="0" role="group" aria-label="${title}"`,
  row = (name, title, text, control) =>
    `<div class="row" ${line(name, title)}><div><h3>${title}</h3><p>${text}</p></div>${control}</div>`;
// A row of ten bars with a button on either side. MIN: the volume of the game ends at 10%, because there is a switch for silence
const MIN = { volume: 0.1, carVolume: 0, menuMusic: 0, driveMusic: 0 },
  steps = (name, title, text, v) =>
    row(
      name,
      title,
      text,
      `<div class="pick steps" role="group"><button tabindex="-1" data-set="${name}" data-v="-" aria-label="${title}: quieter" ${v <= MIN[name] ? 'disabled' : ''}>−</button><output>${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(v * 10) ? 'on' : ''}"></i>`).join('')}<b>${v ? `${Math.round(v * 100)}%` : 'Off'}</b></output><button tabindex="-1" data-set="${name}" data-v="+" aria-label="${title}: louder" ${v >= 1 ? 'disabled' : ''}>+</button></div>`,
    );
const tune = (k) =>
  [TRACKS[k]]
    .flat()
    .map((t) => `<span lang="mr">${t.mr}</span> (${t.en})`)
    .join(', ');
export class Settings {
  // set(name, value): a choice was made. restart(level): draw at another level, which opens the game again. triggers: the connection from trigger.js
  constructor({ choices, set, restart, triggers }) {
    this.c = choices;
    this.set = set;
    this.restart = restart;
    this.level = LEVEL;
    this.at = 'display';
    this.hints = ['change', 'choose', 'tabs', 'back'];
    const c = choices,
      about = (list, v) => list.find((q) => q[0] === v)?.at(-1) ?? '';
    const pages = {
      display: () =>
        row(
          'gfx',
          'Graphics',
          about(LEVELS, this.level),
          pick('gfx', LEVELS, this.level, (k) => WEBGL && k !== 'light'),
        ) +
        (this.level === LEVEL
          ? ''
          : row(
              'restart',
              'Restart',
              'The game opens again at the spot where you are',
              `<button tabindex="-1" class="go" data-do="restart">Restart with ${LEVELS.find((q) => q[0] === this.level)[1]} graphics</button>`,
            )) +
        (WEBGL
          ? '<p class="fine">This browser has no WebGPU, which Full graphics need. A current version of Chrome has it.</p>'
          : '') +
        (TOUCH || !screenful.can || screenful.installed
          ? ''
          : row(
              'full',
              'Full screen',
              'Press Esc to pause, hold it to leave full screen',
              pick('full', ONOFF, screenful.on),
            )) +
        row('camera', 'Camera', about(CAMERAS, c.camera), pick('camera', CAMERAS, c.camera)) +
        row(
          'head',
          'Head movement',
          'In the cockpit the head leans in bends and nods under braking. Off is calmer for the stomach',
          pick('head', ONOFF, c.head),
        ) +
        row('drizzle', 'Drizzle', about(DRIZZLE, c.drizzle), pick('drizzle', DRIZZLE, c.drizzle)),
      game: () =>
        row('handling', 'Driving', about(MODES, c.handling), pick('handling', MODES, c.handling)) +
        row(
          'setup',
          'Handling',
          'How grippy or loose each car is, its traction control and more. For free roam',
          `<button tabindex="-1" class="tuning" data-go="setup">Set up the ${carById(c.car).name}</button>`,
        ) +
        row('traffic', 'Traffic', about(TRAFFIC, c.traffic), pick('traffic', TRAFFIC, c.traffic)) +
        row(
          'shake',
          'Vibration',
          TOUCH
            ? 'The phone and the controller shake when you hit something'
            : 'The controller shakes when you hit something, slide or use nitrous',
          pick('shake', ONOFF, c.shake),
        ) +
        row(
          'triggers',
          'Adaptive triggers',
          about(STRENGTHS, c.triggers),
          pick('triggers', STRENGTHS, c.triggers, () => triggers.state === 'none'),
        ) +
        `<div class="row more" ${triggers.state === 'none' ? '' : line('connect', 'Connect the controller')} ${c.triggers === 'off' && triggers.state !== 'none' ? 'hidden' : ''}><div><p role="status">${triggers.words}</p></div>${triggers.state === 'none' ? '' : '<button tabindex="-1" class="tuning" data-do="triggers" data-raw>Connect</button>'}</div>`,
      sound: () =>
        row('sound', 'Sound', 'Engine, horns, the city and the music', pick('sound', ONOFF, c.sound)) +
        steps('volume', 'Volume', 'Of the whole game', c.volume) +
        steps('carVolume', 'Your car', 'Engine, tyres, nitrous and bumps', c.carVolume) +
        steps('menuMusic', 'Menu music', tune('menu'), c.menuMusic) +
        steps('driveMusic', 'Driving music', tune('drive'), c.driveMusic),
      controls: () =>
        (TOUCH ? ['touch', 'pad'] : ['keys', 'pad'])
          .map(
            (k) =>
              `<div class="sheet"><h3>${{ touch: 'Thumbs', keys: 'Keyboard and mouse', pad: `Controller${this.kind ? '' : '. Plug one in, or pair it over Bluetooth'}` }[k]}</h3><div class="keys">${table(k === 'pad' ? this.kind || 'sony' : k)}</div></div>`,
          )
          .join(''),
      about: () =>
        row(
          'updates',
          'New versions',
          `${
            parts(BUILD.tag)
              ? 'The main menu asks GitHub for one, and nothing about you is sent beyond what any web request sends'
              : 'This copy has no release number, so it never asks GitHub for one'
          }<br>${label()}`,
          pick('updates', ONOFF, c.updates),
        ) +
        `<p class="offline" ${line('offline', 'The game on this device')} hidden><i></i><span role="status"></span><button tabindex="-1" data-raw hidden></button></p><div class="credits"><h3>Who made what</h3>${SOURCES}<ul></ul><p class="fine">${[GPU || 'Unknown graphics chip', WEBGL ? 'WebGL 2' : 'WebGPU', `${innerWidth} × ${innerHeight}`].join(', ')}</p></div>`,
    };
    this.pages = pages;
    this.el = $(
      `<section class="screen settings" aria-label="Settings" hidden><header class="top"><button class="back" data-back><i></i>Back</button><div class="tabs" role="group" aria-label="Kinds of settings">${TABS.map(([k, mr, en]) => `<button data-tab="${k}" aria-pressed="false"><span lang="mr">${mr}</span><b>${en}</b></button>`).join('')}</div></header><div class="page"></div></section>`,
    );
    this.page = this.el.querySelector('.page');
    this.lines = new Lines(this.page, () => this.el.querySelector(`[data-tab=${this.at}]`));
    triggers.changed = () => !this.el.hidden && this.at === 'game' && this.fill();
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tab) this.show(b.dataset.tab);
      else if (b.dataset.do === 'restart') {
        b.disabled = true;
        b.textContent = 'Restarting…';
        this.restart(this.level);
      } else if (b.dataset.do === 'triggers') triggers.ask();
      else if (b.dataset.set) this.choose(b.dataset.set, b.dataset.v);
    });
  }
  choose(name, v) {
    if (name === 'gfx') this.level = v;
    else
      this.set(
        name,
        v === 'true'
          ? true
          : v === 'false'
            ? false
            : name in MIN
              ? Math.round(Math.max(MIN[name], Math.min(1, this.c[name] + (v === '+' ? 0.1 : -0.1))) * 10) / 10
              : v,
      );
    this.fill();
  }
  show(tab = this.at, focus = false) {
    if (tab !== this.at) this.lines.name = null;
    this.at = tab;
    for (const b of this.el.querySelectorAll('[data-tab]')) {
      const on = b.dataset.tab === tab;
      b.setAttribute('aria-pressed', on);
      if (on) b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    this.fill();
    this.page.scrollTop = 0;
    if (focus) this.lines.focus(this.first);
  }
  // Draws the page again, also when something was changed from elsewhere, such as M for the sound
  fill() {
    this.lines.redraw(() => {
      this.page.innerHTML = this.pages[this.at]();
      this.page.dataset.page = this.at;
      if (this.at === 'about') {
        this.page.querySelector('ul').replaceChildren(...CREDITS.map(credit));
        this.offline();
      }
    });
  }
  get first() {
    return this.lines.first;
  }
  enter() {
    this.level = LEVEL;
    this.el.hidden = false;
    this.show(this.at);
  }
  leave() {
    this.el.hidden = true;
  }
  tab(n) {
    const i = TABS.findIndex((t) => t[0] === this.at);
    this.show(TABS[(i + n + TABS.length) % TABS.length][0], true);
  }
  // Above the lines are the tabs: there left and right change the tab
  move(d) {
    if (!document.activeElement?.dataset.tab || d === 'down') return this.lines.move(d);
    if (d === 'up') return false;
    this.tab(d === 'left' ? -1 : 1);
    this.el.querySelector(`[data-tab=${this.at}]`).focus({ preventScroll: true });
    return true;
  }
  press() {
    return this.lines.press();
  }
  stick(x, y, dt) {
    if (y) this.page.scrollTop += y * dt * 1100;
  }
  // state: what src/offline.js reported last, in words
  offline(state = this.off) {
    this.off = state;
    const p = this.page.querySelector('.offline');
    if (!p || !state) return;
    const b = p.querySelector('button');
    p.hidden = !state.text && !state.act;
    p.tabIndex = state.act ? 0 : -1;
    p.dataset.state = state.kind;
    p.querySelector('i').hidden = !state.text;
    p.querySelector('span').textContent = state.text;
    b.hidden = !state.act;
    b.textContent = state.label ?? '';
    b.onclick = state.act ?? null;
  }
}
