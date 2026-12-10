/**
 * Hollyberry Village's layout: where every instanced family, landmark piece, lane, collider, sign and critter
 * goes. Placement maths runs in the sector frame of biomes/spawn.ts (u = metres outward = world z, v = metres
 * clockwise = −world x) and is converted to world coordinates on output. Deterministic (rng seeds from shape.ts),
 * computed once on first use.
 *
 * Guards applied to every placement: the spawn→tree sightline (anything taller than 1 m keeps its whole footprint
 * outside the corridor), the wedge (|off| ≤ 14.5°, ≤ 2 m spill), the spawn plaza fence, the footprints of what's
 * already placed, and the lanes. Rejected placements are counted in `rejects` (for the dev harness).
 */
import * as THREE from 'three'
import { itemBox, itemClear, railClear } from '../../rail/clear'
import { railBlocked, trackCoords } from '../../rail/route'
import { groundHeight, rng } from '../../shape'
import type { Item, Shape } from '../scatter'
import {
  BACK_HOUSES,
  CHURCH,
  FARMS,
  FIELDS,
  HAMLETS,
  HILL,
  hillUV,
  inSightUV,
  PLAZA,
  POND_R,
  RINK,
  sightHalf,
  SITE,
  SLEIGH_TRACK,
  TREE_FARM,
} from '../biomes/spawn'
import { Asm, type Built } from './asm'
import { shop, stall } from './buildings'
import { FAMILIES, type FamDef, type Fam, famBox } from './families'
import * as L from './landmarks'

const DEG = Math.PI / 180
const TAN_EDGE = Math.tan(14.5 * DEG)

export type V2 = [number, number]
export type V3 = [number, number, number]
/** a one-off piece of a landmark group, in world space */
export type Piece = { group: string; built: Built; x: number; y: number; z: number; yaw: number; s: number }
/** a ground-hugging ribbon (world [x, z] points) */
export type Lane = { pts: V2[]; w: number; color: string; lift: number; edge?: string; fadeIn?: number; fadeFrom?: string }
/** a ground-hugging disc (world centre) */
export type Disc = { x: number; z: number; r: number; color: string; lift: number; wobble?: number; flatY?: number; seed?: number }
export type Sign = { text: string; font: 'display' | 'body'; size: number; color: string; x: number; y: number; z: number; ry: number; maxWidth?: number; outline?: [number, string] }
export type Critters = {
  reindeer: { x: number; y: number; z: number; ry: number; red: boolean; phase: number }[]
  /** the reindeer that wanders: an ellipse (world centre, radii, base height) */
  wander: { x: number; z: number; rx: number; rz: number }
  robins: { x: number; y: number; z: number; ry: number; phase: number }[]
  ducks: { x: number; y: number; z: number; r: number }
  skaters: { x: number; y: number; z: number; r: number }
  cats: { x: number; y: number; z: number; ry: number }[]
  dog: { x: number; y: number; z: number; ry: number }
  birds: { x: number; y: number; z: number; r: number }[]
  smoke: V3[]
  steam: V3[]
  conveyor: { a: V3; b: V3 }
  runs: V3[][]
  carousel: V3
}
export type Layout = {
  items: Partial<Record<Fam, Item[]>>
  pieces: Piece[]
  shapes: Shape[]
  lanes: Lane[]
  discs: Disc[]
  ice: Disc[]
  signs: Sign[]
  critters: Critters
  rejects: Record<string, number>
}

// ---------------------------------------------------------------------------------------------------------
// frame helpers

const gh = (u: number, v: number) => groundHeight(-v, u)
const wedgeHalf = (u: number) => u * TAN_EDGE
/** yaw that turns a local +Z toward the sector direction (du, dv) */
const yawDir = (du: number, dv: number) => Math.atan2(-dv, du)
const yawTo = (u: number, v: number, tu: number, tv: number) => yawDir(tu - u, tv - v)
/** world [x, z] of the local point (lx, lz) of something standing at (u, v) turned by yaw */
function toWorld(u: number, v: number, yaw: number, lx: number, lz: number): V2 {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [-v + lx * c + lz * s, u - lx * s + lz * c]
}
function toUV(u: number, v: number, yaw: number, lx: number, lz: number): V2 {
  const [x, z] = toWorld(u, v, yaw, lx, lz)
  return [z, -x]
}
const W = (u: number, v: number): V2 => [-v, u]
/** Euler XYZ angles (what instances use) for: tilt rx / rz in the thing's own frame, then turn by yaw */
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
function localTilt(yaw: number, rx: number, rz: number) {
  _e.set(rx, yaw, rz, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}
/** where the spoke path comes out of the forest onto the avenue: nothing taller than 1 m stands in the way */
const nearGate = (u: number, v: number, r: number) => (u - 96) ** 2 + v * v < (3 + r) ** 2
const inPlaza = (u: number, v: number, pad = 0) => (u - PLAZA.u) ** 2 + v * v < (PLAZA.r + 2 + pad) ** 2 || (u - 305) ** 2 + (v - 21) ** 2 < (11 + pad) ** 2

// cottage designs: wall half-extents (x, height, z) for the collider; door x; chimney tops (local x, y, z)
const HOUSE: Partial<Record<Fam, { walls: V3; door: number; chim: V3[] }>> = {
  'cottage-a': { walls: [3.65, 3.6, 3.15], door: 0, chim: [[2.3, 8.1, -1.2]] },
  'cottage-b': { walls: [4.05, 5.7, 3.45], door: -1.2, chim: [[4.55, 11.0, -0.6]] },
  'cottage-c': { walls: [3.35, 3.4, 3.55], door: 0, chim: [[-2.3, 7.7, 0], [2.3, 7.5, 0]] },
  'cottage-d': { walls: [2.95, 3.8, 3.35], door: -1.2, chim: [[-1.0, 8.56, -1.9]] },
  'cottage-e': { walls: [2.95, 3.8, 3.35], door: -1.2, chim: [[-1.0, 8.56, -1.9]] },
}
const COTTAGES: Fam[] = ['cottage-a', 'cottage-b', 'cottage-c', 'cottage-d', 'cottage-e']

// ---------------------------------------------------------------------------------------------------------

export function buildLayout(): Layout {
  const items: Partial<Record<Fam, Item[]>> = {}
  const pieces: Piece[] = []
  const shapes: Shape[] = []
  const lanes: Lane[] = []
  const discs: Disc[] = []
  const ice: Disc[] = []
  const signs: Sign[] = []
  const rejects: Record<string, number> = {}
  const smoke: V3[] = []
  const steam: V3[] = []
  const robins: Critters['robins'] = []
  const reindeer: Critters['reindeer'] = []
  const cats: Critters['cats'] = []
  const runs: V3[][] = []
  const rej = (k: string) => (rejects[k] = (rejects[k] ?? 0) + 1)
  /**
   * What the railway takes up (see THE RAILWAY, near the end): items, shapes, pieces, lanes and smoke still laid out
   * where they stood before the line came, so that everything placed after them is unchanged, and dropped at the end.
   * `mark()` before a stretch of layout and `dropSince(mark)` after it takes up all that stretch added.
   */
  const dropped = new Set<object>()
  type Mark = { items: Map<string, number>; shapes: number; pieces: number; lanes: number; smoke: number }
  const mark = (): Mark => ({
    items: new Map(Object.entries(items).map(([f, l]) => [f, l!.length])),
    shapes: shapes.length,
    pieces: pieces.length,
    lanes: lanes.length,
    smoke: smoke.length,
  })
  const since = (m: Mark) => {
    const out: object[] = []
    for (const [f, l] of Object.entries(items)) for (let i = m.items.get(f) ?? 0; i < l!.length; i++) out.push(l![i])
    for (let i = m.shapes; i < shapes.length; i++) out.push(shapes[i])
    for (let i = m.pieces; i < pieces.length; i++) out.push(pieces[i])
    for (let i = m.lanes; i < lanes.length; i++) out.push(lanes[i])
    for (let i = m.smoke; i < smoke.length; i++) out.push(smoke[i])
    return out
  }
  const dropSince = (m: Mark) => {
    for (const o of since(m)) dropped.add(o)
  }

  // ---- occupancy: footprints of what's placed (oriented rectangles, world space) and lanes (sector space)
  type Foot = { x: number; z: number; c: number; s: number; hx: number; hz: number }
  const feet: Foot[] = []
  const occupy = (u: number, v: number, yaw: number, hx: number, hz: number, cx = 0, cz = 0) => {
    const [x, z] = toWorld(u, v, yaw, cx, cz)
    feet.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hx, hz })
  }
  const occupyCircle = (u: number, v: number, r: number) => occupy(u, v, 0, r, r)
  const hits = (u: number, v: number, r: number) => {
    const x = -v, z = u
    for (const f of feet) {
      const dx = x - f.x, dz = z - f.z
      if (Math.abs(dx) > f.hx + f.hz + r + 1 || Math.abs(dz) > f.hx + f.hz + r + 1) continue
      const lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c
      if (Math.abs(lx) < f.hx + r && Math.abs(lz) < f.hz + r) return true
    }
    return false
  }
  type Seg = { au: number; av: number; bu: number; bv: number; hw: number }
  const segs: Seg[] = []
  const onLane = (u: number, v: number, pad = 0) => {
    for (const g of segs) {
      const du = g.bu - g.au, dv = g.bv - g.av
      const l2 = du * du + dv * dv || 1
      const t = Math.max(0, Math.min(1, ((u - g.au) * du + (v - g.av) * dv) / l2))
      const eu = g.au + du * t - u, ev = g.av + dv * t - v
      if (eu * eu + ev * ev < (g.hw + pad) ** 2) return true
    }
    return false
  }
  /** a lane through sector points (u, v); blocks placements on it unless keep = false */
  const lane = (pts: V2[], w: number, color = '#e2d6bd', lift = 0.08, keep = true, edge?: string, fadeIn?: number) => {
    lanes.push({ pts: pts.map(([u, v]) => W(u, v)), w, color, lift, edge, fadeIn, fadeFrom: fadeIn ? '#eeeae2' : undefined })
    if (keep) for (let i = 0; i < pts.length - 1; i++) segs.push({ au: pts[i][0], av: pts[i][1], bu: pts[i + 1][0], bv: pts[i + 1][1], hw: w / 2 })
  }
  const disc = (u: number, v: number, r: number, color: string, lift = 0.07, wobble = 0.12, seed = 1) => discs.push({ x: -v, z: u, r, color, lift, wobble, seed })

  // ---- ground under a footprint
  const groundMin = (u: number, v: number, rho: number) => {
    let m = gh(u, v)
    if (rho > 0.25) for (const [a, b] of [[rho, 0], [-rho, 0], [0, rho], [0, -rho]]) m = Math.min(m, gh(u + a, v + b))
    return m
  }

  // ---- colliders (local box/cylinder of something at (u, v), yaw, base height y0)
  const colBox = (u: number, v: number, yaw: number, y0: number, lx: number, ly: number, lz: number, hx: number, hy: number, hz: number, ry = 0) => {
    const [x, z] = toWorld(u, v, yaw, lx, lz)
    shapes.push({ kind: 'box', x, y: y0 + ly, z, hx, hy, hz, ry: yaw + ry })
  }
  const colCyl = (u: number, v: number, y0: number, r: number, hh: number) => shapes.push({ kind: 'cyl', x: -v, y: y0 + hh, z: u, r, hh })
  /**
   * Whether the rail's conflict check (`__codemas.rail.conflicts(6)`) would flag a shape reaching `ext` m round world
   * (x, z): within 6 m of the line, or in its keep-out. New colliders stay out of both.
   */
  const tc = { s: 0, d: 0 }
  const nearRail = (x: number, z: number, ext: number) => {
    const r = Math.hypot(x, z)
    if (r + ext < 170 || r - ext > 340) return false
    trackCoords(x, z, tc)
    return Math.abs(tc.d) - ext < 6 || railBlocked(x, z, ext)
  }
  /**
   * One box per unbroken stretch of a straight fence or hedge run. `pts` are the pieces in order along the run (their
   * world centres and base heights; null where the run breaks: a gate, a lane, a piece not placed), each reaching
   * `half` m either side of its centre along `yaw` (its local x) and drawn `vis` m over its base. The box's top sits
   * just under the lowest piece's drawn top, or higher where the ground beside the run rises, so that it stands 0.84 m
   * over a player's feet on either side (the walker steps up 0.7), but never more than `cap` m over a piece's base; a
   * stretch ends where its pieces' tops would differ by more than `split`. Pieces the rail's conflict check would flag
   * get none, and a stretch it would flag as one long box gets a box per piece.
   */
  type RunPt = { x: number; y: number; z: number } | null
  const runCols = (pts: RunPt[], yaw: number, half: number, hz: number, vis: number, cap: number, split: number) => {
    const c = Math.cos(yaw), sn = Math.sin(yaw), n = Math.max(1, Math.ceil(half / 0.5))
    /** the highest ground under a player touching the piece, from either side */
    const feet = (p: { x: number; z: number }) => {
      let g = -Infinity
      for (let i = -n; i <= n; i++) {
        const a = (i / n) * half
        for (const b of [-hz - 0.38, 0, hz + 0.38]) g = Math.max(g, groundHeight(p.x + a * c + b * sn, p.z - a * sn + b * c))
      }
      return g
    }
    let run: { x: number; z: number }[] = []
    let lo = Infinity, fit = Infinity, need = -Infinity, t0 = Infinity, t1 = -Infinity
    const flush = () => {
      if (run.length) {
        const a = run[0], b = run[run.length - 1], y0 = lo - 0.15, y1 = Math.min(Math.max(fit, need), lo + cap)
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, hx = Math.hypot(b.x - a.x, b.z - a.z) / 2 + half
        if (run.length > 1 && nearRail(x, z, Math.hypot(hx, hz))) {
          for (const p of run) shapes.push({ kind: 'box', x: p.x, y: (y0 + y1) / 2, z: p.z, hx: half, hy: (y1 - y0) / 2, hz, ry: yaw })
        } else shapes.push({ kind: 'box', x, y: (y0 + y1) / 2, z, hx, hy: (y1 - y0) / 2, hz, ry: yaw })
      }
      run = []
      lo = fit = t0 = Infinity
      need = t1 = -Infinity
    }
    for (const p of pts) {
      if (!p || nearRail(p.x, p.z, Math.hypot(half, hz))) {
        flush()
        continue
      }
      const f = p.y + vis - 0.03, nd = feet(p) + 0.84, t = Math.min(Math.max(f, nd), p.y + cap)
      if (Math.max(t1, t) - Math.min(t0, t) > split) flush()
      run.push(p)
      lo = Math.min(lo, p.y)
      fit = Math.min(fit, f)
      need = Math.max(need, nd)
      t0 = Math.min(t0, t)
      t1 = Math.max(t1, t)
    }
    flush()
  }

  // ---- instanced items
  type PutOpt = { s?: number; sx?: number; sy?: number; sz?: number; rx?: number; rz?: number; y?: number; sink?: number; color?: string; free?: boolean; occ?: number; tilt?: boolean }
  const put = (f: Fam, u: number, v: number, yaw = 0, o: PutOpt = {}): boolean => {
    const bb = famBox(f)
    const sx = o.sx ?? o.s ?? 1, sy = o.sy ?? o.s ?? 1, sz = o.sz ?? o.s ?? 1
    // low things with flat bottoms (sleds, tubes) lie on the slope instead of sinking into it
    if ((o.tilt ?? (f === 'sleds' || f === 'tubes')) && o.rx === undefined && o.y === undefined) {
      const ex = Math.max(0.35, ((bb.max.x - bb.min.x) / 2) * sx), ez = Math.max(0.35, ((bb.max.z - bb.min.z) / 2) * sz)
      const hAt = (lx: number, lz: number) => gh(...toUV(u, v, yaw, lx, lz))
      const slx = (hAt(ex, 0) - hAt(-ex, 0)) / (2 * ex), slz = (hAt(0, ez) - hAt(0, -ez)) / (2 * ez)
      const lift = Math.max(0, Math.max(hAt(ex, ez), hAt(-ex, ez), hAt(ex, -ez), hAt(-ex, -ez)) - gh(u, v) - (Math.abs(slx) * ex + Math.abs(slz) * ez))
      o = { ...o, rz: (o.rz ?? 0) + Math.atan(slx), rx: -Math.atan(slz), y: gh(u, v) + 0.02 + lift }
    }
    if (!o.free) {
      if (inPlaza(u, v)) return rej(`${f}:plaza`), false
      const tall = bb.max.y * sy > 1.0
      for (const [lx, lz] of [[bb.min.x * sx, bb.min.z * sz], [bb.max.x * sx, bb.min.z * sz], [bb.min.x * sx, bb.max.z * sz], [bb.max.x * sx, bb.max.z * sz]]) {
        const [cu, cv] = toUV(u, v, yaw, lx, lz)
        if (tall && inSightUV(cu, cv, 0.3)) return rej(`${f}:sight`), false
        if (cu < 556 && Math.abs(cv) > wedgeHalf(cu) + 1.8) return rej(`${f}:wedge`), false
      }
    }
    const rho = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5 * Math.max(sx, sz)
    if (bb.max.y * sy > 1.0 && nearGate(u, v, rho * 0.8)) return rej(`${f}:gate`), false
    const y = o.y ?? groundMin(u, v, Math.min(rho, 2.5)) - (o.sink ?? 0.05 + Math.min(rho, 2) * 0.03)
    const it: Item = { x: -v, y, z: u, ry: yaw }
    if (sx === sy && sy === sz) {
      if (sx !== 1) it.s = sx
    } else Object.assign(it, { sx, sy, sz })
    if (o.rx || o.rz) Object.assign(it, localTilt(yaw, o.rx ?? 0, o.rz ?? 0))
    if (o.color) it.color = o.color
    ;(items[f] ??= []).push(it)
    if (o.occ) occupyCircle(u, v, o.occ)
    return true
  }
  /** the item of a family put last */
  const lastOf = (f: Fam): Item => items[f]![items[f]!.length - 1]
  /** put only if the spot is free of footprints and lanes */
  const putFree = (f: Fam, u: number, v: number, yaw = 0, r = 0.8, o: PutOpt = {}) => {
    if (hits(u, v, r) || onLane(u, v, r * 0.6)) return false
    return put(f, u, v, yaw, { occ: r, ...o })
  }

  // ---- buildings and landmarks
  /** floor height for a footprint on uneven ground: plinths reach 1 m down */
  const levelY = (u: number, v: number, yaw: number, x0: number, x1: number, z0: number, z1: number) => {
    let lo = Infinity, hi = -Infinity
    for (const [lx, lz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2], [x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2]]) {
      const [cu, cv] = toUV(u, v, yaw, lx, lz)
      const h = gh(cu, cv)
      lo = Math.min(lo, h)
      hi = Math.max(hi, h)
    }
    return Math.min(lo + 0.85, Math.max(hi - 0.45, lo + 0.55 * (hi - lo))) - 0.04
  }
  /** a cottage with its collider and chimney smoke (`force`: whatever footprints already stand there) */
  const house = (f: Fam, u: number, v: number, yaw: number, force = false): number | null => {
    const bb = famBox(f)
    for (const [lx, lz] of force ? [] : [[0, 0], [bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.min.x, bb.max.z], [bb.max.x, bb.max.z]]) {
      const [cu, cv] = toUV(u, v, yaw, lx * 0.85, lz * 0.85)
      if (hits(cu, cv, 0.4)) return rej(`${f}:occupied`), null
    }
    const y = levelY(u, v, yaw, bb.min.x * 0.85, bb.max.x * 0.85, bb.min.z * 0.85, bb.max.z * 0.85)
    if (!put(f, u, v, yaw, { y })) return null
    occupy(u, v, yaw, (bb.max.x - bb.min.x) / 2 + 0.5, (bb.max.z - bb.min.z) / 2 + 0.5, (bb.max.x + bb.min.x) / 2, (bb.max.z + bb.min.z) / 2)
    const h = HOUSE[f]
    if (h) {
      colBox(u, v, yaw, y, 0, h.walls[1] / 2, 0, h.walls[0], h.walls[1] / 2 + 0.3, h.walls[2])
      if (f === 'cottage-d') {
        // the open porch: its two posts, the bench, and the deck as a step to stand on
        for (const lx of [-2.4, 0.1]) {
          const [pu, pv] = toUV(u, v, yaw, lx, 4.95)
          colCyl(pu, pv, y, 0.1, 1.25)
        }
        colBox(u, v, yaw, y, -1.9, 0.32, 4.5, 0.45, 0.32, 0.18)
        colBox(u, v, yaw, y, -1.15, -0.165, 4.4, 1.42, 0.435, 0.72)
      }
      if (f === 'cottage-e') colBox(u, v, yaw, y, 4.0, 1.1, 0, 0.9, 1.1, 1.9)
      for (const c of h.chim) {
        const [x, z] = toWorld(u, v, yaw, c[0], c[2])
        smoke.push([x, y + c[1], z])
      }
    }
    return y
  }
  const landmark = (group: string, lm: L.LM, u: number, v: number, yaw: number, o: { y?: number; s?: number; pad?: number; occ?: boolean } = {}) => {
    const s = o.s ?? 1
    const bb = new THREE_Box(lm.built)
    const y = o.y ?? levelY(u, v, yaw, bb.x0 * s * 0.8, bb.x1 * s * 0.8, bb.z0 * s * 0.8, bb.z1 * s * 0.8)
    const [x, z] = W(u, v)
    pieces.push({ group, built: lm.built, x, y, z, yaw, s })
    for (const c of lm.cols) {
      if (c.kind === 'box') colBox(u, v, yaw, y, c.x * s, c.y * s, c.z * s, c.hx * s, c.hy * s, c.hz * s, c.ry ?? 0)
      else {
        const [cu, cv] = toUV(u, v, yaw, c.x * s, c.z * s)
        colCyl(cu, cv, y + (c.y - c.hh) * s, c.r * s, c.hh * s)
      }
    }
    if (o.occ !== false) occupy(u, v, yaw, ((bb.x1 - bb.x0) / 2) * s + (o.pad ?? 0.8), ((bb.z1 - bb.z0) / 2) * s + (o.pad ?? 0.8), ((bb.x1 + bb.x0) / 2) * s, ((bb.z1 + bb.z0) / 2) * s)
    return y
  }

  const R = rng(6006)
  const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length) % list.length]

  // =========================================================================================================
  // LANES (first, so nothing is placed on them)

  // the Grand Avenue's paving along the spoke path, and the ring lane round the spawn plaza
  lane([[103, 0], [289, 0]], 4.4, '#e6dcc4', 0.06, false, '#cdbf9f', 7)
  {
    const ring: V2[] = []
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * Math.PI * 2
      ring.push([PLAZA.u + Math.cos(t) * 41.5, Math.sin(t) * 41.5])
    }
    lane(ring, 3.6, '#e3d8c0', 0.09)
  }
  // to the chapel, the inn, the market, the shops, behind the plaza, the green and on
  lane([[196, 2], [197.5, 30], [199.6, 43], [200.6, 47.5]], 2.4)
  lane([[221, -2], [221, -41.5]], 2.6)
  lane([[329, -40], [326, -48], [321, -55]], 3)
  lane([[336, 39.5], [330, 50], [326, 56]], 3)
  lane([[365, 0], [386.6, 0]], 3.4)
  {
    const g: V2[] = []
    for (let i = 0; i <= 36; i++) {
      const t = (i / 36) * Math.PI * 2
      g.push([SITE.green.u + Math.cos(t) * 17.2, SITE.green.v + Math.sin(t) * 17.2])
    }
    lane(g, 2.4, '#dfd2b8', 0.1)
  }
  lane([[419.5, 8], [428, 28], [434, 50], [439, 61]], 2.8)
  lane([[398.4, -16.4], [389, -38], [381, -60]], 2.6)
  lane([[410.6, -16], [397, -37], [391, -43]], 2.6)
  lane([[455.3, -108.5], [452, -96], [430, -90], [406, -80], [390, -72]], 2.6)
  lane([[455.3, -108.5], [456.8, -114]], 2.6)
  lane([[350, 58], [366, 74], [378, 86]], 2.4)
  lane([[392, 13], [408, 40], [422, 52]], 2.4)
  // the sleigh track up the backdrop hill (no keep-out: nothing grows there anyway)
  lane(SLEIGH_TRACK, 3.2, '#e0d5bd', 0.12, false, '#cbbd9f')
  // the farm lanes round the outskirts: out past the snowman contest to Top Fields Farm and on to the sleigh track,
  // between the fields to Hillside Farm by the igloo camp, behind the barn to Orchard Farm, along the springs side
  // to the woodcutter's, and from the sledding hut down the back of the hill to the igloos
  lane([[421.2, 1.0], [452, 5], [490, 4.5], [522, 4.0], [530, 3.0]], 2.6)
  lane([[531, 2.6], [541, -2.5], [548.5, -6]], 2.8)
  lane([[516, 2.0], [516, -20], [517, -50], [519, -61]], 2.2)
  lane([[506.5, -85], [512, -76.5], [517, -69]], 1.8)
  lane([hillUV(-9, 1.5), hillUV(-24, 2.5), hillUV(-37, 2.0)], 1.8)
  lane([[436, 56], [455, 52], [475, 54], [494, 58.5], [507, 60]], 2.4)
  lane([[378.5, 86], [392, 80], [412, 83], [440, 88], [458, 92]], 2.4)

  // squares: trodden discs round the market tree, in front of the shops, round the carousel green
  disc(SITE.market.u, SITE.market.v, 13.5, '#e4dac4', 0.06, 0.1, 3)
  disc(316, 51, 11, '#e4dac4', 0.06, 0.15, 5)
  disc(SITE.workshop.u + 2, SITE.workshop.v + 9, 8.5, '#e0d4bb', 0.06, 0.2, 7)
  disc(SITE.barn.u - 9, SITE.barn.v - 5, 8, '#dccdb0', 0.07, 0.25, 9)

  // =========================================================================================================
  // LANDMARKS

  // the chapel on its knoll, tower toward the tree
  landmark('chapel', L.chapel(), SITE.chapel.u, SITE.chapel.v, Math.PI)
  // the duck pond beside it (reserved now, so the avenue's lamps and gardens keep off): level ice laid 3 cm over
  // the hollow's level floor (the highest floor point under the water line, so nothing pokes through), the bank
  // rising over its rim; an open hole by the jetty for the ducks
  const P0 = SITE.pond
  let pondY = gh(P0.u, P0.v)
  for (let k = 1; k <= 4; k++)
    for (let i = 0; i < 8 * k; i++) {
      const t = (i / (8 * k)) * Math.PI * 2, rr = (POND_R * k) / 4
      pondY = Math.max(pondY, gh(P0.u + Math.cos(t) * rr, P0.v + Math.sin(t) * rr))
    }
  pondY += 0.03
  ice.push({ x: -P0.v, z: P0.u, r: POND_R + 1.8, color: '#acd3ec', lift: 0.0, flatY: pondY, wobble: 0.06, seed: 4 })
  const duckU = P0.u + POND_R - 3.8, duckV = P0.v - 0.7
  discs.push({ x: -duckV, z: duckU, r: 2.0, color: '#3e6b82', lift: 0.02, flatY: pondY, wobble: 0.2, seed: 2 })
  occupyCircle(P0.u, P0.v, POND_R + 1.2)
  // the jetty runs in from the bank on the plaza side of the pond (its local +z points at the water)
  landmark('jetty', L.jetty(), P0.u + POND_R + 0.4, P0.v + 1.5, Math.PI, { y: pondY + 0.02, pad: 0.2 })
  // the pond walk: a lantern-lit path in from the avenue through a gap in the garden rooms, the duck sign at its start
  lane([[P0.u, 3.2], [P0.u, P0.v - POND_R - 1.0]], 2.2, '#e2d6bd', 0.09)
  put('duck-signs', P0.u - 2.2, 8.4, yawDir(0, -1) + 0.5, { free: true, occ: 0.6 })
  for (let v = 10; v <= P0.v - POND_R - 2; v += 4.2) for (const e of [-1, 1]) put('snow-lanterns', P0.u + e * 1.9, v, v, { free: true, s: 0.8 })
  for (const e of [-1, 1]) {
    put('red-bushes', P0.u + e * 2.8, 12.6, 0, { free: true })
    put('holly-bushes', P0.u + e * 3.0, 21.2, e, { free: true, s: 0.75 })
  }
  // the Holly & Ivy inn facing the avenue
  {
    const iy = landmark('inn', L.inn(), SITE.inn.u, SITE.inn.v, -Math.PI / 2)
    for (const lx of [-5, 5]) {
      const [x, z] = toWorld(SITE.inn.u, SITE.inn.v, -Math.PI / 2, lx, -1.0)
      smoke.push([x, iy + 14.3, z])
    }
  }
  // the giant wreath arch behind the plaza, bow toward the plaza
  landmark('arch', L.wreathArch(), SITE.arch.u, SITE.arch.v, Math.PI, { pad: 0.3 })
  // the green: carousel and the big tree
  const carU = SITE.green.u - 10, treeU = SITE.green.u + 9
  const carY = landmark('green', L.carouselBase(), carU, 0, Math.PI)
  landmark('green', L.marketTree(), treeU, 0, 0.4, { s: 1.45 })
  // the toy workshop, front toward the lanes, conveyor running outward
  const wsYaw = -Math.PI / 2
  const wsY = landmark('workshop', L.workshop(), SITE.workshop.u, SITE.workshop.v, wsYaw)
  {
    // the smoke from the top of its kinked chimney
    const [x, z] = toWorld(SITE.workshop.u, SITE.workshop.v, wsYaw, -3.75, -0.96)
    smoke.push([x, wsY + 17.1, z])
  }
  // Santa's barn, doors open toward the village
  const barnYaw = yawTo(SITE.barn.u, SITE.barn.v, 400, 40)
  const barnY = landmark('barn', L.barn(), SITE.barn.u, SITE.barn.v, barnYaw)
  // the sledding hut on the summit, start gate facing down the run
  const runYaw = yawDir(HILL.du, HILL.dv)
  const [hutU, hutV] = hillUV(-5)
  landmark('sled-hut', L.sledHut(), hutU, hutV, runYaw)
  // the level crossing along the Rail Valley border (fence on the valley side)
  landmark('crossing', L.crossing(), SITE.crossing.u, SITE.crossing.v, Math.PI + 15 * DEG, { y: gh(SITE.crossing.u, SITE.crossing.v) - 0.12 })
  // a windbreak of firs and birches along the crossing's fence, on the village side; telegraph poles on the rail side
  {
    const cy = Math.PI + 15 * DEG
    const wr = rng(4545)
    for (let lz = -32; lz <= 32; lz += 16) {
      const [u, v] = toUV(SITE.crossing.u, SITE.crossing.v, cy, -2.2, lz + 4)
      if (put('telegraph-poles', u, v, cy, { free: true, occ: 0.4 })) colCyl(u, v, gh(u, v), 0.14, 3.3)
    }
    for (const [lx, lz, f] of [[5.5, -5.5, 'signposts'], [6.2, 5.0, 'snow-lanterns'], [6.0, -9.0, 'barrels'], [4.6, 7.4, 'crates']] as [number, number, Fam][]) {
      const [u, v] = toUV(SITE.crossing.u, SITE.crossing.v, cy, lx, lz)
      putFree(f, u, v, cy + lz, 0.4)
    }
    for (let lz = -33; lz <= 33; lz += 7.5) {
      if (Math.abs(lz) < 6) continue
      const [u, v] = toUV(SITE.crossing.u, SITE.crossing.v, cy, 6.8 + wr() * 2.5, lz + (wr() - 0.5) * 2)
      const f: Fam = wr() < 0.65 ? 'snow-firs' : 'birches'
      if (putFree(f, u, v, wr() * 6, f === 'birches' ? 1.2 : 2.2, { s: 0.7 + wr() * 0.3 })) colCyl(u, v, gh(u, v), f === 'birches' ? 0.2 : 0.35, 1.2)
      const [bu, bv] = toUV(SITE.crossing.u, SITE.crossing.v, cy, 5.2, lz + 3.4)
      putFree(wr() < 0.5 ? 'holly-bushes' : 'red-bushes', bu, bv, wr() * 6, 0.5)
    }
  }
  // the Hot Springs signpost by the first steam vents, arrow toward the springs (+v)
  const ssY = landmark('springs-sign', L.springsSign(), SITE.bathhouse.u, SITE.bathhouse.v, Math.PI)
  // welcome tablet at the avenue's start
  const wtU = 109, wtV = -9.6
  const wtY = landmark('welcome', L.welcomeTablet(), wtU, wtV, Math.PI)
  // the far church on its hill shelf
  landmark('far-church', L.farChurch(), CHURCH.u, CHURCH.v, yawTo(CHURCH.u, CHURCH.v, 300, 0), { s: 1.6, y: gh(CHURCH.u, CHURCH.v) - 0.3, occ: false })

  // the market: a ring of stalls round the market tree, open toward the plaza
  {
    const M = SITE.market
    landmark('market', L.marketTree(), M.u, M.v, 1.1, { s: 1.12, pad: 0.4 })
    for (let k = 1; k <= 8; k++) {
      const th = (90 + 40 * k) * DEG
      const u = M.u + Math.cos(th) * 9.6, v = M.v + Math.sin(th) * 9.6
      const yaw = yawTo(u, v, M.u, M.v)
      const y = levelY(u, v, yaw, -1.8, 1.8, -1.3, 1.3)
      pieces.push({ group: 'market', built: stall((k % 2) as 0 | 1), x: -v, y, z: u, yaw, s: 1 })
      colBox(u, v, yaw, y, 0, 1.2, -0.1, 1.75, 1.2, 1.25)
      occupy(u, v, yaw, 2.4, 1.9)
      // lantern strings from the tree to each stall's eave
      const [tx, tz] = W(M.u + Math.cos(th) * 1.6, M.v + Math.sin(th) * 1.6)
      const [sx, sz] = toWorld(u, v, yaw, 0, 1.9)
      const ty = gh(M.u, M.v) + 7.2, sy = y + 2.6
      const dx = sx - tx, dz = sz - tz, len = Math.hypot(dx, dz)
      ;(items['air-lanterns'] ??= []).push({ x: (tx + sx) / 2, y: (ty + sy) / 2 + 0.35, z: (tz + sz) / 2, ry: Math.atan2(-dz, dx), rz: Math.atan2(sy - ty, len), sx: Math.hypot(len, sy - ty) / 10, sy: 0.6, sz: 1 })
    }
  }
  /** the sleigh carriage: a horse and a red sleigh at (cu, cv), facing the tree */
  const sleighCarriage = (cu: number, cv: number) => {
    const cyaw = yawDir(-1, 0)
    const y = levelY(cu, cv, cyaw, -1, 1, -2, 4)
    const a = new Asm()
    L.sleigh(a)
    pieces.push({ group: 'market-row', built: a.build(), x: -cv, y, z: cu, yaw: cyaw, s: 0.9 })
    const [hu, hv] = toUV(cu, cv, cyaw, 0, 3.9)
    put('horses', hu, hv, cyaw, { free: true })
    colBox(cu, cv, cyaw, y, 0, 1.0, 0.8, 1.0, 1.0, 3.6)
    occupy(cu, cv, cyaw, 1.6, 4.4, 0, 1.4)
  }
  // Market Row: four shops in an arc facing the plaza, with the horse-drawn sleigh by the post office
  {
    const kinds = ['bakery', 'toys', 'sweets', 'post'] as const
    kinds.forEach((k, i) => {
      const th = (76.4 + i * 9.1) * DEG
      const u = PLAZA.u + Math.cos(th) * 66, v = Math.sin(th) * 66
      const yaw = yawTo(u, v, PLAZA.u, 0)
      const y = levelY(u, v, yaw, -4.2, 4.2, -3.8, 3.8)
      pieces.push({ group: 'market-row', built: shop(k), x: -v, y, z: u, yaw, s: 1 })
      colBox(u, v, yaw, y, 0, 3.4, 0, 4.25, 3.4, 3.85)
      occupy(u, v, yaw, 5.0, 5.0, 0, 0.6)
      for (const c of [[-2.2, 11.67, -2]] as const) {
        const [x, z] = toWorld(u, v, yaw, c[0], c[2])
        smoke.push([x, y + c[1], z])
      }
    })
    // the sleigh carriage parked along the lane toward the tree (rebuilt 2.8 m on in THE RAILWAY, out of the way of
    // cottage-e, which the halt moves outward)
    const m = mark()
    sleighCarriage(299.5, 53.5)
    dropSince(m)
  }

  // =========================================================================================================
  // THE GRAND AVENUE (the sightline corridor: nothing taller than 1 m)

  /** a row house; `to`: where the railway moved it (it stands here in the layout, and is rebuilt there at the end) */
  type RowHouse = { f: Fam; u: number; side: 1 | -1; y: number; v: number; yaw: number; front: number; back: number; to?: number }
  const rowHouses: RowHouse[] = []
  // (the line crosses the avenue at u 277.5: cottage-a at 276 stood on it and goes to 290, past it; cottage-e's lean-to
  // reached into Hollyberry halt's reserve, so it goes 2.5 m outward)
  const ROW: [Fam, number, 1 | -1, number?][] = [
    ['cottage-a', 146, 1], ['cottage-d', 163.5, 1], ['cottage-c', 175.5, 1], ['cottage-b', 239, 1], ['cottage-e', 290, 1, 292.5],
    ['cottage-c', 144, -1], ['cottage-a', 163, -1], ['cottage-e', 174.5, -1], ['cottage-b', 240, -1], ['cottage-d', 258, -1], ['cottage-a', 276, -1, 290],
  ]
  // where garden paths and lanes cross the avenue's borders (per side): the doors of the row houses, the chapel and inn lanes
  const crossAt = (side: number) => [
    ...ROW.filter((r) => r[2] === side).map(([f, u]) => u - side * HOUSE[f]!.door),
    ...(side > 0 ? [196.2, SITE.pond.u] : [221]),
  ]
  for (const side of [1, -1]) {
    const crossLanes = crossAt(side)
    const nearCross = (u: number, pad: number) => crossLanes.some((c) => Math.abs(u - c) < pad)
    // ground lights: a lit runway along the path
    for (let u = 105; u <= 286; u += 4) if (!nearCross(u, 1.1)) put('ground-lights', u, side * 3.4, 0, { free: true, sink: 0.02 })
    // candy-cane bollards with their hooks toward the path
    for (let u = 108 + (side > 0 ? 0 : 4); u <= 284; u += 8) if (!nearCross(u, 1.5)) put('candy-canes', u, side * 4.4, side > 0 ? 0 : Math.PI, { free: true, sink: 0.02 })
    // low holly hedges lining it, open at the crossings and where the rink's path (laid below) comes in, with a
    // collider per stretch between them
    const gaps = side > 0 ? [...crossLanes, RINK.u - RINK.r - 4.0] : crossLanes
    const hedge: RunPt[] = []
    for (let u = 113; u <= 283; u += 2.1) hedge.push(!gaps.some((c) => Math.abs(u - c) < 2.6) && put('hedges', u, side * 6.3, -Math.PI / 2, { free: true, sink: 0.04 }) ? lastOf('hedges') : null)
    runCols(hedge, -Math.PI / 2, 1, 0.32, 0.83, 1.13, 0.15)
    // snow lanterns just outside the hedges
    for (let u = 112 + (side > 0 ? 0 : 5); u <= 285; u += 10) if (!nearCross(u, 3)) put('snow-lanterns', u, side * 7.7, R() * 6, { free: true })
  }
  // the welcome tablet's sign
  signs.push({ text: 'Hollyberry Village', font: 'display', size: 0.34, color: '#f6e7b8', x: -wtV, y: wtY + 0.63, z: wtU - 0.125, ry: Math.PI, maxWidth: 3.6 })
  occupy(wtU, wtV, 0, 2.6, 1.0)

  // entrance: giant candy canes, nutcrackers, birches and decorated firs framing the way in
  for (const side of [1, -1]) {
    put('giant-canes', 106.5, side * 25.0, side > 0 ? Math.PI : 0, { occ: 1.4 })
    colCyl(106.5, side * 25.0, gh(106.5, side * 25), 0.4, 3.0)
    put('nutcrackers', 112, side * 24.4, Math.PI, { s: 1.25, occ: 0.8 })
    colCyl(112, side * 24.4, gh(112, side * 24.4), 0.45, 1.5)
    put('birches', 117.5, side * 27.3, R() * 6, { s: 0.85, occ: 0.6 })
    put('firs', 125, side * 29.0, R() * 6, { s: 0.85, occ: 2.6 })
    colCyl(125, side * 29, gh(125, side * 29), 0.35, 1.2)
    put('holly-bushes', 121, side * 26.0, R() * 6, { s: 0.95, occ: 0.6 })
    put('red-bushes', 114.5, side * 26.4, 0, { occ: 0.4 })
  }

  // Candy Lane: gumdrop beds and peppermint stepping stones either side of the way in (all under 0.6 m), lollipops
  // just outside the sightline
  {
    const cr = rng(812)
    for (let i = 0; i < 5; i++) put('peppermints', 103.6, -2 + i, i, { free: true, sink: 0.01, s: 0.85 })
    for (const side of [1, -1]) {
      // an arc of peppermints round each bed
      for (let i = 0; i < 9; i++) {
        const t = -1.2 + i * 0.3
        const u = 110 + Math.cos(t) * 7.5, v = side * (15 + Math.sin(t) * 6.2)
        if (side < 0 && Math.abs(u - wtU) < 3.2 && Math.abs(v - wtV) < 1.6) continue
        put('peppermints', u, v, t, { free: true, sink: 0.01, s: 0.8 })
      }
      for (let i = 0; i < 9; i++) {
        const u = 105 + cr() * 11, v = side * (11 + cr() * 9)
        if (hits(u, v, 0.6)) continue
        put('gumdrops', u, v, cr() * 6, { s: 0.8 + cr() * 0.45, sink: 0.03, occ: 0.6 })
      }
      for (const [u, v] of [[118.5, 30.4], [127.5, 33.4], [134.5, 29.6]] as V2[]) {
        putFree(side > 0 ? 'lollipops' : 'lollipops-b', u, side * v, side > 0 ? Math.PI / 2 + cr() * 0.6 : -Math.PI / 2 - cr() * 0.6, 0.7)
        putFree('gumdrops', u + 1.3, side * (v - 1.2), cr() * 6, 0.6, { s: 1.1 })
      }
    }
  }

  // =========================================================================================================
  // STRIP COTTAGES lining the avenue (front gardens inside the corridor are all low)

  /** a row house at u on a side, slid out from the corridor edge until its whole footprint (eaves, porch, lights) clears it by 0.7 m */
  const rowHouse = (f: Fam, u: number, side: 1 | -1, force = false): RowHouse | null => {
    const bb = famBox(f)
    const yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2
    let av = sightHalf(u) - 2
    const clear = (a: number) => {
      for (const [lx, lz] of [[bb.min.x, bb.max.z], [bb.max.x, bb.max.z], [bb.min.x, bb.min.z], [bb.max.x, bb.min.z]]) {
        const [cu, cv] = toUV(u, side * a, yaw, lx, lz)
        if (inSightUV(cu, cv, 0.7)) return false
      }
      return true
    }
    while (!clear(av) && av < 120) av += 0.25
    const v = side * av
    const y = house(f, u, v, yaw, force)
    return y === null ? null : { f, u, side, y, v, yaw, front: av - bb.max.z, back: av - bb.min.z }
  }
  for (const [f, u, side, to] of ROW) {
    const m = mark()
    const h = rowHouse(f, u, side)
    if (to !== undefined) dropSince(m)
    if (h) rowHouses.push({ ...h, to })
  }

  /**
   * A row house's front garden: a picket fence with a gate, a garden path, low bushes, a little snowman, lanterns. The
   * path runs on to the avenue, or (`toRing`, for the houses past the line) to the ring lane round the plaza.
   */
  const garden = (h: RowHouse, r: () => number, toRing = false) => {
    const hd = HOUSE[h.f]!
    const bb = famBox(h.f)
    const doorU = toUV(h.u, h.v, h.yaw, hd.door, 0)[0]
    const fv = h.front - 5.8 // fence line (|v|)
    const s = h.side
    const half = (bb.max.x - bb.min.x) / 2 + 0.6
    // fence segments along u, leaving a gate at the door (a collider either side of it)
    const front: RunPt[] = []
    for (let du = -half + 1; du <= half - 1 + 1e-6; du += 2) {
      const u = h.u + du
      if (Math.abs(u - doorU) < 1.4) {
        front.push(null)
        continue
      }
      front.push(put('pickets', u, s * fv, -Math.PI / 2, { free: true, sink: 0.03 }) ? lastOf('pickets') : null)
    }
    runCols(front, -Math.PI / 2, 1, 0.06, 0.96, 1.11, 0.12)
    // the side fences back to the house corners
    for (const e of [-1, 1]) {
      const sides: RunPt[] = []
      for (let dv = 1; dv <= 5.2; dv += 2) sides.push(put('pickets', h.u + e * half, s * (fv + dv), 0, { free: true, sink: 0.03, sx: 1 }) ? lastOf('pickets') : null)
      runCols(sides, 0, 1, 0.06, 0.96, 1.11, 0.12)
    }
    // the garden path from the door to the gate and on to the avenue (or the ring lane)
    const ev = toRing ? Math.sqrt(41.5 ** 2 - (PLAZA.u - doorU) ** 2) : 3.2
    lane([[doorU, s * (h.front - 0.2)], [doorU, s * fv], [doorU + (h.u > doorU ? 0.6 : -0.6), s * ev]], 1.4, '#ddd0b5', 0.1, false)
    segs.push({ au: doorU, av: s * h.front, bu: doorU, bv: s * ev, hw: 0.8 })
    // inside the garden: lanterns by the gate, bushes, a little snowman, sometimes presents or a wreath bed
    put('snow-lanterns', doorU - 1.3, s * (fv + 0.6), 0, { free: true })
    put('snow-lanterns', doorU + 1.3, s * (fv + 0.6), 0, { free: true })
    const other = h.u + (doorU > h.u - 0.1 ? -1 : 1) * (half * 0.55)
    put('snowmen-small', other, s * (fv + 2.6), yawDir(0, -s) + (r() - 0.5), { s: 0.85, free: true })
    put('red-bushes', h.u - half + 1.0, s * (h.front - 0.8), 0, { free: true })
    put('red-bushes', h.u + half - 1.0, s * (h.front - 0.8), 1, { free: true })
    if (r() < 0.5) put('gift-piles', other + 1.2, s * (fv + 1.4), r() * 6, { free: true })
    else put('holly-bushes', other + 1.4, s * (fv + 1.2), r() * 6, { s: 0.85, free: true })
    occupy(h.u, s * (fv + 2.9), 0, 3.1, half)
  }
  const gardenR = rng(61)
  for (const h of rowHouses) {
    const m = mark()
    garden(h, gardenR)
    if (h.to !== undefined) dropSince(m)
  }
  // the crashed sled: a picket knocked askew with a sled nose-down in it, at the − side cottage by u 163
  {
    const h = rowHouses.find((r) => r.side < 0 && Math.abs(r.u - 163) < 1)
    if (h) {
      const fv = h.front - 5.8
      if (put('pickets', h.u + 3.2, -(fv - 0.4), -Math.PI / 2 + 0.25, { free: true, rx: 0.42, sink: 0.05 })) {
        // (it leans 0.42 rad over toward its local +z: 0.88 m tall, its top 0.4 m out)
        colBox(h.u + 3.2, -(fv - 0.4), -Math.PI / 2 + 0.25, lastOf('pickets').y, 0, 0.425, 0.19, 1.0, 0.425, 0.21)
      }
      put('sleds', h.u + 3.0, -(fv - 1.3), yawDir(0, 1) + 0.4, { free: true, rx: -0.55, y: gh(h.u + 3, -(fv - 1.3)) + 0.12 })
      put('snowballs', h.u + 5.0, -(fv - 2.4), 0, { free: true })
    }
  }

  // the back village: cottages with fenced gardens, mailboxes, trees, woodpiles, sheds
  const backR = rng(909)
  for (const bh of BACK_HOUSES) {
    const f = COTTAGES[bh.kind]
    const yaw = yawTo(bh.u, bh.v, bh.ku, bh.kv)
    const y = house(f, bh.u, bh.v, yaw)
    if (y === null) continue
    const hd = HOUSE[f]!
    const bb = famBox(f)
    const fz = bb.max.z + 3.6 // fence line in front
    const half = (bb.max.x - bb.min.x) / 2 + 0.4
    const front: RunPt[] = []
    for (let lx = -half + 1; lx <= half - 1 + 1e-6; lx += 2) {
      if (Math.abs(lx - hd.door) < 1.3) {
        front.push(null)
        continue
      }
      const [u, v] = toUV(bh.u, bh.v, yaw, lx, fz)
      front.push(put('pickets', u, v, yaw, { free: true, sink: 0.03 }) ? lastOf('pickets') : null)
    }
    runCols(front, yaw, 1, 0.06, 0.96, 1.11, 0.12)
    for (const e of [-1, 1]) {
      const sides: RunPt[] = []
      for (let lz = bb.max.z + 0.6; lz < fz; lz += 2) {
        const [u, v] = toUV(bh.u, bh.v, yaw, e * half, lz + 1)
        sides.push(put('pickets', u, v, yaw + Math.PI / 2, { free: true, sink: 0.03 }) ? lastOf('pickets') : null)
      }
      runCols(sides, yaw + Math.PI / 2, 1, 0.06, 0.96, 1.11, 0.12)
    }
    const [du0, dv0] = toUV(bh.u, bh.v, yaw, hd.door, bb.max.z - 0.2)
    const [du1, dv1] = toUV(bh.u, bh.v, yaw, hd.door, fz + 7)
    lane([[du0, dv0], [du1, dv1]], 1.5, '#ddd0b6', 0.1, false)
    const dress: [Fam, number, number, number, number][] = [
      ['mailboxes', hd.door + 1.5, fz + 0.6, 0, 0.4],
      ['snow-lanterns', hd.door - 1.2, fz - 0.6, 0, 0.4],
      [pick(backR, ['snowmen-big', 'snowmen-mid', 'snowmen-small'] as const), -half + 1.4, fz - 1.8, 0.4, 0.7],
      [pick(backR, ['small-trees', 'holly-bushes', 'red-bushes'] as const), half - 1.2, fz - 1.6, 0, 0.8],
      [pick(backR, ['woodpiles', 'barrels', 'sleds', 'hand-carts'] as const), half + 2.2, 0.5, Math.PI / 2, 1.2],
      [pick(backR, ['snow-firs', 'birches', 'firs'] as const), -half - 4.2, -2.5, backR() * 6, 2.6],
      [pick(backR, ['bird-feeders', 'wells', 'doghouses', 'woodpiles'] as const), -1.5, bb.min.z - 3.0, backR() * 0.5, 1.4],
      [pick(backR, ['snow-firs', 'birches'] as const), 3.5, bb.min.z - 6.5, backR() * 6, 2.4],
    ]
    for (const [df, lx, lz, ry, r0] of dress) {
      const [u, v] = toUV(bh.u, bh.v, yaw, lx, lz)
      const o: PutOpt = df === 'snow-firs' || df === 'firs' ? { s: 0.7 + backR() * 0.3 } : {}
      if (putFree(df, u, v, yaw + ry, r0, o)) {
        if (df === 'wells') colCyl(u, v, gh(u, v), 1.05, 0.5)
        if (df === 'snow-firs' || df === 'firs' || df === 'birches') colCyl(u, v, gh(u, v), 0.3, 1.2)
      }
    }
    // a lamp at the gate
    const [lu, lv] = toUV(bh.u, bh.v, yaw, hd.door - 2.2, fz + 1.0)
    if (putFree('lamp-posts', lu, lv, yaw, 0.5)) colCyl(lu, lv, gh(lu, lv), 0.22, 2.2)
  }
  // corridor-edge lamp posts (just outside the sightline) between the houses
  for (const side of [1, -1]) {
    for (let u = 114; u <= 334; u += 15) {
      const v = side * (sightHalf(u + 0.5) + 0.8)
      if (hits(u, v, 0.6) || onLane(u, v, 0.5) || inPlaza(u, v, 2)) continue
      if (put('lamp-posts', u, v, side > 0 ? -Math.PI / 2 : Math.PI / 2, { occ: 0.6 })) colCyl(u, v, gh(u, v), 0.22, 2.2)
    }
  }

  // the avenue's parterres: mirrored low gardens at regular intervals (each ≤ 1 m)
  const PART = ['wreath', 'gifts', 'snowmen', 'bench', 'square', 'play', 'candy', 'tree'] as const
  type Part = (typeof PART)[number]
  const parterre = (kind: Part, u: number, v: number, r: () => number) => {
    const s = Math.sign(v) || 1
    const face = yawDir(0, -s) // toward the path
    const o = (du: number, dv: number): V2 => [u + du, v + s * dv]
    switch (kind) {
      case 'wreath': {
        put('wreath-beds', u, v, face, { free: true, sink: 0 })
        for (const [du, dv] of [[2.9, 2.9], [-2.9, 2.9], [2.9, -2.9], [-2.9, -2.9]]) put('snow-lanterns', ...o(du, dv), r() * 6, { free: true })
        put('red-bushes', ...o(0, 3.4), 0, { free: true })
        put('red-bushes', ...o(0, -3.3), 0, { free: true })
        break
      }
      case 'gifts': {
        put('giant-gifts', u, v, r() * 6, { s: 0.9, free: true })
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2
          put('ground-lights', u + Math.cos(t) * 3.1, v + Math.sin(t) * 3.1, 0, { free: true, sink: 0.02 })
        }
        put('gift-piles', ...o(2.6, -2.2), r() * 6, { free: true })
        break
      }
      case 'snowmen': {
        put('snowmen-small', ...o(-0.8, 0), face + 0.3, { s: 0.85, free: true })
        put('snowmen-small', ...o(0.9, 0.6), face - 0.25, { s: 0.7, free: true })
        put('snowballs', ...o(0.4, -1.4), 0, { free: true })
        put('sleds', ...o(-1.6, -1.6), face + 1.2, { free: true })
        put('red-bushes', ...o(1.9, 1.8), 0, { free: true })
        break
      }
      case 'bench': {
        put('benches', ...o(-1.2, 0), face, { free: true })
        put('benches', ...o(1.2, 0), face, { free: true })
        put('snow-lanterns', ...o(-2.6, 0.2), 0, { free: true })
        put('snow-lanterns', ...o(2.6, 0.2), 0, { free: true })
        put('red-bushes', ...o(-1.2, 1.1), 0, { free: true })
        put('red-bushes', ...o(1.2, 1.1), 2, { free: true })
        break
      }
      case 'square': {
        for (const e of [-1, 1]) {
          if (put('hedges', ...o(e * 3.1, 0), 0, { free: true, sx: 2.6, sink: 0.04 })) runCols([lastOf('hedges')], 0, 2.6, 0.32, 0.83, 1.13, 0.15)
          if (put('hedges', ...o(0, e * 3.1), -Math.PI / 2, { free: true, sx: 2.6, sink: 0.04 })) runCols([lastOf('hedges')], -Math.PI / 2, 2.6, 0.32, 0.83, 1.13, 0.15)
        }
        put(r() < 0.5 ? 'wreath-beds' : 'giant-gifts', u, v, face, { free: true, s: 0.75, sink: 0 })
        for (const [du, dv] of [[3.2, 3.2], [-3.2, 3.2], [3.2, -3.2], [-3.2, -3.2]]) put('snow-lanterns', ...o(du, dv), 0, { free: true, s: 0.8 })
        break
      }
      case 'tree': {
        put('gift-piles', u, v, r() * 6, { free: true, s: 0.9 })
        for (let i = 0; i < 5; i++) {
          const t = (i / 5) * Math.PI * 2 + 0.3
          put('small-trees', u + Math.cos(t) * 2.3, v + Math.sin(t) * 2.3, r() * 6, { free: true, s: 0.44 })
        }
        break
      }
      case 'candy': {
        for (const [du, dv, k] of [[-1.6, 0.4, 0], [1.4, -0.6, 1], [0.2, 1.9, 2], [-0.4, -1.9, 3]] as const) put('gumdrops', ...o(du, dv), k * 1.7 + r(), { free: true, s: 0.9 + r() * 0.3, sink: 0.03 })
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2 + 0.3
          put('peppermints', u + Math.cos(t) * 3.3, v + Math.sin(t) * 3.3, t, { free: true, sink: 0.01, s: 0.8 })
        }
        put('candy-canes', ...o(0, 0), face, { free: true, sink: 0.02 })
        break
      }
      case 'play': {
        const col = ['#d0343a', '#2f6fd0', '#e8b04a', '#3f9a5a']
        for (let i = 0; i < 3; i++) put('tubes', ...o(-1.4 + i * 1.5, (i % 2) * 0.9), 0, { free: true, color: col[(i + Math.floor(r() * 4)) % 4] })
        put('sleds', ...o(1.2, -1.6), face + 0.4, { free: true })
        put('snowballs', ...o(-1.8, -1.5), 0, { free: true })
        put('snowmen-small', ...o(2.4, 1.2), face, { s: 0.8, free: true })
        break
      }
    }
  }

  // set pieces in the corridor first: the snowball fight, the skating rink, the hedge maze
  // the snowball fight: two forts facing each other, kids behind them, ammunition, snowballs in mid-air
  {
    const fu = 171, fv = -21
    for (const e of [-1, 1]) {
      const u = fu + e * 6
      const yaw = yawDir(-e, 0)
      put(e < 0 ? 'fort-red' : 'fort-green', u, fv, yaw, { free: true, sink: 0.04 })
      put('snowballs', u + e * 1.6, fv - 1.2, 0, { free: true })
      put('snowballs', u + e * 1.4, fv + 1.4, 0, { free: true })
      put(e < 0 ? 'kids-red' : 'kids-green', u + e * 1.4, fv + (e > 0 ? 0.4 : -0.3), yaw, { free: true, s: 0.96 })
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 6
      const u = fu - 4.2 + t * 8.4, v = fv + (i % 2 ? 0.8 : -0.6)
      ;(items['air-snowballs'] ??= []).push({ x: -v, y: gh(u, v) + 0.5 + Math.sin(t * Math.PI) * 0.34, z: u })
    }
    occupy(fu, fv, 0, 5.5, 9)
  }
  // the skating rink: a level ice oval on the biome's dead-level floor, lanterns and benches round it
  const rink = RINK
  // (the floor is level; the highest ground under the sheet is still checked so the ice can never be buried)
  let rinkY = -Infinity
  for (let k = 0; k <= 3; k++)
    for (let i = 0; i < (k ? 8 * k : 1); i++) {
      const t = (i / (k ? 8 * k : 1)) * Math.PI * 2, rr = (rink.r * 1.06 * k) / 3
      rinkY = Math.max(rinkY, gh(rink.u + Math.cos(t) * rr, rink.v + Math.sin(t) * rr))
    }
  {
    ice.push({ x: -rink.v, z: rink.u, r: rink.r, color: '#bcdcf2', lift: 0.05, flatY: rinkY, wobble: 0.05 })
    const ru = (t: number, d: number): V2 => [rink.u + Math.cos(t) * d, rink.v + Math.sin(t) * d]
    // candy-striped boards (red and white pickets) round the ice, open to the avenue and to the plaza side (a collider
    // each: on this tight ring a chord of three would stand 0.6 m off the boards)
    for (let i = 0; i < 24; i++) {
      if (i === 0 || i === 12) continue
      const t = (i / 24) * Math.PI * 2
      if (put('pickets', ...ru(t, rink.r + 0.7), Math.PI - t, { free: true, sink: 0.04, color: i % 2 ? '#c8383c' : undefined })) runCols([lastOf('pickets')], Math.PI - t, 1, 0.06, 0.96, 1.11, 0.12)
    }
    for (const t of [-0.16, 0.16, Math.PI - 0.16, Math.PI + 0.16]) put('candy-canes', ...ru(t, rink.r + 0.75), t, { free: true, s: 1.05 })
    for (let i = 0; i < 14; i++) {
      const t = ((i + 0.5) / 14) * Math.PI * 2
      put('snow-lanterns', ...ru(t, rink.r + 1.8), t, { free: true, s: 0.8 })
    }
    for (const t of [0.75, 2.4, 3.9, 5.5]) put('benches', ...ru(t, rink.r + 3.1), yawTo(...ru(t, 9), rink.u, rink.v), { free: true })
    // a skate-hire corner: crates and a barrel by the plaza-side gap, a sled and a gift pile by the avenue gap
    put('crates', ...ru(0.42, rink.r + 2.6), 0.3, { free: true })
    put('crates', ...ru(0.58, rink.r + 2.9), 1.1, { free: true, s: 0.8 })
    put('barrels', ...ru(-0.42, rink.r + 2.7), 0, { free: true })
    put('sleds', ...ru(Math.PI + 0.45, rink.r + 2.5), 1.2, { free: true })
    put('gift-piles', ...ru(Math.PI - 0.5, rink.r + 2.6), 0.6, { free: true, s: 0.8 })
    // a trodden ring round it, a path in from the avenue and through both gaps, candy beds in the corners
    const ring: V2[] = []
    for (let i = 0; i <= 40; i++) ring.push(ru((i / 40) * Math.PI * 2, rink.r + 4.0))
    lane(ring, 1.4, '#e2d6bd', 0.09, false)
    lane([[rink.u - rink.r - 4.0, 2.6], [rink.u - rink.r - 4.0, rink.v]], 1.6, '#e2d6bd', 0.09, false)
    lane([[rink.u - rink.r - 4.0, rink.v], [rink.u - rink.r - 0.2, rink.v]], 1.3, '#e2d6bd', 0.09, false)
    lane([[rink.u + rink.r + 0.2, rink.v], [rink.u + rink.r + 4.0, rink.v]], 1.3, '#e2d6bd', 0.09, false)
    for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cu = rink.u + du * 9.6, cv = rink.v + dv * 9.6
      put('gumdrops', cu, cv, R() * 6, { free: true })
      put('red-bushes', cu + du * 1.3, cv - dv * 0.4, R() * 6, { free: true })
      put('red-bushes', cu - du * 0.4, cv + dv * 1.3, R() * 6, { free: true, s: 0.85 })
      put('candy-canes', cu + du * 1.1, cv + dv * 1.1, Math.atan2(dv, du), { free: true })
      put('snow-lanterns', cu - du * 1.2, cv - dv * 1.2, R() * 6, { free: true, s: 0.75 })
    }
    occupyCircle(rink.u, rink.v, rink.r + 4.2)
  }
  // the hedge maze: a little labyrinth of low hedges with giant presents at its heart
  {
    const mu = 262, mv = -24
    const walls: [number, number, number, number][] = [
      [-6, -6, 6, -6], [-6, 6, -1.4, 6], [1.4, 6, 6, 6], [-6, -6, -6, 6], [6, -6, 6, 6],
      [-3.6, -3.6, 3.6, -3.6], [-3.6, -3.6, -3.6, 1.2], [3.6, -1.2, 3.6, 3.6], [-1.4, 3.6, 3.6, 3.6], [-3.6, 3.6, -3.6, 3.6],
      [-1.2, -1.2, 1.2, -1.2], [-1.2, -1.2, -1.2, 1.4],
    ]
    for (const [a0, b0, a1, b1] of walls) {
      const len = Math.hypot(a1 - a0, b1 - b0)
      const n = Math.max(1, Math.round(len / 2))
      const yaw = a0 === a1 ? 0 : -Math.PI / 2
      const wall: RunPt[] = []
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const du = a0 + (a1 - a0) * t, dv = b0 + (b1 - b0) * t
        // (a gap where a lane crosses: the garden path of the cottage beside it runs across the walls along u)
        const gap = b0 === b1 && onLane(mu + du, mv + dv)
        wall.push(!gap && put('hedges', mu + du, mv + dv, yaw, { free: true, sx: len / n / 2 + 0.05, sink: 0.04 }) ? lastOf('hedges') : null)
      }
      runCols(wall, yaw, len / n / 2 + 0.05, 0.32, 0.83, 1.13, 0.15)
    }
    put('giant-gifts', mu + 1.2, mv + 1.1, 0.5, { free: true, s: 0.55 })
    for (const [du, dv] of [[-7, 7], [7, 7], [-7, -7], [7, -7]]) put('snow-lanterns', mu + du, mv + dv, 0, { free: true })
    occupy(mu, mv, 0, 7.8, 7.8)
  }

  // the Advent wreath by the chapel lane, and the gingerbread village (a miniature street of iced houses) beside it
  {
    const au = 189.2, av = 25.8
    put('advent-wreaths', au, av, 0.3, { occ: 2.6, sink: 0.04 })
    for (const t of [0.5, 2.1, 3.7, 5.3]) {
      const u = au + Math.cos(t) * 4.1, v = av + Math.sin(t) * 4.1
      put(t > 3 && t < 4 ? 'benches' : 'snow-lanterns', u, v, yawTo(u, v, au, av), { free: true, s: t > 3 && t < 4 ? 1 : 0.85 })
    }
    put('benches', au + 4.3, av + 1.2, yawTo(au + 4.3, av + 1.2, au, av), { free: true })
    occupyCircle(au, av, 5.0)
    const gr0 = rng(77)
    const gu = 188.5, gv = 13.8
    for (let i = 0; i < 6; i++) {
      const u = gu - 4.5 + (i % 3) * 4.3 + (gr0() - 0.5) * 0.6, v = gv + (i < 3 ? -1.6 : 1.6)
      put('gingerbread', u, v, i < 3 ? yawDir(0, 1) : yawDir(0, -1), { free: true, s: 0.95 + gr0() * 0.2, sink: 0.02 })
      put('gumdrops', u + 1.6, v + (i < 3 ? -1.0 : 1.0), gr0() * 6, { free: true, s: 0.6 })
    }
    lane([[gu - 7, gv], [gu + 7, gv]], 1.6, '#ecdcc6', 0.09, false)
    for (let i = 0; i < 6; i++) put('peppermints', gu - 6 + i * 2.4, gv, i, { free: true, s: 0.55, sink: 0.01 })
    for (const du of [-7.6, 7.6]) put('candy-canes', gu + du, gv + 1.2, du > 0 ? Math.PI : 0, { free: true })
    occupy(gu, gv, 0, 4.2, 8.4)
    // a bench, a snowman and a sled along the corridor's edge in the left view; snowballs and a sled in the right's
    put('benches', 193.6, -33.4, yawDir(0, 1), { free: true })
    put('snow-lanterns', 195.4, -33.3, 0, { free: true })
    put('snowmen-small', 186.2, -33.6, yawDir(1, 1), { free: true, s: 0.85 })
    put('gift-piles', 184.6, -32.9, 0.6, { free: true })
    put('snowmen-small', 186.6, 33.2, yawDir(0.4, -1), { free: true, s: 0.85 })
    put('snowballs', 185.0, 31.9, 0.3, { free: true })
    put('sleds', 188.4, 34.4, 1.2, { free: true })
    put('red-bushes', 184.2, 35.0, 0, { free: true })
    put('gift-piles', 189.6, 32.2, 2.0, { free: true })
  }

  // the avenue's garden rooms: hedge-bordered beds either side of the way (a formal Christmas garden, all under 1 m),
  // each with a paved cross of paths, a centrepiece, lanterns in its corners and something in each quarter
  {
    const KINDS: Part[] = ['wreath', 'gifts', 'candy', 'snowmen', 'bench', 'play', 'tree']
    const gr = rng(2024)
    const blocked = (u0: number, u1: number, a: number, b: number) => {
      for (let i = 0; i <= 4; i++)
        for (let j = 0; j <= 3; j++) {
          const u = u0 + ((u1 - u0) * i) / 4, v = a + ((b - a) * j) / 3
          if (hits(u, v, 0.5) || onLane(u, v, 0.6) || inPlaza(u, v, 4)) return true
        }
      return false
    }
    /** low hedges from a to b (sector points) with gaps (fractions along it, gap width in m) */
    const hedgeLine = (a: V2, b: V2, gaps: [number, number][]) => {
      const du = b[0] - a[0], dv = b[1] - a[1], len = Math.hypot(du, dv)
      const yaw = Math.abs(du) > Math.abs(dv) ? -Math.PI / 2 : 0
      const cuts: [number, number][] = []
      let t0 = 0
      for (const [f, w] of gaps) {
        cuts.push([t0, f * len - w / 2])
        t0 = f * len + w / 2
      }
      cuts.push([t0, len])
      for (const [c0, c1] of cuts) {
        const n = Math.max(1, Math.ceil((c1 - c0) / 3.4))
        const piece = (c1 - c0) / n
        if (piece < 0.6) continue
        const stretch: RunPt[] = []
        for (let i = 0; i < n; i++) {
          const t = (c0 + piece * (i + 0.5)) / len
          stretch.push(put('hedges', a[0] + du * t, a[1] + dv * t, yaw, { free: true, sx: piece / 2.1, sink: 0.04 }) ? lastOf('hedges') : null)
        }
        runCols(stretch, yaw, piece / 2.1, 0.32, 0.83, 1.13, 0.15)
      }
    }
    const BED: [Fam, number][] = [['red-bushes', 1], ['holly-bushes', 0.9], ['gift-piles', 0.85], ['gumdrops', 1.0], ['snowballs', 1], ['wreath-beds', 0.5], ['red-bushes', 1.1]]
    /** whether the railway's 4.5 m keep reaches into a room: the line runs through it, and it is taken up whole */
    const onLine = (u0: number, u1: number, a: number, b: number) => {
      for (let i = 0; i <= 8; i++)
        for (let j = 0; j <= 8; j++) {
          const u = u0 + ((u1 - u0) * i) / 8, v = a + ((b - a) * j) / 8
          trackCoords(-v, u, tc)
          if (Math.abs(tc.d) < 4.5) return true
        }
      return false
    }
    for (const side of [1, -1] as const) {
      for (let k = 0; k < 12; k++) {
        for (let col = 0; col < 2; col++) {
          const a = col ? 22.6 : 9.2
          for (const shift of [0, 2, -2, 4, -4]) {
            const u0 = 114 + k * 15 + shift, u1 = u0 + 12.5
            let b = col ? Math.min(34, sightHalf(u0) - 1.2) : 20.2
            while (b - a >= 8 && blocked(u0, u1, side * a, side * b)) b -= 1
            if (b - a < 8 || blocked(u0, u1, side * a, side * b)) continue
            const uc = (u0 + u1) / 2, vc = (a + b) / 2
            const m = mark()
            hedgeLine([u0, side * a], [u1, side * a], [[0.5, 2.4]])
            hedgeLine([u0, side * b], [u1, side * b], [[0.5, 2.0]])
            hedgeLine([u0, side * (a + 0.7)], [u0, side * (b - 0.7)], [[0.5, 2.0]])
            hedgeLine([u1, side * (a + 0.7)], [u1, side * (b - 0.7)], [[0.5, 2.0]])
            lane([[u0 + 0.6, side * vc], [u1 - 0.6, side * vc]], 1.3, '#e2d6bd', 0.09, false)
            lane([[uc, side * (a + 0.4)], [uc, side * (b - 0.4)]], 1.3, '#e2d6bd', 0.09, false)
            parterre(KINDS[(k * 2 + col * 3 + (side > 0 ? 0 : 3)) % KINDS.length], uc, side * vc, gr)
            for (const [du, dv] of [[1.0, 1.0], [-1.0, 1.0], [1.0, -1.0], [-1.0, -1.0]]) {
              put('snow-lanterns', du > 0 ? u0 + 1.0 : u1 - 1.0, side * (dv > 0 ? a + 1.0 : b - 1.0), gr() * 6, { free: true, s: 0.8 })
              const [bf, bs] = BED[Math.floor(gr() * BED.length)]
              put(bf, uc + du * (u1 - u0) * 0.3, side * (vc + dv * (b - a) * 0.3), gr() * 6, { free: true, s: bs, sink: 0.03 })
            }
            occupy(uc, side * vc, 0, (b - a) / 2 + 0.4, (u1 - u0) / 2 + 0.4)
            if (onLine(u0, u1, side * a, side * b)) dropSince(m)
            break
          }
        }
      }
    }
  }

  // =========================================================================================================
  // THE CHAPEL'S YARD, THE POND, THE INN'S YARD

  // chapel: lych gate on its lane, carollers with their lantern stand, little trees round it
  put('garden-arches', 197.8, 37.6, Math.PI / 2, { occ: 1.2 })
  put('carollers', 194.5, 41.2, yawTo(194.5, 41.2, 199.5, 45.5), { occ: 1.3 })
  put('carol-stands', 193.2, 43.8, yawTo(193.2, 43.8, 199, 46), { occ: 0.6 })
  for (const [u, v] of [[205, 40.5], [221, 40.6], [227, 45], [228, 51]] as V2[]) put('small-trees', u, v, R() * 6, { s: 0.9, occ: 0.9 })
  for (const [u, v] of [[203, 54.5], [215, 54.8], [230, 47.5]] as V2[]) putFree('snow-firs', u, v, R() * 6, 2.4, { s: 0.65 })
  // holly and a lantern along the chapel's outer wall
  for (const [u, v, f] of [[209.5, 54.4, 'holly-bushes'], [214.2, 54.6, 'snow-lanterns'], [218.6, 54.3, 'holly-bushes'], [222.4, 54.0, 'red-bushes']] as [number, number, Fam][]) put(f, u, v, u, { occ: 0.5 })
  // round the duck pond (laid out with the landmarks): benches on the near banks, birches on the far one
  for (const t of [-0.9, -2.0, 2.9, 3.6]) {
    const u = P0.u + Math.cos(t) * (POND_R + 3.2), v = P0.v + Math.sin(t) * (POND_R + 3.2)
    put('benches', u, v, yawTo(u, v, P0.u, P0.v), { occ: 1.0 })
  }
  for (const t of [0.55, 0.95, 1.35, 1.75, 2.35, 2.75]) putFree('birches', P0.u + Math.cos(t) * (POND_R + 5.5), P0.v + Math.sin(t) * (POND_R + 5.5), R() * 6, 1.2, { s: 0.8 + R() * 0.25 })
  // reeds of holly and red dogwood along the far bank, a snowman on the near one, a child with a sled out on the ice
  for (const [t, f] of [[0.75, 'red-bushes'], [1.15, 'holly-bushes'], [1.55, 'red-bushes'], [2.05, 'holly-bushes'], [2.55, 'red-bushes']] as [number, Fam][])
    put(f, P0.u + Math.cos(t) * (POND_R + 2.4), P0.v + Math.sin(t) * (POND_R + 2.4), R() * 6, { occ: 0.6 })
  put('snowmen-small', P0.u - POND_R - 2.6, P0.v + 4.2, yawTo(P0.u - POND_R - 2.6, P0.v + 4.2, P0.u, P0.v), { occ: 0.6 })
  put('kids', P0.u - 2.5, P0.v + 3.6, 2.2, { free: true, y: pondY })
  put('sleds', P0.u - 1.2, P0.v + 4.6, 2.0, { free: true, y: pondY + 0.01 })
  // the inn's yard: barrels, a woodpile, a cart, a snowman by the door
  {
    const u0 = SITE.inn.u, v0 = SITE.inn.v
    put('snowmen-big', u0 - 7.6, v0 + 8.2, yawDir(0, 1) + 0.3, { occ: 0.8 })
    put('barrels', u0 + 7.6, v0 + 3.5, 0, { occ: 0.5 })
    put('barrels', u0 + 8.3, v0 + 2.6, 1, { occ: 0.5 })
    put('crates', u0 + 8.0, v0 + 1.2, 0.3, { occ: 0.5 })
    put('woodpiles', u0 + 8.6, v0 - 2.5, Math.PI / 2, { occ: 1.0 })
    put('hand-carts', u0 - 8.6, v0 + 1.0, 0.4, { occ: 1.2 })
    put('wells', u0 - 9.5, v0 - 5.5, 0.3, { occ: 1.5 })
    colCyl(u0 - 9.5, v0 - 5.5, gh(u0 - 9.5, v0 - 5.5), 1.05, 0.5)
    put('small-trees', u0 - 7.5, v0 + 5.0, 1, { occ: 0.9 })
    put('small-trees', u0 + 7.4, v0 + 5.6, 2, { occ: 0.9 })
  }
  // the Christmas tree lot down the lane from the inn: cut firs leaning on a rail and standing in rows, a cart,
  // sleds to drag them home, crates of stands and a snowman keeping shop
  {
    for (const u of [192.2, 195.4, 198.6, 201.8]) put('split-rails', u, -44.8, -Math.PI / 2, { occ: 0.3 })
    for (let i = 0; i < 7; i++) put('farm-firs', 192 + i * 1.7, -43.9, R() * 6.28, { s: 0.4 + R() * 0.06, rz: -0.12, occ: 0.6 })
    for (const [u, sc] of [[193.0, 0.36], [196.2, 0.41], [199.4, 0.38]] as V2[]) put('farm-firs', u, -40.6, R() * 6.28, { s: sc, occ: 0.6 })
    // one collider down each row of the lot
    colBox(197.1, -43.9, 0, gh(197.1, -43.9), 0, 0.8, 0, 0.55, 0.8, 5.8)
    colBox(196.2, -40.6, 0, gh(196.2, -40.6), 0, 0.8, 0, 0.55, 0.8, 3.8)
    put('hand-carts', 191.2, -40.2, 0.35, { occ: 0.9 })
    put('sleds', 194.6, -38.2, -0.25, { occ: 0.5 })
    put('sleds', 197.7, -37.9, 0.2, { occ: 0.5 })
    put('crates', 201.9, -39.4, 0.2, { occ: 0.5 })
    put('crates', 202.5, -40.5, 0.9, { s: 0.8, occ: 0.4 })
    put('gift-piles', 201.4, -41.8, 1.4, { s: 0.7, occ: 0.6 })
    for (const [u, v] of [[190.0, -37.8], [196.0, -37.2], [203.2, -37.5]] as V2[]) put('snow-lanterns', u, v, R() * 6, { occ: 0.4 })
    put('snowmen-small', 203.4, -43.4, yawTo(203.4, -43.4, 190, -38), { occ: 0.6 })
    occupy(196.6, -41.2, 0, 4.2, 7.2)
  }

  // =========================================================================================================
  // ROUND THE SPAWN PLAZA (front half inside the sightline stays low)

  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2
    const r0 = 44.2
    const u = PLAZA.u + Math.cos(t) * r0, v = Math.sin(t) * r0
    if (Math.abs(v) < 6 && u < PLAZA.u) continue // the avenue meets the gate here
    if (u < 336) {
      // low: hedge arcs with lanterns (a collider each: a chord of three would stand 0.85 m off the arc)
      if (i % 4 === 2) put('snow-lanterns', u, v, 0, { free: true })
      else if (!onLane(u, v, 0.8) && put('hedges', u, v, Math.PI - t, { free: true, sx: 2.7, sink: 0.04 })) runCols([lastOf('hedges')], Math.PI - t, 2.7, 0.32, 0.83, 1.13, 0.15)
    } else if (i % 2 === 0) {
      const lu = PLAZA.u + Math.cos(t) * 45, lv = Math.sin(t) * 45
      if (!hits(lu, lv, 0.6) && put('lamp-posts', lu, lv, yawTo(lu, lv, PLAZA.u, 0), { occ: 0.6 })) colCyl(lu, lv, gh(lu, lv), 0.22, 2.2)
    } else putFree('small-trees', PLAZA.u + Math.cos(t) * 46, Math.sin(t) * 46, R() * 6, 1.0)
  }
  // a festive border just outside the plaza fence: lanterns, little presents, candy and red dogwood in turn
  {
    const BORDER: [Fam, number][] = [['snow-lanterns', 0.8], ['red-bushes', 0.9], ['gift-piles', 0.6], ['candy-canes', 1], ['gumdrops', 0.9], ['peppermints', 1]]
    for (let i = 0; i < 60; i++) {
      const t = ((i + 0.5) / 60) * Math.PI * 2
      const u = PLAZA.u + Math.cos(t) * 38.3, v = Math.sin(t) * 38.3
      if (Math.abs(v) < 6.5 || inPlaza(u, v, 0.5) || onLane(u, v, 0.9) || hits(u, v, 0.4)) continue
      const [f, sc] = BORDER[i % BORDER.length]
      put(f, u, v, Math.PI - t, { free: true, s: sc })
    }
  }
  // the shops' square: benches, a well, lamps with lantern strings, presents
  {
    put('wells', 324.5, 53.5, 0.2, { occ: 1.6 })
    colCyl(324.5, 53.5, gh(324.5, 53.5), 1.05, 0.5)
    const lamps: V2[] = []
    for (const th of [72, 81, 90, 99, 108]) {
      const u = PLAZA.u + Math.cos(th * DEG) * 57.5, v = Math.sin(th * DEG) * 57.5
      if (put('lamp-posts', u, v, yawTo(u, v, PLAZA.u, 0), { occ: 0.6 })) {
        colCyl(u, v, gh(u, v), 0.22, 2.2)
        lamps.push([u, v])
      }
    }
    for (let i = 0; i < lamps.length - 1; i++) festoon(lamps[i], lamps[i + 1], 4.35)
    put('benches', 316, 50.6, yawTo(316, 50.6, 316, 60), { occ: 1.0 })
    put('benches', 331, 50.4, yawTo(331, 50.4, 331, 60), { occ: 1.0 })
    put('gift-piles', 336, 54, 1, { occ: 0.8 })
    put('small-trees', 311.5, 59.2, 0.5, { occ: 0.9 })
    put('small-trees', 334.5, 59.6, 1.5, { occ: 0.9 })
    put('snowmen-mid', 342.5, 52, yawTo(342.5, 52, 324, 30), { occ: 0.8 })
  }
  // the market's extras
  {
    const M = SITE.market
    put('gift-piles', M.u + 2.4, M.v + 2.2, 0, { free: true })
    put('gift-piles', M.u - 2.6, M.v + 1.8, 2, { free: true })
    put('barrels', M.u + 11.5, M.v + 8.0, 0, { occ: 0.5 })
    put('crates', M.u + 12.4, M.v + 6.8, 0.6, { occ: 0.5 })
    put('hand-carts', M.u - 12.5, M.v + 7.0, 1.2, { occ: 1.2 })
    put('benches', M.u - 4.5, M.v + 12.5, yawTo(M.u - 4.5, M.v + 12.5, M.u, M.v), { occ: 1.0 })
    put('benches', M.u + 4.5, M.v + 12.5, yawTo(M.u + 4.5, M.v + 12.5, M.u, M.v), { occ: 1.0 })
    for (const du of [-2.5, 2.5]) put('snow-lanterns', M.u + du, M.v + 11, 0, { free: true })
  }

  // =========================================================================================================
  // BEHIND THE PLAZA: the arch lane, the green, the back village

  // lamp posts down the arch lane, with lantern strings across it
  for (const u of [376, 386]) {
    const pair: V2[] = []
    for (const side of [1, -1]) {
      const v = side * 3.2
      if (put('lamp-posts', u, v, side > 0 ? -Math.PI / 2 : Math.PI / 2, { occ: 0.5 })) {
        colCyl(u, v, gh(u, v), 0.22, 2.2)
        pair.push([u, v])
      }
    }
    if (pair.length === 2) festoon(pair[0], pair[1], 4.35)
  }
  // the green: benches facing in, lamp posts with lantern strings round it, the snowman family, presents under the tree
  {
    const G = SITE.green
    const lamps: V2[] = []
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2 + Math.PI / 12
      const u = G.u + Math.cos(t) * 20.2, v = G.v + Math.sin(t) * 20.2
      if (onLane(u, v, 0.6)) continue
      if (putFree('lamp-posts', u, v, yawTo(u, v, G.u, G.v), 0.6)) {
        colCyl(u, v, gh(u, v), 0.22, 2.2)
        lamps.push([u, v])
      }
    }
    for (let i = 0; i < lamps.length; i++) {
      const a = lamps[i], b = lamps[(i + 1) % lamps.length]
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 11.5) festoon(a, b, 4.35)
    }
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2
      const u = G.u + Math.cos(t) * 14.6, v = G.v + Math.sin(t) * 14.6
      putFree('benches', u, v, yawTo(u, v, G.u, G.v), 0.9)
    }
    put('snowmen-big', G.u + 1.5, G.v + 9.2, yawTo(G.u + 1.5, G.v + 9.2, G.u - 6, 0), { occ: 0.7 })
    put('snowmen-mid', G.u - 0.2, G.v + 10.1, yawTo(G.u, G.v + 10, G.u - 6, 0), { occ: 0.6 })
    put('snowmen-small', G.u + 0.9, G.v + 7.6, yawTo(G.u, G.v + 7.6, G.u - 6, 0), { occ: 0.4 })
    put('snowmen-small', G.u - 1.4, G.v + 8.0, yawTo(G.u, G.v + 8, G.u - 6, 0), { occ: 0.4, s: 0.8 })
    for (let i = 0; i < 5; i++) {
      const t = i * 1.25 + 0.3
      put('gift-piles', treeU + Math.cos(t) * 4.6, Math.sin(t) * 4.6, t * 2, { free: true, s: 0.9 + (i % 2) * 0.2 })
    }
    put('kids', G.u - 4, G.v - 8.5, yawTo(G.u - 4, -8.5, carU, 0), { occ: 0.9 })
    put('carol-stands', G.u + 6.5, G.v - 9.6, 2.4, { occ: 0.6 })
    put('carollers', G.u + 8.2, G.v - 8.0, yawTo(G.u + 8.2, -8, G.u, 0), { occ: 1.2 })
  }
  // the workshop yard: presents, carts, crates, sleds and the sign
  {
    const u0 = SITE.workshop.u, v0 = SITE.workshop.v
    signs.push({ text: 'Toy Workshop', font: 'display', size: 0.6, color: '#f6e7b8', outline: [0.03, '#16301f'], ...signAt(u0, v0, wsYaw, wsY, -0.6, 3.1, 4.9), maxWidth: 6.2 })
    const yard: [Fam, number, number, number][] = [
      ['crates', -4, 7.5, 0.2], ['crates', -4.8, 8.6, 0.9], ['crates', -3.4, 8.9, 0.4], ['hand-carts', 2.5, 9.5, 1.2], ['gift-piles', 0.8, 7.8, 0],
      ['gift-piles', 5.6, 7.2, 2], ['sleds', 8.0, 9.0, 0.8], ['sleds', 8.9, 8.4, 1.0], ['barrels', -6.5, 6.8, 0], ['barrels', -7.2, 7.6, 0],
      ['woodpiles', -9.0, 2.0, Math.PI / 2], ['snowmen-small', 6.0, 11.0, 2.8], ['bird-feeders', -8.5, 10.5, 0.4],
    ]
    for (const [f, lx, lz, ry] of yard) {
      const [u, v] = toUV(u0, v0, wsYaw, lx, lz)
      putFree(f, u, v, wsYaw + ry, 0.6)
    }
  }
  // Santa's barn: its sign, a hay rack and bales by the doors, a doghouse with the dog
  {
    const u0 = SITE.barn.u, v0 = SITE.barn.v
    signs.push({ text: "Santa's Barn", font: 'display', size: 0.5, color: '#f6e7b8', ...signAt(u0, v0, barnYaw, barnY, 0, 5.55, 10.48), maxWidth: 4.2 })
    const yard: [Fam, number, number, number][] = [
      ['hay-bales', 9.2, 9.0, 0.3], ['hay-bales', 9.4, 7.4, 1.4], ['hay-bales', 9.3, 8.2, 0.6], ['hay-racks', -9.4, 6.0, Math.PI / 2],
      ['barrels', -8.6, 9.6, 0], ['woodpiles', -8.6, -4, Math.PI / 2], ['doghouses', 9.6, -3.5, -Math.PI / 2], ['snow-firs', 10, -11, 0], ['snow-firs', -11, -9, 1],
    ]
    for (const [f, lx, lz, ry] of yard) {
      const [u, v] = toUV(u0, v0, barnYaw, lx, lz)
      putFree(f, u, v, barnYaw + ry, f === 'snow-firs' ? 2.4 : 0.8, f === 'snow-firs' ? { s: 0.8 } : {})
      if (f === 'doghouses') colBox(u, v, barnYaw + ry, gh(u, v), 0, 0.75, 0, 0.6, 0.75, 0.7)
    }
  }
  // the reindeer paddock: a split-rail ring with a gate toward the barn, reindeer, hay racks
  {
    const Pd = SITE.paddock, rr = 13
    const gate = Math.atan2(SITE.barn.v - Pd.v, SITE.barn.u - Pd.u)
    const n = 27, step = (Math.PI * 2) / n
    // the rails, starting just past the gate; every three rails share one chord collider
    const i0 = Math.round(gate / step) + 1
    let run: number[] = []
    const chord = () => {
      if (!run.length) return
      const a = run[0] * step - step / 2, b = run[run.length - 1] * step + step / 2
      const mid = (a + b) / 2, h = (b - a) / 2, sag = rr * (1 - Math.cos(h))
      const u = Pd.u + Math.cos(mid) * (rr - sag / 2), v = Pd.v + Math.sin(mid) * (rr - sag / 2)
      colBox(u, v, Math.PI - mid, gh(u, v) - 0.2, 0, 0.8, 0, rr * Math.sin(h), 0.8, 0.14 + sag / 2)
      run = []
    }
    for (let k = 0; k < n; k++) {
      const i = i0 + k
      const phi = i * step
      let d = phi - gate
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      const u = Pd.u + Math.cos(phi) * rr, v = Pd.v + Math.sin(phi) * rr
      // the gate toward the barn, and a gap where the lane from the green comes in
      if (Math.abs(d) < 0.12 || onLane(u, v, 0.6)) {
        chord()
        continue
      }
      const yaw = Math.PI - phi
      put('split-rails', u, v, yaw, { free: true, sink: 0.02 })
      run.push(i)
      if (run.length === 3) chord()
      if (i % 5 === 1) robins.push({ x: -v, y: gh(u, v) + 1.0, z: u, ry: yaw + Math.PI / 2, phase: i * 0.7 })
    }
    chord()
    occupyCircle(Pd.u, Pd.v, rr + 1)
    put('hay-racks', Pd.u + 2.5, Pd.v - 3.5, 0.6, { free: true })
    colBox(Pd.u + 2.5, Pd.v - 3.5, 0.6, gh(Pd.u + 2.5, Pd.v - 3.5), 0, 0.8, 0, 1.3, 0.8, 0.5)
    put('hay-racks', Pd.u - 4.5, Pd.v + 4.0, 2.2, { free: true })
    colBox(Pd.u - 4.5, Pd.v + 4.0, 2.2, gh(Pd.u - 4.5, Pd.v + 4), 0, 0.8, 0, 1.3, 0.8, 0.5)
    put('hay-bales', Pd.u + 6.0, Pd.v + 5.5, 0.4, { free: true })
    put('barrels', Pd.u - 7.0, Pd.v - 3.0, 0, { free: true })
    const rd = rng(77)
    const spots: V2[] = [[-2, -7], [4, 3], [-6, 0.5], [1.5, 7.5], [6.8, -3.5], [-3, 4.5], [8, 3]]
    spots.forEach(([du, dv], i) => {
      const u = Pd.u + du, v = Pd.v + dv
      reindeer.push({ x: -v, y: gh(u, v) - 0.04, z: u, ry: rd() * Math.PI * 2, red: i === 3, phase: rd() * 10 })
    })
    // a sleigh and reindeer up on the backdrop's sleigh track
    const [su, sv] = SLEIGH_TRACK[6]
    const [nu, nv] = SLEIGH_TRACK[5]
    const ty = yawTo(su, sv, nu, nv)
    for (const [lx, lz] of [[-0.6, 4.4], [0.6, 4.4], [-0.6, 6.6], [0.6, 6.6]]) {
      const [u, v] = toUV(su, sv, ty, lx, lz)
      reindeer.push({ x: -v, y: gh(u, v) - 0.04, z: u, ry: ty, red: lz > 6 && lx < 0, phase: lx + lz })
    }
    const sb = (() => {
      const a = new Asm()
      L.sleigh(a)
      return a.build()
    })()
    pieces.push({ group: 'track-sleigh', built: sb, x: -sv, y: gh(su, sv) - 0.05, z: su, yaw: ty, s: 1 })
  }
  // room for the wandering reindeer
  occupy(396, 26, 0, 7.5, 10.5)
  // the Hot Springs signpost: its lettering, warm steam vents round it
  signs.push({ text: 'Hot Springs', font: 'display', size: 0.34, color: '#4a2f1d', ...signAt(SITE.bathhouse.u, SITE.bathhouse.v, Math.PI, ssY, 0.9, 2.3, 0.09), maxWidth: 2.1 })
  for (const [du, dv, k] of [[-10, -5, 1], [9, 6, 0.8], [15, -6, 1.1], [3, -12, 0.9], [-4, 8, 0.7]] as const) {
    const u = SITE.bathhouse.u + du, v = SITE.bathhouse.v + dv
    if (putFree('steam-vents', u, v, du, 1.2 * k, { s: k })) steam.push([-v, gh(u, v) + 0.2, u])
  }

  // the cat on a windowsill and the dog by its doghouse
  {
    const hA = rowHouses.find((h) => h.f === 'cottage-a' && h.side > 0)
    if (hA) {
      const [x, z] = toWorld(hA.u, hA.v, hA.yaw, -2.25, 3.33)
      cats.push({ x, y: hA.y + 1.14, z, ry: hA.yaw + 0.3 })
    }
    const hC = rowHouses.find((h) => h.f === 'cottage-c' && h.side < 0)
    if (hC) {
      const [x, z] = toWorld(hC.u, hC.v, hC.yaw, -2.1, 3.73)
      cats.push({ x, y: hC.y + 1.14, z, ry: hC.yaw - 0.4 })
    }
  }
  let dog: Critters['dog'] = { x: 0, y: -100, z: 0, ry: 0 }
  {
    const dh = (items.doghouses ?? [])[0]
    if (dh) {
      const ry = dh.ry ?? 0
      dog = { x: dh.x + Math.sin(ry) * 1.6 + Math.cos(ry) * 0.6, y: groundHeight(dh.x + Math.sin(ry) * 1.6, dh.z + Math.cos(ry) * 1.6) - 0.03, z: dh.z + Math.cos(ry) * 1.6 - Math.sin(ry) * 0.6, ry: ry + 0.5 }
    }
  }

  // =========================================================================================================
  // THE SLEDDING HILL: three toboggan runs, the run-out with tubes and sleds, a hay-bale wall, spectators

  {
    const runPts = (t0: number, amp: number, ph: number): V2[] => {
      const out: V2[] = []
      for (let s = 0; s <= 80; s += 4) out.push(hillUV(s, t0 + Math.sin(s / 13 + ph) * amp * Math.min(1, s / 20)))
      return out
    }
    const R3 = [runPts(-8, 2.2, 0.3), runPts(0, 1.6, 2.0), runPts(8, 2.4, 4.1)]
    for (const pts of R3) {
      lane(pts, 2.8, '#e3edf7', 0.1, true, '#cbd9e8')
      runs.push(pts.map(([u, v]) => [-v, gh(u, v), u] as V3))
    }
    // lanterns along the runs' edges
    for (let s = 6; s <= 70; s += 8)
      for (const t of [-12.5, 12.5]) {
        const [u, v] = hillUV(s, t)
        putFree('snow-lanterns', u, v, 0, 0.5)
      }
    // the run-out: a crescent of hay bales, tubes and sleds, benches for the spectators
    for (let i = 0; i < 11; i++) {
      const t = -14 + i * 2.8
      const [u, v] = hillUV(90 + Math.abs(t) * 0.12, t)
      putFree('hay-bales', u, v, runYaw + Math.PI / 2, 0.7)
    }
    const col = ['#d0343a', '#2f6fd0', '#e8b04a', '#3f9a5a']
    for (let i = 0; i < 7; i++) {
      const [u, v] = hillUV(80 + (i % 3) * 1.6, -9 + i * 3)
      putFree('tubes', u, v, i, 0.7, { color: col[i % 4] })
    }
    for (let i = 0; i < 4; i++) {
      const [u, v] = hillUV(84, -5 + i * 3.2)
      putFree('sleds', u, v, runYaw + 0.3 * i, 0.5)
    }
    for (const [s, t] of [[64, -16], [74, -17], [64, 16], [74, 17]]) {
      const [u, v] = hillUV(s, t)
      putFree('benches', u, v, yawTo(u, v, ...hillUV(s, 0)), 1.0)
    }
    for (const [s, t] of [[70, -21], [58, 19]]) {
      const [u, v] = hillUV(s, t)
      putFree(pick(R, ['snowmen-big', 'snowmen-mid'] as const), u, v, yawTo(u, v, ...hillUV(s, 0)), 0.8)
    }
    // a cocoa stall by the run-out
    {
      const [u, v] = hillUV(76, -22)
      const yaw = yawTo(u, v, ...hillUV(76, 0))
      const y = levelY(u, v, yaw, -1.8, 1.8, -1.3, 1.3)
      pieces.push({ group: 'cocoa-stall', built: stall(1), x: -v, y, z: u, yaw, s: 1 })
      colBox(u, v, yaw, y, 0, 1.2, -0.1, 1.75, 1.2, 1.25)
      occupy(u, v, yaw, 2.4, 1.9)
    }
    // sleds parked at the top
    for (let i = 0; i < 3; i++) {
      const [u, v] = hillUV(2, -4.5 - i * 1.0)
      putFree('sleds', u, v, runYaw + 0.2, 0.4)
    }
    // the summit: benches looking out over the village, a pennant, a snowman, lanterns
    for (const [s0, t0, f] of [[-13, 4.5, 'benches'], [-13, -4.5, 'benches'], [-16, 0, 'pennants'], [-15, 8.5, 'snowmen-mid'], [-11, 9.5, 'snow-lanterns'], [-11, -9.5, 'snow-lanterns'], [-18, -6, 'sleds']] as [number, number, Fam][]) {
      const [u, v] = hillUV(s0, t0)
      if (!onLane(u, v, 0.6)) put(f, u, v, f === 'benches' ? runYaw : runYaw + t0, { free: true })
    }
    // slalom pennants between the runs
    for (let s = 12; s <= 72; s += 10)
      for (const t of [-4.2, 4.2]) {
        const [u, v] = hillUV(s + (t > 0 ? 5 : 0), t + Math.sin(s * 0.3) * 0.6)
        if (!onLane(u, v, 0.4)) put('pennants', u, v, runYaw + Math.PI / 2, { free: true })
      }
    // keep the slope itself clear of trees
    for (let s = -6; s <= 84; s += 6) occupyCircle(...hillUV(s, 0), 14)
    // groves of snowy firs and birches down both flanks
    const hr = rng(6464)
    for (let s = -2; s <= 82; s += 6.5)
      for (const side of [-1, 1])
        for (let t = 18; t <= 34; t += 7) {
          const [u, v] = hillUV(s + (hr() - 0.5) * 3, side * (t + (hr() - 0.5) * 3))
          if (hr() < 0.25 || Math.abs(v) > wedgeHalf(u) - 2.5) continue
          const f: Fam = hr() < 0.7 ? 'snow-firs' : 'birches'
          if (putFree(f, u, v, hr() * 6, f === 'birches' ? 1.3 : 2.4, { s: 0.65 + hr() * 0.35 })) colCyl(u, v, gh(u, v), f === 'birches' ? 0.2 : 0.35, 1.2)
        }
  }

  // =========================================================================================================
  // THE OUTSKIRTS: fields enclosed by hedgerows, dry-stone walls and rails (gates where the lanes pass), the fir
  // plantation, and five farms, each a farmhouse with a barn or a woodshed round a trodden yard

  {
    const or = rng(5151)
    /** one straight run of field boundary from a to b (sector points), with a collider along each placed stretch */
    const run = (a: V2, b: V2, kind: 'hedge' | 'wall' | 'rail') => {
      const du = b[0] - a[0], dv = b[1] - a[1], len = Math.hypot(du, dv)
      if (len < 1.5) return
      const f: Fam = kind === 'hedge' ? 'hedgerows' : kind === 'wall' ? 'field-walls' : 'split-rails'
      const seg = kind === 'rail' ? 3 : 4
      const n = Math.max(1, Math.round(len / seg))
      const yaw = yawDir(du, dv) + Math.PI / 2
      const pts: RunPt[] = []
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n
        const u = a[0] + du * t, v = a[1] + dv * t
        if (onLane(u, v, 1.2)) {
          pts.push(null)
          continue
        }
        pts.push(put(f, u, v, yaw + (kind === 'hedge' ? (or() - 0.5) * 0.06 : 0), { free: true, sx: len / n / seg + 0.04, sink: kind === 'wall' ? 0.12 : 0.06, color: kind === 'hedge' && or() < 0.3 ? '#e4ecdf' : undefined }) ? lastOf(f) : null)
        // now and then a snowy tree grows out of a hedgerow (inside its collider)
        if (kind === 'hedge' && or() < 0.14 && !onLane(u, v, 3)) put(or() < 0.6 ? 'snow-firs' : 'birches', u, v, or() * 6, { free: true, s: 0.55 + or() * 0.25 })
      }
      if (!pts.some((p) => p)) return
      // (drawn tops over the base: hedgerows 1.32 m, the walls' snow 1.08, the rails' top rail 0.9 and posts 1.15)
      if (kind === 'hedge') runCols(pts, yaw, len / n / 2, 0.55, 1.32, 1.47, 0.3)
      else if (kind === 'wall') runCols(pts, yaw, len / n / 2, 0.32, 1.08, 1.23, 0.15)
      else runCols(pts, yaw, len / n / 2, 0.08, 0.9, 1.15, 0.15)
      const mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2
      occupy(mu, mv, yaw, len / 2, 1.0)
    }
    /** a field boundary from a to b with gates (fractions along it, 4.5 m wide) */
    const side = (a: V2, b: V2, kind: 'hedge' | 'wall' | 'rail', gates: number[] = []) => {
      let t0 = 0
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const g = 2.25 / len
      for (const t of [...gates].sort((x, y) => x - y)) {
        run([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * (t - g), a[1] + (b[1] - a[1]) * (t - g)], kind)
        t0 = t + g
      }
      run([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], b, kind)
    }
    type Bound = ['hedge' | 'wall' | 'rail' | null, number[]]
    /** a field: its four sides (−u, +u, −v, +v), furrow strips, dressing kept to its edges */
    const field = (k: number, sides: [Bound, Bound, Bound, Bound]) => {
      const F = FIELDS[k]
      const c: [V2, V2][] = [
        [[F.u0, F.v0], [F.u0, F.v1]],
        [[F.u1, F.v0], [F.u1, F.v1]],
        [[F.u0, F.v0], [F.u1, F.v0]],
        [[F.u0, F.v1], [F.u1, F.v1]],
      ]
      sides.forEach(([kind, gates], i) => kind && side(c[i][0], c[i][1], kind, gates))
      // furrows and stubble rows: crisp strips over the field's tint, along its long side
      if (F.kind === 1 || F.kind === 2) {
        const alongU = F.u1 - F.u0 >= F.v1 - F.v0
        const col = F.kind === 1 ? '#e2d2a4' : '#cdd7ec'
        const n0 = alongU ? F.v0 : F.u0, n1 = alongU ? F.v1 : F.u1
        for (let x = n0 + 2.2; x < n1 - 1.5; x += 2.9)
          lane(alongU ? [[F.u0 + 1.6, x], [F.u1 - 1.6, x]] : [[x, F.v0 + 1.6], [x, F.v1 - 1.6]], F.kind === 1 ? 0.7 : 1.0, col, 0.05, false)
      }
      occupy((F.u0 + F.u1) / 2, (F.v0 + F.v1) / 2, 0, (F.v1 - F.v0) / 2 - 0.5, (F.u1 - F.u0) / 2 - 0.5)
    }
    // the fields (sides: −u, +u, −v, +v): hedged where they meet the lanes, walls and rails between them
    field(0, [['hedge', [0.5]], ['hedge', []], ['wall', []], ['hedge', [0.82]]])
    field(1, [['hedge', [0.85]], ['wall', []], ['wall', [0.5]], ['hedge', [0.15]]])
    field(2, [['hedge', [0.3]], ['hedge', []], ['hedge', [0.8]], ['wall', []]])
    field(3, [['wall', [0.5]], ['wall', []], ['hedge', []], ['rail', [0.3]]])
    field(5, [['hedge', []], ['wall', []], ['rail', [0.5]], ['hedge', []]])
    field(6, [['wall', [0.7]], ['wall', []], ['hedge', []], ['hedge', [0.3]]])
    // the fir plantation: rows of young firs (one collider per row), a few already cut, rails round it
    {
      const F = FIELDS[4]
      field(4, [['rail', [0.5]], ['rail', []], ['rail', [0.7]], [null, []]])
      for (let v = F.v0 + 2.6; v <= F.v1 - 1.5; v += 4.4) {
        let n = 0, ua = Infinity, ub = -Infinity
        for (let u = F.u0 + 2.2; u <= F.u1 - 1.8; u += 3.3) {
          const cu = u + (or() - 0.5) * 0.5, cv = v + (or() - 0.5) * 0.5
          if (or() < 0.12) {
            put('chopping-blocks', cu, cv, or() * 6, { free: true, s: 0.5 })
            continue
          }
          if (put('farm-firs', cu, cv, or() * 6, { free: true, s: 0.5 + or() * 0.35 })) {
            n++
            ua = Math.min(ua, cu)
            ub = Math.max(ub, cu)
          }
        }
        if (n) colBox((ua + ub) / 2, v, Math.PI / 2, gh((ua + ub) / 2, v), 0, 1.2, 0, (ub - ua) / 2 + 0.6, 1.2, 0.6)
      }
    }
    // dressing at the field edges: haystacks, a scarecrow or two, hay bales in a row, a forgotten sled
    for (const [u, v, f, ry] of [
      [484.5, -25.5, 'haystacks', 0], [508, -43, 'scarecrows', 0.5], [522.5, -45.5, 'haystacks', 0], [541, -24.5, 'hay-bales', 0.2], [538.5, -24.0, 'hay-bales', 1.4],
      [497, 41.5, 'haystacks', 0], [514, 25, 'scarecrows', -0.4], [543, 47.5, 'haystacks', 0], [530, 36.5, 'sleds', 1.1], [534, 93.5, 'haystacks', 0],
      [531, 76.5, 'scarecrows', 2.4], [520, -102.5, 'haystacks', 0], [532, -116, 'hay-bales', 0.6], [529.5, -117, 'hay-bales', 1.9],
    ] as [number, number, Fam, number][]) {
      if (put(f, u, v, ry, { free: true, occ: 1.0 }) && f === 'haystacks') colCyl(u, v, gh(u, v), 1.45, 1.4)
    }

    /** a farm building other than a cottage: levelled, its collider(s) and footprint */
    const building = (f: Fam, u: number, v: number, yaw: number) => {
      const bb = famBox(f)
      const y = levelY(u, v, yaw, bb.min.x * 0.85, bb.max.x * 0.85, bb.min.z * 0.85, bb.max.z * 0.85)
      if (!put(f, u, v, yaw, { y, free: true })) return null
      occupy(u, v, yaw, (bb.max.x - bb.min.x) / 2 + 0.6, (bb.max.z - bb.min.z) / 2 + 0.6, (bb.max.x + bb.min.x) / 2, (bb.max.z + bb.min.z) / 2)
      if (f === 'farm-barns') {
        colBox(u, v, yaw, y, 0, 3.6, 0, 4.95, 3.6, 3.85)
        colBox(u, v, yaw, y, -6.3, 1.4, 0.2, 1.55, 1.4, 2.8)
      } else colBox(u, v, yaw, y, 0, 1.25, 0, 1.95, 1.25, 1.15)
      return y
    }
    /** a farm: buildings facing the yard, a trodden yard, a lamp, and what lies about it (local to the yard) */
    const farm = (yard: V2, r: number, builds: [Fam, number, number, number?][], dress: [Fam, number, number, number, number?][]) => {
      const [yu, yv] = yard
      disc(yu, yv, r, '#e3d8c2', 0.06, 0.22, Math.round(yu))
      for (const [f, du, dv, turn] of builds) {
        const u = yu + du, v = yv + dv
        const yaw = yawTo(u, v, yu, yv) + (turn ?? 0)
        if (f.startsWith('cottage')) house(f, u, v, yaw)
        else building(f, u, v, yaw)
      }
      for (const [f, du, dv, ry, sc] of dress) {
        const u = yu + du, v = yv + dv
        const yaw = ry === 99 ? yawTo(u, v, yu, yv) : ry
        if (!putFree(f, u, v, yaw, f === 'lamp-posts' ? 0.5 : 0.7, sc ? { s: sc } : {})) continue
        if (f === 'lamp-posts') colCyl(u, v, gh(u, v), 0.22, 2.2)
        else if (f === 'woodpiles') colBox(u, v, yaw, gh(u, v), 0, 0.7, 0, 1.25, 0.7, 0.5)
        else if (f === 'snowmen-big' || f === 'snowmen-mid') colCyl(u, v, gh(u, v), 0.5, 0.9)
        else if (f === 'snow-firs' || f === 'birches' || f === 'firs') colCyl(u, v, gh(u, v), f === 'birches' ? 0.2 : 0.35, 1.2)
        else if (f === 'wells') colCyl(u, v, gh(u, v), 1.05, 0.5)
      }
      occupyCircle(yu, yv, r * 0.6)
    }
    const H = HAMLETS
    // Top Fields Farm, at the end of the lane past the snowman contest
    farm([H.topFields.u, H.topFields.v], 9.5, [['cottage-c', 8, 13], ['farm-barns', 12, -12], ['woodsheds', -6, -14]], [
      ['woodpiles', 13.5, 4, -0.9], ['sleds', 3, 6, 99], ['hand-carts', -3, 8, 0.6], ['wells', 1.5, -4.5, 0.3], ['snowmen-mid', -6, 6.5, 99],
      ['kids', -4.5, 3, 99], ['chopping-blocks', -2, -10.5, 0.4], ['sawhorses', 2.2, -11.2, 0.2], ['lamp-posts', -9.5, 3.4, 99], ['mailboxes', -10.5, -2.6, 99],
      ['hay-bales', 18.5, -3, 1.2], ['hay-bales', 18, -0.8, 0.9], ['barrels', 5, -6.5, 0], ['bird-feeders', 4.5, 16.5, 0.3], ['small-trees', 14, 14, 0.5],
      ['holly-bushes', 1.5, 18.5, 0], ['snow-firs', 18.5, 16, 0.4, 0.75], ['crates', 6.5, -7.6, 0.6],
    ])
    // Orchard Farm, behind the barn, its orchard of little lit trees beside it
    farm([H.orchard.u, H.orchard.v], 8.5, [['cottage-e', 13, 5], ['farm-barns', -11, -3], ['woodsheds', 3, -11]], [
      ['woodpiles', 9, -7.5, 0.6], ['sleds', 1.5, 6.5, 99], ['tree-carts', -4, 5.5, 1.2], ['barrels', 6.5, 5.5, 0], ['crates', 7.5, 4.4, 0.5],
      ['snowmen-small', -2, -5.5, 99], ['lamp-posts', -6, 7, 99], ['bird-feeders', 15, -3.5, 0.2], ['children', 3, 3.2, 99], ['mothers', 4.2, 1.6, 99],
      ['holly-bushes', 17, 9, 0], ['red-bushes', 11.5, 11, 0], ['snow-firs', -9, -12, 0.3, 0.7],
    ])
    // the woodcutter's, at the end of the springs-side lane, beside the fir plantation
    farm([H.woodcutter.u, H.woodcutter.v], 8, [['cottage-d', -6, 10], ['woodsheds', 8, -6], ['farm-barns', 14, 8, 0.3]], [
      ['woodpiles', 2, -8.5, 0.2], ['woodpiles', -6, -6.5, -0.4], ['sawhorses', -1, -4.2, 0.9], ['chopping-blocks', 2.5, -3.5, 0], ['woodcutters', 0.8, -2.2, 99],
      ['sled-racks', -9.5, 2.5, 99], ['tree-carts', 6, 4, 2.4], ['lamp-posts', -4, 6.5, 99], ['snow-firs', -12, -4, 0.2, 0.75], ['birches', 4, 14, 0.6, 0.8],
      ['barrels', 11, -1.5, 0], ['crates', 10.5, 0.2, 0.4],
    ])
    // Hillside Farm, behind the sledding hill by the igloo camp
    farm([H.hillside.u, H.hillside.v], 8.5, [['cottage-a', 11, 10], ['farm-barns', 9, -11], ['woodsheds', -8, 5]], [
      ['woodpiles', -9, -3.5, 1.2], ['sleds', 2, 6, 99], ['sleds', 3.4, 6.6, 99], ['hand-carts', -2, -7, 0.6], ['snowmen-big', -5.5, 8, 99],
      ['lamp-posts', -3.5, 9.5, 99], ['hay-bales', 16, -2.5, 0.3], ['hay-bales', 16.5, -0.2, 1.3], ['bird-feeders', 15, 15, 0], ['barrels', 4, -5, 0],
      ['doghouses', 7, 3.5, 99], ['snow-firs', -14, 12, 0.5, 0.7],
    ])
    // the crossing cottages along the lane to the halt
    farm([H.crossing.u, H.crossing.v], 7.5, [['cottage-b', 8, -8], ['cottage-a', -8, -5], ['woodsheds', 1, -12.5]], [
      ['postboxes', 3, 3.4, 99], ['mailboxes', -1.6, 4.2, 99], ['woodpiles', 13, -1, 0.9], ['sleds', -3, 1.5, 99], ['snowmen-mid', 4.5, -3.5, 99],
      ['children', -4.6, -1.0, 99], ['lamp-posts', 6.5, 4.2, 99], ['benches', -11, 1.5, 99], ['red-bushes', -13, -1, 0], ['holly-bushes', 15, -6, 0],
    ])
  }

  // =========================================================================================================
  // THE SNOWMAN CONTEST beside the Top Fields lane: a judged arc of snowmen facing the lane under bunting, the judges'
  // bench and the prize table across the lane, spectators along it, the contest's cocoa stall at the far end

  {
    const kinds: Fam[] = ['snowmen-big', 'snowmen-mid', 'snowmen-small', 'snowmen-big', 'snowmen-mid', 'snowmen-big', 'snowmen-small', 'snowmen-mid']
    const cr = rng(1225)
    const laneV = (u: number) => (u < 490 ? 5 - ((u - 452) / 38) * 0.5 : 4.5)
    const poles: V2[] = []
    for (let i = 0; i < kinds.length; i++) {
      const u = 455.5 + i * 4.5, k = (u - 471.5) / 16
      const v = laneV(u) + 7.6 + k * k * 1.6
      if (put(kinds[i], u, v, yawTo(u, v, u - k * 3, laneV(u)) + (cr() - 0.5) * 0.4, { s: 0.95 + cr() * 0.25, occ: 1.0 })) colCyl(u, v, gh(u, v), kinds[i] === 'snowmen-small' ? 0.3 : 0.5, 0.9)
      put('ground-lights', u, v - 1.6, 0, { free: true, sink: 0.02 })
      const pu = u - 2.25, pv = laneV(pu) + 10.4 + ((pu - 471.5) / 16) ** 2 * 1.6
      if (put('pennants', pu, pv, yawDir(0, 1), { occ: 0.3 })) poles.push([pu, pv])
    }
    {
      const pu = 455.5 + kinds.length * 4.5 - 2.25, pv = laneV(pu) + 10.4 + ((pu - 471.5) / 16) ** 2 * 1.6
      if (put('pennants', pu, pv, yawDir(0, 1), { occ: 0.3 })) poles.push([pu, pv])
    }
    for (let i = 0; i < poles.length - 1; i++) festoon(poles[i], poles[i + 1], 1.95)
    // the judges across the lane: two benches facing the snowmen, the lectern, the prize table
    const jv = laneV(470) - 5.2
    put('benches', 466.5, jv, yawDir(0, 1), { occ: 0.9 })
    put('benches', 470.5, jv - 0.3, yawDir(0, 1), { occ: 0.9 })
    put('carol-stands', 474.2, jv + 0.6, yawDir(0, 1) - 0.3, { occ: 0.5 })
    put('crates', 462.0, jv - 0.4, 0.3, { occ: 0.5 })
    put('gift-piles', 461.8, jv + 0.7, 1.1, { occ: 0.5, s: 0.8 })
    put('gift-piles', 463.2, jv - 1.4, 2.5, { occ: 0.5, s: 0.7 })
    put('fathers', 468.4, jv - 1.4, yawDir(0, 1), { occ: 0.4 })
    put('mothers', 472.6, jv - 1.2, yawDir(0.3, 1), { occ: 0.4 })
    // spectators and their things along the lane
    put('kids', 459.5, laneV(459.5) + 3.2, yawDir(0, 1) + 0.3, { occ: 0.8 })
    put('children', 478.4, laneV(478.4) + 3.0, yawDir(0, 1), { occ: 0.4 })
    put('sleds', 480.0, laneV(480) + 2.9, 0.4, { occ: 0.5 })
    put('snowballs', 465.0, laneV(465) + 3.4, 0.4, { occ: 0.5 })
    put('red-bushes', 452.6, laneV(452) + 3.4, 0.3, { occ: 0.5 })
    put('red-bushes', 491.6, laneV(491) + 3.6, 1.9, { occ: 0.5 })
    put('snow-lanterns', 457.2, jv + 1.2, 0, { occ: 0.4 })
    put('snow-lanterns', 477.4, jv + 1.2, 0, { occ: 0.4 })
    put('hay-bales', 458.0, jv - 2.6, yawDir(1, 0), { occ: 0.7 })
    put('hay-bales', 479.6, jv - 2.4, yawDir(1, 0) + 0.2, { occ: 0.7 })
    // the cocoa stall at the far end, its counter toward the lane, lamps with a string of lights over the judges
    {
      const su = 488.5, sv = jv - 1.0
      const syaw = yawDir(0, 1)
      const y = levelY(su, sv, syaw, -1.8, 1.8, -1.3, 1.3)
      pieces.push({ group: 'contest-stall', built: stall(1), x: -sv, y, z: su, yaw: syaw, s: 1 })
      colBox(su, sv, syaw, y, 0, 1.2, -0.1, 1.75, 1.2, 1.25)
      occupy(su, sv, syaw, 2.4, 1.9)
      put('braziers', su - 3.4, sv + 1.6, 0, { occ: 0.6 })
      const lamps: V2[] = []
      for (const lu of [464.2, 476.0]) {
        const lv = jv - 1.6
        if (put('lamp-posts', lu, lv, yawDir(0, 1), { occ: 0.5 })) {
          colCyl(lu, lv, gh(lu, lv), 0.22, 2.2)
          lamps.push([lu, lv])
        }
      }
      if (lamps.length === 2) festoon(lamps[0], lamps[1], 4.35)
    }
    occupy(471.5, laneV(471.5) + 9, 0, 6, 19)
    occupy(471.5, jv - 1, 0, 3.5, 13)
  }

  // =========================================================================================================
  // HOLLYBERRY HALT by the level crossing: a ticket booth, waiting benches and lamps along the lane, luggage

  {
    const bu = 442.5, bv = -100.2
    const byaw = yawTo(bu, bv, 441.2, -93)
    const y = levelY(bu, bv, byaw, -1.8, 1.8, -1.3, 1.3)
    pieces.push({ group: 'halt', built: stall(0), x: -bv, y, z: bu, yaw: byaw, s: 1 })
    colBox(bu, bv, byaw, y, 0, 1.2, -0.1, 1.75, 1.2, 1.25)
    occupy(bu, bv, byaw, 2.4, 1.9)
    const along = (t: number, off: number): V2 => {
      // the lane from the crossing (452, −96) toward (430, −90), offset to its south side
      const u = 452 - 22 * t, v = -96 + 6 * t
      const l = Math.hypot(22, 6)
      return [u + (-6 / l) * off, v + (-22 / l) * off]
    }
    for (const t of [0.12, 0.62, 0.86]) {
      const [u, v] = along(t, 2.1)
      put('benches', u, v, yawTo(u, v, ...along(t, 0)), { occ: 0.9 })
    }
    for (const t of [0.0, 0.38, 0.95]) {
      const [u, v] = along(t, -2.2)
      if (put('lamp-posts', u, v, yawTo(u, v, ...along(t, 0)), { occ: 0.5 })) colCyl(u, v, gh(u, v), 0.22, 2.2)
    }
    const luggage: [Fam, number, number, number][] = [
      ['crates', 446.5, -101.6, 0.2], ['crates', 447.3, -102.4, 0.9], ['crates', 446.9, -101.9, 0.5], ['barrels', 438.4, -98.6, 0], ['barrels', 437.6, -99.4, 0],
      ['hand-carts', 449.5, -100.5, 1.9], ['sleds', 436.0, -97.0, 0.4], ['snowmen-mid', 432.5, -97.5, 1.4], ['kids', 444.0, -96.6, 1.1], ['small-trees', 451.5, -103.0, 0],
      ['holly-bushes', 434.6, -99.8, 0], ['signposts', 457.6, -101.2, 2.6], ['woodpiles', 429.8, -95.2, 1.3],
    ]
    for (const [f, u, v, ry] of luggage) putFree(f, u, v, ry, 0.5)
  }

  // =========================================================================================================
  // THE IGLOO CAMP at the back foot of the sledding hill: igloos round a campfire, sleds, lanterns

  {
    const [cu, cv] = hillUV(-46, 2)
    put('campfires', cu, cv, 0, { occ: 1.0, sink: 0.02 })
    for (const [a, rr] of [[0.5, 6.2], [2.4, 6.6], [4.3, 6.0]]) {
      const u = cu + Math.cos(a) * rr, v = cv + Math.sin(a) * rr
      if (put('igloos', u, v, yawTo(u, v, cu, cv), { occ: 2.6, sink: 0.1 })) colCyl(u, v, gh(u, v) - 0.2, 1.75, 0.9)
    }
    for (const [a, rr, f] of [[1.45, 3.0, 'benches'], [3.35, 3.0, 'benches'], [5.3, 3.1, 'sleds'], [5.75, 3.3, 'sleds'], [1.5, 9.5, 'snowmen-big'], [3.4, 9.6, 'woodpiles'], [0.2, 10, 'snow-lanterns'], [2.9, 10.2, 'snow-lanterns'], [5.2, 9.0, 'kids']] as [number, number, Fam][]) {
      const u = cu + Math.cos(a) * rr, v = cv + Math.sin(a) * rr
      putFree(f, u, v, f === 'benches' || f === 'kids' ? yawTo(u, v, cu, cv) : a * 2, 0.6)
    }
  }

  // =========================================================================================================
  // THE LIT ORCHARD out toward the Hot Springs side: rows of little lit trees

  {
    const or = rng(3131)
    for (let v = 70; v <= 87; v += 5.6) {
      let lo = 1e9, hi = -1e9
      for (let u = 478; u <= 522; u += 5.5) {
        const cu = u + (or() - 0.5) * 0.8, cv = v + (or() - 0.5) * 0.3
        if (putFree('small-trees', cu, cv, or() * 6, 1.2, { s: 0.95 + or() * 0.25 })) (lo = Math.min(lo, cu)), (hi = Math.max(hi, cu))
      }
      // one collider down each row, the rows' alleys left open
      if (hi > lo) colBox((lo + hi) / 2, v, yawDir(1, 0), gh((lo + hi) / 2, v) - 0.3, 0, 1.0, 0, 0.75, 1.0, (hi - lo) / 2 + 0.7)
    }
    for (const [u, v, f] of [[476, 66, 'hand-carts'], [474, 70.5, 'barrels'], [475.5, 72.5, 'crates'], [497, 92.5, 'benches'], [520, 92, 'bird-feeders']] as [number, number, Fam][]) putFree(f, u, v, u * 0.1, 0.6)
  }

  // ---- the outskirts' fields and farmyards stay clear of groves and clutter; what's left faces the lanes
  const inField = (u: number, v: number, pad = 0) => FIELDS.some((F) => u > F.u0 - pad && u < F.u1 + pad && v > F.v0 - pad && v < F.v1 + pad)
  const inYard = (u: number, v: number, r = 18) => Object.values(HAMLETS).some((h) => (h.u - u) ** 2 + (h.v - v) ** 2 < r * r)
  /** the nearest lane to (u, v): [yaw that turns a local +Z toward it, distance to its edge] */
  const nearLane = (u: number, v: number): [number, number] => {
    let best = 1e9, bu = 1, bv = 0
    for (const g of segs) {
      const du = g.bu - g.au, dv = g.bv - g.av
      const l2 = du * du + dv * dv || 1
      const t = Math.max(0, Math.min(1, ((u - g.au) * du + (v - g.av) * dv) / l2))
      const eu = g.au + du * t - u, ev = g.av + dv * t - v
      const d = Math.hypot(eu, ev) - g.hw
      if (d < best) (best = d), (bu = eu), (bv = ev)
    }
    return [yawDir(bu, bv), best]
  }

  // =========================================================================================================
  // VIGNETTES along the approach lanes: little scenes at eye level, each set back a step from its lane and facing it

  {
    type Part = [Fam, number, number, number, PutOpt?]
    /** a scene near (u, v), `gap` metres or more from the nearest lane's edge and facing it (local +Z toward the
     *  lane): tries a few steps back and along the lane for the spot where most of it fits */
    const scene = (at: V2 | V2[], gap: number, parts: Part[]) => {
      const spots = typeof at[0] === 'number' ? [at as V2] : (at as V2[])
      const rOf = (f: Fam) => {
        const bb = famBox(f)
        return Math.min(2, Math.max(0.45, 0.8 * Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z)))
      }
      const aim = (u: number, v: number, g: number): V3 => {
        const [ly, ld] = nearLane(u, v)
        return [u + Math.cos(ly) * (ld - g), v - Math.sin(ly) * (ld - g), ly]
      }
      const [u0, v0] = spots[0]
      let best: V3 = aim(u0, v0, gap), most = -1
      for (const [su, sv] of spots) for (const g of [gap, gap + 1.2, gap + 2.4, gap + 3.6]) {
        for (const sh of [0, 3, -3, 6, -6, 9, -9]) {
          const [u1, v1, y1] = aim(su, sv, g)
          const c = aim(...toUV(u1, v1, y1, sh, 0), g)
          let ok = 0
          for (const [f, lx, lz] of parts) {
            const [pu, pv] = toUV(c[0], c[1], c[2], lx, lz)
            const low = famBox(f).max.y < 1.0
            if (!hits(pu, pv, rOf(f)) && !onLane(pu, pv, rOf(f) * 0.6) && (low || !inSightUV(pu, pv, 0.8)) && !inPlaza(pu, pv, 1) && Math.abs(pv) < wedgeHalf(pu) - 1) ok++
          }
          if (ok > most) (most = ok), (best = c)
          if (ok === parts.length) break
        }
        if (most === parts.length) break
      }
      const [u, v, ly] = best
      // (the scene's own parts may crowd each other: each is checked against what stood there before)
      const fits = parts.map(([f, lx, lz, , o]) => {
        const [pu, pv] = toUV(u, v, ly, lx, lz)
        const r = rOf(f) * (o?.s ?? 1)
        return !hits(pu, pv, r) && !onLane(pu, pv, r * 0.6)
      })
      const out: V2[] = []
      parts.forEach(([f, lx, lz, ry, o], i) => {
        const [pu, pv] = toUV(u, v, ly, lx, lz)
        if (fits[i] && put(f, pu, pv, ly + ry, { occ: rOf(f) * (o?.s ?? 1), ...o })) out.push([pu, pv])
        else rej(`${f}:scene@${u0},${v0}`)
      })
      return { u, v, yaw: ly, out }
    }
    const back = Math.PI
    // the market cart: a family unloading presents and crates on the way down to Market Row
    scene([327, -55], 2.2, [
      ['hand-carts', 0, 0, Math.PI / 2], ['gift-piles', 1.9, 0.3, 0.4], ['crates', -1.8, -0.4, 0.2], ['crates', -1.9, 0.5, 0.9, { s: 0.8 }],
      ['barrels', -0.6, -1.4, 0], ['fathers', 1.1, 1.2, -2.2], ['mothers', 2.6, -0.9, -0.9], ['children', 3.3, 0.6, -1.6], ['snow-lanterns', -3.0, 1.4, 0],
    ])
    // the woodcutter's corner on the workshop approach: a woodshed, the block, a sawhorse and the sled rack
    {
      const w = scene([[368, -45], [362, -36], [384, -36], [358, -60]], 2.5, [
        ['woodsheds', 0, -3.4, 0], ['woodpiles', 3.9, -2.4, Math.PI / 2], ['chopping-blocks', -0.9, 0.4, 0.3], ['woodcutters', -2.3, 1.3, 2.0],
        ['sawhorses', 1.7, 0.5, 0.2], ['sled-racks', -4.4, -0.6, 0.4], ['barrels', 3.6, 0.6, 0], ['snow-lanterns', -3.9, 1.6, 0],
      ])
      if (w.out.length) colBox(w.u, w.v, w.yaw, gh(w.u, w.v), 0, 1.1, -3.4, 1.85, 1.1, 1.05)
    }
    // the sled-mending corner further up: sleds racked and laid out, a father at work, the kids waiting
    scene([381, -31], 2.2, [
      ['sled-racks', 0, -0.8, 0], ['sleds', 1.9, 0.4, 0.5], ['sleds', 2.5, -0.9, 1.4], ['fathers', 1.2, 1.2, back - 0.3],
      ['children', 3.3, 1.0, -1.9], ['kids', -2.4, 0.8, 0.6], ['crates', -2.0, -1.2, 0.3], ['snow-lanterns', 4.2, -0.6, 0],
    ])
    // a snowman family on the barn approach: the big one going up, the snowball for its head still rolling
    scene([425, 22], 2.5, [
      ['snowmen-big', 0, -0.8, 0.2], ['snowballs', 1.8, 0.4, 0], ['children', 1.1, 1.4, -2.6], ['fathers', -1.4, 0.4, 1.4],
      ['kids', 3.1, -0.4, -1.2], ['snowmen-small', -3.0, -0.6, 0.5], ['sleds', -2.6, 1.3, 1.1],
    ])
    // the postman doing the round of the mailboxes on the lane to the bathhouse
    scene([357, 76], 1.6, [
      ['mailboxes', -1.4, 0, 0], ['mailboxes', -0.2, 0.1, 0.05], ['mailboxes', 1.0, 0, -0.05], ['postmen', 2.2, 0.9, -1.9],
      ['postboxes', -3.0, 0.3, 0], ['holly-bushes', -2.0, -1.4, 0], ['snow-lanterns', 3.6, 0.2, 0],
    ])
    // a brazier with a bench either side, by the bathhouse
    scene([372, 84], 2.6, [
      ['braziers', 0, 0, 0], ['benches', -1.9, 0, Math.PI / 2], ['benches', 1.9, 0, -Math.PI / 2], ['mothers', -1.2, 1.3, back + 0.6],
      ['fathers', 1.0, -1.3, 0.4], ['woodpiles', 0, -2.4, 0, { s: 0.6 }],
    ])
    // a cart that's lost a wheel on the lane to the halt, barrels spilled, help on the way
    scene([431, -96], 1.6, [
      ['hand-carts', 0, 0, 0.3, { rz: 0.22, sink: 0.12 }], ['barrels', 1.6, 0.8, 0, { rx: Math.PI / 2, sink: -0.05 }], ['barrels', 2.4, -0.4, 0.8],
      ['crates', -1.6, -0.6, 0.5], ['fathers', 1.2, -1.2, -0.4], ['woodcutters', -0.4, 1.6, back + 0.4], ['snow-lanterns', -3.0, 0.8, 0],
    ])
    // the Christmas tree going into the village on the woodcutter's cart
    scene([424, 86], 1.4, [
      ['tree-carts', 0, 0, Math.PI / 2], ['fathers', 2.4, 0.3, Math.PI / 2], ['children', -2.0, 0.6, Math.PI / 2], ['mothers', -2.8, -0.5, Math.PI / 2],
    ])
    // hay going in at the paddock gate
    scene([431, 58], 2.0, [
      ['hand-carts', 0, 0, -Math.PI / 2], ['hay-bales', 0.4, -1.7, 0.1, { s: 0.8 }], ['haystacks', -2.6, -1.6, 0, { s: 0.6 }], ['fathers', 1.6, 0.8, -1.2],
    ])
    // the igloo camp: a sled and a tube beside each igloo
    {
      const [cu, cv] = hillUV(-46, 2)
      for (const [a, rr, f] of [[0.98, 6.9, 'tubes'], [0.05, 7.4, 'sleds'], [2.88, 7.2, 'sleds'], [1.92, 7.0, 'tubes'], [4.78, 6.8, 'tubes'], [3.82, 7.3, 'sleds']] as [number, number, Fam][]) {
        const u = cu + Math.cos(a) * rr, v = cv + Math.sin(a) * rr
        putFree(f, u, v, a * 1.7, 0.6)
      }
    }
  }

  // =========================================================================================================
  // TREES: my own groves (decorated and snowy firs, birches, little lit trees, holly) in the open ground; out in the
  // fields they gather into windbreaks along the field margins instead

  {
    const tr = rng(4242)
    const cell = 8.5
    for (let u = 106; u < 552; u += cell) {
      for (let v = -150; v < 150; v += cell) {
        const cu = u + (tr() - 0.5) * cell * 0.8, cv = v + (tr() - 0.5) * cell * 0.8
        const roll = tr(), kind = tr(), sc = tr()
        const off = Math.atan2(cv, cu) / DEG
        const r = Math.hypot(cu, cv)
        if (r > 548 || Math.abs(cv) > wedgeHalf(cu) - 2.5) continue
        if (inSightUV(cu, cv, 3.2) || inPlaza(cu, cv, 4)) continue
        // groves and clearings: the shared pines take over toward the borders past r 360
        const n = Math.sin(cu * 0.045 + 1.3) * Math.sin(cv * 0.05 - 0.7) + Math.sin(cu * 0.013 - cv * 0.017)
        let dens = 0.32 + 0.3 * n
        if (r > 360 && Math.abs(off) > 10) dens *= 0.35
        if (r > 492) dens *= 0.5
        if (inField(cu, cv, 1.8) || inYard(cu, cv, 16)) continue
        if (r > 420 && inField(cu, cv, 7)) dens += 0.3
        if (roll > dens) continue
        // the Christmas core gets the decorated trees; the edges get snowy firs and birches
        let f: Fam
        const core = r < 420
        if (core) f = kind < 0.42 ? 'snow-firs' : kind < 0.66 ? 'birches' : kind < 0.86 ? 'firs' : 'small-trees'
        else f = kind < 0.6 ? 'snow-firs' : kind < 0.9 ? 'birches' : 'firs'
        const s = f === 'small-trees' ? 0.9 + sc * 0.3 : f === 'birches' ? 0.75 + sc * 0.4 : 0.6 + sc * 0.45
        const rad = f === 'small-trees' ? 1.0 : f === 'birches' ? 1.4 : 3.0 * s
        if (hits(cu, cv, rad) || onLane(cu, cv, rad * 0.8)) continue
        if (!put(f, cu, cv, tr() * Math.PI * 2, { s, occ: rad * 0.8 })) continue
        if (f !== 'small-trees') colCyl(cu, cv, gh(cu, cv), f === 'birches' ? 0.2 : 0.35 * s + 0.1, 1.2)
        // understory
        if (tr() < 0.45) {
          const a = tr() * Math.PI * 2
          putFree(tr() < 0.6 ? 'holly-bushes' : 'red-bushes', cu + Math.cos(a) * (rad + 0.6), cv + Math.sin(a) * (rad + 0.6), a, 0.5)
        }
      }
    }
  }

  // =========================================================================================================
  // FILL: every 15 m cell of open ground still bare gets a small composed cluster (a grove, a rest spot, a woodpile…)

  {
    const fr = rng(9191)
    const C = 15
    const key = (u: number, v: number) => `${Math.floor((u - 102) / C)},${Math.floor((v + 150) / C)}`
    // (merged meshes — landmarks, cottages — don't count: the census sees each as a single lump)
    const full = new Set<string>()
    for (const [f, list] of Object.entries(items)) if (!(FAMILIES[f as Fam] as FamDef).merge) for (const it of list!) full.add(key(it.z, -it.x))
    type Cl = [Fam, number, number, number, number?][]
    const grove: Cl = [['snow-firs', 0, 0, 2.4, 0.75], ['holly-bushes', 2.7, 1.2, 0.6], ['red-bushes', -2.3, 2.0, 0.5]]
    // (a clump of two birches shares one collider)
    const birch: Cl = [['birches', 0, 0, 0.55, 0.9], ['birches', 1.6, -1.0, 0.55, 0.78], ['holly-bushes', 1.3, 2.0, 0.6]]
    const rest: Cl = [['benches', 0, 0, 0.9], ['snow-lanterns', 1.6, 0.4, 0.5], ['gift-piles', -1.8, 0.6, 0.6]]
    const snowman: Cl = [['snowmen-mid', 0, 0, 0.8], ['snowballs', 1.4, 0.8, 0.5], ['sleds', -1.5, 0.9, 0.6]]
    const hay: Cl = [['hay-bales', 0, 0, 0.7], ['hay-bales', 1.35, 0.4, 0.7], ['hay-racks', -2.3, 0.9, 1.3]]
    const wood: Cl = [['woodpiles', 0, 0, 1.4], ['hand-carts', 2.4, 1.0, 0.9], ['barrels', -2.0, 0.6, 0.5]]
    const lit: Cl = [['small-trees', 0, 0, 1.0], ['small-trees', 2.5, 1.1, 1.0], ['gumdrops', 1.2, -1.6, 0.6]]
    const feeder: Cl = [['bird-feeders', 0, 0, 0.5], ['holly-bushes', 1.3, 0.6, 0.6], ['snow-firs', -3.3, 1.5, 2.2, 0.6]]
    const low: Cl = [['gumdrops', 0, 0, 0.6], ['peppermints', 1.3, 0.4, 0.5], ['red-bushes', -1.2, 0.8, 0.5], ['snow-lanterns', 0.3, 1.7, 0.4]]
    // things people made sit beside a lane and face it; away from the lanes it's only trees, bushes and feeders
    const byLaneIn = [rest, snowman, lit, rest, feeder]
    const byLaneOut = [rest, hay, wood, snowman, feeder]
    const wild = [grove, birch, grove, birch, lit]
    for (let u0 = 102; u0 < 552; u0 += C) {
      for (let v0 = -150; v0 < 150; v0 += C) {
        const uc = u0 + C / 2, vc = v0 + C / 2
        if (Math.abs(Math.atan2(vc, uc)) > 15 * DEG || Math.hypot(uc, vc) > 552) continue
        if ((uc - 336) ** 2 + vc * vc < 80 * 80 || full.has(key(uc, vc))) continue
        for (let k = 0; k < 40; k++) {
          const u = u0 + 1.5 + fr() * (C - 3), v = v0 + 1.5 + fr() * (C - 3)
          if (Math.abs(v) > wedgeHalf(u) - 0.8 || Math.hypot(u, v) > 549 || inPlaza(u, v, 3) || hits(u, v, 1.6) || onLane(u, v, 1.6)) continue
          if (inField(u, v, 2.5) || inYard(u, v)) continue
          const r = Math.hypot(u, v)
          const [ly, ld] = nearLane(u, v)
          const by = ld < 8
          const cl = inSightUV(u, v, 3) ? low : by ? pick(fr, r < 360 ? byLaneIn : byLaneOut) : pick(fr, wild)
          const yaw = by ? ly + (fr() - 0.5) * 0.3 : fr() * Math.PI * 2
          let n = 0
          const trunks: V3[] = []
          for (const [f, du, dv, rad, sc] of cl) {
            const [pu, pv] = toUV(u, v, yaw, du, dv)
            if (!putFree(f, pu, pv, yaw + (by ? (fr() - 0.5) * 0.3 : fr() * 0.8), rad, sc ? { s: sc } : {})) continue
            n++
            if (f === 'snow-firs' || f === 'birches') trunks.push([pu, pv, f === 'birches' ? 0.2 : 0.35])
          }
          if (trunks.length === 2 && Math.hypot(trunks[0][0] - trunks[1][0], trunks[0][1] - trunks[1][1]) < 2.4) {
            const [a, b] = trunks
            const mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2
            colCyl(mu, mv, gh(mu, mv), Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + 0.22, 1.2)
          } else for (const [pu, pv, tr] of trunks) colCyl(pu, pv, gh(pu, pv), tr, 1.2)
          if (n) break
        }
      }
    }
    // …and every cell with little variety gets one more small cluster of things it hasn't got yet (none of them
    // needs a collider)
    const kinds = new Map<string, Set<string>>()
    for (const [f, list] of Object.entries(items))
      if (!(FAMILIES[f as Fam] as FamDef).merge)
        for (const it of list!) {
          const k = key(it.z, -it.x)
          let have = kinds.get(k)
          if (!have) kinds.set(k, (have = new Set()))
          have.add(f)
        }
    const shrubs: Cl = [['holly-bushes', 0, 0, 0.6], ['red-bushes', 1.4, 0.5, 0.5], ['snow-lanterns', -1.2, 0.9, 0.5]]
    const crates: Cl = [['crates', 0, 0, 0.5], ['barrels', 1.1, 0.3, 0.5], ['sleds', -1.3, 0.8, 0.6]]
    const extra = [rest, snowman, hay, wood, crates]
    for (let u0 = 102; u0 < 552; u0 += C) {
      for (let v0 = -150; v0 < 150; v0 += C) {
        const uc = u0 + C / 2, vc = v0 + C / 2
        if (Math.abs(Math.atan2(vc, uc)) > 15 * DEG || Math.hypot(uc, vc) > 552) continue
        if ((uc - PLAZA.u) ** 2 + vc * vc < 46 * 46) continue
        const have = kinds.get(key(uc, vc))
        if (!have || have.size >= 3) continue
        const sight = inSightUV(uc, vc, 3)
        const fresh = (sight ? [low] : [...extra, shrubs]).filter((cl) => cl.filter(([f]) => !have.has(f)).length >= 2)
        if (!fresh.length) continue
        for (let k = 0; k < 40; k++) {
          const u = u0 + 1.5 + fr() * (C - 3), v = v0 + 1.5 + fr() * (C - 3)
          if (Math.abs(v) > wedgeHalf(u) - 0.8 || Math.hypot(u, v) > 549 || inPlaza(u, v, 3) || hits(u, v, 1.6) || onLane(u, v, 1.6)) continue
          if (!sight && inSightUV(u, v, 2)) continue
          if (inField(u, v, 2.5) || inYard(u, v)) continue
          const [ly, ld] = nearLane(u, v)
          const by = ld < 8
          const can = sight ? fresh : fresh.filter((cl) => (cl === shrubs) !== by)
          if (!can.length) continue
          const cl = pick(fr, can)
          const yaw = by ? ly + (fr() - 0.5) * 0.3 : fr() * Math.PI * 2
          let n = 0
          for (const [f, du, dv, rad, sc] of cl) {
            const [pu, pv] = toUV(u, v, yaw, du, dv)
            if (putFree(f, pu, pv, yaw + (by ? (fr() - 0.5) * 0.3 : fr() * 0.8), rad, sc ? { s: sc } : {})) n++
          }
          if (n) break
        }
      }
    }
  }

  // =========================================================================================================
  // THE RAILWAY (train.md §4.4, §4.7, §4.8). The ring line crosses the avenue at u 277.5 (θ 180) and Hollyberry halt
  // stands beside it at θ 188.96–196.14, d +1.7…+8. Everything above is laid out as it stood before the line came, so
  // that nothing else in the village moves (each pass draws from its own stream and steers round what is already
  // placed), and the line takes its corridor here:
  // - the two cottages it displaced are rebuilt off it with their gardens (cottage-a 14 m on, past the line; cottage-e
  //   2.5 m out, its lean-to clear of the halt's reserve), and the sleigh carriage beside cottage-e 2.8 m on;
  // - the lane from the halt's ramp foot to the ring lane round the plaza;
  // - whatever those new footprints and lanes cover goes;
  // - then whatever stands within 6 m of the line or in the halt's reserve (out to d 11 behind the platform) goes, as
  //   the two garden rooms the line runs through went above.
  // The crossing on the avenue (flush deck, ground lamps, bollards) and the halt itself are the rail feature's.
  {
    const f0 = feet.length, s0 = segs.length
    const m = mark()
    sleighCarriage(302.3, 53.5)
    rowHouses.forEach((h, i) => {
      if (h.to === undefined) return
      const nh = rowHouse(h.f, h.to, h.side, true)
      if (nh) garden(nh, rng(2770 + i), true)
    })
    const HALT_LANE: V2[] = [[281, 45], [294.5, 29.2]]
    lane(HALT_LANE, 2.6, '#e2d6bd', 0.08, false)
    segs.push({ au: HALT_LANE[0][0], av: HALT_LANE[0][1], bu: HALT_LANE[1][0], bv: HALT_LANE[1][1], hw: 1.3 })
    const fresh = new Set(since(m))
    const newFeet = feet.slice(f0), newSegs = segs.slice(s0)
    /** whether a circle of radius r round world (x, z) reaches the new footprints or lanes */
    const under = (x: number, z: number, r: number) => {
      for (const f of newFeet) {
        const dx = x - f.x, dz = z - f.z
        if (Math.abs(dx * f.c - dz * f.s) < f.hx + r && Math.abs(dx * f.s + dz * f.c) < f.hz + r) return true
      }
      const u = z, v = -x
      for (const g of newSegs) {
        const du = g.bu - g.au, dv = g.bv - g.av, l2 = du * du + dv * dv || 1
        const t = Math.max(0, Math.min(1, ((u - g.au) * du + (v - g.av) * dv) / l2))
        if ((g.au + du * t - u) ** 2 + (g.av + dv * t - v) ** 2 < (g.hw + r) ** 2) return true
      }
      return false
    }
    // (the world boxes of the items that go: a collider standing inside one goes with it)
    const goneBoxes: [number, number, number, number][] = []
    for (const [f, list] of Object.entries(items) as [Fam, Item[]][]) {
      const b = famBox(f)
      const lb = [b.min.x, b.max.x, b.min.z, b.max.z] as const
      for (const it of list) {
        if (dropped.has(it)) continue
        const sx = it.sx ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1
        // (its footprint's box in world space, a little over for tilts, sampled as the rail's conflict check samples it)
        if ((!fresh.has(it) && under(it.x, it.z, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5 * Math.max(sx, sz))) || !itemClear(it, lb)) {
          dropped.add(it)
          goneBoxes.push(itemBox(it, lb))
        }
      }
    }
    for (const sh of shapes) {
      if (dropped.has(sh)) continue
      const ext = sh.kind === 'box' ? Math.hypot(sh.hx, sh.hz) : sh.r
      if (!fresh.has(sh) && under(sh.x, sh.z, ext)) dropped.add(sh)
      else if (goneBoxes.some(([x0, z0, x1, z1]) => sh.x >= x0 && sh.x <= x1 && sh.z >= z0 && sh.z <= z1)) dropped.add(sh)
    }
    for (const p of smoke) if (!railClear(p[0], p[2])) dropped.add(p)
    const keep = <T,>(a: T[]) => {
      let j = 0
      for (const o of a) if (!dropped.has(o as object)) a[j++] = o
      a.length = j
    }
    for (const [f, list] of Object.entries(items) as [Fam, Item[]][]) {
      keep(list)
      if (!list.length) delete items[f]
    }
    keep(shapes)
    keep(pieces)
    keep(lanes)
    keep(smoke)
  }

  // =========================================================================================================
  // COLLIDERS for whatever stands 0.8 m or taller and hasn't got one yet, as far as the sector's budget goes: first
  // everything from 1.25 m up, then the clutter below it (benches, hay bales, barrels, crates, carts, small snowmen),
  // each nearest the lanes first. The hedges and pickets have theirs above; the bushes, candy canes, lanterns, ground
  // lights, gumdrops, sleds, gift piles, the slalom pennants on the hill and the fliers stay ghosts, and so do the
  // Advent wreath and the chopping blocks (their bulk is under 0.7 m: only the candles and the axe reach higher),
  // anything toppled over, and anything in the rail's way.

  {
    // (the budget counts every shape, 1,100 in all: the gates, porches, field runs, hedges and picket fences above
    // bring the sector to 742, which leaves this pass 358: all 150 from 1.25 m up and 208 of the 217 below, all but
    // the 9 farthest from the lanes)
    const CAP = 1100
    const covered = (x: number, z: number, rad: number) => {
      for (const s of shapes) {
        if (s.kind !== 'box') {
          if ((s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + rad) ** 2) return true
          continue
        }
        const c = Math.cos(s.ry ?? 0), sn = Math.sin(s.ry ?? 0), dx = x - s.x, dz = z - s.z
        if (Math.abs(dx * c - dz * sn) < s.hx + rad && Math.abs(dx * sn + dz * c) < s.hz + rad) return true
      }
      return false
    }
    const TRUNK: Partial<Record<Fam, number>> = { 'snow-firs': 0.35, firs: 0.4, 'farm-firs': 0.3, birches: 0.2, 'small-trees': 0.3 }
    // figures whose arms or sweet reach well out past a round body or a stick get a cylinder round that alone (its
    // radius at scale 1: the snowmen's bottom ball and the scarecrow's coat a little inside the drawn ones)
    const BODY: Partial<Record<Fam, number>> = {
      'snowmen-big': 0.48, 'snowmen-mid': 0.41, 'snowmen-small': 0.24,
      scarecrows: 0.2, lollipops: 0.05, 'lollipops-b': 0.05,
    }
    // and the square ones a box, not the round cylinder the rest get when they're about as deep as they're wide
    const BOXY = new Set<Fam>(['hay-bales', 'crates', 'gingerbread', 'hand-carts'])
    // (a hand cart's box spans its body alone, local z -0.8 to 0.8, not the two thin handle rods reaching 0.9 m on
    // behind it)
    const DEPTH: Partial<Record<Fam, [number, number]>> = { 'hand-carts': [-0.8, 0.8] }
    const GHOSTS = new Set<Fam>([
      'pennants', 'hedges', 'pickets', 'holly-bushes', 'red-bushes', 'candy-canes', 'snow-lanterns', 'ground-lights',
      'gumdrops', 'sleds', 'gift-piles', 'advent-wreaths', 'chopping-blocks',
    ])
    // (how far up an item's own up stays: the y of its rotated up axis in three.js's XYZ order; toppled props lie flat)
    const upright = (it: Item) => {
      const rx = it.rx ?? 0, ry = it.ry ?? 0, rz = it.rz ?? 0
      return Math.cos(rx) * Math.cos(rz) - Math.sin(rx) * Math.sin(rz) * Math.sin(ry) > 0.95
    }
    const cand: [number, number, Fam, Item][] = []
    for (const [f, list] of Object.entries(items) as [Fam, Item[]][]) {
      if (f.startsWith('air') || GHOSTS.has(f)) continue
      const top = famBox(f).max.y
      for (const it of list) {
        // (clutter at a lane's edge or backed against a fence still gets one: it is skipped only well into a lane, or
        // where a collider already stands under it)
        const u = it.z, v = -it.x, h = top * (it.sy ?? it.s ?? 1), low = h < 1.25
        if (h < 0.8 || (!TRUNK[f] && !upright(it)) || Math.hypot(u, v) > 556 || inPlaza(u, v)) continue
        if (onLane(u, v, low ? -0.5 : 0) || covered(it.x, it.z, low ? 0 : 0.3)) continue
        cand.push([low ? 1 : 0, nearLane(u, v)[1], f, it])
      }
    }
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    // (a collider stands from the item's base to its drawn top)
    for (const [, , f, it] of cand) {
      if (shapes.length >= CAP) break
      if (covered(it.x, it.z, 0.1)) continue
      const bb = famBox(f)
      const sx = it.sx ?? it.s ?? 1, sy = it.sy ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1
      const hh = Math.min(bb.max.y * sy, 2.4) / 2
      const tr = TRUNK[f], body = BODY[f]
      if (tr) {
        const r = tr * (it.s ?? 1) + 0.08
        if (!nearRail(it.x, it.z, r)) shapes.push({ kind: 'cyl', x: it.x, y: it.y + hh, z: it.z, r, hh })
        continue
      }
      if (body) {
        const r = body * (it.s ?? 1)
        if (!nearRail(it.x, it.z, r)) shapes.push({ kind: 'cyl', x: it.x, y: it.y + hh, z: it.z, r, hh })
        continue
      }
      const [z0, z1] = DEPTH[f] ?? [bb.min.z, bb.max.z]
      const hx = Math.max(0.12, ((bb.max.x - bb.min.x) / 2) * sx * 0.85), hz = Math.max(0.12, ((z1 - z0) / 2) * sz * 0.85)
      const cx = ((bb.max.x + bb.min.x) / 2) * sx, cz = ((z1 + z0) / 2) * sz
      const ry = it.ry ?? 0, c = Math.cos(ry), sn = Math.sin(ry)
      const x = it.x + cx * c + cz * sn, z = it.z - cx * sn + cz * c
      if (!BOXY.has(f) && Math.max(hx, hz) < 1.5 * Math.min(hx, hz)) {
        const r = Math.max(hx, hz)
        if (!nearRail(x, z, r)) shapes.push({ kind: 'cyl', x, y: it.y + hh, z, r, hh })
      } else if (!nearRail(x, z, Math.hypot(hx, hz))) shapes.push({ kind: 'box', x, y: it.y + hh, z, hx, hy: hh, hz, ry })
    }
  }

  // =========================================================================================================
  // THE BACKDROP: farmsteads on their shelves, the tree farm, hay bales, the far church (placed above)

  for (let i = 0; i < FARMS.length; i++) {
    const f = FARMS[i]
    const yaw = yawTo(f.u, f.v, 330, 0) + (i % 2 ? 0.25 : -0.2)
    put('farmsteads', f.u, f.v, yaw, { free: true, y: gh(f.u, f.v) - 0.1 })
    const [x, z] = toWorld(f.u, f.v, yaw, 2.6, -1)
    smoke.push([x, gh(f.u, f.v) + 7.8, z])
  }
  {
    const fr = rng(515)
    for (const b of TREE_FARM) {
      for (let u = b.u0; u <= b.u1; u += 6.5) {
        for (let v = b.v0; v <= b.v1; v += 5.5) {
          const cu = u + (fr() - 0.5) * 1.2, cv = v + (fr() - 0.5) * 1.2
          const sc = 0.8 + fr() * 0.5, ry = fr() * 6
          if ([...FARMS, CHURCH].some((f) => (f.u - cu) ** 2 + (f.v - cv) ** 2 < 21 * 21)) continue
          put('farm-firs', cu, cv, ry, { free: true, s: sc, y: gh(cu, cv) - 0.2 })
        }
      }
    }
  }

  // =========================================================================================================
  // SKY: birds wheeling over the village

  const birds: Critters['birds'] = [
    { x: -20, y: 46, z: 230, r: 26 },
    { x: 30, y: 52, z: 380, r: 34 },
    { x: -40, y: 40, z: 450, r: 22 },
  ]

  return {
    items,
    pieces,
    shapes,
    lanes,
    discs,
    ice,
    signs,
    rejects,
    critters: {
      reindeer,
      wander: { x: -26, z: 396, rx: 6, rz: 9 },
      robins,
      ducks: { x: -duckV, y: pondY + 0.03, z: duckU, r: 1.1 },
      skaters: { x: -rink.v, y: rinkY + 0.05, z: rink.u, r: 4.2 },
      cats,
      dog,
      birds,
      smoke,
      steam,
      conveyor: conveyorOf(SITE.workshop.u, SITE.workshop.v, wsYaw, wsY),
      runs,
      carousel: [0, carY + 0.6, carU],
    },
  }

  // ---------------------------------------------------------------------------------------------------------
  // local helpers that need the closure

  function festoon(a: V2, b: V2, h: number) {
    const [ax, az] = W(a[0], a[1]), [bx, bz] = W(b[0], b[1])
    const ya = gh(a[0], a[1]) + h, yb = gh(b[0], b[1]) + h
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
    ;(items['air-lanterns'] ??= []).push({ x: (ax + bx) / 2, y: (ya + yb) / 2, z: (az + bz) / 2, ry: Math.atan2(-dz, dx), rz: Math.atan2(yb - ya, len), sx: Math.hypot(len, yb - ya) / 10, sy: Math.min(1, len / 12), sz: 1 })
  }
}

/** world placement of a sign's lettering on a board at local (lx, ly, lz) of something at (u, v) turned by yaw */
function signAt(u: number, v: number, yaw: number, y0: number, lx: number, ly: number, lz: number) {
  const [x, z] = toWorld(u, v, yaw, lx, lz)
  return { x, y: y0 + ly, z, ry: yaw }
}

/** the workshop conveyor's ends (world), from the landmark's local frame */
function conveyorOf(u: number, v: number, yaw: number, y0: number): { a: V3; b: V3 } {
  const [ax, az] = toWorld(u, v, yaw, 6.25, 1.0)
  const [bx, bz] = toWorld(u, v, yaw, 6.2 + 5.2, 1.0)
  return { a: [ax, y0 + 2.28, az], b: [bx, y0 + 2.28 - 1.45, bz] }
}

/** a landmark's local bounding box (x and z extents) over all its layers */
class THREE_Box {
  x0 = Infinity
  x1 = -Infinity
  z0 = Infinity
  z1 = -Infinity
  constructor(b: Built) {
    for (const g of [b.snow, b.bare, b.glow]) {
      if (!g) continue
      if (!g.boundingBox) g.computeBoundingBox()
      const bb = g.boundingBox!
      this.x0 = Math.min(this.x0, bb.min.x)
      this.x1 = Math.max(this.x1, bb.max.x)
      this.z0 = Math.min(this.z0, bb.min.z)
      this.z1 = Math.max(this.z1, bb.max.z)
    }
  }
}

let cache: Layout | null = null
/** The village layout (built on first use). */
export const villageLayout = () => (cache ??= buildLayout())
