/**
 * The railway's corridor through the lake sector (build-lake change 11; train.md §4.8; FEATURES §2.13): nothing of
 * the sector's within 6 m of the ring's centreline or in the Icemere halt's reserve, measured the way
 * `__codemas.rail.conflicts(6)` measures it. It runs on the finished layout, so the layout's random draws, and with
 * them everything away from the line, stay as they were.
 * - An instance goes when its world box (its geometry's box turned and scaled with it, as the survey makes it) comes
 *   within 6 m of the line, straddles it, or touches a reserve. The box is sampled at its corners, edge midpoints and
 *   centre (the survey's own points) and no more than 1.5 m apart between them.
 * - A collider goes by the survey's own measure (a box by the length of its xz half extents, a cylinder or ball by its
 *   radius). Each collider belongs to the solid instance whose box holds it and whose origin is nearest, and the two
 *   go together, so nothing is left solid but unseen, or seen but not solid. Ground cover never owns a collider.
 * - Snow tracks are cut where they come within 7.5 m of the line (their own width and the prints either side).
 * Pure: route.ts and three only.
 */
import * as THREE from 'three'
import { railBlocked, trackCoords } from '../../rail/route'
import type { Item, Prop, Shape } from '../scatter'
import type { Track } from './layout'

/** The survey's 6 m, and a hair more against rounding. */
export const LINE_CLEAR = 6.05
/** Snow tracks: the line's 6 m, their half-width (trail ribbon 0.85, ski pole marks 0.67) and a margin. */
const TRACK_CLEAR = 7.5
/** Nothing whose box stays this far from the line can reach it or a reserve (halt reserves end at d 11). */
const FAR = 20
/** Families that never own a collider: ground cover and decals. */
const SOFT = new Set(['grass', 'drifts', 'stones', 'reeds', 'cattails', 'cracks', 'bubbles', 'wisps', 'holes'])

const tc = { s: 0, d: 0 }
const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _b = new THREE.Box3()

/** Signed distance (m) of (x, z) from the centreline, + on the outer side (trackCoords' d). */
export function lineD(x: number, z: number): number {
  trackCoords(x, z, tc)
  return tc.d
}

/** True when (x, z) stands w m or more from the centreline and in no reserve. */
export function pointClear(x: number, z: number, w = LINE_CLEAR): boolean {
  trackCoords(x, z, tc)
  return Math.abs(tc.d) >= w && !railBlocked(x, z, 0)
}

/** True when an xz box keeps w m from the line on one side of it, out of every reserve. */
export function boxClear(x0: number, z0: number, x1: number, z1: number, w = LINE_CLEAR): boolean {
  trackCoords((x0 + x1) / 2, (z0 + z1) / 2, tc)
  if (Math.abs(tc.d) - Math.hypot(x1 - x0, z1 - z0) / 2 > FAR) return true
  // an even count of steps keeps the survey's corners, midpoints and centre among the samples
  const ni = 2 * Math.max(1, Math.ceil((x1 - x0) / 3)), nj = 2 * Math.max(1, Math.ceil((z1 - z0) / 3))
  let side = 0
  for (let i = 0; i <= ni; i++)
    for (let j = 0; j <= nj; j++) {
      const x = x0 + ((x1 - x0) * i) / ni, z = z0 + ((z1 - z0) * j) / nj
      trackCoords(x, z, tc)
      if (Math.abs(tc.d) < w) return false
      const sg = Math.sign(tc.d)
      if (side && sg !== side) return false
      side = sg
      if (railBlocked(x, z, 0)) return false
    }
  return true
}

/** True when a collider passes the survey's collider test. */
export function shapeClear(s: Shape, w = LINE_CLEAR): boolean {
  const ext = s.kind === 'box' ? Math.hypot(s.hx, s.hz) : s.r
  trackCoords(s.x, s.z, tc)
  if (Math.abs(tc.d) - ext > FAR) return true
  return Math.abs(tc.d) - ext >= w && !railBlocked(s.x, s.z, ext)
}

const boxes = new WeakMap<Prop, THREE.Box3 | null>()
/** A prop's local box: its solid and glow parts together (the survey tests each mesh by its own geometry). */
function propBox(prop: Prop | undefined): THREE.Box3 | null {
  if (!prop) return null
  if (!boxes.has(prop)) {
    let b: THREE.Box3 | null = null
    for (const g of [prop.solid, prop.glow]) {
      if (!g) continue
      if (!g.boundingBox) g.computeBoundingBox()
      if (g.boundingBox) b = b ? b.union(g.boundingBox) : g.boundingBox.clone()
    }
    boxes.set(prop, b)
  }
  return boxes.get(prop)!
}

/** An item's world box, made as the survey makes it: writeInstances' matrix (position, XYZ Euler, scale) on the
 * geometry's box, under `parent` when the props stand in a turned group. */
function itemBox(it: Item, local: THREE.Box3, out: THREE.Box3, parent?: THREE.Matrix4) {
  _p.set(it.x, it.y, it.z)
  _q.setFromEuler(_e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0))
  const s = it.s ?? 1
  _s.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
  _m.compose(_p, _q, _s)
  if (parent) _m.premultiply(parent)
  return out.copy(local).applyMatrix4(_m)
}

const inBox = (x: number, z: number, b: THREE.Box3, pad: number) =>
  x >= b.min.x - pad && x <= b.max.x + pad && z >= b.min.z - pad && z <= b.max.z + pad

/** One family's items that are clear of the line, for props with no colliders (`parent`: their group's matrix). */
export function keepClearItems(items: Item[], prop: Prop, parent?: THREE.Matrix4): Item[] {
  const local = propBox(prop)
  if (!local) return items
  const kept = items.filter((it) => {
    itemBox(it, local, _b, parent)
    return boxClear(_b.min.x, _b.min.z, _b.max.x, _b.max.z)
  })
  return kept.length === items.length ? items : kept
}

export type Cleared = { items: Record<string, Item[]>; colliders: Shape[]; removed: { items: number; colliders: number } }

/** The sector's items and colliders with everything in the corridor taken out (new arrays; the inputs are kept). */
export function clearCorridor(items: Record<string, Item[]>, props: Record<string, Prop | undefined>, colliders: Shape[]): Cleared {
  type Near = { name: string; i: number; box: THREE.Box3; x: number; z: number; gone: boolean }
  const near: Near[] = []
  const goneSoft = new Map<string, Set<number>>()
  for (const [name, list] of Object.entries(items)) {
    const local = propBox(props[name])
    if (!local) continue
    list.forEach((it, i) => {
      itemBox(it, local, _b)
      trackCoords((_b.min.x + _b.max.x) / 2, (_b.min.z + _b.max.z) / 2, tc)
      const far = Math.abs(tc.d) - Math.hypot(_b.max.x - _b.min.x, _b.max.z - _b.min.z) / 2 > FAR
      if (far) return
      const gone = !boxClear(_b.min.x, _b.min.z, _b.max.x, _b.max.z)
      if (SOFT.has(name)) {
        if (gone) (goneSoft.get(name) ?? goneSoft.set(name, new Set()).get(name)!).add(i)
        return
      }
      near.push({ name, i, box: _b.clone(), x: it.x, z: it.z, gone })
    })
  }
  // each collider near the line belongs to the solid item whose box holds it and whose origin is nearest
  const owner = new Map<Shape, Near>()
  for (const c of colliders) {
    trackCoords(c.x, c.z, tc)
    if (Math.abs(tc.d) > FAR + 10) continue
    let best: Near | null = null, bd = Infinity
    for (const n of near) {
      if (!inBox(c.x, c.z, n.box, 0.25)) continue
      const d = Math.hypot(c.x - n.x, c.z - n.z)
      if (d < bd) (best = n), (bd = d)
    }
    if (best) owner.set(c, best)
  }
  // an item goes with any collider of its own that's in the corridor; then each collider goes with its item
  const badC = new Set(colliders.filter((c) => !shapeClear(c)))
  for (const c of badC) {
    const n = owner.get(c)
    if (n) n.gone = true
  }
  const goneSolid = new Map<string, Set<number>>()
  for (const n of near) if (n.gone) (goneSolid.get(n.name) ?? goneSolid.set(n.name, new Set()).get(n.name)!).add(n.i)
  const out: Record<string, Item[]> = {}
  let removedItems = 0
  for (const [name, list] of Object.entries(items)) {
    const a = goneSoft.get(name), b = goneSolid.get(name)
    if (!a && !b) {
      out[name] = list
      continue
    }
    out[name] = list.filter((_it, i) => !(a?.has(i) || b?.has(i)))
    removedItems += list.length - out[name].length
  }
  const keptC = colliders.filter((c) => !badC.has(c) && !owner.get(c)?.gone)
  return { items: out, colliders: keptC, removed: { items: removedItems, colliders: colliders.length - keptC.length } }
}

/** Resample a polyline to points no more than `step` m apart (its own points kept). */
function densify(pts: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  return out
}

/** The tracks with every stretch within 7.5 m of the line (or in a reserve) cut out; tracks that never come near
 * are kept as they are. */
export function clearTracks(tracks: Track[]): Track[] {
  const out: Track[] = []
  for (const t of tracks) {
    const dense = densify(t.pts, 0.5)
    const ok = dense.map(([x, z]) => {
      trackCoords(x, z, tc)
      return Math.abs(tc.d) >= TRACK_CLEAR && !railBlocked(x, z, 1.2)
    })
    if (ok.every(Boolean)) {
      out.push(t)
      continue
    }
    let run: [number, number][] = []
    dense.forEach((p, i) => {
      if (ok[i]) run.push(p)
      else {
        if (run.length > 1) out.push({ ...t, pts: run })
        run = []
      }
    })
    if (run.length > 1) out.push({ ...t, pts: run })
  }
  return out
}
