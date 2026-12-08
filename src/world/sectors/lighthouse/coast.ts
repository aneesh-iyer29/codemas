/**
 * Coast helpers for placing props along the Frozen Coast's shoreline (the same one the biome carves):
 * world ↔ sector-polar conversion, sea tests, ordered shore polylines and evenly spaced shore points with
 * their seaward normals.
 */
import { beachAt, coastFront, seaDist, seaSide, SEA_Y } from '../biomes/lighthouse'
import { sectorAngle, sectorOffset } from '../frame'
import { groundHeight } from '../../shape'

export const HOUR = 8
export { SEA_Y, beachAt, coastFront, seaDist, seaSide }
const DEG = 180 / Math.PI
const RAD = Math.PI / 180

/** Offset of a world point from the sector's centre line, in degrees (+ = clockwise, toward 9 o'clock). */
export const odOf = (x: number, z: number) => sectorOffset(HOUR, x, z) * DEG
/** World (x, z) at radius r and offset od (degrees). */
export function xzOf(r: number, od: number) {
  const a = sectorAngle(HOUR) + od * RAD
  return { x: Math.sin(a) * r, z: -Math.cos(a) * r }
}
/** World point (with ground y) at radius r, offset od (degrees). */
export function at(r: number, od: number, lift = 0) {
  const p = xzOf(r, od)
  return { x: p.x, z: p.z, y: groundHeight(p.x, p.z) + lift, r, od }
}
/** Signed sea distance at a world point (m; > 0 on the sea ice). */
export const sdAt = (x: number, z: number) => seaDist(Math.hypot(x, z), odOf(x, z))

/** Unit vector pointing out to sea (up the seaDist gradient) at a world point. */
export function seaNormal(x: number, z: number) {
  const e = 1.5
  const gx = sdAt(x + e, z) - sdAt(x - e, z)
  const gz = sdAt(x, z + e) - sdAt(x, z - e)
  const l = Math.hypot(gx, gz) || 1
  return { nx: gx / l, nz: gz / l }
}

export type ShorePt = { x: number; z: number; r: number; od: number; nx: number; nz: number; beach: number }

/** Radius along the ray at offset `od` where seaDist = target (front coast), or null. */
export function rayCross(od: number, target: number, r0 = 380, r1 = 900) {
  let pr = r0
  let pv = seaDist(r0, od) - target
  for (let r = r0 + 3; r <= r1; r += 3) {
    const v = seaDist(r, od) - target
    if (v > 0 !== pv > 0) {
      let a = pr, b = r
      for (let k = 0; k < 18; k++) {
        const m = (a + b) / 2
        if (seaDist(m, od) - target > 0 === pv > 0) a = m
        else b = m
      }
      return (a + b) / 2
    }
    pr = r
    pv = v
  }
  return null
}

/** Offset (degrees) on one side at radius r where seaDist = target (side coasts), or null. */
export function arcCross(r: number, target: number, side: number) {
  const s = Math.sign(side) || 1
  let po = 0
  let pv = seaDist(r, 0) - target
  for (let o = 0.25; o <= 16; o += 0.25) {
    const v = seaDist(r, o * s) - target
    if (v > 0 !== pv > 0) {
      let a = po, b = o
      for (let k = 0; k < 16; k++) {
        const m = (a + b) / 2
        if (seaDist(r, m * s) - target > 0 === pv > 0) a = m
        else b = m
      }
      return ((a + b) / 2) * s
    }
    po = o
    pv = v
  }
  return null
}

/**
 * Points along the shoreline where seaDist = target, about `spacing` m apart, between radii r0 and r1,
 * each with its seaward normal and beach factor. Unordered (front coast and both side coasts).
 */
export function shorePoints(target: number, spacing: number, r0 = 400, r1 = 600): ShorePt[] {
  const cand: { x: number; z: number }[] = []
  for (let od = -14; od <= 14; od += 0.1) {
    const r = rayCross(od, target, Math.max(380, r0 - 10), r1)
    if (r !== null && r >= r0 && r <= r1) cand.push(xzOf(r, od))
  }
  for (let r = r0; r <= r1; r += 0.8) {
    for (const side of [-1, 1]) {
      const od = arcCross(r, target, side)
      if (od !== null) cand.push(xzOf(r, od))
    }
  }
  const out: ShorePt[] = []
  const cell = spacing
  const grid = new Map<string, ShorePt[]>()
  for (const c of cand) {
    const kx = Math.floor(c.x / cell), kz = Math.floor(c.z / cell)
    let near = false
    for (let i = -1; i <= 1 && !near; i++)
      for (let j = -1; j <= 1 && !near; j++) {
        const b = grid.get(`${kx + i},${kz + j}`)
        if (b) for (const p of b) if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < spacing * spacing) near = true
      }
    if (near) continue
    const od = odOf(c.x, c.z)
    const n = seaNormal(c.x, c.z)
    const p: ShorePt = { x: c.x, z: c.z, r: Math.hypot(c.x, c.z), od, nx: n.nx, nz: n.nz, beach: beachAt(od) }
    out.push(p)
    const k = `${kx},${kz}`
    const b = grid.get(k)
    if (b) b.push(p)
    else grid.set(k, [p])
  }
  return out
}

/** An ordered polyline along the front coast at seaDist = target between two offsets (for fences, rims). */
export function frontLine(od0: number, od1: number, target: number, step = 0.35): [number, number][] {
  const pts: [number, number][] = []
  const dir = od1 > od0 ? 1 : -1
  for (let od = od0; dir > 0 ? od <= od1 : od >= od1; od += step * dir) {
    const r = rayCross(od, target)
    if (r === null) continue
    const p = xzOf(r, od)
    pts.push([p.x, p.z])
  }
  return pts
}

/** An ordered polyline along a side coast at seaDist = target between two radii. */
export function sideLine(r0: number, r1: number, target: number, side: number, step = 2.5): [number, number][] {
  const pts: [number, number][] = []
  const dir = r1 > r0 ? 1 : -1
  for (let r = r0; dir > 0 ? r <= r1 : r >= r1; r += step * dir) {
    const od = arcCross(r, target, side)
    if (od === null) continue
    const p = xzOf(r, od)
    pts.push([p.x, p.z])
  }
  return pts
}

/** Distance from (x, z) to a polyline. */
export function distToLine(x: number, z: number, pts: [number, number][]) {
  let best = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const dx = bx - ax, dz = bz - az
    const l2 = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best) best = d
  }
  return best
}

/** Smooth a polyline given as polar control points [r, od] into world [x, z] pairs every ~`step` m. */
export function polarPath(ctrl: [number, number][], step = 3): [number, number][] {
  const P = ctrl.map(([r, od]) => xzOf(r, od))
  const out: [number, number][] = []
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0.x, p1.x, p2.x, p3.x), f(p0.z, p1.z, p2.z, p3.z)])
    }
  }
  const last = P[P.length - 1]
  out.push([last.x, last.z])
  return out
}
