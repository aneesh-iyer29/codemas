/**
 * Per-device settings (FEATURES.md §2.15): localStorage `codemas:set:<key>`, JSON. Reads never throw (private mode or a
 * bad value give the default). A write storage refuses (a full quota, a sandbox) holds for this page instead.
 * `useSetting` and `onSetting` follow changes from this tab and others.
 */
import { useCallback, useSyncExternalStore } from 'react'

const PREFIX = 'codemas:set:'
const subs = new Map<string, Set<() => void>>()
/** Raw JSON of writes storage refused, for this page; a later write that sticks clears it. */
const mem = new Map<string, string | null>()

function raw(key: string): string | null {
  if (mem.has(key)) return mem.get(key)!
  try {
    return localStorage.getItem(PREFIX + key)
  } catch {
    return null
  }
}

/** The setting, or `dflt` when it was never set (or can't be read). */
export function getSetting<T>(key: string, dflt: T): T {
  const s = raw(key)
  if (s === null) return dflt
  try {
    return JSON.parse(s) as T
  } catch {
    return dflt
  }
}

/** Sets it for every tab on this device (`undefined` clears it, back to each reader's default). */
export function setSetting(key: string, v: unknown): void {
  const s = v === undefined ? null : JSON.stringify(v)
  try {
    if (s === null) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, s)
    mem.delete(key)
  } catch {
    mem.set(key, s) // the setting lives for this page only
  }
  subs.get(key)?.forEach((cb) => cb())
}

/** Calls `cb` whenever the setting changes, in this tab or another. Returns the unsubscribe. */
export function onSetting(key: string, cb: () => void): () => void {
  let set = subs.get(key)
  if (!set) subs.set(key, (set = new Set()))
  set.add(cb)
  return () => {
    set.delete(cb)
  }
}

/**
 * Another tab wrote a setting (or cleared storage): what it stored wins over a value this page holds because its own
 * write was refused, and that setting's readers hear of it.
 */
function onStorage(e: StorageEvent) {
  if (e.key === null) {
    mem.clear()
    subs.forEach((set) => set.forEach((cb) => cb()))
    return
  }
  if (!e.key.startsWith(PREFIX)) return
  const key = e.key.slice(PREFIX.length)
  mem.delete(key)
  subs.get(key)?.forEach((cb) => cb())
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', onStorage)
  import.meta.hot?.dispose(() => window.removeEventListener('storage', onStorage))
}

/** A setting as React state; `set` writes it for every tab on this device. */
export function useSetting<T>(key: string, dflt: T): [T, (v: T) => void] {
  // the raw string is the snapshot, so an unchanged value never re-renders
  const sub = useCallback((cb: () => void) => onSetting(key, cb), [key])
  const s = useSyncExternalStore(sub, () => raw(key))
  const set = useCallback((v: T) => setSetting(key, v), [key])
  let value = dflt
  if (s !== null) {
    try {
      value = JSON.parse(s) as T
    } catch {
      value = dflt
    }
  }
  return [value, set]
}
