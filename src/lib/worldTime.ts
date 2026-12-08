/**
 * The shared world clock (FEATURES.md §2.11; train.md §3.1 and §6.3): `Date.now()` plus the server's measured skew, so
 * every client agrees to within a round trip. The trains, the chairlift, the geyser cycle, the lighthouse beam and
 * meteors run on it. It never follows `?asof` (clock.ts), so the local demo's "pretend it's another day" moves no train.
 *
 * - Skew: `server + rtt/2 − tReceive` from the lowest-round-trip of 3 `server_time()` samples 300 ms apart, again every
 *   10 minutes and whenever the tab becomes visible. Samples further than 12 h off are ignored; a failed RPC keeps the
 *   last skew (0 at first: the device clock).
 * - Corrections larger than 250 ms jump (and `onWorldClockJump` hears the delta); smaller ones slew at 50 ms a second,
 *   so the clock never runs backwards.
 * - Dev: `?wt=<seconds>` offsets world time. `?wt=<ISO date>` starts it at that instant when the page loads and lets it
 *   run (the measured skew no longer moves it), so trains depart and timers advance. Add `&wtfreeze=1` to hold it still
 *   (at the ISO instant, or at load time plus the offset), for stills at an exact instant.
 */
import { WT, WT_FREEZE } from './devflags.ts'

/** 2026-12-01T00:00Z, an even UTC minute: the rail timetable's zero. */
export const WORLD_EPOCH_MS = Date.UTC(2026, 11, 1)

const JUMP_MS = 250
const SLEW = 0.05 // ms of correction per ms of real time
const MAX_SKEW_MS = 12 * 3600_000
const RESYNC_MS = 10 * 60_000
const SAMPLES = 3
const SAMPLE_GAP_MS = 300

let skew = 0 // applied
let target = 0 // measured; the applied skew slews toward it
let slewAt = 0
let offset = 0 // dev: ms added to Date.now() (?wt=<seconds>, or the gap to ?wt=<ISO> when it was read)
let anchored = false // dev ?wt=<ISO>: the clock runs on from that instant, without the measured skew
let pin: number | null = null // dev &wtfreeze=1: world time held here
const jumpers = new Set<(deltaMs: number) => void>()

/** Reads a dev `?wt=` value now (seconds to offset, an ISO date to run from, null or junk for the real clock). */
function devClock(v: string | number | null, freeze: boolean) {
  offset = 0
  anchored = false
  pin = null
  if (v !== null && v !== '') {
    const n = Number(v)
    const t = Number.isFinite(n) ? NaN : Date.parse(String(v))
    if (Number.isFinite(n)) offset = n * 1000
    else if (Number.isFinite(t)) {
      offset = t - Date.now()
      anchored = true
    }
  }
  if (freeze) pin = worldNow()
}
devClock(WT, WT_FREEZE)

/** Epoch milliseconds on the shared clock: `Date.now()` plus the server skew (and the dev `?wt=`). Never follows `?asof`. */
export function worldNow(): number {
  if (pin !== null) return pin
  const t = Date.now()
  if (skew !== target) {
    const step = (t > slewAt ? t - slewAt : 0) * SLEW
    const gap = target - skew
    skew = gap > step ? skew + step : gap < -step ? skew - step : target
  }
  slewAt = t
  return t + (anchored ? 0 : skew) + offset
}

/** Seconds since WORLD_EPOCH_MS on the shared clock. */
export function worldSec(): number {
  return (worldNow() - WORLD_EPOCH_MS) / 1000
}

/** Hears corrections that jumped (more than 250 ms, or a dev `?wt` change), with the jump in ms. Returns the unsubscribe. */
export function onWorldClockJump(cb: (deltaMs: number) => void): () => void {
  jumpers.add(cb)
  return () => {
    jumpers.delete(cb)
  }
}

function jumped(deltaMs: number) {
  if (deltaMs !== 0) for (const cb of [...jumpers]) cb(deltaMs)
}

/** @internal A measured skew (ms): further than 250 ms from the current one jumps, nearer slews. Exported for tests. */
export function applySkew(ms: number) {
  if (!Number.isFinite(ms) || Math.abs(ms) > MAX_SKEW_MS) return
  worldNow() // settle the slew up to now
  target = ms
  if (Math.abs(ms - skew) > JUMP_MS) {
    const delta = ms - skew
    skew = ms
    if (!anchored && pin === null) jumped(delta) // a dev anchor or freeze doesn't move
  }
}

/** @internal The applied and measured skew and the dev clock's state, for `__codemas.time`. */
export function worldSkew() {
  return { skew, target, offset, anchored, pin }
}

/**
 * @internal Dev (`__codemas.time.set`), like `?wt=`: seconds to offset, an ISO date to run on from (now), or null for
 * the real clock; `freeze` holds world time where that puts it. Listeners hear the jump.
 */
export function setWorldDev(v: string | number | null, freeze = false) {
  const before = worldNow()
  devClock(v, freeze)
  jumped(worldNow() - before)
}

let started = false
let syncing = false

/**
 * Starts measuring the skew against `source` (the backend's `serverTime`). Without a source (the local backend: every
 * tab is on this machine) the skew stays 0. Idempotent.
 */
export function startWorldClock(source?: () => Promise<number>): void {
  if (started || !source) return
  started = true
  const sync = async () => {
    if (syncing) return
    syncing = true
    let best = Infinity, bestSkew = NaN
    for (let i = 0; i < SAMPLES; i++) {
      if (i) await new Promise((r) => setTimeout(r, SAMPLE_GAP_MS))
      const t0 = Date.now()
      try {
        const server = await source()
        const t1 = Date.now()
        const rtt = t1 - t0
        if (Number.isFinite(server) && rtt < best) {
          best = rtt
          bestSkew = server + rtt / 2 - t1
        }
      } catch {
        // keep the last skew
      }
    }
    syncing = false
    if (Number.isFinite(bestSkew)) applySkew(bestSkew)
  }
  void sync()
  const timer = setInterval(() => void sync(), RESYNC_MS) as unknown as { unref?: () => void }
  timer.unref?.()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void sync()
    })
}
