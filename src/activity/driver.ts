/**
 * The activity driver (FEATURES.md §2.2). One tick per frame, at the top of Player's useFrame (priority −3): build
 * the input, apply the queued exit, enter and teleport, then run the activity (update, then pose or motor). With no
 * activity, Player walks as before. CameraDirector (−1) calls activityCamera and activityLate.
 *
 * The per-frame paths allocate nothing: module calls are wrapped in plain try/catch (no closures), and the dev tick
 * hooks are iterated from an array.
 */
import * as THREE from 'three'
import { clockPos, POIS, SPAWN } from '../lib/config'
import { player } from '../lib/runtime'
import { groundHeight } from '../world/shape'
import { prefillCamera, requestCameraSnap } from './camera'
import { buildInput, input, pointerIsLocked, scriptState, touchLayerOn } from './input'
import { setRing } from './prompts'
import { bindPhysics, CENTER_UP, EYE, findStandSpot, physics, type PhysicsHandle } from './standSpot'
import {
  applyStandingInterrupts,
  endActivity,
  failActivity,
  inputSilenced,
  lifecycle,
  patchHud,
  resetPauses,
  resumeActivity,
  useActivity,
  type QueuedEnter,
  type Running,
} from './store'
import { dropTeleportOf, queueTeleport, runTransition, takeTeleport, teleportLanded, teleportQueued, veilClosing, veilOpaque, type QueuedTeleport } from './transitions'
import type { ActPresence, ActivityCtx, ActivityDef, ActivityInput, CameraOut, ExitReason, MotorFrame, PoseOut } from './types'
import { worldNow } from '../lib/worldTime'

/** What the tick left for Player to do this frame. */
export const TICK_WALK = 0
export const TICK_SKIP = 1
export const TICK_ACTIVITY = 2

/** The longest frame an activity's update, motor and camera rig see (Player clamps its own walk the same way). */
const MAX_DT = 1 / 15

/** The walker's vertical speed, shared so teleports and exits can zero it. */
export const walker = { vy: 0 }
/** The controller's skin: a standing capsule floats this far above the floor. */
const SKIN = 0.05

/** For the calls that aren't per frame (exit, exitPose, requestExit, presence): it makes a closure each call. */
const safe = <T>(f: () => T, what: string): T | undefined => {
  try {
    return f()
  } catch (e) {
    console.error(`[codemas] activity ${what} threw`, e)
    return undefined
  }
}

// ---- binding --------------------------------------------------------------------------------------------------
/** @internal Player.tsx: the body, collider and controller the driver moves. */
export function bindPlayer(h: PhysicsHandle) {
  bindPhysics(h)
  lifecycle.setBound(true)
  // a fresh body: nothing of the last one's jump carries over (the walker's vy is module state)
  walker.vy = 0
}
export function playerBound(): boolean {
  return physics() !== null
}
/** @internal Player.tsx on unmount: a running activity ends at once (there is no body to move any more). */
export function unbindPlayer() {
  bindPhysics(null)
  lifecycle.setBound(false)
  lifecycle.takeEnter()
  const r = lifecycle.running()
  if (r) {
    const reason = lifecycle.takeExit() ?? 'phase'
    safe(() => r.mod.exit(reason), 'exit')
    lifecycle.setRunning(null)
    useActivity.setState({ current: null, hud: {} })
    setRing(null)
  }
  takeTeleport()
  parkedValid = false
  placeQueued = false
  held.on = false
  rigOn = false
}

// ---- dev hooks --------------------------------------------------------------------------------------------------
const tickHookSet = new Set<(dt: number) => void>()
/** The hooks as an array, rebuilt when they change, so the per-frame loop needs no iterator. */
let tickHooks: ((dt: number) => void)[] = []
/** Dev: called at the very top of every tick (before the input is built), with that frame's dt. */
export function onTick(cb: (dt: number) => void): () => void {
  tickHookSet.add(cb)
  tickHooks = [...tickHookSet]
  return () => {
    if (tickHookSet.delete(cb)) tickHooks = [...tickHookSet]
  }
}

// ---- per-activity state -------------------------------------------------------------------------------------------
/** Where pose mode parked the capsule (its feet), the exit's fallback. */
const parked = new THREE.Vector3()
let parkedValid = false
const pose: PoseOut = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, pose: 'stand', lean: 0, crouch: 0, vel: new THREE.Vector3(), prop: null }
let rigOn = false

/**
 * An exit placement waiting for a fade to cover the screen. When a fade is on its way out as an exit applies (exit()
 * started one: `ctx.transition`, or `fadeTeleport` for the springs × in the air), the body and the rig's last view
 * hold until the veil is opaque, and the placement lands behind it. A teleport the fade's midpoint queues wins, so
 * the player is only ever moved once, out of sight; so does any other teleport that lands during the hold (the latest
 * move wins).
 */
const held = { on: false, feet: new THREE.Vector3(), yaw: 0, pitch: null as number | null, until: 0 }
/** The longest a held exit waits for its fade before it lands anyway. */
const HOLD_MS = 1000

function landHeld() {
  held.on = false
  rigOn = false
  if (!teleportQueued()) queueTeleport(held.feet, held.yaw, held.pitch, true)
}

const motorDisp = new THREE.Vector3()
/** 0: nothing asked this frame, 1: slide, 2: hold. */
let motorAsk = 0
const placeAt = new THREE.Vector3()
let placeQueued = false
const motor: MotorFrame = {
  dt: 0,
  now: 0,
  input,
  feet: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  grounded: false,
  hitCeiling: false,
  slide(disp?: THREE.Vector3) {
    motorAsk = 1
    if (disp) motorDisp.copy(disp)
    else motorDisp.copy(motor.vel).multiplyScalar(motor.dt)
  },
  hold() {
    motorAsk = 2
  },
  place(x: number, y: number, z: number) {
    placeAt.set(x, y, z)
    placeQueued = true
  },
  eye: null,
}

function makeCtx(def: ActivityDef, params: unknown, since: number, token: number): ActivityCtx {
  const mine = () => lifecycle.running()?.token === token
  return {
    id: def.id,
    params,
    since,
    get paused() {
      return mine() && !!useActivity.getState().current?.paused
    },
    setHud: (patch) => patchHud(token, patch),
    setRing: (v) => {
      if (mine()) setRing(v)
    },
    end: (reason: ExitReason = 'done') => {
      if (mine()) endActivity(reason)
    },
    transition: (spec) => runTransition(spec),
    // refused once this run's exit is queued: the exit places the player (exitPose, a held fade), never a late move
    teleport: (pos, yaw, pitch) => {
      if (mine() && !lifecycle.exitQueued()) queueTeleport(pos, yaw, pitch ?? null, true, true, token)
    },
  }
}

// ---- the pointer --------------------------------------------------------------------------------------------------
const canvasEl = () => document.querySelector<HTMLCanvasElement>('#world canvas')
/** Whether the running activity wants the pointer locked and doesn't have it (its next canvas click asks). */
export function wantsLock(): boolean {
  const r = lifecycle.running()
  // (a script's pointerLocked stands in for the lock a headless browser refuses: its clicks count as locked presses)
  if (!r || pointerIsLocked() || scriptState()?.pointerLocked || touchLayerOn()) return false
  return r.def.pointer === 'lock' || (r.def.pointer === 'keep' && r.hadLock)
}
/** Asks for the pointer lock; a refusal (the browser's cool-down after an Esc) leaves the pointer free. */
export function requestLock() {
  const c = canvasEl()
  if (!c) return
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  try {
    const p = c.requestPointerLock() as unknown as Promise<void> | undefined
    p?.catch?.(() => {})
  } catch {
    /* refused: keep playing with the pointer free */
  }
}
/** The paused sheet's Resume (and Enter on the framework's sheet): lifts every pause, and takes the lock back if wanted. */
export function resumeFromSheet() {
  resumeActivity()
  if (wantsLock()) requestLock()
}

// ---- Esc ------------------------------------------------------------------------------------------------------------
/**
 * App.tsx's Esc chain, after the menu, a window and the map. The activity is asked on every Esc (`requestExit`) and
 * may consume that one by returning false (close a sheet or a popover, pause); otherwise the Esc ends it with
 * 'escape'. The × is the exit nothing vetoes. Returns false when no activity is running.
 */
export function escapeActivity(): boolean {
  const r = lifecycle.running()
  if (!r) return false
  if (lifecycle.exitQueued()) return true
  if (r.mod.requestExit && safe(() => r.mod.requestExit!('escape'), 'requestExit') === false) return true
  endActivity('escape')
  return true
}

// ---- the tick -------------------------------------------------------------------------------------------------------
function applyEnter(en: QueuedEnter) {
  // an exit still waiting for its fade lands first, so the new activity starts from where the last one left the player
  if (held.on) landHeld()
  const { def, mod, params, token } = en
  const since = performance.now()
  const ctx = makeCtx(def, params, since, token)
  const run: Running = { def, mod, ctx, params, since, token, hadLock: pointerIsLocked() }
  resetPauses()
  lifecycle.setRunning(run)
  useActivity.setState({ current: { id: def.id, params, since, phase: 'active', paused: false }, hud: {} })
  const h = physics()
  if (h) {
    const t = h.body.translation()
    parked.set(t.x, t.y - CENTER_UP - SKIN, t.z)
    parkedValid = true
    if (def.movement === 'pose') h.collider.setEnabled(false)
  }
  pose.pos.copy(player.pos)
  pose.yaw = player.yaw
  pose.pitch = player.pitch
  pose.pose = 'stand'
  pose.lean = 0
  pose.crouch = 0
  pose.vel.set(0, 0, 0)
  pose.prop = null
  motor.vel.set(0, 0, 0)
  motor.eye = null
  rigOn = false
  setRing(null)
  if (def.pointer === 'free') {
    if (document.pointerLockElement) document.exitPointerLock()
  } else if (def.pointer === 'lock' && !touchLayerOn() && !pointerIsLocked()) requestLock()
  try {
    const p = mod.enter(ctx)
    if (p && typeof (p as Promise<void>).then === 'function') {
      ;(p as Promise<void>).catch((e) => {
        console.error(`[codemas] activity ${def.id} enter failed`, e)
        if (lifecycle.running()?.token === token) endActivity('error')
      })
    }
  } catch (e) {
    console.error(`[codemas] activity ${def.id} enter threw`, e)
    endActivity('error')
  }
  // interrupts that are already on (a menu or a hidden tab that came while the module loaded) meet its policy now
  applyStandingInterrupts()
}

const want = new THREE.Vector3()
function nearestPlaza(p: THREE.Vector3): THREE.Vector3 | null {
  let best = POIS[0]
  let bestD = Infinity
  for (const poi of POIS) {
    const [x, z] = clockPos(poi.hour)
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < bestD) {
      bestD = d
      best = poi
    }
  }
  const [x, z] = clockPos(best.hour)
  return findStandSpot(new THREE.Vector3(x, groundHeight(x, z), z))
}

function applyExit(r: Running, reason: ExitReason) {
  // a move this run queued that hasn't landed (a fade's midpoint in the same frame gap as the exit) goes: the exit's
  // own placement wins over it. Moves exit() queues now, and the framework's own (teleportPlayer), still win.
  dropTeleportOf(r.token)
  safe(() => r.mod.exit(reason), 'exit')
  const ep = safe(() => r.mod.exitPose?.() ?? null, 'exitPose') ?? null
  lifecycle.setRunning(null)
  // a fade that already covers the screen: place now and snap. One still on its way (exit() just started it): hold
  // the body and the rig's last view, and place the player behind the veil once it's opaque (see `held`)
  const fade = veilOpaque()
  const closing = !fade && veilClosing()
  if (!teleportQueued()) {
    const h = physics()
    const yaw = ep?.yaw ?? player.yaw
    const pitch = ep?.pitch ?? null
    const cands: THREE.Vector3[] = []
    if (ep) cands.push(ep.pos)
    else if (r.def.movement === 'pose' && parkedValid) cands.push(parked.clone())
    else if (h) {
      const t = h.body.translation()
      cands.push(new THREE.Vector3(t.x, t.y - CENTER_UP - SKIN, t.z))
    } else cands.push(want.copy(player.pos).setY(player.pos.y - EYE).clone())
    // a motor activity let go in mid-air: the ground under it (findStandSpot searches around the first candidate
    // that has a floor within reach)
    const c0 = cands[0]
    cands.push(new THREE.Vector3(c0.x, groundHeight(c0.x, c0.z), c0.z))
    const spot = findStandSpot(cands, { facing: yaw }) ?? nearestPlaza(c0) ?? new THREE.Vector3(SPAWN.x, groundHeight(SPAWN.x, SPAWN.z), SPAWN.z)
    if (closing) {
      held.on = true
      held.feet.copy(spot)
      held.yaw = yaw
      held.pitch = pitch
      held.until = performance.now() + HOLD_MS
      player.speed = 0
      player.moving = false
    } else queueTeleport(spot, yaw, pitch, fade)
  }
  if (fade) requestCameraSnap()
  useActivity.setState({ current: null, hud: {} })
  setRing(null)
  motor.eye = null
  parkedValid = false
  placeQueued = false
  if (!held.on) rigOn = false
  // focus returns to the canvas, from the activity's controls or from nowhere (never out of a window or the menu)
  const a = document.activeElement as HTMLElement | null
  if (!a || a === document.body || a.closest?.('.act-shell')) canvasEl()?.focus({ preventScroll: true })
}

const at = { x: 0, y: 0, z: 0 }
function applyTeleport(h: PhysicsHandle, q: QueuedTeleport) {
  at.x = q.feet.x
  at.y = q.feet.y + SKIN + CENTER_UP
  at.z = q.feet.z
  h.body.setTranslation(at, true)
  h.body.setNextKinematicTranslation(at)
  walker.vy = 0
  const r = lifecycle.running()
  const posing = !!r && r.def.movement === 'pose'
  if (posing) {
    parked.copy(q.feet)
    parkedValid = true
  } else h.collider.setEnabled(true)
  player.pos.set(at.x, at.y - CENTER_UP + EYE, at.z)
  player.yaw = q.yaw
  if (q.pitch !== null) player.pitch = q.pitch
  pose.pos.copy(player.pos)
  pose.yaw = player.yaw
  pose.pitch = player.pitch
  if (q.snap) requestCameraSnap()
  teleportLanded(q)
}

function applyPose(r: Running) {
  if (r.mod.pose) {
    try {
      r.mod.pose(pose)
    } catch (e) {
      failActivity(r.token, 'pose', e)
    }
  }
  player.pos.copy(pose.pos)
  player.yaw = pose.yaw
  player.pitch = pose.pitch
  player.speed = Math.hypot(pose.vel.x, pose.vel.z)
  player.moving = player.speed > 0.5
  player.grounded = true
}

const next = { x: 0, y: 0, z: 0 }
function applyMotor(r: Running, h: PhysicsHandle | null, dt: number, skipped: boolean) {
  motor.dt = dt
  motor.now = worldNow()
  if (h) {
    const t = h.body.translation()
    motor.feet.set(t.x, t.y - CENTER_UP, t.z)
  }
  motorAsk = 0
  if (r.mod.motor) {
    try {
      r.mod.motor(motor)
    } catch (e) {
      failActivity(r.token, 'motor', e)
    }
  }
  if (h && !skipped && motorAsk === 1) {
    const ctl = h.controller
    const rising = motorDisp.y > 0
    if (rising) ctl.disableSnapToGround()
    ctl.computeColliderMovement(h.collider, motorDisp)
    if (rising) ctl.enableSnapToGround(0.6)
    const m = ctl.computedMovement()
    const t = h.body.translation()
    next.x = t.x + m.x
    next.y = t.y + m.y
    next.z = t.z + m.z
    h.body.setNextKinematicTranslation(next)
    motor.grounded = ctl.computedGrounded()
    motor.hitCeiling = motorDisp.y > 1e-4 && m.y < motorDisp.y - 1e-4
    player.speed = Math.hypot(m.x, m.z) / dt
    player.moving = player.speed > 0.5
    player.grounded = motor.grounded
    player.pos.set(next.x, next.y - CENTER_UP + EYE, next.z)
  } else if (h) {
    const t = h.body.translation()
    player.pos.set(t.x, t.y - CENTER_UP + EYE, t.z)
    player.speed = 0
    player.moving = false
  }
  bodyEye.copy(player.pos)
  if (motor.eye) player.pos.copy(motor.eye)
}

/**
 * Player's tick, first thing every frame. Returns TICK_WALK (walk as usual), TICK_SKIP (a teleport landed, or an exit
 * is holding for its fade: no controller move this frame) or TICK_ACTIVITY (an activity moved the player).
 */
export function activityTick(dt: number): number {
  const hooks = tickHooks
  for (let i = 0; i < hooks.length; i++) {
    try {
      hooks[i](dt)
    } catch (e) {
      console.error('[codemas] tick hook threw', e)
    }
  }
  const h = physics()
  const r0 = lifecycle.running()
  buildInput(r0?.def ?? null, dt, !!r0 && inputSilenced())

  const ex = lifecycle.takeExit()
  if (ex && r0) applyExit(r0, ex)
  const en = lifecycle.takeEnter()
  if (en) applyEnter(en)
  // a held exit lands once its fade covers the screen (or the fade went away, or it waited too long)
  if (held.on && (veilOpaque() || !veilClosing() || performance.now() > held.until)) landHeld()

  let skipped = false
  const tq = takeTeleport()
  if (tq && h) {
    applyTeleport(h, tq)
    skipped = true
    // a move that lands while an exit holds supersedes the held placement (the latest move wins)
    if (held.on) {
      held.on = false
      rigOn = false
    }
  }
  if (placeQueued && h) {
    placeQueued = false
    at.x = placeAt.x
    at.y = placeAt.y + CENTER_UP
    at.z = placeAt.z
    h.body.setTranslation(at, true)
    h.body.setNextKinematicTranslation(at)
    skipped = true
  }

  const r = lifecycle.running()
  if (!r) return skipped || held.on ? TICK_SKIP : TICK_WALK
  let paused = !!useActivity.getState().current?.paused
  // Enter on the framework's paused sheet (a hidden tab, a lost lock) is its Resume, and the module never sees that
  // Enter. The input is silent while a menu, the map or a window covers the sheet. A sheet the activity raised itself
  // is its own job: it keeps updating and reads input.confirmPressed.
  if (paused && input.confirmPressed) {
    ;(input as ActivityInput).confirmPressed = false
    resumeFromSheet()
    paused = !!useActivity.getState().current?.paused
  }
  if (!paused) {
    try {
      r.mod.update(r.ctx, dt, input)
    } catch (e) {
      failActivity(r.token, 'update', e)
    }
    if (r.def.movement === 'pose') applyPose(r)
    else applyMotor(r, h, dt, skipped)
  } else if (r.def.movement === 'motor' && h) {
    // paused: hold the body where it is
    const t = h.body.translation()
    player.pos.set(t.x, t.y - CENTER_UP + EYE, t.z)
    bodyEye.copy(player.pos)
    if (motor.eye) player.pos.copy(motor.eye)
  }
  return TICK_ACTIVITY
}

// ---- camera, late, presence ---------------------------------------------------------------------------------------
/**
 * CameraDirector's 'activity' key: refills `out` from the camera, then asks the running module's rig (with dt clamped
 * like update's, at 1/15 s). Returns whether the rig has the camera. While paused, and while an exit holds for its
 * fade, the last answer and `out` are reused (the camera holds).
 */
export function activityCamera(out: CameraOut, dt: number, cam: THREE.PerspectiveCamera): boolean {
  if (held.on) return rigOn
  const r = lifecycle.running()
  if (!r || !r.mod.camera) return (rigOn = false)
  if (useActivity.getState().current?.paused) return rigOn
  prefillCamera(out, cam)
  try {
    rigOn = !!r.mod.camera(out, Math.min(dt, MAX_DT))
  } catch (e) {
    rigOn = false
    failActivity(r.token, 'camera', e)
  }
  return rigOn
}

/** After the camera's matrices are final: the running module's late(camera), to project DOM labels. */
export function activityLate(cam: THREE.PerspectiveCamera) {
  const r = lifecycle.running()
  if (!r || !r.mod.late) return
  try {
    r.mod.late(cam)
  } catch (e) {
    failActivity(r.token, 'late', e)
  }
}

/** Fills the presence `act` (§2.9); presence polls it up to 20 times a second. Returns false with no activity running. */
export function activityPresence(out: ActPresence): boolean {
  const r = lifecycle.running()
  if (!r) return false
  out.k = r.def.id
  out.ph = out.s = out.t0 = undefined
  out.o = undefined
  out.n = undefined
  if (r.mod.presence) {
    try {
      r.mod.presence(out)
    } catch (e) {
      // once per run: presence is polled often
      if (presenceThrew !== r.token) console.error(`[codemas] activity ${r.def.id} presence threw`, e)
      presenceThrew = r.token
    }
  }
  return true
}
let presenceThrew = -1

/** The body pose of the running activity (pose mode), for presence and the local avatar (F2). */
export function activityPose(): Readonly<PoseOut> | null {
  const r = lifecycle.running()
  return r && r.def.movement === 'pose' ? pose : null
}

/** The body's eye point before a motor activity's custom eye replaces `player.pos`. */
const bodyEye = new THREE.Vector3()
/**
 * Where this player's avatar stands, in the eye convention (avatar root + 1.6): the pose in pose mode, the body in
 * motor mode (a custom `eye` doesn't move the avatar), else `player.pos`. For presence and the local avatar.
 */
export function avatarEye(out: THREE.Vector3): THREE.Vector3 {
  const r = lifecycle.running()
  if (r && r.def.movement === 'pose') return out.copy(pose.pos)
  if (r && motor.eye) return out.copy(bodyEye)
  return out.copy(player.pos)
}
