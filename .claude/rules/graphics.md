---
paths:
  - "src/render/**"
  - "src/world/*.js"
  - "src/world/city/{materials,walls,ground,emitters,trees,world,worker,tile}.js"
  - "src/vehicle/{car,cabin,driver,dials}.js"
  - "tools/build-cabin.mjs"
  - "tools/cabin/**"
  - "src/vehicle/car*.js"
  - "src/quality.js"
  - "src/main.js"
---

# Drawing: easy to get wrong

What was tried and measured before is in `docs/history.md`. Read it before changing reflections or graphics speed.

- **Do not set `storeMultisampledColorBuffer: false` on the mirror.** three.js clears it when no wet ground is in view, and the graphics chip refuses that. It saved nothing either (25 Dec 2026).
- **Mirror layers:** layer 0 appears in the wet-road reflection, layer 1 only in the main view. Wet ground must stay on layer 1.
- **Street lamps are baked** square by square into a table (`bakeSquares` in `src/world/city/grid.js`), which the ground looks up (`src/render/streetlights.js`). `cityLights` in `src/world/city/tile.js` collects them all when the map is opened. A square can have 128 lamps; a test counts them. The table holds numbers of 16 bits, so places in it count from the middle of the square.
- **Soft light is worked out ahead** (`tools/area/light.mjs`, drawn by `src/render/light.js`, brought by `src/world/city/lit.js`): what shops, boards, neon, the sky and lit walls give, and how much of each lamp arrives. After a change of the map, houses, lamps, trees or of the baker run `npm run light`. It works out only the squares that are different, and a test says when it is needed. When the same street gets another light on purpose, count `MADE` up, and a test says which numbers go into `LAST`.
- **A square has two lists of lamps,** all of them and `few`, those that are still needed beside the soft light. The first number of a patch says which list it is (`BAKED` in `src/world/city/grid.js`), so lamps and soft light always change in the same picture.
- **What a lamp is like comes from `src/world/city/mood.js`:** colour, brightness, whether it is out. The drawn lamp and its light on the ground both ask there, so change it there and nowhere else. It goes by the size of the street, its English name and the position, never by a number, because a street can run through two parts of the city.
- **Lamps and kerbs are kept for a window of 1,408 m around the car, not for the map.** It wraps round, so whatever is wanted there must be put in again when the car comes near (`_claim` in `src/world/city/world.js`). The garage has its own lamps in it while it is open.
- **Squares of the city come and go** (`src/world/city/world.js`). Whatever a square brings with it, such as meshes, props, walls, trees or lights, is put up under the key of the square and taken away in `drop`. `tests/stream.test.mjs` finds what stays behind.
- **three.js never looks again at a mesh marked `static`,** so new corners or indices in one do not show. Whoever changes the geometry of a square clears the mark on that mesh first (`_cut` in `src/world/city/world.js`).
- **The light of a lamp is in five places:** both lists of lamps (`_shine`), the cone in the haze, the glowing head, and the list `glow`, which the wet road and the car mirror. `take` in `src/world/city/world.js` puts all of them out when a lamp falls and `mend` lights them again; `tests/give.test.mjs` compares every number before and after.
- **The worker has a map of its own.** It reads the file itself (`open` in `src/world/city/worker.js`), so whatever the page adds to its copy never reaches `buildTile`. Hand it over in `Builder.open`. The road boards of the whole city were once lost that way.
- **Every part of the city has a sheet of boards** (`Sheet` in `src/world/city/materials.js`), three at most at the same time. Another picture is hung up in it by changing `node.value`. The empty one must have the same filters as a real one, or three.js compiles the shaders again. Two parts with the same picture share it.
- **A large picture may only arrive in strips while the player drives** (`strips` in `src/render/pack.js`). In one go a sheet holds the game up for 1.25 s, and even cutting it on the page costs 0.2 s, so a worker does that (`src/render/cutter.js`).
- **three.js frees a mesh only when the mesh itself gets a `dispose` event,** not just its geometry. And it throws a shader away with the last thing that uses it, so the tiny pieces from `probe` are never disposed of, or the game would stop to compile in the middle of a drive.
- **What the car mirrors is worked out from data, never rendered** (`src/render/surround.js`): lit boards and shopfronts (`panes.js`), lamps and neon (`emitters.js`), drawn by arithmetic into one small map of all directions. The colours of the boards come from `src/world/city/hues.js`: after painting a sheet run `node tools/build-hues.mjs`, or `tests/surround.test.mjs` fails.
- **The road on a flyover brings its own distance to the kerb,** in `pk.w` (`road` in `src/world/city/tile.js`), because the table of kerbs knows only the street below. It uses the same material as every road. Paint on the street must keep `pk.w` below 40: it says which road shows through the paint. Its lamps are baked in like the others, so they also light the street under the deck a little.
- **The sky photo must not light the wet ground.** It contains street lamps of its own, which appear as white pools on the road. That is why the ground materials set their own `envNode`.
- **What a road or footpath is made of** follows from the name and the size of the street (`src/world/city/paving.js`), so it stays the same over every corner and seam. All surfaces are layers of one picture (`tools/build-ground.mjs`). Lines on the road, such as joints and cracks, fade out before 42 m, or they flicker.
- **What a wall is made of is in two tables** (`KINDS` and `MIX` in `src/world/city/walls.js`), chosen by the number and the style of the house in `info`. The shader and `wallsOf` count alike, a test checks it. Compound walls, parapets and gate pillars go into the same mesh `wall`, so they need an `info` too. A new surface is a photograph in `tools/walls-texture.mjs`.
- **Few materials.** Each new lit material adds to the first visit's wait. Reuse the ones in `src/world/city/materials.js`.
- **Changing how many lights shine compiles every material again.** Only the chosen car's headlamps are lit, also in the garage (`dress` in `src/main.js`). Full beam is the same lights, stronger, wider and aimed higher (`shine`).
- **Words that shaders reserve cannot name an attribute,** and the two languages reserve different ones: `from` breaks WebGPU, `half` breaks WebGL and turns the road green. Look at `gl` in the query too after adding one.
- **Never shift the mirror image by the full normal map, and never scatter samples with noise.** Both flicker as soon as the car moves. Compare consecutive frames, not single pictures.
- **`src/render/still.js` materials must not hold values that change over time**, unless they are in `renderGroup`. The traffic signals are the exception and are left out.
- **Budget that holds 60 fps on the phone:** about 1.0 million triangles and 300 draws. On 24 December 2026 it also held with 1.3 million and 330 draws at 39 °C, but there is less to spare when the phone is hot.
- **What a part of a car looks like depends on the name of its material** (`LOOK` in `src/vehicle/car.js`): a new model gets those names when it is built (`tools/build-maval.mjs`, `tools/build-retro.mjs`). Colour and brightness of its headlamps stand in `cars.js` (`lamp`).
- **A free car model may be posed,** with wheels steered or rolled. `straighten` in `src/vehicle/car.js` undoes it, and `tests/wheels.test.mjs` checks the wheels of every car.
- **The inside of a car is a model of its own** (#29): `node tools/build-cabin.mjs [maval|retro]` makes `public/car/<id>_cabin.bin` from `tools/cabin/<car>.mjs`, with the shade of every corner worked out ahead. Look at a shape with `--quick`, build without it before committing. Its frame is that of the car: x ahead, y up, z right.
- **The cabin has its own material and its own place in the depth** (`src/vehicle/cabin.js`): the first 3 %, before the whole city, so it always hides what is behind it. Positions go through one matrix that the processor multiplies with all digits, or the dashboard shakes far from the middle of the map. It has no lights and no fog: what shines comes from the list in `surround.js`, so a new kind of light has to stand there to be seen inside.
- **From the driver's seat parts of the car itself are put away** (`aside` in `src/vehicle/car.js`): the dark windows, the old seats, black panes behind the windscreen, and what lies in the boxes `hide` of the cabin. A new car model needs a look from the seat, on the phone, because models hide such panes well. `calm` takes the haze of the street off everything dark, or a black bonnet looks beige, because it is seen very flat from there.
- **No root or power of a colour that comes from the corners without `max(0)`.** At the edge of a triangle it can be a hair below 0, the result is no number, and the bloom turns the whole picture black, in some views only (25 Dec 2026).
- **Hands, needles and lamps are worked out without drawing** (`src/vehicle/driver.js`), so `tests/cabin.test.mjs` can check them. A new thing to press is a bone and a target in `tools/cabin/grip.mjs`. A hand is under way for 0.13 to 0.28 s; shorter is not seen, longer comes after the sound.
