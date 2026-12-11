/**
 * The ring trains (build-rail.md P0 "Tests"): every car stands on the line, trains keep at least 50 m apart, the car
 * matrices are the poses, and the car geometry keeps out of the spaces riders use (Central's coach interior, the
 * footplate, the balcony) and inside the loading gauge.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type * as THREE from 'three'
import '../../src/world/shape.ts'
import { BOGIE_INSET, CONSIST, PARKED, PERIOD, TRAINS, carPose, trainState, type RailPose } from '../../src/world/rail/timetable.ts'
import { RAIL_TOP, railPose, ringLength } from '../../src/world/rail/route.ts'
import { CARS, consistMatrices } from '../../src/world/rail/rollingStock.ts'
import { coachGeometry, engineGeometry, plateGeometry, tenderGeometry } from '../../src/world/rail/cars.ts'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n
const pose = (): RailPose => ({ x: 0, y: 0, z: 0, yaw: 0, grade: 0 })
const st = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

test('every running car rides its bogies: both on the rail, the body on the chord between them', () => {
  const p = pose(), a = pose(), b = pose()
  let worstBogie = 0, worstCentre = 0, worstSag = 0, worstYaw = 0
  for (let t = 0.25; t < PERIOD; t += 2.5)
    for (let k = 0; k < TRAINS; k++) {
      const front = trainState(k, t, st).frontS
      for (let i = 0; i < CARS; i++) {
        carPose(k, i, t, p)
        const s = front - CONSIST.front[i], len = CONSIST.length[i], half = len / 2 - BOGIE_INSET[i]
        railPose(s - BOGIE_INSET[i], a)
        railPose(s - len + BOGIE_INSET[i], b)
        // each bogie's rail point lies on the car's centre line (forward with the grade), `half` from its centre
        const fx = Math.cos(p.yaw), fz = -Math.sin(p.yaw)
        for (const [r, sign] of [[a, 1], [b, -1]] as const) {
          const dx = r.x - p.x, dz = r.z - p.z
          const along = dx * fx + dz * fz, across = dx * -fz + dz * fx, up = r.y - p.y - along * p.grade
          worstBogie = Math.max(worstBogie, Math.abs(across), Math.abs(up), Math.abs(along - sign * half))
        }
        railPose(s - len / 2, a)
        worstCentre = Math.max(worstCentre, Math.hypot(p.x - a.x, p.z - a.z))
        worstSag = Math.max(worstSag, Math.abs(p.y - a.y))
        worstYaw = Math.max(worstYaw, Math.abs(wrap(p.yaw - a.yaw)))
      }
    }
  assert.ok(worstBogie < 0.02, `a bogie stands ${worstBogie.toFixed(3)} m off the rail`)
  // mid-car the chord sags inside a curve (6.2 m on r ≈ 280 m: 2 cm) and off a grade break (half the bogie spacing
  // times half the change: under 8 cm for the line's 5 % at most)
  assert.ok(worstCentre < 0.05, `a car centre stands ${worstCentre.toFixed(3)} m off the line`)
  assert.ok(worstSag < 0.1, `a car centre stands ${worstSag.toFixed(3)} m off the rail top`)
  assert.ok(worstYaw < 0.02, `a car turns ${worstYaw.toFixed(4)} rad off the line`)
})

test('the parked trains stand still and level on Central’s pad', () => {
  const a = pose(), b = pose()
  for (let k = TRAINS; k < TRAINS + PARKED; k++)
    for (let i = 0; i < CARS; i++) {
      carPose(k, i, 0, a)
      carPose(k, i, 1234.5, b)
      assert.deepEqual([b.x, b.y, b.z, b.yaw], [a.x, a.y, a.z, a.yaw], `parked train ${k} car ${i} moved`)
      assert.equal(a.y, RAIL_TOP)
      assert.equal(a.grade, 0)
    }
})

/** Whether two cars' footprints overlap: rectangles hx long (half, buffers included) and 1.45 wide (half), by separating axes. */
function overlap(a: RailPose, ahx: number, b: RailPose, bhx: number): boolean {
  const HZ = 1.45, dx = b.x - a.x, dz = b.z - a.z
  const radius = (p: RailPose, hx: number, ux: number, uz: number) =>
    hx * Math.abs(Math.cos(p.yaw) * ux - Math.sin(p.yaw) * uz) + HZ * Math.abs(Math.sin(p.yaw) * ux + Math.cos(p.yaw) * uz)
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const ux = Math.cos(yaw), uz = -Math.sin(yaw)
    if (Math.abs(dx * ux + dz * uz) > radius(a, ahx, ux, uz) + radius(b, bhx, ux, uz)) return false
  }
  return true
}

test('trains keep at least 50 m apart, and no two cars of different trains overlap', () => {
  const p = Array.from({ length: (TRAINS + PARKED) * CARS }, pose)
  let minGap = Infinity
  for (let t = 0.5; t < PERIOD; t += 1) {
    const front = Array.from({ length: TRAINS }, (_, k) => trainState(k, t, st).frontS)
    for (let a = 0; a < TRAINS; a++)
      for (let b = 0; b < TRAINS; b++) if (a !== b) minGap = Math.min(minGap, mod(front[a] - CONSIST.total - front[b], L))
    for (let k = 0; k < TRAINS + PARKED; k++) for (let i = 0; i < CARS; i++) carPose(k, i, t, p[k * CARS + i])
    for (let u = 0; u < p.length; u++)
      for (let v = u + 1; v < p.length; v++) {
        if (Math.floor(u / CARS) === Math.floor(v / CARS)) continue
        const hu = CONSIST.length[u % CARS] / 2 + 0.25, hv = CONSIST.length[v % CARS] / 2 + 0.25
        if (!overlap(p[u], hu, p[v], hv)) continue
        const d = Math.hypot(p[u].x - p[v].x, p[u].z - p[v].z)
        assert.fail(`t ${t}: car ${u % CARS} of train ${Math.floor(u / CARS)} and car ${v % CARS} of train ${Math.floor(v / CARS)} overlap, ${d.toFixed(1)} m apart`)
      }
  }
  assert.ok(minGap >= 50, `two trains came within ${minGap.toFixed(1)} m`)
})

test('consistMatrices: each car matrix is its pose (translation, yaw, pitch), orthonormal', () => {
  const m = new Float32Array(16 * CARS), p = pose()
  for (const [k, t] of [[0, 20], [1, 233.3], [3, 401], [4, 10], [5, 99]] as const) {
    assert.equal(consistMatrices(k, t, m), CARS)
    for (let i = 0; i < CARS; i++) {
      carPose(k, i, t, p)
      const o = i * 16, g = Math.atan(p.grade)
      const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-4, `${what}: ${a} vs ${b}`)
      close(m[o + 12], p.x, 'x')
      close(m[o + 13], p.y, 'y')
      close(m[o + 14], p.z, 'z')
      close(m[o], Math.cos(p.yaw) * Math.cos(g), 'forward x')
      close(m[o + 1], Math.sin(g), 'forward y')
      close(m[o + 2], -Math.sin(p.yaw) * Math.cos(g), 'forward z')
      for (const [a, b] of [[0, 4], [0, 8], [4, 8]]) close(m[o + a] * m[o + b] + m[o + a + 1] * m[o + b + 1] + m[o + a + 2] * m[o + b + 2], 0, 'axes square')
      for (const a of [0, 4, 8]) close(Math.hypot(m[o + a], m[o + a + 1], m[o + a + 2]), 1, 'unit axis')
    }
  }
})

/** Every vertex of a geometry's position attribute, as [x, y, z]. */
function* verts(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) yield [p.getX(i), p.getY(i), p.getZ(i)] as const
}
type Box = { x: [number, number]; y: [number, number]; z: [number, number] }
const inside = ([x, y, z]: readonly [number, number, number], b: Box) => x > b.x[0] && x < b.x[1] && y > b.y[0] && y < b.y[1] && z > b.z[0] && z < b.z[1]

test('the cars build, finite, within budget, inside the loading gauge', () => {
  const cars = { engine: engineGeometry(), tender: tenderGeometry(), coach: coachGeometry(false), last: coachGeometry(true) }
  const budget = { engine: 7000, tender: 1500, coach: 2500, last: 2500 }
  // the engine's drawbar reaches into the gap to the tender's
  const half = { engine: 5.3, tender: 3.0, coach: 5.25, last: 5.25 }
  let total = 0
  for (const [name, c] of Object.entries(cars) as [keyof typeof cars, (typeof cars)['engine']][]) {
    const tris = c.solid.attributes.position.count / 3 + (c.glow ? c.glow.attributes.position.count / 3 : 0)
    total += tris * (name === 'coach' ? 2 : 1)
    assert.ok(tris <= budget[name], `${name}: ${tris} triangles`)
    assert.ok(c.solid.attributes.liv, `${name} has no livery attribute`)
    for (const g of [c.solid, c.glow]) {
      if (!g) continue
      for (const v of verts(g)) {
        assert.ok(v.every(Number.isFinite), `${name}: a vertex is not finite`)
        // loading gauge: over the rail top, under 4.4 m (the clerestory's vents), 1.6 m either side, within the car's
        // length and buffers
        assert.ok(v[1] >= -0.01 && v[1] <= 4.4 && Math.abs(v[2]) <= 1.6 && Math.abs(v[0]) <= half[name], `${name}: vertex ${v.map((n) => n.toFixed(2))} outside the gauge`)
      }
    }
  }
  assert.ok(engineGeometry().solid.attributes.spin, 'the engine has no motion attribute')
  assert.ok(total <= 14000, `a train is ${total} triangles`)
  assert.equal(plateGeometry().attributes.position.count, 12)
})

test('no part of a coach reaches into Central’s interior, the footplate rider or the balcony rider', () => {
  // Interior.tsx: walls at |z| 1.25, floor 0.75, ceiling 3.12 (3.55 under the clerestory, |z| < 0.55), bulkheads at ±4.9
  const room = (x0: number): Box[] => [
    { x: [x0, 4.9], y: [0.76, 3.11], z: [-1.24, 1.24] },
    { x: [x0, 4.9], y: [3.11, 3.54], z: [-0.54, 0.54] },
  ]
  const check = (name: string, g: THREE.BufferGeometry | null, boxes: Box[]) => {
    if (!g) return
    for (const v of verts(g)) for (const b of boxes) assert.ok(!inside(v, b), `${name}: vertex ${v.map((n) => n.toFixed(2))} inside ${JSON.stringify(b)}`)
  }
  const coach = coachGeometry(false), last = coachGeometry(true), engine = engineGeometry()
  check('coach', coach.solid, room(-4.9))
  check('coach glow', coach.glow, room(-4.9))
  // the last coach's room ends at its bulkhead (x −3.84); its balcony rider stands at x −4.2, z 0 (seat 90), about
  // 0.25 m round
  const balcony: Box = { x: [-4.5, -3.95], y: [0.76, 2.55], z: [-0.35, 0.35] }
  check('last coach', last.solid, [...room(-3.83), balcony])
  check('last coach glow', last.glow, [...room(-3.83), balcony])
  // the footplate rider stands at x −3.4, z −0.55, soles 0.75 (seat 95)
  check('engine', engine.solid, [{ x: [-3.78, -3.02], y: [0.76, 2.55], z: [-0.93, -0.17] }])
})
