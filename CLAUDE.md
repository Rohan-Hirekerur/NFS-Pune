# Pune Underground: project brief

Read this first in every session, and keep it current: when a milestone lands, a plan changes or the user states a preference, update this file in the same commit. `README.md` explains how to run and test the game, `docs/history.md` what was built and measured. This file explains what we are making and how the user wants it made.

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

## Where the work stands

**Playable now:** the open world of Deccan and Shivajinagar on phone, tablet and computer, a first draft of Kothrud under clouds, two cars, a garage, and offline play. What was built when, with the measurements behind it: `docs/history.md`. Read it before changing reflections, graphics speed or the menus.

**Next, in this order** (agreed 22 Dec 2026)
1. Driving feel and handling (suggested, not yet confirmed), or real reflections on the car, then better wheels and lamps on both cars.
2. Refine Kothrud together from `areas/kothrud/todo.md`, then set `"ready": true`. First come the **sanity tests that every new area must pass before it is opened** (user, 23 Dec 2026). They are for cases like these two: the gate of Hongkong Lane stood in the middle of JM Road, and in Kothrud the user could drive through a flyover, because it joined the road underneath. So at least: nothing solid on a drivable road, and roads that cross at different heights are never joined or in each other's way. `tests/world.test.mjs` already checks gates, stalls and solid things, but only on today's map; run such tests on every area. General rules only, no area by name.

**Planned, in the user's order:** race rules, rivals and scoring (the first version's rules are kept in `src/game/race.js`); car damage and finer detail; a larger map, outwards from the current area. Before one can drive from one area into the next, the game has to unload streets, and must not load all files at once. Every area adds about 6 MB.

**Later:** baked soft shadows and shop light on footpaths, then light drizzle, and headlight shadows last (the most expensive); bridges you can drive over (Sambhaji Bridge, Bhide Bridge and Balgandharva Bridge are in the map data but outside the driving area); the curved Art Deco corner building Shivdarshan at FC Road and JM Road (photos on Wikimedia Commons).

**On hold (user, 22 Dec 2026): GitHub Pages** at https://rohan-hirekerur.github.io/Pune-Underground/. Host the normal build, not the one-file version, so that it installs and updates itself. The game asks for its files from the root (`/map/…`, `/areas/…`, `/art/…`, `/sw.js`, the manifest) and has to work under `/Pune-Underground/`. The user must set Settings, Pages, Source to GitHub Actions.

**Before a public release:** ask a Marathi reader to check spellings, above all the road names in `MR` in `src/game/names.js`, the notices in `src/game/title.js` and the words in the menus.

**Ideas not yet agreed:** more weather and times of day, Ganesh festival lights, a photo mode, car tuning, a radio.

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
