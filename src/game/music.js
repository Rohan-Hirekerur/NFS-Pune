// The music: one track for the menus, songs that take turns for driving. Each goes on where it stopped, so a short pause does not start the song again.
// loop: seconds that repeat, as bars × beats × 60 / tempo, or the length of a whole song. A file holds LAP more on both sides, taken from the other end of the loop, so the seam is silent even though every decoder puts a different bit of silence in front of an MP3.
// intro: seconds that are heard only once, before the part that repeats. For the menus that is a tasha alone, and the dhol that comes in
// gain: how loud the track is next to the engine when its volume is at 100%
export const LAP = 0.25,
  TRACKS = {
    menu: { file: '/music/katta.mp3', intro: 19.3548, loop: 85.1613, gain: 1.1, mr: 'कट्टा', en: 'The hangout' },
    drive: [
      { file: '/music/awaaz-yetoy-ka.mp3', loop: 169.219, gain: 1.1, mr: 'आवाज येतोय का?', en: 'Am I audible?' },
      { file: '/music/dipper-maar.mp3', loop: 137.1376, gain: 1.1, mr: 'डिपर मार', en: 'Flash your lights' },
      { file: '/music/one-to-four.mp3', loop: 139.4308, gain: 1.1, mr: 'एक ते चार बंद', en: 'Closed from one to four' },
    ],
  };
const EDGE = 0.1,
  next = (list, i) => list[(i + 1) % list.length];
export class Music {
  constructor(tracks = TRACKS) {
    this.want = 'menu';
    this.trial = '';
    this.dim = 1;
    this.level = null;
    this.songs = Object.fromEntries(
      Object.entries(tracks).map(([k, l]) => [k, [l].flat().map((t) => ({ ...t, at: LAP }))]),
    );
    this.tracks = Object.fromEntries(Object.entries(this.songs).map(([k, l]) => [k, l[0]])); // the one of each whose turn it is
  }
  // Begins with the song that follows this file, the one heard last time, or a short drive would always bring the same one.
  // heard(file): called when one of several songs starts. Before the first sound
  follow(name, file, heard) {
    const l = this.songs[name];
    this.tracks[name] = next(
      l,
      l.findIndex((t) => t.file === file),
    );
    this.heard = heard;
  }
  // c: the audio context, which exists from the player's first tap
  start(c) {
    if (this.c) return;
    this.c = c;
    this.turn();
  }
  // level: { menu, drive }, 0 to 1, with the volume of the game already in it
  tune(level) {
    this.level = level;
    this.turn();
  }
  // dim: held back behind something else, 0 to 1. The pause menu does that.
  play(name, dim = this.dim) {
    clearTimeout(this.timer);
    this.trial = '';
    this.want = name;
    this.dim = dim;
    this.turn();
  }
  // A few seconds of a track as loud as it can be heard, while its volume is being set
  sample(name, ms = 7000) {
    clearTimeout(this.timer);
    this.trial = name;
    this.turn();
    this.timer = setTimeout(() => this.play(this.want), ms);
  }
  get now() {
    return this.trial || this.want;
  }
  turn() {
    const c = this.c;
    if (!c || !this.level) return;
    for (const [name, t] of Object.entries(this.tracks)) {
      const goal = name === this.now ? this.level[name] * t.gain * (this.trial ? 1 : this.dim) : 0;
      if (goal > 0 && !t.source) this.begin(name, t);
      if (!t.source) continue;
      t.out.gain.cancelScheduledValues(c.currentTime);
      // from the beginning, a song starts with its first stroke or word, not with a fade
      const first = t.at === LAP && c.currentTime - t.since < 0.1;
      t.out.gain.setTargetAtTime(goal, c.currentTime, goal === 0 ? 0.16 : first ? 0.004 : 0.35);
      clearTimeout(t.stop);
      t.stop = goal > 0 ? 0 : setTimeout(() => this.end(t), 1100);
    }
  }
  // Fetched and decoded when it is needed first. Without its file the game is only quieter.
  load(t) {
    return (t.sound ??= fetch(t.file)
      .then((r) => {
        if (!r.ok) throw new Error(t.file);
        return r.arrayBuffer();
      })
      .then((b) => this.c.decodeAudioData(b))
      .then((b) => (t.buffer = b))
      .catch(() => null));
  }
  begin(name, t) {
    if (!t.buffer) {
      if (!t.sound)
        this.load(t).then((b) => {
          if (!b) return;
          this.turn();
          for (const other of Object.values(this.tracks)) if (!other.sound) setTimeout(() => this.load(other), 2500);
        });
      return;
    }
    const c = this.c,
      s = (t.source = c.createBufferSource());
    t.out = c.createGain();
    t.out.gain.value = 0;
    s.buffer = t.buffer;
    s.loop = this.songs[name].length === 1;
    s.loopStart = EDGE + (t.intro ?? 0);
    s.loopEnd = s.loopStart + t.loop;
    s.connect(t.out);
    t.out.connect(c.destination);
    if (s.loop) s.start(0, t.at);
    else {
      s.start(0, t.at, LAP + t.loop - t.at);
      s.onended = () => t.source === s && this.over(name, t);
      this.heard?.(t.file);
    }
    t.since = c.currentTime;
  }
  // A song has come to its end: the next one, after the breath it takes to unpack it. Unpacked, a song takes 50 MB or more, so this one is let go.
  over(name, t) {
    this.end(t);
    t.at = LAP;
    t.buffer = t.sound = null;
    this.tracks[name] = next(this.songs[name], this.songs[name].indexOf(t));
    this.turn();
  }
  end(t) {
    if (!t.source) return;
    const head = EDGE + (t.intro ?? 0),
      at = t.at + this.c.currentTime - t.since;
    t.at = at < head ? at : head + ((at - head) % t.loop);
    t.source.stop();
    t.source.disconnect();
    t.out.disconnect();
    t.source = null;
  }
}
