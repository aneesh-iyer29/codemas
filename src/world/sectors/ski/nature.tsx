/**
 * The ski sector's trees and rocks: tall alpine firs in the glades between the runs and in clumps on the
 * lower snowfields (thickening toward the 4 o'clock woods), cheaper firs over the hills beyond, rock crags
 * on the avalanche ridge, around the summit and on the far peaks, layered rock slabs, and the farm hedge
 * along the border toward 2 o'clock.
 */
import { groundHeight } from '../../shape'
import { buildProp, type Item, type Part, PropInstances, scatterWedge } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { tilted } from './solid'
import { blocked } from '../frame'
import { firDensity, groomAt, JUMP, jumpMask, LIFT, PEAKS, rockAt, runDist, SUMMIT } from '../biomes/ski'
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
  // and the ends of its rock, on a slope): a ball in each end of its rock, sized to the rock's height and depth
  // so neither stands above it
  const crag = (c: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }) => {
    crags.push(c)
    const cos = Math.cos(c.ry), sin = Math.sin(c.ry), ex = 1.25 * c.sx, ez = 0.95 * c.sz
    const snow = Math.min(...[[0, 0], [ex, 0], [-ex, 0], [0, ez], [0, -ez]].map(([lx, lz]) => groundHeight(c.x + lx * cos + lz * sin, c.z - lx * sin + lz * cos)))
    if (Math.hypot(c.x, c.z) >= 596 || c.y + 1.58 * c.sy - snow < 0.8) return
    const r = 0.9 * Math.min(1.05 * c.sy, 0.95 * c.sz), d = 0.45 * (ex - r)
    for (const k of [-1, 1]) colliders.push({ kind: 'ball', x: c.x + k * d * cos, y: c.y + 0.55 * c.sy, z: c.z - k * d * sin, r })
  }

  // alpine firs in the play area: glades between runs, clumps on knolls, thickening toward the woods
  const fir = scatterWedge(3, 3101, 420, {
    r0: 108,
    r1: 556,
    edge: 0.97,
    spacing: 6.2,
    pad: 2,
    density: (x, z, r, off) => {
      if (liftClear(x, z) < 9) return 0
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
    hedge.push({ x: p.x, y: p.y - 0.12, z: p.z, s: hr.range(0.85, 1.15), ry: -off + hr.range(-0.08, 0.08) })
  }
  // the hedge is a solid wall between its gaps: one collider per run of up to 8 bushes, following the snow
  {
    let run: Item[] = []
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
      if (last && (Math.hypot(h.x - last.x, h.z - last.z) > 3.6 || run.length >= 8)) flush()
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
