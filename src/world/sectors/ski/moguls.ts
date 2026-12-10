/**
 * The mogul field on Ibex Bumps (the black run): one list shared by the props (runs.ts) and the ski feature's
 * surface, so the bumps a skier feels are the bumps on the snow. A 3.5 m grid with alternate rows offset, from
 * r 436 to 536, drawn from its own seeded stream (the draw order is the props' original one, so nothing moved).
 * Pure: no three.js objects, safe in node.
 */
import { RUNS } from '../biomes/ski'
import { P, rand } from './layout'

/** A mogul: world position (y = the ground under its centre), size factor s and yaw. */
export type Mogul = { x: number; y: number; z: number; s: number; rot: number }

const black = RUNS.find((p) => p.id === 'ibex-moguls')!

export const MOGULS: Mogul[] = (() => {
  const out: Mogul[] = []
  const mr = rand(3203)
  let row = 0
  for (let r = 436; r <= 536; r += 3.5, row++) {
    for (let k = -2; k <= 2; k++) {
      const lat = black.lat(r) + k * 3.5 + (row % 2 ? 1.75 : 0) + mr.range(-0.4, 0.4)
      if (Math.abs(lat - black.lat(r)) > 8.2) continue
      const p = P(r + mr.range(-0.4, 0.4), lat)
      const s = mr.range(0.72, 1.08)
      out.push({ x: p.x, y: p.y, z: p.z, s, rot: mr.range(0, 6.28) })
    }
  }
  return out
})()

/**
 * The prop's shape (a dome scaled 1.5 × 0.8 × 1.3 by s, sunk 0.16·s): its height above the ground at (x, z),
 * 0 outside. Looked up on a 3.5 m grid hash; the bumps don't overlap much, so the highest one wins.
 */
const CELL = 3.5
const GRID = new Map<number, number[]>()
const key = (ix: number, iz: number) => (ix + 4096) * 8192 + (iz + 4096)
MOGULS.forEach((m, i) => {
  const k = key(Math.floor(m.x / CELL), Math.floor(m.z / CELL))
  const list = GRID.get(k)
  if (list) list.push(i)
  else GRID.set(k, [i])
})
const BOX = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
for (const m of MOGULS) {
  BOX.x0 = Math.min(BOX.x0, m.x - 2)
  BOX.x1 = Math.max(BOX.x1, m.x + 2)
  BOX.z0 = Math.min(BOX.z0, m.z - 2)
  BOX.z1 = Math.max(BOX.z1, m.z + 2)
}

/** Height (m) of the mogul bumps above the ground at (x, z): the props' dome shape, 0 off the field. */
export function mogulHeight(x: number, z: number) {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return 0
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
  let best = 0
  for (let ix = cx - 1; ix <= cx + 1; ix++) {
    for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const list = GRID.get(key(ix, iz))
      if (!list) continue
      for (let j = 0; j < list.length; j++) {
        const m = MOGULS[list[j]]
        const dx = x - m.x, dz = z - m.z
        const c = Math.cos(m.rot), sn = Math.sin(m.rot)
        const u = (dx * c - dz * sn) / (1.5 * m.s), w = (dx * sn + dz * c) / (1.3 * m.s)
        const q = 1 - u * u - w * w
        if (q <= 0.04) continue
        const h = 0.8 * m.s * Math.sqrt(q) - 0.16 * m.s
        if (h > best) best = h
      }
    }
  }
  return best
}
