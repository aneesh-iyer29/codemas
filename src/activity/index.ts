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

/** Renders into one of the activity HUD's hosts (a portal). */
export { HudSlot } from '../ui/activity/HudSlot'

/** Kill switches: `featureOn(key)` (dev: all on, `?feat=±key`; production: VITE_FEATURES). */
export { featureOn } from '../features/flags'
