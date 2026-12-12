/**
 * The ride's rules (train.md §3.6–3.10 and §7.2; build-central.md changes 3–6): which train you board at a platform,
 * how long until it gets you somewhere, what the card says, where you stand when you get off. Pure: no three, no
 * React, no DOM, so Node tests and the activity share every answer.
 *
 * Times are rail seconds (`railNow()`, seconds since EPOCH_MS on the shared clock). τ is a train's time since it
 * last left Central (0 ≤ τ < PERIOD); each stop's `arr` and `dep` are τ values (Central arrives at 441 and leaves at
 * PERIOD, written 0).
 */
import { ringLength, trackCoords, trackPoint } from '../../world/rail/route'
import { CONSIST, HEADWAY, PERIOD, SEATS, STOPS, TRAINS, seatLocal } from '../../world/rail/timetable'
import type { StopId } from '../../world/rail/timetable'

/** The four trains in service, by index (train.md §5.5; owner question 3's defaults). */
export const TRAIN_NAMES: readonly string[] = ['Hollyberry', 'Evergreen', 'Starlight', 'Snowdrop']
/** Seconds before departure the doors close for boarding (train.md §3.4: the prompt goes 1.5 s before departure). */
export const BOARD_CUTOFF = 1.5
/** Skip the wait is offered when the next train is further off than this (build-central.md change 4). */
export const SKIP_WAIT_MIN = 20
/** "Train arriving" from this many seconds out (train.md §7.2). */
export const ARRIVING_SEC = 15
/** How long "Getting off at X" and Stay on show after arriving at the chosen stop (train.md §3.7). */
export const AUTO_ALIGHT_SEC = 1.5

export const N_STOPS = STOPS.length

const mod = (a: number, n: number) => ((a % n) + n) % n

/** The stop's index in STOPS for an id or an index (−1 for neither). */
export function stopIndex(stop: StopId | number | string | null | undefined): number {
  if (typeof stop === 'number') return Number.isInteger(stop) && stop >= 0 && stop < N_STOPS ? stop : -1
  if (typeof stop === 'string') {
    const n = Number(stop)
    if (stop.trim() !== '' && Number.isInteger(n)) return stopIndex(n)
    return STOPS.findIndex((s) => s.id === stop)
  }
  return -1
}

/** τ of train k at t. */
export function tau(k: number, t: number): number {
  return mod(t - HEADWAY * k, PERIOD)
}

/** When stop j's dwell ends, as a τ (Central's is PERIOD). */
const depOf = (j: number) => (j === 0 ? PERIOD : STOPS[j].dep)
/** How long trains stand at stop j (15 s at a halt, 39 s at Central). */
export const dwellLength = (j: number) => depOf(j) - STOPS[j].arr

/** Seconds until a train at τ leaves stop j, while it stands there; −1 when it isn't standing at j. */
export function dwellLeft(j: number, tk: number): number {
  const arr = STOPS[j].arr
  return tk >= arr && tk < depOf(j) ? depOf(j) - tk : -1
}

/** The stop a train at τ stands at, or −1 while it runs. */
export function standingAt(tk: number): number {
  for (let j = 0; j < N_STOPS; j++) if (dwellLeft(j, tk) > 0) return j
  return -1
}

/** Seconds until a train at τ next arrives at stop j: 0 while it stands there. */
export function untilArrival(j: number, tk: number): number {
  if (dwellLeft(j, tk) > 0) return 0
  return mod(STOPS[j].arr - tk, PERIOD)
}

/** The stop a train at τ reaches next (while standing: the one after where it stands). */
export function nextStopOf(tk: number): number {
  const at = standingAt(tk)
  if (at >= 0) return (at + 1) % N_STOPS
  let best = 0
  let bestIn = Infinity
  for (let j = 0; j < N_STOPS; j++) {
    const u = mod(STOPS[j].arr - tk, PERIOD)
    if (u < bestIn) {
      bestIn = u
      best = j
    }
  }
  return best
}

/** Where a rider on a train at τ gets off at once: the stop it stands at, else the next one (build-central.md change 3). */
export function exitStopOf(tk: number): number {
  const at = standingAt(tk)
  return at >= 0 ? at : nextStopOf(tk)
}

export interface Boarding {
  /** The train you'd take from this platform. */
  k: number
  /** Standing here with its doors open (at least BOARD_CUTOFF before it leaves). */
  open: boolean
  /** Seconds until it leaves, while open. */
  leaveIn: number
  /** Seconds until it arrives here (0 while open). */
  inSec: number
}

/** The train to take from stop i at t: one standing there with its doors open, else the next to arrive. */
export function boardingAt(i: number, t: number, out: Boarding = { k: 0, open: false, leaveIn: 0, inSec: 0 }): Boarding {
  let best = -1
  let bestIn = Infinity
  for (let k = 0; k < TRAINS; k++) {
    const tk = tau(k, t)
    const left = dwellLeft(i, tk)
    if (left >= BOARD_CUTOFF) {
      out.k = k
      out.open = true
      out.leaveIn = left
      out.inSec = 0
      return out
    }
    if (left > 0) continue // standing, but its doors have closed
    const u = mod(STOPS[i].arr - tk, PERIOD)
    if (u < bestIn) {
      bestIn = u
      best = k
    }
  }
  out.k = best
  out.open = false
  out.leaveIn = 0
  out.inSec = bestIn
  return out
}

/** Seconds from t until the train in `b` (taken at stop i) reaches stop j. */
export function rideTime(i: number, j: number, b: Boarding, t: number): number {
  if (b.open) return untilArrival(j, tau(b.k, t))
  return b.inSec + mod(STOPS[j].arr - STOPS[i].arr, PERIOD)
}

/** Whether the picker offers Skip the wait (the next train is more than SKIP_WAIT_MIN away). */
export const offersSkipWait = (b: Boarding) => !b.open && b.inSec > SKIP_WAIT_MIN

/**
 * A countdown as m:ss, rounded up to the next whole second ("0:01" until it is due): 72.2 → "1:13", 0 → "0:00".
 * Whole hours never happen here (the longest is a full loop, 8:00).
 */
export function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec - 1e-6))
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}

/** The status line on a platform before boarding (train.md §7.2): the capsule's words. */
export function platformStatus(b: Boarding): string {
  if (b.open) return `${TRAIN_NAMES[b.k]} is boarding. Leaves in ${clock(b.leaveIn)}.`
  if (b.inSec <= ARRIVING_SEC) return 'Train arriving'
  return `Next train in ${clock(b.inSec)}`
}

export interface StopRow {
  j: number
  id: StopId
  name: string
  /** The site's name once you've discovered it (train.md §7.2), else null. */
  site: string | null
  /** Seconds until you'd be there. */
  sec: number
  /** The train stands there now: shown as Now, and can't be chosen. */
  now: boolean
}

/**
 * The destination picker's rows on platform i at t (build-central.md change 4): every other stop by its halt name, in
 * the order the train reaches them (so also by time), with the time to get there on the next train.
 */
export function pickRows(i: number, t: number, siteName: (poi: string) => string | null, b: Boarding = boardingAt(i, t)): StopRow[] {
  const rows: StopRow[] = []
  for (let n = 1; n < N_STOPS; n++) {
    const j = (i + n) % N_STOPS
    const s = STOPS[j]
    rows.push({ j, id: s.id, name: s.name, site: s.poi ? siteName(s.poi) : null, sec: rideTime(i, j, b, t), now: false })
  }
  return rows
}

/**
 * The stop list during the ride on train k at t: all twelve stops in the order the train reaches them, the one it
 * stands at first (as Now).
 */
export function rideRows(k: number, t: number, siteName: (poi: string) => string | null): StopRow[] {
  const tk = tau(k, t)
  const at = standingAt(tk)
  const first = at >= 0 ? at : nextStopOf(tk)
  const rows: StopRow[] = []
  for (let n = 0; n < N_STOPS; n++) {
    const j = (first + n) % N_STOPS
    const s = STOPS[j]
    const now = j === at
    rows.push({ j, id: s.id, name: s.name, site: s.poi ? siteName(s.poi) : null, sec: now ? 0 : untilArrival(j, tk), now })
  }
  return rows
}

export interface RideStatus {
  /** The card's status line (train.md §7.2). */
  line: string
  /** Standing at a stop (the index) or −1 while moving. */
  at: number
  /** The next stop, and seconds until the train gets there. */
  next: number
  nextIn: number
  /** Seconds until it leaves, while standing. */
  leaveIn: number
  /** The chosen stop (−1 for none) and seconds until arriving there (0 while standing there). */
  chosen: number
  chosenIn: number
  /** Arrived at the chosen stop: "Getting off at X" and Stay on. */
  arriving: boolean
  /** The status hint under the card: "Arriving at Icemere" in the last 15 s before the chosen stop, else null. */
  hint: string | null
}

/** What the ride card says on train k at t with `chosen` picked (−1 for none). */
export function rideStatus(k: number, t: number, chosen: number, out?: RideStatus): RideStatus {
  const o = out ?? ({} as RideStatus)
  const tk = tau(k, t)
  const at = standingAt(tk)
  o.at = at
  o.next = nextStopOf(tk)
  o.nextIn = untilArrival(o.next, tk)
  o.leaveIn = at >= 0 ? dwellLeft(at, tk) : 0
  o.chosen = chosen
  o.chosenIn = chosen >= 0 ? untilArrival(chosen, tk) : 0
  o.arriving = chosen >= 0 && at === chosen
  o.hint = null
  if (o.arriving) {
    o.line = `Getting off at ${STOPS[chosen].name}`
  } else if (at >= 0) {
    o.line = `At ${STOPS[at].name}. Leaving in ${clock(o.leaveIn)}.`
  } else if (chosen >= 0) {
    o.line = `Your stop: ${STOPS[chosen].name} in ${clock(o.chosenIn)}`
    if (o.chosenIn <= ARRIVING_SEC) o.hint = `Arriving at ${STOPS[chosen].name}`
  } else {
    o.line = `Next stop: ${STOPS[o.next].name} in ${clock(o.nextIn)}`
  }
  return o
}

/** The stop F skips to: the chosen one, else the next (train.md §3.7). */
export function skipTarget(k: number, t: number, chosen: number): number {
  return chosen >= 0 ? chosen : nextStopOf(tau(k, t))
}

/**
 * When the train reaches stop j and leaves it again, as rail times, for a rider on train k from t: `arr` may be in
 * the past while it stands there now.
 */
export function stopWindow(k: number, j: number, t: number, out = { arr: 0, dep: 0 }): { arr: number; dep: number } {
  const tk = tau(k, t)
  const left = dwellLeft(j, tk)
  if (left > 0) {
    out.dep = t + left
    out.arr = out.dep - dwellLength(j)
  } else {
    out.arr = t + mod(STOPS[j].arr - tk, PERIOD)
    out.dep = out.arr + dwellLength(j)
  }
  return out
}

const _seat = { car: 2, x: 0, y: 0, z: 0, back: false }
/**
 * Which of a stop's stand spots (`STOPS[j].stands`, one per coach door: coach 2 front, coach 2 rear, coach 3 front, …)
 * is by the door nearest a seat (train.md §3.7). The footplate rider uses the first coach's front door.
 */
export function doorIndex(seat: number): number {
  seatLocal(seat, _seat)
  if (_seat.car < 2) return 0
  return (_seat.car - 2) * 2 + (_seat.x >= 0 ? 0 : 1)
}

/**
 * Where the board and alight glides pass a coach's side, car-local: a door's middle (x, negative for the rear door),
 * just outside the body (z ±1.45, past rail's wall at 1.30 … 1.35) and just inside it (±1.0, past the interior's wall at
 * 1.25), so a glide steps square through the doorway and only then turns to its seat. `CONSIST.doorX` is the door's
 * inner jamb and the door is 0.7 m wide (rollingStock.ts). Crossing the walls at a slant instead, from the jamb, 36 of
 * the 96 glides (48 seats, either side of the car) went through the pillar between the end window and the door; from
 * the door's middle, still the 10 to a near-side aisle seat of a middle bay, through that pillar's corner.
 */
export const DOOR_X = CONSIST.doorX + 0.35
export const DOOR_Z = 1.45
export const DOOR_IN = 1.0

/** The last coach, the one with the balcony. */
export const LAST_CAR = CONSIST.coaches[CONSIST.coaches.length - 1]
/**
 * The last coach's end (rail's cars.ts): its body ends at x −3.9 in an end wall (x −3.90 … −3.84) with a closed door,
 * 0.8 m wide and 1.9 m tall from the floor, centred. The balcony behind it has a side railing, open each side for the
 * step between the brass post (inner face x −4.275) and the end wall; `BALCONY_STEP_X` is that gap's middle.
 */
export const END_DOOR = { x: -3.9, halfZ: 0.4, h: 1.9 } as const
export const BALCONY_STEP_X = -4.09

/**
 * The car-local points a glide passes, in boarding order, between the platform on side `side` (±1) and a rider's place
 * (`seat`, the balcony or the footplate); getting off passes them backward. The eye's height is TrainActivity's. Most
 * places go through their door's middle, from just outside the body to just inside it (`DOOR_X`, `DOOR_Z`, `DOOR_IN`,
 * `doorIndex`'s door). The last coach has no rear doors: the seats of its rear half go up the balcony's step, through
 * the gap in its railing, and in by the end door from the balcony in front of it. The balcony's own rider goes only by
 * the gap.
 */
export function glidePath(seat: number, side: number, out: { car: number; x: number; z: number }[]): number {
  seatLocal(seat, _seat)
  const put = (i: number, car: number, x: number, z: number) => {
    out[i].car = car
    out[i].x = x
    out[i].z = z
  }
  if (_seat.car === LAST_CAR && _seat.x < 0) {
    put(0, LAST_CAR, BALCONY_STEP_X, side * DOOR_Z)
    if (seat === SEATS.balcony) return 1
    put(1, LAST_CAR, BALCONY_STEP_X, 0)
    return 2
  }
  const door = doorIndex(seat), car = 2 + (door >> 1), x = door & 1 ? -DOOR_X : DOOR_X
  put(0, car, x, side * DOOR_Z)
  // the footplate's rider still goes by the first coach's front door from just outside it: from the engine's cab, a
  // step in there would cross that coach's front wall
  if (_seat.car < 2) return 1
  put(1, car, x, side * DOOR_IN)
  return 2
}

/**
 * The seat to take (train.md §3.6): the first one nobody shows in presence, from `start` (rail's `assignSeat` for me
 * alone, my id's hash mod 24) upward through the window seats, then the aisle seats; `start` itself when all 48 are
 * taken (seats are shared past 48 riders). Riders' broadcast seats decide, not ids: in local mode another tab knows me
 * by an id I never see (build-central.md Verification 7).
 */
export function freeSeat(start: number, taken: (seat: number) => boolean): number {
  for (let i = 0; i < 24; i++) if (!taken((start + i) % 24)) return (start + i) % 24
  for (let i = 0; i < 24; i++) if (!taken(24 + ((start + i) % 24))) return 24 + ((start + i) % 24)
  return start
}

/**
 * Whether I give up my seat to another rider showing it in presence: the earlier claim keeps it (claims are when a
 * rider sat down, presence `t0`, on the shared clock). Both are compared in whole ms, as presence carries t0, so each
 * side sees the same two numbers: on Supabase worldNow() is fractional, and comparing my own unrounded claim with
 * their rounded one could keep two riders in one seat or move both. An exact tie is settled by `coin`, a fresh 50:50
 * draw on each side each check, so it ends within a few checks.
 */
export function yieldSeat(mine: number, theirs: number, coin: () => boolean): boolean {
  const a = Math.round(mine), b = Math.round(theirs)
  return b < a || (b === a && coin())
}

/**
 * The heading a seated rider reports to presence: the coach's yaw in 30° steps. Other clients pose riders from their
 * own rail clock and ignore it (presenceView.ts), so a yaw that drifts round the ring would only send packets
 * (FEATURES 5.1: 0.5 a second); the step keeps the map's arrow roughly true.
 */
export const RIDE_YAW_STEP = Math.PI / 6
export const rideYaw = (yaw: number) => Math.round(yaw / RIDE_YAW_STEP) * RIDE_YAW_STEP

/** A seat's presence value, train * 100 + seat (build-central.md change 11), and back: seatCode.ts. */
export { decodeSeat, seatCode } from './seatCode'

/** The arrival toast (train.md §7.2): "Arrived at Frostgate", with the site and its one activity line once discovered. */
export function arrivalToast(j: number, site: string | null, line: string | null): { title: string; body?: string } {
  const title = `Arrived at ${STOPS[j].name}`
  if (!site) return { title }
  return { title, body: line ? `${site}. ${line}.` : site }
}

/** How far past a platform's edges and ends the boarding prompt still counts you on it, and how far above or below its top. */
export const PLATFORM_PAD = 0.6
export const PLATFORM_DY = 0.3

const _tc = { s: 0, d: 0 }
/**
 * The stop whose platform you stand on (−1 for none): inside its rectangle (PLATFORM_PAD) with your feet within
 * PLATFORM_DY of its top, so the track beside it (0.95 m lower) and the footbridge over Central don't count. At Central
 * the rectangle spans both faces of track 1 (P1 and P2), which both board.
 */
export function platformAt(x: number, feetY: number, z: number): number {
  trackCoords(x, z, _tc)
  const L = ringLength()
  for (let j = 0; j < N_STOPS; j++) {
    const p = STOPS[j].platform
    if (_tc.d < p.d0 - PLATFORM_PAD || _tc.d > p.d1 + PLATFORM_PAD) continue
    const len = mod(p.s1 - p.s0, L)
    const along = mod(_tc.s - p.s0 + PLATFORM_PAD, L)
    if (along > len + 2 * PLATFORM_PAD) continue
    if (Math.abs(feetY - p.y) > PLATFORM_DY) continue
    return j
  }
  return -1
}

/** A platform's middle on its top (feet), and the radius that reaches both its ends: where the prompt sits. */
export function platformMid(j: number, out = { x: 0, y: 0, z: 0, r: 0 }): { x: number; y: number; z: number; r: number } {
  const p = STOPS[j].platform
  const len = mod(p.s1 - p.s0, ringLength())
  const o = trackPoint(p.s0 + len / 2, (p.d0 + p.d1) / 2, { x: 0, z: 0 })
  out.x = o.x
  out.z = o.z
  out.y = p.y
  out.r = Math.hypot(len / 2, (p.d1 - p.d0) / 2) + PLATFORM_PAD + 0.5
  return out
}
