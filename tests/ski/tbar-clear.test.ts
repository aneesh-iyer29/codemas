/** The T-bar's line, bottom wheel to top wheel, kept clear of trees (its ropes and hangers ran through two firs and three pines). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { natureData } from '../../src/world/sectors/ski/nature.tsx'
import { BIOME, tbarDist } from '../../src/world/sectors/biomes/ski.ts'

test("the T-bar's line runs clear of firs (6 m) and the shared pines (8 m)", () => {
  for (const f of natureData().firs) assert.ok(tbarDist(f.x, f.z) >= 6, `a fir at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}), ${tbarDist(f.x, f.z).toFixed(2)} m off the line`)
  // the biome's veto drops any shared pine drawn within 8 m of it, and none further out
  for (const [x, z, want] of [[484.16, 66.85, true], [503.52, 69.07, true], [495.37, 59.9, true], [510, 80, false], [470, 40, false]] as const)
    assert.equal(BIOME.pineVeto!(x, z, Math.hypot(x, z)), want, `pine at (${x}, ${z}), ${tbarDist(x, z).toFixed(1)} m off`)
})
