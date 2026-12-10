/**
 * The plan of the Frost Kingdom (11 o'clock), computed once: landmarks into merged world-space bags, every prop
 * family's instances, the ground sheets, the colliders and the critters' haunts. Zones by radius:
 *   104–170  the entrance: ice gateposts, a frost grove with the frozen picnic, the sword in the ice, sastrugi
 *   170–260  the Great Ice Arch over the path, the Frozen Court (right), the penguins' hill and the Labyrinth (left)
 *   260–420  the Avenue of Pillars to the castle, crevasses with ice bridges, the skating lane, crystal fields
 *   420–552  four glacier terraces faced with ice columns, the Crystal Spires and the crown, the queen's sleigh
 *   552–860  the glacier's ice front and valley, seracs, ice cliffs, ridge spires and the aurora
 */
import * as THREE from 'three'
import type { Item, Shape } from '../scatter'
import { blocked } from '../frame'
import { noise } from '../biomes/util'
import { CREV_WALL, crevasseQuery, CREVASSES, CW, FLATS, MOUNDS, OUT, rampAt, riserR, riserW, SITES, TERRACE, VALLEY, valleyHalf, valleyOff, WIND } from '../biomes/castle'
import { CLEARING_RADIUS, clockPos } from '../../../lib/config'
import { itemClear, type LocalBox, RAIL_CLEAR, railClear } from '../../rail/clear'
import { railBlocked, trackCoords } from '../../rail/route'
import { bridges, crystalCore, type Ctx, crystalSpireCluster, frozenCourt, greatArch, labyrinth, PILLAR_FLAME_Y, push } from './landmarks'
import { crown, frozenChest, frozenPicnic, skatingLane, sleigh, swordInIce, workbench } from './vignettes'
import { auroraGeo, glacierFront, glacierSheet, iceCliffs, ridgeSpires, seracs } from './backdrop'
import { disc, ribbon } from './sheets'
import { at, D2R, local, meshSlope, meshY, onSlope, polarOf, rng, uv, YAW_OUT, yawTo } from './util'
import { bag, block, cone } from './geo'
import { PAL } from './props'
import { FAMS, itemMatrix, itemTint } from './fams'
import { castlePerches } from './fortress'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const HOUR = 11
/** Props stay inside |off| ≤ 14.5° (a centre may sit at most 0.5 m past it, less its own radius `pad`). */
const EDGE_DEG = 14.5
const POI = (() => {
  const [x, z] = clockPos(HOUR)
  return { x, z }
})()

// ---------------------------------------------------------------------------------------------------------
// Keep-outs

type Circle = { x: number; z: number; r: number }
type Capsule = { ax: number; az: number; bx: number; bz: number; r: number }
const circles: Circle[] = []
const capsules: Capsule[] = []
const keepCircle = (x: number, z: number, r: number) => circles.push({ x, z, r })
const keepLine = (pts: [number, number][], r: number) => {
  for (let i = 0; i < pts.length - 1; i++) capsules.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], r })
}
function segDist(px: number, pz: number, c: Capsule) {
  const dx = c.bx - c.ax, dz = c.bz - c.az
  const l2 = dx * dx + dz * dz || 1
  let t = ((px - c.ax) * dx + (pz - c.az) * dz) / l2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(px - c.ax - dx * t, pz - c.az - dz * t)
}
/** On a terrace riser's column band (or within `pad` of it)? */
function onColumns(r: number, off: number, pad = 0) {
  if (r < 400 || r > 560) return false
  for (let k = 0; k < 4; k++) {
    if (rampAt(k, off) > 0.12) continue
    const rr = riserR(k, off), w = riserW(k, off)
    if (r > rr - w / 2 - 0.8 - pad && r < rr - w / 2 + 4.6 + pad) return true
  }
  return false
}
/** True where a scattered prop may go (clear of landmarks, paths, crevasses, columns, the castle). */
function free(x: number, z: number, pad = 0) {
  const p = polarOf(x, z)
  if (p.r < CLEARING_RADIUS + 14) return false
  if (p.r * Math.sin((Math.abs(p.off) - EDGE_DEG) * D2R) > 0.5 - Math.max(0, pad)) return false
  if (p.r < 318 && Math.abs(p.r * Math.sin(p.off * D2R)) < 4.2 + pad) return false
  if (Math.hypot(x - POI.x, z - POI.z) < 46 + pad) return false
  for (const c of circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return false
  for (const c of capsules) if (segDist(x, z, c) < c.r + pad) return false
  for (const c of CREVASSES) if (crevasseQuery(c, x, z).d < CREV_WALL + 0.8 + pad) return false
  if (onColumns(p.r, p.off, pad)) return false
  return true
}

// ---------------------------------------------------------------------------------------------------------
// Scatter (area-even over the wedge, spacing grid; ground height from the mesh only for accepted points)

type Spot = { x: number; y: number; z: number; r: number; off: number; t: number; u: number }
function spread(seed: number, n: number, o: { r0: number; r1: number; edge?: number; spacing?: number; density?: (x: number, z: number, r: number, off: number) => number; pad?: number; filter?: (x: number, z: number, r: number, off: number) => boolean; tries?: number; off0?: number; off1?: number }) {
  const rand = rng(seed)
  const out: Spot[] = []
  const cell = Math.max(o.spacing ?? 1, 1)
  const grid = new Map<number, Spot[]>()
  const key = (i: number, j: number) => (i + 2000) * 8192 + (j + 2000)
  const a0 = o.r0 * o.r0, a1 = o.r1 * o.r1
  const lo = o.off0 ?? -(o.edge ?? 14.85), hi = o.off1 ?? o.edge ?? 14.85
  const tries = n * (o.tries ?? 14)
  for (let i = 0; i < tries && out.length < n; i++) {
    const r = Math.sqrt(a0 + rand() * (a1 - a0))
    const off = lo + rand() * (hi - lo)
    const t = rand(), u = rand(), d = rand()
    const [x, z] = at(r, off)
    if (o.density && d > o.density(x, z, r, off)) continue
    if (!free(x, z, o.pad ?? 0)) continue
    if (o.filter && !o.filter(x, z, r, off)) continue
    if (o.spacing) {
      const ci = Math.floor(x / cell), cj = Math.floor(z / cell)
      let near = false
      for (let a = -1; a <= 1 && !near; a++)
        for (let b = -1; b <= 1 && !near; b++) {
          const list = grid.get(key(ci + a, cj + b))
          if (list) for (const s of list) if ((s.x - x) ** 2 + (s.z - z) ** 2 < o.spacing * o.spacing) near = true
        }
      if (near) continue
    }
    const s: Spot = { x, y: meshY(x, z), z, r, off, t, u }
    out.push(s)
    if (o.spacing) {
      const k = key(Math.floor(x / cell), Math.floor(z / cell))
      const l = grid.get(k)
      if (l) l.push(s)
      else grid.set(k, [s])
    }
  }
  return out
}
/** Points in a disc around (cx, cz), each checked with free(). */
function around(seed: number, cx: number, cz: number, R: number, n: number, pad = 0, spacing = 0) {
  const rand = rng(seed)
  const out: Spot[] = []
  for (let i = 0; i < n * 10 && out.length < n; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * R
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    if (!free(x, z, pad)) continue
    if (spacing && out.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < spacing * spacing)) continue
    const p = polarOf(x, z)
    out.push({ x, y: meshY(x, z), z, r: p.r, off: p.off, t: rand(), u: rand() })
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------

export type Layout = ReturnType<typeof layout>

export function layout() {
  circles.length = 0
  capsules.length = 0
  const cx: Ctx = { ice: bag(), iceOuter: bag(), snowy: bag(), glow: bag(), shell: bag(), clear: bag(), core: bag(), shapes: [], flames: [], items: {}, perches: [] }
  const far = bag()
  const items = cx.items
  const add = (fam: string, s: { x: number; z: number; y?: number }, extra: Partial<Item> = {}) => push(cx, fam, { x: s.x, y: s.y ?? meshY(s.x, s.z), z: s.z, ...extra })
  const shapes = cx.shapes
  const cylAt = (x: number, z: number, r: number, h: number, y = meshY(x, z)) => shapes.push({ kind: 'cyl', x, y: y + h / 2 - 0.2, z, r, hh: h / 2 })
  /** Clear of the rail corridor by 6 m past a collider's reach (what `rail.conflicts(6)` checks). */
  const offRail = (x: number, z: number, reach: number) => !railBlocked(x, z, reach + 1.5)
  /** A crystalsA cluster (item at y, scale sc, yaw ry) stands 1.4 m per unit: from s 1 up its main crystal is solid. */
  const crystalsACol = (x: number, z: number, y: number, sc: number, ry: number) => {
    const c = crystalCore('A', x, y, z, sc, ry)
    if (sc >= 1 && offRail(c.x, c.z, c.r)) shapes.push(c)
  }
  /** A small crystalsB cluster (s 0.34–0.52 stands 1–1.5 m): its main crystal is solid. */
  const crystalsBCol = (x: number, z: number, y: number, sc: number, ry: number) => {
    const c = crystalCore('B', x, y, z, sc, ry)
    if (offRail(c.x, c.z, c.r)) shapes.push(c)
  }
  /** An ice lantern (1 m tall on its mound): 0.4 m across inside its corner posts, up into its roof's cap (no stepping over). */
  const lanternCol = (x: number, z: number) => {
    if (offRail(x, z, 0.2)) cylAt(x, z, 0.2, 1.06)
  }

  const windYaw = Math.atan2(WIND[0], WIND[1])
  /** A royal banner on its pole, with one thin box round the pole and the cloth (which hangs at local +X). */
  const bannerAt = (x: number, z: number, y: number, ry: number) => {
    add('banner', { x, z }, { y, ry })
    shapes.push({ kind: 'box', x: x + Math.cos(ry) * 0.58, y: y + 2.55, z: z - Math.sin(ry) * 0.58, hx: 0.72, hy: 2.55, hz: 0.14, ry })
  }

  // ---- landmarks and their keep-outs -----------------------------------------------------------------------
  greatArch(cx)
  crystalSpireCluster(cx, SITES.spires.x, SITES.spires.z, 4141, 1, true)
  frozenCourt(cx)
  const lab = labyrinth(cx)
  const brs = bridges(cx)
  swordInIce(cx)
  frozenPicnic(cx)
  const sleighTracks = sleigh(cx)
  const laneGeo = skatingLane(cx)
  {
    // the lane's verges: frost ferns, crystal flowers and ice mushrooms just outside the lantern posts
    const A = SITES.laneA, B = SITES.laneB
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz)
    const nx = -dz / len, nz = dx / len
    const rand = rng(3131)
    for (let t = 0.06; t <= 0.95; t += 0.068)
      for (const side of [-1, 1]) {
        const o = side * (6.4 + rand() * 0.9)
        const x = A.x + dx * t + nx * o, z = A.z + dz * t + nz * o
        const k = rand(), ry = rand() * 6, v = rand()
        if (k < 0.5) add('frostFern', { x, z }, { y: meshY(x, z) - 0.03, ry, s: 0.8 + v * 0.5 })
        else if (k < 0.82) add('flowers', { x, z }, { y: meshY(x, z) - 0.02, ry, color: v < 0.5 ? '#bff4ff' : '#d2c0ff' })
        else add('iceShroom', { x, z }, { y: meshY(x, z) - 0.02, ry, s: 0.8 + v * 0.4 })
      }
  }
  workbench(cx)
  crown(cx)
  frozenChest(cx)
  const toe = glacierFront(cx)
  iceCliffs(far, shapes)
  ridgeSpires(cx)

  // crystals and shards gathered among the giant spires (before the spires' keep-out goes in)
  for (const s of around(91, SITES.spires.x, SITES.spires.z, 15, 26, 0, 2.2)) {
    if (Math.hypot(s.x - SITES.spires.x, s.z - SITES.spires.z) < 4.5) continue
    if (s.t < 0.8) {
      add(s.t < 0.55 ? 'crystalsA' : 'shards3', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.8 + s.u * 0.6 })
      if (s.t < 0.55) crystalsACol(s.x, s.z, s.y - 0.08, 0.8 + s.u * 0.6, s.u * 6)
    } else {
      add('crystalsB', s, { y: s.y - 0.1, ry: s.u * 6, s: 0.38 + s.u * 0.14 })
      crystalsBCol(s.x, s.z, s.y - 0.1, 0.38 + s.u * 0.14, s.u * 6)
    }
  }
  keepCircle(SITES.arch.x, SITES.arch.z, 15)
  keepCircle(SITES.court.x, SITES.court.z, 16.5)
  keepCircle(SITES.labyrinth.x, SITES.labyrinth.z, 19.5)
  keepCircle(SITES.spires.x, SITES.spires.z, 16)
  keepCircle(SITES.sleigh.x, SITES.sleigh.z, 9)
  {
    const [x, z] = at(SITES.sleigh.r - 7, SITES.sleigh.off - 0.5)
    keepCircle(x, z, 5.5)
  }
  keepCircle(SITES.sword.x, SITES.sword.z, 4.5)
  keepCircle(SITES.picnic.x, SITES.picnic.z, 4.5)
  keepCircle(SITES.workbench.x, SITES.workbench.z, 4.5)
  keepCircle(SITES.crown.x, SITES.crown.z, 3.5)
  keepLine([[SITES.laneA.x, SITES.laneA.z], [SITES.laneB.x, SITES.laneB.z]], 7.2)
  for (const b of brs) keepLine([[b.ax, b.az], [b.bx, b.bz]], 2.6)

  // the penguins' slide: from the top of their hill down its path-facing flank
  const hill = MOUNDS[0]
  const slideTop: [number, number] = [hill.x + CW[0] * 2, hill.z + CW[1] * 2]
  const slideEnd: [number, number] = [hill.x + CW[0] * 21 - OUT[0] * 3, hill.z + CW[1] * 21 - OUT[1] * 3]
  keepLine([slideTop, slideEnd], 3.2)
  keepCircle(hill.x, hill.z, 3.5)

  // ---- two lanes kept clear of tall things: the sight line from the clearing to the Crystal Spires (so they
  // show over the snowfields from the tree) and the white stag's walk along the outermost terrace -------------
  const stagPath: [number, number][] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, off = -6 + t * 16
    const lo = riserR(3, off) + 5.4, hi = 549
    stagPath.push(at(lo + (hi - lo) * (0.5 + 0.35 * Math.sin(t * Math.PI * 2)), off))
  }
  const tallCaps: Capsule[] = []
  {
    const [ax, az] = at(70, -1), [bx, bz] = at(440, -5)
    tallCaps.push({ ax, az, bx, bz, r: 7 })
    for (let i = 0; i < stagPath.length - 1; i++) tallCaps.push({ ax: stagPath[i][0], az: stagPath[i][1], bx: stagPath[i + 1][0], bz: stagPath[i + 1][1], r: 3.2 })
  }
  const tallOk = (x: number, z: number) => tallCaps.every((c) => segDist(x, z, c) > c.r)

  // ---- footpaths (trodden snow), with lanterns -------------------------------------------------------------
  const courtYaw = Math.atan2(-CW[0], -CW[1])
  const courtGate: [number, number] = [SITES.court.x + Math.sin(courtYaw) * 14.6, SITES.court.z + Math.cos(courtYaw) * 14.6]
  const swordFront: [number, number] = [SITES.sword.x - CW[0] * 3.6, SITES.sword.z - CW[1] * 3.6]
  const c1 = brs[0]
  const c3 = brs[1]
  const labWest: [number, number] = [lab.entrances[0][0], lab.entrances[0][2]]
  const labNorth: [number, number] = [lab.entrances[1][0], lab.entrances[1][2]]
  const laneA: [number, number] = [SITES.laneA.x - (SITES.laneB.x - SITES.laneA.x) * 0.07, SITES.laneA.z - (SITES.laneB.z - SITES.laneA.z) * 0.07]
  const rampOff = TERRACE.ramps[0][0]
  const ramp1: [number, number][] = [at(riserR(0, rampOff) - 16, rampOff + 0.4), at(riserR(0, rampOff) + 14, rampOff - 0.2)]
  const paths: [number, number][][] = [
    [uv(224, 2.4), uv(229, 10), [(uv(229, 10)[0] + courtGate[0]) / 2, (uv(229, 10)[1] + courtGate[1]) / 2], courtGate],
    [uv(144, 2.4), uv(148, 7.5), swordFront],
    [swordFront, [(swordFront[0] + c1.ax) / 2 - CW[0] * 1.5, (swordFront[1] + c1.az) / 2 - CW[1] * 1.5], [c1.ax, c1.az]],
    [[c1.bx, c1.bz], uv(200, 26), uv(214, 26.5), courtGate],
    [uv(246, -2.4), uv(250, -10), labWest],
    [labNorth, uv(300, -51), uv(338, -58), laneA],
    [uv(361, -6.5), uv(375, -12), [c3.ax, c3.az]],
    [[c3.bx, c3.bz], uv(410, -27), ramp1[0], ramp1[1], at(SITES.crown.r - 6, SITES.crown.off + 0.2)],
  ]
  for (const p of paths) keepLine(p, 2.0)
  const pathColor = (u: number, v: number, x: number, z: number, out: THREE.Color) => {
    const e = Math.abs(v)
    const n = noise(x * 0.3, z * 0.3) * 0.5 + 0.5
    out.set('#b7cbe6').lerp(new THREE.Color('#d8e6f5'), Math.min(1, e * e * 0.9 + n * 0.25))
    void u
  }
  const footGeos = paths.map((p) => ribbon(p, 2.5, pathColor, { rows: 4, step: 1.6, lift: 0.05, taper: 4 }))
  for (const t of sleighTracks) footGeos.push(ribbon(t, 0.26, (_u, _v, _x, _z, out) => out.set('#9fb8da'), { rows: 1, step: 1.1, lift: 0.04, taper: 3 }))
  // lanterns along the footpaths, alternating sides
  paths.forEach((p, pi) => {
    let acc = 4
    let side = 1
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      const dx = (bx - ax) / len, dz = (bz - az) / len
      for (; acc < len; acc += 11) {
        const x = ax + dx * acc - dz * side * 2.1, z = az + dz * acc + dx * side * 2.1
        side = -side
        const pp = polarOf(x, z)
        if (Math.hypot(x - POI.x, z - POI.z) < 44) continue
        if (pp.r < 318 && Math.abs(pp.r * Math.sin(pp.off * D2R)) < 3.4) continue
        add('lantern', { x, z }, { y: meshY(x, z) - 0.04, ry: pi + acc })
        lanternCol(x, z)
      }
      acc -= len
    }
  })

  // ---- the spoke path: ice flagstones, gateposts, lanterns ------------------------------------------------
  {
    const rand = rng(1717)
    // pointy-ended hexagons (a corner toward the castle), rows 0.8 m apart, offset by half a stone
    const R = 0.57, gap = 0.04
    const dv = Math.sqrt(3) * R + gap, du = 1.5 * R + gap * 0.87
    for (let i = 0; ; i++) {
      const u = 105.5 + i * du
      if (u > 289.6) break
      for (let j = -3; j <= 3; j++) {
        const v = j * dv + (i % 2) * dv * 0.5
        if (Math.abs(v) > 2.3) continue
        const worn = Math.abs(v) > 1.8 ? 0.28 : 0.05
        if (rand() < worn) continue
        const [x, z] = uv(u, v)
        const yaw = YAW_OUT + (rand() - 0.5) * 0.05
        const c = rand()
        add('flagstone', { x, z }, { y: meshY(x, z) - 0.035, ...onSlope(x, z, yaw), s: (R / 0.53) * (0.98 + rand() * 0.04), color: c < 0.18 ? '#8fc4ea' : c < 0.55 ? '#b4dbf3' : c < 0.85 ? '#a3d1f0' : '#cde9f8' })
      }
    }
    // the kingdom's gateposts where the path leaves the clearing, set wide enough that the Crystal Spires (off -5,
    // 400 m out) stand clear inside the left post as seen from the path's mouth
    for (const side of [-1, 1]) {
      const [x, z] = uv(108, side * 7.6)
      add('gatepost', { x, z }, { y: meshY(x, z) - 0.15, ry: YAW_OUT })
      cylAt(x, z, 1.0, 5)
      if (side < 0) {
        const p = local(x, meshY(x, z) - 0.15 + 5.07, z, YAW_OUT, 0.52, 0, -0.32)
        cx.perches.push({ x: p[0], y: p[1], z: p[2], ry: YAW_OUT + Math.PI + 0.5 })
      }
      const [bx, bz] = uv(110.5, side * 9.8)
      bannerAt(bx, bz, meshY(bx, bz) - 0.1, YAW_OUT + Math.PI + (side > 0 ? Math.PI : 0))
      keepCircle(x, z, 3)
    }
    // lanterns lining the path in pairs
    for (let u = 118; u <= 254; u += 17) {
      if (Math.abs(u - SITES.arch.r) < 9) continue
      for (const side of [-1, 1]) {
        const [x, z] = uv(u, side * 3.5)
        add('lantern', { x, z }, { y: meshY(x, z) - 0.04, ry: u })
        lanternCol(x, z)
      }
    }
  }

  // ---- the Avenue of Pillars and its banners -------------------------------------------------------------
  for (let i = 0; i < 5; i++) {
    const u = 250 + i * 8
    for (const side of [-1, 1]) {
      const [x, z] = uv(u, side * 5.4)
      const y = meshY(x, z) - 0.15
      add('pillar', { x, z }, { y, ry: YAW_OUT })
      cx.flames.push({ x, y: y + PILLAR_FLAME_Y, z, s: 1.05 })
      cylAt(x, z, 0.85, 5.4)
      if (i < 4) {
        const [bx, bz] = uv(u + 4, side * 6.6)
        const bry = YAW_OUT - (side * Math.PI) / 2 + Math.PI / 2
        bannerAt(bx, bz, meshY(bx, bz) - 0.1, bry)
        if ((i === 1 && side > 0) || (i === 3 && side < 0)) {
          const p = local(bx, meshY(bx, bz) - 0.1 + 4.39, bz, bry, 1.15, 0, 0)
          cx.perches.push({ x: p[0], y: p[1], z: p[2], ry: bry + Math.PI / 2 })
        }
      }
    }
  }

  // ---- terraces: walls of hexagonal ice columns on every riser, ramps left open ---------------------------
  {
    const rand = rng(2323)
    for (let k = 0; k < 4; k++) {
      let run: { x: number; z: number; yLow: number; yHigh: number }[] = []
      // the run's columns that stand well up (top 0.8 m or more over their terrace)
      let tall: { x: number; z: number; r: number; top: number; row: number; yHigh: number; ground: number }[] = []
      const flush = () => {
        if (run.length >= 2) {
          const a = run[0], b = run[run.length - 1]
          const len = Math.hypot(b.x - a.x, b.z - a.z)
          const yLow = Math.min(...run.map((q) => q.yLow)), yHigh = Math.max(...run.map((q) => q.yHigh))
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2
          const yaw = Math.atan2(b.x - a.x, b.z - a.z)
          // the box's centre sits 1.4 m behind the face, toward the upper terrace
          const p = polarOf(mx, mz)
          const [ox, oz] = at(p.r + 1.4, p.off)
          shapes.push({ kind: 'box', x: ox, y: (yLow - 0.6 + yHigh + 0.3) / 2, z: oz, hx: 1.5, hy: (yHigh + 0.3 - yLow + 0.6) / 2, hz: len / 2 + 0.5, ry: yaw })
          // a cylinder in each column that stands 0.8 m or more over where players walk: the box's top for rows
          // 0–2 (from there up), the terrace behind for row 3 (just past the box, from the ground up)
          const deck = yHigh + 0.3
          for (const c of tall) {
            if (!offRail(c.x, c.z, c.r)) continue
            if (c.row < 3) {
              if (c.top - deck >= 0.8) cylAt(c.x, c.z, c.r, c.top - 0.1 - deck, deck + 0.2)
            } else if (c.top - c.yHigh >= 0.8) cylAt(c.x, c.z, c.r, c.top + 0.1 - c.ground, c.ground)
          }
        }
        run = []
        tall = []
      }
      const r0 = TERRACE.S[k]
      const dOff = (1.05 / r0) / D2R
      let lastRun = -1
      for (let off = -14.4; off <= 14.4; off += dOff) {
        const ramp = rampAt(k, off)
        const rr = riserR(k, off), w = riserW(k, off)
        const [fx, fz] = at(rr - w / 2, off)
        const spires = Math.hypot(fx - SITES.spires.x, fz - SITES.spires.z) < 24
        const crev = CREVASSES.some((c) => crevasseQuery(c, fx, fz).d < CREV_WALL + 4)
        if (ramp > 0.12 || spires || crev) {
          flush()
          continue
        }
        const yLow = meshY(...at(rr - w / 2 - 2.5, off))
        const yHigh = meshY(...at(rr + w / 2 + 2.5, off))
        const tops = [0.28, 0.42, 0.18, 0.02]
        for (let row = 0; row < 4; row++) {
          const o2 = off + (row % 2 ? dOff / 2 : 0)
          const [x, z] = at(rr - w / 2 + 0.25 + row * 0.95, o2)
          const top = yHigh + tops[row] + (rand() - 0.5) * 0.5 + (rand() < 0.12 ? 0.6 + rand() * 0.9 : 0)
          const bottom = Math.max(Math.min(yLow, meshY(x, z)) - 0.5, meshY(x, z) - 2.05)
          const s = 1.02 + rand() * 0.14
          add('column', { x, z }, { y: bottom, sx: s, sz: s, sy: top - bottom, ry: rand() * 1.05, color: rand() < 0.3 ? '#d6ecff' : '#ffffff' })
          if (top - yHigh >= 0.8) tall.push({ x, z, r: 0.4 * s, top, row, yHigh, ground: meshY(x, z) })
        }
        run.push({ x: fx, z: fz, yLow, yHigh })
        if (run.length * 1.05 > 24) {
          flush()
          lastRun = off
        }
      }
      flush()
      void lastRun
      // ramps: a pair of lantern posts at each foot (clear of the columns and the border, on level ground)
      for (const ro of TERRACE.ramps[k]) {
        const rr = riserR(k, ro)
        for (const dOffR of [-4.6, 4.6]) {
          const [x, z] = at(rr - 15, ro + dOffR * (r0 / (rr - 15)) * 0.98)
          if (!free(x, z, -1) || Math.abs(polarOf(x, z).off) > 14.2 || meshSlope(x, z).deg > 12) continue
          add('lanternPost', { x, z }, { y: meshY(x, z) - 0.05 })
          cylAt(x, z, 0.3, 2.7)
        }
      }
      // frozen waterfalls spilling down the column faces near each ramp
      for (const ro of TERRACE.ramps[k])
        for (const d of [-7.5, 7.5]) {
          const off = ro + d
          if (Math.abs(off) > 13.8) continue
          const rr = riserR(k, off), w = riserW(k, off)
          if (rampAt(k, off) > 0.12) continue
          const [x, z] = at(rr - w / 2 - 0.15, off)
          const yLow = meshY(...at(rr - w / 2 - 2.5, off)), yHigh = meshY(...at(rr + w / 2 + 2.5, off))
          const h = yHigh - yLow + 0.4
          add('icefall', { x, z }, { y: yLow - 0.15, sx: 2.4, sy: h, sz: 2, ry: yawTo(x, z, 0, 0) })
        }
    }
  }

  // ---- crevasse lips: slabs of blue ice leaning in over the chasm from both rims, shards between -------------
  {
    const rand = rng(3131)
    const nearBridge = (x: number, z: number) => brs.some((q) => segDist(x, z, { ax: q.ax, az: q.az, bx: q.bx, bz: q.bz, r: 0 }) < 3.4)
    const railSink = bag()
    for (const c of CREVASSES) {
      for (let s = 2.5; s < c.len - 2.5; s += 1.3 + rand() * 1.1) {
        let rem = s
        let g = c.seg[0]
        for (const q of c.seg) {
          g = q
          if (rem <= q.len) break
          rem -= q.len
        }
        const px = g.ax + g.dx * rem, pz = g.az + g.dz * rem
        const ends = Math.min(1, s / 9, (c.len - s) / 9)
        for (const side of [-1, 1]) {
          // slabs of every size, some missing (gaps along the lip), a few big ones hanging icicles over the chasm
          if (rand() < 0.2) continue
          const d = CREV_WALL - 0.8 + rand() * 0.7 - (1 - ends) * 1.2
          const x = px - g.dz * side * d, z = pz + g.dx * side * d
          if (nearBridge(x, z)) continue
          const yaw = Math.atan2(-g.dz, g.dx) + (rand() - 0.5) * 0.7
          const lean = -side * (0.2 + rand() * 0.5)
          const big = rand() < 0.22
          const L = big ? 2.4 + rand() * 1.2 : 0.9 + rand() * 1.4, Hh = (big ? 3.2 + rand() * 1.0 : 1.6 + rand() * 1.6) * (0.55 + 0.45 * ends), T = 0.45 + rand() * 0.5
          const y = meshY(x, z) - 1.35 * (0.6 + 0.4 * ends)
          const navy = rand() < 0.5, rz = (rand() - 0.5) * 0.3, glacierTop = rand() < 0.5
          // (a slab the ring line's crevasse bridge would pass through, its lean out over the chasm included, is laid
          // into a bag that is never drawn, so that every draw is made as before: train.md §4.8)
          const lip = T / 2 + Hh * Math.abs(Math.sin(lean))
          const railSlab = !itemClear({ x, z, ry: yaw }, [-L / 2, L / 2, -lip, lip])
          const ob = railSlab ? railSink : cx.iceOuter
          // where the slab stands 0.8 m or more proud, upright boxes inside it (up to 2.4 m over the ground at its
          // foot), each on the plate's mid-plane half-way up its share: the plate leans tan(lean) per metre toward the
          // chasm and drifts along by rz, so a box is only as deep as fits inside the leaning plate (at least 0.2 m,
          // which may stand up to 0.1 m proud of a face) and as long as fits between its drifting ends; a slab whose box
          // would stand out more gets two or three, one above another
          const ground = meshY(x, z), a = Math.abs(lean)
          const proud = y + Hh * Math.cos(a) * Math.cos(rz) - ground
          if (proud >= 0.8) {
            const H = Math.min(proud - 0.1 - 0.42 * L * Math.abs(Math.sin(rz)) * Math.cos(a), 2.4) + 0.1
            const fit = (n: number) => {
              const hb = H / n, hz = Math.min(0.42 * T, Math.max(0.1, (T / Math.cos(a) - hb * Math.tan(a)) / 2 - 0.03))
              return { hb, hz, over: (hb / 2) * Math.tan(a) + hz - T / 2 / Math.cos(a) }
            }
            const n = fit(1).over <= 0.1 ? 1 : fit(2).over <= 0.1 ? 2 : 3
            const { hb, hz } = fit(n)
            const hx = Math.min(0.42 * L, L / 2 / Math.cos(rz) - ((hb / 2) * Math.abs(Math.tan(rz))) / Math.cos(a) - 0.03)
            for (let k = 0; k < n; k++) {
              const lo = ground - 0.1 + hb * k, h = lo + hb / 2 - y
              const inward = h * Math.tan(a), along = (-h * Math.tan(rz)) / Math.cos(a)
              const bx = x - side * Math.sin(yaw) * inward + Math.cos(yaw) * along
              const bz = z - side * Math.cos(yaw) * inward - Math.sin(yaw) * along
              if (!railSlab && offRail(bx, bz, hx)) shapes.push({ kind: 'box', x: bx, y: lo + hb / 2, z: bz, hx, hy: hb / 2, hz, ry: yaw })
            }
          }
          ob.at(x, y, z, yaw, () => {
            ob.add(block(1, 1, 1), navy ? PAL.navy : PAL.deep, { scale: [L, Hh, T], rot: [0, 0, rz], top: glacierTop ? PAL.glacier : PAL.ice, flat: true })
            if (big || rand() < 0.3) {
              // icicles hanging from the overhanging edge (the slab leans out over the chasm)
              const n = 2 + Math.floor(rand() * 3)
              for (let k = 0; k < n; k++) {
                const len = 0.35 + rand() * 0.7
                // (counter-rotated by the lean so they hang plumb)
                const hx = (rand() - 0.5) * L * 0.8, hy = Hh - 0.12, hz = -side * T * 0.5
                const cy = Math.cos(lean), sy = Math.sin(lean)
                ob.add(cone(1, 1, 5), PAL.iceLite, { pos: [hx, hy + (-len / 2) * cy, hz + (len / 2) * sy], rot: [Math.PI - lean, rand() * 3, 0], scale: [0.07 + rand() * 0.06, len, 0.07], top: PAL.white })
              }
            }
          }, 1, lean)
          if (rand() < 0.3) {
            const d2 = d + 1.3 + rand() * 0.8
            const sx = px - g.dz * side * d2, sz = pz + g.dx * side * d2
            add(rand() < 0.5 ? 'shards3' : 'shards1', { x: sx, z: sz }, { y: meshY(sx, sz) - 0.1, ry: rand() * 6, s: 0.7 + rand() * 0.8 })
          }
        }
      }
    }
  }

  // ---- crystal fields and clusters ---------------------------------------------------------------------------
  const fields: [number, number, number, number][] = [
    // r, off, radius, strength
    [452, -5, 30, 1],
    [150, 6, 16, 0.8],
    [255, 13, 14, 0.7],
    [366, 10.5, 18, 0.8],
    [296, -4.5, 14, 0.6],
    [505, -11.5, 22, 0.8],
    [430, 7, 16, 0.6],
    [190, -12.6, 12, 0.6],
    [538, 6, 16, 0.7],
  ].map(([r, o, R, s]) => {
    const [x, z] = at(r, o)
    return [x, z, R, s]
  })
  const fieldAt = (x: number, z: number) => {
    let f = 0
    for (const [fx, fz, R, s] of fields) {
      const d = Math.hypot(x - fx, z - fz)
      if (d < R) f = Math.max(f, s * (1 - d / R))
    }
    return f
  }
  const sugar = (off: number) => off < -11.2
  const pastel = ['#ffd2ea', '#e2cfff', '#cdf3e4', '#ffe6c8']
  {
    const rand = rng(4545)
    for (const s of spread(11, 34, { r0: 112, r1: 548, spacing: 9, pad: 1.5, density: (x, z) => 0.05 + fieldAt(x, z) * 1.6, filter: tallOk })) {
      add('crystalsC', s, { y: s.y - 0.15, ry: s.t * 6, s: 0.8 + s.u * 0.5, color: sugar(s.off) ? pastel[Math.floor(s.u * 4)] : undefined })
      cylAt(s.x, s.z, 1.3, 3.5)
    }
    // mid-size clusters: most 1–1.5 m (s ≤ 0.52; the tallest crystal is 2.9 m at s 1), about one in six grown
    // tall; each with a collider
    for (const s of spread(12, 96, { r0: 110, r1: 550, spacing: 5, pad: 0.8, density: (x, z) => 0.12 + fieldAt(x, z) * 1.5 })) {
      const tall = rand() < 0.17 && tallOk(s.x, s.z)
      add('crystalsB', s, { y: s.y - 0.1, ry: s.t * 6, s: tall ? 0.95 + s.u * 0.4 : 0.34 + s.u * 0.18, color: sugar(s.off) || rand() < 0.04 ? pastel[Math.floor(s.u * 4)] : undefined })
      if (tall) cylAt(s.x, s.z, 1.0, 2.2)
      else crystalsBCol(s.x, s.z, s.y - 0.1, 0.34 + s.u * 0.18, s.t * 6)
    }
    for (const s of spread(13, 190, { r0: 108, r1: 552, spacing: 3, density: (x, z) => 0.2 + fieldAt(x, z) * 1.3 })) {
      add('crystalsA', s, { y: s.y - 0.06, ry: s.t * 6, s: 0.7 + s.u * 0.8, color: sugar(s.off) ? pastel[Math.floor(s.u * 4)] : undefined })
      crystalsACol(s.x, s.z, s.y - 0.06, 0.7 + s.u * 0.8, s.t * 6)
    }
  }

  // ---- rime-frosted trees in groves ---------------------------------------------------------------------------
  const grove = (x: number, z: number, r: number, off: number) => {
    const n = noise(x * 0.016 + 4.2, z * 0.016 - 8.1)
    let d = Math.max(0, (n + 0.05) * 1.6)
    if (r > 552) d *= 0.4
    if (Math.abs(off) > 11) d += 0.25
    return Math.min(1, d * (1 - fieldAt(x, z)))
  }
  {
    // every tree taller than a player gets a collider; tall trees keep out of the spires' sight line and the
    // stag's walk
    for (const s of spread(21, 78, { r0: 112, r1: 552, spacing: 6.5, pad: 2.5, density: grove, filter: tallOk })) {
      const sc = 0.75 + s.t * 0.55
      add('rimeSpire', s, { y: s.y - 0.25, ry: s.u * 6, s: sc })
      cylAt(s.x, s.z, 0.45 * sc + 0.15, 3)
    }
    for (const s of spread(22, 36, { r0: 112, r1: 552, spacing: 7.5, pad: 3, density: (x, z, r, off) => grove(x, z, r, off) * 0.9, filter: tallOk })) {
      const sc = 0.8 + s.t * 0.5
      add('snowGhost', s, { y: s.y - 0.3, ry: windYaw + Math.PI / 2 + (s.u - 0.5) * 0.5, s: sc })
      cylAt(s.x, s.z, 1.3 * sc, 4)
    }
    for (const s of spread(23, 28, { r0: 112, r1: 552, spacing: 9, pad: 2.5, density: (x, z, r, off) => 0.25 + grove(x, z, r, off) * 0.6, filter: tallOk })) {
      add('frostOak', s, { y: s.y - 0.2, ry: s.u * 6, s: 0.85 + s.t * 0.4 })
      cylAt(s.x, s.z, 0.42, 3)
    }
    // crystal trees stand in little groves of two or three round one shared collider
    for (const s of spread(24, 16, { r0: 112, r1: 552, spacing: 10, pad: 2.5, density: (x, z) => 0.1 + fieldAt(x, z) * 1.2, filter: tallOk })) {
      const n = s.t < 0.5 ? 3 : 2
      for (let i = 0; i < n; i++) {
        const a = s.u * 6.283 + (i * 6.283) / n
        const x = s.x + Math.sin(a) * 1.05, z = s.z + Math.cos(a) * 1.05
        add('crystalTree', { x, z }, { y: meshY(x, z) - 0.15, ry: a * 2.3 + i, s: 0.8 + ((s.t * 7.3 + i * 0.37) % 1) * 0.5 })
      }
      cylAt(s.x, s.z, 1.3, 3.2)
    }
  }

  // ---- the open snowfields: sastrugi, drifts, shards, flowers -------------------------------------------------
  const open = (x: number, z: number, r: number, off: number) => 1 - grove(x, z, r, off) * 0.8
  for (const s of spread(31, 560, { r0: 106, r1: 552, spacing: 4.2, density: open })) add(s.t < 0.6 ? 'sastrugiA' : 'sastrugiB', s, { y: s.y - 0.04, ry: windYaw + (s.u - 0.5) * 0.3, s: 0.85 + s.t * 0.5 })
  for (const s of spread(32, 200, { r0: 106, r1: 552, spacing: 6, density: () => 0.7 })) add(s.t < 0.65 ? 'drift' : 'driftLong', s, { y: s.y - 0.12, ry: windYaw + Math.PI / 2 + (s.u - 0.5) * 0.6, s: 0.6 + s.t * 0.7 })
  for (const s of spread(33, 240, { r0: 106, r1: 552, spacing: 3, density: (x, z) => 0.25 + fieldAt(x, z) })) add(s.t < 0.45 ? 'shards1' : s.t < 0.85 ? 'shards3' : 'shards5', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.6 + s.t * 1.1 })
  for (const s of spread(34, 230, { r0: 106, r1: 552, spacing: 2.5, density: (x, z) => 0.15 + fieldAt(x, z) * 1.4 })) add(s.t < 0.7 ? 'flowers' : 'flowersBig', s, { y: s.y - 0.02, ry: s.u * 6, color: s.u < 0.5 ? '#bff4ff' : s.u < 0.8 ? '#d2c0ff' : '#c4ffe0' })
  // frost ferns as ground cover, glass mushrooms under the trees, old blue ice boulders out in the open
  for (const s of spread(36, 340, { r0: 106, r1: 552, spacing: 3.2, density: (x, z) => 0.45 + fieldAt(x, z) * 0.5 })) add('frostFern', s, { y: s.y - 0.03, ry: s.u * 6, s: 0.8 + s.t * 0.7 })
  for (const s of spread(37, 70, { r0: 110, r1: 552, spacing: 4, density: (x, z, r, off) => grove(x, z, r, off) * 1.4 })) add('iceShroom', s, { y: s.y - 0.02, ry: s.u * 6, s: 0.9 + s.t * 0.8, color: s.u < 0.6 ? undefined : '#e2d0ff' })
  // (every boulder is collided: the collider's top sits at the boulder's crown, 0.95 m per unit of scale, and its
  // radius inside the boulder's narrow way, 0.85 m per unit)
  for (const s of spread(38, 32, { r0: 112, r1: 552, spacing: 14, pad: 1.5, density: (x, z, r, off) => 0.35 + 0.5 * (1 - grove(x, z, r, off)), filter: tallOk })) {
    const sc = 0.8 + s.t * 1.1
    add('iceBoulder', s, { y: s.y - 0.35 * sc, ry: s.u * 6, s: sc })
    cylAt(s.x, s.z, 0.85 * sc, 0.95 * sc + 0.2)
  }
  // the terrace plateaus: crystal clusters, big shards, glass mushrooms and flowers between the risers, frost oaks
  {
    const flat = (_x: number, _z: number, r: number) => (r > 436 ? 0.85 : 0)
    for (const s of spread(51, 120, { r0: 436, r1: 552, spacing: 5, pad: 1, density: flat })) {
      const k = s.t
      if (k < 0.3) {
        add('crystalsB', s, { y: s.y - 0.1, ry: s.u * 6, s: 0.36 + s.u * 0.16 })
        crystalsBCol(s.x, s.z, s.y - 0.1, 0.36 + s.u * 0.16, s.u * 6)
      } else if (k < 0.5) add('shards5', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.8 + s.u * 0.6 })
      else if (k < 0.66) add('iceShroom', s, { y: s.y - 0.02, ry: s.u * 6, s: 1 + s.u * 0.6 })
      else if (k < 0.82) {
        add('crystalsA', s, { y: s.y - 0.06, ry: s.u * 6, s: 0.9 + s.u * 0.5 })
        crystalsACol(s.x, s.z, s.y - 0.06, 0.9 + s.u * 0.5, s.u * 6)
      } else add('flowersBig', s, { y: s.y - 0.02, ry: s.u * 6, color: s.u < 0.5 ? '#c4ffe0' : '#bff4ff' })
    }
    for (const s of spread(52, 9, { r0: 440, r1: 550, spacing: 16, pad: 2, density: flat, filter: tallOk })) {
      add('frostOak', s, { y: s.y - 0.2, ry: s.u * 6, s: 0.9 + s.t * 0.4 })
      cylAt(s.x, s.z, 0.42, 3)
    }
  }
  // the very edges of the wedge (so the border cells are never bare)
  for (const [o0, o1, seed] of [[-14.5, -13.0, 41], [13.0, 14.5, 42]] as const)
    for (const s of spread(seed, 90, { r0: 106, r1: 552, off0: o0, off1: o1, spacing: 5 })) {
      const k = s.t
      if (k < 0.35) add('sastrugiA', s, { y: s.y - 0.04, ry: windYaw + (s.u - 0.5) * 0.3, s: 0.8 + s.u * 0.4 })
      else if (k < 0.55) add('frostFern', s, { y: s.y - 0.03, ry: s.u * 6, s: 1 })
      else if (k < 0.75) add('drift', s, { y: s.y - 0.12, ry: windYaw + Math.PI / 2 + s.u, s: 0.5 + s.u * 0.4 })
      else add('shards1', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.8 + s.u * 0.6 })
    }
  // pink-grey granite scree creeping in from the Rushmore border
  for (const s of spread(35, 70, { r0: 112, r1: 552, off0: 10.8, off1: 14.2, spacing: 4 })) add('scree', s, { y: s.y - 0.1, ry: s.u * 6, s: 0.7 + s.t * 0.9 })

  // ---- ice-block walls: an old ruined line across the first terrace, a fold round the lane ------------------
  {
    const rand = rng(5151)
    const line = (r0: number, o0: number, r1: number, o1: number, n: number, gapAt: number) => {
      // (segments stand 8.6–10 m apart, each 4.6 m long: the gaps between them stay open, one box each)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        if (Math.abs(t - gapAt) < 0.06) continue
        const r = r0 + (r1 - r0) * t, o = o0 + (o1 - o0) * t
        const [x, z] = at(r, o)
        if (!free(x, z, -2)) continue
        const [ax, az] = at(r0 + (r1 - r0) * (t - 0.5 / n), o0 + (o1 - o0) * (t - 0.5 / n))
        const [bx, bz] = at(r0 + (r1 - r0) * (t + 0.5 / n), o0 + (o1 - o0) * (t + 0.5 / n))
        const yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2
        const kind = i % 5 === 2 ? 'wallPier' : rand() < 0.45 ? 'wallBroken' : 'wallRun'
        add(kind, { x, z }, { y: meshY(x, z) - 0.12, ry: yaw })
        if (kind === 'wallPier') cylAt(x, z, 0.95, 3.4)
        else shapes.push({ kind: 'box', x, y: meshY(x, z) + 0.9, z, hx: 2.3, hy: 1.0, hz: 0.45, ry: yaw })
      }
    }
    line(452, 2.5, 458, 12.5, 9, 0.5)
    line(398, -14, 404, -6.6, 6, 0.35)
    line(512, -13.6, 521, -2.4, 10, 0.62)
  }

  // ---- sculptures dotted about, benches, braziers, banners ------------------------------------------------
  {
    const spots: [string, number, number][] = [
      ['sculptBear', 302, 6.6],
      ['sculptOwl', 247, -5.2],
      ['sculptStar', 425, 12.6],
      ['sculptStar', 424, -1.0],
      ['sculptHare', 166, -12.4],
      ['sculptOwl', 393, 7.6],
      ['sculptBear', 486, -7.4],
      ['sculptHare', 335, -9.6],
      ['sculptStar', 128, 9.4],
      ['sculptOwl', 520, 10.5],
    ]
    for (const [kind, r, o] of spots) {
      const [x, z] = at(r, o)
      if (!free(x, z, -1.5)) continue
      add(kind, { x, z }, { y: meshY(x, z) - 0.08, ry: yawTo(x, z, 0, 0) + 0.3 })
      cylAt(x, z, 0.75, 2.6)
      keepCircle(x, z, 2)
    }
    const benches: [number, number, number][] = [
      [158, 3.2, 1],
      [236, -3.5, -1],
      [262, 7.4, 1],
      [316, -9.8, 0],
    ]
    for (const [r, o, faceSide] of benches) {
      const [x, z] = at(r, o)
      if (!free(x, z, -1)) continue
      const ry = faceSide === 0 ? yawTo(x, z, POI.x, POI.z) : Math.atan2(-CW[0] * Math.sign(o), -CW[1] * Math.sign(o))
      add('bench', { x, z }, { ry })
      shapes.push({ kind: 'box', x, y: meshY(x, z) + 0.45, z, hx: 1.05, hy: 0.45, hz: 0.35, ry })
    }
    const fires: [number, number][] = [
      [196, 7.2],
      [196, -7.2],
      [430, -6.6],
      [430, -3.0],
    ]
    for (const [r, o] of fires) {
      const [x, z] = at(r, o)
      const y = meshY(x, z) - 0.05
      add('brazier', { x, z }, { y, ry: r })
      cx.flames.push({ x, y: y + 1.08, z, s: 0.9 })
      cylAt(x, z, 0.45, 1.3)
    }
    const flags: [number, number, number][] = [
      [216, -18.2, 0.4],
      [216, 18.2, -0.4],
      [250, -8.4, 0],
      [258, 5.8, 0],
      [372, -8.2, 0],
      [416, -9.6, 0],
    ]
    for (const [r, o] of flags) {
      const [x, z] = at(r, o)
      if (!free(x, z, -1.6)) continue
      bannerAt(x, z, meshY(x, z) - 0.1, yawTo(x, z, 0, 0))
    }
  }

  // ---- the outer plateaus round the sleigh: clusters of medium height (one collided centrepiece each, low
  // things gathered round it) so the open snow out there reads at eye level -----------------------------------
  {
    const rand = rng(7171)
    const clusters: [number, number, 'crystal' | 'ruin' | 'sculpt' | 'oak' | 'boulder'][] = [
      [466, 3.4, 'crystal'],
      [489, 12.4, 'ruin'],
      [459, 12.4, 'sculpt'],
      [522, 7.4, 'oak'],
      [497, 4.6, 'crystal'],
      [531, 12.0, 'boulder'],
      [452, 7.8, 'boulder'],
    ]
    for (const [r, o, kind] of clusters) {
      const [x, z] = at(r, o)
      if (!free(x, z, 3) || !tallOk(x, z)) continue
      const y = meshY(x, z)
      if (kind === 'crystal') {
        add('crystalsC', { x, z }, { y: y - 0.15, ry: rand() * 6, s: 1.0 + rand() * 0.3 })
        cylAt(x, z, 1.3, 3.5)
      } else if (kind === 'ruin') {
        // the stub of an old wall with a pier, broken off
        const yaw = yawTo(x, z, 0, 0) + Math.PI / 2 + (rand() - 0.5) * 0.4
        add('wallBroken', { x, z }, { y: y - 0.12, ry: yaw })
        shapes.push({ kind: 'box', x, y: y + 0.9, z, hx: 2.3, hy: 1.0, hz: 0.45, ry: yaw })
      } else if (kind === 'sculpt') {
        // a bear sculpture toppled on its side, half sunk in the snow
        add('sculptBear', { x, z }, { y: y - 0.55, ry: rand() * 6, rx: 0.15, rz: 1.25 })
        cylAt(x, z, 1.35, 1.5)
      } else if (kind === 'oak') {
        add('frostOak', { x, z }, { y: y - 0.2, ry: rand() * 6, s: 1.15 })
        cylAt(x, z, 0.42, 3)
      } else {
        add('iceBoulder', { x, z }, { y: y - 0.55, ry: rand() * 6, s: 1.7 })
        cylAt(x, z, 0.85 * 1.7, 1.8)
      }
      for (const s of around(7200 + r, x, z, 7.5, 10, 0.5, 1.7)) {
        if (Math.hypot(s.x - x, s.z - z) < 2.6) continue
        const k = s.t
        if (k < 0.3) {
          add('crystalsA', s, { y: s.y - 0.06, ry: s.u * 6, s: 0.8 + s.u * 0.6 })
          crystalsACol(s.x, s.z, s.y - 0.06, 0.8 + s.u * 0.6, s.u * 6)
        } else if (k < 0.48) add('shards5', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.6 + s.u * 0.4 })
        else if (k < 0.66) {
          add('crystalsB', s, { y: s.y - 0.1, ry: s.u * 6, s: 0.36 + s.u * 0.16 })
          crystalsBCol(s.x, s.z, s.y - 0.1, 0.36 + s.u * 0.16, s.u * 6)
        } else if (k < 0.84) add('drift', s, { y: s.y - 0.12, ry: windYaw + Math.PI / 2 + s.u, s: 0.6 + s.u * 0.4 })
        else add('iceShroom', s, { y: s.y - 0.02, ry: s.u * 6, s: 1 + s.u * 0.5 })
      }
    }
  }

  // ---- skirts round the landmarks: crystals, shards, drifts and flowers gathered at their feet ----------------
  {
    const skirt = (seed: number, x: number, z: number, R: number, n: number) => {
      for (const s of around(seed, x, z, R, n, 0.5, 2.2)) {
        const k = s.t
        if (k < 0.3) {
          add('crystalsA', s, { y: s.y - 0.06, ry: s.u * 6, s: 0.8 + s.u * 0.7 })
          crystalsACol(s.x, s.z, s.y - 0.06, 0.8 + s.u * 0.7, s.u * 6)
        } else if (k < 0.5) add('shards3', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.8 + s.u })
        else if (k < 0.75) add('flowers', s, { y: s.y - 0.02, ry: s.u * 6, color: s.u < 0.5 ? '#bff4ff' : '#d2c0ff' })
        else add('drift', s, { y: s.y - 0.12, ry: windYaw + Math.PI / 2 + s.u, s: 0.5 + s.u * 0.4 })
      }
    }
    skirt(81, SITES.arch.x, SITES.arch.z, 22, 26)
    skirt(82, SITES.court.x, SITES.court.z, 24, 26)
    skirt(83, SITES.labyrinth.x, SITES.labyrinth.z, 27, 28)
    skirt(84, SITES.sleigh.x, SITES.sleigh.z, 13, 12)
    skirt(85, SITES.sword.x, SITES.sword.z, 10, 10)
    skirt(86, SITES.picnic.x, SITES.picnic.z, 10, 10)
    skirt(87, SITES.workbench.x, SITES.workbench.z, 9, 8)
    skirt(88, SITES.crown.x, SITES.crown.z, 9, 10)
    skirt(89, SITES.spires.x, SITES.spires.z, 26, 30)
  }

  // ---- around the castle: the ring between the pad and the open land -----------------------------------------
  {
    const ring = (seed: number, n: number, rMin: number, rMax: number) => {
      const rand = rng(seed)
      const out: Spot[] = []
      for (let i = 0; i < n * 12 && out.length < n; i++) {
        const a = rand() * Math.PI * 2, d = rMin + rand() * (rMax - rMin)
        const x = POI.x + Math.cos(a) * d, z = POI.z + Math.sin(a) * d
        const p = polarOf(x, z)
        if (Math.abs(p.off) > 13.8) continue
        if (p.r < 318 && Math.abs(p.r * Math.sin(p.off * D2R)) < 4.5) continue
        if (circles.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r)) continue
        if (capsules.some((c) => segDist(x, z, c) < c.r)) continue
        if (CREVASSES.some((c) => crevasseQuery(c, x, z).d < CREV_WALL + 1)) continue
        out.push({ x, y: meshY(x, z), z, r: p.r, off: p.off, t: rand(), u: rand() })
      }
      return out
    }
    for (const s of ring(61, 36, 45, 68)) add(s.t < 0.5 ? 'drift' : 'sastrugiB', s, { y: s.y - 0.1, ry: windYaw + Math.PI / 2 + s.u, s: 0.7 + s.t * 0.5 })
    for (const s of ring(62, 26, 46, 68)) {
      add(s.t < 0.6 ? 'crystalsA' : 'shards3', s, { y: s.y - 0.08, ry: s.u * 6, s: 0.8 + s.t * 0.6 })
      if (s.t < 0.6) crystalsACol(s.x, s.z, s.y - 0.08, 0.8 + s.t * 0.6, s.u * 6)
    }
    for (const s of ring(63, 22, 46, 68)) add('flowers', s, { y: s.y - 0.02, ry: s.u * 6, color: s.u < 0.5 ? '#bff4ff' : '#d2c0ff' })
    for (const s of ring(64, 8, 50, 66)) {
      if (!tallOk(s.x, s.z)) continue
      add('rimeSpire', s, { y: s.y - 0.25, ry: s.u * 6, s: 0.7 + s.t * 0.3 })
      cylAt(s.x, s.z, 0.5, 3)
    }
  }

  // ---- the hills: rime trees, snow ghosts and big crystal clumps on the flanks, clear of the glacier and its
  // cliffs (backdrop past the invisible wall: no colliders) -----------------------------------------------------
  {
    const flank = (_x: number, _z: number, r: number, off: number) => (Math.abs(off - valleyOff(r)) > valleyHalf(r) + VALLEY.wall + 0.8 ? 0.85 : 0)
    for (const s of spread(71, 110, { r0: 598, r1: 846, spacing: 10, density: flank })) add(s.t < 0.55 ? 'rimeSpire' : 'snowGhost', s, { y: s.y - 0.5, ry: s.u * 6, s: 1.1 + s.t * 0.7 })
    for (const s of spread(72, 40, { r0: 598, r1: 846, spacing: 15, density: flank })) add('crystalsC', s, { y: s.y - 0.35, ry: s.u * 6, s: 1.3 + s.t * 0.9 })
    for (const s of spread(73, 60, { r0: 598, r1: 846, spacing: 9, density: flank })) add(s.t < 0.5 ? 'driftLong' : 'iceBoulder', s, { y: s.y - 0.4, ry: windYaw + Math.PI / 2 + s.u, s: 1.2 + s.t * 0.8 })
  }

  // ---- critters' haunts ---------------------------------------------------------------------------------------
  const foxes = [
    { ...centre(at(150, -10.5)), R: 7, speed: 0.55 },
    { ...centre(at(312, 11.8)), R: 9, speed: 0.45 },
    { ...centre(at(492, 4.5)), R: 11, speed: 0.4 },
  ]
  const penguin = { top: slideTop, end: slideEnd, hill }
  // snowy owls keep watch from the crowns of the castle's towers (POI frame: +Z toward the tree, +X clockwise)
  {
    const tx = -OUT[0], tz = -OUT[1], yaw = Math.atan2(tx, tz), y0 = meshY(POI.x, POI.z)
    for (const p of castlePerches()) cx.perches.push({ x: POI.x + p.z * tx + p.x * CW[0], y: y0 + p.y, z: POI.z + p.z * tz + p.x * CW[1], ry: yaw + p.ry })
  }
  const birds = { x: SITES.spires.x, y: meshY(SITES.spires.x, SITES.spires.z) + 40, z: SITES.spires.z }
  const owlsFlying = [
    { x: SITES.court.x, z: SITES.court.z, R: 26, y: 26 },
    { x: SITES.labyrinth.x, z: SITES.labyrinth.z, R: 32, y: 30 },
    { x: SITES.arch.x, z: SITES.arch.z, R: 38, y: 34 },
  ]

  // ---- ground sheets --------------------------------------------------------------------------------------------
  const iceSheets: THREE.BufferGeometry[] = [laneGeo]
  // the court's polished floor: rings and a six-pointed star of frost
  iceSheets.push(
    disc(SITES.court.x, SITES.court.z, 12.6, (rn, ang, _x, _z, out) => {
      const star = Math.abs(Math.cos(3 * (ang - courtYaw))) > 1 - 0.85 * (1 - rn) && rn > 0.28 && rn < 0.86
      const ring = Math.abs(rn - 0.24) < 0.05 || Math.abs(rn - 0.92) < 0.05
      out.set(ring ? '#4f93d0' : star ? '#e4f6ff' : rn < 0.24 ? '#8fcaee' : '#78b8e4')
    }, { seg: 48, rings: 14, lift: 0.05 }),
  )
  // crevasse beds: deep blue floors, paler walls
  const satin: THREE.BufferGeometry[] = []
  const C0 = new THREE.Color('#163c74'), C1 = new THREE.Color('#2d6aad'), C2 = new THREE.Color('#82bce4'), C3 = new THREE.Color('#cfe7f7')
  for (const c of CREVASSES) {
    satin.push(
      ribbon(c.pts, 2 * (CREV_WALL + 0.6), (u, v, _x, _z, out) => {
        const e = Math.abs(v)
        const ends = Math.min(1, (u * c.len) / 9, ((1 - u) * c.len) / 9)
        const k = Math.min(1, e + (1 - ends) * 0.6)
        if (k < 0.3) out.copy(C0).lerp(C1, k / 0.3)
        else if (k < 0.75) out.copy(C1).lerp(C2, (k - 0.3) / 0.45)
        else out.copy(C2).lerp(C3, (k - 0.75) / 0.25)
      }, { rows: 9, step: 1.5, lift: 0.07, taper: 7 }),
    )
  }
  // frozen ponds
  const ponds: [number, number, number][] = [
    [122, 7, 5.5],
    [318, -12, 6.5],
    [372, 9, 7],
    [522, -9.5, 6.5],
    [448, 11.5, 5.5],
  ]
  for (const [r, o, R] of ponds) {
    const [x, z] = at(r, o)
    iceSheets.push(disc(x, z, R, (rn, _a, px, pz, out) => {
      const n = noise(px * 0.6, pz * 0.6)
      out.set('#7fbfe6').lerp(new THREE.Color('#cdeefa'), Math.min(1, rn * rn * 0.9 + n * 0.15)).lerp(new THREE.Color('#f0f9fe'), Math.max(0, rn - 0.86) * 6)
    }, { seg: 26, rings: 5, lift: 0.07, wobble: 0.25, seed: r }))
    keepCircle(x, z, R + 0.5)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + r
      const px = x + Math.cos(a) * (R + 1.4), pz = z + Math.sin(a) * (R + 1.4)
      add(i % 2 ? 'drift' : 'flowers', { x: px, z: pz }, { y: meshY(px, pz) - 0.1, ry: a, s: 0.6, color: i % 2 ? undefined : '#bff4ff' })
    }
  }
  satin.push(disc(toe.pool[0], toe.pool[1], 9, (rn, _a, _x, _z, out) => out.set('#2f6fae').lerp(new THREE.Color('#7fb9e2'), rn * 0.9).lerp(new THREE.Color('#d2eaf8'), Math.max(0, rn - 0.82) * 5), { seg: 28, rings: 5, lift: 0.08, wobble: 0.2, seed: 3 }))
  const glacier = mergeGeometries([glacierSheet(), ...satin.map((g) => (g.index ? g.toNonIndexed() : g))], false)!

  // ---- the railway (train.md §4.8) -------------------------------------------------------------------------------
  // The ring line crosses the spoke path at θ 330 (r 282) and the crevasse at θ 339.3 on its own bridge; Glacier halt
  // stands counter-clockwise of the crossing (θ 318.94–326.08). Everything above is laid out as it stood before the
  // line came, so that nothing else moves. Here the footpath lanterns and frost oaks the line ran through move straight
  // away from it, on their own side, to the first spot clear of the corridor where they may land. None has one today:
  // the lantern at θ 319.6 would land on the footpath it lit and the frost oak at θ 320.7 on the castle's pad, so both
  // are left out. Whatever else stands within 6 m of the line or in the halt's reserve goes, with its colliders, its
  // flames and its perches: among them the Avenue's last pillar pair (r 282) and banner pair (r 278). The landmarks
  // (the labyrinth, the court, the arch, the bridges) stand clear as they are. Each family's footprint is its own
  // prop's, at the item's scale and turn.
  {
    const boxes = new Map<string, LocalBox | null>()
    const boxOf = (fam: string) => {
      if (!boxes.has(fam)) {
        const pr = FAMS[fam]?.prop()
        let b: LocalBox | null = null
        for (const g of [pr?.solid, pr?.glow]) {
          if (!g) continue
          g.computeBoundingBox()
          const bb = g.boundingBox!
          b = b ? [Math.min(b[0], bb.min.x), Math.max(b[1], bb.max.x), Math.min(b[2], bb.min.z), Math.max(b[3], bb.max.z)] : [bb.min.x, bb.max.x, bb.min.z, bb.max.z]
        }
        boxes.set(fam, b)
      }
      return boxes.get(fam)!
    }
    // A merged family is surveyed point by point (conflicts.ts: every vertex, and a 2 m grid inside triangles over
    // 4 m), so an item of one that fails the coarse turned-box test is tested again by its own points, turned, scaled
    // and placed as it is merged: every vertex, and a 1.5 m grid inside triangles over 3 m, a little denser than the
    // survey's (the Avenue's r 274 pillars clear the line by 6.7 m though their turned box reaches 5.4).
    const points = new Map<string, Float32Array | null>()
    const pointsOf = (fam: string) => {
      if (!points.has(fam)) {
        const pr = FAMS[fam]?.prop()
        const out: number[] = []
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
        for (const g of [pr?.solid, pr?.glow]) {
          const pos = g?.getAttribute('position')
          if (!g || !pos) continue
          for (let i = 0; i < pos.count; i++) out.push(pos.getX(i), pos.getY(i), pos.getZ(i))
          const idx = g.index
          const tris = Math.floor((idx ? idx.count : pos.count) / 3)
          for (let t = 0; t < tris; t++) {
            a.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3)
            b.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1)
            c.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2)
            const len = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
            if (len <= 3) continue
            const k = Math.ceil(len / 1.5)
            for (let i = 0; i <= k; i++)
              for (let j = 0; j <= k - i; j++) {
                const u = i / k, v = j / k, w = 1 - u - v
                out.push(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v)
              }
          }
        }
        points.set(fam, out.length ? Float32Array.from(out) : null)
      }
      return points.get(fam)!
    }
    const _p = new THREE.Vector3()
    const _tc = { s: 0, d: 0 }
    const pointsClear = (fam: string, it: Item) => {
      const pts = pointsOf(fam)
      if (!pts) return false
      const m = itemMatrix(it)
      for (let i = 0; i < pts.length; i += 3) {
        _p.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(m)
        trackCoords(_p.x, _p.z, _tc)
        if (Math.abs(_tc.d) < RAIL_CLEAR || railBlocked(_p.x, _p.z, 0)) return false
      }
      return true
    }
    const clearOf = (fam: string, it: Item) => {
      const b = boxOf(fam)
      return !b || itemClear(it, b) || (!!FAMS[fam]?.merge && pointsClear(fam, it))
    }
    const owner = new Map<Shape, Item>()
    const added = cx.added ?? []
    added.forEach(([it, n0], k) => {
      const n1 = k + 1 < added.length ? added[k + 1][1] : shapes.length
      for (let i = n0; i < n1; i++) if (Math.hypot(shapes[i].x - it.x, shapes[i].z - it.z) < 2) owner.set(shapes[i], it)
    })
    // A moved item lands off the paths and pads, outside the landmarks' keep-outs (the court, the labyrinth, the arch,
    // the ponds), the crevasses and the castle with its whole footprint, and clear of every other collider (a frost oak
    // once slid 21.5 m inward across the line into the labyrinth, its crown through the outer wall).
    const landing = (fam: string, it: Item, x: number, z: number) => {
      const b = boxOf(fam)!
      const reach = Math.max(-b[0], b[1], -b[2], b[3]) * Math.max(it.s ?? 1, it.sx ?? 0, it.sz ?? 0)
      if (blocked(x, z, 0) || Math.hypot(x - POI.x, z - POI.z) < 46 + reach) return false
      for (const c of circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + reach) ** 2) return false
      for (const c of capsules) if (segDist(x, z, c) < c.r) return false
      for (const c of CREVASSES) if (crevasseQuery(c, x, z).d < CREV_WALL + 0.8 + reach) return false
      const foot = Math.min(reach, 1)
      for (const sh of shapes) {
        if (owner.get(sh) === it) continue
        const ext = sh.kind === 'box' ? Math.hypot(sh.hx, sh.hz) : sh.r
        if (Math.hypot(sh.x - x, sh.z - z) < ext + foot) return false
      }
      return true
    }
    // the moves: straight away from the line on the item's own side (never across it), 0.5 m at a time and at most
    // 12 m, to the first spot clear of the corridor where it may land; an item with none is left out below
    for (const fam of ['lantern', 'frostOak']) {
      if (!boxOf(fam)) continue
      for (const it of items[fam] ?? []) {
        if (clearOf(fam, it)) continue
        trackCoords(it.x, it.z, _tc)
        const side = _tc.d < 0 ? -1 : 1
        const r0 = Math.hypot(it.x, it.z), ux = it.x / r0, uz = it.z / r0
        let to: [number, number] | null = null
        for (let k = 1; k <= 24 && !to; k++) {
          const x = it.x + ux * side * k * 0.5, z = it.z + uz * side * k * 0.5
          if (clearOf(fam, { ...it, x, z }) && landing(fam, it, x, z)) to = [x, z]
        }
        if (!to) continue
        const dy = meshY(to[0], to[1]) - meshY(it.x, it.z)
        for (const [sh, o] of owner) if (o === it) Object.assign(sh, { x: sh.x + to[0] - it.x, y: sh.y + dy, z: sh.z + to[1] - it.z })
        Object.assign(it, { x: to[0], y: it.y + dy, z: to[1] })
      }
    }
    // the rest of the corridor goes (kept by family too, for the flames and perches below)
    const gone = new Set<Item>()
    const goneBy: Record<string, Item[]> = {}
    for (const [fam, list] of Object.entries(items)) {
      if (!boxOf(fam)) continue
      const kept = list.filter((it) => clearOf(fam, it) || (gone.add(it), (goneBy[fam] ??= []).push(it), false))
      list.splice(0, list.length, ...kept)
    }
    // (a collider goes with its item: the landmarks' own stay with them)
    const solid = shapes.filter((sh) => !gone.has(owner.get(sh)!))
    shapes.splice(0, shapes.length, ...solid)
    // flames and perches go with the item they belong to, and only with it: a flame stands on its pillar's or
    // brazier's x, z, a perch within 1.6 m of its banner or gatepost. Any other in the corridor goes too.
    const goneNear = (fams: readonly string[], x: number, z: number, r: number) => {
      for (const fam of fams) for (const it of goneBy[fam] ?? []) if ((it.x - x) ** 2 + (it.z - z) ** 2 < r * r) return true
      return false
    }
    const FLAMES_ON = ['pillar', 'brazier'], PERCHES_ON = ['banner', 'gatepost']
    const lit = cx.flames.filter((f) => !goneNear(FLAMES_ON, f.x, f.z, 0.6) && railClear(f.x, f.z, 0.4))
    cx.flames.splice(0, cx.flames.length, ...lit)
    const perched = cx.perches.filter((p) => !goneNear(PERCHES_ON, p.x, p.z, 1.6) && railClear(p.x, p.z, 0.4))
    cx.perches.splice(0, cx.perches.length, ...perched)
  }

  // hand-placed families go into the landmark meshes (solid parts with the ice or the snowy material, glows
  // with the other glows)
  for (const [name, def] of Object.entries(FAMS)) {
    if (!def.merge || !items[name]) continue
    const prop = def.prop()
    const solidBag = def.mat === 'snow' ? cx.snowy : cx.ice
    for (const it of items[name]) {
      const m = itemMatrix(it)
      const tint = itemTint(it)
      if (prop.solid) solidBag.raw(prop.solid, false, m, tint)
      if (prop.glow) cx.glow.raw(prop.glow, true, m, tint)
    }
  }
  void FLATS
  void blocked

  return {
    landIce: cx.ice.prop(),
    landIceOuter: cx.iceOuter.prop(),
    landSnowy: cx.snowy.prop(),
    landGlow: cx.glow.prop(),
    shells: cx.shell.prop(),
    clear: cx.clear.prop(),
    cores: cx.core.prop(),
    far: far.prop(),
    sheetsIce: mergeGeometries(iceSheets, false)!,
    sheetsSnow: mergeGeometries(footGeos, false)!,
    glacier,
    aurora: auroraGeo(),
    seracs: seracs(),
    items,
    flames: cx.flames,
    shapes: shapes.filter((s) => Math.hypot(s.x, s.z) < 600),
    perches: cx.perches,
    foxes,
    penguin,
    stagPath,
    birds,
    owlsFlying,
  }
}

function centre([x, z]: [number, number]) {
  return { x, z, y: meshY(x, z) }
}

export { meshSlope, type Shape }
