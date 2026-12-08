/**
 * Biome for the castle sector (11 o'clock): the Frost Kingdom. Icy blue-white snowfields polished by the wind,
 * a glacier that pours out of the hills (a carved valley with a 9 m ice front) and spreads over the outer
 * sector as four broad terraces (2–2.8 m risers, faced with ice columns by the sector, with gentle ramps), a few
 * shallow crevasses (walkable floors, ramped ends), ice mounds (one is the penguins' slide) and dead-flat
 * courts for the sculpture ring, the labyrinth, the skating lane and the crystal spires.
 *
 * Everything is described in the sector's polar frame (r from the tree, offDeg clockwise from the centre line)
 * and exported, so the sector dresses exactly what the terrain shapes. Pure: imports only ./util and three.
 */
import { Color } from 'three'
import { type Biome, clamp, edgeHill, fbm, noise, smoothstep } from './util'

const A = (11 / 12) * Math.PI * 2
const D2R = Math.PI / 180
export const R2D = 180 / Math.PI

/** World [x, z] at radius r, `offDeg` degrees clockwise from the 11 o'clock centre line. */
export function at(r: number, offDeg: number): [number, number] {
  const a = A + offDeg * D2R
  return [Math.sin(a) * r, -Math.cos(a) * r]
}
/** Outward (radial) and clockwise (lateral) unit vectors of the sector's centre line. */
export const OUT: [number, number] = [Math.sin(A), -Math.cos(A)]
export const CW: [number, number] = [Math.cos(A), Math.sin(A)]

/** The shared snow drifts shape.ts adds everywhere (replicated so flat courts can cancel them exactly). */
const drift = (x: number, z: number) => 0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)

// ---------------------------------------------------------------------------------------------------------
// Sites (world x, z), shared with the sector

type Site = { r: number; off: number; x: number; z: number }
const site = (r: number, off: number): Site => {
  const [x, z] = at(r, off)
  return { r, off, x, z }
}
export const SITES = {
  arch: site(200, 0),
  court: site(238, 9.5),
  labyrinth: site(262, -10),
  spires: site(452, -5),
  crown: site(433, -4.6),
  sleigh: site(477, 8.5),
  sword: site(152, 5),
  picnic: site(160, -8.6),
  penguins: site(225, -9.5),
  workbench: site(221, 12.2),
  laneA: site(377, -10),
  laneB: site(423, -11.3),
  toe: site(578, 1),
}

// ---------------------------------------------------------------------------------------------------------
// Glacier terraces (outer sector): risers bulge toward the tree where the glacier tongue flows (off ≈ +2°)

export const TERRACE = {
  S: [438, 472, 506, 540],
  H: [2.0, 2.4, 2.6, 2.8],
  /** riser width (m) where it is a step; ramps widen it to W + 24 */
  W: 4.5,
  /** ramp centres (offDeg) per step */
  ramps: [
    [-5.4, 10.2],
    [-1.2, 12.0],
    [-10.4, 4.4],
    [-3.6, 8.8],
  ],
}
export const bulge = (offDeg: number) => 26 * (1 - smoothstep(0, 12, Math.abs(offDeg - 2)))
/** Radius of riser k's centre line at offDeg. */
export const riserR = (k: number, offDeg: number) => TERRACE.S[k] - bulge(offDeg) + 4 * Math.sin(offDeg * 0.31 + k * 1.7)
/** 0..1, how much riser k is a ramp at offDeg. */
export function rampAt(k: number, offDeg: number) {
  let m = 0
  for (const p of TERRACE.ramps[k]) m = Math.max(m, 1 - smoothstep(2, 5.5, Math.abs(offDeg - p)))
  return m
}
export const riserW = (k: number, offDeg: number) => TERRACE.W + 24 * rampAt(k, offDeg)

/** The terrace part of the height at (r, offDeg), and (via `ice`) how much the point is on a bare riser face. */
const _t = { h: 0, ice: 0 }
function terraces(r: number, offDeg: number) {
  _t.h = 0
  _t.ice = 0
  if (r < 392) return _t
  const b = bulge(offDeg)
  for (let k = 0; k < 4; k++) {
    const rr = TERRACE.S[k] - b + 4 * Math.sin(offDeg * 0.31 + k * 1.7)
    const d = r - rr
    if (d < -20) break
    let ramp = 0
    for (const p of TERRACE.ramps[k]) {
      const q = 1 - smoothstep(2, 5.5, Math.abs(offDeg - p))
      if (q > ramp) ramp = q
    }
    const w = TERRACE.W + 24 * ramp
    const t = d / w + 0.5
    _t.h += TERRACE.H[k] * (t <= 0 ? 0 : t >= 1 ? 1 : t)
    if (t > -0.6 && t < 1.25) _t.ice = Math.max(_t.ice, (1 - ramp) * (1 - Math.abs(t - 0.35) / 0.9))
  }
  return _t
}

// ---------------------------------------------------------------------------------------------------------
// Crevasses: shallow trenches (floor half-width 2.6 m, walls to 5 m, ramped ends)

export type Crevasse = { pts: [number, number][]; seg: { ax: number; az: number; dx: number; dz: number; len: number; s0: number }[]; len: number; depth: number; box: [number, number, number, number]; bridge?: number }
function crevasse(pts: [number, number][], depth: number, bridge?: number): Crevasse {
  const w = pts.map(([r, o]) => at(r, o))
  let s = 0
  const seg = w.slice(0, -1).map(([ax, az], i) => {
    const [bx, bz] = w[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const g = { ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, s0: s }
    s += len
    return g
  })
  const xs = w.map((p) => p[0]), zs = w.map((p) => p[1])
  return { pts: w, seg, len: s, depth, box: [Math.min(...xs) - 6, Math.max(...xs) + 6, Math.min(...zs) - 6, Math.max(...zs) + 6], bridge }
}
export const CREVASSES: Crevasse[] = [
  crevasse([[160, 5.4], [176, 8.4], [194, 11.6]], 1.8, 0.5), // near the sword, bridged by the footpath to the court
  crevasse([[268, 6.9], [284, 9.6], [299, 12.3]], 1.8), // beyond the court (a chest is frozen in its floor)
  crevasse([[391, -8.6], [394, -3.6], [398, 1.0]], 1.7, 0.55), // behind the castle, bridged on the way to the spires
  crevasse([[516, -5.5], [497, 2], [513, 9.2]], 1.9, 0.5), // across the third terrace
]
export const CREV_FLOOR = 2.6
export const CREV_WALL = 5.0
/** Nearest point on a crevasse: distance d (m) and arc length s (m), or d = Infinity outside its box. */
const _cq = { d: Infinity, s: 0 }
export function crevasseQuery(c: Crevasse, x: number, z: number) {
  _cq.d = Infinity
  if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) return _cq
  for (const g of c.seg) {
    const px = x - g.ax, pz = z - g.az
    let t = px * g.dx + pz * g.dz
    t = t < 0 ? 0 : t > g.len ? g.len : t
    const ex = px - g.dx * t, ez = pz - g.dz * t
    const d = Math.sqrt(ex * ex + ez * ez)
    if (d < _cq.d) {
      _cq.d = d
      _cq.s = g.s0 + t
    }
  }
  return _cq
}
/** Depth (m, positive) of a crevasse at a point. */
export function crevasseDepth(c: Crevasse, x: number, z: number) {
  const q = crevasseQuery(c, x, z)
  if (q.d >= CREV_WALL) return 0
  const ends = smoothstep(0, 10, q.s) * smoothstep(0, 10, c.len - q.s)
  return c.depth * ends * (1 - smoothstep(CREV_FLOOR, CREV_WALL, q.d))
}

// ---------------------------------------------------------------------------------------------------------
// Ice mounds and flat courts

type Mound = { x: number; z: number; R: number; H: number }
const mound = (r: number, off: number, R: number, H: number): Mound => {
  const [x, z] = at(r, off)
  return { x, z, R, H }
}
export const MOUNDS: Mound[] = [
  mound(225, -9.5, 17, 4.0), // the penguins' slide
  mound(152, 5, 7, 0.9), // the sword's knoll
  mound(126, -11, 12, 2.0),
  mound(141, 11.2, 10, 1.5),
  mound(345, 12, 13, 2.4),
  mound(292, -13.3, 11, 2.2),
  mound(362, -12.6, 10, 1.8),
  mound(206, 12.6, 8, 1.4),
]

type Flat = { x: number; z: number; bx: number; bz: number; R: number; B: number; level: number }
/** A flat court: a disc (or a capsule from (x, z) to (bx, bz)) of radius R, blending out over B m, held at `level`. */
const flat = (a: Site, R: number, B: number, level = 0, b?: Site): Flat => ({ x: a.x, z: a.z, bx: (b ?? a).x, bz: (b ?? a).z, R, B, level })
export const FLATS: Flat[] = [
  flat(SITES.court, 16, 9),
  flat(SITES.labyrinth, 18, 9),
  flat(SITES.arch, 14, 8),
  flat(SITES.laneA, 6.5, 7, 0, SITES.laneB),
  flat(SITES.spires, 16, 11, 2.0),
  flat(SITES.crown, 5, 6, 2.0),
  flat(SITES.sleigh, 7, 6, 4.4),
  flat(SITES.picnic, 7, 6),
  flat(SITES.workbench, 5, 5),
]
function flatAt(f: Flat, x: number, z: number) {
  let px = x - f.x, pz = z - f.z
  if (f.bx !== f.x || f.bz !== f.z) {
    const dx = f.bx - f.x, dz = f.bz - f.z
    const l2 = dx * dx + dz * dz
    let t = (px * dx + pz * dz) / l2
    t = t < 0 ? 0 : t > 1 ? 1 : t
    px -= dx * t
    pz -= dz * t
  }
  const d2 = px * px + pz * pz
  const o = f.R + f.B
  if (d2 > o * o) return 0
  return 1 - smoothstep(f.R, o, Math.sqrt(d2))
}

// ---------------------------------------------------------------------------------------------------------
// The glacier in the hills (backdrop): a tongue of ice that bends right and back as it climbs, widening from
// 3.2° at its lobed 9.5 m ice front (r ≈ 568–584) to 6° at the ridge, crowned (convex across its width) and
// carved into the hills, which close in as walls over 3° on either side.

export const VALLEY = { toeR0: 571, toeR1: 584, toeH: 9.5, carve: 0.42, crown: 2.6, wall: 3 }
/** The glacier's centre line (offDeg) at radius r. */
export const valleyOff = (r: number) => 1 + 3 * Math.sin(Math.max(0, r - 570) / 90)
/** Half-width (deg) of the glacier's ice at radius r. */
export const valleyHalf = (r: number) => 3.2 + 2.8 * smoothstep(575, 840, r)
/** How far (m) the ice front's three lobes push toward the tree at offDeg. */
export const toeLobe = (offDeg: number) => 2.8 * Math.pow(0.5 + 0.5 * Math.cos((offDeg - 1) * 1.95), 1.5)
/** 0..1: on the glacier (1) through its walls (0) at (r, offDeg). */
export function valleyMask(offDeg: number, r: number) {
  const h = valleyHalf(r)
  return 1 - smoothstep(h, h + VALLEY.wall, Math.abs(offDeg - valleyOff(r)))
}

// ---------------------------------------------------------------------------------------------------------

/** Height the biome adds at a point (exported for the sector's own sampling). */
export function castleHeight(x: number, z: number, r: number, off: number) {
  const od = off * R2D
  let h = 0
  // gentle swells, quieter beside the spoke path
  const lat = Math.abs(r * Math.sin(off))
  const quiet = r < 320 ? 0.25 + 0.75 * smoothstep(4, 18, lat) : 1
  h += 0.7 * fbm(x * 0.021 + 3.1, z * 0.021 - 1.7, 2) * quiet

  // terraces (outer)
  if (r > 392) h += terraces(r, od).h

  // mounds
  for (let i = 0; i < MOUNDS.length; i++) {
    const m = MOUNDS[i]
    const dx = x - m.x, dz = z - m.z
    const d2 = dx * dx + dz * dz
    if (d2 < m.R * m.R) {
      const u = 1 - d2 / (m.R * m.R)
      h += m.H * u * u
    }
  }

  // crevasses
  for (let i = 0; i < CREVASSES.length; i++) {
    const c = CREVASSES[i]
    if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) continue
    h -= crevasseDepth(c, x, z)
  }

  // flat courts: everything (and the shared drifts) held at the court's level
  for (let i = 0; i < FLATS.length; i++) {
    const f = FLATS[i]
    const k = flatAt(f, x, z)
    if (k > 0) h += (f.level - drift(x, z) - h) * k
  }

  // the glacier and its lobed ice front, in the hills
  if (r > 548) {
    const vm = valleyMask(od, r)
    if (vm > 0) {
      const lobe = toeLobe(od)
      const d = (od - valleyOff(r)) / valleyHalf(r)
      const crown = VALLEY.crown * smoothstep(586, 660, r) * Math.max(0, 1 - d * d)
      h += vm * (VALLEY.toeH * smoothstep(VALLEY.toeR0 - lobe, VALLEY.toeR1 - lobe, r) + crown - VALLEY.carve * edgeHill(x, z, r))
    }
  }
  return h
}

// ---------------------------------------------------------------------------------------------------------
// Colour (linear RGB, mixed in place)

const lin = (hex: string) => {
  const c = new Color(hex)
  return [c.r, c.g, c.b] as const
}
const SNOW = lin('#d2e7f6')
const POLISH = lin('#e9f5fd')
const STREAK = lin('#b2d4ee')
const SCOUR = lin('#a3d0ee')
const LILAC = lin('#c7bdf0')
const GLACIER = lin('#8fd0ec')
const DEEP = lin('#3f8fc6')
const CYAN = lin('#b4f2ff')
const CREV = lin('#2c6fb0')
const VALLEY_ICE = lin('#cfe9f7')
const OGIVE = lin('#9fd0ea')
const CLIFF = lin('#80b6de')
const HILL = lin('#e9eefa')
let cr = 0, cg = 0, cb = 0
const mix = (c: readonly [number, number, number], t: number) => {
  if (t <= 0) return
  if (t > 1) t = 1
  cr += (c[0] - cr) * t
  cg += (c[1] - cg) * t
  cb += (c[2] - cb) * t
}
/** wind (from the hills toward the clearing), for the polished streaks and the sastrugi */
export const WIND: [number, number] = (() => {
  const x = 0.62, z = 0.78, l = Math.hypot(x, z)
  return [x / l, z / l]
})()

const CRYSTAL_GLOWS = [SITES.spires, SITES.sword, SITES.court, SITES.crown].map((s) => ({ x: s.x, z: s.z }))

function color(x: number, z: number, r: number, off: number, out: Color) {
  const od = off * R2D
  cr = SNOW[0]
  cg = SNOW[1]
  cb = SNOW[2]
  // polished and wind-streaked snow
  const n = noise(x * 0.019 + 7.3, z * 0.019 - 2.1)
  mix(POLISH, 0.5 + 0.5 * n)
  const a = x * WIND[0] + z * WIND[1], b = x * WIND[1] - z * WIND[0]
  const st = noise(a * 0.011, b * 0.075)
  mix(STREAK, smoothstep(0.15, 0.7, st) * 0.85)
  // wind-scoured patches of blue ice showing through
  const sc = noise(x * 0.034 - 5.2, z * 0.034 + 9.4)
  mix(SCOUR, smoothstep(0.38, 0.62, sc) * 0.7 * (1 - smoothstep(548, 580, r)))
  // lilac in the hollows of the swells
  const sw = fbm(x * 0.021 + 3.1, z * 0.021 - 1.7, 2)
  mix(LILAC, smoothstep(-0.15, -0.55, sw) * 0.45)

  if (r > 392 && r < 560) {
    const t = terraces(r, od)
    if (t.ice > 0) {
      mix(GLACIER, t.ice * 1.1)
      mix(DEEP, (t.ice - 0.55) * 1.2)
    }
  }
  for (let i = 0; i < CREVASSES.length; i++) {
    const c = CREVASSES[i]
    if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) continue
    const q = crevasseQuery(c, x, z)
    if (q.d < CREV_WALL + 3) {
      const ends = smoothstep(0, 10, q.s) * smoothstep(0, 10, c.len - q.s)
      mix(GLACIER, (1 - smoothstep(CREV_FLOOR, CREV_WALL + 3, q.d)) * ends)
      mix(CREV, (1 - smoothstep(CREV_FLOOR - 0.5, CREV_WALL, q.d)) * ends * 0.85)
    }
  }
  // a faint cyan sheen around the crystal places
  for (let i = 0; i < CRYSTAL_GLOWS.length; i++) {
    const g = CRYSTAL_GLOWS[i]
    const d2 = (x - g.x) ** 2 + (z - g.z) ** 2
    if (d2 < 1600) mix(CYAN, (1 - Math.sqrt(d2) / 40) * 0.55)
  }
  // the hills: the glacier in its valley (with ogive bands), ice cliffs on the walls, frosted slopes around
  if (r > 548) {
    const hill = smoothstep(548, 640, r)
    mix(HILL, hill * 0.55)
    const vm = valleyMask(od, r)
    if (vm > 0) {
      const ogive = 0.5 + 0.5 * Math.sin(r * 0.21 - Math.abs(od - valleyOff(r)) * 0.9)
      mix(VALLEY_ICE, vm * smoothstep(560, 590, r))
      mix(OGIVE, vm * smoothstep(575, 600, r) * ogive * 0.7)
      const wall = vm * (1 - vm) * 4
      mix(CLIFF, wall * smoothstep(575, 620, r))
    }
  }
  out.setRGB(clamp(cr), clamp(cg), clamp(cb))
}

// ---------------------------------------------------------------------------------------------------------
// Forest: a light sprinkle of frosted pines (the sector grows its own rime trees), none on the courts,
// terraces, crevasses or in the glacier valley; frosted pines on the hill flanks.

const KEEP_CLEAR = [SITES.arch, SITES.court, SITES.labyrinth, SITES.spires, SITES.sleigh, SITES.sword, SITES.picnic, SITES.penguins, SITES.workbench]
function clear(x: number, z: number, pad: number) {
  for (const s of KEEP_CLEAR) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (pad + 20) ** 2) return true
  for (const c of CREVASSES) if (crevasseQuery(c, x, z).d < CREV_WALL + pad) return true
  for (const f of FLATS) if (flatAt(f, x, z) > 0) return true
  return false
}
function pines(x: number, z: number, r: number, off: number) {
  const od = off * R2D
  // a thin sprinkle on the hills (the sector dresses them with its own rime trees and crystals), none near the ice
  if (r > 556) return 0.05 * (1 - valleyMask(od - Math.sign(od - valleyOff(r)) * 3, r))
  if (r > 392 && terraces(r, od).ice > 0.2) return 0
  if (clear(x, z, 4)) return 0
  // only a fringe of frosted pines along the borders; the kingdom grows its own rime trees
  return Math.abs(od) > 12.2 && r > 212 ? 0.06 : 0
}
function rocks(x: number, z: number, r: number, off: number) {
  if (r > 400 || clear(x, z, 2)) return 0
  // pink-grey granite scree creeps in toward the Rushmore border
  return off > 0.19 ? 0.22 : 0
}

export const BIOME: Biome = {
  pines,
  rocks,
  pineTint: '#d6eaff',
  height: castleHeight,
  color,
}
