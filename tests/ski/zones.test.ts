/**
 * Where Snowberry (green) runs into the Summit Run (blue), each skier keeps their own run's snow (zones.ts): the road's
 * banks at the summit are green (the run is 50 m wide there and the road starts inside it), the run's centre line is
 * blue from its top to the apron, and the road's centre line is green until it meets the run's, which then has it.
 * The lead's S3j review: a sliver of the road's summit bank was blue, and the run's centre line green over r 444–436.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newZone, zoneAt } from '../../src/features/ski/zones.ts'
import { roadMask, roadNear, ROADS, RUNS } from '../../src/world/sectors/biomes/ski.ts'

const z = newZone()
const rl = (r: number, lat: number) => [r * Math.cos(lat / r), r * Math.sin(lat / r)] as const
const blue = RUNS.find((p) => p.id === 'summit-run')!
const SNOWBERRY = ROADS.findIndex((p) => p.id === 'snowberry')
/** Points every 0.5 m down Snowberry's centre line (a polyline of world points), as [x, z, r, lat]. */
const roadLine = () => {
  const out: [number, number, number, number][] = []
  const pts = ROADS[SNOWBERRY].pts.map(([r, lat]) => rl(r, lat))
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5)
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n, zz = az + ((bz - az) * k) / n, r = Math.hypot(x, zz)
      out.push([x, zz, r, r * Math.atan2(zz, x)])
    }
  }
  return out
}

test("Snowberry's banks at the summit (above r 500) are green all across: the Summit Run doesn't take them", () => {
  let n = 0
  for (let r = 540; r >= 500; r -= 0.5)
    for (let lat = -80; lat <= 10; lat += 0.25) {
      const [x, zz] = rl(r, lat), q = roadNear(x, zz)
      if (q.i !== SNOWBERRY || roadMask(q.i, q.d) <= 0.4) continue
      n++
      assert.equal(zoneAt(x, zz, z).id, 'green', `r ${r}, lat ${lat}: ${q.d.toFixed(1)} m off Snowberry's centre line`)
    }
  assert.ok(n > 2000, `${n} points on the road's banks`)
})

// (where the road crosses the run, a skier more than a metre off the run's line toward the road can be on the road's)
test("the Summit Run's centre line, and 0.75 m to either side, is blue from its top to the apron", () => {
  for (let r = blue.r1; r >= 414; r -= 0.25)
    for (const d of [-0.75, 0, 0.75]) assert.equal(zoneAt(...rl(r, blue.lat(r) + d), z).id, 'blue', `r ${r}, ${d} m off the run's centre line`)
})

test("Snowberry's centre line is green until it meets the Summit Run's, which has it from there", () => {
  let green = 0, met = 0
  for (const [x, zz, r, lat] of roadLine()) {
    const apart = Math.abs(lat - blue.lat(r))
    const id = zoneAt(x, zz, z).id
    if (apart >= 2) {
      assert.equal(id, 'green', `r ${r.toFixed(1)}: ${apart.toFixed(1)} m from the run's centre line`)
      green++
    } else if (apart < 0.9) {
      assert.equal(id, 'blue', `r ${r.toFixed(1)}: ${apart.toFixed(2)} m from the run's centre line, where they've met`)
      met++
    }
  }
  assert.ok(green > 150 && met > 5, `${green} green points, ${met} where they've met`)
})
