# Pune Underground

Free-roam night driving in the browser, on the real streets of Pune: JM Road, FC Road, Deccan, Shivajinagar and the lanes between them, with a first draft of Kothrud. Built with Three.js on WebGPU, and tuned on a Samsung S26.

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

### One file for a tablet

```sh
npm run file    # builds, then writes release/Pune-Underground.html (about 58 MB)
npm run release -- "What changed"    # publishes the committed version as a GitHub release, built and tested by GitHub
```

Download [the newest release](https://github.com/Rohan-Hirekerur/NFS-Pune/releases/latest/download/Pune-Underground.html) on an Android tablet or phone and open it with Chrome. The whole game is inside, so it needs no computer and no internet. It does not update itself: download the new one from the same link.

### Graphics levels

The menu offers **Full** and **Light**, and on computers also **Ultra**. Computers and strong phones start on Full, other phones on Light. Every level smooths edges in the same way (4x multisampling), so a phone shows what a computer will show. Light uses a smaller mirror for the wet road, simpler car paint and thinner leaves.

| Level | Picture drawn |
| --- | --- |
| Ultra (computers) | Up to 8.3 million pixels, at most twice the screen along each side, scaled down |
| Full on a computer | Every pixel of the screen, up to 4.2 million |
| Full on a phone | About 1.3 million pixels, scaled to the screen |
| Light | About 1 million pixels, scaled to the screen |

If the frame rate cannot hold, the game lowers its resolution in steps. Browsers without WebGPU fall back to WebGL 2, which always uses Light.

`npm run build` writes a static site to `dist/`, and `npm run preview` serves it. The build also lists its files in `dist/precache.json`, which `public/sw.js` uses to store the game for offline play.

## Controls

| Action | Keyboard | PS5 controller | Other controllers |
| --- | --- | --- | --- |
| Accelerate / brake and reverse | W / S or arrows | R2 / L2 | RT / LT |
| Steer | A D or arrows | Left stick or D-pad | The same |
| Nitrous | Shift or N | ✕ | A |
| Drift (handbrake) | Space | ○, □ or R1 | B, X or RB |
| Look around / look back | Drag the mouse / B | Right stick / L1 or R3 | Right stick / LB |
| Camera | C | △ | Y |
| City map | Tab | Create | Back |
| Reset to the road | R | D-pad up | D-pad up |
| Drive or pause | Esc | Options | Start |
| Reflections, new or old (only on this branch) | V | on the pause screen | on the pause screen |
| Sound | M | In the pause menu | In the pause menu |

Connect a controller over Bluetooth or USB before or during the game, and press any button. In the menus, the D-pad or left stick moves, ✕ chooses and ○ goes back. On the city map, up and down go through the places, the right stick moves the map, R2 and L2 zoom, and ✕ jumps there. The controller shakes in crashes, slides and with nitrous. If it disconnects while you drive, the game pauses.

On a touch screen, the left thumb slides to steer from wherever it lands. The right thumb slides between Go, Brake, Drift and Nitro without lifting; Drift and Nitro keep the accelerator pressed. Tap the small map to open the city map, then pick a place to jump there. Slides refill nitrous.

The city map shows all of Pune that exists so far. Clouds cover what is not built yet, and they are thinner over a first draft. When a part is built or finished, its clouds open the next time you look at the map. Only one part of the city is loaded at a time, so going to another one loads the game again. In a first draft the picture is a little darker, and a road-works board says that it is still being built.

There are two cars: the Sahyadri GT, and the Dakkhan 88, a light 1980s coupe.

## What is real and what is not

- **From map data:** the course of every road and lane, building footprints, mapped trees, traffic signal positions, petrol pumps, the metro line and stations, and the type and position of mapped shops.
- **From measurements:** the terrain, and most building heights (a satellite-derived estimate).
- **Modelled from reference photos:** Bal Gandharva Ranga Mandir, Fergusson College and its gate, the metro stations, Deccan bus stand and post office, Pataleshwar cave, Jangli Maharaj Mandir, the Sambhaji Maharaj statue, the skywalks and others in `src/world/city/landmarks.js`.
- **Invented:** façade details, shop names, adverts, extra kerbside trees, parked vehicles and road markings. Real shops are replaced by made-up ones of the same kind. Road widths are estimates. Some road directions are simplified.

## How it fits together

| Path | Purpose |
| --- | --- |
| `tools/build-city.mjs` | Turns raw map, height and terrain data into `public/map/pune.json` and `pune.bin`, or into the map of another area |
| `areas/`, `tools/area.mjs`, `tools/area/` | Settings and to-do list of each part of the city, and the script that drafts a new one: see [areas/README.md](areas/README.md) |
| `public/areas/` | The drafts as the game loads them, and `index.json`: every part of the city, finished or not, for the menu and the city map. Written by the script |
| `src/areas.js`, `src/keep.js`, `src/game/clouds.js` | Which part of the city opens, choices that outlive a reload, and the clouds on the city map (`tools/build-clouds.mjs` paints them) |
| `tools/build-models.mjs` | Cleans, repaints and simplifies the downloaded models into `public/props/` |
| `tools/build-retro.mjs` | Makes `public/car/retro.glb` |
| `tools/build-signs.mjs` | Draws shop signs, road boards and shop interiors into `public/tex/` |
| `tools/fetch-assets.mjs` | Downloads the raw textures. `npm run area -- deccan` downloads the building heights, which are not in git |
| `src/world/city/tile.js` | Builds one 128 m square of the city: ground, buildings, shops, signs, lamps, signals |
| `src/world/city/worker.js`, `world.js` | Build the squares in the background, nearest first, and hide what is far away |
| `src/world/city/landmarks.js` | The hand-made places, and where each one stands. Generated by `tools/landmarks/build.mjs` from the parts beside it |
| `src/world/props.js` | Draws vehicles, people and street furniture, with simpler shapes further away |
| `src/vehicle/` | The driving model (`physics.js`), the two cars and what makes them differ (`cars.js`) |
| `src/game/city.js` | Traffic, signals, lanes, contact and road names, with no graphics code |
| `src/game/race.js` | Race rules and drift scoring from the first version. Not used in free roam, kept for later |
| `src/render/` | Reflections, bloom, speed blur, grading, effects and the baked street lighting |
| `src/quality.js` | Chooses Ultra, Full or Light, and WebGPU or WebGL 2 |
| `src/offline.js`, `public/sw.js` | Store the whole game on the device, and update it |

After changing `SITES` in `landmarks.js` or a sign list, run `npm run map` again: the map keeps trees and buildings clear of landmarks, and gives each shop its sign.

## A new part of the city

```sh
npm run area -- "Kothrud"      # about a minute and a half: downloads the map data, builds a first draft, lists what it could not do
npm run dev                    # then open http://localhost:5199/?area=kothrud
```

The draft has streets with dividers, houses, shops, signals, traffic, bus stops, the metro line, Marathi road boards and start places. `areas/kothrud/todo.md` says what still needs a person. The draft is part of the game at once, under thin clouds on the city map. `"ready": true` in its settings takes the clouds, the darker picture and the road-works board away. Settings: [areas/README.md](areas/README.md).

## Checks

```sh
npm run check                                           # everything below in one go, with a short answer: tests, build, then speed and pictures on the phone
npm test                                                # driving model, traffic, signals, and every kind of city square
node tools/phonerun.mjs "" "" goodluck,fcroad,deccan    # frame rate at several places on an Android phone over USB (needs adb and npm run dev)
node tools/phonelook.mjs shot "" "gate:-562,-225,3.6,2;d:drive,6"   # pictures from the phone: shot-gate.jpg and shot-d.jpg
MINUTES=3 node tools/phonerun.mjs                       # a longer drive, to see how heat changes it
node tools/phonebench.mjs                               # what each part of the picture costs, or your own variants (see the top of the file)
```

## Credits

See [CREDITS.md](CREDITS.md). The credits in the game's menu must stay: the map and car licences require them.
