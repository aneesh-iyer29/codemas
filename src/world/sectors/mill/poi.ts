/**
 * The POI of sector 2: the house at the bottom of the hill (src/world/sectors/mill/house.ts: the red cottage hung with
 * Christmas lights, its one cosy room, the picket-fenced yard), with the old mill farm round it as its neighbours: the
 * stone mill with its great waterwheel frozen mid-turn, the millrace from the pond's sluice round the mill and away to
 * the brook, the granary on staddle stones with its loading dock and wagon, the quay on the pond, footbridges, the cart
 * shed, a dovecote, a stall by the track, the hen house, the donkey's paddock, the duck pond, lamps, trees.
 *
 * POI-local frame (as Pois.tsx places it): origin at the pad centre, ground y = 0, +Z toward the tree, +X to the
 * right when facing the tree. In the sector's frame that is x = v, z = 330 − u.
 *
 * The railway's corridor crosses the pad's front (train.md §4.3 and §4.8): its centreline runs at z ≈ 45–48, the
 * Elsewhere halt stands on the outer side from x ≈ 4 to 40 (its reserve reaches z ≈ 34), and its bed lifts the ground
 * by up to 0.6 m from z ≈ 31 on. So everything here stands where the bed leaves the ground alone (z ≤ 30 on the
 * halt's side, z ≤ 35 on the left) and 6 m from the centreline. Only the lane goes on, laid on the lifted ground and
 * eased into the ground's own colour, stopping 6.1–7.6 m short of the line at the crossing, as the sector's walk does
 * on the other side (`__codemas.rail.conflicts(6)`, `heightDelta(14)`).
 */
import * as THREE from 'three'
import { Asm, type Built, type ColorFn, type V3 } from './asm'
import * as P from './props'
import * as LM from './landmarks'
import { POND, pondEdge } from '../biomes/mill'
import { buildHouse, buildYard, Bulbs, glassGeometry, HEARTH_LIGHT, HOUSE, HOUSE_CHIMNEY, YARD } from './house'
import type { Prop } from '../scatter'
import { groundHeight, pathMask } from '../../shape'
import { biomeColor } from '../../Ground'
import { railTint } from '../../rail/route'
import { poiToWorld } from './anchors'
import { corridorGap, pointsClear } from './corridor'
import { groundMeshH } from './ground'

/** The house's anchors for the sled run (sled.md §9), POI-local: kept in a pure module so the sled's chunk can take them. */
export { BACK_GATE, DOOR, GLIDE, INTERIOR, PORCH, SLED_SPOT, inInterior } from './anchors'

const { sin, cos, atan2, hypot, abs, min, max, floor, ceil, PI } = Math

export type PShape =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number; rx?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }

/** Sector (u, v) to POI-local (x, z). */
const loc = (uv: [number, number]): [number, number] => [uv[1], 330 - uv[0]]

// ---------------------------------------------------------------------------------------------------------
// The plan (POI-local metres)

/** The mill: front-centre on the ground, front wall facing +Z. */
export const MILL = { x: -17, z: -8, w: 20, d: 12, eave: 12, rise: 5.2 }
/** The race: half-width inside its kerbs, ice level. */
export const RACE = { hw: 1.8, y: 0.08 }
/** The waterwheel: hub position, radius, width, buckets; the axle runs along Z into the mill's front wall. */
export const WHEEL = { x: -21.5, z: -6.2, r: 5, w: 2, n: 20, y: 5.05 }
const SOLE = WHEEL.r - 1.05
/** The mill's main door, and the footbridge over the race in front of it. */
export const DOOR_X = -10.5
/** The granary: front-centre, front (with its loading dock) facing +Z; floor on staddle stones. */
export const GRAN = { x: 8, z: -12, w: 10, d: 8, floor: 0.95, eave: 4.4 }
/** The hand cart by the footbridge. */
export const HANDCART = { x: -14.4, z: -1.5, yaw: 0.32, bed: 0.74 }
/** The lean-to on the granary's east side (granary-local x range). */
const LEAN = { x0: 5.05, x1: 8.0, z0: -7.6, z1: -0.4 }

// ---------------------------------------------------------------------------------------------------------
// Little geometry helpers

/** Flat-shaded triangles with their own colours, for one-off shapes (gable ends, coursed stone, a boat). */
class Poly {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  private e1 = new THREE.Vector3()
  private e2 = new THREE.Vector3()
  private n = new THREE.Vector3()
  tri(a: V3, b: V3, c: V3, k: THREE.Color) {
    this.e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    this.e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    this.n.crossVectors(this.e1, this.e2).normalize()
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2])
      this.nor.push(this.n.x, this.n.y, this.n.z)
      this.col.push(k.r, k.g, k.b)
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, k: THREE.Color) {
    this.tri(a, b, c, k)
    this.tri(a, c, d, k)
  }
  geo() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    return g
  }
}

const cols = (list: string[]) => list.map((c) => new THREE.Color(c))
const LIME = cols(['#b8ae9c', '#a9a08f', '#c2b9a7', '#9d9584', '#b1a794', '#a39a88', '#bcb19d'])
const _k = new THREE.Color()

type Hole = [number, number, number, number]

/** Coursed stone facing over a wall face (the frame's x-y plane, facing +Z): one quad per stone, mortar showing between. */
function stoneFace(a: Asm, w: number, h: number, palette: THREE.Color[], o: { y0?: number; course?: number; l0?: number; l1?: number; holes?: Hole[]; keep?: (x: number, y: number) => boolean } = {}) {
  const pg = new Poly()
  const ch = o.course ?? 0.5, gap = 0.06, y0 = o.y0 ?? 0
  const holes = o.holes ?? []
  let row = 0
  for (let y = y0; y < h - 0.08; y += ch, row++) {
    const ya = y + gap / 2, yb = min(h, y + ch) - gap / 2
    let x = -w / 2 - (row % 2 ? a.r(0.25, 0.55) : a.r(0, 0.15))
    while (x < w / 2) {
      const l = a.r(o.l0 ?? 0.6, o.l1 ?? 1.25)
      const xa = max(-w / 2, x) + gap / 2, xb = min(w / 2, x + l) - gap / 2
      x += l
      if (xb - xa < 0.12) continue
      if (holes.some(([hx0, hy0, hx1, hy1]) => xb > hx0 - 0.1 && xa < hx1 + 0.1 && yb > hy0 - 0.1 && ya < hy1 + 0.1)) continue
      if (o.keep && !(o.keep(xa, yb) && o.keep(xb, yb))) continue
      _k.copy(palette[floor(a.rand() * palette.length)]).multiplyScalar(0.9 + a.rand() * 0.18)
      pg.quad([xa, ya, 0.035], [xb, ya, 0.035], [xb, yb, 0.035], [xa, yb, 0.035], _k)
    }
  }
  a.raw(pg.geo())
}

/** Run fn in each outer wall face's frame of a W × D block whose front-centre is the current origin (front facing +Z). */
function eachFace(a: Asm, W: number, D: number, fn: (face: 'front' | 'right' | 'back' | 'left', w: number) => void) {
  a.at([0, 0, 0], 0, () => fn('front', W))
  a.at([W / 2, 0, -D / 2], PI / 2, () => fn('right', D))
  a.at([0, 0, -D], PI, () => fn('back', W))
  a.at([-W / 2, 0, -D / 2], -PI / 2, () => fn('left', D))
}

/** A gable roof: ridge along local X at y = e + rise, eaves at z = ±hd; slabs t thick, overhanging ov at the eaves, gv at the gables. */
function gableRoof(a: Asm, len: number, hd: number, e: number, rise: number, col: string | ColorFn, o: { ov?: number; gv?: number; t?: number; ridge?: string } = {}) {
  const ov = o.ov ?? 0.5, gv = o.gv ?? 0.4, t = o.t ?? 0.28
  const ang = atan2(rise, hd)
  const slope = hypot(hd, rise) + ov
  for (const s of [-1, 1]) {
    const cz = s * ((cos(ang) * slope) / 2) - s * ((sin(ang) * t) / 2)
    const cy = e + rise - (sin(ang) * slope) / 2 - (cos(ang) * t) / 2
    a.cbox(len + 2 * gv, t, slope, col, { pos: [0, cy, cz], rot: [s * ang, 0, 0] })
  }
  a.cbox(len + 2 * gv, t * 0.9, t * 1.5, o.ridge ?? (typeof col === 'string' ? col : '#555'), { pos: [0, e + rise - t * 0.2, 0], rot: [PI / 4, 0, 0] })
}

/** The two triangular gable ends of a roof whose ridge runs along local X (walls x = ±len/2). */
function gableEnds(a: Asm, len: number, hd: number, e: number, rise: number, col: string) {
  const pg = new Poly()
  _k.set(col)
  const x = len / 2
  pg.tri([x, e, hd], [x, e, -hd], [x, e + rise, 0], _k)
  pg.tri([-x, e, -hd], [-x, e, hd], [-x, e + rise, 0], _k)
  a.raw(pg.geo())
}

/** A window in a face frame: stone or timber surround, frame and glazing bars, a pane that glows when lit. */
function windowAt(a: Asm, x: number, y: number, w: number, h: number, lit: boolean, trim = '#d2c9b6') {
  a.cbox(w + 0.5, 0.26, 0.2, trim, { pos: [x, y + h / 2 + 0.13, 0.09] })
  a.cbox(w + 0.36, 0.13, 0.34, trim, { pos: [x, y - h / 2 - 0.065, 0.15] })
  a.cbox(w + 0.14, h + 0.14, 0.06, '#3b2c22', { pos: [x, y, 0.05] })
  if (lit) a.cbox(w, h, 0.02, '#ffc56e', { pos: [x, y, 0.085], glow: true, intensity: 1.7 })
  else a.cbox(w, h, 0.02, '#2a3442', { pos: [x, y, 0.085], bare: true })
  a.cbox(0.06, h, 0.05, '#3b2c22', { pos: [x, y, 0.1] })
  a.cbox(w, 0.06, 0.05, '#3b2c22', { pos: [x, y, 0.1] })
}

/** A plank door (or a pair) in a face frame, with ledges and iron straps. */
function doorAt(a: Asm, x: number, y0: number, w: number, h: number, col = '#5b4331') {
  a.cbox(w + 0.2, h + 0.1, 0.08, '#2e231b', { pos: [x, y0 + h / 2, 0.03] })
  const n = max(3, Math.round(w / 0.28))
  for (let i = 0; i < n; i++) a.cbox(w / n - 0.025, h, 0.07, col, { pos: [x - w / 2 + (i + 0.5) * (w / n), y0 + h / 2, 0.08], jitter: 0.06 })
  for (const f of [0.22, 0.78]) a.cbox(w * 0.94, 0.07, 0.04, '#2f3034', { pos: [x, y0 + h * f, 0.13] })
}

/** A ring in the X-Y plane (inner r0, outer r1), t thick in Z. */
function annulus(r0: number, r1: number, t: number, seg: number) {
  const pos: number[] = []
  const p = (r: number, ang: number, z: number) => [cos(ang) * r, sin(ang) * r, z]
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2
    quad(p(r0, a0, t / 2), p(r1, a0, t / 2), p(r1, a1, t / 2), p(r0, a1, t / 2))
    quad(p(r0, a1, -t / 2), p(r1, a1, -t / 2), p(r1, a0, -t / 2), p(r0, a0, -t / 2))
    quad(p(r1, a0, t / 2), p(r1, a0, -t / 2), p(r1, a1, -t / 2), p(r1, a1, t / 2))
    quad(p(r0, a1, t / 2), p(r0, a1, -t / 2), p(r0, a0, -t / 2), p(r0, a0, t / 2))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** Add a built prop (solid and glow) at a place in the current frame; `bare` keeps snow off it (under a roof, animals). */
function putProp(a: Asm, prop: Prop, pos: V3, yaw = 0, scale = 1, bare = false) {
  a.at(
    pos,
    yaw,
    () => {
      if (prop.solid) a.raw(prop.solid, { bare })
      if (prop.glow) a.raw(prop.glow, { glow: true })
    },
    scale,
  )
}

/** A snow-dusted fir: tiers of cones on a short trunk. */
function fir(a: Asm, h: number) {
  a.cyl(0.2, 0.3, h * 0.3, 6, '#4a382a')
  const tiers = 5
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers
    a.cone((1 - t) * h * 0.24 + 0.45, h * 0.32, 8, i % 2 ? '#2f4a36' : '#34523b', { pos: [0, h * 0.16 + t * h * 0.66, 0], rot: i * 0.7, jitter: 0.05 })
  }
}

// ---------------------------------------------------------------------------------------------------------
// The race: a centre line from the pond's sluice, along the mill's east wall, round its corner, past the wheel
// along the front, then away along the pad's west side to the brook's first bend.

type RP = { x: number; z: number; wall: boolean; hw: number; y: number }

export function racePath(): RP[] {
  const out: RP[] = []
  const push = (x: number, z: number, wall: boolean) => out.push({ x, z, wall, hw: RACE.hw, y: RACE.y })
  const line = (x0: number, z0: number, x1: number, z1: number, wall: boolean) => {
    const n = max(1, ceil(hypot(x1 - x0, z1 - z0) / 0.7))
    for (let i = 0; i < n; i++) push(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, wall)
  }
  const arc = (cx: number, cz: number, r: number, a0: number, a1: number, wall: boolean) => {
    const n = max(2, ceil((abs(a1 - a0) * r) / 0.5))
    for (let i = 0; i < n; i++) {
      const t = a0 + ((a1 - a0) * i) / n
      push(cx + cos(t) * r, cz + sin(t) * r, wall)
    }
  }
  const bez = (p0: [number, number], p1: [number, number], p2: [number, number], n: number) => {
    for (let i = 0; i < n; i++) {
      const t = i / n, s = 1 - t
      push(s * s * p0[0] + 2 * s * t * p1[0] + t * t * p2[0], s * s * p0[1] + 2 * s * t * p1[1] + t * t * p2[1], false)
    }
  }
  const s0 = loc(pondEdge(2.2, 0))
  bez(s0, [-5.2, -36.4], [-5.2, -32], 9)
  line(-5.2, -32, -5.2, -20, false)
  line(-5.2, -20, -5.2, -8, true)
  arc(-7, -8, 1.8, 0, PI / 2, true)
  line(-7, -6.2, -27, -6.2, true)
  line(-27, -6.2, -29, -6.2, false)
  arc(-29, -2.4, 3.8, -PI / 2, -PI, false)
  line(-32.8, -2.4, -32.8, 16, false)
  bez([-32.8, 16], [-32.8, 22.4], [-31, 28], 10)
  push(-31, 28, false)
  // widen and lift toward the brook's own ice over the last stretch
  const L = out.length
  for (let i = 0; i < L; i++) {
    const p = out[i]
    const tail = max(0, 1 - hypot(p.x + 31, p.z - 28) / 9)
    p.hw += tail * 0.7
    p.y += tail * 0.02
  }
  return out
}

/** Unit heading and side normal (toward the mill side, "A") at point i. */
function frameAt(pts: RP[], i: number) {
  const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)]
  let hx = b.x - a.x, hz = b.z - a.z
  const l = hypot(hx, hz) || 1
  hx /= l
  hz /= l
  return { hx, hz, nx: -hz, nz: hx }
}

/** The race's ice: a ribbon 4 vertices across, pale at the edges, a darker streak down the middle; and any frozen
 *  ponds (wobbly ellipses, deep blue in the middle). */
function raceIce(pts: RP[], ponds: { x: number; z: number; rx: number; rz: number }[] = []) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const across = [-1, -0.45, 0.45, 1]
  const cI = new THREE.Color('#93c3d8'), cE = new THREE.Color('#d3e8f0'), cD = new THREE.Color('#6d9fb8'), c = new THREE.Color()
  for (const pd of ponds) {
    const n = 28, rings = [0.45, 0.8, 1]
    const b0 = pos.length / 3
    pos.push(pd.x, 0.05, pd.z)
    c.copy(cD)
    col.push(c.r, c.g, c.b)
    for (const f of rings)
      for (let k = 0; k < n; k++) {
        const t = (k / n) * PI * 2
        const w = f * (1 + 0.07 * sin(3 * t + 1) + 0.04 * sin(5 * t))
        pos.push(pd.x + cos(t) * pd.rx * w, 0.05, pd.z + sin(t) * pd.rz * w)
        c.copy(cD).lerp(cI, f < 0.5 ? 0.3 : f < 0.9 ? 0.85 : 0).lerp(cE, f > 0.9 ? 0.75 : 0)
        col.push(c.r, c.g, c.b)
      }
    for (let k = 0; k < n; k++) idx.push(b0, b0 + 1 + ((k + 1) % n), b0 + 1 + k)
    for (let r = 0; r < rings.length - 1; r++)
      for (let k = 0; k < n; k++) {
        const i0 = b0 + 1 + r * n, o0 = i0 + n, k1 = (k + 1) % n
        idx.push(i0 + k, i0 + k1, o0 + k, i0 + k1, o0 + k1, o0 + k)
      }
  }
  const base = pos.length / 3
  pts.forEach((p, i) => {
    const f = frameAt(pts, i)
    for (const s of across) {
      const w = s * (p.hw + 0.05)
      pos.push(p.x + f.nx * w, p.y, p.z + f.nz * w)
      const wob = 0.5 + 0.5 * sin(i * 0.7 + s * 3)
      c.copy(cI).lerp(cD, abs(s) < 0.5 ? 0.45 * wob : 0).lerp(cE, abs(s) > 0.9 ? 0.7 : 0)
      col.push(c.r, c.g, c.b)
    }
    if (i > 0) {
      const b = base + i * 4, a0 = b - 4
      for (let k = 0; k < 3; k++) idx.push(a0 + k, a0 + k + 1, b + k, a0 + k + 1, b + k + 1, b + k)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// The buildings

/** The mill house (in its own frame: front-centre at the origin, front facing +Z). */
function millHouse(a: Asm, cs: PShape[]) {
  const { w: W, d: D, eave: E, rise } = MILL
  a.box(W, E, D, '#857d70', { pos: [0, 0, -D / 2] })
  a.box(W + 0.44, 0.75, D + 0.44, '#736c60', { pos: [0, 0, -D / 2] })
  for (const y of [4.2, 7.8]) a.box(W + 0.24, 0.2, D + 0.24, '#d3cab7', { pos: [0, y, -D / 2] })
  // openings, face by face (face x runs left to right seen from outside)
  const dx = DOOR_X - MILL.x
  const wins: Record<string, [number, number, number, number, boolean][]> = {
    front: [
      [2.3, 2.3, 1.0, 1.35, true],
      [2.3, 6.0, 1.0, 1.35, true],
      [2.3, 9.4, 1.0, 1.2, false],
    ],
    right: [-3, 3].flatMap((x) => [2.3, 6.0, 9.4].map((y, i): [number, number, number, number, boolean] => [x, y, 1.0, i === 2 ? 1.2 : 1.35, (x + i) % 2 !== 0])),
    back: [-6, 0, 6].flatMap((x) => [2.3, 6.0, 9.4].map((y): [number, number, number, number, boolean] => [x, y, 1.0, 1.3, false])),
    left: [-3, 3].flatMap((x) => [6.0, 9.4].map((y): [number, number, number, number, boolean] => [x, y, 1.0, 1.3, x > 0])),
  }
  const doorHoles: Record<string, Hole[]> = {
    front: [
      [dx - 1.45, 0, dx + 1.45, 3.75],
      [dx - 0.95, 4.65, dx + 0.95, 7.15],
      [dx - 0.95, 8.25, dx + 0.95, 10.55],
    ],
    right: [],
    back: [],
    left: [],
  }
  eachFace(a, W, D, (face, w) => {
    const holes: Hole[] = [...doorHoles[face], ...wins[face].map(([x, y, ww, hh]): Hole => [x - ww / 2 - 0.25, y - hh / 2 - 0.15, x + ww / 2 + 0.25, y + hh / 2 + 0.26])]
    stoneFace(a, w - 0.6, E, LIME, { y0: 0.75, holes, l0: 0.7, l1: 1.4 })
    for (const [x, y, ww, hh, lit] of wins[face]) windowAt(a, x, y, ww, hh, lit)
    // quoins: alternating long and short blocks up both corners
    for (const s of [-1, 1])
      for (let k = 0; k < 20; k++) {
        const long = k % 2 === 0
        a.cbox(long ? 0.95 : 0.55, 0.5, 0.1, '#d6cdbb', { pos: [s * (w / 2 - (long ? 0.475 : 0.275)), 0.75 + 0.27 + k * 0.52, 0.04], jitter: 0.04 })
      }
  })
  // the gables (east and west), faced in the same stone, with a round owl hole and an attic light
  gableEnds(a, W, D / 2, E, rise, '#857d70')
  for (const s of [-1, 1])
    a.at([s * (W / 2), 0, -D / 2], s * (PI / 2), () => {
      stoneFace(a, D, E + rise, LIME, { y0: E, l0: 0.7, l1: 1.3, holes: [[-0.8, E + 1.2, 0.8, E + 2.9]], keep: (x, y) => y < E + rise * (1 - abs(x) / (D / 2)) - 0.15 })
      windowAt(a, 0, E + 2.0, 0.9, 1.1, s > 0)
    })
  // roof: slate, snow gathers on it; dark barge boards along the gables
  a.at([0, 0, -D / 2], 0, () => {
    gableRoof(a, W, D / 2, E, rise, '#4c4f57', { ov: 0.55, gv: 0.45, t: 0.3, ridge: '#3e4047' })
    const ang = atan2(rise, D / 2)
    for (const x of [-W / 2 - 0.47, W / 2 + 0.47])
      for (const s of [-1, 1]) a.beam([x, E + rise + 0.18, 0], [x, E - 0.38 + 0.18, s * (D / 2 + 0.55 * cos(ang))], [0.1, 0.4], '#3a2c22')
  })
  // chimney stack up the west gable
  a.box(1.4, rise + 3.2, 1.7, '#8e8678', { pos: [-W / 2 + 0.9, E + 0.2, -D / 2] })
  a.box(1.7, 0.3, 2.0, '#c9c0ae', { pos: [-W / 2 + 0.9, E + rise + 3.3, -D / 2] })
  for (const z of [-0.4, 0.4]) a.cyl(0.2, 0.24, 0.7, 7, '#a0573c', { pos: [-W / 2 + 0.9, E + rise + 3.6, -D / 2 + z] })

  // the main door: a big plank pair, one leaf thrown open onto the warm, sack-filled inside
  a.at([dx, 0, 0], 0, () => {
    // a deep stone surround makes the doorway's recess; inside, lamplight and sacks
    a.cbox(3.3, 0.45, 0.62, '#cfc6b3', { pos: [0, 3.62, 0.31] })
    for (const s of [-1, 1]) a.cbox(0.42, 3.4, 0.62, '#cfc6b3', { pos: [s * 1.45, 1.7, 0.31] })
    a.cbox(2.5, 3.1, 0.04, '#2a211b', { pos: [0, 1.85, 0.02], bare: true })
    a.cbox(2.3, 2.9, 0.02, '#ffb366', { pos: [0.1, 1.85, 0.05], glow: true, intensity: 0.75 })
    for (const [x, y, z] of [[0.35, 0.3, 0.3], [0.85, 0.28, 0.24], [0.6, 0.78, 0.3]] as V3[]) a.blob(0.62, 0.56, 0.45, '#4a3d33', { pos: [x, 0.35 + y, z], detail: 0, bare: true })
    a.at([-1.2, 0.35, 0.1], 0, () => doorAt(a, 0.6, 0, 1.2, 2.9))
    a.at([1.7, 0.35, 0.62], -PI / 2 + 0.2, () => doorAt(a, 0.6, 0, 1.2, 2.9))
    // loading doors above, and the board between the wheel and the eaves
    a.at([0, 4.75, 0.02], 0, () => doorAt(a, 0, 0, 1.7, 2.3, '#6a4e38'))
    a.at([0, 8.35, 0.02], 0, () => doorAt(a, 0, 0, 1.7, 2.1, '#6a4e38'))
    a.cbox(2.2, 0.16, 0.5, '#5b4331', { pos: [0, 4.7, 0.25] })
    a.cbox(2.2, 0.16, 0.5, '#5b4331', { pos: [0, 8.3, 0.25] })
    // a lantern on a bracket by the door
    a.cbox(0.08, 0.08, 0.5, '#2b2a2e', { pos: [-1.95, 3.15, 0.25] })
    a.cbox(0.28, 0.36, 0.28, '#ffc070', { pos: [-1.95, 2.85, 0.45], glow: true, intensity: 2.4 })
    a.cbox(0.34, 0.06, 0.34, '#2b2a2e', { pos: [-1.95, 2.64, 0.45] })
    a.cone(0.26, 0.2, 4, '#2b2a2e', { pos: [-1.95, 3.03, 0.45], rot: PI / 4 })
  })
  // the lucam: a timber hoist house jutting from the roof over the loading doors (its rope and sack swing: hoist())
  a.at([dx, 0, 0], 0, () => {
    a.box(2.9, 3.4, 2.0, '#6b5240', { pos: [0, 10.1, 0.9] })
    for (let y = 10.35; y < 13.4; y += 0.3) a.cbox(2.96, 0.06, 0.04, '#7c614c', { pos: [0, y, 1.92] })
    a.cbox(1.3, 1.3, 0.06, '#3b2c22', { pos: [0, 11.4, 1.93] })
    a.at([0, 0, 0.9], PI / 2, () => {
      gableRoof(a, 2.0, 1.45, 13.5, 1.25, '#4c4f57', { ov: 0.3, gv: 0.35, t: 0.2 })
      gableEnds(a, 2.0, 1.45, 13.5, 1.25, '#6b5240')
    })
    a.cbox(0.22, 0.22, 1.6, '#4a3628', { pos: [0, 13.2, 2.5] })
    a.cyl(0.14, 0.14, 0.1, 8, '#2f3034', { pos: [0, 13.0, 3.15] })
  })
  // the name board under the eaves, above the wheel
  a.cbox(7.4, 0.95, 0.12, '#5b4331', { pos: [WHEEL.x - MILL.x, 10.9, 0.1] })
  a.cbox(7.6, 0.1, 0.22, '#3b2c22', { pos: [WHEEL.x - MILL.x, 11.41, 0.12] })
  cs.push({ kind: 'box', x: MILL.x, y: E / 2, z: MILL.z - D / 2, hx: W / 2 + 0.2, hy: E / 2, hz: D / 2 + 0.2 })
}

/** Where the lucam's rope hangs from its pulley (POI-local): the pivot the rope and its sack swing about. */
const HOIST: V3 = [DOOR_X, 13.05, MILL.z + 3.2]
/** The hoist's rope and the sack on its hook, in the pivot's frame (hanging down -Y). */
function hoist(a: Asm) {
  a.cbox(0.03, 4.6, 0.03, '#b39a6a', { pos: [0, -2.3, 0] })
  a.add(new THREE.TorusGeometry(0.07, 0.015, 4, 8), '#3d3e44', { pos: [0, -4.62, 0] })
  a.blob(0.62, 0.8, 0.5, '#e9e1cf', { pos: [0, -4.95, 0], detail: 1, rough: 0.06 })
}

/** The waterwheel (frame at its hub; axle along Z, the wheel's face toward +Z), frozen into the race mid-turn. */
function waterwheel(a: Asm) {
  const { r: R, w: Wd, n } = WHEEL
  const wood = '#7a5b3e', dark = '#57412f', iron = '#3d3e44', ice = '#d6eef8'
  for (const s of [-1, 1]) a.add(annulus(R - 0.34, R, 0.16, 48), wood, { pos: [0, 0, s * (Wd / 2 - 0.08)] })
  for (const s of [-1, 1]) a.add(annulus(SOLE - 0.2, SOLE + 0.05, 0.14, 40), dark, { pos: [0, 0, s * (Wd / 2 - 0.2)] })
  a.add(new THREE.CylinderGeometry(SOLE, SOLE, Wd - 0.2, 40, 1, true), dark, { rot: [PI / 2, 0, 0] })
  for (let k = 0; k < n; k++) {
    const t = -PI / 2 + ((k + 0.5) / n) * PI * 2 // buckets offset so the bottom of the wheel is a gap between two
    a.at([0, 0, 0], [0, 0, t], () => {
      a.cbox(R - SOLE, 0.1, Wd - 0.16, wood, { pos: [(R + SOLE) / 2, 0, 0], jitter: 0.06 })
      a.cbox(0.42, 0.08, Wd - 0.16, wood, { pos: [R - 0.14, 0.16, 0], rot: [0, 0, 1.0] })
    })
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 8; j++) {
      const t = (j / 8) * PI * 2 + 0.2
      a.at([0, 0, s * (Wd / 2 - 0.22)], [0, 0, t], () => a.cbox(SOLE - 0.55, 0.26, 0.2, dark, { pos: [(SOLE + 0.55) / 2, 0, 0] }))
    }
  a.ccyl(0.62, Wd + 0.3, 12, dark, { rot: [PI / 2, 0, 0] })
  for (const s of [-1, 1]) a.ccyl(0.67, 0.12, 12, iron, { pos: [0, 0, s * (Wd / 2 + 0.06)], rot: [PI / 2, 0, 0] })
  const wall = MILL.z - WHEEL.z, bearing = 2.0
  a.ccyl(0.2, bearing - wall, 8, iron, { pos: [0, 0, (wall + bearing) / 2], rot: [PI / 2, 0, 0] })
  // the outer bearing on a timber trestle standing on the race's far kerb
  const g = -WHEEL.y
  for (const s of [-1, 1]) a.beam([s * 1.8, g, 2.25], [s * 0.22, -0.3, 2.0], 0.26, dark)
  a.beam([-1.2, g + 1.6, 2.2], [1.2, g + 1.6, 2.2], 0.2, dark)
  a.cbox(0.8, 0.5, 0.55, dark, { pos: [0, -0.35, 2.0] })
  // icicles off the rims and bucket tips (none in the gap at the bottom), and the frozen splash either side of it
  for (const s of [-1, 1])
    for (let i = 0; i < 22; i++) {
      const t = -PI + 0.12 + (i / 21) * (PI - 0.24)
      if (abs(t + PI / 2) < 0.32) continue
      const len = (0.35 + a.rand() * 0.9) * (0.5 + 0.5 * abs(cos(t)))
      const x = cos(t) * (R - 0.05), y = sin(t) * (R - 0.05)
      if (WHEEL.y + y - len < RACE.y + 0.2) continue
      a.cone(0.05 + len * 0.04, len, 5, ice, { pos: [x, y, s * (Wd / 2 - 0.08)], rot: [PI, 0, 0], bare: true })
    }
  for (let k = 0; k < n; k++) {
    const t = -PI / 2 + ((k + 0.5) / n) * PI * 2
    if (sin(t) > -0.15 || abs(t + PI / 2) < 0.35) continue
    const x = cos(t) * (R - 0.2), y = sin(t) * (R - 0.2)
    const len = 0.4 + a.rand() * 0.7
    if (WHEEL.y + y - len < RACE.y + 0.25) continue
    for (const z of [-0.5, 0.3]) a.cone(0.06, len, 5, ice, { pos: [x, y, z], rot: [PI, 0, 0], bare: true })
  }
  for (const s of [-1, 1]) a.blob(2.3, 0.9, Wd + 1.0, '#cfe6f0', { pos: [s * 2.0, g + RACE.y + 0.1, 0], detail: 1, rough: 0.12, bare: true })
}

/** The granary (frame at its front-centre, front facing +Z), raised on staddle stones, with its dock, wagon and lean-to. */
function granary(a: Asm, cs: PShape[], clutter: Asm) {
  const { w: W, d: D, floor: F, eave: E } = GRAN
  const rise = 3.3
  for (const x of [-4.4, 0, 4.4])
    for (const z of [-0.6, -2.9, -5.1, -7.4]) {
      a.cyl(0.16, 0.24, 0.64, 6, '#8d887e', { pos: [x, 0, z] })
      a.cyl(0.44, 0.38, 0.16, 8, '#a19c91', { pos: [x, 0.62, z] })
    }
  a.box(W + 0.24, 0.18, D + 0.24, '#3e3026', { pos: [0, 0.78, -D / 2] })
  a.box(W, E - F, D, '#4b3a2d', { pos: [0, F, -D / 2] })
  eachFace(a, W, D, (face, w) => {
    for (let y = F + 0.22; y < E - 0.05; y += 0.29) a.cbox(w + 0.04, 0.08, 0.05, '#5d4938', { pos: [0, y, 0.025], jitter: 0.04 })
    for (const s of [-1, 1]) a.cbox(0.22, E - F, 0.12, '#8a6a4a', { pos: [s * (w / 2 - 0.08), (E + F) / 2, 0.07] })
    a.cbox(w, 0.16, 0.12, '#8a6a4a', { pos: [0, E - 0.08, 0.07] })
    if (face === 'right' || face === 'left') windowAt(a, 0, 2.9, 0.8, 0.7, false, '#8a6a4a')
  })
  // gable ends front and back (the ridge runs front to back), a loft door and a pulley beam on the front
  a.at([0, 0, -D / 2], PI / 2, () => {
    gableEnds(a, D, W / 2, E, rise, '#4b3a2d')
    gableRoof(a, D, W / 2, E, rise, '#9c4b36', { ov: 0.45, gv: 0.35, t: 0.24, ridge: '#7d3a2a' })
  })
  for (let y = E + 0.25; y < E + rise - 0.3; y += 0.29) {
    const half = (W / 2) * (1 - (y - E) / rise) - 0.15
    a.cbox(half * 2, 0.08, 0.05, '#5d4938', { pos: [0, y, 0.03] })
  }
  doorAt(a, 0, F, 1.5, 2.25)
  a.at([0, E + 0.25, 0.03], 0, () => doorAt(a, 0, 0, 1.1, 1.4, '#6a4e38'))
  a.cbox(0.2, 0.2, 1.4, '#3e3026', { pos: [0, E + rise - 0.55, 0.65] })
  a.cbox(0.03, 2.2, 0.03, '#b39a6a', { pos: [0, E + rise - 1.75, 1.3] })
  // the loading dock along the front, with steps at its east end
  a.box(W, 0.14, 2.4, '#8a6a48', { pos: [0, 0.88, 1.2] })
  for (const x of [-4.8, -1.6, 1.6, 4.8]) for (const z of [0.2, 2.25]) a.box(0.18, 0.9, 0.18, '#4a3628', { pos: [x, 0, z] })
  a.cbox(W, 0.3, 0.06, '#6e5236', { pos: [0, 0.78, 2.42] })
  for (let i = 0; i < 3; i++) a.box(1.3, 0.3 * (i + 1), 0.42, '#8a6a48', { pos: [W / 2 + 0.75, 0, 2.15 - i * 0.42] })
  cs.push({ kind: 'box', x: GRAN.x, y: (E + rise * 0.5) / 2, z: GRAN.z - D / 2, hx: W / 2 + 0.2, hy: (E + rise * 0.5) / 2, hz: D / 2 + 0.2 })
  cs.push({ kind: 'box', x: GRAN.x, y: 0.5, z: GRAN.z + 1.2, hx: W / 2, hy: 0.5, hz: 1.2 })
  cs.push({ kind: 'box', x: GRAN.x + W / 2 + 0.75, y: 0.25, z: GRAN.z + 1.7, hx: 0.65, hy: 0.25, hz: 0.65 })
  // sacks on the dock
  putProp(clutter, P.sacks(71), [-3.4, 1.02, 1.2], 0.3)
  putProp(clutter, P.sacks(72), [2.6, 1.02, 1.1], -0.4)
  // the lean-to on the east side: posts, a mono-pitch roof, and a wall of grain sacks along its open side
  const { x0, x1, z0, z1 } = LEAN
  for (const z of [z0 + 0.2, (z0 + z1) / 2, z1 - 0.2]) {
    a.box(0.2, 2.5, 0.2, '#4a3628', { pos: [x1 - 0.15, 0, z] })
    cs.push({ kind: 'cyl', x: GRAN.x + x1 - 0.15, y: 1.25, z: GRAN.z + z, r: 0.18, hh: 1.25 })
  }
  {
    const ang = atan2(3.65 - 2.45, x1 - x0)
    const len = hypot(x1 - x0, 1.2) + 0.5
    a.cbox(len, 0.16, z1 - z0 + 0.5, '#5f6066', { pos: [(x0 + x1) / 2 + 0.2, (3.65 + 2.45) / 2 + 0.12, (z0 + z1) / 2], rot: [0, 0, -ang] })
  }
  for (const [z, yaw] of [[-6.6, 0.1], [-4.95, -0.2], [-3.3, 0.25], [-1.65, 0]] as [number, number][]) putProp(clutter, P.sacks(80 + floor(z)), [x1 - 1.1, 0, z], PI / 2 + yaw)
  cs.push({ kind: 'box', x: GRAN.x + x1 - 1.05, y: 0.6, z: GRAN.z + (z0 + z1) / 2 + 0.1, hx: 0.55, hy: 0.6, hz: 3.0 })
  // the wagon backed up to the dock: painted bed, red wheels, sacks under snow, shafts toward the yard
  clutter.at([-1.6, 0, 5.4], 0, () => {
    const blue = '#5d7486', red = '#a33b2f'
    clutter.box(2.0, 0.14, 4.2, '#7a5b3e', { pos: [0, 1.05, 0] })
    for (const s of [-1, 1]) clutter.box(0.08, 0.55, 4.2, blue, { pos: [s * 1.0, 1.15, 0] })
    clutter.box(2.0, 0.55, 0.08, blue, { pos: [0, 1.15, -2.08] })
    clutter.box(2.0, 0.55, 0.08, blue, { pos: [0, 1.15, 2.08] })
    for (const [z, r] of [[-1.3, 0.72], [1.4, 0.55]] as [number, number][])
      for (const s of [-1, 1]) {
        clutter.add(annulus(r - 0.1, r, 0.1, 16), red, { pos: [s * 1.12, r, z], rot: [0, PI / 2, 0] })
        clutter.ccyl(0.13, 0.2, 8, '#3a2c22', { pos: [s * 1.12, r, z], rot: [0, 0, PI / 2] })
        for (let k = 0; k < 5; k++) clutter.at([s * 1.12, r, z], [k * (PI / 5), 0, 0], () => clutter.cbox(0.05, r * 2 - 0.1, 0.06, red, {}))
      }
    for (const s of [-1, 1]) clutter.beam([s * 0.45, 0.9, 2.1], [s * 0.4, 0.15, 4.4], 0.1, '#5b4331')
    putProp(clutter, P.sacks(73), [-0.1, 1.12, -0.9], 0.2)
    putProp(clutter, P.sacks(74), [0.1, 1.12, 0.8], -0.5)
  })
  cs.push({ kind: 'box', x: GRAN.x - 1.6, y: 0.9, z: GRAN.z + 5.4, hx: 1.2, hy: 0.9, hz: 2.2 })
}

// ---------------------------------------------------------------------------------------------------------
// The farmyard round the pad: a cart shed, a dovecote and a flour stall by the track, the hen house, the donkey's
// paddock

type Frame = { x: number; z: number; yaw: number }

/** A point given in a turned frame, in POI-local coordinates. */
function toPoi(f: Frame, lx: number, lz: number): [number, number] {
  const c = cos(f.yaw), s = sin(f.yaw)
  return [f.x + lx * c + lz * s, f.z - lx * s + lz * c]
}
/** A box collider given in a turned frame's coordinates. */
function colBox(cs: PShape[], f: Frame, lx: number, ly: number, lz: number, hx: number, hy: number, hz: number) {
  const [x, z] = toPoi(f, lx, lz)
  cs.push({ kind: 'box', x, y: ly, z, hx, hy, hz, ry: f.yaw })
}

/** The cart shed's centre, its open front facing +X (toward the track). */
const SHED: Frame = { x: -22, z: 13, yaw: PI / 2 }
const DOVECOTE = { x: -16.8, z: 4.6 }
const STALL: Frame = { x: -18.6, z: 22.6, yaw: 1.3 }
const COOP: Frame = { x: -14, z: 28.5, yaw: 0.45 }
/** The donkey's paddock, behind the halt: its line-side rail at z 30, where the rail's bed has not yet lifted the
 *  ground (the oak stands just behind its back rail). */
export const PADDOCK = { x0: 23, x1: 35, z0: 21, z1: 30, gate0: 24.3, gate1: 27.3 }
/** The frozen duck pond in the pad's front half, between the lane and the paddock. */
export const DUCKPOND = { x: 14.8, z: 24.4, rx: 4.2, rz: 2.8 }
/** The donkey: its feet, and the yaw of its +X (the way it faces). */
export const DONKEY: Frame = { x: 28.6, z: 25.2, yaw: -2.8 }
/** The donkey's poll (the head's pivot), in the donkey's own frame. */
const POLL: V3 = [0.86, 1.68, 0]

/** Vertical boards filling a gable triangle under a roof whose ridge runs along local X (wall at x). */
function gableBoards(a: Asm, x: number, hd: number, e: number, rise: number, col: string) {
  for (let z = -hd + 0.15; z < hd - 0.05; z += 0.3) {
    const h = rise * (1 - abs(z) / hd) - 0.05
    if (h > 0.08) a.box(0.08, h, 0.28, col, { pos: [x, e, z], jitter: 0.08 })
  }
}

/** The cart shed (frame at its centre, open front facing +Z): boarded back and ends on a stone sill, posts and a
 *  wall plate along the open front, a slate roof; inside, a hay cart backed in, a cord of logs, a ladder, a spare wheel. */
function cartShed(a: Asm, cs: PShape[]) {
  const L = 8, D = 4.6, E = 2.7, rise = 1.6
  const boards = '#5d4938', post = '#4a3628', sill = '#8f897e'
  a.box(L, 0.4, 0.34, sill, { pos: [0, 0, -D / 2 + 0.17] })
  for (let x = -L / 2 + 0.15; x < L / 2 - 0.1; x += 0.3) a.box(0.28, E - 0.4, 0.08, boards, { pos: [x, 0.4, -D / 2 + 0.12], jitter: 0.08 })
  for (const s of [-1, 1]) {
    a.box(0.34, 0.4, D, sill, { pos: [s * (L / 2 - 0.17), 0, 0] })
    for (let z = -D / 2 + 0.15; z < D / 2 - 0.1; z += 0.3) a.box(0.08, E - 0.4, 0.28, boards, { pos: [s * (L / 2 - 0.12), 0.4, z], jitter: 0.08 })
    gableBoards(a, s * (L / 2 - 0.12), D / 2, E, rise, boards)
  }
  for (const x of [-L / 2 + 0.14, -L / 6, L / 6, L / 2 - 0.14]) a.box(0.24, E, 0.24, post, { pos: [x, 0, D / 2 - 0.12] })
  for (const z of [D / 2 - 0.12, -D / 2 + 0.12]) a.cbox(L + 0.1, 0.24, 0.24, post, { pos: [0, E - 0.12, z] })
  for (const x of [-L / 6, L / 6]) for (const s of [-1, 1]) a.beam([x, E - 0.85, D / 2 - 0.12], [x + s * 0.8, E - 0.2, D / 2 - 0.12], 0.12, post)
  for (const x of [-L / 2 + 0.14, 0, L / 2 - 0.14]) a.cbox(0.16, 0.16, D - 0.2, post, { pos: [x, E - 0.1, 0] })
  gableRoof(a, L, D / 2, E, rise, '#4c4f57', { ov: 0.45, gv: 0.4, t: 0.22, ridge: '#3e4047' })
  // a hay cart backed in, its shafts out under the eaves; logs along the back wall, a ladder, a spare wheel
  putProp(a, P.cart(611, false), [-1.75, 0, 0.1], 0, 1, true)
  putProp(a, P.woodpile(612), [2.1, 0, -1.5], PI / 2, 1, true)
  a.at([0.55, 0, -2.0], [-0.12, 0, 0], () => {
    for (const s of [-1, 1]) a.cbox(0.07, 2.7, 0.07, '#8a6a48', { pos: [s * 0.22, 1.35, 0], bare: true })
    for (let i = 0; i < 8; i++) a.cbox(0.44, 0.05, 0.05, '#6e5236', { pos: [0, 0.3 + i * 0.32, 0], bare: true })
  })
  a.at([3.55, 0.62, 1.3], [-0.16, PI / 2, 0], () => {
    a.add(annulus(0.52, 0.62, 0.08, 16), '#4a3628', { bare: true })
    for (let k = 0; k < 3; k++) a.at([0, 0, 0], [0, 0, (k * PI) / 3], () => a.cbox(0.05, 1.08, 0.05, '#5b4331', { bare: true }))
  })
  // snow banked against the north end
  a.blob(1.4, 0.7, D * 0.9, '#f6f5f2', { pos: [L / 2 + 0.55, 0.05, 0], detail: 1, rough: 0.06 })
  colBox(cs, SHED, 0, E / 2, -D / 2 + 0.17, L / 2, E / 2, 0.2)
  for (const s of [-1, 1]) colBox(cs, SHED, s * (L / 2 - 0.15), E / 2, 0, 0.2, E / 2, D / 2)
  colBox(cs, SHED, -1.75, 0.9, 0.1, 1.15, 0.9, 1.75)
  colBox(cs, SHED, 2.1, 0.7, -1.5, 1.35, 0.7, 0.62)
  for (const x of [-L / 6, L / 6]) {
    const [px, pz] = toPoi(SHED, x, D / 2 - 0.12)
    cs.push({ kind: 'cyl', x: px, y: E / 2, z: pz, r: 0.16, hh: E / 2 })
  }
}

/** A dovecote on a post: a white six-sided house with two rows of holes and perches, a red roof, doves about it. */
function dovecote(a: Asm, birds: Asm) {
  const post = '#4a3628'
  a.cyl(0.11, 0.14, 3.35, 6, post, { pos: [0, -0.1, 0] })
  for (let k = 0; k < 3; k++) {
    const t = (k / 3) * PI * 2 + 0.3
    a.beam([cos(t) * 0.1, 2.5, sin(t) * 0.1], [cos(t) * 0.55, 3.27, sin(t) * 0.55], 0.07, post)
  }
  a.cyl(0.8, 0.72, 0.12, 6, post, { pos: [0, 3.25, 0] })
  a.cyl(0.66, 0.66, 1.15, 6, '#ece6da', { pos: [0, 3.37, 0] })
  a.cyl(0.74, 0.74, 0.07, 6, post, { pos: [0, 3.92, 0] })
  const ap = 0.66 * cos(PI / 6)
  for (let k = 0; k < 6; k++)
    a.at([0, 0, 0], PI / 6 + (k * PI) / 3, () => {
      for (const y of [3.64, 4.2]) {
        a.cbox(0.17, 0.22, 0.03, '#2a211b', { pos: [0, y, ap + 0.005], bare: true })
        a.cbox(0.28, 0.04, 0.16, post, { pos: [0, y - 0.14, ap + 0.08] })
      }
    })
  a.cone(1.0, 0.95, 6, '#8a3a2c', { pos: [0, 4.52, 0] })
  a.cyl(0.03, 0.03, 0.4, 4, '#2b2a2e', { pos: [0, 5.38, 0] })
  a.ball(0.13, 0.13, 0.13, '#2b2a2e', { pos: [0, 5.8, 0], w: 6, h: 4 })
  const dove = (k: number, y: number, out: number, turn: number) =>
    birds.at([0, 0, 0], PI / 6 + (k * PI) / 3, () =>
      birds.at([0, y, out], -PI / 2 + turn, () => {
        birds.ball(0.26, 0.16, 0.15, '#f1efea', { pos: [0, 0.08, 0], w: 6, h: 4 })
        birds.ball(0.11, 0.11, 0.11, '#f1efea', { pos: [0.11, 0.17, 0], w: 6, h: 4 })
        birds.cone(0.022, 0.06, 4, '#d9a35a', { pos: [0.19, 0.16, 0], rot: [0, 0, -PI / 2] })
        birds.cbox(0.13, 0.03, 0.09, '#d8d4cc', { pos: [-0.15, 0.08, 0], rot: [0, 0, 0.3] })
      }),
    )
  dove(0, 3.52, ap + 0.1, 0.3)
  dove(2, 4.08, ap + 0.1, -0.4)
  dove(3, 3.52, ap + 0.1, 0.9)
  dove(5, 4.58, 0.8, 0.2)
}

/** The flour stall by the track (frame at its centre, counter facing +Z): a trestle counter under a striped awning,
 *  sacks and open bins of flour, loaves, a pair of scales, a chalk board and a lantern. */
function flourStall(a: Asm) {
  const W = 2.8, D = 1.2, wood = '#8a6a48', dark = '#4a3628', red = '#b8352c', cream = '#efe6d2'
  for (const s of [-1, 1]) {
    a.beam([s * 1.1, 0, -0.45], [s * 1.1, 0.86, 0], 0.07, dark)
    a.beam([s * 1.1, 0, 0.45], [s * 1.1, 0.86, 0], 0.07, dark)
  }
  a.box(W, 0.07, D, wood, { pos: [0, 0.86, 0], jitter: 0.05 })
  a.cbox(W + 0.04, 0.5, 0.025, cream, { pos: [0, 0.62, D / 2 + 0.02] })
  for (let i = 0; i < 7; i++) a.cbox(0.025, 0.5, 0.03, '#d8ccb4', { pos: [-W / 2 + ((i + 0.5) * W) / 7, 0.62, D / 2 + 0.035] })
  // posts and the awning, sloping down to the front, with a striped valance
  const z0 = -D / 2 - 0.25, z1 = D / 2 + 0.55, y0 = 2.7, y1 = 2.3
  for (const s of [-1, 1]) {
    a.box(0.09, y1, 0.09, dark, { pos: [s * (W / 2 + 0.1), 0, z1 - 0.12] })
    a.box(0.09, y0, 0.09, dark, { pos: [s * (W / 2 + 0.1), 0, z0 + 0.1] })
  }
  a.cbox(W + 0.3, 0.09, 0.09, dark, { pos: [0, y1 - 0.05, z1 - 0.12] })
  a.cbox(W + 0.3, 0.09, 0.09, dark, { pos: [0, y0 - 0.05, z0 + 0.1] })
  const ang = atan2(y0 - y1, z1 - z0), len = hypot(z1 - z0, y0 - y1), n = 8, sw = (W + 0.6) / n
  for (let i = 0; i < n; i++) {
    const x = -(W + 0.6) / 2 + (i + 0.5) * sw
    const c = i % 2 ? cream : red
    a.cbox(sw, 0.04, len, c, { pos: [x, (y0 + y1) / 2 + 0.04, (z0 + z1) / 2], rot: [ang, 0, 0] })
    a.cbox(sw - 0.015, 0.24, 0.02, c, { pos: [x, y1 - 0.1, z1 + 0.01], bare: true })
    a.cbox(sw - 0.015, 0.24, 0.02, c, { pos: [x, y0 - 0.06, z0 - 0.01], bare: true })
  }
  // the goods: a stack of sacks, open bins of flour, loaves on a board, scales
  putProp(a, P.sacks(613), [-0.85, 0.9, -0.15], 0.3, 0.55, true)
  for (const [x, z] of [[0.15, 0.05], [0.6, -0.28]] as [number, number][]) {
    a.cyl(0.2, 0.22, 0.32, 8, '#ddd2bb', { pos: [x, 0.9, z], bare: true })
    a.blob(0.38, 0.16, 0.38, '#f6f2ea', { pos: [x, 1.22, z], detail: 1, rough: 0.05, bare: true })
  }
  a.box(0.62, 0.04, 0.42, '#6e5236', { pos: [1.05, 0.93, 0.18], bare: true })
  for (let k = 0; k < 4; k++) a.ball(0.25, 0.13, 0.15, '#b77b3e', { pos: [0.92 + (k % 2) * 0.27, 1.03, 0.08 + floor(k / 2) * 0.2], rot: 0.3, w: 8, h: 5, bare: true })
  a.cyl(0.02, 0.02, 0.45, 4, '#3d3e44', { pos: [0.45, 0.93, 0.36], bare: true })
  a.cbox(0.5, 0.025, 0.025, '#3d3e44', { pos: [0.45, 1.38, 0.36], bare: true })
  for (const s of [-1, 1]) {
    a.cbox(0.01, 0.2, 0.01, '#3d3e44', { pos: [0.45 + s * 0.24, 1.28, 0.36], bare: true })
    a.cyl(0.1, 0.07, 0.03, 8, '#b08a3c', { pos: [0.45 + s * 0.24, 1.16, 0.36], bare: true })
  }
  // more sacks behind, a barrel with a broom, the lantern on the front beam
  putProp(a, P.sacks(614), [0.5, 0, -1.3], -0.4, 0.8)
  a.cyl(0.32, 0.3, 0.8, 10, '#6e5236', { pos: [-1.85, 0, -0.55] })
  a.beam([-1.8, 0.4, -0.5], [-1.95, 1.75, -0.65], 0.04, '#a07a50')
  a.cone(0.13, 0.4, 6, '#c9a35a', { pos: [-1.8, 0.82, -0.5], rot: [PI, 0, 0] })
  a.cbox(0.03, 0.32, 0.03, '#2b2a2e', { pos: [1.05, y1 - 0.26, z1 - 0.12] })
  a.cbox(0.2, 0.26, 0.2, '#ffc070', { pos: [1.05, y1 - 0.55, z1 - 0.12], glow: true, intensity: 2.6 })
  a.cbox(0.26, 0.04, 0.26, '#2b2a2e', { pos: [1.05, y1 - 0.7, z1 - 0.12] })
  a.cone(0.2, 0.14, 4, '#2b2a2e', { pos: [1.05, y1 - 0.43, z1 - 0.12], rot: PI / 4 })
  // a chalk board on an easel out front, its prices chalked as white strokes
  a.at([-1.75, 0, 1.25], 0.45, () => {
    for (const s of [-1, 1]) a.beam([s * 0.32, 0, 0.18], [s * 0.28, 1.15, 0], 0.05, dark)
    a.beam([0, 0, -0.32], [0, 1.1, -0.02], 0.04, dark)
    a.at([0, 0.72, 0.1], [-0.16, 0, 0], () => {
      a.cbox(0.64, 0.78, 0.04, '#2f3b34', {})
      a.cbox(0.7, 0.05, 0.06, wood, { pos: [0, 0.4, 0] })
      a.cbox(0.7, 0.05, 0.06, wood, { pos: [0, -0.4, 0] })
      for (const [y, w] of [[0.24, 0.42], [0.1, 0.3], [-0.06, 0.36], [-0.2, 0.24]] as [number, number][]) a.cbox(w, 0.035, 0.01, '#e8e4dc', { pos: [-0.04, y, 0.025], bare: true })
    })
  })
}

/** A post-and-rail run from (ax, az) to (bx, bz): posts every ~2 m, two rails, its collider in pieces of at most
 *  4 m (the rail survey measures a box by the length of its xz half extents, and the paddock stands by the halt). */
function railRun(a: Asm, cs: PShape[], ax: number, az: number, bx: number, bz: number) {
  const L = hypot(bx - ax, bz - az), yaw = atan2(bx - ax, bz - az)
  const n = max(1, Math.round(L / 2))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    a.box(0.15, 1.3, 0.15, '#5b4331', { pos: [ax + (bx - ax) * t, -0.1, az + (bz - az) * t], rot: yaw + a.r(-0.1, 0.1), jitter: 0.08 })
  }
  for (const y of [0.5, 1.0]) a.beam([ax, y, az], [bx, y + a.r(-0.04, 0.04), bz], [0.08, 0.14], '#7a5b3e')
  const m = ceil(L / 4)
  for (let k = 0; k < m; k++) {
    const t = (k + 0.5) / m
    cs.push({ kind: 'box', x: ax + (bx - ax) * t, y: 0.6, z: az + (bz - az) * t, hx: 0.12, hy: 0.6, hz: L / m / 2, ry: yaw })
  }
}

/** The mill's donkey (frame at its feet, facing +X): grey-brown coat, pale muzzle and belly, a dark stripe down its
 *  back. Its head is a separate piece (pivot at the poll) so it can nod. */
function donkeyBody(a: Asm) {
  const coat = '#8b8079', pale = '#d9d3c9', dark = '#4a423d'
  a.ball(1.5, 0.8, 0.74, coat, { pos: [0, 1.08, 0], w: 10, h: 7 })
  a.ball(1.1, 0.42, 0.62, pale, { pos: [0, 0.86, 0], w: 8, h: 5 })
  a.cbox(1.3, 0.05, 0.1, dark, { pos: [0, 1.47, 0] })
  for (const x of [-0.5, 0.5])
    for (const z of [-0.2, 0.2]) {
      a.limb([x, 0.95, z], [x * 1.03, 0.25, z], 0.09, 0.065, 5, coat)
      a.limb([x * 1.03, 0.25, z], [x * 1.03, 0, z], 0.065, 0.075, 5, dark)
    }
  a.limb([0.52, 1.18, 0], [POLL[0], POLL[1], 0], 0.27, 0.17, 6, coat)
  a.beam([0.5, 1.46, 0], [POLL[0] - 0.02, POLL[1] + 0.18, 0], [0.07, 0.06], dark)
  a.limb([-0.72, 1.25, 0], [-0.86, 0.68, 0], 0.05, 0.03, 4, coat)
  a.ball(0.12, 0.22, 0.12, dark, { pos: [-0.87, 0.6, 0], w: 5, h: 4 })
}
/** The donkey's head, pivoting at its poll (origin), muzzle forward (+X) and down. */
function donkeyHead(a: Asm) {
  const coat = '#8b8079'
  a.beam([0, 0, 0], [0.42, -0.4, 0], [0.24, 0.22], coat)
  a.ball(0.27, 0.25, 0.23, '#bdb4aa', { pos: [0.48, -0.46, 0], w: 7, h: 5 })
  for (const z of [-0.06, 0.06]) a.ball(0.04, 0.03, 0.03, '#5a4f48', { pos: [0.61, -0.47, z], w: 4, h: 3 })
  for (const z of [-1, 1]) {
    a.cone(0.06, 0.44, 4, coat, { pos: [-0.02, 0.04, z * 0.07], rot: [z * 0.35, 0, -0.3] })
    a.cone(0.035, 0.3, 4, '#3f3833', { pos: [-0.01, 0.1, z * 0.075], rot: [z * 0.35, 0, -0.3] })
    a.ball(0.1, 0.09, 0.05, '#d6cfc6', { pos: [0.17, -0.13, z * 0.105], w: 6, h: 4 })
    a.ball(0.06, 0.06, 0.04, '#1e1a18', { pos: [0.18, -0.13, z * 0.125], w: 5, h: 4 })
  }
}

// ---------------------------------------------------------------------------------------------------------
// Everything together

export type PoiBuilt = {
  /** merged meshes; `bare`: the whole group without snow (the room inside the house) */
  groups: { name: string; built: Built; shadow: boolean; detail: boolean; bare?: boolean }[]
  ice: THREE.BufferGeometry
  track: THREE.BufferGeometry
  /** every Christmas light (twinkling) and the house's front-window glass */
  bulbs: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  cols: PShape[]
  smoke: V3[]
  light: V3
  sign: { pos: V3; yaw: number }
  board: { pos: V3 }
  donkey: { head: THREE.BufferGeometry; pos: V3; yaw: number }
  hoist: { geo: THREE.BufferGeometry; pos: V3 }
}

export function buildPoi(): PoiBuilt {
  const cs: PShape[] = []
  const race = racePath()

  // --- the mill and its wheel
  const mill = new Asm(501)
  mill.at([MILL.x, 0, MILL.z], 0, () => millHouse(mill, cs))
  const wheel = new Asm(502)
  wheel.at([WHEEL.x, WHEEL.y, WHEEL.z], 0, () => waterwheel(wheel))
  cs.push({ kind: 'box', x: WHEEL.x, y: 6.2, z: WHEEL.z, hx: WHEEL.r, hy: 4.0, hz: WHEEL.w / 2 + 0.1 })
  for (const s of [-1, 1]) cs.push({ kind: 'box', x: WHEEL.x + s * 2.7, y: 1.1, z: WHEEL.z, hx: 1.9, hy: 1.1, hz: WHEEL.w / 2 + 0.1 })

  // --- the race's kerbs (none where the mill's own walls are its bank), footbridges and the sluice
  const works = new Asm(503)
  const kerbCols = ['#8c8a86', '#7d7a74', '#9a968e', '#86817a', '#a09c94']
  for (const side of [1, -1]) {
    let acc = 0
    for (let i = 1; i < race.length; i++) {
      const p = race[i], q = race[i - 1]
      acc += hypot(p.x - q.x, p.z - q.z)
      if (acc < 0.92) continue
      acc = 0
      if (side === 1 && p.wall) continue
      const f = frameAt(race, i)
      const off = p.hw + 0.34
      const x = p.x + f.nx * off * side, z = p.z + f.nz * off * side
      if (abs(x - DOOR_X) < 1.4 && z > -6 && z < -2) continue // the footbridge lands here
      works.box(works.r(0.82, 1.05), works.r(0.42, 0.58), works.r(0.5, 0.62), kerbCols[floor(works.rand() * kerbCols.length)], { pos: [x, -0.05, z], rot: atan2(f.hx, f.hz) + PI / 2 + works.r(-0.12, 0.12), jitter: 0.06 })
    }
  }
  // footbridge to the mill door: a level plank deck over the race, a ramp down to the yard
  works.at([DOOR_X, 0, 0], 0, () => {
    const deckY = 0.5
    for (let z = -7.95; z < -4.0; z += 0.32) works.cbox(2.4, 0.08, 0.28, '#8a6a48', { pos: [0, deckY, z + 0.14], jitter: 0.07 })
    const rl = hypot(2.0, deckY)
    const ra = atan2(deckY, 2.0)
    for (let k = 0; k < 6; k++) {
      const f = (k + 0.5) / 6
      works.cbox(2.4, 0.08, rl / 6 - 0.04, '#8a6a48', { pos: [0, deckY * (1 - f), -4.0 + 2.0 * f], rot: [ra, 0, 0], jitter: 0.07 })
    }
    for (const s of [-1, 1]) {
      works.cbox(0.12, 0.26, 4.0, '#4a3628', { pos: [s * 1.22, deckY - 0.12, -6.0] })
      for (const z of [-7.8, -6.0, -4.1]) works.box(0.14, 1.05, 0.14, '#4a3628', { pos: [s * 1.2, deckY - 0.1, z] })
      works.cbox(0.12, 0.1, 3.9, '#8a6a48', { pos: [s * 1.2, deckY + 0.98, -5.95] })
      works.beam([s * 1.2, deckY + 0.95, -4.1], [s * 1.2, 0.35, -2.2], 0.1, '#8a6a48')
      works.box(0.14, 0.4, 0.14, '#4a3628', { pos: [s * 1.2, 0, -2.2] })
    }
  })
  cs.push({ kind: 'box', x: DOOR_X, y: 0.25, z: -6.0, hx: 1.2, hy: 0.25, hz: 2.0 })
  cs.push({ kind: 'box', x: DOOR_X, y: 0.25 - 0.18, z: -3.0, hx: 1.2, hy: 0.18, hz: 1.05, rx: atan2(0.5, 2.0) })
  // a plank bridge over the headrace behind the mill (the way round to the quay)
  works.at([-5.2, 0, -27], 0, () => {
    for (let k = 0; k < 4; k++) works.cbox(5.0, 0.1, 0.3, '#8a6a48', { pos: [0, 0.32, -0.48 + k * 0.32], jitter: 0.08 })
    for (const x of [-2.3, 2.3]) works.cbox(0.3, 0.3, 1.4, '#5b4331', { pos: [x, 0.15, 0] })
    works.box(0.1, 1.0, 0.1, '#4a3628', { pos: [-2.2, 0.3, 0.62] })
    works.box(0.1, 1.0, 0.1, '#4a3628', { pos: [2.2, 0.3, 0.62] })
    works.cbox(4.4, 0.08, 0.08, '#8a6a48', { pos: [0, 1.25, 0.62] })
  })
  // the sluice at the pond: stone cheeks, a timber gate with its racks, a beam and a windlass
  {
    let acc = 0, i = 1
    for (; i < race.length && acc < 2.2; i++) acc += hypot(race[i].x - race[i - 1].x, race[i].z - race[i - 1].z)
    const p = race[i], f = frameAt(race, i)
    const yaw = atan2(f.nx, f.nz) // local Z across the channel
    works.at([p.x, 0, p.z], yaw, () => {
      for (const s of [-1, 1]) {
        works.box(1.4, 2.4, 1.6, '#8f897e', { pos: [0, 0, s * (RACE.hw + 0.7)] })
        works.box(1.6, 0.18, 1.8, '#c2b8a6', { pos: [0, 2.4, s * (RACE.hw + 0.7)] })
      }
      for (let k = 0; k < 8; k++) works.box(0.18, 1.55, (2 * RACE.hw) / 8 - 0.03, '#5b4331', { pos: [0, 0, -RACE.hw + ((k + 0.5) * 2 * RACE.hw) / 8], jitter: 0.06 })
      works.cbox(0.24, 0.24, 2 * RACE.hw + 2.6, '#4a3628', { pos: [0, 2.7, 0] })
      for (const s of [-1, 1]) works.box(0.14, 2.3, 0.14, '#3e3026', { pos: [0, 1.4, s * 0.8] })
      works.at([0, 3.15, 0], [0, 0, 0], () => {
        works.add(annulus(0.42, 0.5, 0.08, 14), '#3d3e44', { rot: [0, PI / 2, 0] })
        for (let k = 0; k < 3; k++) works.at([0, 0, 0], [k * (PI / 3), 0, 0], () => works.cbox(0.05, 0.9, 0.05, '#3d3e44', {}))
      })
      for (let k = 0; k < 7; k++) works.cone(0.05, 0.3 + works.rand() * 0.5, 5, '#d6eef8', { pos: [0.12, 1.5, -RACE.hw + 0.3 + k * 0.55], rot: [PI, 0, 0], bare: true })
    })
    for (const s of [-1, 1]) cs.push({ kind: 'box', x: p.x + f.nx * s * (RACE.hw + 0.7), y: 1.2, z: p.z + f.nz * s * (RACE.hw + 0.7), hx: 0.7, hy: 1.2, hz: 0.8, ry: yaw })
    cs.push({ kind: 'box', x: p.x, y: 0.8, z: p.z, hx: 0.15, hy: 0.8, hz: RACE.hw, ry: yaw })
  }
  // the quay along the pond's near shore: dressed blocks under a coping, steps down to the ice, two bollards, a jetty
  {
    const pts: [number, number][] = []
    for (let th = 2.36; th <= 3.72; th += 0.012) pts.push(loc(pondEdge(th, 0.2)))
    const [pcx, pcz] = loc([POND.u, POND.v])
    let acc = 0, n = 0
    for (let i = 1; i < pts.length; i++) {
      acc += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      if (acc < 1.15) continue
      acc = 0
      const [x, z] = pts[i]
      const [px, pz] = pts[i - 1]
      const yaw = atan2(x - px, z - pz) + PI / 2
      n++
      if (n % 13 === 6) {
        const tl = hypot(pcx - x, pcz - z), tx = (pcx - x) / tl, tz = (pcz - z) / tl
        for (let k = 0; k < 3; k++) works.box(1.1, 0.22 * (3 - k), 0.5, '#a49b8a', { pos: [x + tx * (k * 0.5 - 0.3), -0.02, z + tz * (k * 0.5 - 0.3)], rot: yaw })
        continue
      }
      works.box(1.12, 0.72, 0.85, '#a49b8a', { pos: [x, -0.05, z], rot: yaw + works.r(-0.03, 0.03), jitter: 0.07 })
      works.box(1.16, 0.12, 1.0, '#c4baa8', { pos: [x, 0.67, z], rot: yaw, jitter: 0.04 })
      if (n % 13 === 2) {
        works.cyl(0.14, 0.17, 0.75, 8, '#2f3034', { pos: [x, 0.79, z] })
        works.cyl(0.2, 0.2, 0.08, 8, '#2f3034', { pos: [x, 1.5, z] })
      }
    }
    for (let i = 0; i + 20 < pts.length; i += 20) {
      const [ax, az] = pts[i], [bx, bz] = pts[min(pts.length - 1, i + 20)]
      cs.push({ kind: 'box', x: (ax + bx) / 2, y: 0.45, z: (az + bz) / 2, hx: hypot(bx - ax, bz - az) / 2 + 0.3, hy: 0.45, hz: 0.45, ry: atan2(bx - ax, bz - az) + PI / 2 })
    }
    // the jetty and a rowing boat frozen in beside it
    const [jx, jz] = loc(pondEdge(2.95, 0))
    const [jx2, jz2] = loc(pondEdge(2.95, -6.5))
    const jyaw = atan2(jx2 - jx, jz2 - jz)
    works.at([jx, 0, jz], jyaw, () => {
      for (let z = 0.2; z < 6.4; z += 0.34) works.cbox(1.8, 0.08, 0.3, '#8a6a48', { pos: [0, 0.55, z], jitter: 0.08 })
      for (const z of [0.6, 3.2, 6.2]) for (const s of [-1, 1]) works.cyl(0.11, 0.13, 1.0, 6, '#4a3628', { pos: [s * 0.95, -0.1, z] })
      works.at([2.1, 0.4, 3.6], 0.15, () => {
        const hull = new THREE.SphereGeometry(0.5, 12, 6, 0, PI * 2, PI / 2, PI / 2)
        works.add(hull, '#5d7486', { scale: [1.5, 1.2, 4.2] })
        works.cbox(1.42, 0.06, 3.95, '#3a2c22', { pos: [0, -0.04, 0] })
        works.blob(1.3, 0.35, 3.6, '#f4f2ee', { pos: [0, 0.0, 0], detail: 1, rough: 0.05 })
        for (const z of [-0.6, 0.7]) works.cbox(1.4, 0.07, 0.25, '#7a5b3e', { pos: [0, 0.12, z] })
        works.beam([0.5, 0.15, 0.2], [1.3, 0.25, -1.6], 0.06, '#8a6a48')
      })
    })
    cs.push({ kind: 'box', x: (jx + jx2) / 2, y: 0.3, z: (jz + jz2) / 2, hx: 0.9, hy: 0.3, hz: 3.2, ry: jyaw })
  }

  // --- the granary, its dock, wagon and lean-to
  const gran = new Asm(504)
  const clutter = new Asm(505)
  gran.at([GRAN.x, 0, GRAN.z], 0, () => clutter.at([GRAN.x, 0, GRAN.z], 0, () => granary(gran, cs, clutter)))

  // --- the house at the bottom of the hill, its room, its yard, every coloured light
  const house = new Asm(506)
  const room = new Asm(510)
  const yard = new Asm(511)
  const bulbs = new Bulbs()
  buildHouse(house, room, bulbs, cs)
  buildYard(yard, bulbs, cs)

  // --- the mill yard: barrels, sacks, the hand cart; the pump and trough behind the house
  {
    const barrel = (x: number, z: number, lying = false) => {
      const pts = [[0, 0], [0.34, 0], [0.4, 0.2], [0.43, 0.45], [0.4, 0.7], [0.34, 0.9], [0, 0.9]].map(([px, py]) => new THREE.Vector2(px, py))
      const g = new THREE.LatheGeometry(pts, 12)
      const staves: ColorFn = (p, _n, out) => out.set(abs(p.y - 0.18) < 0.05 || abs(p.y - 0.72) < 0.05 ? '#3d3e44' : '#6e5236')
      clutter.add(g, staves, { pos: lying ? [x, 0.43, z] : [x, 0, z], rot: lying ? [0, 0.6, PI / 2] : 0 })
    }
    barrel(-7.9, -2.7)
    barrel(-7.0, -3.3)
    barrel(-6.4, -2.2, true)
    cs.push({ kind: 'cyl', x: -7.3, y: 0.45, z: -2.8, r: 0.9, hh: 0.45 })
    putProp(clutter, P.sacks(75), [-12.9, 0, -3.1], 0.2)
    // the hand cart: two wheels, a shallow bed with low sides, handles resting on a prop
    clutter.at([HANDCART.x, 0, HANDCART.z], HANDCART.yaw, () => {
      const b = HANDCART.bed
      clutter.box(1.5, 0.08, 1.2, '#7a5b3e', { pos: [0, b - 0.08, 0] })
      for (const s of [-1, 1]) {
        clutter.box(1.5, 0.3, 0.07, '#8a6a48', { pos: [0, b - 0.02, s * 0.62] })
        clutter.box(0.07, 0.3, 1.24, '#8a6a48', { pos: [s * 0.78, b - 0.02, 0] })
        clutter.add(annulus(0.46, 0.55, 0.08, 16), '#4a3628', { pos: [0.1, 0.55, s * 0.74] })
        for (let k = 0; k < 3; k++) clutter.at([0.1, 0.55, s * 0.74], [0, 0, k * (PI / 3)], () => clutter.cbox(0.05, 1.0, 0.05, '#5b4331', {}))
        clutter.beam([-0.75, b - 0.05, s * 0.45], [-1.9, 0.75, s * 0.5], 0.07, '#5b4331')
      }
      clutter.ccyl(0.06, 1.6, 6, '#3d3e44', { pos: [0.1, 0.55, 0], rot: [PI / 2, 0, 0] })
      clutter.box(0.12, 0.62, 0.12, '#5b4331', { pos: [-1.6, 0, 0] })
      clutter.box(0.1, 0.1, 1.1, '#5b4331', { pos: [-1.6, 0.6, 0] })
    })
    for (const s of [-1, 1]) {
      const c = cos(HANDCART.yaw), sn = sin(HANDCART.yaw)
      const lz = s * 0.66
      cs.push({ kind: 'box', x: HANDCART.x + lz * sn, y: 0.45, z: HANDCART.z + lz * c, hx: 0.8, hy: 0.45, hz: 0.06, ry: HANDCART.yaw })
    }
    // the pump and its trough behind the house
    putProp(clutter, P.trough(94), [0.6, 0, -9.4], 0)
    clutter.at([-0.9, 0, -9.4], 0, () => {
      clutter.cyl(0.14, 0.16, 1.3, 8, '#2f4a3e')
      clutter.cyl(0.2, 0.2, 0.2, 8, '#2f4a3e', { pos: [0, 1.3, 0] })
      clutter.beam([0, 1.35, 0], [0.75, 1.7, 0], 0.05, '#2f4a3e')
      clutter.cbox(0.35, 0.07, 0.07, '#2f4a3e', { pos: [0.22, 1.05, 0] })
      clutter.cone(0.05, 0.3, 5, '#d6eef8', { pos: [0.4, 1.0, 0], rot: [PI, 0, 0], bare: true })
    })
    cs.push({ kind: 'box', x: 0.2, y: 0.4, z: -9.4, hx: 1.6, hy: 0.4, hz: 0.45 })
  }

  // --- the farmyard: the cart shed, a dovecote, the stall by the track, the hen house, the donkey's paddock, the
  // woodcutter's block, ducks on the race; two worn-out millstones stood on edge by the track to the mill door
  const farm = new Asm(508)
  const critters = new Asm(509)
  const trees = new Asm(507)
  for (const [x, z, yaw] of [[-13.9, 9.6, 1.45], [-13.6, 12.4, 1.75]] as V3[]) {
    farm.at([x, 0.84, z], [0, yaw, 0.04], () => {
      farm.ccyl(0.95, 0.32, 20, '#9a958c', { rot: [PI / 2, 0, 0] })
      farm.ccyl(0.2, 0.34, 8, '#3d3a36', { rot: [PI / 2, 0, 0] })
      for (let k = 0; k < 10; k++)
        for (const fz of [-0.165, 0.165]) farm.at([0, 0, fz], [0, 0, (k / 10) * PI * 2], () => farm.cbox(0.55, 0.05, 0.02, '#7d786f', { pos: [0.58, 0.12, 0] }))
    })
    cs.push({ kind: 'box', x, y: 0.9, z, hx: 0.95, hy: 0.9, hz: 0.2, ry: yaw })
  }
  farm.at([SHED.x, 0, SHED.z], SHED.yaw, () => cartShed(farm, cs))
  farm.at([DOVECOTE.x, 0, DOVECOTE.z], 0.4, () => critters.at([DOVECOTE.x, 0, DOVECOTE.z], 0.4, () => dovecote(farm, critters)))
  cs.push({ kind: 'cyl', x: DOVECOTE.x, y: 1.6, z: DOVECOTE.z, r: 0.3, hh: 1.6 })
  farm.at([STALL.x, 0, STALL.z], STALL.yaw, () => flourStall(farm))
  colBox(cs, STALL, 0, 0.6, -0.15, 1.6, 0.6, 1.05)
  farm.at([COOP.x, 0, COOP.z], COOP.yaw, () => LM.coop(farm))
  colBox(cs, COOP, 0.3, 1.2, 0, 1.75, 1.2, 1.15)
  for (const [lx, lz, yaw, russet] of [[-1.5, 2.3, 0.4, false], [0.9, 2.9, 2.2, true], [1.9, 1.7, -1.0, false], [-0.3, 3.3, 1.2, true], [-2.4, 1.5, 3.0, false]] as [number, number, number, boolean][]) {
    const [x, z] = toPoi(COOP, lx, lz)
    putProp(critters, P.chicken(620 + floor(lx * 10 + lz), russet), [x, 0, z], COOP.yaw + yaw)
  }
  {
    // the paddock: post and rail, a five-bar gate on the west side standing ajar; a hay rack and a trough
    const { x0, x1, z0, z1, gate0, gate1 } = PADDOCK
    railRun(farm, cs, x0, z0, x1, z0)
    railRun(farm, cs, x1, z0, x1, z1)
    railRun(farm, cs, x1, z1, x0, z1)
    railRun(farm, cs, x0, z1, x0, gate1)
    railRun(farm, cs, x0, gate0, x0, z0)
    const gl = gate1 - gate0
    farm.at([x0, 0, gate0], 0.35, () => {
      for (let i = 0; i < 5; i++) farm.cbox(0.06, 0.09, gl - 0.1, '#c9bfae', { pos: [0, 0.3 + i * 0.22, gl / 2] })
      for (const z of [0.05, gl - 0.05]) farm.box(0.09, 1.3, 0.09, '#c9bfae', { pos: [0, 0, z] })
      farm.beam([0, 0.3, 0.12], [0, 1.18, gl - 0.15], 0.07, '#c9bfae')
    })
    putProp(farm, P.feeder(631), [32.6, 0, 27.6], 0.2)
    colBox(cs, { x: 32.6, z: 27.6, yaw: 0.2 }, 0, 0.7, 0, 1.25, 0.7, 0.65)
    putProp(farm, P.trough(632), [26.2, 0, 28.6], -0.1)
    colBox(cs, { x: 26.2, z: 28.6, yaw: -0.1 }, 0, 0.35, 0, 1.15, 0.35, 0.45)
    const body = new Asm(633)
    donkeyBody(body)
    farm.at([DONKEY.x, 0, DONKEY.z], DONKEY.yaw, () => farm.raw(body.prop().solid!, { bare: true }))
    colBox(cs, DONKEY, 0, 0.8, 0, 0.85, 0.8, 0.35)
  }
  farm.at([-27, 0, 3.5], 0.3, () => LM.woodcutter(farm))
  cs.push({ kind: 'cyl', x: -27, y: 0.4, z: 3.5, r: 0.8, hh: 0.4 })
  for (const [x, z, yaw] of [[-32.2, 4.6, 1.2], [-33.2, 6.1, 2.1], [-32.5, 9.4, -1.4]] as V3[]) putProp(critters, P.duck(640 + floor(z)), [x, RACE.y, z], yaw)
  // the duck pond: ice ringed with snowy stones and reeds, a duck house on a post, ducks, a bench and a sledge
  {
    const { x: px, z: pz, rx, rz } = DUCKPOND
    for (let k = 0; k < 18; k++) {
      const t = (k / 18) * PI * 2 + clutter.r(-0.1, 0.1)
      const w = 1.04 + 0.07 * sin(3 * t + 1) + 0.04 * sin(5 * t)
      const x = px + cos(t) * rx * w, z = pz + sin(t) * rz * w
      if (k % 3 === 1) clutter.blob(clutter.r(0.5, 0.8), clutter.r(0.35, 0.5), clutter.r(0.5, 0.7), '#8f8a82', { pos: [x, 0.08, z], detail: 0, rough: 0.12 })
      else clutter.blob(clutter.r(1.4, 2.0), clutter.r(0.3, 0.45), clutter.r(0.7, 1.0), '#f6f5f2', { pos: [x, 0.02, z], rot: PI / 2 - t, detail: 1, rough: 0.06 })
    }
    for (const [t, sc] of [[3.6, 1.0], [4.1, 0.85], [4.6, 1.1], [0.2, 0.8]] as [number, number][])
      putProp(clutter, P.reeds(650 + floor(t * 10)), [px + cos(t) * rx * 0.95, 0, pz + sin(t) * rz * 0.95], t, sc)
    clutter.at([px + 1.6, 0, pz - 0.6], -0.5, () => {
      clutter.cyl(0.07, 0.08, 0.9, 6, '#4a3628', { pos: [0, 0.04, 0] })
      clutter.box(0.85, 0.08, 0.7, '#6e5236', { pos: [0, 0.9, 0] })
      clutter.box(0.7, 0.5, 0.55, '#b98a54', { pos: [0, 0.98, 0] })
      clutter.cbox(0.22, 0.3, 0.02, '#2a1d16', { pos: [0, 1.15, 0.28], bare: true })
      for (const s2 of [-1, 1]) clutter.cbox(0.9, 0.06, 0.48, '#9c4b36', { pos: [0, 1.6, s2 * 0.2], rot: [s2 * 0.6, 0, 0] })
      clutter.beam([0, 0.94, 0.38], [0, 0.06, 1.3], [0.32, 0.04], '#8a6a48')
    })
    for (const [x, z, yaw] of [[px - 1.6, pz + 0.7, 0.6], [px - 0.4, pz - 0.9, 2.6], [px + 2.4, pz + 1.2, -1.9]] as V3[]) putProp(critters, P.duck(660 + floor(x)), [x, 0.05, z], yaw)
    clutter.at([px - 1.0, 0, pz + rz + 1.8], PI + 0.15, () => LM.bench(clutter))
    clutter.at([px - 5.6, 0, pz + 2.8], 0.7, () => {
      for (const s2 of [-1, 1]) {
        // weathered wood, not red: the ride's red sled waits 6.5 m away, and this one is only the pond's
        clutter.box(1.3, 0.06, 0.07, '#6e5236', { pos: [0, 0.02, s2 * 0.28] })
        clutter.beam([0.65, 0.05, s2 * 0.28], [0.85, 0.3, s2 * 0.28], 0.06, '#6e5236')
        for (const x of [-0.45, 0.25]) clutter.box(0.06, 0.2, 0.06, '#5b4331', { pos: [x, 0.05, s2 * 0.28] })
      }
      for (let k = 0; k < 4; k++) clutter.box(0.22, 0.04, 0.66, '#8a6a48', { pos: [-0.5 + k * 0.27, 0.25, 0] })
      clutter.beam([0.85, 0.3, 0], [1.6, 0.05, 0.3], 0.02, '#b39a6a')
    })
    cs.push({ kind: 'cyl', x: px + 1.6, y: 0.6, z: pz - 0.6, r: 0.5, hh: 0.6 })
  }
  // an apple tree by the front of the pad, left of the lane (the halt stands on the right)
  for (const [x, z, yaw] of [[-10.6, 34.6, 2.1]] as V3[]) {
    putProp(trees, P.apple(660), [x, -0.15, z], yaw, 1.1)
    cs.push({ kind: 'cyl', x, y: 1.0, z, r: 0.3, hh: 1.0 })
  }
  const hoistAsm = new Asm(635)
  hoist(hoistAsm)
  const donkeyHeadAsm = new Asm(634)
  donkeyHead(donkeyHeadAsm)
  const [pollX, pollZ] = toPoi(DONKEY, POLL[0], 0)

  // --- lamps along the track in and round the yard (none nearer the line: the halt has its own), the sign at the
  // pad's edge
  const lamps: [number, number, number][] = [
    [-3.3, 27, 0], [3.3, 21.5, PI],
    [-12.9, 17.5, 0], [-9.8, 3.5, PI], [-8.4, -2.4, -PI / 2], [-25.5, -2.6, -PI / 2],
    [12.5, 18.6, PI], [12.9, 1.2, PI], [13.9, -6.4, PI / 2],
  ]
  const lampProp = P.lamp(95)
  for (const [x, z, yaw] of lamps) {
    putProp(works, lampProp, [x, 0, z], yaw)
    cs.push({ kind: 'cyl', x, y: 1.5, z, r: 0.16, hh: 1.5 })
  }
  const sign = { pos: [-5.0, 0, 31.5] as V3, yaw: 0.25 }
  works.at(sign.pos, sign.yaw, () => {
    for (const s of [-1, 1]) works.cyl(0.1, 0.12, 2.6, 6, '#4a3628', { pos: [s * 1.9, -0.1, 0] })
    works.cbox(4.3, 0.95, 0.14, '#6e5236', { pos: [0, 2.1, 0] })
    works.cbox(4.5, 0.12, 0.3, '#4a3628', { pos: [0, 2.62, 0] })
  })
  cs.push({ kind: 'box', x: sign.pos[0], y: 1.3, z: sign.pos[2], hx: 2.2, hy: 1.3, hz: 0.15, ry: sign.yaw })

  // --- trees: firs behind, willows on the quay and the tailrace, an oak by the paddock, apples, birches
  const firs: [number, number, number][] = [[-37, -9, 10], [-38.5, -17, 12], [-31, -22, 9], [21.6, -27.5, 11], [24.5, -19, 13], [31, -9, 10], [30, -27, 9.5], [-36.5, 21, 10], [-19.5, 35, 10.5], [39, 14, 11], [38.5, 3, 9.5]]
  for (const [x, z, h] of firs) {
    trees.at([x, -0.1, z], x * 0.3, () => fir(trees, h))
    cs.push({ kind: 'cyl', x, y: 1.5, z, r: 0.35, hh: 1.5 })
  }
  const big: [Prop, number, number, number, number][] = [
    [P.willow(96), -35.5, -29, 0.4, 1.1],
    [P.willow(97), -12.5, -33.5, 2.2, 1.0],
    [P.oak(98, false), 30.5, 19.5, 1.2, 1.0],
    [P.apple(99), 14.6, 15.5, 0.5, 1.0],
    [P.birch(100), -38.5, 9, 0.2, 1.1],
    [P.birch(101), -38, 17.5, 2.0, 0.95],
    [P.willow(102), -24, 31.5, 1.4, 1.0],
  ]
  for (const [prop, x, z, yaw, s] of big) {
    putProp(trees, prop, [x, -0.15, z], yaw, s)
    cs.push({ kind: 'cyl', x, y: 1.5, z, r: 0.4 * s, hh: 1.5 })
  }

  // --- drifts banked against the buildings' feet
  for (const [x, z, sx, sz] of [[-27.6, -14, 1.4, 6], [GRAN.x - 5.4, GRAN.z - 4, 1.0, 5], [GRAN.x + 8.6, GRAN.z - 2, 1.2, 5]] as [number, number, number, number][])
    clutter.blob(sx, 0.7, sz, '#f6f5f2', { pos: [x, 0.05, z], detail: 1, rough: 0.06 })

  // the critters go in with the yard's clutter, with no snow on their backs
  const crit = critters.prop()
  if (crit.solid) clutter.raw(crit.solid, { bare: true })

  const millChimney: V3 = [MILL.x - MILL.w / 2 + 0.9, MILL.eave + MILL.rise + 4.1, MILL.z - MILL.d / 2]
  return {
    groups: [
      { name: 'mill', built: mill.build(), shadow: true, detail: false },
      { name: 'waterwheel', built: wheel.build(), shadow: true, detail: false },
      { name: 'granary', built: gran.build(), shadow: true, detail: false },
      { name: 'house', built: house.build(), shadow: true, detail: false },
      { name: 'house-yard', built: yard.build(), shadow: false, detail: false },
      { name: 'house-room', built: room.build(), shadow: false, detail: true, bare: true },
      { name: 'trees', built: trees.build(), shadow: true, detail: false },
      { name: 'farm', built: farm.build(), shadow: true, detail: false },
      { name: 'millworks', built: works.build(), shadow: false, detail: false },
      { name: 'yard', built: clutter.build(), shadow: false, detail: true },
    ],
    ice: raceIce(race, [DUCKPOND]),
    track: trackDecal(),
    cols: cs,
    bulbs: bulbs.geo(),
    glass: glassGeometry(),
    smoke: [millChimney, [HOUSE.x + HOUSE_CHIMNEY[0], HOUSE_CHIMNEY[1], HOUSE.z + HOUSE_CHIMNEY[2]]],
    light: [HOUSE.x + HEARTH_LIGHT[0], HEARTH_LIGHT[1], HOUSE.z + HEARTH_LIGHT[2]],
    sign: { pos: [sign.pos[0] + sin(sign.yaw) * 0.08, 2.1, sign.pos[2] + cos(sign.yaw) * 0.08], yaw: sign.yaw },
    board: { pos: [WHEEL.x, 10.9, MILL.z + 0.17] },
    donkey: { head: donkeyHeadAsm.prop().solid!, pos: [pollX, POLL[1], pollZ], yaw: DONKEY.yaw },
    hoist: { geo: hoistAsm.prop().solid!, pos: HOIST },
  }
}

const TRODDEN = new THREE.Color('#c9c6dc'), BALLAST = new THREE.Color('#6d655c')

/** The ground's own colour at world (x, z), as Ground.tsx colours its mesh's vertices: the biome's, worn toward the
 *  trodden paths' grey, with the rail's ballast tinted in. */
function groundColor(x: number, z: number, out: THREE.Color): THREE.Color {
  biomeColor(x, z, out)
  out.lerp(TRODDEN, pathMask(x, z) * 0.7)
  const rt = railTint(x, z)
  if (rt > 0) out.lerp(BALLAST, rt * 0.55)
  return out
}

const GC = [new THREE.Color(), new THREE.Color(), new THREE.Color()]
/** The ground's colour at world (x, z) as the mesh draws it: groundColor at the 4 m grid's vertices, blended across
 *  the cell's two triangles (split along a + b = 1, as groundMeshH takes them). A path narrower than a cell is drawn
 *  lighter or darker there than groundColor gives at the point itself (by ΔE 6.9 at the front lane's end). */
function groundMeshColor(x: number, z: number, out: THREE.Color): THREE.Color {
  const i = floor(x / 4), j = floor(z / 4), a = x / 4 - i, b = z / 4 - j
  // the triangle's corners (grid i, j) and their weights
  const [c0, c1, c2, w] = a + b <= 1
    ? [[i, j], [i + 1, j], [i, j + 1], [1 - a - b, a, b]]
    : [[i + 1, j + 1], [i, j + 1], [i + 1, j], [a + b - 1, 1 - a, 1 - b]]
  ;[c0, c1, c2].forEach(([ci, cj], k) => groundColor(ci * 4, cj * 4, GC[k]))
  return out.setRGB(GC[0].r * w[0] + GC[1].r * w[1] + GC[2].r * w[2], GC[0].g * w[0] + GC[1].g * w[1] + GC[2].g * w[2], GC[0].b * w[0] + GC[1].b * w[1] + GC[2].b * w[2])
}

/** The trodden lane from the pad's edge to the yard gate, branching round the fence to the mill door and the granary
 *  dock; the swept flagstone path from the gate to the porch; the cobbled apron before the mill door (a ground decal).
 *  The lanes lie on the rendered ground, which the rail's bed lifts toward the line. The front lane stops 6.1–7.6 m
 *  short of the line at the railway's crossing (h2; 7.4 m today), its last 4 m eased into the ground's own colour
 *  under it (where the spoke path wears it grey), as the sector's walk does on the far side. */
function trackDecal() {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const c = new THREE.Color(), under = new THREE.Color()
  const snow = new THREE.Color('#f3f1ec')
  // POI-local to world, for the ground mesh's height and the corridor (Pois.tsx sets the group on the pad's ground)
  const wp = { x: 0, z: 0 }
  poiToWorld(0, 0, wp)
  const padY = groundHeight(wp.x, wp.z)
  const S = [-1, -0.4, 0.4, 1]
  const strip = (pts: [number, number][], w0: number, w1: number, tone: string) => {
    const dense: [number, number][] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const n = ceil(hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / 1.5)
      for (let k = 0; k < n; k++) dense.push([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * k) / n, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * k) / n])
    }
    dense.push(pts[pts.length - 1])
    // each cross-section: its heading, half-width, corners in the world and gap to the corridor. One with any point in
    // the corridor is left out (the survey reads every vertex, drawn or not).
    const rows = dense.map((p, i) => {
      const a = dense[max(0, i - 1)], b = dense[min(dense.length - 1, i + 1)]
      let hx = b[0] - a[0], hz = b[1] - a[1]
      const l = hypot(hx, hz) || 1
      hx /= l
      hz /= l
      const w = w0 + ((w1 - w0) * i) / (dense.length - 1)
      const xz: number[] = []
      for (const s of S) {
        poiToWorld(p[0] - hz * w * s, p[1] + hx * w * s, wp)
        xz.push(wp.x, wp.z)
      }
      return pointsClear(xz) ? { hx, hz, w, xz, gap: corridorGap(xz) } : null
    })
    // where the corridor cuts the lane, it eases into the ground's own colour over the 4 m before its last row, and
    // that row is the ground's colour as the mesh draws it: no seam at its vertices against the spoke path's worn grey
    const cut = rows.some((r) => !r)
    const g0 = min(...rows.map((r) => (r ? r.gap : Infinity)))
    let prev = -1
    rows.forEach((r, i) => {
      if (!r) {
        prev = -1
        return
      }
      const p = dense[i]
      const fade = cut ? min(1, max(0, (r.gap - g0) / 4)) : 1
      const row = pos.length / 3
      S.forEach((s, k) => {
        pos.push(p[0] - r.hz * r.w * s, groundMeshH(r.xz[2 * k], r.xz[2 * k + 1]) - padY + 0.03, p[1] + r.hx * r.w * s)
        const edge = abs(s) > 0.9 ? 1 : 0
        c.set(tone).lerp(snow, edge ? 0.35 : 0.06 * (1 + sin(i * 1.3 + s * 2)))
        if (fade < 1) c.lerp(groundMeshColor(r.xz[2 * k], r.xz[2 * k + 1], under), 1 - fade)
        col.push(c.r, c.g, c.b)
      })
      if (prev >= 0) for (let k = 0; k < 3; k++) idx.push(prev + k, prev + k + 1, row + k, prev + k + 1, row + k + 1, row + k)
      prev = row
    })
  }
  // the front lane bends 0.5 m left and narrows to 1.95 m a side toward the line, so its right edge keeps out of the
  // Elsewhere halt's reserve (which starts 2 m before the platform's spoke end, at x ≈ 2.05 here)
  strip([[-0.5, 40], [0.3, 30], [0, 18.4]], 1.95, 2.1, '#b8aa96')
  strip([[-0.6, 25.5], [-6.5, 21.4], [-11.0, 15.5], [-11.6, 6], [-11.2, 1.0], [-10.5, -2.2]], 1.5, 1.7, '#c2b6a4')
  strip([[0.6, 25.5], [6.5, 21.4], [10.8, 15], [11.2, 4], [10.0, -3.5], [8.6, -9.2]], 1.5, 1.6, '#c2b6a4')
  let seed = 7741
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const quad = (x: number, z: number, hx: number, hz: number, th: number, k: THREE.Color) => {
    const ct = cos(th), st = sin(th)
    const b = pos.length / 3
    for (const [ax, az] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) pos.push(x + ax * ct - az * st, 0.034, z + ax * st + az * ct)
    for (let i = 0; i < 4; i++) col.push(k.r, k.g, k.b)
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2)
  }
  // the garden path: pairs of flagstones from the gate to the porch steps, swept, snow between them
  {
    const flags = ['#9a8a74', '#a5937c', '#8e7e69', '#ab9a82', '#9d8c76'].map((h) => new THREE.Color(h))
    for (let z = HOUSE.z + 8.9; z < YARD.z1 - 0.2; z += 0.62) {
      const pair = floor(z * 7) % 3 === 0
      const stones: [number, number][] = pair ? [[-0.36, 0.3], [0.34, 0.32]] : [[-0.02, 0.62]]
      for (const [x, hw] of stones) {
        c.copy(flags[floor(rnd() * flags.length)]).multiplyScalar(0.92 + rnd() * 0.16).lerp(snow, rnd() * 0.18)
        quad(x + (rnd() - 0.5) * 0.08, z + (rnd() - 0.5) * 0.06, hw, 0.25 + rnd() * 0.04, (rnd() - 0.5) * 0.12, c)
      }
    }
  }
  // the cobbled apron before the mill door, swept in places, snowed over toward its edges
  {
    const greys = ['#7a6e60', '#85786a', '#6e655a', '#807364', '#74695c'].map((h) => new THREE.Color(h))
    const warmSnow = new THREE.Color('#efe9df')
    const [cx, cz, rx, rz] = [-10.6, -1.5, 6.2, 2.9]
    for (let gz = cz - rz; gz < cz + rz; gz += 0.33)
      for (let gx = cx - rx + (floor((gz - cz) / 0.33) % 2) * 0.16; gx < cx + rx; gx += 0.33) {
        const x = gx + (rnd() - 0.5) * 0.06, z = gz + (rnd() - 0.5) * 0.06
        if (z < -3.95) continue
        const e = hypot((x - cx) / rx, (z - cz) / rz)
        const swept = 0.5 + 0.3 * sin(x * 1.3 + 0.4) * sin(z * 1.7 + 1.1) + 0.2 * sin(x * 3.1 - z * 2.3)
        if (e > 1 || rnd() > (1 - e * e) * 1.7 * swept + 0.15) continue
        c.copy(greys[floor(rnd() * greys.length)]).lerp(warmSnow, e * e * 0.35)
        quad(x, z, 0.135 + rnd() * 0.03, 0.13 + rnd() * 0.03, (rnd() - 0.5) * 0.3, c)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
