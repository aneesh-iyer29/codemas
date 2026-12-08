/**
 * Shared facts about the Hot Springs POI (places/HotSprings.tsx) that the sector also needs: its pools, the
 * veranda tub and its steam. The POI has no steam mesh of its own: two plumes over its pools are fixed puffs
 * of the sector's steam and its other sources join the sector's shared puff pool (in world coordinates), so
 * the whole part stays within one 40-puff budget and the puffs gather wherever the camera is.
 *
 * POI-local frame: +Z toward the tree (the arrival side), +X toward the 8 o'clock side, pad ground at y = 0.
 */
import { clockPos, faceTreeYaw } from '../../../lib/config'
import { groundHeight } from '../../shape'
import type { PoolDef } from './pools'
import type { SteamSource } from './steam'

export const POI_HOUR = 7

/**
 * Water levels step down toward the arrival side: upper (under the falls), middle, lower, the monkeys'
 * pool, and the fenced "blood pond" (a scalding red pool you only look at).
 */
export const POI_POOLS: PoolDef[] = [
  { x: 0, z: -8.2, rx: 4.4, rz: 2.9, yaw: 0, y: 1.6, seed: 11, stone: true, scallop: 0.08, deep: '#17808f' },
  { x: -1.2, z: -2.2, rx: 4.8, rz: 3.0, yaw: 0.08, y: 0.95, seed: 23, scallop: 0.1 },
  { x: 1.2, z: 4.6, rx: 5.8, rz: 3.4, yaw: -0.05, y: 0.32, seed: 37, stone: true, scallop: 0.07 },
  { x: 10.5, z: 3.5, rx: 3.2, rz: 2.6, yaw: 0.4, y: 0.34, seed: 51, scallop: 0.12 },
  { x: 23.5, z: -2.8, rx: 3.0, rz: 2.3, yaw: 0.5, y: 0.24, seed: 63, stone: true, scallop: 0.1, deep: '#6a2a1c', mid: '#a0472e', light: '#c27650' },
]
export const POI_SPILLS: [number, number][] = [
  [0, 1],
  [1, 2],
]
/** The cedar soaking tub on the veranda deck. */
export const POI_TUB = { x: -13, z: -5, r: 1.35, deck: 0.45 }
/** The egg stall (onsen tamago) and its hot-water trough (stall-local), facing the plaza. */
export const POI_STALL = { x: 19.5, z: 11, ry: -0.95 }
const TROUGH: [number, number] = [-1.9, 1.1]
/** The ryokan (main bathhouse) at the back left, front turned toward the pools. */
export const POI_RYOKAN = { x: -27, z: -19, ry: 0.32 }

/** Stall-local (x, z) to POI-local. */
export function stallToPoi(x: number, z: number): [number, number] {
  const c = Math.cos(POI_STALL.ry), s = Math.sin(POI_STALL.ry)
  return [POI_STALL.x + x * c + z * s, POI_STALL.z - x * s + z * c]
}

const trough = stallToPoi(TROUGH[0], TROUGH[1])

/** Fixed plumes (always on, visible from afar): over the falls pool and the lower pool. */
export const POI_PLUMES: SteamSource[] = [
  { x: 0, y: 1.8, z: -8.6, size: 6.5, rise: 10, speed: 0.08, n: 3 },
  { x: 1.2, y: 0.5, z: 4.6, size: 7, rise: 9, speed: 0.075, n: 3 },
]
/** Close-up sources (shared pool); `w` makes them win over the sector's sources when you are near. */
export const POI_STEAM: SteamSource[] = [
  { x: -1.2, y: 1.1, z: -2.2, size: 4.6, rise: 6, speed: 0.11, n: 3, w: 1.6 },
  { x: 10.5, y: 0.5, z: 3.5, size: 3.8, rise: 5, speed: 0.13, n: 2, w: 1.6 },
  { x: POI_TUB.x, y: 1.3, z: POI_TUB.z, size: 2.4, rise: 4, speed: 0.15, n: 2, w: 1.6 },
  { x: 0, y: 1.9, z: -9.7, size: 3, rise: 3.5, speed: 0.22, n: 2, w: 1.6 },
  { x: 23.5, y: 0.4, z: -2.8, size: 3.8, rise: 6.5, speed: 0.12, n: 3, w: 1.6 },
  { x: trough[0], y: 0.9, z: trough[1], size: 1.4, rise: 3, speed: 0.2, n: 1, w: 1.6 },
]

/** POI-local (X, Z) to world (x, z). */
export function poiToWorld(X: number, Z: number): [number, number] {
  const [cx, cz] = clockPos(POI_HOUR)
  const yaw = faceTreeYaw(POI_HOUR)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [cx + X * c + Z * s, cz - X * s + Z * c]
}

const toWorld = (list: SteamSource[]) => {
  const [cx, cz] = clockPos(POI_HOUR)
  const base = groundHeight(cx, cz)
  return list.map((s) => {
    const [x, z] = poiToWorld(s.x, s.z)
    return { ...s, x, y: base + s.y, z }
  })
}
/** The POI's fixed plumes in world coordinates (for the sector's steam). */
export const poiPlumesWorld = () => toWorld(POI_PLUMES)
/** The POI's close-up steam sources in world coordinates (for the sector's shared puff pool). */
export const poiSteamWorld = () => toWorld(POI_STEAM)
