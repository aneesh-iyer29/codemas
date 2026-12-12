/**
 * Where everything in Rail Valley goes. One deterministic pass places the landmarks, the rolling stock, the
 * lineside furniture, the buildings and vignettes, the critters and the ground clutter that fills every 15 m
 * cell of the wedge, and collects instances, colliders, smoke sources and animated bits.
 *
 * Static one-offs (landmarks, buildings, the parked trains, vignette pieces) are baked straight into a few
 * merged world-space "district" meshes — one solid mesh per district plus one shared mesh for every lit
 * window and lamp — so the whole valley stays within its draw-call budget. Repeated things (trees, fences,
 * poles, clutter, critters) stay instanced families.
 *
 * Positions are planned in the sector frame (u outward, v clockwise; see biomes/station.ts) and converted to
 * world coordinates as they are placed.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { railBlocked, trackCoords } from '../../rail/route'
import { groundHeight, rng } from '../../shape'
import { sectorOffset } from '../frame'
import { slopeAt, type Item, type Prop, type Shape } from '../scatter'
import { ALLOTMENTS_SHIFT, BRANCH_TRACK, clearingAt, COTTAGE_1, FIELD_FENCES, FIELD_HEDGE, gullyU, KEEP_CLEAR, KEEP_CLEAR_MOVED, MAIN_CUT, MAIN_TRACK, mainY, PORTAL_FACE_U, railDistance, SLEDGE_HILL, STALLS, TRACKS, TURNTABLE, uOf, vOf, VIADUCT, wX, wZ, YARD_END_U, yardMask, type Track } from '../biomes/station'
import * as P from './props'
import { CABIN_STOVE, COTTAGE_CHIMNEYS, HUT_CHIMNEY, POLE_WIRES } from './props'
import { DOG } from './critters'
import { POSTBOX, NOTICE, PUMP, WREATH, XMAS_TREE, XMAS_STAR_Y } from './more'
import { sleeperItems, SLEEPER_H, trackAt, trackLen, visibleRuns, type Pt } from './track'
import {
  buildPortal,
  buildViaduct,
  chimneyProp,
  coalStageProp,
  headframeProp,
  headframeWheelY,
  magazineProp,
  mineOfficeProp,
  roundhouseProp,
  roundRoofY,
  ROUND,
  sandTowerProp,
  stalledEngineProp,
  tippleProp,
  toWorld,
  trestleProp,
  turntablePitProp,
  waterTowerProp,
  wheelProp,
  windingHouseProp,
  WINDING_STACK,
  yawUV,
} from './landmarks'
import { CAMP, CAMP_FIRE_Y, CROSSING_BOARDS, footbridge, GATE, gatewayProp, transformProp } from './extras'
import { HILL_SIGN, OLD_ENGINE, RUIN, SLEEPER_WALL, snowFortProp, STEP, TREE_SLEDGE, TREE_STACK, TROLLEY_ON_BLOCKS, YARD_CRANE } from './setpieces'
import { POI_KEEP } from './poi'
import type { FamilyBoxes } from './families'

export const FAMS = [
  'pole', 'lamp', 'fence', 'warn', 'milepost',
  'churn', 'crate', 'barrel', 'coal', 'sleeperStack', 'railStack', 'logPile', 'bench', 'oldSleepers', 'oreHeap', 'hayrick', 'brazier',
  'stump', 'tuft', 'scrub', 'scrubDark', 'birch', 'birchClump', 'holly', 'bracken', 'stone', 'drift', 'fallenLog', 'reeds', 'juniper',
  'snowman', 'sledge', 'stag', 'doe', 'sheep', 'sheepGrazing', 'hedge',
  'kerb', 'snowballs', 'snowFence', 'snowPole', 'youngFir',
  'crow', 'pigeon', 'rabbit',
] as const
export type Fam = (typeof FAMS)[number]

export type Pose = { x: number; y: number; z: number; ry: number }

/** The map from where a piece stands now (pose `now`) back to where it stood (pose `was`), for buildLayout's `moved`. */
function rigidMove(now: Pose, was: Pose) {
  const pt = (x: number, z: number): [number, number] => {
    const [lx, lz] = toWorld(0, 0, -now.ry, x - now.x, z - now.z)
    return toWorld(was.x, was.z, was.ry, lx, lz)
  }
  const pose = (q: Pose): Pose => {
    const [x, z] = pt(q.x, q.z)
    return { x, z, y: q.y, ry: q.ry - now.ry + was.ry }
  }
  return { pt, pose }
}
export type Smoke = { x: number; y: number; z: number; n: number; rise: number; size: number; color: string; speed: number }
export type District = { name: string; geo: THREE.BufferGeometry; shadow: boolean }
export type Runner = { x: number; z: number; r: number; w: number; ph: number }

export type Layout = {
  items: Record<Fam, Item[]>
  colliders: Shape[]
  /** merged world-space meshes of the static one-offs, one per district */
  districts: District[]
  /** every lit window, lamp and signal lens of the districts, merged */
  glow: THREE.BufferGeometry | null
  /** sleepers on the ground, and those on the viaduct deck (drawn as their own set) */
  sleepers: Item[]
  bridgeSleepers: Item[]
  narrow: Pt[][]
  /** short standard-gauge stubs off the network (the old milk siding, the trolley set-off) */
  stubs: Pt[][]
  /** the spoke path from the clearing to the station forecourt, the village lane, the frozen stream */
  path: [number, number][]
  lane: [number, number][]
  stream: [number, number][]
  /** sledge runs down the sledging hill (drawn like the path) */
  sledgeRuns: [number, number][][]
  wires: THREE.BufferGeometry
  smoke: Smoke[]
  turntable: Pose
  wheel: Pose
  fire: [number, number, number]
  gate: Pose
  star: [number, number, number]
  fly: { x: number; y: number; z: number; r: number; w: number; ph: number }[]
  hares: Runner[]
  foxes: Runner[]
  shunterSmoke: Smoke
  /** where the baked buildings and bigger set pieces stand (the biome's KEEP_CLEAR keeps the shared pines off) */
  sites: { x: number; z: number; r: number }[]
}

const DEG = Math.PI / 180
const HOUR = 5
const POI_X = wX(330, 0), POI_Z = wZ(330, 0)
const STEAM = '#f2f2f4', SMOKE = '#cfcccb', COALSMOKE = '#8f8a88'
const PAL_MUSTARD = '#c79a2e'

const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz || 1
  let t = ((x - ax) * sx + (z - az) * sz) / l2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(x - ax - sx * t, z - az - sz * t)
}
const lineDist = (x: number, z: number, pts: [number, number][]) => {
  let d = Infinity
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
  return d
}
/** the track point with s > sMin nearest to outward distance u */
const sAtU = (tr: Track, u: number, sMin = 0) => {
  let best = tr.pts[0]
  for (const q of tr.pts) if (q.s >= sMin && Math.abs(q.u - u) < Math.abs(best.u - u)) best = q
  return best.s
}

/** The station sector's layout. Given the families' boxes (families.ts) it also takes out everything that reaches into
 * Codemas Central's footprint or within 6 m of the ring line, as the rail survey measures (the pass at the end); without
 * them, everything else as it is, for the test that shows the pass takes out nothing more. */
export function buildLayout(boxes?: FamilyBoxes): Layout {
  const items = Object.fromEntries(FAMS.map((f) => [f, [] as Item[]])) as Record<Fam, Item[]>
  const colliders: Shape[] = []
  const reserved: { x: number; z: number; r: number }[] = []
  const cells = new Map<number, Set<string>>()
  const smoke: Smoke[] = []

  // ------------------------------------------------------------------------------------------------------
  // helpers

  const cellKey = (x: number, z: number) => {
    const u = uOf(x, z), v = vOf(x, z)
    return Math.floor((u - 102) / 15) * 100 + Math.floor((v + 150) / 15)
  }
  /** what the census will see in each 15 m cell (instances count where they stand, a district once at its centre) */
  const tally = (x: number, z: number, fam: string) => {
    const k = cellKey(x, z)
    let s = cells.get(k)
    if (!s) cells.set(k, (s = new Set()))
    s.add(fam)
  }
  type Opt = { y?: number; ry?: number; rx?: number; rz?: number; s?: number; sx?: number; sy?: number; sz?: number; color?: string; sink?: number }
  /**
   * Set while a piece the ring railway moved is built (train.md §4.6: the first cottage, the allotments): it maps
   * where the piece's parts stand now back to where they stood. The tally, the keep-outs and the district census
   * take the old places, so every free-ground test and the fill below draw exactly as they did before the move.
   */
  let moved: { pt: (x: number, z: number) => [number, number]; pose: (q: Pose) => Pose } | null = null
  /** the items a moved piece added (the clean-up at the end leaves them be) */
  const movedItems = new Set<Item>()
  const add = (fam: Fam, x: number, z: number, o: Opt = {}) => {
    const { sink = 0.05, y, ...rest } = o
    const it: Item = { x, z, y: y ?? groundHeight(x, z) - sink, ...rest }
    items[fam].push(it)
    if (moved) movedItems.add(it)
    const [tx, tz] = moved ? moved.pt(x, z) : [x, z]
    tally(tx, tz, fam)
  }
  const reserve = (x: number, z: number, r: number) => {
    const [tx, tz] = moved ? moved.pt(x, z) : [x, z]
    reserved.push({ x: tx, z: tz, r })
  }
  // the station's outer pieces (pines, the inn, the tree lot, the platelayers' hut...): POI-local x is v, z is 330 - u
  for (const k of POI_KEEP) reserve(wX(330 - k.z, k.x), wZ(330 - k.z, k.x), k.r)
  const box = (x: number, z: number, y0: number, hx: number, hy: number, hz: number, ry = 0) => colliders.push({ kind: 'box', x, y: y0 + hy, z, hx, hy, hz, ry })
  const cyl = (x: number, z: number, y0: number, r: number, hh: number) => colliders.push({ kind: 'cyl', x, y: y0 + hh, z, r, hh })
  // props made solid (crates of 1 m and more, benches, braziers, signs and posts, log piles, stones of 1 m and more):
  // none within 6 m of the line's centreline, in a halt's reserve or in Central's footprint, as the rail survey
  // measures them (the shape's reach out from its centre, plus half a metre to spare), nor within 34 m of (252, 0),
  // which Central lays out
  const tc = { s: 0, d: 0 }
  const solidOK = (x: number, z: number, reach: number) => {
    if (Math.hypot(uOf(x, z) - 252, vOf(x, z)) < 34 || railBlocked(x, z, reach + 0.5)) return false
    trackCoords(x, z, tc)
    return Math.abs(tc.d) - reach >= 6.5
  }
  const solidBox = (x: number, z: number, y0: number, hx: number, hy: number, hz: number, ry = 0) => {
    if (solidOK(x, z, Math.hypot(hx, hz))) box(x, z, y0, hx, hy, hz, ry)
  }
  // Codemas Central (train.md §4.6, build-central.md item 9): nothing of the sector stands in its footprint or within 6 m
  // of the ring line's centreline, which runs through the sector beside it, measured the way `__codemas.rail.
  // conflicts(6)` measures. The pieces built below that stood there are ghosts (the census still counts them and their
  // keep-outs stay, so the fill lands where it always has), and given the families' boxes the pass at the end takes out
  // every item, collider, fence panel, wire and perched crow that reaches in.
  /** a point the survey reports: within 6 m of the centreline, or in the rail's keep-out or Central's footprint */
  const inRail = (x: number, z: number) => {
    if (railBlocked(x, z, 0)) return true
    trackCoords(x, z, tc)
    return Math.abs(tc.d) < 6
  }
  /** an xz box the survey reports: any of its corners, edge midpoints or centre in the rail's keep-out or Central's
   * footprint, or the nearest of them within 6 m of the centreline (or the box straddling it) */
  const boxInRail = (x0: number, z0: number, x1: number, z1: number) => {
    let best = Infinity, sign = 0
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= 2; j++) {
        const x = x0 + ((x1 - x0) * i) / 2, z = z0 + ((z1 - z0) * j) / 2
        if (railBlocked(x, z, 0)) return true
        trackCoords(x, z, tc)
        const sg = Math.sign(tc.d)
        if (sign && sg && sg !== sign) return true
        if (sg) sign = sg
        best = Math.min(best, Math.abs(tc.d))
      }
    return best < 6
  }
  /** a collider the survey reports, by its centre and its reach (a box's half-diagonal, however it is turned) */
  const shapeInRail = (c: Shape) => {
    const ext = c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.r
    trackCoords(c.x, c.z, tc)
    return Math.abs(tc.d) - ext < 6 || railBlocked(c.x, c.z, ext)
  }
  /** each solid prop's collider at scale 1, inside its drawn shape and under its top (box: half-sizes along the prop's
   * own axes; cyl: radius and half-height), standing on the item's base. Clutter under about 1 m gets none (MASTER
   * rule 8): the drums (0.9 m), churns (0.84 m), fallen logs (0.36 m, under the walker's step) and the sleeper and rail
   * stacks have no entry, and a crate keeps its box only where its top stands 1 m or more over the ground */
  const SOLID: Partial<Record<Fam, { box?: [number, number, number]; cyl?: [number, number] }>> = {
    crate: { box: [0.46, 0.48, 0.46] },
    bench: { box: [0.9, 0.45, 0.3] },
    brazier: { cyl: [0.3, 0.6] },
    warn: { box: [0.26, 1.12, 0.08] }, // the pole, and as far out as the board (1.27 m up and higher) meets a walker
    milepost: { box: [0.2, 0.56, 0.06] },
    snowPole: { cyl: [0.06, 0.87] },
    snowman: { cyl: [0.5, 1] },
    logPile: { box: [1.43, 0.8, 2.0] }, // out to the end posts and up to their tops
  }
  const solid = (fam: Fam, x: number, z: number, y0: number, s = 1, ry = 0) => {
    const c = SOLID[fam]
    if (fam === 'crate' && c?.box && y0 + 2 * c.box[1] * s - groundHeight(x, z) < 1) return
    if (c?.box) solidBox(x, z, y0, c.box[0] * s, c.box[1] * s, c.box[2] * s, ry)
    else if (c?.cyl && solidOK(x, z, c.cyl[0] * s)) cyl(x, z, y0, c.cyl[0] * s, c.cyl[1] * s)
  }
  /** add() with the prop's collider */
  const addSolid = (fam: Fam, x: number, z: number, o: Opt = {}) => {
    add(fam, x, z, o)
    solid(fam, x, z, items[fam][items[fam].length - 1].y, o.s, o.ry)
  }
  const poseUV = (u: number, v: number, ry: number, sink = 0.05): Pose => {
    const x = wX(u, v), z = wZ(u, v)
    return { x, z, y: groundHeight(x, z) - sink, ry }
  }
  const poseXZ = (x: number, z: number, ry: number, sink = 0.05): Pose => ({ x, z, y: groundHeight(x, z) - sink, ry })
  /** a point given in a pose's local frame, in world coordinates */
  const at = (q: Pose, lx: number, ly: number, lz: number): [number, number, number] => {
    const [x, z] = toWorld(q.x, q.z, q.ry, lx, lz)
    return [x, q.y + ly, z]
  }
  const xz = (q: Pose, lx: number, lz: number) => toWorld(q.x, q.z, q.ry, lx, lz)
  /** a smoke source: big plumes (size >= 0.6) get a few large soft billows, stoves and fires a thin wisp of three */
  const puff = (pt: [number, number, number], o: Partial<Omit<Smoke, 'x' | 'y' | 'z'>> = {}) => {
    const size = o.size ?? 0.6, big = size >= 0.6
    smoke.push({
      x: pt[0],
      y: pt[1],
      z: pt[2],
      n: big ? Math.max(4, Math.round((o.n ?? 5) * 0.6)) : 3,
      rise: (o.rise ?? 5) * (big ? 0.95 : 0.8),
      size: size * (big ? 1.45 : 1.35),
      color: o.color ?? SMOKE,
      speed: (o.speed ?? 0.12) * (big ? 0.85 : 1),
    })
  }
  const placeAt = (fam: Fam, q: Pose, o: Opt = {}) => add(fam, q.x, q.z, { y: q.y, ry: q.ry, ...o })
  const placeSolid = (fam: Fam, q: Pose, o: Opt = {}) => addSolid(fam, q.x, q.z, { y: q.y, ry: q.ry, ...o })

  // baking one-offs into district meshes
  const buckets = new Map<string, THREE.BufferGeometry[]>()
  const glowParts: THREE.BufferGeometry[] = []
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color()
  const bakeGeo = (geo: THREE.BufferGeometry, tint: THREE.Color | null) => {
    const c = geo.clone()
    c.applyMatrix4(_m)
    if (tint) {
      const a = c.getAttribute('color') as THREE.BufferAttribute
      for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * tint.r, a.getY(i) * tint.g, a.getZ(i) * tint.b)
    }
    return c
  }
  type BakeOpt = { rx?: number; rz?: number; s?: number; color?: string }
  const sites: Layout['sites'] = []
  /** how far a prop reaches from its origin on the ground (0 for anything under a metre tall), per geometry */
  const reachOf = new WeakMap<THREE.BufferGeometry, number>()
  /** each district's extent as the census knows it: where its pieces stood before the ring railway moved some and
   * took some up (a piece added for the railway counts nowhere), so its one tally lands where it always did */
  const censusBox = new Map<string, THREE.Box3>()
  const census = (district: string, g: THREE.BufferGeometry) => {
    g.computeBoundingBox()
    let b = censusBox.get(district)
    if (!b) censusBox.set(district, (b = new THREE.Box3()))
    b.union(g.boundingBox!)
  }
  /** the census entry of a prop at a pose, without building it */
  const ghost = (district: string, prop: Prop, q: Pose, o: BakeOpt = {}) => {
    if (!prop.solid) return
    const s = o.s ?? 1
    _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e.set(o.rx ?? 0, q.ry, o.rz ?? 0, 'YXZ')), _s.set(s, s, s))
    const g = bakeGeo(prop.solid, null)
    census(district, g)
    g.dispose()
  }
  /** bake a built prop at a pose into a district (its glowing parts go to the shared glow mesh); `counted` is false
   * for a piece the ring railway added */
  const one = (district: string, prop: Prop, q: Pose, o: BakeOpt = {}, counted = true) => {
    if (counted && moved) ghost(district, prop, moved.pose(q), o)
    const s = o.s ?? 1
    _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e.set(o.rx ?? 0, q.ry, o.rz ?? 0, 'YXZ')), _s.set(s, s, s))
    const tint = o.color ? _c.set(o.color) : null
    let b = buckets.get(district)
    if (!b) buckets.set(district, (b = []))
    if (prop.solid) {
      const g = bakeGeo(prop.solid, tint)
      b.push(g)
      if (counted && !moved) census(district, g)
      let r = reachOf.get(prop.solid)
      if (r === undefined) {
        prop.solid.computeBoundingBox()
        const bb = prop.solid.boundingBox!
        r = bb.max.y > 1 ? Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) : 0
        reachOf.set(prop.solid, r)
      }
      if (district !== 'backdrop' && r * s >= 1 && r * s <= 14) sites.push({ x: q.x, z: q.z, r: r * s })
    }
    if (prop.glow) glowParts.push(bakeGeo(prop.glow, tint))
  }

  /** instance rotation (XYZ order) for a prop yawed by ry and then tilted in its own frame by rx, rz */
  const _e2 = new THREE.Euler()
  const tilted = (ry: number, rx: number, rz = 0) => {
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'))
    _e2.setFromQuaternion(_q, 'XYZ')
    return { rx: _e2.x, ry: _e2.y, rz: _e2.z }
  }

  // merged fence colliders: consecutive panels become one long box
  type Panel = { x: number; z: number; ry: number }
  const fenceRuns: Panel[][] = []
  let fenceCur: Panel[] = []
  const panel = (x: number, z: number, ry: number) => fenceCur.push({ x, z, ry })
  const breakRun = () => {
    if (fenceCur.length) fenceRuns.push(fenceCur)
    fenceCur = []
  }

  // the lane: from the spoke path round the village fringe, over the farm crossing to the gully rim
  const crossS = sAtU(MAIN_TRACK, 362, 150)
  const X = trackAt(MAIN_TRACK, crossS)
  const laneUV: [number, number][] = [[257, 2.2], [270, 12], [284, 27], [300, 41], [318, 53], [336, 60], [X.u, X.v], [376, 38], [390, 22], [400, 6], [406, -5]]
  const lane = laneUV.map(([u, v]) => [wX(u, v), wZ(u, v)] as [number, number])
  const laneLen: number[] = [0]
  for (let i = 1; i < lane.length; i++) laneLen.push(laneLen[i - 1] + Math.hypot(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]))
  const laneAt = (s: number) => {
    let i = 1
    while (i < lane.length - 1 && laneLen[i] < s) i++
    const [ax, az] = lane[i - 1], [bx, bz] = lane[i]
    const l = laneLen[i] - laneLen[i - 1]
    const t = Math.max(0, Math.min(1, (s - laneLen[i - 1]) / l))
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / l, dz: (bz - az) / l }
  }
  // the lane as drawn: its first stretch, from the spoke path, ran through what is now Codemas Central, so it starts
  // 2.5 m past (300, 41), clear of the footprint beside the platforms' far end. The village still stands along `lane`
  const laneDrawn: [number, number][] = (() => {
    const p = laneAt(laneLen[3] + 2.5)
    return [[p.x, p.z], ...lane.slice(4)]
  })()
  /** a point beside the lane, `off` m toward the village (+v) side */
  const laneSide = (s: number, off: number) => {
    const l = laneAt(s)
    let nx = -l.dz, nz = l.dx
    if (nx * wX(0, 1) + nz * wZ(0, 1) < 0) {
      nx = -nx
      nz = -nz
    }
    return { x: l.x + nx * off, z: l.z + nz * off, nx, nz }
  }

  // narrow-gauge mine tramways
  const ngLine = (uv: [number, number][]): Pt[] => {
    const out: Pt[] = []
    for (let i = 0; i < uv.length - 1; i++) {
      const [ua, va] = uv[i], [ub, vb] = uv[i + 1]
      const ax = wX(ua, va), az = wZ(ua, va), bx = wX(ub, vb), bz = wZ(ub, vb)
      const l = Math.hypot(bx - ax, bz - az)
      const n = Math.max(1, Math.round(l))
      for (let k = 0; k <= n; k++) {
        if (k === n && i < uv.length - 2) continue
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n
        out.push({ x, z, y: groundHeight(x, z) - 0.02, dx: (bx - ax) / l, dz: (bz - az) / l })
      }
    }
    return out
  }
  const narrow = [ngLine([[509.5, -63.4], [509.5, -55.4]]), ngLine([[507.6, -70], [504, -73], [500.2, -77], [497, -81.5], [494.6, -86.5]])]
  const ngPts = narrow.map((l) => l.map((q) => [q.x, q.z] as [number, number]))
  /** short standard-gauge stubs, bedded a little into the snow */
  const stubs: Pt[][] = []
  const stub = (uv: [number, number][]) => {
    const pts = ngLine(uv).map((q) => ({ ...q, y: q.y - 0.05 }))
    stubs.push(pts)
    return pts
  }

  // the spoke path, from the clearing's ring path out to Codemas Central's forecourt, whose paving begins at u 200
  const path: [number, number][] = [100, 160, 199.8].map((u) => [wX(u, 0), wZ(u, 0)])

  const OFFMAX = 14.2 * DEG
  const isFree = (x: number, z: number, pad = 0, o: { rail?: number; lane?: number; poi?: number } = {}) => {
    const r = Math.hypot(x, z)
    if (r < 107 + pad || r > 549) return false
    if (Math.abs(sectorOffset(HOUR, x, z)) > OFFMAX - pad / r) return false
    const u = uOf(x, z), v = vOf(x, z)
    if (u < 326 && Math.abs(v) < 3.4 + pad) return false
    if (Math.hypot(x - POI_X, z - POI_Z) < (o.poi ?? 50) + pad) return false
    if (railDistance(x, z) < (o.rail ?? 3.4) + pad) return false
    if (lineDist(x, z, lane) < (o.lane ?? 2.4) + pad) return false
    for (const l of ngPts) if (lineDist(x, z, l) < 1.4 + pad) return false
    for (const c of reserved) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + pad
      if (dx * dx + dz * dz < rr * rr) return false
    }
    return true
  }
  /** free and outside the places kept open on purpose (for trees and tall bushes) */
  const isOpen = (x: number, z: number, pad = 0) => isFree(x, z, pad) && clearingAt(uOf(x, z), vOf(x, z)) > 0.6

  // ------------------------------------------------------------------------------------------------------
  // rolling stock and track furniture (all baked into the yard)

  type Car = { prop: Prop; len: number; front: number; b: number; color?: string }
  const CAR = {
    plough: { prop: P.PLOUGH_ENGINE, len: 9.6, front: 5.6, b: 1.6 },
    boxcar: { prop: P.BOXCAR, len: 8.3, front: 4.15, b: 2.7 },
    hopper: { prop: P.HOPPER, len: 7.3, front: 3.65, b: 2.3 },
    tanker: { prop: P.TANKER, len: 7.3, front: 3.65, b: 2.3 },
    flatcar: { prop: P.FLATCAR, len: 8.5, front: 4.25, b: 2.7 },
    caboose: { prop: P.CABOOSE, len: 7.7, front: 3.85, b: 2.0 },
  } satisfies Record<string, Car>
  /** couple cars along a track from s0 (toward increasing s); backward = their fronts face decreasing s */
  const consist = (tr: Track, s0: number, cars: Car[], backward: boolean, district = 'yard-works') => {
    const poses: Pose[] = []
    let s = s0
    for (const c of cars) {
      const o = backward ? s + c.front : s + c.len - c.front
      const a = trackAt(tr, o - c.b), b = trackAt(tr, o + c.b)
      let ry = Math.atan2(b.x - a.x, b.z - a.z)
      if (backward) ry += Math.PI
      const q: Pose = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, ry }
      one(district, c.prop, q, { color: c.color })
      const [mx, , mz] = at(q, 0, 0, c.front - c.len / 2)
      box(mx, mz, q.y, 1.45, 2.0, c.len / 2 - 0.15, ry)
      poses.push(q)
      s += c.len + 0.25
    }
    return poses
  }
  const bufferAt = (tr: Track, atStart: boolean, district = 'yard-works') => {
    const L = trackLen(tr)
    const a = trackAt(tr, atStart ? 0.7 : L - 0.7), b = trackAt(tr, atStart ? 3 : L - 3)
    const ry = Math.atan2(b.x - a.x, b.z - a.z)
    one(district, P.BUFFER_STOP, { x: a.x, y: a.y, z: a.z, ry })
    box(a.x, a.z, a.y, 1.4, 0.8, 0.45, ry)
  }
  const signalAt = (tr: Track, s: number, side: 1 | -1, green: boolean, district: string) => {
    const t = trackAt(tr, s)
    const x = t.x - t.dz * side * 2.9, z = t.z + t.dx * side * 2.9
    one(district, green ? P.SIGNAL_GREEN : P.SIGNAL_RED, poseXZ(x, z, Math.atan2(-side * t.dx, -side * t.dz), 0.1))
    cyl(x, z, groundHeight(x, z), 0.25, 3.6)
    reserve(x, z, 1.3)
  }
  const besideTrack = (tr: Track, s: number, off: number) => {
    const t = trackAt(tr, s)
    return { x: t.x - t.dz * off, z: t.z + t.dx * off, t }
  }
  const byId = (id: string) => TRACKS.find((t) => t.id === id)!
  const sidingA = byId('sidingA'), sidingB = byId('sidingB')
  const stallTracks = TRACKS.filter((t) => t.id.startsWith('stall'))

  // the freight train on siding A: snowplough engine at the points end, caboose at the buffers
  const train = consist(sidingA, 4.6, [CAR.plough, { ...CAR.boxcar, color: '#7a2a34' }, { ...CAR.hopper, color: '#5a5450' }, CAR.flatcar, CAR.caboose], true)
  puff(at(train[0], 0, 0.41 + 4.15, 3.0), { n: 9, rise: 7, size: 0.75, color: STEAM, speed: 0.16 })
  // the main yard road: a boxcar by the buffers, two hoppers under the coal stage
  consist(MAIN_TRACK, 17.6, [{ ...CAR.boxcar, color: PAL_MUSTARD }, { ...CAR.hopper, color: '#4e4a48' }, { ...CAR.hopper, color: '#6a5a50' }], false)
  // siding B: a tanker, and the old handcar snowed in at the buffers (the tanker stands 1.6 m further in than it did,
  // clear of the buffer stop where the siding's turnout end, across Central's forecourt corner, was taken up)
  consist(sidingB, 12.1, [{ ...CAR.tanker, color: '#2e2e34' }], false)
  {
    const t = trackAt(sidingB, trackLen(sidingB) - 3.0)
    const ry = Math.atan2(t.dx, t.dz) + 0.04
    one('yard-works', P.HANDCAR, { x: t.x, y: t.y, z: t.z, ry })
    for (const [lx, lz, s] of [[0.9, 0.6, 1.0], [-1.1, -0.4, 0.8], [0.4, -1.3, 0.75], [-0.6, 1.2, 0.7]] as const) {
      const [x, z] = toWorld(t.x, t.z, ry, lx, lz)
      add('drift', x, z, { ry: lx * 3, s, sink: 0.12 })
    }
  }
  bufferAt(MAIN_TRACK, true)
  bufferAt(sidingA, false)
  bufferAt(sidingB, false)
  bufferAt(BRANCH_TRACK, false, 'pithead')
  for (const st of stallTracks) bufferAt(st, false)
  // buffer stops at each end of the stretches the ring railway took up (biomes/station.ts MAIN_CUT): the yard road's at
  // u 226, short of Central's portico, and the heritage platform's two at the inner end of the station straight, track
  // 1's against the standing Express (both without the ballast heap, so they end short of Central's stair tower). They
  // are new, so the census leaves them out. The heritage pair is baked into the village's district, the nearest (its
  // bounding sphere grows from r 84 to 90), so they add no draw and no shadow caster
  for (const tr of TRACKS) {
    const pts = tr.pts
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].cut === pts[i - 1].cut || pts[i].tunnel || pts[i - 1].tunnel) continue
      const end = pts[i].cut ? pts[i - 1] : pts[i], dir = pts[i].cut ? -1 : 1
      const yard = end.u < YARD_END_U + 10
      const s = !yard && tr === MAIN_TRACK ? MAIN_CUT.stop : end.s + dir * 0.7
      const a = trackAt(tr, s), b = trackAt(tr, s + dir * 2.3)
      const ry = Math.atan2(b.x - a.x, b.z - a.z)
      one(yard ? 'yard-works' : 'village', yard ? P.BUFFER_STOP : P.BUFFER_STOP_PLAIN, { x: a.x, y: a.y, z: a.z, ry }, {}, false)
      box(a.x, a.z, a.y, 1.4, 0.8, 0.45, ry)
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the freight yard: coal stage, water tower, sand tower, turntable and roundhouse, signal box

  const cs = poseUV(204, -36.6, yawUV(0, 1), 0.02)
  one('yard-works', coalStageProp(), cs)
  box(cs.x, cs.z, cs.y, 5.3, 2.5, 2.8, cs.ry)
  reserve(...xz(cs, 0, -1.5), 7.5)
  const wt = poseUV(218.5, -37.0, yawUV(0, 1) - Math.PI / 2, 0.02)
  one('yard-works', waterTowerProp(), wt)
  box(wt.x, wt.z, wt.y, 2.75, 5.3, 2.75, wt.ry)
  reserve(wt.x, wt.z, 4.2)
  const st = poseUV(229.5, -34.9, yawUV(0, 1) - Math.PI / 2, 0.02)
  one('yard-works', sandTowerProp(), st)
  box(st.x, st.z, st.y, 1.3, 2.8, 1.3, st.ry)
  reserve(st.x, st.z, 2.6)

  const ttx = wX(TURNTABLE.u, TURNTABLE.v), ttz = wZ(TURNTABLE.u, TURNTABLE.v)
  const turntable: Pose = { x: ttx, y: groundHeight(ttx, ttz), z: ttz, ry: 0 }
  one('yard-works', turntablePitProp(), turntable)
  cyl(ttx, ttz, turntable.y, 1.3, 1.4)
  reserve(ttx, ttz, TURNTABLE.r + 1)
  const rh = roundhouseProp()
  one('yard-works', rh.prop, { ...turntable, ry: 0 })
  colliders.push(...rh.colliders)
  const dirUV = (a: number): [number, number] => [Math.cos(a), Math.sin(a)]
  for (let r = ROUND.r0; r <= ROUND.r1 + 1; r += 3.5)
    for (const a of [STALLS[0] - 8 * DEG, ...STALLS, STALLS[3] + 8 * DEG]) {
      const [du, dv] = dirUV(a)
      reserve(wX(TURNTABLE.u + du * r, TURNTABLE.v + dv * r), wZ(TURNTABLE.u + du * r, TURNTABLE.v + dv * r), 3.2)
    }
  {
    const a = STALLS[1]
    const [du, dv] = dirUV(a)
    const q = poseUV(TURNTABLE.u + du * 14.8, TURNTABLE.v + dv * 14.8, yawUV(-du, -dv), 0)
    one('yard-works', stalledEngineProp(), q)
    const [mx, , mz] = at(q, 0, 0, 0)
    box(mx, mz, q.y, 1.4, 2.0, 4.6, q.ry)
    // its smoke leaves through the stall's smoke jack
    const m = (ROUND.r0 + ROUND.r1) / 2 - 1
    const jx = wX(TURNTABLE.u + du * m, TURNTABLE.v + dv * m), jz = wZ(TURNTABLE.u + du * m, TURNTABLE.v + dv * m)
    puff([jx, turntable.y + 9.4, jz], { n: 6, rise: 6, size: 0.7, color: SMOKE, speed: 0.1 })
    // pigeons on the roof slabs
    const rand = rng(301)
    for (let i = 0; i < 14; i++) {
      const sa = STALLS[i % 4] + (rand() - 0.5) * 14 * DEG
      const r = 10.5 + rand() * 9
      const [pu, pv] = dirUV(sa)
      const x = wX(TURNTABLE.u + pu * r, TURNTABLE.v + pv * r), z = wZ(TURNTABLE.u + pu * r, TURNTABLE.v + pv * r)
      items.pigeon.push({ x, y: turntable.y + roundRoofY(r) - 0.02, z, ry: rand() * Math.PI * 2, s: 1.5 })
    }
  }
  // (the yard signal box, with the dog asleep by its steps, stood inside Codemas Central's waiting room: ghosts)
  const sb = poseUV(258, -15, yawUV(0, -1), 0.05)
  ghost('yard-works', P.SIGNAL_BOX, sb)
  reserve(sb.x, sb.z, 5)
  {
    const [x, , z] = at(sb, -2.2, 0, 2.7)
    ghost('yard-works', DOG, poseXZ(x, z, sb.ry + 2.2, 0.02))
  }
  // yard workers' cabin and the platelayers' hut by the yard throat
  const cab = poseUV(204, -47.6, yawUV(0, 1))
  one('yard-works', P.CABIN, cab)
  box(cab.x, cab.z, cab.y, 2.5, 1.6, 2.1, cab.ry)
  reserve(cab.x, cab.z, 4.2)
  puff(at(cab, CABIN_STOVE[0], CABIN_STOVE[1] + 0.2, CABIN_STOVE[2]), { n: 4, rise: 4, size: 0.4 })
  const hut = poseUV(166.5, -14.5, yawUV(0, 1))
  one('yard-works', P.HUT, hut)
  box(hut.x, hut.z, hut.y, 1.7, 1.6, 2.1, hut.ry)
  reserve(hut.x, hut.z, 3.4)
  puff(at(hut, HUT_CHIMNEY[0], HUT_CHIMNEY[1] + 0.2, HUT_CHIMNEY[2]), { n: 4, rise: 4, size: 0.4 })

  // yard lamps (bracket toward the tracks), levers at the points, stacks and clutter
  for (const [u, v, du, dv] of [[174.5, -36.5, 1, 0.3], [199, -27.7, 0.3, 1], [188, -19.9, 0, -1], [240, -18, 0, -1], [214.5, -45, 0, 1], [226, -44, -0.3, 1]] as const) {
    const q = poseUV(u, v, yawUV(du, dv), 0.08)
    placeAt('lamp', q)
    cyl(q.x, q.z, q.y, 0.2, 2.9)
    reserve(q.x, q.z, 1)
  }
  for (const [u, v, du, dv, d] of [[223.5, -35.2, 0, 1, 'yard-works'], [208.5, -20.6, 0, -1, 'yard-works'], [287.5, -17.6, -0.64, 0.77, 'yard-works'], [476, 66.8, 0, 1, 'junction']] as const) {
    const q = poseUV(u, v, yawUV(du, dv), 0.03)
    // (the turntable spur's lever, at u 287.5, went with the spur: train.md §4.6, and the one at u 208.5 stood on
    // Codemas Central's forecourt; the census still counts them)
    if (u === 287.5 || u === 208.5) ghost(d, P.LEVER_FRAME, q)
    else one(d, P.LEVER_FRAME, q)
    reserve(q.x, q.z, 1.3)
  }
  const stack = (fam: Fam, u: number, v: number, du: number, dv: number, hx: number, hz: number, hy: number) => {
    const q = poseUV(u, v, yawUV(du, dv), 0.04)
    placeAt(fam, q)
    // (a stack under 1 m is clutter, with no box: MASTER rule 8)
    if (2 * hy >= 1) box(q.x, q.z, q.y, hx, hy, hz, q.ry)
    reserve(q.x, q.z, Math.max(hx, hz) + 0.8)
  }
  stack('sleeperStack', 178, -43.2, 0, 1, 1.3, 1.3, 0.4)
  stack('sleeperStack', 224.5, -48.8, 0.2, 1, 1.3, 1.3, 0.4)
  stack('railStack', 213, -51, 0, 1, 4.6, 0.8, 0.3)
  stack('logPile', 186, -46.5, 1, 0, 1.4, 2.2, 1.0)
  for (const [u, v, s] of [[197.6, -42.8, 1.2], [210.6, -42.6, 1.0], [212.8, -40.9, 0.7], [201.5, -44.2, 0.6]] as const) add('coal', wX(u, v), wZ(u, v), { s, ry: u, sink: 0.1 })
  const cluster = (fam: Fam, u: number, v: number, n: number, rad: number, seed: number, colors?: string[], s0 = 1, s1 = 1) => {
    const rand = rng(seed)
    let placed = 0
    for (let i = 0; i < n * 8 && placed < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rad
      const x = wX(u, v) + Math.cos(a) * d, z = wZ(u, v) + Math.sin(a) * d
      if (!isFree(x, z, 0.3)) continue
      addSolid(fam, x, z, { ry: rand() * Math.PI * 2, s: s0 + rand() * (s1 - s0), color: colors ? colors[Math.floor(rand() * colors.length)] : undefined })
      reserve(x, z, 0.7)
      placed++
    }
  }
  const DRUMS = ['#3e5a48', '#7a3a26', '#2e2e34', '#8a6a2e', '#5a6a7a']
  // a low foreground group in front of the yard view: drums, a crate and spilled coal
  cluster('barrel', 191.5, -41.6, 4, 1.7, 10, DRUMS)
  cluster('crate', 193.6, -44.6, 2, 1.2, 18, undefined, 0.85, 1.1)
  cluster('barrel', 199.5, -46, 4, 2.2, 11, DRUMS)
  cluster('barrel', 216.5, -42.5, 3, 1.6, 12, DRUMS)
  cluster('barrel', 170.5, -19.5, 3, 1.5, 13, DRUMS)
  cluster('crate', 171, -10.8, 4, 2.2, 14, undefined, 0.8, 1.15)
  cluster('crate', 209, -45, 3, 1.8, 15, undefined, 0.8, 1.1)
  cluster('crate', 236, -25, 3, 2, 16, undefined, 0.85, 1.2)
  cluster('oldSleepers', 245, -21, 2, 3, 17)
  // a low fence between the yard and the path, with a gate gap
  {
    const rand = rng(21)
    for (let u = 161; u < 254; u += 3.1) {
      if (u > 196 && u < 201) {
        breakRun()
        continue
      }
      if (rand() < 0.1) {
        breakRun()
        continue
      }
      const q = poseUV(u, -5.2, yawUV(0, 1), 0.06)
      const ry = q.ry + (rand() - 0.5) * 0.06
      reserve(q.x, q.z, 1.2)
      // past u 222 the fence stood in Central's forecourt and under its portico (train.md §4.6): not built, but
      // still counted and kept clear, so the fill lands where it always has
      if (u > 222) {
        tally(q.x, q.z, 'fence')
        breakRun()
        continue
      }
      placeAt('fence', q, { ry })
      panel(q.x, q.z, q.ry)
    }
    breakRun()
    for (const u of [163, 251]) {
      const q = poseUV(u, -6.3, yawUV(0, 1), 0.05)
      if (u < 222) placeSolid('warn', q)
      else tally(q.x, q.z, 'warn')
      reserve(q.x, q.z, 0.8)
    }
  }
  // (the yard apron toward the station: a row of coal bays between old-sleeper walls, which the ring line now runs
  // through, and the disused hand crane, which stood on Codemas Central's platforms. Ghosts, the heaps and sleepers
  // only counted, the keep-outs kept)
  {
    const rowV = -40.5
    for (const u of [266.5, 273, 279.5, 286]) {
      const q = poseUV(u, rowV, yawUV(1, 0), 0.04)
      ghost('yard-works', SLEEPER_WALL, q)
      reserve(q.x, q.z, 1.6)
    }
    for (const u of [269.75, 276.25, 282.75]) {
      for (const d of [-1.38, 1.38]) ghost('yard-works', SLEEPER_WALL, poseUV(u + d, rowV - 1.55, yawUV(0, 1), 0.04))
      const sc = 2.05 + ((u * 13) % 5) * 0.08
      const x = wX(u, rowV + 0.35), z = wZ(u, rowV + 0.35)
      tally(x, z, 'coal')
      reserve(x, z, sc + 0.6)
    }
    for (const [u, v] of [[272.5, -36.6], [279, -35.8], [287.5, -37.5]] as const) tally(wX(u, v), wZ(u, v), 'coal')
    const cx = wX(279, -27.5), cz = wZ(279, -27.5)
    const gx = railDistance(cx + 0.5, cz) - railDistance(cx - 0.5, cz), gz = railDistance(cx, cz + 0.5) - railDistance(cx, cz - 0.5)
    const cq = poseXZ(cx, cz, Math.atan2(-gx, -gz) + 0.35, 0.05)
    ghost('yard-works', YARD_CRANE, cq)
    reserve(cq.x, cq.z, 2.4)
    tally(...xz(cq, -2.4, -1.6), 'oldSleepers')
  }

  // ------------------------------------------------------------------------------------------------------
  // signals, mile posts and telegraph poles along the lines

  {
    // the yard's starter at s 70 stood on the stretch the ring railway took up: not built, but its keep-out and its
    // census entry stay, so the rest lands where it always has
    const t = trackAt(MAIN_TRACK, 70)
    const x = t.x + t.dz * 2.9, z = t.z - t.dx * 2.9
    ghost('yard-works', P.SIGNAL_GREEN, poseXZ(x, z, Math.atan2(t.dx, t.dz), 0.1))
    reserve(x, z, 1.3)
  }
  signalAt(MAIN_TRACK, 224, 1, false, 'crossing')
  signalAt(MAIN_TRACK, 266, 1, true, 'crossing')
  signalAt(MAIN_TRACK, 330, -1, true, 'junction')
  signalAt(MAIN_TRACK, 412, 1, false, 'junction')
  signalAt(BRANCH_TRACK, 14, 1, false, 'junction')
  signalAt(BRANCH_TRACK, 128, -1, true, 'pithead')
  for (const [s, off] of [[40, -3.3], [240, -3.3], [360, 3.3], [420, 3.3]] as const) {
    const b = besideTrack(MAIN_TRACK, s, off)
    addSolid('milepost', b.x, b.z, { ry: Math.atan2(-b.t.dz * Math.sign(off), b.t.dx * Math.sign(off)) })
    reserve(b.x, b.z, 0.8)
  }

  type Pole = { x: number; z: number; y: number; ry: number }
  const runs: Pole[][] = []
  const poleRun = (pts: ([number, number] | [number, number, number])[]) => {
    const run: Pole[] = pts.map(([x, z, y], i) => {
      const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
      return { x, z, y: y ?? groundHeight(x, z) - 0.15, ry: Math.atan2(nx - px, nz - pz) }
    })
    for (const q of run) {
      // poles standing on the viaduct parapet are part of the bridge
      if (q.y > groundHeight(q.x, q.z) + 0.5) one('gully-bridges', P.POLE, q)
      else {
        add('pole', q.x, q.z, { y: q.y, ry: q.ry })
        if (Math.hypot(q.x, q.z) < 590) cyl(q.x, q.z, q.y, 0.18, 3.8)
      }
      reserve(q.x, q.z, 1.1)
    }
    runs.push(run)
  }
  // along the spoke path's left side (it ended at the yard signal box: its last three poles, from u 206, stood on
  // Codemas Central's forecourt and in its footprint, and the pass at the end takes them out, with their wires)
  poleRun([110, 134, 158, 182, 206, 230, 252].map((u) => [wX(u, -7.2), wZ(u, -7.2)] as [number, number]))
  // along the main line's outer side from the station throat to the portal, then over the ridge
  {
    const pts: ([number, number] | [number, number, number])[] = []
    for (let s = 238; s < 432; s += 24) {
      const t = trackAt(MAIN_TRACK, s)
      if (t.u > 418.6 && t.u < 458) pts.push([t.x - t.dz * 2.4, t.z + t.dx * 2.4, VIADUCT.deck + 1.24])
      else pts.push([t.x - t.dz * 5.2, t.z + t.dx * 5.2])
    }
    const last = trackAt(MAIN_TRACK, 436)
    pts.push([last.x - last.dz * 9, last.z + last.dx * 9])
    for (const [u, v] of [[592, 92], [616, 104], [644, 110], [674, 112], [706, 110], [738, 106], [770, 102]] as const) pts.push([wX(u, v), wZ(u, v)])
    poleRun(pts)
  }
  // a short run along the branch to the mine office
  poleRun([[488, 58], [508.5, 40], [527.5, 22], [527.5, -2], [527.5, -24], [528, -44]].map(([u, v]) => [wX(u, v), wZ(u, v)] as [number, number]))

  // wires: catenaries between neighbouring poles, crossed thin quads so they read from any side
  const wirePos: number[] = []
  const W = 0.022
  const quad = (a: number[], b: number[], c: number[], d: number[]) => wirePos.push(...a, ...b, ...c, ...a, ...c, ...d)
  const attach = (q: Pole, k: number): [number, number, number] => {
    const [wx, wy] = POLE_WIRES[k]
    return [q.x + wx * Math.cos(q.ry), q.y + wy, q.z - wx * Math.sin(q.ry)]
  }
  const wireAt = (a: Pole, b: Pole, k: number, t: number): [number, number, number] => {
    const A = attach(a, k), B = attach(b, k)
    const L = Math.hypot(B[0] - A[0], B[2] - A[2])
    const sag = 0.15 + 0.0007 * L * L
    return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t]
  }
  /** a span the pass at the end takes out: any point of its wires within 6 m of the line or in Central's footprint */
  const cutSpan = (a: Pole, b: Pole) => {
    if (!boxes) return false
    for (let k = 0; k < POLE_WIRES.length; k++)
      for (let j = 0; j <= 12; j++) {
        const [x, , z] = wireAt(a, b, k, j / 12)
        if (inRail(x, z)) return true
      }
    return false
  }
  for (const r of runs)
    for (let i = 0; i < r.length - 1; i++) {
      const a = r[i], b = r[i + 1]
      if (cutSpan(a, b)) continue
      for (let k = 0; k < POLE_WIRES.length; k++) {
        const N = 12
        for (let j = 0; j < N; j++) {
          const p0 = wireAt(a, b, k, j / N), p1 = wireAt(a, b, k, (j + 1) / N)
          const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz) || 1
          const px = (-dz / l) * W, pz = (dx / l) * W
          quad([p0[0] - px, p0[1], p0[2] - pz], [p1[0] - px, p1[1], p1[2] - pz], [p1[0] + px, p1[1], p1[2] + pz], [p0[0] + px, p0[1], p0[2] + pz])
          quad([p0[0], p0[1] - W, p0[2]], [p1[0], p1[1] - W, p1[2]], [p1[0], p1[1] + W, p1[2]], [p0[0], p0[1] + W, p0[2]])
        }
      }
    }
  const wires = new THREE.BufferGeometry()
  wires.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3))
  wires.computeVertexNormals()
  wires.computeBoundingSphere()
  // crows perched along the wires
  {
    const rand = rng(404)
    const spans: [number, number, number][] = [[0, 0, 4], [0, 1, 3], [0, 2, 4], [0, 3, 3], [0, 4, 2], [0, 5, 3], [1, 0, 3], [1, 2, 2], [1, 4, 3], [2, 1, 3], [2, 3, 2]]
    for (const [ri, si, n] of spans) {
      const r = runs[ri]
      if (si >= r.length - 1) continue
      const a = r[si], b = r[si + 1]
      const yaw = Math.atan2(b.x - a.x, b.z - a.z)
      const gone = cutSpan(a, b)
      for (let c = 0; c < n; c++) {
        const k = Math.floor(rand() * 4)
        const t = 0.15 + rand() * 0.7
        const [x, y, z] = wireAt(a, b, k, t)
        const crow = { x, y, z, ry: yaw + (rand() > 0.5 ? 1 : -1) * Math.PI / 2 + (rand() - 0.5) * 0.5, s: 1.7 + rand() * 0.3 }
        if (!gone) items.crow.push(crow)
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the gateway over the spoke path, the milk stand, a notice board and the pillar box

  const gate = poseUV(124, 0, yawUV(-1, 0), 0.05)
  one('gateway', gatewayProp(), gate)
  for (const s of [-1, 1]) {
    const [x, , z] = at(gate, s * GATE.half, 0, 0)
    box(x, z, gate.y, 0.75, 3.3, 0.75, gate.ry)
    reserve(x, z, 1.8)
  }
  {
    const ms = poseUV(150, 5.6, yawUV(0, -1), 0.04)
    one('gateway', P.MILK_STAND, ms)
    box(ms.x, ms.z, ms.y, 1.3, 1.0, 0.7, ms.ry)
    reserve(ms.x, ms.z, 2.4)
    for (const [lx, lz] of [[-0.6, 0.9], [0.5, 1.0]] as const) {
      const [x, , z] = at(ms, lx, 0, lz)
      addSolid('churn', x, z, { ry: lx * 4 })
    }
    const nb = poseUV(131, -8.4, yawUV(0, 1), 0.04)
    one('gateway', NOTICE, nb)
    box(nb.x, nb.z, nb.y, 0.95, 1.0, 0.12, nb.ry)
    reserve(nb.x, nb.z, 1.5)
    const pb = poseUV(129.5, 7.6, yawUV(0, -1), 0.03)
    one('gateway', POSTBOX, pb)
    cyl(pb.x, pb.z, pb.y, 0.3, 0.75)
    reserve(pb.x, pb.z, 1)
    // children's snowman and sledge by the entrance
    const sm = poseUV(113, -8.2, yawUV(-0.6, 0.8), 0.06)
    placeAt('snowman', sm)
    cyl(sm.x, sm.z, sm.y, 0.5, 1)
    reserve(sm.x, sm.z, 1.4)
    const [lx, , lz] = at(sm, 1.3, 0, 0.6)
    add('sledge', lx, lz, { ry: sm.ry + 0.7, sink: 0.02 })
  }

  // ------------------------------------------------------------------------------------------------------
  // the entrance avenue (a clearing on purpose): the 'welcome' signal with its arm off for those arriving
  // from the tree, birches and lamps lining the path, and the old milk siding — a stub of track with a
  // snowed-in van against its buffer stop

  {
    const ws = poseUV(107, 5.6, yawUV(-1, 0), 0.1)
    one('gateway', P.SIGNAL_GREEN, ws)
    cyl(ws.x, ws.z, ws.y, 0.25, 3.6)
    reserve(ws.x, ws.z, 1.5)
    const st = stub([[139.5, 14.2], [163.5, 14.9]])
    const a = st[0], dir = Math.atan2(a.dx, a.dz)
    {
      const [bx, , bz] = [a.x + a.dx * 0.6, 0, a.z + a.dz * 0.6]
      one('gateway', P.BUFFER_STOP, { x: bx, y: a.y, z: bz, ry: dir })
      box(bx, bz, a.y, 1.4, 0.8, 0.45, dir)
    }
    // the van, faded and snowed in, a lamp hung by its door, drifts against its wheels
    const vq: Pose = { x: a.x + a.dx * 5.4, y: a.y, z: a.z + a.dz * 5.4, ry: dir }
    one('gateway', P.BOXCAR, vq, { color: '#8a9a84' })
    box(vq.x, vq.z, vq.y, 1.45, 2.0, 4.0, dir)
    for (const [lx, lz, sc, r] of [[1.75, -2.6, 0.9, 0.2], [1.8, 1.9, 0.75, -0.3], [-1.75, 0.4, 1.0, 0.1], [-1.7, -3.4, 0.7, 0.5], [0.4, 4.9, 0.8, 1.4]] as const) {
      const [x, , z] = at(vq, lx, 0, lz)
      add('drift', x, z, { ry: dir + Math.PI / 2 + r, s: sc, sink: 0.1 })
    }
    for (let k = -1; k <= 25; k += 1.6) reserve(a.x + a.dx * k, a.z + a.dz * k, k < 11 ? 2.6 : 1.9)
    {
      const [x, , z] = at(vq, -2.2, 0, -5.6)
      add('oldSleepers', x, z, { ry: dir + 0.4 })
      reserve(x, z, 1.6)
      const [cx, , cz] = at(vq, 2.3, 0, 5.2)
      addSolid('churn', cx, cz, { ry: 1 })
      const [dx, , dz] = at(vq, 2.6, 0, 5.6)
      addSolid('churn', dx, dz, { ry: 2, s: 0.95 })
    }
    // the avenue: birches either side of the path, kept clear of the gate, the notice board and the van
    for (const [u, v] of [[103.5, 8.4], [116.5, 8.6], [141, 8.6], [154.5, 8.9], [168, 8.4], [103.5, -9.6], [141, -10], [152.5, -10.2], [166, -9.8], [120.5, -10.4]] as const) {
      const x = wX(u, v), z = wZ(u, v)
      if (!isFree(x, z, 0.8)) continue
      add('birch', x, z, { s: 0.95 + ((u * 7) % 3) * 0.1, ry: u, sink: 0.15 })
      cyl(x, z, groundHeight(x, z), 0.22, 3)
      reserve(x, z, 1.8)
    }
  }

  // kerb stones and low snowbanks along both edges of the spoke path, in runs, so it reads from the air
  {
    const rand = rng(600)
    const yaw = yawUV(1, 0) + Math.PI / 2
    for (const side of [-1, 1]) {
      // (they stop where the station's own pad begins, 50 m out from its centre)
      let u = 101.5 + rand() * 2
      while (u < 279) {
        const run = 4 + Math.floor(rand() * 5)
        for (let i = 0; i < run && u < 279; i++) {
          const v = side * (2.7 + (rand() - 0.5) * 0.18)
          const x = wX(u, v), z = wZ(u, v)
          if (railDistance(x, z) > 3.2) add('kerb', x, z, { ry: yaw + (rand() - 0.5) * 0.5, s: 0.85 + rand() * 0.35, sink: 0.08 })
          u += 1.05 + rand() * 0.5
        }
        // a gap with a snowbank heaped along the edge
        const gap = 3 + rand() * 4
        const bu = u + gap * 0.5, bv = side * (3.15 + rand() * 0.3)
        const bx = wX(bu, bv), bz = wZ(bu, bv)
        if (bu < 278 && railDistance(bx, bz) > 3.5) add('drift', bx, bz, { ry: yaw + (rand() - 0.5) * 0.3, s: 0.55 + rand() * 0.25, sink: 0.14 })
        u += gap
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the station's outskirts: the lane, the farm crossing and its signal box, the village fringe

  {
    // crossing planks, crossbucks, gates and warning signs
    const ry = Math.atan2(X.dx, X.dz)
    one('crossing', CROSSING_BOARDS, { x: X.x, y: X.y, z: X.z, ry })
    const ln = laneAt(laneLen[6])
    for (const side of [-1, 1]) {
      for (const lat of [-2.4, 2.4]) {
        const x = X.x + ln.dx * side * 5.2 - ln.dz * lat, z = X.z + ln.dz * side * 5.2 + ln.dx * lat
        one('crossing', P.CROSSBUCK, poseXZ(x, z, Math.atan2(ln.dx * side, ln.dz * side)))
        cyl(x, z, groundHeight(x, z), 0.15, 1.5)
        reserve(x, z, 0.8)
      }
      const gx = X.x + ln.dx * side * 8.5 - ln.dz * 3.4, gz = X.z + ln.dz * side * 8.5 + ln.dx * 3.4
      const gry = Math.atan2(ln.dx, ln.dz) + 0.25 * side
      add('fence', gx, gz, { ry: gry })
      // a run of its own, for its box
      fenceRuns.push([{ x: gx, z: gz, ry: gry }])
      reserve(gx, gz, 1.8)
      const wx = X.x + ln.dx * side * 11 + ln.dz * 2.6, wz = X.z + ln.dz * side * 11 - ln.dx * 2.6
      add('warn', wx, wz, { ry: Math.atan2(ln.dx * side, ln.dz * side) })
      reserve(wx, wz, 0.8)
    }
    // the crossing keeper's signal box on the outside of the curve
    const C = { x: wX(424.39, -39.29), z: wZ(424.39, -39.29) }
    const ox = X.x - C.x, oz = X.z - C.z, ol = Math.hypot(ox, oz)
    const nx = ox / ol, nz = oz / ol
    const bx = X.x + X.dx * 9 + nx * 8.6, bz = X.z + X.dz * 9 + nz * 8.6
    const ob: Pose = { x: bx, z: bz, y: groundHeight(bx, bz) - 0.05, ry: Math.atan2(-nx, -nz) }
    one('crossing', P.SIGNAL_BOX, ob)
    box(bx, bz, ob.y, 3.1, 3.0, 1.9, ob.ry)
    reserve(bx, bz, 5)
    puff(at(ob, 1.8, 7.25, -0.6), { n: 4, rise: 4, size: 0.4 })
    // the lost suitcase on a bench by the crossing
    const bl = laneAt(laneLen[6] - 11)
    const sx = bl.x - bl.dz * -3.2, sz = bl.z + bl.dx * -3.2
    const bry = Math.atan2(bl.dz, -bl.dx)
    add('bench', sx, sz, { ry: bry })
    const [cx, cz] = toWorld(sx, sz, bry, 0.35, 0.02)
    one('crossing', P.SUITCASE, { x: cx, y: groundHeight(sx, sz) + 0.5, z: cz, ry: bry + 0.15 })
    reserve(sx, sz, 1.4)
  }

  // three railway cottages along the lane, picket fences, wreaths on the doors. The first stood in Central's footprint,
  // 7 m from the ring line: it stands beside the allotments now, its garden toward Central (train.md §4.6)
  for (const [s, seed] of [[31, 1], [55, 2], [78, 3]] as const) {
    const l = laneSide(s, 12.5)
    const q: Pose = { x: l.x, z: l.z, y: 0, ry: Math.atan2(-l.nx, -l.nz) }
    if (seed === 1) {
      const was = { ...q }
      q.x = wX(COTTAGE_1[0], COTTAGE_1[1])
      q.z = wZ(COTTAGE_1[0], COTTAGE_1[1])
      q.ry = yawUV(0, -1)
      moved = rigidMove(q, was)
    }
    q.y = groundHeight(q.x, q.z) - 0.1
    one('village', P.COTTAGE, q)
    {
      const [wx, , wz] = at(q, 0, 0, 2.67)
      one('village', WREATH, { x: wx, y: q.y + 1.5, z: wz, ry: q.ry })
    }
    box(q.x, q.z, q.y, 3.3, 2.3, 2.6, q.ry)
    reserve(q.x, q.z, 6.2)
    puff(at(q, COTTAGE_CHIMNEYS[seed % 2][0], COTTAGE_CHIMNEYS[0][1] + 0.1, 0), { n: 5, rise: 5, size: 0.5 })
    for (const [lx, lz, turn] of [[-4.1, 4.7, 0], [4.1, 4.7, 0], [-5.6, 3.1, 1], [5.6, 3.1, 1]] as const) {
      const [x, , z] = at(q, lx, 0, lz)
      one('village', P.PICKET, poseXZ(x, z, q.ry + (turn ? Math.PI / 2 : 0), 0.06))
      box(x, z, groundHeight(x, z), turn ? 0.1 : 1.35, 0.55, turn ? 1.35 : 0.1, q.ry)
      reserve(x, z, 1.5)
    }
    const [bx, , bz] = at(q, 2.4, 0, 3.4)
    addSolid('bench', bx, bz, { ry: q.ry })
    const [hx, , hz] = at(q, -2.6, 0, 3.3)
    add('holly', hx, hz, { s: 0.9 })
    const [cx, , cz] = at(q, 1.0, 0, 5.7)
    addSolid('churn', cx, cz, { ry: seed })
    if (seed === 2) {
      // a snowman on the verge and a sledge against the garden fence
      const [mx, , mz] = at(q, -3.2, 0, 7.6)
      add('snowman', mx, mz, { ry: q.ry + 0.3, sink: 0.06 })
      cyl(mx, mz, groundHeight(mx, mz), 0.5, 1)
      reserve(mx, mz, 1.3)
      const [kx, , kz] = at(q, 4.2, 0, 5.25)
      add('sledge', kx, kz, { ...tilted(q.ry + Math.PI, -1.05), y: groundHeight(kx, kz) + 0.52 })
    }
    moved = null
  }
  // the village green between the first two cottages: the Christmas tree, the pump, a bench, a pillar box
  const tree = (() => {
    const l = laneSide(43, 10.5)
    return poseXZ(l.x, l.z, Math.atan2(-l.nx, -l.nz), 0.05)
  })()
  // (the tree and the pillar box stood inside Codemas Central's footprint: ghosts, their keep-outs kept; nothing draws
  // the star)
  ghost('village', XMAS_TREE, tree)
  reserve(tree.x, tree.z, 2.8)
  const star: [number, number, number] = [tree.x, tree.y + XMAS_STAR_Y, tree.z]
  {
    const pm = (() => {
      const l = laneSide(64, 5.2)
      return poseXZ(l.x, l.z, Math.atan2(-l.nx, -l.nz) + Math.PI / 2, 0.03)
    })()
    one('village', PUMP, pm)
    box(...xz(pm, 0.3, 0), pm.y, 1.2, 0.5, 0.4, pm.ry)
    reserve(pm.x, pm.z, 2)
    const pb = laneSide(20, 3.4)
    const pq = poseXZ(pb.x, pb.z, Math.atan2(-pb.nx, -pb.nz), 0.03)
    ghost('village', POSTBOX, pq)
    reserve(pq.x, pq.z, 1)
    const gb = laneSide(47, 5.4)
    addSolid('bench', gb.x, gb.z, { ry: Math.atan2(tree.x - gb.x, tree.z - gb.z) })
    reserve(gb.x, gb.z, 1.3)
    // lanterns along the lane
    for (const s of [12, 66, 94, 126, 160]) {
      const l = laneSide(s, -2.9)
      const q = poseXZ(l.x, l.z, Math.atan2(l.nx, l.nz), 0.08)
      if (!isFree(q.x, q.z, 0, { lane: 1.5 })) continue
      placeAt('lamp', q)
      cyl(q.x, q.z, q.y, 0.2, 2.9)
      reserve(q.x, q.z, 1)
    }
    // red-and-white snow poles marking the lane's edges across the open fields
    for (let s = 7, k = 0; s < laneLen[laneLen.length - 1] - 4; s += 16.5, k++) {
      if (Math.abs(s - laneLen[6]) < 15) continue
      const l = laneSide(s, k % 2 ? 2.8 : -2.8)
      if (!isFree(l.x, l.z, 0, { lane: 1.5 })) continue
      addSolid('snowPole', l.x, l.z, { ry: s, sink: 0.05 })
      reserve(l.x, l.z, 0.6)
    }
  }
  // allotments behind a post-and-rail fence: beds, cold frames, bean poles, a scarecrow and a shed. They stood in
  // Central's footprint: the whole plot is shifted ALLOTMENTS_SHIFT (u, v) toward the fields (train.md §4.6), and
  // everything below is still written where it stood
  {
    const u0 = 235, u1 = 253, v0 = 20.5, v1 = 33.5
    const [du, dv] = ALLOTMENTS_SHIFT
    const sx = wX(du, dv), sz = wZ(du, dv)
    moved = { pt: (x, z) => [x - sx, z - sz], pose: (q) => ({ ...q, x: q.x - sx, z: q.z - sz }) }
    const at0 = (u: number, v: number, ry: number, sink: number) => poseUV(u + du, v + dv, ry, sink)
    for (const v of [v0, v1]) {
      for (let u = u0 + 1.55; u < u1; u += 3.1) {
        if (v === v0 && Math.abs(u - (u0 + u1) / 2) < 2) {
          breakRun()
          continue
        }
        const q = at0(u, v, yawUV(0, 1), 0.06)
        placeAt('fence', q)
        panel(q.x, q.z, q.ry)
        // (the side along Central's footprint, 2 m off it, is boxed panel by panel, so no box reaches into it)
        if (v === v0) breakRun()
      }
      breakRun()
    }
    for (const u of [u0, u1]) {
      for (let v = v0 + 1.6; v < v1; v += 3.1) {
        // (the side toward the ring line is boxed in two halves, so neither box reaches toward it)
        if (u === u1 && v > (v0 + v1) / 2 && v < (v0 + v1) / 2 + 3.1) breakRun()
        const q = at0(u, v, yawUV(1, 0), 0.06)
        placeAt('fence', q)
        panel(q.x, q.z, q.ry)
      }
      breakRun()
    }
    for (const u of [239.5, 248.5]) for (const v of [23.6, 27, 30.4]) one('village', P.BED, at0(u, v, yawUV(0, 1), 0.02))
    for (const u of [237.4, 239.6, 241.8]) one('village', P.COLD_FRAME, at0(u, 32.3, yawUV(0, -1), 0.02))
    for (const u of [245.5, 247, 248.5, 250, 251.5]) one('village', P.BEAN_POLES, at0(u, 32.4, u, 0.05))
    one('village', P.SCARECROW, at0(244, 27, yawUV(-1, -0.3), 0.05))
    const sh = at0(251, 22.6, yawUV(-1, 0), 0.04)
    one('village', P.SHED, sh)
    box(sh.x, sh.z, sh.y, 1.3, 1.2, 1.1, sh.ry)
    placeAt('barrel', at0(249.2, 21.4, 0, 0.02), { color: '#3e5a48' })
    moved = null
    for (let u = u0 - 1; u <= u1 + 1; u += 4) for (let v = v0 - 1; v <= v1 + 1; v += 4) reserve(wX(u, v), wZ(u, v), 2.9)
  }
  // the coal merchant: stone bays, a cart, sacks
  {
    const q = poseUV(226, 41, yawUV(0, -1), 0.04)
    one('village', P.COAL_BAYS, q)
    box(...xz(q, 0, -1.6), q.y, 4.4, 0.8, 0.25, q.ry)
    for (let i = 0; i < 4; i++) solidBox(...xz(q, -4 + i * 2.7, 0), q.y, 0.18, 0.67, 1.52, q.ry)
    solidBox(...xz(q, 3.6, 2.2), q.y, 0.55, 0.43, 0.46, q.ry)
    reserve(q.x, q.z, 5.5)
    // (its cart reached into Codemas Central's footprint beside the portico: a ghost)
    const c = poseUV(232.5, 34.5, yawUV(-0.4, -1), 0.03)
    ghost('village', P.COAL_CART, c)
    reserve(c.x, c.z, 2.6)
    for (const [u, v] of [[229.5, 35.2], [230.2, 36.4], [222, 37]] as const) add('coal', wX(u, v), wZ(u, v), { s: 0.45, sink: 0.08, ry: u })
  }
  // hay ricks and field fences toward the village; a snowman and sledge in the field by the path
  {
    for (const [u, v] of [[164, 25], [170, 33.5], [205, 47]] as const) {
      const q = poseUV(u, v, u, 0.1)
      placeAt('hayrick', q)
      cyl(q.x, q.z, q.y, 1.85, 2.2)
      reserve(q.x, q.z, 3)
    }
    const sm = poseUV(191.4, 28.9, yawUV(-0.82, 0.57), 0.06)
    placeAt('snowman', sm)
    cyl(sm.x, sm.z, sm.y, 0.5, 1)
    reserve(sm.x, sm.z, 1.4)
    const [lx, , lz] = at(sm, -1.4, 0, 0.9)
    add('sledge', lx, lz, { ry: sm.ry - 0.5, sink: 0.02 })
    reserve(lx, lz, 1)
    const rand = rng(31)
    const fenceLine = (a: [number, number], b: [number, number], gap: number) => {
      const ax = wX(...a), az = wZ(...a), bx = wX(...b), bz = wZ(...b)
      const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 3.1)
      const ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2
      for (let i = 0; i < n; i++) {
        if (rand() < gap) {
          breakRun()
          continue
        }
        const t = (i + 0.5) / n
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t
        if (!isFree(x, z, 0.2)) {
          breakRun()
          continue
        }
        add('fence', x, z, { ry: ry + (rand() - 0.5) * 0.08, sink: 0.06 })
        panel(x, z, ry)
        reserve(x, z, 1.3)
      }
      breakRun()
    }
    // the long field boundary is a hedgerow (it draws the fields from the air)
    {
      const [a, b] = FIELD_HEDGE
      const ax = wX(...a), az = wZ(...a), bx = wX(...b), bz = wZ(...b)
      const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 3.0)
      const ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t
        if (rand() < 0.07 || !isFree(x, z, 0.3)) {
          breakRun()
          continue
        }
        const o = { ry: ry + (rand() - 0.5) * 0.12, s: 0.9 + rand() * 0.25, sink: 0.1 }
        reserve(x, z, 1.6)
        // the gap where the ring line crosses the row (θ 163.4: train.md §4.6): no bush within 8.6 m of its
        // centreline, so even the longest stays 6 m off, but each one is still counted and kept clear, so the rest
        // of the row and the field fences draw as before
        trackCoords(x, z, tc)
        if (Math.abs(tc.d) < 8.6) {
          tally(x, z, 'hedge')
          breakRun()
          continue
        }
        add('hedge', x, z, o)
        panel(x, z, ry)
      }
      breakRun()
    }
    fenceLine(FIELD_FENCES[1][0], FIELD_FENCES[1][1], 0.1)
    fenceLine(FIELD_FENCES[0][0], FIELD_FENCES[0][1], 0.15)
  }
  // a flock of sheep in the field by the path: some at a covered hay rack, some pawing for grass, a lamb; a
  // trough, and the shepherd's hut on its iron wheels in the corner by the hay ricks
  {
    const flock: [Fam, number, number, number, number, number][] = [
      ['sheep', 192.6, 32.0, 0.1, 1, 1],
      ['sheep', 194.6, 32.4, -0.3, 1, 0.95],
      ['sheep', 193.4, 35.1, 0, -1, 1.05],
      ['sheepGrazing', 189.0, 30.6, -0.6, 0.8, 1],
      ['sheepGrazing', 188.6, 36.4, 1, 0.4, 1],
      ['sheepGrazing', 196.6, 29.6, 0.7, -1, 0.95],
      ['sheepGrazing', 197.4, 37.2, -1, -0.3, 1.05],
      ['sheep', 190.2, 31.8, -0.4, 1, 0.62],
      ['sheepGrazing', 185.2, 31.0, 0.5, 1, 0.98],
      ['sheep', 186.2, 34.4, 1, -0.2, 1],
      ['sheepGrazing', 163.6, 20.2, 1, 0.5, 1],
      ['sheep', 165.4, 26.4, -0.6, -1, 1],
      ['sheepGrazing', 167.8, 22.4, 0.2, -1, 0.95],
    ]
    const placed: [number, number][] = []
    for (const [fam, u, v, du, dv, sc] of flock) {
      const x = wX(u, v), z = wZ(u, v)
      if (!isFree(x, z, 0.1)) continue
      add(fam, x, z, { ry: yawUV(du, dv), s: sc, sink: 0.02 })
      placed.push([x, z])
    }
    const hut = poseUV(160, 23.5, yawUV(1, -0.35), 0.04)
    one('village', P.SHEPHERD_HUT, hut)
    box(hut.x, hut.z, hut.y, 1.15, 1.5, 2.1, hut.ry)
    reserve(hut.x, hut.z, 3.2)
    puff(at(hut, P.SHEPHERD_STOVE[0], P.SHEPHERD_STOVE[1], P.SHEPHERD_STOVE[2]), { n: 6, rise: 3.6, size: 0.26, speed: 0.1 })
    const rack = poseUV(193, 33.5, yawUV(1, 0.15), 0.04)
    one('village', P.HAY_RACK, rack)
    box(rack.x, rack.z, rack.y, 1.1, 0.8, 0.45, rack.ry)
    reserve(rack.x, rack.z, 1.4)
    const tr = poseUV(186.5, 26.5, yawUV(1, 0.3), 0.05)
    one('village', P.TROUGH, tr)
    box(tr.x, tr.z, tr.y, 0.85, 0.3, 0.3, tr.ry)
    reserve(tr.x, tr.z, 1.3)
    for (const [x, z] of placed) reserve(x, z, 0.8)
  }
  // the sledging hill in the village field (a clearing on purpose): sledge runs down its flanks, sledges
  // at the bottom and one on its way down, a snowman on top, and below it two snow forts facing off across
  // a field strewn with snowballs
  const sledgeRuns: [number, number][][] = []
  {
    const H = SLEDGE_HILL
    const runs: [number, number][][] = [
      [[H.u - 1, H.v - 1.5], [H.u - 8, H.v - 5], [H.u - 15, H.v - 8.5], [H.u - 21.5, H.v - 10.8]],
      [[H.u + 0.4, H.v + 2.4], [H.u - 2.4, H.v + 8.6], [H.u - 5.6, H.v + 13.6], [H.u - 9, H.v + 17.6]],
      [[H.u - 2, H.v + 1.2], [H.u - 8.5, H.v + 6.2], [H.u - 14, H.v + 10.2], [H.u - 19.6, H.v + 13.4]],
    ]
    for (const r of runs) {
      const pts = r.map(([u, v]) => [wX(u, v), wZ(u, v)] as [number, number])
      sledgeRuns.push(pts)
      for (let i = 0; i < pts.length - 1; i++)
        for (let t = 0; t < 1; t += 0.2) reserve(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, 1.2)
    }
    /** a sledge at (u, v) facing down the slope there (or along `ry` on the flat), tipped to the ground */
    const sledgeAt = (u: number, v: number, ry?: number) => {
      const x = wX(u, v), z = wZ(u, v)
      const gx = groundHeight(x + 0.5, z) - groundHeight(x - 0.5, z), gz = groundHeight(x, z + 0.5) - groundHeight(x, z - 0.5)
      const g = Math.hypot(gx, gz)
      const yaw = ry ?? Math.atan2(-gx, -gz)
      // pitch along the sledge's heading
      const along = -(gx * Math.sin(yaw) + gz * Math.cos(yaw))
      const roll = gx * Math.cos(yaw) - gz * Math.sin(yaw)
      add('sledge', x, z, { ...tilted(yaw, Math.atan(along), Math.atan(roll) * (g > 0 ? 1 : 0)), sink: 0.03 })
      reserve(x, z, 0.9)
    }
    sledgeAt(H.u - 22.6, H.v - 11.6, yawUV(-1, -0.45))
    sledgeAt(H.u - 9.7, H.v + 18.8, yawUV(-0.55, 0.85))
    sledgeAt(H.u - 9.5, H.v - 6.1)
    sledgeAt(H.u - 20.8, H.v + 14.6, yawUV(-1, 0.4))
    sledgeAt(H.u + 1.6, H.v - 0.4, yawUV(-1, -0.2))
    const sm = poseUV(H.u + 1.2, H.v + 0.9, yawUV(-1, -0.4), 0.08)
    placeAt('snowman', sm)
    cyl(sm.x, sm.z, sm.y, 0.5, 1)
    reserve(sm.x, sm.z, 1.5)
    // (the snowball fight, two forts at the foot of the hill with piles of ammunition between them, stood across the
    // ring line beside Codemas Central: ghosts, the piles only counted, drawing their numbers as before)
    const f1 = { u: H.u - 30, v: H.v - 4 }, f2 = { u: H.u - 26.5, v: H.v + 11.5 }
    const fy = (a: { u: number; v: number }, b: { u: number; v: number }) => Math.atan2(wX(b.u, b.v) - wX(a.u, a.v), wZ(b.u, b.v) - wZ(a.u, a.v))
    for (const [f, o, flag] of [[f1, f2, '#c8302a'], [f2, f1, '#2c5aa8']] as const) {
      const q = poseUV(f.u, f.v, fy(o, f) + Math.PI, 0.06)
      ghost('village', snowFortProp(flag), q)
      reserve(q.x, q.z, 3)
    }
    const rand = rng(3041)
    for (let i = 0; i < 5; i++) {
      const t = 0.25 + i * 0.12 + (rand() - 0.5) * 0.06, w = (rand() - 0.5) * 6
      const u = f1.u + (f2.u - f1.u) * t + w * 0.94, v = f1.v + (f2.v - f1.v) * t - w * 0.27
      const x = wX(u, v), z = wZ(u, v)
      if (isFree(x, z, 0.3)) {
        rand()
        rand()
        tally(x, z, 'snowballs')
      }
    }
    // the hill's sign and a bench for whoever is minding the sledgers
    const sg = poseUV(H.u - 14.5, H.v - 15.5, yawUV(-1, -0.6), 0.05)
    one('village', HILL_SIGN, sg)
    cyl(sg.x, sg.z, sg.y, 0.6, 0.8)
    reserve(sg.x, sg.z, 1.4)
    const bq = poseUV(H.u - 19, H.v - 15.6, yawUV(0.6, 1), 0.03)
    placeAt('bench', bq)
    box(bq.x, bq.z, bq.y, 0.9, 0.45, 0.3, bq.ry)
    reserve(bq.x, bq.z, 1.3)
  }

  // lamps and benches along the path
  for (const u of [132, 178, 224]) {
    const q = poseUV(u, 3.7, yawUV(0, -1), 0.08)
    placeAt('lamp', q)
    cyl(q.x, q.z, q.y, 0.2, 2.9)
    reserve(q.x, q.z, 1)
  }
  for (const u of [116, 202, 268]) {
    const q = poseUV(u, 4.3, yawUV(0, -1), 0.03)
    placeSolid('bench', q)
    reserve(q.x, q.z, 1.3)
  }
  {
    // a bench at the lane's end looking over the gully
    const e = lane[lane.length - 1]
    addSolid('bench', e[0], e[1], { ry: yawUV(1, -0.3) })
  }

  // the lookout on the outer slope: a cairn with a fingerpost, a bench and a telescope looking back down the
  // valley to the station, junipers round about; deer picking their way along the gully rim below
  {
    const view = yawUV(-1, -0.19)
    const c = poseUV(473, 27, view, 0.12)
    one('lookout', P.CAIRN, c)
    cyl(c.x, c.z, c.y, 0.95, 1.0)
    reserve(c.x, c.z, 1.8)
    const b = poseUV(470.6, 30.6, view, 0.03)
    placeAt('bench', b)
    box(b.x, b.z, b.y, 0.9, 0.45, 0.3, b.ry)
    reserve(b.x, b.z, 1.3)
    const t = poseUV(471.2, 23.8, view + 0.25, 0.03)
    one('lookout', P.TELESCOPE, t)
    cyl(t.x, t.z, t.y, 0.25, 0.7)
    reserve(t.x, t.z, 0.8)
    for (const [u, v, s] of [[475.5, 31.5, 1.0], [476.2, 24.0, 0.85], [468.4, 26.8, 0.7], [474.8, 34.6, 0.9], [469.5, 33.8, 0.75]] as const) {
      const x = wX(u, v), z = wZ(u, v)
      if (isFree(x, z, 0.2)) add('juniper', x, z, { ry: u, s, sink: 0.1 })
    }
    for (const [u, v, s] of [[477.5, 28.2, 0.7], [472.6, 21.4, 0.5], [467.9, 30.1, 0.45]] as const) {
      const x = wX(u, v), z = wZ(u, v)
      if (isFree(x, z, 0.2)) add('stone', x, z, { ry: v, s, sink: 0.15 })
    }
    for (const [fam, u, v, du, dv] of [['stag', 457.5, 14.5, -0.4, 1], ['doe', 455.2, 11.6, 1, 0.3], ['doe', 459.6, 10.8, -0.2, -1]] as const) {
      const x = wX(u, v), z = wZ(u, v)
      if (isFree(x, z, 0.2)) add(fam, x, z, { ry: yawUV(du, dv), sink: 0.03 })
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the gully: viaduct, footbridge, frozen stream, the campfire under an arch

  const vd = buildViaduct()
  one('gully-bridges', vd.prop, { x: vd.pos[0], y: 0, z: vd.pos[2], ry: 0 })
  colliders.push(...vd.colliders)
  for (let u = 416; u <= 461; u += 3.5) reserve(wX(u, 70.7), wZ(u, 70.7), 5)
  const fb = footbridge(-40)
  one('gully-bridges', fb.prop, { x: fb.pos[0], y: 0, z: fb.pos[2], ry: 0 })
  colliders.push(...fb.colliders)
  for (let u = gullyU(-40) - 18; u <= gullyU(-40) + 18; u += 3) reserve(wX(u, -40), wZ(u, -40), 2.6)
  for (const [ex, ez] of fb.ends) {
    const ry = Math.atan2(POI_X - ex, POI_Z - ez)
    addSolid('warn', ex + Math.cos(ry) * 1.6, ez - Math.sin(ry) * 1.6, { ry })
  }
  const stream: [number, number][] = []
  for (let v = -96; v <= 96; v += 4) stream.push([wX(gullyU(v), v), wZ(gullyU(v), v)])
  const camp = poseUV(gullyU(71.6) - 2.0, 71.6, yawUV(0, 1), 0.04)
  one('gully-bridges', CAMP, camp)
  cyl(camp.x, camp.z, camp.y, 0.45, 0.5)
  reserve(camp.x, camp.z, 2.6)
  const fire = at(camp, 0, CAMP_FIRE_Y, 0)
  puff([fire[0], fire[1] + 0.3, fire[2]], { n: 5, rise: 3.5, size: 0.35, color: COALSMOKE, speed: 0.18 })
  // bulrushes along the frozen stream's edges
  {
    const rand = rng(88)
    for (let v = -84; v <= 84; v += 7) {
      if (Math.abs(v + 40) < 4 || Math.abs(v - 70.7) < 6) continue
      const side = rand() > 0.5 ? 1 : -1
      const u = gullyU(v) + side * (1.9 + rand() * 0.8)
      const x = wX(u, v + (rand() - 0.5) * 3), z = wZ(u, v + (rand() - 0.5) * 3)
      if (isFree(x, z, 0.1)) add('reeds', x, z, { ry: rand() * 6, s: 0.9 + rand() * 0.4 })
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // beyond the gully: the junction, a derailed wagon, the repair gang, the lineman's hut

  {
    const q = poseUV(511.5, -14, yawUV(0.42, -1), 0)
    one('junction', transformProp(P.HOPPER, [2.44, 1.06, 0], [0, 0, 1.45]), q, { color: '#5e5048' })
    box(q.x, q.z, q.y, 1.6, 1.4, 3.6, q.ry)
    reserve(q.x, q.z, 4.6)
    const rand = rng(511)
    for (let i = 0; i < 6; i++) {
      const [x, , z] = at(q, 2.2 + rand() * 2.4, 0, -3 + rand() * 6)
      add('coal', x, z, { s: 0.5 + rand() * 0.7, ry: rand() * 6, sink: 0.12 })
    }
    for (const [lx, lz, r] of [[-3.2, 2.5, 0.4], [-2.6, -3.6, 1.6], [4.6, 3.8, 2.4]] as const) {
      const [x, , z] = at(q, lx, 0, lz)
      add('oldSleepers', x, z, { ry: q.ry + r })
    }
    const [bx, , bz] = at(q, -3.4, 0, -0.6)
    addSolid('brazier', bx, bz, {})
    const [wx, , wz] = at(q, -2.6, 0, 5.2)
    addSolid('warn', wx, wz, { ry: q.ry + Math.PI })
  }
  {
    // the repair gang on the main line between the junction and the portal
    const s0 = sAtU(MAIN_TRACK, 512, 300)
    const t = trackAt(MAIN_TRACK, s0)
    one('junction', P.HANDCAR, { x: t.x, y: t.y, z: t.z, ry: Math.atan2(t.dx, t.dz) })
    const side = (s: number, off: number) => besideTrack(MAIN_TRACK, s0 + s, off)
    const k = side(6, -3.9)
    one('junction', P.REPAIR_KIT, poseXZ(k.x, k.z, Math.atan2(t.dx, t.dz) + Math.PI / 2, 0.02))
    reserve(k.x, k.z, 2.4)
    const tn = side(3, -10.5)
    one('junction', P.TENT, poseXZ(tn.x, tn.z, Math.atan2(-t.dz, t.dx) + 0.3, 0.04))
    box(tn.x, tn.z, groundHeight(tn.x, tn.z), 1.4, 0.9, 1.4, Math.atan2(-t.dz, t.dx) + 0.3)
    reserve(tn.x, tn.z, 2.8)
    const br = side(8, -7.4)
    addSolid('brazier', br.x, br.z, {})
    reserve(br.x, br.z, 1)
    const ss = side(13, -6.8)
    addSolid('sleeperStack', ss.x, ss.z, { ry: Math.atan2(t.dx, t.dz) })
    reserve(ss.x, ss.z, 2.2)
    const rs = side(-5, -6.4)
    addSolid('railStack', rs.x, rs.z, { ry: Math.atan2(t.dx, t.dz) - Math.PI / 2 })
    reserve(rs.x, rs.z, 4.6)
    const w1 = side(-14, -3.4)
    addSolid('warn', w1.x, w1.z, { ry: Math.atan2(-t.dx, -t.dz) })
    const w2 = side(22, -3.4)
    addSolid('warn', w2.x, w2.z, { ry: Math.atan2(t.dx, t.dz) })
  }
  {
    // the lineman's hut by the line, smoke from its chimney and a lantern by the door
    const q = poseUV(536, 84.5, yawUV(0, -1), 0.08)
    one('junction', P.HUT, q)
    box(q.x, q.z, q.y, 1.7, 1.6, 2.1, q.ry)
    reserve(q.x, q.z, 3.6)
    puff(at(q, HUT_CHIMNEY[0], HUT_CHIMNEY[1] + 0.2, HUT_CHIMNEY[2]), { n: 5, rise: 4.5, size: 0.45 })
    const [lx, , lz] = at(q, 2.4, 0, 2.6)
    add('lamp', lx, lz, { ry: q.ry })
    cyl(lx, lz, groundHeight(lx, lz), 0.2, 2.9)
    const [bx, , bz] = at(q, -0.6, 0, 3.1)
    addSolid('bench', bx, bz, { ry: q.ry })
    const [cx, , cz] = at(q, -2.8, 0, 0.6)
    add('coal', cx, cz, { s: 0.6, sink: 0.08 })
    const [kx, , kz] = at(q, 3.4, 0, -0.5)
    addSolid('logPile', kx, kz, { ry: q.ry, s: 0.7 })
    // the pile's top row of two logs stands above its end posts, so a second box over that row (sizes at s 1), up to
    // just under the logs' tops, keeps anyone who climbs the pile from standing sunk in them. The box up to the posts'
    // tops stays: one only up to the third row's top let a running walker climb the pile at a corner
    solidBox(kx, kz, items.logPile[items.logPile.length - 1].y, 0.47 * 0.7, 0.89 * 0.7, 2.0 * 0.7, q.ry)
    const [mx, , mz] = at(q, 3.2, 0, 5.4)
    addSolid('snowman', mx, mz, { ry: q.ry - 0.4, s: 0.85, sink: 0.06 })
    reserve(mx, mz, 1.2)
  }
  {
    // the valley's first engine, pensioned off on the last yards of a lifted siding in the field beyond the
    // viaduct, smokebox toward the line: the old water crane beside it, a crow on the chimney, a birch grown
    // up by the cab, the children's sledge by their ladder, a warning board nobody heeds
    const q = poseUV(481, 101, yawUV(-1, 0.08), 0)
    const [fx, , fz] = at(q, 0, 0, 6.2), [bx0, , bz0] = at(q, 0, 0, -7.0)
    const hF = groundHeight(fx, fz), hB = groundHeight(bx0, bz0)
    const rx = -Math.atan2(hF - hB, 13.2)
    q.y = Math.min(q.y, (hF + hB) / 2) - 0.12
    one('junction', OLD_ENGINE, q, { rx })
    const [ex, , ez] = at(q, 0, 0, 0.25)
    box(ex, ez, q.y, 1.36, 2.1, 4.1, q.ry)
    const [sx, , sz] = at(q, 0, 0, -7.25)
    const sq = poseXZ(sx, sz, q.ry, 0.1)
    one('junction', P.BUFFER_STOP, sq, { color: '#c4b4a4' })
    box(sx, sz, sq.y, 1.4, 0.8, 0.5, q.ry)
    const [wx, , wz] = at(q, -2.9, 0, -4.4)
    one('junction', P.WATER_CRANE, poseXZ(wx, wz, q.ry + 2.2, 0.06), { color: '#b9ab9c' })
    cyl(wx, wz, groundHeight(wx, wz), 0.35, 2.3)
    // a crow on the snow in the chimney
    const [cx, , cz] = at(q, 0, 0, 3.3)
    items.crow.push({ x: cx, z: cz, y: q.y + 4.2 * Math.cos(rx) - 3.3 * Math.sin(rx), ry: q.ry + 1.9, s: 1.7 })
    const rand = rng(4810)
    for (const [fam, lx, lz, sc, ry] of [
      ['birch', -3.3, -2.6, 0.95, 0.4], ['birchClump', 4.2, -9.4, 0.8, 1.1], ['scrubDark', -3.8, 4.6, 1.1, 0.2], ['bracken', 3.1, 5.4, 1.1, 2.0],
      ['bracken', 3.4, -5.4, 1.0, 0.7], ['drift', -3.5, -0.6, 1.0, 0.1], ['drift', 2.8, 3.4, 0.8, 1.4], ['oldSleepers', -3.9, 2.0, 1, 0.3],
      ['oldSleepers', 3.6, -6.8, 1, 1.9], ['sledge', 2.9, -0.2, 1, 1.2], ['warn', 2.4, 8.0, 1, 0], ['stump', -4.6, -6.4, 0.9, 0.5],
    ] as const) {
      const [x, , z] = at(q, lx + (rand() - 0.5) * 0.3, 0, lz + (rand() - 0.5) * 0.3)
      if (!isFree(x, z, 0, { rail: 6 })) continue
      const sink = fam === 'drift' ? 0.12 : fam === 'sledge' ? 0.02 : 0.05
      addSolid(fam, x, z, { s: sc, ry: q.ry + ry, sink }) // (only the warning board among these has a collider)
    }
    reserve(...xz(q, 0, -0.4), 8.6)
  }
  {
    // the platelayers' hut at the foot of the embankment beyond the farm crossing: their trolley lifted off
    // the line onto blocks beside it, sleeper steps up the bank to the track, new sleepers stacked, smoke
    const s0 = sAtU(MAIN_TRACK, 398, 150)
    const t = trackAt(MAIN_TRACK, s0)
    const h = besideTrack(MAIN_TRACK, s0, -15.5)
    const hq = poseXZ(h.x, h.z, Math.atan2(t.x - h.x, t.z - h.z), 0.08)
    one('junction', P.HUT, hq, { color: '#f1e4d2' })
    box(hq.x, hq.z, hq.y, 1.7, 1.6, 2.1, hq.ry)
    reserve(hq.x, hq.z, 3.6)
    puff(at(hq, HUT_CHIMNEY[0], HUT_CHIMNEY[1] + 0.2, HUT_CHIMNEY[2]), { n: 4, rise: 4, size: 0.4 })
    const tr = besideTrack(MAIN_TRACK, s0 + 5.2, -14.6)
    const tq = poseXZ(tr.x, tr.z, Math.atan2(t.dx, t.dz) + 0.12, 0.02)
    one('junction', TROLLEY_ON_BLOCKS, tq)
    box(tq.x, tq.z, tq.y, 0.95, 0.55, 1.35, tq.ry)
    reserve(tq.x, tq.z, 2.2)
    for (let k = 0; k < 4; k++) {
      const st = besideTrack(MAIN_TRACK, s0 - 3.4, -12.2 + k * 1.75)
      one('junction', STEP, poseXZ(st.x, st.z, Math.atan2(t.dx, t.dz) + Math.PI / 2, 0.02))
      reserve(st.x, st.z, 1.1)
    }
    const ss = besideTrack(MAIN_TRACK, s0 - 6.5, -16.5)
    // (0.8 m tall: clutter, with no collider, MASTER rule 8)
    add('sleeperStack', ss.x, ss.z, { ry: Math.atan2(t.dx, t.dz) + 0.1 })
    reserve(ss.x, ss.z, 2.1)
    const [lx, , lz] = at(hq, -2.3, 0, 2.5)
    add('lamp', lx, lz, { ry: hq.ry })
    cyl(lx, lz, groundHeight(lx, lz), 0.2, 2.9)
    reserve(lx, lz, 1)
    const [bx, , bz] = at(hq, 0.9, 0, 2.9)
    addSolid('brazier', bx, bz, {})
    reserve(bx, bz, 1)
  }
  {
    // the outer slope: staggered rows of snow fences with the drifts they catch on their lee side, and the
    // ruin of an old cottage looking down over the lookout meadow
    const rand = rng(4880)
    /**
     * A panel's box is 3.1 x 1.4 x 0.24 m on its pose. A run of them gets as few boxes as take in all its panels while
     * standing no more than 0.15 m off any panel's faces (the rows are staggered by up to ±0.25 m) on ground that varies
     * by 0.4 m at most under each, so a walker meets each box where the fence is.
     */
    const fenceRun = (r: Pose[]) => {
      const fit = (ps: Pose[]): Shape | null => {
        const a = ps[0], b = ps[ps.length - 1]
        let ux = Math.cos(a.ry), uz = -Math.sin(a.ry)
        if (ps.length > 1) {
          const l = Math.hypot(b.x - a.x, b.z - a.z)
          ux = (b.x - a.x) / l
          uz = (b.z - a.z) / l
        }
        let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity, y0 = Infinity, y1 = -Infinity
        const spans: [number, number][] = []
        for (const q of ps) {
          let p0 = Infinity, p1 = -Infinity
          for (const [lx, lz] of [[-1.55, -0.12], [1.55, -0.12], [-1.55, 0.12], [1.55, 0.12]]) {
            const [x, z] = toWorld(q.x, q.z, q.ry, lx, lz)
            const along = (x - a.x) * ux + (z - a.z) * uz, across = (z - a.z) * ux - (x - a.x) * uz
            s0 = Math.min(s0, along)
            s1 = Math.max(s1, along)
            p0 = Math.min(p0, across)
            p1 = Math.max(p1, across)
          }
          spans.push([p0, p1])
          t0 = Math.min(t0, p0)
          t1 = Math.max(t1, p1)
          y0 = Math.min(y0, q.y)
          y1 = Math.max(y1, q.y)
        }
        if (y1 - y0 > 0.4 || spans.some(([p0, p1]) => p0 - t0 > 0.15 || t1 - p1 > 0.15)) return null
        const ms = (s0 + s1) / 2, mt = (t0 + t1) / 2
        return { kind: 'box', x: a.x + ux * ms - uz * mt, y: (y0 + y1 + 1.4) / 2, z: a.z + uz * ms + ux * mt, hx: (s1 - s0) / 2, hy: (y1 + 1.4 - y0) / 2, hz: (t1 - t0) / 2, ry: Math.atan2(-uz, ux) }
      }
      let piece: Pose[] = []
      for (const q of r) {
        if (piece.length && !fit([...piece, q])) {
          colliders.push(fit(piece)!)
          piece = []
        }
        piece.push(q)
      }
      if (piece.length) colliders.push(fit(piece)!)
    }
    for (const [u0, v0, v1] of [[487, -3, -32], [495.5, -7, -29], [484.5, 45, 59]] as const) {
      // a run ends where a panel is left out
      let run: Pose[] = []
      for (let v = v0; v > v1; v -= 3.2) {
        if (rand() < 0.14) {
          if (run.length) fenceRun(run)
          run = []
          continue
        }
        const u = u0 + (rand() - 0.5) * 0.5
        const q = poseUV(u, v - 1.6, yawUV(-1, (rand() - 0.5) * 0.08), 0.08)
        if (!isFree(q.x, q.z, 0.4)) {
          if (run.length) fenceRun(run)
          run = []
          continue
        }
        placeAt('snowFence', q)
        run.push(q)
        reserve(q.x, q.z, 1.8)
        const [dx, , dz] = at(q, (rand() - 0.5) * 0.8, 0, -1.7 - rand() * 0.8)
        add('drift', dx, dz, { ry: q.ry + (rand() - 0.5) * 0.3, s: 0.75 + rand() * 0.35, sink: 0.12 })
      }
      if (run.length) fenceRun(run)
    }
    const rq = poseUV(497, 44.5, yawUV(-27, -19), 0.1)
    one('lookout', RUIN, rq)
    for (const [lx, lz, hx, hz] of [[-2.05, 2.3, 1.15, 0.25], [1.66, 2.3, 1.53, 0.25], [0, -2.3, 3.2, 0.25], [3.0, 0, 0.25, 2.1], [-3.0, 0, 0.25, 2.1]] as const) {
      const [x, , z] = at(rq, lx, 0, lz)
      box(x, z, rq.y, hx, 1.2, hz, rq.ry)
    }
    reserve(rq.x, rq.z, 5.6)
    for (const [lx, lz, fam, sc] of [[-4.6, 3.4, 'holly', 0.9], [4.4, -3.1, 'scrubDark', 1.1], [-4.2, -3.6, 'bracken', 1.2], [1.2, 4.6, 'drift', 0.9]] as const) {
      const [x, , z] = at(rq, lx, 0, lz)
      add(fam, x, z, { s: sc, ry: lx + lz, sink: fam === 'drift' ? 0.12 : 0.05 })
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the mine on its terrace: headframe, winding house, tipple over the branch, office and magazine

  const tip = poseUV(522, -53.5, yawUV(0, 1), 0.02)
  one('pithead', tippleProp(), tip)
  for (const s of [-1, 1]) {
    const [x, , z] = at(tip, s * 2.6, 0, 0)
    box(x, z, tip.y, 0.3, 3.0, 3.3, tip.ry)
  }
  reserve(...xz(tip, -6, 0), 9)
  const hf = poseUV(509.5, -67, yawUV(0, 1), 0.05)
  one('pithead', headframeProp(1), hf)
  box(hf.x, hf.z, hf.y, 2.4, 1.4, 2.4, hf.ry)
  for (const s of [-1, 1]) {
    const [x, , z] = at(hf, s * 3.0, 0, 0)
    cyl(x, z, hf.y, 0.3, 4)
  }
  reserve(hf.x, hf.z, 5)
  reserve(...xz(hf, 0, -6), 4)
  const wheel: Pose = { x: hf.x, y: hf.y + headframeWheelY(1), z: hf.z, ry: hf.ry }
  const wh = poseUV(509.5, -85, yawUV(0, 1), 0.05)
  one('pithead', windingHouseProp(), wh)
  box(wh.x, wh.z, wh.y, 3.6, 2.8, 4.6, wh.ry)
  {
    const [x, , z] = at(wh, WINDING_STACK[0], 0, WINDING_STACK[2])
    box(x, z, wh.y, 1.0, 7.5, 1.0, wh.ry)
  }
  reserve(wh.x, wh.z, 6.5)
  puff(at(wh, WINDING_STACK[0], WINDING_STACK[1] + 0.2, WINDING_STACK[2]), { n: 10, rise: 9, size: 1.0, color: COALSMOKE, speed: 0.09 })
  const of = poseUV(531, -63, yawUV(-1, 0), 0.05)
  one('pithead', mineOfficeProp(), of)
  box(of.x, of.z, of.y, 2.5, 1.6, 2.0, of.ry)
  reserve(of.x, of.z, 4)
  puff(at(of, -1.6, 4.8, -0.8), { n: 3, rise: 3, size: 0.35 })
  const mg = poseUV(531, -92, yawUV(-1, 0), 0.05)
  one('pithead', magazineProp(), mg)
  box(mg.x, mg.z, mg.y, 1.3, 1.2, 1.3, mg.ry)
  reserve(mg.x, mg.z, 2.6)
  {
    // ore carts on the tramways, one tipped at the spoil heap
    const c1 = narrow[0][3], c2 = narrow[1][6], c3 = narrow[1][narrow[1].length - 1]
    one('pithead', P.ORE_CART, { x: c1.x, y: c1.y, z: c1.z, ry: Math.atan2(c1.dx, c1.dz) })
    one('pithead', P.ORE_CART, { x: c2.x, y: c2.y, z: c2.z, ry: Math.atan2(c2.dx, c2.dz) })
    one('pithead', P.ORE_CART, { x: c3.x, y: c3.y - 0.05, z: c3.z, ry: Math.atan2(c3.dx, c3.dz) }, { rx: 0.5 })
    for (const [u, v, s] of [[514.5, -49.5, 1.0], [516, -70.5, 0.8], [491.5, -89.5, 1.3], [536, -57, 0.7]] as const) {
      add('oreHeap', wX(u, v), wZ(u, v), { s, ry: u, sink: 0.1 })
      reserve(wX(u, v), wZ(u, v), 1.8 * s)
    }
    stack('logPile', 524, -79, 1, 0.2, 1.4, 2.2, 1.0)
    for (const [u, v, du, dv] of [[515.5, -60.5, -1, 0], [502.5, -77, 1, 0.4], [527, -70, -1, 0]] as const) {
      const q = poseUV(u, v, yawUV(du, dv), 0.08)
      placeAt('lamp', q)
      cyl(q.x, q.z, q.y, 0.2, 2.9)
      reserve(q.x, q.z, 1)
    }
    cluster('barrel', 527, -66.5, 3, 1.4, 41, DRUMS)
    cluster('crate', 516.5, -88, 3, 1.6, 42, undefined, 0.8, 1.2)
    cluster('barrel', 504, -88.5, 2, 1.2, 43, DRUMS)
  }
  const fly: Layout['fly'] = []
  for (let i = 0; i < 4; i++) fly.push({ x: hf.x, y: hf.y + 26 + i * 1.6, z: hf.z, r: 11 + i * 3, w: 0.32 + i * 0.05, ph: i * 1.7 })
  // (the second flock circles over the yard's far side: centred on (206, -30), it flew over Codemas Central's forecourt)
  for (let i = 0; i < 4; i++) fly.push({ x: wX(196, -52), y: 19 + i * 1.4, z: wZ(196, -52), r: 14 + i * 4, w: -0.28 - i * 0.04, ph: i * 2.1 })

  // ------------------------------------------------------------------------------------------------------
  // the woodcutter's corner on the old-forest side, and deer in a clearing nearby

  {
    const q = poseUV(372, -79, yawUV(0.3, 1), 0.1)
    one('woodcutter', P.CABIN, q)
    box(q.x, q.z, q.y, 2.5, 1.6, 2.1, q.ry)
    reserve(q.x, q.z, 4)
    puff(at(q, CABIN_STOVE[0], CABIN_STOVE[1] + 0.2, CABIN_STOVE[2]), { n: 4, rise: 4, size: 0.4 })
    const [sx, , sz] = at(q, 1.5, 0, 5.6)
    one('woodcutter', P.SAWHORSE, poseXZ(sx, sz, q.ry + 0.4))
    reserve(sx, sz, 2)
    for (const [lx, lz, r] of [[-4.6, 3.6, 0.2], [4.8, -1.0, 1.4]] as const) {
      const [x, , z] = at(q, lx, 0, lz)
      add('logPile', x, z, { ry: q.ry + r })
      box(x, z, groundHeight(x, z), 1.4, 1.0, 2.2, q.ry + r)
      reserve(x, z, 2.6)
    }
    const rand = rng(372)
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2, d = 6 + rand() * 6
      const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d
      if (isFree(x, z, 0.4)) add('stump', x, z, { s: 0.8 + rand() * 0.5, ry: rand() * 6 })
    }
  }
  {
    const deer: [Fam, number, number, number][] = [['stag', 318, -70, yawUV(-0.9, 0.4)], ['doe', 322.5, -74, yawUV(0.3, 1)], ['doe', 314, -75.5, yawUV(1, 0.2)]]
    for (const [fam, u, v, ry] of deer) {
      const x = wX(u, v), z = wZ(u, v)
      add(fam, x, z, { ry, sink: 0.04 })
      reserve(x, z, 1.8)
    }
  }

  // ------------------------------------------------------------------------------------------------------
  // the backdrop on the hills: tunnel portal, high trestle, far headframes and spoil, a smoking chimney

  const portal = buildPortal(PORTAL_FACE_U, 70.7, mainY(PORTAL_FACE_U))
  one('backdrop', portal.prop, { x: portal.pos[0], y: portal.pos[1], z: portal.pos[2], ry: portal.yaw })
  colliders.push(...portal.colliders)
  one('backdrop', trestleProp(), { x: 0, y: 0, z: 0, ry: 0 })
  {
    const WHEEL = wheelProp(1.7)
    for (const [u, v, s] of [[632, -80, 0.8], [695, -112, 0.75]] as const) {
      const q = poseUV(u, v, yawUV(0.3, 1), 0.3)
      one('backdrop', headframeProp(s), q)
      one('backdrop', WHEEL, { ...q, y: q.y + headframeWheelY(s) }, { s })
    }
  }
  {
    const q = poseUV(652, -58, 0.4, 0.3)
    one('backdrop', chimneyProp(30), q)
    puff([q.x, q.y + 30.8, q.z], { n: 10, rise: 14, size: 2.0, color: COALSMOKE, speed: 0.06 })
  }

  // ------------------------------------------------------------------------------------------------------
  // the Christmas-tree plantation between the main line and the village fields: rows of young firs (the
  // station's tree lot is stocked from here) with gaps where trees have been cut, a sledge loaded with netted
  // trees, a stack waiting for the goods train, a sawhorse, a lantern and a fence along the line side

  {
    const rand = rng(6170)
    for (let k = 0; k < 7; k++) {
      const v = 76.5 + k * 3.1
      // a row's box holds a run of firs from the first to the last (a cut stump at either end stays outside it). It
      // reaches from under the run's lowest ground to 2.4 m over its highest, but never above its tallest fir's tip, so
      // a jump from higher ground can land on the treetops but on no shelf above them. A run ends before the ground
      // under its trees would vary by more than 0.5 m, so no box stands in mid-air over a low end
      let run: [number, number][] = []
      let lo = Infinity, hi = -Infinity
      let first = -1, last = -1, tip = -Infinity // the run's first and last fir (indices into run), its tallest fir's tip
      // boxes lie on the row's own line (the trees stray 0.2 m either side of it) and hold the trunks and the crowns'
      // core (0.5 m each side), so every face runs straight down the alleys with room for the slope's sideways push
      const rowRy = Math.atan2(-(wZ(1, v) - wZ(0, v)), wX(1, v) - wX(0, v))
      const endRun = () => {
        const top = Math.min(hi + 2.4, tip)
        if (last > first) {
          const ua = uOf(...run[first]), ub = uOf(...run[last])
          const mx = wX((ua + ub) / 2, v), mz = wZ((ua + ub) / 2, v), hx = (ub - ua) / 2 + 0.7
          box(mx, mz, lo - 0.2, hx, (top - lo + 0.2) / 2, 0.5, rowRy)
        } else if (last >= 0) cyl(run[last][0], run[last][1], lo - 0.2, 0.5, (top - lo + 0.2) / 2)
        for (const [x, z] of run) reserve(x, z, 1.15)
        run = []
        lo = Infinity
        hi = -Infinity
        first = last = -1
        tip = -Infinity
      }
      for (let u = 342 + (k % 2) * 1.2; u < 416; u += 2.4) {
        const ju = u + (rand() - 0.5) * 0.4, jv = v + (rand() - 0.5) * 0.4
        const x = wX(ju, jv), z = wZ(ju, jv)
        const cut = rand() < 0.12, s = 0.72 + rand() * 0.55, ry = rand() * 6
        if (!isFree(x, z, 1.0, { rail: 7 }) || slopeAt(x, z) > 12) {
          endRun()
          continue
        }
        const g = groundHeight(x, z)
        if (run.length && Math.max(hi, g) - Math.min(lo, g) > 0.5) endRun()
        if (cut) add('stump', x, z, { s: 0.45 + s * 0.2, ry })
        else {
          add('youngFir', x, z, { s, ry, sink: 0.04 })
          if (first < 0) first = run.length
          last = run.length
          tip = Math.max(tip, g - 0.04 + 2.15 * s) // YOUNG_FIR's top cone ends 2.15 m up at s = 1
        }
        run.push([x, z])
        lo = Math.min(lo, g)
        hi = Math.max(hi, g)
      }
      endRun()
    }
    // the working end, toward the lane: the loaded sledge, a stack ready to go down to the station's tree lot,
    // the sawhorse and a lantern on a post (hx, hz: the collider's half-sizes, 0 for none)
    const spots: [Prop | 'lamp', number, number, number, number, number][] = [
      [TREE_SLEDGE, 336.5, 77.4, yawUV(-1, -0.2), 0.65, 1.45],
      [TREE_STACK, 333.8, 71.2, yawUV(0, 1), 1.3, 1.5],
      [P.SAWHORSE, 338.8, 70.6, yawUV(0.4, 1), 0, 0],
      ['lamp', 340.2, 74.6, 0, 0, 0],
    ]
    for (const [what, u, v, ry, hx, hz] of spots) {
      const q = poseUV(u, v, ry, 0.05)
      if (!isFree(q.x, q.z, 0.6)) continue
      if (what === 'lamp') {
        placeAt('lamp', q)
        cyl(q.x, q.z, q.y, 0.2, 2.9)
      } else {
        one('plantation', what, q)
        if (hx) box(q.x, q.z, q.y, hx, 0.8, hz, q.ry)
      }
      reserve(q.x, q.z, Math.max(hx, hz, 0.6) + 0.8)
    }
    for (const [u, v] of [[339.4, 80.2], [337.0, 82.4], [341.2, 78.6]] as const) {
      const x = wX(u, v), z = wZ(u, v)
      if (isFree(x, z, 0.3)) add('stump', x, z, { s: 0.6, ry: u })
    }
    // the boundary fence along the line side, in runs (each run one collider)
    for (let u = 343; u < 414; u += 3.1) {
      const v = 73.6
      const q = poseUV(u, v, yawUV(1, 0) - Math.PI / 2, 0.06)
      if (!isFree(q.x, q.z, 0.2, { rail: 3.2 }) || slopeAt(q.x, q.z) > 14 || rand() < 0.08) {
        breakRun()
        continue
      }
      placeAt('fence', q)
      panel(q.x, q.z, q.ry)
      reserve(q.x, q.z, 1.3)
    }
    breakRun()
  }

  // ------------------------------------------------------------------------------------------------------
  // copses of birch, holly and juniper; rabbits by the embankments; a fox or two

  const copse = (u: number, v: number, rad: number, n: number, seed: number, clumpChance = 0.35, holly = 0, juniper = 0.12) => {
    const rand = rng(seed)
    let placed = 0
    for (let i = 0; i < n * 10 && placed < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rad
      const x = wX(u, v) + Math.cos(a) * d, z = wZ(u, v) + Math.sin(a) * d
      if (!isOpen(x, z, 1.2) || slopeAt(x, z) > 26) continue
      const roll = rand()
      if (roll < holly) {
        add('holly', x, z, { s: 0.9 + rand() * 0.5, ry: rand() * 6 })
        reserve(x, z, 1.2)
      } else if (roll < holly + juniper) {
        add('juniper', x, z, { s: 0.9 + rand() * 0.5, ry: rand() * 6 })
        reserve(x, z, 1.2)
      } else if (roll < holly + juniper + clumpChance) {
        add('birchClump', x, z, { s: 0.85 + rand() * 0.3, ry: rand() * 6, sink: 0.15 })
        cyl(x, z, groundHeight(x, z), 0.75, 3)
        reserve(x, z, 2.6)
      } else {
        add('birch', x, z, { s: 0.8 + rand() * 0.45, ry: rand() * 6, sink: 0.15 })
        cyl(x, z, groundHeight(x, z), 0.22, 3)
        reserve(x, z, 1.8)
      }
      placed++
    }
  }
  copse(132, -24, 9, 6, 901)
  copse(158, -34, 7, 5, 902)
  copse(118, -20, 6, 3, 903)
  copse(300, -50, 10, 7, 904)
  copse(336, -66, 12, 9, 905)
  copse(352, -86, 10, 7, 906)
  copse(398, -90, 12, 9, 907)
  copse(430, -104, 9, 6, 908)
  copse(470, -50, 9, 6, 909)
  copse(486, 10, 10, 6, 910)
  copse(458, 34, 8, 5, 911)
  copse(392, 82, 8, 5, 912, 0.25, 0.3)
  copse(268, 56, 9, 6, 913, 0.25, 0.35)
  copse(212, 30, 8, 5, 914, 0.25, 0.4)
  copse(168, 18, 7, 4, 915, 0.2, 0.45)
  copse(538, 30, 8, 5, 916)
  copse(410, 30, 8, 5, 917)
  copse(538, -28, 7, 4, 918)
  {
    const rand = rng(77)
    const spots: [number, number][] = [[372, 30], [394, 52], [348, 70], [462, 62], [500, 52], [300, 62], [190, 25], [430, -30]]
    for (const [u, v] of spots) {
      const x = wX(u, v) + (rand() - 0.5) * 4, z = wZ(u, v) + (rand() - 0.5) * 4
      if (isFree(x, z, 0.2)) add('rabbit', x, z, { ry: rand() * 6, s: 1.3, sink: 0.02 })
    }
  }
  const hares: Runner[] = [
    { x: wX(383, 44), z: wZ(383, 44), r: 4.5, w: 0.35, ph: 0 },
    { x: wX(318, 72), z: wZ(318, 72), r: 3.8, w: -0.4, ph: 2 },
    { x: wX(476, 30), z: wZ(476, 30), r: 5, w: 0.3, ph: 4 },
  ]
  const foxes: Runner[] = [
    { x: wX(196, 20), z: wZ(196, 20), r: 4.5, w: 0.24, ph: 1 },
    { x: wX(404, -60), z: wZ(404, -60), r: 7, w: -0.2, ph: 3 },
  ]
  for (const h of [...hares, ...foxes]) reserve(h.x, h.z, h.r + 0.9)
  // (the first fox's loop reached onto Codemas Central's forecourt: it runs 2 m further out, its keep-out left where it
  // was, so the fill lands where it always has)
  foxes[0] = { ...foxes[0], x: wX(194, 20), z: wZ(194, 20) }

  // ------------------------------------------------------------------------------------------------------
  // sleepers: on the ground they're one instanced set; on the viaduct deck they're their own set

  const sleepers: Item[] = []
  const bridgeSleepers: Item[] = []
  for (const it of sleeperItems(TRACKS.flatMap((t) => visibleRuns(t).map((pts) => ({ pts, gauge: t.gauge }))))) (it.y - groundHeight(it.x, it.z) > 0.5 ? bridgeSleepers : sleepers).push(it)
  for (const it of sleeperItems(narrow.map((pts) => ({ pts, gauge: 0.6 })), 0.9, 9, -0.02)) sleepers.push({ ...it, sy: 0.1 / SLEEPER_H, sz: 0.16 / 0.24 })
  for (const it of sleeperItems(stubs.map((pts) => ({ pts, gauge: 1.435 })), 0.8, 13)) sleepers.push(it)

  // ------------------------------------------------------------------------------------------------------
  // the districts: merge each bucket into one mesh (the census counts it once, at its centre)

  const districts: District[] = []
  for (const [name, list] of buckets) {
    const geo = mergeGeometries(list, false)
    if (!geo) continue
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    districts.push({ name, geo, shadow: name !== 'backdrop' })
  }
  // (the census counts each district once, at the centre of where its pieces stood before the ring railway: above)
  for (const [name, bb] of censusBox) tally((bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, name)
  const glow = glowParts.length ? mergeGeometries(glowParts, false) : null
  glow?.computeBoundingSphere()

  // ------------------------------------------------------------------------------------------------------
  // fill: every 15 m cell of open ground gets a few things that suit its zone

  type Pick = { fam: Fam; w: number; s0: number; s1: number; sink?: number; n?: number; col?: 'birch' | 'clump' | 'stone' | 'log' | 'prop'; tall?: boolean }
  const PAL_FILL: Record<string, Pick[]> = {
    yard: [
      { fam: 'oldSleepers', w: 3, s0: 0.9, s1: 1.1 },
      { fam: 'coal', w: 2, s0: 0.35, s1: 0.7, sink: 0.1 },
      { fam: 'barrel', w: 1.5, s0: 0.9, s1: 1.05, col: 'prop' },
      { fam: 'crate', w: 1.5, s0: 0.8, s1: 1.15, col: 'prop' },
      { fam: 'drift', w: 2, s0: 0.7, s1: 1.2, sink: 0.1 },
      { fam: 'tuft', w: 1, s0: 0.8, s1: 1.2, n: 4 },
    ],
    mine: [
      { fam: 'oreHeap', w: 2.5, s0: 0.6, s1: 1.1, sink: 0.1 },
      { fam: 'stone', w: 3, s0: 0.6, s1: 1.6, col: 'stone' },
      { fam: 'oldSleepers', w: 1, s0: 0.9, s1: 1.1 },
      { fam: 'barrel', w: 0.8, s0: 0.9, s1: 1.05, col: 'prop' },
      { fam: 'tuft', w: 1, s0: 0.8, s1: 1.2, n: 3 },
      { fam: 'drift', w: 1.5, s0: 0.7, s1: 1.3, sink: 0.1 },
    ],
    gully: [
      { fam: 'stone', w: 4, s0: 0.8, s1: 2.6, col: 'stone' },
      { fam: 'scrub', w: 2, s0: 0.8, s1: 1.4, tall: true },
      { fam: 'scrubDark', w: 1.5, s0: 0.8, s1: 1.3, tall: true },
      { fam: 'tuft', w: 2, s0: 0.8, s1: 1.3, n: 4 },
      { fam: 'drift', w: 2, s0: 0.8, s1: 1.4, sink: 0.12 },
      { fam: 'bracken', w: 1.5, s0: 0.8, s1: 1.3 },
      { fam: 'reeds', w: 1.2, s0: 0.8, s1: 1.2 },
    ],
    forest: [
      { fam: 'birch', w: 2, s0: 0.8, s1: 1.25, sink: 0.15, col: 'birch', tall: true },
      { fam: 'birchClump', w: 1.2, s0: 0.85, s1: 1.15, sink: 0.15, col: 'clump', tall: true },
      { fam: 'scrubDark', w: 2, s0: 0.8, s1: 1.5, tall: true },
      { fam: 'stump', w: 2, s0: 0.8, s1: 1.3 },
      { fam: 'bracken', w: 2.5, s0: 0.8, s1: 1.4, n: 3 },
      { fam: 'stone', w: 1, s0: 0.6, s1: 1.4, col: 'stone' },
      { fam: 'drift', w: 1, s0: 0.8, s1: 1.3, sink: 0.12 },
      { fam: 'fallenLog', w: 1.4, s0: 0.85, s1: 1.15, sink: 0.06, col: 'log' },
      { fam: 'juniper', w: 1.2, s0: 0.8, s1: 1.3, tall: true },
    ],
    village: [
      { fam: 'tuft', w: 2, s0: 0.8, s1: 1.3, n: 5 },
      { fam: 'holly', w: 2, s0: 0.8, s1: 1.3, tall: true },
      { fam: 'scrub', w: 1.5, s0: 0.8, s1: 1.4, tall: true },
      { fam: 'drift', w: 2, s0: 0.8, s1: 1.4, sink: 0.12 },
      { fam: 'stump', w: 0.8, s0: 0.8, s1: 1.2 },
      { fam: 'birch', w: 1, s0: 0.8, s1: 1.2, sink: 0.15, col: 'birch', tall: true },
      { fam: 'stone', w: 0.6, s0: 0.5, s1: 1.0, col: 'stone' },
      { fam: 'juniper', w: 0.8, s0: 0.7, s1: 1.1, tall: true },
    ],
    lineside: [
      { fam: 'tuft', w: 3, s0: 0.8, s1: 1.3, n: 5 },
      { fam: 'stone', w: 2, s0: 0.5, s1: 1.3, col: 'stone' },
      { fam: 'drift', w: 2, s0: 0.8, s1: 1.4, sink: 0.12 },
      { fam: 'scrub', w: 1.2, s0: 0.8, s1: 1.3, tall: true },
      { fam: 'oldSleepers', w: 1, s0: 0.9, s1: 1.1 },
      { fam: 'bracken', w: 1.2, s0: 0.8, s1: 1.3, n: 2 },
    ],
    field: [
      { fam: 'tuft', w: 2.5, s0: 0.8, s1: 1.3, n: 5 },
      { fam: 'stone', w: 2, s0: 0.6, s1: 1.6, col: 'stone' },
      { fam: 'drift', w: 2, s0: 0.8, s1: 1.5, sink: 0.12 },
      { fam: 'scrub', w: 1.5, s0: 0.8, s1: 1.4, tall: true },
      { fam: 'stump', w: 1, s0: 0.8, s1: 1.2 },
      { fam: 'birch', w: 1, s0: 0.8, s1: 1.2, sink: 0.15, col: 'birch', tall: true },
      { fam: 'bracken', w: 1, s0: 0.8, s1: 1.3, n: 2 },
      { fam: 'scrubDark', w: 0.8, s0: 0.8, s1: 1.3, tall: true },
      { fam: 'juniper', w: 0.7, s0: 0.8, s1: 1.2, tall: true },
      { fam: 'fallenLog', w: 0.5, s0: 0.8, s1: 1.0, sink: 0.06, col: 'log' },
    ],
  }
  const zoneOf = (u: number, v: number, x: number, z: number) => {
    const off = Math.atan2(v, u)
    if (Math.hypot(u - 518, v + 76) < 34) return 'mine'
    if (u > 160 && u < 292 && v < -8 && v > -64) return 'yard'
    if (Math.abs(u - gullyU(v)) < 17 && Math.abs(off) < 0.2) return 'gully'
    if (off < -0.1) return 'forest'
    if (off > 0.1 && u < 400) return 'village'
    if (railDistance(x, z) < 16) return 'lineside'
    return 'field'
  }
  const fill = rng(2024)
  const pickFrom = (list: Pick[], have: Set<string>) => {
    const avail = list.filter((p) => !have.has(p.fam))
    const pool = avail.length ? avail : list
    let t = fill() * pool.reduce((a, p) => a + p.w, 0)
    for (const p of pool) if ((t -= p.w) <= 0) return p
    return pool[pool.length - 1]
  }
  for (let row = 0; row < 30; row++)
    for (let col = 0; col < 20; col++) {
      const uc = 102 + (row + 0.5) * 15, vc = -150 + (col + 0.5) * 15
      if (Math.abs(Math.atan2(vc, uc)) >= 15 * DEG) continue
      const xc = wX(uc, vc), zc = wZ(uc, vc)
      if (Math.hypot(xc, zc) > 552) continue
      if (Math.hypot(xc - POI_X, zc - POI_Z) < 50) continue
      const key = row * 100 + col
      let have = cells.get(key)
      if (!have) cells.set(key, (have = new Set()))
      const want = 3
      let guard = 0
      while (have.size < want && guard++ < 7) {
        const zone = zoneOf(uc, vc, xc, zc)
        const pk = pickFrom(PAL_FILL[zone], have)
        // find a free point inside the cell
        let ok = false
        for (let tr = 0; tr < 14 && !ok; tr++) {
          const u = uc + (fill() - 0.5) * 14, v = vc + (fill() - 0.5) * 14
          const x = wX(u, v), z = wZ(u, v)
          const big = pk.col === 'birch' || pk.col === 'clump'
          if (!isFree(x, z, big ? 1.2 : pk.col === 'log' ? 1.0 : 0.3)) continue
          if (pk.tall && clearingAt(u, v) < 0.6) continue
          if ((big || pk.col === 'log') && slopeAt(x, z) > (big ? 26 : 14)) continue
          if (cellKey(x, z) !== key) continue
          ok = true
          const s = pk.s0 + fill() * (pk.s1 - pk.s0)
          const n = pk.n ?? 1
          for (let i = 0; i < n; i++) {
            const a = fill() * Math.PI * 2, d = i === 0 ? 0 : 0.6 + fill() * 1.6
            const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
            if (i > 0 && !isFree(px, pz, 0.1)) continue
            add(pk.fam, px, pz, { s: s * (i === 0 ? 1 : 0.75 + fill() * 0.4), ry: fill() * Math.PI * 2, sink: pk.sink ?? 0.05 })
          }
          if (pk.col === 'birch') {
            cyl(x, z, groundHeight(x, z), 0.22, 3)
            reserve(x, z, 1.8)
          } else if (pk.col === 'clump') {
            cyl(x, z, groundHeight(x, z), 0.75, 3)
            reserve(x, z, 2.6)
          } else if (pk.col === 'stone' && s > 1.25) {
            colliders.push({ kind: 'ball', x, y: groundHeight(x, z) + 0.15 * s, z, r: 0.75 * s })
            reserve(x, z, s)
          } else {
            // everything else: stones whose ball tops 1 m (0.9 s) get the same ball as the big ones, smaller ones
            // being clutter (MASTER rule 8), and the logs and the yard's and the mine's drums and crates (one item
            // each, the last added) whatever colliders solid() gives their props; the reserves stay as they were, so
            // the rest of the fill lands where it always has
            const it = items[pk.fam][items[pk.fam].length - 1]
            if (pk.col === 'stone' && 0.9 * s >= 1 && solidOK(x, z, 0.75 * s)) colliders.push({ kind: 'ball', x, y: groundHeight(x, z) + 0.15 * s, z, r: 0.75 * s })
            else if (pk.col === 'log' || pk.col === 'prop') solid(pk.fam, x, z, it.y, s, it.ry)
            reserve(x, z, pk.col === 'log' ? 2.2 : 0.6)
          }
        }
        if (!ok) have.add(`skip-${guard}`)
      }
    }

  // ------------------------------------------------------------------------------------------------------
  // Codemas Central: take out every item that reaches in (by its family's box under its own matrix, as the rail survey
  // tests instances), every fence and hedge panel among them (its run splits there) and every collider (by its centre
  // and reach)

  if (boxes) {
    const o = new THREE.Object3D(), bb = new THREE.Box3()
    const gonePanels = new Set<string>()
    for (const fam of FAMS) {
      const box = boxes[fam]
      if (!box) continue
      items[fam] = items[fam].filter((it) => {
        if (movedItems.has(it)) return true
        o.position.set(it.x, it.y, it.z)
        o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
        const s = it.s ?? 1
        o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
        o.updateMatrix()
        bb.copy(box).applyMatrix4(o.matrix)
        if (!boxInRail(bb.min.x, bb.min.z, bb.max.x, bb.max.z)) return true
        if (fam === 'fence' || fam === 'hedge') gonePanels.add(`${it.x},${it.z}`)
        return false
      })
    }
    const split: Panel[][] = []
    for (const r of fenceRuns) {
      let cur: Panel[] = []
      for (const q of r) {
        if (!gonePanels.has(`${q.x},${q.z}`)) cur.push(q)
        else if (cur.length) {
          split.push(cur)
          cur = []
        }
      }
      if (cur.length) split.push(cur)
    }
    fenceRuns.splice(0, fenceRuns.length, ...split)
    for (let i = colliders.length - 1; i >= 0; i--) if (shapeInRail(colliders[i])) colliders.splice(i, 1)
  }

  // ------------------------------------------------------------------------------------------------------
  // fence colliders: one long box per run of panels, from the run's lowest ground to 1.2 m over its highest. A run
  // on a slope is cut where the ground under it would vary by more than 0.4 m, so no box stands far over its fence

  const fenceBox = (r: Panel[], lo: number, hi: number) => {
    const a = r[0], b = r[r.length - 1]
    // along the run: from its first panel to its last (the allotments' u sides run along their panels' −x), or a lone
    // panel's own x
    let ux = Math.cos(a.ry), uz = -Math.sin(a.ry)
    if (r.length > 1) {
      const l = Math.hypot(b.x - a.x, b.z - a.z)
      ux = (b.x - a.x) / l
      uz = (b.z - a.z) / l
    }
    const ax = a.x - ux * 1.55, az = a.z - uz * 1.55
    const bx = b.x + ux * 1.55, bz = b.z + uz * 1.55
    const len = Math.hypot(bx - ax, bz - az)
    colliders.push({ kind: 'box', x: (ax + bx) / 2, y: (lo + hi + 1.2) / 2, z: (az + bz) / 2, hx: len / 2, hy: (hi + 1.2 - lo) / 2, hz: 0.08, ry: Math.atan2(-(bz - az), bx - ax) })
  }
  for (const r of fenceRuns) {
    let piece: Panel[] = []
    let lo = Infinity, hi = -Infinity
    for (const q of r) {
      const gy = groundHeight(q.x, q.z)
      if (piece.length && Math.max(hi, gy) - Math.min(lo, gy) > 0.4) {
        fenceBox(piece, lo, hi)
        piece = []
        lo = Infinity
        hi = -Infinity
      }
      piece.push(q)
      lo = Math.min(lo, gy)
      hi = Math.max(hi, gy)
    }
    fenceBox(piece, lo, hi)
  }

  // the moved cottage and allotments stand where the fill and the scatter, keeping to the old keep-outs, may have put
  // a bush or a stone: those come out, with any collider at the same spot, so nothing grows through a garden fence
  {
    const [du, dv] = ALLOTMENTS_SHIFT
    const under = (x: number, z: number) => {
      const u = uOf(x, z), v = vOf(x, z)
      if (u > 234.5 + du && u < 253.5 + du && v > 20 + dv && v < 34 + dv) return true
      return Math.abs(u - COTTAGE_1[0]) < 6.4 && v > COTTAGE_1[1] - 6.4 && v < COTTAGE_1[1] + 3.6
    }
    const gone = new Set<string>()
    for (const fam of FAMS) {
      items[fam] = items[fam].filter((it) => {
        if (movedItems.has(it) || !under(it.x, it.z)) return true
        gone.add(`${it.x},${it.z}`)
        return false
      })
    }
    if (gone.size) for (let i = colliders.length - 1; i >= 0; i--) if (gone.has(`${colliders[i].x},${colliders[i].z}`)) colliders.splice(i, 1)
  }

  // boxes that continue one another (the viaduct's deck and parapets span by span, fence pieces end to end) become
  // one box: same section (yaw within 0.01 rad, height and depth within 2 cm, centres within 5 cm of one level and one
  // line) and meeting or overlapping end to end, within 0.1 m. The merged box is the pieces' union
  {
    type Box = Extract<Shape, { kind: 'box' }>
    const bx = colliders.filter((c): c is Box => c.kind === 'box')
    const up = bx.map((_, i) => i)
    const find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])))
    for (let i = 0; i < bx.length; i++)
      for (let j = i + 1; j < bx.length; j++) {
        const a = bx[i], b = bx[j], ra = a.ry ?? 0
        const turn = (((ra - (b.ry ?? 0)) % Math.PI) + Math.PI) % Math.PI
        if (Math.min(turn, Math.PI - turn) > 0.01 || Math.abs(a.hy - b.hy) > 0.02 || Math.abs(a.hz - b.hz) > 0.02 || Math.abs(a.y - b.y) > 0.05) continue
        const c = Math.cos(ra), sn = Math.sin(ra), dx = b.x - a.x, dz = b.z - a.z
        if (Math.abs(dx * sn + dz * c) <= 0.05 && Math.abs(dx * c - dz * sn) - a.hx - b.hx < 0.1) up[find(i)] = find(j)
      }
    const groups = new Map<number, Box[]>()
    bx.forEach((b, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), b]))
    for (const g of groups.values()) {
      if (g.length < 2) continue
      const a = g[0], ra = a.ry ?? 0, c = Math.cos(ra), sn = Math.sin(ra)
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity
      for (const b of g) {
        const dx = b.x - a.x, dz = b.z - a.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c
        x0 = Math.min(x0, lx - b.hx)
        x1 = Math.max(x1, lx + b.hx)
        z0 = Math.min(z0, lz - b.hz)
        z1 = Math.max(z1, lz + b.hz)
        y0 = Math.min(y0, b.y - b.hy)
        y1 = Math.max(y1, b.y + b.hy)
      }
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
      const m: Shape = { kind: 'box', x: a.x + mx * c + mz * sn, y: (y0 + y1) / 2, z: a.z - mx * sn + mz * c, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, ry: ra }
      // (the rail survey measures a collider's reach from its centre, so a long box near the line or Central's
      // footprint can read as reaching in where its pieces don't: those keep their pieces)
      if (shapeInRail(m)) continue
      colliders[colliders.indexOf(a)] = m
      for (const b of g.slice(1)) colliders.splice(colliders.indexOf(b), 1)
    }
  }

  // every building and bigger set piece should stand in one of the biome's pine-free KEEP_CLEAR circles (they
  // are listed there by hand, as pure data), unless the yard or the station's own clear ring (64 m, the shared
  // forest's) covers it: say so in development if one has been moved out
  if (import.meta.env?.DEV)
    for (const st of sites) {
      const u = uOf(st.x, st.z), v = vOf(st.x, st.z)
      if (yardMask(u, v) >= 0.5 || Math.hypot(u - 330, v) + st.r < 62) continue
      // (KEEP_CLEAR_MOVED: the pieces the ring railway moved, kept clear by the biome's pineVeto)
      if (![...KEEP_CLEAR, ...KEEP_CLEAR_MOVED].some(([ku, kv, kr]) => Math.hypot(u - ku, v - kv) + st.r <= kr + 0.5))
        console.warn(`station: a set piece at u ${u.toFixed(1)}, v ${v.toFixed(1)} (r ${st.r.toFixed(1)}) is outside KEEP_CLEAR`)
    }

  return {
    sites,
    items,
    colliders,
    districts,
    glow,
    sleepers,
    bridgeSleepers,
    narrow,
    stubs,
    path,
    lane: laneDrawn,
    stream,
    sledgeRuns,
    wires,
    smoke,
    turntable,
    wheel,
    fire,
    gate,
    star,
    fly,
    hares,
    foxes,
    shunterSmoke: { x: 0, y: 0.84 + 2.7 + 0.5, z: 2.3, n: 3, rise: 3.6, size: 0.48, color: STEAM, speed: 0.15 },
  }
}
