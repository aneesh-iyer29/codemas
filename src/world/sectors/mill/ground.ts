/**
 * The rendered ground's height (Ground.tsx draws a 4 m grid, vertices on multiples of 4, cells split along
 * a + b = 1), the same formula as layout.ts's `meshH`, in a module light enough for the sled's lazy chunk, and the
 * sled run's ribbon as drawn: its columns across and their heights (courseArt.ts draws them; the sled rides them).
 */
import { groundHeight, smoothstep } from '../../shape'
import { curvatureAt, frameAt, halfWidth, PLATFORM, RUN_LEN, type RunFrame, SHOULDER, surfaceY } from './run'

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

/** The berm lip and its red-topped posts mark the edge from s 315 to just before the arch (sled.md §3.5). */
export const bermAt = (s: number): number => smoothstep(312, 318, s) * (1 - smoothstep(492, 498, s))
/** The lip's height over the surface at the crash line's far side. */
export const LIP_H = 0.45
/** How far past the edge (w) the lip's crest and the marker posts stand. */
export const LIP_D = 3.2

/** The ribbon's columns across the right half (mirrored on the left): [offset m, measured from the edge w rather than the centre]. */
export const ACROSS: readonly (readonly [number, boolean])[] = [
  [0, false], [0.6, false], [0.66, false], [0.94, false], [1.0, false], // the lane home's ruts fill 0.66…0.94
  [-1, true], [0, true], [1.25, true], [SHOULDER, true], [LIP_D, true], [5, true],
]
/** ACROSS's berm lip and its skirt (0.3 m under the ground, hiding the seam). */
export const LIP = 9, SKIRT = 10

/**
 * The ribbon's height at its column k (ACROSS) at course (s, d), over ground mesh height g: the run's surface (the
 * lip's column raised by the berm), never under the mesh; the skirt 0.3 m under it. Over the last 2 m it dips under
 * the ground, into the yard's snow.
 */
export function ribbonY(s: number, d: number, k: number, g: number): number {
  const y = k === SKIRT ? g - 0.3 : Math.max(surfaceY(s, d) + (k === LIP ? LIP_H * bermAt(s) : 0), g + 0.04)
  return y + (g - 0.08 - y) * smoothstep(RUN_LEN - 2, RUN_LEN, s)
}

/** The ribbon's rows: every metre in bends (|c| > 1/60), every 2 m elsewhere, from the back of the start platform. */
export function ribbonRows(): number[] {
  const rows: number[] = []
  for (let s = PLATFORM.s0; s < RUN_LEN - 0.5; s += Math.abs(curvatureAt(s)) > 1 / 60 ? 1 : 2) rows.push(s)
  rows.push(RUN_LEN)
  return rows
}

let ROWS: number[] | null = null
const FR: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
/** Column k's d (≥ 0) where the run is hw wide. */
const colD = (k: number, hw: number) => (ACROSS[k][1] ? hw + ACROSS[k][0] : ACROSS[k][0])

/** A vertex of the drawn ribbon: world (x, z) and its height. */
type Corner = { x: number; z: number; y: number }
/** The vertices of the rows either side of s, by column (only those a call looks at are filled). */
const ROW0: Corner[] = ACROSS.map(() => ({ x: 0, z: 0, y: 0 })), ROW1: Corner[] = ACROSS.map(() => ({ x: 0, z: 0, y: 0 }))
/** The ribbon's vertex at row s, column k on side sg (±1), as courseArt.ts draws it. */
function corner(s: number, k: number, sg: number, out: Corner): Corner {
  const d = sg * colD(k, halfWidth(s))
  frameAt(s, FR)
  out.x = FR.x + FR.rx * d
  out.z = FR.z + FR.rz * d
  out.y = ribbonY(s, d, k, groundMeshH(out.x, out.z))
  return out
}
/** The best triangle so far for the point: its height there, and the least of the point's barycentric weights in it
 *  (negative outside the triangle, by about the distance out over the triangle's height there). */
const BEST = { y: 0, w: -Infinity }
/** The drawn triangle (a, b, c) at world (x, z): kept in BEST if the point is further inside it than BEST's. */
function tryTri(a: Corner, b: Corner, c: Corner, x: number, z: number) {
  const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
  if (Math.abs(det) < 1e-12) return
  const la = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det
  const lb = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det
  const lc = 1 - la - lb
  const w = Math.min(la, lb, lc)
  if (w <= BEST.w) return
  BEST.w = w
  BEST.y = la * a.y + lb * b.y + lc * c.y
}
/** The drawn quad between columns q and q + 1 on side sg (±1), from ROW0 and ROW1: its corners left to right (columns
 *  q, q + 1 on the right; q + 1, q on the left) and down the hill, drawn as the triangles (a, b, c) and (b, e, c). */
function tryQuad(q: number, sg: number, x: number, z: number) {
  const kA = sg > 0 ? q : q + 1, kB = sg > 0 ? q + 1 : q
  tryTri(ROW0[kA], ROW0[kB], ROW1[kA], x, z)
  tryTri(ROW0[kB], ROW1[kB], ROW1[kA], x, z)
}

/**
 * The run's drawn surface at course (s, d), world (x, z), for the sled: the ribbon's own triangle there (between its
 * rows either side of s and its columns either side of d, split as courseArt.ts splits them), or the ground mesh where
 * that stands higher (between columns, and over the last 2 m, where the ribbon dips under it), with 3 cm to spare.
 * The triangle and its weights come from where (x, z) falls among the drawn corners in the world: the drawn edges are
 * straight between rows, so in the bends a blend in course space missed the drawn surface by up to 4.7 cm beside the
 * steep columns. Course space only picks the quad, and in a bend (x, z) can sit a centimetre or so across one of its
 * column edges (a column runs as a straight chord between rows 1–2 m apart), so the quads either side are tried too.
 */
export function runSurfaceY(s: number, d: number, x: number, z: number): number {
  const rows = (ROWS ??= ribbonRows())
  const g = groundMeshH(x, z) + 0.03
  if (s > rows[rows.length - 1]) return g // past the ribbon's end: the yard's snow
  if (s < rows[0]) return Math.max(surfaceY(s, d), g)
  let lo = 0, hi = rows.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (rows[m] <= s) lo = m
    else hi = m
  }
  const s0 = rows[lo], s1 = rows[hi], u = s1 > s0 ? (s - s0) / (s1 - s0) : 0
  const a = Math.abs(d), sg = d < 0 ? -1 : 1
  const hw = halfWidth(s0) + (halfWidth(s1) - halfWidth(s0)) * u
  let k = 0
  while (k < SKIRT - 1 && colD(k + 1, hw) <= a) k++
  corner(s0, k, sg, ROW0[k])
  corner(s0, k + 1, sg, ROW0[k + 1])
  corner(s1, k, sg, ROW1[k])
  corner(s1, k + 1, sg, ROW1[k + 1])
  BEST.w = -Infinity
  tryQuad(k, sg, x, z)
  // outside it, across a column edge: the quads either side (on this side of the middle, which is flat across)
  if (BEST.w < -1e-9 && k > 0) {
    corner(s0, k - 1, sg, ROW0[k - 1])
    corner(s1, k - 1, sg, ROW1[k - 1])
    tryQuad(k - 1, sg, x, z)
  }
  if (BEST.w < -1e-9 && k + 2 <= SKIRT) {
    corner(s0, k + 2, sg, ROW0[k + 2])
    corner(s1, k + 2, sg, ROW1[k + 2])
    tryQuad(k + 1, sg, x, z)
  }
  return BEST.w > -Infinity ? Math.max(BEST.y, g) : g
}
