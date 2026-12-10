/**
 * Things standing on the snow you see (the 4 m mesh, which cuts under the true ground on rounded tops): the toboggan
 * boxes' legs and the chairlift towers' footings.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placesData } from '../../src/world/sectors/ski/places.ts'
import { lowestDrawn, meshH } from '../../src/world/sectors/ski/layout.ts'
import { CHAIR_TOWERS } from '../../src/world/sectors/ski/rope.ts'
import { LIFT } from '../../src/world/sectors/biomes/ski.ts'
import { groundHeight } from '../../src/world/shape.ts'
import { footingProp } from '../../src/world/sectors/ski/structures.ts'

test('every toboggan box stands with all four legs on or in the drawn snow', () => {
  const boxes = placesData().bag.get('toboggan') ?? []
  assert.ok(boxes.length >= 2, `${boxes.length} boxes`)
  for (const it of boxes) {
    const low = lowestDrawn(it.x, it.z, it.ry ?? 0, [[0.55, 0.25], [0.55, -0.25], [-0.55, 0.25], [-0.55, -0.25]])
    // the highest leg bottom over its own drawn snow is at most 0 when the lowest-drawn leg is
    const c = Math.cos(it.ry ?? 0), s = Math.sin(it.ry ?? 0)
    for (const [lx, lz] of [[0.55, 0.25], [0.55, -0.25], [-0.55, 0.25], [-0.55, -0.25]]) {
      const gap = it.y - meshH(it.x + lx * c + lz * s, it.z - lx * s + lz * c)
      assert.ok(gap <= 0, `the box at (${it.x.toFixed(1)}, ${it.z.toFixed(1)}): a leg floats ${(gap * 100).toFixed(1)} cm`)
    }
    assert.ok(it.y <= low, 'seated by its lowest leg')
  }
})

test("each chairlift tower's footing reaches into the drawn snow all round it", () => {
  // the footing's drawn bottom, under its base at the true ground (Lifts.tsx), its concrete 1 m out each way
  const g = footingProp().solid!
  g.computeBoundingBox()
  const bottom = g.boundingBox!.min.y
  for (const [x] of CHAIR_TOWERS) {
    const z = LIFT.z, y = groundHeight(x, z)
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const under = meshH(x + dx, z + dz) - (y + bottom)
      assert.ok(under > 0.2, `tower x ${x}: the footing's corner (${dx}, ${dz}) is only ${under.toFixed(2)} m into the drawn snow`)
    }
  }
})
