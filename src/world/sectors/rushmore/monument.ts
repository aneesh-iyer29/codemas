/**
 * Mount Rushmore, Codemas edition: the granite massif the faces are carved into, the carved heads themselves
 * (placeholders until scans arrive), and the visitor site in front of it (Grand View Terrace, the Avenue of
 * Flags, a visitor kiosk, the sculptor's studio and the leftover scaffolding).
 *
 * Everything here is in the monument's local frame: origin at the cliff's foot (world y = ground − 0.5), +z
 * toward the tree (the approach), x across the face. The local ground on the POI pad sits at y = +0.5.
 */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import { groundHeight } from '../../shape'
import { Asm, C, rand, rockGeo, type Built, type ColorFn } from './asm'
import * as P from './props'
import { SITE_PINES, SITE_STONES, siteAt } from './poi'

export type Frame = { x: number; y: number; z: number; yaw: number }
export type MCol =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; rx?: number; ry?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
  /** a trimesh in the monument's frame, with Rapier trimesh flags */
  | { kind: 'mesh'; vertices: Float32Array; indices: Uint32Array; flags: number }

/**
 * Rapier's FIX_INTERNAL_EDGES (with MERGE_DUPLICATE_VERTICES): no bumps where a walker crosses from one triangle to
 * the next, and the faces collide one-sided, from the side their winding faces.
 */
const TRIMESH_FIX_INTERNAL_EDGES = 144

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Smooth pseudo-noise in about −1..1 (sum of warped sines: cheap, deterministic, no tables). */
function noise3(x: number, y: number, z: number) {
  return (
    Math.sin(x + 1.3 * Math.sin(z * 0.7 + 0.4)) * Math.cos(y * 0.9 + Math.sin(x * 0.6)) +
    0.5 * Math.sin(x * 1.9 + z * 1.7 + y * 0.5) +
    0.25 * Math.sin(y * 3.1 - x * 2.3 + z * 2.9)
  ) / 1.75
}

// ---------------------------------------------------------------------------------------------------------
// Granite

const GR = C('#ab9c91'), GR_DK = C('#625953'), GR_LT = C('#d3c7bb'), GR_PINK = C('#c3a193'), LICHEN = C('#8b8a68'), STREAK = C('#76706b'), CRACK = C('#47413e')

type Crack = { x: number; y0: number; y1: number; w: number }
/** Weathered granite: warm feldspar patches, rain streaks down the walls, lichen, dark joints and undersides. */
export function graniteFn(seed: number, light = 0, cracks: Crack[] = []): ColorFn {
  return (p, n, out) => {
    out.copy(GR)
    const big = Math.sin(p.x * 0.11 + seed) * Math.cos(p.y * 0.09 - seed * 0.7) + 0.6 * Math.sin(p.z * 0.13 + p.x * 0.05 + seed * 2)
    out.lerp(GR_PINK, 0.3 + 0.25 * big)
    const streak = Math.sin(p.x * 0.85 + 2.2 * Math.sin(p.y * 0.05 + seed))
    if (streak > 0.7 && n.y < 0.5) out.lerp(STREAK, (streak - 0.7) * 2.2)
    const li = Math.sin(p.x * 0.37 + p.y * 0.21 + seed * 3) * Math.sin(p.z * 0.41 - p.y * 0.17)
    if (li > 0.55) out.lerp(LICHEN, (li - 0.55) * 1.5)
    if (light) out.lerp(GR_LT, light)
    for (const c of cracks) {
      if (p.y < c.y0 || p.y > c.y1 || n.z < 0.15) continue
      const off = Math.abs(p.x - (c.x + 0.7 * Math.sin(p.y * 0.35 + c.x)))
      if (off < c.w) out.lerp(CRACK, 0.85 * (1 - off / c.w) * sstep(c.y0, c.y0 + 1.5, p.y) * sstep(c.y1, c.y1 - 1.5, p.y))
    }
    if (n.y < -0.15) out.lerp(GR_DK, 0.5)
    out.multiplyScalar(0.93 + 0.08 * Math.sin(p.x * 3.1 + p.y * 2.3) * Math.sin(p.z * 2.7 - p.y * 3.3))
  }
}

type BlockOpts = { cell?: number; lump?: number; rib?: number; ribK?: number; top?: number; round?: number; lumpF?: number; buried?: boolean }

/**
 * A granite block (w × h × d, centred) whose walls carry vertical joint columns and sheeting ledges, whose
 * mass is lumpy, whose top undulates and whose upper rim is rounded off. Displacement runs along each face's
 * outward axis, so the walls stay walls (no radial smearing) and seams between faces stay closed. A block set into
 * the ground keeps its base flat; one that hangs on a wall (`buried: false`) gets a lumpy, rounded underside too.
 */
export function graniteBlock(w: number, h: number, d: number, seed: number, o: BlockOpts = {}) {
  const cell = o.cell ?? 1.7
  const box = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w / cell)), Math.max(2, Math.round(h / cell)), Math.max(2, Math.round(d / cell)))
  box.deleteAttribute('normal')
  box.deleteAttribute('uv')
  const g = mergeVertices(box)
  const p = g.attributes.position
  const hw = w / 2, hh = h / 2, hd = d / 2
  const lump = o.lump ?? 1.6, rib = o.rib ?? 0.9, k = o.ribK ?? 0.55, topA = o.top ?? 1.2, round = o.round ?? 3, lf = o.lumpF ?? 0.16
  const buried = o.buried ?? true
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const dx = Math.abs(x) > hw - 1e-3 ? Math.sign(x) : 0
    const dy = Math.abs(y) > hh - 1e-3 ? Math.sign(y) : 0
    const dz = Math.abs(z) > hd - 1e-3 ? Math.sign(z) : 0
    if (dy < 0 && buried) continue // the buried base stays put
    let disp = lump * noise3(x * lf + seed, y * lf, z * lf - seed)
    if (dx || dz) {
      const u = dz ? x : z
      disp += rib * (Math.pow(Math.abs(Math.sin(u * k + 1.7 * Math.sin(y * 0.11 + seed) + seed)), 0.5) - 0.6)
      disp += 0.4 * rib * Math.sin(y * 0.8 + 2 * Math.sin(u * 0.2 + seed))
    }
    const len = Math.hypot(dx, dy, dz) || 1
    x += (dx / len) * disp
    y += (dy / len) * disp
    z += (dz / len) * disp
    if (dy > 0) y += topA * noise3(x * 0.09 - seed, 3.1, z * 0.09 + seed)
    else if (dy < 0) y -= 0.7 * topA * Math.abs(noise3(x * 0.11 + seed, -2.3, z * 0.11 - seed))
    const t = sstep(0.72, 1, (y + hh) / h)
    x *= 1 - t * t * (round / hw)
    z *= 1 - t * t * (round / hd)
    if (!buried) {
      // round the lower rim off as well, a little less than the top
      const b = sstep(0.75, 1, (hh - y) / h)
      x *= 1 - b * b * ((0.7 * round) / hw)
      z *= 1 - b * b * ((0.7 * round) / hd)
    }
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}

/** Pull a block's vertices below `y0` (its own frame) up toward y0 by the factor k: a shallower foot, the rest as it was. */
function squashBelow(g: THREE.BufferGeometry, y0: number, k: number) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < y0) p.setY(i, y0 + (p.getY(i) - y0) * k)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Layout constants (local frame)

/**
 * The carved heads: position of each head's centre, its turn, and its scale (1 ≈ an 8.4 m head). They sit low
 * enough that, with the terrace's front at z 32, a visitor looks up at their eyes at under 48° from the parapet
 * and under 40° from mid-terrace (higher, the faces foreshorten and the brows hide the eyes). Head 1, seen from
 * straight in front, is the steepest: 45.8° from the parapet's edge and 39.7° from mid-terrace. That leaves little
 * room: raising it a quarter of a metre, or bringing the terrace's front half a metre forward, takes mid-terrace to 40°.
 */
export const FACE_LAYOUT: { x: number; y: number; z: number; tilt: number; scale: number }[] = [
  { x: -21, y: 24, z: 5.0, tilt: 0.2, scale: 1.5 },
  { x: -7.5, y: 25.5, z: 5.6, tilt: 0.06, scale: 1.58 },
  { x: 6, y: 24.1, z: 5.2, tilt: -0.08, scale: 1.52 },
  { x: 19.5, y: 22.9, z: 4.8, tilt: -0.22, scale: 1.46 },
]

// the front stands 32 m out so the faces aren't seen from right underneath; top is local y (world ground + 0.45)
const TERRACE = { x0: -16, x1: 16, z0: 32, z1: 42, top: 0.95 }
export const CRACK_AT = { x: -34, z: 3.3 }
export const BOULDER_AT = { x: 43, z: 10 }
export const PLAQUE_AT = { x: 0, z: TERRACE.z0 + 4.2 }

const CENTRE = { x: 0, z: -15.5, w: 76, h: 41, d: 31 }
const WING = { x: 51, z: -20, w: 32, h: 31, d: 28, yaw: 0.22 }

/** Front (+z face) of the massif at local x, ignoring the lumps. */
export function frontZ(x: number) {
  const ax = Math.abs(x)
  if (ax <= 38) return 0
  return -2.8 - 0.224 * (ax - 38.4)
}

// ---------------------------------------------------------------------------------------------------------
// The massif

export type Inst = { x: number; y: number; z: number; s: number; ry: number }
export type Monument = {
  cliff: Built; site: Built; avenue: THREE.BufferGeometry; cols: MCol[]; flags: { x: number; y: number; z: number; color: string }[]
  kioskY: number; studioY: number
  /** pines, junipers and loose rocks on the massif's flat shelves (instanced by the POI) */
  shelf: { pines: Inst[]; junipers: Inst[]; rocks: Inst[] }
}

let _shelfGeos: { pine: THREE.BufferGeometry; juniper: THREE.BufferGeometry; rock: THREE.BufferGeometry } | null = null
/** The props the shelves are dressed with (one geometry each, instanced). */
export const shelfGeometries = () => (_shelfGeos ??= { pine: P.ponderosa(777).prop.solid!, juniper: P.juniper(778).prop.solid!, rock: P.boulder(779).prop.solid! })

/**
 * The scree fan's colliders, from the drawn fan (a 50 × 12 m box on a 25 × 9 grid, its top displaced, set at
 * (−1, 0, 6.2)). Feet stand on the drawn top itself: a trimesh of the fan's top face. Under it a core of boxes fills
 * the fan, each on whole cells of the grid with its top 5 cm under the lowest vertex it covers (the top is flat
 * between vertices, so no box is ever above it) and close enough under it that no hollow a player fits in opens
 * beneath. Behind the crest a filler closes the gap between the fan and the cliff up to the crest: without it a
 * player walking up the fan dropped into that gap and couldn't jump out. Returns the drawn top, as a function of x, z.
 */
function fanColliders(fan: THREE.BufferGeometry, cols: MCol[]): (x: number, z: number) => number {
  const top = fan.groups.find((g) => g.materialIndex === 2)! // BoxGeometry's +y face
  const index = fan.index!.array, fp = fan.attributes.position
  const verts: number[] = [], tris: number[] = [], at = new Map<number, number>()
  const H = Array.from({ length: 10 }, () => new Array<number>(26).fill(0)) // top height at grid vertex [row z][column x]
  for (let k = top.start; k < top.start + top.count; k++) {
    const v = index[k]
    let j = at.get(v)
    if (j === undefined) {
      at.set(v, (j = verts.length / 3))
      verts.push(fp.getX(v) - 1, fp.getY(v), fp.getZ(v) + 6.2)
      H[Math.round(((fp.getZ(v) + 6) * 9) / 12)][Math.round((fp.getX(v) + 25) / 2)] = fp.getY(v)
    }
    tris.push(j)
  }
  cols.push({ kind: 'mesh', vertices: new Float32Array(verts), indices: new Uint32Array(tris), flags: TRIMESH_FIX_INTERNAL_EDGES })
  const gx = (i: number) => -26 + 2 * i, gz = (j: number) => 0.2 + (12 / 9) * j
  /**
   * Boxes from z0 to z1 under grid rows j0..j1: a column of cells whose lowest and highest vertices pass `keep` gets
   * one, its top 5 cm under the lowest vertex, and neighbours whose tops lie within 0.35 m of each other share a box.
   */
  const boxes = (j0: number, j1: number, z0: number, z1: number, keep: (lo: number, hi: number) => boolean) => {
    const runs: { i0: number; i1: number; lo: number; hi: number }[] = []
    let open = false
    for (let i = 0; i < 25; i++) {
      let lo = Infinity, hi = -Infinity
      for (let j = j0; j <= j1; j++) {
        for (const c of [i, i + 1]) {
          lo = Math.min(lo, H[j][c])
          hi = Math.max(hi, H[j][c])
        }
      }
      const t = lo - 0.05, run = runs[runs.length - 1]
      if (!keep(lo, hi)) open = false
      else if (open && Math.max(run.hi, t) - Math.min(run.lo, t) <= 0.35) {
        run.i1 = i + 1
        run.lo = Math.min(run.lo, t)
        run.hi = Math.max(run.hi, t)
      } else {
        runs.push({ i0: i, i1: i + 1, lo: t, hi: t })
        open = true
      }
    }
    for (const r of runs) cols.push({ kind: 'box', x: (gx(r.i0) + gx(r.i1)) / 2, y: r.lo / 2, z: (z0 + z1) / 2, hx: (gx(r.i1) - gx(r.i0)) / 2, hy: r.lo / 2, hz: (z1 - z0) / 2 })
  }
  // the core wherever the top rises 1.9 m (1.4 m over the ground: lower, no player fits under it anyway)
  for (const [j0, j1] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 6]]) boxes(j0, j1, gz(j0), gz(j1), (_lo, hi) => hi >= 1.9)
  // the filler behind the crest, back into the cliff's collider, wherever the crest is more than a step up from the ground
  boxes(0, 0, -1.6, gz(0), (lo) => lo >= 1.2)
  // the drawn top at (x, z) (held to the fan's edges), on the face's two triangles per cell (split from (i, j + 1) to (i + 1, j))
  return (x, z) => {
    const fi = Math.min(24.999, Math.max(0, (x + 26) / 2)), fj = Math.min(8.999, Math.max(0, ((z - 0.2) * 9) / 12))
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j
    return u + v <= 1
      ? H[j][i] + u * (H[j][i + 1] - H[j][i]) + v * (H[j + 1][i] - H[j][i])
      : H[j + 1][i + 1] + (1 - u) * (H[j + 1][i] - H[j + 1][i + 1]) + (1 - v) * (H[j][i + 1] - H[j + 1][i + 1])
  }
}

/**
 * The centre block's colliders, from its drawn front and back faces (`geo`: the block as graniteBlock built it, in its
 * own frame; the block sits at CENTRE, its base 3.5 m down). A core box fills the block, and boxes on it carry each
 * face where a walker meets it: one per column of the face's grid in front (behind the fan too), one per two columns
 * at the back. Each box's face stands where, over the band a walker touches (from 0.3 m under the floor in front of
 * it to 3.4 m over it, the top of a jump), the samples where it would stand more than 0.1 m proud of the drawn rock
 * (an invisible wall) weigh 1.5 times those where the rock would stand more than 0.25 m proud of it (the camera in
 * the rock). Every face is vertical, as a face leaning back reads as ground and a held jump climbs it, and each box
 * runs up to the panel's collider (or 7.2 m), so no ledge opens within a jump.
 */
function centreColliders(geo: THREE.BufferGeometry, cols: MCol[], gy: (x: number, z: number) => number) {
  const W = CENTRE.w, H = CENTRE.h + 3.5, D = CENTRE.d, Y0 = H / 2 - 3.5
  const nx = Math.round(W / 1.7), ny = Math.round(H / 1.7), sx = W / nx, sy = H / ny // graniteBlock's grid (cell 1.7)
  const X = (i: number) => CENTRE.x - W / 2 + i * sx
  // the faces' vertices, in the monument's frame, by grid column and row: away from the block's edges a face vertex
  // keeps its grid x and y and only moves along z
  const front = new Map<number, number>(), back = new Map<number, number>()
  const p = geo.attributes.position
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k)
    const i = Math.round((x + W / 2) / sx), j = Math.round((y + H / 2) / sy)
    if (i <= 0 || i >= nx || j > ny || Math.abs(x + W / 2 - i * sx) > 1e-4 || Math.abs(y + H / 2 - j * sy) > 1e-4) continue
    if (z > D / 2 - 4) front.set(i * 100 + j, z + CENTRE.z)
    else if (z < 4 - D / 2) back.set(i * 100 + j, z + CENTRE.z)
  }
  /** the drawn face's z at (x, y), on its two triangles per cell (the box's front and back faces split them differently) */
  const faceZ = (map: Map<number, number>, isFront: boolean, x: number, y: number) => {
    const fi = (x - X(0)) / sx, fj = (y - Y0 + H / 2) / sy
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j
    const f = (a: number, b: number) => map.get(a * 100 + b)!
    if (isFront) return u >= v ? f(i, j) + u * (f(i + 1, j) - f(i, j)) + v * (f(i + 1, j + 1) - f(i + 1, j)) : f(i, j) + v * (f(i, j + 1) - f(i, j)) + u * (f(i + 1, j + 1) - f(i, j + 1))
    return u + v <= 1 ? f(i, j) + u * (f(i + 1, j) - f(i, j)) + v * (f(i, j + 1) - f(i, j)) : f(i + 1, j + 1) + (1 - u) * (f(i, j + 1) - f(i + 1, j + 1)) + (1 - v) * (f(i + 1, j) - f(i + 1, j + 1))
  }
  /** a face for columns i0..i1 over the band above `floor`; `out` is the face's outward z (+1 front, −1 back) */
  const fit = (map: Map<number, number>, out: 1 | -1, i0: number, i1: number, floor: number) => {
    const zs: number[] = []
    for (let x = X(i0) + 0.1; x < X(i1); x += 0.4) for (let y = floor - 0.3; y <= floor + 3.4; y += 0.3) zs.push(out * faceZ(map, out > 0, x, y))
    let best = 0, cost = Infinity
    for (let z = Math.min(...zs) - 0.1; z <= Math.max(...zs) + 0.1; z += 0.02) {
      let c = 0
      for (const d of zs) c += d < z - 0.1 ? 1.5 * (z - 0.1 - d) : d > z + 0.25 ? d - z - 0.25 : 0
      if (c < cost) {
        cost = c
        best = z
      }
    }
    return out * best
  }
  // the floor in front of a face, within 2 m: the ground or, behind the fan, its crest (its top's highest, noise included)
  const crest = (x: number) => (x < -26 || x > 24 ? 0 : 0.45 + 3.25 * sstep(25, 18, Math.abs(x + 1)) + 0.25)
  const floorNear = (xa: number, xb: number, z: number, fan: boolean) => {
    let m = -Infinity
    for (let x = xa - 2; x <= xb + 2; x += 0.5) m = Math.max(m, gy(x, z), fan ? crest(x) : -Infinity)
    return m
  }
  const XW = CENTRE.x - W / 2 + 0.8, XE = CENTRE.x + W / 2 - 0.8 // the core's ends, as the block's collider always had
  const fronts: [number, number, number][] = [], backs: [number, number, number][] = []
  const i0 = Math.ceil((-29.6 - X(0)) / sx) // the crack's east buttress covers the face west of x −29.1
  for (let i = i0; i < nx - 1; i++) fronts.push([X(i), i === nx - 2 ? XE : X(i + 1), fit(front, 1, i, i + 1, floorNear(X(i), X(i + 1), 1, true))])
  for (let i = 1; i < nx - 1; i += 2) {
    const i1 = Math.min(nx - 1, i + 2)
    backs.push([i === 1 ? XW : X(i), i1 === nx - 1 ? XE : X(i1), fit(back, -1, i, i1, floorNear(X(i), X(i1), CENTRE.z - D / 2 - 0.5, false))])
  }
  const zf = Math.min(...fronts.map((f) => f[2])), zb = Math.max(...backs.map((b) => b[2]))
  cols.push({ kind: 'box', x: (XW + XE) / 2, y: CENTRE.h / 2, z: (zf + zb) / 2, hx: (XE - XW) / 2, hy: CENTRE.h / 2, hz: (zf - zb) / 2 })
  const TOP = 7.2
  for (const [xa, xb, z] of fronts) if (z - zf > 0.01) cols.push({ kind: 'box', x: (xa + xb) / 2, y: TOP / 2, z: (z + zf) / 2, hx: (xb - xa) / 2, hy: TOP / 2, hz: (z - zf) / 2 })
  for (const [xa, xb, z] of backs) if (zb - z > 0.01) cols.push({ kind: 'box', x: (xa + xb) / 2, y: TOP / 2, z: (z + zb) / 2, hx: (xb - xa) / 2, hy: TOP / 2, hz: (zb - z) / 2 })
}

export function buildMonument(f: Frame): Monument {
  const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw)
  const gy = (lx: number, lz: number) => groundHeight(f.x + lx * cos + lz * sin, f.z - lx * sin + lz * cos) - f.y
  const cols: MCol[] = []
  const R = rand(1776)

  // --- the cliff ----------------------------------------------------------------------------------------
  const a = new Asm()
  const cracks: Crack[] = [
    { x: -36, y0: 2, y1: 22, w: 1.1 }, { x: -31.5, y0: 16, y1: 38, w: 0.9 }, { x: 30.5, y0: 6, y1: 34, w: 1.0 }, { x: 35.5, y0: 1, y1: 18, w: 1.0 },
    { x: -14, y0: 3, y1: 11, w: 0.8 }, { x: 13, y0: 2, y1: 12, w: 0.8 }, { x: -48, y0: 4, y1: 24, w: 1.1 }, { x: -60, y0: 2, y1: 16, w: 1.0 },
    { x: 46, y0: 3, y1: 25, w: 1.1 }, { x: 58, y0: 2, y1: 17, w: 1.0 },
  ]
  const granite = graniteFn(3, 0, cracks)
  // centre block (its base is buried 3.5 m)
  const centre = graniteBlock(CENTRE.w, CENTRE.h + 3.5, CENTRE.d, 1.3, { lump: 1.7, rib: 1.0, top: 1.4 })
  a.add(centre, granite, { pos: [CENTRE.x, (CENTRE.h + 3.5) / 2 - 3.5, CENTRE.z] })
  centreColliders(centre, cols, gy)
  // the receding wings
  for (const s of [-1, 1]) {
    const wx = s * WING.x, yaw = s * WING.yaw
    a.add(graniteBlock(WING.w, WING.h + 3.5, WING.d, 4.1 + s, { lump: 1.9, rib: 1.1, top: 1.8 }), granite, { pos: [wx, (WING.h + 3.5) / 2 - 3.5, WING.z], rot: [0, yaw, 0] })
    cols.push({ kind: 'box', x: wx, y: WING.h / 2, z: WING.z, hx: WING.w / 2 - 0.8, hy: WING.h / 2, hz: WING.d / 2 - 0.8, ry: yaw })
    // a lower shoulder behind each wing
    a.add(graniteBlock(26, 22, 24, 9 + s, { lump: 2.2, rib: 0.8, top: 2 }), granite, { pos: [s * 36, 8.5, s < 0 ? -34 : -30], rot: [0, s * 0.3, 0] })
  }
  // a granite dome at the west end (the east end stays open for the miners' camp)
  a.add(roughen(new THREE.IcosahedronGeometry(1, 3), 0.12, 2.3, 6), granite, { pos: [-70, 1, -24], scale: [12, 13, 13] })
  cols.push({ kind: 'cyl', x: -70, y: 6, z: -24, r: 10.5, hh: 7 })
  // back slope: the mountain falls away behind as a long granite shoulder (clear of the mine yard to the east)
  a.add(roughen(new THREE.IcosahedronGeometry(1, 4), 0.1, 2.6, 21), granite, { pos: [-12, -1, -40], scale: [44, 27, 22] })
  // summit knobs breaking the skyline
  const knobs: [number, number, number, number, number][] = [
    [-31, 41, -11, 10, 0.5], [-13, 43, -16, 12, 0.55], [9, 42.5, -12, 11, 0.52], [27, 40.5, -16, 10, 0.5], [-2, 44.5, -21, 10, 0.62], [-22, 43.5, -23, 9, 0.55],
    [18, 43.5, -23, 9.5, 0.55], [-46, 31, -19, 9, 0.52], [-58, 29.5, -24, 8, 0.5], [47, 30.5, -18, 9.5, 0.52], [59, 29, -23, 8, 0.5], [-36, 21.5, -36, 9, 0.45], [36, 21.5, -32, 9, 0.45],
  ]
  for (const [x, y, z, r, k] of knobs) a.add(roughen(new THREE.IcosahedronGeometry(1, 3), 0.2, 2.4, x), granite, { pos: [x, y, z], scale: [r, r * k, r * 0.85], rot: [0, x * 0.37, 0] })

  // the worked panel the heads are carved from: smoother, paler rock standing proud of the face, and the shelf the
  // collars rest on. Both run at least 0.5 m past the outer heads at every height, and the panel's rounded underside
  // sinks into the shelf, so no head's hidden sides show beside it or under a collar
  const pale = graniteFn(5, 0.3)
  a.add(graniteBlock(57.5, 25.5, 7, 31, { lump: 1.1, rib: 0.3, top: 0.8, round: 3.5, cell: 1.4, lumpF: 0.22, buried: false }), pale, { pos: [-0.25, 22.75, 0.3] })
  a.add(graniteBlock(24, 12, 6, 32, { lump: 1.2, rib: 0.4, top: 1.2, round: 3, cell: 1.5, lumpF: 0.25, buried: false }), pale, { pos: [-19, 33, -0.4], rot: [0, 0.06, 0] })
  a.add(graniteBlock(20, 10, 6, 33, { lump: 1.2, rib: 0.4, top: 1.2, round: 3, cell: 1.5, lumpF: 0.25, buried: false }), pale, { pos: [15, 32, -0.4], rot: [0, -0.05, 0] })
  // The shelf's foot is pulled up (its top, where the collars rest, is untouched) so it hangs at least 5 m above the
  // top of the scree: a player standing there has 3.4 m of air above the eyes, and 1.8 m at the top of a jump
  a.add(squashBelow(graniteBlock(57, 9, 8.5, 34, { lump: 1.0, rib: 0.5, top: 1.0, round: 2.5, cell: 1.5, lumpF: 0.2, buried: false }), 0.5, 0.4), graniteFn(8, 0.18), { pos: [0, 10.5, 1.2] })
  cols.push({ kind: 'box', x: -0.25, y: 22.5, z: 0.6, hx: 28.75, hy: 15.5, hz: 3.6 })
  // under each head a collar of rock, its front sloping back under the chin and its top rising into the panel. It sits
  // wholly inside the carved collar and the shelf, so it only shows under a placeholder head, whose neck it holds up
  FACE_LAYOUT.forEach((h, i) => {
    const s = h.scale
    a.add(graniteBlock(4.6 * s, 3 * s, 2.6 * s, 50 + i, { lump: 0.45, rib: 0.2, top: 0.3, round: 1.5, cell: 1.1, lumpF: 0.35 }), pale, { pos: [h.x - 1.72 * s * Math.sin(h.tilt), h.y - 5.86 * s, h.z - 1.72 * s * Math.cos(h.tilt)], rot: [0.52, h.tilt, 0] })
  })
  // ledges: snow shelves across the walls (the one west of the panel level with head 0's chin)
  const ledges: [number, number, number, number][] = [[-52, 18, 11, 2.2], [-61, 9, 8, 2.0], [53, 20, 11, 2.2], [61, 9.5, 8, 2.0], [-33, 19.5, 7, 1.8], [33, 22, 7, 1.8]]
  ledges.forEach(([x, y, len, dep], i) => {
    const fz = frontZ(x) + 0.4
    const yaw = Math.abs(x) > 38 ? Math.sign(x) * WING.yaw : 0
    a.add(graniteBlock(len, 2.2, dep, 60 + i, { lump: 0.6, rib: 0.4, top: 0.4, round: 0.8, cell: 1.1, lumpF: 0.4, buried: false }), granite, { pos: [x, y, fz + dep / 2 - 0.6], rot: [0, yaw, 0] })
  })

  // the crack: a tall cleft at the base, two buttresses flanking a dark slot
  for (const s of [-1, 1]) {
    a.add(graniteBlock(3.4, 9.5, 6.6, 70 + s, { lump: 0.5, rib: 0.4, top: 0.6, round: 1.2, cell: 1 }), granite, { pos: [CRACK_AT.x + s * 3.3, 4.25, 2.1] })
    cols.push({ kind: 'box', x: CRACK_AT.x + s * 3.3, y: 4.5, z: 2.1, hx: 1.6, hy: 4.5, hz: 3.2 })
  }
  a.box(3.4, 8.6, 0.5, '#2a2624', [CRACK_AT.x, 4.4, 1.9])
  // the slot's dark back is as solid as the rock around it
  cols.push({ kind: 'box', x: CRACK_AT.x, y: 4.4, z: 0.25, hx: 1.7, hy: 4.4, hz: 1.9 })
  a.box(3.2, 2.0, 0.4, '#3a3532', [CRACK_AT.x, 8.2, 2.3], [0.5, 0, 0])
  a.add(rockGeo(3, 1), graniteFn(15, 0.1), { pos: [CRACK_AT.x, 9.4, 2.6], scale: [2.1, 1.3, 1.9] })

  // scree fan below the faces (walkable) and the talus along the whole foot
  const fan = new THREE.BoxGeometry(50, 1, 12, 25, 1, 9)
  {
    const fp = fan.attributes.position
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i)
      const t = (z + 6) / 12 // 0 at the wall, 1 at the toe
      const edge = sstep(25, 18, Math.abs(x))
      const top = 0.45 + 3.25 * Math.pow(1 - t, 1.25) * edge + 0.25 * noise3(x * 0.4, 0, z * 0.5)
      fp.setY(i, y > 0 ? top : -0.6)
    }
    fan.computeVertexNormals()
  }
  a.add(fan, graniteFn(9, 0.25), { pos: [-1, 0, 6.2] })
  const fanTopAt = fanColliders(fan, cols)
  const fanTop = (x: number, z: number) => {
    const t = (z - 0.2) / 12
    if (t < 0 || t > 1) return 0.5
    return 0.45 + 3.25 * Math.pow(1 - t, 1.25) * sstep(25, 18, Math.abs(x + 1))
  }
  const rockCol = graniteFn(13, 0.12)
  for (let i = 0; i < 120; i++) {
    const x = -68 + R() * 136
    const z = frontZ(x) + 0.8 + Math.pow(R(), 1.6) * 10
    if (Math.abs(x - CRACK_AT.x) < 5.5 && z < 7.5) continue
    if (x > 28 && x < 40.5 && z < 9.5) continue
    if (Math.hypot(x - BOULDER_AT.x, z - BOULDER_AT.z) < 6.5) continue
    const onFan = Math.abs(x + 1) < 23 && z > 0.6
    const s = (onFan ? 0.35 : 0.45) + Math.pow(R(), 2.2) * (onFan ? 1.1 : 2.1)
    const y = (onFan ? fanTop(x, z) : gy(x, z)) - s * 0.3
    const rot: [number, number, number] = [R() * 0.6, R() * 6.3, R() * 0.6]
    const scale: [number, number, number] = [s * (0.9 + R() * 0.5), s * (0.6 + R() * 0.3), s * (0.9 + R() * 0.4)]
    const rock = rockGeo(1 + (i % 9), 1)
    a.add(rock, rockCol, { pos: [x, y, z], rot, scale })
    if (s > 1.45 && !onFan) cols.push({ kind: 'cyl', x, y: y + s * 0.4, z, r: s * 0.85, hh: s * 0.55 })
    // one on the fan whose drawn top stands 0.8 m or more over the fan is solid: its own drawn triangles collide
    if (onFan) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(...scale))
      const p = rock.attributes.position, v = new THREE.Vector3(), vertices = new Float32Array(p.count * 3)
      let over = -Infinity
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k).applyMatrix4(m)
        vertices.set([v.x, v.y, v.z], k * 3)
        over = Math.max(over, v.y - fanTopAt(v.x, v.z))
      }
      if (over >= 0.8) cols.push({ kind: 'mesh', vertices, indices: Uint32Array.from({ length: p.count }, (_, k) => k), flags: TRIMESH_FIX_INTERNAL_EDGES })
    }
  }
  // the east-end boulder (a hiding spot sits beside it)
  {
    const bx = BOULDER_AT.x, bz = BOULDER_AT.z, by = gy(bx, bz)
    a.add(roughen(new THREE.IcosahedronGeometry(1, 2), 0.16, 1.8, 5), graniteFn(17, 0.1), { pos: [bx, by + 1.6, bz], scale: [3.3, 2.6, 2.9], rot: [0, 0.5, 0] })
    a.add(rockGeo(4, 1), rockCol, { pos: [bx + 2.6, by + 0.3, bz + 1.8], scale: [1.2, 0.8, 1.1] })
    cols.push({ kind: 'cyl', x: bx, y: by + 1.6, z: bz, r: 3.1, hh: 1.8 })
  }

  const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  const cliff = a.build()

  // pines, junipers and rocks on the flat shelves of the massif (never on the rim right above the faces)
  const shelf: Monument['shelf'] = { pines: [], junipers: [], rocks: [] }
  {
    const tops = massifTops(cliff.prop.solid!)
    const RS = rand(4242)
    const taken: [number, number][] = []
    for (let i = 0; i < 1400 && taken.length < 64; i++) {
      const lx = -92 + RS() * 184, lz = -68 + RS() * 64
      const t = tops(lx, lz)
      if (!t || t.h < 7 || t.span > 8) continue
      if (Math.abs(lx) < 34 && lz > -7) continue
      if (taken.some(([x, z]) => (x - lx) ** 2 + (z - lz) ** 2 < 30)) continue
      taken.push([lx, lz])
      const k = RS()
      if (t.span > 4) {
        // steeper flanks: big boulders bedded deep into the slope
        const s = 1.0 + RS() * 0.7
        shelf.rocks.push({ x: lx, y: t.c - 0.55 * s, z: lz, s, ry: RS() * 6.3 })
        continue
      }
      if (t.span < 1.6 && k < 0.42) shelf.pines.push({ x: lx, y: t.h - 0.7, z: lz, s: 0.55 + RS() * 0.4, ry: RS() * 6.3 })
      else if (k < 0.75) shelf.junipers.push({ x: lx, y: t.h - 0.35, z: lz, s: 0.6 + RS() * 0.6, ry: RS() * 6.3 })
      else shelf.rocks.push({ x: lx, y: t.h - 0.25, z: lz, s: 0.5 + RS() * 0.9, ry: RS() * 6.3 })
    }
  }

  // --- the visitor site ---------------------------------------------------------------------------------
  const b = new Asm()
  const paverA = '#aeaaa6', paverB = '#a09c98', bronze = '#7a5f3a', wood = '#8a6446', woodDk = '#5f4330', iron = '#2f3133', white = '#e9e5dd', gold = '#d9b85a'
  const T = TERRACE
  const tw = T.x1 - T.x0, td = T.z1 - T.z0, tcx = (T.x0 + T.x1) / 2, tcz = (T.z0 + T.z1) / 2
  // terrace: a granite platform with swept paving, a parapet toward the mountain and steps down to the avenue
  b.box(tw, T.top + 0.6, td, granite, [tcx, (T.top - 0.6) / 2, tcz])
  cols.push({ kind: 'box', x: tcx, y: T.top / 2, z: tcz, hx: tw / 2, hy: T.top / 2, hz: td / 2 })
  for (let z = T.z0 + 1.6, i = 0; z < T.z1 - 0.6; z += 1.25, i++) b.box(tw - 1.2, 0.08, 1.1, i % 2 ? paverA : paverB, [tcx, T.top + 0.03, z], 0, { bare: true })
  b.box(tw + 0.4, 0.95, 0.7, granite, [tcx, T.top + 0.47, T.z0 + 0.35])
  b.box(tw + 0.7, 0.16, 0.95, '#c4bcb3', [tcx, T.top + 1.0, T.z0 + 0.35])
  cols.push({ kind: 'box', x: tcx, y: T.top + 0.55, z: T.z0 + 0.35, hx: tw / 2 + 0.3, hy: 0.55, hz: 0.45 })
  for (const s of [-1, 1]) {
    b.box(0.7, 0.75, td - 1, granite, [s * (tw / 2 - 0.05), T.top + 0.37, tcz + 0.5])
    b.box(0.95, 0.14, td - 0.8, '#c4bcb3', [s * (tw / 2 - 0.05), T.top + 0.8, tcz + 0.5])
  }
  cols.push({ kind: 'box', x: T.x0, y: T.top + 0.45, z: tcz + 0.5, hx: 0.45, hy: 0.45, hz: td / 2 - 0.5 }, { kind: 'box', x: T.x1, y: T.top + 0.45, z: tcz + 0.5, hx: 0.45, hy: 0.45, hz: td / 2 - 0.5 })
  b.box(10, 0.5, 1.1, granite, [0, 0.58, T.z1 + 0.5])
  // coin telescopes along the parapet, each aimed up at the eyes of the head beyond it (the carved eyes sit about
  // 3.4 m in front of a head's centre and 0.74 m below it, per unit of scale)
  for (const [i, x] of [-12, -6.5, 6.5, 12].entries()) {
    const h = FACE_LAYOUT[i], y = T.top + 1.32, z = T.z0 + 1.5
    const dx = h.x + 3.4 * h.scale * Math.sin(h.tilt) - x, dy = h.y - 0.74 * h.scale - y, dz = h.z + 3.4 * h.scale * Math.cos(h.tilt) - z
    b.cyl(0.2, 0.26, 0.12, iron, [x, T.top + 0.06, z])
    b.cyl(0.07, 0.09, 1.15, '#3d5a48', [x, T.top + 0.62, z])
    b.at([x, y, z], [Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0], () => {
      b.box(0.5, 0.32, 0.56, '#3f6b4f', [0, 0, 0])
      b.box(0.56, 0.08, 0.66, '#2f5240', [0, 0.19, -0.02])
      for (const e of [-0.12, 0.12]) b.cyl(0.07, 0.07, 0.2, iron, [e, 0.02, 0.36], [Math.PI / 2, 0, 0], 8)
      for (const e of [-0.12, 0.12]) b.cyl(0.1, 0.1, 0.12, '#24282a', [e, 0, -0.32], [Math.PI / 2, 0, 0], 8)
      b.box(0.18, 0.2, 0.12, gold, [0.32, -0.04, 0.05])
    })
    cols.push({ kind: 'cyl', x, y: T.top + 0.7, z, r: 0.32, hh: 0.7 })
  }
  // the plaque: bronze on a granite plinth, facing the approach
  b.box(3.9, 0.9, 1.3, granite, [PLAQUE_AT.x, T.top + 0.45, PLAQUE_AT.z])
  b.box(3.6, 1.5, 0.22, bronze, [PLAQUE_AT.x, T.top + 1.45, PLAQUE_AT.z + 0.25], [-0.3, 0, 0])
  b.box(3.8, 0.12, 0.3, '#5d482b', [PLAQUE_AT.x, T.top + 2.18, PLAQUE_AT.z + 0.04], [-0.3, 0, 0])
  cols.push({ kind: 'box', x: PLAQUE_AT.x, y: T.top + 0.8, z: PLAQUE_AT.z + 0.1, hx: 1.95, hy: 0.8, hz: 0.65 })
  // benches facing the mountain
  const bench = (x: number, y: number, z: number, yaw: number) => {
    b.at([x, y, z], yaw, () => {
      for (const e of [-0.85, 0.85]) b.box(0.32, 0.42, 0.5, granite, [e, 0.21, 0])
      b.box(2.2, 0.1, 0.52, wood, [0, 0.47, 0])
      b.box(2.2, 0.42, 0.08, wood, [0, 0.82, 0.27], [-0.12, 0, 0])
      for (const e of [-0.85, 0.85]) b.box(0.08, 0.5, 0.08, woodDk, [e, 0.68, 0.28])
    })
    cols.push({ kind: 'box', x, y: y + 0.5, z, hx: 1.1, hy: 0.5, hz: 0.35, ry: yaw })
  }
  // at the back, clear of the plaque and whoever is reading it
  for (const x of [-11, -4.5, 4.5, 11]) bench(x, T.top, T.z1 - 2.5, 0)
  // lamp posts
  const lamp = (x: number, y: number, z: number) => {
    b.cyl(0.16, 0.2, 0.4, iron, [x, y + 0.2, z])
    b.cyl(0.06, 0.07, 3.4, iron, [x, y + 1.9, z])
    b.box(0.34, 0.42, 0.34, '#ffd68a', [x, y + 3.75, z], 0, { glow: true, intensity: 2.4 })
    b.cone(0.34, 0.32, iron, [x, y + 4.12, z], 0, 4)
    cols.push({ kind: 'cyl', x, y: y + 1.8, z, r: 0.22, hh: 1.8 })
  }
  for (const [x, z] of [[T.x0 + 0.4, T.z0 + 0.4], [T.x1 - 0.4, T.z0 + 0.4], [T.x0 + 0.4, T.z1 - 0.4], [T.x1 - 0.4, T.z1 - 0.4]]) lamp(x, T.top + 0.8, z)

  // the Avenue of Flags: swept paving between granite pillars, each with a flagpole. The ring line crosses it at
  // z 67 (r 281), with Granite Gap's platform on its outer side: the pillar pairs and benches within 7 m of the line
  // stand down, as on the castle's avenue, and the lamps by the crossing move to the avenue's end (train.md §4.8)
  const RAIL_Z = 67
  const flags: Monument['flags'] = []
  const FLAG_COLS = ['#b9483f', '#46619e', '#d2ad4e', '#4b8560', '#e3ddd2', '#c4703f', '#6f5596', '#3f8e9c', '#a84a44', '#3f5c94', '#cfa64a', '#4f7f5c']
  let fi = 0
  for (const z of [47, 52, 57, 62, 67, 72]) {
    if (Math.abs(z - RAIL_Z) < 7) continue
    for (const s of [-1, 1]) {
      const x = s * 5.8, y = gy(x, z)
      b.box(1.0, 1.6, 1.0, granite, [x, y + 0.6, z])
      b.box(1.2, 0.16, 1.2, '#c4bcb3', [x, y + 1.46, z])
      b.cyl(0.055, 0.07, 7.4, white, [x, y + 5.2, z], 0, 6)
      b.blob(0.15, gold, [x, y + 9.0, z])
      flags.push({ x, y: y + 8.25, z, color: FLAG_COLS[fi++ % FLAG_COLS.length] })
      cols.push({ kind: 'box', x, y: y + 0.8, z, hx: 0.55, hy: 0.8, hz: 0.55 })
    }
  }
  for (const z of [54.5, 64.5]) if (Math.abs(z - RAIL_Z) >= 7) for (const s of [-1, 1]) bench(s * 8.4, gy(s * 8.4, z), z, (s * Math.PI) / 2)
  for (const [x, z] of [[-7.2, 49.5], [7.2, 49.5], [-7.2, 74.5], [7.2, 74.5]]) lamp(x, gy(x, z), z)
  const avenue = buildAvenue(gy)

  // visitor kiosk (west of the avenue, its window toward the avenue)
  const kioskY = (() => {
    const kx = -22, kz = 54, ky = Math.min(gy(kx - 3, kz - 2.5), gy(kx + 3, kz + 2.5), gy(kx, kz))
    b.at([kx, ky, kz], Math.PI / 2, () => {
      b.box(6.6, 0.7, 4.8, granite, [0, 0.15, 0])
      const logs: ColorFn = (p, _n, out) => out.set(Math.sin(p.y * 9.5) > 0 ? '#7d5a3f' : '#6a4a33')
      b.box(6, 2.7, 4.2, logs, [0, 1.85, 0])
      for (const s of [-1, 1]) b.box(6.9, 0.18, 2.9, '#5e4a3a', [0, 3.75, s * 1.15], [s * 0.55, 0, 0])
      b.box(0.5, 1.6, 0.5, granite, [2.2, 4.3, -1.1])
      b.box(2.6, 1.2, 0.1, '#ffd38e', [0, 1.9, 2.12], 0, { glow: true, intensity: 1.6 })
      b.box(3.0, 0.12, 0.6, wood, [0, 1.3, 2.35])
      for (const e of [-1.7, 1.7]) b.post(0.14, 3.0, 0.14, woodDk, [e, 0.45, 3.5])
      b.box(4.2, 0.8, 0.12, woodDk, [0, 3.0, 3.5])
      b.box(0.9, 2.0, 0.08, '#5e4a3a', [-2.3, 1.5, 2.14])
      // brochure rack and a trail-map board
      b.post(0.8, 1.1, 0.4, woodDk, [2.6, 0.5, 2.7])
      for (let i = 0; i < 3; i++) b.box(0.7, 0.04, 0.3, ['#d34a3a', '#e9d27a', '#4a8fc7'][i], [2.6, 0.95 + i * 0.22, 2.85], [-0.4, 0, 0], { bare: true })
      b.post(0.1, 1.6, 0.1, woodDk, [-3.6, 0.5, 2.9])
      b.post(0.1, 1.6, 0.1, woodDk, [-4.8, 0.5, 2.9])
      b.box(1.5, 1.0, 0.08, '#e8dcc0', [-4.2, 1.75, 2.95], 0, { bare: true })
      b.box(1.0, 0.6, 0.02, '#7aa36a', [-4.25, 1.78, 3.0], 0, { bare: true })
    })
    cols.push({ kind: 'box', x: kx, y: ky + 1.8, z: kz, hx: 2.4, hy: 1.8, hz: 3.3 })
    return ky
  })()
  // the sculptor's studio (east of the avenue): an open shelter over a plaster model of the mountain
  const studioY = (() => {
    const sx = 22, sz = 54, sy = Math.min(gy(sx - 3, sz - 3), gy(sx + 3, sz + 3), gy(sx, sz))
    b.at([sx, sy, sz], -Math.PI / 2, () => {
      b.box(7, 0.4, 5.4, '#9c8f84', [0, 0.1, 0])
      for (const [x, z] of [[-3.1, -2.3], [3.1, -2.3], [-3.1, 2.3], [3.1, 2.3]]) b.post(0.26, 3.2, 0.26, woodDk, [x, 0.3, z])
      for (const s of [-1, 1]) b.box(7.6, 0.16, 3.3, '#6b5443', [0, 3.85, s * 1.35], [s * 0.42, 0, 0])
      b.box(7.2, 0.2, 0.2, woodDk, [0, 3.45, 2.3])
      b.box(7.2, 0.2, 0.2, woodDk, [0, 3.45, -2.3])
      b.box(4.4, 0.62, 0.08, woodDk, [0, 3.02, 2.42])
      // the model on its plinth: a little cliff with four little heads
      b.box(2.6, 0.95, 1.4, '#8a6a4c', [0, 0.78, 0])
      b.box(2.4, 0.9, 0.8, '#d8d2c8', [0, 1.7, -0.25], 0, { bare: true })
      for (let i = 0; i < 4; i++) b.blob([0.2, 0.26, 0.2], '#e8e2d8', [-0.75 + i * 0.5, 1.95 + (i === 1 ? 0.05 : 0), 0.2], 0, 1, { bare: true })
      b.post(0.5, 0.9, 0.5, wood, [2.2, 0.3, 1.4])
      b.box(1.4, 0.06, 0.9, '#e7dfcf', [-2.2, 1.15, 1.2], [-0.2, 0.3, 0], { bare: true })
      b.post(1.5, 0.9, 0.9, wood, [-2.2, 0.3, 1.2])
      b.box(0.08, 1.6, 1.0, '#e8dcc0', [3.25, 1.6, 0], 0, { bare: true })
    })
    cols.push({ kind: 'box', x: sx, y: sy + 1.0, z: sz, hx: 1.4, hy: 1.0, hz: 0.9 })
    for (const [x, z] of [[-2.3, -3.1], [2.3, -3.1], [-2.3, 3.1], [2.3, 3.1]]) cols.push({ kind: 'cyl', x: sx + x, y: sy + 1.8, z: sz + z, r: 0.2, hh: 1.6 })
    return sy
  })()

  // the leftover scaffolding against the face, east of the panel, with a bosun's chair hanging by a head
  {
    const x0 = 30, x1 = 38.5, zA = 2.6, zB = 5.6, y0 = gy(34, 4)
    const tim = '#8b6a4a', timDk = '#6b4f37'
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [zA, zB]) b.cyl(0.11, 0.13, 26.5, tim, [x, y0 + 13, z], 0, 6)
    for (let lv = 1; lv <= 4; lv++) {
      const y = y0 + lv * 6
      b.box(x1 - x0 + 0.6, 0.12, zB - zA + 0.6, timDk, [(x0 + x1) / 2, y, (zA + zB) / 2])
      b.bar([x0, y + 1.0, zB + 0.05], [x1, y + 1.0, zB + 0.05], 0.08, 0.1, tim)
      b.beam([x0, y - 6 + 0.3, zB + 0.05], [(x0 + x1) / 2, y - 0.2, zB + 0.05], 0.06, timDk, 5)
      b.beam([x1, y - 6 + 0.3, zB + 0.05], [(x0 + x1) / 2, y - 0.2, zB + 0.05], 0.06, timDk, 5)
    }
    for (let i = 0; i < 30; i++) b.bar([x1 + 0.45, y0 + 0.4 + i * 0.85, zB - 0.25], [x1 + 0.45, y0 + 0.4 + i * 0.85, zB + 0.35], 0.05, 0.05, timDk)
    for (const z of [zB - 0.3, zB + 0.4]) b.cyl(0.05, 0.05, 25.6, timDk, [x1 + 0.45, y0 + 12.8, z], 0, 5)
    // a winch and a coil of rope on the top deck; a bucket left on the second
    b.cyl(0.35, 0.35, 1.2, timDk, [x0 + 1.4, y0 + 24.5, zA + 1.4], [0, 0, Math.PI / 2], 8)
    b.torus(0.4, 0.08, Math.PI * 2, '#c9b48a', [x1 - 1.3, y0 + 24.15, zA + 1.5], [Math.PI / 2, 0, 0])
    b.cyl(0.28, 0.22, 0.5, '#5a5d60', [x0 + 2.2, y0 + 12.3, zA + 1.2])
    // boom over the top of the panel and the bosun's chair below it, hanging just clear of head 3, level with its hair
    const top = 41.5, seat = FACE_LAYOUT[3].y + 4.95
    b.bar([26, top, -2.5], [26, top + 0.6, 6.2], 0.24, 0.24, timDk)
    b.cyl(0.28, 0.28, 0.15, iron, [26, top + 0.45, 6.0], [0, 0, Math.PI / 2], 8)
    b.beam([26, top + 0.3, 6.1], [26, seat + 1.25, 6.4], 0.03, '#c9b48a', 4)
    b.beam([26, seat + 1.25, 6.4], [25.6, seat + 0.05, 6.4], 0.025, '#c9b48a', 4)
    b.beam([26, seat + 1.25, 6.4], [26.4, seat + 0.05, 6.4], 0.025, '#c9b48a', 4)
    b.box(0.8, 0.07, 0.35, wood, [26, seat, 6.4])
    b.beam([x1, y0 + 26, zA], [26.5, top, 1.0], 0.03, '#c9b48a', 4)
    // its poles and the ladder's rails collide as they stand, so a walker can go in under the decks (6 m up and more,
    // out of reach). The rails keep a walker off the rungs, and the braces' 6 cm slants stay open, as anything leaning
    // reads as ground to the controller and a held jump would climb it: the scaffold stays unclimbable
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [zA, zB]) cols.push({ kind: 'cyl', x, y: y0 + 13, z, r: 0.13, hh: 13.25 })
    for (const z of [zB - 0.3, zB + 0.4]) cols.push({ kind: 'cyl', x: x1 + 0.45, y: y0 + 12.8, z, r: 0.05, hh: 12.8 })
    // timber offcuts at the foot
    for (let i = 0; i < 4; i++) b.bar([x0 - 1 + i * 0.4, y0 + 0.12 + i * 0.13, zB + 1.6], [x0 + 4 + i * 0.4, y0 + 0.12 + i * 0.13, zB + 2.4], 0.22, 0.13, i % 2 ? tim : timDk)
  }

  // pines and boulders framing the plaza (and filling the ground either side of the avenue)
  const siteExtras: { b: Built; m: THREE.Matrix4 }[] = []
  SITE_PINES.forEach(([x0, z0, s], i) => {
    const [x, z] = siteAt(x0, z0)
    const y = gy(x, z)
    _q.setFromAxisAngle(UP, i * 2.3)
    siteExtras.push({ b: i % 3 === 2 ? P.ponderosaYoung(600 + i) : P.ponderosa(600 + i), m: new THREE.Matrix4().compose(_v.set(x, y - 0.1, z), _q, _s.set(s, s, s)) })
    cols.push({ kind: 'cyl', x, y: y + 2.5, z, r: 0.45 * s, hh: 2.5 })
  })
  SITE_STONES.forEach(([x0, z0, s], i) => {
    const [x, z] = siteAt(x0, z0)
    const y = gy(x, z)
    b.add(rockGeo(2 + i, 1), rockCol, { pos: [x, y + s * 0.25, z], rot: [0, i * 1.9, 0], scale: [s * 1.3, s * 0.8, s] })
    for (let k = 0; k < 3; k++) b.add(rockGeo(5 + k, 1), rockCol, { pos: [x + Math.cos(k * 2.1 + i) * s * 1.6, y + 0.1, z + Math.sin(k * 2.1 + i) * s * 1.6], scale: s * 0.35 })
    cols.push({ kind: 'cyl', x, y: y + s * 0.5, z, r: s * 1.1, hh: s * 0.6 })
  })
  // the open ground between the scree and the parapet: boulders rolled out from the scree, bedded in clusters, a few
  // junipers, and a young pine at either end, out past the terrace's sides. Nothing tall stands in between, so the
  // faces stay clear from the terrace
  {
    const RF = rand(2201)
    const near = T.z0 - 2 // nothing closer to the parapet than this
    const clusters: [number, number, number][] = [[-12, near - 11, 1.8], [-1.5, near - 16, 1.5], [12, near - 6, 1.7], [21, near - 15, 1.6], [-5, near - 4, 1.4], [4, near - 3, 1.25]]
    clusters.forEach(([cx, cz, big], c) => {
      for (let k = 0; k < 3; k++) {
        const s = k ? big * (0.4 + RF() * 0.25) : big, ang = RF() * 6.3, d = k ? big * (1.2 + RF() * 0.5) : 0
        const x = cx + Math.cos(ang) * d, z = Math.min(near, cz + Math.sin(ang) * d), y = gy(x, z)
        b.add(rockGeo(3 + ((c * 3 + k) % 7), 1), rockCol, { pos: [x, y - s * 0.2, z], rot: [RF() * 0.5, RF() * 6.3, RF() * 0.5], scale: [s * (1 + RF() * 0.4), s * (0.75 + RF() * 0.25), s * (0.9 + RF() * 0.4)] })
        if (s > 1.1) cols.push({ kind: 'cyl', x, y: y + s * 0.3, z, r: s * 0.9, hh: s * 0.5 })
      }
    })
    const plants: [number, number, number, boolean][] = [[-19, near - 12, 0.9, false], [-23, near - 4, 0.85, true], [18.5, near - 9, 0.85, false], [23.5, near - 2, 0.8, true], [-18, near - 1, 0.7, false], [2.5, near - 15, 0.75, false]]
    plants.forEach(([x, z, s, pine], i) => {
      const y = gy(x, z)
      _q.setFromAxisAngle(UP, i * 1.7 + 0.4)
      siteExtras.push({ b: pine ? P.ponderosaYoung(640 + i) : P.juniper(650 + i), m: new THREE.Matrix4().compose(_v.set(x, y - 0.1, z), _q, _s.set(s, s, s)) })
      cols.push({ kind: 'cyl', x, y: y + 1, z, r: pine ? 0.25 * s : 0.9 * s, hh: 1 })
    })
  }
  const site = withExtras(b.build(), siteExtras)

  return { cliff, site, avenue, cols, flags, kioskY, studioY, shelf }
}

/** Merge prebuilt props (already vertex-coloured) into a built assembly, each under its own transform. */
function withExtras(base: Built, extras: { b: Built; m: THREE.Matrix4 }[]): Built {
  const solids: THREE.BufferGeometry[] = base.prop.solid ? [base.prop.solid] : []
  const glows: THREE.BufferGeometry[] = base.prop.glow ? [base.prop.glow] : []
  const bares: THREE.BufferGeometry[] = base.bare.solid ? [base.bare.solid] : []
  for (const { b, m } of extras) {
    if (b.prop.solid) solids.push(b.prop.solid.clone().applyMatrix4(m))
    if (b.prop.glow) glows.push(b.prop.glow.clone().applyMatrix4(m))
    if (b.bare.solid) bares.push(b.bare.solid.clone().applyMatrix4(m))
  }
  const merge = (l: THREE.BufferGeometry[]) => {
    if (!l.length) return null
    const g = l.length === 1 ? l[0] : mergeGeometries(l, false)
    if (!g) throw new Error('monument: could not merge')
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
  return { prop: { solid: merge(solids), glow: merge(glows) }, bare: { solid: merge(bares), glow: null } }
}

/** Swept granite paving down the avenue, row by row, following the ground. */
function buildAvenue(gy: (x: number, z: number) => number) {
  const a = new Asm()
  for (let z = 43.4, i = 0; z < 75; z += 1.3, i++) {
    const y = Math.max(gy(-4, z), gy(4, z), gy(0, z))
    a.box(8.4, 0.3, 1.18, i % 2 ? '#a8a5a2' : '#9a9693', [0, y - 0.1, z], 0, { bare: true })
  }
  return a.build().bare.solid!
}

const _monuments = new Map<string, Monument>()
/** The monument for a frame, built once per frame key (Rushmore.tsx, the POI, renders it). */
export function monumentAt(f: Frame) {
  const k = `${f.x.toFixed(2)},${f.y.toFixed(2)},${f.z.toFixed(2)},${f.yaw.toFixed(4)}`
  let m = _monuments.get(k)
  if (!m) _monuments.set(k, (m = buildMonument(f)))
  return m
}

/**
 * Height of the massif's upper surfaces, from its vertices on a 2 m grid (local frame): returns the surface
 * height at (lx, lz) (the lowest of the 3×3 cells around it, so props set there never float) and the spread
 * of those cells (under ~1.6 m: a flat shelf).
 */
export function massifTops(geo: THREE.BufferGeometry) {
  const X0 = -96, Z0 = -72, S = 2, W = 96, H = 48
  const top = new Float32Array(W * H).fill(-1e9)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const cx = Math.floor((p.getX(i) - X0) / S), cz = Math.floor((p.getZ(i) - Z0) / S)
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue
    const k = cz * W + cx
    if (p.getY(i) > top[k]) top[k] = p.getY(i)
  }
  return (lx: number, lz: number) => {
    const cx = Math.floor((lx - X0) / S), cz = Math.floor((lz - Z0) / S)
    if (cx < 1 || cz < 1 || cx >= W - 1 || cz >= H - 1) return null
    let lo = 1e9, hi = -1e9
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const v = top[(cz + dz) * W + cx + dx]
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    if (lo < -1e8) return null
    return { h: lo, span: hi - lo, c: top[cz * W + cx] }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Carved heads (placeholders)

const _heads = new Map<number, THREE.BufferGeometry>()
/** One carved head (about 8.4 m tall at scale 1, facing +z), four styles by seed: one merged geometry. */
export function headGeometry(seed: number) {
  let g = _heads.get(seed % 4)
  if (g) return g
  const s = seed % 4
  const a = new Asm()
  const stone = graniteFn(20 + s, 0.34)
  const dark = '#56514c'
  const blob = (r: [number, number, number], pos: [number, number, number], col: string | ColorFn = stone, rot: [number, number, number] = [0, 0, 0]) => a.blob(r, col, pos, rot, 1)
  a.add(roughen(new THREE.IcosahedronGeometry(1, 3), 0.05, 2.4, s * 3 + 1), stone, { pos: [0, 0.2, 0], scale: [3.05, 4.0, 3.0] })
  blob([2.05, 0.45, 0.85], [0, 1.0, 2.3])
  for (const e of [-1, 1]) {
    blob([0.62, 0.45, 0.32], [e * 1.05, 0.36, 2.48], dark)
    blob([0.16, 0.16, 0.12], [e * 1.05, 0.36, 2.74])
    blob([0.95, 0.85, 0.75], [e * 1.5, -0.55, 1.85])
    blob([0.42, 1.05, 0.65], [e * 3.0, 0.1, 0.1])
  }
  const nose = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4)
  a.add(nose, stone, { pos: [0, -0.05, 2.78], rot: [0.32, 0, 0], scale: [0.62, 2.0, 0.62] })
  a.box(0.9, 0.3, 0.3, dark, [0, -1.02, 2.9])
  blob([0.95, 0.24, 0.42], [0, -1.38, 2.62])
  a.box(1.5, 0.12, 0.3, dark, [0, -1.58, 2.64])
  blob([2.05, 1.5, 2.0], [0, -2.35, 1.05])
  blob([2.0, 2.2, 2.0], [0, -3.9, -0.5])
  if (s === 0) {
    blob([3.3, 2.2, 3.4], [0, 2.4, -0.6])
    for (const e of [-1, 1]) blob([0.95, 0.9, 1.3], [e * 2.85, 0.9, -0.7])
    blob([1.0, 1.0, 1.2], [0, 0.6, -3.0])
  } else if (s === 1) {
    for (const e of [-1, 1]) blob([2.0, 1.9, 2.7], [e * 1.25, 2.7, -0.35])
    blob([1.6, 1.2, 1.6], [0, 3.3, 0.6])
  } else if (s === 2) {
    blob([3.2, 1.9, 3.2], [0, 2.5, -0.25])
    for (const e of [-1, 1]) a.torus(0.55, 0.08, Math.PI * 2, dark, [e * 1.05, 0.36, 2.86], [0, 0, 0], [6, 14])
    a.box(0.5, 0.1, 0.1, dark, [0, 0.42, 2.92])
    blob([1.35, 0.36, 0.55], [0, -1.12, 2.8])
  } else {
    blob([3.2, 2.0, 3.3], [0, 2.6, -0.4])
    blob([2.5, 2.1, 2.2], [0, -2.5, 1.0], graniteFn(24, 0.2))
  }
  g = a.build().prop.solid!
  _heads.set(s, g)
  return g
}
