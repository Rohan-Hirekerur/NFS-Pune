// Which recording speaks for which car, and which stretches of it are used. The tool is build.mjs; what the words mean stands in voice.mjs.
// way: [second in the recording, explosions per second], read off a picture of its frequencies
// play: goes to the game. k: revs of the recording for one of the car, so that both reach their limit together; red: the red line of the car, if it is not REDLINE (roar.js); coast: how loud it is off the throttle; turbo, pops: how much of each
export const VOICES = {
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
// Horns. from: where the horn sets in; a, b: the steady stretch in which the loop is looked for, so that it can be held for any time; without them it only sounds once, up to `to`.
// low: what is left out above, in hertz. rate: how much faster or slower it is played. gain: next to the others, all of which are cut equally loud to the ear.
export const HORNS = {
  // the player's cars, by their id. The Maval: two horns of a pickup, bright and a little lower than recorded. The Dakkhan: a big saloon of the old kind.
  maval: { file: 'pickup-horn.mp3', from: 18.645, a: 18.72, b: 20.36, rate: 0.9, gain: 1.25 },
  retro: { file: 'sedan-horn.mp3', from: 0.462, a: 0.54, b: 0.88, rate: 0.88, gain: 1.1 },
  // the traffic
  small: { file: 'small-car-horn.mp3', from: 5.2, a: 5.3, b: 7.15, rate: 1, gain: 0.9 },
  saloon: { file: 'saloon-horn.mp3', from: 0.04, a: 0.14, b: 0.42, low: 4200, rate: 1, gain: 0.9 },
  scooter: { file: 'scooter-horn.mp3', from: 0.215, a: 0.28, b: 0.7, low: 6000, rate: 1, gain: 0.85 },
  beep: { file: 'beep-horn.mp3', from: 0.49, to: 0.6, low: 6000, rate: 0.9, gain: 0.85 }, // from a street in India
  bus: { file: 'bus-horn.mp3', from: 0.625, a: 0.8, b: 3.1, rate: 0.95, gain: 0.95 },
  truck: { file: 'truck-horn.mp3', from: 1.305, a: 1.5, b: 2.4, rate: 0.72, gain: 0.95 },
};
// Crashes. Each material has several recordings, so that no two hits in a row sound the same. at, long: which stretch, in seconds. high, low: what is left out below and above, in hertz.
// gain: next to the others, all of which are cut equally loud. slow: played at this speed, so a pipe becomes a lamp post. Nothing here rings on one high note.
const from = (file, long, ats, more = {}) => ats.map((at) => ({ file, at, long, ...more }));
export const CRASH = {
  pole: from('pipe-fall.mp3', 0.6, [0.2, 0.9, 1.17, 1.43], { low: 3600, slow: 0.62 }),
  fall: from('pipe-fall.mp3', 1.5, [0.2, 0.9], { low: 3600, slow: 0.72, gain: 0.8 }),
  sheet: from('metal-cabinet.mp3', 0.62, [2.09, 2.76, 3.45, 4.16]),
  car: [
    ...from('hood.mp3', 0.6, [0.29], { gain: 1.1 }),
    ...from('car-crash.mp3', 0.9, [0.42]),
    ...from('car-crash-2.mp3', 0.9, [3.64]),
    ...from('metal-thuds.mp3', 0.5, [1.43, 7.92, 17.66], { gain: 0.9 }),
  ],
  bike: [...from('scooter-fall.mp3', 0.75, [1.2, 4.14]), ...from('bike-fall.mp3', 0.5, [0.75], { gain: 0.8 })],
  wood: [...from('crate-break.mp3', 1.1, [0.02]), ...from('crate-break-2.mp3', 0.6, [0.01])],
  glass: [
    ...from('window-smash.mp3', 0.9, [1.01], { low: 7000 }),
    ...from('glass-crash.mp3', 1.05, [0.29], { low: 7000 }),
    ...from('glass-smash.mp3', 0.85, [0.31], { low: 6500 }),
  ],
  plastic: [...from('bin-slams.mp3', 0.4, [4.28, 6.24]), ...from('bin-fall.mp3', 0.75, [0.18])],
};
// bodywork along a wall, a loop
export const SCRAPE = { file: 'steel-scrape.mp3', from: 0.4, to: 3.4, high: 300, low: 4200 };
