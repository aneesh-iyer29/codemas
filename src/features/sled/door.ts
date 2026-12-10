/**
 * The house's front door as this player sees it (sled.md §3.9), shared by the door in the world (SledDoor.tsx, which
 * runs the latch) and the knock prompt registered at boot (entry.ts). Pure: no three, no React.
 */
import { DOOR, inInterior } from '../../world/sectors/mill/anchors'

/**
 * The knock prompt, POI-local: on the porch 1.1 m out from the doorway, 1 m up. That keeps it more than its radius
 * + 1 m from the toy cart's hiding spot behind the front wall (`promptAudit`).
 */
export const KNOCK = { x: DOOR.x, z: DOOR.z + 1.1, y: 1.0, radius: 2.2 }

/** Each leaf's open angle (sled.md §3.8: the leaves swing inward 100° over 1.2 s). */
export const OPEN_ANGLE = (100 * Math.PI) / 180
export const SWING_S = 1.2

/**
 * `shut`: the latch (both leaves closed and the doorway's collider on). `mounted`: the world's door exists (the knock
 * needs it). `force`: dev `__codemas.sled.door(open)`, over the day record (null follows the record).
 */
export const door = { shut: false, mounted: false, force: null as boolean | null }

/** Is POI-local (x, z) in the doorway or just by it (the wall's slab there, grown by a capsule's radius and a margin)? */
export function inDoorway(lx: number, lz: number): boolean {
  return Math.abs(lx - DOOR.x) < DOOR.width / 2 + 0.6 && lz > DOOR.z - 0.9 && lz < DOOR.z + 0.6
}

/**
 * The latch (sled.md §3.9 "When the collider is on"). It opens at once when the door is open for this player. An open
 * door shuts only while the player is out of the room by 0.5 m or more and more than 4 m from the doorway, so it never
 * closes on anyone, never shuts anyone in (at the noon roll-over someone inside keeps it open until they leave) and
 * never pushes anyone. `first`: the door has only just appeared (the world mounted with the player already close, say
 * after a teleport), so there is no swing to close on anyone: it starts shut unless they stand in the room or in the
 * doorway itself; otherwise anyone arriving next to it would find it open. `lx, lz`: the player's feet, POI-local.
 */
export function nextShut(shut: boolean, open: boolean, lx: number, lz: number, first = false): boolean {
  if (open) return false
  if (shut) return true
  if (inInterior(lx, lz, -0.5)) return false
  return first ? !inDoorway(lx, lz) : Math.hypot(lx - DOOR.x, lz - DOOR.z) > 4
}

/** cubic-bezier(x1, y1, x2, y2) as an ease of x in [0, 1] (Newton steps, then bisection if they stray). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x, d = dx(t)
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break
      t -= e / d
    }
    if (!(t >= 0 && t <= 1) || Math.abs(sx(t) - x) > 1e-4) {
      let a = 0, b = 1
      t = x
      for (let i = 0; i < 30; i++) {
        if (sx(t) < x) a = t
        else b = t
        t = (a + b) / 2
      }
    }
    return sy(t)
  }
}

/** The framework's panel ease (FEATURES §0.8), for the leaves' swing. */
export const panelEase = cubicBezier(0.32, 0.72, 0, 1)
