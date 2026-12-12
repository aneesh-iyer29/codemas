# Sector 11 (11 o'clock) — Ice Castle: "Frost Kingdom"

**You own**: `src/world/sectors/biomes/castle.ts`, `src/world/sectors/CastleSector.tsx`,
`src/world/places/IceCastle.tsx`, new files under `src/world/sectors/castle/`.
**Shoot as**: `--part 11`. **Neighbours**: 10 o'clock Sugarplum Hollow (counter-clockwise, negative off),
12 o'clock Granite Badlands / Mount Rushmore (clockwise, positive off).

## Identity
A crystalline realm of ice approaching a queen's castle: glacier terraces of translucent blue ice, towering
hexagonal ice spires and crystal clusters, a colossal natural ice arch, wind-carved snow ripples (sastrugi),
frost-rimed trees turned white and spiky, ice sculptures, a small ice labyrinth, shallow crevasses with ice
bridges, an avenue of ice pillars with blue-flame braziers, and a pale aurora shimmer. Regal, glittering,
cold.

Palette: glacier blue `#8fd0ec` / deep `#3f8fc6` / cyan `#a8f0ff`, ice white `#f0fbff`, silver `#c8d4e0`,
lilac shadow `#b8a8e8`, aurora green glow `#7fffc0` / violet glow `#b48cff`, royal-blue banners
`#2a4ea8` with silver trim, frost-tree white `#eef6ff`.

## Terrain (biome)
- **Glacier terraces**: broad steps of ice (1.5–3 m risers) with ramps between them, flowing from the outer
  hills toward the clearing.
- **Sastrugi**: low (0.2–0.4 m) wind-ripple ridges in a consistent direction across open snowfields.
- **Crevasses**: 3–5 shallow trenches (1.5–2 m deep, 4–6 m wide, walkable floors, ramps at the ends), a
  couple spanned by ice bridges.
- Ice mounds and a broad open snowfield for the sculpture court.
- Colour: icy blue-white with deeper blues in crevasses and on terrace risers, white wind-polished snow,
  lilac shadow tints in hollows, a faint cyan sheen near crystal fields.
- Forest: shared `pines` ≈ 0.15 with a frosted blue-white `pineTint` (e.g. `#d8ecff`); `rocks` 0.2. Add
  your own rime-frosted white trees (spiky, crystalline).

## Landmarks
1. **The Great Ice Arch** (r ≈ 200): a colossal natural arch of blue ice spanning the spoke path (clearance
   ≥ 8 m), icicles fringing it — the gateway to the kingdom.
2. **The Crystal Spires** (r ≈ 460, off −5°): a cluster of huge hexagonal ice crystals (15–25 m) glowing
   faintly from within; visible from the clearing.
3. **The Ice Labyrinth** (r ≈ 260, off −10°): a small maze of 2.5 m ice walls with a frozen statue at its
   heart (collidable walls, solvable, entrances on two sides).
4. **The Frozen Court**: a ring of ice sculptures (a knight, a swan, a stag, a dragon) around a frozen
   fountain.
5. **The Avenue of Pillars**: ice pillars with blue-flame braziers lining the path's final approach to the
   castle (beside the path, not on it).

## Prop families
Ice crystals (instanced translucent hex prisms, clusters), ice shards, rime-frosted white trees, icicle
fringes, ice-block walls, ice sculptures, frozen banners on poles, blue-flame braziers (glow), sculpted snow
drifts, sastrugi ridges, frozen fountains, ice benches, small glowing crystal flowers, frozen waterfall
columns, ice lanterns, a sledge loaded with ice blocks, frozen-in objects (a sword in the ice!).

## Vignettes
The sword in the ice on a pedestal; a frozen picnic (everything glazed in ice); a snow-queen's sleigh
abandoned with frozen reins; an ice-skating lane between two towers; an ice sculptor's workbench with
chisels and a half-carved swan; a crown resting on an ice cushion.

## Critters
Arctic foxes (trot loops), snowy owls, a waddle of penguins sliding on their bellies down a slope (whimsical),
a white stag walking slowly in the distance.

## Backdrop (r 552–860)
A glacier pouring down from the hills between ice cliffs with blue seracs, crystal spires on the ridge, a
faint aurora glow above the ridgeline (subtle).

## POI: `places/IceCastle.tsx` (Ice Castle)
Grow it: more towers with spires, a curtain wall with a gatehouse, a courtyard with the throne and fountain,
ice stairs up to battlements, royal banners, glowing windows, ice lanterns. Keep spot ids `throne`,
`fountain`, `gate` (verify with `--spots`).

## Border notes
Toward 10: icy blue melts into pastel frosting; sugar crystals mix with ice crystals. Toward 12: blue ice
gives way to pink-grey granite and scree.

## Owner change (added during the build): Frozen-inspired, with the snow-pillar hall

**Reviewer: treat this section as part of the spec. Finisher: build it** (it outranks the old POI paragraph
above wherever they conflict). The owner wants the castle modelled on the famous animated film's ice palace,
with remnants of its story. In game: no character names, logos or likenesses, only architecture and nods.
- **Look**: a crystalline ice palace: faceted pale-aqua ice walls with bright frosted edges (opaque
  materials with fresnel/emissive edges; keep real transparency sparing), tall slender faceted spires, big
  six-fold snowflake motifs (one inlaid in the great hall floor, one on the façade above the doors), a
  grand ice staircase sweeping up to the entrance, icicle chandeliers. Aqua / teal / white with violet
  shadows and glowing frost patterns.
- **The main room** (the great hall, entered through the front doors on foot, the game is first person:
  ≥ 18 × 24 m, ceiling ≥ 9 m): the snowflake floor, a fallen, broken icicle chandelier, and **the snow
  pillars**: a line of 5–6 soft, rounded snow pillars of increasing height (≈ 1.0, 2.0, 3.0, 4.0, 5.0 and
  a tall 6.0 m), domed tops, smooth white snow with blue shading, spaced so a player can jump from one to
  the next (jump ≈ 1.5 m, see `src/world/Player.tsx`: each step up ≤ 1.1 m, gaps ≤ 1.6 m edge to edge;
  colliders on every pillar). Just past the tallest, **a big soft snow pile with a human-shaped hole**
  punched into it (a cartoon silhouette of a child, arms up, as if someone tumbled in: no collider inside
  the hole).
- **Nods** (several, subtle): a frozen fountain mid-splash, a small silver tiara lying in the snow, small
  ships iced into a frozen fjord or harbour nearby (border or backdrop), jagged ice spikes jutting from a
  wall, a carrot-nosed snowman with twig arms (generic, not any particular character).
- Keep spot ids `throne`, `fountain`, `gate` valid (moving `throne` into the great hall is fine).
