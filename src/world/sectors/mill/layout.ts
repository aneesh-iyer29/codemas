/**
 * Where everything in the mill sector goes. Pure data (no React): instance lists per prop family, landmark
 * placements, ground decals (ice, cart ruts, furrows), critter starting points and colliders, all generated
 * once, deterministically, in the sector frame (u = metres out along the centre line, v = metres across it,
 * + toward 3 o'clock) from the same layout the biome carves into the terrain.
 */
import * as THREE from 'three'
import { groundHeight, rng } from '../../shape'
import type { Item } from '../scatter'
import {
  BROOK, colShift, colSpan, colWob, COVERED_BRIDGE, DOWNS, DUCKS, FARM, fieldCol, fieldDir, fieldRow, fieldType, hash01, ICE_LIFT, KNOLLS, LANES,
  ORCHARD, PLANK_BRIDGE, POI, POND, pondDist, pondEdge, POOL, RIVER, riverFar, ROWS, rowWob, SCARECROW, STONE_BRIDGE, vnoise, water, WINDMILL, type WPt,
} from '../biomes/mill'
import { courseUV, halfWidth, RUN_LEN, SHOULDER } from './run'
import { corridorGap, cutShapes, instanceClear, instanceXZ, pointsClear } from './corridor'
import { railClear, shapeClear } from '../../rail/clear'

const { sin, cos, atan2, hypot, sqrt, abs, min, max, floor, PI } = Math
const SA = sin(PI / 3), CA = cos(PI / 3)
const TAN_EDGE = Math.tan((14.5 * PI) / 180)

/** World [x, z] of a sector-frame point. */
export const XZ = (u: number, v: number): [number, number] => [u * SA + v * CA, -u * CA + v * SA]
/** Yaw that lays a prop's local +X along the sector-frame direction (du, dv). */
export const yawX = (du: number, dv: number) => PI / 6 - atan2(dv, du)
/** Yaw that turns a prop's local +Z (its front) toward the sector-frame direction (du, dv). */
export const yawZ = (du: number, dv: number) => (2 * PI) / 3 - atan2(dv, du)

let ghCalls = 0
const gh = (x: number, z: number) => {
  ghCalls++
  return groundHeight(x, z)
}
const ghUV = (u: number, v: number) => {
  const [x, z] = XZ(u, v)
  return gh(x, z)
}

// The rendered ground is a 4 m grid (Ground.tsx: vertices on multiples of 4, cells split along x + z = 1), so
// decals can sit exactly on the surface the player sees and walks on.
const VH = new Map<number, number>()
function vh(i: number, j: number) {
  const k = (i + 512) * 2048 + (j + 512)
  let h = VH.get(k)
  if (h === undefined) VH.set(k, (h = gh(i * 4, j * 4)))
  return h
}
/** Height of the rendered ground mesh at (x, z). */
export function meshH(x: number, z: number) {
  const fx = x / 4, fz = z / 4
  const i = floor(fx), j = floor(fz)
  const a = fx - i, b = fz - j
  if (a + b <= 1) return vh(i, j) + (vh(i + 1, j) - vh(i, j)) * a + (vh(i, j + 1) - vh(i, j)) * b
  return vh(i + 1, j + 1) + (vh(i, j + 1) - vh(i + 1, j + 1)) * (1 - a) + (vh(i + 1, j) - vh(i + 1, j + 1)) * (1 - b)
}

// ---------------------------------------------------------------------------------------------------------
// Output

export type Place = { x: number; y: number; z: number; yaw: number }
export type CShape =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number; rx?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
  | { kind: 'ball'; x: number; y: number; z: number; r: number }

export const FAMILIES = [
  'hedge', 'hedgeFar', 'wall', 'fence', 'gate', 'stile', 'hurdle', 'oakA', 'oakB', 'oakC', 'appleA', 'appleB', 'appleC', 'willowA', 'willowB',
  'birchA', 'birchB', 'holly', 'hazel', 'bale', 'haystack', 'feeder', 'cart', 'cartBroken', 'reedsA', 'reedsB', 'tuft', 'stones', 'stepStone',
  'trough', 'churns', 'barrow', 'plough', 'signpost', 'beehive', 'pumpkins', 'woodpile', 'log', 'lamp', 'sacks', 'drift', 'furrow',
  'crowPerched', 'crowPerchedAir', 'horse', 'baleStack', 'baleDouble',
] as const
export type Family = (typeof FAMILIES)[number]

export type Critters = {
  sheep: { x: number; y: number; z: number; yaw: number; ph: number }[]
  crowsCircle: { cx: number; cy: number; cz: number; r: number; w: number; ph: number }[]
  ducks: { cx: number; cy: number; cz: number; r: number; w: number; ph: number }[]
  chickens: { x: number; y: number; z: number; yaw: number; ph: number; russet: boolean }[]
  horseHeads: { x: number; y: number; z: number; yaw: number; ph: number }[]
}

export type Layout = {
  items: Record<Family, Item[]>
  shapes: CShape[]
  marks: Record<string, Place>
  cottages: (Place & { v: number })[]
  benches: Place[]
  crit: Critters
  ice: THREE.BufferGeometry
  ruts: THREE.BufferGeometry
  stoneBridge: { len: number; rise: number; span: number; archH: number; spring: number }
  coveredBridge: { len: number; drop: number }
  plankBridge: { len: number; drop: number }
  stats: { groundCalls: number; items: number }
}

// ---------------------------------------------------------------------------------------------------------
// Occupancy: circles in a hash grid, so things don't land on each other

const OC = 6
const OCC = new Map<number, number[]>()
const okey = (i: number, j: number) => (i + 400) * 1000 + (j + 400)
function occupy(x: number, z: number, r: number) {
  for (let i = floor((x - r) / OC); i <= floor((x + r) / OC); i++)
    for (let j = floor((z - r) / OC); j <= floor((z + r) / OC); j++) {
      const k = okey(i, j)
      let l = OCC.get(k)
      if (!l) OCC.set(k, (l = []))
      l.push(x, z, r)
    }
}
function isFree(x: number, z: number, r: number) {
  for (let i = floor((x - r) / OC); i <= floor((x + r) / OC); i++)
    for (let j = floor((z - r) / OC); j <= floor((z + r) / OC); j++) {
      const l = OCC.get(okey(i, j))
      if (!l) continue
      for (let n = 0; n < l.length; n += 3) {
        const dx = l[n] - x, dz = l[n + 1] - z, rr = l[n + 2] + r
        if (dx * dx + dz * dz < rr * rr) return false
      }
    }
  return true
}

// ---------------------------------------------------------------------------------------------------------
// The sled run (sled.md §4.5). Everything here is laid out first and kept off the run afterwards, after every random
// draw and with its occupancy still taken, so nothing else in the sector moves.

/** How far (m) past the run's edge each family stays: field boundaries stop 2 m past the crash line, where the
 *  course's own hedge spurs meet them; low ground clutter 1.5 m past it; the lane's lamp and signpost 1 m past it;
 *  everything else RUN_SCATTER (the treeline's depth). */
const RUN_KEEP: Partial<Record<string, number>> = {
  hedge: SHOULDER + 2, hedgeFar: SHOULDER + 2, wall: SHOULDER + 2, fence: SHOULDER + 2, gate: SHOULDER + 2, stile: SHOULDER + 2, hurdle: SHOULDER + 2,
  furrow: SHOULDER + 1.5, drift: SHOULDER + 1.5, tuft: SHOULDER + 1.5, stones: SHOULDER + 1.5, reedsA: SHOULDER + 1.5, reedsB: SHOULDER + 1.5,
  stepStone: SHOULDER + 1.5, lamp: SHOULDER + 1, signpost: SHOULDER + 1,
}
const RUN_SCATTER = 8
const RUN_UV = { s: 0, d: 0 }
/** How far (m) world (x, z) stands past the sled run's edge (negative: on the run); Infinity away from it. */
export function pastRun(x: number, z: number): number {
  if (!courseUV(x, z, RUN_UV) || RUN_UV.s < -20 || RUN_UV.s > RUN_LEN + 2) return Infinity
  return abs(RUN_UV.d) - halfWidth(RUN_UV.s)
}

/** A drawn boundary segment under a run box: its ends on the ground plan (x0, z0, x1, z1) and how far its mesh may run
 *  on past them (RUN_COL's overhang). */
type DrawnSeg = readonly [number, number, number, number, number]

/**
 * The colliders left near the run once its props are gone: a box runBoxes laid (`runs`, even one segment long) keeps
 * only its pieces along its own segments that are drawn (`runs` maps each run box to them: their ends on the ground plan
 * and the mesh's overhang past them), in the run's boundary margin or out of it, since the run took segments out of
 * its stretch; any other long box (over 2.5 m) is cut where it comes within RUN_KEEP's boundary margin, keeping the
 * pieces either side. The pieces' ends are found to 8 mm. Anything smaller goes if it stands within RUN_SCATTER (its
 * prop went with the same rule) or reaches the shoulder, unless a kept prop put it there.
 */
function clearRunShapes(shapes: CShape[], keep: Set<CShape>, runs: ReadonlyMap<CShape, readonly DrawnSeg[]>): CShape[] {
  const out: CShape[] = []
  const edge = SHOULDER + 0.5, bound = SHOULDER + 2
  // is world (x, z) on one of these drawn segments' lines, within its ends and the overhang past them?
  const onDrawn = (drawn: readonly DrawnSeg[], x: number, z: number) =>
    drawn.some(([x0, z0, x1, z1, over]) => {
      const dx = x1 - x0, dz = z1 - z0, l = hypot(dx, dz), t = ((x - x0) * dx + (z - z0) * dz) / l
      return t >= -over - 0.01 && t <= l + over + 0.01 && abs((x - x0) * dz - (z - z0) * dx) / l <= 0.6
    })
  for (const sh of shapes) {
    const ext = sh.kind === 'box' ? hypot(sh.hx, sh.hz) : sh.r
    const p = pastRun(sh.x, sh.z)
    if (p - ext - 1 > RUN_SCATTER) {
      out.push(sh)
      continue
    }
    if (sh.kind === 'box' && (max(sh.hx, sh.hz) > 2.5 || runs.has(sh))) {
      // along the long axis (local z, tilted by rx, or local x): a run box keeps the stretches on its own drawn segments,
      // past the margin too (the wall's at (453.5, -283.7) ran on 0.44 m past its drawn end there), another box the
      // stretches clear of the margin
      const alongZ = sh.hz >= sh.hx, h = alongZ ? sh.hz : sh.hx, half = alongZ ? sh.hx : sh.hz
      const rx = sh.rx ?? 0, ry = sh.ry ?? 0, own = runs.get(sh)
      const ax = alongZ ? sin(ry) * cos(rx) : cos(ry), ay = alongZ ? -sin(rx) : 0, az = alongZ ? cos(ry) * cos(rx) : -sin(ry)
      const okAt = (t: number) => {
        const x = sh.x + ax * t, z = sh.z + az * t
        return own !== undefined ? onDrawn(own, x, z) : pastRun(x, z) - half >= bound
      }
      // where okAt changes between a and b (okAt(a) !== okAt(b)): the last t on the kept side, to 8 mm
      const cut = (a: number, b: number) => {
        const okA = okAt(a)
        for (let k = 0; k < 6; k++) {
          const m = (a + b) / 2
          if (okAt(m) === okA) a = m
          else b = m
        }
        return okA ? a : b
      }
      const keepPiece = (t0: number, t1: number) => {
        if (t1 - t0 < 0.6) return
        const tm = (t0 + t1) / 2
        out.push(alongZ ? { ...sh, x: sh.x + ax * tm, y: sh.y + ay * tm, z: sh.z + az * tm, hz: (t1 - t0) / 2 } : { ...sh, x: sh.x + ax * tm, z: sh.z + az * tm, hx: (t1 - t0) / 2 })
      }
      const n = Math.ceil((2 * h) / 0.5), step = (2 * h) / n
      let t0: number | null = null
      for (let i = 0; i <= n; i++) {
        const t = -h + step * i, ok = okAt(t)
        if (ok && t0 === null) t0 = i === 0 ? -h : cut(t - step, t)
        if (!ok && t0 !== null) {
          keepPiece(t0, cut(t - step, t))
          t0 = null
        }
      }
      if (t0 !== null) keepPiece(t0, h)
      continue
    }
    if (keep.has(sh) ? p - ext >= edge : p >= RUN_SCATTER && p - ext >= edge) out.push(sh)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------
// Zones

type ZoneOpts = { wet?: boolean; water?: number; lane?: number; path?: number; pad?: number; backdrop?: boolean; farm?: boolean; orchard?: boolean; slope?: number }

/** Clearance (m) from the nearest water's edge: river/brook bed edge, pond edge, pool edge (negative = on ice). */
function wetClear(u: number, v: number) {
  const w = water(u, v)
  let c = w.kind ? w.d - w.hw : 99
  c = min(c, pondDist(u, v))
  c = min(c, hypot(u - POOL.u, v - POOL.v) - POOL.r)
  return c
}
const laneDist = (u: number, v: number) => water(u, v).lane
const farmDist = (u: number, v: number) => hypot(u - FARM.u, v - FARM.v)
const inOrchard = (u: number, v: number, m: number) => u > ORCHARD.u0 - 2 - m && u < ORCHARD.u1 + 2 + m && v > ORCHARD.v0 - 2 - m && v < ORCHARD.v1 + 2 + m
const padDist = (u: number, v: number) => hypot(u - POI.u, v - POI.v)

/** Is a circle of radius r at (u, v) on ground that this kind of thing may use? */
function zoneOK(u: number, v: number, r: number, o: ZoneOpts = {}) {
  if (u < 106 + r) return false
  if (abs(v) > u * TAN_EDGE - r - 0.5) return false
  const R = hypot(u, v)
  if (!o.backdrop && R > 549 - r) return false
  if (o.backdrop && R > 850) return false
  if (u < 318 && abs(v) < 2.6 + (o.path ?? 1.2) + r) return false
  if (padDist(u, v) < 45 + (o.pad ?? 1) + r) return false
  if (!o.wet && wetClear(u, v) < (o.water ?? 2.5) + r) return false
  if (laneDist(u, v) < (o.lane ?? 2.2) + r) return false
  if (!o.farm && farmDist(u, v) < FARM.flat + 2 + r) return false
  if (!o.orchard && inOrchard(u, v, r)) return false
  return true
}

/** Slope (degrees) at a world point. */
function slopeXZ(x: number, z: number) {
  const gx = (gh(x + 1, z) - gh(x - 1, z)) / 2
  const gz = (gh(x, z + 1) - gh(x, z - 1)) / 2
  return (atan2(hypot(gx, gz), 1) * 180) / PI
}

/** The field at a point: row, column, crop type (−1 = the path strip), furrow direction. */
function fieldAt(u: number, v: number) {
  const i = fieldRow(u, v)
  if (i < 0) return null
  const c = fieldCol(i, u, v)
  return { i, c, t: i < 4 && abs(v) < 4.6 ? -1 : fieldType(i, c), d: fieldDir(i, c) }
}

// ---------------------------------------------------------------------------------------------------------
// Instance helpers

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _n = new THREE.Vector3()
const _mx = new THREE.Matrix4()
const _bx = new THREE.Vector3()
const _by = new THREE.Vector3()
const _bz = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** Item at world (x, z) on the ground (sunk `sink` m), yawed, optionally tilted toward the ground's normal by `tilt` (0..1). */
function item(x: number, z: number, yaw: number, o: { s?: number; sx?: number; sy?: number; sz?: number; sink?: number; tilt?: number; y?: number; color?: string } = {}): Item {
  const y = o.y ?? gh(x, z) - (o.sink ?? 0.1)
  const it: Item = { x, y, z, ry: yaw }
  if (o.s !== undefined) it.s = o.s
  if (o.sx !== undefined) it.sx = o.sx
  if (o.sy !== undefined) it.sy = o.sy
  if (o.sz !== undefined) it.sz = o.sz
  if (o.color) it.color = o.color
  if (o.tilt) {
    const e = 1.2
    _n.set(gh(x - e, z) - gh(x + e, z), 2 * e, gh(x, z - e) - gh(x, z + e)).normalize()
    _v.copy(UP).lerp(_n, o.tilt).normalize()
    _q.setFromUnitVectors(UP, _v)
    _q2.setFromAxisAngle(UP, yaw)
    _q.multiply(_q2)
    _e.setFromQuaternion(_q, 'XYZ')
    it.rx = _e.x
    it.ry = _e.y
    it.rz = _e.z
  }
  return it
}

/** Item whose local X runs from world A to world B and whose local Z spans across (C → D), all on given heights. */
function basisItem(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, sx: number, sz: number, lift: number, color?: string): Item {
  _bx.set(bx - ax, by - ay, bz - az).normalize()
  _bz.set(dx - cx, dy - cy, dz - cz)
  _by.crossVectors(_bz, _bx).normalize()
  _bz.crossVectors(_bx, _by).normalize()
  _mx.makeBasis(_bx, _by, _bz)
  _q.setFromRotationMatrix(_mx)
  _e.setFromQuaternion(_q, 'XYZ')
  const it: Item = { x: (ax + bx) / 2, y: (ay + by + cy + dy) / 4 + lift, z: (az + bz) / 2, rx: _e.x, ry: _e.y, rz: _e.z, sx, sy: 1, sz }
  if (color) it.color = color
  return it
}

// ---------------------------------------------------------------------------------------------------------
// The generator

/**
 * The whole sector's layout. `boxes` (each family's geometry box at scale 1, from the sector's props) turns on the
 * railway corridor's pass (section 13); a Node check of the layout alone can leave it out.
 */
export function buildLayout(boxes?: Partial<Record<Family, THREE.Box3 | null>>): Layout {
  ghCalls = 0
  OCC.clear()
  VH.clear()
  const items = Object.fromEntries(FAMILIES.map((f) => [f, [] as Item[]])) as Record<Family, Item[]>
  let shapes: CShape[] = []
  /** colliders of props the sled run's margins kept, though they stand closer to it than RUN_SCATTER */
  const runKept = new Set<CShape>()
  /** the boxes runBoxes laid along kept boundary segments, each with those of its segments that are drawn: cut at the
   *  run's margin like any long box, whatever their length (a box of one segment, where a stretch on the carved ground
   *  breaks into single segments, isn't dropped as small), but kept along their own drawn segments (clearRunShapes) */
  const runCol = new Map<CShape, DrawnSeg[]>()
  /** the boundary segments placeSeg drew (those whose middles stand off the run's margin) */
  const drawnSegs = new Set<Item>()
  const marks: Record<string, Place> = {}
  const crit: Critters = { sheep: [], crowsCircle: [], ducks: [], chickens: [], horseHeads: [] }
  const benches: Place[] = []
  const cottages: (Place & { v: number })[] = []

  const at = (u: number, v: number) => XZ(u, v)
  /** Put one instance of a family at sector point (u, v). */
  /** Colliders `put` adds for the props taller than ~0.6 m, in the prop's frame: a box [hx, hz, top, then optionally its
   *  centre's x and z, its base and a yaw of its own] or a cylinder [r, height, then optionally its centre's x and z];
   *  a family may list several. */
  type PutCol = readonly ['box', number, number, number, number?, number?, number?, number?] | readonly ['cyl', number, number, number?, number?]
  const PUT_COL: Partial<Record<Family, PutCol | readonly PutCol[]>> = {
    bale: ['cyl', 0.8, 1.5], baleDouble: ['cyl', 0.85, 2.6], trough: ['box', 1.1, 0.4, 0.7], feeder: ['box', 1.15, 0.55, 1.5],
    woodpile: ['box', 0.62, 1.3, 1.3], lamp: ['cyl', 0.14, 3], signpost: ['cyl', 0.12, 2.6], churns: ['box', 1.0, 0.5, 1.0], beehive: ['cyl', 0.45, 1.1],
    // T Mill 3 and 6-8: the cart's sides (open underneath, like the drawn cart) and two tiers inside its load of hay; a
    // hurdle's panel; the gate's leaf (drawn ajar 0.32 rad on its hinge, so the latch gap stays open); the plough's beam
    // and its handles; the log (a step); the pumpkin on top of the pile; the barrow's tray; the bottom sacks and the one
    // on top
    cart: [['box', 0.95, 1.62, 1.35, 0, 0, 0.75], ['box', 0.85, 1.3, 2.0, 0, 0.1, 1.3], ['box', 0.6, 0.95, 2.2, 0, 0.1, 1.95]],
    hurdle: ['box', 0.95, 0.05, 0.92],
    gate: ['box', 1.58, 0.06, 1.2, -0.153, 0.519, 0, -0.32],
    plough: [['box', 1.38, 0.1, 0.48, -0.24, 0], ['box', 0.24, 0.27, 0.95, 1.38, 0, 0.55]],
    log: ['box', 1.95, 0.3, 0.6],
    pumpkins: ['cyl', 0.34, 0.95, 0.15, 0.1],
    barrow: ['box', 0.45, 0.32, 0.88],
    sacks: [['box', 0.75, 0.48, 0.55, 0, 0.32], ['box', 0.25, 0.35, 1.2, 0.05, 0.2]],
  }
  /** The colliders PUT_COL gives an item of `fam` standing at (x, g, z), yawed and scaled by k. */
  const colsFor = (fam: Family, x: number, g: number, z: number, yaw: number, k: number): CShape[] => {
    const pc = PUT_COL[fam]
    if (!pc) return []
    const out: CShape[] = []
    const c = cos(yaw), s = sin(yaw)
    for (const p of (typeof pc[0] === 'string' ? [pc] : pc) as readonly PutCol[]) {
      if (p[0] === 'cyl') {
        const [, r, h, ox = 0, oz = 0] = p
        out.push({ kind: 'cyl', x: x + (ox * c + oz * s) * k, y: g + (h * k) / 2, z: z + (oz * c - ox * s) * k, r: r * k, hh: (h * k) / 2 })
      } else {
        const [, hx, hz, top, ox = 0, oz = 0, base = 0, dy = 0] = p
        out.push({ kind: 'box', x: x + (ox * c + oz * s) * k, y: g + ((top + base) / 2) * k, z: z + (oz * c - ox * s) * k, hx: hx * k, hy: ((top - base) / 2) * k, hz: hz * k, ry: yaw + dy })
      }
    }
    return out
  }
  const put = (fam: Family, u: number, v: number, yaw: number, o: Parameters<typeof item>[3] & { occ?: number } = {}) => {
    const [x, z] = at(u, v)
    // off the sled run (its occupancy still taken, so nothing placed later moves)
    const past = pastRun(x, z)
    if (past < (RUN_KEEP[fam] ?? RUN_SCATTER)) {
      if (o.occ) occupy(x, z, o.occ)
      return
    }
    const it = item(x, z, yaw, o)
    items[fam].push(it)
    if (o.occ) occupy(x, z, o.occ)
    const first = shapes.length
    shapes.push(...colsFor(fam, x, it.y ?? gh(x, z), z, yaw, o.s ?? 1))
    if (past < RUN_SCATTER) for (let i = first; i < shapes.length; i++) runKept.add(shapes[i])
  }
  const free = (u: number, v: number, r: number) => {
    const [x, z] = at(u, v)
    return isFree(x, z, r)
  }
  const block = (u: number, v: number, r: number) => {
    const [x, z] = at(u, v)
    occupy(x, z, r)
  }
  // the eye-level review spots (left, right, poi, outer) keep a few metres clear, so nothing blocks the lens
  const CAMS = [[185, -12], [185, 12], [262, 3], [500, 4]].map(([r, off]) => [r * cos((off * PI) / 180), r * sin((off * PI) / 180)])
  const nearCam = (u: number, v: number, r: number) => CAMS.some(([cu, cv]) => hypot(u - cu, v - cv) < r)
  for (const [cu, cv] of CAMS) block(cu, cv, 3)
  const mark = (key: string, u: number, v: number, yaw: number, y?: number) => {
    const [x, z] = at(u, v)
    marks[key] = { x, y: y ?? gh(x, z), z, yaw }
    return marks[key]
  }
  const cyl = (u: number, v: number, r: number, h: number, y0?: number) => {
    const [x, z] = at(u, v)
    const g = y0 ?? gh(x, z)
    shapes.push({ kind: 'cyl', x, y: g + h / 2, z, r, hh: h / 2 })
  }
  /** A box collider along sector direction (du, dv): length L, thickness T, height H, standing on the ground. */
  const boxAlong = (u: number, v: number, du: number, dv: number, L: number, T: number, H: number, y0?: number) => {
    const [x, z] = at(u, v)
    const g = y0 ?? gh(x, z)
    shapes.push({ kind: 'box', x, y: g + H / 2 - 0.2, z, hx: L / 2, hy: H / 2 + 0.2, hz: T / 2, ry: yawX(du, dv) })
  }
  /** T Mill 1-2: per family, a run box's thickness and the band its top keeps over the drawn base (highest and lowest:
   *  under the drawn top, and 0.8 m or more over the ground beside it, which leaves walls and fences barely 0.1 m), how
   *  far the run may stray sideways from the box before the box splits, how far the mesh runs on past a stretch's last
   *  segments (hedges' bushes overhang their ends), and the drawn top's highest over the base (a hedge's tallest bush). */
  const RUN_COL: Partial<Record<Family, readonly [number, number, number, number, number, number]>> = {
    hedge: [1.5, 1.55, 0.95, 0.3, 0.28, 1.95], hedgeFar: [1.25, 1.6, 1.1, 0.3, 0.15, 1.95], wall: [0.64, 1.04, 0.92, 0.12, 0, 1.05], fence: [0.24, 1.04, 0.92, 0.12, 0, 1.04],
  }
  /** Box colliders along one stretch of segments laid by placeSeg (each with its half-length along the run): one box per
   *  piece of up to 30 m, the piece ending where the ground or the run bends out of the box's band, or where its top
   *  would stand under 0.8 m over the drawn ground beside it (or under the band's top, if that is lower) by a prop that
   *  may be drawn 1 m or more over that ground (on a cross-slope a player would step onto the box from the high side,
   *  and over a prop drawn too tall to step over), each box tilted along the slope as the segments are. A stretch's
   *  ends carry on as far as the mesh does, except within 4 m of `gate` (world x, z), which keeps the gate's latch gap
   *  open. */
  const runBoxes = (fam: Family, segs: readonly (readonly [Item, number])[], gate?: readonly [number, number]) => {
    const rc = RUN_COL[fam]
    if (!rc) return
    const [T, H, lo, side, ext, drawn] = rc
    // each segment's ends on the ground plan and its drawn base there: placeSeg tilts it by rz about its middle
    const ends = segs.map(([it, hs]) => {
      const c = cos(it.ry ?? 0) * hs, s = sin(it.ry ?? 0) * hs, dh = Math.tan(it.rz ?? 0) * hs
      return [it.x - c, it.z + s, it.y - dh, it.x + c, it.z - s, it.y + dh] as const
    })
    // the base line for segments k0..k1, as [start, end] heights, or null if the drawn bases don't fit its band
    const line = (k0: number, k1: number) => {
      const [xa, za] = ends[k0], dx = ends[k1][3] - xa, dz = ends[k1][4] - za, len = hypot(dx, dz)
      if (len > 30) return null
      // the drawn base at every joint (both sides), over distance t along the chord
      const ts: number[] = [], bs: number[] = []
      for (let k = k0; k <= k1; k++)
        for (const [x, z, b] of [[ends[k][0], ends[k][1], ends[k][2]], [ends[k][3], ends[k][4], ends[k][5]]]) {
          const t = ((x - xa) * dx + (z - za) * dz) / len
          if (abs((z - za) * dx - (x - xa) * dz) / len > side) return null
          ts.push(t)
          bs.push(b)
        }
      // least squares, then as high as the band lets the box's top stand
      const n = ts.length, mt = ts.reduce((p, t) => p + t, 0) / n, mb = bs.reduce((p, b) => p + b, 0) / n
      let stt = 0, stb = 0
      for (let i = 0; i < n; i++) {
        stt += (ts[i] - mt) ** 2
        stb += (ts[i] - mt) * (bs[i] - mb)
      }
      const slope = stt > 1e-9 ? stb / stt : 0
      let rlo = Infinity, rhi = -Infinity
      for (let i = 0; i < n; i++) {
        const r = bs[i] - mb - slope * (ts[i] - mt)
        rlo = min(rlo, r)
        rhi = max(rhi, r)
      }
      if (rhi - rlo > H - lo) return null
      const b0 = mb - slope * mt + rlo
      // the top over the highest drawn ground beside each face (a player's reach off it), at the joints and between
      const px = (-dz / len) * (T / 2 + 0.4), pz = (dx / len) * (T / 2 + 0.4)
      for (let k = k0; k <= k1; k++)
        for (const f of [0, 0.25, 0.5, 0.75, 1]) {
          const [x0, z0, y0, x1, z1, y1] = ends[k], x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, b = y0 + (y1 - y0) * f
          const g = max(meshH(x + px, z + pz), meshH(x - px, z - pz)), top = b0 + (slope * ((x - xa) * dx + (z - za) * dz)) / len + H
          if (b + drawn >= g + 1 && top < min(g + 0.8, b + H) - 0.01) return null
        }
      return [b0, b0 + slope * len] as const
    }
    for (let k0 = 0; k0 < ends.length; ) {
      let k1 = k0
      while (k1 + 1 < ends.length && line(k0, k1 + 1)) k1++
      let [ba, bb] = line(k0, k1) ?? [ends[k0][2], ends[k1][5]]
      let [xa, za] = ends[k0], xb = ends[k1][3], zb = ends[k1][4]
      const l0 = hypot(xb - xa, zb - za), ux = (xb - xa) / l0, uz = (zb - za) / l0, gr = (bb - ba) / l0
      const open = (x: number, z: number) => !gate || hypot(x - gate[0], z - gate[1]) > 4
      if (k0 === 0 && ext && open(xa, za)) [xa, za, ba] = [xa - ux * ext, za - uz * ext, ba - gr * ext]
      if (k1 === ends.length - 1 && ext && open(xb, zb)) [xb, zb, bb] = [xb + ux * ext, zb + uz * ext, bb + gr * ext]
      const dx = xb - xa, dz = zb - za, len = hypot(dx, dz)
      // (a piece reaching past the edge wall keeps its box if it starts inside it)
      if (len > 1 && min(hypot(xa, za), hypot(xb, zb)) < 594) {
        // local z runs up the slope; the centre sits (H − 0.2) / 2 up the box's own tilted y from its base line
        const th = atan2(bb - ba, len), mid = (H - 0.2) / 2
        const box: CShape = {
          kind: 'box', x: (xa + xb) / 2 - (dx / len) * sin(th) * mid, y: (ba + bb) / 2 + cos(th) * mid, z: (za + zb) / 2 - (dz / len) * sin(th) * mid,
          hx: T / 2, hy: (H + 0.2) / 2, hz: hypot(len, bb - ba) / 2, ry: atan2(dx, dz), rx: -th,
        }
        // the box's drawn segments, with the mesh's overhang past their ends (where the next segment isn't drawn)
        const own: DrawnSeg[] = []
        for (let k = k0; k <= k1; k++) if (drawnSegs.has(segs[k][0])) own.push([ends[k][0], ends[k][1], ends[k][3], ends[k][4], ext])
        shapes.push(box)
        runCol.set(box, own)
      }
      k0 = k1 + 1
    }
  }

  // Keep-outs for the big things placed below, so boundaries and scatter leave room for them
  block(STONE_BRIDGE.u, 0, 12)
  block(COVERED_BRIDGE.u, COVERED_BRIDGE.v, COVERED_BRIDGE.len / 2 + 2.5)
  block(PLANK_BRIDGE.u, PLANK_BRIDGE.v, PLANK_BRIDGE.len / 2 + 2)
  block(WINDMILL.u, WINDMILL.v, 9)
  block(112, 0, 6) // the entrance arch

  // =========================================================================================================
  // 1. Landmarks

  // -- the entrance arch over the spoke path
  mark('arch', 112, 0, yawZ(-1, 0))
  for (const s of [-1, 1]) {
    cyl(112, s * 3.75, 0.35, 5.6)
    // bales and pumpkins at its feet
    put('bale', 113.5, s * 6.2, yawX(1, 0.3 * s), { occ: 1.2, sink: 0.12, tilt: 0.6 })
    put('bale', 110.6, s * 6.8, yawX(0.4, 1), { occ: 1.2, sink: 0.12, tilt: 0.6 })
  }
  put('pumpkins', 114.5, -4.6, 0.7, { occ: 1.2, sink: 0.08 })
  put('signpost', 117, 4.3, yawX(1, 0) + 0.3, { sink: 0.15 })

  // -- the stone bridge where the spoke path crosses the brook
  {
    const len = STONE_BRIDGE.half * 2
    const [ax, az] = at(STONE_BRIDGE.u - len / 2, 0), [bx, bz] = at(STONE_BRIDGE.u + len / 2, 0)
    const y0 = (gh(ax, az) + gh(bx, bz)) / 2 - 0.05
    const iceY = BROOK_ICE(STONE_BRIDGE.u, 0)
    mark('stoneBridge', STONE_BRIDGE.u, 0, yawZ(1, 0), y0)
    marks.stoneBridgeInfo = { x: iceY, y: y0, z: 0, yaw: 0 }
  }

  // -- the farmstead
  mark('barn', 238, -34, yawZ(-1, 0), FARM.level - 0.05)
  block(238, -34, 11)
  block(232, -34, 7)
  mark('silo', 243, -43.6, 0.4, FARM.level - 0.05)
  block(243, -43.6, 3.4)
  mark('farmhouse', 213, -42, yawZ(0, 1), FARM.level - 0.05)
  block(213, -42, 7)
  block(213, -36, 3)
  mark('coop', 204.5, -28, yawZ(1, -0.15), FARM.level - 0.05)
  block(204.5, -27, 4.2)
  mark('well', 223, -23.5, 0.5, FARM.level - 0.05)
  block(223, -23.5, 1.8)
  mark('tractor', 222.5, -44, yawZ(0.2, 1) + PI / 2, FARM.level - 0.05)
  block(222.5, -44, 2.2)
  // the yard: a loaded cart before the barn doors, a bale stack, woodpile, barrow, churns at the lane mouth
  put('cart', 224.8, -31.5, yawZ(-1, 0.2), { occ: 2.2, sink: 0.05, y: FARM.level - 0.05 })
  put('baleStack', 235.6, -23.4, yawX(0, 1), { y: FARM.level - 0.1 })
  block(235.6, -23.4, 3)
  // T Mill 4: the stack's three tiers of bales (3, 2, 1), along the stack, as steps to jump up
  boxAlong(235.6, -23.4, 0, 1, 4.3, 1.12, 1.3, FARM.level)
  boxAlong(235.6, -23.4, 0, 1, 2.8, 1.12, 2.6, FARM.level)
  boxAlong(235.6, -23.4, 0, 1, 1.36, 1.12, 3.9, FARM.level)
  put('woodpile', 206.2, -42.6, yawZ(1, 0) + PI / 2, { occ: 1.4, y: FARM.level - 0.05 })
  put('barrow', 209.5, -36.2, 2.2, { occ: 1, y: FARM.level - 0.05 })
  put('pumpkins', 219.6, -37.2, 1.3, { occ: 1.2, y: FARM.level - 0.05 })
  put('churns', 199.2, -6.2, yawX(1, 0), { occ: 1.3, sink: 0.08 })
  put('signpost', 198.4, -4.0, yawX(1, 0) - 0.5, { sink: 0.15 })
  put('lamp', 216.4, -26.6, yawX(0, -1), { sink: 0.1 })
  put('lamp', 228.6, -27.5, yawX(-1, 0), { sink: 0.1, y: FARM.level - 0.1 })
  put('trough', 228.5, -42.2, yawX(1, 0), { occ: 1.2, y: FARM.level - 0.05 })
  for (const [u, v] of [[215, -51.5], [223.5, -52.5], [232, -52]]) {
    put('haystack', u, v, hash01(u, v) * 6, { s: 0.95 + hash01(v, u) * 0.15, sink: 0.25, occ: 2.6 })
    cyl(u, v, 2.3, 4.2)
  }
  // chickens around the coop
  for (let i = 0; i < 9; i++) {
    const inRun = i < 4
    const u = inRun ? 206.2 + (i % 2) * 1.5 : 210 + (i % 3) * 1.6 + (i > 6 ? 0.8 : 0)
    const v = inRun ? -29.6 + floor(i / 2) * 2.4 : -25 - (i - 4) * 1.5
    const [x, z] = at(u, v)
    crit.chickens.push({ x, y: FARM.level - 0.02, z, yaw: i * 2.3, ph: i * 1.3, russet: i % 3 === 0 })
  }
  // the horse paddock behind the barn (its far side at u 273.5, 6 m and more from the railway it runs along: train.md
  // §4.8 asks for a gap in it, which would open the horses' paddock onto the track)
  {
    const u0 = 254, u1 = 273.5, v0 = -50, v1 = -29.5
    const edge: [number, number, number, number, boolean][] = [
      [u0, v0, u0, v1, true], [u0, v1, u1, v1, false], [u1, v1, u1, v0, false], [u1, v0, u0, v0, false],
    ]
    for (const [ua, va, ub, vb, gate] of edge) {
      const L = hypot(ub - ua, vb - va), n = Math.round(L / 2.5)
      const du = (ub - ua) / L, dv = (vb - va) / L
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * (L / n)
        if (gate && abs(t - L / 2) < 2.2) continue
        const u = ua + du * t, v = va + dv * t
        const [x0, z0] = at(u - du * 1.25, v - dv * 1.25), [x1, z1] = at(u + du * 1.25, v + dv * 1.25)
        const h0 = gh(x0, z0), h1 = gh(x1, z1)
        const it = item((x0 + x1) / 2, (z0 + z1) / 2, yawX(du, dv), { y: (h0 + h1) / 2 - 0.08 })
        it.rz = atan2(h1 - h0, 2.5)
        it.sx = L / n / 2.5
        items.fence.push(it)
      }
      if (gate) put('gate', ua + du * (L / 2), va + dv * (L / 2), yawX(du, dv), { sink: 0.08 })
      // two colliders per side (gate side split around the opening)
      if (gate) {
        boxAlong(ua + du * (L / 4 - 1.1), va + dv * (L / 4 - 1.1), du, dv, L / 2 - 2.2, 0.3, 1.3)
        boxAlong(ua + du * (3 * L / 4 + 1.1), va + dv * (3 * L / 4 + 1.1), du, dv, L / 2 - 2.2, 0.3, 1.3)
      } else boxAlong((ua + ub) / 2, (va + vb) / 2, du, dv, L, 0.3, 1.3)
    }
    // the occupancy is the paddock's as it stood (its far side at u 277, segmented as it was, the feeder's at u 272),
    // so every random draw after this one reads as before: moving the fence in shifts no clutter elsewhere
    for (const [ua, va, ub, vb, gate] of [[u0, v0, u0, v1, true], [u0, v1, 277, v1, false], [277, v1, 277, v0, false], [277, v0, u0, v0, false]] as const) {
      const L = hypot(ub - ua, vb - va), n = Math.round(L / 2.5)
      const du = (ub - ua) / L, dv = (vb - va) / L
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * (L / n)
        if (gate && abs(t - L / 2) < 2.2) continue
        block(ua + du * t, va + dv * t, 1.3)
      }
    }
    put('trough', 258, -46.5, yawX(0, 1), { occ: 1.2, tilt: 0.7 })
    put('feeder', 270.4, -34, yawX(1, 0.2), { tilt: 0.7 })
    block(272, -34, 1.6)
    for (const [u, v, yaw, ph] of [[262.5, -38.5, yawX(1, -0.4), 0], [269.5, -44, yawX(-0.6, 1), 2.1]]) {
      put('horse', u, v, yaw, { sink: 0.05 })
      const [x, z] = at(u, v)
      const g = gh(x, z) - 0.05
      // the head pivots at the poll: local (1.15, 2.25, 0) on the body
      crit.horseHeads.push({ x: x + 1.15 * cos(yaw), y: g + 2.25, z: z - 1.15 * sin(yaw), yaw, ph })
      cyl(u, v, 1.0, 2.0)
      block(u, v, 2)
    }
  }

  // -- the windmill on its knoll, its sails facing the tree
  {
    const yaw = yawZ(-WINDMILL.u, -WINDMILL.v)
    const [x, z] = at(WINDMILL.u, WINDMILL.v)
    marks.windmill = { x, y: gh(x, z) - 0.15, z, yaw }
    cyl(WINDMILL.u, WINDMILL.v, 4.4, 15)
    // dressing on the knoll top: sacks by the door, a cart, a bench looking down the valley
    const fu = -cos(atan2(WINDMILL.v, WINDMILL.u)), fv = -sin(atan2(WINDMILL.v, WINDMILL.u)) // toward the tree
    put('sacks', WINDMILL.u + fu * 5.4 + fv * 2.2, WINDMILL.v + fv * 5.4 - fu * 2.2, yaw, { occ: 1, sink: 0.05 })
    put('cart', WINDMILL.u + fu * 3 - fv * 7, WINDMILL.v + fv * 3 + fu * 7, yaw + 0.9, { occ: 2.2, sink: 0.05, tilt: 0.8 })
    const bu = WINDMILL.u + fu * 9 + fv * 6, bv = WINDMILL.v + fv * 9 - fu * 6
    const [bxx, bzz] = at(bu, bv)
    benches.push({ x: bxx, y: gh(bxx, bzz) - 0.05, z: bzz, yaw: yawZ(fu, fv) })
    block(bu, bv, 1.4)
  }

  // -- the bridges on the lanes: the covered bridge (farm crossing, over the brook) and the plank bridge (river
  // lane, over the river). Each deck sits level with its higher bank, with a ramp down to a lower one.
  const laneBridge = (key: string, B: { u: number; v: number; len: number }, bed: number) => {
    const lane = LANES.find((l) => l.some((p) => p[0] === B.u && p[1] === B.v))!
    const k = lane.findIndex((p) => p[0] === B.u && p[1] === B.v)
    const du0 = lane[k + 1][0] - lane[k - 1][0], dv0 = lane[k + 1][1] - lane[k - 1][1]
    const L0 = hypot(du0, dv0)
    const du = du0 / L0, dv = dv0 / L0
    const half = B.len / 2
    const hA = ghUV(B.u - du * (half - 1), B.v - dv * (half - 1))
    const hB = ghUV(B.u + du * (half - 1), B.v + dv * (half - 1))
    const deck = max(hA, hB) + 0.05
    mark(key, B.u, B.v, yawX(du, dv), deck)
    for (const [s, h] of [[-1, hA], [1, hB]] as const) {
      const dh = deck - h
      if (dh < 0.25) continue
      const rl = max(2.5, dh / 0.22)
      const cu = B.u + du * s * (half + rl / 2 - 0.6), cv = B.v + dv * s * (half + rl / 2 - 0.6)
      const [x, z] = at(cu, cv)
      shapes.push({ kind: 'box', x, y: h + dh / 2 - 0.25, z, hx: 2.4, hy: 0.25, hz: hypot(rl, dh) / 2, ry: yawX(du, dv) + PI / 2, rx: s * atan2(dh, rl) })
    }
    return deck - bed + 0.4
  }
  const cbDrop = laneBridge('coveredBridge', COVERED_BRIDGE, water(COVERED_BRIDGE.u, COVERED_BRIDGE.v).bed)
  const pbDrop = laneBridge('plankBridge', PLANK_BRIDGE, 1.25)
  // a signpost and a lamp where the farm crossing meets the spoke path, churns waiting at the bridge end
  put('signpost', 260.6, -4.4, yawX(1, 0) - 0.4, { sink: 0.15 })
  put('lamp', 254.6, -4.6, yawX(0, 1), { sink: 0.1 })

  // -- vignettes
  mark('scarecrow', SCARECROW.u, SCARECROW.v, yawZ(-1, -0.2))
  block(SCARECROW.u, SCARECROW.v, 2.4)
  cyl(SCARECROW.u, SCARECROW.v, 0.35, 2.4)
  {
    // crows: two on the scarecrow's arms, four pecking about, six wheeling over the field
    const m = marks.scarecrow
    for (const s of [-1, 1]) {
      const lx = s * 1.05
      items.crowPerchedAir.push({ x: m.x + lx * cos(m.yaw), y: m.y + 1.82, z: m.z - lx * sin(m.yaw), ry: m.yaw + (s > 0 ? 0.4 : 2.8) })
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9 + 0.3, d = 3 + i * 1.3
      put('crowPerched', SCARECROW.u + cos(a) * d, SCARECROW.v + sin(a) * d, a * 2, { sink: 0 })
    }
    const [cx, cz] = at(SCARECROW.u, SCARECROW.v)
    for (let i = 0; i < 6; i++) crit.crowsCircle.push({ cx, cz, cy: gh(cx, cz) + 9 + (i % 3) * 2.5, r: 7 + (i % 3) * 3.5, w: (0.35 + (i % 2) * 0.12) * (i % 4 === 3 ? -1 : 1), ph: i * 1.05 })
    // and rooks wheeling high over the river valley
    const [rx, rz] = at(430, -25)
    for (let i = 0; i < 8; i++) crit.crowsCircle.push({ cx: rx, cz: rz, cy: gh(rx, rz) + 26 + (i % 4) * 3, r: 26 + (i % 3) * 9, w: 0.16 + (i % 3) * 0.03, ph: i * 0.8 })
  }
  // the fishing spot out on the river ice
  {
    const u = 441, v = -53.5
    const [x, z] = at(u, v)
    marks.fishing = { x, y: riverIceAt(u, v) - 0.02, z, yaw: yawZ(1, 0.3) }
  }
  // the woodcutter's stump by the birches
  mark('woodcutter', 141, -26, 0.8)
  block(141, -26, 3)
  cyl(141, -26, 0.8, 0.8)
  // benches: by the pool, on the old oak's knoll
  for (const [u, v, fu, fv] of [[118.5, 22.5, -0.6, -1], [147, -27, 1, 0.9]]) {
    const [x, z] = at(u, v)
    benches.push({ x, y: gh(x, z) - 0.05, z, yaw: yawZ(fu, fv) })
    block(u, v, 1.4)
  }
  // the sheep fold on the far bank, at the end of the river lane
  mark('fold', 508, -104, yawZ(-1, 0.4))
  block(508, -104, 8.5)
  // the hay-bale fort
  {
    const cu = 474, cv = 92, R = 6 // at the windmill knoll's foot, out of the sled strip
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2
      const gapA = atan2(-cv, -cu) // the opening faces the tree
      let da = a - gapA
      while (da > PI) da -= 2 * PI
      while (da < -PI) da += 2 * PI
      if (abs(da) < 0.42) continue
      const u = cu + cos(a) * R, v = cv + sin(a) * R
      const [x, z] = at(u, v)
      const g = gh(x, z), dbl = i % 3 !== 0
      items[dbl ? 'baleDouble' : 'bale'].push(item(x, z, yawX(-sin(a), cos(a)), { y: g - 0.12 }))
      // T Mill 5: a box inside the bale (or the two), up to its straw
      const hh = dbl ? 1.36 : 0.71
      shapes.push({ kind: 'box', x, y: g - 0.12 + hh, z, hx: 0.68, hy: hh, hz: 0.56, ry: yawX(-sin(a), cos(a)) })
    }
    block(cu, cv, R + 1.5)
    mark('fortFlag', cu + 1.5, cv - 2, 0.3)
  }
  // a snowed-in hay cart with a broken wheel, abandoned at a field edge
  put('cartBroken', 318, -76, yawX(1, -0.3), { occ: 2.6, sink: 0.12, tilt: 0.8 })
  boxAlong(318, -76, 1, -0.3, 3.6, 2.4, 2)
  put('pumpkins', 265.5, 27.2, 2.2, { occ: 1.2, sink: 0.08 })
  put('barrow', 271, 33.6, 0.4, { occ: 1, sink: 0.08 })

  // =========================================================================================================
  // 2. The orchard: a walled grid of apple trees with hives, a ladder and baskets

  {
    let n = 0
    // five rows inside the wall (which stays inside the 14.5° edge), the ladder against the second tree of row 3
    let ladder: [number, number] = [258, 47.6]
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 5; j++) {
        const h = hash01(i * 3 + 1, j * 5 + 2)
        if (h < 0.12 && !(i === 1 && j === 2)) continue
        const u = 250.5 + i * 7.4 + (hash01(i, j) - 0.5) * 1.6, v = 35.6 + j * 5.6 + (hash01(j, i) - 0.5) * 1.2
        const fam = (['appleA', 'appleB', 'appleC'] as const)[n++ % 3]
        put(fam, u, v, h * 20, { s: 0.86 + hash01(i + 9, j) * 0.26, sink: 0.12, occ: 2.2 })
        cyl(u, v, 0.3, 2)
        if (i === 1 && j === 2) ladder = [u + 0.1, v + 0.2]
      }
    const [lx, lz] = at(ladder[0], ladder[1])
    marks.ladder = { x: lx, y: gh(lx, lz), z: lz, yaw: 0.6 }
    for (let k = 0; k < 4; k++) put('beehive', 289.6, 39 + k * 5.2, yawZ(-1, 0), { sink: 0.06, occ: 0.8 })
    // the orchard wall, with a gate where the track arrives and a stile at the far corner
    const u0 = ORCHARD.u0 - 1.5, u1 = ORCHARD.u1 + 1.5, v0 = ORCHARD.v0 - 1.5, v1 = ORCHARD.v1 + 1.5
    const sides: [number, number, number, number, number][] = [
      [u0, v0, u1, v0, 263], [u1, v0, u1, v1, -1], [u1, v1, u0, v1, -1], [u0, v1, u0, v0, -2],
    ]
    for (const [ua, va, ub, vb, gateU] of sides) {
      const L = hypot(ub - ua, vb - va), n2 = Math.round(L / 2.8)
      const du = (ub - ua) / L, dv = (vb - va) / L
      let run: (readonly [Item, number])[] = []
      const flush = () => {
        runBoxes('wall', run)
        run = []
      }
      for (let k = 0; k < n2; k++) {
        const t = (k + 0.5) * (L / n2)
        const u = ua + du * t, v = va + dv * t
        if (gateU > 0 && abs(u - gateU) < 2.1) {
          flush()
          continue
        }
        if (gateU === -2 && k === Math.floor(n2 * 0.7)) {
          flush()
          put('stile', u, v, yawX(du, dv) + PI / 2, { sink: 0.05 })
          continue
        }
        if (wetClear(u, v) < 1 || padDist(u, v) < 46) {
          flush()
          continue
        }
        run.push([placeSeg('wall', u, v, du, dv, L / n2 / 2.8), L / n2 / 2])
      }
      flush()
      if (gateU > 0) put('gate', gateU, va, yawX(du, dv), { sink: 0.08 })
    }
  }

  // a segment of a linear family centred at (u, v) running along (du, dv), following the ground's slope
  function placeSeg(fam: Family, u: number, v: number, du: number, dv: number, stretch = 1, half = 1.4, scale = 1) {
    const [x0, z0] = at(u - du * half * stretch, v - dv * half * stretch)
    const [x1, z1] = at(u + du * half * stretch, v + dv * half * stretch)
    const h0 = gh(x0, z0), h1 = gh(x1, z1)
    const [xs0, zs0] = at(u - dv, v + du), [xs1, zs1] = at(u + dv, v - du)
    const cross = abs(gh(xs0, zs0) - gh(xs1, zs1)) / 2
    const it = item((x0 + x1) / 2, (z0 + z1) / 2, yawX(du, dv), { y: (h0 + h1) / 2 - 0.1 - cross * 0.9 })
    it.rz = atan2(h1 - h0, 2 * half * stretch)
    if (scale !== 1) {
      it.sx = stretch * scale
      it.sy = scale
      it.sz = scale
    } else if (stretch !== 1) it.sx = stretch
    // off the sled run: the segment is laid out (its run's colliders are cut at the run later) but not drawn. One drawn
    // by its middle may still reach into the margin with an end: its run box goes as far as it does (clearRunShapes).
    if (pastRun(it.x, it.z) >= (RUN_KEEP[fam] ?? RUN_SCATTER)) {
      items[fam].push(it)
      drawnSegs.add(it)
    }
    const [cx, cz] = at(u, v)
    occupy(cx, cz, half * stretch * 0.9)
    return it
  }

  // =========================================================================================================
  // 3. Field boundaries: hedgerows, dry-stone walls and the odd fence, with gates, stiles and gaps

  type Run = { fam: Family; pts: [number, number][]; i: number; k: number }
  const runs: Run[] = []
  const LAST_ROW = 13
  const pickFam = (i: number, k: number, salt: number): Family | null => {
    const h = hash01(i * 7 + salt, k * 5 + 3)
    const back = ROWS[i] >= 552
    if (back) return h < 0.62 ? 'hedgeFar' : null
    if (h < 0.46) return 'hedge'
    if (h < 0.8) return 'wall'
    if (h < 0.9) return 'fence'
    return null
  }
  const vmaxAt = (u: number) => u * TAN_EDGE - 1
  // row lines (u = ROWS[i] + wobble), split into edges at the column boundaries of the row outside them
  for (let i = 1; i <= LAST_ROW; i++) {
    const u0 = ROWS[i]
    const vm = vmaxAt(u0 + 6)
    const s = colSpan(i)
    const cuts: number[] = [-vm, vm]
    if (i < 4) {
      for (let k = 0; k < 6; k++) {
        cuts.push(colShift(i) - colWob(i, u0) + k * s)
        cuts.push(-(colShift(i) + colWob(i, u0) + k * s))
      }
    } else for (let k = -12; k <= 12; k++) cuts.push(colShift(i) - colWob(i, u0) + k * s)
    const cs = cuts.filter((c) => c >= -vm && c <= vm).sort((a, b) => a - b)
    for (let e = 0; e < cs.length - 1; e++) {
      const va = cs[e], vb = cs[e + 1]
      if (vb - va < 6 || (i < 4 && va < 0 && vb > 0)) continue
      const fam = pickFam(i, e, 1)
      if (!fam) continue
      const pts: [number, number][] = []
      const n = max(2, Math.ceil((vb - va) / 2))
      for (let q = 0; q <= n; q++) {
        const v = va + ((vb - va) * q) / n
        pts.push([u0 + rowWob(i, v), v])
      }
      runs.push({ fam, pts, i, k: e })
    }
  }
  // column lines (v = column boundary, wobbling with u) between consecutive row lines
  for (let i = 1; i < LAST_ROW; i++) {
    const s = colSpan(i)
    const ks: { k: number; f: (u: number) => number }[] = []
    if (i < 4) {
      for (let k = 1; k < 6; k++) {
        ks.push({ k, f: (u) => colShift(i) - colWob(i, u) + k * s })
        ks.push({ k: -k, f: (u) => -(colShift(i) + colWob(i, u) + k * s) })
      }
    } else for (let k = -12; k <= 12; k++) ks.push({ k, f: (u) => colShift(i) - colWob(i, u) + k * s })
    for (const { k, f } of ks) {
      const fam = pickFam(i, k + 40, 2)
      if (!fam) continue
      const pts: [number, number][] = []
      const ua = ROWS[i], ub = ROWS[i + 1]
      const n = max(2, Math.ceil((ub - ua) / 2))
      for (let q = 0; q <= n; q++) {
        const u = ua + ((ub - ua) * q) / n
        const v = f(u)
        if (abs(v) > vmaxAt(u)) continue
        const lo = ROWS[i] + rowWob(i, v), hi = ROWS[i + 1] + rowWob(i + 1, v)
        if (u < lo + 1 || u > hi - 1) continue
        pts.push([u, v])
      }
      if (pts.length > 3) runs.push({ fam, pts, i, k })
    }
  }
  // the spoke path's own edges: walls on the lake side, a rail fence along the brook, then walls and hedges past the bridge
  const pathEdges: [Family, number, number, number][] = [
    ['wall', 118, 199.5, -4.9], ['fence', 120, 205.5, 4.7], ['wall', 231.5, 253.5, 4.9], ['wall', 259, 283, 4.9], ['hedge', 232, 252.5, -5.3], ['hedge', 263, 281, -5.3],
  ]
  for (const [fam, ua, ub, v] of pathEdges) {
    const pts: [number, number][] = []
    for (let u = ua; u <= ub + 0.01; u += 2) pts.push([u, v])
    runs.push({ fam, pts, i: -1, k: ua })
  }

  const SEG_LEN: Partial<Record<Family, number>> = { hedge: 3.4, hedgeFar: 4.6, wall: 2.8, fence: 2.5 }
  for (const run of runs) {
    const L = SEG_LEN[run.fam]!
    const back = run.fam === 'hedgeFar'
    // resample the run by arc length
    const cum: number[] = [0]
    for (let q = 1; q < run.pts.length; q++) cum.push(cum[q - 1] + hypot(run.pts[q][0] - run.pts[q - 1][0], run.pts[q][1] - run.pts[q - 1][1]))
    const total = cum[cum.length - 1]
    const nSeg = floor(total / L)
    if (nSeg < 2) continue
    const pos = (d: number): [number, number] => {
      let q = 1
      while (q < cum.length - 1 && cum[q] < d) q++
      const t = (d - cum[q - 1]) / max(1e-6, cum[q] - cum[q - 1])
      return [run.pts[q - 1][0] + (run.pts[q][0] - run.pts[q - 1][0]) * t, run.pts[q - 1][1] + (run.pts[q][1] - run.pts[q - 1][1]) * t]
    }
    // a gateway somewhere along most edges (gate or stile), never on the path edges' first metres
    const hg = hash01(run.i * 13 + 5, run.k * 7 + 1)
    const gateAt = run.i >= 0 && total > 14 ? (0.22 + 0.56 * hg) * total : -99
    const gateW = run.fam === 'wall' && hg > 0.6 ? 1.6 : 4.2
    const gateXZ = gateAt > 0 ? at(...pos(gateAt)) : undefined
    // contiguous stretches are laid only once they reach 3 segments (no lone stubs standing in a field); each
    // stretch gets box colliders that follow the ground and the run (runBoxes), the far hedges' too
    type Seg = { um: number; vm: number; du: number; dv: number; len: number; ua: number; va: number; ub: number; vb: number }
    let stretch: Seg[] = []
    const flush = () => {
      if (stretch.length >= 3) runBoxes(run.fam, stretch.map((g) => [placeSeg(run.fam, g.um, g.vm, g.du / g.len, g.dv / g.len, g.len / L, L / 2, back ? 1.2 : 1), g.len / 2] as const), gateXZ)
      stretch = []
    }
    let gateDone = false
    for (let sIdx = 0; sIdx < nSeg; sIdx++) {
      const d0 = (sIdx * total) / nSeg, d1 = ((sIdx + 1) * total) / nSeg
      const dm = (d0 + d1) / 2
      const [ua, va] = pos(d0), [ub, vb] = pos(d1), [um, vm] = pos(dm)
      const du = ub - ua, dv = vb - va
      const len = hypot(du, dv)
      // the gateway
      if (abs(dm - gateAt) < gateW / 2 + L / 2) {
        flush()
        if (!gateDone) {
          gateDone = true
          const [gu, gv] = pos(gateAt)
          if (zoneOK(gu, gv, 1.5, { water: 1 }) && free(gu, gv, 1.2)) {
            if (gateW < 2) put('stile', gu, gv, yawX(du, dv) + PI / 2, { sink: 0.05 })
            else if (hg < 0.45) put('gate', gu, gv, yawX(du, dv), { sink: 0.08 })
          }
        }
        continue
      }
      // skip segments where they'd block or clash
      const zo: ZoneOpts = back ? { backdrop: true, water: 4 } : { water: 1.2, path: run.i < 0 ? -0.4 : 1, lane: 1.6 }
      let ok = zoneOK(um, vm, 0.4, zo) && (back ? riverFar(um, vm) > 22 : true)
      if (ok && !back && hypot(um - WINDMILL.u, vm - WINDMILL.v) < 14) ok = false
      // the sled run's strip: a 12 m open gap where any run crosses the centre line past r 375
      if (ok && abs(vm) < 6 + L / 2 && hypot(um, vm) > 375) ok = false
      if (ok && !back && (hypot(um - STONE_BRIDGE.u, vm) < 13 || hypot(um - 112, vm) < 7)) ok = false
      if (ok) {
        const [x, z] = at(um, vm)
        if (!isFree(x, z, 0.5)) ok = false
        else if (slopeXZ(x, z) > (back ? 30 : 21)) ok = false
      }
      if (!ok) {
        flush()
        continue
      }
      stretch.push({ um, vm, du, dv, len, ua, va, ub, vb })
      // hedgerow trees and bushes along the run
      const ht = hash01(floor(um * 3.1), floor(vm * 2.7))
      if (run.fam === 'hedge' && ht < 0.1) {
        const side = ht < 0.05 ? 1 : -1
        const tu = um - (dv / len) * 3.4 * side, tv = vm + (du / len) * 3.4 * side
        if (zoneOK(tu, tv, 1.5, { water: 2 }) && free(tu, tv, 0.9) && !nearCam(tu, tv, 4)) {
          const fam = (['oakA', 'oakB', 'oakC'] as const)[floor(ht * 1000) % 3]
          put(fam, tu, tv, ht * 90, { s: 0.85 + ht * 4, sink: 0.2, occ: 2.5 })
          cyl(tu, tv, 0.75, 3.5)
        }
      } else if (back && ht < 0.09) {
        const tu = um - (dv / len) * 3, tv = vm + (du / len) * 3
        if (zoneOK(tu, tv, 1.5, { backdrop: true, water: 4 })) put((['oakA', 'oakB', 'oakC'] as const)[floor(ht * 1000) % 3], tu, tv, ht * 90, { s: 1.1 + ht * 4, sink: 0.3 })
      }
    }
    flush()
  }

  // =========================================================================================================
  // 4. Furrows: the patchwork's stripes (stubble, plough, winter wheat), as strips laid on the ground mesh

  // Each furrow is a low ridge (crest ~7 cm) with tapered ends, its width (±25 %) and shade (±8 %) varied per
  // instance, its joints staggered row to row. Where a 5 m piece can't lie on the ground it is laid as two 2.5 m
  // halves that each follow the mesh. The furrow material fades them out past ~150 m, where the field colours
  // carry the patchwork. None in the marsh band (off < -11°).
  const STRIPE: Record<number, { w: number; sp: number; col: string[] }> = {
    1: { w: 0.4, sp: 1.7, col: ['#c9ad74', '#d1b882', '#c0a46c'] },
    2: { w: 0.45, sp: 1.5, col: ['#7a6656', '#84705f', '#8a7563'] },
    4: { w: 0.34, sp: 1.6, col: ['#86a060', '#7c9858', '#90a868'] },
  }
  const DIRS = [0, PI / 2, PI / 4, -PI / 4]
  const TAN_MARSH = Math.tan((-11 * PI) / 180)
  const fc = new THREE.Color()
  for (let i = 0; i <= LAST_ROW; i++) {
    const back = ROWS[i] >= 552
    const segL = back ? 9 : 5
    const gap = back ? -0.75 : -0.42 // overlap past the tapered tips: the rows read as unbroken ridges
    const ua = ROWS[i] - 4, ub = ROWS[i + 1] + 4
    for (let di = 0; di < 4; di++) {
      const a = DIRS[di]
      const du = cos(a), dv = sin(a) // along the furrows
      const nu = -dv, nv = du // across
      const span = back ? 1.5 : 1
      // lattice over the row's box, in the furrow frame
      const vm = vmaxAt(ub)
      const corners: [number, number][] = [[ua, -vm], [ua, vm], [ub, -vm], [ub, vm]]
      let aMin = 1e9, aMax = -1e9, bMin = 1e9, bMax = -1e9
      for (const [cu, cv] of corners) {
        const pa = cu * du + cv * dv, pb = cu * nu + cv * nv
        aMin = min(aMin, pa)
        aMax = max(aMax, pa)
        bMin = min(bMin, pb)
        bMax = max(bMax, pb)
      }
      for (const ty of [1, 2, 4]) {
        const st = STRIPE[ty]
        const sp = st.sp * span
        const step = segL + gap
        for (let b = floor(bMin / sp) * sp; b <= bMax; b += sp) {
          const row = Math.round(b / sp)
          const stagger = (((row % 2) + 2) % 2) * step * 0.5
          // each row its own width (±25 %) and shade (±8 %); pieces along it vary only a little, so no steps show
          const hr = hash01(row * 3 + 11, i * 7 + di)
          const w = st.w * span * (0.75 + 0.5 * hr)
          const shade = new THREE.Color(st.col[floor(hash01(floor(b * 3), i * 7 + di) * 3)]).multiplyScalar(0.92 + 0.16 * hash01(row + 5, di * 13 + i))
          for (let pa = floor(aMin / step) * step + stagger; pa <= aMax; pa += step) {
            const cu = pa * du + b * nu, cv = pa * dv + b * nv
            if (cu < ua || cu > ub || cv < cu * TAN_MARSH) continue
            const f = fieldAt(cu, cv)
            if (!f || f.i !== i || f.t !== ty || f.d !== di) continue
            // both ends in the same field, clear of water, lanes, yards, orchard, path, pad
            const eu = cu + du * (segL / 2), ev = cv + dv * (segL / 2), su = cu - du * (segL / 2), sv = cv - dv * (segL / 2)
            const fe = fieldAt(eu, ev), fs = fieldAt(su, sv)
            if (!fe || !fs || fe.i !== i || fs.i !== i || fe.c !== f.c || fs.c !== f.c) continue
            if (!zoneOK(cu, cv, segL / 2, back ? { backdrop: true, water: 1.5, lane: 0.6 } : { water: 0.8, lane: 0.6, path: 0.4 })) continue
            if (!back && (hypot(cu - WINDMILL.u, cv - WINDMILL.v) < 13 || hypot(cu - SCARECROW.u, cv - SCARECROW.v) < 2.5)) continue
            fc.copy(shade).multiplyScalar(0.97 + 0.06 * hash01(floor(cv * 3.7), floor(cu * 4.1)))
            const col = `#${fc.getHexString()}`
            // lay the piece whole if the ground under it is straight enough, else as two halves that follow it
            const lay = (pu: number, pv: number, L: number, strict: boolean) => {
              const ea = pu - du * (L / 2), eb = pv - dv * (L / 2), fa = pu + du * (L / 2), fb = pv + dv * (L / 2)
              const [ax, az] = at(ea, eb), [bx, bz] = at(fa, fb)
              const [c0x, c0z] = at(pu - nu * w, pv - nv * w), [c1x, c1z] = at(pu + nu * w, pv + nv * w)
              const ha = meshH(ax, az), hb = meshH(bx, bz), h0 = meshH(c0x, c0z), h1 = meshH(c1x, c1z)
              const [mx, mz] = at(pu, pv)
              const dev = abs((ha + hb) / 2 - meshH(mx, mz))
              if (dev > (back ? 0.2 : 0.1) * (strict ? 1 : 1.6)) return false
              // far out the ground between the grid's vertices can dip away from the mesh: keep the strip's middle on it
              if (back && abs(gh(mx, mz) - (ha + hb + h0 + h1) / 4) > 0.35) return false
              items.furrow.push(basisItem(ax, ha, az, bx, hb, bz, c0x, h0, c0z, c1x, h1, c1z, L, w, 0.03, col))
              return true
            }
            if (!lay(cu, cv, segL, true)) {
              const hl = segL / 2 + 0.1
              lay(cu - du * (segL / 4), cv - dv * (segL / 4), hl, false)
              lay(cu + du * (segL / 4), cv + dv * (segL / 4), hl, false)
            }
          }
        }
      }
    }
  }

  // =========================================================================================================
  // 5. Water's edge: reeds, willows, stepping stones, ice drifts, the ducks' open water

  const rr = rng(2201)
  const walkLine = (pts: readonly WPt[], step: number, fn: (u: number, v: number, du: number, dv: number, hw: number, bed: number) => void) => {
    for (let q = 0; q < pts.length - 1; q++) {
      const [ua, va, hwa, ba] = pts[q], [ub, vb, hwb, bb] = pts[q + 1]
      const L = hypot(ub - ua, vb - va)
      const n = max(1, Math.round(L / step))
      for (let k = 0; k < n; k++) {
        const t = (k + rr()) / n
        fn(ua + (ub - ua) * t, va + (vb - va) * t, (ub - ua) / L, (vb - va) / L, hwa + (hwb - hwa) * t, ba + (bb - ba) * t)
      }
    }
  }
  const reedAt = (u: number, v: number, s: number) => {
    if (!zoneOK(u, v, 0.6, { wet: true, path: 0.6, lane: 1.2 }) || wetClear(u, v) < -0.4) return false
    if (!free(u, v, 0.5)) return false
    put(rr() < 0.5 ? 'reedsA' : 'reedsB', u, v, rr() * 6, { s, sink: 0.12, occ: 0.6 })
    return true
  }
  // reed beds along both banks of the river and the brook, thicker on the inside of bends and near the pond
  for (const line of [RIVER, BROOK]) {
    walkLine(line, line === RIVER ? 3.2 : 3.4, (u, v, du, dv, hw) => {
      if (hypot(u, v) > 560) return
      const dens = 0.55 + 0.45 * vnoise(u * 0.05, v * 0.05)
      for (const side of [-1, 1]) {
        if (rr() > dens) continue
        const d = hw + 0.3 + rr() * 2.2
        reedAt(u - dv * d * side, v + du * d * side, 0.8 + rr() * 0.5)
      }
    })
  }
  for (let k = 0; k < 46; k++) {
    const th = (k / 46) * PI * 2 + rr() * 0.1
    const [u, v] = pondEdge(th, 0.4 + rr() * 2)
    if (padDist(u, v) < 47) continue
    reedAt(u, v, 0.8 + rr() * 0.6)
  }
  for (let k = 0; k < 16; k++) {
    const th = (k / 16) * PI * 2
    const d = POOL.r + 0.4 + rr() * 1.6
    reedAt(POOL.u + cos(th) * d, POOL.v + sin(th) * d, 0.75 + rr() * 0.4)
  }
  // willows on the banks: along the river, at the pond, the pool and the brook's bends
  const willowAt = (u: number, v: number) => {
    if (!zoneOK(u, v, 2.2, { water: 1.5, path: 2.5 }) || !free(u, v, 2.5)) return false
    put(rr() < 0.5 ? 'willowA' : 'willowB', u, v, rr() * 6, { s: 0.9 + rr() * 0.35, sink: 0.2, occ: 3.2 })
    cyl(u, v, 0.6, 3)
    return true
  }
  {
    let made = 0
    walkLine(RIVER, 20, (u, v, du, dv, hw) => {
      if (made > 24 || hypot(u, v) > 640) return
      const side = rr() < 0.5 ? -1 : 1
      const d = hw + 5 + rr() * 3
      if (willowAt(u - dv * d * side, v + du * d * side)) made++
    })
    for (const th of [2.2, 3.4, 4.3]) willowAt(...pondEdge(th, 6))
    willowAt(POOL.u + 4, POOL.v + POOL.r + 4.5)
    walkLine(BROOK, 26, (u, v, du, dv, hw) => {
      const side = rr() < 0.5 ? -1 : 1
      const d = hw + 5.5
      willowAt(u - dv * d * side, v + du * d * side)
    })
  }
  // stepping stones across the brook below the scarecrow field
  {
    const u = 165, vc = 16.9
    for (let k = -3; k <= 3; k++) {
      const v = vc + k * 1.55 + (rr() - 0.5) * 0.3
      const [x, z] = at(u + (rr() - 0.5) * 0.7, v)
      const ice = BROOK_ICE(u, v)
      const g = max(ice, gh(x, z))
      items.stepStone.push(item(x, z, rr() * 6, { y: g - 0.08, s: 0.9 + rr() * 0.3 }))
      occupy(x, z, 0.6)
    }
  }
  // snow drifts on the river ice and the pond
  walkLine(RIVER, 11, (u, v, du, dv, hw) => {
    if (hypot(u, v) > 860) return
    const lat = (rr() - 0.5) * hw * 1.2
    const uu = u - dv * lat, vv = v + du * lat
    const [x, z] = at(uu, vv)
    const y = riverIceAt(uu, vv)
    items.drift.push({ x, y: y - 0.02, z, ry: yawX(du, dv), sx: 1.8 + rr() * 2.5, sy: 0.6 + rr() * 0.5, sz: 0.9 + rr() * 1.2 })
  })
  walkLine(BROOK, 13, (u, v, du, dv, hw) => {
    if (hypot(u - STONE_BRIDGE.u, v) < 12 || padDist(u, v) < 46) return
    const [x, z] = at(u, v)
    items.drift.push({ x, y: BROOK_ICE(u, v) - 0.02, z, ry: yawX(du, dv), sx: 1.2 + rr() * 1.5, sy: 0.5, sz: 0.6 + rr() * 0.5 })
    void hw
  })
  for (let k = 0; k < 7; k++) {
    const th = rr() * PI * 2
    const [u, v] = pondEdge(th, -3 - rr() * 6)
    if (hypot(u - DUCKS.u, v - DUCKS.v) < DUCKS.r + 2 || padDist(u, v) < 46) continue
    const [x, z] = at(u, v)
    items.drift.push({ x, y: 0.05, z, ry: rr() * 6, sx: 1.5 + rr() * 2, sy: 0.5, sz: 1 + rr() })
  }
  // ducks paddling in the open water by the inflow
  {
    const [cx, cz] = at(DUCKS.u, DUCKS.v)
    for (let k = 0; k < 5; k++) crit.ducks.push({ cx, cz, cy: 0.04, r: 1 + k * 0.62, w: (0.18 + k * 0.03) * (k % 2 ? -1 : 1), ph: k * 1.7 })
  }

  // =========================================================================================================
  // 6. Trees, copses and the lake-side marsh

  // the old oak on its knoll, and the orchard knoll's lone oak
  for (const [u, v, s, fam] of [[KNOLLS[1].u, KNOLLS[1].v, 1.4, 'oakA'], [302, 62, 1.25, 'oakB'], [KNOLLS[2].u, KNOLLS[2].v, 1.3, 'oakC']] as const) {
    put(fam, u, v, u * 0.37, { s, sink: 0.25, occ: 4 })
    cyl(u, v, 1.1, 4)
  }
  // great field oaks standing alone in the meadows and pastures
  {
    const r = rng(36)
    let made = 0
    for (let k = 0; k < 600 && made < 11; k++) {
      const u = 130 + r() * 410, v = (r() * 2 - 1) * u * TAN_EDGE * 0.9
      const f = fieldAt(u, v)
      if (!f || (f.t !== 0 && f.t !== 3 && f.t !== 5)) continue
      if (!zoneOK(u, v, 3, { water: 4, path: 6 }) || !free(u, v, 6)) continue
      put((['oakA', 'oakB', 'oakC'] as const)[made % 3], u, v, r() * 6, { s: 1.05 + r() * 0.35, sink: 0.25, occ: 5 })
      cyl(u, v, 0.95, 4)
      made++
    }
  }
  // birch copse toward the lake, on the woodcutter's side
  const scatterFam = (fams: readonly Family[], n: number, seed: number, area: (r: () => number) => [number, number], o: { r: number; s0: number; s1: number; zo?: ZoneOpts; col?: [number, number]; sink?: number; tilt?: number; slope?: number }) => {
    const r = rng(seed)
    let made = 0
    for (let k = 0; k < n * 14 && made < n; k++) {
      const [u, v] = area(r)
      if (!zoneOK(u, v, o.r, o.zo) || !free(u, v, o.r)) continue
      if (o.r >= 1.5 && nearCam(u, v, 4)) continue
      if (o.slope !== undefined) {
        const [x, z] = at(u, v)
        if (slopeXZ(x, z) > o.slope) continue
      }
      const fam = fams[floor(r() * fams.length)]
      put(fam, u, v, r() * PI * 2, { s: o.s0 + r() * (o.s1 - o.s0), sink: o.sink ?? 0.15, occ: o.r, tilt: o.tilt })
      if (o.col) cyl(u, v, o.col[0], o.col[1])
      made++
    }
    return made
  }
  scatterFam(['birchA', 'birchB'], 16, 31, (r) => [112 + r() * 70, -26 - r() * 18], { r: 1.6, s0: 0.85, s1: 1.25, col: [0.25, 3] })
  scatterFam(['birchA', 'birchB'], 14, 32, (r) => {
    const u = 330 + r() * 210
    return [u, -(0.7 + r() * 0.28) * u * TAN_EDGE]
  }, { r: 1.8, s0: 0.9, s1: 1.3, col: [0.25, 3] })
  scatterFam(['hazel', 'holly'], 40, 33, (r) => [110 + r() * 430, (r() * 2 - 1) * 130], { r: 1.4, s0: 0.8, s1: 1.3, zo: { water: 2 } })
  // logs by the copses
  scatterFam(['log'], 9, 34, (r) => [114 + r() * 420, -(0.45 + r() * 0.5) * 120], { r: 2.2, s0: 0.85, s1: 1.15, tilt: 0.9, sink: 0.12 })
  // marsh reeds and tufts along the lake-side border: reeds only by water or out in the rough marsh grass,
  // never in a ploughed, stubble or wheat field (tufts there)
  {
    const r = rng(35)
    const TAN_REED = Math.tan((12.5 * PI) / 180)
    for (let k = 0; k < 400; k++) {
      const u = 110 + r() * 440
      const v = -u * TAN_EDGE * (0.72 + r() * 0.28)
      if (!zoneOK(u, v, 0.6, { water: 0.5 }) || !free(u, v, 0.6)) continue
      const f = fieldAt(u, v)
      const crop = !!f && (f.t === 1 || f.t === 2 || f.t === 4)
      const wet = wetClear(u, v) < 10
      const reed = !crop && (wet || -v > u * TAN_REED) && r() < 0.75
      const rr2 = r()
      put(reed ? (rr2 < 0.5 ? 'reedsA' : 'reedsB') : 'tuft', u, v, r() * 6, { s: 0.7 + r() * 0.5, sink: 0.12, occ: 0.6 })
    }
  }

  // =========================================================================================================
  // 7. Livestock and field life

  // the sheep pen by the mill's flank: hurdles round a hay feeder
  {
    const cu = 352, cv = 57, R = 6.5
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * PI * 2
      if (k === 9) continue // the opening, facing the tree
      const u = cu + cos(a) * R, v = cv + sin(a) * R
      put('hurdle', u, v, yawX(-sin(a), cos(a)), { sink: 0.06 }) // T Mill 6: a box per panel (PUT_COL)
      block(u, v, 1.1)
    }
    put('feeder', cu, cv, yawX(1, 0.3), { occ: 1.5, tilt: 0.8 })
    put('trough', cu + 3.2, cv - 2.4, yawX(0.3, 1), { occ: 1.1, tilt: 0.8 })
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + 0.3, d = 2 + (k % 3) * 1.1
      const u = cu + cos(a) * d, v = cv + sin(a) * d
      const [x, z] = at(u, v)
      crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: yawX(cu - u, cv - v), ph: k * 0.77 })
    }
  }
  // a broken fence with two sheep wandering out of their field
  {
    const ua = 404, va = 64, du = 0.42, dv = 0.91
    // each side of the break gets a run box along its own pieces, tilted with them (two level boxes 1.25 m out of step
    // with the pieces left 0.4–1.9 m of the end ones bare)
    const sides: (readonly [Item, number])[][] = [[], []]
    for (let k = 0; k < 7; k++) {
      if (k === 3) continue
      sides[k < 3 ? 0 : 1].push([placeSeg('fence', ua + du * k * 2.5, va + dv * k * 2.5, du, dv, 1, 1.25), 1.25])
    }
    for (const side of sides) runBoxes('fence', side)
    mark('brokenFence', ua + du * 7.5, va + dv * 7.5, yawX(du, dv))
    for (const [u, v, yaw, ph] of [[ua + 3, va + 9.5, 1.2, 0.4], [ua - 1.5, va + 11, 2.6, 1.9]]) {
      const [x, z] = at(u, v)
      crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw, ph })
    }
    for (let k = 0; k < 4; k++) {
      const u = ua + 9 + k * 2.1, v = va - 2 + k * 3.3
      const [x, z] = at(u, v)
      crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: k * 1.4, ph: k * 1.1 + 3 })
    }
  }
  // sheep in the fold
  {
    const m = marks.fold
    for (let k = 0; k < 6; k++) {
      const a = k * 1.1, d = 1.6 + (k % 3) * 1.5
      const x = m.x + cos(a) * d, z = m.z + sin(a) * d
      crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: a + 2, ph: k * 0.9 })
    }
    put('feeder', 508, -104, 0.4, { occ: 1.4, tilt: 0.8 })
  }
  // pastures: a few sheep and a trough in every pasture field; ploughs left in ploughed fields; bales in the stubble
  {
    const r = rng(41)
    const seen = new Map<string, number>()
    for (let k = 0; k < 2600; k++) {
      const u = 120 + r() * 425, v = (r() * 2 - 1) * u * TAN_EDGE
      const f = fieldAt(u, v)
      if (!f || f.t < 0) continue
      const key = `${f.i},${f.c}`
      const got = seen.get(key) ?? 0
      if (f.t === 3 && got < 5) {
        if (!zoneOK(u, v, 1.2) || !free(u, v, 1.4)) continue
        const [x, z] = at(u, v)
        if (got === 0) put('trough', u, v, r() * 6, { occ: 1.3, tilt: 0.8 })
        else crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: r() * 6, ph: r() * 6 })
        block(u, v, 1.2)
        seen.set(key, got + 1)
      } else if (f.t === 2 && got < 1 && r() < 0.5) {
        if (!zoneOK(u, v, 1.6) || !free(u, v, 1.8)) continue
        put('plough', u, v, yawX(cos(DIRS[f.d]), sin(DIRS[f.d])), { occ: 1.6, sink: 0.12, tilt: 0.8 })
        seen.set(key, 1)
      } else if (f.t === 1 && got < 4 && r() < 0.45) {
        if (!zoneOK(u, v, 1.2) || !free(u, v, 1.4)) continue
        if (hypot(u - SCARECROW.u, v - SCARECROW.v) < 8) continue
        put('bale', u, v, r() * 6, { occ: 1.3, sink: 0.12, tilt: 0.7 })
        const [x, z] = at(u, v)
        shapes.push({ kind: 'ball', x, y: gh(x, z) + 0.6, z, r: 0.8 })
        seen.set(key, got + 1)
      }
    }
  }
  // sheep grazing the windmill knoll's flanks
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.2, d = 20 + (k % 3) * 6
    const u = WINDMILL.u + cos(a) * d, v = WINDMILL.v + sin(a) * d
    if (!zoneOK(u, v, 1)) continue
    const [x, z] = at(u, v)
    crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: a * 2, ph: k })
  }

  // =========================================================================================================
  // 8. Lamps along the spoke path, signposts at the lane junctions

  for (let k = 0; k < 6; k++) {
    const u = 128 + k * 30
    if (abs(u - STONE_BRIDGE.u) < 14) continue
    const s = k % 2 ? 1 : -1
    put('lamp', u, s * 3.5, yawX(0, -s), { sink: 0.1 })
  }
  put('lamp', 205.5, -3.6, yawX(0, 1), { sink: 0.1 })
  put('lamp', 231.2, 3.6, yawX(0, -1), { sink: 0.1 })
  put('signpost', 424.5, 16.2, 0.8, { sink: 0.15 })
  put('lamp', 421, 16, yawX(0, 1), { sink: 0.1 }) // moved off the sled run (sled.md §4.5)

  // =========================================================================================================
  // 9. The downs (backdrop): hamlet and church, a second windmill, field barns, sheep

  {
    const place = (key: string, u: number, v: number, yaw: number, sink: number) => {
      const [x, z] = at(u, v)
      let lo = 1e9
      for (const [ox, oz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, 0]]) lo = min(lo, gh(x + ox, z + oz))
      marks[key] = { x, y: lo - sink, z, yaw }
      return marks[key]
    }
    place('church', DOWNS.church[0], DOWNS.church[1], yawZ(-1, -0.1), 0.6)
    DOWNS.cottages.forEach(([u, v, yy], i) => {
      const m = place(`cottage${i}`, u, v, yawZ(-1, -0.2) + yy, 0.4)
      cottages.push({ ...m, v: i })
      delete marks[`cottage${i}`]
    })
    place('windmill2', DOWNS.windmill2[0], DOWNS.windmill2[1], yawZ(-DOWNS.windmill2[0], -DOWNS.windmill2[1]), 0.3)
    // a shepherd's hut on the near downs, its flock about it
    {
      const [x, z] = at(572, 103)
      let lo = 1e9
      for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, 0]]) lo = min(lo, gh(x + ox, z + oz))
      marks.hut = { x, y: lo - 0.12, z, yaw: yawZ(-1, -0.4) }
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + 2.2, d = 6 + (k % 3) * 2.4
        const [sx, sz] = at(572 + cos(a) * d, 103 + sin(a) * d)
        crit.sheep.push({ x: sx, y: gh(sx, sz) - 0.05, z: sz, yaw: a * 1.7, ph: k * 0.6 + 2 })
      }
    }
    DOWNS.barns.forEach(([u, v], i) => place(`fieldBarn${i}`, u, v, yawZ(-1, 0.3 - i * 0.4), 0.4))
    // backdrop flocks
    for (const [cu, cv] of [[640, 112], [700, -172], [770, 150]]) {
      for (let k = 0; k < 6; k++) {
        const u = cu + cos(k * 2.3) * (3 + k), v = cv + sin(k * 2.3) * (3 + k)
        const [x, z] = at(u, v)
        crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: k * 1.3, ph: k })
      }
    }
  }

  // =========================================================================================================
  // 10. Fill: tufts and field stones where the ground is bare, then nothing left empty in the census grid

  {
    const r = rng(51)
    for (let k = 0; k < 900; k++) {
      const u = 108 + r() * 442, v = (r() * 2 - 1) * u * TAN_EDGE
      if (!zoneOK(u, v, 0.5, { water: 1 }) || !free(u, v, 0.8)) continue
      const f = fieldAt(u, v)
      const fam: Family = f && (f.t === 0 || f.t === 5 || f.t === 3) ? (r() < 0.75 ? 'tuft' : 'stones') : r() < 0.25 ? 'stones' : 'tuft'
      put(fam, u, v, r() * 6, { s: 0.8 + r() * 0.5, sink: fam === 'stones' ? 0.12 : 0.05, occ: 0.6 })
    }
  }
  // the bare patches, filled with small scenes rather than token tufts:
  {
    // out in the sled strip (small things only, the run's obstacles): a hay rick, a hay rack with a flock at
    // it, a pair of bales
    put('haystack', 514, -17, 1.1, { s: 0.9, sink: 0.25, occ: 2.6 })
    cyl(514, -17, 2.1, 3.8)
    put('feeder', 506, 14, yawX(1, 0.3), { occ: 1.6, tilt: 0.7 })
    for (let k = 0; k < 6; k++) {
      const a = k * 1.13 + 0.4, d = 2.6 + (k % 3) * 1.6
      const u = 506 + cos(a) * d, v = 14 + sin(a) * d
      const [x, z] = at(u, v)
      crit.sheep.push({ x, y: gh(x, z) - 0.05, z, yaw: yawX(506 - u, 14 - v), ph: k * 0.9 + 1 })
    }
    for (const [u, v, yy] of [[497.5, -22, 0.4], [500.2, -24.6, 1.9]]) if (free(u, v, 1)) put('bale', u, v, yy, { occ: 1.2, sink: 0.12, tilt: 0.6 })
    // the farm crossing's south end: churns waiting for the cart, a barrow, pumpkins, a log by the paddock, and an
    // old plough laid up against the barn's gable
    for (const [fam, u, v, yy, occ] of [['churns', 250.5, -29.6, yawX(0.95, 0.31), 1.3], ['barrow', 243.5, -22.5, 0.9, 1], ['pumpkins', 245.8, -21.6, 2.1, 1.2], ['log', 262, -26.5, yawX(1, 0.1), 2.2], ['plough', 251, -37.5, yawX(0, 1), 1.4]] as const) {
      if (!zoneOK(u, v, 0.8, { farm: true, water: 1, lane: 1.2 }) || !free(u, v, 0.8)) continue
      put(fam, u, v, yy, { occ, sink: 0.08, tilt: 0.6 })
    }
    // the far end of the strip, where the fields meet the downs: a couple of bales and field stones
    for (const [fam, u, v, yy] of [['bale', 543.5, -9.5, 0.7], ['stones', 546.5, -4.2, 1.3], ['tuft', 540.5, -12.5, 2], ['bale', 538, 22, 2.4]] as const) {
      if (!zoneOK(u, v, 0.8) || !free(u, v, 0.8)) continue
      put(fam, u, v, yy, { occ: 1.2, sink: fam === 'bale' ? 0.12 : 0.1, tilt: 0.6 })
    }
    // the ski border: a birch and fir clump with boulders on the windmill knoll's outer flank
    for (const [u, v, fam, sc] of [[414, 99, 'birchA', 1.1], [418.5, 103, 'birchB', 1], [411, 104.5, 'birchA', 0.9], [421, 98, 'stones', 1.3], [416, 106, 'stones', 1.1], [409.5, 100, 'stones', 0.9], [431, 105.5, 'birchB', 1.05], [436.5, 107.5, 'stones', 1.2], [428, 108.5, 'stones', 0.9]] as const) {
      if (!zoneOK(u, v, 1) || !free(u, v, 1)) continue
      put(fam, u, v, u * 0.37, { s: sc, sink: fam === 'stones' ? 0.15 : 0.2, occ: fam === 'stones' ? 1 : 1.6 })
      if (fam !== 'stones') cyl(u, v, 0.3, 3)
    }
  }

  // =========================================================================================================
  // 11. Ground decals: ice (river, brook, pond, pool, the ducks' open water) and cart ruts on the lanes

  const ice = buildIce()
  const ruts = buildRuts()

  const sbInfo = marks.stoneBridgeInfo
  delete marks.stoneBridgeInfo
  const sbY = sbInfo.y
  const stoneBridge = { len: STONE_BRIDGE.half * 2, rise: 1.45, span: 7.2, archH: 1.55, spring: sbInfo.x - sbY - 0.06 }
  // stone bridge colliders are generated by the sector from its build; the abutment ends need nothing more

  // =========================================================================================================
  // 12. The sled run: the colliders and critters left on or beside it (sled.md §4.5)

  for (const f of FAMILIES) {
    const m = RUN_KEEP[f] ?? RUN_SCATTER
    // (a furrow is a strip sx m long along its own x: its ends count too)
    items[f] = items[f].filter((it) => {
      if (pastRun(it.x, it.z) < m) return false
      if (f !== 'furrow') return true
      const hx = (cos(it.ry ?? 0) * (it.sx ?? 1)) / 2, hz = (-sin(it.ry ?? 0) * (it.sx ?? 1)) / 2
      return pastRun(it.x + hx, it.z + hz) >= m && pastRun(it.x - hx, it.z - hz) >= m
    })
  }
  shapes = clearRunShapes(shapes, runKept, runCol)
  // (only the sheep graze near it; the sector reads the hens' and horses' lists at [0], so they stay whole)
  crit.sheep = crit.sheep.filter((c) => pastRun(c.x, c.z) >= RUN_SCATTER)

  // =========================================================================================================
  // 13. The railway's corridor (train.md §4.3 and §4.8, corridor.ts): nothing of the sector's within 6 m of the ring's
  // centreline or in the Elsewhere halt's reserve, measured as `__codemas.rail.conflicts(6)` measures. Like the run's
  // pass it comes after every random draw, with the occupancy left taken, so nothing else in the sector moves. The
  // field oak at θ 47.3 and the orchard's hives move off the line; where it cuts the field boundaries at θ 49–52 a cut
  // end becomes a field gate only where two or more kept segments go on beyond it (today none does); everything else
  // in the corridor goes (the orchard's two outer rows of trees, the bales, tufts, furrows and reeds, the boundaries'
  // stretches) with the colliders it owns, and the boundaries' boxes are cut to match what's drawn. (The walk's ruts
  // leave the corridor out as they're built. The brook's ice runs on under the rail's arch at θ 55.1, an explained
  // hit: train.md §4.5 keeps the brook's bed, and with the train off there's no bridge to stop it at.)

  if (boxes) {
    const thetaOf = (x: number, z: number) => {
      const a = (atan2(x, -z) * 180) / PI
      return a < 0 ? a + 360 : a
    }
    const uvOf = (x: number, z: number): [number, number] => [x * SA - z * CA, x * CA + z * SA]
    const clear = (f: Family, it: Item) => instanceClear(it, boxes[f])
    const long = (sh: CShape) => sh.kind === 'box' && max(sh.hx, sh.hz) > 2.5
    // the small colliders an item owns: those at its foot (a trunk, a post), or, for the families whose colliders sit
    // off their origin, any inside its box. Boundaries own their run boxes instead, and ground clutter owns none.
    const OFFSET = new Set<Family>(['cart', 'cartBroken', 'gate', 'plough', 'pumpkins', 'sacks'])
    const NONE = new Set<Family>(['hedge', 'hedgeFar', 'wall', 'fence', 'furrow', 'tuft', 'reedsA', 'reedsB', 'stones', 'drift', 'stepStone', 'crowPerched', 'crowPerchedAir'])
    const ownCols = (f: Family, it: Item): CShape[] => {
      if (NONE.has(f)) return []
      const bx = boxes[f]
      const b = OFFSET.has(f) && bx ? instanceXZ(it, bx) : null
      return shapes.filter((sh) => !long(sh) && (hypot(sh.x - it.x, sh.z - it.z) < 0.3 || (b !== null && sh.x > b[0] && sh.x < b[2] && sh.z > b[1] && sh.z < b[3])))
    }
    const gone = new Set<Item>()

    // the field oak at θ 47.3 (any oak): to the nearest spot clear of the corridor where a great field oak could have
    // stood (a meadow, pasture or fallow field, off water, paths and the run, 6 m from other trees, 5 m from any
    // boundary, 3 m from anything with a collider), with its trunk; the ground clutter under its trunk goes
    const TALL = new Set<Family>(['oakA', 'oakB', 'oakC', 'appleA', 'appleB', 'appleC', 'willowA', 'willowB', 'birchA', 'birchB', 'holly', 'hazel'])
    const BOUND = new Set<Family>(['hedge', 'hedgeFar', 'wall', 'fence', 'gate', 'stile', 'hurdle'])
    const crowded = (x: number, z: number, self: Item) => {
      for (const f of FAMILIES) {
        const r = TALL.has(f) ? 6 : BOUND.has(f) ? 5 : PUT_COL[f] ? 3 : 0
        if (r) for (const o of items[f]) if (o !== self && hypot(o.x - x, o.z - z) < r) return true
      }
      return shapes.some((sh) => sh.kind !== 'box' && hypot(sh.x - x, sh.z - z) < sh.r + 3 && hypot(sh.x - self.x, sh.z - self.z) > 0.3)
    }
    for (const f of ['oakA', 'oakB', 'oakC'] as const)
      for (const it of items[f]) {
        if (clear(f, it)) continue
        const own = ownCols(f, it)
        const sink = gh(it.x, it.z) - it.y
        const [u0, v0] = uvOf(it.x, it.z)
        let to: Item | null = null
        for (let ring = 2; ring <= 30 && !to; ring++)
          for (let k = 0; k < 16 && !to; k++) {
            const a = (k / 16) * 2 * PI
            const u = u0 + cos(a) * ring, v = v0 + sin(a) * ring
            const fl = fieldAt(u, v)
            if (!fl || (fl.t !== 0 && fl.t !== 3 && fl.t !== 5) || !zoneOK(u, v, 3, { water: 4, path: 6 })) continue
            const [x, z] = at(u, v)
            if (pastRun(x, z) < RUN_SCATTER || crowded(x, z, it)) continue
            const cand: Item = { ...it, x, y: gh(x, z) - sink, z }
            if (clear(f, cand)) to = cand
          }
        if (!to) {
          gone.add(it)
          continue
        }
        for (const sh of own) {
          sh.x += to.x - it.x
          sh.y += to.y - it.y
          sh.z += to.z - it.z
        }
        occupy(to.x, to.z, 5)
        for (const f2 of ['tuft', 'stones', 'drift', 'reedsA', 'reedsB'] as const) for (const o of items[f2]) if (hypot(o.x - to.x, o.z - to.z) < 1.8) gone.add(o)
        it.x = to.x
        it.y = to.y
        it.z = to.z
      }

    // the orchard's four hives stood past its last row, by the line: all four move to its inner margin, facing the trees
    {
      const inOrchard = (it: Item) => {
        const [u, v] = uvOf(it.x, it.z)
        return u > ORCHARD.u1 - 4 && u < ORCHARD.u1 + 2 && v > ORCHARD.v0 - 2 && v < ORCHARD.v1 + 2
      }
      const hives = items.beehive.filter(inOrchard)
      if (hives.some((it) => !clear('beehive', it))) {
        for (const it of hives) gone.add(it)
        const u = ORCHARD.u0 + 1.2
        let v = 45
        for (let k = 0; k < hives.length; k++, v += 4.6) {
          while (v < ORCHARD.v1 && !free(u, v, 0.8)) v += 0.4
          put('beehive', u, v, yawZ(1, 0), { sink: 0.06, occ: 0.8 })
        }
      }
    }

    // where the corridor gaps the field boundaries at θ 49–52, a cut end becomes a field gate (train.md §4.8) if the
    // boundary goes on past it: out from the gap, the run's first drawn segment where a gate and its leaf's collider
    // keep clear is replaced by one when 2 or more kept segments stay beyond it, and the segments between it and the
    // gap go too. With fewer beyond it, the stub goes whole and gets no gate: a gate standing alone in the field reads
    // as a mistake. (Where no gate fits at all, the stretch stays as it is, cut at the corridor.)
    const gateBox = boxes.gate
    for (const run of runs) {
      if (run.fam === 'hedgeFar' || !gateBox) continue
      // the run every 0.5 m (world x, z and arc length), to put its drawn segments (centred on it) in order
      const P: { x: number; z: number; s: number }[] = []
      let s0 = 0
      for (let q = 0; q < run.pts.length - 1; q++) {
        const [ua, va] = run.pts[q], [ub, vb] = run.pts[q + 1]
        const L = hypot(ub - ua, vb - va), n = max(1, Math.ceil(L / 0.5))
        for (let k = 0; k <= n; k++) {
          const [x, z] = at(ua + ((ub - ua) * k) / n, va + ((vb - va) * k) / n)
          P.push({ x, z, s: s0 + (L * k) / n })
        }
        s0 += L
      }
      const arcOf = (x: number, z: number) => {
        let best = 0.5, s = -1
        for (const p of P) {
          const dd = hypot(p.x - x, p.z - z)
          if (dd < best) {
            best = dd
            s = p.s
          }
        }
        return s
      }
      const segs = items[run.fam].map((it) => ({ it, s: arcOf(it.x, it.z) })).filter((e) => e.s >= 0).sort((a, b) => a.s - b.s)
      const cut = segs.map((e) => gone.has(e.it) || !clear(run.fam, e.it))
      if (!segs.some((e, k) => cut[k] && thetaOf(e.it.x, e.it.z) > 49 && thetaOf(e.it.x, e.it.z) < 52)) continue
      for (let a = 0; a < segs.length; a++) {
        if (!cut[a] || (a > 0 && cut[a - 1])) continue
        let b = a
        while (b + 1 < segs.length && cut[b + 1]) b++
        // the gap is segs[a..b]: walk out from each end over kept segments
        for (const [from, dir] of [[a - 1, -1], [b + 1, 1]] as const) {
          if (from < 0 || from >= segs.length) continue
          // the kept stretch out from this end of the gap: segs[from] … segs[end]
          let end = from
          while (end + dir >= 0 && end + dir < segs.length && !cut[end + dir]) end += dir
          for (let k = from; k !== end + dir; k += dir) {
            const e = segs[k], yaw = e.it.ry ?? 0
            const g = item(e.it.x, e.it.z, yaw, { sink: 0.08 })
            if (!instanceClear(g, gateBox) || !colsFor('gate', g.x, g.y, g.z, yaw, 1).every((sh) => shapeClear(sh))) continue
            if (abs(end - k) >= 2) {
              for (let q = from; q !== k + dir; q += dir) gone.add(segs[q].it)
              const [u, v] = uvOf(e.it.x, e.it.z)
              put('gate', u, v, yaw, { sink: 0.08 })
            } else for (let q = from; q !== end + dir; q += dir) gone.add(segs[q].it)
            break
          }
        }
        a = b
      }
    }

    // everything else in the corridor goes, with the colliders it owns. A boundary's run boxes follow its drawn
    // segments: they stay off every segment that went (its length along the run, end to end), and out of the corridor.
    const goneCols = new Set<CShape>()
    const goneSegs: [number, number, number, number][] = []
    for (const f of FAMILIES)
      items[f] = items[f].filter((it) => {
        if (!gone.has(it) && clear(f, it)) return true
        for (const sh of ownCols(f, it)) goneCols.add(sh)
        const bx = boxes[f]
        if (bx && (f === 'hedge' || f === 'hedgeFar' || f === 'wall' || f === 'fence')) {
          const hl = max(0, bx.max.x * (it.sx ?? it.s ?? 1) - 0.1), c = cos(it.ry ?? 0) * hl, sn = sin(it.ry ?? 0) * hl
          goneSegs.push([it.x - c, it.z + sn, it.x + c, it.z - sn])
        }
        return false
      })
    // …but a kept segment's collider runs to its own drawn ends (min.x to max.x along its yaw), or the slack round a
    // gone neighbour's end would cut it back and leave the cut end of a hedge or wall to walk through
    const keptSegs: [number, number, number, number][] = []
    for (const f of ['hedge', 'hedgeFar', 'wall', 'fence'] as const) {
      const bx = boxes[f]
      if (bx)
        for (const it of items[f]) {
          const sc = it.sx ?? it.s ?? 1, c = cos(it.ry ?? 0) * sc, sn = sin(it.ry ?? 0) * sc
          keptSegs.push([it.x + c * bx.min.x, it.z - sn * bx.min.x, it.x + c * bx.max.x, it.z - sn * bx.max.x])
        }
    }
    // within 0.45 m of a segment: round its ends (a gone one's slack), or only alongside it, 8 cm past its drawn ends
    // for the angle between a segment and its run's box (a kept one: so a collider stops at its tip, not up to 0.45 m
    // past it: review of review-fixes-2)
    const onSeg = (segs: [number, number, number, number][], x: number, z: number, ends: boolean) =>
      segs.some(([x0, z0, x1, z1]) => {
        const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1
        const u = ((x - x0) * dx + (z - z0) * dz) / l2, e = 0.08 / Math.sqrt(l2)
        if (!ends && (u < -e || u > 1 + e)) return false
        const t = Math.min(1, Math.max(0, u))
        return hypot(x0 + dx * t - x, z0 + dz * t - z) < 0.45
      })
    shapes = cutShapes(
      shapes.filter((sh) => !goneCols.has(sh)),
      goneSegs.length ? (x, z) => onSeg(goneSegs, x, z, true) && !onSeg(keptSegs, x, z, false) : undefined,
    )
    crit.sheep = crit.sheep.filter((c) => railClear(c.x, c.z, 1.2))
  }

  let total = 0
  for (const f of FAMILIES) total += items[f].length
  return {
    items, shapes, marks, cottages, benches, crit, ice, ruts, stoneBridge, coveredBridge: { len: COVERED_BRIDGE.len, drop: cbDrop },
    plankBridge: { len: PLANK_BRIDGE.len, drop: pbDrop },
    stats: { groundCalls: ghCalls, items: total },
  }
}

// ---------------------------------------------------------------------------------------------------------
// Ice heights

/** Bed height and half-width of a water polyline at the nearest point to (u, v). */
function nearestOn(pts: readonly WPt[], u: number, v: number) {
  let best = 1e9, bed = 0, hw = 0, t0 = 0, seg = 0
  for (let q = 0; q < pts.length - 1; q++) {
    const [ua, va, hwa, ba] = pts[q], [ub, vb, hwb, bb] = pts[q + 1]
    const du = ub - ua, dv = vb - va
    let t = ((u - ua) * du + (v - va) * dv) / (du * du + dv * dv)
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const eu = ua + du * t - u, ev = va + dv * t - v
    const d2 = eu * eu + ev * ev
    if (d2 < best) {
      best = d2
      bed = ba + (bb - ba) * t
      hw = hwa + (hwb - hwa) * t
      t0 = t
      seg = q
    }
  }
  return { d: sqrt(best), bed, hw, t: t0, seg }
}
/** Height of the frozen surface of the brook at (u, v) (absolute; flat across the channel). */
function BROOK_ICE(u: number, v: number) {
  return nearestOn(BROOK, u, v).bed + ICE_LIFT
}
function riverIceAt(u: number, v: number) {
  return nearestOn(RIVER, u, v).bed + ICE_LIFT
}

/** Ribbon geometry along a water polyline: 6 vertices across, flat across at bed + ICE_LIFT, lifted onto the mesh where the
 *  4 m ground grid bridges over a narrow channel. */
function ribbon(pts: readonly WPt[], step: number, extra: number, maxR: number, out: { pos: number[]; col: number[]; idx: number[] }, skip?: (u: number, v: number) => boolean) {
  const dense: [number, number, number, number][] = []
  for (let q = 0; q < pts.length - 1; q++) {
    const [ua, va, hwa, ba] = pts[q], [ub, vb, hwb, bb] = pts[q + 1]
    const n = max(1, Math.ceil(hypot(ub - ua, vb - va) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      dense.push([ua + (ub - ua) * t, va + (vb - va) * t, hwa + (hwb - hwa) * t, ba + (bb - ba) * t])
    }
  }
  dense.push([...pts[pts.length - 1]] as [number, number, number, number])
  const across = [-1, -0.62, -0.25, 0.25, 0.62, 1]
  const cIce = new THREE.Color('#a8cfdc'), cEdge = new THREE.Color('#dfeef2'), cDeep = new THREE.Color('#86b4c6'), c = new THREE.Color()
  let prevOk = false
  const ring: number[] = [], ringUV: number[] = []
  for (let i = 0; i < dense.length; i++) {
    const [u, v, hw, bed] = dense[i]
    const ok = hypot(u, v) < maxR && !(skip && skip(u, v))
    const [pu, pv] = dense[max(0, i - 1)], [nu, nv] = dense[min(dense.length - 1, i + 1)]
    let du = nu - pu, dv = nv - pv
    const l = hypot(du, dv) || 1
    du /= l
    dv /= l
    ring.length = 0
    ringUV.length = 0
    for (const a of across) {
      const w = a * (hw + (abs(a) === 1 ? extra : 0))
      const uu = u - dv * w, vv = v + du * w
      ring.push(...XZ(uu, vv))
      ringUV.push(uu, vv)
    }
    // (the brook runs on through the railway's corridor at θ 55.1, under the rail's arch, its bed kept: train.md §4.5)
    const base = out.pos.length / 3
    const y0 = bed + ICE_LIFT
    for (let q = 0; q < across.length; q++) {
      const a = across[q]
      const uu = ringUV[2 * q], vv = ringUV[2 * q + 1]
      const x = ring[2 * q], z = ring[2 * q + 1]
      let y = y0
      if (abs(a) < 0.7) y = max(y0, meshH(x, z) + 0.035)
      out.pos.push(x, y, z)
      const n = vnoise(uu * 0.18, vv * 0.18)
      c.copy(cIce).lerp(cDeep, max(0, 0.6 - abs(a)) * (0.5 + 0.5 * n)).lerp(cEdge, abs(a) > 0.9 ? 0.75 : abs(a) > 0.5 ? 0.22 + 0.2 * n : 0.08 * n)
      out.col.push(c.r, c.g, c.b)
    }
    if (i > 0 && ok && prevOk) {
      const a0 = base - 6
      for (let k = 0; k < 5; k++) out.idx.push(a0 + k, a0 + k + 1, base + k, a0 + k + 1, base + k + 1, base + k)
    }
    prevOk = ok
  }
}

function buildIce() {
  const out = { pos: [] as number[], col: [] as number[], idx: [] as number[] }
  ribbon(RIVER, 2.5, 1.1, 905, out)
  ribbon(BROOK, 1.8, 0.7, 600, out, (u, v) => hypot(u - POI.u, v - POI.v) < 41)
  // the mill pond: a flat disc out past its edge into the banks (the bank hides the rim), tight to the edge on the pad
  const disc = (cx: (th: number, f: number) => [number, number], y: number, rings: number, seg: number, colFn: (f: number, th: number) => THREE.Color) => {
    const base = out.pos.length / 3
    const [x0, z0] = XZ(...cx(0, 0))
    out.pos.push(x0, y, z0)
    const c0 = colFn(0, 0)
    out.col.push(c0.r, c0.g, c0.b)
    for (let k = 1; k <= rings; k++)
      for (let i = 0; i < seg; i++) {
        const th = (i / seg) * PI * 2
        const [x, z] = XZ(...cx(th, k / rings))
        out.pos.push(x, y, z)
        const c = colFn(k / rings, th)
        out.col.push(c.r, c.g, c.b)
      }
    for (let i = 0; i < seg; i++) out.idx.push(base, base + 1 + ((i + 1) % seg), base + 1 + i)
    for (let k = 1; k < rings; k++) {
      const a0 = base + 1 + (k - 1) * seg, a1 = base + 1 + k * seg
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg
        out.idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
      }
    }
  }
  const cI = new THREE.Color('#a8cfdc'), cE = new THREE.Color('#dcecf1'), cD = new THREE.Color('#8fbccd'), cc = new THREE.Color()
  disc(
    (th, f) => {
      const [eu, ev] = pondEdge(th, 0)
      const dPad = hypot(eu - POI.u, ev - POI.v)
      const out2 = 0.25 + 5.5 * Math.min(1, Math.max(0, (dPad - 44) / 8))
      const [u, v] = pondEdge(th, out2)
      return [POND.u + (u - POND.u) * f, POND.v + (v - POND.v) * f]
    },
    0.06, 7, 48,
    (f, th) => cc.copy(cD).lerp(cI, f).lerp(cE, f > 0.85 ? 0.6 : 0.12 * (1 + sin(th * 5))),
  )
  // the ducks' open water: darker, just above the ice, with a pale rim of thin ice
  disc((th, f) => [DUCKS.u + cos(th) * DUCKS.r * f * (1 + 0.12 * sin(th * 3)), DUCKS.v + sin(th) * DUCKS.r * f * (1 + 0.12 * sin(th * 3))], 0.072, 3, 24, (f) => cc.set(f > 0.95 ? '#cfe3ea' : '#3f6b7e'))
  // the little pool by the ring path
  disc((th, f) => [POOL.u + cos(th) * (POOL.r + 1.3) * f, POOL.v + sin(th) * (POOL.r + 1.3) * f], POOL.floor + ICE_LIFT, 4, 32, (f) => cc.copy(cD).lerp(cE, f * 0.7))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3))
  g.setIndex(out.idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** Two cart ruts along every lane, laid on the ground mesh (stopping at the covered bridge's deck). */
function buildRuts() {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const c = new THREE.Color()
  // the main walk from the clearing to the pad: a trodden band (±1.6 m, its edges eased into the snow) with two
  // wheel ruts at ±0.8 m, stopping either side of the stone bridge's deck
  {
    const band = new THREE.Color('#cdc2b3'), edge = new THREE.Color('#eeebe6'), rut = new THREE.Color('#a28f7b')
    const across: [number, THREE.Color][] = [
      [-2.1, edge], [-1.5, band], [-0.98, band], [-0.96, rut], [-0.64, rut], [-0.62, band], [0, band],
      [0.62, band], [0.64, rut], [0.96, rut], [0.98, band], [1.5, band], [2.1, edge],
    ]
    const nA = across.length
    let prev = -1
    for (let u = 104; u <= 285.6; u += 1.5) {
      const onDeck = u > 206.5 && u < 229.5
      if (onDeck) {
        prev = -1
        continue
      }
      const wob = 0.25 * sin(u * 0.07) + 0.12 * sin(u * 0.23 + 1.1)
      // it stops 6 m short of the railway's crossing (the survey reads every vertex, drawn or not), its last 4 m
      // eased into the snow
      const xz = across.flatMap(([v]) => XZ(u, v + wob))
      if (!pointsClear(xz)) {
        prev = -1
        continue
      }
      const fade = min(1, max(0, (corridorGap(xz) - 0.1) / 4))
      const base = pos.length / 3
      for (const [v, cc] of across) {
        const [x, z] = XZ(u, v + wob)
        pos.push(x, meshH(x, z) + 0.035, z)
        c.copy(cc).multiplyScalar(0.96 + 0.06 * hash01(floor(u * 1.3), floor((v + 3) * 4)))
        if (fade < 1) c.lerp(edge, 1 - fade)
        col.push(c.r, c.g, c.b)
      }
      if (prev >= 0) for (let k = 0; k < nA - 1; k++) idx.push(prev + k, prev + k + 1, base + k, prev + k + 1, base + k + 1, base + k)
      prev = base
    }
  }
  for (const lane of LANES) {
    const dense: [number, number][] = []
    for (let q = 0; q < lane.length - 1; q++) {
      const [ua, va] = lane[q], [ub, vb] = lane[q + 1]
      const n = max(1, Math.ceil(hypot(ub - ua, vb - va) / 2))
      for (let k = 0; k < n; k++) dense.push([ua + ((ub - ua) * k) / n, va + ((vb - va) * k) / n])
    }
    dense.push(lane[lane.length - 1])
    for (const side of [-0.78, 0.78]) {
      let prev = -1
      for (let i = 0; i < dense.length; i++) {
        const [u, v] = dense[i]
        const onBridge = hypot(u - COVERED_BRIDGE.u, v - COVERED_BRIDGE.v) < COVERED_BRIDGE.len / 2 + 0.5 || hypot(u - PLANK_BRIDGE.u, v - PLANK_BRIDGE.v) < PLANK_BRIDGE.len / 2 + 0.5
        const onPad = hypot(u - POI.u, v - POI.v) < 44
        // under the sled run's ribbon (it took the back lane's line) and its shoulders
        const [ru, rv] = XZ(u, v)
        const onRun = pastRun(ru, rv) < SHOULDER + 1.5
        const [pu, pv] = dense[max(0, i - 1)], [nu, nv] = dense[min(dense.length - 1, i + 1)]
        let du = nu - pu, dv = nv - pv
        const l = hypot(du, dv) || 1
        du /= l
        dv /= l
        const offLine = pointsClear([-0.24, 0.24].flatMap((w) => XZ(u - dv * (side + w), v + du * (side + w))))
        if (onBridge || onPad || onRun || !offLine) {
          prev = -1
          continue
        }
        const base = pos.length / 3
        for (const w of [-0.24, 0.24]) {
          const uu = u - dv * (side + w), vv = v + du * (side + w)
          const [x, z] = XZ(uu, vv)
          pos.push(x, meshH(x, z) + 0.04, z)
          c.set('#8a7460').multiplyScalar(0.9 + 0.2 * hash01(floor(uu * 2), floor(vv * 2)))
          col.push(c.r, c.g, c.b)
        }
        if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base)
        prev = base
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
