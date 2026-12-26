---
name: add-landmark
description: Model a real building, gate, statue or other place of Pune in code from reference photos, and put it into the map. Use it when a specific place should be recognisable, such as a theatre, temple, college, station or chowk. Not for shop boards (add-signs) or things that come as a free 3D model (add-model).
argument-hint: "[place]"
---

# A real place, modelled in code

1. **Look first.** Photos from Wikimedia Commons only, never Google Street View. `researcher` can find them with their licences: the front, a side, and what stands before it. Look at them yourself. Write down what makes a local recognise it: number of floors and bays, roof, colours, lettering, the gate, the tree. Note each photo with its licence under "Photos used only for reference" in `CREDITS.md`. The photos themselves stay out of the repository.
2. **Where it stands:** the footprint in the map data gives position, size and direction. Keep the way number as a comment beside the position, as in `tools/landmarks/parts/sites_hand.js`.
3. **Ask first whether a model is needed.** A school, park, clinic, ground or small temple is one line in `area.json`: `gate` (styles `board`, `arch`, `park`, `clinic`, `ground`), `mandir` or `shrine`, each with its own name and colours (`tools/landmarks/parts/l.js`). Otherwise **model it** in `tools/landmarks/parts/`. `npm run code -- landmarks/parts` lists what is there; start from the most similar one and use the helpers in `a.js`. Everything is written as seen from the front: u to the right, v up, w towards you. Glowing colours come from `lit`. Add the function to `KINDS` in `d.js`, and a new parts file to the list in `tools/landmarks/build.mjs`.
   - A metro station has a common body (`h.js`). Its `h` is the direction of the track and its frame is turned by 90° from that, so what the map builder works out along the track (`posts`) is drawn at -u, -w. Mixed up, its legs stand in the lane on the other side. What is special about one is a `look` in `SKIN` (`j.js`), named in `area.json`.
   - Lettering: a line in `tools/landmarks/texts.json`, then `node tools/landmarks/letters.mjs`. Marathi first, with the real name.
   - A figure is sculpted as a distance field, as in `tools/landmarks/karve.mjs`, and packed by `sculpt.mjs` there. Glasses, sticks and buttons are added in the part file. The pose decides whether people recognise it: elbows, hands, head. A face needs a grid of 3 to 4 mm, or eyes and moustache fall apart: make the head a piece of its own, as `tools/landmarks/shivaji.mjs` does. Under floodlights bronze is about 0.17, 0.08, 0.05; twice that glows like clay.
   - Spend detail on what is seen from a car at night: silhouette, lit windows, lettering, entrance.
4. **Place it:** `sites_hand.js` for today's map, `sites` in `area.json` for another area. `h` is the way the front faces.
5. **Build:** `node tools/landmarks/build.mjs`, then `npm run map`, or `npm run area -- <id>` for another area. It keeps houses and trees off the spot (`r`). The building of the map in the same place goes into `special.skip`, walls and single trees into `clear`. In a finished area that shuffles the shops: there the house goes under `models` in `late` instead (`areas/README.md`).
6. **Check the shape** from four sides, without the phone: `node tools/preview.mjs <out>.png "x,z,heading,height" "..."`, with `--map=public/areas/<id>/map` for another area. Look for parts that float, are buried or face the wrong way, and compare with the photos. Trees are not in it: look at the list `tree` in the built map for one that stands before the front.
7. **Check it at night** from the driver's height on the phone (skill `phone-test`), driving past as well as standing. A light wall needs about a quarter of the light (`glowAt`) that a dark one gets, or the glow swallows its lettering; the headlamps of the car come on top.
8. **Show the user** the picture and ask what a local would miss. Then skill `finish-change`.
