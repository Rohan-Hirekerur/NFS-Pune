// The card in the main menu that tells of a newer version: src/game/update.js says when. The menus find its buttons like any others.
import { $ } from './dom.js';
import { FILE, label } from './update.js';
export const HOW = `When ${FILE} has arrived, open it from your downloads with Chrome. It may have a number in its name.`,
  ITSELF = 'This copy updates itself: open it again with internet.';
// A way out of the page that leaves the game standing: GitHub sends the file as a download
const download = (url) => Object.assign(document.createElement('a'), { href: url, rel: 'noreferrer' }).click();
// Puts the card into the main menu and gives the function that brings it up to date. file: this is the one-file game, which cannot update itself
export function card(update, menus, { file = !!globalThis.PUNE_FILE } = {}) {
  const el = $(
      `<aside class="update" aria-label="New version" hidden><h2><span lang="mr">नवीन आवृत्ती</span>New version</h2><p class="which" role="status"><b></b><small></small></p><p class="what"></p><p class="how"></p><div><button class="go" data-do="get" data-raw>Get it</button><button data-do="later">Later</button><button data-do="skip">Skip this version</button></div></aside>`,
    ),
    [get, later, skip] = el.querySelectorAll('button'),
    how = el.querySelector('.how'),
    what = el.querySelector('.what'),
    home = menus.screens.home.el;
  home.querySelector('nav').before(el);
  const draw = () => {
    const o = update.offer,
      at = document.activeElement, // asked first: hiding a button takes the focus from it at once
      held = el.contains(at);
    el.hidden = !o;
    if (o) {
      el.querySelector('.which b').textContent = `${o.number} · ${o.mb} MB`;
      el.querySelector('.which small').textContent = `yours is ${label().replace('Version ', '')}`;
      what.textContent = o.news;
      what.hidden = update.taken; // after "Get it" the card says how to open the file instead
      how.textContent = update.taken ? HOW : ITSELF;
      how.hidden = file && !update.taken;
      get.hidden = !file || update.taken;
      skip.hidden = update.taken;
      later.textContent = update.taken ? 'Close' : 'Later';
    }
    // the button under the player's thumb is gone: after "Get it" comes "Close", after the card the way into the car
    if (held && (!o || at.hidden)) menus.focus(o ? later : menus.first());
  };
  el.addEventListener('click', (e) => {
    const does = e.target.closest('button')?.dataset.do;
    if (does === 'later') update.later();
    else if (does === 'skip') update.skip();
    else if (does === 'get') {
      const url = update.take();
      if (url) download(url);
    }
  });
  return draw;
}
