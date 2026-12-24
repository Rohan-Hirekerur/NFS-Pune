---
name: add-signs
description: Write and paint shop boards, parody brands, house notices, Puneri patya, road boards or hoardings, in Marathi first. Use it when the city needs new names, jokes or signs, or when the user sends lines of their own.
---

# Signs, shops and jokes

What is written on the city is what the user enjoys most, so they take part in this one.

1. **Write more than needed.** New shop boards go into `tools/city/street.mjs`, one line each: texts, colours, material (`on`), layout (`lay`), emblem, typefaces. No drawing is needed; a famous one can have its own (`draw`). `of` is the real name on the map whose twin it is. New emblems go to the end of the same file. The older lists in `tools/city/brands.mjs` are what the script deals out to drafts, each with a drawing in `tools/build-signs.mjs`; there are also `HOUSES` and `PATYA` for name plates and notices and `ROADS` for road boards.
   - Marathi first, English second. Dry, short, a little rude, as on a door in the peths. No politics, religion, caste or real people.
   - A private business becomes an invented one of the same kind in the same spot. A famous one keeps its colours and nearly its name (Gitale, FoodLuck), so that people know it at once; the emblem is our own. Find out what the real board looks like before painting: memory was wrong for Goodluck, Vaishali and Roopali. No jokes about hygiene or quality at a real place. Public places and streets keep their real name.
   - Check every Marathi line twice: spelling, vowel signs, and numerals in Devanagari.
2. **Let the user choose** from a short list, each line with its meaning in English, and leave room for lines of their own. Small fillers do not need asking.
3. **Paint and look:** `node tools/build-signs.mjs signs --only=3,14 --png=<folder>` paints single ones to look at; `signs`, `boards`, `roads` or `rooms` without `--only` packs the sheets. Then `node tools/build-hues.mjs`, so that the car mirrors the new colours. Look for broken conjuncts, wrong digits and text that runs over the edge. Show the user the sheet.
   The general sheet has 210 places and all are taken, and 8192 pixels is as high as graphics chips are sure to take, so `SIGN_ROWS` cannot grow. A board for one area goes into `areas/<id>/boards.mjs` and takes a place on that area's own sheet (`areas/README.md`, "Shops chosen by hand"). A board for the whole city must replace one on the general sheet; areas with their own sheet are then painted again.
4. **Into the city:** `npm run map`, which gives each shop its board and lists every shopfront in `data/areas/<id>/shopfronts.json` (x, z, street, board, real name). For a main street choose them by hand from that list, into `areas/<id>/shops.json`: classes and copy shops near a college, showrooms and sarees on JM Road, and the same board never twice within sight. `tests/shops.test.mjs` checks it in a second.
5. **On the phone** (skill `phone-test`): readable from a moving car, the Marathi name before the English one. Pure white burns out at night, above all in thin letters: the painter dims light letters by itself (`lamp` in `tools/build-signs.mjs`), so give new kinds of letters the same, and a dark edge where light lies behind them. Outlined (`flex` with a dark `edge`) and `metal` read best.
6. Skill `finish-change`.
