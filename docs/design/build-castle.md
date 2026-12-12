# Builder brief: `castle` (wave 3; any free slot after rail's R1 is committed)

## Goal

Make sure the ice palace's great hall delivers the owner's moment: a line of soft snow pillars, each taller than the last (about 1 to 6 m), that players can climb by jumping. Just past the tallest stands a big snow pile with a child-shaped hole punched into it. Then add a few small touches that make reaching the top feel special.

The palace itself is static art by the world finisher (11-castle.md, "Owner change"). You verify it, fix what falls short, and add the extras.

## The owner's words

> for the castle, have it have some of the remnants of Frozen/be modeled off that castle and have the main room have the
> snow pillars that elsa was making anna in the first movie before she hit her and caused the whole thing (just the
> pillars with like one that is a human shaped hole in the pile of snow after the tall one)

## Design

- `springs.md` §14 (the castle check: §14.1 status, §14.2 shortfalls, §14.3 feature additions).
- `11-castle.md` "Owner change".

**Changes from the design (binding):**
1. **Cut:** rising pillars.
2. **No activity.** This is all walking: no framework activity, no HUD capsule.
3. **The peak moment** uses `setPresenceFx('peak')` from the framework, so others see a sparkle burst on the climber. Show the local burst immediately.
4. **Pillar chimes** register sfx names only (sound is off). The visible part is a small frost sparkle on each landing.
5. **The rail corridor** was cleared by rail's R1 (corridor moves only; fortress.ts's hall untouched). The Frostgate halt is at θ 318.94–326.08, outer side. You verify zero `conflicts(6)` hits and zero unexplained `heightDelta(14)` hits. The corridor terrain is permanent from F3 (FEATURES §2.13).
6. **Dev flag** `?castle=pillars|peak` (from §14.3) places the camera or the player at the pillar line or on the top pillar.

## What to verify and fix first (P0)

Check against the finisher's build. Fix in the castle files you now own; keep the finisher's art intact.

1. **Ceiling.** A jump from the 6 m pillar puts the head at about 9.3 m above the floor (feet apex 6 + 1.56, plus the 1.76 m capsule). The head must stay at least 1 m below anything above the pillar line: the walls rise to `F + HALL.H` (10.5 m) and the hip roof above them, so it should pass; check that no roof, beam or chandelier collider hangs lower there (the chandeliers are at z −12 and −13.4, well clear).
2. **Pillars.**
   - Count 5–6, heights about 1.0, 2.0, 3.0, 4.0, 5.0 and 6.0 m.
   - Each step up is at most 1.1 m. Gaps are at most 1.6 m edge to edge (§14.2's layout uses a 3.03 m pitch and r ≥ 0.9).
   - **Flat-topped cylinder colliders, r ≥ 0.9 m.** The visible domes rise at most 0.25 m above the collider top.
   - Soft, rounded snow with blue shading.
3. **The snow pile and hole.**
   - The pile sits just past the tallest pillar. The hole faces P6 (4b); its height and the pile's distance come from 4c; it is at least 0.5 m deep.
   - The silhouette is a child-sized cartoon figure with arms up.
   - The inside is shaded #7fa6d6 against the pile's #f4f7fb.
   - A compound collider leaves a slot at least 1.0 m wide and 2.2 m tall, with **no collider inside the hole**.
4. **Placement.** The finisher has built the hall: use `sectors/castle/fortress.ts` as it stands as the reference, not §14.2.
   - `HALL = { HX: 15, Z0: −23.6, Z1: −4.6, F: 1.8, H: 10.5, … }`; `PILLARS` at x = −12.4 + i·3.3, z −20.2, heights 1–6 m, r 1.0 (colliders r 0.96, tops 0.14 m below the visible domes), so **P6 = (4.1, −20.2)**; the pile at P = (7.5, −18.2); the throne at (12.9, −11).
   - §14.2's layout (P1 (−6.0, 7.0) … P6 (−6.4, −8.0), pile at (−6.0, −11.5)) is only a fallback if the finisher's pillars are missing when you start. The file may still be mid-edit; re-read it before you change anything.
   - Keep the snowflake floor, the fallen chandelier and the nods.
4b. **Aim the hole at the tallest pillar** (the critique measured the face 67° off). In the pile block (fortress.ts, about line 456) the face points along local +z, which `lp()` maps to world (sin yaw, cos yaw); today `yaw = Math.atan2(-0.8, 0.6)` faces (−0.8, 0.6). Use `yaw = Math.atan2(P6.x - P.x, P6.z - P.z)` (about −120°) so the face looks straight at P6.
   - Keep the spilled snow (the chunks and domes at local z 1.0–3.6) clear of P6's base: P6's collider edge is only about 3 m from P, so trim the spill to local z ≤ 2.0 or move the pile out (below).
4c. **Make the natural move land in the hole.** The walker moves at WALK = 9 m/s with g = 26, jumps at 9 m/s (apex 1.56 m), and its capsule is r 0.38 and 1.76 m tall. Simulate it (a small script or a pure helper in `tests/castle/`) and tune the pile's distance from P6 along the P6→pile line, the hole's height and the face's tilt (today −0.12 rad) so that:
   - **stepping off P6 toward the pile at WALK** (keyboard, or the touch stick at full deflection) crosses the face plane with the whole capsule inside the slot. Today's face is about 2.3 m from P6's edge, so a walk-off arrives about 5 m up and hits the top of the pile;
   - the slot opening is at least 1.0 m wide and at least 2.2 m tall (the capsule plus a usable window), with **no collider inside it** and at least 0.5 m of depth;
   - **a jump off P6 toward the pile** lands on the pile's soft top or back slope, never stopped in mid-air by a slot collider;
   - everything stays inside the hall (x ≤ 14.3 inside the wall, clear of the throne dais).
   - Print the numbers (distance, hole bottom and top, tilt, the walk-off's crossing height and the jump's landing point). If the hall can't fit it, report that with the numbers before moving any pillar.
5. **Spots.** `throne`, `fountain` and `gate` stay valid and truthful.

6. **Soft landing (P0).** Entering the slot, or landing on the pile, gives a snow puff, and once per session the standard toast "Soft landing" (accent colour, FEATURES §0.8). Detect it in your one `useFrame` (a box test on `player.pos`, within 60 m of the hall).

## Extras (P1, after P0 is committed)

- **Frost hint.** Standing on a pillar makes a faint glowing frost path toward the next pillar's top. Off under reduced motion.
- **Peak moment.** Standing on the tallest pillar sends a swirl of snow sparkles and `setPresenceFx('peak')`, at most once per 30 s.
- **Chimes.** A sparkle on each landing; sfx registered by name only.

## Your files

- `src/features/castle/**`: entry plus a small World with one `useFrame`, distance-gated to within 60 m of the hall.
- `src/world/sectors/castle/*`, `src/world/sectors/CastleSector.tsx`, `src/world/sectors/biomes/castle.ts` (only if needed), `src/world/places/IceCastle.tsx`.
- `tests/castle/**`, only if you add pure logic.

**Off-limits:** FEATURES §3.1.

## Interfaces

You consume: `setPresenceFx`, `forEachRemote` (to show others' peak bursts from `fx`), `scriptInput` (headless climb tests; `touch: true` routes the stick through the touch walk mapping), `registerSfx` and `sfx`, `useGame.toast`, `prefersReducedMotion`, `featureOn('castle')`.

## Budgets

| Item | Budget |
|---|---|
| Draws | ≤ 3 added (sparkles instanced) |
| Triangles | ≤ 8k |
| Colliders | 0 new, except to fix pillars, pile, ceiling |
| drei `Text` | 0 |
| Lights | 0 |
| Shadow casters | 0 new |

The part must stay within MASTER's sector and POI budgets.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/castle|world/sectors/(castle|CastleSector|biomes/castle)|world/places/IceCastle)"`
2. **Hall shots:** the pillar line from the doors, from the pile looking back, and the hole close-up. Use `node scripts/shoot.mjs --part 11 --views …` or `--cam`. Then `--spots`, and `--census --calls` for part 11 and the castle POI.
3. **Climb test, headless.** `node scripts/shoot.mjs --part 11 --query "play=1&castle=pillars" --js "<script>"`. The script:
   - teleports onto P1's top;
   - for each next pillar, uses `__codemas.activity.input({moveY: 1, primary: true})` for about 0.4 s and then waits;
   - prints `player.pos.y` and `player.grounded` after each hop.
   - All six tops must be reached. The highest head position must stay at least 1 m below the ceiling.
   - Run it with `&fps=30` and `&fps=120` as well: the walker now integrates the same at every refresh rate (FEATURES §2.2), and the climb must too.
4. **The hole,** exactly as the owner pictures it: stand on P6's top facing the pile, then `__codemas.activity.input({moveY: 1})` until grounded. The capsule enters the slot without touching a collider inside it; print the path (y and the distance from the face every 50 ms) and the capsule's lowest y. Run it twice: on keyboard input, and with `touch: true` (the touch stick at full deflection). Then a jump-off (`moveY: 1, primary: true`): it lands on the pile, and the soft-landing puff and toast fire once.
5. **Corridor:** `--js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` reports zero hits (or explained height deltas).
6. **Spots after the pile moves:** `--spots` for the castle: `throne`, `fountain` and `gate` are valid, and none sits in the slot or under the moved pile.

## Definition of done

- **P0:** pillars climbable by jumping, the ceiling clear, the hole facing P6 and entered by a walk-off from P6 (keyboard and touch) with no collider inside, a jump-off landing softly on the pile, spots valid, soft landing.
- **Then P1:** the frost hint, the peak moment, chimes.
- tsc passes, the budgets are met, and your report includes the climb printout and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- Original architecture and nods only. In game there are no character names, likenesses, songs or logos; the snowman is generic.
