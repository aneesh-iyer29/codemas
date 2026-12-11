/**
 * A house's body as two merged meshes (gingerbread.md §5 "Shells", §9.2): `solid` (plain() vertex colours) and `glow`
 * (window panes, door portholes, fairy lights; unlit HDR), plus its colliders and chimney smoke points. Everything is
 * in house space (surfaces.ts): the board's top at y 0, the footprint centred at z = HOUSE_Z, +z the front.
 *
 * Outer faces sit on surfaces.ts's analytic surfaces, so pieces placed there sit on the art: walls are their outer
 * faces, roofs are slabs whose top face is the roof surface, and raised details (patterns, trims, snow) stand out a
 * few centimetres at most. Round walls and roofs are n-sided prisms, cones and domes drawn round the true surface (each
 * facet touches it along its middle), so a piece on the true surface never floats off a facet; it sinks a few
 * millimetres at most near a facet's edge. Raised art on round surfaces goes on the facets themselves (`roundAt`).
 *
 * The hand-made feel (each panel's bake, the roof slab's thickness, drip lengths, crumbs) comes from noise seeded by
 * the owner, so a house looks the same everywhere. `fixtures` merges doors, windows, chimneys and lines into the shell
 * (lane, showcase, thumbnails); the editor passes false and draws them itself.
 */
import type * as THREE from 'three'
import type { Shape } from '../../world/sectors/scatter'
import {
  BOARD_COLORS,
  BOARD_CORNER,
  BOARD_R,
  BOARD_T,
  CANDY,
  DOME_H,
  FLAT,
  GINGER,
  K,
  OVERHANG,
  ROOF,
  S,
  UNIT,
  WALL_H,
  pieceHeight,
  type HouseBody,
  type ShellV1,
} from './format'
import { dims, frameAt, newFrame, pieceMatrix, planePoly, type Dims } from './surfaces'
import { CHIMNEY_TOP, buildLine, isFixture, isLineKind, pieceTemplates, templateKey } from './pieces'
import {
  Soup,
  add,
  cross,
  dome,
  dot,
  insetPoly,
  lerp3,
  lin,
  madd,
  mul,
  norm,
  octa,
  polySpanAt,
  rng,
  shade,
  strip,
  sub,
  tube,
  type RGB,
  type V3,
} from './mesh'

export interface HouseMeshes {
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry | null
  colliders: Shape[]
  smoke: [number, number, number][]
}

const TAU = Math.PI * 2
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const SNOW = lin('#fff6f8')
const SNOW_SHADE = lin('#f3e6ec')
const ICE = lin('#fffafc')
const LICORICE = lin('#2a1d22')
const GINGER_UNDER = lin('#a3602b')
/** Fairy-light colours (CANDY): cherry, lemon, spearmint, blue raspberry, bubblegum. */
const BULBS = [0, 4, 6, 8, 1]
/** Roof buttons alternate the trim colour with this one (CANDY), by trim colour. */
const BUTTON_PAIR = [12, 12, 12, 12, 0, 1, 12, 12, 12, 12, 4, 4, 0, 2, 13, 12]
/** Roof colours that are baked gingerbread: they get the baked gradient (the rest are frosting). */
const BAKED_ROOF = new Set([0, 1, 6])
const GLOW = 2.2
/** Patterns keep this far inside a wall's outline. */
const PAT_M = 0.07
const SHINGLE = 0.2
const WAFER = 0.4
const BUTTON = 0.36

// ---- points on surfaces --------------------------------------------------------------------------------------------

const F = newFrame()
/** The normal and tangent at the last point a `Pt` returned. */
let PN: V3 = [0, 1, 0]
let PT: V3 = [1, 0, 0]
/** The point at (u, v) metres on a surface, raised h along its normal (writes PN and PT). */
type Pt = (u: number, v: number, h?: number) => V3

function planeAt(sh: ShellV1, s: number): Pt {
  return (u, v, h = 0) => {
    frameAt(sh, s, u, v, F)
    PN = [F.n.x, F.n.y, F.n.z]
    PT = [F.t.x, F.t.y, F.t.z]
    return [F.p.x + PN[0] * h, F.p.y + PN[1] * h, F.p.z + PN[2] * h]
  }
}

/** Like planeAt for a round surface drawn with n facets: the point moved onto its facet, with the facet's frame. */
function roundAt(c: Ctx, s: number, n: number): Pt {
  const step = TAU / n
  const zc = c.D.zc
  return (u, v, h = 0) => {
    frameAt(c.sh, s, u, v, F)
    const x = F.p.x
    const z = F.p.z - zc
    const phi = Math.atan2(x, z)
    const d = phi - (-Math.PI + (Math.floor((phi + Math.PI) / step) + 0.5) * step)
    const k = 1 / Math.cos(d)
    const cd = Math.cos(d)
    const sd = Math.sin(d)
    PN = [F.n.x * cd - F.n.z * sd, F.n.y, F.n.z * cd + F.n.x * sd]
    PT = [F.t.x * cd - F.t.z * sd, 0, F.t.z * cd + F.t.x * sd]
    return [x * k + PN[0] * h, F.p.y + PN[1] * h, zc + z * k + PN[2] * h]
  }
}

/** An even facet count for a circle of radius r: about one per `per` metres, from lo to hi. */
const evenSegs = (r: number, per: number, lo: number, hi: number) => 2 * Math.max(lo / 2, Math.min(hi / 2, Math.round((TAU * r) / per / 2)))

/** The unit dome's meridian (semi-axes 1 across, DOME_H up), tabulated as surfaces.ts does: arc length at θ = i/64 · π/2. */
const DOME_S: number[] = (() => {
  const out = [0]
  const f = (t: number) => Math.hypot(Math.sin(t), DOME_H * Math.cos(t))
  const h = Math.PI / 2 / 64
  let s = 0
  for (let i = 0; i < 64; i++) {
    const t0 = i * h
    s += (h / 6) * (f(t0) + 4 * f(t0 + h / 2) + f(t0 + h))
    out.push(s)
  }
  return out
})()
const DOME_ARC = DOME_S[64]
/** θ at arc length s along the unit dome's meridian. */
function domeTheta(s: number): number {
  if (s <= 0) return 0
  if (s >= DOME_ARC) return Math.PI / 2
  let lo = 0
  let hi = 64
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (DOME_S[mid] <= s) lo = mid
    else hi = mid
  }
  return ((lo + (s - DOME_S[lo]) / (DOME_S[hi] - DOME_S[lo])) / 64) * (Math.PI / 2)
}

// ---- the build -----------------------------------------------------------------------------------------------------

/** A straight drip line for trims and lights (the slab's lower outer edge), `out` its outward horizontal direction. */
interface Edge {
  a: V3
  b: V3
  out: V3
  kind: 'eave' | 'rake'
}

interface Ctx {
  sh: ShellV1
  D: Dims
  rnd: () => number
  s: Soup
  g: Soup
  wall: RGB
  roof: RGB
  icing: RGB
  /** The roof slab's thickness. */
  T: number
  /** The roof's straight drip lines (rect plans). */
  edges: Edge[]
  /** The round roof's drip line: its height, the true radius and the facet count. */
  ring: { y: number; r: number; n: number } | null
  /** Facets round the round wall and the round roof. */
  nWall: number
  nRoof: number
}

export function buildHouse(h: HouseBody, o: { fixtures: boolean; seed: number }): HouseMeshes {
  const sh = h.shell
  const D = dims(sh)
  const rnd = rng(o.seed ^ 0x5bd1e995)
  const c: Ctx = {
    sh,
    D,
    rnd,
    s: new Soup(),
    g: new Soup(),
    wall: lin(GINGER[sh.wall] ?? GINGER[0]),
    roof: lin(ROOF[sh.rt] ?? ROOF[0]),
    icing: lin(CANDY[sh.icc] ?? CANDY[12]),
    T: 0.09 + rnd() * 0.025,
    edges: [],
    ring: null,
    nWall: D.round ? evenSegs(D.a, 0.4, 24, 40) : 0,
    nRoof: D.round ? evenSegs(D.Re, 0.38, 24, 40) : 0,
  }
  board(c)
  walls(c)
  roof(c)
  trims(c)
  snow(c)
  lights(c)
  crumbs(c)
  const smoke: [number, number, number][] = []
  const m = new Float64Array(16)
  const top = CHIMNEY_TOP + 0.08
  for (const p of h.pieces) {
    const k = p[0]
    if (k === K.chimney && pieceMatrix(sh, p, m)) smoke.push([m[4] * top + m[12], m[5] * top + m[13], m[6] * top + m[14]])
    if (!o.fixtures) continue
    if (isFixture(k)) {
      const tpl = pieceTemplates().lod0.get(templateKey(k, p[1], p[6] ?? 0))
      if (!tpl || !pieceMatrix(sh, p, m)) continue
      const paint = lin(CANDY[p[5]] ?? CANDY[0])
      c.s.addGeo(tpl.solid, m, 0, paint)
      if (tpl.glow) c.g.addGeo(tpl.glow, m, 0, paint)
    } else if (isLineKind(k)) buildLine(c.s, sh, p, 0)
  }
  return { solid: c.s.geometry()!, glow: c.g.geometry(), colliders: colliders(h, D), smoke }
}

// ---- small shapes --------------------------------------------------------------------------------------------------

/** A flat ribbon lifted off a surface: a quad from a to b, w wide, `lift` out along n. 2 triangles. */
function band(s: Soup, a: V3, b: V3, n: V3, w: number, lift: number, col: RGB): void {
  const x = mul(norm(cross(n, sub(b, a))), w / 2)
  const A = madd(a, n, lift)
  const B = madd(b, n, lift)
  s.quadN(sub(A, x), sub(B, x), add(B, x), add(A, x), n, col)
}

/** A teardrop of icing hanging from `at`: 4 triangles (its top hides against the edge it hangs from). */
function drop4(s: Soup, at: V3, r: number, l: number, col: RGB): void {
  const ring: V3[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4
    ring.push([at[0] + Math.cos(a) * r, at[1] - l * 0.3, at[2] + Math.sin(a) * r])
  }
  const tip: V3 = [at[0], at[1] - l, at[2]]
  for (let i = 0; i < 4; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % 4]
    s.triS(a, norm([a[0] - at[0], -0.35, a[2] - at[2]]), col, tip, DOWN, col, b, norm([b[0] - at[0], -0.35, b[2] - at[2]]), col)
  }
}

/** A half-disc of icing hanging from `c` along `down`, across `t`, facing `o`: 4 triangles. */
function scallop(s: Soup, c: V3, t: V3, down: V3, o: V3, r: number, col: RGB): void {
  let prev = madd(c, t, r)
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * Math.PI
    const q = add(c, add(mul(t, Math.cos(a) * r), mul(down, Math.sin(a) * r * 0.9)))
    s.triS(c, o, col, prev, o, col, q, o, col)
    prev = q
  }
}

/** Points every ~step along a straight edge, `inset` in from both ends. */
function along(a: V3, b: V3, step: number, inset = 0): V3[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const span = Math.max(0, L - 2 * inset)
  const n = Math.max(1, Math.round(span / step))
  const out: V3[] = []
  for (let i = 0; i <= n; i++) out.push(lerp3(a, b, L > 0 ? (inset + (span * i) / n) / L : 0))
  return out
}

/** Points every ~step round the n-gon drawn about a horizontal circle (radius r, height y), with outward directions. */
function ringAlong(zc: number, y: number, r: number, n: number, step: number): { p: V3[]; o: V3[] } {
  const per = 2 * n * r * Math.tan(Math.PI / n)
  const m = Math.max(8, Math.round(per / step))
  const st = TAU / n
  const p: V3[] = []
  const o: V3[] = []
  for (let i = 0; i < m; i++) {
    const phi = -Math.PI + (i / m) * TAU
    const mid = -Math.PI + (Math.floor((phi + Math.PI) / st) + 0.5) * st
    const k = r / Math.cos(phi - mid)
    p.push([Math.sin(phi) * k, y, zc + Math.cos(phi) * k])
    o.push([Math.sin(mid), 0, Math.cos(mid)])
  }
  return { p, o }
}

// ---- board ---------------------------------------------------------------------------------------------------------

/** The board's outline (x, z), counter-clockwise seen from above, with each point's outward direction. */
function boardOutline(sh: ShellV1): { p: V3[]; out: V3[] } {
  const p: V3[] = []
  const out: V3[] = []
  if (sh.board === 'round') {
    const n = 48
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      p.push([Math.cos(a) * BOARD_R, 0, -Math.sin(a) * BOARD_R])
      out.push([Math.cos(a), 0, -Math.sin(a)])
    }
    return { p, out }
  }
  const rc = BOARD_CORNER
  const e = BOARD_R - rc
  const per = 5
  for (let q = 0; q < 4; q++) {
    const cx = q === 0 || q === 3 ? e : -e
    const cz = q < 2 ? -e : e
    for (let i = 0; i <= per; i++) {
      const a = ((q + i / per) * Math.PI) / 2
      p.push([cx + Math.cos(a) * rc, 0, cz - Math.sin(a) * rc])
      out.push([Math.cos(a), 0, -Math.sin(a)])
    }
  }
  return { p, out }
}

/** Calls f every ~step metres round a closed outline: the point, its outward direction and the tangent there. */
function walk(p: V3[], out: V3[], step: number, f: (pt: V3, o: V3, t: V3) => void): void {
  const n = p.length
  const lens: number[] = []
  let per = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const l = Math.hypot(p[j][0] - p[i][0], p[j][2] - p[i][2])
    lens.push(l)
    per += l
  }
  const count = Math.max(3, Math.round(per / step))
  let i = 0
  let into = 0
  for (let k = 0; k < count; k++) {
    const d = (k * per) / count
    while (i < n - 1 && d - into > lens[i]) {
      into += lens[i]
      i++
    }
    const j = (i + 1) % n
    const t = lens[i] > 1e-9 ? Math.min(1, (d - into) / lens[i]) : 0
    f(lerp3(p[i], p[j], t), norm(lerp3(out[i], out[j], t)), norm(sub(p[j], p[i])))
  }
}

function board(c: Ctx): void {
  const { sh, s } = c
  const top = lin(BOARD_COLORS[sh.bc] ?? BOARD_COLORS[0])
  const rim = shade(top, 0.97)
  const side = shade(top, 0.84)
  const { p, out } = boardOutline(sh)
  const n = p.length
  const ctr: V3 = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    s.triS(ctr, UP, top, p[i], UP, rim, p[j], UP, rim)
    const a2 = madd(p[i], DOWN, BOARD_T)
    const b2 = madd(p[j], DOWN, BOARD_T)
    s.triS(a2, out[i], side, b2, out[j], side, p[j], out[j], side)
    s.triS(a2, out[i], side, p[j], out[j], side, p[i], out[i], side)
  }
  // the frosting edge, in the trim style
  const ic = sh.ic
  if (ic === 'none') return
  if (ic !== 'beads') {
    const loop = [...p.keys(), 0]
    tube(
      s,
      loop.map((i) => madd(madd(p[i], out[i], 0.004), UP, 0.004)),
      loop.map((i) => norm(add(out[i], UP))),
      0.02,
      3,
      () => c.icing,
      true,
    )
  }
  walk(p, out, ic === 'beads' ? 0.18 : 0.2, (pt, o, t) => {
    if (ic === 'drips') drop4(s, madd(pt, o, 0.012), 0.016, 0.03 + c.rnd() * 0.07, c.icing)
    else if (ic === 'scallops') scallop(s, madd(madd(pt, o, 0.008), DOWN, 0.004), t, DOWN, o, 0.07, c.icing)
    else dome(s, madd(pt, UP, 0.004), norm(add(o, mul(UP, 0.9))), t, 0.032, 0.026, c.icing, 4)
  })
}

// ---- walls ---------------------------------------------------------------------------------------------------------

function extentOf(poly: number[]): number {
  let u0 = Infinity
  let u1 = -Infinity
  let v0 = Infinity
  let v1 = -Infinity
  for (let i = 0; i < poly.length; i += 2) {
    u0 = Math.min(u0, poly[i])
    u1 = Math.max(u1, poly[i])
    v0 = Math.min(v0, poly[i + 1])
    v1 = Math.max(v1, poly[i + 1])
  }
  return Math.min(u1 - u0, v1 - v0)
}

/**
 * A flat surface's face. Baked: a ring from the outline (darker, darkest along a wall's foot) to an inset outline
 * (lighter), each panel's bake a little different. Flat normals, so the gradient reads as baking, not as shape.
 */
function panel(c: Ctx, s: number, poly: number[], base: RGB, baked: boolean, foot: boolean): void {
  const P = planeAt(c.sh, s)
  const n = poly.length / 2
  const pts: V3[] = []
  for (let i = 0; i < n; i++) pts.push(P(poly[2 * i], poly[2 * i + 1]))
  const N = PN
  if (!baked) {
    for (let i = 1; i < n - 1; i++) c.s.triS(pts[0], N, base, pts[i], N, base, pts[i + 1], N, base)
    return
  }
  const edge = shade(base, 0.86 + c.rnd() * 0.04)
  const low = shade(base, 0.8 + c.rnd() * 0.04)
  const mid = shade(base, 1.06 + c.rnd() * 0.06)
  const col = (i: number) => (foot && Math.abs(poly[2 * i + 1]) < 1e-6 ? low : edge)
  const q = insetPoly(poly, Math.min(0.32, extentOf(poly) * 0.22))
  if (!q) {
    let cu = 0
    let cv = 0
    for (let i = 0; i < n; i++) {
      cu += poly[2 * i]
      cv += poly[2 * i + 1]
    }
    const C = P(cu / n, cv / n)
    for (let i = 0; i < n; i++) c.s.triS(C, N, mid, pts[i], N, col(i), pts[(i + 1) % n], N, col((i + 1) % n))
    return
  }
  const Q: V3[] = []
  for (let i = 0; i < n; i++) Q.push(P(q[2 * i], q[2 * i + 1]))
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    c.s.quadN(pts[i], pts[j], Q[j], Q[i], N, col(i), col(j), mid, mid)
  }
  for (let i = 1; i < n - 1; i++) c.s.triS(Q[0], N, mid, Q[i], N, mid, Q[i + 1], N, mid)
}

/** The v range of a convex polygon at u (the polygon with its axes swapped). */
function vSpanAt(poly: number[], u: number): [number, number] | null {
  const sw: number[] = []
  for (let i = 0; i < poly.length; i += 2) sw.push(poly[i + 1], poly[i])
  return polySpanAt(sw, u)
}

function walls(c: Ctx): void {
  const { sh, D } = c
  if (D.round) {
    roundWall(c)
    return
  }
  for (let s = S.front; s <= S.left; s++) {
    const poly = planePoly(sh, s)
    if (!poly) continue
    panel(c, s, poly, c.wall, true, true)
    wallPattern(c, s, poly)
    if (sh.st === 2) {
      const sp = polySpanAt(poly, 2.2)
      if (!sp) continue
      const P = planeAt(sh, s)
      const a = P(sp[0] + 0.01, 2.2)
      strip(c.s, a, P(sp[1] - 0.01, 2.2), PN, 0.075, 0.024, c.icing, false, shade(c.icing, 0.88))
    }
  }
}

/** Calls f for each facet of the round wall at height v: its two corners and its normal. */
function wallRing(c: Ctx, v: number, f: (a: V3, b: V3, n: V3) => void): void {
  const n = c.nWall
  const R = c.D.a
  const P = roundAt(c, S.front, n)
  for (let i = 0; i < n; i++) {
    const u0 = (-Math.PI + (i / n) * TAU) * R
    const u1 = (-Math.PI + ((i + 1) / n) * TAU) * R
    P((u0 + u1) / 2, v)
    const nm = PN
    // a hair inside each corner, so roundAt keeps to this facet
    f(P(u0 + 1e-7, v), P(u1 - 1e-7, v), nm)
  }
}

function roundWall(c: Ctx): void {
  const { sh, D, s } = c
  const n = c.nWall
  const R = D.a
  const k0 = 1 / Math.cos(Math.PI / n)
  const rows = [0, 0.28, Math.max(0.6, D.H * 0.5), D.H - 0.28, D.H]
  const tone = [0.82, 0.96, 1.1, 0.98, 0.88]
  const P: V3[][] = []
  const N: V3[] = []
  for (let i = 0; i <= n; i++) {
    const col: V3[] = []
    for (const v of rows) {
      frameAt(sh, S.front, (-Math.PI + (i / n) * TAU) * R, v, F)
      col.push([F.p.x * k0, F.p.y, D.zc + (F.p.z - D.zc) * k0])
    }
    P.push(col)
    N.push([F.n.x, F.n.y, F.n.z])
  }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < rows.length - 1; k++) {
      const c0 = shade(c.wall, tone[k])
      const c1 = shade(c.wall, tone[k + 1])
      s.triS(P[i][k], N[i], c0, P[i + 1][k], N[i + 1], c0, P[i + 1][k + 1], N[i + 1], c1)
      s.triS(P[i][k], N[i], c0, P[i + 1][k + 1], N[i + 1], c1, P[i][k + 1], N[i], c1)
    }
  roundWallPattern(c)
  if (sh.st === 2) {
    const ext = 0.024 * Math.tan(Math.PI / n)
    wallRing(c, 2.2, (a, b, nm) => {
      const d = norm(sub(b, a))
      strip(s, madd(a, d, -ext), madd(b, d, ext), nm, 0.075, 0.024, c.icing, true, shade(c.icing, 0.88))
    })
  }
}

function wallPattern(c: Ctx, s: number, poly: number[]): void {
  const { sh } = c
  const wp = sh.wp
  if (wp === 'plain') return
  const P = planeAt(sh, s)
  let vTop = 0
  for (let i = 1; i < poly.length; i += 2) vTop = Math.max(vTop, poly[i])
  const ice = c.icing
  const iceSide = shade(ice, 0.9)
  const line = (u0: number, v0: number, u1: number, v1: number, w: number, h: number, col: RGB, side: RGB) => {
    const a = P(u0, v0)
    const n = PN
    strip(c.s, a, P(u1, v1), n, w, h, col, true, side)
  }
  const inside = (u: number, v: number, m: number) => {
    const sp = polySpanAt(poly, v)
    return !!sp && u >= sp[0] + m && u <= sp[1] - m && v >= m * 0.5 && v <= vTop - m
  }
  if (wp === 'bricks') {
    const course = 0.36
    for (let k = 1; k * course < vTop - PAT_M; k++) {
      const v = k * course
      const sp = polySpanAt(poly, v)
      if (sp && sp[1] - sp[0] > 2 * PAT_M + 0.1) line(sp[0] + PAT_M, v, sp[1] - PAT_M, v, 0.03, 0.012, ice, iceSide)
      // the joints in the course below, flat
      const v0 = v - course + (k === 1 ? 0.04 : 0.015)
      const v1 = v - 0.015
      const off = k % 2 ? 0 : 0.36
      const spB = polySpanAt(poly, v1)
      if (!spB) continue
      for (let u = Math.ceil((spB[0] - off) / 0.72) * 0.72 + off; u < spB[1]; u += 0.72) {
        if (!inside(u, v0, PAT_M) || !inside(u, v1, PAT_M)) continue
        const a = P(u, v0)
        band(c.s, a, P(u, v1), PN, 0.028, 0.006, ice)
      }
    }
  } else if (wp === 'timber') {
    const dark = shade(c.wall, 0.48)
    const side = shade(c.wall, 0.4)
    const sp0 = polySpanAt(poly, 0.05)
    if (!sp0) return
    const hu = (sp0[1] - sp0[0]) / 2
    const bays = Math.max(2, Math.round((2 * hu) / 1.15))
    const posts: number[] = []
    for (let i = 0; i <= bays; i++) posts.push(-hu + 0.07 + ((2 * hu - 0.14) * i) / bays)
    const H = WALL_H[sh.st]
    const rails = sh.st === 2 ? [0.08, 2.1, 2.3, H - 0.1] : [0.08, H * 0.5, H - 0.1]
    for (const u of posts) {
      const vs = vSpanAt(poly, u)
      if (vs) line(u, 0.03, u, vs[1] - 0.05, 0.085, 0.021, dark, side)
    }
    for (const v of rails) {
      const sp = polySpanAt(poly, v)
      if (sp) line(sp[0] + 0.03, v, sp[1] - 0.03, v, 0.08, 0.017, dark, side)
    }
    // braces in alternate bays
    for (let i = 0; i < bays; i += 2) {
      const r0 = rails[0] + 0.06
      const r1 = rails[1] - 0.06
      const u0 = posts[i] + 0.05
      const u1 = posts[i + 1] - 0.05
      if (i % 4 === 0) line(u0, r0, u1, r1, 0.07, 0.015, dark, side)
      else line(u1, r0, u0, r1, 0.07, 0.015, dark, side)
    }
    // a king post up a gable
    if (vTop > H + 0.3 && !posts.some((u) => Math.abs(u) < 0.12)) {
      const vs = vSpanAt(poly, 0)
      if (vs) line(0, H - 0.05, 0, vs[1] - 0.12, 0.085, 0.021, dark, side)
    }
  } else {
    const sp = 0.5
    for (let k = 0; 0.3 + k * sp * 0.866 < vTop - 0.1; k++) {
      const v = 0.3 + k * sp * 0.866
      const off = k % 2 ? sp / 2 : 0
      const span = polySpanAt(poly, v)
      if (!span) continue
      for (let u = Math.ceil((span[0] - off) / sp) * sp + off; u < span[1]; u += sp) {
        if (!inside(u, v, 0.1)) continue
        const p = P(u, v)
        dome(c.s, p, PN, PT, 0.04, 0.028, ice, 5)
      }
    }
  }
}

function roundWallPattern(c: Ctx): void {
  const { sh, D } = c
  const wp = sh.wp
  if (wp === 'plain') return
  const n = c.nWall
  const R = D.a
  const H = D.H
  const P = roundAt(c, S.front, n)
  const C = TAU * R
  const ice = c.icing
  const facetMid = (i: number) => (-Math.PI + ((i + 0.5) / n) * TAU) * R
  if (wp === 'bricks') {
    const course = 0.36
    for (let k = 1; k * course < H - PAT_M; k++) {
      wallRing(c, k * course, (a, b, nm) => band(c.s, a, b, nm, 0.03, 0.006, ice))
      // joints on every other facet, alternating course by course
      for (let i = k % 2; i < n; i += 2) {
        const u = facetMid(i)
        const a = P(u, (k - 1) * course + (k === 1 ? 0.04 : 0.02))
        band(c.s, a, P(u, k * course - 0.02), PN, 0.028, 0.006, ice)
      }
    }
  } else if (wp === 'timber') {
    const dark = shade(c.wall, 0.48)
    const side = shade(c.wall, 0.4)
    const rails = sh.st === 2 ? [0.08, 2.1, 2.3, H - 0.1] : [0.08, H * 0.5, H - 0.1]
    const ext = 0.017 * Math.tan(Math.PI / n)
    for (const v of rails)
      wallRing(c, v, (a, b, nm) => {
        const d = norm(sub(b, a))
        strip(c.s, madd(a, d, -ext), madd(b, d, ext), nm, 0.08, 0.017, dark, true, side)
      })
    const posts = Math.max(6, Math.round(C / 1.15))
    for (let j = 0; j < posts; j++) {
      const u = facetMid(Math.floor((j * n) / posts))
      const a = P(u, 0.03)
      strip(c.s, a, P(u, H - 0.05), PN, 0.085, 0.021, dark, true, side)
    }
  } else {
    const sp = 0.5
    const m = Math.max(6, Math.round(C / sp))
    for (let k = 0; 0.3 + k * sp * 0.866 < H - 0.1; k++)
      for (let i = 0; i < m; i++) {
        const p = P((-Math.PI + ((i + (k % 2 ? 0.5 : 0)) / m) * TAU) * R, 0.3 + k * sp * 0.866)
        dome(c.s, p, PN, PT, 0.04, 0.028, ice, 5)
      }
  }
}

// ---- roofs ---------------------------------------------------------------------------------------------------------

/** The roof's face colour: darker under wafer tiles, which stand out lighter. */
const roofBase = (c: Ctx) => (c.sh.rp === 'wafers' && c.sh.snow !== 2 ? shade(c.roof, 0.78) : c.roof)
const roofUnder = (c: Ctx) => (BAKED_ROOF.has(c.sh.rt) ? shade(c.roof, 0.72) : GINGER_UNDER)

function roof(c: Ctx): void {
  const { sh, D } = c
  if (D.round) {
    if (sh.roof === 'dome') domeRoof(c)
    else coneRoof(c)
    return
  }
  if (sh.roof === 'flat') {
    flatRoof(c)
    return
  }
  const baked = BAKED_ROOF.has(sh.rt)
  const under = roofUnder(c)
  const gable = sh.roof === 'gable' || sh.roof === 'steep'
  for (let s = S.roofA; s <= S.roofD; s++) {
    const poly = planePoly(sh, s)
    if (!poly) continue
    panel(c, s, poly, roofBase(c), baked, false)
    const P = planeAt(sh, s)
    const n = poly.length / 2
    const top: V3[] = []
    for (let i = 0; i < n; i++) top.push(P(poly[2 * i], poly[2 * i + 1]))
    const N = PN
    const NB = mul(N, -1)
    const bot = top.map((p) => madd(p, N, -c.T))
    for (let i = 1; i < n - 1; i++) c.s.triS(bot[0], NB, under, bot[i + 1], NB, under, bot[i], NB, under)
    let hu = 0
    for (let i = 0; i < n; i++) hu = Math.max(hu, Math.abs(poly[2 * i]))
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ui = poly[2 * i]
      const uj = poly[2 * j]
      const eave = Math.abs(poly[2 * i + 1]) < 1e-6 && Math.abs(poly[2 * j + 1]) < 1e-6
      const rake = gable && Math.abs(Math.abs(ui) - hu) < 1e-6 && Math.abs(ui - uj) < 1e-6
      if (!eave && !rake) continue
      const out = norm(cross(sub(top[j], top[i]), N))
      c.s.quadN(bot[i], bot[j], top[j], top[i], out, under)
      c.edges.push({ a: bot[i], b: bot[j], out: norm([out[0], 0, out[2]]), kind: eave ? 'eave' : 'rake' })
    }
    if (sh.snow !== 2) roofPattern(c, P, poly)
  }
}

function flatRoof(c: Ctx): void {
  const { sh, D, s } = c
  const A = D.a + OVERHANG
  const B = D.b + OVERHANG
  const y0 = D.H
  const y1 = D.H + FLAT.slab
  const zc = D.zc
  const under = roofUnder(c)
  // the top inside the parapet is surface 9
  const topPoly = planePoly(sh, S.top)!
  panel(c, S.top, topPoly, roofBase(c), BAKED_ROOF.has(sh.rt), false)
  const corners: V3[] = [
    [-A, y0, zc + B],
    [A, y0, zc + B],
    [A, y0, zc - B],
    [-A, y0, zc - B],
  ]
  s.quadN(corners[3], corners[2], corners[1], corners[0], DOWN, under)
  for (let i = 0; i < 4; i++) {
    const a = corners[i]
    const b = corners[(i + 1) % 4]
    const out = norm(cross(sub(b, a), UP))
    s.quadN(a, b, [b[0], y1, b[2]], [a[0], y1, a[2]], out, under)
    c.edges.push({ a, b, out, kind: 'eave' })
  }
  // the wafer parapet
  const w = FLAT.wall
  const ph = FLAT.parapet
  const side = shade(c.roof, 0.86)
  const yc = y1 + ph / 2
  boxOn(s, [0, yc, zc + B - w / 2], A, ph / 2, w / 2, c.roof, side)
  boxOn(s, [0, yc, zc - B + w / 2], A, ph / 2, w / 2, c.roof, side)
  boxOn(s, [A - w / 2, yc, zc], w / 2, ph / 2, B - w, c.roof, side)
  boxOn(s, [-A + w / 2, yc, zc], w / 2, ph / 2, B - w, c.roof, side)
  if (sh.snow !== 2) roofPattern(c, planeAt(sh, S.top), topPoly)
}

/** An axis-aligned box without its bottom. */
function boxOn(s: Soup, ctr: V3, hx: number, hy: number, hz: number, top: RGB, side: RGB): void {
  const p = (i: number, j: number, k: number): V3 => [ctr[0] + i * hx, ctr[1] + j * hy, ctr[2] + k * hz]
  s.quadN(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), UP, top)
  s.quadN(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), [0, 0, 1], side)
  s.quadN(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), [0, 0, -1], side)
  s.quadN(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), [1, 0, 0], side)
  s.quadN(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), [-1, 0, 0], side)
}

/**
 * A round roof (or a layer lifted off it) as rows of facets: slant distances `rows`, n round, drawn about the true
 * surface. Smooth normals.
 */
function roundRows(c: Ctx, n: number, rows: number[], lift: number, paint: (k: number) => RGB): void {
  const { sh, D } = c
  const R = D.Re
  const k0 = 1 / Math.cos(Math.PI / n)
  const P: V3[][] = []
  const N: V3[][] = []
  for (const v of rows) {
    const row: V3[] = []
    const nr: V3[] = []
    for (let i = 0; i <= n; i++) {
      frameAt(sh, S.roofA, (-Math.PI + (i / n) * TAU) * R, v, F)
      const x = F.p.x + F.n.x * lift
      const z = F.p.z + F.n.z * lift - D.zc
      row.push([x * k0, F.p.y + F.n.y * lift, D.zc + z * k0])
      nr.push([F.n.x, F.n.y, F.n.z])
    }
    P.push(row)
    N.push(nr)
  }
  const far = (a: V3, b: V3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 1e-6
  for (let k = 0; k < rows.length - 1; k++) {
    const c0 = paint(k)
    const c1 = paint(k + 1)
    for (let i = 0; i < n; i++) {
      const a = P[k][i]
      const b = P[k][i + 1]
      const cc = P[k + 1][i + 1]
      const d = P[k + 1][i]
      if (far(a, b)) c.s.triS(a, N[k][i], c0, b, N[k][i + 1], c0, cc, N[k + 1][i + 1], c1)
      if (far(d, cc)) c.s.triS(a, N[k][i], c0, cc, N[k + 1][i + 1], c1, d, N[k + 1][i], c1)
    }
  }
}

/** Evenly spaced slant distances from v0 to v1, about `step` apart (at least `min` gaps). */
function spaced(v0: number, v1: number, step: number, min: number): number[] {
  const m = Math.max(min, Math.ceil((v1 - v0) / step))
  const out: number[] = []
  for (let i = 0; i <= m; i++) out.push(v0 + ((v1 - v0) * i) / m)
  return out
}

function coneRoof(c: Ctx): void {
  const { sh, D, s } = c
  const n = c.nRoof
  const vmax = D.Re / Math.cos(D.p)
  const base = roofBase(c)
  const tones = BAKED_ROOF.has(sh.rt) ? [0.86, 1.08, 1.04, 0.94] : [1, 1, 1, 1]
  roundRows(c, n, [0, 0.3, vmax * 0.62, vmax], 0, (k) => shade(base, tones[k]))
  // the rim, and the underside back to the wall
  const under = roofUnder(c)
  const k0 = 1 / Math.cos(Math.PI / n)
  const R = D.Re * k0
  const rA = D.a * 0.97
  const yE = D.He
  const yA = D.He + (D.Re - rA) * Math.tan(D.p)
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI + (i / n) * TAU
    const a1 = -Math.PI + ((i + 1) / n) * TAU
    const o0: V3 = [Math.sin(a0), 0, Math.cos(a0)]
    const o1: V3 = [Math.sin(a1), 0, Math.cos(a1)]
    const om = norm(add(o0, o1))
    const q = (r: number, y: number, o: V3): V3 => [o[0] * r, y, D.zc + o[2] * r]
    s.quadN(q(R, yE - c.T, o0), q(R, yE - c.T, o1), q(R, yE, o1), q(R, yE, o0), om, under)
    const nn = norm([-om[0] * Math.sin(D.p), -Math.cos(D.p), -om[2] * Math.sin(D.p)])
    s.quadN(q(rA * k0, yA - c.T, o0), q(rA * k0, yA - c.T, o1), q(R, yE - c.T, o1), q(R, yE - c.T, o0), nn, under)
  }
  c.ring = { y: yE - c.T, r: D.Re, n }
  if (sh.snow !== 2) roundPattern(c, vmax)
}

function domeRoof(c: Ctx): void {
  const { sh, D, s } = c
  const n = c.nRoof
  const vmax = D.Re * DOME_ARC
  const base = roofBase(c)
  const baked = BAKED_ROOF.has(sh.rt)
  const rows = spaced(0, vmax, 0.22, 8)
  roundRows(c, n, rows, 0, (k) => (baked ? shade(base, 0.86 + 0.22 * Math.sin((k / (rows.length - 1)) * Math.PI * 0.9)) : base))
  // the lip's underside, back to the wall
  const under = roofUnder(c)
  const k0 = 1 / Math.cos(Math.PI / n)
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI + (i / n) * TAU
    const a1 = -Math.PI + ((i + 1) / n) * TAU
    const q = (r: number, a: number): V3 => [Math.sin(a) * r * k0, D.H, D.zc + Math.cos(a) * r * k0]
    s.quadN(q(D.a * 0.97, a0), q(D.a * 0.97, a1), q(D.Re, a1), q(D.Re, a0), DOWN, under)
  }
  c.ring = { y: D.H, r: D.Re, n }
  if (sh.snow !== 2) roundPattern(c, vmax)
}

// ---- roof patterns -------------------------------------------------------------------------------------------------

/** A scalloped shingle: a half-disc hanging down-slope from (u, vTop), its lower edge lifted; su widens it across. */
function shingle(c: Ctx, P: Pt, u: number, vTop: number, r: number, su: number, col: RGB): void {
  const C = P(u, vTop, 0.004)
  const N = PN
  const edge = shade(col, 0.9)
  let prev = P(u - r * su, vTop, 0.017)
  for (let i = 1; i <= 3; i++) {
    const a = Math.PI + (i / 3) * Math.PI
    const q = P(u + Math.cos(a) * r * su, vTop + Math.sin(a) * r, 0.017)
    c.s.triS(C, N, col, prev, N, edge, q, N, edge)
    prev = q
  }
}

/** A wafer tile: a raised quad with its down-slope lip. */
function tile(c: Ctx, P: Pt, ua: number, ub: number, va: number, vb: number, col: RGB): void {
  const h = 0.012
  const a = P(ua, va, h)
  const N = PN
  const b = P(ub, va, h)
  const cc = P(ub, vb, h)
  const d = P(ua, vb, h)
  const light = shade(col, 1.05)
  c.s.quadN(a, b, cc, d, N, col, col, light, light)
  c.s.quadN(madd(a, N, -h), madd(b, N, -h), b, a, norm(sub(a, d)), shade(col, 0.82))
}

/** Patterns on a flat roof plane, clipped to its outline. */
function roofPattern(c: Ctx, P: Pt, poly: number[]): void {
  const rp = c.sh.rp
  if (rp === 'smooth') return
  let v0 = Infinity
  let v1 = -Infinity
  let u0 = Infinity
  for (let i = 0; i < poly.length; i += 2) {
    u0 = Math.min(u0, poly[i])
    v0 = Math.min(v0, poly[i + 1])
    v1 = Math.max(v1, poly[i + 1])
  }
  const inside = (u: number, v: number, m: number) => {
    const sp = polySpanAt(poly, v)
    return !!sp && u >= sp[0] + m && u <= sp[1] - m && v >= v0 + m * 0.5 && v <= v1 - m * 0.5
  }
  if (rp === 'shingles') {
    const r = SHINGLE
    let row = 0
    for (let v = v0 + 0.03; v + r < v1 - 0.03; v += r, row++) {
      const off = row % 2 ? r : 0
      const col = shade(c.roof, row % 2 ? 1.02 : 1.1)
      const sp = polySpanAt(poly, v + r)
      if (!sp) continue
      for (let u = Math.ceil((sp[0] - off) / (2 * r)) * 2 * r + off; u < sp[1]; u += 2 * r)
        if (inside(u - r, v, 0.02) && inside(u + r, v, 0.02) && inside(u, v + r, 0.02)) shingle(c, P, u, v + r, r, 1, col)
    }
  } else if (rp === 'wafers') {
    const t = WAFER
    const gap = 0.03
    const start = Math.floor(u0 / t) * t
    for (let v = v0 + 0.04; v + t < v1; v += t)
      for (let u = start; u < -u0; u += t) {
        const ua = u + gap / 2
        const ub = u + t - gap / 2
        const va = v + gap / 2
        const vb = v + t - gap / 2
        if (inside(ua, va, 0.03) && inside(ub, va, 0.03) && inside(ua, vb, 0.03) && inside(ub, vb, 0.03)) tile(c, P, ua, ub, va, vb, c.roof)
      }
  } else {
    const sp = BUTTON
    const pair = lin(CANDY[BUTTON_PAIR[c.sh.icc] ?? 12])
    let row = 0
    for (let v = v0 + 0.2; v < v1 - 0.1; v += sp * 0.866, row++) {
      const span = polySpanAt(poly, v)
      if (!span) continue
      let i = 0
      for (let u = Math.ceil(span[0] / sp) * sp + (row % 2 ? sp / 2 : 0); u < span[1]; u += sp, i++) {
        if (!inside(u, v, 0.12)) continue
        const p = P(u, v)
        dome(c.s, p, PN, PT, 0.07, 0.036, (i + row) % 2 ? pair : c.icing, 5)
      }
    }
  }
}

/** Patterns on a cone or dome: rings of shingles, tiles or buttons, as many round as the local radius allows. */
function roundPattern(c: Ctx, vmax: number): void {
  const { sh, D } = c
  const rp = sh.rp
  if (rp === 'smooth') return
  const R = D.Re
  const P = roundAt(c, S.roofA, c.nRoof)
  const localR = (v: number) => (sh.roof === 'dome' ? R * Math.cos(domeTheta(v / R)) : Math.max(0, R - v * Math.cos(D.p)))
  const uOf = (i: number, m: number, off: number) => (-Math.PI + ((i + off) / m) * TAU) * R
  if (rp === 'shingles') {
    const r = SHINGLE
    let row = 0
    for (let v = 0.03; v + r < vmax - 0.12; v += r, row++) {
      const lr = localR(v + r)
      if (lr < 0.3) break
      const m = Math.max(6, Math.round((TAU * lr) / (2 * r)))
      const col = shade(c.roof, row % 2 ? 1.02 : 1.1)
      for (let i = 0; i < m; i++) shingle(c, P, uOf(i, m, row % 2 ? 0.5 : 0), v + r, r, R / lr, col)
    }
  } else if (rp === 'wafers') {
    const t = WAFER
    const gap = 0.03
    for (let v = 0.04; v + t < vmax - 0.15; v += t) {
      const lr = localR(v + t / 2)
      if (lr < 0.35) break
      const m = Math.max(6, Math.round((TAU * lr) / t))
      const du = (TAU * R) / m
      const g = (gap * R) / lr
      for (let i = 0; i < m; i++) {
        const u = uOf(i, m, 0)
        tile(c, P, u + g / 2, u + du - g / 2, v + gap / 2, v + t - gap / 2, c.roof)
      }
    }
  } else {
    const sp = BUTTON
    const pair = lin(CANDY[BUTTON_PAIR[sh.icc] ?? 12])
    let row = 0
    for (let v = 0.2; v < vmax - 0.2; v += sp * 0.866, row++) {
      const lr = localR(v)
      if (lr < 0.25) break
      const m = Math.max(4, Math.round((TAU * lr) / sp))
      for (let i = 0; i < m; i++) {
        const p = P(uOf(i, m, row % 2 ? 0.5 : 0), v)
        dome(c.s, p, PN, PT, 0.07, 0.036, (i + row) % 2 ? pair : c.icing, 5)
      }
    }
  }
}

// ---- trims ---------------------------------------------------------------------------------------------------------

function trims(c: Ctx): void {
  const { sh, D, s } = c
  const ic = sh.ic
  if (ic === 'none') return
  const col = c.icing
  for (const e of c.edges) {
    const d = norm(sub(e.b, e.a))
    const down = norm(sub(DOWN, mul(d, dot(DOWN, d))))
    if (ic !== 'beads') tube(s, [madd(e.a, e.out, 0.006), madd(e.b, e.out, 0.006)], [e.out, e.out], 0.02, 3, () => col, true)
    if (ic === 'drips') for (const p of along(e.a, e.b, 0.11, 0.05)) drop4(s, madd(p, e.out, 0.01), 0.018, 0.05 + c.rnd() * 0.11, col)
    else if (ic === 'scallops') for (const p of along(e.a, e.b, 0.15, 0.075)) scallop(s, madd(p, e.out, 0.012), d, down, e.out, 0.075, col)
    else {
      const nb = norm(add(e.out, mul(down, 0.7)))
      for (const p of along(e.a, e.b, 0.12, 0.03)) dome(s, p, nb, d, 0.034, 0.03, col, 5)
    }
  }
  if (c.ring) {
    const { y, r, n } = c.ring
    if (ic !== 'beads') {
      // the piped rope round the rim, through the facet corners
      const rr = r / Math.cos(Math.PI / n) + 0.006
      const pts: V3[] = []
      const ups: V3[] = []
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI + (i / n) * TAU
        pts.push([Math.sin(a) * rr, y, D.zc + Math.cos(a) * rr])
        ups.push([Math.sin(a), 0, Math.cos(a)])
      }
      tube(s, pts, ups, 0.02, 3, () => col, true)
    }
    const { p, o } = ringAlong(D.zc, y, r, n, ic === 'beads' ? 0.12 : ic === 'drips' ? 0.11 : 0.15)
    p.forEach((q, i) => {
      const t = norm(cross(UP, o[i]))
      if (ic === 'drips') drop4(s, madd(q, o[i], 0.01), 0.018, 0.05 + c.rnd() * 0.11, col)
      else if (ic === 'scallops') scallop(s, madd(q, o[i], 0.012), t, DOWN, o[i], 0.075, col)
      else dome(s, q, norm(add(o[i], mul(DOWN, 0.7))), t, 0.034, 0.03, col, 5)
    })
  }
  // beads up the wall corners
  if (ic === 'beads' && !D.round)
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ]) {
      const n = norm([sx, 0, sz])
      const x = sx * D.a
      const z = D.zc + sz * D.b
      for (const p of along([x, 0.06, z], [x, D.H - 0.08, z], 0.12)) dome(s, p, n, UP, 0.032, 0.026, col, 5)
    }
}

// ---- snow ----------------------------------------------------------------------------------------------------------

/** The ridge and hip lines of a pitched rect roof, for snow caps. */
function ridges(c: Ctx): [V3, V3][] {
  const { sh } = c
  const out: [V3, V3][] = []
  const top = (s: number) => {
    const poly = planePoly(sh, s)
    if (!poly) return null
    let vm = 0
    let hu = 0
    for (let i = 0; i < poly.length; i += 2) {
      vm = Math.max(vm, poly[i + 1])
      hu = Math.max(hu, Math.abs(poly[i]))
    }
    return { vm, hu, span: polySpanAt(poly, vm) ?? ([0, 0] as [number, number]) }
  }
  const P = planeAt(sh, S.roofA)
  const a = top(S.roofA)
  if (!a) return out
  if (a.span[1] - a.span[0] > 1e-3) out.push([P(a.span[0], a.vm), P(a.span[1], a.vm)])
  if (sh.roof === 'hip')
    for (const si of [S.roofA, S.roofB]) {
      const t = top(si)
      if (!t) continue
      const Q = planeAt(sh, si)
      out.push([Q(-t.hu, 0), Q(t.span[0], t.vm)])
      out.push([Q(t.hu, 0), Q(t.span[1], t.vm)])
    }
  return out
}

function icicles(c: Ctx): void {
  const { s, D } = c
  const one = (p: V3, o: V3) => {
    const l = 0.07 + c.rnd() * 0.15
    const t = norm(cross(UP, o))
    const top = madd(p, o, 0.03)
    const ring: V3[] = [madd(top, t, 0.018), madd(madd(top, t, -0.009), o, 0.016), madd(madd(top, t, -0.009), o, -0.016)]
    const tip = madd(top, DOWN, l)
    for (let i = 0; i < 3; i++) s.tri(ring[i], tip, ring[(i + 1) % 3], ICE)
  }
  for (const e of c.edges) if (e.kind === 'eave') for (const p of along(e.a, e.b, 0.2, 0.1)) one(p, e.out)
  if (c.ring) {
    const { p, o } = ringAlong(D.zc, c.ring.y, c.ring.r, c.ring.n, 0.2)
    p.forEach((q, i) => one(q, o[i]))
  }
}

/** A snow drift on the board: a low lathe mound. */
function mound(s: Soup, x: number, z: number, r: number, hh: number): void {
  const seg = 8
  const prof: [number, number][] = [
    [r, 0],
    [r * 0.7, hh * 0.65],
    [r * 0.3, hh * 0.95],
    [0, hh],
  ]
  const nn = (a: number, k: number): V3 => norm([Math.sin(a) * (1 - k * 0.3), 0.6 + k * 0.4, Math.cos(a) * (1 - k * 0.3)])
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU
    const a1 = ((i + 1) / seg) * TAU
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k]
      const [r1, y1] = prof[k + 1]
      const p = (rr: number, yy: number, a: number): V3 => [x + Math.sin(a) * rr, yy, z + Math.cos(a) * rr]
      const c0 = k === 0 ? SNOW_SHADE : SNOW
      s.triS(p(r0, y0, a0), nn(a0, k / 3), c0, p(r0, y0, a1), nn(a1, k / 3), c0, p(r1, y1, a1), nn(a1, (k + 1) / 3), SNOW)
      if (r1 > 1e-6) s.triS(p(r0, y0, a0), nn(a0, k / 3), c0, p(r1, y1, a1), nn(a1, (k + 1) / 3), SNOW, p(r1, y1, a0), nn(a0, (k + 1) / 3), SNOW)
    }
  }
}

function snow(c: Ctx): void {
  const { sh, D, s } = c
  if (sh.snow === 0) return
  const deep = sh.snow === 2
  // a rolled edge of frosting, shaded underneath
  const roll = (pts: V3[], ups: V3[], r: number) => tube(s, pts, ups, r, 5, (_, k) => (k === 2 || k === 3 ? SNOW_SHADE : SNOW))
  if (!D.round && sh.roof !== 'flat') {
    const gable = sh.roof === 'gable' || sh.roof === 'steep'
    for (let si = S.roofA; si <= S.roofD; si++) {
      const poly = planePoly(sh, si)
      if (!poly) continue
      const P = planeAt(sh, si)
      let hu = 0
      let vmax = 0
      for (let i = 0; i < poly.length; i += 2) {
        hu = Math.max(hu, Math.abs(poly[i]))
        vmax = Math.max(vmax, poly[i + 1])
      }
      if (deep) {
        const q = insetPoly(poly, 0.03)
        if (q) {
          const pts: V3[] = []
          for (let i = 0; i < q.length; i += 2) pts.push(P(q[i], q[i + 1], 0.035))
          const N = PN
          for (let i = 1; i < pts.length - 1; i++) s.triS(pts[0], N, SNOW, pts[i], N, SNOW, pts[i + 1], N, SNOW)
        }
        if (gable)
          for (const sx of [-1, 1]) {
            const a = P(sx * (hu - 0.06), 0.08, 0.035)
            const nm = PN
            roll([a, P(sx * (hu - 0.06), vmax - 0.04, 0.035)], [nm, nm], 0.06)
          }
      }
      // the rolled lip along the eave
      const span = polySpanAt(poly, 0.06)
      if (span) {
        const lift = deep ? 0.04 : 0.02
        const a = P(span[0] + 0.05, 0.06, lift)
        const nm = PN
        roll([a, P(span[1] - 0.05, 0.06, lift)], [nm, nm], deep ? 0.07 : 0.05)
      }
    }
    // the ridge cap, and the hips
    for (const [a, b] of ridges(c)) roll([madd(a, UP, 0.03), madd(b, UP, 0.03)], [UP, UP], deep ? 0.1 : 0.075)
    if (deep) icicles(c)
  } else if (sh.roof === 'flat') {
    const A = D.a + OVERHANG
    const B = D.b + OVERHANG
    const w = FLAT.wall
    const y = D.H + FLAT.slab + FLAT.parapet + 0.01
    const zc = D.zc
    const caps: [V3, V3][] = [
      [
        [-A + w / 2, y, zc + B - w / 2],
        [A - w / 2, y, zc + B - w / 2],
      ],
      [
        [-A + w / 2, y, zc - B + w / 2],
        [A - w / 2, y, zc - B + w / 2],
      ],
      [
        [A - w / 2, y, zc - B + w / 2],
        [A - w / 2, y, zc + B - w / 2],
      ],
      [
        [-A + w / 2, y, zc - B + w / 2],
        [-A + w / 2, y, zc + B - w / 2],
      ],
    ]
    for (const [a, b] of caps) roll([a, b], [UP, UP], 0.065)
    if (deep) {
      const poly = planePoly(sh, S.top)!
      const P = planeAt(sh, S.top)
      const pts: V3[] = []
      for (let i = 0; i < poly.length; i += 2) pts.push(P(poly[i], poly[i + 1], 0.06))
      for (let i = 1; i < pts.length - 1; i++) s.triS(pts[0], UP, SNOW, pts[i], UP, SNOW, pts[i + 1], UP, SNOW)
      icicles(c)
    }
  } else {
    const vmax = sh.roof === 'dome' ? D.Re * DOME_ARC : D.Re / Math.cos(D.p)
    const cone = sh.roof !== 'dome'
    if (deep) {
      roundRows(c, 32, spaced(0.04, vmax, cone ? vmax : 0.3, 3), 0.035, (k) => (k === 0 ? SNOW_SHADE : SNOW))
      icicles(c)
    } else roundRows(c, 24, spaced(vmax * 0.72, vmax, cone ? vmax : 0.2, 2), 0.03, () => SNOW)
    // the rolled lip round the eave
    const P = roundAt(c, S.roofA, c.nRoof)
    const n = c.nRoof
    const pts: V3[] = []
    const ups: V3[] = []
    for (let i = 0; i <= n; i++) {
      pts.push(P((-Math.PI + (i / n) * TAU) * D.Re, 0.07, deep ? 0.04 : 0.02))
      ups.push(PN)
    }
    roll(pts, ups, deep ? 0.07 : 0.05)
  }
  // drifts against the walls, clear of the front
  const big = deep ? 1.35 : 1
  if (!D.round) {
    for (const sx of [1, -1]) {
      mound(s, sx * (D.a + 0.1), D.zc + D.b - 0.28, 0.3 * big, 0.13 * big)
      mound(s, sx * (D.a + 0.04), D.zc - D.b - 0.04, 0.34 * big, 0.14 * big)
    }
    if (deep) {
      mound(s, 0, D.zc - D.b - 0.05, 0.5, 0.17)
      mound(s, D.a + 0.05, D.zc - 0.2, 0.45, 0.15)
      mound(s, -D.a - 0.05, D.zc - 0.5, 0.45, 0.15)
    }
  } else
    for (const ang of deep ? [1.6, 2.4, 3.14, 3.9, 4.7] : [2.1, 3.14, 4.2])
      mound(s, Math.sin(ang) * (D.a + 0.05), D.zc + Math.cos(ang) * (D.a + 0.05), 0.36 * big, 0.14 * big)
}

// ---- fairy lights --------------------------------------------------------------------------------------------------

function lights(c: Ctx): void {
  const { sh, D, s, g } = c
  if (!sh.lights) return
  const from = g.c.length
  let k = 0
  // the licorice wire dips to each bulb from the drip line between them
  const string = (pts: V3[], outs: V3[], closed: boolean) => {
    const m = pts.length
    const wire: V3[] = []
    const wo: V3[] = []
    for (let i = 0; i < m; i++) {
      const o = outs[i]
      const top = madd(madd(pts[i], DOWN, 0.07), o, 0.02)
      if (i > 0) {
        wire.push(madd(lerp3(pts[i - 1], pts[i], 0.5), o, 0.015))
        wo.push(o)
      }
      wire.push(top)
      wo.push(o)
      octa(g, madd(top, DOWN, 0.04), 0.036, lin(CANDY[BULBS[k++ % BULBS.length]]), UP, norm(cross(UP, o)), 1.3)
    }
    if (closed && m > 1) {
      wire.push(madd(lerp3(pts[m - 1], pts[0], 0.5), outs[0], 0.015), wire[0])
      wo.push(outs[0], wo[0])
    }
    for (let i = 0; i < wire.length - 1; i++) {
      const a = wire[i]
      const b = wire[i + 1]
      const x = mul(norm(cross(sub(b, a), wo[i])), 0.006)
      s.quadN(sub(a, x), sub(b, x), add(b, x), add(a, x), wo[i], LICORICE)
    }
  }
  for (const e of c.edges)
    if (e.kind === 'eave') {
      const pts = along(e.a, e.b, 0.35, 0.1)
      string(
        pts,
        pts.map(() => e.out),
        false,
      )
    }
  if (c.ring) {
    const { p, o } = ringAlong(D.zc, c.ring.y, c.ring.r, c.ring.n, 0.35)
    string(p, o, true)
  }
  g.brighten(GLOW, from)
}

// ---- crumbs --------------------------------------------------------------------------------------------------------

function crumbs(c: Ctx): void {
  const { sh, D, s, rnd } = c
  const cols = ['#fff6f8', '#ffd6e4', '#ffe7c2', '#c9f2df', '#fff6f8'].map(lin)
  const n = 6 + Math.floor(rnd() * 5)
  let placed = 0
  for (let tries = 0; tries < 60 && placed < n; tries++) {
    const x = (rnd() * 2 - 1) * (BOARD_R - 0.25)
    const z = (rnd() * 2 - 1) * (BOARD_R - 0.25)
    if (sh.board === 'round' && Math.hypot(x, z) > BOARD_R - 0.25) continue
    if (D.round ? Math.hypot(x, z - D.zc) < D.a + 0.35 : Math.abs(x) < D.a + 0.35 && Math.abs(z - D.zc) < D.b + 0.35) continue
    const r = 0.022 + rnd() * 0.02
    const a = rnd() * TAU
    octa(s, [x, r * 0.5, z], r, cols[placed % cols.length], UP, [Math.cos(a), 0, Math.sin(a)], 0.6)
    placed++
  }
}

// ---- colliders -----------------------------------------------------------------------------------------------------

/** The house's colliders in house space (gingerbread.md §4.3): its body, the board, and up to 12 tall yard pieces. */
function colliders(h: HouseBody, D: Dims): Shape[] {
  const out: Shape[] = []
  const top = D.top
  if (D.round) out.push({ kind: 'cyl', x: 0, y: top / 2, z: D.zc, r: D.a + 0.1, hh: top / 2 })
  else out.push({ kind: 'box', x: 0, y: top / 2, z: D.zc, hx: D.a + 0.1, hy: top / 2, hz: D.b + 0.1 })
  if (h.shell.board === 'round') out.push({ kind: 'cyl', x: 0, y: -BOARD_T / 2, z: 0, r: BOARD_R, hh: BOARD_T / 2 })
  else out.push({ kind: 'box', x: 0, y: -BOARD_T / 2, z: 0, hx: BOARD_R, hy: BOARD_T / 2, hz: BOARD_R })
  const tall: { x: number; z: number; h: number }[] = []
  for (const p of h.pieces) {
    const k = p[0]
    if (p[1] !== S.board || (k !== K.lollipop && k !== K.tree && k !== K.lamp && k !== K.snowman)) continue
    const ht = pieceHeight(k, p[1], p[6] ?? 0)
    if (ht >= 1) tall.push({ x: p[2] * UNIT, z: p[3] * UNIT, h: ht })
  }
  tall.sort((a, b) => b.h - a.h || a.x - b.x || a.z - b.z)
  for (const t of tall.slice(0, 12)) out.push({ kind: 'cyl', x: t.x, y: t.h / 2, z: t.z, r: 0.22, hh: t.h / 2 })
  return out
}
