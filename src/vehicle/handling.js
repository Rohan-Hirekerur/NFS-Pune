// The two ways to drive, and how each car can be set up for them. What a setting does to the car is worked out in `prepare` of arcade.js and real.js.
// Free roam lets the player choose; a race will always run on one of the two, so that times can be compared.
export const MODES = [
  ['arcade', 'Arcade', 'बिनधास्त. Grips hard, slides when told to, forgives the rest'],
  ['real', 'Realistic', 'जपून. Weight, wet tyres, and nobody to blame but yourself'],
];
// Settings from -5 to 5 are kept as whole numbers; the models read them as shares from -1 to 1. 0 is how the car was built.
export const CONTROLS = [
  {
    id: 'balance',
    name: 'Grip or drift',
    ends: ['पकड', 'घसरगुंडी'],
    text: ['Holds the line', 'As it was built', 'Lets go of the line'],
  },
  { id: 'steering', name: 'Steering', ends: ['शांत', 'चपळ'], text: ['Calm hands', 'As it was built', 'Quick hands'] },
  {
    id: 'downforce',
    name: 'Downforce',
    ends: ['कमी', 'जास्त'],
    text: ['Faster on the straight', 'As it was built', 'Sticks in fast bends'],
  },
  {
    id: 'gearbox',
    name: 'Gearbox',
    options: [
      ['auto', 'Automatic', 'Changes by itself'],
      ['manual', 'Manual', 'Waits for you, even at the red line'],
    ],
  },
  {
    id: 'traction',
    name: 'Traction control',
    options: [
      ['off', 'Off', 'The right foot decides'],
      ['sport', 'Sport', 'Lets the wheels spin a little'],
      ['on', 'On', 'No wheelspin'],
    ],
  },
  {
    id: 'stability',
    name: 'Stability control',
    options: [
      ['off', 'Off', 'Catch it yourself'],
      ['on', 'On', 'Catches the car before it spins'],
    ],
  },
  {
    id: 'entry',
    only: 'arcade',
    name: 'A drift starts with',
    options: [
      ['handbrake', 'Buttons', 'Only the drift button and the handbrake break the grip'],
      ['brake', 'Brake tap', 'Tap the brake while turning. The two buttons still work'],
      ['gas', 'Gas tap', 'Let go and press again while turning. The two buttons still work'],
      ['both', 'Either', 'A tap on the brake or on the gas while turning'],
    ],
  },
  {
    id: 'abs',
    only: 'real',
    name: 'ABS',
    options: [
      ['off', 'Off', 'Press too hard and the wheels lock'],
      ['on', 'On', 'Steers while braking'],
    ],
  },
];
export const RANGE = 5;
// How a car is set up when nobody has touched it. A car may bring its own (`tune` in cars.js).
export const STOCK = Object.freeze({
  balance: 0,
  steering: 0,
  downforce: 0,
  gearbox: 'auto',
  traction: 'on',
  stability: 'on',
  entry: 'handbrake',
  abs: 'on',
});
// Takes over what makes sense from `own`, everything else from the car
export function setting(car, own = {}) {
  const s = { ...STOCK, ...car?.tune };
  for (const c of CONTROLS) {
    const v = own?.[c.id];
    if (c.options ? c.options.some((o) => o[0] === v) : Number.isInteger(v) && Math.abs(v) <= RANGE) s[c.id] = v;
  }
  return s;
}
export const shown = (mode) => CONTROLS.filter((c) => !c.only || c.only === mode);
export const wordOf = (c, v) => (c.options ? c.options.find((o) => o[0] === v)[2] : c.text[Math.sign(v) + 1]);
