/**
 * The groomed corduroy as drawn (groomedGeometry, drawn by Groomed.tsx) is the decal groomedCells.ts describes:
 * exactly the cells decalCell picks, on the ground mesh's own triangulation, DECAL.lift over it. So the top drawnTop
 * gives, which the summit toboggan box and the footings are seated on (seated.test.ts), is the top you see.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groomedGeometry } from '../../src/world/sectors/ski/groomedGeometry.ts'
import { DECAL, decalCell, drawnTop } from '../../src/world/sectors/ski/groomedCells.ts'

test("the decal draws exactly decalCell's cells, DECAL.lift over the ground mesh: the top drawnTop gives props", () => {
  const geo = groomedGeometry()
  const p = geo.attributes.position, idx = geo.index!.array
  const HALF = DECAL.size / 2, STEP = DECAL.step
  const drawn = new Set<number>()
  let worst = 0, at = ''
  for (let t = 0; t < idx.length; t += 3) {
    let cx = 0, cy = 0, cz = 0, mx = Infinity, mz = Infinity
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k], x = p.getX(v), z = p.getZ(v)
      cx += x / 3
      cy += p.getY(v) / 3
      cz += z / 3
      mx = Math.min(mx, x)
      mz = Math.min(mz, z)
    }
    // the cell is its lowest corner's (each cell is two triangles)
    drawn.add(Math.round((mz + HALF) / STEP) * 4096 + Math.round((mx + HALF) / STEP))
    // the decal's height at the triangle's middle against the top props are seated by there
    const d = Math.abs(cy - drawnTop(cx, cz))
    if (d > worst) [worst, at] = [d, `(${cx.toFixed(1)}, ${cz.toFixed(1)})`]
  }
  assert.ok(worst < 2e-3, `the drawn decal is ${worst.toFixed(4)} m off drawnTop at ${at}`)
  // the same cells as decalCell, over the sector's wedge and a margin round it
  let want = 0, missing = 0, extra = 0
  for (let iz = Math.floor((-170 + HALF) / STEP); iz <= Math.ceil((170 + HALF) / STEP); iz++)
    for (let ix = Math.floor((80 + HALF) / STEP); ix <= Math.ceil((590 + HALF) / STEP); ix++) {
      const on = decalCell(ix, iz), has = drawn.has(iz * 4096 + ix)
      if (on) want++
      if (on && !has) missing++
      if (!on && has) extra++
    }
  assert.ok(want > 1000, `${want} groomed cells`)
  assert.equal(missing + extra, 0, `${missing} groomed cells not drawn, ${extra} drawn that aren't groomed`)
  assert.equal(drawn.size, want, 'nothing drawn past the margin')
})
