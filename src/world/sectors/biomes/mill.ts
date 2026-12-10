/**
 * Biome for the mill sector (2 o'clock): "Riverlands Farmstead", a pastoral river valley asleep under snow.
 *
 * A frozen river winds down out of a gap in the hills to the mill pond beside the POI; below the mill a brook
 * wanders off toward the clearing, under the spoke path's stone bridge, to a little pool by the ring path.
 * Around them: a patchwork of fields (stubble, plough, winter wheat, white meadow, pasture) on gentle terraces,
 * a windmill knoll, the farmstead's level yard, and rolling downs with strip lynchets climbing the hills.
 *
 * Everything is laid out in the sector frame: u = metres out along the centre line, v = metres across it
 * (+ = clockwise, toward 3 o'clock). The layout (water, lanes, fields, knolls) is exported so the sector
 * puts its props exactly where the terrain expects them.
 * Pure: imports only util, three types and lib/config (shape.ts imports this file).
 */
import type * as THREE from 'three'
import { type Biome, edgeHill, smoothstep } from './util'
import { COURSE_BOX, carveAtUV, inCorridor } from '../mill/run'

const { sin, sqrt, abs, min, max, floor } = Math
const DEG = Math.PI / 180
const A = Math.PI / 3 // the sector's centre line, clockwise from −Z
const SA = sin(A), CA = Math.cos(A)

/** World [x, z] of a point in the sector frame. */
export const uvToXZ = (u: number, v: number): [number, number] => [u * SA + v * CA, -u * CA + v * SA]
/** Sector frame [u, v] of a world point. */
export const xzToUV = (x: number, z: number): [number, number] => [x * SA - z * CA, x * CA + z * SA]

/** The soft drifts groundHeight adds under every biome (mirrors shape.ts), cancelled on ice and yards. */
const drift = (x: number, z: number) => 0.38 * sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * sin(x * 0.19 + z * 0.16) + 0.1 * sin(z * 0.43 - x * 0.31)

// ---------------------------------------------------------------------------------------------------------
// Cheap value noise (integer hash: no Math.sin per sample; the terrain runs ~10^6 times at load)

function hashi(x: number, z: number) {
  let h = (Math.imul(x | 0, 0x2c1b3c6d) + Math.imul(z | 0, 0x297a2d39)) | 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth value noise in [−1, 1]. */
export function vnoise(x: number, z: number) {
  const xi = floor(x), zi = floor(z)
  const xf = x - xi, zf = z - zi
  const a = hashi(xi, zi), b = hashi(xi + 1, zi), c = hashi(xi, zi + 1), d = hashi(xi + 1, zi + 1)
  const s = xf * xf * (3 - 2 * xf), t = zf * zf * (3 - 2 * zf)
  return (a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t) * 2 - 1
}
/** A stable random number in [0, 1) for a pair of integers. */
export const hash01 = (a: number, b: number) => hashi(a * 7 + 3, b * 13 + 5)

/** Terraces: flat treads at whole multiples of `step`, smooth risers half way between. */
export const terrace = (h: number, step: number) => {
  const q = h / step, n = floor(q)
  return step * (n + smoothstep(0.3, 0.7, q - n))
}

// ---------------------------------------------------------------------------------------------------------
// Water: the river (hills → mill pond) and the brook (mill → clearing), as polylines [u, v, bed half-width,
// bed height]. Bed heights are absolute; the frozen surface lies ICE_LIFT above the bed.

export type WPt = readonly [number, number, number, number]
export const ICE_LIFT = 0.12

export const RIVER: WPt[] = [
  [905, -120, 3.4, 44],
  [860, -110, 3.7, 35],
  [812, -100, 4.0, 26],
  [764, -91, 4.3, 18.5],
  [716, -83, 4.6, 12.5],
  [670, -77, 5.0, 8],
  [626, -71, 5.4, 4.9],
  [590, -66, 5.7, 3.3],
  [560, -61, 6.0, 2.5],
  [536, -52, 6.2, 2.0],
  [514, -47, 6.3, 1.6],
  [492, -52, 6.4, 1.25],
  [472, -60, 6.4, 0.95],
  [452, -59, 6.4, 0.7],
  [433, -50, 6.2, 0.45],
  [416, -42, 6.0, 0.25],
  [402, -37, 5.6, 0.06],
  [388, -32, 5.0, -0.12],
]
export const BROOK: WPt[] = [
  [302, -31, 1.9, -0.02],
  [291, -27, 2.0, -0.06],
  [279, -22, 2.1, -0.12],
  [266, -17.5, 2.2, -0.19],
  [252, -15, 2.2, -0.26],
  [240, -14, 2.3, -0.33],
  [231, -12, 2.3, -0.38],
  [224, -8, 2.4, -0.42],
  [220, -3.5, 2.4, -0.45],
  [218, 0, 2.4, -0.47],
  [216, 3.5, 2.4, -0.49],
  [211, 8, 2.4, -0.53],
  [200, 12, 2.4, -0.58],
  [186, 14.5, 2.4, -0.64],
  [172, 15.5, 2.4, -0.7],
  [158, 17.5, 2.4, -0.76],
  [146, 21, 2.4, -0.82],
  [134, 21, 2.4, -0.88],
  [124, 18, 2.4, -0.93],
  [116, 14, 2.4, -0.97],
]
/** The mill pond (an ellipse in u/v, its tree-side end on the POI pad) and the little pool by the clearing. */
export const POND = { u: 377, v: -27, au: 13.5, av: 21.5, floor: -0.22, bank: 9 }
export const POOL = { u: 111, v: 12, r: 7.5, floor: -1.05, bank: 5 }
/** The open (unfrozen) patch on the pond where the ducks paddle. */
export const DUCKS = { u: 384, v: -33, r: 4.2 }
/**
 * The stone bridge carrying the spoke path over the brook; the red covered bridge carrying the farm crossing
 * over the brook beside the path; the low plank bridge carrying the river lane over the river (out in the
 * sled run's strip, so nothing tall stands there).
 */
export const STONE_BRIDGE = { u: 218, half: 11 }
export const COVERED_BRIDGE = { u: 256, v: -15.7, len: 16 }
export const PLANK_BRIDGE = { u: 492, v: -52, len: 22 }

/** Farm lanes (trodden, rutted): polylines in u/v. */
export const LANES: [number, number][][] = [
  // farm lane: off the spoke path just short of the stone bridge, into the farmyard
  [[203, -2.5], [206, -10], [210, -17], [214, -24], [217, -29]],
  // the mill's back lane out to the windmill knoll (arriving at the door, which faces the tree)
  [[372, 5], [398, 7], [422, 12], [427, 28], [428, 46], [427.5, 64], [428.5, 82.5]],
  // the river lane: from the junction over the plank bridge to the sheep fold on the far bank
  [[422, 12], [440, 2], [458, -14], [474, -28], [486, -40], [492, -52], [498, -64], [502, -80], [506, -96]],
  // the orchard track
  [[256, 2.6], [259, 14], [262, 26]],
  // the farm crossing: from the farmyard over the covered bridge to the spoke path, opposite the orchard track
  [[240.5, -25.4], [248, -26], [254.33, -23.93], [256, -15.7], [257.67, -7.47], [258.2, -2.7]],
]

/** The river's centre (v) and its slope factor (cos of its angle to u) every 2 m of u, for cheap far distances. */
const RLUT0 = 380, RLUT_N = 270
const RLUT_V = new Float32Array(RLUT_N), RLUT_C = new Float32Array(RLUT_N)
for (let k = 0; k < RLUT_N; k++) {
  const u = RLUT0 + k * 2
  let j = RIVER.length - 2
  while (j > 0 && RIVER[j][0] < u) j--
  const a = RIVER[j + 1], b = RIVER[j] // a has the smaller u
  const t = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])))
  RLUT_V[k] = a[1] + (b[1] - a[1]) * t
  const sl = (b[1] - a[1]) / (b[0] - a[0])
  RLUT_C[k] = 1 / sqrt(1 + sl * sl)
}
/** Rough distance (m) from the river's centre line, valid far from it too (u ≥ 380). */
export function riverFar(u: number, v: number) {
  const f = (u - RLUT0) / 2
  const k = f < 0 ? 0 : f > RLUT_N - 1 ? RLUT_N - 1 : floor(f)
  return abs(v - RLUT_V[k]) * RLUT_C[k]
}

/** The river's bed height at radius-ish u (linear along the polyline by u). */
const RBED = new Float32Array(RLUT_N)
for (let k = 0; k < RLUT_N; k++) {
  const u = RLUT0 + k * 2
  let j = RIVER.length - 2
  while (j > 0 && RIVER[j][0] < u) j--
  const a = RIVER[j + 1], b = RIVER[j]
  const t = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])))
  RBED[k] = a[3] + (b[3] - a[3]) * t
}
function riverBedAt(u: number) {
  const f = (u - RLUT0) / 2
  return RBED[f < 0 ? 0 : f > RLUT_N - 1 ? RLUT_N - 1 : floor(f)]
}

// ---------------------------------------------------------------------------------------------------------
// A uniform grid over the water and lane segments, so a height/colour sample only tests what's near it.

const G_U0 = 60, G_V0 = -300, G_CELL = 16, G_NU = 56, G_NV = 38
const STRIDE = 10
const SEG: number[] = []
function addLine(pts: readonly (readonly number[])[], kind: number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    const du = b[0] - a[0], dv = b[1] - a[1]
    SEG.push(a[0], a[1], du, dv, du * du + dv * dv, a[2] ?? 1.6, (b[2] ?? 1.6) - (a[2] ?? 1.6), a[3] ?? 0, (b[3] ?? 0) - (a[3] ?? 0), kind)
  }
}
addLine(RIVER, 1)
addLine(BROOK, 2)
for (const l of LANES) addLine(l, 3)
const SEGS = new Float64Array(SEG)
const GRID: (Int16Array | null)[] = (() => {
  const lists: number[][] = Array.from({ length: G_NU * G_NV }, () => [])
  const n = SEGS.length / STRIDE
  for (let s = 0; s < n; s++) {
    const i = s * STRIDE
    const reach = SEGS[i + 9] === 3 ? 8 : 26
    const u0 = Math.min(SEGS[i], SEGS[i] + SEGS[i + 2]) - reach, u1 = Math.max(SEGS[i], SEGS[i] + SEGS[i + 2]) + reach
    const v0 = Math.min(SEGS[i + 1], SEGS[i + 1] + SEGS[i + 3]) - reach, v1 = Math.max(SEGS[i + 1], SEGS[i + 1] + SEGS[i + 3]) + reach
    for (let cu = Math.max(0, floor((u0 - G_U0) / G_CELL)); cu <= Math.min(G_NU - 1, floor((u1 - G_U0) / G_CELL)); cu++)
      for (let cv = Math.max(0, floor((v0 - G_V0) / G_CELL)); cv <= Math.min(G_NV - 1, floor((v1 - G_V0) / G_CELL)); cv++) lists[cu * G_NV + cv].push(s)
  }
  return lists.map((l) => (l.length ? Int16Array.from(l) : null))
})()

/** Scratch result of the last water() query (no allocation). */
const W = { d: 99, hw: 0, bed: 0, kind: 0, lane: 99 }
/** Nearest water centre line within ~26 m (distance, bed half-width, bed height, 1 river / 2 brook) and lane. */
export function water(u: number, v: number) {
  let best = 1e9, lane = 1e9
  W.kind = 0
  const cu = floor((u - G_U0) / G_CELL), cv = floor((v - G_V0) / G_CELL)
  const list = cu >= 0 && cu < G_NU && cv >= 0 && cv < G_NV ? GRID[cu * G_NV + cv] : null
  if (list) {
    for (let k = 0; k < list.length; k++) {
      const i = list[k] * STRIDE
      const du = SEGS[i + 2], dv = SEGS[i + 3]
      let t = ((u - SEGS[i]) * du + (v - SEGS[i + 1]) * dv) / SEGS[i + 4]
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const eu = SEGS[i] + du * t - u, ev = SEGS[i + 1] + dv * t - v
      const d2 = eu * eu + ev * ev
      if (SEGS[i + 9] === 3) {
        if (d2 < lane) lane = d2
      } else if (d2 < best) {
        best = d2
        W.hw = SEGS[i + 5] + SEGS[i + 6] * t
        W.bed = SEGS[i + 7] + SEGS[i + 8] * t
        W.kind = SEGS[i + 9]
      }
    }
  }
  W.d = W.kind ? sqrt(best) : 99
  W.lane = lane < 1e8 ? sqrt(lane) : 99
  return W
}

/** Approximate signed distance (m) to the pond's edge (negative on the ice). */
export function pondDist(u: number, v: number) {
  const du = u - POND.u, dv = v - POND.v
  const nu = du / POND.au, nv = dv / POND.av
  const q = sqrt(nu * nu + nv * nv)
  if (q < 1e-4) return -POND.au
  const wob = 1 + 0.06 * sin(Math.atan2(nv, nu) * 3 + 1.1)
  const ga = nu / POND.au, gb = nv / POND.av
  return ((q - wob) * q) / sqrt(ga * ga + gb * gb)
}
/** The pond edge at angle th (radians, in the u/v ellipse frame), pushed `out` metres outward. */
export function pondEdge(th: number, out = 0): [number, number] {
  const wob = 1 + 0.06 * sin(th * 3 + 1.1)
  return [POND.u + Math.cos(th) * (POND.au * wob + out), POND.v + sin(th) * (POND.av * wob + out)]
}

// ---------------------------------------------------------------------------------------------------------
// Fields: rows across the sector (wobbly lines of constant u), each split into fields across v. The spoke
// path is always a field edge (walls flank the lane). Types: 0 meadow, 1 stubble, 2 plough, 3 pasture,
// 4 winter wheat, 5 fallow.

export const ROWS = [104, 152, 200, 248, 296, 344, 392, 440, 488, 536, 590, 648, 712, 782, 872]
export const rowWob = (i: number, v: number) => 3.2 * sin(v * 0.041 + i * 2.13)
export const colSpan = (i: number) => 25 + 0.12 * ((ROWS[i] + ROWS[min(i + 1, ROWS.length - 1)]) / 2 - 104)
export const colShift = (i: number) => (i < 4 ? 4.6 : hash01(i, 77) * colSpan(i))
export const colWob = (i: number, u: number) => 2.6 * sin(u * 0.047 + i * 1.37)
/** Row index of a point (−1 on the clearing side of the first row). */
export function fieldRow(u: number, v: number) {
  let i = -1
  while (i < ROWS.length - 1 && u >= ROWS[i + 1]) i++
  // the wobble moves a boundary by ≤ 3.2 m: settle against the two nearest
  if (i < ROWS.length - 1 && u >= ROWS[i + 1] + rowWob(i + 1, v)) return i + 1
  if (i >= 0 && u < ROWS[i] + rowWob(i, v)) return i - 1
  return i
}
/** Column index of a point in row i (the path splits the inner rows: columns ≥ 0 are on the + side). */
export function fieldCol(i: number, u: number, v: number) {
  const s = colSpan(i)
  if (i < 4) return v >= 0 ? floor(max(0, v - colShift(i) + colWob(i, u)) / s) : -1 - floor(max(0, -v - colShift(i) - colWob(i, u)) / s)
  return floor((v - colShift(i) + colWob(i, u)) / s)
}
const TYPE_TABLE = [0, 1, 2, 1, 0, 2, 4, 1, 3, 0, 5, 2, 1, 4, 0, 3]
/** The crop in field (row, col). */
let SC_FIELD: [number, number] | null = null
export const fieldType = (i: number, c: number) => {
  if (!SC_FIELD) {
    const si = fieldRow(SCARECROW.u, SCARECROW.v)
    SC_FIELD = [si, si < 0 ? -99 : fieldCol(si, SCARECROW.u, SCARECROW.v)]
  }
  if (i === SC_FIELD[0] && c === SC_FIELD[1]) return 1 // the scarecrow keeps watch over a stubble field
  return TYPE_TABLE[floor(hash01(i * 31 + 7, c * 17 + 11) * TYPE_TABLE.length)]
}
/** Furrow direction of a field: 0 along u, 1 along v, 2/3 diagonals. */
export const fieldDir = (i: number, c: number) => floor(hash01(i * 13 + 2, c * 29 + 5) * 4)

// ---------------------------------------------------------------------------------------------------------
// Features the terrain makes room for

/** Knolls: the windmill's (flat-topped), the old oak's, and two low barrows. */
export const KNOLLS = [
  { u: 436, v: 86, h: 6.4, R: 34, top: 1.16 },
  { u: 152, v: -35, h: 2.8, R: 26, top: 1 },
  { u: 528, v: 22, h: 3.2, R: 38, top: 1 },
  { u: 300, v: 60, h: 2.0, R: 24, top: 1 },
]
/** Out past 9.5° off the centre line, sails and all, so the sled run behind the house has a clear strip. */
export const WINDMILL = { u: 436, v: 86 }
/** The ski-side rising ground's height at the windmill, held level across its knoll top. */
const WM_RISE = 4.5 * smoothstep(8, 15, Math.atan2(WINDMILL.v, WINDMILL.u) / DEG) * smoothstep(350, 470, WINDMILL.u)
/** The farmstead's level yard. */
export const FARM = { u: 228, v: -33, flat: 24, blend: 12, level: 0.32 }
/** The orchard (a grid of apple trees on a gentle slope, walled). */
export const ORCHARD = { u0: 246, u1: 292, v0: 32, v1: 60 }
/** The scarecrow's stubble field. */
export const SCARECROW = { u: 210, v: 31 }
/** The Mill POI centre in the sector frame, its flat pad and the blend. */
export const POI = { u: 330, v: 0, flat: 44, blend: 22 }
/**
 * The downs' buildings, all out of the sled strip (|off| > 10° with their footprints) and inside 11.2°, past
 * which the neighbours' land blends in: the hamlet strung up the far side of the river gap (its street climbing
 * the valley side), the field barns up the ski side, the second windmill between them. [u, v, ...]
 */
export const DOWNS = {
  church: [669.12, -131.89] as const,
  cottages: [[618, -122.37, 0.2], [643.36, -117.5, -0.6], [700.31, -128.54, 0.9], [723.95, -143.35, -0.3], [594.06, -109.23, 1.4], [751.33, -138.58, 2.4]] as const,
  windmill2: [662, 124] as const,
  barns: [[605, 110.5], [722.9, 132.7], [798.9, 145.2]] as const,
}
/** Level platforms cut into the downs under each of those buildings: [u, v, radius, level (filled in below)]. */
const PLATS: [number, number, number, number][] = [
  [DOWNS.church[0], DOWNS.church[1], 9, 0],
  ...DOWNS.cottages.map(([u, v]): [number, number, number, number] => [u, v, 6, 0]),
  [DOWNS.windmill2[0], DOWNS.windmill2[1], 6, 0],
  ...DOWNS.barns.map(([u, v]): [number, number, number, number] => [u, v, 7, 0]),
]
let platsReady = false

// ---------------------------------------------------------------------------------------------------------
// The shape, plus what the colour needs, in a scratch record

const S = { h: 0, u: 0, v: 0, wd: 99, wkind: 0, whw: 0, bank: 0, pond: 99, pool: 99, lane: 99, farm: 0, knoll: 0, hill: 0, run: 0 }
const RC = { h: 0, w: 0 }

function shape(x: number, z: number, r: number, off: number) {
  const o2 = off * off
  const u = r * (1 - o2 * (0.5 - o2 * (1 / 24 - o2 / 720)))
  const v = r * off * (1 - o2 * (1 / 6 - o2 * (1 / 120 - o2 / 5040)))
  S.u = u
  S.v = v

  // fields: a gentle rise toward the hills, the valley sides climbing away from the river, soft swells
  const rise = 0.011 * max(0, u - 190)
  const nz = vnoise(u * 0.021 + 3.3, v * 0.021 - 7.1)
  let h = rise + 0.5 * nz
  if (u > 330) h += 0.03 * min(riverFar(u, v), 110) * smoothstep(330, 420, u)
  // rising ground toward the ski slopes (outer half, clockwise border)
  const offDeg = off / DEG
  let rg = offDeg > 8 ? 4.5 * smoothstep(8, 15, offDeg) * smoothstep(350, 470, u) : 0
  const wdu = u - WINDMILL.u, wdv = v - WINDMILL.v, wd2 = wdu * wdu + wdv * wdv
  if (wd2 < 576) rg += (WM_RISE - rg) * (1 - smoothstep(11, 24, sqrt(wd2)))
  h += rg
  h = terrace(h, 1.15)
  // keep the POI's surroundings low (|h| ≤ ~3.5 m within 90 m) so it reads and is approachable from every side
  const pu0 = u - POI.u, pdist = sqrt(pu0 * pu0 + v * v)
  if (pdist < 150 && h > 1.8) {
    const capped = 1.8 + 1.3 * Math.tanh((h - 1.8) / 1.3)
    h = capped + (h - capped) * smoothstep(88, 150, pdist)
  }

  // knolls (bumps with a flattened top)
  let kn = 0
  for (let i = 0; i < KNOLLS.length; i++) {
    const k = KNOLLS[i]
    const du = u - k.u, dv = v - k.v
    const d2 = du * du + dv * dv
    if (d2 >= k.R * k.R) continue
    const t = 1 - d2 / (k.R * k.R)
    const b = min(1, k.top * t * t)
    h += k.h * b
    kn = max(kn, b)
  }
  S.knoll = kn
  // keep the spoke-path corridor smooth
  if (u < 324) {
    const c = smoothstep(3.5, 13, abs(v))
    h = h * c + (1 - c) * rise
  }

  // the farmstead's level yard
  const fdu = u - FARM.u, fdv = v - FARM.v
  const fd = sqrt(fdu * fdu + fdv * fdv)
  S.farm = 0
  if (fd < FARM.flat + FARM.blend) {
    const k = 1 - smoothstep(FARM.flat, FARM.flat + FARM.blend, fd)
    h += (FARM.level - drift(x, z) - h) * k
    S.farm = k
  }

  // backdrop: rolling downs with strip lynchets, opened by the river's gap. Final height = (h + drift) + edge
  // hill, so the downs are written as their difference from the shared edge hill.
  let eh = 0
  S.hill = 0
  if (r > 540) {
    eh = edgeHill(x, z, r)
    const peak = edgeHill(x, z, 2000)
    const t = min(1, max(0, (r - 548) / 312))
    const g = 0.5 * t + 0.5 * t * t * (3 - 2 * t)
    let H = peak * g * (0.9 + 0.1 * nz) + 9 * vnoise(u * 0.012 + 1.7, v * 0.012) * smoothstep(560, 650, r)
    H = H * 0.35 + terrace(H, 3.4) * 0.65
    H += (eh - H) * smoothstep(835, 878, r)
    let F = h + H
    if (u > 545) {
      const rd = riverFar(u, v)
      const gw = 14 + 0.3 * max(0, u - 552)
      const gap = (1 - smoothstep(10, 10 + gw, rd)) * smoothstep(545, 600, u) * (1 - smoothstep(852, 880, r))
      if (gap > 0) {
        F += (riverBedAt(u) + 1.2 + 0.1 * max(0, rd - 6) - F) * gap
      }
    }
    const m = smoothstep(520, 560, u)
    h += (F - h - eh) * m
    S.hill = smoothstep(552, 600, r)
    // level platforms under the downs' buildings (their levels are the natural ground at each centre)
    if (platsReady && r > 590)
      for (let i = 0; i < PLATS.length; i++) {
        const p = PLATS[i]
        const du = u - p[0], dv = v - p[1], d2 = du * du + dv * dv, R1 = p[2] + 9
        if (d2 >= R1 * R1) continue
        const k = 1 - smoothstep(p[2], R1, sqrt(d2))
        h += (p[3] - drift(x, z) - eh - h) * k
      }
  }

  // water: carve the river and brook beds (absolute heights, drift and edge hill cancelled), banks ≤ ~23°
  const hDry = h
  const w = water(u, v)
  S.wd = w.d
  S.wkind = w.kind
  S.whw = w.hw
  S.bank = 0
  if (w.kind && w.d < w.hw + 16) {
    const dr = drift(x, z)
    const nearPath = w.kind === 2 && abs(v) < 13 && u > 198 && u < 236 ? 1 : 0
    const tanMax = nearPath ? 0.16 : w.kind === 1 ? 0.4 : 0.34
    const bw = min(16, max(3.2, (1.6 * max(0, h + dr + eh - w.bed)) / tanMax))
    if (w.d < w.hw + bw) {
      const k = 1 - smoothstep(w.hw, w.hw + bw, w.d)
      h += (w.bed - dr - eh - h) * k
      S.bank = k
    }
  }
  // the mill pond and the little pool
  const pd = pondDist(u, v)
  S.pond = pd
  if (pd < 18) {
    const dr = drift(x, z)
    const pb = min(18, max(POND.bank, (1.6 * max(0, h + dr - POND.floor)) / 0.38))
    if (pd < pb) {
      const k = 1 - smoothstep(0, pb, pd)
      h += (POND.floor - dr - h) * k
      S.bank = max(S.bank, k)
    }
  }
  const pdu = u - POOL.u, pdv = v - POOL.v
  const pl = sqrt(pdu * pdu + pdv * pdv) - POOL.r
  S.pool = pl
  if (pl < POOL.bank) {
    const k = 1 - smoothstep(0, POOL.bank, pl)
    h += (POOL.floor - drift(x, z) - h) * k
    S.bank = max(S.bank, k)
  }
  // the sled run (sled.md §4.4): the corridor carved to the run's surface, drift and edge hill cancelled, so the ground
  // is exactly run.ts's surface less the ribbon's lift; where the water carves, the run never raises the ground
  S.run = 0
  if (u > COURSE_BOX.u0 && u < COURSE_BOX.u1 && v > COURSE_BOX.v0 && v < COURSE_BOX.v1 && carveAtUV(u, v, RC)) {
    const hc = hDry + (RC.h - drift(x, z) - edgeHill(x, z, r) - hDry) * RC.w
    h = S.bank > 0 ? min(h, hc) : hc
    S.run = RC.w
  }
  S.lane = w.lane
  S.h = h
  return S
}

// ---------------------------------------------------------------------------------------------------------
// Colour

const mix = (o: THREE.Color, r: number, g: number, b: number, t: number) => {
  o.r += (r - o.r) * t
  o.g += (g - o.g) * t
  o.b += (b - o.b) * t
}
/** An sRGB hex colour as linear RGB (ground vertex colours are linear). */
const lin = (h: number): [number, number, number] => {
  const f = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return [f(((h >> 16) & 255) / 255), f(((h >> 8) & 255) / 255), f((h & 255) / 255)]
}
const mixc = (o: THREE.Color, c: readonly number[], t: number) => mix(o, c[0], c[1], c[2], t)
const C = {
  stubble: lin(0xd2ae6c),
  plough: lin(0x8a6a54),
  pasture: lin(0xd2d6bd),
  wheat: lin(0xa9bb86),
  fallow: lin(0xc4ae8c),
  orchard: lin(0xdcd8bf),
  yard: lin(0xc4b39c),
  pad: lin(0xe2d8c8),
  lane: lin(0xab967c),
  bank: lin(0x9a9384),
  reed: lin(0xcfb27a),
  ice: lin(0xb4d6e2),
  marsh: lin(0xcdb98e),
  hollow: lin(0xdfe6f2),
  ski: lin(0xf6f8fc),
  downs: lin(0xf0f1f4),
}

function color(x: number, z: number, r: number, off: number, out: THREE.Color) {
  const s = shape(x, z, r, off)
  const u = s.u, v = s.v
  const n1 = vnoise(u * 0.06 + 11.2, v * 0.06 - 4.4)
  const n2 = vnoise(u * 0.17 - 2.1, v * 0.17 + 8.3)
  // warm snow, faintly cooler in the hollows
  out.setRGB(0.962 + 0.012 * n1, 0.952 + 0.01 * n1, 0.93 + 0.012 * n1)
  if (s.h < 0.2) mixc(out, C.hollow, smoothstep(0.2, -1, s.h) * 0.35)

  const pu = u - POI.u
  const poiD = sqrt(pu * pu + v * v)
  const onPad = poiD < POI.flat + 6
  // the patchwork of fields (in the play area and up the downs), each tinted to its headland margins
  if (!onPad && s.farm < 0.5 && r > 104) {
    const row = fieldRow(u, v)
    if (row >= 0) {
      const col = fieldCol(row, u, v)
      const ty = row < 4 && abs(v) < 4.6 ? -1 : fieldType(row, col)
      if (ty > 0) {
        // distance to the field's edges (row lines and column lines), for a pale headland round each field
        const lo = ROWS[row] + rowWob(row, v), hi = ROWS[min(row + 1, ROWS.length - 1)] + rowWob(min(row + 1, ROWS.length - 1), v)
        const sp = colSpan(row)
        let q = row < 4 ? abs(v) - colShift(row) + (v >= 0 ? colWob(row, u) : -colWob(row, u)) : v - colShift(row) + colWob(row, u)
        q = q - floor(q / sp) * sp
        const edge = min(u - lo, hi - u, q, sp - q)
        const k = (0.8 + 0.2 * n1) * (1 - s.bank) * (1 - s.farm) * smoothstep(1.5, 6, edge)
        if (ty === 1) mixc(out, C.stubble, 0.62 * k) // stubble gold
        else if (ty === 2) mixc(out, C.plough, 0.55 * k) // ploughed earth
        else if (ty === 3) mixc(out, C.pasture, 0.5 * k) // trampled pasture
        else if (ty === 4) mixc(out, C.wheat, 0.55 * k) // winter wheat
        else if (ty === 5) mixc(out, C.fallow, 0.55 * k * smoothstep(-0.5, 0.4, n2)) // fallow, weedy patches
      }
    }
  }
  // the orchard's grass
  if (u > ORCHARD.u0 - 4 && u < ORCHARD.u1 + 4 && v > ORCHARD.v0 - 4 && v < ORCHARD.v1 + 4) mixc(out, C.orchard, 0.45)
  // the farmyard: trodden snow and straw
  if (s.farm > 0) mixc(out, C.yard, s.farm * 0.6 * (0.8 + 0.2 * n2))
  // the POI pad: warm trodden snow toward its middle
  if (onPad) mixc(out, C.pad, (1 - smoothstep(10, POI.flat, poiD)) * 0.4)
  // lanes: trodden earthy bands
  if (s.lane < 4.5) mixc(out, C.lane, (1 - smoothstep(1.2, 4.5, s.lane)) * 0.6)
  // river and brook banks: damp dark ground, gold reed beds; ice-blue beds
  if (s.wkind) {
    if (s.wd < s.whw) mixc(out, C.ice, 0.75)
    else if (s.bank > 0.02) {
      mixc(out, C.bank, s.bank * 0.55)
      mixc(out, C.reed, smoothstep(0.1, 0.5, s.bank) * smoothstep(-0.3, 0.5, n2 + 0.3 * n1) * 0.5)
    }
  }
  if (s.pond < POND.bank) {
    if (s.pond < 0) mixc(out, C.ice, 0.75)
    else mixc(out, C.bank, (1 - smoothstep(0, POND.bank, s.pond)) * 0.5)
  }
  if (s.pool < POOL.bank) mixc(out, C.bank, (1 - smoothstep(0, POOL.bank, s.pool)) * 0.5)
  // toward the lake: marshy gold reed ground along the border; toward the ski slopes: whiter, cleaner snow
  const offDeg = off / DEG
  if (offDeg < -10 && r < 560) mixc(out, C.marsh, smoothstep(-10, -15, offDeg) * smoothstep(-0.3, 0.5, n2 + 0.3) * 0.5)
  if (offDeg > 10) mixc(out, C.ski, smoothstep(10, 15, offDeg) * 0.5)
  // the downs: softer, brighter snow on the high ground
  if (s.hill > 0) mixc(out, C.downs, s.hill * 0.25 * smoothstep(0, 0.8, n1))
}

// ---------------------------------------------------------------------------------------------------------
// Forest densities: copses only (the farm country is open), a fir glade toward the ski slopes, and woods
// on the upper downs.

function downsClear(u: number, v: number) {
  for (let i = 0; i < PLATS.length; i++) {
    const p = PLATS[i], R = p[2] + 10
    if ((u - p[0]) ** 2 + (v - p[1]) ** 2 < R * R) return true
  }
  return false
}

function pines(x: number, z: number, r: number, off: number) {
  const s = shape(x, z, r, off)
  if (s.wkind && s.wd < s.whw + 14) return 0
  if (s.pond < 16 || s.pool < 8 || s.lane < 7 || s.farm > 0) return 0
  const u = s.u, v = s.v
  if (u > ORCHARD.u0 - 10 && u < ORCHARD.u1 + 10 && v > ORCHARD.v0 - 10 && v < ORCHARD.v1 + 10) return 0
  if (s.knoll > 0.25) return 0
  const offDeg = off / DEG
  // the farm country is open: a few tight copses, a fir glade where the fields give way to the ski slopes
  const copse = smoothstep(0.6, 0.78, vnoise(u * 0.02 + 5.5, v * 0.02 - 2.2))
  const glade = smoothstep(10.5, 14, offDeg) * smoothstep(400, 480, u)
  if (r < 552) {
    if (u < 300 && abs(v) < 14) return 0
    return min(0.8, copse * 0.7 + glade * 0.9)
  }
  // the downs: woods on the upper slopes and the ridge toward the ski side, copses lower, the valley open,
  // and clear ground round the hamlet, the barns and the second windmill
  if (riverFar(u, v) < 30) return 0
  if (downsClear(u, v)) return 0
  return min(0.75, copse * 0.6 + 0.4 * smoothstep(720, 830, r) + glade * 0.6 + 0.3 * smoothstep(9, 15, offDeg) * smoothstep(600, 700, r))
}

function rocks(x: number, z: number, r: number, off: number) {
  const s = shape(x, z, r, off)
  if (s.wkind && s.wd < s.whw + 6) return 0
  if (s.pond < 6 || s.farm > 0 || s.lane < 4) return 0
  if (r >= 552 && downsClear(s.u, s.v)) return 0
  if (s.u < ORCHARD.u1 + 6 && s.u > ORCHARD.u0 - 6 && s.v > ORCHARD.v0 - 6 && s.v < ORCHARD.v1 + 6) return 0
  return 0.3
}

// the platform levels: the natural ground (biome + drift + edge hill) at each building's centre
{
  const SA = Math.sin(Math.PI / 3), CA = Math.cos(Math.PI / 3)
  for (const p of PLATS) {
    const x = p[0] * SA + p[1] * CA, z = -p[0] * CA + p[1] * SA
    const r = Math.hypot(p[0], p[1])
    p[3] = shape(x, z, r, Math.atan2(p[1], p[0])).h + drift(x, z) + edgeHill(x, z, r)
  }
  platsReady = true
}

export const BIOME: Biome = {
  pines,
  rocks,
  pineTint: '#eef2ea',
  // the sled run, its shoulders and the course's own treeline (sled.md §4.5): after the draws, so no other pine moves
  pineVeto: (x, z) => inCorridor(x, z, 9),
  height: (x, z, r, off) => shape(x, z, r, off).h,
  color,
}
