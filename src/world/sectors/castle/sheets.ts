/**
 * Ground-hugging sheets for the castle sector, laid exactly on the drawn ground mesh (util.meshY) with vertex
 * colours: multi-row ribbons (footpaths, crevasse beds, the glacier), discs (the court floor, frozen ponds) and
 * merged per material by the sector.
 */
import * as THREE from 'three'
import { meshY } from './util'

type ColorFn = (u: number, v: number, x: number, z: number, out: THREE.Color) => void

/**
 * A ribbon `width` m wide along a polyline of [x, z], with `rows` vertices across, every `step` m along.
 * colour(u, v): u 0..1 along the ribbon, v −1..1 across it. `lift` above the mesh (or a fixed height `flatY`).
 * `taper` narrows both ends over that many metres.
 */
export function ribbon(pts: [number, number][], width: number, color: ColorFn, o: { rows?: number; step?: number; lift?: number; flatY?: number; taper?: number; yAt?: (x: number, z: number) => number } = {}) {
  const rows = o.rows ?? 3, step = o.step ?? 2, lift = o.lift ?? 0.06
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(pts[pts.length - 1])
  const lens = [0]
  for (let i = 1; i < dense.length; i++) lens.push(lens[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
  const total = lens[lens.length - 1] || 1
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const c = new THREE.Color()
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    let w = width
    if (o.taper) w *= 0.35 + 0.65 * Math.min(1, lens[i] / o.taper, (total - lens[i]) / o.taper)
    for (let k = 0; k < rows; k++) {
      const v = rows === 1 ? 0 : (k / (rows - 1)) * 2 - 1
      const sx = x - dz * v * w * 0.5, sz = z + dx * v * w * 0.5
      const y = o.flatY !== undefined ? o.flatY : (o.yAt ?? meshY)(sx, sz)
      pos.push(sx, y + lift, sz)
      color(lens[i] / total, v, sx, sz, c)
      col.push(c.r, c.g, c.b)
    }
    if (i > 0) {
      const a = (i - 1) * rows, b = i * rows
      for (let k = 0; k < rows - 1; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1)
    }
  }
  return finish(pos, col, idx)
}

/** A disc of radius R at (cx, cz): colour(rn, ang) with rn 0..1 from the centre. */
export function disc(cx: number, cz: number, R: number, color: (rn: number, ang: number, x: number, z: number, out: THREE.Color) => void, o: { seg?: number; rings?: number; lift?: number; flatY?: number; wobble?: number; seed?: number } = {}) {
  const seg = o.seg ?? 32, rings = o.rings ?? 6, lift = o.lift ?? 0.06, wob = o.wobble ?? 0, seed = o.seed ?? 1
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const c = new THREE.Color()
  const put = (x: number, z: number, rn: number, ang: number) => {
    pos.push(x, (o.flatY ?? meshY(x, z)) + lift, z)
    color(rn, ang, x, z, c)
    col.push(c.r, c.g, c.b)
  }
  put(cx, cz, 0, 0)
  for (let k = 1; k <= rings; k++) {
    const f = k / rings
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const w = 1 + wob * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2.3) * 0.4) * f
      put(cx + Math.cos(a) * R * f * w, cz + Math.sin(a) * R * f * w, f, a)
    }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i)
  for (let k = 1; k < rings; k++) {
    const a0 = 1 + (k - 1) * seg, a1 = 1 + k * seg
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg
      idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
  return finish(pos, col, idx)
}

function finish(pos: number[], col: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make sure every face points up (ribbon winding depends on direction)
  const n = g.attributes.normal
  let up = 0
  for (let i = 0; i < n.count; i++) up += n.getY(i)
  if (up < 0) {
    const ix = g.index!.array as Uint32Array | Uint16Array
    for (let i = 0; i < ix.length; i += 3) {
      const t = ix[i + 1]
      ix[i + 1] = ix[i + 2]
      ix[i + 2] = t
    }
    g.index!.needsUpdate = true
    g.computeVertexNormals()
  }
  return g.toNonIndexed()
}
