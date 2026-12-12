/**
 * Biome for the bakery sector (10 o'clock): Sugarplum Hollow, where the snow is frosting.
 *
 * Terrain: a frosting field that rises gently (~3 m) toward the hills, dotted with soft gumdrop hummocks
 * (round dollops 2–5 m high, each tinted a pastel), the broad cupcake hill out at r ≈ 470 and a low mound
 * under the rock-candy grotto. The frozen chocolate river runs from the chocolate falls (a gorge cut into the
 * hills at r ≈ 640, off −5°) down the counter-clockwise side, past the POI, swings across the spoke path at
 * r ≈ 209 in a broad shallow valley (so the path stays gentle under its wafer bridge) and ends in a frozen
 * chocolate pond near the clearing. Past the playable land the hills carry gumdrop mountains: steep candy
 * domes in strawberry, mint, lemon and grape with dripping frosting caps.
 *
 * Colour: pink-white frosting with big soft patches of mint, cream and lilac, chocolate river banks, pastel
 * hummock tops; heather toward the Starfall Highlands (9) and icy blue toward the Frost Kingdom (11).
 *
 * The site constants (river polyline, hummocks, landmarks) are exported so the sector's props sit exactly on
 * the features. Pure: imports only ./util, three's Color and lib/config.
 */
import { Color } from 'three'
import type * as THREE from 'three'
import { clockPos, POI_RING } from '../../../lib/config'
import { type Biome, edgeHill, fbm, noise, smoothstep } from './util'

const RAD = Math.PI / 180
const A0 = (10 / 12) * Math.PI * 2 // the 10 o'clock centre line

/** World [x, z] at radius r, `offDeg` degrees clockwise (toward 11 o'clock) from the centre line. */
export function bxz(r: number, offDeg: number): [number, number] {
  const a = A0 + offDeg * RAD
  return [Math.sin(a) * r, -Math.cos(a) * r]
}
export type Site = { x: number; z: number; r: number; off: number }
export const site = (r: number, offDeg: number): Site => {
  const [x, z] = bxz(r, offDeg)
  return { x, z, r, off: offDeg }
}

/** Deterministic generator (a copy of shape.rng: biome files may not import shape.ts). */
export function brng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const [POI_X, POI_Z] = clockPos(10, POI_RING)
export const POI_SITE: Site = { x: POI_X, z: POI_Z, r: POI_RING, off: 0 }

// ---- landmark sites ------------------------------------------------------------------------------------------
// the giant cupcake stands well clear of the arch's right cane, so it shows from the clearing, on a high plateau
export const CUPCAKE = { ...site(440, 9.5), flat: 14, R: 36, H: 9 }
export const GROTTO = { ...site(452, 1.5), flat: 11, R: 26, H: 2.2 }
export const VILLAGE = { ...site(246, 8.6), R: 30 }
export const GROVE = { ...site(186, -8.6), R: 20 }
export const POND = { ...site(126, 8.6), R: 11 }
export const ARCH = site(124, 0)
export const GUMBALL = site(290, 12)
export const FALLS = site(640, -4.9)
export const COOKIES = site(440, -6)
export const CONES = site(505, 10.5)
export const DANCE = site(505, -1.5)
export const MACARONS = site(528, -10.5)
export const TEA = site(196, -10)
export const MINTFIELD = site(140, -9.5)
export const CUPCAKES = site(168, 7.5)
/** The plunge pool at the foot of the falls: a level bowl (see heightAt) the curtain pours into. */
export const POOL = { ...site(FALLS.r - 12, FALLS.off), R: 9.5 }

// ---- sightlines kept clear of tall things (no pines, nothing over ~2 m) -------------------------------------------
/** [ax, az, bx, bz, half-width]: from the clearing to the giant cupcake; from behind the bakery to the falls. */
export const SIGHTLINES: [number, number, number, number, number][] = [
  [...bxz(100, 0), CUPCAKE.x, CUPCAKE.z, 7],
  [...bxz(372, 0), POOL.x, POOL.z, 10],
]
/** True within a sightline corridor (widened by `pad`), short of the target's own footprint. */
export function inSightline(x: number, z: number, pad = 0) {
  for (const [ax, az, bx, bz, w] of SIGHTLINES) {
    const dx = bx - ax, dz = bz - az
    const l2 = dx * dx + dz * dz
    const t = ((x - ax) * dx + (z - az) * dz) / l2
    if (t < 0 || t > 0.94) continue
    const ex = ax + dx * t - x, ez = az + dz * t - z
    if (ex * ex + ez * ez < (w + pad) * (w + pad)) return true
  }
  return false
}

// ---- the chocolate river -------------------------------------------------------------------------------------
/** Control points (r, off°) from the gorge above the falls down to the pond. r decreases monotonically. */
const KNOTS: [number, number][] = [
  [730, -4.0], [690, -4.3], [652, -4.8], [634, -4.9], [606, -5.2], [570, -6.0], [528, -7.2], [484, -9.4],
  [440, -11.4], [396, -12.3], [352, -12.4], [312, -12.0], [278, -10.8], [251, -8.4], [232, -5.2], [218, -1.8],
  [210, 1.8], [203, 5.6], [194, 9.0], [176, 10.8], [156, 10.6], [139, 9.5], [127, 8.6],
]
/** Width/depth by radius: [r, half-width of the flat bed, channel depth, valley depth, valley half-width]. */
const PROFILE: [number, number, number, number, number][] = [
  [120, 3.0, 0.35, 0.4, 9],
  [140, 3.6, 0.8, 0.7, 11],
  [176, 4.2, 1.05, 0.95, 13],
  [196, 4.8, 0.6, 1.3, 26],
  [210, 5.2, 0.25, 1.6, 40],
  [224, 4.8, 0.6, 1.3, 26],
  [246, 4.6, 1.5, 1.05, 15],
  [300, 4.6, 1.9, 1.0, 14],
  [420, 5.2, 2.1, 1.0, 14],
  [540, 5.8, 2.2, 1.2, 16],
  [600, 6.4, 2.3, 1.5, 18],
  [628, 8.0, 2.7, 1.5, 18],
  [646, 4.6, 1.4, 1.5, 18],
  [740, 3.8, 1.0, 1.5, 18],
]
const BANK = 5 // m over which the channel walls rise

export type RiverPt = { x: number; z: number; r: number; w: number; d: number; v: number; vw: number; s: number }

function profileAt(r: number) {
  let i = 0
  while (i < PROFILE.length - 2 && PROFILE[i + 1][0] < r) i++
  const a = PROFILE[i], b = PROFILE[i + 1]
  const t = Math.min(1, Math.max(0, (r - a[0]) / (b[0] - a[0])))
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t]
}

/** The river's centre line every ~3 m from the gorge (s = 0) to the pond (s = 1), with its profile. */
export const RIVER: RiverPt[] = (() => {
  const ctrl = KNOTS.map(([r, o]) => bxz(r, o))
  const dense: [number, number][] = []
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)]
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5))
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  dense.push(ctrl[ctrl.length - 1])
  // resample by arc length
  const cum = [0]
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
  const total = cum[cum.length - 1]
  const n = Math.ceil(total / 3)
  const out: RiverPt[] = []
  let j = 0
  for (let k = 0; k <= n; k++) {
    const L = (k / n) * total
    while (j < cum.length - 2 && cum[j + 1] < L) j++
    const t = (L - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j])
    const x = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * t
    const z = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * t
    const r = Math.hypot(x, z)
    const [w, d, v, vw] = profileAt(r)
    out.push({ x, z, r, w, d, v, vw, s: k / n })
  }
  return out
})()
export const RIVER_LEN = (() => {
  let L = 0
  for (let i = 1; i < RIVER.length; i++) L += Math.hypot(RIVER[i].x - RIVER[i - 1].x, RIVER[i].z - RIVER[i - 1].z)
  return L
})()

// spatial grid over the river: per 8 m cell, the few segments that can be nearest to any point in the cell
const RG = 8
const REACH = 46 // farthest the river shapes the land (bed + bank + valley)
const rgx0 = Math.min(...RIVER.map((p) => p.x)) - REACH, rgz0 = Math.min(...RIVER.map((p) => p.z)) - REACH
const rgnx = Math.ceil((Math.max(...RIVER.map((p) => p.x)) + REACH - rgx0) / RG)
const rgnz = Math.ceil((Math.max(...RIVER.map((p) => p.z)) + REACH - rgz0) / RG)
const rgStart = new Int32Array(rgnx * rgnz + 1)
let rgList: Int32Array
function segDist2(px: number, pz: number, i: number) {
  const a = RIVER[i], b = RIVER[i + 1]
  const dx = b.x - a.x, dz = b.z - a.z
  const l2 = dx * dx + dz * dz
  let t = l2 > 0 ? ((px - a.x) * dx + (pz - a.z) * dz) / l2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const ex = a.x + dx * t - px, ez = a.z + dz * t - pz
  return ex * ex + ez * ez
}
{
  const lists: number[][] = []
  const diag = RG * Math.SQRT2
  const d2 = new Float64Array(RIVER.length - 1)
  for (let iz = 0; iz < rgnz; iz++)
    for (let ix = 0; ix < rgnx; ix++) {
      const cx = rgx0 + (ix + 0.5) * RG, cz = rgz0 + (iz + 0.5) * RG
      let best = Infinity
      for (let i = 0; i < RIVER.length - 1; i++) {
        d2[i] = segDist2(cx, cz, i)
        if (d2[i] < best) best = d2[i]
      }
      const dmin = Math.sqrt(best)
      const keep: number[] = []
      if (dmin < REACH + diag) {
        const lim = (dmin + diag) ** 2
        for (let i = 0; i < d2.length; i++) if (d2[i] <= lim) keep.push(i)
      }
      lists.push(keep)
    }
  let total = 0
  for (let k = 0; k < lists.length; k++) {
    rgStart[k] = total
    total += lists[k].length
  }
  rgStart[lists.length] = total
  rgList = new Int32Array(total)
  let o = 0
  for (const l of lists) for (const i of l) rgList[o++] = i
}

/** Result of the last riverAt() call (no allocation per call). */
export const RQ = { d: 0, w: 0, dep: 0, v: 0, vw: 0, s: 0, i: 0 }
/** Distance from (x, z) to the river's centre line (and the river's profile there) into RQ; false if far. */
export function riverAt(x: number, z: number) {
  const ix = Math.floor((x - rgx0) / RG), iz = Math.floor((z - rgz0) / RG)
  if (ix < 0 || iz < 0 || ix >= rgnx || iz >= rgnz) return false
  const k = iz * rgnx + ix
  const a0 = rgStart[k], a1 = rgStart[k + 1]
  if (a0 === a1) return false
  let best = Infinity, bi = 0
  for (let j = a0; j < a1; j++) {
    const d2 = segDist2(x, z, rgList[j])
    if (d2 < best) {
      best = d2
      bi = rgList[j]
    }
  }
  const a = RIVER[bi], b = RIVER[bi + 1]
  const dx = b.x - a.x, dz = b.z - a.z
  const l2 = dx * dx + dz * dz
  let t = l2 > 0 ? ((x - a.x) * dx + (z - a.z) * dz) / l2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  RQ.d = Math.sqrt(best)
  RQ.w = a.w + (b.w - a.w) * t
  RQ.dep = a.d + (b.d - a.d) * t
  RQ.v = a.v + (b.v - a.v) * t
  RQ.vw = a.vw + (b.vw - a.vw) * t
  RQ.s = a.s + (b.s - a.s) * t
  RQ.i = bi
  return RQ.d < RQ.w + RQ.vw + 2
}

// ---- bumps: gumdrop hummocks, the cupcake hill, the grotto mound, gumdrop mountains ------------------------------
/** kind 0 = hummock (bell), 1 = plateau (flat top), 2 = backdrop dome (steep gumdrop). col = pastel index. */
export type Bump = { x: number; z: number; R: number; H: number; kind: 0 | 1 | 2; flat: number; col: number; r: number; off: number }

/** Pastels for hummock tops and gumdrop mountains: strawberry, mint, lemon, grape, blue raspberry, peach. */
export const PASTELS = ['#ffa3c6', '#96e8c4', '#ffdf72', '#c7a2ff', '#94d3ff', '#ffbb8e']

const DOMES: [number, number, number, number, number][] = [
  // r, off°, radius, height, pastel
  [652, -12.5, 34, 24, 0],
  [664, 2.2, 40, 30, 1],
  [612, 9.5, 28, 14, 2],
  [700, 12.0, 46, 32, 3],
  [722, -9.0, 52, 36, 4],
  [745, 4.2, 58, 44, 0],
  [688, -15.5, 40, 26, 5],
  [790, -4.0, 62, 46, 2],
  [812, 13.5, 60, 40, 1],
  [800, -14.5, 56, 38, 3],
  [850, 4.5, 60, 42, 4],
  [640, 15.2, 30, 18, 5],
  [760, -1.0, 34, 26, 3],
]

function hummocks(): Bump[] {
  const out: Bump[] = []
  const rand = brng(10101)
  const avoid: [number, number, number][] = [
    [CUPCAKE.x, CUPCAKE.z, CUPCAKE.R + 8],
    [GROTTO.x, GROTTO.z, GROTTO.R + 6],
    [VILLAGE.x, VILLAGE.z, VILLAGE.R + 14],
    [POND.x, POND.z, 20],
    [ARCH.x, ARCH.z, 22],
    [GUMBALL.x, GUMBALL.z, 16],
    [TEA.x, TEA.z, 10],
    [DANCE.x, DANCE.z, 14],
  ]
  for (let i = 0; i < 9000 && out.length < 72; i++) {
    const r = Math.sqrt(125 * 125 + rand() * (545 * 545 - 125 * 125))
    const off = (rand() * 2 - 1) * 13.4
    const R = 6.5 + rand() * 9.5
    const H = R * (0.22 + rand() * 0.09)
    const col = Math.floor(rand() * PASTELS.length)
    const [x, z] = bxz(r, off)
    const lateral = Math.abs(Math.sin(off * RAD) * r)
    if (r < 345 && lateral < R + 11) continue
    if (Math.hypot(x - POI_X, z - POI_Z) < 92 + R * 0.7) continue
    if (avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar + R * 0.8)) continue
    let rd = Infinity
    for (let k = 0; k < RIVER.length - 1; k++) rd = Math.min(rd, segDist2(x, z, k))
    if (Math.sqrt(rd) < R + 7) continue
    // stay off the borders so neighbours don't inherit half a hummock
    if (Math.abs(off) * RAD * r > Math.sin(14.5 * RAD) * r - R * 0.7) continue
    if (out.some((b) => Math.hypot(b.x - x, b.z - z) < (b.R + R) * 0.74)) continue
    out.push({ x, z, R, H, kind: 0, flat: 0, col, r, off })
  }
  return out
}

export const HUMMOCKS: Bump[] = hummocks()
export const BUMPS: Bump[] = [
  ...HUMMOCKS,
  { x: CUPCAKE.x, z: CUPCAKE.z, R: CUPCAKE.R, H: CUPCAKE.H, kind: 1, flat: CUPCAKE.flat, col: 0, r: CUPCAKE.r, off: CUPCAKE.off },
  { x: GROTTO.x, z: GROTTO.z, R: GROTTO.R, H: GROTTO.H, kind: 1, flat: GROTTO.flat, col: 3, r: GROTTO.r, off: GROTTO.off },
  ...DOMES.map(([r, off, R, H, col]): Bump => {
    const [x, z] = bxz(r, off)
    return { x, z, R, H, kind: 2, flat: 0, col, r, off }
  }),
]

// bump grid: 32 m cells listing bumps whose disc touches the cell
const BG = 32
const bgx0 = -980, bgz0 = -700
const bgn = 44
const bgStart = new Int32Array(bgn * bgn + 1)
let bgList: Int32Array
{
  const lists: number[][] = Array.from({ length: bgn * bgn }, () => [])
  BUMPS.forEach((b, i) => {
    const ix0 = Math.max(0, Math.floor((b.x - b.R - bgx0) / BG)), ix1 = Math.min(bgn - 1, Math.floor((b.x + b.R - bgx0) / BG))
    const iz0 = Math.max(0, Math.floor((b.z - b.R - bgz0) / BG)), iz1 = Math.min(bgn - 1, Math.floor((b.z + b.R - bgz0) / BG))
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) lists[iz * bgn + ix].push(i)
  })
  let total = 0
  for (let k = 0; k < lists.length; k++) {
    bgStart[k] = total
    total += lists[k].length
  }
  bgStart[lists.length] = total
  bgList = new Int32Array(total)
  let o = 0
  for (const l of lists) for (const i of l) bgList[o++] = i
}

/** The bump under (x, z) that rises highest there, from the last bumpsAt() call. */
const BQ = { i: -1, u: 0 }
/** Total bump height at (x, z); also notes the dominant bump (index and fraction of its height) in BQ. */
function bumpsAt(x: number, z: number) {
  BQ.i = -1
  BQ.u = 0
  const ix = Math.floor((x - bgx0) / BG), iz = Math.floor((z - bgz0) / BG)
  if (ix < 0 || iz < 0 || ix >= bgn || iz >= bgn) return 0
  const k = iz * bgn + ix
  let h = 0, top = 0
  for (let j = bgStart[k]; j < bgStart[k + 1]; j++) {
    const b = BUMPS[bgList[j]]
    const dx = x - b.x, dz = z - b.z
    const d2 = dx * dx + dz * dz
    if (d2 >= b.R * b.R) continue
    let f: number
    if (b.kind === 1) f = 1 - smoothstep(b.flat, b.R, Math.sqrt(d2))
    else {
      const u = 1 - d2 / (b.R * b.R)
      f = b.kind === 0 ? u * u : u * Math.sqrt(u) // domes: steeper sides, rounder top
    }
    const bh = b.H * f
    h += bh
    if (bh > top) {
      top = bh
      BQ.i = bgList[j]
      BQ.u = f
    }
  }
  return h
}

/** Gentle rise toward the hills, so the river runs downhill to the pond. */
const rise = (r: number) => 3 * smoothstep(110, 540, r)
const VILLAGE_Y = rise(VILLAGE.r) + 0.2

/** The shared drifts shape.ts adds everywhere (copied so the spoke path can be smoothed under them). */
const drift = (x: number, z: number) => 0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)

function heightBase(x: number, z: number, r: number, off: number) {
  // calmer ground along the spoke path and around the bakery
  const lateral = Math.abs(Math.sin(off) * r)
  const onPath = r < 326 && Math.abs(off) < 0.5 ? 1 - smoothstep(3.5, 11, lateral) : 0
  const dPoi = Math.hypot(x - POI_X, z - POI_Z)
  const nearPoi = smoothstep(66, 112, dPoi)
  const calm = (1 - onPath) * (0.45 + 0.55 * nearPoi)
  let h = rise(r) * (0.72 + 0.28 * nearPoi) + fbm(x * 0.011 + 7.3, z * 0.011 - 2.1, 2) * 1.1 * calm
  if (onPath > 0) h -= drift(x, z) * onPath * 0.85
  h += bumpsAt(x, z)
  // the village sits on a level green
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z)
  if (dv < VILLAGE.R + 14) {
    const f = 1 - smoothstep(VILLAGE.R - 4, VILLAGE.R + 14, dv)
    h += (VILLAGE_Y - h) * f
  }
  if (riverAt(x, z)) {
    const { d, w, dep, v, vw } = RQ
    h -= v * (1 - smoothstep(0, w + vw, d))
    h -= dep * (1 - smoothstep(w, w + BANK, d))
    // the gorge through the hills: cancel most of the edge hill along the river; above the falls the floor is
    // a gently climbing hanging valley that ends at the brownie cliff (r ≈ 644)
    if (r > 556) {
      const g = 1 - smoothstep(w + 4, w + 30, d)
      if (g > 0) {
        const eh = edgeHill(x, z, r)
        let target = 0.07 * eh
        const k = smoothstep(639, 648, r)
        if (k > 0) {
          const s = 648 / r
          const high = 0.72 * edgeHill(x * s, z * s, 648) + Math.max(0, r - 648) * 0.1
          target += (high - target) * k
        }
        h -= (eh - target) * g
      }
    }
  }
  // the pond the river ends in
  const dp = Math.hypot(x - POND.x, z - POND.z)
  if (dp < POND.R + 2) h -= 0.75 * (1 - smoothstep(POND.R - 4.5, POND.R + 2, dp))
  // fade the hummock field out past the borders (the neighbours blend us in there)
  const ao = Math.abs(off)
  if (ao > 0.262) h *= 1 - smoothstep(0.262, 0.33, ao) * 0.6
  return h
}

/** The plunge pool's floor (total ground height there), set once below. */
let POOL_LEVEL = 0
function heightAt(x: number, z: number, r: number, off: number) {
  let h = heightBase(x, z, r, off)
  // the plunge pool: a level bowl at the foot of the falls (shape.ts adds the drifts and the edge hill on top, so
  // aim the total at the pool's level; the pool is far from every mask and border)
  const dx = x - POOL.x, dz = z - POOL.z
  const d2 = dx * dx + dz * dz
  if (d2 < (POOL.R + 3.5) ** 2) {
    const f = 1 - smoothstep(POOL.R - 3, POOL.R + 3.5, Math.sqrt(d2))
    h += (POOL_LEVEL - (drift(x, z) + h + edgeHill(x, z, r))) * f
  }
  return h
}
POOL_LEVEL = drift(POOL.x, POOL.z) + heightBase(POOL.x, POOL.z, POOL.r, POOL.off * RAD) + edgeHill(POOL.x, POOL.z, POOL.r) - 1.2
/** Ground height of the plunge pool's floor (world y). */
export const poolLevel = () => POOL_LEVEL

// ---- colour ----------------------------------------------------------------------------------------------------
const C = (hex: string) => new Color(hex)
// pink frosting with big crisp fields of mint, lemon and lilac, so the wedge reads as candy from the air
const FROST_A = C('#ffc9dc'), FROST_B = C('#ffb1cd'), FROST_HI = C('#ffe2ee'), MINT = C('#9fe8c4'), LEMON = C('#fff09a'), LILAC = C('#d9c2ff')
const CHOC_BED = C('#4e2a1a'), CHOC_BANK = C('#8b5a3c'), CHOC_DUST = C('#c79a7a')
const HEATHER = C('#d9c2e2'), ICY = C('#dbeeff'), CAP = C('#fff8f2')
const PAST = PASTELS.map(C)
/** Gumdrop mountains: deep, saturated candy at the foot, a clear candy tone up the flanks (both hold up in fog). */
const DEEP = ['#d9417a', '#22a874', '#e8a514', '#7f4fd6', '#2f8fd6', '#e8703a'].map(C)
const DOME = ['#f2699d', '#45cc95', '#f7c537', '#9d72ee', '#55aef0', '#f78f57'].map(C)
const _t = new Color()

function colorAt(x: number, z: number, r: number, off: number, out: THREE.Color) {
  // frosting base: candy pink, deeper in soft swirls, with paler piped highlights
  const n1 = noise(x * 0.021 + 3.7, z * 0.021 - 1.3)
  out.copy(FROST_A).lerp(FROST_B, 0.25 + 0.4 * n1)
  if (n1 < -0.45) out.lerp(FROST_HI, smoothstep(-0.45, -0.7, n1) * 0.7)
  // big candy-coloured fields with crisp edges: mint, lemon, lilac
  const n2 = noise(x * 0.0075 - 4.1, z * 0.0075 + 2.6)
  if (n2 > 0.26) out.lerp(MINT, smoothstep(0.26, 0.36, n2) * 0.92)
  else if (n2 < -0.28) out.lerp(LEMON, smoothstep(-0.28, -0.38, n2) * 0.9)
  const n3 = noise(x * 0.011 + 9.2, z * 0.011 + 5.5)
  if (n3 > 0.38) out.lerp(LILAC, smoothstep(0.38, 0.48, n3) * 0.85)
  // hummock tops and gumdrop mountains in pastels, mountains capped with dripping frosting
  bumpsAt(x, z)
  if (BQ.i >= 0) {
    const b = BUMPS[BQ.i]
    if (b.kind === 2) {
      const a = Math.atan2(z - b.z, x - b.x)
      const drip = 0.08 * Math.sin(a * 9 + b.R) + 0.05 * Math.sin(a * 23 + b.H) + 0.04 * Math.sin(a * 5 - b.R)
      // the far, tall ones get deeper bodies and smaller caps, so the fog leaves them candy rather than ghosts
      const far = smoothstep(700, 790, b.r)
      _t.copy(DEEP[b.col]).lerp(DOME[b.col], smoothstep(0.08, 0.45, BQ.u)).multiplyScalar(1 - 0.22 * far)
      out.lerp(_t, smoothstep(0.0, 0.1, BQ.u))
      const cap = 0.66 + 0.14 * far + drip
      out.lerp(CAP, smoothstep(cap - 0.03, cap + 0.03, BQ.u))
    } else if (b.kind === 0) {
      out.lerp(PAST[b.col], smoothstep(0.15, 0.85, BQ.u) * 0.85)
    } else {
      out.lerp(PAST[b.col], smoothstep(0.2, 0.9, BQ.u) * 0.45)
    }
  }
  // chocolate river bed and banks, dusted cocoa beyond
  if (riverAt(x, z)) {
    const { d, w } = RQ
    if (d < w + BANK + 7) {
      // soft, wide transitions (the ground mesh is coarse; the frozen ribbon gives the crisp edge)
      out.lerp(CHOC_DUST, (1 - smoothstep(w + 2, w + BANK + 7, d)) * 0.4)
      out.lerp(CHOC_BANK, (1 - smoothstep(w - 1, w + BANK + 2, d)) * 0.8)
      out.lerp(CHOC_BED, (1 - smoothstep(w - 3, w + 2.5, d)) * 0.85)
    }
  }
  const dp = Math.hypot(x - POND.x, z - POND.z)
  if (dp < POND.R + 6) {
    out.lerp(CHOC_BANK, 1 - smoothstep(POND.R - 2, POND.R + 5, dp))
    out.lerp(CHOC_BED, 1 - smoothstep(POND.R - 5, POND.R - 2, dp))
  }
  // borders: heather toward the highlands (9), icy blue toward the frost kingdom (11)
  if (off < -0.19) out.lerp(HEATHER, smoothstep(-0.19, -0.29, off) * 0.65)
  else if (off > 0.19) out.lerp(ICY, smoothstep(0.19, 0.29, off) * 0.7)
  // up on the hills the frosting is pinker
  if (r > 560 && BQ.i < 0) out.lerp(FROST_B, smoothstep(560, 640, r) * 0.6)
}

/**
 * Shared pines: none in the candy heart of the wedge (their dark needles read as off-palette dots), only bands
 * along the borders that blend into the highlands (9) and the frost kingdom (11), and none by the entrance (where
 * the wedge is narrow and the first view in should be all candy); kept off the river, the village, the grove, the
 * landmarks and the sightlines.
 */
function pinesAt(x: number, z: number, r: number, off: number) {
  const border = smoothstep(0.19, 0.245, Math.abs(off)) * smoothstep(150, 230, r)
  if (border <= 0) return 0
  // Gingerbread Lane's strip along the path (features/gingerbread/plots.ts): no pines, whatever the border does
  if (r > 240 && r < 300 && Math.abs(Math.sin(off) * r) < 14) return 0
  if (r > 600) return 0.05 * border
  if (riverAt(x, z) && RQ.d < RQ.w + 14) return 0
  if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.R + 12) return 0
  if (Math.hypot(x - GROVE.x, z - GROVE.z) < GROVE.R + 6) return 0
  if (Math.hypot(x - CUPCAKE.x, z - CUPCAKE.z) < CUPCAKE.R) return 0
  if (Math.hypot(x - GROTTO.x, z - GROTTO.z) < GROTTO.R + 4) return 0
  if (Math.hypot(x - POND.x, z - POND.z) < POND.R + 10) return 0
  if (inSightline(x, z, 4)) return 0
  return 0.12 * border
}

export const BIOME: Biome = {
  pines: (x, z, r, off) => pinesAt(x, z, r, off),
  // the first grey tors of the highlands creep in along the 9 o'clock border
  rocks: (_x, _z, r, off) => (r < 560 ? smoothstep(-0.2, -0.26, off) * 0.55 : 0),
  pineTint: '#ffd0e0',
  height: heightAt,
  color: colorAt,
}
