// Choices that outlive a reload. The one-file version runs from the device's storage, where the browser may keep nothing and the address must not
// change, so there the tab's own name carries them as well.
const FILE = !!globalThis.PUNE_FILE,
  MARK = 'pune?',
  carried = () =>
    FILE && window.name.startsWith(MARK) ? new URLSearchParams(window.name.slice(MARK.length)) : new URLSearchParams();
export const kept = (k) => {
  try {
    const v = localStorage.getItem(k);
    if (v !== null) return v;
  } catch {
    /* private window */
  }
  return carried().get(k);
};
export const keep = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* choices last until the page closes */
  }
  if (FILE) {
    const c = carried();
    c.set(k, v);
    window.name = MARK + c;
  }
};
// Loads the page again, with these options in its address changed, or taken out where they are null
export const reopen = (options = {}) => {
  if (FILE) return location.reload();
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(options)) v === null ? u.searchParams.delete(k) : u.searchParams.set(k, v);
  if (u.href === location.href) location.reload();
  else location.replace(u);
};
// What the player chose in the menu: place, area, car, paints, traffic
export const garage = {
  get: () => {
    try {
      return JSON.parse(kept('garage')) ?? {};
    } catch {
      return {};
    }
  },
  set: (v) => keep('garage', JSON.stringify({ ...garage.get(), ...v })),
};
// A note to the game that opens after the page is loaded again: where the player was going, read once
export const baton = {
  pass: (o) => keep('next', JSON.stringify(o)),
  take: () => {
    const v = kept('next');
    if (!v) return null;
    keep('next', '');
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  },
};
