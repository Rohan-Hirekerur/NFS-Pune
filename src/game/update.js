// Whether there is a newer stable release on GitHub than the one that runs: the numbers of the releases, the question, and what the player did with the answer. No interface here: src/game/prompt.js shows it.
import { kept, keep } from '../keep.js';
export const LATEST = 'https://api.github.com/repos/Rohan-Hirekerur/Pune-Underground/releases/latest', // never a pre-release
  DOWNLOADS = 'https://github.com/Rohan-Hirekerur/Pune-Underground/releases/download/',
  FILE = 'Pune-Underground.html',
  FRESH = 10 * 60e3, // ms for which an answer counts: GitHub takes 60 questions an hour from one address
  WAIT = 6000; // ms after which an answer is too slow

// vite.config.js puts it in. tag is the release's own only when GitHub builds it from one
export const BUILD = typeof __BUILD__ === 'undefined' ? { tag: '', day: '', commit: '' } : __BUILD__;
// "v2026.12.24-10-experimental" as [2026, 12, 24, 10], the first of a day having no counter. Anything else: null.
// The ending says nothing: a trial version that turned out good keeps it and is the stable one (tools/release.mjs)
export const parts = (tag) => {
  const m = /^v?(\d{4})\.(\d{1,2})\.(\d{1,2})(?:-(\d+))?(?:-experimental)?$/.exec(tag ?? '');
  return m && [m[1], m[2], m[3], m[4] ?? 1].map(Number);
};
export const newer = (a, b) => {
  const x = parts(a),
    y = parts(b);
  if (!x || !y) return false;
  const i = x.findIndex((v, k) => v !== y[k]);
  return i >= 0 && x[i] > y[i];
};
const bare = (tag) => tag.replace(/^v/, '').replace(/-experimental$/, '');
// What this copy calls itself, on the title and in the settings
export const label = ({ tag, day, commit } = BUILD) =>
  parts(tag)
    ? `Version ${bare(tag)}${tag.endsWith('-experimental') ? ' (experimental)' : ''}`
    : day
      ? `Built ${day}${commit ? ` (${commit})` : ''}`
      : 'Not a release';
// The notes of a release as a few words of plain text. The line about downloading is not news
export function notes(body, most = 170) {
  const t = String(body ?? '')
    .replace(/<!--[\s\S]*?(-->|$)/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, ' ')
    .replace(/<\/?[a-z!][^<>]*>/gi, ' ')
    .split('\n')
    .filter((l) => !/^\s*Download Pune-Underground\.html\b/.test(l))
    .map((l) => l.replace(/^\s*(#+|>|[-*+])\s+/, ''))
    .join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= most) return t;
  const cut = t.slice(0, most + 1),
    sentence = Math.max(...['. ', '! ', '? '].map((e) => cut.lastIndexOf(e)));
  if (sentence > most / 2) return `${cut.slice(0, sentence + 1)} …`;
  const word = cut.lastIndexOf(' ');
  return `${cut.slice(0, word > 0 ? word : most).replace(/[\s,;:.]+$/, '')} …`;
}
// What GitHub answered, as far as the game needs it. null: nothing that can be offered
export function release(a) {
  if (!a || a.draft || a.prerelease || !parts(a.tag_name)) return null;
  const file = Array.isArray(a.assets) && a.assets.find((f) => f?.name === FILE);
  if (!file || !String(file.browser_download_url).startsWith(DOWNLOADS)) return null;
  return {
    number: bare(a.tag_name),
    news: notes(a.body),
    mb: Math.round(file.size / 1e6) || 0,
    url: file.browser_download_url,
  };
}
export class Update {
  // on(): the switch in the settings. changed(): what `offer` gives may be another now. The rest is for the tests
  constructor({
    on = () => true,
    changed = () => {},
    build = BUILD,
    get = (u, o) => fetch(u, o),
    now = () => Date.now(),
    read = kept,
    write = keep,
    wait = WAIT,
  } = {}) {
    Object.assign(this, { on, changed, get, now, read, write, wait });
    this.own = parts(build.tag) ? build.tag : ''; // without a number of its own nothing is asked and nothing offered
    this.screen = '';
    this.renewing = false; // src/offline.js is saving a new version of this copy, or has it
    this.heard = -Infinity; // when GitHub answered last
    this.latest = null;
    this.asking = false;
    this.away = false; // "Later": until the game is opened again
    this.taken = false; // the download was started
  }
  // Every change of screen. The question is asked in the main menu only. Gives the promise of the answer
  at(screen) {
    this.screen = screen;
    const answer = screen === 'home' ? this.ask() : Promise.resolve();
    this.changed();
    return answer;
  }
  // No connection, an error, too many questions, a slow answer: nothing is said, and what was known stays
  async ask() {
    if (!this.own || !this.on() || this.asking || this.now() - this.heard < FRESH) return;
    this.asking = true;
    const stop = new AbortController(),
      late = setTimeout(() => stop.abort(), this.wait);
    try {
      const r = await this.get(LATEST, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      this.heard = this.now(); // also a refusal is an answer: asking again at once would not help
      if (r.ok) this.latest = release(await r.json());
    } catch {
      /* the next visit of the main menu asks again */
    } finally {
      clearTimeout(late);
      this.asking = false;
      this.changed();
    }
  }
  // A copy that stores itself (src/offline.js) has its own "Restart to update", and no second prompt beside it
  offline({ state, updating } = {}) {
    this.renewing = state === 'update' || (state === 'saving' && !!updating);
    this.changed();
  }
  // What to show now, or null
  get offer() {
    const l = this.latest;
    if (this.screen !== 'home' || !l || this.away || !this.on()) return null;
    if (this.renewing) return null;
    return newer(l.number, this.own) && this.read('skip') !== l.number ? l : null;
  }
  later() {
    this.away = true;
    this.changed();
  }
  skip() {
    if (this.latest) this.write('skip', this.latest.number);
    this.changed();
  }
  // Gives the address to download from
  take() {
    const url = this.offer?.url;
    if (url) this.taken = true;
    this.changed();
    return url;
  }
}
