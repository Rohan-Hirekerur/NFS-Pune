# Karve Road: what is left to do

A first draft, built by `npm run area -- karve-road` on 24 December 2026 from OpenStreetMap (state of 2026-12-23). It has 27.84 km of road, 1209 buildings, 292 buildings with shops and 12 junctions with signals. 53 of 53 streets have a Marathi name, 112 road boards and 9 name boards of public places are up.

This list is what the script could not build, or had to guess. Tick what is done, and write notes under an item as `  - text`: both stay when the script runs again. Settings are in [area.json](area.json), explained in [areas/README.md](../README.md). The links into the game need `npm run dev`.

## Streets: wrong or missing

- [x] **Flyover left out: Chavan Bridge, 396 m.** The road stops at both ends of it, behind barricades or as a dead end. [in the game](http://localhost:5199/?area=karve-road&at=-530,930,0) · [on the map](https://www.openstreetmap.org/way/23016238) · x -530, z 930 <!-- flyover-23016238 -->
  - Fix: If the road underneath can be left out: lift the ground with `"rises"` in area.json, as for Garware Bridge in areas/deccan. To drive over and under it: `"flyovers"`, see areas/README.md.
  - Left out on purpose: it leads over the river, where the city ends for now.

Check on the map which is wrong. A house that is in the way: `"clear": [["house", x, z, radius]]`. A road that really is narrow: `"widths": {"Road name": [half width, footpath, importance]}`:

- [x] **An unnamed road near Karve Road is squeezed to 4.8 m for 36 m.** Houses on the map stand in the way, so the road became narrower than the usual 10 m. [in the game](http://localhost:5199/?area=karve-road&at=-929,1003,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51143&mlon=73.83750#map=19/18.51143/73.83750) · x -929, z 1003 <!-- narrow-248156067-10230401995 -->
  - The house at the corner stands there on the map. Wide enough to drive, footpaths on both sides. Stays.
- [x] **Canal Road is squeezed to 5.7 m for 54 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=karve-road&at=-2639,1853,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50374&mlon=73.82130#map=19/18.50374/73.82130) · x -2639, z 1853 <!-- narrow-2164185791-1711755326 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **8th Lane is squeezed to 6.0 m for 31 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=karve-road&at=-1012,881,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51253&mlon=73.83671#map=19/18.51253/73.83671) · x -1012, z 881 <!-- narrow-248156068-2296727291 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **8th Lane is squeezed to 5.9 m for 25 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=karve-road&at=-985,925,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51213&mlon=73.83697#map=19/18.51213/73.83697) · x -985, z 925 <!-- narrow-2085669839-248156068 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.

Leave it if the place looks right. Otherwise move the `play` outline of this area.

- [x] **A lane ends where the older part begins.** That part has not built this street, so it stops at a wall or a garden. [in the game](http://localhost:5199/?area=karve-road&at=-598,536,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51565&mlon=73.84063#map=19/18.51565/73.84063) · x -598, z 536 <!-- seam--598-536 -->
  - Dead ends like many in Pune. Deccan stays as it is.
- [x] **A lane ends where the older part begins.** That part has not built this street, so it stops at a wall or a garden. [in the game](http://localhost:5199/?area=karve-road&at=-598,695,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51421&mlon=73.84063#map=19/18.51421/73.84063) · x -598, z 695 <!-- seam--598-695 -->
  - Dead ends like many in Pune. Deccan stays as it is.

## Places people would recognise

- [x] **Decide together what Karve Road is known for.** Wikidata knows Film and Television Institute of India, Bhaskaracharya Pratishthana, Dashabhuja Temple, Abasaheb Garware College, Deenanath Mangeshkar Hospital, Joshi's Museum of Miniature Railway, Deccan Gymkhana Ground, Chitale Bandhu Mithaiwale, Abhinava Vidyalaya, MES Garware College of Commerce, Sahyadri Hospital, Ovale. It does not know where people eat, meet and stroll. Just outside the edge: National Film Archive of India, 87 m; ILS Law College (आय.एल.एस. विधी महाविद्यालय), 260 m; Kamala Nehru Park, Pune, 268 m; Cafe Good Luck, 273 m; Stella Maris English School, 270 m; Pune Ganesh Visarajan Procession (पुण्यातील गणेश विसर्जन मिरवणूक), 162 m; New English School, Pune (न्यू इंग्लिश स्कूल, पुणे), 267 m; Panditrao Agashe School, 275 m; Kusumbai Motichand Planetarium, 267 m; Jayakar Bungalow, 86 m; Lakdi Pul Vitthal Mandir, 145 m; Sambhaji Bridge, 99 m; Golden Rock House, 112 m; LIC Building, 238 m; Gopal Krishna Gokhale Road, 279 m; Baba Bhide Bridge, 244 m; Kakasaheb Gadgil Bridge, 172 m. Moving the edge (`"play"` in area.json) would take them in. <!-- key-places -->
  - Fix: Search the web for what people come here for: food and tea, shops, temples, theatres, gardens, hills, statues, festivals, old stories and local jokes. Show the user the list with a suggestion for each (real name for a public place, an invented twin for a business, a sign, or a joke), agree on it, and write it down as notes here. An area cannot be opened before this is ticked.
  - Agreed on 23 December 2026: Nal Stop under its three levels, SNDT station with the film strip, Paud Phata with the Savarkar flyover, Garware College, Dashabhuja Mandir, and कटकट मिसळ for the famous misal place. People say "Nal Stop".
- [x] **The metro line was built from the map: 26 pieces and 3 stations.** 10 pillars had no room beside the tarmac and are missing. Paud Phata has fewer legs than it should, with road on both sides. The lifts are missing. [in the game](http://localhost:5199/?area=karve-road&at=-2733,1123,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51034&mlon=73.82041#map=19/18.51034/73.82041) · x -2733, z 1123 <!-- metro -->
  - Fix: Compare with photos. Entrances are placed with `metrogate` under `landmarks` in area.json: n is the Marathi name of the station, h the way out to the street, side where the road runs (1 right, -1 left).
  - SNDT with its film strip and Garware with its copper panels are done by hand, entrances too.
  - Paud Phata too, on 24 December 2026 (`look: "pieces"`): steel-blue ribbed sheets in pieces with pale edges, a slit with rungs beside each edge, a sand-coloured strip between them. The photo shows one end of the station; that the pieces go on like this to the other end is a guess. The station was called Ideal Colony until December 2025, so the photos have that name.
  - No photo shows a lift tower.
- [x] **Water is not drawn: 1 stream or pond.** Dry land, and the small bridges over it look like ordinary street. [in the game](http://localhost:5199/?area=karve-road&at=-2608,1508,0) · [on the map](https://www.openstreetmap.org/way/211087205) · x -2608, z 1508 <!-- water -->
  - Fix: Needs new work in the game: a ditch or a water surface, and railings on the small bridges.
  - 24 Dec 2026: parapets with yellow and black posts where the streets cross the stream (landmark `odha`), some with a tin notice. The water itself stays undrawn: it lies behind houses and walls.
- [ ] **13 smaller places have nothing of their own yet.** Centro Mall (सेंट्रो मॉल), mall (-817, 1102), Bal Tarun Mandal (बाल तरुण मंडळ), temple (-2200, 1647), Maruti Mandir (मारुती मंदिर), temple (-2725, 1885), Sahyadri Hospital (सह्याद्री रुग्णालय), hospital (-740, 823), Jog Hospital (जोग हॉस्पिटल), hospital (-2650, 1226), Karishma Health Club, sports centre (-2508, 1920), Poona Laser Center, hospital (-858, 899), Nachiket Hospital Pvt Ltd, hospital (-1608, 1417), Lokmanya Hospital, Pune, hospital (-1287, 1282), Deodhar Eye Hospital, hospital (-1037, 1001), MyGyne Clinic, hospital (-2546, 1356), Metropolis Healthcare Ltd, hospital (-2089, 1399), Galaxy Care Laparoscopy Institute Pvt. Ltd., hospital (-971, 1050). <!-- places-more -->
  - Fix: Optional. A wall, a gate or a sign where you pass close by.
  - Done on 24 December 2026: Bal Tarun Mandal (`mandir`) and Maruti Mandir (`shrine`).

Look at it in the game and compare with photos on Wikimedia Commons. Would someone from here recognise it? If not, it needs a gate, a sign or a model of its own:

- [x] **Well known: Film and Television Institute of India (भारतीय चित्रपट आणि दूरदर्शन संस्था), film school.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2093,804,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51323&mlon=73.82647#map=19/18.51323/73.82647) · x -2093, z 804 <!-- known-Q1414326 -->
  - 380 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Bhaskaracharya Pratishthana (भास्कराचार्य प्रतिष्ठान), university school.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2243,606,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51502&mlon=73.82505#map=19/18.51502/73.82505) · x -2243, z 606 <!-- known-Q4901361 -->
  - 610 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Dashabhuja Temple, Hindu temple.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2164,1628,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50578&mlon=73.82580#map=19/18.50578/73.82580) · x -2164, z 1628 <!-- known-Q5226571 -->
  - `dashabhuja` in tools/landmarks/parts/k.js.
- [x] **Well known: Abasaheb Garware College (आबासाहेब गरवारे महाविद्यालय), college.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-760,973,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51170&mlon=73.83910#map=19/18.51170/73.83910) · x -760, z 973 <!-- known-Q13626002 -->
  - Its station is modelled, and its name board stands at the gate.
- [x] **Well known: Deenanath Mangeshkar Hospital (दीनानाथ मंगेशकर हॉस्पिटल, पुणे), hospital.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-1388,2058,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50189&mlon=73.83315#map=19/18.50189/73.83315) · x -1388, z 2058 <!-- known-Q14956851 -->
  - 520 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Joshi's Museum of Miniature Railway (जोशी रेल्वे संग्रहालय), transport museum.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2542,2087,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50163&mlon=73.82222#map=19/18.50163/73.82222) · x -2542, z 2087 <!-- known-Q15229762 -->
  - 220 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Deccan Gymkhana Ground, sports venue.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-549,619,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51490&mlon=73.84110#map=19/18.51490/73.84110) · x -549, z 619 <!-- known-Q20745467 -->
  - Beside the streets that can be driven, so there is nothing to see of it.
- [x] **Well known: Chitale Bandhu Mithaiwale (चितळे बंधू मिठाईवाले), retail outlet.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-714,1726,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50489&mlon=73.83954#map=19/18.50489/73.83954) · x -714, z 1726 <!-- known-Q94237293 -->
  - 520 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Abhinava Vidyalaya, school.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2227,1754,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50464&mlon=73.82520#map=19/18.50464/73.82520) · x -2227, z 1754 <!-- known-Q4667437 -->
  - `gate`, see below.
- [x] **Well known: MES Garware College of Commerce (म.ए.सो. गरवारे कॉलेज ऑफ कॉमर्स), university.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-736,1042,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51108&mlon=73.83933#map=19/18.51108/73.83933) · x -736, z 1042 <!-- known-Q105038127 -->
  - 120 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Sahyadri Hospital, hospital.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-742,790,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51336&mlon=73.83927#map=19/18.51336/73.83927) · x -742, z 790 <!-- known-Q7399769 -->
  - A private hospital in a side lane, so no real name on it.
- [x] **Well known: Ovale, human-geographic territorial entity.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-840,1805,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50418&mlon=73.83834#map=19/18.50418/73.83834) · x -840, z 1805 <!-- known-Q31213546 -->
  - Not a place in Pune that can be shown.
- [x] **Well known: Deccan Gymkhana Sub Post Office, sub post office.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-447,597,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51510&mlon=73.84207#map=19/18.51510/73.84207) · x -447, z 597 <!-- known-Q69703309 -->
  - In Deccan's part of the city.
- [x] **Well known: Savarkar Smarak, memorial.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-578,838,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51292&mlon=73.84082#map=19/18.51292/73.84082) · x -578, z 838 <!-- known-Q98801535 -->
  - `savarkar`, see below.
- [x] **Well known: St. Crispin's Home, church building.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-1522,1296,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50878&mlon=73.83188#map=19/18.50878/73.83188) · x -1522, z 1296 <!-- known-Q98801543 -->
  - `church` in tools/landmarks/parts/k.js.
- [x] **Well known: SNDT Pune campus, college.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-1959,1296,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50878&mlon=73.82774#map=19/18.50878/73.82774) · x -1959, z 1296 <!-- known-Q98801540 -->
  - 90 m from the nearest street that can be driven, so there is nothing to see of it.
  - The gate with its blue boards stands (`gate`, below).
- [x] **Well known: Mrutyunjayeshwar Temple, Hindu temple.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2963,1982,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50258&mlon=73.81823#map=19/18.50258/73.81823) · x -2963, z 1982 <!-- known-Q98802461 -->
  - `mrutyunjay` in tools/landmarks/parts/h.js, in Kothrud's part of the city.
- [x] **Well known: Prabhat Studio Complex, media studio facility.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-2045,780,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51345&mlon=73.82693#map=19/18.51345/73.82693) · x -2045, z 780 <!-- known-Q98802507 -->
  - 360 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Deccan Gymkhana Police Station, police station.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-612,694,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51422&mlon=73.84050#map=19/18.51422/73.84050) · x -612, z 694 <!-- known-Q98803775 -->
  - Has its name board.
- [x] **Well known: Nanasaheb Peshwe Samadhi, memorial.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-402,937,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51203&mlon=73.84249#map=19/18.51203/73.84249) · x -402, z 937 <!-- known-Q98803836 -->
  - Beside the streets that can be driven, so there is nothing to see of it.
- [x] **Well known: Panchaleshwar Mandir, Hindu temple.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-429,720,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51399&mlon=73.84224#map=19/18.51399/73.84224) · x -429, z 720 <!-- known-Q98803841 -->
  - Beside the streets that can be driven, so there is nothing to see of it.
- [x] **Well known: Vimlabai Garware High school Old Building, building.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-591,768,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51355&mlon=73.84070#map=19/18.51355/73.84070) · x -591, z 768 <!-- known-Q98803880 -->
  - `prashala` in tools/landmarks/parts/k.js.
- [x] **Well known: Mhatre Bridge, road bridge.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-1029,1755,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50463&mlon=73.83655#map=19/18.50463/73.83655) · x -1029, z 1755 <!-- known-Q119410346 -->
  - 410 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: S. M. Joshi Bridge, road bridge.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-666,1142,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51017&mlon=73.83999#map=19/18.51017/73.83999) · x -666, z 1142 <!-- known-Q119410351 -->
  - 210 m from the nearest street that can be driven, so there is nothing to see of it.
- [x] **Well known: Yashwantrao Chavan Bridge, road bridge.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=karve-road&at=-526,934,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51205&mlon=73.84132#map=19/18.51205/73.84132) · x -526, z 934 <!-- known-Q119410354 -->
  - 90 m from the nearest street that can be driven, so there is nothing to see of it.

These are worth a model of their own, in tools/landmarks/parts, with their position in sites_hand.js there. Photos: Wikimedia Commons:

- [x] **SNDT Women's University, university.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-1906,1251,0) · [on the map](https://www.openstreetmap.org/way/208588882) · x -1906, z 1251 <!-- place-way-208588882 -->
  - `gate` in tools/landmarks/parts/l.js, after a photo of 2012: stone wall, two blue boards. Behind it `sndthall`, the old white portico after an early photograph; where on the campus it stands is guessed.
- [x] **Abasaheb Garware College (आबासाहेब गरवारे महाविद्यालय), college.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-802,995,0) · [on the map](https://www.openstreetmap.org/way/207872390) · x -802, z 995 <!-- place-way-207872390 -->
  - The station with the copper panels stands at its gate.
  - `garwareclg`: the main building with its porch, and `gate`: the blue board over the way in. Both after photos.

For these a gate, a sign or a small shrine is enough. `"landmarks"` in area.json places a model that exists already, for example `{"k": "shrine", "x": 0, "z": 0, "h": 0}`:

- [x] **Abhinava Vidyalaya, school.** A plain building without its own look. [in the game](http://localhost:5199/?area=karve-road&at=-2193,1858,0) · [on the map](https://www.openstreetmap.org/node/4452524320) · x -2193, z 1858 <!-- place-node-4452524320 -->
  - `gate` with an arch on the corner at -2233, 1759. No photo, so colours and shape are guessed.
- [x] **Savarkar Memorial (सावरकर स्मारक), memorial.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-568,824,0) · [on the map](https://www.openstreetmap.org/way/214161057) · x -568, z 824 <!-- place-way-214161057 -->
  - `savarkar` in tools/landmarks/parts/l.js, after photos of 2012: pavilion, bronze relief, flame, orange gate.
- [x] **Dhondumama Sathe Homoeopathic Medical College, college.** A plain building without its own look. [in the game](http://localhost:5199/?area=karve-road&at=-1029,1200,0) · [on the map](https://www.openstreetmap.org/way/251878753) · x -1029, z 1200 <!-- place-way-251878753 -->
  - `gate` with an arch. No photo, so colours and shape are guessed.
- [x] **Tilak Tank (टिळक टँक), sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-716,773,0) · [on the map](https://www.openstreetmap.org/way/217271039) · x -716, z 773 <!-- place-way-217271039 -->
  - `tilaktank`: gate, pool under floodlights, diving tower. No photo, so all but the size of the pool is guessed.
- [x] **Solaris Fitness Club, sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-2840,1655,0) · [on the map](https://www.openstreetmap.org/way/235130680) · x -2840, z 1655 <!-- place-way-235130680 -->
  - A private club, 57 m from the street.
- [x] **Solaris, sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-2817,1653,0) · [on the map](https://www.openstreetmap.org/way/235130681) · x -2817, z 1653 <!-- place-way-235130681 -->
  - A private club, behind houses.
- [x] **Amruteshwar Mandir (अमृतेश्वर मंदिर), temple.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-1413,1558,0) · [on the map](https://www.openstreetmap.org/way/281844133) · x -1413, z 1558 <!-- place-way-281844133 -->
  - 38 m from the street, behind houses.
- [x] **Jain Temple, Jain temple.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-2656,1584,0) · [on the map](https://www.openstreetmap.org/way/479980734) · x -2656, z 1584 <!-- place-way-479980734 -->
  - `mandir` in white marble, in place of the house of the map. No photo, so the look is guessed.
- [x] **Sanjeevan Hospital, Pune (संजीवन रुग्णालय), hospital.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-975,1135,0) · [on the map](https://www.openstreetmap.org/way/255661295) · x -975, z 1135 <!-- place-way-255661295 -->
  - A private hospital, 38 m from the street.
- [x] **Raja Mantri Udyan (राजा मंत्री उद्यान), park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=karve-road&at=-1380,1580,0) · [on the map](https://www.openstreetmap.org/way/208958215) · x -1380, z 1580 <!-- place-way-208958215 -->
  - 77 m from the nearest street, behind houses.

## Names and signs

- [ ] **Check the real names on 9 public places.** Taken from the map as they are: विमलाबाई गरवारे प्रशाला / VIMLABAI GARWARE PRASHALA, डेक्कन जिमखाना पोलीस चौकी / DECCAN GYMKHANA POLICE CHOWKI, कलमाडी शामराव हायस्कूल / KALMADI SHAMRAO HIGH SCHOOL, एरंडवणे अग्निशमन केंद्र / ERANDWANE FIRE STATION, सेंट क्रिस्पिन्स चर्च / ST. CRISPIN'S CHURCH, एरंडवणे माध्यमिक विद्यालय / ERANDWANE MADHYAMIK VIDYALAYA, पौड फाटा पोलीस चौकी / PAUD PHATA POLICE CHOWKI, मारुती मंदिर / MARUTI MANDIR, एक्स सर्व्हिसमन कॉलनी पोस्ट ऑफिस / EX-SERVICEMEN COLONY POST OFFICE. <!-- public-check -->
  - Fix: Correct them under `"public"` in area.json. Remove any that turns out to be a private business.
  - Checked on the web on 24 December 2026: गरवारे, एरंडवणे, पौड फाटा, धोंडूमामा साठे (Marathi Wikipedia has धोंडूमामा for the college and धोंडुमामा for the man; the street says धोंडुमामा), भालबा केळकर, जयराम शिलेदार and गुळवणी महाराज agree with Marathi Wikipedia. Corrected: जयंत पांडुरंग नाईक पथ (the map had पाडुरंग). Doubtful, no source found: अ. भी. शहा पथ, जगन्नाथ तरटे पथ.
- [ ] **The 8 start places need a check and a line with some humour.** Nal Stop: "Road, flyover, metro: three floors, and the jam is on yours"; Karve Road: "Deccan behind you, Kothrud 3 km ahead, the metro overhead"; Garware College: "The metro stops at the gate. Attendance is still low"; Paud Phata: "Left for Karve Road, right for Paud Road. Decide early"; Dashabhuja Mandir: "A quick namaskar without letting go of the wheel"; Law College Road: "Future lawyers, future film stars, the same red light"; Prabhat Road: "Old bungalows, and lanes that are counted, not named"; Khilare Path: "How locals get past Nal Stop. Tell nobody". [in the game](http://localhost:5199/?area=karve-road&at=-1463,1255,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50915&mlon=73.83244#map=19/18.50915/73.83244) · x -1463, z 1255 <!-- places-lines -->
  - Fix: Edit `"places"` in area.json (`mr`, `en`, `line`, and `x, z, h` if the spot is dull).
- [ ] **3 public places have no Marathi name on the map.** They have no name board. <!-- public-names -->
  - Fix: Add those worth a board to `"public"` in area.json as `{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}`: Manoranjan Library (-2825, 1918), SNDT Women's University (-1906, 1251), Dhondumama Sathe Homoeopathic Medical College (-1029, 1200).
  - Manoranjan Library not added: it is a private lending library, "C/O Sarang Tea Depo", and a private business gets no real name here. SNDT and Sathe College are done with their gates.
- [x] **2 streets have no road board: only the 73 biggest fit on the sheet.** Their names still appear on screen. <!-- road-boards -->
  - Fix: A larger sheet, or shared ones. Without a board: Lakdi Pul, J. P. Naik Road.
  - The sheet of an area now grows with its streets, up to 73 (ROADS_MOST in tools/city/brands.mjs). Streets that lie behind the barricades are no longer counted.
- [x] **2 road boards found no corner to stand on.** Painted, but not standing anywhere. <!-- board-spots -->
  - Fix: Vaman Niwas Road, Keshavrao Sadoba Padale Chowk. Free a spot with `"clear"`, or leave it.
  - The first four lay behind the barricades. Left: Padale Chowk. A square that is only a few metres of road, between lanes on every side, has no footpath for a board.

## Smaller things

- [x] **4% of the buildings have a guessed height.** Three floors, or one if small. [in the game](http://localhost:5199/?area=karve-road&at=-2268,1527,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50669&mlon=73.82481#map=19/18.50669/73.82481) · x -2268, z 1527 <!-- heights -->
  - Fix: The largest: no name (-2268, 1527), no name (-2707, 2017), no name (-1549, 1641), no name (-1565, 1477), no name (-794, 720). The number of floors can be added on OpenStreetMap ("building:levels").
  - Guesses that nobody will notice.
- [ ] **7 playgrounds and pitches are plain grass.** Grass and trees. <!-- pitches -->
  - Fix: Goal posts, nets and floodlights would be new small models.

## Done

- [x] **57 m of street around an unnamed lane near ARAI Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=karve-road&at=-2452,1333,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50844&mlon=73.82307#map=19/18.50844/73.82307) · x -2452, z 1333 <!-- island-1090666270-4704786334 -->
  - Its other end lies outside the edge. The lane is left out (`special.skip`).
- [x] **51 m of street around an unnamed lane near Vaman Niwas Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=karve-road&at=-2134,1776,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50444&mlon=73.82608#map=19/18.50444/73.82608) · x -2134, z 1776 <!-- island-2192940912-10230273309 -->
  - A society lane that joins nothing inside the edge. Left out (`special.skip`).
- [x] **9 kinds of shop are unknown to the game.** They became offices. <!-- shop-kinds -->
  - Added to KIND in tools/city/brands.mjs.
- [x] **3 well-known shops here have no parody yet.** Each became a general shop of the same kind. <!-- parodies -->
- [x] **Saint Crispin's Church (सेंट क्रिस्पीन्स चर्च), church.** Nothing marks it. [in the game](http://localhost:5199/?area=karve-road&at=-1500,1363,0) · [on the map](https://www.openstreetmap.org/way/250116195) · x -1500, z 1363 <!-- place-way-250116195 -->
- [x] **Flyover left out: Bharatratna Atal Bihari Vajpayee Flyover, 972 m.** The road stops at both ends of it, behind barricades or as a dead end. [in the game](http://localhost:5199/?area=karve-road&at=-1361,1185,0) · [on the map](https://www.openstreetmap.org/way/1043506209) · x -1361, z 1185 <!-- flyover-1043506209 -->
- [x] **Flyover left out: Svatantryaveer Savarkar Flyover, 175 m.** The road stops at both ends of it, behind barricades or as a dead end. [in the game](http://localhost:5199/?area=karve-road&at=-2221,1614,0) · [on the map](https://www.openstreetmap.org/way/1151682857) · x -2221, z 1614 <!-- flyover-1151682857 -->
- [x] **248 m of street around Manohar Mahadev More Path is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=karve-road&at=-483,642,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51469&mlon=73.84172#map=19/18.51469/73.84172) · x -483, z 642 <!-- island-2517247251-2192941245 -->
- [x] **Traffic cuts over the footpath on Karve Road.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2900,1950,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50286&mlon=73.81883#map=19/18.50286/73.81883) · x -2900, z 1950 <!-- kerb--145-98 -->
- [x] **Traffic cuts over the footpath on Karve Road.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2861,1939,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50296&mlon=73.81920#map=19/18.50296/73.81920) · x -2861, z 1939 <!-- kerb--143-97 -->
- [x] **Traffic cuts over the footpath on a lane.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2878,1842,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50384&mlon=73.81903#map=19/18.50384/73.81903) · x -2878, z 1842 <!-- kerb--144-92 -->
- [x] **Traffic cuts over the footpath on Karve Road.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2849,1913,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50320&mlon=73.81931#map=19/18.50320/73.81931) · x -2849, z 1913 <!-- kerb--142-96 -->
- [x] **Traffic cuts over the footpath on Karve Road.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2923,1964,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50274&mlon=73.81861#map=19/18.50274/73.81861) · x -2923, z 1964 <!-- kerb--146-98 -->
- [x] **Traffic cuts over the footpath on a lane.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2899,1783,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50438&mlon=73.81884#map=19/18.50438/73.81884) · x -2899, z 1783 <!-- kerb--145-89 -->
- [x] **Traffic cuts over the footpath on a lane.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=karve-road&at=-2872,1777,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50443&mlon=73.81909#map=19/18.50443/73.81909) · x -2872, z 1777 <!-- kerb--144-89 -->
- [x] **12 streets have no Marathi name on the map.** They have no road board, and only the English name appears on screen. <!-- road-names -->
- [x] **The edge of the area is a plain rectangle: 54 streets end at a barricade.** It is not where one would stop, for example at a river or a main road. <!-- edge -->

## Our own notes

(Anything we notice while driving goes here.)
