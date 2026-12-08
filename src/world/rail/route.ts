/**
 * The ring railway's route (train.md §4.1–4.3 and §9.2; FEATURES.md §2.13): the centreline, its arc length, the rail
 * bed cut into the terrain, the corridor keep-out and Central's level pad. Pure: no three, no React, no imports, so
 * Node tests and the terrain both use it.
 *
 * Frames:
 * - θ is in degrees clockwise from 12 o'clock (−Z), as on the map; x = r·sin θ, z = −r·cos θ.
 * - s is the arc length along the centreline from the h12 crossing (θ 0), growing clockwise; L ≈ 1767.6 m.
 * - d is the signed distance from the centreline, positive outward (away from the tree).
 * - Heights: the bed is the formation level under the ballast; rail tops are RAIL_TOP above it.
 *
 * The terrain's base height comes in through `setRailBase` (shape.ts calls it once at load), because importing it
 * here would make a cycle (shape.ts imports the biomes, which import frame.ts).
 */

const DEG = Math.PI / 180
export const RAIL_TOP = 0.41 // station kit: ballast 0.12 + sleeper 0.14 + rail 0.15
export const PLATFORM_H = 0.95 // platform top above the bed (the station POI's PH)
const BINS = 3600 // 0.1° bins
const R_LO = 188, R_HI = 322 // the band anything can touch (Central's pad and its blend included)
const FLAT = 4.0, BLEND = 10.0 // default flat half-width and blend end. The ground grid is 4 m, so a narrower flat would miss vertices.
const KEEP = 4.5 // scatter and collider keep-out half-width
const BRIDGE = 1, PAD = 2, HALT = 4, CROSS = 8
/** Per-bin flags, for the rail mask and the rail feature. */
export const RAIL_FLAGS = { BRIDGE, PAD, HALT, CROSS } as const

// ---- the centreline: a natural periodic cubic spline r(θ) ------------------------------------------------------

/** Control points [θ degrees, r metres] (train.md §4.1). */
export const RING_CTRL: readonly (readonly [deg: number, r: number])[] = [
  [0, 281], [36, 285], [85, 282], [131.5, 276], [152, 279.5], [180, 277.5], [210, 285], [245, 282], [275, 280], [305, 281], [335, 282],
]

const N = RING_CTRL.length
const TH = RING_CTRL.map(([d]) => d * DEG)
const RR = RING_CTRL.map(([, r]) => r)
const H = TH.map((t, i) => (i === N - 1 ? TH[0] + 2 * Math.PI : TH[i + 1]) - t)
/** Second derivatives at the knots: the cyclic tridiagonal system, solved once (11 unknowns, dense elimination). */
const M = (() => {
  const A = Array.from({ length: N }, () => new Array<number>(N + 1).fill(0))
  for (let i = 0; i < N; i++) {
    const p = (i + N - 1) % N, n = (i + 1) % N
    A[i][p] += H[p] / 6
    A[i][i] += (H[p] + H[i]) / 3
    A[i][n] += H[i] / 6
    A[i][N] = (RR[n] - RR[i]) / H[i] - (RR[i] - RR[p]) / H[p]
  }
  for (let c = 0; c < N; c++) {
    let piv = c
    for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r
    ;[A[c], A[piv]] = [A[piv], A[c]]
    for (let r = 0; r < N; r++) {
      if (r === c) continue
      const f = A[r][c] / A[c][c]
      if (f !== 0) for (let k = c; k <= N; k++) A[r][k] -= f * A[c][k]
    }
  }
  return A.map((row, i) => row[N] / row[i])
})()

/** Spline radius and dr/dθ (per radian) at θ radians. */
function spline(t: number, out: { r: number; dr: number }) {
  t %= 2 * Math.PI
  if (t < 0) t += 2 * Math.PI
  let i = N - 1
  for (let k = 0; k < N - 1; k++) if (t < TH[k + 1]) { i = k; break }
  const h = H[i], j = (i + 1) % N
  const a = TH[i] + h - t, b = t - TH[i]
  out.r = (M[i] * a * a * a + M[j] * b * b * b) / (6 * h) + (RR[i] / h - (M[i] * h) / 6) * a + (RR[j] / h - (M[j] * h) / 6) * b
  out.dr = (-M[i] * a * a + M[j] * b * b) / (2 * h) - (RR[i] / h - (M[i] * h) / 6) + (RR[j] / h - (M[j] * h) / 6)
  return out
}
const _sp = { r: 0, dr: 0 }

/** The centreline radius at θ (degrees). */
export function ringR(deg: number): number {
  return spline(deg * DEG, _sp).r
}

// arc length at every bin edge, by Simpson's rule over 10 sub-steps a bin
const S_EDGE = (() => {
  const s = new Float64Array(BINS + 1)
  const sub = 10, dt = (0.1 * DEG) / sub
  const f = (t: number) => {
    spline(t, _sp)
    return Math.hypot(_sp.r, _sp.dr)
  }
  for (let i = 0; i < BINS; i++) {
    const t0 = i * 0.1 * DEG
    let acc = 0
    for (let k = 0; k < sub; k++) {
      const a = t0 + k * dt
      acc += (dt / 6) * (f(a) + 4 * f(a + dt / 2) + f(a + dt))
    }
    s[i + 1] = s[i] + acc
  }
  return s
})()
const LENGTH = S_EDGE[BINS]

/** Loop length, about 1767.6 m. */
export function ringLength(): number {
  return LENGTH
}

/** Arc length at θ (degrees), 0 ≤ s < L. */
export function sOfTheta(deg: number): number {
  let a = (deg % 360) * 10
  if (a < 0) a += BINS
  if (a >= BINS) a = 0 // a tiny negative angle rounds up to a full turn
  const i = a | 0, f = a - i
  return S_EDGE[i] + (S_EDGE[i + 1] - S_EDGE[i]) * f
}

/** θ (degrees, 0 ≤ θ < 360) at arc length s (any s; wraps). */
export function thetaOfS(s: number): number {
  s %= LENGTH
  if (s < 0) s += LENGTH
  let lo = 0, hi = BINS
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (S_EDGE[mid] <= s) lo = mid
    else hi = mid
  }
  const f = (s - S_EDGE[lo]) / (S_EDGE[lo + 1] - S_EDGE[lo])
  return (lo + f) * 0.1
}

// ---- named places along the line (train.md §4.4–4.6), used by the bed and the per-bin widths -------------------

/** Halt platforms: [first θ, last θ] (train.md §4.4), clockwise from the village. */
export const HALT_RANGES: readonly (readonly [number, number])[] = [
  [188.96, 196.14], [210.88, 217.94], [240.88, 248.02], [270.9, 278.1], [300.88, 308.06], [318.94, 326.08],
  [0.88, 8.06], [19.0, 26.12], [60.88, 67.94], [78.94, 86.08], [108.7, 116.0],
]
/** Bridges: centre θ, deck length (m), deck lift over the higher bank (m) (train.md §4.2 and §4.5). */
export const BRIDGES: readonly { name: string; deg: number; deck: number; lift: number }[] = [
  { name: 'brook', deg: 55.1, deck: 8, lift: 0.2 },
  { name: 'river', deg: 289.1, deck: 24, lift: 0.7 },
  { name: 'crevasse', deg: 339.3, deck: 14, lift: 0.3 },
]
/** Level crossings h1–h12 (no h5: Central is there) at the spokes, plus the library footpath crossing. */
export const CROSSING_DEGS: readonly number[] = [30, 60, 90, 120, 180, 210, 240, 270, 300, 330, 0, 127.1]
/** Central's track 1 platforms span θ 143–157; the bed there is held level at 0 (the station yard). */
const CENTRAL: readonly [number, number] = [140, 160]

// ---- Central's pad (station frame: u along θ 150, v toward hour 6) ----------------------------------------------

const C150 = Math.cos(150 * DEG), S150 = Math.sin(150 * DEG)
/** Metres from Central's footprint (0 inside): the building and platforms (u 233..306, v −34..40) and the forecourt (u 200..233, v −22..28). */
export function centralDist(x: number, z: number): number {
  const u = x * S150 - z * C150, v = x * C150 + z * S150
  const box = (u0: number, u1: number, v0: number, v1: number) => {
    const du = u < u0 ? u0 - u : u > u1 ? u - u1 : 0
    const dv = v < v0 ? v0 - v : v > v1 ? v - v1 : 0
    return du === 0 && dv === 0 ? 0 : Math.hypot(du, dv)
  }
  return Math.min(box(233, 306, -34, 40), box(200, 233, -22, 28))
}
function padHeight(x: number, z: number, h: number) {
  const q = centralDist(x, z) // 0 inside either rectangle, metres outside
  if (q >= 12) return h
  const t = q / 12
  return h * t * t * (3 - 2 * t) // the pad is level at y = 0, matching the station yard
}
/** Inside Central's footprint, or within pad metres of it. (train.md writes `< pad`; `<=` makes pad 0 cover the footprint itself.) */
function centralKeep(x: number, z: number, pad: number) {
  return centralDist(x, z) <= pad
}

// ---- the lookup table: one entry per 0.1° bin ------------------------------------------------------------------

type Lut = {
  R: Float32Array; S: Float32Array; BED: Float32Array
  FIN: Float32Array; FOUT: Float32Array; BIN: Float32Array; BOUT: Float32Array // flat / blend-end half-widths
  KIN: Float32Array; KOUT: Float32Array // extra keep-out (halts: KOUT 6.5)
  FLAG: Uint8Array
  /** ground at the centreline (the base height), for the warnings and the mask */
  GROUND: Float32Array
  warnings: string[]
}
let lut: Lut | null = null
let base: ((x: number, z: number) => number) | null = null

/** Hands the terrain's base height (everything but the rail) to the route. shape.ts calls it once at load. */
export function setRailBase(fn: (x: number, z: number) => number) {
  base = fn
  lut = null
  poses = null
}

const binDeg = (i: number) => i * 0.1
/** The shortest bin's arc length (bins are shorter where the ring is tighter). */
const DS_MIN = (() => {
  let m = Infinity
  for (let i = 0; i < BINS; i++) m = Math.min(m, S_EDGE[i + 1] - S_EDGE[i])
  return m
})()
/**
 * Every bin the span θ0..θ1 degrees (wrapping) touches, widened by `padM` metres of arc at each end. `close` adds the
 * next bin too, for interpolated values (the bed): its start bounds the span's last bin.
 */
function binsOf(d0: number, d1: number, padM: number, each: (i: number) => void, close = false) {
  const i0 = Math.floor(thetaOfS(sOfTheta(d0) - padM) * 10) % BINS
  const i1 = Math.floor(thetaOfS(sOfTheta(d1) + padM) * 10) % BINS
  const n = ((i1 - i0 + BINS) % BINS) + (close ? 1 : 0)
  for (let k = 0; k <= n; k++) each((i0 + k) % BINS)
}
/**
 * Metres of arc over which a halt's or a bank's flat and blend widths ease back to the defaults beyond its span (three
 * ground cells). Shorter tapers leave the h8 spoke path steeper than 12° within 2 m of its centreline.
 */
const TAPER = 12
/**
 * Weights for the per-bin widths, which railHeight interpolates between bin starts: 1 at every bin start bounding the
 * span (θ0..θ1 widened by padM), so the whole span keeps the full value, falling linearly to 0 TAPER metres beyond it.
 */
function taperOf(d0: number, d1: number, padM: number, each: (i: number, w: number) => void) {
  const i0 = Math.floor(thetaOfS(sOfTheta(d0) - padM) * 10) % BINS
  const i1 = (Math.floor(thetaOfS(sOfTheta(d1) + padM) * 10) + 1) % BINS // the start of the bin after the span's last
  const sA = S_EDGE[i0], sB = S_EDGE[i1]
  const n = (i1 - i0 + BINS) % BINS
  const nT = Math.ceil(TAPER / DS_MIN) + 1
  for (let k = -nT; k <= n + nT; k++) {
    const i = (((i0 + k) % BINS) + BINS) % BINS
    const out = k < 0 ? (sA - S_EDGE[i] + LENGTH) % LENGTH : k > n ? (S_EDGE[i] - sB + LENGTH) % LENGTH : 0
    const w = 1 - out / TAPER
    if (w > 0) each(i, w)
  }
}

/** Circular box filter of half-width `half` metres over a per-bin array (arc spacing from S). */
function boxFilter(src: Float32Array, half: number, skip?: Uint8Array) {
  const out = new Float32Array(BINS)
  // prefix sums over three laps so windows can wrap
  const pre = new Float64Array(3 * BINS + 1)
  for (let k = 0; k < 3 * BINS; k++) pre[k + 1] = pre[k] + src[k % BINS]
  const ds = LENGTH / BINS
  const w = Math.max(1, Math.round(half / ds))
  for (let i = 0; i < BINS; i++) {
    if (skip && skip[i]) {
      out[i] = src[i]
      continue
    }
    const a = BINS + i - w, b = BINS + i + w + 1
    out[i] = (pre[b] - pre[a]) / (b - a)
  }
  return out
}

function buildRailLut(): Lut {
  const R = new Float32Array(BINS), S = new Float32Array(BINS), BED = new Float32Array(BINS), GROUND = new Float32Array(BINS)
  const FIN = new Float32Array(BINS).fill(FLAT), FOUT = new Float32Array(BINS).fill(FLAT)
  const BIN = new Float32Array(BINS).fill(BLEND), BOUT = new Float32Array(BINS).fill(BLEND)
  const KIN = new Float32Array(BINS), KOUT = new Float32Array(BINS)
  const FLAG = new Uint8Array(BINS)
  const h0 = base ?? (() => 0)
  for (let i = 0; i < BINS; i++) {
    const t = binDeg(i) * DEG
    const r = spline(t, _sp).r
    R[i] = r
    S[i] = S_EDGE[i]
    GROUND[i] = h0(Math.sin(t) * r, -Math.cos(t) * r)
  }

  // per-bin widths and flags (train.md §4.3). A halt's reserve (KOUT, the HALT flag) is exact; its widths, and the
  // banks' narrower blends, ease back over TAPER beyond the span and railHeight interpolates them, so the ground has no
  // step where they change (it used to jump by up to 1 m across a bin edge).
  for (const [a, b] of HALT_RANGES) {
    binsOf(a, b, 2, (i) => {
      FLAG[i] |= HALT
      KOUT[i] = 6.5
    })
    taperOf(a, b, 2, (i, w) => {
      FOUT[i] = Math.max(FOUT[i], FLAT + (10 - FLAT) * w)
      BOUT[i] = Math.max(BOUT[i], BLEND + (16 - BLEND) * w)
    })
  }
  taperOf(34, 43, 0, (i, w) => (BIN[i] = Math.min(BIN[i], BLEND - (BLEND - 6) * w))) // twinB's bank: keeps the toe out of the water
  taperOf(186, 194, 0, (i, w) => (BIN[i] = Math.min(BIN[i], BLEND - (BLEND - 7) * w))) // the village duck pond's rim
  for (const br of BRIDGES) binsOf(br.deg, br.deg, br.deck / 2 + 3, (i) => (FLAG[i] |= BRIDGE))
  for (const c of CROSSING_DEGS) binsOf(c, c, 3, (i) => (FLAG[i] |= CROSS))
  // Central's pad: every bin whose band can come within the pad's 12 m blend
  for (let i = 0; i < BINS; i++) {
    const t = binDeg(i) * DEG
    for (let r = R_LO; r <= R_HI; r += 2)
      if (centralDist(Math.sin(t) * r, -Math.cos(t) * r) < 13) {
        FLAG[i] |= PAD
        break
      }
  }

  // the bed (train.md §4.2): filter, hold the fixed sections, limit the grade, smooth
  let bed = boxFilter(boxFilter(GROUND, 40), 40)
  const fixed = new Uint8Array(BINS)
  const fixVal = new Float32Array(BINS)
  const hold = (d0: number, d1: number, padM: number, value: number | null) => {
    const idx: number[] = []
    binsOf(d0, d1, padM, (i) => idx.push(i), true)
    const v = value ?? idx.reduce((a, i) => a + bed[i], 0) / idx.length
    for (const i of idx) {
      fixed[i] = 1
      fixVal[i] = v
    }
    return idx
  }
  for (const [a, b] of HALT_RANGES) hold(a, b, 6, null)
  hold(CENTRAL[0], CENTRAL[1], 0, 0)
  for (const br of BRIDGES) {
    const s = sOfTheta(br.deg)
    const bank = (ds: number) => {
      const t = thetaOfS(s + ds) * DEG
      const r = spline(t, _sp).r
      return h0(Math.sin(t) * r, -Math.cos(t) * r)
    }
    hold(br.deg, br.deg, br.deck / 2 + 3, Math.max(bank(-14), bank(14)) + br.lift)
  }
  // 20 m ramps from each fixed section into the free bed
  const ds = LENGTH / BINS
  const ramp = Math.round(20 / ds)
  const target = new Float32Array(bed)
  const dist = new Float32Array(BINS).fill(Infinity)
  const near = new Float32Array(BINS)
  for (let i = 0; i < BINS; i++) {
    if (!fixed[i]) continue
    target[i] = fixVal[i]
    dist[i] = 0
    for (const dir of [-1, 1]) {
      const n = (i + dir + BINS) % BINS
      if (fixed[n]) continue
      for (let k = 1; k <= ramp; k++) {
        const j = (i + dir * k + BINS * 2) % BINS
        if (fixed[j]) break
        if (k < dist[j]) {
          dist[j] = k
          near[j] = fixVal[i]
        }
      }
    }
  }
  for (let i = 0; i < BINS; i++) {
    if (fixed[i] || dist[i] === Infinity) continue
    const t = dist[i] / ramp
    const e = t * t * (3 - 2 * t)
    target[i] = near[i] + (bed[i] - near[i]) * e
  }
  bed = target
  // smooth the free bed (±10 m) before limiting it: a filter after the limiter would step at every fixed edge
  bed = boxFilter(bed, 10, fixed)
  // grade limiter: each free run between two fixed sections becomes the mean of its largest g-Lipschitz minorant and
  // smallest majorant, with the sections as boundary values, so |Δbed| ≤ g·ds everywhere, the edges included.
  // g is 2.5%, or the straight line between the two sections where they are too far apart in height for that.
  const dsMin = DS_MIN
  const step = 0.025 * dsMin
  const warnings: string[] = []
  let first = 0
  while (first < BINS && (fixed[first] || !fixed[(first + BINS - 1) % BINS])) first++
  if (first < BINS) {
    const lo = new Float32Array(BINS + 2), hi = new Float32Array(BINS + 2), f = new Float32Array(BINS + 2)
    for (let k = 0; k < BINS; ) {
      const i0 = (first + k) % BINS
      if (fixed[i0]) {
        k++
        continue
      }
      let n = 0
      while (n < BINS && !fixed[(i0 + n) % BINS]) n++
      const aL = bed[(i0 + BINS - 1) % BINS], aR = bed[(i0 + n) % BINS]
      const need = Math.abs(aR - aL) / (n + 1)
      const g = Math.max(step, need * 1.000001)
      if (need > step) warnings.push(`[rail] grade ${((need / dsMin) * 100).toFixed(1)}% from θ ${binDeg(i0).toFixed(1)} to ${binDeg((i0 + n) % BINS).toFixed(1)}: the fixed sections either side are ${Math.abs(aR - aL).toFixed(2)} m apart in height`)
      lo[0] = hi[0] = aL
      lo[n + 1] = hi[n + 1] = aR
      for (let j = 1; j <= n; j++) {
        const c0 = Math.max(aL - g * j, aR - g * (n + 1 - j)), c1 = Math.min(aL + g * j, aR + g * (n + 1 - j))
        const v = bed[(i0 + j - 1) % BINS]
        f[j] = v < c0 ? c0 : v > c1 ? c1 : v
      }
      for (let j = 1; j <= n; j++) {
        lo[j] = Math.min(f[j], lo[j - 1] + g)
        hi[j] = Math.max(f[j], hi[j - 1] - g)
      }
      for (let j = n; j >= 1; j--) {
        lo[j] = Math.min(lo[j], lo[j + 1] + g)
        hi[j] = Math.max(hi[j], hi[j + 1] - g)
      }
      for (let j = 1; j <= n; j++) bed[(i0 + j - 1) % BINS] = (lo[j] + hi[j]) / 2
      k += n
    }
  }
  BED.set(bed)

  // dev: big cuts and fills outside bridges, one line per run
  let run: { i: number; v: number } | null = null
  const flush = () => {
    if (run) warnings.push(`[rail] ${run.v > 0 ? 'cut' : 'fill'} ${Math.abs(run.v).toFixed(1)} m at θ ${binDeg(run.i).toFixed(1)}`)
    run = null
  }
  for (let i = 0; i < BINS; i++) {
    const v = GROUND[i] - BED[i]
    if (!(FLAG[i] & BRIDGE) && Math.abs(v) > 1.5) {
      if (!run || Math.abs(v) > Math.abs(run.v)) run = { i, v }
    } else flush()
  }
  flush()
  return { R, S, BED, FIN, FOUT, BIN, BOUT, KIN, KOUT, FLAG, GROUND, warnings }
}

function table(): Lut {
  if (!lut) {
    lut = buildRailLut()
    if (lut.warnings.length && typeof window !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) for (const w of lut.warnings) console.warn(w)
  }
  return lut
}

/** fractional bin of a world point: 0 ≤ a < 3600 */
function binOf(x: number, z: number) {
  let a = Math.atan2(x, -z) * (1800 / Math.PI)
  if (a < 0) a += BINS
  return a < BINS ? a : 0 // a tiny negative angle (x = r·sin 2π) rounds up to exactly 3600
}

/** Ground height with the rail bed and Central's pad cut in. h is the base height at (x, z); r = hypot(x, z). */
export function railHeight(x: number, z: number, r: number, h: number): number {
  if (r < R_LO || r > R_HI) return h // 93% of ground vertices stop at this compare
  const L = lut ?? table()
  const a = binOf(x, z), i = a | 0, f = a - i, j = i === BINS - 1 ? 0 : i + 1
  const flags = L.FLAG[i]
  if (flags & PAD) h = padHeight(x, z, h)
  if (flags & BRIDGE) return h // rivers and crevasses keep their own ground under the deck
  const d = r - (L.R[i] + (L.R[j] - L.R[i]) * f)
  const inner = d < 0, ad = inner ? -d : d
  const E = inner ? L.BIN : L.BOUT // the widths are interpolated like R and BED, so they never step
  const end = E[i] + (E[j] - E[i]) * f
  if (ad >= end) return h
  const bed = L.BED[i] + (L.BED[j] - L.BED[i]) * f
  const F = inner ? L.FIN : L.FOUT
  const flat = F[i] + (F[j] - F[i]) * f
  if (ad <= flat) return bed
  const t = (ad - flat) / (end - flat)
  return bed + (h - bed) * t * t * (3 - 2 * t)
}

/** True inside the rail corridor, a halt's reservation or Central's footprint, widened by pad. */
export function railBlocked(x: number, z: number, pad = 0): boolean {
  const r = Math.hypot(x, z)
  if (r < R_LO - pad || r > R_HI + pad) return false
  const L = lut ?? table()
  const i = binOf(x, z) | 0
  const d = r - L.R[i]
  if (d > -(KEEP + L.KIN[i] + pad) && d < KEEP + L.KOUT[i] + pad) return true
  return (L.FLAG[i] & PAD) !== 0 && centralKeep(x, z, pad)
}

/** 0..1 ballast tint for the ground's vertex colour: 1 within |d| ≤ 2.6, 0 by 4.5; 0 on bridges and the pad */
export function railTint(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r < R_LO || r > R_HI) return 0
  const L = lut ?? table()
  const a = binOf(x, z), i = a | 0, f = a - i, j = i === BINS - 1 ? 0 : i + 1
  const flags = L.FLAG[i]
  if (flags & BRIDGE) return 0
  const d = Math.abs(r - (L.R[i] + (L.R[j] - L.R[i]) * f))
  if (d >= 4.5) return 0
  if (flags & PAD && centralDist(x, z) < 12) return 0
  if (d <= 2.6) return 1
  const t = (d - 2.6) / 1.9
  return 1 - t * t * (3 - 2 * t)
}

/** dev: big cuts and fills found when the bed was built (`[rail] cut 1.7 m at θ 191.4`). */
export function railWarnings(): string[] {
  return [...table().warnings]
}

/** @internal dev tools and the rail mask: the table's arrays (do not write). */
export function railTable() {
  return table()
}

// ---- poses along the line ---------------------------------------------------------------------------------------

export interface RailPose {
  x: number
  y: number
  z: number
  yaw: number
  grade: number
}

const POSE_STEP = 0.5
let poses: Float32Array | null = null // x, z, y (rail top), yaw per POSE_STEP
let poseCount = 0
function poseTable() {
  if (poses) return poses
  const L = table()
  poseCount = Math.ceil(LENGTH / POSE_STEP)
  const p = new Float32Array(poseCount * 4)
  for (let k = 0; k < poseCount; k++) {
    const s = k * POSE_STEP
    const deg = thetaOfS(s)
    const t = deg * DEG
    spline(t, _sp)
    const r = _sp.r, dr = _sp.dr
    const x = Math.sin(t) * r, z = -Math.cos(t) * r
    // tangent for increasing θ (clockwise on the map)
    const tx = Math.cos(t) * r + Math.sin(t) * dr, tz = Math.sin(t) * r - Math.cos(t) * dr
    const a = deg * 10, i = Math.min(BINS - 1, a | 0), f = a - i, j = i === BINS - 1 ? 0 : i + 1
    p[k * 4] = x
    p[k * 4 + 1] = z
    p[k * 4 + 2] = L.BED[i] + (L.BED[j] - L.BED[i]) * f + RAIL_TOP
    p[k * 4 + 3] = Math.atan2(-tz, tx)
  }
  poses = p
  return p
}

/**
 * The centreline at arc length s (any s; wraps): rail-top height, and the heading for clockwise travel as a yaw about
 * +Y that turns a car's local +X (its front) along the line: forward = (cos yaw, 0, −sin yaw). grade is dy/ds.
 */
export function railPose(s: number, out: RailPose): RailPose {
  const p = poseTable()
  s %= LENGTH
  if (s < 0) s += LENGTH
  const a = s / POSE_STEP
  const i = Math.min(poseCount - 1, a | 0), f = a - i
  const j = i + 1 < poseCount ? i + 1 : 0
  const ax = p[i * 4], az = p[i * 4 + 1], ay = p[i * 4 + 2], ayaw = p[i * 4 + 3]
  const bx = p[j * 4], bz = p[j * 4 + 1], by = p[j * 4 + 2]
  let dyaw = p[j * 4 + 3] - ayaw
  if (dyaw > Math.PI) dyaw -= 2 * Math.PI
  else if (dyaw < -Math.PI) dyaw += 2 * Math.PI
  // the last segment closes the loop over a shorter step
  const seg = j === 0 ? LENGTH - i * POSE_STEP : POSE_STEP
  const t = j === 0 ? (s - i * POSE_STEP) / seg : f
  out.x = ax + (bx - ax) * t
  out.z = az + (bz - az) * t
  out.y = ay + (by - ay) * t
  out.yaw = ayaw + dyaw * t
  out.grade = (by - ay) / seg
  return out
}

/** Track coordinates of a world point: s along the line (0 ≤ s < L) and d from the centreline (positive outward). */
export function trackCoords(x: number, z: number, out: { s: number; d: number }): void {
  const a = binOf(x, z)
  const i = a | 0, f = a - i
  out.s = S_EDGE[i] + (S_EDGE[i + 1] - S_EDGE[i]) * f
  out.d = Math.hypot(x, z) - spline(a * 0.1 * DEG, _sp).r
}

/** World x, z at track coordinates (s, d): the centreline point pushed d metres outward along the radius. */
export function trackPoint(s: number, d: number, out: { x: number; z: number }) {
  const t = thetaOfS(s) * DEG
  const r = spline(t, _sp).r + d
  out.x = Math.sin(t) * r
  out.z = -Math.cos(t) * r
  return out
}

/** The bed height at θ (degrees), interpolated. */
export function bedAt(deg: number): number {
  const L = table()
  let a = (deg % 360) * 10
  if (a < 0) a += BINS
  const i = Math.min(BINS - 1, a | 0), f = a - i, j = i === BINS - 1 ? 0 : i + 1
  return L.BED[i] + (L.BED[j] - L.BED[i]) * f
}
