/**
 * The memory rider (sled.md §1 and §6 "Always alive", build-sled.md item 10): a faint golden figure on a sled that
 * rides the safe line with the Guide's controller (the in-game Guide's tuning, its cap drawn from 9–11 m/s), glides in
 * by the side gate as a finisher does, and fades out on the porch. One sets off after every 100–160 s the local player
 * spends walking within 450 m of the run, in every backend. It is the hill remembering, not a player: no name, nothing
 * sent, no presence. It fades where it is once the local player starts an activity, so it never shares the run with
 * their own ride. Pure (no three, no React): World draws it from `rider` (riderArt.ts). While it rides, a frame
 * costs the physics' one or two fixed steps; while it waits, a distance check.
 */
import { frameAt, RUN_LEN, type RunFrame } from '../../world/sectors/mill/run'
import { runSurfaceY } from '../../world/sectors/mill/ground'
import { botInput, DT, makeBot, newHit, SledStepper, step, STEP_FINISH, STEP_OK, tuningFor, type SledInput, type SledState, type StepResult, type Tuning } from './physics'
import { glideLine, glideSpeeds, glideY } from './glide'

export const RIDER = {
  /** seconds of the local player walking near the run between one rider and the next */
  waitMin: 100,
  waitMax: 160,
  /** its speed cap (m/s), drawn for each ride */
  capMin: 9,
  capMax: 11,
  /** metres from the run's centreline within which the wait runs */
  near: 450,
  /** seconds to fade in at the top, and out where it leaves */
  fadeIn: 0.8,
  fadeOut: 1.2,
  /** the glow's opacity when it is fully there: enough to read from the fields over sunlit snow (the lead's 07:19 call) */
  opacity: 0.6,
} as const

export type RiderPhase = 'wait' | 'ride' | 'glide'

/** The rider now, in world metres (`yaw` a player yaw, `pitch` and `roll` the snow's under the sled): World draws it */
export const rider = {
  phase: 'wait' as RiderPhase,
  /** seconds of walking near the run left before the next one sets off */
  wait: 0,
  /** fading out where it is (the porch reached, the local player busy, or stopped): it goes at `alpha` 0 */
  leaving: false,
  /** this ride's speed cap, m/s */
  cap: RIDER.capMin as number,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  /** the snow's bank across the sled (the ride's own formula, as `pitch` is), so both runners sit on it */
  roll: 0,
  /** how much of it shows, 0–1 (the glow's opacity is RIDER.opacity times this) */
  alpha: 0,
  /** its course place, speed and run time while it rides (the glide leaves them as they were at the finish) */
  s: 0,
  d: 0,
  v: 0,
  t: 0,
  /** this ride's time at the finish line, s; null until it gets there */
  finish: null as number | null,
}

const between = (a: number, b: number, rand: () => number) => a + (b - a) * rand()
// dev: `?rider=1` sets the first one off as soon as the local player walks, wherever they are. Under `?shot=1`
// (scripts/shoot.mjs) none sets off by itself unless `?rider=1` asks, so pictures and counts come out the same.
const q = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
const SCHEDULED = !q?.has('shot') || q.get('rider') === '1'
const damp = (cur: number, target: number, lambda: number, dt: number) => target + (cur - target) * Math.exp(-lambda * dt)

// ---- the ride: the Guide's controller through the activity's fixed-step accumulator ---------------------------
const stepper = new SledStepper()
const bot = makeBot('guide')
const inp: SledInput = { steer: 0, brake: false, push: false }
const hit = newHit()
let tune: Tuning = tuningFor(2)
/** still going (false once it stops at the porch, or at a crash) */
let moving = false
const sub = (st: SledState): StepResult => step(st, botInput(bot, st, tune, inp), tune, DT, hit)

// ---- the glide: the ride's own (glide.ts), every GS m from the finish to the porch ------------------------------
const GS = 0.25
const GMAX = 2048
const G = { n: 0, x: new Float32Array(GMAX), z: new Float32Array(GMAX), v: new Float32Array(GMAX), len: 0, at: 0, y: 0 }

/** Back to waiting: `wait` seconds of walking near the run before the next one (drawn from 100–160 s if not given). */
export function resetRider(wait?: number, rand: () => number = Math.random): void {
  rider.phase = 'wait'
  rider.wait = wait ?? (SCHEDULED ? between(RIDER.waitMin, RIDER.waitMax, rand) : Infinity)
  rider.leaving = false
  rider.alpha = 0
  moving = false
}

/** Sets one off from the top now, whatever is left of the wait (the wait's end, `&rider=1` in dev, the dev hook). */
export function startRider(rand: () => number = Math.random): void {
  rider.phase = 'ride'
  rider.leaving = false
  rider.alpha = 0
  rider.finish = null
  rider.cap = between(RIDER.capMin, RIDER.capMax, rand)
  tune = { ...tuningFor(2), vCap: rider.cap }
  stepper.reset(0, 0)
  stepper.cur.v = tune.push
  moving = true
  placeRide()
}

/**
 * One frame of the memory rider (`dt` s). `near`: the local player is within RIDER.near m of the run (`nearRun`);
 * `walking`: they are on foot, no activity running. Returns whether it shows this frame.
 */
export function stepRider(dt: number, near: boolean, walking: boolean, rand: () => number = Math.random): boolean {
  dt = Math.min(Math.max(dt, 0), 0.1)
  if (rider.phase === 'wait') {
    if (!walking) return false
    if (near) rider.wait -= dt
    if (rider.wait > 0) return false
    startRider(rand)
  }
  if (!walking) rider.leaving = true
  if (moving && rider.phase === 'ride') {
    const r = stepper.advance(dt, sub)
    placeRide()
    if (r === STEP_FINISH) {
      rider.finish = stepper.cur.t
      beginGlide()
    } else if (r !== STEP_OK) {
      // a crash (the Guide's line has none at these caps: tests/sled/memory-rider.test.ts): it fades where it stopped
      moving = false
      rider.leaving = true
    }
  } else if (moving && rider.phase === 'glide') {
    // a floor of 0.4 m/s, as the ride's glide has, or the last metres (where the speeds go to 0) would never be covered
    G.at = Math.min(G.len, G.at + Math.max(glideV(G.at), 0.4) * dt)
    placeGlide(dt)
    if (G.at >= G.len - 1e-3) {
      moving = false
      rider.leaving = true
    }
  }
  if (rider.leaving) {
    rider.alpha = Math.max(0, rider.alpha - dt / RIDER.fadeOut)
    if (rider.alpha <= 0) {
      resetRider(undefined, rand)
      return false
    }
  } else rider.alpha = Math.min(1, rider.alpha + dt / RIDER.fadeIn)
  return true
}

const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
const F2: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }

/** The drawn snow at course (s, d). */
function surf(s: number, d: number): number {
  frameAt(s, F2)
  return runSurfaceY(s, d, F2.x + F2.rx * d, F2.z + F2.rz * d)
}

/** On the run: the sled between the stepper's last two states, as the ride draws its own. */
function placeRide() {
  const a = stepper.alpha, p = stepper.prev, c = stepper.cur
  const s = p.s + (c.s - p.s) * a, d = p.d + (c.d - p.d) * a, th = p.th + (c.th - p.th) * a
  frameAt(s, F)
  const x = F.x + F.rx * d, z = F.z + F.rz * d
  const cs = Math.cos(th), sn = Math.sin(th)
  rider.x = x
  rider.z = z
  rider.y = runSurfaceY(s, d, x, z)
  rider.yaw = Math.atan2(-(F.tx * cs + F.rx * sn), -(F.tz * cs + F.rz * sn))
  // the snow's tilt under the sled as the ride takes its own (SledActivity's placeRun): along its heading over 1 m,
  // across it over 0.6 m, so both runners sit on the snow through the banks
  rider.pitch = Math.atan2(surf(s + 0.5 * cs, d + 0.5 * sn) - surf(s - 0.5 * cs, d - 0.5 * sn), 1)
  rider.roll = Math.atan2(surf(s - 0.3 * sn, d + 0.3 * cs) - surf(s + 0.3 * sn, d - 0.3 * cs), 0.6)
  rider.s = s
  rider.d = d
  rider.v = p.v + (c.v - p.v) * a
  rider.t = c.t
}

/** From the sled's place and heading at the finish line to the porch, at the glide's speeds (glide.ts). */
function beginGlide() {
  const n = glideLine(rider.x, rider.z, -Math.sin(rider.yaw), -Math.cos(rider.yaw), GS, G.x, G.z)
  if (n < 2) {
    moving = false
    rider.leaving = true
    return
  }
  G.n = n
  G.len = (n - 1) * GS
  G.at = 0
  G.y = rider.y
  glideSpeeds(G.x, G.z, n, GS, stepper.cur.v, G.v)
  rider.phase = 'glide'
}

function glideV(at: number): number {
  const f = Math.min(Math.max(at / GS, 0), G.n - 1)
  const i = Math.min(G.n - 2, Math.floor(f))
  return G.v[i] + (G.v[i + 1] - G.v[i]) * (f - i)
}

/** Along the glide: its place and heading at G.at, settling onto the snow under it. */
function placeGlide(dt: number) {
  const f = Math.min(Math.max(G.at / GS, 0), G.n - 1)
  const i = Math.min(G.n - 2, Math.floor(f)), t = f - i
  const x = G.x[i] + (G.x[i + 1] - G.x[i]) * t, z = G.z[i] + (G.z[i + 1] - G.z[i]) * t
  const a = Math.max(0, i - 2), b = Math.min(G.n - 1, i + 3)
  const hx = G.x[b] - G.x[a], hz = G.z[b] - G.z[a]
  G.y = damp(G.y, glideY(x, z), 14, dt)
  rider.x = x
  rider.z = z
  rider.y = G.y
  if (hx * hx + hz * hz > 1e-6) rider.yaw = Math.atan2(-hx, -hz)
  rider.pitch = damp(rider.pitch, 0, 6, dt)
  rider.roll = damp(rider.roll, 0, 6, dt)
}

let PTS: Float64Array | null = null

/** Is world (x, z) within RIDER.near m of the run (its centreline, a point every 10 m)? */
export function nearRun(x: number, z: number): boolean {
  if (!PTS) {
    const n = Math.ceil(RUN_LEN / 10) + 1
    PTS = new Float64Array(n * 2)
    for (let i = 0; i < n; i++) {
      frameAt(Math.min(i * 10, RUN_LEN), F)
      PTS[i * 2] = F.x
      PTS[i * 2 + 1] = F.z
    }
  }
  const r2 = RIDER.near * RIDER.near
  for (let i = 0; i < PTS.length; i += 2) {
    const dx = PTS[i] - x, dz = PTS[i + 1] - z
    if (dx * dx + dz * dz <= r2) return true
  }
  return false
}

resetRider(q?.get('rider') === '1' ? 0 : undefined)
