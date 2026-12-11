/**
 * Gingerbread Lane's plots against the real rail, river, village and terrain (build-gingerbread.md change 1; the rules
 * are in plots.ts), plus the POI frame and the tent anchors.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LANE_PLOTS_WORLD, PLATE_OUT, PLOTS, PLOT_BOARD, POI_X, POI_YAW, POI_Z, STATIONS, TENT, LECTERN, poiToWorld, worldToPoi } from '../../src/features/gingerbread/plots.ts'
import { ALWAYS } from '../../src/features/gingerbread/demo.ts'
import { railBlocked, trackCoords } from '../../src/world/rail/route.ts'
import { riverAt, RQ } from '../../src/world/sectors/biomes/bakery.ts'
import { groundHeight } from '../../src/world/shape.ts'
import { clockPos, faceTreeYaw } from '../../src/lib/config.ts'

const VILLAGE = { x: 36.8, z: 86.8, R: 25.5 }
const tc = { s: 0, d: 0 }
/** Board sample points (POI-local), every 0.5 m. */
function boardPoints(px: number, pz: number): [number, number][] {
  const out: [number, number][] = []
  const h = PLOT_BOARD / 2
  for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) out.push([px - h + (i * PLOT_BOARD) / 14, pz - h + (j * PLOT_BOARD) / 14])
  return out
}

test('the POI frame is the bakery’s', () => {
  const [x, z] = clockPos(10)
  assert.ok(Math.abs(POI_X - x) < 1e-9 && Math.abs(POI_Z - z) < 1e-9)
  assert.ok(Math.abs(POI_YAW - faceTreeYaw(10)) < 1e-12)
  const [wx, wz] = poiToWorld(12.5, -7.25)
  const [lx, lz] = worldToPoi(wx, wz)
  assert.ok(Math.abs(lx - 12.5) < 1e-9 && Math.abs(lz + 7.25) < 1e-9)
  // local +Z faces the tree: walking +Z gets closer to the centre
  assert.ok(Math.hypot(...poiToWorld(0, 10)) < Math.hypot(...poiToWorld(0, 0)))
})

test('7 plots, as many as the samples always on hand, in lane order from the tent', () => {
  assert.equal(PLOTS.length, 7)
  assert.equal(ALWAYS, PLOTS.length)
  for (let i = 1; i < PLOTS.length; i++) assert.ok(PLOTS[i].z >= PLOTS[i - 1].z - 0.5, 'nearer the tent first')
  assert.deepEqual(LANE_PLOTS_WORLD.map((w) => w.map((n) => Math.round(n * 1e6))), PLOTS.map((p) => poiToWorld(p.x, p.z).map((n) => Math.round(n * 1e6))))
})

test('every board point is 6 m or more from the rail and in no halt reserve', () => {
  for (const p of PLOTS)
    for (const [x, z] of boardPoints(p.x, p.z)) {
      const [wx, wz] = poiToWorld(x, z)
      trackCoords(wx, wz, tc)
      assert.ok(tc.d <= -6, `${p.id} at (${x.toFixed(2)}, ${z.toFixed(2)}): ${tc.d.toFixed(2)} m from the line`)
      assert.ok(!railBlocked(wx, wz, 1.5), `${p.id} rail-blocked`)
    }
})

test('clear of the village fence plus 1.5 m, and of the village lane’s junction', () => {
  for (const p of PLOTS) {
    for (const [x, z] of boardPoints(p.x, p.z)) assert.ok(Math.hypot(x - VILLAGE.x, z - VILLAGE.z) >= VILLAGE.R + 1.5 - 1e-6, `${p.id} in the village`)
    if (p.x > 0) assert.ok(p.z + PLOT_BOARD / 2 <= 80 || p.z - PLOT_BOARD / 2 >= 88, `${p.id} on the junction`)
  }
})

test('river-side boards keep 5 m from the bank top, with the ground under each within 0.8 m', () => {
  for (const p of PLOTS) {
    let lo = Infinity
    let hi = -Infinity
    for (const [x, z] of boardPoints(p.x, p.z)) {
      const [wx, wz] = poiToWorld(x, z)
      if (riverAt(wx, wz)) assert.ok(RQ.d - (RQ.w + 5) >= 0, `${p.id} near the river`)
      const h = groundHeight(wx, wz)
      lo = Math.min(lo, h)
      hi = Math.max(hi, h)
    }
    assert.ok(hi - lo <= 0.8, `${p.id}: ground varies ${(hi - lo).toFixed(2)} m`)
  }
})

test('boards don’t overlap each other or the path, and plates stand just off their board’s path edge', () => {
  for (const p of PLOTS) {
    assert.ok(Math.abs(p.x) - PLOT_BOARD / 2 >= 4.2, `${p.id} reaches the path border`)
    for (const q of PLOTS) if (q !== p && Math.sign(q.x) === Math.sign(p.x)) assert.ok(Math.abs(q.z - p.z) >= PLOT_BOARD + 0.4, `${p.id} and ${q.id}`)
    // off the board (where yard pieces may go) by PLATE_OUT, and clear of the path's gumdrop border (centres at lateral
    // 3.39 at most)
    assert.ok(Math.abs(Math.abs(p.plate[0]) - (Math.abs(p.x) - PLOT_BOARD / 2 - PLATE_OUT)) < 1e-9)
    assert.ok(Math.abs(p.plate[0]) < Math.abs(p.x) - PLOT_BOARD / 2 && Math.abs(p.plate[0]) > 3.7)
    assert.ok(Math.abs(p.plate[1] - p.z) <= PLOT_BOARD / 2)
    // the house faces the path: its +z turned by yaw points toward x = 0
    assert.ok(Math.sin(p.yaw) * -Math.sign(p.x) > 0.99)
  }
})

test('the tent’s stations and lectern stand inside its footprint', () => {
  for (const s of [...STATIONS, LECTERN]) assert.ok(s.x > TENT.x0 && s.x < TENT.x1 && s.z > TENT.z0 && s.z < TENT.z1)
})
