---
paths:
  - "areas/**"
  - "public/areas/**"
  - "tools/area.mjs"
  - "tools/area/**"
  - "tools/city/**"
  - "tools/landmarks/**"
  - "tools/build-*.mjs"
  - "src/areas.js"
  - "src/world/city/{landmarks,tile}.js"
  - "src/world/{give,wreck}.js"
---

# The map, areas, landmarks, signs and models: easy to get wrong

- **`src/world/city/landmarks.js` is generated.** Edit `tools/landmarks/parts/` or `tools/landmarks/sites.json`, then run `node tools/landmarks/build.mjs`. A test fails when it is out of date.
- **`public/areas/index.json` is generated** from `areas/*/area.json` and the built maps, by `npm run area` and `npm run map`. Start places and the names of areas are in `area.json`, not in the code.
- **`public/areas/net.json` and `net.bin` are generated** by the same commands (`tools/area/join.mjs`): the streets of the whole city for the traffic. A change of `Net` in `src/game/city.js` needs them made again; a test fails otherwise.
- **The older part of the city never gives way** (`joins` in `area.json`, "Areas that touch" in `areas/README.md`). Its strip of 85 m beyond the barricades is finished and becomes drivable; the newer map says `NEIGHBOUR` there. Build the older one first: the newer one reads its `seam.json`.
- **The edge of the ground is cut exactly on the line 85 m outside `play`,** so that a later map can begin there without a gap. Deccan's and Kothrud's maps changed for this once, on purpose (23 Dec 2026).
- **What gives way when a car hits it is a `thing`** (`things` in `src/world/city/tile.js`, weights in `src/world/give.js`): it knows which posts and which triangles are its own. New street furniture is drawn inside `own(...)`, in one go, or it stands like a wall. What hangs between two posts goes into `ropes`. How it falls and when it returns: `src/world/wreck.js`. Trees, houses, landmarks and barricades have no thing, and stay hard (user, 25 Dec 2026).
- **What is added to every street later comes last,** like the twin bins at the end of the placing in `tools/build-city.mjs`: after everything else, without `rnd()` (`prop` draws one unless it gets a `hue`), and left out of `print` in `tools/area/light.mjs` when it shades nothing. So nothing else moves and the light stays as it is. Compare the old and the new map before going on.
- **After changing kinds, shapes or sizes of trees, build all maps again** (`node tools/build-city.mjs --area=<id>` for each): which tree may stand beside a flyover or the metro follows from its crown. After #74 that was forgotten in 59 squares.
- **Every part of the city counts its own streets and names.** Compare names by their text and roads by area and number, never by number alone (`src/game/town.js`).
- **What was set by hand for today's map** (edge, bridge, name boards, free spots, stalls) is in `areas/deccan/area.json`, its fields in `areas/README.md`.
- **Shop boards chosen by hand** are in `areas/<id>/shops.json`, laid over what the script dealt out. They change names, never where shops are. Dealing shops out differently in `tools/build-city.mjs` moves trees, people and parked scooters too, because everything draws on one row of random numbers.
- **The order of the boards is their place on the sheet.** Add new ones at the end of `tools/city/street.mjs`, or replace one, then paint the sheet and rebuild the map together. Kothrud's map has the numbers of the older boards in it. An area with `areas/<id>/boards.mjs` has a sheet of its own, to be painted again too.
- **Sheets of road boards differ in height.** The one of a new area grows by 256 pixels for each 20 streets above 33 (`roadsHigh` in `tools/build-signs.mjs`), up to `ROADS_MOST` streets. So never count on 2048: the height is in `size` of its `boards.json`, and the garage's pictures are stretched when it changes sheets (`_stretch` in `src/world/city/world.js`).
- **The tools know no area by name.** What is special goes into `area.json`; what the script cannot do goes on the to-do list. A test checks it.
- **A change to `tools/build-city.mjs` for drafts must leave today's map the same:** run `npm run map` and see that git shows no change in `public/map/`.
- **Rebuild the map** (`npm run map`) after changing `SITES`, `tools/city/brands.mjs` or `areas/deccan/area.json`. It takes 6 to 15 seconds on a cool laptop, and Kothrud 25 to 90. Large cuts of streets are kept in `data/areas/<id>/cuts` (`tools/city/cut.mjs`), so only a change of the streets themselves takes the longer time.
- **Sources for rebuilding props and signs** are in `data/models/` (about 210 MB, not in git, only on the user's laptop). Rebuild shop interiors one band at a time on a hot laptop: `node tools/build-signs.mjs rooms --bands=0-1`, then `--pack`.
- **A flyover is a road above a road** (`decks` in the map, `up` on its roads and lanes). `tools/area/flyover.mjs` makes the deck, its lanes and the tarmac at its feet from one line, the landmark (`tools/landmarks/parts/i.js`) draws it. Its walls have the tag `rail`: they stop only who is up there. Whatever goes through all roads must decide what it does with `up` ones: no houses, lamps, name labels or survey for them.
- **The map's `.bin` must be handed to `Ground` and `buildTile` as an `ArrayBuffer`.** From a Node `Buffer`, as `readMap` gives it, a typed array ignores the position and copies the whole file: nonsense, and 400 times slower. Every part numbers its own squares, so find them by `x` and `z`.
- **A house of the map may stand in the lane.** In new parts its corners give way (`giveWay` in `tools/area/giveway.mjs`), in Deccan only the ones named under `late` do. The surface map says "house" there and not "road", so a check that asks for tarmac does not see it: ask the lanes (`lane` in `tools/area/sanity.mjs`). Taking a house out moves shopfronts: the build then names the boards in `shops.json` that have lost theirs.
- **What a finished area gets afterwards goes under `late` in its `area.json`** (`tools/area/late.mjs`): dividers, and houses that step back. It comes at the very end of the build and draws no random number, so shops, trees and people stay where they are. Compare the old and the new map thing by thing after such a change.
- **A tree is as wide as its crown,** up to 19 m to each side. Its number in the map decides shape, turn and size (`treeAt` in `src/world/city/species.js`, which also decides its kind by the place), so tools and game must both ask there. Trees near decks and the metro are settled at the very end of the build (`tools/area/trees.mjs`), so that nothing else changes its place.
- **Build Kothrud before Karve Road, never both at once** when the edge between them may change: the newer one reads the `seam.json` of the older one.
- **Shapes can be checked without a phone:** `node tools/preview.mjs out.png "x,z,heading,height"` draws flat colours in two seconds, with no browser or graphics chip. It finds things that float, are buried or face the wrong way. It says nothing about light or speed.
