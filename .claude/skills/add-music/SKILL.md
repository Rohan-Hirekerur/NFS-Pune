---
name: add-music
description: Add or replace a song or sound track in the game - brief, lyrics, licence, generated or recorded takes, fitting the chosen one. Use it when the user brings an audio file, wants another track, or comments on the music.
---

# Music

**Claude does not hear.** It measures loudness, tempo and spectrum, and the user judges. Never call a take good.

1. **The brief** is in `docs/music.md`: where the track plays, feeling, tempo, instruments, what it must not be. Write one for a new track, and agree on it and on the words with the user. Marathi lyrics with a translation.
2. **Where it comes from,** in this order: a take the user made or recorded; a free recording under CC0 or CC BY; our own instruments in `tools/music/`. Generated songs only from a service whose free songs may be used in a public game. `docs/music.md` lists what was checked and with what result; check the terms again if they are old.
3. **Several takes, equal loudness, one page.** Put them on a private page where the user can play them side by side, with neutral letters instead of opinions. Let them choose.
4. **Fit the chosen one:** `node tools/music/fit.mjs <recording> <name> --loop=<bars>x<tempo>` cuts the loop, sets the loudness, packs it into `public/music/` and prints the line for `TRACKS` in `src/game/music.js`. Without `--loop`, the whole song repeats. Our own tracks: `node tools/music/build.mjs`.
5. **Credits:** `CREDITS.md` and `src/game/credits.js`, also for our own.
6. **In the game,** on the phone: `npm test` checks loop and size. Let the user judge the level against the engine while driving; `gain` in `TRACKS` moves it. `intro` there is an opening that is heard only once.
7. Skill `finish-change`.

## Traps

- **Look at a picture of the frequencies before naming an instrument.** By loudness alone, a bell passed for a tasha.
- **Do not cut a recording into beats.** A tasha is one long roll and sounds chopped. Stretch a whole passage gently to the tempo.
- **Drums that belong together come from the same passage.** A pattern of our own under a recorded tasha was heard at once as out of step.
- **A generator may build the music anew** instead of singing over ours. Then the tempo cannot be relied on: fit it without `--loop`.
