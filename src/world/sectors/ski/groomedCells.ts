/**
 * The groomed corduroy's cells: which 4 m cells of the ground the decal draws (Groomed.tsx), and the top you see where
 * it does, so a prop standing on groomed snow is seated on the decal and not 5 cm under it (places.ts, the toboggan box).
 *
 * The cells are Ground.tsx's: 440 across 2·(PLAY_RADIUS + 320) m, each split along u + w = 1. A cell is drawn when a
 * corner is groomed (groomAt over 0.02; nothing inside r 100 or past r 562, nor more than 14.6° off the spoke) and it's
 * off the railway's bed. The decal is the ground's own facets, 0.05 m up.
 */
import { PLAY_RADIUS } from '../../../lib/config'
import { railClear } from '../../rail/clear'
import { groomAt } from '../biomes/ski'
import { meshH } from './layout'

export const DECAL = { size: 2 * (PLAY_RADIUS + 320), step: 4, lift: 0.05 }
const HALF = DECAL.size / 2, STEP = DECAL.step, DEG = Math.PI / 180

const corners = new Map<number, number>()
/** groomAt at the grid corner (ix·4 − HALF, iz·4 − HALF), 0 outside the decal's wedge. */
export function groomCorner(ix: number, iz: number) {
  const k = (iz + 1024) * 4096 + (ix + 1024)
  let v = corners.get(k)
  if (v === undefined) {
    const x = ix * STEP - HALF, z = iz * STEP - HALF
    const r = Math.hypot(x, z), off = Math.atan2(z, x)
    v = r < 100 || r > 562 || Math.abs(off) > 14.6 * DEG ? 0 : groomAt(x, z, r, off)
    corners.set(k, v)
  }
  return v
}

/** Whether the decal draws cell (ix, iz), the one from corner (ix, iz) to (ix + 1, iz + 1). */
export function decalCell(ix: number, iz: number) {
  if (Math.max(groomCorner(ix, iz), groomCorner(ix + 1, iz), groomCorner(ix, iz + 1), groomCorner(ix + 1, iz + 1)) <= 0.02) return false
  // none on the railway's bed: the corduroy stops 6 m either side of the line (its deck takes the crossing)
  return railClear(ix * STEP - HALF + STEP / 2, iz * STEP - HALF + STEP / 2, STEP / 2)
}

/** The top you see at (x, z): the decal where it's drawn, else the ground's 4 m mesh. */
export function drawnTop(x: number, z: number) {
  const lift = decalCell(Math.floor((x + HALF) / STEP), Math.floor((z + HALF) / STEP)) ? DECAL.lift : 0
  return meshH(x, z) + lift
}
