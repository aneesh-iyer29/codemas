/**
 * The lane feed (laneFeed.ts; gingerbread.md §3.8 "When the lane refreshes", §3.9 "Hearts"): what each plot shows, and
 * when it reads again: on start, at each hour boundary, after another player's bake (once per 30 s), at once after
 * your own bake or a change of player; failed reads, stale reads, the visitor plot (and forgetting a hidden house),
 * optimistic hearts and the gallery's.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLaneFeed, EVENT_DEBOUNCE, type FeedDeps } from '../../src/features/gingerbread/laneFeed.ts'
import { PLOTS } from '../../src/features/gingerbread/plots.ts'
import { starter } from '../../src/features/gingerbread/format.ts'
import type { GbLaneRow, GbRow } from '../../src/features/gingerbread/types.ts'

const SLOTS = PLOTS.length
const T0 = Date.UTC(2026, 11, 16, 10, 20)
const row = (owner: string, hearts = 0, o: Partial<GbRow> = {}): GbRow => ({
  owner,
  username: owner,
  name: `House ${owner}`,
  hearts,
  rev: 1,
  created_at: new Date(T0 - 3_600_000).toISOString(),
  body: starter('cottage'),
  mine: false,
  hearted: false,
  hidden: false,
  ...o,
})
const lane = (r: GbRow, reason: GbLaneRow['reason'] = 'new'): GbLaneRow => ({ ...r, reason })
const SAMPLES = Array.from({ length: 12 }, (_, i) => row(`sample:${i + 1}`, 0, { demo: true, username: '' }))

/** A clock, timers, event hooks and an API whose answers the test sets. */
function rig(o: { mode?: FeedDeps['mode'] } = {}) {
  let now = T0
  const timers: { at: number; f: () => void; id: number }[] = []
  let ids = 0
  const hooks = { event: new Set<() => void>(), baked: new Set<() => void>(), user: new Set<() => void>(), pool: new Set<() => void>() }
  const state = {
    mine: null as GbRow | null,
    lane: [] as GbLaneRow[],
    fail: { mine: false, lane: false, samples: false },
    reads: 0,
    heart: null as null | ((owner: string, on: boolean) => Promise<number>),
    gate: null as Promise<void> | null,
  }
  const sub = (set: Set<() => void>) => (cb: () => void) => {
    set.add(cb)
    return () => set.delete(cb)
  }
  const deps: FeedDeps = {
    api: {
      mine: async () => {
        state.reads++
        if (state.gate) await state.gate
        if (state.fail.mine) throw new Error('NETWORK')
        return state.mine
      },
      lane: async () => {
        if (state.gate) await state.gate
        if (state.fail.lane) throw new Error('NETWORK')
        return state.lane.map((r) => ({ ...r }))
      },
      samples: async () => {
        if (state.fail.samples) throw new Error('NETWORK')
        return SAMPLES.map((r) => ({ ...r }))
      },
      heart: (owner, on) => (state.heart ? state.heart(owner, on) : Promise.resolve(on ? 1 : 0)),
      subscribe: sub(hooks.pool),
    },
    slots: SLOTS,
    mode: o.mode ?? 'live',
    now: () => now,
    later: (f, ms) => {
      const id = ++ids
      timers.push({ at: now + ms, f, id })
      return () => {
        const k = timers.findIndex((t) => t.id === id)
        if (k >= 0) timers.splice(k, 1)
      }
    },
    onEvent: sub(hooks.event),
    onBakedHere: sub(hooks.baked),
    onUser: sub(hooks.user),
    sampleHearts: () => false,
  }
  const feed = createLaneFeed(deps)
  /** Moves the clock on, firing due timers in order. */
  const advance = async (ms: number) => {
    const end = now + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const t = timers[0]
      if (!t || t.at > end) break
      timers.shift()
      now = t.at
      t.f()
      await settle()
    }
    now = end
  }
  const fire = async (set: Set<() => void>) => {
    for (const f of [...set]) f()
    await settle()
  }
  return { feed, state, hooks, advance, fire, timers, deps }
}
const settle = () => new Promise<void>((r) => setTimeout(r, 0))
const owners = (rows: readonly (GbLaneRow | null)[]) => rows.map((r) => r?.owner ?? '-')

test('start reads the lane: yours, the picks, then samples, in plot order', async () => {
  const { feed, state } = rig()
  state.mine = row('me', 0, { mine: true })
  state.lane = [lane(row('a', 4), 'loved'), lane(row('b'), 'new')]
  feed.start()
  await settle()
  assert.deepEqual(owners(feed.rows()), ['me', 'a', 'b', 'sample:1', 'sample:2', 'sample:3', 'sample:4'])
  assert.equal(feed.rows()[0]?.reason, 'yours')
  assert.equal(feed.loaded(), true)
})

test('refreshes: own bake and a new player at once, a pool change at once, an event after 30 s, each hour', async () => {
  const { feed, state, hooks, advance, fire } = rig()
  feed.start()
  await settle()
  assert.equal(state.reads, 1)
  state.mine = row('me', 0, { mine: true })
  await fire(hooks.baked)
  assert.equal(state.reads, 2, 'your bake reads at once')
  assert.equal(feed.rows()[0]?.owner, 'me')
  await fire(hooks.user)
  assert.equal(state.reads, 3, 'a new player reads at once')
  await fire(hooks.pool)
  assert.equal(state.reads, 4, 'another tab (local) reads at once')
  // another player's bake: one read 30 s after the first event, however many come
  await fire(hooks.event)
  await advance(10_000)
  await fire(hooks.event)
  await advance(EVENT_DEBOUNCE - 10_000 - 1)
  assert.equal(state.reads, 4, 'not before 30 s')
  await advance(1)
  assert.equal(state.reads, 5, 'one read for the burst')
  // the hour: it is 10:20:30 now, so the boundary (plus 1.5 s of slack) is 39.5 min on
  await advance(39 * 60_000)
  assert.equal(state.reads, 5)
  await advance(2 * 60_000)
  assert.equal(state.reads, 6, 'the hour turned')
  await advance(60 * 60_000)
  assert.equal(state.reads, 7, 'and again the next hour')
})

test('a failed read keeps the lane; a first read that fails falls back to the samples', async () => {
  const r = rig()
  r.state.fail.lane = true
  r.feed.start()
  await settle()
  assert.deepEqual(owners(r.feed.rows()), SAMPLES.slice(0, SLOTS).map((s) => s.owner), 'samples stand in')
  assert.equal(r.feed.loaded(), true)
  r.state.fail.lane = false
  r.state.lane = [lane(row('a', 2), 'loved')]
  await r.feed.refresh()
  assert.equal(r.feed.rows()[0]?.owner, 'a')
  r.state.fail.mine = true
  r.state.lane = []
  await r.feed.refresh()
  assert.equal(r.feed.rows()[0]?.owner, 'a', 'a later failure keeps what was shown')
})

test('a read that lands after a newer one, or after stop, is dropped', async () => {
  const { feed, state } = rig()
  let open!: () => void
  state.gate = new Promise((r) => (open = r))
  state.lane = [lane(row('old'), 'new')]
  feed.start()
  await settle()
  feed.stop()
  state.gate = null
  open()
  await settle()
  await settle()
  assert.deepEqual(owners(feed.rows()), new Array(SLOTS).fill('-'), 'the read from before stop() changed nothing')
  assert.equal(feed.loaded(), false)
})

test('modes: demo shows only samples, empty shows nothing, max the heaviest houses', async () => {
  const d = rig({ mode: 'demo' })
  d.state.mine = row('me', 0, { mine: true })
  d.state.lane = [lane(row('a', 3), 'loved')]
  d.feed.start()
  await settle()
  assert.deepEqual(owners(d.feed.rows()), SAMPLES.slice(0, SLOTS).map((s) => s.owner))
  assert.equal(d.state.reads, 0, 'demo never reads anyone')
  const e = rig({ mode: 'empty' })
  e.feed.start()
  await settle()
  assert.deepEqual(owners(e.feed.rows()), new Array(SLOTS).fill('-'))
  const m = rig({ mode: 'max' })
  m.deps.heaviest = () => PLOTS.map((_, i) => row(`max:${i}`))
  const f = createLaneFeed(m.deps)
  f.start()
  await settle()
  assert.deepEqual(owners(f.rows()), PLOTS.map((_, i) => `max:${i}`))
})

test('show on the lane: the visitor plot, kept through refreshes, gone after stop', async () => {
  const { feed, state } = rig()
  state.mine = row('me', 0, { mine: true })
  state.lane = [lane(row('a', 4), 'loved'), lane(row('b'), 'new')]
  feed.start()
  await settle()
  const v = row('visitor', 7)
  assert.equal(feed.show(v), 1, 'the first plot after yours')
  assert.deepEqual(owners(feed.rows()).slice(0, 3), ['me', 'visitor', 'b'])
  assert.equal(feed.rows()[1]?.reason, 'visitor')
  state.lane = [lane(row('a', 5), 'loved'), lane(row('c'), 'new')]
  await feed.refresh()
  assert.deepEqual(owners(feed.rows()).slice(0, 3), ['me', 'visitor', 'c'], 'kept through a refresh')
  assert.equal(feed.show(row('c')), 2, 'a house already standing is found where it is')
  assert.deepEqual(owners(feed.rows()).slice(0, 3), ['me', 'visitor', 'c'], 'and nothing moves')
  assert.equal(feed.show(row('other', 1)), 1, 'another house takes the visitor plot')
  assert.deepEqual(owners(feed.rows()).slice(0, 3), ['me', 'other', 'c'])
  feed.stop()
  feed.start()
  await settle()
  assert.equal(feed.rows().some((r) => r?.reason === 'visitor'), false, 'stop forgets the visitor')
})

test('forget: a house your report hid leaves the visitor plot, and the lane reads again', async () => {
  const { feed, state } = rig()
  state.mine = row('me', 0, { mine: true })
  state.lane = [lane(row('a', 4), 'loved'), lane(row('b'), 'new')]
  feed.start()
  await settle()
  feed.show(row('v', 7))
  const reads = state.reads
  feed.forget('b')
  await settle()
  assert.equal(state.reads, reads + 1, 'the lane reads again')
  assert.equal(feed.rows().some((r) => r?.owner === 'v'), true, 'another house keeps the visitor plot')
  // the server hid it: the next read leaves it out
  state.lane = [lane(row('a', 4), 'loved')]
  feed.forget('v')
  await settle()
  assert.equal(state.reads, reads + 2)
  assert.equal(feed.rows().some((r) => r?.owner === 'v'), false, 'the visitor plot lets it go')
  assert.equal(feed.rows().some((r) => r?.owner === 'b'), false, "the server's lane rules")
  assert.equal(feed.rows()[0]?.owner, 'me')
  feed.stop()
  feed.forget('a')
  await settle()
  assert.equal(state.reads, reads + 2, 'a stopped lane reads nothing')
})

test('hearts: optimistic, then the server count; rolled back on refusal; never on your own or a sample', async () => {
  const { feed, state } = rig()
  state.mine = row('me', 3, { mine: true })
  state.lane = [lane(row('a', 4), 'loved')]
  feed.start()
  await settle()
  let answer!: (n: number) => void
  let refuse!: (e: Error) => void
  state.heart = () => new Promise<number>((res, rej) => ((answer = res), (refuse = rej)))
  const p = feed.heart(1)
  assert.equal(feed.rows()[1]?.hearted, true, 'shown at once')
  assert.equal(feed.rows()[1]?.hearts, 5)
  assert.equal(await feed.heart(1), false, 'a second press while one is on its way does nothing')
  answer(9)
  assert.equal(await p, true)
  assert.equal(feed.rows()[1]?.hearts, 9, "the server's count")
  const q = feed.heart(1)
  assert.equal(feed.rows()[1]?.hearted, false)
  assert.equal(feed.rows()[1]?.hearts, 8)
  refuse(new Error('RATE_LIMITED'))
  await assert.rejects(q, /RATE_LIMITED/)
  assert.equal(feed.rows()[1]?.hearted, true, 'rolled back')
  assert.equal(feed.rows()[1]?.hearts, 9)
  assert.equal(feed.takesHeart(0), false, 'not your own')
  assert.equal(await feed.heart(0), false)
  assert.equal(feed.takesHeart(2), false, 'not a sample outside the demo')
  // a heart from the gallery: the plate follows, the visitor too, and a house not on the lane changes nothing
  let changes = 0
  const off = feed.subscribe(() => changes++)
  feed.noteHeart('a', false, 2)
  assert.equal(feed.rows()[1]?.hearted, false)
  assert.equal(feed.rows()[1]?.hearts, 2)
  assert.equal(changes, 1)
  feed.noteHeart('nobody', true, 1)
  assert.equal(changes, 1, 'nothing to change')
  feed.show(row('v', 1))
  feed.noteHeart('v', true, 2)
  const v = feed.rows().find((r) => r?.owner === 'v')
  assert.equal(v?.hearts, 2)
  assert.equal(v?.reason, 'visitor')
  await feed.refresh()
  assert.equal(feed.rows().find((r) => r?.owner === 'v')?.hearts, 2, 'the visitor keeps its count through a refresh')
  off()
})
