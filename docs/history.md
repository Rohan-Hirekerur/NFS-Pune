# What has been built, and what was learned

Finished work, oldest first, with the measurements behind it. What is still to do is on [the board](https://github.com/users/Rohan-Hirekerur/projects/1). Add to this file when something lands that a later change should know about.

## Milestones

1. JM Road slice: 600 m, sprint and drift events (22 Dec 2026).
2. Phone version: touch controls, Full graphics at 60 fps on the S26 (22 Dec 2026).
3. Open world (checkpoint on the phone 22 Dec 2026; the user: "This is the perfect direction"): JM Road, FC Road, Deccan, Shivajinagar, Apte Road, Ghole Road and the lanes between, about 18 km of road. Real terrain, nine signal junctions, traffic, four petrol pumps, about 20 landmarks, about 850 shops with lit interiors, about 700 people, Marathi road boards, a second car (Dakkhan 88), a start menu with nine places, a city map, and offline play on the phone.

## After the checkpoint of 22 December 2026

- Less traffic: half by default, and Quiet / Evening / Rush hour in the menu.
- Gearbox: follows the accelerator, changes up early when driven gently, kicks down when floored.
- Deccan flyover: Abasaheb Garware Bridge, about 2.5 m of extra rise (`rises` in `areas/deccan/area.json`), with a parapet and the real plaque text. The rest of the terrain is real but gentle, so the area reads as flat.
- Women's shopping stalls: Hongkong Lane (real, in the map data) and clusters on FC Road (placed by rule). Model `theka` in `tools/landmarks/parts/f.js`.
- Real names on 14 public places (`public` in `areas/deccan/area.json`).
- Look around: drag above the pedals, drag with the mouse, or the right stick.
- Seen on the phone, installed there, and in the one-file version (22 Dec 2026). Waiting for the user's review.
- PS5 controller, and any other standard one (22 Dec 2026): driving, menus, map, credits, vibration, and a pause when it disconnects. `src/game/pad.js`. Tested on the phone with a made-up controller; waiting for the user to try the real one over Bluetooth.
- No hiss while accelerating (user's request); only nitrous hisses.
- Rain drops on the paint and glass of the player's car: `rained` in `src/vehicle/car.js`. No measurable cost.
- **No flicker on the car** (22 Dec 2026, user's report). Same cause as on the road: detail finer than a pixel (a drop, the crease of a panel) threw a bright lamp from pixel to pixel, and the glow made a large blot of every spark. Now each reflection is as wide and as dim as it is on average within its pixel (`spread`, `duller`), and a drop is a lens only from close by; from farther away it has a fixed bright and dark side. Flicker of the body at 75 km/h, against a finely sampled picture of the same moment: 434 before, 55 now at Goodluck Chowk, 210 and 48 on JM Road, per thousand pixels.
  - Small lamps, windows and signs in the distance flicker for another reason: their edges are finer than the four samples in a pixel. Capping their brightness did not help. Left as it is, as the user asked.
- **Clouds over the rest of Pune** (22 Dec 2026, asked for by the user): the city map shows every area in its true place, thick clouds where nothing is built, thin clouds over a first draft, and the clouds open when an area is built or finished. Driving in a draft is a little darker, with a road-works board at the top (काम चालू आहे, गैरसोयीबद्दल क्षमस्व). Drafts are now part of the published game. Going to another area reloads the page, because streets are never unloaded.
- Road reflections a little weaker (22 Dec 2026, user's request): `shine` in `src/world/city/materials.js`, picked on the phone from four strengths. Weaker than this and the neon goes.
- **Heat and compressed textures** (22 Dec 2026). The picture is the same; per frame the phone does less. Measured on fixed pictures with `tools/phonebench.mjs`:
  - Processor time to prepare a picture: 5.3 to 4.0 ms. three.js prepared everything afresh on every frame; `src/render/still.js` stops that for what never changes.
  - Graphics time for the main picture: about 8.5 to 7 ms. The sky is painted last (`src/render/sky.js`), the four-sample picture is no longer written to memory (`pipeline.js`), and leaves are lit only where they are seen (`trees.js`).
  - Pictures are packed on the device while loading (`src/render/pack.js`, ASTC on the phone, BC7 on computers): 168 MB less graphics memory, a quarter of a second more loading, no larger download. It does not make the game faster, but it leaves room for a larger map.
  - Above about 41 °C the phone cuts its graphics clock so far that this alone is not enough. Then `src/render/steady.js` draws fewer pixels, now in small steps (100, 92, 85, 78, 70, 62 % along each side; before 85, 70, 58), and gives them back when the car stands or a menu is open and the phone has kept up for a while. Before, they stayed lost until the game was reloaded.
  - Tried without gain: sorting by material, nearest squares first, plainer shaders for walls, shops and signs. The trees are still the dearest part (about 1.3 ms), then the road.
- **After trying it on a gaming laptop** (22 Dec 2026, user's report):
  - Blurry at the highest setting: computers drew 75 % of the window and ignored the screen's scaling. Now Full draws every pixel of the screen, and **Ultra** (computers only) up to twice as many along each side.
  - Dots under the lamps when accelerating: computers blended earlier frames, which fell apart at speed. That path is gone. Phones and computers now draw in the same way, so a look at the phone counts for both. The speed blur has more samples and no longer shows dots around bright lamps.
  - Reflections flickered: the fine grain of the asphalt shifted the mirror image pixel by pixel. Now long soft streaks (`mirrored` in `src/world/city/materials.js`), and smoothed edges in the mirror for 0.2 ms. Sudden changes of brightness while creeping along JM Road: 22.8 before, 0.8 now, per thousand pixels. A finer mirror alone made it worse. Screen-space reflections were not tried: they lose what leaves the screen.
  - The gate of Hongkong Lane stood on JM Road. Gates and stalls of a lane now begin where the footpath of the street stops, worked out by the map builder, and a test checks it.
- **Calculated reflections** (22 Dec 2026). The user asked for a way that removes the flicker. It was tried on its own branch with a switch between old and new; they compared them, chose the new one ("much better") and it is the base from here on (23 Dec 2026).
  - Lamps, neon, signals and the lamps of vehicles draw long streaks worked out from where each light is (`src/render/streaks.js`), instead of from a picture of it. The mirror still shows walls, shops and puddles, with lights only up to `CAP`. The lights are found in the triangles of the city (`src/world/city/emitters.js`), so nothing is listed by hand.
  - What bends and blurs the mirror no longer follows the grain of the asphalt, only slopes as broad as a hand.
  - Sudden changes of the reflections alone while creeping, per thousand pixels: at Goodluck Chowk 6.1 before, 0.5 now, as a computer draws it; on the phone 3.4 and 0.5. Brightness and colour of the road are the same. Costs 0.2 ms of graphics and about 0.3 ms of processor time per picture.
- **New menus** (23 Dec 2026, user's request: a simple main screen, a flow like the street racers of the early 2000s, settings on a page of their own with tabs, a garage, a less crowded map, full screen from the start). One rule holds everywhere: the main menu, the car and pause are the three starting points, the city map, the garage and the settings open on top of any of them, and Back goes one step up.
  - Title: a picture and a rude notice. The first tap fills the screen and turns the sound on, because browsers allow neither without one.
  - City map: parts of the city as tabs, one card for the chosen place instead of a list, and a tap on any street starts there.
  - Garage: a real room, 600 m beyond the map, with both cars, their measured figures and the paint.
  - Sliding refills nitrous again. That was lost when the open world replaced the first version.
- **Music** (23 Dec 2026, user's request: a subtle track for the menus, an upbeat street rap for driving, volumes in the settings). Briefs, lyrics, what was found and which generators may be used: `docs/music.md`.
  - Two tracks take turns with a short fade, and each goes on where it stopped (`src/game/music.js`). They do not pass through the compressor of the engine, which would make them pump. A page that nobody sees is silent.
  - The first two were computed by `tools/music/`, the driving song without words. Both have been replaced, see below.
  - Starts 0.4 s after the first tap on the phone.
  - The user liked neither track: the menu one was calm where the game is street, the driving one too western. New drafts at 124 beats a minute with a real dhol-tasha group from Thane (`tools/music/street.mjs`, `real.mjs`). People do not play to a grid, so the beats are found and the recording is stretched to fit. A tally of each instrument between 300 and 6000 Hz showed what no loudness figure did: the synths covered the drums by 14 dB.
  - Of four drafts the user chose the house beat for driving and its quiet twin for the menus, "much better", but the tasha sounded "cut off and choppy" and the low end heavy. Three causes. The recording was cut into beats and glued together, and a tasha is one long roll. Every second bar came from a passage with a weak tasha. The bass played at 34 to 44 Hz. Now the group plays on without a cut, stretched gently (`passage` in `real.mjs`), and the bass stays above 65 Hz. Moments in which the high notes drop out: 6.9 % before and 1.0 % now in the verses.
  - Then the user heard that dhol and tasha did not belong together, and was right: the dhol was a pattern of our own under the tasha of the recording, and around our beats that tasha had no clear stroke at all. Now both come from the passage where they repeat a phrase (found by comparing the recording with itself), the tempo is taken from the pulse of the tasha instead of single loud strokes, and kick, bass and tune are as late as the group is at that moment. The tasha now begins within 3 ms of the kick.
  - The user locked the driving song and asked for a menu track that opens with a tasha alone, faster and faster, until the dhol drops. The recording itself begins like that, so its own opening is used, and one second between its first strokes is almost two beats of ours. Those first strokes looked like a tasha in every loudness figure. Only a picture of the frequencies showed that they are a bell: look at one before naming an instrument.
  - **The driving song has its words** (23 Dec 2026): made by the user with Google's generator from our track. It built the music anew instead of singing over ours, with a tempo that cannot be pinned to one number, so the whole song repeats, 139 seconds from the first line of the shopkeeper to his last.
  - **The menus have "कट्टा"** (23 Dec 2026), the draft C5 as the user chose it. A track can now have an opening that is heard once (`intro` in `TRACKS`): the player jumps back to the bar after it, and coming back from the garage or from driving goes on where the music stopped. The usual slow fade at the start would have swallowed the first stroke of the tasha, so an opening starts at once. The lo-fi track and the script that made it are gone.
- **Tools for a growing code base** (23 Dec 2026, asked for by the user). Counted over about a thousand commands of the work so far: half of them had to cut off overlong lines, a hundred edits went through improvised scripts, and the state of the phone was asked for 74 times in the phone's own long answers.
  - All code is laid out by Prettier, one statement per line, and `npm run check` keeps it so. The built game was byte for byte the same before and after, apart from spaces in the stylesheet. `.git-blame-ignore-revs` lets `git blame` skip that commit.
  - `tools/phone-usb.mjs`: what the phone tools have in common. They start the dev server themselves, and `npm run phone:state` answers in one line.
  - `npm run code`: what every file is for, printed fresh each time. `tools/music/fit.mjs`: any recording, fitted for the game.
  - `.githooks/pre-commit` refuses code that `npm run check` has not passed.
  - The traps of one part of the code moved from `CLAUDE.md` to `.claude/rules/`, recurring work into `.claude/skills/`. `tests/notes.test.mjs` finds notes that name something that is gone.
  - Left out: a script for modelling landmarks and one for writing signs. Both are judgement for the most part, so they are skills.
- **Smaller models for smaller work** (23 Dec 2026, asked for by the user). Three agents in `.claude/agents/`, each with its model and level of thinking; the rule for choosing is in `CLAUDE.md`. Tried on real work before it was written down:
  - `scout` on Haiku, asked for everything that takes part in drawing fewer pixels on a hot phone: thresholds, times, callers and settings all right, at low and at medium thinking. Both added about two wrong side remarks ("only one rules file exists"). More thinking did not help, so it runs on low, and "not found" is checked. The same tokens on Opus cost about 35 times as much at list price.
  - `builder` on Sonnet at medium wrote the test for these definitions, right the first time. Half the price of Opus.
  - An agent with its own short definition starts with 4,800 tokens, the general one with 33,000. That is why there are definitions, and not only a table.
  - `researcher` on Sonnet at medium collected the key places of Kothrud: 15 places with sources, distances right to within 15 m, jokes and dates as on the pages. It marked by itself what it had only seen in search results.
  - New definitions show up at once in a new session. A session that was already open when the folder was made found them only some minutes later.
- **Two ways to drive, and handling per car** (23 Dec 2026, user's request; #2). Arcade or realistic, chosen under Settings, Game, for free roam. Every car has a setting of its own: grip or drift, steering, downforce, traction and stability control, what starts a drift (arcade), ABS (realistic). Three agents worked side by side: one on each model, one on a made-up player that drives the streets.
  - What the old model did, measured before anything was changed: full brakes in a bend at 100 km/h turned the car 77° sideways, full throttle out of a corner only 4°, a drift was over 0.05 s after letting go, and both cars were nearly the same.
  - Arcade no longer simulates tyres. The hands ask for a bend or, in a drift, for an angle, and the car is brought there quickly and smoothly. Realistic has four wheels with their own load, slip and speed; the load follows the body on its springs, which is what makes the weight felt.

    | | Sahyadri arcade | realistic | Dakkhan arcade | realistic |
    | --- | --- | --- | --- | --- |
    | 0 to 100 | 3.6 s | 4.7 s | 4.5 s | 7.4 s |
    | 100 to 0 | 33 m | 43 m | 34 m | 47 m |
    | Cornering at 80 km/h | 1.42 g | 0.90 g | 1.33 g | 0.81 g |
    | Full brakes in a bend | 3° | 3° | 5° | 5° |

  - `tools/handling.mjs` measures all of this in a second. `tests/streets.test.mjs` drives 2.1 km through Deccan with a thumb, keys and a controller, through the game's own input. It found what the figures did not: steering that is strictly in proportion does nothing for a short tap on a key. With a slight curve the car was off the road 0.9 % of the time instead of 5.1 %. A stronger curve made the thumb weave.
  - Physics steps now fit each picture exactly. Before, a remainder was carried over, and the city moved some centimetres more or less from one picture to the next.
  - Every wheel climbs a kerb by itself: the car noses up, leans when two wheels are on the footpath, and thumps. A first version threw the body to a random side, which in the realistic mode swung the whole car.
  - Arcade leads the nose along a brushed wall. Pressing Drift on the touch screen brings the throttle along, so no handbrake turn was possible there: now holding it below 45 km/h turns the car round.
  - The bonnet camera sat inside the dashboard of the Sahyadri. Every car has its own place for it now (`eye` in `cars.js`).
  - Known: a drift of 30° in the realistic mode hardly loses speed, and the scores of the old drift event in `src/game/race.js` were made for the old model.
  - The user: "It's good for now, but will do more testing." The second round is #27.
- **More kinds of shops, and famous places one knows at once** (23 Dec 2026, user's request; #28). JM Road and FC Road had 465 shopfronts with 78 different boards; the slipper shop alone hung there 38 times, because the script had 32 boards for everything the map does not name. Now 190 different ones, none more than six times and never the same twice within 120 m.
  - 109 new boards in `tools/city/street.mjs`: 36 twins of famous shops and 73 others. They are lines of text and colour; nine materials and seven layouts do the drawing. That took a fraction of what the first 101 took, which are drawn one by one.
  - Twins have the colours of the original now. Looked up in photos on Wikimedia Commons and on the shops' own pages: Goodluck is red with white letters, Vaishali white with dark green ones under striped parasols, Roopali white with a maroon script and a pink neon above. All three had been painted from memory, and wrong. Not found: Shivsagar, Mathura, Supreme Corner, Khyber, Amrapali, Lalit Mahal, International Book Service.
  - A red board needs a deep red and no pale wash (`wash: 0` for `acp`): at night on the phone FoodLuck came out salmon pink with the wash, and red without it.
  - Chosen by hand in `areas/deccan/shops.json`, not by the script, as the user asked. It is laid over the finished map, so no tree, scooter or passer-by moved: 381 boards changed, everything else in the map is the same.
  - The sheet of boards is twice as high (4096 x 8192, 5.1 MB instead of 2.5). That is the most a graphics chip is sure to take. No new draws or triangles.
  - Famous places are never found shut.
- **The car sounds like a car** (23 Dec 2026, user's request: "tyre screeches, drift and improve rev sounds [...] it will make it lot more involving"; #30). Before, the engine was five oscillators and the tyres were filtered noise.
  - Recordings with an open licence, found on Freesound: a straight six with a turbo on a dynamometer for the Sahyadri, a real six on the road for the Dakkhan, tyres from a car going round in circles for 13 seconds. 600 kB together. Six engines were cut; which one speaks for which car is the user's choice.
  - `tools/sound/dsp.mjs` follows the crankshaft through a recording to a fraction of a turn. With that, loops can be cut that hold whole turns, start at the same place of the cycle and have an even pitch, and everything that does not turn with the engine can be taken down: fans, wind, hiss. Of the M3, 60 to 91 % repeats with the engine from cycle to cycle, and neighbouring loops fit each other to 77 to 98 %.
  - First try: finding the revs from the spectrum and correcting them by the phase of the explosions. It lost its grip where the revs rise fast (8 % left). Laying each stretch over the shape of the ones before it holds everywhere.
  - Share of the sound above 4 kHz while accelerating: 0 to 5 %. A drift is louder than the same speed without one, an ordinary bend is silent. Measure the loudness against the version before: the first mix was 3 dB quieter than the oscillators, though every level looked right.
  - `tools/sound/listen.mjs` records the game's own sound code in a browser without a window, 26 seconds of driving in three. That is how all of this was measured; nobody has judged it by ear in the making.
  - Brake and accelerator together hold the car and let it rev up to the limiter, in both ways of driving. In arcade the handbrake cannot do that, because the Drift button on the touch screen brings the accelerator along and must turn the car.
  - With it: two tiles of the main menu, Garage and Settings, had taken over the background of the screen with the same class name.
