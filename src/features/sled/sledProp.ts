/**
 * The red sled (sled.md §5 "Red sled"): one merged, vertex-coloured geometry of about 300 triangles. Three red deck
 * planks on two red runners that curl up at the nose, steel-dark runner soles, dark struts and nose bar, and a cream
 * rope from the nose bar back to where a seated rider's hands hold it (Avatar.tsx's sled pose: hands 0.39 m ahead of
 * the root at +0.66, x ±0.41).
 *
 * Frame: the snow at y 0, the nose toward −Z (so an object yaw equals a player yaw), the deck's centre at the origin,
 * its top 0.2 m up. A rider's avatar root sits 0.3 m behind the centre (`SEAT_BACK`) and 0.05 m over the snow.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** The deck's top over the snow, and the rider's root behind the sled's centre and over the snow. */
export const DECK_TOP = 0.2
export const SEAT_BACK = 0.3
export const ROOT_UP = DECK_TOP - 0.15

const RED = '#b8312b'
const PLANKS = ['#c23a31', '#b5302a', '#c94137']
const DARK = '#4a3628'
const STEEL = '#3b3f45'
const ROPE = '#e8dcc0'

const _c = new THREE.Color()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const n = g.attributes.position.count
  const c = new Float32Array(n * 3)
  _c.set(color)
  for (let i = 0; i < n; i++) c.set([_c.r, _c.g, _c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  // keep only what every part has, so the parts merge
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k)
  return g.index ? g.toNonIndexed() : g
}

/** A box w × h × d centred at (x, y, z). */
export function box(w: number, h: number, d: number, x: number, y: number, z: number, color: string): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return paint(g, color)
}

/** A square bar of side `t` from a to b. */
function bar(a: [number, number, number], b: [number, number, number], t: number, color: string): THREE.BufferGeometry {
  _a.set(...a)
  _b.set(...b)
  const len = _a.distanceTo(_b)
  const g = new THREE.BoxGeometry(t, len, t)
  _q.setFromUnitVectors(UP, _b.clone().sub(_a).normalize())
  _m.compose(_a.clone().add(_b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1))
  g.applyMatrix4(_m)
  return paint(g, color)
}

let cached: THREE.BufferGeometry | null = null

/** The sled's geometry, built once and shared (never dispose it). */
export function sledGeometry(): THREE.BufferGeometry {
  if (cached) return cached
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const x = s * 0.21
    // runner, its steel sole, the curl at the nose
    parts.push(box(0.04, 0.05, 1.04, x, 0.035, 0.02, RED))
    parts.push(box(0.03, 0.012, 1.04, x, 0.006, 0.02, STEEL))
    parts.push(bar([x, 0.03, -0.48], [x, 0.17, -0.66], 0.04, RED))
    parts.push(bar([x, 0.17, -0.66], [x, 0.3, -0.6], 0.04, RED))
    // struts
    for (const z of [-0.36, 0, 0.36]) parts.push(box(0.04, 0.13, 0.04, x, 0.115, z, DARK))
  }
  // the deck: three planks along the sled
  PLANKS.forEach((col, i) => parts.push(box(0.15, 0.03, 0.96, (i - 1) * 0.157, DECK_TOP - 0.015, 0.02, col)))
  // the nose bar between the curls, and the rope back to the rider's hands
  parts.push(box(0.5, 0.04, 0.04, 0, 0.29, -0.6, DARK))
  for (const s of [-1, 1]) {
    const hx = s * 0.4, hy = ROOT_UP + 0.66, hz = SEAT_BACK - 0.39
    const mx = s * 0.33, my = 0.42, mz = -0.42
    parts.push(bar([s * 0.22, 0.29, -0.6], [mx, my, mz], 0.018, ROPE))
    parts.push(bar([mx, my, mz], [hx, hy, hz], 0.018, ROPE))
  }
  const g = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  if (!g) throw new Error('sled geometry')
  g.computeBoundingSphere()
  cached = g
  return g
}

let mat: THREE.MeshStandardMaterial | null = null
/** The sled's material (vertex colours, a little sheen on the paint). Shared; never dispose it. */
export function sledMaterial(): THREE.MeshStandardMaterial {
  return (mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 }))
}
