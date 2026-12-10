/**
 * The railway's corridor through sector 3 (build-ski change 13, train.md §4.8, FEATURES §2.13): nothing of the
 * sector's within 6 m of the ring's centreline or in a halt's reserve, measured the way `__codemas.rail.conflicts(6)`
 * surveys it. Instances go by their geometry's box, turned and scaled with the item; colliders by the survey's own
 * measure (a box by the length of its xz half extents); foot trails are cut where they cross the line. The park's
 * half-pipe and kickers moved down the hill instead (park.ts), and the hedge has its gap (nature.tsx).
 */
import { itemClear, type LocalBox, railClear, shapeClear } from '../../rail/clear'
import type { Item, Prop } from '../scatter'
import type { Bag } from './bag'
import type { SkiShape } from './colliders'
import type { Trail } from './Trails'

/** The ski tracks' double groove (Trails.tsx): ±1.1 m of weave plus the groove offsets, 9 m long, at scale 1. */
const TRACK_BOX: LocalBox = [-1.6, 1.6, -4.6, 4.6]

const boxes = new Map<string, LocalBox | null>()
function boxOf(key: string, prop: (() => Prop) | undefined): LocalBox | null {
  if (key === 'tracks') return TRACK_BOX
  if (!boxes.has(key)) {
    let b: LocalBox | null = null
    const p = prop?.()
    for (const g of [p?.solid, p?.glow]) {
      if (!g) continue
      g.computeBoundingBox()
      const bb = g.boundingBox!
      b = b ? [Math.min(b[0], bb.min.x), Math.max(b[1], bb.max.x), Math.min(b[2], bb.min.z), Math.max(b[3], bb.max.z)] : [bb.min.x, bb.max.x, bb.min.z, bb.max.z]
    }
    boxes.set(key, b)
  }
  return boxes.get(key)!
}

/** Takes every item off the line (in place). `props` gives each key's geometry; keys without one are left as they are. */
export function clearBag(bag: Bag, props: Record<string, { prop: () => Prop } | undefined>) {
  for (const [key, items] of bag) {
    const b = boxOf(key, props[key]?.prop)
    if (!b) continue
    const kept = items.filter((it: Item) => itemClear(it, b))
    if (kept.length !== items.length) bag.set(key, kept)
  }
}

/** A collider stays only when it keeps clear of the line (a tilted box measured by its half extents, as the survey does). */
export function clearShape(sh: SkiShape): boolean {
  return sh.kind === 'tbox' ? shapeClear({ kind: 'box', x: sh.x, z: sh.z, hx: sh.hx, hz: sh.hz }) : shapeClear(sh)
}

/** Foot trails cut where they cross the line: each becomes the runs of its points (every metre) that keep clear. */
export function clearTrails(trails: Trail[]): Trail[] {
  const out: Trail[] = []
  for (const t of trails) {
    const half = t.w / 2 + 0.3
    if (trailClear(t, half)) {
      out.push(t)
      continue
    }
    let run: [number, number][] = []
    const flush = () => {
      if (run.length > 1) out.push({ ...t, pts: run })
      run = []
    }
    for (let i = 0; i < t.pts.length - 1; i++) {
      const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1]
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)))
      for (let j = i === 0 ? 0 : 1; j <= n; j++) {
        const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n
        if (railClear(x, z, half)) run.push([x, z])
        else flush()
      }
    }
    flush()
  }
  return out
}

/** Every metre of the trail keeps clear (most do: they're left exactly as they were). */
function trailClear(t: Trail, half: number) {
  for (let i = 0; i < t.pts.length - 1; i++) {
    const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)))
    for (let j = 0; j <= n; j++) if (!railClear(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n, half)) return false
  }
  return true
}
