# The Centre — "Winter Market Clearing"

**You own**: `src/world/Center.tsx`, new files under `src/world/sectors/center/`.
**Shoot as**: `--part center` (views c-high, c-top, c-ring, c-plaza, c-gate, c-drone; `--cam` uses
`--hour <h>` for its polar frame). It's wrapped in an error boundary and a group named `center`.

## Region and hard limits
- You own the clearing: **r < 104** (everything inside the sectors' inner edge, including the ring path at
  r ≈ 95–101 and the inner ends of the 12 spoke paths). **Do not place anything at r < 30**: the tree
  (radius ~18–20), the presents under it, the spiral branch ramp (starts at r ≈ 22) and the day's hidden
  gifts live there.
- **Height limits** (the branch-growing cinematic orbits at r = 74, ≥ 13 m up, looking in at the tree):
  r 30–70 → nothing taller than **3.5 m**; r 70–104 → up to **9 m**.
- **The spawn sightline**: within z ∈ (0, 104) and |x| < 10 + 0.12·z (the 6 o'clock side, +Z) nothing
  taller than **1 m**. The 6 o'clock entrance gets a low treatment (lit bollards, a ground mosaic/rug of
  lights, low hedges) instead of an arch.
- Keep the ring path and the spoke paths walkable and readable (decorate their edges, arch over them).
- Terrain: the clearing is flat snow (plus a soft hollow under the tree); you don't own a biome. Use
  `groundDisc`/`groundStrip` for paving, rinks and paths.

## Identity
The festive heart of the world: a snowy clearing around the giant tree, ringed by the ring path, with a
Christmas market, string lights, a carousel, a toy train circling the tree, ice sculptures that preview the
12 lands, benches facing the tree, snowmen, lantern-lined spokes, and **12 themed gateways** where each spoke
path meets the ring, each announcing the land beyond it. Warm, glowing, bustling (but people-free).

Palette: market timber `#8a5a3a`, awning red `#c8323c` / cream `#f3e7cf` stripes, garland green `#2f6b45`,
gold light glow `#ffd27a`, candle cream, ribbon red `#b81d2e`, snow `#f6f8fc`, lantern iron `#2e2e36`.

## Elements
1. **The 12 gateways** at r ≈ 92–102 straddling each spoke (clear width ≥ 6 m, clearance ≥ 4.5 m, ≤ 9 m
   tall; the 6 o'clock one ≤ 1 m — see above). Each is themed to its sector, using that sector's colours and
   an icon/emblem (no text needed, or a small sign):
   1 Frozen Lake — glacier ice, aqua/blue, skates & icicles · 2 The Old Mill — timber & stone, a mill wheel,
   wheat sheaves · 3 Ski Lodge — crossed skis, red/blue piste flags · 4 Cozy Library — wrought iron with
   amber lanterns and a stone book · 5 Train Station — iron girders, a signal lamp, a railway crossing sign ·
   6 Spawn/Hollyberry Village — low holly hedges and lit bollards only · 7 Hot Springs — a red timber gate
   with stone lanterns, steam · 8 Lighthouse — rope, buoys, a ship's wheel, red/white stripes · 9 Observatory
   — brass rings, a star, indigo · 10 Gingerbread Bakery — candy canes and gumdrops, pink/mint · 11 Ice
   Castle — ice crystals and a crown, blue/silver · 12 Mount Rushmore — granite blocks, a pickaxe, ochre.
2. **The Christmas market** (r 74–92): 8–12 timber stalls in clusters between the spokes, each with an
   awning, glowing lamps, garlands and wares (ornaments, gingerbread, hot cocoa urns, candles, toys, wreaths,
   scarves), crates and barrels around them.
3. **String lights** swagged between lamp poles around the ring and over the market (`air-lights`).
4. **A carousel** (one, ≤ 9 m, at r ≈ 80–90 between spokes): canopy, poles, horses/reindeer, slowly turning.
5. **The toy train**: a small loop of track at r ≈ 36–40 around the tree (low, ≤ 1.2 m), with a little
   engine and 4–6 cars circling slowly; a tiny station.
6. **Ice sculptures** (r ≈ 55–65, one near each spoke, ≤ 3.5 m): a swan, a mill wheel, skis, a book, a
   locomotive, a cottage, a monkey in a bath, a lighthouse, a telescope, a gingerbread man, a castle, a
   mountain — previewing each land.
7. Benches facing the tree, snowmen, gift piles, candy-cane bollards, lantern posts along the inner spokes,
   sled racks, a hot-cocoa cart, a mailbox to the North Pole, a skating ring path? (optional), snow-lantern
   rows, wreaths on posts.

## Critters
Robins on stall roofs (bob), a dog wandering a loop, pigeons pecking near benches.

## Budgets (centre column of the master brief)
census draws ≤ 220, any view ≤ 140 calls, triangles ≤ 600k, colliders ≤ 300 (stalls, gateway posts,
carousel, sculptures, benches), 0 point lights, Text ≤ 12, shadow casters ≤ 30. Instance repeated things
(stalls in 2–3 variants, benches, lamps, bollards) with buildProp + PropInstances.

## Verify
`--part center --census --calls` plus the six centre views; also check the 6 o'clock sightline with
`--cam "abs:0,2,336>0,30,0"` (from spawn looking at the tree: the whole tree must be visible) and a
cinematic-like view `--cam "abs:52,16,-52>0,10,0"`.
