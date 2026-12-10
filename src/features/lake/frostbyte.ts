/**
 * The demo's fisher at long-2 (fishing.md §6 "Local fisher bot"; build-lake change 6): `bot:frostbyte`, a synthetic
 * remote in frostbyte's blue coat, drawn by the same presence view and hole dressing as any other fisher. It loops
 * drop, wait, bite and reel, and brings up boots and fish; when a fake gift from long-2 lands under the tree, it plays
 * that gift's reveal (the fake arrivals at long-2 are frostbyte's, lakePile.ts `fakeGift`). Local demo only
 * (`kernel.mode === 'local'` and `kernel.demo`), and only where injectRemote takes demo players (other players on, and
 * `demoPlayers()`: wherever the demo is on, the public demo build included, unless `?bots=0`), so it never fishes
 * unseen. Bots never count toward who's online. Dev: `__codemas.frostbyte.reveal(code)`.
 */
import { injectRemote, kernel, removeRemote, worldNow } from '../../activity'
import { demoPlayers } from '../../activity/presence'
import { SHOW_OTHER_PLAYERS } from '../../lib/config'
import { DEFAULT_AVATAR, type PlayerState } from '../../lib/types'
import { fishingHoles } from './holes'
import { BOT_HOLE, FAKE_FISHERS, REVEAL_CODE } from './lakePile'
import { usePile } from './pileStore'
import { PH } from './sim'
import { addTick } from './ticks'
import { devHold } from './frame'

/** frostbyte, the first of the demo's fake fishers, at the bot's hole (long-2). */
export const FROSTBYTE = { id: `bot:${FAKE_FISHERS[0].username}`, username: FAKE_FISHERS[0].username, coat: FAKE_FISHERS[0].coat, hole: BOT_HOLE }
/** How long each phase lasts, s (the reveal as long as a player's card). */
const DROP = 2.4
const BITE = 0.7
const REVEAL = 2.8
/** Re-sends a second while reeling, so the rod's tension moves (a player sends at 8 Hz). */
const SEND_HZ = 8

/** Starts the bot when the demo allows it; returns the stop (idempotent). */
export function startFrostbyte(): () => void {
  if (kernel.mode !== 'local' || !kernel.demo || !SHOW_OTHER_PLAYERS || !demoPlayers()) return () => {}
  const holes = fishingHoles()
  const i = holes.findIndex((h) => h.id === FROSTBYTE.hole)
  const h = holes[i]
  if (!h) return () => {}
  const n = [0]
  const act = { k: 'fish' as const, s: i, ph: PH.DROP as number, t0: worldNow(), n }
  const state: PlayerState = {
    id: FROSTBYTE.id,
    username: FROSTBYTE.username,
    avatar: { ...DEFAULT_AVATAR, coat: FROSTBYTE.coat, hatStyle: 'earmuffs' },
    p: [h.seat[0], h.seatY + 1.15, h.seat[1]],
    yaw: h.face,
    moving: false,
    t: worldNow(),
    act,
  }
  let left = DROP
  let since = 0
  let catches = 0
  const send = () => {
    state.t = worldNow()
    injectRemote(state)
  }
  const enter = (ph: number, secs: number, v = 0) => {
    act.ph = ph
    act.t0 = worldNow()
    n[0] = v
    left = secs
    send()
  }
  send()
  const offTick = addTick((dt, t) => {
    left -= dt
    if (act.ph === PH.REEL) {
      // the line's tension rides up and down as it fights
      n[0] = Math.round((0.55 + 0.3 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 7.1)) * 100) / 100
      since += dt
      if (since >= 1 / SEND_HZ) {
        since = 0
        send()
      }
    }
    if (left > 0) return
    if (act.ph === PH.DROP) enter(PH.WAIT, 3 + Math.random() * 6)
    else if (act.ph === PH.WAIT) enter(PH.BITE, BITE)
    else if (act.ph === PH.BITE) enter(PH.REEL, 4 + Math.random() * 2)
    else if (act.ph === PH.REEL) enter(PH.LANDED, REVEAL, catches++ % 2 ? REVEAL_CODE.FISH : REVEAL_CODE.BOOT)
    else enter(PH.DROP, DROP)
  })
  // a fake gift from long-2 just landed under the tree: that was frostbyte's, so it comes up here now
  const offPile = usePile.subscribe((s, prev) => {
    if (s.arrivals === prev.arrivals || !s.arrivals.length) return
    const a = s.arrivals[s.arrivals.length - 1]
    if (a.source !== 'fake' || a.gift?.hole !== FROSTBYTE.hole) return
    enter(PH.LANDED, REVEAL, a.gift.golden ? REVEAL_CODE.GOLDEN : a.gift.wrap)
  })
  force = (code) => enter(PH.LANDED, REVEAL, code)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    force = null
    offTick()
    offPile()
    removeRemote(FROSTBYTE.id)
  }
}

/** Dev: makes the running bot land this now. */
let force: ((code: number) => void) | null = null

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  w.__codemas ??= {}
  w.__codemas.frostbyte = {
    /**
     * frostbyte brings this up now: a wrap 0–47, 48 golden, 49 a boot, 50 a fish. `holdAt` (s) pins the catch at that
     * moment of its flight for a screenshot (-1, the default, lets it run). False when the bot isn't running.
     */
    reveal(code = 0, holdAt = -1) {
      if (!force) return false
      devHold.reveal = holdAt
      force(Math.max(0, Math.min(REVEAL_CODE.FISH, Math.round(code))))
      return true
    },
    /** Pretends a fake gift fished at `hole` just landed under the tree (an arrival only: the pile doesn't change). */
    arrive(hole: string = FROSTBYTE.hole, wrap = 7) {
      const s = usePile.getState()
      const g = s.pile.find((x) => x)
      if (!g) return false
      const gift = { ...g, hole, wrap, golden: false }
      usePile.setState({ arrivals: [...s.arrivals, { slot: g.slot, gift, replaced: null, source: 'fake', at: performance.now() }] })
      return true
    },
  }
}
