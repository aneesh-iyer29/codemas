/**
 * The railway's corridor through the bakery sector (build-gingerbread item 12; train.md §4.3 and §4.8): measured the
 * way `__codemas.rail.conflicts(6)` measures (an instance by its geometry's box under its own matrix at nine points, a
 * collider by its xz extent, a mesh by every vertex), nothing the sector draws stands within 6 m of the centreline or
 * in the Gingerbread Lane halt's reserve: the instanced families, the path lamps, the colliders, the gumball machine,
 * the caramel path and the bakery's garden of candies (with the Decorating Tent and without). The pass
 * (src/world/sectors/bakery/corridor.ts, run by BakerySector's `placedParts`) takes out only what stood there, with the
 * colliders it owns. The lamp that stood on the line moved in to the first clear place, and the gumball machine moved
 * out onto ground the rail left as it was.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { GUMBALL_OUT, HOUR, LAMP_RHO, makeLayout } from '../../src/world/sectors/bakery/layout'
import { PLOTS, poiToWorld } from '../../src/features/gingerbread/plots'
import { polar } from '../../src/world/sectors/frame'
import { caramelPath, placedParts } from '../../src/world/sectors/BakerySector'
import { clearCorridor, instanceClear, propBox, SOFT } from '../../src/world/sectors/bakery/corridor'
import * as LM from '../../src/world/sectors/bakery/landmarks'
import { garden, TENT_GATE } from '../../src/world/sectors/bakery/poi'
import { bxz, GUMBALL, POI_SITE } from '../../src/world/sectors/biomes/bakery'
import { railBlocked, trackCoords } from '../../src/world/rail/route'
import { railClear, shapeClear } from '../../src/world/rail/clear'
import { baseHeight, groundHeight } from '../../src/world/shape'
import type { Item, Shape } from '../../src/world/sectors/scatter'

const L = makeLayout()
const P = placedParts(L)
/** The bakery's garden as the live sites build it (the gingerbread flag off), then as it is with the tent (on). */
const gardens = () =>
  [false, true].map((on) => {
    TENT_GATE.on = on
    const g = garden()
    TENT_GATE.on = null
    return g
  })
const tc = { s: 0, d: 0 }
const dOf = (x: number, z: number) => (trackCoords(x, z, tc), tc.d)
const theta = (x: number, z: number) => (((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360).toFixed(1)
const BAND_LO = 170, BAND_HI = 340

/** The survey's instance test: its box's nine points, 0 when the box straddles the line; a reserve at any of them. */
function boxHit(x0: number, z0: number, x1: number, z1: number): string | null {
  let best = Infinity, sign = 0, mixed = false, blocked = false
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      const x = x0 + ((x1 - x0) * i) / 2, z = z0 + ((z1 - z0) * j) / 2, d = dOf(x, z), sg = Math.sign(d)
      if (sign && sg && sg !== sign) mixed = true
      if (sg) sign = sg
      if (Math.abs(d) < Math.abs(best)) best = d
      if (railBlocked(x, z, 0)) blocked = true
    }
  const d = mixed ? 0 : best
  return Math.abs(d) < 6 ? `line d ${d.toFixed(1)}` : blocked ? 'reserve' : null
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
/** Hits of a mesh's vertices under a matrix. */
function meshHits(name: string, geo: THREE.BufferGeometry, m: THREE.Matrix4, out: string[]) {
  const p = geo.attributes.position, v = new THREE.Vector3()
  let worst: string | null = null, wd = Infinity
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m)
    const r = Math.hypot(v.x, v.z)
    if (r < BAND_LO || r > BAND_HI) continue
    const d = dOf(v.x, v.z)
    if ((Math.abs(d) < 6 || railBlocked(v.x, v.z, 0)) && Math.abs(d) < wd) (wd = Math.abs(d)), (worst = `${name} θ ${theta(v.x, v.z)} d ${d.toFixed(2)}`)
  }
  if (worst) out.push(worst)
}
const gumballMatrix = new THREE.Matrix4().compose(
  new THREE.Vector3(L.gumball.x, L.gumball.y, L.gumball.z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0, L.gumball.ry, 0)),
  new THREE.Vector3(1, 1, 1),
)
const poiYaw = Math.atan2(-POI_SITE.x, -POI_SITE.z)
const poiMatrix = new THREE.Matrix4().compose(
  new THREE.Vector3(POI_SITE.x, groundHeight(POI_SITE.x, POI_SITE.z), POI_SITE.z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0, poiYaw, 0)),
  new THREE.Vector3(1, 1, 1),
)

test('nothing the bakery sector draws stands within 6 m of the line or in the halt’s reserve', () => {
  const hits: string[] = []
  for (const { name, prop, items } of [...P.fam, { name: 'lamps', prop: P.lamp, items: P.lamps }]) {
    const box = propBox(prop)
    if (!box) continue
    for (const it of items) {
      const b = worldBox(it, box)
      const h = boxHit(b.min.x, b.min.z, b.max.x, b.max.z)
      if (h) hits.push(`${name} θ ${theta(it.x, it.z)} ${h}`)
    }
  }
  for (const c of P.shapes) {
    const ext = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
    if (Math.abs(dOf(c.x, c.z)) - ext < 6 || railBlocked(c.x, c.z, ext)) hits.push(`collider ${c.kind} θ ${theta(c.x, c.z)} d ${dOf(c.x, c.z).toFixed(1)}`)
  }
  const gm = LM.gumballMachine()
  meshHits('gumballMachine', gm.base.solid!, gumballMatrix, hits)
  meshHits('gumballs', gm.balls.solid!, gumballMatrix, hits)
  meshHits('gumballGlobe', new THREE.SphereGeometry(LM.GUMBALL_GLOBE.r, 32, 16).translate(0, LM.GUMBALL_GLOBE.y, 0), gumballMatrix, hits)
  for (const g of caramelPath(L)) meshHits('caramelPath', g, new THREE.Matrix4(), hits)
  for (const [i, gd] of gardens().entries()) {
    meshHits(`garden-candy${i ? ' (tent)' : ''}`, gd.candy.solid!, poiMatrix, hits)
    meshHits(`garden-soft${i ? ' (tent)' : ''}`, gd.soft.solid!, poiMatrix, hits)
  }
  assert.deepEqual(hits, [])
})

test('the corridor pass takes out only what stood in the corridor, with the colliders it owns', () => {
  // every kept list is the layout's own in order, less what went; what went stood in the corridor (or owned a
  // collider there), all of it near the line
  let gone = 0
  for (const { name, prop, items } of [...P.fam, { name: 'lamps', prop: P.lamp, items: P.lamps }]) {
    let all = [...(L.items[name] ?? [])]
    if (name === 'lamps') all = L.lamps
    if (name === 'gumdropsBig') all = all.concat(L.items.giantGumdrops ?? [], L.stones)
    else if (name === 'cupcakes') all = all.concat(L.items.giantCupcakes ?? [])
    else if (name === 'crystals') all = all.concat(L.items.giantCrystals ?? [])
    else if (name === 'cookieBitten') continue
    const kept = new Set(items)
    assert.ok(items.every((it, i) => i === 0 || all.indexOf(it) > all.indexOf(items[i - 1])), `${name} keeps its order`)
    const box = propBox(prop)!
    for (const it of all) {
      if (kept.has(it)) continue
      gone++
      const b = worldBox(it, box)
      const near = Math.min(...[b.min.x, b.max.x].flatMap((x) => [b.min.z, b.max.z].map((z) => Math.abs(dOf(x, z)))))
      assert.ok(near < 12 || !instanceClear(it, box), `${name} θ ${theta(it.x, it.z)} went from ${near.toFixed(1)} m off the line`)
    }
  }
  assert.equal(gone, P.removed.items, 'the families account for every item the pass took out')
  // the survey counted 135 instances before (of its 152 sector-10 hits); the pass's 0.15 m over each box takes a couple more
  assert.ok(gone >= 130 && gone <= 145, `${gone} items went`)
  // a collider that went either fails the survey's test or belongs to an instance that went
  const keptShapes = new Set(P.shapes)
  const all = [...L.shapes]
  const goneShapes = all.filter((c) => !keptShapes.has(c))
  for (const c of goneShapes) assert.ok(!shapeClear(c) || Math.abs(dOf(c.x, c.z)) < 12, `collider at θ ${theta(c.x, c.z)}`)
  // a box of nobody's cut into pieces: every piece clears the corridor, and together they're the whole box
  type Box = Extract<Shape, { kind: 'box' }>
  const pieces = P.shapes.filter((c): c is Box => c.kind === 'box' && !all.includes(c))
  const of = (c: Shape) => (c.kind === 'box' ? pieces.filter((p) => p.y === c.y && p.hy === c.hy && p.ry === c.ry && (p.hx === c.hx || p.hz === c.hz)) : [])
  const cut = goneShapes.filter((c) => of(c).length)
  assert.equal(P.removed.cut, cut.length)
  assert.equal(pieces.length, cut.reduce((n, c) => n + of(c).length, 0), 'every piece is of a box that was cut')
  for (const c of cut as Box[]) {
    const ps = of(c), long = c.hx >= c.hz
    assert.ok(Math.abs(ps.reduce((n, p) => n + (long ? p.hx : p.hz), 0) - (long ? c.hx : c.hz)) < 1e-9, `the pieces of the box at θ ${theta(c.x, c.z)} make the whole box`)
    for (const p of ps) assert.ok(shapeClear(p), 'and each clears the corridor')
  }
  const went = goneShapes.filter((c) => !cut.includes(c))
  assert.equal(P.removed.shapes, went.length)
  // the survey counted 9 colliders in the corridor before: five of these (the sixth went with its cane tree), the fence's
  // chord (cut), and the path lamp's and the gumball machine's two, which moved out with them
  assert.ok(went.length >= 5 && went.length <= 8 && cut.length === 1, `${went.length} colliders went and ${cut.length} was cut`)
  // nothing is left seen but not solid, or solid but unseen: a collider that went stood inside a solid instance that
  // went, and every collider kept near the line that stood inside a solid instance stands inside one that's kept
  const boxes = (keep: boolean | null) =>
    P.fam.flatMap(({ name, prop, items }) => {
      if (SOFT.has(name)) return []
      const box = propBox(prop)!
      const kept = new Set(items)
      let all = [...(L.items[name] ?? [])]
      if (name === 'gumdropsBig') all = all.concat(L.items.giantGumdrops ?? [], L.stones)
      else if (name === 'cupcakes') all = all.concat(L.items.giantCupcakes ?? [])
      else if (name === 'crystals') all = all.concat(L.items.giantCrystals ?? [])
      return (keep === null ? all : keep ? items : all.filter((it) => !kept.has(it))).map((it) => worldBox(it, box).clone())
    })
  const holds = (bs: THREE.Box3[], c: { x: number; z: number }) => bs.some((b) => c.x >= b.min.x - 0.25 && c.x <= b.max.x + 0.25 && c.z >= b.min.z - 0.25 && c.z <= b.max.z + 0.25)
  const allBoxes = boxes(null), goneBoxes = boxes(false), keptBoxes = boxes(true)
  for (const c of went) assert.ok(holds(goneBoxes, c), `a collider at θ ${theta(c.x, c.z)} went without its instance`)
  let near = 0
  for (const c of P.shapes)
    if (Math.abs(dOf(c.x, c.z)) < 14 && holds(allBoxes, c)) {
      near++
      assert.ok(holds(keptBoxes, c), `a collider at θ ${theta(c.x, c.z)} d ${dOf(c.x, c.z).toFixed(1)} stayed without its instance`)
    }
  assert.ok(near >= 1, `${near} colliders of solid instances kept within 14 m of the line`)
})

test('the lamp that stood on the line moved in to the first clear place, across the path from a plate post, and none was lost', () => {
  assert.equal(P.lamps.length, L.lamps.length, 'the pass took no lamp')
  const moved = L.lamps.filter((it) => {
    const r = Math.hypot(it.x, it.z)
    return r > 266 && r < 281
  })
  assert.equal(moved.length, 1)
  const [it] = moved
  assert.ok(railClear(it.x, it.z, LAMP_RHO), 'its crook clears the corridor')
  // its slot is r 280 on the path's −X side (lateral 3.9): the first place in from it, 0.5 m at a time, where it clears
  // the corridor there is where it stands; L1's plate post stands there, so it's across the path
  const foot = (r: number, sd: number) => polar(HOUR, r, Math.asin((sd * 3.9) / r))
  let r0 = 280
  while (!railClear(foot(r0, -1).x, foot(r0, -1).z, LAMP_RHO)) r0 -= 0.5
  const across = foot(r0, 1)
  assert.ok(Math.hypot(it.x - across.x, it.z - across.z) < 1e-6, `it stands at r ${Math.hypot(it.x, it.z).toFixed(2)}, not r ${r0} across the path`)
  assert.ok(r0 > 268, 'within 12 m of its slot')
  // no path lamp crowds a lane plate's post
  for (const lamp of L.lamps)
    for (const p of PLOTS) {
      const [px, pz] = poiToWorld(p.plate[0], p.plate[1])
      assert.ok(Math.hypot(lamp.x - px, lamp.z - pz) >= 1.5, `a lamp ${Math.hypot(lamp.x - px, lamp.z - pz).toFixed(2)} m from ${p.id}'s plate`)
    }
})

test('the gumball machine stands clear of the corridor, on ground the rail left as it was, its stand inside its site’s keep disc', () => {
  const [x, z] = bxz(GUMBALL.r + GUMBALL_OUT, GUMBALL.off)
  assert.ok(Math.abs(L.gumball.x - x) < 1e-9 && Math.abs(L.gumball.z - z) < 1e-9)
  assert.ok(Math.hypot(x - GUMBALL.x, z - GUMBALL.z) + 3.5 <= 7, 'the stand (3.5 m round) stays inside the site’s 7 m keep disc')
  let lo = Infinity, moved = 0
  for (let k = 0; k < 48; k++)
    for (const rr of [0, 1, 2, 3, 3.5]) {
      const a = (k / 48) * Math.PI * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr
      lo = Math.min(lo, groundHeight(px, pz))
      moved = Math.max(moved, Math.abs(groundHeight(px, pz) - baseHeight(px, pz)))
    }
  assert.ok(moved <= 0.1, `the rail moved the ground under the stand by ${moved.toFixed(2)} m (heightDelta's 0.1)`)
  assert.ok(L.gumball.y <= lo, `the stand's foot (${L.gumball.y.toFixed(2)}) is at or under the lowest ground under it (${lo.toFixed(2)})`)
  assert.ok(L.gumball.y >= lo - 0.2, 'and no deeper than its 0.15 m sink')
})

test('the caramel path stops short of the crossing and of the halt’s reserve, and the garden’s candies stand on unmoved ground', () => {
  const pieces = caramelPath(L)
  assert.equal(pieces.length, 3)
  const span = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position
    let r0 = Infinity, r1 = 0
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i))
      r0 = Math.min(r0, r)
      r1 = Math.max(r1, r)
    }
    return [r0, r1]
  }
  const [, a1] = span(pieces[1]), [b0] = span(pieces[2])
  assert.ok(a1 < 275 && b0 > 291 && a1 > 273 && b0 < 293, `the gap runs from r ${a1.toFixed(1)} to ${b0.toFixed(1)} (the line crosses at 280.75)`)
  // the garden's candies: none where the rail's bed moved the ground (they'd stand buried or float)
  const v = new THREE.Vector3()
  let worst = 0
  for (const geo of gardens().flatMap((gd) => [gd.candy.solid!, gd.soft.solid!])) {
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i += 7) {
      v.fromBufferAttribute(p, i).applyMatrix4(poiMatrix)
      if (Math.abs(dOf(v.x, v.z)) > 18) continue
      worst = Math.max(worst, Math.abs(groundHeight(v.x, v.z) - baseHeight(v.x, v.z)))
    }
  }
  assert.ok(worst <= 0.1, `a garden candy stands where the rail moved the ground ${worst.toFixed(2)} m`)
})

test('what stands where the rail moved the ground stands on the new ground at its own sink (heightDelta’s hits, explained)', () => {
  // every instance the sector draws whose origin stands where the rail moved the ground by more than 0.1 m: seated on the
  // ground as the rail left it (the layout's `settle` and `groundHeight`), sunk by its own sink (0.12 at most, a shrub's,
  // times its scale), never floating and never sunk by what the rail moved
  const seen: string[] = []
  for (const { name, items } of [...P.fam, { name: 'lamps', items: P.lamps }])
    for (const it of items) {
      const r = Math.hypot(it.x, it.z)
      if (r < BAND_LO || r > BAND_HI) continue
      const g = groundHeight(it.x, it.z), moved = g - baseHeight(it.x, it.z), dy = it.y - g
      if (Math.abs(moved) <= 0.1) continue
      seen.push(name)
      assert.ok(dy <= 1e-9 && dy >= -0.15 * Math.max(1, it.s ?? 1), `${name} θ ${theta(it.x, it.z)}: dy ${dy.toFixed(3)} where the rail moved the ground ${moved.toFixed(2)}`)
    }
  assert.ok(seen.length >= 5, `${seen.length} instances stand where the rail moved the ground`)
  // the caramel path lies on the drawn ground with its 0.06 m lift: within 0.1 of the new ground, never under it
  for (const g of caramelPath(L)) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), gh = groundHeight(x, z)
      if (Math.abs(gh - baseHeight(x, z)) <= 0.1) continue
      const dy = p.getY(i) - gh
      assert.ok(dy >= 0 && dy <= 0.1, `caramelPath θ ${theta(x, z)}: dy ${dy.toFixed(3)}`)
    }
  }
})

test('clearCorridor on its own: an instance goes with its collider and a collider with its instance; a box of nobody’s is cut', () => {
  // points off the line on the radial at θ 296 (clear of the halt's reserve), by their signed distance d
  const a = (296 * Math.PI) / 180
  const at = (d: number) => {
    let lo = 250, hi = 310
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2
      if (dOf(Math.sin(a) * m, -Math.cos(a) * m) < d) lo = m
      else hi = m
    }
    return { x: Math.sin(a) * lo, z: -Math.cos(a) * lo }
  }
  const thin = new THREE.Box3(new THREE.Vector3(-0.2, 0, -0.2), new THREE.Vector3(0.2, 2, 0.2))
  const wide = new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 5, 3))
  const p7 = at(7), p8 = at(8), p12 = at(12), p20 = at(-20)
  const items = {
    // a thin post clear of the corridor whose collider (1.5 round) isn't
    posts: [{ x: p7.x, y: 0, z: p7.z }, { x: p20.x, y: 0, z: p20.z }],
    // a wide canopy in the corridor over a trunk whose collider is clear
    trees: [{ x: p8.x, y: 0, z: p8.z }],
  }
  const shapes: Shape[] = [
    { kind: 'cyl', x: p7.x, y: 1, z: p7.z, r: 1.5, hh: 1 },
    { kind: 'cyl', x: p20.x, y: 1, z: p20.z, r: 0.3, hh: 1 },
    { kind: 'cyl', x: p8.x, y: 1, z: p8.z, r: 0.3, hh: 1 },
  ]
  // two boxes of nobody's: a 15 m fence chord along the line at d 12 (its half-diagonal reaches d 4.5), and a 12 m wall
  // 10 m along from the tree, from d 3 to d 15
  const t = at(12.01), u = at(11.99), along = Math.atan2(t.z - u.z, t.x - u.x) + Math.PI / 2
  const chord: Shape = { kind: 'box', x: p12.x, y: 0.5, z: p12.z, hx: 7.5, hy: 0.5, hz: 0.3, ry: -along }
  const p9 = at(9)
  const across: Shape = { kind: 'box', x: p9.x + Math.cos(along) * 10, y: 0.5, z: p9.z + Math.sin(along) * 10, hx: 0.3, hy: 0.5, hz: 6, ry: -along }
  const c = clearCorridor(items, { posts: thin, trees: wide }, [...shapes, chord, across])
  assert.deepEqual(c.items.posts, [items.posts[1]], 'the post whose collider reaches the corridor goes')
  assert.deepEqual(c.items.trees, [], 'the canopy in the corridor goes')
  assert.ok(c.shapes.includes(shapes[1]) && !c.shapes.includes(shapes[0]) && !c.shapes.includes(shapes[2]), 'each collider goes with its instance')
  const pieces = c.shapes.filter((s) => s !== shapes[1])
  const chordPieces = pieces.filter((s) => s.kind === 'box' && s.hz === 0.3)
  assert.ok(chordPieces.length >= 2 && chordPieces.every((s) => shapeClear(s)), `the chord is cut into ${chordPieces.length} clear pieces`)
  assert.ok(Math.abs(chordPieces.reduce((n, s) => n + (s.kind === 'box' ? s.hx : 0), 0) - 7.5) < 1e-9, 'and keeps all its length')
  // the wall keeps the 32nds that clear the corridor: those whose half-diagonal (0.35) keeps 6 m off, 23 of them
  const acrossPieces = pieces.filter((s) => s.kind === 'box' && s.hx === 0.3)
  assert.ok(acrossPieces.every((s) => shapeClear(s) && s.kind === 'box' && s.hz === 6 / 32), 'the wall keeps only 32nds that clear the corridor')
  assert.ok(acrossPieces.length >= 21 && acrossPieces.length <= 25, `${acrossPieces.length} of its 32 pieces`)
  assert.deepEqual(c.removed, { items: 2, shapes: 2, cut: 2 })
})
