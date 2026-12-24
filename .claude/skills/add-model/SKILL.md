---
name: add-model
description: Bring a freely licensed 3D model into the game as a vehicle, person, animal or piece of street furniture. Use it when something should come from a ready-made model (Objaverse, Sketchfab, Poly Haven) instead of being generated, or when an existing one is replaced.
argument-hint: "[thing]"
---

# A free 3D model as a prop

1. **Find two to four candidates,** or let `researcher` do it. Licence CC0 or CC BY only, checked on the model's own page. Not NC, ND or "editorial". Models that are copied from a game or show a maker's name need those parts removed, or another model. The label on Sketchfab can be wrong: read the names of the parts in the file first. `chassis_vlo`, `door_lf_ok`, `_dummy` or `ug_` mean that it comes out of a game mod: take another one. Things with character (a cart, a rickshaw, a car) are the user's choice: show them pictures. The rest is yours.
2. **Source and kind** in `specs()` of `tools/build-models.mjs`: one line in `SOURCES`, one entry in `KINDS`. Start from the entry most like it; it says how to clean, repaint, scale and simplify. No logos, no real number plates.
3. **Build only this one:** `node tools/build-models.mjs <name>`. If it stops after its time limit, run it again to continue. Sources stay in `data/models/`, not in git.
4. **Credits, in the same commit:** the table in `CREDITS.md` and `CREDITS` in `src/game/credits.js`, with author, licence and what was changed. The licences require it.
5. **Place it:** by rule in `tools/build-city.mjs` if it belongs everywhere, by hand with `props` in `area.json` if it belongs in one spot. Then `npm run map`.
6. **On the phone** (skill `phone-test`): from close by, from a passing car, and at the distance where the simpler shape takes over. Look at triangles and draws in `npm run check` against the last run.
7. **Show the user** a picture from all sides. Then skill `finish-change`.
