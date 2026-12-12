# Sector 8 (8 o'clock) — Lighthouse: "Frozen Coast"

**You own**: `src/world/sectors/biomes/lighthouse.ts`, `src/world/sectors/LighthouseSector.tsx`,
`src/world/places/Lighthouse.tsx`, new files under `src/world/sectors/lighthouse/`.
**Shoot as**: `--part 8`. **Neighbours**: 7 o'clock Volcanic Springs (counter-clockwise, negative off),
9 o'clock Starfall Highlands (clockwise, positive off).

## Identity
A wild northern coastline: grey granite headlands and sea cliffs, coves with beaches of stacked sea-ice
slabs, a frozen sea with floes and icebergs, a shipwreck frozen into the ice, a fishing hamlet of
boathouses on stilts, piers locked in ice, lobster pots, drying nets, buoys, a foghorn station, seals on
the floes, gulls wheeling, puffins on ledges, wind-bent pines, dune grass through snow. Windswept, salty,
grand.

Palette: granite `#6e747c` / `#4f565e`, sea ice `#b9dbe6`, deep sea ice `#3d6e86`, open-water leads
`#2a4f63`, foam white `#f2f8fb`, weathered wood `#8f7f6c`, nautical red `#b83a32`, buoy orange `#f08a24`,
dune grass `#c8b47c`, rope `#b8a27a`.

## Terrain (biome)
- The land slopes gently down toward the outer edge and ends in a **coastline** at r ≈ 430–470 (wavy: coves
  and headlands), with **cliffs** 6–9 m high and 2–3 walkable **beach ramps** (≤ 28°) down to the sea ice.
  Fence the cliff tops with posts/rope or boulders where they're sheer.
- **The frozen sea** at y = −6 from the coast outward, flat (ice surface via the ground colour plus
  `groundDisc`/strip overlays for crisp floes and leads).
- **Sea channel to the horizon (do this)**: for r > 480 and |off| < 7° (easing closed by |off| ≈ 12°), hold
  the sea level at −6 by cancelling the hills: return `-edgeHill(x, z, r) * k - 6 * k2` style terms so the
  final ground stays at −6 in the channel, with the hills rising as headlands on both sides (a fjord mouth
  opening to the open sea). The frontier builder continues this sea past r 860 to the horizon (sea-ice plane
  at y −6.3 around clock angle 240°) and keeps the mountains open in that direction. Players can't pass the
  invisible wall at r 594.
- Sea stacks / an arch in the sea are props (bump the terrain slightly under them).
- Colour: granite grey on cliff faces and headlands (use height/slope-ish cues + noise), straw dune-grass
  patches near the shore, pale-blue sea ice below ≈ −3 m with darker crack lines and leads, white snow on
  the flats.
- Forest: `pines` via function: ≈ 0.3 inland, 0 near the shore and on the sea; `rocks` 0.6 inland, 0 on
  the sea. Add your own wind-bent pines (leaning away from the sea).

## Landmarks
1. **The shipwreck** frozen in the sea ice (r ≈ 510, off −4°): a big wooden hull heeled over, broken masts,
   tattered sails, spars, scattered cargo crates on the ice.
2. **Sea stacks and a natural rock arch** out in the frozen sea.
3. **The fishing hamlet**: 4–6 boathouses on stilts around a cove with piers, a slipway, nets and racks.
4. **The foghorn station** on a headland: a squat building with big horns and a radio mast.
5. **Icebergs**: a few big roughened white-blue bergs locked in the sea ice (one with a seal colony).
6. **An anchor monument** or whale-bone arch on the clifftop by the path.

## Prop families
Sea-ice slabs and floes (instanced plates, some tilted), icebergs, cliff boulders, piers (posts + planks),
rowboats and dories (some upturned on racks), lobster pot stacks, nets on drying racks, buoys (instanced,
some on ropes), barrels, crates, anchors, rope coils, life rings on posts, fish-drying racks, signposts,
benches, dune-grass clumps, wind-bent pines, driftwood, cairns, a lifeboat slip ramp, mooring bollards.

## Vignettes
Seals basking on a floe; a fisherman's shack with smoke and a hung lantern; a snowman sailor with a pipe; a
message in a bottle on the beach; a brass telescope on a tripod on the clifftop aimed at the wreck; a
rowboat with oars dragged up the beach; an ice-fishing hole far out with a bucket.

## Critters
Seals on floes (slow rocking), gulls (`air-gulls` circling; a few standing on posts), puffins on cliff
ledges (bob), one polar bear far out on the sea ice (slow walk).

## Backdrop (r 552–860)
The fjord mouth opening to the frozen sea and the horizon; headlands with cliffs and snow on both sides;
far islands.

## POI: `places/Lighthouse.tsx` (Lighthouse)
Grow it: the striped lighthouse tower + keeper's cottage + oil store + fog bell on the clifftop, a fenced
garden, a path and stairs toward a little landing, a signal-flag pole, benches, lamps. The lamp should
glow (and may slowly sweep a beam — cheap). Keep spot ids `lamp-room`, `lobster-trap`, `rowboat`
(verify with `--spots`; the lamp-room spot must stay reachable on foot).

## Border notes
Toward 7: warm volcanic rock and steam vents fade into granite. Toward 9: the coast rises into heather
moorland with tors.

## Owner change (added during the build): players can climb the lighthouse

**Reviewer: treat this section as part of the spec. Finisher: build it.**
- The tower must be **climbable on foot to the top gallery** (the game is first person, Rapier kinematic
  character controller: autostep 0.7 m, max climb slope 52°, capsule radius 0.38 m, jump ≈ 1.5 m; see
  `src/world/Player.tsx`). A spiral stair inside the tower (classic lighthouse) or wrapping the outside,
  treads ≤ 0.3 m rise, ≥ 1.1 m clear width, a handrail, and continuous colliders so a player walks up
  without jumping (a smooth helical ramp collider under the visible treads is the robust way). A doorway
  at the base ≥ 1.2 m wide and ≥ 2.3 m tall.
- The **gallery** round the lamp room: a walkable deck ≥ 1.5 m deep all round, a railing with colliders,
  the glazed lamp room above or beside it. The view from the gallery should take in the whole world:
  keep it high (≥ 24 m above the knoll top) and keep anything of yours out of the sightlines.
- Keep spot `lamp-room` valid (it may move up to the gallery or stay by the door; label truthful).
- Later (not you): a feature builder adds a spyglass lookout on the gallery. Leave a clear 2 × 2 m spot on
  the gallery's tree-facing side for a spyglass on a stand.
