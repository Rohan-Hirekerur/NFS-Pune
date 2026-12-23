// The handling panel: how the chosen car is set up. Opens over the street from pause, and over the workshop from the garage, so the car stays in view.
import { $ } from './dom.js';
import { MODES, RANGE, shown, wordOf } from '../vehicle/handling.js';
import { carById } from '../vehicle/cars.js';
const bars = (v) =>
  Array.from({ length: 2 * RANGE + 1 }, (_, i) => {
    const n = i - RANGE;
    return `<i class="${n === 0 ? 'mid' : ''}${n === v ? ' at' : ''}${(n > 0 && n <= v) || (n < 0 && n >= v) ? ' on' : ''}"></i>`;
  }).join('');
export class Setup {
  // set(id, value): one control of this car was moved, or all of them went back to how the car was built (id is null). drive(mode): the other way to drive
  constructor({ choices, set, drive }) {
    this.c = choices;
    this.hints = ['choose', 'back'];
    this.el = $(
      `<section class="screen setup" aria-label="Handling" hidden><header class="top"><button class="back" data-back><i></i>Back</button><h2><span lang="mr">गाडीचा स्वभाव</span> Handling</h2></header><div class="desk"><div class="row which"><div><h3></h3><p></p></div><div class="pick" role="group" aria-label="Driving"></div></div><div class="knobs"></div><button class="stock" data-do="stock">As it was built</button></div></section>`,
    );
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { k, v, do: act, mode } = b.dataset;
      if (mode) {
        drive(mode);
        this.fill();
        return this.focus(this.el.querySelector(`[data-mode=${mode}]`));
      }
      if (act === 'stock') {
        set(null);
        this.fill();
        this.focus(this.first);
      } else if (k) {
        const now = this.c.setup[k];
        set(k, v === '-' ? Math.max(-RANGE, now - 1) : v === '+' ? Math.min(RANGE, now + 1) : v);
        this.fill();
        const same = this.el.querySelector(`[data-k="${k}"][data-v="${v}"]`);
        this.focus(same?.disabled ? same.parentElement.querySelector('button:not(:disabled)') : same);
      }
    });
  }
  focus(e) {
    e?.focus({ preventScroll: true });
  }
  get first() {
    return this.el.querySelector('.knobs button:not(:disabled)');
  }
  fill() {
    const mode = this.c.handling,
      s = this.c.setup,
      q = (n) => this.el.querySelector(n);
    q('.which h3').textContent = carById(this.c.car).name;
    q('.which p').textContent = MODES.find((m) => m[0] === mode)[2];
    q('.which .pick').innerHTML = MODES.map(
      ([k, n]) => `<button data-mode="${k}" aria-pressed="${k === mode}">${n}</button>`,
    ).join('');
    q('.knobs').innerHTML = shown(mode)
      .map((c) => {
        const v = s[c.id],
          say = `<div><h3>${c.name}</h3><p>${wordOf(c, v)}</p></div>`;
        if (c.options)
          return `<div class="row">${say}<div class="pick" role="group" aria-label="${c.name}">${c.options.map(([k, n]) => `<button data-k="${c.id}" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div></div>`;
        const [less, more] = c.ends;
        return `<div class="row">${say}<div class="pick steps knob" role="group" aria-label="${c.name}"><button data-k="${c.id}" data-v="-" aria-label="${c.name}: less" ${v <= -RANGE ? 'disabled' : ''}>−</button><output><span lang="mr">${less}</span>${bars(v)}<span lang="mr">${more}</span></output><button data-k="${c.id}" data-v="+" aria-label="${c.name}: more" ${v >= RANGE ? 'disabled' : ''}>+</button></div></div>`;
      })
      .join('');
    q('.stock').disabled = !this.c.own;
  }
  enter() {
    this.el.hidden = false;
    this.fill();
    this.el.querySelector('.desk').scrollTop = 0;
  }
  leave() {
    this.el.hidden = true;
  }
  stick(x, y, dt) {
    if (y) this.el.querySelector('.desk').scrollTop += y * dt * 900;
  }
}
