# The Frontier — "The Far World"

**You own**: `src/world/Details.tsx` (currently a stub; rendered once inside the physics world, wrapped in
an error boundary and a group named `frontier`), `src/world/Mountains.tsx` (the two rings of far peaks —
rework freely), new files under `src/world/sectors/frontier/`.
**Shoot as**: `--part frontier` (views f-orbit, f-edge, f-skyline, f-high; also use `--with 3,7,8` etc. to
see it next to sectors). The landing screen's camera orbits at r ≈ 620, ~430 m up (`f-orbit` mimics it):
**from there the whole world must look complete and beautiful** — that's your main job.

## Region
- Everything **beyond r = 860** to the horizon, plus things **in the sky** anywhere (bird flocks, cloud
  banks, aurora) as long as they stay > 60 m above the ground inside r < 860.
- The 12 sector builders own their wedges out to r = 860 (their hills/backdrop). Don't place ground
  content inside r < 860.
- The ground mesh is round: real terrain (`groundHeight`) up to r = 880; past that the square's corners
  are tucked away underneath. Hills (edgeHill) rise ~95 m between r 550 and 730.

## Tasks
1. **Far terrain ring** (the big one): a ring mesh from r = 860 out to ~2600 m that continues the world.
   Its inner edge must match the ground exactly: sample `groundHeight(x, z)` at r = 860 for the inner
   vertices (sit 0.3 m lower there, so the real ground wins where they overlap between 860 and 880), then
   rise into foothills and up into the mountain ranges. Vertex-coloured: start from `biomeColor(x, z, c)`
   (exported by Ground.tsx, read-only import) at the inner edge and blend out to a far palette per
   direction so each sector's land continues beyond its hills. Resolution: radial rings denser near 860,
   ~1.5–2° angular steps; keep it to ≤ 120k triangles. Receive shadows off (too far), fog does the rest.
2. **Far forests**: thousands of cheap distant trees (low-poly cones or the `far` pine from Forest.tsx's
   `makePineGeometry(seed, true)`) instanced over the far ring's lower slopes, sparse where the biome
   direction is open (sea, glacier, candy), 1–2 draw calls.
3. **The sea at 8 o'clock**: the Lighthouse builder opens a channel through the hills at clock angle 240°
   (hour 8; world direction (−0.866, 0.5)) for |off| < 7° (closing by 12°) beyond r ≈ 480, holding the frozen
   sea at **y = −6**. Continue it: a flat sea-ice plane at **y = −6.3** past r = 860 covering clock angles
   240° ± 20° and widening into an open frozen sea to the horizon, with scattered floes, a few icebergs and
   open-water leads; your far terrain ring must dip to the sea there (headlands on both sides). Leave a
   **gap in both mountain ranges** around 240° ± 25° so the horizon line is visible from inside the world.
   (Clock angle θ ↔ world (x, z) = (sin θ·r, −cos θ·r).)
4. **Distant landmarks** per direction (silhouettes readable from the landing camera, each cheap):
   beyond 12 (θ 0°) granite ranges with needles · 1 (30°) big frozen lakes and a glacier tongue · 2 (60°)
   rolling downs with windmills and hedge patterns · 3 (90°) a tall alpine peak with pistes and a lift ·
   4 (120°) a giant world-tree silhouette over dark forest · 5 (150°) a long railway viaduct between
   foothills with a tiny train crawling across (animated, very slow) · 6 (180°) village lights and chimney
   smoke at the foot of the hills · 7 (210°) a volcano with an animated steam/smoke column · 8 (240°) the
   open frozen sea · 9 (270°) tors and a giant radio dish on a ridge · 10 (300°) candy mountains with pink
   frosting caps · 11 (330°) a glacier pouring between peaks and an ice-palace silhouette.
5. **Mountains.tsx**: give the ranges character by direction (rock colour, snow line, shapes) and the sea
   gap; keep them cheap (merged geometry, ≤ 3 draw calls). They currently sit at r 1080 and 1700.
6. **Sky life**: 3–5 bird flocks in V-formations slowly circling over the world (`air-flocks`), a couple of
   eagles soaring over the mountains, soft cloud banks drifting at the mountain flanks (few, large,
   transparent billboards or meshes), an aurora curtain over the 9–12 o'clock sky (subtle, animated shader
   ribbons, additive, slow — beautiful, not distracting), distant chimney smokes.

## Budgets (frontier column)
census draws ≤ 45, any view ≤ 45 calls, triangles ≤ 1.2M, colliders 0, no lights, animation ≤ 0.3 ms per
frame, ready-in ≤ +2 s.

## Verify
`--part frontier --census --calls` with all four frontier views, plus `--with 8 --cam` views toward the sea
from inside the world (e.g. `--hour 8 --cam "330,0,8>900,0,20"`), and the orbit from a few angles
(`--cam "abs:620,430,0>-130,0,0"` etc.). No visible seams, holes, square corners or void anywhere.
