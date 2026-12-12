/**
 * The groomed corduroy decal's geometry, drawn by Groomed.tsx: the ground mesh's own 4 m cells, triangulation, heights,
 * normals and colours over every cell groomedCells.ts's decalCell picks (the rule props on the decal are seated by),
 * lifted DECAL.lift. Its own module so tests/ski/groomed.test.ts can build what's drawn.
 */
import * as THREE from 'three'
import { biomeColor } from '../../Ground'
import { groundHeight } from '../../shape'
import { DECAL, decalCell, groomCorner } from './groomedCells'

const SIZE = DECAL.size // the ground plane (Ground.tsx: 2 * (PLAY_RADIUS + 320)), 440 segments of 4 m
const STEP = DECAL.step
const HALF = SIZE / 2

export function groomedGeometry() {
  // the grid cells (ix, iz) of the wedge whose corners are groomed
  const ix0 = Math.floor((96 + HALF) / STEP), ix1 = Math.ceil((566 + HALF) / STEP)
  const iz0 = Math.floor((-150 + HALF) / STEP), iz1 = Math.ceil((150 + HALF) / STEP)
  const W = ix1 - ix0 + 4
  const key = (ix: number, iz: number) => (iz - iz0 + 1) * W + (ix - ix0 + 1)
  // the cells with a groomed corner, off the railway's bed (groomedCells.ts: the rule props on the decal are seated by)
  const cells = new Set<number>()
  for (let iz = iz0; iz < iz1; iz++) for (let ix = ix0; ix < ix1; ix++) if (decalCell(ix, iz)) cells.add(key(ix, iz))
  // a one-cell ring around them so edge vertices get the same normals as the ground
  const ring = new Set<number>(cells)
  for (const k of cells) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ring.add(k + a * W + b)

  const index = new Map<number, number>()
  const pos: number[] = [], uv: number[] = [], col: number[] = [], cord: number[] = []
  const c = new THREE.Color()
  const vert = (ix: number, iz: number) => {
    const k = key(ix, iz)
    let i = index.get(k)
    if (i !== undefined) return i
    const x = ix * STEP - HALF, z = iz * STEP - HALF
    pos.push(x, groundHeight(x, z), z)
    uv.push((x + HALF) / SIZE, (HALF - z) / SIZE)
    biomeColor(x, z, c)
    col.push(c.r, c.g, c.b)
    const r = Math.hypot(x, z)
    cord.push(r * Math.atan2(z, x), groomCorner(ix, iz))
    i = pos.length / 3 - 1
    index.set(k, i)
    return i
  }
  const tri = (k: number, out: number[]) => {
    const iz = Math.floor(k / W) + iz0 - 1, ix = (k % W) + ix0 - 1
    const a = vert(ix, iz), b = vert(ix, iz + 1), cc = vert(ix + 1, iz + 1), d = vert(ix + 1, iz)
    out.push(a, b, d, b, cc, d)
  }
  const all: number[] = []
  for (const k of ring) tri(k, all)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(all)
  geo.computeVertexNormals()
  const keep: number[] = []
  for (const k of cells) tri(k, keep)
  geo.setIndex(keep)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + DECAL.lift)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('cord', new THREE.Float32BufferAttribute(cord, 2))
  compact(geo)
  geo.computeBoundingSphere()
  return geo
}

/** Drops the vertices only the normals' ring used, so the buffer holds just what's drawn (the railway's survey reads every vertex). */
function compact(geo: THREE.BufferGeometry) {
  const idx = geo.index!.array
  const n0 = geo.attributes.position.count
  const map = new Int32Array(n0).fill(-1)
  const next = new Uint32Array(idx.length)
  let n = 0
  for (let i = 0; i < idx.length; i++) {
    let m = map[idx[i]]
    if (m < 0) m = map[idx[i]] = n++
    next[i] = m
  }
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name] as THREE.BufferAttribute
    const k = a.itemSize
    const out = new Float32Array(n * k)
    for (let v = 0; v < n0; v++) {
      const m = map[v]
      if (m < 0) continue
      for (let c = 0; c < k; c++) out[m * k + c] = a.array[v * k + c]
    }
    geo.setAttribute(name, new THREE.Float32BufferAttribute(out, k))
  }
  geo.setIndex(new THREE.BufferAttribute(next, 1))
}
