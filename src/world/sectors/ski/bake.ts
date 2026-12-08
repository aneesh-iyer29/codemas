/**
 * Baking: many placed instances of different props merged into one geometry (one solid + one glow mesh),
 * for clusters of one-off and few-off props (a hut with its benches, racks, signs and sleds). It turns a
 * dozen draw calls into one or two. Per-instance tints are baked into the vertex colours.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Item, Prop } from '../scatter'

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

/** Merge every (prop, item) into one Prop in the frame of (ox, oy, oz). */
export function bake(entries: { prop: Prop; item: Item }[], ox: number, oy: number, oz: number): Prop {
  const solid: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  for (const { prop, item } of entries) {
    const s = item.s ?? 1
    _m.compose(_p.set(item.x - ox, item.y - oy, item.z - oz), _q.setFromEuler(_e.set(item.rx ?? 0, item.ry ?? 0, item.rz ?? 0)), _s.set(item.sx ?? s, item.sy ?? s, item.sz ?? s))
    for (const [src, out] of [
      [prop.solid, solid],
      [prop.glow, glow],
    ] as const) {
      if (!src) continue
      const g = src.clone()
      g.applyMatrix4(_m)
      if (item.color !== undefined) {
        _c.set(item.color)
        const col = g.attributes.color as THREE.BufferAttribute
        for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * _c.r, col.getY(i) * _c.g, col.getZ(i) * _c.b)
      }
      out.push(g)
    }
  }
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('bake: could not merge')
    g.computeBoundingSphere()
    return g
  }
  return { solid: merge(solid), glow: merge(glow) }
}
