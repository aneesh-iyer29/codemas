/**
 * The ski sector's trees and rocks: tall alpine firs in the glades between the runs and in clumps on the
 * lower snowfields (thickening toward the 4 o'clock woods), cheaper firs over the hills beyond, rock crags
 * on the avalanche ridge, around the summit and on the far peaks, layered rock slabs, and the farm hedge
 * along the border toward 2 o'clock.
 */
import { groundHeight } from '../../shape'
import { buildProp, type Item, type Part, PropInstances, scatterWedge } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { clearShape } from './corridor'
import { railClear } from '../../rail/clear'
import { tilted } from './solid'
import { blocked } from '../frame'
import { firDensity, groomAt, JUMP, jumpMask, LIFT, PEAKS, roadNear, ROADS, rockAt, runDist, SUMMIT, tbarDist } from '../biomes/ski'
import { ball, C, cyl } from './parts'
import { cragProp, firFarProp, firProp, slabProp } from './props'
import { DEG, onSlope, P, rand } from './layout'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

/** A 3 m stretch of snow-laden farm hedge. */
const hedgeProp = lazy(() => {
  const parts: Part[] = []
  for (let i = 0; i < 4; i++) {
    const x = -1.2 + i * 0.8
    parts.push(ball([0.75, 0.62, 0.62], i % 2 ? '#2d4a35' : '#38573d', [x, 0.5, (i % 2) * 0.12 - 0.06]))
  }
  parts.push(ball([1.75, 0.3, 0.55], C.snow, [0, 0.98, 0]))
  return buildProp(parts)
})

/** A small snow-buried shrub: dark twigs poking out of a drift. */
const shrubProp = lazy(() =>
  buildProp([
    ball([0.9, 0.38, 0.8], '#eef3fb', [0, 0.05, 0]),
    ball([0.42, 0.5, 0.42], '#34503c', [0.25, 0.38, 0.1]),
    ball([0.32, 0.4, 0.34], '#2b4532', [-0.3, 0.3, -0.12]),
    cyl(0.03, 0.7, C.trunk, [0.5, 0.45, -0.2], [0.2, 0, -0.4], 4),
    cyl(0.03, 0.6, C.trunk, [-0.4, 0.4, 0.3], [-0.3, 0, 0.5], 4),
  ]),
)

/** Distance (m) from the lift line's cleared corridor (towers + cables), from the bottom wheel up. */
const liftClear = (x: number, z: number) => (x > LIFT.x0 - 4 && x < LIFT.x1 + 14 ? Math.abs(z - LIFT.z) : 1e9)

/** Squared distance from (px, py, pz) to the triangle whose corners start at offsets a, b and c of V (Ericson's closest point). */
function triDist2(V: ArrayLike<number>, a: number, b: number, c: number, px: number, py: number, pz: number) {
  const ax = V[a], ay = V[a + 1], az = V[a + 2]
  const abx = V[b] - ax, aby = V[b + 1] - ay, abz = V[b + 2] - az, acx = V[c] - ax, acy = V[c + 1] - ay, acz = V[c + 2] - az
  const apx = px - ax, apy = py - ay, apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz
  const bpx = px - V[b], bpy = py - V[b + 1], bpz = pz - V[b + 2]
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz
  let qx: number, qy: number, qz: number
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    qx = apx - v * abx
    qy = apy - v * aby
    qz = apz - v * abz
    return qx * qx + qy * qy + qz * qz
  }
  const cpx = px - V[c], cpy = py - V[c + 1], cpz = pz - V[c + 2]
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    qx = apx - w * acx
    qy = apy - w * acy
    qz = apz - w * acz
    return qx * qx + qy * qy + qz * qz
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    qx = bpx - w * (V[c] - V[b])
    qy = bpy - w * (V[c + 1] - V[b + 1])
    qz = bpz - w * (V[c + 2] - V[b + 2])
    return qx * qx + qy * qy + qz * qz
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den
  qx = apx - abx * v - acx * w
  qy = apy - aby * v - acy * w
  qz = apz - abz * v - acz * w
  return qx * qx + qy * qy + qz * qz
}

/**
 * The unit crag (cragProp's rock) to fit colliders in: its vertices, the triangles of its outside as offsets of
 * their corners (its three lumps overlap: a triangle counts when the point just off its face lies outside all of
 * them, where the whole surface's winding number is under a half), and candidate ball centres inside it, on a
 * grid along its length.
 */
const unitCrag = lazy(() => {
  // the prop is a triangle soup: weld it, one vertex per position
  const P = cragProp().solid!.attributes.position.array
  const ids = new Map<string, number>(), V: number[] = [], I: number[] = []
  for (let i = 0; i < P.length; i += 3) {
    const key = `${P[i]},${P[i + 1]},${P[i + 2]}`
    let id = ids.get(key)
    if (id === undefined) {
      id = V.length / 3
      ids.set(key, id)
      V.push(P[i], P[i + 1], P[i + 2])
    }
    I.push(id)
  }
  const winding = (px: number, py: number, pz: number) => {
    let w = 0
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]
      const ax = V[a] - px, ay = V[a + 1] - py, az = V[a + 2] - pz, bx = V[b] - px, by = V[b + 1] - py, bz = V[b + 2] - pz, cx = V[c] - px, cy = V[c + 1] - py, cz = V[c + 2] - pz
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz)
      const det = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
      w += Math.atan2(det, la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (ax * cx + ay * cy + az * cz) * lb + (bx * cx + by * cy + bz * cz) * la)
    }
    return w / (2 * Math.PI)
  }
  const tris: number[] = []
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], nl = Math.hypot(n[0], n[1], n[2]) || 1
    const q = (k: number) => (V[a + k] + V[b + k] + V[c + k]) / 3 + (0.01 * n[k]) / nl
    if (winding(q(0), q(1), q(2)) < 0.5) tris.push(a, b, c)
  }
  const cands: number[] = []
  for (const y of [0.45, 0.65])
    for (const x of [-1.1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1.1]) for (const z of [-0.55, -0.25, 0, 0.25, 0.55]) if (winding(x, y, z) > 0.5) cands.push(x, y, z)
  return { V, tris, cands }
})

/**
 * Balls for a crag (turned ry, scaled sx, sy, sz, its snow at `snow`) inside its drawn rock: candidate centres
 * (unitCrag) grown to the rock's surface plus 0.2 m, picked one at a time for the most of the rock's outside they
 * guard until a walker heading for the crag's middle is stopped before getting 0.4 m into it anywhere 0.7-1.7 m
 * over the snow, six balls at most. The corners and centres of the outside's triangles stand for it; a ball guards
 * one when a walker (r 0.38, body 0.38-1.38 m up) coming along the line from the middle out through it meets the
 * ball before the walker's front gets there.
 */
function cragBalls(c: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }, snow: number): SkiShape[] {
  const { V, tris, cands } = unitCrag()
  const cos = Math.cos(c.ry), sin = Math.sin(c.ry)
  const W = new Float64Array(V.length)
  for (let i = 0; i < V.length; i += 3) {
    W[i] = c.x + V[i] * c.sx * cos + V[i + 2] * c.sz * sin
    W[i + 1] = c.y + V[i + 1] * c.sy
    W[i + 2] = c.z - V[i] * c.sx * sin + V[i + 2] * c.sz * cos
  }
  // the outside's triangles that rise out of the snow, each with its centre and the radius around it that holds it
  const T: number[] = [], M: number[] = []
  const corners = new Map<number, number>() // corner -> of how many of them
  for (let t = 0; t < tris.length; t += 3) {
    const k = [tris[t], tris[t + 1], tris[t + 2]]
    if (Math.max(W[k[0] + 1], W[k[1] + 1], W[k[2] + 1]) <= snow + 0.05) continue
    const mx = (W[k[0]] + W[k[1]] + W[k[2]]) / 3, my = (W[k[0] + 1] + W[k[1] + 1] + W[k[2] + 1]) / 3, mz = (W[k[0] + 2] + W[k[1] + 2] + W[k[2] + 2]) / 3
    T.push(...k)
    M.push(mx, my, mz, Math.sqrt(Math.max(...k.map((v) => (W[v] - mx) ** 2 + (W[v + 1] - my) ** 2 + (W[v + 2] - mz) ** 2))))
    for (const v of k) corners.set(v, (corners.get(v) ?? 0) + 1)
  }
  // the points to guard, 0.7-1.7 m over the snow under them: ground, the way out from the middle (x, z), how far out, weight
  const tg: number[] = []
  const target = (x: number, y: number, z: number, n: number) => {
    const g = groundHeight(x, z), rho = Math.hypot(x - c.x, z - c.z)
    if (y > g + 0.7 && y < g + 1.7) tg.push(g, (x - c.x) / rho, (z - c.z) / rho, rho, n)
  }
  for (const [v, n] of corners) target(W[v], W[v + 1], W[v + 2], n)
  for (let i = 0; i < M.length; i += 4) target(M[i], M[i + 1], M[i + 2], 1)
  const balls: { x: number; y: number; z: number; r: number; guards: number[] }[] = []
  for (let i = 0; i < cands.length; i += 3) {
    const x = c.x + cands[i] * c.sx * cos + cands[i + 2] * c.sz * sin, y = c.y + cands[i + 1] * c.sy, z = c.z - cands[i] * c.sx * sin + cands[i + 2] * c.sz * cos
    // the nearest triangle: start from the one with the nearest centre, skip those whose sphere lies farther
    let near = 0, nd = Infinity
    for (let k = 0; k < M.length; k += 4) {
      const e = (M[k] - x) ** 2 + (M[k + 1] - y) ** 2 + (M[k + 2] - z) ** 2
      if (e < nd) {
        nd = e
        near = (k / 4) * 3
      }
    }
    let d2 = triDist2(W, T[near], T[near + 1], T[near + 2], x, y, z)
    for (let k = 0, t = 0; k < M.length; k += 4, t += 3) {
      const lb = Math.sqrt((M[k] - x) ** 2 + (M[k + 1] - y) ** 2 + (M[k + 2] - z) ** 2) - M[k + 3]
      if (lb > 0 && lb * lb >= d2) continue
      d2 = Math.min(d2, triDist2(W, T[t], T[t + 1], T[t + 2], x, y, z))
    }
    const r = Math.sqrt(d2) + 0.2
    if (r <= 0.3) continue
    const guards: number[] = []
    for (let j = 0; j < tg.length; j += 5) {
      const bx = x - c.x, bz = z - c.z, a = bx * tg[j + 1] + bz * tg[j + 2], w = Math.abs(bx * tg[j + 2] - bz * tg[j + 1])
      const dv = Math.max(0, Math.abs(y - (tg[j] + 0.88)) - 0.5), rad = (r + 0.38) ** 2 - w * w - dv * dv
      if (rad > 0 && a + Math.sqrt(rad) >= tg[j + 3] - 0.02) guards.push(j)
    }
    balls.push({ x, y, z, r, guards })
  }
  let left = 0
  for (let j = 0; j < tg.length; j += 5) left += tg[j + 4]
  const done = new Uint8Array(tg.length)
  const out: SkiShape[] = []
  while (out.length < 6 && left > 0) {
    let best: (typeof balls)[number] | null = null, most = 0
    for (const b of balls) {
      let k = 0
      for (const j of b.guards) if (!done[j]) k += tg[j + 4]
      if (k > most) {
        most = k
        best = b
      }
    }
    if (!best) break
    for (const j of best.guards)
      if (!done[j]) {
        done[j] = 1
        left -= tg[j + 4]
      }
    out.push({ kind: 'ball', x: best.x, y: best.y, z: best.z, r: best.r })
  }
  return out
}

export const natureData = lazy(() => {
  const colliders: SkiShape[] = []
  const firs: Item[] = []
  const farFirs: Item[] = []
  const crags: Item[] = []
  const bigCrags: Item[] = []
  const slabs: Item[] = []
  const hedge: Item[] = []
  const shrubs: Item[] = []
  // a crag stops you where its drawn top stands 0.8 m or more over the snow beside it (the lowest of its middle
  // and the ends of its rock, on a slope): balls fitted inside its drawn rock (cragBalls). None whose rock would
  // reach into a road's flat (two did, at the tops of Ridge Road and Snowberry, and stopped skiers on the road)
  const crag = (c: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }) => {
    const road = roadNear(c.x, c.z)
    if (road.i >= 0 && road.d - ROADS[road.i].half < 1.25 * Math.max(c.sx, c.sz)) return
    crags.push(c)
    const cos = Math.cos(c.ry), sin = Math.sin(c.ry), ex = 1.25 * c.sx, ez = 0.95 * c.sz
    const snow = Math.min(...[[0, 0], [ex, 0], [-ex, 0], [0, ez], [0, -ez]].map(([lx, lz]) => groundHeight(c.x + lx * cos + lz * sin, c.z - lx * sin + lz * cos)))
    if (Math.hypot(c.x, c.z) >= 596 || c.y + 1.58 * c.sy - snow < 0.8) return
    colliders.push(...cragBalls(c, snow))
  }

  // alpine firs in the play area: glades between runs, clumps on knolls, thickening toward the woods
  const fir = scatterWedge(3, 3101, 420, {
    r0: 108,
    r1: 556,
    edge: 0.97,
    spacing: 6.2,
    pad: 2,
    density: (x, z, r, off) => {
      // off the chairlift's line and the T-bar's (its ropes and hangers ran through two firs)
      if (liftClear(x, z) < 9 || tbarDist(x, z) < 6) return 0
      if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 40) return 0
      return firDensity(x, z, r, off) * (r < 395 ? 0.75 : 0.95)
    },
  })
  // every fir gets a trunk collider candidate; the sector keeps as many as its collider budget allows,
  // the low snowfields (where everyone walks) first, then the biggest trees up the mountain
  const firColliders: { shape: SkiShape; pri: number }[] = []
  const firCollider = (x: number, y: number, z: number, k: number, bonus = 0) => firColliders.push({ shape: { kind: 'cyl', x, y: y + 1.4, z, r: 0.42 * k + 0.12, hh: 1.6 }, pri: (Math.hypot(x, z) < 450 ? 10 : 0) + k + bonus })
  for (const s of fir) {
    const k = 0.55 + 0.5 * s.t * s.t + (s.r > 400 ? 0.12 : 0)
    firs.push({ x: s.x, y: s.y - 0.35, z: s.z, s: k, ry: s.u * 6.28 })
    if (s.r < 556) firCollider(s.x, s.y, s.z, k)
  }

  // the hills beyond: cheap firs up the glades, thinning with height
  const far = scatterWedge(3, 3107, 520, {
    r0: 556,
    r1: 800,
    edge: 0.965,
    spacing: 8,
    ignoreBlocked: true,
    density: (x, z, r, off) => {
      if (Math.hypot(x - 568, z + 14) < 16) return 0
      return firDensity(x, z, r, off) * (1 - 0.6 * Math.max(0, (r - 640) / 160))
    },
  })
  for (const s of far) farFirs.push({ x: s.x, y: s.y - 0.4, z: s.z, s: 0.8 + 0.6 * s.t, ry: s.u * 6.28 })

  // rock crags: the avalanche ridge and the ridges between runs
  const ridge = scatterWedge(3, 3113, 70, {
    r0: 430,
    r1: 552,
    edge: 0.96,
    spacing: 7,
    density: (x, z, r, off) => {
      if (groomAt(x, z, r, off) > 0.2 || liftClear(x, z) < 10) return 0
      return Math.min(1, rockAt(x, z, r, off) * 1.6 + 0.08)
    },
  })
  for (const s of ridge) {
    const k = 0.9 + 1.4 * s.t
    crag({ x: s.x, y: s.y - 0.35 * k, z: s.z, sx: k * (0.9 + 0.3 * s.u), sy: k * (0.7 + 0.5 * s.t), sz: k, ry: s.u * 6.28 })
  }
  // the summit's rocky rim (behind and beside the shelf)
  const rim = rand(3119)
  for (let i = 0; i < 16; i++) {
    const a = -1.9 + (i / 15) * 3.8 + rim.range(-0.1, 0.1)
    const d = 37 + rim.range(0, 9)
    const x = SUMMIT.x + Math.cos(a) * d, z = SUMMIT.z + Math.sin(a) * d * 1.15
    if (Math.abs(z - LIFT.z) < 9 && x < SUMMIT.x) continue
    if (Math.hypot(x - 568, z + 14) < 14) continue
    const k = 1.6 + rim.range(0, 1.6)
    const y = groundHeight(x, z)
    crag({ x, y: y - 0.4 * k, z, sx: k * 1.1, sy: k * rim.range(0.7, 1.2), sz: k, ry: rim.range(0, 6.28) })
  }
  // layered slabs: rock bands on glade ridges and the jump's flank
  const slab = scatterWedge(3, 3121, 46, {
    r0: 405,
    r1: 552,
    edge: 0.96,
    spacing: 9,
    density: (x, z, r, off) => {
      if (groomAt(x, z, r, off) > 0.15 || liftClear(x, z) < 10) return 0
      const lat = r * off
      const dr = runDist(r, lat, true)
      const jm = jumpMask(r, off)
      return dr > 6 && dr < 22 ? 0.45 : jm > 0.1 && jm < 0.6 ? 0.5 : 0.04
    },
  })
  for (const s of slab) {
    const k = 0.9 + 1.2 * s.t
    const rot = onSlope(s.x, s.z, s.u * 6.28, 0.8, 2)
    const it = { x: s.x, y: s.y - 0.2 * k, z: s.z, s: k, ...rot }
    slabs.push(it)
    // its drawn top stands about 0.8 m or more over the snow beside it (more on the downhill side): its two rock
    // boxes, just inside them
    colliders.push(tilted(it, k, [0, 0.25, 0], [0.95, 0.38, 0.66]), tilted(it, k, [0.4, 0.7, 0.1], [0.66, 0.28, 0.52], [0, 0.4, 0.05]))
  }

  // the far peaks: a few big rock towers on their ridgelines (the highest of a ring of candidate spots)
  const pk = rand(3127)
  for (const [r, lat, rad, h] of PEAKS) {
    const cand: { x: number; y: number; z: number }[] = []
    for (let i = 0; i < 18; i++) {
      const a = pk.range(0, 6.28), d = (0.12 + 0.6 * pk.next()) * rad
      cand.push(P(r + Math.cos(a) * d, lat + Math.sin(a) * d))
    }
    cand.sort((a, b) => b.y - a.y)
    const picked: typeof cand = []
    const n = rad > 60 ? 3 : 2
    for (const c of cand) {
      if (picked.length >= n) break
      if (picked.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < rad * 0.35)) continue
      picked.push(c)
    }
    for (const p of picked) {
      const k = (4.5 + pk.range(0, 3)) * (0.7 + h / 120)
      bigCrags.push({ x: p.x, y: p.y - Math.min(0.4 * k, 2.35), z: p.z, sx: k * pk.range(1.1, 1.5), sy: k * pk.range(0.75, 1.05), sz: k * pk.range(0.9, 1.2), ry: pk.range(0, 6.28) })
    }
  }

  // the farm hedge toward 2 o'clock, with gaps
  const hr = rand(3137)
  for (let r = 112; r < 392; r += 3.1) {
    if ((r > 196 && r < 205) || (r > 286 && r < 294)) continue
    const off = -(14.1 * DEG) + hr.range(-0.001, 0.001)
    const lat = r * off
    if (jumpMask(r, off) > 0.05 && r > JUMP.land0 - 40) continue
    const p = P(r, lat)
    if (blocked(p.x, p.z)) continue
    const s = hr.range(0.85, 1.15), ry = -off + hr.range(-0.08, 0.08)
    // the railway's gap (train.md §4.8): no bush whose 3 m stretch comes within 6 m of the line
    if (!railClear(p.x, p.z, 1.7 * s)) continue
    hedge.push({ x: p.x, y: p.y - 0.12, z: p.z, s, ry })
  }
  // the hedge is a solid wall between its gaps: one collider per run of up to 8 bushes, following the snow
  {
    let run: Item[] = []
    // a wall from a to b (1.5 m past each end) the railway's survey passes: a long box near the line doesn't
    const wallClear = (a: Item, b: Item) => {
      const L = Math.hypot(b.x - a.x, b.z - a.z) || 1
      const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L
      return clearShape(fenceWall(a.x - tx * 1.5, a.z - tz * 1.5, b.x + tx * 1.5, b.z + tz * 1.5, groundHeight, 1.35, 0.6))
    }
    const flush = () => {
      if (run.length) {
        const a = run[0], b = run[run.length - 1]
        const L = Math.hypot(b.x - a.x, b.z - a.z) || 1
        const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L
        colliders.push(fenceWall(a.x - tx * 1.5, a.z - tz * 1.5, b.x + tx * 1.5, b.z + tz * 1.5, groundHeight, 1.35, 0.6))
      }
      run = []
    }
    for (const h of hedge) {
      const last = run[run.length - 1]
      if (last && (Math.hypot(h.x - last.x, h.z - last.z) > 3.6 || run.length >= 8 || !wallClear(run[0], h))) flush()
      run.push(h)
    }
    flush()
  }

  // snow-buried shrubs: small filler on the lower snowfields and glade edges
  const sh = scatterWedge(3, 3141, 150, {
    r0: 110,
    r1: 548,
    edge: 0.95,
    spacing: 9,
    pad: 1,
    density: (x, z, r, off) => {
      if (groomAt(x, z, r, off) > 0.1 || liftClear(x, z) < 8) return 0
      const f = firDensity(x, z, r, off)
      return f > 0.15 && f < 0.6 ? 0.8 : 0.22
    },
  })
  for (const s of sh) shrubs.push({ x: s.x, y: s.y - 0.08, z: s.z, s: 0.8 + 0.6 * s.t, ry: s.u * 6.28 })

  // hand-placed: a fir stand where the lodge meadow meets the woods, a rocky knob with firs on the far
  // flank of the jump ridge
  const handFirs: [number, number, number][] = [
    [316.5, 80.5, 1.1],
    [322.5, 84.5, 0.9],
    [312.5, 82.5, 1.25],
    [325.5, 79, 0.8],
    [480.5, -121, 1.0],
    [489.5, -124, 0.85],
  ]
  for (const [x, z, k] of handFirs) {
    const y = groundHeight(x, z)
    firs.push({ x, y: y - 0.35, z, s: k, ry: x * 1.7 })
    firCollider(x, y, z, k, 10)
  }
  for (const [x, z, k] of [
    [485, -122.5, 1.5],
    [478.5, -119.5, 0.9],
  ] as [number, number, number][]) {
    const y = groundHeight(x, z)
    crag({ x, y: y - 0.35 * k, z, sx: k * 1.15, sy: k * 0.8, sz: k, ry: x })
  }
  shrubs.push({ x: 491, y: groundHeight(491, -121.5) - 0.08, z: -121.5, s: 1.1, ry: 2 })

  firColliders.sort((a, b) => b.pri - a.pri)
  return { colliders, firColliders: firColliders.map((f) => f.shape), firs, farFirs, crags, bigCrags, slabs, hedge, shrubs }
})

export function Nature() {
  const d = natureData()
  return (
    <group name="nature">
      <PropInstances name="firs" prop={firProp()} items={d.firs} castShadow />
      <PropInstances name="far-firs" prop={firFarProp()} items={d.farFirs} />
      <PropInstances name="crags" prop={cragProp()} items={d.crags} castShadow />
      <PropInstances name="peak-crags" prop={cragProp()} items={d.bigCrags} />
      <PropInstances name="slabs" prop={slabProp()} items={d.slabs} />
      <PropInstances name="hedge" prop={hedgeProp()} items={d.hedge} />
      <PropInstances name="shrubs" prop={shrubProp()} items={d.shrubs} />
    </group>
  )
}
