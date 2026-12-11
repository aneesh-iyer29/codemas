/**
 * The local backend (gingerbread.md §6.4, §12): bakes and the 10 s gap, the name and body checks, Day 1, hearts and
 * their recount, take-backs, no hearts or reports on your own house, three reporters hiding a house its owner still
 * sees, removals that keep the first bake's date and the reports, samples that follow the clock (bakers and hearts
 * only in the demo), the gallery's order and pages, and garbage in storage. Then the Supabase backend's gallery total,
 * and the names it calls 0007's functions and their arguments by.
 */
import { test, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fakeKernel, type Store } from './kernel.ts'
import { localGingerbread, cleanPool, supabaseGingerbread } from '../../src/features/gingerbread/api.ts'
import { starter, type HouseBody } from '../../src/features/gingerbread/format.ts'
import { setNow } from '../../src/lib/clock.ts'
import type { GbReportReason } from '../../src/features/gingerbread/types.ts'
import { releaseAt } from '../../src/lib/config.ts'

const day1 = releaseAt(1).getTime()
// every test plays an hour into Day 1 unless it moves the clock (the server takes nothing before: NOT_RELEASED)
beforeEach(() => setNow(new Date(day1 + 3_600_000)))
afterEach(() => setNow(new Date()))

const house = starter('cottage')
/** Clears an account's rate-limit log, as if 10 s had passed. */
const later = (store: Store, uid: string) => store.delete(`codemas:gb:log:${uid}`)
const rejects = async (p: Promise<unknown>, code: string) => assert.rejects(p, (e: Error) => e.message === code)

test('bake, read back, re-bake: the rev climbs and the first bake’s date stays', async () => {
  const { k, store } = fakeKernel()
  const gb = localGingerbread(k)
  assert.equal(await gb.mine(), null)
  const a = await gb.save('Gumdrop Manor', house)
  assert.equal(a.rev, 1)
  assert.equal(a.hidden, false)
  const mine = await gb.mine()
  assert.ok(mine)
  assert.equal(mine.name, 'Gumdrop Manor')
  assert.equal(mine.username, 'me')
  assert.equal(mine.mine, true)
  assert.deepEqual(mine.body, house)
  later(store, 'local-me')
  const b = await gb.save('  Gumdrop   Hall ', starter('tower'))
  assert.equal(b.rev, 2)
  assert.equal(b.created_at, a.created_at)
  assert.equal((await gb.get('local-me'))?.name, 'Gumdrop Hall')
})

test('one bake per 10 s, and the checks on name, body and sign-in', async () => {
  const { k, setUser } = fakeKernel()
  const gb = localGingerbread(k)
  await gb.save('Nook', house)
  await rejects(gb.save('Nook', house), 'RATE_LIMITED')
  await rejects(gb.save('   ', house), 'BAD_NAME')
  await rejects(gb.save('x'.repeat(33), house), 'BAD_NAME')
  await rejects(gb.save('www.cookies.com', house), 'NAME_NOT_ALLOWED')
  await rejects(gb.save('me@home', house), 'NAME_NOT_ALLOWED')
  await rejects(gb.save('Mint: Nook', house), 'BAD_NAME')
  await rejects(gb.save('\u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03cc Hall', house), 'BAD_NAME')
  await rejects(gb.save('Fine', { ...house, pieces: [[99, 0, 0, 0, 0, 0]] } as HouseBody), 'BAD_HOUSE')
  setUser(null)
  await rejects(gb.save('Nook', house), 'NOT_SIGNED_IN')
  await rejects(gb.heart('local-bob', true), 'NOT_SIGNED_IN')
})

test('hearts across accounts: toggles, recount, no heart on your own house', async () => {
  const store: Store = new Map()
  const alice = fakeKernel({ user: 'local-alice', store })
  const bob = fakeKernel({ user: 'local-bob', store })
  const carol = fakeKernel({ user: 'local-carol', store })
  await localGingerbread(alice.k).save('Alice House', house)
  const b = localGingerbread(bob.k)
  assert.equal(await b.heart('local-alice', true), 1)
  assert.equal(await b.heart('local-alice', true), 1, 'one heart per account')
  assert.equal(await localGingerbread(carol.k).heart('local-alice', true), 2)
  assert.equal(await b.heart('local-alice', false), 1)
  assert.equal((await b.get('local-alice'))?.hearted, false)
  assert.equal((await localGingerbread(carol.k).get('local-alice'))?.hearted, true)
  await rejects(localGingerbread(alice.k).heart('local-alice', true), 'OWN_HOUSE')
  await rejects(b.heart('local-nobody', true), 'NOT_FOUND')
  // alice stays alice after bob's tab opened
  assert.equal(alice.k.userId(), 'local-alice')
  assert.equal((await localGingerbread(alice.k).mine())?.name, 'Alice House')
})

test('nothing is baked, hearted or reported before Day 1 by the client clock; reads go on', async () => {
  const store: Store = new Map()
  await localGingerbread(fakeKernel({ user: 'local-alice', store }).k).save('Alice House', house)
  const bob = localGingerbread(fakeKernel({ user: 'local-bob', store }).k)
  // a minute early, so a slow run doesn't reach noon before the last refusal
  setNow(new Date(day1 - 60_000))
  await rejects(bob.save('Bob House', house), 'NOT_RELEASED')
  await rejects(bob.heart('local-alice', true), 'NOT_RELEASED')
  await rejects(bob.heart('local-alice', false), 'NOT_RELEASED')
  await rejects(bob.report('local-alice', 'name'), 'NOT_RELEASED')
  assert.equal((await bob.get('local-alice'))?.name, 'Alice House')
  assert.ok(!store.has('codemas:gb:log:local-bob'), 'the refusals spent no bake, heart or report')
  setNow(new Date(day1))
  assert.equal((await bob.save('Bob House', house)).rev, 1, 'open at noon')
})

test('taking a heart back never fails on a hidden or missing house, and answers 0', async () => {
  const store: Store = new Map()
  const owner = localGingerbread(fakeKernel({ user: 'local-alice', store }).k)
  await owner.save('Alice House', house)
  const fan = localGingerbread(fakeKernel({ user: 'local-fan', store }).k)
  assert.equal(await fan.heart('local-alice', true), 1)
  for (const u of ['local-b', 'local-c', 'local-d']) await localGingerbread(fakeKernel({ user: u, store }).k).report('local-alice', 'name')
  assert.equal(await fan.heart('local-alice', false), 0, 'a hidden house: 0, not its count')
  assert.equal((await owner.mine())?.hearts, 0, 'the heart came off all the same')
  assert.equal(await fan.heart('local-nobody', false), 0, 'a missing house: 0')
  await rejects(fan.heart('local-nobody', true), 'NOT_FOUND')
  const sample = (await fan.samples())[0]
  assert.equal(await fan.heart(sample.owner, false), 0, 'a sample, which takes no hearts here')
  await rejects(fan.heart(sample.owner, true), 'NOT_FOUND')
})

test('30 heart changes a minute', async () => {
  const store: Store = new Map()
  await localGingerbread(fakeKernel({ user: 'local-alice', store }).k).save('Alice House', house)
  const b = localGingerbread(fakeKernel({ user: 'local-bob', store }).k)
  for (let i = 0; i < 30; i++) await b.heart('local-alice', i % 2 === 0)
  await rejects(b.heart('local-alice', true), 'RATE_LIMITED')
})

test('three reporters hide a house; its owner still sees it, nobody else does', async () => {
  const store: Store = new Map()
  const owner = localGingerbread(fakeKernel({ user: 'local-alice', store }).k)
  await owner.save('Alice House', house)
  await rejects(owner.report('local-alice', 'name'), 'OWN_HOUSE')
  const others = ['local-b', 'local-c', 'local-d'].map((u) => localGingerbread(fakeKernel({ user: u, store }).k))
  await others[0].report('local-alice', 'name')
  await others[0].report('local-alice', 'design')
  await others[1].report('local-alice', 'other')
  assert.equal((await others[2].get('local-alice'))?.hidden, false, 'two reporters: still up')
  await others[2].report('local-alice', 'name')
  assert.equal(await others[2].get('local-alice'), null)
  assert.ok(!(await others[2].lane()).some((r) => r.owner === 'local-alice'))
  assert.ok(!(await others[2].gallery({ sort: 'new' })).rows.some((r) => r.owner === 'local-alice'))
  // no hearts or reports on a hidden house, but a heart can be taken back
  await rejects(others[0].heart('local-alice', true), 'NOT_FOUND')
  await others[0].heart('local-alice', false)
  await rejects(others[0].report('local-alice', 'name'), 'NOT_FOUND')
  const mine = await owner.mine()
  assert.equal(mine?.hidden, true)
  assert.ok((await owner.gallery({ sort: 'new' })).rows.some((r) => r.owner === 'local-alice' && r.hidden))
  // re-baking doesn't unhide it
  later(store, 'local-alice')
  assert.equal((await owner.save('Alice House Two', house)).hidden, true)
})

test('a repeat report changes nothing and costs nothing, even at the day’s 10', async () => {
  const store: Store = new Map()
  const owners = Array.from({ length: 11 }, (_, i) => `local-o${i}`)
  for (const o of owners) await localGingerbread(fakeKernel({ user: o, store }).k).save('Mint Nook', house)
  const me = localGingerbread(fakeKernel({ user: 'local-me', store }).k)
  for (let i = 0; i < 10; i++) await me.report(owners[i], 'name')
  await me.report(owners[0], 'design')
  const reports = cleanPool(JSON.parse(store.get('codemas:gb:pool')!))['local-o0'].reports
  assert.deepEqual(reports.map((r) => r.reason), ['name'])
  await rejects(me.report(owners[10], 'name'), 'RATE_LIMITED')
})

test('removing a house and baking again keeps the first bake’s date and the reports; the rev and hearts start over', async () => {
  const store: Store = new Map()
  const owner = localGingerbread(fakeKernel({ user: 'local-alice', store }).k)
  const first = await owner.save('Alice House', house)
  later(store, 'local-alice')
  await owner.save('Alice House Two', house)
  const fan = localGingerbread(fakeKernel({ user: 'local-fan', store }).k)
  await fan.heart('local-alice', true)
  const two = ['local-b', 'local-c'].map((u) => localGingerbread(fakeKernel({ user: u, store }).k))
  for (const r of two) await r.report('local-alice', 'design')
  setNow(new Date(day1 + 5 * 3_600_000))
  await owner.remove()
  assert.equal(await owner.mine(), null)
  await rejects(two[0].report('local-alice', 'name'), 'NOT_FOUND')
  await owner.remove() // nothing to remove: fine
  later(store, 'local-alice')
  const again = await owner.save('Alice House Three', house)
  assert.equal(again.rev, 1)
  assert.equal(again.created_at, first.created_at)
  assert.equal(again.hidden, false, 'two reporters: still up')
  assert.equal((await owner.mine())?.hearts, 0, 'its hearts went with it')
  assert.equal(store.has('codemas:gb:baker:local-alice'), false, 'the new house holds what the removal kept')
  // the two reports came back with it: theirs are repeats now, and a third reporter hides it
  await two[0].report('local-alice', 'name')
  assert.equal((await fan.get('local-alice'))?.hidden, false)
  await localGingerbread(fakeKernel({ user: 'local-d', store }).k).report('local-alice', 'other')
  assert.equal(await fan.get('local-alice'), null)
  // hidden, removed and baked again: still hidden, still dated from the first bake
  await owner.remove()
  later(store, 'local-alice')
  const fourth = await owner.save('Alice House Four', house)
  assert.equal(fourth.hidden, true)
  assert.equal(fourth.created_at, first.created_at)
})

test('production local mode: samples read as samples, take no hearts or reports', async () => {
  const gb = localGingerbread(fakeKernel().k)
  const s = await gb.samples()
  assert.ok(s.length >= 7)
  assert.ok(s.every((r) => r.demo && r.username === '' && r.hearts === 0 && !r.mine))
  await rejects(gb.heart(s[0].owner, true), 'NOT_FOUND')
  await rejects(gb.report(s[0].owner, 'name'), 'NOT_FOUND')
  await rejects(gb.report(s[0].owner, 'spam' as GbReportReason), 'BAD_REPORT')
  assert.equal((await gb.get(s[0].owner))?.name, s[0].name)
  const page = await gb.gallery({ sort: 'new' })
  assert.equal(page.total, s.length, 'samples in the local gallery')
})

test('the demo: samples show bakers, grow hearts with ?asof, and take local hearts', async () => {
  const { k } = fakeKernel({ demo: true })
  const gb = localGingerbread(k)
  setNow(new Date(day1 + 30 * 3_600_000))
  const s = await gb.samples()
  assert.equal(s.length, 8, 'samples 8 and on arrive on their schedule')
  assert.equal(s[0].username, 'frostbyte')
  const h0 = s[0].hearts
  setNow(new Date(day1 + 5 * 86_400_000))
  const s2 = await gb.samples()
  assert.equal(s2.length, 12)
  assert.ok(s2[0].hearts > h0)
  const n = await gb.heart(s2[0].owner, true)
  assert.equal(n, s2[0].hearts + 1)
  assert.equal((await gb.get(s2[0].owner))?.hearted, true)
  assert.ok((await gb.gallery({ sort: 'hearted' })).rows.some((r) => r.owner === s2[0].owner))
})

test('the demo: a sample not baked yet, or none such, takes no heart and spends nothing; a take-back answers 0', async () => {
  const { k, store } = fakeKernel({ demo: true })
  const gb = localGingerbread(k)
  setNow(new Date(day1 + 30 * 3_600_000))
  const baked = new Set((await gb.samples()).map((r) => r.owner))
  const unbaked = Array.from({ length: 12 }, (_, i) => `sample:${i + 1}`).find((o) => !baked.has(o))!
  assert.ok(unbaked)
  for (const owner of [unbaked, 'sample:99']) {
    await rejects(gb.heart(owner, true), 'NOT_FOUND')
    assert.equal(await gb.heart(owner, false), 0, owner)
  }
  const written = [...store.keys()].filter((key) => /^codemas:gb:(log|hearts):/.test(key))
  assert.deepEqual(written, [], 'no rate token spent and no heart written')
})

test('the gallery: newest, most loved, your hearts, search and pages', async () => {
  const store: Store = new Map()
  const names = ['Mint Manor', 'Plum Hall', 'Toffee Nook', 'Honey Den', 'Cocoa Keep']
  for (const [i, n] of names.entries()) {
    setNow(new Date(Date.UTC(2026, 11, 15, 10 + i)))
    await localGingerbread(fakeKernel({ user: `local-u${i}`, store }).k).save(n, house)
  }
  const me = localGingerbread(fakeKernel({ user: 'local-me', store }).k)
  await me.heart('local-u1', true)
  await me.heart('local-u3', true)
  await localGingerbread(fakeKernel({ user: 'local-x', store }).k).heart('local-u3', true)
  const real = (p: { rows: { demo?: boolean; name: string }[] }) => p.rows.filter((r) => !r.demo).map((r) => r.name)
  assert.deepEqual(real(await me.gallery({ sort: 'new' })), ['Cocoa Keep', 'Honey Den', 'Toffee Nook', 'Plum Hall', 'Mint Manor'])
  assert.deepEqual(real(await me.gallery({ sort: 'loved' })).slice(0, 2), ['Honey Den', 'Plum Hall'])
  assert.deepEqual(real(await me.gallery({ sort: 'hearted' })), ['Honey Den', 'Plum Hall'])
  assert.deepEqual(real(await me.gallery({ sort: 'new', query: 'HALL' })), ['Plum Hall'])
  assert.deepEqual(real(await me.gallery({ sort: 'new', query: 'u2' })), ['Toffee Nook'], 'by baker')
  const page = await me.gallery({ sort: 'new', limit: 2, offset: 2 })
  assert.equal(page.rows.length, 2)
  assert.ok(page.total >= 5)
})

test('garbage in storage reads as nothing, and a bad record is dropped alone', async () => {
  const { k, store } = fakeKernel()
  store.set('codemas:gb:pool', '{not json')
  const gb = localGingerbread(k)
  assert.equal(await gb.mine(), null)
  assert.deepEqual(await gb.lane(), [])
  store.set('codemas:gb:pool', JSON.stringify({ a: 5, b: { name: 'x' }, 'local-me': { name: 'Mine', body: house, created_at: '2026-12-15T00:00:00Z', hearts: ['local-z', 3] } }))
  assert.equal((await gb.mine())?.name, 'Mine')
  assert.equal(Object.keys(cleanPool(JSON.parse(store.get('codemas:gb:pool')!))).length, 1)
  store.set('codemas:gb:log:local-me', '"nope"')
  await gb.save('Mine Again', house)
})

test('ids like __proto__ and constructor are only ever keys', async () => {
  const store: Store = new Map()
  const odd = localGingerbread(fakeKernel({ user: '__proto__', store }).k)
  assert.equal(await odd.mine(), null)
  await odd.save('Odd Nook', house)
  assert.equal((await odd.mine())?.name, 'Odd Nook')
  const x = localGingerbread(fakeKernel({ user: 'local-x', store }).k)
  assert.equal((await x.get('__proto__'))?.name, 'Odd Nook')
  assert.equal(await x.get('constructor'), null)
  assert.equal(await x.get('toString'), null)
  await rejects(x.heart('constructor', true), 'NOT_FOUND')
  assert.equal(await x.heart('__proto__', true), 1)
  assert.deepEqual(Object.keys(cleanPool(JSON.parse(store.get('codemas:gb:pool')!))), ['__proto__'])
})

test('the Supabase gallery: a page past the end still reads the total from the first page', async () => {
  const { k: local } = fakeKernel()
  const asked: unknown[] = []
  const row = { user_id: 'u1', username: 'alice', name: 'Mint Nook', hearts: 0, rev: 1, created_at: '2026-12-15T00:00:00Z', total: 30 }
  const k = {
    ...local,
    mode: 'supabase' as const,
    rpc: async <T,>(fn: string, args?: Record<string, unknown>): Promise<T> => {
      asked.push([fn, args?.p_offset, args?.p_limit])
      return (fn === 'gingerbread_gallery' && args?.p_offset === 0 ? [{ ...row, body: JSON.parse(JSON.stringify(house)) }] : []) as T
    },
  }
  const gb = supabaseGingerbread(k)
  const past = await gb.gallery({ sort: 'new', offset: 48, limit: 24 })
  assert.deepEqual(past.rows, [])
  assert.equal(past.total, 30)
  assert.deepEqual(asked, [['gingerbread_gallery', 48, 24], ['gingerbread_gallery', 0, 1]])
  const head = await gb.gallery({ sort: 'new' })
  assert.equal(head.total, 30)
  assert.equal(head.rows[0].name, 'Mint Nook')
  assert.equal(asked.length, 3, 'the first page carries its own total')
})

test('the Supabase backend calls each of 0007’s functions by its name and argument names, the same in both editions', async () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0007_gingerbread.sql', import.meta.url), 'utf8')
  /** Each function's argument names in a schema, and the ones without a default. */
  const sigs = (schema: string) => {
    const out = new Map<string, { all: string[]; needed: string[] }>()
    for (const m of sql.matchAll(new RegExp(`create function ${schema}\\.(\\w+)\\(([^)]*)\\)`, 'g'))) {
      const args = m[2].split(',').map((a) => a.trim()).filter(Boolean)
      const name = (a: string) => a.split(/\s+/)[0]
      out.set(m[1], { all: args.map(name), needed: args.filter((a) => !/\bdefault\b/.test(a)).map(name) })
    }
    return out
  }
  const beta = sigs('public')
  const live = sigs('live')
  assert.ok(beta.size >= 7)
  assert.deepEqual([...live.entries()].sort(), [...beta.entries()].sort(), 'live has the same functions and arguments')
  const { k: local } = fakeKernel()
  const calls: [string, string[]][] = []
  const k = {
    ...local,
    mode: 'supabase' as const,
    userId: () => 'u1',
    rpc: async <T,>(fn: string, args?: Record<string, unknown>): Promise<T> => {
      calls.push([fn, Object.keys(args ?? {})])
      return (fn === 'save_gingerbread' ? { rev: 1, created_at: '2026-12-15T00:00:00Z', hidden: false } : fn === 'heart_gingerbread' ? 1 : []) as T
    },
  }
  const gb = supabaseGingerbread(k)
  await gb.mine()
  await gb.get('u2')
  await gb.lane()
  await gb.gallery({ sort: 'loved', query: 'mint', offset: 0, limit: 24 })
  await gb.save('Mint Hut', house)
  await gb.remove()
  await gb.heart('u2', true)
  await gb.report('u2', 'name')
  const called = [...new Set(calls.map(([fn]) => fn))].sort()
  assert.deepEqual(called, ['delete_gingerbread', 'gingerbread_gallery', 'gingerbread_house', 'gingerbread_lane', 'heart_gingerbread', 'report_gingerbread', 'save_gingerbread'])
  for (const [fn, keys] of calls) {
    const sig = beta.get(fn)
    assert.ok(sig, `${fn} is one of 0007's functions`)
    assert.deepEqual(keys.filter((a) => !sig.all.includes(a)), [], `${fn} takes no argument by another name`)
    assert.deepEqual(sig.needed.filter((a) => !keys.includes(a)), [], `${fn} gets every argument it needs`)
  }
})
