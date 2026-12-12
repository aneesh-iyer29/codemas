/**
 * The pocket's lattice (tesseract.md §4), pocket-local: rooms are copies of the reading room, solid from outside (their
 * walls are 0.5 m-deep bookcases), repeating every P. You float in the gaps between them. Pure numbers and maths, no
 * allocation in the per-frame helpers, so float.ts, the geometry and the tests share them.
 */
import * as THREE from 'three'

/** The home room's centre, a room's outer half extents, and the period (gaps 5.2 m in x, 4.2 m in y, 5.2 m in z). */
export const O = new THREE.Vector3(0, 4.1, -8.0)
export const HALF = new THREE.Vector3(10.4, 4.4, 5.4)
export const PERIOD = new THREE.Vector3(26, 13, 16)
/** How deep a wall's bookcases are: the room face stands this far inside the outer face. */
export const WALL_DEPTH = 0.5

/** Shelf rows' bottoms above a room's floor: the lower tier, then the upper tier above the gallery beam. */
export const ROWS_LOWER = [0.1, 0.92, 1.74, 2.56, 3.38]
export const ROWS_UPPER = [4.62, 5.36, 6.1, 6.84]
export const ROWS = [...ROWS_LOWER, ...ROWS_UPPER]
export const TIER_TOP = { lower: 4.3, beam: 4.6, upper: 7.6, frieze: 8.2 }
/** Uprights stand every BAY metres; the books' texture tiles every TILE. */
export const BAY = 1.6
export const TILE = 3.2

/** The home room's door gap from the pocket side (floating into it steps out). */
export const GAP = { half: 0.8, y0: 0, y1: 2.6, z0: -13.6, z1: -12.9 }

/** The nearest cell's index on one axis (round), and the lower of the two cells either side (floor). */
export const cellNear = (v: number, axis: 0 | 1 | 2) => Math.round((v - O.getComponent(axis)) / PERIOD.getComponent(axis))
export const cellBelow = (v: number, axis: 0 | 1 | 2) => Math.floor((v - O.getComponent(axis)) / PERIOD.getComponent(axis))

/** Cell (i, j, k)'s centre, written to `out`. */
export function cellCentre(i: number, j: number, k: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(O.x + i * PERIOD.x, O.y + j * PERIOD.y, O.z + k * PERIOD.z)
}

/** Continuous cell offsets from home, per axis (0 at home's centre, 1 a period away). */
export function cellOffset(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set((p.x - O.x) / PERIOD.x, (p.y - O.y) / PERIOD.y, (p.z - O.z) / PERIOD.z)
}

/** True when p (an eye, pocket-local) is in the home room's door gap. */
export const inGap = (p: THREE.Vector3) => Math.abs(p.x) < GAP.half && p.y > GAP.y0 && p.y < GAP.y1 && p.z > GAP.z0 && p.z < GAP.z1

/** A cheap integer hash of a cell, for per-cell choices (tints, the lit book), in [0, 2^32): MurmurHash3's word step
 *  for each index, then its finaliser (a plain XOR of products collides on sign flips). */
export function cellHash(i: number, j: number, k: number): number {
  let h = 0x9747b28c
  for (const v of [i, j, k]) {
    let x = Math.imul(v | 0, 0xcc9e2d51)
    x = Math.imul((x << 15) | (x >>> 17), 0x1b873593)
    h ^= x
    h = (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}
