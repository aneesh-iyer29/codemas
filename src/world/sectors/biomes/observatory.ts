/**
 * Biome for the observatory sector (9 o'clock): the Starfall Highlands.
 *
 * A high, windswept moor that rises gently (≈ +6.5 m) from the clearing to the outer reaches, rolling in long
 * swells, with granite knolls that carry the tors. Purple heather shows through the snow in big soft patches,
 * granite greys the knoll tops, and the snow itself has a faint violet cast. Out on the plateau lies the
 * meteor crater (a raised rim, a scorched violet floor, dark ejecta rays), and nearer in a shallow sunken ring
 * holds the twelve-stone circle. The land around the observatory is held low so the POI reads from all sides.
 * Toward the Frozen Coast (8) the heather gives way to coastal granite and straw dune grass; toward Sugarplum
 * Hollow (10) it blushes pink. Up the backdrop slope (r 610–690) three raked-gravel shelves are levelled for the
 * second, smaller dish array (`BACK_DISHES`), kept clear of pines; the shared rock scatter stays off the spoke
 * path (nothing within 9 m of the centre line short of the POI ring).
 *
 * The site constants (crater, circle, tower, knolls, pools, levelled pads) are exported so the sector's props
 * sit exactly on the features. Pure: imports only ./util, three's Color and lib/config.
 */
import { Color } from 'three'
import type * as THREE from 'three'
import { clockPos, POI_RING } from '../../../lib/config'
import { type Biome, edgeHill, fbm, noise, ridged, smoothstep, snow } from './util'

const RAD = Math.PI / 180
const A0 = Math.PI * 1.5 // the 9 o'clock centre line

/** World [x, z] at radius r, `offDeg` degrees clockwise (toward 10 o'clock) from the centre line. */
export function obsXZ(r: number, offDeg: number): [number, number] {
  const a = A0 + offDeg * RAD
  return [Math.sin(a) * r, -Math.cos(a) * r]
}

export type Site = { x: number; z: number; r: number; off: number }
const site = (r: number, off: number): Site => {
  const [x, z] = obsXZ(r, off)
  return { x, z, r, off }
}

const [POI_X, POI_Z] = clockPos(9, POI_RING)
export const POI_SITE: Site = { x: POI_X, z: POI_Z, r: POI_RING, off: 0 }

/** The meteor crater: floor −depth below the moor inside floorR, rising to +rim at rimR, back to 0 at outR. */
export const CRATER = { ...site(456, -7), floorR: 7, rimR: 31, outR: 52, depth: 3, rim: 4 }
/** The twelve-stone circle in its shallow sunken ring (25 m in from the ring line's centreline, about 8 m clear of it). */
export const CIRCLE = { ...site(255, 8.5), ringR: 13 }
/** The astronomer's tower ruin, on a low knoll. */
export const TOWER = site(400, 11)
/** The roped-off meteorite fragment in its own little crater. */
export const METEOR = site(448, 5)
/** The radio dish array: [r, off°, size] (size 1 = the huge ~25 m dish). */
export const DISH_SITES: [number, number, number][] = [
  [240, -10, 1],
  [205, -11.6, 0.5],
  [270, -12.4, 0.55],
  [214, -5.4, 0.36],
]
export const DISHES = DISH_SITES.map(([r, off, s]) => ({ ...site(r, off), s }))
/**
 * The second, smaller dish array high on the backdrop slope (r 640–720), each on its own levelled shelf cut
 * into the hill: [r, off°, bowl radius m]. The last entry is its little relay hut (radius 0 = no dish).
 */
export const BACK_DISH_SITES: [number, number, number][] = [
  [634, -7.4, 3.4],
  [648, -4.4, 2.8],
  [664, -8.8, 2.6],
  [650, -6.6, 0],
]
export const BACK_DISHES = BACK_DISH_SITES.map(([r, off, R]) => ({ ...site(r, off), R }))
export const HUT = site(224, -7.6)
export const WEATHER = site(300, -12)
export const CAMP = site(380, -11)
export const LENS = site(432, 3.6)
export const HUTS_ROW = [site(296, 12.4), site(311, 12.7), site(326, 12.9)]
export const ARMILLARY = site(158, 3.7)
/** The equipment yard in front of the dish hut, and the sheepfold out on the open moor right of the path. */
export const YARD = site(201, -9.0)
export const FOLD = { ...site(205, 3.6), rad: 6.5 }

/** Knolls under the tors: [r, off°, height m, radius m, flat-top radius m (default 15% of the radius)]. */
export const KNOLL_SITES: [number, number, number, number, number?][] = [
  [128, 10.5, 2.6, 12],
  [150, -9.5, 3.0, 13],
  [214, 12.8, 4.2, 14],
  [176, -5.6, 1.6, 10],
  [236, 12.8, 3.2, 12],
  [430, 7.2, 3.6, 14],
  [500, 9.5, 5.2, 18],
  [474, 13.2, 4.4, 15],
  [528, 2.5, 4.4, 16],
  [522, -12.5, 5.6, 18],
  [548, 12.2, 4.0, 15],
  [404, -13.6, 2.6, 12],
  [TOWER.r, TOWER.off, 3.2, 20, 9],
]
export const KNOLLS = KNOLL_SITES.map(([r, off, h, rad, flat]) => ({ ...site(r, off), h, rad, r2: rad * rad, flat: flat ?? rad * 0.15 }))

/** Frozen moorland pools (lochans): [r, off°, radius m]; each sits in a shallow basin 1 m deep. */
export const POOL_SITES: [number, number, number][] = [
  [178, 6.6, 7],
  [352, 13.4, 6],
  [492, -1.2, 8],
  [140, -12.4, 5],
]
export const POOLS = POOL_SITES.map(([r, off, rad]) => ({ ...site(r, off), rad }))
export const POOL_DEPTH = 1.0

/** Places held level (the rolling swell is faded out): [x, z, inner, outer]. */
const LEVELS: [number, number, number, number][] = [
  ...DISHES.map((d): [number, number, number, number] => [d.x, d.z, 6 + 9 * d.s, 16 + 14 * d.s]),
  [HUT.x, HUT.z, 7, 16],
  [WEATHER.x, WEATHER.z, 7, 16],
  [CAMP.x, CAMP.z, 9, 20],
  [LENS.x, LENS.z, 5, 12],
  [METEOR.x, METEOR.z, 8, 16],
  [CIRCLE.x, CIRCLE.z, 18, 30],
  [TOWER.x, TOWER.z, 7, 15],
  [ARMILLARY.x, ARMILLARY.z, 6, 13],
  [YARD.x, YARD.z, 7, 15],
  [FOLD.x, FOLD.z, FOLD.rad + 1.5, FOLD.rad + 9],
  ...HUTS_ROW.map((h): [number, number, number, number] => [h.x, h.z, 5, 11]),
  ...POOLS.map((p): [number, number, number, number] => [p.x, p.z, p.rad + 2, p.rad + 10]),
]

const ss = smoothstep

/** 0 on the levelled pads, 1 elsewhere. */
function levelMask(x: number, z: number) {
  let f = 1
  for (let i = 0; i < LEVELS.length; i++) {
    const l = LEVELS[i]
    const dx = x - l[0], dz = z - l[1]
    const d2 = dx * dx + dz * dz
    if (d2 < l[3] * l[3]) f *= ss(l[2], l[3], Math.sqrt(d2))
  }
  return f
}

/** The crater's relative profile at distance d from its centre. */
function craterProfile(d: number) {
  const c = CRATER
  if (d < c.rimR) return -c.depth + (c.depth + c.rim) * ss(c.floorR, c.rimR, d)
  return c.rim * ss(c.outR, c.rimR, d)
}

/** Ejecta mounds outside the rim (on the far side, away from the observatory): [x, z, height, radius]. */
export const EJECTA: [number, number, number, number][] = (
  [
    [519, -7.6, 1.9, 10],
    [509, -1.2, 1.5, 8],
    [476, 1.4, 1.3, 8],
    [502, -12.6, 1.7, 9],
  ] as [number, number, number, number][]
).map(([r, off, h, rad]) => {
  const [x, z] = obsXZ(r, off)
  return [x, z, h, rad]
})

export function craterDist(x: number, z: number) {
  return Math.hypot(x - CRATER.x, z - CRATER.z)
}

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** The heather the ground colour and the heather props share: 0 bare snow … 1 thick heather. */
export function heathMask(x: number, z: number) {
  const n1 = fbm(x * 0.021 + 11.3, z * 0.021 - 4.9, 3)
  const n2 = noise(x * 0.075 - 3.3, z * 0.075 + 8.1)
  return smoothstep(-0.07, 0.19, n1 + 0.22 * n2)
}

/** Bleached moor grass showing through the snow where the heather isn't (0 … 1); pass heathMask if you have it. */
export function grassMask(x: number, z: number, heath = heathMask(x, z)) {
  return smoothstep(-0.04, 0.24, fbm(x * 0.031 - 8.3, z * 0.031 + 2.6, 2)) * (1 - heath)
}

/**
 * The crater's ejecta rays (0 … 1): eleven of them, each with its own width and reach, wobbling and tapering
 * as they run out across the moor. 0 inside the rim.
 */
export function craterRay(x: number, z: number) {
  const c = CRATER
  const dc = craterDist(x, z)
  if (dc < c.rimR + 2 || dc > c.rimR + 120) return 0
  const u = (Math.atan2(x - c.x, z - c.z) / (Math.PI * 2) + 0.5) * 11
  const ri = Math.floor(u)
  const reach = c.rimR + 34 + 84 * hash(ri + 17)
  if (dc > reach) return 0
  const t = (dc - c.rimR) / (reach - c.rimR)
  const fr = u - ri - 0.5 + 0.16 * noise(dc * 0.035 + ri * 3.1, ri * 1.7)
  const w = (0.07 + 0.2 * hash(ri)) * (1 - 0.55 * t)
  return smoothstep(w, w * 0.25, Math.abs(fr)) * smoothstep(1, 0.55, t)
}

function heightAt(x: number, z: number, r: number, off: number) {
  // the plateau: rising gently from the clearing to the outer reaches
  let h = 6.5 * ss(120, 545, r)
  // craggy shoulders on the backdrop hills
  if (r > 560) h += ss(560, 700, r) * (5 * ridged(x * 0.012 + 4.1, z * 0.012 - 2.3, 3) - 1.5)

  const dc = craterDist(x, z)
  const lv = levelMask(x, z)
  // the long swells of the moor (faded on the pads, in the crater and alongside the spoke path)
  let swell = 1.4 * fbm(x * 0.0135 + 3.1, z * 0.0135 - 7.7, 3)
  swell *= lv
  if (dc < CRATER.outR + 12) swell *= ss(CRATER.rimR * 0.8, CRATER.outR + 12, dc)
  if (r < 340) swell *= ss(3, 14, Math.abs(r * Math.sin(off)))
  h += swell

  // granite knolls (the tors stand on them)
  for (let i = 0; i < KNOLLS.length; i++) {
    const k = KNOLLS[i]
    const dx = x - k.x, dz = z - k.z
    const d2 = dx * dx + dz * dz
    if (d2 < k.r2) h += k.h * ss(k.rad, k.flat, Math.sqrt(d2))
  }

  // the meteor crater and its ejecta
  if (dc < CRATER.outR) h += craterProfile(dc)
  if (dc < 85) {
    for (let i = 0; i < EJECTA.length; i++) {
      const e = EJECTA[i]
      const dx = x - e[0], dz = z - e[1]
      const d2 = dx * dx + dz * dz
      if (d2 < e[3] * e[3]) h += e[2] * ss(e[3], e[3] * 0.2, Math.sqrt(d2))
    }
  }
  // the meteorite's own little crater: a dimple with a lip
  const dm = Math.hypot(x - METEOR.x, z - METEOR.z)
  if (dm < 9) h += -0.7 * ss(4.5, 0.8, dm) + 0.35 * ss(9, 5.5, dm) * ss(2.5, 5, dm)

  // hold the land low around the observatory (|h| ≤ 4 m within 90 m of it)
  const dp = Math.hypot(x - POI_X, z - POI_Z)
  if (dp < 122) h *= ss(64, 122, dp)

  // the stone circle's shallow sunken ring with a low bank round it
  const ds = Math.hypot(x - CIRCLE.x, z - CIRCLE.z)
  if (ds < 24) h += -0.7 * ss(17.5, 10, ds) + 0.45 * ss(24, 20, ds) * ss(16, 19.5, ds)

  // frozen pools: shallow basins (the ice lies flat on top, see POOL_DEPTH)
  for (let i = 0; i < POOLS.length; i++) {
    const p = POOLS[i]
    const dx = x - p.x, dz = z - p.z
    const d2 = dx * dx + dz * dz
    const reach = p.rad + 6
    if (d2 < reach * reach) h -= POOL_DEPTH * ss(reach, p.rad * 0.6, Math.sqrt(d2))
  }
  // the backdrop dish array's shelves: level ground cut into the hill (cancelling the edge hill there)
  if (r > 610 && r < 690) {
    for (let i = 0; i < SHELVES.length; i++) {
      const s = SHELVES[i]
      const dx = x - s.x, dz = z - s.z
      const d2 = dx * dx + dz * dz
      if (d2 < s.out * s.out) h += ss(s.out, s.flat, Math.sqrt(d2)) * (s.T - edgeHill(x, z, r) - h)
    }
  }
  return h
}

/** Levelled shelves on the backdrop slope for the second dish array: flat inside `flat`, blended out by `out`. */
type Shelf = { x: number; z: number; flat: number; out: number; T: number }
const SHELVES: Shelf[] = []
for (const d of BACK_DISHES) {
  const flat = d.R ? d.R + 2.2 : 4.2
  // the shelf keeps the hill's own height at its centre
  SHELVES.push({ x: d.x, z: d.z, flat, out: flat + 7, T: heightAt(d.x, d.z, d.r, d.off * RAD) + edgeHill(d.x, d.z, d.r) })
}
/** True near the backdrop dish shelves (keeps the shared pines and the crags off them). */
export function onBackShelf(x: number, z: number, pad = 0) {
  for (const s of SHELVES) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.out + pad) ** 2) return true
  return false
}

// ---- colour --------------------------------------------------------------------------------------------------
const C = (hex: string) => new Color(hex)
const HEATHER = C('#7b5a8c')
const MAUVE = C('#a07ab0')
const HEATHER_DK = C('#5e4672')
const PINK = C('#cf8fbf')
const GRANITE = C('#7d7a85')
const GRANITE_LT = C('#a4a1ad')
const SCORCH = C('#433a66')
const INDIGO = C('#3b3a6b')
const RAY = C('#6a5a8e')
const DUNE = C('#c9b98c')
const COAST = C('#8f8e97')
const TRAMPLED = C('#d8d4e8')
const VIOLET_SNOW = C('#e9e6f6')
const TAWNY = C('#bfa47a')
const GRAVEL = C('#9c98a6')
const _h = new Color()

function colorAt(x: number, z: number, r: number, off: number, out: THREE.Color) {
  snow(x, z, out)
  // a faint violet cast over all the highland snow, deeper in the swells' hollows
  const hollow = 0.5 + 0.5 * noise(x * 0.018 - 1.7, z * 0.018 + 6.2)
  out.lerp(VIOLET_SNOW, 0.35 + 0.35 * hollow)

  // heather showing through the snow in big patches, flecked with lying snow
  const n2 = noise(x * 0.075 - 3.3, z * 0.075 + 8.1)
  const hm = heathMask(x, z)
  let heath = hm * (0.84 + 0.14 * noise(x * 0.12 + 2.2, z * 0.12 - 9.4))
  // the heather colour itself wanders between purple, mauve and a deep plum
  const hv = noise(x * 0.04 + 7.7, z * 0.04 - 1.1)
  _h.copy(HEATHER).lerp(hv > 0 ? MAUVE : HEATHER_DK, Math.abs(hv) * 0.9)
  // toward Sugarplum Hollow the heather blushes pink; toward the coast it gives way to granite and dune grass
  const toCandy = ss(0.12, 0.3, off)
  const toCoast = ss(-0.12, -0.3, off)
  if (toCandy > 0) _h.lerp(PINK, toCandy * 0.85)
  if (toCoast > 0) {
    _h.lerp(n2 > 0 ? DUNE : COAST, toCoast * 0.8)
    heath *= 1 - 0.25 * toCoast
  }
  // less heather on the backdrop hills (wind-scoured), but still banded
  if (r > 560) heath *= 0.55 + 0.45 * ss(0.1, 0.5, n2)
  // (colours lerp in linear space, so it takes a high factor for the purple to read against the snow)
  out.lerp(_h, heath * 0.97)
  // tawny moor grass between the heather patches (less of it toward the candy side and up on the backdrop)
  const grass = grassMask(x, z, hm) * (1 - 0.6 * toCandy) * (r > 560 ? 0.5 : 1)
  if (grass > 0) out.lerp(TAWNY, grass * (0.72 + 0.16 * n2))

  // granite on the knolls and tor tops
  for (let i = 0; i < KNOLLS.length; i++) {
    const k = KNOLLS[i]
    const dx = x - k.x, dz = z - k.z
    const d2 = dx * dx + dz * dz
    if (d2 < k.r2) out.lerp(n2 > 0.2 ? GRANITE_LT : GRANITE, 0.8 * ss(k.rad * 0.85, k.rad * 0.15, Math.sqrt(d2)))
  }
  // exposed granite on the craggy backdrop
  if (r > 590) out.lerp(GRANITE, 0.6 * ss(590, 700, r) * ss(0.35, 0.75, ridged(x * 0.012 + 4.1, z * 0.012 - 2.3, 2)))

  // the crater: a scorched violet floor, darker inner slopes, a granite rim, a scorched apron and the rays
  const dc = craterDist(x, z)
  if (dc < 160) {
    const c = CRATER
    if (dc < c.rimR + 4) {
      const floor = ss(c.rimR, c.floorR, dc)
      out.lerp(dc < c.floorR + 6 ? INDIGO : SCORCH, 0.52 + 0.4 * floor)
      if (dc > c.rimR - 7) out.lerp(GRANITE, 0.42 * ss(c.rimR - 7, c.rimR, dc))
    } else {
      const apron = 0.55 * ss(c.rimR + 24, c.rimR + 4, dc) * (0.75 + 0.25 * n2)
      out.lerp(RAY, Math.min(0.85, apron + 0.82 * craterRay(x, z)))
    }
  }
  // the meteorite's scorch
  const dm = Math.hypot(x - METEOR.x, z - METEOR.z)
  if (dm < 9) out.lerp(SCORCH, 0.8 * ss(9, 2, dm))

  // the stone circle: trampled snow inside, a darker ring under the stones, a heathery bank round it all
  const ds = Math.hypot(x - CIRCLE.x, z - CIRCLE.z)
  if (ds < 26) {
    out.lerp(TRAMPLED, 0.6 * ss(12, 6, ds))
    out.lerp(GRANITE, 0.5 * ss(4, 0, Math.abs(ds - CIRCLE.ringR)))
    out.lerp(HEATHER_DK, 0.6 * ss(3.4, 0.6, Math.abs(ds - 21.5)))
  }
  // the backdrop dish shelves: raked gravel
  if (r > 610 && r < 690) {
    for (let i = 0; i < SHELVES.length; i++) {
      const s = SHELVES[i]
      const d = Math.hypot(x - s.x, z - s.z)
      if (d < s.out) out.lerp(GRAVEL, 0.6 * ss(s.out - 1, s.flat - 1, d))
    }
  }
}

/** Where the shared pines/boulders must stay away (landmarks, crater bowl, pads, pools). */
function clearOf(x: number, z: number, extra: number) {
  if (craterDist(x, z) < CRATER.rimR + extra) return false
  if (Math.hypot(x - CIRCLE.x, z - CIRCLE.z) < 24 + extra) return false
  if (Math.hypot(x - TOWER.x, z - TOWER.z) < 12 + extra) return false
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < 16 + extra) return false
  if (Math.hypot(x - METEOR.x, z - METEOR.z) < 11 + extra) return false
  if (Math.hypot(x - LENS.x, z - LENS.z) < 8 + extra) return false
  if (Math.hypot(x - WEATHER.x, z - WEATHER.z) < 12 + extra) return false
  if (Math.hypot(x - HUT.x, z - HUT.z) < 10 + extra) return false
  if (Math.hypot(x - ARMILLARY.x, z - ARMILLARY.z) < 12 + extra) return false
  if (Math.hypot(x - YARD.x, z - YARD.z) < 9 + extra) return false
  if (Math.hypot(x - FOLD.x, z - FOLD.z) < FOLD.rad + 3 + extra) return false
  for (const d of DISHES) if (Math.hypot(x - d.x, z - d.z) < 8 + 12 * d.s + extra) return false
  for (const h of HUTS_ROW) if (Math.hypot(x - h.x, z - h.z) < 7 + extra) return false
  for (const p of POOLS) if (Math.hypot(x - p.x, z - p.z) < p.rad + 3 + extra) return false
  for (const k of KNOLLS) if (Math.hypot(x - k.x, z - k.z) < k.rad * 0.45) return false // the tors stand there
  return true
}

export const BIOME: Biome = {
  // ≈ 0.08 overall, but gathered into stands (noise) and thinned beside the spoke path so the moor stays open
  pines: (x, z, r, off) => {
    if (r > 560) return onBackShelf(x, z, 6) ? 0 : 0.06
    if (!clearOf(x, z, 8)) return 0
    const stand = ss(-0.12, 0.22, noise(x * 0.012 + 5.3, z * 0.012 - 2.1))
    return (0.015 + 0.15 * stand) * (0.35 + 0.65 * ss(12, 45, Math.abs(r * Math.sin(off))))
  },
  // granite boulders everywhere but on the walk in: the shared rocks only test the path at their centre and the
  // big ones are 6 m across, so keep them 9 m either side of the spoke line
  rocks: (x, z, r, off) => (r < 330 && Math.abs(r * Math.sin(off)) < 9 ? 0 : clearOf(x, z, 2) ? 0.7 : 0),
  pineTint: '#e4dcf0',
  height: heightAt,
  color: colorAt,
}
