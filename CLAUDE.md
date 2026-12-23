# Pune Underground: project brief

Read this first in every session, and keep it current: when a milestone lands, a plan changes or the user states a preference, update this file in the same commit. `README.md` explains how to run and test the game. This file explains what we are making and how the user wants it made.

## The game

Night driving in tuner cars on the real streets of Pune, in the browser, in the spirit of the street racers of the early 2000s. Their graphics and gameplay are the least it has to reach, and in the user's words "the more realistic the better".

**The name is Pune Underground**, for the game and for the repository (user, 23 Dec 2026, to stay clear of a well-known racing series and its publisher). Do not name that series in anything public: code, notes, commit messages, releases. The notice in the credits that the game is not affiliated with the publisher stays. The folder on the user's laptop keeps its old name, because notes and history are tied to its path.

**The feel**
- Night, just after rain. Black wet asphalt that mirrors neon, shop signs, tail lamps and sodium street lamps. Dark sky, warm lamps, strong colour from shops. If a change makes the road grey, flat or washed out, it is wrong.
- Unmistakably Pune, not a generic Indian city. Someone from Pune should recognise the corner they are on.
- Free roam in a living city: signals with queues, bikes creeping to the front, rickshaws, PMPML-style buses, carts, dogs, parked scooters.
- Tuner-car energy: low camera, drift, nitrous, a car that looks good from behind.

## The user's taste

- **Quality is never traded away.** Not for the laptop, not for speed of delivery. Find savings that leave the picture the same.
- **The more curated for Pune, the better.** What they praised most: Marathi name plates, Bal Gandharva Ranga Mandir, and "other touches like that". Marathi comes first on signs, English second. Dry Puneri humour is welcome (rude house notices, "bun maska at Cafe Best Luck").
- **Parody shops, placed from map data.** A real shop becomes an invented one of the same kind in the same spot: a Nike store becomes "Check Sports" with a check mark, Starbucks becomes "Starpaisa".
- **Use good free 3D models** wherever they fit, instead of generating everything.
- **Retro cars.** They asked for the feel of an E30 M3 or a 560 SEC.
- **What they loved in the checkpoint (22 Dec 2026):** the Marathi road boards and the name plate that appears when you change streets, the Fergusson College building ("way over what I was expecting"), the map and the quick jump to places. "This is the perfect direction."
- **Real place names where they are free to use.** Use the real name for streets, colleges, temples, theatres, parks, stations, bus stops and public offices. Private businesses stay parodies unless a name is clearly free to use.
- **Take initiative.** Ideas that add realism are welcome without asking. They like short progress updates, and a playable checkpoint when a list gets long.

## Rules that do not change

- **Public website is the goal.** Only openly licensed assets, with credits in `CREDITS.md` and in the game's Credits panel. No real brands or logos on shops, cars or plates. Real street and landmark names are fine. No Google Street View pictures; Wikimedia Commons is fine for reference.
- **Check looks and speed on the phone only** (Samsung S26, Chrome, over USB). The laptop overheats and drops to about a fifth of its speed. Use it for editing, short Node checks and the dev server.
- **60 fps on the phone at Full graphics.** Measured budget that holds it: about 1.0 million triangles and 300 draws at 1678×774 with multisampled edges.
- **It must run on the phone with the laptop off.** `npm run phone:install` stores the whole game on the phone. The one-file version opens in Chrome on any tablet or phone. The user picks it up on the tablet from GitHub releases, not from the Downloads folder (asked 22 Dec 2026), so publish every version that is good to play: commit, then `npm run release -- "What changed"`. GitHub tests it, builds it and attaches it.
- **Never leave a broken version.** The user works within a session limit, so finish and commit one change at a time, and keep the last good build playable.
- **Automate the first draft, refine by hand** (asked 22 Dec 2026, to save the user's tokens). `npm run check` before every commit instead of single tests, builds and phone runs. `npm run area -- "Name"` for every new part of the city, then work through `areas/<id>/todo.md` together: read the list, not the map data. "Keep checking that the automation is not adding too many one-offs. If that seems to be happening, we can always keep automation out." So the tools know no area by name (a test checks it), what is special goes into `area.json`, and what the script cannot do goes on the list, not into more code.
- **Commit as you go**, in small commits that say what changed and why. The repository is public: https://github.com/Rohan-Hirekerur/Pune-Underground. Making a release pushes the commits too; otherwise push only when asked.

## Milestones

**Done**
1. JM Road slice: 600 m, sprint and drift events (22 Dec 2026).
2. Phone version: touch controls, Full graphics at 60 fps on the S26 (22 Dec 2026).
3. Open world (checkpoint on the phone 22 Dec 2026, waiting for the user's review): JM Road, FC Road, Deccan, Shivajinagar, Apte Road, Ghole Road and the lanes between, about 18 km of road. Real terrain, nine signal junctions, traffic, four petrol pumps, about 20 landmarks, about 850 shops with lit interiors, about 700 people, Marathi road boards, a second car (Dakkhan 88), a start menu with nine places, a city map, and offline play on the phone.

**Now: feedback from the checkpoint** (22 Dec 2026; the user said "no need to pick everything now, but keep it noted")
- [x] Less traffic: half by default, and Quiet / Evening / Rush hour in the menu.
- [x] Gearbox: follows the accelerator, changes up early when driven gently, kicks down when floored.
- [x] Deccan flyover: Abasaheb Garware Bridge, about 2.5 m of extra rise (`rises` in `areas/deccan/area.json`), with a parapet and the real plaque text. The rest of the terrain is real but gentle, so the area reads as flat.
- [x] Women's shopping stalls: Hongkong Lane (real, in the map data) and clusters on FC Road (placed by rule). Model `theka` in `tools/landmarks/parts/f.js`.
- [x] Real names on 14 public places (`public` in `areas/deccan/area.json`).
- [x] Look around: drag above the pedals, drag with the mouse, or the right stick.
- [x] Seen on the phone, installed there, and in the one-file version (22 Dec 2026). Waiting for the user's review.
- [x] PS5 controller, and any other standard one (22 Dec 2026): driving, menus, map, credits, vibration, and a pause when it disconnects. `src/game/pad.js`. Tested on the phone with a made-up controller; waiting for the user to try the real one over Bluetooth.
- [x] No hiss while accelerating (user's request); only nitrous hisses.
- [x] Rain drops on the paint and glass of the player's car: `rained` in `src/vehicle/car.js`. No measurable cost.
- [x] **No flicker on the car** (22 Dec 2026, user's report). Same cause as on the road: detail finer than a pixel (a drop, the crease of a panel) threw a bright lamp from pixel to pixel, and the glow made a large blot of every spark. Now each reflection is as wide and as dim as it is on average within its pixel (`spread`, `duller`), and a drop is a lens only from close by; from farther away it has a fixed bright and dark side. Flicker of the body at 75 km/h, against a finely sampled picture of the same moment: 434 before, 55 now at Goodluck Chowk, 210 and 48 on JM Road, per thousand pixels.
  - Small lamps, windows and signs in the distance flicker for another reason: their edges are finer than the four samples in a pixel. Capping their brightness did not help. Left as it is, as the user asked.
- [x] **Clouds over the rest of Pune** (22 Dec 2026, asked for by the user): the city map shows every area in its true place, thick clouds where nothing is built, thin clouds over a first draft, and the clouds open when an area is built or finished. Driving in a draft is a little darker, with a road-works board at the top (काम चालू आहे, गैरसोयीबद्दल क्षमस्व). Drafts are now part of the published game. Going to another area reloads the page, because streets are never unloaded.
- [x] Road reflections a little weaker (22 Dec 2026, user's request): `shine` in `src/world/city/materials.js`, picked on the phone from four strengths. Weaker than this and the neon goes.
- [x] **Heat and compressed textures** (22 Dec 2026). The picture is the same; per frame the phone does less. Measured on fixed pictures with `tools/phonebench.mjs`:
  - Processor time to prepare a picture: 5.3 to 4.0 ms. three.js prepared everything afresh on every frame; `src/render/still.js` stops that for what never changes.
  - Graphics time for the main picture: about 8.5 to 7 ms. The sky is painted last (`src/render/sky.js`), the four-sample picture is no longer written to memory (`pipeline.js`), and leaves are lit only where they are seen (`trees.js`).
  - Pictures are packed on the device while loading (`src/render/pack.js`, ASTC on the phone, BC7 on computers): 168 MB less graphics memory, a quarter of a second more loading, no larger download. It does not make the game faster, but it leaves room for a larger map.
  - Above about 41 °C the phone cuts its graphics clock so far that this alone is not enough. Then `src/render/steady.js` draws fewer pixels, now in small steps (100, 92, 85, 78, 70, 62 % along each side; before 85, 70, 58), and gives them back when the car stands or a menu is open and the phone has kept up for a while. Before, they stayed lost until the game was reloaded.
  - Tried without gain: sorting by material, nearest squares first, plainer shaders for walls, shops and signs. The trees are still the dearest part (about 1.3 ms), then the road.
- [x] **After trying it on a gaming laptop** (22 Dec 2026, user's report):
  - Blurry at the highest setting: computers drew 75 % of the window and ignored the screen's scaling. Now Full draws every pixel of the screen, and **Ultra** (computers only) up to twice as many along each side.
  - Dots under the lamps when accelerating: computers blended earlier frames, which fell apart at speed. That path is gone. Phones and computers now draw in the same way, so a look at the phone counts for both. The speed blur has more samples and no longer shows dots around bright lamps.
  - Reflections flickered: the fine grain of the asphalt shifted the mirror image pixel by pixel. Now long soft streaks (`mirrored` in `src/world/city/materials.js`), and smoothed edges in the mirror for 0.2 ms. Sudden changes of brightness while creeping along JM Road: 22.8 before, 0.8 now, per thousand pixels. A finer mirror alone made it worse. Screen-space reflections were not tried: they lose what leaves the screen.
  - The gate of Hongkong Lane stood on JM Road. Gates and stalls of a lane now begin where the footpath of the street stops, worked out by the map builder, and a test checks it.
- [x] **Calculated reflections** (22 Dec 2026). The user asked for a way that removes the flicker. It was tried on its own branch with a switch between old and new; they compared them, chose the new one ("much better") and it is the base from here on (23 Dec 2026).
  - Lamps, neon, signals and the lamps of vehicles draw long streaks worked out from where each light is (`src/render/streaks.js`), instead of from a picture of it. The mirror still shows walls, shops and puddles, with lights only up to `CAP`. The lights are found in the triangles of the city (`src/world/city/emitters.js`), so nothing is listed by hand.
  - What bends and blurs the mirror no longer follows the grain of the asphalt, only slopes as broad as a hand.
  - Sudden changes of the reflections alone while creeping, per thousand pixels: at Goodluck Chowk 6.1 before, 0.5 now, as a computer draws it; on the phone 3.4 and 0.5. Brightness and colour of the road are the same. Costs 0.2 ms of graphics and about 0.3 ms of processor time per picture.
- [x] **New menus** (23 Dec 2026, user's request: a simple main screen, a flow like the street racers of the early 2000s, settings on a page of their own with tabs, a garage, a less crowded map, full screen from the start). One rule holds everywhere: the main menu, the car and pause are the three starting points, the city map, the garage and the settings open on top of any of them, and Back goes one step up.
  - Title: a picture and a rude notice. The first tap fills the screen and turns the sound on, because browsers allow neither without one.
  - City map: parts of the city as tabs, one card for the chosen place instead of a list, and a tap on any street starts there.
  - Garage: a real room, 600 m beyond the map, with both cars, their measured figures and the paint.
  - Sliding refills nitrous again. That was lost when the open world replaced the first version.
- **Graphics, next steps the user liked** (asked for 1 to 3 on 22 Dec 2026; drops from step 3 are done). Do them with the heat work, one at a time:
  1. Compressed textures: done, see above.
  2. Real reflections on the car: small surround pictures taken along the roads at load and blended while driving, instead of one fixed night sky.
  3. Better wheels and lamps on both cars.
  - Then: baked soft shadows and shop light on footpaths, light drizzle, and headlight shadows last (the most expensive).
- Later: bridges you can drive over (Sambhaji Bridge, Bhide Bridge, Balgandharva Bridge are in the map data but outside the driving area), and the curved Art Deco corner building Shivdarshan at FC Road and JM Road (photos on Wikimedia Commons).

**Start here next session** (order agreed 22 Dec 2026)
1. Driving feel and handling (suggested, not yet confirmed), or the graphics steps 2 and 3 above.
2. Refine Kothrud together from `areas/kothrud/todo.md`, then set `"ready": true`.
   - [ ] **Sanity tests that every new area must pass before it is opened** (user, 23 Dec 2026; do it together with Kothrud). They are for cases like these two: the gate of Hongkong Lane stood in the middle of JM Road, and in Kothrud the user could drive through a flyover, because it joined the road underneath. So at least: nothing solid on a drivable road, and roads that cross at different heights are never joined or in each other's way. `tests/world.test.mjs` already checks gates, stalls and solid things, but only on today's map; run such tests on every area. General rules only, no area by name. An area that fails must not be set to `"ready": true`.
- **On hold (user, 22 Dec 2026): GitHub Pages** at https://rohan-hirekerur.github.io/Pune-Underground/. Host the normal build, not the one-file version, so that it installs and updates itself. The game asks for its files from the root (`/map/…`, `/areas/…`, `/sw.js`, the manifest) and has to work under `/Pune-Underground/`. The user must set Settings, Pages, Source to GitHub Actions.

**Planned, in the user's order**
- Driving feel and handling.
- Race rules, rivals and scoring. The first version's rules are kept in `src/game/race.js`.
- Car damage and finer detail.
- A larger map, outwards from the current area. Drafts come from `npm run area` (done 22 Dec 2026, tried on Kothrud and Swargate; 60 fps in Kothrud on the phone). They share origin, height and grid with today's map. Still to do before one can drive from one area into the next: the game never unloads streets, and the files are loaded all at once. Every area adds about 6 MB to the game and to the one-file version.

**Ideas not yet agreed**
- More weather and times of day, Ganesh festival lights, a photo mode, car tuning, a radio.

**Before a public release**
- Ask a Marathi reader to check spellings, above all the road names in `MR` in `src/game/names.js`, the notices in `src/game/title.js` and the words in the menus.

## Things that are easy to get wrong

- **Axes:** x is east, z is south, y is up, in metres. A heading `h` points along (cos h, sin h) in x and z, so `rotation.y = -h`. Traffic keeps left.
- **Mirror layers:** layer 0 appears in the wet-road reflection, layer 1 only in the main view. Wet ground must stay on layer 1.
- **Street lamps are baked** into a lookup table once, before the first picture (`src/render/streetlights.js`). Every light must be known by then; `cityLights` in `tile.js` collects them.
- **The sky photo must not light the wet ground.** It contains street lamps of its own, which appear as white pools on the road. That is why the ground materials set their own `envNode`.
- **Few materials.** Each new lit material adds to the first visit's wait. Reuse the ones in `src/world/city/materials.js`.
- **`src/world/city/landmarks.js` is generated.** Edit `tools/landmarks/parts/` or `sites.json`, then run `node tools/landmarks/build.mjs`.
- **`public/areas/index.json` is generated** from `areas/*/area.json` and the built maps, by `npm run area` and `npm run map`. Start places and the names of areas are in `area.json`, not in the code.
- **The game opens in the area played last.** Tests on the phone must name one: `area=deccan` in the query.
- **What was set by hand for today's map** (edge, bridge, name boards, free spots, stalls) is in `areas/deccan/area.json`, its fields in `areas/README.md`.
- **A change to `tools/build-city.mjs` for drafts must leave today's map the same:** run `npm run map` and see that git shows no change in `public/map/`.
- **Rebuild the map** (`npm run map`) after changing `SITES`, `tools/city/brands.mjs` or `areas/deccan/area.json`. It takes about half a minute on a cool laptop and up to nine minutes on a hot one.
- **Sources for rebuilding props and signs** are in `data/models/` (about 210 MB, not in git, only on the user's laptop). Rebuild shop interiors one band at a time on a hot laptop: `node tools/build-signs.mjs rooms --bands=0-1`, then `--pack`.
- **Shapes can be checked without a phone:** `node tools/preview.mjs out.png "x,z,heading,height"` draws flat colours in two seconds, with no browser or graphics chip. It finds things that float, are buried or face the wrong way. It says nothing about light or speed.
- **See it before calling it done:** `tools/phonelook.mjs` takes pictures on the phone, `tools/phonerun.mjs` measures speed there. Ask first if the user may be playing.
- **The one-file version** opens from storage (`content://`), where module workers do not start and the address must not change. `tools/single-file.mjs` hands the files to the game; anything new that loads a file must go through `fetch`, an image `src` or `Worker`.
- **Controller buttons must be read on every frame, in every screen.** If the page stops asking, Android takes circle as "back" and leaves the game. New buttons and choices in the menus need nothing extra: `src/game/menus.js` finds them by where they are on the screen, for keys and for the controller.
- **Controllers can be tested without one:** `tools/phonelook.mjs` accepts `name:pad:cross 1500 r2=1 lx=0.4` and plugs a made-up PS5 controller into the phone. The first press only wakes it. Another graphics level reloads the page, and so does another part of the city: `baton` in `src/keep.js` carries over what the player was doing.
- **To see on the phone what a computer draws,** add `touch=0&gfx=full` or `gfx=ultra` to the address. Too slow to drive there, but right for pictures.
- **Words that shaders reserve cannot name an attribute,** and the two languages reserve different ones: `from` breaks WebGPU, `half` breaks WebGL and turns the road green. Look at `gl` in the query too after adding one.
- **Never shift the mirror image by the full normal map, and never scatter samples with noise.** Both flicker as soon as the car moves. Compare consecutive frames, not single pictures.
- **Full screen and sound start only inside a tap, a click or a button press,** and asking for full screen uses that tap up. Buttons that need the tap for something else, such as installing, carry `data-raw`.
- **Changing how many lights shine compiles every material again.** Only the chosen car's headlamps are lit, also in the garage (`dress` in `src/main.js`).
- **Tests on the phone start behind the title,** where nothing is drawn: call `G.menus.start('home')` or `G.drive()` first.
- **Compare speed at the same temperature.** A warm phone alone costs 10 fps, and it also changes its clock speed with the load, so milliseconds from two page loads say little. Use `node tools/phonebench.mjs variants.json`: it switches between variants within one page.
- **Two built versions at one address get mixed up:** the phone keeps the first one offline and shows it again. Give the test copies a `sw.js` that removes itself.
- **`src/render/still.js` materials must not hold values that change over time**, unless they are in `renderGroup`. The traffic signals are the exception and are left out.
- **Heavy jobs take turns.** Several helpers rendering at once once pushed the laptop's load to 430.
