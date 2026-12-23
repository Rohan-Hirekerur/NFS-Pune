// Sound without a speaker: a stand-in for the browser's audio keeps every level that the game sets
import test from 'node:test';
import assert from 'node:assert/strict';
const param = () => ({
    value: 0,
    setTargetAtTime(v) {
      this.value = v;
    },
    setValueAtTime(v) {
      this.value = v;
    },
    exponentialRampToValueAtTime() {},
  }),
  noises = [];
const node = (o = {}) => ({
  to: [],
  connect(n) {
    this.to.push(n);
    n.from = this;
  },
  start() {},
  stop() {},
  ...o,
});
globalThis.AudioContext = class {
  currentTime = 0;
  sampleRate = 8000;
  destination = node();
  createGain() {
    return node({ gain: param() });
  }
  createDynamicsCompressor() {
    return node();
  }
  createWaveShaper() {
    return node();
  }
  createOscillator() {
    return node({ frequency: param() });
  }
  createBiquadFilter() {
    return node({ frequency: param(), Q: param() });
  }
  createBuffer(c, n) {
    return { getChannelData: () => new Float32Array(n) };
  }
  createBufferSource() {
    const s = node();
    noises.push(s);
    return s;
  }
};
const { Audio } = await import('../src/game/audio.js'),
  a = new Audio();
a.start();
// loudness of all noise that reaches above 2 kHz
const hiss = (o) => {
  a.update({ rpm: 6000, speed: 40, ax: 9, shift: 0, skid: [0, 0], wheelspin: 0, boosting: false, ...o }, true);
  return noises.reduce((t, s) => {
    const f = s.to[0];
    return t + (f.type === 'highpass' || f.frequency.value > 2000 ? f.to[0].gain.value : 0);
  }, 0);
};
test('accelerating does not hiss, at any speed', () => {
  for (const speed of [0, 5, 20, 40, 70]) for (const ax of [0, 4, 12]) assert.equal(hiss({ speed, ax }), 0);
});
test('nitrous still does', () => {
  assert.ok(hiss({ boosting: true }) > 0.1);
  assert.equal(hiss({}), 0);
});
test('the engine is heard while accelerating', () => {
  hiss({});
  assert.ok(a.eng.gain.value > 0.2);
});
