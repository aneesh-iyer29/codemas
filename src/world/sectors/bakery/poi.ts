/**
 * The Gingerbread Bakery, the jewel of Sugarplum Hollow, as a handful of merged props in the POI's local frame:
 * origin at the centre of the pad, ground at y = 0, +Z toward the tree (the door, the plaza and the path face
 * that way), +X to the right when facing the tree.
 *
 *   hall       x −5…5, z −6…2, walls 4.6 m, a steep roof of pastel wafer shingles under thick icing, a dormer,
 *              the cold brick oven, the counter and the flour barrels inside (the three hiding spots)
 *   tower      a round gingerbread tower on the front-left corner (~17 m to the tip), a cookie clock, a swirled
 *              frosting roof and a candy-cane spire with a cherry on top
 *   bakehouse  a domed bread oven outside on the right, glowing, a striped chimney that smokes
 *   plaza      caramel tiles ringed by a candy-cane fence: a hot-cocoa fountain, café tables under striped
 *              parasols, a waving gingerbread chef, a chalkboard, wafer benches, licorice lamps and bunting
 *   around     a giant rolling pin on a sheet of dough, the delivery sleigh piled with pastry boxes, a fenced
 *              candy garden, a cookie cooling rack out the back, ice-cream-cone trees, canes and lollipops
 *
 * Props are grouped by material and by distance: shell (frost, shadows), roof (plain, shadows), candy
 * (candy, shadows), plaza (plain, flat), fountain (candy + flowing cocoa), and the near-only detail:
 * inside (plain), garden (candy + frost), café sets (instanced).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop, Shape } from '../scatter'
import { featureOn } from '../../../features/flags'
import { poiToWorld, TENT_CLEAR } from '../../../features/gingerbread/plots'
import { railClear } from '../../rail/clear'
import { baseHeight, groundHeight } from '../../shape'
import { build, caneGeo, grng, gumdropGeo, lathe, mintBall, paintFaces, planarTube, swirlDisc, tf, type CPart, type V3 } from './geo'
import { gumdropGate } from './landmarks'
import {
  candyCornProp,
  caneTreeProp,
  COL,
  coneTreeProp,
  cookieWholeProp,
  cupcakeProp,
  FROSTING_PROFILE,
  gingerProp,
  gumdropProp,
  lampProp,
  lollyFlowerProp,
  lollyProp,
  M,
  M2,
  M3,
  marshmallowProp,
  mintProp,
  mushroomProp,
  pleatedWrapper,
  shrubProp,
  swirlLathe,
} from './props'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (rt: number, rb: number, h: number, seg = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h)
const capsule = (r: number, len: number, cs = 3, rs = 10) => new THREE.CapsuleGeometry(r, len, cs, rs)
/** A copy of g tilted about its own X (then Z), so a part can then be yawed with rot [0, ry, 0]. */
const tilt = (g: THREE.BufferGeometry, rx: number, rz = 0) => tf(g, [0, 0, 0], [rx, 0, rz])
/** Local → POI frame for something standing at (x, z) turned by ry. */
const frameAt = (x: number, z: number, ry: number) => {
  const c = Math.cos(ry), s = Math.sin(ry)
  return (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, ly, z - lx * s + lz * c]
}
/** Yaw that turns a part's +Z to face outward at angle a round a circle (a measured from +X toward +Z). */
const faceOut = (a: number) => Math.atan2(Math.cos(a), Math.sin(a))

// ---- where things are ------------------------------------------------------------------------------------------------
const W = 10, D = 8, ZC = -2
export const H = 4.6
const PITCH = 0.72, OVER = 0.6
const TANP = Math.tan(PITCH)
const HALF = D / 2 + OVER
export const RIDGE = H + (D / 2) * TANP // 8.1
const EAVE = H - OVER * TANP // 4.07
const SLOPE = HALF / Math.cos(PITCH)
/** Height of the front roof's top surface at z (between the ridge and the front eave). */
const roofY = (z: number) => EAVE + (ZC + HALF - z) * TANP

export const TOWER = { x: -6.75, z: 0.75, r: 1.95, wall: 9.4 }
/** How far the hall's double doors stand open (swung in against the front wall). */
const DOOR_SWING = 1.745
export const OVEN = { x: 9.0, z: -3.2, r: 2.7 }
export const OVEN_SMOKE: V3 = [OVEN.x + 0.65, 7.95, OVEN.z - 0.65]
export const PLAZA = { x: 0, z: 11.2, r: 10.5 }
export const FOUNTAIN = { x: 0, z: 11.2 }
export const CHEF = { x: -3.7, z: 4.6, ry: 0.35 }
/** The chef's waving shoulder, in the statue's frame. */
export const CHEF_SHOULDER: V3 = [0.6, 2.55, 0]
export const BOARD = { x: 3.2, z: 4.6, ry: -0.4 }
/** Where the chalk writing goes on the board's front face (board frame), and the face's lean. */
export const BOARD_FACE = { y: 0.66, z: 0.19, tilt: -0.2 }
export const PIN = { x: -10.4, z: 5.6, ry: 0.28 }
export const SLEIGH = { x: 9.8, z: 5.4, ry: -0.55 }
export const SIGN = { x: -6.4, z: 22.6 }
export const GARDEN = { x: -14.6, z: 13.0, r: 4.2 }
/** The flour mill out on the left: a tapering gingerbread tower, its sails facing the plaza. */
export const MILL = { x: -16.5, z: -5.5, r: 2.6, h: 8.6 }
const millR = (y: number) => MILL.r - 0.06 * y
/** The sails' hub (POI frame); they turn about +Z there. */
export const MILL_HUB: V3 = [MILL.x, 7.7, MILL.z + millR(7.7) + 0.62]
/** Sweet stalls by the path: x, z, yaw (their counters face the path), kind (0 sweets, 1 cakes). */
export const STALLS: [number, number, number, number][] = [
  [7.6, 25.4, -Math.PI / 2, 0],
  [-9.2, 28.6, Math.PI / 2, 1],
]
/** Biscuit stepping stones: plaza → stalls, tower door → mill. */
const TRAILS: [number, number][] = [
  [3.3, 25.4], [4.45, 25.55], [5.6, 25.35],
  [-3.4, 28.5], [-4.6, 28.75], [-5.8, 28.5], [-7.0, 28.7],
  [-9.45, 0.95], [-10.65, 0.3], [-11.85, -0.35], [-13.05, -1.0], [-14.25, -1.6], [-15.4, -2.1],
]
/** Café tables: x, z, yaw. */
export const CAFE: [number, number, number][] = [
  [5.4, 9.2, 0.3],
  [8.9, 12.6, 1.2],
  [5.6, 16.0, 2.0],
]
const BENCHES: [number, number][] = [
  [-4.6, 9.4],
  [-5.0, 15.6],
]
export const LAMPS: [number, number][] = [
  [-3.0, 21.4],
  [3.0, 21.4],
  [-7.6, 3.6],
  [6.2, 4.6],
  [11.6, 9.4],
  [-7.0, 17.6],
  [8.8, 16.7],
]
/**
 * The Decorating Tent (features/gingerbread) stands by the plaza while the gingerbread feature is on: the fence's third
 * arc then stops at 38° for a side gate, the purple lollipop steps aside and the little candies keep off the tent's
 * patch. With it off (the live sites until the owner turns it on) the POI is as it was before the tent. The flag is
 * read each time the POI is built, so a feature switched off before then (registry.ts, after a failure) gets the old
 * POI too. Tests set `on` to build either; null follows the flag.
 */
export const TENT_GATE: { on: boolean | null } = { on: null }
const tentStands = (): boolean => TENT_GATE.on ?? featureOn('gingerbread')
/**
 * The candy-cane fence round the plaza: arcs [from, to, radius], angles round the plaza centre (0 = +X, π/2 = +Z). The
 * third stops at 38° while the tent stands (TENT_GATE), leaving a side gate to it, and at 72° otherwise.
 */
const fenceArcs = (): [number, number, number][] => [
  [(108 * Math.PI) / 180, (160 * Math.PI) / 180, 10.9],
  [(180 * Math.PI) / 180, (200 * Math.PI) / 180, 10.9],
  [(-20 * Math.PI) / 180, ((tentStands() ? 38 : 72) * Math.PI) / 180, 11.2],
]
/** Big trees and candies round the pad: kind, x, z, scale, colour (the purple lollipop steps aside for the tent). */
const big = (): ['cone' | 'cane' | 'lolly' | 'cupcake', number, number, number, string][] => [
  ['cone', -11.5, -6.5, 1.2, '#b8f0d8'],
  ['cone', 14.6, -7.6, 1.25, '#d9b8ff'],
  ['cone', 16.8, 1.8, 0.95, '#ffe27a'],
  ['cone', 2.5, -12.5, 1.1, '#8fd3ff'],
  ['cone', -6.0, -13.0, 0.9, '#ffb3cf'],
  ['cone', 7.5, 33.5, 0.9, '#b8f0d8'],
  ['cone', -23.5, 2.0, 1.15, '#ffe27a'],
  ['cane', -19.5, 8.5, 5.5, '#e8344e'],
  ['cane', 19.0, 12.0, 6.0, '#2fb36a'],
  ['cane', 8.0, -11.0, 5.0, '#e8344e'],
  ['cane', -22.5, -9.5, 6.5, '#ff6fa8'],
  ['cane', 11.5, 28.5, 5.0, '#e8344e'],
  ['lolly', -18.5, 19.5, 1.1, '#ff4f86'],
  tentStands() ? ['lolly', 21.5, 25.0, 1.2, '#9b6bff'] : ['lolly', 16.5, 21.0, 1.2, '#9b6bff'],
  ['lolly', 12.5, -13.5, 1.0, '#2fb36a'],
  ['lolly', -13.5, -11.5, 1.15, '#ff8a2a'],
  ['lolly', -12.0, 27.5, 1.0, '#2f9be0'],
  ['cupcake', -21.0, 14.5, 1.3, '#ffb3cf'],
  ['cupcake', 20.5, 6.0, 1.4, '#b8f0d8'],
  ['cupcake', -3.0, -17.5, 1.2, '#d9b8ff'],
  ['cupcake', -7.5, 32.0, 1.0, '#ffe27a'],
]

const ICE = '#fff6f8'
const GUMS = ['#e8344e', '#3fbf6f', '#ffd23f', '#9b6bff', '#ff7fb0', '#3aa6e0', '#ff8a2a']
const ROWS = ['#ffb3cf', '#b8f0d8', '#ffe9a6', '#d9c2ff']
const FLAGS = ['#e8344e', '#fffaf5', '#3fbf6f', '#ffd23f', '#ff7fb0', '#3aa6e0']
const WHITE = new THREE.Color('#ffffff')

// ---- recolouring the sector's accent props for merged (non-instanced) use -----------------------------------------
const tintCache = new Map<string, THREE.BufferGeometry>()
/** A copy of `g` whose accent (magenta) vertices are `hex` (scaled the way the instanced shader scales them). */
function tinted(key: string, g: THREE.BufferGeometry, hex: string) {
  const k = `${key}${hex}`
  let out = tintCache.get(k)
  if (!out) {
    out = g.clone()
    const col = out.attributes.color as THREE.BufferAttribute
    const c = new THREE.Color(hex)
    for (let i = 0; i < col.count; i++) {
      const b = col.getZ(i)
      if (col.getY(i) <= 0.002 && b > 0.002) col.setXYZ(i, c.r * b, c.g * b, c.b * b)
    }
    tintCache.set(k, out)
  }
  return out
}
/** Add a built prop (tinted) at a spot: a lean about its own Z, then the yaw. */
function put(parts: CPart[], key: string, prop: Prop, hex: string, pos: V3, ry = 0, s: number | V3 = 1, rz = 0) {
  if (prop.solid) parts.push({ geo: tinted(key, prop.solid, hex), pos, rot: [0, ry, rz], scale: s })
  if (prop.glow) parts.push({ geo: prop.glow, glow: true, intensity: 1, pos, rot: [0, ry, rz], scale: s })
}

// ---- small builders ----------------------------------------------------------------------------------------------------
/** A window: a glowing pane in an icing frame with candy shutters, facing yaw. */
function windowParts(x: number, y: number, z: number, yaw: number, w = 1.5, h = 1.2, shutter = '#e8344e'): CPart[] {
  const at = frameAt(x, z, yaw)
  const r: V3 = [0, yaw, 0]
  const p = (lx: number, ly: number, lz: number) => at(lx, y + ly, lz)
  return [
    { geo: box(w, h, 0.06), color: '#ffcf8a', glow: true, intensity: 2.1, pos: p(0, 0, 0.02), rot: r },
    { geo: box(w + 0.25, 0.14, 0.14), color: COL.icing, pos: p(0, h / 2 + 0.05, 0.07), rot: r },
    { geo: box(w + 0.35, 0.16, 0.26), color: COL.icing, pos: p(0, -h / 2 - 0.06, 0.1), rot: r },
    { geo: box(0.14, h + 0.1, 0.12), color: COL.icing, pos: p(-w / 2 - 0.05, 0, 0.07), rot: r },
    { geo: box(0.14, h + 0.1, 0.12), color: COL.icing, pos: p(w / 2 + 0.05, 0, 0.07), rot: r },
    { geo: box(0.07, h, 0.08), color: COL.icing, pos: p(0, 0, 0.06), rot: r },
    { geo: box(w, 0.07, 0.08), color: COL.icing, pos: p(0, 0, 0.06), rot: r },
    { geo: box(0.42, h + 0.1, 0.08), color: shutter, pos: p(-w / 2 - 0.36, 0, 0.06), rot: r },
    { geo: box(0.42, h + 0.1, 0.08), color: shutter, pos: p(w / 2 + 0.36, 0, 0.06), rot: r },
  ]
}

/** Roof shingles: pastel wafers in staggered rows, thick icing over the top third. Ridge at local −Z. */
function shingles(len: number, slope: number) {
  const per = Math.round(len / 0.7)
  const nx = per * 2, nz = 10
  const qx = len / nx
  const g = new THREE.BoxGeometry(len, 0.3, slope, nx, 1, nz)
  return paintFaces(g, (c, n, out) => {
    if (n.y < 0.5) {
      out.set(n.y < -0.5 ? '#7d4524' : '#6b3b22')
      return
    }
    const v = (c.z + slope / 2) / slope // 0 at the ridge, 1 at the eave
    const edge = 0.34 + 0.07 * Math.sin(c.x * 2.3) + 0.04 * Math.sin(c.x * 5.1 + 1)
    if (v < edge) {
      out.set(ICE)
      return
    }
    const row = Math.floor(v * nz)
    const ix = Math.floor((c.x + len / 2) / qx)
    const col = Math.floor((ix + (row % 2)) / 2)
    const h = Math.abs(Math.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1
    out.set(ROWS[row % ROWS.length]).lerp(WHITE, h * 0.35)
  })
}

/** Bunting: a sagging string between a and b with little triangular flags (both faces). */
function bunting(a: V3, b: V3, sag: number, seed: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const n = Math.max(2, Math.round(len / 0.5))
  const pts: V3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t])
  }
  const pos: number[] = []
  const cols: number[] = []
  const tri = (p: V3, q: V3, r: V3, c: THREE.Color) => {
    pos.push(...p, ...q, ...r, ...p, ...r, ...q)
    for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b)
  }
  const str = new THREE.Color('#fffaf5')
  const fc = FLAGS.map((x) => new THREE.Color(x))
  const lerp = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[i + 1]
    // the string: a thin vertical ribbon
    const p0: V3 = [p[0], p[1] - 0.018, p[2]], p1: V3 = [p[0], p[1] + 0.018, p[2]]
    const q0: V3 = [q[0], q[1] - 0.018, q[2]], q1: V3 = [q[0], q[1] + 0.018, q[2]]
    tri(p0, q0, q1, str)
    tri(p0, q1, p1, str)
    // a flag hanging from the middle of the segment
    const m = lerp(p, q, 0.5)
    tri(lerp(p, q, 0.1), [m[0], m[1] - 0.36, m[2]], lerp(p, q, 0.9), fc[(i + seed) % fc.length])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  return g
}

/** A run of short candy canes (hooks alternating) with a licorice garland, round (cx, cz) from a0 to a1. */
function caneFenceArc(parts: CPart[], cx: number, cz: number, r: number, a0: number, a1: number, seed: number) {
  const red = caneGeo({ h: 0.85, k: 0.15, r: 0.05, along: 11, radial: 5, red: '#e8344e', pitch: 0.28 })
  const green = caneGeo({ h: 0.85, k: 0.15, r: 0.05, along: 11, radial: 5, red: '#2fb36a', pitch: 0.28 })
  const n = Math.max(2, Math.round((Math.abs(a1 - a0) * r) / 0.55))
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    // the cane's hook (+X) along the fence, flipped every other one
    const ry = faceOut(a) - Math.PI / 2 + (i % 2 ? Math.PI : 0)
    parts.push({ geo: (i + seed) % 3 === 2 ? green : red, pos: [cx + Math.cos(a) * r, -0.04, cz + Math.sin(a) * r], rot: [0, ry, 0] })
  }
  const arc = Math.abs(a1 - a0)
  const rope = tilt(new THREE.TorusGeometry(r, 0.035, 4, Math.max(8, Math.round(arc * r * 2)), arc), Math.PI / 2)
  parts.push({ geo: rope, color: '#4a1626', pos: [cx, 0.6, cz], rot: [0, -Math.min(a0, a1), 0] })
}

// ---- the chef statue: a gingerbread man in an apron and chef's hat, waving (the right arm is separate) -----------
function chefBody(): Prop {
  const g = COL.ginger
  const squig = (x: number, y: number, z: number, flip: boolean): CPart => ({ geo: new THREE.TorusGeometry(0.2, 0.03, 4, 12, Math.PI), color: COL.icing, pos: [x, y, z], rot: [0, 0, flip ? Math.PI : 0] })
  const parts: CPart[] = [
    // plinth
    { geo: cyl(1.0, 1.1, 0.5, 22), color: COL.cookie, pos: [0, 0.25, 0] },
    { geo: new THREE.TorusGeometry(1.0, 0.08, 5, 24), color: COL.icing, pos: [0, 0.5, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: mintBall(12, 8, '#e8344e', '#fffaf5', 6, 0.5), pos: [0.72, 0.6, 0.45], scale: 0.2 },
    { geo: mintBall(12, 8, '#3fbf6f', '#fffaf5', 6, 0.5), pos: [-0.68, 0.6, 0.5], scale: 0.18 },
    // legs, body, head (a thick, flat cookie)
    { geo: capsule(0.27, 0.5, 3, 12), color: g, pos: [-0.32, 1.0, 0], rot: [0, 0, -0.14], scale: [1, 1, 0.62] },
    { geo: capsule(0.27, 0.5, 3, 12), color: g, pos: [0.32, 1.0, 0], rot: [0, 0, 0.14], scale: [1, 1, 0.62] },
    { geo: capsule(0.56, 0.35, 4, 14), color: g, pos: [0, 2.0, 0], scale: [1, 1, 0.55] },
    { geo: cyl(0.58, 0.58, 0.34, 26), color: g, pos: [0, 3.2, 0], rot: [Math.PI / 2, 0, 0] },
    // the left arm, hanging, holding a little rolling pin
    { geo: capsule(0.23, 0.55, 3, 10), color: g, pos: [-0.875, 2.13, 0], rot: [0, 0, -0.58], scale: [1, 1, 0.6] },
    { geo: cyl(0.09, 0.09, 0.8, 10), color: '#e8bb7a', pos: [-1.2, 1.66, 0.16], rot: [Math.PI / 2, 0, 0] },
    { geo: cyl(0.04, 0.04, 0.3, 6), color: '#c99252', pos: [-1.2, 1.66, 0.67], rot: [Math.PI / 2, 0, 0] },
    { geo: cyl(0.04, 0.04, 0.3, 6), color: '#c99252', pos: [-1.2, 1.66, -0.35], rot: [Math.PI / 2, 0, 0] },
    // face
    { geo: sph(0.075, 8, 6), color: '#2a1810', pos: [-0.2, 3.32, 0.17], scale: [1, 1, 0.5] },
    { geo: sph(0.075, 8, 6), color: '#2a1810', pos: [0.2, 3.32, 0.17], scale: [1, 1, 0.5] },
    squig(0, 3.14, 0.18, true),
    { geo: cyl(0.09, 0.09, 0.02, 10), color: '#ff8fb0', pos: [-0.36, 3.1, 0.172], rot: [Math.PI / 2, 0, 0] },
    { geo: cyl(0.09, 0.09, 0.02, 10), color: '#ff8fb0', pos: [0.36, 3.1, 0.172], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.TorusGeometry(0.5, 0.03, 4, 30), color: COL.icing, pos: [0, 3.2, 0.172] },
    // apron with a pink hem and pocket, two gumdrop buttons, a bow tie
    { geo: box(0.86, 0.95, 0.04), color: '#fffdfb', pos: [0, 1.62, 0.32] },
    { geo: box(0.88, 0.08, 0.05), color: '#ff9fc0', pos: [0, 1.19, 0.33] },
    { geo: box(0.3, 0.22, 0.05), color: '#ffd6e6', pos: [0.18, 1.55, 0.345] },
    { geo: gumdropGeo(8), color: '#e8344e', pos: [0, 2.28, 0.29], rot: [Math.PI / 2, 0, 0], scale: 0.16 },
    { geo: gumdropGeo(8), color: '#3fbf6f', pos: [0, 2.52, 0.29], rot: [Math.PI / 2, 0, 0], scale: 0.16 },
    { geo: sph(0.12, 8, 6), color: '#e8344e', pos: [-0.13, 2.76, 0.29], scale: [1.3, 0.8, 0.5] },
    { geo: sph(0.12, 8, 6), color: '#e8344e', pos: [0.13, 2.76, 0.29], scale: [1.3, 0.8, 0.5] },
    { geo: sph(0.06, 6, 4), color: '#c4223a', pos: [0, 2.76, 0.33] },
    squig(-0.3, 0.72, 0.17, true),
    squig(0.3, 0.72, 0.17, true),
    // chef's hat
    { geo: cyl(0.4, 0.36, 0.42, 18), color: '#fffdfb', pos: [0, 3.92, 0] },
    { geo: sph(0.5, 16, 10), color: '#fffdfb', pos: [0, 4.28, 0], scale: [1, 0.62, 1] },
    { geo: sph(0.26, 10, 7), color: '#fffdfb', pos: [0.32, 4.3, 0.1] },
    { geo: sph(0.26, 10, 7), color: '#fffdfb', pos: [-0.3, 4.32, -0.08] },
  ]
  return build(parts)
}
/** The chef's right arm, pointing up from its shoulder (local +Y), for waving. */
export function chefArm(): Prop {
  return build([
    { geo: capsule(0.23, 0.55, 3, 10), color: COL.ginger, pos: [0, 0.5, 0], scale: [1, 1, 0.6] },
    { geo: new THREE.TorusGeometry(0.19, 0.03, 4, 12, Math.PI), color: COL.icing, pos: [0, 0.74, 0.12] },
    { geo: new THREE.TorusGeometry(0.19, 0.03, 4, 12, Math.PI), color: COL.icing, pos: [0, 0.66, 0.12], rot: [0, 0, Math.PI] },
  ])
}

// ---- the delivery sleigh (its own frame: runners along Z, curled front at +Z) ---------------------------------------
function sleigh(): Prop {
  const red = '#c8243a', gold = '#e8c15a'
  const runner: [number, number][] = [[-1.9, 0.12], [1.4, 0.12], [1.9, 0.3], [2.15, 0.72], [2.05, 1.12], [1.78, 1.24], [1.6, 1.08]]
  const run = planarTube(runner, 0.1, 7, (sa, a, o) => o.set(((sa / 0.45 + a) % 1) < 0.45 ? '#e8344e' : '#fffaf5'))
  const parts: CPart[] = [
    { geo: run, pos: [-0.85, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { geo: run, pos: [0.85, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { geo: box(1.9, 0.8, 2.8), color: red, pos: [0, 1.05, -0.2] },
    { geo: box(1.9, 0.9, 0.5), color: red, pos: [0, 1.25, 1.3], rot: [-0.5, 0, 0] },
    { geo: box(1.9, 1.3, 0.3), color: red, pos: [0, 1.6, -1.55], rot: [0.12, 0, 0] },
    { geo: box(2.0, 0.12, 2.9), color: gold, pos: [0, 1.47, -0.2] },
    { geo: box(2.0, 0.12, 0.4), color: gold, pos: [0, 2.28, -1.62], rot: [0.12, 0, 0] },
    { geo: box(2.0, 0.1, 2.9), color: gold, pos: [0, 0.66, -0.2] },
    { geo: box(1.6, 0.3, 1.0), color: '#ff9fc0', pos: [0, 1.5, -1.0] },
  ]
  for (const lz of [-1.3, 0, 1.2]) for (const lx of [-0.85, 0.85]) parts.push({ geo: cyl(0.06, 0.06, 0.55, 6), color: gold, pos: [lx, 0.42, lz] })
  const sw = swirlDisc(0.32, 0.04, 14, 2, [gold, red], 3, 0.9)
  for (const lx of [-0.97, 0.97]) parts.push({ geo: sw, pos: [lx, 1.05, -0.2], rot: [0, Math.PI / 2, 0] })
  // the cargo: pastry boxes tied with ribbon, a cupcake on top, a giant cane
  const boxes: [number, number, number, number, number, string][] = [
    [-0.45, 1.75, -0.05, 0.8, 0.6, '#ffd6e6'],
    [0.42, 1.72, 0.1, 0.75, 0.55, '#c8f2de'],
    [0.0, 1.71, 0.75, 0.9, 0.5, '#fff1b8'],
    [-0.1, 2.3, 0.0, 0.7, 0.55, '#e3d3ff'],
    [0.35, 2.25, 0.6, 0.55, 0.45, '#ffc79e'],
    [-0.35, 2.83, 0.1, 0.5, 0.5, '#bfe4ff'],
  ]
  boxes.forEach(([lx, ly, lz, w, h, col], i) => {
    const ry = (i % 3) * 0.2 - 0.2
    const rib = i % 2 ? '#e8344e' : '#3fbf6f'
    parts.push({ geo: box(w, h, w), color: col, pos: [lx, ly, lz], rot: [0, ry, 0] })
    parts.push({ geo: box(w + 0.02, h + 0.02, 0.08), color: rib, pos: [lx, ly, lz], rot: [0, ry, 0] })
    parts.push({ geo: box(0.08, h + 0.02, w + 0.02), color: rib, pos: [lx, ly, lz], rot: [0, ry, 0] })
    parts.push({ geo: sph(0.11, 6, 4), color: rib, pos: [lx - 0.09, ly + h / 2 + 0.06, lz], scale: [1.3, 0.8, 0.7] })
    parts.push({ geo: sph(0.11, 6, 4), color: rib, pos: [lx + 0.09, ly + h / 2 + 0.06, lz], scale: [1.3, 0.8, 0.7] })
  })
  parts.push({ geo: pleatedWrapper(0.2, 0.26, 0.24, 6, '#ffc2d6', COL.cream), pos: [-0.35, 3.08, 0.1] })
  parts.push({ geo: swirlLathe(FROSTING_PROFILE.map(([a, b]) => [a * 0.3, (b - 0.83) * 0.3] as [number, number]), 10, 5, 0.06, 6), color: '#ff9fc0', pos: [-0.35, 3.32, 0.1] })
  parts.push({ geo: sph(0.06, 6, 5), color: '#d81f3c', pos: [-0.35, 3.66, 0.1] })
  parts.push({ geo: caneGeo({ h: 2.2, k: 0.3, r: 0.1, along: 16, radial: 6, red: '#e8344e', pitch: 0.5 }), pos: [0.7, 1.4, -1.1], rot: [0, 0, -0.25] })
  return build(parts)
}

/** The chalkboard: an A-frame, the front board facing +Z and leaning back 0.2 rad. */
function chalkboard(): Prop {
  const parts: CPart[] = []
  for (const side of [1, -1]) {
    parts.push({ geo: tilt(box(0.95, 1.3, 0.05), -side * 0.2), color: '#7a4a2b', pos: [0, 0.64, side * 0.14] })
    parts.push({ geo: tilt(box(0.8, 1.12, 0.02), -side * 0.2), color: '#1f2b25', pos: [0, 0.647, side * 0.174] })
  }
  parts.push({ geo: box(0.98, 0.07, 0.07), color: COL.icing, pos: [0, 1.3, 0] })
  return build(parts)
}

/** A wafer bench (seat along X, back at −Z). */
function bench(): Prop {
  const stripes = (w: number, h: number, d: number) =>
    paintFaces(new THREE.BoxGeometry(w, h, d, 8, 2, 1), (c, _n, out) => out.set(Math.floor((c.x + w / 2) / (w / 8)) % 2 ? COL.wafer : '#f6d9a4'))
  return build([
    { geo: stripes(1.9, 0.14, 0.6), pos: [0, 0.48, 0] },
    { geo: box(0.16, 0.44, 0.52), color: '#c98a45', pos: [-0.78, 0.22, 0] },
    { geo: box(0.16, 0.44, 0.52), color: '#c98a45', pos: [0.78, 0.22, 0] },
    { geo: stripes(1.9, 0.5, 0.1), pos: [0, 0.86, -0.27], rot: [0.14, 0, 0] },
    { geo: gumdropGeo(8), color: '#ff7fb0', pos: [-0.95, 1.08, -0.3], scale: 0.22 },
    { geo: gumdropGeo(8), color: '#3fbf6f', pos: [0.95, 1.08, -0.3], scale: 0.22 },
  ])
}

/** A sweet stall (its own frame: the counter along X, facing +Z): wafer counter, candy posts, a striped awning. */
function stall(kind: number): Prop {
  const tone = kind ? '#3fbf6f' : '#ff6fa8'
  const stripes = (w: number, h: number, d: number, n: number, a: string, b: string) =>
    paintFaces(new THREE.BoxGeometry(w, h, d, n, 1, 1), (c, _n, out) => out.set(Math.floor((c.x + w / 2) / (w / n)) % 2 ? a : b))
  const parts: CPart[] = [
    { geo: stripes(2.8, 1.0, 0.8, 10, COL.wafer, '#f6d9a4'), pos: [0, 0.5, 0.3] },
    { geo: box(3.0, 0.08, 1.0), color: COL.cookie, pos: [0, 1.04, 0.3] },
    { geo: box(2.9, 0.1, 0.07), color: COL.icing, pos: [0, 0.95, 0.72] },
    { geo: box(2.9, 2.35, 0.1), color: COL.ginger, pos: [0, 1.175, -0.62] },
    { geo: box(3.0, 0.1, 0.16), color: COL.icing, pos: [0, 2.37, -0.62] },
  ]
  // its back, which the path sees first: icing zigzags along the top and the foot, and a big painted peppermint
  const zig = box(1, 0.05, 0.03)
  for (const [lo, hi] of [[1.98, 2.18], [0.3, 0.5]]) {
    for (let i = 0; i < 12; i++) {
      const x0 = -1.35 + i * 0.225, x1 = x0 + 0.225, y0 = i % 2 ? hi : lo, y1 = i % 2 ? lo : hi
      parts.push({ geo: zig, color: COL.icing, pos: [(x0 + x1) / 2, (y0 + y1) / 2, -0.69], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], scale: [Math.hypot(x1 - x0, y1 - y0), 1, 1] })
    }
  }
  parts.push({ geo: swirlDisc(0.55, 0.04, 20, 3, ['#fffaf5', tone], 3, 1.2), pos: [0, 1.24, -0.7] })
  const post = (h: number) => caneGeo({ h, k: 0, r: 0.07, along: 12, radial: 6, red: kind ? '#2fb36a' : '#e8344e', pitch: 0.4, hook: false })
  const front = post(2.58), back = post(2.95)
  for (const x of [-1.42, 1.42]) parts.push({ geo: front, pos: [x, 0, 0.82] }, { geo: back, pos: [x, 0, -0.5] })
  // the awning, sloping down to the front, with a scalloped edge
  const aw = paintFaces(new THREE.BoxGeometry(3.3, 0.06, 1.95, 10, 1, 1), (c, _n, out) => out.set(Math.floor((c.x + 1.65) / 0.33) % 2 ? '#fff6ee' : tone))
  parts.push({ geo: tilt(aw, 0.27), pos: [0, 2.8, 0.18] })
  for (let i = 0; i < 10; i++) parts.push({ geo: sph(0.15, 6, 4), color: i % 2 ? '#fff6ee' : tone, pos: [-1.5 + i * 0.333, 2.47, 1.1], scale: [1, 1.2, 0.45] })
  // gumdrops along the foot of the counter
  for (let i = 0; i < 5; i++) parts.push({ geo: gumdropGeo(8), color: GUMS[(i * 2 + kind) % GUMS.length], pos: [-1.1 + i * 0.55, 0, 0.82], scale: 0.24 })
  if (!kind) {
    // jars of gumballs, a box of lollipops, canes hung on the back wall
    for (let i = 0; i < 5; i++) {
      const x = -1.15 + i * 0.42
      parts.push({ geo: cyl(0.14, 0.14, 0.34, 12), color: ['#ffb3cf', '#b8f0d8', '#ffe9a6', '#d9c2ff', '#a6dcff'][i], pos: [x, 1.25, 0.15] })
      parts.push({ geo: cyl(0.15, 0.15, 0.05, 12), color: '#fffaf5', pos: [x, 1.445, 0.15] })
      parts.push({ geo: sph(0.045, 6, 4), color: GUMS[i], pos: [x, 1.5, 0.15] })
      for (let k = 0; k < 3; k++) parts.push({ geo: sph(0.05, 6, 4), color: GUMS[(i + k + 2) % GUMS.length], pos: [x + (k - 1) * 0.07, 1.2 + (k % 2) * 0.09, 0.29] })
    }
    parts.push({ geo: stripes(0.9, 0.22, 0.3, 4, '#fffaf5', '#ff9fc0'), pos: [0.75, 1.19, 0.6] })
    for (let i = 0; i < 4; i++) {
      const x = 0.45 + i * 0.2
      parts.push({ geo: cyl(0.015, 0.015, 0.5, 4), color: '#fffaf5', pos: [x, 1.45, 0.6] })
      parts.push({ geo: swirlDisc(0.12, 0.04, 12, 2, ['#fffaf5', GUMS[(i * 2) % GUMS.length]], 3, 1.2), pos: [x, 1.72, 0.6] })
    }
    const hung = caneGeo({ h: 0.8, k: 0.12, r: 0.04, along: 10, radial: 5, red: '#e8344e', pitch: 0.2 })
    for (let i = 0; i < 5; i++) parts.push({ geo: hung, pos: [-1.0 + i * 0.5, 1.3, -0.53] })
  } else {
    // a three-tier cake on a stand, a tray of cupcakes, mugs of cocoa, cookies; a frosted donut on the back wall
    parts.push({ geo: cyl(0.04, 0.06, 0.12, 8), color: '#d9dce6', pos: [-0.8, 1.14, 0.25] }, { geo: cyl(0.5, 0.5, 0.03, 18), color: '#fffaf5', pos: [-0.8, 1.215, 0.25] })
    for (const [y, r, h, c] of [[1.36, 0.42, 0.26, '#ffd6e6'], [1.6, 0.31, 0.22, '#fff3dc'], [1.8, 0.21, 0.18, '#ffb3cf']] as [number, number, number, string][]) {
      parts.push({ geo: cyl(r, r, h, 18), color: c, pos: [-0.8, y, 0.25] })
      parts.push({ geo: new THREE.TorusGeometry(r, 0.035, 4, 18), color: '#fffaf5', pos: [-0.8, y + h / 2, 0.25], rot: [Math.PI / 2, 0, 0] })
    }
    for (let i = 0; i < 5; i++) parts.push({ geo: sph(0.045, 6, 4), color: '#d81f3c', pos: [-0.8 + Math.cos(i * 1.257) * 0.13, 1.92, 0.25 + Math.sin(i * 1.257) * 0.13] })
    parts.push({ geo: box(0.8, 0.03, 0.46), color: '#c9ccd6', pos: [0.32, 1.095, 0.3] })
    for (let i = 0; i < 6; i++) {
      const x = 0.08 + (i % 3) * 0.24, z = 0.19 + Math.floor(i / 3) * 0.22
      parts.push({ geo: pleatedWrapper(0.065, 0.085, 0.08, 6, '#ffc2d6', COL.cream), pos: [x, 1.11, z] })
      parts.push({ geo: sph(0.08, 8, 6), color: ['#ff9fc0', '#b8f0d8', '#fff3dc', '#d9b8ff', '#ffe27a', '#ff9fc0'][i], pos: [x, 1.23, z], scale: [1, 0.8, 1] })
    }
    const mug = lathe([[0, 0], [0.07, 0], [0.09, 0.05], [0.1, 0.15]], 10)
    for (const [x, z, c] of [[0.95, 0.62, '#ff9fc0'], [1.2, 0.45, '#8fd3ff'], [1.15, 0.72, '#ffe27a']] as [number, number, string][]) {
      parts.push({ geo: mug, color: c, pos: [x, 1.08, z] }, { geo: cyl(0.085, 0.085, 0.01, 10), color: '#6b3b22', pos: [x, 1.22, z] }, { geo: box(0.045, 0.045, 0.045), color: '#fffaf5', pos: [x + 0.02, 1.24, z], rot: [0.3, 0.5, 0] })
    }
    for (let k = 0; k < 4; k++) parts.push({ geo: cyl(0.12, 0.12, 0.03, 12), color: k % 2 ? COL.cookie : '#e3b071', pos: [-0.15, 1.1 + k * 0.035, 0.66] })
    parts.push({ geo: new THREE.TorusGeometry(0.34, 0.14, 8, 18), color: '#e8b27a', pos: [0, 1.75, -0.5] })
    parts.push({ geo: new THREE.TorusGeometry(0.34, 0.1, 6, 18, Math.PI * 1.1), color: '#ff8fb7', pos: [0, 1.79, -0.46], rot: [0, 0, 0.9] })
  }
  return build(parts)
}

/** The mill's sails in the hub's own frame (they turn about +Z): four wafer-lattice blades, a peppermint hub. */
export function millSails(): Prop {
  const parts: CPart[] = [
    { geo: swirlDisc(0.62, 0.22, 18, 2, ['#fffaf5', '#e8344e'], 8, 0.5), pos: [0, 0, 0.12] },
    { geo: gumdropGeo(10), color: '#ffd23f', pos: [0, 0, 0.22], rot: [Math.PI / 2, 0, 0], scale: 0.28 },
  ]
  const lattice = paintFaces(new THREE.BoxGeometry(1.3, 4.4, 0.06, 4, 12, 1), (c, n, out) => {
    if (Math.abs(n.z) < 0.5) return void out.set('#c98a45')
    out.set((Math.floor(c.x / 0.325 + 10) + Math.floor(c.y / 0.3667 + 20)) % 2 ? '#f0c987' : '#e2b36c')
  })
  const spar = box(0.18, 5.5, 0.16)
  const edge = caneGeo({ h: 4.4, k: 0, r: 0.05, along: 14, radial: 5, red: '#e8344e', pitch: 0.35, hook: false })
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.35
    const c = Math.cos(a), s = Math.sin(a)
    const at = (bx: number, by: number, z: number): V3 => [bx * c - by * s, bx * s + by * c, z]
    parts.push({ geo: spar, color: '#8a5a36', pos: at(0, 2.95, 0), rot: [0, 0, a] })
    parts.push({ geo: lattice, pos: at(0.74, 3.35, -0.02), rot: [0, 0, a] })
    parts.push({ geo: edge, pos: at(1.42, 1.15, -0.02), rot: [0, 0, a] })
  }
  return build(parts)
}

/** A gingerbread porter carrying a ribboned pastry box (accent buttons, like gingerProp). */
export function porter(): Prop {
  return build([
    { geo: gingerProp().solid! },
    { geo: box(0.46, 0.32, 0.38), color: '#ffd6e6', pos: [0, 0.98, 0.32] },
    { geo: box(0.48, 0.34, 0.07), color: '#e8344e', pos: [0, 0.98, 0.32] },
    { geo: box(0.07, 0.34, 0.4), color: '#e8344e', pos: [0, 0.98, 0.32] },
    { geo: sph(0.08, 6, 4), color: '#e8344e', pos: [-0.07, 1.18, 0.32], scale: [1.3, 0.8, 0.7] },
    { geo: sph(0.08, 6, 4), color: '#e8344e', pos: [0.07, 1.18, 0.32], scale: [1.3, 0.8, 0.7] },
  ])
}

// ---- the hall and the buildings (frost, shadows) -------------------------------------------------------------------
export function shell(): Prop {
  const g = COL.ginger
  const parts: CPart[] = [
    // walls (door gap 2.6 m × 3 m in the front)
    { geo: box(W, H, 0.3), color: g, pos: [0, H / 2, -6] },
    { geo: box(0.3, H, D), color: g, pos: [-5, H / 2, ZC] },
    { geo: box(0.3, H, D), color: g, pos: [5, H / 2, ZC] },
    { geo: box(3.7, H, 0.3), color: g, pos: [-3.15, H / 2, 2] },
    { geo: box(3.7, H, 0.3), color: g, pos: [3.15, H / 2, 2] },
    { geo: box(2.6, H - 3, 0.3), color: g, pos: [0, 3 + (H - 3) / 2, 2] },
  ]
  // gables
  const tri = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, (D / 2) * TANP)]))
  parts.push({ geo: tri, color: g, pos: [W / 2 + 0.15, H, ZC], rot: [0, Math.PI / 2, 0] }, { geo: tri, color: g, pos: [-W / 2 - 0.15, H, ZC], rot: [0, -Math.PI / 2, 0] })
  // icing: corners, bands, the door frame; a darker gingerbread footing
  for (const [x, z] of [[-5, 2], [5, 2], [-5, -6], [5, -6]]) parts.push({ geo: box(0.38, H + 0.1, 0.38), color: COL.icing, pos: [x, H / 2, z] })
  parts.push(
    { geo: box(W + 0.4, 0.2, 0.14), color: COL.icing, pos: [0, H - 0.12, 2.18] },
    { geo: box(W + 0.4, 0.2, 0.14), color: COL.icing, pos: [0, H - 0.12, -6.18] },
    { geo: box(0.14, 0.2, D + 0.4), color: COL.icing, pos: [-5.18, H - 0.12, ZC] },
    { geo: box(0.14, 0.2, D + 0.4), color: COL.icing, pos: [5.18, H - 0.12, ZC] },
    { geo: box(3.7, 0.14, 0.12), color: COL.icing, pos: [-3.15, 0.35, 2.17] },
    { geo: box(3.7, 0.14, 0.12), color: COL.icing, pos: [3.15, 0.35, 2.17] },
    { geo: box(0.12, 0.14, D), color: COL.icing, pos: [-5.17, 0.35, ZC] },
    { geo: box(0.12, 0.14, D), color: COL.icing, pos: [5.17, 0.35, ZC] },
    { geo: box(W, 0.14, 0.12), color: COL.icing, pos: [0, 0.35, -6.17] },
    { geo: box(0.2, 3.05, 0.18), color: COL.icing, pos: [-1.38, 1.52, 2.2] },
    { geo: box(0.2, 3.05, 0.18), color: COL.icing, pos: [1.38, 1.52, 2.2] },
    { geo: box(3.0, 0.2, 0.18), color: COL.icing, pos: [0, 3.08, 2.2] },
    { geo: box(3.75, 0.28, 0.06), color: COL.gingerDark, pos: [-3.15, 0.14, 2.17] },
    { geo: box(3.75, 0.28, 0.06), color: COL.gingerDark, pos: [3.15, 0.14, 2.17] },
    { geo: box(0.06, 0.28, D), color: COL.gingerDark, pos: [-5.17, 0.14, ZC] },
    { geo: box(0.06, 0.28, D), color: COL.gingerDark, pos: [5.17, 0.14, ZC] },
    { geo: box(W, 0.28, 0.06), color: COL.gingerDark, pos: [0, 0.14, -6.17] },
  )
  // scalloped icing under the wall tops, front, back and sides
  const drip = sph(0.17, 6, 5)
  for (const z of [2.22, -6.22]) for (let i = 0; i < 24; i++) parts.push({ geo: drip, color: COL.icing, pos: [-4.9 + i * (9.8 / 23), H - 0.3, z], scale: [1, i % 2 ? 1.3 : 2.1, 0.7] })
  for (const x of [-5.22, 5.22]) for (let i = 0; i < 19; i++) parts.push({ geo: drip, color: COL.icing, pos: [x, H - 0.3, 1.8 - i * (7.6 / 18)], scale: [0.7, i % 2 ? 1.3 : 2.1, 1] })
  // the facade board over the door (the text is drawn by the component)
  parts.push({ geo: box(3.1, 0.62, 0.12), color: '#6b3b22', pos: [0, 3.68, 2.2] }, { geo: box(3.3, 0.1, 0.16), color: COL.icing, pos: [0, 4.02, 2.22] }, { geo: box(3.3, 0.1, 0.16), color: COL.icing, pos: [0, 3.34, 2.22] })
  // windows: two big ones in front, one each side, two at the back
  parts.push(...windowParts(-3.2, 2.1, 2.16, 0), ...windowParts(3.2, 2.1, 2.16, 0, 1.5, 1.2, '#3fbf6f'))
  parts.push(...windowParts(-5.16, 2.1, -3.6, -Math.PI / 2, 1.3, 1.1, '#ff7fb0'), ...windowParts(5.16, 2.1, -3.6, Math.PI / 2, 1.3, 1.1, '#9b6bff'))
  parts.push(...windowParts(-3.0, 2.3, -6.16, Math.PI, 1.2, 1.0, '#3aa6e0'), ...windowParts(2.6, 2.3, -6.16, Math.PI, 1.2, 1.0, '#ff8a2a'))
  // the dormer over the door
  const dz = 1.4, dTop = 6.7, dBot = roofY(dz) - 0.12
  parts.push(
    { geo: box(3.2, dTop - dBot, 0.25), color: g, pos: [0, (dTop + dBot) / 2, dz] },
    { geo: box(0.22, dTop - dBot, 2.4), color: g, pos: [-1.5, (dTop + dBot) / 2, dz - 1.15] },
    { geo: box(0.22, dTop - dBot, 2.4), color: g, pos: [1.5, (dTop + dBot) / 2, dz - 1.15] },
    { geo: new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-1.6, 0), new THREE.Vector2(1.6, 0), new THREE.Vector2(0, 1.05)])), color: g, pos: [0, dTop, dz + 0.126] },
    { geo: new THREE.TorusGeometry(0.5, 0.08, 6, 18), color: COL.icing, pos: [0, 5.95, dz + 0.16] },
    { geo: cyl(0.46, 0.46, 0.06, 18), color: '#ffcf8a', glow: true, intensity: 2.2, pos: [0, 5.95, dz + 0.13], rot: [Math.PI / 2, 0, 0] },
    { geo: box(0.07, 0.9, 0.06), color: COL.icing, pos: [0, 5.95, dz + 0.17] },
    { geo: box(0.9, 0.07, 0.06), color: COL.icing, pos: [0, 5.95, dz + 0.17] },
    { geo: box(3.4, 0.14, 0.14), color: COL.icing, pos: [0, dTop, dz + 0.16] },
  )
  // the cold oven's chimney (rises through the back slope)
  const brick = paintFaces(new THREE.BoxGeometry(1.0, 5.2, 1.0, 2, 13, 2), (c, n, out) => {
    if (Math.abs(n.y) > 0.5) return void out.set('#8e432f')
    out.set(Math.floor((c.y + 2.6) / 0.4) % 2 ? '#b0583e' : '#9c4a33')
  })
  parts.push({ geo: brick, pos: [0, H + 2.6, -5.3] }, { geo: box(1.25, 0.28, 1.25), color: COL.icing, pos: [0, H + 5.3, -5.3] })

  // ---- the tower
  const T = TOWER
  parts.push({ geo: cyl(T.r, T.r + 0.08, T.wall, 26), color: g, pos: [T.x, T.wall / 2, T.z] })
  parts.push({ geo: cyl(T.r + 0.1, T.r + 0.12, 0.3, 26), color: COL.gingerDark, pos: [T.x, 0.15, T.z] })
  for (const y of [0.4, 3.9, 6.6, T.wall - 0.15]) parts.push({ geo: new THREE.TorusGeometry(T.r + 0.06, 0.11, 5, 28), color: COL.icing, pos: [T.x, y, T.z], rot: [Math.PI / 2, 0, 0] })
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    parts.push({ geo: drip, color: COL.icing, pos: [T.x + Math.cos(a) * (T.r + 0.04), T.wall - 0.42, T.z + Math.sin(a) * (T.r + 0.04)], scale: [0.9, i % 2 ? 1.3 : 2.0, 0.9] })
  }
  for (const [a, y] of [[Math.PI / 2 - 0.25, 2.2], [Math.PI / 2 + 0.85, 5.4], [Math.PI + 0.75, 2.3], [(3 * Math.PI) / 2 + 0.2, 5.0], [Math.PI / 2 - 0.2, 5.6]] as [number, number][])
    parts.push(...windowParts(T.x + Math.cos(a) * (T.r + 0.02), y, T.z + Math.sin(a) * (T.r + 0.02), faceOut(a), 0.8, 1.1, '#ff7fb0'))
  {
    // the cookie clock, high on the tower's face toward the plaza: a sugar cookie with an iced dial, gumdrop hours
    // and chocolate hands at ten past ten
    const at = frameAt(T.x, T.z + T.r + 0.1, 0)
    const cy0 = 7.72 // between the icing band at 6.6 and the drips under the wall's top
    parts.push({ geo: tilt(cyl(0.88, 0.88, 0.42, 28), Math.PI / 2), color: COL.cookie, pos: at(0, cy0, 0) })
    parts.push({ geo: new THREE.TorusGeometry(0.86, 0.07, 6, 32), color: '#ff9fc0', pos: at(0, cy0, 0.2) })
    parts.push({ geo: tilt(cyl(0.74, 0.74, 0.04, 28), Math.PI / 2), color: '#fffaf5', pos: at(0, cy0, 0.22) })
    const hour = gumdropGeo(8)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      parts.push({ geo: hour, color: k % 3 ? '#ff7fb0' : '#e8344e', pos: at(Math.sin(a) * 0.6, cy0 + Math.cos(a) * 0.6, 0.24), rot: [Math.PI / 2, 0, 0], scale: k % 3 ? 0.12 : 0.17 })
    }
    for (const [len, w, ang] of [[0.38, 0.07, -1.05], [0.56, 0.05, 1.05]] as [number, number, number][])
      parts.push({ geo: box(w, len, 0.03), color: '#4a2716', pos: at(Math.sin(ang) * len * 0.5, cy0 + Math.cos(ang) * len * 0.5, 0.26), rot: [0, 0, -ang] })
    parts.push({ geo: sph(0.06, 8, 6), color: '#e8344e', pos: at(0, cy0, 0.27) })
  }
  {
    // a little round-topped chocolate door on the tower's left
    const a = 2.7, yaw = faceOut(a)
    const at = frameAt(T.x + Math.cos(a) * (T.r + 0.04), T.z + Math.sin(a) * (T.r + 0.04), yaw)
    parts.push({ geo: box(0.95, 1.55, 0.1), color: '#4e2a1a', pos: at(0, 0.78, 0), rot: [0, yaw, 0] })
    parts.push({ geo: tilt(cyl(0.475, 0.475, 0.1, 14), Math.PI / 2), color: '#4e2a1a', pos: at(0, 1.55, 0), rot: [0, yaw, 0] })
    parts.push({ geo: new THREE.TorusGeometry(0.55, 0.08, 5, 14, Math.PI), color: COL.icing, pos: at(0, 1.55, 0.05), rot: [0, yaw, 0] })
    parts.push({ geo: sph(0.06, 6, 4), color: '#ffd23f', pos: at(0.3, 0.9, 0.08) })
  }

  // ---- the bakehouse: a domed bread oven with an arched, glowing mouth toward the plaza
  const O = OVEN
  const prof: [number, number][] = [[O.r, 0], [O.r, 0.45]]
  for (let k = 1; k <= 12; k++) {
    const th = (k / 12) * (Math.PI / 2)
    prof.push([O.r * Math.cos(th), 0.45 + 3.0 * Math.sin(th)])
  }
  parts.push({ geo: paintFaces(lathe(prof, 26), (c, _n, out) => out.set(Math.floor((c.y + 0.05) / 0.3) % 2 ? '#c27b46' : '#b06a3a')), pos: [O.x, 0, O.z] })
  const mz = O.z + O.r + 0.3 // the mouth's front face
  parts.push({ geo: box(1.9, 1.75, 1.1), color: '#a3602f', pos: [O.x, 0.875, mz - 0.55] })
  parts.push({ geo: box(2.1, 0.16, 1.2), color: COL.icing, pos: [O.x, 1.8, mz - 0.55] })
  parts.push({ geo: new THREE.TorusGeometry(0.74, 0.13, 6, 16, Math.PI), color: COL.icing, pos: [O.x, 1.0, mz + 0.05] })
  parts.push({ geo: box(1.36, 1.0, 0.05), color: '#ff8a3a', glow: true, intensity: 1.7, pos: [O.x, 0.5, mz + 0.02] })
  parts.push({ geo: tilt(cyl(0.68, 0.68, 0.04, 16), Math.PI / 2), color: '#d2481c', glow: true, intensity: 1.4, pos: [O.x, 1.0, mz] })
  for (let i = 0; i < 7; i++) parts.push({ geo: gumdropGeo(8), color: i % 2 ? '#ff6a1a' : '#ffb03a', glow: true, intensity: 2.6, pos: [O.x - 0.54 + i * 0.18, 0.0, mz + 0.15], scale: 0.22 + (i % 3) * 0.03 })
  parts.push({ geo: new THREE.TorusGeometry(O.r + 0.02, 0.16, 5, 30), color: COL.icing, pos: [O.x, 0.18, O.z], rot: [Math.PI / 2, 0, 0] })
  // the log store: cinnamon sticks
  const stick = paintFaces(cyl(0.13, 0.13, 1.6, 8), (c, _n, out) => out.set(((Math.atan2(c.z, c.x) / (Math.PI * 2) + c.y * 1.3) % 1 + 1) % 1 < 0.5 ? '#9a5a2e' : '#7a4322'))
  for (let i = 0; i < 9; i++) {
    const row = i < 4 ? 0 : i < 7 ? 1 : 2
    const k = i < 4 ? i : i < 7 ? i - 4 : i - 7
    parts.push({ geo: stick, pos: [12.3 + k * 0.27 + row * 0.135, 0.13 + row * 0.235, -3.0], rot: [Math.PI / 2, 0, 0] })
  }

  // ---- the name sign's board (posts are candy; the text is drawn by the component)
  parts.push({ geo: box(4.9, 1.1, 0.2), color: COL.ginger, pos: [SIGN.x, 2.2, SIGN.z] }, { geo: box(5.1, 0.12, 0.26), color: COL.icing, pos: [SIGN.x, 2.8, SIGN.z] }, { geo: box(5.1, 0.12, 0.26), color: COL.icing, pos: [SIGN.x, 1.6, SIGN.z] })

  // ---- the rolling pin on its sheet of dough
  {
    const P = PIN
    const c = Math.cos(P.ry), s = Math.sin(P.ry)
    const along = (d: number, y: number): V3 => [P.x + c * d, y, P.z - s * d]
    const barrel = paintFaces(new THREE.CylinderGeometry(0.75, 0.75, 4.6, 26, 8), (p, n, out) => {
      if (Math.abs(n.y) > 0.5) return void out.set('#c99252')
      out.set(Math.floor((p.y + 2.3) / 0.575) % 2 ? '#e8bb7a' : '#e0b06c')
    })
    parts.push({ geo: barrel, pos: along(0, 0.86), rot: [0, P.ry, Math.PI / 2] })
    for (const e of [-1, 1]) {
      parts.push({ geo: cyl(0.26, 0.3, 1.1, 14), color: '#c99252', pos: along(e * 2.85, 0.86), rot: [0, P.ry, Math.PI / 2] })
      parts.push({ geo: sph(0.36, 14, 10), color: '#b9773f', pos: along(e * 3.5, 0.86), rot: [0, P.ry, Math.PI / 2], scale: [1, 0.8, 1] })
    }
  }

  // ---- the chef statue
  parts.push({ geo: chefBody().solid!, pos: [CHEF.x, 0, CHEF.z], rot: [0, CHEF.ry, 0] })

  // ---- the flour mill: a tapering gingerbread tower, a door toward the plaza, windows, the sails' axle
  {
    const Ml = MILL
    parts.push({ geo: cyl(millR(Ml.h), Ml.r, Ml.h, 26), color: g, pos: [Ml.x, Ml.h / 2, Ml.z] })
    parts.push({ geo: cyl(Ml.r + 0.1, Ml.r + 0.14, 0.3, 26), color: COL.gingerDark, pos: [Ml.x, 0.15, Ml.z] })
    for (const y of [0.42, 4.3, Ml.h - 0.14]) parts.push({ geo: new THREE.TorusGeometry(millR(y) + 0.05, 0.11, 5, 28), color: COL.icing, pos: [Ml.x, y, Ml.z], rot: [Math.PI / 2, 0, 0] })
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, rr = millR(Ml.h - 0.4) + 0.03
      parts.push({ geo: drip, color: COL.icing, pos: [Ml.x + Math.cos(a) * rr, Ml.h - 0.42, Ml.z + Math.sin(a) * rr], scale: [0.9, i % 2 ? 1.3 : 2.0, 0.9] })
    }
    const at = frameAt(Ml.x, Ml.z + millR(0.8) + 0.04, 0)
    parts.push({ geo: box(1.05, 1.7, 0.1), color: '#4e2a1a', pos: at(0, 0.85, 0) })
    parts.push({ geo: tilt(cyl(0.525, 0.525, 0.1, 14), Math.PI / 2), color: '#4e2a1a', pos: at(0, 1.7, 0) })
    parts.push({ geo: new THREE.TorusGeometry(0.6, 0.08, 5, 14, Math.PI), color: COL.icing, pos: at(0, 1.7, 0.06) })
    parts.push({ geo: sph(0.06, 6, 4), color: '#ffd23f', pos: at(0.32, 0.95, 0.08) })
    for (const [a, y] of [[Math.PI / 2 + 0.95, 3.3], [Math.PI / 2 - 0.95, 5.2], [Math.PI / 2 + 2.3, 5.8], [-Math.PI / 2, 3.6]] as [number, number][]) {
      const rr = millR(y) + 0.02
      parts.push(...windowParts(Ml.x + Math.cos(a) * rr, y, Ml.z + Math.sin(a) * rr, faceOut(a), 0.75, 0.95, '#3fbf6f'))
    }
    parts.push({ geo: tilt(cyl(0.17, 0.2, 1.0, 10), Math.PI / 2), color: '#6b3b22', pos: [MILL_HUB[0], MILL_HUB[1], MILL_HUB[2] - 0.45] })
    for (const [dx, dz, s0, ry] of [[1.45, 0.75, 0.42, 0.3], [2.0, 0.25, 0.36, -0.4], [1.85, 1.05, 0.3, 1.0]] as number[][])
      parts.push({ geo: sph(1, 10, 7), color: '#e6d3a6', pos: [Ml.x + dx, s0 * 0.75, Ml.z + Ml.r + dz], scale: [s0, s0 * 1.3, s0 * 0.9], rot: [0, ry, 0] })
  }

  // ---- icing drifts against the walls
  for (const [x, z, sx, sz, ry] of [
    [-3.6, -6.5, 1.5, 0.6, 0],
    [0.9, -6.45, 1.1, 0.55, 0.1],
    [3.9, -6.5, 1.3, 0.6, -0.1],
    [-5.5, -4.6, 0.6, 1.4, 0],
    [-5.45, -1.6, 0.5, 0.9, 0],
    [5.45, -0.4, 0.5, 1.0, 0],
    [-8.4, -0.6, 1.0, 0.7, 0.8],
    [-5.0, 2.9, 0.7, 0.5, 0.3],
    [11.6, -5.4, 1.2, 0.8, 0.6],
    [6.6, -5.6, 0.9, 0.7, -0.5],
  ] as number[][])
    parts.push({ geo: sph(1, 12, 6), color: COL.icing, pos: [x, -0.05, z], scale: [sx, 0.32, sz], rot: [0, ry, 0] })

  // ---- the cookie cooling rack out the back, cookies leaning on the wall, flour sacks
  {
    const at = frameAt(-2.6, -10.2, 0.2)
    parts.push({ geo: paintFaces(new THREE.BoxGeometry(4.2, 0.36, 1.3, 8, 2, 1), (c, _n, out) => out.set(Math.floor((c.x + 2.1) / 0.525) % 2 ? COL.wafer : '#f6d9a4')), pos: at(0, 0.18, 0), rot: [0, 0.2, 0] })
    const cookie = cookieWholeProp().solid!
    for (const [lx, lean] of [[-1.35, 0.06], [0, -0.05], [1.35, 0.08]] as [number, number][]) parts.push({ geo: cookie, pos: at(lx, 0.32, 0), rot: [lean, 0.2, 0], scale: 0.9 })
    parts.push({ geo: cookie, pos: [3.2, -0.05, -6.85], rot: [-0.32, 0, 0.05], scale: 0.85 })
    parts.push({ geo: cookie, pos: [-1.6, -0.05, -6.9], rot: [-0.36, 0.15, -0.04], scale: 0.75 })
    for (const [x, z, s, ry] of [[1.0, -9.0, 0.42, 0.3], [1.7, -8.6, 0.36, -0.4], [1.35, -9.8, 0.38, 1.1]] as number[][])
      parts.push({ geo: sph(1, 10, 7), color: '#e6d3a6', pos: [x, s * 0.75, z], scale: [s, s * 1.3, s * 0.9], rot: [0, ry, 0] })
  }

  // ---- big frost things round the pad: ice-cream-cone trees and giant cupcakes
  for (const [kind, x, z, s, col] of big()) {
    if (kind === 'cone') put(parts, 'cone', coneTreeProp(), col, [x, -0.08, z], x * 0.7 + z, s)
    else if (kind === 'cupcake') put(parts, 'cup', cupcakeProp(), col, [x, -0.05, z], x + z * 0.3, s)
  }
  return build(parts)
}

// ---- the roof (plain material: the wafer shingles keep their colours) -----------------------------------------------
export function roof(): Prop {
  const yc = (EAVE + RIDGE) / 2 + 0.06
  const sh = shingles(W + 2 * OVER + 0.2, SLOPE + 0.25)
  const parts: CPart[] = [
    { geo: sh, pos: [0, yc, ZC + HALF / 2], rot: [PITCH, 0, 0] },
    { geo: sh, pos: [0, yc, ZC - HALF / 2], rot: [-PITCH, Math.PI, 0] },
    // ridge roll of icing
    { geo: cyl(0.28, 0.28, W + 2 * OVER + 0.4, 12), color: ICE, pos: [0, RIDGE + 0.22, ZC], rot: [0, 0, Math.PI / 2] },
  ]
  // icing barge boards up the gable edges
  for (const x of [-(W / 2 + OVER + 0.2), W / 2 + OVER + 0.2])
    for (const side of [1, -1]) parts.push({ geo: box(0.24, 0.26, SLOPE + 0.3), color: ICE, pos: [x, yc + 0.12, ZC + (side * HALF) / 2], rot: [side * PITCH, 0, 0] })
  // icicle drips along both eaves
  const drip = sph(0.17, 6, 5)
  const rand = grng(5)
  for (const side of [1, -1])
    for (let i = 0; i < 30; i++)
      parts.push({ geo: drip, color: ICE, pos: [-(W / 2 + OVER) + i * ((W + 2 * OVER) / 29), EAVE - 0.08, ZC + side * (HALF + 0.03)], scale: [1, 1.4 + rand() * 1.6, 0.8] })
  // the dormer's little roof, running back into the main roof
  const dz = 1.4
  const dslope = Math.atan(1.05 / 1.6)
  for (const s of [1, -1]) {
    parts.push({ geo: box(2.3, 0.2, 3.5), color: '#ffb3cf', pos: [s * 0.95, 7.24, dz - 1.5], rot: [0, 0, -s * dslope] })
    parts.push({ geo: box(2.3, 0.12, 3.5), color: ICE, pos: [s * 0.92, 7.38, dz - 1.5], rot: [0, 0, -s * dslope] })
  }
  for (let i = 0; i < 9; i++) {
    const x = -1.8 + i * 0.45
    parts.push({ geo: drip, color: ICE, pos: [x, 6.62 + (1 - Math.abs(x) / 1.9) * 1.1, dz + 0.27], scale: [0.8, 1.6, 0.7] })
  }
  // the tower's swirled frosting roof with sprinkles and a cherry
  const T = TOWER
  const prof: [number, number][] = [[T.r + 0.55, 0], [T.r + 0.62, 0.4], [T.r + 0.25, 1.05], [T.r - 0.15, 1.45], [T.r - 0.05, 1.85], [T.r - 0.55, 2.5], [T.r - 0.95, 3.2], [T.r - 1.25, 3.85], [0.42, 4.5], [0.14, 4.95], [0, 5.05]]
  const ty = T.wall - 0.2
  parts.push({ geo: swirlLathe(prof, 26, 7, 0.06, 1.6), color: '#ffb8d2', pos: [T.x, ty, T.z] })
  parts.push({ geo: new THREE.RingGeometry(T.r - 0.1, T.r + 0.6, 26), color: '#f2a0bf', pos: [T.x, ty + 0.01, T.z], rot: [Math.PI / 2, 0, 0] })
  // a candy-cane spire out of the swirl's peak, the cherry on its tip
  const spire = paintFaces(new THREE.ConeGeometry(0.36, 2.9, 14, 10), (c, _n, out) => out.set((((Math.atan2(c.z, c.x) / (Math.PI * 2)) + c.y * 0.85) % 1 + 1) % 1 < 0.5 ? '#e8344e' : '#fffaf5'))
  parts.push({ geo: spire, pos: [T.x, ty + 4.25 + 1.45, T.z] })
  parts.push({ geo: new THREE.TorusGeometry(0.4, 0.09, 6, 18), color: ICE, pos: [T.x, ty + 4.4, T.z], rot: [Math.PI / 2, 0, 0] })
  parts.push({ geo: sph(0.3, 14, 10), color: '#d81f3c', pos: [T.x, ty + 7.32, T.z] })
  parts.push({ geo: planarTube([[0, 0], [0.08, 0.3], [0.26, 0.55]], 0.04, 5, (_s, _a, o) => o.set('#5a7a2a')), pos: [T.x, ty + 7.55, T.z] })
  const spr = new THREE.CapsuleGeometry(0.05, 0.28, 1, 4)
  for (let i = 0; i < 46; i++) {
    const t = 0.08 + rand() * 0.78
    const k = Math.min(prof.length - 2, Math.floor(t * (prof.length - 1)))
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]
    const f = rand(), a = rand() * Math.PI * 2
    const rr = (r0 + (r1 - r0) * f) * 1.04, yy = y0 + (y1 - y0) * f
    parts.push({ geo: spr, color: GUMS[i % GUMS.length], pos: [T.x + Math.cos(a) * rr, ty + yy + 0.06, T.z + Math.sin(a) * rr], rot: [rand() * 3, rand() * 3, rand() * 3] })
  }
  // the mill's cap: a mint frosting swirl with a gumdrop on top
  {
    const r0 = millR(MILL.h)
    const mp: [number, number][] = [[r0 + 0.5, 0], [r0 + 0.55, 0.35], [r0 + 0.15, 0.9], [r0 - 0.25, 1.4], [r0 - 0.7, 2.1], [r0 - 1.15, 2.7], [0.45, 3.25], [0.15, 3.6], [0, 3.68]]
    const cy0 = MILL.h - 0.2
    parts.push({ geo: swirlLathe(mp, 24, 6, 0.06, 1.4), color: '#b8f0d8', pos: [MILL.x, cy0, MILL.z] })
    parts.push({ geo: new THREE.RingGeometry(r0 - 0.1, r0 + 0.52, 24), color: '#9fe0c4', pos: [MILL.x, cy0 + 0.01, MILL.z], rot: [Math.PI / 2, 0, 0] })
    parts.push({ geo: gumdropGeo(10), color: '#e8344e', pos: [MILL.x, cy0 + 3.55, MILL.z], scale: 0.5 })
  }
  // striped awnings over the two front windows
  for (const x of [-3.2, 3.2]) {
    const c = x < 0 ? '#e8344e' : '#3fbf6f'
    const aw = paintFaces(new THREE.BoxGeometry(2.1, 0.05, 1.1, 8, 1, 1), (p, _n, out) => out.set(Math.floor((p.x + 1.05) / 0.2625) % 2 ? '#fff6ee' : c))
    parts.push({ geo: aw, pos: [x, 3.08, 2.66], rot: [0.45, 0, 0] })
    for (let i = 0; i < 8; i++) parts.push({ geo: sph(0.13, 6, 4), color: i % 2 ? '#fff6ee' : c, pos: [x - 0.92 + i * 0.263, 2.82, 3.16], scale: [1, 1.2, 0.4] })
  }
  // bunting from the eaves and the dormer out to the lamps, and across the path's mouth
  const lampTop = (i: number): V3 => [LAMPS[i][0], 3.42, LAMPS[i][1]]
  parts.push({ geo: bunting([-5.3, 4.0, 2.7], lampTop(5), 0.7, 0) })
  parts.push({ geo: bunting([5.3, 4.0, 2.7], lampTop(6), 0.6, 2) })
  parts.push({ geo: bunting([-0.9, 6.55, 1.62], lampTop(0), 1.1, 4) })
  parts.push({ geo: bunting([0.9, 6.55, 1.62], lampTop(1), 1.1, 1) })
  parts.push({ geo: bunting(lampTop(0), lampTop(1), 0.45, 3) })
  return build(parts)
}

// ---- candy trim and the big candies (candy material, shadows) ---------------------------------------------------------
export function candyTrim(): Prop {
  const parts: CPart[] = []
  // candy-cane door posts
  const post = caneGeo({ h: 2.75, k: 0.28, r: 0.13, along: 18, radial: 7, red: '#e8344e', pitch: 0.55 })
  parts.push({ geo: post, pos: [-1.85, 0, 2.55] }, { geo: post, pos: [1.85, 0, 2.55], rot: [0, Math.PI, 0] })
  // gumdrops: the ridge, along the front and the sides, over the dormer
  const gum = gumdropGeo(10)
  for (let i = 0; i < 11; i++) parts.push({ geo: gum, color: GUMS[i % GUMS.length], pos: [-5.5 + i * 1.1, RIDGE + 0.42, ZC], scale: 0.55 })
  for (let i = 0; i < 14; i++) {
    const x = i < 7 ? -4.85 + i * 0.52 : 1.75 + (i - 7) * 0.52
    parts.push({ geo: gum, color: GUMS[(i * 2) % GUMS.length], pos: [x, 0, 2.38], scale: 0.32 })
  }
  for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) if (sx > 0 || i > 3) parts.push({ geo: gum, color: GUMS[(i + (sx > 0 ? 3 : 0)) % GUMS.length], pos: [sx * 5.36, 0, 1.6 - i * 0.66], scale: 0.32 })
  parts.push({ geo: gum, color: '#ffd23f', pos: [0, 7.74, 1.56], scale: 0.42 })
  // peppermints on the facade and the gables
  const mint = swirlDisc(1, 0.12, 16, 2, ['#fffaf5', '#e8344e'], 8, 0.5)
  const gmint = swirlDisc(1, 0.12, 16, 2, ['#fffaf5', '#3fbf6f'], 8, 0.5)
  for (const [x, y, r, gr] of [[-4.45, 3.55, 0.3, 0], [-2.0, 3.6, 0.24, 1], [2.0, 3.6, 0.24, 1], [4.45, 3.55, 0.3, 0]] as [number, number, number, number][])
    parts.push({ geo: gr ? gmint : mint, pos: [x, y, 2.24], scale: r })
  parts.push({ geo: mint, pos: [W / 2 + 0.24, H + 1.4, ZC], rot: [0, Math.PI / 2, 0], scale: 0.7 }, { geo: gmint, pos: [-W / 2 - 0.24, H + 1.4, ZC], rot: [0, Math.PI / 2, 0], scale: 0.7 })
  // lollipops by the door
  parts.push({ geo: cyl(0.05, 0.05, 2.4, 6), color: '#fffaf5', pos: [-2.6, 1.2, 3.1] }, { geo: swirlDisc(0.55, 0.14, 18, 4, ['#fffaf5', '#ff4f86', '#fffaf5', '#9b6bff'], 2, 1.2), pos: [-2.6, 2.5, 3.1] })
  parts.push({ geo: cyl(0.04, 0.04, 1.9, 6), color: '#fffaf5', pos: [2.4, 0.95, 3.0] }, { geo: swirlDisc(0.42, 0.12, 16, 3, ['#fffaf5', '#2fb36a', '#fffaf5', '#ffbf1f'], 2, 1.2), pos: [2.4, 1.95, 3.0] })
  // the bakehouse chimney: a striped candy stick, and gumdrops round the dome
  const O = OVEN
  parts.push({ geo: caneGeo({ h: 4.85, k: 0, r: 0.42, along: 12, radial: 12, red: '#e8344e', pitch: 1.3, hook: false }), pos: [OVEN_SMOKE[0], 3.0, OVEN_SMOKE[2]] })
  parts.push({ geo: new THREE.TorusGeometry(0.5, 0.12, 6, 16), color: '#fffaf5', pos: [OVEN_SMOKE[0], 7.82, OVEN_SMOKE[2]], rot: [Math.PI / 2, 0, 0] })
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.5) continue
    parts.push({ geo: gum, color: GUMS[i % GUMS.length], pos: [O.x + Math.cos(a) * (O.r + 0.3), 0, O.z + Math.sin(a) * (O.r + 0.3)], scale: 0.4 })
  }
  // the name sign's candy-cane posts and its gumdrops
  const sp = caneGeo({ h: 3.0, k: 0.25, r: 0.12, along: 16, radial: 7, red: '#e8344e', pitch: 0.5 })
  parts.push({ geo: sp, pos: [SIGN.x - 2.35, -0.05, SIGN.z] }, { geo: sp, pos: [SIGN.x + 2.35, -0.05, SIGN.z], rot: [0, Math.PI, 0] })
  for (let i = 0; i < 8; i++) parts.push({ geo: gum, color: GUMS[i % GUMS.length], pos: [SIGN.x - 2.1 + i * 0.6, 2.84, SIGN.z], scale: 0.3 })
  // the sleigh
  parts.push({ geo: sleigh().solid!, pos: [SLEIGH.x, 0, SLEIGH.z], rot: [0, SLEIGH.ry, 0] })
  // licorice lamps, crooks over the plaza
  for (const [x, z] of LAMPS) put(parts, 'lamp', lampProp(), '#ffffff', [x, -0.05, z], Math.atan2(-(PLAZA.z - z), PLAZA.x - x))
  // the garden's gumdrop gate
  parts.push({ geo: gumdropGate(2.6).solid!, pos: [GARDEN.x + GARDEN.r, 0, GARDEN.z], rot: [0, Math.PI / 2, 0] })
  // the sweet stalls by the path
  for (const [x, z, yaw, kind] of STALLS) parts.push({ geo: stall(kind).solid!, pos: [x, 0, z], rot: [0, yaw, 0] })
  // big canes and lollipops round the pad
  for (const [kind, x, z, s, col] of big()) {
    if (kind === 'cane') put(parts, 'caneT', caneTreeProp(), col, [x, -0.1, z], x + z, s)
    else if (kind === 'lolly') put(parts, 'lolly', lollyProp(), col, [x, -0.12, z], x * 0.3 + z, s)
  }
  return build(parts)
}

// ---- the plaza (plain, flat, always drawn) -----------------------------------------------------------------------------
export function plaza(): Prop {
  const parts: CPart[] = []
  const P = PLAZA
  // the circle is cut off where it meets the hall's front (nothing of the plaza runs in under the door)
  const FRONT = 2.25
  const cut = (x: number, z: number) => (Math.abs(x) < 5.6 ? Math.max(z, FRONT) : z)
  // grout under everything (a fan, clipped at the front), a peppermint medallion under the fountain
  {
    const g: number[] = []
    const n = 72, R = P.r + 0.12
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2
      const x0 = P.x + Math.cos(a0) * R, x1 = P.x + Math.cos(a1) * R
      g.push(P.x, 0.015, P.z, x1, 0.015, cut(x1, P.z + Math.sin(a1) * R), x0, 0.015, cut(x0, P.z + Math.sin(a0) * R))
    }
    const grout = new THREE.BufferGeometry()
    grout.setAttribute('position', new THREE.Float32BufferAttribute(g, 3))
    grout.computeVertexNormals()
    parts.push({ geo: grout, color: '#a3703f' })
  }
  parts.push({ geo: swirlDisc(3.3, 0.04, 48, 4, ['#fffaf5', '#ff8fb7'], 12, 0.5), pos: [P.x, 0.03, P.z], rot: [-Math.PI / 2, 0, 0] })
  // a caramel threshold under the open doors
  parts.push({ geo: box(2.62, 0.06, 0.5), color: '#d29a55', pos: [0, 0.03, 2.05] })
  // caramel slabs in rings
  const pos: number[] = []
  const cols: number[] = []
  const tones = ['#e9b76f', '#e4ae63', '#edbe79', '#e1a95f', '#f0c487', '#dca05a'].map((c) => new THREE.Color(c))
  const edges = [3.3, 4.2, 5.1, 6.0, 6.9, 7.8, 8.7, 9.6, P.r]
  const y = 0.035, gap = 0.04
  const pt = (r: number, a: number): V3 => {
    const x = P.x + Math.cos(a) * r
    return [x, y, cut(x, P.z + Math.sin(a) * r)]
  }
  for (let k = 0; k < edges.length - 1; k++) {
    const r0 = edges[k] + gap, r1 = edges[k + 1] - gap
    const n = Math.round((Math.PI * (r0 + r1)) / 0.95)
    const off = k % 2 ? 0.5 : 0
    for (let i = 0; i < n; i++) {
      const a0 = ((i + off) / n) * Math.PI * 2 + gap / r0, a1 = ((i + 1 + off) / n) * Math.PI * 2 - gap / r0
      const a = pt(r0, a0), b = pt(r1, a0), c = pt(r1, a1), d = pt(r0, a1)
      pos.push(...a, ...c, ...b, ...a, ...d, ...c)
      const h = Math.abs(Math.sin(k * 91.7 + i * 13.3) * 43758.5) % 1
      const col = tones[Math.floor(h * tones.length)]
      for (let q = 0; q < 6; q++) cols.push(col.r, col.g, col.b)
    }
  }
  const slabs = new THREE.BufferGeometry()
  slabs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  slabs.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  slabs.computeVertexNormals()
  parts.push({ geo: slabs })
  // an icing curb round the edge, open where the plaza meets the hall
  {
    const R = P.r + 0.1
    const a0 = Math.asin((FRONT - P.z) / R) // where the curb meets the front line (angles from +X toward +Z)
    const arc = Math.PI * 2 - (Math.PI - 2 * Math.abs(a0))
    const curb = tilt(new THREE.TorusGeometry(R, 0.12, 5, 96, arc), Math.PI / 2)
    parts.push({ geo: curb, color: '#fffaf5', pos: [P.x, 0.03, P.z], rot: [0, -a0, 0], scale: [1, 0.8, 1] })
  }
  // biscuit stepping stones to the bakehouse and into the garden
  const biscuit = cyl(0.45, 0.45, 0.06, 16)
  for (const [x, z] of [[6.0, 2.9], [6.9, 2.1], [7.8, 1.35], [8.7, 0.6]]) parts.push({ geo: biscuit, color: '#d39a58', pos: [x, 0.03, z] })
  for (const [x, z] of [[GARDEN.x + 3.3, GARDEN.z + 0.1], [GARDEN.x + 2.3, GARDEN.z - 0.2], [GARDEN.x + 1.4, GARDEN.z + 0.25]]) parts.push({ geo: biscuit, color: COL.cookie, pos: [x, 0.03, z], scale: [0.9, 1, 0.9] })
  TRAILS.forEach(([x, z], i) => parts.push({ geo: biscuit, color: i % 2 ? '#d39a58' : COL.cookie, pos: [x, 0.03, z], scale: [0.85, 1, 0.85], rot: [0, i, 0] }))
  return build(parts)
}

// ---- the hot-cocoa fountain --------------------------------------------------------------------------------------------
export function fountain(): { base: Prop; flow: THREE.BufferGeometry; pools: THREE.BufferGeometry } {
  const F = FOUNTAIN
  const basin = paintFaces(lathe([[2.35, 0], [2.5, 0.08], [2.55, 0.5], [2.62, 0.6], [2.5, 0.67], [2.32, 0.62], [2.26, 0.45], [0.3, 0.42]], 44), (c, n, out) => {
    const r = Math.hypot(c.x, c.z)
    if (c.y > 0.56) return void out.set('#fffaf5')
    if (r < 2.3 || n.y > 0.5) return void out.set('#4a2716')
    const a = Math.atan2(c.z, c.x) / (Math.PI * 2)
    out.set(Math.floor(((a + 1) % 1) * 22) % 2 ? '#ffc2d6' : '#fff3dc')
  })
  const bowl = (r: number, y0: number, h: number) =>
    paintFaces(lathe([[0.2, y0], [r * 0.35, y0 + 0.03], [r * 0.75, y0 + h * 0.45], [r, y0 + h * 0.85], [r * 1.05, y0 + h], [r * 0.93, y0 + h * 1.03], [r * 0.7, y0 + h * 0.75], [0.2, y0 + h * 0.6]], 32), (c, _n, out) => {
      out.set(c.y > y0 + h * 0.93 && Math.hypot(c.x, c.z) > r * 0.9 ? '#ff9fc0' : '#fff3dc')
    })
  const parts: CPart[] = [
    { geo: basin },
    { geo: new THREE.TorusGeometry(2.56, 0.11, 6, 64), color: '#fffaf5', pos: [0, 0.64, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: caneGeo({ h: 1.05, k: 0, r: 0.3, along: 6, radial: 14, red: '#e8344e', pitch: 0.9, hook: false }), pos: [0, 0.4, 0] },
    { geo: bowl(1.25, 1.36, 0.42) },
    // candy rims the cocoa rolls out from under
    { geo: new THREE.TorusGeometry(1.27, 0.065, 6, 44), color: '#ff8fb8', pos: [0, 1.795, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: caneGeo({ h: 0.85, k: 0, r: 0.17, along: 5, radial: 12, red: '#3fbf6f', pitch: 0.7, hook: false }), pos: [0, 1.7, 0] },
    { geo: bowl(0.68, 2.45, 0.3) },
    { geo: new THREE.TorusGeometry(0.69, 0.045, 6, 32), color: '#ff8fb8', pos: [0, 2.76, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: swirlLathe(FROSTING_PROFILE.map(([a, b]) => [a * 0.36, (b - 0.83) * 0.36] as [number, number]), 14, 5, 0.06, 6), color: '#ffb3cf', pos: [0, 2.66, 0] },
    { geo: sph(0.1, 8, 6), color: '#d81f3c', pos: [0, 3.06, 0] },
  ]
  // gumdrops round the basin's foot
  const gum = gumdropGeo(10)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    parts.push({ geo: gum, color: GUMS[i % GUMS.length], pos: [Math.cos(a) * 2.62, -0.02, Math.sin(a) * 2.62], scale: 0.3 })
  }
  const base = build(parts.map((p) => ({ ...p, pos: [(p.pos?.[0] ?? 0) + F.x, p.pos?.[1] ?? 0, (p.pos?.[2] ?? 0) + F.z] as V3 })))

  // flowing cocoa: a flared sheet rolling off each bowl's rim into the one below (milk-chocolate light where it leaves
  // the lip, deeper where it lands; uv.y runs downhill for the pour shader's streaks), and the three pools, drawn
  // apart on the matte pour so a low sun can't glaze them into caramel (uv.y runs outward)
  const lipC = new THREE.Color('#d49a64'), footC = new THREE.Color('#a4663d'), poolC = new THREE.Color('#7e482c')
  const tint = new THREE.Color()
  /** A sheet leaving the rim at (r0, y0) and falling like a thrown curtain (r linear, y quadratic) to (r1, y1). */
  const sheet = (r0: number, y0: number, r1: number, y1: number, seg: number) => {
    const rows = 9
    const prof: [number, number][] = []
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      prof.push([r0 + (r1 - r0) * t, y0 - (y0 - y1) * t * t])
    }
    const g = lathe(prof, seg)
    const len = Math.hypot(r1 - r0, y0 - y1) * 1.15, around = Math.PI * (r0 + r1) * 4
    const uv = g.attributes.uv as THREE.BufferAttribute, n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i <= seg; i++)
      for (let j = 0; j <= rows; j++) {
        const k = i * (rows + 1) + j, t = j / rows
        uv.setXY(k, (i / seg) * around, t * len * 0.35)
        tint.copy(lipC).lerp(footC, Math.min(1, t * 1.4))
        col.set([tint.r, tint.g, tint.b], k * 3)
      }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.translate(F.x, 0, F.z)
    return g
  }
  const disc = (r: number, y: number, seg: number) => {
    const p: number[] = [], nrm: number[] = [], uv: number[] = [], c: number[] = []
    const rings = 3
    const v = (rr: number, a: number) => {
      p.push(F.x + Math.cos(a) * rr, y, F.z + Math.sin(a) * rr)
      nrm.push(0, 1, 0)
      uv.push((a / (Math.PI * 2)) * seg * 0.25, rr * 0.45)
      c.push(poolC.r, poolC.g, poolC.b)
    }
    for (let k = 0; k < rings; k++) {
      const r0 = (k / rings) * r, r1 = ((k + 1) / rings) * r
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2
        v(r0, a0), v(r1, a1), v(r1, a0)
        if (k > 0) v(r0, a0), v(r0, a1), v(r1, a1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    return g
  }
  const flow = mergeGeometries([sheet(0.735, 2.74, 1.0, 1.72, 32), sheet(1.335, 1.77, 1.86, 0.48, 44)], false)
  const pools = mergeGeometries([disc(0.58, 2.69, 20), disc(1.1, 1.71, 28), disc(2.28, 0.47, 44)], false)
  if (!flow || !pools) throw new Error('bakery: could not merge the fountain')
  flow.computeBoundingSphere()
  pools.computeBoundingSphere()
  return { base, flow, pools }
}

// ---- café sets (instanced: the parasol and one stool take the instance colour) -----------------------------------------
export function cafeSet(): Prop {
  const stripe = (a: number) => Math.floor(((a / (Math.PI * 2)) * 16 + 16) % 16) % 2
  const canopy = paintFaces(new THREE.ConeGeometry(1.6, 0.62, 16, 1, true), (c, _n, out) => out.set(stripe(Math.atan2(c.z, c.x)) ? '#fffaf5' : M))
  const under = paintFaces(new THREE.CircleGeometry(1.6, 16), (c, _n, out) => out.set(stripe(Math.atan2(c.y, c.x)) ? '#fff0f4' : M2))
  const stool = lathe([[0, 0], [0.22, 0], [0.27, 0.04], [0.28, 0.12], [0.28, 0.42], [0.26, 0.48], [0.21, 0.52], [0, 0.52]], 12)
  const parts: CPart[] = [
    { geo: cyl(0.78, 0.78, 0.09, 20), color: COL.cookie, pos: [0, 0.76, 0] },
    { geo: cyl(0.7, 0.7, 0.02, 20), color: '#fffaf5', pos: [0, 0.815, 0] },
    { geo: cyl(0.05, 0.06, 0.74, 6), color: '#fffaf5', pos: [0, 0.37, 0] },
    { geo: cyl(0.3, 0.36, 0.06, 12), color: '#fffaf5', pos: [0, 0.03, 0] },
    { geo: cyl(0.035, 0.035, 1.95, 6), color: '#fffaf5', pos: [0, 1.75, 0] },
    { geo: canopy, pos: [0, 2.75, 0] },
    { geo: under, pos: [0, 2.44, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: sph(0.08, 6, 5), color: M, pos: [0, 3.1, 0] },
  ]
  // a fringe of little teardrop tassels round the rim
  const tassel = sph(0.07, 10, 7)
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2
    parts.push({ geo: tassel, color: i % 2 ? '#fffaf5' : M, pos: [Math.cos(a) * 1.57, 2.35, Math.sin(a) * 1.57], scale: [1, 1.7, 1] })
  }
  ;[0.5, 2.6, 4.5].forEach((a, i) => parts.push({ geo: stool, color: i === 1 ? M3 : i ? '#ffd6e6' : '#fffaf8', pos: [Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18] }))
  // on the table: a two-tier cake stand of macarons, cups of cocoa, a cupcake, a stack of macarons
  parts.push({ geo: cyl(0.025, 0.025, 0.3, 6), color: '#d9dce6', pos: [-0.25, 0.97, 0.1] })
  const mac = cyl(0.045, 0.045, 0.05, 8)
  const macC = ['#ffb3cf', '#b8f0d8', '#ffe27a', '#d9b8ff']
  for (const [y, r] of [[0.84, 0.26], [1.05, 0.18]] as [number, number][]) {
    parts.push({ geo: cyl(r, r, 0.02, 14), color: '#fffaf5', pos: [-0.25, y, 0.1] })
    const n = Math.round(r * 24)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      parts.push({ geo: mac, color: macC[i % 4], pos: [-0.25 + Math.cos(a) * r * 0.7, y + 0.04, 0.1 + Math.sin(a) * r * 0.7] })
    }
  }
  for (const [x, z] of [[0.38, 0.3], [0.3, -0.38]]) {
    parts.push({ geo: cyl(0.12, 0.12, 0.015, 10), color: '#fffaf5', pos: [x, 0.83, z] })
    parts.push({ geo: lathe([[0, 0], [0.05, 0], [0.08, 0.06], [0.09, 0.1]], 9), color: '#ff9fc0', pos: [x, 0.84, z] })
    parts.push({ geo: cyl(0.075, 0.075, 0.01, 9), color: '#6b3b22', pos: [x, 0.93, z] })
  }
  parts.push({ geo: pleatedWrapper(0.08, 0.1, 0.09, 6, '#ffc2d6', COL.cream), pos: [0.05, 0.82, -0.05] })
  parts.push({ geo: sph(0.1, 8, 6), color: M, pos: [0.05, 0.96, -0.05], scale: [1, 0.8, 1] })
  for (let i = 0; i < 3; i++) parts.push({ geo: mac, color: macC[i], pos: [-0.1, 0.85 + i * 0.055, -0.4] })
  return build(parts)
}

// ---- inside the hall and the small plain things outside (near only) ------------------------------------------------
export function inside(): { prop: Prop; glass: THREE.BufferGeometry } {
  const parts: CPart[] = []
  // pink-and-white checkered floor, a cream ceiling
  const floor = paintFaces(new THREE.BoxGeometry(9.7, 0.05, 7.7, 12, 1, 10), (c, n, out) => out.set(n.y > 0.5 ? ((Math.floor((c.x + 4.85) / 0.808) + Math.floor((c.z + 3.85) / 0.77)) % 2 ? '#ffd6e4' : '#fffaf5') : '#c98a55'))
  parts.push({ geo: floor, pos: [0, 0.025, ZC] }, { geo: box(9.7, 0.1, 7.7), color: '#fff0e0', pos: [0, H - 0.05, ZC] })
  // a pendant lamp: a glowing gumdrop on a licorice cord
  parts.push({ geo: cyl(0.015, 0.015, 0.7, 4), color: '#2a161c', pos: [0, H - 0.45, -2] })
  parts.push({ geo: gumdropGeo(12), color: '#ffc27a', glow: true, intensity: 2.4, pos: [0, H - 0.8, -2], rot: [Math.PI, 0, 0], scale: 0.5 })
  // the cold oven: brick with sooty insides, icing trim, an arched mouth, a hood and its stack to the ceiling
  const brick = '#b0583e', brickD = '#8e432f'
  parts.push(
    { geo: paintFaces(box(3, 0.95, 1.7), (_c, n, out) => out.set(n.y > 0.5 ? '#3a2016' : brick)), pos: [0, 0.475, -5] },
    { geo: paintFaces(box(0.85, 1, 1.7), (c, _n, out) => out.set(c.x > 0.42 ? '#4a2a1c' : brick)), pos: [-1.075, 1.45, -5] },
    { geo: paintFaces(box(0.85, 1, 1.7), (c, _n, out) => out.set(c.x < -0.42 ? '#4a2a1c' : brick)), pos: [1.075, 1.45, -5] },
    { geo: paintFaces(box(3, 0.9, 1.7), (_c, n, out) => out.set(n.y < -0.5 ? '#4a2a1c' : brick)), pos: [0, 2.4, -5] },
    { geo: box(1.3, 1.0, 0.1), color: '#2a160e', pos: [0, 1.45, -5.82] },
    { geo: new THREE.TorusGeometry(0.85, 0.09, 6, 16, Math.PI), color: brickD, pos: [0, 2.05, -4.12] },
    { geo: box(1.6, 0.1, 0.16), color: COL.icing, pos: [0, 0.9, -4.1] },
    { geo: box(3.1, 0.12, 1.8), color: COL.icing, pos: [0, 2.9, -5] },
    { geo: box(2.2, 0.8, 1.3), color: brickD, pos: [0, 3.35, -5.15] },
    { geo: box(0.9, 0.9, 0.9), color: brick, pos: [0, 4.15, -5.3] },
  )
  for (const [x, y] of [[-1.25, 0.3], [-0.6, 0.55], [0.4, 0.25], [1.1, 0.6], [-1.2, 1.3], [1.15, 1.6], [-0.95, 2.5], [0.2, 2.65], [1.0, 2.25]] as [number, number][])
    parts.push({ geo: box(0.36, 0.14, 0.06), color: '#c06a4c', pos: [x, y, -4.13] })
  // logs by the oven and a baker's peel
  const log = cyl(0.11, 0.11, 0.55, 7)
  for (const [x, y] of [[-2.15, 0.12], [-1.9, 0.12], [-2.4, 0.12], [-2.02, 0.33], [-2.28, 0.33], [-2.15, 0.54]] as [number, number][]) parts.push({ geo: log, color: '#8a5a3a', pos: [x, y, -5.45], rot: [Math.PI / 2, 0, 0] })
  parts.push({ geo: cyl(0.03, 0.03, 1.6, 6), color: '#c9a07a', pos: [1.75, 0.8, -4.0], rot: [0.18, 0, -0.12] }, { geo: box(0.4, 0.45, 0.03), color: '#c9a07a', pos: [1.86, 1.72, -3.84], rot: [0.18, 0, -0.12] })
  // the counter with its glass case of pastries, a tray, a rolling pin and a cash register
  parts.push(
    { geo: box(3.5, 1, 0.8), color: '#e8b7c8', pos: [-2.95, 0.5, -2.2] },
    { geo: box(3.6, 0.2, 0.06), color: COL.icing, pos: [-2.95, 0.85, -1.78] },
    { geo: box(3.6, 0.12, 0.06), color: '#ff9fc0', pos: [-2.95, 0.2, -1.78] },
    { geo: box(3.7, 0.08, 0.95), color: '#7a4a2b', pos: [-2.95, 1.04, -2.2] },
    { geo: box(2.36, 0.05, 0.6), color: '#7a4a2b', pos: [-3.35, 1.64, -2.12] },
  )
  for (let i = 0; i < 6; i++) parts.push({ geo: new THREE.TorusGeometry(0.07, 0.035, 6, 12), color: ['#ff8fb8', '#6b3a20', '#fff4e0'][i % 3], pos: [-4.3 + i * 0.36, 1.13, -2.05], rot: [Math.PI / 2, 0, 0] })
  for (let i = 0; i < 5; i++) {
    parts.push({ geo: cyl(0.06, 0.045, 0.08, 8), color: ['#f2c230', '#3aa6e0', '#e0304a', '#3fae4f', '#8b4fd0'][i], pos: [-4.25 + i * 0.42, 1.12, -2.3] })
    parts.push({ geo: sph(0.065, 8, 6), color: ['#fff4f8', '#ffb3d1', '#c48bff', '#fff4f8', '#8be0c0'][i], pos: [-4.25 + i * 0.42, 1.18, -2.3], scale: [1, 0.8, 1] })
  }
  for (let i = 0; i < 6; i++) parts.push({ geo: cyl(0.065, 0.065, 0.02, 10), color: '#8f5427', pos: [-1.86 + (i % 3) * 0.15, 1.1, -2.18 - Math.floor(i / 3) * 0.15] })
  parts.push({ geo: box(0.55, 0.03, 0.4), color: '#c9ccd6', pos: [-1.7, 1.095, -2.25] }, { geo: cyl(0.05, 0.05, 0.42, 10), color: '#e2b36c', pos: [-1.7, 1.14, -2.56], rot: [0, 0, Math.PI / 2] })
  parts.push({ geo: box(0.5, 0.32, 0.4), color: '#ff9fc0', pos: [-1.5, 1.24, -1.98] }, { geo: tilt(box(0.4, 0.16, 0.06), -0.4), color: '#fffaf5', pos: [-1.5, 1.46, -1.84] })
  // pastries in the glass case (which sits on the counter, drawn separately)
  for (let i = 0; i < 4; i++) {
    parts.push({ geo: pleatedWrapper(0.07, 0.09, 0.08, 6, '#ffc2d6', COL.cream), pos: [-4.2 + i * 0.55, 1.67, -2.12] })
    parts.push({ geo: sph(0.09, 8, 6), color: ['#ff9fc0', '#b8f0d8', '#fff3dc', '#d9b8ff'][i], pos: [-4.2 + i * 0.55, 1.79, -2.12], scale: [1, 0.85, 1] })
  }
  // bread shelves: the right wall and the back wall
  for (const z of [-1.0, -3.6]) parts.push({ geo: box(0.5, 2.25, 0.05), color: '#7a4a2b', pos: [4.6, 1.125, z] })
  for (const y of [0.5, 1.1, 1.7, 2.25]) parts.push({ geo: box(0.5, 0.05, 2.65), color: '#c9a07a', pos: [4.6, y, -2.3] })
  for (const x of [-4.7, -2.6]) parts.push({ geo: box(0.05, 2.25, 0.45), color: '#7a4a2b', pos: [x, 1.125, -5.62] })
  for (const y of [0.6, 1.25, 1.9]) parts.push({ geo: box(2.15, 0.05, 0.45), color: '#c9a07a', pos: [-3.65, y, -5.62] })
  const loaf = new THREE.CapsuleGeometry(0.1, 0.2, 3, 7)
  const breadC = ['#c98a45', '#b8742f', '#d9a35c', '#a8652a']
  for (const [row, y] of [0.5, 1.1, 1.7].entries())
    for (let i = 0; i < 8; i++) parts.push({ geo: loaf, color: breadC[(i + row) % 4], pos: [4.6, y + 0.1, -1.25 - i * 0.3], rot: [0, 0, Math.PI / 2] })
  for (const [row, y] of [0.6, 1.25, 1.9].entries())
    for (let i = 0; i < 5; i++) parts.push({ geo: sph(1, 9, 6), color: ['#c98a45', '#9a5a2a', '#e0b070'][(i + row) % 3], pos: [-4.45 + i * 0.4, y + 0.12, -5.62], scale: [0.17, 0.12, 0.17] })
  // flour barrels (the near one wide, open and full), sacks and spilled flour
  const hoops = (c: THREE.Vector3, out: THREE.Color) => out.set(Math.abs(c.y - 0.25) < 0.06 || Math.abs(c.y + 0.27) < 0.06 ? '#5a5d66' : '#8a5a36')
  parts.push({ geo: paintFaces(new THREE.CylinderGeometry(0.62, 0.58, 0.95, 18, 6, true), (c, _n, out) => hoops(c, out)), pos: [3.05, 0.475, -5.15] })
  parts.push({ geo: cyl(0.6, 0.6, 0.02, 18), color: '#fbf6ec', pos: [3.05, 0.84, -5.15] })
  parts.push({ geo: new THREE.TorusGeometry(0.62, 0.03, 4, 18), color: '#6b4426', pos: [3.05, 0.95, -5.15], rot: [Math.PI / 2, 0, 0] })
  for (const [x, z] of [[4.35, -4.3], [4.3, -5.35]]) parts.push({ geo: paintFaces(new THREE.CylinderGeometry(0.45, 0.42, 0.95, 14, 6), (c, _n, out) => hoops(c, out)), pos: [x, 0.475, z] })
  parts.push({ geo: cyl(0.46, 0.46, 0.05, 14), color: '#7a4a2b', pos: [2.25, 0.47, -4.45], rot: [0, 0.3, Math.PI / 2 - 0.25] })
  for (const [x, y, z, sx, sy, sz, ry] of [[1.95, 0.3, -5.45, 0.36, 0.55, 0.32, 0.4], [1.85, 0.24, -4.85, 0.32, 0.45, 0.28, -0.3], [3.75, 0.27, -3.75, 0.34, 0.5, 0.3, 0.8], [4.3, 1.2, -5.35, 0.26, 0.34, 0.24, 0.2]] as number[][])
    parts.push({ geo: sph(1, 9, 7), color: '#e6d3a6', pos: [x, y, z], scale: [sx, sy, sz], rot: [0, ry, 0] })
  parts.push({ geo: cyl(0.6, 0.6, 0.01, 14), color: '#fbf6ec', pos: [2.6, 0.056, -4.2] })
  // a café table inside with two marshmallow stools
  parts.push({ geo: cyl(0.45, 0.45, 0.05, 16), color: COL.cookie, pos: [2.9, 0.78, -0.1] }, { geo: cyl(0.05, 0.06, 0.76, 6), color: '#fffaf5', pos: [2.9, 0.38, -0.1] })
  const stool = lathe([[0, 0], [0.2, 0], [0.24, 0.04], [0.25, 0.12], [0.25, 0.4], [0.23, 0.46], [0.19, 0.5], [0, 0.5]], 10)
  parts.push({ geo: stool, color: '#ffd6e6', pos: [2.2, 0, 0.2] }, { geo: stool, color: '#fffaf8', pos: [3.5, 0, -0.5] })
  parts.push({ geo: lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.12, 0.13]], 10), color: '#ffc2d6', pos: [2.75, 0.81, -0.05] }, { geo: cyl(0.15, 0.15, 0.02, 10), color: '#fffaf5', pos: [3.05, 0.81, -0.2] })
  // the chocolate double doors, swung open inside
  const th = DOOR_SWING
  for (const s of [-1, 1]) parts.push({ geo: box(1.24, 2.9, 0.1), color: '#4e2a1a', pos: [s * (1.3 - 0.62 * Math.cos(th)), 1.47, 2 - 0.62 * Math.sin(th)], rot: [0, -s * th, 0] })
  // wall decor: a wreath on the left wall, gingerbread cookies on the back wall
  parts.push({ geo: new THREE.TorusGeometry(0.45, 0.12, 6, 16), color: '#3fbf6f', pos: [-4.8, 2.8, -0.6], rot: [0, Math.PI / 2, 0] })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    parts.push({ geo: sph(0.08, 6, 4), color: '#e8344e', pos: [-4.78, 2.8 + Math.sin(a) * 0.45, -0.6 + Math.cos(a) * 0.45] })
  }
  for (const x of [1.6, 2.4, 3.2]) parts.push({ geo: cyl(0.22, 0.22, 0.04, 10), color: COL.ginger, pos: [x, 3.2, -5.83], rot: [Math.PI / 2, 0, 0] })
  // window boxes of lollipop flowers under the front windows
  for (const x of [-3.2, 3.2]) {
    parts.push({ geo: paintFaces(new THREE.BoxGeometry(1.9, 0.3, 0.36, 6, 1, 1), (c, _n, out) => out.set(Math.floor((c.x + 0.95) / 0.3167) % 2 ? COL.wafer : '#f6d9a4')), pos: [x, 1.25, 2.42] })
    parts.push({ geo: box(1.8, 0.04, 0.3), color: '#4a2716', pos: [x, 1.4, 2.42] })
    for (let i = 0; i < 5; i++) put(parts, 'lf', lollyFlowerProp(), GUMS[(i * 3 + (x > 0 ? 1 : 0)) % GUMS.length], [x - 0.72 + i * 0.36, 1.38, 2.42 + (i % 2 ? 0.05 : -0.05)], i, 0.4)
  }
  // outside: the dough under the rolling pin, cookie stars cut from it, a dusting of flour
  {
    const P = PIN
    const c = Math.cos(P.ry), s = Math.sin(P.ry)
    const at = (d: number, e: number, y: number): V3 => [P.x + c * d + s * e, y, P.z - s * d + c * e]
    parts.push({ geo: cyl(1, 1, 0.12, 24), color: '#f6dfbf', pos: at(0.3, 0.3, 0.05), scale: [2.9, 1, 1.5], rot: [0, P.ry, 0] })
    parts.push({ geo: cyl(1, 1, 0.01, 20), color: '#fffaf5', pos: at(-0.6, -0.4, 0.02), scale: [3.6, 1, 2.3], rot: [0, P.ry, 0] })
    const star = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.13 : 0.3
      if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else star.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    const starGeo = tilt(new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: false }), -Math.PI / 2)
    for (const [d, e, ry] of [[1.2, 1.15, 0.3], [-0.6, 1.2, 1.1], [0.4, 1.45, 2.0]] as number[][]) parts.push({ geo: starGeo, color: '#e3b071', pos: at(d, e, 0.11), rot: [0, ry, 0] })
    for (const [d, e] of [[1.7, -0.2], [-1.4, 0.9]]) parts.push({ geo: cyl(0.22, 0.22, 0.05, 12), color: '#e3b071', pos: at(d, e, 0.135) })
  }
  // the chalkboard and a couple of pastry crates by the bakehouse
  parts.push({ geo: chalkboard().solid!, pos: [BOARD.x, 0, BOARD.z], rot: [0, BOARD.ry, 0] })
  parts.push({ geo: box(0.8, 0.6, 0.8), color: COL.wafer, pos: [11.6, 0.3, 0.6], rot: [0, 0.3, 0] })
  parts.push({ geo: box(0.6, 0.45, 0.6), color: '#ffd6e6', pos: [11.65, 0.82, 0.62], rot: [0, 0.5, 0] })
  parts.push({ geo: box(0.62, 0.04, 0.12), color: '#e8344e', pos: [11.65, 1.05, 0.62], rot: [0, 0.5, 0] })
  // the glass case (its own transparent mesh)
  const glass = new THREE.BoxGeometry(2.3, 0.54, 0.55)
  glass.translate(-3.35, 1.35, -2.12)
  return { prop: build(parts), glass }
}

// ---- the garden, the fences and the small candies round the pad (near only) ----------------------------------------
/** The garden ring between the lollipop flowers and the fence: slot, angle and spot (the walk in from the gate stays clear). */
function gardenRing() {
  const out: { i: number; a: number; x: number; z: number }[] = []
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2
    if (Math.cos(a) > 0.82) continue // the walk in from the gate
    out.push({ i, a, x: GARDEN.x + Math.cos(a) * 2.95, z: GARDEN.z + Math.sin(a) * 2.95 })
  }
  return out
}
/** The garden's lollipop tree. */
const GARDEN_LOLLY = { x: GARDEN.x + 0.3, z: GARDEN.z + 0.2 }
/** Gingerbread children by the garden fence: x and z from the garden's centre, yaw, scale, colour, lean. */
const KIDS: [number, number, number, number, string, number][] = [
  [4.4, 3.6, -0.8, 0.75, '#e8344e', 0],
  [3.6, -4.2, -1.6, 0.6, '#3fbf6f', 0.06],
]
type Bit = { kind: 'shrub' | 'gum' | 'lf' | 'mint' | 'mallow' | 'corn' | 'mush'; x: number; z: number; ry: number; s: number; color: string }
/** bits() with the tent and without. */
const BITS = new Map<boolean, Bit[]>()
/** The little candies round the pad, a deterministic scatter: garden() draws them and colliders() boxes the tall ones. */
function bits(): Bit[] {
  const tent = tentStands()
  const made = BITS.get(tent)
  if (made) return made
  const G = GARDEN
  const B = big()
  const rand = grng(1210)
  const clear = (x: number, z: number) => {
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 1.6) return false
    if (z > 14 && Math.abs(x) < 5) return false // the path in
    if (tent && x > TENT_CLEAR.x0 && x < TENT_CLEAR.x1 && z > TENT_CLEAR.z0 && z < TENT_CLEAR.z1) return false // the decorating tent
    if (x > -7.2 && x < 7 && z > -8 && z < 3.5) return false // the hall
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + 1.4) return false
    if (Math.hypot(x - OVEN.x, z - OVEN.z) < OVEN.r + 1.6) return false
    if (Math.hypot(x - G.x, z - G.z) < G.r + 1.2) return false
    if (Math.hypot(x - PIN.x, z - PIN.z) < 5) return false
    if (Math.hypot(x - SLEIGH.x, z - SLEIGH.z) < 3.4) return false
    if (Math.hypot(x - SIGN.x, z - SIGN.z) < 3.4) return false
    if (x > 10.8 && x < 14.4 && z > -4.6 && z < 1.6) return false // logs and crates
    if (Math.hypot(x + 2.6, z + 10.2) < 3.4) return false // the cooling rack
    if (Math.hypot(x - MILL.x, z - MILL.z) < MILL.r + 1.8) return false
    for (const [sx, sz] of STALLS) if (Math.hypot(x - sx, z - sz) < 2.9) return false
    for (const [tx, tz] of TRAILS) if (Math.hypot(x - tx, z - tz) < 0.95) return false
    if (Math.abs(z - 26.1) < 1.3 && x > -8.6 && x < 6.6) return false // the stroll between the stalls
    for (const [, bx, bz, s] of B) if (Math.hypot(x - bx, z - bz) < 1.6 + s * (s > 2 ? 0.08 : 0.9)) return false
    return true
  }
  const out: Bit[] = []
  for (let tries = 0; tries < 900 && out.length < 96; tries++) {
    const a = rand() * Math.PI * 2, d = 12 + Math.sqrt(rand()) * 28
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!clear(x, z)) continue
    const t = rand(), ry = rand() * 6.28
    // (the colour is drawn before the scale, as the scatter always has)
    const bit = (kind: Bit['kind'], color: string, s: number) => void out.push({ kind, x, z, ry, s, color })
    if (t < 0.3) bit('shrub', ['#9fe6c4', '#ffc2d8', '#c9b2ff', '#ffe08a', '#a6dcff'][Math.floor(rand() * 5)], 0.8 + rand() * 0.6)
    else if (t < 0.55) bit('gum', GUMS[Math.floor(rand() * GUMS.length)], 0.45 + rand() * 0.5)
    else if (t < 0.7) bit('lf', GUMS[Math.floor(rand() * GUMS.length)], 0.9 + rand() * 0.5)
    else if (t < 0.78) bit('mint', ['#e8344e', '#2fb36a', '#ff5c9a'][Math.floor(rand() * 3)], 0.4 + rand() * 0.35)
    else if (t < 0.87) bit('mallow', ['#ffc2d8', '#c4f0dc', '#ffe8a8', '#d9c6ff'][Math.floor(rand() * 4)], 0.8 + rand() * 0.4)
    else if (t < 0.94) bit('corn', '#ffffff', 1.1 + rand() * 0.4)
    else bit('mush', ['#ff7fb0', '#9b6bff', '#3fbf6f', '#ffd23f'][Math.floor(rand() * 4)], 1.4 + rand() * 0.6)
  }
  // the railway passes the pad's tree side (build-gingerbread item 12): a candy within 6 m of its centreline or in the
  // Gingerbread Lane halt's reserve, or where its bed moved the ground (it would stand buried or float), isn't put down.
  // Taken out after the scatter, so the rest are as they were.
  const kept = out.filter((b) => {
    const [x, z] = poiToWorld(b.x, b.z)
    return railClear(x, z, b.s) && Math.abs(groundHeight(x, z) - baseHeight(x, z)) <= 0.1
  })
  BITS.set(tent, kept)
  return kept
}
export function garden(): { candy: Prop; soft: Prop } {
  const candy: CPart[] = []
  const soft: CPart[] = []
  const G = GARDEN
  // the candy-cane fences: round the garden (open at the gate) and round the plaza
  caneFenceArc(candy, G.x, G.z, G.r, 0.42, Math.PI * 2 - 0.42, 0)
  for (const [a0, a1, r] of fenceArcs()) caneFenceArc(candy, PLAZA.x, PLAZA.z, r, a0, a1, 1)
  // the garden: a lollipop tree, rings of lollipop flowers, gumdrop bushes, candy corn and meringue mushrooms
  put(candy, 'lolly', lollyProp(), '#ff4f86', [GARDEN_LOLLY.x, -0.12, GARDEN_LOLLY.z], 0.4, 1.0)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4
    put(candy, 'lf', lollyFlowerProp(), GUMS[(i * 2) % GUMS.length], [G.x + Math.cos(a) * 1.7, -0.04, G.z + Math.sin(a) * 1.7], a, 1.05 + (i % 3) * 0.12)
  }
  for (const { i, a, x, z } of gardenRing()) {
    const k = i % 4
    if (k === 0 || k === 2) put(candy, 'gum', gumdropProp(), GUMS[(i * 3) % GUMS.length], [x, -0.03, z], a, 0.55 + (i % 3) * 0.1)
    else if (k === 1) put(candy, 'corn', candyCornProp(), '#ffffff', [x, -0.02, z], a, 1.2)
    else put(candy, 'mush', mushroomProp(), ['#ff7fb0', '#9b6bff', '#3fbf6f'][i % 3], [x, -0.02, z], a, 1.6)
  }
  put(soft, 'shrub', shrubProp(), '#9fe6c4', [G.x - 2.9, -0.1, G.z - 1.2], 0.3, 1.0)
  put(soft, 'shrub', shrubProp(), '#ffc2d8', [G.x - 2.6, -0.1, G.z + 1.9], 1.3, 0.9)
  put(candy, 'mint', mintProp(), '#e8344e', [G.x - 0.6, -0.08, G.z + 3.0], 0.5, 0.42)
  // a watering can by the gate
  {
    const yaw = -0.5
    const at = frameAt(G.x + 2.4, G.z - 1.9, yaw)
    candy.push({ geo: cyl(0.2, 0.23, 0.36, 12), color: '#ff9fc0', pos: at(0, 0.18, 0), rot: [0, yaw, 0] })
    candy.push({ geo: cyl(0.03, 0.04, 0.45, 6), color: '#ff9fc0', pos: at(0.3, 0.3, 0), rot: [0, yaw, -0.9] })
    candy.push({ geo: new THREE.TorusGeometry(0.14, 0.03, 4, 10, Math.PI), color: '#e8344e', pos: at(-0.02, 0.36, 0), rot: [0, yaw, 0] })
  }
  // gingerbread children by the garden fence
  for (const [dx, dz, ry, sc, color, lean] of KIDS) put(soft, 'ginger', gingerProp(), color, [G.x + dx, -0.05, G.z + dz], ry, sc, lean)
  // wafer benches facing the fountain
  const benchGeo = bench().solid!
  for (const [x, z] of BENCHES) soft.push({ geo: benchGeo, pos: [x, 0, z], rot: [0, Math.atan2(FOUNTAIN.x - x, FOUNTAIN.z - z), 0] })
  // little candies round the pad (deterministic scatter: bits())
  const KINDS = { shrub: [soft, shrubProp, -0.1], gum: [candy, gumdropProp, -0.04], lf: [candy, lollyFlowerProp, -0.04], mint: [candy, mintProp, -0.12], mallow: [soft, marshmallowProp, -0.04], corn: [candy, candyCornProp, -0.03], mush: [candy, mushroomProp, -0.02] } as const
  for (const b of bits()) {
    const [list, prop, y] = KINDS[b.kind]
    put(list as CPart[], b.kind, prop(), b.color, [b.x, y, b.z], b.ry, b.s)
  }
  return { candy: build(candy), soft: build(soft) }
}

// ---- colliders (POI frame) ----------------------------------------------------------------------------------------------
export function colliders(): Shape[] {
  const s: Shape[] = []
  const bx = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0) => void s.push({ kind: 'box', x, y, z, hx, hy, hz, ry })
  const cy = (x: number, y: number, z: number, r: number, hh: number) => void s.push({ kind: 'cyl', x, y, z, r, hh })
  // hall walls (the door stays open) and the roof's ceiling
  bx(0, H / 2, -6, 5.15, H / 2, 0.15)
  bx(-5, H / 2, ZC, 0.15, H / 2, 4.15)
  bx(5, H / 2, ZC, 0.15, H / 2, 4.15)
  bx(-3.15, H / 2, 2, 1.85, H / 2, 0.15)
  bx(3.15, H / 2, 2, 1.85, H / 2, 0.15)
  bx(0, 3.8, 2, 1.3, 0.8, 0.15)
  bx(0, H + 0.05, ZC, 5, 0.1, 4)
  // the double doors, swung open inside against the front wall (as drawn in inside())
  for (const sd of [-1, 1]) bx(sd * (1.3 - 0.62 * Math.cos(DOOR_SWING)), 1.47, 2 - 0.62 * Math.sin(DOOR_SWING), 0.62, 1.45, 0.05, -sd * DOOR_SWING)
  // inside: the oven (its mouth left open for the gift), the counter, shelves, barrels, the café table
  bx(0, 0.475, -5, 1.5, 0.475, 0.85)
  bx(-1.075, 1.45, -5, 0.425, 0.5, 0.85)
  bx(1.075, 1.45, -5, 0.425, 0.5, 0.85)
  bx(0, 2.4, -5, 1.5, 0.45, 0.85)
  bx(-2.95, 0.55, -2.2, 1.75, 0.55, 0.4)
  bx(4.6, 1.15, -2.3, 0.25, 1.15, 1.35)
  bx(-3.65, 1.15, -5.62, 1.1, 1.15, 0.25)
  cy(3.05, 0.42, -5.15, 0.62, 0.42)
  cy(4.35, 0.48, -4.3, 0.45, 0.48)
  cy(4.3, 0.48, -5.35, 0.45, 0.48)
  cy(2.9, 0.4, -0.1, 0.45, 0.4)
  // tower, bakehouse, logs, crates
  cy(TOWER.x, TOWER.wall / 2, TOWER.z, TOWER.r + 0.05, TOWER.wall / 2)
  cy(OVEN.x, 1.7, OVEN.z, OVEN.r, 1.7)
  bx(OVEN.x, 0.9, OVEN.z + OVEN.r - 0.25, 0.95, 0.9, 0.55)
  bx(12.7, 0.4, -3.0, 0.6, 0.4, 0.8)
  bx(11.6, 0.55, 0.6, 0.45, 0.55, 0.45, 0.3)
  // plaza: fountain, café tables, statue, chalkboard, rolling pin, sleigh, sign, lamps, benches
  cy(FOUNTAIN.x, 0.33, FOUNTAIN.z, 2.62, 0.33)
  cy(FOUNTAIN.x, 1.4, FOUNTAIN.z, 1.5, 0.74)
  for (const [x, z] of CAFE) cy(x, 0.42, z, 0.8, 0.42)
  cy(CHEF.x, 2.2, CHEF.z, 1.05, 2.2)
  bx(BOARD.x, 0.65, BOARD.z, 0.5, 0.65, 0.3, BOARD.ry)
  bx(PIN.x, 0.8, PIN.z, 3.85, 0.8, 0.75, PIN.ry)
  bx(SLEIGH.x, 1.0, SLEIGH.z, 1.05, 1.0, 2.1, SLEIGH.ry)
  bx(SIGN.x, 1.45, SIGN.z, 2.5, 1.45, 0.15)
  for (const [x, z] of LAMPS) cy(x, 1.7, z, 0.13, 1.7)
  for (const [x, z] of BENCHES) bx(x, 0.5, z, 0.95, 0.5, 0.35, Math.atan2(FOUNTAIN.x - x, FOUNTAIN.z - z))
  // the cooling rack, the mill, the stalls
  bx(-2.6, 0.9, -10.2, 2.1, 0.9, 0.65, 0.2)
  cy(MILL.x, MILL.h / 2, MILL.z, MILL.r + 0.05, MILL.h / 2)
  for (const [x, z, yaw] of STALLS) bx(x + Math.sin(yaw) * 0.12, 1.45, z + Math.cos(yaw) * 0.12, 1.55, 1.45, 0.82, yaw)
  // fences: chords of ~3 m round the plaza and the garden (the gate and the gaps stay open)
  const fence = (cx: number, cz: number, r: number, a0: number, a1: number) => {
    const n = Math.max(1, Math.round((Math.abs(a1 - a0) * r) / 3))
    for (let i = 0; i < n; i++) {
      const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n
      const x0 = cx + Math.cos(p) * r, z0 = cz + Math.sin(p) * r, x1 = cx + Math.cos(q) * r, z1 = cz + Math.sin(q) * r
      bx((x0 + x1) / 2, 0.5, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 0.5, 0.1, Math.atan2(-(z1 - z0), x1 - x0))
    }
  }
  fence(GARDEN.x, GARDEN.z, GARDEN.r, 0.42, Math.PI * 2 - 0.42)
  for (const [a0, a1, r] of fenceArcs()) fence(PLAZA.x, PLAZA.z, r, a0, a1)
  for (const dz of [-1.3, 1.3]) bx(GARDEN.x + GARDEN.r, 0.9, GARDEN.z + dz, 0.32, 0.9, 0.32)
  // big trees and candies round the pad
  for (const [kind, x, z, sc] of big()) {
    if (kind === 'cone') cy(x, 2.4 * sc, z, 0.75 * sc, 2.4 * sc)
    else if (kind === 'cane') cy(x, sc / 2, z, 0.06 * sc + 0.08, sc / 2)
    else if (kind === 'lolly') cy(x, 1.7 * sc, z, 0.12 * sc + 0.05, 1.7 * sc)
    else cy(x, 0.95 * sc, z, 0.85 * sc, 0.95 * sc)
  }
  // T Bakery 5: the marshmallow piles and the meringue mushrooms drawn 0.8 m or more tall, fitted to the drawn props as in
  // layout.ts: a pile's bottom layer, then a slim post up its top marshmallow; a slim post up a mushroom's stalk into its
  // cap. Then the garden's own mushrooms.
  const mush = (x: number, z: number, sc: number) => {
    if (0.58 * sc - 0.02 >= 0.8) cy(x, (0.55 * sc - 0.02) / 2, z, 0.06 * sc, (0.55 * sc - 0.02) / 2)
  }
  for (const b of bits()) {
    if (b.kind === 'mallow') {
      const foot = 0.48 * b.s - 0.04, top = Math.min(1.04 * b.s, Math.max(1.0 * b.s, 0.94)) - 0.04
      cy(b.x, foot / 2, b.z, 0.38 * b.s, foot / 2)
      cy(b.x, (foot + top) / 2, b.z, 0.17 * b.s, (top - foot) / 2)
    } else if (b.kind === 'mush') mush(b.x, b.z, b.s)
  }
  for (const { i, x, z } of gardenRing()) if (i % 4 === 3) mush(x, z, 1.6)
  return s
}
