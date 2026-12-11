/**
 * The page's pile in Supabase mode: lakeApi() is the shared pile (supabaseLake), and the pile store tells my gifts by
 * name ('name:<username>', the only key the shared pile has, since it never hands out account ids): isMine, the mine
 * count, and the recount when my username arrives after my id (the profile loads after sign-in), changes, or goes.
 * lakeApi() hands supabaseLake the store's look, so a saved coat asks lake_follow_me FOLLOW_DELAY_MS later, and a
 * switch to another player (whose profile loads after their id) asks only for the new player's first read.
 * When the pile disagrees with this tab about my name (I was renamed in another tab), the tab reads my profile again.
 * A file of its own: lakeApi() is made once per page, here once per test process, so the kernel is put in Supabase
 * mode before anything asks for it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kernel } from '../../src/activity/index.ts'
import { lakeApi } from '../../src/features/lake/api.ts'
import { FOLLOW_DELAY_MS } from '../../src/features/lake/supabaseLake.ts'
import { applyChange, isMine, startPile, stopPile, usePile } from '../../src/features/lake/pileStore.ts'
import { rowToGift } from '../../src/features/lake/supabaseLake.ts'
import { backend } from '../../src/lib/backend.ts'
import { useGame } from '../../src/lib/store.ts'
import type { AuthUser, Profile } from '../../src/lib/types.ts'

const row = (slot: number, username: string) => ({
  slot,
  username,
  coat: '#aa3344',
  wrap: 5,
  golden: false,
  hole: 'poi-1',
  caught_at: '2026-12-10T08:45:12+00:00',
})
const rows = [row(0, 'Xena'), row(1, 'bob'), row(2, 'XENA'), row(3, 'xena_2')]

/** The RPCs the page made (the kernel's own rpc needs a Supabase client). */
const rpcs: string[] = []
const follows = () => rpcs.filter((f) => f === 'lake_follow_me').length

// a Supabase-mode kernel over a scripted table, RPC and channel (supabaseLake reads kernel.db, calls kernel.rpc and
// joins on kernel.sb)
Object.assign(kernel, {
  mode: 'supabase',
  rpc: async (fn: string) => {
    rpcs.push(fn)
    return null
  },
  db: { from: () => ({ select: () => ({ limit: async () => ({ data: rows.map((r) => ({ ...r })), error: null }) }) }) },
  sb: {
    channel: () => {
      const c = { on: () => c, subscribe: () => c }
      return c
    },
    removeChannel: async () => 'ok',
  },
})

const profile = (username: string, id = 'uuid-x'): Profile => ({ id, full_name: 'X', username, avatar: {} })
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r))
}

test('lakeApi() is the shared pile in Supabase mode, made once', () => {
  const api = lakeApi()
  assert.equal(api.shared, true)
  assert.equal(lakeApi(), api)
})

test('my gifts go by my name: isMine, the count, and the recount as my username comes, changes and goes', async () => {
  // signed in, with the profile (and so the username) still loading
  useGame.setState({ user: { id: 'uuid-x' }, profile: null })
  startPile()
  await settle()
  let s = usePile.getState()
  assert.deepEqual([s.loaded, s.count, s.mine], [true, 4, 0])
  assert.equal(isMine(s.pile[0]), false)

  // the profile comes: 'Xena' and 'XENA' are mine (names are keyed lowercased), 'xena_2' isn't
  useGame.setState({ profile: profile('xena') })
  s = usePile.getState()
  assert.equal(s.mine, 2)
  assert.deepEqual(s.pile.slice(0, 4).map((g) => isMine(g)), [true, false, true, false])

  // another name, then signed out
  useGame.setState({ profile: profile('Bob') })
  assert.equal(usePile.getState().mine, 1)
  useGame.setState({ user: null, profile: null })
  assert.equal(usePile.getState().mine, 0)
  assert.equal(isMine(usePile.getState().pile[1]), false)
  stopPile()
})

test("the store's player: the first read asks lake_follow_me, and a saved coat asks again FOLLOW_DELAY_MS later", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  useGame.setState({ user: { id: 'uuid-y' }, profile: profile('yan', 'uuid-y') })
  const before = follows()
  startPile()
  await settle()
  assert.equal(follows(), before + 1, 'the first read for this player')
  useGame.setState({ profile: { ...profile('yan', 'uuid-y'), avatar: { coat: '#123456' } as Profile['avatar'] } })
  t.mock.timers.tick(FOLLOW_DELAY_MS - 1)
  assert.equal(follows(), before + 1)
  t.mock.timers.tick(1)
  assert.equal(follows(), before + 2)
  stopPile()
  useGame.setState({ user: null, profile: null })
})

test('a tab whose player was renamed elsewhere reads the profile again when the pile disagrees with it', async (t) => {
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  assert.equal(usePile.getState().mine, 2, "'Xena' and 'XENA'")
  // the server has me as 'xena_new' now: I renamed in another tab
  let server = profile('xena_new')
  // a fresh object each read, as the backend gives
  const reads = t.mock.method(backend, 'getProfile', async () => ({ ...server }))

  // nothing disagrees: bob's catch, and a repaint of bob's gift, read nothing
  applyChange({ slot: 10, gift: rowToGift(row(10, 'bob')), replaced: null, source: 'remote' })
  applyChange({ slot: 1, gift: { ...rowToGift(row(1, 'bob'))!, coat: '#00ff00' }, replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 0)

  // the server's follow repaints my gift in slot 0 with my new name: read again. Slot 2's repaint, heard while that read
  // is out, reads once more after it
  applyChange({ slot: 0, gift: rowToGift(row(0, 'xena_new')), replaced: null, source: 'remote' })
  applyChange({ slot: 2, gift: rowToGift(row(2, 'xena_new')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 2, 'the repaint heard while the first read was out reads once more, after it')
  assert.equal(useGame.getState().profile?.username, 'xena_new')
  assert.equal(isMine(usePile.getState().pile[0]), true)
  assert.equal(usePile.getState().mine, 2)

  // renamed again elsewhere, and someone else takes 'xena_new' and catches: their gift under my name reads again
  server = profile('xena_3')
  applyChange({ slot: 11, gift: rowToGift(row(11, 'xena_new')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 3)
  assert.equal(useGame.getState().profile?.username, 'xena_3')
  assert.equal(isMine(usePile.getState().pile[11]), false, 'theirs, not mine')

  // renamed once more, and my own catch here comes back under that name: read again
  server = profile('xena_4')
  applyChange({ slot: 12, gift: rowToGift(row(12, 'xena_4')), replaced: null, source: 'me' })
  await settle()
  assert.equal(reads.mock.calls.length, 4)
  assert.equal(isMine(usePile.getState().pile[12]), true)
  // a read that finds what this tab has already sets nothing
  const before = useGame.getState().profile
  applyChange({ slot: 13, gift: rowToGift(row(13, 'xena_4')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 5, 'my own catch from another device reads once')
  assert.equal(useGame.getState().profile, before)
  stopPile()
  useGame.setState({ user: null, profile: null })
})

test('a profile read that comes back after another player signed in here, or for another account, changes nothing', async (t) => {
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  // a catch under my name from elsewhere asks for my profile; another player signs in here before it comes back
  let answer!: (p: Profile | null) => void
  const reads = t.mock.method(backend, 'getProfile', () => new Promise<Profile | null>((r) => (answer = r)))
  applyChange({ slot: 20, gift: rowToGift(row(20, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1)
  useGame.setState({ user: { id: 'uuid-z' }, profile: { ...profile('zed'), id: 'uuid-z' } })
  answer(profile('xena_5'))
  await settle()
  assert.equal(useGame.getState().profile?.username, 'zed', "the first player's profile isn't put on the second")

  // the read answers for another account (another tab signed in as someone else): this tab's player is left alone
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  reads.mock.mockImplementation(async () => ({ ...profile('other'), id: 'uuid-other' }))
  applyChange({ slot: 21, gift: rowToGift(row(21, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 2)
  assert.equal(useGame.getState().profile?.username, 'xena')
  stopPile()
  useGame.setState({ user: null, profile: null })
})

test("a profile read still out when this tab saves a new name doesn't put the old name back", async (t) => {
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  // my catch from my other device asks for my profile, and the read's SELECT runs before this tab's save commits
  let answer!: (p: Profile | null) => void
  const reads = t.mock.method(backend, 'getProfile', () => new Promise<Profile | null>((r) => (answer = r)))
  applyChange({ slot: 30, gift: rowToGift(row(30, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1)
  // the save's answer lands first (ProfileForm: saveProfile, then setProfile), then the old read answers
  useGame.getState().setProfile(profile('xena2'))
  answer(profile('xena'))
  await settle()
  assert.equal(useGame.getState().profile?.username, 'xena2', "the tab's own save stays")
  // reads after it still follow the server: the save's follow repaints that gift under xena2 (a read that finds what
  // the tab has), then a rename elsewhere repaints it under xena3
  let server = profile('xena2')
  reads.mock.mockImplementation(async () => ({ ...server }))
  applyChange({ slot: 30, gift: rowToGift(row(30, 'xena2')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 2)
  assert.equal(useGame.getState().profile?.username, 'xena2')
  server = profile('xena3')
  applyChange({ slot: 30, gift: rowToGift(row(30, 'xena3')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 3)
  assert.equal(useGame.getState().profile?.username, 'xena3')
  stopPile()
  useGame.setState({ user: null, profile: null })
})

test('a rename heard while a profile read is out, which then answers the old name, is read again after it', async (t) => {
  t.after(() => {
    stopPile()
    useGame.setState({ user: null, profile: null })
  })
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  let server = profile('xena')
  const answers: (() => void)[] = []
  const reads = t.mock.method(backend, 'getProfile', () => {
    const p = { ...server } // the read's SELECT runs as it starts
    return new Promise<Profile | null>((r) => answers.push(() => r(p)))
  })
  // my catch from another device asks for my profile, which the server still has as 'xena'
  applyChange({ slot: 30, gift: rowToGift(row(30, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1)
  // before that read answers, I'm renamed elsewhere, and the follow repaints my gifts
  server = profile('xena_9')
  applyChange({ slot: 0, gift: rowToGift(row(0, 'xena_9')), replaced: null, source: 'remote' })
  applyChange({ slot: 30, gift: rowToGift(row(30, 'xena_9')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1, 'one read at a time')
  answers.shift()!()
  await settle()
  assert.equal(reads.mock.calls.length, 2, 'the read that answered the old name is followed by another')
  answers.shift()!()
  await settle()
  assert.equal(useGame.getState().profile?.username, 'xena_9')
  assert.equal(isMine(usePile.getState().pile[0]), true)
  assert.equal(isMine(usePile.getState().pile[30]), true)
})

test('a profile read that fails lets the next disagreement read again, and its error goes nowhere', async (t) => {
  t.after(() => {
    stopPile()
    useGame.setState({ user: null, profile: null })
  })
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  const unhandled: unknown[] = []
  const onUnhandled = (e: unknown) => unhandled.push(e)
  process.on('unhandledRejection', onUnhandled)
  t.after(() => process.off('unhandledRejection', onUnhandled))
  const reads = t.mock.method(backend, 'getProfile', async (): Promise<Profile | null> => {
    throw new Error('NETWORK')
  })
  applyChange({ slot: 31, gift: rowToGift(row(31, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1)
  reads.mock.mockImplementation(async () => profile('xena_10'))
  applyChange({ slot: 0, gift: rowToGift(row(0, 'xena_10')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 2, 'the failed read let go of the one-at-a-time guard')
  assert.equal(useGame.getState().profile?.username, 'xena_10')
  assert.deepEqual(unhandled, [])
})

test("another player's gift repainted under the name this tab still has for me reads my profile: it isn't mine", async (t) => {
  t.after(() => {
    stopPile()
    useGame.setState({ user: null, profile: null })
  })
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  assert.equal(usePile.getState().mine, 2, "'Xena' and 'XENA'")
  // I renamed to 'xena_new' elsewhere; bob then took 'xena', and the server's follow repaints his gift in slot 1
  const reads = t.mock.method(backend, 'getProfile', async () => profile('xena_new'))
  applyChange({ slot: 1, gift: rowToGift(row(1, 'xena')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 1)
  assert.equal(useGame.getState().profile?.username, 'xena_new')
  assert.equal(isMine(usePile.getState().pile[1]), false, "bob's, under the name I left")
  assert.equal(usePile.getState().mine, 0, 'none under my new name until the follow repaints mine')
  // my own catch from another device, under my name, finds only my coat changed there: the read stores it
  reads.mock.mockImplementation(async () => ({ ...profile('xena_new'), avatar: { coat: '#123456' } as Profile['avatar'] }))
  applyChange({ slot: 14, gift: rowToGift(row(14, 'xena_new')), replaced: null, source: 'remote' })
  await settle()
  assert.equal(reads.mock.calls.length, 2)
  assert.equal(useGame.getState().profile?.avatar.coat, '#123456', 'a new coat alone is stored')
  assert.equal(usePile.getState().mine, 1)
})

test('my gifts are recounted only when my id or username changes, not at each change to the store', async (t) => {
  t.after(() => {
    stopPile()
    useGame.setState({ user: null, profile: null, mode: 'play' })
  })
  useGame.setState({ user: { id: 'uuid-x' }, profile: profile('xena') })
  startPile()
  await settle()
  const sets = t.mock.method(usePile, 'setState')
  // the mode, the same profile again, a new coat: nothing to recount
  useGame.setState({ mode: 'map' })
  useGame.setState({ mode: 'play' })
  useGame.setState({ profile: profile('xena') })
  useGame.setState({ profile: { ...profile('xena'), avatar: { coat: '#123456' } as Profile['avatar'] } })
  assert.equal(sets.mock.calls.length, 0, 'no recount')
  // a new name: one recount
  useGame.setState({ profile: profile('xena_2') })
  assert.equal(sets.mock.calls.length, 1)
  assert.equal(usePile.getState().mine, 1, "'xena_2'")
  // another account with its profile, in one change: one recount
  useGame.setState({ user: { id: 'uuid-y' }, profile: profile('bob', 'uuid-y') })
  assert.equal(sets.mock.calls.length, 2)
  assert.equal(usePile.getState().mine, 1, "'bob'")
  // signed out: one
  useGame.setState({ user: null, profile: null })
  assert.equal(sets.mock.calls.length, 3)
  assert.equal(usePile.getState().mine, 0)
})

test("a switch to another player asks once, for their first read: the last player's name under the new id isn't a change", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ready = useGame.getState()
  // the store's own refresh after a sign-in reads questions and progress: not this test's business
  useGame.setState({ user: { id: 'uuid-a' }, profile: profile('anna', 'uuid-a'), phase: 'ready', refresh: async () => {} })
  startPile()
  await settle()
  const before = follows()
  // B signs in from a ready A: setUser stores B, then B's profile once it loads
  t.mock.method(backend, 'getProfile', async () => ({ ...profile('bea', 'uuid-b'), avatar: { coat: '#00aa00' } as Profile['avatar'] }))
  await useGame.getState().setUser({ id: 'uuid-b' } as AuthUser)
  await settle()
  assert.equal(useGame.getState().profile?.username, 'bea')
  t.mock.timers.tick(30_000)
  await settle()
  assert.equal(follows(), before + 1, "only B's first read")
  stopPile()
  useGame.setState({ user: null, profile: null, refresh: ready.refresh })
})
