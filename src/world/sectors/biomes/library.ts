/**
 * Biome for the library sector (4 o'clock): "Lantern Woods", an enchanted old-growth reading forest.
 *
 * A hummocky forest floor with moss and rusty leaf litter showing through thin bluish snow under the giant
 * trees (each giant stands on a low root mound), a raised mound for the Scriptorium ruins, a level dais for
 * the Cipher Stones, a root mound for the Great Tree, and a gentle ravine across the outer woods with a
 * frozen stream that widens into a small level pond. Out on the hills the floor turns to deep canopy shade.
 *
 * The sector's layout (landmark sites, the ravine, the trails and every giant tree) is defined here once —
 * pure maths, imports only util/three — so the terrain and the props in sectors/library agree exactly.
 * Sector frame: u = metres outward along the sector's centre line, v = metres clockwise across it.
 */
import { Color } from 'three'
import { type Biome, clamp, smoothstep } from './util'

// ---------------------------------------------------------------------------------------------------------
// Frame

const ANG = (4 / 12) * Math.PI * 2
/** outward unit vector of the sector */
export const OX = Math.sin(ANG), OZ = -Math.cos(ANG)
/** clockwise unit vector across the sector */
export const PX = Math.cos(ANG), PZ = Math.sin(ANG)
export const uOf = (x: number, z: number) => x * OX + z * OZ
export const vOf = (x: number, z: number) => x * PX + z * PZ
export const wX = (u: number, v: number) => u * OX + v * PX
export const wZ = (u: number, v: number) => u * OZ + v * PZ
const DEG = Math.PI / 180

export type Site = { u: number; v: number; x: number; z: number }
export const site = (u: number, v: number): Site => ({ u, v, x: wX(u, v), z: wZ(u, v) })
const polarSite = (r: number, offDeg: number) => site(r * Math.cos(offDeg * DEG), r * Math.sin(offDeg * DEG))

// ---------------------------------------------------------------------------------------------------------
// The ravine: a gentle channel across the outer woods, (u, v) centre line u = ravineU(v). Sides ≤ ~26°.

export const RAVINE = { depth: 4.2, floor: 2.5, side: 14, v0: -142, v1: 132 }
export function ravineU(v: number) {
  const w = v - 8
  return 428 + 0.0062 * w * w + 3.5 * Math.sin(w / 19) * smoothstep(10, 40, Math.abs(w))
}
/** The pond the stream widens into (its ice is perfectly level at y). */
export const POND = { u: ravineU(80) + 1.5, v: 80, r: 8.5, y: -3.95 }

/** The shared snow drifts of shape.ts (repeated here so the pond can cancel them and lie level). */
function drift(x: number, z: number) {
  return 0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)
}

/** Ravine depth (m, ≥ 0) at a point; 0 outside it. Fades out toward the sector borders. */
export function ravineDepth(u: number, v: number, off: number) {
  if (v < RAVINE.v0 || v > RAVINE.v1 || u < 395) return 0
  const uc = ravineU(v)
  const du = u - uc
  if (du > 42 || du < -42) return 0
  const s = (ravineU(v + 1) - ravineU(v - 1)) * 0.5
  const d = Math.abs(du) / Math.sqrt(1 + s * s)
  const rim = RAVINE.floor + RAVINE.side
  if (d >= rim) return 0
  const a = off < 0 ? -off : off
  const k = a < 10.5 * DEG ? 1 : smoothstep(14 * DEG, 10.5 * DEG, a)
  return RAVINE.depth * k * (1 - smoothstep(RAVINE.floor, rim, d))
}

/** Depth of the ravine or the pond's bowl (the deeper of the two). */
export function hollowDepth(u: number, v: number, off: number) {
  let dep = ravineDepth(u, v, off)
  const dx = u - POND.u, dv = v - POND.v
  const d2 = dx * dx + dv * dv
  if (d2 < 23 * 23) {
    const pd = -POND.y * (1 - smoothstep(POND.r, POND.r + 13.5, Math.sqrt(d2)))
    if (pd > dep) dep = pd
  }
  return dep
}

// ---------------------------------------------------------------------------------------------------------
// Landmark sites

export const SITES = {
  poi: site(330, 0),
  /** the lantern gate over the spoke path */
  gate: site(116, 0),
  /** Poetry Glade: benches in a ring, a reading nook */
  glade: polarSite(172, 9.5),
  /** the Scriptorium ruins on their mound (nave along v, entrance toward the path) */
  ruins: polarSite(220, -9),
  /** the ring of Cipher Stones */
  cipher: polarSite(292, 11.5),
  /** the deer meadow */
  meadow: polarSite(394, 9.5),
  /** the hollow log tunnel */
  log: polarSite(390, -9.6),
  /** owl lookout with a brass telescope on the ravine rim */
  lookout: site(415, -40),
  /** Atlas Hollow: the wishing well and a signpost */
  well: polarSite(262, -11.5),
  /** the book bridge across the ravine (deck along u) */
  bridge: site(ravineU(8), 8),
  /**
   * The Great Tree: on the spoke's line beyond the library, so from the clearing its crown rises over the
   * Lantern Gate and the library's roof at the far end of the path (the avenue below keeps that vista open).
   */
  great: site(476, 4),
  /** a second great tree up on the ridge (backdrop), off to one side so it never sits in the vista */
  ridge: polarSite(712, -9),
  pond: site(POND.u, POND.v),
}

/** The Great Tree is built at this scale (~58 m to the crown top, its hollow ~6 m across). */
export const GREAT_SCALE = 1.35

/**
 * The avenue: how far (|v|, m) from the spoke's line a tall thing must stand at u so the view from the clearing
 * down the path to the Great Tree stays open. 'giant' = trunks of the giants (their crowns overhang ~16 m),
 * 'young' = young broadleaf trees (~10 m), 'pine' = the shared pines. 0 = no limit there.
 */
export function vistaHalf(u: number, kind: 'giant' | 'young' | 'pine') {
  if (kind === 'giant') {
    if (u < 140 || u > 482) return 0
    return u < 346 ? 22 + 0.035 * (u - 140) : 30
  }
  if (kind === 'young') return u < 110 || u > 292 ? 0 : 4 + 0.07 * (u - 40)
  return u < 100 || u > 352 ? 0 : 6 + 0.07 * (u - 40)
}

/** Trails of packed snow (u, v polylines), lined with lanterns. */
export const TRAILS: { id: string; w: number; pts: [number, number][] }[] = [
  { id: 'glade', w: 2.4, pts: [[146, 1], [151, 8], [157, 15], [163, 21]] },
  { id: 'ruins', w: 2.4, pts: [[192, -1], [198, -8], [205, -14], [212, -18], [216, -21]] },
  { id: 'well', w: 2.2, pts: [[228, -26], [240, -36], [252, -44], [258, -49]] },
  { id: 'cipher', w: 2.4, pts: [[254, 1], [261, 12], [269, 25], [276, 37], [281, 46]] },
  { id: 'outer', w: 2.6, pts: [[374, 0], [388, 3], [402, 6.5], [410, 8]] },
  { id: 'great', w: 2.6, pts: [[446, 8], [452, 7.2], [458, 5.9], [464, 4.8]] },
  { id: 'west', w: 2.2, pts: [[358, -30], [366, -42], [375, -54], [383, -61], [392, -68], [401, -66], [409, -56], [413, -46]] },
  { id: 'rim', w: 2.2, pts: [[413, -46], [410, -32], [407, -18], [404, -6], [402, 5]] },
  { id: 'east', w: 2.2, pts: [[356, 30], [368, 42], [380, 52], [394, 60], [410, 68], [424, 76], [432, 79]] },
  { id: 'meadow', w: 2.0, pts: [[296, 64], [314, 66], [334, 64], [352, 60], [368, 56]] },
]

/** Distance (m) from (u, v) to the nearest trail centre line. */
export function trailDist(u: number, v: number) {
  let best = Infinity
  for (const t of TRAILS) {
    const p = t.pts
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], av = p[i][1], bx = p[i + 1][0], bv = p[i + 1][1]
      const dx = bx - ax, dv = bv - av
      const l2 = dx * dx + dv * dv
      const k = l2 > 0 ? clamp(((u - ax) * dx + (v - av) * dv) / l2) : 0
      const ex = u - (ax + dx * k), ev = v - (av + dv * k)
      const d = ex * ex + ev * ev
      if (d < best) best = d
    }
  }
  return Math.sqrt(best)
}

/** Lantern posts along the spoke path (alternating sides); their light pools are tinted into the ground. */
export const PATH_LANTERN = { u0: 126, u1: 280, step: 17, side: 3.9 }

// ---------------------------------------------------------------------------------------------------------
// The giant trees: placed here (deterministic) so each stands on its own root mound in moss.

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Giant = { x: number; z: number; u: number; v: number; s: number; kind: number; yaw: number }

/** Places a giant must keep clear of: [u, v, radius]. */
export const CLEAR: [number, number, number][] = [
  [SITES.gate.u, 0, 13],
  [SITES.glade.u, SITES.glade.v, 19],
  [SITES.ruins.u, SITES.ruins.v, 31],
  [SITES.cipher.u, SITES.cipher.v, 22],
  [SITES.meadow.u, SITES.meadow.v, 26],
  [SITES.log.u, SITES.log.v, 18],
  [SITES.lookout.u, SITES.lookout.v, 9],
  [SITES.well.u, SITES.well.v, 13],
  [SITES.great.u, SITES.great.v, 44],
  [SITES.pond.u, SITES.pond.v, 21],
  [SITES.poi.u, 0, 70],
]

export const GIANTS: Giant[] = (() => {
  const rand = rng(40417)
  const out: Giant[] = []
  const add = (u: number, v: number, s: number, kind: number) => out.push({ u, v, x: wX(u, v), z: wZ(u, v), s, kind, yaw: rand() * Math.PI * 2 })
  // a pair framing the lantern gate, then colossal trunks flanking the avenue (back far enough that their
  // crowns frame the view down the path to the Great Tree instead of closing it), old trees by the trail heads
  add(128, -17.5, 1.05, 0)
  add(131, 18, 1.0, 1)
  add(150, -23, 1.0, 1)
  add(179, -25, 0.95, 2)
  add(204, 27, 1.05, 1)
  add(236, 29, 0.95, 0)
  add(258, 32, 0.9, 2)
  add(263, -28, 1.0, 0)
  const ok = (u: number, v: number, s: number) => {
    const r = Math.hypot(u, v)
    if (r < 116 || r > 546) return false
    if (Math.abs(Math.atan2(v, u)) > 12.6 * DEG) return false
    if (u < 322 && Math.abs(v) < 12.5 + 2 * s) return false
    if (Math.abs(v) < vistaHalf(u, 'giant')) return false // the avenue to the Great Tree
    for (const [cu, cv, cr] of CLEAR) if ((u - cu) ** 2 + (v - cv) ** 2 < cr * cr) return false
    if (hollowDepth(u, v, Math.atan2(v, u)) > 0.05) return false
    if (trailDist(u, v) < 8 + 2 * s) return false
    for (const g of out) {
      const sp = 19 + 8 * (g.s + s) * 0.5
      if ((g.u - u) ** 2 + (g.v - v) ** 2 < sp * sp) return false
    }
    return true
  }
  for (let i = 0; i < 9000 && out.length < 62; i++) {
    const r = Math.sqrt(118 * 118 + rand() * (544 * 544 - 118 * 118))
    const off = (rand() * 2 - 1) * 12.6 * DEG
    const s = 0.82 + rand() * 0.36
    const u = r * Math.cos(off), v = r * Math.sin(off)
    // thinner toward the clockwise border (birch scrub by the railway)
    if (off > 8 * DEG && rand() < 0.55) continue
    if (ok(u, v, s)) add(u, v, s, Math.floor(rand() * 3))
  }
  return out
})()

// a coarse grid over the giants so height/colour look up only the trees that can touch a point
const GCELL = 32, GX0 = -40, GZ0 = -80, GNX = 26, GNZ = 24
const GGRID: number[][] = Array.from({ length: GNX * GNZ }, () => [])
GIANTS.forEach((g, i) => {
  const reach = 16 * g.s
  for (let cx = Math.floor((g.x - reach - GX0) / GCELL); cx <= Math.floor((g.x + reach - GX0) / GCELL); cx++)
    for (let cz = Math.floor((g.z - reach - GZ0) / GCELL); cz <= Math.floor((g.z + reach - GZ0) / GCELL); cz++)
      if (cx >= 0 && cx < GNX && cz >= 0 && cz < GNZ) GGRID[cx * GNZ + cz].push(i)
})
function giantsNear(x: number, z: number) {
  const cx = Math.floor((x - GX0) / GCELL), cz = Math.floor((z - GZ0) / GCELL)
  if (cx < 0 || cx >= GNX || cz < 0 || cz >= GNZ) return null
  return GGRID[cx * GNZ + cz]
}

// ---------------------------------------------------------------------------------------------------------
// Noise (integer-hash value noise: no trig per sample)

function hash(x: number, z: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}

// ---------------------------------------------------------------------------------------------------------
// Height

const RU = SITES.ruins, GT = SITES.great, CI = SITES.cipher, ME = SITES.meadow, WE = SITES.well, RI = SITES.ridge, GL = SITES.glade

function height(x: number, z: number, r: number, off: number) {
  const u = x * OX + z * OZ, v = x * PX + z * PZ
  // hummocky forest floor: soft mounds and hollows
  let hum = vnoise(x * 0.036 + 11.3, z * 0.036 - 4.1) * 1.15 + vnoise(x * 0.09 - 2.7, z * 0.09 + 8.9) * 0.4
  // keep the spoke path corridor gentle
  if (u < 330) {
    const a = v < 0 ? -v : v
    if (a < 15) hum *= 0.3 + 0.7 * smoothstep(4, 15, a)
  }
  let h = 0
  let flat = 1 // how much of the hummocks survive
  // the Scriptorium mound
  let dx = u - RU.u, dv = v - RU.v
  let d2 = dx * dx + dv * dv
  if (d2 < 32 * 32) {
    const d = Math.sqrt(d2)
    h += 2.2 * (1 - smoothstep(14, 31, d))
    flat *= smoothstep(12, 20, d)
  }
  // the Great Tree's root mound (level where the hollow is)
  dx = u - GT.u
  dv = v - GT.v
  d2 = dx * dx + dv * dv
  if (d2 < 34 * 34) {
    const d = Math.sqrt(d2)
    h += 2.2 * (1 - smoothstep(11, 33, d))
    flat *= smoothstep(10, 20, d)
  }
  // the Cipher Stones' level dais
  dx = u - CI.u
  dv = v - CI.v
  d2 = dx * dx + dv * dv
  if (d2 < 22 * 22) {
    const d = Math.sqrt(d2)
    h += 0.35 * (1 - smoothstep(12, 15, d))
    flat *= smoothstep(13, 21, d)
  }
  // Poetry Glade: a level clearing
  dx = u - GL.u
  dv = v - GL.v
  d2 = dx * dx + dv * dv
  if (d2 < 22 * 22) {
    const d = Math.sqrt(d2)
    h += 0.6 * (1 - smoothstep(10, 20, d))
    flat *= smoothstep(9, 20, d)
  }
  // the deer meadow: smoother
  dx = u - ME.u
  dv = v - ME.v
  d2 = dx * dx + dv * dv
  if (d2 < 26 * 26) flat *= 0.35 + 0.65 * smoothstep(10, 26, Math.sqrt(d2))
  // Atlas Hollow: a soft dell around the wishing well
  dx = u - WE.u
  dv = v - WE.v
  d2 = dx * dx + dv * dv
  if (d2 < 20 * 20) {
    const d = Math.sqrt(d2)
    h -= 1.1 * (1 - smoothstep(5, 19, d))
    flat *= smoothstep(4, 12, d)
  }
  // giant trees stand on low root mounds
  const near = giantsNear(x, z)
  if (near) {
    for (let i = 0; i < near.length; i++) {
      const g = GIANTS[near[i]]
      const ex = x - g.x, ez = z - g.z
      const R = 9.5 * g.s
      const e2 = ex * ex + ez * ez
      if (e2 < R * R) {
        const t = 1 - e2 / (R * R)
        h += 0.95 * g.s * t * t
      }
    }
  }
  // the ravine and its pond
  if (u > 395) {
    const rd = hollowDepth(u, v, off)
    if (rd > 0) {
      flat *= 1 - smoothstep(0.3, 2.5, rd)
      h -= rd
      dx = u - POND.u
      dv = v - POND.v
      d2 = dx * dx + dv * dv
      if (d2 < (POND.r + 3) * (POND.r + 3)) {
        // the pond lies exactly level: cancel the drifts and the hummocks in its bowl
        const k = 1 - smoothstep(POND.r, POND.r + 3, Math.sqrt(d2))
        const want = POND.y - drift(x, z)
        const cur = h + hum * flat
        return cur + (want - cur) * k
      }
    }
  }
  // out on the hills: canopy-covered knolls in tiers, and the ridge the second great tree stands on
  if (r > 548) {
    const k = smoothstep(548, 600, r)
    h += k * (vnoise(x * 0.016 + 3.3, z * 0.016 + 1.7) * 6 + vnoise(x * 0.05, z * 0.05) * 1.6)
    dx = u - RI.u
    dv = v - RI.v
    d2 = dx * dx + dv * dv
    if (d2 < 60 * 60) h += 9 * (1 - smoothstep(10, 60, Math.sqrt(d2)))
  }
  return h + hum * flat
}

// ---------------------------------------------------------------------------------------------------------
// Colour

/** The far giants stand in tiers up the hills, with bare snow between: [r0, r1] of each tier. */
export const FAR_BANDS: [number, number][] = [
  [566, 622],
  [664, 724],
  [784, 852],
]

const C_SNOW = new Color('#e3ebf4')
const C_SNOW2 = new Color('#f0f4fa')
const C_SAGE = new Color('#78a458')
const C_SAGE2 = new Color('#6c9858')
const C_MOSS = new Color('#3f7048')
const C_TEAL = new Color('#3b5d3c')
const C_RUST = new Color('#8a5536')
const C_DAMP = new Color('#434c3e')
const C_AMBER = new Color('#ffc477')
const C_STONE = new Color('#a3a196')
const C_SHADE = new Color('#5b7a72')
const _m = new Color()

/** 0..1: how much a point lies under a giant tree's canopy (moss, leaf litter). */
function canopy(x: number, z: number) {
  const near = giantsNear(x, z)
  if (!near) return 0
  let c = 0
  for (let i = 0; i < near.length; i++) {
    const g = GIANTS[near[i]]
    const d = Math.hypot(x - g.x, z - g.z)
    const k = 1 - smoothstep(4 * g.s, 15 * g.s, d)
    if (k > c) c = k
  }
  return c
}

function color(x: number, z: number, r: number, off: number, out: Color) {
  const u = x * OX + z * OZ, v = x * PX + z * PZ
  const n1 = vnoise(x * 0.04 + 5.1, z * 0.04 - 2.2)
  out.copy(C_SNOW).lerp(C_SNOW2, 0.5 + 0.5 * n1)
  const cover = smoothstep(104, 140, r) // the clearing's snow gives way to the woods
  // moss showing through the thin snow in patches everywhere, deep moss and teal shade under the giants
  const can = canopy(x, z)
  const n2 = vnoise(x * 0.028 - 7.7, z * 0.028 + 3.9)
  const n3 = vnoise(x * 0.09 + 2.3, z * 0.09 - 4.1)
  const wm = smoothstep(-0.55, 0.05, n2 + 0.35 * n3)
  let dust = 0.15 + 0.78 * wm
  let deep = 0.55 * can
  if (u < 330) {
    const a = v < 0 ? -v : v
    if (a < 8) {
      const k = 0.2 + 0.8 * smoothstep(2.6, 8, a)
      dust *= k
      deep *= k
    }
  }
  if (trailDist(u, v) < 3.5) {
    dust *= 0.5
    deep *= 0.5
  }
  const tint = 0.5 + 0.5 * vnoise(x * 0.05 + 13, z * 0.05 - 9)
  _m.copy(C_SAGE).lerp(C_SAGE2, tint)
  out.lerp(_m, dust * cover)
  _m.copy(C_MOSS).lerp(C_TEAL, tint)
  out.lerp(_m, deep * cover)
  // rusty leaf litter in drifts (mostly where the moss isn't, so the two don't mix to mud)
  const lit = smoothstep(0.15, 0.55, vnoise(x * 0.055 + 31, z * 0.055 + 17)) * (1 - 0.75 * wm) * cover
  out.lerp(C_RUST, lit * 0.72)
  // pale stone around the ruins
  const rx = u - RU.u, rv = v - RU.v
  const rd2 = rx * rx + rv * rv
  if (rd2 < 26 * 26) out.lerp(C_STONE, 0.4 * (1 - smoothstep(10, 26, Math.sqrt(rd2))))
  // the damp, dark ravine floor
  if (u > 395) {
    const rd = hollowDepth(u, v, off)
    if (rd > 0) out.lerp(C_DAMP, Math.min(1, rd / RAVINE.depth) * 0.6)
  }
  // warm pools of lantern light along the spoke path
  if (u > PATH_LANTERN.u0 - 8 && u < PATH_LANTERN.u1 + 8) {
    const a = v < 0 ? -v : v
    if (a < 12) {
      const k = Math.round((u - PATH_LANTERN.u0) / PATH_LANTERN.step)
      if (k >= 0) {
        const lu = PATH_LANTERN.u0 + k * PATH_LANTERN.step
        const lv = k % 2 ? PATH_LANTERN.side : -PATH_LANTERN.side
        const d = Math.hypot(u - lu, v - lv)
        if (d < 7) out.lerp(C_AMBER, 0.3 * (1 - smoothstep(0.5, 7, d)))
      }
    }
  }
  // the hills: deep canopy shade under the tiers of far giants, bare snow between the tiers
  if (r > 540) {
    let band = 0
    for (const [a, b] of FAR_BANDS) {
      const k = smoothstep(a - 14, a + 6, r) * (1 - smoothstep(b - 6, b + 14, r))
      if (k > band) band = k
    }
    out.lerp(C_SHADE, 0.62 * smoothstep(540, 575, r) * band * (0.75 + 0.25 * n2))
  }
}

// ---------------------------------------------------------------------------------------------------------
// Shared forest and boulders

function clearAt(u: number, v: number, off: number) {
  for (const [cu, cv, cr] of CLEAR) if ((u - cu) ** 2 + (v - cv) ** 2 < cr * cr) return true
  if (hollowDepth(u, v, off) > 0.2) return true
  return trailDist(u, v) < 4.5
}

function pines(x: number, z: number, r: number, off: number) {
  const u = uOf(x, z), v = vOf(x, z)
  const fir = smoothstep(-8.5 * DEG, -13.5 * DEG, off) // dark alpine firs mingle in toward the ski slopes
  if (r > 552) {
    // a clear ring round the ridge tree
    if ((u - RI.u) ** 2 + (v - RI.v) ** 2 < 42 * 42) return 0
    return 0.08 + 0.3 * fir
  }
  if (clearAt(u, v, off)) return 0
  // the giants and young broadleaf are the real forest: only a stray pine near the path, none in the avenue
  if (Math.abs(v) < vistaHalf(u, 'pine')) return fir * 0.5
  let d = r < 300 && off > -10 * DEG ? 0.02 : 0.1
  d += 0.62 * fir * smoothstep(150, 210, r)
  d *= 1 - 0.8 * smoothstep(8 * DEG, 12 * DEG, off) // birch scrub toward the railway instead
  return d
}

function rocks(x: number, z: number, r: number, off: number) {
  const u = uOf(x, z), v = vOf(x, z)
  if (r > 552) return 0.3
  return clearAt(u, v, off) ? 0 : 0.4
}

export const BIOME: Biome = { pines, rocks, pineTint: '#c2dfd6', height, color }
