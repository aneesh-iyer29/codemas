/**
 * Central's colliders as plain data (no Rapier here, so the builders run in node tests). The station sector turns
 * them into `ColliderDef`s for `FixedColliders`. Boxes are centred, with half extents, turned by an Euler (three.js
 * order given); cylinders stand upright.
 */
import * as THREE from 'three'
import { STATION_YAW, station, track, trackYaw, type Pt } from './frame'

export type Solid =
  | { kind: 'box'; pos: Pt; half: Pt; rot: [number, number, number, 'XYZ' | 'YXZ' | 'YZX']; tag?: string }
  | { kind: 'cyl'; pos: Pt; hh: number; r: number; tag?: string }

const _p: Pt = [0, 0, 0]

/** A box square to the station frame: u0..u1, y0..y1, v0..v1. */
export function stationBox(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, tag?: string): Solid {
  station((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2, _p)
  return { kind: 'box', pos: [_p[0], _p[1], _p[2]], half: [(u1 - u0) / 2, (y1 - y0) / 2, (v1 - v0) / 2], rot: [0, STATION_YAW, 0, 'XYZ'], tag }
}

/** A box along the line: s0..s1 (its chord at d's middle), d0..d1, y0..y1. */
export function trackBox(s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, tag?: string): Solid {
  const dm = (d0 + d1) / 2
  const a = track(dm, 0, s0, [0, 0, 0]), b = track(dm, 0, s1, [0, 0, 0])
  const len = Math.hypot(b[0] - a[0], b[2] - a[2])
  const sm = (s0 + s1) / 2
  track(dm, (y0 + y1) / 2, sm, _p)
  // the chord's middle sits a little inside the arc: move the centre to the chord
  const cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2
  return { kind: 'box', pos: [cx, _p[1], cz], half: [(d1 - d0) / 2, (y1 - y0) / 2, len / 2], rot: [0, trackYaw(sm), 0, 'XYZ'], tag }
}

const _e = new THREE.Euler()
const _n = new THREE.Vector3()

/**
 * A ramp whose top face runs from `lo` (world point on the slope's low edge middle) to `hi`, `w` wide, `t` thick.
 * The box's local Z runs from lo to hi; its top face is the slope.
 */
export function ramp(lo: Pt, hi: Pt, w: number, t = 0.5, tag?: string): Solid {
  const dx = hi[0] - lo[0], dy = hi[1] - lo[1], dz = hi[2] - lo[2]
  const run = Math.hypot(dx, dz), len = Math.hypot(run, dy)
  const yaw = Math.atan2(dx, dz)
  const pitch = -Math.atan2(dy, run) // local +Z tilts up toward hi
  _e.set(pitch, yaw, 0, 'YXZ')
  _n.set(0, 1, 0).applyEuler(_e)
  const pos: Pt = [(lo[0] + hi[0]) / 2 - (_n.x * t) / 2, (lo[1] + hi[1]) / 2 - (_n.y * t) / 2, (lo[2] + hi[2]) / 2 - (_n.z * t) / 2]
  return { kind: 'box', pos, half: [w / 2, t / 2, len / 2], rot: [pitch, yaw, 0, 'YXZ'], tag }
}

export function cylinder(x: number, z: number, y0: number, y1: number, r: number, tag?: string): Solid {
  return { kind: 'cyl', pos: [x, (y0 + y1) / 2, z], hh: (y1 - y0) / 2, r, tag }
}

const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()
const _d = new THREE.Vector3()

/** Is world point p inside the solid (with `pad` m of slack)? For the tests. */
export function inside(sd: Solid, p: Pt, pad = 0): boolean {
  if (sd.kind === 'cyl') return Math.hypot(p[0] - sd.pos[0], p[2] - sd.pos[2]) < sd.r + pad && Math.abs(p[1] - sd.pos[1]) < sd.hh + pad
  _q.setFromEuler(_e.set(sd.rot[0], sd.rot[1], sd.rot[2], sd.rot[3])).invert()
  _v.set(p[0] - sd.pos[0], p[1] - sd.pos[1], p[2] - sd.pos[2]).applyQuaternion(_q)
  return Math.abs(_v.x) < sd.half[0] + pad && Math.abs(_v.y) < sd.half[1] + pad && Math.abs(_v.z) < sd.half[2] + pad
}

/** The top of the solid on the vertical line through world (x, z), or -Infinity if the line misses it. For the tests. */
export function topAt(sd: Solid, x: number, z: number): number {
  if (sd.kind === 'cyl') return Math.hypot(x - sd.pos[0], z - sd.pos[2]) < sd.r ? sd.pos[1] + sd.hh : -Infinity
  _q.setFromEuler(_e.set(sd.rot[0], sd.rot[1], sd.rot[2], sd.rot[3])).invert()
  // the line in the box's frame: o + y·dir, with y measured from the box centre's height
  _v.set(x - sd.pos[0], 0, z - sd.pos[2]).applyQuaternion(_q)
  _d.set(0, 1, 0).applyQuaternion(_q)
  let lo = -Infinity, hi = Infinity
  const o = [_v.x, _v.y, _v.z], dir = [_d.x, _d.y, _d.z]
  for (let i = 0; i < 3; i++) {
    const h = sd.half[i]
    if (Math.abs(dir[i]) < 1e-9) {
      if (Math.abs(o[i]) > h) return -Infinity
      continue
    }
    const t0 = (-h - o[i]) / dir[i], t1 = (h - o[i]) / dir[i]
    lo = Math.max(lo, Math.min(t0, t1))
    hi = Math.min(hi, Math.max(t0, t1))
  }
  return lo <= hi ? sd.pos[1] + hi : -Infinity
}
