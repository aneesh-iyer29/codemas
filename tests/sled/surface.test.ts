/**
 * The sled rides the run as it is drawn (src/world/sectors/mill/ground.ts `runSurfaceY` against courseArt.ts's
 * ribbon): on the ribbon's own triangles where it is drawn, on the ground mesh with 3 cm to spare where that stands
 * higher, and over the run's last metres, where the ribbon dips into the yard's snow, on the snow (ride review: it
 * floated up to 12 cm over the dip, and sank up to 11 cm into the ribbon elsewhere, at s 170.5, d 5.1). sled.md §3.1, §5.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildRibbon } from '../../src/world/sectors/mill/courseArt'
import { groundMeshH, runSurfaceY } from '../../src/world/sectors/mill/ground'
import { halfWidth, RUN_LEN, SHOULDER, toWorld } from '../../src/world/sectors/mill/run'

const geo = buildRibbon()
const pos = geo.getAttribute('position'), idx = geo.getIndex()!
// the ribbon's triangles in 2 m cells
const cells = new Map<number, number[]>()
const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096)
for (let t = 0; t < idx.count / 3; t++) {
  const v = [idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2)]
  const xs = v.map((i) => pos.getX(i)), zs = v.map((i) => pos.getZ(i))
  for (let cx = Math.floor(Math.min(...xs) / 2); cx <= Math.floor(Math.max(...xs) / 2); cx++)
    for (let cz = Math.floor(Math.min(...zs) / 2); cz <= Math.floor(Math.max(...zs) / 2); cz++) {
      const k = key(cx, cz)
      let arr = cells.get(k)
      if (!arr) cells.set(k, (arr = []))
      arr.push(...v)
    }
}
/** The drawn ribbon's height at (x, z) (the highest triangle there), or null off it. */
function ribbonAt(x: number, z: number): number | null {
  const arr = cells.get(key(Math.floor(x / 2), Math.floor(z / 2)))
  if (!arr) return null
  let best: number | null = null
  for (let i = 0; i < arr.length; i += 3) {
    const a = arr[i], b = arr[i + 1], c = arr[i + 2]
    const x1 = pos.getX(a), z1 = pos.getZ(a), x2 = pos.getX(b), z2 = pos.getZ(b), x3 = pos.getX(c), z3 = pos.getZ(c)
    const det = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3)
    if (Math.abs(det) < 1e-12) continue
    const l1 = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / det, l2 = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / det
    if (l1 < -1e-6 || l2 < -1e-6 || 1 - l1 - l2 < -1e-6) continue
    const y = l1 * pos.getY(a) + l2 * pos.getY(b) + (1 - l1 - l2) * pos.getY(c)
    best = best === null ? y : Math.max(best, y)
  }
  return best
}

const P = { x: 0, y: 0, z: 0 }
/** The sled's height less what is drawn there (the ribbon, or the ground mesh where that stands higher). */
function errors(s0: number, s1: number, ds: number, dd: number): { s: number; d: number; e: number }[] {
  const out: { s: number; d: number; e: number }[] = []
  for (let s = s0; s <= s1 + 1e-9; s += ds) {
    const w = halfWidth(s) + SHOULDER - 0.4
    for (let d = -w; d <= w + 1e-9; d += dd) {
      toWorld(s, d, P)
      const r = ribbonAt(P.x, P.z)
      if (r === null) continue
      out.push({ s, d, e: runSurfaceY(s, d, P.x, P.z) - Math.max(r, groundMeshH(P.x, P.z)) })
    }
  }
  return out
}

test('down the whole run the sled sits on what is drawn: never more than 2 cm into it, nor 3.5 cm over it', () => {
  const es = errors(14, RUN_LEN, 0.73, 0.41)
  assert.ok(es.length > 10000)
  const low = es.reduce((m, x) => (x.e < m.e ? x : m)), high = es.reduce((m, x) => (x.e > m.e ? x : m))
  assert.ok(low.e > -0.02, `${low.e.toFixed(3)} m at s ${low.s.toFixed(1)}, d ${low.d.toFixed(2)}`)
  assert.ok(high.e < 0.035, `${high.e.toFixed(3)} m at s ${high.s.toFixed(1)}, d ${high.d.toFixed(2)}`)
})

test('over the last 3 m, where the ribbon dips into the yard, it rides the snow', () => {
  for (const x of errors(RUN_LEN - 3, RUN_LEN + 0.5, 0.1, 0.5)) assert.ok(x.e > -0.02 && x.e < 0.035, `${x.e.toFixed(3)} m at s ${x.s.toFixed(1)}, d ${x.d.toFixed(2)}`)
})
