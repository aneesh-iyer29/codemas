/**
 * The quality tier (FEATURES.md §2.10). 'low' on coarse pointers (phones and tablets), with `?quality=low`, or after
 * a PerformanceMonitor decline, which is remembered on this device for a week. `?quality=high` overrides all three.
 *
 * World.tsx applies the tier the page loaded with from the first frame (dpr 1, a 1024 shadow map, no multisampling,
 * no N8AO, snow ×0.35, Detail ranges ×0.7, forest near 60). A decline during a session changes only what is cheap to
 * change (dpr, N8AO, snow, Detail ranges); the shadow map, multisampling and the forest follow on the next load.
 * Features honour `quality()` for their extras.
 */
import { getSetting, setSetting } from './settings'

export type Quality = 'high' | 'low'

const DECLINE_KEY = 'quality-declined'
const DECLINE_KEEP_MS = 7 * 24 * 3600 * 1000

function atLoad(): Quality {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null
  if (q === 'low' || q === 'high') return q
  if (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) return 'low'
  const declined = getSetting<number>(DECLINE_KEY, 0)
  return typeof declined === 'number' && Date.now() - declined < DECLINE_KEEP_MS ? 'low' : 'high'
}

const LOAD: Quality = atLoad()
let current: Quality = LOAD
const subs = new Set<(q: Quality) => void>()

/** The tier now. */
export function quality(): Quality {
  return current
}

/** The tier the page loaded with: what the shadow map and multisampling follow until a reload. */
export function loadQuality(): Quality {
  return LOAD
}

/**
 * What `<Detail>` ranges (places/kit.tsx) multiply by: 0.7 on the low tier, else 1. Read every frame, so a decline
 * mid-session applies at once.
 */
export function lodScale(): number {
  return current === 'low' ? 0.7 : 1
}

export function onQuality(cb: (q: Quality) => void): () => void {
  subs.add(cb)
  return () => {
    subs.delete(cb)
  }
}

/**
 * World.tsx's PerformanceMonitor decline (once the world has settled): drops to 'low' for the rest of the session,
 * and remembers it for the next load when `remember`. `?quality=high` keeps 'high'. Returns whether the tier dropped.
 */
export function declineQuality(remember: boolean): boolean {
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('quality') === 'high'
  if (forced) return false
  if (remember) setSetting(DECLINE_KEY, Date.now())
  if (current === 'low') return false
  current = 'low'
  subs.forEach((cb) => cb(current))
  return true
}
