/**
 * Colliders that come with a prop type wherever it is placed: every instance of these keys in the sector's
 * bags gets its shapes, so a ski rack or a snow fort stops you whether it sits in a district bake or not.
 */
import { groundHeight } from '../../shape'
import type { Item } from '../scatter'
import type { Bag } from './bag'
import { fenceWall, type SkiShape } from './colliders'
import { frameAt } from './layout'

const RULES: Record<string, (it: Item, s: number, ry: number) => SkiShape[]> = {
  skirack: (it, s, ry) => [{ kind: 'box', x: it.x, y: it.y + 0.55 * s, z: it.z, hx: 1.62 * s, hy: 0.58 * s, hz: 0.2, ry }],
  mapboard: (it, _s, ry) => [{ kind: 'box', x: it.x, y: it.y + 1.3, z: it.z, hx: 1.1, hy: 1.3, hz: 0.25, ry }],
  snowmobile: (it, _s, ry) => [{ kind: 'box', x: it.x, y: it.y + 0.6, z: it.z, hx: 0.55, hy: 0.6, hz: 1.45, ry }],
  cannon: (it) => [{ kind: 'cyl', x: it.x, y: it.y + 1.72, z: it.z, r: 0.45, hh: 1.7 }],
  // the fort's curved wall (radius 3.2 about a point 3.2 m behind it) as two chords
  fort: (it, _s, ry) => {
    const f = frameAt(it.x, it.z, ry)
    const pt = (a: number) => f(Math.sin(a) * 3.2, Math.cos(a) * 3.2 - 3.2)
    const [a, m, c] = [pt(-0.86), pt(0.06), pt(0.98)]
    return [fenceWall(a[0], a[1], m[0], m[1], groundHeight, 1.3, 0.28), fenceWall(m[0], m[1], c[0], c[1], groundHeight, 1.3, 0.28)]
  },
}

export function itemColliders(bags: Bag[]): SkiShape[] {
  const out: SkiShape[] = []
  for (const bag of bags)
    for (const [key, items] of bag) {
      const rule = RULES[key]
      if (rule) for (const it of items) out.push(...rule(it, it.s ?? 1, it.ry ?? 0))
    }
  return out
}
