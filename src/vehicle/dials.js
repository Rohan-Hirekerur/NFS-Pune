// The sheet with everything on a dashboard that is printed or lit: dials, warning lamps, digits, buttons and stickers. Painted when the game starts, so it is no download
// and its letters are those of the device. tools/build-cabin.mjs only needs the places on it.
const SIZE = 1024,
  box = (x, y, w, h) => [x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE],
  FONT = '"DIN Condensed","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif-condensed,sans-serif',
  DEVA = '"Kohinoor Devanagari","Noto Sans Devanagari","Mukta",system-ui,sans-serif';
export const DIGIT = { w: 64 / SIZE, h: 96 / SIZE, x: 0, y: 384 / SIZE }, // the first one; the others follow to the right
  SIGNS = '0123456789 RD',
  SCREEN = [512, 256]; // the picture with the song, which is a sheet of its own because it changes
// name: [x, y, width, height]
const PLACE = {
  'maval rpm': [0, 0, 256, 256],
  'maval kmh': [256, 0, 256, 256],
  'retro kmh': [512, 0, 256, 256],
  'retro rpm': [768, 0, 256, 256],
  'maval nitro': [0, 256, 128, 128],
  'maval fuel': [128, 256, 128, 128],
  'maval temp': [256, 256, 128, 128],
  'retro nitro': [384, 256, 128, 128],
  'retro fuel': [512, 256, 128, 128],
  'retro temp': [640, 256, 128, 128],
  clock: [768, 256, 128, 128],
  gate: [896, 256, 128, 128],
  full: [0, 480, 64, 64],
  brake: [64, 480, 64, 64],
  tc: [128, 480, 64, 64],
  abs: [192, 480, 64, 64],
  esc: [256, 480, 64, 64],
  up: [320, 480, 64, 64],
  before: [384, 480, 64, 64],
  next: [448, 480, 64, 64],
  play: [512, 480, 64, 64],
  hazard: [576, 480, 64, 64],
  fan: [640, 480, 64, 64],
  snow: [704, 480, 64, 64],
  window: [768, 480, 64, 64],
  four: [832, 480, 64, 64],
  nos: [896, 480, 64, 64],
  kmh: [960, 480, 64, 64],
  door: [0, 544, 512, 128],
  bless: [512, 544, 512, 128],
  presets: [0, 672, 512, 64],
  slide: [512, 672, 512, 64],
};
export const cell = Object.fromEntries(Object.entries(PLACE).map(([k, b]) => [k, box(...b)]));
// Where a needle points at nothing: down on the left. From there it turns 270 degrees to the right
const START = (225 * Math.PI) / 180,
  WAY = (270 * Math.PI) / 180;

// canvas: made by the caller. tops: { maval: { kmh, rpm, red }, retro: ... }, the ends of the dials and where the red begins, in thousands of revs
export function paint(canvas, tops) {
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIZE, SIZE);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const into = (name, f) => {
      const [x, y, w, h] = PLACE[name];
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x + w / 2, y + h / 2);
      f(w, h);
      g.restore();
    },
    at = (r, f) => [r * Math.cos(START - f * WAY), -r * Math.sin(START - f * WAY)],
    bar = (f, r0, r1, wide, colour) => {
      g.strokeStyle = colour;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(...at(r0, f));
      g.lineTo(...at(r1, f));
      g.stroke();
    },
    ring = (r, a, b, wide, colour) => {
      g.strokeStyle = colour;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(0, 0, r, -START + a * WAY, -START + b * WAY);
      g.stroke();
    },
    say = (t, x, y, px, colour, weight = 700, font = FONT) => {
      g.fillStyle = colour;
      g.font = `${weight} ${px}px ${font}`;
      g.fillText(t, x, y);
    };
  // a large dial: steps with numbers, small ones in between, red from `red`
  const dial = (name, { top, step, part, red = 9e9, unit, ink, hot, disc, size, italic }) =>
    into(name, () => {
      const p = g.createRadialGradient(0, 0, 20, 0, 0, 126);
      p.addColorStop(0, disc[0]);
      p.addColorStop(1, disc[1]);
      g.fillStyle = p;
      g.beginPath();
      g.arc(0, 0, 127, 0, 7);
      g.fill();
      if (red < top) ring(113, red / top, 1, 9, hot);
      for (let v = 0; v <= top + 1e-6; v += step / part) {
        const main = Math.abs(v / step - Math.round(v / step)) < 1e-6,
          c = v >= red - 1e-6 ? hot : ink;
        bar(v / top, main ? 98 : 107, 118, main ? 5 : 2.4, c);
        if (main) {
          const [x, y] = at(80, v / top);
          g.save();
          g.translate(x, y);
          if (italic) g.transform(1, 0, -0.14, 1, 0, 0);
          say(String(Math.round(v)), 0, 2, size, c);
          g.restore();
        }
      }
      say(unit, 0, 46, 17, ink, 600);
    });
  const M = tops.maval,
    R = tops.retro,
    cool = { ink: '#e8f1ff', hot: '#ff3b2a', disc: ['#0a0f18', '#04060a'], size: 27, italic: true },
    amber = { ink: '#ffb060', hot: '#ff4326', disc: ['#0b0805', '#060403'], size: 25 };
  dial('maval rpm', { ...cool, top: M.rpm, step: 1, part: 5, red: M.red, unit: '× 1000' });
  dial('maval kmh', { ...cool, top: M.kmh, step: 40, part: 4, unit: 'km/h', size: 24 });
  dial('retro kmh', { ...amber, top: R.kmh, step: 40, part: 4, unit: 'km/h', size: 23 });
  dial('retro rpm', { ...amber, top: R.rpm, step: 1, part: 4, red: R.red, unit: '1/min × 1000' });
  for (const [k, c] of [
    ['maval', cool],
    ['retro', amber],
  ])
    for (const [what, marks] of [
      ['nitro', ['0', 'N₂O', '1']],
      ['fuel', ['0', '', '1']],
      ['temp', ['C', '', 'H']],
    ])
      // prettier-ignore
      into(`${k} ${what}`, () => {
        g.fillStyle = c.disc[1];
        g.beginPath();
        g.arc(0, 0, 63, 0, 7);
        g.fill();
        const hot = what === 'temp' ? [0.85, 1] : [0, 0.16];
        ring(54, ...hot, 6, what === 'nitro' ? '#39a8ff' : c.hot);
        for (let i = 0; i <= 8; i++) bar(i / 8, i % 4 ? 49 : 43, 59, i % 4 ? 2 : 4, c.ink);
        say(marks[0], ...at(32, 0.02), 19, c.ink);
        say(marks[2], ...at(32, 0.98), 19, c.ink);
        if (marks[1]) say(marks[1], 0, 27, 20, '#66c0ff');
        else icon(what, 0, 26, c.ink);
      });
  function icon(what, x, y, c) {
    g.save();
    g.translate(x, y);
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = 3;
    g.beginPath();
    if (what === 'fuel') {
      g.rect(-9, -10, 12, 20);
      g.moveTo(3, -2);
      g.lineTo(9, -2);
      g.lineTo(9, 7);
      g.stroke();
      g.fillRect(-7, -8, 8, 6);
    } else {
      g.moveTo(0, -11);
      g.lineTo(0, 4);
      g.moveTo(0, -8);
      g.lineTo(6, -8);
      g.moveTo(0, -3);
      g.lineTo(6, -3);
      g.stroke();
      g.beginPath();
      g.arc(0, 7, 4.5, 0, 7);
      g.fill();
    }
    g.restore();
  }
  into('clock', () => {
    g.fillStyle = '#060403';
    g.beginPath();
    g.arc(0, 0, 63, 0, 7);
    g.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.strokeStyle = '#ffb060';
      g.lineWidth = i % 3 ? 3 : 6;
      g.beginPath();
      g.moveTo(Math.cos(a) * 46, Math.sin(a) * 46);
      g.lineTo(Math.cos(a) * 57, Math.sin(a) * 57);
      g.stroke();
    }
    // five to one: closing time in Pune
    for (const [a, l, w] of [
      [(11.6 / 12) * Math.PI * 2 + 0.55 - 0.03, 27, 6],
      [(11 / 12) * Math.PI * 2, 42, 4],
    ]) {
      g.strokeStyle = '#ffd9a8';
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
      g.stroke();
    }
  });
  into('gate', () => {
    g.strokeStyle = '#e9e9e4';
    g.lineWidth = 6;
    g.beginPath();
    for (const x of [-26, 0, 26]) {
      g.moveTo(x, -24);
      g.lineTo(x, 24);
    }
    g.moveTo(-26, 0);
    g.lineTo(26, 0);
    g.stroke();
    ['1', '3', '5', '2', '4', '6'].forEach((t, i) => say(t, (i % 3) * 26 - 26, i < 3 ? -42 : 44, 27, '#e9e9e4'));
  });
  [...SIGNS].forEach((t, i) => {
    g.save();
    g.beginPath();
    g.rect(i * 64, 384, 64, 96);
    g.clip();
    g.translate(i * 64 + 32, 384 + 51);
    say(t, 0, 0, 92, '#ffffff', 700);
    g.restore();
  });
  // warning lamps, in their colours
  const stroke = (c, d, w = 5, fill) => {
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = 'round';
    const p = new Path2D(d);
    fill ? g.fill(p) : g.stroke(p);
  };
  into('full', () => {
    stroke('#3b8bff', 'M3 -17C16 -17 25 -10 25 0S16 17 3 17C-1 12 -3 6 -3 0S-1 -12 3 -17Z', 5, true);
    for (const y of [-15, -5, 5, 15]) stroke('#3b8bff', `M-25 ${y}H-9`);
  });
  into('brake', () => {
    stroke('#ff2d1a', 'M-16 0A16 16 0 1 0 16 0A16 16 0 1 0 -16 0M0 -8V2M0 8V8.500');
    stroke('#ff2d1a', 'M-19 -15A24 24 0 0 0 -19 15M19 -15A24 24 0 0 1 19 15', 4);
  });
  for (const [k, t] of [['tc', 'TC'], ['abs', 'ABS'], ['esc', 'ESC']]) into(k, () => {
    stroke('#ffab1f', 'M-24 0A24 24 0 1 0 24 0A24 24 0 1 0 -24 0', 4);
    say(t, 0, 2, t.length > 2 ? 24 : 30, '#ffab1f');
  }); // prettier-ignore
  into('up', () => stroke('#38ff5a', 'M0 -22L20 2H8V22H-8V2H-20Z', 4, true));
  into('before', () => stroke('#eef4ff', 'M-16 -14V14M16 -14V14L-10 0Z', 5, false));
  into('next', () => stroke('#eef4ff', 'M16 -14V14M-16 -14V14L10 0Z', 5, false));
  into('play', () => stroke('#eef4ff', 'M-11 -15V15L16 0Z', 5, true));
  into('hazard', () => stroke('#ff3b2a', 'M0 -20L22 17H-22ZM0 -6L10 11H-10Z', 4));
  into('fan', () => stroke('#dfe8f5', 'M0 0C-4 -22 16 -22 10 -8C24 -2 14 16 0 0M0 0C4 22 -16 22 -10 8C-24 2 -14 -16 0 0', 4)); // prettier-ignore
  into('snow', () => stroke('#8fd0ff', 'M0 -22V22M-19 -11L19 11M19 -11L-19 11', 4));
  into('window', () => stroke('#dfe8f5', 'M-20 -16H20V16H-20ZM-20 2H20M0 -10V-2', 4));
  into('four', () => say('४×४', 0, 2, 30, '#dfe8f5', 700, DEVA));
  into('nos', () => {
    g.fillStyle = '#b8000c';
    g.fillRect(-32, -32, 64, 64);
    say('N₂O', 0, 2, 30, '#ffffff', 800);
  });
  into('kmh', () => say('km/h', 0, 0, 26, '#cfdcf0', 600));
  // stickers. Taxis and rickshaws carry such lines on their doors; this one is a Punekar's
  into('door', (w, h) => {
    g.fillStyle = '#e9c22b';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = '#1b1406';
    g.lineWidth = 6;
    g.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
    say('दार हळू लावा.', 0, -22, 50, '#1b1406', 700, DEVA);
    say('गाडी आहे, फ्रिज नाही.', 0, 32, 38, '#1b1406', 600, DEVA);
  });
  into('bless', (w, h) => {
    g.fillStyle = '#a30d12';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = '#f3c63d';
    g.lineWidth = 5;
    g.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
    say('आई-बाबांचा आशीर्वाद', 0, -16, 50, '#f8d765', 700, DEVA);
    say('हप्ते मात्र माझे', 0, 36, 32, '#fff3d6', 600, DEVA);
  });
  into('presets', (w) => {
    ['1', '2', '3', '4', '5', '6'].forEach((t, i) => say(t, -w / 2 + (i + 0.5) * (w / 6), 2, 36, '#d9ffcf', 600));
  });
  into('slide', (w) => {
    const l = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    l.addColorStop(0, '#2f7dff');
    l.addColorStop(1, '#ff4326');
    g.fillStyle = l;
    g.fillRect(-w / 2 + 14, -5, w - 28, 10);
  });
}

// The picture with the song. lcd: the narrow green one of an old radio, which shows only the first lines
export function paintSong(canvas, { mr = '', en = '', lcd = false } = {}) {
  const [W, H] = SCREEN;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const g = canvas.getContext('2d'),
    fit = (t, px, font, weight, room) => {
      do g.font = `${weight} ${px}px ${font}`;
      while (g.measureText(t).width > room && (px -= 2) > 14);
      return t;
    };
  g.textBaseline = 'middle';
  if (lcd) {
    g.fillStyle = '#04140a';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'left';
    g.fillStyle = '#7dffae';
    g.fillText(fit(mr, 62, DEVA, 700, W - 40), 20, 44);
    g.fillText(fit(en, 40, FONT, 600, W - 40), 20, 100);
    return;
  }
  const b = g.createLinearGradient(0, 0, W, H);
  b.addColorStop(0, '#0a1a33');
  b.addColorStop(1, '#22092e');
  g.fillStyle = b;
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.fillStyle = '#9fb7d8';
  g.font = `600 24px ${FONT}`;
  g.fillText('PUNE UNDERGROUND FM', 24, 28);
  g.fillStyle = '#ffffff';
  g.fillText(fit(mr, 56, DEVA, 700, W - 48), 24, 92);
  g.fillStyle = '#b9c9e2';
  g.fillText(fit(en, 32, FONT, 600, W - 48), 24, 142);
  g.fillStyle = '#26364f';
  g.fillRect(24, 176, W - 48, 6);
  g.fillStyle = '#8dff4f';
  g.fillRect(24, 176, (W - 48) * 0.36, 6);
}
