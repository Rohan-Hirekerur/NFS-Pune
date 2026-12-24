// Which recording speaks for which car, and which stretches of it are used. The tool is build.mjs; what the words mean stands in voice.mjs.
// way: [second in the recording, explosions per second], read off a picture of its frequencies
// play: goes to the game. k: revs of the recording for one of the car, so that both reach their limit together; red: the red line of the car, if it is not REDLINE (roar.js); coast: how loud it is off the throttle; turbo, pops: how much of each
export const VOICES = {
  // Straight six with a turbo, pulling on a dynamometer
  concept: {
    file: 'turbo-six.mp3',
    fire: 6,
    on: [
      { from: 0.6, to: 2.2, way: [[0.6, 105], [2.2, 103]], room: 0.2 }, // prettier-ignore
      { from: 2.2, to: 4.3, way: [[2.2, 104], [3, 131], [3.6, 174], [4.3, 215]], room: 0.15 }, // prettier-ignore
      { from: 11.8, to: 25.6, way: [[11.8, 160], [18, 180], [22, 252], [25.6, 424]] }, // prettier-ignore
    ],
    revs: [2080, 3280, 3650, 4300, 5000, 5800, 6700, 7600, 8200],
    play: { k: 1.08, gain: 1.45, coast: 0.62, turbo: 1, pops: 1 },
  },
  // BMW M3 on the road, through the gears, then rolling out in gear
  retro: {
    file: 'm3-road.mp3',
    fire: 6,
    on: [
      { from: 1.3, to: 3.6, way: [[1.3, 84], [2, 97], [2.3, 128], [2.8, 226], [3.3, 281], [3.6, 325]], room: 0.18 }, // prettier-ignore
      { from: 4, to: 6.15, way: [[4, 196], [6.1, 352]] }, // prettier-ignore
      { from: 6.5, to: 10, way: [[6.5, 248], [10, 340]] }, // prettier-ignore
    ],
    revs: [1720, 2100, 2700, 3400, 4100, 4900, 5700, 6500, 7000],
    off: [{ from: 16, to: 26.5, way: [[16, 273], [19, 211], [21, 164], [24, 144], [26.5, 113]] }], // prettier-ignore
    back: [2350, 2900, 3500, 4300, 5200],
    play: { k: 0.925, gain: 1.45, coast: 0.7, turbo: 0, pops: 0.7 },
  },
  // Two-litre diesel with a turbo, recorded in the car: standing, then up through three gears, and rolling out
  maval: {
    file: 'diesel-road.mp3',
    fire: 4,
    on: [
      { from: 0.4, to: 5, way: [[0.4, 27.8], [5, 27.8]], room: 0.06 }, // prettier-ignore
      { from: 6.8, to: 8.6, way: [[6.8, 45.5], [8.6, 46.5]] }, // prettier-ignore
      { from: 11.8, to: 16.3, way: [[11.8, 46], [14.2, 72], [16.3, 103]] }, // prettier-ignore
      { from: 17.4, to: 28.1, way: [[17.4, 65], [21.8, 85], [24.4, 112], [28.1, 135]] }, // prettier-ignore
      { from: 49, to: 60, way: [[49, 70], [60, 87]] }, // prettier-ignore
    ],
    revs: [834, 1390, 1750, 2100, 2500, 2950, 3400, 3750, 4000],
    off: [
      { from: 0.4, to: 5, way: [[0.4, 27.8], [5, 27.8]], room: 0.06 }, // prettier-ignore
      { from: 31.2, to: 48, way: [[31.2, 95], [36, 80], [48, 70]] }, // prettier-ignore
    ],
    back: [834, 2130, 2400, 2750],
    play: { k: 0.9, red: 4500, gain: 1.15, coast: 0.75, turbo: 0.4, pops: 0 },
  },
};
// high, low: what is left out below and above, in hertz
export const TYRES = {
  howl: { file: 'circles.mp3', from: 3, to: 13.9, high: 420, low: 6500, gain: 1.35 },
  lock: { file: 'skids.mp3', from: 6.9, to: 10.3, high: 300, low: 5000, gain: 1.2 },
  // Spinning wheels: the drift once more, darker and played lower (the user's choice). A recording that whistles on one note sounds like a scream:
  // its strongest tone should hold about a third of the energy at most, and little of it should lie above 1 kHz.
  burn: { file: 'circles.mp3', from: 3, to: 9.4, high: 280, low: 1500, gain: 1 },
};
export const BANGS = [1.225, 1.58, 1.775, 1.98, 2.185, 2.59, 5.285, 6.74, 7.11, 7.515].map((at) => ({
  file: 'anti-lag.mp3',
  at,
  long: 0.1,
}));
