# Builder brief: `central` (wave 2; station files from rail's R1, the ride from rail's R2)

## Goal

Two things.

**The grand terminal at hour 5.** Codemas Central is a Penn-Station-like hall:
- a colonnade;
- a vaulted waiting room with thermal windows;
- a concourse;
- three platforms and a gallery footbridge;
- a forecourt.

**The train ride itself, as a way to get somewhere.** Pick where you want to go on any platform, board, ride around the
world with a window view, and get off at the next stop or skip straight to your destination. If the next train is a
while off, skip the wait. Running is faster than riding (26 vs 12 m/s), so the skip is what makes the train useful for
travel.

**When you start.** You run alongside rail in wave 2:
- From the start: new files only in `src/features/train/**` and `tests/train/**` (the activity, stop list, ride card, presence view, board formatting, Central art modules), with no mounting, no shared edits and no shots.
- After rail's **R1** is committed: the station files pass to you, and you build Central and mount your World.
- After rail's **R2** is committed: `CAR`, `consistMatrices` and `seatLocal` exist (possibly as stubs with final numbers), so the ride can run. The track, halts, crossings and running trains arrive from rail during wave 2; until then shoot the ride with whatever rail has committed.

## The owner's words

> for the train station, make it work so they can take it around the map to go to different places, with each poi
> having an adaption with a smaller boarding zone and the train station zone itself having a dedicated like big station
> like penn station or whatever

## Design

`train.md`. Your sections:
- §1–§2: experience and controls.
- §3.6–3.10: boarding and seats, getting off and skipping, safety, failures, assists.
- §4.6 and §5.4: Codemas Central.
- §6.1–6.2 and §6.5: presence and the local demo.
- §7: UI and copy.
- §9.1, §10–§12.

Rail's sections (track, halts, rolling stock) are rail's, built alongside you; build on what rail has committed.

**Changes from the design (binding):**
1. **Inputs.** Rail delivers `src/world/rail/*` art and the `rollingStock.ts` exports (`consistMatrices`, `CAR`, `seatLocal` and the documented coach frame) at R2. The framework delivered `route.ts`, `timetable.ts` (`trainState`, `seatPose`, `assignSeat`, `nextArrival`) and `stops.ts` (`STOPS[i].stands`). All are read-only; changes go through `requests.md`.
2. **Framework names.** Activity `train`: pose; pointer free (drag on the canvas to look; the HUD stays clickable); continues through menu, map, modal and hidden; presence `event`; touch `look`; badge "On the train".
   - The design's `persistThrough` is the `continue` policy, and its `pointerLock: 'none'` is `pointer: 'free'`.
   - Prefetch uses `prefetchNear(STOPS platform anchors, 120, load)`.
   - The cycle key for camera views is V.
3. **The × never traps and never strands.** It ends at once:
   - while dwelling at a stop, onto that platform;
   - while moving, a ≤ 600 ms fade to the **next stop's** platform stand spot.
   - Forced exits (cinematic, sign-out, error) do the same through `exitPose()`. A player is never left between stations.
   - Exit label: "Get off" (tooltip "Get off (Esc)"). Esc follows the chain; your `requestExit('escape')` closes the stop list first.
4. **Platform prompts and the destination picker.** You register them at every halt and at Central's platforms, from `STOPS[i].stands`, with priority 0 (unfound gifts and presents always win).
   - `E  Take the train` opens the stop list as a destination picker: every halt by its halt name (Frostgate, Icemere and the rest, which give nothing away), with the time to get there on the next train.
   - Picking a destination is one action. With a train dwelling and its doors open, you board it, and the ride card offers `F  Skip to Icemere` (a ≤ 600 ms fade to that halt's platform). With no train dwelling, you wait on the platform with the status "Next train in 1:12" and board automatically when the doors open.
   - **Skip the wait.** When the next train is more than 20 s away, the picker also offers "Skip the wait", which fades you straight to the chosen halt's platform. That keeps the train worth taking: the mean wait (60 s) is longer than a sprint to most sites.
   - A rider can also open the stop list during the ride and skip to any halt.
   - With `featureOn('rail')` off there are no trains, so register no prompts at all.
5. **Spawn lock.** While `LOCK_SPAWN` is on and `now()` is before LAUNCH, the picker is disabled with the status "Trains run from Dec 14". The framework's teleport guard would refuse anyway, Skip the wait included.
6. **Every halt can be picked** (the design's own rule; the first plan's "???" for undiscovered stops is withdrawn). Getting off at a halt within a site's discovery radius discovers it as walking would: discovery resumes when the activity ends, and the arrival toast names the site (`POI_ACTIVITY` adds its one line). Central counts through `DISCOVERY_EXTRA`.
7. **Cut:** the ride log (`train_rides`, `log_ride`, `my_rides`). There is no migration; `server_time()` is in 0002.
8. **Text.** The departure board and Central's signs use `loadAtlasFonts()` plus a `CanvasTexture`, or the shared `TextAtlas`. There is no drei `Text`. The board (P1) redraws only when its text changes (the departures or the minute), only within 60 m and in view, with `generateMipmaps = false` and `LinearFilter` (or a small strip updated per row): a full 1024×512 upload every second costs a 1–5 ms spike.
9. **The station sector, everything rail didn't do.** Rail already cut MAIN, the loop and spur (in `biomes/station.ts`), the old crossing, the keeper's cottage, the fences and cottage, the hedge gap, and exported the Express.
   - Remove the old POI items inside Central's footprint (SIGNAL_AT, POND_AT, LOT_AT, HUT_AT, FORT_AT, WOODYARD_AT and the PINE_SPOTS there).
   - Keep `S_FRAME` and **every station spot exactly where it is** (train.md: station spots stay as they are; the owner is writing hides now). If Central's footprint would bury or block a spot, shape Central around it. If that is impossible, stop and report to the lead before moving anything.
   - Shared-only UI (lines about other riders in your coach) shows only in Supabase mode or with `kernel.demo`.
10. **Done by the framework, not you:** the POI name "Codemas Central" and the extra discovery point (r 252, radius 34) in config.ts.
11. **Presence** (class `event`: nothing streams while seated).
    - `act {k: 'train', s: train*100 + seat}`. Seats 0–23 are window, 24–47 aisle, 90 balcony, 95 footplate.
    - `tp` bumps on board and on alight.
    - Register the `train` presence view, which places remote riders with `seatPose` from the same `worldSec()` sample.
12. **Interior.** Only the rider's own coach interior renders: a lazy `Interior.tsx`, mounted only while riding.
13. **Exits are queued** by the framework (FEATURES §2.8): call `ctx.end()` or `ctx.teleport()` and let the driver apply them; never move the body from a DOM handler.

## Your files

- `src/features/train/**`: entry, TrainActivity, RideCard, StopList (the destination picker), Interior, presenceView, Central art modules, board. Yours from the start of wave 2.
- `tests/train/**`. Yours from the start.
- `src/world/sectors/station/*`, `src/world/sectors/StationSector.tsx`, `src/world/sectors/biomes/station.ts`, `src/world/places/Station.tsx`: taken over from rail once the lead commits R1. Don't touch them before that.

**Off-limits:** FEATURES §3.1, including `src/world/rail/*` (rail's art: request changes) and the pure rail modules.

## Interfaces

**You consume:**
- `registerActivity`, `ActivityModule` (pose from `seatPose`; camera views per §3.6: window, aisle, balcony, footplate; V cycles them), `ActivityInput` (`lookDX/DY`, `cyclePressed`, `pressed.F` for skip).
- `HudSlot` (`card-expanded` for the ride card and stop list), `setHud` (status hint "Arriving at Icemere").
- `runTransition`, `fadeTeleport`, `findStandSpot`, `teleportPlayer`, `registerInteractable`, `registerPresenceView`.
- `worldSec`, `trainState`, `nextArrival`, `seatPose`, `assignSeat`, `STOPS`, `consistMatrices`, `CAR`, `seatLocal`.
- `useGame` (visited, for the arrival toast's site name), `kernel.demo`, `featureOn('train')` and `featureOn('rail')`.

**You provide:** nothing to others.

## Budgets

| Item | Budget |
|---|---|
| Central | ≤ 60 static draws within 400 m, ≤ 250k tris, ≤ 110 colliders |
| Station POI and sector 5 | Still within MASTER (the removed old POI pieces free room) |
| Interior | ≤ 15 draws while riding |
| drei `Text` | 0 |
| Lights | 0 new (the POI keeps its one point light) |
| Lazy chunk | ≤ 45 KB gz |

One `useFrame`.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/train|world/sectors/(station|StationSector|biomes/station)|world/places/Station)"`
2. **Central views,** with train.md §12's camera table: forecourt, colonnade, waiting room, concourse, platforms, gallery. Batch them: `node scripts/shoot.mjs --part 5 --views …`. Then `--census --calls` for station and part 5, and `--spots` for station: every station spot id **and position** unchanged.
3. **Board and ride:**
   - `node scripts/shoot.mjs --part 5 --with 4,6 --query "play=1&hud=1&activity=train&stop=central&wt=<ISO at a Central departure>" --cam live --wait 3000`;
   - a second shot 40 s later, in motion;
   - `--js` skip to the lake stop, then shoot the alight at Icemere with `--part 1`: the lake is discovered and the arrival toast names it.
4. **Skip the wait:** `--js` that picks Icemere on the Central platform at a time when the next train is more than 20 s away and chooses "Skip the wait". Print `__codemas.player.pos` against the Icemere stand spot.
5. **The × mid-track:** `--js "__codemas.activity.end('button')"` while moving. The player must stand on the next platform (print `__codemas.player.pos` and the expected stand spot).
6. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('train', {stop: 'central'})"` for the ride card and stop list. Repeat with `--query "touch=1" --size 390x844`. A canvas drag turns the view and never locks the pointer; Enter right after boarding doesn't end the ride.
7. **Two tabs** (local): two riders in the same train, each in the other's coach seat and in sync.
8. **Puzzle guard:** open the question modal mid-ride. The ride continues under it and the modal works. A solve's cinematic ends the ride at the next stop.
9. **Off-state:** `--query "feat=-rail"` at the station and Central: static track, no trains, no platform prompts.
10. **Prompts:** `--js "__codemas.activity.promptAudit()"` at Central and two halts.
11. **Tests** (`tests/train/`): `assignSeat` gives unique seats, exit poses are always on a platform, and the picker lists every halt.

## Definition of done

- **P0:** Codemas Central built and walkable; the destination picker at all 12 stops; boarding; riding with the window view; getting off at the next stop or skipping to any halt; Skip the wait; the × and Esc at any moment; touch; presence; the spawn lock respected; station spots untouched.
- **Then P1:** the departure board (with the redraw rules), the balcony and footplate views, ride card polish.
- tsc passes, the budgets are met, the spots are verified, and your report includes shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- Central is an original Beaux-Arts-inspired storybook station: no real station's name, signage or logos.
