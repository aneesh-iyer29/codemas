/**
 * The springs' tuning (springs.md §3.13) and the closed forms every client shares: the ascent and hop curves (§3.3,
 * §3.6) and the glide's reach (§3.4). The geyser's schedule lives with the sector (`schedule.ts`), so the world draws
 * the eruption without this feature; it is re-exported here.
 *
 * The push curves: vy climbs at RIDE.accel to vs and holds there until the push ends, then the spray's lighter gravity
 * (RIDE.g) takes over. A ride's push ends when the feet pass the column top (vent ground + 18.5 m), or the drawn top of
 * a column already falling (a late launch: `rideHoldEndAt`), a hop's after HOP.push seconds. Heights are the feet's,
 * above the ground the push started from.
 *   - Ride, s = 1: a 0.25 s ramp (2.5 m), the column top at 1.05 s, the apex 32.79 m at 2.479 s (18.5 + 20²/28; the
 *     design's 32.9 is a rounding slip).
 *   - Ride, s = 0.85: the apex 28.82 m at 2.409 s (design: 28.9, 2.42). Launched at T 5.9, the column falls under it:
 *     the push ends near 14.9 m and the apex is about 25 m.
 *   - Hop: the apex 11.88 m at 1.421 s (design: 11.9, 1.43).
 */
import { GEYSER, blankGeyserState, geyserState, geyserT } from '../../world/sectors/springs/schedule'

export { GEYSER, geyserState, geyserT, blankGeyserState, type GeyserState, type GeyserPhase } from '../../world/sectors/springs/schedule'

/** ride, glide, fold, land, hop: the geyser's flight phases, which are also its presence `ph` codes (build-springs.md 3). */
export const PH = { ride: 0, glide: 1, fold: 2, land: 3, hop: 4 } as const
export type Phase = (typeof PH)[keyof typeof PH]

export const RIDE = { accel: 80, g: 14, vs: 20, late: GEYSER.late, axisPull: 2, steer: 2, steerAccel: 6, fov: 86, shake: 0.015 }
export const HOP = { hold: 1.0, radius: 1.1, vs: 15, push: 0.35, nudge: 2.5, steer: 4 }
export const GLIDE = {
  sink: 2.0,
  sinkOutside: 3.2,
  sinkRate: 4,
  speed: 8.5,
  accel: 7,
  brake: 10,
  drag: 4,
  pop: 0.35,
  foldG: 26,
  foldMax: 30,
  foldDrag: 1,
  foldSteer: 3,
  reopenBrake: 25,
  landVy: 12,
  landDrag: 6,
  autoVy: -8,
  autoClear: 3.5,
  maxTime: 75,
  fov: 80,
  roll: 0.14,
  pitch: 0.1,
  stuckTime: 1.5,
}
export const ASSIST = { range: 3, accel: 3, damp: 2, touchRange: 4, touchAccel: 5 }
export const SOAK = {
  enter: 1.6,
  dy: 1.2,
  eye: 0.29,
  hips: 0.55,
  yawRange: 1.83,
  pitchMin: -0.6,
  pitchMax: 0.9,
  easeIn: 0.6,
  easeOut: 0.5,
  bob: 0.015,
  bobHz: 0.2,
  warmAfter: 20,
  warmFor: 180,
  farExit: 4,
}
export const MONKEYS = { arrive: [5, 16, 35], perSeat: 3, perPool: 6, total: 10, walk: 0.9, slide: 0.6, leanAt: 60, stay: 8, minSeatGap: 0.9 }

/** When a push's hold ends: a ride's at the column top, a hop's after HOP.push s. */
export function rideHoldEnd(s: number): number {
  const vs = RIDE.vs * s
  const t1 = vs / RIDE.accel
  const y1 = (vs * vs) / (2 * RIDE.accel)
  return t1 + Math.max(0, GEYSER.column - y1) / vs
}

const colState = blankGeyserState()
/** The drawn column's top (m above the vent's ground) at T, counted full while it rises through the burst. */
function columnTop(T: number): number {
  const st = geyserState(geyserT(T), colState)
  return st.phase === 'burst' ? GEYSER.column : GEYSER.column * st.h
}
const holdCache = new Map<number, number>()

/**
 * When a ride launched at T0 (s into the geyser's cycle) stops being pushed: at the column's full top
 * (`rideHoldEnd`), or sooner where the feet reach the drawn top of a column that is flickering or falling (a launch
 * late in the window), so you never ride on above the spray you can see. A function of (s, T0) alone, so every client
 * draws a rider's climb from its `t0` the same way. A launch outside the window (a dev start) holds to the full top.
 */
export function rideHoldEndAt(s: number, T0: number): number {
  const end = rideHoldEnd(s)
  const T = geyserT(T0)
  // launched outside the window (only a dev start does that): the full column
  if (T >= GEYSER.fullUntil) return end
  const key = Math.round(T * 1e4) * 1000 + Math.round(s * 100)
  const hit = holdCache.get(key)
  if (hit !== undefined) return hit
  const vs = RIDE.vs * s
  const over = (tau: number) => pushY(tau, vs, end) >= columnTop(T + tau)
  // a coarse scan, then halving the first bracket where the feet pass the top
  let t = end
  const dt = 1 / 60
  for (let a = 0; a < end; a += dt) {
    const b = Math.min(end, a + dt)
    if (!over(b)) continue
    let lo = a
    let hi = b
    if (over(lo)) hi = lo
    else
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) / 2
        if (over(m)) hi = m
        else lo = m
      }
    t = hi
    break
  }
  if (holdCache.size > 64) holdCache.clear()
  holdCache.set(key, t)
  return t
}
export const hopHoldEnd = (): number => Math.max(HOP.vs / RIDE.accel, HOP.push)

/** Feet height above the push's start, τ seconds in (`vs` the held speed, `t2` when the hold ends). */
export function pushY(tau: number, vs: number, t2: number): number {
  if (tau <= 0) return 0
  const a = RIDE.accel, g = RIDE.g
  const t1 = Math.min(vs / a, t2)
  if (tau < t1) return 0.5 * a * tau * tau
  const y1 = 0.5 * a * t1 * t1
  const v1 = a * t1
  if (tau < t2) return y1 + v1 * (tau - t1)
  const y2 = y1 + v1 * (t2 - t1)
  const u = tau - t2
  return y2 + v1 * u - 0.5 * g * u * u
}
/** The push's vy at τ (negative past the apex: it keeps falling at RIDE.g). */
export function pushVy(tau: number, vs: number, t2: number): number {
  if (tau <= 0) return 0
  const a = RIDE.accel, g = RIDE.g
  const t1 = Math.min(vs / a, t2)
  if (tau < t1) return a * tau
  const v1 = a * t1
  if (tau < t2) return v1
  return v1 - g * (tau - t2)
}
/** The push's apex: seconds in and height. */
export function pushApex(vs: number, t2: number): { t: number; y: number } {
  const t1 = Math.min(vs / RIDE.accel, t2)
  const v1 = RIDE.accel * t1
  const t = t2 + v1 / RIDE.g
  return { t, y: pushY(t, vs, t2) }
}

/**
 * The Great Geyser's ascent: feet height above the vent's ground, τ s after launch at strength s (1 or 0.85), the push
 * held until `t2` (the column top; `rideHoldEndAt(s, T0)` for a launch at a known moment).
 */
export const ascentY = (tau: number, s = 1, t2 = rideHoldEnd(s)): number => pushY(tau, RIDE.vs * s, t2)
export const ascentVy = (tau: number, s = 1, t2 = rideHoldEnd(s)): number => pushVy(tau, RIDE.vs * s, t2)
export const ascentApex = (s = 1, t2 = rideHoldEnd(s)) => pushApex(RIDE.vs * s, t2)
/** A stair vent's hop: feet height above the vent, τ s after it fires. */
export const hopY = (tau: number): number => pushY(tau, HOP.vs, hopHoldEnd())
export const hopVy = (tau: number): number => pushVy(tau, HOP.vs, hopHoldEnd())
export const hopApex = () => pushApex(HOP.vs, hopHoldEnd())

/**
 * How far a glide carries from rest at its apex down a drop of `drop` metres, holding one direction: vy eases from 0
 * toward −sink at GLIDE.sinkRate per second (so the drop takes (drop + sink / rate) / sink seconds), and the speed
 * builds to GLIDE.speed at GLIDE.accel. From the Great Geyser's apex (y ≈ 34.6) to y 0: about 143 m in 17.5 s.
 */
export function glideReach(drop: number, sink = GLIDE.sink): { t: number; d: number } {
  const t = (drop + sink / GLIDE.sinkRate) / sink
  const tUp = GLIDE.speed / GLIDE.accel
  const d = t <= tUp ? 0.5 * GLIDE.accel * t * t : GLIDE.speed * t - (GLIDE.speed * GLIDE.speed) / (2 * GLIDE.accel)
  return { t, d }
}
