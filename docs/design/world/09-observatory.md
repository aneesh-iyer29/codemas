# Sector 9 (9 o'clock) — Observatory: "Starfall Highlands"

**You own**: `src/world/sectors/biomes/observatory.ts`, `src/world/sectors/ObservatorySector.tsx`,
`src/world/places/Observatory.tsx`, new files under `src/world/sectors/observatory/`.
**Shoot as**: `--part 9`. **Neighbours**: 8 o'clock Frozen Coast (counter-clockwise, negative off),
10 o'clock Sugarplum Hollow candy land (clockwise, positive off).

## Identity
A high, windswept moorland plateau devoted to the sky: rocky granite tors, purple heather showing through
snow, an array of radio-telescope dishes, a meteor crater with glowing star-crystal shards (a fallen star),
a stone circle of **twelve** standing stones aligned like a clock face to the setting sun, a weather station,
sundials and an armillary sphere, stargazing benches, cairn-marked trails, the ruin of an astronomer's tower.
Vast, quiet, otherworldly.

Palette: heather purple `#7b5a8c` / mauve `#a07ab0`, tor granite `#7d7a85`, night indigo `#3b3a6b`,
star-crystal cyan glow `#8ff3ff` / violet glow `#c9a0ff`, brass `#c9a23a`, dish white `#e8ecf2`, snow
`#f2f2fa` with violet shadows, juniper `#3e5a4a`, rowan berries `#c8382e`.

## Terrain (biome)
- A rolling plateau that rises gently (+6–10 m) from the clearing side to the outer reaches, with knolls
  carrying **tors** (you place stacked rounded slabs; bump the terrain under them).
- **The meteor crater** (centre r ≈ 440, off −6°, ~60 m across): raised rim +4 m, floor −3 m, inner slopes
  ≤ 28° all round (walkable, no pit), ejecta mounds outside.
- Dry-stone wall lines and a shallow sunken ring for the stone circle.
- Colour: heather purple patches mixed with snow (noise), grey granite around tors, a darker scorched crater
  floor with violet-blue tints, lighter path lines marked by cairns.
- Forest: shared `pines` ≈ 0.08; `rocks` 0.7 (granite suits it). Add your own wind-twisted junipers and a
  few rowan trees with red berries.

## Landmarks
1. **The fallen star** in the crater: a big cluster of glowing cyan/violet crystals at the crater centre,
   shards scattered around, faint pulsing glow (emissive props; no lights).
2. **The dish array**: 3–5 white radio dishes on mounts (one huge, ~25 m), pointed at the sky, one slowly
   rotating; a control hut with glowing screens; cable trays between them.
3. **The twelve-stone circle** (r ≈ 260, off +8°): 12 standing stones in a ring with a central altar stone
   and a sun-stone notch facing the sunset (north-west).
4. **The astronomer's tower ruin** (r ≈ 380, off +10°): round stone tower with a broken top, window holes,
   a stub of spiral stair.
5. **The armillary sphere**: a giant brass ring sculpture on a plinth by the path.

## Prop families
Tors (stacked rounded boulders), heather tufts (instanced purple), granite boulders, dry-stone walls, cairns
(instanced stacked stones along trails), crystal shards (glow parts), telescopes on tripods, a weather
station (spinning anemometer, instrument box), sundials, star-chart lecterns, benches, cool-blue lamp posts,
constellation signposts, stargazing tents, campfire rings, small telescope dome huts, junipers and rowans,
snow fences, a giant old lens on a stand.

## Vignettes
A stargazing camp (two tents, a telescope, a kettle on a campfire, blankets); a meteorite fragment in its
own mini-crater roped off with a "DO NOT TOUCH" sign; a broken telescope lying in the snow; a star map
painted on a flat rock; a lone chair facing the horizon; a notebook and pencil on a bench.

## Critters
White mountain hares (hop loops), snowy owls perched on tors (head turns), red grouse in the heather, slow
drifting star-motes over the crater (`air-motes`).

## Backdrop (r 552–860)
Craggy tors along the ridge line of the hills, a second smaller dish array far up the slope, cairns on the
skyline.

## POI: `places/Observatory.tsx` (Observatory)
Grow it: the main dome with its telescope (slit open), an annex building, a small planetarium dome, a
telescope platform, outdoor instruments (orrery, sextant on a stand), star-tile paving, lamps. Keep spot
ids `telescope`, `map-drawer`, `tripod` (verify with `--spots`).

## Border notes
Toward 8: the plateau drops to coastal granite and dune grass. Toward 10: heather blushes pinker and the
first sugar crystals appear.
