/**
 * Where the feature stands at the bakery (gingerbread.md §4, build-gingerbread.md change 1): Gingerbread Lane's plots,
 * the Decorating Tent's anchors and the bakery POI's frame. Pure, with no imports, because the bakery's sector layout
 * imports it to keep its scatter off the plots.
 *
 * POI-local coordinates: the bakery's frame at clock 10, r 330, turned so its +Z faces the tree (rotation.y = π/3).
 * The spoke path runs along local z (r ≈ 330 − z), the rail ring crosses it at z ≈ 49 (the h10 level crossing), and the
 * village lane meets it at z ≈ 84 on the +X side.
 *
 * The lane's 7 plots (tests/gingerbread/plots.test.ts checks every rule against the real rail, river and terrain):
 * - every board point is 6 m or more from the rail's centreline (`trackCoords`), and none is rail-blocked;
 * - nothing is inside the village fence (R 25.5 round (36.8, 86.8)) plus 1.5 m, and the junction (+X, z 80–88) is open;
 * - the river side's boards are 5 m or more from the river's bank top (`w + 5` from its centre line), with the ground
 *   under each within 0.8 m (the frosting skirt covers that). The brief's "5 m from the valley edge" fits only 2 there;
 *   the valley is about 1 m deep at these radii.
 * - Boards are 7 m with a 7.6 m pitch on −X; the +X boards sit at lateral 7.8 (inner edge 4.3, clear of the path lamps
 *   at 3.9) with a 7.55 m pitch to fit between the rail and the village.
 */

// ---- the POI's frame -----------------------------------------------------------------------------------------------

const A10 = (10 / 12) * Math.PI * 2
/** The bakery POI's centre (world x, z). */
export const POI_X = Math.sin(A10) * 330
export const POI_Z = -Math.cos(A10) * 330
/** The POI group's yaw: turns its local +Z toward the tree. */
export const POI_YAW = Math.atan2(-POI_X, -POI_Z)
const C = Math.cos(POI_YAW)
const S = Math.sin(POI_YAW)

/** POI-local (x, z) → world (x, z). */
export function poiToWorld(x: number, z: number): [number, number] {
  return [POI_X + C * x + S * z, POI_Z - S * x + C * z]
}
/** World (x, z) → POI-local (x, z). */
export function worldToPoi(wx: number, wz: number): [number, number] {
  const dx = wx - POI_X
  const dz = wz - POI_Z
  return [C * dx - S * dz, S * dx + C * dz]
}

// ---- the lane ------------------------------------------------------------------------------------------------------

export interface Plot {
  /** 'R1', 'L1', … in lane order. */
  id: string
  /** The board's centre (POI-local). */
  x: number
  z: number
  /** The house's yaw in the POI frame: its front (house +z) faces the path. */
  yaw: number
  /** The name plate's post (POI-local), PLATE_OUT outside the board's path edge (off the board, where yard pieces go). */
  plate: readonly [number, number]
  /** The plate's yaw: facing the path, turned 20° toward the tree. */
  plateYaw: number
}

/** A plot board's side (m). */
export const PLOT_BOARD = 7
/** The keep-out disc layout.ts clears round each plot's centre (m). */
export const PLOT_KEEP_R = 5.4
const TURN = (20 * Math.PI) / 180
/** How far (m) outside its board's path edge a name plate's post stands. */
export const PLATE_OUT = 0.3

function plot(id: string, x: number, z: number): Plot {
  const right = x > 0
  // right plates sit at the board's tree end and left plates at its tent end, clear of the path lamps
  const plate: [number, number] = right ? [x - PLOT_BOARD / 2 - PLATE_OUT, z + 2.3] : [x + PLOT_BOARD / 2 + PLATE_OUT, z - 2.3]
  return {
    id,
    x,
    z,
    yaw: right ? -Math.PI / 2 : Math.PI / 2,
    plate,
    plateYaw: right ? -(Math.PI / 2 - TURN) : Math.PI / 2 - TURN,
  }
}

/** In lane order: the first plot is nearest the tent (it holds your own house). */
export const PLOTS: readonly Plot[] = [
  plot('R1', 7.8, 59.1),
  plot('L1', -8, 59.5),
  plot('R2', 7.8, 66.65),
  plot('L2', -8, 67.1),
  plot('R3', 7.8, 74.2),
  plot('L3', -8, 74.7),
  plot('L4', -8, 82.3),
]

/** Each plot board's centre in world coordinates, for the sector layout's keep-outs. */
export const LANE_PLOTS_WORLD: readonly (readonly [number, number])[] = PLOTS.map((p) => poiToWorld(p.x, p.z))

// ---- the Decorating Tent -------------------------------------------------------------------------------------------

/** The tent's footprint (POI-local), and the rectangle the POI's scatter keeps clear round it. */
export const TENT = { x0: 12.6, x1: 18.2, z0: 12.4, z1: 22.2 } as const
export const TENT_CLEAR = { x0: 11.6, x1: 19.2, z0: 11.4, z1: 23.4 } as const

/** The four decorating stations: turntable centres on the work table (top at 0.92 m). */
export const STATIONS: readonly { x: number; z: number }[] = [
  { x: 14.2, z: 13.9 },
  { x: 14.2, z: 15.8 },
  { x: 14.2, z: 17.7 },
  { x: 14.2, z: 19.6 },
]
export const TABLE_TOP = 0.92
/**
 * Where a builder stands at station i (POI-local), and the way they face there: −X, across the turntable. The yaw is
 * the player's (facing (−sin, −cos)) in POI-local terms, so in the world it is POI_YAW + STAND_YAW.
 */
export const STAND_X = 15.7
export const STAND_YAW = Math.PI / 2
/** The gallery lectern (POI-local) and its yaw (facing the aisle). */
export const LECTERN = { x: 17.0, z: 21.3, yaw: -Math.PI / 2 } as const
/** The turntables' top: a 1:12 model's board rests on it. */
export const TURNTABLE_TOP = TABLE_TOP + 0.08
/** The showcase cake stand (POI-local) and its top tier's height, where the 1:10 model's board rests. */
export const SHOWCASE = { x: 14.2, z: 21.5, top: 0.95 } as const
