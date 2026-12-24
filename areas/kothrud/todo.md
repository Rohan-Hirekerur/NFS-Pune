# Kothrud: what is left to do

A first draft, built by `npm run area -- kothrud` on 24 December 2026 from OpenStreetMap (state of 2026-12-23). It has 55.45 km of road, 3319 buildings, 419 buildings with shops and 7 junctions with signals. 51 of 51 streets have a Marathi name, 138 road boards and 21 name boards of public places are up.

This list is what the script could not build, or had to guess. Tick what is done, and write notes under an item as `  - text`: both stay when the script runs again. Settings are in [area.json](area.json), explained in [areas/README.md](../README.md). The links into the game need `npm run dev`.

## Streets: wrong or missing

Check on the map which is wrong. A house that is in the way: `"clear": [["house", x, z, radius]]`. A road that really is narrow: `"widths": {"Road name": [half width, footpath, importance]}`:

- [x] **An unnamed road near Nanasaheb Dharmadhikari Path is squeezed to 5.4 m for 35 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4537,1690,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50522&mlon=73.80332#map=19/18.50522/73.80332) · x -4537, z 1690 <!-- narrow-245646356-10224843184 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **An unnamed road near Mrutyunjay Society Road is squeezed to 4.4 m for 21 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-3148,1507,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50687&mlon=73.81648#map=19/18.50687/73.81648) · x -3148, z 1507 <!-- narrow-2192940943-14197048847 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **An unnamed road near Mrutyunjay Society Road is squeezed to 5.9 m for 25 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-3165,1430,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50757&mlon=73.81632#map=19/18.50757/73.81632) · x -3165, z 1430 <!-- narrow-14197048840-2192940966 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **An unnamed road near Mrutyunjay Society Road is squeezed to 5.4 m for 20 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-3177,1377,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50805&mlon=73.81620#map=19/18.50805/73.81620) · x -3177, z 1377 <!-- narrow-2192940966-2192940990 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **An unnamed road near Vasant Divekar Path is squeezed to 4.0 m for 34 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-3026,1224,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50943&mlon=73.81763#map=19/18.50943/73.81763) · x -3026, z 1224 <!-- narrow-2192941088-10230110397 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **An unnamed road near Pu. Bha. Bhave Path is squeezed to 5.7 m for 31 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-2948,1551,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50647&mlon=73.81837#map=19/18.50647/73.81837) · x -2948, z 1551 <!-- narrow-1110374633-1110374635 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **Rahul Gangavane Path is squeezed to 5.3 m for 30 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-5122,1711,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50503&mlon=73.79778#map=19/18.50503/73.79778) · x -5122, z 1711 <!-- narrow-2455119720-7620287980 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.
- [x] **DP Road is squeezed to 6.5 m for 24 m.** Houses on the map stand in the way, so the road became narrower than the usual 10 m. [in the game](http://localhost:5199/?area=kothrud&at=-4727,1999,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50242&mlon=73.80152#map=19/18.50242/73.80152) · x -4727, z 1999 <!-- narrow-12231626695-12454482908 -->
  - One half of a road with a divider, one way. Stays.
- [x] **An unnamed road near ARDE Road is squeezed to 5.9 m for 99 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4528,1037,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51112&mlon=73.80340#map=19/18.51112/73.80340) · x -4528, z 1037 <!-- narrow-1224091267-1224091495 -->
  - A lane with real houses close to it, wide enough to drive through. Stays.

If the street is not that steep, add the opposite bump with `"rises"` (h may be negative):

- [x] **Steep: 15% on a lane near Rambaug Colony Road.** The ground follows the height data, which sees roofs and trees as well. [in the game](http://localhost:5199/?area=kothrud&at=-3676,867,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51266&mlon=73.81147#map=19/18.51266/73.81147) · x -3676, z 867 <!-- steep-7998931745-7998931744 -->
  - Smooth and even over 200 m, without a bump: the foot of the hill. Stays.
- [x] **Steep: 13% on a lane near ARDE Road.** The ground follows the height data, which sees roofs and trees as well. [in the game](http://localhost:5199/?area=kothrud&at=-4859,972,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51171&mlon=73.80027#map=19/18.51171/73.80027) · x -4859, z 972 <!-- steep-7210751159-2199397387 -->
  - Smooth and even over 200 m, without a bump: the foot of the hill. Stays.

## Places people would recognise

- [x] **Decide together what Kothrud is known for.** Wikidata knows Yashwantrao Chavan Natya Gruha, Unit for Research and Development of Information Products, Mrutyunjayeshwar Temple. It does not know where people eat, meet and stroll. <!-- key-places -->
  - Fix: Search the web for what people come here for: food and tea, shops, temples, theatres, gardens, hills, statues, festivals, old stories and local jokes. Show the user the list with a suggestion for each (real name for a public place, an invented twin for a business, a sign, or a joke), agree on it, and write it down as notes here. An area cannot be opened before this is ticked.
  - **Opened by the user, 24 Dec 2026,** after driving there: "We can also mark kothrud as non experimental and open". What is not ticked below goes on as ordinary work.
  - **Decided by the user, 23 Dec 2026.** Edge: "Larger the better, but just include nearby hotspots as opposed to going all in." So it grows to the hotspots listed here, not to all of Kothrud. Corners get the names people use ("the local names are still used"). Food matters: "lots of places where people queue, Pune people are foodies". Which place becomes what is settled with the user while building, so show the choices then.
  - Edge to start from: `"play"` from x -5280 to -2950 and z 864 to 2300. That takes in the depot and the food places on Paud Road, the theatre, the park, both statues, Kothrud Stand, Cafe Durga and Mrutyunjayeshwar. It needs a wider `"bbox"` in the east, and is 2.3 times today's area.
  - Candidates. Distances are to the edge of today's area.
  - Inside: Vanaz metro (वनाज), Mankar Dosa (मानकर डोसा, business, at the south edge).
  - Within 230 m to the east: Yashwantrao Chavan Natyagruha (यशवंतराव चव्हाण नाट्यगृह, 99 m, municipal theatre of 2000, 900 seats), Thorat Udyan (थोरात उद्यान, 131 m), Shivaji Maharaj statue (226 m). Within 400 m: Karve statue (कर्वे पुतळा, 395 m). To the west: Kachra Depot bus stop (कचरा डेपो, 73 m).
  - Farther: Kothrud Stand (305 m), Cafe Durga (680 m, business, cold coffee), Mrutyunjayeshwar temple (701 m), Gandhi Bhavan (647 m), City Pride cinema (1 km, business), Joshi's Museum of Miniature Railways (1.2 km), Dashabhuja Ganpati (1.5 km).
  - Place unknown: Mhatoba temple (म्हातोबा, the village god), Shaurya sculpture (a junction on DP Road).
  - Food, position known (x, z), all businesses and so twins: Hotel Durga (-3165, 1126, Ideal Colony; cold coffee, misal, vada pav; "No Branch Elsewhere") and Cafe Durga दुर्गा (-3011, 1602, Mayur Colony; thick cold coffee, 45 branches); Sudamyache Pohe (-5065, 1443, pohe in many styles, full at peak hours); Shivtirth Vadapav (near the stop at -3861, 1346). A joke is waiting in the two Durgas: one has no branch, the other is everywhere.
  - Food, only on the map, popularity not confirmed: Sujata Mastani (-3219, 2075), Rajmandir ice cream राजमंदिर (-3904, 2069), Pratik Pav Bhaji (-3931, 1401), Hotel Kinara (-4213, 1440), Anand Snacks (-5039, 1452), Chitale Bandhu चितळे बंधू (-5263, 1372), Shri Krishna Anand Bhavan "since 1945" (-5202, 1918), Ganesh Pani Puri (-5227, 1923).
  - Food named in guides, place not found: Jagdamb Snacks (near the Karve statue), Zatka Misal (opposite Cosmos Bank), Katakirr misal (perhaps not in Kothrud at all). Nothing found on amruttulya and late-night stalls: ask the user.
  - Corners for the boards: Vanaz Corner वनाझ कॉर्नर (-4058, 1446, after the Vanaz factory; the metro writes वनाज), Paramhans Corner परमहंस कॉर्नर (-4436, 1492), Bhelke Chowk (-3796, 2043, on सदाशिवराव भेलके पथ), Karve Putala कर्वे पुतळा (-3292, 2074), Kothrud Petrol Circle कोथरुड पेट्रोल सर्कल (-3288, 2001), Mayur Colony Phata मयूर कॉलनी फाटा (at Mrutyunjayeshwar), Kothrud Stand कोथरूड स्टँड (-3472, 2275), Anandnagar आनंदनगर (-3402, 1209), Ideal Colony आयडियल कॉलनी (-3081, 1138), Shivtirth Nagar शिवतीर्थ नगर (-3861, 1346), Jay Bhavani Nagar जय भवानी नगर (-3566, 1230), Guruganesh Nagar गुरुगणेश नगर (-4933, 1954), Vivekanand Society विवेकानंद सोसायटी (-4312, 1819). Outside: Karishma Chowk, Konkan Express Chowk, Dahanukar Circle, Suvidha Corner.
  - Ganesh mandals in the papers: Sanyukta Bhelkenagar संयुक्त भेलकेनगर मित्र मंडळ (live tableaux, 51st year in 2026) and Navbharat नवभारत मित्र मंडळ (by the theatre), both beside Bhelke Chowk; Samasta Gavkari समस्त गावकरी मंडळ (the old village); Sangam Tarun संगम तरुण मंडळ (Paud Road); Hamraj हमराज मित्र मंडळ (a copy of Vaishno Devi in 2025); the "Bhusaricha Maharaja" भुसारीचा महाराजा. No festival street found.
  - Evenings: Nilu Phule Udyan निळू फुले उद्यान (-3559, 1716), D. V. Bal Udyan दि. वि. बाळ उद्यान (-3252, 1002), the grounds of Rajpath Society (-4703, 1198) and Shikshaknagar (-4741, 1113). "Gujrati Gully", a cheap shopping lane, place not found.
  - Stories: Nana Phadnavis had a guava garden here; legend puts Mastani's palace of mirrors beside Mrutyunjayeshwar; the fare joke (32 on the meter, 40 paid, no change: "then drive round the statue until it says 40"); "Kothrud" misheard as khatrud (खत्रूड, cranky). Retell, do not copy.
  - Sources: https://mr.wikipedia.org/wiki/कोथरूड, https://bolbhidu.com/kotharud-history/, https://marathiplanet.com/puneri-jokes/, https://en.wikipedia.org/wiki/Yashwantrao_Chavan_Natya_Gruha, positions from OpenStreetMap. Food: https://www.district.in/dining/pune/hotel-durga-1-kothrud, https://lbb.in/pune/cafe-durga-pune/, https://yappe.in/maharashtra/pune/sudamache-pohe-kothrud/2053152, https://magicpin.in/blog/category/food-and-beverage/top-misal-pav-spots-pune. Mandals: https://www.esakal.com/pune/ganesh-chaturthi-kothrud-celebrations, https://www.esakal.com/image-story/image-story-214452, https://www.dainikprabhat.com/inauguration-of-the-khandoba-mahatmya-live-tableau-by-the-sanyukta-bhelkenagar-mitra-mandal-in-kothrud, https://www.punekarnews.in/pune-hamraj-mitra-mandal-in-kothrud-recreates-vaishno-devi-temple-for-ganeshotsav-2025/.
- [x] **Kumbre Park Bus Depot, place.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-5105,1819,0) · [on the map](https://www.openstreetmap.org/way/815921871) · x -5105, z 1819 <!-- place-way-815921871 -->
  - Fix: These are worth a model of their own, in tools/landmarks/parts, with their position in sites_hand.js there. Photos: Wikimedia Commons.
  - `depot` in tools/landmarks/parts/l.js: board, shed, five buses. No photo of this depot, so it is a plain one of the usual kind.
- [ ] **The metro line was built from the map: 22 pieces and 2 stations.** 10 pillars had no room beside the tarmac and are missing. The lifts are missing. [in the game](http://localhost:5199/?area=kothrud&at=-4855,1446,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50742&mlon=73.80030#map=19/18.50742/73.80030) · x -4855, z 1446 <!-- metro -->
  - Fix: Compare with photos. Entrances are placed with `metrogate` under `landmarks` in area.json: n is the Marathi name of the station, h the way out to the street, side where the road runs (1 right, -1 left).
  - The boards on the platforms read वनाज and आनंद नगर, in the colours of the metro logo. Photos from 2022, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Vanaz_metro_station.jpg, https://commons.wikimedia.org/wiki/File:Anand_Nagar_(Pune)_metro_station.jpg
  - Done on 24 December 2026, from the photos of the platforms: Vanaz is open beside the platforms, with a grey steel frame, a glass railing and the view of the hills (`look: "open"`). Anand Nagar has openings between closed bays and pale grey sheets inside (`look: "windows"`), and its boards now say आनंद नगर in two words, as the real ones do.
  - Open: Wikimedia Commons has one photo of each station, both taken on the platform. Nobody has seen the outside, so its blue-green is still a guess, and so is how far the openings reach. The metro's own page says of Anand Nagar only that its design comes from "the vibrant hues of the Pune Metro logo". Ask somebody who passes there. No photo shows a lift tower.
  - Vanaz has two concourses in reality, the lower one unfinished (Wikipedia). The model has one.
- [x] **Water is not drawn: 7 streams and ponds.** Dry land, and the small bridges over it look like ordinary street. [in the game](http://localhost:5199/?area=kothrud&at=-5145,1609,0) · [on the map](https://www.openstreetmap.org/way/211087202) · x -5145, z 1609 <!-- water -->
  - Fix: Needs new work in the game: a ditch or a water surface, and railings on the small bridges.
  - 24 Dec 2026: parapets with yellow and black posts where the streets cross the stream (landmark `odha`), some with a tin notice. The water itself stays undrawn: it lies behind houses and walls.
- [ ] **23 smaller places have nothing of their own yet.** Vrunda-Kerur garden, park (-4573, 1218), Ganesh Temple, temple (-3922, 1131), Ramkrishna Paramhansnagar Sarvajanik Ganeshotsav Mandal, temple (-4543, 1123), Bedekar Ganapati Mandir, temple (-3043, 994), Datta Mandir, temple (-3717, 1689), Nilu Phule Udyan (निळू फुले उद्यान), park (-3554, 1716), D. V. Bal Udyan (दि. वि. बाळ उद्यान), park (-3253, 1009), Ekalavya Shikshan Sanstha, college (-5364, 1983), Sahyadri Hospital, hospital (-4271, 1437), Krishna Hospital, Pune, hospital (-3534, 1249), Vinayak Netralaya - Pune, hospital (-2989, 1096), Kulkarni Endo Surgery Institute and Reconstructive Urology Centre, hospital (-4572, 1185), Ambekar Hospital, hospital (-3036, 1669), Suyash Hospital, hospital (-3578, 2246), Rode Hospital, hospital (-3308, 1252), Sathe Multispeciality Hospital, hospital (-4493, 1516) and 7 more. <!-- places-more -->
  - Fix: Optional. A wall, a gate or a sign where you pass close by.
  - Maruti Mandir (-4257, 887) stands: `shrine` in orange, on the corner.
  - Done on 24 December 2026: Vrunda-Kerur garden and Nilu Phule Udyan (`gate`), Ganesh Temple, Ramkrishna Paramhansnagar and Datta Mandir (`mandir`), Bedekar Ganapati Mandir (`shrine`, on the lawn south of the house that carries its name).

Look at it in the game and compare with photos on Wikimedia Commons. Would someone from here recognise it? If not, it needs a gate, a sign or a model of its own:

- [x] **Well known: Yashwantrao Chavan Natya Gruha (यशवंतराव चव्हाण नाट्यगृह), exhibition space.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=kothrud&at=-3574,1954,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50283&mlon=73.81244#map=19/18.50283/73.81244) · x -3574, z 1954 <!-- known-Q24942096 -->
  - Modelled from photos (`natyagruha`). Its back, the second gate and the masks beside the door are guessed.
- [ ] **Well known: Unit for Research and Development of Information Products, facility.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=kothrud&at=-4426,1522,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50674&mlon=73.80437#map=19/18.50674/73.80437) · x -4426, z 1522 <!-- known-Q30263057 -->
- [x] **Well known: Mrutyunjayeshwar Temple, Hindu temple.** Somebody wrote an article about it, so a visitor may look for it. Positions there can be some way off. [in the game](http://localhost:5199/?area=kothrud&at=-2963,1982,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50258&mlon=73.81823#map=19/18.50258/73.81823) · x -2963, z 1982 <!-- known-Q98802461 -->
  - The gate on Karve Road and the hall are modelled (`mrutyunjay`). Position and size of the hall are guessed.

For these a gate, a sign or a small shrine is enough. `"landmarks"` in area.json places a model that exists already, for example `{"k": "shrine", "x": 0, "z": 0, "h": 0}`:

- [x] **Auditorium, theatre.** A plain building without its own look. [in the game](http://localhost:5199/?area=kothrud&at=-3079,1796,0) · [on the map](https://www.openstreetmap.org/way/235117502) · x -3079, z 1796 <!-- place-way-235117502 -->
  - 51 m from the nearest street, behind houses.
- [x] **Chhatrapati Shivaji Maharaj, memorial.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3464,2032,0) · [on the map](https://www.openstreetmap.org/way/218697382) · x -3464, z 2032 <!-- place-way-218697382 -->
  - Looked up on 24 December 2026: on horseback, on the median of Balbhim Mokate Path (बलभीम मोकाटे पथ), on an oval base of about 21 x 6.5 m that lies east to west. No free photo was found: sword, pedestal and which way it faces are open.
  - Built on 24 December 2026 (`shivaji` in `tools/landmarks/parts/m.js`) on an island of its own: on horseback, 8 m high with its plinth, the flag at the west end, as the map says. Pose, plinth and lettering follow other statues in Pune, and that he looks east is a guess: a photo from the spot would settle it.
- [x] **Metrocity Sports Club, sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3153,1351,0) · [on the map](https://www.openstreetmap.org/way/1119771442) · x -3153, z 1351 <!-- place-way-1119771442 -->
  - A private club, 29 m from the street.
- [ ] **Metrocity Sports and Health Club, sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3197,986,0) · [on the map](https://www.openstreetmap.org/way/235290387) · x -3197, z 986 <!-- place-way-235290387 -->
- [ ] **Yashwantrao Chavan Art Gallery (यशवंतराव चव्हाण कलादालन), arts centre.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3586,1937,0) · [on the map](https://www.openstreetmap.org/node/2455119465) · x -3586, z 1937 <!-- place-node-2455119465 -->
  - Perhaps the block with the orange frame to the left of the theatre. A guess from one photo of August 2025, which shows the changed front: https://commons.wikimedia.org/wiki/File:Altered_facade_of_Yashwantrao_Chavan_Natya_Gruha.jpg (CC BY 4.0)
- [x] **Anandnagar Badminton Hall, sports centre.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3337,1292,0) · [on the map](https://www.openstreetmap.org/way/359938318) · x -3337, z 1292 <!-- place-way-359938318 -->
  - `sportshall`. No photo, so the look is guessed.
- [x] **Rajpath Society ground, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4712,1191,0) · [on the map](https://www.openstreetmap.org/way/259865842) · x -4712, z 1191 <!-- place-way-259865842 -->
  - `gate` on the street east of it.
- [x] **Shikshaknagar ground, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4719,1112,0) · [on the map](https://www.openstreetmap.org/way/259866051) · x -4719, z 1112 <!-- place-way-259866051 -->
  - `gate` on the street east of it.
- [x] **Shantiban Ganesh Mandir (शांतीबन गणेश मंदिर), temple.** A plain building without its own look. [in the game](http://localhost:5199/?area=kothrud&at=-5134,1950,0) · [on the map](https://www.openstreetmap.org/way/651758956) · x -5134, z 1950 <!-- place-way-651758956 -->
  - Tried `shrine` here and at Bedekar Ganpati Mandir (24 December 2026): taking away the house shuffles which shops are open, and boards chosen by hand lose their place. Do it together with the next round of boards.
  - `shrine` on the open corner 27 m north of it. The house of the temple stays, because taking it away would shuffle the shops.
- [x] **PMC - Late. Jayabai Nanasaheb Sutar Maternity Home (सुतार दवाखाना), hospital.** A plain building without its own look. [in the game](http://localhost:5199/?area=kothrud&at=-4077,1864,0) · [on the map](https://www.openstreetmap.org/way/279403631) · x -4077, z 1864 <!-- place-way-279403631 -->
  - `gate` of a PMC clinic with its name.
- [x] **Late Sachin Agre udyan, park.** Grass and trees, without its own gate or statues. [in the game](http://localhost:5199/?area=kothrud&at=-4191,1574,0) · [on the map](https://www.openstreetmap.org/way/660432949) · x -4191, z 1574 <!-- place-way-660432949 -->
  - `gate` of a garden with its name.

## Names and signs

- [ ] **Check the real names on 21 public places.** Taken from the map as they are: वनाज कॉर्नर / Vanaz Corner, परमहंस कॉर्नर / Paramhans Corner, भेलके चौक / Bhelke Chowk, कर्वे पुतळा / Karve Putala, कोथरूड स्टँड / Kothrud Stand, आनंदनगर / Anandnagar, आयडियल कॉलनी / Ideal Colony, शिवतीर्थ नगर / Shivtirth Nagar, जय भवानी नगर / Jay Bhavani Nagar, गुरुगणेश नगर / Guruganesh Nagar, विवेकानंद सोसायटी / Vivekanand Society, कचरा डेपो / Kachra Depot, तात्यासाहेब थोरात उद्यान / Tatyasaheb Thorat Udyan, दि. वि. बाळ उद्यान / D. V. Bal Udyan, कोथरूड पोलीस ठाणे / Kothrud Police Station, कोथरूड टपाल कार्यालय / Kothrud Post Office, तुळजाभवानी माता मंदिर / Tuljabhavani Mata Mandir, दत्त मंदिर / Datta Mandir, मारुती मंदिर / Maruti Mandir, बेडेकर गणपती मंदिर / Bedekar Ganpati Mandir and 1 more. <!-- public-check -->
  - Fix: Correct them under `"public"` in area.json. Remove any that turns out to be a private business.
  - Checked on the web on 24 December 2026: वनाझ कॉर्नर is now वनाज कॉर्नर, as Pune Metro writes it (punemetrorail.org, pune-metro-project-update-marathi.pdf) and as the station here says; Marathi Wikipedia has both. कोथरूड, पौड फाटा, आयडियल कॉलनी, कुंबरे पार्क and निळू फुले agree with Marathi Wikipedia. Streets: जयंत पांडुरंग नाईक पथ (the map had पाडुरंग; Marathi Wikipedia, विठ्ठल हरी घोटगे) and राहुल instead of राहूल, as on the other two Rahul streets. Nothing was found on the temples, the gardens, Sutar Dawakhana, भेलके चौक, कुंकूलोळ or भागुजीबुवा मरे.
- [ ] **The 9 start places need a check and a line with some humour.** Vanaz: "Last stop of the metro, first jam of the day"; Chavan Natyagruha: "900 seats, and parking for nine"; Karve Putala: "Round the statue until the meter says forty"; Cafe Durmil: "Cold coffee so thick that the straw gives up"; Ideal Colony: "Hotel Durgam has no other branch. Find this one first"; Bhelke Chowk: "Five roads, one signal, everybody first"; Anandnagar: "Under the metro, between two signals"; Kothrud Stand: "Every bus to everywhere, in ten minutes"; Kachra Depot: "The rubbish left in 1999, the name stayed". [in the game](http://localhost:5199/?area=kothrud&at=-4427,1473,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50718&mlon=73.80436#map=19/18.50718/73.80436) · x -4427, z 1473 <!-- places-lines -->
  - Fix: Edit `"places"` in area.json (`mr`, `en`, `line`, and `x, z, h` if the spot is dull).
- [ ] **6 public places have no Marathi name on the map.** They have no name board. <!-- public-names -->
  - Fix: Add those worth a board to `"public"` in area.json as `{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}`: Kothrud Police Station (-4626, 1534), Vishwas Library (-3373, 1113), Darshan Library (-3897, 1353), Maharashtra Abhyasika (Study Rooms) (-2990, 1558), Auditorium (-3079, 1796), vishwas library (-3378, 1117).
  - Not added: Vishwas Library is a lending library of one owner, Darshan Library is in "Shop No-7", the study rooms are private too, and a private business gets no real name here. The police station has its board. CSIR-URDIP has moved to the NCL estate on Pashan Road (urdip.res.in), so Paud Road gets none.
- [x] **2 road boards found no corner to stand on.** Painted, but not standing anywhere. <!-- board-spots -->
  - Fix: ARDE Road, Bhelke Chowk. Free a spot with `"clear"`, or leave it.
  - The first four lay behind the barricades. Left: ARDE Road, of which only the first metres are in the drivable part, and Bhelke Chowk, which has its blue name board. A square that is only a few metres of road, between lanes on every side, has no footpath for a board.

## Smaller things

- [x] **1 bus stop without a shelter.** No footpath wide enough was found next to them. [in the game](http://localhost:5199/?area=kothrud&at=-3472,2273,0) · [on the map](https://www.openstreetmap.org/?mlat=18.49994&mlon=73.81341#map=19/18.49994/73.81341) · x -3472, z 2273 <!-- bus-stops -->
  - Fix: Kothrud Stand. Free a spot with `"clear"`.
  - The stand itself is there (`landmarks`), so the stop needs no shelter.
- [ ] **10 playgrounds and pitches are plain grass.** Grass and trees. <!-- pitches -->
  - Fix: Goal posts, nets and floodlights would be new small models.

## Done

- [x] **3 well-known shops here have no parody yet.** Each became a general shop of the same kind. <!-- parodies -->
  - टीव्हीज (Shelar TVS), अधीर एनर्जी (Ather) and बोलतो (Bolt), in boards.mjs. Ather and Bolt are charging points on the map and not shops, so theirs hang on the nearest shopfront, 10 and 50 m away.
- [x] **21 streets have no road board: only the 33 biggest fit on the sheet.** Their names still appear on screen. <!-- road-boards -->
  - The sheet of an area now grows with its streets, up to 73 (ROADS_MOST in tools/city/brands.mjs). Streets that lie behind the barricades are no longer counted.
- [x] **4 kinds of shop are unknown to the game.** They became offices. <!-- shop-kinds -->
  - Added to KIND. A fire station is no shop and gets no board.
- [x] **Tuljabhavani Mata Mandir (तुळजाभवानी माता मंदिर), temple.** A plain building without its own look. [in the game](http://localhost:5199/?area=kothrud&at=-3512,2008,0) · [on the map](https://www.openstreetmap.org/way/317550157) · x -3512, z 2008 <!-- place-way-317550157 -->
  - A small temple of our own (`shrine` with its name and colours) on the lawn beside the shops, 20 m west of the real one. How the real one looks is not known.
- [x] **The edge of the area is a plain rectangle: 81 streets end at a barricade.** It is not where one would stop, for example at a river or a main road. <!-- edge -->
- [x] **Nanasaheb Dharmadhikari Path is squeezed to 5.9 m for 20 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4655,1846,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50381&mlon=73.80220#map=19/18.50381/73.80220) · x -4655, z 1846 <!-- narrow-9170961719-1240766337 -->
- [x] **An unnamed road near Rahul Gangavane Path is squeezed to 4.1 m for 33 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-5251,1596,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50607&mlon=73.79655#map=19/18.50607/73.79655) · x -5251, z 1596 <!-- narrow-10241518246-4703535747 -->
- [x] **An unnamed road near Rahul Gangavane Path is squeezed to 5.9 m for 19 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-5251,1615,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50589&mlon=73.79655#map=19/18.50589/73.79655) · x -5251, z 1615 <!-- narrow-4703535747-7990819034 -->
- [x] **Gandhibhavan Marg is squeezed to 5.5 m for 20 m.** Houses on the map stand in the way, so the road became narrower than the usual 9 m. [in the game](http://localhost:5199/?area=kothrud&at=-4369,2105,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50146&mlon=73.80491#map=19/18.50146/73.80491) · x -4369, z 2105 <!-- narrow-2081066792-2088344876 -->
- [x] **Maharshi Dhondo Keshav Karve (महर्षी धोंडो केशव कर्वे), memorial.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3298,2048,0) · [on the map](https://www.openstreetmap.org/node/2273608806) · x -3298, z 2048 <!-- place-node-2273608806 -->
  - Faces about east on a photo of 2012, as ours does: https://commons.wikimedia.org/wiki/File:Dr_Dhondo_Keshav_Karve.jpg (CC BY-SA 3.0). Taken down about 2016 while the place was done up. Since 2019 a tree of cut iron stands over it, a kalpavriksha 17 feet high with 150 white lamps. Whether it is still there is open.
- [x] **Yashwantrao Chavan Natyagruha (यशवंतराव चव्हाण नाट्यगृह), theatre.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-3581,1995,0) · [on the map](https://www.openstreetmap.org/way/198733121) · x -3581, z 1995 <!-- place-way-198733121 -->
- [x] **Mrutyunjayeshwar Mandir (मृत्युंजयेश्वर मंदिर), temple.** Nothing marks it. [in the game](http://localhost:5199/?area=kothrud&at=-2983,2013,0) · [on the map](https://www.openstreetmap.org/way/215535658) · x -2983, z 2013 <!-- place-way-215535658 -->
- [x] **3 streets have no Marathi name on the map.** They have no road board, and only the English name appears on screen. <!-- road-names -->
- [x] **Traffic drives into a building on a lane.** Seen while trying it out for 45 seconds from each of five start places. [in the game](http://localhost:5199/?area=kothrud&at=-4295,981,0) · [on the map](https://www.openstreetmap.org/?mlat=18.51163&mlon=73.80561#map=19/18.51163/73.80561) · x -4295, z 981 <!-- wall--215-49 -->
- [x] **132 m of street around an unnamed lane near DP Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=kothrud&at=-4884,1821,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50403&mlon=73.80003#map=19/18.50403/73.80003) · x -4884, z 1821 <!-- island-10224862023-10224862020 -->
- [x] **59 m of street around an unnamed lane near Shopping Plaza Road is cut off from the rest.** No traffic reaches it and you cannot drive to it. [in the game](http://localhost:5199/?area=kothrud&at=-3720,1164,0) · [on the map](https://www.openstreetmap.org/?mlat=18.50997&mlon=73.81106#map=19/18.50997/73.81106) · x -3720, z 1164 <!-- island-2236953993-10287405674 -->

## Our own notes

Only somebody from Kothrud can answer these. Asked on 23 December 2026:

- The twins and their lines, and whether the colours are those of the real boards: Durgam (Hotel Durga), Durmil (Cafe Durga), Sujalam (Sujata), Maankari (Mankar).
- Where Jagdamb Snacks, Zatka Misal and Katakirr stand, and which Shivtirth Vadapav is the real one. Which late stalls are missing, and where people really queue.
- The Karve statue: whether the iron tree of 2019 still stands over it.
- The Shivaji statue at Kothrud Stand, on horseback: sword or not, pedestal, which way it faces. A photo from the phone would answer all of it. Nothing stands there yet.
- Which Mhatoba temple people mean: the one in the old village, or the first one on the hill behind. Where the Shaurya sculpture stands, and how the theatre looks today.

Looked up on 24 December 2026:

- The board of Hotel Durga is navy blue, with white letters on a pink-red scroll and "No Branch Else where" under it (photo of 2012, CC BY-SA 3.0: https://commons.wikimedia.org/wiki/File:Durga_Hotel_nCoffee-_Kothrud.jpg).
- Names people use for corners: पौडफाटा, करिष्मा चौक, मयूर कॉलनी फाटा, कोकण एक्सप्रेस चौक, डहाणूकर कॉलनी चौक.
- Nothing was found on the temple of Tuljabhavani, on Shantiban, on how the depot at Kumbre Park looks, or on the boards of the other places to eat.

Left as it is, on purpose:

- The house in the middle of the junction at Ideal Colony is real. Paud Road splits around it.
- The model of Anandnagar station is 132 m long, the real one about 90 m and a little further east.
