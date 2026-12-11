/**
 * Biome for the ski sector (3 o'clock), "Alpine Ski Slopes": the highest-relief wedge of the world.
 *
 * Flat snowfields near the clearing (a bunny hill, a snow park, knolls with fir clumps) and around the
 * lodge, then a ski mountain climbing from r ≈ 392 to a summit shelf at +30 m (r ≈ 547): groomed runs as
 * smooth channels between fir-glade ridges, a bowl at the top of the blue run, a rocky avalanche ridge on
 * the clockwise flank and the ski-jump ridge on the counter-clockwise one. Beyond the play area the runs
 * carry on up the hills to a ring of craggy peaks.
 *
 * This file also exports the sector's layout (runs, lift line, jump, park, school, hut terrace) so the
 * sector and the lodge put things exactly where the terrain expects them. In this sector the centre line is
 * the world +X axis: r = distance from the tree, off = atan2(z, x), lat = r·off (metres across).
 * Pure: imports only ./util (biome files must not import shape.ts/frame.ts).
 */
import { Color } from 'three'
import { type Biome, drift, edgeHill } from './util'

/** Local smoothstep (kept in this module so its call sites stay monomorphic and inline well). */
function smoothstep(a: number, b: number, x: number) {
  const t = (x - a) / (b - a)
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t * t * (3 - 2 * t)
}

/**
 * Local value noise with an integer hash: the same shape as util's noise() but without its four Math.sin
 * calls per sample (the terrain and colour functions run ~10^6 times at load).
 */
function hash(x: number, z: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}
function ridged(x: number, z: number, octaves: number) {
  let sum = 0, amp = 0.5, f = 1, norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * f, z * f) * amp
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return 1 - Math.abs(sum / norm)
}

const DEG = Math.PI / 180

// ---------------------------------------------------------------------------------------------------------
// Layout (world metres)

/** Chairlift line: straight along world z = LIFT.z, from the lodge's bottom bullwheel (x0) to the summit's (x1). */
export const LIFT = { z: 10, x0: 334, x1: 539, wheelY: 4.2, gauge: 1.8 }
/** The summit shelf: a level pad at height h around (x, z), flat within `flat`, easing out over `blend`. */
export const SUMMIT = { x: 547, z: 2, h: 29.5, flat: 12, blend: 24 }
/**
 * Ski jump: its axis runs at a constant `off` (radians). The landing hill rises `h` m between r land0 and
 * land1 (the out-run below it is flat), the take-off table sits at rTake and the in-run climbs to rTop.
 * The ridge is flat-topped within `half` m of the axis and falls away over `fall` m.
 */
export const JUMP = { off: -12 * DEG, land0: 380, land1: 426, h: 14, rTake: 431, rTop: 478, half: 7, fall: 32 }
/** Snow park (flat, groomed) on the clockwise side of the path, between two angles. */
export const PARK = { r0: 186, r1: 276, off0: 4.8 * DEG, off1: 13.4 * DEG }
/** The ski school's bunny hill on the counter-clockwise side (an oval, longer along the fall line). */
export const SCHOOL = { r: 246, lat: -34, rad: 22, h: 3.2 }
/** Mid-mountain hut terrace (level), at the foot of the T-bar between the red and black runs. */
export const ALM = { r: 466, lat: 66, flat: 9, blend: 10 }
/** T-bar: from (r0, lat0) up to (r1, lat1). */
export const TBAR = { r0: 477, lat0: 66, r1: 545, lat1: 70 }

export type Grade = 'green' | 'blue' | 'red' | 'black'
/** A run: centre `lat(r)` and width `w(r)` between r0 (bottom) and r1 (top). `play` = inside the play area. */
export type Run = { id: string; grade: Grade; r0: number; r1: number; play: boolean; lat: (r: number) => number; w: (r: number) => number }

export const RUNS: Run[] = [
  { id: 'summit-run', grade: 'blue', r0: 368, r1: 557, play: true, lat: (r) => -24 - 7 * Math.sin((r - 380) / 38), w: (r) => 30 + 22 * smoothstep(468, 552, r) },
  { id: 'fox-run', grade: 'red', r0: 372, r1: 553, play: true, lat: (r) => 44 + 7 * Math.sin((r - 380) / 32 + 0.8), w: () => 24 },
  { id: 'ibex-moguls', grade: 'black', r0: 396, r1: 556, play: true, lat: (r) => 0.188 * r - 25 * (1 - smoothstep(405, 470, r)), w: () => 18 },
  // the runs carry on up the hills (ground colour only)
  { id: 'peak-run', grade: 'red', r0: 552, r1: 742, play: false, lat: (r) => 8 + 18 * Math.sin((r - 552) / 55), w: () => 26 },
  { id: 'ridge-run', grade: 'blue', r0: 556, r1: 716, play: false, lat: (r) => -46 - 34 * smoothstep(556, 716, r) + 7 * Math.sin(r / 31), w: () => 24 },
  { id: 'col-run', grade: 'black', r0: 556, r1: 728, play: false, lat: (r) => 104 + 22 * smoothstep(556, 728, r), w: () => 20 },
]

/** Per-run lookup tables of lat(r) and w(r) at 1 m steps (the terrain samples them ~10^6 times). */
const TAB = RUNS.map((p) => {
  const a = p.r0 - 31, n = Math.ceil(p.r1 + 31 - a) + 2
  const L = new Float32Array(n), W = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    L[i] = p.lat(a + i)
    W[i] = p.w(a + i) * 0.5
  }
  return { a, n, L, W, r0: p.r0, r1: p.r1, play: p.play }
})

/** Run i's centre lat and half-width at r (from the tables; r must be within the run's r0−30 … r1+30). */
function runAt(i: number, r: number, out: { lat: number; hw: number }) {
  const p = TAB[i]
  const t = Math.min(Math.max(r - p.a, 0), p.n - 2)
  const k = t | 0, f = t - k
  out.lat = p.L[k] + (p.L[k + 1] - p.L[k]) * f
  out.hw = p.W[k] + (p.W[k + 1] - p.W[k]) * f
  return out
}
const _run = { lat: 0, hw: 0 }

/** Distance (m) from (r, lat) to the nearest run edge, negative inside a run; ends fade over a few metres. */
export function runDist(r: number, lat: number, playOnly = false) {
  if (r < 340) return 1e9
  let best = 1e9
  for (let i = 0; i < TAB.length; i++) {
    const p = TAB[i]
    if (playOnly && !p.play) continue
    const outR = r < p.r0 ? p.r0 - r : r > p.r1 ? r - p.r1 : 0
    if (outR > 30) continue
    const t = r - p.a
    const k = t | 0, f = t - k
    const L = p.L[k] + (p.L[k + 1] - p.L[k]) * f
    const hw = p.W[k] + (p.W[k + 1] - p.W[k]) * f
    const dl = lat - L
    const d = (dl < 0 ? -dl : dl) - hw + outR * 1.6
    if (d < best) best = d
  }
  return best
}

/** The groomed apron where the runs meet behind the lodge (0..1). */
export function apron(r: number, lat: number) {
  if (r < 360 || r > 412) return 0
  return smoothstep(362, 372, r) * (1 - smoothstep(398, 412, r)) * smoothstep(-62, -50, lat) * (1 - smoothstep(76, 88, lat))
}

/** Lateral distance (m) from the jump axis. */
const jumpLat = (r: number, off: number) => r * Math.abs(off - JUMP.off)
/** 0..1: on the ski-jump ridge (landing hill, knoll and in-run ridge). */
export function jumpMask(r: number, off: number) {
  if (r < JUMP.land0 - 46 || r > 532) return 0
  return (1 - smoothstep(JUMP.half, JUMP.half + JUMP.fall, jumpLat(r, off))) * smoothstep(JUMP.land0 - 46, JUMP.land0 - 36, r) * (1 - smoothstep(500, 532, r))
}
/** Height of the ski-jump ridge along its axis (the landing hill and the flat-topped knoll above it). */
const jumpProfile = (r: number) => JUMP.h * smoothstep(JUMP.land0, JUMP.land1, r)

/** 0..1 in the snow park. */
export function parkMask(r: number, off: number) {
  if (r < PARK.r0 - 14 || r > PARK.r1 + 14) return 0
  const lat = r * off, lat0 = r * PARK.off0, lat1 = r * PARK.off1
  return smoothstep(PARK.r0 - 12, PARK.r0, r) * (1 - smoothstep(PARK.r1, PARK.r1 + 12, r)) * smoothstep(lat0 - 7, lat0, lat) * (1 - smoothstep(lat1, lat1 + 5, lat))
}

/** Distance (m) from the ski school's bunny hill centre (an oval, longer along the fall line). */
const schoolDist = (r: number, lat: number) => {
  const a = (r - SCHOOL.r) / 1.25, b = lat - SCHOOL.lat
  return Math.sqrt(a * a + b * b)
}

/** Distance (m) outside the chairlift's cleared line (negative on it). */
export function liftDist(r: number, lat: number) {
  if (r < LIFT.x0 + 26 || r > LIFT.x1 + 8) return 1e9
  return Math.abs(lat - LIFT.z) - 6
}

/** World (x, z) of a point given as (r, lat) in this sector. */
const rl = (r: number, lat: number): [number, number] => [r * Math.cos(lat / r), r * Math.sin(lat / r)]

const TB0 = rl(TBAR.r0, TBAR.lat0), TB1 = rl(TBAR.r1, TBAR.lat1)
/** Plan distance (m) from the T-bar's line, bottom wheel to top wheel. */
export function tbarDist(x: number, z: number) {
  const ax = TB1[0] - TB0[0], az = TB1[1] - TB0[1]
  const t = Math.min(1, Math.max(0, ((x - TB0[0]) * ax + (z - TB0[1]) * az) / (ax * ax + az * az)))
  return Math.hypot(x - TB0[0] - ax * t, z - TB0[1] - az * t)
}

/**
 * The *Glide home* lane: a dead-straight strip down the path from the lodge pad (r 290) to the clearing (r 104),
 * flat within `half` m of the centre line and easing back into the snowfields by `edge` m. The pad stays at 0 m, so
 * the lane cancels the shared drift and the biome's rolling (which would stall a glider) and keeps a gentle
 * self-centring dish; skiers are carried by the ski feature's virtual glide assist (laneMask, from r 96). Its ground
 * and corduroy ease in from r 105 to 115 (LANE_GROUND), outside the Centre (r < 104: the paved ring path at r 95–101
 * and the walkways' rosettes), so nothing of the Centre moves or is painted over.
 */
export const LANE = { r0: 104, r1: 290, half: 6, edge: 14, dish: 0.2 }
/** Where the lane's ground (and its corduroy) eases in: from nothing at r0 to all of it at r1. */
const LANE_GROUND = { r0: 105, r1: 115 }
/** 0..1: on the *Glide home* lane (1 on its flat strip). */
export function laneMask(r: number, lat: number) {
  if (r <= 96 || r >= 300) return 0
  const a = lat < 0 ? -lat : lat
  if (a >= LANE.edge) return 0
  return (1 - smoothstep(LANE.half, LANE.edge, a)) * smoothstep(96, LANE.r0, r) * (1 - smoothstep(LANE.r1, 300, r))
}
/** Depth (m) of the lane's self-centring dish. */
function laneDish(r: number, lat: number) {
  return LANE.dish * (1 - smoothstep(0, LANE.half, lat < 0 ? -lat : lat)) * smoothstep(LANE.r0, 120, r)
}

/**
 * Roads: graded cat tracks cut into the mountain, flat within `half` m of the centre line and blending back into the
 * snow by `edge` m. Waypoints are (r, lat); the line through them is a Catmull-Rom curve, and the surface height is
 * linear in arc length between the waypoint heights (`h`, total ground heights; the natural ground at the two ends
 * when absent). Snowberry is the green run from the summit's south-west corner to the blue run's lower bowl; Ridge
 * Road runs along the top from the chairlift's unload to the Ibex start.
 */
export const ROADS: { id: 'snowberry' | 'ridge'; pts: [number, number][]; half: number; edge: number; h?: number[] }[] = [
  {
    id: 'snowberry',
    pts: [[532, -38], [520, -48], [504, -53], [488, -55], [472, -50], [458, -40], [444, -32], [436, -30]],
    half: 5,
    edge: 16,
  },
  {
    id: 'ridge',
    pts: [[533, 13], [535, 26], [536, 40], [538, 52], [534.5, 66], [534, 80], [537.5, 92], [541, 101]],
    half: 3.5,
    edge: 12,
  },
]
/** How far beyond a road's edge roadNear still reports it: its banks meet the snow by then (the firs keep off them). */
const ROAD_REACH = 14
type RoadLine = {
  X: Float64Array; Z: Float64Array; S: Float64Array; DX: Float64Array; DZ: Float64Array; L: Float64Array
  n: number; len: number; x0: number; x1: number; z0: number; z1: number
  /** arc length at each waypoint, and the waypoint heights (filled on first use) */
  sw: number[]; hw: number[] | null
}
const ROAD_LINES: RoadLine[] = ROADS.map((road) => {
  const W = road.pts.map(([r, lat]) => rl(r, lat))
  const X: number[] = [], Z: number[] = [], sw: number[] = []
  const at = (i: number) => W[Math.min(Math.max(i, 0), W.length - 1)]
  for (let i = 0; i < W.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2)
    const k = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2))
    sw.push(X.length)
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t
      const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (cc - a) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (3 * b - a - 3 * cc + d) * t3)
      X.push(c(p0[0], p1[0], p2[0], p3[0]))
      Z.push(c(p0[1], p1[1], p2[1], p3[1]))
    }
  }
  sw.push(X.length)
  X.push(W[W.length - 1][0])
  Z.push(W[W.length - 1][1])
  const n = X.length
  const S = new Float64Array(n), DX = new Float64Array(n), DZ = new Float64Array(n), L = new Float64Array(n)
  for (let i = 0; i < n - 1; i++) {
    DX[i] = X[i + 1] - X[i]
    DZ[i] = Z[i + 1] - Z[i]
    L[i] = Math.hypot(DX[i], DZ[i])
    S[i + 1] = S[i] + L[i]
  }
  const e = road.edge + ROAD_REACH
  return {
    X: Float64Array.from(X), Z: Float64Array.from(Z), S, DX, DZ, L, n, len: S[n - 1],
    x0: Math.min(...X) - e, x1: Math.max(...X) + e, z0: Math.min(...Z) - e, z1: Math.max(...Z) + e,
    sw: sw.map((i) => S[i]), hw: null,
  }
})
let roadsBusy = false
const PLAY_RUNS = RUNS.flatMap((p, k) => (p.play ? [k] : []))

/**
 * The nearest road to a world point: its index (−1 when none is within its edge + ROAD_REACH), distance from the centre
 * line, arc length along it and its unit tangent (toward the road's end).
 */
export const ROAD_HIT = { i: -1, d: 1e9, s: 0, tx: 0, tz: 0 }
export function roadNear(x: number, z: number, out = ROAD_HIT) {
  out.i = -1
  let best = 1e18
  for (let i = 0; i < ROAD_LINES.length; i++) {
    const q = ROAD_LINES[i]
    if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue
    const e = ROADS[i].edge + ROAD_REACH
    for (let j = 0; j < q.n - 1; j++) {
      const ax = q.X[j], az = q.Z[j], dx = q.DX[j], dz = q.DZ[j]
      // (skip segments whose box, grown by the edge, misses the point)
      if ((x < ax - e && x < ax + dx - e) || (x > ax + e && x > ax + dx + e) || (z < az - e && z < az + dz - e) || (z > az + e && z > az + dz + e)) continue
      const l = q.L[j]
      let t = ((x - ax) * dx + (z - az) * dz) / (l * l)
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ex = ax + dx * t - x, ez = az + dz * t - z
      const d2 = ex * ex + ez * ez
      if (d2 < best) {
        best = d2
        out.i = i
        out.s = q.S[j] + t * l
        out.tx = dx / l
        out.tz = dz / l
      }
    }
  }
  out.d = out.i < 0 ? 1e9 : Math.sqrt(best)
  if (out.i >= 0 && out.d >= ROADS[out.i].edge + ROAD_REACH) out.i = -1
  return out
}
/**
 * Road i's arc length at (x, z) for its banks, at distance d from the centre line: the arc length of every point of the
 * line within `ROAD_SOFT` m of the nearest, averaged. Inside a bend two stretches of the road can be equally near, and
 * there the nearest point's arc length (and with it the road height a bank starts from) jumps; the average doesn't.
 * (Past each end the line runs on straight, 2 m a point, so the ends aren't pulled inward.)
 */
const ROAD_SOFT = 4
function roadSoftS(i: number, x: number, z: number, d: number) {
  const q = ROAD_LINES[i]
  const lim = d + ROAD_SOFT
  let ws = 0, w = 0
  const add = (px: number, pz: number, s: number, len: number) => {
    const ex = px - x, ez = pz - z
    if (ex > lim || ex < -lim || ez > lim || ez < -lim) return
    const e = Math.sqrt(ex * ex + ez * ez)
    if (e >= lim) return
    const f = 1 - (e - d) / ROAD_SOFT
    ws += f * f * len * s
    w += f * f * len
  }
  // each point stands for the line half-way to its neighbours
  for (let k = 0; k < q.n; k++) add(q.X[k], q.Z[k], q.S[k], 0.5 * ((k > 0 ? q.L[k - 1] : 2) + (k < q.n - 1 ? q.L[k] : 2)))
  const j = q.n - 2, ax = q.DX[0] / q.L[0], az = q.DZ[0] / q.L[0], bx = q.DX[j] / q.L[j], bz = q.DZ[j] / q.L[j]
  for (let m = 2; m < lim + 2; m += 2) {
    add(q.X[0] - ax * m, q.Z[0] - az * m, -m, 2)
    add(q.X[j + 1] + bx * m, q.Z[j + 1] + bz * m, q.len + m, 2)
  }
  return ws / w
}
/**
 * A road's banks (the review of 2026-12-10: they reached 45–48°). From the flat's edge the ground leaves the road
 * through a rounded toe `toe` m long, then runs at `slope` (30°) until it meets the snow, the corner rounded over
 * `round` m; by the end of the road's reach it is the snow whatever happens. Below a road, inside a run you can ski,
 * the toe is `runToe` m long (fading out over `runFade` m beyond the run's edges): where the Fox Run crosses Ridge Road
 * that is a crest skiers take at 10–11 m/s without leaving the snow (scripts/ski-sim.mjs, fox), where a 2 m toe threw
 * them a second's flight onto the bank, and where the Summit Run meets Snowberry it keeps the hops to a fifth of a second.
 */
export const BANK = { slope: Math.tan(30 * DEG), toe: 2, runToe: 8, runFade: 12, round: 1 }
/**
 * Total ground height beside road i at distance d from its centre line: the road surface on the flat, then its bank
 * down (or up) to the snow. `grade`: the road's own fall along its length there; the bank is a little gentler across
 * on a falling road, so that with the fall its steepest slope is still `slope`.
 */
export function roadGround(i: number, d: number, road: number, snow: number, toe: number = BANK.toe, grade = 0) {
  const u = d - ROADS[i].half
  if (u <= 0) return road
  const b = Math.sqrt(Math.max(BANK.slope * BANK.slope - grade * grade, 0.25 * BANK.slope * BANK.slope))
  const reach = u < toe ? (b * u * u) / (2 * toe) : b * (u - toe / 2)
  const v = snow - road, a = v < 0 ? -v : v
  // the smaller of the snow's offset and the bank's reach, the corner rounded over up to `round` m
  const k = reach < BANK.round ? reach : BANK.round
  let m = a < reach ? a : reach
  if (k > 0) {
    const w = Math.max(k - Math.abs(a - reach), 0) / k
    m -= (w * w * k) / 4
  }
  const g = road + (v < 0 ? -m : m)
  // and exactly the snow by the end of the road's reach
  const end = ROADS[i].edge + ROAD_REACH
  return g + (snow - g) * smoothstep(end - 3, end, d)
}
/** How far (x, z) lies past road i's start (end 0) or its end (1), along the road's own heading there (negative: short of it). */
function pastAt(i: number, x: number, z: number, end: number) {
  const q = ROAD_LINES[i], j = q.n - 2
  if (!end) return -((x - q.X[0]) * q.DX[0] + (z - q.Z[0]) * q.DZ[0]) / q.L[0]
  return ((x - q.X[j + 1]) * q.DX[j] + (z - q.Z[j + 1]) * q.DZ[j]) / q.L[j]
}
/** How far (x, z) lies past either end of road i (negative: beside the road). */
function pastEnd(i: number, x: number, z: number) {
  const a = pastAt(i, x, z, 0), b = pastAt(i, x, z, 1)
  return a > b ? a : b
}
/** How far past its lower end a road fades into the snow (m). */
const ROAD_FADE = 8
/** 1 when road i's end is its lower end, 0 when its start is. */
function lowEnd(i: number) {
  roadHeight(i, 0)
  const hw = ROAD_LINES[i].hw!
  return hw[hw.length - 1] < hw[0] ? 1 : 0
}
/**
 * Road i's height at arc length s, and past its lower end on down at its last grade, so that there (fading into the
 * snow over ROAD_FADE m) it meets the snow below without a level shelf and a lip: the Snowberry's foot threw skiers
 * for 0.3 s. Past its upper end, at the summit, it stays level.
 */
function roadOnward(i: number, s: number) {
  const h = roadHeight(i, s)
  const q = ROAD_LINES[i], sw = q.sw, hw = q.hw!, n = sw.length
  if (lowEnd(i)) return s > sw[n - 1] ? h + ((hw[n - 1] - hw[n - 2]) * (s - sw[n - 1])) / (sw[n - 1] - sw[n - 2]) : h
  return s < 0 ? h + ((hw[1] - hw[0]) * s) / sw[1] : h
}
/** 0..1: on road `i` at distance d from its centre line (1 on the flat). */
export function roadMask(i: number, d: number) {
  return i < 0 ? 0 : 1 - smoothstep(ROADS[i].half, ROADS[i].edge, d)
}
const _road = { i: -1, d: 1e9, s: 0, tx: 0, tz: 0 }
/** Total ground height of road `i`'s surface at arc length s. */
export function roadHeight(i: number, s: number) {
  const q = ROAD_LINES[i]
  if (!q.hw) {
    // the waypoint heights: given, or the natural ground at the two ends with a constant grade between
    roadsBusy = true
    const nat = (r: number, lat: number) => {
      const [x, z] = rl(r, lat)
      return nestedHeight(x, z, r, lat / r) + drift(x, z) + edgeHill(x, z, r)
    }
    const pts = ROADS[i].pts
    const h = ROADS[i].h
    if (h) q.hw = h.slice()
    else {
      const h0 = nat(pts[0][0], pts[0][1]), h1 = nat(pts[pts.length - 1][0], pts[pts.length - 1][1])
      q.hw = q.sw.map((s) => h0 + ((h1 - h0) * s) / q.len)
    }
    roadsBusy = false
  }
  const sw = q.sw, hw = q.hw
  if (s <= 0) return hw[0]
  for (let k = 0; k < sw.length - 1; k++) {
    if (s <= sw[k + 1]) return hw[k] + ((hw[k + 1] - hw[k]) * (s - sw[k])) / (sw[k + 1] - sw[k])
  }
  return hw[hw.length - 1]
}

/** How steeply road i falls (or climbs) along its length at arc length s (rise over run). */
function roadGrade(i: number, s: number) {
  roadHeight(i, 0)
  const q = ROAD_LINES[i], sw = q.sw, hw = q.hw!
  let k = 0
  while (k < sw.length - 2 && s > sw[k + 1]) k++
  return Math.abs(hw[k + 1] - hw[k]) / (sw[k + 1] - sw[k])
}

// Knolls in the lower snowfields (fir clumps grow on them): [r, lat, radius, height]
export const KNOLLS: [number, number, number, number][] = [
  [172, 28, 12, 2.2],
  [152, -26, 11, 1.8],
  [304, 62, 16, 2.8],
  [314, -66, 14, 2.4],
  [200, -44, 9, 1.6],
  [136, 22, 9, 1.4],
]

/**
 * Meadows kept clear of trees on the lower snowfields (world x, z, clear radius, edge radius): a viewpoint
 * on each half looking up the mountain, and the yard round the first-aid hut so it and its dog can be seen.
 */
export const CLEARINGS: [number, number, number, number][] = [
  [187, -34.5, 8.5, 14.5],
  [187, 34.5, 8.5, 14.5],
  [341.8, 75.4, 11, 16],
]
/** 0 inside a clearing, easing to 1 at its edge. */
export function clearing(x: number, z: number) {
  let k = 1
  for (let i = 0; i < CLEARINGS.length; i++) {
    const c = CLEARINGS[i]
    const dx = x - c[0], dz = z - c[1]
    if (dx > c[3] || dx < -c[3] || dz > c[3] || dz < -c[3]) continue
    k *= smoothstep(c[2], c[3], Math.sqrt(dx * dx + dz * dz))
  }
  return k
}

/**
 * Scenes no tree may grow through, whatever the shared forest's shuffle does (r, lat, radius): the
 * sector's districts and vignettes. The lodge's forecourt is kept open too (see keepOff).
 */
const KEEP: [number, number, number][] = [
  [107.5, -8, 4], // rest stop
  [176, -21, 7], // igloo
  [197, -26, 10], // snow forts
  [200, 50, 8], // park hangout
  [264, -56, 9], // ski-school hut
  [276, 22, 6], // snowmen
  [356, -51, 10], // jump bleachers
  [359, 61, 7], // patrol hut
  [386, -24.5, 14], // finish area
  [392, 30, 7], // pump house
  [466, 66, 12], // alm
  [536.4, -15.5, 11], // summit signs
  [544.5, 19.5, 13], // summit north
  [553.2, -11.9, 14], // summit hut
]
/**
 * 0 on a kept scene, easing to 1 beyond it; along the last 60 m of the path before the lodge the tree-free
 * strip widens to 16 m a side, so the forecourt stays open.
 */
function keepOff(r: number, lat: number) {
  let k = 1
  for (let i = 0; i < KEEP.length; i++) {
    const c = KEEP[i]
    const e = c[2] + 7
    const dr = r - c[0], dl = lat - c[1]
    if (dr > e || dr < -e || dl > e || dl < -e) continue
    k *= smoothstep(c[2] + 1, e, Math.sqrt(dr * dr + dl * dl))
  }
  if (r > 230 && r < 306) k *= 1 - (1 - smoothstep(16, 24, Math.abs(lat))) * smoothstep(230, 242, r) * (1 - smoothstep(296, 306, r))
  return k
}

/**
 * Foot trails off the main path (world x, z polylines, full width, how dark the trodden snow is): to the rest
 * stop, the igloo, the snowball meadow, the snow park's foot, the ski school's gap in the rope, round the
 * snowshoe loop, and from the forecourt along the rope lines to the first-aid hut and the jump's bleachers.
 * Trees keep clear of them; the sector draws them as a decal (ski/Trails.tsx).
 */
export const TRAILS: { pts: [number, number][]; w: number; tint: number }[] = [
  { pts: [rl(107.5, -1.8), rl(108.2, -5), rl(108.6, -8)], w: 1.3, tint: 0.55 },
  { pts: [rl(168.5, -1.8), rl(170.2, -7.5), rl(172.6, -13.2), rl(174.6, -17.4)], w: 1.5, tint: 0.55 },
  { pts: [rl(199, -1.8), rl(199.6, -8), rl(198.8, -14.5), rl(197.6, -21)], w: 1.5, tint: 0.55 },
  { pts: [rl(178, 1.8), rl(178.6, 8.5), rl(179.8, 15.5), rl(181.6, 21.5)], w: 1.5, tint: 0.55 },
  { pts: [rl(240, -1.8), rl(240.2, -6.5), rl(239.6, -12.5)], w: 1.5, tint: 0.55 },
  { pts: [rl(121, 10.5), rl(136, 23.5), rl(152, 31.5), rl(165.5, 34.5), rl(171, 23), rl(166, 15.5), rl(157, 8.5), rl(150, 7.8)], w: 1.2, tint: 0.45 },
  { pts: [[297, 48.5], [309, 51.5], [321, 54.5], [331, 58], [337, 63.5], [340.6, 70.8]], w: 1.6, tint: 0.6 },
  { pts: [[291, -45.5], [303, -47.8], [314, -48.8], [325, -49.3], [339, -49.8]], w: 1.6, tint: 0.6 },
]
/** Distance (m) from (x, z) to the nearest foot trail's centre line (1e9 when far from all of them). */
export function trailDist(x: number, z: number) {
  let best = 1e9
  for (let i = 0; i < TRAILS.length; i++) {
    const p = TRAILS[i].pts
    for (let j = 0; j < p.length - 1; j++) {
      const ax = p[j][0], az = p[j][1], bx = p[j + 1][0], bz = p[j + 1][1]
      if (x < Math.min(ax, bx) - 6 || x > Math.max(ax, bx) + 6 || z < Math.min(az, bz) - 6 || z > Math.max(az, bz) + 6) continue
      const dx = bx - ax, dz = bz - az
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      const ex = ax + dx * t - x, ez = az + dz * t - z
      const d = Math.sqrt(ex * ex + ez * ez)
      if (d < best) best = d
    }
  }
  return best
}

// Backdrop peaks: [r, lat, radius, height]
export const PEAKS: [number, number, number, number][] = [
  [790, 34, 92, 92],
  [716, -104, 66, 58],
  [770, 132, 64, 64],
  [690, 60, 46, 26],
  [668, -30, 44, 20],
]

/**
 * Level platforms for the lift stations in the hills (x, z, flat radius, blend): the total ground height
 * (this biome + the shared edge hill) is held at its centre value, so the stations stand level.
 */
const TERRACES: [number, number, number, number][] = [
  [568, -14, 9, 9],
  [690, 58, 13, 10],
  [570.4, -63.9, 6, 8],
  [719.7, -95.7, 7, 9],
]
let terraceH: number[] | null = null
let inTerrace = false

/** Bare mountain profile along the fall line (before ridges, runs and features). */
function mountainBase(r: number) {
  if (r <= 392) return 0
  if (r < 552) {
    const u = (r - 392) / 160
    return 31 * u * u * (1.35 - 0.35 * u)
  }
  return 31 + 18 * (1 - Math.exp(-(r - 552) / 60))
}
const sideFactor = (aoff: number) => 1 - 0.4 * smoothstep(9 * DEG, 16 * DEG, aoff)
const bell = (d: number, rad: number) => (d >= rad ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / rad))

// ---------------------------------------------------------------------------------------------------------
// Terrain

/** Scratch values written by evaluate() for the colour/density functions. */
const S = { groom: 0, glade: 0, rock: 0, park: 0 }

/**
 * evaluate()'s height alone, from inside another evaluate(): the roads' and terraces' first-use setups run one at
 * fixed points, and it writes S too, so the outer call's values are put back after it. Without that, the first
 * point that set them up lost its glade, rock and groom, and the shared forest grown in node, where nothing has set
 * them up yet, was not the browser's (3019 pines instead of 3067, most of them moved).
 */
function nestedHeight(x: number, z: number, r: number, off: number) {
  const groom = S.groom, glade = S.glade, rock = S.rock, park = S.park
  const h = evaluate(x, z, r, off, false)
  S.groom = groom
  S.glade = glade
  S.rock = rock
  S.park = park
  return h
}

function evaluate(x: number, z: number, r: number, off: number, full = true) {
  const lat = r * off
  S.groom = 0
  S.glade = 0
  S.rock = 0
  S.park = 0

  // soft rolling everywhere (the runs and the park are smoothed below)
  let h = 0.8 * noise(x * 0.011 + 3.1, z * 0.011 - 1.7)

  if (r < 400) {
    // the lower snowfields: knolls, the bunny hill, the snow park
    for (let i = 0; i < KNOLLS.length; i++) {
      const k = KNOLLS[i]
      const dr = r - k[0]
      if (dr > k[2] || dr < -k[2]) continue
      const dl = lat - k[1]
      if (dl > k[2] || dl < -k[2]) continue
      h += k[3] * bell(Math.sqrt(dr * dr + dl * dl), k[2])
    }
    const sd = r > SCHOOL.r - 38 && r < SCHOOL.r + 38 ? schoolDist(r, lat) : 1e9
    if (sd < SCHOOL.rad + 8) {
      h += SCHOOL.h * bell(sd, SCHOOL.rad)
      if (full) S.groom = 1 - smoothstep(SCHOOL.rad - 7, SCHOOL.rad + 1, sd)
    }
    const pm = parkMask(r, off)
    if (pm > 0) {
      h *= 1 - pm * 0.85
      S.park = pm
      S.groom = Math.max(S.groom, pm)
    }
    // the Glide home lane: flat but for its dish (the shared drift is cancelled too), groomed; outside the Centre
    const lm = laneMask(r, lat) * smoothstep(LANE_GROUND.r0, LANE_GROUND.r1, r)
    if (lm > 0) {
      h += (-drift(x, z) - laneDish(r, lat) - h) * lm
      if (full) S.groom = Math.max(S.groom, lm)
    }
  }

  if (r > 340) {
    // the mountain
    const base = mountainBase(r) * sideFactor(Math.abs(off))
    const dRun = runDist(r, lat)
    const ap = apron(r, lat)
    const dLift = liftDist(r, lat)
    const jm = jumpMask(r, off)
    const inRun = 1 - smoothstep(-3, 2, dRun) // 1 inside a run
    // runs are smooth channels: damp the rolling noise on them
    h *= 1 - 0.8 * Math.max(inRun, ap)
    h += base

    if (r < 760) {
      // glade ridges rise between the runs (and the lift line), higher up the mountain
      const dCut = Math.min(dRun, dLift)
      const A = 3.6 * smoothstep(392, 500, r) * (1 - smoothstep(600, 700, r))
      const ridgeAmt = smoothstep(2, 15, dCut) * (1 - jm) * (1 - ap)
      if (ridgeAmt > 0) h += A * ridgeAmt * (0.86 + 0.14 * Math.sin(x * 0.11 + 0.7) * Math.sin(z * 0.09 - 1.3) + 0.14 * Math.sin(x * 0.047 - z * 0.061))
      if (full) S.glade = smoothstep(1, 9, dCut) * (1 - jm) * (1 - ap) * smoothstep(388, 404, r)

      // the bowl at the top of the blue run
      if (r > 470 && r < 580) {
        const p = runAt(0, r, _run)
        const across = (lat - p.lat) / p.hw
        if (across > -1 && across < 1) h -= 2.6 * smoothstep(470, 535, r) * (1 - smoothstep(560, 580, r)) * (1 - across * across)
      }

      // the avalanche ridge on the clockwise flank
      if (r > 440 && off > 9 * DEG) {
        const dc = Math.abs(lat - 13.8 * DEG * r)
        const amt = 6.5 * smoothstep(445, 525, r) * bell(dc, 18)
        h += amt
        if (full && amt > 2) S.rock = Math.max(S.rock, smoothstep(2, 5, amt) * (0.55 + 0.45 * noise(x * 0.09, z * 0.09)))
      }

      // the ski-jump ridge: landing hill + knoll (max with the mountain)
      if (jm > 0) {
        const jh = jumpProfile(r) * jm
        if (jh > h) h = jh
        if (full) S.groom = Math.max(S.groom, jm * smoothstep(JUMP.land0 - 40, JUMP.land0 - 30, r) * (1 - smoothstep(JUMP.rTake - 2, JUMP.rTake + 4, r)))
      }

      // level terraces: the summit shelf and the mid-mountain hut
      const sx = x - SUMMIT.x, sz = z - SUMMIT.z
      const ds = Math.sqrt(sx * sx + sz * sz)
      if (ds < SUMMIT.flat + SUMMIT.blend) {
        const t = smoothstep(SUMMIT.flat, SUMMIT.flat + SUMMIT.blend, ds)
        h = SUMMIT.h + (h - SUMMIT.h) * t
        if (full) {
          S.glade *= t
          S.groom = Math.max(S.groom, 1 - t)
        }
      }
      const ar = r - ALM.r, al = lat - ALM.lat
      const da = Math.sqrt(ar * ar + al * al)
      if (da < ALM.flat + ALM.blend) {
        const almH = mountainBase(ALM.r) + 1.6
        const t = smoothstep(ALM.flat, ALM.flat + ALM.blend, da)
        h = almH + (h - almH) * t
        if (full) S.glade *= t
      }

      if (full) {
        // (the black run's mogul field isn't groomed)
        const moguls = r > 432 && r < 540 && Math.abs(lat - runAt(2, r, _run).lat) < 11 ? 0.65 * smoothstep(432, 446, r) * (1 - smoothstep(526, 540, r)) : 0
        S.groom = Math.max(S.groom, inRun * (1 - moguls), ap, dLift < 0 ? 0.35 : 0)
        S.glade *= 1 - inRun
      }
    }

    if (r > 560) {
      // the hills beyond: craggy peaks and a ridge line the runs climb toward
      const up = smoothstep(560, 660, r)
      let peaks = 0
      for (let i = 0; i < PEAKS.length; i++) {
        const k = PEAKS[i]
        const dr = r - k[0]
        if (dr > k[2] || dr < -k[2]) continue
        const dl = lat - k[1]
        const d = Math.sqrt(dr * dr + dl * dl)
        if (d >= k[2]) continue
        // a pointed summit on a broad base (not a dome)
        const t = 1 - d / k[2]
        peaks += k[3] * t * t * (1.7 - 0.7 * t)
      }
      const crag = ridged(x * 0.011 + 7.3, z * 0.011 - 2.1, 3)
      const ridgeLine = 26 * bell(Math.abs(r - 768), 70)
      let extra = peaks * (0.62 + 0.5 * crag * crag) + ridgeLine * (0.8 + 0.3 * crag) + 14 * crag
      // above 25 m the faces break into knife ridges and gullies
      if (extra > 25) {
        const fine = ridged(x * 0.031 - 1.9, z * 0.031 + 4.4, 2)
        extra += smoothstep(25, 60, extra) * 24 * (fine * fine - 0.4)
      }
      extra *= up * (1 - 0.6 * smoothstep(842, 880, r))
      h += extra
      S.glade *= (1 - smoothstep(650, 720, r)) * (1 - smoothstep(30, 70, extra))
    }

    // roads: graded cat tracks cut in (or built up), groomed, the firs kept off their banks
    if (r > 404 && r < 568 && !roadsBusy) {
      const q = roadNear(x, z, _road)
      if (q.i >= 0) {
        const m = roadMask(q.i, q.d)
        const lift = drift(x, z) + edgeHill(x, z, r)
        const half = ROADS[q.i].half
        const snow = h + lift
        // past the lower end the arc length runs on, so the road does (roadOnward), and fades into the snow
        const low = lowEnd(q.i), past = pastAt(q.i, x, z, low)
        const s0 = past > 0 ? (low ? q.s + past : q.s - past) : q.s
        const s = q.d <= half ? s0 : s0 + (roadSoftS(q.i, x, z, q.d) - s0) * smoothstep(half, half + 4, q.d)
        let road = roadOnward(q.i, s)
        if (past > 0) road += (snow - road) * smoothstep(0, ROAD_FADE, past)
        // below a road, inside a run you can ski: the long crest
        let toe = BANK.toe
        if (snow < road) {
          let w = 0
          for (const k of PLAY_RUNS) {
            const p = RUNS[k]
            if (r < p.r0 || r > p.r1) continue
            const at = runAt(k, r, _run)
            const off = lat - at.lat
            w = Math.max(w, 1 - smoothstep(at.hw, at.hw + BANK.runFade, off < 0 ? -off : off))
          }
          toe += (BANK.runToe - BANK.toe) * w
        }
        h = roadGround(q.i, q.d, road, snow, toe, roadGrade(q.i, s))
        // past either end, where the road meets the snow at its own height, it eases in from its flat to its edge as it
        // always did wherever the snow lies within a metre of it (nothing moves round the lift's summit terminal)
        const end = smoothstep(-2, 2, pastEnd(q.i, x, z)) * (1 - smoothstep(0.75, 1.5, snow > road ? snow - road : road - snow))
        if (end > 0) h += (road + (snow - road) * smoothstep(half, ROADS[q.i].edge, q.d) - h) * end
        h -= lift
        if (full) {
          S.groom = Math.max(S.groom, m)
          S.glade *= smoothstep(ROADS[q.i].edge - 2, ROADS[q.i].edge + 6, q.d)
          S.rock *= 1 - m
        }
      }
    }
  }
  if (r > 556 && !inTerrace) {
    if (!terraceH) {
      inTerrace = true
      terraceH = TERRACES.map(([tx, tz]) => {
        const tr = Math.sqrt(tx * tx + tz * tz)
        return nestedHeight(tx, tz, tr, Math.atan2(tz, tx)) + edgeHill(tx, tz, tr)
      })
      inTerrace = false
    }
    for (let i = 0; i < TERRACES.length; i++) {
      const t = TERRACES[i]
      const dx = x - t[0], dz = z - t[1], R = t[2] + t[3]
      if (dx > R || dx < -R || dz > R || dz < -R) continue
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d >= R) continue
      const k = smoothstep(t[2], R, d)
      const target = terraceH[i] - edgeHill(x, z, r)
      h = target + (h - target) * k
    }
  }
  return h
}

// ---------------------------------------------------------------------------------------------------------
// Colour (linear RGB constants from sRGB hex)

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const hex = (h: number) => [lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255)] as const
const POWDER = hex(0xfcfcfe)
const POWDER_SHADE = hex(0xd6dcea)
const BERM = hex(0xc3cfe6)
const GROOMED = hex(0xdce6fb)
const GLADE = hex(0xb2bfd6)
const ROCK = hex(0x7c7f88)
const ROCK_LIGHT = hex(0x9c9faa)
const PARK_SNOW = hex(0xdde8fc)

function color(x: number, z: number, r: number, off: number, out: Color) {
  evaluate(x, z, r, off)
  const groom = S.groom, glade = S.glade, park = S.park
  let rock = S.rock
  if (r > 556) {
    // steep faces on the hills show bare rock (slope by finite differences; backdrop only)
    const e = 2.5
    const h0 = evaluate(x, z, r, off)
    const hx = evaluate(x + e, z, Math.hypot(x + e, z), Math.atan2(z, x + e))
    const hz = evaluate(x, z + e, Math.hypot(x, z + e), Math.atan2(z + e, x))
    const g = Math.hypot(hx - h0, hz - h0) / e
    // bare rock on the faces steeper than ~35°, snow held on the gentler ledges
    rock = Math.max(rock, smoothstep(0.52, 0.86, g) * (0.8 + 0.2 * noise(x * 0.05, z * 0.05)))
  }
  // powder: white with soft wind-blown shading and long drift streaks (the wind comes off the mountain)
  const w = 0.5 + 0.5 * noise(x * 0.037 + 11, z * 0.037 - 4)
  const st = 0.5 + 0.5 * Math.sin(x * 0.23 + z * 0.11 + 3.2 * noise(x * 0.019 - 2, z * 0.019 + 5))
  const st2 = st * st
  const s = (0.5 * w * w + 0.3 * st2 * st2) * (1 - groom)
  let cr = POWDER[0] + (POWDER_SHADE[0] - POWDER[0]) * s
  let cg = POWDER[1] + (POWDER_SHADE[1] - POWDER[1]) * s
  let cb = POWDER[2] + (POWDER_SHADE[2] - POWDER[2]) * s
  // darker blue-grey snow under the firs
  const gl = glade > 0 ? glade * (0.55 + 0.45 * (0.5 + 0.5 * noise(x * 0.06 - 3, z * 0.06 + 8))) : 0
  cr += (GLADE[0] - cr) * gl
  cg += (GLADE[1] - cg) * gl
  cb += (GLADE[2] - cb) * gl
  // the lower snowfields: the same blue-grey under the fir clumps (firDensity's clump field), kept off the
  // path, the groomed areas and the lodge's pad
  if (r < 398) {
    const lat = r * off
    let d = 0.7 * smoothstep(0.15, 0.6, 0.5 + 0.5 * noise(x * 0.024 + 1.3, z * 0.024 - 6.1))
    const border = smoothstep(10.5 * DEG, 14 * DEG, Math.abs(off))
    if (border > 0) d = Math.max(d, border * (off > 0 ? 0.95 : 0.5))
    const px = x - 330
    const lg = 0.5 * d * smoothstep(7, 15, Math.abs(lat)) * (1 - groom) * (1 - smoothstep(388, 398, r)) * smoothstep(46, 64, Math.sqrt(px * px + z * z)) * clearing(x, z)
    if (lg > 0) {
      cr += (GLADE[0] - cr) * lg
      cg += (GLADE[1] - cg) * lg
      cb += (GLADE[2] - cb) * lg
    }
  }
  // groomed runs: smooth bluish-white, edged by a soft berm where the groomer stopped
  const gr = groom * 0.9
  const tgt = park > 0.5 ? PARK_SNOW : GROOMED
  cr += (tgt[0] - cr) * gr
  cg += (tgt[1] - cg) * gr
  cb += (tgt[2] - cb) * gr
  const berm = groom * (1 - groom) * 1.6
  if (berm > 0) {
    cr += (BERM[0] - cr) * berm
    cg += (BERM[1] - cg) * berm
    cb += (BERM[2] - cb) * berm
  }
  // rock bands
  if (rock > 0) {
    const v = 0.5 + 0.5 * noise(x * 0.11 + 5, z * 0.11)
    cr += (ROCK[0] + (ROCK_LIGHT[0] - ROCK[0]) * v - cr) * rock
    cg += (ROCK[1] + (ROCK_LIGHT[1] - ROCK[1]) * v - cg) * rock
    cb += (ROCK[2] + (ROCK_LIGHT[2] - ROCK[2]) * v - cb) * rock
  }
  out.setRGB(cr, cg, cb)
}

// ---------------------------------------------------------------------------------------------------------
// Forest

/** 0..1: how much fir forest a point wants (glades between runs, clumps in the lower snowfields). */
export function firDensity(x: number, z: number, r: number, off: number) {
  const lat = r * off
  if (r < 395) {
    // lower snowfields: clumps on knolls and along the borders; none on the park, school, apron or path
    if (parkMask(r, off) > 0.05 || schoolDist(r, lat) < SCHOOL.rad + 6 || apron(r, lat) > 0.05 || jumpMask(r, off) > 0.1) return 0
    let d = smoothstep(0.15, 0.6, 0.5 + 0.5 * noise(x * 0.024 + 1.3, z * 0.024 - 6.1))
    for (let i = 0; i < KNOLLS.length; i++) {
      const k = KNOLLS[i]
      if (Math.abs(r - k[0]) < k[2] + 4 && Math.hypot(r - k[0], lat - k[1]) < k[2] + 4) d = Math.max(d, 0.85)
    }
    const border = smoothstep(10.5 * DEG, 14 * DEG, Math.abs(off))
    d = Math.max(d * 0.7, border * (off > 0 ? 0.95 : 0.5))
    return d * smoothstep(r > 100 && r < 296 ? 9 : 7, 15, Math.abs(lat)) * clearing(x, z) * smoothstep(1.6, 3.4, trailDist(x, z)) * keepOff(r, lat)
  }
  evaluate(x, z, r, off)
  return S.glade * keepOff(r, lat)
}

/** 0..1: bare rock bands (the avalanche ridge). */
export function rockAt(x: number, z: number, r: number, off: number) {
  evaluate(x, z, r, off)
  return S.rock
}

/** 0..1: how groomed (corduroy) the snow is at a point: runs, apron, jump, park, school, summit shelf. */
export function groomAt(x: number, z: number, r: number, off: number) {
  evaluate(x, z, r, off)
  return S.groom
}

export const BIOME: Biome = {
  pines: (x, z, r, off) => firDensity(x, z, r, off) * (r < 395 ? 0.5 : 0.6),
  rocks: (x, z, r, off) => {
    if (r < 395) return 0.12
    evaluate(x, z, r, off)
    return S.groom > 0.4 ? 0 : 0.1 + 0.8 * S.rock
  },
  pineTint: '#c4d3dc',
  // the shared pines keep off the T-bar's ropes and hangers (dropped after every draw: nothing else moves)
  pineVeto: (x, z) => tbarDist(x, z) < 8,
  height: (x, z, r, off) => evaluate(x, z, r, off, false),
  color,
}
