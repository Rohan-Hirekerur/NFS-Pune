// Shop boards that only Karve Road has, painted onto public/areas/karve-road/signs.webp: node tools/build-signs.mjs signs --area=karve-road
// `over` is the board whose place it takes: twins of shops that stand in Deccan and have no business here.
import { shop } from '../../tools/city/street.mjs';
import { BOARDS as KOTHRUD } from '../kothrud/boards.mjs';
// An aluminium board with an emblem of its own on the left, drawn in a square of 172
const own = (art) => (k, s, w, h) =>
  k.S.acp(w, h, s.bg, { seams: 2, wo: 0.35, brush: 0.12 }) +
  `<g transform="translate(20 12)">${art}</g>` +
  k.T(s.mr, [212, 18, 576, 88], { f: s.fm, fx: k.sticker(s.fg), a: 'l' }) +
  k.T(s.en, [212, 118, 420, 34], { f: s.fe, fx: k.sticker(s.eng ?? s.fg), a: 'l', ls: 0.03 }) +
  k.tag(s.j, 212, 163, 574, 24, s.jc ?? s.fg, 'mukta8', 'l');
// Letters that light up (acp with light letters, slat, stone without metal) drown in their own glow at night, so the Marathi name is painted, outlined or golden here.
export const BOARDS = [
  // --- where people queue
  // Katakirr Misal. कटकट is a nuisance.
  shop('katkat', 'misal', 'कटकट मिसळ', 'KATKAT MISAL', 'flex', 'A', '#f7b500', '#a8101c', '#3a0a00', 'chilli', 'baloo8', 'anton', 'तिखट कमी करा म्हणू नका. कटकट होते.', { of: /^Kata ?kir/i, over: 'surali', bg2: '#ffd84a', edge: '#ffffff' }),
  // Bhadait Misal: white brush letters on orange red. भाडोत्री is hired, rented.
  shop('bhadotri', 'misal', 'भाडोत्री मिसळ', 'BHADOTRI MISAL', 'flex', 'C', '#d8402a', '#ffffff', '#ffd9a0', '', 'amita', 'jost6', 'जागा भाड्याची. चव स्वतःची.', { of: /^Bhadait/i, over: 'khabar', edge: '#7a1408' }),
  // Hotel Amruteshwar. उशीर is delay.
  shop('amrutushir', 'restaurant', 'हॉटेल अमृतउशीर', 'HOTEL AMRUTUSHIR', 'tin', 'A', '#0a5a3a', '#fff3c4', '#ffd21a', 'clock', 'rozha', 'play', 'अमृत आहे. फक्त उशीर होईल.', { of: /^(Hotel )?Amruteshwar$/i, over: 'ambapoli' }),
  // Yolkshire, where everything is made of eggs. बलक is the yolk.
  shop('balakshire', 'restaurant', 'बलकशायर', 'BALAKSHIRE', 'acp', 'A', '#ffc60a', '#1c1a17', '#ffffff', '', 'baloo8', 'mont8', 'सगळं अंड्याचं. कोंबडी रजेवर.', {
    of: /^Yolkshire/i,
    over: 'lajjat',
    draw: own(
      '<path d="M22 96C6 62 34 40 58 34 74 8 118 10 128 38 160 42 172 78 150 100 158 132 126 156 98 144 72 168 30 150 32 122 22 116 20 106 22 96z" fill="#fff" stroke="#1c1a17" stroke-width="5"/><circle cx="90" cy="86" r="37" fill="#ff9d0a"/><path d="M68 76a26 26 0 0 1 20-14" fill="none" stroke="#ffe08a" stroke-width="8" stroke-linecap="round"/><circle cx="80" cy="90" r="4" fill="#1c1a17"/><circle cx="102" cy="90" r="4" fill="#1c1a17"/><path d="M82 102q9 8 18 0" fill="none" stroke="#1c1a17" stroke-width="4" stroke-linecap="round"/>',
    ),
  }),
  // Kalyan Bhel. कल्याणकारी: for the welfare of all.
  shop('kalyankari', 'fastfood', 'कल्याणकारी भेळ', 'KALYANKARI BHEL', 'flex', 'A', '#0a7d4b', '#ffffff', '#ffe14d', 'plate', 'baloo8', 'anton', 'किती तिखट, ते विचारतो. ऐकत नाही.', { of: /^Kalyan Bhel/i, over: 'merarakesh', bg2: '#1fae6a', edge: '#04331f' }),
  // Chow Chow Chinese
  shop('chaumyau', 'fastfood', 'चाऊ म्याऊ चायनीज', 'CHOW MYAU CHINESE', 'neon', 'A', '#1c0508', '#ff4a3a', '#ffd21a', 'noodle', 'baloo8', 'right', 'गाडीवरची चव. टेबलाचा भाव.', { of: /^Chow Chow/i, over: 'yena' }),
  // Tea Emporium. The empire on which the sun never sets.
  shop('samrajya', 'tea', 'चहाचं साम्राज्य', 'THE TEA SAMRAJYA', 'wood', 'A', '#0d3b2a', '#f2d28a', '#ffffff', 'kettle', 'yatra', 'cinzel', 'इथे सूर्य मावळतो. चहा नाही.', { of: /^Tea Emporium/i, over: 'chahahouse' }),
  // Crazy Cheesy Cafe. "कष्टाचं चीज झालं": the effort was worth it.
  shop('cheez', 'cafe', 'कष्टाचं चीज कॅफे', 'KASHTACHA CHEESE CAFE', 'acp', 'A', '#ffd21a', '#7a2a00', '#c8102e', '', 'baloo8', 'fredoka', 'वाट बघितलीत. चीज झालं.', {
    of: /^Crazy Cheesy/i,
    over: 'royaltea',
    draw: own(
      '<path d="M10 104L128 30C152 44 162 70 162 96L10 112z" fill="#ffb000" stroke="#7a2a00" stroke-width="5" stroke-linejoin="round"/><path d="M10 110L162 96V140L10 150z" fill="#ff9200" stroke="#7a2a00" stroke-width="5" stroke-linejoin="round"/><circle cx="104" cy="78" r="13" fill="#e07800"/><circle cx="136" cy="62" r="7" fill="#e07800"/><circle cx="66" cy="96" r="8" fill="#e07800"/><ellipse cx="50" cy="130" rx="12" ry="8" fill="#c86400"/><ellipse cx="118" cy="122" rx="16" ry="9" fill="#c86400"/>',
    ),
  }),
  // --- something sweet
  // Ribbons & Balloons. "फुगणे" is what a balloon does, and somebody who sulks.
  shop('ribini', 'bakery', 'रिबिनी आणि फुगे', 'RIBINI & PHUGE CAKE SHOP', 'flex', 'A', '#ff5a9d', '#ffffff', '#ffe14d', 'gift', 'baloo8', 'fredoka', 'फुगे आम्ही फुगवतो. तुम्ही फुगू नका.', { of: /^Ribbons/i, over: 'pairadise', edge: '#a3154f' }),
  // Birdy's Cake Shop. चिऊ and काऊ, sparrow and crow, are the first story every child here hears.
  shop('chimni', 'bakery', 'चिऊताईचा केक', "CHIUTAI'S CAKE SHOP", 'acp', 'A', '#fff0d2', '#8a2b1a', '#e0762a', '', 'baloo8', 'fredoka', 'दार उघडं आहे. काऊ, तू पण ये.', {
    of: /^Birdy/i,
    over: 'JAMBHUL',
    draw: own(
      '<path d="M30 118C14 78 48 40 88 46 98 28 134 28 140 58L164 68 140 78C142 118 104 146 66 138L20 158z" fill="#9a5a34" stroke="#5a2a14" stroke-width="5" stroke-linejoin="round"/><path d="M52 118C54 90 82 78 106 84 106 112 82 130 52 118z" fill="#6e3a1e"/><path d="M118 92C124 112 104 132 80 134 100 126 110 110 118 92z" fill="#ffe9c8"/><circle cx="122" cy="58" r="6" fill="#1a0d06"/><circle cx="124" cy="56" r="2" fill="#fff"/><path d="M140 60L166 68 140 76z" fill="#f2a21a"/>',
    ),
  }),
  // Mr. Gelato
  shop('jilebi', 'icecream', 'मि. जिलेबी', 'MR. JILEBI · GELATO', 'acp', 'A', '#fff6e8', '#e0560a', '#0a5a4a', '', 'yatra', 'fredoka', 'इटलीचे नाहीत. शनिवार पेठेचे.', {
    of: /^Mr\.? Gelato/i,
    over: 'vrindavan',
    eng: '#0a5a4a',
    draw: own(
      ['#a83a00" stroke-width="21', '#ff9a1a" stroke-width="13'].map((c) => `<path d="M86 86C94 74 110 84 104 100 96 120 62 114 60 88 58 56 98 44 122 62 150 84 140 130 106 140 64 150 26 120 28 80 30 40 70 18 104 24 136 30 156 52 158 78" fill="none" stroke-linecap="round" stroke="${c}"/>`).join('') +
        '<path d="M66 74C74 58 98 54 114 66M40 64C50 40 78 30 100 34" fill="none" stroke-linecap="round" stroke="#ffd98a" stroke-width="4"/>',
    ),
  }),
  // New Poona Bakery
  shop('junipune', 'bakery', 'जुनी पुणे बेकरी', 'OLD PUNE BAKERY', 'tin', 'A', '#123a6b', '#ffe9b8', '#ffffff', 'bread', 'vesper', 'play', 'नवीन काही नाही. पाव ताजा आहे.', { of: /^New Poona/i, over: 'ushna' }),
  // --- gold, on the road where weddings begin
  // Lagu Bandhu, pearls. लघु and दीर्घ, short and long, are how vowels are counted at school.
  shop('laghu', 'jewel', 'लघु बंधू मोतीवाले', 'LAGHU BANDHU · PEARLS & GOLD', 'marble', 'A', '#efe6d6', '#5a0f24', '#8a6a1a', '', 'rozha', 'cinzel', 'मोती लघु. बिल दीर्घ.', {
    of: /^Lagu Bandhu/i,
    over: 'LOUIS PHADKE',
    draw: (k, s, w, h) =>
      k.S.marble(w, h, s.bg) +
      Array.from({ length: 13 }, (_, i) => {
        const a = Math.PI * (0.04 + (0.92 * i) / 12),
          r = 8 + 5 * Math.sin(a),
          [x, y] = [106 - Math.cos(a) * 74, 34 + Math.sin(a) * 104];
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fbf6ea" stroke="#b8a27a" stroke-width="2"/><circle cx="${(x - r * 0.3).toFixed(1)}" cy="${(y - r * 0.35).toFixed(1)}" r="${(r * 0.28).toFixed(1)}" fill="#ffffff"/>`;
      }).join('') +
      '<path d="M106 148l13 16-13 20-13-20z" fill="#a8102e" stroke="#c9a040" stroke-width="4"/>' +
      k.T(s.mr, [212, 20, 576, 86], { f: s.fm, c: s.fg, a: 'l' }) +
      k.T(s.en, [212, 118, 470, 30], { f: s.fe, c: s.hi, a: 'l', ls: 0.04 }) +
      k.tag(s.j, 212, 161, 420, 26, s.fg, 'mukta8', 'l'),
  }),
  // Rajmal Lakhichand
  shop('lakhapati', 'jewel', 'राजमाल लखपती ज्वेलर्स', 'RAJMAAL LAKHAPATI JEWELLERS', 'stone', 'A', '#4a0d16', '#f0cf82', '#ffffff', 'crown', 'yatra', 'cinzel', 'आत या लखपती. बाहेर जा सजून.', { of: /^Rajmal/i, over: 'SAMAAN NITE', metal: 'gold' }),
  // Kalyan Jewellers. Kalyan is also the junction where every train to Mumbai stops.
  shop('kalyanjn', 'jewel', 'कल्याण जंक्शन ज्वेलर्स', 'KALYAN JN. JEWELLERS', 'acp', 'A', '#7a0d1e', '#f4d68a', '#ffffff', '', 'rozha', 'cinzel', 'पुढील स्थानक: लग्न.', {
    of: /^Kalyan Jew/i,
    over: 'timesofpune',
    draw: own(
      '<circle cx="86" cy="86" r="80" fill="#f4d68a"/><circle cx="86" cy="86" r="68" fill="#7a0d1e"/><path d="M50 122V66C50 46 122 46 122 66V122C122 130 112 134 104 134H68C60 134 50 130 50 122z" fill="#f4d68a"/><path d="M60 72H112V94H60z" fill="#7a0d1e"/><circle cx="66" cy="114" r="7" fill="#fff"/><circle cx="106" cy="114" r="7" fill="#fff"/><path d="M58 146L70 134M114 146L102 134" stroke="#f4d68a" stroke-width="7" stroke-linecap="round"/><path d="M86 22l9 11-9 11-9-11z" fill="#ffffff"/>',
    ),
  }),
  // --- clothes and the house
  // Jaihind Collections, suits. सूट is a suit, and a discount.
  shop('jaiho', 'clothes', 'जय हो कलेक्शन', 'JAI HO COLLECTION · SUITS', 'stone', 'B', '#101114', '#f0b429', '#ffffff', '', 'baloo8', 'cinzel', 'सूट आहे. किमतीत नाही.', { of: /^Jaihind/i, over: 'mforwoman', metal: 'gold' }),
  // Manyavar, sherwanis. माननीय: the Honourable.
  shop('mananiya', 'clothes', 'माननीय', 'MANANIYA · SHERWANI', 'wood', 'B', '#5b0f1a', '#ecc87a', '#ffffff', 'turban', 'yatra', 'cinzel', 'नवरदेवाचं ऐकलं जाईल. शेवटचं.', { of: /^Manyavar/i, over: 'smallforall' }),
  // D'Decor. पडदा is a curtain.
  shop('padada', 'clothes', "डी'पडदा", "D'PADADA CURTAINS", 'stone', 'C', '#17181c', '#ffffff', '#e0a0b0', '', 'gotu', 'play', 'पडदा लावा. समोरचे बघतात.', { of: /^D.?Decor/i, over: 'pasara', metal: 'steel' }),
  // Cotton Cottage
  shop('kutir', 'clothes', 'सुती कुटीर', 'COTTON KUTIR', 'tin', 'A', '#2f5a34', '#fff3d4', '#ffd76a', 'leaf', 'tillana', 'play', 'इस्त्री तुमची तुम्ही करायची.', { of: /^Cotton Cottage/i, over: 'jugaadio' }),
  // Tata Motors: what one says when leaving
  shop('byebye', 'bikes', 'बाय-बाय मोटर्स', 'BYE-BYE MOTORS', 'flex', 'E', '#1b3f8a', '#ffffff', '#9fd0ff', 'wheel', 'baloo8', 'mont8', 'गाडी घ्या. घरच्यांना हात हलवा.', { of: /^Tata Motors/i, over: 'MADHYANTAR TALKIES', edge: '#0a1f52' }),
  // Domino's, the same raven as in Kothrud
  { ...KOTHRUD.find((b) => b.id === 'domkavla'), over: 'PIZZA KAKA' },
  // --- jokes of the neighbourhood
  // नळ is a tap. Nobody remembers which one.
  shop('nalwale', 'hardware', 'नळ स्टॉप नळवाले', 'NAL STOP TAPS & PIPES', 'flex', 'A', '#0a4f9a', '#ffffff', '#ffe14d', '', 'baloo8', 'anton', 'नळ स्टॉप होतो. गळती नाही.', {
    over: 'interpeth',
    draw: own(
      '<path d="M8 62H70V48H58V36H112V48H100V62H124C152 62 164 82 164 112H128C128 102 126 98 116 98H8z" fill="#dfe6ee" stroke="#0a2a55" stroke-width="5" stroke-linejoin="round"/><path d="M8 54H22V106H8z" fill="#ffe14d" stroke="#0a2a55" stroke-width="5"/><path d="M146 122C156 138 160 144 160 151A14 14 0 0 1 132 151C132 144 136 138 146 122z" fill="#5ac8ff" stroke="#ffffff" stroke-width="4"/>',
    ),
  }),
  // for the film students of Law College Road
  shop('oncemore', 'salon', 'कट! पुन्हा एकदा', 'CUT! ONCE MORE · SALON', 'acp', 'A', '#16181d', '#ffffff', '#ff4a3a', '', 'baloo8', 'bebas', 'केस कमी. टेक जास्त.', {
    over: 'coffeemh',
    draw: own(
      '<path d="M14 72H158V156H14z" fill="#f4f4f0"/><path d="M14 72H158V92H14z" fill="#16181d" stroke="#f4f4f0" stroke-width="4"/><path d="M12 62L150 22 156 42 18 82z" fill="#f4f4f0"/><path d="M34 56l22-6 4 20-22 6zM80 43l22-6 4 20-22 6zM126 30l22-6 4 20-22 6z" fill="#16181d"/><path d="M30 74l16 0-8 18H22zM76 74h16l-8 18H68zM122 74h16l-8 18h-16z" fill="#f4f4f0"/><g fill="none" stroke="#e0301e" stroke-width="7" stroke-linecap="round"><circle cx="58" cy="140" r="9"/><circle cx="58" cy="112" r="9"/><path d="M66 118L122 142M66 134L122 108"/></g>',
    ),
  }),
  shop('assistant', 'tea', 'तिसरा सहाय्यक चहा', "THE THIRD ASSISTANT'S TEA", 'chalk', 'A', '#1d2a2a', '#ffffff', '#ffd21a', 'camera', 'kalam', 'fredoka', 'दिग्दर्शक सगळेच. चहा कोण आणणार?', { over: 'shabdakode' }),
  shop('mylord', 'copy', 'माय लॉर्ड कॉपी सेंटर', 'MY LORD COPY CENTRE', 'flex', 'A', '#f4f1ea', '#16181d', '#a8101c', 'printer', 'baloo8', 'mont8', 'पुरावा दोन प्रतींत द्यावा.', { over: 'sleep', bg2: '#ffe9a0', edge: '#ffffff' }),
  // --- public places, with their real names
  shop('jainmandir', 'temple', 'श्री जैन मंदिर', 'SHREE JAIN MANDIR', 'marble', 'C', '#efe6d6', '#7a1a2e', '#8a6a1a', '', 'rozha', 'cinzel', '', { of: /^Jain (Temple|Mandir)/i, over: 'ROOPERI' }),
  shop('agnishaman', 'office', 'अग्निशमन केंद्र', 'FIRE STATION · DIAL 101', 'tin', 'A', '#b3101c', '#ffffff', '#ffe14d', 'bell', 'mukta8', 'mont8', 'रस्ता मोकळा ठेवा.', { of: /Fire Station$/i, over: 'JUMBO RAJA' }),
  shop('doordhwani', 'office', 'दूरध्वनी केंद्र', 'TELEPHONE EXCHANGE', 'acp', 'A', '#123a6b', '#ffffff', '#ffd21a', '', 'mukta8', 'mont8', 'आवाज येतोय का?', {
    of: /Telephone Exchange/i,
    over: 'CAFE FOODLUCK',
    draw: own(
      '<path d="M14 66C14 30 158 30 158 66V82H122V66C122 58 50 58 50 66V82H14z" fill="#ffd21a"/><path d="M56 74H116L146 148H26z" fill="#ffd21a"/><circle cx="86" cy="112" r="27" fill="#123a6b"/><circle cx="86" cy="112" r="9" fill="#ffd21a"/>' +
        Array.from({ length: 8 }, (_, i) => `<circle cx="${(86 + 18 * Math.cos(i * 0.72)).toFixed(1)}" cy="${(112 + 18 * Math.sin(i * 0.72)).toFixed(1)}" r="4.500" fill="#ffd21a"/>`).join(''),
    ),
  }),
  shop('veej', 'office', 'वीज बिल भरणा केंद्र', 'ELECTRICITY BILL CENTRE', 'tin', 'A', '#0a4f7a', '#ffffff', '#ffe14d', 'spark', 'mukta8', 'mont8', 'रांग इथून सुरू होते.', { of: /^MSEB/i, over: 'SUPREME KOPRA' }),
  // the same as in Kothrud
  { ...KOTHRUD.find((b) => b.id === 'badbad'), over: 'VAISHAKHI' },
  { ...KOTHRUD.find((b) => b.id === 'maruti'), over: 'SHIVLAHAR PURE VEG' },
];
