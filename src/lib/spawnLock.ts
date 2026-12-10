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
 *     network returns, and again after a sleep, which stops the monotonic clock on most systems. A failed reading is
 *     retried within seconds.
 *   - Once there is a reading, a new one whose round trip took over 2 s is dropped, unless the last one predates a
 *     sleep or a change of the device's clock. Once the server's time has opened the plaza, it stays open.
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
/** A failed reading is retried after 3 s, then 6, 12 and so on, up to the cadence. */
const RETRY_MS = 3_000
/** A reading still unanswered after this is given up, so one stuck request can't hold up the next. */
const TIMEOUT_MS = 5_000
/**
 * Once there is a reading, a new one whose round trip took longer than this is dropped, as its midpoint is too loose,
 * unless the last reading predates a sleep or a change of the device's clock.
 */
const SLOW_MS = 2_000
/** Wall and monotonic time drifting apart by more than this since a reading means a sleep or a moved device clock. */
const STALE_MS = 5_000
const LAUNCH_MS = LAUNCH.getTime()

/**
 * @internal What the lock knows: the server's clock as last read (`server` ms at monotonic `mono` ms and device `wall`
 * ms), if ever, and whether the server's time has opened the plaza for good.
 */
export type LockClock = {
  measuring: boolean
  startedMono: number
  base: { server: number; mono: number; wall: number } | null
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
 * or whose clock moved during it, can't be placed. A slow reading never replaces a good base, only a stale one or none.
 * Pure, for tests.
 */
export function readingBase(c: LockClock, server: number, m0: number, m1: number, w0: number, w1: number): LockClock['base'] {
  if (!Number.isFinite(server)) return null
  if (Math.abs(w1 - w0 - (m1 - m0)) > STALE_MS) return null
  if (c.base && m1 - m0 > SLOW_MS && !baseStale(c, w1, m1)) return null
  return { server: server + (m1 - m0) / 2, mono: m1, wall: w1 }
}

/** @internal How long until the next reading: the cadence, or a quick retry after `failures` failures in a row. */
export function nextReadingIn(failures: number, late: boolean): number {
  const cadence = late ? LATE_RESAMPLE_MS : RESAMPLE_MS
  return failures > 0 ? Math.min(RETRY_MS * 2 ** (failures - 1), cadence) : cadence
}

const clock: LockClock = { measuring: false, startedMono: 0, base: null, opened: false }
const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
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

const within = <T>(p: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server_time timed out')), ms)
    ;(t as unknown as { unref?: () => void }).unref?.()
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })

/**
 * Reads the server's clock for the lock, as the top of this file describes. The supabase backend starts it at boot.
 * Idempotent; does nothing in builds that don't lock.
 */
export function startSpawnLockClock(serverTime: () => Promise<number>): void {
  if (clock.measuring || !LOCK_SPAWN) return
  clock.measuring = true
  clock.startedMono = mono()
  let busy = false
  let failures = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const sample = async () => {
    if (busy) return
    busy = true
    clearTimeout(timer)
    const m0 = mono()
    const w0 = Date.now()
    let ok = false
    try {
      const server = await within(serverTime(), TIMEOUT_MS)
      const m1 = mono()
      const w1 = Date.now()
      const base = readingBase(clock, server, m0, m1, w0, w1)
      if (base) clock.base = base
      // a dropped reading needs a quick retry only when there's no good base to fall back on
      ok = !!base || (!!clock.base && !baseStale(clock, w1, m1))
    } catch {
      // keep the last reading (or none: the gate waits WAIT_MS, then goes by the device's clock)
    }
    busy = false
    failures = ok ? 0 : failures + 1
    const late = clock.opened || (!!clock.base && clock.base.server + (mono() - clock.base.mono) >= LAUNCH_MS)
    timer = setTimeout(() => void sample(), nextReadingIn(failures, late))
    ;(timer as unknown as { unref?: () => void }).unref?.()
  }
  readNow = () => void sample()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void sample()
    })
  if (typeof window !== 'undefined') window.addEventListener('online', () => void sample())
  void sample()
}
