// Game controllers: a PS5 one first of all, and any other that the browser reports in the standard layout.
// Read on every frame in every screen. Chrome on Android keeps a button to the page only while the page keeps asking for it; otherwise circle means "back" and leaves the game.
export const B = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, touch: 17 };
const DEAD = 0.1, FIRST = 0.38, NEXT = 0.13; // seconds before a held direction repeats, and between repeats
// The standard layout first. Some systems report a good controller without naming its layout; those are taken too when they have all the buttons.
export const choose = (list) => { const l = [...(list ?? [])].filter((p) => p?.connected); return l.find((p) => p.mapping === 'standard') ?? l.find((p) => p.buttons.length >= 16 && p.axes.length >= 2) ?? null; };
// No jump at the edge of the dead zone, and fine control around the middle
export const curve = (v, power = 1.5) => (Math.abs(v) <= DEAD ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - DEAD) / (1 - DEAD)) ** power);
// Which box to move to from box `a` in direction (dx, dy). Straight ahead beats sideways, and near beats far.
export function nearest(a, boxes, dx, dy) {
  let best = -1, low = Infinity; const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  boxes.forEach((b, i) => {
    const bx = b.x + b.w / 2, by = b.y + b.h / 2, ahead = (bx - cx) * dx + (by - cy) * dy; if (b === a || ahead < 4) return;
    const gap = Math.max(0, dx ? (dx > 0 ? b.x - a.x - a.w : a.x - b.x - b.w) : dy > 0 ? b.y - a.y - a.h : a.y - b.y - b.h), side = dx ? Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h) : Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w), off = Math.abs(dx ? by - cy : bx - cx);
    if (gap === 0 && side > 0) return; /* beside it, not ahead of it */ const s = gap + side * 2.5 + off * 0.3; if (s < low) { low = s; best = i; }
  });
  return best;
}

export class Pad {
  constructor(get = () => navigator.getGamepads?.()) { this.get = get; this.raw = null; this.was = []; this.hits = new Set(); this.spent = new Set(); this.used = false; this.next = 0; this.dir = ''; this.until = 0; this.lost = false; }
  get on() { return !!this.raw; }
  get sony() { return /dualsense|dualshock|054c|playstation|wireless controller/i.test(this.raw?.id ?? ''); }
  // Returns true when the player touched the controller since the last call
  poll() {
    const had = this.on; try { this.raw = choose(this.get()); } catch { this.raw = null; } this.hits.clear(); this.lost = had && !this.on; const g = this.raw; if (!g) { this.was.length = 0; this.spent.clear(); return false; }
    let busy = false; g.buttons.forEach((b, i) => { const d = (b.value ?? 0) > 0.5 || b.pressed === true; if (d && !this.was[i]) { this.hits.add(i); busy = true; } if (!d) this.spent.delete(i); this.was[i] = d; });
    return busy || Math.hypot(g.axes[0] ?? 0, g.axes[1] ?? 0) > 0.4 || (g.mapping === 'standard' && Math.hypot(g.axes[2] ?? 0, g.axes[3] ?? 0) > 0.4);
  }
  hit(i) { return this.hits.has(i); }
  // How far a button is pressed. One that was pressed to choose something in a menu does nothing in the car until it is let go.
  value(i) { return this.spent.has(i) ? 0 : (this.raw?.buttons[i]?.value ?? 0); }
  held(i) { return this.value(i) > 0.5; }
  axis(i) { return this.raw && (i < 2 || this.raw.mapping === 'standard') ? (this.raw.axes[i] ?? 0) : 0; } // without a known layout the later ones may be triggers
  spend() { this.was.forEach((d, i) => d && this.spent.add(i)); }
  // Up, down, left or right for menus, from the cross or the left stick. Repeats while held.
  step(dt) {
    const x = this.axis(0), y = this.axis(1), d = this.was[B.up] ? 'up' : this.was[B.down] ? 'down' : this.was[B.left] ? 'left' : this.was[B.right] ? 'right' : Math.hypot(x, y) < 0.55 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    if (d !== this.dir) { this.dir = d; this.next = FIRST; return d; } if (d && (this.next -= dt) <= 0) { this.next = NEXT; return d; } return '';
  }
  // strong and weak are the two motors, 0 to 1. A stronger shake is not cut short by a weaker one.
  shake(strong, weak, ms, now = performance.now()) { const v = Math.max(strong, weak); if (!this.used || (now < this.until && v < this.power)) return; this.until = now + ms * 0.8; this.power = v; try { this.raw?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => {}); } catch { /* this controller cannot shake */ } }
}

// Moves through the menus with a controller. Works on whatever the page shows, so new buttons need nothing here.
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, box = (e) => { const r = (e.closest('label') ?? e).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
export class PadMenu {
  constructor(hud, pad, act) { this.hud = hud; this.pad = pad; this.act = act; }
  items(root) { return [...root.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled),summary')].filter((e) => (e.closest('label') ?? e).getClientRects().length); }
  move(root, d) { const l = this.items(root), at = document.activeElement, from = l.includes(at) ? at : null; if (!from) return this.focus(root.querySelector('.go:not(:disabled),.first,:checked') ?? l[0]); const boxes = l.map(box), i = nearest(boxes[l.indexOf(from)], boxes, ...DIR[d]); if (i >= 0) this.focus(l[i]); }
  focus(e) { e?.focus({ preventScroll: true }); (e?.closest('label') ?? e)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  update(dt, view) {
    const p = this.pad, h = this.hud, map = !h.full.hidden, root = map ? h.full : view === 'pause' ? h.pause : h.menu, d = p.step(dt), ok = p.hit(B.cross), back = p.hit(B.circle), rx = curve(p.axis(2), 1.3), ry = curve(p.axis(3), 1.3), credits = !map && view === 'menu' && h.credits.open;
    if (map) { // moving through the list shows the place at once; cross goes there
      if (d === 'up' || d === 'down') h.stepPick(d === 'down' ? 1 : -1); if (rx || ry) h.pan(rx * dt * 900, ry * dt * 900); const z = p.value(B.r2) - p.value(B.l2); if (Math.abs(z) > 0.06) h.zoom(Math.exp(z * dt * 1.9));
      if (ok && h.V.pick) this.leave(() => h.jump(h.V.pick)); else if (p.hit(B.triangle)) h.glide(h.at.x, h.at.z); else if (back || p.hit(B.create) || p.hit(B.options)) this.leave(() => h.closeMap()); return;
    }
    if (credits) { if (ry) h.credits.lastElementChild.scrollTop += ry * dt * 1100; if (back || ok) { h.credits.open = false; this.focus(h.credits.firstElementChild); } return; }
    if (view === 'pause') { if (back || p.hit(B.options)) return this.leave(() => this.act('pause')); if (p.hit(B.create)) return h.openMap(); } else if (p.hit(B.options) && !h.go.disabled) return this.leave(() => h.go.click());
    if (d) this.move(root, d); else if (ok) { const at = document.activeElement; if (this.items(root).includes(at)) this.leave(() => at.click()); else this.move(root, 'down'); }
  }
  leave(f) { this.pad.spend(); f(); }
}
