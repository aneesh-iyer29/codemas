/**
 * Whether Codemas Central stands (the station sector mounts it): the departure board hangs on Central's panel, so the
 * feature's World draws it only while Central is there, never in the air over an empty pad (before the station
 * sector mounts Central, or wherever a focused view leaves the sector out).
 */
import { useSyncExternalStore } from 'react'

let standing = 0
const subs = new Set<() => void>()
const notify = () => {
  for (const f of subs) f()
}

/** Central's mount: marks it standing until the returned cleanup runs. */
export function markCentral(): () => void {
  standing++
  notify()
  return () => {
    standing--
    notify()
  }
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

/** Whether Central is mounted right now (re-renders when that changes). */
export function useCentralStanding(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => standing > 0,
    () => false,
  )
}
