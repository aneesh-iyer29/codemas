/**
 * The sled's server half (sled.md "Persistence", build-sled.md items 8 and 9, migration 0004): run tokens, arrivals,
 * the player's day across devices, and "Fastest today". `sledApi()` picks by `kernel.mode`.
 * - `supabaseSled`: the edition's start_sled_run, record_sled_run, my_sled and sled_board through `kernel.rpc`. A
 *   failed call never holds up the ride: the door and the times live on this device first (state.ts), and the server
 *   hears after, of an arrival only while the player who arrived is still signed in. A time the server can't vouch for
 *   (BAD_TIME: a token too young for it) is sent again untimed, so the arrival still counts there. What the server
 *   answers joins this device's record (`mergeServerDay`).
 * - `localSled`: there is no server to tell. "Fastest today" is the demo names' seeded times in demo builds (dev,
 *   `?demo=1`) and hidden in production's local mode, which invents nobody (FEATURES §2.12).
 */
import { kernel, registerErrorCodes, type Kernel } from '../../activity'
import { fmtTime, mergeServerDay, today, type Assist, type BoardRow } from './state'

export type { BoardRow }

registerErrorCodes(['BAD_INPUT', 'BAD_TIME', 'TOO_SOON'])

/** The server's answer to an arrival: today's best (ms, unassisted), arrivals today, whether this one was timed, and
 *  the rank of the best among today's (null without one). */
export interface SledRecord {
  day: number
  best: number | null
  runs: number
  timed: boolean
  rank: number | null
}
/** The player's day on the server (my_sled). */
export interface SledMine {
  day: number
  best: number | null
  runs: number
  arrived: boolean
}
export interface RecordInput {
  /** start's token for this run, or null when none came back */
  token: string | null
  /** the run's time (ms), or null for none */
  ms: number | null
  /** crashes on the way to this arrival */
  crashes: number
  assist: Assist
  /** who arrived (kernel.userId() at the finish). Nothing is sent once someone else is signed in: the token is the
   *  rider's, and under another player it would give them an arrival, and their door on every device, for a run they
   *  never rode */
  user: string | null
}
export interface SledApi {
  /** A run token, asked for at push-off; null when there's none to have (local mode, signed out, not released, offline). */
  start(): Promise<string | null>
  /** Tells the server of one arrival; null when there's no server to tell, it didn't take it, or the player who
   *  arrived has signed out or changed. */
  record(r: RecordInput): Promise<SledRecord | null>
  /** The player's day on the server, merged into this device's record for the door; null when there is none, or when
   *  the player changed before it came back. */
  mine(): Promise<SledMine | null>
  /** Today's fastest, best first: the server's 10, or the demo names' in demo builds; [] hides the list. */
  board(): Promise<BoardRow[]>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The server's range for a time (0004: under 40 s can't be ridden; over 10 minutes isn't a run). */
const MS_MIN = 40_000, MS_MAX = 600_000
/** Refusals that are part of play (before Day 1, no profile yet, too soon), not worth a warning. */
const QUIET = new Set(['NOT_RELEASED', 'NO_PROFILE', 'NOT_SIGNED_IN', 'TOO_SOON'])
function warn(what: string, e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  if (!QUIET.has(m)) console.warn(`[codemas] sled: ${what} failed (${m})`)
}
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)

export function supabaseSled(k: Kernel): SledApi {
  const signedIn = () => k.userId() !== null
  return {
    async start() {
      if (!signedIn()) return null
      try {
        const t = await k.rpc<unknown>('start_sled_run')
        return typeof t === 'string' && UUID.test(t) ? t : null
      } catch (e) {
        warn('start_sled_run', e)
        return null
      }
    },
    async record(r) {
      // the player who arrived, still signed in (the finish's token can come back after a sign-out or a switch)
      const who = r.user
      if (who === null || k.userId() !== who) return null
      // a time only for the full run and within the server's range; anything else arrives untimed
      const ms = r.assist === 0 && r.ms !== null && r.ms >= MS_MIN && r.ms <= MS_MAX ? Math.round(r.ms) : null
      const send = (token: string | null, t: number | null) =>
        k.rpc<Record<string, unknown>>('record_sled_run', {
          p_token: token,
          p_ms: t,
          p_crashes: Math.min(1000, Math.max(0, Math.round(r.crashes) || 0)),
          p_assist: r.assist,
        })
      try {
        let a: Record<string, unknown>
        try {
          a = await send(r.token, ms)
        } catch (e) {
          if (!(e instanceof Error) || e.message !== 'BAD_TIME' || ms === null) throw e
          // the player changed while the refusal came back: sent again, the rider's token would arrive for the next
          if (k.userId() !== who) return null
          // the token couldn't vouch for the time (a refusal keeps nothing): the arrival, untimed, and the token used up
          console.warn(`[codemas] sled: the server didn't take the time ${fmtTime(ms)}; the arrival counts untimed`)
          a = await send(r.token, null)
        }
        const out: SledRecord = { day: int(a?.day) ?? 0, best: int(a?.best_ms), runs: int(a?.runs) ?? 0, timed: a?.timed === true, rank: int(a?.rank) }
        // (an answer that lands after the player changed joins nobody's record: the record is keyed by who's signed in)
        if (out.day > 0 && k.userId() === who) await mergeServerDay(k, { day: out.day, best: out.best, arrived: true })
        return out
      } catch (e) {
        warn('record_sled_run', e)
        return null
      }
    },
    async mine() {
      const who = k.userId()
      if (who === null) return null
      try {
        const m = await k.rpc<Record<string, unknown>>('my_sled')
        // an answer about a player who has since signed out or changed joins nobody's record
        if (k.userId() !== who) return null
        const out: SledMine = { day: int(m?.day) ?? 0, best: int(m?.best_ms), runs: int(m?.runs) ?? 0, arrived: m?.arrived === true }
        if (out.day > 0 && (out.arrived || out.best !== null)) await mergeServerDay(k, out)
        return out
      } catch (e) {
        warn('my_sled', e)
        return null
      }
    },
    async board() {
      try {
        const rows = await k.rpc<unknown>('sled_board')
        const out: BoardRow[] = []
        if (Array.isArray(rows))
          for (const r of rows as Record<string, unknown>[]) {
            const best = int(r?.best_ms)
            if (typeof r?.username === 'string' && best !== null) out.push({ username: r.username, best })
          }
        return out.sort((a, b) => a.best - b.best)
      } catch (e) {
        warn('sled_board', e)
        return []
      }
    },
  }
}

/** The demo's riders: the leaderboard's demo names (backend.ts). */
export const DEMO_RIDERS = ['frostbyte', 'vigenere_vibes', 'patristocrat', 'mistletoe_hill'] as const

/** The demo names' times on `day`, fastest first: each from a hash of (day, name), 0:47.0 to 1:06.0 in tenths. */
export function demoBoard(day: number): BoardRow[] {
  return DEMO_RIDERS.map((username) => {
    let h = 0x811c9dc5
    for (const c of `${day}:${username}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
    return { username, best: 47_000 + (h % 191) * 100 }
  }).sort((a, b) => a.best - b.best || a.username.localeCompare(b.username))
}

export function localSled(k: Kernel): SledApi {
  return {
    start: async () => null,
    record: async () => null,
    mine: async () => null,
    board: async () => (k.demo ? demoBoard(today()) : []),
  }
}

export const sledApi = (k: Kernel = kernel): SledApi => (k.mode === 'supabase' ? supabaseSled(k) : localSled(k))

/**
 * When the door asks for the player's day (`ask`: its `mine()`): now, when the player changes, and when the page comes
 * back to view (a run on the phone while this tab waited), never while it's hidden. Answers the cleanup. SledDoor
 * mounts it with the document and the kernel.
 */
export function watchMine(doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>, k: Pick<Kernel, 'onUser'>, ask: () => void): () => void {
  const shown = () => {
    if (doc.visibilityState === 'visible') ask()
  }
  ask()
  doc.addEventListener('visibilitychange', shown)
  const off = k.onUser(() => ask())
  return () => {
    doc.removeEventListener('visibilitychange', shown)
    off()
  }
}

/** One line of the ready card's "Fastest today". */
export interface FastRow {
  name: string
  time: string
  you: boolean
}
/**
 * The ready card's "Fastest today" (sled.md §7): the 3 fastest, with the player as "You" at their place, and "You"
 * below them when the player isn't among the 3. The player's time is the faster of the board's row for them and
 * `mine` (this device's best, which holds the server's: what the finish toast called "your best today"), so a time
 * the board hasn't got yet (the demo's, signed out, not sent) still takes its place. Equal times keep the board's
 * order, a "You" from this device after the board's own. No board, no list (production's local mode, or nobody yet).
 */
export function fastestRows(board: readonly BoardRow[], me: string | null, mine: number | null): FastRow[] {
  if (!board.length) return []
  const isMe = (u: string) => me !== null && u.toLowerCase() === me.toLowerCase()
  const all: { name: string; best: number; you: boolean }[] = []
  let you: { name: string; best: number; you: boolean } | null = null
  for (const r of board) {
    if (!isMe(r.username)) all.push({ name: r.username, best: r.best, you: false })
    else if (!you) all.push((you = { name: 'You', best: mine === null ? r.best : Math.min(r.best, mine), you: true }))
  }
  if (!you && mine !== null) all.push((you = { name: 'You', best: mine, you: true }))
  all.sort((a, b) => a.best - b.best)
  const top = all.slice(0, 3)
  if (you && !top.includes(you)) top.push(you)
  return top.map((r) => ({ name: r.name, time: fmtTime(r.best), you: r.you }))
}
