/**
 * Ground-hugging ribbons with several vertices across (so they follow the terrain's shape across their width)
 * and per-face colours (slabs, grooves, marbled chocolate). uv = (across 0..1, metres along).
 */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight } from '../../shape'
import { GROUND_EDGE } from '../../Ground'

// The ground is drawn as a grid of 4 m cells (Ground.tsx: a 440 × 440 PlaneGeometry over ±GROUND_EDGE), which cuts
// corners off the true height field. A ribbon laid on groundHeight() dips under that mesh wherever the land is
// concave (a river bed between its banks), so the bank shows through in jagged teeth. meshHeight() is the height of
// the drawn ground itself: the same grid, the same two triangles per cell. Ground.tsx keeps its segment count
// private, so BakerySector checks this against the live ground geometry in dev and warns if they ever disagree.
const GROUND_SEGMENTS = 440
const GRID_HALF = GROUND_EDGE, GRID_CELL = (2 * GRID_HALF) / GROUND_SEGMENTS
const _hc = new Map<number, number>()
function gridH(ix: number, iz: number) {
  const k = ix * 4096 + iz
  let h = _hc.get(k)
  if (h === undefined) {
    h = groundHeight(-GRID_HALF + ix * GRID_CELL, -GRID_HALF + iz * GRID_CELL)
    if (_hc.size > 60000) _hc.clear()
    _hc.set(k, h)
  }
  return h
}
export function meshHeight(x: number, z: number) {
  const gx = (x + GRID_HALF) / GRID_CELL, gz = (z + GRID_HALF) / GRID_CELL
  const ix = Math.floor(gx), iz = Math.floor(gz)
  const fx = gx - ix, fz = gz - iz
  // PlaneGeometry's faces per cell: (x0,z0)(x0,z1)(x1,z0) and (x0,z1)(x1,z1)(x1,z0)
  if (fx + fz <= 1) {
    const ha = gridH(ix, iz)
    return ha + (gridH(ix + 1, iz) - ha) * fx + (gridH(ix, iz + 1) - ha) * fz
  }
  const hc = gridH(ix + 1, iz + 1)
  return hc + (gridH(ix, iz + 1) - hc) * (1 - fx) + (gridH(ix + 1, iz) - hc) * (1 - fz)
}

export function ribbon(
  pts: [number, number][],
  width: (along: number, i: number) => number,
  o: {
    across?: number
    step?: number
    lift?: number
    /** keep the given points as the rows (no resampling), so `i` indexes `pts` */
    exact?: boolean
    /** a level height for the whole row (across the ribbon) instead of following the ground */
    flatY?: (along: number, i: number) => number
    /** colour each vertex (smooth gradients) instead of each face (crisp slabs) */
    smooth?: boolean
    /** lie on the drawn ground mesh (meshHeight) rather than the true height field */
    onMesh?: boolean
    /**
     * lift each vertex by this fraction of how far the mesh rises within ~1 m of it, so the ground's own creases
     * (its 4 m triangles) can't poke up through the ribbon where it climbs a bank
     */
    hug?: number
    paint: (u: number, v: number, out: THREE.Color) => void
  },
) {
  const across = o.across ?? 4, step = o.step ?? 1.5, lift = o.lift ?? 0.07
  // resample the polyline every `step` metres
  const dense: [number, number][] = []
  if (o.exact) dense.push(...pts)
  else {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
      for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
    }
    dense.push(pts[pts.length - 1])
  }
  const rows: { p: number[]; v: number }[] = []
  let len = 0
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    if (i > 0) len += Math.hypot(x - dense[i - 1][0], z - dense[i - 1][1])
    const w = width(len, i)
    const p: number[] = []
    for (let k = 0; k <= across; k++) {
      const s = (k / across - 0.5) * w
      const sx = x - dz * s, sz = z + dx * s
      let y = o.flatY ? o.flatY(len, i) : o.onMesh ? meshHeight(sx, sz) : groundHeight(sx, sz)
      if (o.hug && !o.flatY) {
        let rise = 0
        for (let q = 0; q < 6; q++) {
          const a = (q / 6) * Math.PI * 2
          rise = Math.max(rise, meshHeight(sx + Math.cos(a) * 0.9, sz + Math.sin(a) * 0.9) - y)
        }
        y += rise * o.hug
      }
      p.push(sx, y + lift, sz)
    }
    rows.push({ p, v: len })
  }
  const pos: number[] = [], uv: number[] = [], col: number[] = []
  const c = new THREE.Color()
  for (let i = 0; i < rows.length - 1; i++) {
    const A = rows[i], B = rows[i + 1]
    for (let k = 0; k < across; k++) {
      c.set('#ffffff')
      o.paint((k + 0.5) / across, (A.v + B.v) / 2, c)
      const a = k * 3, b = (k + 1) * 3
      const quad = [
        [A.p, a, k / across, A.v], [B.p, a, k / across, B.v], [A.p, b, (k + 1) / across, A.v],
        [A.p, b, (k + 1) / across, A.v], [B.p, a, k / across, B.v], [B.p, b, (k + 1) / across, B.v],
      ] as const
      for (const [arr, j, u, v] of quad) {
        pos.push(arr[j], arr[j + 1], arr[j + 2])
        uv.push(u, v)
        if (o.smooth) {
          c.set('#ffffff')
          o.paint(u, v, c)
        }
        col.push(c.r, c.g, c.b)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  // make sure faces point up (winding depends on the direction of travel)
  const n = g.attributes.normal
  let up = 0
  for (let i = 0; i < n.count; i++) up += n.getY(i)
  if (up < 0) {
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i += 3) {
      for (const attr of [p, g.attributes.uv as THREE.BufferAttribute, g.attributes.color as THREE.BufferAttribute]) {
        const sz = attr.itemSize
        for (let k = 0; k < sz; k++) {
          const t = attr.array[(i + 1) * sz + k]
          ;(attr.array as Float32Array)[(i + 1) * sz + k] = attr.array[(i + 2) * sz + k]
          ;(attr.array as Float32Array)[(i + 2) * sz + k] = t
        }
      }
    }
    g.computeVertexNormals()
  }
  if (o.smooth) {
    // per-vertex colours agree where faces meet, so the faces can share vertices and shade smoothly
    g.deleteAttribute('normal')
    const m = mergeVertices(g, 1e-4)
    m.computeVertexNormals()
    m.computeBoundingSphere()
    return m
  }
  g.computeBoundingSphere()
  return g
}
