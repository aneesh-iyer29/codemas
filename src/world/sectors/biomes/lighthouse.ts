/**
 * Biome for the lighthouse sector (8 o'clock): the Frozen Coast.
 *
 * A windswept granite moor eases down to a wavy line of 8–10 m sea cliffs around a bay of dead-flat sea ice
 * (y = −6), with two walkable shingle-and-ice beaches (the hamlet's cove and the main beach) and high
 * headlands on both flanks. Past the play area the sea runs on between the hills as a fjord mouth to the
 * horizon (the hills are cancelled there). Granite shows on cliffs and headlands, straw dune grass pokes
 * through the snow near the shore, and the sea ice is pale blue, mottled, cracked into floes.
 *
 * The coast helpers (seaDist, coastFront, seaSide, beachAt) are exported so the sector's props follow the
 * same shoreline. Pure: imports only ./util and lib/config.
 */
import type * as THREE from 'three'
import { clockPos, POI_RING } from '../../../lib/config'
import { type Biome, edgeHill, smoothstep, snow } from './util'

/** Height of the frozen sea surface. */
export const SEA_Y = -6
const DEG = 180 / Math.PI
const RAD = Math.PI / 180
const [POI_X, POI_Z] = clockPos(8, POI_RING)

/** Value noise in [-1, 1] on an integer hash (no trig: the terrain is sampled ~500k times at load). */
function vh(ix: number, iz: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}
function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = vh(xi, zi), b = vh(xi + 1, zi), c = vh(xi, zi + 1), d = vh(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
/** Two octaves of `noise` (~[-1, 1]). */
const fbm = (x: number, z: number, _octaves = 2) => (noise(x, z) * 2 + noise(x * 2 + 17.1, z * 2 - 9.3)) / 3

const gauss = (x: number, c: number, w: number) => {
  const t = (x - c) / w
  return Math.exp(-t * t)
}

/** The shared snow drifts that shape.ts adds everywhere (copied so the sea can cancel them and lie flat). */
const drift = (x: number, z: number) =>
  0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)

function coastFrontExact(od: number) {
  return (
    434 +
    7 * Math.sin(od * 0.55 + 0.4) +
    4 * Math.sin(od * 1.7 + 1.9) +
    2.5 * Math.sin(od * 3.1 + 0.7) -
    16 * gauss(od, -6.6, 2.0) + // the hamlet's cove
    13 * gauss(od, -1.3, 1.25) - // the lookout promontory
    7 * gauss(od, 3.6, 1.5) // the main beach
  )
}
function seaSideExact(r: number, side: number) {
  const far = smoothstep(560, 640, r)
  if (side < 0) return 10.2 + 0.7 * Math.sin(r * 0.037 + 0.5) + 0.4 * Math.sin(r * 0.11 + 1.2) - 2.2 * gauss(r, 532, 13) - 0.9 * far
  return 10.0 + 0.6 * Math.sin(r * 0.047 + 2.0) + 0.4 * Math.sin(r * 0.13 + 0.3) - 3.4 * gauss(r, 492, 12) - 0.6 * far
}
const beachExact = (od: number) => Math.max(gauss(od, -6.6, 2.3), gauss(od, 3.6, 1.2))

// lookup tables (the terrain is sampled ~500k times at load): by offset for the bay, by radius for the sides
const OD_MIN = -32, OD_STEP = 0.02, R_STEP = 0.25
const tab = (n: number, f: (i: number) => number) => {
  const t = new Float32Array(n)
  for (let i = 0; i < n; i++) t[i] = f(i)
  return t
}
const CF = tab(3201, (i) => coastFrontExact(OD_MIN + i * OD_STEP))
const BA = tab(3201, (i) => beachExact(OD_MIN + i * OD_STEP))
const SL = tab(4401, (i) => seaSideExact(i * R_STEP, -1))
const SR = tab(4401, (i) => seaSideExact(i * R_STEP, 1))
function lut(t: Float32Array, v: number, min: number, step: number) {
  let f = (v - min) / step
  const n = t.length - 1
  if (f <= 0) return t[0]
  if (f >= n) return t[n]
  const i = f | 0
  f -= i
  return t[i] + (t[i + 1] - t[i]) * f
}

/** Radius of the back of the bay at offset `od` (degrees from the centre line): coves and promontories. */
export const coastFront = (od: number) => lut(CF, od, OD_MIN, OD_STEP)

/** How far (degrees) the sea reaches toward one side (`side` < 0: the 7 o'clock side) at radius r. */
export const seaSide = (r: number, side: number) => lut(side < 0 ? SL : SR, r, 0, R_STEP)

/** Signed distance (m, roughly) into the sea: negative on land, 0 on the shoreline, positive on the ice. */
export function seaDist(r: number, od: number) {
  const front = r - coastFront(od)
  const side = (seaSide(r, od) - Math.abs(od)) * r * RAD
  const k = 26
  const h = Math.max(k - Math.abs(front - side), 0) / k
  return Math.min(front, side) - h * h * k * 0.25
}

/** 0..1: how much the shore at offset `od` is a walkable beach rather than a cliff. */
export function beachAt(od: number) {
  return lut(BA, od, OD_MIN, OD_STEP)
}

/** Landward / seaward half-widths (m) of the shore drop at a point: tight for cliffs, long for beaches. */
export function shoreWidths(od: number, r: number) {
  const b = beachAt(od)
  const far = smoothstep(540, 760, r)
  return { wl: 3.8 + 22 * b + 28 * far, ws: 3.2 + 1.6 * b + 28 * far, b }
}

const toXZ = (r: number, od: number) => {
  const a = (240 + od) * RAD
  return { x: Math.sin(a) * r, z: -Math.cos(a) * r }
}
/** Knolls on the moor and the foghorn point: [r, od, height, radius]. */
const BUMPS = (
  [
    [168, -7.5, 3.2, 26],
    [214, 8.8, 3.4, 30],
    [240, -12, 2.6, 24],
    [146, 10.5, 2.2, 22],
    [300, 12.6, 2.4, 22],
    [492, 8.2, 2.6, 17],
  ] as const
).map(([r, od, h, rad]) => ({ ...toXZ(r, od), h, rad, r2: rad * rad }))

/** Rubble mounds under the sea stacks, the arch and the wreck, so they rise out of the ice. */
export const SEA_ROCKS = (
  [
    [522, 5.0, 1.4, 9],
    [536, 6.9, 1.8, 10],
    [511, 7.9, 1.2, 8],
    [542, -6.6, 1.6, 13],
  ] as const
).map(([r, od, h, rad]) => ({ r, od, ...toXZ(r, od), h, rad, r2: rad * rad }))

function landHeight(x: number, z: number, r: number, od: number, sd: number, b: number) {
  const dPoi = Math.hypot(x - POI_X, z - POI_Z)
  // everything but the gentle base fades out near the lighthouse, so its surround stays within ±4 m
  const wild = smoothstep(84, 114, dPoi)
  let h = 1.2 + 1.3 * fbm(x * 0.0105 + 3.1, z * 0.0105 - 1.7, 2)
  if (wild > 0) {
    const ao = Math.abs(od)
    // the moor swells toward the 9 o'clock plateau and, a little, toward the springs
    let f = 4.2 * smoothstep(4, 14, od) * smoothstep(110, 230, r) + 2.0 * smoothstep(-5, -14, od) * smoothstep(120, 240, r)
    for (const k of BUMPS) {
      const dx = x - k.x, dz = z - k.z
      const d2 = dx * dx + dz * dz
      if (d2 < k.r2) f += k.h * smoothstep(k.rad, k.rad * 0.2, Math.sqrt(d2))
    }
    // a rocky rim along the cliff tops (not at the beaches)
    f += 1.7 * smoothstep(-36, -7, sd) * (1 - b)
    // the high headlands flanking the bay
    const head = smoothstep(410, 500, r) * smoothstep(7.5, 12, ao)
    if (head > 0) f += head * (5.5 + 2.2 * fbm(x * 0.028 + 1.3, z * 0.028 + 4.1, 2))
    // dune hummocks behind the shore
    const dune = smoothstep(-46, -14, sd) * (1 - smoothstep(-6, 0, sd))
    if (dune > 0) f += dune * (0.5 + 0.6 * b) * Math.max(0, noise(x * 0.085 + 2.2, z * 0.085 - 5.1) + 0.25)
    h += f * wild
  }
  return h
}

/** 0..1 how far the hills are lowered beside the sea channel (headland shoulders sloping down to it). */
function shoulder(r: number, od: number) {
  if (r < 540) return 0
  const out = Math.abs(od) - seaSide(r, od)
  return (1 - smoothstep(0, 9, out)) * smoothstep(540, 600, r)
}

function seaHeight(x: number, z: number, r: number) {
  let h = SEA_Y - drift(x, z) - edgeHill(x, z, r)
  if (r > 495 && r < 560) {
    for (const k of SEA_ROCKS) {
      const dx = x - k.x, dz = z - k.z
      const d2 = dx * dx + dz * dz
      if (d2 < k.r2) h += k.h * smoothstep(k.rad, k.rad * 0.25, Math.sqrt(d2))
    }
  }
  return h
}

// ---- colours (linear RGB, converted from the palette's sRGB hex once) ----
const lin = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4) as [number, number, number]
const GRANITE = lin(0x6a737e)
const GRANITE_D = lin(0x48515c)
const ICE = lin(0x8ec3d8)
const ICE_DEEP = lin(0x4b88a6)
const LEAD = lin(0x2a4f63)
const FOAM = lin(0xf2f8fb)
const DUNE = lin(0xc8b47c)
const HEATHER = lin(0x7a6470)
const STRAW = lin(0xa99b6c)
const CROWBERRY = lin(0x4e5a46)
const SHINGLE = lin(0x9a948a)
// toward the hot springs (7 o'clock): warm, mineral-stained granite, black basalt, thawed peat
const RUST = lin(0x8d5c43)
const OCHRE = lin(0xa8834f)
const BASALT = lin(0x3b3836)
const PEAT = lin(0x5b4a3c)

let cr = 0, cg = 0, cb = 0
const mix = (c: readonly number[], t: number) => {
  if (t <= 0) return
  if (t > 1) t = 1
  cr += (c[0] - cr) * t
  cg += (c[1] - cg) * t
  cb += (c[2] - cb) * t
}

/** Integer hash of a cell → [0, 1) (no trig: this runs for every sea-ice sample). */
function ihash(x: number, z: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** 1 on the crack lines between ~26 m ice floes (cellular noise), 0 inside them. */
function cracks(x: number, z: number) {
  const gx = x / 26, gz = z / 26
  const ix = Math.floor(gx), iz = Math.floor(gz)
  let f1 = 9, f2 = 9
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cx = ix + i, cz = iz + j
      const px = cx + ihash(cx, cz, 1) - gx, pz = cz + ihash(cx, cz, 2) - gz
      const d = px * px + pz * pz
      if (d < f1) {
        f2 = f1
        f1 = d
      } else if (d < f2) f2 = d
    }
  return 1 - smoothstep(0.02, 0.13, Math.sqrt(f2) - Math.sqrt(f1))
}

function seaIceColor(x: number, z: number, sd: number) {
  cr = ICE[0]
  cg = ICE[1]
  cb = ICE[2]
  const n = fbm(x * 0.011 + 7.7, z * 0.011 - 3.3, 2)
  mix(ICE_DEEP, smoothstep(0.12, 0.4, n) * 0.6) // dark refrozen patches
  mix(LEAD, cracks(x, z) * 0.62) // floe cracks
  const dust = smoothstep(0.1, 0.5, fbm(x * 0.021 - 2.1, z * 0.021 + 5.3, 2)) // wind-blown snow on the ice
  mix(FOAM, Math.max(dust * 0.42, 0.85 - 0.85 * smoothstep(2, 11, sd)))
}

/**
 * Where the review cameras stand ('enter', 'poi', 'left', 'right': camera → toward its target, world): the
 * shared forest re-rolls whenever any sector changes, so a tree could otherwise land on a lens. Only a small
 * wedge in front of each camera (5–7 m wide, 22 m long) is kept clear, too small to read as a lane.
 */
const CAMERA_SPOTS: [number, number, number, number][] = [
  [-83, 48, -117.7, 67.9],
  [-233, 119, -263.2, 145.2],
  [-137, 124, -176.8, 120.7],
  [-176, 57, -193.3, 93.0],
]
function atCamera(x: number, z: number) {
  for (const [x0, z0, x1, z1] of CAMERA_SPOTS) {
    const dx = x1 - x0, dz = z1 - z0
    const t = Math.max(0, Math.min(0.55, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
    const ex = x - x0 - dx * t, ez = z - z0 - dz * t
    const r = 5 + 4.5 * t
    if (ex * ex + ez * ez < r * r) return true
  }
  return false
}

/** Groves sheltering in the lee (landward side) of the three big moor knolls: centre and radius². */
const GROVES = BUMPS.slice(0, 3).map((k, i) => {
  const r = Math.hypot(k.x, k.z), f = (r - k.rad * (1.05 + 0.15 * i)) / r
  return { x: k.x * f, z: k.z * f, r2: (k.rad * 0.75) ** 2 }
})

export const BIOME: Biome = {
  pineTint: '#dde7ea',
  pines: (x, z, r, off) => {
    const sd = seaDist(r, off * DEG)
    if (sd > -26) return 0
    if (r > 552) return 0.18
    if (atCamera(x, z)) return 0
    // dense little groves in the knolls' lee
    for (const g of GROVES) {
      const d2 = (x - g.x) ** 2 + (z - g.z) ** 2
      if (d2 < g.r2) return 0.5 + 0.25 * (1 - d2 / g.r2)
    }
    // the moor walk and the knolls' tops: only lone, wind-bent pines, so the views along the walk stay open
    const lateral = Math.abs(r * Math.sin(off))
    if (lateral < 30 || BUMPS.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r2)) return 0.08
    // groves with open moor between them
    const grove = smoothstep(-0.12, 0.42, noise(x * 0.011 + 4.4, z * 0.011 - 2.2))
    return 0.34 * grove * (1 - smoothstep(300, 390, r))
  },
  rocks: (_x, _z, r, off) => (seaDist(r, off * DEG) > -5 ? 0 : 0.6),
  height: (x, z, r, off) => {
    const od = off * DEG
    const sd = seaDist(r, od)
    const { wl, ws, b } = shoreWidths(od, r)
    if (sd >= ws) return seaHeight(x, z, r)
    let land = landHeight(x, z, r, od, sd, b)
    const q = shoulder(r, od)
    if (q > 0) land -= edgeHill(x, z, r) * q * 0.88
    if (sd <= -wl) return land
    return land + (seaHeight(x, z, r) - land) * smoothstep(-wl, ws, sd)
  },
  color: (x, z, r, off, out: THREE.Color) => {
    const od = off * DEG
    const sd = seaDist(r, od)
    const { wl, ws, b } = shoreWidths(od, r)
    if (sd > ws * 0.6) {
      seaIceColor(x, z, sd)
      out.setRGB(cr, cg, cb)
      return
    }
    snow(x, z, out)
    cr = out.r
    cg = out.g
    cb = out.b
    // granite poking through the snow: patchy inland, solid on headlands, cliffs and the fjord walls
    const rockN = fbm(x * 0.03 + 9.1, z * 0.03 - 4.4, 2)
    const ao = Math.abs(od)
    const head = smoothstep(420, 500, r) * smoothstep(8, 12, ao)
    let rock = smoothstep(0.3, 0.6, rockN) * 0.4 + head * smoothstep(-0.25, 0.2, rockN) * 0.7
    const cliff = smoothstep(-wl - 6, -wl + 1, sd) * (1 - b)
    rock = Math.max(rock, cliff * (0.7 + 0.25 * smoothstep(-0.3, 0.3, rockN)), shoulder(r, od) * smoothstep(-0.35, 0.15, rockN) * 0.85)
    // the frozen moor: heather, straw grass and crowberry showing where the wind has thinned the snow
    const dPoi = Math.hypot(x - POI_X, z - POI_Z)
    const moor = smoothstep(-0.12, 0.25, fbm(x * 0.009 + 1.7, z * 0.009 + 8.2, 2)) * smoothstep(46, 70, dPoi) * (1 - smoothstep(-30, -12, sd))
    const n1 = noise(x * 0.06 + 3.3, z * 0.06 + 1.7)
    const n2 = noise(x * 0.025 - 6.1, z * 0.025 + 2.9)
    if (moor > 0) mix(n2 > 0.2 ? HEATHER : n2 < -0.25 ? CROWBERRY : STRAW, moor * (0.6 + 0.15 * Math.abs(n1)))
    // dune grass near the shore, in clumpy patches (on the cliff tops and the beaches, not the faces)
    const nearShore = smoothstep(-75, -18, sd) * (1 - cliff)
    const grassN = n1 * 0.6 + noise(x * 0.15, z * 0.15) * 0.4
    mix(DUNE, nearShore * smoothstep(-0.1, 0.4, grassN) * 0.75)
    mix(rock > 0.55 ? GRANITE_D : GRANITE, rock)
    // the last few degrees toward the springs: the snow thins over warm ground, rust- and ochre-stained rock
    // and black basalt, so the moor hands over to the next sector's thaw instead of stopping at a line
    const warm = (1 - smoothstep(-15.5, -11, od)) * (1 - smoothstep(-34, -14, sd))
    if (warm > 0) {
      const wn = fbm(x * 0.045 - 3.7, z * 0.045 + 6.6, 2)
      mix(PEAT, warm * (0.35 + 0.25 * smoothstep(-0.2, 0.4, n1)))
      mix(wn > 0.18 ? BASALT : wn > -0.12 ? RUST : OCHRE, warm * (0.25 + 0.5 * Math.max(rock, smoothstep(0.0, 0.5, Math.abs(wn)))))
    }
    // the beaches: grey shingle under thin snow
    if (b > 0.2 && sd > -wl) mix(SHINGLE, b * smoothstep(-wl, -wl * 0.3, sd) * 0.5)
    out.setRGB(cr, cg, cb)
  },
}
