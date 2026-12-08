/**
 * Where the far world's landmarks stand (data only), so the far forest can keep clear of them and the
 * landmark builder can place them. Clock angles in degrees, radii in metres from the tree.
 *
 * Every site sits on open far land, clear of the near range's peaks, the lakes, the glaciers and the sea;
 * `checkSites()` (dev only) warns if a change to the terrain or the ranges ever buries one again.
 */
import { DEG, atClock, nearRangeHeight, ALPINE, LIFT, reach, VOLCANO } from './ranges'
import { DISH_RIDGE, farHeight, ISLANDS, KNOLL, RAIL, SEA_Y, SHELVES, TUNNEL_HILLS, VALLEY } from './terrain'

export const at = (deg: number, r: number) => atClock(deg * DEG, r)

/** Height of whatever is on top at (x, z): the far land or a near-range mountain. */
export function surfaceAt(x: number, z: number) {
  return Math.max(farHeight(x, z), nearRangeHeight(x, z))
}

export const VILLAGE = SHELVES[0]
export const PALACE = SHELVES[1]
export const WORLD_TREE = KNOLL
export const DISH = DISH_RIDGE

/** The railway: a straight line across the rail valley between two tunnel mouths. */
const [ax, az] = at(VALLEY.theta / DEG - RAIL.portalDeg, RAIL.r)
const [bx, bz] = at(VALLEY.theta / DEG + RAIL.portalDeg, RAIL.r)
export const TRACK = { ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), r: RAIL.r, portalDeg: RAIL.portalDeg }
export { TUNNEL_HILLS }

/** Windmills along the crests of the downs (2 o'clock) and farmsteads among the fields. */
export const WINDMILLS = [
  [54, 962],
  [58.5, 1088],
  [63.5, 944],
  [66.5, 1152],
  [70.5, 1022],
  [61.5, 1206],
  [74, 1100],
].map(([d, r]) => at(d, r))
export const FARMS = [
  [56.5, 912],
  [68.5, 1092],
  [71.5, 1104],
  [58.5, 976],
].map(([d, r]) => at(d, r))

/** The ski lift up the alpine peak's face (3 o'clock), just beside the middle run. */
export { LIFT }
/** The ski village below the lift's base station: chalets on the open ground on the tree's side of it, off
 *  the runs and the lift line. */
export const CHALETS = [
  [91.7, 1012], [90.1, 1027], [88.9, 1055], [90, 999], [88.7, 1022], [87.9, 943], [85.2, 1115], [87.5, 1045], [89.8, 956], [91.3, 976], [88.4, 997],
].map(([d, r]) => at(d, r))
/** The lift's base and top stations (x, z). */
export const LIFT_BASE = [ALPINE.x + LIFT.dx * LIFT.from, ALPINE.z + LIFT.dz * LIFT.from] as const
export const LIFT_TOP = [ALPINE.x + LIFT.dx * LIFT.to, ALPINE.z + LIFT.dz * LIFT.to] as const

/** Granite needles in the foothills (12 o'clock), and a natural arch. */
export const NEEDLES = [
  [-13, 955, 70], [-9.5, 1010, 105], [-6, 940, 58], [-3.2, 1060, 130], [-1, 985, 84], [2.2, 925, 52],
  [4.5, 1035, 118], [7.4, 965, 76], [9.8, 1068, 120], [11.6, 985, 88], [-11, 1095, 120], [6.2, 1100, 96],
  [0.8, 1080, 104], [13.2, 1045, 66], [-15, 1030, 64],
].map(([d, r, h]) => ({ x: at(d, r)[0], z: at(d, r)[1], h, seed: d * 7.3 + r }))
export const ARCH = { x: at(-7.5, 1080)[0], z: at(-7.5, 1080)[1], span: 70, h: 62 }

/** Tors on the moor (9 o'clock). */
export const TORS = [
  [259, 1000], [273, 1132], [268, 940], [280, 930], [276.5, 1152], [270, 1180], [257.5, 1140], [261, 1174], [279, 1170],
].map(([d, r]) => at(d, r))
/** A ring of standing stones on the moor, by the dish's ridge. */
export const STONE_RING = { x: at(266.5, 1012)[0], z: at(266.5, 1012)[1], r: 22 }

/** Giant candy canes and lollipops among the gumdrop hills (10 o'clock). */
export const CANES = [
  [294.5, 990, 78], [300, 1070, 92], [308, 1010, 70], [314, 1095, 84], [304, 935, 58], [289.5, 1058, 74],
].map(([d, r, h]) => ({ x: at(d, r)[0], z: at(d, r)[1], h }))
export const LOLLIES = [
  [297, 945, 52], [309.5, 1060, 64], [304.5, 1088, 70], [287, 1020, 48], [313.5, 975, 44],
].map(([d, r, h]) => ({ x: at(d, r)[0], z: at(d, r)[1], h }))
export const GINGERBREAD = at(297.5, 1066)

/** Cabins by the big frozen lake (1 o'clock), and ice-fishing huts out on its ice. */
export const CABINS = [
  [15.5, 927],
  [19, 940],
  [22.4, 946],
].map(([d, r]) => at(d, r))
export const FISHING_HUTS = [
  [18.2, 1000], [19.6, 1018], [21, 996], [20.6, 1030], [17.4, 1024], [44.5, 1030], [46.2, 1046], [45.8, 1016],
].map(([d, r]) => at(d, r))

/** A ship frozen into the sea ice, and a beacon on the first island. */
export const SHIP = { x: at(246, 1235)[0], z: at(246, 1235)[1], yaw: 0.6 }
export const BEACON = ISLANDS[0]
/** Boathouses and a harbour light where the headlands meet the sea (8 o'clock): from a point on each
 *  headland, the shore is found by walking round the clock (dir ±1) to the water's edge (see shoreAt). */
export const HARBOURS = [
  { deg: 229, r: 1005, dir: 1 },
  { deg: 251.5, r: 1015, dir: -1 },
]
/** The shoreline from a headland point: walk round the clock in `dir` until the land drops under `level`.
 *  Needs the far land prepared. Returns the clock angle (°) of the water's edge. */
export function shoreAt(deg: number, r: number, dir: number, level = SEA_Y + 4) {
  for (let d = 0; d < 12; d += 0.05) {
    const [x, z] = at(deg + dir * d, r)
    if (farHeight(x, z) < level) return deg + dir * d
  }
  return deg
}

/** Steam vents on the volcano's flanks (the side facing the tree), well above the land at its foot. */
const VOL_IN = Math.atan2(-VOLCANO.z, -VOLCANO.x)
export const VENTS = [
  [-0.32, 0.54],
  [0.04, 0.48],
  [0.36, 0.55],
].map(([a, f]) => {
  const az = VOL_IN + a
  const d = reach(VOLCANO, az) * f
  return [VOLCANO.x + Math.cos(az) * d, VOLCANO.z + Math.sin(az) * d] as [number, number]
})
export const VOLCANO_SITE = VOLCANO

/** Places the far forest keeps clear of: [x, z, radius]. */
export const CLEAR: [number, number, number][] = [
  [VILLAGE.x, VILLAGE.z, 95],
  [PALACE.x, PALACE.z, 105],
  [WORLD_TREE.x, WORLD_TREE.z, 82],
  [DISH.x, DISH.z, 75],
  [STONE_RING.x, STONE_RING.z, 34],
  ...WINDMILLS.map(([x, z]) => [x, z, 26] as [number, number, number]),
  ...FARMS.map(([x, z]) => [x, z, 32] as [number, number, number]),
  ...TORS.map(([x, z]) => [x, z, 24] as [number, number, number]),
  ...CANES.map((c) => [c.x, c.z, 20] as [number, number, number]),
  ...LOLLIES.map((c) => [c.x, c.z, 22] as [number, number, number]),
  [GINGERBREAD[0], GINGERBREAD[1], 24],
  ...NEEDLES.map((n) => [n.x, n.z, n.h * 0.22] as [number, number, number]),
  ...CABINS.map(([x, z]) => [x, z, 14] as [number, number, number]),
  ...CHALETS.map(([x, z]) => [x, z, 14] as [number, number, number]),
  [ARCH.x, ARCH.z, 45],
]

/** Distance from (x, z) to the railway line (for keeping trees off it). */
export function trackDist(x: number, z: number) {
  const dx = TRACK.bx - TRACK.ax, dz = TRACK.bz - TRACK.az
  const t = Math.max(0, Math.min(1, ((x - TRACK.ax) * dx + (z - TRACK.az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (TRACK.ax + dx * t), z - (TRACK.az + dz * t))
}
/** Distance from (x, z) to the ski lift's line. */
export function liftDist(x: number, z: number) {
  const ax = ALPINE.x + LIFT.dx * LIFT.from, az = ALPINE.z + LIFT.dz * LIFT.from
  const bx = ALPINE.x + LIFT.dx * LIFT.to, bz = ALPINE.z + LIFT.dz * LIFT.to
  const dx = bx - ax, dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

/** Every site that must stand on open far land, with the radius of its footprint (for checkSites). */
export const FOOTPRINTS: [string, number, number, number][] = [
  ...WINDMILLS.map(([x, z], i) => [`windmill ${i}`, x, z, 9] as [string, number, number, number]),
  ...FARMS.map(([x, z], i) => [`farm ${i}`, x, z, 24] as [string, number, number, number]),
  ...TORS.map(([x, z], i) => [`tor ${i}`, x, z, 14] as [string, number, number, number]),
  ...CANES.map((c, i) => [`cane ${i}`, c.x, c.z, 8] as [string, number, number, number]),
  ...LOLLIES.map((c, i) => [`lolly ${i}`, c.x, c.z, 8] as [string, number, number, number]),
  ...NEEDLES.map((n, i) => [`needle ${i}`, n.x, n.z, n.h * 0.16] as [string, number, number, number]),
  ...CABINS.map(([x, z], i) => [`cabin ${i}`, x, z, 7] as [string, number, number, number]),
  ...CHALETS.map(([x, z], i) => [`chalet ${i}`, x, z, 7] as [string, number, number, number]),
  ['village', VILLAGE.x, VILLAGE.z, 112],
  ['palace', PALACE.x, PALACE.z, 78],
  ['world tree', WORLD_TREE.x, WORLD_TREE.z, 62],
  ['dish', DISH.x, DISH.z, 34],
  ['stone ring', STONE_RING.x, STONE_RING.z, STONE_RING.r + 4],
  ['gingerbread', GINGERBREAD[0], GINGERBREAD[1], 12],
  ['arch', ARCH.x, ARCH.z, 38],
]

/** Dev only: warn about any site whose footprint a near-range peak has swallowed (the layout regressed). */
export function checkSites() {
  if (!import.meta.env.DEV) return
  for (const [name, x, z, rad] of FOOTPRINTS) {
    let worst = -Infinity
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI * 2, d = k === 12 ? 0 : rad
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      worst = Math.max(worst, nearRangeHeight(px, pz) - (farHeight(px, pz) - 1))
    }
    if (worst > 0) console.warn(`[frontier] ${name} is ${worst.toFixed(1)} m inside a near-range peak`)
  }
}
