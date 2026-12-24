// Watches the start of the game: when it fails or stands still, the loading screen says so, with a button to start again.
// vite.config.js writes this function into index.html as text, before everything else, so it also speaks up when the game itself never arrives.
// So it may use nothing from outside itself. The game tells it how far it is through `startWatch`:
//   step(name)          the start has got this far
//   wait(what, promise) the start waits for this. Gives the promise back
//   alive()             something got done
//   fail(error, kind)   it is over. kind: one of SAYS
//   done()              the game runs
export function watch(win) {
  const doc = win.document,
    // [Marathi, English]
    SAYS = {
      stuck: ['इथेही ट्रॅफिक जॅम. गेम अडकला आहे.', 'A traffic jam, even here. The game is stuck.'],
      failed: ['गेम सुरू झाला नाही. चूक आमचीच असेल.', 'The game did not start. It will be our own fault.'],
      half: ['फाईल अर्धीच आली आहे. पुन्हा डाउनलोड करा.', 'Only half of the file arrived. Please download it again.'],
      browser: [
        'हा ब्राउझर गेमला पुरत नाही. नवीन Chrome मध्ये उघडा.',
        'This browser is not enough for the game. Open it in a current version of Chrome.',
      ],
      again: ['पुन्हा सुरू करा', 'Start again'],
    },
    TICK = 500,
    // Seconds in which nothing at all gets done. Not a limit for the whole start, which may take as long as it likes.
    QUIET = 60,
    LONG = 120, // while a file is on its way, or shaders are made, which takes long on the first visit
    SHADERS = ['compile', 'mirror', 'first frame'],
    waits = new Map(), // what is waited for -> how often
    from = new WeakMap(); // error -> what was waited for
  let at = '',
    quiet = 0,
    last = win.performance.now(),
    blocks = 0,
    note = '',
    shown = '',
    final = false,
    over = false,
    held = true,
    box = null;
  const text = (e) => String(e?.message ?? e),
    limit = () =>
      !at || SHADERS.includes(at) || (!win.PUNE_FILE && [...waits.keys()].some((w) => w[0] === '/')) ? LONG : QUIET,
    detail = (error) =>
      [
        shown === 'stuck' ? 'Stuck' : 'Could not start',
        `last step: ${at || 'page'}`,
        waits.size && `waiting for: ${[...waits.keys()].join(', ')}`,
        error || note,
        `${Math.round(win.performance.now() / 1000)} s`,
        win.PUNE_FILE && 'one file',
      ]
        .filter(Boolean)
        .join(' · '),
    again = () => {
      box.querySelector('button').disabled = true;
      win.location.reload();
    };
  const show = (kind, error) => {
    const boot = doc.getElementById('boot');
    if (!boot) return doc.addEventListener('DOMContentLoaded', () => show(kind, error), { once: true });
    hide();
    // A page draws nothing while it waits for its stylesheet. Without it the message can be seen, but the game must not go on
    for (const l of doc.querySelectorAll('link[rel=stylesheet]'))
      if (!l.sheet) {
        final = true;
        error ??= `${l.href} did not arrive`;
        l.remove();
      }
    shown = kind;
    held = true;
    const two = (tag, [mr, en]) => {
      const el = doc.createElement(tag),
        a = doc.createElement('b'),
        b = doc.createElement('span');
      a.lang = 'mr';
      a.textContent = mr;
      b.textContent = en;
      el.append(a, b);
      return el;
    };
    const button = two('button', SAYS.again),
      small = doc.createElement('small');
    small.textContent = detail(error);
    button.className = 'go';
    button.addEventListener('click', (e) => {
      e.stopPropagation(); // the title takes a tap as the beginning of the game
      again();
    });
    box = doc.createElement('div');
    box.className = 'halt';
    box.setAttribute('role', 'alert');
    box.append(two('p', SAYS[kind]), button, small);
    boot.append(box);
    boot.classList.add('halted');
    button.focus();
  };
  const hide = () => {
    box?.remove();
    box = null;
    shown = '';
    doc.getElementById('boot')?.classList.remove('halted');
  };
  const api = (win.startWatch = {
    SAYS,
    whole: false, // the one-file version: its last line was read
    get shown() {
      return shown;
    },
    alive() {
      quiet = 0;
      if (shown && !final) hide(); // it was only slow
    },
    step(name) {
      at = name;
      api.alive();
    },
    wait(what, promise) {
      if (over) return promise;
      waits.set(what, (waits.get(what) ?? 0) + 1);
      const end = () => {
        const n = waits.get(what) - 1;
        n ? waits.set(what, n) : waits.delete(what);
        api.alive();
      };
      promise.then(end, (e) => {
        if (e && typeof e === 'object' && !from.has(e)) from.set(e, what);
        end();
      });
      return promise;
    },
    fail(error, kind = 'failed') {
      if (over || final) return;
      final = true;
      const what = error && typeof error === 'object' && from.get(error),
        t = text(error);
      show(kind, what && !t.includes(what) ? `${what}: ${t}` : t);
    },
    done() {
      if (final) return;
      over = true;
      hide();
      win.clearInterval(timer);
      win.clearInterval(pads);
    },
  });
  const timer = win.setInterval(() => {
    const now = win.performance.now(),
      // Time in which the page had no turn does not count: it was at work, or asleep
      dt = Math.min(now - last, TICK * 2);
    last = now;
    if (final) return;
    if (doc.scripts.length !== blocks) {
      blocks = doc.scripts.length; // the one-file version is still being read
      api.alive();
    }
    if (doc.hidden) return;
    quiet += dt / 1000;
    if (!shown && quiet > limit()) show('stuck');
  }, TICK);
  // The menus do not run yet, so the controller is read here: cross or options, once they have been let go
  const pads = win.setInterval(() => {
    if (!shown) return;
    let down = false;
    try {
      down = [...(win.navigator.getGamepads?.() ?? [])].some((p) => p?.buttons[0]?.pressed || p?.buttons[9]?.pressed);
    } catch {
      /* not allowed here */
    }
    if (down && !held) again();
    held = down;
  }, 50);
  // before the title, which takes every key as the beginning of the game
  win.addEventListener(
    'keydown',
    (e) => {
      if (!shown || !/^(Enter|NumpadEnter|Space)$/.test(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) again();
    },
    true,
  );
  win.addEventListener(
    'error',
    (e) => {
      const file = e.target?.tagName === 'SCRIPT' && e.target.src;
      if (over || !(file || e.message)) return; // a picture that is missing does not stop the game
      note = file ? `${file} did not arrive` : text(e.message);
      if (!at && !final) show('failed'); // the game itself did not get going
    },
    true,
  );
  win.addEventListener('unhandledrejection', (e) => {
    if (!over) note = text(e.reason);
  });
  doc.addEventListener('readystatechange', () => {
    if (win.PUNE_FILE && !api.whole && doc.readyState !== 'loading') api.fail('the end of the file is missing', 'half');
  });
}
