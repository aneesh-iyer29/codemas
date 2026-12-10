/**
 * Where a skier's skis and poles go (build-ski change 14), shared by your own rig (SkiRig.tsx), other skiers'
 * (RemoteSkis.tsx) and the chairlift's dangling pair (LiftRide.tsx), so they can't drift apart. A skier's frame is
 * (x, y, z), the snow under the avatar's root (its root sits SNOW_TO_ROOT over it), the yaw it faces, the snow's normal
 * under the skis (straight up in the air), its lean (−1..1, positive leans right) and its crouch (0..1).
 */
import * as THREE from 'three'

export const SKI_LEN = 1.7
export const POLE_LEN = 1.15
/**
 * The groomed decal sits 5 cm over the ground mesh (Groomed.tsx), so the skis ride on top of it: their centre this far
 * above the snow, 3.5 cm thick; the soles on the bindings and the avatar root 0.05 above the soles.
 */
export const SKI_LIFT = 0.075
export const SNOW_TO_ROOT = SKI_LIFT + 0.0175 + 0.03 + 0.05
/** The avatar's ski lean rolls the whole body about the line between the soles, 40° at a full lean (Avatar.tsx). */
export const LEAN_ROLL = (40 * Math.PI) / 180
/** Each ski under its boot: the avatar's feet stand about 0.4 m apart, skiing or seated (Avatar.tsx: hips ±0.16, legs splayed). */
export const SKI_SIDE = 0.2
/** Body-frame hands of the avatar's ski pose (Avatar.tsx): x ±0.48, +0.73, 0.25 m ahead; a tuck brings them to +0.52, 0.6 m ahead. */
const HAND = { x: 0.48, y: 0.73, ahead: 0.25, tuckY: 0.52, tuckAhead: 0.6 }
/** A seated lift rider's skis hang off the boots, tips down: their centres this far under and ahead of the seat point, pitched this much. */
export const DANGLE = { down: 0.5, ahead: 0.5, tilt: 0.32 }

const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _f = new THREE.Vector3()
const _r = new THREE.Vector3()
const _u = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _n = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _basis = new THREE.Matrix4()
const Y = new THREE.Vector3(0, 1, 0)

/**
 * Ski `side` (−1 left, 1 right) on the snow: forward is the facing laid onto the snow, and it rolls onto its edge about
 * that line with the boots, LEAN_ROLL at a full lean (a right lean puts the tops to the right).
 */
export function skiMatrix(out: THREE.Matrix4, side: number, x: number, y: number, z: number, yaw: number, nx: number, ny: number, nz: number, lean: number) {
  _u.set(nx, ny, nz).normalize()
  _f.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  _f.addScaledVector(_u, -_f.dot(_u)).normalize()
  _r.crossVectors(_f, _u).normalize() // right = forward × up
  _p.set(x, y, z).addScaledVector(_r, side * SKI_SIDE).addScaledVector(_u, SKI_LIFT)
  _a.copy(_u).applyAxisAngle(_f, lean * LEAN_ROLL)
  _b.crossVectors(_f, _a).normalize()
  _basis.makeBasis(_b, _a, _n.copy(_f).negate())
  _q.setFromRotationMatrix(_basis)
  _s.set(0.095, 0.035, SKI_LEN)
  return out.compose(_p, _q, _s)
}

/**
 * Pole `side` from the hand back and down to the snow, tucked under the arm in a tuck. The body faces yaw, upright, and
 * the lean rolls it about the line between the soles.
 */
export function poleMatrix(out: THREE.Matrix4, side: number, x: number, y: number, z: number, yaw: number, lean: number, crouch: number) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const hy = HAND.y + (HAND.tuckY - HAND.y) * crouch
  const ha = HAND.ahead + (HAND.tuckAhead - HAND.ahead) * crouch
  const th = LEAN_ROLL * lean
  const cs = Math.cos(th), sn = Math.sin(th)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw) // the body's right, flat
  const dUp = -0.86 + 0.6 * crouch, dBack = 0.5 + 0.45 * crouch
  const dl = Math.hypot(dUp, dBack)
  // the hand, rolled (x right, y up) about the soles
  const bx = side * HAND.x, by = hy + SNOW_TO_ROOT
  const lx = bx * cs + by * sn
  const ly = -bx * sn + by * cs
  // down and back (behind = −forward)
  _a.set(-fx * (dBack / dl), dUp / dl, -fz * (dBack / dl))
  _p.set(x + rx * lx + fx * ha, y + ly, z + rz * lx + fz * ha).addScaledVector(_a, POLE_LEN * 0.5 - 0.08)
  _q.setFromUnitVectors(Y, _a)
  _s.set(0.028, POLE_LEN, 0.028)
  return out.compose(_p, _q, _s)
}

/** A seated rider's ski `side`, hanging tips down: from the seat point (sx, sy, sz) of a rider facing `yaw`. */
export function danglingSkiMatrix(out: THREE.Matrix4, side: number, sx: number, sy: number, sz: number, yaw: number) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw)
  _p.set(sx + fx * DANGLE.ahead + rx * side * SKI_SIDE, sy - DANGLE.down, sz + fz * DANGLE.ahead + rz * side * SKI_SIDE)
  // the rider faces −z: pitching by −tilt about x puts the tips (ahead) down
  _q.setFromEuler(_e.set(-DANGLE.tilt, yaw, 0))
  _s.set(0.095, 0.035, SKI_LEN)
  return out.compose(_p, _q, _s)
}
