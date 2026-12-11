/**
 * The railway corridor through the mill sector (src/world/sectors/mill/layout.ts section 13, corridor.ts): measured
 * the way `__codemas.rail.conflicts(6)` measures (an instance by its geometry's box under its own matrix, a collider
 * by its xz extent, a decal by every vertex in its buffer), nothing the sector's layout places stands within 6 m of
 * the centreline or in a halt's reserve, and the pass takes out only what stood there. The one explained hit is the
 * brook's ice, which runs on under the rail's arch at θ 55.1 (train.md §4.5: the brook's bed is kept). What's left of
 * a cut boundary keeps its colliders to its drawn ends and no further, nothing removed stays solid, and no gate or stub
 * is left standing alone. Away from the corridor the layout's random fill is as it was before the pass. build-sled.md
 * item 4 and verification 7; train.md §4.3 and §4.8.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as THREE from 'three'
import { cutShapes } from '../../src/world/sectors/mill/corridor'
import { BUILD, familyBoxes } from '../../src/world/sectors/mill/families'
import { buildLayout, FAMILIES, meshH, type CShape, type Family, type Layout } from '../../src/world/sectors/mill/layout'
import { ridgeGeometry } from '../../src/world/sectors/mill/props'
import type { Item, Prop } from '../../src/world/sectors/scatter'
import { BRIDGES, railBlocked, sOfTheta, trackCoords } from '../../src/world/rail/route'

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

// the brook's bridge: its flagged length (deck/2 + 3 m either side of θ 55.1), where route.ts keeps the brook's own
// ground under the deck
const BROOK_BRIDGE = BRIDGES.find((b) => b.name === 'brook')!
const ARCH_S = sOfTheta(BROOK_BRIDGE.deg), ARCH_HALF = BROOK_BRIDGE.deck / 2 + 3
const underArch = (x: number, z: number) => (trackCoords(x, z, tc), Math.abs(tc.s - ARCH_S) <= ARCH_HALF)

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
      if (name === 'ice' && underArch(x, z)) continue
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
})

test('every tree and hive the pass moved keeps its count', () => {
  for (const f of MOVED) assert.equal(railed.items[f].length, plain.items[f].length, f)
})

// a boundary piece (a hedge, wall or fence segment, or a gate) and its drawn half-length along its yaw
const BOUNDS: readonly Family[] = ['hedge', 'hedgeFar', 'wall', 'fence', 'gate']
type Piece = { f: Family; it: Item; hl: number }
const pieces = (L: Layout): Piece[] =>
  BOUNDS.flatMap((f) => L.items[f].map((it) => ({ f, it, hl: Math.max(-boxes[f]!.min.x, boxes[f]!.max.x) * (it.sx ?? it.s ?? 1) })))
// no other piece on its line touching either end
function alone(P: readonly Piece[], p: Piece): boolean {
  const c = Math.cos(p.it.ry ?? 0), s = Math.sin(p.it.ry ?? 0)
  return !P.some((q) => {
    if (q === p) return false
    const dx = q.it.x - p.it.x, dz = q.it.z - p.it.z
    return Math.abs(dx * s + dz * c) < 0.8 && Math.abs(dx * c - dz * s) < p.hl + q.hl + 0.6
  })
}

test('no gate or stub of a cut boundary is left standing alone by the line', () => {
  // (a gate count let one through: the crossing hedge at θ 50.4–50.8 kept one segment past the gap, made a gate)
  const PP = pieces(plain), PR = pieces(railed)
  const was = new Map(PP.map((p) => [`${p.f}:${key(p.it)}`, p]))
  for (const p of PR) {
    if (Math.abs(dOf(p.it.x, p.it.z)) > 14 || !alone(PR, p)) continue
    const pp = was.get(`${p.f}:${key(p.it)}`)
    assert.ok(pp && alone(PP, pp), `${p.f}${pp ? '' : ' (added)'} at θ ${theta(p.it.x, p.it.z).toFixed(2)} d ${dOf(p.it.x, p.it.z).toFixed(2)} stands alone`)
  }
})

/** Is (x, y, z) inside one of these colliders? Boxes in their own frame, as MillSector builds them (yaw, then tilt). */
function covering(S: readonly CShape[]): (x: number, y: number, z: number) => boolean {
  const m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3()
  const grid = new Map<string, { sh: CShape; inv: THREE.Matrix4 | null }[]>()
  for (const sh of S) {
    const ext = sh.kind === 'box' ? Math.hypot(sh.hx, sh.hy, sh.hz) : sh.r
    const inv = sh.kind === 'box' ? m.makeRotationFromEuler(e.set(sh.rx ?? 0, sh.ry ?? 0, 0, 'YXZ')).setPosition(sh.x, sh.y, sh.z).clone().invert() : null
    for (let i = Math.floor((sh.x - ext) / 8); i <= Math.floor((sh.x + ext) / 8); i++)
      for (let j = Math.floor((sh.z - ext) / 8); j <= Math.floor((sh.z + ext) / 8); j++) {
        const cell = grid.get(`${i},${j}`)
        if (cell) cell.push({ sh, inv })
        else grid.set(`${i},${j}`, [{ sh, inv }])
      }
  }
  return (x, y, z) =>
    (grid.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []).some(({ sh, inv }) => {
      if (sh.kind === 'box') {
        v.set(x, y, z).applyMatrix4(inv!)
        return Math.abs(v.x) <= sh.hx && Math.abs(v.y) <= sh.hy && Math.abs(v.z) <= sh.hz
      }
      if (sh.kind === 'cyl') return Math.hypot(x - sh.x, z - sh.z) <= sh.r && Math.abs(y - sh.y) <= sh.hh
      return Math.hypot(x - sh.x, y - sh.y, z - sh.z) <= sh.r
    })
}
/** The drawn length (m, to 2 cm) at each end of a boundary segment, 0.6 m up its axis, that no collider covers. */
function bare(f: Family, it: Item, cov: (x: number, y: number, z: number) => boolean): [number, number] {
  o.position.set(it.x, it.y, it.z)
  o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1, sx = it.sx ?? s
  o.scale.set(sx, it.sy ?? s, it.sz ?? s)
  o.updateMatrix()
  const p = new THREE.Vector3()
  return ([[boxes[f]!.min.x, -1], [boxes[f]!.max.x, 1]] as const).map(([tip, dir]) => {
    let un = 0
    for (let k = 0; k <= 150; k++) {
      p.set(tip - (dir * k * 0.02) / sx, 0.6, 0).applyMatrix4(o.matrix)
      if (cov(p.x, p.y, p.z)) break
      un = (k + 1) * 0.02
    }
    return un
  }) as [number, number]
}

test("what's left of a cut boundary keeps its colliders to its drawn ends", () => {
  // the boxes are cut off the segments that went, but not off a kept one's own length: before, five cut ends of
  // hedges and walls (θ 58.9–72.9) could be walked into by 0.5–1.3 m. A run box is laid again as pieces whose cut
  // ends are found to 8 mm (the search's precision, not a distance from the tip), and a piece may still stop a few cm
  // short of a tip (4 cm at worst, at θ 61.0); the capsule's radius is 0.38 m.
  const covP = covering(plain.shapes), covR = covering(railed.shapes)
  let n = 0
  for (const f of ['hedge', 'hedgeFar', 'wall', 'fence'] as const) {
    const was = new Map(plain.items[f].map((it) => [key(it), it]))
    for (const it of railed.items[f]) {
      const pit = was.get(key(it))
      if (!pit || Math.abs(dOf(it.x, it.z)) > 45) continue
      n++
      const a = bare(f, it, covR), b = bare(f, pit, covP)
      for (const q of [0, 1])
        assert.ok(a[q] <= b[q] + 0.05, `${f} at θ ${theta(it.x, it.z).toFixed(2)} d ${dOf(it.x, it.z).toFixed(2)}: ${a[q].toFixed(2)} m bare at one end (${b[q].toFixed(2)} without the pass)`)
    }
  }
  assert.ok(n > 50, `${n} segments checked`)
})

/** How far colliders go on past each drawn tip of a boundary segment (m, to 2 cm), 0.6 m up its axis. */
function pastTips(f: Family, it: Item, cov: (x: number, y: number, z: number) => boolean): [number, number] {
  o.position.set(it.x, it.y, it.z)
  o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1, sx = it.sx ?? s
  o.scale.set(sx, it.sy ?? s, it.sz ?? s)
  o.updateMatrix()
  const p = new THREE.Vector3()
  return ([[boxes[f]!.min.x, -1], [boxes[f]!.max.x, 1]] as const).map(([tip, dir]) => {
    let past = 0
    for (let k = 1; k <= 200; k++) {
      p.set(tip + (dir * k * 0.02) / sx, 0.6, 0).applyMatrix4(o.matrix)
      if (!cov(p.x, p.y, p.z)) break
      past = k * 0.02
    }
    return past
  }) as [number, number]
}
/** Is world (x, z) on a drawn boundary piece of the layout (within `grow` m of its box, seen from above)? `skip`: one
 *  piece (its key) to leave out. Only pieces within 60 m of the line. */
function drawnPieces(L: Layout): (x: number, z: number, grow: number, skip?: string) => boolean {
  const list = BOUNDS.flatMap((f) =>
    L.items[f]
      .filter((it) => Math.abs(dOf(it.x, it.z)) < 60)
      .map((it) => {
        worldBox(it, boxes[f]!)
        const s = it.s ?? 1
        return { k: key(it), inv: o.matrix.clone().invert(), b: boxes[f]!, sx: it.sx ?? s, sz: it.sz ?? s }
      }),
  )
  const v = new THREE.Vector3()
  return (x, z, grow, skip) =>
    list.some((q) => {
      if (q.k === skip) return false
      v.set(x, 0, z).applyMatrix4(q.inv)
      return v.x >= q.b.min.x - grow / q.sx && v.x <= q.b.max.x + grow / q.sx && v.z >= q.b.min.z - grow / q.sz && v.z <= q.b.max.z + grow / q.sz
    })
}

test('and no further: colliders stop within 0.1 m of a cut tip, and nothing of a removed piece stays solid', () => {
  // (no test saw a removed stub's box left standing, kept boxes run on 1–2 m past their ends, or no cutting at all.
  // A piece's cut end is found to 8 mm and a kept segment owns 8 cm past its tip, so this holds wherever the 0.5 m
  // samples fall: before, a kept box could run on up to 0.45 m and only the samples kept it under 0.25 m. Four of the
  // six cut ends moved with that search; on the axis, 0.6 m up, the ends now run 0.025–0.07 m past their tips. This
  // reads only the axis: a tilted box's corner reaches up to 0.14 m past (review of corridor-poi-lows))
  const covR = covering(railed.shapes), onR = drawnPieces(railed), onP = drawnPieces(plain)
  const p = new THREE.Vector3()
  let cut = 0
  for (const f of ['hedge', 'hedgeFar', 'wall', 'fence'] as const) {
    const was = new Set(plain.items[f].map(key))
    for (const it of railed.items[f]) {
      if (!was.has(key(it)) || Math.abs(dOf(it.x, it.z)) > 45) continue
      const past = pastTips(f, it, covR)
      const sx = it.sx ?? it.s ?? 1
      ;([[boxes[f]!.min.x, -1], [boxes[f]!.max.x, 1]] as const).forEach(([tip, dir], q) => {
        // a cut end: a piece went on from it without the pass, and none does now
        worldBox(it, boxes[f]!)
        p.set(tip + (dir * 0.3) / sx, 0.6, 0).applyMatrix4(o.matrix)
        if (onR(p.x, p.z, 0, key(it)) || !onP(p.x, p.z, 0, key(it))) return
        cut++
        assert.ok(past[q] <= 0.1, `${f} at θ ${theta(it.x, it.z).toFixed(2)} d ${dOf(it.x, it.z).toFixed(2)}: a collider runs ${past[q].toFixed(2)} m past its cut end`)
      })
    }
  }
  assert.ok(cut >= 6, `${cut} cut ends`)
  // every piece the pass took out, along its axis, wherever it is more than 0.3 m from what's still drawn
  let removed = 0, samples = 0
  for (const f of BOUNDS) {
    const now = new Set(railed.items[f].map(key))
    for (const it of plain.items[f]) {
      if (now.has(key(it))) continue
      removed++
      worldBox(it, boxes[f]!)
      const m = o.matrix.clone(), sx = it.sx ?? it.s ?? 1
      for (let lx = boxes[f]!.min.x; lx <= boxes[f]!.max.x + 1e-9; lx += 0.1 / sx) {
        p.set(lx, 0.6, 0).applyMatrix4(m)
        if (onR(p.x, p.z, 0.3)) continue
        samples++
        assert.ok(!covR(p.x, p.y, p.z), `a collider stands where a ${f} was taken out, at θ ${theta(p.x, p.z).toFixed(2)} d ${dOf(p.x, p.z).toFixed(2)}`)
      }
    }
  }
  assert.ok(removed >= 20 && samples >= 500, `${removed} pieces taken out, ${samples} points along them`)
})

test('the plain layout\'s random fill is as it was before the corridor: every tuft and stone (4193dc8)', () => {
  // the sector's tufts and stones come from one random fill (rng(51)) that reads the occupancy laid before it: when
  // the paddock's far fence moved off the line, its occupancy went too, and tufts and stones 75–240 m away moved
  // (corridor-fixes, fix 3; no other test saw it). A fingerprint of that fill (family, x, z, yaw and scale to the
  // centimetre, sorted) as it was at 4193dc8, before the corridor: a change meant to move them takes a new one.
  const cm = (v: number | undefined) => Math.round((v ?? 0) * 100)
  const lines = (['tuft', 'stones'] as const).flatMap((f) => plain.items[f].map((it) => `${f} ${cm(it.x)} ${cm(it.z)} ${cm(it.ry)} ${cm(it.s)}`))
  assert.ok(lines.length > 500, `${lines.length} items`)
  assert.equal(createHash('sha1').update(lines.sort().join('\n')).digest('hex').slice(0, 12), '285ed597c586')
})

test("a cut piece stops short of a band to leave open that its end's halvings step over, at either end", () => {
  // the halvings check only their midpoints, so a band a few cm wide between the last sample that passes and the
  // point they find was covered (review of corridor-poi-lows: 3 cm). A box 10 m long on z, 277 m from the line, so only
  // `avoid` cuts it; its samples stand at z -5, -4.5 … 5
  assert.ok(Math.abs(dOf(0, 0)) > 100)
  const sh: CShape = { kind: 'box', x: 0, y: 0, z: 0, hx: 0.3, hy: 1, hz: 5 }
  const spans = (avoid: (z: number) => boolean) =>
    cutShapes([sh], (_x, z) => avoid(z)).map((p) => (p.kind === 'box' ? [p.z - p.hz, p.z + p.hz] : [NaN, NaN]))
  // with nothing between: each end found to 8 mm from the samples that pass, -4.5 and -0.5
  const clean = spans((z) => z <= -4.96 || z >= -0.04)
  assert.equal(clean.length, 1)
  assert.ok(clean[0][0] >= -4.96 && clean[0][0] <= -4.952 && clean[0][1] >= -0.048 && clean[0][1] <= -0.04, `${clean[0]}`)
  // a 3 cm band on the way to each: the piece stops before it, to 1 cm
  const cut = spans((z) => z <= -4.96 || (z >= -4.715 && z <= -4.685) || (z >= -0.485 && z <= -0.455) || z >= -0.04)
  assert.equal(cut.length, 1)
  assert.ok(cut[0][0] > -4.685 && cut[0][0] <= -4.675 && cut[0][1] < -0.485 && cut[0][1] >= -0.495, `${cut[0]}`)
})

test('a long box laid again as pieces: where two pieces meet they share the point, and none overlaps another', () => {
  // near the line the survey's measure (a box by the length of its half extents) splits a run into shorter pieces
  // that meet at a sample. A piece's end is searched only toward a sample that doesn't pass: before, both ends at a
  // meeting were, and four pieces of a fence at θ 50 overlapped by 0.21–0.49 m (review of corridor-poi-lows)
  let split = 0, meet = 0
  for (const sh of plain.shapes) {
    if (sh.kind !== 'box' || Math.max(sh.hx, sh.hz) <= 2.5) continue
    const ps = cutShapes([sh])
    if (ps.length < 2) continue
    split++
    // each piece's span along the box's own axis, as cutShapes lays it
    const alongZ = sh.hz >= sh.hx, rx = sh.rx ?? 0, ry = sh.ry ?? 0
    const ax = alongZ ? Math.sin(ry) * Math.cos(rx) : Math.cos(ry), ay = alongZ ? -Math.sin(rx) : 0, az = alongZ ? Math.cos(ry) * Math.cos(rx) : -Math.sin(ry)
    const at = ps
      .map((p) => {
        assert.equal(p.kind, 'box')
        if (p.kind !== 'box') return [0, 0]
        const c = (p.x - sh.x) * ax + (p.y - sh.y) * ay + (p.z - sh.z) * az, hl = alongZ ? p.hz : p.hx
        return [c - hl, c + hl]
      })
      .sort((a, b) => a[0] - b[0])
    for (let k = 1; k < at.length; k++) {
      assert.ok(at[k][0] >= at[k - 1][1] - 1e-6, `the box at (${sh.x.toFixed(1)}, ${sh.z.toFixed(1)}): pieces overlap by ${(at[k - 1][1] - at[k][0]).toFixed(3)} m`)
      if (at[k][0] - at[k - 1][1] < 1e-6) meet++
    }
  }
  assert.ok(split >= 2 && meet >= 3, `${split} boxes split, ${meet} meetings`)
})

test("the brook's ice runs on under the rail's arch, on the brook's own ground", () => {
  // with the train off there's no bridge drawn, so a gap in the ice would show (it stopped for 16.4 m)
  const pos = railed.ice.getAttribute('position')
  let inCorridor = 0, nearLine = 0
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const d = dOf(x, z)
    if (Math.abs(d) >= 6) continue
    inCorridor++
    if (Math.abs(d) < 1) nearLine++
    assert.ok(underArch(x, z), `ice at θ ${theta(x, z).toFixed(2)} d ${d.toFixed(2)} is in the corridor outside the arch`)
    assert.ok(y > meshH(x, z) - 0.1 && y < meshH(x, z) + 0.15, `ice at θ ${theta(x, z).toFixed(2)} d ${d.toFixed(2)}: ${(y - meshH(x, z)).toFixed(2)} m off the ground`)
  }
  assert.ok(inCorridor > 20 && nearLine > 0, `${inCorridor} ice vertices in the corridor, ${nearLine} within 1 m of the line`)
})
