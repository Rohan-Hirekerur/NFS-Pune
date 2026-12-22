// Picks the graphics level once, when the page loads. Materials are built for that level, so changing it reloads the page.
// Full: temporal upscaling, layered paint, dense trees. Light: for phones, and for laptops that slow down when hot.
const Q = new URLSearchParams(location.search), FILE = !!globalThis.PUNE_FILE, read = () => { try { return localStorage.getItem('gfx') ?? FILED; } catch { return FILED; } }, FILED = FILE ? (/^gfx=(\w+)$/.exec(window.name)?.[1] ?? null) : null; // one-file version: the tab's own name survives a reload, its address must not change
export const TOUCH = Q.has('touch') || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
const adapter = Q.has('gl') ? null : await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
export const GPU = adapter && !adapter.info?.isFallbackAdapter ? [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(' ') : '';
export const WEBGL = !adapter || !!adapter.info?.isFallbackAdapter; // no usable WebGPU: run on WebGL 2, which only suits Light
const strong = !TOUCH || (navigator.deviceMemory ?? 0) >= 8; // recent flagship phones run Full comfortably; others start on Light
export const LIGHT = WEBGL || (Q.get('gfx') ?? read() ?? (strong ? 'full' : 'light')) === 'light';
// How edges are smoothed. Phones multisample inside the chip almost for free, and it stays sharp at speed. Computers blend earlier frames instead.
export const MSAA = Q.has('aa') ? Q.get('aa') === 'msaa' : LIGHT || TOUCH;
export const setQuality = (v) => { try { localStorage.setItem('gfx', v); } catch { /* private window: the address carries it */ } if (FILE) { window.name = `gfx=${v}`; return location.reload(); } const u = new URL(location.href); u.searchParams.set('gfx', v); location.replace(u); };
// Light and phones draw a fixed number of pixels and let the screen scale them up, so cost does not depend on the display.
const BUDGET = LIGHT ? 1.0e6 : 1.3e6;
export const pixelRatio = (w, h) => Number(Q.get('dpr')) || (LIGHT || TOUCH ? Math.min(devicePixelRatio, Math.sqrt(BUDGET / (w * h))) : 1);
