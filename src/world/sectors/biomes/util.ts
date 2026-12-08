/**
 * Pure helpers for biome terrain/colour functions. Biome files must import only from here and 'three'
 * (shape.ts imports the biomes, so importing shape/frame/config from a biome file would be circular).
 */
import type * as THREE from 'three'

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

/**
 * A biome: everything about how a sector's ground looks and is shaped.
 *  - height(x, z, r, off): extra metres added to the base terrain at world (x, z). `r` is the distance from
 *    the tree, `off` the angular offset (radians) from the sector's centre line (−15°…+15°). The POI pad,
 *    spawn town, tree clearing and the sector-border blend are handled for you by the caller.
 *  - color(x, z, r, off, out): write the ground colour at (x, z) into `out` (full colour, not a tint).
 *  - pines: 0..1, how much of the shared default pine forest grows here (0 = none, 1 = full).
 *  - rocks: 0..1, how many of the shared grey snowy boulders appear here.
 *  - pineTint: optional colour multiplied onto those shared pines (e.g. frosted blue, dusted pink).
 */
export type Biome = {
  pines: number
  rocks: number
  pineTint?: string
  height: (x: number, z: number, r: number, off: number) => number
  color: (x: number, z: number, r: number, off: number, out: THREE.Color) => void
}

/** The plain snow every biome starts from: soft white with gentle blue shading in hollows. */
export function snow(x: number, z: number, out: THREE.Color) {
  const s = 0.5 + 0.5 * Math.sin(x * 0.05) * Math.cos(z * 0.045)
  out.setRGB(0.965 - 0.07 * s, 0.965 - 0.06 * s, 0.99 - 0.03 * s)
}
