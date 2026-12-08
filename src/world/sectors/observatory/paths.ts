/**
 * The trodden ways of the Starfall Highlands as one vertex-coloured ground decal (one draw): the spoke path in
 * from the clearing to the observatory's arch, a 4.2 m band of packed, peat-stained snow darkest down its
 * boot-worn middle, the side trails, 1.8 m, paler and fainter, so the main way always reads first, and a fainter
 * ring trodden round the inside of the stone circle. Edges and ends fade out through vertex alpha, and every
 * vertex sits on the drawn ground triangles (not the smooth height field), so a 3 cm lift is enough.
 */
import * as THREE from 'three'
import { noise, smoothstep } from '../biomes/util'
import { obsXZ } from '../biomes/observatory'
import { drawnHeight } from './vignettes'

type Style = { width: number; color: string; worn: string; alpha: number; cols: number; fadeIn: number; fadeOut: number; wander: number }

/** the spoke path: clearing edge to the observatory's arch (whose flagstone walk starts at r 286) */
export const SPOKE: Style = { width: 4.2, color: '#a99bae', worn: '#84738a', alpha: 0.92, cols: 7, fadeIn: 10, fadeOut: 4, wander: 0.35 }
/** the side trails */
export const TRAIL: Style = { width: 1.8, color: '#cbc3d4', worn: '#ada2b6', alpha: 0.6, cols: 5, fadeIn: 3, fadeOut: 6, wander: 0.18 }
/** a trodden ring (round the inside of the stone circle) */
export const RING_WALK: Style = { width: 1.5, color: '#c6bdcf', worn: '#a99db2', alpha: 0.5, cols: 5, fadeIn: 2.5, fadeOut: 2.5, wander: 0.14 }

type Buf = { pos: number[]; col: number[]; idx: number[] }
const _a = new THREE.Color()
const _b = new THREE.Color()

/** One ribbon along a polyline (world x, z), resampled every ~1.2 m. */
function ribbon(line: [number, number][], st: Style, seed: number, out: Buf) {
  const pts: [number, number][] = []
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2))
    for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  pts.push(line[line.length - 1])
  const dist = [0]
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = dist[dist.length - 1]
  const C = st.cols
  const base = out.pos.length / 3
  _a.set(st.color)
  _b.set(st.worn)
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i]
    const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
    const l = Math.hypot(nx - px, nz - pz) || 1
    // the side vector (with this winding the triangles face up)
    const sx = (nz - pz) / l, sz = -(nx - px) / l
    const s = dist[i]
    const half = (st.width / 2) * (1 + 0.12 * noise(s * 0.11 + seed * 3.1, 1.7 + seed))
    const shift = st.wander * noise(s * 0.045 + seed, seed * 0.7)
    const end = Math.max(0, Math.min(1, s / st.fadeIn, (total - s) / st.fadeOut))
    for (let j = 0; j < C; j++) {
      const u = -1 + (2 * j) / (C - 1)
      const w = u * half + shift
      const vx = x + sx * w, vz = z + sz * w
      out.pos.push(vx, drawnHeight(vx, vz) + 0.03, vz)
      const a = st.alpha * smoothstep(1, 0.42, Math.abs(u)) * end * (0.86 + 0.14 * noise(vx * 0.31 + seed, vz * 0.31))
      // the middle, where the boots go, is packed down to the peat; patchily
      const worn = Math.exp((-u * u) / 0.2) * (0.55 + 0.45 * noise(vx * 0.17 - seed, vz * 0.17 + 2.3))
      const c = _a.clone().lerp(_b, Math.max(0, Math.min(1, worn)))
      out.col.push(c.r, c.g, c.b, a)
    }
    if (i > 0) {
      for (let j = 0; j < C - 1; j++) {
        const a = base + (i - 1) * C + j, b = a + 1, c = a + C, d = c + 1
        out.idx.push(a, c, b, b, c, d)
      }
    }
  }
}

/**
 * The spoke path from r0 to r1 (on the sector's centre line), the side trails, and trodden rings (centre, radius,
 * and the bearing of the seam, x = sin, z = cos), as one geometry.
 */
export function pathGeometry(trails: [number, number][][], rings: { x: number; z: number; r: number; a0: number }[] = [], r0 = 101, r1 = 288) {
  const out: Buf = { pos: [], col: [], idx: [] }
  ribbon([obsXZ(r0, 0), obsXZ(r1, 0)], SPOKE, 3, out)
  trails.forEach((t, i) => ribbon(t, TRAIL, 11 + i * 7, out))
  rings.forEach((c, i) => {
    const n = Math.max(12, Math.ceil((c.r * Math.PI * 2) / 1.2))
    const line: [number, number][] = []
    for (let k = 0; k <= n; k++) {
      const a = c.a0 + (k / n) * Math.PI * 2
      line.push([c.x + Math.sin(a) * c.r, c.z + Math.cos(a) * c.r])
    }
    ribbon(line, RING_WALK, 51 + i * 5, out)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 4))
  g.setIndex(out.idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
