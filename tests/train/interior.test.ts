/**
 * The rider's coach from inside (Interior.tsx) and the glides through it (rules.ts `glidePath`, TrainActivity's board
 * and alight): the shells stand inside rail's bodies and are closed at their ends, and every glide, for every seat, the
 * balcony and either side, reaches its place by a doorway, an open window or the balcony's step, never through a wall,
 * a pillar or the railing. Rail's numbers are cars.ts's (its header and `coachGeometry`), car-local: x forward from the
 * car's centre, y up from the rail top, z right.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type * as THREE from 'three'
import { CONSIST, SEATS, seatLocal } from '../../src/world/rail/timetable.ts'
import { DOOR_X, DOOR_Z, LAST_CAR, doorIndex, glidePath } from '../../src/features/train/rules.ts'
import { INTERIOR, interiorGeometry } from '../../src/features/train/Interior.tsx'

/** Rail's coach (cars.ts). */
const RAIL = {
  /** the side walls' faces (WALL_Z 1.325, 5 cm thick), from x −5 (the last coach: its end wall, −3.9) to 5 */
  wall: [1.3, 1.35],
  /** the side doors, closed panels the glides pass through: |x| (the last coach: its front end only), and y */
  door: [CONSIST.doorX, 4.9],
  doorY: [0.55, 2.67],
  /** the open windows, 1.6 m wide on the bays (the last coach's rear one from x −3.8, by its end wall) */
  windowY: [1.67, 2.67],
  /** the last coach's end wall (x), its closed door 0.8 m wide (|z|) and 1.9 m tall from the floor (y) */
  end: [-3.9, -3.84],
  endDoorZ: 0.4,
  endDoorY: [0.75, 2.65],
  /** the balcony's side railing (z), behind the end wall (x), open for the step between the brass post and the wall */
  railingZ: 1.28,
  railing: [-4.985, -3.9],
  gap: [-4.275, -3.9],
} as const
/** TrainActivity's eyes: standing (DOOR_EYE_Y, the glides' waypoints, is a standing eye over the coach floor) and
 * seated. */
const EYE_STAND = 1.65
const EYE_SIT = 1.57
const DOOR_EYE = SEATS.floorY + EYE_STAND - 0.05

type P3 = readonly [number, number, number]
type Way = { car: number; x: number; z: number }
type Path = (seat: number, side: number, out: Way[]) => number

const within = (v: number, r: readonly [number, number]) => v >= r[0] && v <= r[1]
const steps = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n)
const fmt = (p: P3) => `x ${p[0].toFixed(2)} y ${p[1].toFixed(2)} z ${p[2].toFixed(2)}`
/** Where the leg a → b crosses the plane where coordinate `ax` (0 x, 2 z) is v, or null. */
function cross(a: P3, b: P3, ax: 0 | 2, v: number): P3 | null {
  const da = a[ax] - v, db = b[ax] - v
  if (da === db || da * db > 0) return null
  const f = da / (da - db)
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

/** What the leg a → b of a glide in car `car` passes through that it shouldn't (none when it's clear). */
function legFaults(car: number, a: P3, b: P3): string[] {
  const last = car === LAST_CAR
  const out: string[] = []
  // rail's side walls, through their thickness: a door, else an open window
  const x0 = last ? RAIL.end[0] : -5
  const railDoor = (x: number) => within(last ? x : Math.abs(x), RAIL.door)
  const railWindow = (x: number) => SEATS.bays.some((c) => x >= Math.max(c - 0.8, last ? x0 + 0.1 : -5) && x <= c + 0.8)
  for (const s of [-1, 1])
    for (const z of steps(RAIL.wall[0], RAIL.wall[1], 4)) {
      const p = cross(a, b, 2, s * z)
      if (!p || p[0] < x0 || p[0] > 5) continue
      if (!((railDoor(p[0]) && within(p[1], RAIL.doorY)) || (railWindow(p[0]) && within(p[1], RAIL.windowY)))) out.push(`rail's side wall at ${fmt(p)}`)
    }
  if (last) {
    // the last coach's end face (its end wall and the side walls' ends): only by the end door
    for (const x of steps(RAIL.end[0], RAIL.end[1], 3)) {
      const p = cross(a, b, 0, x)
      if (!p || Math.abs(p[2]) > RAIL.wall[1]) continue
      if (!(Math.abs(p[2]) <= RAIL.endDoorZ && within(p[1], RAIL.endDoorY))) out.push(`rail's end wall at ${fmt(p)}`)
    }
    // the balcony's railing: only in the step's gap
    for (const s of [-1, 1]) {
      const p = cross(a, b, 2, s * RAIL.railingZ)
      if (p && within(p[0], RAIL.railing) && !within(p[0], RAIL.gap)) out.push(`the balcony's railing at ${fmt(p)}`)
    }
  }
  // the interior's walls and their window reveals (out to rail's walls): a door panel, else an open window
  const I = INTERIOR
  const r0 = last ? I.lastX0 : -I.halfL
  const myDoor = (x: number) => within(x, [I.doorX0, I.halfL]) || (!last && within(x, [-I.halfL, -I.doorX0]))
  const myWindow = (x: number) => SEATS.bays.some((c) => x >= Math.max(c - I.winW / 2, r0) && x <= c + I.winW / 2)
  for (const s of [-1, 1])
    for (const z of [I.wallZ, (I.wallZ + RAIL.wall[0]) / 2]) {
      const p = cross(a, b, 2, s * z)
      if (!p || p[0] < r0 || p[0] > I.halfL) continue
      if (!((myDoor(p[0]) && within(p[1], [I.floor, I.head + 0.05])) || (myWindow(p[0]) && within(p[1], [I.sill, I.head])))) out.push(`the interior's wall at ${fmt(p)}`)
    }
  // its bulkheads: only the last coach's rear one, by its door
  for (const x of [r0, I.halfL]) {
    const p = cross(a, b, 0, x)
    if (!p || Math.abs(p[2]) > I.wallZ) continue
    if (!(last && x === r0 && Math.abs(p[2]) <= I.lastDoorZ && within(p[1], [I.floor, I.lastDoorTop]))) out.push(`the interior's bulkhead at ${fmt(p)}`)
  }
  return out
}

/** Every glide's faults, for every seat and the balcony, with the platform on either side: the legs from the first
 * waypoint (just outside the body) through the others to the eye in place. Getting off passes the same legs backward.
 * Not the footplate's: from the engine's cab to the first coach's front door, it still crosses the tender (an open
 * item in central-notes.md). */
function glideFaults(path: Path): string[] {
  const out: string[] = []
  const way: Way[] = [{ car: 0, x: 0, z: 0 }, { car: 0, x: 0, z: 0 }]
  const s = seatLocal(0)
  for (const seat of [...Array.from({ length: 48 }, (_, i) => i), SEATS.balcony]) {
    seatLocal(seat, s)
    const eye: P3 = [s.x, s.y + (seat === SEATS.balcony ? EYE_STAND : EYE_SIT), s.z]
    for (const side of [-1, 1]) {
      const tag = `seat ${seat}, doors on ${side < 0 ? '-z' : '+z'}`
      const n = path(seat, side, way)
      const pts: P3[] = [...way.slice(0, n).map((w): P3 => [w.x, DOOR_EYE, w.z]), eye]
      if (way.slice(0, n).some((w) => w.car !== s.car)) out.push(`${tag}: a waypoint in car ${way.find((w) => w.car !== s.car)?.car}`)
      if (pts[0][2] * side < RAIL.wall[1]) out.push(`${tag}: it starts inside the body, at ${fmt(pts[0])}`)
      for (let i = 0; i + 1 < pts.length; i++) for (const m of legFaults(s.car, pts[i], pts[i + 1])) out.push(`${tag}: ${m}`)
    }
  }
  return out
}

test('every glide reaches its place by a doorway, an open window or the balcony’s step, for every seat, the balcony and either side', () => {
  assert.deepEqual(glideFaults(glidePath), [])
})

test('the test can see a glide through a wall: the old way, from outside a door straight to the seat', () => {
  const byDoor: Path = (seat, side, out) => {
    const d = doorIndex(seat)
    out[0].car = 2 + (d >> 1)
    out[0].x = d & 1 ? -DOOR_X : DOOR_X
    out[0].z = side * DOOR_Z
    return 1
  }
  const faulty = [...new Set(glideFaults(byDoor).map((m) => m.slice(0, m.indexOf(':'))))].sort()
  const expected = [
    // the last coach's rear half (window seats 20–23, aisle seats 44–47) and its balcony, by a rear door it doesn't have
    ...[20, 21, 22, 23, 44, 45, 46, 47, SEATS.balcony].flatMap((n) => [`seat ${n}, doors on -z`, `seat ${n}, doors on +z`]),
    // a near-side aisle seat of a middle bay, at a slant through the corner of the pillar by the door
    ...[26, 28, 34, 36, 42].map((n) => `seat ${n}, doors on -z`),
    ...[27, 29, 35, 37, 43].map((n) => `seat ${n}, doors on +z`),
  ].sort()
  assert.deepEqual(faulty, expected)
})

/** The triangles of g lying in the plane x = X, as their (z, y) corners. */
function facesAt(g: THREE.BufferGeometry, X: number): number[][] {
  const p = g.attributes.position
  const out: number[][] = []
  for (let i = 0; i < p.count; i += 3)
    if ([0, 1, 2].every((k) => Math.abs(p.getX(i + k) - X) < 1e-5)) out.push([0, 1, 2].flatMap((k) => [p.getZ(i + k), p.getY(i + k)]))
  return out
}
function inTriangle(z: number, y: number, t: number[]) {
  const d = (ax: number, ay: number, bx: number, by: number) => (bx - ax) * (y - ay) - (by - ay) * (z - ax)
  const d1 = d(t[0], t[1], t[2], t[3]), d2 = d(t[2], t[3], t[4], t[5]), d3 = d(t[4], t[5], t[0], t[1])
  return !((d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9) && (d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9))
}
/** The points of the room's section (floor to ceiling across the walls, and the clerestory over it) that no face in
 * the plane x = X covers. */
function gapsAt(g: THREE.BufferGeometry, X: number, keep = (_t: number[]) => true): string[] {
  const I = INTERIOR
  const faces = facesAt(g, X).filter(keep)
  const out: string[] = []
  for (let y = I.floor + 0.0125; y < I.clere; y += 0.025) {
    const half = y < I.ceil ? I.wallZ : I.clereZ
    for (let z = -half + 0.0125; z < half; z += 0.025) if (!faces.some((t) => inTriangle(z, y, t))) out.push(`z ${z.toFixed(2)} y ${y.toFixed(2)}`)
  }
  return out
}

test('the shells are closed at both ends, the clerestory too, so no sky shows over a bulkhead', () => {
  const { coach, last } = interiorGeometry()
  const I = INTERIOR
  for (const [name, g, ends] of [
    ['the coach', coach, [-I.halfL, I.halfL]],
    ['the last coach', last, [I.lastX0, I.halfL]],
  ] as const)
    for (const X of ends) {
      const gaps = gapsAt(g, X)
      assert.deepEqual(gaps.slice(0, 5), [], `${name}'s end at x ${X}: ${gaps.length} points open`)
      // the test sees the old ends, open over the ceiling: drop the faces above it
      const open = gapsAt(g, X, (t) => Math.min(t[1], t[3], t[5]) < I.ceil - 1e-5)
      assert.ok(open.length > 0, `${name}'s end at x ${X}: without its clerestory cap nothing shows open`)
    }
})

test('the shells stand inside rail’s bodies: the coach’s between its end walls, the last coach’s behind its end wall', () => {
  const { coach, last } = interiorGeometry()
  const I = INTERIOR
  // rail's own test keeps the last coach out of a room from x −3.83 (its end wall's inner face is at −3.84)
  for (const [name, g, x0] of [
    ['the coach', coach, -I.halfL],
    ['the last coach', last, -3.83],
  ] as const) {
    const p = g.attributes.position
    let min = Infinity
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      min = Math.min(min, x)
      assert.ok(x >= x0 - 1e-5 && x <= I.halfL + 1e-5, `${name}: a vertex at x ${x.toFixed(3)}`)
      assert.ok(Math.abs(z) <= RAIL.wall[1] + 1e-5 && y >= I.floor - 1e-5 && y <= I.clere + 1e-5, `${name}: a vertex at y ${y.toFixed(3)}, z ${z.toFixed(3)}`)
    }
    if (name === 'the last coach') assert.ok(min >= I.lastX0 - 0.011, `the last coach reaches x ${min.toFixed(3)}, behind its bulkhead`)
  }
})
