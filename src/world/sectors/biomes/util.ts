/**
 * Pure helpers for biome terrain/colour functions. Biome files must import only from here, 'three' and
 * lib/config (shape.ts and frame.ts import the biomes, so importing those from a biome file is circular).
 */
import type * as THREE from 'three'
import { PLAY_RADIUS } from '../../../lib/config'

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** Smooth value noise in roughly [-1, 1]. */
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z)
  const xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}
/** Fractal noise: octaves of `noise`, each at double frequency and half amplitude. ~[-1, 1]. */
export function fbm(x: number, z: number, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1, norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * f, z * f) * amp
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return sum / norm
}
/** Ridged noise in [0, 1]: sharp crests, good for mountain ridges and pressure ridges. */
export const ridged = (x: number, z: number, octaves = 4) => 1 - Math.abs(fbm(x, z, octaves))

/** A density 0..1 for the whole sector, or per point (x, z, r, off) so e.g. a lake or a ski run stays clear. */
export type Density = number | ((x: number, z: number, r: number, off: number) => number)

/**
 * A biome: everything about how a sector's ground looks and is shaped.
 *  - height(x, z, r, off): extra metres added to the base terrain at world (x, z). `r` is the distance from
 *    the tree, `off` the angular offset (radians) from the sector's centre line (−15°…+15°, and up to ±20°
 *    when blending across a border). The POI pad, spawn town, tree clearing and the sector-border blend
 *    are handled for you by the caller; the edge hills (edgeHill) are added on top afterwards.
 *  - color(x, z, r, off, out): write the ground colour at (x, z) into `out` (full colour, not a tint).
 *  - pines: 0..1, how much of the shared default pine forest grows here (0 = none, 1 = full).
 *  - rocks: 0..1, how many of the shared grey snowy boulders appear here.
 *  - pineTint: optional colour multiplied onto those shared pines (e.g. frosted blue, dusted pink).
 *  - pineVeto(x, z, r): optional; true drops a shared pine or boulder that was already drawn at (x, z). Forest asks
 *    after the random draws, so every other pine and boulder keeps its place, size and turn.
 */
export type Biome = {
  pines: Density
  rocks: Density
  pineTint?: string
  pineVeto?: (x: number, z: number, r: number) => boolean
  height: (x: number, z: number, r: number, off: number) => number
  color: (x: number, z: number, r: number, off: number, out: THREE.Color) => void
}

/** Evaluate a Density at a point. */
export const densityAt = (d: Density, x: number, z: number, r: number, off: number) => (typeof d === 'number' ? d : d(x, z, r, off))

/** The soft snow drifts under all the terrain (three sines, about ±0.7 m). shape.ts starts every height from it. */
export function drift(x: number, z: number) {
  return 0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)
}

/**
 * The hills that ring the world past the walkable land: 0 inside r ≈ 550, rising ~95 m by r ≈ 730.
 * shape.ts adds this on top of everything (a biome can cancel part of it, e.g. to open a gap to the sea).
 */
export function edgeHill(x: number, z: number, r = Math.hypot(x, z)) {
  if (r <= PLAY_RADIUS - 10) return 0
  const a = Math.atan2(z, x)
  const hill = smoothstep(PLAY_RADIUS - 10, PLAY_RADIUS + 170, r)
  const ridge = 0.72 + 0.18 * Math.sin(a * 5 + 0.7) + 0.1 * Math.sin(a * 13 + 2.1)
  return hill * hill * 95 * ridge
}

/** The plain snow every biome starts from: soft white with gentle blue shading in hollows. */
export function snow(x: number, z: number, out: THREE.Color) {
  const s = 0.5 + 0.5 * Math.sin(x * 0.05) * Math.cos(z * 0.045)
  out.setRGB(0.965 - 0.07 * s, 0.965 - 0.06 * s, 0.99 - 0.03 * s)
}
