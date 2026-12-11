/**
 * The visitors' book in the sky bath (springs.md §6.5 and §6.6, build-springs.md items 8 and 9, migration 0010):
 * `bookApi()` picks by `kernel.mode`.
 * - `supabaseBook`: the edition's read_book and sign_book through `kernel.rpc`. Each rejects with the server's code
 *   (NOT_SIGNED_IN, NOT_RELEASED, NOT_FOUND or NO_PROFILE, all the framework's, so springs registers none), or with
 *   BAD_ANSWER for an answer of the wrong shape.
 * - `localBook`: this browser's book in `kernel.kv`, with the server's rules: one signature per player, which signing
 *   again moves to now at most once a minute, and usernames for signed-in readers only. Demo builds keep theirs under
 *   `book:<id>:demo`, seeded on first use with three of the demo names. Production's local mode keeps `book:<id>`,
 *   which starts empty and never holds a name nobody signed (FEATURES §2.12). Its times are this machine's real clock,
 *   not the demo's pinned day: the book shows no dates, and real time keeps "today" true from one visit to the next.
 */
import { kernel, type Kernel } from '../../activity'

/** The books: one, in the sky bath on the steam stair's summit (0010's check). */
export const BOOKS = ['sky-bath'] as const
export type BookId = (typeof BOOKS)[number]

/**
 * What a book shows: how many signed in the last 24 hours and in all, whether the reader is among them, and the
 * newest signers' usernames, newest first. A reader who isn't signed in gets no names.
 */
export interface BookInfo {
  today: number
  total: number
  mine: boolean
  recent: string[]
}
export interface BookApi {
  read(book: BookId): Promise<BookInfo>
  /** Signs the book for the signed-in player, then answers as `read` does. */
  sign(book: BookId): Promise<BookInfo>
}

/** The server's numbers (0010): the recent list's length, the window "today" counts, and how long a signature stays
 *  put before signing again moves it to now. */
export const RECENT_MAX = 8
export const TODAY_MS = 24 * 3_600_000
export const RESIGN_MS = 60_000

const isBook = (b: unknown): b is BookId => (BOOKS as readonly unknown[]).includes(b)
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** A server answer as a `BookInfo`; BAD_ANSWER when it isn't one. */
export function parseBook(a: unknown): BookInfo {
  const o: Record<string, unknown> = a && typeof a === 'object' ? (a as Record<string, unknown>) : {}
  const today = count(o.today)
  const total = count(o.total)
  const mine = o.mine
  const recent: unknown = o.recent
  if (today === null || total === null || today > total || typeof mine !== 'boolean') throw new Error('BAD_ANSWER')
  if (!Array.isArray(recent) || recent.length > RECENT_MAX || !recent.every((u) => typeof u === 'string')) throw new Error('BAD_ANSWER')
  return { today, total, mine, recent: recent.slice() }
}

export function supabaseBook(k: Kernel): BookApi {
  const call = async (fn: 'read_book' | 'sign_book', book: BookId) => {
    if (!isBook(book)) throw new Error('NOT_FOUND')
    return parseBook(await k.rpc<unknown>(fn, { p_book: book }))
  }
  return {
    read: (book) => call('read_book', book),
    async sign(book) {
      // the server would refuse with 42501 (NOT_SIGNED_IN); saying so here saves the round trip
      if (k.userId() === null) throw new Error('NOT_SIGNED_IN')
      return call('sign_book', book)
    },
  }
}

/** One signature in a local book: the player's id, their username when they signed, and when (epoch ms). */
type Sig = { id: string; u: string; at: number }
type Rec = { v: 1; sigs: Sig[] }

/** The demo book's first signers (backend.ts's demo names), with how many hours before its first opening they
 *  signed: 2 hours, yesterday and 3 days (springs.md §6.6). */
export const DEMO_SIGNERS: readonly (readonly [name: string, hoursAgo: number])[] = [
  ['frostbyte', 2],
  ['patristocrat', 27],
  ['mistletoe_hill', 72],
]

const isSig = (s: unknown): s is Sig => {
  const o = s as Partial<Sig> | null
  return !!o && typeof o.id === 'string' && typeof o.u === 'string' && typeof o.at === 'number' && Number.isFinite(o.at)
}
/** The newest first, then by name (as read_book orders them). */
const newest = (a: Sig, b: Sig) => b.at - a.at || (a.u < b.u ? -1 : a.u > b.u ? 1 : 0)

/** `now` is for tests; the book runs on this machine's clock (see the header). */
export function localBook(k: Kernel, now: () => number = Date.now): BookApi {
  const key = (book: BookId) => `book:${book}${k.demo ? ':demo' : ''}`
  const seeded = (t: number): Rec => ({
    v: 1,
    sigs: k.demo ? DEMO_SIGNERS.map(([u, h]) => ({ id: `fake:${u}`, u, at: t - h * 3_600_000 })) : [],
  })
  /** The record as stored, or a new one (the demo's seeded) when there's none to read. */
  const fresh = (r: Rec | null, t: number): Rec =>
    r && r.v === 1 && Array.isArray(r.sigs) ? { v: 1, sigs: r.sigs.filter(isSig) } : seeded(t)
  const info = (r: Rec, t: number): BookInfo => {
    const id = k.userId()
    // the reader's own signature under their name as it is now (the server joins today's profiles)
    const sigs = r.sigs.map((s) => (id !== null && s.id === id ? { ...s, u: k.username() ?? s.u } : s))
    return {
      today: sigs.filter((s) => s.at > t - TODAY_MS).length,
      total: sigs.length,
      mine: id !== null && sigs.some((s) => s.id === id),
      recent: id === null ? [] : sigs.sort(newest).slice(0, RECENT_MAX).map((s) => s.u),
    }
  }
  return {
    async read(book) {
      if (!isBook(book)) throw new Error('NOT_FOUND')
      const t = now()
      const r0 = k.kv.read<Rec | null>(key(book), null)
      // a demo book is seeded once, under the lock, so two tabs opening it together agree (as lake's pile is)
      if (k.demo && !(r0 && r0.v === 1)) await k.kv.update<Rec | null>(key(book), null, (r) => fresh(r, t)).catch(() => {})
      return info(fresh(k.kv.read<Rec | null>(key(book), null), t), t)
    },
    async sign(book) {
      if (!isBook(book)) throw new Error('NOT_FOUND')
      const id = k.userId()
      if (id === null) throw new Error('NOT_SIGNED_IN')
      const u = k.username()
      if (u === null) throw new Error('NO_PROFILE')
      const t = now()
      const r = await k.kv.update<Rec | null>(key(book), null, (r0) => {
        const rec = fresh(r0, t)
        const old = rec.sigs.find((s) => s.id === id)
        if (old && t - old.at < RESIGN_MS) return rec
        return { v: 1, sigs: [...rec.sigs.filter((s) => s.id !== id), { id, u, at: t }] }
      })
      return info(fresh(r, t), t)
    },
  }
}

export const bookApi = (k: Kernel = kernel): BookApi => (k.mode === 'supabase' ? supabaseBook(k) : localBook(k))
