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

/** Sample step (m) along a long box, the shortest stretch worth keeping, the halvings that find a piece's ends, and
 *  the step (m) of the scan that checks the halvings stepped over nothing. */
const STEP = 0.5, MIN_PIECE = 0.6, HALVINGS = 6, SCAN = 0.01

/**
 * The colliders that keep out of the corridor. A long box (a boundary run's, up to 30 m) that doesn't pass is laid
 * again as pieces along its length: each piece spans the samples that pass the survey's own test, as many as pass
 * together (the survey measures a box by the length of its half extents, so near the line a run goes as several
 * shorter pieces that meet end to end at a sample). Where a stretch of such pieces meets a sample that doesn't pass,
 * its end is found between the two, to 8 mm (0.5 m halved 6 times) and then checked in 1 cm steps, so the stretch
 * stops at the corridor wherever the run enters it, not up to a sample's step short of it or past it, and stops short
 * of a band to leave open that the halvings stepped over. Ends where two pieces meet stay where they are, so pieces
 * don't overlap. A stretch shorter than 0.6 m is left out.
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
    // from `good` (passes) toward `no` (doesn't): the last point found to pass. The halvings find a point where the
    // test turns; the scan from `good` up to it then catches a band narrower than the halvings' steps on the way.
    const edge = (good: number, no: number, pass: (u: number) => boolean) => {
      const g0 = good
      for (let k = 0; k < HALVINGS; k++) {
        const m = (good + no) / 2
        if (pass(m)) good = m
        else no = m
      }
      const dir = Math.sign(good - g0)
      for (let k = 1; dir * (good - (g0 + dir * k * SCAN)) > 0; k++) if (!pass(g0 + dir * k * SCAN)) return g0 + dir * (k - 1) * SCAN
      return good
    }
    // the pieces as runs of samples [i, j], each as long as passes as one piece; the next starts where one ends if the
    // step there passes on its own, and past a step that doesn't
    const runs: [number, number][] = []
    for (let i = 0; i < n; ) {
      if (!open(i, i + 1) || !shapeClear(piece(t(i), t(i + 1)))) {
        i++
        continue
      }
      let j = i + 1
      while (j < n && open(j + 1, j + 1) && shapeClear(piece(t(i), t(j + 1)))) j++
      runs.push([i, j])
      i = j
    }
    // a stretch: runs that meet at a sample. Only its two ends are searched (each toward a step that doesn't pass, or
    // it stands at the box's own end); where two runs meet, both keep the sample, so they meet without overlapping
    for (let k0 = 0; k0 < runs.length; ) {
      let k1 = k0
      while (k1 + 1 < runs.length && runs[k1 + 1][0] === runs[k1][1]) k1++
      const ends = runs.slice(k0, k1 + 1).map(([i, b]) => [t(i), t(b)])
      const [i0, b0] = runs[k0], [, b1] = runs[k1], first = ends[0], last = ends[ends.length - 1]
      if (i0 > 0) first[0] = edge(t(i0), t(i0 - 1), (u) => free(u) && shapeClear(piece(u, t(b0))))
      if (b1 < n) last[1] = edge(t(b1), t(b1 + 1), (u) => free(u) && shapeClear(piece(last[0], u)))
      if (last[1] - first[0] >= MIN_PIECE) for (const [a, e] of ends) out.push(piece(a, e))
      k0 = k1 + 1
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
