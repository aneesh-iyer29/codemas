/**
 * The glide (src/features/sled/glide.ts) against everything drawn round the house, not only its colliders: from
 * wherever the sled finishes across the run's end, and turned a little either way, the line keeps the sled and rider
 * clear of the POI's drawn geometry, and the side gate it comes in by is a gap of at least 3 m (ride review, finding 1:
 * the gate's leaf stood in the opening). sled.md §3.8 and §9; build-sled.md item 12.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type * as THREE from 'three'
import { glideLine } from '../../src/features/sled/glide'
import { buildPoi } from '../../src/world/sectors/mill/poi'
import { YARD } from '../../src/world/sectors/mill/house'
import { BACK_GATE, PORCH, worldToPoi } from '../../src/world/sectors/mill/anchors'
import { FINISH_S, toWorld } from '../../src/world/sectors/mill/run'

/** The sled is 0.7 m wide and its rider's elbows reach a little past it: 0.9 m from the line to anything drawn. */
const CLEAR = 0.9
/** Heights (POI-local, the pad at 0) where the sled and rider are: above the snow's low drifts and kerbs, below a head. */
const Y0 = 0.12, Y1 = 1.9

type Line = { name: string; x: Float32Array; z: Float32Array; n: number }
const lines: Line[] = []
{
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }, L = { x: 0, z: 0 }
  for (const d of [-5, -2.5, 0, 2.5, 5])
    for (const turn of [-0.17, 0, 0.17]) {
      toWorld(FINISH_S - 1, d, a)
      toWorld(FINISH_S + 1, d, b)
      const m = Math.hypot(b.x - a.x, b.z - a.z)
      const hx = (b.x - a.x) / m, hz = (b.z - a.z) / m
      const c = Math.cos(turn), s = Math.sin(turn)
      toWorld(FINISH_S, d, a)
      const xs = new Float32Array(2048), zs = new Float32Array(2048)
      const n = glideLine(a.x, a.z, hx * c - hz * s, hx * s + hz * c, 0.25, xs, zs)
      for (let i = 0; i < n; i++) {
        worldToPoi(xs[i], zs[i], L)
        xs[i] = L.x
        zs[i] = L.z
      }
      lines.push({ name: `finish d ${d}, turned ${turn}`, x: xs, z: zs, n })
    }
}

// every line's segments in 1 m cells, for the nearest distance from a point to any line
const CELL = 1
const cells = new Map<number, number[]>()
const cellKey = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512)
let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity
for (const ln of lines)
  for (let i = 0; i + 1 < ln.n; i++) {
    const x0 = ln.x[i], z0 = ln.z[i], x1 = ln.x[i + 1], z1 = ln.z[i + 1]
    bx0 = Math.min(bx0, x0, x1)
    bx1 = Math.max(bx1, x0, x1)
    bz0 = Math.min(bz0, z0, z1)
    bz1 = Math.max(bz1, z0, z1)
    const k = cellKey(Math.floor((x0 + x1) / 2 / CELL), Math.floor((z0 + z1) / 2 / CELL))
    let arr = cells.get(k)
    if (!arr) cells.set(k, (arr = []))
    arr.push(x0, z0, x1, z1)
  }
function lineDist(x: number, z: number): number {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
  let best = Infinity
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const arr = cells.get(cellKey(cx + i, cz + j))
      if (!arr) continue
      for (let k = 0; k < arr.length; k += 4) {
        const x0 = arr[k], z0 = arr[k + 1], dx = arr[k + 2] - x0, dz = arr[k + 3] - z0
        const l2 = dx * dx + dz * dz
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0
        best = Math.min(best, Math.hypot(x - x0 - dx * t, z - z0 - dz * t))
      }
    }
  return best
}

/** The nearest drawn point of a geometry to the lines, sampling every triangle at 0.25 m inside the height band. */
function nearestDrawn(g: THREE.BufferGeometry | null): { d: number; at: string } {
  let best = { d: Infinity, at: '' }
  if (!g) return best
  const pos = g.getAttribute('position'), idx = g.getIndex()
  const nt = (idx ? idx.count : pos.count) / 3
  const P = [new Float64Array(3), new Float64Array(3), new Float64Array(3)]
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const i = idx ? idx.getX(t * 3 + k) : t * 3 + k
      P[k][0] = pos.getX(i)
      P[k][1] = pos.getY(i)
      P[k][2] = pos.getZ(i)
    }
    const [p, q, r] = P
    if (Math.max(p[0], q[0], r[0]) < bx0 - 2 || Math.min(p[0], q[0], r[0]) > bx1 + 2) continue
    if (Math.max(p[2], q[2], r[2]) < bz0 - 2 || Math.min(p[2], q[2], r[2]) > bz1 + 2) continue
    if (Math.max(p[1], q[1], r[1]) < Y0 || Math.min(p[1], q[1], r[1]) > Y1) continue
    const e = Math.max(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]), Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]))
    const n = Math.max(1, Math.ceil(e / 0.25))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n, w = j / n
        const y = p[1] + (q[1] - p[1]) * u + (r[1] - p[1]) * w
        if (y < Y0 || y > Y1) continue
        const x = p[0] + (q[0] - p[0]) * u + (r[0] - p[0]) * w
        const z = p[2] + (q[2] - p[2]) * u + (r[2] - p[2]) * w
        const d = lineDist(x, z)
        if (d < best.d) best = { d, at: `(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})` }
      }
  }
  return best
}

const poi = buildPoi()

test('every line runs from the finish to the porch', () => {
  for (const ln of lines) {
    assert.ok(ln.n > 100, ln.name)
    assert.ok(Math.hypot(ln.x[ln.n - 1] - PORCH.x, ln.z[ln.n - 1] - PORCH.z) < 0.3, ln.name)
    let gate = Infinity
    for (let i = 0; i < ln.n; i++) gate = Math.min(gate, Math.hypot(ln.x[i] - BACK_GATE.x, ln.z[i] - BACK_GATE.z))
    assert.ok(gate < 0.5, `${ln.name}: in through the side gate`)
  }
})

test(`nothing drawn stands within ${CLEAR} m of the glide, from the sled's runners to the rider's head`, () => {
  const near: string[] = []
  for (const g of poi.groups)
    for (const [kind, geo] of [['', g.built.prop.solid], ['~glow', g.built.prop.glow]] as const) {
      const r = nearestDrawn(geo)
      if (r.d < CLEAR) near.push(`${g.name}${kind} ${r.d.toFixed(2)} m at ${r.at}`)
    }
  for (const [name, geo] of [['bulbs', poi.bulbs], ['glass', poi.glass]] as const) {
    const r = nearestDrawn(geo)
    if (r.d < CLEAR) near.push(`${name} ${r.d.toFixed(2)} m at ${r.at}`)
  }
  assert.deepEqual(near, [])
})

test(`no collider the sled could strike stands within ${CLEAR} m of the glide`, () => {
  const near: string[] = []
  for (const c of poi.cols) {
    const hy = c.kind === 'box' ? c.hy : c.hh
    if (c.y + hy < 0.3 || c.y - hy > Y1) continue // floors and decks it rides onto; beams overhead
    const outline: [number, number][] = []
    if (c.kind === 'cyl') for (let k = 0; k < 24; k++) outline.push([c.x + Math.cos((k / 24) * 2 * Math.PI) * c.r, c.z + Math.sin((k / 24) * 2 * Math.PI) * c.r])
    else {
      const cr = Math.cos(c.ry ?? 0), sr = Math.sin(c.ry ?? 0)
      for (let i = 0; i <= 16; i++)
        for (const [sx, sz] of [[i / 8 - 1, -1], [i / 8 - 1, 1], [-1, i / 8 - 1], [1, i / 8 - 1]]) {
          const lx = sx * c.hx, lz = sz * c.hz
          outline.push([c.x + lx * cr + lz * sr, c.z - lx * sr + lz * cr])
        }
    }
    let d = Infinity
    for (const [x, z] of outline) d = Math.min(d, lineDist(x, z))
    if (d < CLEAR) near.push(`${c.kind} at (${c.x.toFixed(2)}, ${c.z.toFixed(2)}): ${d.toFixed(2)} m`)
  }
  assert.deepEqual(near, [])
})

test('the side gate is a gap of at least 3 m between its posts (0.14 m thick)', () => {
  assert.ok(YARD.side1 - YARD.side0 - 0.14 >= 3, `${(YARD.side1 - YARD.side0 - 0.14).toFixed(2)} m`)
  assert.ok(BACK_GATE.z > YARD.side0 + 1.4 && BACK_GATE.z < YARD.side1 - 1.4, 'the glide goes through its middle')
})
