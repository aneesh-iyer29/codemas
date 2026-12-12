# Builder brief: `skyview` (wave 3; starts once rail's R1 is committed and a wave-2 slot frees)

## Goal

**The lighthouse lookout.** Climb the lighthouse (already climbable: the world finisher built the stair and the gallery) and use a spyglass on the gallery to look across the whole world, with zoom and gentle labels.

**Stargazing at the observatory.** Lie on a blanket, or look through the great telescope. The sky turns to night for you, and a constellation slowly draws the owner's face in stars.

## The owner's words

> for the lighthouse, make it so they're able to go up it and see across the entire world from the lighthouse

> for the observatory, make it so they can go stargazing and see stars in the sky but those stars just resemble my face
> (see the arthur armaing website as an idea for how my face could be resembled using stars)

## Design

`skyview.md`, all sections. Also 08-lighthouse.md's "Owner change": the stair, the gallery and the clear 2 × 2 m spyglass spot on the tree-facing side.

**Changes from the design (binding):**
1. **Framework API (FEATURES §2).**
   - `lookout`: pose (fixed eye); pointer lock on desktop, drag on touch; exits on menu, map, modal, hidden and **unlock** (your "any pointer-lock loss ends it"); presence `event`; touch `look` with pinch zoom; `hidesGifts: true`; `keys: ['Tab']`, so Tab and Shift+Tab reach you for label cycling even with the pointer locked (FEATURES §2.3, §2.4).
   - `telescope` takes a param `station: 'blanket-l' | 'blanket-r' | 'scope'`. Same policies, `hidesGifts: true`, presence `event`; touch `look`.
   - **Enter** (your confirm) and Space (skip) reach you through `input.confirmPressed` and `input.primaryPressed` with the browser default prevented; focus sits on the capsule, never the ×, so the first Enter can't end the activity.
   - The design's `StationDef` registry becomes `registerActivity` plus params.
   - Your `ActivityInput` fields map onto FEATURES': `zoomLog` → `zoom`, `aim`/`tap` → `tap`, `cycle` → `cyclePressed`, `confirm` → `confirmPressed`, `recentre` → `secondaryPressed`.
   - Your `CameraRig` is `CameraOut` (`pos`, `quat`, `fov`, `near`, `fogScale`). After the 0.6 s entry blend, CameraDirector applies your pose, fov and near verbatim, with no smoothing of its own (FEATURES §2.5), so the zoom's fov is exactly fov(z).
   - **Labels are projected in `late(camera)`**, which runs after the camera's matrices are final for this frame. Projecting in `update()` would use last frame's camera: about 100 px of label lag at high zoom while panning.
2. **Ambience is the framework's env.**
   - Stargazing: `pushEnv('skyview-night', { night: 1, snow: 0, stars: false })`, local only. `night` doesn't touch the Sky dome (FEATURES §2.10), so NightSky draws its own dome over it, as designed.
   - Lookout fog goes through the camera, not env: `camera()` sets `out.fogScale = 1 / (1 + 0.22 (z − 1))`. CameraDirector is the only fog writer and multiplies the env's base density by it (FEATURES §2.10).
   - Lookout env: `pushEnv('skyview-lookout', { lodScale: min(z, 4), snow: 0.3 })`, re-pushed with blend 0 only when z changes by 0.1 or more.
   - Env `lodScale` multiplies `Detail` ranges. It is the inverse of the design's distance scale `1 / min(z, 4)`, and has the same effect.
   - `popEnv` on exit.
   - **P1, the tree fade:** when the lookout aims within 4° of the tree at 2× or more, push `{ treeFade: 1 }` (framework P1; FEATURES §2.10), so the house and the sled run behind the tree can be seen. Until it lands, the label says "Behind the tree from here", as designed.
3. **LOD bias** applies only to `Detail` ranges (through env `lodScale`, capped at 4). Measure it: at most +60 calls at full zoom, or drop it. InstancedProps bias is cut.
4. **The zoom cap defaults to 6×** (owner question; the design allowed 10×). Hidden gifts must never be revealed by zoom. The framework does the work (FEATURES §2.7): HiddenGifts draws no unfound gift while a def with `hidesGifts` is active, and none beyond 90 m at any time. Your check (verification 2): from the gallery at 6×, every unfound gift is either unmounted or under 2 px when projected.
5. **Cut:** "your star".
6. **The portrait.** The owner's most personal ask, so nothing placeholder ever reaches players (FEATURES §8.24, §9 Q2).
   - **The photo request goes out now** (the lead, wave 0): a front-facing photo with even light and a plain background, plus the "arthur armaing" link, by **Dec 10**.
   - `scripts/portrait/make_portrait.py` (Pillow and numpy, a dev tool, not npm) reads the photo from **outside the repo** (default `<portrait folder>/input.jpg`). It writes `src/features/skyview/portrait.json` (about 14 KB) and nothing else inside the repo. Its debug renders go to `<portrait folder>/out/`, never into `scripts/portrait/out/`, because they show the face. So the photo and anything derived from it as an image can never be committed.
   - **Two styles for the owner to choose:** `--style stipple` (a stippled likeness, the lines faint) and `--style lines` (constellation lines over sparser stars). The lead sends both debug PNGs; the owner picks one and may name the constellation.
   - **Caption:** only what the owner gives (`--name`, `--subtitle`). With no name there is no caption at all: never "The Puzzlemaker" or any other stand-in.
   - **Without a photo, stars only.** The loader picks `portrait.json` when it exists; otherwise stargazing shows the field stars with no portrait, no lines, no caption and no wink, and the copy never mentions a portrait. The snowman (`portrait.placeholder.json`, still generated and committed) loads only with the dev flag `?portrait=placeholder`, so your shots can show a drawn constellation.
   - When the photo arrives mid-event, the lead runs the script, commits `portrait.json` and redeploys: the face turns on (FEATURES §2.14, every flip is a redeploy).
   - **Update (lead, Dec 8): the photo arrived** (`<portrait folder>/input.jpg`: glasses and a busy city background, so `--no-bg --crop` with measured anchors). The lead built `scripts/portrait/make_portrait.py`, `portrait.json` and `portrait.placeholder.json` early on branch `owner-portrait`; by the time you start they are on main. Don't rewrite the script: build the loader and renderer around the JSON. If the JSON has a `glasses` line group, draw it like the other groups. Script changes go through a change request.
   - **Update (lead, Dec 8 afternoon): what the JSON holds, so the renderer must not assume the design's numbers.**
     - `groups` has eight entries: the design's seven plus `glasses` (9 of the 57 lines). Give `REVEAL.groups` a `glasses` slot at [9.4, 10.2], between eyes and nose. Any group missing from `REVEAL.groups` gets a default slot (the mouth's window) so a future group still draws and never throws. The quick reveal draws every group at once, glasses included.
     - Read `nNaked` from the JSON (420 in the current file) and the star count from `stars.length` (1002). Never hard-code the design's 360 or 900.
     - The portrait budget in the table ("portrait JSON ≤ 16 KB") is gzip -9, the same way the lazy chunk is counted and the script's default `--budget gzip`. The current file is 23.7 KB raw and 6.5 KB gzipped. Verify it gzipped.
     - `name` and `subtitle` are empty until the owner names it, so there is no caption (the rule above).
     - **The owner chose stipple** (Dec 8), the committed file, and gave no name, so there is no caption. Build against the committed file.
7. **Shared clock.** The beam phase `beamAngle()` and the 12 s meteor slots use `worldNow()` / `worldSec()`.
8. **Presence.** Class `event` for both (FEATURES §2.9). The aim changes continuously, so quantize it to 2° and send it at most once a second; remotes ease toward it.
   - `act {k: 'lookout', n: [aimYaw, aimPitch, zoom]}` and `act {k: 'telescope', s: stationIndex, n: [aimYaw, aimPitch]}`.
   - Register both views (lean at the spyglass and the scope, recline on the blankets). The second name-tag line is the framework badge.
9. **Exports and placement.**
   - From your lighthouse and observatory files: `GALLERY`, `SPYGLASS_SPOT`, `LENS`, `beamAngle`, `LADDER`, `TELESCOPE_AIM`.
   - The spyglass goes on the finisher's clear 2 × 2 m gallery spot. If that is missing, use the design's fallback (local (4.0, 30.4, −10.1)).
   - Keep spot `lamp-room` valid and truthful.
   - **Prompts.** `lamp-room` sits at least 4 m from the spyglass and the observatory's telescope spot about 2.1 m from the telescope base. An unfound gift wins (priority 10); a found but unsolved one drops to priority −1 and radius 1.5 m (FEATURES §2.7), so it no longer blocks "Use the spyglass" or "Look through the telescope". Run `__codemas.activity.promptAudit()` and explain any entry.
10. **Corridor.** Rail's R1 cleared sectors 8 and 9 (corridor moves only). You verify zero `conflicts(6)` hits and zero unexplained `heightDelta(14)` hits when you finish. The corridor terrain is permanent from F3 (FEATURES §2.13).
11. **Labels** (names only for visited POIs, per MapView's rule) are DOM labels in `HudSlot name="layer"`, positioned in `late(camera)`, with occlusion at 4 Hz (P1). There is no drei `Text`. Label taps on touch reach the canvas (FEATURES §2.4, one input surface).

## Your files

- `src/features/skyview/**`: entry, Spyglass, StarBlankets, lookout, LookoutHud, LongBeam, targets, stargaze, NightSky, skyShaders, starfield, portrait, StargazeHud, skyview.css, `portrait.placeholder.json`, `portrait.json`.
- `src/world/sectors/lighthouse/*`, `LighthouseSector.tsx`, `places/Lighthouse.tsx`, `src/world/sectors/observatory/*`, `ObservatorySector.tsx`, `places/Observatory.tsx`, `biomes/{lighthouse,observatory}.ts` (only if needed).
- `scripts/portrait/**`, `tests/skyview/**`.

**Off-limits:** FEATURES §3.1 (Sky.tsx, Snow.tsx, World.tsx, kit.tsx: the env does the work), and HiddenGifts.

## Interfaces

**You consume:** `registerActivity` (with `hidesGifts` and `keys`), `ActivityModule` (with `late`), `ActivityInput`, `CameraOut` (with `fogScale`), `pushEnv` and `popEnv`, `HudSlot`, `setHud`, `canvasGestures` (touch aim), `worldNow`, `worldSec`, `registerPresenceView`, `forEachRemote` (player dots), `useGame` (visited, questions, finds), `featureOn('skyview')`.

**You provide:** nothing to others.

## Budgets

| Item | Budget |
|---|---|
| Idle | ≤ 4 draws |
| Near static | ≤ 4 (spyglass and blankets) |
| NightSky | ≤ 8 draws (dome, field stars, portrait stars, lines, sparks, meteors, moon), mounted only while stargazing |
| Lookout LOD bias | ≤ +60 calls |
| Triangles | ≤ 40k |
| Colliders | ≤ 4 |
| drei `Text` | 0 |
| Lights | 0 |
| Lazy chunk | ≤ 30 KB gz, plus portrait JSON ≤ 16 KB |

The long beam is lazy and only mounted while on the gallery.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/skyview|world/sectors/(lighthouse|observatory|LighthouseSector|ObservatorySector)|world/places/(Lighthouse|Observatory))"`
2. **Lookout:**
   - `node scripts/shoot.mjs --part 8 --with center --query "play=1&hud=1&activity=lookout&zoom=1&yaw=0" --cam live --wait 1500`;
   - the same at `zoom=3` and `zoom=6`, and toward a far POI;
   - `--calls` at zoom 6 (≤ +60);
   - **the gift check** (change 4): at zoom 6 toward each neighbouring POI, `--js` lists every unfound gift with whether it is mounted and its projected height in pixels; each is unmounted or under 2 px. Then exit and repeat from the gallery on foot: no unfound gift beyond 90 m is drawn;
   - **keys:** with the lookout active, Tab and Shift+Tab cycle labels and Enter confirms without ending the activity (`--js` dispatching keydown).
3. **Stargazing:**
   - `node scripts/shoot.mjs --part 9 --query "play=1&hud=1&activity=telescope&station=blanket-l&reveal=quick&portrait=placeholder" --cam live --wait 14000`, which should show the snowman drawn;
   - the same without `portrait=placeholder` and with no `portrait.json`: field stars only, no lines, no caption, and no text that mentions a portrait or a placeholder;
   - the same with `station=scope`;
   - one shot after exit, confirming the day returns (`popEnv`).
4. **Climb sanity:** the shoot tool's `--spots` for lighthouse and observatory, plus a `--js` walk with `__codemas.teleport` to the stair foot, then a scripted forward input with `__codemas.activity.input` (walker keys). Confirm the gallery is reachable without jumping. If it isn't, file a request: the stair is static art from the world finisher, now in your files, so fix small collider gaps yourself.
5. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('lookout', {})"` and the telescope equivalent. Repeat with `--query "touch=1" --size 844x390`.
6. **Census:** parts 8 and 9, plus `[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]` showing zero hits (or explained height deltas).
7. **Tests** (`npm test -- tests/skyview/`): portrait JSON validation (including a JSON with no name: no caption), `beamAngle` continuity, meteor-slot determinism, the label projection against a known camera.
8. **Portrait script:** run it with `--placeholder` and with a test image you draw with Pillow into `<portrait folder>/` (never a photo of a person, and no downloads): `git status --porcelain` (read-only) shows only `portrait*.json` changed inside the repo, and both styles' debug PNGs land in `<portrait folder>/out/`.
9. **Prompts:** `--js "__codemas.activity.promptAudit()"` for the lighthouse and the observatory.

## Definition of done

- **P0:** the lighthouse lookout (zoom ≤ 6×, look, labels for visited sites, gifts hidden), stargazing on the blankets and through the telescope with the owner's portrait if `portrait.json` exists (stars only otherwise, with no placeholder copy anywhere), the two-style script, local night ambience, Esc, Enter, Tab, × and touch, presence.
- **Then P1:** label occlusion, the long beam, meteors, the wink, the tree fade.
- tsc passes, the budgets are met, and your report includes shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- The owner's photo never enters the repo or any log.
