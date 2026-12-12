/**
 * What stands on each Gingerbread Lane plot, and when that changes (gingerbread.md §3.8 and §3.9, build-gingerbread
 * changes 1 and 14). No three.js: the lane (lane3d.ts, LaneWorld.tsx) draws what this says.
 *
 * - The plots, in PLOTS order: yours first, then the server's picks (loved, newest, spotlights), then the bakery
 *   samples (lane.ts `composeLane`). "Show on the lane" puts a house on the visitor plot (`placeVisitor`), and it
 *   stays there through refreshes until another is shown or the lane stops (beyond 450 m).
 * - Refreshes: on start; at every hour boundary of `now()` (the spotlights turn); after another player's `gb` event,
 *   at most once per 30 s; at once after your own bake, another tab's bake (local) or a change of player. A failed
 *   read keeps what the lane showed; a lane that never loaded falls back to the samples, silently (§7 "Toasts").
 * - Hearts at the plates: optimistic, then the server's count; rolled back when the server says no.
 * - Modes: 'live'; 'demo' (samples only: `?gbLane=demo` and `?shot=1`, so shots don't depend on anyone's houses);
 *   'max' (the heaviest legal house on every plot, for the census); 'empty' (nothing).
 */
import { canHeart, composeLane, placeVisitor } from './lane'
import type { GbLaneRow, GbRow, GingerbreadApi } from './types'

export type LaneMode = 'live' | 'demo' | 'max' | 'empty'

/** Another player's bake waits at most this long before the lane reads again (ms). */
export const EVENT_DEBOUNCE = 30_000
const HOUR = 3_600_000
/** Past the hour, so the server's clock has turned too (ms). */
const HOUR_SLACK = 1_500

export interface FeedDeps {
  api: Pick<GingerbreadApi, 'mine' | 'lane' | 'samples' | 'heart' | 'subscribe'>
  slots: number
  mode: LaneMode
  /** Epoch ms (lib/clock, so `?asof` moves the hour). */
  now(): number
  /** Runs `f` once after `ms`; returns the cancel. */
  later(f: () => void, ms: number): () => void
  /** Another player's `gb` event (onActivityEvent); returns the unsubscribe. */
  onEvent(cb: () => void): () => void
  /** A bake of yours landed (bakes.ts); returns the unsubscribe. */
  onBakedHere(cb: () => void): () => void
  /** The signed-in player changed; returns the unsubscribe. */
  onUser(cb: () => void): () => void
  /** Whether samples take hearts (api.ts `sampleHearts()`). */
  sampleHearts(): boolean
  /** Mode 'max': the plots' houses (heaviest.ts, loaded only for it). */
  heaviest?: () => GbRow[] | Promise<GbRow[]>
}

export interface LaneFeed {
  /** The row on each plot (null: an empty plot), in PLOTS order. A new array on every change. */
  rows(): readonly (GbLaneRow | null)[]
  /** Calls `cb` after every change of rows(); returns the unsubscribe. */
  subscribe(cb: () => void): () => void
  /** Whether the first read since start() has landed (or failed over to the samples). */
  loaded(): boolean
  /** Starts reading and listening (idempotent). */
  start(): void
  /** Stops, and forgets the rows and the visitor (the lane unloads). */
  stop(): void
  /** Reads the lane again now. Resolves when that read is applied (or dropped as stale). */
  refresh(): Promise<void>
  /** "Show on the lane": the plot that now shows `row` (where it already stands, or the visitor plot). */
  show(row: GbRow): number
  /**
   * Gives or takes back your heart on the house at plot `slot`. Resolves true when sent, false when the plot takes no
   * heart from you (or one is already on its way); rejects with the server's error after rolling back.
   */
  heart(slot: number): Promise<boolean>
  /** Whether plot `slot`'s house takes a heart from you. */
  takesHeart(slot: number): boolean
  /** A heart given or taken back elsewhere (the gallery) landed with this count: the house's plate follows. */
  noteHeart(owner: string, hearted: boolean, hearts: number): void
  /**
   * A house left the gallery (hidden by your report, or your own, removed): it leaves the visitor plot, and the lane
   * reads again.
   */
  forget(owner: string): void
}

const settle = <T>(p: Promise<T>, dflt: T): Promise<{ ok: boolean; v: T }> =>
  p.then(
    (v) => ({ ok: true, v }),
    () => ({ ok: false, v: dflt }),
  )

export function createLaneFeed(d: FeedDeps): LaneFeed {
  let rows: (GbLaneRow | null)[] = new Array<GbLaneRow | null>(d.slots).fill(null)
  const subs = new Set<() => void>()
  let running = false
  let loaded = false
  let visitor: GbRow | null = null
  /** Bumped by every read and by stop(): a read applies only if it's still the latest. */
  let gen = 0
  let inflight: Promise<void> | null = null
  let again = false
  let offs: (() => void)[] = []
  let cancelHour: (() => void) | null = null
  let cancelEvent: (() => void) | null = null
  const hearting = new Set<string>()

  const emit = () => {
    for (const f of subs) {
      try {
        f()
      } catch (e) {
        console.error('[codemas] gingerbread lane: a subscriber failed', e)
      }
    }
  }

  const apply = (lane: GbLaneRow[]) => {
    let next = lane
    if (visitor) {
      const fresh = lane.find((r) => r.owner === visitor!.owner) ?? visitor
      next = placeVisitor(lane, fresh).lane
    }
    const out = new Array<GbLaneRow | null>(d.slots).fill(null)
    for (let i = 0; i < d.slots && i < next.length; i++) out[i] = next[i]
    rows = out
    loaded = true
    emit()
  }

  const scheduleHour = () => {
    cancelHour?.()
    const t = d.now()
    const wait = HOUR - (((t % HOUR) + HOUR) % HOUR) + HOUR_SLACK
    cancelHour = d.later(() => {
      cancelHour = null
      if (!running) return
      void refresh()
      scheduleHour()
    }, wait)
  }

  async function read(): Promise<void> {
    const n = ++gen
    if (d.mode === 'empty') return apply([])
    if (d.mode === 'max') {
      const heavy = await (d.heaviest?.() ?? [])
      if (n !== gen || !running) return
      return apply(heavy.map((r): GbLaneRow => ({ ...r, demo: true, reason: 'demo' })))
    }
    const live = d.mode === 'live'
    const [mine, raw, samples] = await Promise.all([
      live ? settle(d.api.mine(), null) : Promise.resolve({ ok: true, v: null }),
      live ? settle(d.api.lane(), []) : Promise.resolve({ ok: true, v: [] as GbLaneRow[] }),
      settle(d.api.samples(), []),
    ])
    if (n !== gen || !running) return
    // a failed read keeps what the lane showed; until the lane has loaded once, the samples stand in
    if (loaded && (!mine.ok || !raw.ok)) return
    apply(composeLane(raw.v, mine.v, samples.v, d.slots))
  }

  function refresh(): Promise<void> {
    if (!running) return Promise.resolve()
    if (inflight) {
      again = true
      return inflight
    }
    inflight = (async () => {
      try {
        do {
          again = false
          await read()
        } while (again && running)
      } catch (e) {
        console.warn('[codemas] gingerbread lane: reading the lane failed', e)
      } finally {
        inflight = null
      }
    })()
    return inflight
  }

  const soon = () => void refresh()

  return {
    rows: () => rows,
    loaded: () => loaded,
    subscribe(cb) {
      subs.add(cb)
      return () => {
        subs.delete(cb)
      }
    },
    start() {
      if (running) return
      running = true
      if (d.mode === 'live') {
        offs = [
          d.onBakedHere(soon),
          d.onUser(soon),
          d.api.subscribe(soon),
          d.onEvent(() => {
            if (cancelEvent) return
            cancelEvent = d.later(() => {
              cancelEvent = null
              soon()
            }, EVENT_DEBOUNCE)
          }),
        ]
        scheduleHour()
      }
      void refresh()
    },
    stop() {
      if (!running) return
      running = false
      gen++
      for (const off of offs) off()
      offs = []
      cancelHour?.()
      cancelHour = null
      cancelEvent?.()
      cancelEvent = null
      visitor = null
      loaded = false
      again = false
      hearting.clear()
      rows = new Array<GbLaneRow | null>(d.slots).fill(null)
      emit()
    },
    refresh,
    forget(owner) {
      if (visitor?.owner === owner) visitor = null
      void refresh()
    },
    show(row) {
      visitor = { ...row }
      const lane = rows.filter((r): r is GbLaneRow => !!r)
      const { lane: next, slot } = placeVisitor(lane, visitor)
      const out = new Array<GbLaneRow | null>(d.slots).fill(null)
      for (let i = 0; i < d.slots && i < next.length; i++) out[i] = next[i]
      rows = out
      emit()
      return Math.min(slot, d.slots - 1)
    },
    takesHeart(slot) {
      const r = rows[slot]
      return !!r && canHeart(r, d.sampleHearts())
    },
    async heart(slot) {
      const r = rows[slot]
      if (!r || !canHeart(r, d.sampleHearts()) || hearting.has(r.owner)) return false
      const owner = r.owner
      const on = !r.hearted
      const patch = (f: (x: GbLaneRow) => GbLaneRow) => {
        rows = rows.map((x) => (x && x.owner === owner ? f(x) : x))
        if (visitor?.owner === owner) visitor = f({ ...visitor, reason: 'visitor' })
        emit()
      }
      hearting.add(owner)
      patch((x) => ({ ...x, hearted: on, hearts: Math.max(0, x.hearts + (on ? 1 : -1)) }))
      const g = gen
      try {
        const n = await d.api.heart(owner, on)
        if (g === gen) patch((x) => ({ ...x, hearted: on, hearts: n }))
        return true
      } catch (e) {
        if (g === gen) patch((x) => (x.hearted === on ? { ...x, hearted: !on, hearts: Math.max(0, x.hearts + (on ? -1 : 1)) } : x))
        throw e
      } finally {
        hearting.delete(owner)
      }
    },

    noteHeart(owner, hearted, hearts) {
      if (visitor?.owner === owner) visitor = { ...visitor, hearted, hearts }
      if (!rows.some((x) => x?.owner === owner)) return
      rows = rows.map((x) => (x && x.owner === owner ? { ...x, hearted, hearts } : x))
      emit()
    },
  }
}
