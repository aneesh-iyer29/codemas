/**
 * The railway's corridor through the mill sector (train.md §4.3 and §4.8, FEATURES.md §2.13): nothing of the sector's
 * within 6 m of the ring's centreline or in the Elsewhere halt's reserve, measured the way
 * `__codemas.rail.conflicts(6)` measures it.
 *
 * - Instances by their geometry's box under the item's own matrix (turned, tilted and scaled), the box the survey
 *   takes (`instanceClear`).
 * - Colliders by the survey's measure: a box by the length of its xz half extents, a cylinder or ball by its radius. A
 *   boundary's long box is cut where it would reach into the corridor, into pieces that each pass (`cutShapes`), so a
 *   wall's collider still ends about where its drawn stones do.
 * - Ground decals (the walk's ruts, the brook's ice) leave out every cross-section with a point in the corridor
 *   (`pointsClear`): the survey reads every vertex in a buffer, drawn or not.
 *
 * Pure (three for the boxes, the rail's route tables): the layout runs it in Node too.
 */
import * as THREE from 'three'
import { boxClear, RAIL_CLEAR, railClear, shapeClear } from '../../rail/clear'
import { trackCoords } from '../../rail/route'
import type { Item, Prop } from '../scatter'
import type { CShape } from './layout'

const { sin, cos, max, ceil } = Math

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

const _o = new THREE.Object3D()
const _b = new THREE.Box3()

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
export function instanceClear(it: Item, box: THREE.Box3 | null | undefined, pad = 0.15): boolean {
  if (!box) return true
  const [x0, z0, x1, z1] = instanceXZ(it, box)
  return boxClear(x0 - pad, z0 - pad, x1 + pad, z1 + pad)
}

/** Sample step (m) along a long box, the shortest piece worth keeping, and the halvings that find a piece's ends. */
const STEP = 0.5, MIN_PIECE = 0.6, HALVINGS = 6

/**
 * The colliders that keep out of the corridor. A long box (a boundary run's, up to 30 m) that doesn't pass is laid
 * again as pieces along its length: each piece spans the samples that pass the survey's own test, and its ends are
 * then found between the last sample that passes and the first that doesn't, to 8 mm (0.5 m halved 6 times), so the
 * pieces stop at the corridor wherever the run enters it, not up to a sample's step short of it or past it.
 * `avoid` (world x, z) marks more of a long box's length to leave open: a gone segment's stretch, a field gate's place,
 * the stretch between a gate and the corridor. Anything else stays only if it passes as it is.
 */
export function cutShapes(shapes: readonly CShape[], avoid?: (x: number, z: number) => boolean): CShape[] {
  const out: CShape[] = []
  for (const sh of shapes) {
    if (sh.kind !== 'box' || max(sh.hx, sh.hz) <= 2.5) {
      if (shapeClear(sh)) out.push(sh)
      continue
    }
    // along local z (tilted by rx) or local x, as the layout's run boxes and the sled run's cut both take it
    const alongZ = sh.hz >= sh.hx, h = alongZ ? sh.hz : sh.hx
    const rx = sh.rx ?? 0, ry = sh.ry ?? 0
    const ax = alongZ ? sin(ry) * cos(rx) : cos(ry), ay = alongZ ? -sin(rx) : 0, az = alongZ ? cos(ry) * cos(rx) : -sin(ry)
    const piece = (t0: number, t1: number): CShape => {
      const tm = (t0 + t1) / 2, hl = (t1 - t0) / 2
      return alongZ ? { ...sh, x: sh.x + ax * tm, y: sh.y + ay * tm, z: sh.z + az * tm, hz: hl } : { ...sh, x: sh.x + ax * tm, z: sh.z + az * tm, hx: hl }
    }
    const n = max(1, ceil((2 * h) / STEP))
    const t = (i: number) => -h + (2 * h * i) / n
    const bad = avoid ? Array.from({ length: n + 1 }, (_, i) => avoid(sh.x + ax * t(i), sh.z + az * t(i))) : null
    const open = (i: number, j: number) => {
      if (bad) for (let k = i; k <= j; k++) if (bad[k]) return false
      return true
    }
    if (open(0, n) && shapeClear(sh)) {
      out.push(sh)
      continue
    }
    const free = (u: number) => !avoid || !avoid(sh.x + ax * u, sh.z + az * u)
    // from `good` (passes) toward `no` (doesn't): the last point found to pass
    const edge = (good: number, no: number, pass: (u: number) => boolean) => {
      for (let k = 0; k < HALVINGS; k++) {
        const m = (good + no) / 2
        if (pass(m)) good = m
        else no = m
      }
      return good
    }
    for (let i = 0; i < n; ) {
      if (!open(i, i + 1) || !shapeClear(piece(t(i), t(i + 1)))) {
        i++
        continue
      }
      let j = i + 1
      while (j < n && open(j + 1, j + 1) && shapeClear(piece(t(i), t(j + 1)))) j++
      const b = j
      const a = i > 0 ? edge(t(i), t(i - 1), (u) => free(u) && shapeClear(piece(u, t(b)))) : t(i)
      const e = b < n ? edge(t(b), t(b + 1), (u) => free(u) && shapeClear(piece(a, u))) : t(b)
      if (e - a >= MIN_PIECE) out.push(piece(a, e))
      i = j
    }
  }
  return out
}

/** True when every point of a decal's cross-section (world x, z pairs) keeps out of the corridor, 0.1 m to spare. */
export function pointsClear(xz: readonly number[]): boolean {
  for (let k = 0; k < xz.length; k += 2) if (!railClear(xz[k], xz[k + 1], 0, 6.1)) return false
  return true
}

const tc = { s: 0, d: 0 }
/** How far (m) a decal's cross-section (world x, z pairs) stands outside the corridor: its nearest point's distance
 *  from the centreline less 6 m (for easing a decal out as it nears the line). */
export function corridorGap(xz: readonly number[]): number {
  let g = Infinity
  for (let k = 0; k < xz.length; k += 2) {
    trackCoords(xz[k], xz[k + 1], tc)
    g = Math.min(g, Math.abs(tc.d) - RAIL_CLEAR)
  }
  return g
}
