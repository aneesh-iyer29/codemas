/**
 * The lighthouse beam that the lookout and the long beam follow (skyview.md §3.3, build-skyview.md "Tests"): the angle
 * turns smoothly at 0.45 rad/s with no jumps (at the clock's start and at a December 2026 wall clock), it is a pure
 * function of the time (so every player sees the same beam), and the long beam's world heading is the lighthouse's yaw
 * plus that angle, with headings counted the way the cones turn about +Y.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { beamYaw, headingOf } from '../../src/features/skyview/beam.ts'
import { LIGHTHOUSE, yawToWorld } from '../../src/features/skyview/stations.ts'
import { beamAngle } from '../../src/world/places/Lighthouse.tsx'

const TAU = Math.PI * 2
const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI

test('the beam turns smoothly at 0.45 rad/s, the same for everyone at the same moment', () => {
  for (const t0 of [0, Date.UTC(2026, 11, 14, 17)]) {
    let prev = beamAngle(t0)
    for (let k = 1; k <= 3000; k++) {
      const t = t0 + k * 16
      const a = beamAngle(t)
      assert.ok(a >= 0 && a < TAU, `${a} at ${t}`)
      const step = wrap(a - prev)
      assert.ok(Math.abs(step - 0.45 * 0.016) < 1e-6, `a jump of ${step} at ${t}`)
      prev = a
    }
    assert.equal(beamAngle(t0 + 1234), beamAngle(t0 + 1234))
  }
})

test("the long beam's heading is the lighthouse's yaw plus the beam's angle", () => {
  const before = Date.now()
  const y = beamYaw()
  const after = Date.now()
  const lo = yawToWorld(LIGHTHOUSE, beamAngle(before))
  const span = wrap(yawToWorld(LIGHTHOUSE, beamAngle(after)) - lo)
  const off = wrap(y - lo)
  assert.ok(off >= -1e-9 && off <= span + 1e-9, `${y} not between the readings either side`)
})

test('a heading is the angle a cone along +X turns about +Y to point that way', () => {
  const axis = new THREE.Vector3(0, 1, 0)
  for (const psi of [0, 0.3, 1.5, 3, -2, -3.1]) {
    const v = new THREE.Vector3(1, 0, 0).applyAxisAngle(axis, psi)
    assert.ok(Math.abs(wrap(headingOf(v.x, v.z) - psi)) < 1e-12, `${psi}`)
  }
})
