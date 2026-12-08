/**
 * The Great Tree: a colossal ancient oak (built at GREAT_SCALE, ~48 m) with a hollow you can step into
 * (the doorway opens toward local +z).
 *
 * The trunk is one continuous gnarled surface from the buried root buttresses to where the great limbs
 * leave it, with the hollow cut into its foot: an outer bark skin, an inner skin (warm wood, lit amber
 * round a lantern on the back wall, closing in a dome overhead) and crisp door reveals. Each skin is welded
 * and smooth-shaded, so there are no segment seams or facet stripes. Inside: a carved book shelf, glowing
 * bracket fungi up the walls, a stool with an open book. In the crown hang three clusters of big paper
 * lanterns that read from the clearing, and hooks for the swaying lanterns on its low boughs.
 */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GREAT_SCALE } from '../biomes/library'
import { Asm, type Built, C, type ColorFn, mixInto, pnoise, rand, type V3 } from './asm'
import { PAL } from './flora'
import { LEATHERS } from './kit'
import type { Landmark, LShape } from './landmarks'

const TAU = Math.PI * 2
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Unit-scale proportions (the built tree is scaled by GREAT_SCALE). */
export const GREAT = { trunkR: 3.6, hollowR: 2.25, openHalf: 0.42, openH: 3.5, archRise: 0.9, scale: GREAT_SCALE }

const { hollowR: HR, openHalf: OH, openH: OHT, archRise: AR } = GREAT
/** The doorway's arch height at angle a (|a| ≤ OH). */
const archY = (a: number) => OHT + (1 - (a / OH) ** 2) * AR

/** Root flare bearings (none across the doorway). */
const ROOTS = (() => {
  const out: number[] = []
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * TAU + Math.PI / 9 + 0.12
    if (a > Math.PI) a -= TAU
    if (Math.abs(a) > 0.66) out.push(a)
  }
  return out
})()

function lerpTable(xs: number[], ys: number[], x: number) {
  if (x <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1])
  return ys[ys.length - 1]
}

// outer radius profile and the trunk's gentle lean above the hollow
const OY = [-1.3, 0, 1.0, 2.5, 4.5, 6.5, 9, 12, 16, 20, 24, 27, 29.5]
const ORAD = [4.75, 4.3, 3.95, 3.72, 3.56, 3.4, 3.15, 2.9, 2.62, 2.3, 1.85, 1.2, 0.2]
const outerR = (y: number) => lerpTable(OY, ORAD, y)
const spine = (y: number): [number, number] => {
  const k = smooth(5, 10, y)
  return [0.38 * Math.sin((y - 5) * 0.21) * k, 0.42 * Math.sin((y - 5) * 0.16 + 0.4) * k]
}
/** Shortest signed angle difference. */
const adiff = (a: number, b: number) => {
  let d = a - b
  while (d > Math.PI) d -= TAU
  while (d < -Math.PI) d += TAU
  return d
}
/** Radial gnarl and the root buttresses swelling out at the foot (metres added to the radius). */
function bulge(a: number, y: number) {
  let b = 0
  const foot = 1 - smooth(0.3, 4.6, y)
  if (foot > 0) for (const ra of ROOTS) b += Math.exp(-((adiff(a, ra) / 0.24) ** 2)) * 0.62 * foot
  return b
}
const gnarl = (a: number, y: number) => 1 + 0.06 * (Math.sin(a * 5 + y * 0.45 + 0.7) * 0.6 + Math.sin(a * 9 - y * 0.3 + 2.1) * 0.4)

// inner radius profile: a round room ~4.5 m across, narrowing into a dome
const IY = [0, 4.4, 5.2, 5.9, 6.5, 7.0, 7.35, 7.6]
const IRAD = [HR, HR, 2.05, 1.75, 1.35, 0.9, 0.45, 0.01]
const innerR = (y: number) => lerpTable(IY, IRAD, y)

/** Angles round the trunk: the doorway's columns (−OH…OH) and the wall's (OH…2π−OH), sharing the edges. */
function columns(nDoor: number, nWall: number) {
  const door: number[] = [], wall: number[] = []
  for (let i = 0; i <= nDoor; i++) door.push(-OH + (2 * OH * i) / nDoor)
  for (let i = 0; i <= nWall; i++) wall.push(OH + ((TAU - 2 * OH) * i) / nWall)
  return { door, wall }
}

type Grid = { pos: number[]; idx: number[] }
/** A (columns × rows) quad grid; `at(a, row)` gives each vertex; `flip` turns the faces inward. */
function grid(g: Grid, cols: number[], rows: number, at: (a: number, k: number) => V3, flip: boolean) {
  const base = g.pos.length / 3
  for (const a of cols) for (let k = 0; k < rows; k++) g.pos.push(...at(a, k))
  for (let i = 0; i < cols.length - 1; i++)
    for (let k = 0; k < rows - 1; k++) {
      const p = base + i * rows + k, q = p + 1, r = base + (i + 1) * rows + k, s = r + 1
      if (flip) g.idx.push(p, q, r, q, s, r)
      else g.idx.push(p, r, q, q, r, s)
    }
}
function weld(g: Grid) {
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
  b.setIndex(g.idx)
  const m = mergeVertices(b, 1e-4)
  m.computeVertexNormals()
  return m
}

function trunkShell() {
  const { door, wall } = columns(8, 58)
  // the outer bark skin: from the buried buttresses up to where the limbs leave the trunk
  const ROWS = [-1.3, -0.5, 0.3, 1.1, 1.9, 2.7, 3.5, 4.4, 5.3, 6.3, 7.5, 9, 10.6, 12.4, 14.4, 16.6, 19, 21.5, 24, 26.2, 28, 29.5]
  const outerAt = (inDoor: boolean) => (a: number, k: number): V3 => {
    const y = inDoor ? Math.max(ROWS[k], archY(a)) : ROWS[k]
    const r = outerR(y) * gnarl(a, y) + bulge(a, y)
    const [cx, cz] = spine(y)
    return [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r]
  }
  const outer: Grid = { pos: [], idx: [] }
  grid(outer, door, ROWS.length, outerAt(true), false)
  grid(outer, wall, ROWS.length, outerAt(false), false)
  // the inner skin: floor to dome
  const IROWS = [0, 0.8, 1.6, 2.5, 3.5, 4.4, 5.2, 5.9, 6.5, 7.0, 7.35, 7.6]
  const innerAt = (inDoor: boolean) => (a: number, k: number): V3 => {
    const y = inDoor ? Math.max(IROWS[k], archY(a)) : IROWS[k]
    const r = innerR(y) * (1 + 0.035 * Math.sin(a * 6 + y * 0.8))
    return [Math.sin(a) * r, y, Math.cos(a) * r]
  }
  const inner: Grid = { pos: [], idx: [] }
  grid(inner, door, IROWS.length, innerAt(true), true)
  grid(inner, wall, IROWS.length, innerAt(false), true)
  // the door reveals: a jamb up each side and the soffit under the arch (welded apart, so the corners stay crisp)
  const quad = (g: Grid, p: V3, q: V3, r: V3, s: V3) => {
    const b = g.pos.length / 3
    g.pos.push(...p, ...q, ...r, ...s)
    g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const oRad = (a: number, y: number) => outerR(y) * gnarl(a, y) + bulge(a, y)
  const iRad = (a: number, y: number) => innerR(y) * (1 + 0.035 * Math.sin(a * 6 + y * 0.8))
  const reveals: Grid[] = []
  const jamb = [0, 0.8, 1.6, 2.5, OHT]
  for (const s of [-1, 1]) {
    const g: Grid = { pos: [], idx: [] }
    const a = s * OH
    for (let k = 0; k < jamb.length - 1; k++) {
      const y0 = jamb[k], y1 = jamb[k + 1]
      const [c0x, c0z] = spine(y0), [c1x, c1z] = spine(y1)
      const ro0 = oRad(a, y0), ro1 = oRad(a, y1), ri0 = iRad(a, y0), ri1 = iRad(a, y1)
      const po0: V3 = [c0x + Math.sin(a) * ro0, y0, c0z + Math.cos(a) * ro0], po1: V3 = [c1x + Math.sin(a) * ro1, y1, c1z + Math.cos(a) * ro1]
      const pi0: V3 = [Math.sin(a) * ri0, y0, Math.cos(a) * ri0], pi1: V3 = [Math.sin(a) * ri1, y1, Math.cos(a) * ri1]
      // each jamb faces into the doorway
      if (s > 0) quad(g, pi0, po0, po1, pi1)
      else quad(g, po0, pi0, pi1, po1)
    }
    reveals.push(g)
  }
  const soffit: Grid = { pos: [], idx: [] }
  const oD = outerAt(true), iD = innerAt(true)
  for (let i = 0; i < door.length - 1; i++) {
    const a0 = door[i], a1 = door[i + 1]
    // facing down, into the doorway
    quad(soffit, oD(a1, 0), oD(a0, 0), iD(a0, 0), iD(a1, 0))
  }
  reveals.push(soffit)
  return { outer: weld(outer), inner: weld(inner), reveals: reveals.map(weld) }
}

// ---------------------------------------------------------------------------------------------------------

/**
 * `gold`: the Great Tree keeps its autumn gold all winter (false = an old green crown, for the ridge tree);
 * `interior`: furnish the hollow (false for the far ridge tree).
 */
export function greatTree(o: { gold?: boolean; interior?: boolean } = {}): Landmark {
  const gold = o.gold ?? true, furnish = o.interior ?? true
  const r = rand(29)
  const a = new Asm()
  const S = GREAT.scale
  const cols: LShape[] = []
  const hooks: V3[] = []
  const perches: V3[] = []
  const barkA = C(PAL.barkRed), barkB = C('#6a3f2f'), barkD = C(PAL.barkDk), barkL = C('#9a6448'), mossC = C(PAL.moss), mossL = C(PAL.mossLt), lichen = C('#9c8f6c')
  // bark: deep furrows winding up the trunk, darker at the foot, moss climbing in noise-driven patches
  const bark: ColorFn = (p, _n, out) => {
    const ang = Math.atan2(p.x, p.z)
    mixInto(out, barkA, barkB, 0.5 + 0.5 * pnoise(p.x * 0.21, p.y * 0.12, p.z * 0.21))
    const f = Math.sin(ang * 13 + p.y * 0.22 + Math.sin(p.y * 0.5 + ang * 3) * 0.9)
    out.lerp(barkD, smooth(0.3, 0.85, f) * 0.62)
    out.lerp(barkL, smooth(-0.55, -0.95, f) * 0.22)
    out.lerp(barkD, (1 - smooth(-0.6, 3.2, p.y)) * 0.3)
    const m = smooth(0.15, 0.65, pnoise(p.x * 0.33, p.y * 0.3, p.z * 0.33) * 0.55 + 0.72 - p.y / 6.5) * (0.65 + 0.35 * pnoise(p.x * 1.4, p.y * 1.2, p.z * 1.4))
    if (m > 0) out.lerp(pnoise(p.x * 0.9, p.y, p.z * 0.9) > 0.2 ? mossL : mossC, m * 0.78)
    if (pnoise(p.x * 1.1 + 3, p.y * 0.9, p.z * 1.1) > 0.62) out.lerp(lichen, 0.28)
  }
  // the hollow's wood: warm, lighter low down, glowing amber round the lantern on the back wall
  const LANT: V3 = [0, 2.35, -1.86]
  const wA = C('#7a5638'), wD = C('#3e2c22'), amb = C('#d08a3e'), grain = C('#2e2018')
  const inner: ColorFn = (p, _n, out) => {
    mixInto(out, wA, wD, smooth(1.2, 7.2, p.y))
    const ang = Math.atan2(p.x, p.z)
    if (Math.sin(ang * 15 + p.y * 0.8 + Math.sin(p.y * 1.3) * 0.7) > 0.55) out.lerp(grain, 0.22)
    const d = Math.hypot(p.x - LANT[0], p.y - LANT[1], p.z - LANT[2])
    out.lerp(amb, Math.max(0, 1 - d / 2.8) * 0.55)
  }
  const shell = trunkShell()
  a.add(shell.outer, bark)
  a.add(shell.inner, inner, { bare: true })
  // the reveals: bark at the outer edge, warm wood at the inner edge
  const revC = new THREE.Color()
  for (const g of shell.reveals)
    a.add(g, (p, n, out) => {
      inner(p, n, revC)
      bark(p, n, out)
      out.lerp(revC, 1 - smooth(HR + 0.15, HR + 0.9, Math.hypot(p.x, p.z)))
    })

  // ---- inside the hollow ----
  if (furnish) furnishHollow(a, r, LANT)

  // ---- root flares diving into the ground (they rise out of the trunk's buttresses) ----
  for (const ang of ROOTS) {
    const sx = Math.sin(ang), cz = Math.cos(ang)
    const reach = 8.5 + r() * 3
    a.tube(
      [
        [sx * 3.25, 3.3, cz * 3.25],
        [sx * 4.3, 1.55, cz * 4.3],
        [sx * reach * 0.72, 0.15, cz * reach * 0.72],
        [sx * reach, -0.75, cz * reach],
      ],
      [0.72, 1.3, 0.7, 0.28],
      bark,
      { seg: 9, steps: 3, gnarl: 0.1, seed: ang * 3 },
    )
    cols.push({ kind: 'box', x: sx * 5.0, y: 0.8, z: cz * 5.0, hx: 0.9, hy: 0.8, hz: 1.7, ry: ang })
  }
  // the hollow's walls: a ring of colliders that leaves the doorway open
  const NW = 7
  for (let i = 0; i < NW; i++) {
    const ang = OH + 0.2 + ((TAU - 2 * OH - 0.4) * (i + 0.5)) / NW
    cols.push({ kind: 'box', x: Math.sin(ang) * (HR + 0.78), y: 3.4, z: Math.cos(ang) * (HR + 0.78), hx: 1.22, hy: 3.4, hz: 0.78, ry: ang })
  }
  // the door's jambs and the lintel above the door (keeps players from jumping up through the trunk)
  for (const s of [-1, 1]) cols.push({ kind: 'box', x: Math.sin(s * (OH + 0.17)) * (HR + 0.78), y: 3.4, z: Math.cos(s * (OH + 0.17)) * (HR + 0.78), hx: 0.3, hy: 3.4, hz: 0.78, ry: s * (OH + 0.17) })
  cols.push({ kind: 'box', x: 0, y: 6.4, z: HR + 0.75, hx: 1.6, hy: 1.9, hz: 0.75 })

  // ---- great limbs, low boughs and the broad crown ----
  const blobs: { p: V3; s: V3; seed: number }[] = []
  const clusterAt: V3[] = []
  const nl = 6
  for (let i = 0; i < nl; i++) {
    const ang = (i / nl) * TAU + 0.35 + r() * 0.4
    const sx = Math.sin(ang), cz = Math.cos(ang)
    const y0 = 17 + r() * 2.5
    const reach = 13.5 + r() * 3
    const [tx, tz] = spine(y0)
    const mid: V3 = [tx + sx * reach * 0.48, y0 + 3.6, tz + cz * reach * 0.48]
    const end: V3 = [tx + sx * reach, y0 + 7.5 + r() * 2, tz + cz * reach]
    a.tube([[tx + sx * 1.0, y0 - 0.6, tz + cz * 1.0], mid, end], [1.65, 1.0, 0.42], bark, { seg: 9, steps: 3, capEnd: true, gnarl: 0.08, seed: i })
    blobs.push({ p: [end[0], end[1] + 1.4, end[2]], s: [8, 5.2, 8], seed: 201 + i })
    blobs.push({ p: [mid[0] * 1.05, mid[1] + 4.4, mid[2] * 1.05], s: [5.8, 4, 5.8], seed: 261 + i })
    clusterAt.push([mid[0] + (end[0] - mid[0]) * 0.62, mid[1] + (end[1] - mid[1]) * 0.62 - 0.4, mid[2] + (end[2] - mid[2]) * 0.62])
    // a long low bough per limb, hung with lanterns
    const ba = ang + 0.5
    const bx = Math.sin(ba), bz = Math.cos(ba)
    const by = 9.5 + r() * 2.5
    const [ux, uz] = spine(by)
    a.tube([[ux + bx * 1.6, by, uz + bz * 1.6], [ux + bx * 5.5, by + 1.2, uz + bz * 5.5], [ux + bx * 9.5, by + 2.8, uz + bz * 9.5]], [0.75, 0.48, 0.2], bark, { seg: 8, steps: 3, capEnd: true })
    blobs.push({ p: [ux + bx * 9.8, by + 3.8, uz + bz * 9.8], s: [3.8, 2.5, 3.8], seed: 221 + i })
    hooks.push([ux + bx * 4.2, by + 0.6, uz + bz * 4.2], [ux + bx * 7.4, by + 1.4, uz + bz * 7.4])
    hooks.push([mid[0] * 0.8, mid[1] - 1.6, mid[2] * 0.8])
    perches.push([ux + bx * 3.0, by + 0.66, uz + bz * 3.0])
  }
  blobs.push({ p: [0, 36.5, 0], s: [10.4, 6, 10.4], seed: 241 })
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * TAU + 0.9
    blobs.push({ p: [Math.sin(ang) * 8.5, 31.5 + r() * 2, Math.cos(ang) * 8.5], s: [7.2, 4.8, 7.2], seed: 251 + i })
  }
  // the crown: the Great Tree keeps its autumn gold through the winter (a beacon over the woods), glowing warm
  // underneath from its lanterns; the ridge tree is an old dark green
  const canA = C(gold ? '#c98a2e' : '#386a45'), canT = C(gold ? '#b4632a' : '#2f5f55'), canL = C(gold ? '#f0c65a' : '#6a9a5e')
  const canD = C(gold ? '#6e4220' : '#24402f'), warm = C(gold ? '#ffcf7a' : '#8a6a38')
  for (const b of blobs) {
    a.lump(b.s, (p, n, out) => {
      const k = pnoise(p.x * 0.22 + b.seed, p.y * 0.22, p.z * 0.22)
      mixInto(out, canA, canT, 0.5 + k * 0.8)
      if (k > 0.4) out.lerp(canL, (k - 0.4) * 1.3)
      if (n.y < 0.05) out.lerp(canD, Math.min(1, 0.05 - n.y) * 0.55)
      if (n.y < -0.25) out.lerp(warm, Math.min(1, -0.25 - n.y) * 0.5)
    }, b.p, r() * TAU, b.seed, 1, 0.17)
  }
  // clusters of big paper lanterns hung high in the crown: warm lights that read from the clearing
  const tones = ['#ffb347', '#ffc56a', '#ff9f4a', '#ffd88a', '#ffab5a']
  clusterAt.forEach((c, ci) => {
    const n = 7
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * TAU + ci, d = k === 0 ? 0 : 0.7 + r() * 0.9
      const drop = 0.9 + r() * 2.4
      const lx = c[0] + Math.sin(ang) * d, lz = c[2] + Math.cos(ang) * d, ly = c[1] - drop
      a.beam([c[0], c[1] + 0.3, c[2]], [lx, ly + 0.42, lz], 0.025, PAL.iron, 4)
      const rr = 0.44 + r() * 0.18
      a.blob([rr, rr * 1.18, rr], tones[(k + ci) % tones.length], [lx, ly, lz], 0, 1, { glow: true, intensity: 4.2 })
      a.cyl(rr * 0.55, rr * 0.62, 0.08, '#3a2414', [lx, ly + rr * 1.15, lz], 0, 6)
      a.cyl(rr * 0.5, rr * 0.4, 0.06, '#3a2414', [lx, ly - rr * 1.15, lz], 0, 6)
    }
  })

  // scale the whole tree (geometry, colliders, hooks and perches)
  const built = scaleBuilt(a.build(), S)
  const sc = (p: V3): V3 => [p[0] * S, p[1] * S, p[2] * S]
  return {
    built,
    cols: cols.map((c) => (c.kind === 'box' ? { ...c, x: c.x * S, y: c.y * S, z: c.z * S, hx: c.hx * S, hy: c.hy * S, hz: c.hz * S } : { ...c, x: c.x * S, y: c.y * S, z: c.z * S, r: c.r * S, hh: c.hh * S })),
    hooks: hooks.map(sc),
    perches: perches.map(sc),
    anchors: { door: [0, 0, (GREAT.trunkR + 1.2) * S], lantern: sc(LANT) },
  }
}

/** The hollow's furnishings: a mossy floor, the lantern on the back wall, book shelves, glowing fungi, a stool. */
function furnishHollow(a: Asm, r: () => number, LANT: V3) {
  // a mossy floor with leaf litter, raised a little so it sits over the terrain inside
  const F = 0.16
  a.cyl(HR - 0.04, HR + 0.02, 0.3, '#4a7650', [0, F - 0.15, 0], 0, 20, { bare: true })
  for (let i = 0; i < 6; i++) {
    const ang = r() * TAU, d = 0.6 + r() * 1.2
    a.lump([0.35 + r() * 0.2, 0.06, 0.3], i % 2 ? PAL.rust : PAL.rustDk, [Math.sin(ang) * d, F + 0.02, Math.cos(ang) * d], r() * TAU, 120 + i, 0, 0.25, { bare: true })
  }
  // the lantern on its bracket against the back wall
  a.beam([0, LANT[1] + 0.6, -2.2], [0, LANT[1] + 0.6, LANT[2]], 0.03, PAL.iron, 5, { bare: true })
  a.beam([0, 2.95, -1.86], [0, 2.72, -1.86], 0.012, PAL.iron, 4, { bare: true })
  a.cone(0.2, 0.16, PAL.iron, [0, 2.64, -1.86], Math.PI / 4, 4, { bare: true })
  a.box(0.24, 0.035, 0.24, PAL.iron, [0, 2.55, -1.86], 0, { bare: true })
  a.box(0.2, 0.3, 0.2, PAL.amber, [0, 2.38, -1.86], 0, { glow: true, intensity: 3.4 })
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) a.box(0.025, 0.32, 0.025, PAL.iron, [cx * 0.11, 2.38, -1.86 + cz * 0.11], 0, { bare: true })
  a.box(0.22, 0.04, 0.22, PAL.iron, [0, 2.21, -1.86], 0, { bare: true })
  // a shelf carved into the wall on each side of the lantern, lined with books
  for (const s of [-1, 1]) {
    const ang = Math.PI + s * 0.95
    const sx = Math.sin(ang), sz = Math.cos(ang)
    for (const [y, n] of [[1.15, 7], [1.85, 6]] as [number, number][]) {
      a.at([sx * (HR - 0.22), y, sz * (HR - 0.22)], ang + Math.PI, () => {
        a.box(1.15, 0.06, 0.34, '#5a3a26', [0, 0, 0], 0, { bare: true })
        let x = -0.5
        for (let k = 0; k < n && x < 0.48; k++) {
          const t = 0.07 + r() * 0.05, h = 0.24 + r() * 0.1
          const lean = k === n - 1 ? 0.35 : 0
          a.box(t, h, 0.24, LEATHERS[Math.floor(r() * LEATHERS.length)], [x + t / 2, 0.03 + h / 2, 0.02], [0, 0, -lean], { bare: true })
          a.box(t * 1.02, 0.025, 0.245, PAL.gold, [x + t / 2, 0.03 + h * 0.75, 0.02], [0, 0, -lean], { bare: true })
          x += t + 0.012
        }
      })
    }
  }
  // glowing bracket fungi climbing the walls (a soft teal light inside)
  const fungi: [number, number, number][] = [[2.2, 0.7, 1.0], [2.5, 1.4, 0.8], [1.6, 2.9, 0.9], [-2.0, 0.9, 1.0], [-2.4, 2.1, 0.75], [-1.5, 3.4, 0.85], [2.8, 3.8, 0.7], [-2.9, 4.4, 0.7], [Math.PI, 4.1, 0.8]]
  for (const [ang, y, s] of fungi) {
    const rr = innerR(y) - 0.04
    a.dome([0.26 * s, 0.07 * s, 0.18 * s], PAL.mushTeal, [Math.sin(ang) * rr, y, Math.cos(ang) * rr], [0, ang + Math.PI, 0], 8, { glow: true, intensity: 2.2 })
    a.dome([0.17 * s, 0.05 * s, 0.12 * s], '#b8fff0', [Math.sin(ang) * (rr - 0.02), y + 0.17 * s, Math.cos(ang) * (rr - 0.02)], [0, ang + Math.PI, 0], 8, { glow: true, intensity: 1.8 })
    // the glowing gills underneath (seen from the floor)
    a.dome([0.25 * s, 0.03 * s, 0.17 * s], '#b8fff0', [Math.sin(ang) * rr, y, Math.cos(ang) * rr], [Math.PI, -(ang + Math.PI), 0], 8, { glow: true, intensity: 1.5 })
  }
  // a little stump stool with an open book, and a pile of books by the wall
  a.cyl(0.32, 0.36, 0.42, PAL.bark, [0.75, F + 0.21, -0.6], 0, 9, { bare: true })
  a.cyl(0.31, 0.31, 0.03, '#c49a6c', [0.75, F + 0.43, -0.6], 0, 9, { bare: true })
  a.at([0.75, F + 0.45, -0.6], 0.5, () => {
    a.box(0.44, 0.02, 0.3, PAL.maroon, [0, 0, 0], 0, { bare: true })
    a.box(0.2, 0.04, 0.28, PAL.parchment, [-0.105, 0.025, 0], [0, 0, 0.08], { bare: true })
    a.box(0.2, 0.04, 0.28, PAL.parchment, [0.105, 0.025, 0], [0, 0, -0.08], { bare: true })
  })
  let py = F
  for (let i = 0; i < 4; i++) {
    const t = 0.07 + r() * 0.04
    a.box(0.36 - i * 0.03, t, 0.27, LEATHERS[(i * 3 + 1) % LEATHERS.length], [-1.25, py + t / 2, -0.85], r() * 0.6, { bare: true })
    py += t
  }

}

function scaleBuilt(b: Built, s: number): Built {
  const f = (g: THREE.BufferGeometry | null) => {
    if (!g) return null
    g.scale(s, s, s)
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
  return { prop: { solid: f(b.prop.solid), glow: f(b.prop.glow) }, bare: { solid: f(b.bare.solid), glow: null } }
}
