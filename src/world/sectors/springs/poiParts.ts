/**
 * Geometry and layout for the Hot Springs POI (places/HotSprings.tsx), all in the POI-local frame (+Z toward
 * the tree, ground y = 0). Built once; the component merges it into a handful of meshes.
 *
 *  - a crescent cliff of basalt columns with snow on their tops; the waterfall pours off a lip at its middle
 *    into the upper pool, past a dry ledge of short columns (a hiding spot) in the cave behind the water
 *  - the timber: boardwalk + viewing deck, the veranda with its pavilion and cedar tub, the changing hut,
 *    lantern strings over the boardwalk; the ryokan (two storeys) and the egg stall, each placed by a matrix
 *  - the garden: bamboo groves, maples, snowy pines and boulders round the pad edge, ferns and moss between
 */
import * as THREE from 'three'
import { faceTreeYaw } from '../../../lib/config'
import { itemClear, type LocalBox } from '../../rail/clear'
import { rng } from '../../shape'
import { buildProp, type Item, type Part, type Prop } from '../scatter'
import { basaltCapGeo, basaltGeo, box, C, cyl, gableGeo, mergeAll, paint, rockGeo, rod, sph } from './kit'
import { POI_HOUR, POI_POOLS, POI_RYOKAN, POI_STALL, POI_TUB, poiToWorld, stallToPoi } from './poi'
import { buildPools } from './pools'

type V3 = [number, number, number]
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------------------------------------------------
// The basalt cliff

/** z of the cliff's front row as a function of x: straight behind the falls, swinging forward on the right. */
export const cliffFront = (x: number) => -12.6 + (x > 5 ? 0.028 * (x - 5) ** 2 : 0) - (x < -5 ? 0.022 * (x + 5) ** 2 : 0)

export type Column = { x: number; z: number; r: number; h: number; tone: number; cap: 0 | 1 | 2; row: number; twist: number }

/** The ledge behind the falls: the gift sits on its two right-hand columns (top 1.62), half behind the water. */
export const LEDGE_TOP = 1.62
export const LEDGE_Z = -12.0
export const LEDGE_X = 0.97

let _cols: Column[] | null = null
export function cliffColumns(): Column[] {
  if (_cols) return _cols
  const rand = rng(707)
  const cols: Column[] = []
  const D = 1.42
  for (let j = 0; j < 5; j++)
    for (let i = -12; i <= 12; i++) {
      const x = i * D + (j % 2 ? D / 2 : 0) + (rand() - 0.5) * 0.16
      if (Math.abs(x) > 17.3) continue
      if (j === 0 && Math.abs(x) < 2.2) continue // the cave behind the falls
      const z = cliffFront(x) - j * 1.22 + (rand() - 0.5) * 0.14
      const base = 2.5 + 4.3 * (1 - smooth(2.5, 17.5, Math.abs(x)))
      const h = Math.max(j === 0 ? 2.4 : 0, base + j * 0.85 + (rand() - 0.35) * 0.9)
      const wet = Math.hypot(x, z + 11) < 4.4
      cols.push({ x, z, r: 0.74 + rand() * 0.12, h, tone: 0.8 + rand() * 0.34, cap: wet ? (h < 3.2 ? 2 : 0) : rand() < 0.9 ? 1 : 0, row: j, twist: (rand() - 0.5) * 0.4 })
    }
  const ledge: [number, number, number, number][] = [
    [-1.45, LEDGE_Z, 1.56, 0.55],
    [-0.48, LEDGE_Z, 1.6, 0.55],
    [0.48, LEDGE_Z, LEDGE_TOP, 0.55],
    [1.45, LEDGE_Z, LEDGE_TOP, 0.55],
    [-0.97, -12.95, 2.1, 0.55],
    [0, -12.95, 2.3, 0.55],
    [0.97, -12.95, 2.0, 0.55],
    [-1.95, -12.9, 2.6, 0.5],
    [1.95, -12.9, 2.45, 0.5],
  ]
  for (const [x, z, h, r] of ledge) cols.push({ x, z, r, h, tone: 1.05, cap: 0, row: -1, twist: 0 })
  _cols = cols
  return cols
}

/** All columns as one vertex-coloured geometry (dark sides, pale tops), with snow or moss caps. */
export function cliffGeo() {
  const list: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3()
  const moss = paint(basaltCapGeo().clone(), '#5f8a44')
  for (const c of cliffColumns()) {
    const g = basaltGeo().clone()
    const col = g.attributes.color as THREE.BufferAttribute
    for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * c.tone, col.getY(i) * c.tone, col.getZ(i) * c.tone * 1.04)
    q.setFromEuler(e.set(0, c.twist, 0))
    g.applyMatrix4(m.compose(v.set(c.x, 0, c.z), q, s.set(c.r, c.h, c.r)))
    list.push(g)
    if (c.cap) {
      const cap = (c.cap === 1 ? basaltCapGeo() : moss).clone()
      cap.applyMatrix4(m.compose(v.set(c.x, c.h, c.z), q, s.set(c.r, 1, c.r)))
      list.push(cap)
    }
  }
  // the dark rock lip the falls pour from (no snow: it is wet and warm)
  const lip = paint(rockGeo(4 * 1.7, 2, 0.07, 0.9), '#3e3c40')
  lip.deleteAttribute('uv')
  lip.applyMatrix4(m.compose(v.set(0, 5.82, -11.85), q.identity(), s.set(2.4, 0.62, 1.85)))
  list.push(lip)
  // a few fallen column drums at the foot
  for (const [x, z, yaw, len, r] of [
    [-9.6, -10.6, 0.5, 1.6, 0.62],
    [8.4, -10.3, -0.7, 1.4, 0.58],
    [15.6, -7.6, 1.2, 1.7, 0.66],
    [-15.2, -13.2, 2.4, 1.5, 0.6],
  ] as const) {
    const g = basaltGeo().clone()
    g.translate(0, -0.5, 0)
    q.setFromEuler(e.set(0, yaw, Math.PI / 2 + 0.08, 'YXZ'))
    g.applyMatrix4(m.compose(v.set(x, r * 0.84, z), q, s.set(r, len, r)))
    list.push(g)
  }
  return mergeAll(list)
}

type Box = { pos: V3; half: V3; yaw: number }
/** Colliders: one box per short run of the front row (as high as its lowest column), the cave and the ledge. */
export function cliffColliders(): Box[] {
  const cols = cliffColumns()
  const out: Box[] = []
  const front = cols.filter((c) => c.row === 0).sort((a, b) => a.x - b.x)
  for (let i = 0; i < front.length; i += 2) {
    const run = front.slice(i, i + 2)
    const a = run[0], b = run[run.length - 1]
    const h = Math.min(...run.map((c) => c.h))
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x)
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 1.3
    // the box reaches 5.5 m back from the front row
    const nx = -Math.sin(yaw), nz = -Math.cos(yaw)
    const cx = (a.x + b.x) / 2 + nx * 2.4, cz = (a.z + b.z) / 2 + nz * 2.4
    out.push({ pos: [cx, h / 2, cz], half: [len / 2, h / 2, 3.1], yaw })
  }
  out.push({ pos: [0, 3.6, -15.6], half: [2.3, 3.6, 2.5], yaw: 0 }) // the cave's back wall
  out.push({ pos: [0, LEDGE_TOP / 2, LEDGE_Z], half: [2.1, LEDGE_TOP / 2, 0.5], yaw: 0 }) // the ledge
  out.push({ pos: [0, 1.1, -12.95], half: [2.1, 1.1, 0.42], yaw: 0 }) // the step behind it
  return out
}

// ---------------------------------------------------------------------------------------------------------
// The waterfall: a sheet rolling off the lip and falling into the upper pool (both faces, so it shows from
// the cave behind it too)

const FALL: [number, number, number][] = [
  [-11.7, 6.5, 0.7],
  [-10.9, 6.48, 0.74],
  [-10.3, 6.32, 0.78],
  [-9.95, 5.98, 0.82],
  [-9.86, 5.5, 0.84],
  [-9.84, 4.6, 0.87],
  [-9.83, 3.6, 0.9],
  [-9.81, 2.6, 0.95],
  [-9.78, 1.62, 1.0],
]
export function fallGeo() {
  const K = 6
  const make = (back: boolean) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = []
    const top = new THREE.Color('#d4f2f0'), bot = new THREE.Color('#a3e3de'), edge = new THREE.Color('#63cfcf')
    FALL.forEach(([z, y, hw], r) => {
      const f = r / (FALL.length - 1)
      for (let k = 0; k <= K; k++) {
        const u = (k / K) * 2 - 1
        pos.push(u * hw, y + (back ? -0.03 : 0), z + (1 - u * u) * 0.06 - (back ? 0.04 : 0))
        const c = top.clone().lerp(bot, f).lerp(edge, Math.abs(u) ** 3 * 0.5)
        col.push(c.r, c.g, c.b)
      }
    })
    for (let r = 0; r < FALL.length - 1; r++)
      for (let k = 0; k < K; k++) {
        const a = r * (K + 1) + k, b = a + 1, c = a + K + 2, d = a + K + 1
        if (back) idx.push(a, b, d, b, c, d)
        else idx.push(a, d, b, b, d, c)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  return [make(false), make(true)]
}

// ---------------------------------------------------------------------------------------------------------
// Rocks (one merged snowy mesh): the lip, the crack boulders, stones round the pools and at the cliff foot

export type Rock = { p: V3; s: V3; seed: number; amt?: number; dark?: boolean; col?: V3 | false }
export const ROCKS: Rock[] = [
  // the crack: two big boulders side by side with a capstone across them and a stone closing the back; the
  // gap opens toward the arrivals
  { p: [8.95, 1.6, -5.9], s: [1.9, 1.8, 2.3], seed: 13, amt: 0.12, dark: true, col: [1.48, 1.4, 1.8] },
  { p: [14.75, 1.7, -5.6], s: [2.0, 1.9, 2.2], seed: 14, amt: 0.12, col: [1.56, 1.5, 1.7] },
  { p: [11.85, 3.55, -6.4], s: [2.5, 0.7, 1.6], seed: 15, amt: 0.1, col: [1.9, 0.45, 1.2] },
  { p: [11.8, 0.9, -8.4], s: [1.4, 1.0, 1.1], seed: 16, amt: 0.15, dark: true, col: [1.1, 0.8, 0.85] },
  // stones round the pools
  { p: [-5.1, 1.0, -8.6], s: [1.2, 1.1, 1.3], seed: 17 },
  { p: [5.1, 1.0, -7.6], s: [1.3, 1.1, 1.2], seed: 18, dark: true },
  { p: [-6.6, 0.6, -2.8], s: [1.0, 0.8, 1.1], seed: 19 },
  { p: [4.6, 0.5, -0.9], s: [0.9, 0.7, 0.9], seed: 20, dark: true },
  { p: [-7.1, 0.35, 5.8], s: [0.7, 0.5, 0.8], seed: 21, col: false },
  { p: [7.5, 0.4, 6.4], s: [0.8, 0.55, 0.8], seed: 22, col: false },
  { p: [13.9, 0.45, 2.0], s: [0.9, 0.6, 0.8], seed: 23, col: false },
  { p: [12.6, 0.4, 6.2], s: [0.8, 0.5, 0.7], seed: 24, dark: true, col: false },
  { p: [7.9, 0.35, 1.4], s: [0.6, 0.45, 0.6], seed: 25, col: false },
  // boulders at the cliff foot
  { p: [-6.4, 0.85, -11.3], s: [1.6, 1.2, 1.3], seed: 26, dark: true, col: [1.2, 0.9, 1.0] },
  { p: [6.9, 0.8, -11.0], s: [1.5, 1.1, 1.2], seed: 27, col: [1.1, 0.85, 0.9] },
  { p: [-12.2, 0.7, -12.4], s: [1.3, 0.95, 1.2], seed: 28, col: false },
  { p: [18.6, 0.7, -6.6], s: [1.2, 0.9, 1.1], seed: 29, dark: true, col: false },
]

/** A faceted boulder (flat-shaded like the basalt), radius ~1. */
function facetRock(seed: number, amt: number) {
  const g = rockGeo(seed, 1, amt, 1.1).toNonIndexed()
  g.computeVertexNormals()
  return g
}

/** Thin boxes hugging the crack boulders' inner faces (centre, half extents), so the gap you can walk matches the gap you see. */
export const CRACK_COLS: { p: V3; half: V3 }[] = [
  { p: [10.75, 1.5, -5.9], half: [0.32, 1.0, 0.9] },
  { p: [12.87, 1.6, -5.6], half: [0.32, 1.05, 0.9] },
]

export function rockParts() {
  const parts: Part[] = ROCKS.map((r) => ({ geo: facetRock(r.seed * 1.7, Math.max(0.16, r.amt ?? 0.22)), color: r.dark ? '#575350' : '#6e6a65', pos: r.p, scale: r.s }))
  // foam where the falls hit the pool
  for (const [x, z, s] of [
    [-0.55, -9.55, 0.46],
    [0.5, -9.5, 0.4],
    [0, -9.25, 0.34],
    [-0.95, -9.75, 0.3],
    [0.95, -9.7, 0.28],
  ] as const)
    parts.push({ geo: sph(1, 10, 6), color: '#f4f8fa', pos: [x, 1.62, z], scale: [s * 1.3, s * 0.45, s] })
  return parts
}

// ---------------------------------------------------------------------------------------------------------
// Timber

/** A deck of boards (top at `top`) over x0..x1, z0..z1, boards along X, on a frame. */
function deck(parts: Part[], x0: number, x1: number, z0: number, z1: number, top: number) {
  const w = x1 - x0, cx = (x0 + x1) / 2
  let k = 0
  for (let z = z0 + 0.15; z < z1; z += 0.3, k++) parts.push({ geo: box(w, 0.07, 0.27), color: k % 3 === 0 ? '#7f5434' : k % 3 === 1 ? '#94643f' : '#8a5c3a', pos: [cx, top - 0.035, z] })
  for (const z of [z0 + 0.1, z1 - 0.1]) parts.push({ geo: box(w, top - 0.07, 0.14), color: C.cedarD, pos: [cx, (top - 0.07) / 2, z] })
  for (const x of [x0 + 0.1, x1 - 0.1]) parts.push({ geo: box(0.14, top - 0.07, z1 - z0), color: C.cedarD, pos: [x, (top - 0.07) / 2, (z0 + z1) / 2] })
}

/** A railing from a to b (posts every ~2 m) standing on a deck at height y. */
function railing(parts: Part[], a: [number, number], b: [number, number], y: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.round(len / 2))
  const yaw = Math.atan2(b[0] - a[0], b[1] - a[1])
  for (let i = 0; i <= n; i++) {
    const f = i / n
    parts.push({ geo: box(0.11, 1.0, 0.11), color: C.cedarD, pos: [a[0] + (b[0] - a[0]) * f, y + 0.5, a[1] + (b[1] - a[1]) * f] })
  }
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2
  parts.push({ geo: box(0.08, 0.08, len), color: C.cedar, pos: [mx, y + 0.96, mz], rot: [0, yaw, 0] })
  parts.push({ geo: box(0.06, 0.06, len), color: C.cedar, pos: [mx, y + 0.52, mz], rot: [0, yaw, 0] })
}

/** A red paper lantern with black caps hanging at (x, y, z). */
function paperLantern(bare: Part[], glow: Part[], x: number, y: number, z: number, r = 0.24, intensity = 2.4) {
  bare.push({ geo: cyl(r * 0.7, r * 0.7, 0.06, 8), color: C.black, pos: [x, y + r * 1.25, z] }, { geo: cyl(r * 0.7, r * 0.7, 0.06, 8), color: C.black, pos: [x, y - r * 1.25, z] })
  glow.push({ geo: sph(r, 10, 8), glow: true, color: '#ff5a2a', intensity, pos: [x, y, z], scale: [1, 1.3, 1] })
}

export const HUT = { x: -15.6, z: 3.4, y: 0.45 }
/** Where the lantern strings over the boardwalk hang (z of each post pair). */
const STRINGS = [12.6, 17.2, 21.8]

export function timber() {
  const bare: Part[] = []
  const roof: Part[] = []
  const glow: Part[] = []
  const post = '#4a2e1c', plaster = '#efe4d2', tile = '#3d4250'

  // the boardwalk in from the courtyard, and the viewing platform at the lower pool
  deck(bare, -2, 2, 11, 22.5, 0.3)
  deck(bare, -5.2, 5.2, 8.5, 11.2, 0.3)
  railing(bare, [-2.05, 11.2], [-2.05, 22.3], 0.3)
  railing(bare, [2.05, 11.2], [2.05, 22.3], 0.3)
  railing(bare, [-5.15, 11.15], [-2.05, 11.15], 0.3)
  railing(bare, [2.05, 11.15], [5.15, 11.15], 0.3)

  // the veranda (engawa): raised deck, railing round the outside with a gap toward the ryokan, steps down
  deck(bare, -19, -9, -10, 6.2, 0.45)
  railing(bare, [-18.95, -9.9], [-18.95, -8.9], 0.45)
  railing(bare, [-18.95, -6.1], [-18.95, 6.1], 0.45)
  railing(bare, [-18.9, 6.15], [-12.4, 6.15], 0.45)
  for (const [x, top] of [
    [-8.6, 0.3],
    [-8.2, 0.15],
  ] as const)
    bare.push({ geo: box(0.4, top, 3.2), color: C.stone, pos: [x, top / 2, -1.5] })
  for (const [x, top] of [
    [-19.4, 0.3],
    [-19.8, 0.15],
  ] as const)
    bare.push({ geo: box(0.4, top, 2.6), color: C.stone, pos: [x, top / 2, -7.5] })

  // the pavilion over the tub: posts, beams and a tiled gable roof (ridge along X)
  for (const x of [-17.6, -10.4]) for (const z of [-9.2, -1.0]) bare.push({ geo: box(0.22, 3.0, 0.22), color: post, pos: [x, 0.45 + 1.5, z] })
  for (const z of [-9.2, -1.0]) bare.push({ geo: box(7.6, 0.2, 0.2), color: post, pos: [-14, 3.4, z] })
  for (const x of [-17.6, -10.4]) bare.push({ geo: box(0.2, 0.2, 8.4), color: post, pos: [x, 3.4, -5.1] })
  // the slabs rest on the eave beams (their underside meets the beam tops at z = −9.2 / −1.0)
  for (const s of [-1, 1]) roof.push({ geo: box(9.0, 0.2, 5.4), color: tile, pos: [-14, 4.6, -5.1 + s * 2.25], rot: [s * 0.52, 0, 0] })
  roof.push({ geo: box(9.2, 0.26, 0.4), color: '#262a33', pos: [-14, 5.85, -5.1] })
  // gable ends sitting on the end beams, apex just under the ridge (roof underside: y = 5.77 − 0.573·|dz|)
  for (const s of [-1, 1]) bare.push({ geo: gableGeo(3.85, 2.18, 0.1), color: plaster, pos: [-14 + s * 3.6, 3.5, -5.1], rot: [0, Math.PI / 2, 0] })

  // the cedar tub with its step, and a little sake tray floating in it
  bare.push({ geo: cyl(POI_TUB.r, POI_TUB.r - 0.06, 0.8, 18), color: '#a8784c', pos: [POI_TUB.x, POI_TUB.deck + 0.4, POI_TUB.z] })
  for (const y of [0.18, 0.62]) bare.push({ geo: cyl(POI_TUB.r + 0.03, POI_TUB.r + 0.03, 0.07, 18, true), color: C.black, pos: [POI_TUB.x, POI_TUB.deck + y, POI_TUB.z] })
  bare.push({ geo: box(0.9, 0.3, 0.5), color: C.cedar, pos: [POI_TUB.x + 1.7, POI_TUB.deck + 0.15, POI_TUB.z + 0.6] })
  bare.push({ geo: box(0.42, 0.05, 0.32), color: '#c9a06a', pos: [POI_TUB.x + 0.3, POI_TUB.deck + 0.74, POI_TUB.z - 0.2], rot: [0, 0.4, 0] })
  bare.push({ geo: cyl(0.04, 0.05, 0.2, 8), color: '#f2ead8', pos: [POI_TUB.x + 0.25, POI_TUB.deck + 0.86, POI_TUB.z - 0.2] })
  for (const dx of [0.42, 0.12]) bare.push({ geo: cyl(0.03, 0.025, 0.04, 8), color: '#f2ead8', pos: [POI_TUB.x + dx, POI_TUB.deck + 0.78, POI_TUB.z - 0.1] })

  // the washing corner along the back: a cedar shelf with mirrors, and a stack of yellow buckets
  bare.push({ geo: box(6.2, 0.08, 0.5), color: C.cedar, pos: [-14.5, 0.45 + 0.85, -9.55] })
  for (const x of [-16.4, -14.5, -12.6]) bare.push({ geo: box(0.7, 0.55, 0.04), color: '#c9d6e2', pos: [x, 0.45 + 1.45, -9.75] })
  for (const [x, y, z] of [
    [-10.2, 0, -8.9],
    [-9.85, 0, -8.9],
    [-10.03, 0.17, -8.9],
  ] as const)
    bare.push({ geo: cyl(0.16, 0.12, 0.18, 10), color: '#f2c230', pos: [x, 0.45 + y + 0.09, z] })

  // the changing hut at the veranda's front corner (door facing the arrivals)
  const { x: hx, z: hz, y: hy } = HUT
  bare.push({ geo: box(4.4, 2.6, 3.4), color: '#6f4a30', pos: [hx, hy + 1.3, hz] })
  bare.push({ geo: box(4.46, 0.5, 3.46), color: plaster, pos: [hx, hy + 2.4, hz] })
  for (const x of [-2.2, 2.2]) for (const z of [-1.7, 1.7]) bare.push({ geo: box(0.2, 2.62, 0.2), color: post, pos: [hx + x, hy + 1.31, hz + z] })
  bare.push({ geo: box(1.1, 2.0, 0.06), color: '#2a1a12', pos: [hx - 0.8, hy + 1.0, hz + 1.72] })
  for (let i = 0; i < 3; i++) bare.push({ geo: box(0.36, 0.7, 0.02), color: i === 1 ? '#a8282a' : '#2c3e6b', pos: [hx - 1.17 + i * 0.37, hy + 1.72, hz + 1.78] })
  bare.push({ geo: box(1.5, 0.4, 0.06), color: '#3a2414', pos: [hx + 0.9, hy + 2.35, hz + 1.75] })
  for (const s of [-1, 1]) roof.push({ geo: box(5.2, 0.16, 2.5), color: tile, pos: [hx, hy + 3.1, hz + s * 1.0], rot: [s * 0.55, 0, 0] })
  roof.push({ geo: box(5.3, 0.2, 0.3), color: '#262a33', pos: [hx, hy + 3.72, hz] })
  // gable ends on the wall tops (hy + 2.65), just outside the walls, apex under the ridge (underside 4.07 − 0.613·|dz|)
  for (const s of [-1, 1]) bare.push({ geo: gableGeo(1.56, 0.93, 0.06), color: plaster, pos: [hx + s * 2.26, hy + 2.65, hz], rot: [0, Math.PI / 2, 0] })
  glow.push({ geo: box(0.05, 0.8, 1.1), glow: true, color: '#ffd9a0', intensity: 1.5, pos: [hx + 2.23, hy + 1.55, hz] })
  // sandals lined up at the hut door
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) bare.push({ geo: box(0.1, 0.04, 0.24), color: i === 1 ? '#a8282a' : '#4a2e1c', pos: [hx - 1.25 + i * 0.4 + s * 0.07, hy + 0.02, hz + 2.05] })

  // paper lanterns on the pavilion's front beam and at the hut door
  for (const x of [-16.8, -14.9, -13.1, -11.2]) {
    bare.push({ geo: cyl(0.012, 0.012, 0.4, 4), color: C.black, pos: [x, 3.23, -1.0] })
    paperLantern(bare, glow, x, 2.75, -1.0)
  }
  paperLantern(bare, glow, hx - 2.0, 2.3, hz + 2.1)

  // lantern strings across the boardwalk: posts each side, a sagging rope, three lanterns per rope
  for (const z of STRINGS) {
    for (const x of [-2.6, 2.6]) bare.push({ geo: box(0.14, 3.0, 0.14), color: post, pos: [x, 1.5, z] })
    const pts: V3[] = []
    for (let k = 0; k <= 6; k++) {
      const x = -2.6 + (5.2 * k) / 6
      pts.push([x, 2.92 - 0.38 * (1 - (x / 2.6) ** 2), z])
    }
    for (let k = 0; k < 6; k++) bare.push({ geo: rod(pts[k], pts[k + 1], 0.012, 0.012, 3), color: C.black })
    for (const x of [-1.3, 0, 1.3]) paperLantern(bare, glow, x, 2.92 - 0.38 * (1 - (x / 2.6) ** 2) - 0.36, z, 0.19, 1.6)
  }
  // ropes along each side between the posts
  for (const x of [-2.6, 2.6])
    for (let i = 0; i < STRINGS.length - 1; i++) bare.push({ geo: rod([x, 2.9, STRINGS[i]], [x, 2.9, STRINGS[i + 1]], 0.012, 0.012, 3), color: C.black })

  return { body: buildProp([...bare, ...glow]), roof: buildProp(roof) }
}

// ---------------------------------------------------------------------------------------------------------
// The ryokan: a two-storey cedar bathhouse with glowing shoji, a noren doorway and a tiled double roof

export const RYOKAN = { W: 12, D: 9 }
export function ryokanParts() {
  const { W, D } = RYOKAN
  const cedar = '#7a5034', post = '#4a2e1c', plaster = '#efe4d2', tile = '#3d4250', stone = C.stone
  const p: Part[] = [], roof: Part[] = [{ geo: box(0.2, 0.2, 0.2), color: stone, pos: [0, 0.1, 0] }], glow: Part[] = []
  p.push({ geo: box(W + 0.8, 0.6, D + 0.8), color: stone, pos: [0, 0.3, 0] })
  p.push({ geo: box(W + 0.8, 0.14, 1.8), color: '#8b6143', pos: [0, 0.6, D / 2 + 1.3] })
  p.push({ geo: box(2.4, 0.3, 0.6), color: stone, pos: [0, 0.15, D / 2 + 2.5] })
  p.push({ geo: box(W, 3.0, D), color: cedar, pos: [0, 2.1, 0] })
  p.push({ geo: box(W + 0.06, 0.5, D + 0.06), color: plaster, pos: [0, 3.35, 0] })
  for (const x of [-6.2, -3.1, 0, 3.1, 6.2]) p.push({ geo: box(0.24, 3.2, 0.24), color: post, pos: [x, 2.2, D / 2 + 2.05] })
  for (const x of [-6, 6]) for (const z of [-D / 2, D / 2]) p.push({ geo: box(0.26, 3.1, 0.26), color: post, pos: [x, 2.1, z] })
  for (const x of [-4.6, -2.6, 2.6, 4.6]) {
    glow.push({ geo: box(1.7, 2.0, 0.05), glow: true, color: '#ffd9a0', intensity: 1.5, pos: [x, 1.95, D / 2 + 0.02] })
    p.push({ geo: box(0.05, 2.0, 0.05), color: post, pos: [x, 1.95, D / 2 + 0.07] })
    for (const y of [1.3, 1.95, 2.6]) p.push({ geo: box(1.7, 0.05, 0.05), color: post, pos: [x, y, D / 2 + 0.07] })
  }
  for (const z of [-2.2, 2.2])
    for (const x of [-W / 2, W / 2]) glow.push({ geo: box(0.05, 1.5, 1.7), glow: true, color: '#ffd9a0', intensity: 1.3, pos: [x + Math.sign(x) * 0.02, 2.1, z] })
  // the doorway with noren and a plaque above it
  p.push({ geo: box(2.2, 2.4, 0.05), color: '#2a1a12', pos: [0, 1.8, D / 2 + 0.02] })
  p.push({ geo: cyl(0.04, 0.04, 2.5, 6), color: post, pos: [0, 2.95, D / 2 + 0.25], rot: [0, 0, Math.PI / 2] })
  for (let i = 0; i < 3; i++) p.push({ geo: box(0.74, 1.0, 0.03), color: i === 1 ? '#a8282a' : '#2c3e6b', pos: [-0.76 + i * 0.76, 2.42, D / 2 + 0.27] })
  p.push({ geo: box(2.3, 0.62, 0.1), color: '#3a2414', pos: [0, 3.4, D / 2 + 0.1] })
  // the lower roof skirt (hisashi), all round
  for (const s of [-1, 1]) {
    roof.push({ geo: box(W + 3.0, 0.2, 2.6), color: tile, pos: [0, 3.95, s * (D / 2 + 1.0)], rot: [s * 0.3, 0, 0] })
    roof.push({ geo: box(2.6, 0.2, D + 2.2), color: tile, pos: [s * (W / 2 + 1.0), 3.95, 0], rot: [0, 0, -s * 0.3] })
  }
  // the upper storey and the main gable roof (ridge along X)
  p.push({ geo: box(W - 2, 2.5, D - 2), color: cedar, pos: [0, 5.35, 0] })
  p.push({ geo: box(W - 1.94, 0.36, D - 1.94), color: plaster, pos: [0, 6.42, 0] })
  for (const x of [-3.3, -1.1, 1.1, 3.3]) glow.push({ geo: box(1.5, 1.2, 0.05), glow: true, color: '#ffd9a0', intensity: 1.4, pos: [x, 5.3, (D - 2) / 2 + 0.02] })
  for (const s of [-1, 1]) roof.push({ geo: box(W + 0.4, 0.26, 5.2), color: tile, pos: [0, 7.9, s * 2.05], rot: [s * 0.62, 0, 0] })
  roof.push({ geo: box(W + 0.8, 0.42, 0.55), color: '#262a33', pos: [0, 9.45, 0] })
  for (const s of [-1, 1]) roof.push({ geo: box(0.6, 0.75, 0.6), color: '#262a33', pos: [s * (W / 2 + 0.25), 9.65, 0], rot: [0, 0, s * 0.2] })
  // gable ends on the upper storey's wall tops (6.6), just outside its walls, apex under the ridge (underside 9.21 − 0.716·|dz|)
  for (const s of [-1, 1]) p.push({ geo: gableGeo(3.5, 2.45, 0.06), color: plaster, pos: [s * (W / 2 - 1.0 + 0.07), 6.6, 0], rot: [0, Math.PI / 2, 0] })
  // red lanterns at the engawa's front corners, and the boiler chimney at the back
  for (const x of [-6.2, 6.2]) {
    glow.push({ geo: sph(0.3, 10, 8), glow: true, color: '#ff6a3a', intensity: 2.4, pos: [x, 2.85, D / 2 + 2.05], scale: [1, 1.35, 1] })
    p.push({ geo: cyl(0.19, 0.19, 0.08, 8), color: C.black, pos: [x, 3.3, D / 2 + 2.05] }, { geo: cyl(0.19, 0.19, 0.08, 8), color: C.black, pos: [x, 2.4, D / 2 + 2.05] })
  }
  p.push({ geo: box(1.0, 5.6, 1.0), color: '#7c6a5c', pos: [4.2, 7.0, -3.0] })
  p.push({ geo: box(1.2, 0.3, 1.2), color: '#5a4c42', pos: [4.2, 9.9, -3.0] })
  return { body: [...p, ...glow], roof }
}

// ---------------------------------------------------------------------------------------------------------
// The egg stall (onsen tamago): counter, shingle roof, noren, a trough of hot water with egg baskets, a
// red-felt bench. Stall-local, front = +Z.

export function stallParts() {
  const p: Part[] = [], glow: Part[] = []
  const post = '#4a2e1c'
  p.push({ geo: box(3.2, 0.95, 0.8), color: C.cedar, pos: [0.3, 0.475, 0.55] })
  p.push({ geo: box(3.3, 0.06, 0.9), color: '#a8784c', pos: [0.3, 0.98, 0.55] })
  for (const x of [-1.35, 1.95]) for (const z of [-0.9, 0.95]) p.push({ geo: box(0.14, 2.5, 0.14), color: post, pos: [x, 1.25, z] })
  p.push({ geo: box(3.4, 2.4, 0.08), color: '#efe4d2', pos: [0.3, 1.2, -0.92] })
  for (const s of [-1, 1]) p.push({ geo: box(3.9, 0.1, 1.45), color: '#5a4636', pos: [0.3, 2.78, s * 0.6], rot: [s * 0.5, 0, 0] })
  p.push({ geo: box(4.0, 0.14, 0.18), color: '#3f3127', pos: [0.3, 3.1, 0] })
  for (let i = 0; i < 4; i++) p.push({ geo: box(0.78, 0.5, 0.02), color: i % 2 ? '#f2ead8' : '#2c3e6b', pos: [-0.9 + i * 0.8, 2.2, 1.02] })
  p.push({ geo: box(2.3, 0.44, 0.06), color: '#3a2414', pos: [0.3, 2.62, 1.2], rot: [-0.12, 0, 0] })
  // egg trays on the counter
  for (const x of [-0.4, 0.4, 1.2]) {
    p.push({ geo: box(0.55, 0.06, 0.4), color: '#c9a06a', pos: [x, 1.04, 0.55] })
    for (let i = 0; i < 6; i++) p.push({ geo: sph(0.05, 6, 5), color: i % 3 === 0 ? '#e9dcc6' : '#f6efe2', pos: [x - 0.18 + (i % 3) * 0.18, 1.1, 0.45 + Math.floor(i / 3) * 0.2], scale: [1, 1.25, 1] })
  }
  // the stone trough of hot water with two baskets of eggs hanging from a bamboo pole
  const tx = -1.9, tz = 1.1
  p.push({ geo: box(1.4, 0.55, 0.85), color: C.stone, pos: [tx, 0.275, tz] })
  p.push({ geo: box(1.15, 0.03, 0.62), color: '#4fc6cb', pos: [tx, 0.555, tz] })
  for (const x of [-0.75, 0.75]) p.push({ geo: box(0.08, 1.2, 0.08), color: post, pos: [tx + x, 0.6, tz] })
  p.push({ geo: rod([tx - 0.8, 1.15, tz], [tx + 0.8, 1.15, tz], 0.035, 0.035, 5), color: '#a9b45e' })
  for (const x of [-0.3, 0.3]) {
    p.push({ geo: rod([tx + x, 1.15, tz], [tx + x, 0.72, tz], 0.008, 0.008, 3), color: '#3a2a20' })
    p.push({ geo: cyl(0.2, 0.15, 0.24, 10), color: '#8a6a3e', pos: [tx + x, 0.6, tz] })
    for (let i = 0; i < 4; i++) p.push({ geo: sph(0.055, 6, 5), color: '#f3ecdf', pos: [tx + x - 0.07 + (i % 2) * 0.14, 0.74, tz - 0.06 + Math.floor(i / 2) * 0.12] })
  }
  // a red lantern on the front post, the red-felt bench out front
  glow.push({ geo: sph(0.22, 10, 8), glow: true, color: '#ff6a3a', intensity: 2.4, pos: [1.95, 1.95, 1.2], scale: [1, 1.3, 1] })
  p.push({ geo: cyl(0.15, 0.15, 0.06, 8), color: C.black, pos: [1.95, 2.25, 1.2] }, { geo: cyl(0.15, 0.15, 0.06, 8), color: C.black, pos: [1.95, 1.65, 1.2] })
  p.push({ geo: box(1.8, 0.1, 0.55), color: C.cedar, pos: [1.0, 0.44, 2.55] })
  p.push({ geo: box(1.82, 0.03, 0.57), color: '#c0392b', pos: [1.0, 0.505, 2.55] })
  for (const x of [0.25, 1.75]) p.push({ geo: box(0.08, 0.42, 0.45), color: C.cedarD, pos: [x, 0.21, 2.55] })
  // straw-wrapped sake casks stacked by the stall's side
  for (const [x, y, z] of [
    [2.75, 0, -0.35],
    [2.75, 0, 0.35],
    [2.75, 0.62, 0],
  ] as const) {
    p.push({ geo: cyl(0.3, 0.3, 0.6, 12), color: '#d8c49a', pos: [x, y + 0.3, z] })
    for (const dy of [0.12, 0.48]) p.push({ geo: cyl(0.31, 0.31, 0.05, 12, true), color: '#5a4030', pos: [x, y + dy, z] })
    p.push({ geo: box(0.3, 0.26, 0.02), color: y > 0 ? '#2c3e6b' : '#a8282a', pos: [x + 0.06, y + 0.3, z + 0.3], rot: [0, 0.2, 0] })
  }
  return [...p, ...glow]
}

/** Transform a set of parts by (x, z, yaw) and merge into an existing parts list's geometry list. */
export function placed(parts: Part[], x: number, z: number, ry: number): Prop {
  const prop = buildProp(parts)
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1))
  prop.solid?.applyMatrix4(m)
  prop.glow?.applyMatrix4(m)
  return prop
}

/** Merge several props (solid with solid, glow with glow). */
export function mergeProps(list: Prop[]): Prop {
  const solids = list.map((p) => p.solid).filter((g): g is THREE.BufferGeometry => !!g)
  const glows = list.map((p) => p.glow).filter((g): g is THREE.BufferGeometry => !!g)
  return { solid: solids.length ? mergeAll(solids) : null, glow: glows.length ? mergeAll(glows) : null }
}

// ---------------------------------------------------------------------------------------------------------
// Water: pools (fixed levels on the flat pad), spills, the falls, the tub

export function waterGeos(spills: [number, number][]) {
  const { water, rims } = buildPools(POI_POOLS, spills, () => 0)
  const tub = paint(new THREE.CircleGeometry(POI_TUB.r - 0.08, 20).rotateX(-Math.PI / 2).translate(POI_TUB.x, POI_TUB.deck + 0.72, POI_TUB.z), '#3fc1c9')
  tub.deleteAttribute('uv')
  return { water: mergeAll([water!, ...fallGeo(), tub]), rims: rims! }
}

/** The paved courtyard round the pools and the entrance, as a flat flagstone decal (uv in metres / 3.5). */
export function courtyard() {
  const g = new THREE.CircleGeometry(1, 48)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const a = Math.atan2(z, x)
    const r = Math.hypot(x, z) > 0.5 ? 1 + 0.06 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 11) : 1
    p.setXYZ(i, x * 19 * r, 0.04, z * 15 * r + 3)
  }
  const plaza = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2).translate(0, 0.045, 28)
  const lane = new THREE.PlaneGeometry(4.6, 10).rotateX(-Math.PI / 2).translate(0, 0.042, 37)
  // a path of flagstones to the egg stall and one to the ryokan door
  const strips: THREE.BufferGeometry[] = []
  const strip = (a: [number, number], b: [number, number], w: number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    strips.push(
      new THREE.PlaneGeometry(w, len)
        .rotateX(-Math.PI / 2)
        .rotateY(Math.atan2(b[0] - a[0], b[1] - a[1]))
        .translate((a[0] + b[0]) / 2, 0.043, (a[1] + b[1]) / 2),
    )
  }
  const st = stallToPoi(0.3, 3.2)
  strip([6, 20], st, 2.4)
  strip([-20.4, -7.6], [-24.9, -12.6], 2.2)
  const out = mergeAll([g, plaza, lane, ...strips])
  const q = out.attributes.position, uv = new Float32Array(q.count * 2)
  for (let i = 0; i < q.count; i++) uv.set([q.getX(i) / 3.5, q.getZ(i) / 3.5], i * 2)
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return out
}

// ---------------------------------------------------------------------------------------------------------
// The garden round the pad: everything kept off the courtyard, decks, buildings, pools and the cliff

const BUSY: [number, number, number][] = [
  [POI_RYOKAN.x, POI_RYOKAN.z, 9.2],
  [POI_STALL.x, POI_STALL.z, 4.6],
  [23.5, -2.8, 5.4],
  [11.8, -4.5, 6.4],
  [10.5, 3.5, 4.2],
  [-22.6, -10.2, 2.6],
]
export function busy(x: number, z: number, pad = 0) {
  if ((x / (19.5 + pad)) ** 2 + ((z - 3) / (15.5 + pad)) ** 2 < 1) return true
  if (Math.abs(x) < 8.5 + pad && z > 7 && z < 44) return true
  if (x > -21 - pad && x < -8 + pad && z > -11.5 - pad && z < 7.5 + pad) return true
  if (Math.abs(x) < 18.6 + pad && z < cliffFront(x) + 1.7 + pad && z > cliffFront(x) - 6.8 - pad) return true
  for (const [bx, bz, r] of BUSY) if (Math.hypot(x - bx, z - bz) < r + pad) return true
  return Math.hypot(x, z) > 42
}

const it = (x: number, z: number, ry = 0, s = 1, y = 0): Item => ({ x, y, z, ry, s })

export function garden() {
  const rand = rng(4242)
  const keep = (list: Item[], pad: number) => list.filter((i) => !busy(i.x, i.z, pad))
  const bamboo: Item[][] = [[], [], []]
  const grove = [
    [-14.5, -23.5], [-9.5, -25.5], [-4, -24.2], [1.5, -25.4], [6.8, -23.8], [11.6, -24.6], [16.2, -21.2], [20.5, -17],
    [26.5, -12.5], [31, -5], [33.5, 4], [30.5, 13.5], [26, 21.5], [-33.5, -6], [-35.5, 3], [-32, 12.5], [-26.5, 20.5],
    [-19.5, -29.5], [-36, -16], [-12, 30], [14, 29],
  ]
  grove.forEach(([x, z], i) => bamboo[i % 3].push(it(x + (rand() - 0.5), z + (rand() - 0.5), rand() * 6, 0.9 + rand() * 0.25, -0.15)))
  const maples: Item[][] = [[], []]
  ;[
    [14.5, 16.5], [-12.6, 15.2], [-22.5, 11.5], [25.5, -12.5], [17.6, -15.6], [9.5, 22.5], [-9.8, 24.5], [27.5, 6.5], [-30.5, -1.5], [-6.6, -21.6],
  ].forEach(([x, z], i) => maples[i % 2].push(it(x, z, rand() * 6, 0.85 + rand() * 0.25, -0.15)))
  const pines = [
    [-8.5, -34], [8, -33.5], [-24, -30.5], [23, -28.5], [-38.5, -7], [38.5, -3], [-37.5, 12], [37, 15], [-25, 31], [25, 30.5], [0, -36.5], [-16, -35],
  ].map(([x, z]) => it(x, z, rand() * 6, 0.7 + rand() * 0.3, -0.2))
  const boulders = [
    [-17.5, 21], [16.5, 23.5], [33, -12], [-29.5, -26], [29, -21], [-39, 4], [36.5, 7.5], [-21.5, 27.5], [21, 27], [-3, -29.5], [12, -30],
    [30.5, 19], [-35, 19.5], [-13.5, -31.5], [34.5, -15.5], [-28.5, 26], [27.5, -24.5], [-36.5, -11], [13.5, 34], [-12.5, 35],
  ].map(([x, z]) => {
    const s = 0.9 + rand() * 0.9
    return { ...it(x, z, rand() * 6, s, -0.2 * s), sy: s * (0.75 + rand() * 0.4), color: rand() < 0.5 ? '#4d4845' : '#5c5651' }
  })
  const ferns: Item[] = [], moss: Item[] = []
  for (let k = 0; k < 1400 && (ferns.length < 84 || moss.length < 64); k++) {
    const a = rand() * Math.PI * 2, r = 12 + rand() * 30
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    if (busy(x, z, 0.4)) continue
    if (rand() < 0.56) {
      if (ferns.length < 84) ferns.push(it(x, z, rand() * 6, 0.8 + rand() * 0.6, -0.05))
    } else if (moss.length < 64) moss.push(it(x, z, rand() * 6, 0.8 + rand() * 0.8, -0.08))
  }
  // and off the railway: Steam Hollow halt's reserve reaches the garden's arrival side (train.md §4.8). The props'
  // geometry boxes (local x0, x1, z0, z1 at scale 1), turned into the world with the POI:
  const yaw = faceTreeYaw(POI_HOUR)
  const rail = <T extends Item>(list: T[], b: LocalBox) =>
    list.filter((i) => {
      const [x, z] = poiToWorld(i.x, i.z)
      return itemClear({ ...i, x, z, ry: (i.ry ?? 0) + yaw }, b)
    })
  const BAMBOO: LocalBox[] = [[-2.64, 2.46, -2.16, 2.04], [-2.58, 2.04, -2.72, 2.16], [-2.27, 2.58, -2.29, 2.47]]
  const MAPLE: LocalBox[] = [[-4.45, 4.26, -3.96, 3.96], [-3.99, 4.65, -4.14, 3.66]]
  return {
    bamboo: bamboo.map((l, i) => rail(keep(l, 0), BAMBOO[i])),
    maples: maples.map((l, i) => rail(keep(l, 0), MAPLE[i])),
    pines: rail(keep(pines, 0), [-3.89, 3.85, -3.9, 3.87]),
    boulders: rail(keep(boulders, 0), [-1.09, 1.1, -1.06, 1.01]),
    ferns: rail(ferns, [-0.81, 0.82, -0.73, 0.72]),
    moss: rail(moss, [-0.85, 1.05, -0.75, 0.75]),
  }
}
