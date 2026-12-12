# Sector 5 (5 o'clock) — Train Station: "Rail Valley"

**You own**: `src/world/sectors/biomes/station.ts`, `src/world/sectors/StationSector.tsx`,
`src/world/places/Station.tsx`, new files under `src/world/sectors/station/`.
**Shoot as**: `--part 5`. **Neighbours**: 4 o'clock Lantern Woods (counter-clockwise, negative off),
6 o'clock Hollyberry Village / spawn (clockwise, positive off).

## Identity
A working railway landscape with an old mining foothill: tracks with sleepers and ballast sweeping on
embankments and through a cutting, a stone viaduct over a gully, a freight yard with sidings and wagons, a
water tower and coal stage, a turntable and engine shed, telegraph poles with sagging wires, semaphore
signals, level crossings, a tunnel portal in the hills, and a mine with a headframe, ore carts on narrow-gauge
rails and slag heaps. Industrial but storybook-charming.

Palette: ballast grey-brown `#6d655c`, soot `#2e2b2b`, rust `#9a4b2e`, brick `#a04a3a`, coal `#1d1d22`,
rolling stock deep green `#2e5b45` / maroon `#6e2430` / mustard `#c79a2e`, steel `#8a8f98`, signal glows
red `#ff4030` / green `#40ff70`, sooty snow `#e8e6e3`, sleeper wood `#5a4636`.

## Terrain (biome)
- **The main line**: plan a rail polyline first (keep it in a module so both terrain and props use it):
  from a **tunnel portal** in the hills (r ≈ 575, off ≈ +6°) it curves down through the sector on an
  embankment, crosses the **gully** on the viaduct (r ≈ 430), reaches the **station** (the POI at r 330 —
  align with its platform track, you own both), continues inward and swings to the side into a **freight
  yard** (r 170–240, off −4…−11°) ending at buffer stops. A **branch** climbs to the mine (r 470–530,
  off −9°). The terrain follows: smooth embankment ridges (2–3 m) and a cutting through a hill; grades gentle.
- **The gully**: a ravine 7–9 m deep, 20–30 m wide (r 410–450), walkable sides ≤ 30° on at least one route.
- Slag heaps (conical 6–10 m) and spoil near the mine; a level yard area.
- Colour: ballast grey-brown under tracks (you'll lay `groundStrip` ballast too), sooty grey snow near
  tracks and the yard, coal-dark patches by the coal stage, cleaner snow elsewhere.
- Forest: shared `pines` ≈ 0.3 (0 on tracks/yard); `rocks` 0.5; add your own birch copses and scrub.

## Landmarks
1. **The stone viaduct**: 5–6 arches, ~12 m tall, carrying the line over the gully (walk under it).
2. **The tunnel portal** in the hillside: a stone face with voussoirs and a dark mouth, a lamp.
3. **Water tower + coal stage** beside the line.
4. **Turntable + roundhouse** engine shed (open stalls, one showing an engine) in the yard.
5. **The mine**: a tall headframe with a wheel, an ore bin/tipple, a winding house with a smoking stack.
6. **A freight train** standing on a siding: snowplough engine + 4–6 wagons (boxcars, hoppers, a flatcar
   with logs, a caboose).

## Prop families
Track (rails + sleepers, instanced along the polyline) and ballast strips; telegraph poles along the line
with wires (thin sagging lines); semaphore signals with glowing lamps; level-crossing gates and X-signs;
buffer stops; switch levers; platform lamps; crates and barrels; coal piles; sleeper stacks; handcars;
freight wagons; a signal box (small elevated cabin, glowing windows); workers' cabins with stovepipes;
a mailbag hook; milk churns; a sand tower; narrow-gauge ore carts; slag heaps; wooden fences; warning signs;
a water crane.

## Vignettes
A derailed wagon with spilled coal; a campfire under the viaduct (barrel fire, bedroll, tin cup); a lineman's
hut with smoke and a lantern; a dog asleep by the signal box; a snowed-in handcar on a siding; a lost suitcase
on a bench by a crossing; a toolbox and a jack beside a broken rail section.

## Critters
Crows on the telegraph wires (`air-` but perched; some flap off occasionally), a station cat, pigeons on
the roundhouse roof, rabbits near the embankments. Optional: a small handcar or wagon that rolls slowly
back and forth on a siding.

## Backdrop (r 552–860)
The line vanishes into the tunnel; above it on the hills a second high trestle, mine headframes and spoil
heaps, a chimney with smoke, telegraph poles marching over the ridge.

## POI: `places/Station.tsx` (Train Station)
Grow it: platform(s) with a canopy, the station building with a clock tower, the steam train (engine +
3 carriages, glowing windows, steam), ticket office, waiting room glow, luggage carts, a water crane, a
signal gantry, a footbridge over the tracks. Keep spot ids `luggage-cart`, `cab` (verify with `--spots`).

## Border notes
Toward 4: birch scrub and the edge of the old forest. Toward 6: the village's picket fences and a level
crossing toward the cottages.
