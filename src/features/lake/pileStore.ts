/**
 * The pile as this page knows it: loaded once from `lakeApi()`, kept current by its changes, read by the pile renderer,
 * the chalkboard, the session's HUD and the gift tags. Arrivals are kept briefly so the renderer can animate them.
 */
import { create } from 'zustand'
import { kernel } from '../../activity'
import { useGame } from '../../lib/store'
import { lakeApi } from './api'
import { emptyPile, mineCount, pileCount, PILE_CAP } from './lakePile'
import type { LakeGift, Pile, PileChange } from './types'

export type Arrival = PileChange & { at: number }

type PileState = {
  pile: Pile
  loaded: boolean
  count: number
  /** My gifts under the tree. */
  mine: number
  /** Bumped on every change (renderers compare it). */
  version: number
  /** The last few changes, newest last, with `performance.now()` when they came. */
  arrivals: Arrival[]
}

export const usePile = create<PileState>(() => ({ pile: emptyPile(), loaded: false, count: 0, mine: 0, version: 0, arrivals: [] }))

/**
 * Outside demos, a pile that isn't the edition's shared one only ever holds your gifts: production local mode's. There
 * the copy counts "your gifts" instead of "N of 120". Supabase mode has the shared one (`supabaseLake`, migration 0008).
 */
export const yourGiftsOnly = (): boolean => !kernel.demo && !lakeApi().shared

/** Whether a gift is the signed-in player's, by `LakeApi.ownerKey` (on the shared pile, by username). */
export function isMine(g: LakeGift | null | undefined): boolean {
  const k = lakeApi().ownerKey()
  return !!g && !!k && g.userId === k
}

/** "87 of 120 under the tree", or on a pile that's only yours "3 of your gifts under the tree". */
export function pileLine(s: Pick<PileState, 'count' | 'mine'> = usePile.getState()): string {
  if (yourGiftsOnly()) return s.mine ? `${s.mine} of your gifts under the tree` : 'No gifts of yours under the tree yet'
  return `${s.count} of ${PILE_CAP} under the tree`
}

/** The chalkboard's last line: the pile line, or "The tree is full of gifts" at the cap (fishing.md §5). */
export function chalkLine(s: Pick<PileState, 'count' | 'mine'> = usePile.getState()): string {
  return !yourGiftsOnly() && s.count >= PILE_CAP ? 'The tree is full of gifts' : pileLine(s)
}

let started = false
let unsub: (() => void) | null = null

function set(pile: Pile, change: PileChange | null) {
  const me = lakeApi().ownerKey()
  const prev = usePile.getState()
  const count = pileCount(pile)
  const arrivals = change ? [...prev.arrivals.filter((a) => performance.now() - a.at < 4000), { ...change, at: performance.now() }] : prev.arrivals
  usePile.setState({ pile, loaded: true, count, mine: mineCount(pile, me), version: prev.version + 1, arrivals })
  // the moment the tree fills up, live (not on load), everyone online hears about it
  if (change && prev.loaded && prev.count === PILE_CAP - 1 && count === PILE_CAP && !yourGiftsOnly())
    useGame.getState().toast({ title: 'The tree is full of gifts!', body: 'New catches take the place of older ones.', tone: 'gold' })
}

/** Loads the pile and follows it (idempotent). */
export function startPile(): void {
  if (started) return
  started = true
  const api = lakeApi()
  // changes that come before the load finishes are folded in after it
  const early: PileChange[] = []
  let loaded = false
  unsub = api.subscribe((c) => {
    if (!loaded) {
      early.push(c)
      return
    }
    applyChange(c)
  })
  api
    .load()
    .then((pile) => {
      loaded = true
      for (const c of early) pile[c.slot] = c.gift
      set(pile, null)
    })
    .catch((e) => {
      loaded = true
      console.warn('[lake] pile load failed', e)
      set(emptyPile(), null)
    })
  // my gifts go by my key, which on the shared pile is my username: it can come after the id, with the profile
  const recount = () => {
    const s = usePile.getState()
    usePile.setState({ mine: mineCount(s.pile, api.ownerKey()) })
  }
  kernel.onUser(recount)
  useGame.subscribe((s, p) => {
    if (s.profile?.username !== p.profile?.username) recount()
  })
}

/** Folds one change into the pile (also used by the session for its own catch, ahead of the subscription echo). */
export function applyChange(c: PileChange): void {
  const cur = usePile.getState().pile
  const g = cur[c.slot]
  const pile = cur.slice()
  pile[c.slot] = c.gift
  if (g && c.gift && g.caughtAt === c.gift.caughtAt && g.wrap === c.gift.wrap && g.hole === c.gift.hole) {
    // the same catch: the echo of my own, or its catcher's new name or ribbon (0008's profile-follow trigger), which
    // repaints it where it lies instead of landing it again
    if (g.userId === c.gift.userId && g.username === c.gift.username && g.coat === c.gift.coat && g.golden === c.gift.golden) return
    set(pile, null)
    return
  }
  set(pile, c)
}

/** For tests and the dev hook. */
export function stopPile(): void {
  unsub?.()
  unsub = null
  started = false
}

export const giftAt = (slot: number): LakeGift | null => usePile.getState().pile[slot] ?? null
