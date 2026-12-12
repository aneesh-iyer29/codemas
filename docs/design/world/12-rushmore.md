# Sector 12 (12 o'clock) — Mount Rushmore: "Granite Badlands"

**You own**: `src/world/sectors/biomes/rushmore.ts`, `src/world/sectors/RushmoreSector.tsx` (rebuild it
completely — the current version was made for a world half the size: its quarry at r 108, mine at 205,
colliders < 252 are all wrong now), `src/world/Rushmore.tsx`, new files under `src/world/sectors/rushmore/`.
**Shoot as**: `--part 12`. **Neighbours**: 11 o'clock Frost Kingdom (counter-clockwise, negative off),
1 o'clock Glacier Lakelands (clockwise, positive off).

## Identity
Rugged granite country around the carved monument: tall weathered rock needles, flat-topped mesas and
buttes, a canyon, scree fans, ponderosa pines, a working quarry with cut blocks and a derrick crane, a mine
mouth with ore-cart rails, the sculptors' camp with scaffolds and a scale model of the faces, cairns along
trails, eagles circling, bighorn sheep on ledges. Big sky, warm stone, frontier spirit.

Palette: granite pink-grey `#b49a8c` / `#8e7a72`, ochre soil `#c9a066`, sage `#9aa384`, ponderosa bark
`#a0603a`, dark pine `#2f4a38`, weathered timber `#7a5a3e`, iron `#4a4a50`, warm snow `#f6f2ee`.

## Terrain (biome)
- **Buttes/mesas**: 2–4 flat-topped masses (8–15 m) with steep sides as solid obstacles (one with a
  walkable ramp/trail up to its top for a view), mostly in the outer half.
- **A canyon/arroyo**: a winding dry wash 3–5 m deep with walkable floor and ends (no pit), crossed by the
  path on a timber trestle or a low ford.
- Scree fans at the bases of buttes, rolling uplands elsewhere; gentle path corridor.
- The **Rushmore cliff** (Rushmore.tsx) stands at r 348 on the centre line facing the tree; the POI pad
  (flat 44 m around r 330) is the viewing area in front of it.
- Colour: granite pink-grey patches, ochre soil showing through snow on slopes, sage hints, snow on flats.
- Forest: shared `pines` ≈ 0.25 with a warm `pineTint`; `rocks` 0.8. Add your own ponderosa pines (tall,
  orange-barked, sparse tufted crowns).

## Landmarks
1. **The Needles** (r 420–530): a field of 15–30 m granite spires of varied thickness, some leaning, with
   snow on ledges; an eagle's nest on the tallest.
2. **The quarry** (r ≈ 220, off −9°): terraced cut faces, stacks of cut blocks, a timber derrick crane with
   a hanging block, a hoist shed, a rail spur with flatcars.
3. **The mine mouth** in a butte face (r ≈ 400, off +10°): timbered portal, rails and ore carts, a tipple, a
   lantern.
4. **The sculptors' camp** near the monument (r ≈ 290, off −8°): scaffolding towers, a workshop shed, a
   plaster scale model of the four heads on a table, jackhammers, ropes and buckets.
5. **The balanced rock** and a **natural arch** on the uplands.

## Prop families
Granite spires, boulders, scree (instanced small rocks), ponderosa pines, sagebrush tufts, cairns, split-rail
fences, mine carts and rails, timber supports, tool crates, dynamite crates (red "TNT" boxes), lanterns, a
covered wagon, hitching posts, a small water tower, signposts, cut stone blocks, chisels and mallets, rope
coils, buckets.

## Vignettes
A miner's camp with a tent and a coffee pot on a fire; a wagon with a broken wheel; bighorn sheep on a
ledge; the sculptor's scale model; a "DANGER: BLASTING" sign with a plunger detonator and a reel of wire; a
pick and shovel by a half-dug test pit; a picnic blanket on a rock with a view of the faces.

## Critters
Eagles circling (`air-eagles`, keep the existing idea), bighorn sheep on ledges (head bob), a mule at a
hitching post, prairie dogs popping up from burrows.

## Backdrop (r 552–860)
Granite ranges and more needles on the hills, ponderosa slopes, a fire lookout tower on the ridge.

## POI: `src/world/Rushmore.tsx` (Mount Rushmore)
It's rendered by Pois.tsx at r 348 (POI_RING + 18) facing the tree. Make the cliff bigger and more
detailed (ledges, cracks, snow shelves, scree at its base, leftover scaffolding) and the viewing area in
front richer (a terrace with coin telescopes, benches, flag poles, the plaque, a visitor kiosk) — the
faces must stay clearly visible from the approach path. **Keep** `RUSHMORE_FACES` (the list of GLB paths
the owner will fill in), the `FACE_SPOTS` mechanism (where the four heads go), `ScannedHead` /
`PlaceholderHead` and their loading logic, the cliff's colliders (players must not walk into the faces),
and `RUSHMORE_SPOTS` ids `plaque`, `crack`, `boulder` (POI frame per the comment in the file; verify with
`--spots`).

## Border notes
Toward 11: granite meets blue ice with frost on the boulders. Toward 1: erratic boulders and the first
frozen ponds.
