/**
 * Per-player feature progress (FEATURES.md §2.12): one small JSON value per player and feature. Supabase mode keeps it
 * in `activity_progress` through `save_activity` and `load_activity` (0002); local mode in `kernel.kv` under
 * `progress:<userId>:<feature>`.
 */
import { identityKnown, identityReady, kernel } from './backend'
import type { FeatureKey } from '../activity/types'
import { FEATURE_KEYS } from '../features/types'

/** The largest value: 2048 bytes of UTF-8 JSON, the database's limit. */
export const PROGRESS_MAX_BYTES = 2048
/** A value is sent at most this long after the first change since the last send. */
const DEBOUNCE_MS = 2000
/** `save_activity` takes one write a second per player and feature; a refused one goes again after this. */
const RETRY_MS = 1100

type Waiter = { resolve: () => void; reject: (e: unknown) => void }
type Pending = { uid: string; json: string; timer: ReturnType<typeof setTimeout>; waiters: Waiter[] }

const pending = new Map<FeatureKey, Pending>()
/** Each feature's sends, one after another, so an older value never lands after a newer one. */
const sending = new Map<FeatureKey, Promise<void>>()
const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null
const bytes = (s: string) => (encoder ? encoder.encode(s).length : s.length * 3)
const storageKey = (uid: string, feature: FeatureKey) => `progress:${uid}:${feature}`
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function refused(code: string, feature: string, why: string): Promise<never> {
  console.warn(`[codemas] saveProgress('${feature}'): ${why}`)
  const p = Promise.reject(new Error(code))
  p.catch(() => {})
  return p
}

async function send(feature: FeatureKey, uid: string, json: string): Promise<void> {
  if (kernel.mode === 'local') {
    kernel.kv.write(storageKey(uid, feature), JSON.parse(json))
    return
  }
  // the session may have changed hands since the save: never write one player's progress to another
  if (kernel.userId() !== uid) throw new Error('NOT_SIGNED_IN')
  const args = { p_feature: feature, p_data: JSON.parse(json) as unknown }
  if (await kernel.rpc<boolean>('save_activity', args)) return
  await sleep(RETRY_MS)
  // a newer value waiting behind this one goes out next anyway
  if (pending.has(feature)) return
  if (kernel.userId() !== uid) throw new Error('NOT_SIGNED_IN')
  if (!(await kernel.rpc<boolean>('save_activity', args))) throw new Error('RATE_LIMITED')
}

function flush(feature: FeatureKey): void {
  const p = pending.get(feature)
  if (!p) return
  pending.delete(feature)
  clearTimeout(p.timer)
  const prev = sending.get(feature) ?? Promise.resolve()
  const run = prev.then(() => send(feature, p.uid, p.json))
  const tail = run.then(
    () => {},
    () => {},
  )
  sending.set(feature, tail)
  void tail.then(() => {
    if (sending.get(feature) === tail) sending.delete(feature)
  })
  run.then(
    () => p.waiters.forEach((w) => w.resolve()),
    (e) => {
      console.warn(`[codemas] saveProgress('${feature}') failed`, e)
      p.waiters.forEach((w) => w.reject(e))
    },
  )
}

/** Queues checked JSON for the signed-in player (the value as it was when saveProgress was called). */
function enqueue(feature: FeatureKey, json: string): Promise<void> {
  const uid = kernel.userId()
  if (!uid) return refused('NOT_SIGNED_IN', feature, 'nobody is signed in')
  let p = pending.get(feature)
  if (p && p.uid !== uid) {
    flush(feature) // the previous player's value goes out first, under their name
    p = undefined
  }
  if (p) p.json = json
  else {
    p = { uid, json, timer: setTimeout(() => flush(feature), DEBOUNCE_MS), waiters: [] }
    pending.set(feature, p)
  }
  const waiters = p.waiters
  const done = new Promise<void>((resolve, reject) => waiters.push({ resolve, reject }))
  done.catch(() => {})
  return done
}

/**
 * Saves this player's progress for a feature. Debounced: the value goes out at most 2 s after the first change since
 * the last send (later calls in that window replace it), at once when the page is hidden (another tab or app; closing
 * the tab hides it first, but the browser may cancel a request still under way as the page unloads, so the last
 * second or two of changes before a close can be lost), and before signing out. Called before the first sign-in check
 * has finished (a moment after load), it waits for it. The promise resolves once the value is stored and rejects with
 * `BAD_FEATURE` (not a feature key), `BAD_PROGRESS` (null, undefined, not JSON, or over 2048 bytes of JSON),
 * `NOT_SIGNED_IN`, `NO_PROFILE`, `RATE_LIMITED` (refused twice) or a network error. You need not catch it.
 */
export function saveProgress(feature: FeatureKey, v: unknown): Promise<void> {
  if (!FEATURE_KEYS.includes(feature)) return refused('BAD_FEATURE', feature, 'not a feature key')
  let json: string | undefined
  try {
    json = v === null || v === undefined ? undefined : JSON.stringify(v)
  } catch {
    json = undefined
  }
  if (json === undefined || json === 'null') return refused('BAD_PROGRESS', feature, 'the value must be JSON and not null')
  const size = bytes(json)
  if (size > PROGRESS_MAX_BYTES) return refused('BAD_PROGRESS', feature, `${size} bytes of JSON; the limit is ${PROGRESS_MAX_BYTES}`)
  if (identityKnown()) return enqueue(feature, json)
  // before the first sign-in check nobody reads as signed in: save as whoever it turns out to be
  const checked = json
  const later = identityReady().then(() => enqueue(feature, checked))
  later.catch(() => {})
  return later
}

/**
 * This player's saved progress for a feature, or `dflt` when there is none (or nobody is signed in). It waits for the
 * first sign-in check, so a load at mount never mistakes "still signing in" for "nothing saved"; load again when
 * `kernel.onUser` says the player changed. A value still waiting to be sent is returned as it is. Rejects with
 * `BAD_FEATURE` for a non-key and on a server or network error: catch it, and don't save a default over progress you
 * couldn't read.
 */
export async function loadProgress<T>(feature: FeatureKey, dflt: T): Promise<T> {
  if (!FEATURE_KEYS.includes(feature)) throw new Error('BAD_FEATURE')
  await identityReady()
  const uid = kernel.userId()
  if (!uid) return dflt
  const p = pending.get(feature)
  if (p && p.uid === uid) return JSON.parse(p.json) as T
  if (kernel.mode === 'local') return kernel.kv.read<T | null>(storageKey(uid, feature), null) ?? dflt
  await sending.get(feature) // one being sent lands first
  const data = await kernel.rpc<T | null>('load_activity', { p_feature: feature })
  return data ?? dflt
}

/** Sends everything still waiting (the page is going away or into the background). */
function flushAll() {
  for (const f of [...pending.keys()]) flush(f)
}

/**
 * @internal Sends every value still waiting and resolves once each feature's sends have finished, stored or failed:
 * the sign-out path runs it while the session still holds (activity/store.ts). Never rejects.
 */
export async function flushProgress(): Promise<void> {
  flushAll()
  await Promise.all([...sending.values()])
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', flushAll)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAll()
  })
}
