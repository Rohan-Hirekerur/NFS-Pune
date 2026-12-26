# Pune Underground: project brief

Read this first in every session, and keep it current: when a milestone lands, a plan changes or the user states a preference, update this file in the same commit. `README.md` explains how to run and test the game, `docs/history.md` what was built and measured. This file explains what we are making and how the user wants it made.

## The game

Night driving in tuner cars on the real streets of Pune, in the browser, in the spirit of the street racers of the early 2000s. Their graphics and gameplay are the least it has to reach, and in the user's words "the more realistic the better".

**The name is Pune Underground**, for the game and for the repository (user, 23 Dec 2026, to stay clear of a well-known racing series and its publisher). Do not name that series in anything public: code, notes, commit messages, releases. The notice in the credits that the game is not affiliated with the publisher stays. The folder on the user's laptop keeps its old name, because notes and history are tied to its path.

**The feel**
- Night, just after rain. Black wet asphalt that mirrors neon, shop signs, tail lamps and sodium street lamps. Dark sky, warm lamps, strong colour from shops. If a change makes the road grey, flat or washed out, it is wrong.
- Unmistakably Pune, not a generic Indian city. Someone from Pune should recognise the corner they are on.
- No two streets feel the same: light and other small things vary a little between main roads, side streets and lanes, "so the environment doesn't seem monotonous" (user, 24 Dec 2026, who liked that some places were darker). Main roads stay bright.
- Free roam in a living city: signals with queues, bikes creeping to the front, rickshaws, PMPML-style buses, carts, dogs, parked scooters.
- Tuner-car energy: low camera, drift, nitrous, a car that looks good from behind.

## The user's taste

- **No monotony in walls, roads and trees either** (user, 25 Dec 2026): "better or more (diverse) textures for buildings, roads and trees scattered across the map ... will create good variation and reduce monotony while also improving the visual quality".
- **Quality is never traded away.** Not for the laptop, not for speed of delivery. Find savings that leave the picture the same.
- **The more curated for Pune, the better.** What they praised most: Marathi name plates, Bal Gandharva Ranga Mandir, and "other touches like that". Marathi comes first on signs, English second. Dry Puneri humour is welcome (rude house notices, "bun maska at Cafe FoodLuck").
- **Parody shops, placed from map data.** A real shop becomes an invented one of the same kind in the same spot: a Nike store becomes "Check Sports" with a check mark, Starbucks becomes "Starpaisa".
- **Famous places must be recognised at once** (user, 23 Dec 2026): "make it more obvious in terms of names and colors, for example how bilseri does with bisleri. Colors same, slightly different name and logo". Their own examples: Gitale for Chitale, FoodLuck Cafe for Goodluck. So look up what the real board looks like first, keep its colours, change the name by one sound, and draw our own emblem.
- **No repeating shops.** Who hangs where on a main street is chosen by hand while refining an area, "not a part of automation script": `areas/<id>/shops.json`. JM Road and FC Road are done.
- **Music: upbeat, street and Indian** (user, 23 Dec 2026). Marathi house with rap, dhol-tasha with something to accompany it, in the menus too. Not lo-fi, and nothing that "feels too western". "Dhol and tasha together set a melody": the familiar beat must be recognisable, with the new tune on top. The songs for driving may differ from each other: "keep it street style, can be a marathi, english or hindi or any combination of these, just should be interesting", also when it is not all about Pune, and one is "EDM with deep male voice and trance like drop" with few words and long stretches of music. We write the words, an outline and one message for Gemini, the user makes the take. `docs/music.md`.
- **Two ways to drive** (user, 23 Dec 2026): "an option in the gameplay settings to select between arcade and realistic driving modes. This will be available only in free roam." Arcade like the street racers this game follows, realistic like a console simulation that stays playable on a controller. "Also add controls per car like grip/traction control, drift etc". Then "adaptive trigger support for controller and manual transmission support": the car should be felt in the fingers, and automatic stays the default. **The controller:** L1 gear down, R1 gear up, □ handbrake, ○ drift, D-pad left and right change the song ("not joystick"), down is the horn and up the high beam: "clicking up once makes it flash and long click toggles continuous on/off" (24 Dec 2026). **A drift** is what the user knows from driving games: "the rear wheels are spinning, while front wheels continue to be in grip and control and direct the drift". It must end when the player wants it to. **Easy to drive comes before exact physics** (24 Dec 2026): turns that are too wide make it "quite hard to drive", so cars turn tighter now (#63), and what stands by the road gives way (#44).
- **Crashes** (user, 25 Dec 2026, #44): "one logic & behavior that will feel natural", the same for every car and in both ways of driving; "only driving dynamic we will keep separate". Lamps, signals, boards, bins, stalls, bus stops and parked vehicles give way and lie there until the player is far away. Trees, walls, temples and statues never do. People and dogs always get away, riders wobble but never fall. Damage on the own car (#8) is "deprioritized / less priority".
- **The cockpit** (user, 25 Dec 2026, #29): "keep it detailed, like turning, pressing horn, high beam, changing tracks should show some hand movement and speedometer can move inside the cluster". One for each car, as different as the cars are. "Superb, right hand drive and cluster has come out much better than I had expected."
- **Menus made for a controller** (user, 24 Dec 2026): "keep all settings one below the other in each tab and going up or down selects that setting and left/right changes the value" (#65, built). And a quiet screen while driving: the blue street board "gets distracting sometimes", so it is smaller now (#66), not away.
- **Trees:** gulmohars modest, "with rich flowers on a few trees" (user, 25 Dec 2026).
- **Use good free 3D models** wherever they fit, instead of generating everything.
- **Retro cars.** They asked for the feel of an E30 M3 or a 560 SEC.
- **Cars that people in Pune know** (user, 24 Dec 2026): black rickshaws, Nano and Honda City in the traffic, and as a car to drive the Maval 4x4, after a car whose drivers are "infamous" for flashing their lights: "give it's lights a brighter whiter tone". Horn and dipper are "just slightly aggressive for Maval". It is the car a new player starts with, in black: "Wonderful job getting Maval in". The Sahyadri GT, a sports car of no country, is gone: "it feels like an outlier"; the user will think of other cars. Real shapes, invented names, no maker's sign anywhere. More of them for the traffic, PMPML bus and police first, then "keep a list of free models ready and onboard as per bandwidth": the list is on #70.
- **What they loved in the checkpoint (22 Dec 2026):** the Marathi road boards and the name plate that appears when you change streets, the Fergusson College building ("way over what I was expecting"), the map and the quick jump to places. "This is the perfect direction." On 23 December the adaptive triggers, felt on a laptop: "It feels so cool! Epic gameplay!"
- **Real place names where they are free to use.** Use the real name for streets, colleges, temples, theatres, parks, stations, bus stops and public offices, and the one that people say: "People say Nal Stop generally", although the station has a new name (user, 23 Dec 2026). Private businesses stay parodies unless a name is clearly free to use.
- **Keep the user involved in the building** (asked 23 Dec 2026: "This entire project is exciting for me so also add a note in CLAUDE.md to keep me involved in the building process"). Watching it come to life is half the fun: when "१ ते ४ बंद" and "पार्किंग नाही. कधीच नव्हते." turned up in the logs and on the textures, "it was incredibly exciting".
  - Show things while they are being made, not only at the end: a sheet of freshly painted signs, a picture from the phone, a new notice, a model from all sides, a tune. In the message, with the Marathi text and what it means.
  - Let them choose what gives the city its character: names, jokes, songs, cars, which places matter. Offer two to four real options with a recommendation.
  - Ask for what only a local knows, such as where people eat or what a corner is called, and leave room for their own lines on signs and in songs.
  - Technical decisions, and small ones, do not need them. Carry on with the rest while waiting for an answer.
- **Take initiative.** Ideas that add realism are welcome without asking. They like short progress updates, and a playable checkpoint when a list gets long. When something takes longer than expected, say so at once and why, before they have to ask: "This is taking abnormally longer, everything alright?" (23 Dec 2026). A large piece is tried when it is whole, not after each step.

## Rules that do not change

- **Public website is the goal.** Only openly licensed assets, with credits in `CREDITS.md` and in the game's Credits panel. No real brands or logos on shops, cars or plates. Real street and landmark names are fine. No Google Street View pictures; Wikimedia Commons is fine for reference.
- **Check looks and speed on the phone only** (Samsung S26, Chrome, over USB). The laptop overheats and drops to about a fifth of its speed. Use it for editing, short Node checks and the dev server.
- **60 fps on the phone at Full graphics.** Measured budget that holds it: about 1.0 million triangles and 300 draws at 1678×774 with multisampled edges.
- **It must run on the phone with the laptop off.** `npm run phone:install` stores the whole game on the phone. The one-file version opens in Chrome on any tablet or phone. The user picks it up on the tablet from GitHub releases, not from the Downloads folder (asked 22 Dec 2026), so publish every version that is good to play: commit, then `npm run release -- "What changed"`. GitHub tests it, builds it and attaches it. For something to try out first, such as on another laptop, `--experimental` makes a pre-release (asked 23 Dec 2026).
- **One version on the phone, always at the same port** (user, 25 Dec 2026: "only one latest release", "same port everytime"). The finished game is `localhost:5210`, on the phone and with `npm run preview`; 5199 is only for work in progress. Installing closes older tabs of the game. Never clear that address without saving the player's choices first.
- **Never leave a broken version.** The user works within a session limit, so finish and commit one change at a time, and keep the last good build playable.
- **Automate the first draft, refine by hand** (asked 22 Dec 2026, to save the user's tokens). `npm run check` before every commit instead of single tests, builds and phone runs. `npm run area -- "Name"` for every new part of the city, then follow the steps in `areas/README.md`: first agree with the user on the **key places** (user, 23 Dec 2026: "search for key places/attractions of the place and incorporate them/their dummified equivalents in the map"), then work through `areas/<id>/todo.md` together: read the list, not the map data. "Keep checking that the automation is not adding too many one-offs. If that seems to be happening, we can always keep automation out." So the tools know no area by name (a test checks it), what is special goes into `area.json`, and what the script cannot do goes on the list, not into more code.
- **Keep the notes true** (user, 23 Dec 2026: "keep updating the guidelines, readmes, boards, agent skills, etc as per the session and remember to do it around each release"). What a session decides or learns goes into them in the same commit, without being asked: notes, rules, skills, agents, tools and the board (user, 24 Dec 2026, who does not want to ask for it each time). The report says in one line which of them changed. Before each release, one round over all of them: skill `finish-change`, step 6.
- **Commit as you go**, in small commits that say what changed and why. The repository is public: https://github.com/Rohan-Hirekerur/Pune-Underground. Making a release pushes the commits too; otherwise push only when asked.

## Where the work stands

**Playable now:** the open world of Deccan Gymkhana with JM Road and FC Road on phone, tablet and computer, Karve Road and Kothrud, both open since 24 December 2026 and still being refined, a first draft of Shivajinagar and the Peths (26 December 2026, its key places are not agreed yet), the Mutha with its bridges, each modelled after the real one and seven of them to drive over, all one city that can be driven through without a stop, both flyovers of Karve Road to drive over and under, many kinds of house walls, roads, footpaths and trees, light from shops, boards and flyovers that was worked out ahead, two cars, two ways to drive with a setting for each car, crashes in which the street gives way, gears by hand or automatic, a horn and a dipper that the traffic answers, a cockpit for each car with hands that do what the player does, a garage, engines, tyres and horns from real recordings, music in the menus, four songs of our own while driving that can be skipped, a drizzle for those who switch it on, and offline play. What was built when, with the measurements behind it: `docs/history.md`. Read it before changing reflections, graphics speed or the menus.

**Open work is on GitHub, not in this file** (user, 23 Dec 2026): [the board](https://github.com/users/Rohan-Hirekerur/projects/1), made of the [issues](https://github.com/Rohan-Hirekerur/Pune-Underground/issues) of the repository. Columns: Ideas (not agreed), On hold, Later, Next, In progress, To try (built, the user has not tried it yet), Done. Next, Later and Ideas are sorted: the top card is picked up first, and a card says so when it should wait for another.

- **Start of a session:** `npm run board` lists the columns. Read the issue that is worked on: `.tools/gh/bin/gh issue view 5`. `gh` is GitHub's own tool, in `.tools/` (not in git); the login is described in `tools/board.mjs`.
- **A new wish, idea or fault** becomes an issue: `npm run board -- new Later city "Title" "Text"`. Labels: driving, graphics, city, menus, races, release, bug; several with commas, `city,menus`. A new card can take some seconds to show up in the list. The user's own words matter: quote them. Issues are public, so nothing private, and never the name of the racing series.
- **When something is built,** say `(#5)` in the commit, move the card (`npm run board -- 5 "To try"`), and write what was learned into `docs/history.md`. The user closes it, or says that it is good: `npm run board -- 5 Done "their words"` closes the issue too. What only the user can answer is collected in #62.
- What the user prefers stays in this file. What is easy to get wrong in one part of the code goes into `.claude/rules/`.

## Who does the work: the model, and how much it thinks

The user, 23 Dec 2026: "Depending on nature of task, the agents can be given a smaller or larger model with thinking levels adjusted." The session itself runs on Opus with extra high thinking. Hand on what needs less, without asking. The agents are in `.claude/agents/`:

| Work | Agent | Model, thinking |
| --- | --- | --- |
| Find something in the code, read long logs, history or data | `scout` | Haiku, low |
| Search the web: places, photos, licences, free models, documentation | `researcher` | Sonnet, medium |
| A change that can be described completely: a tool, a test, a tidy-up over many files, credits | `builder` | Sonnet, medium |
| Hard work that stands alone: a shader, driving physics, a landmark, a fault nobody has explained | `builder`, called with `model: opus`, `effort: high` | Opus, high |
| Plans, how it looks and feels, Marathi and humour, the phone, review, commits, every word to the user | the session | as the user set it |

- **Side by side where the work allows it** (user, 24 Dec 2026: "Try to check if things can be done by multiple agents in parallel. It would help with speed. Don't force fit"). At the start and again whenever something is finished, look over the open cards: what touches different files goes to agents at the same time, each in its own working copy, and the session takes a piece as well instead of waiting. The phone, the check and the commits stay with the session, one after the other.
- **Only when it saves something:** the agent reads much and returns little, or works while the session does something else. Not for what takes a few calls, and not for what needs this conversation, because an agent starts from nothing. A fork costs as much as the session.
- **The task says:** the wish, the files, what is known already, and how to tell that it is right.
- **Check before using it.** Open the places it names, run the test, look at the picture. "Not found" from an agent is a hint, not a fact.
- **Weak result:** more thinking first, then the larger model, not the same again. When it happens twice for one kind of work, change the definition.
- **Fable and `max` only when the user asks for them.**
- **No two agents in the same files,** and heavy jobs take turns. Agents that change code at the same time each get a working copy: `npm run copy -- <name>`, and `--patch` to bring the work here. The session reviews, checks and commits it, one after the other.

## Where the rest is written down

- **`npm run code`** lists every code file with what it is for; `npm run code -- <word>` shows what is inside the files with that word in their path, with line numbers. Look there before searching. Search with `rg`: it skips generated files (`.ignore`), whose lines are up to a million characters long.
- **`.claude/rules/`** holds what is easy to get wrong in one part of the code: drawing, driving, the map and its models, menus and sound. Each file loads by itself when a file it belongs to is read.
- **`.claude/skills/`** holds the work that comes back again and again and needs both scripts and judgement: `phone-test`, `finish-change`, `new-area`, `add-landmark`, `add-model`, `add-signs`, `add-music`. Follow the skill instead of working the steps out again, and correct it when a step turns out wrong.
- **`docs/history.md`** says what was built and measured, `docs/music.md` everything about the music.
- **What a script can do alone is a script; what needs a script and judgement is a skill** (user, 23 Dec 2026). A new one only when the same thing was done by hand for the third time.
- **One card, one session.** The board, the notes and the history carry everything over, so a new task starts best in a new session.
- `tests/notes.test.mjs` fails when these notes name a file or a command that does not exist.

## Easy to get wrong everywhere

- **Axes:** x is east, z is south, y is up, in metres. A heading `h` points along (cos h, sin h) in x and z, so `rotation.y = -h`. Traffic keeps left.
- **See it before calling it done,** on the phone (skill `phone-test`). Ask first if the user may be playing.
- **Several files are generated** and say so in their first lines or in `.claude/rules/city-map.md`. Edit what they are made from.
- **Nobody but the user can judge music.** Claude measures loudness, tempo and spectrum, but does not hear.
- **Code is committed only after `npm run check` has passed on it.** The hook in `.githooks/` refuses it otherwise. Notes alone need no check.
- **Heavy jobs take turns,** tests too. As soon as an agent or a second session is at work, everything over a few seconds goes through `npm run turn -- <command>`, one step at a time; the queue is the same for all working copies. Several helpers rendering at once once pushed the laptop's load to 430, and on 26 December 2026 five agents that only ran their tests pushed it to 325. On 24 December 2026 it crashed with a processor error while the check was running, so the check does one thing after the other.
