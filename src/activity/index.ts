/**
 * The activity framework's public API (FEATURES.md §2). Features import from here only; everything else in
 * src/activity is internal and may change.
 *
 * An activity is a cheap {@link ActivityDef} registered at boot (from the feature's entry.ts) plus a lazy
 * {@link ActivityModule}. The driver runs it once per frame at the top of Player's tick: input, then `update`, then
 * `pose` or `motor`; CameraDirector asks its `camera` rig and calls `late`. Bodies only move at the top of a tick:
 * starts, exits and teleports are queued.
 *
 * Positions: body placement (`teleportPlayer`, `ctx.teleport`, `exitPose`, `findStandSpot`) uses the floor point
 * under the feet; `PoseOut.pos` and `player.pos` use the eye convention (feet + 1.6 m); `MotorFrame.feet` is the
 * capsule bottom, which floats 5 cm above the floor while standing.
 */

export type {
  ActivityId,
  FeatureKey,
  ExitReason,
  Interrupt,
  Policy,
  TouchLayout,
  AvatarPose,
  ActivityDef,
  ActivityModule,
  MotorFrame,
  ActivityCtx,
  ActivityInput,
  CameraOut,
  HudPatch,
  HudSlotName,
  TransitionSpec,
  PoseOut,
  ActPresence,
  Gesture,
  MovingBlocker,
  Interactable,
  PromptLabel,
} from './types'

/** Registers an activity def (cheap; at boot). Returns its unregister function. */
export { registerActivity, activityDef, prefetchActivity } from './registry'

/**
 * The activity store (zustand, separate from useGame) and the lifecycle: `startActivity(id, params)` resolves false
 * unless the world is ready and playing with no window, menu or cinematic and the feature is on; `endActivity(reason)`
 * ends the running one at the next tick; `activeId()` is cheap enough for per-frame code. A module method that throws
 * ends its activity with 'error' and one toast.
 */
export { useActivity, startActivity, endActivity, activeId, type ActivityState } from './store'

/** The shared input object, rebuilt at the top of every tick, and the script override for bots and tests. */
export { input, scriptInput, touchLayerOn } from './input'

/** Canvas gestures (taps, drags, long presses, pinch, wheel) and screen rays, for gingerbread and lookout aim. */
export { canvasGestures } from './gestures'

/** Points a CameraOut from an eye at a target, with an optional roll. */
export { aim } from './camera'

/**
 * Prompts: registration (band or sphere reach, priority, modes, when), resolution, POI spot reach, the audit and the
 * ring. These run every frame, so an interactable whose `when()` or `label()` throws is unregistered (logged once), and
 * a spot-reach test that throws is removed (its spots count as reachable).
 */
export { registerInteractable, resolvePrompt, registerSpotReach, spotReach, promptAudit, setPromptRing } from './prompts'

/**
 * Fades, queued teleports, fade-teleports, moving blockers, fall hooks and shader warm-up: `warmPrograms()` compiles
 * what the scene needs now (inside a fade's hold), `warmPrograms(group)` only that group's subtree (before you show
 * something you built). A moving-blocker fill that throws is dropped rather than stopping the frame.
 */
export { runTransition, teleportPlayer, fadeTeleport, registerMovingBlockers, registerFallHook, warmPrograms } from './transitions'

/** Stand spots from the physics world, and soft blockers (water, ice, the rail bed) they avoid; a blocker that throws is dropped. */
export { findStandSpot, registerSoftBlocker } from './standSpot'

/** Whether the player asked for reduced motion: every fade, shake and idle animation checks it. */
export { prefersReducedMotion } from './hooks'

/**
 * Presence (§2.9): how other players see you, and how you see them. While SHOW_OTHER_PLAYERS (lib/config.ts) is
 * false, no remotes arrive or get drawn, `injectRemote` does nothing, and activity events and effects reach nobody, so
 * build every feature to work solo. Views still pose your own avatar, so keep registering them (below).
 * - `registerPresenceView(k, view)` poses remotes running activity `k` from their packet's `act` (the train from
 *   `worldSec()`, a seat from `act.s`…): `view.pose(r, out, dt)` gets `out` filled by the default walk view and changes
 *   what it needs, allocation-free; `view.badge(r)` overrides the def's badge on the name tag. Returns the unregister.
 *   The same view poses your own avatar while a `'motor'` activity's camera sets `showSelf`, fed by your module's
 *   `presence()`; without one you walk or stand. `'pose'` activities use their `PoseOut` instead.
 * - `remoteAnchor(id)` is a group that follows a remote's avatar root (position and yaw), with children `hand-l`,
 *   `hand-r`, `feet` and `seat` that follow the posed avatar: hang props on it (sled, skis, rod). Null for no remote.
 * - `forEachRemote(cb)` walks every remote with this frame's pose (`r.bot` marks demo players).
 * - `injectRemote(state)` adds or updates a demo player (`bot:` or `ghost:` ids; only while SHOW_OTHER_PLAYERS is on,
 *   wherever the demo is on (`kernel.demo`), never with `?bots=0`); `removeRemote(id)` takes one away. Bots never count toward
 *   `remoteCount`.
 * Positions follow the `player.pos` convention (avatar root + 1.6 m); each pose's contact points are in Avatar.tsx.
 *
 * Remotes come and go at any time, so key per-remote state by id and drop it when the remote leaves. Anything every
 * player must see goes through the database (kv, progress, boards), never through presence or activity events. Poses
 * are dead-reckoned between packets, so start views from `out.pos`; when the send planner slows everyone down, a
 * walker's packets can be up to 4 s apart. A `remoteAnchor`'s `visible` is false while its remote isn't drawn (beyond
 * 160 m), and instanced props skip hidden anchors.
 */
export { registerPresenceView, remoteAnchor, forEachRemote, injectRemote, removeRemote, type RemotePose, type PresenceView } from './presence'
/** A remote as features see it: the latest validated packet and its smoothed position, yaw and velocity. */
export type { Remote } from '../lib/runtime'
/** A player's presence packet as decoded (`p` is the eye point, avatar root + 1.6 m). */
export type { PlayerState } from '../lib/types'

/**
 * Activity events between players, on the presence channel. `sendActivityEvent(name, payload)`: names up to 32
 * characters, JSON of 1 KB or less, at most once per second per name (`setEventRate(name, perSecond)` up to 4); a send
 * inside that window waits and the latest payload wins. `onActivityEvent(name, cb)` hears other players' events
 * (`from` is their id); payloads arrive size-checked, so validate the rest. Returns the unsubscribe. Events reach the
 * other players in the world, so nobody while SHOW_OTHER_PLAYERS is off.
 */
export { sendActivityEvent, onActivityEvent, setEventRate } from './presence'

/**
 * One-shot effects others see on you: `setPresenceFx(k)` sends `fx {k, t0}` at once and repeats it for 2 s (the castle
 * peak). `setPresenceWarm(seconds)` sends springs' "toasty" countdown (whole seconds, 0–255; 0 clears it).
 */
export { setPresenceFx, setPresenceWarm } from './presence'

/**
 * The quality tier (§2.10): `quality()` is 'low' on coarse pointers, with `?quality=low`, or after a frame-rate
 * decline (remembered on this device for the next load), else 'high'. `onQuality(cb)` hears a change mid-session.
 * `loadQuality()` is the tier the page loaded with: what costly setup that can't change mid-session follows (the
 * shadow map, multisampling, how much a feature builds up front). Features honour them for their own extras.
 */
export { quality, loadQuality, onQuality, type Quality } from '../lib/quality'

/**
 * The environment stack (§2.10). `pushEnv(owner, patch, blendSec = 0)` lays your patch over the world's look and
 * `popEnv(owner, blendSec = 0)` takes it off; the latest push wins per field, numbers and colours blend, `hideWorld`,
 * `stars` and `forestLod` switch at once. With nothing pushed every value is the world's own, exactly. Fields
 * ({@link EnvPatch}): `hideWorld` (the overworld group goes invisible before `pushEnv` returns, colliders stay, so
 * `pushEnv(…, { hideWorld: true }); await warmPrograms()` may run back to back inside your fade; the map still shows the
 * overworld), `night` 0..1, `fogColor` / `fogDensity` / `background` (base values that follow the blend exactly; the
 * camera still applies its mode factors),
 * `snow` (multiplies snowfall), `stars`, `lodScale` (multiplies `Detail` ranges, up to 4), `hemi` / `sun` / `envMap`
 * multipliers, `grade` (`saturation` 1 = today, 0 = grey, up to 1.5; `keepRed` 0..1; hue, warmth and contrast are P1)
 * and `forestLod` (`near`, `mid`, `shadowReach` in metres). Pop on every exit path.
 */
export { pushEnv, popEnv, type EnvPatch } from './env'

/**
 * Keeps snow out of an interior: `registerSnowShelter(id, { x, y, z, hx, hy, hz, yaw })` (centre, half extents along
 * the box's own axes, rotation about +Y like `object.rotation.y`) stops flakes being drawn inside that box. Registering
 * the same id again replaces its box; returns the unregister function. At most 16 at once (shader uniforms); with none
 * registered it costs one uniform check. The env `snow` factor still scales everything.
 */
export { registerSnowShelter, MAX_SNOW_SHELTERS, type SnowShelter } from './env'

/**
 * Collider tags (§2.10), keyed by Rapier collider handle: `tagCollider(handle, tag)` ('' removes it) and
 * `colliderTag(handle)`. The terrain's trimesh is 'ground'; features use 'rideable', 'water', 'ice' or their own.
 * `<StaticColliders tag>` (sectors/scatter.tsx) tags every collider it makes.
 */
export { tagCollider, colliderTag } from './colliders'

/**
 * The shared world clock (§2.11): `worldNow()` is epoch ms on the server's clock (`Date.now()` plus the measured skew,
 * the same on every client to within a round trip, never moved by `?asof`); `worldSec()` is seconds since
 * `WORLD_EPOCH_MS` (2026-12-01T00:00Z). Corrections over 250 ms jump and `onWorldClockJump(cb)` hears them (smaller
 * ones slew at 50 ms a second, so it never runs backwards). Dev: `?wt=<seconds>` offsets it; `?wt=<ISO date>` starts it
 * at that instant when the page loads and lets it run (a departure shot sees the train leave); add `&wtfreeze=1` to hold
 * it still for a still at an exact instant (`__codemas.time.set(v, freeze?)` does the same live).
 * Use it for anything every player should see in step: lifts, geysers, the lighthouse beam, meteors, trains.
 */
export { worldNow, worldSec, onWorldClockJump, WORLD_EPOCH_MS } from '../lib/worldTime'

/**
 * The puzzle day (§2.11): `useDay()` is the latest released day (0 before Day 1) and re-renders when it turns over at
 * noon New York time; `onDayChange(cb)` hears the change (checked every second). These follow `?asof` in the local demo.
 */
export { useDay, onDayChange } from '../lib/clock'

/** Renders into one of the activity HUD's hosts (a portal). */
export { HudSlot } from '../ui/activity/HudSlot'

/**
 * Kill switches: `featureOn(key)` (dev: all on, `?feat=±key`; production: VITE_FEATURES). A feature whose World or Hud
 * fails is switched off for the rest of the page, so check it where it matters each time (a prompt's `when()`), not
 * once at boot.
 */
export { featureOn } from '../features/flags'

/**
 * The backend kernel (§2.12), what each feature's `api.ts` builds on: choose `supabaseX(kernel)` or `localX(kernel)` by
 * `kernel.mode` (`'supabase' | 'local'`).
 * - `kernel.rpc<T>(fn, args)` calls a Postgres function in this build's edition (the real event's `live` schema or the
 *   beta's `public`; `server_time` and `profile_names` are shared) and rejects with `Error(code)`: an uppercase code
 *   the server raised (once registered with `registerErrorCodes`), `NOT_SIGNED_IN` for SQLSTATE 42501 (anon calling a
 *   function granted to `authenticated` only), `LOCAL_MODE` in local mode, else the server's message. That includes a
 *   unique violation (23505): catch `unique_violation` in your function and raise a registered code instead.
 * - `kernel.userId()` and `kernel.username()`: the signed-in player and their username, or null (also until the first
 *   sign-in check finishes, a moment after load). `kernel.onUser(cb)` hears every change of player: that check
 *   finishing, signing in or out, another account. Per-player state you hold (loaded progress, kv values) belongs to
 *   the old player then: load it again. Local mode keeps one player per tab (`?as=name` signs a tab in as that player
 *   and survives its reloads), with ids `local-<name>`.
 * - `kernel.kv`: device storage under `codemas:` ({@link LocalKV}); put `kernel.userId()` in per-player keys.
 * - `kernel.demo`: dev and demo builds (unless `?demo=0`), or `?demo=1` in any build. Fake players, names, seeds, board
 *   rows and the presence bots appear only while it is true; production's local mode invents nobody (`?demo=0` previews
 *   that; `?bots=0` hides only the bots).
 * - `kernel.db.from('t')`: your tables in this build's edition, for direct reads (null in local mode); write with `rpc`.
 *   `kernel.schema` is the edition's schema (`'live'` or `'public'`) and `kernel.topic('x')` its Realtime topic (`x` for
 *   the beta, `live:x` for the real event): a `postgres_changes` feed is a private channel on `topic(...)` filtered on
 *   `schema`. `kernel.sb` is the Supabase client (null in local mode) for channels and storage; its own tables are the
 *   beta's, so don't read a feature's tables through it.
 * - `kernel.serverTime()`: epoch ms on the server's clock; most code wants `worldNow()`.
 *
 * `registerErrorCodes(['BAD_CATCH'])` adds your migration's codes (matched as whole tokens of the message). The
 * framework's: NOT_SIGNED_IN, NO_PROFILE, NOT_RELEASED, NOT_FOUND, RATE_LIMITED, USERNAME_NOT_ALLOWED, NO_ANSWER_SET,
 * BAD_FEATURE, BAD_PROGRESS, TOO_MANY_IDS (USERNAME_TAKEN is saving a profile under a taken username).
 *
 * Database contract (0002, 0003): `current_day()` is never NULL, 0 before Day 1, so guard with
 * `if current_day() < 1 then raise exception 'NOT_RELEASED'`; `server_time()` is epoch ms (anon and authenticated).
 * Each edition has its own schema, so one migration adds a feature to both: its tables, functions and policies in
 * `public` (the beta), then the same again in `live` (the real event), each function `security definer set
 * search_path = public, pg_temp` in `public` and `= live, pg_temp` in `live`, its body the same line for line (name
 * tables bare, shared things as `public.profiles`, `public.codemas_score`, `public.json_bytes`, and for a name check
 * `public.normalize_handle` and `public.banned_terms`, as the username trigger uses them). A trigger on
 * `public.profiles` gets a second one running the live twin, a table added to `supabase_realtime` has its twin added
 * too, and a Realtime policy for topic `x` has one for `live:x`. supabase/tests/editions.sql checks every pair; run
 * it after `supabase db reset` (the error names what is missing).
 * Supabase gives anon and authenticated ALL on every new table, view and sequence in `public`, and nothing in `live`:
 * revoke what no policy uses in `public` and grant what the client uses in `live` (an admin view: `with
 * (security_invoker = true)` plus `revoke all on public.<view> from anon, authenticated`; an identity sequence: `revoke
 * all on sequence public.<t>_id_seq from anon, authenticated`). Realtime is private-only: a channel other than the
 * editions' `world` and `live:world` (a `postgres_changes` feed) needs its own SELECT policy on `realtime.messages` for
 * its topic in your migration, one per edition (`realtime.topic() = 'x'` and `= 'live:x'`).
 */
export { kernel, registerErrorCodes, type Kernel } from '../lib/backend'

/**
 * Device storage (§2.12): `read(key, dflt)` never throws; `write(key, v)` (undefined removes) tells this tab's
 * subscribers at once; `update(key, dflt, f)` is one read-change-write, one at a time per key in this tab and under the
 * Web Lock `codemas:<key>` across tabs; `subscribe(key, cb)` hears writes from this tab and others.
 */
export type { LocalKV } from '../lib/kv'

/**
 * Per-player progress (§2.12), one JSON value per feature: `saveProgress(feature, v)` is debounced (sent at most 2 s
 * after the first change since the last send, at once when the page is hidden, and before a sign-out, after your
 * activity's exit), at most `PROGRESS_MAX_BYTES` (2048) of JSON, never null. The browser may cancel a send still under
 * way when the tab closes, so the last second or two before a close can be lost. It rejects with BAD_FEATURE,
 * BAD_PROGRESS, NOT_SIGNED_IN, NO_PROFILE or RATE_LIMITED (you need not catch it).
 * `loadProgress(feature, dflt)` is the saved value or `dflt` (also when signed out); an unsent value comes back as is.
 * Both wait for the first sign-in check, so a load at mount never mistakes "still signing in" for "nothing saved";
 * load again when `kernel.onUser` says the player changed. `loadProgress` rejects with BAD_FEATURE and on a server or
 * network error: catch it, and never save a default over progress you couldn't read.
 * Supabase: `save_activity` and `load_activity`; local: `kernel.kv` under `progress:<userId>:<feature>`.
 */
export { loadProgress, saveProgress, PROGRESS_MAX_BYTES } from '../lib/progress'

/**
 * Your feature's registry entry (§2.14), exported as `entry` from `src/features/<key>/entry.ts`: `activities`
 * (registered at boot), `boot()` (tiny main-bundle setup, run once while the feature is on), `World` and `Hud`
 * (`React.lazy`; the World mounts in `<group name="feature-<key>">` inside Physics, hidden until its shaders compile;
 * the Hud outside the activity shell, hidden under the loader, the map and a cinematic and inert under a window; hide
 * it yourself during an activity or the menu if it should go), `near` (anchors: both mount once the player is within
 * an anchor's `r`, counted from when the world is ready, and their chunks prefetch from `r + 150` m; omit to mount at
 * boot) and `always` (mount the World and Hud even while the feature is switched off, for permanent world such as
 * rail's track; activities and `boot()` still follow the switch). An error in either ends your activity (or drops a
 * start still loading), switches the feature off for the rest of the page, unmounts it and shows one toast; a chunk a
 * deploy replaced shows "A new version is ready". In a World, use `useFeatureFrame`, never `useFrame`. Dev:
 * `?feat=-key`, `?featfail=key` (or `key:chunk`), `?focus=` (mounts entries with an anchor in a focused part, entries
 * without anchors, and `?feat=+key`), and `__codemas.featuresReady()`.
 */
export type { FeatureEntry, NearAnchor } from '../features/types'

/**
 * Near the player (§2.14), checked 4 times a second from a timer, never per frame, from when the world is ready (so
 * nothing loads under the loading screen); in shot mode at once.
 * - `<NearLatch name anchors r>…</NearLatch>`: the safe form, for heavy and `lazy()` parts. Nothing renders until the
 *   player is within `r` m of an anchor; then the children mount in their own error boundary and Suspense, in a group
 *   that stays hidden until its shaders compile. Use it for lazy parts: a lazy part without a Suspense of its own
 *   suspends the nearest one up the tree, the loader's, which hides the whole scene and stops every frame hook until
 *   the chunk arrives (and a failed chunk takes the sector down).
 * - `useNearLatch(anchors, r)` returns `{ near, ref }`: `near` turns true for good within `r` m of any anchor (plus
 *   the anchor's own `r`). Mount your heavy group then with `ref={latch.ref}`: it mounts hidden, its shaders compile with
 *   the scene's lights and fog, and it shows once they are ready. Don't set `visible` on it. A lazy part needs its own
 *   `<Suspense fallback={null}>` and `Safe` right around that group, for the reason above; `<NearLatch>` does this.
 * - `prefetchNear(anchors, r, load)` calls `load()` once within `r` m (`() => import('./Pocket')`,
 *   `() => prefetchActivity('build')`); returns the cancel.
 * - `holdFeaturesReady(name)` holds `featuresReady()` (and so every shot, census and `--js` page script) until you call
 *   the returned release, for a World that builds after its first frame (rail's idle-time slices). Release once on
 *   every path (`release(true)` reports a failure). Warm what you build with `warmPrograms(group)` before showing it.
 * - `useFeatureFrame(cb, priority = 0)` is `useFrame` for feature code: a callback that throws stops (rather than
 *   cutting every frame short and freezing the game) and its error reaches the nearest boundary, so your feature
 *   unmounts with its one toast. Use it instead of `useFrame` everywhere under `src/features/`.
 */
export { useNearLatch, prefetchNear, NearLatch, holdFeaturesReady, useFeatureFrame, type NearPoint } from './hooks'

/**
 * Sound effects (§2.15): `registerSfx(name, (ac, out, o) => …)` registers a synthesized sound (build your nodes, connect
 * them to `out`, schedule from `ac.currentTime`); `sfx(name, o?)` plays it. Both are safe to call anywhere: `sfx` does
 * nothing while sound is off (it is off for launch) or muted.
 */
export { registerSfx, sfx, type SfxPlayer, type SfxOptions } from '../lib/sfx'

/**
 * Per-device settings (§2.15), localStorage `codemas:set:<key>` as JSON: `getSetting(key, dflt)`, `setSetting(key, v)`
 * (every tab; undefined clears), `useSetting(key, dflt)` as React state, and `onSetting(key, cb)` outside React.
 */
export { getSetting, setSetting, useSetting, onSetting } from '../lib/settings'

/**
 * Motion maths for your own integrator (§2.15): `new Substepper(hz, maxSteps?)` with `step(dt, f)` (fixed steps of
 * 1/hz s, the leftover fraction returned for interpolation); `damp(cur, target, lambda, dt)` (exponential, frame-rate
 * independent); `springDamp(state, target, omega, dt)` (critically damped, `state = { x, v }` updated in place);
 * `steerRamp(cur, input, up, down, dt)` (build at `up`/s, ease off at `down`/s); `wrapAngle(a)` to [−π, π);
 * `deadReckon(out, p, v, age, max)` (straight on for `max` s, then easing to a stop).
 */
export { Substepper, damp, springDamp, steerRamp, wrapAngle, deadReckon } from './motion'

/**
 * Text drawn into one canvas texture (§2.15), for labels in one instanced draw instead of a drei `Text` each:
 * `new TextAtlas({ width, height, cellW, cellH, mipmaps? })`, `set(i, lines, bg?)` (same content again costs nothing),
 * `clear(i)`, `uv(i)` / `uvInto(i, out, offset)` as [u0, v0, u1, v1], `texture`, `dispose()`. Fonts: 'display', 'body',
 * 'strong', 'mono' (`loadAtlasFonts()`; cells redraw when they arrive, Georgia and system-ui until then).
 */
export { TextAtlas, loadAtlasFonts, atlasFontsReady, type AtlasFont, type AtlasLine, type AtlasBg } from '../lib/textAtlas'

/**
 * Line glyphs (§2.15), lucide style on a 24 grid: `<Glyph size?>…svg shapes…</Glyph>` draws your own; the shared set
 * takes `{ size?, className?, strokeWidth? }` and the text colour.
 */
export {
  Glyph,
  type IconProps,
  PauseGlyph,
  PlayGlyph,
  CameraGlyph,
  EyeGlyph,
  SkipGlyph,
  TrainGlyph,
  TicketGlyph,
  FishGlyph,
  SledGlyph,
  SkiGlyph,
  LiftGlyph,
  TelescopeGlyph,
  SpyglassGlyph,
  BookGlyph,
  FeatherGlyph,
  UndoGlyph,
  RedoGlyph,
  RotateGlyph,
  EraserGlyph,
  HeartGlyph,
  HeartFilledGlyph,
  FlagGlyph,
  DiceGlyph,
  SearchGlyph,
  MapPinGlyph,
  SparklesGlyph,
  CandyGlyph,
  HouseGlyph,
  ArrowUpGlyph,
  ArrowDownGlyph,
  HandGlyph,
  CloseGlyph,
  CheckGlyph,
  PinGlyph,
} from '../ui/icons'
