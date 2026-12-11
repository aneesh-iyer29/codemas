/**
 * The shared pile (migration 0008): the edition's `lake_gifts`, read through `kernel.db`, written only by the
 * `catch_gift` RPC, and followed by postgres_changes on the private channel `kernel.topic('lake')`.
 *
 * - Account ids stay on the server, as with leaderboard() (0001): rows come without `user_id`, so a gift's `userId`
 *   here is `name:<lowercased username>`. Usernames are unique, and the profile-follow trigger keeps the pile's
 *   names current. `ownerKey()` is the signed-in player's own key, asked at the moment of each check, so a profile
 *   that loads after sign-in still counts.
 * - Only players with a profile hear changes (the topic's policy). Each join and rejoin, and each change of player,
 *   reads the pile again and reports what moved meanwhile, since postgres_changes never replays. A visitor who isn't
 *   signed in reads it once, and again when the tab comes back after a minute or more hidden.
 * - DAILY_LIMIT is remembered for the player it refused, for the rest of that New York day on the server's clock, so
 *   their further catches don't each ask the server. Another account (signed in from another tab, say) asks afresh.
 * - Names and ribbons: the server follows a profile save at most once every 10 s (0008), and `lake_follow_me` catches
 *   up a save that was skipped: FOLLOW_DELAY_MS after this page sees the player's own name or coat change (after the
 *   last change of a burst), and once on its first read for each signed-in player, for a tab closed or reloaded inside
 *   the window. Asked inside the window, it answers the milliseconds left, and the page asks once more just after them:
 *   at most two calls per change or load. An error is only logged, never retried, so a project without the function
 *   costs one failed call per change or load.
 */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { registerErrorCodes, worldNow, type Kernel } from '../../activity'
import { emptyPile, HOLE_RE, PILE_CAP } from './lakePile'
import type { CatchResult, LakeApi, LakeGift, Pile, PileChange } from './types'

registerErrorCodes(['BAD_CATCH', 'DAILY_LIMIT'])

/** The columns a client may read (0008 grants no others). */
export const PILE_COLUMNS = 'slot,username,coat,wrap,golden,hole,caught_at'
/** After a refused join or a closed channel, a fresh one after this long, doubling up to RETRY_MAX (as the world's). */
const RETRY_MIN = 2000
const RETRY_MAX = 32_000
/** Without live changes, the pile is read again when the tab comes back after being hidden this long. */
const STALE_MS = 60_000

/**
 * How long after the signed-in player's own name or coat changes (after the last change of a burst) the page asks
 * `lake_follow_me` to catch up: just past the profile follow's 10 s throttle (0008), so that the call gets through.
 */
export const FOLLOW_DELAY_MS = 11_000
/** The one retry after `lake_follow_me` answers the milliseconds left in the window comes this much after them. */
export const FOLLOW_RETRY_PAD_MS = 250

/** The signed-in player as the page knows them: their id, username and coat (null while unknown). */
export type OwnLook = { id: string | null; username: string | null; coat: string | null }
/** Calls `cb` with the player's look now, then at each change of it; returns the unsubscribe. */
export type WatchLook = (cb: (look: OwnLook) => void) => () => void

/** A player's key on the shared pile. */
export const nameKey = (username: string): string => `name:${username.toLowerCase()}`

/** A Postgres timestamp as PostgREST or Realtime sends it, in epoch ms (NaN if it isn't one). */
export function parseTime(s: unknown): number {
  if (typeof s !== 'string') return NaN
  const t = Date.parse(s)
  // Date.parse wants "+00:00", and Postgres's own text form ends "+00"
  return Number.isFinite(t) ? t : Date.parse(s.replace(/([+-]\d\d)$/, '$1:00'))
}

/**
 * The New York calendar day, `YYYY-MM-DD`, as DAILY_LIMIT counts them: on the server's clock, so a device clock that
 * runs fast near midnight can't carry one day's refusal into the next.
 */
const nyDay = (t = worldNow()): string => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

/** A row (from a read, the RPC's answer or a live change) as a gift, or null if it isn't a valid one. */
export function rowToGift(r: unknown): LakeGift | null {
  if (!r || typeof r !== 'object') return null
  const o = r as Record<string, unknown>
  const { slot, wrap, username, coat, hole } = o
  const caughtAt = parseTime(o.caught_at)
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= PILE_CAP) return null
  if (typeof wrap !== 'number' || !Number.isInteger(wrap) || wrap < 0 || wrap > 47) return null
  if (typeof username !== 'string' || !username || typeof coat !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(coat)) return null
  if (typeof hole !== 'string' || !HOLE_RE.test(hole) || !Number.isFinite(caughtAt)) return null
  return { slot, userId: nameKey(username), username, coat: coat.toLowerCase(), wrap, golden: o.golden === true, hole, caughtAt }
}

const same = (a: LakeGift | null, b: LakeGift | null): boolean =>
  a === b ||
  (!!a && !!b && a.userId === b.userId && a.username === b.username && a.coat === b.coat && a.caughtAt === b.caughtAt &&
    a.wrap === b.wrap && a.golden === b.golden && a.hole === b.hole)

type Change = { eventType?: string; new?: unknown; old?: unknown }
/** catch_gift's answer: the gifts as rows without user_id. */
type Answer = { gift?: unknown; replaced?: unknown; count?: unknown } | null

/** `watchLook` is the player's look (api.ts passes the store's): without it, only the first read asks lake_follow_me. */
export function supabaseLake(k: Kernel, watchLook?: WatchLook): LakeApi {
  const db = k.db
  const sb = k.sb
  if (!db || !sb) throw new Error('LOCAL_MODE')

  /** The pile as last read or heard. */
  const known: Pile = emptyPile()
  /** Slots this tab's catches just wrote, so their echo reads as 'me' (another tab of mine is 'remote'). */
  const mine = new Set<number>()
  const subs = new Set<(c: PileChange) => void>()
  const emit = (c: PileChange) => subs.forEach((cb) => cb(c))
  /**
   * Orders reads and changes: each read and each change takes the next tick. A read keeps the slots that a change
   * touched after the read began, and a read older than the newest one folded in is dropped.
   */
  let tick = 0
  const touchedAt = new Array<number>(PILE_CAP).fill(0)
  let foldedAt = 0
  let lastRead = 0
  /** Whom catch_gift refused with DAILY_LIMIT, and on which New York day: that player's catches that day stop here. */
  let limited: { user: string; day: string } | null = null
  /** Players this page has asked lake_follow_me about, on its first read for them. */
  const followedOnRead = new Set<string>()
  /** The player's look as last seen, and the call waiting on a change of it. */
  let look: OwnLook | null = null
  let followTimer: ReturnType<typeof setTimeout> | null = null
  /** Whose retry `followTimer` is, while it's one (a change's wait is nobody's). */
  let retryFor: string | null = null
  /** Between the first listener and the last leaving: a read that comes back after that asks nothing. */
  let live = false
  let offLook: (() => void) | null = null
  /** Bumped by clearFollow: a lake_follow_me answer from a call made before then starts no retry. */
  let followGen = 0

  const sourceOf = (g: LakeGift | null): PileChange['source'] => (g && mine.delete(g.slot) ? 'me' : 'remote')

  async function read(): Promise<Pile> {
    const { data, error } = await db!.from('lake_gifts').select(PILE_COLUMNS).limit(PILE_CAP)
    if (error) throw new Error(error.message || 'LOAD_FAILED')
    const pile = emptyPile()
    for (const r of (data ?? []) as unknown[]) {
      const g = rowToGift(r)
      if (g) pile[g.slot] = g
    }
    lastRead = Date.now()
    return pile
  }

  /** Folds a read begun at `start` into `known`, reporting each slot that moved when `report`. */
  function fold(next: Pile, start: number, report: boolean) {
    if (start < foldedAt) return
    foldedAt = start
    for (let s = 0; s < PILE_CAP; s++) {
      if (touchedAt[s] > start) continue
      const prev = known[s]
      const g = next[s]
      if (same(prev, g)) continue
      known[s] = g
      if (report) emit({ slot: s, gift: g, replaced: prev, source: sourceOf(g) })
    }
  }

  /**
   * Asks the server to bring the player's gifts up to their name and ribbon (lake_follow_me). Nothing waits on it.
   * Inside the window it answers the milliseconds left, and one retry comes then: not if the wait was dropped since
   * (another player, or the last listener gone: clearFollow), nor while another call is already waiting. A retry that
   * won't come lets that player's next first read ask again. An error is only logged.
   */
  function followMe(retry = true) {
    const user = k.userId()
    if (!user) return
    const gen = followGen
    k.rpc<unknown>('lake_follow_me')
      .then((left) => {
        if (typeof left !== 'number' || !(left > 0)) return
        // the wait was dropped meanwhile (another player, none, or the last listener gone): this player's next first
        // read asks again, so a sign-out and back inside the window isn't left behind
        if (gen !== followGen) return void followedOnRead.delete(user)
        if (!retry || followTimer) return
        retryFor = user
        followTimer = setTimeout(() => {
          followTimer = null
          retryFor = null
          followMe(false)
        }, Math.min(left, FOLLOW_DELAY_MS) + FOLLOW_RETRY_PAD_MS)
      })
      .catch((e) => console.warn('[lake] lake_follow_me failed', e))
  }

  /**
   * After a read: the first one for this player on this page asks lake_follow_me, for a follow that was skipped. Not
   * once the last listener has gone (a read still on its way then); the next listener's own first read asks.
   */
  function followOnFirstRead() {
    const user = k.userId()
    if (!live || !user || followedOnRead.has(user)) return
    followedOnRead.add(user)
    followMe()
  }

  /**
   * Drops the wait for a call, and any retry an answer still on its way would start (`followGen`). A retry dropped
   * here lets its player's next first read ask again.
   */
  function clearFollow() {
    if (followTimer) clearTimeout(followTimer)
    followTimer = null
    if (retryFor) followedOnRead.delete(retryFor)
    retryFor = null
    followGen++
  }

  /**
   * The player's look, now and at each change. A change of their own name or coat (not their profile arriving) asks
   * lake_follow_me FOLLOW_DELAY_MS after the last change of a burst. Another player, or none, drops the wait: the new
   * player's own first read asks for them.
   */
  function onLook(next: OwnLook) {
    const prev = look
    look = next
    if (!prev || prev.id !== next.id) {
      clearFollow()
      return
    }
    if (!next.id || prev.username === null || next.username === null) return
    if (prev.username === next.username && prev.coat === next.coat) return
    clearFollow()
    followTimer = setTimeout(() => {
      followTimer = null
      followMe()
    }, FOLLOW_DELAY_MS)
  }

  async function resync() {
    const start = ++tick
    try {
      fold(await read(), start, true)
      followOnFirstRead()
    } catch (e) {
      // the next join, change of player or return to the tab reads again
      console.warn('[lake] pile read failed', e)
    }
  }

  function onChange(p: Change) {
    const del = p.eventType === 'DELETE'
    const slot = ((del ? p.old : p.new) as { slot?: unknown } | null | undefined)?.slot
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= PILE_CAP) return
    const gift = del ? null : rowToGift(p.new)
    if (!del && !gift) return
    touchedAt[slot] = ++tick
    const prev = known[slot]
    if (same(prev, gift)) {
      // the echo of a catch this tab already folded in
      if (gift) mine.delete(slot)
      return
    }
    known[slot] = gift
    emit({ slot, gift, replaced: prev, source: sourceOf(gift) })
  }

  let ch: RealtimeChannel | null = null
  let retryMs = RETRY_MIN
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let offUser: (() => void) | null = null

  /** Drops the channel; first `ch`, since removing a channel fires CLOSED, which the `ch !== c` guard then ignores. */
  function drop() {
    const c = ch
    ch = null
    if (c) void sb!.removeChannel(c).catch(() => {})
  }

  function open() {
    retryTimer = null
    if (ch || !subs.size || !k.userId()) return
    const c = sb!.channel(k.topic('lake'), { config: { private: true } })
    ch = c
    c.on('postgres_changes', { event: '*', schema: k.schema, table: 'lake_gifts' }, onChange)
    // Phoenix rejoins by itself after a timeout, an error or a dropped socket, and each join reads the pile again. A
    // refused join (no profile yet) or a channel the server closed gets a fresh channel after a growing wait.
    c.subscribe((status, err) => {
      if (ch !== c) return
      if (status === 'SUBSCRIBED') {
        retryMs = RETRY_MIN
        void resync()
      } else if (status === 'CLOSED' || (status === 'CHANNEL_ERROR' && /unauthori[sz]ed|permission/i.test(err?.message ?? ''))) {
        drop()
        retryTimer = setTimeout(open, retryMs * (0.75 + Math.random() / 2))
        retryMs = Math.min(retryMs * 2, RETRY_MAX)
      }
    })
  }

  /** Without live changes (signed out, or the channel down), a pile read over a minute ago is read again on return. */
  function onVisibility() {
    if (document.visibilityState !== 'hidden' && !ch && Date.now() - lastRead > STALE_MS) void resync()
  }

  function start() {
    live = true
    offUser = k.onUser(() => {
      // another player, with their own right to the channel; the last one's wait for lake_follow_me goes
      drop()
      clearFollow()
      if (retryTimer) clearTimeout(retryTimer)
      retryMs = RETRY_MIN
      open()
      void resync()
    })
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    offLook = watchLook ? watchLook(onLook) : null
    open()
  }

  function stop() {
    drop()
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = null
    offUser?.()
    offUser = null
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    offLook?.()
    offLook = null
    look = null
    live = false
    clearFollow()
  }

  return {
    shared: true,
    ownerKey() {
      const n = k.username()
      return n ? nameKey(n) : null
    },
    async load() {
      const start = ++tick
      fold(await read(), start, false)
      followOnFirstRead()
      return known.slice()
    },
    async catchGift(c): Promise<CatchResult> {
      // who asks, and on which day, taken before the wait: another tab can switch accounts meanwhile, and a refusal
      // that comes back just after midnight is the day before's
      const user = k.userId()
      if (!user) throw new Error('NOT_SIGNED_IN')
      const day = nyDay()
      if (limited && limited.user === user && limited.day === day) throw new Error('DAILY_LIMIT')
      let r: Answer
      try {
        r = await k.rpc<Answer>('catch_gift', { p_wrap: c.wrap, p_quality: c.quality, p_hole: c.hole, p_avoid: c.avoid })
      } catch (e) {
        if (e instanceof Error && e.message === 'DAILY_LIMIT') limited = { user, day }
        throw e
      }
      const gift = rowToGift(r?.gift)
      const count = Number(r?.count)
      if (!gift || !Number.isInteger(count)) throw new Error('BAD_ANSWER')
      touchedAt[gift.slot] = ++tick
      if (!same(known[gift.slot], gift)) {
        known[gift.slot] = gift
        mine.add(gift.slot)
      }
      return { gift, replaced: rowToGift(r?.replaced), count }
    },
    subscribe(cb) {
      subs.add(cb)
      if (subs.size === 1) start()
      return () => {
        if (!subs.delete(cb) || subs.size) return
        stop()
      }
    },
  }
}
