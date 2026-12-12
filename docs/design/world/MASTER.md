# Codemas world build — master brief (read all of it before you start)

Codemas is a 3D snowy multiplayer world (Vite + React 19 + TypeScript + three.js via @react-three/fiber,
drei, @react-three/rapier). Repo: this repository (your working directory).
A giant Christmas tree stands at the origin. Around it is a wintery clearing, and around that, **12 pie-slice
sectors**, one per clock hour, each with a point of interest (POI) on its centre line. You are one of 14
builders working **at the same time in the same checkout**; each owns one part of the world. Your part and
its creative spec are in your own spec file (named in your prompt).

## The bar

Think *Legend of Zelda* overworld: every step reveals something hand-placed. Your part must be:

1. **A fundamentally different biome**, not a tint. Its own terrain shape, ground colours, plants, props,
   landmarks, critters and backdrop. From the tree clearing, a player looking at your sector's entrance
   must instantly see "that's the volcanic springs" / "that's candy land". From the landing camera high
   above, all 12 wedges must read as distinct places.
2. **Dense with detail everywhere**, and **not just trees**. Every 15 m of open ground should hold
   something: a prop cluster, a little scene, a terrain feature, a path, a critter. Variety beats volume:
   8–15 distinct prop families, mixed and clustered, not one thing sprinkled evenly.
3. **Composed**, not scattered: landmarks you can see from afar and walk toward; clusters with a story
   (vignettes: a fox staring into an ice-fishing hole, a snowball fight frozen mid-battle); paths, edges and
   transitions; open spaces that are open on purpose.
4. **Alive**: a few animated critters, birds wheeling overhead, smoke from chimneys, turning wheels,
   bobbing buoys, flickering glows. Cheap and subtle.
5. **Finished at the edges**: the hills behind your sector (r 552 → 860) carry your biome's backdrop so the
   world never looks like it ends; borders with your neighbours transition plausibly.
6. **Fast**: inside the budgets below. Detail comes from many instances of few prop types.

Style: a storybook winter at golden hour. Smooth low-poly shapes with soft rounded forms, vertex colours,
snow resting on every upward face (propMaterial does this automatically), warm low sun from the north-west
(SUN_DIR ≈ (−0.62, 0.16, −0.77)), cool blue-violet shadows, HDR glows that bloom (lanterns, windows,
crystals). Saturated but harmonious. No photoreal textures, no external assets, no downloads: everything is
procedural geometry + vertex colours + the canvas textures already in `src/world/textures.ts`.

## World layout (all distances in metres; world units are metres)

- Origin = the tree. Clock layout seen from above: **12 o'clock is −Z**, 3 is +X, 6 is +Z (spawn), 9 is −X.
- `clockPos(hour, r)` (src/lib/config.ts) → `[sin(a)·r, −cos(a)·r]`, a = hour/12·2π.
- **Clearing**: r < 90 is the tree clearing; the ring path runs at r ≈ 98 (RING_PATH). The **Center**
  builder owns r < 104.
- **Sectors**: sector `hour` spans angles (hour ± 0.5)·30° clockwise from 12. Playable from r = 104
  (SECTOR_INNER ≈ 102) to r = 552 (SECTOR_OUTER). Wedge width: 53 m at r 102, 171 m at r 330, 286 m at r 552.
  Your wedge **from r = 104 out to r = 860** is yours: 104–552 is playable land, 552–860 is the rising hills
  (backdrop: visible, not walkable; invisible walls stop players at r = 594; no colliders past r = 600).
- **POIs** sit at r = 330 on the sector's centre line (Rushmore's cliff at 348). Each stands on a **flat pad**:
  terrain height is exactly 0 within 44 m of the POI centre (POI_FLAT) and eases back to your biome terrain by
  66 m (POI_BLEND 22). Hour 6 has no POI: it is the spawn town (SPAWN ≈ (0, 336), flat within ~48–72 m).
- **Spoke path**: a trodden path runs along each sector's centre line from the clearing (r ≈ 84) to the POI
  (r ≈ 312). `pathMask(x, z)` (shape.ts) is > 0 on it (width ≈ ±2.6 m). It is the main way in: keep it
  walkable and visible, line it, frame it, cross it with bridges/arches — never block it.
- **Hills**: `edgeHill()` adds 0 inside r ≈ 550, rising ~95 m by r ≈ 730 (rippled). Past r = 880 the
  frontier builder's far terrain takes over. Mountain ranges stand at r ≈ 1080 and 1700.
- **Frame helpers** (src/world/sectors/frame.ts): `polar(hour, r, off)` → `{x, z, y}` (y = ground height),
  `off` in radians clockwise from your centre line (|off| ≤ 15° = 0.2618 stays inside); `sectorOf(x, z)`,
  `sectorOffset(hour, x, z)`, `sectorAngle(hour)`, `SECTOR_HALF` (= π/12), `blocked(x, z, pad)` (true on
  POI pads, paths, the spawn town and the clearing), `SECTOR_INNER`, `SECTOR_OUTER`, `BACKDROP_OUTER` (860).
- **Ground**: `groundHeight(x, z)` (shape.ts) is THE terrain height everywhere (with all masks). The ground
  mesh has a vertex every 4 m, so ground-colour detail smaller than ~8 m won't show; for crisp shapes (ice
  sheets, roads, rivers, pools, paths) lay ground-hugging meshes on top (`groundDisc`, `groundStrip`).
- **Sun shadows** only exist within ±85 m of the player; fog is light (things 800 m away are still visible).

## Files: what you own, what you must not touch

You own **only** the files listed in your spec, plus any **new** files you create under
`src/world/sectors/<your-key>/` (e.g. `src/world/sectors/lake/props.ts`). Never edit, rename, reformat or
"fix" any other file — 13 other builders are editing their own files right now, and the following are shared
and **read-only** for everyone: `src/world/sectors/scatter.tsx`, `frame.ts`, `biomes/util.ts`,
`biomes/index.ts`, `sectors/index.tsx`, `src/world/places/kit.tsx`, `places/index.ts`, `shape.ts`,
`Forest.tsx`, `Ground.tsx`, `World.tsx`, `Pois.tsx`, `HiddenGifts.tsx`, `dev.ts`, `materials.ts`,
`textures.ts`, `Tree.tsx`, `Sky.tsx`, `src/lib/*`, `scripts/*`, `package.json`, configs. If you need a helper
that isn't in the toolkit, write it in your own folder. If something shared is genuinely broken, describe
it in your final report instead of touching it. No new npm dependencies. **Do not commit, stash, reset or
checkout anything in git** (the lead commits each part separately afterwards).

Other builders' files may be mid-edit and broken at any moment; ignore errors that aren't in your files.

## Your sector's entry points (what you must export)

- `src/world/sectors/biomes/<key>.ts` exports `BIOME: Biome` (terrain + ground colour + forest density).
- `src/world/sectors/<Name>Sector.tsx` exports `HOUR` and the component `<Name>Sector()` (everything in the
  wedge, in **world coordinates**). It is lazy-loaded inside the physics world and wrapped in an error
  boundary and a group named `sector-<hour>`.
- `src/world/places/<Poi>.tsx` exports the POI component and `SPOTS: HidingSpot[]` (POI-local frame, below).

## The biome contract (src/world/sectors/biomes/util.ts)

```ts
type Biome = {
  pines: Density          // 0..1 or (x, z, r, off) => 0..1 — how much of the SHARED pine forest grows here
  rocks: Density          // 0..1 or fn — how many of the SHARED grey snowy boulders appear here
  pineTint?: string       // colour multiplied onto the shared pines in your sector (e.g. '#ffd6e6')
  height(x, z, r, off): number                  // metres added to the base terrain
  color(x, z, r, off, out: THREE.Color): void   // the full ground colour (not a tint)
}
```

- Biome files must be **pure** and import only from `./util` (smoothstep, lerp, clamp, noise, fbm, ridged,
  snow, edgeHill, densityAt, types), `three` (types/Color only) and `../../../lib/config`. Importing shape.ts
  or frame.ts from a biome file is a circular import and breaks the world.
- `off` is radians from your centre line: ±0.2618 at your borders, and up to ±0.34 when the caller blends
  you with a neighbour across a border (the last ~4° each side are blended 50/50 at the line). Handle it.
- The caller multiplies your height by a mask that is 0 on the clearing, POI pads and the spawn town, so
  you don't need to flatten those yourself. `edgeHill` is added on top of your height afterwards (you may
  return a negative amount to cancel part of it, e.g. to open a valley or sea channel through the hills).
- **Terrain rules** (check with `--terrain`, below): spoke path corridor gentle (max slope along off = 0
  from r 96 to 312 ≤ 12°); slopes > 35° on ≤ 5% of the sector; nothing > 52° (players can't climb it)
  unless it's a deliberate cliff face that's fenced/visibly impassable and can't trap anyone; **no pits**
  (`pits: 0`: every hollow must be walkable out of); |height| ≤ 4 m within 90 m of the POI centre so the
  POI reads and is approachable from all sides. Keep heights sane (−8…+40 m in the playable area).
- **Cost**: height ≤ 25 ms and color ≤ 40 ms per 100k calls (`--terrain` reports msPer100k). Use 2–4 octave
  fbm at most, precompute constants, avoid allocation. groundHeight is called ~500k times at load.
- `pines`/`rocks` as a function lets you keep forest off lakes, runs, plazas, beaches. If your biome has its
  own trees (birches, giant oaks, candy canes, frost trees), lower `pines` and place your own.

## The toolkit (src/world/sectors/scatter.tsx — read it in full)

Placement (world coordinates, deterministic):
- `scatterWedge(hour, seed, n, { r0, r1, edge = 0.92, pad, spacing, density, filter, ignoreBlocked, tries })`
  → `Spot[] {x, y, z, r, off, t, u}` spread evenly by area; skips POI pads, paths, spawn and clearing unless
  `ignoreBlocked`. `density(x, z, r, off)` 0..1 clusters things (use noise); `t`, `u` are free randoms.
- `alongPath(hour, r0, r1, step, side)` points along your spoke path, alternating sides.
- `scatterDisc(cx, cz, radius, seed, n, { spacing, pad, filter })` clusters (hamlets, groves, rock gardens).
- `scatterAlong(pts, step, side, jitter, seed)` points along a polyline (fences, walls, rails, shorelines).
- `onGround(x, z, lift)`, `slopeAt(x, z)` (degrees), `yawToward(x, z, tx, tz)`, `yawToTree(x, z)`.

Drawing (each prop type = 1–2 draw calls however many instances):
- `buildProp(parts: Part[]) → Prop` merges coloured primitives (`{ geo, color, glow?, intensity?, pos, rot,
  scale }`) into one vertex-coloured geometry (+ one glow geometry). Build once (module scope or useMemo).
  y = 0 is where the prop meets the ground.
- `<PropInstances prop items name="reeds" castShadow? cull? snow? />` draws a prop at every `Item
  {x, y, z, s | sx sy sz, rx, ry, rz, color}`. `cull={200}` hides chunks (140 m cells) farther than 200 m
  from the camera — use it for all small props. `snow={false}` uses a bare material (water, interiors).
- `<InstancedProps geometry material items name ... />` the same for your own geometry + material.
- `<PropMesh prop position rotation scale name />` a one-off landmark as 1–2 meshes.
- `propMaterial()` (snowy vertex colours, the default), `propMaterialBare()`, `glowMaterial()` (unlit HDR).
- `groundDisc(cx, cz, radius, { seg, rings, lift, wobble, seed, flatY })` and `groundStrip(pts, width,
  { lift, step, flatY })` ground-hugging geometry (ponds, ice sheets, moss, roads, rivers, runs, rails beds).
  Use `flatY` for a level water/ice surface (carve the basin lower in your biome height so it shows).
- `<StaticColliders shapes={[{ kind: 'box' | 'cyl' | 'ball', ... }]} />` many colliders in one fixed body
  (y is the shape's centre; box takes half-extents hx/hy/hz and optional ry).
- `makeSnowyMaterial(color, { threshold })`, `roughen(geometry, amount, freq, seed)` (src/world/materials.ts)
  for rocks/cliffs; textures in `src/world/textures.ts` (wood, bark, pine atlas, snow normal).
- POI kit (src/world/places/kit.tsx): `useMats()` shared materials, `Box`, `Cyl` (optional `solid`
  collider), `SnowCap`, `GableRoof`, `Pine`, `NameSign`, `Detail` (hides its children beyond 110 m —
  wrap all POI clutter and interiors in it), `FONT_DISPLAY`, `FONT_BODY`, `HidingSpot`.
- drei `<Text>` with FONT_DISPLAY/FONT_BODY for signs (sparingly).
- **Sign fonts changed mid-build (the owner asked for their website's fonts):** `FONT_DISPLAY` is now Newsreader
  600 (a serif), `FONT_BODY` Inter 500, and kit.tsx also exports `FONT_STRONG` (Inter 600) and `FONT_MONO` (Courier
  Prime, unchanged); they live in `src/world/fonts.ts`. Every `<Text>` must use these constants: never a hardcoded
  `/fonts/...` path. If your files still say `/fonts/lilita-one…` or `/fonts/m-plus-rounded…`, switch them to the
  constants (reviewers: flag any you find; finishers: fix them). Newsreader is narrower and lighter than the old
  rounded display face, so re-check your signs at eye level and from ~20 m and raise `fontSize` or add a thin
  outline where one reads weak. Newsreader has no arrow glyphs (← → ↔): put arrows in `FONT_BODY` text or
  drop them.

**Name everything**: give every PropInstances / InstancedProps / PropMesh / landmark `<group>` a short `name`
(`'reeds'`, `'shanty'`, `'icefall'`). The census reports cost per name and finds floating props by name.
Things that are meant to be off the ground (birds, lanterns on wires, steam, floating crystals, critters
in the air) get names starting with **`air`** (`'air-gulls'`, `'air-lanterns'`) so the float check skips them.

## Performance patterns and budgets

Patterns:
1. One prop type → one `PropInstances` for the whole sector. 40 cottages = one cottage prop (or 3 variants),
   instanced; never 40 separate component trees of boxes.
2. One-off landmarks: merge each into a single `buildProp` → `PropMesh` (1–2 draws), not dozens of meshes.
3. Small props get `cull` (180–260). Big silhouettes (landmarks, buildings, big rocks, trees) stay uncullled
   so the sector reads from afar.
4. `castShadow` only on big silhouettes; never on clutter.
5. No point/spot lights in sectors (glow materials + bloom instead); ≤ 1 pointLight per POI, no shadow.
6. Transparent things (steam, ice, water) sparingly; ≤ 40 transparent sprites/billboards per part.
7. Animation: one `useFrame` per sector; touch only a handful of objects or ≤ 200 instance matrices per
   frame, only for things within ~250 m of the camera; no allocations per frame.
8. Colliders: one `StaticColliders` per sector for everything the player would expect to bump into
   (> ~1 m: buildings, trunks, big rocks, fences, walls, landmark bases). None for clutter, none past r 600.
9. Generate geometry once. Avoid > 200k `groundHeight` calls per part at load.

Budgets (per part; measured by the census and by `--calls` on the standard views):

| | sector wedge (excl. POI) | POI | centre | frontier |
|---|---|---|---|---|
| census draw calls (every mesh/chunk, worst case) | ≤ 240 | ≤ 170 | ≤ 220 | ≤ 45 |
| draw calls from any standard view (`--calls`, incl. shadow pass) | ≤ 140 | ≤ 220 (from `poi`) | ≤ 140 | ≤ 45 |
| triangles (census total) | ≤ 900k | ≤ 300k | ≤ 600k | ≤ 1.2M |
| colliders | ≤ 450 | ≤ 180 | ≤ 300 | 0 |
| point / spot lights | 0 | ≤ 1 point, no shadow | 0 | 0 |
| drei Text | ≤ 4 | ≤ 6 | ≤ 12 | 0 |
| shadow-casting meshes (census "shadow") | ≤ 30 | ≤ 45 | ≤ 30 | 0 |
| extra load time ("ready in" vs a stub ≈ 6 s warm) | ≤ +3 s | (incl.) | ≤ +2 s | ≤ +2 s |

The existing first-version POIs are built from many individual kit meshes (the Lake POI alone is ~137 meshes,
226 calls with shadows). When you enlarge your POI, merge static same-material parts with buildProp so you
can add far more detail within budget.

## Seeing your work: the headless shoot tool

The dev server is already running on port 5199 (shared — never start, stop or restart it). Run from the repo:

```
node scripts/shoot.mjs --part <hour|center|frontier> [--views a,b,c] [--cam "r,offDeg,h>r,offDeg,h[,fov[,fog]]"]
                       [--census] [--terrain] [--calls] [--spots] [--with 6,8] [--views none] [--out dir]
```

- It renders **only your part** (plus the shared ground, forest, sky, tree) in headless Chrome, saves JPEGs
  and prints their paths. **Look at them with the Read tool** — this is how you see your work. Iterate:
  shoot, look, fix, shoot again. Do it often (every major pass).
- Standard sector views: `aerial` (whole wedge from above the tree side), `top`, `enter` (walking in from
  the clearing), `poi`, `left`, `right` (eye level across each half), `outer` (from the hills edge back
  toward the tree), `drone`, `far` (from out on the hills). Default: aerial,enter,poi,left,right,outer,drone.
  Centre views: c-high, c-top, c-ring, c-plaza, c-gate, c-drone. Frontier: f-orbit, f-edge, f-skyline, f-high.
- `--cam "200,-5,3>260,0,2"` is your own camera: from (r 200, off −5°, 3 m above ground) looking at
  (r 260, off 0°, 2 m up), in your sector's polar frame. `abs:x,y,z>x,y,z` for world coordinates. Repeatable.
- `--census` prints draw calls / instances / triangles / shadow casters / colliders / lights / texts per
  group and per name, **props off the ground** (origin > 0.6 m above or > 2.5 m below the terrain), and a
  **coverage map** of your wedge (15 m cells; `--` = empty open ground: fill those; `==` path; `PP` POI pad /
  spawn town; first char = how much stuff, second = how many different named prop types).
- `--terrain` prints height range, slopes (% > 30°/40°/52°), pits, spoke-path profile, cost per 100k calls.
- `--calls` adds real draw calls/triangles per view, split into your sector and your POI.
- `--spots` drops a magenta gift-sized marker on each of your POI's hiding spots and photographs each.
- It runs at most 4 browsers machine-wide; if it says it's waiting for a slot, it will get one shortly.
  A run takes ~10–25 s. `COMPILE ERROR` means some file failed to build (usually a syntax error): if it's
  yours, fix it; if it's someone else's, wait 20–40 s and retry.
- Type check: `npx tsc -p tsconfig.app.json 2>&1 | grep -E "<your file names>"` (fast; never use `tsc -b`
  or `npm run build`). Your files must have zero errors. noUnusedLocals/noUnusedParameters are on
  (prefix unused params with `_`).

## Hiding spots (POIs)

Each POI exports `SPOTS: HidingSpot[]` `{ id, label, x, y, z }` in the **POI-local frame**: origin at the POI
centre on the pad (ground y = 0), **+Z toward the tree** (where players arrive), +X to the right when facing
the tree. A day's locked gift (a 0.75 m cube) is placed at a spot and picked up from within 3.4 m.
- **Keep every existing spot id** (they're referenced by the game's daily hides). Don't add or remove ids.
- You may move a spot when you rebuild (update its x/y/z and keep its label truthful). It must stay
  reachable: on walkable ground or on a surface ≤ 1.3 m above where a player can stand within ~2.5 m, with
  ~0.9 m of clear space for the cube, not inside any collider or mesh, not floating. Verify with `--spots`.
- Rushmore's spots are in the Pois.tsx POI frame with the cliff 18 m further out (see Rushmore.tsx).

## Hard rules (recap)

- Stay inside your wedge (|off| ≤ 14.5° in the playable area; small spills ≤ 2 m are fine) and your radius
  range. Don't place anything on the spoke path except walk-through items (arches ≥ 4.5 m clearance, bridges
  you walk over, lamp posts at its edges). Paths must stay walkable from the clearing to the POI.
- The spawn→tree sightline (6 o'clock): within z ∈ (0, 336) and |x| < 10 + 0.12·z nothing may be taller
  than 1 m. (Only the Spawn and Center builders touch that area.)
- Deterministic placement only: `rng(seed)` from shape.ts or `scatterWedge` seeds; never Math.random for
  layout (every player must see the same world). Math.random is fine for purely visual per-frame jitter.
- Props sit on the ground: y = `groundHeight(x, z)` (or the Spot's `y`), sunk 0.05–0.3 m so they don't
  hover on slopes; tilt or sink bigger ones on slopes. Use `slopeAt` to keep buildings/ponds on level ground.
- Everything bigger than ~1 m that a player could walk into gets a collider (except backdrop past r 600).
- No console.log noise. No per-frame allocations. TypeScript clean in your files.

## Working method (suggested)

1. Read: this brief, your spec, your current files, `scatter.tsx`, `frame.ts`, `biomes/util.ts`, `kit.tsx`,
   and skim one existing POI and `RushmoreSector.tsx` (an older example sector built for smaller radii).
   Shoot your part's current state once (`--census --terrain --calls`) to see where you start.
2. Plan on paper first (keep it short): zones by radius (entrance 104–170, inner 170–260, POI surround
   260–400, outer 400–552, backdrop 552–860), where each landmark goes (as r/off), prop families with their
   distribution, vignettes, critters, border transitions.
3. Biome first: terrain + colour + forest density. Check `--terrain` and the `aerial`/`top`/`far` views.
4. Landmarks, then prop families in passes, then vignettes and critters. Shoot after each pass and
   actually look. Check the coverage map: kill the `--` cells, raise the variety digits.
5. POI: enlarge and enrich it (it's the jewel of your sector), keep spots valid (`--spots`).
6. Budgets: `--census --calls`; fix floating/buried props, colliders, budget overruns.
7. Final pass: tsc clean, all default views look great, a closing `--census --terrain --calls --spots`.

When you finish, your final message is your report (the workflow collects it): what you built (zones,
landmarks, prop families, critters), files changed, final census numbers (draws, triangles, colliders per
group; empty cells), terrain stats, spot changes (id → new x,y,z), and anything unfinished or worrying.
Be honest: a reviewer will shoot and inspect your part independently right after you.
