// The first screen: a picture of the game, a Puneri notice to read while the streets are laid, and one tap that starts everything.
// A browser gives full screen and sound only after a tap or a key, so the title asks for that at once and goes on loading in full screen.
import { $, clamp } from './dom.js';
import { TOUCH } from '../quality.js';
import { screenful } from '../screen.js';
import { garage as store } from '../keep.js';
import { label } from './update.js';
// Notices as they hang on Pune's gates. A Marathi reader should check them before a public release.
export const NOTICES = [
  ['घाई असेल तर कालच निघायचे होते.', 'If you are in a hurry, you should have left yesterday.'],
  ['पत्ता विचारू नये. नकाशा दिला आहे.', 'Do not ask for directions. A map is provided.'],
  ['हॉर्न वाजवू नये. सिग्नल बहिरा आहे.', 'Do not honk. The signal is deaf.'],
  ['पार्किंग नाही. कधीच नव्हते.', 'No parking. There never was.'],
  ['रस्ता ओला आहे. चूक तुमचीच असेल.', 'The road is wet. It will be your own fault.'],
  ['हळू चालवा. पुणे कुठेही जात नाही.', 'Drive slowly. Pune is not going anywhere.'],
];
export class Title {
  // pressed(): runs inside the player's first tap, click or key, so sound may start there
  constructor({ pressed = () => {} } = {}) {
    this.el = document.getElementById('boot');
    this.onPress = pressed;
    this.pressed = screenful.installed;
    this.loaded = false;
    document.body.classList.toggle('is-touch', TOUCH);
    const [mr, en] = NOTICES[Math.floor(Math.random() * NOTICES.length)];
    this.art = Object.assign(new Image(), { alt: '', className: 'art' });
    this.art.onload = () => this.art.classList.add('in');
    this.art.src = '/art/title.jpg';
    this.el.prepend(this.art);
    this.el.append($(`<figure class="notice"><b lang="mr">${mr}</b><figcaption>${en}</figcaption></figure>`));
    this.el.append($(`<p class="build">${label()}</p>`));
    this.ask = $(`<p class="ask"><span lang="mr">सुरू करा</span>${TOUCH ? 'Tap to start' : 'Press any key'}</p>`);
    this.el.querySelector('.front').append(this.ask);
    this.ask.hidden = this.pressed;
    this.done = () => {};
    this.el.addEventListener('click', () => this.press());
    addEventListener(
      'keydown',
      (e) => {
        if (this.open && this.key(e)) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  }
  get open() {
    return !this.el.hidden;
  }
  // Escape is not a key to begin with: the browser would leave full screen again
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(Escape|Tab|F\d+|Shift|Control|Alt|Meta)/.test(e.code)) return false;
    this.press();
    return true;
  }
  press() {
    if (this.pressed || !this.open || this.failed) return;
    this.pressed = true;
    if (TOUCH || store.get().full !== false) screenful.enter();
    this.onPress();
    this.ask.hidden = true;
    this.go();
  }
  progress(f, t) {
    const v = clamp(f, 0, 1);
    this.el.querySelector('#bar i').style.transform = `scaleX(${v})`;
    if (t) this.what = t;
    if (!this.failed)
      this.el.querySelector('#bootmsg').textContent = `${this.what ?? 'Loading Pune'} ${Math.round(v * 100)}%`;
  }
  // Everything is loaded: on to `next` now, or as soon as the player has tapped
  ready(next) {
    if (this.failed) return;
    this.loaded = true;
    this.done = next;
    this.progress(1, 'Ready');
    this.el.classList.add('ready');
    this.go();
  }
  go() {
    if (this.loaded && this.pressed) {
      const d = this.done;
      this.done = () => {};
      d();
    }
  }
  fail(t) {
    this.failed = true;
    this.ask.hidden = true;
    this.el.hidden = false;
    this.el.classList.add('failed');
    this.el.querySelector('#bootmsg').textContent = t;
  }
  enter() {
    this.el.hidden = false;
  }
  leave() {
    this.el.hidden = true;
  }
}
