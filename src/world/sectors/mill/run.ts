/**
 * The sled run (sled.md §3–§4, §9 "Course data"): the centreline down from the downs to Elsewhere, its profile, the
 * sections, the obstacles, the safe line, the analytic surface the sled rides, and the terrain carve under it.
 *
 * Pure: no three, no React and no imports, so the biome, the layout, the course art, the activity, the tests and
 * `scripts/sled-sim.ts` (plain `node`) all load the same numbers.
 *
 * Frames:
 * - World x, z (y up). Sector 2's frame: u out along 2 o'clock, v across (+ toward 3 o'clock):
 *   x = 0.866u + 0.5v, z = −0.5u + 0.866v.
 * - The course frame (s, d): s is the arc length from the top (0) to the run end (RUN_LEN), d the lateral offset,
 *   + to the rider's right (the river side, −v). The right normal is R = (−tz, tx). The start platform runs from
 *   s −8 to 12; before 0 and after RUN_LEN the centreline carries straight on.
 */

export const RUN_LEN = 506
export const FINISH_S = 498
/** Soft powder from the run's edge (|d| = halfWidth) out to the crash line. */
export const SHOULDER = 2.5
/** The start platform, flat (s). */
export const PLATFORM = { s0: -8, s1: 12 } as const
/** How far the snow under the run sits below the ribbon's surface (the terrain carve's target is surfaceY − this). */
export const RIBBON_LIFT = 0.12

export type SectionId = 'hilltop' | 'village' | 'birches' | 'bench' | 'steep' | 'hedgerows' | 'lane'
export const SECTIONS: readonly { id: SectionId; s0: number; s1: number; width: number; edge: 'trees' | 'wall' | 'posts' }[] = [
  { id: 'hilltop', s0: 0, s1: 60, width: 18, edge: 'trees' },
  { id: 'village', s0: 60, s1: 105, width: 16, edge: 'trees' },
  { id: 'birches', s0: 105, s1: 175, width: 14, edge: 'trees' },
  { id: 'bench', s0: 175, s1: 228, width: 16, edge: 'trees' },
  { id: 'steep', s0: 228, s1: 315, width: 18, edge: 'trees' },
  { id: 'hedgerows', s0: 315, s1: 470, width: 14, edge: 'posts' },
  { id: 'lane', s0: 470, s1: RUN_LEN, width: 12, edge: 'posts' },
]
export function sectionAt(s: number): SectionId {
  for (let i = SECTIONS.length - 1; i > 0; i--) if (s >= SECTIONS[i].s0) return SECTIONS[i].id
  return 'hilltop'
}

export type ObstacleKind = 'fir' | 'birch' | 'boulder' | 'post' | 'wall' | 'hedge' | 'log' | 'bale' | 'cart' | 'snowman'
/** A circle at (s, d), or a capsule from (s, d) to (s2, d2). `r` is the hit radius; `scale` the drawn size (m). */
export type Obstacle =
  | { id: string; kind: ObstacleKind; s: number; d: number; r: number; scale?: number; seed?: number; s2?: undefined; d2?: undefined }
  | { id: string; kind: ObstacleKind; s: number; d: number; s2: number; d2: number; r: number; scale?: number; seed?: number }

const circle = (id: string, kind: ObstacleKind, s: number, d: number, r: number, scale?: number): Obstacle => ({ id, kind, s, d, r, scale, seed: Math.round(s * 7 + d * 13) })
const capsule = (id: string, kind: ObstacleKind, s: number, d: number, s2: number, d2: number, r: number): Obstacle => ({ id, kind, s, d, s2, d2, r, seed: Math.round(s * 7 + d * 13) })

/** The obstacle table (sled.md §3.4), sorted by s (a capsule by its middle). */
export const OBSTACLES: readonly Obstacle[] = [
  circle('F1', 'fir', 74, -2.5, 1.2, 5.5),
  circle('F2', 'fir', 89, 3.0, 1.2, 6),
  circle('F3', 'fir', 103, -1.5, 1.2, 6.5),
  circle('B1a', 'birch', 119, 4.0, 0.3), circle('B1b', 'birch', 120, 0.6, 0.3), circle('B1c', 'birch', 121.5, 2.3, 0.3),
  circle('B2a', 'birch', 137, -4.0, 0.3), circle('B2b', 'birch', 138, -0.6, 0.3), circle('B2c', 'birch', 139.5, -2.3, 0.3),
  circle('B3a', 'birch', 156, 3.6, 0.3), circle('B3b', 'birch', 157, 0.0, 0.3), circle('B3c', 'birch', 158.5, 1.8, 0.3),
  circle('B4a', 'birch', 175, -3.6, 0.3), circle('B4b', 'birch', 176, 0.0, 0.3), circle('B4c', 'birch', 177.5, -1.8, 0.3),
  circle('Ga', 'fir', 196, -1.4, 1.2, 5.5), circle('Gb', 'fir', 197.5, 1.4, 1.2, 6), circle('Gc', 'fir', 200.5, 0, 1.2, 6.5), circle('Gd', 'fir', 203, -0.6, 1.0, 5),
  circle('gate-l', 'post', 222, -2.8, 0.35), circle('gate-r', 'post', 222, 2.8, 0.35),
  capsule('wall-l', 'wall', 222, -3.2, 222, -10.5, 0.4), capsule('wall-r', 'wall', 222, 3.2, 222, 10.5, 0.4),
  circle('K', 'boulder', 250, -3.8, 1.5, 3),
  circle('F4a', 'fir', 276, 1.0, 1.3, 7), circle('F4b', 'fir', 277.5, 4.0, 1.3, 7),
  capsule('L', 'log', 298, -11.5, 300, -1.2, 0.4),
  capsule('R1-l', 'hedge', 330, -6.4, 330, -11, 0.8), capsule('R1-r', 'hedge', 330, 2.4, 330, 11, 0.8),
  circle('H1', 'bale', 352, 2.5, 0.8), circle('H2', 'bale', 361, -3.0, 0.8),
  capsule('R2-l', 'hedge', 384, -0.9, 384, -11, 0.8), capsule('R2-r', 'hedge', 384, 6.9, 384, 11, 0.8),
  capsule('C', 'cart', 410, -1.2, 410, 1.2, 1.0),
  capsule('R3-l', 'hedge', 435, -5.9, 435, -11, 0.8), capsule('R3-r', 'hedge', 435, 0.9, 435, 11, 0.8),
  circle('S', 'snowman', 458, -1.8, 0.65),
  circle('lane-l', 'post', 484, -2.6, 0.3), circle('lane-r', 'post', 484, 2.6, 0.3),
  capsule('lane-hl', 'hedge', 484, -3.3, 484, -10, 0.8), capsule('lane-hr', 'hedge', 484, 3.3, 484, 10, 0.8),
  circle('arch-l', 'post', 498, -7.5, 0.3), circle('arch-r', 'post', 498, 7.5, 0.3),
].sort((a, b) => midS(a) - midS(b))
/** An obstacle's s, or a capsule's middle. */
export function midS(o: Obstacle): number {
  return o.s2 === undefined ? o.s : (o.s + o.s2) / 2
}

/** The designed safe line (s, d): the autopilot, the golden trail and the bots follow it. Smoothstep between points. */
export const SAFE_LINE: readonly (readonly [number, number])[] = [
  [0, 0], [60, 0], [74, 0.8], [89, -0.3], [103, 1.3], [120, -1.6], [138, 1.6], [157, -1.8], [176, 1.8], [198, 4.3], [222, 0.3],
  [250, 0.3], [276, -2.3], [299, 0.9], [330, -1.5], [352, -0.8], [361, 0.2], [384, 3.0], [410, 4.2], [435, -2.5], [458, 0.6],
  [484, 0], [RUN_LEN, 0],
]

export interface RunFrame {
  x: number
  z: number
  tx: number
  tz: number
  rx: number
  rz: number
}

// ---------------------------------------------------------------------------------------------------------------------
// The centreline: a centripetal Catmull-Rom through the control points (sector u, v), resampled every 1 m

const SA = 0.8660254037844386, CA = 0.5
/** The Mill POI centre (sector u 330, v 0). The pad's ring factor is measured from here, as shape.ts's freeMask does. */
export const POI_X = 330 * SA, POI_Z = -330 * CA
const G = 9.81

/** Control points (u, v), sled.md §4.2. */
const CP: readonly (readonly [number, number])[] = [
  [840, 6], [828, 4], [816, 0], [803, -6], [790, -14], [776, -18], [762, -16], [750, -12], [738, -10], [726, -12], [714, -16],
  [702, -14], [692, -7], [684, 2], [675, 10], [664, 15], [652, 14], [642, 8], [632, 0], [620, -7], [608, -12], [596, -15],
  [584, -17], [572, -17], [560, -15], [547, -10], [534, -4], [521, -1], [508, -5], [495, -12], [482, -16], [469, -13],
  [457, -6], [445, -1], [432, 2], [419, 4], [406, 6], [394, 7], [384, 7], [376, 7], [370, 7],
]

function catmullRom(p0: readonly number[], p1: readonly number[], p2: readonly number[], p3: readonly number[], t: number): [number, number] {
  const d = (a: readonly number[], b: readonly number[]) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5)
  const t0 = 0, t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), tt = t1 + (t2 - t1) * t
  const L = (a: readonly number[], b: readonly number[], ta: number, tb: number): [number, number] => [
    ((tb - tt) * a[0] + (tt - ta) * b[0]) / (tb - ta),
    ((tb - tt) * a[1] + (tt - ta) * b[1]) / (tb - ta),
  ]
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3)
  return L(L(A1, A2, t0, t2), L(A2, A3, t1, t3), t1, t2)
}

const { PX, PZ } = (() => {
  const dense: [number, number][] = []
  const toXZ = (p: readonly number[]): [number, number] => [p[0] * SA + p[1] * CA, -p[0] * CA + p[1] * SA]
  for (let i = 0; i < CP.length - 1; i++) {
    const p1 = CP[i], p2 = CP[i + 1]
    const p0 = i > 0 ? CP[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]]
    const p3 = i + 2 < CP.length ? CP[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]]
    for (let k = 0; k < 200; k++) dense.push(toXZ(catmullRom(p0, p1, p2, p3, k / 200)))
  }
  dense.push(toXZ(CP[CP.length - 1]))
  const xs = [dense[0][0]], zs = [dense[0][1]]
  let acc = 0
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i], l = Math.hypot(b[0] - a[0], b[1] - a[1])
    let rem = l
    while (acc + rem >= 1) {
      const f = (l - rem + (1 - acc)) / l
      xs.push(a[0] + (b[0] - a[0]) * f)
      zs.push(a[1] + (b[1] - a[1]) * f)
      rem -= 1 - acc
      acc = 0
    }
    acc += rem
  }
  return { PX: Float64Array.from(xs), PZ: Float64Array.from(zs) }
})()
/** Samples along the centreline, one per metre (s = 0 … RUN_LEN). */
export const SAMPLES = PX.length
const N = SAMPLES, LAST = N - 1

const TX = new Float64Array(N), TZ = new Float64Array(N)
for (let i = 0; i < N; i++) {
  const a = Math.max(0, i - 1), b = Math.min(LAST, i + 1)
  const dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], l = Math.hypot(dx, dz)
  TX[i] = dx / l
  TZ[i] = dz / l
}
/** Signed curvature per sample, + bending right: the turn between the tangents 3 m behind and 3 m ahead. */
const CV = new Float64Array(N)
for (let i = 0; i < N; i++) {
  const a = Math.max(0, i - 3), b = Math.min(LAST, i + 3)
  CV[i] = (TX[a] * TZ[b] - TZ[a] * TX[b]) / (b - a)
}

// The profile: grade segments [s end, grade] from 51.2 m at the top, smoothed by a ±10 m moving average.
const SEGS: readonly (readonly [number, number])[] = [[12, 0.0], [60, 0.14], [105, 0.02], [175, 0.21], [228, 0.025], [315, 0.24], [345, 0.06], [9999, 0.031]]
export const START_H = 51.2
const H = (() => {
  const raw = [START_H]
  for (let s = 1; s < N; s++) {
    let g = 0
    for (const q of SEGS) if (s - 1 < q[0]) { g = q[1]; break }
    raw.push(raw[s - 1] - g)
  }
  const h = new Float64Array(N)
  for (let s = 0; s < N; s++) {
    let t = 0
    for (let k = -10; k <= 10; k++) t += raw[Math.min(LAST, Math.max(0, s + k))]
    h[s] = t / 21
  }
  return h
})()

/** Linear read of a per-metre table, clamped at both ends. */
function at(arr: Float64Array, s: number): number {
  const i = s < 0 ? 0 : s >= LAST - 1 ? LAST - 1 : Math.floor(s)
  const f = s - i < 0 ? 0 : s - i > 1 ? 1 : s - i
  return arr[i] + (arr[i + 1] - arr[i]) * f
}

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The run's half-width: full widths by section, lerped over the last 10 m before each change (sled.md §3.5). */
const WS: readonly (readonly [number, number])[] = [[0, 18], [60, 16], [105, 14], [175, 16], [228, 18], [315, 14], [470, 12], [9999, 12]]
export function halfWidth(s: number): number {
  for (let i = 1; i < WS.length; i++) {
    if (s < WS[i][0]) {
      const w0 = WS[i - 1][1], w1 = WS[i][1], e = WS[i][0]
      return (s > e - 10 ? w0 + ((w1 - w0) * (s - (e - 10))) / 10 : w0) / 2
    }
  }
  return 6
}

/** The profile height (m) at s, before the bank, the cross-section and the pad's ring. */
export function profileH(s: number): number {
  return at(H, s)
}
/** The grade at s, + downhill (rise over run). */
export function gradeAt(s: number): number {
  return at(H, s - 0.5) - at(H, s + 0.5)
}
/** The signed curvature at s (1/m), + bending right. 0 off the ends. */
export function curvatureAt(s: number): number {
  return s <= 0 || s >= LAST ? 0 : at(CV, s)
}

// The bank: superelevation c·v_ref²/g, clamped to ±12%, smoothed over ±5 m. v_ref is a straight-line descent with the
// sled's own forces (kicks hold it above 6 m/s), close enough to the autopilot's speeds for the look of a banked bend.
export const VREF = (() => {
  const v = new Float64Array(N)
  let sp = 4
  for (let i = 0; i < N; i++) {
    v[i] = sp
    for (let k = 0; k < 4; k++) {
      const s = i + k / 4
      const a = G * gradeAt(s) - 0.025 * G - 0.0032 * sp * sp - (sp > 14.5 ? 0.15 * (sp - 14.5) ** 2 : 0)
      sp = Math.max(6, Math.sqrt(Math.max(0, sp * sp + 2 * a * 0.25)))
    }
  }
  return v
})()
const BANK = (() => {
  const raw = new Float64Array(N)
  for (let i = 0; i < N; i++) raw[i] = Math.max(-0.12, Math.min(0.12, (CV[i] * VREF[i] * VREF[i]) / G))
  const b = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    let t = 0
    for (let k = -5; k <= 5; k++) t += raw[Math.min(LAST, Math.max(0, i + k))]
    b[i] = t / 11
  }
  return b
})()
/** The bank at s: the outside of a bend is up to 12% higher. y falls by bank·d across the run. */
export function bankAt(s: number): number {
  return s <= 0 || s >= LAST ? 0 : at(BANK, s)
}

/** The centreline frame at s: position, unit tangent and right normal. Straight on past either end. No allocation. */
export function frameAt(s: number, out: RunFrame): RunFrame {
  if (s <= 0) {
    out.tx = TX[0]
    out.tz = TZ[0]
    out.x = PX[0] + s * out.tx
    out.z = PZ[0] + s * out.tz
  } else if (s >= LAST) {
    out.tx = TX[LAST]
    out.tz = TZ[LAST]
    out.x = PX[LAST] + (s - LAST) * out.tx
    out.z = PZ[LAST] + (s - LAST) * out.tz
  } else {
    const i = Math.floor(s), f = s - i
    out.x = PX[i] + (PX[i + 1] - PX[i]) * f
    out.z = PZ[i] + (PZ[i + 1] - PZ[i]) * f
    const tx = TX[i] + (TX[i + 1] - TX[i]) * f, tz = TZ[i] + (TZ[i + 1] - TZ[i]) * f
    const l = Math.hypot(tx, tz)
    out.tx = tx / l
    out.tz = tz / l
  }
  out.rx = -out.tz
  out.rz = out.tx
  return out
}

/** The shoulder's rise across the cross-section: 0 on the groomed run, 0.25 m at the crash line. */
export function crossRise(d: number, w: number): number {
  return 0.25 * ss(w, w + SHOULDER, Math.abs(d))
}
/** The pad's ring factor at a world point: 1 in open country, falling to 0 at Elsewhere's flat pad (shape.ts freeMask). */
export function ringAt(x: number, z: number): number {
  return ss(44, 66, Math.hypot(x - POI_X, z - POI_Z))
}
/** The run's surface at (s, d) before the ring: profile − bank·d + shoulder rise. */
function openY(s: number, d: number, w: number): number {
  return at(H, s) - bankAt(s) * d + crossRise(d, w)
}

const F = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 } as RunFrame
/**
 * The ribbon's surface height at (s, d). In open country it is the profile, banked, with the shoulder rise. The snow
 * under it is carved to RIBBON_LIFT below, and inside the pad's ring the world scales that carve by freeMask, so here
 * the surface is (open − lift)·ring + lift: always exactly RIBBON_LIFT above the ground (sled.md §3.1, §4.4).
 */
export function surfaceY(s: number, d: number): number {
  frameAt(s, F)
  return (openY(s, d, halfWidth(s)) - RIBBON_LIFT) * ringAt(F.x + F.rx * d, F.z + F.rz * d) + RIBBON_LIFT
}

/** World position of (s, d) on the surface. */
export function toWorld(s: number, d: number, out: { x: number; y: number; z: number }): void {
  frameAt(s, F)
  const x = F.x + F.rx * d, z = F.z + F.rz * d
  out.x = x
  out.z = z
  out.y = (openY(s, d, halfWidth(s)) - RIBBON_LIFT) * ringAt(x, z) + RIBBON_LIFT
}

/** The safe line's d at s (smoothstep between the SAFE_LINE points). */
export function safeLineD(s: number): number {
  const L = SAFE_LINE
  for (let i = 1; i < L.length; i++) {
    if (s <= L[i][0]) {
      const s0 = L[i - 1][0], d0 = L[i - 1][1], s1 = L[i][0], d1 = L[i][1]
      let f = (s - s0) / (s1 - s0)
      f = f < 0 ? 0 : f > 1 ? 1 : f
      return d0 + (d1 - d0) * f * f * (3 - 2 * f)
    }
  }
  return 0
}

/** An obstacle's world shape: out[0..1] the circle centre (or the capsule's first end) x, z; out[2..3] the second end. */
export function obstacleWorld(o: Obstacle, out: Float32Array | Float64Array | number[]): void {
  frameAt(o.s, F)
  out[0] = F.x + F.rx * o.d
  out[1] = F.z + F.rz * o.d
  if (o.s2 === undefined) {
    out[2] = out[0]
    out[3] = out[1]
  } else {
    frameAt(o.s2, F)
    out[2] = F.x + F.rx * o.d2
    out[3] = F.z + F.rz * o.d2
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// courseUV: (s, d) at a world point, from a 2 m grid over the corridor in the sector frame (sled.md §4.4)

/**
 * The band: |d| ≤ halfWidth + BAND, s from BAND_S0 to BAND_S1. The grid covers it and 4 m more behind the start
 * (GRID_S0), so every 2 m cell the carve's fade over the platform's back edge reaches (s −20 … −8) has its four corners:
 * a cell short of one there dropped the carve at 4–9% weight, a 0.5 m step in the backdrop's ground behind the start.
 */
const BAND = 18, BAND_S0 = -20, BAND_S1 = LAST + 10, GRID_S0 = BAND_S0 - 4
const CELL = 2
/** The grid's box in the sector frame (u, v). A caller with u, v in hand tests this before courseAtUV. */
export const COURSE_BOX = (() => {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9
  const f = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 } as RunFrame
  for (let s = GRID_S0; s <= BAND_S1; s += 1) {
    frameAt(s, f)
    const e = halfWidth(s) + BAND + 2
    for (const d of [-e, e]) {
      const x = f.x + f.rx * d, z = f.z + f.rz * d
      const u = x * SA - z * CA, v = x * CA + z * SA
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
  }
  return { u0: Math.floor(u0 / CELL) * CELL, u1: Math.ceil(u1 / CELL) * CELL, v0: Math.floor(v0 / CELL) * CELL, v1: Math.ceil(v1 / CELL) * CELL }
})()
const NU = (COURSE_BOX.u1 - COURSE_BOX.u0) / CELL + 1, NV = (COURSE_BOX.v1 - COURSE_BOX.v0) / CELL + 1
let GS: Float32Array | null = null, GD: Float32Array | null = null

/**
 * Newton steps from a guess (s, d) toward the (s, d) whose world point is (x, z), with the frame's own Jacobian
 * (∂p/∂s by a central difference, ∂p/∂d = R), so it inverts toWorld exactly even on the inside of a tight bend.
 */
function project(x: number, z: number, s: number, d: number, steps: number, o: { s: number; d: number }): void {
  const h = 0.05
  for (let k = 0; k < steps; k++) {
    frameAt(s + h, F)
    const ax = F.x + F.rx * d, az = F.z + F.rz * d
    frameAt(s - h, F)
    const bx = F.x + F.rx * d, bz = F.z + F.rz * d
    frameAt(s, F)
    const ex = x - (F.x + F.rx * d), ez = z - (F.z + F.rz * d)
    const sx = (ax - bx) / (2 * h), sz = (az - bz) / (2 * h)
    const det = sx * F.rz - F.rx * sz
    if (det < 0.1) break
    s += (ex * F.rz - F.rx * ez) / det
    d += (sx * ez - ex * sz) / det
  }
  o.s = s
  o.d = d
}

function buildGrid() {
  const n = NU * NV
  const gs = new Float32Array(n).fill(NaN), gd = new Float32Array(n).fill(NaN)
  const best = new Float32Array(n).fill(Infinity)
  const f = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 } as RunFrame
  // splat every 0.25 m of s along the normal, keeping each node's nearest-to-centreline sample
  for (let s = GRID_S0; s <= BAND_S1; s += 0.25) {
    frameAt(s, f)
    const e = halfWidth(s) + BAND + 1
    for (let d = -e; d <= e; d += 0.5) {
      const x = f.x + f.rx * d, z = f.z + f.rz * d
      const iu = Math.round((x * SA - z * CA - COURSE_BOX.u0) / CELL), iv = Math.round((x * CA + z * SA - COURSE_BOX.v0) / CELL)
      if (iu < 0 || iv < 0 || iu >= NU || iv >= NV) continue
      const k = iv * NU + iu
      if (Math.abs(d) < best[k]) {
        best[k] = Math.abs(d)
        gs[k] = s
        gd[k] = d
      }
    }
  }
  // then project each node exactly onto the centreline from its splatted guess
  const o = { s: 0, d: 0 }
  for (let iv = 0; iv < NV; iv++) {
    for (let iu = 0; iu < NU; iu++) {
      const k = iv * NU + iu
      if (gs[k] !== gs[k]) continue
      const u = COURSE_BOX.u0 + iu * CELL, v = COURSE_BOX.v0 + iv * CELL
      project(u * SA + v * CA, -u * CA + v * SA, gs[k], gd[k], 4, o)
      if (Math.abs(o.d) <= halfWidth(o.s) + BAND && o.s >= GRID_S0 && o.s <= BAND_S1) {
        gs[k] = o.s
        gd[k] = o.d
      } else {
        gs[k] = NaN
        gd[k] = NaN
      }
    }
  }
  GS = gs
  GD = gd
}

/**
 * The course coordinates of a sector-frame point: false outside the band (|d| beyond halfWidth + 18, or s before −24
 * or past the end + 10). A bilinear read of the grid, then two Newton steps, so a round trip through toWorld comes back
 * within a few millimetres. Allocation-free; builds the grid (a few ms) on the first call.
 */
export function courseAtUV(u: number, v: number, out: { s: number; d: number }): boolean {
  const fu = (u - COURSE_BOX.u0) / CELL, fv = (v - COURSE_BOX.v0) / CELL
  if (!(fu >= 0 && fv >= 0 && fu < NU - 1 && fv < NV - 1)) return false
  if (GS === null) buildGrid()
  const gs = GS as Float32Array, gd = GD as Float32Array
  const i = Math.floor(fu), j = Math.floor(fv), k = j * NU + i
  const s00 = gs[k], s10 = gs[k + 1], s01 = gs[k + NU], s11 = gs[k + NU + 1]
  if (s00 !== s00 || s10 !== s10 || s01 !== s01 || s11 !== s11) return false
  const a = fu - i, b = fv - j
  const s = (s00 * (1 - a) + s10 * a) * (1 - b) + (s01 * (1 - a) + s11 * a) * b
  const d = (gd[k] * (1 - a) + gd[k + 1] * a) * (1 - b) + (gd[k + NU] * (1 - a) + gd[k + NU + 1] * a) * b
  // where the band folds (the inside of a tight bend), the step can jump: keep the bilinear guess then
  project(u * SA + v * CA, -u * CA + v * SA, s, d, 2, out)
  if (Math.abs(out.s - s) > 2 || Math.abs(out.d - d) > 2) {
    out.s = s
    out.d = d
  }
  return true
}

/** The course coordinates of a world point (see courseAtUV). */
export function courseUV(x: number, z: number, out: { s: number; d: number }): boolean {
  return courseAtUV(x * SA - z * CA, x * CA + z * SA, out)
}

const CU = { s: 0, d: 0 }
/** True where a world point is on the run, its shoulders or within `margin` m beyond the run's edge (|d| < w + margin). */
export function inCorridor(x: number, z: number, margin: number): boolean {
  return courseUV(x, z, CU) && CU.s >= BAND_S0 && CU.s <= LAST + 2 && Math.abs(CU.d) < halfWidth(CU.s) + margin
}

/**
 * The terrain carve at a sector-frame point (sled.md §4.4): false where the run leaves the ground alone. Otherwise
 * `out.h` is the ground's target height before the pad's ring (surface − RIBBON_LIFT) and `out.w` how much of it to
 * take: 1 out to w + 3.5, easing to 0 at w + 15.5 (sooner on the inside of a tight bend, before the band folds), and
 * along s over the platform's back edge (s −20 … −8). The biome takes mix(h, out.h − edgeHill − drift, out.w).
 */
export function carveAtUV(u: number, v: number, out: { h: number; w: number }): boolean {
  if (!courseAtUV(u, v, CU)) return false
  const s = CU.s, d = CU.d, ad = Math.abs(d)
  if (s > LAST + 8) return false
  const w = halfWidth(s), c = curvatureAt(s)
  let e1 = w + 15.5
  if (c * d > 0) e1 = Math.min(e1, 0.92 / Math.abs(c))
  const e0 = Math.min(w + 3.5, e1 - 3)
  let k = ss(e1, e0, ad)
  if (s < PLATFORM.s0) k *= ss(-20, PLATFORM.s0, s)
  if (k <= 0) return false
  out.h = openY(s, d, w) - RIBBON_LIFT
  out.w = k
  return true
}
