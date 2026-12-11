/**
 * The railway's corridor through the bakery sector (build-gingerbread item 12; train.md §4.3 and §4.8; FEATURES.md
 * §2.13): nothing of the sector's within 6 m of the ring's centreline or in the Gingerbread Lane halt's reserve,
 * measured the way `__codemas.rail.conflicts(6)` measures it. It runs on the finished layout (BakerySector), so the
 * layout's random draws, and with them everything away from the line, stay as they were.
 *
 * - An instance goes when its geometry's box under its own matrix, 0.15 m over, comes within 6 m of the line,
 *   straddles it or touches a reserve (rail/clear.ts `boxClear`).
 * - A collider goes by the survey's own measure (rail/clear.ts `shapeClear`). Each collider belongs to the solid
 *   instance whose box holds it and whose origin is nearest, and the two go together, so nothing is left solid but
 *   unseen, or seen but not solid. Ground cover never owns a collider.
 * - A box of nobody's that the survey's measure puts in the corridor (its half-diagonal from its centre: the village
 *   fence's 15 m chord at θ 308.5, whose panels all keep 6 m off) is cut along its length into the fewest equal pieces
 *   that clear it, so the fence stays solid.
 * - A ribbon along the caramel path keeps only the stretches whose every point across clears the corridor
 *   (`clearSpans`), so the path stops short of the crossing and of the halt's reserve.
 *
 * The layout moves the two things the brief keeps (the lamp at θ 299.2, the gumball machine) out of the corridor
 * itself. Pure (three for the boxes, the rail's route tables), so a test runs it in Node.
 */
import * as THREE from 'three'
import { boxClear, railClear, shapeClear } from '../../rail/clear'
import { trackCoords } from '../../rail/route'
import type { Item, Prop, Shape } from '../scatter'

/** Extra metres round an instance's box (the survey's box is the geometry's own: this keeps rounding out of it). */
export const PAD = 0.15
/** Nothing whose box keeps this far from the line can reach it or a reserve (halt reserves end at d 11). */
const FAR = 20
/** Families that never own a collider: ground cover and small sweets (layout.ts gives them none). */
export const SOFT: ReadonlySet<string> = new Set(['shrubs', 'gumdrops', 'lollyFlowers', 'kisses', 'mushrooms', 'candyCorn', 'pebbles', 'sprinkles', 'chunks'])

const tc = { s: 0, d: 0 }
const _o = new THREE.Object3D()
const _b = new THREE.Box3()

/** A family's geometry box at scale 1, its solid and glow parts together; null when it draws nothing. */
export function propBox(p: Prop | undefined): THREE.Box3 | null {
  let b: THREE.Box3 | null = null
  for (const g of [p?.solid, p?.glow]) {
    if (!g) continue
    if (!g.boundingBox) g.computeBoundingBox()
    if (!g.boundingBox) continue
    b = b ? b.union(g.boundingBox) : g.boundingBox.clone()
  }
  return b
}

/** An instance's world xz box (x0, z0, x1, z1), made as the survey makes it: its geometry box under its matrix. */
export function instanceXZ(it: Item, box: THREE.Box3): [number, number, number, number] {
  _o.position.set(it.x, it.y, it.z)
  _o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1
  _o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
  _o.updateMatrix()
  _b.copy(box).applyMatrix4(_o.matrix)
  return [_b.min.x, _b.min.z, _b.max.x, _b.max.z]
}

/** True when an instance keeps out of the corridor with `pad` m to spare round its box (no box: nothing drawn). */
export function instanceClear(it: Item, box: THREE.Box3 | null | undefined, pad = PAD): boolean {
  if (!box) return true
  const [x0, z0, x1, z1] = instanceXZ(it, box)
  return boxClear(x0 - pad, z0 - pad, x1 + pad, z1 + pad)
}

/** How many removed: items, colliders that went, and boxes of nobody's cut into pieces (`cutBox`). */
export type Cleared = { items: Record<string, Item[]>; shapes: Shape[]; removed: { items: number; shapes: number; cut: number } }
type Box = Extract<Shape, { kind: 'box' }>

/** A box cut into `k` equal pieces along its longer side, each as tall and as deep as the box. */
export function cutBox(c: Box, k: number): Box[] {
  const ry = c.ry ?? 0
  const alongX = c.hx >= c.hz
  // a box turns about Y as three's objects do: its local x is world (cos ry, −sin ry), its local z (sin ry, cos ry)
  const ux = alongX ? Math.cos(ry) : Math.sin(ry)
  const uz = alongX ? -Math.sin(ry) : Math.cos(ry)
  const h = (alongX ? c.hx : c.hz) / k
  return Array.from({ length: k }, (_, i) => {
    const t = (2 * i + 1 - k) * h
    return { ...c, x: c.x + ux * t, z: c.z + uz * t, ...(alongX ? { hx: h } : { hz: h }) }
  })
}
/** The fewest pieces (2 to 32) of a box that all clear the corridor, or as many of the 32 as do. */
function clearPieces(c: Box): Box[] {
  let parts: Box[] = []
  for (let k = 2; k <= 32; k++) {
    parts = cutBox(c, k)
    if (parts.every((p) => shapeClear(p))) return parts
  }
  return parts.filter((p) => shapeClear(p))
}

/**
 * The sector's instances and colliders with everything in the corridor taken out: new arrays for the families that
 * lose something (the others are passed through), the inputs left as they were. `boxes`: each family's geometry box.
 */
export function clearCorridor(items: Record<string, Item[]>, boxes: Record<string, THREE.Box3 | null>, shapes: readonly Shape[]): Cleared {
  type Near = { name: string; i: number; box: [number, number, number, number]; x: number; z: number; gone: boolean }
  const near: Near[] = []
  const gone = new Map<string, Set<number>>()
  const drop = (name: string, i: number) => (gone.get(name) ?? gone.set(name, new Set()).get(name)!).add(i)
  for (const [name, list] of Object.entries(items)) {
    const box = boxes[name]
    if (!box) continue
    list.forEach((it, i) => {
      const b = instanceXZ(it, box)
      trackCoords((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, tc)
      if (Math.abs(tc.d) - Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 > FAR) return
      const out = !boxClear(b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD)
      if (SOFT.has(name)) {
        if (out) drop(name, i)
        return
      }
      near.push({ name, i, box: b, x: it.x, z: it.z, gone: out })
    })
  }
  // each collider near the line belongs to the solid instance whose box holds it and whose origin is nearest
  const owner = new Map<Shape, Near>()
  for (const c of shapes) {
    trackCoords(c.x, c.z, tc)
    if (Math.abs(tc.d) > FAR + 10) continue
    let best: Near | null = null
    let bd = Infinity
    for (const n of near) {
      const [x0, z0, x1, z1] = n.box
      if (c.x < x0 - 0.25 || c.x > x1 + 0.25 || c.z < z0 - 0.25 || c.z > z1 + 0.25) continue
      const d = Math.hypot(c.x - n.x, c.z - n.z)
      if (d < bd) (best = n), (bd = d)
    }
    if (best) owner.set(c, best)
  }
  // an instance goes with any collider of its own that's in the corridor; then each collider goes with its instance
  const bad = new Set(shapes.filter((c) => !shapeClear(c)))
  for (const c of bad) {
    const n = owner.get(c)
    if (n) n.gone = true
  }
  for (const n of near) if (n.gone) drop(n.name, n.i)
  const out: Record<string, Item[]> = {}
  let removedItems = 0
  for (const [name, list] of Object.entries(items)) {
    const g = gone.get(name)
    out[name] = g ? list.filter((_it, i) => !g.has(i)) : list
    removedItems += list.length - out[name].length
  }
  const kept: Shape[] = []
  let whole = 0
  let cut = 0
  for (const c of shapes) {
    if (owner.get(c)?.gone) continue
    if (!bad.has(c)) {
      kept.push(c)
      whole++
    } else if (c.kind === 'box') {
      const parts = clearPieces(c)
      if (parts.length) kept.push(...parts), cut++
    }
  }
  return { items: out, shapes: kept, removed: { items: removedItems, shapes: shapes.length - whole - cut, cut } }
}

/** True when every point of a cross-section (world x, z pairs) keeps out of the corridor, 0.1 m to spare. */
export function pointsClear(xz: readonly number[]): boolean {
  for (let k = 0; k < xz.length; k += 2) if (!railClear(xz[k], xz[k + 1], 0, 6.1)) return false
  return true
}

/**
 * The stretches of [t0, t1] where `ok` holds, sampled every `step` and each end found to 1 cm between the last sample
 * that passes and the first that doesn't. Stretches shorter than `min` are dropped.
 */
export function clearSpans(t0: number, t1: number, ok: (t: number) => boolean, step = 0.25, min = 1): [number, number][] {
  const n = Math.max(1, Math.ceil((t1 - t0) / step))
  const t = (i: number) => t0 + ((t1 - t0) * i) / n
  const pass = Array.from({ length: n + 1 }, (_, i) => ok(t(i)))
  const edge = (good: number, no: number) => {
    while (Math.abs(no - good) > 0.01) {
      const m = (good + no) / 2
      if (ok(m)) good = m
      else no = m
    }
    return good
  }
  const out: [number, number][] = []
  for (let i = 0; i <= n; ) {
    if (!pass[i]) {
      i++
      continue
    }
    let j = i
    while (j < n && pass[j + 1]) j++
    const a = i > 0 ? edge(t(i), t(i - 1)) : t(i)
    const b = j < n ? edge(t(j), t(j + 1)) : t(j)
    if (b - a >= min) out.push([a, b])
    i = j + 1
  }
  return out
}
