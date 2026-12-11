/**
 * The sled's server half (src/features/sled/api.ts, migration 0004) against a stand-in kernel: what each call sends,
 * what it makes of the answers and refusals (a time the server can't vouch for goes again untimed; nothing throws into
 * the ride), the server's word joining this device's record for the door, the demo's board only in demo builds, and
 * the ready card's "Fastest today". build-sled.md item 9, sled.md "Persistence" and §7.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKV } from '../../src/lib/kv.ts'
import type { Kernel } from '../../src/lib/backend.ts'
import { demoBoard, DEMO_RIDERS, fastestRows, localSled, supabaseSled } from '../../src/features/sled/api.ts'
import { dayKey, EMPTY_DAY, mergeServerDay, today, type SledDay } from '../../src/features/sled/state.ts'

type Call = { fn: string; args?: Record<string, unknown> }
function fakeKernel(o: { mode?: 'local' | 'supabase'; demo?: boolean; user?: string | null; rpc?: (c: Call) => unknown } = {}) {
  const store = new Map<string, string>()
  const kv = createKV({
    storage: () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }),
    locks: () => null,
    listen: () => () => {},
  })
  const calls: Call[] = []
  const user = o.user === undefined ? '00000000-0000-4000-8000-0000000000a1' : o.user
  const k: Kernel = {
    mode: o.mode ?? 'supabase',
    demo: !!o.demo,
    sb: null,
    schema: 'public',
    db: null,
    topic: (n) => n,
    rpc: <T,>(fn: string, args?: Record<string, unknown>) => {
      const c = { fn, args }
      calls.push(c)
      try {
        return Promise.resolve((o.rpc ? o.rpc(c) : null) as T)
      } catch (e) {
        return Promise.reject(e)
      }
    },
    userId: () => user,
    username: () => (user ? 'Tester1' : null),
    onUser: () => () => {},
    kv,
    serverTime: () => Promise.resolve(Date.now()),
  }
  const day = (d: number): SledDay => ({ ...EMPTY_DAY, ...(kv.read<Partial<SledDay> | null>(dayKey(d, k), null) ?? {}) })
  return { k, calls, day }
}
/** Runs `f` with console.warn caught: answers what it returned and what was warned. */
async function warned<T>(f: () => Promise<T>): Promise<{ v: T; warns: string[] }> {
  const was = console.warn
  const warns: string[] = []
  console.warn = (...a: unknown[]) => void warns.push(a.map(String).join(' '))
  try {
    return { v: await f(), warns }
  } finally {
    console.warn = was
  }
}
const TOKEN = '6f9619ff-8b86-4011-b42d-00c04fc964ff'

test('production local mode tells nobody and shows no board; demo builds show the demo names, the same all day', async () => {
  const { k } = fakeKernel({ mode: 'local' })
  const L = localSled(k)
  assert.equal(await L.start(), null)
  assert.equal(await L.record({ token: null, ms: 50_000, crashes: 0, assist: 0, user: k.userId() }), null)
  assert.equal(await L.mine(), null)
  assert.deepEqual(await L.board(), [])
  const D = localSled(fakeKernel({ mode: 'local', demo: true }).k)
  const b = await D.board()
  assert.deepEqual(b, demoBoard(today()))
  assert.deepEqual(b.map((r) => r.username).sort(), [...DEMO_RIDERS].sort())
  for (let d = 1; d <= 12; d++) {
    const r = demoBoard(d)
    assert.deepEqual(r, demoBoard(d), 'the same for the whole day')
    for (let i = 0; i < r.length; i++) {
      assert.ok(r[i].best >= 47_000 && r[i].best <= 66_000 && r[i].best % 100 === 0, `${r[i].username} ${r[i].best}`)
      if (i) assert.ok(r[i - 1].best <= r[i].best, 'fastest first')
    }
  }
  assert.ok([2, 3, 4, 5].some((d) => demoBoard(d)[0].best !== demoBoard(1)[0].best), 'another day, other times')
})

test('a run token: asked for when signed in, and only a uuid is taken; a refusal or a fault answers none; signed out, no calls', async () => {
  let answer: unknown = TOKEN
  const { k, calls } = fakeKernel({ rpc: () => (answer instanceof Error ? (() => { throw answer })() : answer) })
  const S = supabaseSled(k)
  assert.equal(await S.start(), TOKEN)
  assert.deepEqual(calls.at(-1), { fn: 'start_sled_run', args: undefined })
  answer = 'not-a-token'
  assert.equal(await S.start(), null)
  answer = new Error('NOT_RELEASED')
  const quiet = await warned(() => S.start())
  assert.equal(quiet.v, null)
  assert.deepEqual(quiet.warns, [], 'before Day 1 is part of play, not a fault')
  answer = new Error('Failed to fetch')
  const loud = await warned(() => S.start())
  assert.equal(loud.v, null)
  assert.equal(loud.warns.length, 1)
  // signed out: no token, no arrival and no day to ask the server for (the board alone is anyone's: below)
  const out = fakeKernel({ user: null, rpc: () => TOKEN })
  const O = supabaseSled(out.k)
  assert.equal(await O.start(), null)
  assert.equal(await O.record({ token: TOKEN, ms: 50_000, crashes: 0, assist: 0, user: out.k.userId() }), null)
  assert.equal(await O.mine(), null)
  assert.equal(out.calls.length, 0, 'signed out: no call')
})

test('an arrival sends its token, a time only for the full run within 40 s to 10 minutes, and its crashes', async () => {
  const sent: Record<string, unknown>[] = []
  const { k, day } = fakeKernel({
    rpc: (c) => {
      sent.push(c.args!)
      return { day: 4, best_ms: 52_800, runs: 1, timed: true, rank: 3 }
    },
  })
  const S = supabaseSled(k)
  assert.deepEqual(await S.record({ token: TOKEN, ms: 52_800.4, crashes: 2, assist: 0, user: k.userId() }), { day: 4, best: 52_800, runs: 1, timed: true, rank: 3 })
  assert.deepEqual(sent.at(-1), { p_token: TOKEN, p_ms: 52_800, p_crashes: 2, p_assist: 0 })
  await S.record({ token: TOKEN, ms: 61_000, crashes: 0, assist: 1, user: k.userId() })
  assert.equal(sent.at(-1)!.p_ms, null, 'an assisted run sends no time')
  await S.record({ token: TOKEN, ms: 39_000, crashes: 5000, assist: 0, user: k.userId() })
  assert.equal(sent.at(-1)!.p_ms, null, 'a time the server would refuse is left off')
  assert.equal(sent.at(-1)!.p_crashes, 1000)
  await S.record({ token: null, ms: 700_000, crashes: -3, assist: 2, user: k.userId() })
  assert.deepEqual(sent.at(-1), { p_token: null, p_ms: null, p_crashes: 0, p_assist: 2 })
  // the server's answer joins the day's record: arrived, and its best where it is faster
  assert.equal(day(4).arrived, true)
  assert.equal(day(4).best, 52_800)
})

test('a time the server can\'t vouch for goes again untimed, so the arrival counts; other refusals answer none', async () => {
  let refuse = 'BAD_TIME'
  const sent: Record<string, unknown>[] = []
  const { k, day } = fakeKernel({
    rpc: (c) => {
      sent.push(c.args!)
      if (c.args!.p_ms !== null && refuse) throw new Error(refuse)
      if (refuse === 'TOO_SOON') throw new Error(refuse)
      return { day: 4, best_ms: null, runs: 2, timed: false, rank: null }
    },
  })
  const S = supabaseSled(k)
  const r = await warned(() => S.record({ token: TOKEN, ms: 47_500, crashes: 1, assist: 0, user: k.userId() }))
  assert.deepEqual(r.v, { day: 4, best: null, runs: 2, timed: false, rank: null })
  assert.deepEqual(sent, [
    { p_token: TOKEN, p_ms: 47_500, p_crashes: 1, p_assist: 0 },
    { p_token: TOKEN, p_ms: null, p_crashes: 1, p_assist: 0 },
  ], 'again without the time, the token sent to be used up')
  assert.equal(r.warns.length, 1)
  assert.equal(day(4).arrived, true)
  // TOO_SOON (or anything else) isn't sent again, and nothing throws into the ride
  refuse = 'TOO_SOON'
  sent.length = 0
  const q = await warned(() => S.record({ token: TOKEN, ms: 47_500, crashes: 0, assist: 0, user: k.userId() }))
  assert.equal(q.v, null)
  assert.equal(sent.length, 1)
  assert.deepEqual(q.warns, [])
})

test("my_sled joins this device's record for the door: arrived on either, the faster best, the rest left alone", async () => {
  let m: Record<string, unknown> = { day: 4, best_ms: 50_000, runs: 3, assist: 0, arrived: true }
  const { k, day } = fakeKernel({ rpc: () => m })
  await k.kv.update(dayKey(4, k), null, () => ({ ...EMPTY_DAY, best: 52_000, bestAny: 49_000, assist: 1, tips: ['tree'], intro: true }))
  const S = supabaseSled(k)
  assert.deepEqual(await S.mine(), { day: 4, best: 50_000, runs: 3, arrived: true })
  const d = day(4)
  assert.equal(d.arrived, true)
  assert.equal(d.best, 50_000, "the server's faster best")
  assert.equal(d.bestAny, 49_000, "this device's faster assisted best stays")
  assert.equal(d.assist, 1)
  assert.deepEqual(d.tips, ['tree'])
  assert.equal(d.intro, true)
  // a slower best on the server leaves this device's; an empty day writes nothing
  m = { day: 4, best_ms: 55_000, runs: 3, assist: 0, arrived: true }
  await S.mine()
  assert.equal(day(4).best, 50_000)
  m = { day: 5, best_ms: null, runs: 0, assist: null, arrived: false }
  assert.deepEqual(await S.mine(), { day: 5, best: null, runs: 0, arrived: false })
  assert.equal(k.kv.read(dayKey(5, k), null), null)
  // the day goes to its own record, never today's by the client's clock
  await mergeServerDay(k, { day: 3, best: 60_000, arrived: true })
  assert.equal(day(3).arrived, true)
  assert.equal(day(3).best, 60_000)
})

test("the board: the server's rows fastest first, malformed rows dropped, a fault an empty board", async () => {
  let rows: unknown = [
    { username: 'patristocrat', best_ms: 48_100, day: 4 },
    { username: 'frostbyte', best_ms: 47_900, day: 4 },
    { username: 'odd', best_ms: 'fast', day: 4 },
    { best_ms: 50_000 },
  ]
  const { k, calls } = fakeKernel({ user: null, rpc: () => (rows instanceof Error ? (() => { throw rows })() : rows) })
  const S = supabaseSled(k)
  assert.deepEqual(await S.board(), [
    { username: 'frostbyte', best: 47_900 },
    { username: 'patristocrat', best: 48_100 },
  ])
  assert.equal(calls[0].fn, 'sled_board', 'anyone may read it, signed in or not')
  rows = new Error('Failed to fetch')
  assert.deepEqual((await warned(() => S.board())).v, [])
})

test('"Fastest today" on the ready card: the 3 fastest, You at your place or below them', () => {
  const b = [
    { username: 'frostbyte', best: 47_900 },
    { username: 'vigenere_vibes', best: 50_300 },
    { username: 'Tester1', best: 51_000 },
    { username: 'mistletoe_hill', best: 52_000 },
  ]
  const row = (name: string, time: string, you = false) => ({ name, time, you })
  assert.deepEqual(fastestRows([], 'tester1', 52_800), [], 'no board, no list')
  // someone else signed in, slower than the 3
  assert.deepEqual(fastestRows(b, 'someone', 52_800), [row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3'), row('Tester1', '0:51.0'), row('You', '0:52.8', true)])
  // on the board (names match whatever their case): You in place, never twice
  assert.deepEqual(fastestRows(b, 'tester1', 51_000), [row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3'), row('You', '0:51.0', true)])
  assert.deepEqual(fastestRows(b, 'tester1', null), [row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3'), row('You', '0:51.0', true)])
  // this device's best is faster than the board's row for you (not sent yet): it takes its place
  assert.deepEqual(fastestRows(b, 'tester1', 48_000), [row('frostbyte', '0:47.9'), row('You', '0:48.0', true), row('vigenere_vibes', '0:50.3')])
  // the demo's board, or signed out: your best among theirs, at the top if it is fastest
  assert.deepEqual(fastestRows(b, null, 45_100), [row('You', '0:45.1', true), row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3')])
  // below the 3, on the board at 4th: You under them
  assert.deepEqual(fastestRows(b, 'mistletoe_hill', 60_000), [row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3'), row('Tester1', '0:51.0'), row('You', '0:52.0', true)])
  // equal times: the board's order, and a You from this device after the board's own
  assert.deepEqual(fastestRows(b, null, 50_300), [row('frostbyte', '0:47.9'), row('vigenere_vibes', '0:50.3'), row('You', '0:50.3', true)])
  assert.equal(fastestRows(b, null, null).length, 3, 'no time of your own: no You row')
  assert.deepEqual(fastestRows(b.slice(0, 1), null, null), [row('frostbyte', '0:47.9')])
})
