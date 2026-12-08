/**
 * A ribbon laid on the ground along a polyline, with several vertices across it so its colour (and alpha) can
 * change from edge to middle: the hot stream (deep teal channel, pale shallows) and the geyser's runoff mats
 * (feathered, noisy edges). Faces up; RGBA colours when `color` returns four numbers.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'

export function ribbon(
  pts: [number, number][],
  o: {
    step: number
    lift: number
    /** lateral positions, −1 (left edge) … 1 (right edge) */
    across: number[]
    /** full width at fraction f (0..1) along the ribbon, sample i */
    width: (f: number, i: number) => number
    /** colour [r, g, b] or [r, g, b, a] (linear) at fraction f along and lateral position a */
    color: (f: number, a: number, i: number) => number[]
  },
) {
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / o.step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(pts[pts.length - 1])
  const A = o.across.length
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  let comps = 3
  for (let i = 0; i < dense.length; i++) {
    const [px, pz] = dense[i]
    const [qx, qz] = dense[Math.min(dense.length - 1, i + 1)], [rx, rz] = dense[Math.max(0, i - 1)]
    let tx = qx - rx, tz = qz - rz
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    const f = i / (dense.length - 1)
    const w = o.width(f, i) / 2
    for (const a of o.across) {
      const x = px - tz * a * w, z = pz + tx * a * w
      pos.push(x, groundHeight(x, z) + o.lift, z)
      const c = o.color(f, a, i)
      comps = c.length
      col.push(...c)
    }
  }
  for (let i = 0; i < dense.length - 1; i++)
    for (let k = 0; k < A - 1; k++) {
      const a = i * A + k, b = a + A
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, comps))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make sure it faces up whatever the polyline's direction
  const n = g.attributes.normal
  let up = 0
  for (let i = 0; i < n.count; i++) up += n.getY(i)
  if (up < 0) {
    const ia = g.index!.array as Uint16Array | Uint32Array
    for (let i = 0; i < ia.length; i += 3) [ia[i + 1], ia[i + 2]] = [ia[i + 2], ia[i + 1]]
    g.computeVertexNormals()
  }
  return g
}
