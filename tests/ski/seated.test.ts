/**
 * Things standing on the snow you see: the 4 m mesh, which cuts under the true ground on rounded tops, and the groomed
 * corduroy, drawn 5 cm over it (groomedCells.ts). The toboggan boxes, and every lift tower's footing.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placesData } from '../../src/world/sectors/ski/places.ts'
import { meshH } from '../../src/world/sectors/ski/layout.ts'
import { drawnTop } from '../../src/world/sectors/ski/groomedCells.ts'
import { liftFootings } from '../../src/world/sectors/ski/Lifts.tsx'
import { groundHeight } from '../../src/world/shape.ts'
import { footingProp } from '../../src/world/sectors/ski/structures.ts'

// props.ts tobogganBoxProp: legs 0.3 m tall at (±0.55, ±0.25), the chest from 0.29 m up, 1.3 × 0.66
const LEGS = [[0.55, 0.25], [0.55, -0.25], [-0.55, 0.25], [-0.55, -0.25]] as const
const CHEST = { y: 0.29, hx: 0.65, hz: 0.33 }

test('every toboggan box stands in the snow you see: no leg floats, and its chest clears the snow by 10 cm', () => {
  const boxes = placesData().bag.get('toboggan') ?? []
  assert.ok(boxes.length >= 2, `${boxes.length} boxes`)
  let onDecal = 0
  for (const it of boxes) {
    const c = Math.cos(it.ry ?? 0), s = Math.sin(it.ry ?? 0)
    const at = (lx: number, lz: number) => [it.x + lx * c + lz * s, it.z - lx * s + lz * c] as const
    const where = `the box at (${it.x.toFixed(1)}, ${it.z.toFixed(1)})`
    for (const [lx, lz] of LEGS) {
      const gap = it.y - drawnTop(...at(lx, lz))
      assert.ok(gap <= 0, `${where}: a leg floats ${(gap * 100).toFixed(1)} cm`)
    }
    let clear = Infinity
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) clear = Math.min(clear, it.y + CHEST.y - drawnTop(...at((CHEST.hx * a) / 4, (CHEST.hz * b) / 4)))
    assert.ok(clear >= 0.1, `${where}: the chest clears the snow by only ${(clear * 100).toFixed(1)} cm`)
    if (LEGS.every(([lx, lz]) => drawnTop(...at(lx, lz)) - meshH(...at(lx, lz)) > 0.04)) onDecal++
  }
  assert.ok(onDecal >= 1, 'the summit box stands on groomed corduroy')
})

test("every lift tower's footing reaches into the drawn snow under all its plate, and its top stands out at the shaft", () => {
  const g = footingProp().solid!
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  const all = liftFootings()
  assert.ok(all.length >= 18, `${all.length} footings`) // the Express's 9, the ridge lift's 6, the gondola's 3
  for (const f of all) {
    const s = f.s ?? 1, sy = f.sy ?? s, c = Math.cos(f.ry ?? 0), sn = Math.sin(f.ry ?? 0)
    const foot = f.y + min.y * sy, hx = max.x * s, hz = max.z * s
    const where = `the footing at (${f.x.toFixed(1)}, ${f.z.toFixed(1)})`
    // a 13 × 13 grid over the plate, its corners included
    for (let a = -6; a <= 6; a++)
      for (let b = -6; b <= 6; b++) {
        const lx = (hx * a) / 6, lz = (hz * b) / 6
        const under = meshH(f.x + lx * c + lz * sn, f.z - lx * sn + lz * c) - foot
        assert.ok(under > 0.2, `${where}: only ${under.toFixed(2)} m into the drawn snow at (${lx.toFixed(2)}, ${lz.toFixed(2)})`)
      }
    const out = f.y + max.y * sy - groundHeight(f.x, f.z)
    assert.ok(Math.abs(out - max.y * s) < 1e-6, `${where}: its top is ${out.toFixed(3)} m out of the snow at the shaft`)
  }
})
