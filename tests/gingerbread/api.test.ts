/**
 * The local backend (gingerbread.md §6.4, §12): bakes and the 10 s gap, the name and body checks, hearts and their
 * recount, no hearts or reports on your own house, three reporters hiding a house its owner still sees, samples that
 * follow the clock (bakers and hearts only in the demo), the gallery's order and pages, and garbage in storage.
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { fakeKernel, type Store } from './kernel.ts'
import { localGingerbread, cleanPool } from '../../src/features/gingerbread/api.ts'
import { starter, type HouseBody } from '../../src/features/gingerbread/format.ts'
import { setNow } from '../../src/lib/clock.ts'
import { releaseAt } from '../../src/lib/config.ts'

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
  const mine = await owner.mine()
  assert.equal(mine?.hidden, true)
  assert.ok((await owner.gallery({ sort: 'new' })).rows.some((r) => r.owner === 'local-alice' && r.hidden))
  // re-baking doesn't unhide it
  later(store, 'local-alice')
  assert.equal((await owner.save('Alice House Two', house)).hidden, true)
})

test('production local mode: samples read as samples, take no hearts or reports', async () => {
  const gb = localGingerbread(fakeKernel().k)
  const s = await gb.samples()
  assert.ok(s.length >= 7)
  assert.ok(s.every((r) => r.demo && r.username === '' && r.hearts === 0 && !r.mine))
  await rejects(gb.heart(s[0].owner, true), 'NOT_FOUND')
  await rejects(gb.report(s[0].owner, 'name'), 'NOT_FOUND')
  assert.equal((await gb.get(s[0].owner))?.name, s[0].name)
  const page = await gb.gallery({ sort: 'new' })
  assert.equal(page.total, s.length, 'samples in the local gallery')
})

test('the demo: samples show bakers, grow hearts with ?asof, and take local hearts', async () => {
  const day1 = releaseAt(1).getTime()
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
