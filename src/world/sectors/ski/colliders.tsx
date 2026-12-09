/**
 * The ski sector's static colliders: the shared shapes (boxes turned about Y, cylinders, balls) plus boxes
 * tilted any way, so ramps, kickers, the half-pipe's transitions and fences on a slope can follow the
 * surfaces you see instead of standing as invisible walls. All of them live in one fixed rigid body.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { type ColliderDef, FixedColliders, type Shape } from '../scatter'
import type { V3 } from './parts'

/** A box turned by a quaternion (x, y, z, w); x/y/z is its centre. */
export type TiltBox = { kind: 'tbox'; x: number; y: number; z: number; hx: number; hy: number; hz: number; q: [number, number, number, number] }
export type SkiShape = Shape | TiltBox

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()

/**
 * A box whose long axis runs from a to b (world points, any slope), 2·hw wide across it (level) and 2·hh
 * deep along the tilted "up" between them. Fence lines on a slope, rails, beams.
 */
export function bar(a: V3, b: V3, hw: number, hh: number): TiltBox {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const flat = Math.hypot(dx, dz)
  _e.set(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0, 'YXZ')
  _q.setFromEuler(_e)
  return { kind: 'tbox', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, hx: hw, hy: hh, hz: Math.hypot(flat, dy) / 2, q: [_q.x, _q.y, _q.z, _q.w] }
}

/** A slab whose TOP face runs from a to b (y = the surface height there), 2·hw wide, `thick` deep below it. */
export function slab(a: V3, b: V3, hw: number, thick: number): TiltBox {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const th = Math.atan2(dy, Math.hypot(dx, dz)), yaw = Math.atan2(dx, dz)
  // the slab's up axis: level up tipped back against the climb
  const k = thick / 2
  const s = bar([a[0] + Math.sin(th) * Math.sin(yaw) * k, a[1] - Math.cos(th) * k, a[2] + Math.sin(th) * Math.cos(yaw) * k], [b[0] + Math.sin(th) * Math.sin(yaw) * k, b[1] - Math.cos(th) * k, b[2] + Math.sin(th) * Math.cos(yaw) * k], hw, k)
  return s
}

/** An upright wall along the ground from a to b: `h` m tall above the higher end's ground, sunk 0.3 m. */
export function fenceWall(ax: number, az: number, bx: number, bz: number, ground: (x: number, z: number) => number, h: number, hw = 0.15): TiltBox {
  const ha = ground(ax, az), hb = ground(bx, bz)
  const hm = ground((ax + bx) / 2, (az + bz) / 2)
  // follow the slope between the ends; a hump in the middle raises the whole bar a little
  const lift = Math.max(0, hm - (ha + hb) / 2)
  return bar([ax, ha + lift + (h - 0.3) / 2, az], [bx, hb + lift + (h - 0.3) / 2, bz], hw, (h + 0.3) / 2)
}

/** A ski shape as collider props: a tilted box by its quaternion, a plain box turned about Y. */
function skiDef(s: SkiShape): ColliderDef {
  if (s.kind === 'tbox') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], quaternion: s.q }
  if (s.kind === 'box') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], rotation: [0, s.ry ?? 0, 0] }
  if (s.kind === 'cyl') return { shape: 'cylinder', args: [s.hh, s.r], position: [s.x, s.y, s.z] }
  return { shape: 'ball', args: [s.r], position: [s.x, s.y, s.z] }
}

/**
 * The shapes in one fixed body (scatter.tsx's FixedColliders), every collider tagged `tag` when given
 * (activity/colliders.ts). `shapes` must be the same array on every render.
 */
export function SkiColliders({ shapes, tag }: { shapes: SkiShape[]; tag?: string }) {
  const defs = useMemo(() => shapes.map(skiDef), [shapes])
  return <FixedColliders colliders={defs} tag={tag} />
}
