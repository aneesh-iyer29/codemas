/**
 * Small helpers for the castle sector: the exact height of the drawn ground mesh (it has a vertex every 4 m,
 * so props and ground sheets placed on it never hover or sink on slopes), the sector's polar frame, seeded
 * randomness and orientation helpers.
 */
import * as THREE from 'three'
import { groundHeight, rng } from '../../shape'
import { at, CW, OUT } from '../biomes/castle'
import { PLAY_RADIUS } from '../../../lib/config'

export { rng }
export const D2R = Math.PI / 180

// The ground is a PlaneGeometry(SIZE, SIZE, SEG, SEG) rotated flat: vertices every 4 m from -880, each cell
// split along the diagonal from (x0, z1) to (x1, z0). Reproduce its surface so things sit exactly on it.
const SIZE = 2 * (PLAY_RADIUS + 320)
const SEG = 440
const STEP = SIZE / SEG
const HALF = SIZE / 2
const cache = new Map<number, number>()
function vert(i: number, j: number) {
  const k = i * 4096 + j
  let h = cache.get(k)
  if (h === undefined) {
    h = groundHeight(-HALF + i * STEP, -HALF + j * STEP)
    cache.set(k, h)
  }
  return h
}
/** Height of the drawn (and walked) ground mesh at (x, z). */
export function meshY(x: number, z: number) {
  const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP
  const i = Math.floor(fx), j = Math.floor(fz)
  const u = fx - i, v = fz - j
  if (u + v <= 1) {
    const h00 = vert(i, j)
    return h00 + (vert(i + 1, j) - h00) * u + (vert(i, j + 1) - h00) * v
  }
  const h11 = vert(i + 1, j + 1)
  return h11 + (vert(i, j + 1) - h11) * (1 - u) + (vert(i + 1, j) - h11) * (1 - v)
}
/** Slope of the mesh (degrees) and its gradient. */
export function meshSlope(x: number, z: number) {
  const e = 1.2
  const gx = (meshY(x + e, z) - meshY(x - e, z)) / (2 * e)
  const gz = (meshY(x, z + e) - meshY(x, z - e)) / (2 * e)
  return { deg: (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI, gx, gz }
}
/** Lowest mesh height under a disc (for props that must not float on any side). */
export function minY(x: number, z: number, rad: number) {
  let m = meshY(x, z)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    m = Math.min(m, meshY(x + Math.cos(a) * rad, z + Math.sin(a) * rad))
  }
  return m
}

export { at, CW, OUT }
/** World point at radial distance `u` along the centre line and `v` m clockwise of it. */
export const uv = (u: number, v: number): [number, number] => [OUT[0] * u + CW[0] * v, OUT[1] * u + CW[1] * v]
/** Polar coordinates of a world point in this sector: r and offDeg. */
export function polarOf(x: number, z: number) {
  const r = Math.hypot(x, z)
  const u = x * OUT[0] + z * OUT[1], v = x * CW[0] + z * CW[1]
  return { r, off: Math.atan2(v, u) / D2R }
}

/** Yaw that turns local +Z toward (tx, tz). */
export const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
/** Yaw of the sector's outward direction (local +Z pointing away from the tree). */
export const YAW_OUT = Math.atan2(OUT[0], OUT[1])

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _n = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
/** Euler (XYZ, as Item uses) for a yaw, then tilted so local +Y follows the mesh normal by `follow` (0..1). */
export function onSlope(x: number, z: number, yaw: number, follow = 1) {
  const s = meshSlope(x, z)
  _n.set(-s.gx * follow, 1, -s.gz * follow).normalize()
  _q.setFromUnitVectors(_up, _n)
  _q2.setFromEuler(_e.set(0, yaw, 0))
  _q.multiply(_q2)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}
/** Euler (XYZ) for yaw, then pitch about the local X and roll about the local Z. */
export function orient(yaw: number, pitch = 0, roll = 0) {
  _e.set(pitch, yaw, roll, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

/** Transform a local offset (lx, ly, lz) of a thing at (x, y, z) turned by yaw into world coordinates. */
export function local(x: number, y: number, z: number, yaw: number, lx: number, ly: number, lz: number): [number, number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [x + lx * c + lz * s, y + ly, z - lx * s + lz * c]
}

/** Pick from a list with a 0..1 number. */
export const pick = <T,>(list: readonly T[], t: number) => list[Math.min(list.length - 1, Math.floor(t * list.length))]
