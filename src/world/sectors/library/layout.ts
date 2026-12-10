/**
 * Where everything in the Lantern Woods goes (world coordinates, deterministic): landmark placements,
 * every prop family's instances, the critters, the ground decals (trails, the frozen stream and pond, moss
 * and leaf patches) and the colliders. The terrain-coupled layout (sites, ravine, trails, giant trees) comes
 * from the biome (biomes/library.ts) so props and ground agree exactly.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FAR_BANDS, GIANTS as BIOME_GIANTS, hollowDepth, OX, OZ, PATH_LANTERN, POND, PX, PZ, RAVINE, ravineU, site, SITES, TRAILS, trailDist, uOf, vOf, vistaHalf, wX, wZ } from '../biomes/library'
import { groundHeight, rng } from '../../shape'
import { blocked } from '../frame'
import { railBlocked, trackCoords } from '../../rail/route'
import { keepClear, railClear } from '../../rail/clear'
import { groundDisc, groundStrip, type Item, scatterDisc, scatterWedge, type Shape, slopeAt } from '../scatter'
import type { LShape, Landmark } from './landmarks'
import type { V3 } from './asm'

export const HOUR = 4
const TAU = Math.PI * 2
const DEG = Math.PI / 180

/**
 * The giants and the railway (train.md §4.8). A giant's trunk, root flares and low lantern boughs reach about 10 m
 * round it (times its scale); its crown, from about 12 m up, reaches 17 m and may hang over the line far above the
 * trains. A giant whose trunk stands within 8 m of the centreline is left out (the one at θ 107.5 beside the Lantern
 * Wood halt); one whose roots and boughs would come within 6 m of it moves straight away from the line until they
 * clear (the oak at θ 113.9, 4.3 m toward the tree). The sector lays out with the biome's giants where they stand, so
 * every draw (their lanterns', and the trees and scatter kept off them) runs as it did before the line came; then the
 * corridor takes the giant it leaves out, with its lanterns and owl, and moves the other with its own. The biome's
 * root mounds stay where they were: the rail bed has flattened most of the two near the line.
 */
const RAIL_FATE = (() => {
  const tc = { s: 0, d: 0 }
  // index in the biome's list → null (left out) or where it stands instead
  const out = new Map<number, { x: number; z: number } | null>()
  BIOME_GIANTS.forEach((gt, i) => {
    const r = Math.hypot(gt.x, gt.z)
    if (r < 160 || r > 360) return
    trackCoords(gt.x, gt.z, tc)
    const core = 10 * gt.s, ad = Math.abs(tc.d)
    if (ad - core >= 6) return
    if (ad < 8) return void out.set(i, null)
    const k = (r + Math.sign(tc.d) * (core + 6 - ad)) / r
    out.set(i, { x: gt.x * k, z: gt.z * k })
  })
  return out
})()

/** A landmark placed in the world: its site and yaw (local +z → world direction yaw). */
export type Placed = { x: number; y: number; z: number; yaw: number }
export const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz)
/** World xz of a landmark-local point. */
export function toWorld(at: Placed, lx: number, lz: number): [number, number] {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
  return [at.x + lx * c + lz * s, at.z - lx * s + lz * c]
}
export function worldCols(at: Placed, cols: LShape[]): Shape[] {
  return cols.map((c) => {
    const [x, z] = toWorld(at, c.x, c.z)
    return c.kind === 'box' ? { kind: 'box', x, y: at.y + c.y, z, hx: c.hx, hy: c.hy, hz: c.hz, ry: (c.ry ?? 0) + at.yaw } : { kind: 'cyl', x, y: at.y + c.y, z, r: c.r, hh: c.hh }
  })
}
export function worldPoint(at: Placed, p: V3, scale = 1): V3 {
  const [x, z] = toWorld(at, p[0] * scale, p[2] * scale)
  return [x, at.y + p[1] * scale, z]
}

/** Direction helpers in the sector frame. */
const OUT = yawOf(OX, OZ) // facing outward (+u)
const IN = yawOf(-OX, -OZ) // facing the tree (−u)
const CW = yawOf(PX, PZ) // facing clockwise (+v)
/** yaw turning a prop's +x toward the direction (dx, dz) */
const armYaw = (dx: number, dz: number) => Math.atan2(-dz, dx)
const g = (x: number, z: number) => groundHeight(x, z)

// ---------------------------------------------------------------------------------------------------------
// Occupancy: solid things register their footprint so later families don't grow through them

class Occ {
  private cell = 8
  private m = new Map<number, { x: number; z: number; r: number }[]>()
  private key = (cx: number, cz: number) => (cx + 4000) * 8192 + (cz + 4000)
  add(x: number, z: number, r: number) {
    const c = this.cell
    for (let cx = Math.floor((x - r) / c); cx <= Math.floor((x + r) / c); cx++)
      for (let cz = Math.floor((z - r) / c); cz <= Math.floor((z + r) / c); cz++) {
        const k = this.key(cx, cz)
        const l = this.m.get(k)
        if (l) l.push({ x, z, r })
        else this.m.set(k, [{ x, z, r }])
      }
  }
  hit(x: number, z: number, r: number) {
    const l = this.m.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)))
    if (!l) return false
    for (const o of l) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return true
    return false
  }
}

/** Landmark footprints that scatter keeps out of ([u, v, radius]). */
const KEEP: [number, number, number][] = [
  [SITES.ruins.u, SITES.ruins.v, 15.5],
  [SITES.cipher.u, SITES.cipher.v, 11.5],
  [SITES.great.u, SITES.great.v, 10.5],
  [SITES.well.u, SITES.well.v, 3],
  [SITES.glade.u, SITES.glade.v, 9],
  [SITES.lookout.u, SITES.lookout.v, 3.5],
  [SITES.pond.u, SITES.pond.v, POND.r + 1.5],
]
function inKeep(u: number, v: number, pad = 0) {
  for (const [ku, kv, kr] of KEEP) if ((u - ku) ** 2 + (v - kv) ** 2 < (kr + pad) ** 2) return true
  // the hollow log and the bridge: oriented strips
  if (segDist(u, v, LOG_A, LOG_B) < 3.6 + pad) return true
  if (u > 402 && u < 452 && Math.abs(v - 8) < 3.2 + pad) return true
  return false
}
function segDist(u: number, v: number, a: [number, number], b: [number, number]) {
  const du = b[0] - a[0], dv = b[1] - a[1]
  const l2 = du * du + dv * dv
  const k = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / l2))
  return Math.hypot(u - (a[0] + du * k), v - (a[1] + dv * k))
}

/**
 * Vistas kept open of young trees ([from, to, half-width] in u, v): from the knoll bench south-east of the
 * Great Tree back down the valley to the library, and from the library's back door to the Great Tree's.
 */
const SIGHTLINES: [[number, number], [number, number], number][] = [
  [[497, 33], [466, 25.5], 7.5],
  [[374, 0], [466, 4], 6],
]
/** The Great Tree stands in its own glade: nothing tall grows under its crown. */
const GREAT_GLADE = 26
/** The ridge tree is drawn at this scale (of the Great Tree, which is built at GREAT_SCALE). */
export const RIDGE_SCALE = 1.15
/** POI pad radius props keep out of (the pad is the library's own). */
const PAD = 46
const inPad = (u: number, v: number) => (u - SITES.poi.u) ** 2 + v * v < PAD * PAD

// the hollow log lies along the west trail
const LOG_DIR = (() => {
  const du = 392 - 375, dv = -68 - -54
  const l = Math.hypot(du, dv)
  return [du / l, dv / l] as [number, number]
})()
const LOG_A: [number, number] = [SITES.log.u - LOG_DIR[0] * 10.5, SITES.log.v - LOG_DIR[1] * 10.5]
const LOG_B: [number, number] = [SITES.log.u + LOG_DIR[0] * 10.5, SITES.log.v + LOG_DIR[1] * 10.5]

/** Is (x, z) free ground for a small prop (not path/pad/clearing, trail, landmark, pond, stream)? */
function freeGround(x: number, z: number, pad = 0) {
  if (blocked(x, z, pad)) return false
  const u = uOf(x, z), v = vOf(x, z)
  if (u < 322 && Math.abs(v) < 2.6 + pad + 0.4) return false // the spoke path's full width
  if (trailDist(u, v) < 1.8 + pad) return false
  if (inKeep(u, v, pad)) return false
  if (u > 395 && Math.abs(u - ravineU(v)) < 2.6 + pad && v > RAVINE.v0 && v < 72) return false // the frozen stream
  return true
}

// ---------------------------------------------------------------------------------------------------------
// Feathered ground decals: vertex RGBA, opaque in the middle and fading to nothing at the edges

/** A ribbon `w` m wide over the terrain along `pts` ([x, z]), its edges wobbling and fading out, its ends too. */
function featherStrip(pts: [number, number][], w: number, c: THREE.Color, lift: number, step: number, seed: number) {
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(pts[pts.length - 1])
  const at: number[] = [0]
  for (let i = 1; i < dense.length; i++) at.push(at[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
  const total = at[at.length - 1]
  const ACROSS = [-0.72, -0.32, 0.32, 0.72], ALPHA = [0, 1, 1, 0]
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    const d = at[i]
    const wob = 1 + 0.12 * Math.sin(d * 0.37 + seed) + 0.07 * Math.sin(d * 0.93 + seed * 2.1)
    const ends = Math.min(1, d / 2.5, (total - d) / 2.5)
    ACROSS.forEach((f, j) => {
      const o = f * w * wob * (j === 0 || j === 3 ? 1 + 0.1 * Math.sin(d * 1.7 + j + seed) : 1)
      const sx = x - dz * o, sz = z + dx * o
      pos.push(sx, groundHeight(sx, sz) + lift, sz)
      col.push(c.r, c.g, c.b, ALPHA[j] * ends)
    })
    if (i > 0) {
      const a = (i - 1) * 4, b = i * 4
      for (let j = 0; j < 3; j++) idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A wobbly disc over the terrain, solid in the middle and fading out over its outer third. */
function featherDisc(x: number, z: number, r: number, c: THREE.Color, lift: number, wobble: number, seed: number, seg = 20) {
  const rings = 3
  const d = groundDisc(x, z, r, { seg, rings, lift, wobble, seed })
  const n = d.attributes.position.count
  const col = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const ring = i === 0 ? 0 : Math.floor((i - 1) / seg) + 1
    col.set([c.r, c.g, c.b, ring >= rings ? 0 : 1], i * 4)
  }
  d.setAttribute('color', new THREE.BufferAttribute(col, 4))
  return d
}

// ---------------------------------------------------------------------------------------------------------

export type Layout = ReturnType<typeof makeLayout>

export function makeLayout(lm: { great: Landmark; ridge: Landmark; gate: Landmark; ruins: Landmark; cipher: Landmark; log: Landmark; well: Landmark }, giantSpecs: { hooks: V3[]; perches: V3[]; trunkR: number }[]) {
  const occ = new Occ()
  const rand = rng(4404)
  const cols: Shape[] = []
  const lanternsHung: Item[] = []
  const at = (u: number, v: number, yaw: number, lift = 0): Placed => {
    const x = wX(u, v), z = wZ(u, v)
    return { x, y: g(x, z) + lift, z, yaw }
  }

  // ---- landmarks -------------------------------------------------------------------------------------------
  const S = SITES
  const gate = at(S.gate.u, 0, IN)
  // the ruins sit level on their mound: local +z toward the spoke path (+v), local x outward
  const ruins = at(S.ruins.u, S.ruins.v, CW, -0.05)
  // cipher ring: its entrance gap faces the cipher trail's end
  const cipherYaw = yawOf(wX(281, 46) - S.cipher.x, wZ(281, 46) - S.cipher.z)
  // the ring stands 0.8 m farther out than the biome's site, so its stones and their colliders keep 6 m off the
  // railway, which dips inside it at θ 131.5 (train.md §4.1)
  const cipherOut = 1 + 0.8 / Math.hypot(S.cipher.u, S.cipher.v)
  const cipher = at(S.cipher.u * cipherOut, S.cipher.v * cipherOut, cipherYaw, -0.1)
  const great: Placed = { x: S.great.x, y: g(S.great.x, S.great.z) - 0.15, z: S.great.z, yaw: yawOf(-OX, -OZ) }
  const logYaw = yawOf(LOG_DIR[0] * OX + LOG_DIR[1] * PX, LOG_DIR[0] * OZ + LOG_DIR[1] * PZ)
  const logAt = at(S.log.u, S.log.v, logYaw)
  {
    // sit the log on the lower of the ground along its length so neither end floats
    let lo = Infinity
    for (let k = -10; k <= 10; k += 2.5) lo = Math.min(lo, g(wX(S.log.u + LOG_DIR[0] * k, S.log.v + LOG_DIR[1] * k), wZ(S.log.u + LOG_DIR[0] * k, S.log.v + LOG_DIR[1] * k)))
    logAt.y = lo + 0.05
  }
  const well = at(S.well.u, S.well.v, yawOf(-OX, -OZ), -0.05)
  const ridge: Placed = { x: S.ridge.x, y: g(S.ridge.x, S.ridge.z) - 0.1, z: S.ridge.z, yaw: yawOf(-OX, -OZ) + 0.6 }
  const lands: { name: string; lm: Landmark; at: Placed; shadow: boolean }[] = [
    { name: 'lantern-gate', lm: lm.gate, at: gate, shadow: true },
    { name: 'scriptorium', lm: lm.ruins, at: ruins, shadow: true },
    { name: 'cipher-stones', lm: lm.cipher, at: cipher, shadow: true },
    { name: 'great-tree', lm: lm.great, at: great, shadow: true },
    { name: 'hollow-log', lm: lm.log, at: logAt, shadow: true },
    { name: 'wishing-well', lm: lm.well, at: well, shadow: false },
  ]
  for (const l of lands) cols.push(...worldCols(l.at, l.lm.cols))
  occ.add(S.great.x, S.great.z, 9.5)
  // the Great Tree's root flares: keep scatter off them
  for (const c of worldCols(great, lm.great.cols)) if (c.kind === 'box' && c.hy < 2) occ.add(c.x, c.z, Math.max(c.hx, c.hz))
  // the gate's and the Great Tree's lanterns
  for (const h of lm.gate.hooks ?? []) {
    const [x, y, z] = worldPoint(gate, h)
    lanternsHung.push({ x, y, z, ry: rand() * TAU })
  }
  for (const h of lm.great.hooks ?? []) {
    const [x, y, z] = worldPoint(great, h)
    lanternsHung.push({ x, y, z, ry: rand() * TAU })
  }
  for (const h of lm.ridge.hooks ?? []) {
    const [x, y, z] = worldPoint(ridge, h, RIDGE_SCALE)
    lanternsHung.push({ x, y, z, ry: rand() * TAU, s: 2.6 })
  }

  // ---- the book bridge over the ravine (deck along u at v = 8) --------------------------------------------
  const bridgeC = site(ravineU(8), 8)
  const span = 34
  const bAt: Placed = { x: bridgeC.x, y: 0, z: bridgeC.z, yaw: OUT }
  let rimY = -Infinity
  for (const k of [-span / 2, span / 2]) rimY = Math.max(rimY, g(wX(bridgeC.u + k, 8), wZ(bridgeC.u + k, 8)))
  const floorY = g(bridgeC.x, bridgeC.z)
  const groundAt = (lz: number) => g(wX(bridgeC.u + lz, 8), wZ(bridgeC.u + lz, 8))

  // ---- giant trees -----------------------------------------------------------------------------------------
  // (where the biome has them: the railway takes or moves its giants after the last draw, RAIL_FATE)
  const giants: Item[][] = [[], [], []]
  /** what belongs to each giant the railway takes or moves */
  const ofGiant = new Map<number, { kind: number; item: Item; col: Shape; lanterns: Item[]; owl?: Item }>()
  BIOME_GIANTS.forEach((gt, i) => {
    const y = g(gt.x, gt.z) - 0.35
    const item: Item = { x: gt.x, y, z: gt.z, s: gt.s, ry: gt.yaw }
    giants[gt.kind].push(item)
    const spec = giantSpecs[gt.kind]
    const col: Shape = { kind: 'cyl', x: gt.x, y: y + 4.5, z: gt.z, r: spec.trunkR * gt.s, hh: 4.5 }
    cols.push(col)
    occ.add(gt.x, gt.z, spec.trunkR * gt.s + 0.6)
    if (RAIL_FATE.has(i)) ofGiant.set(i, { kind: gt.kind, item, col, lanterns: [] })
  })
  // lanterns hang from the giants that stand by a path or a trail
  BIOME_GIANTS.forEach((gt, i) => {
    const near = Math.min(trailDist(gt.u, gt.v), gt.u < 320 ? Math.abs(gt.v) : 99)
    if (near > 26) return
    const spec = giantSpecs[gt.kind]
    const c = Math.cos(gt.yaw), s = Math.sin(gt.yaw)
    const mine = ofGiant.get(i)?.lanterns
    spec.hooks.forEach((h, k) => {
      if ((k + i) % 3 === 2) return
      const hx = h[0] * gt.s, hz = h[2] * gt.s
      const it: Item = { x: gt.x + hx * c + hz * s, y: g(gt.x, gt.z) - 0.35 + h[1] * gt.s, z: gt.z - hx * s + hz * c, ry: rand() * TAU }
      lanternsHung.push(it)
      mine?.push(it)
    })
  })

  // ---- lantern posts ---------------------------------------------------------------------------------------
  const posts: Item[] = []
  // every post gets a collider at the shaft's girth, nearly its full height (none inside the rail's keep-out)
  const post = (x: number, z: number, towardX: number, towardZ: number) => {
    occ.add(x, z, 0.4)
    if (!railClear(x, z, 0.95)) return // the lanterns stop short of the railway (train.md §4.8)
    posts.push({ x, y: g(x, z) - 0.05, z, ry: armYaw(towardX - x, towardZ - z) })
    if (!railBlocked(x, z, 0.06)) cols.push({ kind: 'cyl', x, y: g(x, z) + 1.4, z, r: 0.06, hh: 1.45 })
  }
  for (let u = PATH_LANTERN.u0, k = 0; u <= PATH_LANTERN.u1; u += PATH_LANTERN.step, k++) {
    const v = k % 2 ? PATH_LANTERN.side : -PATH_LANTERN.side
    post(wX(u, v), wZ(u, v), wX(u, 0), wZ(u, 0))
  }
  for (const t of TRAILS) {
    let acc = 5
    let side = 1
    for (let i = 0; i < t.pts.length - 1; i++) {
      const [au, av] = t.pts[i], [bu, bv] = t.pts[i + 1]
      const L = Math.hypot(bu - au, bv - av)
      const du = (bu - au) / L, dv = (bv - av) / L
      for (; acc < L; acc += 15.5) {
        const cu = au + du * acc, cv = av + dv * acc
        const off = (t.w / 2 + 0.9) * side
        const pu = cu - dv * off, pv = cv + du * off
        const x = wX(pu, pv), z = wZ(pu, pv)
        if (!blocked(x, z) && !inKeep(pu, pv, 0.5)) post(x, z, wX(cu, cv), wZ(cu, cv))
        side = -side
      }
      acc -= L
    }
  }
  // lanterns at the gate's feet, round the glade, the Great Tree and both ends of the bridge
  for (const s of [-1, 1]) post(wX(S.gate.u + 2.6, s * 4.4), wZ(S.gate.u + 2.6, s * 4.4), wX(S.gate.u + 2.6, 0), wZ(S.gate.u + 2.6, 0))
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * TAU + 0.4
    const pu = S.glade.u + Math.cos(ang) * 10.5, pv = S.glade.v + Math.sin(ang) * 10.5
    post(wX(pu, pv), wZ(pu, pv), S.glade.x, S.glade.z)
  }
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * TAU + Math.PI / 7
    const pu = S.great.u + Math.cos(ang) * 23, pv = S.great.v + Math.sin(ang) * 23
    if (trailDist(pu, pv) < 3) continue
    post(wX(pu, pv), wZ(pu, pv), S.great.x, S.great.z)
  }
  for (const k of [-span / 2 - 3.2, span / 2 + 3.2]) for (const s of [-1, 1]) post(wX(bridgeC.u + k, 8 + s * 2.6), wZ(bridgeC.u + k, 8 + s * 2.6), wX(bridgeC.u + k, 8), wZ(bridgeC.u + k, 8))

  // little stake lanterns lining both edges of the spoke path between the posts, and the trails
  const stakes: Item[] = []
  const stake = (pu: number, pv: number, cu: number, cv: number) => {
    const x = wX(pu, pv), z = wZ(pu, pv)
    if (inPad(pu, pv) || occ.hit(x, z, 0.5)) return
    occ.add(x, z, 0.25)
    if (!railClear(x, z, 0.25)) return
    stakes.push({ x, y: g(x, z) - 0.04, z, ry: armYaw(wX(cu, cv) - x, wZ(cu, cv) - z) })
  }
  for (let u = 121, k = 0; u < 286; u += 5.6, k++) {
    if (Math.abs(u - S.gate.u) < 4) continue
    for (const sd of [-1, 1]) stake(u + (k % 2) * 0.8, sd * (2.95 + 0.12 * Math.sin(u * 0.7 + sd)), u, 0)
  }
  for (const t of TRAILS) {
    let acc = 3, side = 1
    for (let i = 0; i < t.pts.length - 1; i++) {
      const [au, av] = t.pts[i], [bu, bv] = t.pts[i + 1]
      const L = Math.hypot(bu - au, bv - av)
      const du = (bu - au) / L, dv = (bv - av) / L
      for (; acc < L; acc += 6.2) {
        const cu = au + du * acc, cv = av + dv * acc
        const off = (t.w / 2 + 0.45) * side
        const pu = cu - dv * off, pv = cv + du * off
        if (!blocked(wX(pu, pv), wZ(pu, pv)) && !inKeep(pu, pv, 0.3)) stake(pu, pv, cu, cv)
        side = -side
      }
      acc -= L
    }
  }

  // ---- benches, books, vignettes (hand-placed) -------------------------------------------------------------
  const benches: Item[] = []
  /** every bench in order, null where the railway took one, so the book piles stay beside the same benches */
  const benchAt: (Item | null)[] = []
  const bench = (u: number, v: number, faceU: number, faceV: number) => {
    const x = wX(u, v), z = wZ(u, v)
    const ry = yawOf(wX(faceU, faceV) - x, wZ(faceU, faceV) - z)
    occ.add(x, z, 1.1)
    if (!railClear(x, z, 1.05)) return void benchAt.push(null)
    const it: Item = { x, y: g(x, z) - 0.04, z, ry }
    benches.push(it)
    benchAt.push(it)
    cols.push({ kind: 'box', x, y: g(x, z) + 0.55, z, hx: 0.95, hy: 0.55, hz: 0.32, ry })
  }
  // Poetry Glade: a ring of benches round a reading circle (the nook sits at the far side)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + 0.5
    if (i === 3) continue
    bench(S.glade.u + Math.cos(ang) * 7, S.glade.v + Math.sin(ang) * 7, S.glade.u, S.glade.v)
  }
  // the Great Tree's ring of benches (outside its roots; none in front of the door or on the trail)
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * TAU + Math.PI / 9
    const bu = S.great.u + Math.cos(ang) * 19.5, bv = S.great.v + Math.sin(ang) * 19.5
    if ((bu < S.great.u - 12 && Math.abs(bv - S.great.v) < 8) || trailDist(bu, bv) < 3) continue
    bench(bu, bv, S.great.u, S.great.v)
  }
  // a bench on the knoll south-east of the Great Tree, looking back down the valley to the library
  bench(497, 33, S.poi.u, 0)
  // resting places along the spoke path, facing it
  for (const [u, v] of [[166, -6.2], [212, 6.2], [246, -6.2], [282, 6.2]] as [number, number][]) bench(u, v, u, 0)
  bench(S.lookout.u - 3, S.lookout.v + 2.5, S.lookout.u + 8, S.lookout.v)
  bench(S.pond.u - POND.r - 6, S.pond.v - 3, S.pond.u, S.pond.v)
  bench(S.meadow.u - 14, S.meadow.v - 6, S.meadow.u, S.meadow.v)
  bench(S.cipher.u - 13, S.cipher.v + 4, S.cipher.u, S.cipher.v)
  bench(S.well.u + 4.2, S.well.v + 3, S.well.u, S.well.v)

  const bookPiles: Item[] = []
  const pile = (x: number, z: number) => {
    bookPiles.push({ x, y: g(x, z) - 0.02, z, ry: rand() * TAU, s: 0.9 + rand() * 0.3 })
    occ.add(x, z, 0.4)
  }
  benchAt.forEach((b, i) => {
    if (!b || i % 2) return
    const c = Math.cos(b.ry ?? 0), s = Math.sin(b.ry ?? 0)
    pile(b.x + c * 1.35, b.z - s * 1.35)
  })

  // vignettes: [name, u, v, faceU, faceV]
  const vig: { name: string; at: Placed }[] = []
  const vignette = (name: string, u: number, v: number, faceU: number, faceV: number, r = 1.6) => {
    const x = wX(u, v), z = wZ(u, v)
    const p: Placed = { x, y: g(x, z) - 0.04, z, yaw: yawOf(wX(faceU, faceV) - x, wZ(faceU, faceV) - z) }
    vig.push({ name, at: p })
    occ.add(x, z, r)
    return p
  }
  const nookAng = (3 / 6) * TAU + 0.5
  vignette('reading-nook', S.glade.u + Math.cos(nookAng) * 7.5, S.glade.v + Math.sin(nookAng) * 7.5, S.glade.u, S.glade.v, 1.8)
  vignette('tea-stump', S.glade.u + 2.4, S.glade.v - 1.6, S.glade.u, S.glade.v - 6, 0.8)
  vignette('chess-stump', S.ruins.u - 12, S.ruins.v + 16, S.ruins.u - 6, S.ruins.v + 18, 1.3)
  vignette('fox-stump', 238, -16, 240, -3, 0.9)
  vignette('telescope', S.lookout.u, S.lookout.v, S.lookout.u + 10, S.lookout.v + 2, 1.6)
  vignette('lost-umbrella', bridgeC.u - span / 2 - 7, 13.5, bridgeC.u, 8, 1.3)
  vignette('snail-mail', 131, 6.5, 131, 0, 0.6)
  cols.push(...vig.filter((v) => !['lost-umbrella', 'telescope', 'snail-mail'].includes(v.name)).map((v): Shape => ({ kind: 'cyl', x: v.at.x, y: v.at.y + 0.6, z: v.at.z, r: v.name === 'reading-nook' ? 0.9 : 0.6, hh: 0.6 })))
  // the sleeping fox's book pile, books by the nook and the ruins, beside the umbrella, at the bridge
  pile(wX(S.glade.u - 6, S.glade.v + 3), wZ(S.glade.u - 6, S.glade.v + 3))
  pile(wX(S.ruins.u + 3, S.ruins.v + 2), wZ(S.ruins.u + 3, S.ruins.v + 2))
  pile(wX(S.ruins.u - 2, S.ruins.v - 6), wZ(S.ruins.u - 2, S.ruins.v - 6))
  pile(wX(bridgeC.u - span / 2 - 4, 4), wZ(bridgeC.u - span / 2 - 4, 4))
  pile(wX(S.great.u - 9.5, S.great.v - 4.5), wZ(S.great.u - 9.5, S.great.v - 4.5))
  pile(wX(S.cipher.u + 3, S.cipher.v - 3), wZ(S.cipher.u + 3, S.cipher.v - 3))

  // loose pages near the piles and the ruins
  const pageItems: Item[] = []
  for (let i = 0; i < bookPiles.length; i += 2) {
    const b = bookPiles[i]
    const x = b.x + (rand() - 0.5) * 3, z = b.z + (rand() - 0.5) * 3
    pageItems.push({ x, y: g(x, z), z, ry: rand() * TAU })
  }
  for (let i = 0; i < 6; i++) {
    const u = S.ruins.u + (rand() - 0.5) * 22, v = S.ruins.v + (rand() - 0.5) * 30
    pageItems.push({ x: wX(u, v), y: g(wX(u, v), wZ(u, v)), z: wZ(u, v), ry: rand() * TAU })
  }

  // giant book stacks: whimsical towers of books here and there
  const stacks: Item[][] = [[], []]
  const stack = (u: number, v: number, k: number) => {
    const x = wX(u, v), z = wZ(u, v)
    const kk = k === 1 ? 1 : 0
    const sy = k === 2 ? 0.75 : 0.95 + rand() * 0.15
    const s = 0.9 + rand() * 0.25
    const ry = rand() * TAU
    occ.add(x, z, 2.2)
    if (!railClear(x, z, 2.45 * s)) return // the two by the line (θ 116.6 and 123.5) are left out (train.md §4.8)
    stacks[kk].push({ x, y: g(x, z) - 0.1, z, ry, sx: s, sy: sy * s, sz: s })
    const h = [3.2, 4.4, 3.2][k] * sy * s
    cols.push({ kind: 'box', x, y: g(x, z) + h / 2, z, hx: 1.5 * s, hy: h / 2, hz: 1.5 * s, ry })
  }
  stack(122, -12.5, 1)
  stack(124, 12.5, 0)
  stack(S.glade.u + 13, S.glade.v + 9, 2)
  stack(S.ruins.u + 15, S.ruins.v - 12, 0)
  stack(270, -16, 2)
  stack(276, 17, 1)
  stack(S.cipher.u + 15, S.cipher.v - 8, 2)
  stack(410, 30, 0)
  stack(500, -40, 1)
  stack(515, 60, 2)
  stack(480, -95, 0)

  // ---- signs, boxes, pillars, waystones, fence ---------------------------------------------------------------
  // owl boxes: a collider on the post (the box itself is overhead)
  const owlBoxes: Item[] = []
  for (const [u, v] of [[160, -22], [200, 26], [246, 30], [228, -44], [300, -40], [366, -36], [366, 50], [440, -58], [482, 30], [508, -12], [425, 95]] as [number, number][]) {
    const x = wX(u, v), z = wZ(u, v)
    if (occ.hit(x, z, 1)) continue
    const ry = yawOf(-x, -z) + (rand() - 0.5)
    occ.add(x, z, 0.5)
    if (!railClear(x, z, 0.5)) continue
    owlBoxes.push({ x, y: g(x, z) - 0.05, z, ry })
    cols.push({ kind: 'cyl', x, y: g(x, z) + 1.075, z, r: 0.065, hh: 1.125 })
  }
  const signs: Item[] = []
  // signposts at the trail heads and forks (all outside the library's pad), each at a trail's edge
  for (const [u, v] of [[227.9, -23.5], [263.9, 14.5], [297.9, 61.5], [360.2, 37.8], [364.1, -34.4], [416, -47], [404.9, 2], [456.9, 10], [431.9, 74.5]] as [number, number][]) {
    if (inPad(u, v)) continue
    const x = wX(u, v), z = wZ(u, v)
    const ry = rand() * TAU
    occ.add(x, z, 0.4)
    if (!railClear(x, z, 1.6)) continue
    signs.push({ x, y: g(x, z) - 0.05, z, ry })
    cols.push({ kind: 'cyl', x, y: g(x, z) + 1.3, z, r: 0.15, hh: 1.3 })
  }
  // the two lettered fingerposts: on the spoke path by the glade trail, and where the trail leaves the
  // library's grounds for the Great Tree
  const finger: Placed[] = [at(140, -3.6, IN, -0.05), at(377, -3.6, IN, -0.05)]
  for (const f of finger) {
    cols.push({ kind: 'cyl', x: f.x, y: f.y + 1.4, z: f.z, r: 0.15, hh: 1.4 })
    occ.add(f.x, f.z, 0.6)
  }
  const freeLibs: Item[] = []
  for (const [u, v, fu, fv] of [[125, 7.5, 125, 0], [163, 34, 160, 25], [338, 61, 338, 64], [400, -2, 395, 3]] as [number, number, number, number][]) {
    const x = wX(u, v), z = wZ(u, v)
    const y = g(x, z) - 0.05, ry = yawOf(wX(fu, fv) - x, wZ(fu, fv) - z)
    if (!railClear(x, z, 0.5)) {
      occ.add(x, z, 0.5)
      continue
    }
    freeLibs.push({ x, y, z, ry })
    // the post, and the cabinet on it at head height
    cols.push({ kind: 'cyl', x, y: y + 0.57, z, r: 0.065, hh: 0.57 }, { kind: 'box', x, y: y + 1.465, z, hx: 0.31, hy: 0.315, hz: 0.21, ry })
    occ.add(x, z, 0.5)
  }
  const pillars: Item[] = []
  const pillar = (u: number, v: number, k: number) => {
    const x = wX(u, v), z = wZ(u, v)
    if (occ.hit(x, z, 0.8)) return
    const sy = k ? 0.55 + rand() * 0.25 : 0.95 + rand() * 0.25
    const ry = rand() * TAU
    occ.add(x, z, 0.8)
    if (!railClear(x, z, 1)) return
    pillars.push({ x, y: g(x, z) - 0.1, z, ry, sx: 1, sy, sz: 1 })
    cols.push({ kind: 'cyl', x, y: g(x, z) + 1.95 * sy, z, r: 0.5, hh: 1.95 * sy })
  }
  for (const [du, dv, k] of [[-10, -8, 0], [10, -6, 1], [-11, 9, 1], [12, 10, 0], [4, -17, 0], [-6, 17, 1], [16, 2, 1]] as [number, number, number][]) pillar(S.ruins.u + du, S.ruins.v + dv, k)
  for (const [u, v, k] of [[186, -7.2, 0], [200, 7.4, 1], [232, -7.6, 1], [262, -7.4, 0], [S.cipher.u - 4, S.cipher.v + 13.5, 1], [S.cipher.u + 13, S.cipher.v + 3, 0], [452, -8, 1], [470, 36, 0]] as [number, number, number][]) pillar(u, v, k)

  const waystones: Item[] = []
  const way = (u: number, v: number) => {
    const x = wX(u, v), z = wZ(u, v)
    if (occ.hit(x, z, 0.9) || blocked(x, z)) return
    const sy = 0.8 + rand() * 0.45
    const ry = yawOf(-x, -z) + (rand() - 0.5) * 0.8
    occ.add(x, z, 0.8)
    if (!railClear(x, z, 1)) return
    waystones.push({ x, y: g(x, z) - 0.05, z, ry, sx: 1, sy, sz: 1 })
    cols.push({ kind: 'box', x, y: g(x, z) + 1 * sy, z, hx: 0.46, hy: 1 * sy, hz: 0.25, ry })
  }
  for (const [u, v] of [[150, -9], [190, 9.5], [224, -10], [256, 9], [300, 9.5], [S.cipher.u + 5, S.cipher.v - 14], [S.well.u - 5, S.well.v - 5], [350, -60], [356, 70], [395, -78], [420, -30], [438, 40], [492, -30], [520, 20], [470, -70], [446, 62]] as [number, number][]) way(u, v)

  // the old split-rail fence where the woods thin toward the railway. The line bends a little, so each 6.4 m
  // section lies along the chord between its own ends (the runs meet end to end) and has its own collider inside
  // its top rail: a bar about 1 m up stops a player as surely as a wall, and leaves the gaps under it open to see
  // through (the rails stand level, so on the slopes here the bar sits 0.7 to 1.5 m over the ground)
  const fence: Item[] = []
  {
    const line = (r: number) => {
      const a = 120 * DEG + 13.7 * DEG + Math.sin(r * 0.05) * 0.25 * DEG
      return { x: Math.sin(a) * r, z: -Math.cos(a) * r }
    }
    for (let r = 312; r < 546; r += 6.4) {
      if (Math.sin(r * 0.37) > 0.72) continue
      const { x, z } = line(r), a = line(r - 3.2), b = line(r + 3.2)
      const ry = armYaw(a.x - b.x, a.z - b.z)
      const it: Item = { x, y: g(x, z) - 0.06, z, ry, rz: 0 }
      occ.add(x, z, 1)
      if (!railClear(x, z, 3.25)) continue
      fence.push(it)
      if (!railBlocked(x, z, 3.2)) cols.push({ kind: 'box', x, y: it.y + 1.11, z, hx: 3.2, hy: 0.045, hz: 0.05, ry })
    }
  }

  // ---- trees: young broadleaf, bare winter trees, birch scrub ---------------------------------------------
  const nearGiant = (x: number, z: number, k: number) => {
    for (const gt of BIOME_GIANTS) if ((gt.x - x) ** 2 + (gt.z - z) ** 2 < (k * gt.s) ** 2) return true
    return false
  }
  const young: Item[] = [], bare: Item[] = [], birch: Item[] = []
  const treeSpots = scatterWedge(HOUR, 4410, 106, {
    r0: 114,
    r1: 548,
    spacing: 9,
    edge: 0.93,
    density: (x, z) => 0.55 + 0.45 * Math.sin(x * 0.031 + 1.2) * Math.cos(z * 0.027),
    filter: (x, z, _r, off) => {
      const u = uOf(x, z), v = vOf(x, z)
      if (off > 9.5 * DEG) return false
      if (trailDist(u, v) < 4.5 || inKeep(u, v, 4)) return false
      if (hollowDepth(u, v, off) > 0.8) return false
      if ((u - S.meadow.u) ** 2 + (v - S.meadow.v) ** 2 < 22 * 22) return false
      if ((u - S.glade.u) ** 2 + (v - S.glade.v) ** 2 < 14 * 14) return false
      // the path's own margin, the avenue to the Great Tree, its glade and the other vistas
      if (Math.abs(v) < Math.max(u < 322 ? 6 : 0, vistaHalf(u, 'young'))) return false
      if ((u - S.great.u) ** 2 + (v - S.great.v) ** 2 < GREAT_GLADE * GREAT_GLADE) return false
      for (const [a, b, w] of SIGHTLINES) if (segDist(u, v, a, b) < w) return false
      return !nearGiant(x, z, 8.5) && !occ.hit(x, z, 1.2)
    },
  })
  treeSpots.forEach((p) => {
    occ.add(p.x, p.z, 0.9)
    const it: Item = { x: p.x, y: p.y - 0.2, z: p.z, s: 0.8 + p.t * 0.45, ry: p.u * TAU }
    // p.i: the point's index before the corridor dropped any, so each tree keeps its model (requests.md)
    const bareTree = p.i % 3 === 2
    if (!railClear(p.x, p.z, (bareTree ? 4.5 : 5.6) * it.s!)) return
    ;(bareTree ? bare : young).push(it)
    cols.push({ kind: 'cyl', x: p.x, y: p.y + 2, z: p.z, r: 0.38 * it.s!, hh: 2 })
  })
  const birchSpots = scatterWedge(HOUR, 4411, 38, {
    r0: 150,
    r1: 548,
    spacing: 7,
    edge: 0.95,
    filter: (x, z, _r, off) => off > 6 * DEG && !inKeep(uOf(x, z), vOf(x, z), 3) && trailDist(uOf(x, z), vOf(x, z)) > 4 && hollowDepth(uOf(x, z), vOf(x, z), off) < 0.8 && !occ.hit(x, z, 1.5) && !nearGiant(x, z, 7),
    density: (_x, _z, _r, off) => 0.35 + 0.65 * Math.min(1, (off - 6 * DEG) / (6 * DEG)),
  })
  birchSpots.forEach((p) => {
    occ.add(p.x, p.z, 1.2)
    const s = 0.85 + p.t * 0.35
    if (!railClear(p.x, p.z, 3.7 * s)) return
    birch.push({ x: p.x, y: p.y - 0.15, z: p.z, s, ry: p.u * TAU })
    cols.push({ kind: 'cyl', x: p.x, y: p.y + 2, z: p.z, r: 0.75, hh: 2 })
  })

  // a frame of young trees and holly round the library's pad edge (the pad itself is the POI's)
  const holly: Item[] = []
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * TAU
    const rr = 55 + (i % 3) * 3.5
    const pu = S.poi.u + Math.cos(ang) * rr, pv = Math.sin(ang) * rr
    if (Math.abs(pv) < 9 && pu < S.poi.u) continue // the spoke path in
    if (trailDist(pu, pv) < 4) continue
    const x = wX(pu, pv), z = wZ(pu, pv)
    if (occ.hit(x, z, 1.5) || nearGiant(x, z, 7)) continue
    if (i % 2) {
      const it: Item = { x, y: g(x, z) - 0.2, z, s: 0.85 + rand() * 0.3, ry: rand() * TAU }
      occ.add(x, z, 0.9)
      if (!railClear(x, z, 5.6 * it.s!)) continue
      young.push(it)
      cols.push({ kind: 'cyl', x, y: g(x, z) + 2, z, r: 0.35, hh: 2 })
    } else {
      holly.push({ x, y: g(x, z) - 0.05, z, s: 0.9 + rand() * 0.4, ry: rand() * TAU })
      occ.add(x, z, 0.9)
    }
  }

  // ---- logs, stumps, boulders --------------------------------------------------------------------------------
  const logs: Item[] = []
  const squirrels: { x: number; y: number; z: number; ry: number }[] = []
  scatterWedge(HOUR, 4420, 32, {
    r0: 118,
    r1: 546,
    spacing: 14,
    filter: (x, z) => freeGround(x, z, 3) && !occ.hit(x, z, 3) && slopeAt(x, z) < 14,
  }).forEach((p, i) => {
    const ry = p.t * TAU
    const L = 5
    if (!railClear(p.x, p.z, 2.65)) {
      occ.add(p.x, p.z, L / 2)
      return
    }
    logs.push({ x: p.x, y: p.y - 0.1, z: p.z, ry })
    // a box inside the log, laid along its bend (0.1 back, 0.02 to the side, turned 0.04) and as wide as its round
    // trunk allows at the bark's height (0.5 m across, 0.55 m up from the ground), within 0.3 m of its sides: players
    // step onto it. A wider box would have to sit lower under the curve of the bark, a higher one would stand on it.
    const c = { x: p.x - 0.1 * Math.cos(ry) + 0.02 * Math.sin(ry), z: p.z + 0.1 * Math.sin(ry) + 0.02 * Math.cos(ry) }
    if (!railBlocked(p.x, p.z, L / 2)) cols.push({ kind: 'box', x: c.x, y: p.y + 0.225, z: c.z, hx: 2.2, hy: 0.325, hz: 0.25, ry: ry + 0.04 })
    occ.add(p.x, p.z, L / 2)
    if (i % 7 === 3 && squirrels.length < 7) squirrels.push({ x: p.x + Math.cos(ry) * 0.6, y: p.y + 0.72, z: p.z - Math.sin(ry) * 0.6, ry: ry + Math.PI / 2 })
  })
  const stumps: Item[] = []
  // a stump whose cap stands 0.8 m or more (s >= 1.06) is solid: a drum inside the bole, from below the ground to the cap
  const stump = (x: number, y: number, z: number, s: number, ry: number) => {
    if (!railClear(x, z, 1.85 * s)) return
    stumps.push({ x, y, z, s, ry })
    if (s >= 1.06 && !railBlocked(x, z, 0.55 * s)) cols.push({ kind: 'cyl', x, y: y + 0.3 * s, z, r: 0.55 * s, hh: 0.5 * s })
  }
  scatterWedge(HOUR, 4421, 46, {
    r0: 116,
    r1: 548,
    spacing: 11,
    filter: (x, z) => freeGround(x, z, 1.5) && !occ.hit(x, z, 1.5),
  }).forEach((p) => {
    stump(p.x, p.y - 0.08, p.z, 0.8 + p.t * 0.5, p.u * TAU)
    occ.add(p.x, p.z, 1.1)
  })
  const boulders: Item[] = []
  scatterWedge(HOUR, 4422, 40, {
    r0: 118,
    r1: 548,
    spacing: 13,
    density: (x, z) => 0.5 + 0.5 * Math.sin(x * 0.05) * Math.sin(z * 0.043),
    filter: (x, z) => freeGround(x, z, 2) && !occ.hit(x, z, 2.2),
  }).forEach((p) => {
    const s = 0.8 + p.t * 0.9
    // a big boulder keeps its whole bulk off the spoke path
    if (uOf(p.x, p.z) < 322 && Math.abs(vOf(p.x, p.z)) < 2.6 + 1.1 * s) return
    if (!railClear(p.x, p.z, 1.95 * s)) {
      occ.add(p.x, p.z, 1.4 * s)
      return
    }
    boulders.push({ x: p.x, y: p.y - 0.25 * s, z: p.z, s, ry: p.u * TAU })
    // every boulder is solid: a ball inside its main lump, centred at ground level where the lump is widest
    if (!railBlocked(p.x, p.z, 0.92 * s)) cols.push({ kind: 'ball', x: p.x, y: p.y, z: p.z, r: 0.92 * s })
    occ.add(p.x, p.z, 1.4 * s)
  })

  // ---- shrubs and ground cover -------------------------------------------------------------------------------
  const snowberry: Item[] = []
  for (const t of TRAILS) {
    for (let i = 0; i < t.pts.length - 1; i++) {
      const [au, av] = t.pts[i], [bu, bv] = t.pts[i + 1]
      const L = Math.hypot(bu - au, bv - av)
      for (let d = 3; d < L; d += 7.5) {
        const side = rand() < 0.5 ? -1 : 1
        const off = (t.w / 2 + 2.2 + rand() * 2) * side
        const cu = au + ((bu - au) / L) * d, cv = av + ((bv - av) / L) * d
        const pu = cu - ((bv - av) / L) * off, pv = cv + ((bu - au) / L) * off
        const x = wX(pu, pv), z = wZ(pu, pv)
        if (!freeGround(x, z, 0.6) || occ.hit(x, z, 0.8)) continue
        snowberry.push({ x, y: g(x, z) - 0.1, z, s: 0.75 + rand() * 0.5, ry: rand() * TAU })
        occ.add(x, z, 0.7)
      }
    }
  }
  scatterWedge(HOUR, 4430, 120, { r0: 112, r1: 548, spacing: 6, filter: (x, z) => freeGround(x, z, 0.5) && !occ.hit(x, z, 0.8) }).forEach((p) => {
    snowberry.push({ x: p.x, y: p.y - 0.1, z: p.z, s: 0.7 + p.t * 0.6, ry: p.u * TAU })
    occ.add(p.x, p.z, 0.7)
  })
  for (const [u, v] of [[119, -9], [120, 9.5], [133, -8], [134, 8.5], [S.glade.u + 9, S.glade.v - 5], [S.glade.u - 4, S.glade.v + 10], [150, 6], [178, -7.5], [279, -9.5], [281, 10]] as [number, number][]) {
    const x = wX(u, v), z = wZ(u, v)
    if (inPad(u, v) || occ.hit(x, z, 0.8)) continue
    holly.push({ x, y: g(x, z) - 0.05, z, s: 0.9 + rand() * 0.3, ry: rand() * TAU })
    occ.add(x, z, 0.8)
  }
  scatterWedge(HOUR, 4431, 40, { r0: 112, r1: 548, spacing: 10, filter: (x, z) => freeGround(x, z, 0.5) && !occ.hit(x, z, 0.9) }).forEach((p) => {
    holly.push({ x: p.x, y: p.y - 0.05, z: p.z, s: 0.8 + p.t * 0.4, ry: p.u * TAU })
    occ.add(p.x, p.z, 0.8)
  })

  // giants' surroundings get the moss, ferns, leaf drifts and toadstools
  const canopyAt = (x: number, z: number) => {
    let c = Math.max(0, 1 - Math.hypot(S.great.x - x, S.great.z - z) / 30)
    for (const gt of BIOME_GIANTS) {
      const d = Math.hypot(gt.x - x, gt.z - z)
      if (d < 15 * gt.s) c = Math.max(c, 1 - d / (15 * gt.s))
    }
    return c
  }
  const ferns: Item[] = []
  scatterWedge(HOUR, 4440, 1300, {
    r0: 110,
    r1: 550,
    spacing: 2.2,
    density: (x, z) => 0.25 + 0.75 * Math.max(canopyAt(x, z), 0.5 + 0.5 * Math.sin(x * 0.07 + 2) * Math.sin(z * 0.06)),
    filter: (x, z) => freeGround(x, z, 0.2) && !occ.hit(x, z, 0.3),
  }).forEach((p) => ferns.push({ x: p.x, y: p.y - 0.06, z: p.z, s: 0.8 + p.t * 0.6, ry: p.u * TAU }))
  const mushRed: Item[] = [], mushGlow: Item[] = []
  scatterWedge(HOUR, 4441, 300, {
    r0: 110,
    r1: 550,
    spacing: 2.5,
    density: (x, z) => 0.2 + 0.8 * canopyAt(x, z),
    filter: (x, z) => freeGround(x, z, 0.1) && !occ.hit(x, z, 0.25),
  }).forEach((p) => mushRed.push({ x: p.x, y: p.y - 0.03, z: p.z, s: 0.8 + p.t * 0.7, ry: p.u * TAU }))
  scatterWedge(HOUR, 4442, 210, {
    r0: 130,
    r1: 550,
    spacing: 2.5,
    density: (x, z, _r, off) => {
      const u = uOf(x, z), v = vOf(x, z)
      return Math.min(1, 0.15 + 0.6 * canopyAt(x, z) + (hollowDepth(u, v, off) > 0.5 ? 0.8 : 0))
    },
    filter: (x, z) => freeGround(x, z, 0.1) && !occ.hit(x, z, 0.25),
  }).forEach((p) => mushGlow.push({ x: p.x, y: p.y - 0.03, z: p.z, s: 0.9 + p.t * 0.8, ry: p.u * TAU }))
  // glowing toadstools round the Great Tree's roots
  for (let i = 0; i < 30; i++) {
    const ang = rand() * TAU, d = 9.5 + rand() * 10
    const x = S.great.x + Math.cos(ang) * d, z = S.great.z + Math.sin(ang) * d
    if (trailDist(uOf(x, z), vOf(x, z)) < 2 || occ.hit(x, z, 0.3)) continue
    mushGlow.push({ x, y: g(x, z) - 0.03, z, s: 1.1 + rand() * 0.7, ry: rand() * TAU })
  }
  const leafPiles: Item[] = []
  scatterWedge(HOUR, 4443, 140, {
    r0: 112,
    r1: 550,
    spacing: 4,
    density: (x, z) => 0.15 + 0.85 * canopyAt(x, z),
    filter: (x, z) => freeGround(x, z, 0.4) && !occ.hit(x, z, 0.6),
  }).forEach((p) => leafPiles.push({ x: p.x, y: p.y - 0.04, z: p.z, s: 0.8 + p.t * 0.8, ry: p.u * TAU }))
  const fairy: Item[] = []
  for (const [u, v] of [[S.glade.u - 11, S.glade.v - 7], [S.log.u + 6, S.log.v + 9], [S.lookout.u - 10, S.lookout.v - 12], [205, 30], [253, -24], [318, -58], [348, 74], [470, -24], [500, 70], [S.great.u + 24, S.great.v - 14], [160, -28], [424, 58]] as [number, number][]) {
    const x = wX(u, v), z = wZ(u, v)
    if (!freeGround(x, z, 1) || occ.hit(x, z, 2.6)) continue
    fairy.push({ x, y: g(x, z) - 0.03, z, ry: rand() * TAU })
    occ.add(x, z, 2.6)
  }

  // ---- the library's surroundings (between its pad at 44 m and where scatter may go, 66 m) ---------------
  {
    const pc = site(S.poi.u, 0)
    const band = (x: number, z: number, d0 = 46.5) => {
      const d = Math.hypot(x - pc.x, z - pc.z)
      if (d < d0 || d > 67) return false
      const u = uOf(x, z), v = vOf(x, z)
      if (u < S.poi.u && Math.abs(v) < 5.5) return false
      if (trailDist(u, v) < 2.6) return false
      return !occ.hit(x, z, 0.7)
    }
    scatterDisc(pc.x, pc.z, 67, 4460, 5, { ignoreBlocked: true, spacing: 9, filter: (x, z) => band(x, z, 50) && !nearGiant(x, z, 7) }).forEach((p) => {
      occ.add(p.x, p.z, 1)
      const s = 0.75 + p.t * 0.35
      if (!railClear(p.x, p.z, 5.6 * s)) return
      young.push({ x: p.x, y: p.y - 0.2, z: p.z, s, ry: p.u * TAU })
      cols.push({ kind: 'cyl', x: p.x, y: p.y + 2, z: p.z, r: 0.35, hh: 2 })
    })
    scatterDisc(pc.x, pc.z, 67, 4461, 30, { ignoreBlocked: true, spacing: 4, filter: (x, z) => band(x, z) }).forEach((p, i) => {
      ;(i % 3 === 0 ? holly : snowberry).push({ x: p.x, y: p.y - 0.08, z: p.z, s: 0.8 + p.t * 0.4, ry: p.u * TAU })
      occ.add(p.x, p.z, 0.8)
    })
    scatterDisc(pc.x, pc.z, 67, 4462, 170, { ignoreBlocked: true, spacing: 2.2, filter: (x, z) => band(x, z) }).forEach((p) => {
      ferns.push({ x: p.x, y: p.y - 0.06, z: p.z, s: 0.8 + p.t * 0.6, ry: p.u * TAU })
    })
    scatterDisc(pc.x, pc.z, 67, 4463, 46, { ignoreBlocked: true, spacing: 3, filter: (x, z) => band(x, z) }).forEach((p, i) => {
      ;(i % 3 === 0 ? mushGlow : i % 3 === 1 ? mushRed : leafPiles).push({ x: p.x, y: p.y - 0.03, z: p.z, s: 0.85 + p.t * 0.6, ry: p.u * TAU })
    })
    scatterDisc(pc.x, pc.z, 67, 4464, 6, { ignoreBlocked: true, spacing: 12, filter: (x, z) => band(x, z, 49) }).forEach((p) => {
      stump(p.x, p.y - 0.08, p.z, 0.8 + p.t * 0.4, p.u * TAU)
      occ.add(p.x, p.z, 1.1)
    })
  }

  // ---- the backdrop: bands of forest climbing the hills, lantern lights along their edges --------------------
  // three bands of crowns with open snowy slopes between (spacing grows with distance so the far slopes stay
  // cheap); the nearest band uses the rounder variant, the others the low-detail one
  const far: Item[][] = [[], []]
  const farLanterns: Item[] = []
  {
    const fr = rng(4450)
    const pts: { x: number; z: number; sp: number }[] = []
    const cell = 24
    const grid = new Map<number, number[]>()
    const gk = (cx: number, cz: number) => (cx + 200) * 1000 + (cz + 200)
    const areas = FAR_BANDS.map(([a, b]) => b * b - a * a)
    const total = areas.reduce((x, y) => x + y, 0)
    for (let i = 0; i < 9000 && pts.length < 520; i++) {
      // a band, picked by area, then a radius uniform over its area
      let k = 0
      let pick = fr() * total
      while (k < FAR_BANDS.length - 1 && pick > areas[k]) pick -= areas[k++]
      const [ra, rb] = FAR_BANDS[k]
      const r = Math.sqrt(ra * ra + fr() * (rb * rb - ra * ra))
      const off = (fr() * 2 - 1) * 14.6 * DEG
      const sp = 12 + (r - 558) * 0.032
      const x = Math.sin(120 * DEG + off) * r, z = -Math.cos(120 * DEG + off) * r
      // a clear ring round the ridge tree, and the crowns near it kept lower so it stands proud
      const dRidge = Math.hypot(x - S.ridge.x, z - S.ridge.z)
      if (dRidge < 40) continue
      const s = Math.min((0.82 + ((r - 560) / 300) * 0.3) * (0.85 + fr() * 0.3), dRidge < 60 ? 1.0 : 1.2)
      // whole crowns stay inside the sector's wedge
      if (Math.abs(off) > 15 * DEG - (11.6 * s + 2) / r) continue
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell)
      let hit = false
      for (let a = -1; a <= 1 && !hit; a++)
        for (let b = -1; b <= 1 && !hit; b++) {
          const l = grid.get(gk(cx + a, cz + b))
          if (l) for (const j of l) if ((pts[j].x - x) ** 2 + (pts[j].z - z) ** 2 < Math.min(sp, pts[j].sp) ** 2) hit = true
        }
      if (hit) continue
      const gi = gk(cx, cz)
      const l = grid.get(gi)
      if (l) l.push(pts.length)
      else grid.set(gi, [pts.length])
      pts.push({ x, z, sp })
      far[k === 0 ? 0 : 1].push({ x, y: g(x, z) - 1.2 * s, z, s, ry: fr() * TAU })
    }
    // clusters of big lanterns along both edges of each band, like cottage lights at the treeline
    FAR_BANDS.forEach(([ra, rb], k) => {
      for (const [edge, side] of [[ra, -1], [rb, 1]] as [number, number][]) {
        const rr = edge + side * 5
        const n = Math.round((rr * 0.46) / 48)
        for (let j = 0; j < n; j++) {
          const off = -0.23 + ((j + 0.5 + (fr() - 0.5) * 0.6) / n) * 0.46
          const r2 = rr + (fr() - 0.5) * 6
          const x = Math.sin(120 * DEG + off) * r2, z = -Math.cos(120 * DEG + off) * r2
          if (Math.hypot(x - S.ridge.x, z - S.ridge.z) < 30) continue
          farLanterns.push({ x, y: g(x, z) - 0.1, z, s: 1.0 + k * 0.25 + fr() * 0.2, ry: fr() * TAU })
        }
      }
    })
  }

  // ---- critters ------------------------------------------------------------------------------------------------
  const owls: { x: number; y: number; z: number; ry: number }[] = []
  const owl = (p: V3, face: number) => owls.push({ x: p[0], y: p[1], z: p[2], ry: face })
  const rp = lm.ruins.perches ?? []
  for (const k of [0, 3, rp.length - 1]) if (rp[k]) owl(worldPoint(ruins, rp[k]), IN + (rand() - 0.5))
  const cp = lm.cipher.perches ?? []
  for (const k of [2, 6]) if (cp[k]) owl(worldPoint(cipher, cp[k]), IN + (rand() - 0.5))
  const gp = lm.great.perches ?? []
  for (const k of [0, 2, 4]) if (gp[k]) owl(worldPoint(great, gp[k]), IN + (rand() - 0.5) * 1.5)
  {
    const tp = vig.find((v) => v.name === 'telescope')!.at
    owl(worldPoint(tp, [0.15, 1.95, 0]), tp.yaw)
  }
  // a few giants by the trails have an owl on a low bough
  let gOwls = 0
  BIOME_GIANTS.forEach((gt, i) => {
    if (gOwls >= 5 || i % 4 !== 1) return
    if (trailDist(gt.u, gt.v) > 30 && (gt.u > 320 || Math.abs(gt.v) > 30)) return
    const spec = giantSpecs[gt.kind]
    const p = spec.perches[i % spec.perches.length]
    const c = Math.cos(gt.yaw), s = Math.sin(gt.yaw)
    const px = p[0] * gt.s, pz = p[2] * gt.s
    const it = { x: gt.x + px * c + pz * s, y: g(gt.x, gt.z) - 0.35 + p[1] * gt.s, z: gt.z - px * s + pz * c, ry: yawOf(-gt.x, -gt.z) }
    owls.push(it)
    const o = ofGiant.get(i)
    if (o) o.owl = it
    gOwls++
  })
  // owl boxes get a resident on the roof now and then
  owlBoxes.forEach((b, i) => {
    if (i % 4 === 1) owls.push({ x: b.x, y: b.y + 3.02, z: b.z, ry: b.ry ?? 0 })
  })

  const deer: { x: number; y: number; z: number; ry: number; stag: boolean; s: number }[] = []
  for (const [du, dv, face, stag, s] of [[-4, -3, 0.6, false, 1], [3, 4, 2.4, true, 1.12], [6, -6, -1.2, false, 0.95], [-2, 8, 3.6, false, 0.7]] as [number, number, number, boolean, number][]) {
    const x = wX(S.meadow.u + du, S.meadow.v + dv), z = wZ(S.meadow.u + du, S.meadow.v + dv)
    deer.push({ x, y: g(x, z) - 0.03, z, ry: face, stag, s })
  }

  const motes: { x: number; y: number; z: number; ph: number }[] = []
  for (let i = 0; i < 150; i++) {
    const v = RAVINE.v0 + 30 + rand() * (RAVINE.v1 - RAVINE.v0 - 50)
    const u = ravineU(v) + (rand() - 0.5) * 18
    const x = wX(u, v), z = wZ(u, v)
    motes.push({ x, y: g(x, z) + 0.6 + rand() * 3.2, z, ph: rand() * TAU })
  }
  for (let i = 0; i < 34; i++) {
    const ang = rand() * TAU, d = 8 + rand() * 18
    const x = S.great.x + Math.cos(ang) * d, z = S.great.z + Math.sin(ang) * d
    motes.push({ x, y: g(x, z) + 1.2 + rand() * 7, z, ph: rand() * TAU })
  }
  for (const c of [S.glade, S.cipher]) {
    for (let i = 0; i < 14; i++) {
      const ang = rand() * TAU, d = rand() * 10
      const x = c.x + Math.cos(ang) * d, z = c.z + Math.sin(ang) * d
      motes.push({ x, y: g(x, z) + 0.8 + rand() * 2.5, z, ph: rand() * TAU })
    }
  }

  // ---- ground decals: trails, the frozen stream and pond, moss and leaf patches ----------------------------
  // trails, the glade's reading circle and the Great Tree's doorway apron fade out at their edges (vertex alpha)
  const TRAIL_C = new THREE.Color('#cdc6c6'), APRON_C = new THREE.Color('#ab9d90')
  const trailGeos = TRAILS.map((t, i) => featherStrip(t.pts.map(([u, v]) => [wX(u, v), wZ(u, v)] as [number, number]), t.w, TRAIL_C, 0.07, 2.5, i * 1.7))
  trailGeos.push(featherDisc(wX(S.great.u - 10.5, S.great.v), wZ(S.great.u - 10.5, S.great.v), 4.4, APRON_C, 0.075, 0.22, 3))
  trailGeos.push(featherDisc(S.glade.x, S.glade.z, 5.8, TRAIL_C, 0.07, 0.1, 5))
  const trails = mergeGeometries(trailGeos, false)!
  const streamPts: [number, number][] = []
  for (let v = RAVINE.v0 + 16; v <= POND.v - POND.r + 1; v += 4) streamPts.push([wX(ravineU(v), v), wZ(ravineU(v), v)])
  const stream = groundStrip(streamPts, 3.0, { lift: 0.06, step: 2 })
  const pond = groundDisc(S.pond.x, S.pond.z, POND.r + 0.6, { seg: 30, rings: 3, lift: 0.04, wobble: 0.12, seed: 9, flatY: POND.y })
  // moss carpets and rusty leaf drifts round the giants' feet (vertex-coloured discs)
  const patches: THREE.BufferGeometry[] = []
  const mossC = new THREE.Color('#40704f'), mossD = new THREE.Color('#2f5544'), rustC = new THREE.Color('#9a5a34')
  const patch = (x: number, z: number, r: number, c: THREE.Color, seed: number) => patches.push(featherDisc(x, z, r, c, 0.05 + (seed % 3) * 0.006, 0.38, seed, 14))
  BIOME_GIANTS.forEach((gt, i) => {
    const to = RAIL_FATE.get(i)
    if (to === null) return
    const x = to?.x ?? gt.x, z = to?.z ?? gt.z
    const ang = gt.yaw + 1.1
    patch(x + Math.cos(ang) * 4.5 * gt.s, z + Math.sin(ang) * 4.5 * gt.s, 3.2 + (i % 3), i % 2 ? mossC : mossD, i)
    if (i % 3 === 0) patch(x - Math.cos(ang) * 6 * gt.s, z - Math.sin(ang) * 6 * gt.s, 2.4, rustC, i + 50)
  })
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * TAU
    const x = S.great.x + Math.cos(ang) * (10.5 + (i % 3) * 3.5), z = S.great.z + Math.sin(ang) * (10.5 + (i % 3) * 3.5)
    patch(x, z, 2.6 + (i % 2), i % 3 ? mossC : rustC, 100 + i)
  }
  const ground = mergeGeometries(patches, false)!

  // ---- the railway takes its giants (RAIL_FATE), after every draw ------------------------------------------------
  // The one left out goes with its trunk's collider, its lanterns and its owl. The one moved takes them along, to the
  // ground where it stands now, and what stands there goes as the draws would have kept it off a giant: a tree within
  // 7 m (times the giant's scale), anything else on its trunk's footprint and 0.6 m round it, each with its collider
  // (the oak at θ 113.9 stands now on a boulder, a fern and a bare tree's ground).
  {
    const gone = new Set<object>()
    const standing = [posts, stakes, benches, bookPiles, pageItems, ...stacks, owlBoxes, signs, freeLibs, pillars, waystones, fence, holly, logs, stumps, boulders, snowberry, ferns, mushRed, mushGlow, leafPiles, fairy, squirrels]
    for (const [i, to] of RAIL_FATE) {
      const o = ofGiant.get(i)!
      const mine: { x: number; y: number; z: number }[] = [o.item, o.col, ...o.lanterns, ...(o.owl ? [o.owl] : [])]
      if (!to) {
        for (const m of mine) gone.add(m)
        continue
      }
      const dx = to.x - o.item.x, dz = to.z - o.item.z, dy = g(to.x, to.z) - g(o.item.x, o.item.z)
      for (const m of mine) Object.assign(m, { x: m.x + dx, y: m.y + dy, z: m.z + dz })
      const on = (it: { x: number; z: number }, r: number) => (it.x - to.x) ** 2 + (it.z - to.z) ** 2 < r * r
      const tree = 7 * o.item.s!, foot = giantSpecs[o.kind].trunkR * o.item.s! + 0.6
      for (const list of [young, bare, birch]) for (const it of list) if (on(it, tree)) gone.add(it)
      for (const list of standing) for (const it of list) if (on(it, foot)) gone.add(it)
    }
    const spots = new Set<string>()
    for (const list of [young, bare, birch, ...standing]) for (const it of list) if (gone.has(it)) spots.add(`${it.x},${it.z}`)
    const sift = <T extends object>(list: T[], keep = (m: T) => !gone.has(m)) => list.splice(0, list.length, ...list.filter(keep))
    for (const list of [...giants, young, bare, birch, ...standing, lanternsHung, owls]) sift<object>(list)
    sift(cols, (c) => !gone.has(c) && !spots.has(`${c.x},${c.z}`))
  }

  // colliders for the bridge, built in the sector (needs the deck height)
  return {
    lands,
    gate,
    ruins,
    cipher,
    great,
    ridge,
    logAt,
    bridge: { at: bAt, span, deckY: rimY + 0.75, floorY, groundAt },
    giants,
    // the families without colliders keep their footprints 6 m off the railway (train.md §4.3); the others are
    // checked where they are placed, with their colliders
    lanternsHung: keepClear(lanternsHung, 0.3),
    posts,
    stakes,
    benches,
    bookPiles: keepClear(bookPiles, 0.4),
    pageItems: keepClear(pageItems, 1.2),
    stacks,
    owlBoxes,
    signs,
    finger,
    freeLibs,
    pillars,
    waystones,
    fence,
    young,
    bare,
    birch,
    holly: keepClear(holly, 1.6),
    logs,
    stumps,
    boulders,
    snowberry: keepClear(snowberry, 1.55),
    ferns: keepClear(ferns, 1.75),
    mushRed: keepClear(mushRed, 0.65),
    mushGlow: keepClear(mushGlow, 0.7),
    leafPiles: keepClear(leafPiles, 1.55),
    fairy: keepClear(fairy, 3.6),
    far,
    farLanterns,
    vig,
    owls: keepClear(owls, 0.35),
    deer,
    squirrels: keepClear(squirrels, 0.3),
    motes,
    trails,
    stream,
    pond,
    ground,
    cols,
  }
}

export { OUT, IN, CW }
