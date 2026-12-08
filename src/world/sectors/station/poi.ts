/**
 * The Train Station POI (Rail Valley's station), built once as a handful of merged vertex-coloured meshes.
 *
 * Station frame "S": x runs along track 1 of the station straight (toward the viaduct), z points across it
 * toward track 2 (the passing loop, on the tree side), y is up from the flat POI pad. Track 1 is z = 0 and the
 * POI centre (the forecourt in front of the booking hall) is S(0, CZ) with CZ ≈ -19.3. places/Station.tsx
 * draws everything inside a group posed by S_FRAME, so the platforms line up with the rails the sector lays.
 *
 * Layout: platform 1 (x -4..38) between track 1 and the station building (clock tower at its west end, a
 * glass-and-iron canopy over the platform); platform 2 beyond the loop with a waiting shelter; a lattice
 * footbridge over both tracks; the "North Pole Express" (engine, tender, three coaches) standing at
 * platform 1 in steam; a signal gantry and a water crane at the east end; the level crossing where the spoke
 * path crosses the line (x ≈ -23) with the crossing keeper's cottage; the forecourt with a big Christmas
 * tree, a horse and sleigh, a telephone box and a chestnut stall; a parcels shed.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from '../../shape'
import { buildProp, type Part, type Prop } from '../scatter'
import { STATION, STATION_N } from '../biomes/station'
import { alongX, alongZ, B, Co, Cy, Dome, g, gable, gableEnds, Ic, p, Rock, Sp, type V3 } from './parts'
import { BENCH, BIRCH, BIRCH_CLUMP, CRATE, CROSSBUCK, HOLLY, LEVER_FRAME, MILK_CHURN, PICKET, RAIL_STACK, SAWHORSE, SLEEPER_STACK, SUITCASE, WATER_CRANE } from './props'
import { HEDGE, POSTBOX, REEDS, SLEDGE, SNOWMAN, WREATH } from './more'
import { CROW, PIGEON } from './critters'
import { RAIL_TOP } from './track'

// ---------------------------------------------------------------------------------------------------------
// Frame

const HU = Math.cos(STATION.phi), HV = Math.sin(STATION.phi)
/** distance along the station straight from its start to the foot of the POI centre */
const T0 = (330 - STATION.u0) * HU + (0 - STATION.v0) * HV
/** the POI centre's offset from track 1 (negative: on the side away from the tree) */
export const CZ = (330 - STATION.u0) * STATION_N.nu + (0 - STATION.v0) * STATION_N.nv
/** where the S frame sits in the POI's local frame (Pois.tsx: +Z toward the tree, +X to its right) */
export const S_FRAME = { x: STATION.v0 + HV * T0, z: 330 - (STATION.u0 + HU * T0), ry: Math.PI / 2 - STATION.phi }
const RC = Math.cos(S_FRAME.ry), RS = Math.sin(S_FRAME.ry)
/** S frame → POI-local frame */
export const sToPoi = (x: number, y: number, z: number): V3 => [S_FRAME.x + x * RC + z * RS, y, S_FRAME.z - x * RS + z * RC]
/** POI-local (x, z) → S frame */
export const poiToS = (lx: number, lz: number): [number, number] => {
  const dx = lx - S_FRAME.x, dz = lz - S_FRAME.z
  return [dx * RC - dz * RS, dx * RS + dz * RC]
}

/** the spoke path crosses track 1 at S(PATH_X, 0) and runs on toward the POI centre along PATH_DIR */
const PATH_X = -S_FRAME.x / RC
const PATH_DIR: [number, number] = [RS, -RC]
/** up the path toward the tree, and across it */
const TT: [number, number] = [-PATH_DIR[0], -PATH_DIR[1]]
const EAST: [number, number] = [RC, RS]
/** `d` m up the path from the crossing (toward the tree), `lat` m across it */
const pathAt = (d: number, lat: number): [number, number] => [PATH_X + TT[0] * d + EAST[0] * lat, TT[1] * d + EAST[1] * lat]

// where the bigger pieces round the edge of the pad stand (S frame)
/** big pines framing the views: x, z, scale */
const PINE_SPOTS: [number, number, number][] = [
  [-56, -8, 1.2],
  [-61, 9, 1.05],
  [-50, -19, 1.1],
  [37, 19.5, 1.1],
  [45, 12, 0.95],
  [-47, -33, 1.1],
  [-19, -56, 1.2],
  [51, -38, 1.15],
  [45, -21, 1.0],
  [33, -54, 1.05],
]
const SIGNAL_AT: [number, number] = [-44.5, -8.6]
const POND_AT: [number, number] = [-11, 19.5]
const LOT_AT = pathAt(18.5, 8.6)
const INN_AT: [number, number] = [25.4, 18.0]
const SHED_AT: [number, number] = [-32, -34]
const HOUSE_AT: [number, number] = [41, -33]
const HUT_AT: [number, number] = [-51, 6.8]
const FORT_AT: [number, number] = [-22.5, 21.8]
const WOODYARD_AT: [number, number] = [-47.2, 13.2]
const FAMILY_AT: [number, number] = [4.4, 17.6]

/** circles (POI-local x, z and radius) the sector's scatter keeps clear of: the POI's outer pieces, some of
 * which reach past the layout's 50 m keep-out */
export const POI_KEEP: { x: number; z: number; r: number }[] = (
  [
    ...PINE_SPOTS.map(([x, z, s]) => [x, z, 3.2 * s]),
    [...pathAt(17, -3.7), 1.2],
    [...pathAt(29, 3.7), 1.2],
    [...pathAt(41, -3.7), 1.2],
    [...pathAt(23, 3.9), 1.6],
    [...SIGNAL_AT, 5],
    [...POND_AT, 8.5],
    [...LOT_AT, 7.8],
    [...INN_AT, 9],
    [...SHED_AT, 10],
    [...HOUSE_AT, 8.5],
    [HUT_AT[0] - 1, HUT_AT[1] + 1.5, 6.5],
    [...FORT_AT, 3.8],
    [...WOODYARD_AT, 3.8],
  ] as [number, number, number][]
).map(([x, z, r]) => {
  const q = sToPoi(x, 0, z)
  return { x: q[0], z: q[2], r }
})

const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** z of the loop's centre line at x */
export const loopZ = (x: number) => 4.6 * sstep(25 - T0, 37 - T0, x) * (1 - sstep(76 - T0, 88 - T0, x))

// ---------------------------------------------------------------------------------------------------------
// Dimensions and colours

/** platform top */
export const PH = 0.95
const P1 = { x0: -4, x1: 38, zb: -9.2, ze: -1.55 }
const P2 = { x0: -2, x1: 31, ze: 6.15, zb: 10.8 }
/** the canopy over platform 1 */
const CAN = { x0: -0.5, x1: 25, zb: -9.2, zf: -2.1, yb: PH + 4.2, yf: PH + 3.55 }
const canY = (z: number) => CAN.yf + ((CAN.yb - CAN.yf) * (CAN.zf - z)) / (CAN.zf - CAN.zb)
/** the footbridge deck */
const FB = { x0: 26.6, x1: 28.6, z0: -8.6, z1: 10.6, top: 5.55 }
/** the express: front buffer at x = TRAIN_X */
const TRAIN_X = 35
/** the station building's main block and tower */
const BLD = { x0: 2.5, x1: 17.5, z0: -15.2, z1: -9.2, h: 5.5 }
const TWR = { x0: -1.5, x1: 2.5, z0: -13.2, z1: -9.2, h: 12.2 }

/** hiding spots (POI-local; y is where a gift's base sits): the luggage cart's deck between its two stacks
 * of trunks, and the floor of the engine's cab */
export const SPOT_CART = sToPoi(2.0, PH + 0.45, -7.6)
export const SPOT_CAB = sToPoi(TRAIN_X - 8.05, 1.45, 0.35)

const C = {
  brick: '#a04a3a',
  brickDark: '#7e3a30',
  stone: '#e3d8c2',
  stoneGrey: '#9a9088',
  slate: '#4a4e5c',
  slateDark: '#3c404c',
  green: '#2e5b45',
  greenDark: '#24493a',
  cream: '#efe6d2',
  red: '#a8443a',
  maroon: '#6e2430',
  iron: '#2f3036',
  brass: '#c9a23a',
  bar: '#2a3a30',
  plat: '#8a5444',
  coping: '#d6d0c2',
  yellow: '#e8c547',
  paving: ['#8e8984', '#878279', '#96918b', '#827d78', '#8b857c'],
  crimson: '#8e1e2c',
  black: '#232229',
  smokebox: '#26252b',
  wheel: '#a8262e',
  copper: '#c07a3a',
  warm: '#ffcf8a',
  lamp: '#ffc979',
  wood: '#8a6a48',
  woodDark: '#5a4434',
}
const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`

// ---------------------------------------------------------------------------------------------------------
// Output

export type PoiCollider = { box: V3; pos: V3; rot?: V3 } | { cyl: [number, number]; pos: V3 }
export type SteamSrc = { x: number; y: number; z: number; n: number; rise: number; size: number; speed: number; dx: number; dz: number }
export type ClockFace = { pos: V3; ry: number; r: number }
export type StationPoi = {
  /** big silhouettes: platforms, buildings, canopy, footbridge, gantry, trees (snow on top) */
  big: THREE.BufferGeometry
  /** the three coaches (snow on their roofs) */
  coaches: THREE.BufferGeometry
  /** no snow: the engine in steam, swept paving, crossing planks, things under roofs */
  bare: THREE.BufferGeometry
  /** small props (hidden from far away) */
  detail: THREE.BufferGeometry
  glow: THREE.BufferGeometry
  detailGlow: THREE.BufferGeometry
  colliders: PoiCollider[]
  steam: SteamSrc[]
  clocks: ClockFace[]
  /** big forest pines round the edge (drawn instanced with the forest's own model; scale 1 ≈ 10 m) */
  pines: { x: number; z: number; s: number; ry: number }[]
  /** the warm point light under the canopy */
  light: V3
  spots: { cart: V3; cab: V3 }
  /** sign anchors (S frame) */
  signs: { tickets: V3; timetable: V3; streetBoard: V3; platformBoard: V3 }
}

// ---------------------------------------------------------------------------------------------------------
// Part helpers

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4()
const YAXIS = new THREE.Vector3(0, 1, 0)
const XAXIS = new THREE.Vector3(1, 0, 0)

/** a copy of `parts` posed at (x, y, z), turned `ry` about Y and scaled uniformly by `s` */
function place(parts: Part[], x: number, y: number, z: number, ry = 0, s = 1): Part[] {
  _q.setFromAxisAngle(YAXIS, ry)
  return parts.map((pt) => {
    const [px, py, pz] = pt.pos ?? [0, 0, 0]
    _v.set(px * s, py * s, pz * s).applyQuaternion(_q)
    const [rx, ry2, rz] = pt.rot ?? [0, 0, 0]
    _q2.setFromEuler(_e.set(rx, ry2, rz)).premultiply(_q)
    _e.setFromQuaternion(_q2, 'XYZ')
    const sc = pt.scale ?? 1
    return { ...pt, pos: [x + _v.x, y + _v.y, z + _v.z] as V3, rot: [_e.x, _e.y, _e.z] as V3, scale: typeof sc === 'number' ? sc * s : ([sc[0] * s, sc[1] * s, sc[2] * s] as V3) }
  })
}

/** a window on a wall facing +z (centre at the origin); arch adds a round head, glow tints the pane */
function windowParts(w: number, h: number, o: { arch?: boolean; sill?: boolean; glow?: string; bars?: boolean; frame?: string; i?: number } = {}): Part[] {
  const fr = o.frame ?? C.stone
  const glow = o.glow ?? C.warm
  const out: Part[] = [p(B(w + 0.28, h + 0.28, 0.06), fr, [0, 0, 0.03]), g(B(w, h, 0.02), glow, [0, 0, 0.07], o.i ?? 1.7)]
  if (o.bars !== false) out.push(p(B(0.05, h, 0.025), C.bar, [0, 0, 0.09]), p(B(w, 0.05, 0.025), C.bar, [0, h * 0.2, 0.09]))
  if (o.sill !== false) out.push(p(B(w + 0.42, 0.1, 0.2), fr, [0, -h / 2 - 0.19, 0.1]))
  if (o.arch) {
    out.push(p(new THREE.CircleGeometry(w / 2 + 0.14, 12, 0, Math.PI), fr, [0, h / 2 + 0.13, 0.06]))
    out.push(g(new THREE.CircleGeometry(w / 2, 12, 0, Math.PI), glow, [0, h / 2, 0.075], o.i ?? 1.7))
    out.push(p(B(0.22, 0.3, 0.1), fr, [0, h / 2 + w / 2 + 0.1, 0.07]))
  } else out.push(p(B(w + 0.36, 0.16, 0.1), fr, [0, h / 2 + 0.2, 0.06]))
  return out
}

/** a door on a wall facing +z, its foot at the origin */
function doorParts(w: number, h: number, color: string, o: { double?: boolean; fan?: boolean } = {}): Part[] {
  const dark = shade(color, 0.72)
  const out: Part[] = [p(B(w + 0.3, h + 0.18, 0.06), C.stone, [0, (h + 0.18) / 2, 0.03]), p(B(w, h, 0.06), color, [0, h / 2, 0.07])]
  const cols = o.double ? [-w / 4, w / 4] : [0]
  for (const x of cols) for (const y of [0.3, 0.7]) out.push(p(B((o.double ? w / 2 : w) * 0.6, h * 0.26, 0.02), dark, [x, h * y, 0.105]))
  if (o.double) out.push(p(B(0.03, h, 0.02), dark, [0, h / 2, 0.105]))
  out.push(p(Sp(0.045, 6, 4), C.brass, [o.double ? 0.1 : w * 0.36, h * 0.5, 0.125]))
  if (o.fan) {
    out.push(p(new THREE.CircleGeometry(w / 2 + 0.15, 12, 0, Math.PI), C.stone, [0, h + 0.18, 0.05]))
    out.push(g(new THREE.CircleGeometry(w / 2, 12, 0, Math.PI), C.warm, [0, h + 0.05, 0.065], 1.8))
  }
  return out
}

/** a Victorian platform gas lamp (lantern centre at y 3.5) */
const LAMP: Part[] = [
  p(Cy(0.17, 0.21, 0.5, 8), C.green, [0, 0.25, 0]),
  p(Cy(0.11, 0.11, 0.1, 8), C.green, [0, 0.56, 0]),
  p(Cy(0.06, 0.085, 2.6, 8), C.green, [0, 1.85, 0]),
  p(B(0.6, 0.05, 0.05), C.green, [0, 2.95, 0]),
  p(Cy(0.08, 0.14, 0.2, 6), C.iron, [0, 3.22, 0]),
  g(B(0.24, 0.36, 0.24), C.lamp, [0, 3.5, 0], 2.8),
  ...[
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ].map(([a, b]) => p(B(0.03, 0.4, 0.03), C.iron, [a * 0.135, 3.5, b * 0.135])),
  p(Co(0.25, 0.24, 4), C.iron, [0, 3.82, 0], [0, Math.PI / 4, 0]),
  p(Sp(0.045, 6, 4), C.iron, [0, 3.97, 0]),
]
/** a lamp with a holly sprig and a red bow below the lantern */
const LAMP_DRESSED: Part[] = [
  ...LAMP,
  ...[0, 2.1, 4.2].map((a) => p(Ic(0.11, 0), '#24492f', [Math.cos(a) * 0.1, 2.88, Math.sin(a) * 0.1])),
  p(B(0.22, 0.12, 0.06), '#c8302a', [0, 2.82, 0.12]),
  ...[-1, 1].map((s) => p(B(0.05, 0.22, 0.03), '#c8302a', [s * 0.06, 2.68, 0.13], [0, 0, s * 0.3])),
]

/** a wall lantern on a short bracket (wall at z 0, facing +z) */
const WALL_LANTERN: Part[] = [
  p(B(0.06, 0.06, 0.34), C.iron, [0, 0, 0.17]),
  p(B(0.2, 0.05, 0.2), C.iron, [0, -0.2, 0.34]),
  g(B(0.16, 0.26, 0.16), C.lamp, [0, -0.04, 0.34], 2.6),
  p(Co(0.17, 0.16, 4), C.iron, [0, 0.17, 0.34], [0, Math.PI / 4, 0]),
]

/** a luggage trolley; `load` picks what's stacked on it. The deck top is at y 0.45. */
function cartParts(load: 'trunks' | 'mail' | 'cases'): Part[] {
  const out: Part[] = [
    p(B(2.4, 0.1, 1.2), C.wood, [0, 0.4, 0]),
    ...[-0.55, 0.55].map((z) => p(B(2.4, 0.12, 0.07), C.iron, [0, 0.31, z])),
    ...[-0.95, 0.95].flatMap((x) => [-0.56, 0.56].map((z) => p(Cy(0.18, 0.18, 0.07, 10), C.iron, [x, 0.18, z], alongZ))),
    p(Cy(0.03, 0.03, 1.1, 6), C.iron, [1.55, 0.75, 0], [0, 0, -0.75]),
    p(Cy(0.04, 0.04, 0.8, 6), C.woodDark, [1.93, 1.15, 0], alongZ),
  ]
  if (load === 'trunks') {
    // two stacks at the ends, a clear gap in the middle
    out.push(
      p(B(0.72, 0.5, 1.0), '#5a3a28', [-0.85, 0.7, 0]),
      p(B(0.74, 0.06, 1.02), C.brass, [-0.85, 0.76, 0]),
      p(B(0.62, 0.38, 0.86), '#b3203a', [-0.85, 1.14, 0.03]),
      p(B(0.5, 0.3, 0.7), '#a8443a', [-0.85, 1.48, -0.02]),
      p(Cy(0.22, 0.22, 0.28, 12), '#e8dcc0', [-0.85, 1.77, 0.05]),
      p(B(0.7, 0.55, 1.0), '#2f5a3a', [0.85, 0.73, 0]),
      p(B(0.72, 0.06, 1.02), C.brass, [0.85, 0.8, 0]),
      p(B(0.6, 0.32, 0.88), C.wood, [0.85, 1.16, 0]),
      p(B(0.42, 0.3, 0.42), '#c8302a', [0.85, 1.47, 0.1]),
      p(B(0.44, 0.04, 0.08), '#e8c547', [0.85, 1.63, 0.1]),
      p(B(0.08, 0.04, 0.44), '#e8c547', [0.85, 1.63, 0.1]),
    )
  } else if (load === 'mail') {
    const sacks: V3[] = [
      [-0.7, 0.72, -0.2],
      [-0.6, 0.7, 0.3],
      [0.1, 0.72, 0.1],
      [-0.3, 1.08, 0.05],
    ]
    for (const s of sacks) out.push(p(Sp(0.36, 8, 6), '#c8b48a', s, [0, 0, 0.3], [1.1, 0.75, 0.9]))
    out.push(p(B(0.5, 0.4, 0.5), '#b3203a', [0.75, 0.65, -0.2]), p(B(0.4, 0.3, 0.35), '#2f5a3a', [0.8, 0.65, 0.33]), p(B(0.36, 0.28, 0.36), '#e8dcc0', [0.75, 1.0, -0.15]))
    out.push(p(B(0.52, 0.04, 0.08), '#e8c547', [0.75, 0.86, -0.2]), p(B(0.08, 0.04, 0.52), '#e8c547', [0.75, 0.86, -0.2]))
  } else {
    out.push(p(B(0.75, 0.5, 0.5), '#7a3a2a', [-0.6, 0.7, -0.2]), p(B(0.7, 0.45, 0.45), '#3a5a8a', [-0.55, 0.68, 0.32]), p(B(0.6, 0.4, 0.42), '#c8a050', [-0.5, 1.12, 0.05]))
    out.push(p(Cy(0.25, 0.25, 0.32, 12), '#b3203a', [0.6, 0.61, 0]), p(B(0.5, 0.3, 0.6), '#e8dcc0', [0.65, 0.92, 0.05]))
  }
  return out
}

/** a station cat sitting up, tail curled round (faces +z) */
const CAT: Part[] = [
  p(Sp(0.15, 9, 7), '#d08a3a', [0, 0.15, -0.02], [0, 0, 0], [0.9, 1.05, 1.15]),
  p(Sp(0.1, 8, 6), '#d8964a', [0, 0.36, 0.06]),
  p(Sp(0.06, 6, 5), '#f0e2c8', [0, 0.31, 0.13]),
  ...[-1, 1].map((s) => p(Co(0.04, 0.09, 4), '#c07a30', [s * 0.055, 0.46, 0.05], [0, 0, -s * 0.2])),
  p(new THREE.TorusGeometry(0.15, 0.03, 5, 10, Math.PI), '#c07a30', [0.02, 0.03, 0.02], [Math.PI / 2, 0, 0.4]),
  ...[-1, 1].map((s) => p(Sp(0.015, 4, 3), '#3a5a2a', [s * 0.035, 0.38, 0.15])),
]

/** a robin (faces +z) */
const ROBIN: Part[] = [
  p(Sp(0.06, 7, 5), '#6b4a32', [0, 0.07, 0], [0, 0, 0], [0.9, 0.9, 1.2]),
  p(Sp(0.045, 6, 5), '#d0402a', [0, 0.07, 0.035]),
  p(Sp(0.035, 6, 5), '#6b4a32', [0, 0.12, 0.04]),
  p(Co(0.01, 0.03, 4), '#e0b030', [0, 0.12, 0.08], [Math.PI / 2, 0, 0]),
  p(B(0.04, 0.01, 0.07), '#4e3424', [0, 0.07, -0.08], [0.4, 0, 0]),
]

// ---------------------------------------------------------------------------------------------------------
// The builder

export function buildStationPoi(): StationPoi {
  const buckets = { big: [] as Part[], coaches: [] as Part[], bare: [] as Part[], detail: [] as Part[] }
  const extra = { big: [] as THREE.BufferGeometry[], coaches: [] as THREE.BufferGeometry[], bare: [] as THREE.BufferGeometry[], detail: [] as THREE.BufferGeometry[] }
  const glowExtra: THREE.BufferGeometry[] = []
  const detailGlowExtra: THREE.BufferGeometry[] = []
  const colliders: PoiCollider[] = []
  const steam: SteamSrc[] = []
  /** chimney smoke: a leaning plume of a few big soft billows (`k` scales it) */
  const smoke = (x: number, y: number, z: number, k = 1, speed = 0.065) => steam.push({ x, y, z, n: 5, rise: 5.0 * k, size: 0.52 * k, speed, dx: 0.16, dz: -0.4 })
  /** the thin wisp off a stove pipe, a brazier or a kettle: three little puffs */
  const wisp = (x: number, y: number, z: number) => steam.push({ x, y, z, n: 3, rise: 1.5, size: 0.17, speed: 0.2, dx: 0.14, dz: -0.3 })
  const clocks: ClockFace[] = []
  type Bk = keyof typeof buckets
  const BIG = buckets.big, BARE = buckets.bare, DET = buckets.detail, COACH = buckets.coaches

  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, rot?: V3) => colliders.push({ box: [hx, hy, hz], pos: [x, y, z], rot })
  const cyl = (x: number, y: number, z: number, r: number, hh: number) => colliders.push({ cyl: [hh, r], pos: [x, y, z] })
  /** a built prop (with its own vertex colours) at a pose, into a bucket */
  const put = (b: Bk, prop: Prop, x: number, y: number, z: number, ry = 0, s = 1) => {
    _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(YAXIS, ry), _s.set(s, s, s))
    if (prop.solid) extra[b].push(prop.solid.clone().applyMatrix4(_m))
    if (prop.glow) (b === 'detail' ? detailGlowExtra : glowExtra).push(prop.glow.clone().applyMatrix4(_m))
  }
  const rand = rng(5150)

  /** a ramp off a platform end: top edge at xTop (y PH) down to the ground at xBot, across z0..z1 */
  const ramp = (xTop: number, xBot: number, z0: number, z1: number) => {
    const run = xBot - xTop, L = Math.abs(run), len = Math.hypot(L, PH), a = Math.atan2(PH, L), th = 0.3, sx = Math.sign(run)
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(sx * L, 0)
    sh.lineTo(0, PH)
    sh.closePath()
    BIG.push(p(new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false }), C.plat, [xTop, 0, z0]))
    const cx = (xTop + xBot) / 2 - (th / 2) * ((sx * PH) / len), cy = PH / 2 - (th / 2) * (L / len)
    box(cx, cy, (z0 + z1) / 2, len / 2, th / 2, (z1 - z0) / 2, [0, 0, sx > 0 ? -a : a])
  }
  /** paving slabs (swept, no snow) over x0..x1 × z0..z1 at height y; about `skip` of them lie under drifts
   * (in patches, not singly); `keep` marks walks that are always swept */
  const drift = (x: number, z: number) => 0.5 + 0.3 * Math.sin(x * 0.31 + 1.7) * Math.cos(z * 0.27 - 0.6) + 0.2 * Math.sin(x * 0.13 - z * 0.21 + 2.2)
  const paving = (x0: number, x1: number, z0: number, z1: number, y: number, skip = 0, size = 1.2, keep?: (x: number, z: number) => boolean) => {
    const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size))
    const sx = (x1 - x0) / nx, sz = (z1 - z0) / nz
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const x = x0 + (i + 0.5) * sx, z = z0 + (j + 0.5) * sz
        const r = rand()
        if (skip && !keep?.(x, z) && drift(x, z) + (r - 0.5) * 0.16 < skip) continue
        BARE.push(p(B(sx - 0.05, 0.04, sz - 0.05), C.paving[Math.floor(rand() * C.paving.length)], [x, y + 0.02, z]))
      }
  }
  /**
   * Small granite setts (about `size` m) in running bond over x0..x1 × z0..z1, every one a slightly different
   * grey, with soft low drifts of snow lying over them in patches (about `snow` of the area, never on the
   * `keep` walks). `hole` leaves out setts under something round (the tree's island).
   */
  const setts = (x0: number, x1: number, z0: number, z1: number, size: number, snow: number, keep?: (x: number, z: number) => boolean, hole?: [number, number, number]) => {
    const nz = Math.max(1, Math.round((z1 - z0) / size)), sz = (z1 - z0) / nz
    const nx = Math.max(1, Math.round((x1 - x0) / size)), sx = (x1 - x0) / nx
    const geo = B(sx - 0.06, 0.05, sz - 0.06), half = B(sx / 2 - 0.06, 0.05, sz - 0.06)
    const col = new THREE.Color(), warm = new THREE.Color('#9a8a78'), cool = new THREE.Color('#7c8494')
    for (let j = 0; j < nz; j++) {
      const z = z0 + (j + 0.5) * sz
      // running bond: odd rows start and end with a half sett
      const odd = j % 2 === 1
      for (let i = 0; i < (odd ? nx + 1 : nx); i++) {
        let x: number, g0 = geo
        if (!odd) x = x0 + (i + 0.5) * sx
        else if (i === 0) (x = x0 + sx / 4), (g0 = half)
        else if (i === nx) (x = x1 - sx / 4), (g0 = half)
        else x = x0 + i * sx
        if (hole && Math.hypot(x - hole[0], z - hole[1]) < hole[2]) continue
        col.set(C.paving[Math.floor(rand() * C.paving.length)]).multiplyScalar(0.9 + rand() * 0.18)
        if (rand() < 0.12) col.lerp(rand() < 0.5 ? warm : cool, 0.35)
        BARE.push(p(g0, '#' + col.getHexString(), [x, 0.025, z], [0, (rand() - 0.5) * 0.04, 0]))
      }
    }
    // snow lying over the setts in soft mounds where the noise gathers it (and along the edges, where it drifts
    // off the snowfield): each mound two or three overlapping low humps, sunk a little so its rim fades in
    if (snow > 0) {
      const mound = Dome(1, 16, 6)
      for (let z = z0 + 1.6; z < z1 - 1.0; z += 3.4)
        for (let x = x0 + 1.6; x < x1 - 1.0; x += 3.4) {
          const px = x + (rand() - 0.5) * 2.0, pz = z + (rand() - 0.5) * 2.0
          if (keep?.(px, pz)) continue
          if (hole && Math.hypot(px - hole[0], pz - hole[1]) < hole[2] + 1.2) continue
          const edge = Math.min(px - x0, x1 - px, pz - z0, z1 - pz) < 2.2 ? 0.25 : 0
          if (drift(px, pz) + (rand() - 0.5) * 0.2 - edge > snow) continue
          const n = rand() < 0.5 ? 3 : 2, a0 = rand() * Math.PI * 2
          for (let k = 0; k < n; k++) {
            const a = a0 + k * 2.1, d = k ? 0.6 + rand() * 0.5 : 0
            const qx = px + Math.cos(a) * d, qz = pz + Math.sin(a) * d
            if (k && keep?.(qx, qz)) continue
            const r = (k ? 0.55 : 0.9) + rand() * 0.5
            BIG.push(p(mound, '#f6f8fd', [qx, -0.02, qz], [0, a0 + rand(), 0], [r * (1 + rand() * 0.6), 0.13 + rand() * 0.09, r]))
          }
        }
    }
  }
  const lamp = (b: Part[], x: number, y: number, z: number, dressed = false, ry = 0) => {
    b.push(...place(dressed ? LAMP_DRESSED : LAMP, x, y, z, ry))
    cyl(x, y + 1.6, z, 0.2, 1.6)
  }

  // ------------------------------------------------------------------------------------------------------
  // platforms

  {
    // platform 1: brick face, stone coping and a yellow line along the edge, ramps at both ends
    BIG.push(p(B(P1.x1 - P1.x0, PH, P1.ze - P1.zb), C.plat, [(P1.x0 + P1.x1) / 2, PH / 2, (P1.zb + P1.ze) / 2]))
    box((P1.x0 + P1.x1) / 2, PH / 2, (P1.zb + P1.ze) / 2, (P1.x1 - P1.x0) / 2, PH / 2, (P1.ze - P1.zb) / 2)
    BARE.push(p(B(P1.x1 - P1.x0, 0.08, 0.56), C.coping, [(P1.x0 + P1.x1) / 2, PH + 0.04, P1.ze - 0.25]))
    BARE.push(p(B(P1.x1 - P1.x0, 0.02, 0.1), C.yellow, [(P1.x0 + P1.x1) / 2, PH + 0.05, P1.ze - 0.75]))
    ramp(P1.x0, P1.x0 - 4, P1.zb, P1.ze)
    ramp(P1.x1, P1.x1 + 4, P1.zb, P1.ze)
    // paving under the canopy
    paving(CAN.x0, CAN.x1, P1.zb, P1.ze - 0.85, PH)
    // two steps down from the platform behind its east half (between the building and the footbridge)
    BIG.push(p(B(6, PH / 2, 0.7), C.plat, [21.5, PH / 4, P1.zb - 0.35]))
    box(21.5, PH / 4, P1.zb - 0.35, 3, PH / 4, 0.35)

    // platform 2 (beyond the loop)
    BIG.push(p(B(P2.x1 - P2.x0, PH, P2.zb - P2.ze), C.plat, [(P2.x0 + P2.x1) / 2, PH / 2, (P2.ze + P2.zb) / 2]))
    box((P2.x0 + P2.x1) / 2, PH / 2, (P2.ze + P2.zb) / 2, (P2.x1 - P2.x0) / 2, PH / 2, (P2.zb - P2.ze) / 2)
    BARE.push(p(B(P2.x1 - P2.x0, 0.08, 0.56), C.coping, [(P2.x0 + P2.x1) / 2, PH + 0.04, P2.ze + 0.25]))
    BARE.push(p(B(P2.x1 - P2.x0, 0.02, 0.1), C.yellow, [(P2.x0 + P2.x1) / 2, PH + 0.05, P2.ze + 0.75]))
    ramp(P2.x0, P2.x0 - 4, P2.ze, P2.zb)
    ramp(P2.x1, P2.x1 + 4, P2.ze, P2.zb)
    // a picket fence along platform 2's back edge
    for (let x = P2.x0 + 1.45; x < P2.x1 - 1.2; x += 2.7) put('detail', PICKET, x, PH, P2.zb - 0.12, Math.PI)
    box((P2.x0 + P2.x1) / 2, PH + 0.55, P2.zb - 0.12, (P2.x1 - P2.x0) / 2 - 0.2, 0.55, 0.06)
  }

  // ------------------------------------------------------------------------------------------------------
  // the station building: booking hall and waiting room, clock tower at the west end

  {
    const { x0, x1, z0, z1, h } = BLD
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0
    const pitch = 0.74, over = 0.45, eave = 5.1
    BIG.push(p(B(W, h, D), C.brick, [cx, h / 2, cz]))
    BIG.push(p(B(W + 0.12, 0.55, D + 0.12), C.brickDark, [cx, 0.27, cz]))
    BIG.push(p(B(W + 0.16, 0.2, D + 0.16), C.stone, [cx, h - 0.12, cz]))
    BIG.push(...place(gable(W, D, eave, pitch, C.slate, over, 0.2), cx, 0, cz))
    BIG.push(...place(gableEnds(W, D, eave + over * Math.tan(pitch) - 0.12, pitch, C.brick), cx, 0, cz))
    const ridge = eave + (D / 2 + over) * Math.tan(pitch)
    BIG.push(p(B(W + 0.95, 0.16, 0.26), C.brickDark, [cx, ridge + 0.1, cz]))
    // bargeboards and a finial on the east gable
    for (const s of [-1, 1]) {
      const half = D / 2 + over
      BIG.push(p(B(0.08, 0.32, half / Math.cos(pitch) + 0.1), C.cream, [x1 + over + 0.02, eave + (half * Math.tan(pitch)) / 2 - 0.05, cz + (s * half) / 2], [s * pitch, 0, 0]))
    }
    BIG.push(p(Cy(0.04, 0.06, 0.9, 6), C.cream, [x1 + over + 0.02, ridge + 0.4, cz]), p(Sp(0.08, 6, 4), C.brass, [x1 + over + 0.02, ridge + 0.85, cz]))
    // chimneys
    for (const x of [5.4, 14.6]) {
      BIG.push(p(B(0.9, 3.0, 0.75), C.brick, [x, ridge - 0.1, cz]), p(B(1.06, 0.14, 0.9), C.stone, [x, ridge + 1.45, cz]))
      for (const dx of [-0.2, 0.2]) BIG.push(p(Cy(0.12, 0.15, 0.5, 8), '#a8603a', [x + dx, ridge + 1.75, cz]))
      smoke(x + 0.2, ridge + 2.05, cz, 1.25)
    }
    // dormers on both slopes
    for (const side of [1, -1]) {
      for (const x of [7.6, 12.4]) {
        const zc = cz + side * 1.55
        BIG.push(p(B(1.5, 1.7, 1.5), C.brick, [x, 6.45, zc]))
        BIG.push(...place(gable(1.5, 1.5, 7.3, 0.75, C.slate, 0.16, 0.14), x, 0, zc, Math.PI / 2))
        BIG.push(...place(gableEnds(1.5, 1.5, 7.3 + 0.16 * Math.tan(0.75) - 0.08, 0.75, C.cream), x, 0, zc, Math.PI / 2))
        BIG.push(...place(windowParts(0.62, 0.62, { sill: false, bars: true }), x, 6.6, zc + side * 0.75, side > 0 ? 0 : Math.PI))
      }
    }
    // quoins on the east corners
    for (let k = 0; k < 9; k++) {
      const y = 0.85 + k * 0.55, wide = k % 2 === 0
      for (const z of [z0, z1]) BIG.push(p(B(wide ? 0.6 : 0.4, 0.25, wide ? 0.4 : 0.6), C.stone, [x1 - (wide ? 0.29 : 0.19), y, z + (z === z0 ? 1 : -1) * (wide ? 0.19 : 0.29)]))
    }

    // platform side (z1, facing +z): ticket window, booking hall door, timetable, arched waiting-room windows, parcels door
    BIG.push(...place(windowParts(1.3, 1.0, { sill: false }), 4.4, PH + 1.55, z1))
    BARE.push(p(B(1.8, 0.08, 0.42), C.wood, [4.4, PH + 1.0, z1 + 0.21]), p(B(0.08, 0.6, 0.08), C.woodDark, [3.7, PH + 0.68, z1 + 0.38]), p(B(0.08, 0.6, 0.08), C.woodDark, [5.1, PH + 0.68, z1 + 0.38]))
    BIG.push(p(B(1.6, 0.4, 0.05), C.greenDark, [4.4, PH + 2.42, z1 + 0.03]))
    BIG.push(...place(doorParts(1.5, 2.5, C.green, { double: true, fan: true }), 6.75, PH, z1))
    BIG.push(p(B(2.0, 1.4, 0.06), C.woodDark, [8.75, PH + 1.75, z1 + 0.03]), p(B(1.84, 1.24, 0.02), '#1b3a30', [8.75, PH + 1.75, z1 + 0.07]))
    for (const x of [10.75, 12.65, 14.55]) BIG.push(...place(windowParts(1.0, 1.7, { arch: true }), x, PH + 1.65, z1))
    BIG.push(...place(doorParts(1.1, 2.3, C.maroon), 16.4, PH, z1))
    BIG.push(p(B(1.0, 0.24, 0.04), C.cream, [16.4, PH + 2.75, z1 + 0.03]))
    // a pair of railway posters (a snowy mountain and a seaside, for the far-away places on the timetable)
    for (const [x, sky] of [
      [3.15, '#6a8ec0'],
      [15.6, '#e8a050'],
    ] as const) {
      BIG.push(p(B(0.62, 0.86, 0.02), C.cream, [x, PH + 1.6, z1 + 0.02]), p(B(0.52, 0.5, 0.01), sky, [x, PH + 1.72, z1 + 0.035]), p(B(0.52, 0.2, 0.01), '#f4f6fb', [x, PH + 1.37, z1 + 0.035]), p(Co(0.2, 0.3, 4), '#5a6a8a', [x, PH + 1.62, z1 + 0.04], [0, 0, 0], [1, 1, 0.05]))
    }
    put('detail', WREATH, 6.75, PH + 2.0, z1 + 0.14)
    put('detail', WREATH, 16.4, PH + 1.85, z1 + 0.14)

    // street side (z0, facing -z): porch with columns and a pediment, the main doors, windows, lanterns
    const zp = z0 - 0.85
    BIG.push(p(B(4.6, PH, 1.7), C.stoneGrey, [cx, PH / 2, zp]))
    box(cx, PH / 2, zp, 2.3, PH / 2, 0.85)
    BIG.push(p(B(4.6, PH * (2 / 3), 0.42), C.stoneGrey, [cx, PH / 3, z0 - 1.91]), p(B(4.6, PH / 3, 0.42), C.stoneGrey, [cx, PH / 6, z0 - 2.33]))
    box(cx, PH / 3, z0 - 1.91, 2.3, PH / 3, 0.21)
    box(cx, PH / 6, z0 - 2.33, 2.3, PH / 6, 0.21)
    for (const x of [cx - 1.75, cx + 1.75]) {
      BIG.push(p(B(0.5, 0.25, 0.5), C.stone, [x, PH + 0.125, z0 - 1.45]), p(Cy(0.17, 0.2, 2.9, 12), C.stone, [x, PH + 1.7, z0 - 1.45]), p(B(0.5, 0.22, 0.5), C.stone, [x, PH + 3.25, z0 - 1.45]))
      cyl(x, PH + 1.6, z0 - 1.45, 0.24, 1.6)
    }
    BIG.push(p(B(4.7, 0.5, 1.8), C.stone, [cx, PH + 3.61, z0 - 0.9]))
    BIG.push(...place(gable(1.9, 4.7, PH + 3.86, 0.5, C.slate, 0.2, 0.16), cx, 0, z0 - 0.95, Math.PI / 2))
    BIG.push(...place(gableEnds(1.9, 4.7, PH + 3.86 + 0.2 * Math.tan(0.5) - 0.08, 0.5, C.stone), cx, 0, z0 - 0.95, Math.PI / 2))
    BIG.push(p(B(4.3, 0.44, 0.05), C.greenDark, [cx, PH + 3.61, z0 - 1.83]))
    BIG.push(...place(doorParts(1.9, 2.7, C.red, { double: true, fan: true }), cx, PH, z0, Math.PI))
    put('detail', WREATH, cx, PH + 2.0, z0 - 0.15, Math.PI)
    for (const x of [4.8, 7.0, 13.0, 15.2]) BIG.push(...place(windowParts(1.1, 1.7), x, PH + 1.75, z0, Math.PI))
    for (const x of [cx - 1.25, cx + 1.25]) DET.push(...place(WALL_LANTERN, x, PH + 2.55, z0, Math.PI))
    // east gable end: a window and a round attic light
    BIG.push(...place(windowParts(1.0, 1.6), x1, PH + 1.75, cz, Math.PI / 2))
    BIG.push(...place([p(Cy(0.45, 0.45, 0.06, 16), C.stone, [0, 0, 0.03], alongZ), g(Cy(0.33, 0.33, 0.03, 14), C.warm, [0, 0, 0.07], 1.6, alongZ)], x1, 6.6, cz, Math.PI / 2))
    box(cx, h / 2, cz, W / 2, h / 2, D / 2)
  }

  // the clock tower
  {
    const { x0, x1, z0, z1, h } = TWR
    const tx = (x0 + x1) / 2, tz = (z0 + z1) / 2, S = x1 - x0
    BIG.push(p(B(S, h, S), C.brick, [tx, h / 2, tz]), p(B(S + 0.12, 0.55, S + 0.12), C.brickDark, [tx, 0.27, tz]))
    for (const y of [5.45, 9.25]) BIG.push(p(B(S + 0.16, 0.2, S + 0.16), C.stone, [tx, y, tz]))
    BIG.push(p(B(S + 0.5, 0.32, S + 0.5), C.stone, [tx, h + 0.16, tz]), p(B(S + 0.3, 0.2, S + 0.3), C.stone, [tx, h - 0.1, tz]))
    // quoins below the clock stage, pilasters beside the clocks
    for (const [qx, qz, sx, sz] of [
      [x0, z0, 1, 1],
      [x0, z1, 1, -1],
      [x1, z0, -1, 1],
      [x1, z1, -1, -1],
    ] as const) {
      for (let k = 0; k < 14; k++) {
        const wide = k % 2 === 0
        BIG.push(p(B(wide ? 0.6 : 0.42, 0.26, wide ? 0.42 : 0.6), C.stone, [qx + sx * (wide ? 0.28 : 0.19), 0.85 + k * 0.6, qz + sz * (wide ? 0.19 : 0.28)]))
      }
      BIG.push(p(B(0.46, 2.75, 0.46), C.stone, [qx + sx * 0.21, 10.75, qz + sz * 0.21]))
    }
    // a clock on every face, a little gablet over each
    const faces: [number, number, number][] = [
      [tx, z1, 0],
      [tx, z0, Math.PI],
      [x0, tz, -Math.PI / 2],
      [x1, tz, Math.PI / 2],
    ]
    const clockParts: Part[] = [
      p(Cy(0.95, 0.95, 0.1, 24), '#2b2a2e', [0, 0, 0.05], alongZ),
      g(Cy(0.82, 0.82, 0.03, 24), '#f6ecd2', [0, 0, 0.11], 1.25, alongZ),
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return p(B(i % 3 === 0 ? 0.07 : 0.045, i % 3 === 0 ? 0.17 : 0.11, 0.02), '#2b2a2e', [Math.sin(a) * 0.68, Math.cos(a) * 0.68, 0.135], [0, 0, -a])
      }),
      p(B(1.5, 0.12, 0.2), C.stone, [0, -1.1, 0.1]),
    ]
    for (const [fx, fz, ry] of faces) {
      BIG.push(...place(clockParts, fx, 10.75, fz, ry))
      clocks.push({ pos: [fx + Math.sin(ry) * 0.15, 10.75, fz + Math.cos(ry) * 0.15], ry, r: 0.82 })
    }
    // the spire, finial and weathervane (a little engine)
    BIG.push(p(Co(3.25, 5.6, 4), C.slate, [tx, h + 0.32 + 2.8, tz], [0, Math.PI / 4, 0]))
    for (const [fx, fz, ry] of faces) {
      // small lucarnes on the spire faces
      const inset = S / 2 - 2.3 * (1 - 1.18 / 5.6) + 0.12
      BIG.push(...place([p(B(0.7, 0.9, 0.5), C.slate, [0, 0, 0]), g(B(0.32, 0.42, 0.02), C.warm, [0, -0.05, 0.26], 1.5), ...place(gable(0.5, 0.7, 0.42, 0.7, C.slateDark, 0.08, 0.08), 0, 0, 0, Math.PI / 2)], fx - Math.sin(ry) * inset, h + 1.5, fz - Math.cos(ry) * inset, ry))
    }
    const top = h + 0.32 + 5.6
    BIG.push(p(Cy(0.04, 0.06, 1.4, 6), C.iron, [tx, top + 0.55, tz]), p(Sp(0.12, 8, 6), C.brass, [tx, top + 0.12, tz]))
    BIG.push(p(B(0.95, 0.05, 0.03), C.brass, [tx, top + 0.95, tz]), p(Co(0.1, 0.24, 4), C.brass, [tx + 0.57, top + 0.95, tz], [0, 0, -Math.PI / 2]), p(B(0.22, 0.26, 0.02), C.brass, [tx - 0.45, top + 0.95, tz]))
    BIG.push(p(B(0.42, 0.18, 0.03), C.brass, [tx, top + 1.12, tz]), p(Cy(0.05, 0.05, 0.12, 6), C.brass, [tx + 0.14, top + 1.25, tz]))
    // windows and the arched street door
    BIG.push(...place(windowParts(0.62, 1.7, { arch: true }), x0, 7.0, tz, -Math.PI / 2))
    BIG.push(...place(windowParts(0.62, 1.7, { arch: true }), x0, 2.6, tz, -Math.PI / 2))
    BIG.push(...place(windowParts(0.62, 1.4, { arch: true }), tx, 7.1, z1))
    BIG.push(...place(windowParts(0.62, 1.4, { arch: true }), tx, 6.4, z0, Math.PI))
    BIG.push(...place(doorParts(1.1, 2.3, C.green, { fan: true }), tx, 0, z0, Math.PI))
    DET.push(...place(WALL_LANTERN, tx + 0.95, 2.4, z0, Math.PI))
    box(tx, h / 2, tz, S / 2, h / 2, S / 2)
  }

  // ------------------------------------------------------------------------------------------------------
  // the canopy over platform 1: iron columns, a valance with a holly garland, hanging lamps and a clock

  {
    const len = CAN.x1 - CAN.x0, cx = (CAN.x0 + CAN.x1) / 2, zc = (CAN.zb + CAN.zf) / 2, yc = (CAN.yb + CAN.yf) / 2
    const slope = Math.atan2(CAN.yb - CAN.yf, CAN.zf - CAN.zb), depth = Math.hypot(CAN.zf - CAN.zb, CAN.yb - CAN.yf)
    BIG.push(p(B(len + 0.3, 0.14, depth + 0.12), '#3a3a40', [cx, yc, zc], [slope, 0, 0]))
    BIG.push(p(B(len + 0.32, 0.06, depth + 0.14), '#d8d4cc', [cx, yc - 0.1, zc], [slope, 0, 0]))
    const colZ = -3.0, beamY = canY(colZ) - 0.07 - 0.13
    BIG.push(p(B(len, 0.26, 0.18), C.green, [cx, beamY, colZ]))
    BIG.push(p(B(7.5, 0.26, 0.18), C.green, [21.25, canY(-8.85) - 0.2, -8.85]))
    for (let x = CAN.x0 + 0.4; x <= CAN.x1; x += 2.2) BIG.push(p(B(0.1, 0.16, depth), C.green, [x, yc - 0.17, zc], [slope, 0, 0]))
    const column = (x: number, z: number, topY: number) => {
      const h = topY - PH - 0.3
      BIG.push(p(Cy(0.2, 0.23, 0.32, 8), C.green, [x, PH + 0.16, z]), p(Cy(0.085, 0.1, h, 8), C.green, [x, PH + 0.3 + h / 2, z]), p(Cy(0.22, 0.12, 0.22, 8), C.green, [x, topY - 0.11, z]))
      for (const s of [-1, 1]) BIG.push(p(B(1.3, 0.07, 0.05), C.green, [x + s * 0.48, topY - 0.36, z], [0, 0, s * 0.62]))
      BIG.push(p(new THREE.TorusGeometry(0.22, 0.025, 4, 10), C.green, [x - 0.62, topY - 0.38, z]), p(new THREE.TorusGeometry(0.22, 0.025, 4, 10), C.green, [x + 0.62, topY - 0.38, z]))
      cyl(x, PH + (topY - PH) / 2, z, 0.16, (topY - PH) / 2)
    }
    for (const x of [0.6, 5.0, 9.4, 13.8, 18.2, 22.6]) column(x, colZ, beamY - 0.13)
    for (const x of [18.2, 22.6]) column(x, -8.85, canY(-8.85) - 0.33)
    // valance: pointed boards along the front and both ends
    const boards = (x0: number, z0: number, x1: number, z1: number, top0: number, top1: number, bucket: Part[]) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.25), ry = Math.atan2(-(z1 - z0), x1 - x0)
      const tilt = Math.atan2(top1 - top0, L)
      bucket.push(p(B(Math.hypot(L, top1 - top0), 0.14, 0.06), C.green, [(x0 + x1) / 2, (top0 + top1) / 2, (z0 + z1) / 2], new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, tilt, 'YXZ')), 'XYZ').toArray().slice(0, 3) as V3))
      for (let i = 0; i <= n; i++) {
        const f = i / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, top = top0 + (top1 - top0) * f
        bucket.push(p(B(0.19, 0.4, 0.03), C.cream, [x, top - 0.25, z], [0, ry, 0]))
        bucket.push(...place([p(Co(0.12, 0.18, 4), C.cream, [0, 0, 0], [Math.PI, 0, 0], [1, 1, 0.2])], x, top - 0.54, z, ry))
      }
    }
    boards(CAN.x0, CAN.zf + 0.02, CAN.x1, CAN.zf + 0.02, CAN.yf - 0.08, CAN.yf - 0.08, BIG)
    boards(CAN.x0 - 0.12, CAN.zf, CAN.x0 - 0.12, CAN.zb, CAN.yf - 0.05, CAN.yb - 0.05, BIG)
    boards(CAN.x1 + 0.12, CAN.zf, CAN.x1 + 0.12, CAN.zb, CAN.yf - 0.05, CAN.yb - 0.05, BIG)
    // holly garland swagged along the front valance with red bows and coloured bulbs
    const BULBS = ['#ffd060', '#ff5a48', '#70c8ff', '#fff4e0', '#80ff90']
    for (let x = CAN.x0 + 0.1, k = 0; x < CAN.x1; x += 0.2, k++) {
      const f = ((x - CAN.x0) % 2.2) / 2.2
      const y = CAN.yf - 0.12 - Math.sin(f * Math.PI) * 0.3
      DET.push(p(Ic(0.1, 0), k % 3 ? '#24492f' : '#2a5238', [x, y, CAN.zf + 0.07], [k, k * 0.7, 0]))
      if (k % 3 === 1) buckets.detail.push(g(Sp(0.045, 5, 4), BULBS[k % BULBS.length], [x, y - 0.07, CAN.zf + 0.12], 3))
    }
    for (let x = CAN.x0 + 0.1; x <= CAN.x1; x += 2.2) DET.push(p(B(0.24, 0.14, 0.06), '#c8302a', [x, CAN.yf - 0.1, CAN.zf + 0.14]), ...[-1, 1].map((s) => p(B(0.06, 0.24, 0.03), '#c8302a', [x + s * 0.06, CAN.yf - 0.27, CAN.zf + 0.15], [0, 0, s * 0.3])))
    // hanging lamps
    for (const x of [3.0, 7.4, 16.0, 20.4, 24.0]) {
      const z = -5.6, y = canY(z) - 0.75
      DET.push(p(Cy(0.015, 0.015, 0.65, 4), C.iron, [x, y + 0.42, z]), p(Co(0.24, 0.18, 4), C.iron, [x, y + 0.24, z], [0, Math.PI / 4, 0]), p(B(0.18, 0.05, 0.18), C.iron, [x, y - 0.2, z]))
      buckets.detail.push(g(B(0.2, 0.3, 0.2), C.lamp, [x, y, z], 2.6))
    }
    // a double-faced clock hanging from the front beam
    const ckx = 11.7, cky = beamY - 0.62
    BIG.push(p(Cy(0.44, 0.44, 0.22, 20), C.green, [ckx, cky, colZ], alongZ), p(B(0.06, 0.4, 0.06), C.green, [ckx, cky + 0.6, colZ]), p(Sp(0.07, 6, 4), C.brass, [ckx, cky + 0.48, colZ]))
    for (const s of [1, -1]) {
      BIG.push(g(Cy(0.37, 0.37, 0.02, 20), '#f6ecd2', [ckx, cky, colZ + s * 0.115], 1.25, alongZ))
      clocks.push({ pos: [ckx, cky, colZ + s * 0.14], ry: s > 0 ? 0 : Math.PI, r: 0.37 })
    }
    // pigeons on the canopy roof
    for (const [x, z, ry] of [
      [4.2, -4.2, 0.4],
      [4.7, -4.5, 2.2],
      [13.5, -6.8, -1.0],
      [19.8, -3.2, 1.6],
    ] as const)
      put('detail', PIGEON, x, canY(z) + 0.07, z, ry)
  }

  // ------------------------------------------------------------------------------------------------------
  // platform 1 furniture

  {
    // benches under the canopy along the building and in front of the tower (swept, no snow)
    for (const x of [11.7, 14.0]) {
      put('bare', BENCH, x, PH, P1.zb + 0.62)
      box(x, PH + 0.45, P1.zb + 0.62, 0.9, 0.45, 0.3)
    }
    // the luggage trolley of trunks (a hiding spot), the station cat, a sack barrow, scales, fire buckets
    BARE.push(...place(cartParts('trunks'), 2.0, PH, -7.6))
    box(2.0, PH + 0.22, -7.6, 1.2, 0.22, 0.6)
    box(1.15, PH + 0.9, -7.6, 0.36, 0.5, 0.5)
    box(2.85, PH + 0.9, -7.6, 0.36, 0.45, 0.5)
    BARE.push(...place(CAT, 5.55, PH, P1.zb + 0.35, 0.5))
    BARE.push(
      ...place(
        [
          p(B(0.5, 0.06, 0.4), C.iron, [0, 0.03, 0]),
          p(B(0.08, 1.1, 0.08), C.iron, [0, 0.6, -0.15]),
          p(Cy(0.2, 0.2, 0.06, 14), '#c8302a', [0, 1.22, -0.12], alongZ),
          g(Cy(0.15, 0.15, 0.02, 12), '#f6ecd2', [0, 1.22, -0.085], 1.2, alongZ),
          p(B(0.6, 0.05, 0.5), '#8a8f98', [0, 0.18, 0]),
        ],
        3.2,
        PH,
        P1.zb + 0.32,
      ),
    )
    BARE.push(...place([p(B(1.2, 0.08, 0.1), C.wood, [0, 1.2, 0]), ...[-0.4, 0, 0.4].map((x) => p(Cy(0.13, 0.1, 0.24, 8), '#c8302a', [x, 1.0, 0.08]))], 1.3, PH, P1.zb + 0.06))
    // a chocolate machine and a weighing machine in front of the tower
    BARE.push(p(B(0.55, 1.5, 0.38), '#b8322a', [-0.9, PH + 0.75, P1.zb + 0.22]), g(B(0.35, 0.45, 0.02), '#ffe8b0', [-0.9, PH + 1.15, P1.zb + 0.42], 1.4), p(B(0.6, 0.08, 0.42), C.brass, [-0.9, PH + 1.53, P1.zb + 0.22]))
    box(-0.9, PH + 0.75, P1.zb + 0.22, 0.3, 0.75, 0.2)
    // a small Christmas tree in a tub at the canopy's east end
    BIG.push(...place(miniTree(1.2), 23.7, PH, -8.2))
    cyl(23.7, PH + 1.2, -8.2, 0.55, 1.2)
    // the open east end: lamps, a mail trolley, milk churns, a bench
    lamp(BIG, -2.6, PH, -6.6, true)
    lamp(BIG, 29.6, PH, -4.6)
    lamp(BIG, 36.2, PH, -5.4, true)
    DET.push(...place(cartParts('mail'), 32.6, PH, -5.4, 0.08))
    box(32.6, PH + 0.5, -5.4, 1.25, 0.5, 0.62)
    for (const [x, z] of [
      [35.6, -8.4],
      [36.2, -8.6],
      [35.9, -7.9],
    ] as const)
      put('detail', MILK_CHURN, x, PH, z)
    put('detail', BENCH, -2.3, PH, P1.zb + 0.6)
    box(-2.3, PH + 0.45, P1.zb + 0.6, 0.9, 0.45, 0.3)
  }

  // ------------------------------------------------------------------------------------------------------
  // platform 2: a waiting shelter, lamps, a bench, a trolley of cases, the water crane, a nameboard

  {
    const sx0 = 9, sx1 = 16, sz0 = 7.3, sz1 = 10.35, cxs = (sx0 + sx1) / 2
    BIG.push(p(B(sx1 - sx0, 2.9, 0.14), C.cream, [cxs, PH + 1.45, sz1]), p(B(sx1 - sx0 + 0.02, 0.9, 0.16), C.green, [cxs, PH + 0.45, sz1]))
    for (const x of [sx0 + 0.07, sx1 - 0.07]) {
      BIG.push(p(B(0.14, 2.9, sz1 - sz0), C.cream, [x, PH + 1.45, (sz0 + sz1) / 2]), p(B(0.16, 0.9, sz1 - sz0 + 0.02), C.green, [x, PH + 0.45, (sz0 + sz1) / 2]))
      BIG.push(p(B(0.16, 0.9, 1.4), '#5a6878', [x, PH + 2.05, (sz0 + sz1) / 2]))
      box(x, PH + 1.45, (sz0 + sz1) / 2, 0.07, 1.45, (sz1 - sz0) / 2)
    }
    box(cxs, PH + 1.45, sz1, (sx1 - sx0) / 2, 1.45, 0.07)
    for (const x of [sx0 + 0.2, sx1 - 0.2]) BIG.push(p(Cy(0.07, 0.07, 2.9, 6), C.green, [x, PH + 1.45, sz0 + 0.05]))
    const ry0 = PH + 3.15, ry1 = PH + 2.85, rz0 = sz0 - 0.4, rz1 = sz1 + 0.3
    const rsl = Math.atan2(ry0 - ry1, rz1 - rz0)
    BIG.push(p(B(sx1 - sx0 + 0.6, 0.14, Math.hypot(rz1 - rz0, ry0 - ry1)), '#3a3a40', [cxs, (ry0 + ry1) / 2, (rz0 + rz1) / 2], [rsl, 0, 0]))
    BIG.push(p(B(sx1 - sx0 + 0.2, 0.18, 0.12), C.green, [cxs, ry0 - 0.12, rz0 + 0.06]))
    for (let i = 0, n = 30; i <= n; i++) {
      const x = sx0 - 0.3 + ((sx1 - sx0 + 0.6) * i) / n
      BIG.push(p(B(0.19, 0.36, 0.03), C.cream, [x, ry0 - 0.36, rz0 + 0.02]), p(Co(0.12, 0.16, 4), C.cream, [x, ry0 - 0.62, rz0 + 0.02], [Math.PI, 0, 0], [1, 1, 0.2]))
    }
    paving(sx0 + 0.15, sx1 - 0.15, sz0 + 0.2, sz1 - 0.08, PH, 0, 1.0)
    for (const x of [11.0, 14.0]) {
      put('bare', BENCH, x, PH, sz1 - 0.45, Math.PI)
      box(x, PH + 0.45, sz1 - 0.45, 0.9, 0.45, 0.3)
    }
    BARE.push(...place(WALL_LANTERN, cxs, PH + 2.45, sz1 - 0.07, Math.PI))
    BARE.push(p(B(0.7, 0.95, 0.02), C.cream, [9.9, PH + 1.7, sz1 - 0.08]), p(B(0.6, 0.55, 0.01), '#6a8ec0', [9.9, PH + 1.82, sz1 - 0.095]), p(B(0.6, 0.25, 0.01), '#f4f6fb', [9.9, PH + 1.45, sz1 - 0.095]))
    // the back wall's outer face: a long green board with gold lining (seen from the arriving side)
    BIG.push(p(B(5.2, 0.62, 0.05), C.greenDark, [cxs, PH + 2.1, sz1 + 0.1]), p(B(5.0, 0.04, 0.02), C.brass, [cxs, PH + 2.34, sz1 + 0.13]), p(B(5.0, 0.04, 0.02), C.brass, [cxs, PH + 1.86, sz1 + 0.13]))
    // lamps, a bench, a trolley of cases, a little tree, the nameboard
    for (const [x, d] of [
      [5.8, false],
      [18.0, true],
      [30.3, false],
    ] as const)
      lamp(BIG, x, PH, P2.zb - 0.85, d)
    put('detail', BENCH, 7.6, PH, P2.zb - 0.7, Math.PI)
    box(7.6, PH + 0.45, P2.zb - 0.7, 0.9, 0.45, 0.3)
    DET.push(...place(cartParts('cases'), 5.0, PH, 8.3, Math.PI + 0.1))
    box(5.0, PH + 0.45, 8.3, 1.25, 0.45, 0.62)
    BIG.push(...place(miniTree(1.0), -1.0, PH, 9.7))
    cyl(-1.0, PH + 1.0, 9.7, 0.5, 1.0)
    // the station nameboard, facing the tracks
    BIG.push(...[-1.75, 1.75].map((dx) => p(B(0.12, 2.6, 0.12), C.green, [2.6 + dx, PH + 1.3, 10.0])), p(B(4.0, 0.78, 0.1), C.greenDark, [2.6, PH + 2.3, 10.0]), p(B(4.12, 0.08, 0.14), C.cream, [2.6, PH + 2.73, 10.0]))
    box(2.6, PH + 1.3, 10.0, 2.0, 1.3, 0.1)
    // the water crane at the platform end, its arm swung out over the loop
    put('big', WATER_CRANE, 30.6, PH, 6.9, -2.45)
    cyl(30.6, PH + 2.0, 6.9, 0.3, 2.0)
  }

  // ------------------------------------------------------------------------------------------------------
  // the lattice footbridge over both tracks (stairs down to each platform)

  {
    const { x0, x1, z0, z1, top } = FB
    const fx = (x0 + x1) / 2, deckY = top - 0.11
    BIG.push(p(B(x1 - x0, 0.22, z1 - z0), C.iron, [fx, deckY, (z0 + z1) / 2]))
    box(fx, deckY, (z0 + z1) / 2, (x1 - x0) / 2, 0.11, (z1 - z0) / 2)
    const girder = (x: number, open: [number, number] | null) => {
      const posts: number[] = [z0]
      for (let z = -7.0; z <= 9.0 + 1e-6; z += 1.0) posts.push(z)
      posts.push(z1)
      BIG.push(p(B(0.16, 0.34, z1 - z0), C.cream, [x, top - 0.05, (z0 + z1) / 2]))
      for (let i = 0; i < posts.length - 1; i++) {
        const a = posts[i], b = posts[i + 1]
        if (open && a >= open[0] - 1e-6 && b <= open[1] + 1e-6) continue
        BIG.push(p(B(0.1, 0.1, b - a), C.green, [x, top + 1.25, (a + b) / 2]))
        const L = Math.hypot(b - a, 1.1), ang = Math.atan2(1.1, b - a)
        for (const s of [-1, 1]) BIG.push(p(B(0.05, 0.05, L), C.green, [x, top + 0.68, (a + b) / 2], [s * ang, 0, 0]))
      }
      for (const z of posts) BIG.push(p(B(0.1, 1.3, 0.1), C.green, [x, top + 0.65, z]))
      const walls: [number, number][] = open ? (open[0] <= z0 + 1e-6 ? [[open[1], z1]] : [[z0, open[0]]]) : [[z0, z1]]
      for (const [a, b] of walls) box(x, top + 0.65, (a + b) / 2, 0.06, 0.65, (b - a) / 2)
    }
    girder(x0, [9.0, z1])
    girder(x1, [z0, -7.0])
    for (const z of [z0, z1]) {
      BIG.push(p(B(x1 - x0, 0.1, 0.1), C.green, [fx, top + 1.25, z]), p(B(x1 - x0, 0.06, 0.06), C.green, [fx, top + 0.65, z]))
      box(fx, top + 0.65, z, (x1 - x0) / 2, 0.65, 0.06)
    }
    // piers on each platform
    for (const z of [-4.9, 8.0]) {
      for (const x of [x0 + 0.15, x1 - 0.15]) {
        BIG.push(p(Cy(0.12, 0.15, deckY - PH, 8), C.green, [x, PH + (deckY - PH) / 2, z]), p(B(0.36, 0.25, 0.36), C.green, [x, PH + 0.12, z]))
        cyl(x, PH + (deckY - PH) / 2, z, 0.17, (deckY - PH) / 2)
      }
      const L = Math.hypot(x1 - x0 - 0.3, 2.0), a = Math.atan2(2.0, x1 - x0 - 0.3)
      for (const [yc, s] of [
        [PH + 2.2, 1],
        [PH + 2.2, -1],
        [PH + 3.6, 1],
        [PH + 3.6, -1],
      ] as const)
        BIG.push(p(B(L, 0.06, 0.06), C.green, [fx, yc, z], [0, 0, s * a]))
      BIG.push(p(B(x1 - x0, 0.2, 0.3), C.green, [fx, deckY - 0.2, z]))
    }
    // the two flights of stairs
    const flight = (xTop: number, xBot: number, zs0: number, zs1: number) => {
      const run = xBot - xTop, sx = Math.sign(run), L = Math.abs(run), rise = top - PH, n = 20
      const zc = (zs0 + zs1) / 2, wz = zs1 - zs0
      for (let i = 0; i < n; i++) {
        const x = xTop + sx * (i + 0.5) * (L / n), y = top - (i + 1) * (rise / n)
        BIG.push(p(B(L / n + 0.04, 0.06, wz - 0.12), C.wood, [x, y - 0.03, zc]))
      }
      const a = Math.atan2(rise, L), sl = Math.hypot(L, rise), mx = (xTop + xBot) / 2, my = (top + PH) / 2
      for (const z of [zs0, zs1]) {
        BIG.push(p(B(sl, 0.32, 0.08), C.green, [mx, my - 0.12, z], [0, 0, -sx * a]))
        BIG.push(p(B(sl, 0.06, 0.06), C.green, [mx, my + 0.95, z], [0, 0, -sx * a]))
        for (let k = 1; k < 10; k++) {
          const f = k / 10
          BIG.push(p(B(0.04, 0.95, 0.04), C.green, [xTop + run * f, top - rise * f + 0.47, z]))
        }
      }
      BIG.push(p(Cy(0.1, 0.12, my - 0.3 - PH, 8), C.green, [mx, PH + (my - 0.3 - PH) / 2, zc]))
      const len = Math.hypot(L, rise)
      box(mx - (0.1 * (sx * rise)) / len, my - (0.1 * L) / len, zc, len / 2, 0.1, wz / 2, [0, 0, -sx * a])
    }
    flight(x1, x1 + 6, z0, z0 + 1.6)
    flight(x0, x0 - 6, z1 - 1.6, z1)
    // lanterns on the deck parapet, a pair of pigeons and a robin up top
    for (const z of [-2.0, 4.0]) for (const x of [x0, x1]) BIG.push(...place([p(B(0.14, 0.14, 0.14), C.iron, [0, 0.07, 0]), g(B(0.14, 0.22, 0.14), C.lamp, [0, 0.27, 0], 2.6), p(Co(0.14, 0.14, 4), C.iron, [0, 0.45, 0], [0, Math.PI / 4, 0])], x, top + 1.3, z))
    put('detail', PIGEON, x1, top + 1.3, 1.5, 1.2)
    put('detail', PIGEON, x1, top + 1.3, 2.1, -1.9)
    DET.push(...place(ROBIN, x0, top + 1.3, 6.5, -1.4))
  }

  // ------------------------------------------------------------------------------------------------------
  // the North Pole Express: a crimson 4-4-0 with brass bands (in steam, so no snow on it), tender and coaches

  {
    const T = BARE
    const X = TRAIN_X
    const axle = (r: number) => RAIL_TOP + r
    const wheel = (x: number, r: number, color: string, tyre = true) => {
      for (const s of [-1, 1]) {
        if (tyre) T.push(p(Cy(r, r, 0.12, 16), '#1e1d22', [x, axle(r), s * 0.72], alongZ), p(Cy(r * 0.86, r * 0.86, 0.14, 16), color, [x, axle(r), s * 0.72], alongZ))
        else T.push(p(Cy(r, r, 0.12, 12), color, [x, axle(r), s * 0.72], alongZ))
        T.push(p(Cy(0.11, 0.11, 0.18, 8), '#1e1d22', [x, axle(r), s * 0.8], alongZ))
      }
      T.push(p(Cy(0.06, 0.06, 1.44, 6), '#3a3a40', [x, axle(r), 0], alongZ))
    }
    // pilot, buffer beam, buffers, coupling, marker lamps
    T.push(p(B(0.9, 0.55, 2.3), '#c8302a', [X + 0.15, 0.62, 0], [0, 0, -0.55]))
    T.push(p(B(0.24, 0.5, 2.7), '#c8302a', [X - 0.15, 1.15, 0]))
    for (const s of [-1, 1]) T.push(p(Cy(0.13, 0.13, 0.4, 8), C.black, [X + 0.1, 1.15, s * 0.85], alongX), p(Cy(0.22, 0.22, 0.05, 12), '#8a8f98', [X + 0.31, 1.15, s * 0.85], alongX))
    for (const s of [-1, 1]) T.push(p(B(0.2, 0.24, 0.2), C.black, [X - 0.1, 1.58, s * 0.95]), g(Cy(0.07, 0.07, 0.03, 8), '#fff2d0', [X + 0.01, 1.58, s * 0.95], 3, alongX))
    // frame, running board with crimson valance and brass lining
    T.push(p(B(8.2, 0.5, 1.15), C.black, [X - 4.3, 1.1, 0]))
    T.push(p(B(7.6, 0.08, 2.6), C.black, [X - 4.4, 1.62, 0]))
    for (const s of [-1, 1]) T.push(p(B(7.6, 0.22, 0.05), C.crimson, [X - 4.4, 1.5, s * 1.28]), p(B(7.6, 0.03, 0.02), C.brass, [X - 4.4, 1.42, s * 1.31]))
    // smokebox, door, saddle, chimney with a copper cap, headlamp
    T.push(p(Cy(0.88, 0.88, 1.3, 20), C.smokebox, [X - 1.1, 2.45, 0], alongX), p(Cy(0.78, 0.78, 0.08, 20), '#302f36', [X - 0.42, 2.45, 0], alongX))
    T.push(p(Cy(0.05, 0.05, 0.3, 6), C.brass, [X - 0.34, 2.45, 0], alongX), p(B(0.04, 0.05, 1.2), '#4a4a52', [X - 0.37, 2.75, 0]), p(B(0.04, 0.05, 1.2), '#4a4a52', [X - 0.37, 2.15, 0]))
    T.push(p(B(1.2, 0.6, 1.4), C.black, [X - 1.1, 1.75, 0]))
    T.push(p(Cy(0.26, 0.31, 1.0, 12), C.black, [X - 1.1, 3.75, 0]), p(Cy(0.4, 0.26, 0.3, 12), C.black, [X - 1.1, 4.38, 0]), p(Cy(0.41, 0.41, 0.06, 12), C.copper, [X - 1.1, 4.53, 0]))
    T.push(p(B(0.42, 0.42, 0.42), C.black, [X - 0.62, 3.45, 0]), p(Co(0.3, 0.2, 4), C.black, [X - 0.62, 3.76, 0], [0, Math.PI / 4, 0]))
    T.push(g(Cy(0.15, 0.15, 0.04, 12), '#fff2c0', [X - 0.4, 3.45, 0], 3.4, alongX))
    // boiler with brass bands, dome, sandbox, bell, safety valves, whistle, handrails
    const bx0 = X - 7.1, bx1 = X - 1.75
    T.push(p(Cy(0.82, 0.82, bx1 - bx0, 20), C.crimson, [(bx0 + bx1) / 2, 2.45, 0], alongX))
    for (const x of [X - 6.0, X - 4.5, X - 3.0]) T.push(p(Cy(0.835, 0.835, 0.07, 20), C.brass, [x, 2.45, 0], alongX))
    T.push(p(Cy(0.32, 0.36, 0.45, 14), C.brass, [X - 4.8, 3.42, 0]), p(Dome(0.32, 14, 6), C.brass, [X - 4.8, 3.64, 0], [0, 0, 0], [1, 0.7, 1]))
    T.push(p(Cy(0.26, 0.3, 0.38, 12), C.crimson, [X - 3.2, 3.38, 0]), p(Dome(0.26, 12, 5), C.brass, [X - 3.2, 3.57, 0], [0, 0, 0], [1, 0.6, 1]))
    T.push(p(Cy(0.17, 0.12, 0.24, 10), C.brass, [X - 2.3, 3.42, 0]), p(B(0.04, 0.3, 0.3), C.black, [X - 2.3, 3.4, 0]))
    for (const s of [-1, 1]) T.push(p(Cy(0.06, 0.06, 0.3, 6), C.brass, [X - 6.6, 3.38, s * 0.12]))
    T.push(p(Cy(0.05, 0.05, 0.38, 6), C.brass, [X - 6.85, 3.5, 0]), p(Cy(0.08, 0.05, 0.1, 6), C.brass, [X - 6.85, 3.72, 0]))
    for (const s of [-1, 1]) T.push(p(Cy(0.02, 0.02, 5.0, 4), C.brass, [X - 4.4, 2.95, s * 0.87], alongX))
    // cylinders, steam chests, rods
    for (const s of [-1, 1]) {
      T.push(p(Cy(0.32, 0.32, 1.2, 12), C.black, [X - 1.6, 1.2, s * 1.05], alongX), p(B(1.0, 0.4, 0.3), C.black, [X - 1.6, 1.62, s * 1.05]))
      for (const x of [X - 2.2, X - 1.0]) T.push(p(Cy(0.335, 0.335, 0.06, 12), C.brass, [x, 1.2, s * 1.05], alongX))
      T.push(p(B(1.95, 0.1, 0.06), '#9aa0a8', [X - 5.05, axle(0.75) + 0.05, s * 0.88]), p(B(2.3, 0.09, 0.05), '#9aa0a8', [X - 3.05, axle(0.75) + 0.08, s * 0.94], [0, 0, -0.04]))
    }
    // wheels: a leading bogie and two big crimson drivers under splashers
    wheel(X - 1.0, 0.42, '#2b2a2e', false)
    wheel(X - 2.2, 0.42, '#2b2a2e', false)
    for (const x of [X - 4.1, X - 6.0]) {
      wheel(x, 0.75, C.wheel)
      for (const s of [-1, 1]) T.push(p(new THREE.CylinderGeometry(0.84, 0.84, 0.16, 16, 1, false, Math.PI / 2, Math.PI), C.crimson, [x, axle(0.75), s * 0.72], alongZ), p(new THREE.CylinderGeometry(0.86, 0.86, 0.04, 16, 1, false, Math.PI / 2, Math.PI), C.brass, [x, axle(0.75), s * 0.81], alongZ))
    }
    // a wreath on the smokebox door
    put('bare', WREATH, X - 0.33, 2.45, 0, Math.PI / 2, 1.5)
    // the cab: open doorways on both sides behind short front panels, open to the tender
    const k0 = X - 9.3, k1 = X - 7.1, kc = (k0 + k1) / 2, floor = 1.45, roofY = 3.97
    T.push(p(B(k1 - k0, 0.12, 2.5), '#6b5040', [kc, floor - 0.06, 0]))
    T.push(p(B(0.1, roofY - floor, 2.6), C.crimson, [k1 - 0.05, (floor + roofY) / 2, 0]))
    for (const s of [-1, 1]) {
      T.push(p(Cy(0.17, 0.17, 0.04, 12), '#2a3440', [k1 + 0.01, 3.4, s * 0.6], alongX), p(new THREE.TorusGeometry(0.18, 0.03, 4, 12), C.brass, [k1 + 0.02, 3.4, s * 0.6], [0, Math.PI / 2, 0]))
      T.push(p(B(0.7, 1.0, 0.08), C.crimson, [k1 - 0.35, floor + 0.5, s * 1.27]), p(B(0.45, roofY - floor - 1.0, 0.08), C.crimson, [k1 - 0.22, floor + 1.0 + (roofY - floor - 1.0) / 2, s * 1.27]))
      T.push(p(B(0.72, 0.04, 0.02), C.brass, [k1 - 0.35, floor + 1.0, s * 1.31]))
      T.push(p(B(0.6, 0.05, 0.28), C.black, [kc - 0.3, 0.98, s * 1.32]), p(B(0.04, 0.5, 0.04), C.black, [kc - 0.55, 1.2, s * 1.42]), p(B(0.04, 0.5, 0.04), C.black, [kc - 0.05, 1.2, s * 1.42]))
    }
    T.push(p(B(k1 - k0 + 0.4, 0.12, 2.75), C.black, [kc, roofY + 0.06, 0]), p(B(k1 - k0 + 0.42, 0.06, 2.4), '#3a3a40', [kc, roofY + 0.14, 0]))
    T.push(p(B(0.05, 1.1, 1.4), '#2b2a2e', [k1 - 0.12, 2.1, 0]), p(Cy(0.09, 0.09, 0.04, 10), C.brass, [k1 - 0.14, 3.0, 0.35], alongX), p(Cy(0.09, 0.09, 0.04, 10), C.brass, [k1 - 0.14, 3.0, -0.35], alongX))
    T.push(g(B(0.04, 0.36, 0.52), '#ff8a3a', [k1 - 0.16, 1.95, 0], 3.2), g(Cy(0.06, 0.06, 0.02, 8), '#f6ecd2', [k1 - 0.17, 3.0, 0.35], 1.4, alongX), g(Cy(0.06, 0.06, 0.02, 8), '#f6ecd2', [k1 - 0.17, 3.0, -0.35], 1.4, alongX))
    T.push(p(B(0.06, 0.06, 0.5), C.brass, [k1 - 0.2, 2.75, 0.1], [0.4, 0, 0]))
    T.push(p(B(0.08, 0.5, 0.08), '#5a4434', [k0 + 0.35, floor + 0.3, -0.85], [0, 0, 0.35]), p(B(0.22, 0.04, 0.26), '#3a3a40', [k0 + 0.5, floor + 0.02, -0.85]))
    // the tender: crimson tank, coal, tool box, three axles, buffers
    const t0 = X - 15.0, t1 = X - 9.6, tc = (t0 + t1) / 2
    T.push(p(B(t1 - t0 - 0.2, 0.4, 1.2), C.black, [tc, 1.0, 0]))
    T.push(p(B(t1 - t0, 1.6, 2.6), C.crimson, [tc, 2.15, 0]), p(B(t1 - t0 + 0.04, 0.12, 2.64), C.black, [tc, 2.98, 0]), p(B(t1 - t0 + 0.02, 0.04, 2.62), C.brass, [tc, 2.4, 0]))
    T.push(p(Rock(1, 33, 0.14, 2.2, 2), '#1d1d22', [tc + 0.8, 3.0, 0], [0, 0, 0], [1.9, 0.42, 1.08]))
    T.push(p(B(1.5, 0.22, 2.4), C.crimson, [t0 + 0.8, 3.08, 0]), p(Cy(0.24, 0.24, 0.16, 10), C.black, [t0 + 0.6, 3.25, 0.4]), p(B(0.7, 0.3, 0.35), C.black, [t0 + 1.3, 3.25, -0.7]))
    for (const x of [t0 + 1.0, tc, t1 - 1.0]) wheel(x, 0.42, '#2b2a2e', false)
    for (const s of [-1, 1]) T.push(p(B(t1 - t0 - 0.4, 0.3, 0.12), C.black, [tc, 0.95, s * 1.0]))
    for (const s of [-1, 1]) T.push(p(Cy(0.12, 0.12, 0.35, 8), C.black, [t0 - 0.1, 1.15, s * 0.85], alongX), p(Cy(0.2, 0.2, 0.05, 10), '#8a8f98', [t0 - 0.28, 1.15, s * 0.85], alongX))
    T.push(p(B(0.2, 0.45, 2.6), C.black, [t0 + 0.05, 1.15, 0]))
    box(X - 3.4, 1.85, 0, 3.75, 1.45, 1.3)
    cyl(X - 1.1, 4.0, 0, 0.42, 0.6)
    box(kc, floor - 0.1, 0, (k1 - k0) / 2, 0.1, 1.25)
    box(k1 - 0.05, (floor + roofY) / 2, 0, 0.05, (roofY - floor) / 2, 1.3)
    for (const s of [-1, 1]) box(k1 - 0.35, floor + 0.5, s * 1.27, 0.35, 0.5, 0.04)
    box(kc, roofY + 0.06, 0, (k1 - k0) / 2 + 0.2, 0.06, 1.38)
    box(tc, 1.7, 0, (t1 - t0) / 2, 1.3, 1.3)
    steam.push({ x: X - 1.1, y: 4.65, z: 0, n: 9, rise: 7.5, size: 0.82, speed: 0.2, dx: -0.42, dz: -0.18 })
    for (const s of [-1, 1]) steam.push({ x: X - 0.9, y: 0.85, z: s * 1.3, n: 4, rise: 0.9, size: 0.21, speed: 0.5, dx: 0.6, dz: s * 1.1 })
    steam.push({ x: X - 6.6, y: 3.6, z: 0, n: 3, rise: 2.6, size: 0.3, speed: 0.45, dx: -0.2, dz: -0.1 })

    // three coaches: green, maroon, green, with cream window bands, gold lining and lit windows
    const coach = (front: number, body: string, last: boolean) => {
      const L = 10, c = front - L / 2
      COACH.push(p(B(L - 0.4, 0.32, 2.2), C.black, [c, 1.18, 0]), p(B(1.6, 0.35, 0.5), C.black, [c, 0.98, 0.55]), p(B(1.2, 0.3, 0.4), C.black, [c - 2.2, 0.98, -0.5]))
      for (const bx of [c - 3.4, c + 3.4]) {
        COACH.push(p(B(2.4, 0.3, 2.0), '#2e2b2b', [bx, 0.95, 0]))
        for (const wx of [bx - 0.8, bx + 0.8]) {
          for (const s of [-1, 1]) COACH.push(p(Cy(0.42, 0.42, 0.12, 12), '#2b2a2e', [wx, axle(0.42), s * 0.72], alongZ), p(B(0.25, 0.22, 0.12), C.black, [wx, axle(0.42), s * 0.92]))
          COACH.push(p(Cy(0.06, 0.06, 1.44, 6), '#3a3a40', [wx, axle(0.42), 0], alongZ))
        }
      }
      COACH.push(p(B(L, 1.15, 2.7), body, [c, 1.9, 0]), p(B(L, 0.95, 2.7), '#efe2c4', [c, 2.95, 0]), p(B(L, 0.35, 2.7), body, [c, 3.6, 0]))
      COACH.push(p(Cy(1.42, 1.42, L + 0.2, 16), '#3a3a40', [c, 3.775, 0], alongX, [0.24, 1, 1]))
      for (let i = 0; i < 4; i++) COACH.push(p(Cy(0.1, 0.12, 0.16, 8), '#2b2a2e', [c - 3 + i * 2, 4.15, 0]))
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) COACH.push(g(B(0.95, 0.6, 0.03), C.warm, [c - 3.75 + i * 1.5, 3.0, s * 1.36], 1.9))
        for (const ex of [c - 4.55, c + 4.55]) {
          COACH.push(p(B(0.7, 1.95, 0.03), shade(body, 0.8), [ex, 2.4, s * 1.365]), p(Sp(0.04, 5, 4), C.brass, [ex + 0.22, 2.3, s * 1.39]))
          COACH.push(g(B(0.4, 0.42, 0.03), C.warm, [ex, 3.0, s * 1.38], 1.7))
        }
        COACH.push(p(B(L, 0.03, 0.02), C.brass, [c, 2.475, s * 1.36]), p(B(L, 0.03, 0.02), C.brass, [c, 3.425, s * 1.36]))
        COACH.push(p(B(L - 1.0, 0.05, 0.25), C.black, [c, 1.22, s * 1.45]))
      }
      for (const ex of [c - L / 2, c + L / 2]) {
        COACH.push(p(B(0.4, 2.2, 1.1), C.black, [ex, 2.5, 0]))
        for (const s of [-1, 1]) COACH.push(p(Cy(0.12, 0.12, 0.35, 8), C.black, [ex + Math.sign(ex - c) * 0.1, 1.18, s * 0.85], alongX), p(Cy(0.2, 0.2, 0.05, 10), '#8a8f98', [ex + Math.sign(ex - c) * 0.28, 1.18, s * 0.85], alongX))
      }
      if (last) {
        COACH.push(p(B(0.2, 0.24, 0.2), C.black, [c - L / 2 - 0.12, 1.75, 0.6]))
        buckets.coaches.push(g(Cy(0.08, 0.08, 0.03, 8), '#ff3020', [c - L / 2 - 0.23, 1.75, 0.6], 3.2, alongX))
        put('coaches', WREATH, c - L / 2 - 0.22, 2.9, 0, -Math.PI / 2, 1.3)
      }
      box(c, 2.0, 0, L / 2, 1.45, 1.35)
    }
    coach(t0 - 0.6, C.green, false)
    coach(t0 - 11.2, C.maroon, false)
    coach(t0 - 21.8, C.green, true)
  }

  // ------------------------------------------------------------------------------------------------------
  // the signal gantry at the east throat (track 1 cleared, the loop at danger)

  {
    const gx = 37.2, za = -2.9, zb = 6.25, yb = 6.6
    for (const [z, y0] of [
      [za, PH],
      [zb, 0],
    ] as const) {
      for (const dx of [-0.25, 0.25]) BIG.push(p(B(0.12, yb - y0, 0.12), C.iron, [gx + dx, (yb + y0) / 2, z]))
      for (let y = y0 + 0.6; y < yb - 0.5; y += 1.1) {
        const L = Math.hypot(0.5, 1.1), a = Math.atan2(1.1, 0.5)
        BIG.push(p(B(L, 0.04, 0.04), C.iron, [gx, y + 0.55, z], [0, 0, a]), p(B(0.5, 0.04, 0.04), C.iron, [gx, y, z]))
      }
      BIG.push(p(B(0.8, 0.3, 0.6), C.stoneGrey, [gx, y0 + 0.15, z]))
      cyl(gx, (yb + y0) / 2, z, 0.35, (yb - y0) / 2)
    }
    const L = zb - za + 0.6, zc = (za + zb) / 2
    for (const y of [yb, yb + 0.7]) BIG.push(p(B(0.12, 0.12, L), C.iron, [gx - 0.25, y, zc]), p(B(0.12, 0.12, L), C.iron, [gx + 0.25, y, zc]))
    for (let z = za; z < zb - 0.1; z += 0.9) {
      const ang = Math.atan2(0.7, 0.9)
      for (const dx of [-0.25, 0.25]) BIG.push(p(B(0.04, 0.04, Math.hypot(0.9, 0.7)), C.iron, [gx + dx, yb + 0.35, z + 0.45], [ang, 0, 0]))
    }
    BIG.push(p(B(0.9, 0.05, L), '#5a5552', [gx, yb + 0.78, zc]))
    for (let z = za - 0.2; z <= zb + 0.2; z += 1.2) BIG.push(p(B(0.03, 0.8, 0.03), C.iron, [gx + 0.42, yb + 1.18, z]))
    BIG.push(p(B(0.03, 0.03, L), C.iron, [gx + 0.42, yb + 1.58, zc]))
    // ladder up the far leg
    for (const dz of [-0.2, 0.2]) BIG.push(p(B(0.04, yb, 0.04), C.iron, [gx - 0.5, yb / 2, zb + dz]))
    for (let y = 0.4; y < yb; y += 0.35) BIG.push(p(B(0.03, 0.03, 0.4), C.iron, [gx - 0.5, y, zb]))
    // two dolls with semaphore arms facing an approaching driver (-x side)
    for (const [z, clear] of [
      [0, true],
      [loopZ(gx), false],
    ] as const) {
      const y0 = yb + 0.8
      BIG.push(p(B(0.2, 2.8, 0.2), '#ebe8e0', [gx, y0 + 1.4, z]), p(Co(0.15, 0.4, 4), C.iron, [gx, y0 + 3.0, z], [0, Math.PI / 4, 0]))
      const th = clear ? 0.7 : 0
      const at = (d: number): V3 => [gx - 0.16, y0 + 2.3 + Math.sin(th) * d, z - 0.15 - Math.cos(th) * d]
      BIG.push(p(B(0.05, 0.28, 1.4), '#c8302a', at(0.75), [th, 0, 0]), p(B(0.06, 0.29, 0.14), '#f2efe8', at(1.2), [th, 0, 0]))
      BIG.push(p(B(0.3, 0.42, 0.42), C.iron, [gx - 0.12, y0 + 1.95, z - 0.25]))
      BIG.push(g(Cy(0.09, 0.09, 0.04, 10), clear ? '#40ff70' : '#ff4030', [gx - 0.3, y0 + 1.95, z - 0.25], 3.2, alongX))
    }
    put('detail', CROW, gx + 0.42, yb + 1.6, 1.4, 1.8)
    put('detail', CROW, gx + 0.42, yb + 1.6, 4.4, 1.2)
  }

  // ------------------------------------------------------------------------------------------------------
  // the parcels shed behind platform 1's east end

  {
    const x0 = 26, x1 = 32, z0 = -17.2, z1 = -12.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = 3.1
    BIG.push(p(B(x1 - x0, h, z1 - z0), '#8a3a2e', [cx, h / 2, cz]), p(B(x1 - x0 + 0.1, 0.4, z1 - z0 + 0.1), C.brickDark, [cx, 0.2, cz]))
    for (const [x, z] of [
      [x0, z0],
      [x0, z1],
      [x1, z0],
      [x1, z1],
    ] as const)
      BIG.push(p(B(0.16, h, 0.16), C.cream, [x, h / 2, z]))
    for (let x = x0 + 0.5; x < x1; x += 0.5) for (const z of [z0 - 0.01, z1 + 0.01]) BIG.push(p(B(0.03, h - 0.5, 0.02), '#7a3228', [x, h / 2 + 0.2, z]))
    BIG.push(...place(gable(x1 - x0, z1 - z0, h - 0.1, 0.62, C.slateDark, 0.35, 0.18), cx, 0, cz))
    BIG.push(...place(gableEnds(x1 - x0, z1 - z0, h - 0.1 + 0.35 * Math.tan(0.62) - 0.1, 0.62, '#8a3a2e'), cx, 0, cz))
    // sliding doors toward the forecourt, a lamp over them, a window toward the platform
    BIG.push(...place([p(B(2.4, 2.5, 0.08), '#6e2a22', [0, 1.25, 0.06]), p(B(2.6, 0.08, 0.1), C.iron, [0, 2.6, 0.08]), p(B(0.06, 2.5, 0.1), C.cream, [0, 1.25, 0.1]), ...[0.6, 1.25, 1.9].map((y) => p(B(2.4, 0.06, 0.1), C.cream, [0, y, 0.1]))], x0, 0, cz, -Math.PI / 2))
    DET.push(...place(WALL_LANTERN, x0, 2.85, cz, -Math.PI / 2))
    BIG.push(...place(windowParts(1.0, 0.8, { frame: C.cream }), cx, 1.9, z1))
    box(cx, h / 2, cz, (x1 - x0) / 2, h / 2, (z1 - z0) / 2)
    // crates, barrels and a hand cart outside the doors
    put('detail', CRATE, 24.6, 0, -16.4, 0.2, 0.8)
    put('detail', CRATE, 24.7, 0, -15.4, -0.1, 0.7)
    put('detail', CRATE, 24.6, 0.8, -16.4, 0.5, 0.55)
    box(24.6, 0.4, -15.9, 0.5, 0.4, 0.9)
    for (const [x, z] of [
      [24.8, -13.0],
      [25.4, -12.6],
    ] as const)
      DET.push(...place(BUTT, x, 0, z, x))
    put('detail', MILK_CHURN, 33.0, 0, -13.0)
    put('detail', MILK_CHURN, 33.4, 0, -13.5)
  }

  // ------------------------------------------------------------------------------------------------------
  // the forecourt: partly swept paving, the big Christmas tree, lamps, benches, a horse and sleigh, a
  // telephone box, a chestnut stall, the pillar box, a snowman

  {
    setts(-3, 24, -27.6, BLD.z0 - 0.05, 0.72, 0.4, (x, z) => Math.abs(x - 10) < 2.4 || z > BLD.z0 - 3.2)
    setts(-6.5, -3, -21.0, -14.0, 0.7, 0.5)
    // the square beyond: setts round an island with the big tree on it, snow lying over them in patches
    const TX = 10, TZ = -35.5
    setts(-6, 26, -45.5, -27.6, 0.72, 0.42, (x, z) => Math.abs(x - 10) < 2.4 || Math.hypot(x - TX, z - TZ) < 6.4 || z < -43.5, [TX, TZ, 3.35])
    BIG.push(p(Cy(3.3, 3.45, 0.3, 28), C.stone, [TX, 0.15, TZ]))
    colliders.push({ cyl: [0.15, 3.4], pos: [TX, 0.15, TZ] })
    BIG.push(...place(bigTree(), TX, 0.3, TZ))
    cyl(TX, 1.3, TZ, 1.0, 1.0)
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2
      const x = TX + Math.sin(a) * 4.5, z = TZ + Math.cos(a) * 4.5
      put('detail', BENCH, x, 0, z, a)
      box(x, 0.45, z, 0.9, 0.45, 0.3, [0, a, 0])
    }
    for (const [x, z, d] of [
      [-3.4, -17.6, true],
      [23.4, -18.2, true],
      [-5.2, -30.8, false],
      [25.2, -30.8, false],
      [-5.2, -45.0, true],
      [25.2, -45.0, true],
    ] as const)
      lamp(BIG, x, 0, z, d)
    // a row of shops across the square: a toy shop, a tea room, the post office
    const shopKinds = ['toys', 'tea', 'post'] as const
    shopKinds.forEach((kind, i) => {
      const x = 2.0 + i * 8.0
      BIG.push(...place(shopParts(kind), x, 0, -51.8))
      smoke(x + 1.6, 10.4, -54.0, 1, 0.058 + i * 0.008)
    })
    box(10, 3.1, -51.8, 11.9, 3.1, 3.3)
    // two more market stalls facing the island
    DET.push(...place(STALL, -0.6, 0, -39.5, Math.PI / 2))
    box(-0.6, 1.2, -39.5, 0.85, 1.2, 1.1)
    DET.push(...place(STALL, 20.6, 0, -40.5, -Math.PI / 2))
    box(20.6, 1.2, -40.5, 0.85, 1.2, 1.1)
    for (const [x, z] of [
      [-0.6 + 1.0, -39.5],
      [20.6 - 1.0, -40.5],
    ] as const)
      wisp(x, 1.2, z)
    put('detail', POSTBOX, 13.6, 0, -17.9, Math.PI)
    cyl(13.6, 0.75, -17.9, 0.32, 0.75)
    // horse and sleigh waiting by the entrance, facing the way out
    DET.push(...place([...HORSE, ...SLEIGH], 16.0, 0, -21.4, -Math.PI / 2))
    box(16.85, 1.0, -21.4, 2.6, 1.0, 0.75)
    // telephone box
    DET.push(...place(PHONE_BOX, -6.6, 0, -20.4, Math.PI / 2 + 0.3))
    box(-6.6, 1.3, -20.4, 0.5, 1.3, 0.5)
    // chestnut stall with a brazier
    DET.push(...place(STALL, 22.0, 0, -22.6, -0.6))
    box(22.0, 1.2, -22.6, 1.1, 1.2, 0.85, [0, -0.6, 0])
    wisp(22.0 + Math.sin(-0.6) * 1.0, 1.2, -22.6 + Math.cos(-0.6) * 1.0)
    put('detail', SNOWMAN, -1.8, 0, -28.4, 0.6)
    cyl(-1.8, 0.9, -28.4, 0.5, 0.9)
    put('detail', SLEDGE, -0.4, 0, -29.6, 1.2)
    // parcels and a hat box by the porch
    DET.push(p(B(0.5, 0.4, 0.5), '#b3203a', [12.6, 0.2, -17.6]), p(B(0.52, 0.04, 0.08), '#e8c547', [12.6, 0.41, -17.6]), p(B(0.08, 0.04, 0.52), '#e8c547', [12.6, 0.41, -17.6]), p(B(0.4, 0.3, 0.4), '#2f5a3a', [12.7, 0.55, -17.6], [0, 0.4, 0]))
    put('detail', SUITCASE, 7.4, 0, -17.8, 0.3)
    // robins and pigeons on the forecourt
    DET.push(...place(ROBIN, 13.1, 0.52, -32.4, 0.4))
    put('detail', PIGEON, 6.5, 0, -21.5, 0.8)
    put('detail', PIGEON, 7.1, 0, -22.2, 2.6)
    put('detail', PIGEON, 6.0, 0, -22.6, -1.2)
  }

  // ------------------------------------------------------------------------------------------------------
  // the level crossing on the spoke path, the turnout lever, the crossing keeper's cottage

  {
    // planks between and beside the rails where the path crosses (flush with the rail tops)
    const half = 2.9 / Math.sin(Math.atan2(RC, RS)) + 0.6
    for (const [z0, z1] of [
      [-1.4, -0.8],
      [-0.64, 0.64],
      [0.8, 1.4],
    ] as const) {
      const n = Math.max(1, Math.round((z1 - z0) / 0.3))
      for (let i = 0; i < n; i++) {
        const z = z0 + ((i + 0.5) * (z1 - z0)) / n
        BARE.push(p(B(half * 2, 0.08, (z1 - z0) / n - 0.03), i % 2 ? '#7a6a58' : '#6e604f', [PATH_X, RAIL_TOP - 0.04, z]))
      }
    }
    // gates (raised booms) and crossbucks either side, outside the path
    const boom = (x: number, z: number, flip: number) => {
      const ry = Math.atan2(PATH_DIR[0], PATH_DIR[1]) + flip
      const parts: Part[] = [
        p(Cy(0.13, 0.16, 1.3, 8), '#f1ede4', [0, 0.65, 0]),
        p(B(0.36, 0.36, 0.3), C.iron, [0, 1.3, 0]),
        p(B(0.5, 0.42, 0.22), '#5a5552', [0, 0.92, -0.32]),
        g(Sp(0.09, 8, 6), '#ff4030', [0, 1.6, 0.18], 3),
      ]
      for (let k = 0; k < 6; k++) parts.push(p(B(0.12, 0.85, 0.12), k % 2 ? '#f4f1ea' : '#c8302a', [0, 1.75 + k * 0.85, 0.12]))
      DET.push(...place(parts, x, 0, z, ry))
      cyl(x, 0.7, z, 0.22, 0.7)
    }
    // (the path band is 4.04 m either side of its centre line, measured along x at a given z)
    boom(-21.8, 3.6, Math.PI)
    boom(-24.1, -3.6, 0)
    for (const [x, z, face] of [
      [-32.8, 3.6, Math.PI],
      [-12.4, -4.2, 0],
    ] as const) {
      put('detail', CROSSBUCK, x, 0, z, Math.atan2(PATH_DIR[0], PATH_DIR[1]) + face)
      cyl(x, 1.5, z, 0.12, 1.5)
    }
    lamp(BIG, -24.8, 0, 6.0, true)
    lamp(BIG, -20.6, 0, -6.5, true)
    // the turnout's lever frame and a point lamp
    put('detail', LEVER_FRAME, -11.6, 0, -2.2, 0)
    DET.push(p(B(0.3, 0.6, 0.3), C.iron, [-15.8, 0.3, -1.75]), g(Cy(0.08, 0.08, 0.03, 8), '#fff2d0', [-15.8, 0.55, -1.59], 2.6, alongZ))
    // the keeper's cottage (front door toward the path)
    const kx = -33.5, kz = -11.5, kry = Math.PI / 2 + 0.25
    const cot: Part[] = [
      p(B(5.2, 2.7, 4.0), C.brick, [0, 1.35, 0]),
      p(B(5.3, 0.45, 4.1), C.brickDark, [0, 0.22, 0]),
      ...gable(5.2, 4.0, 2.45, 0.68, C.slate, 0.35, 0.18),
      ...gableEnds(5.2, 4.0, 2.45 + 0.35 * Math.tan(0.68) - 0.1, 0.68, C.brick),
      p(B(0.6, 1.9, 0.55), C.brick, [1.6, 4.3, 0]),
      p(B(0.7, 0.12, 0.65), C.stone, [1.6, 5.28, 0]),
      p(Cy(0.11, 0.13, 0.4, 8), '#a8603a', [1.6, 5.5, 0]),
      ...place(doorParts(0.95, 2.0, C.green), -0.9, 0, 2.0),
      ...place(windowParts(0.9, 0.85), 1.2, 1.55, 2.0),
      ...place(windowParts(0.9, 0.85), -1.0, 1.55, -2.0, Math.PI),
      ...place(windowParts(0.7, 0.7), 2.6, 1.55, 0, Math.PI / 2),
      ...place(WALL_LANTERN, -0.1, 2.1, 2.0),
      // a little porch roof over the door
      p(B(1.5, 0.08, 0.8), C.slateDark, [-0.9, 2.35, 2.35], [0.25, 0, 0]),
    ]
    BIG.push(...place(cot, kx, 0, kz, kry))
    const [ccx, ccz] = [kx + Math.cos(kry) * 1.6, kz - Math.sin(kry) * 1.6]
    smoke(ccx, 5.75, ccz, 0.95, 0.07)
    box(kx, 1.35, kz, 2.6, 1.35, 2.0, [0, kry, 0])
    // its garden: a picket fence, a woodpile, a water butt, a holly bush
    for (const [lx, lz, r] of [
      [-1.4, 3.6, 0],
      [1.4, 3.6, 0],
    ] as const) {
      const c = Math.cos(kry), s = Math.sin(kry)
      put('detail', PICKET, kx + lx * c + lz * s, 0, kz - lx * s + lz * c, kry + r)
    }
    {
      const c = Math.cos(kry), s = Math.sin(kry)
      const at = (lx: number, lz: number): [number, number] => [kx + lx * c + lz * s, kz - lx * s + lz * c]
      const [wx, wz] = at(-2.9, -0.8)
      DET.push(...place(WOODPILE, wx, 0, wz, kry + Math.PI / 2))
      const [bx, bz] = at(2.9, 1.4)
      DET.push(...place(BUTT, bx, 0, bz))
      const [hx, hz] = at(-3.2, 2.6)
      put('detail', HOLLY, hx, 0, hz)
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the tree side behind platform 2: birches, holly, a snowman with a sledge

  {
    for (const [x, z, prop, ry, s] of [
      [33.5, 12.4, BIRCH_CLUMP, 1.4, 0.85],
      [-24.0, -14.5, BIRCH_CLUMP, 0.8, 0.9],
      [36.0, -21.0, BIRCH, 1.0, 0.95],
    ] as const) {
      // (bare: the birches' twig haze takes no snow, as in the sector)
      put('bare', prop, x, -0.1, z, ry, s)
      cyl(x, 2.5, z, 0.35, 2.5)
    }
    for (const [x, z] of [
      [-1.5, 12.4],
      [8.0, 12.2],
      [16.5, 12.3],
      [27.5, 12.2],
      [-20.5, -9.0],
      [25.6, -10.6],
    ] as const)
      put('detail', HOLLY, x, 0, z, x)
    put('detail', SLEDGE, 4.6, 0, 14.8, 2.0)
  }


  // ------------------------------------------------------------------------------------------------------
  // the arriving side: lamps and a fingerpost up the path, the junction signal box, the village pond, the
  // Christmas tree sellers by the lane, the Railway Inn across the field from platform 2, hedges, pines

  const pines: StationPoi['pines'] = []
  {
    const upPath = Math.atan2(TT[0], TT[1])
    const facePath = Math.atan2(-EAST[0], -EAST[1])
    /** a point given in the local frame of something at (ox, oz) turned ry */
    const loc = (ox: number, oz: number, ry: number, lx: number, lz: number): [number, number] => [ox + lx * Math.cos(ry) + lz * Math.sin(ry), oz - lx * Math.sin(ry) + lz * Math.cos(ry)]
    const lbox = (ox: number, oz: number, ry: number, lx: number, y: number, lz: number, hx: number, hy: number, hz: number) => {
      const [x, z] = loc(ox, oz, ry, lx, lz)
      box(x, y, z, hx, hy, hz, [0, ry, 0])
    }

    // lamps alternating up the path (another stands by the crossing), a fingerpost, a bench
    for (const [d, lat] of [
      [17, -3.7],
      [29, 3.7],
      [41, -3.7],
    ] as const) {
      const [x, z] = pathAt(d, lat)
      lamp(BIG, x, 0, z, true)
    }
    {
      const [x, z] = pathAt(9.5, -3.4)
      DET.push(p(Cy(0.07, 0.09, 2.9, 6), '#f2efe8', [x, 1.45, z]), p(Sp(0.1, 6, 4), '#c8302a', [x, 2.95, z]))
      const dirs: [number, number][] = [[PATH_DIR[0], PATH_DIR[1]], TT, EAST]
      dirs.forEach(([dx, dz], i) => DET.push(...place(FINGER, x, 2.62 - i * 0.34, z, Math.atan2(-dz, dx))))
      cyl(x, 1.45, z, 0.12, 1.45)
    }
    {
      const [x, z] = pathAt(23, 3.9)
      put('detail', BENCH, x, 0, z, facePath)
      box(x, 0.45, z, 0.9, 0.45, 0.3, [0, facePath, 0])
    }

    // the junction signal box beside the line west of the crossing, its windows toward the tracks
    {
      const [ox, oz] = SIGNAL_AT, ry = 0
      BIG.push(...place(signalBoxParts(), ox, 0, oz, ry))
      box(ox, 2.6, oz, 2.85, 2.6, 1.75)
      const [cx, cz] = loc(ox, oz, ry, 1.9, -0.9)
      smoke(cx, 7.3, cz, 0.85, 0.075)
      const [fx, fz] = loc(ox, oz, ry, 2.2, 2.4)
      DET.push(...place([p(B(0.9, 0.06, 0.12), C.red, [0, 1.25, 0]), ...[-0.3, 0, 0.3].map((x) => p(Cy(0.13, 0.1, 0.24, 8), '#c8302a', [x, 1.05, 0.06])), p(B(0.08, 1.25, 0.08), C.woodDark, [0, 0.62, -0.05])], fx, 0, fz, ry))
      const [bx, bz] = loc(ox, oz, ry, -1.2, 2.3)
      DET.push(...place(BUTT, bx, 0, bz))
    }

    // the village pond, frozen over: snow banked round it, reeds, a landing stage with skates, ducks on the
    // ice, a heron at the edge, a bench and a lamp on the station side
    {
      const [ox, oz] = POND_AT
      const n = 24
      const rim: [number, number][] = []
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const r = 1 + 0.11 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 5 + 2.1)
        rim.push([Math.cos(a) * 6.4 * r, Math.sin(a) * 4.6 * r])
      }
      const iceGeo = new THREE.ShapeGeometry(new THREE.Shape(rim.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)
      BARE.push(p(iceGeo, '#cfe3ef', [ox, 0.05, oz]), p(iceGeo, '#a9c6da', [ox + 0.7, 0.058, oz - 0.3], [0, 0.4, 0], [0.48, 1, 0.42]))
      // skaters' trails
      BARE.push(p(new THREE.TorusGeometry(1.7, 0.035, 3, 28), '#f4f8fb', [ox - 1.6, 0.07, oz + 0.6], [Math.PI / 2, 0, 0], [1, 0.62, 1]))
      BARE.push(p(new THREE.TorusGeometry(1.3, 0.035, 3, 24), '#f4f8fb', [ox + 2.4, 0.07, oz - 0.4], [Math.PI / 2, 0, 0.5], [1, 0.7, 1]))
      rim.forEach(([x, z], i) => DET.push(p(Dome(0.55 + (i % 3) * 0.12, 6, 3), '#f6f8fd', [ox + x * 1.04, -0.02, oz + z * 1.04], [0, Math.atan2(x, z), 0], [1.7, 0.32, 0.9])))
      for (const i of [2, 7, 13, 18, 21]) {
        const [x, z] = rim[i]
        put('detail', REEDS, ox + x * 0.97, 0, oz + z * 0.97, i)
      }
      // the landing stage on the east bank, a pair of skates and a sledge on it
      DET.push(p(B(2.6, 0.08, 1.2), C.wood, [ox + 5.2, 0.3, oz - 0.2]), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(Cy(0.07, 0.07, 0.5, 6), C.woodDark, [ox + 5.2 + sx * 1.15, 0.2, oz - 0.2 + sz * 0.5]))))
      for (const dz of [-0.12, 0.12]) DET.push(p(B(0.12, 0.13, 0.28), '#f2efe8', [ox + 4.6, 0.41, oz - 0.3 + dz], [0, 0.3, 0]), p(B(0.02, 0.03, 0.34), '#9aa0aa', [ox + 4.6, 0.33, oz - 0.3 + dz], [0, 0.3, 0]))
      put('detail', SLEDGE, ox + 5.6, 0.34, oz - 0.1, 1.4)
      for (const [x, z, r] of [
        [-1.6, 1.4, 0.4],
        [-0.7, 2.1, 1.1],
        [0.3, 1.2, -0.5],
      ] as const)
        DET.push(...place(DUCK, ox + x, 0.05, oz + z, r))
      DET.push(...place(HERON, ox - 6.5, 0, oz - 1.0, Math.PI / 2 + 0.3))
      put('detail', BENCH, ox + 1.4, 0, oz - 6.1, 0)
      box(ox + 1.4, 0.45, oz - 6.1, 0.9, 0.45, 0.3)
      lamp(BIG, ox - 4.6, 0, oz - 5.4, false)
      DET.push(...place(ROBIN, ox + 1.0, 0.52, oz - 6.1, 2.6))
    }

    // the Christmas tree sellers between the path and the lane: rows of cut firs on stands inside a rail
    // fence strung with coloured bulbs, a hut with a stove, a brazier, a sledge, firs bundled against a rack
    {
      const [ox, oz] = LOT_AT
      const ry = upPath
      const hw = 3.6, hl = 5.8
      const lot: Part[] = []
      const lotGlow: Part[] = []
      const BULBS = ['#ff5a48', '#ffd060', '#70c8ff', '#80ff90', '#ff90e0']
      // the fence: posts and two rails, a gate gap facing the path (-x), bulbs along the top rail
      const rail = (x0: number, z0: number, x1: number, z1: number) => {
        const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0)
        for (const y of [0.45, 0.9]) lot.push(p(B(L, 0.07, 0.06), C.wood, [(x0 + x1) / 2, y, (z0 + z1) / 2], [0, a, 0]))
        const nb = Math.round(L / 0.42)
        for (let k = 0; k <= nb; k++) lotGlow.push(g(Sp(0.05, 5, 4), BULBS[(k + Math.round(x0 * 3 + z0 * 7)) % 5], [x0 + ((x1 - x0) * k) / nb, 0.99, z0 + ((z1 - z0) * k) / nb], 3.2))
      }
      rail(-hw, -hl, hw, -hl)
      rail(hw, -hl, hw, hl)
      rail(hw, hl, -hw, hl)
      rail(-hw, hl, -hw, 1.3)
      rail(-hw, -1.3, -hw, -hl)
      for (const [x, z] of [
        [-hw, -hl],
        [0, -hl],
        [hw, -hl],
        [hw, -hl / 3],
        [hw, hl / 3],
        [hw, hl],
        [0, hl],
        [-hw, hl],
        [-hw, hl / 2 + 0.6],
        [-hw, -hl / 2 - 0.6],
      ] as const)
        lot.push(p(B(0.12, 1.1, 0.12), C.woodDark, [x, 0.55, z]))
      // the gate: two tall posts and an arch of bulbs with a red board
      for (const z of [-1.3, 1.3]) lot.push(p(B(0.14, 2.6, 0.14), C.woodDark, [-hw, 1.3, z]))
      lot.push(p(B(0.1, 0.42, 1.6), C.red, [-hw, 2.75, 0]), p(B(0.12, 0.06, 1.7), '#e8c547', [-hw, 2.98, 0]))
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, z = -1.3 + 2.6 * t
        lotGlow.push(g(Sp(0.055, 5, 4), BULBS[k % 5], [-hw - 0.05, 2.45 + Math.sin(t * Math.PI) * 0.5, z], 3.4))
      }
      // three rows of cut firs on cross stands
      const greens = ['#2f5a3e', '#2a5038', '#356445', '#28483a']
      const rr = rng(77)
      for (const x of [-1.9, 0, 1.9])
        for (let k = 0; k < 6; k++) {
          const z = -4.6 + k * 1.84 + (rr() - 0.5) * 0.3
          const h = 1.3 + rr() * 1.0
          lot.push(...place(cutFir(h, greens[Math.floor(rr() * 4)], rr() < 0.22), x + (rr() - 0.5) * 0.3, 0, z, rr() * 6))
        }
      // firs leaning on a rack along the back fence
      lot.push(p(B(0.08, 0.08, 4.4), C.wood, [hw - 0.55, 1.25, 1.0]), ...[-1.1, 3.1].flatMap((z) => [-1, 1].map((s) => p(B(0.07, 1.4, 0.07), C.woodDark, [hw - 0.55 + s * 0.3, 0.65, z], [0, 0, s * 0.22]))))
      for (let k = 0; k < 6; k++) lot.push(...place(cutFir(1.7 + (k % 3) * 0.25, greens[k % 4], k % 2 === 0, 0.38), hw - 1.25, 0, -0.9 + k * 0.75, Math.PI / 2))
      // the sellers' hut just outside the far end, facing the path, a tiny lit fir on its roof
      lot.push(...place(SELLER_HUT, -2.0, 0, hl + 1.4))
      lot.push(...place(BRAZIER_PARTS, -2.3, 0, hl - 0.9))
      lot.push(...place(SLEDGE_TREE, -2.4, 0, -hl + 1.0, 0.3))
      DET.push(...place(lot.filter((q) => !q.glow), ox, 0, oz, ry))
      DET.push(...place([...lot.filter((q) => q.glow), ...lotGlow], ox, 0, oz, ry))
      for (const x of [-1.9, 0, 1.9]) lbox(ox, oz, ry, x, 1.0, 0, 0.45, 1.0, 5.0)
      lbox(ox, oz, ry, hw - 0.9, 0.9, 1.0, 0.7, 0.9, 2.3)
      lbox(ox, oz, ry, -2.0, 1.2, hl + 1.4, 1.15, 1.2, 1.0)
      const [sx, sz] = loc(ox, oz, ry, -2.0 + 0.7, hl + 1.4 - 0.45)
      wisp(sx, 3.1, sz)
      const [bx, bz] = loc(ox, oz, ry, -2.3, hl - 0.9)
      wisp(bx, 1.0, bz)
    }

    // the Railway Inn across the field from platform 2: whitewashed, slate roof, lit bay windows, a fascia
    // with a little gold engine, benches and tables out front, barrels, a snowman
    {
      const [ox, oz] = INN_AT, ry = -Math.PI / 2
      BIG.push(...place(innParts(), ox, 0, oz, ry))
      lbox(ox, oz, ry, 0, 2.7, 0.25, 4.3, 2.7, 3.5)
      for (const s of [-1, 1]) {
        const [x, z] = loc(ox, oz, ry, s * 2.5, 5.6)
        DET.push(...place(PICNIC, x, 0, z, ry))
        box(x, 0.4, z, 0.95, 0.4, 0.75, [0, ry, 0])
      }
      for (const [lx, lz] of [
        [4.9, 2.4],
        [5.0, 1.5],
        [4.6, 1.9],
      ] as const) {
        const [x, z] = loc(ox, oz, ry, lx, lz)
        DET.push(...place(BUTT, x, lz === 1.9 ? 0.95 : 0, z, lx))
      }
      lbox(ox, oz, ry, 4.85, 0.9, 1.95, 0.45, 0.9, 0.85)
      const [lx, lz] = loc(ox, oz, ry, -5.4, 4.4)
      lamp(BIG, lx, 0, lz, true)
      const [mx, mz] = loc(ox, oz, ry, 6.2, 5.6)
      put('detail', SNOWMAN, mx, 0, mz, ry + 0.4)
      cyl(mx, 0.9, mz, 0.5, 0.9)
      for (const s of [-1, 1]) {
        const [cx, cz] = loc(ox, oz, ry, s * 3.75, 0)
        smoke(cx, 9.8, cz, 1, 0.062 + s * 0.007)
      }
      const [hx, hz] = loc(ox, oz, ry, -4.9, 3.6)
      put('detail', HOLLY, hx, 0, hz)
    }

    // the goods shed west of the forecourt: timber on a brick plinth, big doors onto a loading dock with a
    // hand crane, crates, sacks and churns; a horse and dray waiting on the setts of the yard
    {
      const [ox, oz] = SHED_AT, ry = 0
      BIG.push(...place(goodsShedParts(), ox, 0, oz, ry))
      box(ox, 3.0, oz, 8.1, 3.0, 4.1)
      box(ox, 0.58, oz + 5.0, 7.0, 0.58, 1.0)
      paving(-40, -6, oz + 6.1, oz + 11.2, 0, 0.42, 1.3, (_x, z) => Math.abs(z - (oz + 8.2)) < 0.9)
      DET.push(...place([...HORSE, ...DRAY], ox + 9.6, 0, oz + 7.6, -Math.PI / 2))
      box(ox + 11.2, 1.0, oz + 7.6, 3.0, 1.0, 0.8)
      const DY = 1.17
      put('detail', CRATE, ox - 5.0, DY, oz + 5.0, 0.2, 0.8)
      put('detail', CRATE, ox - 5.0, DY + 0.8, oz + 5.0, 0.75, 0.45)
      put('detail', CRATE, ox - 4.1, DY, oz + 5.3, -0.3, 0.6)
      put('detail', CRATE, ox + 3.6, DY, oz + 5.2, 0.1, 0.75)
      for (const [x, z] of [
        [1.0, 5.4],
        [1.6, 5.1],
        [1.3, 5.6],
      ] as const)
        DET.push(p(Sp(0.36, 8, 6), '#c8b48a', [ox + x, DY + 0.25, oz + z], [0, 0, 0.3], [1.1, 0.75, 0.9]))
      put('detail', MILK_CHURN, ox - 1.5, DY, oz + 5.4)
      put('detail', MILK_CHURN, ox - 1.0, DY, oz + 5.6)
    }

    // the stationmaster's house at the east end of the square: brick, a porch, a front garden behind a picket
    // fence with an open gate, a bird table and holly, a swept walk across to the square
    {
      const [ox, oz] = HOUSE_AT, ry = -Math.PI / 2
      BIG.push(...place(houseParts(), ox, 0, oz, ry))
      lbox(ox, oz, ry, 0, 3.0, 0, 4.1, 3.0, 3.6)
      const at = (lx: number, lz: number) => loc(ox, oz, ry, lx, lz)
      for (const s of [-1, 1]) {
        for (const lx of [1.95, 4.65]) {
          const [x, z] = at(s * lx, 6.2)
          put('detail', PICKET, x, 0, z, ry)
        }
        const [x, z] = at(s * 6.0, 4.85)
        put('detail', PICKET, x, 0, z, ry + (s * Math.PI) / 2)
        const [gx, gz] = at(s * 0.62, 6.2)
        DET.push(p(B(0.16, 1.25, 0.16), '#e6e1d6', [gx, 0.62, gz], [0, ry, 0]), p(Sp(0.11, 6, 5), '#e6e1d6', [gx, 1.32, gz]))
      }
      {
        const [hx, hz] = at(0.55, 6.2)
        DET.push(...place(GATE_LEAF, hx, 0, hz, ry - 1.2))
      }
      lbox(ox, oz, ry, -3.5, 0.55, 6.2, 2.6, 0.55, 0.1)
      lbox(ox, oz, ry, 3.5, 0.55, 6.2, 2.6, 0.55, 0.1)
      // the garden path, and the walk across to the square
      for (const lz of [4.95, 5.75]) {
        const [x, z] = at(0, lz)
        BARE.push(p(B(1.0, 0.04, 0.72), C.paving[Math.floor(lz) % C.paving.length], [x, 0.02, z], [0, ry, 0]))
      }
      paving(26, ox - 6.3, oz - 0.7, oz + 0.7, 0, 0.3, 1.2, (x) => x > ox - 8.5)
      const [hx, hz] = at(-3.4, 4.7)
      put('detail', HOLLY, hx, 0, hz)
      const [tx, tz] = at(3.1, 4.9)
      DET.push(...place(BIRD_TABLE, tx, 0, tz, ry + 0.5), ...place(ROBIN, tx + 0.12, 1.45, tz - 0.05, ry - 0.4))
      const [lx2, lz2] = at(1.3, 7.0)
      lamp(BIG, lx2, 0, lz2, true)
      for (const s of [-1, 1]) {
        const [cx, cz] = at(s * 3.7, 0)
        smoke(cx, 10.5, cz, 1, 0.06 + s * 0.006)
      }
    }

    // the platelayers' hut by the junction: a stove going, a bench, sleepers and rails stacked ready
    {
      const [ox, oz] = HUT_AT, ry = Math.PI
      BIG.push(...place(PLATELAYERS_HUT, ox, 0, oz, ry))
      box(ox, 1.3, oz, 1.7, 1.3, 1.3)
      const [cx, cz] = loc(ox, oz, ry, 1.0, -0.6)
      smoke(cx, 4.2, cz, 0.6, 0.09)
      const [bx, bz] = loc(ox, oz, ry, -0.4, 1.9)
      put('detail', BENCH, bx, 0, bz, ry)
      const [sx, sz] = loc(ox, oz, ry, 3.8, 0.4)
      put('detail', SLEEPER_STACK, sx, 0, sz, ry + 0.1)
      box(sx, 0.38, sz, 1.3, 0.38, 1.3, [0, ry + 0.1, 0])
      put('detail', RAIL_STACK, ox, 0, oz + 3.8, 0)
      box(ox, 0.3, oz + 3.8, 4.5, 0.3, 0.6)
    }

    // the platelayers' woodyard beside the path: a log store, a sawhorse and chopping block, a barrow, holly
    {
      const [ox, oz] = WOODYARD_AT
      DET.push(...place(WOODPILE, ox - 0.6, 0, oz - 2.2, 0.2))
      box(ox - 0.6, 0.65, oz - 2.2, 1.2, 0.65, 0.65, [0, 0.2, 0])
      put('detail', SAWHORSE, ox + 1.6, 0, oz - 0.8, 0.4)
      box(ox + 1.6, 0.5, oz - 0.8, 1.0, 0.5, 0.35, [0, 0.4, 0])
      DET.push(...place(BARROW, ox + 1.3, 0, oz + 2.2, 2.3))
      put('detail', HOLLY, ox - 2.1, 0, oz + 2.6, 1.1)
      DET.push(...place(ROBIN, ox - 0.62, 1.4, oz - 2.05, 0.6))
    }

    // a snow fort by the lane: a ring of snow blocks with a flag, a pile of snowballs ready, two sledges
    {
      const [ox, oz] = FORT_AT
      for (let k = 0; k < 11; k++) {
        const a = 0.5 + (k / 11) * Math.PI * 1.75
        DET.push(p(B(0.86, 0.45, 0.5), ['#f4f7fd', '#e6ecf6', '#eef2fa'][k % 3], [ox + Math.cos(a) * 1.9, 0.22, oz + Math.sin(a) * 1.9], [0, Math.PI / 2 - a + (k % 2 ? 0.08 : -0.06), 0]))
        if (k % 2 === 0) DET.push(p(B(0.6, 0.4, 0.45), '#eef2fa', [ox + Math.cos(a) * 1.9, 0.64, oz + Math.sin(a) * 1.9], [0, Math.PI / 2 - a, 0]))
      }
      DET.push(p(Cy(0.025, 0.025, 1.8, 4), C.woodDark, [ox + 0.6, 0.9, oz - 0.3]), p(B(0.5, 0.32, 0.02), '#c8302a', [ox + 0.85, 1.6, oz - 0.3]))
      for (const [dx, dy, dz] of [
        [-0.13, 0.12, -0.13],
        [0.13, 0.12, -0.13],
        [-0.13, 0.12, 0.13],
        [0.13, 0.12, 0.13],
        [0, 0.33, 0],
        [0.5, 0.12, 0.3],
        [-0.3, 0.12, 0.55],
      ] as const)
        DET.push(p(Sp(0.13, 6, 4), '#f6f8fd', [ox - 0.4 + dx, dy, oz + 0.4 + dz]))
      put('detail', SLEDGE, ox + 2.8, 0, oz + 1.2, 0.8)
      put('detail', SLEDGE, ox - 2.6, 0, oz - 1.6, 2.2)
    }

    // a family of snow people by the lane: a gentleman in a top hat, a lady in a bonnet, their child
    {
      const [fx, fz] = FAMILY_AT
      for (const [dx, dz, sc, kind, ry] of [
        [0, 0, 1.0, 0, -1.05],
        [0.9, 1.0, 0.86, 1, -1.35],
        [-0.75, 1.15, 0.62, 2, -1.2],
      ] as const) {
        DET.push(...place(snowPerson(kind), fx + dx, 0, fz + dz, ry, sc))
        cyl(fx + dx, 0.8 * sc, fz + dz, 0.45 * sc, 0.8 * sc)
      }
    }

    // holly hedges along the near side of the lane, with gaps
    {
      const lane: [number, number][] = [
        [-38.2, 28.5],
        [-17.9, 31.0],
        [3.4, 31.5],
        [24.9, 29.1],
      ]
      const runs: [number, number][] = [
        [-31.5, -24.5],
        [-22, -15.5],
        [-14, -5],
        [-1.5, 10.5],
      ]
      const laneZ = (x: number) => {
        let i = 1
        while (i < lane.length - 1 && lane[i][0] < x) i++
        const [ax, az] = lane[i - 1], [bx, bz] = lane[i]
        return az + ((bz - az) * (x - ax)) / (bx - ax)
      }
      for (const [x0, x1] of runs) {
        const n = Math.round((x1 - x0) / 3)
        for (let k = 0; k < n; k++) {
          const xa = x0 + (k * (x1 - x0)) / n, xb = x0 + ((k + 1) * (x1 - x0)) / n
          const za = laneZ(xa) - 4.2, zb = laneZ(xb) - 4.2
          put('detail', HEDGE, (xa + xb) / 2, 0, (za + zb) / 2, Math.atan2(-(zb - za), xb - xa), 1.05)
        }
        const zm = laneZ((x0 + x1) / 2) - 4.2
        box((x0 + x1) / 2, 0.6, zm, (x1 - x0) / 2, 0.6, 0.55, [0, Math.atan2(-(laneZ(x1) - laneZ(x0)), x1 - x0), 0])
      }
    }

    // big pines round the edge of the pad, framing the views
    for (const [x, z, sc] of PINE_SPOTS) {
      pines.push({ x, z, s: sc, ry: x * 1.7 })
      cyl(x, 3 * sc, z, 0.6 * sc, 3 * sc)
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // merge

  const merge = (list: (THREE.BufferGeometry | null)[]) => {
    const ok = list.filter((x): x is THREE.BufferGeometry => !!x)
    if (!ok.length) return new THREE.BufferGeometry()
    const m = mergeGeometries(ok, false)
    if (!m) throw new Error('station poi: merge failed')
    m.computeBoundingSphere()
    m.computeBoundingBox()
    return m
  }
  const built = {
    big: buildProp(buckets.big),
    coaches: buildProp(buckets.coaches),
    bare: buildProp(buckets.bare),
    detail: buildProp(buckets.detail),
  }
  return {
    big: merge([built.big.solid, ...extra.big]),
    coaches: merge([built.coaches.solid, ...extra.coaches]),
    bare: merge([built.bare.solid, ...extra.bare]),
    detail: merge([built.detail.solid, ...extra.detail]),
    glow: merge([built.big.glow, built.coaches.glow, built.bare.glow, ...glowExtra]),
    detailGlow: merge([built.detail.glow, ...detailGlowExtra]),
    colliders,
    steam,
    clocks,
    pines,
    light: [9.0, PH + 2.9, -6.0],
    spots: { cart: SPOT_CART, cab: SPOT_CAB },
    signs: {
      tickets: [4.4, PH + 2.42, BLD.z1 + 0.06],
      timetable: [8.75, PH + 1.75, BLD.z1 + 0.09],
      streetBoard: [(BLD.x0 + BLD.x1) / 2, PH + 3.61, BLD.z0 - 1.86],
      platformBoard: [2.6, PH + 2.3, 9.94],
    },
  }
}

// ---------------------------------------------------------------------------------------------------------
// One-off part lists used above

/** one arm of a fingerpost, pointing +x from a post at the origin */
const FINGER: Part[] = [p(B(0.95, 0.2, 0.05), '#f4f1ea', [0.55, 0, 0]), p(B(0.15, 0.15, 0.05), '#f4f1ea', [1.02, 0, 0], [0, 0, Math.PI / 4]), p(B(0.62, 0.05, 0.06), '#2a2a30', [0.5, 0, 0])]

/** the junction signal box (front +z, its foot at the origin): brick locking room, glazed operating floor,
 * hipped slate roof, a steep stair at the -x end up to a landing and the door */
function signalBoxParts(): Part[] {
  const W = 5.6, D = 3.4, hw = W / 2, hd = D / 2
  const out: Part[] = [
    p(B(W, 2.7, D), C.brick, [0, 1.35, 0]),
    p(B(W + 0.12, 0.3, D + 0.12), C.brickDark, [0, 0.15, 0]),
    p(B(W + 0.16, 0.16, D + 0.16), C.stone, [0, 2.72, 0]),
    ...[-1.7, 0, 1.7].flatMap((x) => place(windowParts(0.5, 0.72, { arch: true, sill: false, bars: false, i: 1.2 }), x, 1.3, hd)),
    p(B(W, 0.8, D), C.cream, [0, 3.2, 0]),
    p(B(W + 0.04, 0.08, D + 0.04), C.green, [0, 3.6, 0]),
    g(B(W - 0.3, 1.1, 0.04), C.warm, [0, 4.2, hd + 0.01], 1.6),
    ...[-1, 1].map((s) => g(B(0.04, 1.1, 1.8), C.warm, [s * (hw + 0.01), 4.2, 0.55], 1.6)),
    ...[-1, 1].map((s) => g(B(1.1, 0.8, 0.04), C.warm, [s * 1.4, 4.25, -hd - 0.01], 1.4)),
    p(B(W + 0.04, 0.3, D + 0.04), C.cream, [0, 4.9, 0]),
    p(B(W + 0.3, 0.16, D + 0.3), C.green, [0, 5.1, 0]),
    p(Co(1, 1, 4).rotateY(Math.PI / 4), C.slate, [0, 5.98, 0], [0, 0, 0], [(W + 0.8) / 1.414, 1.6, (D + 0.8) / 1.414]),
    p(Sp(0.12, 6, 4), C.iron, [0, 6.85, 0]),
    p(B(0.5, 1.9, 0.5), C.brickDark, [1.9, 6.2, -0.9]),
    p(B(0.62, 0.12, 0.62), C.stone, [1.9, 7.15, -0.9]),
    p(Cy(0.1, 0.12, 0.35, 8), '#a8603a', [1.9, 7.38, -0.9]),
    // the nameboard under the windows
    p(B(3.6, 0.44, 0.05), '#f4f1ea', [0, 3.15, hd + 0.03]),
    ...Array.from({ length: 9 }, (_, i) => p(B(0.2, 0.2, 0.02), '#2a2a30', [-1.36 + i * 0.34, 3.15, hd + 0.06])),
    ...place(WALL_LANTERN, 2.2, 3.0, hd),
  ]
  for (let i = 0; i <= 8; i++) out.push(p(B(0.07, 1.15, 0.06), C.cream, [-hw + 0.15 + (i * (W - 0.3)) / 8, 4.2, hd + 0.03]))
  for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) out.push(p(B(0.06, 1.15, 0.07), C.cream, [s * (hw + 0.03), 4.2, -0.35 + i * 0.6]))
  // the stair at the -x end: a steep flight rising toward the back to a landing and the door
  const sx = -hw - 0.55, z0 = 2.5, z1 = -0.6, rise = 3.05
  const L = Math.hypot(z0 - z1, rise), a = Math.atan2(rise, z0 - z1)
  for (const dx of [-0.42, 0.42]) out.push(p(B(0.06, 0.24, L), C.woodDark, [sx + dx, rise / 2, (z0 + z1) / 2], [a, 0, 0]))
  for (let i = 1; i < 10; i++) out.push(p(B(0.8, 0.05, 0.28), C.wood, [sx, rise * (i / 10), z0 - (z0 - z1) * (i / 10)]))
  out.push(p(B(0.05, 0.05, L), C.cream, [sx - 0.45, rise / 2 + 0.85, (z0 + z1) / 2], [a, 0, 0]))
  out.push(p(B(1.1, 0.1, 1.2), C.woodDark, [sx, rise, z1 - 0.55]), ...[-1, 1].flatMap((s) => [p(B(0.1, rise, 0.1), C.woodDark, [sx + s * 0.48, rise / 2, z1 - 1.08]), p(B(0.05, 0.9, 0.05), C.cream, [sx - 0.5, rise + 0.45, z1 - 0.55 + s * 0.55])]))
  out.push(p(B(0.05, 0.05, 1.2), C.cream, [sx - 0.5, rise + 0.9, z1 - 0.55]))
  out.push(p(B(0.06, 1.9, 0.8), C.green, [-hw - 0.03, rise + 0.95, z1 - 0.55]), p(Sp(0.04, 6, 4), C.brass, [-hw - 0.07, rise + 0.95, z1 - 0.3]))
  out.push(...place(WREATH_PARTS, -hw - 0.07, rise + 1.5, z1 - 0.55, -Math.PI / 2))
  return out
}

/** a small holly wreath with a red bow (faces +z) */
const WREATH_PARTS: Part[] = [p(new THREE.TorusGeometry(0.2, 0.07, 5, 12), '#24492f', [0, 0, 0.03]), p(B(0.14, 0.09, 0.05), '#c8302a', [0, -0.2, 0.08]), ...[0.7, 2.3, 4.1].map((a) => p(Sp(0.03, 5, 4), '#d02a2a', [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.09]))]

/** a cut fir `h` tall on a cross stand, or tipped `tilt` radians toward +z without one; `net` draws it netted */
function cutFir(h: number, color: string, net = false, tilt = 0): Part[] {
  const k = (h / 1.8) * (net ? 0.62 : 1)
  const c = net ? shade(color, 1.35) : color
  const out: Part[] = [
    p(Cy(0.045, 0.055, 0.45, 5), '#6b5040', [0, 0.22, 0]),
    p(Co(0.55 * k, 0.55 * h, 7), c, [0, 0.3 + 0.27 * h, 0]),
    p(Co(0.42 * k, 0.45 * h, 7), c, [0, 0.3 + 0.52 * h, 0]),
    p(Co(0.27 * k, 0.33 * h, 7), c, [0, 0.3 + 0.76 * h, 0]),
  ]
  if (net) for (const f of [0.3, 0.55, 0.78]) out.push(p(Cy(0.5 * k * (1.05 - f * 0.7), 0.5 * k * (1.05 - f * 0.7), 0.04, 7), '#f2efe8', [0, 0.3 + f * h, 0]))
  if (!tilt) out.push(p(B(0.7, 0.06, 0.1), C.woodDark, [0, 0.03, 0]), p(B(0.1, 0.06, 0.7), C.woodDark, [0, 0.03, 0]))
  return tilt ? out.map((q) => tiltX(q, tilt)) : out
}
/** a part tilted about the X axis through the origin */
function tiltX(q: Part, a: number): Part {
  _q.setFromAxisAngle(XAXIS, a)
  const [x, y, z] = q.pos ?? [0, 0, 0]
  _v.set(x, y, z).applyQuaternion(_q)
  _q2.setFromEuler(_e.set(...(q.rot ?? [0, 0, 0]))).premultiply(_q)
  _e.setFromQuaternion(_q2, 'XYZ')
  return { ...q, pos: [_v.x, _v.y, _v.z], rot: [_e.x, _e.y, _e.z] }
}

/** the Christmas tree sellers' hut (front +z): red boards, a lit hatch with a counter, a striped awning, a
 * stovepipe, a tiny lit fir on the roof */
const SELLER_HUT: Part[] = [
  p(B(2.2, 2.1, 1.8), '#a8443a', [0, 1.05, 0]),
  p(B(2.3, 0.2, 1.9), '#7e3a30', [0, 0.1, 0]),
  ...[-1, 1].flatMap((s) => [p(B(0.08, 2.1, 0.08), '#f2efe8', [s * 1.1, 1.05, 0.9]), p(B(0.08, 2.1, 0.08), '#f2efe8', [s * 1.1, 1.05, -0.9])]),
  p(B(2.6, 0.12, 2.3), '#3a3a40', [0, 2.3, 0.05], [-0.16, 0, 0]),
  g(B(1.2, 0.62, 0.02), '#ffcf8a', [0, 1.35, 0.91], 1.8),
  p(B(1.4, 0.06, 0.4), '#8a6a48', [0, 1.0, 1.05]),
  ...Array.from({ length: 6 }, (_, i) => p(B(0.25, 0.04, 0.62), i % 2 ? '#f2efe8' : '#c8302a', [-0.63 + i * 0.25, 1.82, 1.15], [-0.4, 0, 0])),
  p(Cy(0.07, 0.07, 0.9, 6), '#2f3036', [0.7, 2.75, -0.45]),
  p(Co(0.13, 0.12, 6), '#2f3036', [0.7, 3.25, -0.45]),
  p(Co(0.28, 0.42, 7), '#2a5038', [-0.5, 2.62, -0.2]),
  p(Co(0.2, 0.32, 7), '#2a5038', [-0.5, 2.88, -0.2]),
  g(Sp(0.05, 5, 4), '#ffd060', [-0.5, 3.08, -0.2], 3.6),
  ...[0, 1.6, 3.2, 4.8].map((a, i) => g(Sp(0.035, 4, 3), ['#ff5a48', '#70c8ff', '#80ff90', '#ffd060'][i], [-0.5 + Math.cos(a) * 0.2, 2.62, -0.2 + Math.sin(a) * 0.2], 3.2)),
  ...place([p(B(0.3, 0.5, 0.3), '#2f3036', [0, 0, 0]), g(B(0.2, 0.32, 0.2), '#ffc979', [0, 0, 0], 2.6)], 0.95, 1.95, 1.0),
]

/** a brazier on three legs (coals glowing) */
const BRAZIER_PARTS: Part[] = [
  p(Cy(0.3, 0.22, 0.32, 8), '#2f3036', [0, 0.72, 0]),
  g(Sp(0.22, 7, 4), '#ff8a3a', [0, 0.84, 0], 2.8, [0, 0, 0], [1, 0.4, 1]),
  ...[0, 2.1, 4.2].map((a) => p(Cy(0.025, 0.025, 0.62, 4), '#2f3036', [Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25])),
]

/** a sledge with a netted fir tied on it */
const SLEDGE_TREE: Part[] = [
  ...[-0.32, 0.32].map((x) => p(B(0.06, 0.08, 1.7), '#8a6a48', [x, 0.06, 0])),
  ...[-0.32, 0.32].map((x) => p(Cy(0.12, 0.12, 0.06, 8), '#8a6a48', [x, 0.16, 0.85], [0, 0, Math.PI / 2])),
  p(B(0.75, 0.06, 1.4), '#c8302a', [0, 0.26, 0]),
  ...[-0.5, 0, 0.5].map((z) => p(B(0.05, 0.2, 0.05), '#8a6a48', [0.3, 0.16, z])),
  ...place(cutFir(1.5, '#2f5a3e', true, Math.PI / 2 - 0.06), 0, 0.58, -0.75),
  p(B(0.8, 0.03, 0.05), '#c8a050', [0, 0.5, 0.15]),
]

/** a picnic table with its benches (long side along x) */
const PICNIC: Part[] = [
  p(B(1.8, 0.07, 0.75), '#8a6a48', [0, 0.76, 0]),
  ...[-0.62, 0.62].map((z) => p(B(1.8, 0.06, 0.28), '#8a6a48', [0, 0.45, z])),
  ...[-0.75, 0.75].flatMap((x) => [p(B(0.07, 0.75, 0.07), '#5a4434', [x, 0.38, -0.2]), p(B(0.07, 0.75, 0.07), '#5a4434', [x, 0.38, 0.2]), p(B(0.07, 0.07, 1.5), '#5a4434', [x, 0.3, 0])]),
]

/** a mallard on the ice (faces +z) */
const DUCK: Part[] = [
  p(Sp(0.13, 8, 6), '#8a6a50', [0, 0.12, 0], [0, 0, 0], [0.85, 0.7, 1.25]),
  p(Sp(0.075, 7, 5), '#2a6a3a', [0, 0.26, 0.12]),
  p(B(0.05, 0.02, 0.08), '#e8b030', [0, 0.25, 0.21]),
  p(Cy(0.075, 0.075, 0.03, 8), '#f2efe8', [0, 0.19, 0.1]),
  p(Co(0.05, 0.1, 4), '#3a3a40', [0, 0.16, -0.16], [-1.9, 0, 0]),
]

/** a grey heron standing at the water's edge (faces +z) */
const HERON: Part[] = [
  p(Sp(0.16, 8, 6), '#9aa0a8', [0, 0.78, 0], [0.35, 0, 0], [0.8, 0.8, 1.5]),
  p(Cy(0.035, 0.045, 0.42, 6), '#d8dce0', [0, 1.02, 0.18], [0.5, 0, 0]),
  p(Sp(0.06, 6, 5), '#e8ecee', [0, 1.22, 0.3]),
  p(B(0.02, 0.06, 0.03), '#2a2a30', [0, 1.25, 0.28]),
  p(Co(0.022, 0.22, 4), '#d8a030', [0, 1.21, 0.44], [Math.PI / 2, 0, 0]),
  ...[-0.05, 0.05].map((x) => p(Cy(0.012, 0.012, 0.66, 4), '#c8a060', [x, 0.33, 0.02])),
  p(Co(0.09, 0.26, 4), '#6a7078', [0, 0.74, -0.26], [-2.2, 0, 0]),
]

/** the Railway Inn (front +z, foot at the origin): whitewashed, two storeys, slate roof, bay windows lit, a
 * fascia with a gold engine on it, chimneys on both gable ends */
function innParts(): Part[] {
  const W = 8.4, D = 6.4, H = 5.4, hw = W / 2, hd = D / 2, pitch = 0.72, over = 0.4
  const wall = '#efe8da', trim = '#2e3a36', gold = '#d8b048'
  const y0 = H - over * Math.tan(pitch)
  const ridge = y0 + (hd + over) * Math.tan(pitch)
  const out: Part[] = [
    p(B(W, H, D), wall, [0, H / 2, 0]),
    p(B(W + 0.12, 0.5, D + 0.12), C.brickDark, [0, 0.25, 0]),
    p(B(W + 0.08, 0.14, D + 0.08), trim, [0, 2.75, 0]),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.18, H, 0.18), trim, [sx * hw, H / 2, sz * hd]))),
    ...gable(W, D, y0, pitch, C.slate, over, 0.2),
    ...gableEnds(W, D, H - 0.1, pitch, wall),
    p(B(W + 0.9, 0.12, 0.22), C.slateDark, [0, ridge + 0.1, 0]),
  ]
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.45)
    out.push(p(B(0.9, 3.4, 0.7), C.brick, [x, ridge - 0.6, 0]), p(B(1.04, 0.14, 0.84), C.stone, [x, ridge + 1.14, 0]))
    for (const dx of [-0.2, 0.2]) out.push(p(Cy(0.11, 0.13, 0.42, 8), '#a8603a', [x + dx, ridge + 1.42, 0]))
  }
  // front door under a hood, lanterns, a wreath
  out.push(...place(doorParts(1.1, 2.1, C.maroon), 0, 0, hd))
  out.push(p(B(1.9, 0.08, 0.95), C.slateDark, [0, 2.55, hd + 0.42], [0.3, 0, 0]), ...[-1, 1].map((s) => p(B(0.08, 0.5, 0.5), trim, [s * 0.85, 2.3, hd + 0.25])))
  out.push(...place(WALL_LANTERN, -1.05, 2.25, hd), ...place(WALL_LANTERN, 1.05, 2.25, hd), ...place(WREATH_PARTS, 0, 1.75, hd + 0.11))
  // bay windows either side of the door
  for (const s of [-1, 1]) {
    const x = s * 2.65
    out.push(p(B(2.0, 1.9, 0.55), wall, [x, 1.35, hd + 0.275]), p(B(2.1, 0.12, 0.65), trim, [x, 0.36, hd + 0.3]))
    out.push(g(B(1.6, 1.2, 0.02), C.warm, [x, 1.45, hd + 0.56], 1.8), ...[-0.4, 0, 0.4].map((dx) => p(B(0.06, 1.2, 0.03), trim, [x + dx, 1.45, hd + 0.575])), p(B(1.6, 0.05, 0.03), trim, [x, 1.78, hd + 0.575]))
    out.push(...[-1, 1].map((e) => g(B(0.02, 1.2, 0.36), C.warm, [x + e * 1.01, 1.45, hd + 0.3], 1.5)))
    out.push(p(B(2.25, 0.1, 0.85), C.slateDark, [x, 2.42, hd + 0.36], [0.32, 0, 0]))
  }
  // the fascia: a long blue board with gold lining, gold "letters" and a little gold engine in the middle
  out.push(p(B(4.6, 0.56, 0.06), '#24324a', [0, 3.2, hd + 0.04]), p(B(4.7, 0.05, 0.08), gold, [0, 3.5, hd + 0.05]), p(B(4.7, 0.05, 0.08), gold, [0, 2.9, hd + 0.05]))
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) out.push(p(B(0.16, 0.22, 0.02), gold, [s * (0.78 + i * 0.29), 3.2, hd + 0.08]))
  out.push(p(B(0.42, 0.16, 0.02), gold, [-0.05, 3.2, hd + 0.08]), p(B(0.16, 0.26, 0.02), gold, [0.26, 3.25, hd + 0.08]), p(B(0.06, 0.12, 0.02), gold, [-0.2, 3.34, hd + 0.08]), ...[-0.2, 0, 0.2].map((x) => p(Cy(0.06, 0.06, 0.02, 8), gold, [x, 3.04, hd + 0.08], alongZ)))
  // first floor windows with window boxes of holly
  for (const x of [-3.0, -1.0, 1.0, 3.0]) {
    out.push(...place(windowParts(0.72, 1.0), x, 4.25, hd))
    out.push(p(B(0.95, 0.2, 0.26), C.woodDark, [x, 3.58, hd + 0.15]), ...[-0.3, 0, 0.3].map((dx) => p(Ic(0.13, 0), '#24492f', [x + dx, 3.75, hd + 0.17])), p(Sp(0.04, 5, 4), '#d02a2a', [x + 0.1, 3.82, hd + 0.3]))
  }
  // the gable ends and the back
  for (const s of [-1, 1]) {
    out.push(...place(windowParts(0.72, 1.0), s * hw, 4.25, 1.3, (s * Math.PI) / 2), ...place(windowParts(0.72, 1.0), s * hw, 4.25, -1.3, (s * Math.PI) / 2))
    out.push(...place(windowParts(0.72, 1.0), s * hw, 1.5, -1.3, (s * Math.PI) / 2), ...place(windowParts(0.55, 0.55, { sill: false }), s * hw, 6.4, 0, (s * Math.PI) / 2))
  }
  out.push(...place(doorParts(1.0, 2.0, C.green), 1.8, 0, -hd, Math.PI), ...place(windowParts(0.72, 1.0), -1.8, 1.5, -hd, Math.PI), ...place(windowParts(0.72, 1.0), -1.8, 4.25, -hd, Math.PI), ...place(windowParts(0.72, 1.0), 1.8, 4.25, -hd, Math.PI))
  // the hanging sign on a bracket at the front corner
  out.push(p(B(0.06, 0.06, 1.0), C.iron, [hw - 0.35, 4.95, hd + 0.5]), p(B(0.05, 0.8, 0.85), '#24324a', [hw - 0.35, 4.45, hd + 0.62]), p(B(0.07, 0.86, 0.04), gold, [hw - 0.35, 4.45, hd + 0.2]), p(B(0.07, 0.86, 0.04), gold, [hw - 0.35, 4.45, hd + 1.04]))
  out.push(p(B(0.07, 0.16, 0.36), gold, [hw - 0.35, 4.45, hd + 0.6]), p(B(0.07, 0.26, 0.14), gold, [hw - 0.35, 4.5, hd + 0.86]), ...[0.45, 0.62, 0.79].map((z) => p(Cy(0.06, 0.06, 0.08, 8), gold, [hw - 0.35, 4.24, hd + z], alongX)))
  return out
}

/** a gable-fronted shop on the square (front +z, foot at the origin): a lit shop window with things in it,
 * a striped awning, a fascia with gold lettering, a hanging sign, two windows above and a chimney */
function shopParts(kind: 'toys' | 'tea' | 'post'): Part[] {
  const W = 7.4, D = 6.5, H = 6.0, hw = W / 2, hd = D / 2, pitch = 0.78, over = 0.35
  const sty = {
    toys: { wall: '#b8403a', trim: '#f2efe8', fascia: '#24324a', stripes: ['#c8302a', '#f4f1ea'], door: '#2e5b45' },
    tea: { wall: '#efe6d2', trim: '#2e5b45', fascia: '#2e5b45', stripes: ['#2e5b45', '#efe6d2'], door: '#6e2430' },
    post: { wall: '#7d8aa6', trim: '#f2efe8', fascia: '#a8262e', stripes: ['#a8262e', '#f4f1ea'], door: '#a8262e' },
  }[kind]
  const gold = '#d8b048'
  const out: Part[] = [
    p(B(W, H, D), sty.wall, [0, H / 2, 0]),
    p(B(W + 0.1, 0.45, D + 0.1), '#6a6670', [0, 0.22, 0]),
    ...[-1, 1].map((s) => p(B(0.3, H, 0.16), sty.trim, [s * (hw - 0.05), H / 2, hd + 0.05])),
    ...place(gable(D, W, H - over * Math.tan(pitch), pitch, C.slate, over, 0.18), 0, 0, 0, Math.PI / 2),
    ...place(gableEnds(D, W, H - 0.1, pitch, sty.wall), 0, 0, 0, Math.PI / 2),
    // the chimney on the ridge toward the back
    p(B(0.7, 2.4, 0.7), C.brick, [1.6, H + 2.6, -2.2]),
    p(B(0.84, 0.14, 0.84), C.stone, [1.6, H + 3.85, -2.2]),
    p(Cy(0.11, 0.13, 0.4, 8), '#a8603a', [1.6, H + 4.1, -2.2]),
    // shopfront: window with a stall riser, the door to one side, fascia, awning
    p(B(W - 0.4, 2.7, 0.14), sty.fascia, [0, 1.62, hd + 0.07]),
    g(B(4.4, 1.55, 0.02), C.warm, [-0.85, 1.6, hd + 0.15], 1.9),
    ...[-2.0, -0.85, 0.3].map((x) => p(B(0.06, 1.55, 0.04), sty.fascia, [x, 1.6, hd + 0.17])),
    p(B(4.6, 0.12, 0.3), sty.trim, [-0.85, 0.78, hd + 0.2]),
    ...place(doorParts(1.0, 2.15, sty.door), 2.5, 0, hd + 0.08),
    p(B(W - 0.2, 0.55, 0.12), sty.fascia, [0, 3.3, hd + 0.12]),
    p(B(W - 0.3, 0.05, 0.14), gold, [0, 3.57, hd + 0.13]),
    p(B(W - 0.3, 0.05, 0.14), gold, [0, 3.03, hd + 0.13]),
    ...Array.from({ length: 9 }, (_, i) => p(B(0.2, 0.26, 0.02), gold, [-2.4 + i * 0.6, 3.3, hd + 0.19])),
    ...Array.from({ length: 10 }, (_, i) => p(B(W / 10 - 0.02, 0.04, 1.15), sty.stripes[i % 2], [-hw + W / 20 + (i * W) / 10, 2.72, hd + 0.62], [0.36, 0, 0])),
    ...Array.from({ length: 10 }, (_, i) => p(B(W / 10 - 0.02, 0.22, 0.03), sty.stripes[i % 2], [-hw + W / 20 + (i * W) / 10, 2.42, hd + 1.15])),
    // two windows above, a round light in the gable
    ...place(windowParts(0.85, 1.15, { frame: sty.trim }), -1.6, 4.5, hd),
    ...place(windowParts(0.85, 1.15, { frame: sty.trim }), 1.6, 4.5, hd),
    p(Cy(0.42, 0.42, 0.08, 16), sty.trim, [0, 6.9, hd + 0.02], alongZ),
    g(Cy(0.32, 0.32, 0.04, 16), C.warm, [0, 6.9, hd + 0.06], 1.5, alongZ),
    ...place(WREATH_PARTS, 2.5, 1.85, hd + 0.18),
    ...[-1, 1].flatMap((s) => [
      ...place(windowParts(0.8, 1.05, { frame: sty.trim }), s * hw, 4.5, -1.2, (s * Math.PI) / 2),
      ...place(windowParts(0.8, 1.05, { frame: sty.trim }), s * hw, 1.6, -1.6, (s * Math.PI) / 2),
    ]),
    ...place(windowParts(0.8, 1.05, { frame: sty.trim }), -1.6, 4.5, -hd, Math.PI),
    ...place(windowParts(0.8, 1.05, { frame: sty.trim }), 1.6, 4.5, -hd, Math.PI),
    ...place(windowParts(0.8, 1.05, { frame: sty.trim }), 1.6, 1.6, -hd, Math.PI),
    ...place(doorParts(0.95, 2.0, sty.door), -1.8, 0, -hd, Math.PI),
    // the hanging sign on a bracket at the corner
    p(B(0.06, 0.06, 1.0), C.iron, [-hw + 0.3, 4.0, hd + 0.5]),
    p(B(0.05, 0.75, 0.8), sty.fascia, [-hw + 0.3, 3.52, hd + 0.62]),
  ]
  // what's in the window and on the sign
  const z = hd + 0.3
  if (kind === 'toys') {
    out.push(p(Cy(0.22, 0.22, 0.26, 12), '#c8302a', [-2.6, 1.0, z]), p(Cy(0.23, 0.23, 0.04, 12), '#f4f1ea', [-2.6, 1.14, z]))
    out.push(p(Sp(0.17, 8, 6), '#a8703a', [-1.5, 1.0, z]), p(Sp(0.12, 8, 6), '#a8703a', [-1.5, 1.25, z]), ...[-1, 1].map((s) => p(Sp(0.05, 6, 4), '#a8703a', [-1.5 + s * 0.09, 1.36, z])))
    out.push(p(B(0.5, 0.2, 0.18), '#2e5b45', [-0.3, 0.98, z]), p(B(0.18, 0.26, 0.18), '#2e5b45', [-0.08, 1.06, z]), p(Cy(0.04, 0.04, 0.12, 6), '#2a2a30', [-0.46, 1.12, z]), ...[-0.42, -0.25, -0.1].map((x) => p(Cy(0.06, 0.06, 0.2, 8), '#c8302a', [x, 0.88, z], alongZ)))
    out.push(p(B(0.06, 0.6, 0.06), C.wood, [0.55, 1.1, z]), p(Co(0.2, 0.3, 6), '#e8c547', [0.55, 1.5, z]))
    out.push(p(B(0.06, 0.3, 0.45), gold, [-hw + 0.3, 3.55, hd + 0.62]), p(Sp(0.1, 6, 4), gold, [-hw + 0.3, 3.35, hd + 0.75]))
  } else if (kind === 'tea') {
    out.push(p(Cy(0.28, 0.28, 0.2, 14), '#f6e8d8', [-2.4, 0.98, z]), p(Cy(0.2, 0.2, 0.18, 14), '#f6e8d8', [-2.4, 1.17, z]), p(Cy(0.12, 0.12, 0.16, 12), '#f6e8d8', [-2.4, 1.34, z]), p(Sp(0.05, 6, 4), '#c8302a', [-2.4, 1.46, z]))
    for (const x of [-1.4, -1.0, -0.6]) out.push(p(Sp(0.14, 8, 5), '#c8904a', [x, 0.98, z], [0, 0, 0], [1.3, 0.8, 0.9]))
    out.push(p(Cy(0.18, 0.14, 0.2, 12), '#f4f1ea', [0.0, 1.0, z]), p(Cy(0.03, 0.03, 0.16, 5), '#f4f1ea', [0.2, 1.06, z], [0, 0, 1.0]))
    out.push(p(Cy(0.2, 0.15, 0.26, 10), gold, [-hw + 0.3, 3.5, hd + 0.62]), p(Sp(0.08, 6, 4), gold, [-hw + 0.3, 3.7, hd + 0.62]))
  } else {
    for (const [x, y, w, c] of [
      [-2.6, 0.98, 0.42, '#c8a050'],
      [-2.0, 0.95, 0.36, '#c8302a'],
      [-2.3, 1.3, 0.3, '#2e5b45'],
      [-1.1, 0.98, 0.45, '#e8dcc0'],
      [-0.4, 0.95, 0.34, '#3a5a8a'],
    ] as const)
      out.push(p(B(w, w * 0.75, w * 0.8), c, [x, y, z]), p(B(w + 0.02, 0.04, 0.06), '#d8b048', [x, y + w * 0.375, z]))
    out.push(p(B(0.06, 0.4, 0.55), '#f4f1ea', [-hw + 0.3, 3.52, hd + 0.62]), p(B(0.07, 0.18, 0.25), '#c8302a', [-hw + 0.3, 3.52, hd + 0.62]))
  }
  return out
}

/** a cart (dray) for goods, its shafts toward +z for a horse in front (as SLEIGH is) */
const DRAY: Part[] = [
  p(B(1.5, 0.1, 2.4), '#8a6a48', [0, 0.85, -2.5]),
  ...[-1, 1].map((s) => p(B(0.06, 0.35, 2.4), '#6a4a32', [s * 0.75, 1.05, -2.5])),
  ...[-1, 1].map((z) => p(B(1.5, 0.35, 0.06), '#6a4a32', [0, 1.05, -2.5 + z * 1.2])),
  ...[-1, 1].map((s) => p(Cy(0.45, 0.45, 0.08, 12), '#5a4434', [s * 0.82, 0.45, -2.5], alongX)),
  ...[-1, 1].map((s) => p(Cy(0.1, 0.1, 0.1, 8), C.iron, [s * 0.86, 0.45, -2.5], alongX)),
  ...[-1, 1].map((s) => p(B(0.06, 0.06, 2.0), '#6a4a32', [s * 0.42, 0.95, -0.4], [0.12, 0, 0])),
  p(B(0.5, 0.4, 0.5), '#c8302a', [-0.3, 1.1, -3.0]),
  p(B(0.55, 0.45, 0.45), '#2f5a3a', [0.35, 1.13, -2.2]),
  p(Sp(0.32, 8, 6), '#c8b48a', [0.2, 1.15, -3.2], [0, 0, 0.3], [1.1, 0.75, 0.9]),
  p(B(0.4, 0.3, 0.4), '#e8dcc0', [-0.35, 1.45, -3.0]),
]

/** a wheelbarrow with its tray full of snow, wheel toward +z */
const BARROW: Part[] = [
  p(B(0.62, 0.3, 0.8), '#4e7286', [0, 0.56, 0.05]),
  p(B(0.5, 0.06, 0.68), '#3e5e70', [0, 0.4, 0.05]),
  p(Cy(0.2, 0.2, 0.07, 10), '#3a3a40', [0, 0.2, 0.55], alongX),
  ...[-1, 1].map((s) => p(B(0.045, 0.045, 1.4), C.wood, [s * 0.24, 0.46, -0.12], [-0.12, 0, 0])),
  ...[-1, 1].map((s) => p(B(0.045, 0.36, 0.045), C.wood, [s * 0.22, 0.2, -0.2])),
]

/** a picket gate leaf hinged at the origin, closing toward -x */
const GATE_LEAF: Part[] = [
  ...[0.15, 0.38, 0.61, 0.84].map((x) => p(B(0.09, 0.95, 0.035), '#f1ede4', [-x, 0.55, 0])),
  ...[0.3, 0.8].map((y) => p(B(0.98, 0.07, 0.035), '#e6e1d6', [-0.5, y, -0.035])),
  p(B(0.98, 0.07, 0.035), '#e6e1d6', [-0.5, 0.55, -0.035], [0, 0, 0.5]),
]

/** a bird table with a little pitched roof */
const BIRD_TABLE: Part[] = [
  p(Cy(0.045, 0.06, 1.4, 6), C.wood, [0, 0.7, 0]),
  p(B(0.56, 0.05, 0.56), C.wood, [0, 1.42, 0]),
  ...[-1, 1].map((s) => p(B(0.04, 0.3, 0.04), C.wood, [s * 0.24, 1.58, 0])),
  ...[-1, 1].map((s) => p(B(0.66, 0.035, 0.42), '#7a5a40', [0, 1.82, s * 0.172], [s * 0.6, 0, 0])),
]

/** the goods shed (front +z, foot at the origin): vertical boarding on a brick plinth, a gable roof, two big
 * sliding doors onto a raised loading dock with a canopy, a hand crane on the dock */
function goodsShedParts(): Part[] {
  const W = 16, D = 8, H = 5.2, hw = W / 2, hd = D / 2, pitch = 0.5, over = 0.45
  const wall = '#8a4a36', trim = '#efe6d2'
  const out: Part[] = [
    p(B(W, H, D), wall, [0, H / 2, 0]),
    p(B(W + 0.1, 0.8, D + 0.1), C.brickDark, [0, 0.4, 0]),
    ...gable(W, D, H - over * Math.tan(pitch), pitch, C.slate, over, 0.2),
    ...gableEnds(W, D, H - 0.1, pitch, wall),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.2, H, 0.2), trim, [sx * hw, H / 2, sz * hd]))),
  ]
  // vertical boards
  for (let x = -hw + 0.5; x < hw; x += 0.5) for (const sz of [-1, 1]) out.push(p(B(0.04, H - 0.9, 0.03), shade(wall, 0.82), [x, 0.8 + (H - 0.9) / 2, sz * (hd + 0.015)]))
  // the dock along the front with a canopy over it
  out.push(p(B(14, 1.1, 2.0), C.plat, [0, 0.55, hd + 1.0]), p(B(14.1, 0.1, 2.1), C.coping, [0, 1.12, hd + 1.0]))
  out.push(p(B(14.6, 0.12, 2.8), C.slateDark, [0, 4.1, hd + 1.3], [-0.12, 0, 0]))
  for (const x of [-6.8, -2.3, 2.3, 6.8]) out.push(p(B(0.12, 0.12, 2.4), C.green, [x, 3.95, hd + 1.15], [-0.12, 0, 0]), p(B(0.1, 0.9, 0.1), C.green, [x, 3.5, hd + 0.08], [0.7, 0, 0]))
  // two sliding doors, one open on a lit interior
  out.push(p(B(3.2, 3.2, 0.1), '#5a3a2a', [-3.5, 2.7, hd + 0.08]), ...[-1, 0, 1].map((k) => p(B(3.0, 0.08, 0.04), shade('#5a3a2a', 0.8), [-3.5, 2.7 + k * 1.0, hd + 0.14])), p(B(0.08, 3.2, 0.04), shade('#5a3a2a', 0.8), [-3.5, 2.7, hd + 0.14], [0, 0, 0.78]))
  out.push(g(B(2.8, 2.9, 0.02), '#ffcf8a', [3.4, 2.6, hd + 0.04], 1.3), p(B(3.2, 3.2, 0.1), '#5a3a2a', [6.3, 2.7, hd + 0.12]), p(B(3.6, 0.14, 0.14), C.iron, [4.8, 4.35, hd + 0.12]))
  // stacked goods glimpsed inside the open door
  out.push(p(B(0.8, 0.7, 0.6), '#a8703a', [2.6, 1.45, hd - 0.2]), p(B(0.6, 0.5, 0.5), '#c8302a', [2.7, 2.05, hd - 0.2]), p(B(0.9, 0.9, 0.6), '#7a5a40', [4.1, 1.55, hd - 0.3]))
  // windows along the back and the ends, a lamp over the doors
  for (const x of [-5.5, -1.8, 1.8, 5.5]) out.push(...place(windowParts(0.9, 0.7, { frame: trim, i: 1.2 }), x, 3.6, -hd, Math.PI))
  for (const s of [-1, 1]) out.push(...place(windowParts(0.9, 0.9, { frame: trim, i: 1.2 }), s * hw, 3.2, 0, (s * Math.PI) / 2))
  out.push(...place(WALL_LANTERN, 0, 3.7, hd))
  // the hand crane on the dock: a post, a jib, a hook
  const cx = -6.2, cz = hd + 1.0
  out.push(p(Cy(0.14, 0.18, 3.0, 8), C.iron, [cx, 1.1 + 1.5, cz]), p(B(0.12, 0.12, 2.6), C.iron, [cx, 3.3, cz + 1.0], [-0.35, 0, 0]), p(B(0.1, 0.1, 2.2), C.iron, [cx, 2.4, cz + 0.8], [0.55, 0, 0]))
  out.push(p(Cy(0.012, 0.012, 1.4, 4), '#2a2a30', [cx, 3.0, cz + 2.15]), p(new THREE.TorusGeometry(0.1, 0.025, 4, 8, Math.PI * 1.4), C.iron, [cx, 2.25, cz + 2.15], [0, Math.PI / 2, 0]), p(Cy(0.28, 0.28, 0.3, 10), C.iron, [cx + 0.25, 1.7, cz], alongX))
  return out
}

/** the stationmaster's house (front +z, foot at the origin): brick, two storeys, a porch with a gable,
 * bay window, chimneys on both ends */
function houseParts(): Part[] {
  const W = 8.2, D = 7.0, H = 5.6, hw = W / 2, hd = D / 2, pitch = 0.74, over = 0.38
  const y0 = H - over * Math.tan(pitch), ridge = y0 + (hd + over) * Math.tan(pitch)
  const out: Part[] = [
    p(B(W, H, D), C.brick, [0, H / 2, 0]),
    p(B(W + 0.12, 0.4, D + 0.12), C.brickDark, [0, 0.2, 0]),
    p(B(W + 0.08, 0.14, D + 0.08), C.stone, [0, 2.85, 0]),
    ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [0.5, 1.5, 2.5, 3.5, 4.5].map((y) => p(B(0.32, 0.28, 0.32), C.stone, [sx * (hw - 0.1), y, sz * (hd - 0.1)])))),
    ...gable(W, D, y0, pitch, C.slate, over, 0.2),
    ...gableEnds(W, D, H - 0.1, pitch, C.brick),
    p(B(W + 0.8, 0.12, 0.22), C.slateDark, [0, ridge + 0.1, 0]),
  ]
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.4)
    out.push(p(B(0.8, 3.2, 0.7), C.brickDark, [x, ridge - 0.5, 0]), p(B(0.94, 0.14, 0.84), C.stone, [x, ridge + 1.15, 0]))
    for (const dx of [-0.18, 0.18]) out.push(p(Cy(0.1, 0.12, 0.4, 8), '#a8603a', [x + dx, ridge + 1.42, 0]))
  }
  // porch with columns and a little gable, the front door, a fanlight
  out.push(...place(doorParts(1.05, 2.15, C.green, { fan: true }), 0, 0, hd), ...place(WREATH_PARTS, 0, 1.7, hd + 0.11))
  out.push(p(B(2.0, 0.14, 1.3), C.stone, [0, 0.07, hd + 0.65]), ...[-0.8, 0.8].map((x) => p(Cy(0.08, 0.08, 2.6, 8), C.cream, [x, 1.3, hd + 1.15])))
  out.push(...place(gable(2.0, 1.4, 2.65, 0.6, C.slateDark, 0.15, 0.12), 0, 0, hd + 0.65, Math.PI / 2).map((q) => ({ ...q })))
  // bay window on one side, windows elsewhere
  out.push(p(B(2.1, 2.1, 0.6), C.brick, [-2.4, 1.4, hd + 0.3]), g(B(1.7, 1.3, 0.02), C.warm, [-2.4, 1.5, hd + 0.61], 1.8), ...[-0.42, 0.42].map((dx) => p(B(0.06, 1.3, 0.03), C.bar, [-2.4 + dx, 1.5, hd + 0.63])), p(B(2.3, 0.1, 0.8), C.slateDark, [-2.4, 2.58, hd + 0.36], [0.32, 0, 0]))
  out.push(...place(windowParts(0.8, 1.05), 2.4, 1.5, hd), ...place(windowParts(0.8, 1.05), -2.4, 4.3, hd), ...place(windowParts(0.8, 1.05), 0, 4.3, hd), ...place(windowParts(0.8, 1.05), 2.4, 4.3, hd))
  for (const s of [-1, 1]) out.push(...place(windowParts(0.8, 1.05), s * hw, 1.5, 0.9, (s * Math.PI) / 2), ...place(windowParts(0.8, 1.05), s * hw, 4.3, -0.9, (s * Math.PI) / 2), ...place(windowParts(0.5, 0.5, { sill: false }), s * hw, 6.6, 0, (s * Math.PI) / 2))
  out.push(...place(windowParts(0.8, 1.05), -1.8, 1.5, -hd, Math.PI), ...place(windowParts(0.8, 1.05), 1.8, 4.3, -hd, Math.PI), ...place(windowParts(0.8, 1.05), -1.8, 4.3, -hd, Math.PI), ...place(doorParts(0.95, 2.0, C.green), 1.8, 0, -hd, Math.PI))
  out.push(...place(WALL_LANTERN, 1.0, 2.3, hd))
  return out
}

/** the platelayers' hut (front +z): brick, a slate roof, a stove chimney, a door and a window, tools */
const PLATELAYERS_HUT: Part[] = [
  p(B(3.2, 2.4, 2.4), C.brick, [0, 1.2, 0]),
  p(B(3.3, 0.3, 2.5), C.brickDark, [0, 0.15, 0]),
  ...gable(3.2, 2.4, 2.32, 0.6, C.slate, 0.25, 0.14),
  ...gableEnds(3.2, 2.4, 2.38, 0.6, C.brick),
  p(B(0.45, 1.4, 0.45), C.brickDark, [1.0, 3.2, -0.6]),
  p(Cy(0.09, 0.11, 0.3, 8), '#a8603a', [1.0, 4.0, -0.6]),
  ...place(doorParts(0.8, 1.9, C.green), -0.7, 0, 1.2),
  ...place(windowParts(0.6, 0.6, { i: 1.4 }), 0.8, 1.45, 1.2),
  ...place(WALL_LANTERN, -0.1, 2.05, 1.2),
  // shovels and a pick against the wall
  ...[1.35, 1.5].map((x) => p(B(0.04, 1.3, 0.04), C.wood, [x, 0.7, 1.28], [0.12, 0, 0.08])),
  p(B(0.18, 0.26, 0.02), C.iron, [1.4, 0.15, 1.33]),
  p(B(0.04, 1.0, 0.04), C.wood, [-1.4, 0.55, 1.3], [0.1, 0, -0.1]),
  p(B(0.5, 0.05, 0.06), C.iron, [-1.42, 1.05, 1.31], [0, 0, 0.2]),
]

/** a snow person: 0 a gentleman in a top hat and scarf, 1 a lady in a bonnet, 2 a child in a bobble hat */
function snowPerson(kind: number): Part[] {
  const out: Part[] = [p(Sp(0.5, 10, 8), '#f6f8fd', [0, 0.42, 0]), p(Sp(0.36, 10, 8), '#f6f8fd', [0, 1.05, 0]), p(Sp(0.26, 10, 8), '#f6f8fd', [0, 1.52, 0])]
  out.push(p(Co(0.05, 0.22, 6), '#e8802a', [0, 1.52, 0.33], [Math.PI / 2, 0, 0]), ...[-1, 1].map((s) => p(Sp(0.035, 5, 4), '#232229', [s * 0.09, 1.6, 0.22])))
  out.push(...[0.95, 1.1].map((y) => p(Sp(0.04, 5, 4), '#232229', [0, y, 0.35])))
  const scarf = ['#c8302a', '#2e5b45', '#3a5a8a'][kind]
  out.push(p(new THREE.TorusGeometry(0.24, 0.07, 5, 12), scarf, [0, 1.3, 0], [Math.PI / 2, 0, 0]), p(B(0.12, 0.34, 0.05), scarf, [0.14, 1.12, 0.22], [0, 0, 0.2]))
  if (kind === 0) out.push(p(Cy(0.3, 0.3, 0.03, 12), '#232229', [0, 1.74, 0]), p(Cy(0.19, 0.2, 0.34, 12), '#232229', [0, 1.92, 0]), p(Cy(0.205, 0.205, 0.05, 12), '#c8302a', [0, 1.8, 0]))
  else if (kind === 1) out.push(p(Dome(0.27, 10, 5), '#6e2430', [0, 1.6, -0.03], [-0.3, 0, 0]), p(B(0.5, 0.05, 0.05), '#e8c547', [0, 1.62, 0.12]))
  else out.push(p(Dome(0.25, 10, 5), '#3a5a8a', [0, 1.62, 0]), p(Sp(0.08, 6, 5), '#f2efe8', [0, 1.9, 0]))
  for (const s of [-1, 1]) out.push(p(Cy(0.02, 0.025, 0.55, 4), '#5a4434', [s * 0.42, 1.12, 0], [0, 0, s * 1.0]))
  return out
}

/** a small fir in a wooden tub, dressed with lights (`s` scales it; about 2.4 m tall at 1) */
function miniTree(s: number): Part[] {
  const out: Part[] = [p(B(0.8, 0.55, 0.8), '#7a3a2a', [0, 0.27, 0]), p(B(0.86, 0.07, 0.86), '#c8a050', [0, 0.52, 0])]
  const tiers: [number, number, number][] = [
    [0.75, 0.9, 0.55],
    [0.58, 0.8, 1.05],
    [0.4, 0.7, 1.5],
  ]
  tiers.forEach(([r, h, y], i) => out.push(p(Co(r, h, 8), i % 2 ? '#2a5238' : '#24492f', [0, y + h / 2, 0], [0, i * 0.4, 0])))
  out.push(g(Ic(0.12, 0), '#ffe080', [0, 2.28, 0], 3.4))
  const L = ['#ffd060', '#ff5a48', '#70c8ff', '#fff4e0']
  for (let i = 0; i < 12; i++) {
    const t = i / 12, y = 2.0 - t * 1.3, a = t * Math.PI * 5
    const r = 0.18 + t * 0.55
    out.push(g(Sp(0.045, 5, 4), L[i % 4], [Math.cos(a) * r, y, Math.sin(a) * r], 3))
  }
  return place(out, 0, 0, 0, 0, s)
}

/** the forecourt's big Christmas tree: about 9.5 m with a star, fairy lights, baubles and presents */
function bigTree(): Part[] {
  const out: Part[] = [p(Cy(0.95, 1.05, 0.7, 12), '#7a3a2a', [0, 0.35, 0]), p(Cy(1.0, 1.0, 0.08, 12), '#c8a050', [0, 0.7, 0]), p(Cy(0.22, 0.3, 1.6, 7), '#5a4434', [0, 1.4, 0])]
  const tiers: [number, number, number][] = [
    [2.9, 2.4, 1.3],
    [2.45, 2.2, 2.6],
    [2.0, 2.0, 3.8],
    [1.55, 1.8, 4.9],
    [1.1, 1.6, 5.9],
    [0.65, 1.4, 6.9],
  ]
  tiers.forEach(([r, h, y], i) => out.push(p(Co(r, h, 11), i % 2 ? '#2a5238' : '#22472e', [0, y + h / 2, 0], [0, i * 0.3, 0])))
  const rAt = (y: number) => Math.max(0, ...tiers.map(([r, h, y0]) => (y >= y0 && y <= y0 + h ? r * (1 - (y - y0) / h) : 0)))
  out.push(g(Ic(0.45, 0), '#ffe080', [0, 8.6, 0], 3.8), g(Ic(0.28, 0), '#fff4c0', [0, 8.6, 0.12], 4.2, [0.5, 0.5, 0]))
  const LIGHTS = ['#ffd060', '#ff5a48', '#70c8ff', '#fff4e0', '#80ff90']
  for (let i = 0; i < 64; i++) {
    const t = i / 64, y = 8.1 - t * 6.6, a = t * Math.PI * 13
    const r = rAt(y) * 0.95 + 0.05
    out.push(g(Sp(0.08, 5, 4), LIGHTS[i % 5], [Math.cos(a) * r, y, Math.sin(a) * r], 3.2))
  }
  const rand = rng(77)
  for (let i = 0; i < 34; i++) {
    const y = 1.8 + rand() * 6.0, a = rand() * Math.PI * 2, r = rAt(y) * 0.88
    out.push(p(Sp(0.17, 8, 6), ['#c8a040', '#b0202a', '#d8d8e8', '#3a5a9a'][i % 4], [Math.cos(a) * r, y, Math.sin(a) * r]))
  }
  // a gold tinsel spiral
  for (let i = 0; i < 70; i++) {
    const t = i / 70, y = 7.6 - t * 5.8, a = t * Math.PI * 6 + 1.3, r = rAt(y) * 0.97 + 0.04
    out.push(p(B(0.22, 0.06, 0.06), '#e0b840', [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, 0.3]))
  }
  // presents round the tub
  const gifts: [number, number, number, string, string][] = [
    [1.5, 0.4, 0.55, '#c8302a', '#e8c547'],
    [-1.3, 0.9, 0.45, '#2f5a3a', '#e8dcc0'],
    [0.4, -1.5, 0.6, '#3a5a9a', '#e8c547'],
    [-1.0, -1.1, 0.4, '#e8dcc0', '#c8302a'],
    [1.25, -0.95, 0.35, '#c8a040', '#2f5a3a'],
  ]
  for (const [x, z, s, c, r] of gifts) out.push(p(B(s, s * 0.8, s), c, [x, s * 0.4, z], [0, x, 0]), p(B(s + 0.02, s * 0.82, 0.08), r, [x, s * 0.4, z], [0, x, 0]), p(B(0.08, s * 0.82, s + 0.02), r, [x, s * 0.4, z], [0, x, 0]))
  return out
}

/** a brown horse in a red blanket and harness (faces +z; its rump at z -0.9) */
const HORSE: Part[] = (() => {
  const brown = '#6b4a32', dark = '#3e2a1e'
  const out: Part[] = [
    p(Sp(0.5, 10, 8), brown, [0, 1.38, 0.2], [0, 0, 0], [0.62, 0.66, 1.3]),
    p(Sp(0.4, 8, 6), brown, [0, 1.45, 0.75], [0, 0, 0], [0.7, 0.85, 0.8]),
    p(Sp(0.42, 8, 6), brown, [0, 1.42, -0.4], [0, 0, 0], [0.72, 0.8, 0.8]),
    p(Cy(0.16, 0.25, 0.95, 8), brown, [0, 1.95, 1.05], [0.62, 0, 0]),
    p(B(0.24, 0.28, 0.62), brown, [0, 2.18, 1.5], [1.05, 0, 0]),
    p(B(0.2, 0.2, 0.24), '#4e3424', [0, 1.95, 1.72], [1.05, 0, 0]),
    ...[-1, 1].map((s) => p(Co(0.05, 0.16, 4), brown, [s * 0.08, 2.5, 1.3], [-0.2, 0, -s * 0.2])),
    p(B(0.06, 0.55, 0.62), dark, [0, 2.1, 1.0], [0.62, 0, 0]),
    p(Cy(0.05, 0.11, 0.85, 6), dark, [0, 1.15, -0.85], [-0.35, 0, 0]),
    // blanket with a gold trim, collar with bells
    p(B(0.74, 0.5, 1.0), '#b8322a', [0, 1.6, 0.05]),
    p(B(0.76, 0.06, 1.02), '#e8c547', [0, 1.37, 0.05]),
    p(new THREE.TorusGeometry(0.3, 0.07, 5, 10), dark, [0, 1.75, 0.92], [0.6, 0, 0]),
    ...[-0.2, 0, 0.2].map((x) => p(Sp(0.05, 5, 4), C.brass, [x, 1.55, 1.05])),
  ]
  for (const [x, z] of [
    [-0.17, 0.62],
    [0.17, 0.62],
    [-0.17, -0.42],
    [0.17, -0.42],
  ] as const) {
    out.push(p(Cy(0.085, 0.065, 1.05, 6), brown, [x, 0.6, z]), p(Cy(0.08, 0.09, 0.1, 6), '#e8e0d0', [x, 0.12, z]), p(Cy(0.09, 0.09, 0.06, 6), dark, [x, 0.03, z]))
  }
  // reins and shafts back to the sleigh
  for (const s of [-1, 1]) out.push(p(Cy(0.03, 0.03, 2.6, 4), '#5a4434', [s * 0.42, 1.0, -0.6], [Math.PI / 2 - 0.12, 0, 0]))
  return out
})()

/** a red sleigh with gold trim, a tartan rug and a pile of parcels (faces +z, behind the horse) */
const SLEIGH: Part[] = (() => {
  const red = '#b3203a', gold = '#d8b040'
  const out: Part[] = []
  for (const s of [-1, 1]) {
    out.push(p(B(0.06, 0.08, 2.4), gold, [s * 0.55, 0.06, -2.4]), p(new THREE.TorusGeometry(0.3, 0.04, 4, 10, Math.PI), gold, [s * 0.55, 0.36, -1.2], [0, Math.PI / 2, 0]))
    for (const z of [-3.1, -2.4, -1.7]) out.push(p(B(0.05, 0.4, 0.05), gold, [s * 0.55, 0.26, z]))
  }
  out.push(p(B(1.3, 0.55, 2.0), red, [0, 0.72, -2.45]), p(B(1.34, 0.06, 2.04), gold, [0, 1.0, -2.45]), p(B(1.3, 0.75, 0.25), red, [0, 1.35, -3.35], [-0.2, 0, 0]))
  out.push(p(B(1.1, 0.12, 0.7), '#2f5a3a', [0, 1.06, -2.9]), p(B(1.0, 0.12, 0.6), '#c8302a', [0, 1.14, -2.85]))
  out.push(p(B(0.5, 0.4, 0.5), '#2f5a3a', [-0.25, 1.2, -2.0], [0, 0.3, 0]), p(B(0.4, 0.35, 0.4), '#e8dcc0', [0.3, 1.18, -1.9], [0, -0.2, 0]), p(B(0.3, 0.3, 0.3), '#c8302a', [0, 1.5, -2.0], [0, 0.6, 0]))
  out.push(p(B(0.52, 0.04, 0.08), '#e8c547', [-0.25, 1.41, -2.0], [0, 0.3, 0]), p(B(0.06, 0.04, 0.42), '#c8302a', [0.3, 1.36, -1.9], [0, -0.2, 0]))
  out.push(g(B(0.12, 0.16, 0.12), C.lamp, [0.7, 1.25, -1.5], 2.6), p(B(0.14, 0.04, 0.14), C.iron, [0.7, 1.35, -1.5]))
  return out
})()

/** a red telephone kiosk with glowing panes (door toward +z) */
const PHONE_BOX: Part[] = (() => {
  const red = '#c42a26'
  const out: Part[] = [p(B(0.95, 0.12, 0.95), '#6a6a70', [0, 0.06, 0]), p(B(0.9, 2.3, 0.9), red, [0, 1.27, 0]), p(B(1.0, 0.18, 1.0), red, [0, 2.5, 0]), p(Dome(0.5, 10, 4), red, [0, 2.58, 0], [0, 0, 0], [1, 0.4, 1])]
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2
    out.push(
      ...place(
        [
          g(B(0.6, 1.5, 0.02), '#fff0c8', [0, 1.3, 0.455], 1.3),
          ...[-0.15, 0.15].map((x) => p(B(0.035, 1.5, 0.03), red, [x, 1.3, 0.47])),
          ...[0.85, 1.15, 1.45, 1.75].map((y) => p(B(0.6, 0.035, 0.03), red, [0, y, 0.47])),
          p(B(0.6, 0.12, 0.03), '#f2efe8', [0, 2.28, 0.47]),
        ],
        0,
        0,
        0,
        a,
      ),
    )
  }
  return out
})()

/** a chestnut seller's stall: a green booth with a striped awning, a lit hatch and a glowing brazier (+z front) */
const STALL: Part[] = (() => {
  const out: Part[] = [p(B(2.0, 2.2, 1.5), C.green, [0, 1.1, -0.1]), p(B(2.1, 0.12, 1.6), C.cream, [0, 2.26, -0.1]), g(B(1.2, 0.7, 0.02), C.warm, [0, 1.35, 0.66], 1.6)]
  out.push(p(B(1.5, 0.08, 0.45), C.wood, [0, 0.98, 0.85]))
  for (let i = 0; i < 7; i++) out.push(p(B(0.3, 0.05, 1.0), i % 2 ? '#f4f1ea' : '#c8302a', [-0.9 + i * 0.3, 2.0, 1.0], [0.42, 0, 0]))
  out.push(p(B(1.4, 0.36, 0.05), '#c8302a', [0, 2.55, 0.6]), p(B(1.3, 0.05, 0.02), C.cream, [0, 2.55, 0.63]))
  // the brazier
  out.push(p(Cy(0.3, 0.24, 0.45, 10), '#2b2a2e', [0, 0.65, 1.0]), ...[0, 2.1, 4.2].map((a) => p(B(0.04, 0.5, 0.04), '#2b2a2e', [Math.cos(a) * 0.22, 0.25, 1.0 + Math.sin(a) * 0.22])), g(Sp(0.24, 8, 4), '#ff7a28', [0, 0.86, 1.0], 3.2, [0, 0, 0], [1, 0.35, 1]), p(Cy(0.34, 0.34, 0.03, 10), '#3a3a40', [0, 0.92, 1.0]))
  return out
})()

/** a water butt / barrel with iron hoops */
const BUTT: Part[] = [p(Cy(0.34, 0.31, 0.95, 10), '#7a5a40', [0, 0.475, 0]), ...[0.12, 0.48, 0.84].map((y) => p(Cy(0.355, 0.355, 0.06, 10), '#3a3a40', [0, y, 0]))]

/** a stack of split logs under a little lean-to roof (long side along x) */
const WOODPILE: Part[] = (() => {
  const out: Part[] = []
  for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - r; i++) out.push(p(Cy(0.13, 0.13, 0.9, 6), i % 2 ? '#7a5a44' : '#6b5040', [-0.8 + i * 0.27 + r * 0.13, 0.13 + r * 0.24, 0], alongZ))
  out.push(p(B(2.3, 0.06, 1.2), C.slateDark, [0, 1.25, 0], [0.15, 0, 0]), ...[-1.05, 1.05].map((x) => p(B(0.08, 1.25, 0.08), C.woodDark, [x, 0.62, -0.4])))
  return out
})()
