// Everything the player can choose: where to start, the car and its paint, and the settings. Kept on the device, and checked when read back, because the lists change from version to version.
import { CARS, COLOURS, carById } from '../vehicle/cars.js';
import { MODES, setting } from '../vehicle/handling.js';
import { STRENGTHS } from './trigger.js';
import { garage as store } from '../keep.js';
// How busy the streets are: share of a full rush hour
export const TRAFFIC = [
  ['quiet', 'Quiet', 0.24, 'Past midnight. The road is yours'],
  ['evening', 'Evening', 0.5, 'Queues at the signals, room to overtake'],
  ['rush', 'Rush hour', 1, 'Half past six on JM Road. You were warned'],
];
// The streets are always wet; this is about what still falls. Now and then unless the player says otherwise (the user, 26 Dec 2026)
export const DRIZZLE = [
  ['off', 'Off', 'Wet streets, dry sky'],
  ['sometimes', 'Now and then', 'Some minutes dry, then a few of fine rain'],
  ['on', 'On', 'Fine rain in the light of the lamps, and drops in the puddles'],
];
export const CAMERAS = [
  ['close', 'Close', 'Right behind the car, just over its roof'],
  ['high', 'High', 'Farther back, sees over the traffic'],
  ['bonnet', 'Bonnet', 'From the car itself'],
  ['cockpit', 'Cockpit', 'From the driver’s seat, hands on the wheel'],
];
export const COCKPIT = 3; // its number in the list
// Where the first two stand behind a car that is `tall` metres high: how far back, how high, and the height they look at 7 m ahead of the car. They go by the roof, or a tall car hides the road.
export const behind = (tall) => {
  const more = Math.max(0, tall - 1.4);
  return [
    { back: 5.5 + more * 0.8, up: tall + 0.62, aim: 0.95 + more * 0.5 },
    { back: 8.2 + more * 0.8, up: tall + 1.35, aim: 0.9 + more * 0.5 },
  ];
};
const one = (list, v, other) => (list.some((q) => q[0] === v) ? v : other),
  yes = (v, other = true) => (typeof v === 'boolean' ? v : other),
  part = (v, other) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : other);
export class Choices {
  // places: the start places of the part of the city that is loaded
  constructor(places, saved = store) {
    this.saved = saved;
    this.places = places;
    const o = saved.get();
    this.place = places.some((p) => p.id === o.place) ? o.place : places[0].id;
    this.car = CARS.some((c) => c.id === o.car) ? o.car : CARS[0].id;
    this.paints = Object.fromEntries(
      CARS.map((c) => [c.id, COLOURS[o.paints?.[c.id]] ? o.paints[c.id] : (c.colours?.[0] ?? 0)]),
    ); // every car remembers its own paint
    this.handling = one(MODES, o.handling, 'arcade');
    this.setups = Object.fromEntries(CARS.map((c) => [c.id, o.setups?.[c.id] ?? {}])); // and its own handling: only what the player moved
    this.traffic = one(TRAFFIC, o.traffic, 'evening');
    this.drizzle = one(DRIZZLE, o.drizzle, 'sometimes');
    this.camera = one(CAMERAS, o.camera, 'close');
    this.head = yes(o.head); // in the cockpit the head leans in bends and under braking
    this.sound = yes(o.sound);
    this.volume = part(o.volume, 0.8);
    this.carVolume = part(o.carVolume, 0.8);
    this.menuMusic = part(o.menuMusic, 0.7);
    this.driveMusic = part(o.driveMusic, 0.8);
    this.song = typeof o.song === 'string' ? o.song : ''; // the file of the driving song heard last
    this.shake = yes(o.shake);
    this.triggers = one(STRENGTHS, o.triggers, 'light');
    this.full = yes(o.full);
    this.updates = yes(o.updates); // ask GitHub for a newer version
  }
  set(o) {
    Object.assign(this, o);
    this.saved.set(o);
  }
  get spot() {
    return this.places.find((p) => p.id === this.place);
  }
  get density() {
    return TRAFFIC.find((q) => q[0] === this.traffic)[2];
  }
  get view() {
    return CAMERAS.findIndex((q) => q[0] === this.camera);
  }
  get colour() {
    return this.paints[this.car];
  }
  // How the chosen car is set up now, and whether the player has changed anything about it
  get setup() {
    return setting(carById(this.car), this.setups[this.car]);
  }
  get own() {
    const now = this.setup,
      built = setting(carById(this.car));
    return Object.keys(built).some((k) => built[k] !== now[k]);
  }
  // id null: everything back to how the car was built
  tune(id, v) {
    this.set({ setups: { ...this.setups, [this.car]: id ? { ...this.setups[this.car], [id]: v } : {} } });
  }
  get paint() {
    return this.paintOf(this.car);
  }
  paintOf(car) {
    return COLOURS[this.paints[car]][1];
  }
}
