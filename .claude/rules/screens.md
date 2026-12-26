---
paths:
  - "src/game/{menus,lines,settings,setup,atlas,labels,update,prompt,bay,title,hud,pad,trigger,input,keys,touch,signals,horn,dom,choices,audio,music,roar,squeal,voices}.js"
  - "tools/sound/*.mjs"
  - "src/style.css"
  - "src/{keep,offline,screen,main,start}.js"
  - "vite.config.js"
  - "public/sw.js"
  - "tools/single-file.mjs"
  - "index.html"
---

# Menus, controls, sound and offline play: easy to get wrong

- **Controller buttons must be read on every frame, in every screen.** If the page stops asking, Android takes circle as "back" and leaves the game. New buttons and choices in the menus need nothing extra: `src/game/menus.js` finds them by where they are on the screen, for keys and for the controller.
- **The first press after the idle shots does nothing** (`src/game/idle.js`, #71). It listens for keys and fingers before everybody else, so it is made before the menus and the controls; a controller goes through `readPad` in `src/main.js`. A new way to give input has to call `idle.touch()`.
- **In the cockpit the street sounds duller** (`inside` in `src/game/audio.js`, a filter behind `out`). The music has a way of its own and stays clear, because it plays in the car. A new sound of the street goes to `out` or `mine`, never straight to the loudspeaker.
- **After leaving, nothing may make a sound** until the player comes back: every way to wake the sound goes through `wake` in `src/game/audio.js`.
- **Settings and Handling are lines, one below the other** (user, 24 Dec 2026): up and down choose the line, left and right change the value (`src/game/lines.js`). A new setting is one `row(...)` with `data-line`, and its buttons get `tabindex="-1"`: a line only presses them, so finger, mouse, keys and controller do the same. `tools/drive.mjs` goes through every line in the check.
- **Full screen and sound start only inside a tap, a click or a button press,** and asking for full screen uses that tap up. Buttons that need the tap for something else, such as installing, carry `data-raw`.
- **Another graphics level reloads the page:** `baton` in `src/keep.js` carries over what the player was doing. Another part of the city does not (`travel` in `src/main.js`), so nothing on a screen may remember the first one: `arrive` tells every screen where the car is now, after a jump and when the car drives across.
- **Both maps draw every part that is open** (`parts` in `src/game/streetmap.js`). A street belongs to one part only, and a barricade counts only while nothing is open behind it.
- **Whatever is written on the city map asks for room first** (`Room` in `src/game/labels.js`, used by `letter` in `src/game/atlas.js`), or names cover each other again. What is most important asks first. The signs of the parts are placed on the screen instead (`signs`), because from far away they keep to its edge. Look at a map on the phone as well: a whole part fits a computer at a zoom that has names, and a phone only at one that has not.
- **The game opens in the area played last.**
- **The one-file version** opens from storage (`content://`), where module workers do not start and the address must not change. `tools/single-file.mjs` hands the files to the game; anything new that loads a file must go through `fetch`, an image `src` or `Worker`.
- **Whether there is a newer version is asked from the main menu only** (`src/game/update.js`), never while driving, in a pause or on the title, and never by a copy without a release number. Release notes come from outside: show them as text, never as HTML.
- **Whatever the start waits for goes through `startWatch.wait(name, promise)`** (`src/start.js`), or the loading screen cannot say what hangs. It shows its message after 60 or 120 s in which nothing at all got done, never after a certain time. The function is written into `index.html` as text, so it may use nothing from outside itself. A worker needs `onerror` and `onmessageerror` before the first wait, because an error that nobody heard does not come again.
- **A rule for a screen names `.screen` too** (`.screen.garage`). The tiles of the main menu carry the same names, and a rule for `.garage` alone once made one see-through. A test looks for it.
- **All loops of an engine run at once, always at the speed of the crankshaft,** heard or not. Only so do neighbours stay in step; starting one when it is needed would bring back the beating. New voices: `tools/sound/cast.mjs`, never `src/game/voices.js`.
- **No hiss while pulling in a gear** (the user's wish). Allowed are nitrous and a turbo, which lets go of its air for half a second when the foot comes off and at every change up ("Turbo changes can be added", 23 Dec 2026).
- **Horns are recordings, never computed** (the user about the computed ones, 24 Dec 2026: "a bit weird"). Another horn or another loudness: `HORNS` in `tools/sound/cast.mjs`, then the whole `node tools/sound/build.mjs`, because only that writes `voices.js`. The horns of the player's cars go by the id of the car.
- **Crashes are recordings too,** chosen by what a thing is made of (`of` in `src/world/give.js`): `CRASH` in `tools/sound/cast.mjs`, played by `src/game/clatter.js`, where a heavier thing sounds lower. A new material needs an entry in both, in `MADE` and in `FLIES` (`src/render/effects.js`); a test names a missing sound. Only the thump underneath is computed. `node tools/sound/listen.mjs <folder> crash` records all of them.
- **Nothing on the spot may hold one high note,** or it sounds like a scream to the user: neither a tyre recording with one strong tone above 1 kHz, nor the engine at the limiter. That is why it bounces. To let the user compare sounds on a page, give every changed file a new name, or the browser mixes old and new.
- **Measure a sound with `node tools/sound/listen.mjs <folder>`:** the real game code, no phone needed, a few seconds. How it sounds is for the user to judge.
- **Music does not pass through the compressor of the engine,** which would make it pump. A page that nobody sees is silent.
- **The triggers of a PS5 controller must never stay stiff.** `src/game/trigger.js` lets go in menus, on pause, in the garage, and when the page is hidden, closed or loses the controller. Whoever adds a screen or another way to stop driving keeps that true.
- **A message to the triggers may cut a running shake short,** so `again` in `pad.js` plays the rest of it. Send only the two trigger bits, and only when something changed.
- **D-pad left and right change the song and never steer** (user, 23 Dec 2026). On the touch screen two small buttons beside the round map do it; the top in the middle belongs to the street's name board (#66). Like the gears, they work as the finger lands: a tap beside a resting thumb is not a click.
- **D-pad down is the horn, up the headlamps** (user, 24 Dec 2026): a short press flashes, a long one switches full beam on or off. So "Back on the road" is L3, held for 0.7 s, because that stick is also pressed by accident, and Handling is the touchpad. On the touch screen the two small buttons below the round map do it, and work for as long as the finger stays.
- **L1 and R1 are the gears and nothing else** (user, 23 Dec 2026), □ is the handbrake and ○ drifts. The touch screen has one button for both and sends both.
