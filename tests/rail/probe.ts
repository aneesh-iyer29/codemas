/**
 * Collider probes for the rail tests (not a test file): whether a point lies inside a collider definition, and the
 * top of the walkable surface over a point of the ground plan.
 */
import * as THREE from 'three'
import type { ColliderDef } from '../../src/world/sectors/scatter.tsx'
import { newTrackAt, trackAt } from '../../src/world/rail/kit.ts'
import { trackCoords } from '../../src/world/rail/route.ts'

const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _t = newTrackAt()

/**
 * The track coordinates of (x, z) in the frame the line's parts are built in: s where the point lies on the line's
 * normal, d along that normal (trackAt's point plus d times its outward vector). route.ts's trackCoords is the ring's
 * polar inverse, which drifts from that frame off the line (0.28 m along s at d 4.6 on some curves), so it only seeds
 * the search here.
 */
export function lineCoords(x: number, z: number, out: { s: number; d: number }): { s: number; d: number } {
  trackCoords(x, z, out)
  for (let i = 0; i < 6; i++) {
    trackAt(out.s, _t)
    const along = (x - _t.x) * _t.fx + (z - _t.z) * _t.fz
    out.s += along
    if (Math.abs(along) < 1e-7) break
  }
  trackAt(out.s, _t)
  out.d = (x - _t.x) * _t.ox + (z - _t.z) * _t.oz
  return out
}

/** Whether (x, y, z) lies inside collider c (a turned cuboid or an upright cylinder), grown by `pad` m. */
export function inside(c: ColliderDef, x: number, y: number, z: number, pad = 0): boolean {
  if (c.rotation || c.frame) throw new Error('probe: rotation and frame are not handled')
  const [px, py, pz] = c.position ?? [0, 0, 0]
  _v.set(x - px, y - py, z - pz)
  if (c.quaternion) _v.applyQuaternion(_q.set(c.quaternion[0], c.quaternion[1], c.quaternion[2], c.quaternion[3]).invert())
  if (c.shape === 'cuboid') return Math.abs(_v.x) <= c.args[0] + pad && Math.abs(_v.y) <= c.args[1] + pad && Math.abs(_v.z) <= c.args[2] + pad
  if (c.shape === 'cylinder') return Math.abs(_v.y) <= c.args[0] + pad && Math.hypot(_v.x, _v.z) <= c.args[1] + pad
  throw new Error(`probe: shape ${c.shape} is not handled`)
}

/** Whether any of `list` holds (x, y, z). */
export const anyInside = (list: readonly ColliderDef[], x: number, y: number, z: number, pad = 0) => list.some((c) => inside(c, x, y, z, pad))

/**
 * The top of the boxes in `list` over the ground-plan point (x, z) (−Infinity where none is): for boxes turned about
 * the vertical only, whose tops are level.
 */
export function topOver(list: readonly ColliderDef[], x: number, z: number): number {
  let y = -Infinity
  for (const c of list) {
    if (c.shape !== 'cuboid') continue
    const q = c.quaternion ?? [0, 0, 0, 1]
    if (Math.abs(q[0]) > 1e-9 || Math.abs(q[2]) > 1e-9) throw new Error('probe: topOver takes boxes turned about the vertical only')
    const [px, py, pz] = c.position ?? [0, 0, 0]
    _v.set(x - px, 0, z - pz).applyQuaternion(_q.set(q[0], q[1], q[2], q[3]).invert())
    if (Math.abs(_v.x) <= c.args[0] && Math.abs(_v.z) <= c.args[2]) y = Math.max(y, py + c.args[1])
  }
  return y
}
