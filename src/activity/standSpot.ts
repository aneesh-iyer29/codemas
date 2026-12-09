/**
 * Stand spots (FEATURES.md §2.8): where a capsule can stand, from the Rapier world, plus the soft blockers (water,
 * ice, the rail bed) that rule a spot out. Also holds the player's physics handle, bound by the driver.
 */
import type RAPIER from '@dimforge/rapier3d-compat' // the default export, as @react-three/rapier types `rapier`
import * as THREE from 'three'
import { groundHeight } from '../world/shape'

/** The player's capsule: half-height and radius, and the eye above the feet (player.pos = feet + EYE). */
export const CAPSULE_HALF = 0.5
export const CAPSULE_R = 0.38
export const EYE = 1.6
/** Capsule centre above the feet. */
export const CENTER_UP = CAPSULE_HALF + CAPSULE_R

export type PhysicsHandle = {
  world: RAPIER.World
  rapier: typeof RAPIER
  body: RAPIER.RigidBody
  collider: RAPIER.Collider
  controller: RAPIER.KinematicCharacterController
}
let handle: PhysicsHandle | null = null
/** @internal driver */
export function bindPhysics(h: PhysicsHandle | null) {
  handle = h
  probe = null
  ray = null
}
/** @internal the bound player physics, or null before the player exists (or in a bare shot). */
export function physics(): PhysicsHandle | null {
  return handle
}

const softBlockers = new Set<(x: number, z: number) => boolean>()
/** A soft blocker (water, ice, the rail bed): spots where `test(x, z)` is true are never stand spots. */
export function registerSoftBlocker(test: (x: number, z: number) => boolean): () => void {
  softBlockers.add(test)
  return () => {
    softBlockers.delete(test)
  }
}
/** Whether a soft blocker covers (x, z). A test that throws is removed (logged once) and blocks nothing. */
export function softBlocked(x: number, z: number): boolean {
  for (const t of softBlockers) {
    try {
      if (t(x, z)) return true
    } catch (e) {
      console.error('[codemas] a soft blocker threw, so it was removed', e)
      softBlockers.delete(t)
    }
  }
  return false
}

let probe: RAPIER.Capsule | null = null
let ray: RAPIER.Ray | null = null
const ROT = { x: 0, y: 0, z: 0, w: 1 }
const at = { x: 0, y: 0, z: 0 }
const floor = { y: 0, ny: 1 }

/** The floor under (x, z) near height y: a ray down through the colliders (the player's own excluded), else the terrain. */
function floorAt(h: PhysicsHandle | null, x: number, y: number, z: number): boolean {
  if (h) {
    ray ??= new h.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    ray.origin.x = x
    ray.origin.y = y + 1.5
    ray.origin.z = z
    const hit = h.world.castRayAndGetNormal(ray, 5, true, h.rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, h.collider)
    if (hit) {
      floor.y = y + 1.5 - hit.timeOfImpact
      floor.ny = hit.normal.y
      return true
    }
  }
  const g = groundHeight(x, z)
  if (Math.abs(g - y) > 4) return false
  const e = 0.5
  const gx = groundHeight(x + e, z) - groundHeight(x - e, z)
  const gz = groundHeight(x, z + e) - groundHeight(x, z - e)
  floor.y = g
  floor.ny = (2 * e) / Math.hypot(gx, 2 * e, gz)
  return true
}

/** Whether a capsule standing with its feet at (x, y, z) would overlap anything (sensors and the player excluded). */
function capsuleFree(h: PhysicsHandle | null, x: number, y: number, z: number): boolean {
  if (!h) return true
  probe ??= new h.rapier.Capsule(CAPSULE_HALF, CAPSULE_R)
  at.x = x
  at.y = y + CENTER_UP + 0.06
  at.z = z
  return !h.world.intersectionWithShape(at, ROT, probe, h.rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, h.collider)
}

function test(h: PhysicsHandle | null, x: number, y: number, z: number, cosMax: number, out: THREE.Vector3): boolean {
  if (!floorAt(h, x, y, z)) return false
  if (floor.ny < cosMax) return false
  if (softBlocked(x, z)) return false
  if (!capsuleFree(h, x, floor.y, z)) return false
  out.set(x, floor.y, z)
  return true
}

/**
 * The nearest place a player can stand: the given points first, then a spiral out to `radius` (default 6 m), starting
 * on the `facing` side, around the first point that has a floor within reach (one in mid-air has none, so a list like
 * [body in the air, ground below] searches around the ground; with no such point, around the terrain under the first).
 * A spot needs a floor under it with a slope under `maxSlope` degrees (default 30), no soft blocker, and room for the
 * capsule (r 0.38, half-height 0.5; the player's own collider doesn't count). Returns the feet position, or null.
 */
export function findStandSpot(near: THREE.Vector3 | THREE.Vector3[], o: { radius?: number; maxSlope?: number; facing?: number } = {}): THREE.Vector3 | null {
  const pts = Array.isArray(near) ? near : [near]
  if (!pts.length) return null
  const h = handle
  const cosMax = Math.cos(((o.maxSlope ?? 30) * Math.PI) / 180)
  const radius = o.radius ?? 6
  const out = new THREE.Vector3()
  for (const p of pts) if (test(h, p.x, p.y, p.z, cosMax, out)) return out
  // the spiral's centre and height: the first point with a floor in reach (the probes look from just above that
  // floor), else the terrain under the first point, which is then a candidate too
  let c = pts[0]
  let cy = NaN
  for (const p of pts) {
    if (floorAt(h, p.x, p.y, p.z)) {
      c = p
      cy = floor.y
      break
    }
  }
  if (Number.isNaN(cy)) {
    cy = groundHeight(c.x, c.z)
    if (test(h, c.x, cy, c.z, cosMax, out)) return out
  }
  const a0 = o.facing ?? 0
  for (let r = 0.75; r <= radius + 1e-6; r += 0.75) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * r) / 0.75))
    for (let i = 0; i < n; i++) {
      // alternate sides of the facing direction, so the nearest-to-facing candidates come first
      const k = (i + 1) >> 1
      const a = a0 + (i % 2 ? 1 : -1) * ((k * 2 * Math.PI) / n)
      if (test(h, c.x - Math.sin(a) * r, cy, c.z - Math.cos(a) * r, cosMax, out)) return out
    }
  }
  return null
}
