/**
 * The Decorating Tent's static art (gingerbread.md §4.1, §5 "Tent and lane dressing"), POI-local:
 * - a hipped canopy in cream and bubblegum stripes on six cane poles, its scalloped valance edged in cherry;
 * - striped curtains tied back on +X and −Z (−X and +Z stay open);
 * - the work table (gingerbread planks, icing drips) with its four turntables;
 * - the pantry shelves (candy jars, cane bundles, piping bags);
 * - the gallery lectern with its open book, and the three-tier showcase cake stand;
 * - a cookie-tile floor and three sagging strings of lights.
 *
 * It all merges into one solid geometry (plain()) and one glow geometry (glowMaterial()): two draws, no shadows cast.
 * The idle stations' wall kits are a separate small geometry, drawn instanced so an occupied turntable can drop its
 * kit. Pure (three.js only), so node tests build it.
 */
import * as THREE from 'three'
import type { Shape } from '../../world/sectors/scatter'
import { caneGeo, gumdropGeo, swirlDisc } from '../../world/sectors/bakery/geo'
import { LECTERN, SHOWCASE, STATIONS, TABLE_TOP, TENT, TURNTABLE_TOP } from './plots'
import { Soup, box, cross, latheY, lerp3, lin, mixRGB, norm, octa, put, rng, shade, slab, sub, tube, type RGB, type V3 } from './mesh'

const CREAM = lin('#fff2e0')
const PINK = lin('#ffb3cf')
const CHERRY = lin('#e8344e')
const ICING = lin('#fffaf5')
const WOOD = lin('#c98a4b')
const WOOD_LIGHT = lin('#d99c5c')
const WOOD_DARK = lin('#a8672f')
const COCOA = lin('#7a4a2e')
const LICORICE = lin('#3a1f2b')
const DOUGH = lin('#f0c890')
const DOUGH_EDGE = lin('#dcab6e')
const TILE_A = lin('#f7e3c6')
const TILE_B = lin('#ecd0a6')
const PAGE = lin('#fff8ec')
const METAL = lin('#d8d6e0')
const WHITE: RGB = [1, 1, 1]
const BULBS = ['#e8344e', '#ffd23f', '#3fbf6f', '#3aa6e0', '#ff7fb0'].map(lin)
const FILLS = ['#e8344e', '#ffd23f', '#3fbf6f', '#3aa6e0', '#9b6bff', '#ff8a2a', '#ff7fb0'].map(lin)
const LIDS = [CHERRY, lin('#ffd23f'), lin('#3fbf6f'), ICING]
const GUMS = ['#e8344e', '#3fbf6f', '#ffd23f', '#9b6bff', '#ff7fb0'].map(lin)
const UP: V3 = [0, 1, 0]

// ---- the frame -----------------------------------------------------------------------------------------------------

const X0 = TENT.x0
const X1 = TENT.x1
const Z0 = TENT.z0
const Z1 = TENT.z1
const XC = (X0 + X1) / 2
const ZC = (Z0 + Z1) / 2
/** Eave and peak heights (brief §4.1). */
const EAVE = 2.5
const PEAK = 3.7
/** The canopy's overhang past the poles: the valance hangs just outside them. */
const OUT = 0.08
const EX0 = X0 - OUT
const EX1 = X1 + OUT
const EZ0 = Z0 - OUT
const EZ1 = Z1 + OUT
/** The ridge, its hips as steep as the sides. */
const HALF = (EX1 - EX0) / 2
const RZ0 = EZ0 + HALF
const RZ1 = EZ1 - HALF
/** The canopy's sag from ridge to eave, and each stripe's billow between its seams. */
const SAG = 0.06
const BILLOW = 0.035

/** The six cane poles. */
export const POLES: readonly (readonly [number, number])[] = [
  [X0, Z0],
  [X0, ZC],
  [X0, Z1],
  [X1, Z0],
  [X1, ZC],
  [X1, Z1],
]
const POLE_R = 0.065
/** The work table. */
const TX0 = 13.6
const TX1 = 14.8
const TZ0 = 13.0
const TZ1 = 20.4
const TABLE_T = 0.06
/** The pantry shelves. */
const SX0 = 17.4
const SX1 = 17.8
const SZ0 = 13.0
const SZ1 = 20.0
const SHELF_H = 1.65
const SHELVES = [0.1, 0.6, 1.1, 1.6]
const SHELF_T = 0.035
/** Where the strings of lights cross the tent: midway between the stations. */
const STRINGS = [14.85, 16.75, 18.65]

// ---- small helpers -------------------------------------------------------------------------------------------------

const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]]
const isDegenerate = (a: V3, b: V3, c: V3) => {
  const n = cross(sub(b, a), sub(c, a))
  return n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-14
}

/** A triangle drawn from both sides (cloth): its front with normals `n…`, its back the other way in `back`. */
function both(s: Soup, a: V3, na: V3, b: V3, nb: V3, c: V3, nc: V3, col: RGB, back: RGB): void {
  if (isDegenerate(a, b, c)) return
  s.triS(a, na, col, b, nb, col, c, nc, col)
  s.triS(a, neg(na), back, b, neg(nb), back, c, neg(nc), back)
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _one = new THREE.Vector3(1, 1, 1)
/** Builds into a scratch soup and appends it turned by `rot` (Euler YXZ: tilt about x first, then yaw) at `pos`. */
function placed(dst: Soup, build: (s: Soup) => void, pos: V3, rot: V3): void {
  const t = new Soup()
  build(t)
  const g = t.geometry()
  if (!g) return
  _m.compose(_v.set(pos[0], pos[1], pos[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')), _one)
  dst.addGeo(g, _m.elements, 0, null)
  g.dispose()
}

/** An icing drip on a vertical face, hanging from `at` on its top edge: `w` wide, `len` long, 3 triangles. */
function drip(s: Soup, at: V3, out: V3, along: V3, w: number, len: number, col: RGB): void {
  const p = (u: number, v: number): V3 => [at[0] + along[0] * u + out[0] * 0.004, at[1] - v, at[2] + along[2] * u + out[2] * 0.004]
  const a = p(-w / 2, 0), b = p(w / 2, 0), c = p(w * 0.38, len * 0.62), d = p(0, len), e = p(-w * 0.38, len * 0.62)
  s.triS(a, out, col, b, out, col, c, out, col)
  s.triS(a, out, col, c, out, col, d, out, col)
  s.triS(a, out, col, d, out, col, e, out, col)
}

/** Drips every ~`step` m along a straight top edge from a to b on a face facing `out`. */
function dripRow(s: Soup, a: V3, b: V3, out: V3, step: number, R: () => number, col: RGB = ICING): void {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.max(1, Math.round(L / step))
  const along: V3 = [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L]
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5 + (R() - 0.5) * 0.5) / n
    drip(s, lerp3(a, b, t), out, along, 0.032 + R() * 0.02, 0.025 + R() * 0.05, col)
  }
}

/** Drips round a vertical cylinder's top edge (radius r, height y, centre x, z). */
function dripRing(s: Soup, x: number, y: number, z: number, r: number, step: number, R: () => number, col: RGB = ICING): void {
  const n = Math.max(3, Math.round((Math.PI * 2 * r) / step))
  for (let i = 0; i < n; i++) {
    const a = ((i + (R() - 0.5) * 0.4) / n) * Math.PI * 2
    const out: V3 = [Math.sin(a), 0, Math.cos(a)]
    drip(s, [x + out[0] * r, y, z + out[2] * r], out, [out[2], 0, -out[0]], 0.034 + R() * 0.018, 0.03 + R() * 0.05, col)
  }
}

// ---- the canopy ----------------------------------------------------------------------------------------------------

/** A roof face: its eave from e0 to e1, its ridge from r0 to r1 (one point on a hip end), in n stripes. */
type Face = { e0: V3; e1: V3; r0: V3; r1: V3; n: number }
const FACES: Face[] = [
  { e0: [EX0, EAVE, EZ1], e1: [EX0, EAVE, EZ0], r0: [XC, PEAK, RZ1], r1: [XC, PEAK, RZ0], n: 16 },
  { e0: [EX0, EAVE, EZ0], e1: [EX1, EAVE, EZ0], r0: [XC, PEAK, RZ0], r1: [XC, PEAK, RZ0], n: 9 },
  { e0: [EX1, EAVE, EZ0], e1: [EX1, EAVE, EZ1], r0: [XC, PEAK, RZ0], r1: [XC, PEAK, RZ1], n: 16 },
  { e0: [EX1, EAVE, EZ1], e1: [EX0, EAVE, EZ1], r0: [XC, PEAK, RZ1], r1: [XC, PEAK, RZ1], n: 9 },
]

/** Stripe i of a face at c across it (0..1, seam to seam) and t down it (0 ridge, 1 eave). */
function canopyAt(f: Face, i: number, c: number, t: number): V3 {
  const s = (i + c) / f.n
  const p = lerp3(lerp3(f.r0, f.r1, s), lerp3(f.e0, f.e1, s), t)
  p[1] -= SAG * Math.sin(Math.PI * t) + BILLOW * Math.sin(Math.PI * c) * 4 * t * (1 - t)
  return p
}
function canopyNormal(f: Face, i: number, c: number, t: number): V3 {
  const e = 1e-3
  const n = norm(cross(sub(canopyAt(f, i, c + e, t), canopyAt(f, i, c - e, t)), sub(canopyAt(f, i, c, t + e), canopyAt(f, i, c, t - e))))
  return n[1] < 0 ? neg(n) : n
}

function canopy(s: Soup): void {
  const C = [0, 0.5, 1]
  const T = [0, 1 / 3, 2 / 3, 1]
  let g = 0
  for (const f of FACES)
    for (let i = 0; i < f.n; i++, g++) {
      const col = g % 2 ? PINK : CREAM
      const under = shade(col, 0.94)
      for (let r = 0; r < T.length - 1; r++)
        for (let k = 0; k < C.length - 1; k++) {
          const p00 = canopyAt(f, i, C[k], T[r]), p10 = canopyAt(f, i, C[k + 1], T[r])
          const p01 = canopyAt(f, i, C[k], T[r + 1]), p11 = canopyAt(f, i, C[k + 1], T[r + 1])
          const n00 = canopyNormal(f, i, C[k], T[r]), n10 = canopyNormal(f, i, C[k + 1], T[r])
          const n01 = canopyNormal(f, i, C[k], T[r + 1]), n11 = canopyNormal(f, i, C[k + 1], T[r + 1])
          both(s, p00, n00, p10, n10, p11, n11, col, under)
          both(s, p00, n00, p11, n11, p01, n01, col, under)
        }
    }
  // piped icing along the ridge and down the four hips, and a gumdrop at each end of the ridge
  const rope = (pts: V3[]) =>
    tube(
      s,
      pts.map((p) => [p[0], p[1] + 0.012, p[2]] as V3),
      pts.map(() => UP),
      0.034,
      5,
      () => ICING,
    )
  rope([
    [XC, PEAK, RZ0 - 0.04],
    [XC, PEAK, RZ1 + 0.04],
  ])
  for (const f of FACES) rope([0, 0.25, 0.5, 0.75, 1].map((t) => canopyAt(f, f.n - 1, 1, t)))
  const gum = gumdropGeo(10)
  for (const z of [RZ0, RZ1]) put(s, gum, CHERRY, [XC, PEAK - 0.03, z], [0, 0, 0], 0.36)
  gum.dispose()
}

/** The canopy's underside height over a point of the tent (on the long sides' slope). */
function canopyY(x: number): number {
  const t = Math.min(1, Math.abs(XC - x) / (XC - EX0))
  return PEAK + (EAVE - PEAK) * t - SAG * Math.sin(Math.PI * t)
}

/** The valance: scallops hanging from the eave all round, alternating stripes, edged in cherry. */
function valance(s: Soup): void {
  const K = 5
  const BAND = EAVE - 0.1
  const DEPTH = 0.17
  const EDGE = 0.03
  const corners: V3[] = [
    [EX0, 0, EZ1],
    [EX0, 0, EZ0],
    [EX1, 0, EZ0],
    [EX1, 0, EZ1],
  ]
  let g = 0
  for (let side = 0; side < 4; side++) {
    const a = corners[side], b = corners[(side + 1) % 4]
    const L = Math.hypot(b[0] - a[0], b[2] - a[2])
    const d: V3 = [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L]
    const o: V3 = [d[2], 0, -d[0]]
    const n = Math.max(1, Math.round(L / 0.48))
    const w = L / n
    const P = (u: number, y: number): V3 => [a[0] + d[0] * u, y, a[2] + d[2] * u]
    for (let j = 0; j < n; j++, g++) {
      const col = g % 2 ? PINK : CREAM
      const u0 = j * w, um = u0 + w / 2, u1 = u0 + w
      const outer: V3[] = [], inner: V3[] = []
      for (let k = 0; k <= K; k++) {
        const th = (Math.PI * k) / K
        outer.push(P(um - (w / 2) * Math.cos(th), BAND - DEPTH * Math.sin(th)))
        inner.push(P(um - (w / 2 - EDGE) * Math.cos(th), BAND - (DEPTH - EDGE) * Math.sin(th)))
      }
      const top = P(um, EAVE)
      const rim = [P(u0, EAVE), outer[0], ...inner, outer[K], P(u1, EAVE)]
      for (let k = 0; k < rim.length - 1; k++) both(s, top, o, rim[k], o, rim[k + 1], o, col, shade(col, 0.92))
      for (let k = 0; k < K; k++) {
        both(s, inner[k], o, outer[k], o, outer[k + 1], o, CHERRY, shade(CHERRY, 0.9))
        both(s, inner[k], o, outer[k + 1], o, inner[k + 1], o, CHERRY, shade(CHERRY, 0.9))
      }
    }
  }
}

function poles(s: Soup): void {
  const pole = caneGeo({ h: EAVE + 0.02, k: 0, r: POLE_R, along: 36, radial: 6, hook: false, pitch: 0.62, band: 0.45 })
  for (const [x, z] of POLES) put(s, pole, null, [x, 0, z])
  pole.dispose()
}

/** Rows of a tied-back curtain half: height, width along the side, fold depth. */
const CURTAIN_ROWS: [number, number, number][] = [
  [EAVE - 0.05, 1.0, 0.07],
  [1.85, 0.6, 0.08],
  [1.2, 0.16, 0.04],
  [0.62, 0.26, 0.06],
  [0.03, 0.34, 0.075],
]
/** A curtain half hung inside the pole at (px, pz), running `along` the side, gathered and tied at 1.2 m. */
function curtain(s: Soup, px: number, pz: number, along: V3, inward: V3, g0: number): void {
  const SUB = 8
  const STRIPES = 4
  const base: V3 = [px + inward[0] * 0.1, 0, pz + inward[2] * 0.1]
  const grid: V3[][] = CURTAIN_ROWS.map(([y, w, A]) => {
    const row: V3[] = []
    for (let k = 0; k <= SUB; k++) {
      const f = k / SUB
      const off = A * Math.sin(Math.PI * f * STRIPES)
      const u = 0.2 + f * w
      row.push([base[0] + along[0] * u + inward[0] * off, y, base[2] + along[2] * u + inward[2] * off])
    }
    return row
  })
  const R = grid.length
  const nrm = (r: number, k: number): V3 => {
    const ts = sub(grid[r][Math.min(SUB, k + 1)], grid[r][Math.max(0, k - 1)])
    const tt = sub(grid[Math.min(R - 1, r + 1)][k], grid[Math.max(0, r - 1)][k])
    const n = norm(cross(ts, tt))
    // the front faces out of the tent
    return n[0] * inward[0] + n[2] * inward[2] > 0 ? neg(n) : n
  }
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < SUB; k++) {
      const col = (g0 + Math.floor(k / 2)) % 2 ? PINK : CREAM
      const back = shade(col, 0.92)
      const a = grid[r][k], b = grid[r][k + 1], c = grid[r + 1][k + 1], d = grid[r + 1][k]
      both(s, a, nrm(r, k), b, nrm(r, k + 1), c, nrm(r + 1, k + 1), col, back)
      both(s, a, nrm(r, k), c, nrm(r + 1, k + 1), d, nrm(r + 1, k), col, back)
    }
  // the tie
  const [ty, tw] = CURTAIN_ROWS[2]
  const cu = 0.2 + tw / 2
  const cx = base[0] + along[0] * cu, cz = base[2] + along[2] * cu
  const ring: V3[] = []
  for (let k = 0; k <= 8; k++) {
    const a = (k / 8) * Math.PI * 2
    ring.push([cx + Math.cos(a) * 0.12, ty, cz + Math.sin(a) * 0.12])
  }
  tube(
    s,
    ring,
    ring.map(() => UP),
    0.022,
    3,
    () => CHERRY,
    true,
  )
}

function curtains(s: Soup): void {
  const IN_X: V3 = [-1, 0, 0]
  const IN_Z: V3 = [0, 0, 1]
  curtain(s, X1, Z0, [0, 0, 1], IN_X, 0)
  curtain(s, X1, ZC, [0, 0, -1], IN_X, 1)
  curtain(s, X1, ZC, [0, 0, 1], IN_X, 0)
  curtain(s, X1, Z1, [0, 0, -1], IN_X, 1)
  curtain(s, X0, Z0, [1, 0, 0], IN_Z, 0)
  curtain(s, X1, Z0, [-1, 0, 0], IN_Z, 1)
}

// ---- the floor, the table and the turntables ------------------------------------------------------------------------

function floor(s: Soup): void {
  const fx0 = X0 + 0.05, fx1 = X1 - 0.05, fz0 = Z0 + 0.05, fz1 = Z1 - 0.05, y = 0.02
  const nx = 8, nz = 14
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const xa = fx0 + ((fx1 - fx0) * i) / nx, xb = fx0 + ((fx1 - fx0) * (i + 1)) / nx
      const za = fz0 + ((fz1 - fz0) * j) / nz, zb = fz0 + ((fz1 - fz0) * (j + 1)) / nz
      s.quadN([xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb], UP, (i + j) % 2 ? TILE_A : TILE_B)
    }
  const edge = shade(TILE_B, 0.82)
  s.quadN([fx0, 0, fz0], [fx0, 0, fz1], [fx0, y, fz1], [fx0, y, fz0], [-1, 0, 0], edge)
  s.quadN([fx1, 0, fz1], [fx1, 0, fz0], [fx1, y, fz0], [fx1, y, fz1], [1, 0, 0], edge)
  s.quadN([fx1, 0, fz0], [fx0, 0, fz0], [fx0, y, fz0], [fx1, y, fz0], [0, 0, -1], edge)
  s.quadN([fx0, 0, fz1], [fx1, 0, fz1], [fx1, y, fz1], [fx0, y, fz1], [0, 0, 1], edge)
}

function table(s: Soup, R: () => number): void {
  const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1]
  const top = TABLE_TOP
  const zm = (TZ0 + TZ1) / 2, hz = (TZ1 - TZ0) / 2
  // four planks along z
  const pw = (TX1 - TX0) / 4
  for (let i = 0; i < 4; i++) {
    const col = mixRGB(WOOD, WOOD_LIGHT, R())
    box(s, [TX0 + pw * (i + 0.5), top - TABLE_T / 2, zm], X, UP, Z, pw / 2 - 0.004, TABLE_T / 2, hz, col, '-y', shade(col, 0.82))
  }
  // aprons and legs
  for (const x of [TX0 + 0.05, TX1 - 0.05]) box(s, [x, top - TABLE_T - 0.05, zm], X, UP, Z, 0.02, 0.05, hz - 0.06, WOOD_DARK, '+y-y')
  const legH = top - TABLE_T
  for (const x of [TX0 + 0.09, TX1 - 0.09]) for (const z of [TZ0 + 0.12, zm, TZ1 - 0.12]) box(s, [x, legH / 2, z], X, UP, Z, 0.04, legH / 2, 0.04, WOOD_DARK, '+y-y')
  // icing over the edges, dripping down the sides
  box(s, [TX0, top - 0.004, zm], X, UP, Z, 0.018, 0.012, hz + 0.018, ICING, '-y')
  box(s, [TX1, top - 0.004, zm], X, UP, Z, 0.018, 0.012, hz + 0.018, ICING, '-y')
  box(s, [(TX0 + TX1) / 2, top - 0.004, TZ0], X, UP, Z, (TX1 - TX0) / 2, 0.012, 0.018, ICING, '-y')
  box(s, [(TX0 + TX1) / 2, top - 0.004, TZ1], X, UP, Z, (TX1 - TX0) / 2, 0.012, 0.018, ICING, '-y')
  const y = top - 0.016
  dripRow(s, [TX0 + 0.004, y, TZ0], [TX0 + 0.004, y, TZ1], [-1, 0, 0], 0.15, R)
  dripRow(s, [TX1 - 0.004, y, TZ1], [TX1 - 0.004, y, TZ0], [1, 0, 0], 0.15, R)
  dripRow(s, [TX1, y, TZ0], [TX0, y, TZ0], [0, 0, -1], 0.15, R)
  dripRow(s, [TX0, y, TZ1], [TX1, y, TZ1], [0, 0, 1], 0.15, R)
}

function turntables(s: Soup): void {
  const disc = swirlDisc(0.33, 0.03, 18, 2, ['#e8344e', '#fffaf5'], 4, 0.5)
  const foot = shade(ICING, 0.95)
  for (const st of STATIONS) {
    latheY(
      s,
      [
        [0.15, 0],
        [0.15, 0.015],
        [0.07, 0.028],
        [0.05, TURNTABLE_TOP - TABLE_TOP - 0.03],
      ],
      10,
      () => foot,
      [st.x, TABLE_TOP, st.z],
    )
    put(s, disc, null, [st.x, TURNTABLE_TOP - 0.015, st.z], [-Math.PI / 2, 0, 0])
  }
  disc.dispose()
}

// ---- the pantry ----------------------------------------------------------------------------------------------------

/** A candy jar: tinted glass with one bright facet toward the aisle, and a coloured lid. */
function jar(s: Soup, x: number, y: number, z: number, k: number, fill: RGB, lid: RGB): void {
  const glass = mixRGB(fill, WHITE, 0.3), hi = mixRGB(fill, WHITE, 0.78)
  latheY(
    s,
    (
      [
        [0.08, 0],
        [0.09, 0.025],
        [0.09, 0.19],
        [0.068, 0.225],
        [0.072, 0.23],
        [0.072, 0.265],
        [0, 0.275],
      ] as [number, number][]
    ).map(([r, h]) => [r * k, h * k] as [number, number]),
    8,
    (yy, a) => (yy >= 0.229 * k ? lid : a > 4.0 && a < 4.6 ? hi : glass),
    [x, y, z],
  )
}

/** A crock of small canes. */
function caneCrock(s: Soup, x: number, y: number, z: number, red: string, R: () => number): void {
  latheY(
    s,
    [
      [0.065, 0],
      [0.078, 0.12],
      [0.068, 0.126],
      [0.058, 0.03],
      [0, 0.03],
    ],
    8,
    () => lin('#3aa6e0'),
    [x, y, z],
  )
  const cane = caneGeo({ h: 0.3, k: 0.04, r: 0.012, along: 9, radial: 4, red })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    put(s, cane, null, [x + Math.sin(a) * 0.025, y + 0.03, z + Math.cos(a) * 0.025], [(R() - 0.5) * 0.25, a + 1.2, (R() - 0.5) * 0.25])
  }
  cane.dispose()
}

/** A cup of piping bags, tips down. */
function bagCup(s: Soup, x: number, y: number, z: number): void {
  latheY(
    s,
    [
      [0.05, 0],
      [0.06, 0.09],
      [0.052, 0.094],
      [0.044, 0.02],
      [0, 0.02],
    ],
    8,
    () => lin('#ffd23f'),
    [x, y, z],
  )
  const tops = ['#ff7fb0', '#3fbf6f', '#fffaf5', '#9b6bff'].map(lin)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    placed(
      s,
      (t) =>
        latheY(
          t,
          [
            [0.004, 0],
            [0.034, 0.14],
            [0.03, 0.17],
            [0.01, 0.185],
          ],
          6,
          (yy) => (yy < 0.02 ? METAL : yy > 0.139 ? tops[i] : ICING),
        ),
      [x + Math.sin(a) * 0.02, y + 0.02, z + Math.cos(a) * 0.02],
      [0.18, a, 0],
    )
  }
}

function pantry(s: Soup, R: () => number): void {
  const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1]
  const xm = (SX0 + SX1) / 2, hx = (SX1 - SX0) / 2
  const zm = (SZ0 + SZ1) / 2, hz = (SZ1 - SZ0) / 2
  for (let i = 0; i <= 4; i++) box(s, [xm, SHELF_H / 2, SZ0 + ((SZ1 - SZ0) * i) / 4], X, UP, Z, hx, SHELF_H / 2, 0.025, WOOD_DARK, '-y')
  SHELVES.forEach((y, i) => box(s, [xm, y, zm], X, UP, Z, hx, SHELF_T / 2, hz, i % 2 ? WOOD : WOOD_LIGHT, i === 0 ? '-y' : ''))
  // the back, both faces
  const bx = SX1 - 0.005
  s.quadN([bx, SHELVES[0], SZ1], [bx, SHELVES[0], SZ0], [bx, SHELF_H - 0.05, SZ0], [bx, SHELF_H - 0.05, SZ1], [-1, 0, 0], WOOD_DARK)
  s.quadN([bx, SHELVES[0], SZ0], [bx, SHELVES[0], SZ1], [bx, SHELF_H - 0.05, SZ1], [bx, SHELF_H - 0.05, SZ0], [1, 0, 0], WOOD)
  // icing drips off the top shelf's front edge
  const yTop = SHELVES[3] + SHELF_T / 2
  dripRow(s, [SX0, yTop, SZ1], [SX0, yTop, SZ0], [-1, 0, 0], 0.17, R)

  const top = (i: number) => SHELVES[i] + SHELF_T / 2
  let n = 0
  const j = (z: number, i: number, k: number) => {
    jar(s, xm, top(i), z, k, FILLS[n % FILLS.length], LIDS[n % LIDS.length])
    n++
  }
  // eye level: a row of jars
  for (const [z, k] of [
    [13.35, 1],
    [13.95, 0.8],
    [14.5, 1.15],
    [15.35, 0.9],
    [16.0, 1.05],
    [17.1, 0.85],
    [17.75, 1.15],
    [18.95, 0.9],
    [19.6, 1],
  ] as [number, number][])
    j(z, 2, k)
  // the lower shelf: canes, piping bags and big jars
  caneCrock(s, xm, top(1), 13.6, '#e8344e', R)
  caneCrock(s, xm, top(1), 19.35, '#3fbf6f', R)
  bagCup(s, xm, top(1), 16.15)
  for (const z of [14.6, 15.35, 17.2, 18.25]) j(z, 1, 1.2)
  // the top: small jars and boxes; the bottom: big jars and sacks
  for (const z of [14.7, 17.4]) j(z, 3, 0.75)
  j(14.3, 0, 1.5)
  j(18.7, 0, 1.5)
  const boxes: [number, number, number, string][] = [
    [3, 13.55, 0.1, '#ffb3cf'],
    [3, 16.0, 0.12, '#b8f0d8'],
    [3, 18.85, 0.09, '#ffe9a6'],
    [0, 15.7, 0.16, '#f3e6d0'],
    [0, 16.9, 0.13, '#e9d6bb'],
  ]
  for (const [i, z, h, c] of boxes) {
    const col = lin(c)
    box(s, [xm, top(i) + h, z], X, UP, Z, 0.13, h, 0.16, col, '-y', shade(col, 0.86))
  }
}

// ---- the lectern and the showcase ----------------------------------------------------------------------------------

function lectern(s: Soup): void {
  const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1]
  const { x, z } = LECTERN
  box(s, [x, 0.03, z], X, UP, Z, 0.22, 0.03, 0.28, WOOD_DARK, '-y')
  const post = caneGeo({ h: 1.0, k: 0, r: 0.05, along: 18, radial: 6, hook: false, pitch: 0.4 })
  put(s, post, null, [x + 0.04, 0.06, z])
  post.dispose()
  // the desk, sloping down toward the reader on −X
  const a = 0.38
  const dx: V3 = [Math.cos(a), Math.sin(a), 0], dy: V3 = [-Math.sin(a), Math.cos(a), 0]
  const c: V3 = [x + 0.03, 1.1, z]
  box(s, c, dx, dy, Z, 0.24, 0.025, 0.34, WOOD, '', WOOD_DARK)
  const at = (u: number, v: number, w: number): V3 => [c[0] + dx[0] * u + dy[0] * v, c[1] + dx[1] * u + dy[1] * v, c[2] + w]
  box(s, at(-0.25, 0.035, 0), dx, dy, Z, 0.012, 0.022, 0.34, ICING)
  // the open book: a cherry cover, two pages, lines of piped writing
  box(s, at(0.01, 0.033, 0), dx, dy, Z, 0.21, 0.008, 0.31, CHERRY)
  for (const w of [-0.152, 0.152]) {
    box(s, at(0.01, 0.059, w), dx, dy, Z, 0.2, 0.018, 0.145, PAGE, '-y', shade(PAGE, 0.9))
    for (let i = 0; i < 5; i++) {
      const u = -0.13 + i * 0.055
      const p0 = at(u, 0.078, w - 0.11), p1 = at(u, 0.078, w + 0.11), p2 = at(u + 0.008, 0.078, w + 0.11), p3 = at(u + 0.008, 0.078, w - 0.11)
      s.quadN(p0, p1, p2, p3, dy, COCOA)
    }
  }
}

function showcaseStand(s: Soup, R: () => number): void {
  const { x, z, top } = SHOWCASE
  const band = (y: number) => (y < 0.295 ? PINK : y < 0.325 ? ICING : y < 0.605 ? CREAM : y < 0.635 ? ICING : y < 0.915 ? PINK : ICING)
  latheY(
    s,
    [
      [0.6, 0],
      [0.6, 0.29],
      [0.6, 0.3],
      [0.5, 0.32],
      [0.5, 0.33],
      [0.5, 0.6],
      [0.5, 0.61],
      [0.42, 0.63],
      [0.42, 0.64],
      [0.42, 0.91],
      [0.42, 0.92],
      [0.42, top],
      [0, top],
    ],
    20,
    (y) => band(y),
    [x, 0, z],
  )
  dripRing(s, x, 0.3, z, 0.6, 0.13, R)
  dripRing(s, x, 0.61, z, 0.5, 0.13, R)
  dripRing(s, x, top - 0.02, z, 0.42, 0.13, R)
  // cherries round the bottom ledge
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3
    octa(s, [x + Math.sin(a) * 0.555, 0.335, z + Math.cos(a) * 0.555], 0.032, CHERRY)
  }
}

// ---- the lights ----------------------------------------------------------------------------------------------------

function lights(s: Soup, glow: Soup): void {
  const N = 16
  const xa = X0 + 0.18, xb = X1 - 0.18
  const ya = canopyY(xa) - 0.03
  const SAG_L = 0.3
  let k = 0
  for (const z of STRINGS) {
    const at = (i: number): V3 => {
      const f = i / N
      return [xa + (xb - xa) * f, ya - SAG_L * (1 - (2 * f - 1) ** 2), z]
    }
    const pts: V3[] = []
    for (let i = 0; i <= N; i++) pts.push(at(i))
    tube(
      s,
      pts,
      pts.map(() => UP),
      0.008,
      3,
      () => LICORICE,
      true,
    )
    for (let i = 0; i < N; i++, k++) {
      const p = at(i + 0.5)
      octa(glow, [p[0], p[1] - 0.04, p[2]], 0.032, BULBS[k % BULBS.length], UP, [1, 0, 0], 1.35)
    }
  }
}

// ---- colliders and the whole tent ----------------------------------------------------------------------------------

/** §4.3: six pole cylinders, a table box, a shelf box, a lectern box, the stand cylinder (POI-local). */
export function tentColliders(): Shape[] {
  const out: Shape[] = POLES.map(([x, z]): Shape => ({ kind: 'cyl', x, y: EAVE / 2, z, r: POLE_R + 0.03, hh: EAVE / 2 }))
  out.push({ kind: 'box', x: (TX0 + TX1) / 2, y: TABLE_TOP / 2, z: (TZ0 + TZ1) / 2, hx: (TX1 - TX0) / 2, hy: TABLE_TOP / 2, hz: (TZ1 - TZ0) / 2 })
  out.push({ kind: 'box', x: (SX0 + SX1) / 2, y: SHELF_H / 2, z: (SZ0 + SZ1) / 2, hx: (SX1 - SX0) / 2, hy: SHELF_H / 2, hz: (SZ1 - SZ0) / 2 })
  out.push({ kind: 'box', x: LECTERN.x, y: 0.62, z: LECTERN.z, hx: 0.24, hy: 0.62, hz: 0.34 })
  out.push({ kind: 'cyl', x: SHOWCASE.x, y: SHOWCASE.top / 2, z: SHOWCASE.z, r: 0.6, hh: SHOWCASE.top / 2 })
  return out
}

export interface TentArt {
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry
}

/** The tent's static art in POI-local metres (y 0 = the ground, which is level under the tent). */
export function buildTent(): TentArt {
  const s = new Soup()
  const glow = new Soup()
  const R = rng(0x7e47)
  floor(s)
  canopy(s)
  valance(s)
  poles(s)
  curtains(s)
  table(s, R)
  turntables(s)
  pantry(s, R)
  lectern(s)
  showcaseStand(s, R)
  lights(s, glow)
  glow.brighten(2.2)
  return { solid: s.geometry()!, glow: glow.geometry()! }
}

// ---- the wall kit --------------------------------------------------------------------------------------------------

/**
 * An idle station's wall kit (brief §4.1): a pile of unbaked panels, a gable panel, a bowl of gumdrops and a piping
 * bag, laid on the turntable. Centred on it, y 0 = its top. Drawn instanced, one per idle station.
 */
export function buildWallKit(): THREE.BufferGeometry {
  const s = new Soup()
  const T = 0.012
  const rect: [number, number][] = [
    [-0.105, -0.065],
    [0.105, -0.065],
    [0.105, 0.065],
    [-0.105, 0.065],
  ]
  const gable: [number, number][] = [
    [-0.09, -0.07],
    [0.09, -0.07],
    [0.09, 0.03],
    [0, 0.09],
    [-0.09, 0.03],
  ]
  const lay = (pts: [number, number][], x: number, y: number, z: number, yaw: number, col: RGB) =>
    placed(s, (t) => slab(t, pts, 0, T, col, DOUGH_EDGE), [x, y, z], [-Math.PI / 2, yaw, 0])
  lay(rect, -0.08, 0, -0.06, 0.05, DOUGH)
  lay(rect, -0.075, T, -0.065, 0.17, mixRGB(DOUGH, DOUGH_EDGE, 0.25))
  lay(rect, -0.085, 2 * T, -0.055, -0.1, DOUGH)
  lay(gable, 0.145, 0, -0.15, 0.3, DOUGH)
  // a bowl of gumdrops
  const bx = 0.1, bz = 0.16
  latheY(
    s,
    [
      [0.035, 0],
      [0.075, 0.035],
      [0.07, 0.04],
      [0.032, 0.008],
      [0, 0.008],
    ],
    10,
    () => lin('#9fe6c4'),
    [bx, 0, bz],
  )
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const r = i === 0 ? 0 : 0.034
    latheY(
      s,
      [
        [0.022, 0],
        [0.02, 0.015],
        [0.012, 0.025],
        [0, 0.028],
      ],
      6,
      () => GUMS[i],
      [bx + Math.sin(a) * r, i === 0 ? 0.03 : 0.018, bz + Math.cos(a) * r],
    )
  }
  // a piping bag lying on its side
  placed(
    s,
    (t) =>
      latheY(
        t,
        [
          [0.003, 0],
          [0.03, 0.11],
          [0.026, 0.15],
          [0.01, 0.16],
        ],
        6,
        (yy) => (yy < 0.02 ? METAL : yy > 0.109 ? PINK : ICING),
      ),
    [-0.22, 0.028, 0.15],
    [0, 0, -Math.PI / 2],
  )
  return s.geometry()!
}
