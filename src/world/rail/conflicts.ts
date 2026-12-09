/**
 * Dev tools for the rail corridor (FEATURES.md §2.13; train.md §4.3 and §12):
 * - `buildRailMask()`, the `?railmask=1` overlay: the flat bed green, keep-outs red, blends yellow, halt reserves
 *   blue, Central's pad violet.
 * - `__codemas.rail.conflicts(W = 6)`: every mesh, instance and collider within W m of the centreline (zone 'line'),
 *   in a halt's reserve (d up to 11 along the platform, zone 'halt') or in Central's footprint (zone 'central'),
 *   grouped by part (`sector-N`, `poi-x`, `feature-x`, `spawn`, `center`, `frontier`, `forest`). Instances are tested
 *   one by one by their boxes; other meshes by their surface points (every vertex, plus a 2 m grid inside long
 *   triangles), so a merged sector mesh reports where it actually reaches the line, with the nearest point's θ and d
 *   and `n`, how many of its points are there.
 * - `__codemas.rail.heightDelta(W = 16)`: every object whose base stands where `groundHeight` and `baseHeight` differ
 *   by more than 0.1 m, within W m of the centreline (zone 'line'), in a halt's blend beyond W (out to 16 m, zone
 *   'halt', so a narrower W still covers it) or in Central's pad blend (zone 'central'): the band the census float
 *   check misses. Instances by their origins; other meshes by the surface points that sat on the old ground (within
 *   0.5 m of `baseHeight`), reporting the worst, its height against the new ground (`dy`, negative = buried) and `n`.
 * Instance boxes are axis-aligned, so a round canopy can show up to √2 × its radius out (the forest's hits are those).
 * - `__codemas.rail.warnings()`: the bed's cut, fill and grade warnings.
 * - `__codemas.rail.pose(s)`: the centreline at arc length s (rail-top x, y, z, yaw, grade; any s, it wraps), and
 *   `__codemas.rail.state(k, t?)`: train k's state (nose s, speed, stop, next stop and its eta, dwell left) at this
 *   frame's rail time or at t (k 0–3 run the timetable; 4 and 5 stand parked at Central).
 * The forest is surveyed from its full placement list, whatever the camera sees. The track itself (`feature-rail`,
 * `feature-train`), the ground, the sky, the snow, the mountains, the map's fog of war and the mask are left out, by
 * name (no size cut: a merged sector mesh hundreds of metres wide is surveyed point by point).
 */
import * as THREE from 'three'
import { baseHeight, groundHeight } from '../shape'
import { centralDist, railBlocked, railPose, railTable, railWarnings, RAIL_FLAGS, ringLength, thetaOfS, trackCoords, trackPoint } from './route'
import { railNow, trainState } from './timetable'

const MASK_HALF = 16
const COLORS = {
  flat: new THREE.Color('#3fbf5a'),
  keep: new THREE.Color('#e0413a'),
  blend: new THREE.Color('#f2cf3c'),
  halt: new THREE.Color('#3a7bea'),
  pad: new THREE.Color('#9a4ce0'),
}

/** The ?railmask=1 overlay (one mesh, dev only): a ribbon ±16 m either side of the line plus a grid over Central's pad. */
export function buildRailMask(): THREE.Group {
  const L = railTable()
  const len = ringLength()
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const xz = { x: 0, z: 0 }
  const c = new THREE.Color()
  const step = 1.5, cols = Math.round((2 * MASK_HALF) / 0.75) + 1
  const rows = Math.ceil(len / step)
  for (let r = 0; r <= rows; r++) {
    const s = (r * step) % len
    const deg = thetaOfS(s)
    const i = Math.min(3599, Math.floor(deg * 10))
    const flag = L.FLAG[i]
    for (let k = 0; k < cols; k++) {
      const d = -MASK_HALF + k * 0.75
      trackPoint(s, d, xz)
      const inner = d < 0, ad = Math.abs(d)
      const flat = inner ? L.FIN[i] : L.FOUT[i], end = inner ? L.BIN[i] : L.BOUT[i]
      const keep = 4.5 + (inner ? L.KIN[i] : L.KOUT[i])
      let a = 0.5
      if (flag & RAIL_FLAGS.PAD && centralDist(xz.x, xz.z) === 0) c.copy(COLORS.pad)
      else if (flag & RAIL_FLAGS.HALT && d >= -4.5 && d <= 11) c.copy(COLORS.halt)
      else if (ad <= flat) c.copy(COLORS.flat)
      else if (ad <= keep) c.copy(COLORS.keep)
      else if (ad < end) c.copy(COLORS.blend)
      else a = 0
      pos.push(xz.x, groundHeight(xz.x, xz.z) + 0.08, xz.z)
      col.push(c.r, c.g, c.b, a)
    }
  }
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k, b = a + cols
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  // Central's pad: the station frame (u along θ 150, v toward hour 6), 2 m cells
  const C = Math.cos((150 * Math.PI) / 180), S = Math.sin((150 * Math.PI) / 180)
  const base = pos.length / 3
  const nu = 58, nv = 42
  for (let a = 0; a <= nu; a++)
    for (let b = 0; b <= nv; b++) {
      const u = 194 + a * 2, v = -40 + b * 2
      const x = u * S + v * C, z = -u * C + v * S
      pos.push(x, groundHeight(x, z) + 0.1, z)
      col.push(COLORS.pad.r, COLORS.pad.g, COLORS.pad.b, centralDist(x, z) === 0 ? 0.35 : 0)
    }
  for (let a = 0; a < nu; a++)
    for (let b = 0; b < nv; b++) {
      const p = base + a * (nv + 1) + b, q = p + nv + 1
      idx.push(p, p + 1, q, p + 1, q + 1, q)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(idx)
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, fog: false })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  const group = new THREE.Group()
  group.name = 'railmask'
  group.add(mesh)
  return group
}

// ---- surveys ------------------------------------------------------------------------------------------------------

const PART = /^(sector-\d+|poi-[\w-]+|feature-[\w-]+|activity-[\w-]+|spawn|center|frontier|forest)$/
/** Not world geometry, or the track itself: the map's fog-of-war overlay too. */
const SKIP = new Set(['feature-rail', 'feature-train', 'railmask', 'ground', 'sky', 'snow', 'mountains', 'fog-of-war'])
/** Radii (m) the line, the halt reserves (d ≤ 11) and Central's footprint and pad blend all fall within. */
const BAND_LO = 170, BAND_HI = 340

function partOf(o: THREE.Object3D): { part: string | null; name: string; skip: boolean } {
  let name = ''
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (SKIP.has(p.name)) return { part: null, name, skip: true }
    if (!name && p.name) name = p.name
    if (PART.test(p.name)) return { part: p.name, name: name || p.name, skip: false }
  }
  return { part: null, name: name || '(unnamed)', skip: false }
}

/**
 * Where a hit stands: within W m of the centreline ('line'), in a halt's reserve ('halt'), in Central's footprint
 * ('central'), or in the corridor's own keep-out beyond W ('keep', only when W < 4.5).
 */
type Zone = 'line' | 'halt' | 'central' | 'keep'
type Hit = { part: string; name: string; kind: 'mesh' | 'instance' | 'collider'; zone: Zone; theta: number; d: number; x: number; z: number; n?: number }
const tc = { s: 0, d: 0 }
const _box = new THREE.Box3()
const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const round1 = (v: number) => Math.round(v * 10) / 10

/** Nearest signed distance (m) from an xz box to the centreline: 0 when it straddles the line. Samples corners and edges. */
function boxD(x0: number, z0: number, x1: number, z1: number) {
  let best = Infinity, sign = 0, mixed = false
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      trackCoords(x0 + ((x1 - x0) * i) / 2, z0 + ((z1 - z0) * j) / 2, tc)
      const sg = Math.sign(tc.d)
      if (sign && sg && sg !== sign) mixed = true
      if (sg) sign = sg
      if (Math.abs(tc.d) < Math.abs(best)) best = tc.d
    }
  return mixed ? 0 : best
}

/** The reserve a blocked point beyond W stands in (railBlocked at pad 0 already holds there). */
function reserveOf(x: number, z: number, d: number, pad = 0): Zone {
  if (centralDist(x, z) <= pad) return 'central'
  let a = Math.atan2(x, -z) * (1800 / Math.PI)
  if (a < 0) a += 3600
  return railTable().FLAG[Math.min(3599, a | 0)] & RAIL_FLAGS.HALT && d > 0 ? 'halt' : 'keep'
}

/** zoneOf for a point at signed distance d: null when it is neither within W nor in a reserve. */
function zoneOf(x: number, z: number, d: number, W: number): Zone | null {
  if (Math.abs(d) < W) return 'line'
  return railBlocked(x, z, 0) ? reserveOf(x, z, d) : null
}

/** True when an xz box can reach the survey band at all (by its nearest and farthest points from the tree). */
function boxInBand(b: THREE.Box3) {
  const nx = b.min.x > 0 ? b.min.x : b.max.x < 0 ? -b.max.x : 0
  const nz = b.min.z > 0 ? b.min.z : b.max.z < 0 ? -b.max.z : 0
  const far = Math.hypot(Math.max(Math.abs(b.min.x), Math.abs(b.max.x)), Math.max(Math.abs(b.min.z), Math.abs(b.max.z)))
  return Math.hypot(nx, nz) <= BAND_HI && far >= BAND_LO
}

/** A mesh's surface in world space: every vertex, plus a 2 m grid inside triangles longer than 4 m (big flat quads). */
function surfacePoints(mesh: THREE.Mesh, each: (x: number, y: number, z: number) => void) {
  const g = mesh.geometry
  const pos = g.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined
  if (!pos) return
  const mw = mesh.matrixWorld
  for (let i = 0; i < pos.count; i++) {
    _a.fromBufferAttribute(pos, i).applyMatrix4(mw)
    each(_a.x, _a.y, _a.z)
  }
  const idx = g.index
  const tris = Math.floor((idx ? idx.count : pos.count) / 3)
  for (let t = 0; t < tris; t++) {
    const k0 = t * 3
    _a.fromBufferAttribute(pos, idx ? idx.getX(k0) : k0).applyMatrix4(mw)
    _b.fromBufferAttribute(pos, idx ? idx.getX(k0 + 1) : k0 + 1).applyMatrix4(mw)
    _c.fromBufferAttribute(pos, idx ? idx.getX(k0 + 2) : k0 + 2).applyMatrix4(mw)
    const len = Math.max(_a.distanceTo(_b), _b.distanceTo(_c), _c.distanceTo(_a))
    if (len <= 4) continue
    const k = Math.ceil(len / 2)
    for (let i = 0; i <= k; i++)
      for (let j = 0; j <= k - i; j++) {
        const u = i / k, v = j / k, w = 1 - u - v
        each(_a.x * w + _b.x * u + _c.x * v, _a.y * w + _b.y * u + _c.y * v, _a.z * w + _b.z * u + _c.z * v)
      }
  }
}

type Survey = { matrices: Float32Array; count: number; index?: Uint32Array; geometries: THREE.BufferGeometry[] }
/** Every instance of an InstancedMesh as (matrix, geometry): CulledInstances' full list when it has one (see Forest). */
function forEachInstance(inst: THREE.InstancedMesh, each: (m: THREE.Matrix4, g: THREE.BufferGeometry) => void) {
  if (inst.userData.surveySkip) return
  const sv = inst.userData.survey as Survey | null | undefined
  if (sv) {
    for (let i = 0; i < sv.count; i++) {
      _m.fromArray(sv.matrices, i * 16).premultiply(inst.matrixWorld)
      each(_m, sv.geometries[(sv.index ? sv.index[i] : i) % sv.geometries.length])
    }
    return
  }
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, _m)
    _m.premultiply(inst.matrixWorld)
    each(_m, inst.geometry)
  }
}

function theta(x: number, z: number) {
  const a = (Math.atan2(x, -z) * 180) / Math.PI
  return Math.round((a < 0 ? a + 360 : a) * 10) / 10
}

type V = { x: number; y: number; z: number }
type Dev = {
  scene?: THREE.Scene
  world?: { forEachCollider(cb: (c: { handle: number; translation(): V; halfExtents(): V | null | undefined; radius(): number | null | undefined }) => void): void }
  colliderStates?: Map<number, { object: THREE.Object3D }>
}
const dev = () => (globalThis as unknown as { __codemas?: Dev }).__codemas

/**
 * Every mesh, instance and collider within W m of the centreline, in a halt's reserve or in Central's footprint, by
 * part. FEATURES §2.13's rules: props ≥ 3.5 m from the centreline, colliders ≥ 4.5 m, trees and buildings ≥ 6 m,
 * nothing in a reserve; owners clear or explain every hit.
 */
export function conflicts(W = 6) {
  const scene = dev()?.scene
  if (!scene) return null
  scene.updateMatrixWorld()
  const hits: Hit[] = []
  const push = (o: THREE.Object3D, kind: Hit['kind'], zone: Zone, d: number, x: number, z: number, n?: number) => {
    const p = partOf(o)
    if (p.skip) return
    hits.push({ part: p.part ?? '(world)', name: p.name, kind, zone, theta: theta(x, z), d: round1(d), x: round1(x), z: round1(z), ...(n !== undefined ? { n } : {}) })
  }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry || partOf(o).skip) return
    const inst = o as THREE.InstancedMesh
    if (inst.isInstancedMesh) {
      forEachInstance(inst, (m, g) => {
        if (!g.boundingBox) g.computeBoundingBox()
        if (!g.boundingBox) return
        _box.copy(g.boundingBox).applyMatrix4(m)
        if (!boxInBand(_box)) return
        const x0 = _box.min.x, z0 = _box.min.z, x1 = _box.max.x, z1 = _box.max.z
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
        const d = boxD(x0, z0, x1, z1)
        if (Math.abs(d) < W) return push(o, 'instance', 'line', d, cx, cz)
        // beyond W: a reserve when any of the box's corners, edge midpoints or centre is blocked
        for (let i = 0; i <= 2; i++)
          for (let j = 0; j <= 2; j++) {
            const x = x0 + ((x1 - x0) * i) / 2, z = z0 + ((z1 - z0) * j) / 2
            if (railBlocked(x, z, 0)) {
              trackCoords(x, z, tc)
              return push(o, 'instance', reserveOf(x, z, tc.d), d, cx, cz)
            }
          }
      })
      return
    }
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (!mesh.geometry.boundingBox) return
    _box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    if (!boxInBand(_box)) return
    const acc: Partial<Record<Zone, { n: number; best: number; d: number; x: number; z: number }>> = {}
    surfacePoints(mesh, (x, _y, z) => {
      const r = Math.hypot(x, z)
      if (r < BAND_LO || r > BAND_HI) return
      trackCoords(x, z, tc)
      const zone = zoneOf(x, z, tc.d, W)
      if (!zone) return
      const a = (acc[zone] ??= { n: 0, best: Infinity, d: 0, x: 0, z: 0 })
      a.n++
      if (Math.abs(tc.d) < a.best) {
        a.best = Math.abs(tc.d)
        a.d = tc.d
        a.x = x
        a.z = z
      }
    })
    for (const [zone, a] of Object.entries(acc)) if (a) push(o, 'mesh', zone as Zone, a.d, a.x, a.z, a.n)
  })
  const states = dev()?.colliderStates
  dev()?.world?.forEachCollider((c) => {
    const t = c.translation()
    const he = c.halfExtents()
    const ext = he ? Math.hypot(he.x, he.z) : (c.radius() ?? 0)
    if (ext > 100) return // the ground trimesh and other world-sized shapes
    const r = Math.hypot(t.x, t.z)
    if (r + ext < BAND_LO || r - ext > BAND_HI) return
    trackCoords(t.x, t.z, tc)
    const d = Math.sign(tc.d) * Math.max(0, Math.abs(tc.d) - ext)
    const zone: Zone | null = Math.abs(d) < W ? 'line' : railBlocked(t.x, t.z, ext) ? reserveOf(t.x, t.z, tc.d, ext) : null
    if (!zone) return
    const obj = states?.get(c.handle)?.object
    if (obj) push(obj, 'collider', zone, d, t.x, t.z)
    else hits.push({ part: '(world)', name: `collider ${c.handle}`, kind: 'collider', zone, theta: theta(t.x, t.z), d: round1(d), x: round1(t.x), z: round1(t.z) })
  })
  return group(hits)
}

/** Fractional-free bin index of a point, for its flags. */
function binAt(x: number, z: number) {
  let a = Math.atan2(x, -z) * (1800 / Math.PI)
  if (a < 0) a += 3600
  return Math.min(3599, a | 0)
}

/**
 * Every object whose base stands where the rail moved the ground by more than 0.1 m, by part: within W m of the
 * centreline, within its bin's own blend wherever that is wider (a halt's outer side, 16 m, so a brief's
 * `heightDelta(14)` still covers it), and in Central's pad blend (up to 12 m from its footprint, however far that is
 * from the line). W defaults to 16, the widest blend.
 */
export function heightDelta(W = 16) {
  const scene = dev()?.scene
  if (!scene) return null
  scene.updateMatrixWorld()
  const L = railTable()
  /** The point's zone if the rail can have moved its ground (null if not); sets tc. */
  const bandZone = (x: number, z: number): Zone | null => {
    const r = Math.hypot(x, z)
    if (r < BAND_LO || r > BAND_HI) return null
    trackCoords(x, z, tc)
    const i = binAt(x, z), ad = Math.abs(tc.d)
    if (ad < W) return 'line'
    if (ad < (tc.d >= 0 ? L.BOUT[i] : L.BIN[i])) return L.FLAG[i] & RAIL_FLAGS.HALT ? 'halt' : 'line'
    return L.FLAG[i] & RAIL_FLAGS.PAD && centralDist(x, z) < 12 ? 'central' : null
  }
  const hits: (Hit & { delta: number; dy: number; y?: number })[] = []
  const push = (o: THREE.Object3D, kind: Hit['kind'], zone: Zone, x: number, y: number, z: number, d: number, delta: number, ground: number, n?: number) => {
    const p = partOf(o)
    if (p.skip) return
    hits.push({
      part: p.part ?? '(world)', name: p.name, kind, zone, theta: theta(x, z), d: round1(d), x: round1(x), z: round1(z),
      delta: Math.round(delta * 100) / 100, dy: Math.round((y - ground) * 100) / 100,
      ...(kind === 'mesh' ? { y: Math.round(y * 100) / 100, n } : {}),
    })
  }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry || partOf(o).skip) return
    const inst = o as THREE.InstancedMesh
    if (inst.isInstancedMesh) {
      forEachInstance(inst, (m) => {
        m.decompose(_p, _q, _s)
        const zone = bandZone(_p.x, _p.z)
        if (!zone) return
        const d = tc.d, ground = groundHeight(_p.x, _p.z), delta = ground - baseHeight(_p.x, _p.z)
        if (Math.abs(delta) > 0.1) push(o, 'instance', zone, _p.x, _p.y, _p.z, d, delta, ground)
      })
      return
    }
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (!mesh.geometry.boundingBox) return
    _box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    if (!boxInBand(_box)) return
    // the surface points that sat on the old ground; the worst of them stands for the mesh
    let n = 0, worst = 0, wx = 0, wy = 0, wz = 0, wd = 0, wg = 0
    let wzone: Zone = 'line'
    surfacePoints(mesh, (x, y, z) => {
      const zone = bandZone(x, z)
      if (!zone) return
      const d = tc.d, base = baseHeight(x, z)
      if (Math.abs(y - base) > 0.5) return
      const ground = groundHeight(x, z), delta = ground - base
      if (Math.abs(delta) <= 0.1) return
      n++
      if (Math.abs(delta) > Math.abs(worst)) {
        worst = delta
        wx = x
        wy = y
        wz = z
        wd = d
        wg = ground
        wzone = zone
      }
    })
    if (n) push(o, 'mesh', wzone, wx, wy, wz, wd, worst, wg, n)
  })
  return group(hits)
}

function group<T extends Hit>(hits: T[]) {
  const by: Record<string, T[]> = {}
  const zones: Partial<Record<Zone, number>> = {}
  for (const h of hits) {
    ;(by[h.part] ??= []).push(h)
    zones[h.zone] = (zones[h.zone] ?? 0) + 1
  }
  return { count: hits.length, zones, byPart: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { count: v.length, hits: v }])) }
}

if (import.meta.env?.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const pose = (s: number) => railPose(s, { x: 0, y: 0, z: 0, yaw: 0, grade: 0 })
  const state = (k: number, t = railNow()) => trainState(k, t, { k, frontS: 0, speed: 0, stop: -1, nextStop: -1, etaNext: 0, dwellLeft: 0 })
  w.__codemas = { ...w.__codemas, rail: { conflicts, heightDelta, warnings: railWarnings, pose, state } }
}
