/** The first-catch cutaway's shot: a clear view of every slot's gift, from outside the pile. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { pileSlots } from '../../src/features/lake/avoid'
import { CUT_BACK, CUT_UP, cutBlockers, cutClear, cutShot } from '../../src/features/lake/cutaway'
import { presentPosition, recoveredPosition } from '../../src/world/Presents'

test('the cutaway finds a clear shot of every slot, outside the pile and out of every present', () => {
  const blockers = cutBlockers()
  // eleven presents and the eleven gifts carried home beside them (no hides without questions)
  assert.ok(blockers.length >= 66)
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  let swung = 0
  for (const sl of pileSlots()) {
    const cy = sl.y0 + sl.h / 2
    assert.ok(cutShot(sl, cy, blockers, eye, target), `slot ${sl.i} has no clear shot`)
    assert.ok(cutClear(blockers, eye.x, eye.z, target.x, target.z))
    assert.equal(target.x, sl.x)
    assert.equal(target.z, sl.z)
    assert.ok(Math.abs(Math.hypot(eye.x - sl.x, eye.z - sl.z) - CUT_BACK) < 1e-9)
    assert.ok(Math.abs(eye.y - cy - CUT_UP) < 1e-9)
    // outside the pile (its outer slots are 5.5 m out)
    assert.ok(Math.hypot(eye.x, eye.z) > 6.2, `slot ${sl.i}'s eye is in the pile`)
    for (let day = 1; day <= 11; day++) {
      const p = presentPosition(day)
      assert.ok(Math.hypot(eye.x - p.pos.x, eye.z - p.pos.z) > p.size * 0.72, `slot ${sl.i}'s eye is in present ${day}`)
      const home = recoveredPosition(day)
      assert.ok(Math.hypot(eye.x - home.x, eye.z - home.z) > 0.55, `slot ${sl.i}'s eye is in gift ${day}`)
    }
    const off = Math.atan2(eye.z - sl.z, eye.x - sl.x) - Math.atan2(sl.z, sl.x)
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1e-6) swung++
  }
  // most shots keep the gift's own bearing, and some have to swing
  assert.ok(swung > 0 && swung < pileSlots().length / 2, `${swung} shots swung`)
})

test('a blocker on the bearing swings the shot, and a blocker everywhere falls back to the bearing', () => {
  const sl = { x: 4, z: 0 }
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  // a present right where the bearing's eye would stand
  assert.ok(cutShot(sl, 0, [4 + CUT_BACK, 0, 1], eye, target))
  assert.ok(Math.abs(eye.z) > 0.5)
  // a ring of them all round the gift: nothing is clear, so the bearing
  const ring: number[] = []
  for (let k = 0; k < 24; k++) ring.push(4 + Math.cos((k / 24) * Math.PI * 2) * CUT_BACK, Math.sin((k / 24) * Math.PI * 2) * CUT_BACK, 0.6)
  assert.equal(cutShot(sl, 0, ring, eye, target), false)
  assert.ok(Math.abs(eye.x - (4 + CUT_BACK)) < 1e-9 && Math.abs(eye.z) < 1e-9)
})
