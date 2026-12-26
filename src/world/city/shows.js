// Light that changes its colour while one looks at it: the tanpura bridge, and the lamps in the truss of Lakdi Pul. All of a bridge has one colour, and the next one wanders along it.
// Night photos by one person show the tanpura in blue, red, gold, teal, red and cyan within three minutes (Wikimedia Commons, 15 February 2026).
// A landmark says which show and where in it with play() in tools/landmarks/parts/o.js, its triangles become the mesh `show` (tile.js), and toneMaterial colours them.
export const SHOWS = [
  // the tanpura. Colours as bright as each other to the eye, not to the numbers
  {
    each: 24, // seconds from one colour to the next
    turn: 5, // seconds in which the next one gets from one end to the other
    colours: [
      [0.03, 0.17, 1],
      [0.86, 0.02, 0.045],
      [0.6, 0.39, 0.1],
      [0.012, 0.46, 0.42],
      [0.33, 0.11, 0.92],
      [0.7, 0.07, 0.56],
    ],
  },
  // Lakdi Pul, whose arches stay blue. Red comes back most often
  {
    each: 32,
    turn: 9,
    colours: [
      [0.95, 0.05, 0.035],
      [0.95, 0.12, 0.62],
      [0.95, 0.05, 0.035],
      [0.05, 0.75, 0.42],
      [0.9, 0.42, 0.06],
      [0.7, 0.72, 0.95],
    ],
  },
];
// What a show does at a time, in seconds: the colour that goes, the one that comes, and how far it has come, from 0 to 1
export const playing = ({ each, turn, colours }, t) => {
  const n = Math.floor(t / each),
    at = (i) => colours[((i % colours.length) + colours.length) % colours.length];
  return { from: at(n - 1), to: at(n), far: Math.min(1, (t - n * each) / turn) };
};
