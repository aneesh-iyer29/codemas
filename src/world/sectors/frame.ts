/**
 * The world is 12 pie-slice sectors around the tree, one per clock hour. 6 o'clock is the spawn town;
 * every other hour has a POI at radius POI_RING on the sector's centre line, and the whole wedge around it
 * is dressed in that POI's theme (its own climate, colours, plants and props).
 *
 * Radii: tree clearing to 90, sectors 102 → 552, POIs at 330, hills rising from 560 up ~95 m by 730.
 * Sector `hour` spans angles (hour − 0.5)…(hour + 0.5) × 30°, measured clockwise from 12 o'clock (−Z).
 * Playable ground runs from SECTOR_INNER to SECTOR_OUTER; past that the hills rise and anything placed
 * there is backdrop (visible from the air and from far away, no colliders needed).
 */
import { CLEARING_RADIUS, clockPos, PLAY_RADIUS, POIS, POI_RING, SPAWN } from '../../lib/config'
import { groundHeight, pathMask } from '../shape'

export const SECTOR_INNER = CLEARING_RADIUS + 12 // 102
export const SECTOR_OUTER = PLAY_RADIUS - 8 // 552
export const BACKDROP_OUTER = PLAY_RADIUS + 300 // 860
export const SECTOR_HALF = Math.PI / 12 // 15°

/** Angle of a sector's centre line (radians, clockwise from −Z), as used by clockPos. */
export const sectorAngle = (hour: number) => (hour / 12) * Math.PI * 2

/**
 * World position at radius `r` from the tree, `off` radians clockwise from the sector's centre line
 * (|off| < SECTOR_HALF stays inside the sector). y is the ground height there.
 */
export function polar(hour: number, r: number, off = 0) {
  const a = sectorAngle(hour) + off
  const x = Math.sin(a) * r
  const z = -Math.cos(a) * r
  return { x, z, y: groundHeight(x, z) }
}

/** Which sector (1..12) a world point is in. */
export function sectorOf(x: number, z: number) {
  let a = Math.atan2(x, -z)
  if (a < 0) a += Math.PI * 2
  const h = Math.round(a / (Math.PI / 6)) % 12
  return h === 0 ? 12 : h
}

/** Signed angular offset of a point from a sector's centre line (radians). */
export function sectorOffset(hour: number, x: number, z: number) {
  let d = Math.atan2(x, -z) - sectorAngle(hour)
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

const POI_XZ = POIS.map((p) => ({ id: p.id, xz: clockPos(p.hour, p.id === 'rushmore' ? POI_RING + 18 : POI_RING), r: p.id === 'rushmore' ? 80 : 66 }))

/**
 * True where scatter shouldn't go: on a POI's pad, on a trodden path, in the spawn town or the tree
 * clearing. `pad` widens the keep-out (e.g. for big props).
 */
export function blocked(x: number, z: number, pad = 0) {
  const r = Math.hypot(x, z)
  if (r < SECTOR_INNER - 4 + pad) return true
  if (pathMask(x, z) > 0.25) return true
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 80 + pad) return true
  for (const p of POI_XZ) if (Math.hypot(x - p.xz[0], z - p.xz[1]) < p.r + pad) return true
  return false
}
