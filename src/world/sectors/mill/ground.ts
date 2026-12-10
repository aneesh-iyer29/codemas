/**
 * The rendered ground's height (Ground.tsx draws a 4 m grid, vertices on multiples of 4, cells split along
 * a + b = 1), the same formula as layout.ts's `meshH`, in a module light enough for the sled's lazy chunk, and the
 * height the sled run is drawn at (courseArt.ts's ribbon and the sled agree: the analytic surface, or the ground
 * mesh where its flat triangles bulge over it).
 */
import { groundHeight } from '../../shape'
import { surfaceY } from './run'

const VH = new Map<number, number>()
function vh(i: number, j: number): number {
  const k = (i + 512) * 2048 + (j + 512)
  let h = VH.get(k)
  if (h === undefined) VH.set(k, (h = groundHeight(i * 4, j * 4)))
  return h
}

/** Height of the rendered ground mesh at (x, z). */
export function groundMeshH(x: number, z: number): number {
  const fx = x / 4, fz = z / 4
  const i = Math.floor(fx), j = Math.floor(fz)
  const a = fx - i, b = fz - j
  if (a + b <= 1) return vh(i, j) + (vh(i + 1, j) - vh(i, j)) * a + (vh(i, j + 1) - vh(i, j)) * b
  return vh(i + 1, j + 1) + (vh(i, j + 1) - vh(i + 1, j + 1)) * (1 - a) + (vh(i + 1, j) - vh(i + 1, j + 1)) * (1 - b)
}

/** The run's drawn surface at course (s, d), world (x, z): never under the ground mesh. */
export function runSurfaceY(s: number, d: number, x: number, z: number): number {
  return Math.max(surfaceY(s, d), groundMeshH(x, z) + 0.04)
}
