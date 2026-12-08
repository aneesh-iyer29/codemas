/**
 * The far land beyond the hills: one ring of terrain from r = 860 out to the horizon that continues every
 * sector's land, rises into foothills and the two mountain ranges, and dips to the frozen sea at 8 o'clock.
 *
 *  - Its inner edge copies the real ground (groundHeight / biomeColor) where the ground mesh ends (r 860–880),
 *    then blends into a far landscape per clock direction (heights, colours, lakes, glaciers, valleys…).
 *  - farHeight(x, z) is the surface height anywhere past r = 860 (for placing far trees and landmarks).
 *  - buildFarRing() makes the mesh: rings of vertices, 0.25° apart at the seam, zippered into coarser bands
 *    farther out (≈ 104k triangles in all).
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { biomeColor } from '../../Ground'
import { fbm, noise, smoothstep, lerp } from '../biomes/util'
import { ANCHORS, angDist, atClock, clockTheta, DEG, FAR_R, FARMASSIF, GLACIER_LINES, MASSIF, NEAR_R, PLAIN, pisteAt, ROLL, SEA_THETA, seaCoastDeg, TAU, VOLCANO } from './ranges'
import { fieldColor } from './fields'

const VOL_X = VOLCANO.x
const VOL_Z = VOLCANO.z

export const RING_IN = 860
export const SEAM = 880
export const FAR_OUT = 6400
export const SEA_Y = -6.3

// ---------------------------------------------------------------------------------------------------------
// The edge of the real ground, sampled once at r = 880 (heights and colours)

const EDGE_N = 1440
let EDGE_H: Float32Array | null = null
let EDGE_S: Float32Array | null = null // heavily smoothed heights (±6°), the level the far land starts from
let EDGE_C: Float32Array | null = null

function edges() {
  if (EDGE_H) return
  const h = new Float32Array(EDGE_N)
  const c = new Float32Array(EDGE_N * 3)
  const tmp = new THREE.Color()
  for (let i = 0; i < EDGE_N; i++) {
    const [x, z] = atClock((i / EDGE_N) * TAU, SEAM)
    h[i] = groundHeight(x, z)
    biomeColor(x, z, tmp)
    c[i * 3] = tmp.r
    c[i * 3 + 1] = tmp.g
    c[i * 3 + 2] = tmp.b
  }
  const s = new Float32Array(EDGE_N)
  const K = 24 // ±6°
  for (let i = 0; i < EDGE_N; i++) {
    let sum = 0
    for (let k = -K; k <= K; k++) sum += h[(i + k + EDGE_N) % EDGE_N]
    s[i] = sum / (2 * K + 1)
  }
  EDGE_H = h
  EDGE_S = s
  EDGE_C = c
}

/** Edge height at angle theta, box-averaged over `span` radians (so coarse rows don't alias). */
function edgeAt(table: Float32Array, theta: number, span: number) {
  const f = (theta / TAU) * EDGE_N
  const half = Math.max(0, Math.floor((span / TAU) * EDGE_N * 0.5))
  if (half === 0) {
    const i0 = Math.floor(f)
    const t = f - i0
    return table[((i0 % EDGE_N) + EDGE_N) % EDGE_N] * (1 - t) + table[(((i0 + 1) % EDGE_N) + EDGE_N) % EDGE_N] * t
  }
  const c = Math.round(f)
  let sum = 0
  for (let k = -half; k <= half; k++) sum += table[(((c + k) % EDGE_N) + EDGE_N) % EDGE_N]
  return sum / (2 * half + 1)
}

function edgeColor(theta: number, span: number, out: THREE.Color) {
  const c = EDGE_C!
  const f = (theta / TAU) * EDGE_N
  const half = Math.max(0, Math.floor((span / TAU) * EDGE_N * 0.5))
  const ctr = Math.round(f)
  let r = 0, g = 0, b = 0
  for (let k = -half; k <= half; k++) {
    const i = (((ctr + k) % EDGE_N) + EDGE_N) % EDGE_N
    r += c[i * 3]
    g += c[i * 3 + 1]
    b += c[i * 3 + 2]
  }
  const n = 2 * half + 1
  return out.setRGB(r / n, g / n, b / n)
}

// ---------------------------------------------------------------------------------------------------------
// Directions: which far "land" a point belongs to (index 0 = 12 o'clock … 11 = 11 o'clock), blended at the
// half hours along meandering borders.

const MIX = { k0: 0, k1: 1, w: 0 }
/** Which two clock directions' lands meet at a point, and how far between them (shared object). */
export function mix(x: number, z: number, theta: number) {
  let u = theta / (TAU / 12) + 0.3 * noise(x * 0.0016 + 11.3, z * 0.0016 - 4.1) + 0.08 * noise(x * 0.006, z * 0.006)
  u = ((u % 12) + 12) % 12
  const k0 = Math.floor(u)
  MIX.k0 = k0
  MIX.k1 = (k0 + 1) % 12
  MIX.w = smoothstep(0.22, 0.78, u - k0)
  return MIX
}
export const blend = (a: number[], m: typeof MIX) => a[m.k0] + (a[m.k1] - a[m.k0]) * m.w


// ---------------------------------------------------------------------------------------------------------
// The frozen sea at 8 o'clock

export { seaCoastDeg }

/** 1 on the open sea, 0 on land. */
export function seaMask(r: number, theta: number) {
  const d = angDist(theta, SEA_THETA) / DEG
  if (d > 52) return 0
  const side = theta > SEA_THETA ? 1 : -1
  const wob = smoothstep(940, 1300, r)
  const coast = seaCoastDeg(r) + wob * (3.2 * noise(r * 0.0042, side * 5.1) + 1.4 * noise(r * 0.016, side * 9.7 + 3))
  const soft = lerp(0.9, 3.2, wob)
  return 1 - smoothstep(coast - soft, coast + 0.6, d)
}

// ---------------------------------------------------------------------------------------------------------
// Local features: lakes, glaciers, a rail valley, a village shelf, a dish ridge, gumdrop hills, islands

type Lake = { x: number; z: number; rx: number; rz: number; rot: number; level: number }
type Glacier = { pts: [number, number][]; w0: number; w1: number; top: number; bottom: number; snout: boolean }
type Bump = { x: number; z: number; r: number; h: number }

const P = (deg: number, r: number) => atClock(deg * DEG, r)

function lake(deg: number, r: number, rx: number, rz: number, rot = 0): Lake {
  const [x, z] = P(deg, r)
  return { x, z, rx, rz, rot: rot + deg * DEG, level: 0 }
}
/** Big frozen lakes either side of the 1 o'clock glacier, a tarn on the moor (9), the village mill pond (6)
 *  and a meltwater lake at the 11 o'clock glacier's snout. */
export const LAKES: Lake[] = [
  lake(19.5, 1012, 100, 54, 0.3),
  lake(22.5, 1176, 78, 42, -0.4),
  lake(45.5, 1036, 108, 56, -0.3),
  lake(42.5, 1186, 76, 40, 0.4),
  lake(265, 1110, 70, 40, 0.4),
  lake(171.5, 1128, 48, 30, 0.6),
  lake(336, 990, 55, 34, 0.2),
]
/** Glaciers pouring from the near range toward the hills: at 1 o'clock it carries on into the Lake sector's
 *  glacier at the seam; at 11 o'clock it ends in an ice snout over the meltwater lake. Half-width w0 at the
 *  head, w1 at the foot. */
export const GLACIERS: Glacier[] = GLACIER_LINES.map((g, i) => ({ pts: g.pts.map(([d, r]) => P(d, r)), w0: g.w0, w1: g.w1, top: g.top, bottom: g.bottom, snout: i > 0 }))
const gWidth = (g: Glacier, along: number) => g.w0 + (g.w1 - g.w0) * along
/** Height of a glacier's ice along its length (steeper under the head, flattening toward the foot). */
const gIce = (g: Glacier, along: number) => g.bottom + (g.top - g.bottom) * Math.pow(1 - along, 1.6)
/** The rail valley (5 o'clock): a radial cleft the viaduct leaps across at r ≈ 1060. */
export const VALLEY = { theta: 150 * DEG, r0: 940, r1: 1220, halfDeg: 6.5, depth: 58 }
/** Level shelves: the village (6) and the ice palace terrace (11). */
export const SHELVES: (Bump & { level: number })[] = [
  { ...xz(ANCHORS.village.deg, ANCHORS.village.r), r: ANCHORS.village.rad, h: 0, level: NaN },
  { ...xz(ANCHORS.palace.deg, ANCHORS.palace.r), r: 95, h: 0, level: NaN },
]
/** The world tree's knoll (4 o'clock): the ground settles level around it, then swells into a low mound. */
export const KNOLL: Bump & { level: number } = { ...xz(ANCHORS.tree.deg, ANCHORS.tree.r), r: ANCHORS.tree.rad, h: 30, level: NaN }
/** The railway: a straight line at r 1060 across the rail valley between two tunnel mouths (degrees off its
 *  centre line), and the deck level (set from the valley rims once the land is ready). */
export const RAIL = { r: 1060, portalDeg: 12.5, deck: NaN }
/** Hills the railway tunnels into at both ends of the viaduct: domes rising `h` m over the deck. */
export const TUNNEL_HILLS: Bump[] = [-1, 1].map((s) => ({ ...xz(150 + s * 14.2, 1066), r: 118, h: 34 }))
/** The radio dish's ridge on the moor (9 o'clock). */
export const DISH_RIDGE = { ...xz(ANCHORS.dish.deg, ANCHORS.dish.r), r: ANCHORS.dish.rad, h: 46 }
/** Gumdrop hills (10 o'clock). */
export const GUMDROPS: Bump[] = [
  { ...xz(292, 960), r: 70, h: 46 },
  { ...xz(297, 1030), r: 85, h: 60 },
  { ...xz(306, 975), r: 60, h: 40 },
  { ...xz(311, 1060), r: 90, h: 64 },
  { ...xz(302, 1110), r: 70, h: 52 },
  { ...xz(289, 1080), r: 60, h: 44 },
  { ...xz(316, 940), r: 50, h: 34 },
]
/** Islands out on the frozen sea. */
export const ISLANDS: Bump[] = [
  { ...xz(229, 1580), r: 110, h: 46 },
  { ...xz(252, 2250), r: 210, h: 84 },
  { ...xz(237, 3350), r: 320, h: 120 },
  { ...xz(258, 1320), r: 55, h: 24 },
]

function xz(deg: number, r: number) {
  const [x, z] = P(deg, r)
  return { x, z }
}

function lakeD(l: Lake, x: number, z: number) {
  const dx = x - l.x, dz = z - l.z
  const c = Math.cos(l.rot), s = Math.sin(l.rot)
  const u = dx * c + dz * s, v = -dx * s + dz * c
  return Math.hypot(u / l.rx, v / l.rz) * (1 + 0.12 * noise(x * 0.02, z * 0.02))
}

/** Distance from (x, z) to a glacier's centre line, and how far along it (0..1). */
const POLY = { d: 0, along: 0 }
const GLEN = GLACIERS.map((g) => {
  const lens = g.pts.slice(1).map((p, i) => Math.hypot(p[0] - g.pts[i][0], p[1] - g.pts[i][1]))
  const xs = g.pts.map((p) => p[0]), zs = g.pts.map((p) => p[1])
  const pad = Math.max(g.w0, g.w1) * 2
  return { lens, total: lens.reduce((a, b) => a + b, 0), box: [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad] }
})
function polyDist(gi: number, x: number, z: number) {
  const pts = GLACIERS[gi].pts
  const { lens, total, box } = GLEN[gi]
  POLY.d = Infinity
  POLY.along = 0
  if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return POLY
  let acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1]
    const dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t))
    if (d < POLY.d) {
      POLY.d = d
      POLY.along = (acc + lens[i] * t) / total
    }
    acc += lens[i]
  }
  return POLY
}

// ---------------------------------------------------------------------------------------------------------
// Heights

/** The far landscape at (x, z), before the seam blend and before lakes. */
function landHeight(x: number, z: number, r: number, theta: number) {
  const m = mix(x, z, theta)
  const k0 = m.k0, k1 = m.k1, w = m.w
  const start = EDGE_S ? edgeAt(EDGE_S, theta, 0) : 60
  const plain = blend(PLAIN, m)
  let h = lerp(start, plain, smoothstep(880, 1180, r))
  // rolling foothills: ridged in the badlands, soft swells on the downs, plain fbm elsewhere
  const n = fbm(x * 0.0042, z * 0.0042, 3)
  const shape = (k: number) => (k === 0 ? 1.1 - 2 * Math.abs(n) : k === 2 ? 0.8 * Math.sin(x * 0.011 + 1.3 * n) * Math.cos(z * 0.0093 - n) : n + 0.15)
  const roll = blend(ROLL, m) * (shape(k0) * (1 - w) + shape(k1) * w)
  h += roll * smoothstep(890, 1060, r)
  const nr = blend(NEAR_R, m)
  const dn = (r - nr) / 230
  h += blend(MASSIF, m) * Math.exp(-dn * dn) * (1 + 0.35 * fbm(x * 0.0021 + 3, z * 0.0021, 2))
  const df = (r - FAR_R) / 380
  h += blend(FARMASSIF, m) * Math.exp(-df * df) * (1 + 0.3 * fbm(x * 0.0013, z * 0.0013 + 7, 2))
  // beyond the far range: down to snowy lowlands that roll away under the haze
  h -= plain * 0.45 * smoothstep(2300, 3400, r)
  h += 30 * fbm(x * 0.0007, z * 0.0007, 2) * smoothstep(2600, 3600, r)

  // the rail valley: a cleft between two spurs
  const vd = angDist(theta, VALLEY.theta) / DEG
  if (vd < VALLEY.halfDeg * 2.2 && r > VALLEY.r0 - 80 && r < VALLEY.r1 + 120) {
    const across = smoothstep(VALLEY.halfDeg * 2.1, VALLEY.halfDeg * 0.25, vd)
    const along = smoothstep(VALLEY.r0 - 80, VALLEY.r0 + 30, r) * smoothstep(VALLEY.r1 + 120, VALLEY.r1 - 40, r)
    const spur = smoothstep(VALLEY.halfDeg * 2.2, VALLEY.halfDeg * 1.3, vd) * (1 - across) * 26 * along
    h += spur - VALLEY.depth * across * across * along
  }
  // the hills the railway tunnels into at both ends of the viaduct (once the deck level is known)
  if (!Number.isNaN(RAIL.deck))
    for (const t of TUNNEL_HILLS) {
      const d = Math.hypot(x - t.x, z - t.z)
      if (d < t.r) h += Math.max(0, RAIL.deck + t.h - h) * Math.pow(0.5 + 0.5 * Math.cos((Math.PI * d) / t.r), 1.1)
    }
  // shelves: let the ground settle level where the village, the palace and the great tree stand
  for (const s of SHELVES) {
    if (Number.isNaN(s.level)) continue
    const d = Math.hypot(x - s.x, z - s.z)
    if (d < s.r * 1.6) h = lerp(h, s.level, smoothstep(s.r * 1.6, s.r * 0.7, d))
  }
  // the world tree's knoll
  {
    const d = Math.hypot(x - KNOLL.x, z - KNOLL.z)
    if (d < KNOLL.r * 1.3 && !Number.isNaN(KNOLL.level)) h = lerp(h, KNOLL.level, smoothstep(KNOLL.r * 1.3, KNOLL.r * 0.5, d))
    if (d < KNOLL.r) h += KNOLL.h * (0.5 + 0.5 * Math.cos((Math.PI * d) / KNOLL.r))
  }
  // the dish's ridge
  {
    const d = Math.hypot(x - DISH_RIDGE.x, z - DISH_RIDGE.z)
    if (d < DISH_RIDGE.r) h += DISH_RIDGE.h * (0.5 + 0.5 * Math.cos((Math.PI * d) / DISH_RIDGE.r))
  }
  // gumdrop hills
  for (const g of GUMDROPS) {
    const d = Math.hypot(x - g.x, z - g.z)
    if (d < g.r) {
      const t = d / g.r
      h += g.h * Math.pow(1 - Math.pow(t, 2.4), 0.6)
    }
  }
  // glaciers: a smooth tongue of ice from the range down to the hills
  for (let gi = 0; gi < GLACIERS.length; gi++) {
    const gl = GLACIERS[gi]
    const q = polyDist(gi, x, z)
    const wd = gWidth(gl, q.along)
    if (q.d < wd * 1.45) {
      const ice = gIce(gl, q.along) + 9 * (1 - Math.min(1, (q.d / wd) ** 2))
      h = lerp(h, Math.max(ice, h - 30), smoothstep(wd * 1.45, wd * 0.62, q.d))
    }
  }

  // the sea: everything sinks below the ice, leaving headlands on both sides; islands rise out of it
  const s = seaMask(r, theta)
  if (s > 0) {
    // granite cliffs near the seam (as on the lighthouse coast), softer shores farther out
    const cliff = 1 - smoothstep(1050, 1500, r)
    h = lerp(h, -38 - 30 * smoothstep(1000, 2400, r), lerp(s, smoothstep(0.05, 0.5, s), cliff))
  }
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z)
    if (d < isl.r * 1.4) {
      const t = d / isl.r
      const top = isl.h * Math.pow(Math.max(0, 1 - t * t), 0.9) + SEA_Y - 6 + 8 * fbm(x * 0.02, z * 0.02, 2)
      h = Math.max(h, top)
    }
  }
  return h
}

/** Lake surfaces: the terrain is held flat at each lake's level. */
function withLakes(x: number, z: number, h: number) {
  for (const l of LAKES) {
    if (Math.abs(x - l.x) > l.rx * 1.6 || Math.abs(z - l.z) > l.rx * 1.6) continue
    const d = lakeD(l, x, z)
    if (d < 1.35) h = lerp(h, Math.min(h, l.level), smoothstep(1.35, 0.92, d))
  }
  return h
}

let lakesReady = false
function prepareLakes() {
  if (lakesReady) return
  lakesReady = true
  // the viaduct's deck runs level with the higher of the valley's two rims (sampled before the tunnel hills
  // exist, which then rise over it)
  {
    const [ax, az] = P(VALLEY.theta / DEG - RAIL.portalDeg, RAIL.r)
    const [bx, bz] = P(VALLEY.theta / DEG + RAIL.portalDeg, RAIL.r)
    let rim = -Infinity
    for (let i = 0; i <= 80; i++) {
      const f = i / 80
      if (Math.abs(f - 0.5) * 2 < 0.6 || Math.abs(f - 0.5) * 2 > 0.95) continue
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f
      rim = Math.max(rim, landHeight(x, z, Math.hypot(x, z), clockTheta(x, z)))
    }
    RAIL.deck = rim + 2
  }
  // shelves settle at the average height of their ground
  for (const s of SHELVES) {
    let sum = 0
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU
      const x = s.x + Math.cos(a) * s.r * 0.6 * (i ? 1 : 0), z = s.z + Math.sin(a) * s.r * 0.6 * (i ? 1 : 0)
      sum += landHeight(x, z, Math.hypot(x, z), clockTheta(x, z))
    }
    s.level = sum / 9
  }
  {
    let sum = 0
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, d = i ? KNOLL.r * 0.5 : 0
      const x = KNOLL.x + Math.cos(a) * d, z = KNOLL.z + Math.sin(a) * d
      sum += landHeight(x, z, Math.hypot(x, z), clockTheta(x, z))
    }
    KNOLL.level = sum / 9
  }
  for (const l of LAKES) {
    // the lowest point of the shore sets the ice level, so the lake sits in a hollow
    let lo = Infinity
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const c = Math.cos(l.rot), s = Math.sin(l.rot)
      const u = Math.cos(a) * l.rx * 1.1, v = Math.sin(a) * l.rz * 1.1
      const x = l.x + u * c - v * s, z = l.z + u * s + v * c
      lo = Math.min(lo, landHeight(x, z, Math.hypot(x, z), clockTheta(x, z)))
    }
    l.level = lo - 2.5
  }
}

/** Lift of the far ring over the real ground in the overlap (it hides under the ground, then covers its rim). */
const seamLift = (r: number) => lerp(-0.35, 0.5, smoothstep(864, 874, r))

/** How far the far landscape has taken over from the copied edge of the real ground (0 at r 880 → 1). */
function takeover(r: number, theta: number) {
  let b = smoothstep(SEAM, 1000, r)
  const s = seaMask(Math.max(r, 1000), theta)
  if (s > 0) b = Math.max(b, s * smoothstep(SEAM, 900, r))
  return b
}

/** Prepare the edge tables and lakes (call once before using farHeight / building the ring). */
export function prepareFarLand() {
  edges()
  prepareLakes()
}

/** Height of the far land's surface at (x, z), for anything placed on it (r ≥ 860). */
export function farHeight(x: number, z: number, span = 0) {
  const r = Math.hypot(x, z)
  if (r <= SEAM) return groundHeight(x, z) + seamLift(r)
  const theta = clockTheta(x, z)
  const he = edgeAt(EDGE_H!, theta, span) + seamLift(r)
  const b = takeover(r, theta)
  const far = b > 0 ? withLakes(x, z, landHeight(x, z, r, theta)) : 0
  return lerp(he, far, b)
}

/** 0..1, how much of a lake's ice is at (x, z). */
export function lakeAt(x: number, z: number) {
  let best = 0
  for (const l of LAKES) {
    if (Math.abs(x - l.x) > l.rx * 1.6 || Math.abs(z - l.z) > l.rx * 1.6) continue
    best = Math.max(best, smoothstep(1.05, 0.9, lakeD(l, x, z)))
  }
  return best
}
/** How much glacier ice is at (x, z) (mask 0..1), how far down it (m) and how far across (0 centre … 1 edge). */
export const GLACIER = { mask: 0, along: 0, across: 0 }
export function glacierAt(x: number, z: number) {
  GLACIER.mask = 0
  for (let gi = 0; gi < GLACIERS.length; gi++) {
    const gl = GLACIERS[gi]
    const q = polyDist(gi, x, z)
    const wd = gWidth(gl, q.along)
    const m = smoothstep(wd, wd * 0.55, q.d) * (gl.snout ? smoothstep(1.02, 0.9, q.along + 0.1) : 1)
    if (m > GLACIER.mask) {
      GLACIER.mask = m
      GLACIER.along = q.along * GLEN[gi].total
      GLACIER.across = q.d / wd
    }
  }
  return GLACIER
}

// ---------------------------------------------------------------------------------------------------------
// Colours

const C = (hex: string) => new THREE.Color(hex)
const PAL = {
  bad: { snow: C('#f4efe9'), rock: C('#b0968a'), rock2: C('#86716a'), soil: C('#d0a46c'), sage: C('#a3ab8c'), pine: C('#3e5646') },
  lake: { snow: C('#f3f8fc'), ice: C('#a3d4e8'), deep: C('#62a6c4'), moraine: C('#a39e95'), frost: C('#d9edf5') },
  alp: { snow: C('#fafbff'), rock: C('#868a94'), fir: C('#294836'), shade: C('#e1e8f4') },
  wood: { snow: C('#e4ecf4'), moss: C('#46765a'), teal: C('#33595b'), dark: C('#24423e') },
  rail: { snow: C('#eeebe7'), rock: C('#8c8074'), scrub: C('#76805c'), soot: C('#6a625b') },
  vol: { snow: C('#efefed'), basalt: C('#34363d'), basalt2: C('#4c4f59'), ochre: C('#dcae66'), rust: C('#b56a44'), moss: C('#6a9154') },
  coast: { snow: C('#f2f6f8'), granite: C('#6a737e'), granite2: C('#48515c'), dune: C('#c8b47c'), ice: C('#c4e2ec') },
  meadow: { grass: C('#b7c98f'), flower: C('#f3e2a6') },
  piste: { snow: C('#fbfdff'), edge: C('#bcd3ee') },
  moor: { snow: C('#f4f3fb'), heather: C('#7a6470'), straw: C('#a99b6c'), granite: C('#7d7b84'), juniper: C('#4e5a46') },
  candy: { frost: C('#fff2f7'), pink: C('#ffc6de'), mint: C('#bff2dc'), lilac: C('#dfc2ff'), choc: C('#8b5a3c'), lemon: C('#ffe796') },
  frost: { white: C('#f2fbff'), glacier: C('#9ad5ee'), deep: C('#4a95c8'), lilac: C('#c2b4ec'), silver: C('#cfd9e4') },
}

const tA = new THREE.Color()
const tB = new THREE.Color()
const tS = new THREE.Color()

/** Colour of direction k's land at a point: a snowy base with that land's own patches. up = normal's y. */
function landColor(k: number, x: number, z: number, h: number, up: number, n1: number, n2: number, out: THREE.Color) {
  const steep = smoothstep(0.93, 0.72, up)
  switch (k) {
    case 0: {
      const p = PAL.bad
      out.copy(p.snow)
      out.lerp(p.soil, smoothstep(0.2, 0.5, n2) * 0.5 * (1 - steep))
      out.lerp(p.sage, smoothstep(0.3, 0.6, -n2) * 0.35 * (1 - steep))
      out.lerp(p.pine, smoothstep(0.15, 0.5, -n1) * 0.5 * smoothstep(260, 170, h))
      tA.copy(p.rock).lerp(p.rock2, 0.5 + 0.5 * Math.sin(h * 0.16 + n2 * 2))
      return out.lerp(tA, Math.max(steep * 0.9, smoothstep(0.25, 0.55, n1) * 0.55))
    }
    case 1: {
      const p = PAL.lake
      out.copy(p.snow).lerp(p.frost, smoothstep(0.0, 0.5, n1) * 0.7)
      return out.lerp(p.moraine, Math.max(steep * 0.7, smoothstep(0.5, 0.8, n2) * 0.3))
    }
    case 2:
      // a patchwork of fields in a slightly rotated grid, hedges between them (carried on up the hills)
      return fieldColor('downs', x, z, n2, 1, out).lerp(PAL.alp.rock, steep * 0.5)
    case 3: {
      const p = PAL.alp
      out.copy(p.snow).lerp(p.shade, smoothstep(0.2, 0.7, n2) * 0.5)
      out.lerp(p.fir, smoothstep(-0.1, 0.3, n1) * smoothstep(300, 210, h) * (1 - steep * 0.5) * 0.85)
      return out.lerp(p.rock, steep * 0.85)
    }
    case 4: {
      const p = PAL.wood
      tA.copy(p.moss).lerp(p.teal, 0.5 + 0.5 * n2).lerp(p.dark, smoothstep(0.0, 0.5, n1) * 0.6)
      out.copy(p.snow).lerp(tA, smoothstep(-0.45, -0.05, n1 - n2 * 0.3) * smoothstep(340, 280, h) * 0.9)
      return out
    }
    case 5: {
      const p = PAL.rail
      out.copy(p.snow)
      out.lerp(p.scrub, smoothstep(0.05, 0.45, n1) * 0.55)
      out.lerp(p.soot, smoothstep(0.55, 0.85, n2) * 0.25)
      return out.lerp(p.rock, steep * 0.75)
    }
    case 6:
      // smaller, snowier fields with hedges round the village
      return fieldColor('village', x, z, n2, 1.35, out).lerp(PAL.alp.rock, steep * 0.6)
    case 7: {
      const p = PAL.vol
      out.copy(p.snow)
      // black lava tongues radiating from the volcano, thicker near it
      const dx = x - VOL_X, dz = z - VOL_Z
      const dv = Math.hypot(dx, dz)
      const flow = Math.sin(Math.atan2(dz, dx) * 9 + n1 * 3.5 + dv * 0.004)
      const near = smoothstep(1100, 450, dv)
      const lava = Math.max(smoothstep(0.55 - near * 0.7, 0.85 - near * 0.5, flow) * smoothstep(1300, 600, dv), smoothstep(0.35, 0.6, -n2) * 0.5)
      tA.copy(p.basalt).lerp(p.basalt2, 0.5 + 0.5 * n2)
      out.lerp(tA, Math.max(lava * 0.9, steep * 0.8))
      out.lerp(p.rust, smoothstep(0.55, 0.8, n1) * near * 0.6)
      out.lerp(p.ochre, smoothstep(0.65, 0.85, n1 + n2 * 0.3) * near * 0.5)
      return out.lerp(p.moss, smoothstep(0.25, 0.55, -n1) * smoothstep(150, 90, h) * 0.4 * (1 - lava))
    }
    case 8: {
      const p = PAL.coast
      out.copy(p.snow)
      out.lerp(p.dune, smoothstep(0.1, 0.5, n2) * smoothstep(40, 5, h) * 0.55)
      tA.copy(p.granite).lerp(p.granite2, 0.5 + 0.5 * n1)
      return out.lerp(tA, Math.max(steep, smoothstep(0.35, 0.65, n1) * 0.4))
    }
    case 9: {
      // the lighthouse coast's moor carried on: heather, straw grass and crowberry in small wind-thinned
      // patches of the snow, granite on the steeper ground
      const p = PAL.moor
      const n3 = noise(x * 0.06 + 3.3, z * 0.06 + 1.7)
      const moor = smoothstep(-0.08, 0.3, fbm(x * 0.016 + 1.7, z * 0.016 + 8.2, 2)) * smoothstep(270, 200, h)
      out.copy(p.snow).lerp(n3 > 0.25 ? p.heather : n3 < -0.3 ? p.juniper : p.straw, moor * (0.42 + 0.2 * Math.abs(n3)))
      return out.lerp(p.granite, Math.max(steep * 0.85, smoothstep(0.45, 0.7, n1) * 0.35))
    }
    case 10: {
      const p = PAL.candy
      out.copy(p.frost)
      const blob = Math.abs(Math.sin(Math.floor(x / 140 + n1 * 1.4) * 7.31 + Math.floor(z / 140 - n1) * 3.17)) % 1
      tA.copy(blob < 0.3 ? p.pink : blob < 0.55 ? p.mint : blob < 0.78 ? p.lilac : p.lemon)
      out.lerp(tA, smoothstep(-0.2, 0.3, n2) * 0.75)
      return out.lerp(p.choc, steep * 0.75)
    }
    default: {
      const p = PAL.frost
      out.copy(p.white).lerp(p.silver, smoothstep(0.2, 0.6, n2) * 0.4)
      out.lerp(p.glacier, smoothstep(0.1, 0.6, n1) * 0.45)
      out.lerp(p.lilac, smoothstep(0.25, 0.6, -n2) * 0.3)
      return out.lerp(p.deep, steep * 0.6)
    }
  }
}

/** Ground colour of the far land at (x, z) (height h, normal y = up), before the seam blend. */
function farColor(x: number, z: number, r: number, theta: number, h: number, up: number, out: THREE.Color) {
  const n1 = fbm(x * 0.0058 + 5.2, z * 0.0058 - 1.7, 3)
  const n2 = noise(x * 0.021 - 3.3, z * 0.021 + 8.1)
  const m = mix(x, z, theta)
  const k0 = m.k0, k1 = m.k1, w = m.w
  landColor(k0, x, z, h, up, n1, n2, out)
  if (w > 0.001) {
    landColor(k1, x, z, h, up, n1, n2, tB)
    out.lerp(tB, w)
  }
  // the world tree's meadow: frosted grass with a few flowers in its clearing
  const dk = Math.hypot(x - KNOLL.x, z - KNOLL.z)
  if (dk < 110) {
    tA.copy(PAL.meadow.grass).lerp(PAL.meadow.flower, smoothstep(0.35, 0.75, n2) * 0.45)
    out.lerp(tA, smoothstep(108, 72, dk) * (0.6 + 0.2 * n1))
  }
  // the ski runs where they come down off the mountain to the lift's base station
  const pz = pisteAt(x, z)
  if (pz.m > 0 || pz.edge > 0) out.lerp(PAL.piste.edge, pz.edge * 0.5).lerp(PAL.piste.snow, pz.m)
  // high ground gets snowier, whatever the land
  tS.copy(k0 === 10 || k1 === 10 ? PAL.candy.frost : PAL.alp.snow)
  out.lerp(tS, smoothstep(300, 420, h) * 0.7 * smoothstep(0.75, 0.9, up))
  // lakes and glaciers
  const lk = lakeAt(x, z)
  if (lk > 0) {
    tA.copy(PAL.lake.ice).lerp(PAL.lake.deep, smoothstep(-0.1, 0.5, n2) * 0.45).lerp(PAL.lake.frost, smoothstep(0.3, 0.7, n1) * 0.5)
    out.lerp(tA, lk)
  }
  const g = glacierAt(x, z)
  if (g.mask > 0) {
    const crev = smoothstep(0.9, 0.98, Math.sin(g.along * 0.11 + n1 * 4 + g.across * 2.5)) * smoothstep(0.95, 0.5, g.across)
    const moraine = smoothstep(0.62, 0.8, g.across) * smoothstep(1.0, 0.85, g.across)
    tA.copy(PAL.frost.white).lerp(PAL.frost.glacier, 0.3 + 0.3 * n2).lerp(PAL.frost.deep, crev * 0.6).lerp(PAL.lake.moraine, moraine * 0.7)
    out.lerp(tA, g.mask)
  }
  // the coast: granite cliffs and a white ice-foot at the waterline
  const s = seaMask(r, theta)
  if (s > 0.02) {
    tA.copy(PAL.coast.granite).lerp(PAL.coast.granite2, 0.5 + 0.5 * n1)
    out.lerp(tA, smoothstep(0.02, 0.35, s) * (0.55 + 0.45 * smoothstep(0.85, 0.6, up)))
    out.lerp(PAL.coast.ice, smoothstep(SEA_Y + 5, SEA_Y + 1, h))
  }
  // the far lowlands fade toward plain snow under the haze
  return out.lerp(PAL.alp.snow, smoothstep(2600, 4200, r) * 0.55)
}

// ---------------------------------------------------------------------------------------------------------
// The ring mesh

type Band = { n: number; rows: number[] }

function bands(): Band[] {
  const make = (n: number, from: number, to: number, k: number) => {
    const rows: number[] = []
    for (let r = from; r < to; r += k * r * (TAU / n)) rows.push(Math.round(r * 10) / 10)
    rows.push(to)
    return { n, rows }
  }
  return [
    { n: 1440, rows: [860, 866, 872, 878, 884, 890, 897, 904, 912] },
    make(720, 924, 1430, 1.45),
    make(360, 1470, 2700, 1.0),
    { n: 120, rows: [2900, 3250, 3750, 4400, 5300, FAR_OUT] },
  ]
}

/** Build the far ring: positions, smooth normals and vertex colours (≈ 53k vertices, ≈ 104k triangles). */
export function buildFarRing() {
  prepareFarLand()
  const B = bands()
  let nv = 0
  for (const b of B) nv += b.rows.length * b.n
  const pos = new Float32Array(nv * 3)
  const meta = new Float32Array(nv * 2) // r, theta per vertex (for colouring)
  const idx: number[] = []
  const rowStart: { start: number; n: number }[] = []
  let v = 0
  for (const b of B) {
    const span = TAU / b.n
    for (const r of b.rows) {
      rowStart.push({ start: v, n: b.n })
      for (let i = 0; i < b.n; i++) {
        const theta = (i / b.n) * TAU
        const [x, z] = atClock(theta, r)
        pos[v * 3] = x
        pos[v * 3 + 1] = farHeight(x, z, span)
        pos[v * 3 + 2] = z
        meta[v * 2] = r
        meta[v * 2 + 1] = theta
        v++
      }
    }
  }
  // strips between consecutive rows (zippers where the angular resolution drops)
  for (let k = 0; k < rowStart.length - 1; k++) {
    const A = rowStart[k], Bn = rowStart[k + 1]
    if (A.n === Bn.n) {
      for (let i = 0; i < A.n; i++) {
        const j = (i + 1) % A.n
        const a0 = A.start + i, a1 = A.start + j, b0 = Bn.start + i, b1 = Bn.start + j
        idx.push(a0, a1, b0, a1, b1, b0)
      }
    } else {
      const ratio = A.n / Bn.n
      const mid = Math.floor(ratio / 2)
      for (let j = 0; j < Bn.n; j++) {
        const b0 = Bn.start + j, b1 = Bn.start + ((j + 1) % Bn.n)
        const a = (m: number) => A.start + ((j * ratio + m) % A.n)
        for (let m = 0; m < mid; m++) idx.push(a(m), a(m + 1), b0)
        idx.push(a(mid), b1, b0)
        for (let m = mid; m < ratio; m++) idx.push(a(m), a(m + 1), b1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // colours need the normals (slope)
  const nrm = g.attributes.normal as THREE.BufferAttribute
  const colors = new Float32Array(nv * 3)
  const c = new THREE.Color()
  const e = new THREE.Color()
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    const r = meta[i * 2], theta = meta[i * 2 + 1]
    if (r <= SEAM) biomeColor(x, z, c)
    else {
      farColor(x, z, r, theta, y, nrm.getY(i), c)
      const t = smoothstep(SEAM, 960, r)
      if (t < 1) {
        const n = rowOf(rowStart, i)
        edgeColor(theta, TAU / n, e)
        c.lerp(e, 1 - t)
      }
    }
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeBoundingSphere()
  return g
}

function rowOf(rows: { start: number; n: number }[], i: number) {
  for (let k = rows.length - 1; k >= 0; k--) if (i >= rows[k].start) return rows[k].n
  return rows[0].n
}

/** Edge colour of the real ground at angle theta (for blending things that meet the seam). */
export function seamColor(theta: number, out: THREE.Color) {
  edges()
  return edgeColor(theta, TAU / 720, out)
}
