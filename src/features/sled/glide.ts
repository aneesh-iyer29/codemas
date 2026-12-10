/**
 * The glide (sled.md §3.8). Its line: from the sled's place at the finish, through the house's GLIDE points still
 * ahead of it, to the porch, as a centripetal Catmull-Rom curve resampled at equal steps (world coordinates). Its
 * speeds along that line, and the snow under it. The ride's glide and the memory rider's share them.
 * tests/sled/glide.test.ts checks the line against everything drawn round the house.
 */
import { GLIDE, PORCH_DECK, poiToWorld, worldToPoi } from '../../world/sectors/mill/anchors'
import { groundMeshH, runSurfaceY } from '../../world/sectors/mill/ground'
import { courseUV, halfWidth, POI_X, POI_Z, RUN_LEN, SHOULDER } from '../../world/sectors/mill/run'
import { groundHeight } from '../../world/shape'

const W = { x: 0, z: 0 }
const UV = { s: 0, d: 0 }
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/** A centripetal Catmull-Rom point between p1 and p2 (t 0..1). */
export function cr(p0: number[], p1: number[], p2: number[], p3: number[], t: number, out: number[]) {
  const dd = (a: number[], b: number[]) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-4
  const t1 = dd(p0, p1), t2 = t1 + dd(p1, p2), t3 = t2 + dd(p2, p3)
  const tt = t1 + (t2 - t1) * t
  for (let k = 0; k < 2; k++) {
    const a1 = ((t1 - tt) * p0[k] + tt * p1[k]) / t1
    const a2 = ((t2 - tt) * p1[k] + (tt - t1) * p2[k]) / (t2 - t1)
    const a3 = ((t3 - tt) * p2[k] + (tt - t2) * p3[k]) / (t3 - t2)
    const b1 = ((t2 - tt) * a1 + tt * a2) / t2
    const b2 = ((t3 - tt) * a2 + (tt - t1) * a3) / (t3 - t1)
    out[k] = ((t2 - tt) * b1 + (tt - t1) * b2) / (t2 - t1)
  }
}

/**
 * The glide's line from the sled's place (x, z), heading (hx, hz) (unit): GLIDE's points more than 6 m ahead of it,
 * then the porch, sampled every `step` m into xs and zs (the sled's place first). Returns how many points it wrote.
 */
export function glideLine(x: number, z: number, hx: number, hz: number, step: number, xs: Float32Array, zs: Float32Array): number {
  const max = Math.min(xs.length, zs.length)
  const pts: number[][] = [[x - hx * 4, z - hz * 4], [x, z]]
  let started = false
  for (const [lx, lz] of GLIDE) {
    poiToWorld(lx, lz, W)
    if (!started && (W.x - x) * hx + (W.z - z) * hz < 6) continue
    started = true
    pts.push([W.x, W.z])
  }
  const last = pts[pts.length - 1], prev = pts[pts.length - 2]
  pts.push([2 * last[0] - prev[0], 2 * last[1] - prev[1]])
  // the dense curve, then equal steps along it
  const dense: number[] = []
  const q = [0, 0]
  for (let i = 1; i < pts.length - 2; i++)
    for (let k = 0; k < 24; k++) {
      cr(pts[i - 1], pts[i], pts[i + 1], pts[i + 2], k / 24, q)
      dense.push(q[0], q[1])
    }
  dense.push(pts[pts.length - 2][0], pts[pts.length - 2][1])
  let n = 1, carry = 0
  xs[0] = dense[0]
  zs[0] = dense[1]
  for (let i = 2; i < dense.length && n < max; i += 2) {
    let ax = dense[i - 2], az = dense[i - 1]
    const bx = dense[i], bz = dense[i + 1]
    let seg = Math.hypot(bx - ax, bz - az)
    while (carry + seg >= step && n < max) {
      const f = (step - carry) / seg
      ax += (bx - ax) * f
      az += (bz - az) * f
      seg -= step - carry
      carry = 0
      xs[n] = ax
      zs[n] = az
      n++
    }
    carry += seg
  }
  return n
}

/**
 * The glide's speeds at its `n` points (`step` m apart) into `v`. From the finish speed `v0` it settles to a cruise of
 * 6–9 m/s over the first 15 m, slows for the bends (4.5 m/s² sideways at most), gains 0.6 m/s² at most, and comes to
 * rest on the porch (2.2 m/s² at most).
 */
export function glideSpeeds(xs: Float32Array, zs: Float32Array, n: number, step: number, v0: number, v: Float32Array): void {
  const vc = clamp(v0, 6, 9)
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4)
    const h1 = Math.atan2(zs[i] - zs[a], xs[i] - xs[a]), h2 = Math.atan2(zs[b] - zs[i], xs[b] - xs[i])
    let dh = Math.abs(h2 - h1)
    if (dh > Math.PI) dh = 2 * Math.PI - dh
    const k = i > a && b > i ? dh / (((b - a) * step) / 2) : 0
    const settle = vc + (v0 - vc) * Math.max(0, 1 - (i * step) / 15)
    v[i] = Math.min(settle, Math.sqrt(4.5 / Math.max(k, 1e-3)))
  }
  v[n - 1] = 0
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 2.2 * step))
  v[0] = Math.min(v[0], Math.max(v0, 0.5))
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 0.6 * step))
}

/** The snow under the glide at world (x, z): the run's surface while on it, else the ground, or the porch's deck. */
export function glideY(x: number, z: number): number {
  if (courseUV(x, z, UV) && UV.s <= RUN_LEN && Math.abs(UV.d) <= halfWidth(UV.s) + SHOULDER) return runSurfaceY(UV.s, UV.d, x, z)
  let y = groundMeshH(x, z) + 0.03
  worldToPoi(x, z, W)
  const D = PORCH_DECK
  if (W.x > D.minX && W.x < D.maxX && W.z > D.minZ - 0.4 && W.z < D.maxZ + 0.4) {
    // up the deck's 0.12 m edge over the last 0.4 m
    const e = Math.min(W.z - (D.minZ - 0.4), D.maxZ + 0.4 - W.z, W.x - D.minX, D.maxX - W.x)
    y = Math.max(y, groundHeight(POI_X, POI_Z) + D.y + 0.01 - 0.12 * clamp(1 - e / 0.4, 0, 1))
  }
  return y
}
