/**
 * The Decorating Tent at the bakery (gingerbread.md §4.1, build-gingerbread change 2): its art is sound and stays
 * inside the rectangle poi.ts keeps clear, nothing of the sector or the POI stands in it, the stations sit on the table,
 * and the plaza fence leaves the side gate open to it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type * as THREE from 'three'
import { buildTent, buildWallKit, POLES, tentColliders } from '../../src/features/gingerbread/tent'
import { STATIONS, TABLE_TOP, TENT, TENT_CLEAR, TURNTABLE_TOP, worldToPoi } from '../../src/features/gingerbread/plots'
import { makeLayout } from '../../src/world/sectors/bakery/layout'
import { placedParts } from '../../src/world/sectors/BakerySector'
import { colliders, garden, PLAZA, TENT_GATE } from '../../src/world/sectors/bakery/poi'

// the POI as it is built with the gingerbread feature on (the test loader has every flag off; flag-off.test.ts pins that)
TENT_GATE.on = true

/** The tent's drawn footprint: the poles' rectangle and the valance's overhang. */
const FOOT = { x0: TENT.x0 - 0.15, x1: TENT.x1 + 0.15, z0: TENT.z0 - 0.15, z1: TENT.z1 + 0.15 }
const inside = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, pad = 0) =>
  x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad

function sound(name: string, g: THREE.BufferGeometry) {
  const p = g.getAttribute('position').array
  const n = g.getAttribute('normal').array
  const c = g.getAttribute('color').array
  assert.ok(p.length > 0 && p.length % 9 === 0, `${name}: whole triangles`)
  for (const a of [p, n, c]) assert.ok(a.every(Number.isFinite), `${name}: finite`)
  let flipped = 0
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2]
    const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2]
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx
    const sx = n[i] + n[i + 3] + n[i + 6], sy = n[i + 1] + n[i + 4] + n[i + 7], sz = n[i + 2] + n[i + 5] + n[i + 8]
    if (gx * sx + gy * sy + gz * sz < 0) flipped++
  }
  assert.equal(flipped, 0, `${name}: every triangle winds the way its normals face`)
}

test('the tent and the wall kit build sound geometry, all inside the rectangle the bakery keeps clear', () => {
  const t = buildTent()
  sound('solid', t.solid)
  sound('glow', t.glow)
  sound('kit', buildWallKit())
  for (const [name, g] of [['solid', t.solid], ['glow', t.glow]] as const) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      assert.ok(inside(p.getX(i), p.getZ(i), FOOT), `${name} vertex ${i} at ${p.getX(i)}, ${p.getZ(i)} is off the tent`)
      assert.ok(p.getY(i) > -0.05 && p.getY(i) < 6, `${name} vertex ${i} height ${p.getY(i)}`)
    }
  }
  assert.ok(inside(FOOT.x0, FOOT.z0, TENT_CLEAR) && inside(FOOT.x1, FOOT.z1, TENT_CLEAR), 'the footprint is inside TENT_CLEAR')
  const shapes = tentColliders()
  assert.equal(shapes.length, 10, 'six poles, the table, the shelves, the lectern and the cake stand')
  for (const s of shapes) assert.ok(inside(s.x, s.z, FOOT), `collider ${s.kind} at ${s.x}, ${s.z}`)
  for (const [x, z] of POLES) assert.ok(shapes.some((s) => s.kind === 'cyl' && Math.hypot(s.x - x, s.z - z) < 1e-6), `pole ${x}, ${z}`)
  // the turntables stand on the table, under the canopy
  assert.ok(TURNTABLE_TOP > TABLE_TOP)
  for (const st of STATIONS) assert.ok(inside(st.x, st.z, TENT), `station ${st.x}, ${st.z}`)
})

test('nothing of the sector or the POI stands in the tent; the nearest, the green cane, leaves a gap', () => {
  const P = placedParts(makeLayout())
  let n = 0
  for (const f of P.fam)
    for (const it of f.items) {
      n++
      const [x, z] = worldToPoi(it.x, it.z)
      assert.ok(!inside(x, z, FOOT, 1), `${f.name} at POI ${x.toFixed(2)}, ${z.toFixed(2)}`)
    }
  assert.ok(n > 5000, `${n} sector items`)
  for (const s of P.shapes) {
    const [x, z] = worldToPoi(s.x, s.z)
    assert.ok(!inside(x, z, FOOT, 1), `sector collider at POI ${x.toFixed(2)}, ${z.toFixed(2)}`)
  }
  const g = garden()
  for (const prop of [g.candy, g.soft])
    for (const geo of [prop.solid, prop.glow]) {
      if (!geo) continue
      const p = geo.getAttribute('position')
      for (let i = 0; i < p.count; i++) assert.ok(!inside(p.getX(i), p.getZ(i), FOOT), `garden vertex at ${p.getX(i)}, ${p.getZ(i)}`)
    }
  // the POI's colliders: none on the tent; the nearest, the giant cane at its corner, keeps clear of the corner pole
  let nearest = Infinity
  for (const s of colliders()) {
    for (const t of tentColliders()) {
      if (t.kind !== 'cyl') continue
      const gap = outline(s, t.x, t.z) - t.r
      nearest = Math.min(nearest, gap)
      assert.ok(gap > 0.3, `POI ${s.kind} at ${s.x}, ${s.z} is ${gap.toFixed(2)} m from the pole at ${t.x}, ${t.z}`)
    }
    assert.ok(!inside(s.x, s.z, FOOT), `POI ${s.kind} at ${s.x}, ${s.z} is on the tent`)
  }
  assert.ok(nearest < 0.5, `the cane at the corner is the nearest, ${nearest.toFixed(2)} m`)
})

/** Distance in XZ from a point to a collider's outline: a circle, or a box turned by ry as three.js turns rotation.y. */
function outline(s: ReturnType<typeof colliders>[number], px: number, pz: number) {
  if (s.kind !== 'box') return Math.hypot(px - s.x, pz - s.z) - s.r
  const dx = px - s.x, dz = pz - s.z, c = Math.cos(s.ry ?? 0), n = Math.sin(s.ry ?? 0)
  const lx = dx * c - dz * n, lz = dx * n + dz * c
  return Math.hypot(Math.max(Math.abs(lx) - s.hx, 0), Math.max(Math.abs(lz) - s.hz, 0))
}

test('the plaza fence stops at 38° and leaves the side gate and the path in open', () => {
  const ring = colliders().filter((s) => {
    const d = Math.hypot(s.x - PLAZA.x, s.z - PLAZA.z)
    return s.kind === 'box' && d > 10.2 && d < 11.8
  })
  const deg = (s: { x: number; z: number }) => (Math.atan2(s.z - PLAZA.z, s.x - PLAZA.x) * 180) / Math.PI
  const inGate = ring.filter((s) => deg(s) > 40 && deg(s) < 106)
  assert.deepEqual(inGate.map((s) => [s.x, s.z]), [], 'no fence box between 40° and 106°')
  assert.ok(ring.some((s) => deg(s) > 20 && deg(s) < 38), 'the fence still runs up to the gate')
  assert.ok(ring.some((s) => deg(s) > 108 && deg(s) < 160), 'and on past the path in')
})
