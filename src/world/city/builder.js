// The worker that builds the city (worker.js), as the page sees it. It reads the maps too: a map is 3 MB of text, too much for one picture in the middle of a drive.
export class Builder {
  constructor() {
    this.asked = new Map(); // parts of the city that are being opened: id -> { ok, no }
    this.hear = () => {}; // gets everything else that the worker says
    this.took = 0; // ms, how long the last map needed, for tools/phonerun.mjs
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data: d }) => {
      const a = d.open && this.asked.get(d.open);
      if (!a) return this.hear(d);
      this.asked.delete(d.open);
      if (d.error) return a.no(new Error(d.error));
      this.took = d.ms;
      a.ok({ map: d.map, land: d.land });
    };
    const stopped = (why) => {
      this.failed = `The city builder stopped: ${why}`;
      for (const { no } of this.asked.values()) no(new Error(this.failed));
      this.asked.clear();
    };
    this.worker.onerror = (e) => stopped(e.message ?? 'its file did not start');
    this.worker.onmessageerror = () => stopped('its answer could not be read');
  }
  // area: its line in public/areas/index.json. json, bin: its map as it was loaded; they are given away.
  // boards: where on its sheet the road boards, notices and hoardings are painted
  // Resolves with map, all of it that the page needs, and land, what CityMap needs of the ground
  open(area, json, bin, boards) {
    return new Promise((ok, no) => {
      if (this.failed) return no(new Error(this.failed)); // it stopped before it was asked, and would never answer
      this.asked.set(area.id, { ok, no });
      this.worker.postMessage({ open: { id: area.id, rank: area.rank, json, bin, boards } }, [json, bin]);
    });
  }
  close(id) {
    this.worker.postMessage({ close: id });
  }
  // order: [['tile', id, number], ['ground', i, j], ...]. It takes the place of the last one
  order(order) {
    this.worker.postMessage({ order });
  }
}
