/**
 * The heaviest legal house (gingerbread.md §11 and §12 "`?gbLane=max`"): the census's worst case for the lane. Dev
 * only; the lane loads this module for `?gbLane=max` and puts a copy on every plot.
 *
 * - The shell with the most triangles (a search over every shell option, holding the rest, three passes): round, two
 *   storeys under a dome, dotted walls, a button roof, drips, snow and fairy lights. About 7.4k triangles.
 * - Both doors and all 12 windows at their heaviest (doors cost no sugar, windows one each).
 * - Then the sugar spent on the pieces with the most triangles per sugar, at most 12 of a kind, each tried on a
 *   half-metre grid over every surface it may sit on, wherever `canPlace` allows (it also holds the sugar, piece and
 *   fixture caps). `heaviestRows` starts each plot's house further down that order, so the lane draws every piece
 *   template: 168k triangles at LOD0 for 7 houses (all wreaths would be 193k, one template), under §11's 260k.
 */
import { CANDY, K, type HouseBody, type PieceV1, type ShellV1 } from './format'
import { canPlace, surfaceSpan } from './surfaces'
import type { GbRow } from './types'

export const HEAVY_SHELL: ShellV1 = {
  plan: 'round',
  w: 9,
  d: 9,
  st: 2,
  roof: 'dome',
  gf: 0,
  wall: 0,
  wp: 'dots',
  rt: 0,
  rp: 'buttons',
  ic: 'drips',
  icc: 12,
  snow: 1,
  board: 'round',
  bc: 0,
  lights: 1,
}

/** Both doors and all the windows, at their heaviest, go first. */
const OPENINGS: readonly (readonly [number, number])[] = [
  [K.door, 2],
  [K.window, 1],
]
/** The other pieces by triangles per sugar (pieces.ts LOD0), heaviest first. */
const BY_WEIGHT: readonly (readonly [number, number])[] = [
  [K.wreath, 0],
  [K.snowman, 0],
  [K.lamp, 0],
  [K.cane, 0],
  [K.gumdrop, 0],
  [K.sprinkles, 0],
  [K.hearts, 0],
  [K.peppermint, 0],
  [K.drift, 0],
  [K.lollipop, 0],
  [K.friend, 0],
  [K.tree, 0],
  [K.chimney, 0],
  [K.buttons, 0],
]
/** At most this many of one kind, so a lane of these shows every piece template (the draw count's worst case too). */
const PER_KIND = 12
/** Grid step in eighths of a metre. */
const STEP = 4

/**
 * The heaviest house; `variant` starts its pieces that far down BY_WEIGHT (wrapping), so a lane of variants 0, 2, 4…
 * draws every template while each house stays near the heaviest.
 */
export function heaviestHouse(variant = 0): HouseBody {
  const h: HouseBody = { v: 1, shell: { ...HEAVY_SHELL }, pieces: [] }
  const n = BY_WEIGHT.length
  const order = [...OPENINGS, ...BY_WEIGHT.map((_, i) => BY_WEIGHT[(i + variant) % n])]
  let colour = 0
  for (const [k, extra] of order) {
    let placed = 0
    const cap = k === K.door || k === K.window ? Infinity : PER_KIND
    for (let s = 0; s <= 9 && placed < cap; s++) {
      const span = surfaceSpan(h.shell, s)
      if (!span) continue
      const u1 = Math.floor((span.u * 8) / STEP) * STEP
      const v0 = Math.ceil((span.v0 * 8) / STEP) * STEP
      const v1 = Math.floor((span.v1 * 8) / STEP) * STEP
      for (let u = -u1; u <= u1 && placed < cap; u += STEP)
        for (let v = v0; v <= v1 && placed < cap; v += STEP) {
          const p: PieceV1 = [k, s, u, v, 0, colour % CANDY.length, extra]
          if (canPlace(h, p).ok) {
            h.pieces.push(p)
            placed++
            colour += 5
          }
        }
    }
  }
  return h
}

/** A lane's worth of heaviest houses, as rows (plates read "A bakery sample"). */
export function heaviestRows(n: number): GbRow[] {
  return Array.from({ length: n }, (_, i) => ({
    owner: `max:${i}`,
    username: '',
    name: `Heaviest house ${i + 1}`,
    hearts: 0,
    rev: 1,
    created_at: '2026-12-14T12:00:00.000Z',
    body: heaviestHouse(i * 2),
    mine: false,
    hearted: false,
    hidden: false,
  }))
}
