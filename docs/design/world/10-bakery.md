# Sector 10 (10 o'clock) — Gingerbread Bakery: "Sugarplum Hollow"

**You own**: `src/world/sectors/biomes/bakery.ts`, `src/world/sectors/BakerySector.tsx`,
`src/world/places/Bakery.tsx`, new files under `src/world/sectors/bakery/`.
**Shoot as**: `--part 10`. **Neighbours**: 9 o'clock Starfall Highlands (counter-clockwise, negative off),
11 o'clock Frost Kingdom glacier (clockwise, positive off).

## Identity
A sweet fairy-tale land where the snow is frosting: gumdrop hills, candy-cane trees and striped poles,
lollipop flowers, peppermint boulders, a frozen chocolate river with wafer bridges, gingerbread cottages
with icing trim, cupcake mounds, rock-candy crystal formations, giant cookies leaning in the snow,
ice-cream-cone trees, marshmallow bushes, sprinkles on frosting. Pastel pink, mint and cream with candy red
and white. Pure delight — but still crafted, not garish.

Palette: frosting white-pink `#fff0f5` / `#ffe0ec`, mint `#b8f0d8`, candy red `#e8344e`, chocolate
`#5a3220` / milk chocolate `#8b5a3c`, gingerbread `#b9773f`, icing white `#fffaf5`, lemon `#ffe27a`,
lilac `#d9b8ff`, sprinkle blue `#8fd3ff`, sugar glow (pastel crystals) `#ffc6f0`.

## Terrain (biome)
- Soft rounded **gumdrop hummocks** (round bumps 3–6 m high, smooth, like dollops), frosting drifts.
- **The chocolate river**: a winding channel ~2 m deep, 8–12 m wide, from a **chocolate falls** in the outer
  hills (r ≈ 560, off −5°) across the sector, under the spoke path (wafer bridge) and fading out near the
  clearing; its frozen surface via `groundStrip` with `flatY`-like level segments in glossy brown.
- Colour: pink-tinged frosting snow with soft patches of mint and cream (big smooth noise), chocolate-brown
  river bed and banks, caramel-gold paths. (Fine sprinkles won't show in ground colour — use tiny instanced
  sprinkles near paths instead.)
- Forest: shared `pines` ≈ 0.1 with a frosted-pink `pineTint` (e.g. `#ffd0e0`); `rocks` 0 (you place
  peppermint and rock-candy boulders).

## Landmarks
1. **The giant cupcake hill** (r ≈ 470, off +5°): a 15–20 m cupcake (fluted wrapper, swirled frosting, a
   cherry on top) — visible from the clearing.
2. **The candy-cane arch**: two huge crossing candy canes framing the spoke path (clearance ≥ 5 m).
3. **The chocolate falls & river** with wafer bridges and gumdrop stepping stones.
4. **The gingerbread village**: 4–6 cottages with icing roofs, gumdrop trims and candy fences.
5. **Rock-candy grotto**: towering pastel sugar crystals (glowing softly) in a cluster.
6. **The giant gumball machine** or a **lollipop grove** of 6–8 m swirl lollipops.

## Prop families
Candy canes (instanced, many sizes; some as trees), lollipops (swirl discs on sticks), gumdrops (coloured
domes with sugar sparkle), peppermint discs and boulders, cupcakes, ice-cream-cone trees, giant cookies
(round, leaning, some with a bite), marshmallows, wafer fences, licorice lamp posts with gumdrop lights,
frosted shrubs with sprinkles, candy corn, chocolate-bar paving (groundStrip), gingerbread-men cookies
stuck in the snow, sugar crystals, macaron stacks, donut rings, sprinkle confetti (tiny instanced near
paths), candy mushrooms, hard-candy pebbles.

## Vignettes
A giant cookie with a bite taken out; a gingerbread house under construction (icing bag, missing wall
panels, scaffolding of pretzel sticks); a tea party table with pastries and teapot; gumdrop stepping stones
across the chocolate river; a wafer sled; a candy-cane fence with a gumdrop gate; a melted-snowman made of
marshmallows.

## Critters
Pink sugar mice (scurry loops), candy-paper butterflies fluttering (`air-butterflies`), sugar songbirds on
lollipops (bob), a gingerbread-cookie robin on a fence.

## Backdrop (r 552–860)
Gumdrop and cupcake mountains with frosting caps on the hills, candy-cane forest silhouettes on the ridge,
the chocolate falls pouring from a gap.

## POI: `places/Bakery.tsx` (Gingerbread Bakery)
Grow it: the gingerbread bakery with an icing roof and a smoking oven chimney, a candy garden, outdoor café
tables with pastries, a giant rolling pin, a candy fence, a delivery sleigh piled with boxes, lamps. Keep
spot ids `oven`, `flour-barrel`, `counter` (verify with `--spots`).

## Border notes
Toward 9: heather and grey tors with the first pink sugar crystals. Toward 11: frosting turns icy blue,
sugar crystals become ice crystals.
