/**
 * The great hall's pillar line and snow pile (build-castle.md P0): the pillars climb, the pile's hole faces P6, its slot
 * is clear and big enough, a walk off P6's top goes into the slot at every frame rate, a jump off it lands on the pile,
 * and the pile stays inside the hall, clear of the throne's dais and the line. The walk-off and jump use the walker sim
 * (sim.ts); the browser runs (`__codemas.castle.walkOff`) check the same in Rapier.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FACE, faceOutline, HALL, lumpPoints, PILE, PILE_LUMPS, pilePieces, pileToCastle, pillarCol, PILLARS, PILLAR_COL, type PilePiece, type V3 } from '../../src/world/sectors/castle/hall.ts'
import { jumpOff, walkOff } from './sim.ts'

/**
 * Where Rapier's controller lets go of P6's rim: it rides the rim's curve until the capsule's bottom loses touch, its
 * axis R + 0.05 = 0.43 past the collider's edge (measured in the browser on Dec 10 at 60 fps: 5.837 m 0.24 past, 5.661 m
 * 0.39 past, free from 0.54). 0.40 allows for the frame it ends on.
 */
const DELTA = [0.4, 0.43]
const FPS = [30, 45, 60, 90, 120, 144]
const PHASES = Array.from({ length: 24 }, (_, i) => i / 24)
const P6 = PILLARS[PILLARS.length - 1]

test('the pillars climb: 1 m steps, short gaps, flat colliders under low domes', () => {
  assert.ok(PILLARS.length >= 5 && PILLARS.length <= 6)
  PILLARS.forEach((p, i) => {
    const c = pillarCol(i)
    assert.ok(c.r >= 0.9, `P${i + 1} collider r ${c.r}`)
    if (i === 0) return
    const q = PILLARS[i - 1]
    assert.ok(p.h > q.h && p.h - q.h <= 1.1, `P${i + 1} step ${p.h - q.h}`)
    const gap = Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r
    assert.ok(gap > 0 && gap <= 1.6, `P${i + 1} gap ${gap}`)
  })
  assert.equal(PILLARS[0].h, 1)
  assert.equal(PILLARS[PILLARS.length - 1].h, 6)
  assert.ok(PILLAR_COL.crown <= 0.25, 'the drawn crown stands at most 0.25 over the collider')
})

test('the hole faces the tallest pillar', () => {
  assert.ok(Math.abs(PILE.yaw - Math.atan2(P6.x - PILE.x, P6.z - PILE.z)) < 1e-9)
  // the face's normal (pile-local +Z) points at P6's centre
  const [nx, , nz] = pileToCastle(0, 0, 1, [0, 0, 0], false)
  const ax = nx - PILE.x, az = nz - PILE.z, bx = P6.x - PILE.x, bz = P6.z - PILE.z
  assert.ok((ax * bx + az * bz) / Math.hypot(bx, bz) > 0.9999)
})

const TC = Math.cos(PILE.tilt), TS = Math.sin(PILE.tilt)
/** The face's leaning frame from the yaw-only one (castleToPile's lean), and back. */
const toLean = ([x, y, z]: V3): V3 => [x, y * TC - z * TS, y * TS + z * TC]
const toYaw = ([x, y, z]: V3): V3 => [x, y * TC + z * TS, -y * TS + z * TC]

/** A piece's points in the face's leaning frame: a hull's or mesh's own points, or a box's 27 grid points (corners, edges, faces). */
function leanPoints(p: PilePiece): V3[] {
  const pts: V3[] = []
  if (p.kind !== 'box') for (let i = 0; i < p.points.length; i += 3) pts.push([p.points[i], p.points[i + 1], p.points[i + 2]])
  else for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) pts.push([p.c[0] + i * p.h[0], p.c[1] + j * p.h[1], p.c[2] + k * p.h[2]])
  return p.lean ? pts : pts.map(toLean)
}

test('the slot is at least 1.0 × 2.2 m and 0.5 m deep, with no collider inside', () => {
  const { slot, ZF } = PILE
  assert.ok(slot.hw * 2 >= 1.0 && slot.h >= 2.2 && slot.d >= 0.5)
  // the slot's volume in the leaning frame, from the pocket's back to 1 m out past the face; each convex piece (each lump
  // of the body's mesh on its own) is clear of it along one of the frame's axes (a separating axis, touching allowed)
  const lo = [-slot.hw, slot.y, ZF - slot.d], hi = [slot.hw, slot.y + slot.h, ZF + 1]
  const convex: [string, V3[]][] = pilePieces().filter((p) => p.kind !== 'mesh').map((p) => [p.name, leanPoints(p)])
  PILE_LUMPS.forEach((_, i) => {
    const q = lumpPoints(i), pts: V3[] = []
    for (let k = 0; k < q.length; k += 3) pts.push(toLean([q[k], q[k + 1], q[k + 2]]))
    convex.push([`lump-${i}`, pts])
  })
  const hits = convex.filter(([, pts]) => [0, 1, 2].every((a) => Math.max(...pts.map((q) => q[a])) > lo[a] + 1e-3 && Math.min(...pts.map((q) => q[a])) < hi[a] - 1e-3))
  assert.deepEqual(hits.map(([n]) => n), [])
  // and the pocket is closed: its floor, sides, roof and back
  for (const n of ['sill', 'jamb-l', 'jamb-r', 'lintel', 'pocket']) assert.ok(pilePieces().some((p) => p.name === n), n)
})

/** Whether (x, y) is inside a polygon, and its distance to the polygon's edges. */
function inPoly(poly: [number, number][], x: number, y: number): { inside: boolean; d: number } {
  let inside = false, d = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    const ex = xi - xj, ey = yi - yj, l2 = ex * ex + ey * ey
    const t = Math.max(0, Math.min(1, ((x - xj) * ex + (y - yj) * ey) / (l2 || 1)))
    d = Math.min(d, Math.hypot(x - xj - t * ex, y - yj - t * ey))
  }
  return { inside, d }
}

test("the face's colliders stay inside its drawn slab (no invisible snow), and the lumps keep out of the hole", () => {
  // the drawn outline (wobble and all), in the leaning frame; its slab from the front (FACE_Z 0.59) back FACE.T
  const outline = faceOutline(28).map(([x, y]) => [x, y - FACE.SINK] as [number, number])
  const out: string[] = []
  for (const p of pilePieces().filter((q) => q.lean))
    for (const [x, y, z] of leanPoints(p)) {
      if (toYaw([x, y, z])[1] < 0.02) continue // under the hall floor
      const { inside, d } = inPoly(outline, x, y)
      if (!inside || d < 0.03 || z > 0.6 + 1e-6 || z < 0.59 - FACE.T) out.push(`${p.name} (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`)
    }
  assert.deepEqual(out, [])
  // the drawn lumps: never through the face's front inside its outline, never in front of the hole's back plate (palace.ts
  // pileFace: FACE_Z − depth) round the hole (child outline ×1.08 across, 1.66 m × 1.04 tall from holeY)
  const back = 0.59 - PILE.slot.d
  for (const [lx, ly, lz, rx, ry, rz] of PILE_LUMPS)
    for (let j = 0; j <= 16; j++)
      for (let k = 0; k < 32; k++) {
        const lat = -Math.PI / 2 + (j * Math.PI) / 16, lon = (k * Math.PI) / 16
        const [x, y, z] = toLean([lx + rx * Math.cos(lat) * Math.cos(lon), ly + ry * Math.sin(lat), lz + rz * Math.cos(lat) * Math.sin(lon)])
        if (inPoly(outline, x, y).inside) assert.ok(z <= 0.59, `a lump through the face at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`)
        if (Math.abs(x) < 0.62 && y > PILE.holeY - 0.05 && y < PILE.holeY + 1.75) assert.ok(z < back, `a lump in the hole at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`)
      }
})

test('a walk off P6 at walking speed goes into the slot at every frame rate (keyboard, and a touch stick held full)', () => {
  const misses: string[] = []
  let sill = Infinity, lintel = Infinity
  for (const fps of FPS)
    for (const delta of DELTA)
      for (const phase of PHASES) {
        const a = walkOff({ fps, delta, phase })
        sill = Math.min(sill, a.sill)
        lintel = Math.min(lintel, a.lintel)
        if (a.verdict !== 'in' || a.sill < 0.05 || a.lintel < 0.05) misses.push(`${fps} fps δ ${delta} phase ${phase.toFixed(2)}: ${a.verdict} (sill ${a.sill.toFixed(2)}, lintel ${a.lintel.toFixed(2)})`)
      }
  assert.deepEqual(misses, [], `least clearance: sill ${sill.toFixed(2)}, lintel ${lintel.toFixed(2)}`)
})

test('a jump off P6 at walking speed lands on the pile, over the face', () => {
  for (const fps of FPS)
    for (const from of [-0.5, 0, 0.5])
      for (const phase of [0, 0.5]) {
        const j = jumpOff({ fps, phase, from })
        assert.ok(['face-top', 'pile'].includes(j.on), `${fps} fps from ${from}: ${j.on} at ${j.s.toFixed(2)}`)
        assert.ok(j.clear >= 0.05, `${fps} fps from ${from}: ${j.clear.toFixed(2)} over the face's edge`)
      }
})

/** Castle-local points round the pile: its lumps' outlines, the face's slab, every collider piece's points. */
function pilePoints(): [number, number][] {
  const pts: [number, number][] = []
  const at = (x: number, y: number, z: number, tilted: boolean) => {
    const p = pileToCastle(x, y, z, [0, 0, 0], tilted)
    pts.push([p[0], p[2]])
  }
  for (const [x, y, z, sx, , sz] of PILE_LUMPS) for (let k = 0; k < 32; k++) at(x + sx * Math.cos((k / 32) * Math.PI * 2), y, z + sz * Math.sin((k / 32) * Math.PI * 2), false)
  for (const sx of [-FACE.W, FACE.W]) for (const z of [0.59 - FACE.T, 0.59]) at(sx, 0, z, true)
  for (const p of pilePieces()) for (const q of leanPoints(p)) at(q[0], q[1], q[2], true)
  return pts
}

test('the pile stays inside the hall, off the east wall, the throne dais and its braziers', () => {
  // fortress.ts: the throne at (12.9, −11), its dais box x 11.5…15.5, z −14.5…−7.5, braziers at (10.5, −14) and (10.5, −8), r 0.45
  const dais = { x0: 11.5, x1: 15.5, z0: -14.5, z1: -7.5 }
  for (const [x, z] of pilePoints()) {
    assert.ok(x <= 14.3, `x ${x.toFixed(2)}`)
    assert.ok(x >= -HALL.HX + 0.3 && z >= HALL.Z0 + 0.3 && z <= HALL.Z1 - 0.3, `(${x.toFixed(2)}, ${z.toFixed(2)})`)
    const dx = Math.max(dais.x0 - x, 0, x - dais.x1), dz = Math.max(dais.z0 - z, 0, z - dais.z1)
    assert.ok(Math.hypot(dx, dz) >= 0.5, `(${x.toFixed(2)}, ${z.toFixed(2)}) by the dais`)
    for (const bz of [-14, -8]) assert.ok(Math.hypot(x - 10.5, z - bz) >= 0.45 + 0.5, `(${x.toFixed(2)}, ${z.toFixed(2)}) by a brazier`)
  }
})

test('the snow knocked out of the hole stays clear of P6', () => {
  // the spill (fortress.ts): chunks across ±1.8 m, 0.3…2.5 m out from the face, up to 0.44 m across; domes to 1.6 m out
  const foot = P6.r * 1.32
  for (const x of [-1.8, 0, 1.8])
    for (const out of [0.3, 2.5 + 0.22, 1.6]) {
      const [px, , pz] = pileToCastle(x, 0, PILE.ZF + out, [0, 0, 0], false)
      assert.ok(Math.hypot(px - P6.x, pz - P6.z) - foot >= 1.5, `spill at ${x}, ${out}`)
    }
})
