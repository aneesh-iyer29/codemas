# Builder brief: `sled` (wave 2)

## Goal

Sled down from the hills behind the house through a snowy forest, dodging obstacles. Hitting a tree sends you back to
the top. At the bottom you glide into the yard of the warm, lit house (the Giver-inspired POI, now called
"Elsewhere"), and its door opens for you. The day's clue, when it is hidden here, is inside.

## The owner's words

> for the mill, make it instead like the stuff from the giver and have it so they can like sled through a forest of
> trees and avoid the obstacles to then end up at the house (if they hit a tree they go back to the start so the hard
> part is just getting to the house and the clue would just be inside it)

## Design

`sled.md`, all sections. Also 02-mill.md's "Owner change": the house is built by the world finisher. You add the door, the gate and the course.

**Changes from the design (binding):**
1. **The POI rename to "Elsewhere"** is done by the framework in config.ts (an owner question). Do not edit config.
2. **Paths.**
   - `src/activities/sled/*` becomes `src/features/sled/*`.
   - `src/world/props/sled.ts` becomes `src/features/sled/sledProp.ts`.
   - `scripts/sled-sim.ts` stays a script (Node 25 runs `.ts`; import pure modules with `.ts` extensions).
   - Course data stays in `sectors/mill/run.ts` (pure); `course.tsx` stays in the sector folder.
3. **Framework names.** Activity `sled` (pose; pointer free; menu, map, modal and hidden all pause; presence `move`; touch `halves`).
   - The first Esc vetoes with `requestExit('escape') → false` and shows the paused sheet. The next Esc, or [Leave], ends the run.
   - The × always ends immediately.
   - The crash fade (0.25 / 0.35 / 0.35 s, caption "Back to the top") and the entry fade (0.35 / 1.4 / 0.4 s) use `runTransition`. Exits and teleports are queued by the framework and land after the physics step (FEATURES §2.2, §2.8): never move the player body yourself.
   - **Keys.** While the sled is active, Space, Enter, Shift and the arrows reach you through `input` with the browser default prevented (FEATURES §2.4). "Keep sledding" on the paused sheet reads `input.confirmPressed`. Focus goes to the capsule, never to a sheet button, so Enter can't press [Leave] by accident. M opens the map, which pauses the run (the table in FEATURES §2.3 overrides the design's "M ignored"). No binding uses Ctrl or Meta.
   - **Frame time.** `update()` runs in the activity tick (priority −3), before CameraDirector (−1) applies your rig verbatim, so the camera and the sled never drift apart by a frame. `dt` is the real frame time, capped at 1/15 s. Keep the design's 120 Hz physics as fixed 1/120 s sub-steps with an accumulator inside `update()`, and interpolate the drawn pose between the last two steps. A run must give the same result at 30, 60 and 120 fps (verification 2).
4. **dayStore and the noon roll-over** become `useDay()` and `onDayChange()` from `src/lib/clock.ts`.
5. **The Giver colour is P0, in a minimal form** (FEATURES §7 and §8.21: the owner's "stuff from the giver" lives in the colour, so a full-colour run would miss the ask). GradeEffect is framework-owned; its P0 has `saturation` and `keepRed` only.
   - On enter: `pushEnv('sled', { grade: { saturation: 0, keepRed: 1 }, forestLod: { near: 60, mid: 280, shadowReach: 60 } })`. The world goes grey and only reds keep their colour: the sled, the start ribbon, the post tops and the house door.
   - Progress p = s_max / 498 uses the furthest s reached this run, so it never goes backwards. Saturation stays 0 up to p 0.25, then rises along a smoothstep to 1 (today's look) at p 0.92. Re-push with blend 0 only when the value moves by 0.01 or more.
   - On a crash it snaps back to 0 during the white hold.
   - **The flood on arrival** (s ≥ 498): saturation 1.23 for 2 s (the design's HueSaturation 0.30 measured against today's 0.14), then back to 1 over 3 s. Exit with `popEnv('sled', 1.5)`, so leaving mid-flood eases out.
   - Only the local rider sees it. `&grade=0.4` freezes p for shots.
   - P1: the per-section hue bands of the design's grade table (golds, then greens, then blues) need GradeEffect's `hue` band, which is framework P1. Don't build your own effect pass.
   - GradeEffect replaces an existing pass, so it costs nothing extra on the low tier. If a measurement says otherwise, report it; the fallback is desaturating the course's own materials.
6. **Imports from the framework:** `CulledInstances` (from Forest.tsx, for the treeline firs) and `Biome.pineVeto` (implement it in `biomes/mill.ts`).
7. **Gift reach through walls.** In `places/Mill.tsx`, at module load, call `registerSpotReach('mill', (spotId, local) => …)` (FEATURES §2.7). Return false for `wheel`, `sacks` and `cart` unless `local` is inside the room's interior box, and true for every other spot. HiddenGifts keeps its 3.4 m sphere and adds `when: () => spotReach(…)`, so a gift can't be taken through the window wall. No edits to places/index.ts or HiddenGifts. This replaces the design's own HiddenGifts edit.
8. **SQL** goes in `supabase/migrations/0004_sled.sql`, using `current_day()` from 0002 in `record_sled_run`.
   - `record_sled_run`, `my_sled`, `sled_board` (`sled_board` may be granted to anon).
   - `revoke … from public, anon`.
   - Register the error codes `NOT_RELEASED`, `BAD_INPUT`, `BAD_TIME` and `TOO_SOON`.
9. **Local mode.** Use `kernel.kv`: `sled:<day>` keeps your own times in every build. The seeded board rows with the demo names appear only when `kernel.demo` is true (dev builds or `?demo=1`). In production local mode the "Fastest today" list is hidden and the finish toast shows only your own best. Before the Supabase board goes public (P1), `start_sled_run()` issues a run token at push-off, and `record_sled_run` rejects a time under 40 s or one that arrives sooner after its token than the time it claims (FEATURES §2.12).
10. **The memory rider** (the golden rider) is P1. It shows no name and is not presented as a player, so it may run without `kernel.demo`. Draw it yourself in your World, not through `injectRemote`, so it gets no name tag.
11. **Cut:** carollers and the carol.
12. **Presence:** class `move` (up to 5 Hz while riding, plus an immediate packet on each phase change; FEATURES §2.9). `act {k: 'sled', ph, s: <metres along the run>}` plus `vel` and `tp`. Register the `sled` presence view (pose `sled`, lean) and draw remote sleds on `remoteAnchor`s, one instanced draw.
13. **The rail corridor in sector 2** is yours (train.md §4.8). The "Elsewhere" halt reserve (θ 60.88–67.94, outer side) belongs to rail: keep it clear. `conflicts(6)` must report zero hits in `sector-2` and `poi-mill`, and `heightDelta(14)` zero unexplained hits. The corridor terrain is permanent from F3 (FEATURES §2.13): build on it, whatever the flags.
14. **The frontier is frozen.** If frontier art (r > 552) sits on the course strip, file a request; don't edit `src/world/sectors/frontier/**` or Details.tsx.
15. **Budget check and distance mounting.** Sector 2 (r 371–840) is in view from much of the world, so the course art can't sit in the sector chunk at full cost.
   - Only the ribbon (1 merged draw) mounts with the sector. Everything else (obstacles, posts, start scene, finish arch, treeline firs) goes behind `Detail` or `useNearLatch` around the run, which shader-warms it before it shows (FEATURES §2.14). Merge the props by material.
   - Measure sector 2's census before adding the course. If the course (about 20 static draws plus 1 shadow) would push the sector over MASTER's 240 census or 140 calls, merge ribbons and obstacle types until it fits, and report it.
   - The course colliders at r < 600 stay mounted with the sector (they are not drawn).
16. **Colour in the HUD.** The activity bar's progress line and the toasts use the accent (`--os-accent`), not red (FEATURES §0.8). The red stays in the world: the sled, the ribbon, the post tops, the door.
17. **The glide.** The scripted glide after the finish slows from 6–9 m/s to 0, so it is slower than walking; Esc and × already skip it straight to the porch (FEATURES §0.7). Show "Esc  Skip" (touch: a Skip button) in the hint while it runs.
18. **Prompts.** Unfound gifts and presents win (priority 10) over the sled prompt and the door (0). Keep both at least their radius + 1 m from the `wheel`, `sacks` and `cart` spots, or explain the overlap: `__codemas.activity.promptAudit()` lists any that aren't.

## Your files

- `src/features/sled/**`: entry, SledActivity, physics, SledHud, SledDoor, state, sledProp, api.
- `src/world/sectors/mill/*` (including the new `run.ts` and `course.tsx`), `src/world/sectors/MillSector.tsx`, `src/world/sectors/biomes/mill.ts`, `src/world/places/Mill.tsx`.
- `supabase/migrations/0004_sled.sql`, `scripts/sled-sim.ts`, `tests/sled/**`.

**Off-limits:** FEATURES §3.1 (config.ts, Forest, shape.ts, HiddenGifts, places/index.ts, the frontier).

## Interfaces

**You consume:**
- `registerActivity`, `ActivityModule`, `ActivityInput` (halves on touch: `moveX` −1/+1, both halves give `brake`).
- `CameraOut` with `showSelf: true`, `runTransition`, `teleportPlayer`, `findStandSpot`, `pushEnv` and `popEnv`.
- `CulledInstances`, `useDay`, `onDayChange`, `kernel` (with `kernel.demo`), `registerErrorCodes`, `registerPresenceView`, `remoteAnchor`, `HudSlot`, `setHud`, `featureOn('sled')`.
- `registerSpotReach` and `spotReach` (prompts.ts), `Detail` / `useNearLatch` for the course art, `__codemas.activity.promptAudit()` and `__codemas.rail.heightDelta` for checks.
- Add `__codemas.sled = { reach(spotId, x, y, z), … }` (your own hook over `spotReach('mill', …)`, taking POI-local coordinates) next to the design's `input`, `setS`, `crash`, `finish` and `door`.

**You provide:** house anchors in `mill/poi.ts`: `HOUSE.interior`, `DOOR`, `PORCH`, `SLED_SPOT`, `BACK_GATE`, `GLIDE`. Use them yourself. If the finisher's house differs, use the design's fallback: door at local (0, 6), glide to (7, 14).

## Budgets

| Item | Budget |
|---|---|
| Idle | ≤ 6 draws |
| Near static | ≤ 25 draws |
| Active extra | ≤ 6 |
| Triangles | ≤ 160k (ribbon about 8.2k plus about 230 firs) |
| Colliders | ≤ 40 |
| drei `Text` | 1 (the start sign) |
| Lazy chunk | ≤ 35 KB gz |
| Shadow casters | ≤ 1 added |

One `useFrame` (course art: memory rider and notes, gated by distance). The physics runs as fixed 1/120 s sub-steps inside `update()`. Idle means the sector in view from afar: the ribbon only.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/sled|world/sectors/(mill|MillSector|biomes/mill)|world/places/Mill)"`
2. `node scripts/sled-sim.ts` should reproduce the design's numbers: floor about 44.1 s, autopilot about 48.0, Guide about 55.8, keyboard bot about 56.2, and no steering crashes at s 102. Every crash in the obstacle table must reset to the top. Then run the Guide and the keyboard bot through the same accumulator `update()` uses, at frame dt 1/30, 1/60 and 1/120: the times agree within 0.1 s and the crash list is identical.
3. `npm test -- tests/sled/` (the shared loader in `tests/setup.mjs` lets the test import `shape.ts` and `config.ts`; FEATURES §2.1): `frameAt` continuity, `surfaceY` matching the carved terrain within 5 cm, and edge crash rules.
4. **Terrain:** `node scripts/shoot.mjs --part 2 --with frontier --terrain --views none`, and course shots from the design's camera table (§12). Start at s 4 with `--cam "abs:726.7,52.2,-413.3>697.6,48.6,-407.0"`; also each section and the finish arch.
5. **Activity:**
   - `--query "play=1&hud=1&activity=sled&at=230" --cam live --wait 1500`
   - `--query "…&activity=sled&bot=1" --js "new Promise(r => setTimeout(r, 30000))" --cam live`
6. **Door states:**
   - `--query "sledDoor=open"` and `"sledDoor=shut"`, shooting the porch.
   - `--spots`: the spots `wheel`, `sacks` and `cart` are inside, their labels are truthful, and the ids are unchanged.
   - A gift prompt through the window wall must not appear: with `--js`, `__codemas.sled.reach('wheel', <a point outside the wall>)` is false and a point inside the room is true. Then `--query "play=1&hud=1"`, stand outside the window with `--js` (`__codemas.teleport(…)`) and print `__codemas.useGame.getState().prompt`: it is not the gift.
   - `--js "__codemas.activity.promptAudit()"` lists nothing for the mill (or the report explains each entry).
7. **Conflicts:** `--js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` for part 2 reports zero hits (or explained height deltas).
8. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('sled', {})"`, then the same with `--query "touch=1" --size 844x390` (halves overlay).
9. **Census:** part 2 `--census --calls`, against the baseline and within MASTER, from far away (the ribbon only), and at the start, mid-run and the finish with the latched art in.
10. **Colour:** shots with `&grade=0`, `0.3`, `0.6` and `1` (obstacles read dark against white even when grey; reds kept at the top; full colour at the lane home), and one 0.5 s after the finish (the flood). Then leave mid-run and check the grade returns to neutral.
11. **Refresh rate:** a bot run with `?fps=30` and with `?fps=120` (`--query "…&activity=sled&bot=guide&fps=30"`) finishes with the same time within 0.1 s.

## Definition of done

- **P0:** course, crash reset, assists (tip at the 3rd crash, easier run at the 5th, Guide at the 10th), finish, glide (skippable), the door opening, the clue reachable inside (and only inside), the Giver colour (grey with red kept, colour returning down the run, the flood on arrival), Esc, Enter, × and touch, presence.
- **Then P1:** times and the board (Supabase with run tokens; the local board only with `kernel.demo`), the memory rider, the per-section grade bands.
- tsc is clean, the budgets are met, and your report includes the sim output and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- The house is an original cottage. No book text, character names or covers in game.
