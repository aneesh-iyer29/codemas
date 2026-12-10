/**
 * The activity framework's types (FEATURES.md §2.2–§2.9). Types only: no runtime code, so any module may import it.
 */
import type { ComponentType } from 'react'
import type * as THREE from 'three'
import type { Interactable } from '../lib/runtime'

export type { Interactable, PromptLabel } from '../lib/runtime'

/** Every activity. `'test'` is the framework's own dev-only activity (registered in dev builds only). */
export type ActivityId = 'fish' | 'sled' | 'ski' | 'lift' | 'train' | 'float' | 'geyser' | 'soak' | 'lookout' | 'telescope' | 'build' | 'gallery' | 'test'
export type FeatureKey = 'lake' | 'sled' | 'ski' | 'springs' | 'gingerbread' | 'rail' | 'train' | 'skyview' | 'tesseract' | 'castle'
export type ExitReason =
  | 'button'
  | 'escape'
  | 'done'
  | 'replaced'
  | 'modal'
  | 'map'
  | 'menu'
  | 'unlock'
  | 'hidden'
  | 'cinematic'
  | 'phase'
  | 'signout'
  | 'teleport'
  | 'error'
  | 'idle'
  | 'dev'
export type Interrupt = 'menu' | 'map' | 'modal' | 'hidden' | 'unlock'
export type Policy = 'exit' | 'pause' | 'continue'
export type TouchLayout = 'none' | 'walk' | 'look' | 'stick' | 'halves' | 'gestures'
export type AvatarPose = 'stand' | 'walk' | 'sit' | 'ski' | 'sled' | 'float' | 'soak' | 'feet' | 'ride' | 'glide' | 'fold' | 'lean' | 'recline'

/** Static, cheap, registered at boot from the feature's entry.ts (main bundle). */
export interface ActivityDef<P = unknown> {
  id: ActivityId
  /** Whose kill switch gates it. `'framework'` is only for the dev `'test'` activity. */
  feature: FeatureKey | 'framework'
  /** Capsule title, sentence case: 'Fishing', 'On the chairlift'. */
  title: string
  /** × aria-label and tooltip: 'Stop fishing' → tooltip 'Stop fishing (Esc)'. */
  exitLabel: string
  /** Second line on remote name tags: 'Fishing'. */
  badge?: string
  glyph?: ComponentType<{ size?: number }>
  movement: 'pose' | 'motor'
  /** free: release pointer lock on enter; lock: request it (desktop only); keep: leave it as it is. */
  pointer: 'free' | 'lock' | 'keep'
  /** move: up to 5 Hz while moving; event: on change plus the 2 s heartbeat (§2.9). */
  presence: 'move' | 'event'
  /** Default 'exit' for every interrupt. */
  policy?: Partial<Record<Interrupt, Policy>>
  touch: TouchLayout
  touchButtons?: { id: string; label: string; glyph?: ComponentType<{ size?: number }>; hold?: boolean }[]
  /** Default false. */
  crosshair?: boolean
  /** Default: no world prompts while active. */
  allowPrompts?: (it: Interactable) => boolean
  /** Default false: walking into a POI doesn't discover it while active. */
  allowDiscovery?: boolean
  /** Unfound gifts are not drawn while active (lookout, telescope). */
  hidesGifts?: boolean
  /** Extra KeyboardEvent.code values the activity consumes, e.g. ['Tab'] (§2.4). */
  keys?: string[]
  /** KeyboardEvent.code values swallowed while active, e.g. ['KeyM', 'KeyL']. */
  blockKeys?: string[]
  load: () => Promise<{ default: ActivityModule<P> }>
}

/** The lazy part. Every method is optional except enter, update and exit. */
export interface ActivityModule<P = unknown> {
  enter(ctx: ActivityCtx<P>): void | Promise<void>
  /** dt ≤ 1/15 s; not called while paused. */
  update(ctx: ActivityCtx<P>, dt: number, input: Readonly<ActivityInput>): void
  /** movement 'pose': the body pose (eye-height convention, §2.9). */
  pose?(out: PoseOut): void
  /** movement 'motor': see MotorFrame. */
  motor?(m: MotorFrame): void
  /** false → the normal first-person camera. dt ≤ 1/15 s, like update's. */
  camera?(out: CameraOut, dt: number): boolean
  /** After the camera's matrices are final: project DOM labels here. */
  late?(camera: THREE.PerspectiveCamera): void
  /** Filled at send time (§2.9). */
  presence?(out: ActPresence): void
  /**
   * Asked on every Esc. Return false to consume that one (close a sheet or a popover, pause); the next Esc asks again.
   * Only Esc can be vetoed: the × never is.
   */
  requestExit?(reason: 'escape'): boolean
  /**
   * true: a framework pause began (an interrupt under a 'pause' policy): update stops, pose and camera hold.
   * false: you run again and no paused sheet is left, neither the framework's nor yours. It also comes when the player
   * dismisses a sheet you raised yourself (`setHud({ paused })`) with its Resume button. A framework pause never lifts
   * on its own while your sheet is up: it then waits for Resume.
   */
  pause?(paused: boolean): void
  /**
   * Idempotent, never throws, never loses drafts. To leave behind a fade (600 ms or less for the ×), start it here
   * (`ctx.transition` or `fadeTeleport`): the body and the camera hold until the veil covers the screen, and the exit
   * placement lands behind it. A teleport that lands first (the fade's midpoint's, say) takes its place.
   */
  exit(reason: ExitReason): void
  /** Validated by findStandSpot. */
  exitPose?(): { pos: THREE.Vector3; yaw: number; pitch?: number } | null
  /** DOM, rendered inside the HUD shell (§2.6). */
  Hud?: ComponentType<{ ctx: ActivityCtx<P> }>
  /** In-canvas extras while active, inside Physics. */
  World?: ComponentType<{ ctx: ActivityCtx<P> }>
}

/**
 * springs.md §9's MotorFrame, adapted to one physics step per frame (the collider's pose only updates inside the
 * step, so the controller can't be sub-stepped within a frame).
 */
export interface MotorFrame {
  /** This frame's dt, ≤ 1/15 s. Sub-step your own integrator; the controller runs once per frame. */
  dt: number
  /** worldNow(): wall-clock ms shared by every client to within a round trip (§2.11; never follows ?asof). */
  now: number
  input: Readonly<ActivityInput>
  /** Capsule bottom after the last step (read only). */
  feet: THREE.Vector3
  /** Persistent velocity in m/s, owned by the activity; the driver adds no gravity in motor mode. */
  vel: THREE.Vector3
  /** After the last slide. */
  grounded: boolean
  hitCeiling: boolean
  /** One collide-and-slide per frame, by disp (default vel·dt); no ground snap while rising. */
  slide(disp?: THREE.Vector3): void
  /** Stay put this frame. */
  hold(): void
  /** Set the feet without collision; applied at the top of the next tick. */
  place(x: number, y: number, z: number): void
  /** Set to override the eye (camera, presence and prompts use it); null = capsule eye. */
  eye: THREE.Vector3 | null
}

export interface ActivityCtx<P = unknown> {
  readonly id: ActivityId
  readonly params: P
  /** performance.now() at enter. */
  readonly since: number
  /** A framework pause is on (update isn't called). A sheet you raised yourself doesn't count. */
  readonly paused: boolean
  /** On state changes only, never per frame. */
  setHud(patch: HudPatch): void
  /** Hint and touch action-button ring, 0..1: a CSS variable written through a ref, no store update. */
  setRing(v: number | null): void
  /** Default 'done'. */
  end(reason?: ExitReason): void
  transition(spec: TransitionSpec): Promise<void>
  /**
   * Queued to the top of the next tick (§2.8); snaps the camera, bumps presence tp. Takes the FEET position.
   * Ignored once this run's exit is queued, and a move still queued when the run exits is dropped: the exit places
   * the player (exitPose, a held fade). A move exit() itself asks for still wins.
   */
  teleport(pos: THREE.Vector3, yaw: number, pitch?: number): void
}

/** One shared object, rebuilt each frame, never reallocated. */
export interface ActivityInput {
  /** −1..1: A/D, W/S, arrows, touch stick (x right, y forward). */
  moveX: number
  moveY: number
  /** Radians this frame: locked mouse ×0.0022, touch or free-mouse drag on the canvas ×0.005, arrows with no move use. */
  lookDX: number
  lookDY: number
  /** Log-zoom delta: wheel, pinch, +/−. */
  zoom: number
  /** Space, the touch action button, left button while the pointer is locked. */
  primary: boolean
  primaryPressed: boolean
  /** E, the touch secondary button. */
  secondary: boolean
  secondaryPressed: boolean
  /** Shift. */
  boost: boolean
  /** S/Down. */
  brake: boolean
  /** C (read only by activities that want a crouch). */
  crouch: boolean
  /** V. */
  cyclePressed: boolean
  /** Enter. */
  confirmPressed: boolean
  /** def.touchButtons and mapped keys, held state. */
  buttons: Record<string, boolean>
  /** Edge-triggered since the last frame. */
  pressed: Record<string, boolean>
  /** A canvas tap or click this frame (free pointer), in CSS pixels from the canvas's top-left. */
  tap: { x: number; y: number } | null
  /** The last input came from touch. */
  touch: boolean
  pointerLocked: boolean
}

export interface CameraOut {
  /** Pre-filled with the current camera. */
  pos: THREE.Vector3
  quat: THREE.Quaternion
  fov: number
  /** Default 0.1. */
  near: number
  /** Default 1: one factor in the fog product (§2.10). */
  fogScale: number
  /** Seconds to blend in when the rig first takes over (default 1.1, the existing cubic); 0 = snap. */
  blend: number
  /** Draw the local player's avatar at the pose (third-person rigs). */
  showSelf: boolean
}

export interface HudPatch {
  detail?: string | null
  chips?: { id: string; text: string; tone?: 'plain' | 'gold' | 'green' | 'warn' }[]
  progress?: number | null
  /** ring: show it; its value comes from ctx.setRing. */
  hint?: { text: string; key?: string; ring?: boolean; status?: boolean } | null
  /** Show the touch action button's ring. */
  ring?: boolean
  /** Capsule → card. */
  expanded?: boolean
  /**
   * Raise your own paused sheet (the sled's first Esc), or retitle the framework's. Your own sheet doesn't pause the
   * framework: you keep updating, so freeze yourself; Enter reaches you as `input.confirmPressed` (clear the sheet with
   * `paused: null`), Esc asks `requestExit`, [Leave] ends with 'button', and [Resume] clears it and calls `pause(false)`.
   * On the framework's own sheet (a hidden tab, a lost lock) Enter is Resume.
   */
  paused?: { title: string; body?: string } | null
}

export interface TransitionSpec {
  /** Milliseconds to fade to the colour. */
  out: number
  /** Milliseconds held at full colour (mid runs at its start; the hold lasts at least this long and until mid resolves). */
  hold: number
  /** Milliseconds to fade back. */
  in: number
  color?: string
  caption?: string
  mid?: () => void | Promise<void>
}

/** Positions use the existing `player.pos` convention: avatar root + 1.6 m. */
export interface PoseOut {
  pos: THREE.Vector3
  yaw: number
  pitch: number
  pose: AvatarPose
  lean: number
  crouch: number
  vel: THREE.Vector3
  prop: string | null
}

/** The `act` field of a presence packet (§2.9). */
export interface ActPresence {
  k: ActivityId
  ph?: number
  s?: number
  o?: string
  n?: number[]
  /** When the phase began, `worldNow()` ms (the shared clock, so every client agrees). */
  t0?: number
}

export type HudSlotName = 'card' | 'card-expanded' | 'rail' | 'dock' | 'panel-right' | 'panel-center' | 'layer'

/** A canvas gesture (§2.4). x/y are CSS pixels from the canvas's top-left. */
export type Gesture = {
  type: 'tap' | 'dragstart' | 'drag' | 'dragend' | 'longpress' | 'pinch' | 'wheel' | 'twodrag'
  x: number
  y: number
  dx: number
  dy: number
  scale: number
  pointerType: 'mouse' | 'touch' | 'pen'
  button: number
  alt: boolean
  shift: boolean
}

export type MovingBlocker = { x: number; z: number; hx: number; hz: number; yaw: number }
