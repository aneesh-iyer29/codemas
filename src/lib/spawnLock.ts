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
 * - Which clock: the server's (`server_time()`, measured at boot and every minute until it says launch has come),
 *   carried forward on the page's monotonic clock, so setting the computer's clock forward, before or after the page
 *   loads, opens nothing. Until the server first answers the gate stays shut for up to 10 s, then goes by the device's
 *   clock. Local and demo backends have no server and use the client clock, `now()`, so ?asof previews launch in dev.
 */
import { now } from './clock'
import { LAUNCH, SPAWN } from './config'

/**
 * The fenced plaza around spawn: Spawn.tsx builds its fence on this circle (`r`), with the gate on the side toward the
 * tree. While it's locked a body stays within `inner`: the shut gate's inner face is 33.3 m out, the wall's 33.7 m.
 */
export const SPAWN_PLAZA = { x: SPAWN.x, z: SPAWN.z - 12, r: 34, inner: 32.5 }

/** Whether (x, z) is inside the plaza's fence, or within `pad` metres outside it. */
export const insideSpawnPlaza = (x: number, z: number, pad = 0) => Math.hypot(x - SPAWN_PLAZA.x, z - SPAWN_PLAZA.z) <= SPAWN_PLAZA.r + pad

/** Whether a body can stand at (x, z) inside the locked plaza, clear of the wall and the shut gate. */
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
const RESAMPLE_MS = 60_000
const LAUNCH_MS = LAUNCH.getTime()

/** @internal What the lock knows: the server's clock as last measured (`server` ms at monotonic `mono` ms), if ever. */
export type LockClock = { measuring: boolean; startedMono: number; base: { server: number; mono: number } | null }

/**
 * @internal The decision, pure for tests: `on` is LOCK_SPAWN, `device` the client clock (`now()`), `mono` the
 * monotonic clock (`performance.now()`).
 */
export function lockedAt(on: boolean, c: LockClock, device: number, mono: number): boolean {
  if (!on) return false
  if (!c.measuring) return device < LAUNCH_MS
  if (c.base) return c.base.server + (mono - c.base.mono) < LAUNCH_MS
  return device < LAUNCH_MS || mono - c.startedMono < WAIT_MS
}

const clock: LockClock = { measuring: false, startedMono: 0, base: null }
const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/** Whether the plaza is shut right now. Cheap enough to call every frame. */
export const spawnLocked = () => lockedAt(LOCK_SPAWN, clock, now().getTime(), mono())

/**
 * Measures the server's clock for the lock: now, every minute while it's still before launch, and whenever the tab
 * comes back. The supabase backend starts it at boot. Idempotent; does nothing in builds that don't lock.
 */
export function startSpawnLockClock(serverTime: () => Promise<number>): void {
  if (clock.measuring || !LOCK_SPAWN) return
  clock.measuring = true
  clock.startedMono = mono()
  let done = false
  let busy = false
  let timer: ReturnType<typeof setInterval> | undefined
  const sample = async () => {
    if (done || busy) return
    busy = true
    const m0 = mono()
    try {
      const server = await serverTime()
      const m1 = mono()
      // the server read its clock about halfway through the round trip
      if (Number.isFinite(server)) clock.base = { server: server + (m1 - m0) / 2, mono: m1 }
    } catch {
      // keep the last answer (or none: the gate waits WAIT_MS, then goes by the device's clock)
    }
    busy = false
    // once the server says launch has come, it has come for good
    if (clock.base && clock.base.server >= LAUNCH_MS) {
      done = true
      clearInterval(timer)
    }
  }
  timer = setInterval(() => void sample(), RESAMPLE_MS)
  ;(timer as unknown as { unref?: () => void }).unref?.()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void sample()
    })
  void sample()
}
