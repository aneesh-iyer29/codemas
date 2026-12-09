/**
 * Motion maths for activities' own integrators (FEATURES.md §2.15): a fixed-step substepper, frame-rate independent
 * damping and springs, a steering ramp, angle wrapping and dead reckoning. Pure module: no React, no DOM, no three.
 * Nothing here allocates.
 */

/**
 * A fixed-step integrator: `step(dt, f)` runs `f(h)` once per whole step of `1 / hz` s that `dt` (plus the remainder
 * carried from before) covers, so a sim gives the same result at 30, 60 and 120 frames a second. A long frame runs at
 * most `maxSteps` steps (default: enough for the framework's 1/15 s cap) and drops the rest rather than spiral.
 */
export class Substepper {
  /** The step, in seconds. */
  readonly h: number
  readonly maxSteps: number
  private acc = 0
  constructor(hz: number, maxSteps = Math.max(1, Math.ceil(hz / 15))) {
    this.h = 1 / hz
    this.maxSteps = maxSteps
  }
  /** Runs the whole steps `dt` covers. Returns the leftover fraction of a step (0 ≤ α < 1), to interpolate a pose by. */
  step(dt: number, f: (h: number) => void): number {
    this.acc += dt > 0 ? dt : 0
    let n = 0
    while (this.acc >= this.h && n < this.maxSteps) {
      f(this.h)
      this.acc -= this.h
      n++
    }
    if (this.acc >= this.h) this.acc %= this.h // a frame too long to catch up: drop the excess
    return this.acc / this.h
  }
  /** Forgets the carried remainder (after a teleport or a pause). */
  reset(): void {
    this.acc = 0
  }
}

/** Moves `cur` toward `target` by exponential decay at rate `lambda` (1/s): the same path at any frame rate. */
export function damp(cur: number, target: number, lambda: number, dt: number): number {
  return target + (cur - target) * Math.exp(-lambda * dt)
}

/**
 * A critically damped spring toward `target` with natural frequency `omega` (rad/s; it settles in about 4 / omega s).
 * Updates `state.x` and `state.v` in place and returns the new x. Stable at any dt.
 */
export function springDamp(state: { x: number; v: number }, target: number, omega: number, dt: number): number {
  const k = omega * dt
  const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k)
  const change = state.x - target
  const temp = (state.v + omega * change) * dt
  state.v = (state.v - omega * temp) * decay
  state.x = target + (change + temp) * decay
  return state.x
}

/**
 * Steering that ramps: moves `cur` toward `input` at `up` per second while building toward it, and at `down` per second
 * while easing off or coming back through zero (a reversal returns at `down`, then builds at `up`).
 */
export function steerRamp(cur: number, input: number, up: number, down: number, dt: number): number {
  const building = input !== 0 && (cur === 0 || Math.sign(input) === Math.sign(cur)) && Math.abs(input) > Math.abs(cur)
  const step = (building ? up : down) * dt
  const d = input - cur
  return Math.abs(d) <= step ? input : cur + Math.sign(d) * step
}

const TAU = Math.PI * 2
/** An angle in radians, wrapped to [−π, π). */
export function wrapAngle(a: number): number {
  return a - TAU * Math.floor((a + Math.PI) / TAU)
}

type Vec3In = { x: number; y: number; z: number } | readonly [number, number, number]
const cx = (v: Vec3In) => ('x' in v ? v.x : v[0])
const cy = (v: Vec3In) => ('x' in v ? v.y : v[1])
const cz = (v: Vec3In) => ('x' in v ? v.z : v[2])
/** How fast an overdue estimate eases to a stop (s), as remotes do in Players.tsx. */
const STOP_TAU = 0.25

/**
 * Where something last seen at `p` moving at `v` is now, `age` s later: straight on for up to `max` s, then easing to a
 * stop (it never runs away while packets are late). `p` and `v` may be vectors or `[x, y, z]`. Writes and returns `out`.
 */
export function deadReckon<T extends { x: number; y: number; z: number }>(out: T, p: Vec3In, v: Vec3In, age: number, max: number): T {
  const a = age > 0 ? age : 0
  const t = a <= max ? a : max + STOP_TAU * (1 - Math.exp(-(a - max) / STOP_TAU))
  out.x = cx(p) + cx(v) * t
  out.y = cy(p) + cy(v) * t
  out.z = cz(p) + cz(v) * t
  return out
}
