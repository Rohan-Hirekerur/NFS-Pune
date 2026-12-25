// What every key, button and thumb does: one list for the Controls page, the hints at the foot of the menus, and the reminder on the first drive.
const shape = (d, n) => `<svg viewBox="0 0 12 12" role="img" aria-label="${n}"><path d="${d}"/></svg>`;
const CROSS = shape('M2 2l8 8M10 2l-8 8', 'Cross'),
  CIRCLE = shape('M6 1.300a4.700 4.700 0 1 0 .01 0z', 'Circle'),
  TRIANGLE = shape('M6 1.500l5 8.700H1z', 'Triangle'),
  SQUARE = shape('M1.800 1.800h8.400v8.400H1.800z', 'Square');
// [on PlayStation, on other controllers, what it does]
export const PAD = [
  ['L stick', 'L stick', 'Steer'],
  ['R2', 'RT', 'Accelerate'],
  ['L2', 'LT', 'Brake, reverse'],
  ['L2 + R2', 'LT + RT', 'Rev the engine, standing still'],
  [CIRCLE, 'B', 'Drift, as long as you hold it'],
  [SQUARE, 'X', 'Handbrake'],
  [CROSS, 'A', 'Nitrous'],
  ['R stick', 'R stick', 'Look around'],
  ['R3', 'RS', 'Look back'],
  ['R1', 'RB', 'Gear up, with the manual gearbox'],
  ['L1', 'LB', 'Gear down, with the manual gearbox'],
  [TRIANGLE, 'Y', 'Change camera'],
  ['Create', 'Back', 'City map'],
  ['D-pad ← →', 'D-pad ← →', 'Song before, next song'],
  ['D-pad ↓', 'D-pad ↓', 'Horn, as long as you hold it'],
  ['D-pad ↑', 'D-pad ↑', 'Flash the headlamps. Hold: full beam on or off'],
  ['Hold L3', 'Hold LS', 'Back on the road'],
  ['Touchpad', '', 'Handling of the car'],
  ['Options', 'Start', 'Pause'],
];
export const KEYS = [
  ['W A S D', 'Drive and steer, or the arrows'],
  ['W + S', 'Rev the engine, standing still'],
  ['F or J', 'Drift, as long as you hold it'],
  ['Space', 'Handbrake'],
  ['Shift', 'Nitrous'],
  ['E', 'Gear up, with the manual gearbox'],
  ['Q', 'Gear down, with the manual gearbox'],
  ['Drag', 'Look around, with the mouse'],
  ['B', 'Look back'],
  ['C', 'Change camera'],
  ['Tab', 'City map'],
  ['H', 'Horn, as long as you hold it'],
  ['L', 'Flash the headlamps. Hold: full beam on or off'],
  ['G', 'Handling of the car'],
  ['R', 'Back on the road'],
  [', and .', 'Song before, next song'],
  ['M', 'Sound on and off'],
  ['Esc', 'Pause'],
];
export const THUMBS = [
  ['Left thumb', 'Slide to steer, from wherever it lands'],
  ['Right thumb', 'Go, Brake, Drift, Nitro. It slides from one to the next'],
  ['Drift', 'Lasts as long as you hold it. With the left thumb fully over, a slow car turns round'],
  ['+ and −', 'Gear up and down, with the manual gearbox'],
  ['Above the pedals', 'Drag to look around'],
  ['Beside the round map', 'Song before, next song'],
  ['Round map', 'Tap for the city map'],
  ['Below the map', 'Horn. Headlamps: tap to flash, hold for full beam'],
];
const kbd = (k) => `<kbd>${k}</kbd>`;
// kind: 'sony', 'other', 'keys' or 'touch'
export const table = (kind) =>
  (kind === 'touch'
    ? THUMBS
    : kind === 'keys'
      ? KEYS
      : PAD.map(([a, b, t]) => [kind === 'sony' ? a : b, t]).filter(([k]) => k)
  )
    .map(([k, t]) => `<div>${kbd(k)}<span>${t}</span></div>`)
    .join('');
export const reminder = (kind) =>
  kind === 'touch'
    ? ''
    : (kind === 'keys'
        ? [
            ['W A S D', 'drive'],
            ['F or J', 'drift'],
            ['Shift', 'nitrous'],
            ['Tab', 'map'],
            ['Esc', 'pause'],
          ]
        : [
            [0, 'steer', 'L stick', 'L stick'],
            [0, 'go', 'R2', 'RT'],
            [0, 'brake', 'L2', 'LT'],
            [0, 'drift', CIRCLE, 'B'],
            [0, 'nitrous', CROSS, 'A'],
          ].map(([, t, a, b]) => [kind === 'sony' ? a : b, t])
      )
        .map(([k, t]) => `<span>${kbd(k)} ${t}</span>`)
        .join(' ');
// Hints in the menus: what each screen offers, by name
const HINTS = {
  choose: [CROSS, 'A', 'Enter', 'Choose'],
  change: ['← →', '← →', '← →', 'Change'],
  back: [CIRCLE, 'B', 'Esc', 'Back'],
  tabs: ['L1 R1', 'LB RB', 'Q E', 'Tabs'],
  cars: ['L1 R1', 'LB RB', 'Q E', 'Car'],
  areas: ['L1 R1', 'LB RB', 'Q E', 'Part of the city'],
  zoom: ['L2 R2', 'LT RT', '+ −', 'Zoom'],
  me: [TRIANGLE, 'Y', '', 'My car'],
  turn: ['R stick', 'R stick', 'Drag', 'Look around'],
  map: ['Create', 'Back', '', 'City map'],
};
export const hints = (names, kind) =>
  names
    .map((n) => HINTS[n])
    .map((h) => [h[{ sony: 0, other: 1, keys: 2 }[kind]], h[3]])
    .filter(([k]) => k)
    .map(([k, t]) => `<span>${kbd(k)} ${t}</span>`)
    .join(' ');
