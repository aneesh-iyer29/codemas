/**
 * Biome for the springs sector (7 o'clock): the Volcanic Springs Valley.
 *
 * The snow gives way to warm ground: a travertine hill on the 6 o'clock side whose terraced face (pools are
 * props) looks at the path, a hot stream at its foot running in to a warm pond, a sinter mound under the
 * geyser on the 8 o'clock side, rolling lava-rock ground with black basalt fields beyond the POI, a small
 * volcano at the outer edge (walkable flank, a crater lake that spills out through a breach toward the tree)
 * and, behind it, a big smoking volcanic massif rising out of the hills.
 *
 * The layout lives here (pure maths, sector frame u/v) and is exported so the sector's props follow the
 * same features. Pure: imports only ./util and three types.
 */
import type * as THREE from 'three'
import { type Biome, noise, ridged, smoothstep } from './util'

const DEG = Math.PI / 180
const A = (7 / 12) * Math.PI * 2
const SA = Math.sin(A)
const CA = Math.cos(A)

/** Sector frame: u = metres out along the centre line, v = metres toward the clockwise (8 o'clock) side. */
export const toU = (x: number, z: number) => SA * x - CA * z
export const toV = (x: number, z: number) => CA * x + SA * z
/** World [x, z] from the sector frame. */
export const uvToXZ = (u: number, v: number): [number, number] => [SA * u + CA * v, -CA * u + SA * v]
/** Sector frame [u, v] of a polar point (r, offset in degrees, + = clockwise). */
export const polarUV = (r: number, offDeg: number): [number, number] => [r * Math.cos(offDeg * DEG), r * Math.sin(offDeg * DEG)]

// ---- layout (u, v) ------------------------------------------------------------------------------------------
export const POI_U = 330
export const GEYSER = polarUV(200, 9)
export const VOLCANO = polarUV(505, 3)
export const BATH = polarUV(382, -10.5)
export const BIG_VOLCANO = polarUV(724, -3)
export const POND = { u: 124, v: -22, r: 9 }
/** The hot stream from the foot of the terraces in to the pond (u, v). */
export const STREAM: [number, number][] = [
  [195, -10.6], [185, -11.4], [174, -11.6], [163, -11.2], [152, -12.2], [142, -14.3], [134, -17.5], [128, -20.5],
]
/**
 * The volcano: rim radius, crater floor radius, base radius, rim height, crater floor height, lake level and
 * the breach lip (just above the lake, so the lake never spills and the crater is walkable out of).
 */
export const VOLC = { rim: 13.5, floor: 5, base: 60, top: 22, floorY: 16, lakeY: 17.2, lip: 17.45 }
export const BATH_LEVEL = 1.25
/** The basalt causeway: an elliptical dome of hexagonal columns (centre u, v; semi-axes a along (0.82, −0.57), b across). */
export const CAUSEWAY = { u: 418, v: 66, a: 26, b: 13.5, top: 2.6 }
/** 0 at the causeway's centre, 1 at its edge (elliptical distance in the causeway's own frame). */
export function causewayE(u: number, v: number) {
  const du = u - CAUSEWAY.u, dv = v - CAUSEWAY.v
  const lu = du * 0.82 - dv * 0.57, lv = du * 0.57 + dv * 0.82
  return Math.sqrt((lu / CAUSEWAY.a) ** 2 + (lv / CAUSEWAY.b) ** 2)
}
/** Unit vector (u, v) from the volcano toward the tree: the crater's breach and the spill stream face it. */
const VL = Math.hypot(VOLCANO[0], VOLCANO[1])
export const BREACH: [number, number] = [-VOLCANO[0] / VL, -VOLCANO[1] / VL]

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** The travertine hill (6 o'clock side): rises away from the path and outward, kept low near the POI. */
export function hillAt(u: number, v: number) {
  if (v > -6 || u < 166) return 0
  const along = smoothstep(166, 236, u)
  const lat = smoothstep(6, 58, -v)
  const dp = Math.hypot(u - POI_U, v)
  const near = 0.28 + 0.72 * smoothstep(86, 118, dp)
  const back = 1 - 0.45 * smoothstep(300, 380, u)
  return 7.2 * along * lat * near * back
}

/** 0..1: the terraced, travertine-covered face of the hill (where the cascading pools are). */
export function cascadeAt(u: number, v: number) {
  if (u < 186 || u > 266 || v > -5 || v < -58) return 0
  return smoothstep(186, 198, u) * (1 - smoothstep(252, 266, u)) * smoothstep(5, 8, -v) * (1 - smoothstep(48, 58, -v))
}

/** Height of the volcano cone at (u, v), and how much of the crater's breach is there (for colour). */
export function volcanoAt(u: number, v: number) {
  const du = u - VOLCANO[0], dv = v - VOLCANO[1]
  const d = Math.sqrt(du * du + dv * dv)
  if (d >= VOLC.base) return 0
  const c = d > 0.01 ? (du * BREACH[0] + dv * BREACH[1]) / d : 0
  const notch = smoothstep(0.72, 0.975, c) // within ~±13° of the breach, fading out by ±44° (keeps the notch's sides < 50°)
  const top = VOLC.top + (VOLC.lip - VOLC.top) * notch
  if (d >= VOLC.rim) {
    const t = (d - VOLC.rim) / (VOLC.base - VOLC.rim)
    // a concave cone (steep under the rim, flaring at the foot) for a crisp silhouette; the breach side carries on
    // as a gentle ramp so the crater is walkable from the POI
    return top * Math.pow(1 - t, 1.55 - 0.3 * notch)
  }
  return VOLC.floorY + (top - VOLC.floorY) * smoothstep(VOLC.floor, VOLC.rim, d)
}

/** Distance (m) from (u, v) to the hot stream's centre line, or a big number when far from it. */
export function streamDist(u: number, v: number) {
  if (u < 120 || u > 210 || v < -29 || v > -4) return 99
  let best = 99
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [au, av] = STREAM[i], [bu, bv] = STREAM[i + 1]
    const eu = bu - au, ev = bv - av
    const t = clamp01(((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev))
    const pu = au + eu * t - u, pv = av + ev * t - v
    const d = pu * pu + pv * pv
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

function bigVolcanoAt(u: number, v: number) {
  const du = u - BIG_VOLCANO[0], dv = v - BIG_VOLCANO[1]
  const d = Math.sqrt(du * du + dv * dv)
  if (d > 135) return 0
  // a broad cone with a notched summit crater; its gullies are added by the lava ridges
  const cone = 72 * Math.pow(1 - smoothstep(10, 135, d), 1.35)
  const crater = 9 * (1 - smoothstep(4, 15, d))
  return cone - crater
}

/**
 * Black lava flows (u, v, half-width): tongues running out from the volcano and down from the massif, the saddle
 * of rock joining the two cones across the walkable edge, so the volcanic ground never ends in a straight line.
 */
const FLOWS: [number, number, number][][] = [
  [[500, -10, 15], [470, -26, 12], [438, -38, 9], [408, -44, 5]],
  [[530, 0, 22], [590, -16, 30], [650, -30, 34], [700, -36, 30]],
  [[690, -72, 22], [630, -92, 18], [575, -104, 12]],
  [[535, 45, 14], [500, 62, 12], [470, 76, 8]],
  [[700, 10, 20], [640, 40, 18], [590, 62, 12]],
]
/** 0..1: how much of a black lava flow is at (u, v), or the dark ash apron round the volcano; ragged edges. */
export function lavaAt(u: number, v: number) {
  if (u < 395) return 0
  const [x, z] = uvToXZ(u, v)
  const wob = 7 * noise(x * 0.031 + 4.4, z * 0.031 - 0.6)
  let k = 0
  for (const f of FLOWS) {
    for (let i = 0; i < f.length - 1; i++) {
      const [au, av, aw] = f[i], [bu, bv, bw] = f[i + 1]
      const eu = bu - au, ev = bv - av
      const t = clamp01(((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev))
      const pu = au + eu * t - u, pv = av + ev * t - v
      const w = aw + (bw - aw) * t
      const d = Math.sqrt(pu * pu + pv * pv) + wob
      if (d < w) k = Math.max(k, 1 - smoothstep(w * 0.55, w, d))
    }
  }
  return k
}
/** Distance-to-volcano apron (0..1): ash and scoria ground with snow patches out to ~85 m. */
export function ashAt(u: number, v: number, n: number) {
  const d = Math.hypot(u - VOLCANO[0], v - VOLCANO[1])
  return d > 100 ? 0 : 1 - smoothstep(VOLC.base + 2, VOLC.base + 28, d + 10 * n)
}
/** The red maples (u, v, scale) planted by hand; the shared pines keep 5.5 m clear of each. */
export const MAPLES: [number, number, number][] = [
  [118, -10, 0.9], [134, -8.5, 1], [148, -24, 1.1], [182, -30, 1], [164, 9, 0.9], [108, 12, 0.8], [139, 31, 1], [186, 20, 1],
  [196, -11, 0.85], [258, -9, 1], [272, -22, 1.1], [263, 9, 0.9], [287, 46, 1], [282, -44, 1.15], [350, -60, 1], [395, -55, 1.1],
  [402, -88, 1], [420, -40, 1.1], [512, -60, 1.2], [455, -95, 1], [338, 64, 0.9], [244, 62, 1], [174, 44, 0.95], [489, -36, 1],
  [300, -58, 1], [342, -74, 0.95], [372, -40, 1.05], [446, -66, 1], [310, 42, 0.9], [366, 52, 1],
]

/**
 * Open patches at the springs' lookouts (u, v): the village signs, the coast-side rise, the lane above the POI and the
 * entrance. The shared forest reshuffles whenever any sector's pine density changes, so these keep it from ever dropping
 * a trunk right in front of them.
 */
const LOOKOUTS: [number, number][] = [[181, -38.5], [181, 38.5], [261.6, 13.7], [96, 0]]

export const BIOME: Biome = {
  pineTint: '#eef4cf',
  pines: (x, z, r) => {
    const u = toU(x, z), v = toV(x, z)
    for (const [lu, lv] of LOOKOUTS) if ((u - lu) ** 2 + (v - lv) ** 2 < 121) return 0
    for (const [mu, mv] of MAPLES) if ((u - mu) ** 2 + (v - mv) ** 2 < 30) return 0
    // none on the volcano, its ash apron, the lava flows or the massif
    if (Math.hypot(u - VOLCANO[0], v - VOLCANO[1]) < 90) return 0
    if (lavaAt(u, v) > 0.15) return 0
    if (r > 552) {
      // backdrop: snowy pines on the 6 o'clock hills, a few on the coast side
      if (Math.hypot(u - BIG_VOLCANO[0], v - BIG_VOLCANO[1]) < 140) return 0
      return v < -30 ? 0.45 : v < 20 ? 0.08 : 0.2
    }
    if (cascadeAt(u, v) > 0 || streamDist(u, v) < 9) return 0
    if (Math.hypot(u - GEYSER[0], v - GEYSER[1]) < 34) return 0
    if (Math.hypot(u - VOLCANO[0], v - VOLCANO[1]) < 66) return 0
    if (Math.hypot(u - POND.u, v - POND.v) < 14) return 0
    if (Math.hypot(u - BATH[0], v - BATH[1]) < 34) return 0
    const off = Math.atan2(v, u) / DEG
    // a few warm-tinted pines in the core, more where the snow comes back at the borders and on the plateau
    const border = smoothstep(10.5, 14, Math.abs(off))
    const plateau = smoothstep(-30, -50, v) * smoothstep(280, 340, u)
    return 0.025 + 0.3 * Math.max(border, plateau * 0.27)
  },
  rocks: (x, z) => {
    const u = toU(x, z), v = toV(x, z)
    const off = Math.atan2(v, u) / DEG
    // grey granite boulders come in toward the Frozen Coast; elsewhere the sector places its own lava rock
    return off > 9 ? 0.5 : 0.08
  },
  height: (x, z, r) => {
    const u = toU(x, z), v = toV(x, z)
    const av = v < 0 ? -v : v
    const dp = Math.hypot(u - POI_U, v)
    // rolling lava-rock ground, calm along the path and around the POI
    let amp = 0.95
    if (u < 336) amp *= smoothstep(4, 18, av)
    amp *= 0.35 + 0.65 * smoothstep(70, 110, dp)
    const hill = hillAt(u, v)
    if (hill > 0) amp *= 1 - 0.75 * smoothstep(0.5, 3, hill)
    let h = amp * (noise(x * 0.019 + 3.1, z * 0.019 - 1.7) + 0.4 * noise(x * 0.047 - 2.3, z * 0.047 + 0.9))
    h += hill

    // the geyser's sinter mound, with a shallow vent pool on top
    const dgu = u - GEYSER[0], dgv = v - GEYSER[1]
    const dg2 = dgu * dgu + dgv * dgv
    if (dg2 < 400) {
      const dg = Math.sqrt(dg2)
      h += 2.5 * (1 - smoothstep(2.5, 17, dg)) - 0.6 * (1 - smoothstep(0.8, 2.6, dg))
    }

    // the hot stream's channel and the warm pond it feeds
    const ds = streamDist(u, v)
    if (ds < 6) h -= 0.75 * (1 - smoothstep(1.3, 4.6, ds))
    const dpu = u - POND.u, dpv = v - POND.v
    const dpd2 = dpu * dpu + dpv * dpv
    if (dpd2 < 144) h -= 1.3 * (1 - smoothstep(3, 10.5, Math.sqrt(dpd2)))

    // the bathhouse terrace: a level pad cut into the hill's lower shoulder
    const dbu = u - BATH[0], dbv = v - BATH[1]
    const db2 = dbu * dbu + dbv * dbv
    if (db2 < 900) h += (BATH_LEVEL - h) * (1 - smoothstep(17, 28, Math.sqrt(db2)))

    // the lava flows: ropy ridges with snow-filled troughs, slightly raised above the ground they ran over
    if (u > 395) {
      const lava = lavaAt(u, v)
      if (lava > 0) h += lava * (0.5 + 2.3 * (ridged(x * 0.027 + 5.2, z * 0.027 - 3.7, 2) - 0.55))
    }
    // the basalt causeway: a low dome the column tops step up (8 o'clock side beyond the POI)
    if (u > 380 && u < 456 && v > 34 && v < 100) {
      const e = causewayE(u, v)
      if (e < 1.1) h += CAUSEWAY.top * (1 - smoothstep(0.12, 1.08, e))
    }

    // the volcano, its shoulder running back up into the hills, and the big massif behind
    if (u > 430) {
      h = Math.max(h, volcanoAt(u, v))
      if (r > 520) {
        const lat = Math.abs(v - VOLCANO[1])
        h += 13 * smoothstep(520, 585, r) * (1 - smoothstep(25, 70, lat)) * (1 - smoothstep(600, 720, r))
      }
      if (r > 560) {
        h += bigVolcanoAt(u, v)
        // black lava flows down the hills
        h += 5 * smoothstep(560, 640, r) * (ridged(x * 0.012 - 1.3, z * 0.012 + 2.2, 2) - 0.5)
      }
    }
    return h
  },
  color: (x, z, r, off, out: THREE.Color) => colorAt(x, z, r, off, out),
}

// ---- colour (linear RGB, converted once from the palette's sRGB hex) --------------------------------------------
const lin = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4) as [number, number, number]
const MOSS = lin(0x5d8a4a)
const MOSS_DEEP = lin(0x3f6a34)
const FERN = lin(0x4f7a3a)
const EARTH = lin(0x6f6446)
const OLIVE = lin(0x8a8c4c)
const MOSS_LIGHT = lin(0x77a352)
const CREAM = lin(0xe8d9b5)
const OCHRE = lin(0xd9a35c)
const RUST = lin(0xb8643a)
const SINTER = lin(0xe4d7b6)
const SULFUR = lin(0xe3c84a)
const BASALT = lin(0x2b2d33)
const BASALT_L = lin(0x3a3d45)
const SCORIA = lin(0x47302b)
const ASH = lin(0x3d3b3d)
const BASALT_D = lin(0x1c1d22)
const SNOW = lin(0xf4f4f2)
const SNOW_BLUE = lin(0xdfe6f4)
const GRANITE = lin(0x6e747c)
const DUNE = lin(0xc8b47c)

let cr = 0, cg = 0, cb = 0
const set = (c: readonly number[]) => {
  cr = c[0]
  cg = c[1]
  cb = c[2]
}
const mix = (c: readonly number[], t: number) => {
  if (t <= 0) return
  if (t > 1) t = 1
  cr += (c[0] - cr) * t
  cg += (c[1] - cg) * t
  cb += (c[2] - cb) * t
}

function colorAt(x: number, z: number, r: number, offRad: number, out: THREE.Color) {
  const u = toU(x, z), v = toV(x, z)
  const off = offRad / DEG
  const n1 = noise(x * 0.043 + 1.7, z * 0.043 - 2.9)
  const n2 = noise(x * 0.11 - 4.1, z * 0.11 + 3.3)
  // the walkable valley eases into the backdrop hills over a ragged band (no straight edge at the play radius)
  const bt = smoothstep(530, 600, r + 20 * n1)
  if (bt < 1) inner(u, v, r, off, n1, n2)
  if (bt > 0) {
    const ir = cr, ig = cg, ib = cb
    // the backdrop hills: snow, with snowy forest floors on the 6 o'clock side
    set(SNOW)
    mix(SNOW_BLUE, 0.35 + 0.3 * n1)
    if (v < -35) mix(FERN, 0.12 * smoothstep(0.2, 0.6, n2))
    if (bt < 1) {
      cr = ir + (cr - ir) * bt
      cg = ig + (cg - ig) * bt
      cb = ib + (cb - ib) * bt
    }
  }
  if (u > 360) volcanic(x, z, u, v, r, n1, n2)
  out.setRGB(cr, cg, cb)
}

/** The warm valley floor: moss and earth, the water, the terraces, the geyser's apron, the cool plateau and borders. */
function inner(u: number, v: number, r: number, off: number, n1: number, n2: number) {
  // warm ground: moss and brown earth in patches, olive where it dries out
  set(MOSS)
  mix(MOSS_LIGHT, smoothstep(-0.1, 0.6, n2) * 0.55)
  mix(OLIVE, smoothstep(0.45, 0.9, n2) * 0.35)
  mix(EARTH, smoothstep(0.35, 0.85, -n1) * 0.4)
  mix(MOSS_DEEP, smoothstep(0.4, 0.85, n1) * 0.45)

  // greener around the water: the stream, the pond, the terraces' foot
  const ds = streamDist(u, v)
  if (ds < 14) mix(MOSS_DEEP, (1 - smoothstep(3, 14, ds)) * 0.6)
  const dpo = Math.hypot(u - POND.u, v - POND.v)
  if (dpo < 20) mix(MOSS_DEEP, (1 - smoothstep(8, 20, dpo)) * 0.55)

  // the terraced travertine face: cream with ochre bands and rust streaks running down it
  const cas = cascadeAt(u, v)
  if (cas > 0) {
    const hh = hillAt(u, v)
    const band = 0.5 + 0.5 * Math.sin(hh * 2.6 + n1 * 1.4)
    const streak = smoothstep(0.25, 0.75, noise(u * 0.05 + 7.1, v * 0.22 - 1.3))
    mix(CREAM, cas * (0.75 + 0.25 * n2))
    mix(OCHRE, cas * band * 0.5)
    mix(RUST, cas * streak * 0.42)
  }

  // the geyser's sinter apron: pale grey-cream, orange bacterial mats in its runoff
  const dg = Math.hypot(u - GEYSER[0], v - GEYSER[1])
  if (dg < 26) {
    const apron = 1 - smoothstep(8, 24, dg + n1 * 4)
    mix(SINTER, apron * 0.85)
    mix(OCHRE, (1 - smoothstep(3, 9, dg)) * 0.6)
    // orange and rust bacterial mats in the runoff channels radiating from the vent
    const ang = Math.atan2(v - GEYSER[1], u - GEYSER[0])
    const ray = smoothstep(0.35, 0.95, Math.sin(ang * 7 + n1 * 2.5)) * smoothstep(4, 9, dg) * apron
    mix(OCHRE, ray * 0.55)
    mix(RUST, ray * smoothstep(0.2, 0.7, n2) * 0.45)
  }
  // the fumarole field beyond the geyser: bleached clay and sulfur crusts
  if (u > 205 && u < 285 && v > 12 && v < 62) {
    const field = smoothstep(205, 222, u) * (1 - smoothstep(268, 285, u)) * smoothstep(12, 22, v) * (1 - smoothstep(52, 62, v))
    mix(SINTER, field * smoothstep(-0.1, 0.4, n2) * 0.6)
    mix(SULFUR, field * smoothstep(0.35, 0.75, n1) * 0.55)
  }

  // the cooler, higher ground on the 6 o'clock plateau: snow lies in patches over the warm moss, not as a blanket
  if (v < -30 && u > 250) {
    const plateau = smoothstep(-30, -52, v) * smoothstep(250, 300, u) * (1 - cas)
    mix(SNOW, plateau * smoothstep(0.08, 0.42, n1 + 0.25 * n2) * 0.82)
    mix(MOSS_DEEP, plateau * smoothstep(0.2, 0.6, -n1) * 0.35)
  }

  // the entrance: snow patches thinning out as the ground warms
  if (r < 150) mix(SNOW, (1 - smoothstep(104, 148, r)) * smoothstep(0.05, 0.45, n1 + 0.25 - (r - 104) / 90) * 0.9)

  // borders: snow returns toward the village; grey granite and dune grass toward the Frozen Coast
  if (off < -12) {
    const b = smoothstep(-12.5, -14.5, off) * (1 - cas * 0.85)
    mix(SNOW, b * (0.75 + 0.2 * n2))
  } else if (off > 10) {
    const b = smoothstep(10.2, 14.2, off)
    mix(DUNE, b * smoothstep(-0.5, 0.2, n2) * 0.7)
    mix(GRANITE, b * smoothstep(0.1, 0.6, n1) * 0.65)
    mix(SNOW, b * smoothstep(0.2, 0.7, n2) * 0.5)
  }
}

/** Beyond the POI: the ash apron, the lava flows, the causeway shelf, the volcano and the massif (over both zones). */
function volcanic(x: number, z: number, u: number, v: number, r: number, n1: number, n2: number) {
  // the volcano's apron: dark ash and scoria with snow lying in patches, running on into the hills
  const ash = ashAt(u, v, n1)
  if (ash > 0) {
    mix(ASH, ash * 0.88)
    mix(SCORIA, ash * smoothstep(0.2, 0.7, n2) * 0.22)
    mix(SNOW, ash * smoothstep(0.25, 0.6, n2 - 0.35 * n1) * 0.8)
  }
  // black lava flows (and the causeway's basalt shelf), snow lying in the troughs between the ropy ridges
  const lava = lavaAt(u, v)
  const shelf = u < 470 && v > 30 && v < 104 ? 1 - smoothstep(0.95, 1.3, causewayE(u, v)) : 0
  const k = Math.max(lava, shelf)
  if (k > 0) {
    const rid = ridged(x * 0.027 + 5.2, z * 0.027 - 3.7, 2)
    mix(BASALT_L, k * 0.92)
    mix(BASALT, k * smoothstep(0.5, 0.8, rid) * 0.95)
    mix(SNOW, k * (1 - smoothstep(0.3, 0.48, rid)) * smoothstep(-0.3, 0.3, n2) * 0.85)
  }
  // the backdrop's own ropy flows down the hills (match the height's ridges): black crests, snow between
  if (r > 548) {
    const flow = ridged(x * 0.012 - 1.3, z * 0.012 + 2.2, 2)
    const side = smoothstep(-80, -25, v) * smoothstep(555, 610, r)
    mix(BASALT, smoothstep(0.56, 0.74, flow) * side * (0.7 + 0.3 * n2))
  }

  // the volcano: dark scoria cone, snow streaked down the upper outer flanks, a black rim, a warm crater
  const du = u - VOLCANO[0], dv = v - VOLCANO[1]
  const dvol = Math.sqrt(du * du + dv * dv)
  if (dvol < 64) {
    const hv = volcanoAt(u, v)
    const c = dvol > 0.01 ? (du * BREACH[0] + dv * BREACH[1]) / dvol : 0
    const breach = smoothstep(0.8, 0.95, c)
    mix(SCORIA, (1 - smoothstep(44, 64, dvol)) * 0.45)
    mix(BASALT_L, (1 - smoothstep(30, 60, dvol)) * 0.55)
    mix(BASALT_D, (1 - smoothstep(14, 40, dvol)) * 0.45)
    mix(BASALT, (1 - smoothstep(26, 50, dvol)) * smoothstep(-0.2, 0.5, n1) * 0.6)
    if (dvol > VOLC.rim) {
      const ang = Math.atan2(dv, du)
      const gully = smoothstep(0.15, 0.85, Math.sin(ang * 9 + n1 * 2.5))
      const up = smoothstep(10, 17, hv) * (1 - breach * 0.9)
      mix(SNOW, up * (0.1 + 0.7 * gully) * 0.85)
      // the rim: a continuous black lip
      mix(BASALT_D, (1 - smoothstep(VOLC.rim + 0.6, VOLC.rim + 3.2, dvol)) * 0.85)
    } else {
      // inside the crater: warm ochre and rust walls with sulfur streaks, moss at the waterline
      const wall = smoothstep(VOLC.lakeY + 0.6, VOLC.lakeY + 2.2, hv)
      const band = 0.5 + 0.5 * Math.sin(hv * 3.1 + n1 * 2)
      mix(SCORIA, wall * 0.55)
      mix(RUST, wall * band * 0.5)
      mix(OCHRE, wall * (1 - band) * 0.35)
      mix(SULFUR, wall * smoothstep(0.72, 0.95, Math.sin(Math.atan2(dv, du) * 7 + n2 * 2)) * 0.5)
      mix(MOSS_DEEP, (1 - wall) * 0.75)
      mix(BASALT_D, smoothstep(VOLC.rim - 1.2, VOLC.rim, dvol) * 0.7)
    }
    // rust streaks where the crater's spill runs down the breach
    mix(SCORIA, breach * (1 - smoothstep(14, 50, dvol)) * smoothstep(0.86, 0.97, c) * 0.55)
    mix(RUST, breach * (1 - smoothstep(14, 40, dvol)) * smoothstep(0.93, 0.99, c) * 0.3)
  }

  // the massif: near-black scoria that keeps its value through the haze, a few snow gullies low down, a rust and
  // sulfur summit crater
  const dbu = u - BIG_VOLCANO[0], dbv2 = v - BIG_VOLCANO[1]
  const dbv = Math.sqrt(dbu * dbu + dbv2 * dbv2)
  if (dbv < 145) {
    const up = 1 - smoothstep(92, 142, dbv)
    const gully = smoothstep(0.62, 0.85, Math.sin(Math.atan2(dbv2, dbu) * 11 + n1 * 3)) * smoothstep(45, 90, dbv)
    mix(BASALT_D, up * (1 - 0.45 * gully) * 0.96)
    mix(SCORIA, (1 - smoothstep(8, 30, dbv)) * 0.75)
    mix(RUST, (1 - smoothstep(4, 14, dbv)) * smoothstep(-0.2, 0.4, n2) * 0.5)
    mix(SULFUR, (1 - smoothstep(3, 9, dbv)) * smoothstep(0, 0.4, n2) * 0.6)
  }
}
