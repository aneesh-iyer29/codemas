/**
 * The glide's line (sled.md §3.8): from the sled's place at the finish, through the house's GLIDE points still ahead
 * of it, to the porch, as a centripetal Catmull-Rom curve resampled at equal steps (world coordinates). The activity
 * adds the speeds; tests/sled/glide.test.ts checks the line against everything drawn round the house.
 */
import { GLIDE, poiToWorld } from '../../world/sectors/mill/anchors'

const W = { x: 0, z: 0 }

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
