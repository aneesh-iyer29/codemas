# Builder brief: `springs` (wave 3, first in line)

**When:** you start as soon as rail's R1 (the corridor pass, which edits sector 7's files) is committed and a wave-2 slot frees (FEATURES §4.1). You are the first wave-3 builder and the latest big start, so keep to the P0 line first.

## Goal

The Great Geyser erupts on a shared 24 s schedule and launches anyone standing on it. A parasol opens for a steerable
glide back down. Players soak in the hot pools with snow monkeys who come and sit beside them. A steam-vent stair
climbs a rock chimney to a little sky bath at the top.

## The owner's words

> for the springs, idk i don't have anything in specific maybe see if theres smth similar based on what i've given so far

## Design

`springs.md` §0–§13. Its §14 (the castle check) goes to the `castle` builder in wave 3; ignore it.

**Changes from the design (binding):**
1. **Unified framework API** (FEATURES §2). Two activities:
   - `geyser`: movement **motor**; pointer keep; continues through menu, map, modal, hidden and unlock; touch stick plus a Fold button; `allowDiscovery: true` (flying over a site counts).
   - `soak`: pose; pointer keep; continues through everything; touch look.
   - Your `MotorFrame` maps to FEATURES §2.2's `MotorFrame`, which is adapted to one physics step per frame: the collider's pose only updates inside Rapier's step, so the controller can't be sub-stepped.
     - `m.dt` is the real frame time, capped at 1/15 s. Sub-step your own integrator (the push, gravity, steering, drag) at 1/120 s inside `motor()`, then call `m.slide(disp)` **once** with the frame's summed displacement. Read `grounded` and `hitCeiling` on the next frame.
     - Gravity is yours; the driver adds none in motor mode. `vel` is yours and persists across frames.
     - `m.place()` and `ctx.teleport()` are queued to the top of the next tick (FEATURES §2.8).
     - The ascent's closed form `ascentY(τ)` stays: each frame, slide by the difference between `ascentY` at the new τ and your current height, so 30, 60 and 120 fps follow the same curve.
   - **Presence classes** (FEATURES §2.9): `geyser` is `move` (up to 5 Hz, plus an immediate packet on each phase change); `soak` is `event` (on change, plus a 2 s heartbeat).
2. **Exits.**
   - The first Esc frees the mouse (the unlock policy is continue).
   - The next Esc calls `requestExit('escape')`. In the air, veto it and begin the gentle "Land" descent (−12 m/s), then `end('done')` on touchdown. On the ground, allow it.
   - **The × is never vetoed.** In the air it ends at once with `fadeTeleport` (≤ 600 ms) to `findStandSpot` below you; the move is queued and lands at the top of the next tick. If no stand spot is found within 6 m, use the nearest boardwalk or plaza point you list in `tuning.ts`.
   - **Touchdown.** The design's 0.3 s momentum carry into walking is dropped: the walker rebuilds its motion from the keys every frame (FEATURES §2.8). Instead, bleed sideways speed over the last 0.3 s above the ground, so the hand-off doesn't jolt.
   - E or the HUD "Land" button stays the gentle way down.
3. **Presence.**
   - `act {k: 'geyser', ph: 0 ride | 1 glide | 2 fold | 3 land, s: vent, t0}`;
   - `act {k: 'soak', s: seatIndex, t0}`;
   - `act {k: 'geyser', ph: 4 hop, s: ventIndex, t0}` for a vent hop (below); remotes draw it with the ride pose and the shared `hopY(τ)`, and play that vent's burst at `t0` (deduplicated by id and `t0`);
   - plus `vel` and `warm`: **whole seconds** of toasty left, 0–255 (180 after a soak), never the design's wall-clock timestamp (FEATURES §2.9, §8.26).
   - Register both presence views. Draw remote parasols and towels on `remoteAnchor`s from your World.
4. **Interactables** use the framework prompt system: `label()` returns `{text, key?, ring?}`. Keep the default `reach: 'band'` (horizontal radius plus a band of [−0.5, 2.2] m from your feet, FEATURES §2.7): the chimney ledges are 6.5–7.5 m apart, so a ledge's prompts never show from the level below. Priority stays 0, so gifts always win.
   - **Rings while walking.** The geyser's countdown ring ("Stay on the vent to ride the eruption") and the vent's 1 s hold ring are world prompts, so their values go through `setPromptRing(v)` (prompts.ts); inside an activity use `ctx.setRing`.
5. **Vent hops are the geyser motor's `hop` phase** (FEATURES §2.8 and §8.18: `launchPlayer` is gone, because the walker rebuilds its horizontal motion from the keys every frame and uses g = 26, so it can't carry a hop).
   - **Trigger** (walking, no activity): your feet within 1.1 m of a vent's centre, grounded, and the shared `input` (input.ts) shows no move and no jump for 1.0 s. Any input resets the ring.
   - Then `startActivity('geyser', { vent, phase: 'hop' })`. The hop uses springs' own integrator: vy climbs at 80 m/s² to 15 m/s over the 0.35 s push, then g = 14 to the apex 11.9 m above the vent at 1.43 s; the 2.5 m/s nudge toward the next ledge runs the whole time, input adds up to 4 m/s, and horizontal momentum is kept.
   - At the apex the parasol opens and the normal glide (§3.4) takes over, exactly as after the geyser ride. Touchdown ends the activity with `end('done')`.
   - Re-simulate the hop at frame dt 1/30, 1/60 and 1/120: the apex is 11.9 m ± 2% and the landing point on the next ledge moves by less than 0.3 m.
6. **Auto-open.** In sector 7, `registerFallHook` starts `geyser` in the glide phase when vy < −8 and clearance is over 3.5 m. Call `prefetchActivity('geyser')` once the player is within 60 m of the geyser fence or the stair, so a launch, a hop or a catch never waits on the chunk.
7. **`progress.ts` is framework-owned:** `saveProgress('springs', …)` and `loadProgress`. The `activity_progress` table moved to 0002.
8. **SQL** goes in `supabase/migrations/0010_springs.sql`: `book_signatures`, `read_book` and `sign_book` only.
   - `revoke … from public, anon`; `read_book` may be granted to anon.
   - Register the error codes your RPCs raise.
   - Usernames in the book are an owner question; the default is yes, signed-in players only.
9. **Local mode** uses `kernel.kv` (`act:<user>:springs` moves to `progress.ts`). The seeded `book:sky-bath` signatures appear only when `kernel.demo` is true; in production local mode the book shows your own signature alone, with no invented names (FEATURES §2.12).
10. **Cut:** the crater spout. Ghosts are dev-only (`?ghosts=1`), never on by default.
11. **The chimney moves off the railway.** The design's site at world (−184.30, 219.22) sits on the rail line (θ 220.1, d +0.9).
    - Move the core to sector (u 262, v 46), about world (−170.8, 203.9), r about 266, roughly 18 m inside the ring.
    - Recompute the chimney-local → world frame from the new core.
    - Re-aim the foot bath.
    - Validate:
      - at least 6 m from the rail centreline (`trackCoords`) and outside every halt reserve;
      - r ≤ 272 and |off| ≤ 12.5°;
      - at least 12.5 m from pools, mud and racks;
      - reachable by glide from the Great Geyser (vent at about (−125.86, 155.43)).
    - If that site fails, pick the nearest one that passes and report it.
12. **The rail corridor in sector 7** was cleared by rail's R1 (train.md §4.8's moves, corridor only); read rail's R1 report before you start. Keep it clean: after your own edits, `conflicts(6)` reports zero hits in `sector-7` and `poi-springs`, and `heightDelta(14)` zero unexplained hits. The Steam Hollow halt (θ 210.88–217.94, outer side) belongs to rail: keep its reserve clear. The corridor terrain is permanent from F3 (FEATURES §2.13).
13. **Shared clock.** The geyser cycle reads `worldSec()` (FEATURES §2.11), never `now()`.
14. **Kept unchanged:** the 24 s cycle, ascent (apex about 32.9 m at 2.48 s), glide (sink 2 m/s, 3.2 outside sector 7, reach about 144 m, 75 s limit), the 25 soak seats, deterministic visiting monkeys, and toasty.

## Your files

- `src/features/springs/**`: entry, tuning, vents, glide, soak, monkeys, parasol, book, api, HUD.
- `src/world/sectors/springs/*` (including `seats.ts`, `chimney.ts`, the `steam.tsx` edits addSource, burst and reserve, `landmarks.tsx`, `layout.ts`, `kit.ts`), `src/world/sectors/SpringsSector.tsx`, `src/world/sectors/biomes/springs.ts`, `src/world/places/HotSprings.tsx`.
- `supabase/migrations/0010_springs.sql`, `tests/springs/**`.

**Off-limits:** FEATURES §3.1, and sector 11. The castle check is not yours.

## Interfaces

**You consume:**
- `registerActivity`, `ActivityModule` (`motor` and `pose`), `ActivityInput`, `CameraOut` with `showSelf` (glide third person), `HudSlot` (`card` for the book, `layer` for spray and warm), `setHud`.
- `registerFallHook`, `findStandSpot`, `fadeTeleport`, `worldSec`, `trackCoords` (validation only), the shared `input`, `setPromptRing`. (`launchPlayer` no longer exists.)
- `saveProgress`, `kernel`, `registerPresenceView`, `remoteAnchor`, `injectRemote` (dev ghosts), `featureOn('springs')`.

**You provide:** nothing to other features.

## Budgets

| Item | Budget |
|---|---|
| Idle | ≤ 6 draws |
| Near static | ≤ 6 draws |
| Dynamic | ≤ 7 |
| Active extra | ≤ 4 |
| Triangles | < 30k |
| Colliders | ≤ 10 (the chimney's 6 included) |
| drei `Text` | 0 |
| New sprites | 0 (reuse steam.tsx) |
| Lazy chunk | ≤ 15 KB gz |

One `useFrame` per part (the sector's existing one may host your updates).

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/springs|world/sectors/(springs|SpringsSector|biomes/springs)|world/places/HotSprings)"`
2. `npm test -- tests/springs/` (pure modules; the shared loader in `tests/setup.mjs` covers any `config.ts` or `shape.ts` import):
   - the ascent apex and time match §3.3 within 2%, driven through the same per-frame sub-stepping `motor()` uses, at frame dt 1/30, 1/60 and 1/120;
   - the vent hop's apex is 11.9 m ± 2% at the same three frame rates, and each stair step from the table in §3.6 lands on the next ledge;
   - glide reach is within 5%;
   - the schedule phase comes from `worldSec`;
   - monkey arrivals are deterministic for the same (seat, t0, id);
   - `warm` encodes to whole seconds in 0–255.
3. **Launch:**
   - `node scripts/shoot.mjs --part 7 --query "play=1&hud=1&activity=geyser&vent=great" --wait 2500 --cam live` (mid-ascent);
   - the same with `--wait 6000` (gliding);
   - add `wt=<an ISO time at a burst>` for an eruption view of the column from the plaza;
   - **refresh rate:** the mid-ascent shot with `&fps=30` and with `&fps=120`, printing the feet height with `--js`: both within 2% of `ascentY` at that τ.
4. **Soak:** `--query "play=1&hud=1&activity=soak&seat=poi-3" --wait 40000 --cam live`. Monkeys should arrive at +5, +16 and +35 s.
5. **Chimney:**
   - shots of the new site;
   - `--js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` reports zero hits in your parts (or explained height deltas);
   - `--terrain --spots` for part 7;
   - from a ledge, a dev check that the ledge prompts don't show on the level below;
   - a hop: `--query "play=1&hud=1&activity=geyser&vent=L0&phase=hop" --wait 1400 --cam live` (near the apex), then `--wait 4000` (gliding onto L1).
5b. **Prompts:** `--js "__codemas.activity.promptAudit()"` for the springs POI and the stair lists nothing unexplained.
6. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('geyser', {vent: 'great'})"` and the soak equivalent. Repeat with `--query "touch=1" --size 844x390`.
7. **Census:** part 7 `--census --calls`, against the baseline.

## Definition of done

- **P0:** the geyser launch, glide (steer, fold, reopen, land), soak with monkeys at the POI seats, Esc and × at any moment (including mid-air), touch controls, presence, the same flight at 30 and 120 fps.
- **Then P1:** the chimney climb, sky bath and visitors' book (Supabase and local), the vents as the geyser's `hop` phase, visiting monkeys at the other seats, warm.
- tsc is clean, the budgets are met, and your report includes the chimney site numbers and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- The snow monkeys and the parasol are original, generic designs.
