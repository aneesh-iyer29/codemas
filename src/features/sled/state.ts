/**
 * The sled's own state (sled.md §3.6–§3.9, build-sled.md item 9): what this player did on the hill today, kept on
 * this device in `kernel.kv` under `sled:<day>:<player>` in every build, and the little store the activity's HUD
 * reads. The door opens for whoever has `arrived` on today's day; the server's `my_sled()` joins it (`mergeServerDay`,
 * from api.ts), so a run on another device opens it here too.
 */
import { kernel, type Kernel } from '../../activity'
import { currentDay } from '../../lib/config'
import { now } from '../../lib/clock'

export type Assist = 0 | 1 | 2
export type Cause = 'tree' | 'edge' | 'gap' | 'other'

export interface SledDay {
  /** the fastest unassisted run today (ms) */
  best: number | null
  /** the fastest run with any assist (ms) */
  bestAny: number | null
  runs: number
  crashes: number
  /** the assist chosen today (0 full run, 1 easier, 2 guide); it stays for the day */
  assist: Assist
  /** crashes on the easier run today (the guide is offered at the 4th) */
  easierCrashes: number
  arrived: boolean
  /** the furthest s reached today (the bar's tick) */
  furthest: number
  /** the tips already shown today, by cause */
  tips: Cause[]
  /** the offers already made today: 1 the easier run, 2 the guide */
  offered: number
  /** the intro card has been seen today */
  intro: boolean
}

export const EMPTY_DAY: SledDay = {
  best: null,
  bestAny: null,
  runs: 0,
  crashes: 0,
  assist: 0,
  easierCrashes: 0,
  arrived: false,
  furthest: 0,
  tips: [],
  offered: 0,
  intro: false,
}

/** Today's released day (0 before Day 1), on the client's clock. */
export const today = (): number => currentDay(now())

/** The device key for `day` and the signed-in player of `k` (or this device's guest). */
export const dayKey = (day: number, k: Kernel = kernel): string => `sled:${day}:${k.userId() ?? 'guest'}`

const clean = (v: Partial<SledDay> | null | undefined): SledDay => {
  const d = { ...EMPTY_DAY, ...(v && typeof v === 'object' ? v : {}) }
  if (d.assist !== 1 && d.assist !== 2) d.assist = 0
  // a copy, so a change never reaches the stored value or EMPTY_DAY
  d.tips = Array.isArray(d.tips) ? d.tips.slice() : []
  return d
}

export function loadDay(day = today()): SledDay {
  return clean(kernel.kv.read<Partial<SledDay> | null>(dayKey(day), null))
}

/** Changes today's record (read, change, write as one step in this tab, under a Web Lock across tabs). */
export function changeDay(f: (d: SledDay) => void, day = today()): void {
  void kernel.kv.update<Partial<SledDay> | null>(dayKey(day), null, (v) => {
    const d = clean(v)
    f(d)
    return d
  })
}

/**
 * The server's word on the player's `day` (my_sled, or record_sled_run's answer) joins this device's record: arrived
 * on either, the faster best of the two. The rest (the assist chosen, tips, offers) stays this device's.
 */
export function mergeServerDay(k: Kernel, srv: { day: number; best: number | null; arrived: boolean }): Promise<unknown> {
  return k.kv.update<Partial<SledDay> | null>(dayKey(srv.day, k), null, (v) => {
    const d = clean(v)
    if (srv.arrived) d.arrived = true
    if (srv.best !== null && (d.best === null || srv.best < d.best)) d.best = srv.best
    if (srv.best !== null && (d.bestAny === null || srv.best < d.bestAny)) d.bestAny = srv.best
    return d
  })
}

/** Has this player reached the bottom today (the door is open for them)? `?sledDoor=open|shut` overrides in dev. */
export function arrivedToday(): boolean {
  const force = DOOR_FORCE
  if (force) return force === 'open'
  return loadDay().arrived
}
const DOOR_FORCE: 'open' | 'shut' | null = (() => {
  if (!import.meta.env.DEV || typeof location === 'undefined') return null
  const v = new URLSearchParams(location.search).get('sledDoor')
  return v === 'open' || v === 'shut' ? v : null
})()

/**
 * Is the house door open for this player today (sled.md §3.9 "Open rule" and "No hard locks")? Open once they have
 * reached the bottom, or when the ride's chunk failed to load three times in a row today. `?sledDoor=open|shut`
 * overrides in dev.
 */
export function doorOpenToday(): boolean {
  if (DOOR_FORCE) return DOOR_FORCE === 'open'
  return loadDay().arrived || failOpenToday()
}

/**
 * After a run that reached the bottom on day `arrivedOn`: is the door open now? Yes while that day lasts (its record
 * may still be on its way to the store); after noon only if the new day's record opens it.
 */
export function doorOpenSince(arrivedOn: number): boolean {
  if (DOOR_FORCE) return DOOR_FORCE === 'open'
  return today() === arrivedOn || doorOpenToday()
}

/** This device's failed loads of the ride today, in a row (a load that works clears it). */
const failKey = (day: number): string => `sled:loadfail:${day}`
const FAILS_TO_OPEN = 3

/** Counts the ride's chunk loading or failing; the third failure in a row opens the door for the day, logged. */
export function noteLoad(ok: boolean): void {
  const key = failKey(today())
  const n = kernel.kv.read<number>(key, 0)
  if (ok) {
    if (n) kernel.kv.write(key, undefined)
    return
  }
  kernel.kv.write(key, n + 1)
  if (n + 1 === FAILS_TO_OPEN) console.error(`[codemas] sled: the ride failed to load ${FAILS_TO_OPEN} times in a row, so the house door opens for today`)
}

export const failOpenToday = (): boolean => kernel.kv.read<number>(failKey(today()), 0) >= FAILS_TO_OPEN

/** Hears changes to today's record (this tab and others), the player changing, and the day turning over. */
export function onDayRecord(cb: () => void): () => void {
  let key = dayKey(today())
  let off = kernel.kv.subscribe(key, cb)
  const re = () => {
    const k = dayKey(today())
    if (k === key) return
    off()
    key = k
    off = kernel.kv.subscribe(key, cb)
    cb()
  }
  const offUser = kernel.onUser(re)
  const timer = setInterval(re, 5000)
  return () => {
    off()
    offUser()
    clearInterval(timer)
  }
}

/** "0:52.8" */
export function fmtTime(ms: number): string {
  const t = Math.max(0, Math.round(ms / 100))
  const m = Math.floor(t / 600)
  const s = Math.floor((t % 600) / 10)
  return `${m}:${String(s).padStart(2, '0')}.${t % 10}`
}

// ---- the activity HUD's store: what the Hud draws besides the capsule (cards, the caption, the skip button) -------

export type Card = 'intro' | 'easier' | 'guide' | null
/** One row of "Fastest today": a display name and a time (ms). */
export interface BoardRow {
  username: string
  best: number
}
export interface HudView {
  card: Card
  /** the caption over the scene ("You made it down"), also announced */
  caption: string | null
  /** an announcement only (the veil's own captions show on it) */
  say: string | null
  /** the glide is running: show the skip button */
  skip: boolean
  assist: Assist
  /** an assist was offered today and isn't on: the ready state offers it again */
  unlocked: Assist
  /** sitting at the top, ready to push off */
  ready: boolean
  /** the run's own paused sheet is up: Enter is its Resume, so the HUD's buttons leave the key alone */
  sheet: boolean
  /** today's fastest for the intro card's "Fastest today", fastest first (api.ts, asked as the ride starts); empty hides it */
  board: readonly BoardRow[]
}
let view: HudView = { card: null, caption: null, say: null, skip: false, assist: 0, unlocked: 0, ready: false, sheet: false, board: [] }
const subs = new Set<() => void>()
export const hudView = (): HudView => view
export function setHudView(p: Partial<HudView>): void {
  let changed = false
  for (const k in p) {
    const key = k as keyof HudView
    if (view[key] !== p[key]) changed = true
  }
  if (!changed) return
  view = { ...view, ...p }
  subs.forEach((f) => f())
}
export function subscribeHud(f: () => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

/** The HUD's buttons call back into the running activity through these (set by SledActivity on enter). */
export const hudActions: { choose(card: Exclude<Card, null>, yes: boolean): void; skip(): void; setAssist(a: Assist): void; leave(): void } = {
  choose: () => {},
  skip: () => {},
  setAssist: () => {},
  leave: () => {},
}
