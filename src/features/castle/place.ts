/**
 * Where the Ice Castle stands in the world, for the castle feature: the POI's own placement (world/Pois.tsx puts its
 * group at `poiCenter`, turned by `faceTreeYaw`), and castle-local ↔ world conversions. Castle-local y is above the POI's
 * ground (hall.ts heights are above the hall's floor: add HALL.F).
 */
import * as THREE from 'three'
import { clockPos, faceTreeYaw } from '../../lib/config'
import { groundHeight } from '../../world/shape'
import { HALL } from '../../world/sectors/castle/hall'

const HOUR = 11
const [cx, cz] = clockPos(HOUR)
/** The POI's centre (world) and its yaw. */
export const CASTLE = { x: cx, y: groundHeight(cx, cz), z: cz, yaw: faceTreeYaw(HOUR) }
const cs = Math.cos(CASTLE.yaw), sn = Math.sin(CASTLE.yaw)
/** The hall's floor, world y. */
export const HALL_Y = CASTLE.y + HALL.F

/** Castle-local (y above the POI's ground) → world. */
export function castleToWorld(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(CASTLE.x + x * cs + z * sn, CASTLE.y + y, CASTLE.z - x * sn + z * cs)
}

/** World → castle-local (y above the POI's ground). */
export function worldToCastle(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const dx = x - CASTLE.x, dz = z - CASTLE.z
  return out.set(dx * cs - dz * sn, y - CASTLE.y, dx * sn + dz * cs)
}

/** A castle-local yaw (rotation about Y) as a world yaw. */
export const worldYaw = (localYaw: number) => localYaw + CASTLE.yaw

/** The walker's yaw that walks along castle-local (dx, dz): its forward is (−sin yaw, −cos yaw) in world terms. */
export function walkYaw(dx: number, dz: number): number {
  const wx = dx * cs + dz * sn, wz = -dx * sn + dz * cs
  return Math.atan2(-wx, -wz)
}
