/**
 * Device storage (FEATURES.md §2.12, src/lib/kv.ts) over fakes: reads and writes, the memory fallback, subscriptions
 * across "tabs", and `update` under contention in one tab and across two.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKV, type KVLocks, type KVStorage } from '../../src/lib/kv.ts'

/** One device's localStorage shared by several "tabs"; a write fires a storage event in every other tab, a moment later. */
function device() {
  const store = new Map<string, string>()
  const tabs: Set<(key: string | null) => void>[] = []
  return {
    store,
    tab(o: { refuse?: boolean } = {}) {
      const mine = new Set<(key: string | null) => void>()
      tabs.push(mine)
      const fire = (key: string) => {
        for (const t of tabs) if (t !== mine) for (const cb of t) setTimeout(() => cb(key), 0)
      }
      const storage: KVStorage = {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => {
          if (o.refuse) throw new Error('QuotaExceededError')
          store.set(k, v)
          fire(k)
        },
        removeItem: (k) => {
          store.delete(k)
          fire(k)
        },
      }
      const listen = (cb: (key: string | null) => void) => {
        mine.add(cb)
        return () => mine.delete(cb)
      }
      return { storage, listen }
    },
  }
}

/** Web Locks for one device: one holder per name at a time, granted in request order after a random delay. */
function lockManager() {
  const tails = new Map<string, Promise<unknown>>()
  const held = new Set<string>()
  const names: string[] = []
  const locks: KVLocks = {
    request(name, cb) {
      names.push(name)
      const run = (tails.get(name) ?? Promise.resolve()).then(async () => {
        await new Promise((r) => setTimeout(r, Math.random() * 3))
        assert.ok(!held.has(name), `two holders of ${name}`)
        held.add(name)
        try {
          return await cb()
        } finally {
          held.delete(name)
        }
      })
      tails.set(
        name,
        run.then(
          () => {},
          () => {},
        ),
      )
      return run
    },
  }
  return { locks, names }
}

const settle = () => new Promise((r) => setTimeout(r, 10))

test('read, write and remove, as JSON under codemas:', () => {
  const d = device()
  const t = d.tab()
  const kv = createKV({ storage: () => t.storage, locks: () => null, listen: t.listen })
  assert.equal(kv.read('n', 7), 7)
  kv.write('n', { a: [1, 'é'] })
  assert.equal(d.store.get('codemas:n'), '{"a":[1,"é"]}')
  assert.deepEqual(kv.read('n', null), { a: [1, 'é'] })
  kv.write('n', undefined)
  assert.equal(d.store.has('codemas:n'), false)
  d.store.set('codemas:junk', '{not json')
  assert.equal(kv.read('junk', 'dflt'), 'dflt')
  const throwing = createKV({
    storage: () => ({
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
      removeItem: () => {},
    }),
    locks: () => null,
  })
  assert.equal(throwing.read('x', 1), 1, 'a read never throws')
})

test('a write storage refuses is kept in memory for this page', () => {
  const d = device()
  const t = d.tab({ refuse: true })
  const kv = createKV({ storage: () => t.storage, locks: () => null, listen: t.listen })
  kv.write('big', { n: 1 })
  assert.equal(d.store.has('codemas:big'), false)
  assert.deepEqual(kv.read('big', null), { n: 1 })
  const none = createKV({ storage: () => null, locks: () => null })
  none.write('k', 5)
  assert.equal(none.read('k', 0), 5, 'no storage at all: memory only')
})

test('subscribers hear this tab at once and other tabs by their storage event', async () => {
  const d = device()
  const ta = d.tab(), tb = d.tab()
  const a = createKV({ storage: () => ta.storage, locks: () => null, listen: ta.listen })
  const b = createKV({ storage: () => tb.storage, locks: () => null, listen: tb.listen })
  const heardA: string[] = [], heardB: string[] = []
  const offA = a.subscribe('score', () => heardA.push(String(a.read('score', 0))))
  b.subscribe('score', () => heardB.push(String(b.read('score', 0))))
  a.write('score', 3)
  assert.deepEqual(heardA, ['3'], 'same tab: synchronous')
  assert.deepEqual(heardB, [], 'other tab: not yet')
  await settle()
  assert.deepEqual(heardB, ['3'])
  b.write('other', 1) // another key is not heard
  offA()
  b.write('score', 4)
  await settle()
  assert.deepEqual(heardA, ['3'], 'unsubscribed')
  assert.deepEqual(heardB, ['3', '4'])
})

test('update: 200 concurrent increments in one tab, no locks, all kept, in call order', async () => {
  const d = device()
  const t = d.tab()
  const kv = createKV({ storage: () => t.storage, locks: () => null, listen: t.listen })
  const results = await Promise.all(Array.from({ length: 200 }, () => kv.update('n', 0, (v) => v + 1)))
  assert.deepEqual(
    results,
    Array.from({ length: 200 }, (_, i) => i + 1),
  )
  assert.equal(kv.read('n', 0), 200)
})

test('update under contention: two tabs, 150 increments each, interleaved under one Web Lock', async () => {
  const d = device()
  const { locks, names } = lockManager()
  const ta = d.tab(), tb = d.tab()
  const a = createKV({ storage: () => ta.storage, locks: () => locks, listen: ta.listen })
  const b = createKV({ storage: () => tb.storage, locks: () => locks, listen: tb.listen })
  const ra: Promise<number>[] = [], rb: Promise<number>[] = []
  for (let i = 0; i < 150; i++) {
    ra.push(a.update('count', 0, (v) => v + 1))
    rb.push(b.update('count', 0, (v) => v + 1))
    if (i % 25 === 0) await new Promise((r) => setTimeout(r, 1)) // let some run before the rest are asked
  }
  const [va, vb] = await Promise.all([Promise.all(ra), Promise.all(rb)])
  assert.equal(JSON.parse(d.store.get('codemas:count')!), 300)
  assert.deepEqual(
    [...va, ...vb].sort((x, y) => x - y),
    Array.from({ length: 300 }, (_, i) => i + 1),
    'every update saw a different value: none lost',
  )
  for (const v of [va, vb]) assert.ok(v.every((x, i) => i === 0 || x > v[i - 1]), 'each tab’s updates land in call order')
  assert.equal(names.length, 300)
  assert.ok(names.every((n) => n === 'codemas:count'))
  await settle()
  assert.equal(a.read('count', 0), 300)
  assert.equal(b.read('count', 0), 300)
})

test('update: a throwing f writes nothing and rejects; later updates still run', async () => {
  const d = device()
  const t = d.tab()
  const kv = createKV({ storage: () => t.storage, locks: () => null, listen: t.listen })
  const first = kv.update('n', 1, (v) => v * 10)
  const bad = kv.update('n', 1, () => {
    throw new Error('nope')
  })
  const after = kv.update('n', 1, (v) => v + 1)
  assert.equal(await first, 10)
  await assert.rejects(bad, /nope/)
  assert.equal(await after, 11)
  assert.equal(kv.read('n', 0), 11)
})
