/**
 * The pile store folds changes in: a new catch lands (an arrival, which the renderer bounces in), its echo changes
 * nothing, and the same catch under a new name or ribbon (0008's profile-follow trigger) repaints where it lies,
 * with no second landing. Off the shared pile, gifts go by account id: a catch of mine from elsewhere reads no
 * profile, and a switch to another player recounts my gifts even when the name stays.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyChange, startPile, stopPile, usePile } from '../../src/features/lake/pileStore.ts'
import { emptyPile } from '../../src/features/lake/lakePile.ts'
import { backend } from '../../src/lib/backend.ts'
import { useGame } from '../../src/lib/store.ts'
import type { LakeGift } from '../../src/features/lake/types.ts'

const gift = (o: Partial<LakeGift> = {}): LakeGift => ({
  slot: 4,
  userId: 'name:a',
  username: 'a',
  coat: '#112233',
  wrap: 5,
  golden: false,
  hole: 'poi-1',
  caughtAt: 1000,
  ...o,
})

test('a catch lands once, its echo is nothing, and a profile edit repaints it in place', () => {
  usePile.setState({ pile: emptyPile(), loaded: true, count: 0, mine: 0, version: 0, arrivals: [] })
  applyChange({ slot: 4, gift: gift(), replaced: null, source: 'remote' })
  let s = usePile.getState()
  assert.deepEqual([s.version, s.arrivals.length, s.count], [1, 1, 1])

  applyChange({ slot: 4, gift: gift(), replaced: gift(), source: 'me' })
  assert.equal(usePile.getState().version, 1)

  applyChange({ slot: 4, gift: gift({ userId: 'name:b', username: 'b', coat: '#445566' }), replaced: gift(), source: 'remote' })
  s = usePile.getState()
  assert.deepEqual([s.version, s.arrivals.length, s.count], [2, 1, 1])
  assert.deepEqual([s.pile[4]?.username, s.pile[4]?.coat, s.pile[4]?.userId], ['b', '#445566', 'name:b'])

  applyChange({ slot: 4, gift: gift({ caughtAt: 2000 }), replaced: s.pile[4], source: 'remote' })
  s = usePile.getState()
  assert.deepEqual([s.version, s.arrivals.length, s.pile[4]?.caughtAt], [3, 2, 2000])

  applyChange({ slot: 4, gift: null, replaced: s.pile[4], source: 'remote' })
  assert.deepEqual([usePile.getState().count, usePile.getState().pile[4]], [0, null])
})

test("off the shared pile, where gifts go by account id, my catch from another tab reads no profile", async (t) => {
  const reads = t.mock.method(backend, 'getProfile', async () => null)
  useGame.setState({ user: { id: 'local-me' } as never })
  usePile.setState({ pile: emptyPile(), loaded: true, count: 0, mine: 0, version: 0, arrivals: [] })
  // mine from elsewhere, and one of mine here under another id: an id can't go stale, so neither asks
  applyChange({ slot: 7, gift: gift({ slot: 7, userId: 'local-me' }), replaced: null, source: 'remote' })
  applyChange({ slot: 8, gift: gift({ slot: 8, userId: 'local-other' }), replaced: null, source: 'me' })
  await new Promise<void>((r) => setImmediate(r))
  assert.equal(usePile.getState().mine, 1)
  assert.equal(reads.mock.calls.length, 0)
  useGame.setState({ user: null })
})

test('on the local pile, a straight switch to a player of the same name recounts my gifts; once stopped, nothing does', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const prof = (id: string) => ({ id, full_name: 'X', username: 'same', avatar: {} }) as never
  useGame.setState({ user: { id: 'local-a' } as never, profile: prof('local-a') })
  startPile()
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r))
  const pile = emptyPile()
  pile[1] = gift({ slot: 1, userId: 'local-a' })
  pile[2] = gift({ slot: 2, userId: 'local-b' })
  pile[3] = gift({ slot: 3, userId: 'local-b' })
  usePile.setState({ pile, mine: 1 })
  // B signs in over A (from another tab), with A's profile, and so the same name, still showing
  useGame.setState({ user: { id: 'local-b' } as never })
  assert.equal(usePile.getState().mine, 2)
  stopPile()
  usePile.setState({ mine: 99 })
  useGame.setState({ user: null, profile: null })
  assert.equal(usePile.getState().mine, 99, 'a stopped pile keeps no watch on the player')
})
