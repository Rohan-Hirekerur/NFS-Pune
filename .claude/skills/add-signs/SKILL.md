---
name: add-signs
description: Write and paint shop boards, parody brands, house notices, Puneri patya, road boards or hoardings, in Marathi first. Use it when the city needs new names, jokes or signs, or when the user sends lines of their own.
---

# Signs, shops and jokes

What is written on the city is what the user enjoys most, so they take part in this one.

1. **Write more than needed,** in the form the lists in `tools/city/brands.mjs` have: `HEROES` for twins of known shops (found by the name on the map), `SIGNS`/`GENERIC` for ordinary ones, `HOUSES` and `PATYA` for name plates and notices, `ROADS` for road boards. A shop board also needs a drawing of its own in `tools/build-signs.mjs`, in the same order as `SIGNS`: start from one of the same style.
   - Marathi first, English second. Dry, short, a little rude, as on a door in the peths. No politics, religion, caste or real people.
   - A private business becomes an invented one of the same kind in the same spot. Its name, colours and emblem must not be a copy. Public places and streets keep their real name.
   - Check every Marathi line twice: spelling, vowel signs, and numerals in Devanagari.
2. **Let the user choose** from a short list, each line with its meaning in English, and leave room for lines of their own. Small fillers do not need asking.
3. **Paint and look:** `node tools/build-signs.mjs signs --only=3,14 --png=<folder>` paints single ones to look at; `signs`, `boards`, `roads` or `rooms` without `--only` packs the sheets. Look for broken conjuncts, wrong digits and text that runs over the edge. Show the user the sheet.
4. **Into the city:** `npm run map`, which gives each shop its board.
5. **On the phone** (skill `phone-test`): readable from a moving car, and in its colours on the wet road.
6. Skill `finish-change`.
