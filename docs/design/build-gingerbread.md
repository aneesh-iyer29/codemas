# Builder brief: `gingerbread` (wave 2)

## Goal

At the bakery's Decorating Tent, players build and decorate their own gingerbread house on a turntable and "bake" it.
Everyone's houses then stand life-size on Gingerbread Lane and in a glass gallery, where people can give hearts.

## The owner's words

> for the bakery, make it so that they can construct their own gingerbread homes and have some way for people to see
> the homes that others have made

## Design

`gingerbread.md`, all sections. Read §4 with change 1 below and §6.3 with change 2.

**Changes from the design (binding):**
1. **Gingerbread Lane moves inside the railway corridor.** The design's plots (z 38–77.5, r 292 → 252.5) sit on the ring line (r about 280.7 at θ 300), and plot R1 sits inside the Gingerbread Lane halt. Recompute `PLOTS` in `plots.ts`:
   - every board edge is at least 6 m from the rail centreline, using `trackCoords` (so r ≤ about 274.5 on the spoke);
   - nothing sits inside the bakery village fence (R 25.5 round POI-local (36.8, 86.8)) plus 1.5 m;
   - the village lane junction (POI-local z about 80–88 on the +X side) stays open;
   - the left boards stay at least 5 m from the river valley edge (lateral −17).
   - Keep the 7.6 m pitch and 7 m boards. That gives 8–10 plots (for example 5 on −X and 3–5 on +X). `composeLane(raw, mine, demo, slots)` uses the real slot count: yours, then up to 4 loved, then up to 3 newest, with spotlights filling the rest.
   - Move the gateposts and the lane sign to the lane's tree end. Put the "Decorating Tent" signpost by the h10 level crossing.
   - Recompute the plate positions with the same rules (plates at the path edge, angled 20° toward the tree, clear of the path lamps). Update `LANE_PLOTS_WORLD`.
2. **SQL** goes in `supabase/migrations/0007_gingerbread.sql`: §6.3 as its own file rather than appended to 0001, with two changes (FEATURES §2.12). The 0001 `revoke … from public, anon` fix belongs to the framework. The server-parity test parses `0007_gingerbread.sql`.
   - **Weighted reports.** `report_gingerbread` still records every report, but only reports from accounts at least 24 h old (`profiles.created_at`) or with at least one row in `finds` count toward `REPORT_HIDE` (3). Three fresh sock-puppet accounts can no longer hide a house.
   - **The owner sees every auto-hide.** Each auto-hide inserts a row into `gingerbread_hidden_log (house, at, reporters uuid[], reasons text[])`. An admin view `gingerbread_hidden_review` (house name, owner username, hidden since, report count, reasons) has no grants to `anon` or `authenticated`, so it is read in the Supabase dashboard. Clearing stays the design's dashboard step (`hidden = false`, delete the reports). No webhook.
3. **No Backend changes.**
   - `src/features/gingerbread/api.ts` exports `gingerbreadApi: GingerbreadApi`, choosing `supabaseGingerbread(kernel)` or `localGingerbread(kernel)` by `kernel.mode`.
   - Call `registerErrorCodes(['NAME_NOT_ALLOWED', 'BAD_NAME', 'BAD_HOUSE', 'OWN_HOUSE'])`.
   - Don't edit types.ts or backend.ts.
4. **`houseNameProblem`** lives in `src/features/gingerbread/moderation.ts`. It builds its own `RegExpMatcher` from `obscenity`, which is already a dependency. `src/lib/moderation.ts` is off-limits and doesn't export its matcher.
5. **Framework API (FEATURES §2).**
   - Activity ids `build` and `gallery` replace `gingerbread-build` and `gingerbread-gallery`. There is no `'activity'` store mode.
   - `startActivity` and `endActivity`. `requestExit('escape')` closes an open sheet or popover and returns false; otherwise it allows the exit.
   - `canvasGestures` with `screenRay`; `fadeTeleport` (sugar-white, ≤ 600 ms); `HudSlot` (`rail`, `dock`, `panel-right`, `card`); `setHud` for the title-capsule status.
   - `sendActivityEvent('gb', {o, r})` and `onActivityEvent`; `prefetchNear` for the editor chunk within 40 m of the tent.
6. **Presence.** Class `event` for both (on change, plus a 2 s heartbeat; FEATURES §2.9). `act {k: 'build', s: station, o: ownerUserId, n: [rev]}` and `act {k: 'gallery'}`, with badges "Decorating" and "Browsing houses" (atlas, framework).
6b. **Input.** During `build` and `gallery`, clicks, taps and drags reach the canvas (FEATURES §2.4, one input surface: no play-surface, and `requestPlay()` is a no-op for free pointers), so `canvasGestures` and `screenRay` picking work with the mouse and on touch. The name sheet's text field keeps its own keys (App.tsx's `typing()` rule); outside it, Enter and Space reach your activity through `input`, never a focused HUD button.
7. **Mounting** goes through the registry, not Bakery.tsx.
   - `entry.ts` gives a lazy `World` (`place.tsx`) with `near: [{ bakery centre, r: 450 }]`, rendered in the `feature-gingerbread` group with the POI transform applied inside your component.
   - That keeps the lane out of the POI's census budget.
   - Bakery.tsx changes only if a tent anchor must be exported.
8. **Text.** Plates and signs use the shared `TextAtlas` (`PlateAtlas` wraps it). There is no drei `Text`.
9. **Icons.** Use the shared glyphs in `src/ui/icons.tsx`: Undo, Redo, Rotate, Eraser, Heart, HeartFilled, Flag, Dice, Search, MapPin, Sparkles, Candy, House. Draw any others locally with the exported `Glyph`.
10. **Cut:** the Menu gallery item, live building (phase 2), remote turntables showing other builders' houses (P2), and the audio synthesis (register sfx names only; sound is off).
    - Tent copies are the showcase plus your own turntable: at most 3.
    - Remote builders still show as avatars with the badge at their turntable.
11. **Copy follows UI.md: no middle dots.** The design's examples use "·" between items: on plates the name, "by {username}" and the heart count are separate lines. The status capsule is "Your gingerbread house" plus a muted status word.
   - **Colour.** The bake toast uses the standard toast with the accent (`--os-accent`), not gold (FEATURES §0.8). The festive gold stays in the world: the oven glow and the sparkle burst on the turntable.
   - **Samples, not fake bakers.** Filler houses from `demo.ts` carry the plate line "A bakery sample" instead of "by {username}", in both backends, unless `kernel.demo` is true (dev builds or `?demo=1`), when the design's demo usernames show. As samples they take no hearts and have no Report action. Production never presents an invented baker (FEATURES §2.12).
12. **The rail corridor in sector 10** is yours (train.md §4.8):
    - clear cane trees, shrubs and lollies within 3.5 m at θ 286–308;
    - move the lamp at θ 299.2 and the pinwheel at θ 300.7;
    - the gumball machine at θ 310.6 stays;
    - the river bridge at θ 289.1 is rail's;
    - the Gingerbread Lane halt (θ 300.88–308.06, outer side) is rail's: keep it clear.
    - `conflicts(6)` must report zero hits in `sector-10`, `poi-bakery` and `feature-gingerbread`, and `heightDelta(14)` zero unexplained hits. The corridor terrain is permanent from F3 (FEATURES §2.13): plan the plots and plates on it.
13. **Sector asks** (§4.4) are yours, against the new lane:
    - poi.ts: the lollipop move, `clear()` rectangles for the tent and the new lane, the fence arc trim;
    - layout.ts: `keep()` the new plots;
    - biomes/bakery.ts: `pinesAt` returns 0 in the new lane strip.
14. **P0 and P1.** P0 includes the gallery list and detail, with hearts and Report, because the lane alone shows only 8–10 houses (the first loved houses would hold their slots all event) and once others' houses show, players need a way to report one. Thumbnails, search, coach marks and the showcase stand are P1.
   - **"Show on the lane"** (P0) in the gallery detail: it ends the gallery and puts the chosen house, locally and for you only, in the **visitor plot** (the first plot after yours, or the first plot if you have no house yet), replacing whatever stood there. Then it fades you (`fadeTeleport`, sugar-white) to that plot's plate, facing the house.
   - The house stays there until you pick another, reload, or go beyond 450 m (the lane unloads). The plot's plate shows the house's name, "by {username}" and its hearts, and you can heart it there.
   - It builds on the same idle slices as any lane house (one swap, geometries disposed).

## Your files

- `src/features/gingerbread/**`: format, surfaces, plots, lane, shell, pieces, batcher, plates, place, api, demo, names, editor, BuildView, BuildHud, GalleryPanel, thumbs, activity, moderation, gingerbread.css, entry.
- `src/world/sectors/bakery/*`, `src/world/sectors/BakerySector.tsx`, `src/world/sectors/biomes/bakery.ts`, `src/world/places/Bakery.tsx`.
- `supabase/migrations/0007_gingerbread.sql`, `tests/gingerbread/**`.

**Off-limits:** FEATURES §3.1: `src/lib/*` (including moderation.ts, types.ts, backend.ts, audio.ts), Menu.tsx, store.ts, icons.tsx, README.md.

## Interfaces

**You consume:** `registerActivity`, `ActivityModule` (build and gallery `camera()` with FOV 40 and the turntable rig), `canvasGestures`, `HudSlot`, `setHud`, `fadeTeleport`, `sendActivityEvent`, `onActivityEvent`, `TextAtlas`, `kernel` (with `kernel.demo`), `registerErrorCodes`, `registerPresenceView`, `useNearLatch`, `prefetchNear`, `useDay` (demo dates follow `?asof` via `now()`), `featureOn('gingerbread')`.

**You provide:** `plots.ts` (pure): `PLOTS` and `LANE_PLOTS_WORLD`, used by your own `bakery/layout.ts`.

## Budgets

| Item | Budget |
|---|---|
| Beyond 450 m | Nothing loaded |
| In play | ≤ 38 draws typical, ≤ 50 worst (`gbLane=max`) |
| Build mode | +12 draws |
| Triangles | ≤ 260k on the worst lane |
| Colliders | ≤ 140 |
| drei `Text` | 0 |
| Lights | 0 |
| Shadows | Lane shells only |
| Chunks | Lane ≤ 40 KB gz, editor and gallery ≤ 30 KB, demo ≤ 8 KB |

- One `useFrame`. Build houses on idle slices.
- Dispose geometries on swap; a test covers 50 swaps.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/gingerbread|world/sectors/(bakery|BakerySector|biomes/bakery)|world/places/Bakery)"`
2. `node --test tests/gingerbread/`, covering everything in design §12:
   - `parseHouse` fuzz;
   - `canPlace` reasons;
   - `hitSurface`, `remapPieces` and undo;
   - `composeLane` with 8–10 slots;
   - `localGingerbread`;
   - all 400 name suggestions;
   - server parity against `0007_gingerbread.sql`.
3. **Lane shots,** from the tree side of the new lane. Pick cameras from the new `PLOTS`, for example `--cam "<r_in−8>,0,7><r_out+4>,0,2"`. Take an eye-level walk, one plot close-up, and the tent from the side gate. Then run `--query "gbLane=max" --census --calls --views none`: added draws ≤ 50, added triangles ≤ 260k.
4. **Corridor:** `--js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` for part 10 reports zero hits (or explained height deltas). Also run `--terrain --spots`.
5. **Build mode:** `--query "play=1&hud=1&activity=build&station=1&gb=demo:3" --cam live --wait 2000`.
6. **HUD states,** with ui-shot `--js` hooks:
   - tray tabs, the name sheet, the draft card, coach marks, the gallery list, detail and report sheet;
   - `--query "touch=1" --size 820x1180` and `--size 390x844`.
7. **Two tabs** (local, `?as=alice` and `?as=bob`; local identity is per tab now, FEATURES §2.12): a bake in one appears on the other's lane within the debounce. Hearts and reports work across accounts, and alice stays alice after bob's tab opens (`OWN_HOUSE` fires only on your own house).
7b. **Show on the lane:** in the gallery, open a house's detail, press "Show on the lane", then shoot `--cam live` after the fade: you stand at the visitor plot's plate facing that house. `--query "…&gb=demo:3"` without `demo=1`: the filler plates read "A bakery sample".
7c. **Reports in SQL:** in the parity test, three reports from accounts younger than 24 h with no finds leave the house visible; three from accounts that qualify hide it and write one `gingerbread_hidden_log` row.
7d. **Prompts:** `--js "__codemas.activity.promptAudit()"` for the bakery lists nothing unexplained.
7e. **Canvas input:** in build mode, a scripted canvas click (`--js` dispatching pointer events on the canvas) places a piece, and the × still works afterwards (the HUD is never made inert by a click).
8. **Puzzle guard:** open a question modal mid-build. The session ends and the draft is kept.

## Definition of done

- **P0:** build, bake, lane (yours plus others plus samples) at the new plots, hearts at plates and in the gallery, the gallery list and detail with Report and "Show on the lane", weighted reports with the hidden-house log, Esc and × at any moment, touch build, presence badge, Supabase and local APIs.
- **Then P1:** thumbnails, search, coach marks, the showcase stand.
- tsc and tests pass, the budgets are met, the lane is clear of the corridor, and your report includes the new `PLOTS` and shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- Demo houses and pieces are original: no brands or characters.
