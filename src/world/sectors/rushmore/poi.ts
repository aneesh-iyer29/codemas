/**
 * The Rushmore POI's footprint, shared by the POI (src/world/Rushmore.tsx, built in ./monument.ts) and the
 * sector's dressing so neither builds over the other. The cliff stands at (0, −348) facing the tree (+z); the
 * monument's local frame is that point with yaw 0, so local (x, z) = world (x, z + 348).
 */
export const CLIFF_X = 0
export const CLIFF_Z = -348

/** Pines (x, z, scale) and boulder groups (x, z, size) the monument plants round its plaza, local frame. */
export const SITE_PINES: [number, number, number][] = [[-30, 30, 1.0], [-36, 44, 0.9], [-31, 63, 1.1], [30, 28, 0.95], [37, 42, 1.05], [36, 64, 0.9], [-46, 16, 1.0], [52, 20, 0.95], [-15, 62, 0.8], [-44, 72, 0.9]]
export const SITE_STONES: [number, number, number][] = [[-26, 36, 1.4], [-24, 47, 0.9], [26, 38, 1.2], [27, 49, 0.8], [-17, 66, 1.0], [18, 61, 1.1], [-40, 54, 1.5], [41, 56, 1.3]]

/**
 * Site pines and stone beds that stood on the ring line's corridor or on Granite Gap's platform, [x, z] → [x, z]
 * (local frame; train.md §4.8): the monument plants them at the second place, clear of the corridor and of the halt's
 * reserve (11 m outside the line along the platform). The keep-outs here stay at the first,
 * so the sector's scatters draw as before; the sector clears its own dressing from the second.
 */
export const SITE_RAIL_MOVES: [number, number, number, number][] = [
  [-15, 62, -12, 57], [36, 64, 36, 55], [-31, 63, -31, 60], [-44, 72, -46, 84], [-17, 66, -13, 52], [18, 61, 13, 53],
]
/** Where the monument plants the site pine or stone bed listed at (x, z). */
export function siteAt(x: number, z: number): [number, number] {
  for (const [ax, az, bx, bz] of SITE_RAIL_MOVES) if (ax === x && az === z) return [bx, bz]
  return [x, z]
}

/** Built-over boxes, local frame: terrace, avenue, kiosk, studio (the massif is tested on its own). */
const ZONES: [number, number, number, number][] = [
  [-17.5, 17.5, 15, 45],
  [-10, 10, 42, 78],
  [-28, -16, 48, 60],
  [16, 28, 48, 60],
]

/** Is (dx, dz) inside a rectangle turned by yaw: |x| < hx and z0 < z < z1 in its own frame? */
function inRect(dx: number, dz: number, yaw: number, hx: number, z0: number, z1: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const x = dx * c - dz * s, z = dx * s + dz * c
  return Math.abs(x) < hx && z > z0 && z < z1
}

/** True on ground the POI builds on (with `pad` m extra all round). World coordinates. */
export function inPoi(x: number, z: number, pad = 0) {
  const lx = x - CLIFF_X, lz = z - CLIFF_Z
  // the massif: the centre block with 15 m of talus in front, the receding wings (11 m of talus), the shoulders
  // behind them and the west dome (mirrored about x = 0 where the halves match)
  const ax = Math.abs(lx)
  if (ax <= 38 + pad && lz > -34 - pad && lz < 15 + pad) return true
  if (inRect(ax - 51, lz + 20, 0.22, 16 + pad, -14 - pad, 25 + pad)) return true
  if (inRect(ax - 36, lz + (lx < 0 ? 34 : 30), 0.3, 13 + pad, -12 - pad, 12 + pad)) return true
  if ((lx + 70) ** 2 + (lz + 24) ** 2 < (14 + pad) ** 2) return true
  for (const [x0, x1, z0, z1] of ZONES) if (lx > x0 - pad && lx < x1 + pad && lz > z0 - pad && lz < z1 + pad) return true
  // the back slope: an ellipse behind the west half of the massif
  if (((lx + 12) / (46 + pad)) ** 2 + ((lz + 40) / (25 + pad)) ** 2 < 1) return true
  for (const [px, pz, s] of SITE_PINES) if ((lx - px) ** 2 + (lz - pz) ** 2 < (3 * s + pad) ** 2) return true
  for (const [px, pz, s] of SITE_STONES) if ((lx - px) ** 2 + (lz - pz) ** 2 < (2.6 * s + pad) ** 2) return true
  return false
}
