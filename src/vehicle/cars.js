// The cars a player can choose. `spec` overrides SPEC in physics.js, and what a car is like in one way of driving stands in arcade.js and real.js under its id;
// `tune` is how it is set up when nobody has touched it (handling.js); `colours` are indices into the paint list, the first is the default;
// `lights` is where the headlamp beams start (x forward, y up, ±z sideways, metres); `eye` is where the bonnet camera sits (forward, up); `half` is half the car's length and width for spray, shadows and contacts.
export const COLOURS = [
  ['Monsoon blue', 0x1d4dff],
  ['Kumkum red', 0xb80a12],
  ['Haldi yellow', 0xf0a500],
  ['Neon lime', 0x59d400],
  ['Paithani purple', 0x5d12b8],
  ['Basalt black', 0x08090b],
  ['Pearl white', 0xd9dde2],
];
export const CARS = [
  {
    id: 'concept',
    name: 'Sahyadri GT',
    marathi: 'सह्याद्री',
    year: 2026,
    line: 'Wide, planted and fast',
    spec: { id: 'concept' },
    colours: [0],
    lights: { x: 1.975, y: 0.68, z: 0.68 },
    eye: [1.33, 1.21],
    half: [2.25, 1],
  },
  {
    id: 'retro',
    name: 'Dakkhan 88',
    marathi: 'दख्खन',
    year: 1988,
    line: 'Light, boxy, happiest sideways',
    tune: { entry: 'brake', traction: 'sport' },
    spec: {
      id: 'retro',
      mass: 1120,
      inertia: 1440,
      a: 1.24,
      b: 1.35,
      wheelR: 0.306,
      peakTorque: 325,
      final: 4.2,
      brake: 11800,
      drag: 0.74,
      gripF: 1.4,
      gripR: 1.43,
      radius: 0.86,
      axles: [1.3, 0, -1.3],
    },
    colours: [6],
    lights: { x: 1.95, y: 0.58, z: 0.59 },
    eye: [0.9, 1.15],
    half: [2.18, 0.86],
  },
];
export const carById = (id) => CARS.find((c) => c.id === id) ?? CARS[0];
