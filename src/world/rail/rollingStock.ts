/**
 * The ring trains' rolling stock (train.md §5.5; build-rail.md, checkpoint R2): the consist's numbers and the coach
 * frame the ride reads, the liveries, and the car matrices. The instanced cars themselves (engine and tender from the
 * Express builders in `sectors/station/poi.ts`, the new clerestory coach, wheels, rods, steam, far LOD) come with P0;
 * nothing here changes when they do.
 *
 * **Car-local frame** (the same as timetable.ts): metres; x forward from the car's centre (toward the engine), y up
 * from the rail top (RAIL_TOP, 0.41 above the bed), z to the right looking forward. train.md §3.6 writes z to the left;
 * the frame is right-handed so that a car's world matrix is a plain yaw and pitch: T(carPose) · Ry(yaw) · Rz(atan grade).
 * (The Express builders measure y from the bed: their parts stand RAIL_TOP lower in this frame.)
 *
 * **The consist** (stops.ts CONSIST): engine 9.6 m, tender 5.4 m, three 10 m coaches, 0.45 m between cars, 46.8 m from
 * the engine's nose to the last coach's tail. Car i's centre is `carCentre(i)` behind the nose.
 *
 * **The coach** (cars 2–4: 10 m over the body, x −5 … +5; 2.7 m wide, z −1.35 … +1.35; 4.3 m to the clerestory top):
 * - Floor: y 0.75 (SEATS.floorY; bed + 1.16, so 0.21 above a platform at bed + 0.95).
 * - Seats 0–47: 4 bays a side at x 3.3, 1.1, −1.1, −3.3 (front to back), all facing forward. Window seats (0–23) at
 *   z ±0.85, aisle seats (24–47) at z ±0.35. Seat n is in coach 2 + ⌊(n mod 24) / 8⌋, bay ⌊(n mod 8) / 2⌋, on the
 *   left (−z) when n is even. `seatLocal` gives the avatar root, y 0.52: the 'sit' pose's seat is 0.45 above it, its
 *   soles hang 0.23 above it, and a seated eye is about root + 1.57 (bed + 2.5).
 * - Windows: 4 a side, open, 1.6 × 1.0 m, centred on the bays, sill at bed + 2.08 (y 1.67).
 * - Doors: one at each end on both sides, centred at x ±4.2 (`CAR.doorOffsets`; CONSIST.doorX), at z ±1.35, sill at
 *   the floor. A halt's stand spots face the doors on the platform, 3.45 m from the centreline (stops.ts `stands`).
 * - Seat 90, the rear balcony: the last coach (car 4), x −4.2, z 0, standing (root y 0.8), facing back down the line.
 *   The balcony is the last coach's open rear end, x −5 … −3.6, with a railing and a tail lamp.
 * - Seat 95, the footplate: the engine (car 0), x −3.4, z −0.55 (left of the cab, the outer side on the ring's
 *   clockwise run), standing (root y 0.8), facing forward along the boiler.
 */
import type * as THREE from 'three'
import { carPose, CONSIST, PARKED, seatLocal as seatOf, SEATS, TRAINS } from './timetable.ts'
import type { RailPose } from './route.ts'

/** Per car, nose to tail (0 engine, 1 tender, 2–4 coaches): lengths over the body, door centres (x), and the seats. */
export const CAR: { length: number[]; doorOffsets: number[][]; seatCount: number } = {
  length: [...CONSIST.length],
  doorOffsets: CONSIST.length.map((_, i) => ((CONSIST.coaches as readonly number[]).includes(i) ? [CONSIST.doorX, -CONSIST.doorX] : [])),
  seatCount: SEATS.window + SEATS.aisle,
}

/** The cars a consist has: `consistMatrices` writes this many matrices. */
export const CARS = CONSIST.length.length

/**
 * The trains' liveries (train.md §5.5), by train: 0–3 run the timetable (rules.ts TRAIN_NAMES); 4 and 5 stand parked
 * at Central. The body colour tints the livery parts; the lining is the fixed parts' trim (brass and cream as the
 * Express's own, station/poi.ts).
 */
export const LIVERIES: readonly { name: string; body: string; lining: string }[] = [
  { name: 'Hollyberry', body: '#a3202e', lining: '#c9a23a' }, // the Express's crimson, brass
  { name: 'Evergreen', body: '#2f5d45', lining: '#efe6d2' }, // forest green, cream
  { name: 'Starlight', body: '#23305e', lining: '#c8ccd6' }, // midnight blue, silver
  { name: 'Snowdrop', body: '#eee6d4', lining: '#7fb3d9' }, // ivory, sky blue
  { name: 'reserve, maroon', body: '#6d2335', lining: '#c9a23a' },
  { name: 'reserve, slate', body: '#4a5563', lining: '#c8ccd6' },
]
if (LIVERIES.length !== TRAINS + PARKED) throw new Error('rollingStock: one livery per train')

const _pose: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }

/**
 * Train k's car world matrices at rail time t, nose to tail, into `out` (16 floats each, column-major like
 * THREE.Matrix4.elements; car i at out[16 i]). Each maps car-local coordinates to the world: T(x, y, z) at the car's
 * centre on the rail top, then the yaw turning local +x along the line, then the pitch of its grade. Returns how many
 * matrices it wrote (CARS, or fewer if `out` is short). Allocation-free; k 4 and 5 are the parked trains.
 */
export function consistMatrices(k: number, t: number, out: Float32Array): number {
  const n = Math.min(CARS, Math.floor(out.length / 16))
  for (let i = 0; i < n; i++) {
    carPose(k, i, t, _pose)
    const c = Math.cos(_pose.yaw), s = Math.sin(_pose.yaw)
    const g = Math.atan(_pose.grade), cg = Math.cos(g), sg = Math.sin(g)
    const o = i * 16
    out[o] = c * cg
    out[o + 1] = sg
    out[o + 2] = -s * cg
    out[o + 3] = 0
    out[o + 4] = -c * sg
    out[o + 5] = cg
    out[o + 6] = s * sg
    out[o + 7] = 0
    out[o + 8] = s
    out[o + 9] = 0
    out[o + 10] = c
    out[o + 11] = 0
    out[o + 12] = _pose.x
    out[o + 13] = _pose.y
    out[o + 14] = _pose.z
    out[o + 15] = 1
  }
  return n
}

const _seat = { car: 2, x: 0, y: 0, z: 0, back: false }

/** The car a seat is in (0–47: coaches 2–4; 90: car 4, the balcony; 95: car 0, the footplate). */
export function seatCar(seat: number): number {
  return seatOf(seat, _seat).car
}

/**
 * A seat's car-local avatar root (0–23 window, 24–47 aisle, 90 balcony, 95 footplate), the same point as timetable.ts
 * `seatLocal`. `car` is the seat's car (`seatCar(seat)`); the seat number alone fixes the position, so a different car
 * still gets the seat's own point. Put it in the world with that car's matrix from `consistMatrices`.
 */
export function seatLocal(car: number, seat: number, out: THREE.Vector3): THREE.Vector3 {
  void car
  seatOf(seat, _seat)
  return out.set(_seat.x, _seat.y, _seat.z)
}
