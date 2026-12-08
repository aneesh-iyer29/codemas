/**
 * Build-once cache for the frontier's geometry (the scene can remount while sectors stream in; this keeps
 * every heavy build to a single run), with dev-only load timing that stays silent unless the URL has ?ftime.
 */
const ON = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('ftime')
const cache = new Map<string, unknown>()

export function built<T>(label: string, f: () => T): T {
  if (cache.has(label)) return cache.get(label) as T
  const t0 = ON ? performance.now() : 0
  const out = f()
  cache.set(label, out)
  if (ON) console.warn(`[frontier] ${label}: ${(performance.now() - t0).toFixed(1)} ms`)
  return out
}
