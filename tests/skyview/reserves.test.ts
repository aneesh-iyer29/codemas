/**
 * What skyview's stations need the two POIs to keep (skyview.md §4.2, §9.1, §10): the lamp-room gift spot at least
 * 4 m from the spyglass, the blanket reserve on the star plaza free of props and colliders, and the telescope station
 * clear of the observatory's colliders, at the foot of its observing ladder as poi.ts builds and draws it.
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

test('the telescope station stands clear of every collider, just in front of the ladder as poi.ts builds and draws it', () => {
  // checked against the built observatory, not LADDER: the ladder is found by its shape, so moving the ladder and the
  // station together still passes, while a ladder moved or turned in the build alone, a drawn ladder that leaves its
  // collider behind, or a station beside the rails or in the pier or the furniture, fails here
  const b = buildObservatory()
  type Shape = (typeof b.colliders)[number]
  type Box = Extract<Shape, { kind: 'box' }>
  const f = OBSERVATORY
  const toLocal = (p: { x: number; z: number }) => {
    const dx = p.x - f.cx, dz = p.z - f.cz
    return [dx * f.cos - dz * f.sin, dx * f.sin + dz * f.cos]
  }
  // how far a POI-local point is from a collider's footprint (0 inside it; a box turns about Y by ry)
  const gap = (c: Shape, x: number, z: number) => {
    if (c.kind !== 'box') return Math.max(Math.hypot(x - c.x, z - c.z) - c.r, 0)
    const ry = c.ry ?? 0, dx = x - c.x, dz = z - c.z
    const lx = dx * Math.cos(ry) - dz * Math.sin(ry), lz = dx * Math.sin(ry) + dz * Math.cos(ry)
    return Math.hypot(Math.max(Math.abs(lx) - c.hx, 0), Math.max(Math.abs(lz) - c.hz, 0))
  }
  const [rx, rz] = toLocal(STATIONS.scope.root)
  const [ex, ez] = toLocal(STATIONS.scope.exitFeet)
  for (const c of b.colliders) {
    const at = `a ${c.kind} collider at (${c.x.toFixed(2)}, ${c.z.toFixed(2)})`
    assert.ok(gap(c, rx, rz) >= 0.3, `${at} crowds where the player stands`)
    assert.ok(gap(c, ex, ez) >= 0.3, `${at} crowds where the player steps off`)
  }
  // the ladder as built: of the boxes a ladder's size (about LADDER.top tall, narrow), the one nearest the station
  const ladders = b.colliders.filter((c): c is Box => c.kind === 'box' && Math.abs(c.hy * 2 - LADDER.top) < 0.5 && c.hx < 0.6 && c.hz < 0.9)
  assert.ok(ladders.length > 0, 'the build has a ladder-sized collider')
  const lad = ladders.reduce((m, c) => (gap(c, rx, rz) < gap(m, rx, rz) ? c : m))
  // its rails meet the floor 0.6 m in front of its centre, turned by its yaw; the station stands 0.5–1.2 m out from
  // there (toward the door, not under the ladder) and within 0.3 m of the line between the rails
  const ry = lad.ry ?? 0
  const foot = [lad.x + Math.sin(ry) * 0.6, lad.z + Math.cos(ry) * 0.6]
  const along = (rx - foot[0]) * Math.sin(ry) + (rz - foot[1]) * Math.cos(ry)
  const side = (rx - foot[0]) * Math.cos(ry) - (rz - foot[1]) * Math.sin(ry)
  assert.ok(along > 0.5 && along < 1.2, `${along.toFixed(2)} m in front of the ladder's foot`)
  assert.ok(Math.abs(side) < 0.3, `${side.toFixed(2)} m to the side of the ladder's rails`)
  // the ladder as drawn (the interior's mesh) stands on that collider: each of its four rails meets the floor within
  // 3 cm of (±0.32, ±0.6) in the collider's frame, and its rungs are on the station's side, so a drawn ladder moved
  // or turned without its collider fails too
  const pos = b.inside.solid?.getAttribute('position')
  assert.ok(pos, 'the interior has a drawn mesh')
  const feet = ([[-0.32, 0.6], [0.32, 0.6], [-0.32, -0.6], [0.32, -0.6]] as const).map(([cx, cz]) => ({ cx, cz, x: 0, z: 0, n: 0 }))
  let rungs = 0, rungsAlong = 0
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i) - lad.x, dz = pos.getZ(i) - lad.z, y = pos.getY(i)
    const lx = dx * Math.cos(ry) - dz * Math.sin(ry), lz = dx * Math.sin(ry) + dz * Math.cos(ry)
    if (Math.abs(lx) > 0.5 || Math.abs(lz) > 0.8 || y > LADDER.top + 0.15) continue
    if (y < 0.08) {
      for (const ft of feet) if (Math.hypot(lx - ft.cx, lz - ft.cz) < 0.25) { ft.x += lx; ft.z += lz; ft.n++ }
    } else if (y > 0.2 && y < LADDER.top - 0.25) { rungs++; rungsAlong += lz }
  }
  for (const ft of feet) {
    const off = ft.n ? Math.hypot(ft.x / ft.n - ft.cx, ft.z / ft.n - ft.cz) : Infinity
    assert.ok(off < 0.03, `the drawn ladder's rail foot at (${ft.cx}, ${ft.cz}) of its collider is ${ft.n ? `${off.toFixed(2)} m off` : 'missing'}`)
  }
  assert.ok(rungs > 0 && rungsAlong / rungs > 0.1, `the drawn ladder's rungs face the station: ${rungs} vertices, ${(rungsAlong / Math.max(rungs, 1)).toFixed(2)} m toward it on average`)
})
