/**
 * The snow park's kickers are ridden, not hit (the review of 2026-12-10): the ride surface follows each kicker's ramp,
 * table and landing; their colliders are in the rideable body, and the solid walls down their sides stay under a
 * skier's hip ball wherever it passes over them. scripts/ski-sim.mjs (park) skis them.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meshHeight, surfaceHeight } from '../../src/features/ski/surface.ts'
import { SKI } from '../../src/features/ski/tuning.ts'
import { KICKER, kickerProfile, parkKickers, type ParkKicker } from '../../src/world/sectors/ski/kickers.ts'
import { parkData } from '../../src/world/sectors/ski/park.ts'
import { itemColliders, rideColliders } from '../../src/world/sectors/ski/solid.ts'
import type { SkiShape } from '../../src/world/sectors/ski/colliders.tsx'

/** World (x, z) of a kicker's local (u across, w along). */
const at = (k: ParkKicker, u: number, w: number) => [k.x + u * k.c + w * k.s, k.z - u * k.s + w * k.c]

/** Signed distance from (x, y, z) to a collider (negative inside). */
function sd(s: SkiShape, x: number, y: number, z: number) {
  if (s.kind === 'ball') return Math.hypot(x - s.x, y - s.y, z - s.z) - s.r
  if (s.kind === 'cyl') {
    const dr = Math.hypot(x - s.x, z - s.z) - s.r, dy = Math.abs(y - s.y) - s.hh
    return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0))
  }
  const dx = x - s.x, dy = y - s.y, dz = z - s.z
  let lx: number, ly: number, lz: number
  if (s.kind === 'box') {
    const c = Math.cos(s.ry ?? 0), sn = Math.sin(s.ry ?? 0)
    lx = c * dx - sn * dz
    ly = dy
    lz = sn * dx + c * dz
  } else {
    // rotate by the quaternion's conjugate
    const [qx, qy, qz, qw] = s.q
    const ix = qw * dx - qy * dz + qz * dy, iy = qw * dy - qz * dx + qx * dz, iz = qw * dz - qx * dy + qy * dx, iw = qx * dx + qy * dy + qz * dz
    lx = ix * qw + iw * qx - iy * qz + iz * qy
    ly = iy * qw + iw * qy - iz * qx + ix * qz
    lz = iz * qw + iw * qz - ix * qy + iy * qx
  }
  const ox = Math.abs(lx) - s.hx, oy = Math.abs(ly) - s.hy, oz = Math.abs(lz) - s.hz
  return Math.min(Math.max(ox, oy, oz), 0) + Math.hypot(Math.max(ox, 0), Math.max(oy, 0), Math.max(oz, 0))
}

test('the ride surface follows each kicker: up the ramp, along the table, down the landing', () => {
  for (const k of parkKickers()) {
    for (const w of [-3, -0.9, 1.2, 4.6])
      for (const u of [-2.9, 0, 2.9]) {
        const [x, z] = at(k, u, w)
        const want = Math.max(k.y + kickerProfile(w), meshHeight(x, z))
        assert.ok(Math.abs(surfaceHeight(x, z) - want) < 1e-6, `kicker at r ${Math.hypot(k.x, k.z).toFixed(0)}: (${u}, ${w}) ${surfaceHeight(x, z)} vs ${want}`)
      }
    // the table stands well over the snow, and just off its side is the snow
    const [x, z] = at(k, 0, -0.9)
    assert.ok(surfaceHeight(x, z) - meshHeight(x, z) > 1, 'the table is over the snow')
    const [x2, z2] = at(k, KICKER.half + 0.2, -0.9)
    assert.equal(surfaceHeight(x2, z2), meshHeight(x2, z2))
  }
})

test("the kickers' colliders are rideable, and nothing solid stands where a skier's hip passes over them", () => {
  const park = parkData()
  const solid = [...park.colliders, ...itemColliders([park.bag])]
  const ride = rideColliders([park.bag])
  // four shapes a kicker in the rideable body (the ramp's two chords, the table, the landing), the rest are rails
  assert.ok(ride.length >= 4 * parkKickers().length, `${ride.length} rideable shapes`)
  let walls = 0
  for (const k of parkKickers()) {
    const near = solid.filter((s) => Math.hypot(s.x - k.x, s.z - k.z) < 12)
    walls += near.length
    // on the kicker, to 0.1 m from its edges (at the edge itself a skier is beside the wall, which is there to stop them)
    for (let w = KICKER.start; w <= KICKER.end; w += 0.25)
      for (let u = -KICKER.half + 0.1; u <= KICKER.half - 0.1 + 1e-9; u += 0.2) {
        const [x, z] = at(k, u, w)
        const y = surfaceHeight(x, z) + SKI.hit.hip
        for (const s of near) {
          const d = sd(s, x, y, z)
          assert.ok(d > SKI.hit.radius, `kicker at r ${Math.hypot(k.x, k.z).toFixed(0)}: the hip ball at (${u}, ${w}) touches a ${s.kind} (${d.toFixed(2)} m)`)
        }
      }
  }
  // its side walls are there (eight shapes a kicker), to stop a skier coming at it from the side
  assert.ok(walls >= 8 * parkKickers().length, `${walls} solid shapes by the kickers`)
})
