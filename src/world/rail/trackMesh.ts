/**
 * The ring's track (train.md §4.5, §5.1; build-rail work order 3): 12 chunks, one per sector (θ 30h ± 15), each one
 * vertex-coloured mesh of ballast, sleepers and rails (the station kit's profile and colours), with the level-crossing
 * decks and posts (crossings.ts), the bridges (bridges.ts), the diamond with the Rushmore quarry spur and Central's
 * tracks 2 and 3 folded in. `chunkTasks(c, g)` hands a chunk over as a few small jobs, so Rail.tsx can spread the build
 * over idle slices after the world is ready.
 *
 * - Ballast: half-width 2.0, top 1.45 wide at +0.12, with a skirt 0.2 m below the kit's toe so the 4 m ground grid
 *   never shows a gap beside it. Sampled every 2 m; left out over the bridges, whose decks and abutments carry it.
 * - Sleepers: 2.5 × 0.24 × 0.14 every 0.65 m round the whole ring (one spacing, so chunks meet without a seam).
 * - Rails: the kit's box section (0.075 × 0.15, a bright worn top), sampled every 2 m, gauge 1.435.
 */
import * as THREE from 'three'
import { groundHeight } from '../shape'
import { ringLength, sOfTheta, thetaOfS } from './route'
import { DIAMOND, PARKED_TRACKS } from './stops'
import { BALLAST_TOP, col, GAUGE, Geo, hash2, mix, newTrackAt, RAIL_H, SLEEPER_H, SLEEPER_TOP, trackAt, type Col } from './kit'
import { bridgeCuts, bridgeStatic } from './bridges'
import { crossingStatic } from './crossings'
import { haltTasks } from './halts'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n

export const CHUNKS = 12

/** Chunk c's arc range [sA, sB): sector c's θ 30c − 15 … 30c + 15 (sB passes L for the chunk over hour 12). */
export function chunkRange(c: number): [number, number] {
  const a = sOfTheta(mod(30 * c - 15, 360)), b = sOfTheta(mod(30 * c + 15, 360))
  return [a, b > a ? b : b + L]
}
/** The chunk an arc position belongs to. */
export function chunkOf(s: number): number {
  return Math.floor(mod(thetaOfS(mod(s, L)) + 15, 360) / 30) % CHUNKS
}
/** s lifted into chunk range r (past L where the range wraps), or null when it lies outside. */
export function inChunk(s: number, r: readonly [number, number]): number | null {
  let v = mod(s, L)
  if (v < r[0]) v += L
  return v < r[1] ? v : null
}

// ---- a path the track is laid along -----------------------------------------------------------------------------

/** Rows along a track: centre x, z, the bed's height, the outward unit vector (left of travel) and the forward one. */
type Path = { n: number; x: Float64Array; z: Float64Array; y: Float64Array; ox: Float64Array; oz: Float64Array; fx: Float64Array; fz: Float64Array }
const newPath = (n: number): Path => ({ n, x: new Float64Array(n), z: new Float64Array(n), y: new Float64Array(n), ox: new Float64Array(n), oz: new Float64Array(n), fx: new Float64Array(n), fz: new Float64Array(n) })

const _t = newTrackAt()
/** The ring from s0 to s1, rows at most `step` apart (both ends included). */
function ringPath(s0: number, s1: number, step: number): Path {
  const m = Math.max(1, Math.ceil((s1 - s0) / step))
  const P = newPath(m + 1)
  for (let i = 0; i <= m; i++) {
    const t = trackAt(s0 + ((s1 - s0) * i) / m, _t)
    P.x[i] = t.x
    P.z[i] = t.z
    P.y[i] = t.bed
    P.ox[i] = t.ox
    P.oz[i] = t.oz
    P.fx[i] = t.fx
    P.fz[i] = t.fz
  }
  return P
}

// ---- ballast ------------------------------------------------------------------------------------------------------

/** The cross-section: d across (outward +), height above the bed. The kit's six points, its toe dropped 0.2 m. */
const PROFILE: readonly (readonly [number, number])[] = [
  [-2.25, -0.32],
  [-2.0, -0.02],
  [-1.45, BALLAST_TOP],
  [1.45, BALLAST_TOP],
  [2.0, -0.02],
  [2.25, -0.32],
]
/** Each profile point's normal in the (d, y) plane: the mean of its segments' (the kit smooths across the profile). */
const PNORM = PROFILE.map((_, k) => {
  let nd = 0, ny = 0
  for (const j of [k - 1, k]) {
    if (j < 0 || j >= PROFILE.length - 1) continue
    const dd = PROFILE[j + 1][0] - PROFILE[j][0], dy = PROFILE[j + 1][1] - PROFILE[j][1]
    const l = Math.hypot(dd, dy)
    nd += -dy / l
    ny += dd / l
  }
  const l = Math.hypot(nd, ny)
  return [nd / l, ny / l] as const
})
const STONE = col('#6d655c'), DARK = col('#4f4944'), SNOW = col('#e4e2e6')
const _c: Col = { r: 0, g: 0, b: 0 }
/** The kit's ballast colours: stone toward dark, snowy toes, half-snowy shoulders, a few snow flecks on top. */
function ballastColor(x: number, z: number, k: number): Col {
  const r1 = hash2(x * 0.71 + k * 3.1, z * 0.71), r2 = hash2(z * 1.37 - k, x * 1.37 + 7)
  mix(STONE, DARK, r1 * 0.5, _c)
  if (k === 0 || k === 5) mix(_c, SNOW, 0.85, _c)
  else if (k === 1 || k === 4) mix(_c, SNOW, 0.35 + r2 * 0.3, _c)
  else if (r2 < 0.18) mix(_c, SNOW, 0.5, _c)
  return _c
}

/** Ballast along a path, `drop` m lower (a siding under the ring's own where the two overlap). */
function ballast(g: Geo, P: Path, drop = 0) {
  const w = PROFILE.length
  const rows: Float32Array[] = [], normals: Float32Array[] = []
  const xs: number[] = [], zs: number[] = []
  for (let i = 0; i < P.n; i++) {
    const row = new Float32Array(w * 3), nr = new Float32Array(w * 3)
    for (let k = 0; k < w; k++) {
      const [d, dy] = PROFILE[k], [nd, ny] = PNORM[k]
      row[k * 3] = P.x[i] + P.ox[i] * d
      row[k * 3 + 1] = P.y[i] + dy - drop
      row[k * 3 + 2] = P.z[i] + P.oz[i] * d
      nr[k * 3] = P.ox[i] * nd
      nr[k * 3 + 1] = ny
      nr[k * 3 + 2] = P.oz[i] * nd
    }
    rows.push(row)
    normals.push(nr)
    xs.push(P.x[i])
    zs.push(P.z[i])
  }
  g.ribbon(rows, normals, (r, k) => ballastColor(xs[r], zs[r], k))
}

// ---- rails --------------------------------------------------------------------------------------------------------

const RAIL_W = 0.075
const RAIL_SIDE = col('#5e5552'), RAIL_TOP_C = col('#c9ced8')
/** Both rails along a path: inner face, worn top, outer face, as strips (no bottom). */
function rails(g: Geo, P: Path, gauge = GAUGE, w = RAIL_W, h = RAIL_H, lift = SLEEPER_TOP) {
  for (const side of [-1, 1]) {
    const dc = (side * gauge) / 2
    // faces: [d0, d1, y0, y1, normal along o (−1, 0, 1), normal up (0/1)]
    const faces: readonly (readonly [number, number, number, number, number, number])[] = [
      [dc - w / 2, dc - w / 2, lift, lift + h, -1, 0],
      [dc - w / 2, dc + w / 2, lift + h, lift + h, 0, 1],
      [dc + w / 2, dc + w / 2, lift + h, lift, 1, 0],
    ]
    for (const [d0, d1, y0, y1, no, nu] of faces) {
      const k = nu ? RAIL_TOP_C : RAIL_SIDE
      const base = g.vertexCount
      for (let i = 0; i < P.n; i++) {
        const nx = P.ox[i] * no, nz = P.oz[i] * no
        g.vert(P.x[i] + P.ox[i] * d0, P.y[i] + y0, P.z[i] + P.oz[i] * d0, nx, nu, nz, k)
        g.vert(P.x[i] + P.ox[i] * d1, P.y[i] + y1, P.z[i] + P.oz[i] * d1, nx, nu, nz, k)
      }
      for (let i = 1; i < P.n; i++) {
        const a = base + (i - 1) * 2, d = base + i * 2
        g.quadIdx(a, a + 1, d + 1, d, (P.ox[i] * no) || 0, nu, (P.oz[i] * no) || 0)
      }
    }
  }
}

// ---- sleepers -----------------------------------------------------------------------------------------------------

const SLEEPER_COLORS = ['#5a4636', '#4e3c2f', '#664f3c', '#57483d', '#4a3a30'].map(col)
const SLEEPERS = Math.round(L / 0.65)
const SLEEPER_STEP = L / SLEEPERS
const F = [1, 0, 0], U = [0, 1, 0], S = [0, 0, 1], O3 = [0, 0, 0]
/** One sleeper: centre (x, y, z) at the sleeper's mid-height, its long axis along (sx, sz). */
function sleeper(g: Geo, x: number, y: number, z: number, fx: number, fz: number, seed: number, half = 1.25) {
  const j = (hash2(seed, 3.3) - 0.5) * 0.05 // a little skew, as the kit's
  const c = Math.cos(j), sn = Math.sin(j)
  F[0] = fx * c - fz * sn
  F[2] = fx * sn + fz * c
  S[0] = -F[2]
  S[2] = F[0]
  O3[0] = x + F[0] * (hash2(seed, 9.1) - 0.5) * 0.04
  O3[1] = y
  O3[2] = z + F[2] * (hash2(seed, 9.1) - 0.5) * 0.04
  g.box(O3, F, U, S, 0.12, SLEEPER_H / 2, half, SLEEPER_COLORS[Math.floor(hash2(seed, 5.7) * SLEEPER_COLORS.length) % SLEEPER_COLORS.length], 1)
}
/** The ring's sleepers in [s0, s1) (global spacing). `skip(s)` leaves some out. */
function ringSleepers(g: Geo, s0: number, s1: number, skip?: (s: number) => boolean) {
  for (let k = Math.ceil(s0 / SLEEPER_STEP - 0.5); (k + 0.5) * SLEEPER_STEP < s1; k++) {
    const s = (k + 0.5) * SLEEPER_STEP
    if (skip?.(s)) continue
    const t = trackAt(s, _t)
    sleeper(g, t.x, t.bed + BALLAST_TOP + SLEEPER_H / 2 - 0.01, t.z, t.fx, t.fz, mod(k, SLEEPERS))
  }
}

// ---- the diamond with the Rushmore quarry spur (train.md §4.5) --------------------------------------------------

/**
 * Where the quarry spur's last leg crosses the line, and its heading (rushmore/layout.ts `buildRails`: the spur from
 * the quarry yard to the sculptors' camp, 1.1 m gauge, bar rails 0.08 × 0.1 topped at ground + 0.21, in 2 m pieces,
 * none within 3.2 m of the line). u0 and u1 are where its rails stop either side, metres along the spur from the
 * crossing (d −3.98 and +3.29). Measured from that layout; tests/rail checks it still matches.
 */
export const SPUR_CROSSING = { x: -35.138, z: -278.87, dx: -0.51424, dz: -0.85764, gauge: 1.1, u0: -4.368, u1: 3.599 } as const

function diamond(g: Geo) {
  const { x, z, dx, dz, gauge, u0, u1 } = SPUR_CROSSING
  const t = trackAt(DIAMOND.s, _t)
  const bed = t.bed
  // the spur's rails across the ring, level with the ring's at the crossing and down to the spur's own height (ground
  // + 0.21; the ground is the bed here) where rushmore's rails stop
  const sin = Math.abs(dx * t.oz - dz * t.ox) // |sin| of the angle between the spur and the line
  const level = 2.3 / Math.max(0.3, sin) // metres along the spur from the crossing to where it starts to drop
  const n = 16
  const P = newPath(n + 1)
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n
    const end = u < 0 ? u0 : u1
    const lift = Math.abs(u) < level ? 0 : -0.2 * Math.min(1, (Math.abs(u) - level) / (Math.abs(end) - level))
    P.x[i] = x + dx * u
    P.z[i] = z + dz * u
    P.y[i] = bed + lift - 0.004 // a hair under the ring's rail tops where they cross
    // the spur's left: (dz, −dx) turned to point the same way as the ring's outward vector, so the rails' faces read right
    const lx = dz, lz = -dx
    const k = lx * t.ox + lz * t.oz >= 0 ? 1 : -1
    P.ox[i] = lx * k
    P.oz[i] = lz * k
    P.fx[i] = dx
    P.fz[i] = dz
  }
  rails(g, P, gauge, 0.08, 0.1, SLEEPER_TOP + RAIL_H - 0.1)
  // check rails inside the ring's running rails, and long timbers under the crossing
  rails(g, ringPath(DIAMOND.s - 2.2, DIAMOND.s + 2.2, 1.1), GAUGE - 0.26, 0.06, 0.12, SLEEPER_TOP)
  for (const u of [-1.2, -0.4, 0.4, 1.2]) {
    const tt = trackAt(DIAMOND.s + u * 1.6, _t)
    sleeper(g, tt.x, tt.bed + BALLAST_TOP + SLEEPER_H / 2 - 0.005, tt.z, tt.fx, tt.fz, 900 + u * 10, 2.05)
  }
}

// ---- Central's tracks 2 and 3 (train.md §4.6) ---------------------------------------------------------------------

/**
 * Tracks 2 and 3 run beside track 1 through Central at d 11.5 and 21.2 (stops.ts PARKED_TRACKS, where the reserve
 * trains stand), parallel over θ 143.6–156.4, and meet the ring through visual-only ladders: track 3's diagonal leaves
 * the ring at about θ 136 (and 164) at 35°, track 2 leaves the diagonal and turns parallel by θ 141 (and 159), clear of
 * P2's ends (θ 143 and 157). Trains never use them. They lie on the ground (Central's pad is level at 0), their
 * ballast a hair under the ring's where the two overlap, and their sleepers stop where the ring's take over.
 */
export const SIDINGS = (() => {
  const m = Math.tan((35 * Math.PI) / 180), e = 6, e2 = 8
  const d3 = PARKED_TRACKS[1], d2 = PARKED_TRACKS[0]
  const len3 = d3 / m + e // ring to parallel
  const p0 = sOfTheta(143.6), p1 = sOfTheta(156.4)
  return { m, e, e2, d2, d3, len3, p0, p1, west: p0 - len3, east: p1 + len3 }
})()

/** The offset of an easing ramp at u metres along it: slope rising over e, holding m, falling over e2 to reach D. */
function rampD(u: number, D: number, m: number, e: number, e2: number): number {
  const lin = D / m - e / 2 - e2 / 2 // length held at slope m
  if (u <= 0) return 0
  if (u < e) return (m * u * u) / (2 * e)
  const a = (m * e) / 2
  if (u < e + lin) return a + m * (u - e)
  const v = u - e - lin
  if (v < e2) return a + m * lin + m * v - (m * v * v) / (2 * e2)
  return D
}

/** Track k's (2 or 3) offset from the ring at arc s. */
export function sidingD(track: 2 | 3, s: number): number {
  const { m, e, e2, d2, d3, len3, p0, p1 } = SIDINGS
  const D = track === 3 ? d3 : d2
  const u = s < (p0 + p1) / 2 ? s - (p0 - len3) : p1 + len3 - s
  if (track === 3) return rampD(u, d3, m, e, e)
  // track 2 follows track 3's diagonal, then turns parallel at d2 over e2
  const branch = e + (d2 - (m * e2) / 2 - (m * e) / 2) / m // where track 3's diagonal reaches d2 − m e2 / 2
  if (u <= branch) return rampD(u, d3, m, e, e)
  const v = u - branch
  const at = rampD(branch, d3, m, e, e)
  return v < e2 ? at + m * v - (m * v * v) / (2 * e2) : D
}

function sidingPath(track: 2 | 3): { P: Path; d: Float64Array } {
  const { west, east } = SIDINGS
  const step = 1.0
  const m = Math.ceil((east - west) / step)
  const P = newPath(m + 1)
  const dd = new Float64Array(m + 1)
  for (let i = 0; i <= m; i++) {
    const s = west + ((east - west) * i) / m
    const t = trackAt(s, _t)
    const d = sidingD(track, s)
    dd[i] = d
    P.x[i] = t.x + t.ox * d
    P.z[i] = t.z + t.oz * d
    P.y[i] = Math.abs(d) < 0.01 ? t.bed : groundHeight(P.x[i], P.z[i])
  }
  // headings from neighbouring rows (the path turns off the ring's), outward its left
  for (let i = 0; i <= m; i++) {
    const a = Math.max(0, i - 1), b = Math.min(m, i + 1)
    let fx = P.x[b] - P.x[a], fz = P.z[b] - P.z[a]
    const l = Math.hypot(fx, fz) || 1
    fx /= l
    fz /= l
    P.fx[i] = fx
    P.fz[i] = fz
    P.ox[i] = fz
    P.oz[i] = -fx
  }
  return { P, d: dd }
}

function sidings(g: Geo) {
  for (const track of [3, 2] as const) {
    const { P, d } = sidingPath(track)
    // the ballast from where it leaves the ring's (d > 0.3), a hair under it
    let i0 = 0
    while (i0 < P.n && d[i0] < 0.3) i0++
    let i1 = P.n - 1
    while (i1 > 0 && d[i1] < 0.3) i1--
    if (track === 2) {
      // track 2's diagonal is track 3's: its own ballast starts where it leaves it
      while (i0 < P.n && Math.abs(sidingD(3, rowS(P, i0)) - d[i0]) < 0.3) i0++
      while (i1 > 0 && Math.abs(sidingD(3, rowS(P, i1)) - d[i1]) < 0.3) i1--
    }
    if (i1 > i0) ballast(g, slice(P, i0, i1), 0.015)
    if (track === 3) rails(g, P)
    else {
      // track 2's rails from where it leaves track 3's diagonal (the shared stretch would draw twice)
      let r0 = 0, r1 = P.n - 1
      while (r0 < P.n - 1 && Math.abs(sidingD(3, rowS(P, r0 + 1)) - d[r0 + 1]) < 1e-4) r0++
      while (r1 > 0 && Math.abs(sidingD(3, rowS(P, r1 - 1)) - d[r1 - 1]) < 1e-4) r1--
      if (r1 > r0) rails(g, slice(P, r0, r1))
    }
    // sleepers every 0.65 m of the path's own length, where the ring's (and track 3's, for track 2) don't lie
    let acc = 0
    for (let i = 1; i < P.n; i++) {
      const seg = Math.hypot(P.x[i] - P.x[i - 1], P.z[i] - P.z[i - 1])
      for (; acc < seg; acc += 0.65) {
        const f = acc / seg
        const dd = d[i - 1] + (d[i] - d[i - 1]) * f
        if (dd < 2.4) continue
        if (track === 2 && Math.abs(sidingD(3, rowS(P, i - 1 + f)) - dd) < 2.4) continue
        sleeper(g, P.x[i - 1] + (P.x[i] - P.x[i - 1]) * f, P.y[i - 1] + (P.y[i] - P.y[i - 1]) * f + BALLAST_TOP + SLEEPER_H / 2 - 0.025, P.z[i - 1] + (P.z[i] - P.z[i - 1]) * f, P.fx[i], P.fz[i], 5000 + track * 1000 + i * 3 + acc)
      }
      acc -= seg
    }
  }
}
/** The ring arc s a siding row (fractional index) was built at. */
function rowS(P: Path, i: number): number {
  const { west, east } = SIDINGS
  return west + ((east - west) * i) / (P.n - 1)
}
function slice(P: Path, i0: number, i1: number): Path {
  const Q = newPath(i1 - i0 + 1)
  for (const k of ['x', 'z', 'y', 'ox', 'oz', 'fx', 'fz'] as const) Q[k].set(P[k].subarray(i0, i1 + 1))
  return Q
}

// ---- the chunk, as jobs ------------------------------------------------------------------------------------------

/**
 * Chunk c as a list of jobs writing into `g`, each a few milliseconds at most: the ballast (in pieces between the
 * bridges), the sleepers, the rails, then the crossings, bridges, halts (one job each), the diamond and Central's
 * sidings where they fall.
 */
export function chunkTasks(c: number, g: Geo): (() => void)[] {
  const r = chunkRange(c)
  const [sA, sB] = r
  const jobs: (() => void)[] = []
  // ballast runs between the bridges' cuts
  const cuts = bridgeCuts()
    .map(([a, b]) => {
      const m = inChunk((a + b) / 2, r)
      return m === null ? null : ([m - (b - a) / 2, m + (b - a) / 2] as const)
    })
    .filter((x): x is readonly [number, number] => !!x)
    .sort((p, q) => p[0] - q[0])
  let at = sA
  const runs: [number, number][] = []
  for (const [a, b] of cuts) {
    if (a > at) runs.push([at, Math.min(a, sB)])
    at = Math.max(at, b)
  }
  if (at < sB) runs.push([at, sB])
  for (const [a, b] of runs) {
    // about 30 m of ballast a job
    const n = Math.max(1, Math.ceil((b - a) / 30))
    for (let i = 0; i < n; i++) jobs.push(() => ballast(g, ringPath(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, 2)))
  }
  const sn = Math.max(1, Math.ceil((sB - sA) / 40))
  for (let i = 0; i < sn; i++) jobs.push(() => ringSleepers(g, sA + ((sB - sA) * i) / sn, sA + ((sB - sA) * (i + 1)) / sn))
  jobs.push(() => rails(g, ringPath(sA, sB, 2)))
  jobs.push(() => crossingStatic(g, r))
  jobs.push(() => bridgeStatic(g, r))
  jobs.push(...haltTasks(g, r))
  if (inChunk(DIAMOND.s, r) !== null) jobs.push(() => diamond(g))
  if (inChunk(SIDINGS.p0, r) !== null) jobs.push(() => sidings(g))
  return jobs
}

/** Builds chunk c at once (tests and tools). */
export function buildChunk(c: number): THREE.BufferGeometry | null {
  const g = new Geo(1 << 15)
  for (const job of chunkTasks(c, g)) job()
  return g.build()
}
