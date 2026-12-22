// On-screen driving controls. The left half steers from wherever the thumb lands; the right thumb slides between pedals without lifting.
// Drift and Nitro keep the accelerator pressed, because one thumb cannot hold two pedals.
const PADS = [['nitro', 'Nitro'], ['drift', 'Drift'], ['brake', 'Brake'], ['gas', 'Go']], REACH = 58;
export class Touch {
  constructor(root, onAction) {
    this.state = { steer: 0, throttle: 0, brake: 0, handbrake: 0, nitro: 0, active: false }; this.fingers = new Map();
    const t = document.createElement('template'); t.innerHTML = `<section class="touch" hidden><div class="stick" hidden><i></i></div><div class="hint">Slide to steer</div><div class="pads">${PADS.map(([k, n]) => `<div class="pad ${k}" data-k="${k}">${n}</div>`).join('')}</div><nav>${[['camera', 'Camera'], ['reset', 'Reset'], ['pause', 'Pause']].map(([a, n]) => `<button data-a="${a}">${n}</button>`).join('')}</nav></section>`;
    const el = (this.el = t.content.firstElementChild); root.append(el); this.stick = el.querySelector('.stick'); this.knob = this.stick.firstElementChild; this.hint = el.querySelector('.hint'); this.pads = [...el.querySelectorAll('.pad')];
    el.addEventListener('click', (e) => { const a = e.target.dataset?.a; if (a) onAction(a); }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('nav')) return; e.preventDefault(); if (e.pointerType === 'mouse') el.setPointerCapture(e.pointerId); /* fingers already stay with what they first touched */ const left = e.clientX < innerWidth * 0.48; this.fingers.set(e.pointerId, left ? { x0: e.clientX, y0: e.clientY, x: e.clientX } : { pad: this.at(e.clientX, e.clientY) }); if (left) this.hint.hidden = true; this.read(); });
    el.addEventListener('pointermove', (e) => { const f = this.fingers.get(e.pointerId); if (!f) return; if (f.x0 !== undefined) { f.x = e.clientX; if (Math.abs(f.x - f.x0) > REACH) f.x0 = f.x - Math.sign(f.x - f.x0) * REACH; } else f.pad = this.at(e.clientX, e.clientY) ?? f.pad; this.read(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { if (this.fingers.delete(e.pointerId)) this.read(); });
  }
  at(x, y) { let best = null, d = 1.25; for (const p of this.pads) { const b = p.getBoundingClientRect(), k = Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) / (b.width / 2); if (k < d) { d = k; best = p.dataset.k; } } return best; }
  read() {
    const s = this.state, on = new Set(); let steer = 0, stick = null; for (const f of this.fingers.values()) if (f.x0 !== undefined) { stick = f; const v = (f.x - f.x0) / REACH; steer = Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.35; } else if (f.pad) on.add(f.pad);
    s.steer = steer; s.nitro = on.has('nitro') ? 1 : 0; s.handbrake = on.has('drift') ? 1 : 0; s.brake = on.has('brake') ? 1 : 0; s.throttle = on.has('gas') || on.has('nitro') || on.has('drift') ? 1 : 0; s.active = this.fingers.size > 0;
    for (const p of this.pads) p.classList.toggle('on', on.has(p.dataset.k)); this.stick.hidden = !stick; if (stick) { this.stick.style.transform = `translate(${stick.x0}px,${stick.y0}px)`; this.knob.style.transform = `translate(${stick.x - stick.x0}px,0)`; }
  }
  show(on) { this.el.hidden = !on; if (!on) { this.fingers.clear(); this.read(); } }
}
