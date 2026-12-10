/**
 * Rope loops for the sector's lifts: a polyline with cumulative lengths, sampled by distance, and the Pine Peak
 * Express's loop itself (the chairlift's timing and the drawn chairs both read it). Pure: no three.js objects.
 */
import { groundHeight } from '../../shape'
import { LIFT } from '../biomes/ski'

export type V3 = [number, number, number]
export type Loop = { pts: Float32Array; cum: Float32Array; len: number }

export function makeLoop(points: V3[]): Loop {
  const n = points.length
  const pts = new Float32Array(n * 3)
  const cum = new Float32Array(n)
  let len = 0
  for (let i = 0; i < n; i++) {
    pts.set(points[i], i * 3)
    if (i > 0) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2])
    cum[i] = len
  }
  return { pts, cum, len }
}

/** Position (into out[0..2]) and heading yaw (out[3]) at distance s along a closed loop. */
export function sampleLoop(l: Loop, s: number, out: Float32Array | number[]) {
  s = ((s % l.len) + l.len) % l.len
  let lo = 0, hi = l.cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (l.cum[mid] <= s) lo = mid
    else hi = mid
  }
  const a = lo * 3, b = hi * 3
  const seg = l.cum[hi] - l.cum[lo] || 1
  const t = (s - l.cum[lo]) / seg
  out[0] = l.pts[a] + (l.pts[b] - l.pts[a]) * t
  out[1] = l.pts[a + 1] + (l.pts[b + 1] - l.pts[a + 1]) * t
  out[2] = l.pts[a + 2] + (l.pts[b + 2] - l.pts[a + 2]) * t
  out[3] = Math.atan2(l.pts[b] - l.pts[a], l.pts[b + 2] - l.pts[a + 2])
}

/**
 * A two-line rope loop between two bullwheels (a → b) over towers: returns the loop and the cable points of
 * each side. `towers` are [x, cableY, z] along the line; lines sit ±gauge to each side of it.
 */
export function ropeLoop(a: V3, b: V3, towers: V3[], gauge: number) {
  const dx = b[0] - a[0], dz = b[2] - a[2]
  const L = Math.hypot(dx, dz)
  const ux = dx / L, uz = dz / L
  const sx = -uz, sz = ux // to the right of travel (uphill side = +side)
  const up: V3[] = [[a[0] + sx * gauge, a[1], a[2] + sz * gauge], ...towers.map((t) => [t[0] + sx * gauge, t[1], t[2] + sz * gauge] as V3), [b[0] + sx * gauge, b[1], b[2] + sz * gauge]]
  const down: V3[] = up.map((p) => [p[0] - sx * gauge * 2, p[1], p[2] - sz * gauge * 2] as V3).reverse()
  const turn = (c: V3, from: 1 | -1): V3[] => {
    const out: V3[] = []
    for (let i = 1; i < 8; i++) {
      const ph = (i / 8) * Math.PI
      const along = Math.sin(ph) * gauge * (from === 1 ? 1 : -1)
      const side = Math.cos(ph) * gauge * (from === 1 ? 1 : -1)
      out.push([c[0] + ux * along + sx * side, c[1], c[2] + uz * along + sz * side])
    }
    return out
  }
  const loop = makeLoop([...up, ...turn(b, 1), ...down, ...turn(a, -1)])
  return { loop, up, down }
}

/** The Pine Peak Express's towers: [x along the line, shaft height]. */
export const CHAIR_TOWERS: [number, number][] = [
  [356, 7.5],
  [378, 8.5],
  [400, 9.5],
  [423, 10.5],
  [446, 10.5],
  [469, 10.5],
  [492, 10],
  [515, 9],
  [529, 5.2],
]

/** Height of a lattice tower's cable saddle (a shaft of height H, scale s, standing at (x, z)). */
export const towerCableY = (x: number, z: number, H: number, s = 1) => groundHeight(x, z) - 0.25 + H + (0.17 - 0.56) * s

let express: ReturnType<typeof ropeLoop> | null = null
/** The Pine Peak Express: base bullwheel (the lodge's) → towers → summit bullwheel, up line on the +z side. */
export function expressRope() {
  if (express) return express
  const a: V3 = [LIFT.x0, LIFT.wheelY, LIFT.z]
  const b: V3 = [LIFT.x1, groundHeight(LIFT.x1, LIFT.z) + LIFT.wheelY, LIFT.z]
  const towers = CHAIR_TOWERS.map(([x, H]) => [x, towerCableY(x, LIFT.z, H), LIFT.z] as V3)
  express = ropeLoop(a, b, towers, LIFT.gauge)
  return express
}
