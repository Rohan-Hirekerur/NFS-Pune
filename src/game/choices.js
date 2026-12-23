// Everything the player can choose: where to start, the car and its paint, and the settings. Kept on the device, and checked when read back, because the lists change from version to version.
import { CARS, COLOURS } from '../vehicle/cars.js';
import { garage as store } from '../keep.js';
// How busy the streets are: share of a full rush hour
export const TRAFFIC = [
  ['quiet', 'Quiet', 0.24, 'Past midnight. The road is yours'],
  ['evening', 'Evening', 0.5, 'Queues at the signals, room to overtake'],
  ['rush', 'Rush hour', 1, 'Half past six on JM Road. You were warned'],
];
export const CAMERAS = [
  ['close', 'Close', 'Low, right behind the car'],
  ['high', 'High', 'Farther back, sees over the traffic'],
  ['bonnet', 'Bonnet', 'From the car itself'],
];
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
    this.traffic = one(TRAFFIC, o.traffic, 'evening');
    this.camera = one(CAMERAS, o.camera, 'close');
    this.sound = yes(o.sound);
    this.volume = part(o.volume, 0.8);
    this.menuMusic = part(o.menuMusic, 0.7);
    this.driveMusic = part(o.driveMusic, 0.8);
    this.shake = yes(o.shake);
    this.full = yes(o.full);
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
  get paint() {
    return COLOURS[this.colour][1];
  }
}
