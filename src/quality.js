// Picks the graphics level once, when the page loads. Materials are built for that level, so changing it reloads the page.
// Full: temporal upscaling, layered paint, dense trees. Light: for phones, and for laptops that slow down when hot.
import { kept, keep, reopen } from './keep.js';
const Q = new URLSearchParams(location.search);
export const TOUCH = Q.has('touch') || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
const adapter = Q.has('gl') ? null : await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
export const GPU = adapter && !adapter.info?.isFallbackAdapter ? [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(' ') : '';
export const WEBGL = !adapter || !!adapter.info?.isFallbackAdapter; // no usable WebGPU: run on WebGL 2, which only suits Light
const strong = !TOUCH || (navigator.deviceMemory ?? 0) >= 8; // recent flagship phones run Full comfortably; others start on Light
export const LIGHT = WEBGL || (Q.get('gfx') ?? kept('gfx') ?? (strong ? 'full' : 'light')) === 'light';
// How edges are smoothed. Phones multisample inside the chip almost for free, and it stays sharp at speed. Computers blend earlier frames instead.
export const MSAA = Q.has('aa') ? Q.get('aa') === 'msaa' : LIGHT || TOUCH;
export const setQuality = (v) => { keep('gfx', v); reopen({ gfx: v }); };
// Light and phones draw a fixed number of pixels and let the screen scale them up, so cost does not depend on the display.
const BUDGET = LIGHT ? 1.0e6 : 1.3e6;
export const pixelRatio = (w, h) => Number(Q.get('dpr')) || (LIGHT || TOUCH ? Math.min(devicePixelRatio, Math.sqrt(BUDGET / (w * h))) : 1);
