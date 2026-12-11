/**
 * The shared pile's client half (supabaseLake.ts, migration 0008) against a fake kernel: it reads only the granted
 * columns and keys gifts by name, never by account id; a catch calls catch_gift and remembers DAILY_LIMIT for the
 * player it refused, for their day on the server clock; live changes fold in once (the echo of this tab's own catch
 * included); a read never undoes a change or a catch that came while it was under way; and the channel opens only for
 * a signed-in player, comes back after a refusal with a wait that a join resets, and closes with the last listener.
 * lake_follow_me is asked once on the first read for each signed-in player, and once after a burst of changes to the
 * player's own name or coat.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Kernel } from '../../src/lib/backend.ts'
import { FOLLOW_DELAY_MS, FOLLOW_RETRY_PAD_MS, nameKey, parseTime, PILE_COLUMNS, rowToGift, supabaseLake, type OwnLook, type WatchLook } from '../../src/features/lake/supabaseLake.ts'
import { PILE_CAP } from '../../src/features/lake/lakePile.ts'
import type { CatchInput, PileChange } from '../../src/features/lake/types.ts'
import { applySkew } from '../../src/lib/worldTime.ts'

type Row = Record<string, unknown>
type Status = (status: string, err?: { message?: string }) => void

const row = (slot: number, username: string, o: Row = {}): Row => ({
  slot,
  username,
  coat: '#AA3344',
  wrap: 5,
  golden: false,
  hole: 'poi-1',
  caught_at: '2026-12-10T08:45:12.123456+00:00',
  ...o,
})

/** A Supabase-mode kernel with a scripted table, RPC and Realtime. */
function fakeKernel(o: { user?: string | null; name?: string | null; schema?: 'public' | 'live' } = {}) {
  let user = o.user === undefined ? 'uuid-me' : o.user
  let name = o.name === undefined ? 'Tester1' : o.name
  const schema = o.schema ?? 'public'
  let rows: Row[] = []
  /** When set, the next read waits for this before answering (with the rows as they are then). */
  let gate: Promise<void> | null = null
  const reads: string[] = []
  const rpcs: { fn: string; args: unknown }[] = []
  let failing = false
  // lake_follow_me, which each first read for a player asks, answers nothing; any other RPC is the test's to script
  let rpc: (fn: string, args: unknown) => Promise<unknown> = (fn) =>
    fn === 'lake_follow_me' ? Promise.resolve(null) : Promise.reject(new Error('no rpc'))
  const userSubs = new Set<(id: string | null) => void>()
  const channels: {
    topic: string
    opts: unknown
    filter: unknown
    onChange: ((p: unknown) => void) | null
    status: Status | null
    removed: boolean
  }[] = []

  const db = {
    from(t: string) {
      assert.equal(t, 'lake_gifts')
      return {
        select(cols: string) {
          return {
            async limit(n: number) {
              reads.push(cols)
              assert.equal(n, PILE_CAP)
              const g = gate
              gate = null
              if (g) await g
              if (failing) {
                failing = false
                return { data: null, error: { message: 'boom' } }
              }
              return { data: rows.map((r) => ({ ...r })), error: null }
            },
          }
        },
      }
    },
  }
  const sb = {
    channel(topic: string, opts: unknown) {
      const c = { topic, opts, filter: null as unknown, onChange: null as ((p: unknown) => void) | null, status: null as Status | null, removed: false }
      channels.push(c)
      const api = {
        on(type: string, filter: unknown, cb: (p: unknown) => void) {
          assert.equal(type, 'postgres_changes')
          c.filter = filter
          c.onChange = cb
          return api
        },
        subscribe(cb: Status) {
          c.status = cb
          return api
        },
        _c: c,
      }
      return api
    },
    async removeChannel(api: { _c: (typeof channels)[number] }) {
      api._c.removed = true
      // realtime-js reports CLOSED for a channel it removes: the code must ignore that one
      api._c.status?.('CLOSED')
      return 'ok'
    },
  }
  const k = {
    mode: 'supabase',
    demo: false,
    sb,
    schema,
    db,
    topic: (n: string) => (schema === 'live' ? `live:${n}` : n),
    rpc: (fn: string, args: unknown) => {
      rpcs.push({ fn, args })
      return rpc(fn, args)
    },
    userId: () => user,
    username: () => name,
    onUser: (cb: (id: string | null) => void) => {
      userSubs.add(cb)
      return () => userSubs.delete(cb)
    },
    kv: null,
    serverTime: () => Promise.resolve(Date.now()),
  } as unknown as Kernel
  return {
    k,
    reads,
    rpcs,
    channels,
    setRows: (r: Row[]) => (rows = r),
    hold: () => {
      let open!: () => void
      gate = new Promise<void>((r) => (open = r))
      return open
    },
    setRpc: (f: typeof rpc) => (rpc = f),
    /** The next pile read answers an error. */
    failNextRead: () => (failing = true),
    signIn: (id: string | null, n: string | null) => {
      user = id
      name = n
      userSubs.forEach((cb) => cb(id))
    },
    userSubs,
  }
}

const tick = () => new Promise<void>((r) => setImmediate(r))

test('rows: only the granted columns, gifts keyed by name, timestamps in both forms, bad rows dropped', async () => {
  assert.ok(!PILE_COLUMNS.split(',').includes('user_id'))
  assert.deepEqual(PILE_COLUMNS.split(',').sort(), ['caught_at', 'coat', 'golden', 'hole', 'slot', 'username', 'wrap'])
  assert.equal(parseTime('2026-12-10T08:45:12.123456+00:00'), Date.UTC(2026, 11, 10, 8, 45, 12, 123))
  assert.equal(parseTime('2026-12-10T08:45:12.123456+00'), Date.UTC(2026, 11, 10, 8, 45, 12, 123))
  assert.equal(parseTime('2026-12-10 03:45:12-05'), Date.UTC(2026, 11, 10, 8, 45, 12))
  assert.ok(Number.isNaN(parseTime(null)))

  const f = fakeKernel()
  f.setRows([
    row(3, 'Tester1'),
    row(4, 'frost_fan', { golden: true, wrap: 47, hole: 'tarn-3', caught_at: '2026-12-10T08:45:13+00' }),
    row(5, 'x', { hole: 'poi-9' }), // hole regex passes; the server's list is the gate, and any valid shape draws
    row(6, 'y', { hole: 'lake-1' }),
    row(7, 'y', { coat: 'red' }),
    row(120, 'y'),
    row(8, 'y', { wrap: 48 }),
    row(9, 'y', { caught_at: 'soon' }),
    row(10, '', {}),
    { ...row(11, 'y'), user_id: 'someone-else-uuid' },
  ])
  const api = supabaseLake(f.k)
  assert.equal(api.shared, true)
  const pile = await api.load()
  assert.deepEqual(f.reads, [PILE_COLUMNS])
  assert.equal(pile.length, PILE_CAP)
  assert.deepEqual(pile[3], { slot: 3, userId: 'name:tester1', username: 'Tester1', coat: '#aa3344', wrap: 5, golden: false, hole: 'poi-1', caughtAt: Date.UTC(2026, 11, 10, 8, 45, 12, 123) })
  assert.equal(pile[4]?.golden, true)
  assert.equal(pile[4]?.caughtAt, Date.UTC(2026, 11, 10, 8, 45, 13))
  assert.ok(pile[5])
  for (const s of [6, 7, 8, 9, 10]) assert.equal(pile[s], null, `slot ${s}`)
  // an account id that comes along anyway is never kept
  assert.equal(pile[11]?.userId, 'name:y')
  assert.ok(!JSON.stringify(pile).includes('someone-else-uuid'))

  // my key is my name, asked when checked: a profile that loads later still counts
  assert.equal(api.ownerKey(), 'name:tester1')
  f.signIn('uuid-me', null)
  assert.equal(api.ownerKey(), null)
  f.signIn('uuid-me', 'TESTER1')
  assert.equal(api.ownerKey(), nameKey('tester1'))
  assert.equal(rowToGift(row(0, 'TESTER1'))?.userId, api.ownerKey())
})

test('a catch: catch_gift with the four arguments, an answer without account ids, DAILY_LIMIT remembered', async () => {
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  f.setRpc(async () => ({ gift: row(12, 'Tester1', { wrap: 9, hole: 'long-2' }), replaced: row(12, 'frost_fan'), count: 120 }))
  const r = await api.catchGift({ wrap: 9, quality: 2, hole: 'long-2', avoid: [1, 2] })
  assert.deepEqual(f.rpcs, [{ fn: 'catch_gift', args: { p_wrap: 9, p_quality: 2, p_hole: 'long-2', p_avoid: [1, 2] } }])
  assert.equal(r.gift.slot, 12)
  assert.equal(r.gift.userId, api.ownerKey())
  assert.equal(r.replaced?.userId, 'name:frost_fan')
  assert.equal(r.count, 120)

  // nothing goes out while signed out
  f.signIn(null, null)
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /^Error: NOT_SIGNED_IN$/)
  assert.equal(f.rpcs.length, 1)
  f.signIn('uuid-me', 'Tester1')

  // a malformed answer is an error, not a gift
  f.setRpc(async () => ({ gift: { slot: 1 }, count: 3 }))
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /BAD_ANSWER/)

  // other refusals pass through and are asked again next time
  f.setRpc(async () => Promise.reject(new Error('RATE_LIMITED')))
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /RATE_LIMITED/)
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /RATE_LIMITED/)
  assert.equal(f.rpcs.length, 4)

  // DAILY_LIMIT: asked once, then answered here for the rest of the day
  f.setRpc(async () => Promise.reject(new Error('DAILY_LIMIT')))
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /DAILY_LIMIT/)
  await assert.rejects(api.catchGift({ wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }), /DAILY_LIMIT/)
  assert.equal(f.rpcs.length, 5)
})

test('live changes fold in once: inserts, replacements, deletes, and the echo of my own catch', async () => {
  const f = fakeKernel({ schema: 'live' })
  f.setRows([row(0, 'a')])
  const api = supabaseLake(f.k)
  const got: PileChange[] = []
  const off = api.subscribe((c) => got.push(c))
  await api.load()
  assert.equal(f.channels.length, 1)
  const ch = f.channels[0]
  assert.equal(ch.topic, 'live:lake')
  assert.deepEqual(ch.opts, { config: { private: true } })
  assert.deepEqual(ch.filter, { event: '*', schema: 'live', table: 'lake_gifts' })

  // joined: the pile is read again and what moved meanwhile is reported
  f.setRows([row(0, 'a'), row(1, 'b')])
  ch.status!('SUBSCRIBED')
  await tick()
  assert.deepEqual(got.map((c) => [c.slot, c.gift?.username ?? null, c.replaced?.username ?? null, c.source]), [[1, 'b', null, 'remote']])
  got.length = 0

  ch.onChange!({ eventType: 'INSERT', new: row(2, 'c'), old: {} })
  ch.onChange!({ eventType: 'UPDATE', new: row(0, 'd', { caught_at: '2026-12-10T09:00:00+00:00' }), old: { slot: 0 } })
  ch.onChange!({ eventType: 'DELETE', new: {}, old: { slot: 1 } })
  ch.onChange!({ eventType: 'INSERT', new: { slot: 3, username: 'bad' }, old: {} }) // not a gift: ignored
  ch.onChange!({ eventType: 'DELETE', new: {}, old: { slot: 999 } })
  assert.deepEqual(
    got.map((c) => [c.slot, c.gift?.username ?? null, c.replaced?.username ?? null, c.source]),
    [
      [2, 'c', null, 'remote'],
      [0, 'd', 'a', 'remote'],
      [1, null, 'b', 'remote'],
    ],
  )
  got.length = 0

  // my catch lands at 4: its echo changes nothing, and a later change there is someone else's
  f.setRpc(async () => ({ gift: row(4, 'Tester1'), replaced: null, count: 4 }))
  await api.catchGift({ wrap: 5, quality: 1, hole: 'poi-1', avoid: [] })
  ch.onChange!({ eventType: 'INSERT', new: row(4, 'Tester1'), old: {} })
  assert.equal(got.length, 0)
  ch.onChange!({ eventType: 'UPDATE', new: row(4, 'e', { caught_at: '2026-12-10T09:30:00+00:00' }), old: { slot: 4 } })
  assert.deepEqual(got.map((c) => [c.slot, c.source]), [[4, 'remote']])
  got.length = 0

  // the echo can beat the answer: reported once, and the answer adds nothing
  ch.onChange!({ eventType: 'INSERT', new: row(5, 'Tester1', { wrap: 6 }), old: {} })
  f.setRpc(async () => ({ gift: row(5, 'Tester1', { wrap: 6 }), replaced: null, count: 5 }))
  await api.catchGift({ wrap: 6, quality: 1, hole: 'poi-1', avoid: [] })
  ch.onChange!({ eventType: 'UPDATE', new: row(5, 'f', { caught_at: '2026-12-10T10:00:00+00:00' }), old: { slot: 5 } })
  assert.deepEqual(got.map((c) => [c.slot, c.gift?.username, c.source]), [[5, 'Tester1', 'remote'], [5, 'f', 'remote']])

  // a profile edit: the same catch under a new name and ribbon
  got.length = 0
  ch.onChange!({ eventType: 'UPDATE', new: row(2, 'c2', { coat: '#123456' }), old: { slot: 2 } })
  assert.deepEqual(got.map((c) => [c.slot, c.gift?.userId, c.gift?.coat, c.replaced?.userId]), [[2, 'name:c2', '#123456', 'name:c']])
  off()
})

test('a read never undoes a change that came while it was under way, and an older read is dropped', async () => {
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  const got: PileChange[] = []
  api.subscribe((c) => got.push(c))
  await api.load()
  const ch = f.channels[0]

  // the join's read starts, and before it answers a gift lands at 2
  const open = f.hold()
  ch.status!('SUBSCRIBED')
  ch.onChange!({ eventType: 'INSERT', new: row(2, 'c'), old: {} })
  f.setRows([row(7, 'g')]) // the read answers from before slot 2 (it has 7, not 2)
  open()
  await tick()
  assert.deepEqual(got.map((c) => [c.slot, c.gift?.username ?? null]), [[2, 'c'], [7, 'g']])

  // two reads at once: the later one answers first, and the earlier one's older pile is dropped
  got.length = 0
  f.setRows([row(2, 'c'), row(7, 'g'), row(8, 'h')])
  const first = f.hold()
  ch.status!('SUBSCRIBED') // read 1 waits
  await tick()
  ch.status!('SUBSCRIBED') // read 2 answers at once
  await tick()
  assert.deepEqual(got.map((c) => c.slot), [8])
  f.setRows([]) // read 1 answers late, from an empty table
  first()
  await tick()
  assert.deepEqual(got.map((c) => c.slot), [8])
})

test('the channel: none while signed out, one per player, back after a refusal, closed with the last listener', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'warn', () => {})
  const f = fakeKernel({ user: null, name: null })
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  assert.equal(f.channels.length, 0)
  assert.equal(f.userSubs.size, 1)

  // signing in opens the channel and reads the pile again
  f.signIn('uuid-p3', null)
  await tick()
  assert.equal(f.channels.length, 1)
  assert.equal(f.reads.length, 1)

  // refused (no profile yet): dropped, and a fresh channel about 2 s later, then about 4 s
  f.channels[0].status!('CHANNEL_ERROR', { message: 'Unauthorized: You do not have permissions to read from this Channel topic: lake' })
  assert.equal(f.channels[0].removed, true)
  t.mock.timers.tick(1400)
  assert.equal(f.channels.length, 1)
  t.mock.timers.tick(1200)
  assert.equal(f.channels.length, 2)
  f.channels[1].status!('CLOSED')
  t.mock.timers.tick(2900)
  assert.equal(f.channels.length, 2)
  t.mock.timers.tick(2200)
  assert.equal(f.channels.length, 3)

  // other errors are Phoenix's to retry: nothing happens here
  f.channels[2].status!('CHANNEL_ERROR', { message: 'socket closed' })
  f.channels[2].status!('TIMED_OUT')
  assert.equal(f.channels[2].removed, false)

  // another player: a new channel at once
  f.signIn('uuid-me', 'Tester1')
  assert.equal(f.channels[2].removed, true)
  assert.equal(f.channels.length, 4)

  // signing out closes it and opens none
  f.signIn(null, null)
  assert.equal(f.channels[3].removed, true)
  assert.equal(f.channels.length, 4)

  // the last listener leaving closes everything and stops listening for players
  f.signIn('uuid-me', 'Tester1')
  assert.equal(f.channels.length, 5)
  off()
  assert.equal(f.channels[4].removed, true)
  assert.equal(f.userSubs.size, 0)
  t.mock.timers.tick(60_000)
  assert.equal(f.channels.length, 5)
})

const plain: CatchInput = { wrap: 0, quality: 0, hole: 'poi-1', avoid: [] }

test("the DAILY_LIMIT memo is the refused player's: another account asks the server, even one switched to mid-catch", async () => {
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  f.setRpc(async () => Promise.reject(new Error('DAILY_LIMIT')))
  await assert.rejects(api.catchGift(plain), /DAILY_LIMIT/)
  // another account, signed in from another tab (auth-js tells every tab, and none reloads): its catch reaches the RPC
  f.signIn('uuid-other', 'Other')
  f.setRpc(async () => ({ gift: row(3, 'Other'), replaced: null, count: 4 }))
  assert.equal((await api.catchGift(plain)).gift.username, 'Other')
  assert.equal(f.rpcs.length, 2)
  // the refused player again: still answered here
  f.signIn('uuid-me', 'Tester1')
  await assert.rejects(api.catchGift(plain), /DAILY_LIMIT/)
  assert.equal(f.rpcs.length, 2)

  // a refusal that comes back after a switch is the asker's, not the new player's
  const g = fakeKernel()
  const api2 = supabaseLake(g.k)
  let refuse!: () => void
  g.setRpc(() => new Promise((_, reject) => (refuse = () => reject(new Error('DAILY_LIMIT')))))
  const asked = api2.catchGift(plain)
  g.signIn('uuid-other', 'Other')
  refuse()
  await assert.rejects(asked, /DAILY_LIMIT/)
  g.setRpc(async () => ({ gift: row(3, 'Other'), replaced: null, count: 4 }))
  await api2.catchGift(plain)
  assert.equal(g.rpcs.length, 2)
})

test('the DAILY_LIMIT memo keeps the New York day of the server clock, not the device clock', async (t) => {
  // the device clock runs 5 minutes fast: it reads 00:01 on Dec 16 in New York while the server's reads 23:56 on Dec 15
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 16, 5, 1) })
  applySkew(-5 * 60_000)
  try {
    const f = fakeKernel()
    const api = supabaseLake(f.k)
    f.setRpc(async () => Promise.reject(new Error('DAILY_LIMIT')))
    await assert.rejects(api.catchGift(plain), /DAILY_LIMIT/)
    await assert.rejects(api.catchGift(plain), /DAILY_LIMIT/)
    assert.equal(f.rpcs.length, 1, 'remembered for the rest of Dec 15')
    // ten minutes on, Dec 16 has come on the server too: it is asked again
    t.mock.timers.tick(10 * 60_000)
    f.setRpc(async () => ({ gift: row(1, 'Tester1'), replaced: null, count: 2 }))
    await api.catchGift(plain)
    assert.equal(f.rpcs.length, 2)
  } finally {
    applySkew(0)
  }
})

test('a read that began before my catch and answers after it never takes the catch back', async () => {
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  const got: PileChange[] = []
  api.subscribe((c) => got.push(c))
  await api.load()
  const ch = f.channels[0]
  const open = f.hold()
  ch.status!('SUBSCRIBED') // the join's read starts, and waits
  f.setRpc(async () => ({ gift: row(12, 'Tester1'), replaced: null, count: 1 }))
  await api.catchGift({ wrap: 5, quality: 1, hole: 'poi-1', avoid: [] })
  open() // it answers from before the catch: no slot 12
  await tick()
  assert.deepEqual(got, [])
  // the catch is still known: its echo is nothing new, and neither is the next read's copy of it
  ch.onChange!({ eventType: 'INSERT', new: row(12, 'Tester1'), old: {} })
  f.setRows([row(12, 'Tester1')])
  ch.status!('SUBSCRIBED')
  await tick()
  assert.deepEqual(got, [])
})

test('a channel that joins resets the wait before the next fresh one', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  assert.equal(f.channels.length, 1)
  // closed twice: fresh channels after about 2 s, then about 4 s
  f.channels[0].status!('CLOSED')
  t.mock.timers.tick(2600)
  assert.equal(f.channels.length, 2)
  f.channels[1].status!('CLOSED')
  t.mock.timers.tick(5100)
  assert.equal(f.channels.length, 3)
  // this one joins, so after it closes the wait is about 2 s again rather than about 8
  f.channels[2].status!('SUBSCRIBED')
  await tick()
  f.channels[2].status!('CLOSED')
  t.mock.timers.tick(2600)
  assert.equal(f.channels.length, 4)
  off()
})

const follows = (f: ReturnType<typeof fakeKernel>) => f.rpcs.filter((r) => r.fn === 'lake_follow_me').length

test('the first read of each sign-in asks lake_follow_me once; a visitor never does', async (t) => {
  const f = fakeKernel({ user: null, name: null })
  f.setRpc(async () => null)
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  assert.equal(follows(f), 0, 'a visitor')
  // the sign-in check finishes: the read that comes with it asks, once
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 1)
  await api.load()
  f.channels.at(-1)!.status!('SUBSCRIBED')
  await tick()
  assert.equal(follows(f), 1, 'later reads ask nothing')
  // another account asks for itself, once; coming back is a sign-in of its own, which asks once more
  f.signIn('uuid-other', 'Other')
  await tick()
  assert.equal(follows(f), 2)
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 3)
  await api.load()
  await tick()
  assert.equal(follows(f), 3, 'once')
  // a call that fails is only logged
  const warn = t.mock.method(console, 'warn', () => {})
  f.setRpc(async () => Promise.reject(new Error('RATE_LIMITED')))
  f.signIn('uuid-3', 'Three')
  await tick()
  assert.equal(follows(f), 4)
  assert.equal(warn.mock.calls.length, 1)
  assert.match(String(warn.mock.calls[0].arguments[0]), /lake_follow_me failed/)
  off()
})

test('a burst of changes to my own name or coat asks lake_follow_me once, FOLLOW_DELAY_MS after the last', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  f.setRpc(async () => null)
  let emit: (l: OwnLook) => void = () => {}
  let watching = 0
  const watch: WatchLook = (cb) => {
    watching++
    emit = cb
    cb({ id: 'uuid-me', username: null, coat: null })
    return () => {
      watching--
      emit = () => {}
    }
  }
  const api = supabaseLake(f.k, watch)
  const off = api.subscribe(() => {})
  const look = (username: string | null, coat: string | null, id: string | null = 'uuid-me') => emit({ id, username, coat })
  // the profile arriving is no change
  look('Tester1', '#aa0000')
  t.mock.timers.tick(30_000)
  assert.equal(follows(f), 0)
  // a burst: a coat, another coat 4 s later, then a case-only rename 4 s after that
  look('Tester1', '#bb0000')
  t.mock.timers.tick(4000)
  look('Tester1', '#cc0000')
  t.mock.timers.tick(4000)
  look('tester1', '#cc0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS - 100)
  assert.equal(follows(f), 0, 'not before FOLLOW_DELAY_MS after the last change')
  t.mock.timers.tick(100)
  assert.equal(follows(f), 1)
  t.mock.timers.tick(60_000)
  assert.equal(follows(f), 1, 'one call for the burst')
  // the same look again is no change
  look('tester1', '#cc0000')
  t.mock.timers.tick(30_000)
  assert.equal(follows(f), 1)
  // a change, then another player before the call: neither asks here (the new one's first read does)
  look('tester1', '#dd0000')
  t.mock.timers.tick(5000)
  look('Other', '#dd0000', 'uuid-other')
  t.mock.timers.tick(30_000)
  assert.equal(follows(f), 1)
  // with the last listener gone, the look isn't watched: the watch is let go
  assert.equal(watching, 1)
  off()
  assert.equal(watching, 0, 'the watch is let go')
  look('Other', '#ee0000', 'uuid-other')
  t.mock.timers.tick(30_000)
  assert.equal(follows(f), 1)
})

/** A watcher the test drives: `look(...)` is the store's player changing. */
function watcher(first: OwnLook) {
  let emit: (l: OwnLook) => void = () => {}
  const watch: WatchLook = (cb) => {
    emit = cb
    cb(first)
    return () => {
      emit = () => {}
    }
  }
  const look = (username: string, coat: string, id = 'uuid-me') => emit({ id, username, coat })
  return { watch, look }
}

test('lake_follow_me answered inside the window: one retry when it opens, never a second, and none after an error', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: (number | Error)[] = [4000, 3000]
  f.setRpc(async (fn) => {
    if (fn !== 'lake_follow_me') return null
    const a = answers.shift() ?? 0
    if (a instanceof Error) throw a
    return a
  })
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  const off = api.subscribe(() => {})
  w.look('Tester1', '#bb0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  assert.equal(follows(f), 1)
  // 4000 ms left: the retry comes just after them
  t.mock.timers.tick(4000 + FOLLOW_RETRY_PAD_MS - 1)
  assert.equal(follows(f), 1)
  t.mock.timers.tick(1)
  await tick()
  assert.equal(follows(f), 2, 'the retry')
  // the retry answered 3000 too (another save shut the window again): no second retry
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2)
  // an error is logged and not retried
  const warn = t.mock.method(console, 'warn', () => {})
  answers.push(new Error('PGRST202'))
  w.look('Tester1', '#cc0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 3)
  assert.equal(warn.mock.calls.length, 1)
  off()
})

test('a waiting retry gives way to a newer change, to another player, and to the last listener leaving', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: number[] = []
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  let off = api.subscribe(() => {})
  // a retry waits 5 s; a newer change before then: its own call, FOLLOW_DELAY_MS after it, and no retry before
  answers.push(5000)
  w.look('Tester1', '#bb0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  assert.equal(follows(f), 1)
  w.look('Tester1', '#cc0000')
  t.mock.timers.tick(5000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 1, 'the newer change dropped the retry')
  t.mock.timers.tick(FOLLOW_DELAY_MS - 5000 - FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 2, "the newer change's call")
  // a retry waiting, and another player signs in: dropped
  answers.push(5000)
  w.look('Tester1', '#dd0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  assert.equal(follows(f), 3)
  w.look('Other', '#dd0000', 'uuid-other')
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 3, "another player's look dropped the retry")
  off()
  // an answer that comes back after the last listener left starts nothing
  off = api.subscribe(() => {})
  let answer!: (n: number) => void
  f.setRpc((fn) => (fn === 'lake_follow_me' ? new Promise((r) => (answer = r)) : Promise.resolve(null)))
  w.look('Other', '#ee0000', 'uuid-other')
  w.look('Other', '#ff0000', 'uuid-other')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  assert.equal(follows(f), 4)
  off()
  answer(5000)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 4)
})

test("an answer for one player brings no retry once another has signed in on this page", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: ((n: number) => void)[] = []
  f.setRpc((fn) => (fn === 'lake_follow_me' ? new Promise<number>((r) => answers.push(r)) : Promise.resolve(null)))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  assert.equal(follows(f), 1)
  // another account signs in before the first player's answer comes back: its own first read asks for it
  f.signIn('uuid-other', 'Other')
  await tick()
  assert.equal(follows(f), 2)
  answers[1](0)
  answers[0](3000)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2, "no retry for the first player's answer")
  off()
})

test("a first read's answer while a change's call is waiting starts no retry: that call is coming anyway", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers = [5000]
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  const off = api.subscribe(() => {})
  // the first read is slow, and the player saves a coat meanwhile
  const open = f.hold()
  const loaded = api.load()
  w.look('Tester1', '#bb0000')
  open()
  await loaded
  await tick()
  assert.equal(follows(f), 1, "the first read's call")
  t.mock.timers.tick(5000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 1, "no retry: the change's call is waiting")
  t.mock.timers.tick(FOLLOW_DELAY_MS - 5000 - FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 2, "the change's call")
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2)
  off()
})

test("the first read's lake_follow_me, answered inside the window, is retried once too", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers = [2000, 0, 3_600_000]
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  t.mock.timers.tick(2000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 2)
  // an answer past the 10 s window (a server clock gone wrong) waits no longer than a change would
  f.signIn('uuid-other', 'Other')
  await tick()
  assert.equal(follows(f), 3)
  t.mock.timers.tick(FOLLOW_DELAY_MS + FOLLOW_RETRY_PAD_MS - 1)
  assert.equal(follows(f), 3)
  t.mock.timers.tick(1)
  await tick()
  assert.equal(follows(f), 4)
  off()
})

test("a refusal that comes back after New York's midnight is remembered for the day of the catch, not the next", async (t) => {
  // 23:59:59 on Dec 15 in New York, on a world clock with no skew: the day is taken before the RPC is awaited
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 16, 4, 59, 59) })
  applySkew(0)
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  let refuse!: () => void
  f.setRpc((fn) => (fn === 'catch_gift' ? new Promise((_, reject) => (refuse = () => reject(new Error('DAILY_LIMIT')))) : Promise.resolve(null)))
  const asked = api.catchGift(plain)
  // the refusal arrives two seconds later, on Dec 16
  t.mock.timers.tick(2000)
  refuse()
  await assert.rejects(asked, /DAILY_LIMIT/)
  // it was Dec 15's limit: the first catch of Dec 16 reaches the server
  f.setRpc(async () => ({ gift: row(1, 'Tester1'), replaced: null, count: 2 }))
  assert.equal((await api.catchGift(plain)).gift.slot, 1)
  assert.equal(f.rpcs.filter((r) => r.fn === 'catch_gift').length, 2)
})

test('a change of look, then the last listener leaving before FOLLOW_DELAY_MS, asks nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  const off = api.subscribe(() => {})
  w.look('Tester1', '#bb0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS - 1)
  off()
  t.mock.timers.tick(30_000)
  await tick()
  assert.equal(follows(f), 0)
})

test('a first read that fails asks nothing, by load or by a join; the first that succeeds asks once', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const f = fakeKernel()
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  f.failNextRead()
  await assert.rejects(api.load(), /boom/)
  f.failNextRead()
  f.channels.at(-1)!.status!('SUBSCRIBED')
  await tick()
  assert.equal(f.reads.length, 2)
  assert.equal(follows(f), 0, 'no read has succeeded yet')
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  off()
})

test('a retry dropped by a sign-out: the same player, back inside the window, asks again, with its own one retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers = [5000, 4000]
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1, 'the first read asks, and is answered inside the window')
  // signed out before the retry, and back in while the window's still shut
  f.signIn(null, null)
  await tick()
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 2, 'the first read back asks again')
  // with its own one retry: two calls for this load
  t.mock.timers.tick(4000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 3)
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 3)
  // out and back in again, after a retry that ran: a sign-in of its own, which asks once
  f.signIn(null, null)
  await tick()
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 4)
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 4)
  off()
})

test('an answer inside the window that comes back after a sign-out: the same player, back, asks again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: ((n: number) => void)[] = []
  f.setRpc((fn) => (fn === 'lake_follow_me' ? new Promise<number>((r) => answers.push(r)) : Promise.resolve(null)))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  f.signIn(null, null)
  await tick()
  answers[0](5000)
  await tick()
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 2, 'the first read back asks again')
  answers[1](0)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2)
  off()
})

test('an answer of null or of nothing (an older 0008) starts no retry, on the clock', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  const off = api.subscribe(() => {})
  // the fake answers lake_follow_me with null
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 1, 'null: no retry')
  f.setRpc(async () => undefined)
  w.look('Tester1', '#bb0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  assert.equal(follows(f), 2, "the change's call")
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2, 'nothing: no retry')
  off()
})

test('a read still on its way when the last listener leaves asks nothing, and starts no retry; the next listener asks', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? 5000 : null))
  const api = supabaseLake(f.k)
  let off = api.subscribe(() => {})
  // the join's read starts and waits; the last listener leaves; then the read answers
  const open = f.hold()
  f.channels.at(-1)!.status!('SUBSCRIBED')
  await tick()
  assert.equal(f.reads.length, 1)
  off()
  open()
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 0, 'nothing after the last listener left')
  // so the next listener's first read is still the first for this player
  off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  off()
})

test("a first read's call still out across a sign-out and back: the read back asks for itself; the old answer starts nothing", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: ((n: number) => void)[] = []
  f.setRpc((fn) => (fn === 'lake_follow_me' ? new Promise<number>((r) => answers.push(r)) : Promise.resolve(null)))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1)
  // out and back in while that call is still out
  f.signIn(null, null)
  await tick()
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 2, 'the first read back asks')
  // both answer inside the window: only the new call has its retry
  answers[0](5000)
  await tick()
  answers[1](4000)
  await tick()
  t.mock.timers.tick(4000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 3, "the new call's retry")
  answers[2](0)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 3)
  off()
})

test("a change of look drops the first read's waiting retry for its own call: later reads ask nothing more", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers = [5000]
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const w = watcher({ id: 'uuid-me', username: 'Tester1', coat: '#aa0000' })
  const api = supabaseLake(f.k, w.watch)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1, 'the first read asks, answered inside the window')
  w.look('Tester2', '#aa0000')
  t.mock.timers.tick(FOLLOW_DELAY_MS)
  await tick()
  assert.equal(follows(f), 2, "the change's call, in the retry's place")
  // a rejoin's read, and another, ask nothing
  f.channels.at(-1)!.status!('SUBSCRIBED')
  await tick()
  await api.load()
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2)
  off()
})

test("a retry's call answered inside the window after a sign-out starts nothing; back in, the first read asks", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers: ((n: number) => void)[] = []
  f.setRpc((fn) => (fn === 'lake_follow_me' ? new Promise<number>((r) => answers.push(r)) : Promise.resolve(null)))
  const api = supabaseLake(f.k)
  const off = api.subscribe(() => {})
  await api.load()
  await tick()
  answers[0](5000)
  await tick()
  t.mock.timers.tick(5000 + FOLLOW_RETRY_PAD_MS)
  await tick()
  assert.equal(follows(f), 2, 'the retry asks')
  // signed out while the retry's call is out, which then answers inside the window
  f.signIn(null, null)
  await tick()
  answers[1](3000)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2, 'nothing more while signed out')
  f.signIn('uuid-me', 'Tester1')
  await tick()
  assert.equal(follows(f), 3, 'the first read back asks')
  answers[2](0)
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 3)
  off()
})

test("a retry dropped by the last listener leaving: the next listener's first read asks again, once", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fakeKernel()
  const answers = [5000]
  f.setRpc(async (fn) => (fn === 'lake_follow_me' ? (answers.shift() ?? 0) : null))
  const api = supabaseLake(f.k)
  let off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 1, 'answered inside the window: a retry waits')
  off()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 1, 'dropped with the last listener')
  off = api.subscribe(() => {})
  await api.load()
  await tick()
  assert.equal(follows(f), 2, "the next listener's first read")
  await api.load()
  await tick()
  t.mock.timers.tick(60_000)
  await tick()
  assert.equal(follows(f), 2, 'once')
  off()
})
