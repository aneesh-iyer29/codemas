/**
 * The shared boulders (Forest.tsx) keep off ground a biome vetoes, as the shared pines do. Today only the mill has a
 * veto: the sled run, its shoulders and the course's own treeline (biomes/mill.ts).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placeRocks } from '../../src/world/Forest.tsx'
import { BIOMES } from '../../src/world/sectors/biomes'
import { sectorOf } from '../../src/world/sectors/frame'

test("no shared boulder stands where its biome's veto keeps the pines off", () => {
  const rocks = placeRocks()
  assert.ok(rocks.length > 600, `${rocks.length} boulders`)
  const vetoed = rocks.filter((r) => BIOMES[sectorOf(r.x, r.z)].pineVeto?.(r.x, r.z, Math.hypot(r.x, r.z)))
  assert.deepEqual(vetoed.map((r) => [Math.round(r.x), Math.round(r.z)]), [])
})

test('the veto drops boulders after every draw, so the rest keep their draw order and look', () => {
  const rocks = placeRocks()
  // `i` is each boulder's index among all drawn, before any filter: it picks its scale and tilt (rockInstances)
  for (let k = 1; k < rocks.length; k++) assert.ok(rocks[k].i > rocks[k - 1].i)
})
