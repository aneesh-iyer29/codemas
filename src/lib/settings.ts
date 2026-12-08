/**
 * Per-device settings (FEATURES.md §2.15): localStorage `codemas:set:<key>`, JSON. Reads never throw (private mode,
 * a full quota or a bad value give the default), and `useSetting` follows changes from this tab and others.
 */
import { useCallback, useSyncExternalStore } from 'react'

const PREFIX = 'codemas:set:'
const subs = new Map<string, Set<() => void>>()

export function getSetting<T>(key: string, dflt: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? dflt : (JSON.parse(raw) as T)
  } catch {
    return dflt
  }
}

export function setSetting(key: string, v: unknown): void {
  try {
    if (v === undefined) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify(v))
  } catch {
    /* the setting lives for this page only */
  }
  subs.get(key)?.forEach((cb) => cb())
}

function subscribe(key: string, cb: () => void): () => void {
  let set = subs.get(key)
  if (!set) subs.set(key, (set = new Set()))
  set.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFIX + key) cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    set.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** A setting as React state; `set` writes it for every tab on this device. */
export function useSetting<T>(key: string, dflt: T): [T, (v: T) => void] {
  // the raw string is the snapshot, so an unchanged value never re-renders
  const sub = useCallback((cb: () => void) => subscribe(key, cb), [key])
  const raw = useSyncExternalStore(
    sub,
    () => {
      try {
        return localStorage.getItem(PREFIX + key)
      } catch {
        return null
      }
    },
  )
  let value = dflt
  if (raw !== null) {
    try {
      value = JSON.parse(raw) as T
    } catch {
      value = dflt
    }
  }
  return [value, (v: T) => setSetting(key, v)]
}
