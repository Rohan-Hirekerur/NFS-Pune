---
name: new-area
description: Add a new part of Pune to the game, or go on refining a draft such as Kothrud. Use it when the user names a neighbourhood to add or open, or asks what is left in an area. Covers the draft, the key places agreed with the user, the to-do list, and opening it.
argument-hint: "[name of the area]"
allowed-tools: Bash(npm run -s area)
---

# A new part of the city

Areas now: !`npm run -s area`

`areas/README.md` has the whole procedure and every setting. Read it first. What it leaves to judgement:

1. **Draft** with `npm run area -- "Name"`. Look at the pictures in `data/areas/<id>/` before anything else.
2. **Key places come before building.** The first item of `areas/<id>/todo.md` lists what Wikidata knows. Let `researcher` find what it does not: food and tea, shops, theatres, temples, festivals, old stories, local jokes. Give it the edges of the area in degrees. Then show the user a short table: place, why people know it, and what it becomes in the game (its real name if it is public, an invented twin if it is a business). Ask what only a local knows. Wait for their answer on this point, and build the uncontested streets meanwhile.
3. **Work through `todo.md`,** the most important first. Read the list, not the map data. Each kind of work has its own skill: `add-landmark`, `add-signs`, `add-model`.
   When the streets are right, choose the shops of the main street by hand (`shops.json`, skill `add-signs`). The script leaves many repeats, on purpose.
4. **Show pictures on the way,** above all of signs and places.
5. **Sanity tests, then a drive** on the phone at 60 fps: `npm run check -- --area=<id>`.
6. **Open it** with `"ready": true` and `npm run area`, then skill `finish-change`.

If the same correction is needed in a second area, only then teach it to the script. No area is named in the tools.
