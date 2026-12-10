/**
 * Central's props, merged into Central's own meshes so they cost no draws (build-central.md: ≤ 60 static draws). Each
 * kind's look is a scatter `Prop` that the station sector hands over (the station's lamp, bench and snowman, and the old
 * station's tree, horse and sleigh, carts, stall and phone box), placed by its Placement with its smooth normals kept.
 * Under the waiting room's vault or the shed's glass a prop joins the bare mesh, out on the forecourt the snowy one; its
 * glow joins Central's glow mesh, and every kind but the lamps gets a collider.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../../../world/sectors/scatter'
import { trackCoords } from '../../../world/rail/route'
import { B, D, dAtU, S, toUV } from './frame'
import type { Placement, PropKind } from './index'
import { cylinder, type Solid } from './solids'

/** A look for each kind of prop (a kind without one is left out). */
export type PropSources = Partial<Record<PropKind, Prop>>

/** How a kind collides: a box round it, an upright cylinder round it, the tree's tub and lowest boughs, or not at all. */
export const COLLIDE: Record<PropKind, 'box' | 'cyl' | 'tree' | null> = {
  tree: 'tree',
  sleigh: 'box',
  lamp: null,
  bench: 'box',
  snowman: 'cyl',
  'cart-mail': 'box',
  'cart-cases': 'box',
  newsstand: 'box',
  phone: 'box',
}

const _tc = { s: 0, d: 0 }

/** Whether a spot is under Central's roofs: the waiting room's vault, or the shed over the concourse, P1 and P2. */
export function underRoof(x: number, z: number): boolean {
  const { u, v } = toUV(x, z)
  if (u >= B.hall.u0 && u <= B.hall.u1 && Math.abs(v) <= B.hall.v) return true
  trackCoords(x, z, _tc)
  return _tc.s >= S.p12[0] && _tc.s <= S.p12[1] && _tc.d >= dAtU(_tc.s, B.hall.u1) - 0.5 && _tc.d <= D.p2[1]
}

const Y = new THREE.Vector3(0, 1, 0)

function collider(how: 'box' | 'cyl' | 'tree', geo: THREE.BufferGeometry, p: Placement, s: number): Solid {
  if (!geo.boundingBox) geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const [x, y, z] = p.pos
  if (how === 'tree') return cylinder(x, z, y, y + 3 * s, 2.6 * s, 'tree')
  if (how === 'cyl') return cylinder(x, z, y + bb.min.y * s, y + bb.max.y * s, (Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2) * s * 0.9, p.kind)
  const c = new THREE.Vector3().addVectors(bb.min, bb.max).multiplyScalar(0.5 * s).applyAxisAngle(Y, p.yaw)
  return {
    kind: 'box',
    pos: [x + c.x, y + c.y, z + c.z],
    half: [((bb.max.x - bb.min.x) / 2) * s, ((bb.max.y - bb.min.y) / 2) * s, ((bb.max.z - bb.min.z) / 2) * s],
    rot: [0, p.yaw, 0, 'XYZ'],
    tag: p.kind,
  }
}

const merge = (l: THREE.BufferGeometry[]) => {
  if (!l.length) return null
  const g = mergeGeometries(l, false)
  if (!g) throw new Error('central props: could not merge')
  g.computeBoundingSphere()
  return g
}

/** The props of `list` that `sources` has a look for: snowy, bare and glowing geometry (null when empty), and colliders. */
export function buildProps(list: readonly Placement[], sources: PropSources) {
  const snow: THREE.BufferGeometry[] = [], bare: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = []
  const solids: Solid[] = []
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3()
  for (const p of list) {
    const prop = sources[p.kind]
    if (!prop) continue
    const s = p.scale ?? 1
    m.compose(v.set(p.pos[0], p.pos[1], p.pos[2]), q.setFromEuler(e.set(0, p.yaw, 0)), sc.set(s, s, s))
    if (prop.solid) (underRoof(p.pos[0], p.pos[2]) ? bare : snow).push(prop.solid.clone().applyMatrix4(m))
    if (prop.glow) glow.push(prop.glow.clone().applyMatrix4(m))
    const how = COLLIDE[p.kind]
    if (how && prop.solid) solids.push(collider(how, prop.solid, p, s))
  }
  return { snow: merge(snow), bare: merge(bare), glow: merge(glow), solids }
}

/** One geometry from Central's and its props' (both flat lists of position, normal and colour), or whichever exists. */
export function join(a: THREE.BufferGeometry | null, b: THREE.BufferGeometry | null): THREE.BufferGeometry | null {
  if (!a || !b) return a ?? b
  return merge([a, b])
}
