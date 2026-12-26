# Pune Underground

Free-roam night driving in the browser, on the real streets of Pune: JM Road, FC Road, Deccan, Shivajinagar and the lanes between them, and on down Karve Road, past Nal Stop and Paud Phata, to Kothrud. Across the Mutha, over seven of its bridges, lie the Peths of the old city, still a first draft. Built with Three.js on WebGPU, and tuned on a Samsung S26.

## Run it

```sh
npm install
npm run dev      # then open http://localhost:5199
```

Use a current Chrome or Edge. The first visit takes longer because the browser has to compile the shaders. Later visits reuse them.

### On a phone

```sh
npm run phone    # builds, then prints an address to open on a phone on the same Wi-Fi
```

The browser warns about the certificate because your computer made it. Choose Advanced, then Proceed. The address must be https, or the browser will not allow WebGPU. While you drive, the phone sends frame timings back, and they are added to `data/phone-reports.jsonl` on your computer. Only the built game in `dist/` is shared.

### Play without the laptop

The game can live on an Android phone and run with no computer and no internet.

```sh
npm run phone:install    # builds, then copies the game to a phone connected with a USB cable
```

1. Turn on USB debugging on the phone (Settings, Developer options) and connect it. Tap Allow if it asks.
2. Run the command and leave the phone unlocked. Chrome opens the game at `http://localhost:5210`, and the terminal counts the files as they arrive.
3. At the end it cuts the link to the computer and starts the game once more, to prove that it works alone.
4. In Chrome on the phone, tap the three dots, then "Add to home screen". Start "Pune UG" from there.

It needs `adb`, the [Android platform tools](https://developer.android.com/tools/releases/platform-tools). The tools here also look in `.tools/platform-tools/`. Anywhere else, set its place: `ADB=/path/to/adb npm run phone:install`.

To update, connect the phone and run the same command. Only changed files are sent, and the old version keeps working until the new one is complete. An interrupted copy carries on where it stopped. Clearing Chrome's data for `localhost` removes the game from the phone.

The Wi-Fi address from `npm run phone` cannot do this, because Chrome does not store games from an address with a home-made certificate. A public https website can: the first visit stores the game, and later visits work offline.

### One file for a tablet or another computer

```sh
npm run file    # builds, then writes release/Pune-Underground.html (about 133 MB)
npm run release -- "What changed"    # publishes the committed version as a GitHub release, built and tested by GitHub
npm run release -- --experimental "What to try"    # the same as a pre-release: the link below stays on the last good version
```

Download [the newest release](https://github.com/Rohan-Hirekerur/Pune-Underground/releases/latest/download/Pune-Underground.html) on an Android tablet, a phone or a computer and open it with Chrome. The whole game is inside, so it needs no computer and no internet. It cannot update itself, but its main menu says when there is a newer stable release, what is new and how large it is: **Get it** downloads the file, which you then open in place of the old one, **Later** waits until the game is opened again, and **Skip this version** waits for the one after. For that it asks GitHub, no more often than every ten minutes; Settings, About, **New versions** turns it off. Only a file built by GitHub for a release has a number and asks; a build of your own says when it was built and from which commit.

### Graphics levels

The settings offer **Full** and **Light**, and on computers also **Ultra**. Another level needs a restart, which brings you back to the same spot. Computers and strong phones start on Full, other phones on Light. Every level smooths edges in the same way (4x multisampling), so a phone shows what a computer will show. Leaves are cut out at each of the four points of a pixel, and lamps are averaged about as the eye sees them (`src/render/slim.js`, `src/render/even.js`; WebGPU only). Light uses a smaller mirror for the wet road, simpler car paint and thinner leaves.

| Level | Picture drawn |
| --- | --- |
| Ultra (computers) | Up to 8.3 million pixels, at most twice the screen along each side, scaled down |
| Full on a computer | Every pixel of the screen, up to 4.2 million |
| Full on a phone | About 1.3 million pixels, scaled to the screen |
| Light | About 1 million pixels, scaled to the screen |

The game aims for 60 pictures a second. If the device cannot hold that, it lowers the resolution in steps, and a device that is far from 60 gets an even 30 with the whole picture instead (`src/render/steady.js`). Browsers without WebGPU fall back to WebGL 2, which always uses Light.

`npm run build` writes a static site to `dist/`, and `npm run preview` serves it at http://localhost:5210, the address that the game has on the phone too. The build also lists its files in `dist/precache.json`, which `public/sw.js` uses to store the game for offline play.

## Controls

| Action | Keyboard | PS5 controller | Other controllers |
| --- | --- | --- | --- |
| Accelerate / brake and reverse | W / S or arrows | R2 / L2 | RT / LT |
| Rev the engine, standing still | W and S together | R2 and L2 together | RT and LT together |
| Steer | A D or arrows | Left stick | Left stick |
| Nitrous | Shift or N | ✕ | A |
| Drift, as long as you hold it | F or J | ○ | B |
| Handbrake | Space | □ | X |
| Look around / look back | Drag the mouse / B | Right stick / R3 | Right stick / RS |
| Gear up / down, with the manual gearbox | E / Q | R1 / L1 | RB / LB |
| Camera | C | △ | Y |
| City map | Tab | Create | Back |
| Horn, as long as you hold it | H | D-pad down | D-pad down |
| Flash the headlamps; hold for full beam on or off | L | D-pad up | D-pad up |
| Handling of the car | G | Touchpad | In the pause menu |
| Back on the road | R | Hold L3 | Hold LS |
| Song before / next song | , / . | D-pad left / right | D-pad left / right |
| Drive or pause | Esc | Options | Start |
| Sound | M | In the settings | In the settings |

There are four cameras: close behind the car, higher up, on the bonnet, and the **cockpit**, from the driver's seat of either car. There the hands steer, press the horn, flick the headlamps, pull the handbrake, move the gear lever and press the button for the next song, the dials show speed, revs and gear, and what hangs from the mirror swings. The head leans a little in bends; Settings, Display, Head movement turns that off.

It has just rained, and it can start again: Settings, Display, **Drizzle** says whether fine rain falls now and then, as at first, always or never.

Connect a controller over Bluetooth or USB before or during the game, and press any button. The controller shakes in crashes, slides and with nitrous. The triggers of a PS5 controller also push back: a brake with a weight of its own in each car, ABS that pulses, a loose accelerator when the wheels spin, and a click at every change of gear. Press Connect once under Settings, Game, Adaptive triggers. That needs Chrome or Edge on a computer, where the one-file version can do it too (on Windows with the controller on a cable), or Chrome on an Android 17 that gives access to such devices. One UI 9.0 on the Galaxy S26 does not. If it disconnects while you drive, the game pauses.

On a touch screen, the left thumb slides to steer from wherever it lands. The right thumb slides between Go, Brake, Drift and Nitro without lifting; Drift and Nitro keep the accelerator pressed. A drift lasts as long as the button is held. With the manual gearbox, + and − beside the left thumb change gear. Tap the small map to open the city map. The two small buttons below the map are the horn and the headlamps: tap to flash, hold for full beam. The two beside the map change the song. Slides refill nitrous.

While you drive, four songs take turns. The name of a song stands beside the round map when it begins, and the game opens with the one that follows the song you heard last.

## Two ways to drive

Settings, Game, **Driving** chooses between them, for free roam.

- **Arcade** grips hard and forgives. In a drift the front wheels lead and the rear ones spin. Hold the drift button and turn: the wheel sets the angle and the line, the accelerator adds to the angle, a straight wheel keeps the car a little sideways, and steering well over throws it into a drift the other way. Let go and it grips again in less than half a second. A pull on the handbrake or, if you like, a tap on the brake or the accelerator while turning starts a drift too. That one lives on the accelerator, and ends when you straighten the wheel or steer against it. Most of the speed stays.
- **Realistic** has four wheels, each with its own load and slip, on wet asphalt. Braking makes the tail light, power has to be metered, and a slide costs speed unless the accelerator keeps it going. Without ABS, only the last bit of the brake trigger locks the wheels, and then the car goes straight on; a key or the button on the screen brakes just short of that. The drift button is a skilled driver in it: a kick of the clutch breaks the rear wheels loose, the front ones steer against it by themselves and never beyond their grip, and you say with the wheel how far across. Let go, and the same driver catches the car. The handbrake holds the rear wheels and leaves the rest to you. The lamps TC, ABS and ESC on the dial light up while a helper is at work.

The gearbox is an automatic in both unless you choose the manual one, and it watches how you drive: under hard brakes it changes down early, one gear after the other, it keeps the gear when you lift off for a moment, and a floored accelerator takes it straight to the right one.

With the **manual** gearbox every press is one gear, and the gear stays until you change it. The number on the dial lights up red when it is time to change up, and flashes when a lower gear would turn the engine too fast and stays out. At the red line the engine holds and stutters, in too high a gear it is lazy, and in a low one it slows the car down. There is no clutch, and it never stalls. Driven well, it is a little quicker than the automatic.

**Handling**, in the garage and in the pause menu, sets up each car by itself: grip or drift, steering, downforce, automatic or manual gearbox, traction control and stability control, what starts a drift (arcade), and ABS (realistic). Every car remembers its own.

## Screens

The first tap, click or key on the title fills the screen and turns the sound on. Browsers allow neither before that. The main menu has four ways on, and the pause menu has the same ones and Handling:

- **Drive** starts where the car stands.
- **City map** has the parts of the city as tabs, and one card for the chosen place. Go through the places with the arrows, or tap any street to start right there.
- **Garage** is a room of its own: all cars, their figures, and the paint. Drag to walk around the car. **Rev** lets its engine be heard.
- **Settings** has tabs for display, game, sound, controls and about, where the credits are. Your car, the music of the menus and the music while driving have a volume of their own. The version of the game is under About, and on the title.

The button at the top right of the main menu leaves the game. When nobody plays for half a minute, with the car standing or in the main menu, the camera goes round the car; the first press after that only wakes the game.

Back, Esc, ○ and the phone's own Back button always go one step up. With a controller, the D-pad or left stick moves, ✕ chooses, and L1 and R1 change tabs, cars or parts of the city. In the settings and in Handling, up and down choose a line, and left and right change its value; the arrow keys do the same. On the map, the right stick moves it, R2 and L2 zoom, and △ goes to your car.

The city map shows all of Pune that exists so far. Clouds cover what is not built yet, and they are thinner over a first draft. When a part is built or finished, its clouds open the next time you look at the map. Going to another part takes about two seconds in the dark. Parts that touch are opened while you drive, long before you reach them, so the streets simply go on: from Goodluck Chowk down Karve Road to Karve Putala it is 3.8 km without a stop. In a first draft the picture is a little darker, and a road-works board says that it is still being built.

There are two cars: the Maval 4x4, tall and heavy, with a diesel and headlamps that nobody overlooks, and the Dakkhan 88, a light 1980s coupe. More will come. A new player starts in the Maval. Honk or flash at the traffic ahead and some of it makes room, some of it honks back, and a bus stays where it is.

Street lamps, signals, road boards, bins, stalls, bus stops and parked vehicles give way in a crash, and lie where they fell until you are about 450 m away. Trees, walls and temples stand. People and dogs jump aside.

The figures in the garage are measured with the driving model, so they are true for this game.

## What is real and what is not

- **From map data:** the course of every road and lane, building footprints, mapped trees, traffic signal positions, petrol pumps, the metro line and stations, and the type and position of mapped shops.
- **From measurements:** the terrain, and most building heights (a satellite-derived estimate).
- **Modelled from reference photos:** the bridges of the Mutha with the lit tanpura footbridge, Bal Gandharva Ranga Mandir, Fergusson College and its gate, the metro stations, Deccan bus stand and post office, Pataleshwar cave, Jangli Maharaj Mandir, the Sambhaji Maharaj statue, the skywalks, in Kothrud the Yashwantrao Chavan theatre, the bus stand, the Karve statue, the gate of Mrutyunjayeshwar and the stations, on Karve Road the flyovers, the stations with the film strip, the copper panels and the blue ribs, the old hall of the SNDT, Garware College, Savarkar Smarak, Dashabhuja Mandir, Vimlabai Garware Prashala and St. Crispin's, and others in `src/world/city/landmarks.js`. The memorial of Chhatrapati Shivaji Maharaj in Kothrud follows other statues of him in Pune, because there is no free photo of this one.
- **Invented:** façade details, what walls, roads and footpaths are made of, which kind of tree stands where, shop names, adverts, extra kerbside trees, parked vehicles and road markings. Real shops are replaced by made-up ones of the same kind. Road widths are estimates. Some road directions are simplified.

## How it fits together

| Path | Purpose |
| --- | --- |
| `tools/build-city.mjs` | Turns raw map, height and terrain data into `public/map/pune.json` and `pune.bin`, or into the map of another area |
| `areas/`, `tools/area.mjs`, `tools/area/` | Settings and to-do list of each part of the city, and the script that drafts a new one: see [areas/README.md](areas/README.md) |
| `public/areas/` | The drafts as the game loads them, and `index.json`: every part of the city, finished or not, for the menu and the city map. Written by the script |
| `src/areas.js`, `src/keep.js`, `src/game/clouds.js` | Which part of the city opens, choices that outlive a reload, and the clouds on the city map (`tools/build-clouds.mjs` paints them) |
| `src/game/menus.js` | The screens, the way between them, and moving about with keys or a controller. Each screen has its own file: `title.js`, `atlas.js` (city map), `bay.js` (garage), `setup.js` (handling), `settings.js` |
| `src/game/choices.js`, `src/screen.js` | What the player chose, kept on the device, and full screen |
| `src/world/garage.js` | The garage itself, built like a square of the city, 600 m beyond the edge of the map |
| `tools/build-trees.mjs`, `tools/build-ground.mjs`, `tools/walls-texture.mjs` | Make the pictures of trees, roads, footpaths and house walls from free photographs and our own code. `src/world/city/species.js`, `paving.js` and `walls.js` say what stands or lies where |
| `tools/build-hues.mjs` | Takes the colours of the painted boards that the car mirrors. Run it after painting a sheet |
| `tools/build-models.mjs` | Cleans, repaints and simplifies the downloaded models into `public/props/` |
| `tools/music/build.mjs`, `fit.mjs` | Renders the game's own music into `public/music/`, or fits any other recording for it (both need ffmpeg). Briefs and lyrics: [docs/music.md](docs/music.md) |
| `src/game/music.js` | The music: a track for the menus, and the songs for driving, which take turns and can be skipped |
| `src/game/audio.js`, `roar.js`, `squeal.js`, `horn.js` | All sounds: the engine, the tyres and all horns from recordings, the rest computed |
| `tools/sound/build.mjs`, `listen.mjs` | Cuts recordings of engines, tyres and horns into loops for `public/sound/` (needs ffmpeg), and records a few scenes as the game plays them, to measure them. Which recording speaks for which car: `cast.mjs` |
| `tools/build-retro.mjs`, `build-maval.mjs` | Make the cars, `public/car/retro.glb` and `maval.glb` |
| `tools/car-parts.mjs` | Tyres, brake discs, calipers and lamps with depth, used by both |
| `tools/build-signs.mjs` | Draws shop signs, road boards and shop interiors into `public/tex/` |
| `tools/fetch-assets.mjs` | Downloads the raw textures. `npm run area -- deccan` downloads the building heights, which are not in git |
| `src/world/city/tile.js` | Builds one 128 m square of the city: ground, buildings, shops, signs, lamps, signals |
| `src/world/city/worker.js`, `builder.js`, `world.js`, `grid.js` | Read the maps and build the squares around the car in the background, take the farthest away again, and hide what is far off |
| `src/world/city/landmarks.js` | The hand-made places, and where each one stands. Generated by `tools/landmarks/build.mjs` from the parts beside it |
| `src/world/props.js` | Draws vehicles, people and street furniture, with simpler shapes further away |
| `src/vehicle/` | The car (`physics.js`), its crashes (`contact.js`), engine and gearbox (`engine.js`), the two ways to drive (`arcade.js`, `real.js`), what can be set per car (`handling.js`), and the cars themselves (`cars.js`) |
| `src/world/give.js`, `wreck.js`, `folk.js` | What gives way in a crash and how heavy it is, how it falls and is put back, and how people and dogs get out of the way |
| `tools/handling.mjs` | Drives every car through the same tests in both ways and prints what it does |
| `src/game/city.js` | Traffic, signals, lanes, contact and road names, with no graphics code |
| `src/game/town.js` | The parts of the city that are loaded, as if they were one, and the streets of the whole city for the traffic |
| `src/game/around.js` | Opens the next part of the city when the car comes near, and closes the ones far away |
| `src/game/race.js` | Race rules and drift scoring from the first version. Not used in free roam, kept for later |
| `src/game/weather.js`, `src/render/rain.js` | The drizzle: when it rains, the wind, what keeps the rain off the street, and how drops and rings are drawn |
| `src/render/` | Reflections, bloom, speed blur, grading, effects and the baked street lighting |
| `src/game/hud.js`, `streetmap.js`, `names.js` | The driving display, the streets of both maps, and the Marathi names |
| `src/quality.js` | Chooses Ultra, Full or Light, and WebGPU or WebGL 2 |
| `src/offline.js`, `public/sw.js` | Store the whole game on the device, and update it |

After a change of the map, houses, lamps or trees, `npm run light` works out how the light falls there, for the squares that are different. Tests say when it is needed.

After changing `SITES` in `landmarks.js` or a sign list, run `npm run map` again: the map keeps trees and buildings clear of landmarks, and gives each shop its sign.

## A new part of the city

```sh
npm run area -- "Kothrud"      # about a minute and a half: downloads the map data, builds a first draft, lists what it could not do
npm run dev                    # then open http://localhost:5199/?area=kothrud
```

The draft has streets with dividers, houses, shops, signals, traffic, bus stops, the metro line, Marathi road boards and start places. `areas/kothrud/todo.md` says what still needs a person. The draft is part of the game at once, under thin clouds on the city map. `"ready": true` in its settings takes the clouds, the darker picture and the road-works board away. Settings: [areas/README.md](areas/README.md).

## Checks

```sh
npm run check                                           # everything below in one go, with a short answer: tests, build, a short drive in Chrome, then speed and pictures on the phone
npm run code                                            # what every code file is for; add a word to see inside the files with it in their path
npm run phone:state                                     # is the phone connected, awake, unlocked and cool
node tools/drive.mjs                                    # starts the built game in a Chrome without a window and drives in every part of the city: does it run at all
npm test                                                # driving model, traffic, signals, and every kind of city square
node tools/phonerun.mjs "" "" goodluck,fcroad,deccan    # frame rate at several places on an Android phone over USB (needs adb)
node tools/phonelook.mjs shot "" "gate:-562,-225,3.6,2;d:drive,6"   # pictures from the phone: shot-gate.jpg and shot-d.jpg
MINUTES=3 node tools/phonerun.mjs                       # a longer drive, to see how heat changes it
node tools/phonebench.mjs                               # what each part of the picture costs, or your own variants (see the top of the file)
```

`git commit` refuses code that `npm run check` has not passed (`.githooks/pre-commit`, switched on by `npm install`). [Claude Code](https://claude.com/claude-code) finds its working instructions in `CLAUDE.md`, `.claude/rules/`, `.claude/skills/` and `.claude/agents/`.

`npm run copy -- <name>` makes a working copy of the project in a few seconds, with the downloads that git leaves out. It is for several changes at the same time, above all by Claude's agents, see `tools/copy.mjs`. `npm run turn -- <command>` waits until no other heavy job of any copy is running.

## What is planned

Wishes, faults and plans are [issues](https://github.com/Rohan-Hirekerur/Pune-Underground/issues). `npm run board` lists them by column and moves them, see `tools/board.mjs`. What was built and measured so far: [docs/history.md](docs/history.md).

## Credits

See [CREDITS.md](CREDITS.md). The credits in the game's settings (About) must stay: the map and car licences require them.
