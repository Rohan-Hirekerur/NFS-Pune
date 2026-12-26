---
name: phone-test
description: Look at the running game, or measure its speed, on the Android phone over USB. Use it before calling any change done that a player can see, hear or feel, and for questions about frame rate, flicker, heat, touch or controllers. Never judge look or speed on the laptop.
allowed-tools: Bash(npm run -s phone:state)
---

# Look and measure on the phone

The phone now: !`npm run -s phone:state`

If it is asleep, locked or not connected, say so and go on with work that does not need it. If it was touched less than a minute ago, the user may be playing: ask first. Only look at tabs of the game, and never mention others.

## Choose the smallest test that answers the question

| Question | Command |
| --- | --- |
| Does everything still work at 60 fps? | `npm run check` (tests, build, three places, a sheet of pictures in `data/check/phone.jpg`) |
| How does it look, does a button work? | `node tools/phonelook.mjs <out> "area=deccan" "<views>"` |
| Is A cheaper than B? | `node tools/phonebench.mjs variants.json` |
| Does heat slow it down? | `MINUTES=3 node tools/phonerun.mjs "area=deccan"` |
| Do the streets arrive in time at top speed, does memory grow? | `FLY=82 LAPS=2 node tools/phonerun.mjs "area=kothrud" "" vanaz` |
| The same across several parts of the city, with a route of its own | `FLY=82 WAY=way.json node tools/phonerun.mjs "area=deccan" "" goodluck` (`route` in `tests/route.mjs` makes the points) |
| The user wants to try it | `npm run phone:install` |

The tools start and stop the dev server themselves. Views, and everything else they accept, are described at the top of each file. Put code longer than a line into a file and pass `@file`. Write pictures into the scratchpad, join several with `sheet(out, files)` from `tools/sheet.mjs`, then open the sheet with Read.

## Traps

- **"Last touched 0 s ago" is always said while a controller is connected** to the phone, also when nobody plays. Then ask, or look whether the tab in front is being driven.
- **A `js:` view only says something with `return`.**
- **The game hangs before the first picture:** then the tab is not in front. Look which window is: `.tools/platform-tools/adb shell dumpsys activity activities | grep topResumedActivity`. `WebappActivity` is the installed game, `LauncherActivity` the home screen. Never load a test from `localhost`: Android takes that for the installed game. New tools use `SITE`, `tab` and `awake` from `tools/phone-usb.mjs`.
- **The installed game belongs to the user.** Ask them to close it, do not close it for them.
- **Name the area** in the query (`area=deccan`). Without it, the game opens in the area played last.
- **The game starts behind the title,** where nothing is drawn. In `js:` views call `G.menus.start('home')` or `G.drive()` first, unless the title is what you test.
- **While pictures are taken the game stands still.** Move it on with `await G.step(1, 1 / 30)`.
- **The tablet works too** when it is the one on the cable (Galaxy Tab S6, #95). It chooses Light by itself; `gfx=full` in the query says otherwise. Its numbers say nothing about the phone, and the other way round: in `npm run check` the tablet would fail at 60 fps.
- **The tablet's graphics chip slows down after a few minutes,** from 585 to 427 MHz, with the battery at 29 °C, and it does so in the middle of a run. `.tools/platform-tools/adb shell cat /sys/class/kgsl/kgsl-3d0/max_gpuclk` says how fast it may go. Measure everything once before and after each variant and compare only with that.
- **It may start to rain** 20 to 45 s after the start, for some minutes. For pictures or numbers that are compared, set `G.choices.drizzle = 'off'` first.
- **Compare speed only within one page load and at the same temperature.** A warm phone alone costs 10 fps, and it changes its clock with the load. That is what `phonebench` is for. At 40 °C and above, speed says nothing: wait.
- **Flicker shows between frames, not in one picture.** Step the game by small amounts and compare consecutive pictures. The car must really stand: `hold=1` in the query, and `handbrake: 1` instead of the brake, which goes into reverse. Measure the first variant once more at the end: when it differs from itself, nothing in between says anything.
- **Heat is not the answer to every low number.** Measure again from a cooler start before blaming it. A flight over the seams gave 57 fps twice, at 41.7 °C and from 39.9 °C: something else was slow (#46).
- **The one-file version:** `node tools/single-file.mjs`, then `python3 -m http.server 5199 --bind 127.0.0.1` inside `release/`, and `node tools/phonelook.mjs <out> "/Pune-Underground.html?area=deccan" "..."`. For a plain page the tool neither waits until the game is ready nor lists the pictures: let the first view wait, `ready:js:for(let i=0;i<150&&!window.G?.ready;i++)await new Promise(r=>setTimeout(r,300));return !!window.G?.ready`. Stop the server afterwards.
- **To see what a computer draws,** add `touch=0&gfx=full` or `gfx=ultra`. Too slow to drive on the phone, but right for pictures.
- **Two built versions at one address get mixed up:** the phone keeps the first one offline. Give test copies a `sw.js` that removes itself.
- **A controller can be plugged in by the tool:** `go:pad:cross 1500 r2=1 lx=0.4`. The first press only wakes it. When a real controller is connected to the phone, the game listens to that one: let the page see only the made-up one, `const g = navigator.getGamepads.bind(navigator); navigator.getGamepads = () => g().filter((p) => p?.index === 1)`.

## Afterwards

Say what was seen, with the temperature next to any speed. Show the user the picture if it is about the city's character: they enjoy watching it come to life.
