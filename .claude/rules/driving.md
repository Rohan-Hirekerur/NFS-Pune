---
paths:
  - "src/vehicle/{physics,contact,engine,arcade,real,handling,figures,cars}.js"
  - "src/game/{setup,deck,city,town}.js"
  - "tools/handling.mjs"
  - "tests/{physics,arcade,real,streets}.test.mjs"
---

# Driving: easy to get wrong

- **Two models, one car.** `physics.js` holds the car and the kerbs; `arcade.js` and `real.js` decide how it grips and slides, and each has a table at the top that says what every car is like in that way of driving. `spec` in `cars.js` counts for both.
- **One collision for everything** (`src/vehicle/contact.js`; user, 25 Dec 2026: "Let's keep one logic & behavior that will feel natural"): the same for every car, in arcade and realistic, for walls, traffic and things in the street. Everything has a weight, and the car, which always counts as 1,300 kg, shares its momentum with it. To make something cost more or less, change its weight in `src/world/give.js`, not the rule. `node tools/handling.mjs` prints what crashes at 80 km/h leave.
- **Hit traffic stays described relative to its lane** (`off`, `spin`, `push`, `back`, `daze` in `src/game/city.js`), or queues and signals would lose it. It slides until its tyres hold, honks, and comes back only as fast as it drives. Riders wobble and never fall (user, 25 Dec 2026).
- **A change to lanes, junctions or queues is measured over many traffics, not one:** vehicles wedge into each other only in some of them (#34). `tests/city.test.mjs` drives the four worst; before handing over, count at least 24 seeds in the evening and at rush hour, and compare how many get through and what one update costs.
- **People and dogs always get away** (`src/world/folk.js`): they leap 0.7 s ahead of the car and of whatever it knocks loose. Anything new that moves through the street and is not on a lane hands its `way` to them (`_people` in `src/world/wreck.js`).
- **Take `vf`, `vr` and `r` afresh in every step.** Crashes with traffic and walls change them from outside.
- **The choice between the two counts in free roam only.** A race brings its own (`handle` in `src/main.js`).
- **Measure before and after:** `node tools/handling.mjs`, also with settings: `node tools/handling.mjs retro real traction=off balance=5`. Look at a whole manoeuvre over time as well; a good final number can hide a snap or a wobble.
- **A setting needs both ends and the middle tested,** with thumb, keys and controller. A thumb gives full throttle or none.
- **The gearbox is shared by both models** (`gearbox` in `engine.js`). The gear decides how much power reaches the wheels in a bend, so a change there can start or end a slide: run the tests of both models. A thumb on a touch screen lifts off and presses again all the time, and the gear must survive that.
- **The manual gearbox** (`lever` in `engine.js`, chosen per car, `car.manual`) shares the engine with the automatic but not its thinking. Whatever only the hand can do, such as sitting at the limiter or pulling from low revs in top gear, is behind `car.manual`, so the figures of the automatic must not move by a digit. Past `shiftHigh` it loses some pull (`breath`): without that, holding every gear to the red line was up to 6 s faster to 200 than the automatic.
- **An engine may have a torque `curve` and a red line of its own** (`cars.js`; the Maval's diesel is done at 4500). Revs written as fixed numbers in the models are those of an engine that turns to 7600 and go through `scale`. The voice of the car has to know the same red line (`red` in `tools/sound/cast.mjs`).
- **The body leans on `car.sway`** in both models, because a kerb kicks the same numbers. The camera from the bonnet follows it.
- **Drifting has a button of its own** (`input.drift`), apart from the handbrake. In arcade a drift that the button leads ends when it is let go; one begun with the handbrake or a tap lives on the throttle, and steering against it ends it. Only with a button held does steering over throw the car the other way: without that rule, everybody who catches a slide starts the next one.
- **A drift turns about the front axle,** not about the middle of the car: whatever `r` gains, `vr` at the middle gives way by the distance to the axle. Look at the path of both axles, not only at the angle.
- **In the realistic model the button is a driver** (`q.dir`, `q.out` in `real.js`): it works out the turning force that the angle asks for and gives the front wheels no more than they can hold. How fast the rear wheels may spin bends the way the car goes: wheels that spin a lot push it straight on. The same driver catches the car when the button is let go, and with stability control on also when somebody straightens the wheel in a slide.
- **Two things in the realistic model are kinder than the truth,** and on purpose (#58). Without ABS the pedal holds the wheels short of locking up to `EDGE`, because nobody feels a tyre through a trigger. And a slide with the foot off the accelerator slows the car by at least `SCRUB`. That drag must be nothing in a clean bend and while the car speeds up: the first version filled every gap up to a fixed value, and the car no longer pulled away.
- **Corners are tighter than wet tyres allow, on purpose** (#63; user, 24 Dec 2026: easy to drive comes before exact physics). `turn` in both models adds grip sideways with the wheel turned far, and more on the brakes. It must be nothing for small movements, or the car twitches at speed, and nothing in a slide, or drifts change. Tests compare with the same car without it.
- **A key and a thumb brake with all or nothing** (`blunt` from `src/game/input.js`). Whatever happens only at the very end of the pedal must not happen to them.
- **What is seen and heard comes from `car.skid`** (front, rear, 0 to 1), not from slip angles, which mean something else in each model. `car.turns` is how fast the front and the rear wheels turn; the drawn wheels follow it.
- **Who asks for the ground says how high they are** (`src/game/deck.js`): `height`, `slope`, `surface`, `road` and `deck` take `y` as the last value. Without it the answer is about the street, `UP` asks for the flyover. A forgotten `y` shows only on a flyover: the car or the camera drops through it, or a car below is lifted up. `tests/flyover.test.mjs` drives over and under all of them.
- **Vehicles on two levels must not see each other.** Every new check of distance between vehicles needs the height too (`LEVEL` in `src/game/city.js`), and walls are asked for with `world.up`.
- **How it feels is for the user to judge.** Numbers show delay, wobble and spins, not whether it is fun.
- **The cameras behind the car stand above its roof,** not at a fixed height (`behind` in `src/game/choices.js`), or a tall car hides the road (user, 24 Dec 2026).
