// Full screen. A browser allows it only straight after a tap, a click or a key, so the title screen asks for one and the picture is full from there on.
// The installed game opens full screen by itself.
import { TOUCH } from './quality.js';
const root = globalThis.document?.documentElement,
  still = () => {
    try {
      return matchMedia('(display-mode: fullscreen)').matches;
    } catch {
      return false;
    }
  };
export const screenful = {
  can: !!root?.requestFullscreen,
  installed: still() && !globalThis.document?.fullscreenElement,
  get on() {
    return !!document.fullscreenElement || this.installed;
  },
  // Phones also turn sideways and stay awake. On a computer Escape is handed to the game, where it means pause; holding it down still leaves full screen.
  async enter() {
    navigator.wakeLock?.request('screen').catch(() => {});
    if (this.on || !this.can) {
      if (TOUCH) screen.orientation?.lock?.('landscape').catch(() => {});
      return;
    }
    try {
      await root.requestFullscreen({ navigationUI: 'hide' });
      if (TOUCH) await screen.orientation?.lock?.('landscape');
      else await navigator.keyboard?.lock?.(['Escape']);
    } catch {
      /* not allowed here, or not sideways: the game works in a window too */
    }
  },
  leave() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  },
};
