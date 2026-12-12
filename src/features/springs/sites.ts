/**
 * Where the springs feature's places are (springs.md §4.2): the Great Geyser's vent, its launch disc and fence ring,
 * the spots an exit in the air falls back to, and the visitors' book's shrine. Cheap, so the entry (main bundle) can use
 * it: the sector frame comes from the springs biome, the heights from the terrain or a ray.
 */
import { GEYSER, POI_U, uvToXZ } from '../../world/sectors/biomes/springs'
import { groundHeight } from '../../world/shape'
import { GEYSER as SCHEDULE } from './tuning'

const [GX, GZ] = uvToXZ(GEYSER[0], GEYSER[1])

/**
 * The Great Geyser's vent, the only vent until the chimney (P1): its presence index `s` is 0. `floor` is what you
 * stand on at its centre, the sinter cap 2.31 m up (measured by a ray once the feature's World mounts; this is the
 * fallback). A ride's feet start there, plus the controller's 5 cm skin.
 */
export const GREAT = {
  id: 'great',
  index: 0,
  x: GX,
  z: GZ,
  floor: 2.31,
  /** The launch disc's radius, and how far above the floor the feet may be (§3.3). */
  disc: SCHEDULE.disc,
  discDy: SCHEDULE.discDy,
  /** The countdown shows inside the fence (§4.2). */
  fence: SCHEDULE.fence,
}

/** The controller's skin: standing feet float this far above the floor. */
export const SKIN = 0.05

/**
 * The visitors' book (springs.md §7). The design keeps it in the sky bath's shrine on the chimney's summit, which comes
 * with the chimney (P1, not built yet). Until then it lies at the hokora by the pond, on foot from the path: layout.ts's
 * `shrine`, at sector (171, −30), its front toward the sector direction (−0.2, 1) (tests/springs/bookcard.test.ts
 * checks they agree). `x, z` is the middle of its plinth's front edge, 1 m in front of its centre: the prompt reaches
 * `reach` from there, and the card closes once the player is 3 m from it. `near` is where coming toward the shrine
 * reads the book in the background, so the prompt knows; `far` re-arms that.
 */
export const SHRINE_UV = [171, -30] as const
export const SHRINE_FACE_UV = [-0.2, 1] as const
const [SHRINE_X, SHRINE_Z] = uvToXZ(SHRINE_UV[0], SHRINE_UV[1])
const [FACE_X0, FACE_Z0] = uvToXZ(0, 0)
const [FACE_X1, FACE_Z1] = uvToXZ(SHRINE_FACE_UV[0], SHRINE_FACE_UV[1])
const SHRINE_YAW = Math.atan2(FACE_X1 - FACE_X0, FACE_Z1 - FACE_Z0)
export const BOOK_SITE = {
  x: SHRINE_X + Math.sin(SHRINE_YAW),
  z: SHRINE_Z + Math.cos(SHRINE_YAW),
  /** The way the shrine faces (a player looking at it from its front has this yaw too). */
  yaw: SHRINE_YAW,
  reach: 1.8,
  near: 14,
  far: 24,
}

/** Vents by presence index (`act.s`). */
export function ventAt(s: number | undefined): typeof GREAT | null {
  return s === 0 ? GREAT : null
}

/** Whether feet at (x, y, z) stand on the Great Geyser's launch disc. */
export function onDisc(x: number, y: number, z: number): boolean {
  const dx = x - GREAT.x
  const dz = z - GREAT.z
  return dx * dx + dz * dz <= GREAT.disc * GREAT.disc && y - GREAT.floor <= GREAT.discDy
}

/**
 * Where an exit in the air lands when nothing stands under the rider (build-springs.md 2): the geyser walk at the
 * fence's opening, the hot springs' forecourt and the flagstone path. Sector frame (u, v); the heights come from
 * the terrain when asked. The fade's teleport still validates the spot (findStandSpot, 6 m round it).
 */
const SAFE_UV: [number, number][] = [
  [210, 17.5],
  [POI_U - 12, 0],
  [160, 2],
]

/** The nearest safe spot to (x, z), on the ground (feet). */
export function nearestSafe(x: number, z: number): { x: number; y: number; z: number } {
  let best: [number, number] = uvToXZ(SAFE_UV[0][0], SAFE_UV[0][1])
  let bestD = Infinity
  for (const [u, v] of SAFE_UV) {
    const p = uvToXZ(u, v)
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return { x: best[0], y: groundHeight(best[0], best[1]), z: best[1] }
}
