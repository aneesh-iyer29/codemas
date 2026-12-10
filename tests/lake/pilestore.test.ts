/**
 * The pile store folds changes in: a new catch lands (an arrival, which the renderer bounces in), its echo changes
 * nothing, and the same catch under a new name or ribbon (0008's profile-follow trigger) repaints where it lies,
 * with no second landing.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyChange, usePile } from '../../src/features/lake/pileStore.ts'
import { emptyPile } from '../../src/features/lake/lakePile.ts'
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
