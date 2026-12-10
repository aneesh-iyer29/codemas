/**
 * The pre-launch spawn lock: until Day 1 opens (LAUNCH), the real site keeps every visitor inside the fenced spawn
 * plaza. Spawn.tsx turns the fence into a 5 m wall and shuts the gate, no move lands outside it (transitions.ts:
 * teleports out are refused, and an activity's exit goes to spawn instead), and the player's tick brings back anyone
 * who gets out anyway (Player.tsx). Visitors can still look around, read the boards and open the map.
 *
 * - Which builds: a production build that isn't the demo, so the real site, and the beta, whose shifted Day 1 has
 *   long passed. VITE_LOCK_SPAWN=0 turns it off for a test build and =1 forces it on. ?lock turns it on in any build
 *   and nothing in the URL turns it off. A dev server previews it with ?lock&demo=0, or ?lock&asof=<a time before
 *   launch>: the dev demo's clock is pinned past launch.
 * - Which clock: the server's (`server_time()`), carried forward on the page's monotonic clock, so setting the
 *   computer's clock forward, before or after the page loads, opens nothing.
 *   - It's read at boot, every minute until launch and every ten minutes after, whenever the tab comes back or the
 *     network returns, and again after a sleep, which stops the monotonic clock on most systems. The supabase backend
 *     reads it without the session (backend.ts), so a token refresh never counts as round trip.
 *   - A failed reading is retried every 3 s while the lock has no good reading (none yet, a slow one, or one from
 *     before a sleep or a clock change), and after 3, 6, 12 s and so on, up to the cadence, once it has one. A trigger that comes
 *     while a reading is out is never lost: a fresh reading that fails is followed by the next at once, and one out for
 *     over 2 s, or any when the network comes back, is overtaken by a new one.
 *   - A reading is given up after 5 s, so a stuck request can't hold up the next, but its answer still counts if it
 *     comes. One whose round trip took over 2 s is slow: it's placed at most 1 s into its round trip, so it can never
 *     put the server's time more than 1 s ahead however long the answer was held, it never replaces a good reading,
 *     and it isn't a good reading itself (the 3 s retries go on until a quick one replaces it). Once the server's time
 *     has opened the plaza, it stays open.
 *   - Until the server first answers, the gate stays shut for up to 10 s, then goes by the device's clock.
 *   - Local and demo backends have no server and use the client clock, `now()`, so ?asof previews launch in dev.
 */
import { now } from './clock'
import { LAUNCH, SPAWN } from './config'

/**
 * The fenced plaza around spawn: Spawn.tsx builds its fence on this circle (`r`), with the gate on the side toward the
 * tree. `inner` is how far out a move may land while it's locked: a body centred within it clears the shut gate's inner
 * face (33.3 m out) and the wall's (33.7 m). Walking bodies get closer, about 32.9 m at the gate and 33.25 m along the
 * wall, so who has left is decided by `r` plus a pad (Player.tsx), never by `inner`.
 */
export const SPAWN_PLAZA = { x: SPAWN.x, z: SPAWN.z - 12, r: 34, inner: 32.5 }

/** Whether (x, z) is inside the plaza's fence, or within `pad` metres outside it. */
export const insideSpawnPlaza = (x: number, z: number, pad = 0) => Math.hypot(x - SPAWN_PLAZA.x, z - SPAWN_PLAZA.z) <= SPAWN_PLAZA.r + pad

/**
 * Whether a move may land at (x, z) while the plaza is locked: within `inner`, so a body there is clear of the wall and
 * the shut gate. Conservative, since a body can stand a little further out, so don't use it to tell who has left.
 */
export const standsInsidePlaza = (x: number, z: number) => Math.hypot(x - SPAWN_PLAZA.x, z - SPAWN_PLAZA.z) <= SPAWN_PLAZA.inner

type Env = { PROD?: boolean; VITE_DEMO?: string; VITE_LOCK_SPAWN?: string }

/** @internal Whether a build locks spawn before launch, from its env and the page's query string. Exported for tests. */
export function lockFlag(env: Env, search: string): boolean {
  if (new URLSearchParams(search).has('lock')) return true
  if (env.VITE_LOCK_SPAWN === '1') return true
  if (env.VITE_LOCK_SPAWN === '0') return false
  return !!env.PROD && env.VITE_DEMO !== '1'
}

export const LOCK_SPAWN = lockFlag(
  { PROD: import.meta.env?.PROD, VITE_DEMO: import.meta.env?.VITE_DEMO, VITE_LOCK_SPAWN: import.meta.env?.VITE_LOCK_SPAWN },
  typeof location !== 'undefined' ? location.search : '',
)

/** How long the shut gate waits for the server's first answer before going by the device's clock. */
export const WAIT_MS = 10_000
/** How often the server's clock is read: every minute before launch, every ten after (for the countdowns). */
const RESAMPLE_MS = 60_000
const LATE_RESAMPLE_MS = 600_000
/** A failed reading is retried after this, again and again while the lock is unsure of the time, else doubling. */
const RETRY_MS = 3_000
/**
 * A reading still unanswered after this is given up waiting for, so one stuck request can't hold up the next. Its
 * answer still counts if it comes, as a slow reading (SLOW_MS): it can't replace a good reading, but it beats none or
 * a stale one.
 */
const TIMEOUT_MS = 5_000
/**
 * A reading whose round trip took longer than this is slow: its midpoint is too loose (an answer held for 45 s would
 * put the server 22 s ahead), so it's placed at most SLOW_MS / 2 into its round trip, never more than 1 s ahead of the
 * server. It never replaces a good reading, and the lock isn't sure of the time on it (nextReadingIn).
 */
const SLOW_MS = 2_000
/** Wall and monotonic time drifting apart by more than this since a reading means a sleep or a moved device clock. */
const STALE_MS = 5_000
const LAUNCH_MS = LAUNCH.getTime()

/**
 * @internal What the lock knows: the server's clock as last read (`server` ms at monotonic `mono` ms and device `wall`
 * ms, `slow` if its round trip took over SLOW_MS), if ever, and whether the server's time has opened the plaza for good.
 */
export type LockClock = {
  measuring: boolean
  startedMono: number
  base: { server: number; mono: number; wall: number; slow?: boolean } | null
  opened: boolean
}

/**
 * @internal The decision, pure for tests: `on` is LOCK_SPAWN, `device` the client clock (`now()`), `mono` the
 * monotonic clock (`performance.now()`).
 */
export function lockedAt(on: boolean, c: LockClock, device: number, mono: number): boolean {
  if (!on || c.opened) return false
  if (!c.measuring) return device < LAUNCH_MS
  if (c.base) return c.base.server + (mono - c.base.mono) < LAUNCH_MS
  return device < LAUNCH_MS || mono - c.startedMono < WAIT_MS
}

/** @internal Whether `c`'s reading predates a sleep or a change of the device's clock. Pure, for tests. */
export function baseStale(c: LockClock, wall: number, mono: number): boolean {
  return !!c.base && Math.abs(wall - c.base.wall - (mono - c.base.mono)) > STALE_MS
}

/**
 * @internal The base a reading gives, taking the server to have read its clock halfway through the round trip: sent at
 * monotonic `m0` (device `w0`), answered at `m1` (`w1`). Null keeps the old base. A reading the device slept through,
 * or whose clock moved during it, can't be placed. A slow reading is placed at most SLOW_MS / 2 in: the server read
 * its clock before `m1`, so the base is never more than 1 s ahead of it, however long the answer was held. It never
 * replaces a good base, only a stale one, none, or a slow one that it puts further behind. Pure, for tests.
 */
export function readingBase(c: LockClock, server: number, m0: number, m1: number, w0: number, w1: number): LockClock['base'] {
  if (!Number.isFinite(server)) return null
  if (Math.abs(w1 - w0 - (m1 - m0)) > STALE_MS) return null
  const slow = m1 - m0 > SLOW_MS
  const base = { server: server + Math.min(m1 - m0, SLOW_MS) / 2, mono: m1, wall: w1, slow }
  if (!slow || !c.base || baseStale(c, w1, m1)) return base
  // both slow: each is at most 1 s ahead of the server, so the one further ahead is nearer the truth
  return c.base.slow && base.server - base.mono > c.base.server - c.base.mono ? base : null
}

/** @internal Whether `c` has a good reading: a quick one, since the last sleep or change of the device's clock. */
export function baseGood(c: LockClock, wall: number, mono: number): boolean {
  return !!c.base && !c.base.slow && !baseStale(c, wall, mono)
}

/**
 * @internal How long until the next reading: the cadence, or a retry after `failures` failures in a row. While the lock
 * isn't `sure` of the time (no good reading: none, a slow one, or a stale one) the gate may be shut or open on the wrong
 * clock, so it retries every RETRY_MS; once sure, the retries double up to the cadence. A slow reading counts as a
 * failure here.
 */
export function nextReadingIn(failures: number, late: boolean, sure = true): number {
  const cadence = late ? LATE_RESAMPLE_MS : RESAMPLE_MS
  if (failures <= 0) return cadence
  if (!sure) return RETRY_MS
  return Math.min(RETRY_MS * 2 ** (failures - 1), cadence)
}

const clock: LockClock = { measuring: false, startedMono: 0, base: null, opened: false }
const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const unref = (t: ReturnType<typeof setTimeout>) => (t as unknown as { unref?: () => void }).unref?.()
let readNow: (() => void) | null = null
let staleAsked: LockClock['base'] = null

/** @internal The lock's state, for tests. */
export const lockClockForTests = clock

/** A sleep, or a moved device clock, since the last reading: read the server's clock again now, once per reading. */
function checkStale(m: number) {
  if (readNow && clock.base && clock.base !== staleAsked && baseStale(clock, Date.now(), m)) {
    staleAsked = clock.base
    readNow()
  }
}

/** Whether the plaza is shut right now. Cheap enough to call every frame. */
export function spawnLocked(): boolean {
  const m = mono()
  checkStale(m)
  const locked = lockedAt(LOCK_SPAWN, clock, now().getTime(), m)
  // once the server's time has opened the plaza it stays open, whatever a later, late reading says
  if (!locked && LOCK_SPAWN && clock.base) clock.opened = true
  return locked
}

/**
 * The server's time as the lock last read it, carried forward on the monotonic clock, in ms. The countdowns read it
 * (the town hall's, the menu's and the sign-in page's), so once the server has answered, the launch countdown reaches
 * zero on the same tick the gate opens, and once the plaza has opened it never reads as before launch. It falls back
 * to `now()` where nothing has been read: local and demo backends (so ?asof still works), builds that don't lock, and
 * the moment between a page load and the server's first answer, when the gate may still be shut after launch.
 */
export function serverNow(): number {
  const m = mono()
  checkStale(m)
  const t = clock.base ? clock.base.server + (m - clock.base.mono) : now().getTime()
  return clock.opened ? Math.max(t, LAUNCH_MS) : t
}

/**
 * Reads the server's clock for the lock, as the top of this file describes. The supabase backend starts it at boot.
 * Idempotent; does nothing in builds that don't lock.
 */
export function startSpawnLockClock(serverTime: () => Promise<number>): void {
  if (clock.measuring || !LOCK_SPAWN) return
  clock.measuring = true
  clock.startedMono = mono()
  let failures = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  /** The newest reading still awaited, if any: when it was sent. Older ones given up on may still answer. */
  let newest: { m0: number; w0: number } | null = null
  /** A trigger came while a fresh reading was out: if that one fails, read again at once instead of waiting. */
  let again = false

  const schedule = () => {
    clearTimeout(timer)
    const m = mono()
    const sure = baseGood(clock, Date.now(), m)
    const late = clock.opened || (!!clock.base && clock.base.server + (m - clock.base.mono) >= LAUNCH_MS)
    timer = setTimeout(sample, nextReadingIn(failures, late, sure))
    unref(timer)
  }
  /** The newest reading has answered, failed or been given up on. */
  const settle = (ok: boolean) => {
    newest = null
    failures = ok ? 0 : failures + 1
    const retryNow = !ok && again
    again = false
    if (retryNow) sample()
    else schedule()
  }
  function sample(overtake = false) {
    const m0 = mono()
    const w0 = Date.now()
    // a reading sent under 2 s ago (by both clocks, so not across a sleep) is fresh enough: let it finish
    if (!overtake && newest && Math.max(m0 - newest.m0, w0 - newest.w0) < SLOW_MS) {
      again = true
      return
    }
    clearTimeout(timer)
    const me = { m0, w0 }
    newest = me
    let done = false
    // give up waiting after TIMEOUT_MS, but not on the answer: if it comes, finish() still weighs it
    const giveUp = setTimeout(() => {
      if (!done && newest === me) settle(false)
    }, TIMEOUT_MS)
    unref(giveUp)
    const finish = (server: number, failed: boolean) => {
      if (done) return
      done = true
      clearTimeout(giveUp)
      const m1 = mono()
      const w1 = Date.now()
      const base = failed ? null : readingBase(clock, server, m0, m1, w0, w1)
      if (base) clock.base = base
      const good = baseGood(clock, w1, m1)
      if (newest === me) {
        // a quick retry unless the lock now has a good base: after an error (keeping the last reading, or none: the
        // gate waits WAIT_MS, then goes by the device's clock), a dropped answer with nothing good to fall back on, or
        // a slow answer, which is only a bound
        settle(!failed && good)
      } else if (base && !newest) {
        // given up on, it answered after all and set the clock, but as a slow reading: the quick retries go on until
        // a quick reading replaces it (it may be far behind, if the answer was held)
        failures = good ? 0 : Math.max(failures, 1)
        schedule()
      }
    }
    let answer: Promise<number>
    try {
      answer = serverTime()
    } catch (e) {
      answer = Promise.reject(e)
    }
    answer.then(
      (server) => finish(server, false),
      () => finish(Number.NaN, true),
    )
  }
  readNow = () => {
    failures = 0 // what failed before a sleep or a clock change says nothing about now
    sample()
  }
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') sample()
    })
  if (typeof window !== 'undefined')
    window.addEventListener('online', () => {
      // a reading out now was likely sent offline and may never answer: don't wait for it
      failures = 0
      sample(true)
    })
  sample()
}
