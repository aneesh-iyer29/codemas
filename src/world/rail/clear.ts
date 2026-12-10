/**
 * The rail corridor's clearance test for props placed by hand or by scatter (train.md §4.3; FEATURES.md §2.13): the
 * test `__codemas.rail.conflicts(6)` makes, for the corridor passes in the sector layouts. Pure: route.ts only.
 *
 * - `railClear(x, z, rho)`: a prop whose footprint fits in the square of half-size `rho` round (x, z) stands 6 m or
 *   more from the centreline, out of every halt reserve (the platform side, d up to 11 m along a platform) and out of
 *   Central's footprint. `rho` is the geometry's largest xz reach from its origin times the item's scale (a rotated
 *   footprint always fits in that square), so the test is never looser than the survey's axis-aligned boxes.
 * - `shapeClear(s)`: the same for a collider shape, measured as the survey measures colliders (a box by the length of
 *   its xz half extents, a cylinder or ball by its radius).
 * - `keepClear(list, rho)`: a list's items that pass `railClear`, for families without colliders.
 * - `boxClear(x0, z0, x1, z1)`, `itemBox`, `itemClear(it, box)`, `keepItems(list, box)`: the tighter test for an item,
 *   made the way the survey makes it: the item's own geometry box (`box`: local x0, x1, z0, z1 at scale 1), turned and
 *   scaled with the item, then the world box round that, sampled at its corners, edges and centre and every 1.5 m.
 *
 * Scatter that goes through `scatterWedge` already loses its points within 4.5 m of the line (and inside a reserve);
 * these tests take the rest of a prop's footprint out to the survey's 6 m.
 */
import { railBlocked, trackCoords } from './route'

/** The survey width: nothing but the railway's own parts within this many metres of the centreline. */
export const RAIL_CLEAR = 6
/** Radii (m) the line, the halt reserves and Central's footprint all fall within. */
const BAND_LO = 170, BAND_HI = 340
const tc = { s: 0, d: 0 }

/** True when a footprint of half-size `rho` round (x, z) keeps `w` m from the centreline and out of every reserve. */
export function railClear(x: number, z: number, rho = 0, w = RAIL_CLEAR): boolean {
  const r = Math.hypot(x, z)
  if (r + rho * 1.5 < BAND_LO || r - rho * 1.5 > BAND_HI) return true
  // sample the square no more than 1.5 m apart (the line's keep-out is 6 m, so nothing slips between samples)
  const n = rho > 0 ? Math.max(2, Math.ceil((2 * rho) / 1.5)) : 0
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const px = n ? x - rho + (2 * rho * i) / n : x, pz = n ? z - rho + (2 * rho * j) / n : z
      trackCoords(px, pz, tc)
      if (Math.abs(tc.d) < w) return false
      if (railBlocked(px, pz, 0)) return false
    }
  return true
}

/** A collider shape as the sector layouts write them (scatter.tsx `Shape`). */
type ShapeLike = { kind: string; x: number; z: number; hx?: number; hz?: number; r?: number }

/** True when a collider keeps `w` m from the centreline and out of every reserve (the survey's collider test). */
export function shapeClear(s: ShapeLike, w = RAIL_CLEAR): boolean {
  const ext = s.kind === 'box' ? Math.hypot(s.hx ?? 0, s.hz ?? 0) : (s.r ?? 0)
  const r = Math.hypot(s.x, s.z)
  if (r + ext < BAND_LO || r - ext > BAND_HI) return true
  trackCoords(s.x, s.z, tc)
  if (Math.abs(tc.d) - ext < w) return false
  return !railBlocked(s.x, s.z, ext)
}

/** The items of a collider-free family whose footprint (`rho` times each item's scale) is clear of the line. */
export function keepClear<T extends { x: number; z: number; s?: number; sx?: number; sz?: number }>(list: T[], rho: number): T[] {
  return list.filter((it) => railClear(it.x, it.z, rho * Math.max(it.s ?? 1, it.sx ?? it.s ?? 1, it.sz ?? it.s ?? 1)))
}

/** True when an xz box keeps `w` m from the centreline (and doesn't straddle it) and out of every reserve. */
export function boxClear(x0: number, z0: number, x1: number, z1: number, w = RAIL_CLEAR): boolean {
  const nx = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0, nz = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0
  if (Math.hypot(nx, nz) > BAND_HI || Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) < BAND_LO) return true
  const n = 2 * Math.max(1, Math.ceil(Math.max(x1 - x0, z1 - z0) / 3))
  let sign = 0
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * j) / n
      trackCoords(x, z, tc)
      if (Math.abs(tc.d) < w || railBlocked(x, z, 0)) return false
      const sg = Math.sign(tc.d)
      if (sign && sg && sg !== sign) return false
      if (sg) sign = sg
    }
  return true
}

/** A geometry's local xz box at scale 1: x0, x1, z0, z1. */
export type LocalBox = readonly [number, number, number, number]
type ItemLike = { x: number; z: number; ry?: number; s?: number; sx?: number; sz?: number }

/** The world xz box (x0, z0, x1, z1) round an instanced item whose geometry spans `b`, `pad` metres over. */
export function itemBox(it: ItemLike, b: LocalBox, pad = 0.1): [number, number, number, number] {
  const sx = it.sx ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1
  const c = Math.cos(it.ry ?? 0), sn = Math.sin(it.ry ?? 0)
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const lx of [b[0] * sx, b[1] * sx])
    for (const lz of [b[2] * sz, b[3] * sz]) {
      const x = it.x + lx * c + lz * sn, z = it.z - lx * sn + lz * c
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
  return [x0 - pad, z0 - pad, x1 + pad, z1 + pad]
}

/** True when an instanced item whose geometry spans `b` keeps clear of the corridor (`pad`: extra metres round it). */
export function itemClear(it: ItemLike, b: LocalBox, w = RAIL_CLEAR, pad = 0.1): boolean {
  const [x0, z0, x1, z1] = itemBox(it, b, pad)
  return boxClear(x0, z0, x1, z1, w)
}

/** The items of a list whose geometry box `b` keeps clear of the corridor. */
export function keepItems<T extends ItemLike>(list: T[], b: LocalBox): T[] {
  return list.filter((it) => itemClear(it, b))
}
