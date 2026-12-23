---
paths:
  - "src/game/{menus,settings,atlas,bay,title,hud,pad,input,keys,touch,dom,choices,audio,music}.js"
  - "src/{keep,offline,screen,main}.js"
  - "public/sw.js"
  - "tools/single-file.mjs"
  - "index.html"
---

# Menus, controls, sound and offline play: easy to get wrong

- **Controller buttons must be read on every frame, in every screen.** If the page stops asking, Android takes circle as "back" and leaves the game. New buttons and choices in the menus need nothing extra: `src/game/menus.js` finds them by where they are on the screen, for keys and for the controller.
- **Full screen and sound start only inside a tap, a click or a button press,** and asking for full screen uses that tap up. Buttons that need the tap for something else, such as installing, carry `data-raw`.
- **Another graphics level reloads the page, and so does another part of the city:** `baton` in `src/keep.js` carries over what the player was doing.
- **The game opens in the area played last.**
- **The one-file version** opens from storage (`content://`), where module workers do not start and the address must not change. `tools/single-file.mjs` hands the files to the game; anything new that loads a file must go through `fetch`, an image `src` or `Worker`.
- **Music does not pass through the compressor of the engine,** which would make it pump. A page that nobody sees is silent.
