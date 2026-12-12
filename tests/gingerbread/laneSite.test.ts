/**
 * Gingerbread Lane's fixed dressing against the real rail, river, village, path lamps and terrain (laneSite.ts,
 * laneArt.ts; gingerbread.md §4.2 and §4.3, build-gingerbread changes 1 and 13), and the bakery sector with the lane's
 * ground cleared (bakery/laneClear.ts): with the gingerbread flag on, nothing of the sector's stands on a plot or by a
 * post, and the sector is the flag-off one with only that taken out; with it off, nothing changes.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { featureOn } from '../../src/features/flags.ts'
import { PLOTS, PLOT_BOARD, poiToWorld, worldToPoi } from '../../src/features/gingerbread/plots.ts'
import {
  boardLevels,
  BOARD_LIFT,
  GATEPOSTS,
  LANE_POSTS,
  PLATE_REACH,
  plateGrounds,
  plateStand,
  SKIRT_DROP,
  TENT_SIGNPOST,
} from '../../src/features/gingerbread/laneSite.ts'
import { buildLaneArt, textQuads } from '../../src/features/gingerbread/laneArt.ts'
import { BOARD_T } from '../../src/features/gingerbread/format.ts'
import { railBlocked, trackCoords } from '../../src/world/rail/route.ts'
import { riverAt, RQ } from '../../src/world/sectors/biomes/bakery.ts'
import { groundHeight } from '../../src/world/shape.ts'
import { makeLayout } from '../../src/world/sectors/bakery/layout.ts'
import { placedParts } from '../../src/world/sectors/BakerySector.tsx'
import { LANE_GATE, onLane } from '../../src/world/sectors/bakery/laneClear.ts'
import { instanceXZ, propBox } from '../../src/world/sectors/bakery/corridor.ts'

const VILLAGE = { x: 36.8, z: 86.8, R: 25.5 }
const tc = { s: 0, d: 0 }
/** Every post (POI-local x, z, collider radius): the plates', the gateposts and the signpost. */
const POSTS: [string, number, number, number][] = [
  ...PLOTS.map((p): [string, number, number, number] => [`plate ${p.id}`, p.plate[0], p.plate[1], 0.12]),
  ...GATEPOSTS.map(([x, z], i): [string, number, number, number] => [`gatepost ${i}`, x, z, 0.3]),
  ['signpost', TENT_SIGNPOST[0], TENT_SIGNPOST[1], 0.1],
]
const L = makeLayout()
const parts = (on: boolean) => {
  LANE_GATE.on = on
  const p = placedParts(L)
  LANE_GATE.on = null
  return p
}
const OFF = parts(false)
const ON = parts(true)

test('every post keeps 6 m off the rail and out of its reserves, the river, the village and the boards', () => {
  for (const [id, x, z, r] of POSTS) {
    const [wx, wz] = poiToWorld(x, z)
    trackCoords(wx, wz, tc)
    assert.ok(Math.abs(tc.d) >= 6 + r, `${id} is ${Math.abs(tc.d).toFixed(2)} m from the rail`)
    assert.ok(!railBlocked(wx, wz, r), `${id} in a rail reserve`)
    if (riverAt(wx, wz)) assert.ok(RQ.d > RQ.w + 1, `${id} by the river`)
    assert.ok(Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > VILLAGE.R + 1.5, `${id} in the village`)
    for (const p of PLOTS) {
      const h = PLOT_BOARD / 2 + r
      assert.ok(Math.abs(x - p.x) >= h || Math.abs(z - p.z) >= h, `${id} on ${p.id}'s board`)
    }
    // off the path (±2.6) and its gumdrop borders
    assert.ok(Math.abs(x) - r > 3.4, `${id} on the path`)
  }
  // the village junction (+X, z 80–88) stays open
  for (const [id, x, z] of POSTS) assert.ok(!(x > 0 && z > 80 && z < 88), `${id} in the junction`)
})

test('every path lamp keeps 1.5 m from every post, and the lamps are the same with the lane as without', () => {
  assert.deepEqual(ON.lamps, OFF.lamps)
  for (const lamp of ON.lamps)
    for (const [wx, wz] of LANE_POSTS) assert.ok(Math.hypot(lamp.x - wx, lamp.z - wz) >= 1.5, `a lamp ${Math.hypot(lamp.x - wx, lamp.z - wz).toFixed(2)} m from a post`)
})

test('boards stand level on their highest ground, 3 cm up, with the ground under each within 0.8 m', () => {
  const levels = boardLevels(groundHeight)
  PLOTS.forEach((p, i) => {
    const { top, low } = levels[i]
    for (let a = -3.5; a <= 3.5; a += 0.5)
      for (let b = -3.5; b <= 3.5; b += 0.5) {
        const g = groundHeight(...poiToWorld(p.x + a, p.z + b))
        // the 9 samples are corners, edges and centre: between them the ground may rise a little
        assert.ok(g <= top - BOARD_LIFT + 0.12, `${p.id}: ground ${(g - top).toFixed(2)} m over the board`)
        assert.ok(g >= low - SKIRT_DROP + 0.05, `${p.id}: the skirt doesn't reach the ground`)
      }
    assert.ok(top - low <= 0.8 + BOARD_LIFT, `${p.id}: ${(top - low).toFixed(2)} m of fall under the board`)
  })
})

test('the dressing builds sound geometry, a collider per post and skirt, and the words in front of their cookies', () => {
  const levels = boardLevels(groundHeight)
  const originY = groundHeight(...poiToWorld(0, 0))
  const art = buildLaneArt({
    levels,
    plateGround: plateGrounds(groundHeight),
    groundAt: (x, z) => groundHeight(...poiToWorld(x, z)),
    originY,
    signCell: 7,
    signpostCell: 8,
  })
  const pos = art.solid.getAttribute('position')
  for (let i = 0; i < pos.count; i++) assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), 'a finite vertex')
  assert.ok(art.glow, 'the lanterns glow')
  assert.ok(pos.count / 3 < 40_000, `${pos.count / 3} triangles`)
  // skirts (one per plot with any fall), plate posts and plates (two each), gateposts (2), the signpost (1)
  assert.ok(art.colliders.length >= PLOTS.length * 2 + 3)
  for (const c of art.colliders) assert.ok(Object.values(c).every((v) => typeof v !== 'number' || Number.isFinite(v)))
  assert.equal(art.frames.length, PLOTS.length + 4, 'a frame per plate, and both faces of both signs')
  PLOTS.forEach((p, i) => {
    const f = art.frames[i]
    assert.equal(f.cell, i)
    // the plate's words face the path and lean toward the tree
    const toPath = -Math.sign(p.x)
    assert.ok(f.n[0] * toPath > 0.8, `${p.id}'s plate faces the path`)
    assert.ok(f.n[2] > 0.2, `${p.id}'s plate turns toward the tree`)
    assert.ok(Math.abs(art.boardY[i] - (levels[i].top - originY)) < 1e-9)
    const skirt = art.colliders.find((c) => c.kind === 'cyl' && Math.abs(c.x - p.x) < 1e-9 && Math.abs(c.z - p.z) < 1e-9)
    if (skirt && skirt.kind === 'cyl') assert.ok(Math.abs(skirt.y + skirt.hh - (levels[i].top - originY - BOARD_T)) < 1e-9, 'the skirt meets the board')
  })
  const q = textQuads(art.frames, () => [0, 0, 1, 1])
  assert.equal(q.getIndex()?.count, art.frames.length * 6)
})

test('with the flag on nothing of the sector stands on the lane; the sector is otherwise the flag-off one', () => {
  assert.equal(OFF.lane, null, 'with the flag off the lane pass does nothing')
  // the gate follows the flag, and the test loader builds as the live sites do, with every flag off
  assert.equal(featureOn('gingerbread'), false)
  assert.equal(placedParts(L).lane, null)
  assert.ok(ON.lane && ON.lane.items > 0 && ON.lane.shapes > 0, 'with it on, it takes the lane ground')
  const key = (n: string, it: { x: number; z: number; s?: number }) => `${n}:${it.x}:${it.z}:${it.s ?? 1}`
  const off = new Set(OFF.fam.flatMap(({ name, items }) => items.map((it) => key(name, it))))
  let left = 0
  for (const { name, prop, items } of ON.fam) {
    const box = propBox(prop)
    for (const it of items) {
      assert.ok(off.has(key(name, it)), `${name} at (${it.x}, ${it.z}) appeared with the flag on`)
      if (!box) continue
      const b = instanceXZ(it, box)
      if (onLane(b[0], b[1], b[2], b[3])) left++
    }
  }
  assert.equal(left, 0, 'instances on the lane with the flag on')
  const offShapes = new Set(OFF.shapes.map((c) => JSON.stringify(c)))
  for (const c of ON.shapes) assert.ok(offShapes.has(JSON.stringify(c)), 'a collider appeared with the flag on')
  for (const c of ON.shapes) {
    const [x, z] = worldToPoi(c.x, c.z)
    for (const p of PLOTS) {
      const r = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
      assert.ok(Math.abs(x - p.x) >= PLOT_BOARD / 2 + r || Math.abs(z - p.z) >= PLOT_BOARD / 2 + r, `a collider on ${p.id}`)
    }
  }
  assert.equal(OFF.fam.reduce((a, f) => a + f.items.length, 0) - ON.fam.reduce((a, f) => a + f.items.length, 0), ON.lane!.items)
  assert.equal(OFF.shapes.length - ON.shapes.length, ON.lane!.shapes)
})

test('with the flag on nothing of the sector stands by a name plate, and a pinwheel\'s head goes with its stick', () => {
  // the two path pinwheels by L4's and R2's plates (0.9 and 1.16 m) stood between the path and the plate
  // an instance whose box comes within a plate's reach (the lane pass tests a padded box, widened into the POI frame:
  // never farther from the plate than this one)
  const plates = PLOTS.map((p) => [p.id, ...poiToWorld(p.plate[0], p.plate[1])] as const)
  const by = (fam: typeof ON.fam) => {
    const near: string[] = []
    for (const { name, prop, items } of fam) {
      const box = propBox(prop)
      if (!box) continue
      for (const it of items) {
        const [x0, z0, x1, z1] = instanceXZ(it, box)
        for (const [id, wx, wz] of plates) {
          const d = Math.hypot(Math.min(Math.max(wx, x0), x1) - wx, Math.min(Math.max(wz, z0), z1) - wz)
          if (d < PLATE_REACH) near.push(`${name} by ${id}`)
        }
      }
    }
    return near
  }
  assert.ok(by(OFF.fam).includes('pinSticks by L4') && by(OFF.fam).includes('pinSticks by R2'), 'the flag-off sector has them')
  assert.deepEqual(by(ON.fam), [], 'by a plate with the flag on')
  // each head spins where its stick stands: all eight with the flag off, the six left with it on
  const sticks = (fam: typeof ON.fam) => fam.find((e) => e.name === 'pinSticks')!.items.map((it) => `${it.x},${it.z}`)
  assert.deepEqual(OFF.pinwheels, L.critters.pinwheels, 'the flag-off sector keeps every head')
  assert.deepEqual(ON.pinwheels.map((p) => `${p.x},${p.z}`).sort(), sticks(ON.fam).sort(), 'a head without its stick, or a stick without its head')
  assert.equal(ON.pinwheels.length, L.critters.pinwheels.length - 2)
})

test('"Show on the lane" stands you on the path by the plate, in its prompt\'s reach, facing the house, clear of the sector', () => {
  for (const p of PLOTS) {
    const st = plateStand(p)
    assert.ok(Math.abs(st.x) <= 2.8 + 1e-9, `${p.id}: on the path (its icing border at most)`)
    assert.ok(Math.hypot(st.x - p.plate[0], st.z - p.plate[1]) <= 1.6 - 0.15, `${p.id}: in the plate's reach`)
    // facing (−sin, −cos) points at the house
    const fx = -Math.sin(st.yaw)
    const fz = -Math.cos(st.yaw)
    const dx = p.x - st.x
    const dz = p.z - st.z
    assert.ok((fx * dx + fz * dz) / Math.hypot(dx, dz) > 0.999, `${p.id}: facing the house`)
    const [wx, wz] = poiToWorld(st.x, st.z)
    for (const c of ON.shapes) {
      const r = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
      assert.ok(Math.hypot(c.x - wx, c.z - wz) - r >= 0.4, `${p.id}: a collider by the stand spot`)
    }
  }
})
