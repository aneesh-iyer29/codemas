# Sector 7 (7 o'clock) — Hot Springs: "Volcanic Springs Valley"

**You own**: `src/world/sectors/biomes/springs.ts`, `src/world/sectors/SpringsSector.tsx`,
`src/world/places/HotSprings.tsx`, new files under `src/world/sectors/springs/`.
**Shoot as**: `--part 7`. **Neighbours**: 6 o'clock Hollyberry Village (counter-clockwise, negative off),
8 o'clock Frozen Coast (clockwise, positive off).

## Identity
A geothermal valley where the snow gives way: steaming turquoise pools on cream-and-orange travertine
terraces, black basalt columns and lava rock, bubbling mud pots, a geyser that erupts on a timer, sulfur-
yellow vents, warm green moss and ferns where the ground is warm, wooden bathhouses with stone lanterns and
little red arched bridges, and snow monkeys soaking in the pools. Steam drifts everywhere. The one place in
the world that feels warm.

Palette: basalt `#2b2d33` / `#3a3d45`, travertine cream `#e8d9b5` / ochre `#d9a35c` / rust `#b8643a`,
turquoise water `#3fc1c9` / deep `#1e8a99`, sulfur yellow `#e3c84a`, warm moss `#5d8a4a`, fern
`#4f7a3a`, red lacquer `#b8322a`, bathhouse cedar `#8a5a3a`, snow patches `#f4f4f2`, steam white
(transparent).

## Terrain (biome)
- **Travertine terraces**: a slope (r 180–280, off −8…+2°) shaped into stepped terraces (quantised height
  with soft rims, 0.6–1.2 m per step) for 8–12 cascading pools.
- **Basalt outcrops**: hexagonal column clusters as low cliffs and a causeway field (you place the column
  props; bump the terrain under them).
- **The volcano**: a small volcanic cone at the outer edge (r 470–552, off ≈ +3°), 20–25 m tall with
  walkable flanks (≤ 32°) on at least one side, a crater rim and a shallow steaming crater lake (no pit —
  the crater floor is above the outside ground on one side or has a walkable breach).
- Lava-rock ridges and warm hollows elsewhere; gentle around the path.
- Colour: dark basalt patches, cream/ochre travertine with rust streaks on the terraces, green moss around
  pools and vents (warm ground), snow only on the cooler higher ground and the volcano's upper flanks.
- Forest: shared `pines` ≈ 0.2 (0 near pools); warm `pineTint` slightly yellow-green; add bamboo groves and
  a few red maples (with some leaves left: colour pop). `rocks` 0.3 (you place lava boulders).

## Landmarks
1. **The geyser** (r ≈ 200, off +9°): a sinter cone that erupts every ~20 s — a white water column rising
   ~18 m, steam burst, then a falling-off plume (animated scale/opacity), with a viewing fence and benches.
2. **The terrace cascade**: 8–12 travertine pools stepping down a slope, water spilling between them.
3. **The basalt causeway**: a field of hexagonal columns of varied heights you can hop across.
4. **The volcano** with a steaming crater lake and fumaroles on its flank.
5. **The red arched bridge** over a hot stream with a red timber gateway beside it.
6. **The bathhouse**: a cedar building with a tiled roof, noren-like cloth banners, lanterns, a soaking
   pool beside it.

## Prop families
Steaming pools (`groundDisc` water with `flatY`, rims), steam billboards (soft, ≤ 40 total, slow rise +
fade), basalt hex columns (instanced prisms), lava boulders (roughened, black), mud pots (brown discs with a
bubble animation), sulfur vents (yellow crusted cones), stone lanterns (stacked stone shapes with a warm
glow), bamboo groves and bamboo fences, wooden buckets and stools, towel racks, boardwalks over thermal
ground (instanced planks on posts), "HOT WATER" signs, ferns and moss mounds, red maples, stepping stones, a
small shrine with offerings.

## Vignettes
Snow monkeys soaking in a pool with snow on their heads; eggs boiling in a basket on a rope in a vent; a
boardwalk bench with a folded towel and sandals; a picnic cooked in steam; rubber ducks bobbing in a pool;
a forgotten bucket beside a fumarole; a "closed for cleaning" pool with a broom.

## Critters
Snow monkeys (sitting in pools with gentle bob; a couple walking along rims), red-crowned cranes standing
in the hot stream (slow neck motion), a red fox, `air-` steam.

## Backdrop (r 552–860)
The volcano's flank continuing up into the hills, fumaroles with steam columns on the slopes (visible from
the clearing), black lava fields with snow between, a second steaming vent high up.

## POI: `places/HotSprings.tsx` (Hot Springs)
Grow it: multiple pools at different levels linked by small falls, the waterfall, a changing hut, a
bathhouse veranda, lanterns, wooden decking, steam. Keep spot ids `waterfall`, `boulder-crack`,
`towel-rack` (verify with `--spots`).

## Border notes
Toward 6: snow returns with village fences and a signpost to the springs. Toward 8: the warm ground cools
into grey coastal granite and dune grass.
