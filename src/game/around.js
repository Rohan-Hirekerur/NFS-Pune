// The parts of the city around the car. One that comes near is opened long before the car can get there, and one that is far away is closed again.
export const OPEN = 1000, // metres from the car to a part at which it is opened: twelve seconds even at top speed, and it takes about two
  CLOSE = 1600, // and at which it is closed. Well beyond OPEN, so that driving to and fro opens nothing twice
  AGAIN = 20; // seconds until a part that did not come is asked for once more
const far = ({ box: b }, x, z) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
// the same from its real outline: parts wrap around each other, so their boxes overlap
const beyond = ({ play: P }, x, z) => {
  let best = 1e9,
    inside = false;
  P.forEach(([bx, bz], i) => {
    const [ax, az] = P.at(i - 1),
      ex = bx - ax,
      ez = bz - az,
      t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(ax + ex * t - x, az + ez * t - z));
    if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) inside = !inside;
  });
  return inside ? 0 : best;
};
export class Around {
  // areas: all parts of the city. most: how many may be open at the same time. load(area): fetches one and resolves with what put needs.
  // put(area, loaded): into the game, as a promise too. take(area): out of it, also when it was only loaded
  constructor({ areas, most, load, put, take }) {
    Object.assign(this, { areas, most, load, put, take });
    this.on = []; // the ones that are open
    this.coming = new Map(); // the ones on their way: area -> promise
    this.wait = new Map(); // the ones that did not come: area -> seconds until the next try
    this.last = Promise.resolve(); // one after the other
    this.at = null; // where the car is, or where it is about to be put: { here, x, z }
  }
  // Every part that can be reached from this one without a gap. Others know nothing of its borders, so they are never open together
  chain(area) {
    const l = [area];
    for (const a of l)
      for (const b of this.areas) if (!l.includes(b) && (a.joins.includes(b.id) || b.joins.includes(a.id))) l.push(b);
    return l;
  }
  // The parts that one sees from a place in this one, nearest first: the other bank of the river is a part of its own
  seen(area, x, z, r = 260) {
    return this.chain(area)
      .filter((a) => a !== area && beyond(a, x, z) < r)
      .sort((a, b) => beyond(a, x, z) - beyond(b, x, z))
      .slice(0, this.most - 1);
  }
  _fits(a) {
    const { here, x, z } = this.at;
    return a === here || (this.chain(here).includes(a) && far(a, x, z) <= CLOSE);
  }
  // Resolves when it is open, or when nobody wants it any more. Fails when it cannot be loaded
  open(area) {
    if (this.on.includes(area)) return Promise.resolve();
    if (!this.coming.has(area)) {
      const load = async () => {
        const got = await this.load(area),
          turn = this.last;
        let done;
        this.last = new Promise((r) => (done = r));
        try {
          await turn;
          if (!this._fits(area)) return this.take(area);
          this._room();
          await this.put(area, got);
          this.on.push(area);
        } finally {
          done();
        }
      };
      this.coming.set(
        area,
        load().finally(() => this.coming.delete(area)),
      );
    }
    return this.coming.get(area);
  }
  close(area) {
    this.on = this.on.filter((a) => a !== area);
    this.take(area);
  }
  // The farthest ones make room for one more. In the dark before a jump that may be the one the car is still in
  _room() {
    const { here, x, z } = this.at,
      l = this.on.filter((a) => a !== here).sort((a, b) => far(b, x, z) - far(a, x, z));
    while (this.on.length >= this.most) this.close(l.shift());
  }
  // The car has been put somewhere else: closes everything that does not go with that place
  tidy() {
    for (const a of this.on) if (!this._fits(a)) this.close(a);
  }
  // A few times a second while the car drives. One part at a time: opening the next begins when the last one is there
  update(here, x, z, dt) {
    this.at = { here, x, z };
    const gone = this.on.find((a) => !this._fits(a));
    if (gone) return this.close(gone);
    for (const [a, t] of this.wait) t > dt ? this.wait.set(a, t - dt) : this.wait.delete(a);
    if (this.coming.size) return;
    const next = this.chain(here)
      .filter((a) => !this.on.includes(a) && !this.wait.has(a) && far(a, x, z) < OPEN)
      .sort((a, b) => far(a, x, z) - far(b, x, z))[0];
    if (!next) return;
    if (this.on.length >= this.most && this.on.every((a) => a === here || far(a, x, z) <= far(next, x, z))) return;
    this.open(next).catch((e) => {
      console.warn(`${next.title} did not open: ${e.message}`);
      this.wait.set(next, AGAIN);
    }); // no network, for instance: its edge stays closed until then
  }
}
