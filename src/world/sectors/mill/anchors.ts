/**
 * The house's anchors for the sled run (sled.md §9 "House anchors"), in the POI-local frame, and that frame's
 * transforms. Pure (no three, no React), so the sled's lazy chunk and its tiny entry can use them without the POI's
 * builders; poi.ts re-exports them.
 *
 * POI-local frame (as Pois.tsx places the POI): origin at the pad centre on its ground, +Z toward the tree, +X to the
 * right when facing the tree; in the sector frame x = v, z = 330 − u. The house (house.ts) stands at (0, 0.5), 9 × 11 m,
 * its front wall and doorway at z 6.0, its porch deck 0.12 m up out to z 8.27; the picket-fenced yard is in front
 * (x ±9, z 3–17.5) with the front gate at z 17.5 and a side gate in the east fence at z 7.5–10.7 (3.2 m between its
 * posts, house.ts YARD side0/side1). The run ends behind the house at (7, −40), with the granary (x 2.8–13.2, z −20.2
 * to −11.8) between, so the glide goes round the granary's east side and in through the side gate (the fallback the
 * brief allows: the finisher's house has no back gate on the hill side).
 *
 * Headings here are POI-local directions (fx, fz); `poiYaw` turns one into a player yaw.
 */

const SA = Math.sin(Math.PI / 3), CA = Math.cos(Math.PI / 3)
/** The POI's distance from the tree (config.ts POI_RING) and its sector-frame u. */
const RING = 330

/** POI-local (lx, lz) → world (x, z). */
export function poiToWorld(lx: number, lz: number, out: { x: number; z: number }): { x: number; z: number } {
  const u = RING - lz, v = lx
  out.x = u * SA + v * CA
  out.z = -u * CA + v * SA
  return out
}

/** World (x, z) → POI-local (x, z). */
export function worldToPoi(x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  const u = x * SA - z * CA, v = x * CA + z * SA
  out.x = v
  out.z = RING - u
  return out
}

/** A POI-local direction (dx, dz) as world (x, z). */
export function poiDir(dx: number, dz: number, out: { x: number; z: number }): { x: number; z: number } {
  out.x = -dz * SA + dx * CA
  out.z = dz * CA + dx * SA
  return out
}

/** The player yaw (forward = (−sin yaw, −cos yaw) in world x, z) that faces the POI-local direction (dx, dz). */
export function poiYaw(dx: number, dz: number): number {
  const wx = -dz * SA + dx * CA, wz = dz * CA + dx * SA
  return Math.atan2(-wx, -wz)
}

/** The room inside the house (the walls' inner faces), floor and ceiling heights over the POI's ground. */
export const INTERIOR = { minX: -4.2, maxX: 4.2, minZ: -4.7, maxZ: 5.7, floorY: 0.12, ceilY: 3.5 } as const

/** Is POI-local (x, z) inside the room, by `m` metres or more (a negative `m` reaches out past the walls)? */
export function inInterior(x: number, z: number, m = 0): boolean {
  const I = INTERIOR
  return x > I.minX + m && x < I.maxX - m && z > I.minZ + m && z < I.maxZ - m
}

/** The front doorway: its centre on the floor, its outward normal (+Z), clear width and height over the floor. */
export const DOOR = { x: 0, z: 6.0, y: 0.12, nx: 0, nz: 1, width: 1.6, height: 2.5 } as const

/** Where the glide ends and you stand up: on the porch deck, 1.3 m in front of the door, facing it. */
export const PORCH = { x: 0, z: 7.3, y: 0.12, fx: 0, fz: -1 } as const

/** The porch deck (the house's floor slab runs out to z 8.27 at y 0.12). */
export const PORCH_DECK = { minX: -4.2, maxX: 4.2, minZ: 5.8, maxZ: 8.27, y: 0.12 } as const

/**
 * The red sled by the front gate (sled.md §4.5: a clear 3 × 3 m patch near the gate, 6 m or more from the door), its
 * nose toward the hill (POI-local −Z). Leaving the run puts you on foot beside it, facing the house.
 */
export const SLED_SPOT = { x: 6, z: 21.5, fx: 0, fz: -1 } as const
/** Where you stand when you leave the run: on the gate side of the red sled, facing the house. */
export const SLED_STAND = { x: 4.6, z: 21.0, fx: -0.25, fz: -1 } as const

/** The glide's way into the yard: the side gate in the east fence (3.2 m between its posts, both leaves swung back
 *  against the fence inside). */
export const BACK_GATE = { x: 9, z: 9.1 } as const

/**
 * The glide (sled.md §3.8) from the run's end to the porch, POI-local: round the granary's east side (its lean-to's
 * posts stand at x 15.8), past the yard's south-east corner, in through the side gate and along the porch. Every point
 * of the curve through them clears the POI's colliders by 1 m or more (0.93 m from the porch posts, between which
 * the opening is 2.3 m wide). The activity adds the sled's own place at the finish in front of the first point.
 */
export const GLIDE: readonly (readonly [number, number])[] = [
  [7, -40],
  [10, -32],
  [14.6, -25.6],
  [18.2, -19],
  [18.8, -11],
  [17.2, -3],
  [14.6, 5.2],
  [11.2, 8.6],
  [BACK_GATE.x, BACK_GATE.z],
  [5.4, 10.1],
  [2.2, 10.8],
  [0.45, 10.0],
  [PORCH.x, PORCH.z],
]
