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
export { input, scriptInput } from './input'

/** Canvas gestures (taps, drags, long presses, pinch, wheel) and screen rays, for gingerbread and lookout aim. */
export { canvasGestures } from './gestures'

/** Points a CameraOut from an eye at a target, with an optional roll. */
export { aim } from './camera'

/** Prompts: registration (band or sphere reach, priority, modes, when), resolution, POI spot reach, the audit and the ring. */
export { registerInteractable, resolvePrompt, registerSpotReach, spotReach, promptAudit, setPromptRing } from './prompts'

/** Fades, queued teleports, fade-teleports, moving blockers, fall hooks and shader warm-up. */
export { runTransition, teleportPlayer, fadeTeleport, registerMovingBlockers, registerFallHook, warmPrograms } from './transitions'

/** Stand spots from the physics world, and soft blockers (water, ice, the rail bed) they avoid. */
export { findStandSpot, registerSoftBlocker } from './standSpot'

/** Whether the player asked for reduced motion: every fade, shake and idle animation checks it. */
export { prefersReducedMotion } from './hooks'

/**
 * Presence (§2.9): how other players see you, and how you see them.
 * - `registerPresenceView(k, view)` poses remotes running activity `k` from their packet's `act` (the train from
 *   `worldSec()`, a seat from `act.s`…): `view.pose(r, out, dt)` gets `out` filled by the default walk view and changes
 *   what it needs, allocation-free; `view.badge(r)` overrides the def's badge on the name tag. Returns the unregister.
 * - `remoteAnchor(id)` is a group that follows a remote's avatar root (position and yaw), with children `hand-l`,
 *   `hand-r`, `feet` and `seat` that follow the posed avatar: hang props on it (sled, skis, rod). Null for no remote.
 * - `forEachRemote(cb)` walks every remote with this frame's pose (`r.bot` marks demo players).
 * - `injectRemote(state)` adds or updates a demo player (`bot:` or `ghost:` ids; only in dev builds or with `?demo=1`,
 *   never with `?bots=0`); `removeRemote(id)` takes one away. Bots never count toward `remoteCount`.
 * Positions follow the `player.pos` convention (avatar root + 1.6 m); each pose's contact points are in Avatar.tsx.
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
 * (`from` is their id); payloads arrive size-checked, so validate the rest. Returns the unsubscribe.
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

/** Renders into one of the activity HUD's hosts (a portal). */
export { HudSlot } from '../ui/activity/HudSlot'

/** Kill switches: `featureOn(key)` (dev: all on, `?feat=±key`; production: VITE_FEATURES). */
export { featureOn } from '../features/flags'
