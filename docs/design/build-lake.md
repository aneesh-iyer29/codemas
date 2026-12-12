# Builder brief: `lake` (wave 2)

## Goal

Ice fishing at the Frozen Lake: sit at a hole, cast, wait for the glint, strike, reel. Most catches are wrapped gifts,
and each one lands in a shared pile under the Christmas tree. The pile is capped, so it never overflows.

## The owner's words

> for the lake, have a feature that allows them to fish up gifts that pile under the tree (just to an extent they can
> max it out so they don't have too much stuff under there)

## Design

`fishing.md`, all sections.

**Changes from the design (binding):**
1. **Paths.**
   - `src/world/activities/fishing/*` becomes `src/features/lake/*`.
   - `src/lib/lakePile.ts` becomes `src/features/lake/lakePile.ts` (pure).
   - `scripts/fish-sim.mjs` stays (yours).
2. **No shared type or backend edits.** The design's `src/lib/types.ts` additions live in `src/features/lake/types.ts`.
   - Local and Supabase implementations are `localLake(kernel)` and `supabaseLake(kernel)` in `src/features/lake/api.ts`, chosen by `kernel.mode`.
   - The local pile uses `kernel.kv.update('lake-pile', …)`, which does the navigator.locks and storage-event work from your design.
3. **SQL** goes in `supabase/migrations/0003_lake.sql` (the design called it 0002_lake_pile).
   - `revoke … from public, anon`; grant `catch_gift` to authenticated, and select on `lake_gifts` to anon and authenticated, as designed.
   - Call `registerErrorCodes(['BAD_CATCH'])`. The others already exist.
   - **Lock before the rate check.** In `catch_gift`, take `pg_advisory_xact_lock` (or `select … for update` on the caller's `lake_stats` row) **before** the 6 s rate check, so concurrent calls can't all pass the check and then queue on the lock (FEATURES §2.12).
   - `catch_gift` takes `p_avoid smallint[]` (at most 16 slot indices, each 0–119, validated): slots the client must not fill (below). The server skips them when it picks the lowest empty slot, and never puts the new gift into one when it applies the replace rule.
4. **Framework API (FEATURES §2).** Activity `fish`: pose (seat); **pointer lock**; menu, map, modal, hidden and unlock all exit; presence `event`; touch `stick` with the hold action.
   - **Why lock** (FEATURES §8.16): the design's hold-to-drop, click-to-strike and hold-to-reel need a held mouse button. `input.primary` is Space, the touch action button, or the left button while the pointer is locked; with a free pointer a click is only a one-frame tap. So drop, strike and reel read `input.primary` and `input.primaryPressed`, and work identically on Space and the left button.
   - The hint reads "Hold the left button or Space to reel" (and the matching drop and strike lines); on touch, "Hold the button to reel".
   - The first Esc releases the lock, and the unlock policy ends the session (the design's "Esc stops fishing" still holds). If the browser refuses the lock on entry (its short cool-down after an Esc), the session runs with the pointer free: Space works, and the first canvas click requests the lock (FEATURES §2.4).
   - The design's `.act-stop` capsule is the framework capsule (title "Fishing", exit label "Stop fishing", chips for the catch count).
   - `.fish-meter`, `.fish-callout` and `.fish-card` go in `HudSlot name="card"`. `.fish-gauge` goes in `HudSlot name="layer"` at the right edge.
   - The touch action ring: `setHud({ ring: true })` once, then `ctx.setRing(v)` each frame (a CSS variable, no store update). The hint uses `setHud({ hint: { …, ring: true } })`.
   - **Prompts.** The `fishing-hole` hiding spot is 1.45 m from the poi-1 hole. An unfound gift there wins (priority 10), which is right: find it first. Once found but unsolved, its Reopen prompt drops to priority −1 and radius 1.5 m (FEATURES §2.7), so it no longer blocks "Fish here".
5. **The first-catch cutaway** is your own camera rig (`camera()` returns true with your path). It is not a framework feature.
6. **Presence.** Class `event` (on change, plus a 2 s heartbeat; FEATURES §2.9). `act {k: 'fish', s: holeIndex, ph: 0..4, t0}`.
   - Seat race: the later `t0` stands up.
   - Register the `fish` presence view (sit pose plus a rod prop on `remoteAnchor`).
   - The bot `bot:frostbyte` at long-2 uses `injectRemote` and exists only when `kernel.demo` is true; `?bots=0` turns it off there.
7. **Mounting.** The `lake` registry entry provides:
   - `World`: GiftPile at the tree plus the hole dynamics. There is no `near` latch because the pile must show from the clearing; it hides itself beyond 300 m.
   - `Hud`: GiftTag (DOM, within 14 m of the trunk).
   - **No edits to Center or Presents.**
8. **Cut:** the HiddenGifts dev warning (framework-owned). Keep the pile at r < 7.5 as designed.
9. **Report, don't fix,** the pre-existing bug: the segment-0 strut passes 0.8 m from Day 11's present and probably clips its top. Put it in your report for the lead.
10. **Fake fishers** (frostbyte, vigenere_vibes, patristocrat, mistletoe_hill) seed and visit the pile **only when `kernel.demo` is true** (dev builds or `?demo=1`; FEATURES §2.12).
    - In Supabase mode the pile shows only real catches, tagged with real usernames (from `profile_names`).
    - In production local mode (the go-live fallback) the pile starts empty and holds only your own catches. The copy says "your gifts": the activity bar reads "3 of your gifts under the tree", the tag reads "Your catch", and nothing names another fisher.
10b. **Fished gifts have their own look,** so players can tell caught gifts from the daily puzzle's recovered gifts and the presents (same paper palette today): frosted paper (a pale, slightly sparkly overlay on the wrap colours) and a small fish charm hanging from the bow. Budget: about 20 extra triangles a gift, so a full pile stays within 25k.
10c. **Keep the pile off unsolved hides.** A day's gift can be hidden relative to the tree. Each time the pile renders or you catch, read `forEachUnsolvedHide(cb)` (HiddenGifts, FEATURES §2.7) and mark every slot within 2 m (horizontal) of a hide inside r 8:
    - those slots aren't drawn for you while the day stays unsolved, so the pile never buries a gift;
    - your catch never lands in one: `chooseSlot(gifts, avoid)` locally, and `p_avoid` to `catch_gift` in Supabase mode.
10d. **The pile-full toast** uses the standard toast with the accent (`--os-accent`), not gold (FEATURES §0.8). The gold stays in the world (golden gifts, the sparkle).
11. **The rail corridor in sector 1** is yours (train.md §4.8). The Icemere halt (θ 19.00–26.12, outer side) belongs to rail: keep it clear. `conflicts(6)` must report zero hits in `sector-1` and `poi-lake`, and `heightDelta(14)` zero unexplained hits. The corridor terrain is permanent from F3 (FEATURES §2.13).
12. **Kept:**
    - the lake layout's RNG order (still draw the tip-up's `Rc()`);
    - all spot ids, including `fishing-hole`, unchanged;
    - the chalkboard as the POI's one added Text;
    - `seedPile = min(60, 12 + 8·day)` using `currentDay(now())`;
    - the cap of 120 and the replace rule. Both are owner questions; build them as designed.

## Your files

- `src/features/lake/**`: entry, types, sim, holes, lakePile, FishingRoot, FishingHud, GiftPile, GiftTag, pileStore, slots, art, api.
- `src/world/sectors/lake/*`, `src/world/sectors/LakeSector.tsx`, `src/world/sectors/biomes/lake.ts` (only if needed), `src/world/places/Lake.tsx`.
- `supabase/migrations/0003_lake.sql`, `scripts/fish-sim.mjs`, `tests/lake/**`.

**Off-limits:** FEATURES §3.1, including Center, Presents, BranchPath, HiddenGifts and Tree.

## Interfaces

**You consume:** `registerActivity`, `ActivityModule` (pose plus camera), `ActivityInput` (`primary`, `primaryPressed`), `HudSlot`, `setHud`, `ctx.setRing`, `kernel` (rpc, kv, sb for `postgres_changes`, `demo`), `registerErrorCodes`, `registerPresenceView`, `remoteAnchor`, `injectRemote` (demo only), `forEachUnsolvedHide`, `featureOn('lake')`, and `currentDay` / `now` from config and clock.

**You provide:** nothing to other features.

## Budgets

| Item | Budget |
|---|---|
| Pile (always mounted) | ≤ 12 draws, ≤ 25k tris, bounding sphere centre (0, −0.4, 0) r 7.5, hidden beyond 300 m |
| Hole dynamics | ≤ 5 draws within 120 m |
| Session | ≤ 5 draws |
| POI | +1 draw, +1 Text, +3 colliders |
| Sector | +2 draws, +8 colliders |
| Lazy chunk | ≤ 25 KB gz |

One `useFrame` for the feature. No allocations.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/lake|world/sectors/(lake|LakeSector|biomes/lake)|world/places/Lake)"`
2. `node scripts/fish-sim.mjs`: strike-window and assist stats match design §12. `npm test -- tests/lake/` (the shared loader in `tests/setup.mjs` lets `seedPile(currentDay(now()))` import config.ts and clock.ts; FEATURES §2.1): `chooseSlot` (lowest empty, then the replace rule and tie-break, and never an avoided slot), `rollGolden` caps, `seedPile`, sim phases, slot lane clearance from the strut. A SQL parity test parses `0003_lake.sql` and checks the lock comes before the rate check.
3. **Pile:**
   - `node scripts/shoot.mjs --part center --query "pile=120" --cam "abs:0,3,16>0,1,0"`, plus a second angle from the hollow.
   - `--query "pile=12"` (sparse).
   - `--census --calls` for center: pile ≤ 12 draws.
4. **Fishing:**
   - `node scripts/shoot.mjs --part 1 --query "play=1&hud=1&activity=fish&hole=poi-1" --cam live --wait 1500`;
   - the same for `long-2` and `tarn-1`;
   - a scripted strike with `--js "__codemas.activity.input({primary: true})"` at the bite;
   - **hold to reel with the mouse:** a headless browser may refuse pointer lock, so set `__codemas.activity.input({pointerLocked: true})` (dev: input.ts then treats canvas mouse buttons as locked; FEATURES §2.4), dispatch `mousedown` (button 0) on the canvas, hold it through the drop and the reel, then `mouseup`: the catch completes. Then the same with Space keydown and keyup;
   - `--js "__codemas.activity.promptAudit()"` lists the `fishing-hole` spot beside the poi-1 hole: explain it in your report (an unfound gift wins there by design; a found one drops to −1, which the framework's prompt test covers).
5. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('fish', {hole: 'poi-1'})"`, then the same with `--query "touch=1" --size 844x390`.
6. **Corridor and spots:** `node scripts/shoot.mjs --part 1 --js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --spots --views none`.
7. **Two tabs** (local, `?as=alice` and `?as=bob`; identity is per tab now, FEATURES §2.12): a catch in one tab appears in the other's pile within about 1 s (storage event), tagged with the right catcher.
7b. **Modes:** the pile shot without `demo=1` (production local: empty until you catch, "your gifts" copy, no bot) and with it (seeded, fake fishers, the bot). For the hide rule, a unit test passes a hide at r 5 to the pure avoid function: `chooseSlot` and the draw filter skip every slot within 2 m of it, and a solved day's hide blocks nothing.
7c. **Gift look:** a close shot of the pile beside a recovered gift and a present: the fished gifts read as different at 3 m.
8. **Census:** part 1 and center, against the baseline.

## Definition of done

- **P0:** fishing at the 3 POI holes with pointer lock (hold the left button or Space), catches landing in the shared pile under the tree (Supabase and local) in their own gift look, the cap and replace rule, slots clear of unsolved hides, "your gifts" in production local mode, Esc and × at any moment, touch, presence.
- **Then P1:** the long and tarn camps, golden gifts, the bot (demo only), assists, GiftTag.
- tsc and tests pass, the budgets are met, and your report includes the strut note and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
