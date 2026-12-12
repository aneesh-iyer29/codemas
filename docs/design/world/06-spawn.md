# Sector 6 (6 o'clock) — Spawn: "Hollyberry Village"

**You own**: `src/world/sectors/biomes/spawn.ts`, `src/world/sectors/SpawnSector.tsx`, new files under
`src/world/sectors/spawn/`. **Do not edit `src/world/Spawn.tsx`** (the spawn town: town hall, notice
boards, fence/gate logic, campfire, lamps — it's the game's start area and is wired to the UI).
**Shoot as**: `--part 6` (this renders the spawn town too). **Neighbours**: 5 o'clock Rail Valley
(counter-clockwise, negative off), 7 o'clock Volcanic Hot Springs (clockwise, positive off).

## Identity
The cozy Christmas village around the spawn town: cottages with glowing windows and smoking chimneys, a
lane of shopfronts, gardens with snowmen, a village green with a giant wreath, a chapel with a bell tower,
a reindeer paddock and Santa's barn with the sleigh inside, a sledding hill, a frozen duck pond, lamp posts
with wreaths, picket fences, mailboxes, decorated trees. The warmest, most Christmassy sector — the first
thing every player sees.

Palette: cottage walls cream `#efe2c6`, timber `#6b4a33`, brick `#a5503d`, roof trims red `#9e3030` /
green `#2f5e46`, warm window glow `#ffcf80`, holly green `#2e6b3a`, berry red `#c41e3a`, gold `#e8b04a`,
warm snow `#f7f4ee`, trodden lanes `#d9d2c6`.

## Critical constraints
- **The sightline**: players at spawn (0, 336) must see the whole tree. Within z ∈ (0, 336) and
  |x| < 10 + 0.12·z (22 m wide each side at z = 100, 46 m at z = 300) **nothing may be taller than 1 m**.
  Make that corridor a grand avenue: the spoke path flanked by low hedges ≤ 1 m, snow lanterns and ground
  lights, candy-cane bollards ≤ 1 m, a lit "runway" feel. Buildings start beyond the corridor edges.
- **The spawn town** (Spawn.tsx) occupies roughly 80 m around SPAWN: a fenced plaza (radius 34 around
  (0, 324)), the town hall at about (−21, 305), notice boards, lamps, a campfire. `blocked()` keeps scatter
  out of it. Don't put colliders or props inside the plaza fence or in front of the boards; you may dress
  the ring just outside it.

## Terrain (biome)
Gentle and welcoming: soft rolling ground, a **sledding hill** (10–12 m mound, r 420–500, off −8°) with
toboggan runs down it, a hollow for the **duck pond** (r ≈ 250, off +10°, flat ice via `groundDisc
flatY`), garden terraces. Colour: warm white snow, cream-grey trodden lanes between cottages, a darker
village green ring. Forest: shared `pines` ≈ 0.4 around the edges (0 in the village core); `rocks` 0.2.

## Landmarks
1. **The chapel** with a bell tower (13–15 m) and glowing stained-glass windows (r ≈ 230, off ≈ +10°, outside
   the corridor).
2. **Santa's barn & reindeer paddock** (r ≈ 450, off +8°): a big red barn with the sleigh visible through
   open doors, a fenced paddock with reindeer, hay racks, a sleigh-bell sign.
3. **The sledding hill** with a toboggan run, a starting hut, sleds and inner tubes at the bottom.
4. **The Grand Avenue of lights** along the corridor (all ≤ 1 m).
5. **The toy workshop** (r ≈ 380, off −10°): a crooked timber building with a big chimney and a conveyor of
   wrapped presents poking out of a hatch.
6. **The village green** with a giant wreath arch or a decorated tree (outside the corridor) and benches.

## Prop families
Cottages (3–4 variants via buildProp: walls, snowy roof, chimney, door with wreath, glowing windows),
shopfronts (bakery, toy shop, post office — painted signs), picket fences, lamp posts with wreaths and
ribbons, snowmen (several variants), sleds, gift piles, small decorated Christmas trees (glowing baubles),
mailboxes, benches, woodpiles, garden arches, candy-cane bollards, gates with wreaths, street signs,
barrels, hand carts, a well, bird feeders, reindeer, holly bushes with red berries, lantern strings
(`air-` named).

## Vignettes
A snowball fort battle (two forts with snowball pyramids); a snowman family; a sled crashed in a fence;
cookies and milk on a porch; a cat on a windowsill; presents under a garden tree; a horse-drawn sleigh
carriage parked by the post office; a carol-singers' lantern and songbook stand.

## Critters
Reindeer (in the paddock, grazing/head bob; one wandering), robins on fences, a cat, a dog by a doghouse.

## Backdrop (r 552–860)
Snowy hills with scattered farm cottages (glowing windows, chimney smoke), a distant church, a sleigh track
winding up the slope, rows of decorated fir trees.

## POI
None (the spawn town is the hub). Put your detail into the village around it.

## Border notes
Toward 5: a level crossing and the railway fence. Toward 7: the first warm steam vents and a bathhouse
signpost pointing toward the springs.
