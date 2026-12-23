---
paths:
  - "src/render/**"
  - "src/world/*.js"
  - "src/world/city/{materials,emitters,trees,world,worker,tile}.js"
  - "src/vehicle/car*.js"
  - "src/quality.js"
  - "src/main.js"
---

# Drawing: easy to get wrong

What was tried and measured before is in `docs/history.md`. Read it before changing reflections or graphics speed.

- **Mirror layers:** layer 0 appears in the wet-road reflection, layer 1 only in the main view. Wet ground must stay on layer 1.
- **Street lamps are baked** into a lookup table once, before the first picture (`src/render/streetlights.js`). Every light must be known by then; `cityLights` in `src/world/city/tile.js` collects them.
- **The sky photo must not light the wet ground.** It contains street lamps of its own, which appear as white pools on the road. That is why the ground materials set their own `envNode`.
- **Few materials.** Each new lit material adds to the first visit's wait. Reuse the ones in `src/world/city/materials.js`.
- **Changing how many lights shine compiles every material again.** Only the chosen car's headlamps are lit, also in the garage (`dress` in `src/main.js`).
- **Words that shaders reserve cannot name an attribute,** and the two languages reserve different ones: `from` breaks WebGPU, `half` breaks WebGL and turns the road green. Look at `gl` in the query too after adding one.
- **Never shift the mirror image by the full normal map, and never scatter samples with noise.** Both flicker as soon as the car moves. Compare consecutive frames, not single pictures.
- **`src/render/still.js` materials must not hold values that change over time**, unless they are in `renderGroup`. The traffic signals are the exception and are left out.
- **Budget that holds 60 fps on the phone:** about 1.0 million triangles and 300 draws.
- **A free car model may be posed,** with wheels steered or rolled. `straighten` in `src/vehicle/car.js` undoes it, and `tests/wheels.test.mjs` checks the wheels of every car.
