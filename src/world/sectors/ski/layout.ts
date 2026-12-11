/**
 * Placement helpers for the ski sector (3 o'clock). Its centre line is the world +X axis, so a place is
 * given as (r, lat): r = distance from the tree, lat = metres across the centre line (+ = clockwise, toward
 * the 4 o'clock woods = world +Z). Everything here is deterministic.
 */
import * as THREE from 'three'
import { PLAY_RADIUS } from '../../../lib/config'
import { groundHeight, rng } from '../../shape'
import { polar } from '../frame'

export const DEG = Math.PI / 180
export const HOUR = 3

/** World position (with ground height y) at radius r and `lat` metres across the centre line. */
export const P = (r: number, lat: number) => polar(HOUR, r, lat / r)

/** Yaw that turns a prop's local +Z downhill toward the tree (along the fall line). */
export const yawDown = (x: number, z: number) => Math.atan2(-x, -z)

const _n = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _qy = new THREE.Quaternion()
const _e = new THREE.Euler()
const _up = new THREE.Vector3(0, 1, 0)
const _yAxis = new THREE.Vector3(0, 1, 0)

/** The terrain normal at (x, z) (measured over ±e m). */
function groundNormal(x: number, z: number, e = 1, out = _n) {
  const gx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e)
  const gz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e)
  return out.set(-gx, 1, -gz).normalize()
}

/**
 * Euler angles (XYZ, as Item expects) for a prop turned to `yaw` and tilted by `k` (0..1) of the way onto
 * the slope at (x, z): k = 1 lies flat on the snow (moguls, tracks, skis), small k leans posts slightly.
 */
export function onSlope(x: number, z: number, yaw: number, k = 1, e = 1) {
  const n = groundNormal(x, z, e)
  if (k !== 1) n.lerp(_up, 1 - k).normalize()
  _q.setFromUnitVectors(_up, n)
  _qy.setFromAxisAngle(_yAxis, yaw)
  _q.multiply(_qy)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

/** Lowest ground height under a disc (to sink a building so no side floats). */
export function minGround(x: number, z: number, rad: number) {
  let m = groundHeight(x, z)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    m = Math.min(m, groundHeight(x + Math.cos(a) * rad, z + Math.sin(a) * rad))
  }
  return m
}

/** Ground.tsx's grid: 440 cells across 2·(PLAY_RADIUS + 320) m (4 m), each split along u + w = 1. */
const MESH = { cell: (2 * (PLAY_RADIUS + 320)) / 440, origin: -(PLAY_RADIUS + 320) }
/** The drawn ground's height at (x, z): the 4 m mesh's facet, which cuts under the true ground on rounded tops. */
export function meshH(x: number, z: number) {
  const fx = (x - MESH.origin) / MESH.cell, fz = (z - MESH.origin) / MESH.cell
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, w = fz - iz
  const at = (i: number, k: number) => groundHeight(MESH.origin + i * MESH.cell, MESH.origin + k * MESH.cell)
  if (u + w <= 1) {
    const a = at(ix, iz)
    return a + (at(ix + 1, iz) - a) * u + (at(ix, iz + 1) - a) * w
  }
  const c = at(ix + 1, iz + 1)
  return c + (at(ix, iz + 1) - c) * (1 - u) + (at(ix + 1, iz) - c) * (1 - w)
}

/**
 * The lowest drawn ground under a prop's feet at local (x, z) points, the prop at (x, z) turned to yaw: seat it there
 * and none floats. `top` is the surface to seat on: the ground's mesh, or the groomed decal over it (groomedCells.ts).
 */
export function lowestDrawn(x: number, z: number, yaw: number, feet: readonly (readonly [number, number])[], top: (x: number, z: number) => number = meshH) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  let m = Infinity
  for (const [lx, lz] of feet) m = Math.min(m, top(x + lx * c + lz * s, z - lx * s + lz * c))
  return m
}

/** Points every `step` m along a polyline of (r, lat) pairs → world [x, z]. */
export function rlLine(pts: [number, number][]): [number, number][] {
  return pts.map(([r, lat]) => {
    const p = P(r, lat)
    return [p.x, p.z]
  })
}

/** A seeded random source (shape.rng) with helpers. */
export function rand(seed: number) {
  const f = rng(seed)
  return { next: f, range: (a: number, b: number) => a + (b - a) * f(), pick: <T,>(arr: readonly T[]) => arr[Math.floor(f() * arr.length) % arr.length] }
}

/** Local → world for a frame at (x, z) turned by yaw (local +Z → the yaw direction). */
export function frameAt(x: number, z: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as [number, number]
}
