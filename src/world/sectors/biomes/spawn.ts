/**
 * Biome for the spawn sector (6 o'clock): "Hollyberry Village", the cozy Christmas village around the spawn town.
 *
 * Gentle, welcoming ground: a near-flat Grand Avenue (the spawn→tree sightline), a little knoll under the chapel,
 * a hollow for the frozen duck pond, level pads for the inn, the workshop, the barn and the green, a sledding hill
 * beyond the village on the 5 o'clock side, rolling farm fields toward the hills and level shelves for the farms
 * up on the backdrop slopes. Warm white snow, a darker trodden ring round the village green, trampled snow in the
 * reindeer paddock, a patchwork of fields on the hills.
 *
 * The layout lives here (pure maths in the sector frame) so the sector's props follow the same features.
 * Sector frame: u = metres outward along the centre line (= world z), v = metres clockwise across it (= −world x),
 * so +v is the 7 o'clock (Hot Springs) side and −v the 5 o'clock (Rail Valley) side.
 * Pure: imports only ./util, three types and the spawn point from lib/config.
 */
import type * as THREE from 'three'
import { SPAWN } from '../../../lib/config'
import { type Biome, edgeHill, fbm, noise, smoothstep } from './util'

const DEG = Math.PI / 180

// ---------------------------------------------------------------------------------------------------------
// Frame

export const xOf = (_u: number, v: number) => -v
export const zOf = (u: number, _v: number) => u
/** [u, v] of a polar point (r, offset in degrees, + = clockwise) */
export const polarUV = (r: number, offDeg: number): [number, number] => [r * Math.cos(offDeg * DEG), r * Math.sin(offDeg * DEG)]

/** The spawn→tree sightline: within it (u < 336, |v| < 10 + 0.12 u) nothing may stand taller than 1 m. */
export const SIGHT_END = 336
export const sightHalf = (u: number) => 10 + 0.12 * u
export const inSightUV = (u: number, v: number, pad = 0) => u > -pad && u < SIGHT_END + pad && Math.abs(v) < sightHalf(u) + pad

/** The fenced spawn plaza (Spawn.tsx): centre and fence radius. */
export const PLAZA = { u: 324, v: 0, r: 34 }

type Site = { u: number; v: number }
const at = (r: number, offDeg: number): Site => {
  const [u, v] = polarUV(r, offDeg)
  return { u, v }
}

/** Landmark sites (u, v). */
export const SITE = {
  chapel: { u: 213, v: 47.5 },
  pond: { u: 256, v: 40 },
  inn: at(226, -12.2),
  market: { u: 318, v: -66 },
  shops: { u: 322, v: 66 },
  arch: { u: 368, v: 0 },
  green: { u: 404, v: 0 },
  workshop: at(381, -10.6),
  barn: at(452, 8.6),
  paddock: { u: 414, v: 47 },
  crossing: at(468, -13.4),
  bathhouse: at(392, 13.2),
}

/** The sledding hill: summit (u, v), height, run direction (unit, downhill toward the village), run/back/half lengths. */
export const HILL = { u: 464, v: -73.5, H: 12, du: -0.922, dv: 0.387, run: 72, back: 34, half: 32 }
/** Duck pond: water-line radius, basin depth; the floor is level out to the water line and climbs to the rim at POND_RIM. */
export const POND_R = 9.5
export const POND_DEPTH = 0.9
const POND_FLAT = POND_R, POND_RIM = 13.5
/** The skating rink: centre, ice radius, level ground out to `flat`, back to the snow by `blend`, ground level `y`. */
export const RINK = { u: 233, v: 21, r: 7.2, flat: 9.8, blend: 14, y: -0.15 }

/**
 * The soft drifts groundHeight (shape.ts) lays over every biome, copied here so the ice floors can cancel them
 * and be truly level (if shape.ts changes them, the layout still lays the ice above the ground it finds).
 */
const drift = (x: number, z: number) =>
  0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)

const bump = (a: number) => (a >= 1 ? 0 : (1 - a * a) * (1 - a * a))

/** Height of the sledding hill at (u, v), and s = metres down the run from the summit (for colour/props). */
export function hillAt(u: number, v: number) {
  const ru = u - HILL.u, rv = v - HILL.v
  const s = ru * HILL.du + rv * HILL.dv
  const t = -ru * HILL.dv + rv * HILL.du
  const a = s >= 0 ? s / HILL.run : -s / HILL.back
  const b = Math.abs(t) / HILL.half
  if (a >= 1 || b >= 1) return 0
  return HILL.H * bump(a) * bump(b)
}
/** (u, v) of a point `s` m down the run from the summit and `t` m to its side. */
export const hillUV = (s: number, t = 0): [number, number] => [HILL.u + HILL.du * s - HILL.dv * t, HILL.v + HILL.dv * s + HILL.du * t]

/** Farms on the backdrop slopes: each sits on a level shelf cut into the hill. */
export const FARMS: Site[] = [at(612, -11.5), at(640, 6.5), at(676, -4), at(705, 11), at(728, -10.5), at(772, 1.5), at(618, 12.5), at(800, -7)]
/** The distant church on a backdrop hilltop. */
export const CHURCH = at(744, 5.2)
const SHELVES = [...FARMS, CHURCH].map((f) => {
  const x = -f.v, z = f.u
  return { u: f.u, v: f.v, top: edgeHill(x, z) }
})

/** The tree farm on the backdrop: blocks of rows of decorated firs (u0..u1, v0..v1). */
export const TREE_FARM: { u0: number; u1: number; v0: number; v1: number }[] = [
  { u0: 575, u1: 615, v0: -60, v1: -25 },
  { u0: 585, u1: 630, v0: 22, v1: 60 },
  { u0: 650, u1: 690, v0: -95, v1: -55 },
]
/** The sleigh track winding up the backdrop slope (u, v). */
export const SLEIGH_TRACK: [number, number][] = [
  [548, -6], [572, -12], [598, -4], [622, 10], [642, 22], [660, 16], [676, 2], [694, -8], [716, -6], [738, 3], [744, 5],
]

/**
 * The fields round the village's outskirts (u0..u1 × v0..v1), hedged or walled by the sector, each with its look:
 * 0 smooth cream snow, 1 pale-gold stubble showing through in rows, 2 blue-shadowed furrows, 3 the fir plantation.
 */
export const FIELDS: { u0: number; u1: number; v0: number; v1: number; kind: 0 | 1 | 2 | 3 }[] = [
  { u0: 480, u1: 514, v0: -47, v1: -21, kind: 1 },
  { u0: 518, u1: 546, v0: -50, v1: -20, kind: 2 },
  { u0: 492, u1: 520, v0: 20, v1: 46, kind: 2 },
  { u0: 526, u1: 547, v0: 32, v1: 52, kind: 0 },
  { u0: 484, u1: 518, v0: 93, v1: 114, kind: 3 },
  { u0: 526, u1: 540, v0: 72, v1: 98, kind: 1 },
  { u0: 515, u1: 537, v0: -121, v1: -98, kind: 0 },
]
/** The farms round the outskirts (the middle of each farmyard). */
export const HAMLETS = {
  topFields: { u: 528, v: 4 },
  orchard: { u: 510, v: 60 },
  woodcutter: { u: 462, v: 92 },
  hillside: { u: 520, v: -68 },
  crossing: { u: 404, v: -86 },
}

// ---------------------------------------------------------------------------------------------------------
// Level pads: [u, v, flat radius, blend radius]

const PADS: [number, number, number, number][] = [
  [SITE.inn.u, SITE.inn.v, 11, 19],
  [SITE.green.u, SITE.green.v, 22, 34],
  [SITE.arch.u, SITE.arch.v, 8, 14],
  [SITE.workshop.u, SITE.workshop.v, 14, 24],
  [SITE.barn.u, SITE.barn.v, 17, 28],
  [SITE.paddock.u, SITE.paddock.v, 17, 27],
  [SITE.market.u, SITE.market.v, 18, 28],
  [SITE.shops.u, SITE.shops.v, 18, 28],
  [SITE.bathhouse.u, SITE.bathhouse.v, 6, 12],
  [SITE.crossing.u, SITE.crossing.v, 8, 14],
]

const CH = SITE.chapel, PO = SITE.pond

function height(x: number, z: number, r: number) {
  const u = z, v = -x
  const av = v < 0 ? -v : v
  // soft rolling snow; the Grand Avenue stays nearly level, the outer fields roll more
  let amp = 0.6
  if (u < 345) amp *= 0.3 + 0.7 * smoothstep(sightHalf(u) - 6, sightHalf(u) + 10, av)
  if (u > 420) amp += 1.1 * smoothstep(420, 530, u)
  let h = amp * fbm(x * 0.016 + 4.1, z * 0.016 - 2.3, 2)

  for (const p of PADS) {
    const du = u - p[0], dv = v - p[1]
    const d2 = du * du + dv * dv
    if (d2 < p[3] * p[3]) h -= h * (1 - smoothstep(p[2], p[3], Math.sqrt(d2)))
  }

  // the chapel's knoll: a level top a metre up
  const dcu = u - CH.u, dcv = v - CH.v
  const dc2 = dcu * dcu + dcv * dcv
  if (dc2 < 625) h += (1.1 - h) * (1 - smoothstep(12, 24, Math.sqrt(dc2)))

  // the duck pond's hollow, its floor dead level out to the water line (the ice is a level disc laid on it). The
  // spawn town's flattening (shape.ts: heights × smoothstep(48, 72, distance to the town) within 72 m of it) reaches
  // the pond's town side: it is divided out here so the floor stays level there too
  const dpu = u - PO.u, dpv = v - PO.v
  const dp2 = dpu * dpu + dpv * dpv
  if (dp2 < POND_RIM * POND_RIM) {
    const k = smoothstep(POND_FLAT, POND_RIM, Math.sqrt(dp2))
    const tx = x - SPAWN.x, tz = z - (SPAWN.z - 10)
    const t2 = tx * tx + tz * tz
    const town = t2 < 5184 ? Math.max(0.3, smoothstep(48, 72, Math.sqrt(t2))) : 1
    h = h * k - (1 - k) * (POND_DEPTH / town + drift(x, z))
  }
  // the skating rink: a dead-level floor a touch below the snow round it
  const dru = u - RINK.u, drv = v - RINK.v
  const dr2 = dru * dru + drv * drv
  if (dr2 < RINK.blend * RINK.blend) {
    const k = smoothstep(RINK.flat, RINK.blend, Math.sqrt(dr2))
    h = h * k + (1 - k) * (RINK.y - drift(x, z))
  }

  // the sledding hill
  if (u > 380 && v < -10) h += hillAt(u, v)

  // the backdrop: rolling farm hills, with level shelves for the farms and the church
  if (r > 540) {
    h += 6 * smoothstep(545, 650, r) * fbm(x * 0.0075 - 1.3, z * 0.0075 + 2.9, 2)
    for (const f of SHELVES) {
      const du = u - f.u, dv = v - f.v
      const d2 = du * du + dv * dv
      if (d2 < 729) {
        const w = 1 - smoothstep(16, 27, Math.sqrt(d2))
        h += w * (f.top - edgeHill(x, z, r) - h)
      }
    }
  }
  return h
}

// ---------------------------------------------------------------------------------------------------------
// Colour (linear RGB)

const lin = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  const f = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]
}
const COL = {
  warm: [0.955, 0.935, 0.895],
  cool: [0.86, 0.885, 0.965],
  avenue: [0.975, 0.965, 0.94],
  ring: lin('#d2d3c6'),
  trodden: lin('#ddd6ca'),
  paddock: lin('#cdbca4'),
  hill: [0.93, 0.95, 1.0],
  fieldA: [0.97, 0.955, 0.915],
  fieldB: [0.885, 0.9, 0.95],
  springs: lin('#eee4cf'),
  rail: lin('#e2e0dc'),
  stubble: lin('#e6d3a0'),
  furrow: lin('#bccae6'),
  plant: lin('#e2ded2'),
}
type RGB = number[]
const mix = (out: THREE.Color, c: RGB, t: number) => {
  if (t <= 0) return
  if (t > 1) t = 1
  out.r += (c[0] - out.r) * t
  out.g += (c[1] - out.g) * t
  out.b += (c[2] - out.b) * t
}
const GR = SITE.green, PD = SITE.paddock
const SQUARES = [SITE.market, SITE.shops]

function color(x: number, z: number, r: number, off: number, out: THREE.Color) {
  const u = z, v = -x
  const av = v < 0 ? -v : v
  // warm snow with broad cool hollows
  const n = noise(x * 0.021 + 7.7, z * 0.021 - 3.1)
  out.setRGB(COL.warm[0], COL.warm[1], COL.warm[2])
  mix(out, COL.cool, 0.32 + 0.3 * n)
  // the avenue: clean, bright snow
  if (u < 345) mix(out, COL.avenue, 0.7 * (1 - smoothstep(sightHalf(u) - 8, sightHalf(u) + 4, av)))
  // trodden snow round the spawn plaza and the market / shop squares
  const dsu = u - PLAZA.u
  const dspl = Math.sqrt(dsu * dsu + v * v)
  if (dspl < 62) mix(out, COL.trodden, 0.55 * (1 - smoothstep(38, 62, dspl)) * smoothstep(30, 38, dspl))
  for (const s of SQUARES) {
    const d = Math.hypot(u - s.u, v - s.v)
    if (d < 22) mix(out, COL.trodden, 0.5 * (1 - smoothstep(12, 22, d)))
  }
  // the village green: a darker trodden ring round it
  const dg = Math.hypot(u - GR.u, v - GR.v)
  if (dg < 30) mix(out, COL.ring, 0.75 * smoothstep(13, 17, dg) * (1 - smoothstep(21, 26, dg)))
  // the reindeer paddock: trampled snow
  const dpd = Math.hypot(u - PD.u, v - PD.v)
  if (dpd < 20) mix(out, COL.paddock, (0.5 + 0.2 * n) * (1 - smoothstep(10, 17, dpd)))
  // the sledding hill: crisp, blue-white
  if (u > 380 && v < -10) {
    const hh = hillAt(u, v)
    if (hh > 0.3) mix(out, COL.hill, Math.min(1, hh / 4) * 0.8)
  }
  // toward the neighbours: warm damp ground by the springs, a hint of soot by the railway
  const od = off / DEG
  if (od > 10) mix(out, COL.springs, smoothstep(10, 15, od) * 0.45)
  else if (od < -10) mix(out, COL.rail, smoothstep(-10, -15, od) * 0.4)
  // the fields round the outskirts: cream, pale-gold stubble in broad rows, blue-shadowed furrow strips
  if (u > 470) {
    for (const f of FIELDS) {
      if (u < f.u0 - 2 || u > f.u1 + 2 || v < f.v0 - 2 || v > f.v1 + 2) continue
      const e = Math.min(u - f.u0, f.u1 - u, v - f.v0, f.v1 - v)
      const w = smoothstep(-1, 3, e)
      if (f.kind === 0) mix(out, COL.fieldA, 0.6 * w)
      else if (f.kind === 1) {
        const row = 0.5 + 0.5 * Math.sin(v * 0.5)
        mix(out, COL.stubble, w * (0.22 + 0.3 * row))
      } else if (f.kind === 2) {
        const row = 0.5 + 0.5 * Math.sin(u * 0.48)
        mix(out, COL.furrow, w * (0.18 + 0.32 * row))
      } else mix(out, COL.plant, 0.5 * w)
      break
    }
  }
  // a patchwork of fields on the hills
  if (r > 520) {
    const fu = Math.floor(u / 46), fv = Math.floor((v + 1000) / 38)
    const k = ((fu * 7 + fv * 13) % 5) / 4
    const w = smoothstep(520, 600, r)
    mix(out, k > 0.5 ? COL.fieldA : COL.fieldB, w * (0.35 + 0.35 * Math.abs(k - 0.5)))
  }
}

// ---------------------------------------------------------------------------------------------------------
// Forest

/**
 * The village beyond the plaza: houses placed by the sector (u, v, yaw toward, kind) — kept here so the shared
 * forest leaves room for them. kind: 0..4 = cottage A..E.
 */
export const BACK_HOUSES: { u: number; v: number; ku: number; kv: number; kind: number }[] = [
  { u: 352, v: 54, ku: 330, kv: 30, kind: 2 },
  { u: 371, v: 41, ku: 372, kv: 0, kind: 0 },
  { u: 390, v: 70, ku: 380, kv: 40, kind: 3 },
  { u: 354, v: -50, ku: 340, kv: -20, kind: 1 },
  { u: 422, v: -25, ku: 404, kv: 0, kind: 4 },
  { u: 437, v: -7, ku: 404, kv: 0, kind: 2 },
  { u: 500, v: -11, ku: 500, kv: 10, kind: 0 },
  { u: 395, v: 92, ku: 380, kv: 60, kind: 1 },
]

/** Places that must stay free of the shared pines and boulders (u, v, radius). */
export const CLEAR: [number, number, number][] = [
  [SITE.workshop.u, SITE.workshop.v, 30],
  [SITE.barn.u, SITE.barn.v, 34],
  [SITE.paddock.u, SITE.paddock.v, 26],
  [SITE.green.u, SITE.green.v, 36],
  [SITE.crossing.u, SITE.crossing.v, 40],
  [SITE.bathhouse.u, SITE.bathhouse.v, 16],
  [HILL.u, HILL.v, 52],
  [hillUV(50)[0], hillUV(50)[1], 34],
  [hillUV(-18)[0], hillUV(-18)[1], 24],
  [hillUV(-46, 2)[0], hillUV(-46, 2)[1], 18],
  ...BACK_HOUSES.map((h): [number, number, number] => [h.u, h.v, 17]),
  ...Object.values(HAMLETS).map((h): [number, number, number] => [h.u, h.v, 28]),
]
const clearAt = (u: number, v: number) => {
  for (const c of CLEAR) if ((u - c[0]) ** 2 + (v - c[1]) ** 2 < c[2] * c[2]) return true
  return false
}

/**
 * No shared pines anywhere in the walkable village: its own groves, hedgerows, orchard and plantation are placed by
 * the sector. The forest only stands on the backdrop hills past r 556, round the farms and the tree farm.
 */
function pines(x: number, z: number, r: number) {
  if (r < 556) return 0
  const u = z, v = -x
  for (const f of SHELVES) if ((u - f.u) ** 2 + (v - f.v) ** 2 < 900) return 0
  for (const b of TREE_FARM) if (u > b.u0 - 8 && u < b.u1 + 8 && v > b.v0 - 8 && v < b.v1 + 8) return 0
  return 0.42
}

/** A few boulders along the very edges of the outskirts, clear of the farms, fields and landmarks. */
function rocks(x: number, z: number, r: number, off: number) {
  const u = z, v = -x
  if (r < 400 || r > 556) return 0
  const od = Math.abs(off) / DEG
  if (od < 12.8 || clearAt(u, v)) return 0
  for (const f of FIELDS) if (u > f.u0 - 6 && u < f.u1 + 6 && v > f.v0 - 6 && v < f.v1 + 6) return 0
  return 0.14 * smoothstep(12.8, 14, od)
}

export const BIOME: Biome = {
  pines,
  rocks,
  pineTint: '#f4f6f0',
  height: (x, z, r) => height(x, z, r),
  color,
}
