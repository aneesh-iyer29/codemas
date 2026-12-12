/**
 * Visiting monkeys (springs.md §3.9), as a pure function of the soakers and the shared clock, so every client draws
 * the same monkeys from the same presence: for each soaker `{id, seat, t0}` (and `left` once they got out), monkey k
 * leaves a den of the seat's pool at t0 + 5, 16 or 35 s (the third a juvenile at 0.7). It walks over the ground to
 * the foot of the pool's wall, hops up onto the lip pools.ts draws, walks along its top at 0.9 m/s the shorter way,
 * slides in over 0.6 s and sits by the soaker with its chest at the water line: bobbing, turning its head, dunking
 * every 20–30 s and dozing after 45 s. At t0 + 60 the first one leans in. 8 s after the soaker gets out they walk
 * back the way they came and go behind their den.
 *
 * Limits: 3 a seat, 6 a pool, 10 in all, filled by t0 then id, so later soakers get fewer. A monkey whose place
 * frees up later (someone left) starts out when it does (`since`), never mid-walk out of nowhere.
 */
import { POI_POOLS, poiToWorld } from '../../world/sectors/springs/poi'
import { outline } from '../../world/sectors/springs/pools'
import { SOAK_POOLS, SOAK_SEATS, poolLocal, poolWorld, seatOf, type SoakPool } from '../../world/sectors/springs/seats'
import { MONKEYS } from './tuning'

export interface Soaker {
  id: string
  seat: string
  /** worldNow() ms when they sat down. */
  t0: number
  /** worldNow() ms when they got out; absent while soaking. */
  left?: number
}

export interface MonkeyPose {
  /** `${soaker id}:${k}`. */
  key: string
  x: number
  y: number
  z: number
  /** three.js rotation.y for a model facing +Z. */
  yaw: number
  /** Roll toward the soaker (the lean) or the doze's nod, radians. */
  tilt: number
  scale: number
  walking: boolean
}

/**
 * The ground the walk crosses (from rays when the first soaker shows up): for each pool and den, GROUND_N heights from
 * the den to the foot of the pool's wall, at the points `groundPoints` gives.
 */
export interface MonkeyLevels {
  ground: number[][][]
}

/** The visiting spots round a seat, relative to its facing (springs.md §3.9's table): metres and degrees (+ left). */
const SPOTS: [number, number][] = [
  [1.1, -55],
  [1.2, 60],
  [0.8, 85],
]
const DEG = Math.PI / 180
/** pools.ts' lip tube: its centre line 0.06 m out from the outline, its top 0.02 + 0.15·wob above the water. */
const LIP_OUT = 0.06
/** The foot of the wall, where the ground walk meets the hop: out past the skirt (pools.ts: at most 0.61 m). */
const FOOT_OUT = 0.8
/** Samples of the ground from a den to the foot of the wall. */
export const GROUND_N = 6
/** The hop onto the lip rises this far above the straight line, over 0.35 s plus 0.2 s a metre of climb. */
const HOP_H = 0.25
/** How deep a sitting monkey sits: its chest at the water line, as the POI's own soakers. */
const SIT = 0.36
const LEAN_D = 0.55
const LEAN_TILT = 12 * DEG
const LEAN_S = 1.5
const DOZE_AFTER = 45
const DUNK_S = 1.6

/** A small deterministic hash of a string, 0..1. */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const wrapPi = (a: number) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2))

// ---- the lip walk ------------------------------------------------------------------------------------------------
/** The lip's top round a pool as pools.ts draws it (one point per outline point), its arc lengths, and below each
 * point the foot of the wall. */
type Lip = {
  n: number
  x: Float64Array
  z: Float64Array
  y: Float64Array
  fx: Float64Array
  fz: Float64Array
  len: Float64Array
  total: number
}
const lips = new Map<SoakPool, Lip | null>()

function lipOf(p: SoakPool): Lip | null {
  const hit = lips.get(p)
  if (hit !== undefined) return hit
  let lip: Lip | null = null
  if (p.poi !== undefined) {
    const def = POI_POOLS[p.poi]
    const pts = outline(def)
    const n = pts.length
    const l: Lip = {
      n,
      x: new Float64Array(n),
      z: new Float64Array(n),
      y: new Float64Array(n),
      fx: new Float64Array(n),
      fz: new Float64Array(n),
      len: new Float64Array(n + 1),
      total: 0,
    }
    pts.forEach((q, i) => {
      ;[l.x[i], l.z[i]] = poiToWorld(q.x + q.nx * LIP_OUT, q.z + q.nz * LIP_OUT)
      ;[l.fx[i], l.fz[i]] = poiToWorld(q.x + q.nx * (LIP_OUT + FOOT_OUT), q.z + q.nz * (LIP_OUT + FOOT_OUT))
      // pools.ts addRim: the tube's centre at p.y + 0.02, its half height 0.15·wob
      l.y[i] = p.water + 0.02 + 0.15 * (0.8 + 0.25 * Math.sin(q.a * 7 + def.seed * 3.1))
    })
    for (let i = 1; i <= n; i++) l.len[i] = l.len[i - 1] + Math.hypot(l.x[i % n] - l.x[i - 1], l.z[i % n] - l.z[i - 1])
    l.total = l.len[n]
    lip = l
  }
  lips.set(p, lip)
  return lip
}

/** The lip point nearest (x, z). */
function nearestLip(l: Lip, x: number, z: number): number {
  let best = 0
  let bd = Infinity
  for (let i = 0; i < l.n; i++) {
    const d = (l.x[i] - x) ** 2 + (l.z[i] - z) ** 2
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best
}

/** The lip's top at arc length s (wrapped), into `o`. */
function lipAt(l: Lip, s: number, o: { x: number; y: number; z: number }) {
  const w = ((s % l.total) + l.total) % l.total
  let lo = 0
  let hi = l.n
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (l.len[mid] <= w) lo = mid
    else hi = mid
  }
  const b = (lo + 1) % l.n
  const u = (w - l.len[lo]) / (l.len[lo + 1] - l.len[lo] || 1)
  o.x = l.x[lo] + (l.x[b] - l.x[lo]) * u
  o.y = l.y[lo] + (l.y[b] - l.y[lo]) * u
  o.z = l.z[lo] + (l.z[b] - l.z[lo]) * u
}

/** Where the walk from den `di` of pool `pi` crosses the ground: GROUND_N points from the den to the foot of the wall
 * below the lip point nearest it (the World measures their heights). */
export function groundPoints(pi: number, di: number): { x: number; z: number }[] {
  const p = SOAK_POOLS[pi]
  const l = p && lipOf(p)
  const d = p?.dens[di]
  if (!l || !d) return []
  const i = nearestLip(l, d.x, d.z)
  const out: { x: number; z: number }[] = []
  for (let j = 0; j < GROUND_N; j++) {
    const u = j / (GROUND_N - 1)
    out.push({ x: d.x + (l.fx[i] - d.x) * u, z: d.z + (l.fz[i] - d.z) * u })
  }
  return out
}

const p0 = { x: 0, y: 0, z: 0 }
const p1 = { x: 0, y: 0, z: 0 }
const headingTo = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(tx - fx, tz - fz)

// ---- one monkey's trip ---------------------------------------------------------------------------------------------
/** Everything about one monkey that doesn't change with time. */
interface Trip {
  key: string
  pool: SoakPool
  lip: Lip
  den: { x: number; z: number }
  /** The foot of the wall, and the ground's heights from the den to it. */
  foot: { x: number; z: number }
  ground: number[]
  water: number
  /** The lip point it hops onto, its arc length, and the signed arc along the lip to where it slides in. */
  iA: number
  sA: number
  arc: number
  /** Its heading as it reaches the slide. */
  hd: number
  spot: { x: number; z: number }
  lean: { x: number; z: number } | null
  seat: { x: number; z: number }
  /** Seconds: den to the wall, the hop, along the lip, and the whole way out (with the slide in). */
  dDen: number
  dHop: number
  dRim: number
  dOut: number
  face: number
  phase: number
  dunkEvery: number
  scale: number
}

/** Trips by seat and k, per set of levels (a new measure of the heights builds them again). */
const caches = new WeakMap<object, Map<string, Trip>>()
const NO_LEVELS = {}

function tripOf(seatId: string, k: number, levels: MonkeyLevels | undefined): Trip | null {
  const key = `${seatId}:${k}`
  let cache = caches.get(levels ?? NO_LEVELS)
  if (!cache) caches.set(levels ?? NO_LEVELS, (cache = new Map()))
  const hit = cache.get(key)
  if (hit) return hit
  const seat = seatOf(seatId)
  if (!seat) return null
  const pool = SOAK_POOLS[seat.pool]
  const lip = lipOf(pool)
  if (!lip || !pool.dens.length) return null
  const di = Math.floor(hash01(`den:${seatId}:${k}`) * pool.dens.length)
  const den = pool.dens[di]
  const iA = nearestLip(lip, den.x, den.z)
  const foot = { x: lip.fx[iA], z: lip.fz[iA] }
  const measured = levels?.ground[seat.pool]?.[di]
  const ground = measured?.length === GROUND_N ? measured : new Array<number>(GROUND_N).fill(pool.water - 0.25)
  // the spot: off the seat's facing, kept well inside the water
  const [dist, ang] = SPOTS[k]
  const a = seat.yaw + ang * DEG
  let sx = seat.x - Math.sin(a) * dist
  let sz = seat.z - Math.cos(a) * dist
  const [lx, lz] = poolLocal(pool, sx, sz)
  const er = Math.hypot(lx / pool.rx, lz / pool.rz)
  if (er > 0.85) {
    const [wx, wz] = poolWorld(pool, (lx * 0.85) / er, (lz * 0.85) / er)
    sx = wx
    sz = wz
  }
  const iB = nearestLip(lip, sx, sz)
  const sA = lip.len[iA]
  let arc = lip.len[iB] - sA
  if (arc > lip.total / 2) arc -= lip.total
  if (arc < -lip.total / 2) arc += lip.total
  const dDen = Math.hypot(foot.x - den.x, foot.z - den.z) / MONKEYS.walk
  const dHop = 0.35 + 0.2 * Math.abs(lip.y[iA] - ground[GROUND_N - 1])
  const dRim = Math.abs(arc) / MONKEYS.walk
  let hd = headingTo(foot.x, foot.z, lip.x[iA], lip.z[iA])
  if (Math.abs(arc) > 0.05) {
    lipAt(lip, sA + arc - Math.sign(arc) * 0.05, p0)
    lipAt(lip, sA + arc, p1)
    hd = headingTo(p0.x, p0.z, p1.x, p1.z)
  }
  const lean = k === 0 ? { x: seat.x + ((sx - seat.x) * LEAN_D) / dist, z: seat.z + ((sz - seat.z) * LEAN_D) / dist } : null
  const t: Trip = {
    key,
    pool,
    lip,
    den: { x: den.x, z: den.z },
    foot,
    ground,
    water: pool.water,
    iA,
    sA,
    arc,
    hd,
    spot: { x: sx, z: sz },
    lean,
    seat: { x: seat.x, z: seat.z },
    dDen,
    dHop,
    dRim,
    dOut: dDen + dHop + dRim + MONKEYS.slide,
    face: (hash01(`face:${seatId}:${k}`) - 0.5) * 2 * 25 * DEG,
    phase: hash01(`phase:${seatId}:${k}`) * Math.PI * 2,
    dunkEvery: 20 + 10 * hash01(`dunk:${seatId}:${k}`),
    scale: k === 2 ? 0.7 : 1,
  }
  cache.set(key, t)
  return t
}


/**
 * Where a monkey is `tau` s into its trip out (clamped to its arrival at the spot), written to `o` (walking poses face
 * along the path; `back` turns them round for the way home).
 */
function outbound(t: Trip, tau: number, back: boolean, o: MonkeyPose) {
  const flip = back ? Math.PI : 0
  const l = t.lip
  o.tilt = 0
  o.walking = true
  if (tau < t.dDen) {
    // over the ground to the foot of the wall
    const u = t.dDen > 0 ? tau / t.dDen : 1
    const g = u * (GROUND_N - 1)
    const j = Math.min(GROUND_N - 2, Math.floor(g))
    o.x = t.den.x + (t.foot.x - t.den.x) * u
    o.z = t.den.z + (t.foot.z - t.den.z) * u
    o.y = t.ground[j] + (t.ground[j + 1] - t.ground[j]) * (g - j)
    o.yaw = headingTo(t.den.x, t.den.z, t.foot.x, t.foot.z) + flip
    return
  }
  tau -= t.dDen
  if (tau < t.dHop) {
    // up onto the lip, in a little arc
    const u = tau / t.dHop
    const gy = t.ground[GROUND_N - 1]
    o.x = t.foot.x + (l.x[t.iA] - t.foot.x) * u
    o.z = t.foot.z + (l.z[t.iA] - t.foot.z) * u
    o.y = gy + (l.y[t.iA] - gy) * u + 4 * HOP_H * u * (1 - u)
    o.yaw = headingTo(t.foot.x, t.foot.z, l.x[t.iA], l.z[t.iA]) + flip
    return
  }
  tau -= t.dHop
  if (tau < t.dRim) {
    // along the lip's top
    const dir = Math.sign(t.arc)
    const s = t.sA + dir * tau * MONKEYS.walk
    lipAt(l, s, p0)
    lipAt(l, s + dir * 0.05, p1)
    o.x = p0.x
    o.y = p0.y
    o.z = p0.z
    o.yaw = headingTo(p0.x, p0.z, p1.x, p1.z) + flip
    return
  }
  tau -= t.dRim
  // the slide in: from the lip to the spot, down to sitting depth, turning to face the soaker
  const u = clamp(tau / MONKEYS.slide, 0, 1)
  const e = u * u * (3 - 2 * u)
  lipAt(l, t.sA + t.arc, p0)
  o.x = p0.x + (t.spot.x - p0.x) * e
  o.z = p0.z + (t.spot.z - p0.z) * e
  o.y = p0.y + (t.water - SIT - p0.y) * e
  const from = t.hd + flip
  o.yaw = from + wrapPi(headingTo(t.spot.x, t.spot.z, t.seat.x, t.seat.z) + t.face - from) * e
  o.walking = u < 0.5
}

/** Sitting by the soaker, `s` s after it settled (the bob, the head, the dunk, the doze, and the lean). */
function sitting(t: Trip, s: number, sinceT0: number, o: MonkeyPose) {
  let x = t.spot.x
  let z = t.spot.z
  let tilt = 0
  if (t.lean) {
    const u = clamp((sinceT0 - MONKEYS.leanAt) / LEAN_S, 0, 1)
    const e = u * u * (3 - 2 * u)
    x += (t.lean.x - x) * e
    z += (t.lean.z - z) * e
    tilt = LEAN_TILT * e
  }
  const dozing = s > DOZE_AFTER
  const ph = t.phase
  // the bob and the head ease in over the first second; a dunk only starts once it has settled
  const ease = Math.min(1, s)
  const turn = (dozing ? 0.08 : 0.25) * Math.sin(s * 0.35 + ph) * ease
  const dm = (s + ph * 3) % t.dunkEvery
  const dunk = dm < DUNK_S && s >= dm ? 0.25 * Math.sin((dm / DUNK_S) * Math.PI) : 0
  o.x = x
  o.z = z
  o.y = t.water - SIT + 0.03 * Math.sin(s * 1.2 + ph) * ease - dunk
  o.yaw = headingTo(x, z, t.seat.x, t.seat.z) + t.face * (1 - tilt / LEAN_TILT) + turn
  // a doze nods the whole (one-piece) monkey forward a little; the lean rolls it toward the soaker
  o.tilt = tilt + (dozing ? 0.12 + 0.04 * Math.sin(s * 0.5 + ph) : 0)
  o.walking = false
}

/**
 * Every visiting monkey at `now` (worldNow ms), written into `out` (reused; its length is set). `sinceOf(key)` gives
 * a later start for a monkey whose place only just freed up. Soakers in pools without dens (the tub) get none.
 */
export function visitingMonkeys(
  soakers: readonly Soaker[],
  now: number,
  out: MonkeyPose[],
  opts: { levels?: MonkeyLevels; sinceOf?: (key: string) => number | undefined; assigned?: Set<string> } = {},
): MonkeyPose[] {
  const order = soakers.slice().sort((a, b) => a.t0 - b.t0 || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const perPool = new Map<number, number>()
  let total = 0
  let n = 0
  opts.assigned?.clear()
  for (const sk of order) {
    const seat = seatOf(sk.seat)
    if (!seat || !SOAK_POOLS[seat.pool].dens.length) continue
    for (let k = 0; k < MONKEYS.perSeat; k++) {
      if (total >= MONKEYS.total) break
      const inPool = perPool.get(seat.pool) ?? 0
      if (inPool >= MONKEYS.perPool) break
      perPool.set(seat.pool, inPool + 1)
      total++
      const key = `${sk.id}:${k}`
      opts.assigned?.add(key)
      const t = tripOf(seat.id, k, opts.levels)
      if (!t) continue
      let arrive = sk.t0 + MONKEYS.arrive[k] * 1000
      const since = opts.sinceOf?.(key)
      if (since !== undefined && since > arrive) arrive = since
      // a monkey only sets out while its soaker is still in
      if (sk.left !== undefined && arrive >= sk.left) continue
      if (now < arrive) continue
      const o = (out[n] ??= { key: '', x: 0, y: 0, z: 0, yaw: 0, tilt: 0, scale: 1, walking: false })
      o.key = key
      o.scale = t.scale
      const leaveAt = sk.left !== undefined ? sk.left + MONKEYS.stay * 1000 : Infinity
      if (now >= leaveAt) {
        // home the way it came: its trip out, run backwards from where it was when it turned round
        const reached = Math.min((leaveAt - arrive) / 1000, t.dOut)
        const tau = reached - (now - leaveAt) / 1000
        if (tau <= 0) continue
        outbound(t, tau, true, o)
        o.yaw = wrapPi(o.yaw)
        n++
        continue
      }
      const tau = (now - arrive) / 1000
      if (tau < t.dOut) outbound(t, tau, false, o)
      else sitting(t, tau - t.dOut, (now - sk.t0) / 1000, o)
      o.yaw = wrapPi(o.yaw)
      n++
    }
  }
  out.length = n
  return out
}

/** The POI's seats, for tests and dev. */
export const MONKEY_SEATS = SOAK_SEATS.filter((s) => SOAK_POOLS[s.pool].dens.length > 0).map((s) => s.id)
