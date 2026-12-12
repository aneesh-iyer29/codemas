/**
 * The geyser activity's flight, one fixed step at a time (springs.md §3.3–3.6, build-springs.md 1 and 5): the ride on
 * its closed curve, the glide, fold and Land, and a stair vent's hop. Plain numbers in and out, so the activity
 * (geyser.ts) and the tests run the same code. The activity runs it through a 120 Hz Substepper (FlightSim) and slides
 * the body once per frame by what the steps moved; the ride's height comes from the curve, and a push keeps the world
 * clock's time from its t0, so the body holds to the curve every client draws, at any frame rate.
 *
 * Steering (§3.4): the target velocity is the input, turned by the camera, × GLIDE.speed. The velocity moves toward it
 * at GLIDE.accel, or at GLIDE.brake while it points against the input; with no input it fades at GLIDE.drag. From full
 * speed that stops in 3.6 m holding S, or 9 m hands off. From above, the sink eases toward −sink at GLIDE.sinkRate per
 * second (the pop at the apex, from 0); from below it brakes at GLIDE.reopenBrake (a reopen after a fold: 1.1 s and
 * 18 m from −30, or the catch when a fall opens the parasol).
 */
import { Substepper } from '../../activity'
import { GLIDE, HOP, PH, pushVy, pushY, RIDE, type Phase } from './tuning'

export { PH, type Phase }

export interface Flight {
  ph: Phase
  /** Seconds since the push began (ride, hop). */
  tau: number
  /** The push's held speed (m/s) and when its hold ends (s). */
  vs: number
  t2: number
  /** The ground the push started from, and the column's axis (the ride pulls toward it). */
  baseY: number
  ax: number
  az: number
  /** A hop's nudge toward the next ledge, m/s (world x, z). */
  nx: number
  nz: number
  /** Seconds since the parasol opened (its pop, and the 75 s limit). */
  air: number
  /** Feet position and velocity. */
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

export interface FlightInput {
  /** World-space steering (the input turned by the camera's yaw), length ≤ 1. */
  sx: number
  sz: number
  /** Metres to sink per second while gliding: GLIDE.sink in sector 7, GLIDE.sinkOutside elsewhere. */
  sink: number
  /**
   * Metres of air under the feet when the frame began (Infinity when unknown). The steps take off what they descend;
   * in the last 0.3 s above the ground, sideways speed bleeds away so that none carries into the landing.
   */
  clear: number
}

export const blankFlight = (): Flight => ({ ph: PH.glide, tau: 0, vs: 0, t2: 0, baseY: 0, ax: 0, az: 0, nx: 0, nz: 0, air: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })

/** Seconds of the touchdown bleed (build-springs.md 2). */
export const BLEED = 0.3

const toward = (v: number, target: number, maxStep: number) => (v < target ? Math.min(target, v + maxStep) : Math.max(target, v - maxStep))

/** Moves the horizontal velocity toward (tx, tz) by at most `maxStep`. */
function approach(f: Flight, tx: number, tz: number, maxStep: number) {
  const dx = tx - f.vx, dz = tz - f.vz
  const d = Math.hypot(dx, dz)
  if (d <= maxStep || d < 1e-9) {
    f.vx = tx
    f.vz = tz
  } else {
    f.vx += (dx / d) * maxStep
    f.vz += (dz / d) * maxStep
  }
}

/** The glide's and the fold's steering: toward input × speed at `accel` (`brake` against the input), else fading at `drag`. */
function steer(f: Flight, i: FlightInput, speed: number, accel: number, brake: number, drag: number, h: number) {
  const m = Math.hypot(i.sx, i.sz)
  if (m < 0.05) return approach(f, 0, 0, drag * h)
  const against = f.vx * i.sx + f.vz * i.sz < 0
  approach(f, i.sx * speed, i.sz * speed, (against ? brake : accel) * h)
}

/** Starts the glide at the apex (or wherever a start puts it): the parasol pops. */
export function openParasol(f: Flight) {
  f.ph = PH.glide
  f.air = 0
}

/** One fixed step of `h` seconds. */
export function step(f: Flight, i: FlightInput, h: number): void {
  if (f.ph === PH.ride || f.ph === PH.hop) {
    f.tau += h
    const y = f.baseY + pushY(f.tau, f.vs, f.t2)
    f.vy = pushVy(f.tau, f.vs, f.t2)
    const reach = f.ph === PH.ride ? RIDE.steer : HOP.steer
    approach(f, f.nx + i.sx * reach, f.nz + i.sz * reach, RIDE.steerAccel * h)
    // inside the column (until the push ends at its drawn top) the spray pulls you toward its axis at 2/s
    const inside = f.ph === PH.ride && f.tau < f.t2
    const px = inside ? (f.ax - f.x) * RIDE.axisPull : 0
    const pz = inside ? (f.az - f.z) * RIDE.axisPull : 0
    i.clear += y - f.y
    f.x += (f.vx + px) * h
    f.z += (f.vz + pz) * h
    f.y = y
    if (f.vy <= 0) openParasol(f)
    return
  }
  f.air += h
  if ((f.ph === PH.glide || f.ph === PH.fold) && f.air >= GLIDE.maxTime) f.ph = PH.land
  if (f.ph === PH.glide) {
    const target = -i.sink
    if (f.vy < target) f.vy = Math.min(target, f.vy + GLIDE.reopenBrake * h)
    else f.vy = target + (f.vy - target) * Math.exp(-GLIDE.sinkRate * h)
    steer(f, i, GLIDE.speed, GLIDE.accel, GLIDE.brake, GLIDE.drag, h)
  } else if (f.ph === PH.fold) {
    f.vy = Math.max(-GLIDE.foldMax, f.vy - GLIDE.foldG * h)
    steer(f, i, GLIDE.speed, GLIDE.foldSteer, GLIDE.foldSteer, GLIDE.foldDrag, h)
  } else {
    f.vy = toward(f.vy, -GLIDE.landVy, GLIDE.foldG * h)
    approach(f, 0, 0, GLIDE.landDrag * h)
  }
  // the touchdown bleed: sideways speed shrinks with the time left to the ground, to none at touchdown
  if (f.vy < 0 && i.clear < Infinity) {
    const tg = i.clear / -f.vy
    if (tg < BLEED) {
      const k = tg > h ? (tg - h) / tg : 0
      f.vx *= k
      f.vz *= k
    }
  }
  f.x += f.vx * h
  f.y += f.vy * h
  f.z += f.vz * h
  i.clear += f.vy * h
}

/** The fixed step, s. */
export const STEP = 1 / 120
/** The most a push catches up in one frame, s (a long hitch fast-forwards over a few frames). */
export const CATCH_UP = 0.5

/** The flight through a 120 Hz Substepper: what the activity runs once per frame. */
export class FlightSim {
  readonly f: Flight = blankFlight()
  readonly sub = new Substepper(120)
  /** Fixed steps run so far. */
  steps = 0
  private inp: FlightInput = { sx: 0, sz: 0, sink: GLIDE.sink, clear: Infinity }
  private readonly one = (h: number) => {
    step(this.f, this.inp, h)
    this.steps++
  }
  /**
   * Runs the whole steps `dt` covers (the leftover carries to the next frame); returns how many. During a push, `tau`
   * (seconds since it began, by the world clock) sets the frame's time instead: whole steps up to it, CATCH_UP s at most,
   * none while the clock is behind. So a long frame never leaves the climb below the curve every client draws from the
   * push's t0, and a clock stepped back holds it still rather than running it backwards.
   */
  frame(dt: number, i: FlightInput, tau?: number): number {
    this.inp = i
    const n0 = this.steps
    const f = this.f
    if (tau !== undefined && (f.ph === PH.ride || f.ph === PH.hop)) {
      const n = Math.min(Math.round(CATCH_UP / STEP), Math.max(0, Math.floor((tau - f.tau) / STEP + 1e-6)))
      // past the apex inside these steps, the rest of them glide
      for (let k = 0; k < n; k++) this.one(STEP)
      this.sub.reset()
      return this.steps - n0
    }
    this.sub.step(dt, this.one)
    return this.steps - n0
  }
  reset() {
    this.sub.reset()
    this.steps = 0
  }
}
