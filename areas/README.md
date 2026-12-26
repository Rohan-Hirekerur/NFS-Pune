# Areas

One folder for each part of the city. `deccan` is the map of the game itself. The others began as first drafts, made by a script, and are refined by hand; `kothrud` and `karve-road` are open since 24 December 2026.

```bash
npm run area -- "Kothrud"                  # downloads the map data, builds a draft, writes the list of what is left to do (about a minute and a half)
npm run area -- "Kothrud" --at=18.5074,73.8077 --size=1200   # another middle, or another size in metres (500 to 1800)
npm run area -- kothrud                    # builds it again after a change in area.json
npm run area -- kothrud --download         # the same, with fresh map data
npm run area                               # lists the areas and how much is left in each, and brings the city map up to date after "ready" was changed
npm run dev                                # then open http://localhost:5199/?area=kothrud
npm run check -- --area=kothrud            # speed and pictures on the phone
```

- `area.json`: the settings, edited by hand. The script writes it once and does not change it afterwards.
- `shops.json`: boards chosen by hand, shop by shop (below). Optional.
- `boards.mjs`: shop boards that only this area has (below). Optional.
- `todo.md`: what the script could not build or had to guess. Tick items and write notes: both stay when it is written again.
- `public/areas/<id>/`: the built map, about 6 MB, as the game loads it. In git, because the published game is built from there.
- `public/areas/index.json`: the list of all areas for the menu and the city map. A test fails when it is out of date.
- `public/areas/net.json` and `net.bin`: the streets of all areas as one network for the traffic, by `tools/area/join.mjs`. Roads of two areas that end at the same point are joined. A test fails when it is out of date.
- `data/areas/<id>/seam.json`: what a finished map leaves behind for areas that join it later. Written by every build.
- `data/areas/<id>/`: downloads, pictures and working files. Not in git; the script makes them again.

All areas share one origin (JM Road at Sambhaji Park), one height above the sea and one grid of squares, so they fit together. The city map goes from one to another without loading the page again, and one drives across where two of them touch (below).

**Unfinished areas are part of the game.** The city map shows them under thin clouds, with thick clouds over everything that is not built. While driving in one, the picture is a little darker and a road-works board says that it is still being built. When its to-do list is done, set `"ready": true` and run `npm run area`: the clouds open the next time the player looks at the map.

## How a new part of the city is made

1. **Draft:** `npm run area -- "Name"`. Look at the pictures and drive it once.
2. **Key places, together with the user.** The first item on the list. The script asks Wikidata which places there somebody wrote about. Then search the web for what no database knows: food and tea, shops, theatres, temples, gardens, hills, festivals, old stories, local jokes. Show the list with a suggestion for each, and agree on it before building:
   - public places (streets, temples, theatres, parks, stations, statues) get their real name, and a gate, a sign or a model of their own;
   - businesses get an invented twin of the same kind in the same spot, with a name that makes a local smile;
   - habits and jokes become notices, signs or small scenes.
3. **Refine:** work through the list, the most important first. Show pictures on the way, above all of signs and places.
4. **Sanity checks** (`tools/area/sanity.mjs`), then a drive on the phone at 60 fps. `npm run area -- <id>` runs them and puts each fault on the to-do list: something solid on a road or in a lane, a main or secondary street too tight for a car, roads of different heights joined, less than 4.5 m under a deck, beam or roof, a start place or signal that no car can reach, and a tree that grows through a flyover or the metro.
5. **Open it:** `"ready": true`. A test and `npm run area` refuse this while there are faults, and a test while the key places are not ticked.

**What gives way by itself in a new area.** The map draws houses and streets a little apart from how wide they are here, and nobody has to clear that by hand:

- Corners of houses move back from streets: 1.2 m behind the kerb of a main road, 0.9 m on a secondary street, just out of the way in a lane (`tools/area/giveway.mjs`). A house keeps its walls and shopfronts, so boards chosen by hand move with it. The build says how many moved. When a rule for streets or houses changes after `shops.json` was made, the positions in it have to follow; the build names every board that has lost its shopfront.
- Crowns of rain trees keep out of flyovers and the metro. The tree is turned or gets another shape, otherwise a palm stands there (`tools/area/trees.mjs`).
- A road name board stands on the other side where a divider is too narrow for it, and the price board of a petrol pump keeps off the tarmac.

**One rule:** the tools must not know any area by name. If something is special about one area, it goes into its `area.json`. If the script cannot do it, it goes on the to-do list.

## Shops chosen by hand

The script gives every shop a board: the twin of a famous one if the map knows its name, otherwise any that fits. That repeats itself, so the main streets of a finished area are chosen by hand in `shops.json`:

- `shops`: `[x, z, "board"]`, one for each shopfront. The board is the `id` in `tools/city/street.mjs`, or the English line of one in `tools/city/brands.mjs`.
- `upstairs`: the boards that may hang over the shops, such as classes and clinics.
- In a draft, a named street that has at least one shop in the list has only those that are listed. So go through the whole street, or leave it to the script. Streets that are not in the list keep the shops that the script deals out.

`data/areas/<id>/shopfronts.json` lists all shopfronts after `npm run map` or `npm run area`: x, z, street, board, real name. A place without a shop, or a board that does not exist, stops the build and says which.

**Boards of an area's own.** The general sheet `public/tex/signs.webp` is full. Every area that is loaded has its own place for a sheet, so it may bring one. `boards.mjs` exports `BOARDS`, written like `STREET` in `tools/city/street.mjs`, each with `over`: the board whose place it takes, by its `id` or English line.

```js
import { shop } from '../../tools/city/street.mjs';
export const BOARDS = [
  shop('newid', 'cafe', 'मराठी नाव', 'ENGLISH NAME', 'tin', 'C', '#0d3f9a', '#ffffff', '#ffe14d', '', 'baloo8', 'mont8', 'the small line', { over: 'the id' }),
];
```

- Give up a board that the area does not need, such as the twin of a shop that is somewhere else. It is then neither painted nor hung there, and `shops.json` cannot name it.
- Every other board keeps its number on the sheet.
- Light letters burn out at night, thin Marathi ones first. The painter dims them by itself (`lamp` in `tools/build-signs.mjs`); outlined and metal letters read best.
- Paint and look: `node tools/build-signs.mjs signs --area=<id> --only=newid --png=<folder>`.
- Then paint the sheet with `node tools/build-signs.mjs signs --area=<id>` and build the map again. `npm run area` does not paint it.
- The sheet goes to `public/areas/<id>/signs.webp`, with `signs.json` beside it. A test fails when `boards.mjs` or the general list has changed since. It does not see a change in the drawing code, so paint again after one.
- To stop using it, delete `boards.mjs`, `signs.webp` and `signs.json`, and build the map again.

## Areas that touch

Every map is built 85 m beyond its barricades. When a newer area names an older one under `joins`, the older one stays as it is, to the byte. The newer one begins exactly where the older one's 85 m end, and takes over what it finds on that line: the height of the ground, the lines and widths of the streets, and the track of the metro. In the game the barricades between them disappear when both are open.

1. **`play` of the newer area must reach into that of the older one,** by 20 m or more on every street that should go through. The barricades of the older area inside it are the ones that open.
2. **`box` must hold the whole strip** where the two meet.
3. **Build the older area first,** then the newer one. After a change of the older one, build the newer one again.
4. **Look at the fit:** `node tools/area/seamcheck.mjs <newer> <older>` lists edges of streets, heights, houses and barricades that do not match. `tests/join.test.mjs` checks every pair, lets a car drive across and sends five minutes of traffic over the seam. `tests/across.test.mjs` drives the whole way from Goodluck Chowk to Karve Putala between the real walls: extend it when the city grows.
5. **Better no junction on the line.** The older part does not round a corner that lies beyond it. The newer one then lays a kerb along the line and follows a bend of the older street for 12 m more, which is enough for lanes. For a main road move `play` instead, but only that of an area without `shops.json`: 8 m more of Kothrud would have emptied 132 shopfronts chosen by hand.
6. **An area may touch several older ones.** Name them all under `joins`. Where three meet, the oldest keeps the ground. Two parts may also meet only on a bridge of the newer one, as Karve Road and Shivajinagar do on the Chavan Bridge.

Streets that the older area has not built end at the line and stand on the to-do list.

## The river and its bridges

`areas/river.json` belongs to the whole city, because the Mutha runs through several parts of it. Every map cuts the same bed into its ground, so the parts fit together on both banks, and each draws the water and the bank wall in its own piece. The work is done in `tools/area/river.mjs`, whose first lines describe every field.

- **A bridge** has a line from foot to foot (`p`), `half` its width, `walk` for the footpath on each side, the heights of its feet (`y`), and what lies between them (`over`). `by` names the part of the city that builds it; all others only leave it room. `piers` are the places of its pillars, in metres along the line. Between those of a stone bridge there is an arch.
- **Its look** is in `PUL` in `tools/landmarks/parts/o.js`, under the same `id`: parapet, pillars or arches, colours, lamps, and how it is lit at night. A new bridge starts as a copy of the nearest one.
- **A foot ends at the kerb** of the street it comes down to, not in the middle of the crossing, or its railing stands in the way.
- **`y` must be the height of the street** at both feet, or there is a step. `tests/river.test.mjs` checks that, and that neither ground nor water comes up through the road.
- **A street that passes under a bridge** may need to go down: `dips`. 4.2 m should stay free. A dip needs about 13 m of street for each metre, on both sides.
- **A street that would run into a pillar or a foot** moves aside: `bends`. Riverside Road passes under the second arch of Lakdi Pul that way, as it does in Pune.
- **The outline of the water** comes from the map: `node tools/area/river.mjs data/areas/<id>/osm.json` writes `water` again and keeps the rest.
- After a change, build all parts that the river runs through, the oldest first.

## Fields of area.json

Positions are in metres: x is east, z is south. Every link in `todo.md` shows them. All fields except `title`, `middle`, `bbox`, `box` and `play` are optional.

| Field | What it does |
| --- | --- |
| `title`, `mr`, `middle` | The name in English and in Marathi, and the middle of the area |
| `ready` | `true` when the area is finished: no clouds, no road-works board |
| `joins` | The areas this one touches and gives way to, by their ids: `["deccan"]`. Those stay as they are (below) |
| `bbox` | What to download: west, south, east, north in degrees |
| `box` | The squares the map is built on. Leave it as it is, or drafts will not fit together |
| `play` | The edge of the drivable part, as a list of corners `[x, z]` |
| `places` | Start places: `mr`, `en`, `line`, `x`, `z`, `h` (the way the car faces, in radians). Delete it to have them chosen again |
| `names` | Street names the map lacks or has wrong: `{"DP Road": ["डीपी रस्ता", "DP Road"]}` |
| `public` | Real names on public places: `{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}`. `c` is the colour: 0 blue, 1 maroon, 2 police, 3 garden green, 4 post office red. Never a private business |
| `clear` | Spots to keep free: `["house", x, z, radius]`. Also `tree`, `lamp`, `wall`, `prop` |
| `widths` | Width of a street: `{"Name": [half width, footpath, importance]}`. Importance runs from 0 (main road) to 3 (drive) |
| `rises` | Raise or lower the ground, for flyovers. See Garware Bridge in `deccan` |
| `flyovers` | Flyovers to drive over and under: `name`; `ways`: the map ids of everything that runs over it, ramps too; `p`: its middle line from foot to foot; `half`: half its width; `up`: how many metres each ramp climbs; `solid`: up to this height its ramps stand on earth, 6.7 for a dam with a short bridge in the middle; `piers`: metres along the line where its own pillars stand, or nothing if it hangs on those of the metro; `signs`: letterings on its side, `[[key, metres along, 1 right or -1 left, size]]`; `board`: the two lines on the gantry over the way up. The keys are in `tools/landmarks/texts.json`. Its lanes come from the one-way lines of the map: they leave the street before one foot and join it again behind the other, and the build stops if there is no street there. Roads beside it make room by themselves (`tools/area/flyover.mjs`) |
| `landmarks`, `sites` | Places an existing model: `{"k": "shrine", "x": 0, "z": 0, "h": 0}`. A shrine takes a name and colours: `"n"`, one of the Marathi names in `public`, `"wall"` and `"trim"`. Put models on free ground once boards are chosen by hand: a house that goes away shuffles the open shops. `sites` also keeps houses and trees off the spot, as far as its `"r"` in metres; without it only the older small models do. A `station` here takes the place of the one the script drew within reach: `look` gives it its own shell (`SKIN` in `tools/landmarks/parts/j.js`), `n` and `en` correct its name. Entrances are `metrogate` under `landmarks`. For a large or long one, use `special.skip` for the building of the map and `clear` for the rest |
| `special` | `skip`: map ids of buildings to leave out, and of drives or lanes that nothing needs (a theatre's own drive under its model). `kinds`: buildings replaced by a model |
| `find` | A model at a place found by its name on the map: `["name", "model", radius]` |
| `shops` | Which mix of shops a street has: `{"Name": "fc"}`. Mixes: `fc`, `jm`, `mid`, `lane` |
| `stalls`, `paved` | Clothes stalls along a street, paved forecourts |
| `islands` | Raised islands in the middle of a street, wider than its divider, for a statue: `{"p": [[x, z], [x, z]], "half": 2.3}`. `p` is the middle line, `half` half the width; the ends are round and reach that much further. The tarmac gives way, the lanes stay where they are, so leave them room |
| `lanes` | Lanes for walking only: `{"p": [[x, z], [x, z]], "gate": "hklane", "stalls": true}`. `p` is the line on the map; the gates and stalls begin where the footpath of the street at each end stops |
| `busStops`, `lamps`, `parking`, `props`, `crowds` | Single things placed by hand. Without `busStops` they come from the map |
| `trees` | Trees planted by hand: `[[x, z], [x, z]]` |
| `late` | What a finished area gets at the very end of its build, so that nothing else moves: `{"dividers": true, "houses": [map ids], "gone": [sites], "piers": [[x, z, to x, to z]], "models": []}`. Dividers between the halves of a road, houses whose walls step back behind the footpath (`tools/area/late.mjs`), models that another part has taken over, such as the bridges, and pillars that move aside. `models`: a landmark that takes the place of one house of the map, without shuffling the shops: `house`, its map id; `p`, the outline of the model; `paved`, the ground around it that becomes footpath; `clear`, as above, for the walls and trees before it. The landmark itself stands in `landmarks`, or for Deccan in `sites_hand.js`, without a radius |
| `auto` | `false` only for `deccan`, which was worked out by hand |
