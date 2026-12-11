/**
 * The pieces' templates (gingerbread.md §5 "Pieces", §9.2): every kind at two detail levels, LOD0 within 45 m and
 * LOD1 at about a third of the triangles, built once from the bakery's candy helpers. The player's colour goes on
 * accent vertices (g = 0, b > 0; mesh.ts), which an instanced mesh paints with its instance colour and a merged shell
 * paints at build time.
 *
 * Template frames follow surfaces.ts: a flush piece lies in its local XY plane, centred on its anchor, standing out
 * along +Z, its up along +Y; an opening's origin is its bottom centre; an upright piece stands along +Y from its
 * anchor and faces +Z. Sizes are at scale 1 (format.ts FOOT and HEIGHT); pieceMatrix applies a size's scale.
 *
 * Lines (piping and licorice) have no template: `buildLine` lays their beads or rope along the surface.
 */
import * as THREE from 'three'
import { caneGeo, gumdropGeo, swirlDisc } from '../../world/sectors/bakery/geo'
import { CANDY, K, LINE_R, isUpright, type PieceV1, type ShellV1 } from './format'
import { frameAt, lineSamples, newFrame } from './surfaces'
import { ACCENT, Soup, accent, box, dome, latheY, lin, madd, mixRGB, norm, octa, put, rng, shade, slab, strip, tube, type RGB, type V3 } from './mesh'

export interface PieceGeo {
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry | null
}

/**
 * Which template a piece draws with: kind × 8 + an opening's or chimney's style. A cane or friend lying on a wall uses
 * its standing template, scaled and moved by `templatePre`, so each kind outside the fixtures is one instanced draw.
 */
export function templateKey(k: number, _s: number, extra: number): number {
  if (k === K.door) return k * 8 + Math.max(0, Math.min(2, extra))
  if (k === K.window) return k * 8 + Math.max(0, Math.min(3, extra))
  if (k === K.chimney) return k * 8 + Math.max(0, Math.min(2, extra))
  return k * 8
}
export const keyKind = (key: number) => key >> 3

/** Scale s, then move by (x, y, z): a column-major 4×4. */
const scaleMove = (sc: number, x: number, y: number, z: number): readonly number[] => [sc, 0, 0, 0, 0, sc, 0, 0, 0, 0, sc, 0, x, y, z, 1]
/** A flat cane: the standing one at 0.7, centred on its anchor, its back on the surface. */
const FLUSH_CANE = scaleMove(0.7, -0.07, -0.29, 0.028)
/** A flat friend: the standing one at 0.44 m tall, centred on its anchor, its back on the surface. */
const FLUSH_FRIEND = (() => {
  const sc = 0.44 / 0.62
  return scaleMove(sc, 0, -0.31 * sc, 0.025 * sc)
})()

/** The transform between a piece's frame (pieceMatrix) and its template, or null for none. */
export function templatePre(k: number, s: number): readonly number[] | null {
  if (k === K.cane && !isUpright(k, s)) return FLUSH_CANE
  if (k === K.friend && !isUpright(k, s)) return FLUSH_FRIEND
  return null
}

/** Doors, windows and chimneys: merged into lane shells; drawn instanced only where a shell leaves them out. */
export const isFixture = (k: number) => k === K.door || k === K.window || k === K.chimney
export const isLineKind = (k: number) => k === K.piping || k === K.licorice

/** Glossy candy, or matte baked things and frosting (sectors/bakery/mats.ts candy() or plain()). */
export function pieceFinish(k: number): 'candy' | 'plain' {
  switch (k) {
    case K.gumdrop:
    case K.peppermint:
    case K.cane:
    case K.lollipop:
    case K.sprinkles:
    case K.hearts:
    case K.buttons:
    case K.lamp:
      return 'candy'
    default:
      return 'plain'
  }
}

/** The colour an instance takes from its piece's palette index (a drift's colour only tints its frosting). */
export function pieceTint(k: number, color: number): RGB {
  const c = lin(CANDY[color] ?? CANDY[0])
  return k === K.drift ? mixRGB(c, lin('#fff6f8'), 0.72) : c
}

/** A chimney's top above its anchor (scale 1): where its smoke starts. */
export const CHIMNEY_TOP = 0.95

const WHITE = lin('#fffaf5')
const ICING = lin('#fff6f8')
const COOKIE = lin('#c8803e')
const COOKIE_SIDE = lin('#a3602b')
const CHOC = lin('#6b3a24')
const CHOC_DARK = lin('#4a2617')
const LICORICE = lin('#2a1d22')
const GREEN = lin('#2fb36a')
const LEMON = lin('#ffd23f')
const CHERRY = lin('#e8344e')
const CARROT = lin('#ff8a2a')
const PANE = lin('#ffcf8a')
const BULB = lin('#ffd9a0')
const GLOW = 2.2
const SPRINKLES = ['#ff5c8a', '#ffd23f', '#5cc8ff', '#7be07b', '#b98cff', '#ff9d3f', '#fffaf5'].map(lin)

// ---- helpers -------------------------------------------------------------------------------------------------------

/** A disc facing +z (centre cx, cy), extruded from z0 to z1, `seg` round. */
function discZ(s: Soup, cx: number, cy: number, r: number, z0: number, z1: number, seg: number, front: RGB, side: RGB = front): void {
  const pts: [number, number][] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  slab(s, pts, z0, z1, front, side)
}

/** A teardrop of icing hanging from `at`: 4 triangles. */
function drop(s: Soup, at: V3, r: number, l: number, col: RGB): void {
  const ring: V3[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    ring.push([at[0] + Math.cos(a) * r, at[1] - l * 0.35, at[2] + Math.sin(a) * r])
  }
  const tip: V3 = [at[0], at[1] - l, at[2]]
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4]
    const na = norm([a[0] - at[0], -0.4, a[2] - at[2]]), nb = norm([b[0] - at[0], -0.4, b[2] - at[2]])
    s.triS(a, na, col, tip, [0, -1, 0], col, b, nb, col)
    s.triS(at, [0, 1, 0], col, a, na, col, b, nb, col)
  }
}

// ---- kinds ---------------------------------------------------------------------------------------------------------

/** Outline of an opening by style, bottom centre at the origin: x across, y up. */
function openingOutline(kind: 'arch' | 'rect' | 'round' | 'circle' | 'rounded', w: number, h: number, seg: number): [number, number][] {
  const hw = w / 2
  const pts: [number, number][] = []
  if (kind === 'rect') return [[-hw, 0], [hw, 0], [hw, h], [-hw, h]]
  if (kind === 'circle') {
    for (let i = 0; i < seg * 2; i++) {
      const a = -Math.PI / 2 + (i / (seg * 2)) * Math.PI * 2
      pts.push([Math.cos(a) * hw, h / 2 + Math.sin(a) * (h / 2)])
    }
    return pts
  }
  if (kind === 'rounded') {
    const r = Math.min(hw * 0.7, 0.35)
    pts.push([-hw, 0], [hw, 0])
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * (Math.PI / 2)
      pts.push([hw - r + Math.cos(a) * r, h - r + Math.sin(a) * r])
    }
    for (let i = 0; i <= seg; i++) {
      const a = Math.PI / 2 + (i / seg) * (Math.PI / 2)
      pts.push([-hw + r + Math.cos(a) * r, h - r + Math.sin(a) * r])
    }
    return pts
  }
  // arch: straight sides, a semicircle on top
  const yc = h - hw
  pts.push([-hw, 0], [hw, 0])
  for (let i = 0; i <= seg * 2; i++) {
    const a = (i / (seg * 2)) * Math.PI
    pts.push([Math.cos(a) * hw, yc + Math.sin(a) * hw])
  }
  return pts
}

/** Insets an outline toward its centroid by d (outlines here are convex, so this is close enough). */
function shrink(pts: [number, number][], d: number): [number, number][] {
  let cx = 0, cy = 0
  for (const [x, y] of pts) {
    cx += x
    cy += y
  }
  cx /= pts.length
  cy /= pts.length
  // per-vertex: move along the bisector of the two edge normals
  const n = pts.length
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n], c = pts[i], q = pts[(i + 1) % n]
    const e0 = norm([c[0] - p[0], c[1] - p[1], 0]), e1 = norm([q[0] - c[0], q[1] - c[1], 0])
    const n0: [number, number] = [-e0[1], e0[0]], n1: [number, number] = [-e1[1], e1[0]]
    let bx = n0[0] + n1[0], by = n0[1] + n1[1]
    const bl = Math.hypot(bx, by)
    if (bl < 1e-6) {
      bx = cx - c[0]
      by = cy - c[1]
      const l = Math.hypot(bx, by) || 1
      out.push([c[0] + (bx / l) * d, c[1] + (by / l) * d])
      continue
    }
    bx /= bl
    by /= bl
    const cosHalf = Math.max(0.35, bx * n0[0] + by * n0[1])
    out.push([c[0] + (bx * d) / cosHalf, c[1] + (by * d) / cosHalf])
  }
  return out
}

/** A frame ring between an outline and its inset, front at zf, back at zb (outer sides) and zp (the inner reveal). */
function frameRing(s: Soup, outer: [number, number][], inner: [number, number][], zb: number, zp: number, zf: number, col: RGB, side: RGB): void {
  const n = outer.length
  const F: V3 = [0, 0, 1]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const o0 = outer[i], o1 = outer[j], i0 = inner[i], i1 = inner[j]
    s.quadN([o0[0], o0[1], zf], [o1[0], o1[1], zf], [i1[0], i1[1], zf], [i0[0], i0[1], zf], F, col)
    const on = norm([o1[1] - o0[1], -(o1[0] - o0[0]), 0])
    s.quadN([o0[0], o0[1], zb], [o1[0], o1[1], zb], [o1[0], o1[1], zf], [o0[0], o0[1], zf], on, side)
    const inn = norm([-(i1[1] - i0[1]), i1[0] - i0[0], 0])
    s.quadN([i1[0], i1[1], zp], [i0[0], i0[1], zp], [i0[0], i0[1], zf], [i1[0], i1[1], zf], inn, side)
  }
}

function door(variant: number, lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const w = 1.0, h = 1.9, seg = lod ? 3 : 6
  const style = variant === 0 ? 'arch' : variant === 2 ? 'rounded' : 'rect'
  const outer = openingOutline(style, w, h, seg)
  const inner = shrink(outer, 0.08).map(([x, y]) => [x, Math.max(0, y)] as [number, number])
  // the accent frame reaches back 0.12 so a round wall's curve never opens a gap behind it
  frameRing(s, outer, inner, -0.12, 0.01, 0.06, ACCENT, accent(0.78))
  // chocolate planks: the panel, then grooves
  slab(s, inner, -0.05, 0.035, CHOC, CHOC_DARK)
  if (!lod) {
    const top = (x: number) => {
      let best = 0
      for (let i = 0; i < inner.length; i++) {
        const a = inner[i], b = inner[(i + 1) % inner.length]
        if ((a[0] - x) * (b[0] - x) > 0 || Math.abs(b[0] - a[0]) < 1e-9) continue
        best = Math.max(best, a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]))
      }
      return best
    }
    for (const x of [-0.21, 0, 0.21]) {
      const y1 = top(x) - 0.04
      if (y1 > 0.1) strip(s, [x, 0.04, 0.035], [x, y1, 0.035], [0, 0, 1], 0.014, 0.004, CHOC_DARK, true)
    }
    if (variant === 1) strip(s, [-0.3, 0.55, 0.035], [0.3, 1.2, 0.035], [0, 0, 1], 0.06, 0.012, shade(CHOC, 1.15), false, CHOC_DARK)
  }
  if (variant === 2) {
    // a round porthole of warm glow
    const g = new Soup()
    discZ(g, 0, 1.45, 0.13, 0.03, 0.045, lod ? 8 : 14, PANE)
    g.brighten(GLOW)
    frameRingCircle(s, 0, 1.45, 0.13, 0.17, lod ? 8 : 14)
    // the knob
    dome(s, [0.33, 0.95, 0.035], [0, 0, 1], [1, 0, 0], 0.045, 0.06, LEMON, lod ? 5 : 8)
    return { solid: s.geometry()!, glow: g.geometry() }
  }
  dome(s, [0.33, 0.95, 0.035], [0, 0, 1], [1, 0, 0], 0.045, 0.06, LEMON, lod ? 5 : 8)
  return { solid: s.geometry()!, glow: null }
}

function frameRingCircle(s: Soup, cx: number, cy: number, r0: number, r1: number, seg: number): void {
  const outer: [number, number][] = [], inner: [number, number][] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2
    outer.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1])
    inner.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0])
  }
  frameRing(s, outer, inner, 0.02, 0.03, 0.06, ACCENT, accent(0.78))
}

function windowPiece(variant: number, lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const g = new Soup()
  const seg = lod ? 3 : 6
  const [w, h] = variant === 1 ? [0.7, 1.0] : variant === 3 ? [1.1, 0.9] : [0.7, 0.7]
  const style = variant === 1 ? 'arch' : variant === 2 ? 'circle' : 'rect'
  const outer = openingOutline(style, w, h, seg)
  const fw = 0.06
  const inner = shrink(outer, fw)
  const front = variant === 3 ? 0.2 : 0.05
  // frame (accent), deep enough to meet a curved wall
  frameRing(s, outer, inner, -0.15, front - 0.03, front, ACCENT, accent(0.78))
  // the warm pane, inset behind the frame
  const pane = new Soup()
  slab(pane, inner, front - 0.04, front - 0.025, PANE)
  pane.brighten(GLOW)
  g.append(pane)
  // cross mullion (accent)
  const midY = style === 'circle' ? h / 2 : style === 'arch' ? (h - w / 2) * 0.62 : h / 2
  const zM = front - 0.025
  const top = h - fw
  if (variant === 3) {
    for (const x of [-w / 6, w / 6]) strip(s, [x, fw, zM], [x, top, zM], [0, 0, 1], 0.035, 0.02, ACCENT, false, accent(0.8))
  } else {
    strip(s, [0, fw, zM], [0, top, zM], [0, 0, 1], 0.035, 0.02, ACCENT, false, accent(0.8))
  }
  const span = (y: number) => {
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < inner.length; i++) {
      const a = inner[i], b = inner[(i + 1) % inner.length]
      if ((a[1] - y) * (b[1] - y) > 0 || Math.abs(b[1] - a[1]) < 1e-9) continue
      const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])
      lo = Math.min(lo, x)
      hi = Math.max(hi, x)
    }
    return lo < hi ? ([lo, hi] as const) : ([-w / 2 + fw, w / 2 - fw] as const)
  }
  const [x0, x1] = span(midY)
  strip(s, [x0, midY, zM], [x1, midY, zM], [0, 0, 1], 0.035, 0.02, ACCENT, false, accent(0.8))
  if (variant === 3) {
    // the bay's little roof
    box(s, [0, h + 0.04, front / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], w / 2 + 0.06, 0.04, front / 2 + 0.06, ICING, '-z', shade(ICING, 0.9))
  }
  // the sill and its drips of icing
  const sw = w / 2 + 0.06
  box(s, [0, -0.02, front / 2 + 0.02], [1, 0, 0], [0, 1, 0], [0, 0, 1], sw, 0.03, front / 2 + 0.05, ICING, '-z', shade(ICING, 0.92))
  if (!lod) for (const x of [-sw * 0.6, -sw * 0.1, sw * 0.45]) drop(s, [x, -0.05, front + 0.05], 0.016, 0.06 + Math.abs(x) * 0.05, ICING)
  return { solid: s.geometry()!, glow: g.geometry() }
}

function chimney(variant: number, lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1]
  const hw = 0.21, y0 = -0.5, y1 = 0.85
  const body = variant === 0 ? lin('#b3542e') : variant === 2 ? lin('#d8c6a8') : WHITE
  const side = shade(body, 0.86)
  if (variant === 1) {
    // candy stripes (accent and white) up the stack
    const bands = lod ? 4 : 7
    const hy = (y1 - y0) / bands
    for (let i = 0; i < bands; i++) {
      const c = i % 2 ? ACCENT : WHITE
      box(s, [0, y0 + hy * (i + 0.5), 0], X, Y, Z, hw, hy / 2, hw, c, '+y-y', i % 2 ? accent(0.8) : shade(WHITE, 0.88))
    }
  } else {
    box(s, [0, (y0 + y1) / 2, 0], X, Y, Z, hw, (y1 - y0) / 2, hw, body, '-y', side)
    if (!lod) {
      // mortar lines of icing (brick) or nougat flecks (stone)
      const r = rng(variant * 31 + 7)
      for (let i = 0; i < 4; i++) {
        const y = 0.12 + i * 0.18
        for (const [n, t] of [
          [Z, X],
          [X, mul3(Z, -1)],
          [mul3(Z, -1), mul3(X, -1)],
          [mul3(X, -1), Z],
        ] as [V3, V3][]) {
          const c: V3 = [n[0] * hw, y, n[2] * hw]
          if (variant === 0) strip(s, madd(c, t, -hw + 0.02), madd(c, t, hw - 0.02), n, 0.018, 0.006, ICING, true)
          else dome(s, madd(c, t, (r() - 0.5) * hw * 1.4), n, t, 0.03, 0.012, shade(body, 0.72), 5)
        }
      }
    }
  }
  // the cap (accent) and a lip of icing
  box(s, [0, y1 + 0.05, 0], X, Y, Z, hw + 0.05, 0.05, hw + 0.05, ACCENT, '', accent(0.8))
  box(s, [0, y1 + 0.11, 0], X, Y, Z, hw + 0.02, 0.012, hw + 0.02, ICING, '-y', shade(ICING, 0.9))
  if (!lod) for (const [x, z] of [[hw + 0.05, 0.08], [-0.1, hw + 0.05], [0.12, -(hw + 0.05)], [-(hw + 0.05), -0.05]] as const) drop(s, [x, y1, z], 0.014, 0.05, ICING)
  return { solid: s.geometry()!, glow: null }
}
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

function gumdrop(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  if (lod) {
    latheY(s, [[0.5, 0], [0.47, 0.35], [0.3, 0.72], [0, 0.85]], 6, () => ACCENT)
    const g = s.geometry()!
    const t = new Soup()
    put(t, g, null, [0, 0, 0], [Math.PI / 2, 0, 0], 0.35)
    return { solid: t.geometry()!, glow: null }
  }
  put(s, gumdropGeo(10), ACCENT, [0, 0, 0], [Math.PI / 2, 0, 0], 0.35)
  return { solid: s.geometry()!, glow: null }
}

function peppermint(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const g = lod ? swirlDisc(0.15, 0.05, 8, 1, ['#ff00ff', '#fffaf5'], 4, 0) : swirlDisc(0.15, 0.05, 16, 2, ['#ff00ff', '#fffaf5'], 4, 0.6)
  put(s, g, null, [0, 0, 0.03])
  return { solid: s.geometry()!, glow: null }
}

function cane(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  put(s, caneGeo({ h: 0.75, k: 0.1, r: 0.04, along: lod ? 8 : 14, radial: lod ? 4 : 5, red: '#ff00ff', white: '#fffaf5' }), null, [0, -0.03, 0])
  return { solid: s.geometry()!, glow: null }
}

function lollipop(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  tube(s, [[0, -0.02, 0], [0, 0.99, 0]], [[0, 0, 1], [0, 0, 1]], 0.022, lod ? 4 : 6, () => WHITE, true)
  const head = lod ? swirlDisc(0.22, 0.07, 10, 1, ['#ff00ff', '#fffaf5'], 1, 1.2) : swirlDisc(0.22, 0.07, 20, 3, ['#ff00ff', '#fffaf5'], 1, 1.6)
  put(s, head, null, [0, 0.98, 0])
  return { solid: s.geometry()!, glow: null }
}

function sprinkles(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const r = rng(909)
  const n = lod ? 8 : 14
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.15
    const rot = r() * Math.PI
    const c: V3 = [Math.cos(a) * d, Math.sin(a) * d, 0.008 + r() * 0.012]
    const x: V3 = [Math.cos(rot), Math.sin(rot), 0]
    const y: V3 = [-Math.sin(rot), Math.cos(rot), 0]
    box(s, c, x, y, [0, 0, 1], 0.026, 0.007, 0.007, SPRINKLES[i % SPRINKLES.length], lod ? '-z+x-x' : '-z')
  }
  return { solid: s.geometry()!, glow: null }
}

/** A heart outline, point down, width w, centred on (cx, cy). */
function heartOutline(cx: number, cy: number, w: number, seg: number): [number, number][] {
  const pts: [number, number][] = []
  const n = seg * 4
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    // the classic heart curve, scaled to width w
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    pts.push([cx + (x / 32) * w, cy + (y / 32) * w])
  }
  return pts.reverse()
}

function hearts(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const spots: [number, number, number, number][] = lod
    ? [[0, 0.01, 0.2, 1]]
    : [
        [-0.06, 0.035, 0.13, 1],
        [0.065, 0.03, 0.12, 0.88],
        [0, -0.06, 0.12, 0.94],
      ]
  for (const [x, y, w, k] of spots) slab(s, heartOutline(x, y, w, lod ? 3 : 4), 0, 0.045, accent(k), accent(k * 0.82))
  return { solid: s.geometry()!, glow: null }
}

function buttons(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  box(s, [0, 0, 0.004], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.22, 0.055, 0.004, WHITE, lod ? '-z+x-x+y-y' : '-z')
  for (const [x, k] of [[-0.14, 1], [0, 0.9], [0.14, 1]] as const) dome(s, [x, 0, 0.008], [0, 0, 1], [1, 0, 0], 0.045, 0.04, accent(k), lod ? 5 : 8)
  return { solid: s.geometry()!, glow: null }
}

/** A gingerbread friend's outline, feet at y 0, height 0.62 (x across, counter-clockwise). */
function friendOutline(seg: number): [number, number][] {
  const pts: [number, number][] = []
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  // right half, from the crotch to the top of the head, then mirrored
  pts.push([0, 0.2])
  arc(0.075, 0.05, 0.05, Math.PI, Math.PI * 2, seg) // right foot
  pts.push([0.115, 0.22], [0.105, 0.33])
  arc(0.205, 0.37, 0.04, -Math.PI / 2, Math.PI / 2, seg) // right hand
  pts.push([0.1, 0.42], [0.06, 0.45])
  arc(0, 0.53, 0.085, -Math.PI / 2 + 0.75, Math.PI / 2, seg + 1) // head, right side to the top
  const half = pts
  const left = half.slice(0, -1).map(([x, y]) => [-x, y] as [number, number]).reverse()
  return [...half, ...left.slice(0, -1)]
}

function friend(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const out = friendOutline(lod ? 1 : 4)
  slab(s, out, -0.025, 0.025, COOKIE, COOKIE_SIDE, false)
  // icing: eyes, smile, buttons (accent), wrist and ankle squiggles
  const z = 0.025
  const N: V3 = [0, 0, 1], T: V3 = [1, 0, 0]
  if (!lod) {
    for (const x of [-0.03, 0.03]) dome(s, [x, 0.55, z], N, T, 0.012, 0.008, ICING, 4)
    for (const [x, y] of [[-0.03, 0.5], [0, 0.49], [0.03, 0.5]] as const) dome(s, [x, y, z], N, T, 0.008, 0.006, ICING, 4)
    for (const sx of [-1, 1]) {
      strip(s, [sx * 0.17, 0.345, z], [sx * 0.17, 0.395, z], N, 0.012, 0.004, ICING, true)
      strip(s, [sx * 0.05, 0.06, z], [sx * 0.11, 0.06, z], N, 0.012, 0.004, ICING, true)
    }
  }
  for (const [y, k] of [[0.37, 1], [0.3, 0.9], [0.23, 1]] as const) dome(s, [0, y, z], N, T, 0.018, 0.012, accent(k), lod ? 4 : 6)
  return { solid: s.geometry()!, glow: null }
}

function drift(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const r = rng(1313)
  const bumps = [r(), r(), r()].map((x) => x * Math.PI * 2)
  const jitter = (a: number) => 1 + 0.06 * Math.sin(a * 3 + bumps[0]) + 0.04 * Math.sin(a * 5 + bumps[1])
  const prof: [number, number][] = lod
    ? [[0.45, 0], [0.32, 0.15], [0.12, 0.24], [0, 0.25]]
    : [[0.45, 0], [0.42, 0.05], [0.34, 0.13], [0.22, 0.2], [0.1, 0.24], [0, 0.25]]
  latheY(s, prof, lod ? 7 : 14, (y) => accent(0.9 + (y / 0.25) * 0.1), [0, 0, 0], jitter)
  const t = new Soup()
  put(t, s.geometry()!, null, [0, 0, 0], [Math.PI / 2, 0, 0])
  return { solid: t.geometry()!, glow: null }
}

function tree(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const seg = lod ? 6 : 10
  latheY(s, [[0.05, 0], [0.05, 0.16]], lod ? 4 : 6, () => CHOC)
  const tiers: [number, number, number][] = [
    [0.35, 0.12, 0.62],
    [0.28, 0.42, 0.86],
    [0.2, 0.68, 1.1],
  ]
  for (const [rr, y0, y1] of tiers) {
    // closed underneath, a frosted rim, green above
    const yb = y0 + (y1 - y0) * 0.16
    latheY(s, [[0, y0], [rr, y0]], seg, () => shade(GREEN, 0.7))
    latheY(s, [[rr, y0], [rr * 0.82, yb]], seg, () => ICING)
    latheY(s, [[rr * 0.82, yb], [0, y1]], seg, () => GREEN)
  }
  octa(s, [0, 1.13, 0], 0.07, LEMON, [0, 1, 0], [1, 0, 0], 1)
  if (!lod) {
    const r = rng(1414)
    tiers.forEach(([rr, y0, y1], ti) => {
      const n = 4 - ti
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ti * 0.7 + r() * 0.4
        const y = y0 + (y1 - y0) * 0.3
        const rad = rr * 0.72
        octa(s, [Math.sin(a) * rad, y, Math.cos(a) * rad], 0.03, accent(0.9 + r() * 0.1))
      }
    })
  }
  return { solid: s.geometry()!, glow: null }
}

function wreath(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const torus = new THREE.TorusGeometry(0.205, 0.042, lod ? 3 : 4, lod ? 7 : 10)
  put(s, torus, GREEN, [0, 0, 0.042])
  const dabs = lod ? 0 : 5
  for (let i = 0; i < dabs; i++) {
    const a = (i / dabs) * Math.PI * 2 + 0.3
    dome(s, [Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0.08], [0, 0, 1], [1, 0, 0], 0.02, 0.012, ICING, 4)
  }
  for (const a of [0.9, 2.3, 4.1]) octa(s, [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.085], 0.02, CHERRY)
  // the bow, at the bottom (accent)
  octa(s, [-0.06, -0.2, 0.09], 0.055, ACCENT, [0, 0, 1], [1, 0, 0], 0.45)
  octa(s, [0.06, -0.2, 0.09], 0.055, ACCENT, [0, 0, 1], [1, 0, 0], 0.45)
  octa(s, [0, -0.2, 0.1], 0.025, accent(0.8))
  if (!lod) {
    strip(s, [-0.01, -0.21, 0.09], [-0.05, -0.31, 0.09], [0, 0, 1], 0.03, 0.006, accent(0.9), true, accent(0.75))
    strip(s, [0.01, -0.21, 0.09], [0.05, -0.31, 0.09], [0, 0, 1], 0.03, 0.006, accent(0.9), true, accent(0.75))
  }
  return { solid: s.geometry()!, glow: null }
}

function lamp(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const g = new Soup()
  const k = 0.16, h = 1.3
  put(s, caneGeo({ h, k, r: 0.035, along: lod ? 10 : 18, radial: lod ? 4 : 6, red: '#ff00ff', white: '#fffaf5' }), null)
  // the hook's tip, a licorice cap, the glowing bulb under it
  const tx = k - Math.cos(1.08 * Math.PI) * k, ty = h + Math.sin(1.08 * Math.PI) * k
  latheY(s, [[0.012, ty - 0.02], [0.045, ty - 0.06], [0.05, ty - 0.08], [0, ty - 0.08]], lod ? 5 : 8, () => LICORICE, [tx, 0, 0])
  latheY(g, [[0.045, ty - 0.08], [0.06, ty - 0.13], [0.045, ty - 0.18], [0, ty - 0.2]], lod ? 5 : 8, () => BULB, [tx, 0, 0])
  g.brighten(GLOW)
  return { solid: s.geometry()!, glow: g.geometry() }
}

function snowman(lod: 0 | 1): PieceGeo {
  const s = new Soup()
  const seg = lod ? 5 : 7
  const mallow = (r: number, y0: number, h: number) => {
    const e = Math.min(0.05, r * 0.25)
    latheY(
      s,
      lod
        ? [[0, y0], [r, y0 + e], [r, y0 + h - e], [0, y0 + h]]
        : [[0, y0], [r - e, y0], [r, y0 + e], [r, y0 + h - e], [r - e, y0 + h], [0, y0 + h]],
      seg,
      (y) => (y > y0 + h - 0.001 || y < y0 + 0.001 ? shade(WHITE, 0.97) : WHITE),
    )
  }
  mallow(0.25, 0, 0.36)
  mallow(0.2, 0.33, 0.3)
  mallow(0.15, 0.6, 0.26)
  // licorice hat
  latheY(s, lod ? [[0, 0.85], [0.18, 0.865], [0.11, 1.04], [0, 1.04]] : [[0, 0.85], [0.18, 0.85], [0.18, 0.88], [0.11, 0.88], [0.11, 1.04], [0, 1.04]], lod ? 5 : 6, () => LICORICE)
  // face: eyes, a carrot nose, a smile
  const N: V3 = [0, 0, 1]
  for (const x of [-0.05, 0.05]) dome(s, [x, 0.78, 0.15], N, [1, 0, 0], 0.016, 0.01, LICORICE, 4)
  // the nose, built standing and turned to point forward
  if (!lod) {
    const nose = new Soup()
    latheY(nose, [[0.022, 0], [0, 0.1]], 5, () => CARROT)
    put(s, nose.geometry()!, null, [0, 0.73, 0.14], [Math.PI / 2, 0, 0])
  }
  if (!lod) for (const x of [-0.05, -0.017, 0.017, 0.05]) dome(s, [x, 0.67 + Math.abs(x) * 0.5, 0.148], N, [1, 0, 0], 0.01, 0.007, LICORICE, 4)
  if (!lod) for (const y of [0.52, 0.44, 0.37]) dome(s, [0, y, 0.2], N, [1, 0, 0], 0.016, 0.01, LICORICE, 4)
  // the scarf (accent): a ring at the neck and a tail
  const ring = new THREE.TorusGeometry(0.165, 0.035, 3, lod ? 5 : 8)
  put(s, ring, ACCENT, [0, 0.65, 0], [Math.PI / 2, 0, 0])
  if (!lod) box(s, [0.09, 0.56, 0.19], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.035, 0.09, 0.012, accent(0.85), '-z')
  return { solid: s.geometry()!, glow: null }
}

/** Every template at one detail level, keyed by `templateKey`. */
export function buildTemplates(lod: 0 | 1): Map<number, PieceGeo> {
  const m = new Map<number, PieceGeo>()
  for (let v = 0; v < 3; v++) m.set(K.door * 8 + v, door(v, lod))
  for (let v = 0; v < 4; v++) m.set(K.window * 8 + v, windowPiece(v, lod))
  for (let v = 0; v < 3; v++) m.set(K.chimney * 8 + v, chimney(v, lod))
  m.set(K.gumdrop * 8, gumdrop(lod))
  m.set(K.peppermint * 8, peppermint(lod))
  m.set(K.cane * 8, cane(lod))
  m.set(K.lollipop * 8, lollipop(lod))
  m.set(K.sprinkles * 8, sprinkles(lod))
  m.set(K.hearts * 8, hearts(lod))
  m.set(K.buttons * 8, buttons(lod))
  m.set(K.friend * 8, friend(lod))
  m.set(K.drift * 8, drift(lod))
  m.set(K.tree * 8, tree(lod))
  m.set(K.wreath * 8, wreath(lod))
  m.set(K.lamp * 8, lamp(lod))
  m.set(K.snowman * 8, snowman(lod))
  return m
}

let shared: { lod0: Map<number, PieceGeo>; lod1: Map<number, PieceGeo> } | null = null
/** Both detail levels, built once and shared by every shell and batcher (never dispose them). */
export function pieceTemplates(): { lod0: Map<number, PieceGeo>; lod1: Map<number, PieceGeo> } {
  return (shared ??= { lod0: buildTemplates(0), lod1: buildTemplates(1) })
}

// ---- lines ---------------------------------------------------------------------------------------------------------

const LF = newFrame()

/**
 * Lays a piping or licorice line along its surface into `s`, in house space: piping as icing beads every 5 cm,
 * licorice as a twisted rope. Both follow curved walls and roofs (a frame at every sample).
 */
export function buildLine(s: Soup, sh: ShellV1, p: PieceV1, lod: 0 | 1 = 0): void {
  const k = p[0]
  const col = lin(CANDY[p[5]] ?? CANDY[12])
  if (k === K.piping) {
    const r = LINE_R.piping
    for (const [u, v] of lineSamples(p, lod ? 0.09 : 0.05)) {
      if (!frameAt(sh, p[1], u, v, LF)) return
      const n: V3 = [LF.n.x, LF.n.y, LF.n.z]
      const c: V3 = [LF.p.x, LF.p.y, LF.p.z]
      dome(s, madd(c, n, -0.004), n, [LF.t.x, LF.t.y, LF.t.z], r, r * 1.1, col, lod ? 4 : 6)
    }
    return
  }
  if (k !== K.licorice) return
  const r = LINE_R.licorice
  const pts: V3[] = []
  const ups: V3[] = []
  for (const [u, v] of lineSamples(p, lod ? 0.14 : 0.07)) {
    if (!frameAt(sh, p[1], u, v, LF)) return
    const n: V3 = [LF.n.x, LF.n.y, LF.n.z]
    pts.push(madd([LF.p.x, LF.p.y, LF.p.z], n, r * 0.92))
    ups.push(n)
  }
  const dark = shade(col, 0.62)
  const sides = lod ? 4 : 5
  tube(s, pts, ups, r, sides, (i, kk) => ((kk + i * 0.6) % sides < sides / 2 ? col : dark))
}
