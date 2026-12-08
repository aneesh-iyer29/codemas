/**
 * Biome for the lake sector (1 o'clock): "Glacier Lakelands". A shallow glacial basin holding a chain of
 * frozen lakes (flat-floored basins, so the sector's ice sheets lie dead level on them), hummocky moraine,
 * a sinuous esker, a lateral moraine and a terminal moraine that dams the Upper Tarn. From r ≈ 480 the land
 * climbs to a glacier shelf; the Icefall pours over its lip, and behind it a glacier tongue fills a trough in
 * the hills: terraced ice cliffs, a convex ice surface, gravel lateral moraines.
 *
 * The lake / ridge / glacier geometry is exported so the sector can lay ice sheets and props on it.
 * Pure: imports only util, three types and lib/config (shape.ts imports this file).
 */
import type * as THREE from 'three'
import { type Biome, edgeHill, fbm, lerp, noise, smoothstep } from './util'

const A1 = Math.PI / 6 // the sector's centre line (clockwise from −Z)
const DEG = Math.PI / 180
const { sin, cos, sqrt, abs, atan2, max, min } = Math

/** World [x, z] at radius r, `offDeg` degrees clockwise from the lake sector's centre line. */
export function lakeXZ(r: number, offDeg: number): [number, number] {
  const a = A1 + offDeg * DEG
  return [sin(a) * r, -cos(a) * r]
}

/** The soft drifts groundHeight adds under every biome (mirrors shape.ts) — cancelled on lake floors. */
const drift = (x: number, z: number) => 0.38 * sin(x * 0.075 + 1.3) * cos(z * 0.068) + 0.22 * sin(x * 0.19 + z * 0.16) + 0.1 * sin(z * 0.43 - x * 0.31)

// ---------------------------------------------------------------------------------------------------------
// Lakes: wobbly ellipses with a flat floor at `level` (absolute height) and a smooth shore `bank` m wide.

export type Lake = {
  id: string
  cx: number
  cz: number
  /** unit vector of the major (a) axis; the minor axis is (−az, ax) */
  ax: number
  az: number
  a: number
  b: number
  bank: number
  level: number
  w: readonly number[]
  R2: number
}

function mkLake(id: string, r: number, offDeg: number, a: number, b: number, bank: number, level: number, seed: number, tiltDeg = 0): Lake {
  const [cx, cz] = lakeXZ(r, offDeg)
  const ang = A1 + (offDeg + tiltDeg) * DEG
  const R = max(a, b) * 1.18 + bank + 2
  return { id, cx, cz, ax: sin(ang), az: -cos(ang), a, b, bank, level, w: [0.055, seed, 0.03, seed * 1.7 + 1, 0.045, seed * 2.9 + 2], R2: R * R }
}

export const LAKES: Lake[] = [
  mkLake('long', 205, -7.2, 52, 11.5, 8, -1.9, 1.3),
  mkLake('mirror', 142, 7.6, 9.5, 8.5, 6.5, -1.7, 4.1),
  mkLake('twinA', 246, 9.2, 10.5, 9, 7, -1.8, 2.2),
  mkLake('twinB', 271, 8.5, 8, 7, 6.5, -1.6, 5.7),
  mkLake('tarn', 481, 1.6, 37, 36, 12, 0.4, 3.3),
  mkLake('pool', 398, 8.8, 6.5, 5.5, 5, -1.1, 0.7),
]
export const lakeById = (id: string) => LAKES.find((l) => l.id === id)!

/** World x, z at metres u along a lake's long axis and v across it (+ toward positive off). */
export function lakeUV(L: Lake, u: number, v: number): [number, number] {
  return [L.cx + u * L.ax - v * L.az, L.cz + u * L.az + v * L.ax]
}

/** Edge of a lake's floor in its normalised frame (1 = the plain ellipse) at angle th. */
export function lakeEdge(L: Lake, th: number) {
  const w = L.w
  return 1 + w[0] * sin(3 * th + w[1]) + w[2] * sin(5 * th + w[3]) + w[4] * sin(2 * th + w[5])
}

/** Approximate signed distance (m) from a lake's flat-floor edge: negative inside. */
export function lakeDist(L: Lake, x: number, z: number) {
  const dx = x - L.cx, dz = z - L.cz
  const u = dx * L.ax + dz * L.az
  const v = dz * L.ax - dx * L.az
  const nu = u / L.a, nv = v / L.b
  const q = sqrt(nu * nu + nv * nv)
  if (q < 1e-4) return -min(L.a, L.b)
  const ga = nu / L.a, gb = nv / L.b
  return ((q - lakeEdge(L, atan2(nv, nu))) * q) / sqrt(ga * ga + gb * gb)
}

/** World point on a lake's floor edge at normalised angle th, pushed `out` metres outward along the normal. */
export function lakePoint(L: Lake, th: number, out = 0): [number, number] {
  const e = lakeEdge(L, th)
  const u = L.a * e * cos(th), v = L.b * e * sin(th)
  let nu = u / (L.a * L.a), nv = v / (L.b * L.b)
  const n = sqrt(nu * nu + nv * nv) || 1
  nu /= n
  nv /= n
  const uu = u + nu * out, vv = v + nv * out
  return [L.cx + uu * L.ax - vv * L.az, L.cz + uu * L.az + vv * L.ax]
}

/** World point at normalised lake coordinates (fu, fv) ∈ [−1, 1] along the a / b axes. */
export function lakeAt(L: Lake, fu: number, fv: number): [number, number] {
  const u = fu * L.a, v = fv * L.b
  return [L.cx + u * L.ax - v * L.az, L.cz + u * L.az + v * L.ax]
}

let nearIdx = -1
/** Signed distance to the nearest lake floor (m, negative = on the ice); sets lastLake. Far away → 99. */
export function lakeNear(x: number, z: number) {
  let best = 99
  nearIdx = -1
  for (let i = 0; i < LAKES.length; i++) {
    const L = LAKES[i]
    const dx = x - L.cx, dz = z - L.cz
    if (dx * dx + dz * dz > L.R2 + 400) continue
    const d = lakeDist(L, x, z)
    if (d < best) {
      best = d
      nearIdx = i
    }
  }
  return best
}
/** The lake found by the last lakeNear() call (or null). */
export const lastLake = () => (nearIdx >= 0 ? LAKES[nearIdx] : null)

// ---------------------------------------------------------------------------------------------------------
// Ridges, creek, glacier

/** The esker's crest line (radians off the centre line) for r in ESKER_R. */
export const eskerOff = (r: number) => (7.1 + 1.6 * sin((r - 160) / 9.5)) * DEG
export const ESKER_R: [number, number] = [158, 232]
/** The left lateral moraine's crest line. */
export const moraineOff = (r: number) => (-10.1 + 0.7 * sin(r / 23)) * DEG
export const MORAINE_R: [number, number] = [296, 436]
/** The terminal moraine's crest radius at an offset (radians); a notch at CREEK_GAP lets the creek out. */
export const terminalR = (off: number) => 427 + 5 * sin((off / DEG) * 0.35 + 0.5)
export const CREEK_GAP = 6.3 * DEG

/** The Upper Tarn's outlet creek, down through the moraine gap into the little Creek Pool. */
export const CREEK: [number, number][] = [
  lakeXZ(452, 4.6),
  lakeXZ(438, 5.5),
  lakeXZ(426, 6.3),
  lakeXZ(414, 7.0),
  lakeXZ(404, 8.2),
]

// ---------------------------------------------------------------------------------------------------------
// Hand-placed anchors (world x, z). The sector builds its landmarks on these, and the forest and boulder
// densities below keep clear of them, so the shared pines never grow through a building whatever the rest
// of the world does to the forest's random stream.

const LONG = LAKES[0], TARN = LAKES[4], POOL = LAKES[5]
/** The ice-fishing camps: lake, centre (u, v metres), shanty count, ring radius. */
export const CAMPS = [
  { lake: 'long', u: 35.5, v: -1.2, n: 5, radius: 6.6 },
  { lake: 'tarn', u: -13, v: -14, n: 3, radius: 4.8 },
]
export const ANCHOR = {
  arch: lakeXZ(113, 0),
  /** the log cabin just above the tarn's clockwise shore, its dock running down onto the ice */
  cabin: lakeXZ(470, 7.3),
  iceHouse: lakeXZ(254, 4.4),
  /** the Giant Erratic on the lateral moraine */
  erratic: lakeXZ(381, -10.2),
  boathouse: lakeUV(LONG, 16, 12.8),
  /** the footbridge where the creek slips through the terminal moraine */
  footbridge: CREEK[2],
  camps: CAMPS.map((c) => lakeUV(lakeById(c.lake), c.u, c.v)),
  /** herons: on the tarn's counter-clockwise shore, and on the Creek Pool's far shore facing the way in */
  herons: [lakeUV(TARN, -16, -31.5), lakeUV(POOL, 3.2, 4.6)] as [number, number][],
}
/** The trail of smaller erratics strung along the moraine crest either side of the Giant Erratic. */
export const ERRATIC_TRAIL: [number, number][] = Array.from({ length: 14 }, (_, i) => {
  const r = 318 + i * 11.5
  return lakeXZ(r, moraineOff(min(434, max(300, r))) / DEG)
})
/** Big erratics dropped on the ridges and the open moraine (r, degrees off, scale); the pines keep off them. */
export const BIG_ERRATICS: [number, number, number][] = [
  [171, 10.6, 2.6], [226, 12.2, 3.0], [300, -11.8, 2.8], [438, -6.5, 3.6], [446, 11.6, 3.2],
  [520, -9.5, 4.2], [530, 10.8, 3.6], [414, 12.6, 2.4], [356, 12.4, 2.6], [150, -12.6, 2.2],
]
const BIG_XZ = BIG_ERRATICS.map(([r, off, s]) => [...lakeXZ(r, off), s] as const)
/** Boulders out on the hills and the glacier past the walkable land (x, z, scale; no colliders out there). */
export const FAR_ERRATICS: [number, number, number][] = Array.from({ length: 34 }, (_, i) => {
  const h = (k: number) => {
    const v = sin(i * 127.1 + k * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  return [...lakeXZ(575 + h(1) * 270, (h(2) * 2 - 1) * 13.5), 2.5 + h(3) * 4.5]
})
const TRAIL_BOX = (() => {
  const xs = ERRATIC_TRAIL.map((p) => p[0]), zs = ERRATIC_TRAIL.map((p) => p[1])
  return [Math.min(...xs) - 20, Math.max(...xs) + 20, Math.min(...zs) - 20, Math.max(...zs) + 20]
})()

/** Distance (m) from (x, z) to a polyline. */
function polyDist(pts: readonly [number, number][], x: number, z: number) {
  let d = 1e9
  for (let i = 0; i < pts.length - 1; i++) d = min(d, distToSeg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
  return d
}
const near2 = (p: readonly [number, number], x: number, z: number, r: number) => (x - p[0]) * (x - p[0]) + (z - p[1]) * (z - p[1]) < r * r

/** True where the shared pines must not grow: around buildings, landmarks and vignettes. */
function keepClear(x: number, z: number, scale = 1) {
  const A = ANCHOR
  if (near2(A.cabin, x, z, 16 * scale) || near2(A.iceHouse, x, z, 15 * scale) || near2(A.boathouse, x, z, 15 * scale)) return true
  if (near2(A.erratic, x, z, 26 * scale) || near2(A.arch, x, z, 12 * scale) || near2(A.footbridge, x, z, 10 * scale)) return true
  for (const p of A.camps) if (near2(p, x, z, 12 * scale)) return true
  for (const p of A.herons) if (near2(p, x, z, 10 * scale)) return true
  if (x > TRAIL_BOX[0] && x < TRAIL_BOX[1] && z > TRAIL_BOX[2] && z < TRAIL_BOX[3] && polyDist(ERRATIC_TRAIL, x, z) < 14 * scale) return true
  for (const [bx, bz, bs] of BIG_XZ) if (near2([bx, bz], x, z, (bs + 2.5) * scale)) return true
  return false
}

/** Glacier centre line (radians off) and half-width (m) at radius r. */
export const glacierOff = (r: number) => (2.2 + 1.4 * sin((r - 560) / 95)) * DEG
export const glacierHalfWidth = (r: number) => 47 + max(0, r - 560) * 0.3
/** The glacier's three icefalls (ice-cliff risers), as radii on its centre line; they bow toward the snout. */
export const RISERS = [646, 711, 781]
/** How far a riser bows toward the snout at fraction f (−1…1) across the glacier. */
export const glacierBow = (f: number) => 15 * (1 - Math.min(1, f * f))
/** Fraction (0..1) of the glacier's climb from r 600 to 820 reached at (bowed) radius r. */
export function stairs(r: number) {
  return 0.25 * smoothstep(600, 820, r) + 0.25 * smoothstep(RISERS[0] - 8, RISERS[0] + 8, r) + 0.27 * smoothstep(RISERS[1] - 8, RISERS[1] + 8, r) + 0.23 * smoothstep(RISERS[2] - 7.5, RISERS[2] + 7.5, r)
}
/** The icefall's lip / cliff band: its face rises over r ≈ 556 → 581 within ±4° of the glacier line. */
export const ICEFALL = { off: 2.2 * DEG, r0: 556, r1: 581, top: 37 }

function distToSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)))
  const ex = ax + vx * t - px, ez = az + vz * t - pz
  return sqrt(ex * ex + ez * ez)
}
const CREEK_BOX = (() => {
  const xs = CREEK.map((p) => p[0]), zs = CREEK.map((p) => p[1])
  return [Math.min(...xs) - 12, Math.max(...xs) + 12, Math.min(...zs) - 12, Math.max(...zs) + 12]
})()
/** Distance (m) from the creek's centre line (99 when far). */
export function creekDist(x: number, z: number) {
  if (x < CREEK_BOX[0] || x > CREEK_BOX[1] || z < CREEK_BOX[2] || z > CREEK_BOX[3]) return 99
  let d = 99
  for (let i = 0; i < CREEK.length - 1; i++) d = min(d, distToSeg(x, z, CREEK[i][0], CREEK[i][1], CREEK[i + 1][0], CREEK[i + 1][1]))
  return d
}

// ---------------------------------------------------------------------------------------------------------
// The shape: height plus what the colour needs, written into a scratch record (no allocation).

const S = { h: 0, lakeD: 99, bankW: 1, ridge: 0, gm: 0, riser: 0, mor: 0, fall: 0, face: 0, hill: 0, creek: 99, marsh: 0 }

function shape(x: number, z: number, r: number, off: number) {
  const offDeg = off / DEG
  const v = r * sin(off) // metres sideways from the centre line
  let h = 0.55 * fbm(x * 0.033 + 7.1, z * 0.033 - 3.3, 2)
  let ridge = 0

  // the esker: a steep-sided sinuous gravel ridge on the clockwise side
  if (r > ESKER_R[0] && r < ESKER_R[1]) {
    const dl = abs(r * (off - eskerOff(r)))
    if (dl < 10) {
      const k = cos((dl / 10) * Math.PI * 0.5)
      const e = k * k * smoothstep(ESKER_R[0], ESKER_R[0] + 16, r) * (1 - smoothstep(ESKER_R[1] - 14, ESKER_R[1], r))
      h += 3.0 * e * (0.9 + 0.15 * noise(r * 0.08, 3.1))
      ridge = max(ridge, e)
    }
  }
  // the left lateral moraine, trailing from the terminal moraine toward the giant erratic
  if (r > MORAINE_R[0] && r < MORAINE_R[1]) {
    const dl = abs(r * (off - moraineOff(r)))
    if (dl < 11) {
      const k = cos((dl / 11) * Math.PI * 0.5)
      const e = k * k * smoothstep(MORAINE_R[0], MORAINE_R[0] + 22, r)
      h += (2.4 + 0.7 * noise(r * 0.06, 8.4)) * e
      ridge = max(ridge, e)
    }
  }
  // the terminal moraine arc that dams the Upper Tarn (notched where the creek gets out)
  if (r > 405 && r < 450) {
    const dr = abs(r - terminalR(off))
    if (dr < 13) {
      const k = cos((dr / 13) * Math.PI * 0.5)
      const gap = 1 - 0.85 * (1 - smoothstep(0.6 * DEG, 2.2 * DEG, abs(off - CREEK_GAP)))
      const e = k * k * gap * (1 - smoothstep(11.5 * DEG, 15 * DEG, abs(off)))
      h += (3.0 + 0.8 * noise(offDeg * 0.45, 2.7)) * e
      ridge = max(ridge, e)
    }
  }
  // keep the spoke path corridor gentle
  if (r < 336) h *= smoothstep(4.5, 15, abs(v))
  // the marshy clockwise border toward the river valley: shallow frozen hollows among the willows and reeds
  let marsh = 0
  if (offDeg > 9.5 && r > 300 && r < 545) {
    const m = smoothstep(9.5, 12, offDeg) * smoothstep(300, 335, r) * (1 - smoothstep(515, 545, r))
    if (m > 0) {
      marsh = m * smoothstep(0.0, 0.5, noise(x * 0.055 + 2.3, z * 0.055 - 7.1))
      h -= 0.6 * marsh
    }
  }

  // the outer rise, the icefall cliff and the glacier tongue in the hills
  let gm = 0, riser = 0, mor = 0, fall = 0, face = 0, hill = 0
  if (r > 470) {
    const side = 1 - smoothstep(9.5, 14.5, abs(offDeg))
    fall = 1 - smoothstep(4.2, 7.6, abs(offDeg - 2.2))
    const c0 = lerp(552, ICEFALL.r0, fall), c1 = lerp(650, ICEFALL.r1, fall)
    const cliff = smoothstep(c0, c1, r)
    face = fall * smoothstep(ICEFALL.r0 - 6, ICEFALL.r0 + 2, r) * (1 - smoothstep(ICEFALL.r1 - 2, ICEFALL.r1 + 6, r))
    let H = 7 * smoothstep(478, 556, r) + 30 * cliff
    if (r > 585) {
      const gw = glacierHalfWidth(r)
      const dl = r * (off - glacierOff(r))
      const ad = abs(dl)
      const on = smoothstep(580, 604, r)
      gm = (1 - smoothstep(0.8 * gw, 1.04 * gw, ad)) * on
      const f = dl / gw
      const rb = r + glacierBow(f) + 5 * noise(offDeg * 0.9, r * 0.015)
      const upper = lerp(58 * smoothstep(600, 800, r), 58 * stairs(rb), gm)
      for (const rk of RISERS) riser = max(riser, gm * max(0, 1 - abs(rb - rk) / 9))
      const bulge = 1 - min(1, f * f)
      const m1 = max(0, 1 - abs(ad - 1.12 * gw) / 17)
      mor = m1 * on
      H += upper + gm * (-3.4 + 2.6 * bulge) + 5 * mor * mor * (3 - 2 * mor) + (1 - gm) * (1 - mor) * 5 * fbm(x * 0.012, z * 0.012, 2) * smoothstep(600, 660, r)
      H += 5 * smoothstep(800, 870, r)
      hill = 1 - gm
    } else hill = 1
    H = lerp(H, edgeHill(x, z, r), smoothstep(828, 878, r))
    h += (H - edgeHill(x, z, r)) * side
  }

  // lake basins: dead-flat floors (drifts cancelled) easing up a smooth shore
  let lakeD = 99, bankW = 1
  for (let i = 0; i < LAKES.length; i++) {
    const L = LAKES[i]
    const dx = x - L.cx, dz = z - L.cz
    if (dx * dx + dz * dz > L.R2) continue
    const d = lakeDist(L, x, z)
    if (d < lakeD) {
      lakeD = d
      bankW = L.bank
    }
    if (d < L.bank) h = lerp(L.level - drift(x, z), h, smoothstep(0, L.bank, d))
  }
  // the outlet creek: a shallow frozen channel
  const cd = creekDist(x, z)
  if (cd < 7) h -= 0.75 * (1 - smoothstep(1.6, 7, cd))

  S.h = h
  S.lakeD = lakeD
  S.bankW = bankW
  S.ridge = ridge
  S.gm = gm
  S.riser = riser
  S.mor = mor
  S.fall = fall
  S.face = face
  S.hill = hill
  S.creek = cd
  S.marsh = marsh
  return S
}

// ---------------------------------------------------------------------------------------------------------
// Colour

const mix = (o: THREE.Color, r: number, g: number, b: number, t: number) => {
  o.r += (r - o.r) * t
  o.g += (g - o.g) * t
  o.b += (b - o.b) * t
}

function color(x: number, z: number, r: number, off: number, out: THREE.Color) {
  const s = shape(x, z, r, off)
  const n1 = noise(x * 0.045 + 3.7, z * 0.045 - 1.9)
  const n2 = noise(x * 0.11 - 5.3, z * 0.11 + 2.2)
  // cool, slightly blue snow
  out.setRGB(0.93 + 0.02 * n1, 0.955 + 0.015 * n1, 0.995)
  // blue-tinted hollows: the lower, the bluer
  if (s.h < 0) mix(out, 0.74, 0.86, 0.97, smoothstep(0, -1.6, s.h) * 0.6)
  // lake beds (under the ice) and their shores: ice-blue rim, gold reed band, then snow
  if (s.lakeD < s.bankW + 6) {
    const d = s.lakeD
    if (d < 0) mix(out, 0.37, 0.64, 0.75, 0.85)
    else {
      mix(out, 0.62, 0.82, 0.9, (1 - smoothstep(0, 2.2, d)) * 0.7)
      const reed = smoothstep(0.8, 2.5, d) * (1 - smoothstep(s.bankW - 1, s.bankW + 5, d)) * smoothstep(-0.35, 0.45, n2 + 0.25 * n1)
      mix(out, 0.8, 0.66, 0.4, reed * 0.55)
    }
  }
  // the frozen creek bed
  if (s.creek < 5) mix(out, 0.6, 0.8, 0.9, (1 - smoothstep(1.5, 5, s.creek)) * 0.6)
  // moraine gravel (#9a958d) showing through on the ridge crests, wind-scoured in patches
  if (s.ridge > 0.3) mix(out, 0.42, 0.405, 0.375, smoothstep(0.3, 0.8, s.ridge) * (0.42 + 0.38 * smoothstep(-0.5, 0.4, n2)))
  // borders: warm granite creeping in toward 12, marsh toward 2
  const offDeg = off / DEG
  if (offDeg < -9.5 && r < 560) mix(out, 0.69, 0.65, 0.61, smoothstep(-9.5, -15, offDeg) * smoothstep(-0.4, 0.4, n2 + 0.3) * 0.5)
  if (offDeg > 9.5 && r < 560) mix(out, 0.76, 0.71, 0.5, smoothstep(9.5, 15, offDeg) * smoothstep(-0.3, 0.5, n1 + 0.4 * n2) * 0.45)
  // ... its frozen hollows glassy blue
  if (s.marsh > 0.05) mix(out, 0.6, 0.78, 0.92, smoothstep(0.05, 0.6, s.marsh) * 0.75)
  // the backdrop: glacier ice, blue ice cliffs, the icefall face, gravel moraines
  if (r > 540) {
    if (s.face > 0) mix(out, 0.5, 0.74, 0.87, s.face * (0.75 + 0.2 * n2))
    if (s.gm > 0) {
      mix(out, 0.84 + 0.04 * n2, 0.93, 0.985, s.gm * 0.85)
      mix(out, 0.42, 0.69, 0.85, s.riser * 0.9)
      // a dusty medial moraine stripe down the middle, and blue flow bands
      const dl = abs(r * (off - glacierOff(r)))
      mix(out, 0.58, 0.57, 0.58, s.gm * (1 - smoothstep(3, 10, dl)) * 0.6)
      mix(out, 0.66, 0.83, 0.93, s.gm * smoothstep(0.5, 0.95, sin(r * 0.19 + dl * 0.07 + n1 * 2)) * 0.4)
    }
    if (s.mor > 0.2) mix(out, 0.5, 0.48, 0.46, smoothstep(0.2, 0.7, s.mor) * (0.62 + 0.25 * n2))
    if (s.hill > 0 && r > 600) mix(out, 0.86, 0.9, 0.98, s.hill * smoothstep(-0.2, 0.6, n1) * 0.35)
  }
}

// ---------------------------------------------------------------------------------------------------------
// Forest densities

/**
 * The shared pines, by zone rather than by tree (the forest draws every pine in the world from one random
 * stream, so any other sector's edit reshuffles ours: clearings must be areas, not holes round one tree).
 * None on the ice and its shores, the creek, the ridge crests (gravel, cairns, erratics), round the buildings
 * and landmarks, in the vistas (the arch's view onto Mirror Pond and Long Lake, the corridor across the
 * clockwise moraine, the approach to the POI) or in the marshy clockwise border; the rest gathers into
 * framing groves toward the sector's edges, so the middle reads as open lakeland under the glacier.
 */
export function pineDensity(x: number, z: number, r: number, off: number) {
  if (r < 540) {
    if (lakeNear(x, z) < 14 || creekDist(x, z) < 10 || keepClear(x, z)) return 0
    const offDeg = off / DEG, v = r * sin(off)
    if (r < 205 && abs(v) < 30) return 0
    if (r > 248 && r < 340 && abs(v) < 30) return 0
    if (r > 165 && r < 335 && offDeg > 3 && offDeg < 12.2) return 0
    if (r > 325 && r < 525 && offDeg > 10.8) return 0
    if (r > 496 && abs(offDeg - 2.2) < 7.5) return 0 // the shelf under the Icefall: the tarn sees the fall
    if (shape(x, z, r, off).ridge > 0.38) return 0
    const grove = smoothstep(-0.35, 0.2, noise(x * 0.017 + 4.2, z * 0.017 - 1.7))
    return 0.07 + grove * (0.55 + 0.38 * smoothstep(5, 11, abs(offDeg)))
  }
  // sparse frosted pines low on the hill slopes beside the glacier; none on the ice, the icefall or the boulders
  if (r > 560) for (const [bx, bz, bs] of FAR_ERRATICS) if (near2([bx, bz], x, z, bs + 2)) return 0
  const dl = abs(r * (off - glacierOff(r)))
  const onIce = 1 - smoothstep(glacierHalfWidth(r) * 0.95, glacierHalfWidth(r) * 1.45, dl)
  const fall = 1 - smoothstep(5, 9, abs(off / DEG - 2.2))
  return (r < 720 ? 0.42 : 0.22) * (1 - onIce) * (1 - fall * (1 - smoothstep(600, 640, r)))
}

function rocks(x: number, z: number, r: number, off: number) {
  if (lakeNear(x, z) < 6) return 0
  if (r > 560) {
    const dl = abs(r * (off - glacierOff(r)))
    return dl < glacierHalfWidth(r) ? 0.15 : 0.8
  }
  // the shared boulders keep out of the buildings and vignettes too
  if (keepClear(x, z, 0.75) || creekDist(x, z) < 5) return 0
  return 0.6
}

export const BIOME: Biome = {
  pines: pineDensity,
  rocks,
  pineTint: '#e2eef6',
  height: (x, z, r, off) => shape(x, z, r, off).h,
  color,
}
