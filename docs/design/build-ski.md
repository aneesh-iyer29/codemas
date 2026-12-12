# Builder brief: `ski` (wave 2)

## Goal

Make the ski hill real:
- ride the chairlift up, away from the tree;
- ski one of three runs of rising difficulty;
- keep your momentum all the way down the spoke and back into the tree clearing.

## The owner's words

> for the ski lodge, make it so they can actually go skiiing down a hill and that the momentum carries them back into
> the center area (ski lift goes up going away from the tree) and have like a few hills ranging in difficulty with slopes maybe

## Design

`ski.md`. All of it except §4.8 (Eagle Jump) and phase 2. It covers decisions (§0), experience, controls, mechanics §3.1–3.13, layout §4, art §5, multiplayer §6, UI §7 and testing §12.

**Changes from the design (binding):**
1. **The pad stays at 0 m: fallback B.**
   - Do not add `POI_PAD_Y` or `padLift`, and do not edit shape.ts.
   - Implement lane smoothing in `biomes/ski.ts`: cancel `drift` and add the dish.
   - Add a virtual glide assist active only in ski mode, chosen automatically where the real grade is short. Its grade comes from change 16, not the design's 1.7°.
   - Reason: a +5 m pad would force a 7% grade on the ring railway at h3. MASTER's terrain rules hold.
2. **`drift(x, z)`** is imported from `biomes/util.ts` (the framework moved it there).
3. **Paths.** Feature code goes in `src/features/ski/**`, replacing `sectors/ski/skiing/*` and `src/ui/ski/*`. `liftTiming.ts` may live in `sectors/ski/` because the lift art uses it. Both locations are yours.
4. **Framework.**
   - Activities `ski` (pose; pointer keep; menu, map, modal, hidden and unlock all pause; presence `move`; touch stick plus a Hop button) and `lift` (pose; pointer free; continue; presence `event`; a "Skip to the top" button). FEATURES §2.3 is binding.
   - Physics runs inside `update()`, with substeps from `motion.ts` `Substepper(120)`. The frame's dt now matches real time on every screen (one physics step per frame), so the sim's numbers hold at 30, 60 and 120 Hz.
5. **Collider tags.** The ground handle comes from `colliderTag(h) === 'ground'`. Jumps and rails use `StaticColliders tag="rideable"` in your own sector files. There are no Ground.tsx edits.
5b. **The corridor terrain is permanent** (FEATURES §2.13): the ground you sample already includes the rail bed in every build, whatever the flags.
6. **Text.** At most 1 drei `Text` in the whole sector. Trail signs, the start banner and the trail-map labels use the shared `TextAtlas`. The design's 6 + 1 `Text` exceeded the sector budget of 4.
7. **No Menu rows.** **V** toggles the camera between behind and first person, saved with `setSetting('ski.cam')`; C is the crouch, and no binding uses Ctrl or Meta (Ctrl+W closes the tab mid-run). Speed units are a setting with no row: `ski.units`, default mph (an owner question).
8. **SQL** goes in `supabase/migrations/0005_ski.sql`, normalised:
   - `user_id → public.profiles(id) on delete cascade`;
   - `current_day()` from 0002 (there is no `puzzle_day()`);
   - uppercase error codes (`NOT_SIGNED_IN`, `BAD_RUN`, `BAD_TIME`, `TOO_SOON`, `DAILY_LIMIT`), registered with `registerErrorCodes`;
   - `revoke … from public, anon` and grant to authenticated. `ski_leaderboard` may also be granted to anon.
9. **Local boards** use `kernel.kv`. Fake rows at par × 1.04–1.45 appear only when `kernel.demo` (dev builds or `?demo=1`); in production local mode the board is hidden. Before the Supabase board goes public (P1), `start_ski_run()` issues a run token and `submit_ski_run` rejects times under the run's floor measured from it (FEATURES §2.12).
10. **Cut:** phase 2 (Eagle Jump, ambient skiers) and the Menu rows. **P1:** Fox Trail (untimed blue with rollers), timing and boards, the first-person camera, the trail-map window.
11. **The clearing stop. No Center edits.** The design's |lat| ≤ 4 search can't work: the gateway posts at r 92.5 have inner faces at |lat| 3.8, so "3 m before the first collider" would mean r ≥ 95.5, outside the clearing. And the 49–89 m zone has walkway props at small |lat|: the signpost (49.6, −2.55), lanterns at r 52 and 64 (|lat| 2.6), bollards at r 43.6 and 47.2 (|lat| 2.2), crossbucks at r 40.1 (|lat| 2.4) and the light arches (centred on the axis, posts to the sides). So:
    - **Lane centring** (the 0.5·clamp(lat/6) pull and the yaw ease) continues from r 104 down to **r 85**, so the skier threads the 7.6 m gateway gap on the axis.
    - **The gate posts are bump obstacles** under the normal obstacle response (a glancing touch slides, a square hit bumps). Never a tumble at the gate below 7 m/s normal speed.
    - At load, search the **centreline only (|lat| ≤ 1.5) from r 90 inward** for the first collider, with one Rapier shape cast. The friction ramp must stop the skier at least 3 m before it **and at r ≥ 50.2** (3 m outside the bollards at 47.2), whichever is farther out.
    - The glide must still reach the clearing (r < 90) at every entry speed from the sim. That is the owner's "back into the center area".
    - Re-derive the stop table (design §3.12) from `ski-sim.mjs` with g 11 and fallback B for entry speeds 6–18 m/s, and set `clearing.r0/r1/mu1` from it. The design's table was computed at g 9.81 and an older lane speed.
12. **The rail crossing at r ≈ 282.** The rail builder lays a flush deck. The ski surface there is the terrain, which includes the rail bed. Your sim must show no step over 0.15 m. **When a train is on the crossing**, skiers pass through the coaches (trains have no colliders): a short near-miss camera shake (none under reduced motion), a snow puff at the skis and the sfx name `ski.horn` registered. Never a hard stop, never a slowdown: the owner asked for momentum.
13. **The corridor in sector 3** is yours: train.md §4.8 lists the moves for h3, and `__codemas.rail.conflicts(6)` must report zero hits in `sector-3` and `poi-ski`.
14. **Presence.**
    - `ski`: `act {k: 'ski', n: [lean, crouch, flags]}` plus `vel`.
    - `lift`: `act {k: 'lift', s: chair, ph: slot}`.
    - Register both presence views. Draw remote skis on `remoteAnchor`s in your World (one instanced draw).
15. **Kept from the design:** the chairlift timing derived from `worldNow()` (5 m/s line, 32 chairs, about 47 s ride). Remotes on chairs come from the same function, so every client sees the same chair.
16. **No ride slower than walking (FEATURES §0.7).** The design's glide home tops out at 8.6 m/s tucked and 5.8 upright, below walking (9) and a third of running (26), so players would take their skis off and run. Retune with `ski-sim.mjs`:
    - **Glide home:** tucked terminal about 15–17 m/s, upright at least 10 m/s, all the way from r 286 to the clearing. Starting point: virtual grade about 3.2° with lane μ 0.01 (at g 11 and tuck drag 0.0016 that settles near 17.7 m/s tucked and 12 upright); tune from the sim. The lane `cap` must sit above the tucked terminal.
    - **Runs:** raise the caps so green holds about 14–16 m/s, blue 20–22 and the black peaks at or above RUN (26 m/s) on its steep pitches; `hardMax` stays 30. Re-check the kicker and roller numbers (design §3.4) at the new speeds.
    - **Speed cues:** an FOV kick of up to +8° above 20 m/s (eased; none under reduced motion), the snow spray, and the sfx name `ski.wind`. The HUD speed reads in the chosen units.
    - If the terrain can't carry these speeds anywhere, report it with sim output; the lead takes it to the owner with question 3 (walking and running speeds).
17. **Prompts.** "Put on skis" sits 0.9 m from the `ski-rack` hiding spot. A found-but-unsolved gift there now drops to priority −1 (FEATURES §2.7), so your prompt wins; confirm with `__codemas.activity.promptAudit()`.

## Your files

- `src/features/ski/**`: entry.ts, `SkiActivity`, `LiftRide`, surface, zones, physics, timing, rigs, remote, HUD, api.
- `src/world/sectors/ski/*`, `src/world/sectors/SkiSector.tsx`, `src/world/sectors/biomes/ski.ts`, `src/world/places/SkiLodge.tsx`.
- `supabase/migrations/0005_ski.sql`, `scripts/ski-sim.mjs`, `tests/ski/**`.

**Off-limits:** FEATURES §3.1, including shape.ts, Ground, Center and every other sector.

## Interfaces

**You consume:**
- From the framework: `registerActivity`, `ActivityModule`, `ActivityInput`, `CameraOut` with `showSelf`, `HudSlot`, `setHud`, `runTransition`, `findStandSpot`, `worldNow`, `colliderTag`, `TextAtlas`, `kernel`, `registerPresenceView`, `remoteAnchor`, `getSetting` and `setSetting`, `featureOn('ski')`.
- From the design: the ski interactables "Ride the chairlift", "Put on skis" and "Read the trail map". Put them in your sector or POI code with `registerInteractable` (priority 0). SPOTS `chair`, `ski-rack` and `deck` stay unchanged.

**You provide:** nothing to other features.

## Budgets

| Item | Budget |
|---|---|
| Idle | ≤ 6 draws |
| Near static | ≤ 20 draws |
| Dynamic | ≤ 4 (chairs instanced) |
| Active extra | ≤ 8 |
| Triangles | ≤ 120k |
| Colliders | ≤ 40 |
| drei `Text` | ≤ 1 |
| Lazy chunk | ≤ 45 KB gz |
| Physics | ≤ 0.6 ms per frame, with one Rapier `castShape` per substep (ball r 0.4, skipping `'ground'` and `'rideable'`) |

The sector and the POI must stay within MASTER's budgets.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/ski|world/sectors/(ski|SkiSector|biomes/ski)|world/places/SkiLodge)"`
2. `node --import ./tests/setup.mjs scripts/ski-sim.mjs` (g 11, fallback B): a bot on every run.
   - It completes without crashing; print the new time bands and the re-derived clearing stop table.
   - Speeds: glide home tucked ≥ 15 m/s and upright ≥ 10 m/s from r 286 to r 104; the black run peaks ≥ 26 m/s.
   - The glide home reaches r < 90 at every entry speed, passes the gateway with |lat| ≤ 1.5, and stops at r ≥ 50.2 and at least 3 m before the first centreline collider.
   - There is no step over 0.15 m at the rail crossing.
   - The same run at frame dt 1/30 and 1/120 ends within 1% of the 1/60 result.
3. `npm test -- tests/ski/`: the surface matches the ground mesh within 2 cm (the test loader lets tests import shape.ts), and the lift timing is periodic and deterministic.
4. **Terrain and spots:** `node scripts/shoot.mjs --part 3 --terrain --spots --views none`. The spoke-path slope is at most 12°, |h| is at most 4 within 90 m of the POI, and there are no pits.
5. **Conflicts:** `node scripts/shoot.mjs --part 3 --js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` reports zero hits (or explained height deltas).
6. **Activities:**
   - `--query "play=1&hud=1&activity=lift&chair=3" --wait 4000 --cam live`
   - `--query "play=1&hud=1&activity=ski&run=summit&at=120" --cam live`
   - the same for `snowberry` and `ibex`
   - one shot during the glide home at `run=summit&at=<s near r 120>`, and one at the clearing stop with `--part 3 --with center`
   - one at the h3 crossing with a train on it (`wt=` from `nextArrival`): the skier passes through.
7. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('ski', {run: 'ibex'})"`, then the same with `--query "touch=1" --size 844x390`.
8. **Census:** `node scripts/shoot.mjs --part 3 --census --calls --views none`, against the baseline.
9. **Prompts:** `--js "__codemas.activity.promptAudit()"` for the lodge.

## Definition of done

- **P0:** chairlift ride (enter, skip, get off at the top or bottom), three runs (green, blue, black) at the retuned speeds, crash and tumble, the glide home into the clearing (never slower than walking), the train-crossing pass-through, Esc and × at any moment, touch controls, presence.
- **Then P1:** timing and boards (Supabase with run tokens, and local), the first-person camera, the trail-map window, Fox Trail.
- tsc is clean, the budgets are met, and your report includes the sim output and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- If the framework API lacks something, add it to `requests.md` and work around it locally.
