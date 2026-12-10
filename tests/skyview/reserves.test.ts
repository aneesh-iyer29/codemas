/**
 * What skyview's stations need the two POIs to keep (skyview.md §4.2, §9.1, §10): the lamp-room gift spot at least
 * 4 m from the spyglass, the blanket reserve on the star plaza free of props and colliders, and the telescope station
 * at the foot of poi.ts's observing ladder, wherever that is.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPOTS, SPYGLASS_SPOT } from '../../src/world/places/Lighthouse.tsx'
import { LADDER, OBSERVATORY as buildObservatory, PLAZA } from '../../src/world/sectors/observatory/poi.ts'
import { OBSERVATORY, STATIONS } from '../../src/features/skyview/stations.ts'

test('the lamp-room gift spot stays at least 4 m from the spyglass', () => {
  const s = SPOTS.find((p) => p.id === 'lamp-room')
  assert.ok(s, 'the lamp-room spot exists')
  const d = Math.hypot(s.x - SPYGLASS_SPOT.x, s.y - SPYGLASS_SPOT.y, s.z - SPYGLASS_SPOT.z)
  assert.ok(d >= 4, `${d.toFixed(2)} m from the spyglass`)
})

test('the blanket reserve (plaza angles ±30–50°, R 6.8–9.6) holds no collider and nothing standing', () => {
  const b = buildObservatory()
  const [px, pz] = PLAZA
  const inReserve = (x: number, z: number) => {
    const r = Math.hypot(x - px, z - pz)
    const a = (Math.abs(Math.atan2(x - px, z - pz)) * 180) / Math.PI
    return r >= 6.8 && r <= 9.6 && a >= 30 && a <= 50
  }
  for (const c of b.colliders) {
    // a collider's footprint, sampled round its rim (a box by its half-diagonal: conservative)
    const r = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI * 2
      const [x, z] = k === 16 ? [c.x, c.z] : [c.x + Math.sin(a) * r, c.z + Math.cos(a) * r]
      assert.ok(!inReserve(x, z), `a ${c.kind} collider at (${c.x.toFixed(2)}, ${c.z.toFixed(2)}) reaches the reserve`)
    }
  }
  // the plaza's own tiles lie flat (top 0.08); anything over 0.15 m is a prop
  for (const [name, prop] of [['ext', b.ext], ['metal', b.metal], ['pave', b.pave]] as const) {
    const pos = prop.solid?.getAttribute('position')
    if (!pos) continue
    for (let i = 0; i < pos.count; i++)
      if (pos.getY(i) > 0.15) assert.ok(!inReserve(pos.getX(i), pos.getZ(i)), `${name} has a part at (${pos.getX(i).toFixed(2)}, ${pos.getY(i).toFixed(2)}, ${pos.getZ(i).toFixed(2)})`)
  }
})

test("the telescope station stands just in front of the ladder's foot", () => {
  // the ladder's rails meet the floor 0.6 m in front of its centre (poi.ts), turned by its yaw
  const foot = [LADDER.x + Math.sin(LADDER.yaw) * 0.6, LADDER.z + Math.cos(LADDER.yaw) * 0.6]
  const f = OBSERVATORY
  const root = STATIONS.scope.root
  const dx = root.x - f.cx, dz = root.z - f.cz
  const local = [dx * f.cos - dz * f.sin, dx * f.sin + dz * f.cos]
  const d = Math.hypot(local[0] - foot[0], local[1] - foot[1])
  assert.ok(d > 0.5 && d < 1.2, `${d.toFixed(2)} m from the ladder's foot`)
  assert.ok(local[1] > foot[1], 'in front of it (toward the door), not under the ladder')
})
