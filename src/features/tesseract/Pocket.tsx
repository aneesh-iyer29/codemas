/**
 * Behind the shelves (tesseract.md): the `float` activity. This is the lazy chunk: the walk up to the library
 * prefetches it, and nothing of it loads before. The scene it moves through is PocketScene.tsx, which the World host
 * mounts while the pocket is shown.
 *
 * The run: the walker's view pushes 0.7 m into the light as a warm gold veil closes (0.45 s). Behind the opaque veil
 * the world's env switches (no overworld, a walnut haze), the pocket mounts, the view moves to the arrival point and
 * every shader the frame needs is compiled. The veil lifts on the unfold: 1.6 s drifting back and up from just behind
 * the home room's back wall. Then you float (float.ts) through the lattice, which follows you a room at a time, with
 * the thread home in front of you. Aim at a book within reach and E (the action button, or a tap on it) pushes it
 * into its room (push.ts). Esc, the ×, Leave, floating into the door gap or E at it step out behind a 0.35 s veil, to
 * stand 2 m in front of the open shelf; a forced exit (a teleport, a cinematic, signing out) leaves at once.
 */
import * as THREE from 'three'
import { popEnv, prefersReducedMotion, pushEnv, registerInteractable, touchLayerOn, warmPrograms, wrapAngle } from '../../activity'
import type { ActPresence, ActivityCtx, ActivityInput, ActivityModule, CameraOut, ExitReason, PoseOut } from '../../activity'
import { quality } from '../../lib/quality'
import { AIM, aimBook, newAimTarget, tapDir, viewDir, type AimTarget } from './aim'
import { ARRIVE, dirToWorld, ENV, EXIT, POCKET_DROP, toWorld, VEIL, yawToWorld } from './constants'
import { newFloatState, stepFloat, type FloatWish } from './float'
import { FloatHud } from './Hud'
import { GAP, inGap } from './lattice'
import { latticeFollow, latticeState } from './latticeScene'
import { clearPushes, keyId, pool, pushBook, type BookKey, type PushResult } from './push'
import { aimRim, drawPushes, pushSceneState } from './pushScene'
import { dismissFloatHud, pocketMounted, showPocket } from './state'
import type { FloatParams } from './entry'

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** The entry veil and push (ms, m, degrees of fov), and the exit veil (ms). */
const ENTER = { out: 450, in: 650, push: 0.7, fov: 12 }
const LEAVE = { out: 350, in: 600 }
const FOV = 72
const PITCH_MAX = 1.45
/** Metres floated before the controls card leaves. */
const CARD_AFTER = 6
/** The way out from inside: E within this reach of the door gap's mouth (unless a book is aimed at). */
const GAP_PROMPT = { r: 2.6, label: 'Step back into the library' }
const PUSH_HINT = 'Push the book'

type Phase = 'enter' | 'unfold' | 'float' | 'gone'
/** One run at a time: the module's state. Positions are pocket-local; yaw is local (0 looks along −z). */
const run = {
  phase: 'gone' as Phase,
  ctx: null as ActivityCtx<FloatParams> | null,
  t: 0,
  f: newFloatState(),
  /** metres floated this visit */
  travel: 0,
  /** the pocket is shown and the env pushed */
  shown: false,
  /** the run ended before the entry's midpoint (which then does nothing) */
  cancelled: false,
  /** the walker's view as the run began (world), for the push into the light */
  cam: { ok: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: FOV, fwd: new THREE.Vector3() },
  offGap: null as (() => void) | null,
  /** the book the view aims at this frame */
  aimed: false,
  target: newAimTarget(),
  /** what the HUD's hint and the rim show now: the aimed book's id, and whether the hint is the touch one */
  shownAim: null as string | null,
  hintTouch: false,
}
const tapTarget: AimTarget = newAimTarget()
const _dir = new THREE.Vector3()
const now = () => performance.now() / 1000
const sameKey = (a: BookKey, b: BookKey) =>
  a.wall === b.wall && a.row === b.row && a.tile === b.tile && a.book === b.book && a.cell[0] === b.cell[0] && a.cell[1] === b.cell[1] && a.cell[2] === b.cell[2]
const lastAim: BookKey = { cell: [0, 0, 0], wall: 0, row: -1, tile: 0, book: 0 }

const wish: FloatWish = { moveX: 0, moveY: 0, rise: 0 }
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _last = new THREE.Vector3()

/** Behind the entry's opaque veil: switch the env, mount the pocket, move there, compile every shader. */
async function arrive(reduced: boolean) {
  if (run.cancelled) return
  pushEnv('tesseract', quality() === 'low' ? { ...ENV, fogDensity: 0.02 } : ENV)
  run.shown = true
  showPocket(true)
  const ok = await pocketMounted(5000)
  if (run.cancelled) return
  if (!ok) {
    run.ctx?.end('error')
    return
  }
  const f = run.f
  f.pos.copy(reduced ? ARRIVE.to : ARRIVE.from)
  f.vel.set(0, 0, 0)
  f.yaw = ARRIVE.yaw
  f.pitch = ARRIVE.pitch
  f.hold = 0
  run.travel = 0
  run.phase = reduced ? 'float' : 'unfold'
  run.t = 0
  latticeFollow(f.pos, f.yaw)
  await nextFrame()
  await warmPrograms()
  // the unfold plays as the veil lifts, not behind it
  run.t = 0
}

/** Back to the world: no pocket, the world's own env, no books out. */
function leave() {
  aimRim(null, null)
  clearPushes()
  showPocket(false)
  popEnv('tesseract')
  run.shown = false
}

/**
 * The aim, once a frame while floating: the book the view points at (a 0.06 rad cone on touch), its rim, and the
 * hint, sent only when what it says changes. E, the touch action button or a tap on a book pushes.
 */
function aimAndPush(ctx: ActivityCtx<FloatParams>, input: Readonly<ActivityInput>) {
  const f = run.f, t = run.target
  // touch words and the forgiving cone whenever the touch layer is up, as the framework's HUD decides (or the last
  // input was a touch); the action button and a tap still count as touch only when they are one
  const touch = touchLayerOn() || input.touch
  run.aimed = aimBook(f.pos, viewDir(f.yaw, f.pitch, _dir), t, touch ? AIM.cone : 0)
  if (run.aimed && (input.secondaryPressed || (input.touch && input.primaryPressed))) push(t.key)
  // on touch, a tap on a book pushes it (a mouse holds the pointer lock here; the click that takes it back is no tap)
  if (input.tap && input.touch) {
    const el = document.querySelector('canvas')
    if (el && aimBook(f.pos, tapDir(input.tap.x, input.tap.y, el.clientWidth, el.clientHeight, f.yaw, f.pitch, FOV, _dir), tapTarget, AIM.cone)) push(tapTarget.key)
  }
  // a push leaves a hole where the aim was: the next frame finds nothing there
  const changed = run.aimed ? run.shownAim === null || !sameKey(t.key, lastAim) : run.shownAim !== null
  if (changed) {
    if (run.aimed) {
      lastAim.wall = t.key.wall
      lastAim.row = t.key.row
      lastAim.tile = t.key.tile
      lastAim.book = t.key.book
      lastAim.cell[0] = t.key.cell[0]
      lastAim.cell[1] = t.key.cell[1]
      lastAim.cell[2] = t.key.cell[2]
    }
    run.shownAim = run.aimed ? keyId(t.key) : null
    aimRim(run.aimed ? t : null, run.shownAim)
  }
  if (changed || (run.aimed && run.hintTouch !== touch)) {
    run.hintTouch = touch
    ctx.setHud({ hint: run.aimed ? (touch ? { text: PUSH_HINT } : { text: PUSH_HINT, key: 'E' }) : null })
  }
}
function push(key: BookKey): PushResult {
  return pushBook(key, now())
}

/** Mouse, drag or arrows turn the view (pitch kept off the poles). */
function look(input: Readonly<ActivityInput>) {
  run.f.yaw = wrapAngle(run.f.yaw - input.lookDX)
  run.f.pitch = clamp(run.f.pitch - input.lookDY, -PITCH_MAX, PITCH_MAX)
}

/** Space or the up button rises (not a touch action-button press); Shift, C or the down button sinks. */
function readWish(input: Readonly<ActivityInput>) {
  wish.moveX = input.moveX
  wish.moveY = input.moveY
  const rise = (input.primary && !input.touch) || input.buttons.up ? 1 : 0
  const sink = input.boost || input.crouch || input.buttons.down ? 1 : 0
  wish.rise = rise - sink
}

const floatModule: ActivityModule<FloatParams> = {
  enter(ctx) {
    run.ctx = ctx
    run.phase = 'enter'
    run.t = 0
    run.shown = false
    run.cancelled = false
    run.cam.ok = false
    run.f.sixdof = ctx.params?.float === '6dof' || new URLSearchParams(location.search).get('float') === '6dof'
    run.aimed = false
    run.shownAim = null
    clearPushes()
    dismissFloatHud(false)
    run.offGap?.()
    run.offGap = registerInteractable({
      id: 'tesseract-gap',
      pos: toWorld(0, GAP.y1 / 2, GAP.z0 - 0.4, new THREE.Vector3(), POCKET_DROP),
      radius: GAP_PROMPT.r,
      reach: 'sphere',
      modes: ['float'],
      when: () => run.phase === 'float' && !run.aimed,
      label: () => GAP_PROMPT.label,
      action: () => run.ctx?.end('done'),
    })
    const reduced = prefersReducedMotion()
    void ctx.transition({ out: ENTER.out, hold: 0, in: ENTER.in, color: VEIL, mid: () => arrive(reduced) })
  },

  update(ctx, dt, input) {
    run.t += dt
    const f = run.f
    if (run.phase === 'unfold') {
      look(input)
      f.pos.lerpVectors(ARRIVE.from, ARRIVE.to, easeInOut(Math.min(1, run.t / ARRIVE.s)))
      latticeFollow(f.pos, f.yaw)
      if (run.t >= ARRIVE.s) {
        run.phase = 'float'
        run.t = 0
      }
      return
    }
    if (run.phase !== 'float') return
    look(input)
    readWish(input)
    _last.copy(f.pos)
    stepFloat(f, wish, dt, ARRIVE.to)
    // a reset's jump home doesn't count as floating
    run.travel += Math.min(1, f.pos.distanceTo(_last))
    if (run.travel > CARD_AFTER) dismissFloatHud()
    latticeFollow(f.pos, f.yaw)
    if (inGap(f.pos)) {
      ctx.end('done')
      return
    }
    aimAndPush(ctx, input)
    drawPushes(now())
  },

  pose(out: PoseOut) {
    if (run.phase === 'enter') {
      // the walker stands where they stepped in until the midpoint
      out.pose = 'stand'
      out.vel.set(0, 0, 0)
      return
    }
    if (run.phase !== 'unfold' && run.phase !== 'float') return // leaving: hold until the veil covers
    const f = run.f
    toWorld(f.pos.x, f.pos.y, f.pos.z, out.pos, POCKET_DROP)
    out.yaw = yawToWorld(f.yaw)
    out.pitch = f.pitch
    out.pose = 'float'
    out.lean = 0
    out.crouch = 0
    out.prop = null
    dirToWorld(f.vel, out.vel)
  },

  camera(out: CameraOut) {
    out.blend = 0
    out.near = 0.1
    out.fogScale = 1
    out.showSelf = false
    if (run.phase === 'enter') {
      const c = run.cam
      if (!c.ok) {
        c.ok = true
        c.pos.copy(out.pos)
        c.quat.copy(out.quat)
        c.fov = out.fov
        c.fwd.set(0, 0, -1).applyQuaternion(c.quat)
      }
      const k = easeInOut(Math.min(1, (performance.now() - (run.ctx?.since ?? 0)) / ENTER.out))
      out.pos.copy(c.pos).addScaledVector(c.fwd, ENTER.push * k)
      out.quat.copy(c.quat)
      out.fov = c.fov + ENTER.fov * k
      return true
    }
    const f = run.f
    toWorld(f.pos.x, f.pos.y, f.pos.z, out.pos, POCKET_DROP)
    out.quat.setFromEuler(_e.set(f.pitch, yawToWorld(f.yaw), 0, 'YXZ'))
    out.fov = FOV
    return true
  },

  presence(out: ActPresence) {
    out.k = 'float'
    out.ph = run.phase === 'float' ? 1 : 0
  },

  requestExit() {
    return true
  },

  exit(reason: ExitReason) {
    if (run.phase === 'gone') return
    run.phase = 'gone'
    run.aimed = false
    if (run.shownAim) {
      run.shownAim = null
      aimRim(null, null)
      run.ctx?.setHud({ hint: null })
    }
    run.cancelled = true
    run.offGap?.()
    run.offGap = null
    // the player's own ways out leave behind a veil (one that takes over the entry's, if that's still closing); the
    // forced ones leave at once
    const fade = reason === 'button' || reason === 'escape' || reason === 'done' || reason === 'dev'
    if (fade && run.ctx) {
      void run.ctx.transition({
        out: LEAVE.out,
        hold: 0,
        in: LEAVE.in,
        color: VEIL,
        mid: async () => {
          leave()
          await nextFrame()
          await warmPrograms()
        },
      })
    } else leave()
  },

  exitPose() {
    return { pos: toWorld(EXIT.x, EXIT.y, EXIT.z, new THREE.Vector3()), yaw: yawToWorld(EXIT.yaw), pitch: EXIT.pitch }
  },

  Hud: FloatHud,
}

export default floatModule

// ---- dev (entry.ts's __codemas.tesseract.float and .floating) ------------------------------------------------------
/** Puts the eye at a pocket-local point with a local yaw and pitch, at rest. False unless floating. */
export function devPlace(x: number, y: number, z: number, yaw: number, pitch: number): boolean {
  if (run.phase !== 'float') return false
  run.f.pos.set(x, y, z)
  run.f.vel.set(0, 0, 0)
  run.f.yaw = yaw
  run.f.pitch = pitch
  latticeFollow(run.f.pos, run.f.yaw)
  return true
}
export function devState() {
  const r3 = (v: number) => Math.round(v * 1000) / 1000
  const f = run.f
  return {
    phase: run.phase,
    eye: f.pos.toArray().map(r3),
    yaw: r3(f.yaw),
    pitch: r3(f.pitch),
    travel: r3(run.travel),
    lattice: latticeState(),
    aimed: run.aimed ? keyId(run.target.key) : null,
    pushes: pool.flatMap((e) => (e ? [{ id: e.id, age: r3(now() - e.t0), rewindAt: r3(e.rewindAt) }] : [])),
    scene: pushSceneState(),
  }
}
/** Starts every book home now (for checking the rewind without waiting 40 s). */
export function devRewind(): number {
  const t = now()
  let n = 0
  for (const e of pool) if (e && t - e.t0 < e.rewindAt) {
    e.rewindAt = t - e.t0
    n++
  }
  return n
}
/** Pushes whatever the view aims at (as E would). */
export function devPushAt(): { result: PushResult | 'nothing'; id: string | null } {
  if (run.phase !== 'float' || !run.aimed) return { result: 'nothing', id: null }
  const id = keyId(run.target.key)
  return { result: push(run.target.key), id }
}
