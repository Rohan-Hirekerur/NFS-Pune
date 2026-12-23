// Small helpers for the screens, which are plain DOM, SVG and 2D canvas, so they stay responsive while shaders compile.
export const $ = (h) => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  return t.content.firstElementChild;
};
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
export const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
export const FONT =
  '"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif-condensed,"Kohinoor Devanagari","Noto Sans Devanagari",system-ui,sans-serif';
// Marathi first, English second. A place whose two names are the same is written once.
export const both = (p) => `<span lang="mr">${p.mr ?? ''}</span><b>${p.en === p.mr ? '' : p.en}</b>`;
