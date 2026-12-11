/**
 * The visitors' book's client half (src/features/springs/api.ts, migration 0010) against a stand-in kernel: what the
 * Supabase book sends and makes of the answers, the local book's rules (the server's, on this device), the demo's
 * signers only in demo builds, and the SQL and the client agreeing. springs.md §6.5 and §6.6, build-springs.md 8 and 9.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createKV } from '../../src/lib/kv.ts'
import type { Kernel } from '../../src/lib/backend.ts'
import { BOOKS, bookApi, DEMO_SIGNERS, localBook, parseBook, RECENT_MAX, RESIGN_MS, supabaseBook, TODAY_MS, type BookId, type BookInfo } from '../../src/features/springs/api.ts'

type Call = { fn: string; args?: Record<string, unknown> }
/** A kernel for one player (`local-tester1`, "tester1" unless given), its device storage shared through `store`. */
function fakeKernel(o: { mode?: 'local' | 'supabase'; demo?: boolean; user?: string | null; name?: string | null; store?: Map<string, string>; rpc?: (c: Call) => unknown } = {}) {
  const store = o.store ?? new Map<string, string>()
  const kv = createKV({
    storage: () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }),
    locks: () => null,
    listen: () => () => {},
  })
  const calls: Call[] = []
  const who = { id: o.user === undefined ? 'local-tester1' : o.user, name: o.name === undefined ? 'tester1' : o.name }
  const k: Kernel = {
    mode: o.mode ?? 'local',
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
    userId: () => who.id,
    username: () => (who.id === null ? null : who.name),
    onUser: () => () => {},
    kv,
    serverTime: () => Promise.resolve(Date.now()),
  }
  return { k, calls, store, who }
}

const SKY: BookId = 'sky-bath'
const NOWHERE = 'nowhere' as BookId
const H = 3_600_000
const T0 = Date.UTC(2026, 11, 16, 18)
const EMPTY: BookInfo = { today: 0, total: 0, mine: false, recent: [] }

test("parseBook takes the server's answer and refuses anything else", () => {
  const a = { today: 1, total: 3, mine: true, recent: ['tester1', 'frostbyte'] }
  assert.deepEqual(parseBook(a), a)
  assert.notEqual(parseBook(a).recent, a.recent, 'a copy of the list')
  const bad: unknown[] = [
    null,
    'book',
    [],
    {},
    { today: 2, total: 1, mine: false, recent: [] },
    { today: -1, total: 0, mine: false, recent: [] },
    { today: 0.5, total: 1, mine: false, recent: [] },
    { today: '0', total: 0, mine: false, recent: [] },
    { today: 0, total: 0, mine: 'no', recent: [] },
    { today: 0, total: 0, mine: false },
    { today: 0, total: 9, mine: false, recent: Array(RECENT_MAX + 1).fill('a') },
    { today: 0, total: 1, mine: false, recent: [7] },
  ]
  for (const b of bad) assert.throws(() => parseBook(b), { message: 'BAD_ANSWER' }, JSON.stringify(b))
})

test("the Supabase book calls the edition's read_book and sign_book with the book", async () => {
  const answer = { today: 2, total: 5, mine: true, recent: ['tester1', 'tester2'] }
  const { k, calls } = fakeKernel({ mode: 'supabase', user: '00000000-0000-4000-8000-0000000000a1', rpc: () => answer })
  const api = supabaseBook(k)
  assert.deepEqual(await api.read(SKY), answer)
  assert.deepEqual(await api.sign(SKY), answer)
  assert.deepEqual(calls, [
    { fn: 'read_book', args: { p_book: 'sky-bath' } },
    { fn: 'sign_book', args: { p_book: 'sky-bath' } },
  ])
  // bookApi follows the kernel's mode
  await bookApi(k).read(SKY)
  assert.equal(calls.length, 3)
  const local = fakeKernel()
  assert.deepEqual(await bookApi(local.k).read(SKY), EMPTY)
  assert.equal(local.calls.length, 0)
})

test("the Supabase book's refusals: signed out, an unknown book, the server's codes, a malformed answer", async () => {
  const out = fakeKernel({ mode: 'supabase', user: null, rpc: () => EMPTY })
  await assert.rejects(supabaseBook(out.k).sign(SKY), { message: 'NOT_SIGNED_IN' })
  assert.deepEqual(await supabaseBook(out.k).read(SKY), EMPTY, 'signed out, the book still reads')
  assert.deepEqual(out.calls.map((c) => c.fn), ['read_book'], 'signing out never reached the server')

  const { k, calls } = fakeKernel({
    mode: 'supabase',
    rpc: () => {
      throw new Error('NOT_RELEASED')
    },
  })
  await assert.rejects(supabaseBook(k).read(NOWHERE), { message: 'NOT_FOUND' })
  await assert.rejects(supabaseBook(k).sign(NOWHERE), { message: 'NOT_FOUND' })
  assert.equal(calls.length, 0, 'an unknown book never reaches the server')
  await assert.rejects(supabaseBook(k).sign(SKY), { message: 'NOT_RELEASED' })

  const odd = fakeKernel({ mode: 'supabase', rpc: () => ({ today: 1 }) })
  await assert.rejects(supabaseBook(odd.k).read(SKY), { message: 'BAD_ANSWER' })
})

test("production's local book starts empty, invents nobody, and holds one signature per player", async () => {
  let t = T0
  const a = fakeKernel()
  const b = fakeKernel({ store: a.store, user: 'local-tester2', name: 'tester2' })
  const out = fakeKernel({ store: a.store, user: null })
  const [A, B, O] = [a, b, out].map((p) => localBook(p.k, () => t))
  assert.deepEqual(await A.read(SKY), EMPTY)
  assert.equal(a.store.size, 0, 'reading writes nothing')
  assert.deepEqual(await A.sign(SKY), { today: 1, total: 1, mine: true, recent: ['tester1'] })
  assert.deepEqual(await B.read(SKY), { today: 1, total: 1, mine: false, recent: ['tester1'] })
  assert.deepEqual(await O.read(SKY), { today: 1, total: 1, mine: false, recent: [] }, 'no names for a reader signed out')
  t += 1000
  assert.deepEqual(await B.sign(SKY), { today: 2, total: 2, mine: true, recent: ['tester2', 'tester1'] })
  assert.deepEqual([...a.store.keys()], ['codemas:book:sky-bath'])
})

test('signing again moves the signature to now, at most once a minute', async () => {
  let t = T0
  const a = fakeKernel()
  const b = fakeKernel({ store: a.store, user: 'local-tester2', name: 'tester2' })
  const [A, B] = [a, b].map((p) => localBook(p.k, () => t))
  await A.sign(SKY)
  t += 1000
  await B.sign(SKY)
  t = T0 + RESIGN_MS - 1
  assert.deepEqual((await A.sign(SKY)).recent, ['tester2', 'tester1'], 'just under a minute: it stays')
  t = T0 + RESIGN_MS
  assert.deepEqual(await A.sign(SKY), { today: 2, total: 2, mine: true, recent: ['tester1', 'tester2'] }, 'a minute on: moved to now')
})

test("the local book's refusals", async () => {
  const out = fakeKernel({ user: null })
  await assert.rejects(localBook(out.k).sign(SKY), { message: 'NOT_SIGNED_IN' })
  const nameless = fakeKernel({ name: null })
  await assert.rejects(localBook(nameless.k).sign(SKY), { message: 'NO_PROFILE' })
  await assert.rejects(localBook(nameless.k).read(NOWHERE), { message: 'NOT_FOUND' })
  await assert.rejects(localBook(nameless.k).sign(NOWHERE), { message: 'NOT_FOUND' })
  assert.equal(out.store.size + nameless.store.size, 0, 'nothing written')
})

test("a demo book starts with three demo names, which age and are never made again, apart from production's", async () => {
  let t = T0
  const d = fakeKernel({ demo: true })
  const D = localBook(d.k, () => t)
  const seeds = DEMO_SIGNERS.map(([u]) => u)
  assert.deepEqual(seeds, ['frostbyte', 'patristocrat', 'mistletoe_hill'])
  assert.deepEqual(await D.read(SKY), { today: 1, total: 3, mine: false, recent: seeds }, 'frostbyte signed 2 hours ago')
  assert.deepEqual([...d.store.keys()], ['codemas:book:sky-bath:demo'], 'seeded once, under its own key')
  t += 23 * H
  assert.deepEqual(await D.read(SKY), { today: 0, total: 3, mine: false, recent: seeds }, 'a day on, nobody signed today')
  assert.deepEqual(await D.sign(SKY), { today: 1, total: 4, mine: true, recent: ['tester1', ...seeds] })
  // another demo tab on the device sees the same book
  const d2 = fakeKernel({ demo: true, store: d.store, user: 'local-tester2', name: 'tester2' })
  assert.deepEqual(await localBook(d2.k, () => t).read(SKY), { today: 1, total: 4, mine: false, recent: ['tester1', ...seeds] })
  // production's local mode on the same device never sees the demo's names
  const p = fakeKernel({ store: d.store })
  assert.deepEqual(await localBook(p.k, () => t).read(SKY), EMPTY)
})

test("recent holds the newest 8, newest first, ties by name, with the reader's own name as it is now", async () => {
  const store = new Map<string, string>()
  let t = T0
  const names = ['kilo', 'juliet', 'india', 'hotel', 'golf', 'foxtrot', 'echo', 'delta', 'charlie', 'bravo']
  const players = names.map((n) => fakeKernel({ store, user: `local-${n}`, name: n }))
  for (const p of players) {
    await localBook(p.k, () => t).sign(SKY)
    if (p.who.name !== 'golf') t += 1000 // golf and foxtrot sign in the same millisecond
  }
  const hotel = players[3]
  assert.deepEqual(await localBook(hotel.k, () => t).read(SKY), {
    today: 10,
    total: 10,
    mine: true,
    recent: ['bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india'],
  })
  hotel.who.name = 'hotel_two'
  assert.deepEqual((await localBook(hotel.k, () => t).read(SKY)).recent.slice(6), ['hotel_two', 'india'])
  // kilo, the oldest of the ten, isn't listed but still finds their signature
  assert.equal((await localBook(players[0].k, () => t).read(SKY)).mine, true)
})

test("today counts the last 24 hours, as read_book's window does", async () => {
  let t = T0
  const A = localBook(fakeKernel().k, () => t)
  await A.sign(SKY)
  t = T0 + TODAY_MS - 1
  assert.equal((await A.read(SKY)).today, 1)
  t = T0 + TODAY_MS
  assert.deepEqual(await A.read(SKY), { today: 0, total: 1, mine: true, recent: ['tester1'] })
})

test('a damaged local record keeps only whole signatures, and an unreadable one reads as empty', async () => {
  const a = fakeKernel()
  const A = localBook(a.k, () => T0)
  const key = 'codemas:book:sky-bath'
  a.store.set(key, JSON.stringify({ v: 1, sigs: [{ id: 'local-x' }, null, { id: 'local-y', u: 'yankee', at: 'soon' }, { id: 'local-zulu', u: 'zulu', at: T0 - H }] }))
  assert.deepEqual(await A.read(SKY), { today: 1, total: 1, mine: false, recent: ['zulu'] })
  a.store.set(key, '{oops')
  assert.deepEqual(await A.read(SKY), EMPTY)
  assert.deepEqual(await A.sign(SKY), { today: 1, total: 1, mine: true, recent: ['tester1'] }, 'the next signature starts it again')
})

// ---------------------------------------------------------------------------------------------------------------------
// 0010 and the client agree (check.sh's editions.sql checks the twins in a database; this catches a hand edit sooner)
// ---------------------------------------------------------------------------------------------------------------------
const sql = readFileSync(new URL('../../supabase/migrations/0010_springs.sql', import.meta.url), 'utf8')
const [, beta, live] = sql.split(/^-- The (?:beta \(public\)|real event \(live\).*)$/m)

test('0010 has a beta half and a live half', () => {
  assert.ok(beta && live, 'the section headers moved')
  assert.ok(beta.includes('create table public.book_signatures') && live.includes('create table live.book_signatures'))
})

test("0010's books and numbers are the client's", () => {
  const lists = [...beta.matchAll(/book (?:not )?in \(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]))
  assert.equal(lists.length, 3, "the table's check, read_book's and sign_book's")
  for (const l of lists) assert.deepEqual(l, [...BOOKS])
  assert.equal(beta.split(`limit ${RECENT_MAX})`).length - 1, 1, "read_book's recent list")
  assert.equal(beta.split(`interval '${TODAY_MS / H} hours'`).length - 1, 1, "read_book's today")
  assert.equal(beta.split(`interval '${RESIGN_MS / 60_000} minute'`).length - 1, 1, "sign_book's minute")
})

test('anyone may read a book, only signed-in players sign, and no client reads the table', () => {
  for (const [half, s] of [['beta', beta], ['live', live]] as const) {
    const ed = half === 'beta' ? 'public' : 'live'
    assert.ok(s.includes(`grant execute on function ${ed}.read_book(text) to anon, authenticated;`), half)
    assert.ok(s.includes(`revoke execute on function ${ed}.sign_book(text) from public, anon;`), half)
    assert.ok(s.includes(`grant execute on function ${ed}.sign_book(text) to authenticated;`), half)
    assert.doesNotMatch(s, /create policy/, `${half}: no policies`)
    assert.doesNotMatch(s, /grant (?:select|insert|update|delete|all)[^;]* on [a-z]+\.book_signatures to (?:anon|authenticated)/, `${half}: no table grants to clients`)
  }
  assert.ok(beta.includes('revoke all on public.book_signatures from anon, authenticated;'), "the beta takes back Supabase's default grants")
})

test('the live half is the beta half with the edition swapped', () => {
  const swapped = beta
    .replace(/public\.(book_signatures|read_book|sign_book)\b/g, 'live.$1')
    .replace(/set search_path = public, pg_temp/g, 'set search_path = live, pg_temp')
    // Supabase grants nothing new in live, so the beta's revoke of its default table grants has no twin
    .replace(/^revoke all on live\.book_signatures from anon, authenticated;\n/m, '')
  // live grants service_role what Supabase gives it in public by default (as 0003 does)
  const own = (s: string) => s.replace(/^grant [^\n]* to service_role;\n/gm, '')
  const body = (s: string) => s.replace(/^-- -{20,}\n?/gm, '').trim()
  assert.equal(body(own(live)), body(swapped))
  assert.ok(beta.includes('public.profiles') && live.includes('public.profiles'), 'both read the shared profiles')
})
