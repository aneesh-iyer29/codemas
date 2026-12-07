import { useSyncExternalStore } from 'react'

// One clock for the whole client, so the local demo can pretend it's a different day with ?asof=.
// The server never trusts this: release gating and scoring use the database clock.
let offset = 0

export const now = () => new Date(Date.now() + offset)

export function setNow(d: Date) {
  offset = d.getTime() - Date.now()
}

// A shared ticker so countdowns and unlocks re-render without each component running its own timer.
let tick = 0
const listeners = new Set<() => void>()
setInterval(() => {
  tick++
  listeners.forEach((l) => l())
}, 1000)

/** Re-renders the caller every `everySeconds` seconds; returns the current time. */
export function useClock(everySeconds = 1): Date {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => Math.floor(tick / everySeconds),
  )
  return now()
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00'
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const hms = [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
  return d > 0 ? `${d}d ${hms}` : hms
}
