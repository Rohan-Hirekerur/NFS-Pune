import { STREET } from './street.mjs';
// Shop names for the game. Real businesses in the map data only decide where a shop is and what it sells; what is painted on the board is invented here.
// [pattern on the real name, category, Marathi line, English line, background, ink, logo, style]
export const HEROES = [
  [/^Starbucks/i, 'cafe', 'स्टारपैसा कॉफी', 'STARPAISA COFFEE', '#0b5d3b', '#ffffff', 'star', 'sans'],
  [/^Champion$|^Nike\b/i, 'sports', 'चेक स्पोर्ट्स', 'CHECK SPORTS', '#0c0c0e', '#ffffff', 'check', 'italic'],
  [/^Adidas/i, 'sports', 'आधीदास', 'aadhidas', '#f4f4f2', '#101010', 'bars', 'lower'],
  [/^McDonald/i, 'fastfood', 'मॅकधोंडूज', "McDhondu's", '#c8102e', '#ffc72c', 'ma', 'round'],
  [/^KFC/i, 'fastfood', 'पुणेकर फ्राईड चिकन', 'PFC', '#b3001b', '#ffffff', 'pagdi', 'heavy'],
  [/^Pizza Hut/i, 'fastfood', 'पिझ्झा वाडा', 'PIZZA WADA', '#b5121b', '#ffffff', 'wada', 'round'],
  [/^Subway/i, 'fastfood', 'भुयारी मार्ग', 'BHUYARI MARG', '#0b7a3e', '#ffd21a', 'arrows', 'italic'],
  [/^Caf[eé] Coffee Day/i, 'cafe', 'कॅफे कॉफी दिवस', 'Café Coffee Divas', '#6d1f2b', '#ffffff', 'cup', 'round'],
  [/^Haldiram/i, 'sweets', 'हळदीकुंकूज', "HALDIKUNKU'S", '#d2122e', '#ffe14d', 'kunku', 'serif'],
  [/^Blue Tokai/i, 'cafe', 'निळी टोपी कॉफी', 'BLUE TOPI COFFEE', '#eef3f6', '#12507b', 'topi', 'sans'],
  [/^Mad Over/i, 'bakery', 'वडा वेडे', 'MAD OVER VADA', '#ff5a9d', '#ffffff', 'ring', 'round'],
  [/^Barbeque/i, 'restaurant', 'चुलीवर नेशन', 'CHULIVAR NATION', '#1a1512', '#ff7a1a', 'fire', 'heavy'],
  [/^Naturals/i, 'icecream', 'नैसर्गिक आईस्क्रीम', 'NAISARGIK', '#f7f3e6', '#2f7d32', 'leaf', 'serif'],
  [/^Cafe Good Luck/i, 'irani', 'कॅफे फूडलक', 'CAFE FOODLUCK', '#cc0f1c', '#ffffff', 'est', 'serif'],
  [/^Vaishali/i, 'udupi', 'वैशाखी', 'VAISHAKHI', '#f4f4f0', '#1f6b45', 'lotus', 'serif'],
  [/^Roopali/i, 'udupi', 'रूपेरी', 'ROOPERI', '#f6f2ec', '#6e1f33', 'diya', 'serif'],
  [/^Wadeshwar/i, 'udupi', 'इडलीश्वर', 'IDLISHWAR', '#fbf8f2', '#f0801c', 'idli', 'heavy'],
  [/^Chitale/i, 'sweets', 'गितळे बंधू मिठाईवाले', 'GITALE BANDHU MITHAIWALE', '#e0182a', '#ffffff', 'pot', 'serif'],
  [/^Raymond/i, 'clothes', 'राजमंड', 'RAJMOND', '#8c1119', '#ffffff', '', 'serif'],
  [/Benetton/i, 'clothes', '', 'UNITED COLOURS OF SHANIWAR', '#0a8f3c', '#ffffff', '', 'sans'],
  [/^Bata$/i, 'shoes', 'बटाटा', 'Batata', '#d1101f', '#ffffff', '', 'script'],
  [/^Blackberrys/i, 'clothes', 'जांभूळ मेन्सवेअर', 'JAMBHUL', '#1b1026', '#e9dcff', 'dots', 'sans'],
  [/^Samsonite/i, 'bags', 'सामान नाईट', 'SAMAAN NITE', '#111827', '#ffffff', 'bag', 'sans'],
  [/^Allen Solly/i, 'clothes', '', 'Anna Solly', '#f4f1ea', '#b3202a', '', 'serif'],
  [/^Louis Philippe/i, 'clothes', '', 'LOUIS PHADKE', '#14213d', '#e8d6a0', 'crest', 'serif'],
  [/^Peter England/i, 'clothes', '', 'PETH ENGLAND', '#0e2a5c', '#ffffff', '', 'serif'],
  [/^Footin/i, 'shoes', 'फुटपाथ', 'FOOTPATH', '#ff6a13', '#ffffff', 'feet', 'heavy'],
  [/^Mochi/i, 'shoes', 'मोजडी', 'MOJADI', '#f3e7d3', '#8a2b1a', '', 'script'],
  [/^Westside/i, 'clothes', 'पश्चिमेला', 'EASTSIDE', '#fbfbf9', '#111111', '', 'sans'],
  [/^Reliance Digital/i, 'electronics', 'भरवसा डिजिटल', 'BHARVASA DIGITAL', '#c4122f', '#ffffff', 'spark', 'sans'],
  [/^OnePlus/i, 'phones', 'एक वजा', '1− ONEMINUS', '#eb0028', '#ffffff', '', 'sans'],
  [/^Unicorn/i, 'phones', 'हापूस स्टोअर', 'Hapus Store', '#f5f5f7', '#1d1d1f', 'mango', 'sans'],
  [/^Lenskart/i, 'optician', 'चष्माकार्ट', 'chashmakart', '#00a19a', '#ffffff', 'specs', 'lower'],
  [
    /^My Spectz|ऑप्टिकल|^Metro Optician/i,
    'optician',
    'दूरदृष्टी चष्मे',
    'DOORDRUSHTI OPTICALS',
    '#ffffff',
    '#0a4fa8',
    'specs',
    'sans',
  ],
  [/डी मार्ट/i, 'grocery', 'ब मार्ट', 'B•Mart READY', '#0c7a43', '#ffffff', '', 'heavy'],
  [/मेडप्लस|मेडिकल|फार्मसी/i, 'medical', 'मेडगुणिले', 'MED×GUNILE', '#d71920', '#ffffff', 'cross', 'sans'],
  [/^Airtel/i, 'phones', 'हवाटेल', 'hawatel', '#e40000', '#ffffff', 'wave', 'lower'],
  [/^Gold's Gym/i, 'gym', 'सोन्याची जिम', "SONYA'S GYM", '#111111', '#ffd200', 'dumb', 'heavy'],
  [/^State Bank|^SBI/i, 'bank', 'पुणेकर स्टेट बँक', 'STATE BANK OF PUNEKARS', '#1b4da1', '#ffffff', 'key', 'sans'],
  [/^ICICI/i, 'bank', 'इडली बँक', 'IDLI Bank', '#a5281b', '#ffffff', 'idli', 'sans'],
  [/^Axis Bank/i, 'bank', 'अक्ष बँक', 'AKSHA BANK', '#97144d', '#ffffff', 'tri', 'sans'],
  [/^Yes Bank/i, 'bank', 'हो बँक', 'HO BANK', '#0b4ea2', '#ffffff', 'check', 'heavy'],
  [
    /Bank of Maharashtra|बँक ऑफ महाराष्ट्र/i,
    'bank',
    'बँक ऑफ सह्याद्री',
    'BANK OF SAHYADRI',
    '#0d5ea6',
    '#ffffff',
    'fort',
    'sans',
  ],
  [/^Kotak/i, 'bank', 'कट्टा मैत्री बँक', 'KATTA BANK', '#e4002b', '#ffffff', 'inf', 'sans'],
  [/^Canara/i, 'bank', 'किनारा बँक', 'KINARA BANK', '#0091d0', '#ffe000', 'tri', 'sans'],
  [/^Punjab National/i, 'bank', 'पुणे नॅशनल बँक', 'PUNE NATIONAL BANK', '#a20a3a', '#ffd400', 'coin', 'sans'],
  [/^Indian Overseas/i, 'bank', 'इंडियन अंडरग्राउंड बँक', 'INDIAN UNDERGROUND BANK', '#17407f', '#ffffff', 'coin', 'sans'],
  [/Bank|बँक|सोसायटी|एक्झिक्युटर/i, 'bank', 'मुठा सहकारी बँक', 'MUTHA CO-OP BANK LTD.', '#f2f5fa', '#12489c', 'coin', 'sans'],
  [/^Thomas Cook/i, 'office', 'थॉमस आचारी ट्रॅव्हल्स', 'THOMAS AACHARI TRAVELS', '#0a2f6b', '#ffd21a', 'globe', 'serif'],
  [/^Joshi Wad/i, 'fastfood', 'जोशीले वडेवाले', 'JOSHILE WADEWALE', '#ffcf1a', '#b00f16', 'vada', 'heavy'],
  [/^Jumbo King/i, 'fastfood', 'जम्बो राजा वडापाव', 'JUMBO RAJA', '#ffc20e', '#5a0f0f', 'crown', 'heavy'],
  [/^Venky/i, 'fastfood', 'कोंबडी एक्सप्रेस', 'KOMBDI XPRESS', '#e3131b', '#ffffff', 'hen', 'italic'],
  [/^R Deccan/i, 'cinema', 'मध्यंतर टॉकीज', 'MADHYANTAR TALKIES', '#1a0b2e', '#ffcf5a', 'film', 'heavy'],
  [/Bakery$/i, 'bakery', 'समाधान बेकरी', 'SAMADHAN BAKERY', '#f0c36a', '#5a2408', 'bread', 'round'],
  [/^Shivsagar/i, 'udupi', 'शिवलहर', 'SHIVLAHAR PURE VEG', '#0a6a3a', '#ffffff', 'leaf', 'serif'],
  [/^Supreme Corner/i, 'restaurant', 'सुप्रीम कोपरा', 'SUPREME KOPRA', '#ef6c00', '#ffffff', '', 'heavy'],
  [/Mis|मिसळ/i, 'misal', 'झणझणीत मिसळ', 'ZHANZHANIT MISAL', '#c1120d', '#ffe9a8', 'chilli', 'heavy'],
  [
    /अमृततुल्य|^Chaha|^Triveni|^Kumaradhara/i,
    'tea',
    'सिंहगड अमृततुल्य',
    'SINHGAD AMRUTTULYA CHAHA',
    '#5b2a12',
    '#ffe3a8',
    'cup',
    'heavy',
  ],
  [
    /^Bookbar|^International Book|^Archie/i,
    'books',
    'पुस्तक कट्टा',
    'PUSTAK KATTA · BOOKS',
    '#f1e3bd',
    '#6a1b10',
    'book',
    'serif',
  ],
  [/Paan|पान|गुप्ताजी/i, 'paan', 'गजानन पान मंदिर', 'GAJANAN PAAN', '#0f6b2f', '#ffe14d', 'leaf', 'heavy'],
  [/सराफ/i, 'jewel', 'सुवर्णकार सराफ आणि मंडळी', 'SUVARNAKAR SARAF', '#5a0c1e', '#ffd773', 'gem', 'serif'],
  [/Honda/i, 'bikes', 'हिंडवी मोटर्स', 'HINDAVI MOTORS', '#cc0000', '#ffffff', 'wheel', 'italic'],
  [/^Pizzawala/i, 'fastfood', 'पिझ्झा काका', 'PIZZA KAKA', '#0d6b38', '#ffffff', 'ring', 'round'],
  [/^Cake|^Sweet Chariot/i, 'bakery', 'केक जत्रा', 'CAKE JATRA', '#ffd1e3', '#a0104f', 'cake', 'script'],
  [/Ice Cream|^Rajmandir/i, 'icecream', 'राजवाडा मस्तानी', 'RAJWADA MASTANI', '#ff6aa9', '#ffffff', 'cone', 'round'],
  [/^Gaming/i, 'phones', 'गेमर कट्टा', 'GAMER KATTA', '#0b0716', '#46f0ff', 'pad', 'heavy'],
  [/Tailor|टेलर्स/i, 'clothes', 'नाजूक लेडीज टेलर्स', 'NAZUK LADIES TAILORS', '#f7d7e6', '#7a1450', '', 'serif'],
  [/Handloom|Textiles/i, 'saree', 'पैठणी महाल', 'PAITHANI MAHAL', '#5b0f63', '#ffe08a', 'lotus', 'serif'],
  [
    /^Hotel|Royale|Inn$|Moneta|Plaza$/i,
    'hotel',
    'हॉटेल राजवाडा',
    'HOTEL RAJWADA',
    '#13233f',
    '#f0d58a',
    'crown',
    'serif',
  ],
];
// used where the map only knows there is a business, or a shopfront needs something plausible
export const GENERIC = [
  ['clothes', 'कपडा कट्टा', 'KAPDA KATTA', '#ffb400', '#161616', '', 'heavy'],
  ['clothes', '', 'DENIM ADDA', '#10131c', '#ffffff', '', 'sans'],
  ['clothes', '३ टी-शर्ट फक्त ₹५००', 'STREET FASHION', '#e5097f', '#ffffff', '', 'heavy'],
  ['saree', 'रंगोली साडी घर', 'RANGOLI SAREES', '#8c0f3c', '#ffd76a', 'lotus', 'serif'],
  ['shoes', 'चप्पल चौक', 'KOLHAPURI CHAPPAL', '#1c3f94', '#ffffff', 'feet', 'heavy'],
  ['bags', 'बॅग बाजार', 'BAG BAZAAR', '#222222', '#ff8a00', 'bag', 'heavy'],
  ['jewel', 'झुमका गल्ली', 'JHUMKA GALLI', '#0d5c63', '#ffe6a3', 'gem', 'script'],
  ['phones', 'मोबाईल कव्हर ₹९९', 'MOBILE & REPAIR', '#0a0d18', '#39d0ff', '', 'heavy'],
  ['books', 'अक्षरवेल पुस्तके', 'BOOKS & STATIONERY', '#f7e7b4', '#7a1f0f', 'book', 'serif'],
  ['copy', 'झटपट झेरोक', 'ZEROCKS · PRINT · LAMINATION', '#ffde00', '#0a3fa8', '', 'heavy'],
  ['restaurant', 'सह्याद्री कडा', 'HOTEL SAHYADRI KADA', '#0f7a3c', '#ffffff', 'fort', 'serif'],
  ['restaurant', 'खानावळ', 'GHARGUTI KHANAVAL', '#f4efe0', '#a1240f', 'pot', 'serif'],
  ['misal', 'वडापाव वाडा', 'VADA PAV WADA', '#ffc400', '#a30000', 'vada', 'heavy'],
  ['juice', 'उसाचा ताजा रस', 'SUGARCANE JUICE', '#3f8f1f', '#ffffff', 'leaf', 'heavy'],
  ['udupi', 'डोसा दरबार', 'DOSA DARBAR', '#f4f0e4', '#0f6b34', 'idli', 'heavy'],
  ['sweets', 'बाकरवडी भुवन', 'BAKARVADI BHUVAN', '#e8501c', '#fff4cf', 'pot', 'serif'],
  ['tea', 'कडक चहा', 'KADAK CHAHA · CREAM ROLL', '#7a2d0c', '#ffe3a8', 'cup', 'heavy'],
  ['medical', 'आरोग्य मेडिकल', 'CHEMIST 24×7', '#ffffff', '#0a8a3a', 'cross', 'sans'],
  ['clinic', 'दवाखाना', 'CLINIC', '#e8f4ff', '#0b4a8f', 'cross', 'sans'],
  ['clinic', 'दंत चिकित्सालय', 'DENTAL CLINIC', '#ffffff', '#0a7f8f', 'tooth', 'sans'],
  ['salon', 'केशकर्तनालय', 'GENTS SALON', '#111827', '#ffffff', 'pole', 'heavy'],
  ['grocery', 'किराणा भुसार माल', 'SHREE KIRANA STORES', '#ffe9a8', '#8a1212', '', 'heavy'],
  ['hardware', 'हार्डवेअर व इलेक्ट्रिकल', 'HARDWARE & ELECTRICALS', '#0a3d7a', '#ffe000', '', 'heavy'],
  ['laundry', 'पांढरीशुभ्र लाँड्री', 'DRY CLEANERS', '#e9f7ff', '#0a5f9e', '', 'round'],
  ['office', 'अभ्यासिका', 'MPSC · UPSC STUDY ROOM', '#0b2f5b', '#ffffff', 'book', 'sans'],
  ['office', 'आर्किटेक्ट्स', 'STUDIO DEEP ARCHITECTS', '#1b1b1b', '#e8e2d4', '', 'sans'],
  ['office', 'कर सल्लागार', 'CHARTERED ACCOUNTANT', '#f3efe4', '#26323f', '', 'serif'],
  ['atm', 'एटीएम', 'ATM 24×7', '#0b63ce', '#ffffff', 'coin', 'heavy'],
  ['tattoo', 'गोंदण', 'GONDAN TATTOO STUDIO', '#0d0d0f', '#ff4b2b', '', 'heavy'],
  ['flowers', 'मोगरा फ्लॉवर्स', 'MOGRA FLORIST', '#f3ffe9', '#2c7a1f', 'lotus', 'script'],
  ['temple', '॥ श्री गणेशाय नमः ॥', 'GANPATI MANDIR', '#b5320b', '#ffe08a', 'diya', 'serif'],
  ['gym', 'तालीम', 'TALEEM FITNESS', '#111111', '#b7ff2a', 'dumb', 'heavy'],
];
export const SIGNS = [
  ...HEROES.map(([, cat, mr, en, bg, fg, logo, style]) => ({ cat, mr, en, bg, fg, logo, style })),
  ...GENERIC.map(([cat, mr, en, bg, fg, logo, style]) => ({ cat, mr, en, bg, fg, logo, style, generic: 1 })),
  ...STREET, // hand-picked for a street, never dealt out by the script
];
// `list` below is SIGNS, or the boards of one area from signsOf()
const nameOf = (s) => s.id ?? s.en;
// the board with this name in areas/<id>/shops.json: its id, or for the older ones the English line
export const boardOf = (id, list = SIGNS) => list.findIndex((s) => nameOf(s) === id);
// the closer twin of a famous shop, if it has one
export const twinOf = (name, list = SIGNS) => list.findIndex((s) => s.of?.test(name ?? ''));
// SIGNS with the boards of one area in the places of those named by `over`, so that every other board keeps its number
export function replaceBoards(own, file) {
  const list = [...SIGNS],
    names = new Set(SIGNS.map(nameOf)),
    stop = (why) => {
      throw Error(`${file}: ${why}`);
    };
  for (const { over, ...board } of own) {
    const i = boardOf(over);
    if (!board.id) stop(`the board in place of "${over}" has no id`);
    if (names.has(board.id)) stop(`there is a board "${board.id}" already`);
    if (i < 0) stop(`"${board.id}": there is no board "${over}" to take the place of`);
    if (list[i] !== SIGNS[i]) stop(`"${over}" is replaced twice`);
    names.add(board.id);
    list[i] = board;
  }
  for (const s of SIGNS)
    if (s.generic && !list.some((q) => q.generic && q.cat === s.cat))
      stop(`no board is left to deal out for "${s.cat}"`);
  return list;
}
// The boards of an area: SIGNS itself, unless it has areas/<id>/boards.mjs. In Node; the painting page asks only for areas that have one.
export async function signsOf(id) {
  const file = `areas/${id}/boards.mjs`,
    url = new URL(`../../${file}`, import.meta.url);
  if (globalThis.process && !process.getBuiltinModule('node:fs').existsSync(url)) return SIGNS;
  return replaceBoards((await import(url.href)).BOARDS, file);
}
// Kept beside an area's sheet: it changes with boards.mjs and with the general list, and then the sheet must be painted again. Node only.
export async function sheetKey(id) {
  const text = JSON.stringify(await signsOf(id), (_, v) =>
    typeof v === 'function' || v instanceof RegExp ? String(v) : v,
  );
  return process
    .getBuiltinModule('node:crypto')
    .createHash('sha256')
    .update(process.getBuiltinModule('node:fs').readFileSync(new URL(`../../areas/${id}/boards.mjs`, import.meta.url)))
    .update(text)
    .digest('hex')
    .slice(0, 16);
}
// rooms seen through the shop windows; several trades share one
export const ROOMS = [
  'clothes',
  'shoes',
  'cafe',
  'restaurant',
  'electronics',
  'books',
  'medical',
  'bank',
  'jewel',
  'sweets',
  'salon',
  'grocery',
  'office',
  'icecream',
  'bikes',
  'optician',
];
const TO = {
  sports: 'clothes',
  saree: 'clothes',
  bags: 'shoes',
  fastfood: 'restaurant',
  udupi: 'restaurant',
  irani: 'restaurant',
  misal: 'restaurant',
  tea: 'sweets',
  phones: 'electronics',
  copy: 'books',
  bakery: 'sweets',
  juice: 'icecream',
  clinic: 'medical',
  hardware: 'grocery',
  laundry: 'clothes',
  atm: 'bank',
  tattoo: 'salon',
  flowers: 'grocery',
  temple: 'jewel',
  gym: 'office',
  paan: 'grocery',
  cinema: 'office',
  hotel: 'office',
};
export const roomOf = (cat) => Math.max(0, ROOMS.indexOf(ROOMS.includes(cat) ? cat : (TO[cat] ?? 'office')));
export const KIND = {
  restaurant: 'restaurant',
  fast_food: 'misal',
  cafe: 'tea',
  bank: 'bank',
  atm: 'atm',
  clothes: 'clothes',
  shoes: 'shoes',
  bag: 'bags',
  books: 'books',
  stationery: 'books',
  copyshop: 'copy',
  pharmacy: 'medical',
  hospital: 'clinic',
  clinic: 'clinic',
  doctors: 'clinic',
  dentist: 'clinic',
  jewelry: 'jewel',
  hairdresser: 'salon',
  beauty: 'salon',
  tailor: 'clothes',
  electronics: 'phones',
  computer: 'phones',
  mobile_phone: 'phones',
  optician: 'medical',
  bakery: 'sweets',
  confectionery: 'sweets',
  pastry: 'sweets',
  tea: 'tea',
  coffee: 'tea',
  ice_cream: 'juice',
  supermarket: 'grocery',
  convenience: 'grocery',
  greengrocer: 'grocery',
  florist: 'flowers',
  furniture: 'hardware',
  houseware: 'hardware',
  bar: 'restaurant',
  place_of_worship: 'temple',
  sports: 'clothes',
  watches: 'jewel',
  gift: 'books',
  dairy: 'sweets',
  general: 'grocery',
  doityourself: 'hardware',
  laundry: 'laundry',
  veterinary: 'clinic',
  car: 'bikes',
  car_repair: 'bikes',
  car_wash: 'bikes',
  motorcycle: 'bikes',
  bicycle: 'bikes',
  bicycle_rental: 'bikes',
  bicycle_repair_station: 'bikes',
  car_parts: 'bikes',
  photo: 'copy',
  internet_cafe: 'copy',
  hardware: 'hardware',
  pet: 'grocery',
  dry_cleaning: 'laundry',
  mobile_phone_accessories: 'phones',
  mall: 'clothes',
  events_venue: 'hotel',
  arts_centre: 'office',
  travel_agency: 'office',
};
export const isHero = (name) => HEROES.some(([re]) => re.test(name ?? ''));
export function signFor(name, kind, r, list = SIGNS) {
  const h = HEROES.findIndex(([re]) => re.test(name ?? ''));
  if (h >= 0 && list[h] === SIGNS[h]) return h; // unless the area has put another board in its place
  const cat = KIND[kind] ?? 'office',
    pool = list.map((s, i) => [s, i]).filter(([s]) => s.generic && s.cat === cat);
  // banks and garages have no general boards: one whose name says nothing gets the last twin of its kind, which stands for all the small ones
  return pool.length
    ? pool[Math.floor(r * pool.length)][1]
    : list.findLastIndex((s, i) => i < HEROES.length && s.cat === cat && s === SIGNS[i]);
}
// what fills a shopfront that has no entry in the map, by kind of street
const MIX = {
  fc: [
    'clothes',
    'clothes',
    'clothes',
    'shoes',
    'bags',
    'jewel',
    'phones',
    'misal',
    'tea',
    'juice',
    'books',
    'tattoo',
    'salon',
  ],
  jm: ['clothes', 'saree', 'shoes', 'phones', 'restaurant', 'udupi', 'books', 'sweets', 'office', 'medical', 'gym'],
  mid: [
    'copy',
    'books',
    'restaurant',
    'tea',
    'medical',
    'salon',
    'office',
    'grocery',
    'hardware',
    'laundry',
    'clinic',
    'misal',
  ],
  lane: ['grocery', 'laundry', 'clinic', 'tea', 'salon', 'flowers', 'office', 'copy', 'temple'],
};
export function fillerSign(street, r1, r2, list = SIGNS) {
  const m = MIX[street],
    cat = m[Math.floor(r1 * m.length)],
    pool = list.map((s, i) => [s, i]).filter(([s]) => s.generic && s.cat === cat);
  return pool[Math.floor(r2 * pool.length)][1];
}
export const HOUSES = [
  'श्रमसाफल्य',
  'गुरुकृपा',
  'आशीर्वाद',
  'शांतिनिकेतन अपार्टमेंट',
  'मातोश्री',
  'स्वप्नपूर्ती',
  'अभिजात सहकारी गृहरचना संस्था',
  'कृष्णकुंज',
  'चैतन्य',
  'सुखनिवास',
  'पारिजात',
  'मुक्तांगण',
];
export const PATYA = [
  ['येथे पत्ता विचारू नये.', 'आम्ही नकाशा नाही.'],
  ['बेल एकदाच वाजवावी.', 'आम्ही बहिरे नाही!'],
  ['दुपारी १ ते ४', 'झोपमोड करू नये'],
  ['गाडी लावल्यास', 'हवा सोडण्यात येईल'],
  ['फुले तोडू नयेत.', 'ती आमची आहेत.'],
  ['कुत्र्यापासून सावध!', 'मालकापासून जास्त.'],
  ['वर्गणी मागू नये.', 'दिली जाणार नाही.'],
  ['येथे थुंकू नये.', 'घरी थुंकता का?'],
];
// How many streets of a new area get a road board, the biggest first. Its sheet grows by 256 pixels for each 20 above the 33 that fit on the general one (roadsHigh in tools/build-signs.mjs)
export const ROADS_MOST = 73;
export const ROADS = {
  'Gopal Krushna Gokhale Path': ['फर्ग्युसन रस्ता', 'FC Road'],
  'Jangli Maharaj Path': ['जंगली महाराज रस्ता', 'JM Road'],
  'Ghole Road': ['घोले रस्ता', 'Ghole Road'],
  'Chaturshringi Road': ['चतुःशृंगी रस्ता', 'Chaturshringi Road'],
  'Apte Path': ['आपटे रस्ता', 'Apte Road'],
  'Madhavrao Shirole Path': ['माधवराव शिरोळे पथ', 'Madhavrao Shirole Path'],
  'Shirole Road': ['शिरोळे रस्ता', 'Shirole Road'],
  'Bhandarkar Path': ['भांडारकर रस्ता', 'Bhandarkar Road'],
  'Cafe Goodluck Road': ['गुडलक चौक', 'Goodluck Chowk'],
  'Wrangler Parajape Path': ['रँग्लर परांजपे पथ', 'Wrangler Paranjpe Path'],
  'Wrangler Paranjpe Path': ['रँग्लर परांजपे पथ', 'Wrangler Paranjpe Path'],
  'Ramchandra Shankar Vaze Path': ['रा. शं. वझे पथ', 'R. S. Vaze Path'],
  'Rambhau Palshikar Path': ['रामभाऊ पळशीकर पथ', 'Rambhau Palshikar Path'],
  'Bapusaheb Gupte Path': ['बापूसाहेब गुप्ते पथ', 'Bapusaheb Gupte Path'],
  'K. P. Kulkarni Path': ['के. पी. कुलकर्णी पथ', 'K. P. Kulkarni Path'],
  'Vivek Ghatpande Marg': ['विवेक घाटपांडे मार्ग', 'Vivek Ghatpande Marg'],
  'Sudhabhau Kelkar Path': ['सुधाभाऊ केळकर पथ', 'Sudhabhau Kelkar Path'],
  'Baburao Bapuji Shelke Path': ['बाबूराव शेळके पथ', 'Baburao Shelke Path'],
  'G. H. Patil Path': ['जी. एच. पाटील पथ', 'G. H. Patil Path'],
  'J. P. Trivedi Path': ['जे. पी. त्रिवेदी पथ', 'J. P. Trivedi Path'],
  'Vaman Malhar Joshi Marg': ['वामन मल्हार जोशी मार्ग', 'V. M. Joshi Marg'],
  'Dadasaheb Joglekar Path': ['दादासाहेब जोगळेकर पथ', 'Dadasaheb Joglekar Path'],
  'Shankarrao Kanitkar Path': ['शंकरराव कानिटकर पथ', 'Shankarrao Kanitkar Path'],
  'Vasantrao Deshmukh Path': ['वसंतराव देशमुख पथ', 'Vasantrao Deshmukh Path'],
  'Congress Bhavan Path': ['काँग्रेस भवन पथ', 'Congress Bhavan Path'],
  'Narubhau Limaye Path': ['नारुभाऊ लिमये पथ', 'Narubhau Limaye Path'],
  'Dattatray Dhondiba Thopte Path': ['द. धों. थोपटे पथ', 'D. D. Thopte Path'],
  'Sambhaji Bridge': ['लकडी पूल', 'Lakdi Pul'],
  'Karve Road': ['कर्वे रस्ता', 'Karve Road'],
  'Bhikoba Bhivaji Gajmal Path': ['भिकोबा गजमल पथ', 'Gajmal Path'],
  'V. D. Ghate Path': ['वि. द. घाटे पथ', 'V. D. Ghate Path'],
};
