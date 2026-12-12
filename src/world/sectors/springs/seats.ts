/**
 * The hot springs' soaking seats and the visiting monkeys' dens (springs.md §4.5–4.6), as pure data in world
 * coordinates, built once from the POI's frame (poi.ts). The soak (features/springs) seats you here and the monkeys
 * walk from the dens; P1 adds the sector's seats, and layout.ts will read them to keep static soakers off them.
 *
 * Yaws follow `player.yaw`: facing (−sin yaw, −cos yaw). Pool yaws follow pools.ts (local X at (cos, −sin)).
 */
import { clockPos, faceTreeYaw } from '../../../lib/config'
import { groundHeight } from '../../shape'
import { POI_HOUR, POI_POOLS, POI_TUB, poiToWorld } from './poi'

export interface SoakPool {
  key: string
  /** The prompt's word: "Soak in the pool" or "Soak in the tub". */
  label: 'pool' | 'tub'
  /** World centre, radii along the pool's local X and Z, and its world yaw (pools.ts' convention). */
  x: number
  z: number
  rx: number
  rz: number
  yaw: number
  /** The water's surface, world y. */
  water: number
  /** Where visiting monkeys come from and go back to (world x, z); none for the tub. */
  dens: { x: number; z: number }[]
  /** Index into POI_POOLS (the outline and lip pools.ts draws); absent for the tub. */
  poi?: number
}

export interface SoakSeat {
  id: string
  index: number
  /** Index into SOAK_POOLS. */
  pool: number
  /** World x, z of the seat, and its water's surface. */
  x: number
  z: number
  water: number
  /** Facing, in the player.yaw convention. */
  yaw: number
  /** Where you climb out (feet, world): 0.7 m past the rim, behind the seat as seen from the pool's centre (a seat at
   * the centre: the way it faces). */
  exit: { x: number; y: number; z: number }
}

const [CX, CZ] = clockPos(POI_HOUR)
const BASE = groundHeight(CX, CZ)
const POI_YAW = faceTreeYaw(POI_HOUR)

const pool = (key: string, i: number, dens: [number, number][]): SoakPool => {
  const p = POI_POOLS[i]
  const [x, z] = poiToWorld(p.x, p.z)
  return { key, label: 'pool', x, z, rx: p.rx, rz: p.rz, yaw: POI_YAW + p.yaw, water: BASE + p.y, dens: dens.map(([a, b]) => xz(a, b)), poi: i }
}
const xz = (X: number, Z: number) => {
  const [x, z] = poiToWorld(X, Z)
  return { x, z }
}

/** The POI's soaking pools, then the veranda tub (springs.md §4.5's table; the blood pond is only to look at). */
export const SOAK_POOLS: readonly SoakPool[] = (() => {
  const [tx, tz] = poiToWorld(POI_TUB.x, POI_TUB.z)
  return [
    pool('poi-upper', 0, [[6.5, -11.0]]),
    pool('poi-middle', 1, [[-7.5, -4.5]]),
    pool('poi-lower', 2, [[8.0, 9.5]]),
    pool('poi-monkey', 3, [
      [16.0, 8.5],
      [15.0, -1.5],
    ]),
    { key: 'poi-tub', label: 'tub', x: tx, z: tz, rx: POI_TUB.r, rz: POI_TUB.r, yaw: POI_YAW, water: BASE + POI_TUB.deck + 0.7, dens: [] },
  ]
})()

/** POI-local seat, its pool's key, and what it faces: a POI-local point, or `tree` (POI-local +Z). */
const TABLE: [id: string, pool: string, X: number, Z: number, to: [number, number] | 'tree'][] = [
  ['poi-lower-a', 'poi-lower', -1.6, 6.9, [0, -12]],
  ['poi-lower-b', 'poi-lower', 2.4, 6.9, [0, -12]],
  ['poi-lower-c', 'poi-lower', -3.6, 4.4, [6, 4]],
  ['poi-lower-d', 'poi-lower', 6.0, 4.2, [-4, 4]],
  ['poi-middle-a', 'poi-middle', 0.8, -0.6, 'tree'],
  ['poi-middle-b', 'poi-middle', -4.2, -2.4, [4, -2]],
  ['poi-upper-a', 'poi-upper', -2.4, -7.0, 'tree'],
  ['poi-upper-b', 'poi-upper', 2.6, -6.6, 'tree'],
  ['poi-monkey-a', 'poi-monkey', 8.4, 4.6, [10.5, 3.5]],
  ['poi-monkey-b', 'poi-monkey', 11.8, 5.4, [10.5, 3.5]],
  ['poi-tub', 'poi-tub', -13.0, -5.0, [0, -3]],
]

/** World (x, z) to a pool's local frame, unscaled. */
export function poolLocal(p: SoakPool, x: number, z: number): [number, number] {
  const dx = x - p.x
  const dz = z - p.z
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  return [dx * c - dz * s, dx * s + dz * c]
}

/** A pool-local point back to world (x, z). */
export function poolWorld(p: SoakPool, lx: number, lz: number): [number, number] {
  const c = Math.cos(p.yaw)
  const s = Math.sin(p.yaw)
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c]
}

/** How far outside the pool's ellipse (x, z) is, in metres along the ray from its centre (negative inside). */
export function rimDistance(p: SoakPool, x: number, z: number): number {
  const [lx, lz] = poolLocal(p, x, z)
  const d = Math.hypot(lx, lz)
  const r = Math.hypot(lx / p.rx, lz / p.rz)
  if (r < 1e-6) return -Math.min(p.rx, p.rz)
  return d - d / r
}

/** The normalised radius of (x, z) in the pool's ellipse: 1 on the rim. */
export function ellipseRadius(p: SoakPool, x: number, z: number): number {
  const [lx, lz] = poolLocal(p, x, z)
  return Math.hypot(lx / p.rx, lz / p.rz)
}

/** The yaw (player convention) that faces from (x, z) toward (tx, tz). */
export const yawToward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(-(tx - x), -(tz - z))

export const SOAK_SEATS: readonly SoakSeat[] = TABLE.map(([id, key, X, Z, to], index) => {
  const pi = SOAK_POOLS.findIndex((p) => p.key === key)
  const p = SOAK_POOLS[pi]
  const [x, z] = poiToWorld(X, Z)
  const [tx, tz] = to === 'tree' ? poiToWorld(X, Z + 1) : poiToWorld(to[0], to[1])
  const yaw = yawToward(x, z, tx, tz)
  // out past the rim, along the line from the pool's centre through the seat; a seat at the centre (the tub's) gets
  // out the way it faces
  let [lx, lz] = poolLocal(p, x, z)
  if (Math.hypot(lx / p.rx, lz / p.rz) < 0.2) [lx, lz] = poolLocal(p, p.x - Math.sin(yaw), p.z - Math.cos(yaw))
  const r = Math.hypot(lx / p.rx, lz / p.rz)
  const d = Math.hypot(lx, lz)
  const k = (d / r + 0.7) / d
  const [ex, ez] = poolWorld(p, lx * k, lz * k)
  return { id, index, pool: pi, x, z, water: p.water, yaw, exit: { x: ex, y: p.water, z: ez } }
})

const BY_ID = new Map(SOAK_SEATS.map((s) => [s.id, s]))

/** A seat by id, or by its index (`poi-3`, or 3) for dev starts. */
export function seatOf(v: unknown): SoakSeat | null {
  if (typeof v === 'number' && Number.isInteger(v)) return SOAK_SEATS[v] ?? null
  if (typeof v !== 'string') return null
  const byId = BY_ID.get(v)
  if (byId) return byId
  const m = /^(?:poi-)?(\d+)$/.exec(v)
  return m ? (SOAK_SEATS[Number(m[1])] ?? null) : null
}

/** The seats of pool `pi`, in table order. */
export const seatsIn = (pi: number): SoakSeat[] => SOAK_SEATS.filter((s) => s.pool === pi)
