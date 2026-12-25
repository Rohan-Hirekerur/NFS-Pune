// What gives way when a car hits it, and how heavy it is. One rule does the rest: the car shares its momentum with it (src/vehicle/contact.js).
// Whatever is not in here stands like a wall: trees, houses, temples, statues, the pillars of flyovers, the barricades at the edge of the map (user, 25 Dec 2026).
// kg: its weight. foot: fixed in the ground, so it tips over at its foot; everything else slides and tumbles. of: what it is made of, for the noise and what flies about
const POLE = { foot: true, of: 'pole' },
  PARKED = { kg: 900, of: 'car' },
  TWO = { kg: 110, of: 'bike' };
export const GIVES = {
  lamp: { kg: 200, ...POLE },
  signal: { kg: 200, ...POLE },
  string: { kg: 60, ...POLE }, // the thin post of a string of lights
  board: { kg: 50, foot: true, of: 'sheet' },
  busstop: { kg: 230, of: 'glass' },
  bhel: { kg: 180, of: 'wood' },
  stall: { kg: 180, of: 'wood' },
  postbox: { kg: 110, of: 'sheet' },
  dpbox: { kg: 110, of: 'sheet' },
  bench: { kg: 70, of: 'wood' },
  bin: { kg: 15, of: 'plastic' },
  ...Object.fromEntries(['scooter', 'moped', 'pulsar', 'classic'].map((k) => [k, TWO])),
  ...Object.fromEntries(['amby', 'fiat', 'retro', 'sedan', 'hatch', 'nano', 'mini'].map((k) => [k, PARKED])),
};
