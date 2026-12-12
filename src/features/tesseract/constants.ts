/**
 * The tesseract feature's numbers (tesseract.md §4): where the library stands, its secret door, the exit, and the
 * pocket, which hangs 400 m under the library in the library's own frame (pocket-local = POI-local, moved down).
 * Pure: three and the world's pure modules only, so the main bundle (entry, the door) and the pocket chunk share it.
 */
import * as THREE from 'three'
import { clockPos, faceTreeYaw } from '../../lib/config'
import { groundHeight } from '../../world/shape'
import { READING_ROOM, SECRET } from '../../world/sectors/library/poi'

// ---- the library's frame ----------------------------------------------------------------------------------------
const [CX, CZ] = clockPos(4)
/** The yaw that turns the library's local +z toward the tree (Pois.tsx turns its group by it). */
export const POI_YAW = faceTreeYaw(4)
const COS = Math.cos(POI_YAW), SIN = Math.sin(POI_YAW)
/** The pad's centre and ground (Pois.tsx's `poiCenter`). */
export const POI = { x: CX, y: groundHeight(CX, CZ), z: CZ }
/** How far below the library the pocket hangs. */
export const POCKET_DROP = 400

/** POI-local (x, y, z) to world, written to `out`; `drop` moves it down (POCKET_DROP for pocket-local points). */
export function toWorld(lx: number, ly: number, lz: number, out: THREE.Vector3, drop = 0): THREE.Vector3 {
  return out.set(POI.x + lx * COS + lz * SIN, POI.y + ly - drop, POI.z - lx * SIN + lz * COS)
}
/** World (x, y, z) to POI-local, written to `out`; `drop` as in toWorld (so a pocket point comes back pocket-local). */
export function toLocal(x: number, y: number, z: number, out: THREE.Vector3, drop = 0): THREE.Vector3 {
  const dx = x - POI.x, dz = z - POI.z
  return out.set(dx * COS - dz * SIN, y - POI.y + drop, dx * SIN + dz * COS)
}
/** A POI-local direction turned into the world (no translation). */
export function dirToWorld(v: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set(v.x * COS + v.z * SIN, v.y, -v.x * SIN + v.z * COS)
}
/** A local yaw (0 looks along local −z, π along +z, toward the front doors) as a world yaw, and back. */
export const yawToWorld = (yaw: number) => yaw + POI_YAW
export const yawToLocal = (yaw: number) => yaw - POI_YAW

// ---- the secret door (POI-local) ----------------------------------------------------------------------------------
export const DOOR = {
  /** the gap: x ±half, up to h, front face (room side) at z front, the wall behind at z back */
  half: SECRET.half,
  h: SECRET.h,
  front: SECRET.front,
  back: SECRET.back,
  /** fully open: the leaf turned +1.25 rad (72°) about its hinge */
  open: 1.25,
  /** the lever book tips from its rest to this, then the leaf swings */
  leverTilt: (30 * Math.PI) / 180,
  leverS: 0.25,
  swingS: 0.9,
  /** it opens once the walker is this close to the gap's foot (0, 0, front) inside the hall, and shuts past closeR */
  openR: 7,
  closeR: 9,
  /** the prompt: within r of (0, y, front) */
  prompt: { y: 1.2, r: 2.6 },
  /** walking in: the body centre at |x| < half and z < z */
  walk: { half: 0.7, z: -12.6 },
  /** after a walk-in, it re-arms once the walker has stood more than r from the gap for s seconds */
  rearm: { r: 2.2, s: 1 },
} as const

/** The reading room's floor and walls, for "inside the hall". */
export const ROOM = READING_ROOM

/** Where the walker stands after stepping out (POI-local feet): 2 m in front of the open shelf, facing the room. */
export const EXIT = { x: 0, y: READING_ROOM.floor, z: -10.9, yaw: Math.PI, pitch: -0.05 }

// ---- the pocket (pocket-local) ----------------------------------------------------------------------------------
/** The arrival: the unfold drifts from `from` to `to` over s seconds, facing +z (the home room's back wall). */
export const ARRIVE = { from: new THREE.Vector3(0, 1.6, -13.9), to: new THREE.Vector3(0, 2.0, -16.2), s: 1.6, yaw: Math.PI, pitch: 0 }
/** The home cell's door gap, pocket side: floating into it steps out (tesseract.md §4). */
export const GAP = { half: SECRET.half, y0: 0, y1: SECRET.h, z0: -13.6, z1: SECRET.front }

/** The world's env while you float (build-tesseract.md change 2): no overworld, a warm walnut haze. */
export const ENV = {
  hideWorld: true,
  fogColor: '#6e4b2c',
  fogDensity: 0.014,
  background: '#6e4b2c',
  snow: 0,
  stars: false,
  hemi: 1.1,
  sun: 0.5,
} as const

/** The entry and exit veils' warm gold. */
export const VEIL = '#f0c27a'
