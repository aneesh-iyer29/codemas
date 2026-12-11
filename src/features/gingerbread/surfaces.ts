/**
 * The house's surfaces, analytically (gingerbread.md §3.2–§3.5): where a piece at (u, v) sits, what a ray hits, how a
 * hit snaps, and whether a piece may go there (`canPlace`). Pure, no three.js: the editor, the shell builder, the
 * remap on shell changes and the tests all use it.
 *
 * House space is metres with y up: the board's top at y 0, its centre at the origin, +z the front (the path side). The
 * footprint is centred at z = HOUSE_Z. Each surface has a frame:
 * - walls and roof planes: u along the wall or eave from its centre toward a viewer's right standing outside, v up the
 *   wall or up the slope from the eave edge (overhang included);
 * - the round wall: u the arc length from the front, positive to the right; v up; the cone and dome: u the arc length
 *   along the eave circle, v the slant distance from the eave;
 * - the board and the flat roof's top: u = x, v = z (from the footprint's centre on the top).
 *
 * Piece frames: a flush piece's template lies in its local XY plane and stands out along +Z (its surface normal), its
 * own up along +Y (up the wall at rot 0); an upright piece's template stands along +Y and faces +Z (the front at rot 0).
 * Shells are treated as immutable: their surfaces are cached per object.
 */
import {
  BOARD_CORNER,
  BOARD_R,
  DOME_H,
  DUP_R,
  FLAT,
  HOUSE_Z,
  K,
  LIMITS,
  LINE_R,
  OVERHANG,
  PITCH,
  S,
  UNIT,
  WALL_H,
  footRadius,
  isFlatFace,
  isLine,
  isOpening,
  isUpright,
  isWall,
  kindFits,
  openingSize,
  pieceCost,
  pieceHeight,
  pieceScale,
  sugarOf,
  type HouseBody,
  type PieceV1,
  type ShellV1,
} from './format'

export type Vec3 = { x: number; y: number; z: number }
export type Reason =
  | 'surface'
  | 'edge'
  | 'door-bottom'
  | 'overlap'
  | 'inside'
  | 'dup'
  | 'sugar'
  | 'cap-doors'
  | 'cap-windows'
  | 'cap-chimneys'
  | 'pieces'
export type PlaceCheck = { ok: true } | { ok: false; reason: Reason }
/** A ray's hit on a surface: u and v in metres (unsnapped), t along the ray. */
export interface SurfaceHit {
  surface: number
  u: number
  v: number
  t: number
}

/** A point and its frame on a surface: tangent (u), bitangent (`t × b = n`), normal, and the direction of +v. */
export interface Frame {
  p: Vec3
  t: Vec3
  b: Vec3
  n: Vec3
  vdir: Vec3
}
export const newFrame = (): Frame => ({ p: v3(), t: v3(), b: v3(), n: v3(), vdir: v3() })

const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })
const set = (o: Vec3, x: number, y: number, z: number) => ((o.x = x), (o.y = y), (o.z = z), o)
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const DEG = Math.PI / 180

/** Edge margins (m): candies keep this far inside a surface, chimneys further from roof edges, board pieces from the rim. */
export const MARGIN = { edge: 0.08, chimney: 0.35, board: 0.1, inside: 0.15, opening: 0.1, windowSill: 0.3 } as const

// ---- surfaces of a shell -------------------------------------------------------------------------------------------

interface PlaneSurf {
  kind: 'plane'
  o: Vec3
  u: Vec3
  v: Vec3
  n: Vec3
  /** Convex polygon in (u, v), counter-clockwise: u0, v0, u1, v1, … */
  poly: number[]
  /** True for the board and the flat top, whose (u, v, n) is left-handed. */
  flat: boolean
}
interface CylSurf {
  kind: 'cyl'
  R: number
  H: number
}
interface ConeSurf {
  kind: 'cone'
  Re: number
  He: number
  p: number
  vmax: number
}
interface DomeSurf {
  kind: 'dome'
  Re: number
  H: number
  vmax: number
}
interface BoardSurf {
  kind: 'board'
  round: boolean
}
type Surf = PlaneSurf | CylSurf | ConeSurf | DomeSurf | BoardSurf

/** Measurements of a shell (m). */
export interface Dims {
  round: boolean
  /** Half width (rect), or the wall's radius (round). */
  a: number
  /** Half depth (rect), or the wall's radius (round). */
  b: number
  H: number
  zc: number
  /** Roof pitch (radians); 0 for the flat roof and the dome. */
  p: number
  /** The eave edge's height (where the roof's overhang ends). */
  He: number
  /** The roof's highest point. */
  top: number
  /** The round roof's eave radius. */
  Re: number
}

export function dims(sh: ShellV1): Dims {
  const round = sh.plan === 'round'
  const a = sh.w / 4
  const b = round ? a : sh.d / 4
  const H = WALL_H[sh.st]
  const zc = HOUSE_Z
  if (round) {
    if (sh.roof === 'dome') {
      const Re = a + 0.12
      return { round, a, b, H, zc, p: 0, He: H, top: H + DOME_H * Re, Re }
    }
    const p = PITCH.cone * DEG
    const Re = a + OVERHANG
    const He = H - OVERHANG * Math.tan(p)
    return { round, a, b, H, zc, p, He, top: He + Re * Math.tan(p), Re }
  }
  if (sh.roof === 'flat') return { round, a, b, H, zc, p: 0, He: H, top: H + FLAT.slab + FLAT.parapet, Re: 0 }
  const p = (sh.roof === 'steep' ? PITCH.steep : sh.roof === 'hip' ? PITCH.hip : PITCH.gable) * DEG
  const He = H - OVERHANG * Math.tan(p)
  const A = a + OVERHANG
  const B = b + OVERHANG
  const run = sh.roof === 'hip' ? Math.min(A, B) : sh.gf ? A : B
  return { round, a, b, H, zc, p, He, top: He + run * Math.tan(p), Re: 0 }
}

/** A quarter of the meridian of an ellipse with semi-axes 1 (across) and DOME_H (up), tabulated: s(θ) for θ 0..π/2. */
const ARC_N = 64
const ARC: number[] = (() => {
  const out = [0]
  const f = (t: number) => Math.hypot(Math.sin(t), DOME_H * Math.cos(t))
  const h = Math.PI / 2 / ARC_N
  let s = 0
  for (let i = 0; i < ARC_N; i++) {
    const t0 = i * h
    s += (h / 6) * (f(t0) + 4 * f(t0 + h / 2) + f(t0 + h))
    out.push(s)
  }
  return out
})()
const ARC_Q = ARC[ARC_N]
/** θ (0..π/2) at arc length `s` along the unit dome's meridian. */
function arcTheta(s: number): number {
  if (s <= 0) return 0
  if (s >= ARC_Q) return Math.PI / 2
  let lo = 0
  let hi = ARC_N
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ARC[mid] <= s) lo = mid
    else hi = mid
  }
  const f = (s - ARC[lo]) / (ARC[hi] - ARC[lo])
  return ((lo + f) / ARC_N) * (Math.PI / 2)
}
/** Arc length along the unit dome's meridian at θ. */
function arcLen(theta: number): number {
  const x = (Math.max(0, Math.min(Math.PI / 2, theta)) / (Math.PI / 2)) * ARC_N
  const i = Math.min(ARC_N - 1, Math.floor(x))
  return ARC[i] + (ARC[i + 1] - ARC[i]) * (x - i)
}

const rect = (hu: number, v0: number, v1: number) => [-hu, v0, hu, v0, hu, v1, -hu, v1]
const gableWall = (hu: number, H: number, peak: number) => [-hu, 0, hu, 0, hu, H, 0, peak, -hu, H]
const trapezoid = (hu: number, top: number, vmax: number) => [-hu, 0, hu, 0, top, vmax, -top, vmax]
function plane(o: Vec3, u: Vec3, v: Vec3, n: Vec3, poly: number[], flat = false): PlaneSurf {
  return { kind: 'plane', o, u, v, n, poly, flat }
}

const cache = new WeakMap<ShellV1, (Surf | null)[]>()

/** The shell's 10 surfaces (null where a surface doesn't exist), cached per shell object. */
function surfaces(sh: ShellV1): (Surf | null)[] {
  const hit = cache.get(sh)
  if (hit) return hit
  const D = dims(sh)
  const out: (Surf | null)[] = new Array(10).fill(null)
  out[0] = { kind: 'board', round: sh.board === 'round' }
  if (D.round) {
    out[1] = { kind: 'cyl', R: D.a, H: D.H }
    out[5] =
      sh.roof === 'dome'
        ? { kind: 'dome', Re: D.Re, H: D.H, vmax: D.Re * ARC_Q }
        : { kind: 'cone', Re: D.Re, He: D.He, p: D.p, vmax: D.Re / Math.cos(D.p) }
  } else {
    const { a, b, H, zc, p, He } = D
    const sp = Math.sin(p)
    const cp = Math.cos(p)
    const tp = Math.tan(p)
    const gableX = (sh.roof === 'gable' || sh.roof === 'steep') && sh.gf === 0 // gable ends are the right and left walls
    const gableZ = (sh.roof === 'gable' || sh.roof === 'steep') && sh.gf === 1 // gable ends are the front and back walls
    const fb = gableZ ? gableWall(a, H, H + a * tp) : rect(a, 0, H)
    const rl = gableX ? gableWall(b, H, H + b * tp) : rect(b, 0, H)
    out[1] = plane(v3(0, 0, zc + b), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), fb)
    out[2] = plane(v3(a, 0, zc), v3(0, 0, -1), v3(0, 1, 0), v3(1, 0, 0), rl)
    out[3] = plane(v3(0, 0, zc - b), v3(-1, 0, 0), v3(0, 1, 0), v3(0, 0, -1), fb)
    out[4] = plane(v3(-a, 0, zc), v3(0, 0, 1), v3(0, 1, 0), v3(-1, 0, 0), rl)
    const A = a + OVERHANG
    const B = b + OVERHANG
    const front = (poly: number[]) => plane(v3(0, He, zc + B), v3(1, 0, 0), v3(0, sp, -cp), v3(0, cp, sp), poly)
    const back = (poly: number[]) => plane(v3(0, He, zc - B), v3(-1, 0, 0), v3(0, sp, cp), v3(0, cp, -sp), poly)
    const right = (poly: number[]) => plane(v3(A, He, zc), v3(0, 0, -1), v3(-cp, sp, 0), v3(sp, cp, 0), poly)
    const left = (poly: number[]) => plane(v3(-A, He, zc), v3(0, 0, 1), v3(cp, sp, 0), v3(-sp, cp, 0), poly)
    if (sh.roof === 'flat') {
      const ia = A - FLAT.wall
      const ib = B - FLAT.wall
      out[9] = plane(v3(0, H + FLAT.slab, zc), v3(1, 0, 0), v3(0, 0, 1), v3(0, 1, 0), [-ia, -ib, ia, -ib, ia, ib, -ia, ib], true)
    } else if (sh.roof === 'hip') {
      const m = Math.min(A, B)
      const vmax = m / cp
      out[5] = front(trapezoid(A, A - m, vmax))
      out[6] = back(trapezoid(A, A - m, vmax))
      out[7] = right(trapezoid(B, B - m, vmax))
      out[8] = left(trapezoid(B, B - m, vmax))
    } else if (sh.gf === 0) {
      const vmax = B / cp
      out[5] = front(rect(A, 0, vmax))
      out[6] = back(rect(A, 0, vmax))
    } else {
      const vmax = A / cp
      out[5] = right(rect(B, 0, vmax))
      out[6] = left(rect(B, 0, vmax))
    }
  }
  cache.set(sh, out)
  return out
}

// ---- signed distance in (u, v) -------------------------------------------------------------------------------------

function polySdf(poly: number[], u: number, v: number): number {
  let d = -Infinity
  const n = poly.length / 2
  for (let i = 0; i < n; i++) {
    const x0 = poly[2 * i]
    const y0 = poly[2 * i + 1]
    const x1 = poly[(2 * i + 2) % poly.length]
    const y1 = poly[(2 * i + 3) % poly.length]
    const dx = x1 - x0
    const dy = y1 - y0
    const len = Math.hypot(dx, dy)
    if (len < 1e-9) continue
    // the inward normal of a counter-clockwise edge is its left normal (-dy, dx)
    const inward = ((u - x0) * -dy + (v - y0) * dx) / len
    d = Math.max(d, -inward)
  }
  return d
}

function boardSdf(round: boolean, u: number, v: number): number {
  if (round) return Math.hypot(u, v) - BOARD_R
  const qx = Math.abs(u) - (BOARD_R - BOARD_CORNER)
  const qy = Math.abs(v) - (BOARD_R - BOARD_CORNER)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - BOARD_CORNER
}

/** Signed distance (m) from (u, v) to the edge of a surface: negative inside. Infinity where it doesn't exist. */
export function surfaceSdf(sh: ShellV1, s: number, u: number, v: number): number {
  const f = surfaces(sh)[s]
  if (!f) return Infinity
  switch (f.kind) {
    case 'plane':
      return polySdf(f.poly, u, v)
    case 'board':
      return boardSdf(f.round, u, v)
    case 'cyl':
      return Math.abs(u) > Math.PI * f.R ? Infinity : Math.max(-v, v - f.H)
    case 'cone':
    case 'dome':
      return Math.abs(u) > Math.PI * f.Re ? Infinity : Math.max(-v, v - f.vmax)
  }
}

/** The surface's extent in u (half) and v, for the editor's clamps and the remap's search. */
export function surfaceSpan(sh: ShellV1, s: number): { u: number; v0: number; v1: number } | null {
  const f = surfaces(sh)[s]
  if (!f) return null
  switch (f.kind) {
    case 'plane': {
      let u = 0
      let v0 = Infinity
      let v1 = -Infinity
      for (let i = 0; i < f.poly.length; i += 2) {
        u = Math.max(u, Math.abs(f.poly[i]))
        v0 = Math.min(v0, f.poly[i + 1])
        v1 = Math.max(v1, f.poly[i + 1])
      }
      return { u, v0, v1 }
    }
    case 'board':
      return { u: BOARD_R, v0: -BOARD_R, v1: BOARD_R }
    case 'cyl':
      return { u: Math.PI * f.R, v0: 0, v1: f.H }
    case 'cone':
    case 'dome':
      return { u: Math.PI * f.Re, v0: 0, v1: f.vmax }
  }
}

/** A round wall's or round roof's u half-span: u wraps round from +that to −that. 0 for every other surface. */
export function wrapSpan(sh: ShellV1, s: number): number {
  const f = surfaces(sh)[s]
  if (!f || f.kind === 'plane' || f.kind === 'board') return 0
  return f.kind === 'cyl' ? Math.PI * f.R : Math.PI * f.Re
}

/** A flat surface's outline in (u, v), counter-clockwise (a copy); null for the board, curved surfaces and missing ones. */
export function planePoly(sh: ShellV1, s: number): number[] | null {
  const f = surfaces(sh)[s]
  return f && f.kind === 'plane' ? f.poly.slice() : null
}

// ---- frames --------------------------------------------------------------------------------------------------------

/** Writes the point and frame at (u, v) metres on surface `s`. False if the surface doesn't exist. */
export function frameAt(sh: ShellV1, s: number, u: number, v: number, out: Frame): boolean {
  const f = surfaces(sh)[s]
  if (!f) return false
  const zc = HOUSE_Z
  switch (f.kind) {
    case 'board':
      set(out.p, u, 0, v)
      set(out.t, 1, 0, 0)
      set(out.vdir, 0, 0, 1)
      set(out.b, 0, 0, -1)
      set(out.n, 0, 1, 0)
      return true
    case 'plane':
      set(out.p, f.o.x + u * f.u.x + v * f.v.x, f.o.y + u * f.u.y + v * f.v.y, f.o.z + u * f.u.z + v * f.v.z)
      set(out.t, f.u.x, f.u.y, f.u.z)
      set(out.vdir, f.v.x, f.v.y, f.v.z)
      if (f.flat) set(out.b, -f.v.x, -f.v.y, -f.v.z)
      else set(out.b, f.v.x, f.v.y, f.v.z)
      set(out.n, f.n.x, f.n.y, f.n.z)
      return true
    case 'cyl': {
      const ph = u / f.R
      const sp = Math.sin(ph)
      const cp = Math.cos(ph)
      set(out.p, f.R * sp, v, zc + f.R * cp)
      set(out.t, cp, 0, -sp)
      set(out.vdir, 0, 1, 0)
      set(out.b, 0, 1, 0)
      set(out.n, sp, 0, cp)
      return true
    }
    case 'cone': {
      const ph = u / f.Re
      const sp = Math.sin(ph)
      const cph = Math.cos(ph)
      const s0 = Math.sin(f.p)
      const c0 = Math.cos(f.p)
      const r = Math.max(0, f.Re - v * c0)
      set(out.p, r * sp, f.He + v * s0, zc + r * cph)
      set(out.t, cph, 0, -sp)
      set(out.vdir, -c0 * sp, s0, -c0 * cph)
      set(out.b, -c0 * sp, s0, -c0 * cph)
      set(out.n, s0 * sp, c0, s0 * cph)
      return true
    }
    case 'dome': {
      const th = arcTheta(v / f.Re)
      const ph = u / f.Re
      const sp = Math.sin(ph)
      const cph = Math.cos(ph)
      const st = Math.sin(th)
      const ct = Math.cos(th)
      set(out.p, f.Re * ct * sp, f.H + DOME_H * f.Re * st, zc + f.Re * ct * cph)
      set(out.t, cph, 0, -sp)
      // d/dθ of the meridian, normalised
      let mx = -st * sp
      let my = DOME_H * ct
      let mz = -st * cph
      const ml = Math.hypot(mx, my, mz) || 1
      mx /= ml
      my /= ml
      mz /= ml
      set(out.vdir, mx, my, mz)
      set(out.b, mx, my, mz)
      // n = t × b, with t = (cos φ, 0, −sin φ)
      const nx = sp * my
      const ny = -sp * mx - cph * mz
      const nz = cph * my
      const nl = Math.hypot(nx, ny, nz) || 1
      set(out.n, nx / nl, ny / nl, nz / nl)
      return true
    }
  }
}

/** A line's direction in (u, v) per metre of length, for its `rot` (8 directions, counter-clockwise from +u). */
export function lineDir(s: number, rot: number): [number, number] {
  const a = rot * (Math.PI / 4)
  // on the flat faces the frame's bitangent runs toward -v, so a turn toward +b is a turn toward -v
  return isFlatFace(s) ? [Math.cos(a), -Math.sin(a)] : [Math.cos(a), Math.sin(a)]
}
/** A line's length (m). */
export const lineLength = (extra: number) => Math.max(1, Math.min(16, extra)) * 0.25

/** The (u, v) metres of a line's far end. */
export function lineEnd(p: PieceV1): [number, number] {
  const [du, dv] = lineDir(p[1], p[4])
  const L = lineLength(p[6] ?? 4)
  return [p[2] * UNIT + du * L, p[3] * UNIT + dv * L]
}

const F = newFrame()

/**
 * Writes the piece's house-space transform (column-major 4×4, three.js order) at `out[offset]`, its template's scale
 * included. Lines write their start's frame with +X along the line. False if the piece can't exist on this shell.
 */
export function pieceMatrix(sh: ShellV1, p: PieceV1, out: ArrayLike<number> & { [i: number]: number }, offset = 0): boolean {
  const [k, s, u8, v8, rot] = p
  if (!kindFits(sh, k, s)) return false
  if (!frameAt(sh, s, u8 * UNIT, v8 * UNIT, F)) return false
  const sc = pieceScale(k, p[6] ?? 0)
  const o = offset
  const a = isOpening(k) ? 0 : rot * (Math.PI / 4)
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  let xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number
  if (isUpright(k, s)) {
    // stands on world up, faces the front (or out of the roof) turned by rot
    let fx = 0
    let fz = 1
    if (!isFlatFace(s)) {
      const l = Math.hypot(F.n.x, F.n.z)
      if (l > 1e-6) {
        fx = F.n.x / l
        fz = F.n.z / l
      }
    }
    zx = fx * ca + fz * sa
    zz = -fx * sa + fz * ca
    zy = 0
    yx = 0
    yy = 1
    yz = 0
    // X = Y × Z
    xx = zz
    xy = 0
    xz = -zx
  } else {
    xx = F.t.x * ca + F.b.x * sa
    xy = F.t.y * ca + F.b.y * sa
    xz = F.t.z * ca + F.b.z * sa
    yx = -F.t.x * sa + F.b.x * ca
    yy = -F.t.y * sa + F.b.y * ca
    yz = -F.t.z * sa + F.b.z * ca
    zx = F.n.x
    zy = F.n.y
    zz = F.n.z
  }
  out[o] = xx * sc
  out[o + 1] = xy * sc
  out[o + 2] = xz * sc
  out[o + 3] = 0
  out[o + 4] = yx * sc
  out[o + 5] = yy * sc
  out[o + 6] = yz * sc
  out[o + 7] = 0
  out[o + 8] = zx * sc
  out[o + 9] = zy * sc
  out[o + 10] = zz * sc
  out[o + 11] = 0
  out[o + 12] = F.p.x
  out[o + 13] = F.p.y
  out[o + 14] = F.p.z
  out[o + 15] = 1
  return true
}

/**
 * Samples a line every `step` metres (and at its end): the (u, v) metres of each bead, for the shell builder and the
 * editor, which put a bead at each sample's frame so lines follow curved walls and roofs.
 */
export function lineSamples(p: PieceV1, step: number): [number, number][] {
  const [du, dv] = lineDir(p[1], p[4])
  const L = lineLength(p[6] ?? 4)
  const n = Math.max(1, Math.round(L / step))
  const out: [number, number][] = []
  for (let i = 0; i <= n; i++) out.push([p[2] * UNIT + (du * L * i) / n, p[3] * UNIT + (dv * L * i) / n])
  return out
}

// ---- picking -------------------------------------------------------------------------------------------------------

const tmp = v3()

/** The ray's nearest hit on any of the shell's surfaces (in bounds, facing the ray). Writes `out`; false on a miss. */
export function hitSurface(sh: ShellV1, ro: Vec3, rd: Vec3, out: SurfaceHit): boolean {
  const all = surfaces(sh)
  let best = Infinity
  for (let s = 0; s < all.length; s++) {
    const f = all[s]
    if (!f) continue
    const t = hitOne(f, ro, rd, tmp)
    if (t > 0 && t < best && surfaceSdf(sh, s, tmp.x, tmp.y) <= 0) {
      best = t
      out.surface = s
      out.u = tmp.x
      out.v = tmp.y
      out.t = t
    }
  }
  // the flat roof's slab and parapet are solid: a ray that meets them first hits nothing (not the board below)
  if (best < Infinity && sh.plan === 'rect' && sh.roof === 'flat' && flatRoofT(dims(sh), ro, rd) < best - 1e-6) return false
  return best < Infinity
}

let bt0 = 0
let bt1 = 0
/** Narrows [bt0, bt1] to where the ray is between lo and hi on one axis; false once it's empty. */
function clip(o: number, d: number, lo: number, hi: number): boolean {
  if (Math.abs(d) < 1e-12) return o > lo && o < hi
  const a = (lo - o) / d
  const b = (hi - o) / d
  if (Math.min(a, b) > bt0) bt0 = Math.min(a, b)
  if (Math.max(a, b) < bt1) bt1 = Math.max(a, b)
  return bt0 < bt1
}
/** t where the ray enters an axis-aligned box, or -1 (also when it starts inside). */
function rayBox(ro: Vec3, rd: Vec3, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number {
  bt0 = -Infinity
  bt1 = Infinity
  if (!clip(ro.x, rd.x, x0, x1) || !clip(ro.y, rd.y, y0, y1) || !clip(ro.z, rd.z, z0, z1)) return -1
  return bt0 > 0 ? bt0 : -1
}
/** t where the ray first meets the flat roof's slab or its parapet, or Infinity. The top surface is the slab's top. */
function flatRoofT(D: Dims, ro: Vec3, rd: Vec3): number {
  const A = D.a + OVERHANG
  const B = D.b + OVERHANG
  const w = FLAT.wall
  const y1 = D.H + FLAT.slab
  const y2 = y1 + FLAT.parapet
  const z = D.zc
  let t = Infinity
  for (const x of [
    rayBox(ro, rd, -A, A, D.H, y1, z - B, z + B),
    rayBox(ro, rd, -A, A, y1, y2, z + B - w, z + B),
    rayBox(ro, rd, -A, A, y1, y2, z - B, z - B + w),
    rayBox(ro, rd, A - w, A, y1, y2, z - B, z + B),
    rayBox(ro, rd, -A, -A + w, y1, y2, z - B, z + B),
  ])
    if (x > 0 && x < t) t = x
  return t
}

/** t of the ray's hit on one surface (or -1), with (u, v) written to `uv.x`, `uv.y`. */
function hitOne(f: Surf, ro: Vec3, rd: Vec3, uv: Vec3): number {
  const zc = HOUSE_Z
  switch (f.kind) {
    case 'board': {
      if (rd.y >= -1e-9) return -1
      const t = -ro.y / rd.y
      uv.x = ro.x + t * rd.x
      uv.y = ro.z + t * rd.z
      return t
    }
    case 'plane': {
      const den = dot(rd, f.n)
      if (den >= -1e-9) return -1
      const t = ((f.o.x - ro.x) * f.n.x + (f.o.y - ro.y) * f.n.y + (f.o.z - ro.z) * f.n.z) / den
      if (t <= 0) return -1
      const px = ro.x + t * rd.x - f.o.x
      const py = ro.y + t * rd.y - f.o.y
      const pz = ro.z + t * rd.z - f.o.z
      uv.x = px * f.u.x + py * f.u.y + pz * f.u.z
      uv.y = px * f.v.x + py * f.v.y + pz * f.v.z
      return t
    }
    case 'cyl': {
      const ox = ro.x
      const oz = ro.z - zc
      const A = rd.x * rd.x + rd.z * rd.z
      if (A < 1e-12) return -1
      const B = 2 * (ox * rd.x + oz * rd.z)
      const C = ox * ox + oz * oz - f.R * f.R
      if (C <= 0) return -1 // the ray starts inside the wall
      const disc = B * B - 4 * A * C
      if (disc < 0) return -1
      const t = (-B - Math.sqrt(disc)) / (2 * A)
      if (t <= 0) return -1
      const x = ro.x + t * rd.x
      const z = ro.z + t * rd.z - zc
      uv.x = Math.atan2(x, z) * f.R
      uv.y = ro.y + t * rd.y
      return t
    }
    case 'cone': {
      const k = 1 / Math.tan(f.p)
      const apex = f.He + f.Re * Math.tan(f.p)
      const ox = ro.x
      const oz = ro.z - zc
      const oy = apex - ro.y
      const A = rd.x * rd.x + rd.z * rd.z - k * k * rd.y * rd.y
      const B = 2 * (ox * rd.x + oz * rd.z + k * k * oy * rd.y)
      const C = ox * ox + oz * oz - k * k * oy * oy
      let t0: number
      let t1: number
      if (Math.abs(A) < 1e-12) {
        if (Math.abs(B) < 1e-12) return -1
        t0 = t1 = -C / B
      } else {
        const disc = B * B - 4 * A * C
        if (disc < 0) return -1
        const q = Math.sqrt(disc)
        t0 = (-B - q) / (2 * A)
        t1 = (-B + q) / (2 * A)
        if (t0 > t1) [t0, t1] = [t1, t0]
      }
      for (const t of [t0, t1]) {
        if (t <= 0) continue
        const x = ro.x + t * rd.x
        const y = ro.y + t * rd.y
        const z = ro.z + t * rd.z - zc
        if (y < f.He - 1e-6 || y > apex) continue
        const r = Math.hypot(x, z)
        const ph = Math.atan2(x, z)
        const s0 = Math.sin(f.p)
        const nx = s0 * Math.sin(ph)
        const ny = Math.cos(f.p)
        const nz = s0 * Math.cos(ph)
        if (rd.x * nx + rd.y * ny + rd.z * nz >= 0) continue
        uv.x = ph * f.Re
        uv.y = (f.Re - r) / Math.cos(f.p)
        return t
      }
      return -1
    }
    case 'dome': {
      const ox = ro.x
      const oy = (ro.y - f.H) / DOME_H
      const oz = ro.z - zc
      const dx = rd.x
      const dy = rd.y / DOME_H
      const dz = rd.z
      const A = dx * dx + dy * dy + dz * dz
      const B = 2 * (ox * dx + oy * dy + oz * dz)
      const C = ox * ox + oy * oy + oz * oz - f.Re * f.Re
      if (C <= 0) return -1
      const disc = B * B - 4 * A * C
      if (disc < 0) return -1
      const t = (-B - Math.sqrt(disc)) / (2 * A)
      if (t <= 0) return -1
      const x = ro.x + t * rd.x
      const y = ro.y + t * rd.y
      const z = ro.z + t * rd.z - zc
      if (y < f.H - 1e-6) return -1
      const th = Math.asin(Math.max(-1, Math.min(1, (y - f.H) / (DOME_H * f.Re))))
      uv.x = Math.atan2(x, z) * f.Re
      uv.y = arcLen(th) * f.Re
      return t
    }
  }
}

/** The ray's entry t into a sphere, 0 if it starts inside, -1 on a miss. */
function raySphere(ro: Vec3, rd: Vec3, cx: number, cy: number, cz: number, r: number): number {
  const ox = ro.x - cx
  const oy = ro.y - cy
  const oz = ro.z - cz
  const b = ox * rd.x + oy * rd.y + oz * rd.z
  const c = ox * ox + oy * oy + oz * oz - r * r
  if (c <= 0) return 0
  const a = dot(rd, rd)
  const disc = b * b - a * c
  if (disc < 0) return -1
  const t = (-b - Math.sqrt(disc)) / a
  return t > 0 ? t : -1
}

/** Squared distance between a ray and a segment, and the ray's t at the closest approach. */
function raySegment(ro: Vec3, rd: Vec3, a: Vec3, b: Vec3): [d2: number, t: number] {
  const ux = rd.x
  const uy = rd.y
  const uz = rd.z
  const vx = b.x - a.x
  const vy = b.y - a.y
  const vz = b.z - a.z
  const wx = ro.x - a.x
  const wy = ro.y - a.y
  const wz = ro.z - a.z
  const A = ux * ux + uy * uy + uz * uz
  const B = ux * vx + uy * vy + uz * vz
  const C = vx * vx + vy * vy + vz * vz
  const D = ux * wx + uy * wy + uz * wz
  const E = vx * wx + vy * wy + vz * wz
  const den = A * C - B * B
  // the segment's parameter at the closest approach, clamped to the segment, then the ray's for that point
  let q = den > 1e-12 ? (A * E - B * D) / den : C > 0 ? E / C : 0
  if (q < 0) q = 0
  else if (q > 1) q = 1
  const s = Math.max(0, (B * q - D) / A)
  const px = ro.x + s * ux - (a.x + q * vx)
  const py = ro.y + s * uy - (a.y + q * vy)
  const pz = ro.z + s * uz - (a.z + q * vz)
  return [px * px + py * py + pz * pz, s]
}

/** A piece's picking sphere: centre and radius (m, house space). False if the piece can't exist. */
export function pieceSphere(sh: ShellV1, p: PieceV1, out: { x: number; y: number; z: number; r: number }): boolean {
  const [k, s, u8, v8, , , ex] = p
  if (!kindFits(sh, k, s) || !frameAt(sh, s, u8 * UNIT, v8 * UNIT, F)) return false
  const h = pieceHeight(k, s, ex ?? 0)
  if (isOpening(k)) {
    const [w, oh] = openingSize(k, ex ?? 0)
    out.x = F.p.x + F.vdir.x * (oh / 2)
    out.y = F.p.y + F.vdir.y * (oh / 2)
    out.z = F.p.z + F.vdir.z * (oh / 2)
    out.r = Math.max(w, oh) / 2
    return true
  }
  const up = isUpright(k, s)
  out.x = F.p.x + (up ? 0 : F.n.x * (h / 2))
  out.y = F.p.y + (up ? h / 2 : F.n.y * (h / 2))
  out.z = F.p.z + (up ? 0 : F.n.z * (h / 2))
  out.r = Math.max(h / 2, footRadius(k, s, ex ?? 0), 0.06)
  return true
}

const sph = { x: 0, y: 0, z: 0, r: 0 }
const pa = v3()
const pb = v3()

/** The nearest piece the ray hits (picking spheres; lines by their beads), or null. */
export function hitPiece(h: HouseBody, ro: Vec3, rd: Vec3): { index: number; t: number } | null {
  let best: { index: number; t: number } | null = null
  for (let i = 0; i < h.pieces.length; i++) {
    const p = h.pieces[i]
    let t = -1
    if (isLine(p[0])) {
      if (!kindFits(h.shell, p[0], p[1])) continue
      const pts = lineSamples(p, 0.5)
      const r = (p[0] === K.piping ? LINE_R.piping : LINE_R.licorice) + 0.06
      for (let j = 0; j + 1 < pts.length; j++) {
        frameAt(h.shell, p[1], pts[j][0], pts[j][1], F)
        set(pa, F.p.x + F.n.x * r * 0.5, F.p.y + F.n.y * r * 0.5, F.p.z + F.n.z * r * 0.5)
        frameAt(h.shell, p[1], pts[j + 1][0], pts[j + 1][1], F)
        set(pb, F.p.x + F.n.x * r * 0.5, F.p.y + F.n.y * r * 0.5, F.p.z + F.n.z * r * 0.5)
        const [d2, s] = raySegment(ro, rd, pa, pb)
        if (d2 <= r * r && (t < 0 || s < t)) t = s
      }
    } else if (pieceSphere(h.shell, p, sph)) {
      t = raySphere(ro, rd, sph.x, sph.y, sph.z, sph.r)
    }
    if (t >= 0 && (!best || t < best.t)) best = { index: i, t }
  }
  return best
}

// ---- snapping ------------------------------------------------------------------------------------------------------

/**
 * A hit → integer UNITs for a new piece: u and v snap to the grid (0.25 m, or 0.125 m `fine`); doors go to the bottom of
 * the wall; a window's bottom edge snaps (its anchor is its bottom centre, so the hit is its middle); a round wall's u
 * wraps.
 */
export function snap(sh: ShellV1, hit: SurfaceHit, kind: number, fine: boolean, extra = 0): [u: number, v: number] {
  const g = fine ? 1 : 2
  let u = hit.u
  const w = wrapSpan(sh, hit.surface)
  if (w) {
    if (u > w) u -= 2 * w
    else if (u < -w) u += 2 * w
  }
  let v = hit.v
  if (kind === K.window) v -= openingSize(kind, extra)[1] / 2
  const su = Math.round(u / UNIT / g) * g
  const sv = kind === K.door ? 0 : Math.round(v / UNIT / g) * g
  return [Math.max(-64, Math.min(96, su)), Math.max(-64, Math.min(96, sv))]
}

// ---- placement rules -----------------------------------------------------------------------------------------------

/** The footprint test for board pieces (house space x, z): inside the house plus `grow` metres. */
function inFootprint(D: Dims, x: number, z: number, grow: number): boolean {
  if (D.round) return Math.hypot(x, z - D.zc) < D.a + grow
  return Math.abs(x) < D.a + grow && Math.abs(z - D.zc) < D.b + grow
}

/** Whether a board segment (x0, z0)–(x1, z1) runs inside the footprint plus `grow` metres anywhere along it. */
function segmentInFootprint(D: Dims, x0: number, z0: number, x1: number, z1: number, grow: number): boolean {
  const dx = x1 - x0
  const dz = z1 - z0
  if (D.round) {
    const L2 = dx * dx + dz * dz
    const t = L2 > 1e-12 ? Math.max(0, Math.min(1, (-x0 * dx + (D.zc - z0) * dz) / L2)) : 0
    return Math.hypot(x0 + t * dx, z0 + t * dz - D.zc) < D.a + grow
  }
  // Liang–Barsky: clip the segment to the open box |x| < a + grow, |z − zc| < b + grow
  const ha = D.a + grow
  const hb = D.b + grow
  if (ha <= 0 || hb <= 0) return false
  let t0 = 0
  let t1 = 1
  const edges = [-dx, x0 + ha, dx, ha - x0, -dz, z0 - D.zc + hb, dz, hb - (z0 - D.zc)]
  for (let i = 0; i < 8; i += 2) {
    const pp = edges[i]
    const qq = edges[i + 1]
    if (Math.abs(pp) < 1e-12) {
      if (qq <= 0) return false
      continue
    }
    const r = qq / pp
    if (pp < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 >= t1) return false
  }
  return true
}

/** The roof's underside height `out` metres in front of wall `s`, where an eave slopes down over it (else Infinity). */
function eaveUnder(sh: ShellV1, D: Dims, s: number, out: number): number {
  if (sh.roof === 'flat' || sh.roof === 'dome') return Infinity // the slab and the dome start level with the wall's top
  const gable = !D.round && (sh.roof === 'gable' || sh.roof === 'steep')
  if (gable && (sh.gf ? s === S.front || s === S.back : s === S.right || s === S.left)) return Infinity // a gable end
  return D.H - Math.min(Math.max(0, out), OVERHANG) * Math.tan(D.p)
}

/** A cone's or dome's distance from its axis at slant distance `v` (m) from the eave. */
function roundRoofRadius(sh: ShellV1, D: Dims, v: number): number {
  if (sh.roof === 'dome') return D.Re * Math.cos(arcTheta(v / D.Re))
  return Math.max(0, D.Re - v * Math.cos(D.p))
}

/** The opening's rectangle in (u, v): u0, v0, u1, v1. */
function openingRect(p: PieceV1): [number, number, number, number] {
  const [w, h] = openingSize(p[0], p[6] ?? 0)
  const u = p[2] * UNIT
  const v = p[3] * UNIT
  return [u - w / 2, v, u + w / 2, v + h]
}

/** Only where the piece sits: surface, edges, door bottom and the footprint (no budgets, no neighbours). */
export function fitsSurface(sh: ShellV1, p: PieceV1): PlaceCheck {
  const [k, s, u8, v8, , , ex] = p
  if (!kindFits(sh, k, s)) return { ok: false, reason: 'surface' }
  const u = u8 * UNIT
  const v = v8 * UNIT
  const sdf = (uu: number, vv: number) => surfaceSdf(sh, s, uu, vv)
  if (isOpening(k)) {
    if (k === K.door && v8 !== 0) return { ok: false, reason: 'door-bottom' }
    if (k === K.window && v < MARGIN.windowSill - 1e-9) return { ok: false, reason: 'edge' }
    const [u0, v0, u1, v1] = openingRect(p)
    const vb = k === K.door ? MARGIN.edge : v0 // a door stands on the board: its bottom edge needs no margin
    for (const [cu, cv] of [
      [u0, vb],
      [u1, vb],
      [u0, v1],
      [u1, v1],
    ])
      if (sdf(cu, cv) > -MARGIN.edge + 1e-9) return { ok: false, reason: 'edge' }
    return { ok: true }
  }
  const margin = k === K.chimney ? MARGIN.chimney : s === 0 ? MARGIN.board : MARGIN.edge
  if (isLine(k)) {
    const r = k === K.piping ? LINE_R.piping : LINE_R.licorice
    const [eu, ev] = lineEnd(p)
    if (sdf(u, v) > -(margin + r) + 1e-9 || sdf(eu, ev) > -(margin + r) + 1e-9) return { ok: false, reason: 'edge' }
    // the whole line stays out of the house, not only its two ends
    if (s === 0 && segmentInFootprint(dims(sh), u, v, eu, ev, 0)) return { ok: false, reason: 'inside' }
    return { ok: true }
  }
  const r = footRadius(k, s, ex ?? 0)
  if (sdf(u, v) > -(margin + r) + 1e-9) return { ok: false, reason: 'edge' }
  const up = isUpright(k, s)
  if (s === 0) {
    const D = dims(sh)
    if (up ? inFootprint(D, u, v, MARGIN.inside + r) : inFootprint(D, u, v, 0)) return { ok: false, reason: 'inside' }
  }
  if (!up && (isWall(s) || s === S.roofA)) {
    const D = dims(sh)
    // a flush piece on a wall keeps its top under an eave's underside, as far out as the piece stands
    if (isWall(s) && v + r > eaveUnder(sh, D, s, pieceHeight(k, s, ex ?? 0)) - MARGIN.edge + 1e-9) return { ok: false, reason: 'edge' }
    // and near a cone's or dome's top it's no wider than half the roof's radius there, so it doesn't stand off it
    if (s === S.roofA && D.round && r > roundRoofRadius(sh, D, v) / 2 + 1e-9) return { ok: false, reason: 'edge' }
  }
  return { ok: true }
}

/** Whether two openings on one wall overlap, closer than `m` metres; the round wall wraps round at the back. */
function openingsOverlap(sh: ShellV1, a: PieceV1, b: PieceV1, m: number): boolean {
  if (a[1] !== b[1]) return false
  const [a0, a1, a2, a3] = openingRect(a)
  let [b0, b1, b2, b3] = openingRect(b)
  if (sh.plan === 'round') {
    const C = 2 * Math.PI * dims(sh).a
    const shift = Math.round((a0 + a2 - b0 - b2) / 2 / C) * C
    b0 += shift
    b2 += shift
  }
  return a0 < b2 + m && b0 < a2 + m && a1 < b3 + m && b1 < a3 + m
}

const FA = newFrame()
const FB = newFrame()

/**
 * The rules (gingerbread.md §3.4): budgets first (pieces, sugar, the per-kind caps), then where the piece sits, then
 * its neighbours (openings can't overlap; no two of a kind within DUP_R on a surface). `ignore` is the index of a
 * piece being moved or recoloured, which doesn't count against itself.
 */
export function canPlace(h: HouseBody, p: PieceV1, ignore = -1): PlaceCheck {
  const k = p[0]
  let n = 0
  let doors = 0
  let windows = 0
  let chimneys = 0
  for (let i = 0; i < h.pieces.length; i++) {
    if (i === ignore) continue
    n++
    const q = h.pieces[i][0]
    if (q === K.door) doors++
    else if (q === K.window) windows++
    else if (q === K.chimney) chimneys++
  }
  const sugar = sugarOf(h) - (ignore >= 0 && ignore < h.pieces.length ? pieceCost(h.pieces[ignore]) : 0)
  if (n >= LIMITS.pieces) return { ok: false, reason: 'pieces' }
  if (sugar + pieceCost(p) > LIMITS.sugar) return { ok: false, reason: 'sugar' }
  if (k === K.door && doors >= LIMITS.doors) return { ok: false, reason: 'cap-doors' }
  if (k === K.window && windows >= LIMITS.windows) return { ok: false, reason: 'cap-windows' }
  if (k === K.chimney && chimneys >= LIMITS.chimneys) return { ok: false, reason: 'cap-chimneys' }
  const fit = fitsSurface(h.shell, p)
  if (!fit.ok) return fit
  let framed = false
  for (let i = 0; i < h.pieces.length; i++) {
    if (i === ignore) continue
    const q = h.pieces[i]
    if (isOpening(k) && isOpening(q[0]) && openingsOverlap(h.shell, p, q, MARGIN.opening)) return { ok: false, reason: 'overlap' }
    if (q[0] !== k || q[1] !== p[1] || (isLine(k) && q[4] !== p[4])) continue
    // measured in the house, not in (u, v): near a cone's or dome's top, or across the round wall's back, two
    // pieces far apart in (u, v) can stand on the same spot
    if (!framed) framed = frameAt(h.shell, p[1], p[2] * UNIT, p[3] * UNIT, FA)
    if (!frameAt(h.shell, q[1], q[2] * UNIT, q[3] * UNIT, FB)) continue
    if (Math.hypot(FA.p.x - FB.p.x, FA.p.y - FB.p.y, FA.p.z - FB.p.z) < DUP_R - 1e-9) return { ok: false, reason: 'dup' }
  }
  return { ok: true }
}

/** The reason chip's words (gingerbread.md §7). */
export function reasonText(r: Reason, kind: number): string {
  switch (r) {
    case 'surface':
      if (kind === K.door) return 'Doors go at the bottom of a wall'
      if (kind === K.window || kind === K.wreath) return 'Windows go on walls'
      if (kind === K.chimney) return 'Chimneys go on the roof'
      if (kind === K.buttons) return 'Candy buttons go on walls and roofs'
      return 'That goes on the board'
    case 'door-bottom':
      return 'Doors go at the bottom of a wall'
    case 'edge':
      return 'Too close to the edge'
    case 'overlap':
      return "Openings can't overlap"
    case 'inside':
      return "That spot's inside the house"
    case 'dup':
      return 'Already one there'
    case 'sugar':
      return 'Out of sugar'
    case 'cap-doors':
      return 'Two doors is the most'
    case 'cap-windows':
      return 'Twelve windows is the most'
    case 'cap-chimneys':
      return 'Two chimneys is the most'
    case 'pieces':
      return 'A house holds 140 pieces at most'
  }
}

// ---- shell changes -------------------------------------------------------------------------------------------------

/** How far (m) a shell change may nudge a piece to keep it. */
export const REMAP_REACH = 0.25

/**
 * A shell change's effect on the pieces (gingerbread.md §3.6): a piece still in bounds keeps its (u, v); one within
 * 0.25 m of fitting moves to the nearest spot that fits; any other (or one whose surface is gone, or an opening that
 * would now overlap another) comes off. `removed` holds each removed piece with its index in `pieces`.
 */
export function remapPieces(
  _prev: ShellV1,
  next: ShellV1,
  pieces: PieceV1[],
): { pieces: PieceV1[]; removed: [number, PieceV1][]; moved: number } {
  const kept: PieceV1[] = []
  const removed: [number, PieceV1][] = []
  let moved = 0
  const reach = Math.round(REMAP_REACH / UNIT)
  const fitsHere = (q: PieceV1) =>
    fitsSurface(next, q).ok && !(isOpening(q[0]) && kept.some((o) => isOpening(o[0]) && openingsOverlap(next, q, o, MARGIN.opening)))
  pieces.forEach((p, i) => {
    if (!kindFits(next, p[0], p[1])) {
      removed.push([i, p])
      return
    }
    if (fitsHere(p)) {
      kept.push(p)
      return
    }
    let best: PieceV1 | null = null
    let bestD = Infinity
    for (let du = -reach; du <= reach; du++)
      for (let dv = -reach; dv <= reach; dv++) {
        const d = Math.hypot(du, dv)
        if (d === 0 || d > reach + 1e-9 || d >= bestD) continue
        const q = [...p] as PieceV1
        q[2] = p[2] + du
        q[3] = p[0] === K.door ? 0 : p[3] + dv
        if (q[2] < -64 || q[2] > 96 || q[3] < -64 || q[3] > 96) continue
        if (fitsHere(q)) {
          best = q
          bestD = d
        }
      }
    if (best) {
      kept.push(best)
      moved++
    } else removed.push([i, p])
  })
  return { pieces: kept, removed, moved }
}

// ---- the trust boundary --------------------------------------------------------------------------------------------

/**
 * How far (m) off its surface keepOnShell keeps a piece: REMAP_REACH, but nothing past the board's edge, where it would
 * stand on the next plot (an honest one sits at least 0.22 m inside).
 */
export const keepReach = (s: number) => (s === S.board ? 0 : REMAP_REACH)

/** Whether a stored piece is where its shell has room for it: within keepReach of its surface, not inside the house. */
function onShell(sh: ShellV1, D: Dims, p: PieceV1): boolean {
  const [k, s, u8, v8] = p
  if (!kindFits(sh, k, s)) return false
  const u = u8 * UNIT
  const v = v8 * UNIT
  const R = REMAP_REACH
  const reach = keepReach(s)
  const off = (uu: number, vv: number) => surfaceSdf(sh, s, uu, vv) > reach
  if (off(u, v)) return false
  if (isOpening(k)) {
    const [u0, v0, u1, v1] = openingRect(p)
    if (off(u0, v0) || off(u1, v0) || off(u0, v1) || off(u1, v1)) return false
  }
  let eu = u
  let ev = v
  if (isLine(k)) {
    ;[eu, ev] = lineEnd(p)
    if (off(eu, ev)) return false
  }
  // nothing on the board more than the reach inside the walls, where it would be hidden in the house
  return s !== S.board || !(isLine(k) ? segmentInFootprint(D, u, v, eu, ev, -R) : inFootprint(D, u, v, -R))
}

/**
 * A received or stored house's pieces, kept to its plot (the hostile-house check): drops each piece whose anchor (a
 * line's far end and an opening's corners too) is more than keepReach off its surface (REMAP_REACH, or past the
 * board's edge) or hidden inside the house, and each door or window that overlaps one kept before it. Coarse on
 * purpose: unlike fitsSurface and canPlace it doesn't move with MARGIN, FOOT or the dup rule, so a house that was fine
 * when baked stays whole. Returns the house itself when nothing goes. Run it wherever a body comes in: rows from the
 * server and the local pool, the draft, and before each save (a body that changes is BAD_HOUSE).
 */
export function keepOnShell<T extends HouseBody>(h: T): T {
  const sh = h.shell
  const D = dims(sh)
  let kept: PieceV1[] | null = null
  const openings: PieceV1[] = []
  for (let i = 0; i < h.pieces.length; i++) {
    const p = h.pieces[i]
    const ok = onShell(sh, D, p) && !(isOpening(p[0]) && openings.some((o) => openingsOverlap(sh, p, o, 0)))
    if (ok) {
      if (isOpening(p[0])) openings.push(p)
      kept?.push(p)
    } else if (!kept) kept = h.pieces.slice(0, i)
  }
  return kept ? { ...h, pieces: kept } : h
}
