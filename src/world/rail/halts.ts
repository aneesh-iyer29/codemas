/**
 * The halts (train.md §4.4, §5.2; build-rail work order 4): the eleven wayside stops, Hollyberry Village's included.
 * Each is a 35 m platform on the outer side of the line (d 1.7 … 5.2, its top PLATFORM_H over the held bed), a ramp at
 * the spoke end, steps at the far end, a shelter with its bench and the next-train dial, the name board's posts, a lamp
 * post and the starting semaphore, tinted per halt and dressed with its own ornament.
 * - The static parts are written into the track chunk the halt's middle falls in (`haltTasks`): no draw call of their own.
 * - `haltColliders()`: 14 a halt, 154 in all (the budget is 160).
 * - `HaltFx`: the dial lamps, lamp heads, semaphore lenses and glowing ornaments in the shared LampPool, and one
 *   InstancedMesh of semaphore arms, run from the timetable. The name boards' faces are boards.ts's.
 *
 * Track frame as in kit.ts: s clockwise, d outward, heights over the bed. A halt's spoke end is s0 downstream and s1
 * upstream; `dir` points from the spoke end along the platform. Shelter-local `u` runs along `dir` from the shelter's
 * centre; free-standing ornaments stand in the halt's `yard`, a clear stretch of platform beyond the shelter.
 *
 * Layout choices (train.md leaves them open, or they had to give way):
 * - The shelter is centred 6 m from the spoke end (§4.4's part table), clear of the spoke-end ramp; §4.4's shelter
 *   column (0.8° in) would stand on the ramp. Granite Gap's is 11 m in: its ramp comes down past the avenue's outer
 *   flag pillar and bench (rail-notes R1 and P0).
 * - The shelter stands on a deck at platform height (d 5.2 … 8.35), so it is walked into from the platform.
 * - Hollyberry's ramp runs behind the platform, down toward the town end, where sector 6's lane meets its foot
 *   (θ 189.2, d 6.2); its shelter stands just past the ramp's top.
 * - Downstream ramps fall 1:6 to d 11 (§4.4: 1:8 to d 12.8), so they end inside the halt's reserve (d ≤ 11), which the
 *   sectors keep clear; their gravel runs on from the foot to the spoke path. Steam Hollow and Gingerbread Lane have
 *   none: the springs' courtyard and the bakery's garden start there.
 * - Upstream ramps run on along the line from s1 for 7.6 m; a gravel walk beside the waiting engine then reaches the
 *   crossing deck, inside the crossbuck post.
 * - The semaphore stands 2 m past where the engine stops (upstream, where the crossing is 6 m ahead: 1.5 m short of it).
 * - Ramp feet, the ore siding and the signal posts stand on the ground as shape.ts has it, read when the halt is built.
 */
import * as THREE from 'three'
import type { ColliderDef } from '../sectors/scatter'
import { groundHeight } from '../shape'
import { PLATFORM_H, ringLength } from './route'
import { CROSSINGS, DWELL, HALTS, HEADWAY, STOPS, nextArrival, type StopId } from './timetable'
import { col, Frame, Geo, mix, newTrackAt, trackAt, trackBox, type Col, type TrackAt } from './kit'
import { LAMP, type LampPool } from './lamps'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n
const H = PLATFORM_H
/** The platform's back edge, the shelter deck's back edge, an outward ramp's foot (1:6, inside the halt's reserve). */
const BACK = 5.2
const DECK = 8.35
const RAMP_FOOT = 11.0
const RAMP_RUN = RAMP_FOOT - BACK
/** The semaphore's post (d) and its arm's pivot over the post's foot. */
const SIGNAL_D = 4.4
const ARM_Y = 4.0

type Ramp =
  | { kind: 'out'; s0: number; s1: number } // across the line, from the back edge out to RAMP_FOOT
  | { kind: 'along'; s0: number; s1: number; d0: number; d1: number; down: 1 | -1 } // along the line, falling toward ±s

export type HaltSpec = {
  stop: StopId
  /** STOPS index (1–11) */
  idx: number
  name: string
  s0: number
  s1: number
  upstream: boolean
  dir: 1 | -1
  spoke: number
  far: number
  /** where the engine's nose stops */
  front: number
  /** the shelter's centre */
  shelter: number
  /** where the free-standing ornaments start (they run on along dir from here) */
  yard: number
  ramp: Ramp
  gravel: { s0: number; s1: number; d0: number; d1: number } | null
  /** the steps' s range, on the back edge at the far end */
  steps: readonly [number, number]
  lampPost: number
  board: number
  signal: number
  tint: Col
  dark: Col
}

const TINT: Record<StopId, string> = {
  central: '#2e5b45',
  village: '#b23a48',
  springs: '#c4512f',
  lighthouse: '#2f4d7a',
  observatory: '#3d3a7a',
  bakery: '#d9708f',
  castle: '#8fc4e8',
  rushmore: '#7d7469',
  lake: '#3f8a8c',
  mill: '#a8432f',
  ski: '#2f6b4f',
  library: '#6e2f35',
}

/** The crossing nearest after (sign +1) or before (−1) arc position s, lifted next to s. */
function crossingFrom(s: number, sign: 1 | -1): number {
  let best = Infinity, at = s
  for (const c of CROSSINGS) {
    const gap = mod(sign * (c.s - s), L)
    if (gap < best) {
      best = gap
      at = s + sign * gap
    }
  }
  return at
}

const BLACK = col('#000000')

function makeSpec(h: (typeof HALTS)[number]): HaltSpec {
  const idx = STOPS.findIndex((x) => x.id === h.stop)
  const st = STOPS[idx]
  const s0 = st.platform.s0
  const s1 = s0 + mod(st.platform.s1 - s0, L)
  const up = h.upstream
  const dir: 1 | -1 = up ? -1 : 1
  const spoke = up ? s1 : s0, far = up ? s0 : s1
  const front = s0 + mod(st.frontS - s0, L)
  const board = (s0 + s1) / 2
  let shelter = spoke + dir * 6
  let ramp: Ramp
  let gravel: HaltSpec['gravel'] = null
  if (h.stop === 'village') {
    ramp = { kind: 'along', s0: s0 + 1.0, s1: s0 + 8.6, d0: BACK, d1: 7.2, down: -1 }
    shelter = s0 + 12.2
  } else if (up) {
    ramp = { kind: 'along', s0: s1, s1: s1 + 7.6, d0: 2.2, d1: 4.7, down: 1 }
    gravel = { s0: s1 + 7.6, s1: crossingFrom(s1, 1) - 3.0, d0: 2.2, d1: 3.7 }
  } else if (h.stop === 'rushmore') {
    ramp = { kind: 'out', s0: s0 + 4.4, s1: s0 + 6.9 }
    shelter = s0 + 11.0
  } else {
    ramp = { kind: 'out', s0, s1: s0 + 2.5 }
    // from the ramp's foot back to the spoke path's edge (the path is 4 m wide); not where a site's own ground starts
    if (h.stop !== 'springs' && h.stop !== 'bakery') gravel = { s0: crossingFrom(s0, -1) + 2.2, s1: s0 + 2.5, d0: RAMP_FOOT, d1: RAMP_FOOT + 1.6 }
  }
  // the village's shelter crowds the board, so its ornaments stand past the board
  const yard = h.stop === 'village' ? board + 2.0 : shelter + dir * 3.9
  const tint = col(TINT[h.stop])
  return {
    stop: h.stop,
    idx,
    name: st.name,
    s0,
    s1,
    upstream: up,
    dir,
    spoke,
    far,
    front,
    shelter,
    yard,
    ramp,
    gravel,
    steps: up ? [s0 + 1.0, s0 + 2.8] : [s1 - 2.8, s1 - 1.0],
    lampPost: far - dir * 0.6,
    board,
    // Gingerbread Lane's: 1.2 m on, clear of sector 10's gumballs at d 4.1–4.7
    signal: up ? front - 1.5 : front + (h.stop === 'bakery' ? 3.2 : 2),
    tint,
    dark: mix(tint, BLACK, 0.45),
  }
}

/** Every halt, in HALTS order (the village first). Pure arc positions: nothing here reads the ground. */
export const HALT_SPECS: readonly HaltSpec[] = HALTS.map(makeSpec)

// ---- shared bits --------------------------------------------------------------------------------------------------

const STONE = col('#9a948a'), COPING = col('#b9b3a7'), SNOW = col('#dfe4e9'), EDGE = col('#fbfaf4')
const RAMP_TOP = col('#cdc8bd'), GRAVEL = col('#9d978c'), WOOD = col('#6b4a32'), WOOD_D = col('#4c3323')
const IRON = col('#2d2d32'), BRASS = col('#c9a23a'), ROOF_SNOW = col('#eef2f5'), BOARD_RIM = col('#2f5d45')
const DIAL_FACE = col('#1b2420'), RED = col('#b8262c'), WHITE = col('#f2efe6'), POST_GREY = col('#8d8a84'), POST_PALE = col('#d8d4ca')

type Shapes = { cyl: THREE.BufferGeometry; ball: THREE.BufferGeometry; torus: THREE.BufferGeometry; cone: THREE.BufferGeometry }
let _shapes: Shapes | null = null
/** Unit shapes, made once: cylinder r 1 h 1 (axis y), ball r 1, torus r 1 tube 0.25 (axis z), cone r 1 h 1 (axis y, apex up). */
function shapes(): Shapes {
  return (_shapes ??= {
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    ball: new THREE.IcosahedronGeometry(1, 1),
    torus: new THREE.TorusGeometry(1, 0.25, 6, 16),
    cone: new THREE.ConeGeometry(1, 1, 8),
  })
}

const fr = new Frame()
const _t = newTrackAt(), _t2 = newTrackAt(), _tg = newTrackAt()
const _M = new THREE.Matrix4(), _R = new THREE.Matrix4(), _S = new THREE.Matrix4(), _E = new THREE.Euler()

/** The ground's height over the bed at track (s, d). */
function groundRel(s: number, d: number): number {
  const t = trackAt(s, _tg)
  return groundHeight(t.x + t.ox * d, t.z + t.oz * d) - t.bed
}

/**
 * A unit shape placed at track (s, d), y over the bed, scaled, then turned by Euler (rx, ry, rz) in the car convention
 * (x along +s, y up, z inward).
 */
function put(g: Geo, shape: THREE.BufferGeometry, s: number, d: number, y: number, sx: number, sy: number, sz: number, k: Col, rx = 0, ry = 0, rz = 0) {
  fr.at(s, d, 0).matrix(_M, 0, y, 0)
  _R.makeRotationFromEuler(_E.set(rx, ry, rz))
  _S.makeScale(sx, sy, sz)
  g.add(shape, _M.multiply(_R).multiply(_S), k)
}

/** A box at track (s, d), centred y over the bed, half-sizes along s, up and d. */
function box(g: Geo, s: number, d: number, y: number, hs: number, hy: number, hd: number, k: Col, skip = 0) {
  fr.at(s, d, 0).box(g, 0, y, 0, hs, hy, hd, k, skip)
}

/** s of shelter-local u, and of yard offset k. */
const su = (h: HaltSpec, u: number) => h.shelter + h.dir * u
const sy = (h: HaltSpec, k: number) => h.yard + h.dir * k

const P = (t: TrackAt, d: number, y: number) => [t.x + t.ox * d, t.bed + y, t.z + t.oz * d] as const

// ---- the standard halt --------------------------------------------------------------------------------------------

function platform(g: Geo, h: HaltSpec) {
  const { s0, s1 } = h
  trackBox(g, s0, s1, 1.75, BACK, -0.3, H - 0.06, STONE, STONE, 2)
  trackBox(g, s0, s1, 1.6, BACK + 0.05, H - 0.06, H, COPING, SNOW)
  // the white edge line, 0.25 m wide
  trackBox(g, s0, s1, 1.63, 1.88, H, H + 0.006, EDGE, EDGE, 61)
  // the shelter's deck: swept stone under the roof
  const a = h.shelter - 3.3, b = h.shelter + 3.3
  trackBox(g, a, b, BACK, DECK - 0.05, -0.3, H - 0.06, STONE, STONE, 2 | 16)
  trackBox(g, a, b, BACK + 0.05, DECK, H - 0.06, H, COPING, COPING, 16)
}

/** Where a ramp's surface meets the ground, over the bed: at the foot's two corners (out) or its middle (along). */
function rampFeet(r: Ramp): [number, number] {
  if (r.kind === 'out') return [groundRel(r.s0, RAMP_FOOT) + 0.02, groundRel(r.s1, RAMP_FOOT) + 0.02]
  const s = r.down > 0 ? r.s1 : r.s0
  const f = groundRel(s, (r.d0 + r.d1) / 2) + 0.02
  return [f, f]
}

/** A slab whose top falls from the platform's height to the ground, with sides into the ground. */
function ramp(g: Geo, h: HaltSpec) {
  const r = h.ramp
  const [fa, fb] = rampFeet(r)
  const n = 4
  if (r.kind === 'out') {
    const a = trackAt(r.s0, _t), b = trackAt(r.s1, _t2)
    const base = Math.min(-0.3, fa - 0.3, fb - 0.3)
    const k = (H - (fa + fb) / 2) / RAMP_RUN, nl = Math.hypot(k, 1)
    const ox = (a.ox + b.ox) / 2, oz = (a.oz + b.oz) / 2
    for (let i = 0; i < n; i++) {
      const d0 = BACK + (RAMP_RUN * i) / n, d1 = BACK + (RAMP_RUN * (i + 1)) / n
      const ya0 = H + ((fa - H) * i) / n, ya1 = H + ((fa - H) * (i + 1)) / n
      const yb0 = H + ((fb - H) * i) / n, yb1 = H + ((fb - H) * (i + 1)) / n
      g.quad(...P(a, d0, ya0), ...P(b, d0, yb0), ...P(b, d1, yb1), ...P(a, d1, ya1), (ox * k) / nl, 1 / nl, (oz * k) / nl, RAMP_TOP)
      // the two sides, down into the ground
      for (const [t, y0, y1, f] of [[a, ya0, ya1, -1], [b, yb0, yb1, 1]] as const) {
        g.quad(...P(t, d0, y0), ...P(t, d1, y1), ...P(t, d1, base), ...P(t, d0, base), t.fx * f, 0, t.fz * f, STONE)
      }
    }
    // the foot's end face
    g.quad(...P(a, RAMP_FOOT, fa), ...P(b, RAMP_FOOT, fb), ...P(b, RAMP_FOOT, base), ...P(a, RAMP_FOOT, base), ox, 0, oz, STONE)
    return
  }
  // along the line: the top at H at the high end and on the ground at the low end
  const run = r.s1 - r.s0
  const high = r.down > 0 ? r.s0 : r.s1
  const foot = fa
  const base = Math.min(-0.3, foot - 0.3)
  const k = ((H - foot) / run) * r.down, nl = Math.hypot(k, 1)
  for (let i = 0; i < n; i++) {
    const sa = r.s0 + (run * i) / n, sb = r.s0 + (run * (i + 1)) / n
    const ya = H + (foot - H) * (Math.abs(sa - high) / run), yb = H + (foot - H) * (Math.abs(sb - high) / run)
    const a = trackAt(sa, _t), b = trackAt(sb, _t2)
    const fx = (a.fx + b.fx) / 2, fz = (a.fz + b.fz) / 2, ox = (a.ox + b.ox) / 2, oz = (a.oz + b.oz) / 2
    g.quad(...P(a, r.d0, ya), ...P(a, r.d1, ya), ...P(b, r.d1, yb), ...P(b, r.d0, yb), (fx * k) / nl, 1 / nl, (fz * k) / nl, RAMP_TOP)
    // the outer side always; the inner one unless it stands against the platform's back
    for (const [d, f] of [[r.d0, -1], [r.d1, 1]] as const) {
      if (d === BACK) continue
      g.quad(...P(a, d, ya), ...P(b, d, yb), ...P(b, d, base), ...P(a, d, base), ox * f, 0, oz * f, STONE)
    }
  }
  const t = trackAt(r.down > 0 ? r.s1 : r.s0, _t)
  const e = r.down > 0 ? 1 : -1
  g.quad(...P(t, r.d0, foot), ...P(t, r.d1, foot), ...P(t, r.d1, base), ...P(t, r.d0, base), t.fx * e, 0, t.fz * e, STONE)
}

/** Four risers of H/4 down from the back edge at the far end. */
function steps(g: Geo, h: HaltSpec) {
  const [a, b] = h.steps
  const base = Math.min(-0.3, groundRel((a + b) / 2, BACK + 0.9) - 0.3)
  for (let k = 1; k <= 3; k++) trackBox(g, a, b, BACK + (k - 1) * 0.3, BACK + k * 0.3, base, H - (k * H) / 4, STONE, RAMP_TOP, 16, 2)
}

/** Gravel laid on the ground, a little proud of it. */
function gravel(g: Geo, h: HaltSpec) {
  const v = h.gravel
  if (!v || v.s1 <= v.s0) return
  const ns = Math.max(1, Math.ceil((v.s1 - v.s0) / 1.5)), nd = Math.max(1, Math.ceil((v.d1 - v.d0) / 1.1))
  const corner = (i: number, j: number) => {
    const t = trackAt(v.s0 + ((v.s1 - v.s0) * i) / ns, _t)
    const d = v.d0 + ((v.d1 - v.d0) * j) / nd
    const x = t.x + t.ox * d, z = t.z + t.oz * d
    return [x, groundHeight(x, z) + 0.03, z] as const
  }
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nd; j++) g.quad(...corner(i, j), ...corner(i + 1, j), ...corner(i + 1, j + 1), ...corner(i, j + 1), 0, 1, 0, GRAVEL)
}

/** The shelter, its roof, bench and dial, on its frame at the centreline (lx along +s, lz = d). */
function shelter(g: Geo, h: HaltSpec) {
  const T = h.tint, D = h.dark
  fr.at(h.shelter, 0, 0)
  fr.box(g, 0, H + 1.6, 8.02, 3.0, 1.6, 0.07, T)
  for (const lx of [-2.95, 2.95]) fr.box(g, lx, H + 1.6, 7.35, 0.06, 1.6, 0.75, T)
  for (const lx of [-2.9, 2.9]) fr.box(g, lx, H + 1.6, 5.55, 0.08, 1.6, 0.08, D)
  fr.box(g, 0, H + 3.12, 5.55, 3.0, 0.08, 0.08, D)
  // bench: seat, back, three iron legs
  fr.box(g, 0, H + 0.43, 7.66, 2.3, 0.03, 0.22, WOOD)
  fr.box(g, 0, H + 0.78, 7.9, 2.3, 0.17, 0.025, WOOD)
  for (const lx of [-2.0, 0, 2.0]) fr.box(g, lx, H + 0.2, 7.66, 0.04, 0.2, 0.18, IRON)
  // roof: two snowy planes over a darker underside, the ridge along the line
  const y0 = H + 3.2, y1 = H + 3.85, dF = 5.1, dR = 6.8, dB = 8.5, hx = 3.35
  const p = (lx: number, ly: number, lz: number) => fr.p(lx, ly, lz, [0, 0, 0])
  const quadL = (A: number[], B: number[], C: number[], E: number[], n: readonly number[], k: Col) =>
    g.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], E[0], E[1], E[2], n[0], n[1], n[2], k)
  // the planes rise 0.65 m over 1.7 m: their normals lean 0.36 toward the line (front) or away from it (back)
  const nF = [-fr.S[0] * 0.36, 0.93, -fr.S[2] * 0.36], nB = [fr.S[0] * 0.36, 0.93, fr.S[2] * 0.36]
  quadL(p(-hx, y0, dF), p(hx, y0, dF), p(hx, y1, dR), p(-hx, y1, dR), nF, ROOF_SNOW)
  quadL(p(-hx, y1, dR), p(hx, y1, dR), p(hx, y0, dB), p(-hx, y0, dB), nB, ROOF_SNOW)
  const nFd = nF.map((v) => -v), nBd = nB.map((v) => -v)
  quadL(p(-hx, y0 - 0.1, dF), p(hx, y0 - 0.1, dF), p(hx, y1 - 0.1, dR), p(-hx, y1 - 0.1, dR), nFd, D)
  quadL(p(-hx, y1 - 0.1, dR), p(hx, y1 - 0.1, dR), p(hx, y0 - 0.1, dB), p(-hx, y0 - 0.1, dB), nBd, D)
  // fascias along the eaves, and the gables (both faces; each triangle wound to face its own way)
  fr.box(g, 0, y0 - 0.05, dF, hx, 0.06, 0.03, D)
  fr.box(g, 0, y0 - 0.05, dB, hx, 0.06, 0.03, D)
  for (const lx of [-2.98, 2.98])
    for (const f of [-1, 1]) {
      const x = lx + f * 0.02
      const A = p(x, y0, dF + 0.1), B = p(x, y0, dB - 0.1), C = p(x, y1 - 0.05, dR)
      const nx = fr.F[0] * f, nz = fr.F[2] * f
      const a = g.vert(A[0], A[1], A[2], nx, 0, nz, T), b = g.vert(B[0], B[1], B[2], nx, 0, nz, T), c = g.vert(C[0], C[1], C[2], nx, 0, nz, T)
      // (B − A) × (C − A) against the normal
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2]
      if ((uy * wz - uz * wy) * nx + (ux * wy - uy * wx) * nz >= 0) g.tri(a, b, c)
      else g.tri(a, c, b)
    }
  // the dial's disc and brass rim on the spoke-end post, facing the line
  const lx = -h.dir * 2.9
  fr.matrix(_M, lx, H + 2.45, 5.42)
  _R.makeRotationX(Math.PI / 2)
  g.add(shapes().cyl, _M.clone().multiply(_R).multiply(_S.makeScale(0.45, 0.05, 0.45)), DIAL_FACE)
  g.add(shapes().torus, _M.clone().multiply(_S.makeScale(0.46, 0.46, 0.25)), BRASS)
}

/** The name board's posts and rim. The posts (d 4.575 … 4.625) stay inside the rim (4.57 … 4.63), so a long name's
 *  first and last letters, which reach them, show on both faces. */
function boardPosts(g: Geo, h: HaltSpec) {
  for (const ds of [-1.45, 1.45]) box(g, h.board + ds, 4.6, H + 1.5, 0.05, 1.5, 0.025, IRON, 1)
  box(g, h.board, 4.6, H + 2.6, 1.68, 0.42, 0.03, BOARD_RIM)
}

/** The lamp post: base, column, collar and cap (its globe is a lamp in the pool). */
function lampPost(g: Geo, h: HaltSpec) {
  const s = h.lampPost
  box(g, s, 4.8, H + 0.1, 0.16, 0.1, 0.16, IRON, 1)
  put(g, shapes().cyl, s, 4.8, H + 1.6, 0.06, 3.0, 0.06, IRON)
  box(g, s, 4.8, H + 3.12, 0.1, 0.03, 0.1, IRON)
  box(g, s, 4.8, H + 3.52, 0.2, 0.03, 0.2, IRON)
  put(g, shapes().cone, s, 4.8, H + 3.64, 0.12, 0.2, 0.12, IRON)
}

/** The semaphore's post, finial and ladder rungs (its arm is HaltFx's). */
function semaphore(g: Geo, h: HaltSpec) {
  const s = h.signal, d = SIGNAL_D
  const y0 = groundRel(s, d)
  box(g, s, d, y0 + 0.05, 0.22, 0.25, 0.22, POST_GREY, 1)
  box(g, s, d, y0 + 2.4, 0.07, 2.25, 0.07, POST_PALE, 1)
  box(g, s, d, y0 + 4.7, 0.05, 0.06, 0.05, IRON)
  put(g, shapes().cone, s, d, y0 + 4.85, 0.09, 0.2, 0.09, IRON)
  for (let k = 0; k < 9; k++) box(g, s, d + 0.16, y0 + 0.5 + k * 0.4, 0.14, 0.012, 0.012, IRON)
}

// ---- the ornaments ------------------------------------------------------------------------------------------------

/**
 * A glowing bit an ornament keeps lit: in the shelter's frame (u) or the yard's (k), d, height over the bed, size and
 * colour (linear, HDR).
 */
type Glow = { u?: number; k?: number; d: number; y: number; sx: number; sy: number; sz: number; color: readonly [number, number, number] }
const WARM = [2.4, 1.5, 0.6] as const
const glowS = (h: HaltSpec, gl: Glow) => (gl.k !== undefined ? sy(h, gl.k) : su(h, gl.u ?? 0))

/** A small lantern: base, four corner posts and a cap round a glow at its middle (the glow is listed separately). */
function lantern(g: Geo, s: number, d: number, y: number, k: Col = IRON) {
  box(g, s, d, y - 0.11, 0.08, 0.015, 0.08, k)
  for (const a of [-0.065, 0.065]) for (const b of [-0.065, 0.065]) box(g, s + a, d + b, y, 0.012, 0.1, 0.012, k)
  box(g, s, d, y + 0.115, 0.095, 0.02, 0.095, k)
  put(g, shapes().cone, s, d, y + 0.2, 0.07, 0.13, 0.07, k)
}

const ORNAMENTS: Record<StopId, { geo: (g: Geo, h: HaltSpec) => void; glow: Glow[] }> = {
  central: { geo() {}, glow: [] },
  village: {
    // a wreath on the spoke-end gable, a holly planter and a luggage trolley of wrapped trunks
    geo(g, h) {
      put(g, shapes().torus, su(h, -3.06), 6.8, H + 3.45, 0.3, 0.3, 0.5, col('#2e5a36'), 0, Math.PI / 2, 0)
      box(g, su(h, -3.1), 6.8, H + 3.18, 0.03, 0.07, 0.12, RED)
      box(g, sy(h, 0.5), 4.7, H + 0.22, 0.26, 0.22, 0.26, WOOD_D)
      put(g, shapes().ball, sy(h, 0.5), 4.7, H + 0.62, 0.34, 0.3, 0.34, col('#25472b'))
      for (let k = 0; k < 6; k++) put(g, shapes().ball, sy(h, 0.5 + Math.cos(k) * 0.24), 4.7 + Math.sin(k * 2.3) * 0.24, H + 0.7 + (k % 3) * 0.07, 0.05, 0.05, 0.05, RED)
      const k0 = 2.6
      box(g, sy(h, k0), 4.4, H + 0.28, 0.75, 0.04, 0.4, IRON)
      for (const du of [-0.55, 0.55]) for (const dd of [-0.38, 0.38]) put(g, shapes().cyl, sy(h, k0 + du), 4.4 + dd, H + 0.12, 0.12, 0.04, 0.12, IRON, Math.PI / 2, 0, 0)
      box(g, sy(h, k0 + 0.78), 4.4, H + 0.75, 0.03, 0.5, 0.35, IRON)
      box(g, sy(h, k0 - 0.2), 4.4, H + 0.52, 0.42, 0.2, 0.3, col('#8e2b2b'))
      box(g, sy(h, k0 - 0.2), 4.4, H + 0.52, 0.04, 0.205, 0.305, BRASS)
      box(g, sy(h, k0 + 0.15), 4.42, H + 0.88, 0.32, 0.16, 0.24, col('#2f5d45'))
      box(g, sy(h, k0 + 0.15), 4.42, H + 0.88, 0.325, 0.165, 0.03, RED)
      box(g, sy(h, k0 - 0.05), 4.38, H + 1.16, 0.22, 0.12, 0.18, col('#eadfc6'))
    },
    glow: [],
  },
  springs: {
    // a bamboo screen inside the far end wall, a stone lantern, and a tea kettle on a brazier
    geo(g, h) {
      for (let k = 0; k < 9; k++) put(g, shapes().cyl, su(h, 2.8), 6.7 + k * 0.17, H + 1.0, 0.035, 2.0, 0.035, col(k % 2 ? '#7f9c3c' : '#6f8c33'))
      for (const y of [0.5, 1.6]) box(g, su(h, 2.8), 7.38, H + y, 0.03, 0.02, 0.8, WOOD_D)
      const k0 = 0.6, stone = col('#9a968e')
      box(g, sy(h, k0), 4.6, H + 0.06, 0.28, 0.06, 0.28, col('#8f8b84'))
      box(g, sy(h, k0), 4.6, H + 0.42, 0.1, 0.3, 0.1, stone)
      box(g, sy(h, k0), 4.6, H + 0.74, 0.22, 0.03, 0.22, stone)
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) box(g, sy(h, k0) + a, 4.6 + b, H + 0.92, 0.035, 0.16, 0.035, stone)
      box(g, sy(h, k0), 4.6, H + 1.12, 0.3, 0.05, 0.3, col('#8a867f'))
      box(g, sy(h, k0), 4.6, H + 1.22, 0.12, 0.05, 0.12, col('#8a867f'))
      const k1 = 3.0
      for (let k = 0; k < 3; k++) put(g, shapes().cyl, sy(h, k1 + Math.cos(k * 2.1) * 0.22), 4.6 + Math.sin(k * 2.1) * 0.22, H + 0.25, 0.025, 0.5, 0.025, IRON)
      put(g, shapes().cyl, sy(h, k1), 4.6, H + 0.52, 0.3, 0.1, 0.3, IRON)
      put(g, shapes().ball, sy(h, k1), 4.6, H + 0.72, 0.17, 0.14, 0.17, col('#3a3a40'))
      box(g, sy(h, k1 + 0.2), 4.6, H + 0.78, 0.09, 0.025, 0.025, col('#3a3a40'))
    },
    glow: [
      { k: 0.6, d: 4.6, y: H + 0.92, sx: 0.13, sy: 0.13, sz: 0.13, color: WARM },
      { k: 3.0, d: 4.6, y: H + 0.6, sx: 0.22, sy: 0.04, sz: 0.22, color: [2.6, 0.9, 0.25] },
    ],
  },
  lighthouse: {
    // a ship's bell on a post, a lifebuoy on the back wall and a coil of rope
    geo(g, h) {
      const k0 = 0.5
      box(g, sy(h, k0), 4.6, H + 0.95, 0.06, 0.95, 0.06, WOOD_D, 1)
      box(g, sy(h, k0), 4.45, H + 1.85, 0.04, 0.04, 0.2, IRON)
      put(g, shapes().cone, sy(h, k0), 4.3, H + 1.62, 0.16, 0.3, 0.16, BRASS)
      put(g, shapes().torus, su(h, 1.2), 7.93, H + 1.75, 0.3, 0.3, 0.45, WHITE)
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4
        fr.at(su(h, 1.2), 0, 0)
        fr.box(g, Math.cos(a) * 0.3, H + 1.75 + Math.sin(a) * 0.3, 7.91, 0.06, 0.06, 0.05, RED)
      }
      for (let k = 0; k < 3; k++) put(g, shapes().torus, sy(h, 2.0), 4.8, H + 0.05 + k * 0.06, 0.26 - k * 0.03, 0.26 - k * 0.03, 0.22, col('#b89a6a'), Math.PI / 2, 0, 0)
    },
    glow: [],
  },
  observatory: {
    // a brass star on the ridge and a small brass telescope on its tripod
    geo(g, h) {
      box(g, h.shelter, 6.8, H + 4.0, 0.025, 0.15, 0.025, BRASS)
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * Math.PI) / 5
        fr.at(h.shelter, 0, 0)
        const o = fr.p(0, H + 4.35, 6.8)
        const A = [Math.sin(a) * fr.F[0], Math.cos(a), Math.sin(a) * fr.F[2]], B = [Math.cos(a) * fr.F[0], -Math.sin(a), Math.cos(a) * fr.F[2]]
        g.box([o[0] + A[0] * 0.13, o[1] + A[1] * 0.13, o[2] + A[2] * 0.13], A, B, fr.S, 0.13, 0.05, 0.02, BRASS)
      }
      const k0 = 0.8
      // the legs lean in, their tops meeting under the tube (car z is inward, so a leg out at +d tilts toward +z)
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1
        put(g, shapes().cyl, sy(h, k0 + Math.cos(a) * 0.18), 4.5 + Math.sin(a) * 0.18, H + 0.55, 0.018, 1.1, 0.018, WOOD_D, 0.33 * Math.sin(a), 0, 0.33 * h.dir * Math.cos(a))
      }
      // the tube points up the line at about 29°, toward −dir; the eyepiece is at its lower end
      put(g, shapes().cyl, sy(h, k0), 4.5, H + 1.2, 0.06, 0.95, 0.06, BRASS, 0, 0, h.dir * (Math.PI / 2 - 0.5))
      put(g, shapes().cyl, sy(h, k0 + 0.42), 4.5, H + 0.97, 0.035, 0.12, 0.035, IRON, 0, 0, h.dir * (Math.PI / 2 - 0.5))
    },
    glow: [],
  },
  bakery: {
    // candy-striped front posts, gingerbread trim under the front eave, and a gumdrop planter
    geo(g, h) {
      fr.at(h.shelter, 0, 0)
      for (const lx of [-2.9, 2.9]) for (let k = 0; k < 16; k++) fr.box(g, lx, H + 0.1 + k * 0.2, 5.55, 0.085, 0.1, 0.085, k % 2 ? WHITE : RED)
      for (let k = 0; k < 24; k++) {
        const lx = -2.88 + k * 0.25
        fr.box(g, lx, H + 3.0 - (k % 2) * 0.04, 5.1, 0.1, 0.07 + (k % 2) * 0.04, 0.025, col('#9a5a2c'))
        fr.box(g, lx, H + 2.94 - (k % 2) * 0.08, 5.07, 0.03, 0.02, 0.01, WHITE)
      }
      const k0 = 0.6
      box(g, sy(h, k0), 4.6, H + 0.2, 0.32, 0.2, 0.32, WHITE)
      box(g, sy(h, k0), 4.6, H + 0.38, 0.33, 0.03, 0.33, col('#d9708f'))
      const drops = ['#d6283b', '#3c9a3c', '#f2c12e', '#7b3fa0', '#f07a1e', '#d6283b', '#3c9a3c']
      drops.forEach((c, k) => put(g, shapes().ball, sy(h, k0 + Math.cos(k * 0.9) * 0.1 * (k % 3)), 4.6 + Math.sin(k * 0.9) * 0.1 * (k % 3), H + 0.48, 0.09, 0.08, 0.09, col(c)))
    },
    glow: [],
  },
  castle: {
    // ice-blue glass panels on the end walls, an icicle fringe and a blue-flame brazier
    geo(g, h) {
      fr.at(h.shelter, 0, 0)
      for (const lx of [-3.02, 3.02]) {
        fr.box(g, lx, H + 1.9, 7.3, 0.015, 0.9, 0.6, col('#bfe3f5'))
        fr.box(g, lx, H + 1.9, 7.3, 0.02, 0.92, 0.03, col('#e9f6fc'))
      }
      for (let k = 0; k < 18; k++) {
        const lx = -3.2 + k * 0.38, len = 0.18 + ((k * 7) % 5) * 0.06
        const o = fr.p(lx, H + 3.12 - len / 2, 5.08)
        _M.makeRotationX(Math.PI).setPosition(o[0], o[1], o[2])
        g.add(shapes().cone, _M.multiply(_S.makeScale(0.035, len, 0.035)), col('#e6f4fb'))
      }
      const k0 = 0.6
      for (let k = 0; k < 3; k++) put(g, shapes().cyl, sy(h, k0 + Math.cos(k * 2.1) * 0.25), 4.6 + Math.sin(k * 2.1) * 0.25, H + 0.3, 0.03, 0.6, 0.03, IRON)
      put(g, shapes().cyl, sy(h, k0), 4.6, H + 0.62, 0.34, 0.12, 0.34, IRON)
    },
    glow: [{ k: 0.6, d: 4.6, y: H + 0.85, sx: 0.2, sy: 0.32, sz: 0.2, color: [0.35, 1.3, 3.2] }],
  },
  rushmore: {
    // a granite plinth with a pick and a lantern, and an ore cart on a stub siding behind the platform's far end
    geo(g, h) {
      const k0 = 0.9
      box(g, sy(h, k0), 4.55, H + 0.25, 0.5, 0.25, 0.4, col('#8a8580'))
      box(g, sy(h, k0 + 0.1), 4.6, H + 0.68, 0.36, 0.18, 0.3, col('#96918b'))
      put(g, shapes().cyl, sy(h, k0 - 0.55), 4.25, H + 0.45, 0.025, 0.9, 0.025, WOOD, 0, 0, h.dir * 0.35)
      box(g, sy(h, k0 - 0.71), 4.25, H + 0.88, 0.04, 0.03, 0.28, col('#5c5c62'))
      lantern(g, sy(h, k0 + 0.1), 4.6, H + 0.98)
      // the stub siding: two rails and five sleepers, d 6.95–8.05, on the ground, then the cart
      const a = h.far - h.dir * 9, b = h.far - h.dir * 4.5
      const lo = Math.min(a, b), hi = Math.max(a, b), c = (lo + hi) / 2
      const y = groundRel(c, 7.5)
      for (let k = 0; k < 5; k++) trackBox(g, lo + 0.3 + k * 0.95, lo + 0.45 + k * 0.95, 6.95, 8.05, y - 0.08, y + 0.06, col('#5a4636'), col('#6a5442'))
      for (const d of [7.2, 7.8]) trackBox(g, lo, hi, d - 0.03, d + 0.03, y + 0.06, y + 0.14, col('#4d4d55'), col('#8c8c94'), 0, 1.5)
      box(g, c, 7.5, y + 0.6, 0.6, 0.3, 0.42, col('#4a4a4f'))
      box(g, c, 7.5, y + 0.93, 0.5, 0.08, 0.34, col('#6e6a62'))
      for (const ds of [-0.35, 0.35]) for (const dd of [-0.3, 0.3]) put(g, shapes().cyl, c + ds, 7.5 + dd, y + 0.27, 0.13, 0.05, 0.13, IRON, Math.PI / 2, 0, 0)
      box(g, c + 0.15, 7.45, y + 1.04, 0.12, 0.08, 0.1, BRASS)
    },
    glow: [{ k: 1.0, d: 4.6, y: H + 0.98, sx: 0.045, sy: 0.075, sz: 0.045, color: WARM }],
  },
  lake: {
    // an ice-fishing sled with its bucket, and skates hung on the back wall
    geo(g, h) {
      const k0 = 0.8
      for (const dd of [-0.22, 0.22]) {
        box(g, sy(h, k0), 4.6 + dd, H + 0.04, 0.55, 0.02, 0.02, IRON)
        box(g, sy(h, k0 + 0.58), 4.6 + dd, H + 0.12, 0.04, 0.09, 0.02, IRON)
      }
      box(g, sy(h, k0), 4.6, H + 0.2, 0.5, 0.03, 0.26, WOOD)
      put(g, shapes().cyl, sy(h, k0 - 0.15), 4.6, H + 0.36, 0.14, 0.26, 0.14, col('#8d969c'))
      fr.at(h.shelter, 0, 0)
      for (const lx of [-0.9, -0.62]) {
        fr.box(g, lx, H + 1.85, 7.9, 0.12, 0.11, 0.05, col('#f0ece4'))
        fr.box(g, lx, H + 1.7, 7.9, 0.15, 0.012, 0.02, col('#b9c2c8'))
        fr.box(g, lx, H + 2.05, 7.93, 0.008, 0.12, 0.008, col('#7a6a5a'))
      }
    },
    glow: [],
  },
  mill: {
    // a firewood stack inside the far end wall, a lantern on the far front post, a warm window in the back wall
    geo(g, h) {
      for (let row = 0; row < 4; row++)
        for (let k = 0; k < 3 - (row >> 1); k++) put(g, shapes().cyl, su(h, 2.82 - k * 0.17 - (row % 2) * 0.085), 7.0, H + 0.085 + row * 0.15, 0.08, 0.8, 0.08, col((k + row) % 2 ? '#7a5a3c' : '#6b4d33'), Math.PI / 2, 0, 0)
      fr.at(h.shelter, 0, 0)
      fr.box(g, 0, H + 1.75, 7.94, 0.58, 0.46, 0.03, WOOD_D)
      fr.box(g, 0, H + 1.75, 7.87, 0.02, 0.42, 0.02, WOOD_D)
      fr.box(g, 0, H + 1.75, 7.87, 0.54, 0.02, 0.02, WOOD_D)
      lantern(g, su(h, 2.9), 5.38, H + 2.3)
    },
    glow: [
      { u: 0, d: 7.9, y: H + 1.75, sx: 0.52, sy: 0.4, sz: 0.012, color: [2.2, 1.35, 0.55] },
      { u: 2.9, d: 5.38, y: H + 2.3, sx: 0.045, sy: 0.075, sz: 0.045, color: WARM },
    ],
  },
  ski: {
    // a ski rack with three pairs, and crossed skis on the spoke-end gable
    geo(g, h) {
      const k0 = 0.9
      for (const du of [-0.6, 0.6]) box(g, sy(h, k0 + du), 4.9, H + 0.6, 0.04, 0.6, 0.04, WOOD)
      box(g, sy(h, k0), 4.9, H + 1.15, 0.66, 0.03, 0.04, WOOD)
      const cs = ['#c23b32', '#c23b32', '#2f5ea8', '#2f5ea8', '#e0b52c', '#e0b52c']
      // each ski leans back on the bar: its length tilted 0.12 rad toward +d, its face square to that
      const ca = Math.cos(0.12), sa = Math.sin(0.12)
      cs.forEach((c, k) => {
        fr.at(sy(h, k0 - 0.5 + k * 0.2), 4.8, 0)
        const o = fr.p(0, H + 0.85, 0)
        g.box(o, [fr.F[0], 0, fr.F[2]], [fr.S[0] * sa, ca, fr.S[2] * sa], [fr.S[0] * ca, -sa, fr.S[2] * ca], 0.035, 0.85, 0.012, col(c))
      })
      fr.at(su(h, -3.08), 0, 0)
      for (const a of [0.55, -0.55]) {
        const o = fr.p(0, H + 3.45, 6.8)
        const A = [fr.S[0] * Math.sin(a), Math.cos(a), fr.S[2] * Math.sin(a)], B = [fr.S[0] * Math.cos(a), -Math.sin(a), fr.S[2] * Math.cos(a)]
        g.box(o, A, B, fr.F, 0.6, 0.04, 0.015, col(a > 0 ? '#c23b32' : '#2f5ea8'))
      }
    },
    glow: [],
  },
  library: {
    // books stacked under the bench and a paper lantern hung from the front eave
    geo(g, h) {
      const cs = ['#7a2e2e', '#2f4d7a', '#3d6b3a', '#a8862f', '#5a3a6e', '#8a4a2a']
      fr.at(h.shelter, 0, 0)
      for (const [j, lx] of [-1.4, 0.1, 1.5].entries())
        for (let k = 0; k < 4; k++) fr.box(g, lx + ((k * 13) % 5) * 0.012, H + 0.035 + k * 0.07, 7.62, 0.16 - (k % 2) * 0.02, 0.033, 0.11, col(cs[(k + j * 2) % cs.length]))
      fr.box(g, 0, H + 2.95, 5.4, 0.006, 0.18, 0.006, IRON)
      fr.box(g, 0, H + 2.8, 5.4, 0.12, 0.012, 0.12, col('#7a2e2e'))
      fr.box(g, 0, H + 2.3, 5.4, 0.12, 0.012, 0.12, col('#7a2e2e'))
    },
    glow: [{ u: 0, d: 5.4, y: H + 2.55, sx: 0.2, sy: 0.25, sz: 0.2, color: [2.6, 1.2, 0.5] }],
  },
}

// ---- static parts, by chunk ---------------------------------------------------------------------------------------

/** One halt's static parts. */
export function haltGeometry(g: Geo, h: HaltSpec) {
  platform(g, h)
  ramp(g, h)
  steps(g, h)
  gravel(g, h)
  shelter(g, h)
  boardPosts(g, h)
  lampPost(g, h)
  semaphore(g, h)
  ORNAMENTS[h.stop].geo(g, h)
}

/** The halts whose middle lies in chunk range r (trackMesh's `chunkRange`), as jobs: one per halt. */
export function haltTasks(g: Geo, r: readonly [number, number]): (() => void)[] {
  const jobs: (() => void)[] = []
  for (const h of HALT_SPECS) {
    let m = mod(h.board, L)
    if (m < r[0]) m += L
    if (m < r[1]) jobs.push(() => haltGeometry(g, h))
  }
  return jobs
}

// ---- colliders ----------------------------------------------------------------------------------------------------

const _q = new THREE.Quaternion(), _qr = new THREE.Quaternion()
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1)

/**
 * A box on the line's frame at (s, d): centre y over the bed, half-sizes along s, up and d; then turned in that frame
 * by `roll` about the line (car x) or `pitch` about the inward axis (car z).
 */
function trackCuboid(s: number, d: number, y: number, hs: number, hy: number, hd: number, roll = 0, pitch = 0): ColliderDef {
  const t = trackAt(s, _t)
  _q.setFromAxisAngle(AY, t.yaw)
  if (roll) _q.multiply(_qr.setFromAxisAngle(AX, roll))
  if (pitch) _q.multiply(_qr.setFromAxisAngle(AZ, pitch))
  return { shape: 'cuboid', args: [hs, hy, hd], position: [t.x + t.ox * d, t.bed + y, t.z + t.oz * d], quaternion: [_q.x, _q.y, _q.z, _q.w] }
}

/**
 * Per halt (14): the platform (three boxes, so the curve doesn't show at its edge), the shelter deck, the ramp and the
 * steps (sloped boxes; the steps' slope touches their nosings), the shelter's back and end walls, its two front posts
 * and bench, the name board (one slab, posts and all) and the lamp post. Built on demand: they read the ground.
 */
export function haltColliders(): ColliderDef[] {
  const out: ColliderDef[] = []
  const th = 0.15 // half-thickness under a sloped surface
  for (const h of HALT_SPECS) {
    const third = (h.s1 - h.s0) / 6
    for (const k of [1, 3, 5]) out.push(trackCuboid(h.s0 + third * k, 3.45, (H - 0.3) / 2, third, (H + 0.3) / 2, 1.75))
    out.push(trackCuboid(h.shelter, 6.78, (H - 0.3) / 2, 3.3, (H + 0.3) / 2, 1.57))
    const r = h.ramp
    const [fa, fb] = rampFeet(r)
    if (r.kind === 'out') {
      const foot = (fa + fb) / 2, rise = H - foot
      const slope = Math.atan2(rise, RAMP_RUN), len = Math.hypot(rise, RAMP_RUN) / 2
      // local z is inward: the surface falls outward (toward −z), a negative turn about +x; the box sits th under it
      const cd = BACK + RAMP_RUN / 2 - Math.sin(slope) * th, cy = (H + foot) / 2 - Math.cos(slope) * th
      out.push(trackCuboid((r.s0 + r.s1) / 2, cd, cy, (r.s1 - r.s0) / 2, th, len, -slope))
    } else {
      const run = r.s1 - r.s0, rise = H - fa
      const slope = Math.atan2(rise, run), len = Math.hypot(rise, run) / 2
      // falling toward +s is a negative turn about +z (the car convention's z)
      const cs = (r.s0 + r.s1) / 2 - r.down * Math.sin(slope) * th, cy = (H + fa) / 2 - Math.cos(slope) * th
      out.push(trackCuboid(cs, (r.d0 + r.d1) / 2, cy, len, th, (r.d1 - r.d0) / 2, 0, -r.down * slope))
    }
    {
      // through the nosings: H at the back edge, falling 0.2375 every 0.3 m, to the ground 1.2 m out
      const slope = Math.atan2(H, 1.2), len = Math.hypot(H, 1.2) / 2
      const cd = BACK + 0.6 - Math.sin(slope) * th, cy = H / 2 - Math.cos(slope) * th
      out.push(trackCuboid((h.steps[0] + h.steps[1]) / 2, cd, cy, (h.steps[1] - h.steps[0]) / 2, th, len, -slope))
    }
    out.push(trackCuboid(h.shelter, 8.02, H + 1.6, 3.0, 1.6, 0.07))
    for (const u of [-2.95, 2.95]) out.push(trackCuboid(h.shelter + u, 7.35, H + 1.6, 0.06, 1.6, 0.75))
    for (const u of [-2.9, 2.9]) out.push(trackCuboid(h.shelter + u, 5.55, H + 1.6, 0.08, 1.6, 0.08))
    out.push(trackCuboid(h.shelter, 7.7, H + 0.3, 2.3, 0.3, 0.25))
    out.push(trackCuboid(h.board, 4.6, H + 1.5, 1.5, 1.5, 0.05))
    out.push(trackCuboid(h.lampPost, 4.8, H + 1.75, 0.08, 1.75, 0.08))
  }
  return out
}

// ---- the dials, lamps and semaphores ------------------------------------------------------------------------------

/** The semaphore arm, pivot at the origin, reaching along +x: red with a white band, the spectacle at the pivot. */
function armGeometry(): THREE.BufferGeometry {
  const g = new Geo(256)
  const F = [1, 0, 0], U = [0, 1, 0], S = [0, 0, 1]
  g.box([0.6, 0, 0], F, U, S, 0.5, 0.08, 0.02, RED)
  g.box([0.85, 0, 0.022], F, U, S, 0.06, 0.07, 0.004, WHITE)
  g.box([0.85, 0, -0.022], F, U, S, 0.06, 0.07, 0.004, WHITE)
  g.box([0.02, -0.06, 0], F, U, S, 0.12, 0.16, 0.025, IRON)
  return g.build()!
}

type HaltLamps = { dial: number[]; centre: number; lens: number }

/** What a halt's dial and semaphore show: lamps lit (0–8), the centre lamp, the semaphore clear (arm up, lens green). */
export type DialState = { lit: number; centre: 'off' | 'green' | 'amber'; clear: boolean }

/**
 * The dial `inSec` before the halt's next arrival (`nextArrival`): one lamp per 15 s still to wait, all eight and a
 * green centre while a train stands (it arrived less than DWELL ago, so the next is more than HEADWAY − DWELL away),
 * the centre blinking amber in the last 15 s; the semaphore clears 3 s before the standing train leaves and drops 6 s
 * after it has left. `on` false (the feature switched off): dark, at danger.
 */
export function dialState(inSec: number, on: boolean, out: DialState = { lit: 0, centre: 'off', clear: false }): DialState {
  const standing = on && inSec > HEADWAY - DWELL
  out.lit = on ? Math.min(8, Math.ceil(inSec / 15)) : 0
  const blink = on && !standing && inSec <= 15 && Math.floor(inSec * 2) % 2 === 0
  out.centre = standing ? 'green' : blink ? 'amber' : 'off'
  out.clear = on && inSec > HEADWAY - DWELL - 6 && inSec <= HEADWAY - DWELL + 3
  return out
}
const rgb = (c: readonly [number, number, number]) => new THREE.Color(c[0], c[1], c[2])

/**
 * The halts' timetable-driven parts: per halt 8 dial lamps and a centre lamp, the semaphore's lens and arm; and, lit
 * for good, the lamp post's globe and the glowing ornaments. The dial counts down to the next train in 15 s steps
 * (eight lamps for the 2-minute headway: all eight while a train stands, then one fewer every 15 s); its centre is
 * green while a train stands and blinks amber in the last 15 s. The arm lifts 3 s before the train leaves and drops
 * 6 s after.
 */
export class HaltFx {
  readonly arms: THREE.InstancedMesh
  private readonly pool: LampPool
  private readonly lamps: HaltLamps[] = []
  private readonly pivots: { x: number; y: number; z: number; yaw: number }[] = []
  private readonly at: { x: number; z: number }[] = []
  private readonly angle: number[] = []
  private readonly target: number[] = []
  private readonly near: boolean[] = []
  private readonly arr = { k: 0, inSec: 0, atMs: 0 }
  private lastTick = -1

  constructor(pool: LampPool) {
    this.pool = pool
    for (const h of HALT_SPECS) {
      // the dial: on the spoke-end post, its face toward the line, read clockwise from the top (the viewer's right is +s)
      fr.at(h.shelter, 0, 0)
      const c = fr.p(-h.dir * 2.9, H + 2.45, 5.42 - 0.035)
      const yaw = fr.yaw
      const dial: number[] = []
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4
        dial.push(pool.add({ x: c[0] + fr.F[0] * Math.sin(a) * 0.3, y: c[1] + Math.cos(a) * 0.3, z: c[2] + fr.F[2] * Math.sin(a) * 0.3, sx: 0.055, sy: 0.055, sz: 0.02, yaw, color: rgb(LAMP.amberOff) }))
      }
      const centre = pool.add({ x: c[0], y: c[1], z: c[2], sx: 0.08, sy: 0.08, sz: 0.025, yaw, color: rgb(LAMP.amberOff) })
      fr.at(h.lampPost, 4.8, 0)
      const hp = fr.p(0, H + 3.3, 0)
      pool.add({ x: hp[0], y: hp[1], z: hp[2], sx: 0.15, sy: 0.19, sz: 0.15, yaw, color: rgb(LAMP.head) })
      // the semaphore: the arm reaches toward the line from the post's inner face; the lens faces the coming train
      const t = trackAt(h.signal, _t)
      const y0 = groundRel(h.signal, SIGNAL_D)
      fr.at(h.signal, SIGNAL_D - 0.12, 0)
      const pv = fr.p(0, y0 + ARM_Y, 0)
      this.pivots.push({ x: pv[0], y: pv[1], z: pv[2], yaw: Math.atan2(t.oz, -t.ox) })
      const lp = fr.p(-0.05, y0 + ARM_Y - 0.06, -0.02)
      const lens = pool.add({ x: lp[0], y: lp[1], z: lp[2], sx: 0.02, sy: 0.07, sz: 0.07, yaw, color: rgb(LAMP.redOn) })
      for (const gl of ORNAMENTS[h.stop].glow) {
        fr.at(glowS(h, gl), gl.d, 0)
        const q = fr.p(0, gl.y, 0)
        pool.add({ x: q[0], y: q[1], z: q[2], sx: gl.sx, sy: gl.sy, sz: gl.sz, yaw, color: rgb(gl.color) })
      }
      const b = trackAt(h.board, _t)
      this.at.push({ x: b.x, z: b.z })
      this.lamps.push({ dial, centre, lens })
      this.angle.push(-1)
      this.target.push(0)
      this.near.push(false)
    }
    this.arms = new THREE.InstancedMesh(armGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), HALT_SPECS.length)
    this.arms.name = 'halt-semaphores'
    this.arms.castShadow = true
    for (let i = 0; i < HALT_SPECS.length; i++) this.setArm(i, 0)
    this.arms.computeBoundingSphere()
  }

  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly qz = new THREE.Quaternion()
  private readonly pv = new THREE.Vector3()
  private readonly one = new THREE.Vector3(1, 1, 1)
  private setArm(i: number, a: number) {
    if (this.angle[i] === a) return
    this.angle[i] = a
    const p = this.pivots[i]
    this.q.setFromAxisAngle(AY, p.yaw).multiply(this.qz.setFromAxisAngle(AZ, a))
    this.arms.setMatrixAt(i, this.m.compose(this.pv.set(p.x, p.y, p.z), this.q, this.one))
    this.arms.instanceMatrix.needsUpdate = true
  }

  private readonly dial: DialState = { lit: 0, centre: 'off', clear: false }
  /** Dial and lens colours for halt i at `inSec` to its next arrival (`on` false: dark dial, lens red, arm down). */
  private paint(i: number, inSec: number, on: boolean) {
    const l = this.lamps[i]
    const d = dialState(inSec, on, this.dial)
    for (let j = 0; j < 8; j++) {
      const c = j < d.lit ? LAMP.amberOn : LAMP.amberOff
      this.pool.set(l.dial[j], c[0], c[1], c[2])
    }
    const cc = d.centre === 'green' ? LAMP.greenOn : d.centre === 'amber' ? LAMP.amberOn : LAMP.amberOff
    this.pool.set(l.centre, cc[0], cc[1], cc[2])
    this.target[i] = d.clear ? 0.75 : 0
    const lc = d.clear ? LAMP.greenOn : LAMP.redOn
    this.pool.set(l.lens, lc[0], lc[1], lc[2])
  }

  /**
   * At rail time t, for halts within 250 m of (camX, camZ): the dials and lenses at 4 Hz (the centre's blink rides on
   * them), the arms every call, easing toward their target at 1.5 rad/s. The caller flushes the pool.
   */
  update(t: number, dt: number, camX: number, camZ: number, on: boolean) {
    const tick = Math.floor(t * 4)
    const repaint = tick !== this.lastTick
    this.lastTick = tick
    for (let i = 0; i < HALT_SPECS.length; i++) {
      if (repaint) {
        const p = this.at[i]
        this.near[i] = (p.x - camX) ** 2 + (p.z - camZ) ** 2 < 250 * 250
        if (this.near[i]) this.paint(i, nextArrival(HALT_SPECS[i].idx, t, this.arr).inSec, on)
      }
      if (!this.near[i]) continue
      const a = this.angle[i], b = this.target[i]
      if (a !== b) this.setArm(i, Math.abs(b - a) <= 1.5 * dt ? b : a + Math.sign(b - a) * 1.5 * dt)
    }
  }

  dispose() {
    this.arms.geometry.dispose()
    ;(this.arms.material as THREE.Material).dispose()
    this.arms.dispose()
  }
}
