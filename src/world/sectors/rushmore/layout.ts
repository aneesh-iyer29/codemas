/**
 * Where everything in the Granite Badlands goes (world coordinates, deterministic). Zones by radius:
 *   entrance 104–176: the trailhead gate, a covered wagon and mule, a prairie dog town, the wash's lower reach
 *   inner 176–260:    the ford with its plank bridge over the frozen trickle, the natural arch over the deep wash,
 *                     the quarry, the balanced rock
 *   POI 260–440:      the sculptors' camp, picnic rock, broken wagon, miners' camp, test pit, the mine yard
 *   outer 440–552:    the View Butte (ramp to the top), the Mine Butte (mine portal), Castle Butte, the Needles
 *   backdrop 552–860: granite ranges with fins, domes, spires and ponderosas, a fire lookout tower on the ridge
 */
import * as THREE from 'three'
import { groundHeight, pathMask, rng } from '../../shape'
import { blocked } from '../frame'
import { groundDisc, groundStrip, scatterDisc, scatterWedge, type Item, type Shape, slopeAt } from '../scatter'
import {
  ARCH_AT, ARCH_S, BUTTES, butteRadius, canyonDepth, canyonFloorHalf, canyonPoint, canyonRim, CANYON_FORD_S, CANYON_LEN, inCanyon, onButteBand,
  onButteTop, PORTAL_AT, portalLocal, ponderosaGrove, RAMP, rp, SITE_RD, spurPoints,
} from '../biomes/rushmore'
import { noise, ridged, smoothstep } from '../biomes/util'
import { Asm } from './asm'
import type { LShape } from './landmarks'
import { CLIFF_X, CLIFF_Z, inPoi, SITE_RAIL_MOVES } from './poi'
import { spireColumn } from './props'
import { railBlocked, trackCoords } from '../../rail/route'
import { itemBox, itemClear, type LocalBox } from '../../rail/clear'
import { meshY } from '../castle/util'

export const HOUR = 12
const D = Math.PI / 180
const TAU = Math.PI * 2

/** World position of a local point (lx, lz) in a frame at (cx, cz) turned by yaw. */
export function toWorld(lx: number, lz: number, cx: number, cz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [cx + lx * c + lz * s, cz - lx * s + lz * c]
}
/** Yaw that turns local +z from (x, z) toward (tx, tz). */
export const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
const gh = groundHeight
/** Per-segment tints so neighbouring cliff segments don't read as identical panels. */
const WASH_TINT = ['#f6e6d6', '#ecdccc', '#fbeee2']
const BUTTE_TINT = ['#ffffff', '#f1e6de', '#e5dbd4', '#f7ede2']

/** Butte cliff faces are anchored this far up their height (where their middle meets the slope). */
export const CLIFF_ANCHOR = 0.33

export type Placed = { key: string; x: number; y: number; z: number; yaw: number; cols?: LShape[] }

/** Landmark sites: centre, yaw, how far to sink it. */
function site(key: string, rd: readonly [number, number], yawTo?: [number, number], yaw = 0, sink = 0.15): Placed {
  const [x, z] = rp(rd[0], rd[1])
  return { key, x, y: gh(x, z) - sink, z, yaw: yawTo ? facing(x, z, yawTo[0], yawTo[1]) : yaw }
}
const CLIFF: [number, number] = [0, -348]

/** Inside the wedge (|off| < 14.5°) with `m` metres to spare. */
const inWedge = (x: number, z: number, m = 0) => Math.abs(Math.atan2(x, -z)) < 14.5 * D - m / Math.max(60, Math.hypot(x, z))

// ---------------------------------------------------------------------------------------------------------
// Landmark sites

/** Where the spoke path fords the wash: the plank bridge stands over the frozen trickle here. */
const FORD = canyonPoint(CANYON_FORD_S)

export const SITES = (() => {
  const S: Record<string, Placed> = {}
  const add = (p: Placed) => (S[p.key] = p)
  const R = SITE_RD
  add(site('gate', R.gate, undefined, 0, 0.3))
  add(site('wagon', R.wagon, [0, -150]))
  add(site('mule', R.mule, undefined, -1.2))
  add(site('prairie', R.prairie))
  add(site('quarry', R.quarry, [-4, -185]))
  add(site('balanced', R.balanced, undefined, 0.6, 0.4))
  add(site('sculptors', R.sculptors, CLIFF))
  add(site('picnic', R.picnic, CLIFF, 0, 0.3))
  add(site('brokenWagon', R.brokenWagon, undefined, 0.9))
  add(site('minersCamp', R.minersCamp, [40, -330]))
  add(site('testPit', R.testPit, undefined, 0.4, 0))
  add(site('blast', R.blast, [10, -340]))
  // the arch spans the wash where its right-hand deep run begins
  {
    const p = ARCH_AT
    const yaw = Math.atan2(p.dx, p.dz)
    const ly = Math.min(gh(p.x + p.dz * 13, p.z - p.dx * 13), gh(p.x - p.dz * 13, p.z + p.dx * 13))
    add({ key: 'arch', x: p.x, y: ly - 0.6, z: p.z, yaw })
  }
  // the plank footbridge over the frozen trickle at the bottom of the ford (its origin on the wash floor)
  add({ key: 'footbridge', x: 0, y: gh(0, FORD.z) - 0.05, z: FORD.z, yaw: 0 })
  // the mine portal in the Mine Butte's tree-facing foot, its yard and tipple out in front
  {
    const P = PORTAL_AT
    add({ key: 'portal', x: P.x, y: gh(P.x + P.ux * 2, P.z + P.uz * 2) - 0.1, z: P.z, yaw: P.yaw })
    const [tx, tz] = portalLocal(0, 30)
    add({ key: 'tipple', x: tx, y: gh(tx, tz) - 0.1, z: tz, yaw: P.yaw })
    const [wx, wz] = portalLocal(-11, 22)
    add({ key: 'waterTower', x: wx, y: gh(wx, wz) - 0.2, z: wz, yaw: 0.4 })
  }
  // the derrick at the quarry yard's right-hand corner, the shed on its left
  {
    const q = S.quarry
    const [dx, dz] = toWorld(13, 2, q.x, q.z, q.yaw)
    add({ key: 'derrick', x: dx, y: gh(dx, dz) - 0.1, z: dz, yaw: q.yaw + Math.PI })
    const [sx, sz] = toWorld(-12, 2, q.x, q.z, q.yaw)
    add({ key: 'toolShed', x: sx, y: gh(sx, sz) - 0.1, z: sz, yaw: q.yaw + 0.5 })
  }
  // the summit of the View Butte, by the top of the ramp
  {
    const b = BUTTES[0]
    const [x, z] = [b.x + (RAMP.B[0] - b.x) * 0.55, b.z + (RAMP.B[1] - b.z) * 0.55]
    add({ key: 'summit', x, y: gh(x, z) - 0.05, z, yaw: facing(x, z, CLIFF[0], CLIFF[1]) })
  }
  add(site('lookout', R.lookout, CLIFF, 0, 0.6))
  return S
})()

/** Ground keep-outs around the builds: [x, z, radius]. */
const KEEP: [number, number, number][] = [
  [SITES.gate.x, SITES.gate.z, 8], [SITES.wagon.x, SITES.wagon.z, 8], [SITES.mule.x, SITES.mule.z, 4], [SITES.prairie.x, SITES.prairie.z, 11],
  [SITES.quarry.x, SITES.quarry.z, 20], [SITES.balanced.x, SITES.balanced.z, 9], [SITES.sculptors.x, SITES.sculptors.z, 15],
  [SITES.picnic.x, SITES.picnic.z, 5], [SITES.brokenWagon.x, SITES.brokenWagon.z, 6], [SITES.minersCamp.x, SITES.minersCamp.z, 8],
  [SITES.testPit.x, SITES.testPit.z, 5], [SITES.blast.x, SITES.blast.z, 5], [SITES.arch.x, SITES.arch.z, 14], [SITES.portal.x, SITES.portal.z, 10],
  [SITES.tipple.x, SITES.tipple.z, 10], [SITES.waterTower.x, SITES.waterTower.z, 5], [SITES.derrick.x, SITES.derrick.z, 12],
  [SITES.toolShed.x, SITES.toolShed.z, 5], [SITES.footbridge.x, SITES.footbridge.z, 8],
]
const kept = (x: number, z: number, pad = 0) => KEEP.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < (kr + pad) ** 2)
/** Clear line of sight from the path to the faces: no tall things in this corridor. */
const sightline = (x: number, z: number) => -z < 336 && Math.abs(x) < 9 + Math.max(0, -z - 160) * 0.05
const onButte = (x: number, z: number, extra = 0) => onButteTop(x, z, extra + 2)
const onRamp = (x: number, z: number, pad = 0) => {
  const px = x - RAMP.A[0], pz = z - RAMP.A[1]
  const t = (px * RAMP.dx + pz * RAMP.dz) / RAMP.L
  const lat = Math.abs(px * RAMP.dz - pz * RAMP.dx)
  return t > -0.1 && t < 1.05 && lat < RAMP.half + pad
}
/** Free of the spoke path (and the ford bridge) by `pad` m. */
const offPath = (x: number, z: number, pad = 0) => pathMask(x, z) === 0 && Math.abs(x) > 2.8 + pad && !kept(x, z)

// ---------------------------------------------------------------------------------------------------------
// Items

/**
 * Fit a cliff face between `bottom` and `top` whose middle stands on a slope at height `mid`: its origin (anchored
 * CLIFF_ANCHOR of the way up) is kept at or below the slope, lowering the bottom if need be.
 */
function cliffFit(bottom: number, top: number, mid: number) {
  if (bottom + CLIFF_ANCHOR * (top - bottom) > mid + 0.2) bottom = (mid + 0.2 - CLIFF_ANCHOR * top) / (1 - CLIFF_ANCHOR)
  const h = top - bottom
  return { bottom, h, y: bottom + CLIFF_ANCHOR * h }
}

const it = (x: number, z: number, s: number, ry: number, sink = 0.1, extra: Partial<Item> = {}): Item => ({ x, y: gh(x, z) - sink * s, z, s, ry, ...extra })

/**
 * The column of each spire prop (props.spire; kind 0 'point', 1 'broken', 2 'chunky'), to fit colliders inside it:
 * the heights of its rings (unit) and its triangles (unit x y z per corner) between each ring and the next. The
 * column is the prop's first part, a 20-sided, 16-ring cylinder (680 triangles); the snowy ledges and tip follow it.
 * It is built alone (not the whole prop) and placed as the prop's assembler places it: unindexed, through an
 * identity transform (which turns a -0 into 0), so its corners are the prop's to the bit.
 */
const SPIRE_FEET = ([[21, 'point'], [22, 'broken'], [19, 'chunky']] as const).map(([seed, kind]) => {
  const p = spireColumn(seed, kind).g.toNonIndexed().applyMatrix4(new THREE.Matrix4()).attributes.position
  const n = Math.min(p.count, 680 * 3)
  const rings = [...new Set(Array.from({ length: n }, (_, i) => +p.getY(i).toFixed(4)))].sort((a, b) => a - b)
  const tris: number[][] = rings.map(() => [])
  for (let i = 0; i < n; i += 3) {
    const lo = Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2))
    let k = 0
    while (k + 1 < rings.length && rings[k + 1] <= lo + 1e-4) k++
    for (let j = i; j < i + 3; j++) tris[k].push(p.getX(j), p.getY(j), p.getZ(j))
  }
  return { rings, tris }
})

/** The directions sectionHalfWidths looks along (4 deg steps), and whether each is within 35 deg of x or of z. */
const SECTION_DIRS = Array.from({ length: 90 }, (_, n) => {
  const ux = Math.cos((n / 90) * TAU), uz = Math.sin((n / 90) * TAU)
  return { ux, uz, x: Math.abs(uz) < 0.574, z: Math.abs(ux) < 0.574 }
})
/** sectionHalfWidths' scratch: the section's segments (ax, az, bx, bz) and, per segment, its terms that no direction changes */
let sectionSegs = new Float64Array(0), sectionTerms = new Float64Array(0)

/**
 * A spire column's half-widths at unit height u, scaled by sx, sz: round the middle of its section, the median reach
 * along each local axis of the outline within 35 deg of that axis (so its flutes and erosion are averaged, not its
 * narrowest groove). The long (a) and short (b) one, which axis is long, and the middle; null where it misses the column.
 */
function sectionHalfWidths(col: (typeof SPIRE_FEET)[number], u: number, sx: number, sz: number) {
  let k = 0
  while (k + 1 < col.rings.length && col.rings[k + 1] <= u) k++
  const tris = col.tris[k]
  // where each triangle crosses the plane: a segment between the first two of its edges that do
  if (sectionSegs.length < (tris.length / 9) * 4) {
    sectionSegs = new Float64Array((tris.length / 9) * 4)
    sectionTerms = new Float64Array((tris.length / 9) * 5)
  }
  const S = sectionSegs, T = sectionTerms
  let ns = 0
  for (let i = 0; i < tris.length; i += 9) {
    let m = 0
    for (let e = 0; e < 3 && m < 4; e++) {
      const a = i + e * 3, b = i + ((e + 1) % 3) * 3, ya = tris[a + 1], yb = tris[b + 1]
      if (ya === yb || (ya - u) * (yb - u) > 0) continue
      const f = (u - ya) / (yb - ya)
      S[ns + m] = (tris[a] + f * (tris[b] - tris[a])) * sx
      S[ns + m + 1] = (tris[a + 2] + f * (tris[b + 2] - tris[a + 2])) * sz
      m += 2
    }
    if (m === 4) ns += 4
  }
  if (!ns) return null
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let s = 0; s < ns; s += 4) {
    const ax = S[s], az = S[s + 1], bx = S[s + 2], bz = S[s + 3]
    x0 = Math.min(x0, ax, bx), x1 = Math.max(x1, ax, bx), z0 = Math.min(z0, az, bz), z1 = Math.max(z1, az, bz)
  }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  const nt = (ns / 4) * 5
  for (let s = 0, w = 0; s < ns; s += 4, w += 5) {
    const ex = S[s + 2] - S[s], ez = S[s + 3] - S[s + 1], px = S[s] - cx, pz = S[s + 1] - cz
    T[w] = ex
    T[w + 1] = ez
    T[w + 2] = px
    T[w + 3] = pz
    T[w + 4] = px * ez - pz * ex
  }
  const alongX: number[] = [], alongZ: number[] = []
  for (const { ux, uz, x, z } of SECTION_DIRS) {
    // the outline's farthest crossing from the middle (no need where it counts along neither axis)
    if (!x && !z) continue
    let r = 0
    for (let w = 0; w < nt; w += 5) {
      const den = ux * T[w + 1] - uz * T[w]
      if (Math.abs(den) < 1e-12) continue
      const t = T[w + 4] / den
      if (!(t > r)) continue
      const f = (T[w + 2] * uz - T[w + 3] * ux) / den
      if (f >= 0 && f <= 1) r = t
    }
    if (x) alongX.push(r * Math.abs(ux))
    if (z) alongZ.push(r * Math.abs(uz))
  }
  const median = (v: number[]) => v.sort((p, q) => p - q)[Math.floor(v.length / 2)]
  const ex = median(alongX), ez = median(alongZ)
  return { a: Math.max(ex, ez), b: Math.min(ex, ez), longX: ex >= ez, cx, cz }
}
/** Height of a snag's broken tip (props.snag at scale 1), where a raven perches. */
const SNAG_TOP = 11.2

/** Outward normal of a butte's outline at angle a (the outline isn't round, so it isn't radial). */
function butteNormal(b: (typeof BUTTES)[number], a: number): [number, number] {
  const e = 0.01
  const R = butteRadius(b, a), dR = (butteRadius(b, a + e) - butteRadius(b, a - e)) / (2 * e)
  const ca = Math.cos(a), sa = Math.sin(a)
  const tx = dR * ca - R * sa, tz = dR * sa + R * ca
  const l = Math.hypot(tx, tz) || 1
  return [tz / l, -tx / l]
}

export type Needle = { x: number; y: number; z: number; h: number; w: number }

const SPIRE: LocalBox = [-1.4, 1.35, -1.35, 1.4], STACK: LocalBox = [-0.83, 0.93, -0.66, 0.63]
/** The scatter families' geometry boxes (local x0, x1, z0, z1 at scale 1; a family drawn with two or three props takes
 *  the box round all). */
const PROP_BOX: Record<string, LocalBox> = {
  pinesTall: [-4.3, 4.99, -3.97, 4.32], pinesYoung: [-1.92, 1.74, -1.78, 1.9], snags: [-1.84, 1.59, -1.46, 2.03],
  junipers: [-1.64, 1.77, -1.69, 1.84], spiresA: SPIRE, spiresB: SPIRE, spiresC: SPIRE, boulders: [-0.98, 1.06, -0.97, 0.95],
  slabs: [-1.58, 1.57, -1.07, 1.08], hoodoos: [-0.72, 0.96, -0.76, 0.79], cliffs: [-0.61, 0.61, -0.38, 0.27],
  fallen: [-5.15, 4.52, -0.75, 0.75], cairns: [-0.4, 0.37, -0.49, 0.41], fence: [-1.58, 1.55, -0.09, 0.09],
  crates: [-0.46, 0.46, -0.32, 0.32], tnt: [-0.39, 0.39, -0.24, 0.24], barrels: [-0.29, 0.29, -0.31, 0.31],
  lanterns: [-0.08, 0.71, -0.16, 0.16], signs: [-0.73, 1.01, -0.69, 0.87], blocks: [-0.8, 0.8, -0.55, 0.56],
  stacks2: STACK, stacks3: STACK, carts: [-0.58, 0.58, -0.62, 0.62], flatcars: [-1, 1, -1.7, 1.7],
  hitch: [-1.3, 1.9, -0.08, 0.5], logs: [-0.61, 0.61, -1.21, 1.21], stumps: [-0.75, 0.75, -0.75, 0.75],
  sage: [-0.63, 0.67, -0.79, 0.74], grass: [-0.21, 0.22, -0.19, 0.18], scree: [-0.93, 0.93, -0.79, 0.79],
  tumbleweeds: [-0.58, 0.52, -0.59, 0.5], burrows: [-0.98, 0.98, -0.94, 1], shards: [-1.32, 1.18, -0.89, 1.36],
  yuccas: [-0.62, 0.42, -0.46, 0.58], pears: [-0.3, 0.32, -0.27, 0.33], skulls: [-0.37, 0.37, -0.26, 0.38],
  buckets: [-0.19, 0.19, -0.19, 0.19], ropes: [-0.31, 0.31, -0.3, 0.3],
}

/** How near the spur's centreline, where its rails are drawn, its own scatter dressing may reach (m). */
export const SPUR_CLEAR = 0.7
/** The scatter families the spur drops its own dressing of. The flatcars and the yard's hand-placed pieces aren't
 *  scatter, so they stay. */
export const SPUR_DRESSING = ['pinesTall', 'pinesYoung', 'snags', 'junipers', 'sage', 'grass', 'scree', 'yuccas', 'pears', 'boulders', 'slabs', 'cairns', 'stumps', 'fallen', 'tumbleweeds', 'skulls', 'burrows'] as const
const FLARE = new Set(['pinesTall', 'snags'])
let spurStrips: Strip[] | null = null
/**
 * Whether item `it` of scatter family `k` reaches within `w` of the spur's centreline where its rails are drawn
 * (railPieces): by its low footprint, its geometry box (rail/clear.ts's convention), or for a tall pine or a snag its
 * trunk's flare, 1 m round a unit.
 */
export function reachesSpur(k: string, it: { x: number; z: number; ry?: number; s?: number; sx?: number; sz?: number }, w = SPUR_CLEAR): boolean {
  spurStrips ??= railPieces(spurPoints()).flatMap((sg) => sg.on.map(([u0, u1]) => ({ ...sg, u0, u1 })))
  const box = PROP_BOX[k]
  if (!box) throw new Error(`reachesSpur: no box for ${k}`)
  return FLARE.has(k) ? spurStrips.some((st) => discOnStrip(it.x, it.z, it.s ?? 1, st, w)) : spurStrips.some((st) => boxOnStrip(it, box, st, w))
}

export const L = (() => {
  const R = rng(1201)
  const out = {
    pinesTall: [] as Item[], pinesYoung: [] as Item[], snags: [] as Item[], junipers: [] as Item[], sage: [] as Item[], grass: [] as Item[],
    spiresA: [] as Item[], spiresB: [] as Item[], spiresC: [] as Item[], hoodoos: [] as Item[], boulders: [] as Item[], slabs: [] as Item[], cliffs: [] as Item[], scree: [] as Item[], fallen: [] as Item[],
    cairns: [] as Item[], fence: [] as Item[], crates: [] as Item[], tnt: [] as Item[], barrels: [] as Item[], lanterns: [] as Item[], signs: [] as Item[],
    blocks: [] as Item[], stacks2: [] as Item[], stacks3: [] as Item[], carts: [] as Item[], flatcars: [] as Item[], sleepers: [] as Item[], hitch: [] as Item[], buckets: [] as Item[], ropes: [] as Item[],
    logs: [] as Item[], stumps: [] as Item[], tumbleweeds: [] as Item[], burrows: [] as Item[], shards: [] as Item[],
    yuccas: [] as Item[], pears: [] as Item[], skulls: [] as Item[],
    farPines: [] as Item[], fins: [] as Item[], domes: [] as Item[],
    sheep: [] as { x: number; y: number; z: number; yaw: number; s: number; ledge?: boolean }[],
    dogs: [] as { x: number; y: number; z: number; yaw: number }[],
    ravens: [] as { x: number; y: number; z: number; yaw: number }[],
    colliders: [] as Shape[],
    nest: { x: 0, y: 0, z: 0 },
  }
  const C = out.colliders
  /** Clear of the rail corridor by 6 m past a collider's reach (what `rail.conflicts(6)` checks). */
  const offRail = (x: number, z: number, reach: number) => !railBlocked(x, z, reach + 1.5)
  const bigBoulder = (x: number, z: number, s: number) => C.push({ kind: 'cyl', x, y: gh(x, z) + s * 0.3, z, r: s * 0.85, hh: s * 0.45 })
  /**
   * A granite boulder from scale 1 up that has no drum (props.boulder: 0.68-0.77 per unit tall over the ground, 0.76-1
   * from its middle at the ground): a ball inside it, 0.79 per unit round at the ground and 0.66 tall. (A drum on these
   * stands out of their sloping crowns at waist height.)
   */
  const boulderBall = (b: Item) => {
    const s = b.s ?? 1
    if (s >= 1 && offRail(b.x, b.z, 0.8 * s)) C.push({ kind: 'ball', x: b.x, y: gh(b.x, b.z) - 0.14 * s, z: b.z, r: 0.8 * s })
  }
  /**
   * Upright cylinders in a granite spire (props.spire, kind 0 'point', 1 'broken', 2 'chunky'), fitted to the prop's
   * own faceted column: from its foot to 2.4 m over the highest place a player can stand beside it (the ground round
   * it, or a boulder, slab or crate there: out of a jump's reach), as wide as the column's median outline (see
   * sectionHalfWidths) at its narrowest from the foot to 1.8 m over the ground round it, plus `pad`, and no more than
   * `pad` + 0.2 m (0.1 m on the lone ones) wider than its outline higher up. An oval one gets two, side by side along
   * its long axis, so together they reach its ends. They stand the same height, so there is no ledge to climb. One the
   * rail's keep-out would reach keeps its old cylinder (`old`). Fitted last (see the end), once everything beside
   * them stands. (`pad`: 0.15 m; 0.35 m on the four short lone spires, whose shallower flutes hide a wider one.)
   */
  const spires: [Item, number, Shape | null, number][] = []
  /** How far (x, z) is from a collider's footprint (less than 0 inside it). */
  const gapTo = (o: Shape, x: number, z: number) => {
    if (o.kind !== 'box') return Math.hypot(x - o.x, z - o.z) - o.r
    const c = Math.cos(o.ry ?? 0), sn = Math.sin(o.ry ?? 0), dx = x - o.x, dz = z - o.z
    const u = Math.abs(dx * c - dz * sn) - o.hx, v = Math.abs(dx * sn + dz * c) - o.hz
    return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0)
  }
  const spireCols = (sp: Item, kind: number, old: Shape | null, pad = 0.15) => spires.push([sp, kind, old, pad])
  /** The ground under a collider's middle, as the spires' fit asks for it again and again: sampled once each. */
  const groundUnder = new Map<Shape, number>()
  const groundOf = (o: Shape) => {
    let g = groundUnder.get(o)
    if (g === undefined) groundUnder.set(o, (g = gh(o.x, o.z)))
    return g
  }
  const fitSpire = (sp: Item, kind: number, old: Shape | null, pad: number) => {
    const col = SPIRE_FEET[kind]
    const sx = sp.sx!, sz = sp.sz!, H = sp.sy!, m = Math.min(sx, sz)
    const g0 = gh(sp.x, sp.z)
    let lo = 0, hi = 0
    for (let k = 0; k < 8; k++) {
      const d = gh(sp.x + Math.cos((k * TAU) / 8) * m, sp.z + Math.sin((k * TAU) / 8) * m) - g0
      lo = Math.min(lo, d)
      hi = Math.max(hi, d)
    }
    // the highest place to stand beside it: the ground round it, or the top of a collider within 1.5 m of its side
    // that a jump (2.3 m) from the ground reaches
    let stand = g0 + hi
    for (const o of C) {
      const top = o.kind === 'ball' ? o.y + o.r : o.kind === 'cyl' ? o.y + o.hh : o.y + o.hy
      const out = o.kind === 'box' ? Math.hypot(o.hx, o.hz) : o.r
      // cheaply first: the distance is never under either offset, so one that far off along an axis is out of reach
      if (Math.abs(o.x - sp.x) - out > m + 1.5 || Math.abs(o.z - sp.z) - out > m + 1.5) continue
      if (Math.hypot(o.x - sp.x, o.z - sp.z) - out > m + 1.5 || top > groundOf(o) + 2.3) continue
      stand = Math.max(stand, top)
    }
    const base = Math.min(sp.y, g0 + lo - 0.3), body = g0 + hi + 1.8, top = stand + 2.4
    // the column's half-widths at their narrowest between two heights: the ends and the rings between (it is straight
    // between rings), round the mean of their middles
    const band = (ya: number, yb: number) => {
      const u0 = Math.max(0, (ya - sp.y) / H), u1 = (yb - sp.y) / H
      let a = Infinity, b = Infinity, longX = true, cx = 0, cz = 0, n = 0
      for (const u of [u0 + 1e-4, u1, ...col.rings.filter((v) => v > u0 && v < u1)]) {
        const h = sectionHalfWidths(col, u + 1e-5, sx, sz)
        if (!h) continue
        if (h.b < b) (b = h.b), (longX = h.longX)
        a = Math.min(a, h.a)
        cx += h.cx
        cz += h.cz
        n++
      }
      return { a, b, longX, cx: cx / n, cz: cz / n }
    }
    const foot = band(Math.max(base, g0 - 0.6), body), up = band(body, top), padUp = pad + (pad > 0.2 ? 0.1 : 0.2)
    const r = Math.min(foot.b + pad, up.b + padUp), d = Math.min(foot.a + pad, up.a + padUp) - r
    const c = Math.cos(sp.ry ?? 0), sn = Math.sin(sp.ry ?? 0)
    const at = (lx: number, lz: number) => [sp.x + lx * c + lz * sn, sp.z - lx * sn + lz * c]
    const feet = d < 0.15 ? [at(foot.cx, foot.cz)] : [-d, d].map((e) => (foot.longX ? at(foot.cx + e, foot.cz) : at(foot.cx, foot.cz + e)))
    // and no closer than a capsule's width (0.8 m) to anything at body height beside it that its old cylinder left room
    // to walk past (0.9 m; anything at all, for one with none): the wider fit closes no way through
    const rr = feet.map(() => r)
    for (const o of C) {
      const half = o.kind === 'ball' ? o.r : o.kind === 'cyl' ? o.hh : o.hy, og = groundOf(o)
      if (o.y - half > og + 1.8 || o.y + half < og + 0.3) continue
      // one too far from every foot to narrow it changes nothing: its footprint lies within `reach` of its middle
      const reach = o.kind === 'box' ? o.hx + o.hz : o.r
      if (feet.every(([x, z], k) => Math.max(Math.abs(x - o.x), Math.abs(z - o.z)) - reach - 0.8 > rr[k] + 0.01)) continue
      if (old && old.kind === 'cyl' && gapTo(o, old.x, old.z) - old.r < 0.9) continue
      feet.forEach(([x, z], k) => (rr[k] = Math.min(rr[k], gapTo(o, x, z) - 0.8)))
    }
    if (rr.some((v, k) => !(v > 0.3) || !(offRail(feet[k][0], feet[k][1], v) && Number.isFinite(feet[k][0] + feet[k][1])))) {
      if (old) C.push(old)
      return
    }
    feet.forEach(([x, z], k) => C.push({ kind: 'cyl', x, y: (base + top) / 2, z, r: rr[k], hh: (top - base) / 2 }))
  }

  // --- the wash: rock banks on its walls, junipers and dead wood on its rims, scree and driftwood on its floor -
  {
    for (let s = 6; s < CANYON_LEN - 4; s += 5.5) {
      const p = canyonPoint(s)
      const fordish = Math.abs(s - CANYON_FORD_S) < 26
      const depth = canyonDepth(s)
      const rim = canyonRim(s)
      const floor = gh(p.x, p.z)
      ;[-1, 1].forEach((side) => {
        const lx = -p.dz * side, lz = p.dx * side // outward across the wash on this side
        // a granite bank on the wall, facing into the wash (the walls read as rock, not snow slopes)
        if (!fordish && depth > 2.6) {
          const fx = p.x + lx * 6.9, fz = p.z + lz * 6.9
          if (!kept(fx, fz, 1) && pathMask(fx, fz) < 0.2 && inWedge(fx, fz, 4)) {
            const rimH = Math.min(gh(p.x + lx * 10, p.z + lz * 10), gh(p.x + lx * 12, p.z + lz * 12))
            const yaw = Math.atan2(-lx, -lz)
            const f = cliffFit(floor - 0.6, rimH - 0.25 + R() * 0.3, gh(fx, fz))
            const ry = yaw + (R() - 0.5) * 0.2
            out.cliffs.push({ x: fx, y: f.y, z: fz, sx: 7.6, sy: f.h, sz: 2.6, ry, color: WASH_TINT[Math.abs(Math.floor(fx * 7.3 + fz * 3.1)) % 3] })
            // its wall: a box turned with the rock, its face 0.5 m out from the rock's middle (the rock's face stands
            // 0.3-0.65 m out, up to 1.3 where it bulges) and its back 0.9 m in (the rock's is 0.6-0.9 m in)
            const bankX = fx - Math.sin(ry) * 0.2, bankZ = fz - Math.cos(ry) * 0.2
            if (offRail(bankX, bankZ, Math.hypot(3.6, 0.7))) C.push({ kind: 'box', x: bankX, y: f.bottom + f.h / 2, z: bankZ, hx: 3.6, hy: f.h / 2, hz: 0.7, ry })
          }
        }
        if (R() < 0.3) return
        const off = rim + 1.4 + R() * 4.5
        const x = p.x + lx * off, z = p.z + lz * off
        if (!offPath(x, z, 3) || blocked(x, z) || kept(x, z, 2) || !inWedge(x, z, 2.5)) return
        const k = R()
        if (k < 0.4) {
          const b = it(x, z, 0.7 + R() * 0.7, R() * 6, 0.25)
          out.boulders.push(b)
          boulderBall(b)
        }
        else if (k < 0.7) out.junipers.push(it(x, z, 0.7 + R() * 0.5, R() * 6))
        else if (k < 0.85) out.slabs.push(it(x, z, 0.8 + R() * 0.6, R() * 6, 0.15))
        else {
          const sn = it(x, z, 0.75 + R() * 0.35, R() * 6)
          out.snags.push(sn)
          C.push({ kind: 'cyl', x, y: gh(x, z) + 2.5, z, r: 0.4, hh: 2.5 })
          // a raven perched on the snag's broken top
          if (out.ravens.length < 6) out.ravens.push({ x, y: sn.y + SNAG_TOP * (sn.s ?? 1), z, yaw: R() * TAU })
        }
      })
      // the floor: scree beside the frozen trickle, a few boulders and driftwood
      if (!fordish) {
        const half = canyonFloorHalf(s)
        for (let k = 0; k < 3; k++) {
          const side = R() < 0.5 ? -1 : 1, lat = side * (1.9 + R() * (half - 1.6))
          const x = p.x - p.dz * lat + p.dx * (R() - 0.5) * 4, z = p.z + p.dx * lat + p.dz * (R() - 0.5) * 4
          out.scree.push(it(x, z, 0.25 + R() * 0.45, R() * 6, 0.2, { rx: R() * 0.4 }))
        }
        // driftwood: a bleached log washed down and left lying along the floor
        if (R() < 0.3) out.fallen.push(it(p.x + (R() - 0.5) * 3, p.z + (R() - 0.5) * 3, 0.42, Math.atan2(-p.dz, p.dx) + (R() - 0.5) * 0.5, 0.15, { color: '#d9d2ca' }))
        if (R() < 0.25) {
          const lat = (R() < 0.5 ? -1 : 1) * (2 + R() * 1.5)
          out.tumbleweeds.push(it(p.x - p.dz * lat, p.z + p.dx * lat, 0.8 + R() * 0.4, R() * 6, 0))
        }
      }
    }
  }

  // --- buttes: columnar cliff rings with a stepped crest, talus aprons and chutes with scree and boulders ----
  const portal = SITES.portal
  BUTTES.forEach((b, bi) => {
    const walk = bi === 0
    let a = 0
    while (a < TAU) {
      const Rr = butteRadius(b, a)
      const ca = Math.cos(a), sa = Math.sin(a)
      const [nx, nz] = butteNormal(b, a)
      const ring = Rr + b.W * 0.55
      const step = 7.6 / ring
      const ex = b.x + ca * Rr, ez = b.z + sa * Rr // the rim
      const cx = ex + nx * b.W * 0.55, cz = ez + nz * b.W * 0.55
      a += step
      // a gap where the ramp climbs the View Butte (the mine portal stands in front of its wall)
      if (walk && onRamp(cx, cz, 4.5)) continue
      const top = gh(ex - nx * 2.5, ez - nz * 2.5)
      const foot = gh(ex + nx * (b.W + 1), ez + nz * (b.W + 1))
      const yaw = Math.atan2(nx, nz)
      // the crest steps: most columns stop just above the top, some stand proud of it
      const proud = R() < 0.28 ? 2 + R() * 2.2 : 0.6 + R() * 0.9
      const f = cliffFit(foot - 0.6, top + proud, gh(cx, cz))
      const ry = yaw + (R() - 0.5) * 0.12
      out.cliffs.push({ x: cx, y: f.y, z: cz, sx: 9, sy: f.h, sz: 5, ry, color: BUTTE_TINT[Math.abs(Math.floor(cx * 7.3 + cz * 3.1)) % 4] })
      // its wall: a box turned with the rock, its face 1.0 m out from the rock's middle (the rock's face stands 0.7-1.5
      // m out at body height over the apron) and its back 1.3 m in (where the rock's back is, on the View Butte's top)
      const wallX = cx - Math.sin(ry) * 0.15, wallZ = cz - Math.cos(ry) * 0.15
      if (offRail(wallX, wallZ, Math.hypot(4.6, 1.15))) C.push({ kind: 'box', x: wallX, y: f.bottom + f.h / 2, z: wallZ, hx: 4.6, hy: f.h / 2, hz: 1.15, ry })
      // on the View Butte a shelf fills the crack between the rim and the wall's back (a player walking off the rim slid
      // into it and could not climb out): its top 0.3 m under the wall's lowest drawn crest (the highest drawn ground
      // 0.5-7 m in from the wall's back; meshY, the walked mesh, a vertex every 4 m, so rough along the rim), its inner
      // face where the drawn ground rises to that height, its outer face 0.25 m into the wall
      if (walk) {
        const bx = cx - Math.sin(ry) * 0.15, bz = cz - Math.cos(ry) * 0.15, ux = Math.cos(ry), uz = -Math.sin(ry), wx = Math.sin(ry), wz = Math.cos(ry)
        const at = (u: number, w: number) => meshY(bx + ux * u + wx * w, bz + uz * u + wz * w)
        let top = Infinity, inner = -1.15
        for (let u = -4.6; u <= 4.61; u += 0.2) {
          let c = -Infinity
          for (let w = -1.65; w >= -8.15; w -= 0.25) c = Math.max(c, at(u, w))
          top = Math.min(top, c - 0.3)
        }
        for (let u = -4.6; u <= 4.61; u += 0.2) {
          let w = -1.15
          while (w > -8.5 && at(u, w) < top) w -= 0.1
          inner = Math.min(inner, w - 0.05)
        }
        const mw = (inner - 0.9) / 2, hz = (-0.9 - inner) / 2, x = bx + wx * mw, z = bz + wz * mw
        if (offRail(x, z, Math.hypot(4.6, hz))) C.push({ kind: 'box', x, y: top - 3, z, hx: 4.6, hy: 3, hz, ry })
      }
      // the apron below: scree fans and boulders
      for (let k = 0; k < 4; k++) {
        const d = b.W + 1 + R() * 13
        const aa = (R() - 0.5) * 6
        const x = ex + nx * d - nz * aa, z = ez + nz * d + nx * aa
        if (walk && onRamp(x, z, 1)) continue
        if (Math.hypot(x - portal.x, z - portal.z) < 8 || !inWedge(x, z, 1)) continue
        out.scree.push(it(x, z, 0.3 + R() * 0.6, R() * 6, 0.2, { rx: R() * 0.5 }))
      }
      if (R() < 0.22) {
        const d = b.W + 2 + R() * 9
        const x = ex + nx * d, z = ez + nz * d
        if (!(walk && onRamp(x, z, 2)) && Math.hypot(x - portal.x, z - portal.z) > 12 && !kept(x, z) && inWedge(x, z, 3)) {
          const s = 1.0 + R() * 1.8, b = it(x, z, s, R() * 6, 0.3)
          out.boulders.push(b)
          if (s > 1.45 && Math.hypot(x, z) < 594) bigBoulder(x, z, s)
          else if (Math.hypot(x, z) < 594) boulderBall(b)
        }
      }
      if (R() < 0.25) {
        const d = b.W + 3 + R() * 10
        const x = ex + nx * d + nz * 2, z = ez + nz * d - nx * 2
        if (!(walk && onRamp(x, z, 2)) && Math.hypot(x - portal.x, z - portal.z) > 12 && inWedge(x, z, 2)) out.junipers.push(it(x, z, 0.6 + R() * 0.6, R() * 6))
      }
    }
    // the talus chutes below the notches: a spill of boulders and scree
    for (const n of b.notch) {
      const rN = butteRadius(b, n)
      const ux = Math.cos(n), uz = Math.sin(n), vx = -uz, vz = ux
      let bigs = 0
      for (let k = 0; k < 20; k++) {
        const u = b.W * 0.7 + Math.pow(R(), 0.8) * 21
        const v = (R() - 0.5) * 2 * (2.2 + u * 0.38)
        const x = b.x + ux * (rN + u) + vx * v, z = b.z + uz * (rN + u) + vz * v
        if ((walk && onRamp(x, z, 2)) || Math.hypot(x - portal.x, z - portal.z) < 12 || !inWedge(x, z, 2)) continue
        if (k < 7) {
          const s = 0.7 + R() * (k < 2 ? 1.6 : 0.8), b = it(x, z, s, R() * 6, 0.3)
          out.boulders.push(b)
          if (s > 1.45 && bigs++ < 2 && Math.hypot(x, z) < 594) bigBoulder(x, z, s)
          else if (Math.hypot(x, z) < 594) boulderBall(b)
        } else out.scree.push(it(x, z, 0.35 + R() * 0.7, R() * 6, 0.25, { rx: R() * 0.6 }))
      }
    }
    // ponderosas on the butte tops (a few, wind-bent)
    for (let k = 0; k < (bi === 2 ? 5 : 3); k++) {
      const aa = R() * TAU, d = R() * butteRadius(b, aa) * 0.65
      const x = b.x + Math.cos(aa) * d, z = b.z + Math.sin(aa) * d
      if (walk && Math.hypot(x - SITES.summit.x, z - SITES.summit.z) < 9) continue
      const young = R() < 0.4
      ;(young ? out.pinesYoung : out.pinesTall).push(it(x, z, young ? 0.8 + R() * 0.3 : 0.55 + R() * 0.25, R() * 6))
      if (walk) C.push({ kind: 'cyl', x, y: gh(x, z) + 2, z, r: young ? 0.6 : 0.45, hh: 2 })
    }
  })
  // the ramp: boulders along its edges and cairns
  for (let t = 0.08; t < 0.98; t += 0.07) {
    for (const side of [-1, 1]) {
      const bx = RAMP.A[0] + RAMP.dx * RAMP.L * t, bz = RAMP.A[1] + RAMP.dz * RAMP.L * t
      const x = bx + RAMP.dz * side * (RAMP.half + 0.6), z = bz - RAMP.dx * side * (RAMP.half + 0.6)
      if (R() < 0.5) out.boulders.push(it(x, z, 0.5 + R() * 0.4, R() * 6, 0.3))
      else out.cairns.push(it(x, z, 0.55, R() * 6, 0.05))
    }
  }

  // --- the Needles: a field of granite spires, the tallest with an eagle's nest ---------------------------
  {
    const needles = scatterWedge(HOUR, 1220, 30, {
      r0: 412, r1: 548, edge: 0.86, spacing: 14,
      filter: (x, z) => !onButte(x, z, 6) && !kept(x, z, 6) && !onRamp(x, z, 8) && Math.hypot(x - CLIFF[0], z - CLIFF[1]) > 62 && !inPoi(x, z, 6),
      density: (x, z) => 0.35 + 0.65 * (0.5 + 0.5 * noise(x * 0.03 + 7, z * 0.03 - 3)),
    })
    let tallest = { h: 0, i: -1 }
    const lists = [out.spiresA, out.spiresB, out.spiresC]
    const items: Item[] = []
    needles.forEach((p, i) => {
      const h = 14 + p.t * 17 + (p.r > 470 ? 4 : 0)
      const w = 2.5 + p.u * 2.4 + (i % 5 === 0 ? 1.4 : 0)
      const item: Item = { x: p.x, y: p.y - 0.8, z: p.z, sx: w, sy: h, sz: w * (0.78 + p.t * 0.35), ry: p.t * TAU }
      items.push(item)
      if (h > tallest.h) tallest = { h, i }
      // scree at their feet, and a boulder now and then
      for (let k = 0; k < 6; k++) {
        const aa = R() * TAU, d = w + 0.5 + R() * 5
        out.scree.push(it(p.x + Math.cos(aa) * d, p.z + Math.sin(aa) * d, 0.25 + R() * 0.5, R() * 6, 0.2, { rx: R() * 0.5 }))
      }
      if (R() < 0.2) {
        const aa = R() * TAU, d = w + 3 + R() * 3
        const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
        const s2 = 1 + R() * 1.4, b = it(x, z, s2, R() * 6, 0.3)
        out.boulders.push(b)
        if (s2 > 1.45) bigBoulder(x, z, s2)
        else boulderBall(b)
      }
    })
    items.forEach((item, i) => {
      const kind = i === tallest.i ? 1 : i % 3
      lists[kind].push(item)
      spireCols(item, kind, { kind: 'cyl', x: item.x, y: item.y + item.sy! * 0.3, z: item.z, r: item.sx! * 0.75, hh: item.sy! * 0.3 })
    })
    if (tallest.i >= 0) {
      const item = items[tallest.i]
      // variant B is broken off flat at 0.95 of its height: the nest sits on that ledge
      out.nest = { x: item.x, y: item.y + item.sy! * 0.95, z: item.z }
    }
    // hoodoos in little families around the field's inner edge and near the wash
    const hood = scatterWedge(HOUR, 1221, 10, {
      r0: 236, r1: 430, edge: 0.86, spacing: 9,
      filter: (x, z) => !sightline(x, z) && !onButte(x, z, 4) && !kept(x, z, 3) && inCanyon(x, z) < 0.05 && Math.hypot(x - CLIFF[0], z - CLIFF[1]) > 58,
      density: (x, z) => 0.5 + 0.5 * noise(x * 0.04 - 5, z * 0.04 + 1),
    })
    hood.forEach((p) => {
      const n = 2 + Math.floor(p.t * 3)
      for (let k = 0; k < n; k++) {
        const aa = R() * TAU, d = k === 0 ? 0 : 3 + R() * 3
        const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
        if (blocked(x, z, 1) || !inWedge(x, z, 2)) continue
        const h = (k === 0 ? 6.5 : 3.5) + R() * 3.5
        out.hoodoos.push({ x, y: gh(x, z) - 0.3, z, sx: 1.3 + R() * 0.7, sy: h, sz: 1.2 + R() * 0.6, ry: R() * 6 })
        C.push({ kind: 'cyl', x, y: gh(x, z) + h / 2, z, r: 1.0, hh: h / 2 })
      }
    })
    // lone rock spires in the middle country (rock gardens past the quarry), off the sightline
    const lone = scatterWedge(HOUR, 1222, 12, {
      r0: 228, r1: 405, edge: 0.84, spacing: 30,
      filter: (x, z) => !sightline(x, z) && Math.abs(x) > 18 && !kept(x, z, 6) && inCanyon(x, z) < 0.02 && Math.hypot(x - CLIFF[0], z - CLIFF[1]) > 64,
    })
    lone.forEach((p, i) => {
      const h = 7 + p.t * 9
      const w = 1.8 + p.u * 1.6
      const item: Item = { x: p.x, y: p.y - 0.6, z: p.z, sx: w, sy: h, sz: w * 0.85, ry: p.t * TAU }
      lists[i % 3].push(item)
      spireCols(item, i % 3, { kind: 'cyl', x: p.x, y: p.y + h * 0.3, z: p.z, r: w * 0.75, hh: h * 0.3 }, 0.35)
      for (let k = 0; k < 3; k++) {
        const aa = R() * TAU, d = w + 1 + R() * 3
        const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
        if (k === 0) out.slabs.push(it(x, z, 0.7 + R() * 0.5, R() * 6, 0.2))
        else out.junipers.push(it(x, z, 0.6 + R() * 0.4, R() * 6))
      }
    })
  }

  // --- ponderosa groves -----------------------------------------------------------------------------------
  const treeOk = (x: number, z: number) =>
    !sightline(x, z) && inCanyon(x, z) < 0.05 && onButteBand(x, z) < 0.05 && !onButte(x, z, 2) && !kept(x, z, 3) && !onRamp(x, z, 6) && slopeAt(x, z) < 22 && inWedge(x, z, 3)
  scatterWedge(HOUR, 1230, 120, {
    r0: 122, r1: 548, edge: 0.9, spacing: 8,
    filter: treeOk,
    density: (x, z, r) => (ponderosaGrove(x, z) ** 2) * (r < 200 ? 0.7 : 1),
  }).forEach((p) => {
    const s = 0.72 + p.t * 0.45
    out.pinesTall.push(it(p.x, p.z, s, p.u * TAU, 0.15))
    C.push({ kind: 'cyl', x: p.x, y: p.y + 3, z: p.z, r: 0.5 * s + 0.1, hh: 3 })
    // young trees at the grove's edge
    if (p.u < 0.3) {
      const aa = p.t * 12, d = 5 + p.u * 4
      const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
      if (treeOk(x, z) && !blocked(x, z, 1)) {
        out.pinesYoung.push(it(x, z, 0.7 + p.t * 0.5, aa, 0.1))
        C.push({ kind: 'cyl', x, y: gh(x, z) + 1.5, z, r: 0.55, hh: 1.5 })
      }
    }
  })
  scatterWedge(HOUR, 1231, 30, {
    r0: 112, r1: 548, edge: 0.9, spacing: 9,
    filter: treeOk,
    density: (x, z) => 0.2 + ponderosaGrove(x, z) * 0.8,
  }).forEach((p) => {
    out.pinesYoung.push(it(p.x, p.z, 0.75 + p.t * 0.5, p.u * TAU, 0.1))
    C.push({ kind: 'cyl', x: p.x, y: p.y + 1.5, z: p.z, r: 0.55, hh: 1.5 })
  })
  scatterWedge(HOUR, 1232, 9, { r0: 200, r1: 540, edge: 0.88, spacing: 30, filter: treeOk }).forEach((p) => {
    const sn = it(p.x, p.z, 0.8 + p.t * 0.4, p.u * TAU, 0.1)
    out.snags.push(sn)
    C.push({ kind: 'cyl', x: p.x, y: p.y + 2.5, z: p.z, r: 0.4, hh: 2.5 })
    if (out.ravens.length < 9) out.ravens.push({ x: p.x, y: sn.y + SNAG_TOP * (sn.s ?? 1), z: p.z, yaw: p.t * TAU })
  })

  // --- rock: boulders, outcrop slabs, frosted boulders and ice toward 11, erratics toward 1 -----------------
  scatterWedge(HOUR, 1240, 70, {
    r0: 108, r1: 548, edge: 0.92, spacing: 7,
    filter: (x, z) => !kept(x, z, 2) && !onButte(x, z, 1) && inCanyon(x, z) < 0.3 && !onRamp(x, z, 3),
    density: (x, z) => 0.3 + 0.7 * (0.5 + 0.5 * noise(x * 0.025 + 11, z * 0.025)),
  }).forEach((p) => {
    const big = p.t < 0.18
    const s = big ? 1.5 + p.u * 1.8 : 0.5 + p.u * 0.9
    const frost = p.off < -0.17, erratic = p.off > 0.18
    const b = it(p.x, p.z, s * (erratic ? 1.3 : 1), p.t * 20, 0.25, frost ? { color: '#dbe8f6' } : erratic ? { color: '#c4c4cc' } : {})
    out.boulders.push(b)
    if (s > 1.45 && !sightline(p.x, p.z)) bigBoulder(p.x, p.z, s)
    else if (!sightline(p.x, p.z)) boulderBall(b)
    if (frost && p.u < 0.6) out.shards.push(it(p.x + s * 1.1, p.z + 0.4, 0.7 + p.u * 0.5, p.t * 6, 0.1))
  })
  scatterWedge(HOUR, 1241, 34, {
    r0: 120, r1: 548, edge: 0.9, spacing: 12,
    filter: (x, z) => !kept(x, z, 3) && !onButte(x, z, 2) && inCanyon(x, z) < 0.05 && !onRamp(x, z, 4),
    density: (x, z) => 0.5 + 0.5 * noise(x * 0.02 - 4, z * 0.02 + 9),
  }).forEach((p) => {
    out.slabs.push(it(p.x, p.z, 0.8 + p.t * 0.9, p.u * TAU, 0.2))
    if (offPath(p.x + 2.4, p.z - 1.2, 1) && inWedge(p.x + 2.4, p.z - 1.2, 2)) out.junipers.push(it(p.x + 2.4, p.z - 1.2, 0.5 + p.u * 0.5, p.t * 6, 0.1))
  })
  // the frosted border toward the Frost Kingdom: ice shards among the boulders
  scatterWedge(HOUR, 1242, 10, { r0: 140, r1: 540, edge: 0.97, spacing: 25, filter: (_x, _z, _r, off) => off < -0.2 }).forEach((p) => {
    out.shards.push(it(p.x, p.z, 0.9 + p.t * 0.6, p.u * 6, 0.1))
    const b = it(p.x - 1.6, p.z + 1, 1.0 + p.t, p.u * 6, 0.3, { color: '#d7e6f7' })
    out.boulders.push(b)
    boulderBall(b)
  })

  // --- rock gardens: boulder clusters with a juniper and sage tucked among them ---------------------------
  scatterWedge(HOUR, 1243, 28, {
    r0: 116, r1: 545, edge: 0.9, spacing: 24,
    filter: (x, z) => !kept(x, z, 6) && !onButte(x, z, 3) && inCanyon(x, z) < 0.05 && !onRamp(x, z, 6) && !sightline(x, z),
  }).forEach((p) => {
    const tint = p.off < -0.17 ? { color: '#d9e6f5' } : p.off > 0.18 ? { color: '#c6c6ce' } : {}
    const n = 3 + Math.floor(p.t * 4)
    for (let k = 0; k < n; k++) {
      const aa = R() * TAU, d = k === 0 ? 0 : 2.6 + R() * 3.4
      const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
      if (blocked(x, z, 1) || !inWedge(x, z, 2)) continue
      const s = k === 0 ? 1.7 + R() * 1.1 : 0.5 + R() * 0.8, b = it(x, z, s, R() * 20, 0.25, tint)
      out.boulders.push(b)
      if (s > 1.45) bigBoulder(x, z, s)
      else boulderBall(b)
    }
    const jx = p.x + 3.8, jz = p.z - 2.2
    if (offPath(jx, jz, 1) && inWedge(jx, jz, 2)) out.junipers.push(it(jx, jz, 0.6 + p.u * 0.5, p.t * 6, 0.1))
    for (let k = 0; k < 3; k++) {
      const x = p.x - 3 + k * 2.2, z = p.z + 3.5 - k
      if (offPath(x, z) && inWedge(x, z, 1)) out.sage.push(it(x, z, 0.9 + R() * 0.5, R() * 6, 0.12))
    }
    if (p.u < 0.3 && offPath(p.x - 4, p.z - 3, 1) && inWedge(p.x - 4, p.z - 3, 2)) out.slabs.push(it(p.x - 4, p.z - 3, 0.8 + p.t * 0.5, p.u * 6, 0.2))
  })
  // fallen trunks in the groves
  scatterWedge(HOUR, 1244, 16, { r0: 130, r1: 540, edge: 0.9, spacing: 24, filter: treeOk, density: (x, z) => ponderosaGrove(x, z) }).forEach((p) =>
    out.fallen.push(it(p.x, p.z, 0.8 + p.t * 0.35, p.u * TAU, 0.12)),
  )

  // --- ground cover: sagebrush in drifts, golden grass (both culled by distance) ----------------------------
  const sageDrift = (x: number, z: number) => smoothstep(0.04, 0.4, noise(x * 0.018 + 40.2, z * 0.018 + 40.7))
  scatterWedge(HOUR, 1250, 330, {
    r0: 104, r1: 470, edge: 0.95, spacing: 2.7,
    filter: (x, z) => !kept(x, z) && !onButte(x, z, -2) && inCanyon(x, z) < 0.5,
    density: (x, z, r) => sageDrift(x, z) * (r > 380 ? 0.6 : 1),
  }).forEach((p) => out.sage.push(it(p.x, p.z, 0.8 + p.t * 0.7, p.u * TAU, 0.12)))
  scatterWedge(HOUR, 1251, 600, {
    r0: 104, r1: 550, edge: 0.95, spacing: 2.8,
    filter: (x, z) => !kept(x, z) && !onRamp(x, z, 1),
    density: (x, z) => 0.3 + 0.7 * (0.5 + 0.5 * noise(x * 0.02 - 7.7, z * 0.02 + 1.3)),
  }).forEach((p) => out.grass.push(it(p.x, p.z, 0.9 + p.t * 0.8, p.u * TAU, 0.08)))
  // tumbleweeds caught against old stumps (the stump goes on whichever side is clear of the path)
  scatterWedge(HOUR, 1252, 14, { r0: 110, r1: 520, edge: 0.9, spacing: 20, filter: (x, z) => !kept(x, z) }).forEach((p) => {
    out.tumbleweeds.push(it(p.x, p.z, 0.8 + p.t * 0.5, p.u * 6, 0))
    for (const k of [1, -1]) {
      const x = p.x + 3 * k, z = p.z + 1 * k
      if (offPath(x, z, 1) && !blocked(x, z) && inWedge(x, z, 1)) {
        out.stumps.push(it(x, z, 0.8 + p.u * 0.4, p.t * 6, 0.1))
        break
      }
    }
  })

  // --- yuccas and prickly pear on the dry ground between the drifts, bison skulls bleaching in the grass ------
  scatterWedge(HOUR, 1253, 150, {
    r0: 112, r1: 450, edge: 0.93, spacing: 5,
    filter: (x, z) => offPath(x, z, 0.5) && !onButte(x, z, 1) && inCanyon(x, z) < 0.15 && !onRamp(x, z, 1),
    // where the sage thins out: yuccas stand in their own loose colonies
    density: (x, z) => (1 - sageDrift(x, z)) * smoothstep(-0.1, 0.35, noise(x * 0.03 + 21.7, z * 0.03 - 4.4)),
  }).forEach((p) => {
    out.yuccas.push(it(p.x, p.z, 0.8 + p.t * 0.6, p.u * TAU, 0.05))
    // a pup or two beside the parent plant
    if (p.t < 0.45) {
      const aa = p.u * 17, d = 0.9 + p.t * 1.4
      const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
      if (offPath(x, z) && inWedge(x, z, 1)) out.yuccas.push(it(x, z, 0.45 + p.t * 0.4, aa * 3, 0.05))
    }
  })
  scatterWedge(HOUR, 1254, 90, {
    r0: 112, r1: 430, edge: 0.93, spacing: 6,
    filter: (x, z) => offPath(x, z, 0.5) && !onButte(x, z, 1) && inCanyon(x, z) < 0.3 && !onRamp(x, z, 1),
    // on the stony, sunny ground (the same noise that bares the granite)
    density: (x, z) => smoothstep(-0.05, 0.3, noise(x * 0.017 + 5.3, z * 0.017 - 9.1)) * 0.8 + 0.1,
  }).forEach((p) => out.pears.push(it(p.x, p.z, 0.8 + p.t * 0.7, p.u * TAU, 0.06)))
  scatterWedge(HOUR, 1255, 11, {
    r0: 118, r1: 520, edge: 0.9, spacing: 34,
    filter: (x, z) => offPath(x, z, 1) && !onButte(x, z, 1) && !onRamp(x, z, 1),
  }).forEach((p) => out.skulls.push(it(p.x, p.z, 0.9 + p.t * 0.3, p.u * TAU, 0.06, { rx: (p.t - 0.5) * 0.3, rz: (p.u - 0.5) * 0.3 })))

  // --- a rock garden on the slope east of the massif's wing (inside the POI's reach, outside its pad) ----------
  {
    const cx = 72, cz = -344
    const pick: [number, number, number][] = [
      [0, 0, 0], [-6, 3, 1], [5, -4, 2], [-3, -6, 3], [7, 4, 4], [2, 7, 5], [-8, -2, 6], [9, -1, 7], [-4, 9, 8], [4, -9, 9], [-9, 6, 10], [1, -2, 11],
    ]
    for (const [dx, dz, k] of pick) {
      const x = cx + dx, z = cz + dz
      if (!inWedge(x, z, 2) || kept(x, z, 1)) continue
      if (k % 6 === 0) out.junipers.push(it(x, z, 0.7 + (k % 3) * 0.15, k))
      else if (k % 6 === 1 || k % 6 === 4) {
        const b = it(x, z, 0.7 + (k % 4) * 0.3, k * 1.7, 0.25)
        out.boulders.push(b)
        boulderBall(b)
      }
      else if (k % 6 === 2) out.sage.push(it(x, z, 1.0, k, 0.12))
      else if (k % 6 === 3) out.yuccas.push(it(x, z, 1.0, k, 0.05))
      else out.grass.push(it(x, z, 1.1, k, 0.08))
    }
  }

  // --- talus round the foot of the quarry's hill --------------------------------------------------------------
  {
    const q = SITES.quarry
    for (let i = 0; i < 26; i++) {
      // around the back knoll and the two shoulders, just outside their footprints
      const k = i % 3
      const [cx, cz, ax, az] = k === 0 ? [0, -27, 27.5, 18.5] : k === 1 ? [-17, -12, 10.5, 11.5] : [17, -12, 10.5, 11.5]
      const ang = (i / 26) * TAU * 3.7 + R() * 0.6
      const lx = cx + Math.cos(ang) * ax * (1 + R() * 0.15), lz = cz + Math.sin(ang) * az * (1 + R() * 0.15)
      if (lz > -4) continue // not out in the yard
      const [x, z] = toWorld(lx, lz, q.x, q.z, q.yaw)
      if (!inWedge(x, z, 2) || !offPath(x, z, 1)) continue
      const t = R()
      if (t < 0.45) {
        const b = it(x, z, 0.6 + R() * 0.9, R() * 6, 0.25)
        out.boulders.push(b)
        boulderBall(b)
      }
      else if (t < 0.8) out.scree.push(it(x, z, 0.4 + R() * 0.6, R() * 6, 0.2, { rx: R() * 0.5 }))
      else out.junipers.push(it(x, z, 0.6 + R() * 0.4, R() * 6))
    }
  }

  // --- the spoke path: cairns, split-rail fences, lanterns toward the monument, signposts ------------------
  for (let r = 124, i = 0; r < 280; r += 24, i++) {
    const x = i % 2 ? 4.7 : -4.7
    if (Math.abs(r - 182) < 16) continue
    out.cairns.push(it(x, -r, 0.85, i, 0.05))
  }
  const fenceRun = (x: number, z0: number, z1: number) => {
    for (let z = z0; z > z1; z -= 3) out.fence.push({ x, y: gh(x, z - 1.5) - 0.05, z: z - 1.5, s: 1, ry: Math.PI / 2 })
    C.push({ kind: 'box', x, y: gh(x, (z0 + z1) / 2) + 0.6, z: (z0 + z1) / 2, hx: 0.12, hy: 0.6, hz: Math.abs(z0 - z1) / 2 })
  }
  fenceRun(-5.4, -104, -110)
  fenceRun(5.4, -104, -110)
  fenceRun(-5.4, -123, -162)
  fenceRun(5.4, -123, -143)
  fenceRun(5.4, -152, -165)
  for (const r of [258, 274]) for (const x of [-4.3, 4.3]) out.lanterns.push(it(x, -r, 1, x < 0 ? 0 : Math.PI, 0.05))
  for (const [x, z, ry] of [[5.2, -106, 0.3], [-5.0, -205, 2.6], [5.2, -268, -0.4]]) {
    out.signs.push(it(x, z, 1, ry, 0.05))
    C.push({ kind: 'cyl', x, y: gh(x, z) + 1.2, z, r: 0.15, hh: 1.2 })
  }

  // --- the entrance: covered wagon and pack mule, prairie dog town ----------------------------------------
  {
    const w = SITES.wagon
    const [hx, hz] = toWorld(-3.2, 2.5, w.x, w.z, w.yaw)
    out.hitch.push(it(SITES.mule.x - 1.4, SITES.mule.z + 0.4, 1, SITES.mule.yaw + Math.PI / 2, 0.05))
    out.barrels.push(it(hx, hz, 1, 0.2, 0.02))
    const [bx, bz] = toWorld(2.4, -1.2, w.x, w.z, w.yaw)
    out.crates.push(it(bx, bz, 1, w.yaw + 0.3, 0.02), it(bx + 0.2, bz + 0.9, 0.9, w.yaw - 0.2, 0.02))
    out.buckets.push(it(hx + 0.8, hz - 0.3, 1, 0, 0.02))
    const p = SITES.prairie
    for (let k = 0; k < 12; k++) {
      const aa = k * 2.4 + 0.3, d = 2.5 + (k % 4) * 2.3
      const x = p.x + Math.cos(aa) * d, z = p.z + Math.sin(aa) * d
      out.burrows.push(it(x, z, 0.9 + (k % 3) * 0.2, aa, 0.12))
      out.dogs.push({ x, y: gh(x, z) + 0.12, z, yaw: facing(x, z, 0, z + 20) + (k % 3) * 0.6 })
    }
  }

  // --- the quarry yard: block stacks, flatcars on the spur, crates, lanterns -------------------------------
  {
    const q = SITES.quarry
    const stacks: [number, number, number][] = [[-6, 2, 3], [-2.5, 4, 2], [3, 3.5, 3], [6.5, 6, 2], [-8.5, 7, 1], [0, 8.5, 2], [10, 9, 1]]
    stacks.forEach(([lx, lz, n], si) => {
      const [x, z] = toWorld(lx, lz, q.x, q.z, q.yaw)
      const y0 = gh(x, z) - 0.05
      ;(n === 1 ? out.blocks : n === 2 ? out.stacks2 : out.stacks3).push({ x, y: y0, z, s: 1, ry: q.yaw + si * 0.4 })
      C.push({ kind: 'box', x, y: y0 + n * 0.5, z, hx: 0.9, hy: n * 0.5, hz: 0.65, ry: q.yaw + si * 0.4 })
    })
    for (const [lx, lz, kind] of [[-10, 6, 'c'], [-9.2, 7.2, 't'], [-11, 4.6, 'b'], [5, 10, 'c'], [11.5, 4, 'b'], [-4.5, 11, 'r'], [7.5, 0.5, 'k']] as [number, number, string][]) {
      const [x, z] = toWorld(lx, lz, q.x, q.z, q.yaw)
      const target = kind === 'c' ? out.crates : kind === 't' ? out.tnt : kind === 'b' ? out.barrels : kind === 'r' ? out.ropes : out.buckets
      target.push(it(x, z, 1, q.yaw + lx, 0.02))
    }
    for (const [lx, lz] of [[-13, 9], [13, 8]]) {
      const [x, z] = toWorld(lx, lz, q.x, q.z, q.yaw)
      out.lanterns.push(it(x, z, 1, q.yaw, 0.05))
    }
    // a split-rail fence along the yard's front edge, with a gap for the trail
    for (let lx = -15; lx <= 15; lx += 3) {
      if (Math.abs(lx - 1.5) < 4) continue
      const [x, z] = toWorld(lx, 15, q.x, q.z, q.yaw)
      out.fence.push({ x, y: gh(x, z) - 0.05, z, s: 1, ry: q.yaw })
    }
    for (const [a0, a1] of [[-15, -3], [6, 15]]) {
      const [x, z] = toWorld((a0 + a1) / 2 + 1.5, 15, q.x, q.z, q.yaw)
      C.push({ kind: 'box', x, y: gh(x, z) + 0.6, z, hx: (a1 - a0) / 2, hy: 0.6, hz: 0.12, ry: q.yaw })
    }
  }

  // --- the rail spur: from the quarry yard out to the sculptors' camp ---------------------------------------
  // (its points are biomes/rushmore.ts spurPoints(), which buildRails and the forest's pine veto read too)
  const spur = spurPoints().map(([x, z]): [number, number] => [x, z])
  // the mine tramway: out of the portal to the foot of the tipple ramp
  const tram: [number, number][] = [portalLocal(0, -1.5), portalLocal(0, 9), portalLocal(0.5, 18.5)]
  for (const line of [spur, tram]) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      const yaw = Math.atan2(bx - ax, bz - az)
      for (let d = 0.4; d < len; d += 0.9) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len
        out.sleepers.push({ x, y: gh(x, z) + 0.02, z, s: 1, ry: yaw + Math.PI / 2 })
      }
    }
  }
  {
    // flatcars on the spur, ore carts on the tramway
    const put = (line: [number, number][], seg: number, t: number, list: Item[], cols = true) => {
      const [ax, az] = line[seg], [bx, bz] = line[seg + 1]
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t
      const yaw = Math.atan2(bx - ax, bz - az)
      list.push({ x, y: gh(x, z) + 0.12, z, s: 1, ry: yaw })
      if (cols) C.push({ kind: 'box', x, y: gh(x, z) + 1, z, hx: 1.0, hy: 1, hz: 1.7, ry: yaw })
    }
    put(spur, 1, 0.35, out.flatcars)
    // the second stood on the ring line's diamond, segment 2 at 0.55 (train.md §4.8). It waits 2 m behind the first:
    // segment 2 had no room clear of the line between a young pine, a forest pine beside the spur (vetoed since, by
    // biomes/rushmore.ts onSpur) and a boulder
    put(spur, 1, 0.5, out.flatcars)
    put(tram, 0, 0.75, out.carts)
    put(tram, 1, 0.6, out.carts)
  }

  // --- the mine yard, the tipple, the miners' camp, the blast site --------------------------------------
  {
    const p = SITES.portal
    for (const [lx, lz, kind] of [[3.4, 4, 'c'], [3.8, 5.2, 't'], [4.6, 4.4, 't'], [-3.6, 5, 'b'], [-4.2, 6.2, 'b'], [-3.2, 8, 'k'], [5, 9, 'l'], [-6, 10, 'r'], [6.5, 12, 'c']] as [number, number, string][]) {
      const [x, z] = toWorld(lx, lz, p.x, p.z, p.yaw)
      const target = kind === 'c' ? out.crates : kind === 't' ? out.tnt : kind === 'b' ? out.barrels : kind === 'k' ? out.buckets : kind === 'l' ? out.logs : out.ropes
      target.push(it(x, z, 1, p.yaw + lx * 0.3, 0.02))
    }
    for (const [lx, lz] of [[-3.5, 1.8], [4.2, 14]]) {
      const [x, z] = toWorld(lx, lz, p.x, p.z, p.yaw)
      out.lanterns.push(it(x, z, 1, p.yaw, 0.05))
    }
    const mc = SITES.minersCamp
    for (const [lx, lz, kind] of [[3.2, -1, 'k'], [-3.4, 3.4, 'l'], [3.4, 1.8, 'b']] as [number, number, string][]) {
      const [x, z] = toWorld(lx, lz, mc.x, mc.z, mc.yaw)
      ;(kind === 'k' ? out.buckets : kind === 'l' ? out.logs : out.barrels).push(it(x, z, 1, mc.yaw + lz, 0.02))
    }
    const [hx2, hz2] = toWorld(-4.2, -1.5, mc.x, mc.z, mc.yaw)
    out.hitch.push(it(hx2, hz2, 1, mc.yaw + 1.2, 0.05))
    const bs = SITES.blast
    for (const [lx, lz] of [[-2.6, 2.4], [-3.3, 3.0], [2.6, 2.8]]) {
      const [x, z] = toWorld(lx, lz, bs.x, bs.z, bs.yaw)
      out.tnt.push(it(x, z, 1, bs.yaw + lx, 0.02))
    }
  }

  // --- the sculptors' camp: blocks waiting to be carved, crates, buckets, rope ---------------------------
  // (the shed now stands at the front left, clear of the ring line: two blocks, the barrel and a lantern make room)
  {
    const c = SITES.sculptors
    for (const [lx, lz, kind] of [[-3.0, 10.6, 'blk'], [-1.8, 10.8, 'blk'], [6.5, 6.5, 'blk'], [-2.5, 6.2, 'k'], [-2, 6.9, 'k'], [2.8, 6.6, 'r'], [9.5, 1, 'c'], [9.8, 2.2, 'c'], [-7.6, 1.2, 'b']] as [number, number, string][]) {
      const [x, z] = toWorld(lx, lz, c.x, c.z, c.yaw)
      const target = kind === 'blk' ? out.blocks : kind === 'k' ? out.buckets : kind === 'r' ? out.ropes : kind === 'c' ? out.crates : out.barrels
      target.push(it(x, z, kind === 'blk' ? 0.9 : 1, c.yaw + lx * 0.2, 0.02))
    }
    for (const [lx, lz] of [[-11.5, 7.5], [10, 6]]) {
      const [x, z] = toWorld(lx, lz, c.x, c.z, c.yaw)
      out.lanterns.push(it(x, z, 1, c.yaw, 0.05))
    }
  }

  // --- the ford: stones along the frozen trickle either side of the plank bridge ----------------------------
  for (let k = 0; k < 14; k++) {
    const s = CANYON_FORD_S + (k < 7 ? -1 : 1) * (6 + (k % 7) * 2.6 + R() * 1.2)
    const p = canyonPoint(s)
    const lat = (k % 2 ? 1 : -1) * (1.7 + R() * 0.8)
    const x = p.x - p.dz * lat, z = p.z + p.dx * lat
    if (!offPath(x, z, 0.5)) continue
    out.boulders.push(it(x, z, 0.45 + R() * 0.5, R() * 6, 0.3))
  }

  // --- bighorn sheep: on the Mine Butte rim, the View Butte apron, the quarry terraces ---------------------
  {
    const addSheep = (x: number, z: number, yaw: number, s = 1) => out.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw, s })
    const mb = BUTTES[1]
    for (const [aa, dd] of [[2.2, 0.55], [2.5, 0.72], [2.0, 0.82]]) {
      const rr = butteRadius(mb, aa) * dd
      const x = mb.x + Math.cos(aa) * rr, z = mb.z + Math.sin(aa) * rr
      addSheep(x, z, facing(x, z, CLIFF[0], CLIFF[1]) + (dd - 0.7), 1.15)
    }
    const vb = BUTTES[0]
    for (const [aa, dd] of [[0.4, 1.0], [0.6, 1.0], [0.25, 1.0]]) {
      const rr = butteRadius(vb, aa) + vb.W + 4 + dd * 3 * aa
      const x = vb.x + Math.cos(aa) * rr, z = vb.z + Math.sin(aa) * rr
      addSheep(x, z, aa * 3, 1.1)
    }
    const q = SITES.quarry
    for (const [lx, lz, top] of [[-8, -8, 3.0], [5, -12.5, 6.0]]) {
      const [x, z] = toWorld(lx, lz, q.x, q.z, q.yaw)
      out.sheep.push({ x, y: q.y + 0.15 + top, z, yaw: q.yaw + lx * 0.2, s: 1.1, ledge: true })
    }
  }

  // --- round the monument: the generic scatter leaves 80 m about the cliff to the POI, which builds within ~55 m;
  // the ring between gets its own dressing (never on the POI's footprint, the paths or the camps) ------------
  {
    const ringOk = (x: number, z: number) => {
      const d = Math.hypot(x - CLIFF[0], z - CLIFF[1])
      return d > 44 && d < 90 && inWedge(x, z, 2) && Math.hypot(x, z) < 546 && !inPoi(x, z, 3) && pathMask(x, z) < 0.2 &&
        !kept(x, z, 2) && !onRamp(x, z, 4) && !onButte(x, z, 2) && inCanyon(x, z) < 0.05
    }
    const tall = (x: number, z: number) => ringOk(x, z) && slopeAt(x, z) < 20
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1270, 16, { ignoreBlocked: true, spacing: 12, filter: tall }).forEach((p) => {
      const s = 0.75 + p.t * 0.4
      out.pinesTall.push(it(p.x, p.z, s, p.u * TAU, 0.15))
      C.push({ kind: 'cyl', x: p.x, y: p.y + 3, z: p.z, r: 0.5 * s + 0.1, hh: 3 })
    })
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1271, 14, { ignoreBlocked: true, spacing: 8, filter: tall }).forEach((p) => {
      out.pinesYoung.push(it(p.x, p.z, 0.75 + p.t * 0.5, p.u * TAU, 0.1))
      C.push({ kind: 'cyl', x: p.x, y: p.y + 1.5, z: p.z, r: 0.55, hh: 1.5 })
    })
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1272, 34, { ignoreBlocked: true, spacing: 5, filter: ringOk }).forEach((p) => {
      const s = 0.5 + p.t * 1.3, b = it(p.x, p.z, s, p.u * 20, 0.25)
      out.boulders.push(b)
      if (s > 1.45) bigBoulder(p.x, p.z, s)
      else boulderBall(b)
    })
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1273, 26, { ignoreBlocked: true, spacing: 5, filter: ringOk }).forEach((p) => out.junipers.push(it(p.x, p.z, 0.55 + p.t * 0.6, p.u * TAU, 0.1)))
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1274, 10, { ignoreBlocked: true, spacing: 10, filter: ringOk }).forEach((p) => out.slabs.push(it(p.x, p.z, 0.7 + p.t * 0.7, p.u * TAU, 0.2)))
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1275, 70, { ignoreBlocked: true, spacing: 2.6, filter: (x, z) => ringOk(x, z) && sageDrift(x, z) > 0.3 }).forEach((p) => out.sage.push(it(p.x, p.z, 0.8 + p.t * 0.7, p.u * TAU, 0.12)))
    scatterDisc(CLIFF[0], CLIFF[1], 90, 1276, 150, { ignoreBlocked: true, spacing: 2.4, filter: ringOk }).forEach((p) => out.grass.push(it(p.x, p.z, 0.9 + p.t * 0.8, p.u * TAU, 0.08)))
  }

  // --- backdrop: ponderosa slopes, granite fins and domes on the crests, needles on the hills (pines and needles
  // solid where they reach inside the wall at r 594; no fin does) ------------------------------------------------
  const lk = SITES.lookout
  const awayFromLookout = (x: number, z: number, r: number) => Math.hypot(x - lk.x, z - lk.z) > r
  scatterWedge(HOUR, 1260, 190, {
    r0: 562, r1: 830, edge: 0.96, spacing: 9, ignoreBlocked: true,
    density: (x, z) => 0.25 + 0.75 * (0.5 + 0.5 * noise(x * 0.01 + 2, z * 0.01 - 5)),
    filter: (x, z) => slopeAt(x, z) < 34 && awayFromLookout(x, z, 20),
  }).forEach((p) => {
    const s = 0.9 + p.t * 0.6
    out.farPines.push(it(p.x, p.z, s, p.u * TAU, 0.2))
    // one inside the wall at r 594: its trunk (five-sided, 0.5 per unit at its foot), solid to 6 m
    if (Math.hypot(p.x, p.z) < 594.5 && offRail(p.x, p.z, 0.45 * s)) C.push({ kind: 'cyl', x: p.x, y: gh(p.x, p.z) + 2.8, z: p.z, r: 0.45 * s, hh: 3.2 })
  })
  scatterWedge(HOUR, 1261, 26, {
    r0: 570, r1: 800, edge: 0.96, spacing: 26, ignoreBlocked: true,
    filter: (x, z) => awayFromLookout(x, z, 22),
  }).forEach((p, i) => {
    const h = 20 + p.t * 26, w = 4 + p.u * 4
    const item: Item = { x: p.x, y: p.y - 2, z: p.z, sx: w, sy: h, sz: w * 0.8, ry: p.t * TAU }
    ;(i % 2 ? out.spiresB : out.spiresA).push(item)
    // one whose flared foot (1.2 times its radius) reaches inside the wall at r 594 is solid like the Needles
    if (Math.hypot(p.x, p.z) - 1.2 * w < 594) spireCols(item, i % 2, null)
  })
  // the crests of the backdrop's granite ranges (where its ridged noise peaks)
  const crest = (x: number, z: number) => ridged(x * 0.0062 + 3.3, z * 0.0062 - 7.1, 3)
  scatterWedge(HOUR, 1262, 34, {
    r0: 590, r1: 845, edge: 0.96, spacing: 22, ignoreBlocked: true,
    density: (x, z) => smoothstep(0.5, 0.75, crest(x, z)),
    filter: (x, z) => awayFromLookout(x, z, 24),
  }).forEach((p) => {
    const w = 12 + p.t * 12, h = 14 + p.u * 18
    out.fins.push({ x: p.x, y: p.y - 2.2, z: p.z, sx: w, sy: h, sz: 4 + p.u * 3, ry: p.t * Math.PI + 0.3 * Math.sin(p.x) })
  })
  scatterWedge(HOUR, 1263, 18, {
    r0: 600, r1: 850, edge: 0.96, spacing: 40, ignoreBlocked: true,
    density: (x, z) => smoothstep(0.35, 0.65, crest(x, z)),
    filter: (x, z) => awayFromLookout(x, z, 30),
  }).forEach((p) => {
    const rr = 12 + p.t * 12
    out.domes.push({ x: p.x, y: p.y - 2.2, z: p.z, sx: rr, sy: rr * (0.6 + p.u * 0.35), sz: rr * (0.8 + p.t * 0.3), ry: p.u * TAU })
  })

  // --- the ring railway (train.md §4.8) -----------------------------------------------------------------
  // The line crosses the sector at r 281: over the quarry spur at the diamond (θ 352.8), across the avenue to the
  // monument (θ 0), with Granite Gap's platform on its outer side (θ 0.88-8.06). Everything above is laid out as
  // before, so every scatter draws the same numbers; the props it left on the corridor (closer than 6 m, or in the
  // halt's keep-out) are dealt with here. Trees, snags, spires, and boulders, slabs and junipers from scale 1 slide
  // straight away from the line, 0.5 m at a time, to the first place clear of it where they land on nothing solid;
  // the rest are dropped, and so are the spur's sleepers within 3 m of the line (the diamond takes their place). A
  // collider at a prop's own feet goes with it, and a raven with its snag; small things under a moved prop are
  // cleared, and under the site pines and stone beds the monument now plants clear of the line (poi.ts).
  {
    const BOX = PROP_BOX
    // what a moved prop may stand over (and clears away); the minimum scale of the families that move
    const SMALL = new Set(['sage', 'grass', 'scree', 'tumbleweeds', 'burrows', 'shards', 'yuccas', 'pears', 'skulls', 'buckets', 'ropes'])
    const MOVE: Record<string, number> = { pinesTall: 0, pinesYoung: 0, snags: 0, spiresA: 0, spiresB: 0, spiresC: 0, boulders: 1, slabs: 1, junipers: 1 }
    const TREE = new Set(['pinesTall', 'pinesYoung', 'snags'])
    const lists = out as unknown as Record<string, Item[]>
    const tc = { s: 0, d: 0 }
    const key = (x: number, z: number) => `${x.toFixed(3)},${z.toFixed(3)}`
    const feet = new Map<string, Shape[]>()
    for (const c of C) {
      const l = feet.get(key(c.x, c.z))
      if (l) l.push(c)
      else feet.set(key(c.x, c.z), [c])
    }
    // what a prop stands on: a tree its trunk, anything else its box
    const foot = (k: string, it: { x: number; z: number; ry?: number; s?: number; sx?: number; sz?: number }) =>
      TREE.has(k) ? ([it.x - 1, it.z - 1, it.x + 1, it.z + 1] as [number, number, number, number]) : itemBox(it, BOX[k], 0)
    const solid: [number, number, number, number][] = []
    const hits = (b: number[]) => solid.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])
    const dropped = new Set<Item>()
    const movers: [string, Item][] = []
    for (const [k, b] of Object.entries(BOX)) {
      for (const it of lists[k]) {
        if (itemClear(it, b)) {
          if (!SMALL.has(k)) solid.push(foot(k, it))
        } else if (k in MOVE && (it.s ?? 1) >= MOVE[k]) movers.push([k, it])
        else dropped.add(it)
      }
    }
    // the spur's sleepers within 3 m of the line make way for the diamond; the rest are solid
    out.sleepers = out.sleepers.filter((sl) => {
      trackCoords(sl.x, sl.z, tc)
      if (Math.abs(tc.d) >= 3) solid.push(itemBox(sl, [-1, 1, -0.13, 0.13], 0))
      return Math.abs(tc.d) >= 3
    })
    // the site pines and stone beds the monument plants clear of the line
    const sites = SITE_RAIL_MOVES.map(([, , bx, bz]) => [CLIFF_X + bx, CLIFF_Z + bz] as const)
    for (const [x, z] of sites) solid.push([x - 2.5, z - 2.5, x + 2.5, z + 2.5])
    const fits = new Map(spires.map((f) => [f[0], f] as const))
    const placed: [number, number, number, number][] = []
    for (const [k, it] of movers) {
      trackCoords(it.x, it.z, tc)
      const r = Math.hypot(it.x, it.z), sg = tc.d >= 0 ? 1 : -1
      const ux = (it.x / r) * sg, uz = (it.z / r) * sg
      const reach = TREE.has(k) || k.startsWith('spires') ? 12 : 9
      let to: { x: number; z: number; ry?: number; s?: number; sx?: number; sz?: number } | null = null
      for (let st = 0.5; st <= reach && !to; st += 0.5) {
        const p = { x: it.x + ux * st, z: it.z + uz * st, ry: it.ry, s: it.s, sx: it.sx, sz: it.sz }
        if (!itemClear(p, BOX[k]) || hits(foot(k, p))) continue
        if (inPoi(p.x, p.z, 1) || kept(p.x, p.z, 1) || onRamp(p.x, p.z, 2) || !offPath(p.x, p.z, 0.5) || sightline(p.x, p.z) || slopeAt(p.x, p.z) > 24) continue
        to = p
      }
      if (!to) {
        dropped.add(it)
        continue
      }
      const dg = gh(to.x, to.z) - gh(it.x, it.z)
      const own = feet.get(key(it.x, it.z)) ?? []
      for (const c of own) {
        c.x += to.x - it.x
        c.z += to.z - it.z
        c.y += dg
      }
      // a boulder whose ball the corridor had kept away gets it now (boulderBall)
      if (k === 'boulders' && !own.length && (it.s ?? 1) >= 1) C.push({ kind: 'ball', x: to.x, y: gh(to.x, to.z) - 0.14 * (it.s ?? 1), z: to.z, r: 0.8 * (it.s ?? 1) })
      for (const rv of out.ravens) if (rv.x === it.x && rv.z === it.z) Object.assign(rv, { x: to.x, y: rv.y + dg, z: to.z })
      if (out.nest.x === it.x && out.nest.z === it.z) Object.assign(out.nest, { x: to.x, y: out.nest.y + dg, z: to.z })
      const old = fits.get(it)?.[2]
      if (old) Object.assign(old, { x: to.x, y: old.y + dg, z: to.z })
      Object.assign(it, { x: to.x, y: it.y + dg, z: to.z })
      const f = foot(k, it)
      solid.push(f)
      placed.push(f)
    }
    // small things under a moved prop go, and anything under a site pine or stone bed
    const under = (it: Item, boxes: [number, number, number, number][]) => boxes.some((o) => it.x > o[0] && it.x < o[2] && it.z > o[1] && it.z < o[3])
    const siteBoxes = sites.map(([x, z]) => [x - 2.5, z - 2.5, x + 2.5, z + 2.5] as [number, number, number, number])
    for (const k of Object.keys(BOX)) for (const it of lists[k]) if ((SMALL.has(k) && under(it, placed)) || under(it, siteBoxes)) dropped.add(it)
    // the spur's own dressing: a scatter item that reaches its rails (reachesSpur) goes too, after its draws like the
    // rest. A moved prop can't be there: the spur's sleepers are solid to the slide.
    {
      const moved = new Set(movers.map(([, it]) => it))
      for (const k of SPUR_DRESSING) for (const it of lists[k]) if (!dropped.has(it) && !moved.has(it) && reachesSpur(k, it)) dropped.add(it)
    }
    const gone = new Set<Shape>()
    for (const it of dropped) for (const c of feet.get(key(it.x, it.z)) ?? []) gone.add(c)
    for (const k of Object.keys(BOX)) {
      const keep = lists[k].filter((it) => !dropped.has(it))
      lists[k].length = 0
      lists[k].push(...keep)
    }
    const fitKeep = spires.filter(([sp]) => !dropped.has(sp))
    spires.length = 0
    spires.push(...fitKeep)
    const keepC = C.filter((c) => !gone.has(c))
    C.length = 0
    C.push(...keepC)
    out.ravens = out.ravens.filter((rv) => !out.snags.every((sn) => sn.x !== rv.x || sn.z !== rv.z))
    out.sheep = out.sheep.filter((sh) => sh.ledge || itemClear({ x: sh.x, z: sh.z, ry: sh.yaw, s: sh.s }, [-0.36, 0.36, -0.71, 0.7]))
  }

  // --- solid props: outcrop slabs from scale 1.2 up, crates, barrels and lantern posts ---------------------
  // a slab (props.slab: a 3 x 2 plate under a 2 x 1.4 block turned 0.4 and set 0.4 along, 0.62-0.67 per unit over the
  // ground): a box inside the block, from the ground to just under its top (the plate round it is under a step)
  for (const sl of out.slabs) {
    const k = sl.s ?? 1, ry = sl.ry ?? 0
    if (k < 1.2) continue
    const x = sl.x + k * (0.4 * Math.cos(ry) - 0.1 * Math.sin(ry)), z = sl.z - k * (0.4 * Math.sin(ry) + 0.1 * Math.cos(ry))
    const g = gh(sl.x, sl.z), top = sl.y + 0.74 * k
    if (offRail(x, z, 0.9 * k)) C.push({ kind: 'box', x, y: (g - 0.1 + top) / 2, z, hx: 0.9 * k, hy: (top - g + 0.1) / 2, hz: 0.63 * k, ry: ry + 0.4 })
  }
  // crates (0.92 x 0.63 x 0.64) and barrels (0.6 across, 0.92 tall) at 90% of their size; lantern posts at the post
  // (0.16 square, 2.55 m tall)
  for (const c of out.crates) {
    const k = c.s ?? 1, top = c.y + 0.57 * k
    if (offRail(c.x, c.z, 0.5 * k)) C.push({ kind: 'box', x: c.x, y: (c.y - 0.1 + top) / 2, z: c.z, hx: 0.41 * k, hy: (top - c.y + 0.1) / 2, hz: 0.29 * k, ry: c.ry })
  }
  for (const b of out.barrels) if (offRail(b.x, b.z, 0.27)) C.push({ kind: 'cyl', x: b.x, y: b.y + 0.375, z: b.z, r: 0.27, hh: 0.475 })
  for (const l of out.lanterns) if (offRail(l.x, l.z, 0.12)) C.push({ kind: 'cyl', x: l.x, y: l.y + 1.125, z: l.z, r: 0.12, hh: 1.325 })
  // the spires last, so each stands clear of a jump from whatever is beside it
  for (const [sp, kind, old, pad] of spires) fitSpire(sp, kind, old, pad)
  return out
})()

// ---------------------------------------------------------------------------------------------------------
// Trails, yards and rail beds: one merged ground-hugging mesh with vertex colours

export const TRAILS: [number, number][][] = (() => {
  const q = SITES.quarry, c = SITES.sculptors, p = SITES.portal, mc = SITES.minersCamp
  const [qx, qz] = toWorld(1.5, 16, q.x, q.z, q.yaw)
  // along the outer bank of the wash from the path to the arch
  const bank: [number, number][] = [[-1.5, FORD.z - 20]]
  for (let s = CANYON_FORD_S - 24; s > 40; s -= 8) {
    const pt = canyonPoint(s)
    const off = canyonRim(s) + 3.2
    bank.push([pt.x - pt.dz * off, pt.z + pt.dx * off])
  }
  {
    const pa = canyonPoint(ARCH_S + 5), off = canyonRim(ARCH_S + 5) + 5
    bank.push([pa.x - pa.dz * off, pa.z + pa.dx * off])
  }
  return [
    // path → quarry
    [[-2, -205], [-12, -207], [qx, qz]],
    // POI west → round the west end of the massif → the View Butte ramp
    [[-30, -318], [-58, -326], [-84, -346], [-91, -372], [-82, -398], [-60, -415], [RAMP.A[0] + 4, RAMP.A[1] + 8], [RAMP.A[0], RAMP.A[1]]],
    // POI east → round the east end, past the miners' camp → mine yard
    [[32, -316], [60, -326], [84, -348], [86, -372], [80, -394], [62, -410], toWorld(0, 26, p.x, p.z, p.yaw), toWorld(0, 3, p.x, p.z, p.yaw)],
    // mine trail → miners' camp
    [[85, -360], [mc.x + 3, mc.z]],
    // path → wagon and prairie dogs
    [[3, -146], [12, -142], [SITES.wagon.x - 3, SITES.wagon.z - 1]],
    [[3, -150], [SITES.prairie.x - 6, SITES.prairie.z + 2]],
    // the wash's outer bank → the arch
    bank,
    // sculptors' camp ← POI
    [[-24, -305], [c.x + 6, c.z - 2]],
    // picnic rock ← POI
    [[26, -306], [SITES.picnic.x - 3, SITES.picnic.z]],
  ]
})()

function colorize(g: THREE.BufferGeometry, hex: string, jitter = 0) {
  const n = g.attributes.position.count
  const c = new THREE.Color(hex)
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const k = 1 + (jitter ? (((i * 7919) % 13) / 13 - 0.5) * jitter : 0)
    col[i * 3] = c.r * k
    col[i * 3 + 1] = c.g * k
    col[i * 3 + 2] = c.b * k
  }
  const out = g.index ? g.toNonIndexed() : g
  if (out.attributes.uv) out.deleteAttribute('uv')
  out.setAttribute('color', new THREE.BufferAttribute(g.index ? (() => {
    const ni = new Float32Array(out.attributes.position.count * 3)
    const idx = g.index!.array
    for (let i = 0; i < idx.length; i++) ni.set(col.subarray(idx[i] * 3, idx[i] * 3 + 3), i * 3)
    return ni
  })() : col, 3))
  return faceUp(out)
}

/**
 * Turn every triangle of a ground decal to face up (a strip's winding follows the direction it was drawn in, so
 * one running toward +z would face down and be culled). Non-indexed geometry; swaps two corners of each flipped
 * triangle, positions and colours alike.
 */
function faceUp(g: THREE.BufferGeometry) {
  const p = g.attributes.position.array as Float32Array
  const c = g.attributes.color.array as Float32Array
  for (let t = 0; t < p.length; t += 9) {
    const ax = p[t + 3] - p[t], az = p[t + 5] - p[t + 2]
    const bx = p[t + 6] - p[t], bz = p[t + 8] - p[t + 2]
    if (az * bx - ax * bz >= 0) continue // normal y = az·bx − ax·bz
    for (let k = 0; k < 3; k++) {
      const u = p[t + 3 + k], v = c[t + 3 + k]
      p[t + 3 + k] = p[t + 6 + k]
      p[t + 6 + k] = u
      c[t + 3 + k] = c[t + 6 + k]
      c[t + 6 + k] = v
    }
  }
  g.attributes.position.needsUpdate = true
  g.deleteAttribute('normal')
  return g
}

export function buildDecals() {
  const parts: THREE.BufferGeometry[] = []
  for (const t of TRAILS) parts.push(colorize(groundStrip(t, 2.4, { lift: 0.07, step: 3 }), '#dccbb8', 0.08))
  const q = SITES.quarry, c = SITES.sculptors, p = SITES.portal, pr = SITES.prairie
  parts.push(colorize(groundDisc(q.x + Math.sin(q.yaw) * 4, q.z + Math.cos(q.yaw) * 4, 15, { lift: 0.06, wobble: 0.25, seed: 3, seg: 30, rings: 4 }), '#cdbfb2', 0.1))
  parts.push(colorize(groundDisc(c.x, c.z, 11, { lift: 0.06, wobble: 0.2, seed: 5, seg: 26, rings: 3 }), '#d8ccbe', 0.08))
  const [my, mz] = toWorld(0, 14, p.x, p.z, p.yaw)
  parts.push(colorize(groundDisc(my, mz, 13, { lift: 0.06, wobble: 0.3, seed: 7, seg: 26, rings: 4 }), '#a99482', 0.12))
  parts.push(colorize(groundDisc(pr.x, pr.z, 10, { lift: 0.05, wobble: 0.35, seed: 9, seg: 24, rings: 3 }), '#c4a57e', 0.12))
  parts.push(colorize(groundDisc(SITES.minersCamp.x, SITES.minersCamp.z, 6, { lift: 0.06, wobble: 0.3, seed: 11, seg: 20, rings: 2 }), '#d2c2ae', 0.1))
  return mergeAll(parts)
}

/**
 * A rail line's drawn stretches: for each segment its start, direction and length, and the 2 m pieces drawn along it as
 * [from, to]. A piece with an end within 3.2 m of the ring line's centreline is left out: the diamond's rails take
 * over there (train.md §4.5, §4.8). `buildRails` draws the pieces, and the corridor pass keeps the spur's dressing off.
 */
type RailSeg = { ax: number; az: number; dx: number; dz: number; len: number; on: [number, number][] }
function railPieces(line: readonly (readonly [number, number])[]): RailSeg[] {
  const tc = { s: 0, d: 0 }
  const segs: RailSeg[] = []
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const dx = (bx - ax) / len, dz = (bz - az) / len
    const n = Math.max(1, Math.ceil(len / 2))
    const on: [number, number][] = []
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * len, t1 = ((k + 1) / n) * len
      trackCoords(ax + dx * t0, az + dz * t0, tc)
      const d0 = Math.abs(tc.d)
      trackCoords(ax + dx * t1, az + dz * t1, tc)
      if (Math.min(d0, Math.abs(tc.d)) >= 3.2) on.push([t0, t1])
    }
    segs.push({ ax, az, dx, dz, len, on })
  }
  return segs
}

/** A strip along a segment: from u0 to u1 along it, w either side of its centreline. */
type Strip = { ax: number; az: number; dx: number; dz: number; u0: number; u1: number }
/** Whether a disc (centre x, z, radius r) reaches into the strip (u0…u1 along, |v| < w across). */
function discOnStrip(x: number, z: number, r: number, st: Strip, w: number) {
  const px = x - st.ax, pz = z - st.az
  const u = px * st.dx + pz * st.dz, v = -px * st.dz + pz * st.dx
  const du = Math.max(st.u0 - u, 0, u - st.u1), dv = Math.max(Math.abs(v) - w, 0)
  return du * du + dv * dv < r * r
}
/** Whether an item's turned and scaled geometry box (rail/clear.ts's convention) overlaps the strip: two rectangles, four axes. */
function boxOnStrip(it: { x: number; z: number; ry?: number; s?: number; sx?: number; sz?: number }, b: LocalBox, st: Strip, w: number) {
  const sx = it.sx ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1
  const c = Math.cos(it.ry ?? 0), sn = Math.sin(it.ry ?? 0)
  const box: number[] = [], strip: number[] = []
  for (const lx of [b[0] * sx, b[1] * sx]) for (const lz of [b[2] * sz, b[3] * sz]) box.push(it.x + lx * c + lz * sn, it.z - lx * sn + lz * c)
  for (const u of [st.u0, st.u1]) for (const v of [-w, w]) strip.push(st.ax + st.dx * u - st.dz * v, st.az + st.dz * u + st.dx * v)
  for (const [nx, nz] of [[st.dx, st.dz], [-st.dz, st.dx], [c, -sn], [sn, c]]) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
    for (let i = 0; i < 8; i += 2) {
      const pa = box[i] * nx + box[i + 1] * nz, pb = strip[i] * nx + strip[i + 1] * nz
      a0 = Math.min(a0, pa)
      a1 = Math.max(a1, pa)
      b0 = Math.min(b0, pb)
      b1 = Math.max(b1, pb)
    }
    if (a1 <= b0 || b1 <= a0) return false
  }
  return true
}

/** Iron rails along the spur (biomes/rushmore.ts spurPoints()) and the tramway (one merged mesh). */
export function buildRails() {
  const a = new Asm()
  const lines: (readonly (readonly [number, number])[])[] = [spurPoints(), [portalLocal(0, -1.5), portalLocal(0, 9), portalLocal(0.5, 18.5)]]
  for (const line of lines)
    for (const { ax, az, dx, dz, on } of railPieces(line))
      for (const [t0, t1] of on)
        for (const side of [-0.55, 0.55]) {
          const x0 = ax + dx * t0 - dz * side, z0 = az + dz * t0 + dx * side
          const x1 = ax + dx * t1 - dz * side, z1 = az + dz * t1 + dx * side
          a.bar([x0, gh(x0, z0) + 0.16, z0], [x1, gh(x1, z1) + 0.16, z1], 0.08, 0.1, '#55555c')
        }
  return a.build().prop.solid!
}

function mergeAll(list: THREE.BufferGeometry[]) {
  // all parts are non-indexed with position, normal and color
  let n = 0
  for (const g of list) n += g.attributes.position.count
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3)
  let o = 0
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals()
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    col.set(g.attributes.color.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.computeBoundingSphere()
  return out
}

/** Frozen ponds toward the Glacier Lakelands (1 o'clock), with erratic boulders on their shores. */
export const PONDS: [number, number, number][] = [
  [...rp(318, 12.6), 7.5],
  [...rp(452, 12.4), 9],
  [...rp(262, 12.8), 5.5],
]
/** The frozen ponds and the frozen trickle down the floor of the wash (it drains into the first pond). */
export function buildPonds() {
  const parts = PONDS.map(([x, z, r], i) => colorize(groundDisc(x, z, r, { lift: 0.07, wobble: 0.3, seed: 20 + i, seg: 24, rings: 3 }), '#cfe4f2'))
  const creek: [number, number][] = []
  for (let s = 2; s < CANYON_LEN - 10; s += 3) {
    const p = canyonPoint(s)
    const w = 0.35 * Math.sin(s * 0.21) // a gentle meander within the floor
    creek.push([p.x - p.dz * w, p.z + p.dx * w])
  }
  // the frozen trickle: pale blue ice, wider and narrower by turns (overlapping runs of different widths), with a
  // glaze of clear ice down the middle of the wider runs
  for (let i = 0, k = 0; i < creek.length - 2; i += 4, k++) {
    const run = creek.slice(i, i + 6)
    const w = 2.1 + 1.3 * (0.5 + 0.5 * Math.sin(k * 2.3 + 0.7))
    parts.push(colorize(groundStrip(run, w, { lift: 0.15 + (k % 2) * 0.01, step: 2 }), '#b4cfe4', 0.08))
    if (w > 2.8) parts.push(colorize(groundStrip(run, w * 0.35, { lift: 0.18, step: 2 }), '#e4f0f8', 0.05))
  }
  return mergeAll(parts)
}

/**
 * Landmark colliders to world space, leaving out one marked `offRail` that is not clear of the rail corridor by 6 m
 * past its reach (what `rail.conflicts(6)` checks).
 */
export function worldCols(p: Placed, cols: LShape[]): Shape[] {
  const out: Shape[] = []
  for (const c of cols) {
    const [x, z] = toWorld(c.x, c.z, p.x, p.z, p.yaw)
    if (c.offRail && railBlocked(x, z, (c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r) + 1.5)) continue
    if (c.kind === 'box') out.push({ kind: 'box', x, y: p.y + c.y, z, hx: c.hx, hy: c.hy, hz: c.hz, ry: (c.ry ?? 0) + p.yaw })
    else if (c.kind === 'ball') out.push({ kind: 'ball', x, y: p.y + c.y, z, r: c.r })
    else out.push({ kind: 'cyl', x, y: p.y + c.y, z, r: c.r, hh: c.hh })
  }
  return out
}

export { D as DEG }
