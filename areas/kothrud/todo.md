# Kothrud: what is left to do

A first draft, built by `npm run area -- kothrud` on 23 December 2026 from OpenStreetMap (state of 2026-12-22). It has 31.68 km of road, 1976 buildings, 226 buildings with shops and 3 junctions with signals. 18 of 29 streets have a Marathi name, 42 road boards and 0 name boards of public places are up.

This list is what the script could not build, or had to guess. Tick what is done, and write notes under an item as `  - text`: both stay when the script runs again. Settings are in [area.json](area.json), explained in [areas/README.md](../README.md). The links into the game need `npm run dev`.

## Streets: wrong or missing

- [ ] **Traffic drives into a building on a lane.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=kothrud&at=-4295,981,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51163&mlon=73.80561#map=19/18.51163/73.80561) · x -4295, z 981 <!-- wall--215-49 -->
  - Fix: A house stands in the road on the map. Remove it with `"clear": [["house", x, z, radius]]`.
- [ ] **Steep: 13% on a lane near ARDE Kothrud Internal Road.** The ground follows the height data, which sees roofs and trees as well. [in the game](http://localhost:5199/?area=kothrud&at=-4864,973,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51170&mlon=73.80022#map=19/18.51170/73.80022) · x -4864, z 973 <!-- steep-7210751159-2199397387 -->
  - Fix: If the street is not that steep, add the opposite bump with `"rises"` (h may be negative).

Usually a missing link in the map data, or a road that only joins outside the area. Move the edge (`"play"`) to include the link or to leave the piece out:

- [ ] **132 m of street around an unnamed lane near DP Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=kothrud&at=-4884,1821,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50403&mlon=73.80003#map=19/18.50403/73.80003) · x -4884, z 1821 <!-- island-10224862023-10224862020 -->
- [ ] **59 m of street around an unnamed lane near Shopping Plaza Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=kothrud&at=-3720,1164,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50997&mlon=73.81106#map=19/18.50997/73.81106) · x -3720, z 1164 <!-- island-2236953993-10287405674 -->

Check on the map which is wrong. A house that is in the way: `"clear": [["house", x, z, radius]]`. A road that really is narrow: `"widths": {"Road name": [half width, footpath, importance]}`:

- [ ] **An unnamed road near Nanasaheb Dharmadhikari Path is squeezed to 5.4 m for 35 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4537,1690,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50522&mlon=73.80332#map=19/18.50522/73.80332) · x -4537, z 1690 <!-- narrow-245646356-10224843184 -->
- [ ] **Nanasaheb Dharmadhikari Path is squeezed to 5.9 m for 20 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4655,1846,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50381&mlon=73.80220#map=19/18.50381/73.80220) · x -4655, z 1846 <!-- narrow-9170961719-1240766337 -->
- [ ] **DP Road is squeezed to 6.5 m for 24 m.** Houses on the map stand in the way, so the road became narrower than the usual 10 m. [in the game](http://localhost:5199/?area=kothrud&at=-4727,1999,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50242&mlon=73.80152#map=19/18.50242/73.80152) · x -4727, z 1999 <!-- narrow-12231626695-12454482908 -->
- [ ] **An unnamed road near ARDE Kothrud Internal Road is squeezed to 5.9 m for 99 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4528,1037,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51112&mlon=73.80340#map=19/18.51112/73.80340) · x -4528, z 1037 <!-- narrow-1224091267-1224091495 -->

## Places people would recognise

- [ ] **Decide together what Kothrud is known for.** Wikidata knows Unit for Research and Development of Information Products. It does not know where people eat, meet and stroll. Just outside the edge: Yashwantrao Chavan Natya Gruha (यशवंतराव चव्हाण नाट्यगृह), 114 m. Moving the edge (`"play"` in area.json) would take it in. <!-- key-places -->
  - Fix: Search the web for what people come here for: food and tea, shops, temples, theatres, gardens, hills, statues, festivals, old stories and local jokes. Show the user the list with a suggestion for each (real name for a public place, an invented twin for a business, a sign, or a joke), agree on it, and write it down as notes here. An area cannot be opened before this is ticked.
  - Candidates, 23 Dec 2026, **not agreed with the user yet**. Distances are to the edge of today's area.
  - Inside: Vanaz metro (वनाज), Mankar Dosa (मानकर डोसा, business, at the south edge).
  - Within 230 m to the east: Yashwantrao Chavan Natyagruha (यशवंतराव चव्हाण नाट्यगृह, 99 m, municipal theatre of 2000, 900 seats), Thorat Udyan (थोरात उद्यान, 131 m), Shivaji Maharaj statue (226 m). Within 400 m: Karve statue (कर्वे पुतळा, 395 m). To the west: Kachra Depot bus stop (कचरा डेपो, 73 m).
  - Farther: Kothrud Stand (305 m), Cafe Durga (680 m, business, cold coffee), Mrutyunjayeshwar temple (701 m), Gandhi Bhavan (647 m), City Pride cinema (1 km, business), Joshi's Museum of Miniature Railways (1.2 km), Dashabhuja Ganpati (1.5 km).
  - Place unknown: Mhatoba temple (म्हातोबा, the village god), Shaurya sculpture (a junction on DP Road).
  - Stories: Nana Phadnavis had a guava garden here; legend puts Mastani's palace of mirrors beside Mrutyunjayeshwar; the fare joke (32 on the meter, 40 paid, no change: "then drive round the statue until it says 40"); "Kothrud" misheard as khatrud (खत्रूड, cranky). Retell, do not copy.
  - Sources: https://mr.wikipedia.org/wiki/कोथरूड, https://bolbhidu.com/kotharud-history/, https://marathiplanet.com/puneri-jokes/, https://en.wikipedia.org/wiki/Yashwantrao_Chavan_Natya_Gruha, positions from OpenStreetMap.
- [ ] **Well known: Unit for Research and Development of Information Products, facility.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=kothrud&at=-4426,1522,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50674&mlon=73.80437#map=19/18.50674/73.80437) · x -4426, z 1522 <!-- known-Q30263057 -->
  - Fix: Look at it in the game and compare with photos on Wikimedia Commons. Would someone from here recognise it? If not, it needs a gate, a sign or a model of its own.
- [ ] **The metro line was built from the map: 14 pieces and 1 station.** 7 pillars had no room beside the tarmac and are missing. All stations look like Deccan Gymkhana, with the pagdi roof. The entrances and lifts are missing. [in the game](http://localhost:5199/?area=kothrud&at=-4734,1462,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50728&mlon=73.80145#map=19/18.50728/73.80145) · x -4734, z 1462 <!-- metro -->
  - Fix: Compare with photos. A plain station roof would be a new kind next to `station` in tools/landmarks/parts/d.js.
- [ ] **Water is not drawn: 4 streams and ponds.** Dry land, and the small bridges over it look like ordinary street. [in the game](http://localhost:5199/?area=kothrud&at=-5145,1609,0) · [on the map](https://www.openstreetmap.org/way/211087202) · x -5145, z 1609 <!-- water -->
  - Fix: Needs new work in the game: a ditch or a water surface, and railings on the small bridges.
- [ ] **11 smaller places have nothing of their own yet.** Vrunda-Kerur garden, park (-4573, 1218), Ganesh Temple, temple (-3922, 1131), Ramkrishna Paramhansnagar Sarvajanik Ganeshotsav Mandal, temple (-4543, 1123), Maruti Mandir, temple (-4257, 887), Datta Mandir, temple (-3717, 1689), Sahyadri Hospital, hospital (-4271, 1437), Kulkarni Endo Surgery Institute and Reconstructive Urology Centre, hospital (-4572, 1185), Sathe Multispeciality Hospital, hospital (-4493, 1516), Dr. Arundhati kale sidhaye's Vision Eye Center, hospital (-4259, 1377), Argade Infertility and Endoscopic Surgery and Icu Center, hospital (-3807, 2073), City Hospital, hospital (-4915, 1476). <!-- places-more -->
  - Fix: Optional. A wall, a gate or a sign where you pass close by.

For these a gate, a sign or a small shrine is enough. `"landmarks"` in area.json places a model that exists already, for example `{"k": "shrine", "x": 0, "z": 0, "h": 0}`:

- [ ] **Rajpath Society ground, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4712,1191,0) · [on the map](https://www.openstreetmap.org/way/259865842) · x -4712, z 1191 <!-- place-way-259865842 -->
- [ ] **Shikshaknagar ground, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4719,1112,0) · [on the map](https://www.openstreetmap.org/way/259866051) · x -4719, z 1112 <!-- place-way-259866051 -->
- [ ] **PMC - Late. Jayabai Nanasaheb Sutar Maternity Home (सुतार दवाखाना), hospital.** A plain building without its own look. [in the game](http://localhost:5199/?area=kothrud&at=-4077,1864,0) · [on the map](https://www.openstreetmap.org/way/279403631) · x -4077, z 1864 <!-- place-way-279403631 -->
- [ ] **Late Sachin Agre udyan, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4191,1574,0) · [on the map](https://www.openstreetmap.org/way/660432949) · x -4191, z 1574 <!-- place-way-660432949 -->

## Names and signs

- [ ] **11 streets have no Marathi name on the map.** They have no road board, and only the English name appears on screen. <!-- road-names -->
  - Fix: Fill in `"names"` in area.json: `"Rambaug Colony Road": ["", "Rambaug Colony Road"]`, `"Alkapuri Society Road": ["", "Alkapuri Society Road"]`, `"DP Road": ["", "DP Road"]`, `"Bhelke Chowk": ["", "Bhelke Chowk"]`, `"Madhavbaug Society 1": ["", "Madhavbaug Society 1"]`, `"Madhavbaug Society 2": ["", "Madhavbaug Society 2"]`, `"Silver Crest Hill Town Road": ["", "Silver Crest Hill Town Road"]`, `"Shopping Plaza Road": ["", "Shopping Plaza Road"]`, `"road": ["", "road"]`, `"Madhuraj Society": ["", "Madhuraj Society"]`, `"ARDE Kothrud Internal Road": ["", "ARDE Kothrud Internal Road"]`
- [ ] **The 9 start places need a check and a line with some humour.** Vanaz metro: "On Paud Road"; Bhelke Chowk: "On DP Road"; Paud Road: "A stretch of open road"; Nanasaheb Dharmadhikari Path: "A stretch of open road"; Rambaug Colony Road: "A stretch of open road"; DP Road: "A stretch of open road"; Nanasaheb Sutar Path: "A stretch of open road"; Ramchandra More Path: "A stretch of open road"; Suresh Mama Pawar Path: "A stretch of open road". [in the game](http://localhost:5199/?area=kothrud&at=-4288,1456,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50733&mlon=73.80568#map=19/18.50733/73.80568) · x -4288, z 1456 <!-- places-lines -->
  - Fix: Edit `"places"` in area.json (`mr`, `en`, `line`, and `x, z, h` if the spot is dull).
- [ ] **2 public places have no Marathi name on the map.** They have no name board. <!-- public-names -->
  - Fix: Add those worth a board to `"public"` in area.json as `{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}`: Kothrud Police Station (-4626, 1534), Darshan Library (-3897, 1353).
- [ ] **3 well-known shops here have no parody yet.** Each became a general shop of the same kind. <!-- parodies -->
  - Fix: Invent one for the best of them in `HEROES` (tools/city/brands.mjs), then paint it: `node tools/build-signs.mjs signs`. They are: More, Ather Energy, Nike.
- [ ] **5 kinds of shop are unknown to the game.** They became offices. <!-- shop-kinds -->
  - Fix: Add them to `KIND` in tools/city/brands.mjs: doityourself (1), dairy (1), bicycle_rental (1), gift (1), bicycle_repair_station (1).

## Smaller things

- [ ] **The edge of the area is a plain rectangle: 48 streets end at a barricade.** It is not where one would stop, for example at a river or a main road. <!-- edge -->
  - Fix: Draw a better edge: `"play"` in area.json is a list of corners [x, z].

## Our own notes

(Anything we notice while driving goes here.)
