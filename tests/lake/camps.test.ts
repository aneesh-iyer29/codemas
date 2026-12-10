/**
 * The camps' fishing holes (fishing.md §4; build-lake P1): the camp plan draws the holes where layout.ts always put them
 * (its random order kept, the tip-ups' turns included), and every station stands clear of the shanties, the fire, its
 * neighbours and the camp's sled, on the ice, with its lantern on the side away from its shanty.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groundHeight } from '../../src/world/shape.ts'
import { BUCKET, camps, campStations, shantyGap, sledGap } from '../../src/world/sectors/lake/camps.ts'
import { CAPSULE_R } from '../../src/activity/standSpot.ts'
import { clusters, fishingHoles } from '../../src/features/lake/holes.ts'
import { HOLE_RE } from '../../src/features/lake/lakePile.ts'

/** The camp holes in the sector layout before the camps became fishing camps (git HEAD 1379a42's layout.ts). */
const BEFORE: Record<string, [number, number][]> = {
  long: [
    [91.559998, -215.077079],
    [85.829777, -218.408979],
    [88.20185, -227.286759],
    [95.966435, -227.948221],
    [99.426474, -220.425075],
  ],
  tarn: [
    [228.406139, -402.249553],
    [232.167183, -412.199635],
    [237.65277, -403.713253],
  ],
}

test('the camp holes stand where the layout always put them', () => {
  for (const c of camps()) {
    assert.equal(c.holes.length, BEFORE[c.id].length)
    c.holes.forEach((h, k) => {
      assert.ok(Math.abs(h.x - BEFORE[c.id][k][0]) < 1e-5 && Math.abs(h.z - BEFORE[c.id][k][1]) < 1e-5, `${c.id}-${k + 1} moved`)
    })
  }
})

test('every station is clear of the shanties, the fire and its neighbours, on the ice', () => {
  const sts = campStations()
  assert.deepEqual(
    sts.map((s) => s.id),
    ['long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3'],
  )
  for (const c of camps()) {
    const mine = sts.filter((s) => s.camp === c.id)
    mine.forEach((st, k) => {
      const own = c.shanties[k]
      // the lantern on the far side of the hole from its own shanty, so one station prop serves every hole
      assert.ok(shantyGap(own, st.lantern[0], st.lantern[1]) > shantyGap(own, st.x, st.z), `${st.id}: lantern on the shanty's side`)
      for (const sh of c.shanties) {
        assert.ok(shantyGap(sh, st.seat[0], st.seat[1]) > BUCKET.r + 0.2, `${st.id}: seat against a shanty`)
        assert.ok(shantyGap(sh, st.rest[0], st.rest[1]) > 0.08, `${st.id}: rest against a shanty`)
        assert.ok(shantyGap(sh, st.butt[0], st.butt[1]) > 0.08, `${st.id}: rod butt against a shanty`)
        assert.ok(shantyGap(sh, st.lantern[0], st.lantern[1]) > 0.3, `${st.id}: lantern against a shanty`)
        assert.ok(shantyGap(sh, st.stand[0], st.stand[1]) > 0.5, `${st.id}: no room to stand up`)
      }
      assert.ok(Math.hypot(st.stand[0] - c.fire.x, st.stand[1] - c.fire.z) > 0.86, `${st.id}: stands in the fire`)
      // the sled has no collider for findStandSpot to see, so its footprint is kept clear here
      if (c.sled) assert.ok(sledGap(c.sled, st.stand[0], st.stand[1]) > CAPSULE_R, `${st.id}: stands up in the sled`)
      for (const o of mine) {
        if (o === st) continue
        assert.ok(Math.hypot(st.seat[0] - o.seat[0], st.seat[1] - o.seat[1]) > 1, `${st.id}: seat on ${o.id}'s`)
        assert.ok(Math.hypot(st.stand[0] - o.seat[0], st.stand[1] - o.seat[1]) > BUCKET.r + 0.5, `${st.id}: stands on ${o.id}'s bucket`)
        assert.ok(Math.hypot(st.lantern[0] - o.x, st.lantern[1] - o.z) > 0.8, `${st.id}: lantern in ${o.id}'s hole`)
      }
      // on the ice: the hole and the lantern pole stand where the ground is under the ice; a seat may sit a little up
      // the bank (long-3's hole is at the shore, so its bucket is 0.16 m into the snow); standing up, findStandSpot
      // finds the floor wherever it is
      const up = (p: readonly number[]) => groundHeight(p[0], p[1]) - c.y
      assert.ok(up([st.x, st.z]) <= 0, `${st.id}: the hole is off the ice`)
      assert.ok(up(st.lantern) <= 0.05, `${st.id}: the lantern stands up the bank`)
      assert.ok(up(st.seat) <= 0.2, `${st.id}: the bucket is buried in the bank`)
    })
  }
})

test("long-4 stands up beside its seat: behind it is the Long Lake camp's sled", () => {
  const c = camps()[0]
  const st = campStations().find((s) => s.id === 'long-4')!
  const l = Math.hypot(st.x - c.fire.x, st.z - c.fire.z)
  const u = [(st.x - c.fire.x) / l, (st.z - c.fire.z) / l]
  const w = [-u[1], u[0]]
  // behind the seat (seat + 0.9u) is the sled's cargo roll; long-4 stands at seat + 0.9w instead
  assert.equal(sledGap(c.sled!, st.seat[0] + 0.9 * u[0], st.seat[1] + 0.9 * u[1]), 0)
  assert.ok(Math.hypot(st.stand[0] - st.seat[0] - 0.9 * w[0], st.stand[1] - st.seat[1] - 0.9 * w[1]) < 1e-9, 'long-4 stands elsewhere')
})

test('the feature fishes 11 holes: the POI corner first, then the camps, the tarn at double golden odds', () => {
  const holes = fishingHoles()
  assert.deepEqual(
    holes.map((h) => h.id),
    ['poi-1', 'poi-2', 'poi-3', 'long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3'],
  )
  for (const h of holes) {
    assert.match(h.id, HOLE_RE)
    assert.equal(h.golden, h.cluster === 'tarn' ? 2 : 1)
    if (h.cluster !== 'poi') assert.ok(Math.abs(h.seatY - h.y - BUCKET.top) < 1e-9)
    // the seat faces the hole: forward (−sin, −cos) points from the seat to the hole
    const fx = -Math.sin(h.face), fz = -Math.cos(h.face)
    const dx = h.x - h.seat[0], dz = h.z - h.seat[1], l = Math.hypot(dx, dz)
    assert.ok((fx * dx + fz * dz) / l > 0.999, `${h.id} faces away from its hole`)
  }
  const cl = clusters()
  assert.equal(cl.length, 3)
  for (const h of holes) assert.ok(cl.some((c) => Math.hypot(h.x - c.x, h.z - c.z) <= c.r), `${h.id} outside every cluster`)
})
