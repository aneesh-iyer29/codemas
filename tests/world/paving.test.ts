/**
 * The Centre's paving is laid on the higher of the true ground and the drawn ground (kit.ts pavingBase): the ground's
 * mesh of 4 m triangles stands up to ~16 cm above groundHeight round the ring path, and paving laid on groundHeight
 * let the snow show through there (84 patches, 113 m²). drawnGround (groundGrid.ts) is that mesh's height, so this
 * checks it against the mesh three.js builds from the same grid (the one Ground.tsx draws), then that the baked paving
 * clears it everywhere and that things set on the paving go up with it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GROUND_CELL, GROUND_SIZE, drawnGround, groundGeometry } from '../../src/world/groundGrid'
import { groundHeight } from '../../src/world/shape'
import { buildCentre } from '../../src/world/sectors/center/layout'
import { groundY, pavedLift } from '../../src/world/sectors/center/kit'

test('drawnGround reads the ground mesh: its vertices, and the triangle of its cell at any point', () => {
  const g = groundGeometry()
  const p = g.attributes.position.array
  const idx = g.index!.array
  const side = Math.round(Math.sqrt(p.length / 3))
  const seg = side - 1
  assert.equal(seg * GROUND_CELL, GROUND_SIZE)
  // the first vertex is the square's corner, and every vertex sits on the 4 m grid
  assert.deepEqual([p[0], p[2]], [-GROUND_SIZE / 2, -GROUND_SIZE / 2])
  for (const k of [1, side, (side * side) >> 1, side * side - 1]) {
    assert.equal((p[3 * k] + GROUND_SIZE / 2) % GROUND_CELL, 0)
    assert.equal((p[3 * k + 2] + GROUND_SIZE / 2) % GROUND_CELL, 0)
    assert.equal(drawnGround(p[3 * k], p[3 * k + 2]), p[3 * k + 1])
  }
  // points all over the Centre and out to the sectors: the height on whichever of its cell's two triangles (read
  // from the mesh's own index and positions) holds the point
  let n = 0
  for (let x = -131.3; x < 131.3; x += 0.71)
    for (let z = -131.3; z < 131.3; z += 0.67) {
      const ix = Math.floor((x + GROUND_SIZE / 2) / GROUND_CELL), iz = Math.floor((z + GROUND_SIZE / 2) / GROUND_CELL)
      const q = (iz * seg + ix) * 6
      let y = NaN
      for (const t of [q, q + 3]) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
        const ax = p[3 * a], az = p[3 * a + 2], bx = p[3 * b], bz = p[3 * b + 2], cx = p[3 * c], cz = p[3 * c + 2]
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
        if (w1 < -1e-9 || w2 < -1e-9 || w1 + w2 > 1 + 1e-9) continue
        y = w1 * p[3 * a + 1] + w2 * p[3 * b + 1] + (1 - w1 - w2) * p[3 * c + 1]
        break
      }
      assert.ok(Math.abs(drawnGround(x, z) - y) < 1e-6, `drawnGround(${x}, ${z}) = ${drawnGround(x, z)}, the mesh has ${y}`)
      n++
    }
  assert.ok(n > 100000)
})

test('the Centre’s paving stands at least 1 cm clear of the drawn ground', () => {
  const pav = buildCentre().paving
  const P = pav.attributes.position.array
  const I = pav.index!.array
  // each triangle at its corners, edge midpoints and centroid
  const W = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]
  let least = Infinity, at = [0, 0]
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]
    for (const [wa, wb, wc] of W) {
      const x = wa * P[a] + wb * P[b] + wc * P[c], z = wa * P[a + 2] + wb * P[b + 2] + wc * P[c + 2]
      const clear = wa * P[a + 1] + wb * P[b + 1] + wc * P[c + 1] - drawnGround(x, z)
      if (clear < least) [least, at] = [clear, [x, z]]
    }
  }
  assert.ok(least >= 0.01, `the paving clears the drawn ground by ${(least * 100).toFixed(1)} cm at (${at[0].toFixed(2)}, ${at[1].toFixed(2)})`)
})

test('things set on the paving go up with it; on bare snow they keep the true ground', () => {
  // the deepest of the old patches (the ring path between 4 and 5 o'clock), another on the ring path, the market
  // square and two walkways; then bare snow between the market and the ring path, just inside the market, and beyond
  // the ring path
  for (const [x, z] of [[74.3, 65.7], [-21.95, 97.95], [89.75, 17.7], [0, -88], [70.4, -49.6], [0, -93.5]]) {
    assert.ok(pavedLift(x, z) > 0, `(${x}, ${z}) is paved`)
    assert.ok(groundY(x, z) >= drawnGround(x, z) && groundY(x, z) >= groundHeight(x, z), `groundY(${x}, ${z}) under the paving's bed`)
  }
  for (const [x, z] of [[24.17, -90.22], [52.33, -52.33], [99, 26.53]]) {
    assert.equal(pavedLift(x, z), 0, `(${x}, ${z}) is bare snow`)
    assert.equal(groundY(x, z), groundHeight(x, z))
  }
})

test('the carousel’s plinth stays under the paving all round its drum', () => {
  // carouselBase (market.ts): a 28-sided plinth 6.6 m to its corners and 0.1 tall, snow on top, round a drum 6.3 m to
  // its corners, so the ring between them is all of it that could show. footY's five points miss that ring: the
  // carousel's sink (layout.ts) is what keeps the plinth's top under the paving's top there
  const { carousel, paving } = buildCentre()
  const [cx, cy, cz] = carousel.pos
  const P = paving.attributes.position.array
  const I = paving.index!.array
  const near: number[] = []
  for (let t = 0; t < I.length; t += 3) {
    const xs = [P[3 * I[t]], P[3 * I[t + 1]], P[3 * I[t + 2]]], zs = [P[3 * I[t] + 2], P[3 * I[t + 1] + 2], P[3 * I[t + 2] + 2]]
    if (Math.max(...xs) > cx - 7 && Math.min(...xs) < cx + 7 && Math.max(...zs) > cz - 7 && Math.min(...zs) < cz + 7) near.push(t)
  }
  // the highest paving at (x, z), or the drawn snow where there is none (the market ends at r 76.5)
  const top = (x: number, z: number) => {
    let best = -Infinity
    for (const t of near) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]
      const d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2])
      if (Math.abs(d) < 1e-12) continue
      const w1 = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d
      const w2 = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d
      if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue
      best = Math.max(best, w1 * P[a + 1] + w2 * P[b + 1] + (1 - w1 - w2) * P[c + 1])
    }
    return best > -Infinity ? best : drawnGround(x, z)
  }
  // the ring in the carousel's frame (three's cylinders put their corners at x = r sin θ, z = r cos θ, θ = k · 2π/28)
  const seg = (2 * Math.PI) / 28, cs = Math.cos(carousel.yaw), sn = Math.sin(carousel.yaw)
  let worst = -Infinity, at = [0, 0]
  for (let k = 0; k < 1440; k++) {
    const th = ((k + 0.5) / 1440) * 2 * Math.PI
    const f = Math.cos(seg / 2) / Math.cos((((th % seg) + seg) % seg) - seg / 2)
    for (let rho = 6.3 * f + 0.005; rho < 6.6 * f; rho += 0.02) {
      const lx = rho * Math.sin(th), lz = rho * Math.cos(th)
      const x = cx + lx * cs + lz * sn, z = cz - lx * sn + lz * cs
      const d = cy + 0.1 - top(x, z)
      if (d > worst) [worst, at] = [d, [x, z]]
    }
  }
  assert.ok(worst <= -0.005, `the plinth's top is ${(worst * 100).toFixed(2)} cm from the paving's top at (${at[0].toFixed(2)}, ${at[1].toFixed(2)})`)
})
