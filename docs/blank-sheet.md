# From a blank sheet: a photorealistic Pune on any device

**A brainstorm of 26 December 2026. Nothing here is agreed or planned.** The user asked: if there were no restrictions apart from running in a browser on very different devices, how would one design the game for photorealistic quality, and keep as much of it as possible on weak ones? The agreed work on the picture is on the cards #79, #81 and #95.

## The idea in one sentence

**Film the city once on a strong computer, and let every device play it back.** At night after rain, with lamps that never move, nearly all light is the same every evening. It can be worked out ahead as exactly as in a film. The device then only draws what moves and looks up the rest. A weak device looks up a smaller copy of the same light, not a poorer light.

## What a phone racing game of 2012 teaches

The user remembers one that looked superb on a phone of 2013. Its developers never published how it was drawn, as far as could be found. What reviews and a tool that opens its files show:

- **No open city.** A handful of tracks, driven again in other directions, on wide and gentle roads.
- **The effort went where the eye is:** the car, reflections on it, and streets that always look wet. One review calls the cars almost photorealistic, another the backgrounds "mostly flat polygons with bland textures".
- **Coloured haze, a painted sky and blur at the edges** at speed.
- **It was not smooth everywhere.** One review complained about the frame rate on a large tablet of the time.
- **No sign of filmed or prerendered surroundings, nor of parallax tricks.** The files have room for a sky dome, for a colour at every corner of a model, for several pictures on one surface, and for haze. That fits light baked in ahead, the usual way at the time, but it does not prove it.

| On paper | Phone of 2013 | Galaxy Tab S6 | |
| --- | --- | --- | --- |
| Graphics chip | 12.8 GFLOPS | 898.5 GFLOPS | 70 times |
| Memory traffic | 2.7 GB/s | 34.1 GB/s | 13 times |
| Dots of the screen | 0.52 million | 4.1 million | 8 times |
| **Arithmetic for each dot** | | | **9 times** |
| **Memory traffic for each dot** | | | **1.6 times** |

So the tablet is not weak. It has nine times the arithmetic for every dot of a much larger screen. **What has hardly grown is how much memory a dot may read.** A design for all devices works out much ahead and reads little.

## Where today's game spends its work

Counted in a copy of the game at four places (Nal Stop, FC Road, Balgandharva, Vanaz), from behind the car:

- **52 to 62 % of all triangles lie more than 80 m away,** 260,000 to 580,000 of them.
- With everything beyond 80 m left out, only **1 to 3 % of the picture** changes visibly. Another 16 % or so differs by an even speckle over the whole picture, too faint to see.
- The wet road draws the city a second time.

Counted on a laptop, in still pictures. What it saves in time has not been measured.

## The design

### 1. The city by distance

| | How it is drawn |
| --- | --- |
| **Up to 25 m** | Real shapes and materials from photographs: kerbs, paving, shutters, bark. The only place where fine detail is worth its price |
| **25 to 80 m** | The same houses, simpler, with their finished light |
| **80 m to the horizon** | Each square of 128 m is one simple shell of some hundred triangles with **one picture of itself**, taken ahead with all lamps and windows. About 20 draws instead of half the city. It should also hold up from flyovers and bridges, unlike a flat backdrop, and since the picture is averaged properly, far windows stop flickering |
| **Sky** | A painted dome with the glow of the city |

### 2. Light

- Traced ahead with many bounces, on streets every 10 cm. Today it is worked out in blocks of half a metre.
- Kept apart from the colour of the surface, so that headlamps still work on it.
- Lamps that can be knocked over, and signals, keep a layer of their own that can be switched off.
- Cars and people take their light from points every few metres along the street, from the same calculation. Each vehicle brings a soft shadow for the ground below it, also made ahead.

### 3. The wet road

The most important surface. The camera is always a metre or two above a street, so what the road mirrors can be photographed ahead, every 5 m along it. Live on top: lamps as long streaks, as today, and on strong devices the vehicles nearby.

### 4. The camera

People compare with photos and videos, not with the real street. So the picture should be that of a good camera at night: exposure that adjusts, glow around lamps, a little grain, blur from movement. All lamps are known, so their glow can be drawn from the list instead of being searched for in the finished picture.

### 5. The engine

- One small renderer made for this city: three or four materials, squares prepared once, about 80 draws instead of 300. Traffic and physics beside the page, not on it.
- WebGPU throughout. Its compatibility mode also reaches older phones, on Android first, so there would be no second way of drawing. A browser without WebGPU would be left out.
- On weak devices the materials give out finished colours in one go. That saves the most memory traffic, and edges come out smooth by themselves.
- How many dots: the formula on #81.

## The same city on every device

| | Weak phone | Tablet of 2019 | Phone of today | Computer |
| --- | --- | --- | --- | --- |
| Pictures a second | 30 | 30 | 60 | 60 or more |
| Light on the street, every | 40 cm | 20 cm | 10 cm | 10 cm |
| Mirrored in the road | street, lamps | street, lamps | and vehicles nearby | and all vehicles |
| Shadows from headlamps | no | own car | own car | all nearby |
| Moving things nearby | 15 | 25 | 50 | 100 |

**Never given up:** colours, the light of the lamps, the wet road, the boards, the shape of the city. A weak device shows a smaller print of the same photograph.

**Goals, still to be proved:** on the tablet 16 ms of graphics at 1280 x 800, where it would need about 44 today, and 8 ms of processor instead of 30. On the phone every dot of the screen in 10 ms.

## What it would cost

- **Download.** By a rough estimate 5 to 6 MB for each kilometre of street at the finest, or some 260 MB for Deccan and Karve Road alone. The whole game has 94 MB today. It would have to arrive while driving, and the single file for tablets could hold only a small print.
- **Times of day (#18)** need a whole set of light for each. Evening and night, yes. A sun that moves, no.
- **Every change to the city** means working out its light again, though only nearby.
- **It is a second engine,** not a change to this one.
- **People stay the weak spot.** Good from 10 m away and against the light. Close up they would not pass for real.

## Thought about and left out

- **Real streets as clouds of soft dots (Gaussian splats).** The most lifelike of all, since they come from photos. But headlamps do not light them, real brands and faces would be in them, and phones are too slow: a strong phone of 2023 took 34 ms for one million, before any car or wet road. Perhaps later for single trees.
- **Drawing on a server and sending a video.** The same picture everywhere, but steering answers late, every hour costs money, and it needs a network.
- **Tracing light live.** Browsers do not offer the hardware for it, and phones would run hot. Ahead it is free.
- **Building a sharp picture from earlier ones.** About 1 ms on phones by its maker's own figures, but the game did something like it on computers once, and at speed the picture fell apart into dots. An upscaler that looks at one picture only was tried on 25 December and made bulbs and signs crawl.

## How to find out cheaply

**One street, 200 m, complete.** For instance FC Road at Goodluck Chowk: photographed materials, traced light, shells beyond 80 m, a mirror made ahead. Then on phone, tablet and computer, beside a photo from the same spot.

- **Go on** if the tablet holds 30 fps at 1280 x 800 and the user, seeing it for a moment, takes the phone's picture for a video.
- **Stop** if the mirror made ahead looks wrong while driving. It is the riskiest part, because a wet road is what the game lives from.

## What today's game could borrow without a new engine

The user, the same day: what helps the game of today goes into the plan. It is there now, in the comments on #81, #79 and #95, except the last point, which belongs to the third part of step 2. Then the tablet was measured, and the order below turned out wrong: far things cost it only 5 to 11 % of the graphics time, the light of the street lamps 27 to 41 %. So of all this the main idea counts most, light that is worked out ahead.

In the order of what it probably brings:

1. **Shells with pictures for everything beyond 80 m.** Aims at the slow tablet (#95) and at flickering far things (#15, #76).
2. **Finished colours straight from the materials on Light.** Smooth bright edges (#79) and less memory traffic.
3. **Finer light on streets and footpaths** (#12).
4. **A night of photographs in Pune:** wet asphalt, paving, kerbs, shutters, walls, bark. Without faces, number plates or brands. Walls with depth and age made the largest difference in the trial of 25 December, more than light did.
5. **Glow from the list of lamps** instead of from the finished picture.
