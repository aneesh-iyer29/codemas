# Sector 3 (3 o'clock) — Ski Lodge: "Alpine Ski Slopes"

**You own**: `src/world/sectors/biomes/ski.ts`, `src/world/sectors/SkiSector.tsx`,
`src/world/places/SkiLodge.tsx`, new files under `src/world/sectors/ski/`.
**Shoot as**: `--part 3`. **Neighbours**: 2 o'clock Riverlands farmstead (counter-clockwise, negative off),
4 o'clock Lantern Woods ancient forest (clockwise, positive off).

## Identity
A ski resort hillside (no people): groomed pistes with corduroy lines, a mogul run, slalom gates, a
chairlift climbing to a summit station, a T-bar, a ski jump, a snow park, snow cannons, orange safety nets,
piste markers, alpine huts, dark fir glades. **The highest-relief sector**: the land climbs toward the
outer edge. Crisp, bright, sporty.

Palette: groomed white `#fbfcff`, corduroy streaks `#e4eaf5`, piste markers blue `#2a6fd6` / red
`#d63a3a` / black `#222226`, safety orange `#ff7a1a`, lift steel `#6b7280`, fir dark `#1f3b30`, hut wood
`#7a4a2c` with green shutters `#2f6b4a`, rock `#7c7f88`.

## Terrain (biome)
- Flat-ish near the clearing and around the lodge; from r ≈ 360 outward the slope rises steadily to ≈ +30 m
  at r 552 (8–20° on pistes), with ridges between runs and a bowl; off-piste ridges up to ~30°, never > 40°.
- A **mogul field** on one run (bumps 0.6–1 m on a 3.5 m grid, only on that run's strip).
- A **snow park** terrain: a half-pipe trench (walkable ends) and kicker mounds.
- Keep the spoke path (off = 0, r 96–312) gentle: the slopes are beyond the lodge and to the sides.
- Colour: pistes as long smooth bands of brighter bluish-white with faint corduroy streaks (stripes along
  the fall line), powder off-piste pure white, darker blue-grey snow in fir glades, grey rock bands on ridges.
- Forest: `pines` via function: 0 on pistes, ~0.7 in glades between runs; `pineTint` slightly darker/bluer.
  Add your own alpine firs (taller, narrower than the shared pines) in the glades.

## Landmarks
1. **The chairlift**: 8–10 lattice towers from the lodge's base station (the POI) up the slope to a **summit
   station** at r ≈ 540 (+30 m); double cables with chairs hanging — some chairs moving slowly along.
2. **The ski jump**: a big timber/steel in-run on a side slope (off ≈ −10°, r ≈ 430), judges' tower,
   landing hill with distance lines.
3. **The summit station hut** with a sun deck, a giant thermometer, a peak sign and a viewing telescope.
4. **The snow park**: rails, boxes, kickers, half-pipe, a banner arch.
5. **A snow-groomer machine** (piste basher) parked mid-slope with its blade down.
6. **Avalanche fences** in rows on the steepest ridge.

## Prop families
Piste marker poles (instanced along each run, coloured by difficulty); slalom gates (red/blue flag pairs);
snow cannons on stands (with a soft spray plume); orange safety nets along run edges; run signposts with
names and difficulty symbols; ski racks with skis; snowboards stuck in the snow; benches; trail map boards;
lift towers and chairs; a T-bar line; alpine firs; rock outcrops; snow fences; emergency toboggan boxes;
rope lines with flags; wind socks; picnic tables; avalanche warning signs; a first-aid hut; snow cats.

## Vignettes
A ski-school area with mini gates, cones and a magic-carpet conveyor; a yard-sale crash (skis, poles,
goggles scattered in a mogul); an igloo with a lantern; a fondue picnic table with a red-checked cloth;
a St. Bernard with a barrel collar by the first-aid hut; a lost glove on a lift tower; a snowman wearing
goggles; a kicker built by hand with a shovel stuck in it.

## Critters
Ibex/mountain goats on rocky ridges (idle head bob), ravens circling (`air-`), the St. Bernard (tail wag),
a snow hare darting in the glade.

## Backdrop (r 552–860)
The pistes continue up the hills (groomed bands, more lift towers climbing to a far ridge), higher craggy
peaks, a gondola line rising into the hills. From the clearing the sector must read as a ski mountain.

## POI: `places/SkiLodge.tsx` (Ski Lodge)
Grow it: a bigger timber lodge with a wraparound deck and fire pit, the chairlift base station (where your
chairlift starts — align it), a ticket booth, ski rental shed, racks, benches, lamps, a snowcat garage.
Keep spot ids `chair`, `ski-rack`, `deck` (verify with `--spots`).

## Border notes
Toward 2: the slope base flattens into farm fields with a hedge; toward 4: fir glades thicken into the
ancient forest.
