/**
 * The Cozy Library, the Lantern Woods' point of interest, modelled in its POI-local frame: origin at the pad
 * centre, ground at y = 0, +Z toward the tree (the front, where players arrive), +X on their right as they
 * walk in.
 *
 * A storybook library: a stone hall with a jettied, timber-framed upper storey under a snow-laden roof with
 * dormers and two chimneys; a round reading tower with a witch-hat roof and a glowing lantern room; a
 * pedimented portico; a glowing bay window; an arcade of outdoor shelves under the eaves of a side wing; and
 * inside, a double-height reading room (gallery, a fire between two armchairs, an island bookcase, reading
 * tables, the circulation desk and a Christmas tree). Around it: a hedged reading garden round an open-book
 * fountain, an octagonal gazebo strung with lights, a frozen pond under an arched stone bridge, lamp-lit
 * paths, a story circle round a fire pit, a bookbinder's cottage, a snowman who reads, the book cart and the
 * book-return box.
 *
 * Everything is built once into a handful of merged, vertex-coloured meshes (see LibraryParts); the places/
 * Library component draws them.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../scatter'
import { Asm, type Built, C, type Col, type ColorFn, compose, folded, type PartOpts, pnoise, rand, shade, type V3 } from './asm'
import { owlBody, owlHead } from './fauna'
import { fern, giantTree, holly, mushrooms, PAL, snowberry, stoneFn, youngTree } from './flora'
import { AMBER_I, LEATHERS, lanternPost } from './kit'

const TAU = Math.PI * 2
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

// ---------------------------------------------------------------------------------------------------------
// Output

export type PCol =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number; rx?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
export type Label = { text: string; pos: V3; yaw: number; size: number; color: string; font: 'display' | 'body'; spacing?: number; width?: number; lineHeight?: number }
export type LibraryParts = {
  /** building shells, roofs and garden structures: snowy solid, bare (under roofs) and glow (windows, lamps) */
  ext: Built
  /** small outdoor detail, drawn only near: flagstones, plants, wreaths, icicles, books on the cart */
  near: Built
  /** the reading room (drawn bare, only near) */
  inside: Prop
  /** every tree (canopy material) */
  trees: THREE.BufferGeometry
  /** flat ground work: path beds, plazas, moss under the trees */
  ground: THREE.BufferGeometry
  /** the frozen pond and the fountain's ice */
  ice: THREE.BufferGeometry
  /** flame clusters, each built round its own origin so it can be scaled to flicker */
  fires: { geo: THREE.BufferGeometry; at: V3 }[]
  /** where chimney smoke leaves the pots (hall hearth, bindery), and how many puffs each */
  smoke: { at: V3; n: number; s: number }[]
  /** the hearth's point light */
  light: V3
  labels: Label[]
  cols: PCol[]
  /** the secret door in the back bookcase (tesseract.md §4), drawn and swung by the tesseract feature's door */
  secretDoor: SecretDoor
  /** the collider that closes the secret door's gap while the door can't open (its feature off or failed) */
  secretDoorFill: PCol
}

const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0, rx = 0): PCol => ({ kind: 'box', x, y, z, hx, hy, hz, ry, rx })
const cyl = (x: number, y: number, z: number, r: number, hh: number): PCol => ({ kind: 'cyl', x, y, z, r, hh })
/** A point given in a frame at (ox, oz) turned by yaw, in POI-local x/z. */
const inFrame = (ox: number, oz: number, yaw: number, lx: number, lz: number): [number, number] => [ox + lx * Math.cos(yaw) + lz * Math.sin(yaw), oz - lx * Math.sin(yaw) + lz * Math.cos(yaw)]
const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

const _sm = new THREE.Matrix4()
function mergeList(list: (THREE.BufferGeometry | null)[]) {
  const l = list.filter((g): g is THREE.BufferGeometry => !!g)
  if (!l.length) return null
  const g = l.length === 1 ? l[0] : mergeGeometries(l, false)
  if (!g) throw new Error('library: could not merge parts')
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

/** An assembler that can also take pre-built props (flora, kit) stamped in at a placement. */
class Pack extends Asm {
  private more: { solid: THREE.BufferGeometry[]; bare: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] } = { solid: [], bare: [], glow: [] }
  stamp(b: Built, pos: V3, yaw = 0, s: number | V3 = 1, bare = false) {
    compose(pos, yaw, s, _sm)
    const put = (g: THREE.BufferGeometry | null, list: THREE.BufferGeometry[]) => {
      if (g) list.push(g.clone().applyMatrix4(_sm))
    }
    put(b.prop.solid, bare ? this.more.bare : this.more.solid)
    put(b.bare.solid, this.more.bare)
    put(b.prop.glow, this.more.glow)
    return this
  }
  pack(): Built {
    const b = this.build()
    return {
      prop: { solid: mergeList([b.prop.solid, ...this.more.solid]), glow: mergeList([b.prop.glow, ...this.more.glow]) },
      bare: { solid: mergeList([b.bare.solid, ...this.more.bare]), glow: null },
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Layout

/** The hall: outer walls x ±11, z -14..-2, a stone ground floor to 5 m, a jettied timber storey to 8.4 m. */
export const HALL = { x: 11, z0: -14, z1: -2, t: 0.6, gf: 5, eave: 8.4, jet: 0.35, pitch: 0.7 }
const CZ = (HALL.z0 + HALL.z1) / 2
const HALF = (HALL.z1 - HALL.z0) / 2 + HALL.jet
const RIDGE = HALL.eave + HALF * Math.tan(HALL.pitch)
const IN = { x: HALL.x - HALL.t, z0: HALL.z0 + HALL.t, z1: HALL.z1 - HALL.t }
const DOOR = { half: 1.5, h: 3.4 }
const TOWER = { x: -13.4, z: -1, r: 3.2, top: 15 }
const GAZ = { x: 17, z: 13, R: 3.7 }
const GARDEN = { x0: -31, x1: -9, z0: 5, z1: 23, cx: -20, cz: 14 }
const STORY = { x: -27, z: -6 }
const COTTAGE = { x: 31, z: -9 }
const BRIDGE = { z: 26.5, half: 3.8, w: 1.8, rise: 1.0 }
const FIRE = { x: -5, z: IN.z0 }
const CHAIR = { x: -7.5, z: -11.2, yaw: 0.6 }
const ISLAND = { x: 5.6, z: -9.42, w: 3.9, h: 2.0, d: 0.95 }
const RETURN = { x: 3.4, z: 9.6 }
const CHIMNEY_POT: V3 = [-5.45, 16.95, HALL.z0 - 0.68]

/**
 * The reading room's layout (POI-local), for the secret door's pocket, whose home cell copies the room
 * (tesseract.md §4). interior() builds from these same numbers.
 */
export const READING_ROOM = {
  /** the walls' inner faces: x ±IN.x, z from IN.z0 (the back wall) to IN.z1 (the front, with the doors) */
  IN,
  /** the floor boards' top, and the ceiling's underside */
  floor: 0.06,
  H: 8.2,
  /** the hearth's opening, in the back wall */
  FIRE,
  /** the red armchair, and the green one across the hearth */
  CHAIR,
  GREEN_CHAIR: { x: -2.5, z: CHAIR.z, yaw: -CHAIR.yaw },
  ISLAND,
  /** the reading tables: centre x, z and width (1.1 deep, the top at 0.875) */
  TABLES: [
    [-2.2, -6.6, 3.2],
    [6.2, -6.2, 3.0],
  ] as [number, number, number][],
  /** the circulation desk (2.8 × 0.8, the top at 1.125) */
  DESK: { x: 3.9, z: -4.05 },
  /** the card catalogue against the front wall (1.0 × 1.3 × 0.5) */
  CATALOGUE: { x: -3.0, z: IN.z1 - 0.3 },
  /** the big globe on its stand (the ball 0.48 round at 1.5 m) */
  GLOBE: { x: -8.6, z: -4.3 },
  /** the Christmas tree by the bay window */
  TREE: { x: 8.5, z: -4.3, h: 3.4 },
  /** the two iron chandeliers, their rings at 5.9 m */
  CHANDELIERS: [
    [-3.2, -7.6],
    [4.8, -7.6],
  ] as [number, number][],
  /** the gallery: its deck's top, how far it reaches out from the back wall, its two runs (x) and the rail's top */
  GALLERY: {
    y: 4.6,
    depth: 1.2,
    runs: [
      [-IN.x, -6.3],
      [-3.7, IN.x],
    ] as [number, number][],
    rail: 5.45,
  },
}

/** Where a day's gift can hide (POI-local; y is the base of the gift). */
export const LIBRARY_SPOTS = {
  /** the empty compartment of the island bookcase (upper row, right bay), open toward the door */
  shelf: [ISLAND.x - ISLAND.w / 2 + 2.5 * (ISLAND.w / 3), 1.08, ISLAND.z + ISLAND.d / 2 - 0.4] as V3,
  /** the seat of the red armchair beside the hearth */
  armchair: [...((): [number, number, number] => {
    const [x, z] = inFrame(CHAIR.x, CHAIR.z, CHAIR.yaw, 0, 0.16)
    return [x, 0.68, z]
  })()] as V3,
  /** on the snow beside the blue book-return box by the path */
  bookReturn: [RETURN.x, 0, RETURN.z + 0.95] as V3,
}

// ---------------------------------------------------------------------------------------------------------
// Colours

const COL = {
  stone: '#8f8b84',
  stoneLt: '#aca89f',
  stoneDk: '#67655f',
  plinth: '#5e5c58',
  plaster: '#ecdfc4',
  timber: '#4a3324',
  roof: '#3f5d66',
  roofDk: '#2d434a',
  trim: '#2f4a3a',
  door: '#6b2737',
  brass: '#c9a23a',
  cream: '#efe6d6',
  shelf: '#5e3e28',
  hedge: '#2f5a3e',
  packed: '#d4ccc3',
  gravel: '#c8bdb0',
  soot: '#1c1614',
  ice: '#d9eef6',
  iceDeep: '#b3d9e9',
  postBlue: '#2f4f7a',
  velvet: '#7a2430',
  velvetGn: '#2f5a3a',
  snowball: '#f4f7fb',
}
const BOOKS = [...LEATHERS, '#c9a23a', '#e0d2b0', '#3e6e6e', '#8e2b2b', '#2b3550']

function wallFn(base: string = COL.stone, moss = 0.45): ColorFn {
  const a = C(base), l = C(COL.stoneLt), d = C(COL.stoneDk), m = C(PAL.moss)
  return (p, n, out) => {
    out.copy(a)
    const k = pnoise(p.x * 0.45 + 3.1, p.y * 0.6, p.z * 0.45 - 2.3)
    if (k > 0.2) out.lerp(l, (k - 0.2) * 0.45)
    else if (k < -0.3) out.lerp(d, (-0.3 - k) * 0.55)
    out.lerp(m, clamp01(1 - p.y / 1.5) * moss * clamp01(1 - Math.abs(n.y) * 1.5))
  }
}
const plasterFn: ColorFn = (() => {
  const a = C(COL.plaster), d = C('#d8c6a2')
  return (p, _n, out) => void out.copy(a).lerp(d, clamp01(0.45 + pnoise(p.x * 0.55, p.y * 0.8, p.z * 0.55) * 0.7) * 0.55)
})()
const roofFn: ColorFn = (() => {
  const a = C(COL.roof), d = C(COL.roofDk)
  return (p, _n, out) => void out.copy(a).lerp(d, clamp01(0.5 + pnoise(p.x * 0.4, p.y * 0.5, p.z * 0.4) * 0.8) * 0.6)
})()
const hedgeFn: ColorFn = (() => {
  const a = C(COL.hedge), l = C('#447352'), d = C('#22422e')
  return (p, n, out) => {
    const k = pnoise(p.x * 1.3, p.y * 1.6, p.z * 1.3)
    out.copy(a).lerp(k > 0 ? l : d, Math.abs(k) * 0.7)
    if (n.y < -0.2) out.lerp(d, 0.5)
  }
})()
const gazRoofFn: ColorFn = (() => {
  const a = C('#8e3036'), d = C('#6a2229')
  return (p, _n, out) => void out.copy(a).lerp(d, clamp01(0.5 + pnoise(p.x * 0.7, p.y * 0.9, p.z * 0.7) * 0.8) * 0.55)
})()
const logFn: ColorFn = (() => {
  const b = C(PAL.bark), e = C('#c49a6c')
  return (_p, n, out) => void out.copy(Math.abs(n.z) > 0.7 || Math.abs(n.x) > 0.95 ? e : b)
})()

// ---------------------------------------------------------------------------------------------------------
// Geometry helpers

const PLANE = new THREE.PlaneGeometry(1, 1)
const HALF_DISC = new THREE.CircleGeometry(1, 12, 0, Math.PI)
const DISC = new THREE.CircleGeometry(1, 20)

function glowQuad(p: Asm, w: number, h: number, pos: V3, yaw = 0, color: Col = PAL.amber, intensity = 2.4) {
  p.add(PLANE, color, { glow: true, intensity }, compose(pos, yaw, [w, h, 1]))
}
function glowArch(p: Asm, r: number, pos: V3, yaw = 0, color: Col = PAL.amber, intensity = 2.4) {
  p.add(HALF_DISC, color, { glow: true, intensity }, compose(pos, yaw, [r, r, 1]))
}
/** A disc lying flat on the ground (or any height). */
function flatDisc(p: Asm, r: number, pos: V3, color: Col | ColorFn, o: PartOpts = {}) {
  p.add(DISC, color, o, compose(pos, [-Math.PI / 2, 0, 0], [r, r, 1]))
}
/** A vertical prism from a polygon in the XZ plane ([x, z] pairs), from y0 to y1. */
function prismXZ(pts: [number, number][], y0: number, y1: number) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y0, 0)
  return g
}
/** A prism from a polygon in the XY plane, `depth` thick along z (centred on z = 0). */
function prismXY(pts: [number, number][], depth: number) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false })
  g.translate(0, 0, -depth / 2)
  return g
}
/**
 * A flat ribbon (normals up) along [x, z] points, `w` wide (a number or one width per point), at height y.
 * `wobble` (fraction of the half-width) resamples it every 0.7 m and lets each edge wander like a trodden path.
 */
function ribbon(pts0: [number, number][], w0: number | number[], y: number, wobble = 0, seed = 0) {
  let pts = pts0, w = w0
  if (wobble > 0) {
    const dp: [number, number][] = [], dw: number[] = []
    for (let i = 0; i < pts0.length - 1; i++) {
      const [ax, az] = pts0[i], [bx, bz] = pts0[i + 1]
      const wa = typeof w0 === 'number' ? w0 : w0[i], wb = typeof w0 === 'number' ? w0 : w0[i + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7))
      for (let k = 0; k < n; k++) {
        dp.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
        dw.push(wa + ((wb - wa) * k) / n)
      }
    }
    dp.push(pts0[pts0.length - 1])
    dw.push(typeof w0 === 'number' ? w0 : w0[w0.length - 1])
    pts = dp
    w = dw
  }
  const pos: number[] = [], idx: number[] = []
  let d = 0
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i]
    const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    const h = (typeof w === 'number' ? w : w[i]) / 2
    if (i > 0) d += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1])
    // each edge wanders on its own (the ends stay put so the ribbon still meets what it joins)
    const e = wobble > 0 && i > 0 && i < pts.length - 1 ? wobble : 0
    const hl = h * (1 + e * (Math.sin(d * 1.3 + seed) * 0.6 + Math.sin(d * 3.1 + seed * 1.7) * 0.4))
    const hr = h * (1 + e * (Math.sin(d * 1.1 + seed * 2.3 + 1) * 0.6 + Math.sin(d * 2.7 + seed) * 0.4))
    pos.push(x - dz * hl, y, z + dx * hl, x + dz * hr, y, z - dx * hr)
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_v, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}
/** A flat disc or sector (normals up) with an optionally wobbly rim, at height y. */
function fan(cx: number, cz: number, r: number, a0: number, a1: number, seg: number, y: number, wobble = 0, seed = 0) {
  const pos: number[] = [cx, y, cz], idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg
    const rr = r * (1 + wobble * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2.3) * 0.4))
    pos.push(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr)
    if (i > 0) idx.push(0, i + 1, i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_v, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}

type Hole = { x: number; w: number; y0: number; y1: number }
/** A straight wall in the current frame, along x from x0 to x1, `t` thick centred on z = zc, holes cut out. */
function wall(p: Asm, x0: number, x1: number, h: number, t: number, zc: number, color: Col | ColorFn, holes: Hole[] = [], o: PartOpts = {}) {
  let x = x0
  for (const hl of [...holes].sort((a, b) => a.x - b.x)) {
    const a = hl.x - hl.w / 2, b = hl.x + hl.w / 2
    if (a > x) p.box(a - x, h, t, color, [(x + a) / 2, h / 2, zc], 0, o)
    if (hl.y0 > 0) p.box(b - a, Math.min(hl.y0, h), t, color, [(a + b) / 2, Math.min(hl.y0, h) / 2, zc], 0, o)
    if (hl.y1 < h) p.box(b - a, h - hl.y1, t, color, [(a + b) / 2, (hl.y1 + h) / 2, zc], 0, o)
    x = b
  }
  if (x1 > x) p.box(x1 - x, h, t, color, [(x + x1) / 2, h / 2, zc], 0, o)
}

/** Raised stones scattered in courses over a wall face (the face at z = 0 of the current frame). */
function masonry(p: Asm, x0: number, x1: number, y0: number, y1: number, avoid: [number, number, number, number][], seed: number, density = 0.34, sw = 1) {
  const r = rand(seed)
  const tones = [COL.stoneLt, '#9d978d', '#7f7b74', '#a7a196', '#8a857c', COL.stoneDk]
  for (let y = y0; y + 0.34 < y1; y += 0.42) {
    let x = x0 + r() * 0.4 * sw
    for (;;) {
      const w = (0.5 + r() * 0.6) * sw
      if (x + w > x1) break
      const cx = x + w / 2, cy = y + 0.17
      if (r() < density && !avoid.some(([a, b, c, d]) => cx + w / 2 > a && cx - w / 2 < b && cy + 0.17 > c && cy - 0.17 < d)) {
        p.box(w - 0.07, 0.34, 0.07, tones[Math.floor(r() * tones.length)], [cx, cy, 0])
      }
      x += w
    }
  }
}

/** Raised stones over the faces of a rectangular stack (a chimney), centre cx/cz, w along x, d along z. */
function stackStones(p: Asm, cx: number, cz: number, w: number, d: number, y0: number, y1: number, seed: number, skipFront = false) {
  const faces: [V3, number, number][] = [
    [[cx, 0, cz - d / 2], Math.PI, w],
    [[cx - w / 2, 0, cz], -Math.PI / 2, d],
    [[cx + w / 2, 0, cz], Math.PI / 2, d],
  ]
  if (!skipFront) faces.push([[cx, 0, cz + d / 2], 0, w])
  faces.forEach(([o, yaw, L], i) => p.at(o, yaw, () => masonry(p, -L / 2 + 0.06, L / 2 - 0.06, y0, y1, [], seed + i * 13, 0.45, 0.6)))
}

/** An arched stone window on a wall face at z = 0, centred on x = 0: glowing panes, glazing bars, surround, sill. */
function archWindow(p: Asm, w: number, sill: number, top: number) {
  const r = w / 2, h = top - sill
  glowQuad(p, w, h, [0, sill + h / 2, 0.025])
  glowArch(p, r, [0, top, 0.025])
  p.box(0.07, h + r * 0.95, 0.05, COL.timber, [0, sill + (h + r * 0.95) / 2, 0.05])
  for (const y of [sill + h * 0.36, sill + h * 0.74]) p.box(w, 0.06, 0.05, COL.timber, [0, y, 0.05])
  for (const s of [-1, 1]) p.box(0.2, h, 0.16, COL.stoneLt, [s * (r + 0.1), sill + h / 2, 0.06])
  p.torus(r + 0.1, 0.1, Math.PI, COL.stoneLt, [0, top, 0.06], 0, [4, 10])
  p.box(0.26, 0.34, 0.2, COL.stoneLt, [0, top + r + 0.1, 0.08])
  p.box(w + 0.5, 0.14, 0.34, COL.stoneLt, [0, sill - 0.07, 0.15])
}
/** A square timber-framed window (upper storey), the wall face at z = 0. */
function rectWindow(p: Asm, w: number, sill: number, h: number) {
  glowQuad(p, w, h, [0, sill + h / 2, 0.03], 0, PAL.amber, 2.2)
  p.box(0.06, h, 0.05, COL.timber, [0, sill + h / 2, 0.07])
  p.box(w, 0.06, 0.05, COL.timber, [0, sill + h * 0.55, 0.07])
  for (const s of [-1, 1]) p.box(0.13, h + 0.14, 0.11, COL.timber, [s * (w / 2 + 0.065), sill + h / 2, 0.05])
  p.box(w + 0.26, 0.13, 0.11, COL.timber, [0, sill + h + 0.065, 0.05])
  p.box(w + 0.36, 0.1, 0.26, COL.timber, [0, sill - 0.05, 0.12])
}
/** A slit window in the tower (frame origin at the window's centre). */
function slitWindow(p: Asm) {
  glowQuad(p, 0.34, 1.0, [0, 0, 0.03], 0, PAL.amber, 2.2)
  for (const s of [-1, 1]) p.box(0.13, 1.18, 0.16, COL.stoneLt, [s * 0.235, 0, 0.05])
  p.box(0.62, 0.13, 0.22, COL.stoneLt, [0, -0.58, 0.08])
  p.box(0.62, 0.15, 0.17, COL.stoneLt, [0, 0.58, 0.05])
}
/** A planter under a window: greenery and red berries. */
function windowBox(p: Asm, w: number, seed: number) {
  const r = rand(seed)
  p.box(w, 0.26, 0.3, COL.trim, [0, 0, 0])
  for (let i = 0; i < 6; i++) p.lump([0.17 + r() * 0.06, 0.13, 0.15], i % 2 ? PAL.moss : COL.hedge, [-w / 2 + 0.12 + (i * (w - 0.24)) / 5, 0.19, (r() - 0.5) * 0.08], r() * TAU, 5 + i, 0)
  for (let i = 0; i < 8; i++) p.box(0.05, 0.05, 0.05, '#c8303a', [-w / 2 + 0.1 + r() * (w - 0.2), 0.27 + r() * 0.06, (r() - 0.5) * 0.18])
}
/** A small iron lantern hanging from its hook at pos. */
function lantern(p: Asm, pos: V3, s = 1) {
  p.at(pos, 0, () => {
    p.cone(0.17, 0.15, PAL.iron, [0, -0.08, 0], Math.PI / 4, 4)
    p.box(0.2, 0.03, 0.2, PAL.iron, [0, -0.17, 0])
    p.box(0.15, 0.24, 0.15, PAL.amber, [0, -0.31, 0], 0, { glow: true, intensity: AMBER_I })
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.box(0.022, 0.26, 0.022, PAL.iron, [cx * 0.085, -0.31, cz * 0.085])
    p.box(0.19, 0.035, 0.19, PAL.iron, [0, -0.45, 0])
  }, s)
}
/** A wreath with a red bow, facing +z. */
function wreath(p: Asm, pos: V3, yaw: number, r = 0.4) {
  p.at(pos, yaw, () => {
    p.torus(r, r * 0.3, TAU, '#2a5236', [0, 0, 0], 0, [5, 14])
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3
      p.blob(r * 0.11, i % 2 ? '#c8303a' : '#e8c14a', [Math.cos(a) * r, Math.sin(a) * r, r * 0.25], 0, 0)
    }
    p.box(r * 0.5, r * 0.3, r * 0.15, '#b3203a', [0, -r, r * 0.25])
    for (const s of [-1, 1]) p.box(r * 0.14, r * 0.55, r * 0.08, '#b3203a', [s * r * 0.12, -r * 1.35, r * 0.25], [0, 0, s * 0.25])
  })
}

/** A robin (frame origin at its feet, facing +z). */
function robin(p: Asm, pos: V3, yaw: number) {
  const o = { bare: true }
  p.at(pos, yaw, () => {
    p.blob([0.075, 0.068, 0.095], '#6b4a32', [0, 0.075, 0], 0, 1, o)
    p.blob([0.058, 0.055, 0.04], '#d4532a', [0, 0.07, 0.058], 0, 0, o)
    p.blob(0.048, '#6b4a32', [0, 0.15, 0.052], 0, 0, o)
    p.cone(0.014, 0.04, '#e0b040', [0, 0.148, 0.112], [Math.PI / 2, 0, 0], 4, o)
    p.box(0.045, 0.014, 0.08, '#4a3324', [0, 0.09, -0.11], [0.35, 0, 0], o)
    for (const s of [-1, 1]) p.box(0.008, 0.03, 0.008, '#3a2a20', [s * 0.025, 0.012, 0], 0, o)
  })
}

/** Shelf heights for a tall bookcase (top at 4.3). */
const TALL = [0.1, 0.92, 1.74, 2.56, 3.38]
/** A bookcase in the current frame: open toward +z, back at z = -d/2, base on y = 0, filled with books. */
function bookcase(p: Asm, w: number, h: number, d: number, levels: number[], bays: number, seed: number, empty?: [number, number], wood: string = COL.shelf, o: PartOpts = {}) {
  const r = rand(seed)
  for (const y of levels) p.box(w, 0.06, d, wood, [0, y, 0], 0, o)
  p.box(w + 0.1, 0.08, d + 0.06, wood, [0, h, 0.02], 0, o)
  for (const s of [-1, 1]) p.box(0.07, h, d + 0.02, wood, [(s * w) / 2, h / 2, 0.01], 0, o)
  p.box(w, h, 0.03, shade(wood, 0.7), [0, h / 2, -d / 2 + 0.015], 0, o)
  if (levels[0] > 0.05) p.box(w, levels[0], 0.04, wood, [0, levels[0] / 2, d / 2 - 0.02], 0, o)
  const bw = w / bays
  for (let b = 1; b < bays; b++) p.box(0.045, h, d, wood, [-w / 2 + b * bw, h / 2, 0], 0, o)
  levels.forEach((ly, li) => {
    const gap = (levels[li + 1] ?? h) - ly - 0.07
    for (let b = 0; b < bays; b++) {
      if (empty && empty[0] === li && empty[1] === b) continue
      let x = -w / 2 + b * bw + 0.045
      const xe = -w / 2 + (b + 1) * bw - 0.045
      while (x < xe - 0.05) {
        const t = 0.045 + r() * 0.06
        if (x + t > xe) break
        if (r() < 0.035) {
          x += 0.08 + r() * 0.1
          continue
        }
        const bh = Math.min(gap - 0.03, 0.2 + r() * 0.17 + (gap > 0.7 ? 0.08 : 0))
        const bd = Math.min(d - 0.06, 0.24 + r() * 0.06 + d * 0.25)
        p.box(t, bh, bd, shade(BOOKS[Math.floor(r() * BOOKS.length)], 0.8 + r() * 0.45), [x + t / 2, ly + 0.03 + bh / 2, -d / 2 + 0.035 + bd / 2], 0, o)
        x += t + 0.004
      }
    }
  })
}

// ---------------------------------------------------------------------------------------------------------
// The secret door (tesseract.md §4): the middle 1.6 m of the back bookcase swings into the room on a hidden hinge

/**
 * The secret door's gap in the back bookcase (POI-local): x ±half, from the floor up to `h`, its front face (the
 * room side) at z `front` and its back against the wall at z `back`. The fixed sections either side are `side` wide,
 * and a fixed lintel section fills the bookcase above the gap.
 */
export const SECRET = { half: 0.8, h: 2.6, side: 2.3, front: IN.z0 + 0.5, back: IN.z0 }
/** The leaf's shelves (its top board is at SECRET.h). */
const LEAF_LEVELS = [0.1, 0.92, 1.74]
/** The red lever book on the leaf's top shelf: its slot's left edge in the leaf's case (x from its centre) and size. */
const LEVER = { x: -0.62, t: 0.075, h: 0.34, d: 0.27, color: '#a3262c', tilt: (12 * Math.PI) / 180 }

export type SecretDoor = {
  /**
   * The leaf, built round its hinge (the right edge of its front face, at `hinge`): it opens by turning about y
   * (+1.25 rad swings its free edge into the room).
   */
  leaf: Prop
  /**
   * The red lever book, built round its pivot (its bottom front edge), which sits at `at` in the leaf's frame. It rests
   * tipped `tilt` (radians about x) out of the shelf; the door tips it further before the leaf swings.
   */
  lever: { geo: THREE.BufferGeometry; at: V3; tilt: number }
  hinge: V3
}

/** The door leaf: the library's own bookcase, so it matches the sections round it, with the lever book's slot. */
function secretDoorLeaf(): SecretDoor {
  const p = new Pack()
  const w = SECRET.half * 2, d = SECRET.front - SECRET.back
  const ly = LEAF_LEVELS[2], gap = SECRET.h - ly - 0.07
  // the leaf's frame: the hinge at the origin, the case's front face on z = 0, its body toward −x and −z
  p.at([-SECRET.half, 0, -d / 2], 0, () => {
    bookcase(p, w, SECRET.h, d, LEAF_LEVELS, 1, 114, [2, 0])
    // the top shelf, filled as bookcase() fills one but round the lever book's slot
    const r = rand(1140)
    let x = -w / 2 + 0.045
    const xe = w / 2 - 0.045
    while (x < xe - 0.05) {
      if (x + 0.05 > LEVER.x && x < LEVER.x + LEVER.t + 0.006) {
        x = LEVER.x + LEVER.t + 0.006
        continue
      }
      const t = 0.045 + r() * 0.06
      if (x + t > xe) break
      if (x + t > LEVER.x && x < LEVER.x) {
        x = LEVER.x
        continue
      }
      if (r() < 0.035) {
        x += 0.08 + r() * 0.1
        continue
      }
      const bh = Math.min(gap - 0.03, 0.2 + r() * 0.17 + 0.08)
      const bd = Math.min(d - 0.06, 0.24 + r() * 0.06 + d * 0.25)
      p.box(t, bh, bd, shade(BOOKS[Math.floor(r() * BOOKS.length)], 0.8 + r() * 0.45), [x + t / 2, ly + 0.03 + bh / 2, -d / 2 + 0.035 + bd / 2])
      x += t + 0.004
    }
  })
  // the lever book, round its bottom front edge: standing at the front of the shelf, spine to the room, gold bands
  const b = new Asm()
  b.box(LEVER.t, LEVER.h, LEVER.d, LEVER.color, [0, LEVER.h / 2, -LEVER.d / 2])
  for (const y of [0.05, LEVER.h - 0.05]) b.box(LEVER.t + 0.004, 0.014, 0.004, '#c9a23a', [0, y, 0.002])
  b.box(LEVER.t * 0.7, 0.05, 0.003, '#c9a23a', [0, LEVER.h * 0.62, 0.002])
  const lever = folded(b.build()).solid!
  return {
    leaf: folded(p.pack()),
    lever: { geo: lever, at: [-SECRET.half + LEVER.x + LEVER.t / 2, ly + 0.03, -0.025], tilt: LEVER.tilt },
    hinge: [SECRET.half, 0, SECRET.front],
  }
}

/** A wooden park bench on iron ends (frame origin at its foot, facing +z). */
function parkBench(p: Asm, pos: V3, yaw: number, cols: PCol[]) {
  p.at(pos, yaw, () => {
    for (const s of [-1, 1]) {
      p.box(0.06, 0.45, 0.5, PAL.iron, [s * 0.76, 0.22, 0])
      p.box(0.06, 0.55, 0.06, PAL.iron, [s * 0.76, 0.72, -0.25], [-0.15, 0, 0])
      p.box(0.07, 0.05, 0.52, PAL.iron, [s * 0.76, 0.64, 0.01])
    }
    for (let i = 0; i < 3; i++) p.box(1.62, 0.045, 0.13, PAL.woodLt, [0, 0.46, -0.17 + i * 0.16])
    for (let i = 0; i < 2; i++) p.box(1.62, 0.11, 0.035, PAL.woodLt, [0, 0.66 + i * 0.17, -0.26 - i * 0.026], [-0.15, 0, 0])
  })
  const [cx, cz] = inFrame(pos[0], pos[2], yaw, 0, -0.03)
  cols.push(box(cx, 0.45, cz, 0.84, 0.45, 0.3, yaw))
}
/** A garden lamp: a slim iron post with a glowing globe. */
function globeLamp(p: Asm, pos: V3, cols: PCol[], h = 2.3) {
  p.at(pos, 0, () => {
    p.cyl(0.13, 0.17, 0.25, PAL.iron, [0, 0.12, 0], 0, 8)
    p.cyl(0.045, 0.06, h, PAL.iron, [0, h / 2, 0], 0, 6)
    p.blob(0.24, '#ffe2a8', [0, h + 0.22, 0], 0, 1, { glow: true, intensity: 2.6 })
    p.cone(0.2, 0.16, PAL.iron, [0, h + 0.5, 0], 0, 8)
    p.blob(0.05, PAL.iron, [0, h + 0.62, 0], 0, 0)
  })
  cols.push(cyl(pos[0], h / 2, pos[2], 0.14, h / 2))
}
/** A dining chair (seat front toward +z). */
function chair(p: Asm, pos: V3, yaw: number) {
  p.at(pos, yaw, () => {
    p.box(0.46, 0.05, 0.44, PAL.wood, [0, 0.46, 0])
    p.box(0.46, 0.5, 0.05, PAL.wood, [0, 0.74, -0.2])
    for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) p.box(0.05, 0.46, 0.05, PAL.woodDk, [x, 0.23, z])
  })
}
/** A green-shaded banker's lamp (its base at pos). */
function bankerLamp(p: Asm, pos: V3, yaw = 0) {
  p.at(pos, yaw, () => {
    p.cyl(0.1, 0.12, 0.03, COL.brass, [0, 0.015, 0], 0, 10)
    p.cyl(0.015, 0.015, 0.34, COL.brass, [0, 0.19, 0], 0, 6)
    p.box(0.34, 0.07, 0.14, '#1f5a3a', [0, 0.38, 0.04], [0.25, 0, 0])
    p.box(0.28, 0.03, 0.09, '#fff1c8', [0, 0.343, 0.05], [0.25, 0, 0], { glow: true, intensity: 2.6 })
  })
}
/** A book lying open (frame origin at its base). */
function openBook(p: Asm, pos: V3, yaw: number, cover: string, s = 1, o: PartOpts = {}) {
  p.at(pos, yaw, () => {
    p.box(0.48, 0.02, 0.32, cover, [0, 0.01, 0], 0, o)
    p.box(0.22, 0.04, 0.3, PAL.parchment, [-0.115, 0.04, 0], [0, 0, 0.08], o)
    p.box(0.22, 0.04, 0.3, PAL.parchment, [0.115, 0.04, 0], [0, 0, -0.08], o)
  }, s)
}
/** A tidy stack of closed books (frame origin at its base). */
function bookStack(p: Asm, pos: V3, n: number, seed: number, s = 1, o: PartOpts = {}) {
  const r = rand(seed)
  let y = 0
  p.at(pos, r() * TAU, () => {
    for (let i = 0; i < n; i++) {
      const t = 0.05 + r() * 0.05
      p.box(0.34 + r() * 0.12, t, 0.25 + r() * 0.07, BOOKS[Math.floor(r() * BOOKS.length)], [(r() - 0.5) * 0.04, y + t / 2, (r() - 0.5) * 0.04], (r() - 0.5) * 0.5, o)
      y += t
    }
  }, s)
}
/** A decorated fir: stacked tiers, glowing baubles, a star, presents underneath. */
function christmasTree(p: Asm, pos: V3, h: number, seed: number, o: PartOpts = {}) {
  const r = rand(seed)
  const glow = ['#ff4a4a', '#ffd24a', '#6fe8cf', '#fff1d0', '#ff86d6']
  p.at(pos, r() * TAU, () => {
    p.cyl(h * 0.03, h * 0.04, h * 0.18, PAL.barkDk, [0, h * 0.09, 0], 0, 6, o)
    for (let i = 0; i < 5; i++) {
      const t = i / 5, rr = h * 0.3 * (1 - t * 0.78), hh = h * 0.3, base = h * 0.12 + t * h * 0.72
      p.cone(rr, hh, shade('#2a5a3a', 0.88 + (i % 2) * 0.16), [0, base + hh / 2, 0], i * 0.5, 9, o)
      const nb = Math.round(5 + rr * 4)
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * TAU + r() * 0.4
        p.blob(0.035 + h * 0.012, glow[(k + i) % glow.length], [Math.cos(a) * rr * 0.86, base + 0.05 + r() * hh * 0.12, Math.sin(a) * rr * 0.86], 0, 0, { glow: true, intensity: 2.5 })
      }
    }
    p.blob([h * 0.05, h * 0.05, h * 0.016], '#ffe08a', [0, h * 1.03, 0], [0, 0, Math.PI / 4], 0, { glow: true, intensity: 3.4 })
    p.blob([h * 0.035, h * 0.035, h * 0.018], '#ffe08a', [0, h * 1.03, 0], 0, 0, { glow: true, intensity: 3.4 })
    const gifts = ['#b3203a', '#2f5a3a', '#c9a23a', '#263b6b']
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4, s = h * (0.05 + r() * 0.03)
      const x = Math.cos(a) * h * 0.2, z = Math.sin(a) * h * 0.2
      p.box(s * 2, s * 1.6, s * 2, gifts[i], [x, s * 0.8, z], a, o)
      p.box(s * 2.05, s * 1.62, s * 0.4, '#f1e8d2', [x, s * 0.8, z], a, o)
    }
  })
}

// ---------------------------------------------------------------------------------------------------------
// The hall

type Side = 'front' | 'back' | 'left' | 'right'
const SIDES: Side[] = ['front', 'back', 'left', 'right']
/** Each wall's frame: origin on the outer face of the ground floor, local x along the wall, local +z outward. */
const FR: Record<Side, { o: V3; yaw: number; x0: number; x1: number }> = {
  front: { o: [0, 0, HALL.z1], yaw: 0, x0: -HALL.x, x1: HALL.x },
  back: { o: [0, 0, HALL.z0], yaw: Math.PI, x0: -HALL.x, x1: HALL.x },
  left: { o: [-HALL.x, 0, CZ], yaw: -Math.PI / 2, x0: IN.z0 - CZ, x1: IN.z1 - CZ },
  right: { o: [HALL.x, 0, CZ], yaw: Math.PI / 2, x0: CZ - IN.z1, x1: CZ - IN.z0 },
}
/** Arched ground-floor and square upper windows: [side, position along the wall's local x]. */
const GWIN: [Side, number][] = [['front', -7.4], ['front', -4.6], ['left', 2.8], ['left', -2.8], ['back', 8.6], ['back', 1.4], ['back', -7.6], ['right', 4.6]]
const UWIN: [Side, number][] = [['front', -8.2], ['front', -4.6], ['front', 4.6], ['front', 8.2], ['back', 8.2], ['back', 1.6], ['back', -1.8], ['back', -8.2], ['left', 3.4], ['left', 0], ['left', -3.4], ['right', -3.2], ['right', 1.6], ['right', 4.8]]
const along = (list: [Side, number][], k: Side) => list.filter(([s]) => s === k).map(([, a]) => a)
type Rect = [number, number, number, number]

/** The timber-framed upper storey on a wall (frame: outer face at z = 0), with braced bays between windows. */
function timberStorey(p: Asm, x0: number, x1: number, wins: number[], seed: number, jetty: boolean) {
  const y0 = HALL.gf, y1 = HALL.eave, xm = (x0 + x1) / 2, L = x1 - x0
  const r = rand(seed)
  p.box(L, y1 - y0, 0.3, plasterFn, [xm, (y0 + y1) / 2, -0.15])
  p.box(L + 0.12, 0.3, 0.4, COL.timber, [xm, y0 + 0.15, -0.14])
  p.box(L + 0.12, 0.26, 0.4, COL.timber, [xm, y1 - 0.13, -0.14])
  p.box(L, 0.15, 0.36, COL.timber, [xm, 5.83, -0.14])
  const n = Math.max(2, Math.round(L / 2.1))
  const posts: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = x0 + (L * i) / n
    if (i > 0 && i < n && wins.some((w) => Math.abs(w - x) < 0.95)) continue
    posts.push(x)
  }
  for (const w of wins) posts.push(w - 0.78, w + 0.78)
  posts.sort((a, b) => a - b)
  for (const x of posts) {
    p.box(0.24, y1 - y0, 0.38, COL.timber, [x, (y0 + y1) / 2, -0.14])
    if (jetty) p.box(0.2, 0.42, 0.34, COL.timber, [x, y0 - 0.21, -0.18])
  }
  for (let i = 0; i < posts.length - 1; i++) {
    const xa = posts[i] + 0.12, xb = posts[i + 1] - 0.12
    if (xb - xa < 0.9 || wins.some((w) => w > xa - 0.1 && w < xb + 0.1)) continue
    p.bar([xa, y0 + 0.3, 0.02], [xb, y1 - 0.26, 0.02], 0.08, 0.17, COL.timber)
    if (r() < 0.6) p.bar([xb, y0 + 0.3, 0.02], [xa, y1 - 0.26, 0.02], 0.08, 0.17, COL.timber)
  }
}

function dormer(ext: Pack, x: number) {
  const P = HALL.pitch
  const zf = HALL.z1 + HALL.jet - 1.0
  const ys = HALL.eave + (HALL.z1 + HALL.jet - zf) * Math.tan(P)
  const yt = ys + 2.0, d = 3.4, hw = 1.1
  // the cheeks and face (kept above the reading room's ceiling at 8.26)
  ext.box(hw * 2, yt - ys + 0.8, d, plasterFn, [x, (ys - 0.8 + yt) / 2, zf - d / 2])
  for (const s of [-1, 1]) ext.box(0.18, yt - ys + 0.1, 0.16, COL.timber, [x + s * (hw - 0.05), (ys + yt) / 2, zf + 0.02])
  ext.box(hw * 2 + 0.1, 0.18, 0.16, COL.timber, [x, yt - 0.05, zf + 0.02])
  ext.at([x, 0, zf], 0, () => rectWindow(ext, 1.0, ys + 0.42, 1.15))
  const dp = 0.78, ov = 0.25, L = (hw + ov) / Math.cos(dp), rise = hw * Math.tan(dp)
  for (const s of [-1, 1]) ext.box(L, 0.2, d + 0.35, roofFn, [x + (s * (hw + ov)) / 2, yt + rise - ((hw + ov) / 2) * Math.tan(dp) + 0.12, zf - d / 2 + 0.17], [0, 0, -s * dp])
  ext.box(0.2, 0.18, d + 0.4, COL.roofDk, [x, yt + rise + 0.12, zf - d / 2 + 0.17])
  ext.add(prismXY([[-hw, 0], [hw, 0], [0, rise]], 0.16), plasterFn, {}, compose([x, yt, zf - 0.08]))
}

function hall(ext: Pack, near: Pack, cols: PCol[]) {
  const T = HALL.t, GF = HALL.gf
  SIDES.forEach((k, si) => {
    const f = FR[k]
    const fb = k === 'front' || k === 'back'
    const gw = along(GWIN, k), uw = along(UWIN, k)
    const holes: Hole[] = k === 'front' ? [{ x: 0, w: DOOR.half * 2, y0: 0, y1: DOOR.h }] : []
    ext.at(f.o, f.yaw, () => {
      wall(ext, f.x0, f.x1, GF, T, -T / 2, wallFn(COL.stone, 0.5), holes)
      wall(ext, f.x0 - (fb ? 0.1 : 0), f.x1 + (fb ? 0.1 : 0), 0.8, 0.18, 0.05, wallFn(COL.plinth, 0.9), holes.map((h) => ({ ...h, y1: 99 })))
      if (!fb) ext.box(f.x1 - f.x0, 0.24, 0.24, COL.stoneLt, [(f.x0 + f.x1) / 2, GF - 0.1, 0.06])
      const avoid: Rect[] = [...gw.map((a): Rect => [a - 1.0, a + 1.0, 1.05, 4.3]), ...holes.map((h): Rect => [h.x - h.w / 2 - 0.45, h.x + h.w / 2 + 0.45, 0, 99])]
      if (k === 'back') avoid.push([3.8, 6.2, 0, 99], [-4.9, -3.1, 0, 3.2], [-10.8, -6.6, 0, 2.2])
      if (k === 'front') avoid.push([-11, -9.6, 0, 99], [3.6, 10.6, 0, 99])
      masonry(ext, f.x0 + 0.45, f.x1 - 0.45, 0.95, GF - 0.3, avoid, 31 + si * 7)
      for (const a of gw) ext.at([a, 0, 0], 0, () => archWindow(ext, 1.3, 1.3, 3.3))
      ext.at([0, 0, fb ? HALL.jet : 0], 0, () => {
        timberStorey(ext, fb ? f.x0 : -HALF, fb ? f.x1 : HALF, uw, 51 + si, fb)
        for (const a of uw) ext.at([a, 0, 0], 0, () => rectWindow(ext, 1.15, 5.9, 1.5))
      })
    })
    if (k === 'front') uw.forEach((a, i) => near.at([a, 5.64, HALL.z1 + HALL.jet + 0.17], 0, () => windowBox(near, 1.32, 70 + i)))
  })
  // quoins on the three free corners
  for (const [cx, cz] of [[HALL.x, HALL.z1], [HALL.x, HALL.z0], [-HALL.x, HALL.z0]] as [number, number][]) {
    const sx = Math.sign(cx), sz = Math.sign(cz - CZ)
    for (let k = 0; k < 10; k++) {
      const a = k % 2 ? 0.45 : 0.8, b = k % 2 ? 0.8 : 0.45
      ext.box(a, 0.36, b, COL.stoneLt, [cx - sx * (a / 2 - 0.05), 0.95 + k * 0.4 + 0.18, cz - sz * (b / 2 - 0.05)])
    }
  }
  // the roof: snow-laden slate slabs, green fascias and verges, a ridge cap
  const P = HALL.pitch, tanP = Math.tan(P), over = 0.6
  const half = HALF + over, L = half / Math.cos(P), W = 2 * HALL.x + 1.2
  for (const s of [1, -1]) {
    const zc = CZ + (s * half) / 2
    const yc = RIDGE - (half / 2) * tanP + 0.17 / Math.cos(P)
    ext.box(W, 0.34, L, roofFn, [0, yc, zc], [s * P, 0, 0])
    ext.box(W + 0.06, 0.4, 0.1, COL.trim, [0, RIDGE - half * tanP + 0.12, CZ + s * (half + 0.06)])
    for (const g of [-1, 1]) ext.box(0.12, 0.42, L + 0.02, COL.trim, [g * (W / 2 + 0.04), yc - 0.02, zc], [s * P, 0, 0])
  }
  ext.box(W + 0.1, 0.26, 0.5, COL.roofDk, [0, RIDGE + 0.3, CZ])
  // gables: plaster under timber, a round window
  const gh = RIDGE - HALL.eave
  for (const g of [-1, 1]) {
    ext.add(prismXY([[-HALF, 0], [HALF, 0], [0, gh]], 0.3), plasterFn, {}, compose([g * (HALL.x - 0.15), HALL.eave, CZ], Math.PI / 2))
    ext.at([g * HALL.x, HALL.eave, CZ], (g * Math.PI) / 2, () => {
      ext.box(2 * HALF, 0.24, 0.1, COL.timber, [0, 0.12, 0])
      ext.box(0.22, gh * 0.45, 0.1, COL.timber, [0, gh * 0.225, 0])
      ext.box(HALF * 1.15, 0.2, 0.1, COL.timber, [0, gh * 0.45, 0])
      for (const s of [-1, 1]) ext.bar([s * HALF * 0.85, 0.24, 0], [s * 0.3, gh * 0.43, 0], 0.08, 0.18, COL.timber)
      p2disc(ext, 0.55, [0, gh * 0.64, 0.03])
      ext.torus(0.6, 0.08, TAU, COL.timber, [0, gh * 0.64, 0.04], 0, [4, 16])
      ext.box(0.06, 1.1, 0.05, COL.timber, [0, gh * 0.64, 0.06])
      ext.box(1.1, 0.06, 0.05, COL.timber, [0, gh * 0.64, 0.06])
    })
  }
  for (const dx of [-5.6, 0, 5.6]) dormer(ext, dx)
  // chimneys: the hearth's up the back wall, a smaller one by the right gable
  ext.box(2.1, 16.0, 1.4, wallFn(COL.stone, 0.35), [-5, 8.0, HALL.z0 - 0.68])
  ext.box(2.5, 0.3, 1.8, COL.stoneLt, [-5, 16.12, HALL.z0 - 0.68])
  for (const px of [-5.45, -4.55]) ext.cyl(0.2, 0.22, 0.65, '#8a4a3a', [px, 16.6, HALL.z0 - 0.68], 0, 8)
  stackStones(ext, -5, HALL.z0 - 0.68, 2.1, 1.4, 0.95, 15.8, 141, true)
  ext.box(1.3, 3.4, 1.1, wallFn(COL.stone, 0.2), [8.2, 13.9, CZ - 1.2])
  stackStones(ext, 8.2, CZ - 1.2, 1.3, 1.1, 12.85, 15.5, 151)
  ext.box(1.6, 0.26, 1.4, COL.stoneLt, [8.2, 15.72, CZ - 1.2])
  ext.cyl(0.18, 0.2, 0.55, '#8a4a3a', [8.2, 16.1, CZ - 1.2], 0, 8)
  // icicles along the eaves (none over the portico)
  const r = rand(77)
  const eaveY = RIDGE - half * tanP - 0.06
  for (const s of [1, -1]) {
    for (let x = -HALL.x - 0.4; x <= HALL.x + 0.4; x += 0.38 + r() * 0.34) {
      if (s > 0 && Math.abs(x) < 4.1) continue
      const len = 0.16 + r() * r() * 0.75
      near.cone(0.045 + r() * 0.03, len, '#d4ecf7', [x, eaveY - len / 2, CZ + s * (half - 0.02)], [Math.PI, 0, 0], 4, { bare: true })
    }
  }
  cols.push(
    box(-(DOOR.half + HALL.x) / 2, GF / 2, HALL.z1 - T / 2, (HALL.x - DOOR.half) / 2, GF / 2, T / 2),
    box((DOOR.half + HALL.x) / 2, GF / 2, HALL.z1 - T / 2, (HALL.x - DOOR.half) / 2, GF / 2, T / 2),
    box(0, (DOOR.h + GF) / 2, HALL.z1 - T / 2, DOOR.half, (GF - DOOR.h) / 2, T / 2),
    box(0, GF / 2, HALL.z0 + T / 2, HALL.x, GF / 2, T / 2),
    box(-HALL.x + T / 2, GF / 2, CZ, T / 2, GF / 2, (IN.z1 - IN.z0) / 2),
    box(HALL.x - T / 2, GF / 2, CZ, T / 2, GF / 2, (IN.z1 - IN.z0) / 2),
    box(-5, 2.0, HALL.z0 - 0.68, 1.05, 2.0, 0.7),
  )
}
function p2disc(p: Asm, r: number, pos: V3) {
  p.add(DISC, PAL.amber, { glow: true, intensity: 2.3 }, compose(pos, 0, [r, r, 1]))
}

// ---------------------------------------------------------------------------------------------------------
// The reading tower

function tower(ext: Pack, near: Pack, cols: PCol[]) {
  const { x: tx, z: tz, r: R, top } = TOWER
  const SEG = 14, ROT = Math.PI / SEG, FACE = Math.cos(Math.PI / SEG)
  const rAt = (y: number) => R - (0.28 * Math.min(y, top)) / top
  const onFace = (m: number, y: number, off = 0) => {
    const a = (m * TAU) / SEG, d = rAt(y) * FACE + off
    return { x: Math.sin(a) * d, z: Math.cos(a) * d, yaw: a }
  }
  ext.at([tx, 0, tz], 0, () => {
    ext.cyl(R + 0.2, R + 0.32, 0.95, wallFn(COL.plinth, 0.9), [0, 0.47, 0], ROT, SEG)
    ext.cyl(rAt(top), R, top, wallFn(COL.stone, 0.45), [0, top / 2, 0], ROT, SEG)
    for (const y of [HALL.gf, 10.2]) ext.cyl(rAt(y) + 0.14, rAt(y) + 0.14, 0.24, COL.stoneLt, [0, y, 0], ROT, SEG)
    for (let m = 0; m < SEG; m++) {
      const c = onFace(m, top - 0.5, 0.1)
      ext.box(0.34, 0.42, 0.3, COL.stoneLt, [c.x, top - 0.5, c.z], c.yaw)
    }
    ext.cyl(rAt(top) + 0.45, rAt(top) + 0.3, 0.6, COL.stoneLt, [0, top + 0.05, 0], ROT, SEG)
    // the witch-hat roof: a flared skirt and a tall cone, a brass finial and a weathervane with a book for a tail
    ext.cyl(rAt(top) + 0.25, rAt(top) + 1.0, 1.0, COL.roofDk, [0, top + 0.85, 0], ROT, SEG)
    ext.cone(rAt(top) + 0.32, 8.8, roofFn, [0, top + 1.35 + 4.4, 0], ROT, SEG)
    ext.blob(0.26, COL.brass, [0, top + 10.2, 0], 0, 1)
    ext.cone(0.07, 1.7, COL.brass, [0, top + 11.1, 0], 0, 6)
    ext.bar([-0.75, top + 10.95, 0], [0.75, top + 10.95, 0], 0.05, 0.05, PAL.iron)
    ext.cone(0.12, 0.3, PAL.iron, [0.86, top + 10.95, 0], [0, 0, -Math.PI / 2], 4)
    for (const s of [-1, 1]) ext.box(0.04, 0.26, 0.34, COL.brass, [-0.7, top + 10.95, s * 0.1], s * 0.3)
    // windows: slits up the stair, and the lantern room's four tall arches
    for (const [m, y] of [[0, 6.5], [2, 3.5], [-2, 8.0], [1, 8.9], [3, 6.8]] as [number, number][]) {
      const c = onFace(m, y, 0.02)
      ext.at([c.x, y, c.z], c.yaw, () => slitWindow(ext))
    }
    for (const m of [1, 5, 8, 12]) {
      const c = onFace(m, 12, 0)
      ext.at([c.x, 0, c.z], c.yaw, () => archWindow(ext, 1.1, 11.0, 12.9))
    }
    // the tower door, facing the path
    const dc = onFace(0, 1, 0)
    ext.at([dc.x, 0, dc.z], 0, () => {
      ext.box(1.2, 2.3, 0.1, COL.door, [0, 1.15, 0.04])
      ext.add(HALF_DISC, COL.door, {}, compose([0, 2.3, 0.09], 0, [0.6, 0.6, 1]))
      for (const y of [0.6, 1.7]) ext.box(1.16, 0.07, 0.03, PAL.iron, [0, y, 0.1])
      for (const s of [-1, 1]) ext.box(0.22, 2.4, 0.22, COL.stoneLt, [s * 0.71, 1.2, 0.06])
      ext.torus(0.71, 0.11, Math.PI, COL.stoneLt, [0, 2.3, 0.06], 0, [4, 10])
      ext.box(1.7, 0.16, 0.55, COL.stoneLt, [0, 0.08, 0.3])
      ext.bar([0, 3.62, 0], [0, 3.62, 0.48], 0.05, 0.05, PAL.iron)
      lantern(ext, [0, 3.6, 0.46])
    })
  })
  near.at([tx, 0, tz], 0, () => {
    const dc = onFace(0, 1, 0)
    wreath(near, [dc.x, 1.75, dc.z + 0.16], 0, 0.3)
  })
  // ivy climbing the faces toward the path
  const r = rand(93)
  const ivy = ['#2f5a3a', '#3d6b4f', '#2a4a34', '#4a7a52']
  for (let i = 0; i < 90; i++) {
    const m = 1.6 + r() * 2.2, y = 0.5 + r() * r() * 9
    if (Math.abs(m - 2) < 0.5 && Math.abs(y - 3.5) < 0.9) continue
    const c = onFace(m, y, 0.06)
    near.lump(0.18 + r() * 0.22, ivy[i % 4], [tx + c.x, y, tz + c.z], r() * TAU, 3 + (i % 5), 0, 0.25)
  }
  // a tawny owl keeps watch from the eaves of the roof
  const oa = TAU / SEG, orr = rAt(top) + 0.72
  const owl: V3 = [tx + Math.sin(oa) * orr, top + 0.66, tz + Math.cos(oa) * orr]
  near.stamp(owlBody(), owl, oa, 1.35, true)
  near.stamp(owlHead(), [owl[0], owl[1] + 0.47 * 1.35, owl[2]], oa + 0.4, 1.35, true)
  cols.push(cyl(tx, top / 2, tz, R + 0.12, top / 2))
}

// ---------------------------------------------------------------------------------------------------------
// Portico, bay window, the arcade wing

function portico(ext: Pack, near: Pack, cols: PCol[], labels: Label[]) {
  const z1 = HALL.z1
  const pale = stoneFn(COL.stoneLt, 0.15)
  ext.box(6.8, 0.28, 3.5, pale, [0, 0.14, -0.25])
  ext.box(6.0, 0.14, 0.6, pale, [0, 0.07, 1.8])
  cols.push(box(0, 0.14, -0.25, 3.4, 0.14, 1.75))
  for (const s of [-1, 1]) {
    const x = s * 2.75, z = 0.95
    ext.box(0.64, 0.3, 0.64, COL.stoneLt, [x, 0.43, z])
    ext.cyl(0.2, 0.25, 3.82, wallFn(COL.stoneLt, 0.2), [x, 0.58 + 1.91, z], 0, 10)
    ext.box(0.66, 0.2, 0.66, COL.stoneLt, [x, 4.5, z])
    cols.push(cyl(x, 2.3, z, 0.3, 2.3))
    ext.box(0.56, 4.1, 0.16, COL.stoneLt, [x, 2.33, z1 + 0.08])
    // wall lanterns on the pilasters
    ext.bar([x, 3.0, z1 + 0.16], [x, 3.0, z1 + 0.5], 0.05, 0.05, PAL.iron)
    lantern(ext, [x, 2.98, z1 + 0.5])
  }
  // entablature (its frieze carries the name), pediment with an open book in the tympanum
  ext.box(7.2, 0.62, 3.6, COL.stoneLt, [0, 4.91, -0.3])
  const pw = 3.7, prise = pw * Math.tan(0.56)
  ext.add(prismXY([[-3.6, 0], [3.6, 0], [0, 3.6 * Math.tan(0.56)]], 0.3), wallFn(COL.stoneLt, 0.1), {}, compose([0, 5.22, 1.3]))
  for (const s of [-1, 1]) ext.box(0.9, 0.55, 0.06, COL.cream, [s * 0.47, 5.92, 1.47], -s * 0.22)
  ext.box(0.06, 0.6, 0.08, COL.timber, [0, 5.92, 1.5])
  const L = pw / Math.cos(0.56)
  for (const s of [-1, 1]) ext.box(L, 0.26, 3.9, roofFn, [(s * pw) / 2, 5.22 + prise / 2 + 0.14, -0.3], [0, 0, -s * 0.56])
  ext.box(0.3, 0.24, 3.95, COL.roofDk, [0, 5.22 + prise + 0.1, -0.3])
  labels.push({ text: 'LIBRARY', pos: [0, 4.9, 1.515], yaw: 0, size: 0.36, color: '#3a2a22', font: 'display', spacing: 0.2 })
  // the doorway: stone jambs and arch, a fanlight over the open doors, a lantern hung in the porch
  glowArch(ext, 1.45, [0, DOOR.h, z1 + 0.03])
  ext.box(0.06, 1.42, 0.05, COL.timber, [0, DOOR.h + 0.71, z1 + 0.06])
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4]) ext.bar([0, DOOR.h, z1 + 0.06], [Math.cos(a) * 1.42, DOOR.h + Math.sin(a) * 1.42, z1 + 0.06], 0.05, 0.05, COL.timber)
  ext.torus(1.62, 0.13, Math.PI, COL.stoneLt, [0, DOOR.h, z1 + 0.08], 0, [4, 12])
  for (const s of [-1, 1]) ext.box(0.26, DOOR.h, 0.2, COL.stoneLt, [s * (DOOR.half + 0.13), DOOR.h / 2, z1 + 0.08])
  ext.beam([0, 4.6, -0.3], [0, 4.25, -0.3], 0.012, PAL.iron, 4)
  lantern(ext, [0, 4.25, -0.3], 1.2)
  // wreaths on the columns, a swag of greenery under the frieze, potted firs with tiny lights
  for (const s of [-1, 1]) wreath(near, [s * 2.75, 3.2, 1.24], 0, 0.36)
  const r = rand(19)
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, x = -3.3 + t * 6.6
    const y = 4.48 - Math.sin(t * Math.PI * 2) ** 2 * 0.28
    near.lump([0.17, 0.12, 0.12], i % 2 ? COL.hedge : PAL.moss, [x, y, 1.56], r() * TAU, 3 + (i % 4), 0)
    if (i % 2 === 0) near.blob(0.045, ['#ff4a4a', '#ffd24a', '#fff1d0'][(i / 2) % 3], [x, y - 0.1, 1.64], 0, 0, { glow: true, intensity: 2.4 })
  }
  for (const s of [-1, 1]) {
    const px = s * 3.0
    near.cyl(0.32, 0.25, 0.5, '#9a5a3a', [px, 0.28 + 0.25, 1.15], 0, 10)
    for (let k = 0; k < 3; k++) near.cone(0.55 - k * 0.14, 0.8, shade('#2a5a3a', 0.9 + k * 0.08), [px, 0.85 + k * 0.42, 1.15], k * 0.6, 8)
    for (let k = 0; k < 7; k++) {
      const a = k * 2.1 + s, yy = 0.95 + (k / 7) * 1.1
      const rr = 0.5 - (k / 7) * 0.4
      near.blob(0.04, ['#fff1d0', '#ffd24a'][k % 2], [px + Math.cos(a) * rr, yy, 1.15 + Math.sin(a) * rr], 0, 0, { glow: true, intensity: 2.6 })
    }
  }
}

function bay(ext: Pack, cols: PCol[]) {
  const z1 = HALL.z1, xa = 4.6, xb = 9.6, d = 1.5
  const trap: [number, number][] = [[xa, z1], [xa + 1, z1 + d], [xb - 1, z1 + d], [xb, z1]]
  const grow = (k: number) => trap.map(([x, z]): [number, number] => [x + (x < 7.1 ? -k : k), z + (z > z1 ? k : 0)])
  ext.add(prismXZ(trap, 0, 1.05), wallFn(COL.stone, 0.5))
  ext.add(prismXZ(grow(0.08), 0.95, 1.13), COL.stoneLt)
  ext.add(prismXZ(trap, 3.85, 4.45), COL.stoneLt)
  for (const [x, z] of [[xa + 1, z1 + d], [xb - 1, z1 + d]]) ext.box(0.22, 2.8, 0.22, COL.timber, [x, 2.45, z])
  const faces: { c: [number, number]; yaw: number; w: number }[] = [
    { c: [(xa + xb) / 2, z1 + d], yaw: 0, w: xb - xa - 2.2 },
    { c: [xa + 0.5, z1 + d / 2], yaw: -Math.atan2(d, 1), w: Math.hypot(1, d) - 0.25 },
    { c: [xb - 0.5, z1 + d / 2], yaw: Math.atan2(d, 1), w: Math.hypot(1, d) - 0.25 },
  ]
  for (const f of faces) {
    ext.at([f.c[0], 0, f.c[1]], f.yaw, () => {
      glowQuad(ext, f.w, 2.65, [0, 2.45, 0.02])
      const nb = f.w > 2 ? 3 : 1
      for (let i = 1; i <= nb; i++) ext.box(0.07, 2.65, 0.05, COL.timber, [-f.w / 2 + (f.w * i) / (nb + 1), 2.45, 0.05])
      ext.box(f.w, 0.07, 0.05, COL.timber, [0, 3.2, 0.05])
    })
  }
  ext.box(5.4, 0.18, 1.95, COL.roofDk, [7.1, 4.78, z1 + 0.78], [0.33, 0, 0])
  cols.push(box(7.1, 1.3, z1 + 0.75, 2.5, 1.3, 0.75))
}

/** The arcade wing: open arches on the front, shelves of books for anyone to borrow under its eaves. */
function wing(ext: Pack, near: Pack, cols: PCol[], labels: Label[]) {
  const x0 = HALL.x, x1 = 20, zb = -11, zf = -3.3, H = 4.2
  const stone = wallFn(COL.stone, 0.5)
  ext.box(x1 + 0.25 - x0, H, 0.5, stone, [(x0 + x1 + 0.25) / 2, H / 2, zb - 0.25])
  ext.box(0.5, H, zf + 0.25 - (zb - 0.5), stone, [x1, H / 2, (zf + 0.25 + zb - 0.5) / 2])
  for (const px of [11.3, 14.2, 17.1]) ext.box(0.6, 3.2, 0.5, stone, [px, 1.6, zf])
  ext.box(x1 + 0.25 - x0, 1.0, 0.5, stone, [(x0 + x1 + 0.25) / 2, H - 0.5, zf])
  ext.box(x1 + 0.35 - x0, 0.7, 0.62, wallFn(COL.plinth, 0.9), [(x0 + x1 + 0.35) / 2, 0.35, zb - 0.25])
  const gaps: [number, number][] = [[11.6, 13.9], [14.5, 16.8], [17.4, 19.75]]
  for (const [a, b] of gaps) {
    const c = (a + b) / 2, R = (b - a) / 2, ys = 3.2 - R
    for (const s of [-1, 1]) {
      const pts: [number, number][] = [[c + s * R, ys], [c + s * R, 3.2], [c, 3.2]]
      for (let i = 1; i < 8; i++) {
        const t = (i / 8) * (Math.PI / 2)
        pts.push([c + s * Math.sin(t) * R, ys + Math.cos(t) * R])
      }
      ext.add(prismXY(pts, 0.5), stone, {}, compose([0, 0, zf]))
    }
    ext.torus(R, 0.1, Math.PI, COL.stoneLt, [c, ys, zf + 0.27], 0, [4, 10])
    ext.box(0.3, 0.36, 0.14, COL.stoneLt, [c, 3.15, zf + 0.3])
    ext.beam([c, 3.2, zf - 0.1], [c, 2.95, zf - 0.1], 0.012, PAL.iron, 4)
    lantern(ext, [c, 2.95, zf - 0.1])
  }
  // roof (ridge along x) with a plaster gable on the end
  const P = 0.5, over = 0.5, zr0 = zb - 0.5 - over, zr1 = zf + 0.25 + over
  const half = (zr1 - zr0) / 2, zc = (zr0 + zr1) / 2, ridge = H + (half - over) * Math.tan(P)
  const L = half / Math.cos(P), Wd = x1 + 0.85 - x0
  for (const s of [1, -1]) {
    ext.box(Wd, 0.28, L, roofFn, [x0 + Wd / 2, ridge - (half / 2) * Math.tan(P) + 0.15, zc + (s * half) / 2], [s * P, 0, 0])
    ext.box(Wd, 0.32, 0.1, COL.trim, [x0 + Wd / 2, ridge - half * Math.tan(P) + 0.12, zc + s * (half + 0.05)])
  }
  ext.box(Wd, 0.22, 0.42, COL.roofDk, [x0 + Wd / 2, ridge + 0.26, zc])
  ext.add(prismXY([[-(half - over), 0], [half - over, 0], [0, (half - over) * Math.tan(P)]], 0.5), plasterFn, {}, compose([x1, H, zc], Math.PI / 2))
  ext.at([x1 + 0.25, H, zc], Math.PI / 2, () => {
    ext.box(0.2, (half - over) * Math.tan(P) - 0.2, 0.08, COL.timber, [0, ((half - over) * Math.tan(P) - 0.2) / 2, 0.02])
    for (const s of [-1, 1]) ext.bar([s * (half - over) * 0.9, 0.1, 0.02], [s * 0.2, (half - over) * Math.tan(P) * 0.8, 0.02], 0.08, 0.16, COL.timber)
  })
  // flagstone floor and the shelves under the eaves
  ext.box(x1 - 0.25 - x0, 0.1, zf + 0.25 - zb, COL.stoneLt, [(x0 + x1 - 0.25) / 2, 0.05, (zf + 0.25 + zb) / 2], 0, { bare: true })
  gaps.forEach(([a, b], i) => ext.at([(a + b) / 2, 0.1, zb + 0.25], 0, () => bookcase(ext, 2.1, 2.3, 0.5, [0.08, 0.62, 1.16, 1.7], 2, 120 + i, undefined, '#6b4a30', { bare: true })))
  parkBench(ext, [15.65, 0.1, -6.4], 0, cols)
  // a chalkboard easel by the end arch
  ext.at([18.9, 0.1, -4.4], -0.35, () => {
    for (const s of [-1, 1]) ext.bar([s * 0.42, 0, 0.18], [s * 0.36, 1.7, 0], 0.05, 0.05, PAL.wood)
    ext.bar([0, 0, -0.45], [0, 1.65, -0.02], 0.05, 0.05, PAL.wood)
    ext.box(0.92, 1.0, 0.04, '#28302d', [0, 1.12, 0.07], [-0.1, 0, 0], { bare: true })
    ext.box(1.0, 0.06, 0.07, PAL.wood, [0, 0.6, 0.12], [-0.1, 0, 0], { bare: true })
  })
  const [ex, ez] = inFrame(18.9, -4.4, -0.35, 0, 0.12)
  labels.push({ text: 'Book\nSwap', pos: [ex, 1.22, ez], yaw: -0.35, size: 0.2, color: '#f2efe6', font: 'display', lineHeight: 1.1 })
  // crates of books waiting to be shelved
  for (const [cx, cz, a] of [[12.3, -8.4, 0.2], [19.0, -9.7, -0.3]] as [number, number, number][]) {
    ext.box(0.72, 0.5, 0.52, PAL.woodLt, [cx, 0.35, cz], a, { bare: true })
    near.at([cx, 0.6, cz], a, () => {
      for (let i = 0; i < 9; i++) near.box(0.06 + (i % 3) * 0.01, 0.28, 0.22, BOOKS[(i * 5) % BOOKS.length], [-0.28 + i * 0.07, 0.04, 0], (i % 4) * 0.05, { bare: true })
    })
  }
  cols.push(
    box((x0 + x1 + 0.25) / 2, H / 2, zb - 0.25, (x1 + 0.25 - x0) / 2, H / 2, 0.25),
    box(x1, H / 2, (zf + 0.25 + zb - 0.5) / 2, 0.25, H / 2, (zf + 0.25 - zb + 0.5) / 2),
    ...[11.3, 14.2, 17.1].map((px) => box(px, 1.6, zf, 0.3, 1.6, 0.25)),
    box(15.6, 1.25, zb + 0.25, 4.0, 1.25, 0.25),
    box(12.3, 0.35, -8.4, 0.36, 0.35, 0.26, 0.2),
  )
}

// ---------------------------------------------------------------------------------------------------------
// The reading room

function armchair(p: Asm, pos: V3, yaw: number, fabric: string) {
  const dk = shade(fabric, 0.75), lt = shade(fabric, 1.12)
  p.at(pos, yaw, () => {
    for (const [x, z] of [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.45], [0.55, 0.45]]) p.box(0.08, 0.1, 0.08, COL.timber, [x, 0.05, z])
    p.box(1.32, 0.38, 1.08, fabric, [0, 0.29, 0])
    p.box(0.92, 0.16, 0.86, lt, [0, 0.54, 0.08])
    p.box(1.32, 0.98, 0.3, fabric, [0, 0.95, -0.4])
    p.box(0.96, 0.46, 0.14, lt, [0, 0.9, -0.33], [-0.08, 0, 0])
    for (const s of [-1, 1]) {
      p.box(0.22, 0.34, 1.06, fabric, [s * 0.56, 0.62, 0])
      p.cyl(0.13, 0.13, 1.06, dk, [s * 0.56, 0.8, 0], [Math.PI / 2, 0, 0], 8)
      p.box(0.24, 0.52, 0.34, fabric, [s * 0.55, 1.2, -0.37])
    }
  })
}

function interior(q: Pack, cols: PCol[]) {
  const X = IN.x, Z0 = IN.z0, Z1 = IN.z1, ZC = (Z0 + Z1) / 2, H = 8.2
  const r = rand(211)
  // floor boards, ceiling and beams
  const nP = 26, pw = (2 * X) / nP
  const boards = ['#7a5236', '#85593a', '#6d4830', '#7f5638']
  for (let i = 0; i < nP; i++) q.box(pw - 0.015, 0.06, Z1 - Z0, boards[i % 4], [-X + pw * (i + 0.5), 0.03, ZC])
  q.box(2 * X, 0.12, Z1 - Z0, '#5e4230', [0, H + 0.06, ZC])
  for (let i = 0; i < 6; i++) q.box(2 * X, 0.32, 0.26, COL.timber, [0, H - 0.16, Z0 + 0.8 + (i * (Z1 - Z0 - 1.6)) / 5])
  // linings: warm plaster over a wooden dado; inner panes of the windows
  for (const k of SIDES) {
    const f = FR[k]
    q.at(f.o, f.yaw, () => {
      const holes: Hole[] = k === 'front' ? [{ x: 0, w: DOOR.half * 2, y0: 0, y1: DOOR.h }] : []
      wall(q, f.x0, f.x1, H, 0.04, -HALL.t - 0.02, '#e2d0ae', holes)
      wall(q, f.x0, f.x1, 1.0, 0.03, -HALL.t - 0.055, '#6e4a30', holes.map((h) => ({ ...h, y1: 99 })))
      const zi = -HALL.t - 0.08
      for (const a of along(GWIN, k)) {
        if (k === 'back') continue
        glowQuad(q, 1.3, 2.0, [a, 2.3, zi], Math.PI)
        glowArch(q, 0.65, [a, 3.3, zi], Math.PI)
        q.box(0.07, 2.6, 0.05, COL.timber, [a, 2.6, zi - 0.03])
        q.box(1.3, 0.06, 0.05, COL.timber, [a, 2.2, zi - 0.03])
        q.box(1.6, 0.08, 0.3, COL.timber, [a, 1.26, zi - 0.12])
      }
      if (k !== 'back') for (const a of along(UWIN, k)) glowQuad(q, 1.15, 1.5, [a, 6.65, zi], Math.PI, PAL.amber, 2.0)
      if (k === 'front') {
        glowArch(q, 1.45, [0, DOOR.h, zi], Math.PI)
        glowQuad(q, 4.4, 2.65, [7.1, 2.45, zi], Math.PI)
        for (const x of [5.6, 7.1, 8.6]) q.box(0.07, 2.65, 0.05, COL.timber, [x, 2.45, zi - 0.03])
        q.box(4.4, 0.07, 0.05, COL.timber, [7.1, 3.2, zi - 0.03])
        q.box(4.6, 0.1, 0.4, COL.timber, [7.1, 1.06, zi - 0.16])
      }
    })
  }
  // the doors, swung wide open
  for (const s of [-1, 1]) {
    q.box(0.08, 3.3, 1.45, COL.door, [s * 1.46, 1.68, Z1 - 0.75])
    for (const y of [0.9, 2.4]) q.box(0.1, 0.9, 1.05, shade(COL.door, 1.15), [s * 1.46, y, Z1 - 0.75])
    q.blob(0.05, COL.brass, [s * 1.4, 1.5, Z1 - 1.35], 0, 0)
  }
  // the hearth: stone surround, mantel with stockings and candles, logs and embers
  const fx = FIRE.x, fz = FIRE.z
  const sl = stoneFn(COL.stoneLt, 0.08)
  for (const s of [-1, 1]) q.box(0.7, 1.4, 0.9, sl, [fx + s * 1.25, 0.7, fz + 0.45])
  q.box(3.2, 0.45, 0.95, sl, [fx, 1.62, fz + 0.47])
  q.box(3.8, 0.12, 0.55, COL.timber, [fx, 1.91, fz + 0.75])
  q.box(2.6, H - 1.97, 0.7, wallFn(COL.stone, 0.05), [fx, (1.97 + H) / 2, fz + 0.35])
  q.box(1.8, 1.4, 0.06, COL.soot, [fx, 0.7, fz + 0.04])
  q.box(1.8, 0.04, 0.85, COL.soot, [fx, 0.02, fz + 0.45])
  for (const s of [-1, 1]) q.box(0.04, 1.4, 0.85, '#2a2220', [fx + s * 0.88, 0.7, fz + 0.45])
  q.box(3.9, 0.1, 1.3, COL.stoneDk, [fx, 0.05, fz + 1.55])
  q.beam([fx - 0.62, 0.17, fz + 0.4], [fx + 0.62, 0.2, fz + 0.52], 0.1, PAL.bark, 6)
  q.beam([fx - 0.55, 0.2, fz + 0.62], [fx + 0.58, 0.16, fz + 0.36], 0.09, PAL.bark, 6)
  q.beam([fx - 0.2, 0.3, fz + 0.45], [fx + 0.45, 0.33, fz + 0.5], 0.08, PAL.barkLt, 6)
  q.box(1.35, 0.05, 0.55, '#ff6a2a', [fx, 0.09, fz + 0.45], 0, { glow: true, intensity: 2.6 })
  for (let i = 0; i < 3; i++) {
    const x = fx - 1.1 + i * 1.1
    q.box(0.26, 0.42, 0.06, i === 1 ? '#2f5a3a' : '#b3203a', [x, 1.56, fz + 1.04])
    q.box(0.24, 0.15, 0.06, i === 1 ? '#2f5a3a' : '#b3203a', [x + 0.1, 1.33, fz + 1.04])
    q.box(0.3, 0.12, 0.08, '#f4f0e6', [x, 1.8, fz + 1.04])
  }
  for (const s of [-1, 1]) {
    q.cyl(0.05, 0.05, 0.28, COL.cream, [fx + s * 1.6, 2.11, fz + 0.75], 0, 8)
    q.blob(0.045, '#ffd27a', [fx + s * 1.6, 2.31, fz + 0.75], 0, 0, { glow: true, intensity: 3 })
  }
  q.box(0.36, 0.42, 0.18, COL.timber, [fx, 2.18, fz + 0.66])
  q.cyl(0.13, 0.13, 0.02, COL.cream, [fx, 2.22, fz + 0.76], [Math.PI / 2, 0, 0], 12)
  for (let i = 0; i < 15; i++) {
    const t = i / 14, x = fx - 1.8 + t * 3.6, y = 1.86 - Math.sin(t * Math.PI * 3) ** 2 * 0.1
    q.lump([0.13, 0.08, 0.08], i % 2 ? COL.hedge : PAL.moss, [x, y, fz + 1.05], r() * TAU, 2 + (i % 3), 0)
    if (i % 2) q.blob(0.03, ['#ff4a4a', '#ffd24a', '#fff1d0'][i % 3], [x, y - 0.06, fz + 1.12], 0, 0, { glow: true, intensity: 2.4 })
  }
  for (let i = 0; i < 3; i++) q.beam([fx + 1.85 + i * 0.07, 0.06, fz + 0.65], [fx + 1.8 + i * 0.05, 1.0, fz + 0.6], 0.015, PAL.iron, 4)
  q.cyl(0.3, 0.26, 0.36, PAL.woodLt, [fx - 2.0, 0.24, fz + 0.9], 0, 10)
  for (let i = 0; i < 4; i++) q.beam([fx - 2.2 + i * 0.13, 0.3, fz + 0.8], [fx - 2.25 + i * 0.13, 0.55, fz + 1.05], 0.06, PAL.bark, 6)
  cols.push(box(fx, 0.75, fz + 0.5, 1.6, 0.75, 0.5))
  // two armchairs either side of the hearth, a rug, a footstool and the library cat asleep
  armchair(q, [CHAIR.x, 0.06, CHAIR.z], CHAIR.yaw, COL.velvet)
  armchair(q, [-2.5, 0.06, CHAIR.z], -CHAIR.yaw, COL.velvetGn)
  for (const [cx, yaw] of [[CHAIR.x, CHAIR.yaw], [-2.5, -CHAIR.yaw]] as [number, number][]) {
    cols.push(box(cx, 0.34, CHAIR.z, 0.68, 0.34, 0.55, yaw))
    const [bx, bz] = inFrame(cx, CHAIR.z, yaw, 0, -0.4)
    cols.push(box(bx, 0.75, bz, 0.68, 0.75, 0.16, yaw))
  }
  q.box(4.4, 0.02, 3.0, '#7a2a2a', [fx, 0.07, fz + 3.2])
  q.box(4.0, 0.022, 2.6, '#c99a3e', [fx, 0.072, fz + 3.2])
  q.box(3.7, 0.024, 2.3, '#7a2a2a', [fx, 0.074, fz + 3.2])
  q.box(0.6, 0.3, 0.45, COL.velvet, [fx - 0.9, 0.24, fz + 3.6], 0.3)
  q.at([fx + 0.6, 0.08, fz + 2.5], 0.7, () => {
    q.blob([0.24, 0.12, 0.17], '#d9822b', [0, 0.1, 0], 0, 1)
    q.blob([0.1, 0.09, 0.09], '#d9822b', [0.2, 0.12, 0.08], 0, 1)
    for (const s of [-1, 1]) q.cone(0.035, 0.07, '#b86a20', [0.22, 0.21, 0.08 + s * 0.05], 0, 4)
    q.tube([[-0.2, 0.06, 0], [-0.3, 0.05, 0.15], [-0.15, 0.04, 0.26], [0.05, 0.04, 0.24]], [0.035, 0.035, 0.03, 0.025], '#c26f22', { seg: 5, steps: 2 })
  })
  // side table with a reading lamp, a mug and a book
  const st: V3 = [CHAIR.x - 1.15, 0.06, CHAIR.z + 1.05]
  q.cyl(0.3, 0.3, 0.05, COL.timber, [st[0], 0.66, st[2]], 0, 12)
  q.cyl(0.05, 0.05, 0.6, COL.timber, [st[0], 0.36, st[2]], 0, 6)
  q.cyl(0.04, 0.05, 0.4, COL.brass, [st[0] - 0.1, 0.89, st[2] - 0.05], 0, 6)
  q.cyl(0.12, 0.2, 0.2, '#efe2c4', [st[0] - 0.1, 1.15, st[2] - 0.05], 0, 10)
  q.blob(0.07, '#fff0c0', [st[0] - 0.1, 1.06, st[2] - 0.05], 0, 0, { glow: true, intensity: 2.8 })
  q.cyl(0.06, 0.05, 0.12, COL.cream, [st[0] + 0.12, 0.75, st[2] + 0.08], 0, 8)
  openBook(q, [st[0] + 0.05, 0.69, st[2] - 0.12], 0.4, PAL.navy, 0.7)

  // bookcases: under and above the gallery on the back wall, along the sides, low ones under the front windows
  q.at([-8.55, 0, Z0 + 0.25], 0, () => bookcase(q, 3.4, 4.3, 0.5, TALL, 2, 101))
  // the middle of the back wall: a fixed section either side of the secret door, and a lintel section over it (the
  // door leaf itself is built on its own, round its hinge: secretDoorLeaf). Nothing stands behind the leaf but the wall.
  const sx = SECRET.half + SECRET.side / 2
  q.at([-sx, 0, Z0 + 0.25], 0, () => bookcase(q, SECRET.side, 4.3, 0.5, TALL, 2, 102))
  q.at([sx, 0, Z0 + 0.25], 0, () => bookcase(q, SECRET.side, 4.3, 0.5, TALL, 2, 115))
  q.at([0, SECRET.h, Z0 + 0.25], 0, () => bookcase(q, SECRET.half * 2, 4.3 - SECRET.h, 0.5, [0, TALL[4] - SECRET.h], 1, 116))
  q.at([7.55, 0, Z0 + 0.25], 0, () => bookcase(q, 5.3, 4.3, 0.5, TALL, 3, 103))
  q.at([-8.35, 4.6, Z0 + 0.25], 0, () => bookcase(q, 3.9, 3.0, 0.5, [0.02, 0.76, 1.5, 2.24], 2, 104))
  q.at([3.3, 4.6, Z0 + 0.25], 0, () => bookcase(q, 13.9, 3.0, 0.5, [0.02, 0.76, 1.5, 2.24], 7, 105))
  q.at([-X + 0.25, 0, -8.0], Math.PI / 2, () => bookcase(q, 3.6, 4.3, 0.5, TALL, 2, 106))
  q.at([-X + 0.25, 0, -3.5], Math.PI / 2, () => bookcase(q, 1.5, 4.3, 0.5, TALL, 1, 107))
  q.at([-X + 0.25, 0, -12.6], Math.PI / 2, () => bookcase(q, 1.4, 4.3, 0.5, TALL, 1, 112))
  for (const [z, s] of [[-10.8, 108], [-5.2, 109]]) q.at([-X + 0.25, 0, z], Math.PI / 2, () => bookcase(q, 1.6, 1.22, 0.5, [0.1, 0.64], 1, s))
  q.at([X - 0.25, 0, -7.25], -Math.PI / 2, () => bookcase(q, 8.8, 4.3, 0.5, TALL, 6, 110))
  q.at([-6.0, 0, Z1 - 0.25], Math.PI, () => bookcase(q, 4.4, 1.22, 0.5, [0.1, 0.64], 3, 111))
  // the gallery: a deck on brackets with a railing, cut round the chimney breast
  for (const [a, b] of READING_ROOM.GALLERY.runs) {
    q.box(b - a, 0.2, 1.2, COL.timber, [(a + b) / 2, 4.5, Z0 + 0.6])
    q.box(b - a, 0.07, 0.07, COL.timber, [(a + b) / 2, 5.45, Z0 + 1.17])
    q.box(b - a, 0.05, 0.05, COL.timber, [(a + b) / 2, 4.75, Z0 + 1.17])
    for (let x = a + 0.2; x < b - 0.1; x += 0.36) q.box(0.045, 0.85, 0.045, COL.timber, [x, 5.02, Z0 + 1.17])
    for (let x = a + 0.6; x < b; x += 2.4) q.bar([x, 3.75, Z0 + 0.04], [x, 4.4, Z0 + 1.05], 0.1, 0.12, COL.timber)
  }
  // rolling ladders on brass rails
  q.box(0.04, 0.04, 8.8, COL.brass, [X - 0.6, 4.12, -7.25])
  for (const lz of [-9.1, -8.6]) q.bar([X - 1.15, 0.06, lz], [X - 0.6, 4.12, lz], 0.06, 0.06, PAL.wood)
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    q.box(0.05, 0.05, 0.56, PAL.wood, [X - 1.15 + t * 0.55, 0.06 + t * 4.06, -8.85])
  }
  for (const lx of [6.4, 6.9]) q.bar([lx, 0.06, Z0 + 1.35], [lx, 4.4, Z0 + 0.62], 0.06, 0.06, PAL.wood)
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    q.box(0.56, 0.05, 0.05, PAL.wood, [6.65, 0.06 + t * 4.34, Z0 + 1.35 - t * 0.73])
  }
  // the island bookcase (one compartment emptied: the gift's hiding place), a globe and books on top
  q.at([ISLAND.x, 0, ISLAND.z], 0, () => bookcase(q, ISLAND.w, ISLAND.h, ISLAND.d, [0.1, 1.05], 3, 113, [1, 2]))
  bookStack(q, [ISLAND.x - 1.2, 2.04, ISLAND.z + 0.05], 4, 9)
  q.cyl(0.12, 0.16, 0.06, COL.brass, [ISLAND.x + 0.2, 2.07, ISLAND.z], 0, 10)
  q.cyl(0.02, 0.02, 0.16, COL.brass, [ISLAND.x + 0.2, 2.17, ISLAND.z], 0, 6)
  q.blob(0.24, '#3f6e8a', [ISLAND.x + 0.2, 2.47, ISLAND.z], [0.4, 0, 0.3], 1)
  q.torus(0.27, 0.015, Math.PI, COL.brass, [ISLAND.x + 0.2, 2.47, ISLAND.z], [0, Math.PI / 2, 0.4], [3, 12])
  cols.push(box(ISLAND.x, 0.53, ISLAND.z, ISLAND.w / 2, 0.53, ISLAND.d / 2))
  // reading tables with banker's lamps and open books
  for (const [i, [cx, cz, w]] of READING_ROOM.TABLES.entries()) {
    const d = 1.1, seed = i + 1
    q.box(w, 0.07, d, COL.timber, [cx, 0.84, cz])
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.box(0.09, 0.78, 0.09, COL.timber, [cx + sx * (w / 2 - 0.12), 0.45, cz + sz * (d / 2 - 0.1)])
    const n = Math.round(w / 1.05)
    for (let i = 0; i < n; i++) {
      const x = cx - w / 2 + (w * (i + 0.5)) / n
      chair(q, [x + (r() - 0.5) * 0.1, 0.06, cz + d / 2 + 0.38], Math.PI + (r() - 0.5) * 0.3)
      chair(q, [x + (r() - 0.5) * 0.1, 0.06, cz - d / 2 - 0.38], (r() - 0.5) * 0.3)
    }
    for (const sx of [-0.3, 0.3]) bankerLamp(q, [cx + sx * w, 0.875, cz - 0.15])
    openBook(q, [cx - 0.1, 0.875, cz + 0.2], 0.2 * seed, BOOKS[seed * 3])
    bookStack(q, [cx + w * 0.42, 0.875, cz + 0.2], 3, 20 + seed)
    cols.push(box(cx, 0.44, cz, w / 2, 0.44, d / 2))
  }
  // the circulation desk by the door: a brass bell, a lamp, returns waiting to be shelved
  const { x: dx, z: dz } = READING_ROOM.DESK
  q.box(2.8, 1.0, 0.8, COL.timber, [dx, 0.56, dz])
  q.box(2.95, 0.07, 0.95, '#6e4a30', [dx, 1.09, dz])
  for (let i = 0; i < 5; i++) q.box(0.46, 0.7, 0.03, shade(COL.timber, 1.2), [dx - 1.12 + i * 0.56, 0.56, dz + 0.41])
  q.cyl(0.07, 0.09, 0.02, COL.brass, [dx - 0.9, 1.13, dz], 0, 10)
  q.dome(0.08, COL.brass, [dx - 0.9, 1.14, dz], 0, 8)
  bankerLamp(q, [dx + 0.9, 1.125, dz - 0.15], Math.PI)
  bookStack(q, [dx + 0.1, 1.125, dz], 5, 31)
  bookStack(q, [dx - 0.35, 1.125, dz - 0.1], 3, 32)
  cols.push(box(dx, 0.55, dz, 1.45, 0.55, 0.45))
  // the card catalogue and a big globe on a stand
  const cat = READING_ROOM.CATALOGUE, globe = READING_ROOM.GLOBE, tree = READING_ROOM.TREE
  q.box(1.0, 1.3, 0.5, COL.shelf, [cat.x, 0.71, cat.z])
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    q.box(0.2, 0.24, 0.03, '#7a5236', [cat.x - 0.36 + j * 0.24, 0.3 + i * 0.29, cat.z - 0.26])
    q.box(0.06, 0.02, 0.03, COL.brass, [cat.x - 0.36 + j * 0.24, 0.3 + i * 0.29, cat.z - 0.28])
  }
  cols.push(box(cat.x, 0.65, cat.z, 0.5, 0.65, 0.25))
  q.cyl(0.05, 0.3, 0.9, COL.timber, [globe.x, 0.51, globe.z], 0, 8)
  q.blob(0.48, '#3f6e8a', [globe.x, 1.5, globe.z], [0.4, 0.3, 0.2], 1)
  q.torus(0.53, 0.025, Math.PI, COL.brass, [globe.x, 1.5, globe.z], [0, 0.4, 0.4], [3, 16])
  cols.push(cyl(globe.x, 0.9, globe.z, 0.5, 0.9))
  // the Christmas tree by the bay window
  christmasTree(q, [tree.x, 0.06, tree.z], tree.h, 7)
  cols.push(cyl(tree.x, 1.0, tree.z, 0.95, 1.0))
  // iron chandeliers with candles
  for (const [cx, cz] of READING_ROOM.CHANDELIERS) {
    q.at([cx, 5.9, cz], 0, () => {
      q.beam([0, 0.8, 0], [0, H - 5.9, 0], 0.025, PAL.iron, 4)
      q.torus(0.9, 0.04, TAU, PAL.iron, [0, 0, 0], [Math.PI / 2, 0, 0], [4, 20])
      q.torus(0.45, 0.03, TAU, PAL.iron, [0, 0.32, 0], [Math.PI / 2, 0, 0], [4, 14])
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU, x = Math.cos(a) * 0.9, z = Math.sin(a) * 0.9
        q.beam([0, 0.8, 0], [x, 0, z], 0.014, PAL.iron, 3)
        q.cyl(0.035, 0.035, 0.2, COL.cream, [x, 0.12, z], 0, 6)
        q.blob(0.045, '#ffd27a', [x, 0.27, z], 0, 0, { glow: true, intensity: 3 })
      }
    })
  }
  // the shelving runs along the walls are solid, but for the secret door's gap in the back run (its own collider,
  // secretDoorFill, closes the gap while the door can't open)
  const run = (X - SECRET.half) / 2
  cols.push(
    box(-(SECRET.half + run), 1.2, Z0 + 0.25, run, 1.2, 0.25),
    box(SECRET.half + run, 1.2, Z0 + 0.25, run, 1.2, 0.25),
    box(-X + 0.25, 1.2, ZC, 0.25, 1.2, (Z1 - Z0) / 2),
    box(X - 0.25, 1.2, -7.25, 0.25, 1.2, 4.45),
    box(-6.0, 0.62, Z1 - 0.25, 2.2, 0.62, 0.25),
  )
}

// ---------------------------------------------------------------------------------------------------------
// Behind the hall

function backyard(ext: Pack, near: Pack, cols: PCol[]) {
  const z0 = HALL.z0
  ext.at([4, 0, z0], Math.PI, () => {
    ext.box(1.2, 2.5, 0.1, COL.door, [0, 1.25, 0.05])
    for (const y of [0.7, 1.8]) ext.box(1.16, 0.07, 0.03, PAL.iron, [0, y, 0.11])
    for (const s of [-1, 1]) ext.box(0.2, 2.6, 0.18, COL.stoneLt, [s * 0.7, 1.3, 0.07])
    ext.box(1.6, 0.2, 0.2, COL.stoneLt, [0, 2.6, 0.08])
    ext.box(1.9, 0.12, 0.95, roofFn, [0, 2.98, 0.42], [0.35, 0, 0])
    for (const s of [-1, 1]) ext.bar([s * 0.82, 2.35, 0.02], [s * 0.82, 2.9, 0.8], 0.07, 0.07, COL.timber)
    ext.box(1.8, 0.28, 0.9, COL.stoneLt, [0, 0.14, 0.55])
    lantern(ext, [1.0, 2.62, 0.32])
  })
  wreath(near, [-4, 1.65, z0 - 0.16], Math.PI, 0.3)
  // a woodpile under a little lean-to
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 9; i++) {
      const x = 6.9 + i * 0.4 + (row % 2) * 0.2
      if (x > 10.5) continue
      ext.cyl(0.17, 0.17, 1.15, logFn, [x, 0.18 + row * 0.33, z0 - 0.66], [Math.PI / 2, 0, 0], 7)
    }
  }
  ext.box(4.4, 0.12, 1.7, roofFn, [8.7, 1.86, z0 - 0.78], [-0.28, 0, 0])
  for (const x of [6.6, 10.8]) ext.box(0.12, 1.7, 0.12, COL.timber, [x, 0.85, z0 - 1.5])
  cols.push(box(8.7, 0.75, z0 - 0.72, 2.0, 0.75, 0.66))
  // a bench under the back windows, crates and a wheelbarrow of books
  parkBench(ext, [-1.4, 0, z0 - 1.0], Math.PI, cols)
  for (const [cx, cz, a] of [[1.7, z0 - 1.2, 0.2], [2.4, z0 - 2.0, -0.4]] as [number, number, number][]) {
    ext.box(0.7, 0.5, 0.5, PAL.woodLt, [cx, 0.25, cz], a)
    near.at([cx, 0.5, cz], a, () => {
      for (let i = 0; i < 8; i++) near.box(0.07, 0.26, 0.22, BOOKS[(i * 3) % BOOKS.length], [-0.26 + i * 0.075, 0.04, 0], (i % 3) * 0.06, { bare: true })
    })
  }
  ext.at([-9.0, 0, z0 - 2.4], 0.5, () => {
    ext.box(0.8, 0.4, 1.1, PAL.wood, [0, 0.6, 0])
    ext.cyl(0.25, 0.25, 0.08, PAL.iron, [0, 0.25, 0.65], [0, 0, Math.PI / 2], 10)
    for (const s of [-1, 1]) {
      ext.bar([s * 0.3, 0.6, -0.5], [s * 0.35, 0.75, -1.2], 0.05, 0.05, PAL.woodDk)
      ext.bar([s * 0.3, 0.4, -0.4], [s * 0.3, 0.0, -0.45], 0.05, 0.05, PAL.woodDk)
    }
  })
  bookStack(near, [-9.0 + 0.05, 0.82, z0 - 2.4], 5, 41, 1, { bare: true })
}

// ---------------------------------------------------------------------------------------------------------
// The reading garden

function garden(ext: Pack, near: Pack, ice: Pack, cols: PCol[], labels: Label[]) {
  const { x0, x1, z0, z1, cx, cz } = GARDEN
  const hw = 0.9, hh = 1.05
  const runs: [number, number, number, number][] = [
    [x0, z0, cx - 1.5, z0], [cx + 1.5, z0, x1, z0],
    [x0, z1, cx - 1.5, z1], [cx + 1.5, z1, x1, z1],
    [x0, z0, x0, z1],
    [x1, z0, x1, cz - 1.5], [x1, cz + 1.5, x1, z1],
  ]
  for (const [xa, za, xb, zb] of runs) {
    const ax = Math.abs(xb - xa) > Math.abs(zb - za)
    const L = Math.hypot(xb - xa, zb - za) + hw, mx = (xa + xb) / 2, mz = (za + zb) / 2
    ext.box(ax ? L : hw, hh, ax ? hw : L, hedgeFn, [mx, hh / 2, mz])
    cols.push(box(mx, hh / 2, mz, (ax ? L : hw) / 2, hh / 2, (ax ? hw : L) / 2))
  }
  // clipped cones on the corners and balls flanking the openings
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) ext.cone(0.62, 2.1, hedgeFn, [x, hh + 1.0, z], 0, 8)
  for (const [x, z] of [[cx - 1.5, z0], [cx + 1.5, z0], [cx - 1.5, z1], [cx + 1.5, z1], [x1, cz - 1.5], [x1, cz + 1.5]]) ext.blob(0.55, hedgeFn, [x, hh + 0.42, z], 0, 1)
  // the open-book fountain, frozen
  ext.cyl(2.05, 2.15, 0.62, stoneFn(COL.stoneLt, 0.3), [cx, 0.31, cz], Math.PI / 8, 8)
  flatDisc(ice, 1.82, [cx, 0.635, cz], COL.ice)
  flatDisc(ice, 1.1, [cx, 0.645, cz], COL.iceDeep)
  ext.cyl(0.3, 0.4, 1.0, stoneFn(COL.stoneLt, 0.2), [cx, 1.12, cz], 0, 8)
  ext.at([cx, 1.62, cz], 0, () => {
    for (const s of [-1, 1]) ext.box(0.66, 0.1, 0.84, '#d6d0c2', [s * 0.33, 0.06, 0], [0, 0, -s * 0.2])
    ext.box(0.1, 0.12, 0.86, '#a39d92', [0, 0.02, 0])
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) ext.box(0.42, 0.012, 0.03, '#7f7b74', [s * 0.36, 0.13 + 0.0, -0.3 + i * 0.15], [0, 0, -s * 0.2])
  })
  for (let i = 0; i < 10; i++) {
    const s = i < 5 ? -1 : 1, k = i % 5
    near.cone(0.035, 0.18 + (k % 3) * 0.12, '#d4ecf7', [cx + s * 0.68, 1.5 - (k % 3) * 0.05, cz - 0.34 + k * 0.17], [Math.PI, 0, 0], 4, { bare: true })
  }
  cols.push(cyl(cx, 0.4, cz, 2.1, 0.4))
  // four raised beds round the fountain: clipped cones, holly and snowberry, winter roses
  const r = rand(301)
  const beds: [number, number][] = [[cx - 5.5, cz - 4.5], [cx + 5.5, cz - 4.5], [cx - 5.5, cz + 4.5], [cx + 5.5, cz + 4.5]]
  beds.forEach(([bx, bz], i) => {
    const w = 6.0, d = 3.4
    for (const s of [-1, 1]) {
      ext.box(w + 0.24, 0.4, 0.24, COL.stoneLt, [bx, 0.2, bz + (s * d) / 2])
      ext.box(0.24, 0.4, d, COL.stoneLt, [bx + (s * w) / 2, 0.2, bz])
    }
    ext.box(w, 0.32, d, '#4a3a2c', [bx, 0.16, bz])
    ext.cyl(0.07, 0.09, 0.5, PAL.barkDk, [bx, 0.55, bz], 0, 5)
    ext.cone(0.62, 2.0, hedgeFn, [bx, 1.75, bz], 0, 8)
    near.stamp(holly(300 + i), [bx - 1.9, 0.3, bz], r() * TAU, 0.75)
    near.stamp(snowberry(310 + i), [bx + 1.9, 0.3, bz], r() * TAU, 0.7)
    for (let k = 0; k < 4; k++) {
      const x = bx + (k < 2 ? -1 : 1) * (0.9 + r() * 0.3), z = bz + (k % 2 ? -1 : 1) * 1.0
      near.lump([0.32, 0.2, 0.3], COL.hedge, [x, 0.42, z], r() * TAU, 4 + k, 0)
      for (let j = 0; j < 3; j++) near.blob(0.07, j % 2 ? '#f4f0f4' : '#c8303a', [x + (r() - 0.5) * 0.4, 0.6, z + (r() - 0.5) * 0.35], 0, 0)
    }
    cols.push(box(bx, 0.2, bz, w / 2 + 0.12, 0.2, d / 2 + 0.12))
  })
  // benches round the fountain, facing it
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    const bx = cx + Math.cos(a) * 3.1, bz = cz + Math.sin(a) * 3.1
    parkBench(ext, [bx, 0, bz], yawTo(bx, bz, cx, cz), cols)
  }
  // a rose arch over the east gate, with the garden's name
  ext.at([x1, 0, cz], Math.PI / 2, () => {
    for (const s of [-1, 1]) for (const zz of [-0.3, 0.3]) ext.box(0.14, 2.6, 0.14, COL.cream, [s * 1.5, 1.3, zz])
    for (const zz of [-0.3, 0.3]) ext.torus(1.5, 0.07, Math.PI, COL.cream, [0, 2.6, zz], 0, [4, 12])
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI
      ext.box(0.08, 0.08, 0.75, COL.cream, [Math.cos(a) * 1.5, 2.6 + Math.sin(a) * 1.5, 0], [0, 0, a])
    }
    for (const s of [-1, 1]) ext.beam([s * 0.75, 3.9, 0], [s * 0.75, 3.62, 0], 0.012, PAL.iron, 3)
    ext.box(1.9, 0.48, 0.06, PAL.woodLt, [0, 3.38, 0])
    ext.box(2.0, 0.06, 0.09, PAL.woodDk, [0, 3.63, 0])
  })
  near.at([x1, 0, cz], Math.PI / 2, () => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 25) * Math.PI
      const R = 1.5 + (r() - 0.5) * 0.12
      near.lump([0.24, 0.18, 0.3], i % 3 ? COL.hedge : PAL.moss, [Math.cos(a) * R, 2.6 + Math.sin(a) * R, (r() - 0.5) * 0.4], r() * TAU, 2 + (i % 4), 0)
      if (i % 3 === 0) near.blob(0.07, '#c8303a', [Math.cos(a) * R, 2.5 + Math.sin(a) * R, 0.3], 0, 0)
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) near.lump([0.22, 0.2, 0.26], COL.hedge, [s * 1.5 + (r() - 0.5) * 0.15, 0.4 + i * 0.4, (r() - 0.5) * 0.3], r() * TAU, 3 + i, 0)
  })
  labels.push({ text: 'Reading Garden', pos: [x1 + 0.04, 3.38, cz], yaw: Math.PI / 2, size: 0.21, color: '#3a2414', font: 'display' })
  // lamps at the gates
  for (const s of [-1, 1]) {
    globeLamp(ext, [x1 + 1.1, 0, cz + s * 2.1], cols)
    globeLamp(ext, [cx + s * 2.1, 0, z1 + 1.0], cols)
  }
}

// ---------------------------------------------------------------------------------------------------------
// The gazebo

function gazebo(ext: Pack, near: Pack, cols: PCol[]) {
  const { x: gx, z: gz, R } = GAZ
  const pr = R - 0.3
  const post = (k: number) => {
    const a = Math.PI / 8 + (k * Math.PI) / 4
    return [Math.sin(a) * pr, Math.cos(a) * pr] as [number, number]
  }
  ext.at([gx, 0, gz], 0, () => {
    ext.cyl(R, R + 0.1, 0.36, stoneFn(COL.stoneLt, 0.3), [0, 0.18, 0], Math.PI / 8, 8)
    ext.cyl(R - 0.25, R - 0.25, 0.03, PAL.woodLt, [0, 0.375, 0], Math.PI / 8, 8, { bare: true })
    ext.box(0.7, 0.18, 1.8, COL.stoneLt, [-R - 0.1, 0.09, 0])
    for (let k = 0; k < 8; k++) {
      const [px, pz] = post(k)
      ext.box(0.18, 2.9, 0.18, COL.cream, [px, 0.36 + 1.45, pz])
      ext.box(0.3, 0.12, 0.3, COL.cream, [px, 3.2, pz])
    }
    // railings on every side but the entrance (the side facing the path, toward -x)
    for (let k = 0; k < 8; k++) {
      const [ax, az] = post(k), [bx, bz] = post((k + 1) % 8)
      const mxx = (ax + bx) / 2
      if (mxx < -2.5) continue
      for (const y of [0.55, 1.28]) ext.bar([ax, y, az], [bx, y, bz], 0.08, 0.08, COL.cream)
      for (let i = 1; i <= 4; i++) {
        const t = i / 5
        ext.box(0.05, 0.7, 0.05, COL.cream, [ax + (bx - ax) * t, 0.92, az + (bz - az) * t])
      }
      // built-in benches on the far sides
      if (mxx > 0.5) {
        const nx = (ax + bx) / 2, nz = (az + bz) / 2, ln = Math.hypot(nx, nz)
        ext.at([nx - (nx / ln) * 0.35, 0.36, nz - (nz / ln) * 0.35], Math.atan2(nx, nz), () => ext.box(2.2, 0.08, 0.5, PAL.woodLt, [0, 0.45, 0], 0, { bare: true }))
      }
    }
    // the roof: a fascia ring, a snowy cone, a little cupola and a brass finial
    ext.cyl(R + 0.35, R + 0.35, 0.26, COL.cream, [0, 3.38, 0], Math.PI / 8, 8)
    ext.cone(R + 0.75, 2.9, gazRoofFn, [0, 3.5 + 1.45, 0], Math.PI / 8, 8, { bare: true })
    ext.cone((R + 0.75) * 0.58, 2.9 * 0.58, COL.snowball, [0, 3.5 + 2.9 - 2.9 * 0.29 + 0.05, 0], Math.PI / 8, 8)
    // cream ribs down the roof's hips, below the snow
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + (k * Math.PI) / 4, R0 = R + 0.75
      ext.bar([Math.sin(a) * R0, 3.53, Math.cos(a) * R0], [Math.sin(a) * R0 * 0.6, 3.5 + 2.9 * 0.4 + 0.03, Math.cos(a) * R0 * 0.6], 0.1, 0.07, COL.cream, { bare: true })
    }
    ext.cyl(0.45, 0.45, 0.5, COL.cream, [0, 6.2, 0], Math.PI / 8, 8)
    ext.cone(0.68, 0.7, gazRoofFn, [0, 6.8, 0], Math.PI / 8, 8, { bare: true })
    ext.blob(0.13, COL.brass, [0, 7.22, 0], 0, 1)
    ext.cone(0.04, 0.5, COL.brass, [0, 7.5, 0], 0, 5)
    // a table with tea and books, a lantern hung from the roof
    ext.cyl(0.62, 0.62, 0.05, PAL.wood, [0, 1.13, 0], 0, 14, { bare: true })
    ext.cyl(0.06, 0.2, 0.75, PAL.woodDk, [0, 0.74, 0], 0, 8, { bare: true })
    ext.beam([0, 3.5, 0], [0, 2.75, 0], 0.012, PAL.iron, 4)
    lantern(ext, [0, 2.75, 0], 1.3)
  })
  near.at([gx, 0, gz], 0, () => {
    near.cyl(0.11, 0.09, 0.16, '#efe6d6', [0.15, 1.24, 0.1], 0, 10)
    near.blob(0.04, '#efe6d6', [0.15, 1.33, 0.1], 0, 0)
    near.box(0.09, 0.03, 0.03, '#efe6d6', [0.28, 1.27, 0.1])
    for (const [x, z] of [[-0.25, 0.1], [0.1, -0.3]]) near.cyl(0.05, 0.04, 0.08, '#efe6d6', [x, 1.2, z], 0, 8)
    openBook(near, [-0.15, 1.155, -0.2], 0.6, PAL.forest, 0.8, { bare: true })
    bookStack(near, [0.3, 1.155, -0.15], 3, 51, 0.8, { bare: true })
    // fairy lights along the eaves, and swags of greenery between the posts
    const cols4 = ['#ff4a4a', '#ffd24a', '#6fe8cf', '#fff1d0']
    for (let k = 0; k < 8; k++) {
      const a0 = Math.PI / 8 + (k * Math.PI) / 4, a1 = a0 + Math.PI / 4
      for (let i = 0; i < 7; i++) {
        const t = (i + 0.5) / 7
        const ax = Math.sin(a0) * (R + 0.4), az = Math.cos(a0) * (R + 0.4), bx = Math.sin(a1) * (R + 0.4), bz = Math.cos(a1) * (R + 0.4)
        near.blob(0.06, cols4[(i + k) % 4], [ax + (bx - ax) * t, 3.18 - Math.sin(t * Math.PI) * 0.2, az + (bz - az) * t], 0, 0, { glow: true, intensity: 2.6 })
      }
      const [px, pz] = post(k), [qx, qz] = post((k + 1) % 8)
      for (let i = 1; i < 6; i++) {
        const t = i / 6
        near.lump([0.14, 0.1, 0.1], COL.hedge, [px + (qx - px) * t, 3.0 - Math.sin(t * Math.PI) * 0.32, pz + (qz - pz) * t], k + i, 2 + (i % 3), 0)
      }
    }
  })
  cols.push(cyl(gx, 0.18, gz, R + 0.05, 0.18), cyl(gx, 0.36 + 0.55, gz, 0.66, 0.55))
  for (let k = 0; k < 8; k++) {
    const [ax, az] = post(k), [bx, bz] = post((k + 1) % 8)
    const mx = (ax + bx) / 2, mz = (az + bz) / 2
    if (mx < -2.5) continue
    cols.push(box(gx + mx, 0.36 + 0.65, gz + mz, Math.hypot(bx - ax, bz - az) / 2, 0.65, 0.07, Math.atan2(mx, mz)))
  }
}

// ---------------------------------------------------------------------------------------------------------
// The frozen pond and its bridge

function pond(ext: Pack, near: Pack, ice: Pack, cols: PCol[]) {
  const ctrl: [number, number][] = [[-26.5, 27.6], [-18, 29.8], [-9, 28.3], [0, 26.5], [9, 25.4], [18, 27.0], [26.5, 25.6]]
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
  const N = 96
  const pts: [number, number][] = [], ws: number[] = [], nrm: [number, number][] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const p = curve.getPoint(t), tg = curve.getTangent(t)
    const e = Math.max(0, Math.abs(2 * t - 1) - 0.4) / 0.6
    ws.push(3.2 + 5.0 * e * e * (3 - 2 * e) + 0.45 * Math.sin(t * 23) * (0.25 + e))
    pts.push([p.x, p.z])
    nrm.push([-tg.z, tg.x])
  }
  ice.add(ribbon(pts, ws, 0.035), COL.ice)
  ice.add(ribbon(pts, ws.map((w) => w * 0.58), 0.05), COL.iceDeep)
  for (const i of [0, N]) {
    flatDisc(ice, ws[i] / 2, [pts[i][0], 0.035, pts[i][1]], COL.ice)
    flatDisc(ice, ws[i] * 0.29, [pts[i][0], 0.05, pts[i][1]], COL.iceDeep)
  }
  // a few drifts of snow on the ice
  const r = rand(41)
  for (let i = 4; i < N; i += 13) {
    const [x, z] = pts[i]
    if (Math.abs(x) < 3) continue
    near.dome([0.9 + r() * 0.8, 0.07, 0.5 + r() * 0.4], COL.snowball, [x + (r() - 0.5) * 1.2, 0.04, z + (r() - 0.5) * 0.8], r() * TAU, 8, { bare: true })
  }
  // stones round the banks, reeds in the pools
  for (let i = 0; i <= N; i += 2) {
    for (const s of [-1, 1]) {
      if (r() < 0.42) continue
      const [x0, z0] = pts[i], [nx, nz] = nrm[i]
      const x = x0 + s * nx * (ws[i] / 2 + 0.05 + r() * 0.25), z = z0 + s * nz * (ws[i] / 2 + 0.05 + r() * 0.25)
      if (Math.abs(x) < 2.4) continue
      const sz = 0.16 + r() * r() * 0.55
      ext.lump([sz * (1.1 + r() * 0.5), sz * 0.62, sz], stoneFn(COL.stone, 0.4), [x, sz * 0.12, z], r() * TAU, 7 + (i % 4), 0, 0.2)
    }
  }
  for (const i of [3, 10, 20, 78, 88, 94]) {
    const [x0, z0] = pts[i], [nx, nz] = nrm[i]
    const s = i % 2 ? 1 : -1
    const bx = x0 + s * nx * (ws[i] / 2 - 0.3), bz = z0 + s * nz * (ws[i] / 2 - 0.3)
    for (let k = 0; k < 7; k++) {
      const x = bx + (r() - 0.5) * 0.9, z = bz + (r() - 0.5) * 0.9, h = 0.6 + r() * 0.6
      near.beam([x, 0, z], [x + (r() - 0.5) * 0.15, h, z + (r() - 0.5) * 0.15], 0.015, '#a8946a', 3, { bare: true })
      if (k % 2 === 0) near.cyl(0.04, 0.04, 0.18, '#5a3a24', [x, h - 0.12, z], 0, 5, { bare: true })
    }
  }
  // the arched stone bridge on the path
  const { z: bz, half: bh, w: bw, rise } = BRIDGE
  const top = (u: number) => 0.06 + rise * (1 - (Math.max(-bh, Math.min(bh, u)) / bh) ** 2)
  const prof: [number, number][] = []
  for (let i = 0; i <= 14; i++) {
    const u = -bh + (2 * bh * i) / 14
    prof.push([u, top(u)])
  }
  prof.push([bh, 0])
  const oa = 1.55, oh = 0.78
  for (let i = 0; i <= 12; i++) {
    const u = oa - (2 * oa * i) / 12
    prof.push([u, oh * Math.sqrt(Math.max(0, 1 - (u / oa) ** 2))])
  }
  prof.push([-bh, 0])
  ext.add(prismXY(prof, bw * 2), stoneFn(COL.stoneLt, 0.35), {}, compose([0, 0, bz], Math.PI / 2))
  const par: [number, number][] = []
  const PN = 14
  for (let i = 0; i <= PN; i++) {
    const u = -bh - 0.1 + ((2 * bh + 0.2) * i) / PN
    par.push([u, top(u) + 0.62])
  }
  for (let i = PN; i >= 0; i--) {
    const u = -bh - 0.1 + ((2 * bh + 0.2) * i) / PN
    par.push([u, top(u) - 0.04])
  }
  for (const s of [-1, 1]) ext.add(prismXY(par, 0.3), stoneFn(COL.stone, 0.4), {}, compose([s * (bw - 0.15), 0, bz], Math.PI / 2))
  // voussoirs round the arch on both faces
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI
      ext.box(0.08, 0.3, 0.2, COL.stoneDk, [s * (bw + 0.02), Math.sin(a) * (oh + 0.12), bz + Math.cos(a) * (oa + 0.12)], [a - Math.PI / 2, 0, 0])
    }
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const px = s * (bw - 0.15), pz = bz + e * (bh + 0.1)
    ext.box(0.5, 1.25, 0.5, stoneFn(COL.stone, 0.4), [px, 0.62, pz])
    ext.box(0.6, 0.12, 0.6, COL.stoneLt, [px, 1.3, pz])
    ext.box(0.24, 0.3, 0.24, PAL.amber, [px, 1.52, pz], 0, { glow: true, intensity: AMBER_I })
    ext.cone(0.24, 0.22, PAL.iron, [px, 1.78, pz], Math.PI / 4, 4)
    ext.box(0.3, 0.04, 0.3, PAL.iron, [px, 1.37, pz])
    cols.push(box(px, 0.9, pz, 0.25, 0.9, 0.25))
  }
  const u1 = 1.3, y1 = top(u1), th = 0.5
  for (const s of [-1, 1]) {
    const za = bz + s * bh, zb = bz + s * u1, ya = top(bh)
    const len = Math.hypot(zb - za, y1 - ya), ang = Math.atan2(y1 - ya, Math.abs(zb - za))
    const mz = (za + zb) / 2, my = (ya + y1) / 2
    cols.push(box(0, my - th * Math.cos(ang), mz - s * th * Math.sin(ang), bw - 0.3, th, len / 2 + 0.05, 0, s * ang))
  }
  cols.push(box(0, (y1 + 0.04) / 2, bz, bw - 0.3, (y1 + 0.04) / 2, u1))
  for (const s of [-1, 1]) cols.push(box(s * (bw - 0.15), 0.95, bz, 0.15, 0.95, bh))
}

// ---------------------------------------------------------------------------------------------------------
// Paths

function paths(ground: Pack, near: Pack) {
  const { packed, gravel } = COL
  ground.add(ribbon([[0, 1.9], [0, BRIDGE.z - BRIDGE.half + 0.05]], 3.6, 0.03, 0.06, 1), packed)
  ground.add(ribbon([[0, BRIDGE.z + BRIDGE.half - 0.05], [0, 45.5]], 3.6, 0.03, 0.06, 2), packed)
  ground.add(fan(0, 1.7, 7.2, 0, Math.PI, 26, 0.05), '#cbc3b8')
  ground.add(ribbon([[1.6, 13], [GAZ.x - GAZ.R - 0.6, 13]], 2.0, 0.04, 0.14, 3), gravel)
  ground.add(ribbon([[-1.6, GARDEN.cz], [GARDEN.x1 + 0.5, GARDEN.cz]], 2.0, 0.04, 0.12, 4), gravel)
  ground.add(ribbon([[-5.2, 5.6], [-12.4, 3.6], [-20, 4.0], [-20, 4.8]], 1.7, 0.04, 0.16, 5), gravel)
  ground.add(ribbon([[5.0, 5.4], [15.6, -2.4]], 2.0, 0.04, 0.14, 6), gravel)
  ground.add(ribbon([[19.8, -2.2], [23.2, -6], [23.4, -16], [27.6, -24], [33, -30]], 1.8, 0.04, 0.16, 7), gravel)
  ground.add(ribbon([[-17.6, 3.7], [-19.2, -6], [-20.6, -17], [-26.4, -24.5], [-32.5, -30.5]], 1.8, 0.04, 0.16, 8), gravel)
  ground.add(ribbon([[4, -14.8], [4.2, -20], [1.6, -30], [0, -45.5]], 1.8, 0.04, 0.16, 9), gravel)
  ground.add(ribbon([[23.3, -9], [28.2, -8.6]], 1.5, 0.045, 0.12, 10), gravel)
  ground.add(ribbon([[GARDEN.cx, GARDEN.z0 - 0.4], [GARDEN.cx, GARDEN.z1 + 0.6]], 2.0, 0.05), '#cdbfae')
  ground.add(ribbon([[GARDEN.x0 + 0.4, GARDEN.cz], [GARDEN.x1, GARDEN.cz]], 2.0, 0.05), '#cdbfae')
  ground.add(fan(GARDEN.cx, GARDEN.cz, 3.7, 0, TAU, 28, 0.06), '#c9bba9')
  ground.add(fan(STORY.x, STORY.z, 5.4, 0, TAU, 28, 0.04, 0.06, 2), '#cfc4b7')
  // worn flagstones along the main path and in rings over the forecourt
  const r = rand(17)
  const tones = ['#c2baae', '#b4aca0', '#cbc4b8', '#aaa296', '#bdb4a7', '#d2cbc0']
  const stone = (x: number, z: number, s: number) =>
    near.at([x, 0.045, z], r() * TAU, () => near.cyl(s, s * 1.04, 0.07, tones[Math.floor(r() * tones.length)], [0, 0, 0], 0, 6, { bare: true }), [1 + r() * 0.4, 1, 1 - r() * 0.15])
  for (let z = 2.5; z < 44.6; z += 0.74) {
    if (z > BRIDGE.z - BRIDGE.half - 0.3 && z < BRIDGE.z + BRIDGE.half + 0.3) continue
    const off = (r() - 0.5) * 0.4
    for (let i = 0; i < 3; i++) if (r() < 0.82) stone(-1.05 + i * 1.05 + off + (r() - 0.5) * 0.22, z + (r() - 0.5) * 0.2, 0.2 + r() * 0.09)
  }
  for (let rr = 1.2; rr < 7.0; rr += 0.85) {
    const n = Math.round((Math.PI * rr) / 0.85)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI, x = Math.cos(a) * rr, z = 1.7 + Math.sin(a) * rr
      if (z < 2.25 || Math.abs(x) < 1.9 || r() < 0.25) continue
      stone(x, z, 0.21 + r() * 0.07)
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// The front lawn: lamps, benches, the sign, the snowman, the book-return box, the cart, the trees

function lawn(ext: Pack, near: Pack, cols: PCol[], labels: Label[]) {
  const post = lanternPost()
  for (const z of [8, 18.5, 33.5, 40]) {
    for (const s of [-1, 1]) {
      ext.stamp(post, [s * 2.6, 0, z], s < 0 ? 0 : Math.PI)
      cols.push(cyl(s * 2.6, 1.5, z, 0.16, 1.5))
    }
  }
  parkBench(ext, [-6.8, 0, 31.8], Math.PI, cols)
  parkBench(ext, [7.4, 0, 30.6], Math.PI + 0.15, cols)
  // the name sign by the path, turned to greet whoever arrives
  const sy = 0.28
  ext.at([-4.4, 0, 39.4], sy, () => {
    for (const s of [-1, 1]) ext.cyl(0.11, 0.13, 2.7, PAL.woodDk, [s * 1.9, 1.35, 0], 0, 6)
    ext.box(4.0, 1.0, 0.16, PAL.wood, [0, 2.0, 0])
    ext.box(4.15, 0.08, 0.2, PAL.woodDk, [0, 1.48, 0])
    ext.box(4.4, 0.1, 0.62, roofFn, [0, 2.78, 0.04], [0.15, 0, 0])
    // an open book on the roof ridge: leather covers, cream pages hinged in a shallow V at the spine, lines of text
    ext.at([0, 3.14, 0], 0, () => {
      for (const s of [-1, 1])
        ext.at([s * 0.025, 0, 0], [0, -s * 0.3, 0], () => {
          ext.box(0.72, 0.52, 0.035, PAL.maroon, [s * 0.36, 0, -0.035])
          ext.box(0.66, 0.46, 0.05, PAL.parchment, [s * 0.345, 0, 0])
          ext.box(0.03, 0.46, 0.052, '#d8c8a4', [s * 0.66, 0, 0])
          for (let k = 0; k < 6; k++) ext.box(k === 0 ? 0.3 : 0.46, 0.02, 0.012, '#6b5a48', [s * 0.35, 0.16 - k * 0.064, 0.03])
        })
      ext.cyl(0.045, 0.045, 0.52, PAL.maroon, [0, 0, -0.045], 0, 6)
    })
    ext.beam([1.9, 2.55, 0.1], [2.35, 2.55, 0.1], 0.025, PAL.iron, 4)
    lantern(ext, [2.35, 2.52, 0.1])
  })
  const [lx, lz] = inFrame(-4.4, 39.4, sy, 0, 0.09)
  labels.push({ text: 'Cozy Library', pos: [lx, 2.02, lz], yaw: sy, size: 0.44, color: '#fff4dc', font: 'display' })
  const [cx2, cz2] = inFrame(-4.4, 39.4, sy, 0, 0)
  cols.push(box(cx2, 1.35, cz2, 2.0, 1.35, 0.16, sy))
  // the book-return box beside the path, its slot toward the path
  ext.at([RETURN.x, 0, RETURN.z], -Math.PI / 2, () => {
    ext.box(0.92, 0.12, 0.84, PAL.iron, [0, 0.06, 0])
    ext.box(0.8, 1.0, 0.7, COL.postBlue, [0, 0.62, 0])
    ext.cyl(0.4, 0.4, 0.7, COL.postBlue, [0, 1.12, 0], [Math.PI / 2, 0, 0], 14)
    ext.box(0.5, 0.06, 0.04, COL.soot, [0, 0.98, 0.36])
    ext.box(0.56, 0.12, 0.06, COL.brass, [0, 1.07, 0.37])
    ext.box(0.64, 0.3, 0.02, PAL.parchment, [0, 0.7, 0.36])
  })
  labels.push({ text: 'BOOK RETURN', pos: [RETURN.x - 0.385, 0.7, RETURN.z], yaw: -Math.PI / 2, size: 0.075, color: '#2a2a33', font: 'body' })
  cols.push(box(RETURN.x, 0.75, RETURN.z, 0.36, 0.75, 0.46))
  // the book cart parked by the arcade
  const cy = 0.45
  ext.at([13.7, 0, -1.3], cy, () => {
    for (const y of [0.42, 0.95]) ext.box(1.5, 0.05, 0.6, PAL.wood, [0, y, 0])
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ext.box(0.05, 1.0, 0.05, PAL.woodDk, [x * 0.72, 0.6, z * 0.27])
    for (const s of [-1, 1]) ext.bar([-0.72, 1.05, s * 0.27], [-0.95, 1.12, s * 0.27], 0.04, 0.04, PAL.woodDk)
    ext.beam([-0.95, 1.12, -0.3], [-0.95, 1.12, 0.3], 0.03, PAL.iron, 6)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ext.cyl(0.15, 0.15, 0.05, PAL.iron, [x * 0.6, 0.15, z * 0.33], [Math.PI / 2, 0, 0], 10)
  })
  near.at([13.7, 0, -1.3], cy, () => {
    const rr = rand(61)
    for (const y of [0.445, 0.975]) {
      let x = -0.68
      while (x < 0.6) {
        const t = 0.05 + rr() * 0.05
        near.box(t, 0.22 + rr() * 0.1, 0.24, BOOKS[Math.floor(rr() * BOOKS.length)], [x + t / 2, y + 0.13, 0], 0, { bare: true })
        x += t + 0.01
      }
    }
    openBook(near, [0.3, 1.25, 0.05], 0.4, PAL.maroon, 0.8, { bare: true })
  })
  cols.push(box(13.7, 0.6, -1.3, 0.85, 0.6, 0.35, cy))
  // the Christmas tree on the forecourt lawn
  christmasTree(ext, [-6.5, 0, 8.8], 7.2, 3)
  cols.push(cyl(-6.5, 1.5, 8.8, 1.3, 1.5))
  // little lit firs at the pad's edge either side of the path
  for (const s of [-1, 1]) {
    christmasTree(ext, [s * 4.8, 0, 43.2], 4.2, 11 + s)
    cols.push(cyl(s * 4.8, 1.2, 43.2, 0.8, 1.2))
  }
  // a snowman reading a book
  const sm: V3 = [-9.6, 0, 35.2], syaw = 1.15
  ext.at(sm, syaw, () => {
    ext.blob([0.78, 0.7, 0.78], COL.snowball, [0, 0.62, 0], 0, 2)
    ext.blob(0.56, COL.snowball, [0, 1.62, 0], 0, 2)
    ext.blob(0.4, COL.snowball, [0, 2.42, 0], 0, 2)
  })
  near.at(sm, syaw, () => {
    for (const s of [-1, 1]) near.blob(0.045, '#151515', [s * 0.13, 2.52, 0.35], 0, 0, { bare: true })
    near.cone(0.06, 0.32, '#e8792a', [0, 2.42, 0.52], [Math.PI / 2, 0, 0], 6, { bare: true })
    for (const y of [1.45, 1.7, 1.95]) near.blob(0.05, '#151515', [0, y, 0.54], 0, 0, { bare: true })
    near.torus(0.42, 0.09, TAU, '#c8303a', [0, 2.1, 0], [Math.PI / 2, 0, 0], [6, 14], { bare: true })
    near.box(0.16, 0.5, 0.06, '#c8303a', [0.22, 1.85, 0.38], [0.1, 0, 0.15], { bare: true })
    near.cyl(0.36, 0.36, 0.04, '#1c1c22', [0, 2.76, 0], 0, 12, { bare: true })
    near.cyl(0.24, 0.24, 0.4, '#1c1c22', [0, 2.98, 0], 0, 12, { bare: true })
    near.cyl(0.245, 0.245, 0.07, '#8e2b2b', [0, 2.82, 0], 0, 12, { bare: true })
    for (const s of [-1, 1]) near.beam([s * 0.5, 1.78, 0.05], [s * 0.24, 1.52, 0.62], 0.03, '#4a3324', 4, { bare: true })
    near.at([0, 1.5, 0.66], [-0.58, 0, 0], () => {
      near.box(0.5, 0.02, 0.34, PAL.navy, [0, 0, 0], 0, { bare: true })
      near.box(0.23, 0.04, 0.32, PAL.parchment, [-0.12, 0.03, 0], [0, 0, 0.08], { bare: true })
      near.box(0.23, 0.04, 0.32, PAL.parchment, [0.12, 0.03, 0], [0, 0, -0.08], { bare: true })
    })
  })
  cols.push(cyl(sm[0], 1.1, sm[2], 0.75, 1.1))
  robin(near, [sm[0], 3.18, sm[2]], syaw + 0.6)
  // a sled left by the snowman
  ext.at([-11.7, 0, 33.2], 0.55, () => {
    for (const s of [-1, 1]) {
      ext.tube([[s * 0.24, 0.035, -0.6], [s * 0.24, 0.035, 0.42], [s * 0.24, 0.1, 0.6], [s * 0.24, 0.27, 0.6]], [0.022, 0.022, 0.022, 0.02], PAL.iron, { seg: 4, steps: 3 })
      for (const zz of [-0.4, 0.02, 0.38]) ext.box(0.045, 0.13, 0.045, '#7a2a24', [s * 0.24, 0.11, zz])
    }
    for (let i = 0; i < 5; i++) ext.box(0.6, 0.035, 0.17, '#b3322e', [0, 0.19, -0.46 + i * 0.2], 0, { bare: true })
    ext.beam([-0.24, 0.27, 0.6], [0.24, 0.27, 0.6], 0.02, PAL.iron, 4)
  })
  // a bird feeder by the garden path, with robins at breakfast
  const bf: V3 = [-5.4, 0, 17.6]
  ext.at(bf, 0.3, () => {
    ext.cyl(0.05, 0.06, 1.62, PAL.woodDk, [0, 0.81, 0], 0, 6)
    ext.box(0.62, 0.05, 0.5, PAL.wood, [0, 1.62, 0], 0, { bare: true })
    for (const s of [-1, 1]) ext.box(0.62, 0.035, 0.05, PAL.woodDk, [0, 1.66, s * 0.24], 0, { bare: true })
    for (const s of [-1, 1]) ext.box(0.05, 0.36, 0.05, PAL.woodDk, [s * 0.27, 1.82, 0], 0, { bare: true })
    for (const s of [-1, 1]) ext.box(0.78, 0.05, 0.42, roofFn, [0, 2.08, s * 0.17], [s * 0.62, 0, 0])
  })
  near.at(bf, 0.3, () => {
    for (let i = 0; i < 7; i++) near.box(0.05, 0.03, 0.05, i % 2 ? '#c9a23a' : '#8a5a3a', [-0.2 + i * 0.065, 1.66, (i % 3 - 1) * 0.1], i, { bare: true })
    robin(near, [-0.2, 1.645, 0.08], 0.9)
    robin(near, [0.22, 1.645, -0.05], -1.6)
  })
  cols.push(cyl(bf[0], 0.8, bf[2], 0.1, 0.8))
  robin(near, [GARDEN.x1 - 0.1, 1.05, GARDEN.z0 + 2.6], 2.1)
  robin(near, [GARDEN.cx - 4.2, 1.05, GARDEN.z1 + 0.1], -0.4)
  robin(near, [GARDEN.cx + 1.86, 0.62, GARDEN.cz + 0.3], 1.4)
}

// ---------------------------------------------------------------------------------------------------------
// The story circle

function storyCircle(ext: Pack, near: Pack, cols: PCol[]) {
  const { x: sx, z: sz } = STORY
  const r = rand(61)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU
    ext.lump([0.3, 0.22, 0.26], stoneFn(COL.stone, 0.2), [sx + Math.cos(a) * 0.98, 0.12, sz + Math.sin(a) * 0.98], a, 3 + (i % 3), 0, 0.2)
  }
  near.cyl(0.85, 0.85, 0.04, '#2a2422', [sx, 0.03, sz], 0, 12, { bare: true })
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU, d = r() * 0.5
    near.blob(0.12 + r() * 0.1, i % 2 ? '#ff6a2a' : '#ff9a3a', [sx + Math.cos(a) * d, 0.08, sz + Math.sin(a) * d], 0, 0, { glow: true, intensity: 2.4 })
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4
    near.beam([sx + Math.cos(a) * 0.72, 0.08, sz + Math.sin(a) * 0.72], [sx - Math.cos(a) * 0.12, 0.42, sz - Math.sin(a) * 0.12], 0.07, PAL.bark, 6)
  }
  cols.push(cyl(sx, 0.25, sz, 1.15, 0.25))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.35
    const x = sx + Math.cos(a) * 3.5, z = sz + Math.sin(a) * 3.5
    if (i === 0) {
      // the storyteller's chair, with its back to the library
      const yaw = yawTo(x, z, sx, sz)
      ext.at([x, 0, z], yaw, () => {
        const wd = '#6a4128'
        for (const [lx, lz] of [[-0.38, -0.3], [0.38, -0.3], [-0.38, 0.32], [0.38, 0.32]]) ext.box(0.1, 0.46, 0.1, wd, [lx, 0.23, lz])
        ext.box(0.92, 0.1, 0.8, wd, [0, 0.5, 0])
        ext.box(0.78, 0.12, 0.7, COL.velvet, [0, 0.61, 0.03], 0, { bare: true })
        ext.box(0.92, 1.45, 0.12, wd, [0, 1.25, -0.36])
        ext.add(prismXY(Array.from({ length: 11 }, (_v, i): [number, number] => [Math.cos((i / 10) * Math.PI) * 0.46, Math.sin((i / 10) * Math.PI) * 0.36]), 0.12), wd, {}, compose([0, 1.97, -0.36]))
        ext.box(0.6, 1.0, 0.05, COL.velvet, [0, 1.25, -0.29], 0, { bare: true })
        ext.blob(0.09, COL.brass, [0, 2.36, -0.36], 0, 0)
        for (const s of [-1, 1]) {
          ext.box(0.1, 0.3, 0.7, wd, [s * 0.43, 0.7, 0.02])
          ext.box(0.13, 0.06, 0.8, wd, [s * 0.43, 0.87, 0.03])
          ext.blob(0.07, COL.brass, [s * 0.46, 1.98, -0.36], 0, 0)
        }
      })
      bookStack(near, [x + 0.7, 0, z - 0.3], 4, 71, 1, { bare: true })
      cols.push(box(x, 0.6, z, 0.48, 0.6, 0.45, yaw))
      continue
    }
    const yaw = Math.atan2(-Math.cos(a), -Math.sin(a))
    ext.at([x, 0, z], yaw, () => {
      ext.cyl(0.3, 0.3, 2.0, logFn, [0, 0.27, 0], [0, 0, Math.PI / 2], 8)
    })
    cols.push(box(x, 0.3, z, 1.0, 0.3, 0.32, yaw))
  }
  near.box(0.9, 0.04, 0.6, '#7a2a2a', [sx + Math.cos(2.45) * 3.5, 0.585, sz + Math.sin(2.45) * 3.5], 0.3, { bare: true })
  for (const a of [1.25, 3.05, 4.85]) {
    const x = sx + Math.cos(a) * 5.3, z = sz + Math.sin(a) * 5.3
    const dx = -Math.cos(a), dz = -Math.sin(a)
    ext.cyl(0.04, 0.05, 2.7, PAL.iron, [x, 1.35, z], 0, 5)
    ext.tube([[x, 2.55, z], [x, 2.85, z], [x + dx * 0.25, 2.98, z + dz * 0.25], [x + dx * 0.45, 2.85, z + dz * 0.45]], [0.03, 0.03, 0.028, 0.026], PAL.iron, { seg: 5, steps: 3 })
    lantern(ext, [x + dx * 0.45, 2.82, z + dz * 0.45])
    cols.push(cyl(x, 1.3, z, 0.1, 1.3))
  }
}

// ---------------------------------------------------------------------------------------------------------
// The bookbinder's cottage

function cottage(ext: Pack, near: Pack, cols: PCol[]) {
  const { x: cx, z: cz } = COTTAGE
  const W = 6, D = 4.6, H = 3.1
  ext.box(W + 0.2, 0.6, D + 0.2, wallFn(COL.plinth, 0.9), [cx, 0.3, cz])
  ext.box(W, H - 0.6, D, plasterFn, [cx, 0.6 + (H - 0.6) / 2, cz])
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ext.box(0.24, H - 0.6, 0.24, COL.timber, [cx + (x * W) / 2, 0.6 + (H - 0.6) / 2, cz + (z * D) / 2])
  for (const z of [-1, 1]) ext.box(W + 0.1, 0.2, 0.26, COL.timber, [cx, H - 0.1, cz + (z * D) / 2])
  ext.box(0.2, H - 0.6, 0.26, COL.timber, [cx + 0.3, 0.6 + (H - 0.6) / 2, cz + D / 2])
  ext.bar([cx + 0.4, 0.75, cz + D / 2 + 0.02], [cx + 2.8, H - 0.2, cz + D / 2 + 0.02], 0.08, 0.16, COL.timber)
  const P = 0.72, over = 0.4, half = D / 2 + over, rise = (D / 2) * Math.tan(P), L = half / Math.cos(P)
  for (const s of [1, -1]) ext.box(W + 0.9, 0.26, L, roofFn, [cx, H + rise - (half / 2) * Math.tan(P) + 0.14, cz + (s * half) / 2], [s * P, 0, 0])
  ext.box(W + 1.0, 0.22, 0.4, COL.roofDk, [cx, H + rise + 0.22, cz])
  for (const g of [-1, 1]) ext.add(prismXY([[-D / 2, 0], [D / 2, 0], [0, rise]], 0.2), plasterFn, {}, compose([cx + g * (W / 2 - 0.1), H, cz], Math.PI / 2))
  ext.box(0.9, 2.2, 0.8, wallFn(COL.stone, 0.3), [cx + W / 2 - 0.7, H + rise - 0.2, cz - 0.6])
  ext.box(1.1, 0.16, 1.0, COL.stoneLt, [cx + W / 2 - 0.7, H + rise + 0.95, cz - 0.6])
  stackStones(ext, cx + W / 2 - 0.7, cz - 0.6, 0.9, 0.8, H + rise - 0.5, H + rise + 0.85, 161)
  // the door with a hood and lantern, a glowing window with a planter, a sign with a painted book
  const fz = cz + D / 2
  ext.box(1.0, 2.0, 0.1, COL.door, [cx - 1.4, 1.0 + 0.0, fz + 0.04])
  ext.box(1.5, 0.1, 0.7, roofFn, [cx - 1.4, 2.32, fz + 0.32], [0.3, 0, 0])
  ext.box(1.4, 0.18, 0.5, COL.stoneLt, [cx - 1.4, 0.09, fz + 0.3])
  lantern(ext, [cx - 0.65, 2.2, fz + 0.15])
  ext.at([cx + 1.5, 0, fz], 0, () => rectWindow(ext, 1.2, 1.2, 1.1))
  ext.at([cx - W / 2, 0, cz], -Math.PI / 2, () => rectWindow(ext, 1.0, 1.25, 1.0))
  near.at([cx + 1.5, 1.02, fz + 0.18], 0, () => windowBox(near, 1.4, 88))
  ext.box(1.3, 0.55, 0.06, PAL.woodLt, [cx - 1.4, 2.75, fz + 0.12])
  for (const s of [-1, 1]) ext.box(0.42, 0.3, 0.03, PAL.maroon, [cx - 1.4 + s * 0.22, 2.75, fz + 0.16], [0, -s * 0.2, 0])
  wreath(near, [cx - 1.4, 1.45, fz + 0.12], 0, 0.27)
  parkBench(ext, [cx + 1.6, 0, fz + 1.1], 0, cols)
  ext.cyl(0.32, 0.28, 0.85, PAL.woodDk, [cx + W / 2 + 0.45, 0.42, fz - 0.4], 0, 10)
  for (const y of [0.15, 0.7]) ext.cyl(0.33, 0.33, 0.05, PAL.iron, [cx + W / 2 + 0.45, y, fz - 0.4], 0, 10)
  for (let i = 0; i < 3; i++) near.box(0.5, 0.18, 0.36, '#d9cdb0', [cx - 2.6, 0.09 + i * 0.18, fz + 0.5], i * 0.2, { bare: true })
  cols.push(box(cx, H / 2, cz, W / 2 + 0.1, H / 2, D / 2 + 0.1), cyl(cx + W / 2 + 0.45, 0.45, fz - 0.4, 0.34, 0.45))
}

// ---------------------------------------------------------------------------------------------------------
// Trees, shrubs, ferns, toadstools

function plants(trees: Pack, near: Pack, ground: Pack, cols: PCol[]) {
  const r = rand(401)
  const moss = (x: number, z: number, R: number) => ground.add(fan(x, z, R, 0, TAU, 20, 0.025, 0.2, x * 0.3 + z), r() < 0.5 ? '#7d9a6b' : '#6f8f62')
  const young: [number, number, number][] = [
    [-24, 37, 1.25], [-36, 24, 1.35], [-38.5, 7, 1.2], [-35, -12, 1.3], [28, 35, 1.3], [37.5, 16, 1.2],
    [39, -3, 1.35], [12, -35, 1.3], [-12, -36, 1.2], [24, -38.5, 1.15], [-22, -38, 1.2], [-16, 38.5, 1.1], // 1.5 m back off the Lantern Wood halt's reserve
  ]
  young.forEach(([x, z, s], i) => {
    trees.stamp(youngTree(500 + i * 7), [x, 0, z], r() * TAU, s)
    cols.push(cyl(x, 3, z, 0.42 * s, 3))
    moss(x, z, 2.4 * s)
    for (let k = 0; k < 3; k++) {
      const a = r() * TAU, d = 1.0 + r() * 1.4
      near.stamp(fern(600 + i * 3 + k), [x + Math.cos(a) * d, 0, z + Math.sin(a) * d], r() * TAU, 0.8 + r() * 0.4, true)
    }
  })
  for (const [x, z, kind, s, seed] of [[-36, -21, 0, 0.72, 911], [37, -21, 1, 0.7, 923]] as [number, number, number, number, number][]) {
    const spec = giantTree(kind, seed)
    trees.stamp(spec.built, [x, 0, z], r() * TAU, s)
    cols.push(cyl(x, 5, z, spec.trunkR * s, 5))
    moss(x, z, 6.5)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + r(), d = 4.5 + r() * 2.5
      near.stamp(fern(700 + k + kind * 10), [x + Math.cos(a) * d, 0, z + Math.sin(a) * d], r() * TAU, 0.9 + r() * 0.4, true)
      if (k % 2 === 0) near.stamp(mushrooms(720 + k + kind, k % 4 === 0), [x + Math.cos(a + 0.5) * (d - 1), 0, z + Math.sin(a + 0.5) * (d - 1)], r() * TAU, 1.1)
    }
  }
  // shrubs: under the front windows, round the gazebo and the garden, by the pond and the cottage
  const shrubs: [number, number][] = [
    [-4.1, -1.1], [4.0, -1.1], [10.4, -1.25], [-16.9, 2.6], [-17.2, -4.4], [-11.9, -15.4], [12.3, -15.3], [-11.9, -8.2],
    [13.0, 16.6], [13.0, 9.4], [21.2, 16.8], [21.4, 9.2], [-8.0, 3.9], [-8.0, 24.2], [-31.8, 26.3], [-14.5, 32.6],
    [12.4, 22.2], [30.6, 23.6], [-12.4, 25.0], [27.4, -6.0], [34.9, -6.1], [-7.0, 38.6], [21.0, -3.2], [-20.5, 31.5],
  ]
  shrubs.forEach(([x, z], i) => near.stamp(i % 2 ? snowberry(800 + i) : holly(820 + i), [x, 0, z], r() * TAU, 0.8 + r() * 0.35))
  // ferns and toadstools along the pond and in the shade of the hall
  const ferns: [number, number][] = [[-29.5, 23.8], [-23.5, 32.8], [-4.8, 24.1], [5.2, 29.4], [15.8, 23.4], [23.6, 29.8], [-12.4, -1.0], [-17.6, -9.5], [16.2, -12.6], [26.2, -11.9]]
  ferns.forEach(([x, z], i) => near.stamp(fern(900 + i), [x, 0, z], r() * TAU, 0.9 + r() * 0.35, true))
  const caps: [number, number, boolean][] = [[-30.8, 25.2, true], [-6.6, 24.6, false], [24.8, 23.9, true], [-18.4, -11.2, true], [-24.6, -1.9, false], [-30.6, -8.4, true], [26.8, -13.2, false]]
  caps.forEach(([x, z, g], i) => near.stamp(mushrooms(950 + i, g), [x, 0, z], r() * TAU, 1.0 + r() * 0.3))
}

// ---------------------------------------------------------------------------------------------------------
// Fire

function flames(s: number) {
  const a = new Asm()
  const defs: [number, number, number, number, string][] = [[-0.24, 0, 0.3, 0.55, '#ff8a2a'], [0.22, 0.04, 0.27, 0.5, '#ff7a22'], [0, -0.03, 0.34, 0.72, '#ff9a3a'], [0.03, 0.02, 0.2, 0.46, '#ffd27a']]
  for (const [x, z, r, h, c] of defs) a.cone(r * s, h * s, c, [x * s, (h * s) / 2, z * s], 0, 7, { glow: true, intensity: 2.6 })
  return a.build().prop.glow!
}

// ---------------------------------------------------------------------------------------------------------

function build(): LibraryParts {
  const ext = new Pack(), near = new Pack(), inside = new Pack(), trees = new Pack(), ground = new Pack(), ice = new Pack()
  const cols: PCol[] = [], labels: Label[] = []
  hall(ext, near, cols)
  tower(ext, near, cols)
  portico(ext, near, cols, labels)
  bay(ext, cols)
  wing(ext, near, cols, labels)
  interior(inside, cols)
  backyard(ext, near, cols)
  garden(ext, near, ice, cols, labels)
  gazebo(ext, near, cols)
  pond(ext, near, ice, cols)
  paths(ground, near)
  lawn(ext, near, cols, labels)
  storyCircle(ext, near, cols)
  cottage(ext, near, cols)
  plants(trees, near, ground, cols)
  return {
    ext: ext.pack(),
    near: near.pack(),
    inside: folded(inside.pack()),
    trees: folded(trees.pack()).solid!,
    ground: ground.pack().prop.solid!,
    ice: ice.pack().prop.solid!,
    fires: [
      { geo: flames(1), at: [FIRE.x, 0.16, FIRE.z + 0.45] },
      { geo: flames(0.85), at: [STORY.x, 0.1, STORY.z] },
    ],
    smoke: [
      { at: CHIMNEY_POT, n: 9, s: 1 },
      { at: [COTTAGE.x + 3 - 0.7, 3.1 + 2.3 * Math.tan(0.72) + 1.1, COTTAGE.z - 0.6], n: 5, s: 0.6 },
    ],
    light: [FIRE.x, 1.4, FIRE.z + 2.4],
    labels,
    cols,
    secretDoor: secretDoorLeaf(),
    secretDoorFill: box(0, SECRET.h / 2, (SECRET.front + SECRET.back) / 2, SECRET.half, SECRET.h / 2, (SECRET.front - SECRET.back) / 2),
  }
}

let cached: LibraryParts | null = null
/** The Cozy Library's geometry, colliders and labels (built once). */
export function libraryParts() {
  return (cached ??= build())
}
