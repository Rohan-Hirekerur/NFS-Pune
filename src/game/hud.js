// Menu, driving display, round map, full city map and pause screen. Plain DOM, SVG and 2D canvas, so it stays responsive while shaders compile.
import { LIGHT, WEBGL, TOUCH, setQuality } from '../quality.js';
import { CARS } from '../vehicle/cars.js';

export const COLOURS = [['Monsoon blue', 0x1d4dff], ['Kumkum red', 0xb80a12], ['Haldi yellow', 0xf0a500], ['Neon lime', 0x59d400], ['Paithani purple', 0x5d12b8], ['Basalt black', 0x08090b], ['Pearl white', 0xd9dde2]];
// Start points, in the left lane and facing the legal direction. h: forward is (cos h, sin h) in (x, z).
export const PLACES = [
  { id: 'goodluck', mr: 'गुडलक चौक', en: 'Goodluck Chowk', line: 'Bun maska at Cafe Best Luck, then a red light', x: -481.8, z: 404.2, h: -1.804 },
  { id: 'fcroad', mr: 'फर्ग्युसन रस्ता', en: 'FC Road', line: 'Dosa queues at Vaijayanti, college gate ahead', x: -557.8, z: -59.4, h: -1.678 },
  { id: 'balgandharva', mr: 'बालगंधर्व', en: 'Balgandharva', line: 'JM Road, and the third bell has already rung', x: 231.6, z: -306.2, h: 2.081 },
  { id: 'sambhaji', mr: 'संभाजी उद्यान', en: 'Sambhaji Park', line: 'Halfway down JM Road, under the old trees', x: 27.7, z: -43.7, h: 2.231 },
  { id: 'deccan', mr: 'डेक्कन', en: 'Deccan', line: 'Where JM Road ends and FC Road begins', x: -433.6, z: 603.4, h: -1.822 },
  { id: 'ghole', mr: 'घोले रस्ता', en: 'Ghole Road', line: 'The shortcut everyone takes from FC to JM', x: -120.4, z: -383.9, h: 0.324 },
  { id: 'chaturshringi', mr: 'चतुःशृंगी रस्ता', en: 'Chaturshringi end', line: 'Top of FC Road, turn right for Shivajinagar', x: -470.3, z: -641.8, h: -1.175 },
  { id: 'shivajinagar', mr: 'शिवाजीनगर', en: 'Shivajinagar', line: 'All of JM Road in front of you', x: 492.6, z: -720.8, h: 2.197 },
  { id: 'apte', mr: 'आपटे रस्ता', en: 'Apte Road', line: 'Quiet lanes, old wadas, parked scooters', x: -302.2, z: 71.2, h: -1.218 },
];
// Extra credit lines. Same shape as the credits files: 'name — author — licence — source URL — what was changed'
export const CREDITS = [
  "Low Poly Car - BMW E30 1985 White — ROH3D — CC BY 4.0 — https://sketchfab.com/3d-models/9dea494b447e442fafbddfc7eccbf158 — base of the Dakkhan 88: body re-meshed, badges, lettering, plates and maker’s grille removed, new grille and lamps",
  "Autorickshaw1 — IanWhittaker — CC BY 4.0 — https://sketchfab.com/3d-models/51e82b5a013e4eb182a5ba69cef13b5a — recoloured black with yellow hood, lamps, plate and driver added, simplified",
  "Generic Town Bus — own.guest — CC BY 4.0 — https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd — lettering removed, repainted, painted windows, Marathi route board, lamps, simplified",
  "Hindustan Ambassador — rSquare — CC BY 4.0 — https://sketchfab.com/3d-models/a84ef7126b2b43adb7b4b28a4d42e5fb — paint made neutral, plates, simplified",
  "Italian compact car - Low poly model — Daniel Zhabotinsky — CC BY 4.0 — https://sketchfab.com/3d-models/1fc5596cd7124e4ebb2e23b1d4439fc6 — paint made neutral, plates, simplified",
  "Generic sedan 1983 - Low poly model — Daniel Zhabotinsky — CC BY 4.0 — https://sketchfab.com/3d-models/eea2763894544966b76463b0923266c0 — paint made neutral, plates, simplified",
  "Generic sedan 2010 - Low poly model — Daniel Zhabotinsky — CC BY 4.0 — https://sketchfab.com/3d-models/7fd6e15785fa4aa9bfd6e31eb7c97ba6 — paint made neutral, plates, simplified",
  "Modern Hatchback - Low Poly model — Daniel Zhabotinsky — CC BY 4.0 — https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd — interior removed, paint made neutral, plates, simplified",
  "Stylized Suzuki Alto Works — EddyNL — CC BY 4.0 — https://sketchfab.com/3d-models/467f2e28ff334919879841216766903b — repainted without badges, plates, simplified",
  "Light Commercial Truck '07- Low poly model — Daniel Zhabotinsky — CC BY 4.0 — https://sketchfab.com/3d-models/3be03b6a43aa41898c9ca806b8787052 — repainted, Marathi lettering and plates added, simplified",
  "Japanese Mini Truck — chirag.swamy.1993 — CC BY 4.0 — https://sketchfab.com/3d-models/d5d938791b30473498507ade5ad92066 — plate repainted, paint made neutral, simplified",
  "Old Scooter — Nadia Ribitis — CC BY 4.0 — https://sketchfab.com/3d-models/5e9b5072b2224ba982366490ad5f31d9 — ground disc, flowers, badges and plate removed, paint made neutral, simplified, rider added",
  "MOPED Derbi DS-50 Scooter — Scanamatics — CC BY 4.0 — https://sketchfab.com/3d-models/5e3ba0954ffc4a8f853c86cb7fdaa91b — marks painted over, paint made neutral, lamps, mirror stalk and plate added, simplified",
  "pulsar 135 ls — e-restrepo1114 — CC BY 4.0 — https://sketchfab.com/3d-models/36d04d99171e4d59b540c25d8650dbd5 — recoloured, name and marks painted over, plate added, simplified, rider added",
  "Classic Motorcycle — Mora — CC BY 4.0 — https://sketchfab.com/3d-models/4b76c94d593b4dc297d91c5c545193da — recoloured, plate added, simplified, rider added",
  "Bhelpuri Shop By Ajay |indian local shop — AJ_AY — CC BY 4.0 — https://sketchfab.com/3d-models/b8449c559da9434fbcdfcfcc92a5a082 — all lettering repainted in Marathi, lamp added, simplified",
  "Indian street food cart and vendor — Mrinal Kukreti — CC BY 4.0 — https://sketchfab.com/3d-models/c2106d6c043f486c8f17275c315326d8 — vendor, pole, wires and carpet removed, banner repainted in Marathi, bulb added, simplified",
  "Bus stop — Mentalist — CC BY 4.0 — https://sketchfab.com/3d-models/f0e7ff79b95d461bb69f5e927b5db062 — floor and bin removed, invented advert, simplified",
  "Indian Post Box — Geeky_ — CC BY 4.0 — https://sketchfab.com/3d-models/59fba50057104b9c9322e4827813ab05 — simplified",
  "Classic Park Bench (Low Poly) — Berk Gedik — CC BY 4.0 — https://sketchfab.com/3d-models/01a5b64427984632bb44242da3813bb1 — simplified",
  "Dog — Yury Misiyuk — CC BY 4.0 — https://sketchfab.com/3d-models/a89b49b3d9c647a8805d8d5287f47f48 — coloured as a street dog, simplified",
  "Cow — Josué Boisvert — CC BY 4.0 — https://sketchfab.com/3d-models/99d333e3b4e4470a8d7d38436489c001 — simplified",
  "Coconut Tree Low poly — Pixel_Monster — CC BY 4.0 — https://sketchfab.com/3d-models/8c5d6b661b2f4c37834d87cd187eb907 — only the trunk kept, new fronds and coconuts modelled",
  "Petrol Station Bowser — sixpence — CC BY 4.0 — https://sketchfab.com/3d-models/2e0a62feaaa1437b80883571ebc4780e — logo and lettering repainted, simplified",
  "Plastic Water Tank — Akshat — CC BY 4.0 — https://sketchfab.com/3d-models/b4de261f3ad94b1c8d91070fbdca3d08 — simplified",
  "air conditioner — altncaglar — CC BY 4.0 — https://sketchfab.com/3d-models/54c589e52a8e4809866c8c97b7584e4d — only its front and side pictures, on a new simple model",
  "Rusty House Satellite Dish — TomasKiniulis — CC BY 4.0 — https://sketchfab.com/3d-models/929f056abe02416da19d7b1aa805d235 — rust turned grey, simplified",
  "Barrier & Traffic Cone Pack — Sabri Ayeş — CC BY 4.0 — https://sketchfab.com/3d-models/23c4dfca76a24bf0b21894847867af2a — two pieces taken out, simplified",
  "Low Poly People Free Sample Pack — Denys Almaral — CC BY 4.0 — https://sketchfab.com/3d-models/f2616c6a06c44841bf1ddf5e9486571e — six figures taken out, one posed walking, recoloured, saree and kurta modelled, smoothed, simplified",
  "Mannequin Female — sketchpunk — CC BY 4.0 — https://sketchfab.com/3d-models/5e9898a1ac2048d89fbcdfdb55f8c6b0 — recoloured plain, dressed, rendered to an image",
  "Blue Sneaker — meerschaumdigital — CC BY 4.0 — https://sketchfab.com/3d-models/75c97069e89c4d84ab36922b77a97678 — tinted, rendered to an image",
  "Sneaker — meerschaumdigital — CC BY 4.0 — https://sketchfab.com/3d-models/647fc7d0e3ea47d0a9c325060831ab0c — tinted, rendered to an image",
  "Creative Commons Sandals — rafuq — CC BY 4.0 — https://sketchfab.com/3d-models/af3c587256c146baa928c71ffe9eff77 — tinted, rendered to an image",
  "Shop interiors, utility box and chairs — Poly Haven artists — CC0 — https://polyhaven.com — rendered to pictures or simplified",
  "Lettering — Ek Type, Indian Type Foundry, Catherine Leigh Schmidt and other Google Fonts authors — SIL OFL 1.1 — https://fonts.google.com — drawn into textures, no font files included",
];
// Marathi for roads whose map entry only has English
export const MR = { 'Prabhat Path': 'प्रभात पथ', 'Aravind Ranade Path': 'अरविंद रानडे पथ', 'Sqn Ldr Sureshchandra Bhagwat Marg': 'सुरेशचंद्र भागवत मार्ग', 'Shivaji Road': 'शिवाजी रस्ता', 'Maharshi Vitthal Ramji Shinde Bridge': 'महर्षी विठ्ठल रामजी शिंदे पूल', 'Jagannath Kaniram Kasat Path': 'जगन्नाथ कनीराम कासट पथ', 'Gopal Ganesh Agarkar Path': 'गोपाळ गणेश आगरकर पथ', 'Annasaheb Aavate Path': 'अण्णासाहेब आवटे पथ', 'Baburao Baloba Bahirat (Patil) Path': 'बाबूराव बाळोबा बहिरट पथ', 'Deccan Gymkhana Road': 'डेक्कन जिमखाना रस्ता', 'Lane 3': 'गल्ली क्र. ३', 'Appasaheb Shinde Path': 'अप्पासाहेब शिंदे पथ', 'Manohar Mahadev More Path': 'मनोहर महादेव मोरे पथ', 'Keshav Ramchandra Kanitkar Path': 'केशव रामचंद्र कानिटकर पथ', 'Baba Maharaj Sahasrabuddhe Path': 'बाबा महाराज सहस्रबुद्धे पथ', 'Kushabhau Jejurikar Road': 'कुशाभाऊ जेजुरीकर रस्ता', 'Sitaram Laxman Kanase Path': 'सीताराम लक्ष्मण कणसे पथ', 'Mamasaheb Pradhan Marg': 'मामासाहेब प्रधान मार्ग', 'Gokhale Road': 'गोखले रस्ता', 'Dr. Rajendra Prasad Path': 'डॉ. राजेंद्र प्रसाद पथ', 'Tatyasaheb Talim Path': 'तात्यासाहेब तालीम पथ', 'Baburao Tangewale Path': 'बाबूराव टांगेवाले पथ', 'Dhondiba Gunaji Bane Path': 'धोंडिबा गुणाजी बने पथ', 'Anna Saheb Apte Path': 'अण्णासाहेब आपटे पथ', 'Sadguru Morya Gosavi Underpass': 'मोरया गोसावी भुयारी मार्ग', 'Off FC Road': 'फर्ग्युसन रस्ता गल्ली', 'Deccan PMPML Bus Stand Road': 'डेक्कन बस स्थानक रस्ता', 'Riverside Road': 'नदीकाठ रस्ता', ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`Deccan Bus Stop Lane ${n}`, `डेक्कन बस स्टॉप गल्ली ${'०१२३४५'[n]}`])) };
const marathi = ([mr, en]) => (/[ऀ-ॿ]/.test(mr ?? '') ? mr : MR[en] ?? '');

const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), calm = matchMedia('(prefers-reduced-motion: reduce)'), hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
const A0 = 215, A1 = -35, arc = (r, a, b) => { const p = (d) => [100 + r * Math.cos((d * Math.PI) / 180), 100 - r * Math.sin((d * Math.PI) / 180)], [x0, y0] = p(a), [x1, y1] = p(b); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(a - b) > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const store = { get: () => { try { return JSON.parse(localStorage.getItem('garage')) ?? {}; } catch { return {}; } }, set: (v) => { try { localStorage.setItem('garage', JSON.stringify(v)); } catch { /* private window: choices last until the page closes */ } } };
const FONT = '"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif-condensed,"Kohinoor Devanagari","Noto Sans Devanagari",system-ui,sans-serif';

// --- the city as line art, shared by the round map and the full one
const HERITAGE = '#ffc861', KINDS = { // glyphs on a 24 px grid
  pump: ['पेट्रोल पंप', '#ff7a5c', 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15zM7 6.5v4h5v-4zM15 9.5h1.2v6.3a2 2 0 0 0 4 0V9l-3-3-1 1 1.6 1.7v7.1a.6.6 0 0 1-1.2 0V8.2H15z'],
  statue: ['संभाजी महाराज पुतळा', HERITAGE, 'M12 3a2.4 2.4 0 1 1 0 4.8A2.4 2.4 0 0 1 12 3zM8.4 15l1.1-6.4h5l1.1 6.4zM6 16h12v4.5H6z'],
  temple: ['जंगली महाराज मंदिर', HERITAGE, 'M12 2l1 3c3 2.4 4 5.4 4 9H7c0-3.600 1-6.600 4-9zM5 15h14v2H5zM6.500 17.500h3.500V21H6.500zM14 17.500h3.500V21H14z'],
  cave: ['पाताळेश्वर लेणी', HERITAGE, 'M3 20v-8a9 8 0 0 1 18 0v8h-3.500v-7h-2v7h-2.500v-7h-2v7H8.500v-7h-2v7z'],
  shrine: ['ज्ञानेश्वर पादुका', HERITAGE, 'M12 3a5.500 5.500 0 0 1 5 6H7a5.500 5.500 0 0 1 5-6zM7.500 10h9v8h-9zM5 19h14v2H5z'],
  balgandharva: ['बालगंधर्व रंगमंदिर', '#cf9bff', 'M4 4h16v3.500H4zM4.500 8.500H9c0 5-1.500 8.500-4.500 10.500zM19.500 8.500H15c0 5 1.500 8.500 4.500 10.500zM8.500 18h7v2.500h-7z'],
  fcgate: ['फर्ग्युसन महाविद्यालय', '#7cc0ff', 'M12 4l10 5-10 5L2 9zM6 12.500l6 3 6-3v4c-3.500 2.700-8.500 2.700-12 0z'],
  fergusson: ['मुख्य इमारत', HERITAGE, 'M12 3 2 8v2h20V8L12 3ZM4 11h2.5v7H4v-7Zm4.5 0H11v7H8.5v-7Zm4.5 0h2.5v7H13v-7Zm4.5 0H20v7h-2.5v-7ZM2 19h20v2H2v-2Z'],
  station: ['मेट्रो स्थानक', '#b58cff', 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-2.5l-1.3-2H8.800L7.5 21H5l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-1 4v5h12V7H6Zm2 6.5a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Zm8 0a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Z'],
  busstand: ['डेक्कन बसस्थानक', '#ff8f7a', 'M5 4h14a2 2 0 0 1 2 2v11h-2v2.5h-3V17H8v2.5H5V17H3V6a2 2 0 0 1 2-2Zm0 3v5h14V7H5Zm1.5 6.5a1.200 1.200 0 1 0 0 2.4 1.200 1.200 0 0 0 0-2.4Zm11 0a1.200 1.200 0 1 0 0 2.4 1.200 1.200 0 0 0 0-2.4Z'],
  postoffice: ['टपाल कार्यालय', '#ff8f7a', 'M3 5h18v14H3V5Zm2.5 2 6.5 5 6.5-5h-13ZM5 9v8h14V9l-7 5.5L5 9Z'],
  tukaram: ['तुकाराम पादुका मंदिर', HERITAGE, 'M12 2l4 7h-1v3h3v8H6v-8h3V9H8l4-7Zm-1 11v7h2v-7h-2Z'],
};
class CityMap {
  constructor(map) {
    this.map = map; this.box = map.box; this.lines = [0, 1, 2, 3].map(() => new Path2D()); for (const r of map.roads) { const l = this.lines[clamp(r.c, 0, 3)]; l.moveTo(r.p[0], r.p[1]); for (let i = 2; i < r.p.length; i += 2) l.lineTo(r.p[i], r.p[i + 1]); }
    const P = map.play.map((p) => (Array.isArray(p) ? p : [p.x, p.z])), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); this.play = new Path2D(); P.forEach((p, i) => this.play[i ? 'lineTo' : 'moveTo'](...p)); this.play.closePath(); this.area = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    this.away = new Path2D(this.play); this.away.rect(this.box.x0 - 3e3, this.box.z0 - 3e3, 1e4, 1e4); this.bars = new Path2D(); for (const b of map.bars ?? []) { this.bars.moveTo(b.x - b.tz * b.hw, b.z + b.tx * b.hw); this.bars.lineTo(b.x + b.tz * b.hw, b.z - b.tx * b.hw); }
    this.marks = (map.landmarks ?? []).filter((l) => KINDS[l.k]); this.signals = map.signals ?? []; this.glyphs = {}; for (const [k, v] of Object.entries(KINDS)) this.glyphs[k] = new Path2D(v[2]); this.runs = this.chain(); this.shields = this.runs.filter((r) => r.shield && r.len > 60).flatMap((r) => { const n = Math.max(1, Math.round(r.len / 190)); return Array.from({ length: n }, (_, i) => { const m = (i + 0.5) / n, near = (p) => Math.min(...[...this.signals, ...this.marks].map((q) => Math.hypot(q.x - p.x, q.z - p.z))), [a, b, c] = [0, 60, -60].map((o) => this.along(r, m * r.len + o)); return { t: r.shield, ...(near(a) > 55 ? a : near(b) > near(c) ? b : c) }; }); }); // clear of the signal dots and icons
  }
  // joins the short pieces between junctions into whole roads, so that names can be written along them
  chain() {
    const out = [], by = new Map(); for (const r of this.map.roads) if (r.n >= 0) { if (!by.has(r.n)) by.set(r.n, []); by.get(r.n).push({ c: r.c, p: Array.from({ length: r.p.length / 2 }, (_, i) => [r.p[i * 2], r.p[i * 2 + 1]]) }); }
    const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (const [n, segs] of by) { const name = this.map.names[n], mr = marathi(name), shield = { 'FC Road': 'FC', 'JM Road': 'JM' }[name[1]]; while (segs.length) { const s = segs.pop(); let p = s.p, c = s.c; for (let end = 0; end < 2; end++) { for (;;) { const t = p.at(-1), d = dir(p.at(-2), t); let best = null; segs.forEach((q, i) => { for (const rev of [false, true]) { const a = rev ? [...q.p].reverse() : q.p; if (Math.hypot(a[0][0] - t[0], a[0][1] - t[1]) > 2) continue; const e = dir(a[0], a[1]), k = d[0] * e[0] + d[1] * e[1]; if (k > 0.75 && (!best || k > best.k)) best = { k, i, a }; } }); if (!best) break; c = Math.min(c, segs[best.i].c); segs.splice(best.i, 1); p = [...p, ...best.a.slice(1)]; } p = [...p].reverse(); }
      const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); out.push({ n, c, p, at, len: at.at(-1), mr, en: name[1], shield }); } }
    return out.sort((a, b) => a.c - b.c || b.len - a.len);
  }
  along(r, s) { s = clamp(s, 0, r.len); let i = 1; while (i < r.at.length - 1 && r.at[i] < s) i++; const t = (s - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1); return { x: r.p[i - 1][0] + (r.p[i][0] - r.p[i - 1][0]) * t, z: r.p[i - 1][1] + (r.p[i][1] - r.p[i - 1][1]) * t }; }
  // draws in metres; `px` is the size of one screen pixel in metres
  roads(g, px) {
    g.lineCap = g.lineJoin = 'round'; const st = (l, c, w, min) => { g.strokeStyle = c; g.lineWidth = Math.max(w, min * px); g.stroke(l); }, L = this.lines; g.fillStyle = '#10151f'; g.fill(this.play);
    st(L[3], '#3a4352', 4, 0.9); st(L[2], '#55607a', 6, 1.2); st(L[1], '#9aa5bd', 8.5, 1.9); st(L[0], 'rgba(255,150,50,.13)', 30, 9); st(L[0], 'rgba(255,150,50,.22)', 20, 6); st(L[0], '#ffd9a0', 11, 2.8);
    g.fillStyle = 'rgba(5,7,11,.72)'; g.fill(this.away, 'evenodd'); g.setLineDash([9 * px, 7 * px]); st(this.play, 'rgba(255,255,255,.26)', 0, 1); g.setLineDash([]); g.lineCap = 'butt'; st(this.bars, '#ff5139', 3, 2);
  }
  badge(g, k, x, y, r) { g.fillStyle = 'rgba(6,8,13,.86)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = KINDS[k][1]; g.lineWidth = r * 0.1; g.stroke(); g.save(); g.translate(x, y); const s = (r * 1.32) / 24; g.scale(s, s); g.translate(-12, -12); g.fillStyle = KINDS[k][1]; g.fill(this.glyphs[k], 'evenodd'); g.restore(); }
  shield(g, t, x, y, h) { const w = h * 1.55; g.fillStyle = '#ffb454'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.22); g.fill(); g.fillStyle = '#160d02'; g.font = `800 ${h * 0.82}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + h * 0.05); }
  arrow(g, x, y, a, r) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(r * 1.15, 0); g.lineTo(-r * 0.85, r * 0.78); g.lineTo(-r * 0.4, 0); g.lineTo(-r * 0.85, -r * 0.78); g.closePath(); g.lineWidth = r * 0.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(4,6,10,.9)'; g.stroke(); g.fillStyle = '#8dff4f'; g.fill(); g.restore(); }
  // Same formula as the traffic and the lamps in the street. Picks the approach that faces the way the car is going.
  lamp(s, t, fx, fz) { let k = -1, best = 0.5; for (const a of s.app) { const d = a.tx * fx + a.tz * fz; if (d > best) { best = d; k = a.k; } } if (k < 0 || t === undefined) return '#c9a24a'; const c = s.app.length * 11.5, u = ((((t + s.off) % c) - k * 11.5) + c) % c; return u < 9 ? '#54f07d' : u < 11.5 ? '#ffb43a' : '#ff4a3a'; }
}

// How busy the streets are: share of a full rush hour
export const TRAFFIC = [['quiet', 'Quiet', 0.24], ['evening', 'Evening', 0.5], ['rush', 'Rush hour', 1]];
// What the controller's buttons do. The names on PlayStation and on other controllers.
const shape = (d, n) => `<svg viewBox="0 0 12 12" role="img" aria-label="${n}"><path d="${d}"/></svg>`, PADKEYS = [['R2', 'RT', 'go'], ['L2', 'LT', 'brake'], [shape('M2 2l8 8M10 2l-8 8', 'Cross'), 'A', 'nitro'], [shape('M6 1.300a4.700 4.700 0 1 0 .01 0z', 'Circle'), 'B', 'drift'], [shape('M6 1.500l5 8.700H1z', 'Triangle'), 'Y', 'camera'], ['L1', 'LB', 'look back'], ['R stick', 'R stick', 'look'], ['Create', 'Back', 'map'], ['D-pad ↑', 'D-pad ↑', 'reset'], ['Options', 'Start', 'pause']];
const place = (p, tag, attr) => `<${tag} ${attr}><span lang="mr">${p.mr}</span><b>${p.en}</b></${tag}>`;
export class Hud {
  constructor(root, map, cb) {
    this.cb = cb; this.map = map; this.city = new CityMap(map); this.last = {}; this.at = { x: PLACES[0].x, z: PLACES[0].z, h: PLACES[0].h }; this.view = 'menu'; this.sounding = true; this.tick = 0; document.body.classList.toggle('is-touch', TOUCH);
    const old = store.get(); this.place = PLACES.some((p) => p.id === old.place) ? old.place : PLACES[0].id; this.car = CARS.some((c) => c.id === old.car) ? old.car : CARS[0].id; this.traffic = TRAFFIC.some((q) => q[0] === old.traffic) ? old.traffic : 'evening'; this.paints = Object.fromEntries(CARS.map((c) => [c.id, COLOURS[old.paints?.[c.id]] ? old.paints[c.id] : c.colours?.[0] ?? 0])); // every car remembers its own paint
    this.buildMenu(); this.buildDrive(); this.buildPause(); this.buildCity(); root.append(this.menu, this.hud, this.mini, this.pause, this.full);
    // Tab opens the map while driving. In the map it moves the focus as usual, and Escape closes the map before the game sees the key.
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const open = !this.full.hidden; if (e.code === 'Tab' && this.view === 'drive' && !open) { e.preventDefault(); if (!e.repeat) this.openMap(); } else if (open && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); e.stopImmediatePropagation(); this.closeMap(); } else if (e.code === 'Enter' && e.target.name === 'jump' && this.V.pick) this.jump(this.V.pick); else if (e.code === 'Enter' && e.target.type === 'radio' && this.view === 'menu') this.go.click(); else if (e.code === 'Escape' && this.credits.open) { this.credits.open = false; this.credits.firstElementChild.focus(); } }, true);
  }
  get density() { return TRAFFIC.find((q) => q[0] === this.traffic)[2]; } get colour() { return this.paints[this.car]; } get paint() { return COLOURS[this.colour][1]; }

  // --- menu
  buildMenu() {
    const radio = (name, v, on, body, more = '') => `<label ${more}><input type="radio" name="${name}" value="${v}" ${on ? 'checked' : ''}>${body}</label>`;
    this.menu = $(`<section class="menu"><header><h1>PUNE<span>UNDERGROUND</span></h1><p>${this.map.title ? `${this.map.title}: a first draft` : 'FC Road, JM Road and every lane between them, after the rain'}</p></header>
      <fieldset class="places"><legend>Start from</legend>${PLACES.map((p) => radio('place', p.id, p.id === this.place, `<span lang="mr">${p.mr}</span><b>${p.en}</b>`)).join('')}<p class="line" aria-live="polite"></p></fieldset>
      <footer><button class="go" disabled><span>Loading</span><em></em><i></i></button><p class="offline" role="status" hidden><i></i><span></span><button hidden>Add to home screen</button></p><p class="note" role="status"></p><p class="keys">${TOUCH ? 'Left thumb steers. Right thumb slides between Go, Brake, Drift and Nitro. Drag above them to look around.' : [['W A S D', 'or arrows'], ['Space', 'handbrake'], ['Shift', 'nitrous'], ['Tab', 'map'], ['C', 'camera'], ['Drag', 'look around'], ['B', 'look back'], ['R', 'reset'], ['M', 'sound'], ['Esc', 'pause']].map(([k, t]) => `<span><kbd>${k}</kbd> ${t}</span>`).join(' ')}</p></footer>
      <div class="garage"><fieldset class="cars"><legend>Car</legend>${CARS.map((c) => radio('car', c.id, c.id === this.car, `<b>${c.name}</b><small>${c.year ?? ''}</small><span>${c.line ?? ''}</span>`)).join('')}</fieldset><fieldset class="paint"><legend>Paint: <output></output></legend>${COLOURS.map(([n, c], i) => radio('paint', i, i === this.colour, `<i style="background:${hex(c)}"></i>`, `title="${n}" aria-label="${n}"`)).join('')}</fieldset></div>
      <div class="side"><fieldset class="gfx"><legend>Graphics</legend>${[['full', 'Full', 'Best on a strong, cool computer'], ['light', 'Light', 'Phones and warm laptops']].map(([k, n, d]) => `<label title="${d}"><input type="radio" name="gfx" value="${k}" ${(k === 'light') === LIGHT ? 'checked' : ''} ${WEBGL && k === 'full' ? 'disabled' : ''}><b>${n}</b></label>`).join('')}</fieldset><fieldset class="gfx busy"><legend>Traffic</legend>${TRAFFIC.map(([k, n]) => radio('traffic', k, k === this.traffic, `<b>${n}</b>`)).join('')}</fieldset>
      <details class="credits"><summary><span>Map data </span>© OpenStreetMap. Credits</summary><div tabindex="0" role="region" aria-label="Credits"><p>Streets, buildings and trees: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, ODbL. Building heights: Google Open Buildings 2.5D Temporal. Terrain: AWS Terrain Tiles.<br>Car: based on “Car Concept” by Eric Chadwick, Darmstadt Graphics Group, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modified. Textures and sky: Poly Haven, CC0.<br>Shop names and adverts are invented. Not affiliated with Electronic Arts.</p><ul></ul></div></details></div></section>`);
    const q = (s) => this.menu.querySelector(s); this.go = q('.go'); this.credits = q('.credits'); this.go.onclick = () => this.cb.start(this.place);
    this.keys = q('.keys'); this.keysHome = this.keys.innerHTML; const words = () => { q('.line').textContent = PLACES.find((p) => p.id === this.place).line; q('output').textContent = COLOURS[this.colour][0]; }; words();
    this.menu.addEventListener('change', ({ target: { name, value } }) => { if (name === 'gfx') { this.go.disabled = true; this.go.classList.remove('on'); this.progress(0, 'Switching'); return setQuality(value); } if (name === 'traffic') { this.traffic = value; this.cb.traffic?.(this.density); } else if (name === 'place') { this.place = value; this.cb.place?.(value); } else if (name === 'car') { this.car = value; this.menu.querySelector(`[name=paint][value="${this.colour}"]`).checked = true; this.cb.car?.(value); /* the game reads hud.paint once that car is in place */ } else { this.paints[this.car] = +value; this.cb.paint(this.paint); } words(); store.set({ place: this.place, car: this.car, paints: this.paints, traffic: this.traffic }); });
    this.menu.addEventListener('pointerdown', (e) => { if (!this.credits.contains(e.target)) this.credits.open = false; }); this.credits.addEventListener('toggle', () => { if (this.credits.open) this.credits.querySelector('ul').replaceChildren(...CREDITS.map(credit)); });
  }
  progress(f, t) { if (f > 0 && f < 1) { this.go.disabled = true; this.go.classList.remove('on'); } this.go.querySelector('i').style.transform = `scaleX(${clamp(f, 0, 1)})`; this.go.querySelector('em').textContent = f > 0 && f < 1 ? `${Math.round(f * 100)}%` : ''; if (t) this.go.querySelector('span').textContent = t; }
  ready() { this.go.disabled = false; this.progress(0, 'Drive'); this.go.classList.add('on'); if (!TOUCH && this.view === 'menu' && document.activeElement === document.body) this.go.focus({ preventScroll: true }); /* never pull the focus away from a choice being made */ }
  // A controller was picked up (kind 'sony' or 'other') or put down (''): its buttons are explained, and the thumb controls step aside
  padUsed(kind) {
    if (this.padKind === kind) return; this.padKind = kind; document.body.classList.toggle('pad-on', !!kind); const t = kind ? PADKEYS.map(([a, b, n]) => `<span><kbd>${kind === 'sony' ? a : b}</kbd> ${n}</span>`).join(' ') : ''; this.keys.innerHTML = t || this.keysHome; this.pause.querySelector('.keys').innerHTML = t;
    if (kind && this.view !== 'drive' && !document.activeElement?.closest?.('.menu,.pause,.city')) (this.view === 'pause' ? this.pause.querySelector('.first') : this.go.disabled ? this.menu.querySelector('[name=place]:checked') : this.go).focus({ preventScroll: true });
  }
  note(t) { this.menu.querySelector('.note').textContent = t; }
  // Takes what src/offline.js reports, plus its `install` and `update`. Both must run inside a tap, so they are called straight from the button.
  offline({ state, why, done = 0, total = 0, bytes = 0, size = 0, updating, installable, install, update } = {}) {
    const p = this.menu.querySelector('.offline'), b = p.querySelector('button'), part = size ? bytes / size : total ? done / total : 0, pc = `${Math.floor(clamp(part, 0, 1) * 100)}%`;
    const t = { saving: updating ? `Saving a new version… ${pc}` : `Saving for offline play… ${pc}${size ? ` of ${Math.round(size / 1e6)} MB` : ''}`, ready: 'Ready to play without internet', update: 'A new version is ready', error: why === 'space' ? 'Not enough free space for offline play' : 'Offline copy interrupted. Trying again soon', unavailable: { address: 'Offline play needs a secure (https) address', certificate: 'Offline play needs a trusted certificate', browser: 'This browser cannot store the game', file: 'Runs from this file, no internet needed' }[why] }[state] ?? '';
    const s = p.querySelector('span'), newer = state === 'update' && update; if (s.textContent !== t) s.textContent = t; p.dataset.state = t ? state : ''; b.textContent = newer ? 'Restart to update' : 'Add to home screen'; b.hidden = !(newer || (installable && install)); b.onclick = () => (newer ? update() : install()); p.hidden = !t && b.hidden;
  }

  // --- driving display
  buildDrive() {
    const ticks = Array.from({ length: 9 }, (_, i) => { const a = ((A0 + ((A1 - A0) * i) / 8) * Math.PI) / 180, c = Math.cos(a), s = -Math.sin(a); return `<line x1="${100 + c * 78}" y1="${100 + s * 78}" x2="${100 + c * 88}" y2="${100 + s * 88}" class="${i > 6 ? 'red' : ''}"/><text x="${100 + c * 66}" y="${104 + s * 66}">${i}</text>`; }).join('');
    this.hud = $(`<section class="hud" hidden><div class="msg" role="status"></div><div class="plate" role="status"><span lang="mr"></span><b></b></div><div class="slide" aria-hidden="true"><b></b><small>drift</small></div><div class="dial" aria-hidden="true"><svg viewBox="0 0 200 200"><path d="${arc(92, A0, A1)}" class="rim"/><path d="${arc(83, A0 + ((A1 - A0) * 7) / 8, A1)}" class="redzone"/>${ticks}<path d="${arc(97, A0, A1)}" class="nosbg" pathLength="100"/><path d="${arc(97, A0, A1)}" class="nos" pathLength="100"/></svg><i class="needle"></i><div class="gear">1</div><div class="speed"><b>0</b><small>km/h</small></div></div></section>`);
    this.mini = $('<button class="mini" hidden aria-label="Open the map"><canvas></canvas></button>'); this.mini.onclick = () => this.openMap(); const q = (s) => this.hud.querySelector(s); this.el = { msg: q('.msg'), plate: q('.plate'), mr: q('.plate span'), en: q('.plate b'), slide: q('.slide'), angle: q('.slide b'), nos: q('.nos'), needle: q('.needle'), speed: q('.speed b'), gear: q('.gear') };
  }
  say(t, k = '', ms = 1100) { const m = this.el.msg; m.textContent = t; m.className = `msg show ${k}`; clearTimeout(this.mt); if (ms) this.mt = setTimeout(() => (m.className = 'msg'), ms); }
  road(name) {
    if (!name) return; const e = this.el, [, en] = name, mr = marathi(name); if (en === this.lastRoad && e.plate.classList.contains('show')) return; this.lastRoad = en; clearTimeout(this.pt); const put = () => { e.mr.textContent = mr; e.mr.hidden = !mr; e.en.textContent = en; e.plate.classList.add('show'); this.pt = setTimeout(() => e.plate.classList.remove('show'), 2500); };
    if (e.plate.classList.contains('show')) { e.plate.classList.remove('show'); this.pt = setTimeout(put, 170); } else put();
  }
  set(k, v, f) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }
  // Every frame. Touches the page only where a value changed, and redraws the round map on every second frame.
  update(s) {
    const e = this.el, a = this.at; a.x = s.x; a.z = s.z; a.h = s.h;
    this.set('sp', Math.round(s.kmh), (v) => (e.speed.textContent = v)); this.set('g', s.gear, (v) => (e.gear.textContent = v)); this.set('n', Math.round(s.nitro * 100), (v) => (e.nos.style.strokeDasharray = `${v} 100`)); this.set('b', !!s.boosting, (v) => e.nos.classList.toggle('on', v)); this.set('r', Math.round(-A0 - ((A1 - A0) * clamp(s.rpm / 1000, 0, 8)) / 8), (v) => (e.needle.style.transform = `rotate(${v}deg)`));
    const d = Math.round(Math.abs(s.driftAngle ?? 0) * 57.3), sliding = d > (this.last.dr ? 8 : 14) && s.kmh > 25; this.set('dr', sliding, (v) => e.slide.classList.toggle('show', v)); if (sliding) this.set('da', d, (v) => (e.angle.textContent = `${v}°`));
    if ((this.tick ^= 1)) this.drawMini(s);
  }
  sizeMini() {
    const c = this.mini.firstElementChild, dpr = Math.min(3, devicePixelRatio || 1), css = this.mini.clientWidth || 116, k = Math.min(1.15, 0.58 * dpr), B = this.city.box; c.width = c.height = Math.round(css * dpr); let base = this.M?.base;
    if (base?.k !== k) { base = Object.assign(document.createElement('canvas'), { width: Math.ceil((B.x1 - B.x0) * k), height: Math.ceil((B.z1 - B.z0) * k), k }); const g = base.getContext('2d'); g.fillStyle = '#090c12'; g.fillRect(0, 0, base.width, base.height); g.scale(k, k); g.translate(-B.x0, -B.z0); this.city.roads(g, 2.2); } // the whole city once; each frame only copies a turned piece of it
    this.M = { g: c.getContext('2d'), n: c.width, dpr, css, range: this.M?.range ?? 140, base }; this.last.mx = undefined;
  }
  drawMini(s) {
    const M = this.M, L = this.last; if (!M) return; const want = calm.matches ? 150 : 115 + clamp(s.kmh, 0, 180) * 0.5; M.range += (want - M.range) * 0.04; const time = s.time, beat = time === undefined ? 0 : Math.floor(time * 4);
    if (L.mx !== undefined && Math.abs(L.mx - s.x) + Math.abs(L.mz - s.z) < 0.25 && Math.abs(L.mh - s.h) < 0.004 && L.beat === beat && Math.abs(want - M.range) < 0.5) return; L.mx = s.x; L.mz = s.z; L.mh = s.h; L.beat = beat;
    const { g, n, dpr, base } = M, cx = n / 2, cy = n * 0.6, k = n / 2 / M.range, B = this.city.box, th = -Math.PI / 2 - s.h, co = Math.cos(th), si = Math.sin(th), R = n / 2, C = this.city, seen = (x, z, f, pad) => { const dx = (x - s.x) * k, dz = (z - s.z) * k, px = cx + dx * co - dz * si, py = cy + dx * si + dz * co; if (Math.hypot(px - R, py - R) < R + pad) f(px, py); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#090c12'; g.fillRect(0, 0, n, n); g.translate(cx, cy); g.rotate(th); g.scale(k, k); g.drawImage(base, B.x0 - s.x, B.z0 - s.z, B.x1 - B.x0, B.z1 - B.z0); g.setTransform(1, 0, 0, 1, 0, 0);
    const u = dpr * clamp(M.css / 130, 0.9, 1.3); for (const m of C.shields) seen(m.x, m.z, (x, y) => Math.hypot(x - cx, y - cy) > 20 * u && C.shield(g, m.t, x, y, 11 * u), 14 * u); for (const m of C.marks) seen(m.x, m.z, (x, y) => C.badge(g, m.k, x, y, 8 * u), 10 * u);
    const fx = Math.cos(s.h), fz = Math.sin(s.h); for (const m of C.signals) seen(m.x, m.z, (x, y) => { g.fillStyle = 'rgba(4,6,10,.85)'; g.beginPath(); g.arc(x, y, 5 * u, 0, 7); g.fill(); g.fillStyle = C.lamp(m, time, fx, fz); g.beginPath(); g.arc(x, y, 3.3 * u, 0, 7); g.fill(); }, 6 * u);
    C.arrow(g, cx, cy, -Math.PI / 2, 8 * u); const na = th - Math.PI / 2, nr = R - 9 * u; g.fillStyle = 'rgba(6,8,13,.8)'; g.beginPath(); g.arc(R + Math.cos(na) * nr, R + Math.sin(na) * nr, 7 * u, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `800 ${10 * u}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', R + Math.cos(na) * nr, R + Math.sin(na) * nr + 0.5 * u);
  }

  // --- pause
  buildPause() {
    this.pause = $(`<section class="pause" role="dialog" aria-modal="true" aria-label="Paused" hidden><div class="acts"><h2>Paused</h2><button data-a="resume" class="first">Resume</button><button data-a="map">Map</button><button data-a="sound" aria-pressed="true">Sound on</button><button data-a="menu">Main menu</button></div><div class="jump"><h3>Change place</h3><div>${PLACES.map((p) => place(p, 'button', `data-p="${p.id}"`)).join('')}</div></div><p class="keys"></p></section>`);
    this.pause.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.p) return this.jump(b.dataset.p); const a = b.dataset.a; if (a === 'map') this.openMap(); else if (a === 'sound') { this.sound(!this.sounding); this.cb.sound?.(this.sounding); } else this.cb[a](); });
  }
  sound(on) { this.sounding = on; const b = this.pause.querySelector('[data-a=sound]'); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', on); }
  jump(id) { this.full.hidden = this.pause.hidden = true; this.pause.inert = false; this.cb.teleport(id); }
  show(which) {
    this.view = which; this.menu.hidden = which !== 'menu'; this.hud.hidden = which !== 'drive'; this.mini.hidden = which !== 'drive'; this.pause.hidden = which !== 'pause'; if (which !== 'pause') { this.full.hidden = true; this.pause.inert = false; } document.body.dataset.view = which;
    if (which === 'menu' && !this.go.disabled) this.go.focus({ preventScroll: true }); if (which === 'pause' && this.full.hidden) this.pause.querySelector('button').focus(); if (which === 'drive') { document.activeElement?.blur?.(); if (!this.M || this.M.css !== this.mini.clientWidth) this.sizeMini(); }
  }

  // --- full map
  buildCity() {
    this.full = $(`<section class="city" role="dialog" aria-modal="true" aria-label="Map of the city" hidden><canvas aria-hidden="true"></canvas><div class="pins" aria-hidden="true">${PLACES.map((p) => `<button tabindex="-1" data-p="${p.id}"><i></i><span lang="mr">${p.mr}</span></button>`).join('')}<svg class="me" viewBox="-12 -12 24 24"><path d="M10 0L-7.500 6.800L-3.500 0L-7.500 -6.800Z"/></svg></div><aside><div class="list" role="radiogroup" aria-label="Jump to">${PLACES.map((p) => `<label><input type="radio" name="jump" value="${p.id}"><span lang="mr">${p.mr}</span><b>${p.en}</b></label>`).join('')}</div><button class="there" disabled>Pick a place</button></aside><nav><button data-z="1.5" aria-label="Zoom in">+</button><button data-z="0.667" aria-label="Zoom out">−</button><button data-z="me" aria-label="Show my car"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 2l8 19-8-5-8 5z" fill="currentColor"/></svg></button><button data-z="x" class="shut">Close</button></nav></section>`);
    const f = this.full, cv = f.querySelector('canvas'), V = (this.V = { g: cv.getContext('2d'), cv, s: 0.5, x: 0, z: 0, pick: null, fingers: new Map(), pins: [...f.querySelectorAll('.pins button')], me: f.querySelector('.me'), aside: f.querySelector('aside'), there: f.querySelector('.there') });
    const pick = (id) => { V.pick = id; V.moved = false; const p = PLACES.find((q) => q.id === id); f.querySelector(`input[value=${id}]`).checked = true; V.pins.forEach((b) => b.classList.toggle('on', b.dataset.p === id)); V.there.disabled = false; V.there.textContent = `Go to ${p.en}`; this.glide(p.x, p.z); }; this.choosePlace = pick;
    f.addEventListener('change', (e) => pick(e.target.value)); f.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b === V.there) this.jump(V.pick); else if (b.dataset.p) pick(b.dataset.p); else if (b.dataset.z === 'x') this.closeMap(); else if (b.dataset.z === 'me') this.glide(this.at.x, this.at.z); else this.glide(V.x, V.z, V.s * b.dataset.z); });
    // one finger or the mouse moves the map, two fingers or the wheel zoom about the point between them
    const mid = () => { const [a, b] = [...V.fingers.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, d: 0 }; };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); V.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); V.from = mid(); cancelAnimationFrame(V.anim); });
    cv.addEventListener('pointermove', (e) => { const p = V.fingers.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; const m = mid(), o = V.from; V.x -= (m.x - o.x) / V.s; V.z -= (m.y - o.y) / V.s; if (m.d && o.d) this.zoomAt(m.x, m.y, m.d / o.d); V.from = m; this.later(); });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => { V.fingers.delete(e.pointerId); if (V.fingers.size) V.from = mid(); }); cv.addEventListener('wheel', (e) => { e.preventDefault(); cancelAnimationFrame(V.anim); this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); this.later(); }, { passive: false });
    addEventListener('resize', () => { if (this.view === 'drive') this.sizeMini(); if (!f.hidden) { this.sizeCity(); this.later(); } });
  }
  openMap() {
    if (!this.full.hidden) return; this.driving = this.view === 'drive'; this.full.hidden = false; this.pause.inert = true; if (this.driving) this.cb.pause?.(); const V = this.V, near = V.pick; this.sizeCity(); V.s = V.whole >= 0.5 ? V.whole : Math.min(0.5, V.w / 1230); V.x = this.at.x; V.z = this.at.z;
    V.pick = null; V.pins.forEach((b) => b.classList.remove('on')); if (near) this.full.querySelector(`input[value=${near}]`).checked = false; V.there.disabled = true; V.there.textContent = 'Pick a place'; this.later(); this.full.querySelector('input').focus({ preventScroll: true });
  }
  closeMap() { this.full.hidden = true; this.pause.inert = false; if (this.driving) this.cb.resume(); else this.pause.querySelector('[data-a=map]').focus(); }
  sizeCity() { const V = this.V, W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio || 1), r = V.aside.getBoundingClientRect(), A = this.city.area, beside = r.width < W * 0.6; Object.assign(V, { W, H, d, left: beside ? r.right : 0, w: beside ? W - r.right : W, h: beside ? H : r.top }); V.cv.width = W * d; V.cv.height = H * d; V.whole = Math.min((V.h - 24) / (A.z1 - A.z0), (V.w - 24) / (A.x1 - A.x0)); }
  zoomAt(px, py, f) { const V = this.V, s = clamp(V.s * f, V.whole, 3), ox = px - V.left - V.w / 2, oy = py - V.h / 2; V.x += ox / V.s - ox / s; V.z += oy / V.s - oy / s; V.s = s; }
  glide(x, z, s = this.V.s) { const V = this.V; s = clamp(s, V.whole, 3); cancelAnimationFrame(V.anim); const a = { x: V.x, z: V.z, s: V.s }, t0 = performance.now(), step = () => { const t = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / 260), e = 1 - (1 - t) ** 3; V.x = a.x + (x - a.x) * e; V.z = a.z + (z - a.z) * e; V.s = a.s * (s / a.s) ** e; this.drawCity(); if (t < 1) V.anim = requestAnimationFrame(step); }; step(); }
  // for the controller: the next place in the list, moving the map, and zooming about its middle
  stepPick(n) { const i = PLACES.findIndex((p) => p.id === this.V.pick), id = PLACES[i < 0 ? (n > 0 ? 0 : PLACES.length - 1) : (i + n + PLACES.length) % PLACES.length].id; this.choosePlace(id); this.full.querySelector(`input[value=${id}]`).closest('label').scrollIntoView({ block: 'nearest' }); }
  pan(dx, dy) { const V = this.V; V.moved = true; cancelAnimationFrame(V.anim); V.x += dx / V.s; V.z += dy / V.s; this.later(); }
  zoom(f) { const V = this.V, p = !V.moved && PLACES.find((q) => q.id === V.pick); cancelAnimationFrame(V.anim); this.zoomAt(V.left + V.w / 2, V.h / 2, f); if (p) { V.x += (p.x - V.x) * 0.15; V.z += (p.z - V.z) * 0.15; } /* towards the chosen place */ this.later(); }
  later() { const V = this.V; V.due ??= requestAnimationFrame(() => { V.due = null; if (!this.full.hidden) this.drawCity(); }); }
  drawCity() {
    const V = this.V, { g, d, s, left, w, h } = V, A = this.city.area, C = this.city, hold = (v, a, b, size) => { const half = size / 2 / s - 30 / s; return b - a < half * 2 ? (a + b) / 2 : clamp(v, a + half, b - half); }; V.x = hold(V.x, A.x0, A.x1, w); V.z = hold(V.z, A.z0, A.z1, h); const X = (x) => left + w / 2 + (x - V.x) * s, Y = (z) => h / 2 + (z - V.z) * s;
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#070a10'; g.fillRect(0, 0, V.W, V.H); g.setTransform(d * s, 0, 0, d * s, d * X(0), d * Y(0)); C.roads(g, 1 / s); g.setTransform(d, 0, 0, d, 0, 0);
    for (const m of C.signals) { g.fillStyle = '#070a10'; g.beginPath(); g.arc(X(m.x), Y(m.z), 5, 0, 7); g.fill(); g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(X(m.x), Y(m.z), 3.2, 0, 7); g.fill(); }
    if (!V.names || Math.abs(Math.log(V.namesAt / s)) > 0.1) { V.names = this.letter(s); V.namesAt = s; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.wordSpacing = '1.5px'; for (const n of V.names) { const x = X(n.x), y = Y(n.z); if (x < -150 || y < -150 || x > V.W + 150 || y > V.H + 150) continue; g.save(); g.translate(x, y); g.rotate(n.a); g.font = n.font; g.strokeStyle = 'rgba(7,10,16,.92)'; g.lineWidth = 4; g.strokeText(n.t, 0, 0); g.fillStyle = n.ink; g.fillText(n.t, 0, 0); g.restore(); }
    for (const m of C.marks) C.badge(g, m.k, X(m.x), Y(m.z), 10); V.me.style.transform = `translate(${X(this.at.x).toFixed(1)}px,${Y(this.at.z).toFixed(1)}px) rotate(${this.at.h.toFixed(3)}rad)`; V.pins.forEach((b, i) => (b.style.transform = `translate(${X(PLACES[i].x).toFixed(1)}px,${Y(PLACES[i].z).toFixed(1)}px)`));
  }
  // Chooses where names fit at this zoom. Works in map space, so names stay put while the map is dragged.
  letter(s) {
    const g = this.V.g; g.wordSpacing = '1.5px'; const C = this.city, out = [], used = new Set(), cells = (x, z, a, w, half) => { const c = []; for (let t = -w / 2; t <= w / 2; t += 9) for (const o of half > 9 ? [-half, 0, half] : [-half / 2, half / 2]) c.push(`${Math.round((x * s + Math.cos(a) * t - Math.sin(a) * o) / 11)},${Math.round((z * s + Math.sin(a) * t + Math.cos(a) * o) / 11)}`); return c; }, take = (c) => c.forEach((k) => used.add(k));
    for (const p of PLACES) take(cells(p.x + 44 / s, p.z, 0, 104, 10)); for (const m of C.marks) take(cells(m.x, m.z, 0, 22, 10)); take(cells(this.at.x, this.at.z, 0, 20, 9));
    const marks = () => { if (s < 0.75) return; g.font = `600 12px ${FONT}`; for (const m of C.marks) { const t = KINDS[m.k][0], w = g.measureText(t).width, c = cells(m.x, m.z + 19 / s, 0, w, 8); if (c.some((k) => used.has(k))) continue; take(c); out.push({ x: m.x, z: m.z + 19 / s, a: 0, t, font: g.font, ink: KINDS[m.k][1] }); } }; let done = false;
    for (const r of C.runs) { if (r.c > 1 && !done) { marks(); done = true; } const big = r.c === 0, font = `${big ? 700 : 600} ${[15, 13, 12, 11.5][r.c]}px ${FONT}`, n = Math.max(1, Math.floor((r.len * s) / (big ? 370 : 560))), gap = r.len / n; g.font = font;
      // both names where they fit, otherwise Marathi alone, otherwise the short English name of the two main roads
      slot: for (let i = 0; i < n; i++) for (const t of r.c < 2 && r.mr ? [`${r.mr}  ${r.en}`, r.mr, ...(r.shield ? [r.en] : [])] : [r.mr || r.en]) { const w = g.measureText(t).width, need = w / s; if (need > r.len * 1.08) continue;
        for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const at = (i + 0.5) * gap + (off * Math.min(gap, r.len - need * 0.9)) / 9; if (at - need / 2 < -need * 0.05 || at + need / 2 > r.len + need * 0.05) continue; const a = C.along(r, at - need / 2), b = C.along(r, at + need / 2), m = C.along(r, at), len = Math.hypot(b.x - a.x, b.z - a.z) || 1; if (Math.abs(((m.x - a.x) * (b.z - a.z) - (m.z - a.z) * (b.x - a.x)) / len) * s > 5) continue;
        let an = Math.atan2(b.z - a.z, b.x - a.x); if (an > Math.PI / 2) an -= Math.PI; else if (an <= -Math.PI / 2) an += Math.PI; const x = (a.x + b.x) / 4 + m.x / 2, z = (a.z + b.z) / 4 + m.z / 2, c = cells(x, z, an, w, 8); if (c.some((k) => used.has(k))) continue; take(c); out.push({ x, z, a: an, t, font, ink: big ? '#ffe6bf' : r.c === 1 ? '#e4e9f2' : '#aab4c6' }); continue slot; } } }
    if (!done) marks(); return out;
  }
}
// One credit line, built from text nodes so that nothing in a file name or author name can act as markup
function credit(line) {
  const li = document.createElement('li'), [name, by, licence, url, change] = line.replace(/^\s*-\s*/, '').split(/\s+—\s+/), link = (t) => Object.assign(document.createElement('a'), { href: url, textContent: t, target: '_blank', rel: 'noopener' });
  if (!/^https?:\/\//.test(url ?? '')) li.textContent = line; else li.append(link(name), ` by ${by}, ${licence}${change ? `. ${change[0].toUpperCase()}${change.slice(1)}` : ''}`); return li;
}
