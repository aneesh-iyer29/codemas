/**
 * The railway corridor through the mill sector (src/world/sectors/mill/layout.ts section 13, corridor.ts): measured
 * the way `__codemas.rail.conflicts(6)` measures (an instance by its geometry's box under its own matrix, a collider
 * by its xz extent, a decal by every vertex in its buffer), nothing the sector's layout places stands within 6 m of
 * the centreline or in a halt's reserve, and the pass takes out only what stood there. build-sled.md item 4 and
 * verification 7; train.md §4.3 and §4.8.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BUILD, familyBoxes } from '../../src/world/sectors/mill/families'
import { buildLayout, FAMILIES, type Family, type Layout } from '../../src/world/sectors/mill/layout'
import { ridgeGeometry } from '../../src/world/sectors/mill/props'
import type { Item, Prop } from '../../src/world/sectors/scatter'
import { railBlocked, trackCoords } from '../../src/world/rail/route'

const props = Object.fromEntries(FAMILIES.map((f) => [f, BUILD[f]()])) as Record<Family, Prop>
const strip = ridgeGeometry()
const boxes = familyBoxes(props, strip)
const plain = buildLayout()
const railed = buildLayout(boxes)

const tc = { s: 0, d: 0 }
const dOf = (x: number, z: number) => (trackCoords(x, z, tc), tc.d)
const theta = (x: number, z: number) => ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360
// the survey's band and its box test: 3 × 3 samples, 0 when the box straddles the line
const BAND_LO = 170, BAND_HI = 340
function boxD(x0: number, z0: number, x1: number, z1: number): number {
  let best = Infinity, sign = 0, mixed = false
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      const d = dOf(x0 + ((x1 - x0) * i) / 2, z0 + ((z1 - z0) * j) / 2)
      const sg = Math.sign(d)
      if (sign && sg && sg !== sign) mixed = true
      if (sg) sign = sg
      if (Math.abs(d) < Math.abs(best)) best = d
    }
  return mixed ? 0 : best
}

const o = new THREE.Object3D()
const bb = new THREE.Box3()
function worldBox(it: Item, box: THREE.Box3): THREE.Box3 {
  o.position.set(it.x, it.y, it.z)
  o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1
  o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
  o.updateMatrix()
  return bb.copy(box).applyMatrix4(o.matrix)
}

function conflicts(L: Layout): string[] {
  const hits: string[] = []
  for (const f of FAMILIES) {
    const box = boxes[f]
    if (!box) continue
    for (const it of L.items[f]) {
      const b = worldBox(it, box)
      const r0 = Math.hypot(b.min.x, b.min.z), r1 = Math.hypot(b.max.x, b.max.z)
      if (Math.max(r0, r1) < BAND_LO - 10 || Math.min(r0, r1) > BAND_HI + 10) continue
      const d = boxD(b.min.x, b.min.z, b.max.x, b.max.z)
      let zone = Math.abs(d) < 6 ? 'line' : ''
      for (let i = 0; i <= 2 && !zone; i++)
        for (let j = 0; j <= 2 && !zone; j++)
          if (railBlocked(b.min.x + ((b.max.x - b.min.x) * i) / 2, b.min.z + ((b.max.z - b.min.z) * j) / 2, 0)) zone = 'halt'
      if (zone) hits.push(`${f} (${zone}) θ ${theta(it.x, it.z).toFixed(1)} d ${d.toFixed(1)}`)
    }
  }
  for (const sh of L.shapes) {
    const ext = sh.kind === 'box' ? Math.hypot(sh.hx, sh.hz) : sh.r
    const r = Math.hypot(sh.x, sh.z)
    if (r + ext < BAND_LO || r - ext > BAND_HI) continue
    const d = Math.max(0, Math.abs(dOf(sh.x, sh.z)) - ext)
    if (d < 6 || railBlocked(sh.x, sh.z, ext)) hits.push(`collider ${sh.kind} θ ${theta(sh.x, sh.z).toFixed(1)} d ${d.toFixed(1)}`)
  }
  for (const [name, g] of [['ice', L.ice], ['ruts', L.ruts]] as const) {
    const pos = g.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z)
      if (r < BAND_LO || r > BAND_HI) continue
      if (Math.abs(dOf(x, z)) < 6 || railBlocked(x, z, 0)) {
        hits.push(`${name} vertex θ ${theta(x, z).toFixed(1)} d ${dOf(x, z).toFixed(2)}`)
        break
      }
    }
  }
  return hits
}

test('the layout as drawn leaves the corridor and the halt clear', () => {
  assert.deepEqual(conflicts(railed), [])
})

test('without the pass the corridor would not be clear (the test can see a conflict)', () => {
  assert.ok(conflicts(plain).length > 50)
})

const key = (it: Item) => `${it.x.toFixed(3)},${it.z.toFixed(3)}`
const MOVED: readonly Family[] = ['oakA', 'oakB', 'oakC', 'beehive']

test('the pass takes out only what stood near the line, or where a moved tree now stands', () => {
  const trees = MOVED.slice(0, 3).flatMap((f) => railed.items[f])
  for (const f of FAMILIES) {
    if (MOVED.includes(f)) continue
    const kept = new Set(railed.items[f].map(key))
    for (const it of plain.items[f]) {
      if (kept.has(key(it))) continue
      const near = Math.abs(dOf(it.x, it.z)) < 14 || railBlocked(it.x, it.z, 2)
      const underTree = trees.some((t) => Math.hypot(t.x - it.x, t.z - it.z) < 2)
      assert.ok(near || underTree, `${f} at θ ${theta(it.x, it.z).toFixed(1)} d ${dOf(it.x, it.z).toFixed(1)} went`)
    }
  }
})

test('it adds only field gates, the moved oak and the moved hives', () => {
  for (const f of FAMILIES) {
    const had = new Set(plain.items[f].map(key))
    const added = railed.items[f].filter((it) => !had.has(key(it)))
    if (!added.length) continue
    assert.ok(f === 'gate' || MOVED.includes(f), `${added.length} new ${f}`)
  }
  assert.ok(railed.items.gate.length > plain.items.gate.length, 'the hedge that crosses the line ends in a gate')
})

test('every tree and hive the pass moved keeps its count', () => {
  for (const f of MOVED) assert.equal(railed.items[f].length, plain.items[f].length, f)
})
