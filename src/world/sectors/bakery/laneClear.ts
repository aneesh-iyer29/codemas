/**
 * Gingerbread Lane's ground in the bakery sector (gingerbread.md §4.4, build-gingerbread change 13): while the
 * gingerbread feature is on, nothing of the sector's stands on the lane's plots, by its name plates or by its gateposts
 * and signpost. Like the corridor pass it runs on the finished layout (BakerySector `placedParts`), so with the flag on
 * the sector is the flag-off sector with the lane's ground taken out: no random draw moves, and nothing away from the
 * lane changes. With it off (the live sites until the owner turns it on) nothing goes. The flag is read each time the
 * sector is built; tests set `LANE_GATE.on` to build either, and null follows the flag (poi.ts `TENT_GATE` does the
 * same for the tent).
 *
 * - An instance goes when its box (corridor.ts `instanceXZ`, 0.15 m over), taken into the POI frame, reaches a plot's
 *   7 m board, a plate post's prompt reach (1.6 m; the path's pinwheels by L4 and R2 stood in front of their plates) or
 *   a gatepost's or the signpost's disc (laneSite.ts). The path lamps aren't passed in: they stay, framing the lane.
 * - A collider goes with the instance that owns it (the one whose box holds it and whose origin is nearest), and a
 *   collider of nobody's that reaches the lane goes on its own.
 */
import type * as THREE from 'three'
import { featureOn } from '../../../features/flags'
import { GATEPOSTS, PLATE_REACH, TENT_SIGNPOST } from '../../../features/gingerbread/laneSite'
import { PLOT_BOARD, PLOTS, poiToWorld, worldToPoi } from '../../../features/gingerbread/plots'
import type { Item, Shape } from '../scatter'
import { instanceXZ, PAD } from './corridor'

export const LANE_GATE: { on: boolean | null } = { on: null }
export const laneOn = (): boolean => LANE_GATE.on ?? featureOn('gingerbread')

const HALF = PLOT_BOARD / 2
/** The posts' keep-clear discs (POI-local x, z, r). */
const POSTS: readonly (readonly [number, number, number])[] = [
  ...PLOTS.map((p) => [p.plate[0], p.plate[1], PLATE_REACH] as const),
  ...GATEPOSTS.map(([x, z]) => [x, z, 1.4] as const),
  [TENT_SIGNPOST[0], TENT_SIGNPOST[1], 1.2],
]

/** Whether a world xz box [x0, z0, x1, z1] reaches the lane's ground (its bounds in the POI frame, which hold it). */
export function onLane(x0: number, z0: number, x1: number, z1: number): boolean {
  let a0 = Infinity
  let b0 = Infinity
  let a1 = -Infinity
  let b1 = -Infinity
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ]) {
    const [a, b] = worldToPoi(x, z)
    a0 = Math.min(a0, a)
    a1 = Math.max(a1, a)
    b0 = Math.min(b0, b)
    b1 = Math.max(b1, b)
  }
  for (const p of PLOTS) if (a1 > p.x - HALF && a0 < p.x + HALF && b1 > p.z - HALF && b0 < p.z + HALF) return true
  for (const [px, pz, r] of POSTS) {
    const cx = Math.min(Math.max(px, a0), a1)
    const cz = Math.min(Math.max(pz, b0), b1)
    if (Math.hypot(cx - px, cz - pz) < r) return true
  }
  return false
}

/** A collider's world xz bounds. */
function shapeXZ(c: Shape): [number, number, number, number] {
  if (c.kind === 'box') {
    const ry = c.ry ?? 0
    const ex = Math.abs(Math.cos(ry)) * c.hx + Math.abs(Math.sin(ry)) * c.hz
    const ez = Math.abs(Math.sin(ry)) * c.hx + Math.abs(Math.cos(ry)) * c.hz
    return [c.x - ex, c.z - ez, c.x + ex, c.z + ez]
  }
  return [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r]
}

export type LaneCleared = { items: Record<string, Item[]>; shapes: Shape[]; removed: { items: number; shapes: number } }

/** The lane's ground with 15 m round it, as world xz bounds: nothing outside can reach it. */
const NEAR = (() => {
  let x0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let z1 = -Infinity
  for (const [a, b] of [
    [-30, 35],
    [30, 35],
    [30, 110],
    [-30, 110],
  ]) {
    const [x, z] = poiToWorld(a, b)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  return [x0, z0, x1, z1] as const
})()
const near = (b: readonly number[]) => b[2] > NEAR[0] && b[0] < NEAR[2] && b[3] > NEAR[1] && b[1] < NEAR[3]

/**
 * The sector's instances and colliders with the lane's ground taken out: new arrays for the families that lose
 * something (the others are passed through), the inputs left as they were. `boxes`: each family's geometry box.
 */
export function clearLane(items: Record<string, Item[]>, boxes: Record<string, THREE.Box3 | null>, shapes: readonly Shape[]): LaneCleared {
  type Solid = { box: [number, number, number, number]; x: number; z: number; gone: boolean; name: string; i: number }
  const solids: Solid[] = []
  for (const [name, list] of Object.entries(items)) {
    const box = boxes[name]
    if (!box) continue
    list.forEach((it, i) => {
      const b = instanceXZ(it, box)
      if (!near(b)) return
      solids.push({ box: b, x: it.x, z: it.z, gone: onLane(b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD), name, i })
    })
  }
  // each collider near the lane belongs to the instance whose box holds it and whose origin is nearest; an instance
  // goes with any collider of its own that reaches the lane (a trunk under a canopy that clears it), and each collider
  // goes with its instance
  const owner = new Map<Shape, Solid>()
  const reaches = new Set<Shape>()
  for (const c of shapes) {
    const xz = shapeXZ(c)
    if (!near(xz)) continue
    if (onLane(...xz)) reaches.add(c)
    let best: Solid | null = null
    let bd = Infinity
    for (const s of solids) {
      const [x0, z0, x1, z1] = s.box
      if (c.x < x0 - 0.25 || c.x > x1 + 0.25 || c.z < z0 - 0.25 || c.z > z1 + 0.25) continue
      const d = Math.hypot(c.x - s.x, c.z - s.z)
      if (d < bd) {
        best = s
        bd = d
      }
    }
    if (best) owner.set(c, best)
  }
  for (const c of reaches) {
    const s = owner.get(c)
    if (s) s.gone = true
  }
  const kept = shapes.filter((c) => {
    const s = owner.get(c)
    return s ? !s.gone : !reaches.has(c)
  })
  const gone = new Map<string, Set<number>>()
  for (const s of solids) if (s.gone) (gone.get(s.name) ?? gone.set(s.name, new Set()).get(s.name)!).add(s.i)
  const out: Record<string, Item[]> = {}
  let removedItems = 0
  for (const [name, list] of Object.entries(items)) {
    const g = gone.get(name)
    out[name] = g ? list.filter((_it, i) => !g.has(i)) : list
    removedItems += list.length - out[name].length
  }
  return { items: out, shapes: kept, removed: { items: removedItems, shapes: shapes.length - kept.length } }
}
