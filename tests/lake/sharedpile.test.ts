/**
 * The page's pile in Supabase mode: lakeApi() is the shared pile (supabaseLake), and the pile store tells my gifts by
 * name ('name:<username>', the only key the shared pile has, since it never hands out account ids): isMine, the mine
 * count, and the recount when my username arrives after my id (the profile loads after sign-in), changes, or goes.
 * lakeApi() hands supabaseLake the store's look, so a saved coat asks lake_follow_me FOLLOW_DELAY_MS later.
 * A file of its own: lakeApi() is made once per page, here once per test process, so the kernel is put in Supabase
 * mode before anything asks for it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kernel } from '../../src/activity/index.ts'
import { lakeApi } from '../../src/features/lake/api.ts'
import { FOLLOW_DELAY_MS } from '../../src/features/lake/supabaseLake.ts'
import { isMine, startPile, stopPile, usePile } from '../../src/features/lake/pileStore.ts'
import { useGame } from '../../src/lib/store.ts'
import type { Profile } from '../../src/lib/types.ts'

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

const profile = (username: string): Profile => ({ id: 'uuid-x', full_name: 'X', username, avatar: {} })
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
  useGame.setState({ user: { id: 'uuid-y' }, profile: profile('yan') })
  const before = follows()
  startPile()
  await settle()
  assert.equal(follows(), before + 1, 'the first read for this player')
  useGame.setState({ profile: { ...profile('yan'), avatar: { coat: '#123456' } as Profile['avatar'] } })
  t.mock.timers.tick(FOLLOW_DELAY_MS - 1)
  assert.equal(follows(), before + 1)
  t.mock.timers.tick(1)
  assert.equal(follows(), before + 2)
  stopPile()
  useGame.setState({ user: null, profile: null })
})
