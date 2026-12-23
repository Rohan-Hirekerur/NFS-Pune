# Areas

One folder for each part of the city. `deccan` is the map of the game itself. The others are first drafts, made by a script and refined by hand.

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
- `todo.md`: what the script could not build or had to guess. Tick items and write notes: both stay when it is written again.
- `public/areas/<id>/`: the built map, about 6 MB, as the game loads it. In git, because the published game is built from there.
- `public/areas/index.json`: the list of all areas for the menu and the city map. A test fails when it is out of date.
- `data/areas/<id>/`: downloads, pictures and working files. Not in git; the script makes them again.

All areas share one origin (JM Road at Sambhaji Park), one height above the sea and one grid of squares, so drafts can be joined to the game's map later. Until then the game loads one area at a time.

**Unfinished areas are part of the game.** The city map shows them under thin clouds, with thick clouds over everything that is not built. While driving in one, the picture is a little darker and a road-works board says that it is still being built. When its to-do list is done, set `"ready": true` and run `npm run area`: the clouds open the next time the player looks at the map.

## How a new part of the city is made

1. **Draft:** `npm run area -- "Name"`. Look at the pictures and drive it once.
2. **Key places, together with the user.** The first item on the list. The script asks Wikidata which places there somebody wrote about. Then search the web for what no database knows: food and tea, shops, theatres, temples, gardens, hills, festivals, old stories, local jokes. Show the list with a suggestion for each, and agree on it before building:
   - public places (streets, temples, theatres, parks, stations, statues) get their real name, and a gate, a sign or a model of their own;
   - businesses get an invented twin of the same kind in the same spot, with a name that makes a local smile;
   - habits and jokes become notices, signs or small scenes.
3. **Refine:** work through the list, the most important first. Show pictures on the way, above all of signs and places.
4. **Sanity tests,** then a drive on the phone at 60 fps.
5. **Open it:** `"ready": true`. A test refuses this while the key places are not ticked.

**One rule:** the tools must not know any area by name. If something is special about one area, it goes into its `area.json`. If the script cannot do it, it goes on the to-do list.

## Shops chosen by hand

The script gives every shop a board: the twin of a famous one if the map knows its name, otherwise any that fits. That repeats itself, so the main streets of a finished area are chosen by hand in `shops.json`:

- `shops`: `[x, z, "board"]`, one for each shopfront. The board is the `id` in `tools/city/street.mjs`, or the English line of one in `tools/city/brands.mjs`.
- `upstairs`: the boards that may hang over the shops, such as classes and clinics.

`data/areas/<id>/shopfronts.json` lists all shopfronts after `npm run map` or `npm run area`: x, z, street, board, real name. A place without a shop, or a board that does not exist, stops the build and says which.

## Fields of area.json

Positions are in metres: x is east, z is south. Every link in `todo.md` shows them. All fields except `title`, `middle`, `bbox`, `box` and `play` are optional.

| Field | What it does |
| --- | --- |
| `title`, `mr`, `middle` | The name in English and in Marathi, and the middle of the area |
| `ready` | `true` when the area is finished: no clouds, no road-works board |
| `bbox` | What to download: west, south, east, north in degrees |
| `box` | The squares the map is built on. Leave it as it is, or drafts will not fit together |
| `play` | The edge of the drivable part, as a list of corners `[x, z]` |
| `places` | Start places: `mr`, `en`, `line`, `x`, `z`, `h` (the way the car faces, in radians). Delete it to have them chosen again |
| `names` | Street names the map lacks or has wrong: `{"DP Road": ["डीपी रस्ता", "DP Road"]}` |
| `public` | Real names on public places: `{"mr": "", "en": "", "x": 0, "z": 0, "c": 1}`. `c` is the colour: 0 blue, 1 maroon, 2 police, 3 garden green, 4 post office red. Never a private business |
| `clear` | Spots to keep free: `["house", x, z, radius]`. Also `tree`, `lamp`, `wall`, `prop` |
| `widths` | Width of a street: `{"Name": [half width, footpath, importance]}`. Importance runs from 0 (main road) to 3 (drive) |
| `rises` | Raise or lower the ground, for flyovers. See Garware Bridge in `deccan` |
| `landmarks`, `sites` | Places an existing model: `{"k": "shrine", "x": 0, "z": 0, "h": 0}`. `sites` also keeps houses and trees off the spot |
| `special` | `skip`: map ids of buildings to leave out. `kinds`: buildings replaced by a model |
| `find` | A model at a place found by its name on the map: `["name", "model", radius]` |
| `shops` | Which mix of shops a street has: `{"Name": "fc"}`. Mixes: `fc`, `jm`, `mid`, `lane` |
| `stalls`, `paved` | Clothes stalls along a street, paved forecourts |
| `lanes` | Lanes for walking only: `{"p": [[x, z], [x, z]], "gate": "hklane", "stalls": true}`. `p` is the line on the map; the gates and stalls begin where the footpath of the street at each end stops |
| `busStops`, `lamps`, `parking`, `props`, `crowds` | Single things placed by hand. Without `busStops` they come from the map |
| `auto` | `false` only for `deccan`, which was worked out by hand |
