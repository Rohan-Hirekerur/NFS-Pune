// Settings one below the other: up and down choose the line, left and right change its value, for arrow keys and controller alike.
// A line is whatever carries data-line, its name. The buttons in it do the work, for a finger or the mouse as well as for the line, which only presses them.
const SCROLL = 130; // px that one step moves a page with nothing to choose

// Which button of a group comes next. list: { on, off } of each button, on being the value of now. round: after the last comes the first. -1: none
export function beside(list, d, round = false) {
  const n = list.length,
    on = list.findIndex((b) => b.on),
    from = on < 0 && d < 0 ? n : on;
  for (let i = 1; i <= n; i++) {
    const k = round ? (((from + d * i) % n) + n) % n : from + d * i;
    if (k < 0 || k >= n || k === on) return -1;
    if (!list[k].off) return k;
  }
  return -1;
}

export class Lines {
  // el: what holds the lines and scrolls. above(): what up leads to from the first line
  constructor(el, above = () => null) {
    this.el = el;
    this.above = above;
    this.name = null; // of the line chosen last, also while it is drawn again
    el.tabIndex = -1;
    el.addEventListener('focusin', (e) => (this.name = e.target.closest('[data-line]')?.dataset.line ?? this.name));
  }
  // the lines that can be seen and have something to press
  get all() {
    return [...this.el.querySelectorAll('[data-line]:not(:disabled)')].filter(
      (e) =>
        e.getClientRects().length &&
        (e.matches('button') || [...e.querySelectorAll('button')].some((b) => b.getClientRects().length)),
    );
  }
  get at() {
    const e = document.activeElement?.closest('[data-line]');
    return this.el.contains(e) ? e : null;
  }
  // the line of last time, the first one, or the page itself when it is only for reading
  get first() {
    const l = this.all;
    return l.find((e) => e.dataset.line === this.name) ?? l[0] ?? this.el;
  }
  focus(e) {
    e.focus({ preventScroll: true });
    if (e !== this.el) e.scrollIntoView({ block: 'nearest' });
  }
  // draw() makes the lines anew, and the chosen one stays chosen. If it is gone, its neighbour is
  redraw(draw) {
    const had = this.el.contains(document.activeElement),
      i = this.all.indexOf(this.at);
    draw();
    if (!had) return;
    const l = this.all,
      same = l.find((e) => e.dataset.line === this.name);
    if (same) same.focus({ preventScroll: true });
    else this.focus((this.name && l[Math.min(i, l.length - 1)]) || this.first);
  }
  // true: something happened
  move(d) {
    if (!this.el.contains(document.activeElement)) {
      this.focus(this.first);
      return true;
    }
    const l = this.all,
      i = l.indexOf(this.at),
      n = d === 'up' || d === 'left' ? -1 : 1;
    if (d === 'left' || d === 'right') {
      if (i >= 0) this.turn(l[i], n);
      return false; // the button makes its own sound
    }
    const next = i < 0 ? n > 0 && l[0] : l[i + n];
    if (next) {
      this.focus(next);
      return true;
    }
    const left = n < 0 ? this.el.scrollTop : this.el.scrollHeight - this.el.clientHeight - this.el.scrollTop;
    if (left > 1) {
      this.el.scrollBy({ top: n * SCROLL, behavior: 'smooth' });
      return true;
    }
    const over = n < 0 && this.above();
    over?.focus?.({ preventScroll: true });
    return !!over;
  }
  turn(line, n) {
    const group = line.querySelector('.pick'),
      b = [...(group?.querySelectorAll('button') ?? [])];
    if (group?.matches('.steps')) b[n < 0 ? 0 : 1].click();
    else b[beside(b.map(state), n)]?.click();
  }
  // Cross or Enter: the button of the line, or the next value, and after the last one the first
  press() {
    const line = this.at;
    if (!line) return false;
    if (line.matches('button')) line.click();
    else if (!line.querySelector('.pick')) line.querySelector('button').click();
    else if (!line.querySelector('.steps')) {
      const b = [...line.querySelectorAll('.pick button')];
      b[beside(b.map(state), 1, true)]?.click();
    }
    return true;
  }
}
const state = (b) => ({ on: b.getAttribute('aria-pressed') === 'true', off: b.disabled });
