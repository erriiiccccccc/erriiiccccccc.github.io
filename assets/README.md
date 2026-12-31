# The world: editing it, and getting it into the game

## The three files

| Path | What it is |
|------|------------|
| `assets/source/world.blend` | **The world you edit**, in Blender. Not in git (it is big, and the repo is public). |
| `assets/source/world.glb` | The export of that file. Made by `npm run world`. Not in git. |
| `public/world.glb` | The compressed copy the site loads. Made by `npm run world`. In git. |
| `public/world-map.webp`, `src/data/worldMap.json` | The flat map of the planet on the Island Map screen, and where each island sits on it. Drawn from the Blender file by `npm run world` (or on its own, in about a minute: `npm run world:map`). It keeps the same way up each time; `npm run world:map -- replan` lets it choose again. In git. |

`assets/source/world.before-cleanup.glb` is the world as it was before the December 2026 tidy-up, kept as a way back.

## After any change in Blender

Save the .blend, then:

```bash
npm run world
```

That exports the world, checks every name (it stops and tells you if something has no place), and compresses it into `public/world.glb`. The compression takes seconds. The first time, or after any picture on a prop changes, it takes 12 to 20 minutes, nearly all of it packing those pictures; each packed one is then kept in `assets/source/.ktx-cache/` (not in git) and used again. It then redraws the Island Map's flat map of the planet, so an island you moved shows where it now is. Last, because the loading screen flies toward a photo of the planet, it retakes that photo (`public/loader-planet.webp`).

The photo also goes stale when the game's own props change (the Jukebox, the Doodle Wall, anyone's size). `npm test` takes a fresh one and fails if the saved one no longer matches. To retake it by hand: `npm run capture:loader` (it starts its own dev server).

## How the world is laid out

Open the .blend and the outliner shows one collection per place:

| Collection | What is in it |
|------------|---------------|
| `planet` | `planet:sea` (the water) and `planet:core` (a plain ball under it, never seen) |
| `meadow` | `meadow:island`, `meadow:telescope`, `meadow:dock` (it stands in the water, but it is Meadow's) |
| `lava` | `lava:island` |
| `desert` | `desert:island`, `big_rock_1` to `6`, `cactus_1` to `3`, `rock_group_1` and `2`, `signpost`, `skull`, `tent`, `tumbleweed_1` to `5` |
| `arctic` | `arctic:island`, `igloo`, six trees (`snow_tree_1`, `2`, `3`, `6`, `7`, `8`), `fox_1` to `7`, `polar_bear`, `snowman`, `chair`, `fishing_bucket`, `fishing_rod` |
| `mountain` | `mountain:island` |
| `pirate` | `pirate:ship` (the ship is the island), `pirate:sail_1` to `_3`, `pirate:flag`, `pirate:cargo` (her barrels and crates), `pirate:rigging` (the ropes from her masts) |
| `sea` | Afloat, belonging to no island: `cruise_ship`, `fishing_boat`, `jetski_1` and `2`, `orca`, `iceberg_1` to `3` |

The Jukebox, the Doodle Wall, Hui Sin, her photo and Lucky are not in this file. The game builds them and stands them on the ground it finds (`src/main.js`).

## The rules that keep it working

1. **Every object is named `<place>:<item>`**, for example `arctic:igloo`. The place is one of `meadow`, `lava`, `desert`, `arctic`, `mountain`, `pirate`, `sea`, `planet`. The game reads the place from the name: a prop named `desert:...` lights up when you step onto Desert, and anything named `sea:...` belongs to no island and keeps its own light. Put a new prop in the matching collection too, so the outliner stays honest.
2. **The game looks these up by name, so do not rename them:** the six grounds (`meadow:island`, `lava:island`, `desert:island`, `arctic:island`, `mountain:island`, `pirate:ship`), `planet:sea`, `meadow:telescope` (the Doodle Wall is only built when it is there, but it can be moved freely: the Doodle Wall and the Jukebox stand at their own fixed spot, `MEADOW_ANCHOR` in `src/main.js`) and `arctic:igloo` (Hui Sin stands in front of its door, placed so the camera that talks to her has the trees, the snowman, the chair and the igloo behind her: move any of those and look at her screen again).
3. **The planet's centre is 0,0,0** and stays there. The islands and the sea have their origin at that centre, so rotating an island about its origin slides it round the planet.
4. **Each prop is one object**: origin at its foot, Z pointing up out of the ground, scale 1. To move one, grab it and slide it along the ground; to turn it, rotate about its own Z. Copies of a prop (the trees, the tumbleweeds, the jetskis, four of the foxes) share one mesh, so editing one edits them all.
5. **The planet is always shown at the same size and place** (`WORLD_SCALE` and `WORLD_OFFSET` in `src/main.js`). A tall new prop or a boat moved far out no longer shifts or shrinks everything, which it used to.
6. **The order you walk the islands is written down** (`WALK_ORDER` in `src/main.js`), not worked out from where they are.

## What he can walk on

The game decides this from the name alone (`KINDS` in `src/character/Footing.js`); nothing needs setting in Blender.

- **Ground** (he walks on it): the six islands, `pirate:ship`, `meadow:dock`, the sea. Slopes up to 50 degrees are walked, an edge up to 0.25 is stepped, anything steeper or taller stops him. Narrow gaps (between the dock's planks) are closed.
- **Walked through**: the Pirate Ship's sails, flag, barrels, crates and ropes, the tumbleweeds, `desert:skull`, `desert:rock_group_*`, `desert:big_rock_4` to `_6`, the foxes, `arctic:snowman`, `arctic:chair`, `arctic:fishing_bucket`, `arctic:fishing_rod`.
- **Solid** (a wall): everything else, and **anything new you add**. To let him through a new prop, add its name to `KINDS`. He is felt as a whole body, not a point: anything he ends up inside pushes him back out the short way, so a gap narrower than he is (about 0.45) is closed. Leave a full step (0.6 or more) between props he should walk between.
- **Climbed**: `pirate:ship`, and `meadow:dock` from the water (`CLIMB` in the same file). Walk into it and he goes up.

Eric is 1.65 units tall in the game (`src/character/size.js`: 75% of the 2.2 he was made at; Hui Sin, Lucky, the Jukebox, the Doodle Wall and the photo follow the same number). For scale: a tree is 2.15, the igloo 2.1, the tent 2.0, the snowman 1.2, a fox 0.45. `scripts/world/sizes.py` is the record of the props that were made bigger on 23 Dec 2026, and `scripts/world/igloo.py` of the igloo (1.5 times the size, with its doorway rebuilt as a tunnel of snow blocks).

## What moves on the sea

Everything named `sea:...` moves once the world opens (`src/scene/Afloat.js`). He is pushed aside by whatever sails or swims into him, because walls are felt where they are each frame.

- **`sea:cruise_ship`** sails a closed loop round the planet, about three minutes a lap. The loop is a list of directions in `src/data/seaRoutes.js` (`CRUISE_ROUTE`), drawn by hand through the open water between the islands: at least 1.3 units of sea either side, no turn tighter than 2.4. Her place in the Blender file no longer decides where she starts: she is set at the head of the loop while the world loads. Her bow is her own +Z.
- **`sea:orca`** swims a lane there and back (`ORCA_LANE`, same file), rolling at the surface, leaping once on each length, and turning round under water where nobody sees it. It is 4.9 long, too long to circle in any pocket of this sea, which is why it has a lane and not a loop.
- **`sea:fishing_boat`** and the jet skis rock where they are.
- **The icebergs sail out and wander.** They are drawn hard against Arctic's shore, where there is no room to move. When the world opens the game looks for open water near each one (no island, no boat, clear of the liner's loop and the orca's lane, open all the way out to it), shares it out so no two can meet, and over the first half minute each sails out to its own patch and wanders slowly about in it, rocking and turning (`giveRoom` in `Afloat.js`). One with no open water near it only rocks. Move an island or an iceberg in Blender and they find their water again by themselves.
- **The sea is not a ball.** Its surface is anything from 9.7 to 12.9 from the centre, so heights are read off `planet:sea` itself, never assumed.
- **If an island moves or grows**, the loop or the lane may now cross land. Both are only lists of points: redraw them through open water (a route crosses land if any point of it is nearer than a ship's half-width to anything that is not `planet:sea`).
- **The Island Map's picture** (`public/world-map.webp`) is drawn from the Blender file, so it shows the cruise ship parked where the file has her.

Also on the sea, built by the game and not in the world file: the rings his steps leave on the water (`src/scene/Ripples.js`) and, now and then, one bottle with a note in it (`src/scene/Bottle.js`; the notes are `src/data/bottleNotes.js`).

## The Pirate Ship

The ship is one mesh, `pirate:ship`, with one painted picture for all of it. On 24 Dec 2026 `scripts/world/ship.py` made her about a third wider and a fifth longer (no taller), took off her black sails and skull flags, and hung plain sheets in their place as objects of their own: `pirate:sail_1` to `pirate:sail_3` (biggest first) and `pirate:flag` at the mainmast top. Run it with `-- look <folder>` to see pictures without saving, `-- save` to save (it keeps `world.before-ship.blend`).

What the game does with her (`src/scene/PirateShip.js`):

- **Her own frame is worked out from her shape** (the keel is her longest way, the bow her narrow end), so she can be moved or turned in Blender freely.
- **Every `pirate:` object rocks together**, a degree or two, about her waterline. A new prop on her deck only has to be named `pirate:...` to rock with her.
- **With him aboard she rocks like a boat with someone on her** (`ABOARD` in `PirateShip.js`): about four degrees, a little quicker, leaning toward the side he stands on, and rings open on the water along her hull each time a side comes down. It eases in as he steps on and dies away after he leaves.
- **The sheets are only markers.** The export thins meshes and drops their picture coordinates, so the game lays each sheet again as an even grid between its four corners. Keep a sheet a plain four-cornered shape; how many faces it has does not matter. The flag is drawn twice as long as it is tall from its mast edge, whatever its length in the file.
- **What is on the cloth** (`src/scene/Cloth.js`): the photos in `public/pirate/` on the main and mizzen sails (`SAIL_PRINTS` in `PirateShip.js` says which goes where; crop a new photo to the sail's shape, 1.35 wide to 1 tall for the main, 1.13 to 1 for the mizzen), a compass rose drawn in code on the top sail, and the Jalur Gemilang on the flag. A sail reads the right way round from both sides.
- **He walks through cloth, and through the small things on her deck** (`sail`, `flag`, `cargo` and `rigging` in `src/character/Footing.js`): her deck is too small to walk round barrels. `scripts/world/cargo.py` (24 Dec 2026, run the same way as `ship.py`) cut the five barrels and four crates out of `pirate:ship` as `pirate:cargo`, and the four ropes from her masts as `pirate:rigging`. The masts, yards, rails, stairs, wheel and guns are still part of the ship and stop him. To make something else on her walked through, cut it out as an object of its own and name it `pirate:cargo_2`.
- **Built by the game, not in the file:** the cannon at her starboard rail (`src/scene/Cannon.js`; F fires one of the twenty-two shows in `src/scene/fireworkShows.js`, which also holds their four tiers and the odds; drawn by `Fireworks.js`; the two guns in her starboard hull fire with it in the big shows: `src/scene/Broadside.js` finds their mouths on her mesh, so keep them poking out of the hull if she is remodelled), and the dolphins that leap alongside (`src/scene/Dolphins.js`). To drop a firework show, delete it from `SHOWS`.
- **The cruise ship passes 1.7 ahead of her bowsprit.** If she is moved or lengthened again, check `CRUISE_ROUTE` against her.

## Arctic, alive

All of this is done by the game to what is in the file; nothing new is in the world file.

- **Every island has its own weather while he is on it** (`src/scene/Weather.js`, one recipe per island in `WEATHER`; what has a shape is painted in code by `src/scene/weatherSheet.js`): dandelion seeds, leaves, fireflies and a few butterflies on Meadow, embers, ash and burning scraps on Lava, sand blown in ribbons on Desert, snow on Arctic, a wind on Mountain (pale ribbons, thin cloud, fine snow blown into streaks), a light sea rain round the Pirate Ship. `count` is how much of it there is. It fades in when he steps on and out when he leaves, on a wind that gusts and veers. Arctic's hands over to Hui Sin's own snowfall while her stage is open. Off with reduced motion.
- **The bear's face is painted on him** (`scripts/world/bear.py`): nose, eyes, ears and mouth are a colour attribute on his one mesh, because the game bends one mesh with one material. Keep it that way if you change him.
- **The phone box on Desert is built by the game** (`src/scene/PhoneBox.js`; the model by `scripts/props/phonebox.py`). It stands on the level shelf west of the signpost, and `desert:rock_group_2`, nearly buried right there, is hidden by the game.

- **The foxes and the bear move** (`src/scene/Critters.js`). Each is still one mesh with no bones. The game reads its shape once (the line from its hind feet to its front feet, its head as the highest end, its four legs, head and tail) and bends it about soft joints each frame. So a new or moved `arctic:fox_N` or `arctic:polar_bear` works on its own, as long as it is **modelled standing on four legs, its feet at its lowest points and its head its highest**. A fox or bear modelled sitting or lying would be read wrongly.
  - Foxes sit or stand, watch him when he is near, trot a few steps off if he sprints at one or walks right into it, and wander home when he has gone. They only run onto snow.
  - The bear starts asleep, breathes, lifts its head when he comes near, and between naps licks a paw, sits and looks about, or stands and noses the snow. It is still solid: it never leaves its spot.
  - They hold still when he has been off Arctic for a while, and with reduced motion they only change pose.
- **The igloo's doorway glows** (`src/scene/Hearth.js`). The game finds the small dark panel inside the tunnel (the part of `arctic:igloo` whose material name has "dark" in it), paints firelight on it and puts a warm light at the tunnel's mouth. Keep that panel a separate, dark-material piece of the igloo, or the doorway stays dark (the game says so in the console and carries on).
- **Snow keeps prints** (`src/scene/Snowprints.js`): his boots and Lucky's paws, on Arctic's ground only, gone in half a minute (`PRINT_LIFE`).
- **There is room between the trees.** `scripts/world/clearing.py` (24 Dec 2026, run the same way as `ship.py`) took out the two in the middle of the clump and slid the other six apart. Moving one in Blender: keep 0.30 between the middles of two trees, or 0.20 from a tree's middle to anything else solid, or Eric gets stuck.
- **Lucky's tricks** (`src/scene/LuckyTricks.js`, and the poses in `Lucky.js`): once he follows and sits, F pats him anywhere. On snow he sometimes digs up a snowball and brings it back.
- **The sky thinks with her** (`skyThinks` in `src/islands/arcticStage.js`): the aurora swells while Hui Sin is working on an answer.

## Meadow, Lava and Mountain, alive (25 Dec 2026)

Built by the game on top of the world file, like Arctic's. Nothing new is in the world file, but each of these stands at a spot written in `src/main.js`, so after reshaping one of these islands in Blender, walk it once.

- **Meadow's grass, flowers, butterflies and fireflies** (`src/scene/MeadowLife.js`) grow on every upward face of `meadow:island`, short inside the Jukebox's and the Doodle Wall's circles and not at all under the telescope's legs. They follow the ground wherever it is.
- **The signpost on Meadow** (`src/scene/Waypost.js`) stands at `MEADOW_AT.signpost`, a few steps from where he lands. Its arms point along the real way to walk to each island, worked out from where the islands are, so moving an island moves its arm.
- **Where Meadow's built things stand**: one table, `MEADOW_AT` in `src/main.js`, in paces east and north of the island's middle: the Jukebox, the Doodle Wall, the signpost, the Typing Desk, the tree and swing, the hoop, the badminton court. The grass is smaller than the island's own mesh (a pale plate runs on past it), so look at a top-down picture before putting anything near an edge.
- **The tree and its swing** (`src/scene/SwingTree.js`), **the basketball hoop** (`src/scene/Hoop.js`, its two hands are `src/scene/Hand.js`) and **the badminton court** (`src/scene/Rally.js`) are built in code. The swing swings by itself: nothing is pressed there. The hoop has no court under it, only the hoop; the badminton court is a few lines painted by hand onto the ground (`src/scene/courtKit.js`), so they follow it. Nothing at either stops him.
- **The telescope** is still `meadow:telescope`. F there opens the sky (`src/scene/StarGuide.js`), which is a scene of its own: nothing in the world file is in it.
- **Mountain's cairns and summit pole** (`src/scene/MountainTrail.js`): the trail is `TRAIL` and the pole is at `SUMMIT_AT`, both in paces east and north of the island's middle. Each cairn drops onto whatever ground is under it. If the terraces change, check that the trail still runs where he can walk.
- **Mountain's camp, flags and goat** (`src/scene/BaseCamp.js`, `PrayerFlags.js`, `Goat.js`): one table, `MOUNTAIN_AT` in `src/main.js`. The camp is in paces like the rest. What stands on the summit is placed from the pole instead, by how far and which way (0 is east, 90 north), because the top is small and not a clean disc: it is flat to about two units on the east and south, but the trail's last ledge cuts in on the north-west, 0.7 lower. The goat's crags are places along the trail. The flag turns on its pole to lie across the screen of whoever raises it.
- **Lava's crater, river and columns** (`src/scene/LavaWorks.js`): `CRATER_AT`, `LAVA_RIVER`, `LAVA_MOUTH` and `BASALT_PATH`, in the same paces. The river is laid on the ground and runs off the island's south edge into the sea; he crosses it at its three sets of stepping stones (`LAVA_CROSSINGS`, `src/scene/LavaStones.js`: each stone sits on the ground under it, sinks a little and lights under his feet) and nowhere else. The volcano spills a second time on its seaward side (`LAVA_SPILL`, `src/scene/LavaFall.js`): out along a spur of rock and off its lip into the sea, because the island's own shore is nowhere a pace above the water. If the island's plate changes, check the river still reaches the sea, the stones still sit in the flow, and the fall still lands in the water and not on the shore.
- **Lava's forge, hot spring, obsidian and stone** (`src/scene/Forge.js`, `Lagoon.js`, `Obsidian.js`, `CoolStone.js`): one table, `LAVA_AT` in `src/main.js`, in the same paces: where the forge stands and which way its front faces (the far bank is only two and a half paces wide: the walk map shows what is left to walk on), the hot spring and the side its planks come in from, each spray of obsidian with its size, and `lands`, the open spots a thrown stone may come down on (keep them clear of anything built). The hot spring's water is level and the field under it is not, so it stands in a bank of rock that the game builds down to whatever ground is there; where that bank is high he cannot walk through it. The forge and the stone speak in a bubble (`src/ui/WorldLine.js`); their lines are `src/data/lavaLines.js`. Look at any of them alone: `scripts/props/viewer.html?prop=forge` (`lagoon`, `obsidian`).
- **Desert's sand keeps prints** the way Arctic's snow does (`src/scene/Snowprints.js`, a second one in sand colour).

## Island ground

Each island is its flat plates plus banks: every open edge of a plate eases down to the plate below it, or into the sea, in the island's own material. There are no walls. If you reshape an island's plates and want the banks made again, the code that makes them is `scripts/world/islands.py`, run by `scripts/world/build.py`.

`scripts/world/build.py` is the one-off that turned the old export (428 loose parts, 2.5 million triangles) into this file (58 objects, 119,000 triangles). It starts from `world.before-cleanup.glb` and overwrites nothing you have edited unless you point it at your file, so only run it to start over from the old world:

```bash
blender -b -P scripts/world/build.py -- assets/source/world.before-cleanup.glb out/world.blend out/world.glb out/report.json
```

## Compression presets

`npm run world` uses `small`, the one the site has always shipped. `npm run world -- fidelity` or `-- balanced` keep more detail for a bigger download.

| Preset | Simplify | Picture size | For |
|--------|----------|--------------|-----|
| `fidelity` | off | 2048 | Best looks |
| `balanced` | keeps about 75% | 1536 | In between |
| `small` | keeps about 55% | 1024 | Smallest download (shipped) |

Every preset keeps object names and the scene tree (no flatten, no join), packs pictures as KTX2 (needs `public/basis/`) and geometry as Meshopt (needs `MeshoptDecoder` in `main.js`).

The compressor moves each object's origin to the middle of its mesh, so the game never reads an origin from the world file: it measures boxes.

## If something breaks after a new world

- `npm run world` stops with "no place in the name": an object is not named `<place>:<item>`.
- An island does not light up or cannot be warped to: its ground was renamed (rule 2).
- The Doodle Wall or Hui Sin is missing: `meadow:telescope` or `arctic:igloo` was renamed or deleted.
- A prop stays bright on a sleeping island: its name has the wrong place.
- Pink or missing pictures: `public/basis/` is missing.
- The loading screen shows the old planet, then jumps: the photo is stale. `npm run test:loader` says so; `npm run capture:loader` retakes it.
