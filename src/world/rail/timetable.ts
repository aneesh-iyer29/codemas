/**
 * The ring railway's timetable (train.md §3 and §9.2; FEATURES.md §2.13). Four trains run one period of 480 s, each
 * 120 s behind the last, so one leaves Central at every even minute; two more stand parked at Central (trains 4 and 5).
 * Everything is a pure function of t, seconds since EPOCH_MS on the shared world clock (worldTime.ts), and the
 * framework samples that once a frame (`railNow`), so poses, dials and seats in a frame never disagree.
 *
 * Frames: θ, s and d as in route.ts. Car-local: x forward (toward the engine), y up from the rail top, z to the right.
 * (train.md §3.6 writes z to the left; a right-handed frame keeps every car transform a plain yaw and pitch.)
 */
import type * as THREE from 'three'
import { WORLD_EPOCH_MS, worldSec } from '../../lib/worldTime.ts'
import { RAIL_TOP, railPose, ringLength, ringR, sOfTheta, trackPoint } from './route.ts'
import type { RailPose } from './route.ts'
import { CONSIST, CROSSINGS, HEADWAY, PARKED_TRACKS, PERIOD, RAMP, STOPS, TRAINS, VMAX } from './stops.ts'

export { PERIOD, HEADWAY, TRAINS, VMAX, RAMP, DWELL, STOPS, CONSIST, CROSSINGS, HALTS, BRIDGES, DIAMOND, FOOTPATH_CROSSING, PARKED_TRACKS, carCentre, runTime } from './stops.ts'
export type { Stop, StopId } from './stops.ts'
export type { RailPose } from './route.ts'

/** 2026-12-01T00:00Z, an even UTC minute: train k leaves Central at minutes ≡ 2k (mod 8). */
export const EPOCH_MS: number = WORLD_EPOCH_MS
/** Trains standing at Central on tracks 2 and 3: train indices TRAINS and TRAINS + 1. */
export const PARKED = 2

const L = ringLength()
const N = STOPS.length
const mod = (a: number, n: number) => ((a % n) + n) % n

export interface TrainState {
  k: number
  /** arc position of the engine's nose */
  frontS: number
  /** m/s along the line */
  speed: number
  /** STOPS index it stands at, or −1 while running */
  stop: number
  /** the STOPS index it arrives at next (−1 for a parked train) */
  nextStop: number
  /** seconds until it arrives there */
  etaNext: number
  /** seconds until it leaves, while standing (0 while running) */
  dwellLeft: number
}

// ---- the period, as 24 phases from τ = 0 (leaving Central): run to stop 1, dwell, run to stop 2, … dwell at Central --

type Phase = { t0: number; t1: number; run: boolean; stop: number; next: number; s0: number; D: number }
const PHASES: readonly Phase[] = (() => {
  const out: Phase[] = []
  for (let j = 1; j <= N; j++) {
    const from = j - 1, to = j % N
    const t0 = STOPS[from].dep, arr = STOPS[to].arr
    out.push({ t0, t1: arr, run: true, stop: from, next: to, s0: STOPS[from].frontS, D: mod(STOPS[to].frontS - STOPS[from].frontS, L) })
    out.push({ t0: arr, t1: to === 0 ? PERIOD : STOPS[to].dep, run: false, stop: to, next: (to + 1) % N, s0: STOPS[to].frontS, D: 0 })
  }
  return out
})()

function phaseAt(tau: number) {
  let lo = 0, hi = PHASES.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (PHASES[mid].t0 <= tau) lo = mid
    else hi = mid - 1
  }
  return lo
}

const _run = { x: 0, v: 0 }
/** Distance covered and speed u seconds into a run of D metres (train.md §3.2: cosine ramps of RAMP s, cruise at VMAX). */
function runAt(D: number, u: number, out: { x: number; v: number }) {
  const V = D >= VMAX * RAMP ? VMAX : D / RAMP
  const T = D >= VMAX * RAMP ? D / VMAX + RAMP : 2 * RAMP
  const k = RAMP / (2 * Math.PI)
  if (u <= 0) {
    out.x = 0
    out.v = 0
  } else if (u >= T) {
    out.x = D
    out.v = 0
  } else if (u < RAMP) {
    out.x = V * (u / 2 - k * Math.sin((Math.PI * u) / RAMP))
    out.v = (V * (1 - Math.cos((Math.PI * u) / RAMP))) / 2
  } else if (u <= T - RAMP) {
    out.x = (V * RAMP) / 2 + V * (u - RAMP)
    out.v = V
  } else {
    const w = T - u
    out.x = D - V * (w / 2 - k * Math.sin((Math.PI * w) / RAMP))
    out.v = (V * (1 - Math.cos((Math.PI * w) / RAMP))) / 2
  }
  return out
}

/** Where the parked trains' noses stand (centreline s): centred on θ 150 like a train at Central, scaled to their track. */
const S150 = sOfTheta(150)
const parkScale = (d: number) => {
  const r = ringR(150)
  return r / (r + d)
}

/** Train k's state at t (k ≥ TRAINS: the parked trains, standing at Central for good). */
export function trainState(k: number, t: number, out: TrainState): TrainState {
  out.k = k
  if (k >= TRAINS) {
    out.frontS = mod(S150 + (CONSIST.total / 2) * parkScale(PARKED_TRACKS[(k - TRAINS) % PARKED]), L)
    out.speed = 0
    out.stop = 0
    out.nextStop = -1
    out.etaNext = Infinity
    out.dwellLeft = Infinity
    return out
  }
  const tau = mod(t - HEADWAY * k, PERIOD)
  const i = phaseAt(tau)
  const p = PHASES[i]
  out.nextStop = p.next
  if (p.run) {
    runAt(p.D, tau - p.t0, _run)
    out.frontS = mod(p.s0 + _run.x, L)
    out.speed = _run.v
    out.stop = -1
    out.etaNext = p.t1 - tau
    out.dwellLeft = 0
  } else {
    out.frontS = p.s0
    out.speed = 0
    out.stop = p.stop
    out.dwellLeft = p.t1 - tau
    const nextRun = PHASES[(i + 1) % PHASES.length]
    out.etaNext = out.dwellLeft + (nextRun.t1 - nextRun.t0)
  }
  return out
}

/** The next train to arrive at STOPS[stop] at or after t: which, in how many seconds, and when (epoch ms). */
export function nextArrival(stop: number, t: number, out = { k: 0, inSec: 0, atMs: 0 }): { k: number; inSec: number; atMs: number } {
  const a = STOPS[stop].arr
  const inSec = mod(a - t, HEADWAY)
  const at = t + inSec
  out.k = mod(Math.round((at - a) / HEADWAY), TRAINS)
  out.inSec = inSec
  out.atMs = EPOCH_MS + at * 1000
  return out
}

// ---- crossings: closed from 8 s before the front arrives until 2 s after the rear clears (train.md §3.5) ----------

/** When train 0's front passes arc position s, in period seconds. */
function passTime(s: number) {
  for (const p of PHASES) {
    if (!p.run) continue
    const x = mod(s - p.s0, L)
    if (x >= p.D) continue
    let lo = 0, hi = p.t1 - p.t0
    for (let it = 0; it < 50; it++) {
      const mid = (lo + hi) / 2
      if (runAt(p.D, mid, _run).x < x) lo = mid
      else hi = mid
    }
    return p.t0 + (lo + hi) / 2
  }
  return NaN
}

/** @internal Train 0's closed window per crossing (CROSSINGS order), in period seconds: start, and length. Tests and dev. */
export const CROSSING_WINDOWS: readonly { start: number; dur: number }[] = CROSSINGS.map((c) => {
  const start = mod(passTime(c.s) - 8, PERIOD)
  const end = mod(passTime(mod(c.s + CONSIST.total, L)) + 2, PERIOD)
  return { start, dur: mod(end - start, PERIOD) }
})

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/**
 * Crossing `crossing` (CROSSINGS index) at t: `lamps` while it is closed (the renderer alternates the pair at 1.5 Hz),
 * `arm` 0 up … 1 down (lowering over the first 4 s, rising over the last 2 s).
 */
export function crossingPhase(crossing: number, t: number, out = { lamps: false, arm: 0 }): { lamps: boolean; arm: number } {
  const w = CROSSING_WINDOWS[crossing]
  const e = mod(t - w.start, HEADWAY)
  if (e >= w.dur) {
    out.lamps = false
    out.arm = 0
  } else {
    out.lamps = true
    out.arm = Math.min(smooth(e / 4), smooth((w.dur - e) / 2))
  }
  return out
}

// ---- cars -------------------------------------------------------------------------------------------------------

/** How far in from each end of a car its bogie (or axle group) centres sit: engine, tender, coaches. */
export const BOGIE_INSET: readonly number[] = [2.2, 1.2, 1.9, 1.9, 1.9]

const _st: TrainState = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }
const _a: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
const _b: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
const _xz = { x: 0, z: 0 }

function chord(out: RailPose) {
  const dx = _a.x - _b.x, dz = _a.z - _b.z, len = Math.hypot(dx, dz) || 1
  out.x = (_a.x + _b.x) / 2
  out.y = (_a.y + _b.y) / 2
  out.z = (_a.z + _b.z) / 2
  out.yaw = Math.atan2(-dz, dx)
  out.grade = (_a.y - _b.y) / len
  return out
}

/**
 * Car `car` of train k at t (0 engine, 1 tender, 2–4 coaches): the midpoint and heading of its two bogie points, y at
 * the rail top, yaw turning the car's local +x (its front) along the line, grade dy/ds. Trains TRAINS and TRAINS + 1
 * are the parked ones on Central's tracks 2 and 3.
 */
export function carPose(k: number, car: number, t: number, out: RailPose): RailPose {
  const len = CONSIST.length[car], b = BOGIE_INSET[car], front = CONSIST.front[car]
  if (k >= TRAINS) {
    const d = PARKED_TRACKS[(k - TRAINS) % PARKED], f = parkScale(d)
    const centre = S150 + (CONSIST.total / 2 - (front + len / 2)) * f
    const half = (len / 2 - b) * f
    trackPoint(centre + half, d, _xz)
    _a.x = _xz.x
    _a.z = _xz.z
    trackPoint(centre - half, d, _xz)
    _b.x = _xz.x
    _b.z = _xz.z
    _a.y = _b.y = RAIL_TOP // Central's pad is level at 0
    return chord(out)
  }
  const s = trainState(k, t, _st).frontS - front
  railPose(s - b, _a)
  railPose(s - len + b, _b)
  return chord(out)
}

// ---- seats ------------------------------------------------------------------------------------------------------

/**
 * Where riders sit, car-local (x from the car's centre, y up from the rail top, z right). Seats 0–23 are window seats
 * and 24–47 aisle seats: 3 coaches × 4 bays × 2 sides, all facing forward (seat n: coach 2 + ⌊(n mod 24) / 8⌋, bay
 * ⌊(n mod 8) / 2⌋ from the front, left when n is even). 90 is the last coach's rear balcony (standing, facing back), 95
 * the engine's footplate (standing, left of the cab). `rootY` is the avatar root: the 'sit' pose's seat is 0.45 above
 * it and its soles hang 0.23 above it, so the coach floor is at `floorY`; a seated eye is about root + 1.57, which puts
 * a window-seat eye at bed + 2.5 (train.md §3.6).
 */
export const SEATS = {
  window: 24,
  aisle: 24,
  balcony: 90,
  footplate: 95,
  bays: [3.3, 1.1, -1.1, -3.3],
  windowZ: 0.85,
  aisleZ: 0.35,
  floorY: 0.75,
  rootY: 0.52,
  standY: 0.8,
  balconyX: -4.2,
  footplateX: -3.4,
  footplateZ: -0.55,
} as const

/** A seat's car and car-local avatar root; `back` when it faces the rear. */
export function seatLocal(seat: number, out = { car: 2, x: 0, y: 0, z: 0, back: false }) {
  if (seat === SEATS.balcony) {
    out.car = 4
    out.x = SEATS.balconyX
    out.y = SEATS.standY
    out.z = 0
    out.back = true
  } else if (seat === SEATS.footplate) {
    out.car = 0
    out.x = SEATS.footplateX
    out.y = SEATS.standY
    out.z = SEATS.footplateZ
    out.back = false
  } else {
    const n = mod(Math.trunc(seat) || 0, 48), w = n % 24
    out.car = 2 + (w >> 3)
    out.x = SEATS.bays[(w & 7) >> 1]
    out.y = SEATS.rootY
    out.z = (w & 1 ? 1 : -1) * (n < 24 ? SEATS.windowZ : SEATS.aisleZ)
    out.back = false
  }
  return out
}

const _seat = { car: 2, x: 0, y: 0, z: 0, back: false }
const _car: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }

/**
 * A rider's world pose at t: `pos` is the avatar root (the 'sit' pose; standing on the balcony or footplate), `yaw` the
 * avatar's heading (it faces (−sin yaw, 0, −cos yaw), like the player). Allocation-free.
 */
export function seatPose(ref: { train: number; seat: number }, t: number, out: { pos: THREE.Vector3; yaw: number }): void {
  seatLocal(ref.seat, _seat)
  carPose(ref.train, _seat.car, t, _car)
  const c = Math.cos(_car.yaw), s = Math.sin(_car.yaw)
  const g = Math.atan(_car.grade), cg = Math.cos(g), sg = Math.sin(g)
  const lx = _seat.x * cg - _seat.y * sg, ly = _seat.x * sg + _seat.y * cg
  out.pos.set(_car.x + lx * c + _seat.z * s, _car.y + ly, _car.z - lx * s + _seat.z * c)
  out.yaw = _car.yaw - Math.PI / 2 + (_seat.back ? Math.PI : 0)
}

function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * My seat on a train (train.md §3.6), the same on every client: riders sorted by (since, id) each take hash(id) mod 24,
 * probing upward past taken window seats, then the aisle seats; past 48 riders seats are shared. `riders` are that
 * train's riders from presence and should include me (if not, I count as the latest to board).
 */
export function assignSeat(_train: number, me: string, riders: readonly { id: string; since: number }[]): number {
  const list = riders.some((r) => r.id === me) ? riders.slice() : [...riders, { id: me, since: Infinity }]
  list.sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const taken = new Uint8Array(48)
  for (const r of list) {
    const h = hash(r.id)
    let seat = -1
    for (let i = 0; i < 24 && seat < 0; i++) if (!taken[(h + i) % 24]) seat = (h + i) % 24
    for (let i = 0; i < 24 && seat < 0; i++) if (!taken[24 + ((h + i) % 24)]) seat = 24 + ((h + i) % 24)
    if (seat < 0) seat = h % 48
    else taken[seat] = 1
    if (r.id === me) return seat
  }
  return 0
}

// ---- the frame clock --------------------------------------------------------------------------------------------

let frameT = 0
let ticked = false
let railClock: ((worldSec: number) => number) | null = null

/** @internal The framework's frame tick (CameraDirector, before anything reads it): samples the clock for this frame. */
export function tickRail(): number {
  const w = worldSec()
  frameT = railClock ? railClock(w) : w
  ticked = true
  return frameT
}

/** Seconds since EPOCH_MS for this frame: one sample a frame, so every pose, dial and seat agrees. */
export function railNow(): number {
  if (ticked) return frameT
  const w = worldSec()
  return railClock ? railClock(w) : w
}

/**
 * Dev (`?trainclock`, `?trainspeed`, `__codemas.train.clock`): maps world seconds to rail seconds, or null for the
 * world clock. Breaks multiplayer sync by design.
 */
export function setRailClock(fn: ((worldSec: number) => number) | null) {
  railClock = fn
  if (ticked) tickRail()
}
