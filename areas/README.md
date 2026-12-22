# Areas

One folder for each part of the city. `deccan` is the map of the game itself. The others are first drafts, made by a script and refined by hand.

```bash
npm run area -- "Kothrud"                  # downloads the map data, builds a draft, writes the list of what is left to do (about a minute and a half)
npm run area -- "Kothrud" --at=18.5074,73.8077 --size=1200   # another middle, or another size in metres (500 to 1800)
npm run area -- kothrud                    # builds it again after a change in area.json
npm run area -- kothrud --download         # the same, with fresh map data
npm run area                               # lists the areas and how much is left in each
npm run dev                                # then open http://localhost:5199/?area=kothrud
npm run check -- --area=kothrud            # speed and pictures on the phone
```

- `area.json`: the settings, edited by hand. The script writes it once and does not change it afterwards.
- `todo.md`: what the script could not build or had to guess. Tick items and write notes: both stay when it is written again.
- `data/areas/<id>/`: downloads, the built map and pictures. Not in git; the script makes them again.

All areas share one origin (JM Road at Sambhaji Park), one height above the sea and one grid of squares, so drafts can be joined to the game's map later. Drafts open only with `npm run dev`. They are not part of the published game.

**One rule:** the tools must not know any area by name. If something is special about one area, it goes into its `area.json`. If the script cannot do it, it goes on the to-do list.

## Fields of area.json

Positions are in metres: x is east, z is south. Every link in `todo.md` shows them. All fields except the first four are optional.

| Field | What it does |
| --- | --- |
| `title`, `middle` | The name on the menu, and the middle of the area |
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
| `stalls`, `lanes`, `paved` | Clothes stalls along a street, lanes for walking only, paved forecourts |
| `busStops`, `lamps`, `parking`, `props`, `crowds` | Single things placed by hand. Without `busStops` they come from the map |
| `auto` | `false` only for `deccan`, which was worked out by hand |
