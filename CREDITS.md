# Credits and licences

The game shows the map, car and model credits under Settings, About. They must stay: the map, car and CC BY model licences require it. If a model is added or dropped, change `CREDITS` in `src/game/credits.js` and this file.

## Map and ground

| What | Source | Licence |
| --- | --- | --- |
| Streets, buildings, trees, places, metro line and footprints | © OpenStreetMap contributors, through Overpass API, 22 December 2026 | ODbL 1.0. `public/map/pune.json`, `public/map/pune.bin`, `public/map/jm.json` and everything in `public/areas/` are derived from this database and stay under ODbL |
| Building heights | © Google, [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), 2023, one height taken for each building | CC BY 4.0 or ODbL 1.0, as the user of the data prefers ([terms](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings-temporal_v1), read 22 December 2026) |
| Terrain | [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles). Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey; global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration | Free to use with this credit ([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), read 22 December 2026) |
| Soil, night sky | [Poly Haven](https://polyhaven.com) | CC0 |
| Roads and footpaths (`tools/build-ground.mjs`) | [Poly Haven](https://polyhaven.com): `asphalt_02` by Rob Tuytel, `asphalt_pit_lane` and `tarred_gravel` by Dimitrios Savva, `asphalt_04` by Jenelle van Heerden and Sergej Majboroda, `brick_pavement_03` by Charlotte Baglioni, `square_concrete_pavers`, `granite_tile_04` and `concrete_pavers` by Amal Kumar | CC0, made even, recoloured and put into one picture |
| Bark of the trees (`tools/build-trees.mjs`) | [Poly Haven](https://polyhaven.com): `bark_brown_02` by Rob Tuytel, `japanese_camphor_bark`, `chinese_hackberry_bark` and `japanese_zelkova_bark` by Charlotte Baglioni | CC0, recoloured. The leaves are painted by our own code |
| House walls: plaster, mould, cement, concrete, brick, basalt, small tiles, split stone and slabs (`tools/walls-texture.mjs`) | [Poly Haven](https://polyhaven.com): `painted_plaster_wall`, `worn_mossy_plasterwall`, `stone_block_wall` and `rustic_stone_wall_02` by Amal Kumar, `plastered_wall_04` by Rob Tuytel, `concrete_wall_008` by Dario Barresi and Charlotte Baglioni, `brick_wall_006` by Jan Burghardt, `rounded_square_tiled_wall` and `stone_tile_wall` by Charlotte Baglioni; [ambientCG](https://ambientcg.com/view?id=PaintedPlaster013): `PaintedPlaster013` | CC0, made even, recoloured and put into one picture |
| Engine | Three.js | MIT |
| Simpler versions of the cars (`src/vehicle/simpler-worker.js`) | [meshoptimizer](https://github.com/zeux/meshoptimizer), © 2016-2026 Arseny Kapoulkine | MIT, text in `public/licences.txt` |
| Film look (`src/render/look.js`) | [GT7 tone mapping](https://blog.selfshadow.com/publications/s2025-shading-course/), © 2025 Polyphony Digital Inc., changed | MIT |

## Music

| Track | Source | Licence |
| --- | --- | --- |
| "एक ते चार बंद" (Closed from one to four), driving | Words and beat written for this game. Voices and music generated from them with Google's generative AI, 23 December 2026, and marked by Google as such (SynthID) | Google claims no ownership of generated content ([terms](https://policies.google.com/terms), read 23 December 2026) |
| "आवाज येतोय का?" (Am I audible?) and "डिपर मार" (Flash your lights), driving | Words written for this game. Voices and music generated from them with Google's generative AI, 23 December 2026, and marked by Google as such (SynthID) | As above |
| "पार्किंगचा पोवाडा" (The ballad of the parking space), driving | Words written for this game. Voices and music generated from them with Google's generative AI (Google Flow Music), 25 December 2026, and marked by Google as such | As above ([Flow Music](https://www.flowmusic.app/pricing) refers to the same terms, read 25 December 2026) |
| "कट्टा" (The hangout), menus | Written for this game around the recorded dhol-tasha group below. All other instruments are computed by `tools/music/` | Part of the project |
| Dhol-tasha group in the menu track (`tools/music/thane-a.mp3`, `thane-b.mp3`, `thane-open.mp3`) | ["Dhol_Tasha_Maharashtra_Urban_2"](https://freesound.org/s/712286/), a street performance in Thane, by prospekt42 on Freesound. Three passages, stretched to an even tempo and mixed | CC0 |

## Sounds of the cars and of crashes

From [Freesound](https://freesound.org). The recordings are in `tools/sound/raw/`, `tools/sound/build.mjs` makes `public/sound/` from them. Everything else that is heard, such as nitrous, wind and the low thump under a crash, is computed in `src/game/audio.js`.

| Recording | Author | Licence | Used for |
| --- | --- | --- | --- |
| [BMWM3_01.wav](https://freesound.org/s/415276/) (`m3-road.mp3`) | ikbenraar | CC BY 4.0 | engine of the Dakkhan 88: loops at fixed revs, wind and road removed |
| [audi a4 b8 20tdi update engine set1 idle acceleration early gear shifting mono.wav](https://freesound.org/s/425397/) (`diesel-road.mp3`) | Soundholder | CC BY 3.0 | engine of the Maval 4x4: loops at fixed revs, wind and road removed, played lower |
| [Chrysler LHS tire squeal 04 (04-25-2009).wav](https://freesound.org/s/71739/) (`circles.mp3`) | audible-edge | CC0 | tyres in a drift, and darker for wheels spinning on the spot: two loops, engine removed |
| [G39-21-Tire Squeals.wav](https://freesound.org/s/438638/) (`skids.mp3`) | craigsmith | CC0 | tyres under braking and pushing wide: a loop |
| [Car Antilag (No cleanup, 32float)](https://freesound.org/s/797835/) (`anti-lag.mp3`) | modusmogulus | CC0 | bangs in the exhaust |
| [truck pickup horn honk aggressive annoyed various1.wav](https://freesound.org/s/450821/) (`pickup-horn.mp3`) | kyles | CC0 | horn of the Maval 4x4: a loop, played lower |
| [Car Horn Mercury Marquis.mp3](https://freesound.org/s/558842/) (`sedan-horn.mp3`) | DigPro120 | CC0 | horn of the Dakkhan 88: a loop, played lower |
| [Car Horn](https://freesound.org/s/431841/) (`small-car-horn.mp3`) | Audy_Leonard | CC0 | cars in the traffic: a loop |
| [CAR HORN_EU2.wav](https://freesound.org/s/563898/) (`saloon-horn.mp3`) | ebuzer | CC0 | cars in the traffic: a loop |
| [horn, hooter.WAV](https://freesound.org/s/571317/) (`scooter-horn.mp3`) | specrad1 | CC0 | two-wheelers and rickshaws: a loop |
| [BEEP BEEP.mp3](https://freesound.org/s/563346/) (`beep-horn.mp3`) | Anzbot | CC0 | rickshaws and two-wheelers, from a street in India |
| [Bus horn long.wav](https://freesound.org/s/403981/) (`bus-horn.mp3`) | arundasstp | CC BY 4.0 | buses: a loop, played a little lower |
| [school bus truck int horn honk.flac](https://freesound.org/s/451697/) (`truck-horn.mp3`) | kyles | CC0 | trucks: a loop, played lower |
| [Pipe Fall on the ground](https://freesound.org/s/789845/) (`pipe-fall.mp3`) | Zeinel-2-and-Hope-sounds-3 | CC0 | crashes, lamps, signals and posts, hit and falling: single hits, played lower |
| [banging_metal_cabinet.wav](https://freesound.org/s/163362/) (`metal-cabinet.mp3`) | MikaF | CC0 | crashes, road boards, postboxes, distribution boxes: single hits |
| [Hood Impact](https://freesound.org/s/329516/) (`hood.mp3`) | LPA134 | CC0 | crashes, bodywork: one hit |
| [Car Crash](https://freesound.org/s/237375/) (`car-crash.mp3`) | squareal | CC0 | crashes, bodywork: one hit |
| [Car Crash_M-S.wav](https://freesound.org/s/346301/) (`car-crash-2.mp3`) | PauliusI | CC0 | crashes, bodywork: one hit |
| [MTLimpt_Metal Impact Medium Bang Resonate x17](https://freesound.org/s/798843/) (`metal-thuds.mp3`) | harrisonlace | CC0 | crashes, bodywork: three hits |
| [Scooter_Fall_Over_Impact_Fiberglass_Asphalt.wav](https://freesound.org/s/395040/) (`scooter-fall.mp3`) | AslakHostaker | CC0 | crashes, two-wheelers that fall over: two falls |
| [Bike falling over.wav](https://freesound.org/s/707010/) (`bike-fall.mp3`) | MioMeg | CC0 | crashes, two-wheelers that fall over: one fall |
| [wooden-crate-break2.wav](https://freesound.org/s/667652/) (`crate-break.mp3`) | DeltaCode | CC0 | crashes, stalls and benches: one hit |
| [Crate Break 4.wav](https://freesound.org/s/66780/) (`crate-break-2.mp3`) | kevinkace | CC0 | crashes, stalls and benches: one hit |
| [IMPACT_GLASS_BIG_WINDOW_PANE_SMASH_HAMMER_LOUD_NTG3_H4N_20120513.wav](https://freesound.org/s/155620/) (`window-smash.mp3`) | samueljustice00 | CC0 | crashes, bus stops: breaking glass |
| [Glass Crash](https://freesound.org/s/805170/) (`glass-crash.mp3`) | mrspivey | CC0 | crashes, bus stops: breaking glass |
| [Glass Smash.wav](https://freesound.org/s/244238/) (`glass-smash.mp3`) | chewiesmissus | CC0 | crashes, bus stops: breaking glass |
| [Trash Can Slams Denoised 02](https://freesound.org/s/873435/) (`bin-slams.mp3`) | loganzsound | CC0 | crashes, plastic bins: two hits |
| [Trash can falling](https://freesound.org/s/498434/) (`bin-fall.mp3`) | Nestra | CC0 | crashes, plastic bins: one fall |
| [Steel_Disk_Scraping_Concrete_2.wav](https://freesound.org/s/340608/) (`steel-scrape.mp3`) | mickyman5000 | CC0 | crashes, bodywork along a wall: made into a loop |

## Cars you can drive

| Model | Author | Licence | Changes |
| --- | --- | --- | --- |
| [Low Poly Car - BMW E30 1985 White](https://sketchfab.com/3d-models/9dea494b447e442fafbddfc7eccbf158) | ROH3D | CC BY 4.0 | base of the Dakkhan 88: badges, roundels, lettering, number plates and the maker's grille removed; body re-meshed with its normal map worked in, panel gaps and trim cut from its texture, no textures kept; new grille, headlamps, tail lamp lenses, wheels, tyres, brakes, exhaust, wipers and plates; steering wheel moved to the right; lowered |
| [Mahindra - Thar Roxx](https://sketchfab.com/3d-models/mahindra-thar-roxx-f85210fe98774b7fab1199d8ee151ead) | ansari_studios | CC BY 4.0 | base of the Maval 4x4: all names, badges and number plates removed, hidden faces left out, new lamps, tyres, brakes and cabin, names in Marathi added |
| [Generic hand](https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand) of the WebXR Input Profiles 1.0.20 (`data/raw/hand_left.glb`, `hand_right.glb`) | Amazon | MIT, text in `public/licences.txt` | hands of the driver in the cockpit: posed on the wheel and the levers, sleeves, watch and thread added. Everything else in the cockpit is modelled by our own code in `tools/cabin/` |

## Traffic, street furniture and people

| Model | Author | Licence | Changes |
| --- | --- | --- | --- |
| [Autorickshaw1](https://sketchfab.com/3d-models/51e82b5a013e4eb182a5ba69cef13b5a) | IanWhittaker | CC BY 4.0 | recoloured as in Pune with a black hood, lamps, plates and driver added, simplified |
| [Generic Town Bus](https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd) | own.guest | CC BY 4.0 | lettering removed, repainted, painted windows, Marathi route board, lamps, simplified |
| [Hindustan Ambassador](https://sketchfab.com/3d-models/a84ef7126b2b43adb7b4b28a4d42e5fb) | rSquare | CC BY 4.0 | paint made neutral, plates, simplified |
| [Italian compact car - Low poly model](https://sketchfab.com/3d-models/1fc5596cd7124e4ebb2e23b1d4439fc6) | Daniel Zhabotinsky | CC BY 4.0 | paint made neutral, plates, simplified |
| [Generic sedan 1983 - Low poly model](https://sketchfab.com/3d-models/eea2763894544966b76463b0923266c0) | Daniel Zhabotinsky | CC BY 4.0 | paint made neutral, plates, simplified |
| [Honda City 2017](https://sketchfab.com/3d-models/honda-city-2017-75671276d4da476294202a5dc050a99e) | dewa | CC BY 4.0 | emblems, lamp glass and the signs on the wheels removed, paint made neutral, plates, simplified |
| [Modern Hatchback - Low Poly model](https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd) | Daniel Zhabotinsky | CC BY 4.0 | interior removed, paint made neutral, plates, simplified |
| [Tata Nano](https://sketchfab.com/3d-models/b40695a12723449dbdc5976700c8f1b6) | BumpkinCZ | CC BY 4.0 | emblems, interior and lamp glass removed, paint made neutral, narrower, plates, simplified |
| [Light Commercial Truck '07- Low poly model](https://sketchfab.com/3d-models/3be03b6a43aa41898c9ca806b8787052) | Daniel Zhabotinsky | CC BY 4.0 | repainted, Marathi lettering and plates added, simplified |
| [Japanese Mini Truck](https://sketchfab.com/3d-models/d5d938791b30473498507ade5ad92066) | chirag.swamy.1993 | CC BY 4.0 | plate repainted, paint made neutral, simplified |
| [Old Scooter](https://sketchfab.com/3d-models/5e9b5072b2224ba982366490ad5f31d9) | Nadia Ribitis | CC BY 4.0 | ground disc, flowers, badges and plate removed, paint made neutral, simplified, rider added |
| [MOPED Derbi DS-50 Scooter](https://sketchfab.com/3d-models/5e3ba0954ffc4a8f853c86cb7fdaa91b) | Scanamatics | CC BY 4.0 | marks painted over, paint made neutral, lamps, mirror stalk and plate added, simplified |
| [pulsar 135 ls](https://sketchfab.com/3d-models/36d04d99171e4d59b540c25d8650dbd5) | e-restrepo1114 | CC BY 4.0 | recoloured, name and marks painted over, plate added, simplified, rider added |
| [Classic Motorcycle](https://sketchfab.com/3d-models/4b76c94d593b4dc297d91c5c545193da) | Mora | CC BY 4.0 | recoloured, plate added, simplified, rider added |
| [Bhelpuri Shop By Ajay /indian local shop](https://sketchfab.com/3d-models/b8449c559da9434fbcdfcfcc92a5a082) | AJ_AY | CC BY 4.0 | all lettering repainted in Marathi, lamp added, simplified |
| [Indian street food cart and vendor](https://sketchfab.com/3d-models/c2106d6c043f486c8f17275c315326d8) | Mrinal Kukreti | CC BY 4.0 | vendor, pole, wires and carpet removed, banner repainted in Marathi, bulb added, simplified |
| [Bus stop](https://sketchfab.com/3d-models/f0e7ff79b95d461bb69f5e927b5db062) | Mentalist | CC BY 4.0 | floor and bin removed, invented advert, simplified |
| [Indian Post Box](https://sketchfab.com/3d-models/59fba50057104b9c9322e4827813ab05) | Geeky_ | CC BY 4.0 | simplified |
| [Classic Park Bench (Low Poly)](https://sketchfab.com/3d-models/01a5b64427984632bb44242da3813bb1) | Berk Gedik | CC BY 4.0 | simplified |
| [Dog](https://sketchfab.com/3d-models/a89b49b3d9c647a8805d8d5287f47f48) | Yury Misiyuk | CC BY 4.0 | coloured as a street dog, simplified |
| [Cow](https://sketchfab.com/3d-models/99d333e3b4e4470a8d7d38436489c001) | Josué Boisvert | CC BY 4.0 | simplified |
| [Coconut Tree Low poly](https://sketchfab.com/3d-models/8c5d6b661b2f4c37834d87cd187eb907) | Pixel_Monster | CC BY 4.0 | only the trunk kept, new fronds and coconuts modelled |
| [Petrol Station Bowser](https://sketchfab.com/3d-models/2e0a62feaaa1437b80883571ebc4780e) | sixpence | CC BY 4.0 | logo and lettering repainted, simplified |
| [Plastic Water Tank](https://sketchfab.com/3d-models/b4de261f3ad94b1c8d91070fbdca3d08) | Akshat | CC BY 4.0 | simplified |
| [air conditioner](https://sketchfab.com/3d-models/54c589e52a8e4809866c8c97b7584e4d) | altncaglar | CC BY 4.0 | only its front and side pictures, on a new simple model |
| [Rusty House Satellite Dish](https://sketchfab.com/3d-models/929f056abe02416da19d7b1aa805d235) | TomasKiniulis | CC BY 4.0 | rust turned grey, simplified |
| [Barrier & Traffic Cone Pack](https://sketchfab.com/3d-models/23c4dfca76a24bf0b21894847867af2a) | Sabri Ayeş | CC BY 4.0 | two pieces taken out, simplified |
| [Low Poly People Free Sample Pack](https://sketchfab.com/3d-models/f2616c6a06c44841bf1ddf5e9486571e) | Denys Almaral | CC BY 4.0 | six figures taken out, one posed walking, recoloured, saree and kurta modelled, smoothed, simplified |
| [Utility Box 02](https://polyhaven.com/a/utility_box_02) | Poly Haven | CC0 | simplified |
| [Plastic Monobloc Chair 01](https://polyhaven.com/a/plastic_monobloc_chair_01) | Poly Haven | CC0 | simplified, table added |

## Models seen in shop interiors

These were rendered to pictures (`public/tex/rooms.webp`). The models are not shipped.

| Model | Author | Licence | Use |
| --- | --- | --- | --- |
| [Mannequin Female](https://sketchfab.com/3d-models/5e9898a1ac2048d89fbcdfdb55f8c6b0) | sketchpunk | CC BY 4.0 | recoloured plain, dressed, rendered to an image |
| [Blue Sneaker](https://sketchfab.com/3d-models/75c97069e89c4d84ab36922b77a97678) | meerschaumdigital | CC BY 4.0 | tinted, rendered to an image |
| [Sneaker](https://sketchfab.com/3d-models/647fc7d0e3ea47d0a9c325060831ab0c) | meerschaumdigital | CC BY 4.0 | tinted, rendered to an image |
| [Creative Commons Sandals](https://sketchfab.com/3d-models/af3c587256c146baa928c71ffe9eff77) | rafuq | CC BY 4.0 | tinted, rendered to an image |
| [Barber Shop Chair 01](https://polyhaven.com/a/BarberShopChair_01) | Fernando Quinn | CC0 | shown in a shop interior picture |
| [Cash Register 01](https://polyhaven.com/a/CashRegister_01) | Joe Seabuhr | CC0 | shown in a shop interior picture |
| [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers | CC0 | shown in a shop interior picture |
| [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers | CC0 | shown in a shop interior picture |
| [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | CC0 | shown in a shop interior picture |
| [Ceiling Fan](https://polyhaven.com/a/ceiling_fan) | Ulan Cabanilla | CC0 | shown in a shop interior picture |
| [Plastic Monobloc Chair 01](https://polyhaven.com/a/plastic_monobloc_chair_01) | Kuutti Siitonen | CC0 | shown in a shop interior picture |
| [Bar Chair Round 01](https://polyhaven.com/a/bar_chair_round_01) | Dairon Sanchez | CC0 | shown in a shop interior picture |
| [Brass Pot 01](https://polyhaven.com/a/brass_pot_01) | Rico Cilliers | CC0 | shown in a shop interior picture |
| [Brass Pot 02](https://polyhaven.com/a/brass_pot_02) | Rico Cilliers | CC0 | shown in a shop interior picture |
| [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm | CC0 | shown in a shop interior picture |
| [Food Apple 01](https://polyhaven.com/a/food_apple_01) | Oliver Harries | CC0 | shown in a shop interior picture |
| [Food Kiwi 01](https://polyhaven.com/a/food_kiwi_01) | Oliver Harries | CC0 | shown in a shop interior picture |
| [Food Lime 01](https://polyhaven.com/a/food_lime_01) | Oliver Harries | CC0 | shown in a shop interior picture |
| [Food Pomegranate 01](https://polyhaven.com/a/food_pomegranate_01) | Oliver Harries | CC0 | shown in a shop interior picture |
| [Strawberry Chocolate Cake](https://polyhaven.com/a/strawberry_chocolate_cake) | Kuutti Siitonen | CC0 | shown in a shop interior picture |
| [Carrot Cake](https://polyhaven.com/a/carrot_cake) | Greg Zaal, James Ray Cock | CC0 | shown in a shop interior picture |
| [Wall Clock](https://polyhaven.com/a/wall_clock) | PierreB3D | CC0 | shown in a shop interior picture |
| [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | CC0 | shown in a shop interior picture |
| [Tea Set 01](https://polyhaven.com/a/tea_set_01) | James Ray Cock, Rico Cilliers, Jurita Burger | CC0 | shown in a shop interior picture |
| [Metal Stool 01](https://polyhaven.com/a/metal_stool_01) | Ulan Cabanilla | CC0 | shown in a shop interior picture |
| [Hanging Industrial Lamp](https://polyhaven.com/a/hanging_industrial_lamp) | Kuutti Siitonen | CC0 | shown in a shop interior picture |
| [Jug 01](https://polyhaven.com/a/jug_01) | Kuutti Siitonen | CC0 | shown in a shop interior picture |

## Fonts

Used to draw lettering into pictures and shapes, under the SIL Open Font License 1.1. No font file is shipped.

| Font | Designers |
| --- | --- |
| [Baloo 2](https://fonts.google.com/specimen/Baloo+2) | Ek Type |
| [Yatra One](https://fonts.google.com/specimen/Yatra+One) | Catherine Leigh Schmidt |
| [Modak](https://fonts.google.com/specimen/Modak) | Ek Type |
| [Teko](https://fonts.google.com/specimen/Teko) | Indian Type Foundry |
| [Mukta](https://fonts.google.com/specimen/Mukta) | Ek Type |
| [Rozha One](https://fonts.google.com/specimen/Rozha+One) | Indian Type Foundry |
| [Tiro Devanagari Marathi](https://fonts.google.com/specimen/Tiro+Devanagari+Marathi) | Tiro Typeworks, John Hudson, Fiona Ross, Paul Hanslow |
| [Poppins](https://fonts.google.com/specimen/Poppins) | Indian Type Foundry, Jonny Pinhorn, Ninad Kale |
| [Anek Devanagari](https://fonts.google.com/specimen/Anek+Devanagari) | Ek Type |
| [Kalam](https://fonts.google.com/specimen/Kalam) | Indian Type Foundry |
| [Amita](https://fonts.google.com/specimen/Amita) | Eduardo Tunni, Brian Bonislawsky |
| [Rajdhani](https://fonts.google.com/specimen/Rajdhani) | Indian Type Foundry |
| [Jaini](https://fonts.google.com/specimen/Jaini) | Ek Type |
| [Gotu](https://fonts.google.com/specimen/Gotu) | Ek Type |
| [Hind](https://fonts.google.com/specimen/Hind) | Indian Type Foundry |
| [Tillana](https://fonts.google.com/specimen/Tillana) | Indian Type Foundry |
| [Laila](https://fonts.google.com/specimen/Laila) | Indian Type Foundry |
| [Sarpanch](https://fonts.google.com/specimen/Sarpanch) | Indian Type Foundry |
| [Vesper Libre](https://fonts.google.com/specimen/Vesper+Libre) | Mota Italic |
| [Noto Serif Devanagari](https://fonts.google.com/specimen/Noto+Serif+Devanagari) | Google |
| [Ranga](https://fonts.google.com/specimen/Ranga) | TipTopTyp |
| [Pacifico](https://fonts.google.com/specimen/Pacifico) | Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova |
| [Lobster](https://fonts.google.com/specimen/Lobster) | Impallari Type |
| [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue) | Ryoichi Tsunekawa |
| [Anton](https://fonts.google.com/specimen/Anton) | Vernon Adams |
| [Playfair Display](https://fonts.google.com/specimen/Playfair+Display) | Claus Eggers Sørensen |
| [Cinzel](https://fonts.google.com/specimen/Cinzel) | Natanael Gama |
| [Righteous](https://fonts.google.com/specimen/Righteous) | Astigmatic |
| [Bungee](https://fonts.google.com/specimen/Bungee) | David Jonathan Ross |
| [Great Vibes](https://fonts.google.com/specimen/Great+Vibes) | Robert Leuschke |
| [Fredoka](https://fonts.google.com/specimen/Fredoka) | Milena Brandão, Hafontia |
| [Audiowide](https://fonts.google.com/specimen/Audiowide) | Astigmatic |
| [Black Ops One](https://fonts.google.com/specimen/Black+Ops+One) | James Grieshaber, Eben Sorkin |
| [Rubik](https://fonts.google.com/specimen/Rubik) | Hubert and Fischer, Meir Sadan, Cyreal, Daniel Grumer, Omaima Dajani |
| [Limelight](https://fonts.google.com/specimen/Limelight) | Nicole Fally, Sorkin Type |
| [Jost](https://fonts.google.com/specimen/Jost) | Owen Earl |
| [Nunito](https://fonts.google.com/specimen/Nunito) | Vernon Adams, Cyreal, Jacques Le Bailly |
| [Montserrat](https://fonts.google.com/specimen/Montserrat) | Julieta Ulanovsky, Sol Matas, Juan Pablo del Peral, Jacques Le Bailly |

## Drawn for this game

Shop signs, road boards, adverts, the app icon and every landmark in `src/world/city/landmarks.js` are original work. Shop names, adverts and number plates are invented. Any match with a real business is unintended.

## Photos used only for reference

These were looked at while modelling the landmarks. None are included in the game.

- FergussonCollegeMainBuilding.jpg (Public domain)
- Fergusson College, Entrance.JPG (CC BY-SA 3.0)
- Fergusson College (3).JPG (CC BY-SA 3.0)
- Fergusson College (2).JPG (CC BY-SA 3.0)
- Fergusson College (5).JPG (CC BY-SA 3.0)
- Fergusson College (4).JPG (CC BY-SA 3.0)
- Fergusson college campus buildings1-Pune-Maharashtra.jpg (CC BY-SA 4.0)
- Fergusson College , Main.jpg (CC BY-SA 4.0)
- Fergusson College.jpg (CC BY-SA 3.0)
- Coffee Good Luck in Pune (2025).jpg (CC BY-SA 4.0)
- View from the road of Pataleshwar Cave Temple, Pune.jpg (CC BY-SA 4.0)
- Front Approach of Pataleshwar Cave Temple, Pune.jpg (CC BY-SA 4.0)
- Nandi Bull Temple at Pataleshwar Cave Temple, Pune.jpg (CC BY-SA 4.0)
- Pataleshwar caves -Pune -Maharashtra - 001.jpg (CC BY-SA 4.0)
- Pataleshwar Caves-Pune-Maharashtra-N-MH-M63.jpg (CC BY-SA 4.0)
- Pataleshwar Caves - Main Temple Entrance.jpg (CC BY-SA 4.0)
- Pataleshwar Caves.jpg (CC BY-SA 4.0)
- Sambhaji Maharaj.JPG (CC BY-SA 3.0)
- Garware Bridge statue.JPG (CC BY-SA 3.0)
- Garware Bridge.JPG (CC BY-SA 3.0)
- Garware circle (2).JPG (CC BY-SA 3.0)
- Garware circle in Pune.JPG (CC BY-SA 3.0)
- Chhatrapati Sambhaji Maharaj.jpg (CC BY-SA 3.0)
- Garware Chowk in pune by vaibhav rane.JPG (CC BY-SA 3.0)
- Shree Sambhaji Maharaj statue Deccan.JPG (CC BY-SA 3.0)
- Sambhaji Raje Bhosale Statue at Pune.jpg (CC BY-SA 3.0)
- Deccan Gymkhana metro station as seen from the footbridge near the bus stop.jpg, DesiBoy101 (CC BY 4.0)
- Fergusson College , Main Building.jpg, Himanshu Rane (CC BY-SA 4.0)
- Fergusson college campus buildings2-Pune-Maharashtra.jpg, सुबोध कुलकर्णी (CC BY-SA 4.0)
- Metro entering Chhatrapati Sambhaji Udyan metro station.jpg, DesiBoy101 (CC BY 4.0)
- Tukaram Paduka Mandir on FC Road - panoramio.jpg, Deepak Patil (CC BY-SA 3.0)
- View of Deccan Gymkhana metro station on the banks of Mutha River from Kakasaheb Gadgil Bridge, Pune.jpg, DesiBoy101 (CC BY-SA 4.0)
- Work in progress of Deccan Gymkhana metro station on the banks on Mutha River, Pune.jpg, DesiBoy101 (CC BY-SA 4.0)
- 100 year old Post office at Deccan Gymkhana.jpg, Viji1515 (CC BY-SA 4.0)
- Dnyaneshwar Maharaj Paduka Mandir off FC Road - panoramio.jpg, Deepak Patil (CC BY-SA 3.0)
- Fergusson College Main 1.JPG, Sayitaintsojoe (CC BY-SA 3.0)
- Kakasaheb Gadgil Bridge on Mutha River as viewed from the riverside road in Pune.jpg, DesiBoy101 (CC BY-SA 4.0)
- Chhatrapati Sambhaji Udyan metro station.jpg, DesiBoy101 (CC BY 4.0)
- Sambhaji Garden metro station view from footbridge.jpg, DesiBoy101 (CC BY 4.0)
- Sambhaji Udyan metro station as seen from the Chhatrapati Sambhaji Udyan.jpg, DesiBoy101 (CC BY 4.0)
- Side Facade of Bal Gandharva Ranga Mandir.jpg, DesiBoy101 (CC BY 4.0)
- Tanpura Bridge illuminated (18996).jpg, DesiBoy101 (CC BY 4.0)
- Chhatrapati Sambhaji Udyan metro station as seen from the Chhatrapati Sambhaji Udyan.jpg, DesiBoy101 (CC BY 4.0)
- Tanpura Bridge illuminated (72442).jpg, DesiBoy101 (CC BY 4.0)
- Chhatrapati Sambhaji Udyan metro station as seen from the Sambhaji Udyan.jpg, DesiBoy101 (CC BY 4.0)
- Closeup of side facade of Bal Gandharva Ranga Mandir.jpg, DesiBoy101 (CC BY 4.0)
- Chhatrapati Sambhaji Udyan metro station illuminated entrance.jpg, DesiBoy101 (CC BY 4.0)
- Fergusson College Main Gate - panoramio.jpg, Tushar Vhankate (CC BY 3.0)
- Gate 4 of Chhatrapati Sambhaji Udyan metro station.jpg, DesiBoy101 (CC BY 4.0)
- Main Gate Fergusson College - panoramio.jpg, Deepak Patil (CC BY-SA 3.0)
- Skywalk connecting JM Road to Deccan Gymkhana metro station, Pune.jpg, DesiBoy101 (CC BY 4.0)
- Tanpura Bridge illuminated.jpg, DesiBoy101 (CC BY 4.0)
- Tukaram Maharaj Mandir on FC Road - panoramio.jpg, Deepak Patil (CC BY-SA 3.0)
- WIP of skywalk connecting to Sambhaji Garden metro station on the banks of Mutha River, Pune.jpg, DesiBoy101 (CC BY-SA 4.0)
- Deccan Gymkhana metro station illuminated.jpg, DesiBoy101 (CC BY 4.0)
- WIP of footbridge to Deccan Gymkhana metro station (15148).jpg, DesiBoy101 (CC BY 4.0)
- WIP of footbridge to Deccan Gymkhana metro station (48238).jpg, DesiBoy101 (CC BY 4.0)
- WIP of footbridge to Deccan Gymkhana metro station (43895).jpg, DesiBoy101 (CC BY 4.0)
- WIP of footbridge to Deccan Gymkhana metro station (52007).jpg, DesiBoy101 (CC BY 4.0)
- Shree Sadguru Jangli Maharaj Mandir.JPG, Shrutuja Shirke (CC BY-SA 3.0)
- Jangli Maharaj Mandir.JPG, Darkhorsedaiko (CC BY-SA 3.0)
- Deccan bus stand.jpg, Sankalp Dravid (CC BY 3.0)
- [Altered facade of Yashwantrao Chavan Natya Gruha.jpg](https://commons.wikimedia.org/wiki/File:Altered_facade_of_Yashwantrao_Chavan_Natya_Gruha.jpg), DesiBoy101 (CC BY 4.0)
- [Yashwantrao Chavan NatyaGruha - Pune By Pattu.jpg](https://commons.wikimedia.org/wiki/File:Yashwantrao_Chavan_NatyaGruha_-_Pune_By_Pattu.jpg), Mahendrapatnaik (CC BY-SA 3.0)
- [Yashwant Rao Chavan Natyagriha On Karve Road by praveen thumma.jpg](https://commons.wikimedia.org/wiki/File:Yashwant_Rao_Chavan_Natyagriha_On_Karve_Road_by_praveen_thumma.jpg), Praveen Thumma (CC BY-SA 3.0)
- [Kothrud bus stand karve rd - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Kothrud_bus_stand_karve_rd_-_panoramio.jpg), Abhay Bhosale (CC BY-SA 3.0)
- [Kothrud bus stand.jpg](https://commons.wikimedia.org/wiki/File:Kothrud_bus_stand.jpg), Sankalp Dravid (CC BY 3.0)
- [Bus at kothrud stand.jpg](https://commons.wikimedia.org/wiki/File:Bus_at_kothrud_stand.jpg), Sankalp Dravid (CC BY 3.0)
- [DKKarve.PuneOct2011.jpg](https://commons.wikimedia.org/wiki/File:DKKarve.PuneOct2011.jpg), Raganesh (CC BY-SA 3.0)
- [Dr Dhondo Keshav Karve.jpg](https://commons.wikimedia.org/wiki/File:Dr_Dhondo_Keshav_Karve.jpg), Praveen Thumma (CC BY-SA 3.0)
- [Vanaz metro station.jpg](https://commons.wikimedia.org/wiki/File:Vanaz_metro_station.jpg), Sanjeev4125 (CC BY-SA 4.0)
- [Anand Nagar (Pune) metro station.jpg](https://commons.wikimedia.org/wiki/File:Anand_Nagar_%28Pune%29_metro_station.jpg), Sanjeev4125 (CC BY-SA 4.0)
- [Entrance of Ideal Colony metro station, Pune.jpg](https://commons.wikimedia.org/wiki/File:Entrance_of_Ideal_Colony_metro_station,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Train arriving at the Ideal Colony metro station, Pune.jpg](https://commons.wikimedia.org/wiki/File:Train_arriving_at_the_Ideal_Colony_metro_station,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Entry gate to Mrutyunjayeshwar Mandir, Pune.jpg](https://commons.wikimedia.org/wiki/File:Entry_gate_to_Mrutyunjayeshwar_Mandir,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Mrutyunjayeshwar Mandir, Pune.jpg](https://commons.wikimedia.org/wiki/File:Mrutyunjayeshwar_Mandir,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Entrance of Mrutyunjayeshwar Temple, Pune.jpg](https://commons.wikimedia.org/wiki/File:Entrance_of_Mrutyunjayeshwar_Temple,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Paud-Phata-Flyover.jpg](https://commons.wikimedia.org/wiki/File:Paud-Phata-Flyover.jpg), Rsrikanth05 (CC BY-SA 4.0)
- [Swa Vir Savarkar Uddan Pull.jpg](https://commons.wikimedia.org/wiki/File:Swa_Vir_Savarkar_Uddan_Pull.jpg), Suraj Digrase (CC0)
- [Exterior of Nal Stop metro station.jpg](https://commons.wikimedia.org/wiki/File:Exterior_of_Nal_Stop_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Closeup of Nal Stop metro station exterior.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_Nal_Stop_metro_station_exterior.jpg), DesiBoy101 (CC BY 4.0)
- [Nal Stop metro station exterior.jpg](https://commons.wikimedia.org/wiki/File:Nal_Stop_metro_station_exterior.jpg), DesiBoy101 (CC BY 4.0)
- [Nal Stop metro station illuminated.jpg](https://commons.wikimedia.org/wiki/File:Nal_Stop_metro_station_illuminated.jpg), DesiBoy101 (CC BY 4.0)
- [View from Nal Stop metro station in the morning.jpg](https://commons.wikimedia.org/wiki/File:View_from_Nal_Stop_metro_station_in_the_morning.jpg), DesiBoy101 (CC BY 4.0)
- [Main building of SNDT College, Pune.jpg](https://commons.wikimedia.org/wiki/File:Main_building_of_SNDT_College,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [AGC, Garware College Metro Station.jpg](https://commons.wikimedia.org/wiki/File:AGC,_Garware_College_Metro_Station.jpg), ZolPushpa (CC BY 4.0)
- [Garware College metro station.jpg](https://commons.wikimedia.org/wiki/File:Garware_College_metro_station.jpg), Sanjeev4125 (CC BY-SA 4.0)
- [View of Vimlabai Garware School from Karve Road, Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Vimlabai_Garware_School_from_Karve_Road,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Old building of Vimlabai Garware High School, Pune.jpg](https://commons.wikimedia.org/wiki/File:Old_building_of_Vimlabai_Garware_High_School,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Old building of Vimlabai Garware School, Pune.jpg](https://commons.wikimedia.org/wiki/File:Old_building_of_Vimlabai_Garware_School,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Entry gate of Vimlabai Garware School, Pune.jpg](https://commons.wikimedia.org/wiki/File:Entry_gate_of_Vimlabai_Garware_School,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Left side view of Vimlabai Garware School old building, Pune.jpg](https://commons.wikimedia.org/wiki/File:Left_side_view_of_Vimlabai_Garware_School_old_building,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Right side view of Vimlabai Garware School, Pune.jpg](https://commons.wikimedia.org/wiki/File:Right_side_view_of_Vimlabai_Garware_School,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Entrance of Vimlabai Garware School's old building, Pune.jpg](https://commons.wikimedia.org/wiki/File:Entrance_of_Vimlabai_Garware_School%27s_old_building,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Signboard of Vimlabai Garware School, Pune.jpg](https://commons.wikimedia.org/wiki/File:Signboard_of_Vimlabai_Garware_School,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [St. Crispin's Church building, Pune.jpg](https://commons.wikimedia.org/wiki/File:St._Crispin%27s_Church_building,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Side view of St. Crispin's Church, Pune.jpg](https://commons.wikimedia.org/wiki/File:Side_view_of_St._Crispin%27s_Church,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [St. Crispin's Church, Pune.jpg](https://commons.wikimedia.org/wiki/File:St._Crispin%27s_Church,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Gate of St. Crispin's Home.jpg](https://commons.wikimedia.org/wiki/File:Gate_of_St._Crispin%27s_Home.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Bhadait Misal, Karve Road, Pune.jpg](https://commons.wikimedia.org/wiki/File:Bhadait_Misal,_Karve_Road,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Savarkar Smarak Karve Road.JPG](https://commons.wikimedia.org/wiki/File:Savarkar_Smarak_Karve_Road.JPG), Darkhorsedaiko (CC BY-SA 3.0)
- [Sawarkar smarak (1).jpg](https://commons.wikimedia.org/wiki/File:Sawarkar_smarak_%281%29.jpg), Mayurthopate (CC BY-SA 3.0)
- [Sawarkar smarak (3).jpg](https://commons.wikimedia.org/wiki/File:Sawarkar_smarak_%283%29.jpg), Mayurthopate (CC BY-SA 3.0)
- [AGC, Main Building.jpg](https://commons.wikimedia.org/wiki/File:AGC,_Main_Building.jpg), ZolPushpa (CC BY 4.0)
- [Abasaheb Garware College.JPG](https://commons.wikimedia.org/wiki/File:Abasaheb_Garware_College.JPG), Darkhorsedaiko (CC BY-SA 3.0)
- [MESAG1.jpg](https://commons.wikimedia.org/wiki/File:MESAG1.jpg), सुबोध कुलकर्णी (CC BY-SA 4.0)
- [Garware College (1).jpg](https://commons.wikimedia.org/wiki/File:Garware_College_%281%29.jpg), Mayurthopate (CC BY-SA 3.0)
- [SNDT Womens College.jpg](https://commons.wikimedia.org/wiki/File:SNDT_Womens_College.jpg), AnubhavSinha (CC BY-SA 3.0)
- [PMPML-Market-Yard-Depot.jpg](https://commons.wikimedia.org/wiki/File:PMPML-Market-Yard-Depot.jpg), Rsrikanth05 (CC BY-SA 4.0)
- [Closeup of Shivaji statue, SSPMS, Pune.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_Shivaji_statue,_SSPMS,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Left side view of Shivaji statue in SSPMS complex, Pune.jpg](https://commons.wikimedia.org/wiki/File:Left_side_view_of_Shivaji_statue_in_SSPMS_complex,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Right side of Shivaji statue in SSPMS campus, Pune.jpg](https://commons.wikimedia.org/wiki/File:Right_side_of_Shivaji_statue_in_SSPMS_campus,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Shivaji statue, SSPMS, Pune 01.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_statue,_SSPMS,_Pune_01.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Shivaji statue, Ambegao Khurd 01.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_statue,_Ambegao_Khurd_01.jpg), Pratishkhedekar (CC BY-SA 4.0)
- [Shivaji statue, Ambegao Khurd 02.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_statue,_Ambegao_Khurd_02.jpg), Pratishkhedekar (CC BY-SA 4.0)
- [Shivaji statue, Ambegao Khurd 03.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_statue,_Ambegao_Khurd_03.jpg), Pratishkhedekar (CC BY-SA 4.0)
- [Shivaji statue, Ambegao Khurd 04.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_statue,_Ambegao_Khurd_04.jpg), Pratishkhedekar (CC BY-SA 4.0)
- [Shivaji's statue, Shivaji Park, Mumbai 05.jpg](https://commons.wikimedia.org/wiki/File:Shivaji%27s_statue,_Shivaji_Park,_Mumbai_05.jpg), Pratishkhedekar (CC BY-SA 4.0)
- [Shivaji Statue, NDA, Pune.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_Statue,_NDA,_Pune.jpg), Amit20081980 (CC BY-SA 3.0)
- [Shivaji Statue Apollo Bunder Side View.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_Statue_Apollo_Bunder_Side_View.jpg), AroundTheGlobe (CC BY-SA 3.0)
- [Chatrapati Shivaji Maharaj Statue at Pune Cantonment - 2021.jpg](https://commons.wikimedia.org/wiki/File:Chatrapati_Shivaji_Maharaj_Statue_at_Pune_Cantonment_-_2021.jpg), Raganesh (Mukund Kaduskar) (CC BY-SA 4.0)
- [Shivdarshan, Pune.jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Shivdarshan, Pune (51508).jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune_%2851508%29.jpg), DesiBoy101 (CC BY 4.0)
- [Shivdarshan, Pune (52398).jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune_%2852398%29.jpg), DesiBoy101 (CC BY 4.0)
- [Shivdarshan, Pune (70910).jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune_%2870910%29.jpg), DesiBoy101 (CC BY 4.0)
- [Shivdarshan, Pune (78002).jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune_%2878002%29.jpg), DesiBoy101 (CC BY 4.0)
- [Shivdarshan, Pune (83199).jpg](https://commons.wikimedia.org/wiki/File:Shivdarshan,_Pune_%2883199%29.jpg), DesiBoy101 (CC BY 4.0)
- [Chavan Bridge on Mutha River as seen from the riverbank in Pune.jpg](https://commons.wikimedia.org/wiki/File:Chavan_Bridge_on_Mutha_River_as_seen_from_the_riverbank_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Yashwantrao Chavan Bridge from one end near Poona Hospital.jpg](https://commons.wikimedia.org/wiki/File:View_of_Yashwantrao_Chavan_Bridge_from_one_end_near_Poona_Hospital.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Yashwantrao Chavan Bridge from the nearby staircase to ghat in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Yashwantrao_Chavan_Bridge_from_the_nearby_staircase_to_ghat_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Yashwantrao Chavan Bridge illuminated 1.jpg](https://commons.wikimedia.org/wiki/File:Yashwantrao_Chavan_Bridge_illuminated_1.jpg), DesiBoy101 (CC BY 4.0)
- [Mutha river as seen from Sambhaji Udyan metro station skywalk.jpg](https://commons.wikimedia.org/wiki/File:Mutha_river_as_seen_from_Sambhaji_Udyan_metro_station_skywalk.jpg), DesiBoy101 (CC BY 4.0)
- [View of Ghorpade Ghat from Shivaji Bridge in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Ghorpade_Ghat_from_Shivaji_Bridge_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Panchaleshwar Ghat and Sambhaji Bridge from the riverside road in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Panchaleshwar_Ghat_and_Sambhaji_Bridge_from_the_riverside_road_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of river bank from Chhatrapati Sambhaji Udyan metro station.jpg](https://commons.wikimedia.org/wiki/File:View_of_river_bank_from_Chhatrapati_Sambhaji_Udyan_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Closeup of a unit of Sambhaji Bridge on Mutha River in Pune.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_a_unit_of_Sambhaji_Bridge_on_Mutha_River_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Full view of Sambhaji Bridge illuminated 6.jpg](https://commons.wikimedia.org/wiki/File:Full_view_of_Sambhaji_Bridge_illuminated_6.jpg), DesiBoy101 (CC BY 4.0)
- [Plaque on Sambhaji Bridge, Pune.jpg](https://commons.wikimedia.org/wiki/File:Plaque_on_Sambhaji_Bridge,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Sambhaji Bridge, Pune.jpg](https://commons.wikimedia.org/wiki/File:Sambhaji_Bridge,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Sambhaji Bridge illuminated 2.jpg](https://commons.wikimedia.org/wiki/File:Sambhaji_Bridge_illuminated_2.jpg), DesiBoy101 (CC BY 4.0)
- [Sambhaji Bridge illuminated 1.jpg](https://commons.wikimedia.org/wiki/File:Sambhaji_Bridge_illuminated_1.jpg), DesiBoy101 (CC BY 4.0)
- [Sambhaji Bridge illuminated 4.jpg](https://commons.wikimedia.org/wiki/File:Sambhaji_Bridge_illuminated_4.jpg), DesiBoy101 (CC BY 4.0)
- [Full view of Sambhaji Bridge illuminated 1.jpg](https://commons.wikimedia.org/wiki/File:Full_view_of_Sambhaji_Bridge_illuminated_1.jpg), DesiBoy101 (CC BY 4.0)
- [Full view of Sambhaji Bridge illuminated 4.jpg](https://commons.wikimedia.org/wiki/File:Full_view_of_Sambhaji_Bridge_illuminated_4.jpg), DesiBoy101 (CC BY 4.0)
- [Inauguration plaque of Kakasaheb Gadgil Bridge in Pune.jpg](https://commons.wikimedia.org/wiki/File:Inauguration_plaque_of_Kakasaheb_Gadgil_Bridge_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Kakasaheb Gadgil Bridge on Mutha River as viewed from the riverside road in Pune.jpg](https://commons.wikimedia.org/wiki/File:Kakasaheb_Gadgil_Bridge_on_Mutha_River_as_viewed_from_the_riverside_road_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Signboard of Kakasaheb Gadgil Bridge in Pune.jpg](https://commons.wikimedia.org/wiki/File:Signboard_of_Kakasaheb_Gadgil_Bridge_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Kakasaheb Gadgil Bridge (Z Bridge) in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Kakasaheb_Gadgil_Bridge_%28Z_Bridge%29_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Kakasaheb Gadgil Bridge on Mutha River from the bridge itself.jpg](https://commons.wikimedia.org/wiki/File:View_of_Kakasaheb_Gadgil_Bridge_on_Mutha_River_from_the_bridge_itself.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Baba Bhide Bridge on Mutha River as viewed from the nearby river bank in Pune.jpg](https://commons.wikimedia.org/wiki/File:Baba_Bhide_Bridge_on_Mutha_River_as_viewed_from_the_nearby_river_bank_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Nearly submerged Baba Bhide Bridge.jpg](https://commons.wikimedia.org/wiki/File:Nearly_submerged_Baba_Bhide_Bridge.jpg), DesiBoy101 (CC BY 4.0)
- [The Famous Baba Bhide Pul.jpg](https://commons.wikimedia.org/wiki/File:The_Famous_Baba_Bhide_Pul.jpg), Sharvarism (CC BY-SA 4.0)
- [View of Baba Bhide Bridge from Kakasaheb Gadgil Bridge, Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Baba_Bhide_Bridge_from_Kakasaheb_Gadgil_Bridge,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Cable suspension bridge of Sambhaji Udyan metro station.jpg](https://commons.wikimedia.org/wiki/File:Cable_suspension_bridge_of_Sambhaji_Udyan_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Cable suspension bridge to Sambhaji Udyan metro station.jpg](https://commons.wikimedia.org/wiki/File:Cable_suspension_bridge_to_Sambhaji_Udyan_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Closeup of cable suspension bridge at Sambhaji Udyan metro station.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_cable_suspension_bridge_at_Sambhaji_Udyan_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Construction in progress of Chhatrapati Sambhaji Udyan footbridge (57344).jpg](https://commons.wikimedia.org/wiki/File:Construction_in_progress_of_Chhatrapati_Sambhaji_Udyan_footbridge_%2857344%29.jpg), DesiBoy101 (CC BY 4.0)
- [Sambhaji Udyan metro station skywalk with cable bridge in the background.jpg](https://commons.wikimedia.org/wiki/File:Sambhaji_Udyan_metro_station_skywalk_with_cable_bridge_in_the_background.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated.jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (18996).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2818996%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (63956).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2863956%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (95883).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2895883%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (21296).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2821296%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (32709).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2832709%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (72442).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2872442%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (84455).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2884455%29.jpg), DesiBoy101 (CC BY 4.0)
- [Tanpura Bridge illuminated (89288).jpg](https://commons.wikimedia.org/wiki/File:Tanpura_Bridge_illuminated_%2889288%29.jpg), DesiBoy101 (CC BY 4.0)
- [View of cable stayed bridge from Deccan Gymkhana metro station skywalk.jpg](https://commons.wikimedia.org/wiki/File:View_of_cable_stayed_bridge_from_Deccan_Gymkhana_metro_station_skywalk.jpg), DesiBoy101 (CC BY 4.0)
- [WIP of footbridge to Chhatrapati Sambhaji Udyan metro station (15638).jpg](https://commons.wikimedia.org/wiki/File:WIP_of_footbridge_to_Chhatrapati_Sambhaji_Udyan_metro_station_%2815638%29.jpg), DesiBoy101 (CC BY 4.0)
- [Deccan Gymkhana metro station as seen from the newly built sky walk.jpg](https://commons.wikimedia.org/wiki/File:Deccan_Gymkhana_metro_station_as_seen_from_the_newly_built_sky_walk.jpg), DesiBoy101 (CC BY 4.0)
- [Deccan Gymkhana metro station footbridge under construction (17081).jpg](https://commons.wikimedia.org/wiki/File:Deccan_Gymkhana_metro_station_footbridge_under_construction_%2817081%29.jpg), DesiBoy101 (CC BY 4.0)
- [Skywalk connecting JM Road to Deccan Gymkhana metro station, Pune.jpg](https://commons.wikimedia.org/wiki/File:Skywalk_connecting_JM_Road_to_Deccan_Gymkhana_metro_station,_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Skywalk to Deccan Gymkhana metro station.jpg](https://commons.wikimedia.org/wiki/File:Skywalk_to_Deccan_Gymkhana_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [View of Deccan Gymkhana metro station on the banks of Mutha River from Kakasaheb Gadgil Bridge, Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Deccan_Gymkhana_metro_station_on_the_banks_of_Mutha_River_from_Kakasaheb_Gadgil_Bridge,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [WIP of footbridge to Deccan Gymkhana metro station.jpg](https://commons.wikimedia.org/wiki/File:WIP_of_footbridge_to_Deccan_Gymkhana_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [WIP of footbridge to Deccan Gymkhana metro station (15148).jpg](https://commons.wikimedia.org/wiki/File:WIP_of_footbridge_to_Deccan_Gymkhana_metro_station_%2815148%29.jpg), DesiBoy101 (CC BY 4.0)
- [Full view of Vitthal Ramji Shinde Bridge illuminated.jpg](https://commons.wikimedia.org/wiki/File:Full_view_of_Vitthal_Ramji_Shinde_Bridge_illuminated.jpg), DesiBoy101 (CC BY 4.0)
- [View of Maharishi Vitthal Ramji Shinde Bridge from Chandrshekhar Agashe Road in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Maharishi_Vitthal_Ramji_Shinde_Bridge_from_Chandrshekhar_Agashe_Road_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Maharshi Vitthal Ramji Shinde Bridge on Mutha River which is commonly known as Gandharva Bridge.jpg](https://commons.wikimedia.org/wiki/File:View_of_Maharshi_Vitthal_Ramji_Shinde_Bridge_on_Mutha_River_which_is_commonly_known_as_Gandharva_Bridge.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Vitthal Ramji Shinde Bridge as seen from Sambhaji Udyan metro station.jpg](https://commons.wikimedia.org/wiki/File:Vitthal_Ramji_Shinde_Bridge_as_seen_from_Sambhaji_Udyan_metro_station.jpg), DesiBoy101 (CC BY 4.0)
- [Corporation Bridge near MNP.jpg](https://commons.wikimedia.org/wiki/File:Corporation_Bridge_near_MNP.jpg), Universalashic (CC BY-SA 3.0)
- [View of Jayantrao Tilak Bridge from Congress House Road in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Jayantrao_Tilak_Bridge_from_Congress_House_Road_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [View of Jayantrao Tilak Bridge from Shivaji Bridge on Mutha River in Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Jayantrao_Tilak_Bridge_from_Shivaji_Bridge_on_Mutha_River_in_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Architectural detail of Shivaji Bridge on its junction near PMC building, Pune.jpg](https://commons.wikimedia.org/wiki/File:Architectural_detail_of_Shivaji_Bridge_on_its_junction_near_PMC_building,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Plaque on Shivaji Bridge, Pune.jpg](https://commons.wikimedia.org/wiki/File:Plaque_on_Shivaji_Bridge,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)
- [Shivaji Bridge (Nava Pul or Lloyd's Bridge) Pune.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_Bridge_%28Nava_Pul_or_Lloyd%27s_Bridge%29_Pune.jpg), Pushkar Ekbote (CC BY-SA 4.0)
- [Shivaji Bridge illuminated 1.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_Bridge_illuminated_1.jpg), DesiBoy101 (CC BY 4.0)
- [Shivaji Bridge illuminated 3.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_Bridge_illuminated_3.jpg), DesiBoy101 (CC BY 4.0)
- [Closeup of Shivaji Bridge illuminated in Pune.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_Shivaji_Bridge_illuminated_in_Pune.jpg), DesiBoy101 (CC BY 4.0)
- [Closeup of Shivaji Bridge in Pune illuminated.jpg](https://commons.wikimedia.org/wiki/File:Closeup_of_Shivaji_Bridge_in_Pune_illuminated.jpg), DesiBoy101 (CC BY 4.0)
- [Shivaji bridge across Mutha river.jpg](https://commons.wikimedia.org/wiki/File:Shivaji_bridge_across_Mutha_river.jpg), Viji1515 (CC BY-SA 4.0)
- [View of Shivaji Bridge from Ghorpade Ghat, Pune.jpg](https://commons.wikimedia.org/wiki/File:View_of_Shivaji_Bridge_from_Ghorpade_Ghat,_Pune.jpg), DesiBoy101 (CC BY-SA 4.0)

This project is not affiliated with Electronic Arts, BMW or any other company, and contains none of Electronic Arts' code or assets.
