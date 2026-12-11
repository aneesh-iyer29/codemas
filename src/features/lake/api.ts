/**
 * The gift pile's client API (fishing.md §9, build-lake.md change 2): `localLake` keeps the pile in `kernel.kv` (shared
 * by this browser's tabs through `storage` events), `supabaseLake` (supabaseLake.ts, migration 0008) in the edition's
 * `lake_gifts` table. `lakeApi()` picks by `kernel.mode`; dev and shot builds' `?pile=N` gets a fixed in-memory pile
 * instead.
 *
 * Local records: `lake-pile` in production local mode (starts empty, never any fakes), `lake-pile:demo` in demo builds
 * (seeded with the fake fishers, who keep arriving now and then). One record: `{ v: 1, seededAt, fakes, lastFakeAt, gifts }`.
 */
import { kernel, type Kernel } from '../../activity'
import { useGame } from '../../lib/store'
import { currentDay, releaseAt } from '../../lib/config'
import { now as clockNow } from '../../lib/clock'
import { DEFAULT_AVATAR } from '../../lib/types'
import type { CatchInput, CatchResult, LakeApi, LakeGift, Pile, PileChange } from './types'
import { AVOID_MAX, chooseSlot, cleanPile, demoPile, emptyPile, fakeDelay, fakeGift, FAKE_MAX, HOLE_RE, PILE_CAP, pileCount, rollGolden, seedPile } from './lakePile'
import { supabaseLake, type OwnLook, type WatchLook } from './supabaseLake'

/** The server's minimum gap between one player's catches (ms); the local backend keeps the same rule. */
export const CATCH_GAP_MS = 6000

type Rec = { v: 1; seededAt: number; fakes: number; lastFakeAt: number; gifts: (LakeGift | null)[] }

/** The client clock (follows `?asof` in demos), for seeding and fake arrivals; catches stamp real time. */
const now = () => clockNow().getTime()
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function me(k: Kernel): { id: string; username: string; coat: string } {
  const id = k.userId()
  if (!id) throw new Error('NOT_SIGNED_IN')
  const coat = useGame.getState().profile?.avatar.coat ?? DEFAULT_AVATAR.coat
  return { id, username: k.username() ?? 'you', coat: /^#[0-9a-fA-F]{6}$/.test(coat) ? coat.toLowerCase() : DEFAULT_AVATAR.coat }
}

function checkInput(c: CatchInput) {
  if (!Number.isInteger(c.wrap) || c.wrap < 0 || c.wrap > 47) throw new Error('BAD_CATCH')
  if (c.quality !== 0 && c.quality !== 1 && c.quality !== 2) throw new Error('BAD_CATCH')
  if (!HOLE_RE.test(c.hole)) throw new Error('BAD_CATCH')
  if (c.avoid.length > AVOID_MAX || c.avoid.some((s) => !Number.isInteger(s) || s < 0 || s >= PILE_CAP)) throw new Error('BAD_CATCH')
}

/** Compares two piles slot by slot and reports each change. */
function diff(prev: Pile, next: Pile, source: (g: LakeGift) => PileChange['source'], cb: (c: PileChange) => void) {
  for (let s = 0; s < PILE_CAP; s++) {
    const a = prev[s]
    const b = next[s]
    if (a === b || (a && b && a.userId === b.userId && a.caughtAt === b.caughtAt && a.wrap === b.wrap && a.golden === b.golden)) continue
    cb({ slot: s, gift: b, replaced: a, source: b ? source(b) : 'remote' })
  }
}

/** The Day 1 release in ms (the seed's earliest catches). */
const day1 = () => releaseAt(1).getTime()

export function localLake(k: Kernel): LakeApi {
  const demo = k.demo
  const key = demo ? 'lake-pile:demo' : 'lake-pile'
  const blank = (): Rec => ({ v: 1, seededAt: 0, fakes: 0, lastFakeAt: 0, gifts: emptyPile() })
  /** The record, seeded on first use in demo builds. */
  const fresh = (r: Rec | null): Rec => {
    if (r && r.v === 1 && Array.isArray(r.gifts)) return { ...r, gifts: cleanPile(r.gifts) }
    if (!demo) return blank()
    const t = now()
    return { v: 1, seededAt: t, fakes: 0, lastFakeAt: t, gifts: seedPile(currentDay(new Date(t)), t, day1()) }
  }
  let known: Pile = cleanPile(fresh(k.kv.read<Rec | null>(key, null)).gifts)
  let lastCatch = 0
  /** Slots my own catches just wrote, so the change reads as 'me' (not 'remote', which another tab of mine would be). */
  const mine = new Set<number>()
  const subs = new Set<(c: PileChange) => void>()
  let fakeTimer: ReturnType<typeof setInterval> | null = null
  let unsub: (() => void) | null = null

  const sourceOf = (g: LakeGift): PileChange['source'] => (g.userId.startsWith('fake:') ? 'fake' : mine.delete(g.slot) ? 'me' : 'remote')
  const refresh = () => {
    const next = cleanPile(fresh(k.kv.read<Rec | null>(key, null)).gifts)
    const prev = known
    known = next
    diff(prev, next, sourceOf, (c) => subs.forEach((cb) => cb(c)))
  }
  /** Demo only: now and then a fake fisher's gift arrives, into a free slot, never replacing anything. */
  const fakeTick = () => {
    void k.kv
      .update<Rec | null>(key, null, (r0) => {
        const r = fresh(r0)
        const t = now()
        if (r.fakes >= FAKE_MAX || t < r.lastFakeAt + fakeDelay(r.fakes)) throw new Error('NOT_YET')
        const slot = r.gifts.findIndex((g) => !g)
        if (slot < 0) throw new Error('NOT_YET')
        const gifts = r.gifts.slice()
        gifts[slot] = fakeGift(r.fakes, slot, t)
        return { ...r, fakes: r.fakes + 1, lastFakeAt: t, gifts }
      })
      .catch(() => {})
  }

  return {
    shared: false,
    ownerKey: () => k.userId(),
    async load() {
      const r0 = k.kv.read<Rec | null>(key, null)
      if (demo && !(r0 && r0.v === 1)) {
        // seed once, under the lock, so two tabs opening together agree
        await k.kv.update<Rec | null>(key, null, (r) => (r && r.v === 1 ? r : fresh(null))).catch(() => {})
      }
      known = cleanPile(fresh(k.kv.read<Rec | null>(key, null)).gifts)
      return known.slice()
    },
    async catchGift(c) {
      checkInput(c)
      const who = me(k)
      const t0 = now()
      if (t0 - lastCatch < CATCH_GAP_MS) throw new Error('RATE_LIMITED')
      lastCatch = t0
      await wait(120)
      let result: CatchResult | null = null
      await k.kv.update<Rec | null>(key, null, (r0) => {
        const r = fresh(r0)
        const pick = chooseSlot(r.gifts, c.avoid)
        if (!pick) throw new Error('PILE_FULL')
        const golden = rollGolden(r.gifts, who.id, c.quality, c.hole, Math.random())
        const gift: LakeGift = { slot: pick.slot, userId: who.id, username: who.username, coat: who.coat, wrap: c.wrap, golden, hole: c.hole, caughtAt: now() }
        const gifts = r.gifts.slice()
        gifts[pick.slot] = gift
        result = { gift, replaced: pick.replaced, count: pileCount(gifts) }
        mine.add(pick.slot)
        return { ...r, gifts }
      })
      if (!result) throw new Error('UNKNOWN')
      return result
    },
    subscribe(cb) {
      subs.add(cb)
      if (!unsub) unsub = k.kv.subscribe(key, refresh)
      if (demo && !fakeTimer) fakeTimer = setInterval(fakeTick, 5000)
      return () => {
        subs.delete(cb)
        if (subs.size) return
        unsub?.()
        unsub = null
        if (fakeTimer) clearInterval(fakeTimer)
        fakeTimer = null
      }
    },
  }
}

/** A fixed pile that never saves (dev and shot `?pile=N`); catches still land, in memory. */
export function memoryLake(n: number): LakeApi {
  let pile = demoPile(n, now())
  const subs = new Set<(c: PileChange) => void>()
  return {
    shared: false,
    ownerKey: () => kernel.userId(),
    async load() {
      return pile.slice()
    },
    async catchGift(c) {
      checkInput(c)
      const who = me(kernel)
      await wait(120)
      const pick = chooseSlot(pile, c.avoid)
      if (!pick) throw new Error('PILE_FULL')
      const gift: LakeGift = { slot: pick.slot, userId: who.id, username: who.username, coat: who.coat, wrap: c.wrap, golden: rollGolden(pile, who.id, c.quality, c.hole, Math.random()), hole: c.hole, caughtAt: now() }
      pile = pile.slice()
      pile[pick.slot] = gift
      subs.forEach((cb) => cb({ slot: pick.slot, gift, replaced: pick.replaced, source: 'me' }))
      return { gift, replaced: pick.replaced, count: pileCount(pile) }
    },
    subscribe(cb) {
      subs.add(cb)
      return () => subs.delete(cb)
    },
  }
}

/**
 * The signed-in player's id, username and coat as the store has them, now and at each change of them: the shared pile
 * asks lake_follow_me after the player's own name or coat changes (0008).
 */
const watchOwnLook: WatchLook = (cb) => {
  // the profile only while it's this player's: setUser stores a new player before their profile loads, and the last
  // player's name and coat under the new id would read as a change of look (an extra lake_follow_me)
  const of = (s: ReturnType<typeof useGame.getState>): OwnLook => {
    const p = s.user && s.profile?.id === s.user.id ? s.profile : null
    return { id: s.user?.id ?? null, username: p?.username ?? null, coat: p?.avatar.coat ?? null }
  }
  let last = of(useGame.getState())
  cb(last)
  return useGame.subscribe((s) => {
    const next = of(s)
    if (next.id === last.id && next.username === last.username && next.coat === last.coat) return
    last = next
    cb(next)
  })
}

let api: LakeApi | null = null
/** The pile's backend for this page (made once). */
export function lakeApi(): LakeApi {
  if (api) return api
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pile') : null
  if (q !== null && (import.meta.env.DEV || new URLSearchParams(location.search).has('shot'))) api = memoryLake(Number(q) || 0)
  else if (kernel.mode === 'supabase' && kernel.db && kernel.sb) api = supabaseLake(kernel, watchOwnLook)
  else api = localLake(kernel)
  return api
}
