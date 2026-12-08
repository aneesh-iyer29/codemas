/**
 * The village's ground-hugging geometry: every lane, garden path, square, toboggan run and the sleigh track merged
 * into one vertex-coloured mesh (one draw call), and the ice of the duck pond and the skating rink in another.
 * Ribbons have four vertices across so their edges can carry a kerb colour; vertices sit `lift` above the terrain.
 */
import * as THREE from 'three'
import { PLAY_RADIUS } from '../../../lib/config'
import { groundHeight } from '../../shape'
import type { Disc, Lane } from './layout'

type Acc = { pos: number[]; col: number[]; idx: number[] }

// the ground mesh's grid (Ground.tsx: a 440-segment plane 2·(PLAY_RADIUS + 320) across)
const ORG = -(PLAY_RADIUS + 320)
const CELL = (2 * (PLAY_RADIUS + 320)) / 440
/** the higher of groundHeight and the ground mesh, which runs straight between its 4 m samples: where the snow
 *  dips between two samples the mesh stands proud of groundHeight and would swallow a ribbon's edge */
function surface(x: number, z: number) {
  const gx = (x - ORG) / CELL, gz = (z - ORG) / CELL
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j
  const x0 = ORG + i * CELL, z0 = ORG + j * CELL
  const h00 = groundHeight(x0, z0), h10 = groundHeight(x0 + CELL, z0), h01 = groundHeight(x0, z0 + CELL), h11 = groundHeight(x0 + CELL, z0 + CELL)
  const bil = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz
  return Math.max(groundHeight(x, z), bil + Math.abs(h00 + h11 - h01 - h10) / 4)
}
const _c = new THREE.Color()
const _e = new THREE.Color()
const _f = new THREE.Color()
const _t = new THREE.Color()

function ribbon(acc: Acc, l: Lane, step = 2) {
  const dense: [number, number][] = []
  for (let i = 0; i < l.pts.length - 1; i++) {
    const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(l.pts[l.pts.length - 1])
  _c.set(l.color)
  _e.set(l.edge ?? l.color)
  _f.set(l.fadeFrom ?? l.color)
  const cols = [-0.5, -0.5 + 0.3 / l.w, 0.5 - 0.3 / l.w, 0.5]
  const base = acc.pos.length / 3
  let run = 0
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    if (i > 0) run += Math.hypot(x - dense[i - 1][0], z - dense[i - 1][1])
    let dx = nx - px, dz = nz - pz
    const len = Math.hypot(dx, dz) || 1
    dx /= len
    dz /= len
    // fading in from the snow over its first `fadeIn` metres: narrower and closer to the snow's colour
    const f = l.fadeIn ? Math.min(1, run / l.fadeIn) : 1
    const fe = f * f * (3 - 2 * f)
    const w = l.w * (0.08 + 0.92 * fe)
    for (let k = 0; k < 4; k++) {
      const s = cols[k] * w
      const sx = x - dz * s, sz = z + dx * s
      acc.pos.push(sx, surface(sx, sz) + l.lift, sz)
      _t.copy(_f).lerp(k === 0 || k === 3 ? _e : _c, fe)
      acc.col.push(_t.r, _t.g, _t.b)
    }
    if (i > 0) {
      const a = base + (i - 1) * 4, b = base + i * 4
      for (let k = 0; k < 3; k++) acc.idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k)
    }
  }
}

function disc(acc: Acc, d: Disc) {
  const seg = 32, rings = 5
  const wob = d.wobble ?? 0, seed = d.seed ?? 1
  _c.set(d.color)
  const base = acc.pos.length / 3
  const y = (x: number, z: number) => (d.flatY ?? surface(x, z)) + d.lift
  acc.pos.push(d.x, y(d.x, d.z), d.z)
  acc.col.push(_c.r, _c.g, _c.b)
  for (let k = 1; k <= rings; k++) {
    const f = k / rings
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const w = 1 + wob * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2.3) * 0.4) * f
      const x = d.x + Math.cos(a) * d.r * f * w, z = d.z + Math.sin(a) * d.r * f * w
      acc.pos.push(x, y(x, z), z)
      acc.col.push(_c.r, _c.g, _c.b)
    }
  }
  for (let i = 0; i < seg; i++) acc.idx.push(base, base + 1 + ((i + 1) % seg), base + 1 + i)
  for (let k = 1; k < rings; k++) {
    const a0 = base + 1 + (k - 1) * seg, a1 = base + 1 + k * seg
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg
      acc.idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
}

function finish(acc: Acc) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3))
  g.setIndex(acc.idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** All lanes and discs as one vertex-coloured geometry. */
export function laneGeometry(lanes: Lane[], discs: Disc[]) {
  const acc: Acc = { pos: [], col: [], idx: [] }
  for (const d of discs) disc(acc, d)
  for (const l of lanes) ribbon(acc, l)
  return finish(acc)
}

/** The level ice sheets (pond, rink). */
export function iceGeometry(ice: Disc[]) {
  const acc: Acc = { pos: [], col: [], idx: [] }
  for (const d of ice) disc(acc, d)
  return finish(acc)
}
