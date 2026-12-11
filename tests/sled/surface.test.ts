/**
 * The sled rides the run as it is drawn (src/world/sectors/mill/ground.ts `runSurfaceY` against courseArt.ts's
 * ribbon): on the ribbon's own triangles where it is drawn, on the ground mesh with 3 cm to spare where that stands
 * higher, and over the run's last metres, where the ribbon dips into the yard's snow, on the snow (ride review: it
 * floated up to 12 cm over the dip, and sank up to 11 cm into the ribbon elsewhere, at s 170.5, d 5.1). Out to where
 * the easier run's crash line lets a sled go, and a little past for the roll's samples. The triangles are weighted
 * where the point falls among their corners in the world: blended in course space, the drawn quads' straight edges
 * put the sled up to 4.7 cm over the ribbon in the bend at s 128 and 2.3 cm into it at s 169 (review of
 * review-fixes), between the rows a coarse grid stepped over. Beside a column the point may fall in the next quad in
 * or out, which runSurfaceY searches: without either search the sled sank up to 1.02 cm at the berm's shoulder seam
 * (review of review-fixes-2), between the samples of every coarser test. sled.md §3.1, §5.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildRibbon } from '../../src/world/sectors/mill/courseArt'
import { groundMeshH, runSurfaceY } from '../../src/world/sectors/mill/ground'
import { halfWidth, RUN_LEN, SHOULDER, toWorld } from '../../src/world/sectors/mill/run'
import { EASIER } from '../../src/features/sled/physics'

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
/** How far out from the middle a sled can be: the easier run's crash line, and 0.3 m past it for the roll's samples. */
const REACH = SHOULDER + (EASIER.edgeBonus ?? 0) + 0.3
/** The sled's height less what is drawn there (the ribbon, or the ground mesh where that stands higher). */
function errors(s0: number, s1: number, ds: number, dd: number): { s: number; d: number; e: number }[] {
  const out: { s: number; d: number; e: number }[] = []
  for (let s = s0; s <= s1 + 1e-9; s += ds) {
    const w = halfWidth(s) + REACH
    for (let d = -w; d <= w + 1e-9; d += dd) {
      toWorld(s, d, P)
      const r = ribbonAt(P.x, P.z)
      if (r === null) continue
      out.push({ s, d, e: runSurfaceY(s, d, P.x, P.z) - Math.max(r, groundMeshH(P.x, P.z)) })
    }
  }
  return out
}

/** Never more than 5 mm into what is drawn, nor more than the snow's 3 cm over it. */
function within(es: { s: number; d: number; e: number }[]) {
  const low = es.reduce((m, x) => (x.e < m.e ? x : m)), high = es.reduce((m, x) => (x.e > m.e ? x : m))
  assert.ok(low.e > -0.005, `${(low.e * 100).toFixed(2)} cm at s ${low.s.toFixed(2)}, d ${low.d.toFixed(2)}`)
  assert.ok(high.e < 0.0301, `${(high.e * 100).toFixed(2)} cm at s ${high.s.toFixed(2)}, d ${high.d.toFixed(2)}`)
}

test('down the whole run the sled sits on what is drawn: never more than 5 mm into it, nor more than 3 cm over it', () => {
  const es = errors(14, RUN_LEN, 0.73, 0.41)
  assert.ok(es.length > 10000)
  within(es)
})

test('through the bends at s 128 and 169, densely: between the rows, beside the steep columns, out to the easier run', () => {
  for (const [s0, s1] of [[126, 130], [167, 171]]) {
    const es = errors(s0, s1, 0.25, 0.05)
    assert.ok(es.length > 5000)
    within(es)
  }
})

test("beside the berm's shoulder seam, on both sides (each takes its own neighbour search): within 2 cm of it, every mm", () => {
  const es: { s: number; d: number; e: number }[] = []
  for (let i = 0; i <= 40; i++) {
    const s = 360 + i * 0.1, seam = halfWidth(s) + SHOULDER
    for (let n = -20; n <= 20; n++)
      for (const sg of [-1, 1]) {
        const d = sg * (seam + n * 0.001)
        toWorld(s, d, P)
        const r = ribbonAt(P.x, P.z)
        if (r === null) continue
        es.push({ s, d, e: runSurfaceY(s, d, P.x, P.z) - Math.max(r, groundMeshH(P.x, P.z)) })
      }
  }
  assert.equal(es.length, 41 * 41 * 2, 'every point is on the ribbon')
  within(es)
})

test('over the last 3 m, where the ribbon dips into the yard, it rides the snow', () => {
  within(errors(RUN_LEN - 3, RUN_LEN + 0.5, 0.1, 0.5))
})
