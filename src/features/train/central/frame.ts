/**
 * Codemas Central's frames and measurements (train.md §4.6).
 *
 * - **Station frame** (u, y, v): u out along the spoke at θ 150, v across it toward hour 6, y up from the station yard,
 *   which is level at 0. (u, y, v) is right-handed like (x, y, z). The building is square to it.
 * - **Track frame** (d, y, s): s is the ring's arc length and d the offset from track 1's centreline, outward (route.ts
 *   `trackPoint`). (d, y, s) is right-handed too. Everything that runs along the line (platforms, the shed's ribs, the
 *   boundary wall) is laid in it, so its faces follow R(θ) exactly.
 *
 * Both map a local point to world coordinates; the geometry kit (kit.ts) builds through either.
 */
import { PLATFORM_H, sOfTheta, trackPoint } from '../../../world/rail/route'

export type Pt = [number, number, number]
/** A local frame: (a, y, b) → world, written into `out`. */
export type Frame = (a: number, y: number, b: number, out: Pt) => Pt

const C = Math.sqrt(3) / 2 // −cos 150° (sin 150° is 0.5)

/** Station frame → world. */
export const station: Frame = (u, y, v, out) => {
  out[0] = 0.5 * u - C * v
  out[1] = y
  out[2] = C * u + 0.5 * v
  return out
}

/** World (x, z) → station frame (u, v). */
export function toUV(x: number, z: number, out = { u: 0, v: 0 }) {
  out.u = 0.5 * x + C * z
  out.v = -C * x + 0.5 * z
  return out
}

const _tp = { x: 0, z: 0 }
/** Track frame → world. */
export const track: Frame = (d, y, s, out) => {
  trackPoint(s, d, _tp)
  out[0] = _tp.x
  out[1] = y
  out[2] = _tp.z
  return out
}

/** A station-frame box's yaw for a collider (three.js rotation.y that turns local +X onto u and +Z onto v). */
export const STATION_YAW = -Math.PI / 3

const _uv = { u: 0, v: 0 }
function uvAt(s: number, d: number) {
  trackPoint(s, d, _tp)
  return toUV(_tp.x, _tp.z, _uv)
}

/** The arc length where the line d m off track 1 crosses station v. */
export function sAtV(v: number, d = 0): number {
  let s = sOfTheta(150 + (Math.asin(Math.max(-1, Math.min(1, v / (279.4 + d)))) * 180) / Math.PI)
  for (let i = 0; i < 6; i++) {
    const v0 = uvAt(s, d).v
    const err = v0 - v
    if (Math.abs(err) < 1e-5) break
    const dv = uvAt(s + 0.25, d).v - v0
    s -= (err * 0.25) / dv
  }
  return s
}

/** The offset d, at arc length s, of the point whose station u is `u` (where a radial line meets a wall square to the spoke). */
export function dAtU(s: number, u: number): number {
  let d = u - 279.4
  for (let i = 0; i < 6; i++) {
    const u0 = uvAt(s, d).u
    const err = u0 - u
    if (Math.abs(err) < 1e-5) break
    const du = uvAt(s, d + 0.25).u - u0
    d -= (err * 0.25) / du
  }
  return d
}

/** The tangent's yaw at s (three.js rotation.y turning local +Z along increasing s and +X outward). */
export function trackYaw(s: number): number {
  trackPoint(s - 0.25, 0, _tp)
  const x0 = _tp.x, z0 = _tp.z
  trackPoint(s + 0.25, 0, _tp)
  return Math.atan2(_tp.x - x0, _tp.z - z0)
}

// ---- measurements (train.md §4.6; metres, station or track frame) ----------------------------------------------------

/** The floor of the building, the concourse and every platform. */
export const FLOOR = PLATFORM_H

export const S = {
  /** P1 and P2 run θ 143–157; P3 θ 144–156. */
  p12: [sOfTheta(143), sOfTheta(157)] as const,
  p3: [sOfTheta(144), sOfTheta(156)] as const,
  mid: sOfTheta(150),
}

/** Platform faces and the tracks beside them (track frame d). */
export const D = {
  p1: [-6.4, -1.6] as const,
  p2: [1.6, 9.6] as const,
  track2: 11.5,
  p3: [13.1, 19.4] as const,
  track3: 21.2,
  wall: 23.5,
  /** the shed's outer columns stand on P2, this far out */
  shedFoot: 9.2,
}

/** The building (station frame). */
export const B = {
  forecourt: { u0: 200, u1: 230, v0: -22, v1: 28 },
  steps: { u0: 230, u1: 233, v: 30.6, ramp: 2.5, risers: 5 },
  portico: { u0: 233, u1: 239, v: 30.6, colU: 234.4, colR: 0.8, pitch: 5.2, top: 13.9, ent: 16.1, attic: 18.7 },
  hall: { u0: 239, u1: 261, v: 28, wall: 0.8, spring: 11, crown: 20, crownIn: 19.3 },
  /** the lunette over the front doors (u 239): sill 11, top 19; the thermal window over the concourse doors (u 261): sill 9.8, top 17 */
  lunette: { r: 8 },
  thermal: { r: 6, sill: 9.8 },
  concourse: { u0: 261, u1: 273 },
  /** the shed's ribs spring from the hall's inner wall at this height and from P2's columns at `foot` */
  shed: { spring: 11, foot: 6.6, apex: 15 },
}

/** The footbridge (station frame): deck height, its strip across v, the mezzanine and the stair tower. */
export const G = {
  deck: 6.0,
  v0: 4.2,
  v1: 7.8,
  mezz: { u0: 261, u1: 263.6, v: 12, stairTo: 20.4 },
  end: 306.0,
}

/**
 * The departure board (train.md §5.4): 12 × 4 m on the waiting room's concourse wall, over the middle doorway and under
 * the thermal window, facing the benches. `u` is the wall's inner face; Central carries the dark panel, the train
 * feature draws the board on it.
 */
export const BOARD = { u: B.hall.u1 - B.hall.wall, y: 7.5, v: 0, w: 12, h: 4 }

let ends: readonly [number, number] | null = null
/**
 * The v where the concourse's straight back wall (u 261) meets the ends of the concourse and P1 (about ±32.05), the
 * low end first. The wall runs on past the hall's ends to these, and so do its colliders and the floor strip along it.
 */
export function concourseEnds(): readonly [number, number] {
  if (!ends) {
    const v = S.p12.map((s) => {
      const p = track(dAtU(s, B.concourse.u0), 0, s, [0, 0, 0])
      return toUV(p[0], p[2]).v
    })
    ends = [Math.min(v[0], v[1]), Math.max(v[0], v[1])]
  }
  return ends
}
