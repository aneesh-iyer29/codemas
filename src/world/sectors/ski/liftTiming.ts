/**
 * The Pine Peak Express's timing (ski.md §3.10), from the shared world clock so every client sees the same chair:
 * a detachable lift whose chairs run at 5 m/s on the line and 1 m/s through the stations (8 m ramps between), 32
 * of them round the loop. τ(s) = ∫ds/v over the loop is tabulated; chair i at world time T sits where
 * τ = (T + i·τLen/32) mod τLen. Riders board at the yellow line (x 334.9) and step off at x 533.5, about 47 s
 * later; nobody rides round a bullwheel. Pure: node tests it (tests/ski/liftTiming.test.ts).
 */
import { groundHeight } from '../../shape'
import { LIFT } from '../biomes/ski'
import { expressRope, sampleLoop } from './rope'

export const LIFT_TIMING = {
  /** rope speed on the line, speed through the stations (m/s), ramp length (m) */
  rope: 5,
  station: 1,
  ramp: 8,
  count: 32,
  /** the base station from x 338 round the bullwheel, the summit's from x 531 round its wheel */
  baseX: 338,
  summitX: 531,
  /** where riders board (the yellow line) and step off (over the unload ramp), on the up line */
  loadX: 334.9,
  unloadX: 533.5,
  /**
   * the seat's top in the chair's own frame (structures.ts chairParts; Lifts.tsx draws that frame 0.05 m over the rope
   * point), and the two riders' places across it (it is 1.42 m wide)
   */
  seatY: -2.9,
  seatZ: 0.36,
  slots: [-0.36, 0.36],
} as const

const N = 512
let lut: { len: number; tauLen: number; tau: Float64Array; sLoad: number; sUnload: number; tLoad: number; tUnload: number; tClear: number } | null = null

/** Arc length on the up line (the loop's first stretch, x increasing) where it reaches world x. */
function upS(x: number) {
  const { loop, up } = expressRope()
  let s = 0
  for (let i = 0; i < up.length - 1; i++) {
    const a = up[i], b = up[i + 1]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (x <= b[0]) return s + (l * (x - a[0])) / (b[0] - a[0])
    s += l
  }
  return Math.min(s, loop.len)
}
/** Arc length on the down line (after the summit turn, x decreasing) where it reaches world x. */
function downS(x: number) {
  const { loop, down } = expressRope()
  const pts = loop.pts, cum = loop.cum
  // the down line starts at the loop vertex equal to down[0]
  let k = 0
  for (let i = 0; i < cum.length; i++) {
    if (Math.abs(pts[i * 3] - down[0][0]) < 1e-3 && Math.abs(pts[i * 3 + 2] - down[0][2]) < 1e-3) {
      k = i
      break
    }
  }
  for (let i = k; i < cum.length - 1; i++) {
    const ax = pts[i * 3], bx = pts[(i + 1) * 3]
    if (x >= bx && x <= ax) return cum[i] + ((cum[i + 1] - cum[i]) * (ax - x)) / (ax - bx || 1)
  }
  return cum[cum.length - 1]
}

function table() {
  if (lut) return lut
  const len = expressRope().loop.len
  const T = LIFT_TIMING
  // station stretches in arc length: [start, end] (the base wraps: from its down-line entry to the loop's end, and
  // from the loop's start to its up-line exit)
  const baseOut = upS(T.baseX), summitIn = upS(T.summitX), summitOut = downS(T.summitX), baseIn = downS(T.baseX)
  /** Distance (m) from s to the nearest station stretch (0 inside one). */
  const toStation = (s: number) => {
    if (s <= baseOut || s >= baseIn) return 0
    if (s >= summitIn && s <= summitOut) return 0
    return Math.min(s - baseOut, Math.abs(s - summitIn), Math.abs(s - summitOut), baseIn - s)
  }
  const v = (s: number) => {
    const d = toStation(s)
    return d >= T.ramp ? T.rope : T.station + ((T.rope - T.station) * d) / T.ramp
  }
  // τ at N+1 even steps, integrated finely
  const tau = new Float64Array(N + 1)
  const sub = 16
  for (let i = 0; i < N; i++) {
    let acc = 0
    for (let j = 0; j < sub; j++) {
      const s = ((i + (j + 0.5) / sub) / N) * len
      acc += len / N / sub / v(s)
    }
    tau[i + 1] = tau[i] + acc
  }
  const tauAt = (s: number) => {
    const f = (s / len) * N
    const k = Math.min(N - 1, Math.max(0, Math.floor(f)))
    return tau[k] + (tau[k + 1] - tau[k]) * (f - k)
  }
  const sLoad = upS(T.loadX), sUnload = upS(T.unloadX)
  lut = { len, tauLen: tau[N], tau, sLoad, sUnload, tLoad: tauAt(sLoad), tUnload: tauAt(sUnload), tClear: tauAt(upS(LOAD_ASIDE.clearX)) }
  return lut
}

/** Seconds for a chair to go once round the loop. */
export const liftPeriod = () => table().tauLen
/** Seconds from boarding to stepping off. */
export const rideTime = () => table().tUnload - table().tLoad
/** τ (seconds round the loop from its start) of the boarding and stepping-off points. */
export const loadTau = () => table().tLoad
export const unloadTau = () => table().tUnload

const mod = (a: number, m: number) => ((a % m) + m) % m

/** Chair i's τ at world time T (seconds). */
export function chairTau(i: number, T: number) {
  const L = table()
  return mod(T + (i * L.tauLen) / LIFT_TIMING.count, L.tauLen)
}

/** Arc length along the loop at time-position τ. */
export function sAtTau(tau: number) {
  const L = table()
  const t = mod(tau, L.tauLen)
  let lo = 0, hi = N
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (L.tau[mid] <= t) lo = mid
    else hi = mid
  }
  const f = (t - L.tau[lo]) / (L.tau[hi] - L.tau[lo] || 1)
  return ((lo + f) / N) * L.len
}

/** Chair i's distance along the loop at world time T. */
export const chairS = (i: number, T: number) => sAtTau(chairTau(i, T))

/** Chair i's grip position (out[0..2]) and heading yaw (out[3]) at world time T. */
export function chairPose(i: number, T: number, out: Float32Array | number[]) {
  sampleLoop(expressRope().loop, chairS(i, T), out)
  return out
}

/**
 * The chair a rider waiting at the yellow line will board: the one reaching the load point soonest, at least
 * `lead` seconds from now. Returns its index and the wait in seconds.
 */
export function nextChair(T: number, lead = 0.6) {
  const L = table()
  let best = -1, wait = Infinity
  for (let i = 0; i < LIFT_TIMING.count; i++) {
    const w = mod(L.tLoad - chairTau(i, T), L.tauLen)
    if (w >= lead && w < wait) {
      wait = w
      best = i
    }
  }
  return { chair: best, wait }
}

/** How far through the ride chair i is at time T (0 at boarding, 1 at stepping off; outside 0..1 off the ride). */
export function rideProgress(i: number, T: number) {
  const L = table()
  let d = mod(chairTau(i, T) - L.tLoad, L.tauLen)
  // a hair short of the load point (rounding, at the very moment of boarding) is just before boarding, not a whole
  // loop after it; the hair grows with the clock (T's own rounding outgrows a fixed 1e-9 s by about March 2027)
  if (L.tauLen - d < 8 * Number.EPSILON * Math.max(Math.abs(T), L.tauLen)) d -= L.tauLen
  return d / (L.tUnload - L.tLoad)
}

/** World x of the base bullwheel's centre and the lift line's z (for the lodge's bullwheel spin and the ramp). */
export const LIFT_LINE = { x0: LIFT.x0, x1: LIFT.x1, z: LIFT.z, up: LIFT.z + LIFT.gauge }

/** How far over the rope point Lifts.tsx draws a chair's own frame. */
export const CHAIR_LIFT = 0.05

/**
 * Rider `slot`'s place on chair i at time T: the seat's top under their hips (out[0..2]) and the chair's heading
 * (out[3]: its +Z, the way it travels, is (sin, cos)).
 */
export function seatPose(i: number, slot: number, T: number, out: Float32Array | number[]) {
  chairPose(i, T, out)
  const c = Math.cos(out[3]), s = Math.sin(out[3])
  const lx = LIFT_TIMING.slots[slot] ?? 0, lz = LIFT_TIMING.seatZ
  out[0] += lx * c + lz * s
  out[1] += CHAIR_LIFT + LIFT_TIMING.seatY
  out[2] += -lx * s + lz * c
  return out
}

/**
 * Where riders wait for a chair: on the loading platform (top 0.3) just past the yellow line, on their slot's side of
 * the seat (the chair's local +X is world −Z on the up line), facing up the line. And where "Get off" leaves you
 * before halfway: the platform's exit side (lodge-local (12.1, −1.2)).
 */
export const LOAD_STAND = { x: LIFT_TIMING.loadX + 0.3, y: 0.3, z: (slot: number) => LIFT_LINE.up - (LIFT_TIMING.slots[slot] ?? 0) }
export const PLATFORM_EXIT = { x: 331.2, y: 0.3, z: 12.1 }
/** Skiers step off over the deck heading for Ridge Road's start, at 2.5 m/s (ski-notes open item 4). */
export const UNLOAD_HEADING = { x: 0.35, z: 0.94, v: 2.5 }

/**
 * Until the chair ahead of theirs has passed x 336.3 (it would sweep through them), waiting riders stand beside the
 * yellow line, clear of the seats (z 12.9 for seat 0, 10.8 for seat 1, still on the platform), then step in onto
 * their seat's spot over `stepIn` seconds.
 */
export const LOAD_ASIDE = { clearX: 336.3, z: [12.9, 10.8], stepIn: 0.6 } as const
/** Seconds before a chair reaches the yellow line that the chair ahead of it has passed LOAD_ASIDE.clearX. */
export function stepInLead() {
  const L = table()
  return L.tauLen / LIFT_TIMING.count - (L.tClear - L.tLoad)
}
/** A waiting rider's feet (out[0..2]) and yaw (out[3], facing up the line), `wait` s before their chair comes. */
export function waitStand(slot: number, wait: number, out: Float32Array | number[]) {
  const t = Math.min(1, Math.max(0, (stepInLead() - wait) / LOAD_ASIDE.stepIn))
  const k = t * t * (3 - 2 * t)
  out[0] = LOAD_STAND.x
  out[1] = LOAD_STAND.y
  out[2] = LOAD_STAND.z(slot) * k + (LOAD_ASIDE.z[slot] ?? LOAD_ASIDE.z[0]) * (1 - k)
  out[3] = -Math.PI / 2
  return out
}
/** Seconds until chair c next reaches the yellow line. */
export function untilLoad(c: number, T: number) {
  const L = table()
  return mod(L.tLoad - chairTau(c, T), L.tauLen)
}

/**
 * Where a rider arriving at the top standing still stands (a skip, a window up, Get off past halfway): on the deck
 * beside the chairs' sweep (they carry on round the bullwheel through the seat's place every 3.7 s), the two seats'
 * riders side by side, facing Ridge Road.
 */
export const DECK_STAND = { x: (slot: number) => LIFT_TIMING.unloadX + 0.4 - 0.9 * slot, z: LIFT_LINE.up + 1.2 }

/**
 * Where the rider in seat `slot` of chair c is at world time T (build-ski changes 14 and 15; every client works it out
 * from the clock): 'sit' on the seat while the chair carries them (out[0..2] the seat's top), then 'deck' standing
 * where they stepped off for 6 s while their skis go on, else 'wait' at the yellow line for it (out[0..2] the feet).
 * out[3] is the yaw the avatar faces (it faces (−sin, −cos)).
 */
export function riderPlace(c: number, slot: number, T: number, out: Float32Array | number[]): 'sit' | 'deck' | 'wait' {
  const ride = rideTime()
  const p = rideProgress(c, T)
  if (p >= 0 && p <= 1) {
    seatPose(c, slot, T, out)
    out[3] += Math.PI
    return 'sit'
  }
  if (p > 1 && (p - 1) * ride < 6) {
    seatPose(c, slot, T - (p - 1) * ride, out)
    out[1] = UNLOAD_DECK.world().top
    out[3] = UNLOAD_YAW
    return 'deck'
  }
  waitStand(slot, untilLoad(c, T), out)
  return 'wait'
}
const UNLOAD_YAW = Math.atan2(-UNLOAD_HEADING.x, -UNLOAD_HEADING.z)

/**
 * The summit's unloading deck under the up line, in the summit terminal's frame (local x along the line from the
 * summit wheel, y above the terminal's base at the wheel's ground less 0.35): its top sits about 0.95 m under the
 * arriving seat. `world()` gives its box and top height for the ski surface.
 */
let deckBox: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly top: number } | null = null
export const UNLOAD_DECK = {
  top: 0.84,
  world() {
    if (deckBox) return deckBox
    const base = groundHeight(LIFT.x1, LIFT.z) - 0.35
    return (deckBox = { x0: LIFT.x1 - 8, x1: LIFT.x1 - 1, z0: LIFT.z + LIFT.gauge - 1.6, z1: LIFT.z + LIFT.gauge + 1.6, top: base + UNLOAD_DECK.top })
  },
}
