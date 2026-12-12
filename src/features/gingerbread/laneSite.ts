/**
 * Where Gingerbread Lane's fixed dressing stands (gingerbread.md §4.2, build-gingerbread change 1), in the bakery POI's
 * frame (plots.ts), and how high each board sits. Pure, importing only plots.ts, because the bakery sector's lane pass
 * (bakery/laneClear.ts) imports it to keep its scatter off the lane.
 *
 * - The gateposts frame the lane's tree end at z 89.5, past the village junction (+X, z 80–88) and between the path's
 *   gumdrop borders; the left one (−X, seen walking in from the tree) carries the "Gingerbread Lane" sign.
 * - The "Decorating Tent" signpost stands on the lane side of the h10 level crossing (the rail's centreline crosses the
 *   path at z ≈ 49.3), just past the corridor's 6 m, by the river side's first board.
 * - A board stands level on the highest of 9 ground samples over it, 3 cm up; its frosting skirt reaches 0.25 m below
 *   the lowest (§4.2 "Board height").
 */
import { PLOT_BOARD, PLOTS, poiToWorld } from './plots'

/** The gateposts' centres (POI-local x, z); the first carries the lane sign. */
export const GATEPOSTS: readonly (readonly [number, number])[] = [
  [-4.4, 89.5],
  [4.4, 89.5],
]
/** The "Decorating Tent" signpost (POI-local x, z). */
export const TENT_SIGNPOST: readonly [number, number] = [-3.75, 55.7]
/** The name plate's centre height over the ground at its post (m). */
export const PLATE_Y = 1.05
/** A plate prompt's reach (m); the sector keeps that much clear round each plate post (laneClear.ts). */
export const PLATE_REACH = 1.6
/** How far the boards stand above their highest ground sample, and the skirt below the lowest (m). */
export const BOARD_LIFT = 0.03
export const SKIRT_DROP = 0.25

/** The posts a moved path lamp keeps 1.5 m from (world x, z): the plates, the gateposts and the signpost. */
export const LANE_POSTS: readonly (readonly [number, number])[] = [
  ...PLOTS.map((p) => poiToWorld(p.plate[0], p.plate[1])),
  ...GATEPOSTS.map(([x, z]) => poiToWorld(x, z)),
  poiToWorld(TENT_SIGNPOST[0], TENT_SIGNPOST[1]),
]

export interface BoardLevel {
  /** The board's top, in world y. */
  top: number
  /** The lowest ground under it, in world y. */
  low: number
}

/** Each plot's board level, from `ground(worldX, worldZ)` at 9 points over the board. */
export function boardLevels(ground: (x: number, z: number) => number): BoardLevel[] {
  const h = PLOT_BOARD / 2
  return PLOTS.map((p) => {
    let hi = -Infinity
    let lo = Infinity
    for (const a of [-h, 0, h])
      for (const b of [-h, 0, h]) {
        const [wx, wz] = poiToWorld(p.x + a, p.z + b)
        const y = ground(wx, wz)
        hi = Math.max(hi, y)
        lo = Math.min(lo, y)
      }
    return { top: hi + BOARD_LIFT, low: lo }
  })
}

/** Each plate post's ground (world y). */
export function plateGrounds(ground: (x: number, z: number) => number): number[] {
  return PLOTS.map((p) => ground(...poiToWorld(p.plate[0], p.plate[1])))
}

/** How far "Show on the lane" stands you from the plate, toward the path: inside the plate prompt's reach. */
export const STAND_OUT = 1.4
/**
 * Where "Show on the lane" stands you at a plot (POI-local): on the path side of its plate, facing the house. `yaw` is
 * the player's (facing (−sin, −cos)) in POI-local terms; in the world it is POI_YAW + yaw.
 */
export function plateStand(p: (typeof PLOTS)[number]): { x: number; z: number; yaw: number } {
  const x = p.plate[0] - Math.sign(p.x) * STAND_OUT
  const z = p.plate[1]
  return { x, z, yaw: Math.atan2(-(p.x - x), -(p.z - z)) }
}
