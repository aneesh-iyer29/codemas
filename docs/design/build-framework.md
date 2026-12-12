# Builder brief: `framework` (wave 1, alone)

You build the shared systems that every feature stands on. Nobody else runs while you work. Wave 2 (six builders)
starts the moment your fourth checkpoint is committed, so finish in order and keep each checkpoint shippable.

**Read first:**
- `FEATURES.md` §0–§2. This is your spec; its TS signatures are binding.
- MASTER.md: rules, budgets, the shoot tool.
- UI.md: Liquid Glass.
- The code you will edit, listed below.

**Skim for what consumers need:** each design's "what it needs from the framework" section (fishing.md, sled.md §9, ski.md §9.1, tesseract.md §9, train.md §9.1–9.3, springs.md §9, skyview.md §9.1, gingerbread.md §9.6). Where those disagree with FEATURES.md, FEATURES.md wins.

## Goal

One activity framework, so every feature works the same way:
- enter and exit;
- input on keyboard, mouse and touch, through one input surface;
- camera rigs;
- the glass activity HUD;
- prompts;
- fades and teleports;
- presence of activity and pose, cheap on the wire and safe to receive;
- a backend kernel;
- world time;
- the ring-railway corridor in the terrain;
- dev flags and shot tools that tell the truth.

It must cost **nothing** when no feature is active, make walking and jumping identical on every refresh rate, and
leave the daily puzzle flow exactly as it is.

## The owner's words (the whole request this framework serves)

> here are some things I want implemented in each of the sectors along with the details … (see FEATURES.md and the
> feature briefs; every feature quotes its own part). Players are "friends and classmates on laptops and phones, many casual".

## Your files

**New:**
- `src/activity/{types,registry,store,driver,input,gestures,camera,motion,transitions,standSpot,prompts,presence,env,colliders,hooks,dev,index}.ts`
- `src/ui/activity/{ActivityHud.tsx,HudSlot.tsx,Veil.tsx,TouchControls.tsx,activity.css}`
- `src/features/{registry,flags,types}.ts`
- stub `src/features/{lake,sled,ski,springs,gingerbread,rail,train,skyview,tesseract,castle}/entry.ts`, each `export const entry: FeatureEntry = { key: '<key>' }`. From wave 2 these belong to the features.
- `src/lib/{worldTime,kv,progress,settings,sfx,textAtlas,quality}.ts`
- `src/world/rail/{route,timetable,stops,conflicts}.ts`
- `src/world/{GradeEffect,EnvDriver,LocalAvatar}.tsx`
- `supabase/migrations/0002_framework.sql`
- `tests/setup.mjs`, `tests/framework/*.test.ts`

**Edits:**
- `src/App.tsx` (keys, the Esc chain, `resumePointer` for M)
- `src/main.tsx` (`vite:preloadError` only)
- `src/index.css`: phone-width and touch-layout fixes only (prompt, hint and caption above the controls)
- `src/ui/{Hud,Menu,Screens,icons}.tsx` (Menu.tsx: `requestPlay` and the new `resumePointer` only)
- `src/lib/{store,runtime,types,backend,clock,devflags,config}.ts`
- `src/world/{World,Player,CameraDirector,Players,Avatar,Pois,HiddenGifts,Presents,Ground,Forest,Sky,Snow,MapView,shape,dev}.ts(x)`, and `Tree.tsx` only for the P1 `treeFade`
- `src/world/sectors/scatter.tsx`, `src/world/sectors/biomes/util.ts`
- `src/world/places/kit.tsx`: `Detail` honours `lodScale`
- `scripts/shoot.mjs`, `scripts/ui-shot.mjs`
- `vite.config.ts`: a `define` of the server root and git HEAD only
- `vercel.json`: the `/assets/` rewrite exclusion only
- `package.json`: a `"test"` script only
- `supabase/migrations/0001_init.sql`: the revoke fix only

**Do not touch:**
- Any sector folder other than `scatter.tsx` and `biomes/util.ts`. `frame.ts` stays as it is (the corridor is a scatter post-filter). The biome files belong to their sector owners.
- Any POI file except `kit.tsx`. `places/index.ts` stays as it is (`registerSpotReach` replaces the old `PoiBuild.reach` idea).
- `src/world/sectors/center/**`, `src/world/sectors/frontier/**`.

## Work in four checkpoints

Report to the lead at each one; the lead commits.

### F1: tools, core, frame order, input surface, HUD, prompts, transitions, Esc

0. **Tools first,** because every later check needs them.
   - `scripts/ui-shot.mjs`: the default `--base` becomes `http://localhost:5199` (5200 was a stale perf-pass server); add `--query`.
   - `scripts/shoot.mjs`: `--js "<expr>"` (awaited, result printed), `--wait <ms>`, `--cam live`.
   - Both tools print `__codemas.build()` (`{ root, head }`) on start, and retry once, printing `reloaded mid-capture`, when the page navigates or Vite reloads during a capture.
   - `vite.config.ts`: `define` `__CODEMAS_ROOT__` (the server's cwd) and `__CODEMAS_HEAD__` (`git rev-parse --short HEAD` at start-up, read-only).
   - Shot mode: `?play=1` (sign in local player `shot`, mount Player and the driver, phase ready) and `?hud=1`. `Ground.tsx` builds its trimesh collider when `!SHOT || PLAY`; today headless players fall through the terrain to the kill plane.
   - Until this lands, pass `--base http://localhost:5199` yourself.
1. **Activity core.** `types.ts`, `registry.ts`, `store.ts` and `driver.ts` per FEATURES §2.2: start gating, the pending prompt, forced exits, the §2.3 interrupt policies, queued exits, `MotorFrame`, `late`, `setRing`.
2. **Frame order and the physics step** (§2.2). Today Player sets a kinematic target every rendered frame while rapier steps on a fixed 1/60 accumulator, so a 120 Hz screen halves walking, running and jump height.
   - World.tsx: `<Physics timeStep="vary" updatePriority={-2}>`. Player.tsx: `useFrame(…, -3)`. CameraDirector: `useFrame(…, -1)`. EffectComposer keeps 1; nothing else in the framework uses a non-zero priority.
   - Player clamps its own integration at dt ≤ 1/15 s and calls the character controller once per frame. `player.speed` (presence `vel`) comes from the applied displacement over dt. **Remove the per-frame `new THREE.Vector3()`** while you're there.
   - `motor` activities: one `computeColliderMovement` and one `setNextKinematicTranslation` per frame, from `MotorFrame.slide(disp)`.
   - CameraDirector: env step, rig, fog and background write, `updateMatrixWorld`, then `late(camera)`. Once a rig's blend-in is done, apply its `pos`, `quat`, `fov` and `near` verbatim (no fov lerp).
   - Dev `?fps=30|60|120`: Canvas `frameloop="never"` and a timer calling `advance(t += 1 / fps)`.
3. **Queued teleports and exits** (§2.8). DOM handlers only enqueue. At the top of its tick the driver calls `setTranslation` and `setNextKinematicTranslation` to the same point, zeroes vy, re-enables the collider, skips the controller for that frame and snaps the camera. `findStandSpot` excludes the player's own collider. Add `warmPrograms()`. There is no `launchPlayer`.
4. **The input surface and keys** (§2.4).
   - Hud.tsx renders neither `.play-surface` nor "Click to play" while an activity is active or the touch layer is on. Today that full-screen div takes every click and tap and calls `requestPlay()`.
   - Menu.tsx: `requestPlay()` does nothing while the active def's pointer is `'free'` (or `'keep'` with the pointer free). Add `resumePointer()`. App.tsx's M branch, Hud's `leaveMap` and the Menu's map row use it.
   - A `'lock'` activity whose lock request is refused (the browser's cool-down after an Esc unlock) keeps running with the pointer free: keys work, and the first canvas click requests the lock.
   - App.tsx: the Esc chain (menu → modal → map → activity veto → menu, keeping the 400 ms `unlockedAt` guard). While an activity is active and no text field has focus, Space, Enter, Shift, the arrows and `def.keys` go to the driver with `preventDefault`. Tab passes to the activity only when `def.keys` lists it (today's early return for Tab under pointer lock stays for everything else). `def.blockKeys` are swallowed. pointerlockchange feeds `unlock`; visibilitychange feeds `hidden`.
   - No Ctrl or Meta anywhere: crouch is C, cycle is V.
5. **Prompt system** (§2.7). Extend `Interactable` in runtime.ts (`reach`, `band`, `priority`, `modes`, `when`), write `resolvePrompt()` (allocation-free) and extend the store `Prompt`. Hud renders `kbd` from `key`, the ring (a CSS variable written by `setRing`), and the disabled and pending states; on touch the prompt is a button.
   - `registerSpotReach`, `spotReach`, `promptAudit` and `setPromptRing` (the world prompt's ring while no activity runs, written to the same CSS variable as `ctx.setRing`) in prompts.ts. Export the shared `input` object from input.ts, rebuilt every frame while walking too.
   - **HiddenGifts:** an unfound gift registers with priority 10, `reach: 'sphere'`, radius 3.4 and `when: () => spotReach(poi, spotId, local)`; a found but unsolved gift ("Reopen the Day N question") with priority −1 and radius 1.5. Draw an unfound locked gift only within 90 m (horizontal) of the player, fading out from 70 m, and none while the active def has `hidesGifts`. Export `forEachUnsolvedHide(cb)` (released, unsolved days' hide positions in world space) for the lake pile.
   - **Presents** register with priority 10.
6. **HUD shell** (§2.6): `ActivityHud.tsx` (capsule, ×, detail, chips, accent progress line, expanded card, hint in the prompt slot, card host, paused sheet, panel hosts, layer) and the `HudSlot` portals.
   - Mount it from Hud.tsx as a sibling of `.hud`, outside the `inert` wrapper. While the pointer is locked its buttons take `tabindex="-1"`. Slots sit in a `pointer-events: none` wrapper with per-control opt-in.
   - On entry with a free pointer, focus moves to the capsule (`tabindex="-1"`, labelled with the title), never the ×; on exit it returns to the canvas.
   - Hide the crosshair per the def. Reduced motion, reduced transparency and more contrast.
7. **Transitions** (§2.8): `Veil.tsx` (colour plus caption), `runTransition`, `teleportPlayer` (queued, bumps `tp`, respects `LOCK_SPAWN` before LAUNCH), `fadeTeleport`, `findStandSpot` (Rapier shape query, soft blockers), moving blockers, fall hooks.
8. **`scriptInput` drives the walker too** when no activity runs (moveX/Y, primary = jump, boost = run; `touch: true` uses the touch stick mapping), so headless climb tests (lighthouse stair, castle pillars) can walk and jump. `pointerLocked: true` makes real canvas mouse buttons count as locked, for the lake's hold-to-reel check in a headless browser that refuses the lock.
9. **A dev-only `'test'` activity.** Add `'test'` to `ActivityId` and register it only in dev: pose, pointer `'free'` (so the input-surface checks run on it), an orbit camera, a HUD chip, a 1 s fade on enter, a paused sheet, an `exitPose`, and `keys: ['Tab']` with a chip that counts Tab presses.

### F2: presence, avatar, touch, quality, gate

1. **types.ts.** `PlayerState` gains `pitch`, `act`, `vel`, `tp`, `warm` (whole seconds left, 0–255) and `fx`. `WorldLink` gains `emit` and `onEvent`, with Supabase broadcast `'act'` and local BroadcastChannel `{type: 'act'}` (§2.9).
2. **Players.tsx rewrite** (§2.9):
   - send classes: `move` at most 5 Hz past a 5 cm or 0.01 rad threshold; `event` on `act` changes (aim at most 1 Hz); both with a 2 s heartbeat and an immediate packet when `act`, pose, `fx` or `tp` change;
   - the wire: centimetres, 0.01 rad, `vel` to 0.1, `t` from `worldNow()`, absent fields omitted; username and avatar in presence metadata (Supabase) or on join and every 10 s (local);
   - receiving: clamp and validate every field (finite, |x| and |z| ≤ 900, y in [−450, 400], known ids, short strings and arrays) and ignore a sender above 12 messages per second for 10 s;
   - name tags from an id → username cache (`profile_names` in Supabase mode, the local roster in local mode), never from packets;
   - one `useFrame` for all remotes, no per-frame React state or allocation; views and dead reckoning, a snap on `tp`, a 0.3 s fade on `act` changes;
   - full detail for the nearest 16 within 40 m, a merged figure beyond, hidden past 160 m;
   - every name tag and badge in one instanced TextAtlas draw (TextAtlas starts here; finish it in F4);
   - `remoteAnchor`, `forEachRemote`, `injectRemote` (only when `kernel.demo`) and `removeRemote`. Bots don't count toward `remoteCount`;
   - `setPresenceFx(k)`: an immediate packet, repeated for 2 s.
3. **backend.ts, presence part.** The Supabase `world` channel becomes private (`config: { private: true }`), with username and avatar in presence metadata. The RLS policies come in 0002 (F4).
4. **Avatar.tsx rebuild** (§2.9). Today each avatar is about 19 meshes with their own materials, about 10 casting shadows, plus a drei `Text`: roughly 30 draws per remote, and a full coach would cost 500 or more.
   - At most 6 rigid parts (torso with scarf, head with hat per hat style, two arms, two legs), merged with vertex colours, one shared material.
   - Remotes as instanced parts, one InstancedMesh per part type with per-instance colours: 10 draws or fewer for every remote. Two instance sets keep shadows to remotes within 30 m.
   - The `AvatarPose` set with lean, crouch, headYaw, hideHat and prop anchors, driven by refs. Document each pose's contact points in a comment.
   - `LocalAvatar.tsx` uses the same parts for `showSelf`.
   - If instancing runs long, ship per-avatar merged meshes (5 draws each, shared materials) and say so.
5. **Touch layer** (§2.4): `TouchControls.tsx` with the walk, stick, halves, look, gestures and none layouts.
   - Walk: deflection 0.12–1.0 maps linearly to 0–WALK; a latching Run button (56 px, above the jump button) raises the top speed to RUN and releases after 1.5 s without stick input; the 64 px jump button; the prompt as a button.
   - The 84 px action button with its ring (`setRing`), `touchButtons`, safe areas.
   - Feed both Player walking and `ActivityInput`. Add `canvasGestures` with `screenRay`.
   - index.css: with the layer on, the prompt, hint and cinematic caption sit above the controls (bottom ≥ 200 px plus the safe area), wrap to two lines and stay within `calc(100vw − 32px)`.
6. **Quality tier** (§2.10). `quality.ts` (coarse pointer, `?quality=`, a PerformanceMonitor decline remembered in settings). World.tsx applies the low tier from the first frame: dpr 1, a 1024 shadow map (SHADOW_HALF unchanged), multisampling 0, no N8AO, snow ×0.35, `lodScale` 0.7, forest near 60. A decline mid-session changes dpr, N8AO, snow and lodScale only.
7. **The gate.** `Screens.tsx` / `App.tsx`: when `featureOn('touch')`, coarse pointers get in at any width. Keep the fine-pointer path unchanged. Production keeps `touch` off until the lead's real-phone check passes.
   - Check every existing window at 390×844 and 844×390 with ui-shot. Fix only what is unusable, in `index.css`.
   - If a fix is big, stop and report: phones then stay behind the flag.

### F3: rail corridor, env, world services, time

1. **`src/world/rail/route.ts`, `timetable.ts` and `stops.ts`** from train.md §4.1–4.5 and §9.2 (signatures exact; copy its code blocks). Use the constants in FEATURES §2.13.
2. **Integration, unconditional** (§2.13). The corridor is permanent world from this checkpoint on: no `featureOn('rail')` in terrain code.
   - `shape.ts`: `baseHeight` plus the rail wrapper.
   - `drift(x, z)` moves to `biomes/util.ts`; shape.ts imports it.
   - `scatter.tsx`: `scatterWedge` post-filters its output with `!railBlocked(x, z, pad)` after every RNG draw, so indices, variants and spacing elsewhere stay as they are; plus the `StaticColliders` `tag` prop.
   - `Forest.tsx`: the post-filter, plus `export CulledInstances`, `forestLod` and `Biome.pineVeto`.
   - `Ground.tsx`: the ballast tint and the `'ground'` collider tag.
   - `?railmask=1`, and `conflicts.ts` with `__codemas.rail.conflicts(W)` and `__codemas.rail.heightDelta(W)`.
3. **Env** (§2.10).
   - `env.ts`, and `EnvDriver.tsx` in World.tsx with no `useFrame`: CameraDirector calls `envStep(dt)` first in its frame.
   - The `overworld` group wraps Ground, Forest, Sectors, Pois, Center, Spawn, Details, Tree, BranchPath, Presents, Mountains, **Sky (the dome with its Stars) and Snow**. HiddenGifts, Players, LocalAvatar and the feature groups stay outside.
   - **One fog writer:** CameraDirector writes `scene.fog` and `scene.background` once per frame, density = env base × its mode factor × `CameraOut.fogScale` × the dev multiplier. EnvPatch has no `fogScale`.
   - `night` (fog, background and lights; the Sky dome isn't touched), `snow` (Snow.tsx), `stars` (Sky.tsx), `lodScale` (kit.tsx `Detail`) and `forestLod`.
   - `GradeEffect.tsx` replaces `HueSaturation(0.14)`: P0 `saturation` (0 = grey, 1 = today, up to 1.5 boosts past today for the sled's arrival flood) and `keepRed`; neutral must be pixel-identical. Hue, warmth, contrast and `treeFade` (Tree.tsx) are P1.
4. **Time.** `worldTime.ts` (server samples, slew and jump, `?wt=`). `useDay()` and `onDayChange` in clock.ts, whose ticker is `unref()`'d where that exists.
5. **config.ts.** `DISCOVERY_EXTRA` (the station at `clockPos(5, 252)`, r 34); POI names: mill → "Elsewhere", station → "Codemas Central" (blurbs to match, one line each); `POI_ACTIVITY` lines (§2.10). Pois.tsx reads them, skips discovery during activities and mentions the activity once in the discovery toast; the map card (MapView or the Hud map panel, wherever the card lives) shows the line once the site is discovered and its feature is on. config.ts reads `import.meta.env?.VITE_LOCK_SPAWN`.

### F4: backend, storage, registry, helpers, dev, tests

1. **backend.ts.**
   - The `kernel` (rpc, userId, username, kv, serverTime, `demo`) and `registerErrorCodes`, plus `kv.ts` (locks, storage events) and `progress.ts`.
   - **Per-tab identity:** capture the local user once per tab at boot (`?as=` goes to sessionStorage) instead of re-reading the shared `user` key on every call; per-user kv keys are namespaced by user id.
   - The Day 3 `setNow` pin applies only in dev builds.
   - The fake leaderboard rows and any other invented players appear only when `kernel.demo`.
2. **Migrations.**
   - `0002_framework.sql` per FEATURES §2.12: `server_time`, `current_day`, `activity_progress` (with the feature list check, not a regex), `save_activity`, `load_activity`, `profile_names`, and the `realtime.messages` policies for topic `world`, with grants.
   - In `0001_init.sql`, change every `revoke execute … from anon` to `from public, anon` and review the other grants. No other change.
3. **Registry.** `features/{types,flags,registry}.ts` (dev defaults all on; production `VITE_FEATURES`), `<FeatureWorlds/>` in World.tsx (`feature-<key>` groups, `Safe` plus Suspense, never inside the loader's Suspense, honouring `?focus=`), `<FeatureHuds/>` in Hud.tsx, `?featfail=`, `__codemas.featuresReady()`, `useNearLatch` (mount hidden, `compileAsync`, reveal) and `prefetchNear`, and the stub entries.
4. **New deploys.** main.tsx: `vite:preloadError` shows "A new version is ready" with a Reload button, at most once a minute; the `Safe` boundary treats a chunk load error the same way. vercel.json: the SPA rewrite becomes `"source": "/((?!assets/).*)"`.
5. **Helpers.** Finish `textAtlas.ts`, plus `sfx.ts` (registry, no-op while sound is off), `settings.ts`, `motion.ts`, and the shared glyphs in `icons.tsx` (export `Glyph` too).
6. **Dev.** All §2.16 flags and console APIs, including `?demo=1`, `promptAudit()`, `featuresReady()` and `build()`.
7. **shoot.mjs, the rest.** `--perf` (printing `renderer.info.programs`), census groups for `feature-*` and `activity-*`, and awaiting `featuresReady()` after `ready()`.
8. **Tests.** `tests/setup.mjs` uses `module.registerHooks` to resolve extensionless and folder specifiers to `.ts` and `index.ts` and to prepend `import.meta.env ??= {}` to src modules. package.json: `"test": "node --test --import ./tests/setup.mjs tests/"`. `tests/framework/`: route (with the 8 ms per 100k micro-bench), timetable (departures on even minutes; the smallest front-to-rear gap ≥ 270 m sampled every 0.1 s over 480 s; parked-train clearance; dwell windows), worldTime, prompts (order, band and sphere, Reopen at −1), keys (no Ctrl or Meta binding), kv.
9. **The corridor survey,** right after F3 is committed: write `docs/design/rail-conflicts.txt` with `conflicts(6)` and `heightDelta(14)` per part, for rail and the wave-2 owners.

## Interfaces you provide

FEATURES §2, exactly. Put TSDoc on every export in `src/activity/index.ts`, which re-exports the public API. Feature builders read that file, not your internals. After F4 the API is frozen: changes only by request.

## Budgets

- **Idle:** 0 added draws, 0 colliders, and no `useFrame` work beyond constant-time checks when no activity runs.
- **Main bundle:** +40 KB gz or less.
- **Remotes:** 10 draws or fewer for every remote together, plus 10 shadow draws or fewer; one draw for all name tags.
- **LocalAvatar:** 6 draws or fewer, only while `showSelf` is set.
- **Rail terrain:** the wrapper costs at most 8 ms per 100k `groundHeight` calls (the micro-bench in `tests/framework/route.test.ts`).
- **GradeEffect:** pixel-identical to today when neutral.
- **Presence:** a typical packet ≤ 160 bytes of JSON; ≤ 5 messages per second while moving, ≤ 0.5 while seated or idle.

## Verification

Run one browser command at a time.

1. **Baseline first** (before any edit, if the lead hasn't): `node scripts/shoot.mjs --part center --with 6 --census --calls --views none` and the same for parts 1–12. Also a "before" ui-shot run: `node scripts/ui-shot.mjs --base http://localhost:5199`. Keep both.
2. **Type check:** `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(activity|ui|lib|features|world/(rail|World|Player|CameraDirector|Players|Avatar|Pois|HiddenGifts|Presents|Ground|Forest|Sky|Snow|MapView|shape|GradeEffect|EnvDriver|LocalAvatar))"`
3. **UI regression:** `node scripts/ui-shot.mjs`, all states, against the "before" run: hud, playing, prompt, toast, menu, map, leaderboard, board, profile, present, question, solved, cinematic, landing, onboarding, loading.
4. **The test activity:**
   - `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('test', {})"` gives the capsule, chip and ×, with focus on the capsule.
   - The same with `--query "touch=1" --size 390x844` gives the touch layout.
   - A scripted Esc `__qaKey('Escape')` exits. Opening a modal mid-activity applies the policy.
   - **Enter** pressed right after entering doesn't end it.
   - **A canvas click** produces `input.tap` and a gesture, and `document.pointerLockElement` stays null; the × stays clickable. Closing the map with M doesn't lock the pointer.
   - Tab presses reach the activity's chip.
5. **Refresh rate:** `node scripts/shoot.mjs --part 6 --query "play=1&fps=30" --js "<5 s scripted walk, then run, then a jump; print distances and apex>" --views none`, then the same with `fps=120`. Walk 45 ± 0.5 m, run 130 ± 1.5 m, apex 1.56 ± 0.1 m at both.
6. **Shot-mode ground:** with `--query "play=1"`, `player.pos.y` stays at ground + 1.6 for 10 s.
7. **Presence:** `--js` that starts `test`, then `injectRemote`s a `bot:` state carrying `act {k: 'test'}`. Shoot it: pose, badge and fade. Then 24 bots seated in a row like a coach: `--census --calls` shows avatars ≤ 10 draws plus ≤ 10 shadow draws, name tags 1 draw. Print one encoded packet's size.
8. **Rail:**
   - `node scripts/shoot.mjs --part 5 --query "railmask=1" --cam "240,0,60>300,0,0"`;
   - `--terrain` for parts 1–12 (spoke-path slope ≤ 12°, |h| ≤ 4 within 90 m of POIs);
   - `--spots` for every POI, to confirm no spot moved relative to the ground;
   - the corridor survey (F4.9);
   - `npm test`.
9. **Grade:** a standard view before and after the GradeEffect swap, diffed with a tiny node script that prints the mean absolute pixel difference: under 0.5 on 0–255. Then one shot with `__codemas.env.push('t', {grade: {saturation: 0.15, keepRed: 1}})`: grey with reds kept.
10. **Env:** from inside the library, push tesseract's patch (`hideWorld: true`, `fogColor`/`background` `#6e4b2c`, `fogDensity: 0.014`, `snow: 0`, `stars: false`): no sky dome, no snow, the fog honoured. Pop it: the world returns. Print `renderer.info.programs` around `warmPrograms()`.
11. **Idle cost:** census for every part again. Draws and calls within ±1 of the baseline, or lower with the reason (the gift cull and the avatar rebuild may lower them).
12. **Puzzle flow:** the ui-shot `present`, `question`, `solved` and `cinematic` states work. An unfound gift's prompt beats a test interactable beside it; a found-but-unsolved gift's Reopen loses to it. `promptAudit()` runs.
13. **Touch and low tier:** at 390×844 and 844×390 with `?touch=1`, the stick walks, Run runs, and the prompt sits above the controls. `?quality=low`: census and one shot.

## Definition of done

- Every P0 item in FEATURES §7 for the framework works and is verified as above.
- tsc is clean for your files; `npm test` passes.
- ui-shot regressions are none, or explained.
- Idle census is unchanged or lower.
- `rail-conflicts.txt` is written.
- The API is frozen in `src/activity/index.ts`, with TSDoc.
- Your report lists every shared-file change and anything you could not finish (the lead decides on P1).

## Notes

- **Do not commit**; the lead commits each checkpoint. Messages are plain imperative, with no Co-Authored-By or AI attribution line.
- Never run `tsc -b`, `npm run build`, servers or git commands that change anything (`git rev-parse` in vite.config.ts only reads). Use absolute paths; never `cd`.
- 14 sector files were finished by the world builders. Your terrain change shifts heights near r 188–322. Don't fix their art: the survey tells their owners.
- After the step fix, walking and jumping on a 120 Hz screen will feel faster than the owner is used to. That is intended (owner question 3); don't retune the constants.
