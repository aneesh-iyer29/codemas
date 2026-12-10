/**
 * The local pile (fishing.md §9, build-lake.md change 2): production local mode starts empty and never seeds, demo
 * builds seed the day's pile once, a catch checks its input, keeps the 6 s gap, lands by the rules (cap, replace,
 * avoided slots), and a change reads as 'me' in the page that caught it and 'remote' in another.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKV } from '../../src/lib/kv.ts'
import type { Kernel } from '../../src/lib/backend.ts'
import { currentDay } from '../../src/lib/config.ts'
import { now } from '../../src/lib/clock.ts'
import { localLake } from '../../src/features/lake/api.ts'
import { emptyPile, PILE_CAP, pileCount, seedCount } from '../../src/features/lake/lakePile.ts'
import type { CatchInput, LakeGift, PileChange } from '../../src/features/lake/types.ts'

function fakeKernel(o: { demo?: boolean; user?: string | null } = {}) {
  const store = new Map<string, string>()
  const kv = createKV({
    storage: () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }),
    locks: () => null,
    listen: () => () => {},
  })
  let user = o.user === undefined ? 'u-me' : o.user
  const k: Kernel = {
    mode: 'local',
    demo: !!o.demo,
    sb: null,
    schema: 'public',
    db: null,
    topic: (n) => n,
    rpc: () => Promise.reject(new Error('no server')),
    userId: () => user,
    username: () => (user ? user.slice(2) : null),
    onUser: () => () => {},
    kv,
    serverTime: () => Promise.resolve(Date.now()),
  }
  return { k, store, setUser: (u: string | null) => (user = u) }
}

const ok: CatchInput = { wrap: 5, quality: 2, hole: 'poi-1', avoid: [] }
const g = (slot: number, userId: string, caughtAt: number): LakeGift => ({ slot, userId, username: userId, coat: '#2b4f9e', wrap: 1, golden: false, hole: 'poi-2', caughtAt })

test('production local mode starts empty, and a catch lands in slot 0 in the catcher’s colours', async () => {
  const { k } = fakeKernel()
  const lake = localLake(k)
  assert.deepEqual(await lake.load(), emptyPile())
  const r = await lake.catchGift(ok)
  assert.equal(r.gift.slot, 0)
  assert.equal(r.gift.userId, 'u-me')
  assert.equal(r.gift.username, 'me')
  assert.match(r.gift.coat, /^#[0-9a-f]{6}$/)
  assert.equal(r.gift.wrap, 5)
  assert.equal(r.replaced, null)
  assert.equal(r.count, 1)
  assert.equal(pileCount(await localLake(k).load()), 1, 'kept in storage for the next page')
})

test('a catch checks its input, the player and the 6 s gap', async () => {
  const { k, setUser } = fakeKernel()
  const lake = localLake(k)
  for (const bad of [{ wrap: 48 }, { wrap: 1.5 }, { quality: 3 }, { hole: 'pier-1' }, { hole: 'poi-0' }, { avoid: [120] }, { avoid: Array.from({ length: 17 }, (_, i) => i) }])
    await assert.rejects(lake.catchGift({ ...ok, ...bad } as CatchInput), /BAD_CATCH/, JSON.stringify(bad))
  setUser(null)
  await assert.rejects(lake.catchGift(ok), /NOT_SIGNED_IN/)
  setUser('u-me')
  await lake.catchGift(ok)
  await assert.rejects(lake.catchGift(ok), /RATE_LIMITED/)
})

test('a full pile replaces the top holder’s oldest gift and the count stays at the cap; avoided slots stay empty', async () => {
  const { k } = fakeKernel()
  const gifts = Array.from({ length: PILE_CAP }, (_, s) => (s < 70 ? g(s, 'u-a', 1000 + s) : g(s, 'u-b', 10 + s)))
  k.kv.write('lake-pile', { v: 1, seededAt: 0, fakes: 0, lastFakeAt: 0, gifts })
  const r = await localLake(k).catchGift(ok)
  assert.equal(r.replaced?.userId, 'u-a')
  assert.equal(r.gift.slot, 0)
  assert.equal(r.count, PILE_CAP)

  const { k: k2 } = fakeKernel()
  const lake = localLake(k2)
  const r2 = await lake.catchGift({ ...ok, avoid: [0, 1, 2] })
  assert.equal(r2.gift.slot, 3)
})

test('a change reads as mine in the page that caught it and as someone else’s in another page', async () => {
  const { k } = fakeKernel()
  const a = localLake(k)
  const b = localLake(k)
  const seenA: PileChange[] = []
  const seenB: PileChange[] = []
  const offA = a.subscribe((c) => seenA.push(c))
  const offB = b.subscribe((c) => seenB.push(c))
  await a.load()
  await b.load()
  await a.catchGift(ok)
  assert.equal(seenA.length, 1)
  assert.equal(seenA[0].source, 'me')
  assert.equal(seenA[0].slot, 0)
  assert.equal(seenB.length, 1)
  assert.equal(seenB[0].source, 'remote')
  offA()
  offB()
})

test('a demo build seeds the day’s pile once, and pages opening together agree', async () => {
  const { k, store } = fakeKernel({ demo: true })
  const [p1, p2] = await Promise.all([localLake(k).load(), localLake(k).load()])
  const n = seedCount(currentDay(now()))
  assert.equal(pileCount(p1), n)
  assert.deepEqual(p1, p2)
  assert.ok(store.has('codemas:lake-pile:demo'))
  assert.ok(!store.has('codemas:lake-pile'), 'the production record stays untouched')
  assert.ok(p1.every((x) => !x || x.userId.startsWith('fake:')))
})
