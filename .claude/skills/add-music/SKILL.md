---
name: add-music
description: Add or replace a song or sound track in the game - brief, lyrics, licence, generated or recorded takes, fitting the chosen one. Use it when the user brings an audio file, wants another track, or comments on the music.
---

# Music

**Claude does not hear.** It measures loudness, tempo and spectrum, and the user judges. Never call a take good.

1. **The brief** is in `docs/music.md`: where the track plays, feeling, tempo, instruments, what it must not be. Write one for a new track, and agree on it and on the words with the user. Lyrics in Marathi, Hindi, English or a mix, with a translation. No two songs for driving alike: another beat, another voice, another idea.
2. **Where it comes from,** in this order: a take the user made or recorded; a free recording under CC0 or CC BY; our own instruments in `tools/music/`. Generated songs only from a service whose free songs may be used in a public game. `docs/music.md` lists what was checked and with what result; check the terms again if they are old.
   The user makes the takes with Gemini, which has one field. So write **one message that can be pasted whole**: what it is and how long, style with tempo and key, instruments, voice, an outline with times and bars, what to avoid, then the words with directions in square brackets and the crowd in round ones. Sections 3 to 5 of `docs/music.md` are the examples. With it go a few short sentences to send when a take is nearly right.
3. **Several takes, equal loudness, one page.** Put them on a private page where the user can play them side by side, with neutral letters instead of opinions. Let them choose. When the user brings one take and says that it goes in, it is chosen: measure it, say what it followed of the plan and what not, and go on.
4. **Fit the chosen one:** `node tools/music/fit.mjs <recording> <name> --loop=<bars>x<tempo>` cuts the loop, sets the loudness, packs it into `public/music/` and prints the line for `TRACKS` in `src/game/music.js`. Without `--loop`, it takes the whole song, which is right for driving: a new song goes to the front of `drive`, and they take turns. At most 3.5 MB, at 160 kbit/s like the others. Our own tracks: `node tools/music/build.mjs`.
5. **Credits:** `CREDITS.md` and `src/game/credits.js`, also for our own.
6. **In the game,** on the phone: `npm test` checks loop and size. Let the user judge the level against the engine while driving; `gain` in `TRACKS` moves it. `intro` there is an opening that is heard only once.
7. Skill `finish-change`.

## Traps

- **Look at a picture of the frequencies before naming an instrument.** By loudness alone, a bell passed for a tasha.
- **Do not cut a recording into beats.** A tasha is one long roll and sounds chopped. Stretch a whole passage gently to the tempo.
- **Drums that belong together come from the same passage.** A pattern of our own under a recorded tasha was heard at once as out of step.
- **Gemini keeps tempo, sections and times, but not everything.** In a song written with three keys, a breakdown without drums and a bar of silence before each drop, it gave one key, a full beat and a short stop. Do not build a song on them.
- **A long message loses instructions** (user, 25 Dec 2026: "instructions are often left out"). Where a tool can change a finished song, give it a short style and the words first, then one change at a time. `docs/music.md` lists the tools.
- **Long notes are written as repeated letters** (कहाणीईईईई, हाआआआ), on a line of their own, with one sentence that says that this is one unbroken note. Google Flow Music sang them. To measure them, look at a picture of the frequencies: a voice climbs and falls, so a search for steady notes finds nothing.
- **A generator may build the music anew** instead of singing over ours. Then the tempo cannot be relied on: fit it without `--loop`.
