// Picks the graphics level once, when the page loads. Materials are built for that level, so changing it reloads the page.
// Light: fewer lights, plainer paint and thinner trees, for older phones and warm laptops. Full: everything. Ultra, on computers only: Full, drawn larger than the screen and scaled down, which is as sharp as it gets.
// Every device draws in the same way, so what looks right on the phone looks right on a computer. Only the number of pixels differs.
import { kept, keep, reopen } from './keep.js';
const Q = new URLSearchParams(globalThis.location?.search);
export const TOUCH =
  Q.get('touch') !== '0' /* lets a phone stand in for a computer in tests */ &&
  (Q.has('touch') || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches));
const asked = Q.has('gl')
  ? null
  : navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
if (asked) globalThis.startWatch?.wait('the graphics chip', asked); // everything else waits for this answer
const adapter = await asked;
export const GPU =
  adapter && !adapter.info?.isFallbackAdapter
    ? [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(' ')
    : '';
export const WEBGL = !adapter || !!adapter.info?.isFallbackAdapter; // no usable WebGPU: run on WebGL 2, which only suits Light
// The chip can draw into 32 bits a dot with the whole range of light (src/render/slim.js). ?slim=0 to compare
export const SLIM = !WEBGL && adapter.features.has('rg11b10ufloat-renderable') && Q.get('slim') !== '0';
const strong = !TOUCH || (navigator.deviceMemory ?? 0) >= 8; // recent flagship phones run Full comfortably; others start on Light
const wish = Q.get('gfx') ?? kept('gfx') ?? (strong ? 'full' : 'light');
export const LEVEL = WEBGL || wish === 'light' ? 'light' : wish === 'ultra' && !TOUCH ? 'ultra' : 'full',
  LIGHT = LEVEL === 'light',
  ULTRA = LEVEL === 'ultra';
export const setQuality = (v) => {
  keep('gfx', v);
  reopen({ gfx: v });
};
// The picture has the pixels of the screen, up to a limit: about a megapixel for Light and for phones, 4K for computers.
const BUDGET = LIGHT ? 1.0e6 : TOUCH ? 1.3e6 : 8.3e6;
export const pixelRatio = (w, h) => Number(Q.get('dpr')) || Math.min(devicePixelRatio, Math.sqrt(BUDGET / (w * h)));
// How large the city is drawn compared with that picture. Computers: Full draws up to 4.2 million pixels, which is every pixel of a 2560 x 1600 screen; Ultra up to 8.3 million, at most twice as many along each side as the screen has.
export const sceneScale = (w, h) =>
  Number(Q.get('scale')) ||
  (LIGHT || TOUCH ? 1 : Math.min(ULTRA ? 2 : 1, Math.sqrt((ULTRA ? 8.3e6 : 4.2e6) / (w * h)) / pixelRatio(w, h)));
// What it may fall back to while the device cannot keep up, as a share of that
export const STEPS = [1, 0.92, 0.85, 0.78, 0.7, 0.62, ...(LIGHT || TOUCH ? [] : [0.54, 0.46])];
