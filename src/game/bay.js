// The garage screen: choose a car, look round it, paint it. The car itself stands behind these controls, in the workshop.
import { $, hex } from './dom.js';
import { CARS, COLOURS, carById } from '../vehicle/cars.js';
import { figures } from '../vehicle/figures.js';
import { MODES } from '../vehicle/handling.js';
const BARS = [
  ['0 to 100', (f) => `${f.sprint.toFixed(1)} s`, (f) => 1.5 - f.sprint / 6],
  ['Top speed', (f) => `${Math.round(f.top)} km/h`, (f) => f.top / 280],
  ['100 to 0', (f) => `${Math.round(f.stop)} m`, (f) => 1.7 - f.stop / 38],
  ['Weight', (f) => `${f.mass} kg`, (f) => f.mass / 1500],
];
export class Bay {
  // car(id) and paint(index): a choice was made. turn(dx, dy): look round the car, in shares of the screen
  // rev(): let the engine be heard
  constructor({ choices, car, paint, turn, rev }) {
    this.c = choices;
    this.turn = turn;
    this.hints = ['cars', 'choose', 'turn', 'back'];
    this.el =
      $(`<section class="screen garage" aria-label="Garage" hidden><header class="top"><button class="back" data-back><i></i>Back</button><h2><span lang="mr">गॅरेज</span> Garage</h2></header>
      <div class="who"><button data-car="-1" aria-label="Previous car">‹</button><div role="status"><span lang="mr"></span><b></b><small></small></div><button data-car="1" aria-label="Next car">›</button><button data-rev aria-label="Hear the engine"><span lang="mr">ऐका</span><b>Rev</b></button></div><dl class="figures"></dl><button class="tuned" data-go="setup"><span lang="mr">गाडीचा स्वभाव</span><b>Handling</b><small></small></button>
      <div class="paint" role="group" aria-label="Paint"><p>Paint <output></output></p><div>${COLOURS.map(([n, c], i) => `<button data-paint="${i}" title="${n}" aria-label="${n}" aria-pressed="false" style="--c:${hex(c)}"><i></i></button>`).join('')}</div></div></section>`);
    this.el.addEventListener('click', (e) => {
      const { car: n, paint: i, rev: r } = e.target.closest('button')?.dataset ?? {};
      if (n) this.tab(+n);
      else if (r !== undefined) rev();
      else if (i) {
        this.c.set({ paints: { ...this.c.paints, [this.c.car]: +i } });
        paint();
        this.fill();
      }
    });
    this.onCar = car;
    let held = null;
    this.el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      held = [e.clientX, e.clientY];
      this.el.setPointerCapture(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!held) return;
      this.turn((e.clientX - held[0]) / innerWidth, (e.clientY - held[1]) / innerHeight);
      held = [e.clientX, e.clientY];
    });
    for (const n of ['pointerup', 'pointercancel']) this.el.addEventListener(n, () => (held = null));
  }
  tab(n) {
    const i = CARS.findIndex((c) => c.id === this.c.car);
    this.c.set({ car: CARS[(i + n + CARS.length) % CARS.length].id });
    this.onCar(this.c.car);
    this.fill();
    if (document.activeElement?.dataset.paint) this.first.focus({ preventScroll: true });
  } // the frame moves to the paint of this car
  fill() {
    const c = carById(this.c.car),
      f = figures(c, this.c.handling, this.c.setup),
      q = (s) => this.el.querySelector(s);
    q('.who span').textContent = c.marathi;
    q('.who b').textContent = c.name;
    q('.who small').textContent = `${c.year}. ${c.line}`;
    q('.tuned small').textContent =
      `${MODES.find((m) => m[0] === this.c.handling)[1]}, ${this.c.own ? 'your setting' : 'as it was built'}`;
    q('output').textContent = COLOURS[this.c.colour][0];
    this.el.querySelectorAll('[data-paint]').forEach((b, i) => b.setAttribute('aria-pressed', i === this.c.colour));
    const l = q('.figures');
    if (!l.children.length) l.innerHTML = BARS.map(([n]) => `<div><dt>${n}</dt><dd></dd><i><b></b></i></div>`).join('');
    BARS.forEach(([, text, share], i) => {
      l.children[i].querySelector('dd').textContent = text(f);
      l.children[i].querySelector('i b').style.transform = `scaleX(${Math.max(0.05, Math.min(1, share(f)))})`;
    });
  }
  enter() {
    this.el.hidden = false;
    this.fill();
  }
  leave() {
    this.el.hidden = true;
  }
  get first() {
    return this.el.querySelector('[data-paint][aria-pressed=true]');
  }
  stick(x, y, dt) {
    if (x || y) this.turn(x * dt * 0.42, y * dt * 0.6);
  }
}
