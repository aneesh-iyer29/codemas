/**
 * The float (tesseract.md §3), pure: accelerate toward the wish, drag, a soft pull home past the lattice's edge, move,
 * and push out of the rooms (a 0.45 m sphere against the 8 room boxes round it). Level by default (forward follows the
 * view's yaw); `sixdof` flies along the view, pitch included. No allocation per step.
 */
import * as THREE from 'three'
import { cellBelow, cellCentre, GAP, HALF, O, PERIOD } from './lattice'

export const FLOAT = {
  /** accelerations (m/s²): base, then the glide boost after holding forward 1.2–2.2 s */
  accel: 11,
  boost: 17,
  boostFrom: 1.2,
  boostFull: 2.2,
  /** drag (1/s) while moving, and when idle (stops in about 1.9 m from 6.1 m/s) */
  drag: 1.8,
  brake: 3.2,
  /** the body's sphere: keeps the camera's near plane clear of the books */
  radius: 0.45,
  /** a wall contact takes the inward speed and a little more (a soft, padded bounce) */
  bounce: 1.15,
  /** the soft bound: free within these many cells of home per axis, then pulled toward HOME_POINT */
  bound: new THREE.Vector3(4, 7, 6),
  pull: { k: 0.8, max: 12 },
  /** a broken number, or this far from home, puts you back at the arrival */
  lost: 400,
  /** dt is clamped to this */
  maxDt: 1 / 30,
} as const

/** Where the soft bound pulls toward: in front of the home door. */
export const HOME_POINT = new THREE.Vector3(0, 2, -16)

export type FloatState = {
  pos: THREE.Vector3
  vel: THREE.Vector3
  yaw: number
  pitch: number
  /** seconds forward has been held */
  hold: number
  sixdof: boolean
  /** how far past the bound (m), for the "pulls you back" toast */
  excess: number
}
export type FloatWish = { moveX: number; moveY: number; rise: number }

export function newFloatState(): FloatState {
  return { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hold: 0, sixdof: false, excess: 0 }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const _f = new THREE.Vector3()
const _r = new THREE.Vector3()
const _w = new THREE.Vector3()
const _c = new THREE.Vector3()
const _q = new THREE.Vector3()
const _d = new THREE.Vector3()

/** One step. `reset` is where a lost float goes (the arrival). */
export function stepFloat(s: FloatState, wish: FloatWish, dtIn: number, reset: THREE.Vector3): void {
  const dt = Math.min(Math.max(dtIn, 0), FLOAT.maxDt)
  if (dt === 0) return
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw)
  if (s.sixdof) {
    const cp = Math.cos(s.pitch)
    _f.set(-sy * cp, Math.sin(s.pitch), -cy * cp)
  } else _f.set(-sy, 0, -cy)
  _r.set(cy, 0, -sy)
  _w.set(0, wish.rise, 0).addScaledVector(_f, wish.moveY).addScaledVector(_r, wish.moveX)
  if (_w.lengthSq() > 1) _w.normalize()
  s.hold = wish.moveY > 0.5 ? s.hold + dt : 0
  const accel = FLOAT.accel + (FLOAT.boost - FLOAT.accel) * smooth(FLOAT.boostFrom, FLOAT.boostFull, s.hold)
  s.vel.addScaledVector(_w, accel * dt)
  s.vel.multiplyScalar(Math.exp(-(_w.lengthSq() > 0.0025 ? FLOAT.drag : FLOAT.brake) * dt))
  // the soft bound: past it, a pull toward the home door that grows with the excess
  const ex = Math.max(0, Math.abs((s.pos.x - O.x) / PERIOD.x) - FLOAT.bound.x) * PERIOD.x
  const ey = Math.max(0, Math.abs((s.pos.y - O.y) / PERIOD.y) - FLOAT.bound.y) * PERIOD.y
  const ez = Math.max(0, Math.abs((s.pos.z - O.z) / PERIOD.z) - FLOAT.bound.z) * PERIOD.z
  s.excess = Math.hypot(ex, ey, ez)
  if (s.excess > 0) {
    _d.subVectors(HOME_POINT, s.pos)
    const len = _d.length()
    if (len > 1e-6) s.vel.addScaledVector(_d, (Math.min(FLOAT.pull.max, FLOAT.pull.k * s.excess) * dt) / len)
  }
  s.pos.addScaledVector(s.vel, dt)
  collide(s.pos, s.vel)
  if (!Number.isFinite(s.pos.x + s.pos.y + s.pos.z + s.vel.x + s.vel.y + s.vel.z) || s.pos.distanceToSquared(HOME_POINT) > FLOAT.lost * FLOAT.lost) {
    s.pos.copy(reset)
    s.vel.set(0, 0, 0)
    s.hold = 0
  }
}

/**
 * Pushes the sphere at p out of the 8 rooms round it, taking the velocity's inward part (and a little more). The
 * home room's door gap lets you through: behind the back wall's room face and inside the gap's rectangle (shrunk by
 * the radius), home doesn't collide. (Floating on into the gap steps out before you reach the room.)
 */
export function collide(p: THREE.Vector3, v: THREE.Vector3): void {
  const R = FLOAT.radius
  const i0 = cellBelow(p.x, 0), j0 = cellBelow(p.y, 1), k0 = cellBelow(p.z, 2)
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++) {
        const i = i0 + a, j = j0 + b, k = k0 + c
        if (i === 0 && j === 0 && k === 0 && p.z < GAP.z1 && Math.abs(p.x) < GAP.half - R && p.y > GAP.y0 + R && p.y < GAP.y1 - R) continue
        cellCentre(i, j, k, _c)
        _q.set(
          Math.min(Math.max(p.x, _c.x - HALF.x), _c.x + HALF.x),
          Math.min(Math.max(p.y, _c.y - HALF.y), _c.y + HALF.y),
          Math.min(Math.max(p.z, _c.z - HALF.z), _c.z + HALF.z),
        )
        _d.subVectors(p, _q)
        const dist2 = _d.lengthSq()
        if (dist2 >= R * R) continue
        if (dist2 > 1e-12) {
          const dist = Math.sqrt(dist2)
          _d.multiplyScalar(1 / dist)
          p.copy(_q).addScaledVector(_d, R)
        } else {
          // the centre is inside the box: out through the nearest face
          const px = HALF.x - Math.abs(p.x - _c.x), py = HALF.y - Math.abs(p.y - _c.y), pz = HALF.z - Math.abs(p.z - _c.z)
          _d.set(0, 0, 0)
          if (px <= py && px <= pz) _d.x = Math.sign(p.x - _c.x) || 1
          else if (py <= pz) _d.y = Math.sign(p.y - _c.y) || 1
          else _d.z = Math.sign(p.z - _c.z) || 1
          if (_d.x) p.x = _c.x + _d.x * (HALF.x + R)
          if (_d.y) p.y = _c.y + _d.y * (HALF.y + R)
          if (_d.z) p.z = _c.z + _d.z * (HALF.z + R)
        }
        const vn = v.dot(_d)
        if (vn < 0) v.addScaledVector(_d, -vn * FLOAT.bounce)
      }
}
