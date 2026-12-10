/**
 * The pile's 120 slots against the real tree (fishing.md §4): between the trunk and the presents, clear of the ramp's
 * first strut, no two on one layer overlapping; how upper gifts rest; and the slots kept clear of an unsolved hide.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { avoidSlots, restHeights, resting, R_IN, R_OUT } from '../../src/features/lake/slots.ts'
import { AVOID_MAX } from '../../src/features/lake/lakePile.ts'
import { slotCheck } from './harness.ts'

const check = slotCheck()
const slots = check.slots

test('120 slots between the trunk and the presents, clear of the strut, not overlapping', () => {
  assert.deepEqual(check.errors, [])
  assert.equal(check.count, 120)
  assert.ok(check.rMin >= R_IN && check.rMax <= R_OUT)
})

test('an upper gift rests on its supports, and drops to the skirt when one is missing', () => {
  const upper = slots.find((s) => s.layer === 1)
  assert.ok(upper)
  const out = new Float32Array(slots.length)
  restHeights(slots, () => true, out)
  const top = Math.max(...upper.supports.map((k) => out[k] + slots[k].h))
  assert.equal(out[upper.i], Math.fround(top))
  assert.ok(resting(upper, () => true))
  const gone = upper.supports[0]
  restHeights(slots, (i) => i !== gone, out)
  assert.equal(out[upper.i], Math.fround(upper.y0))
  assert.equal(resting(upper, (i) => i !== gone), false)
})

test('slots near an unsolved hide by the trunk stay clear, with whatever rests on them, nearest first', () => {
  const base = slots.find((s) => s.layer === 0 && slots.some((u) => u.supports.includes(s.i)))
  assert.ok(base)
  const hide = { x: base.x, z: base.z }
  const avoid = avoidSlots(slots, [hide])
  assert.ok(avoid.length > 0 && avoid.length <= AVOID_MAX)
  assert.equal(avoid[0], base.i, 'the slot under the hide first')
  const within = slots.filter((s) => Math.hypot(s.x - hide.x, s.z - hide.z) < 2).map((s) => s.i)
  const kept = new Set(avoid)
  // everything within 2 m is avoided when it fits in the server's 16
  if (within.length <= AVOID_MAX) for (const i of within) assert.ok(kept.has(i), `slot ${i} near the hide`)
  const riders = slots.filter((u) => u.supports.includes(base.i)).map((u) => u.i)
  for (const i of riders) assert.ok(kept.has(i) || avoid.length === AVOID_MAX, `slot ${i} rests on the avoided slot`)
  // a hide at r 5 (between the presents) is the brief's case
  const a = 1.1
  assert.ok(avoidSlots(slots, [{ x: Math.sin(a) * 5, z: -Math.cos(a) * 5 }]).length > 0)
  // hides out past r 8 don't touch the pile
  assert.deepEqual(avoidSlots(slots, [{ x: 0, z: -9 }]), [])
  assert.deepEqual(avoidSlots(slots, []), [])
})
