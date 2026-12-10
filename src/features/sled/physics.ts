/**
 * The sled's physics (sled.md §3.2, §3.6–§3.7, §9 "Sled internals"): one fixed 1/120 s step of the course-frame state,
 * collision with the run's edges and obstacles, the autopilot behind the Guide, and the bots. Pure and
 * allocation-free, so the activity, the tests and `scripts/sled-sim.ts` (plain `node`) all run this same code.
 *
 * State lives in the course frame (run.ts): s along the run, d across it (+ right), θ the heading against the
 * tangent (+ right), v the speed, u the ramped steer.
 */
import {
  FINISH_S,
  OBSTACLES,
  SHOULDER,
  curvatureAt,
  frameAt,
  gradeAt,
  halfWidth,
  midS,
  obstacleWorld,
  safeLineD,
  type ObstacleKind,
  type RunFrame,
} from '../../world/sectors/mill/run.ts'

export const G = 9.81
/** The physics step (s): 120 Hz, whatever the frame rate. */
export const DT = 1 / 120

export interface Tuning {
  /** runner friction */
  mu: number
  /** air drag (1/m) */
  k: number
  /** the soft speed cap: cSoft·(v − vSoft)² above vSoft */
  vSoft: number
  cSoft: number
  /** speed from rest on push-off, the kick, the speed it works below and its cooldown (s) */
  push: number
  kick: number
  kickBelow: number
  kickCd: number
  /** braking (m/s²) and how much sharper the sled turns while braking */
  brake: number
  brakeTurn: number
  /** the runners' self-alignment (1/s), the largest heading (rad), the turn rate cap (rad/s) and lateral accel cap */
  kappa: number
  thMax: number
  wMax: number
  latA: number
  /** speed lost to steering (·|sinθ|·v), drift wide in fast bends, shoulder drag (m/s²) */
  skid: number
  drift: number
  driftA: number
  shoulderDrag: number
  /** the steer ramp (s to full, s back to 0) */
  rampUp: number
  rampDown: number
  /** the sled's hit radius, a change to every obstacle's (never below 0.15) and to the crash line */
  sledR: number
  radiusBonus: number
  edgeBonus: number
  /** an automatic brake holds the speed under this (m/s) */
  vCap: number | null
  /** no crashes at all (the speed floor in the sim) */
  ghost: boolean
}

export const TUNING: Tuning = {
  mu: 0.025,
  k: 0.0032,
  vSoft: 14.5,
  cSoft: 0.15,
  push: 4,
  kick: 1.5,
  kickBelow: 6,
  kickCd: 0.7,
  brake: 6,
  brakeTurn: 1.3,
  kappa: 1.5,
  thMax: 0.61,
  wMax: 1.5,
  latA: 8,
  skid: 0.3,
  drift: 0.25,
  driftA: 4,
  shoulderDrag: 3,
  rampUp: 0.18,
  rampDown: 0.12,
  sledR: 0.4,
  radiusBonus: 0,
  edgeBonus: 0,
  vCap: null,
  ghost: false,
}
/** The easier run (assist 1): 12 m/s cap, obstacles 0.25 m smaller, the crash line 1.5 m further out. */
export const EASIER: Partial<Tuning> = { vCap: 12, radiusBonus: -0.25, edgeBonus: 1.5 }
/** The Guide (assist 2) brakes to stay under 11 m/s; the autopilot steers. In game it keeps the easier run's margins. */
export const GUIDE: Partial<Tuning> = { vCap: 11 }

export type Assist = 0 | 1 | 2
export function tuningFor(assist: Assist): Tuning {
  return assist === 2 ? { ...TUNING, ...EASIER, ...GUIDE } : assist === 1 ? { ...TUNING, ...EASIER } : TUNING
}

export interface SledState {
  s: number
  d: number
  th: number
  v: number
  u: number
  /** run time (s), counted in steps */
  t: number
  kickCd: number
  /** the furthest s this run reached (the colour's progress never goes back) */
  furthest: number
  /** this step's smallest clearance to an obstacle (m; Infinity with none near), and the run's smallest */
  clear: number
  minClear: number
  /** the obstacle index nearest this step (−1 for none) */
  nearIdx: number
}

export function newState(s = 0, d = 0): SledState {
  return { s, d, th: 0, v: 0, u: 0, t: 0, kickCd: 0, furthest: s, clear: Infinity, minClear: Infinity, nearIdx: -1 }
}
export function resetState(st: SledState, s = 0, d = 0): void {
  st.s = s
  st.d = d
  st.th = 0
  st.v = 0
  st.u = 0
  st.t = 0
  st.kickCd = 0
  st.furthest = s
  st.clear = Infinity
  st.minClear = Infinity
  st.nearIdx = -1
}
export function copyState(src: SledState, dst: SledState): void {
  dst.s = src.s
  dst.d = src.d
  dst.th = src.th
  dst.v = src.v
  dst.u = src.u
  dst.t = src.t
  dst.kickCd = src.kickCd
  dst.furthest = src.furthest
  dst.clear = src.clear
  dst.minClear = src.minClear
  dst.nearIdx = src.nearIdx
}

export interface SledInput {
  /** −1 … 1, unramped (the step ramps it) */
  steer: number
  brake: boolean
  /** held: kicks when slow (below kickBelow, on its cooldown) */
  push: boolean
}

export type StepResult = 0 | 1 | 2
export const STEP_OK = 0, STEP_CRASH = 1, STEP_FINISH = 2
export type CrashCause = 'tree' | 'edge' | 'gap' | 'other'
export interface Hit {
  id: string
  cause: CrashCause
  kind: ObstacleKind | 'edge'
  /** the contact point (world x, z), for the snow burst */
  x: number
  z: number
}
export const newHit = (): Hit => ({ id: '', cause: 'other', kind: 'edge', x: 0, z: 0 })

export function causeOf(kind: ObstacleKind | 'edge'): CrashCause {
  return kind === 'edge' ? 'edge' : kind === 'fir' || kind === 'birch' ? 'tree' : kind === 'post' || kind === 'wall' || kind === 'hedge' ? 'gap' : 'other'
}

// The obstacles' world shapes, once: per obstacle the two ends (a circle repeats its centre), its middle s and radius.
const NOB = OBSTACLES.length
const OB = new Float64Array(NOB * 4), OBS = new Float64Array(NOB), OBR = new Float64Array(NOB)
const OBCAP = new Uint8Array(NOB)
{
  const t = [0, 0, 0, 0]
  for (let i = 0; i < NOB; i++) {
    const o = OBSTACLES[i]
    obstacleWorld(o, t)
    OB.set(t, i * 4)
    OBS[i] = midS(o)
    OBR[i] = o.r
    OBCAP[i] = o.s2 === undefined ? 0 : 1
  }
}
/** Obstacles further than this along the run (from their middle) are never tested. */
const WINDOW = 6
const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)

/** The first obstacle whose middle is at or past s (binary search). */
function firstFrom(s: number): number {
  let lo = 0, hi = NOB
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (OBS[m] < s) lo = m + 1
    else hi = m
  }
  return lo
}

/** The world position of the sled at (s, d). */
export function sledXZ(s: number, d: number, out: { x: number; z: number }): void {
  frameAt(s, F)
  out.x = F.x + F.rx * d
  out.z = F.z + F.rz * d
}

const P = { x: 0, z: 0 }
/**
 * One step: steer ramp, heading, speed, kick, lateral and along-run motion, then the crash line, the obstacles and the
 * finish. Returns STEP_OK, STEP_CRASH (with `hit` filled in) or STEP_FINISH. Mirrors the design sim line for line.
 */
export function step(st: SledState, inp: SledInput, tune: Tuning, dt: number, hit: Hit): StepResult {
  const tgt = clamp(inp.steer, -1, 1)
  const rate = Math.abs(tgt) > Math.abs(st.u) ? 1 / tune.rampUp : 1 / tune.rampDown
  st.u += clamp(tgt - st.u, -rate * dt, rate * dt)
  const v0 = st.v
  const braking = inp.brake || (tune.vCap !== null && v0 > tune.vCap)
  const w = Math.min(tune.wMax, tune.latA / Math.max(v0, 0.1)) * (braking ? tune.brakeTurn : 1)
  st.th = clamp(st.th + (st.u * w - tune.kappa * st.th) * dt, -tune.thMax, tune.thMax)
  const c = curvatureAt(st.s)
  const drift = -Math.sign(c) * tune.drift * Math.max(0, v0 * v0 * Math.abs(c) - tune.driftA)
  const half = halfWidth(st.s)
  const onShoulder = Math.abs(st.d) > half
  const a =
    G * gradeAt(st.s) * Math.cos(st.th) -
    tune.mu * G -
    tune.k * v0 * v0 -
    (v0 > tune.vSoft ? tune.cSoft * (v0 - tune.vSoft) ** 2 : 0) -
    tune.skid * Math.abs(Math.sin(st.th)) * v0 -
    (braking ? tune.brake : 0) -
    (onShoulder ? tune.shoulderDrag : 0)
  let v = Math.max(0, v0 + a * dt)
  st.kickCd -= dt
  if (inp.push && v < tune.kickBelow && st.kickCd <= 0) {
    v += tune.kick
    st.kickCd = tune.kickCd
  }
  st.v = v
  st.d += (v * Math.sin(st.th) + drift) * dt
  st.s += ((v * Math.cos(st.th)) / (1 - c * st.d)) * dt
  st.t += dt
  if (st.s > st.furthest) st.furthest = st.s

  sledXZ(st.s, st.d, P)
  if (Math.abs(st.d) > half + SHOULDER + tune.edgeBonus && !tune.ghost) {
    hit.id = 'edge'
    hit.kind = 'edge'
    hit.cause = 'edge'
    hit.x = P.x
    hit.z = P.z
    return STEP_CRASH
  }
  // obstacles within the window: circles and capsules in world x/z
  let best = Infinity, bi = -1, cx = 0, cz = 0
  for (let i = firstFrom(st.s - WINDOW); i < NOB && OBS[i] <= st.s + WINDOW; i++) {
    const r = Math.max(0.15, OBR[i] + tune.radiusBonus) + tune.sledR
    const ax = OB[i * 4], az = OB[i * 4 + 1]
    let qx = ax, qz = az
    if (OBCAP[i]) {
      const bx = OB[i * 4 + 2] - ax, bz = OB[i * 4 + 3] - az
      const t = clamp(((P.x - ax) * bx + (P.z - az) * bz) / (bx * bx + bz * bz), 0, 1)
      qx = ax + bx * t
      qz = az + bz * t
    }
    const dist = Math.hypot(P.x - qx, P.z - qz) - r
    if (dist < best) {
      best = dist
      bi = i
      cx = qx
      cz = qz
    }
  }
  st.clear = best
  st.nearIdx = bi
  if (best < st.minClear) st.minClear = best
  if (best < 0 && !tune.ghost) {
    const o = OBSTACLES[bi]
    hit.id = o.id
    hit.kind = o.kind
    hit.cause = causeOf(o.kind)
    hit.x = cx
    hit.z = cz
    return STEP_CRASH
  }
  return st.s >= FINISH_S ? STEP_FINISH : STEP_OK
}

/**
 * The autopilot's steer command (sled.md §3.7): aim along the safe line `preview`·v ahead, plus a pull back onto it,
 * as a heading target θ*; command the heading toward it with feed-forward against the self-alignment.
 */
export function autopilot(st: SledState, tune: Tuning, preview = 0.4, gain = 6): number {
  const pre = st.s + preview * st.v
  const slope = (safeLineD(pre + 1) - safeLineD(pre - 1)) / 2
  const e = safeLineD(st.s) - st.d
  const thStar = clamp(Math.atan(slope) + Math.atan((3.5 * e) / Math.max(st.v, 2)), -0.6, 0.6)
  const w = Math.min(tune.wMax, tune.latA / Math.max(st.v, 0.1))
  return clamp(gain * (thStar - st.th) + (tune.kappa * thStar) / w, -1, 1)
}

/**
 * The crash timeline (sled.md §3.6): the impact (the sled stops, snow bursts) for 0.15 s, then runTransition's fade to
 * white 0.25 s, the hold 0.35 s (caption "Back to the top"; the state resets and the grade snaps to grey here), and
 * the fade in 0.35 s, ready at the top.
 */
export const CRASH_T = { impact: 0.15, fadeOut: 0.25, hold: 0.35, fadeIn: 0.35 } as const
export const CRASH_TOTAL = CRASH_T.impact + CRASH_T.fadeOut + CRASH_T.hold + CRASH_T.fadeIn
export type CrashPhase = 'impact' | 'fadeOut' | 'hold' | 'fadeIn' | 'ready'
/** Where a crash's timeline is, `t` seconds after the impact. */
export function crashPhase(t: number): CrashPhase {
  let e = CRASH_T.impact
  if (t < e) return 'impact'
  if (t < (e += CRASH_T.fadeOut)) return 'fadeOut'
  if (t < (e += CRASH_T.hold)) return 'hold'
  if (t < (e += CRASH_T.fadeIn) - 1e-9) return 'fadeIn'
  return 'ready'
}

// ---------------------------------------------------------------------------------------------------------------------
// Bots: the sim's riders, also behind `&bot=` in dev builds. Each one is evaluated every step.

export type BotKind = 'guide' | 'auto' | 'keys' | 'straight'
export interface BotOptions {
  /** the keyboard rider's reaction time (s) */
  delay?: number
  /** the keyboard rider allows for its own reaction time: it decides from where the sled will be when the key lands */
  anticipate?: boolean
}
export interface Bot {
  kind: BotKind
  delay: number
  anticipate: boolean
  /** the keyboard rider's reaction delay, as a ring of past commands */
  ring: Float64Array
  at: number
  filled: number
  pred: SledState
}
export function makeBot(kind: BotKind, opts: BotOptions = {}): Bot {
  const delay = opts.delay ?? 0.25
  const n = kind === 'keys' ? Math.round(delay / DT) : 0
  return { kind, delay, anticipate: !!opts.anticipate, ring: new Float64Array(n), at: 0, filled: 0, pred: newState() }
}
/**
 * The bot's input for this step.
 * - guide and auto run the autopilot (the Guide's 11 m/s cap is in its tuning);
 * - keys is the keyboard-style rider of sled.md §12: on/off steering, gain 2.5, preview 0.35·v and a reaction delay.
 *   It lets go of the key while the command is within ±0.5 (holding through ±0.25 oscillates into birch cluster 4).
 *   With `anticipate` it decides from its state carried forward by the delay, as people allow for their own reaction;
 *   the purely reactive rider with 0.4 s of lag oscillates into the first birches even on the easier run;
 * - straight never steers and never kicks.
 */
export function botInput(bot: Bot, st: SledState, tune: Tuning, out: SledInput): SledInput {
  out.brake = false
  out.push = bot.kind !== 'straight'
  if (bot.kind === 'straight') {
    out.steer = 0
    return out
  }
  if (bot.kind !== 'keys') {
    out.steer = autopilot(st, tune)
    return out
  }
  let src = st
  if (bot.anticipate) {
    const p = bot.pred, dl = bot.delay
    copyState(st, p)
    const w = Math.min(tune.wMax, tune.latA / Math.max(st.v, 0.1))
    p.th = st.th + (st.u * w - tune.kappa * st.th) * dl
    p.d = st.d + st.v * Math.sin(st.th) * dl
    p.s = st.s + st.v * dl
    src = p
  }
  const raw = autopilot(src, tune, 0.35, 2.5)
  const cmd = raw > 0.5 ? 1 : raw < -0.5 ? -1 : 0
  const n = bot.ring.length
  if (n === 0) {
    out.steer = cmd
    return out
  }
  out.steer = bot.filled >= n ? bot.ring[bot.at] : 0
  bot.ring[bot.at] = cmd
  bot.at = (bot.at + 1) % n
  bot.filled++
  return out
}

/**
 * The fixed-step accumulator `update()` uses: it runs the whole steps a frame covers (frame dt capped at 1/15 s, at
 * most 8 steps; a longer frame drops the excess) and keeps the state before the last step, so the drawn pose can be
 * interpolated between the two by `alpha`. It stops stepping at a crash or the finish and forgets the remainder.
 */
export class SledStepper {
  readonly cur: SledState
  readonly prev: SledState
  acc = 0
  constructor(s = 0, d = 0) {
    this.cur = newState(s, d)
    this.prev = newState(s, d)
  }
  /** Runs this frame's steps; `sub` performs one and returns its result. Returns the first non-OK result, or OK. */
  advance(frameDt: number, sub: (st: SledState) => StepResult): StepResult {
    this.acc += frameDt > 0 ? Math.min(frameDt, 1 / 15) : 0
    let n = 0
    while (this.acc >= DT * (1 - 1e-9) && n < 8) {
      copyState(this.cur, this.prev)
      this.acc -= DT
      n++
      const r = sub(this.cur)
      if (r !== STEP_OK) {
        this.acc = 0
        return r
      }
    }
    if (this.acc >= DT) this.acc %= DT
    if (this.acc < 0) this.acc = 0
    return STEP_OK
  }
  /** The leftover fraction of a step (0 … 1): draw lerp(prev, cur, alpha). */
  get alpha(): number {
    return Math.min(1, this.acc / DT)
  }
  /** Back to (s, d) at rest; both states match, so nothing is interpolated across the jump. */
  reset(s = 0, d = 0): void {
    resetState(this.cur, s, d)
    resetState(this.prev, s, d)
    this.acc = 0
  }
}
