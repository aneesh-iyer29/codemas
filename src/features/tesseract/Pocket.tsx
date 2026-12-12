/**
 * Behind the shelves (tesseract.md): the `float` activity (the default export) and the pocket's scene (PocketScene,
 * which the World host mounts while the pocket is shown). This is the lazy chunk: the walk up to the library
 * prefetches it, and nothing of it loads before.
 *
 * The run: the walker's view pushes 0.7 m into the light as a warm gold veil closes (0.45 s). Behind the opaque veil
 * the world's env switches (no overworld, a walnut haze), the pocket mounts, the view moves to the arrival point and
 * every shader the frame needs is compiled. The veil lifts on the unfold: 1.6 s drifting back and up from just behind
 * the home room's back wall. Then you float. Esc, the ×, Leave, floating into the door gap or E at it step out behind
 * a 0.35 s veil, to stand 2 m in front of the open shelf; a forced exit (a teleport, a cinematic, signing out) leaves
 * at once.
 */
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { popEnv, prefersReducedMotion, pushEnv, warmPrograms, wrapAngle } from '../../activity'
import type { ActPresence, ActivityCtx, ActivityInput, ActivityModule, CameraOut, ExitReason, PoseOut } from '../../activity'
import { player } from '../../lib/runtime'
import { Asm } from '../../world/sectors/library/asm'
import { glowMaterial } from '../../world/sectors/scatter'
import { ARRIVE, dirToWorld, ENV, EXIT, GAP, POCKET_DROP, POI, POI_YAW, toWorld, VEIL, yawToWorld } from './constants'
import { notePocketMounted, pocketMounted, showPocket } from './state'
import type { FloatParams } from './entry'

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** The entry veil and push (ms, m, degrees of fov), and the exit veil (ms). */
const ENTER = { out: 450, in: 650, push: 0.7, fov: 12 }
const LEAVE = { out: 350, in: 600 }
const FOV = 72
const PITCH_MAX = 1.45

type Phase = 'enter' | 'unfold' | 'float' | 'gone'
/** One run at a time: the module's state. Positions are pocket-local; yaw is local (0 looks along −z). */
const run = {
  phase: 'gone' as Phase,
  ctx: null as ActivityCtx<FloatParams> | null,
  t: 0,
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  hold: 0,
  sixdof: false,
  /** the pocket is shown and the env pushed */
  shown: false,
  /** the run ended before the entry's midpoint (which then does nothing) */
  cancelled: false,
  /** the walker's view as the run began (world), for the push into the light */
  cam: { ok: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: FOV, fwd: new THREE.Vector3() },
}

const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _fwd = new THREE.Vector3()
const _right = new THREE.Vector3()
const _wish = new THREE.Vector3()

/** Behind the entry's opaque veil: switch the env, mount the pocket, move there, compile every shader. */
async function arrive(reduced: boolean) {
  if (run.cancelled) return
  pushEnv('tesseract', ENV)
  run.shown = true
  showPocket(true)
  const ok = await pocketMounted(5000)
  if (run.cancelled) return
  if (!ok) {
    run.ctx?.end('error')
    return
  }
  run.pos.copy(reduced ? ARRIVE.to : ARRIVE.from)
  run.vel.set(0, 0, 0)
  run.yaw = ARRIVE.yaw
  run.pitch = ARRIVE.pitch
  run.phase = reduced ? 'float' : 'unfold'
  run.t = 0
  await nextFrame()
  await warmPrograms()
  // the unfold plays as the veil lifts, not behind it
  run.t = 0
}

/** Back to the world: no pocket, the world's own env. */
function leave() {
  showPocket(false)
  popEnv('tesseract')
  run.shown = false
}

/** Mouse, drag or arrows turn the view (pitch kept off the poles). */
function look(input: Readonly<ActivityInput>) {
  run.yaw = wrapAngle(run.yaw - input.lookDX)
  run.pitch = clamp(run.pitch - input.lookDY, -PITCH_MAX, PITCH_MAX)
}

/** One step of the float (tesseract.md §6): accelerate toward the wish, drag, move. Level unless 6-DoF. */
function float(dt: number, input: Readonly<ActivityInput>) {
  const sy = Math.sin(run.yaw), cy = Math.cos(run.yaw)
  if (run.sixdof) {
    const cp = Math.cos(run.pitch)
    _fwd.set(-sy * cp, Math.sin(run.pitch), -cy * cp)
  } else _fwd.set(-sy, 0, -cy)
  _right.set(cy, 0, -sy)
  const rise = (input.primary && !input.touch) || input.buttons.up ? 1 : 0
  const sink = input.boost || input.crouch || input.buttons.down ? 1 : 0
  _wish.set(0, rise - sink, 0).addScaledVector(_fwd, input.moveY).addScaledVector(_right, input.moveX)
  if (_wish.lengthSq() > 1) _wish.normalize()
  const moving = _wish.lengthSq() > 0.0004
  run.hold = moving ? run.hold + dt : 0
  const accel = 11 + (17 - 11) * smooth(1.2, 2.2, run.hold)
  run.vel.addScaledVector(_wish, accel * dt)
  run.vel.multiplyScalar(Math.exp(-(moving ? 1.8 : 3.2) * dt))
  run.pos.addScaledVector(run.vel, dt)
  // never lost: a broken number, or drifting absurdly far, puts you back where you arrived
  if (!Number.isFinite(run.pos.x + run.pos.y + run.pos.z) || run.pos.lengthSq() > 400 * 400) {
    run.pos.copy(ARRIVE.to)
    run.vel.set(0, 0, 0)
  }
}

/** The eye in the home cell's door gap (pocket side). */
const inGap = (p: THREE.Vector3) => Math.abs(p.x) < GAP.half && p.y > GAP.y0 && p.y < GAP.y1 && p.z > GAP.z0 && p.z < GAP.z1

const floatModule: ActivityModule<FloatParams> = {
  enter(ctx) {
    run.ctx = ctx
    run.phase = 'enter'
    run.t = 0
    run.shown = false
    run.cancelled = false
    run.cam.ok = false
    run.hold = 0
    run.sixdof = ctx.params?.float === '6dof' || new URLSearchParams(location.search).get('float') === '6dof'
    run.yaw = player.yaw
    run.pitch = player.pitch
    const reduced = prefersReducedMotion()
    void ctx.transition({ out: ENTER.out, hold: 0, in: ENTER.in, color: VEIL, mid: () => arrive(reduced) })
  },

  update(ctx, dt, input) {
    run.t += dt
    if (run.phase === 'unfold') {
      look(input)
      run.pos.lerpVectors(ARRIVE.from, ARRIVE.to, easeInOut(Math.min(1, run.t / ARRIVE.s)))
      if (run.t >= ARRIVE.s) {
        run.phase = 'float'
        run.t = 0
      }
      return
    }
    if (run.phase !== 'float') return
    look(input)
    float(dt, input)
    if (inGap(run.pos)) ctx.end('done')
  },

  pose(out: PoseOut) {
    if (run.phase === 'enter') {
      // the walker stands where they stepped in until the midpoint
      out.pose = 'stand'
      out.vel.set(0, 0, 0)
      return
    }
    if (run.phase !== 'unfold' && run.phase !== 'float') return // leaving: hold until the veil covers
    toWorld(run.pos.x, run.pos.y, run.pos.z, out.pos, POCKET_DROP)
    out.yaw = yawToWorld(run.yaw)
    out.pitch = run.pitch
    out.pose = 'float'
    out.lean = 0
    out.crouch = 0
    out.prop = null
    dirToWorld(run.vel, out.vel)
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
      const k =easeInOut(Math.min(1, (performance.now() - (run.ctx?.since ?? 0)) / ENTER.out))
      out.pos.copy(c.pos).addScaledVector(c.fwd, ENTER.push * k)
      out.quat.copy(c.quat)
      out.fov = c.fov + ENTER.fov * k
      return true
    }
    toWorld(run.pos.x, run.pos.y, run.pos.z, out.pos, POCKET_DROP)
    out.quat.setFromEuler(_e.set(run.pitch, yawToWorld(run.yaw), 0, 'YXZ'))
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
    run.cancelled = true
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
}

export default floatModule

// ---- the scene ----------------------------------------------------------------------------------------------------
let _wood: THREE.MeshBasicMaterial | null = null
/** The pocket's surfaces: unlit, their shading baked into vertex colours, fogged by the scene's haze. */
export const pocketMaterial = () => (_wood ??= new THREE.MeshBasicMaterial({ vertexColors: true }))

/** For now the home cell's four walls seen from behind, with the warm door gap; the lattice replaces it. */
function homeShell() {
  const a = new Asm()
  const wood = '#5e3e28', y0 = -0.3, y1 = 8.5, h = y1 - y0
  const back = (x0: number, x1: number, yb: number, yt: number) => a.box(x1 - x0, yt - yb, 0.5, wood, [(x0 + x1) / 2, (yb + yt) / 2, -13.15])
  back(-10.4, -GAP.half, y0, y1)
  back(GAP.half, 10.4, y0, y1)
  back(-GAP.half, GAP.half, GAP.y1, y1)
  back(-GAP.half, GAP.half, y0, 0)
  a.box(20.8, h, 0.5, wood, [0, (y0 + y1) / 2, -2.85])
  for (const s of [-1, 1]) a.box(0.5, h, 10.8, wood, [s * 10.15, (y0 + y1) / 2, -8.0])
  a.box(GAP.half * 2, GAP.y1, 0.04, '#ffcf86', [0, GAP.y1 / 2, -13.0], 0, { glow: true, intensity: 1.6 })
  return a.build().prop
}

export function PocketScene() {
  const shell = useMemo(homeShell, [])
  useLayoutEffect(() => {
    notePocketMounted(true)
    return () => notePocketMounted(false)
  }, [])
  return (
    <group position={[POI.x, POI.y - POCKET_DROP, POI.z]} rotation-y={POI_YAW}>
      {shell.solid && <mesh name="tesseract-home" geometry={shell.solid} material={pocketMaterial()} />}
      {shell.glow && <mesh name="tesseract-home~glow" geometry={shell.glow} material={glowMaterial()} />}
    </group>
  )
}
