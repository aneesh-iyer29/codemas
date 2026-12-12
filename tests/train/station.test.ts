/**
 * The station sector round Codemas Central (src/world/sectors/station/layout.ts; build-central.md item 9, train.md
 * §4.6). Measured the way `__codemas.rail.conflicts(6)` measures (an instance by its family's box under its own matrix,
 * 3 × 3 samples over its xz extent; a collider by its centre and its reach), nothing the layout places stands within
 * 6 m of the centreline, in a halt's reserve or in Central's footprint, and the pass round Central takes out only what
 * stood there (and the crows on the telegraph spans it cut). The sector's colliders keep to MASTER's budget (450 a sector) and its rule 8 (none for clutter under
 * about 1 m), and every fence and snow-fence panel still stands inside a box. The baked meshes (the turntable pit's rim
 * is the one explained hit, train.md §4.6) are surveyed in the app.
 */
import '../../src/world/shape.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { groundHeight } from '../../src/world/shape.ts'
import { familyBoxes } from '../../src/world/sectors/station/families.ts'
import { buildLayout, type Fam, type Layout } from '../../src/world/sectors/station/layout.ts'
import type { Item, Shape } from '../../src/world/sectors/scatter.tsx'
import { railBlocked, trackCoords } from '../../src/world/rail/route.ts'
import { toUV } from '../../src/features/train/central/frame.ts'

const boxes = familyBoxes()
const plain = buildLayout()
const cleared = buildLayout(boxes)

const tc = { s: 0, d: 0 }
/** the survey's instance test: any of the 3 × 3 samples in a keep-out or Central's footprint, the nearest within 6 m of the centreline, or the samples on both sides of it */
function boxIn(x0: number, z0: number, x1: number, z1: number) {
  let best = Infinity, sign = 0
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      const x = x0 + ((x1 - x0) * i) / 2, z = z0 + ((z1 - z0) * j) / 2
      if (railBlocked(x, z, 0)) return true
      trackCoords(x, z, tc)
      const sg = Math.sign(tc.d)
      if (sign && sg && sg !== sign) return true
      if (sg) sign = sg
      best = Math.min(best, Math.abs(tc.d))
    }
  return best < 6
}
/** the survey's collider test: its reach (a box's half-diagonal) from its centre within 6 m of the centreline, or into a keep-out */
function colliderIn(c: Shape) {
  const ext = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
  trackCoords(c.x, c.z, tc)
  return Math.abs(tc.d) - ext < 6 || railBlocked(c.x, c.z, ext)
}

const o = new THREE.Object3D()
const bb = new THREE.Box3()
function itemIn(fam: Fam, it: Item) {
  const box = boxes[fam]
  if (!box) return false
  o.position.set(it.x, it.y, it.z)
  o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1
  o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
  o.updateMatrix()
  bb.copy(box).applyMatrix4(o.matrix)
  return boxIn(bb.min.x, bb.min.z, bb.max.x, bb.max.z)
}
const where = (x: number, z: number) => {
  const { u, v } = toUV(x, z)
  return `u ${u.toFixed(1)} v ${v.toFixed(1)}`
}
function hits(L: Layout) {
  const out: string[] = []
  for (const [fam, list] of Object.entries(L.items) as [Fam, Item[]][]) for (const it of list) if (itemIn(fam, it)) out.push(`${fam} at ${where(it.x, it.z)}`)
  for (const c of L.colliders) if (colliderIn(c)) out.push(`${c.kind} collider at ${where(c.x, c.z)}`)
  return out
}

test('nothing the station layout places reaches near the line, into a halt or into Central’s footprint', () => {
  assert.deepEqual(hits(cleared), [])
})

test('without the pass it would (the test can see a conflict)', () => {
  assert.ok(hits(plain).length > 50, `${hits(plain).length} hits`)
})

/** How far a point is from the nearest vertex of a layout's telegraph wires. */
function fromWire(L: Layout, it: Item) {
  const a = L.wires.attributes.position.array
  let best = Infinity
  for (let i = 0; i < a.length; i += 3) best = Math.min(best, Math.hypot(a[i] - it.x, a[i + 1] - it.y, a[i + 2] - it.z))
  return best
}

test('the pass takes out only what reached in and the crows on the spans it cut, and adds nothing', () => {
  const key = (it: Item) => JSON.stringify(it)
  // a crow whose span was cut: on a wire as laid without the pass, and none left near it
  const perchGone = (it: Item) => fromWire(plain, it) < 1.5 && fromWire(cleared, it) > 3
  for (const [fam, list] of Object.entries(plain.items) as [Fam, Item[]][]) {
    const kept = new Set(cleared.items[fam].map(key))
    for (const it of list) if (!kept.has(key(it))) assert.ok(itemIn(fam, it) || (fam === 'crow' && perchGone(it)), `${fam} at ${where(it.x, it.z)} went, though it stood clear`)
    const had = new Set(list.map(key))
    for (const it of cleared.items[fam]) assert.ok(had.has(key(it)), `${fam} at ${where(it.x, it.z)} is new`)
  }
})

test('sector 5 keeps to MASTER’s 450 colliders (Central’s 110 are its own line)', () => {
  assert.ok(cleared.colliders.length <= 450, `${cleared.colliders.length} colliders`)
})

test('no clutter under about 1 m is solid: drums, churns, fallen logs, sleeper and rail stacks, low crates, small stones', () => {
  const at = (it: Item) => cleared.colliders.filter((c) => Math.hypot(c.x - it.x, c.z - it.z) < 0.05)
  for (const fam of ['barrel', 'churn', 'fallenLog', 'sleeperStack', 'railStack'] as const)
    for (const it of cleared.items[fam]) assert.deepEqual(at(it), [], `the ${fam} at ${where(it.x, it.z)} has a collider`)
  for (const it of cleared.items.crate) {
    const top = it.y + 0.96 * (it.s ?? 1) - groundHeight(it.x, it.z)
    if (top < 1) assert.deepEqual(at(it), [], `the crate at ${where(it.x, it.z)} (top ${top.toFixed(2)}) has a collider`)
  }
  for (const c of cleared.colliders) if (c.kind === 'ball') assert.ok(c.y + c.r - groundHeight(c.x, c.z) > 0.99, `a stone's ball at ${where(c.x, c.z)} tops ${(c.y + c.r - groundHeight(c.x, c.z)).toFixed(2)}`)
})

test('every fence panel and every snow-fence panel stands inside a box', () => {
  const inBox = (x: number, z: number, y: number, pad: number) =>
    cleared.colliders.some((c) => {
      if (c.kind !== 'box') return false
      const co = Math.cos(c.ry ?? 0), si = Math.sin(c.ry ?? 0), dx = x - c.x, dz = z - c.z
      return Math.abs(dx * co - dz * si) <= c.hx + pad && Math.abs(dx * si + dz * co) <= c.hz + pad && y >= c.y - c.hy - 0.1 && y <= c.y + c.hy
    })
  for (const it of cleared.items.fence) assert.ok(inBox(it.x, it.z, it.y + 0.6, 0.02), `the fence panel at ${where(it.x, it.z)} has no box`)
  for (const it of cleared.items.snowFence) {
    const co = Math.cos(it.ry ?? 0), si = Math.sin(it.ry ?? 0)
    for (const [lx, lz] of [[-1.55, -0.12], [1.55, -0.12], [-1.55, 0.12], [1.55, 0.12]])
      assert.ok(inBox(it.x + lx * co + lz * si, it.z - lx * si + lz * co, it.y + 0.7, 0.01), `the snow-fence panel at ${where(it.x, it.z)} reaches out of its box`)
  }
})
