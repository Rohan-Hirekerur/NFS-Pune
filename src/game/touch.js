// On-screen driving controls. The left half steers from wherever the thumb lands; the right thumb slides between pedals without lifting.
// Drift and Nitro keep the accelerator pressed, because one thumb cannot hold two pedals.
const PADS = [
    ['nitro', 'Nitro'],
    ['drift', 'Drift'],
    ['brake', 'Brake'],
    ['gas', 'Go'],
  ],
  REACH = 58,
  // the two buttons for the music, which look the way they do on every player
  SONGS = [
    ['before', 'Song before', 'M6 5v14M19 5v14L8.500 12z'],
    ['next', 'Next song', 'M18 5v14M5 5v14l10.500-7z'],
  ];
// Swings the camera round the car: one screen width is a full turn, up and down is limited
export const turn = (l, dx, dy) => {
  l.yaw = Math.atan2(Math.sin(l.yaw + dx * 6.28), Math.cos(l.yaw + dx * 6.28));
  l.pitch = Math.max(-0.5, Math.min(1, l.pitch + dy * 1.6));
};
export class Touch {
  constructor(root, onAction) {
    this.state = { steer: 0, throttle: 0, brake: 0, handbrake: 0, drift: 0, nitro: 0, active: false };
    this.look = { yaw: 0, pitch: 0, held: false };
    this.fingers = new Map();
    const t = document.createElement('template');
    t.innerHTML = `<section class="touch" hidden><div class="stick" hidden><i></i></div><div class="hint">Slide to steer</div><div class="pads">${PADS.map(([k, n]) => `<div class="pad ${k}" data-k="${k}">${n}</div>`).join('')}</div><div class="levers" hidden><div class="lever" data-g="up" role="button" aria-label="Gear up">+</div><div class="lever" data-g="down" role="button" aria-label="Gear down">−</div></div><div class="tracks">${SONGS.map(([k, n, d]) => `<div class="track" data-g="${k}" role="button" aria-label="${n}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></div>`).join('')}</div><nav>${[
      ['camera', 'Camera'],
      ['reset', 'Reset'],
      ['pause', 'Pause'],
    ]
      .map(([a, n]) => `<button data-a="${a}">${n}</button>`)
      .join('')}</nav></section>`;
    const el = (this.el = t.content.firstElementChild);
    root.append(el);
    this.stick = el.querySelector('.stick');
    this.knob = this.stick.firstElementChild;
    this.hint = el.querySelector('.hint');
    this.pads = [...el.querySelectorAll('.pad')];
    this.levers = el.querySelector('.levers');
    el.addEventListener('click', (e) => {
      const a = e.target.dataset?.a;
      if (a) onAction(a);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('nav')) return;
      e.preventDefault();
      // a gear goes in as the finger lands, and that finger does not steer. The same for a song: a tap beside a resting thumb is no click
      const lever = e.target.closest('.lever,.track');
      if (lever) {
        lever.classList.add('on');
        return onAction(lever.dataset.g);
      }
      if (e.pointerType === 'mouse') el.setPointerCapture(e.pointerId);
      /* fingers already stay with what they first touched */ const left = e.clientX < innerWidth * 0.48;
      const pad = left ? null : this.at(e.clientX, e.clientY);
      this.fingers.set(
        e.pointerId,
        left
          ? { x0: e.clientX, y0: e.clientY, x: e.clientX }
          : pad
            ? { pad }
            : { look: 0, lx: e.clientX, ly: e.clientY },
      );
      if (left) this.hint.hidden = true;
      this.read();
    });
    el.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      if (f.x0 !== undefined) {
        f.x = e.clientX;
        if (Math.abs(f.x - f.x0) > REACH) f.x0 = f.x - Math.sign(f.x - f.x0) * REACH;
      } else if (f.look !== undefined) {
        /* a finger that began away from the pedals turns the camera; if it slips onto a pedal at once, it meant the pedal */ const dx =
            e.clientX - f.lx,
          dy = e.clientY - f.ly,
          pad = f.look < 24 ? this.at(e.clientX, e.clientY) : null;
        if (pad) this.fingers.set(e.pointerId, { pad });
        else {
          f.look += Math.abs(dx) + Math.abs(dy);
          f.lx = e.clientX;
          f.ly = e.clientY;
          turn(this.look, dx / innerWidth, dy / innerHeight);
        }
      } else f.pad = this.at(e.clientX, e.clientY) ?? f.pad;
      this.read();
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
      el.addEventListener(n, (e) => {
        e.target.closest('.lever,.track')?.classList.remove('on');
        if (this.fingers.delete(e.pointerId)) this.read();
      });
  }
  at(x, y) {
    let best = null,
      d = 1.25;
    for (const p of this.pads) {
      const b = p.getBoundingClientRect(),
        k = Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) / (b.width / 2);
      if (k < d) {
        d = k;
        best = p.dataset.k;
      }
    }
    return best;
  }
  read() {
    const s = this.state,
      on = new Set();
    let steer = 0,
      stick = null;
    for (const f of this.fingers.values())
      if (f.x0 !== undefined) {
        stick = f;
        const v = (f.x - f.x0) / REACH;
        steer = Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.35;
      } else if (f.pad) on.add(f.pad);
    s.steer = steer;
    s.nitro = on.has('nitro') ? 1 : 0;
    // one button for both: the driving model tells from the speed which one is meant
    s.handbrake = s.drift = on.has('drift') ? 1 : 0;
    s.brake = on.has('brake') ? 1 : 0;
    s.throttle = on.has('gas') || on.has('nitro') || on.has('drift') ? 1 : 0;
    s.active = this.fingers.size > 0;
    this.look.held = [...this.fingers.values()].some((f) => f.look !== undefined);
    for (const p of this.pads) p.classList.toggle('on', on.has(p.dataset.k));
    this.stick.hidden = !stick;
    if (stick) {
      this.stick.style.transform = `translate(${stick.x0}px,${stick.y0}px)`;
      this.knob.style.transform = `translate(${stick.x - stick.x0}px,0)`;
    }
  }
  // The two buttons for the gears, only for who changes them by hand
  gears(on) {
    if (this.levers.hidden === on) this.levers.hidden = !on;
  }
  show(on) {
    this.el.hidden = !on;
    if (!on) {
      for (const l of this.el.querySelectorAll('.lever,.track')) l.classList.remove('on');
      this.fingers.clear();
      this.read();
    }
  }
}
