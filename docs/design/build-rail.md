# Builder brief: `rail` (wave 2)

## Goal

Lay the ring railway in the world:
- the track all the way round;
- a small halt at every POI and at the spawn town;
- crossings and bridges;
- four trains running on the shared timetable, plus two parked;
- a cheap far view.

Clear the corridor in the sectors that have no wave-2 owner (sectors 4, 6, 7, 8, 9, 11 and 12) and cut the station's
old tracks. Four wave-3 builders and the `central` builder wait on that first checkpoint, so do it first.

You do **not** build Codemas Central's building, the departure board or the ride. The `central` builder does those, in
wave 2 alongside you, starting from your R1 and R2 checkpoints.

## The owner's words

> for the train station, make it work so they can take it around the map to go to different places, with each poi
> having an adaption with a smaller boarding zone and the train station zone itself having a dedicated like big station
> like penn station or whatever

Your part is the line and "each poi having an adaption with a smaller boarding zone".

## Design

`train.md`. Your sections:
- §3.2–3.5: motion, timetable, why the numbers, crossings.
- §4.1–4.5 and §4.7–4.9: ring, bed, corridor, halts, crossings and bridges, sightlines, sector moves, conflicts.
- §5.1–5.3 and §5.5–5.6: track, halts, crossings and bridges, rolling stock, reuse.
- §6.1: what others see of trains.
- §11–§12: performance, testing.

Ignore §4.6 and §5.4 (Central) and §2, §3.6–3.10 and §7 (the ride): those are central's.

**Changes from the design (binding):**
1. **The train is split.** Track, halts, crossings, bridges, rolling stock and the corridor are yours. Central, the station rework, the departure board and the ride activity are central's.
2. **`route.ts`, `timetable.ts` and `stops.ts` already exist** (the framework, wave 1, from §9.2) and are read-only to you. Need a change? Write it in `requests.md`.
3. **Halts are placed only by you,** from `stops.ts` data. Sector owners only keep reserves clear. Boarding prompts are central's.
4. **Trains have no colliders** (as designed). Register them as moving blockers (`registerMovingBlockers`, FEATURES §2.8): car boxes within 15 m of the player only.
5. **Halt boards** use the shared `TextAtlas` (`src/lib/textAtlas.ts`), not a private canvas class. There is no drei `Text`.
6. **Feature mounting:** `src/features/rail/entry.ts` provides a lazy `World` (`Rail.tsx`) with no `near` latch, so it is always mounted (FEATURES §5.2.3 exempts it from the boot rule). Keep the eager cost tiny: build the far LOD first, then the 12 track chunks, halts and crossings in idle-time slices after `worldReady` (`requestIdleCallback`, at most 4 ms per slice), so nothing hitches at "ready". Timetable ticking is the only per-frame work far away.
7. **Cut:** the ride log (`train_rides`, `log_ride`, `my_rides`). `server_time()` is already in 0002.
8. **The Express builders** (station/poi.ts, about line 820): export them in place as part of R1. You own the station files until R1 is committed; then central takes them, and further station edits go through central or the lead. `rollingStock.ts` imports them and adds the four liveries (Hollyberry #a3202e, Evergreen #2f5d45, Starlight #23305e, Snowdrop #eee6d4).
9. **Conflicts from §4.9 are resolved elsewhere:**
   - the springs chimney moves (springs builder);
   - Gingerbread Lane moves inside the corridor (gingerbread builder);
   - the ski pad stays at 0 m (ski, fallback B).
   - You verify all three with `conflicts()` at the end and file requests for anything left.
10. **h3.** Crossbucks and lamps sit at |lat| ≥ 6.5 from the h3 axis (the ski lane). The Pinecrest halt is already 19 m or more off-axis. The crossing deck must be flush with the snow so skiers cross smoothly.
11. **What the flag covers.** The corridor terrain is permanent world from F3 (the framework made `railHeight` and `railBlocked` unconditional). Your static track, halts, crossings and bridges are permanent too once committed: they always mount. `featureOn('rail')` gates only the running trains: rolling stock, moving blockers, crossing lamps and arms, and the halt dials. With `?feat=-rail` the line stands quiet, with no trains and no boarding prompts (central's prompts need rail on). With `?featfail=rail` the chunk is missing, so the track disappears but the cut and the ballast tint stay; that is the accepted degraded state.
12. **Presence of trains** costs nothing on the wire: every client derives them from `worldSec()`.

## Your files

**New:**
- `src/world/rail/{Rail.tsx,trackMesh.ts,halts.ts,crossings.ts,bridges.ts,rollingStock.ts,boards.ts,lamps.ts,farLod.ts}`
- `src/features/rail/**` (entry.ts and any helpers)
- `tests/rail/**`

**Corridor edits, until R1 is committed.** Props that hit the corridor may live in `layout.ts`, `landmarks.ts`, `extras.ts`, `poi.ts` or path files, so you may edit **any file in the listed sector folders and their `*Sector.tsx`, for corridor moves only**. Each file passes to its next owner once the lead commits R1.

| Sector | Files | Scope | Next owner |
|---|---|---|---|
| 4 library | `sectors/library/*`, `LibrarySector.tsx` | Corridor moves only | tesseract (wave 3) |
| 5 station | `biomes/station.ts` (MAIN, the loop and the spur are defined there and `station/track.ts`, `layout.ts`, `poi.ts` and StationSector import them), `sectors/station/*`, `StationSector.tsx`, `places/Station.tsx` | Cut MAIN from u 226 inward plus the loop and spur. Remove the old level crossing and keeper's cottage. Move the fences and the cottage at (271, 31.3) to v ≥ 42. Gap the hedge at θ 163.4. Export the Express builders. Anything else in the old POI (SIGNAL_AT, POND_AT, LOT_AT, HUT_AT, FORT_AT, WOODYARD_AT, PINE_SPOTS) stays for central unless it sits in the corridor. Spot ids and positions don't change | central (wave 2) |
| 6 spawn | `sectors/spawn/*`, `SpawnSector.tsx` | Clear the Hollyberry Village halt reserve (θ 188.96–196.14) and add the new 19 m lane from the halt to the town. Keep the spawn sightline rule (nothing over 1 m in the wedge) | frozen |
| 7 springs | `sectors/springs/*`, `SpringsSector.tsx` | Corridor moves only. Keep the Steam Hollow halt reserve (θ 210.88–217.94) clear. The chimney is not yours: the springs builder rebuilds it off the line in wave 3 | springs (wave 3) |
| 8 lighthouse | `sectors/lighthouse/*`, `LighthouseSector.tsx` | Corridor moves only | skyview (wave 3) |
| 9 observatory | `sectors/observatory/*`, `ObservatorySector.tsx` | Corridor moves only | skyview (wave 3) |
| 11 castle | `sectors/castle/*`, `CastleSector.tsx` | Corridor moves only; the great hall in `fortress.ts` stays as the finisher built it | castle (wave 3) |
| 12 rushmore | `sectors/rushmore/*`, `RushmoreSector.tsx` | Corridor moves only; Rushmore itself stays as is | frozen |

The moves come from train.md §4.8 and `rail-conflicts.txt` (the framework's survey). Move props; don't redesign art. Sectors 1, 2, 3 and 10 are cleared by their own wave-2 owners.

**Off-limits:** FEATURES §3.1. In particular, `route.ts`, `timetable.ts`, `stops.ts`, `shape.ts`, `frame.ts`, Forest and Ground are not yours.

## Work order

1. **Checkpoint R1** (do this first; it unblocks central and all of wave 3): the corridor pass in sectors 4, 6, 7, 8, 9, 11 and 12, the station cut in `biomes/station.ts` and `sectors/station/*`, and the Express export. Each part must show zero `conflicts(6)` hits and zero unexplained `heightDelta(14)` hits. Tell the lead so they can commit and release those files.
2. **Checkpoint R2** (right after R1; central's ride starts from it): `rollingStock.ts` exports `CAR`, `consistMatrices` and the coach frame (below) with their final signatures. Stub bodies are fine at R2 (for example a single box per car) as long as the numbers central reads (car lengths, door offsets, seat positions) are final.
3. **Track** (`trackMesh.ts`), from the track kit in `sectors/station/track.ts`:
   - 12 chunks round the ring, frustum-culled;
   - Central's tracks 1–3 and the diamond (§4.5);
   - level-crossing decks, flush;
   - built in idle slices after `worldReady` (change 6).
4. **Halts** (`halts.ts`, `boards.ts`, `lamps.ts`), using §4.4's table and §5.2's kit:
   - platform 36 × 3.5 m at d +1.7…+5.2, shelter at d +5.4…+8.0;
   - name board (TextAtlas) and the 8-lamp next-train dial (instanced glow, behind `featureOn('rail')`);
   - about 9 colliders each;
   - per-stop tints from §5.2.
   - Plus Hollyberry Village.
5. **Crossings and bridges** (`crossings.ts`, `bridges.ts`): lamps and arms from `crossingPhase` (behind the flag), h6 lamps only, and the bridges listed in §4.5 (for example the bakery chocolate river at θ 289.1).
6. **Rolling stock** (`rollingStock.ts`): engine, tender and 3 coaches, behind `featureOn('rail')`.
   - One InstancedMesh per car type (solid + glow) for all six trains.
   - Poses from `carPose()` each frame for visible trains only. Smoke is instanced.
   - Moving blockers.
7. **Far LOD** (`farLod.ts`): beyond 220 m the ring is one or two ribbon draws, and trains become simple shapes.
8. **Dev:** `?trainat=<stop>` (camera at a halt), `?trainspeed=<x>` (dev only: scales `worldSec` for your preview, never the shared clock), and `__codemas.rail.state(k)` (already provided).

## Interfaces

**You consume:**
- `route.ts`: `railPose`, `trackCoords`, `ringLength`, `sOfTheta`.
- `timetable.ts`: `trainState`, `carPose`, `crossingPhase`, `nextArrival`, `STOPS`.
- `worldSec()`.
- `TextAtlas`, `registerMovingBlockers`, `featureOn`, `useNearLatch`.
- `StaticColliders` (tag `'rail'`).

**You provide** (for central, at R2): from `src/world/rail/rollingStock.ts`:

```ts
export function consistMatrices(k: number, t: number, out: Float32Array): number  // car world matrices, for the rider's coach
export const CAR: { length: number[]; doorOffsets: number[][]; seatCount: number }
export function seatLocal(car: number, seat: number, out: THREE.Vector3): THREE.Vector3   // car-local seat position (0–23 window, 24–47 aisle, 90 balcony, 95 footplate)
```

Document the coach interior frame: seats, doors, balcony and footplate positions in car-local metres. The ride uses it.

## Budgets

| Item | Budget |
|---|---|
| Near static | ≤ 40 draws |
| Trains | ≤ 12 draws (instanced) |
| Far LOD | ≤ 14 calls for the whole ring |
| Triangles | ≤ 350k |
| Halt colliders | ≤ 160 |
| Text | 0 drei `Text` |
| Rail chunk | ≤ 75 KB gz |
| Frame work | ≤ 0.3 ms: at most 30 car matrices plus 12 crossing lamps |

The parts you edit must stay within MASTER's sector and POI budgets.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(world/rail|features/rail|world/sectors/(library|station|spawn|springs|lighthouse|observatory|castle|rushmore|biomes/station)|world/sectors/[A-Z][a-z]+Sector|world/places/Station)"`
2. For each sector you edit: `node scripts/shoot.mjs --part <h> --js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` must give zero conflicts and zero unexplained height-delta hits (list any you accept, with the reason). Then run both for parts 1, 2, 3 and 10 and file what you find in `requests.md`, addressed to their owners.
2b. **Station off-state:** `--part 5 --query "feat=-rail"` shows the static track and halts with no trains.
3. **Halts:** the per-hour cameras in train.md §12, for example h10 `--cam "267,1.5,2.5>286,4.5,2"`. Batch them per part. Add `--with` for neighbouring parts where a halt sits near a border.
4. **Trains running:** `node scripts/shoot.mjs --part 5 --with 4,6 --query "wt=2026-12-16T18:00:30Z" --cam "250,0,40>300,0,0"` at three times 20 s apart. The train should move and stop at Central with the doors at the platform.
5. **Crossings:** h12 and h6 with lamps on while a train is within the crossing window (pick the time with `nextArrival`).
6. **Far view:** from high above the clearing, `--cam "120,0,140>300,30,0" --calls`: whole ring ≤ 14 calls beyond 220 m.
7. **Census:** `--census --calls` for parts 4, 5, 6, 7, 8, 9, 11 and 12, plus the `feature-rail` group, against the baseline. Time to `worldReady` must not grow by more than the rail share of FEATURES §5.2.3 (the track builds after it).
8. **Spots:** `--spots` for station, springs, lighthouse, observatory, castle, rushmore and library. Spot ids are unchanged and nothing is buried or floating.
9. **Tests** (`tests/rail/`): car poses stay on the track, no two trains overlap within 50 m, and the dial phase matches `nextArrival`.

## Definition of done

- R1 and R2 committed first (they unblock central and wave 3).
- P0 is done: track, 11 halts plus Hollyberry, running trains, crossings, corridor clean (zero conflicts and zero unexplained height deltas in your sectors).
- Then P1: bridges polish, far LOD, parked trains, crossing arms.
- tsc is clean; budgets are met; the shots are in your report.
- Requests are filed for any conflicts in other owners' sectors.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- Rolling stock and halts are original designs: a storybook steam train, not any real or film train.
