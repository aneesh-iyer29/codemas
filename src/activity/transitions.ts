/**
 * Transitions and teleports (FEATURES.md §2.8): the veil fade, queued teleports, fade-teleports, shader warm-up,
 * moving blockers and fall hooks. DOM handlers never move bodies: they queue, and the driver applies the queue at the
 * top of its next tick.
 */
import * as THREE from 'three'
import { create } from 'zustand'
import { SPAWN } from '../lib/config'
import { spawnLocked, standsInsidePlaza } from '../lib/spawnLock'
import { groundHeight } from '../world/shape'
import { compileAsDrawn, prefersReducedMotion, warmObject } from './hooks'
import { findStandSpot } from './standSpot'
import { activeId, endActivity } from './store'
import type { MovingBlocker, TransitionSpec } from './types'

// ---- the veil -------------------------------------------------------------------------------------------------
export type VeilState = { on: boolean; color: string; caption: string | null; ms: number }
/** The full-screen colour fade (Veil.tsx draws it). */
export const useVeil = create<VeilState>(() => ({ on: false, color: '#0b0d14', caption: null, ms: 300 }))

let veilToken = 0
let opaque = false
/** Whether a fade currently covers the screen completely (an exit then snaps the camera instead of blending). */
export function veilOpaque(): boolean {
  return opaque
}
/** Whether a fade is on its way to covering the screen (fading out, not yet opaque). */
export function veilClosing(): boolean {
  return useVeil.getState().on && !opaque
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)))
const frames = (n: number) =>
  new Promise<void>((resolve) => {
    let left = n
    const step = () => (--left <= 0 ? resolve() : requestAnimationFrame(step))
    requestAnimationFrame(step)
  })

/**
 * Fades to a colour (with an optional caption), runs `mid` while the screen is covered (the hold lasts at least
 * `hold` ms and until `mid` resolves), then fades back. Reduced motion: 150 ms crossfades, same mid. A newer
 * transition takes over the veil from an older one.
 */
export async function runTransition(spec: TransitionSpec): Promise<void> {
  const reduced = prefersReducedMotion()
  const outMs = reduced ? Math.min(150, spec.out) : spec.out
  const inMs = reduced ? Math.min(150, spec.in) : spec.in
  const token = ++veilToken
  useVeil.setState({ on: true, color: spec.color ?? '#0b0d14', caption: spec.caption ?? null, ms: outMs })
  await sleep(outMs)
  if (token === veilToken) opaque = true
  try {
    await Promise.all([Promise.resolve().then(() => spec.mid?.()), sleep(spec.hold)])
  } catch (e) {
    console.error('[codemas] transition mid failed', e)
  }
  // let a queued teleport land and the camera snap before the picture comes back
  await frames(2)
  if (token !== veilToken) return
  opaque = false
  useVeil.setState({ on: false, ms: inMs })
  await sleep(inMs)
}

// ---- queued teleports -------------------------------------------------------------------------------------------
/** `owner`: the token of the run whose `ctx.teleport` queued the move, or 0 for the framework's own moves. */
export type QueuedTeleport = { feet: THREE.Vector3; yaw: number; pitch: number | null; snap: boolean; bumpTp: boolean; owner: number }
let queued: QueuedTeleport | null = null
let tp = 0

/**
 * @internal Queue a body move to these feet, applied at the top of the next tick. The latest queued move wins.
 * `owner` is the run's token for a move its `ctx.teleport` asked for (dropped if that run exits before it lands).
 */
export function queueTeleport(feet: THREE.Vector3, yaw: number, pitch: number | null, snap: boolean, bumpTp = true, owner = 0) {
  // before launch a move lands only well inside the spawn plaza's fence (standsInsidePlaza, spawnLock.ts): one that
  // wouldn't, whatever asked for it (an activity's teleport or exit, a held placement), lands at spawn instead
  if (spawnLocked() && !standsInsidePlaza(feet.x, feet.z)) {
    feet = new THREE.Vector3(SPAWN.x, groundHeight(SPAWN.x, SPAWN.z), SPAWN.z)
    yaw = SPAWN.yaw
    pitch = null
  }
  queued = { feet: feet.clone(), yaw, pitch, snap, bumpTp, owner }
}
/** @internal driver */
export function takeTeleport(): QueuedTeleport | null {
  const q = queued
  queued = null
  return q
}
/**
 * @internal driver, as a taken move lands: bumps presence `tp` then, never at queue time, so no packet pairs the new
 * `tp` with the old position (remotes would snap in place and then glide to the new spot).
 */
export function teleportLanded(q: QueuedTeleport) {
  if (q.bumpTp) tp++
}
/** @internal driver: whether a teleport is already queued (an exit's own move then yields to it). */
export function teleportQueued(): boolean {
  return queued !== null
}
/**
 * @internal driver, as a run exits: drops a move that run's `ctx.teleport` queued and that hasn't landed (a fade's
 * midpoint in the same frame gap as the exit, say), so the exit's own placement wins. Returns whether one was dropped.
 */
export function dropTeleportOf(owner: number): boolean {
  if (owner === 0 || queued?.owner !== owner) return false
  queued = null
  return true
}
/** Increments on every teleport, so remotes snap instead of lerping (presence `tp`). */
export function teleportCount(): number {
  return tp
}

/**
 * Moves the player's feet to `pos` facing `yaw` (queued to the next tick; snaps the camera, bumps presence `tp`).
 * A running activity ends with 'teleport'. With `validate`, the nearest stand spot is used (false if there is none).
 * Before launch, while the spawn plaza is locked (spawnLock.ts), a destination that isn't well inside its fence
 * (standsInsidePlaza) is refused (false): the one asked for, or the stand spot `validate` finds, up to 6 m away.
 */
export function teleportPlayer(pos: THREE.Vector3, yaw: number, o: { pitch?: number; validate?: boolean } = {}): boolean {
  const locked = spawnLocked()
  if (locked && !standsInsidePlaza(pos.x, pos.z)) return false
  let feet = pos
  if (o.validate) {
    const s = findStandSpot(pos, { facing: yaw })
    if (!s || (locked && !standsInsidePlaza(s.x, s.z))) return false
    feet = s
  }
  if (activeId()) endActivity('teleport')
  queueTeleport(feet, yaw, o.pitch ?? null, true)
  return true
}

/** teleportPlayer behind a quick fade (600 ms or less in all). Resolves with teleportPlayer's answer. */
export async function fadeTeleport(pos: THREE.Vector3, yaw: number, o: { color?: string; ms?: number } = {}): Promise<boolean> {
  const ms = Math.min(600, Math.max(150, o.ms ?? 600))
  let ok = false
  await runTransition({
    out: ms * 0.35,
    hold: ms * 0.2,
    in: ms * 0.45,
    color: o.color,
    mid: () => {
      ok = teleportPlayer(pos, yaw, { validate: true })
    },
  })
  return ok
}

// ---- renderer hooks -------------------------------------------------------------------------------------------
let renderer: { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null = null
/** @internal World.tsx */
export function bindRenderer(r: typeof renderer) {
  renderer = r
}
/**
 * Compiles shaders as the frame draws them (renderer.compileAsync, with the scene's lights and fog). With no argument:
 * every shader the scene needs now; await it inside a fade's hold. With `obj`: only that subtree, hidden parts too,
 * logged in `latchLog()` under `obj.name`; build a group hidden, await this, then show it, so it never hitches (with
 * `holdFeaturesReady` for a World that builds over several frames). Never rejects.
 */
export async function warmPrograms(obj?: THREE.Object3D): Promise<void> {
  if (!renderer) return
  if (obj) {
    await warmObject(obj, renderer, obj.name || 'warmed group')
    return
  }
  try {
    await compileAsDrawn(renderer.gl, renderer.scene, renderer.camera)
  } catch (e) {
    console.warn('[codemas] warmPrograms', e)
  }
}

// ---- moving blockers and fall hooks -----------------------------------------------------------------------------
const blockerFills = new Set<(out: MovingBlocker[]) => number>()
/** Moving boxes (trains) that push a walking player out. `fill` writes into `out` and returns how many it wrote. */
export function registerMovingBlockers(fill: (out: MovingBlocker[]) => number): () => void {
  blockerFills.add(fill)
  return () => {
    blockerFills.delete(fill)
  }
}
const SLOTS = 32
const slots: MovingBlocker[] = Array.from({ length: SLOTS }, () => ({ x: 0, z: 0, hx: 0, hz: 0, yaw: 0 }))

/**
 * @internal the walker: how far to push a capsule of radius `r` at (x, z) out of every moving blocker, written to
 * `push` (x, z). Returns false (and costs nothing) when none is registered.
 */
export function movingPush(x: number, z: number, r: number, push: { x: number; z: number }): boolean {
  push.x = push.z = 0
  if (!blockerFills.size) return false
  let any = false
  for (const fill of blockerFills) {
    let n: number
    try {
      n = Math.min(SLOTS, fill(slots))
    } catch (e) {
      // the walker calls this every frame: a broken fill goes (once) rather than stopping the frame
      console.error('[codemas] a moving-blocker fill threw, so it was removed', e)
      blockerFills.delete(fill)
      continue
    }
    for (let i = 0; i < n; i++) {
      const b = slots[i]
      const c = Math.cos(b.yaw)
      const s = Math.sin(b.yaw)
      const dx = x + push.x - b.x
      const dz = z + push.z - b.z
      // into the box's frame (its local +z along its yaw)
      const lx = dx * c - dz * s
      const lz = dx * s + dz * c
      const px = b.hx + r - Math.abs(lx)
      const pz = b.hz + r - Math.abs(lz)
      if (px <= 0 || pz <= 0) continue
      any = true
      let ox = 0
      let oz = 0
      if (px < pz) {
        // an end face: out along the length and as far again to the side, a 45° wedge, so a box running into a capsule
        // standing in its width sheds it to the side within hz + r of travel instead of carrying it ahead
        ox = Math.sign(lx || 1) * px
        oz = Math.sign(lz || 1) * px
      } else oz = Math.sign(lz || 1) * pz
      // back to the world frame
      push.x += ox * c + oz * s
      push.z += -ox * s + oz * c
    }
  }
  return any
}

export type FallState = { vy: number; feet: THREE.Vector3; clearance: number }
const fallHooks = new Set<(s: FallState) => boolean>()
/** Consulted every frame while walking and airborne; return true when the hook started an activity (no more hooks run). */
export function registerFallHook(fn: (s: FallState) => boolean): () => void {
  fallHooks.add(fn)
  return () => {
    fallHooks.delete(fn)
  }
}
/** @internal the walker */
export function hasFallHooks(): boolean {
  return fallHooks.size > 0
}
/** @internal the walker: runs the hooks; true if one took over. */
export function runFallHooks(s: FallState): boolean {
  for (const fn of fallHooks) {
    try {
      if (fn(s)) return true
    } catch (e) {
      console.error('[codemas] fall hook failed', e)
    }
  }
  return false
}
