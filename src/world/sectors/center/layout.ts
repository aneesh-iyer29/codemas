/**
 * Where everything in the Centre goes. Rings out from the tree:
 *   r 30–35.5  paved tree ring with snow lanterns          r 37–39  the toy train's loop (station at 8:30)
 *   r 44–46.6  a promenade with benches facing the tree     r 50–68  ice sculptures, one little scene per gap,
 *   r 69.5     a ring of low holly hedges                            trodden footpaths, signposts, bird feeders
 *   r 72–92    the Christmas market, string lights, carousel r 92.5  the 12 gateways
 *   r 95–101   the paved ring path (a rosette where each walkway crosses), firs and holly along its rim
 * 12 paved walkways run out along the spokes. Static things are baked into a few world-space meshes per
 * family (see kit.ts); the animated ones (carousel, train, critters) are returned separately.
 */
import * as THREE from 'three'
import type { Shape } from '../scatter'
import { Bake, DEG, footY, groundQuads, groundY, inSight, mergePlain, pavedLift, ringQuads, type Baked, type Col, type V3 } from './kit'
import { BULB_COLS, FEEDER_PERCHES, PAL, barrel, bench, birdFeeder, bottleBrush, brazier, cafeTable, caneBollard, crate, crossbuck, fir, giftPile, groundLight, hedge, holly, lantern, lightArch, lightTree, litBollard, miniChurch, miniHouse, pathLamp, poinsettias, pole, signpost, sled, snowLantern, snowballPile, snowbank, snowman } from './props'
import { GATEWAYS, type LocalBox } from './gateways'
import { carolStand, carouselBase, carouselRotor, cocoaCart, giftTower, horse, ladderScene, postBooth, pyramidFrame, pyramidRotor, reindeerMount, reindeerStatue, sledRack, sleigh, snowFort, stall, stallClutter, trainStation, wrapTable, type StallKind } from './market'
import { TRACK_R, track, train } from './train'
import { SCULPTURES } from './sculptures'
import { VIGNETTES } from './vignettes'
import { dog, dogTail, pigeon, robin, skater } from './critters'

export type V4 = [number, number, number, number]
export type TextSpec = { text: string; pos: V3; yaw: number; size: number; color: string; maxWidth?: number }
export type Group = { name: string; baked: Baked; shadow: boolean }
export type CentreBuild = {
  groups: Group[]
  paving: THREE.BufferGeometry
  wires: THREE.BufferGeometry
  shapes: Shape[]
  texts: TextSpec[]
  carousel: { pos: V3; yaw: number; rotor: Baked; horse: Baked; deer: Baked }
  pyramid: { pos: V3; yaw: number; rotor: Baked }
  train: { baked: Baked; chimney: V3 }
  critters: { robin: Baked; pigeon: Baked; dog: Baked; tail: Baked }
  /** the pond (g0's scene) frame and its two skaters */
  skaters: { pos: V3; yaw: number; figures: Baked[] }
  /** robin feet positions (world) and the yaw they face */
  perches: V4[]
  /** steam / smoke emitters (world): x, y, z and a size factor */
  steam: V4[]
  /** pigeon home spots (world, standing on the snow or the paving) */
  pigeons: V3[]
}

/** angular slices per baked family (see Bake): views from inside the clearing cull what is behind them */
const CHUNKS = { gateways: 1, market: 2, plaza: 3 }

// ---------------------------------------------------------------------------------------------------------
// frames

type Frame = { x: number; y: number; z: number; yaw: number }
/** world x/z at clock angle aDeg (degrees), radius r, lateral offset lat (clockwise +) */
const pt = (aDeg: number, r: number, lat = 0) => {
  const a = aDeg * DEG
  return { x: Math.sin(a) * r + Math.cos(a) * lat, z: -Math.cos(a) * r + Math.sin(a) * lat }
}
const yawTree = (x: number, z: number) => Math.atan2(-x, -z)
/** a frame at clock angle aDeg / radius r (+lateral), facing the tree (+yawOff), resting on the lowest ground under a footprint */
function frame(aDeg: number, r: number, lat = 0, yawOff = 0, foot?: [number, number], sink = 0.03): Frame {
  const p = pt(aDeg, r, lat)
  const yaw = yawTree(p.x, p.z) + yawOff
  const y = (foot ? footY(p.x, p.z, yaw, foot[0], foot[1]) : groundY(p.x, p.z)) - sink
  return { x: p.x, y, z: p.z, yaw }
}
const W = (f: Frame, p: V3): V3 => {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  return [f.x + p[0] * c + p[2] * s, f.y + p[1], f.z - p[0] * s + p[2] * c]
}
/** bake whatever `fn` adds in frame f (and hand back what it returns) */
function put<T>(b: Bake, f: Frame, fn: () => T, scale?: number): T {
  b.push([f.x, f.y, f.z], f.yaw, scale)
  const out = fn()
  b.pop()
  return out
}
/** lateral distance (m) from (aDeg, r) to the nearest spoke line */
const spokeLat = (aDeg: number, r: number) => {
  const d = ((((aDeg + 15) % 30) + 30) % 30) - 15
  return Math.abs(Math.sin(d * DEG) * r)
}

// walkway inlay colours per spoke, echoing the land beyond
const INLAY: Record<number, (i: number) => Col> = {
  1: () => '#8fcbe0', 2: () => '#d8b36a', 3: () => '#5a92dc', 4: () => '#c98a3a', 5: () => '#9a5a3e', 6: () => '#3e7a4a',
  7: () => '#b8402e', 8: (i) => (i % 2 ? '#c0392b' : '#f1ece4'), 9: () => '#5f56a0', 10: (i) => (i % 2 ? '#ff9ab8' : '#a8e8cc'),
  11: (i) => (i % 2 ? '#6a9ad8' : '#d8e2ee'), 12: () => '#c9a066',
}
/** walkway light-arch colours per spoke (the land's colours) */
const ARCH: Record<number, [string, string]> = {
  1: ['#7fd4f0', '#f4fbff'], 2: ['#d8a84a', '#7a5232'], 3: ['#d63a3a', '#2a6fd6'], 4: ['#c98a3a', '#3a2a20'], 5: ['#9a4b2e', '#d8d8e0'],
  7: ['#c0302a', '#f4f1ea'], 8: ['#c0392b', '#f4f1ea'], 9: ['#4a4a9a', '#e0c060'], 10: ['#ff8fb8', '#a8e8cc'], 11: ['#6a9ad8', '#e8eef6'], 12: ['#c9a066', '#6a5a50'],
}
/** the land beyond spoke h, as one colour (signposts, rosettes); 6 is Hollyberry Village */
const LAND = (h: number) => ARCH[((((h - 1) % 12) + 12) % 12) + 1]?.[0] ?? '#b8323c'

// ---------------------------------------------------------------------------------------------------------
// ground mosaics

const KERB = '#857469'
/** walkways and promenade: pale sandstone setts */
const cobble = (k: number) => (k % 3 ? '#d6c3a7' : '#c9b498')
/** a stable 0..1 hash of a cell, so cobble shades vary without a visible pattern */
const cellHash = (i: number, j: number) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** the market square: warm cobbles so the market reads from the air */
const marketCobble = (i: number, j: number) => {
  const t = cellHash(i, j)
  return t < 0.22 ? '#c4a685' : t < 0.62 ? '#b5977a' : '#a98b6c'
}
/** the ring path: greige setts, a step cooler than the market so the two rings read apart */
const ringCobble = (i: number, j: number) => {
  const t = cellHash(i + 7919, j)
  return t < 0.25 ? '#bcab97' : t < 0.65 ? '#b09e8a' : '#a4917e'
}
const RIBBON = '#a0242f'
const GARLAND = '#2d5e40'
const PROM = { r0: 44.2, r1: 46.6 }
const STAR = { a: 180, r: 80, R: 6.6 }
const RING = { r0: 95.3, r1: 100.7, mid: 98 }
/** gaps whose scene leaves room for a trodden footpath in front of it */
const FOOTPATH = { r: 53.5, half: 0.75, gaps: [1, 3, 4, 7, 8, 9, 11] }
const LAT = [-1.8, -1.45, -0.55, 0.55, 1.45, 1.8]

/** a strip of walkway setts along spoke h from r0 to r1: kerbs, setts, the land's inlay down the middle */
function walkway(h: number, r0: number, r1: number, lift: number, skip?: (r: number) => boolean) {
  const nu = Math.max(1, Math.round((r1 - r0) / 1.5))
  return groundQuads(nu, 5, (u, v) => {
    const k = v * 5, i0 = Math.min(4, Math.floor(k)), f = k - i0
    const p = pt(h * 30, r0 + (r1 - r0) * u, LAT[i0] + (LAT[i0 + 1] - LAT[i0]) * f)
    return [p.x, p.z]
  }, (i, j) => {
    if (skip?.(r0 + ((i + 0.5) / nu) * (r1 - r0))) return null
    if (j === 0 || j === 4) return KERB
    if (j === 2) return INLAY[h](i)
    return cobble(i * 7 + j * 3 + h)
  }, lift)
}

/** a boot print (sole and heel) on the snow at (x, z), heading `yaw` */
function bootPrint(list: THREE.BufferGeometry[], x: number, z: number, yaw: number, col: Col) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const quad = (u0: number, u1: number, v0: number, v1: number) =>
    groundQuads(1, 1, (u, v) => {
      const lx = u0 + (u1 - u0) * u, lz = v0 + (v1 - v0) * v
      return [x + lx * c + lz * s, z - lx * s + lz * c]
    }, () => col, 0.04)
  list.push(quad(-0.055, 0.055, 0.0, 0.19), quad(-0.045, 0.045, -0.14, -0.05))
}

function buildPaving(sculptPads: { x: number; z: number; a: number; lat: number }[]) {
  const list: THREE.BufferGeometry[] = []
  // tree ring
  list.push(ringQuads(0, 0, 30.05, 30.45, 144, 1, () => KERB, 0.05))
  list.push(ringQuads(0, 0, 30.45, 35.05, 144, 3, (i, j) => {
    const k = i % 12
    if (k === 0) return j === 1 ? '#c9a24a' : '#e2cd98'
    if (k === 6 && j === 1) return '#b8323c'
    return (i + j) % 2 ? '#efe3d2' : '#e2d3bf'
  }, 0.05))
  list.push(ringQuads(0, 0, 35.05, 35.5, 144, 1, () => KERB, 0.05))
  for (let g = 0; g < 12; g++) {
    // ballast under the track, and the promenade, each stopping at the walkways
    const d1 = Math.asin(1.8 / TRACK_R) / DEG
    const b0 = (g * 30 + d1) * DEG, b1 = ((g + 1) * 30 - d1) * DEG
    list.push(ringQuads(0, 0, 36.9, 39.1, 26, 2, (i, j) => ((i * 7 + j * 3) % 5 ? '#958a80' : '#867b72'), 0.07, b0, b1))
    const d2 = Math.asin(1.8 / PROM.r0) / DEG
    const p0 = (g * 30 + d2) * DEG, p1 = ((g + 1) * 30 - d2) * DEG
    list.push(ringQuads(0, 0, PROM.r0, PROM.r0 + 0.3, 34, 1, () => KERB, 0.055, p0, p1))
    list.push(ringQuads(0, 0, PROM.r0 + 0.3, PROM.r1 - 0.3, 34, 2, (i, j) => cobble(i * 5 + j * 2 + g), 0.055, p0, p1))
    list.push(ringQuads(0, 0, PROM.r1 - 0.3, PROM.r1, 34, 1, () => KERB, 0.055, p0, p1))
  }
  // the market square: warm cobbles between the walkways, r 76.5–91.5, framed by a red ribbon band on the
  // inside and a green garland band on the outside (edges follow the walkway kerbs)
  const star = pt(STAR.a, STAR.r)
  for (let g = 0; g < 12; g++) {
    const R0 = 76.5, R1 = 91.5, nv = 17, nu = 36
    list.push(
      groundQuads(nu, nv, (u, v) => {
        const r = R0 + (R1 - R0) * v
        const d = Math.asin(1.8 / r) / DEG
        const a = g * 30 + d + (30 - 2 * d) * u
        const p = pt(a, r)
        return [p.x, p.z]
      }, (i, j) => {
        const r = R0 + ((j + 0.5) / nv) * (R1 - R0)
        const a = g * 30 + ((i + 0.5) / nu) * 30
        const p = pt(a, r)
        if (Math.hypot(p.x - star.x, p.z - star.z) < STAR.R + 0.15) return null
        if (j === 0 || j === nv - 1) return KERB
        if (j === 1) return i % 9 === 4 ? '#e2bf5e' : RIBBON
        if (j === nv - 2) return i % 9 === 0 ? '#c9a24a' : GARLAND
        return marketCobble(i + g * 64, j)
      }, 0.05),
    )
  }
  // walkways along the spokes, up to the ring path
  for (let h = 1; h <= 12; h++) list.push(walkway(h, 35.5, RING.r0, 0.065, h === 6 ? (r) => Math.abs(r - STAR.r) < STAR.R - 0.2 : undefined))
  // the ring path: cobbles between kerbs with a red ribbon inlaid along each edge (gold studs on the inner one)
  const nRing = 720
  list.push(ringQuads(0, 0, RING.r0, RING.r0 + 0.3, nRing, 1, () => KERB, 0.05))
  list.push(ringQuads(0, 0, RING.r0 + 0.3, RING.r0 + 0.55, nRing, 1, (i) => (i % 15 === 7 ? '#e2bf5e' : RIBBON), 0.05))
  list.push(ringQuads(0, 0, RING.r0 + 0.55, RING.r1 - 0.55, nRing, 5, (i, j) => ringCobble(i, j), 0.05))
  list.push(ringQuads(0, 0, RING.r1 - 0.55, RING.r1 - 0.3, nRing, 1, () => RIBBON, 0.05))
  list.push(ringQuads(0, 0, RING.r1 - 0.3, RING.r1, nRing, 1, () => KERB, 0.05))
  for (let h = 1; h <= 12; h++) {
    // a compass rosette where the walkway crosses (in the land's colour), and a stub of walkway out to r 103.8
    const c = pt(h * 30, RING.mid)
    const land = LAND(h)
    list.push(ringQuads(c.x, c.z, 0, 2.4, 48, 6, (i, j) => {
      const phi = ((i + 0.5) / 48) * Math.PI * 2
      const rho = ((j + 0.5) / 6) * 2.4
      const f = ((phi / (Math.PI * 2)) * 8) % 1
      const rs = 2.0 - 1.1 * Math.min(f, 1 - f) * 2
      if (rho < 0.45) return land
      if (rho > 2.05) return Math.floor(i / 3) % 2 ? RIBBON : '#f1e7d6'
      if (rho < rs) return f < 0.5 ? '#e2bf5e' : '#c49a3c'
      return '#efe4d0'
    }, 0.085))
    list.push(walkway(h, RING.r1 - 0.3, 103.8, 0.065))
  }
  // trodden footpaths in front of some of the scenes (the dog's beat), with a walker's boot prints
  for (const g of FOOTPATH.gaps) {
    const R = FOOTPATH.r
    const d = Math.asin(1.8 / R) / DEG
    const a0 = g * 30 + d, a1 = (g + 1) * 30 - d
    const nu = Math.round((R * (a1 - a0) * DEG) / 0.9)
    list.push(ringQuads(0, 0, R - FOOTPATH.half, R + FOOTPATH.half, nu, 3, (i, j) => (j === 1 ? '#cdcbdf' : (i + g) % 3 ? '#dcdbea' : '#d6d5e6'), 0.025, a0 * DEG, a1 * DEG))
    const step = 0.36 / R / DEG
    let k = 0
    for (let a = a0 + 1.0; a < a1 - 1.0; a += step, k++) {
      const side = k % 2 ? 1 : -1
      const p = pt(a, R - 0.12 + side * 0.11)
      bootPrint(list, p.x, p.z, Math.atan2(Math.cos(a * DEG), Math.sin(a * DEG)), '#bdbcd3')
    }
  }
  // pads and spurs for the ice sculptures
  for (const s of sculptPads) {
    list.push(ringQuads(s.x, s.z, 0, 2.5, 24, 3, (i, j) => (j === 2 ? KERB : (i + j) % 2 ? '#e4dfe9' : '#d6cfde'), 0.06))
    list.push(groundQuads(3, 1, (u, v) => {
      const p = pt(s.a, 59.3 + 1.4 * v, 1.8 + (s.lat - 2.45 - 1.8) * u)
      return [p.x, p.z]
    }, (i) => cobble(i), 0.06))
  }
  // the spawn entrance: an eight-point star rug with a red and green border
  list.push(ringQuads(star.x, star.z, 0, STAR.R, 96, 11, (i, j) => {
    const phi = ((i + 0.5) / 96) * Math.PI * 2
    const rho = ((j + 0.5) / 11) * STAR.R
    const f = ((phi / (Math.PI * 2)) * 8) % 1
    const rs = 5.3 - (5.3 - 2.3) * Math.min(f, 1 - f) * 2
    if (rho < 0.7) return '#b8323c'
    if (rho < rs) return f < 0.5 ? '#f0c24a' : '#c9962e'
    if (rho > 6.0) return Math.floor(i / 4) % 2 ? '#b8323c' : '#2f6b45'
    return (i + j) % 2 ? '#f1e9dc' : '#e7ddcd'
  }, 0.07))
  return mergePlain(list)
}

// ---------------------------------------------------------------------------------------------------------
// string lights

function swag(lb: Bake, wires: number[], A: V3, B: V3, seed: number) {
  const len = Math.hypot(B[0] - A[0], B[2] - A[2])
  const sag = 0.35 + len * 0.055
  const yAt = (t: number) => A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t)
  const segs = Math.max(6, Math.ceil(len / 1.1))
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs
    wires.push(A[0] + (B[0] - A[0]) * t0, yAt(t0), A[2] + (B[2] - A[2]) * t0, A[0] + (B[0] - A[0]) * t1, yAt(t1), A[2] + (B[2] - A[2]) * t1)
  }
  const nb = Math.max(3, Math.round(len / 0.68))
  for (let i = 1; i < nb; i++) {
    const t = i / nb
    lb.bulb(BULB_COLS[(i * 3 + seed) % BULB_COLS.length], [A[0] + (B[0] - A[0]) * t, yAt(t) - 0.07, A[2] + (B[2] - A[2]) * t], 0.075, 2.7)
  }
}

// ---------------------------------------------------------------------------------------------------------

const STALLS: [number, StallKind, string | null][] = [
  [9.5, 'ornaments', 'Baubles'], [20.5, 'candles', 'Candles'],
  [69.5, 'toys', 'Toys'], [80.5, 'gingerbread', 'Gingerbread'],
  [99.5, 'scarves', 'Woolly Scarves'], [110.5, 'wreaths', null],
  [219.5, 'cocoa', 'Hot Cocoa'], [230.5, 'chestnuts', 'Roast Chestnuts'],
  [249.5, 'stars', 'Stars'], [260.5, 'carving', 'Wood Carving'],
  [339.5, 'sweets', 'Sweets'], [350.5, 'ornaments', null],
]
const GATE_R = 92.5
const SIGN_INK = '#4a2a18'

export function buildCentre(): CentreBuild {
  const shapes: Shape[] = []
  const texts: TextSpec[] = []
  // robin perches: the `main` ones (stall roofs, feeders, landmarks) are all kept, the rest are thinned
  const perchMain: V4[] = []
  const perchExtra: V4[] = []
  const steam: V4[] = []
  const pigeons: V3[] = []
  const colBox = (f: Frame, lb: LocalBox) => {
    const c = W(f, [lb.x, lb.y, lb.z])
    shapes.push({ kind: 'box', x: c[0], y: c[1], z: c[2], hx: lb.hx, hy: lb.hy, hz: lb.hz, ry: f.yaw })
  }
  const colCyl = (f: Frame, r: number, h: number, local: V3 = [0, 0, 0]) => {
    const c = W(f, local)
    shapes.push({ kind: 'cyl', x: c[0], y: c[1] + h / 2, z: c[2], r, hh: h / 2 })
  }
  const perch = (f: Frame, p: V3, yawOff = 0, main = false) => {
    const w = W(f, p)
    // nothing over 1 m in the spawn sightline, robins included
    if (inSight(w[0], w[2], 1) && w[1] > 0.7) return
    ;(main ? perchMain : perchExtra).push([w[0], w[1], w[2], f.yaw + yawOff])
  }
  const puff = (f: Frame, p: V3, size: number) => {
    const w = W(f, p)
    steam.push([w[0], w[1], w[2], size])
  }
  const pigeonAt = (x: number, z: number) => pigeons.push([x, groundY(x, z) + pavedLift(x, z), z])

  // ---------------- gateways ----------------
  const gb = new Bake(11, CHUNKS.gateways)
  for (let h = 1; h <= 12; h++) {
    const f = frame(h * 30, GATE_R, 0, 0, [5.6, 1.0], 0.06)
    put(gb, f, () => {
      const out = GATEWAYS[h](gb)
      for (const lb of out.boxes) colBox(f, lb)
      out.perches.forEach((p, i) => perch(f, p, i % 2 ? 0.6 : -0.8))
      // the hot springs' warm stones steam hard, their stone lanterns gently
      for (const p of out.steam ?? []) puff(f, p, p[1] < 1 ? 1.9 : 0.8)
    })
    if (h === 6) continue
    for (const s of [-1, 1]) {
      const ff = frame(h * 30, 88.6, s * 9.6, h * 0.7, undefined, 0.12)
      if (!(h === 5 && s > 0)) {
        put(gb, ff, () => fir(gb, h * 0.31 + s, true), 1.95)
        colCyl(ff, 1.8, 3)
      }
      put(gb, frame(h * 30, 89.5, s * 7.2, 0.4 * s, undefined, 0.05), () => giftPile(gb, 3, h * 2 + (s > 0 ? 1 : 0)))
    }
  }

  // ---------------- market ----------------
  const mb = new Bake(12, CHUNKS.market)
  STALLS.forEach(([a, kind, title], i) => {
    const f = frame(a, 84, 0, 0, [2.3, 1.5], 0.05)
    put(mb, f, () => {
      const out = stall(mb, kind, i)
      stallClutter(mb, i)
      // the back wall: a wreath and a garland so the stalls look finished from the ring path
      mb.tor('snow', PAL.green, [0, 1.75, -1.32], 0.42, 0.12, undefined, Math.PI * 2, 5, 14)
      mb.box('bare', PAL.ribbon, [0, 1.36, -1.36], [0.24, 0.14, 0.06])
      colBox(f, out.box)
      perch(f, out.perches[i % 2], i % 2 ? -2.2 : 0.3, true)
      for (const p of out.steam) puff(f, p, 0.75)
      if (title) {
        const size = Math.min(0.3, 1.45 / (0.5 * title.length))
        texts.push({ text: title, pos: W(f, [out.sign[0], out.sign[1], out.sign[2] + 0.008]), yaw: f.yaw, size, color: SIGN_INK })
      }
    })
  })
  // poles in three rings (inside the market, inside and outside the ring path) with festoons of lights
  // along each ring and across the ring path; never across a walkway or gateway
  const lb = new Bake(15)
  const wires: number[] = []
  for (let g = 0; g < 12; g++) {
    const top: Record<string, V3> = {}
    for (const [k, da] of [[0, 7.5], [1, 15], [2, 22.5]] as const)
      for (const [ring, r] of [['i', 73.5], ['o', 94.2], ['q', 102.6]] as const) {
        const f = frame(g * 30 + da, r, 0, 0, undefined, 0.05)
        if (inSight(f.x, f.z, 4)) continue
        if (ring === 'i' && g === 5 && k > 0) continue
        put(mb, f, () => pole(mb, (g + k) % 2 ? '#c8323c' : '#2f6b45'))
        colCyl(f, 0.065, 2.7) // inside the 0.075 hexagonal shaft, too tall to climb
        top[`${ring}${k}`] = [f.x, f.y + 6.2, f.z]
      }
    const pairs: [string, string][] = [['i0', 'i1'], ['i1', 'i2'], ['o0', 'o1'], ['o1', 'o2'], ['q0', 'q1'], ['q1', 'q2'], ['o0', 'q0'], ['o1', 'q1'], ['o2', 'q2']]
    pairs.forEach(([p, q], k) => {
      if (top[p] && top[q]) swag(lb, wires, top[p], top[q], g * 7 + k)
    })
  }
  // gap features
  // g0: the Christmas pyramid (its tiers turn) behind a velvet rope; g11: a big decorated fir
  const yf = frame(15, 86, 0, 0, [3.9, 3.9], 0.04)
  put(mb, yf, () => {
    pyramidFrame(mb)
    const n = 10, R = 3.85
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2
      mb.cyl('snow', PAL.brass, [Math.cos(a0) * R, 0.45, Math.sin(a0) * R], 0.045, 0.9, 6)
      mb.sph('bare', PAL.brass, [Math.cos(a0) * R, 0.93, Math.sin(a0) * R], 0.07, 6)
      mb.tube('bare', '#9e1424', [[Math.cos(a0) * R, 0.83, Math.sin(a0) * R], [Math.cos(am) * R * 1.01, 0.64, Math.sin(am) * R * 1.01], [Math.cos(a1) * R, 0.83, Math.sin(a1) * R]], 0.035, 6, 4)
    }
  })
  colCyl(yf, 3.95, 2.6)
  {
    const f = frame(345, 86.5, 0, 0.7, undefined, 0.12)
    put(mb, f, () => fir(mb, 0.7, true), 2.0)
    colCyl(f, 1.9, 3)
    for (let i = 0; i < 5; i++) {
      const aa = i * 1.25 + 0.7
      const gx = f.x + Math.cos(aa) * 3.0, gz = f.z + Math.sin(aa) * 3.0
      put(mb, { x: gx, y: groundY(gx, gz) - 0.03, z: gz, yaw: aa }, () => giftPile(mb, 2 + (i % 4), i + 3))
    }
  }
  // g1: Santa's sleigh with four reindeer, Rudolph in front
  {
    const f = frame(45, 85, 0, 0, [5, 1.5], 0.06)
    const robinAt = put(mb, f, () => {
      mb.push([-2.8, 0, 0])
      const p = sleigh(mb)
      mb.pop()
      for (const [x, z] of [[1.0, 0.6], [1.0, -0.6], [2.9, 0.6], [2.9, -0.6]]) {
        mb.push([x, 0, z], 0.06 * z)
        reindeerStatue(mb)
        mb.pop()
      }
      mb.push([4.8, 0, 0])
      reindeerStatue(mb, '#ff3a2a')
      mb.pop()
      // harness lines
      for (const z of [-0.6, 0.6]) mb.tube('snow', '#7a3a22', [[-1.1, 1.0, z * 0.9], [1.0, 1.2, z], [2.9, 1.2, z], [4.8, 1.2, 0]], 0.025, 12, 4)
      for (const z of [-0.6, 0.6]) for (const x of [1.0, 2.9]) mb.sph('bare', '#e8b04a', [x + 0.3, 1.32, z], 0.05, 5)
      giftPile(mb, 4, 6)
      return p
    })
    colBox(f, { x: -2.8, y: 1, z: 0, hx: 1.9, hy: 1, hz: 0.85 })
    colBox(f, { x: 2.6, y: 1.1, z: 0, hx: 2.9, hy: 1.1, hz: 0.75 })
    perch(f, [robinAt[0] - 2.8, robinAt[1], robinAt[2]], 0, true)
  }
  // g2: a snowman couple by the barrels
  {
    const f1 = frame(75, 84, -1.2, 0.3)
    put(mb, f1, () => snowman(mb, '#c8323c', 'top'))
    colCyl(f1, 0.55, 2)
    const f2 = frame(75, 84.6, 1.3, -0.4)
    put(mb, f2, () => snowman(mb, '#2f6b45', 'knit'))
    colCyl(f2, 0.55, 2)
    put(mb, frame(75, 86.5, 2.8), () => barrel(mb))
    put(mb, frame(75, 81.6, 0.2, 0.5), () => giftPile(mb, 3, 4))
  }
  // g3: the hot-cocoa cart with two café tables
  {
    const f = frame(105, 83.5, 0, 0, [1.0, 0.6])
    put(mb, f, () => puff(f, cocoaCart(mb), 0.8))
    colBox(f, { x: 0, y: 0.8, z: 0, hx: 1.0, hy: 0.8, hz: 0.6 })
    for (const s of [-1, 1]) {
      const t = frame(105, 80.6, s * 2.4, s)
      put(mb, t, () => cafeTable(mb, s))
      colCyl(t, 0.5, 0.8)
    }
  }
  // g4: the North Pole post office: booth + mailbox (a robin on top), a wrapping table and a sled rack
  {
    const f = frame(131.5, 85.2, 0, 0, [2.2, 1.2], 0.05)
    const post = put(mb, f, () => postBooth(mb))
    colBox(f, post.box)
    texts.push({ text: 'North Pole Mail', pos: W(f, [post.sign[0], post.sign[1], post.sign[2] + 0.006]), yaw: f.yaw, size: 0.3, color: '#b81d2e' })
    perch(f, [1.75, 1.88, 0.8], 0.4, true)
    const t = frame(139.5, 83.2, 0, 0.2)
    put(mb, t, () => wrapTable(mb))
    colBox(t, { x: 0, y: 0.45, z: 0, hx: 1.05, hy: 0.45, hz: 0.5 })
    const s = frame(136.2, 87.8, 0, -0.1)
    put(mb, s, () => sledRack(mb, sled))
    colBox(s, { x: 0, y: 0.5, z: 0, hx: 1.25, hy: 0.5, hz: 0.5 })
  }
  // g5: the carousel and a ring of candy-cane bollards with an opening toward the tree. Sunk 6 cm so its plinth
  // (carouselBase: 0.1 tall, snow on top) stays under the paving all round the drum, 1.2–8.8 cm down: footY's five
  // points miss that ring, and at 4 cm part of it showed through as a white sliver (paving.test.ts checks it)
  const cf = frame(159, 83, 0, 0, [6.4, 6.4], 0.06)
  put(mb, cf, () => {
    carouselBase(mb)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42) continue
      mb.push([Math.cos(a) * 8.0, 0, Math.sin(a) * 8.0], -a)
      caneBollard(mb)
      mb.pop()
    }
  })
  shapes.push({ kind: 'cyl', x: cf.x, y: cf.y + 0.3, z: cf.z, r: 6.4, hh: 0.3 })
  shapes.push({ kind: 'cyl', x: cf.x, y: cf.y + 2.6, z: cf.z, r: 1.25, hh: 2.6 })
  // g6 (outside the sightline): two snow forts mid snowball fight
  {
    const a = frame(201.5, 81.5, 0, Math.PI, [1.6, 0.8])
    put(mb, a, () => snowFort(mb))
    colBox(a, { x: 0, y: 0.5, z: -0.2, hx: 1.75, hy: 0.5, hz: 0.75 })
    const b = frame(198.8, 88.6, 0, 0, [1.6, 0.8])
    put(mb, b, () => snowFort(mb))
    colBox(b, { x: 0, y: 0.5, z: -0.2, hx: 1.75, hy: 0.5, hz: 0.75 })
    for (let i = 0; i < 7; i++) {
      const t = 0.22 + i * 0.09
      const p = pt(201.5 + (198.8 - 201.5) * t, 81.5 + (88.6 - 81.5) * t, Math.sin(i * 1.3) * 0.8)
      mb.sph('snow', '#f4f6fb', [p.x, groundY(p.x, p.z) + 0.1, p.z], 0.13, 6)
    }
    put(mb, frame(203.2, 83.0, 0, 0.4), () => snowballPile(mb, 3))
    put(mb, frame(197.6, 86.9, 0, 2.1), () => snowballPile(mb, 2))
    put(mb, frame(207.5, 84.5, 0, 0.6), () => sled(mb, '#2a4ea8'))
  }
  // g7: the cocoa corner — café tables round a brazier
  {
    const f = frame(225, 84.5)
    put(mb, f, () => brazier(mb))
    colCyl(f, 0.35, 1)
    puff(f, [0, 1.3, 0], 1.0)
    for (let i = 0; i < 3; i++) {
      const t = frame(225, 84.5 + Math.sin(i * 2.1 + 0.6) * 2.6, Math.cos(i * 2.1 + 0.6) * 2.6, i)
      put(mb, t, () => cafeTable(mb, i))
      colCyl(t, 0.5, 0.8)
    }
    put(mb, frame(225, 88.4, 1.5, 0.3), () => barrel(mb))
    put(mb, frame(225, 88.6, -1.2, 0.9), () => crate(mb, 0.6))
  }
  // g8: carol singers' music stands
  {
    const f = frame(255, 83.6, 0, 0)
    put(mb, f, () => carolStand(mb))
    colCyl(f, 0.12, 2.4, [1.9, 0, -0.3])
  }
  // g9: the giant gift tower (the market's photo spot) with presents and a ladder
  {
    const f = frame(285, 85.5, 0, 0.3, [3.4, 3.4], 0.04)
    for (const box of put(mb, f, () => giftTower(mb))) colBox(f, box)
    for (let i = 0; i < 6; i++) put(mb, frame(285 + (i - 2.5) * 2.4, 80.4 + (i % 2) * 0.8, 0, i), () => giftPile(mb, 2 + (i % 4), i * 5))
    perch(f, [0.45, 7.31, 0.69], 0, true)
    put(mb, frame(277.5, 74.2, 0, Math.PI), () => ladderScene(mb))
  }
  // g10: the sled hire — two racks and a wrapping table
  {
    for (const [lat, yo] of [[-2.6, 0.1], [2.4, -0.15]] as const) {
      const s = frame(315, 85.5, lat, yo)
      put(mb, s, () => sledRack(mb, sled))
      colBox(s, { x: 0, y: 0.5, z: 0, hx: 1.25, hy: 0.5, hz: 0.5 })
    }
    const t = frame(315, 82.2, 0, 0)
    put(mb, t, () => wrapTable(mb))
    colBox(t, { x: 0, y: 0.45, z: 0, hx: 1.05, hy: 0.45, hz: 0.5 })
    put(mb, frame(315, 88.5, 0), () => snowman(mb, '#f0c040', 'knit'))
  }
  // a few small firs and snowbanks behind the stalls, along the inside of the ring path
  for (let g = 0; g < 12; g++) {
    if (g === 5 || g === 6) continue
    for (const da of [9.5, 20.5]) {
      const a = g * 30 + da
      const f = frame(a, 89.9, 0, a, undefined, 0.1)
      if (inSight(f.x, f.z, 3)) continue
      put(mb, f, () => fir(mb, a, true), 0.8)
      colCyl(f, 0.6, 2)
    }
    const sbank = frame(g * 30 + 15, 91.6, 0, Math.PI / 2, undefined, 0.15)
    if (!inSight(sbank.x, sbank.z, 2)) put(mb, sbank, () => snowbank(mb, 3.2, 0.5))
  }
  // the rim beyond the ring path: little decorated firs and holly bushes, snowbanks between them, and a pair of
  // garden lamps where each walkway leaves for its land
  for (let g = 0; g < 12; g++)
    for (const da of [3.8, 11.2, 18.8, 26.2]) {
      const a = g * 30 + da
      const f = frame(a, 102.6, 0, a, undefined, 0.15)
      if (inSight(f.x, f.z, 2.5)) continue
      if (da === 11.2 || da === 18.8) {
        put(mb, f, () => fir(mb, a * 0.21, true), 0.6 + ((g * 4 + da) % 3) * 0.05)
        colCyl(f, 0.55, 1.6)
      } else put(mb, f, () => holly(mb, 0.86 + (g % 3) * 0.08))
      const sb = frame(a + 3.7, 102.3, 0, 0, undefined, 0.2)
      if (!inSight(sb.x, sb.z, 2) && spokeLat(a + 3.7, 102.3) > 4) put(mb, sb, () => snowbank(mb, 2.2, 0.45))
    }
  for (let h = 1; h <= 12; h++) {
    if (h === 6) continue
    for (const s of [-1, 1]) put(mb, frame(h * 30, 102.6, s * 2.95, s > 0 ? Math.PI : 0, undefined, 0.04), () => pathLamp(mb, '#ffd08a'))
  }

  // ---------------- inner plaza ----------------
  const pb = new Bake(13, CHUNKS.plaza)
  // snow lanterns round the tree ring
  for (let i = 0; i < 72; i++) {
    const a = i * 5 + 2.5
    if (spokeLat(a, 33) < 2.4) continue
    put(pb, frame(a, 33.2, 0, 0, undefined, 0.02), () => snowLantern(pb))
  }
  // the train's track and its station
  track(pb, () => true)
  const sf = frame(255, 40.5, 0, Math.PI, [4.2, 1.1], 0.02)
  put(pb, sf, () => {
    trainStation(pb)
    pb.box('bare', '#5c3a24', [0, 2.3, 1.04], [1.6, 0.34, 0.04])
    pb.box('bare', '#f6ecd4', [0, 2.3, 1.065], [1.48, 0.26, 0.02])
  })
  colBox(sf, { x: 0, y: 0.18, z: 0, hx: 4.2, hy: 0.18, hz: 1.1 })
  colBox(sf, { x: 0, y: 1.4, z: 0.2, hx: 1.55, hy: 1.1, hz: 0.85 })
  texts.push({ text: 'Tree Station', pos: W(sf, [0, 2.3, 1.088]), yaw: sf.yaw, size: 0.22, color: SIGN_INK })
  // the promenade: benches facing the tree, lanterns between them, pigeons in front of some
  for (let g = 0; g < 12; g++) {
    for (const da of [9, 21]) {
      const f = frame(g * 30 + da, 47.6)
      put(pb, f, () => bench(pb, g % 3 === 1 ? '#7a4e32' : PAL.timber))
      colBox(f, { x: 0, y: 0.45, z: 0, hx: 0.92, hy: 0.45, hz: 0.3 })
      if ((g * 2 + (da > 10 ? 1 : 0)) % 3 === 0) for (let k = 0; k < 3; k++) {
        const p = pt(g * 30 + da + (k - 1) * 1.6, 45.6 - (k % 2) * 0.7)
        pigeonAt(p.x, p.z)
      }
    }
    // fairy-lit birches behind the benches (thin trunks, like the lamp posts, get no collider)
    for (const da of [9, 21]) {
      const f = frame(g * 30 + da + (da > 10 ? 0.8 : -0.8), 49.9, 0, g * 1.3 + da)
      if (inSight(f.x, f.z, 2)) continue
      put(pb, f, () => lightTree(pb, g * 0.7 + da * 0.1))
    }
    const lf = frame(g * 30 + 15, 47.8)
    if (inSight(lf.x, lf.z, 1)) put(pb, lf, () => litBollard(pb))
    else put(pb, lf, () => lantern(pb, '#ffcf80', true))
    // a bird feeder behind the lamp, robins on its rim and pigeons pecking the spilt seed underneath
    if (g === 5 || g === 6) continue
    const ff = frame(g * 30 + 15, 50.9, 0, g * 0.9, undefined, 0.02)
    put(pb, ff, () => {
      birdFeeder(pb)
      pb.detail(() => pb.cyl('bare', '#c9a26a', [0.1, 0.012, 0.15], 0.42, 0.012, 9))
    })
    perch(ff, FEEDER_PERCHES[g % 2], g % 2 ? 1.2 : -0.6, g % 3 !== 2)
    if (g % 3 === 0) for (const [x, z] of [[0.55, 0.4], [-0.35, 0.6]]) {
      const w = W(ff, [x, 0, z])
      pigeonAt(w[0], w[2])
    }
  }
  // walkways: lanterns (bollards and ground lights on the 6 o'clock one), candy canes at the promenade,
  // and a signpost to the lands just beyond the promenade
  for (let h = 1; h <= 12; h++) {
    const a = h * 30
    if (h === 6) {
      for (let r = 40; r <= 91; r += 3.4) {
        if (Math.abs(r - STAR.r) < STAR.R + 0.6) continue
        for (const s of [-1, 1]) {
          const f = frame(a, r, s * 2.3)
          put(pb, f, () => (Math.round(r / 3.4) % 2 ? litBollard(pb) : groundLight(pb)))
        }
      }
    } else {
      for (const r of [52, 64]) for (const s of [-1, 1]) {
        const f = frame(a, r, s * 2.6)
        if (inSight(f.x, f.z, 0.5)) continue
        put(pb, f, () => lantern(pb, '#ffcf80', true))
      }
      const sp = frame(a, 49.6, -2.55, 0, undefined, 0.03)
      if (!inSight(sp.x, sp.z, 1)) put(pb, sp, () => signpost(pb, [[LAND(h), Math.PI / 2, 2.0], [LAND(h - 1), Math.PI, 1.66], [LAND(h + 1), 0, 1.32]]))
    }
    for (const r of [43.6, 47.2]) for (const s of [-1, 1]) put(pb, frame(a, r, s * 2.2, s > 0 ? Math.PI : 0), () => caneBollard(pb))
  }
  // light arches over the outer walkways (a tunnel toward each gateway, all inside r 84 where the lands' own
  // paths begin), crossing signs at the track
  for (let h = 1; h <= 12; h++) {
    if (h !== 6) for (const r of [72, 77.5, 83]) put(pb, frame(h * 30, r, 0, 0, undefined, 0.04), () => lightArch(pb, ARCH[h][0], ARCH[h][1], h + r))
    for (const s of [-1, 1]) put(pb, frame(h * 30, 40.1, s * 2.4, s > 0 ? -Math.PI / 2 : Math.PI / 2), () => crossbuck(pb))
  }
  // a ring of low holly hedges at r 69.5: two runs per gap with an opening in the middle, a little fir
  // either side of each opening
  for (let g = 0; g < 12; g++) {
    const R = 69.5
    const d = (3.6 / R) / DEG
    const gap = (3.4 / R) / DEG
    const seg = (30 - 2 * d - gap) / 2
    for (let k = 0; k < 2; k++) {
      const a0 = g * 30 + d + k * (seg + gap)
      const len = R * seg * DEG
      const f = frame(a0 + seg / 2, R)
      put(pb, f, () => hedge(pb, len))
      colBox(f, { x: 0, y: 0.45, z: 0, hx: len / 2, hy: 0.45, hz: 0.45 })
      const ae = k === 0 ? a0 + seg - 0.55 : a0 + 0.55
      const ff = frame(ae, R, 0, ae)
      if (!inSight(ff.x, ff.z, 2.5)) put(pb, ff, () => fir(pb, ae * 0.1, true), 0.56 + ((g + k) % 3) * 0.05)
    }
  }
  // small decorated firs lining each walkway where it enters the market
  for (let h = 1; h <= 12; h++)
    for (const s of [-1, 1]) {
      if (h === 5 && s > 0) continue
      const f = frame(h * 30 + s * 4.2, 78.5, 0, h + s, undefined, 0.04)
      if (inSight(f.x, f.z, 3)) continue
      put(pb, f, () => fir(pb, h * 0.43 + s, true), 0.85)
      colCyl(f, 0.7, 2)
    }
  // a little copse at the far side of each gap (the ice sculpture balances it on the near side)
  for (let g = 0; g < 12; g++)
    for (const [da, r, s] of [[25.4, 56.0, 0.74], [25.0, 63.6, 0.62]] as const) {
      const a = g * 30 + da
      const f = frame(a, r, 0, a * 1.7, undefined, 0.04)
      if (inSight(f.x, f.z, 3)) continue
      put(pb, f, () => fir(pb, a * 0.13, true), s + (g % 3) * 0.04)
      colCyl(f, 0.6, 2)
      put(pb, frame(a + 0.7, r + 2.1, 0, g), () => giftPile(pb, 2 + (g % 3), g * 3 + (r > 60 ? 1 : 0)))
    }
  // poinsettia planters either side of each promenade lamp
  for (let g = 0; g < 12; g++) for (const da of [12.4, 17.6]) put(pb, frame(g * 30 + da, 47.7), () => poinsettias(pb, 1.6))
  // a white picket fence along the outside of the track (gaps at the walkways and the station)
  for (let g = 0; g < 12; g++) {
    const R = 39.75
    const d = (2.7 / R) / DEG
    const n = 22
    let prev: V3 | null = null
    for (let i = 0; i <= n; i++) {
      const a = g * 30 + d + ((30 - 2 * d) * i) / n
      const p = pt(a, R)
      const here: V3 = [p.x, 0, p.z]
      const nearStation = Math.abs(a - 255) < 6.5
      if (!nearStation) pb.box('snow', '#f4f1ea', [p.x, 0.27, p.z], [0.07, 0.54, 0.07], -a * DEG)
      if (prev && !nearStation && Math.abs(a - 255 - (30 - 2 * d) / n) >= 6.5) {
        const mx = (prev[0] + here[0]) / 2, mz = (prev[2] + here[2]) / 2
        const len = Math.hypot(here[0] - prev[0], here[2] - prev[2])
        const yaw = Math.atan2(here[0] - prev[0], here[2] - prev[2])
        for (const y of [0.2, 0.42]) pb.box('snow', '#f4f1ea', [mx, y, mz], [0.035, 0.06, len], yaw)
      }
      prev = here
    }
  }
  // a model-railway village beside the track: cottages and bottle-brush firs facing the train (all under 1 m,
  // so the 6 o'clock stretch keeps the sightline), and a toy church with a steeple at 2:40
  {
    let seed = 0
    const church = 80
    put(pb, frame(church, 42.4, 0, Math.PI + 0.1, undefined, 0.01), () => miniChurch(pb))
    for (let g = 0; g < 12; g++)
      for (const [da, r, tree] of [[5.5, 41.4, false], [9.4, 42.7, true], [13.4, 41.5, false], [17.3, 42.6, true], [21.2, 41.3, false], [24.6, 42.5, true], [11.4, 41.0, true]] as const) {
        const a = g * 30 + da + Math.sin(g * 3.1 + da) * 0.7
        if (Math.abs(a - 255) < 8 || Math.abs(a - church) < 2.4 || spokeLat(a, r) < 2.9) continue
        // the cottages' doors face the promenade, where people walk
        const f = frame(a, r, 0, Math.PI + Math.sin(g * 1.7 + da) * 0.3, undefined, 0.01)
        if (tree) put(pb, f, () => pb.detail(() => bottleBrush(pb, 0.8 + ((g * 3 + da) % 3) * 0.2)))
        else put(pb, f, () => miniHouse(pb, seed++ * 7 + g))
      }
  }
  // the inner market lane (between the hedges and the stalls): a small wayside cluster every 20 m or so, all
  // under 1 m — a sled of presents, crates and a barrel, snow lanterns round a holly, a planter and snowballs
  for (let g = 0; g < 12; g++)
    for (const da of [10.5, 19.5]) {
      if (g === 5 && da < 15) continue // the carousel's entrance
      const k = (g * 2 + (da > 15 ? 1 : 0)) % 4
      const f = frame(g * 30 + da, 75.4, 0, Math.sin(g + da) * 0.4, undefined, 0.03)
      put(mb, f, () => mb.detail(() => {
        if (k === 0) {
          sled(mb, (['#b8323a', '#2a4ea8', '#2f6b45'] as const)[g % 3])
          mb.push([0, 0.26, -0.05], 0, 0.78)
          giftPile(mb, 3, g * 5 + 2)
          mb.pop()
        } else if (k === 1) {
          crate(mb, 0.6)
          mb.push([0.06, 0.51, 0.02], 0.4)
          crate(mb, 0.42, PAL.timber)
          mb.pop()
          mb.push([0.72, 0, 0.15])
          barrel(mb)
          mb.pop()
          mb.sph('snow', '#c9a26a', [-0.62, 0.24, 0.2], [0.26, 0.26, 0.22], 7)
        } else if (k === 2) {
          holly(mb, 0.9)
          for (const s of [-1, 1]) {
            mb.push([s * 0.95, 0, 0.2])
            snowLantern(mb)
            mb.pop()
          }
        } else {
          poinsettias(mb, 1.2)
          mb.push([1.1, 0, 0.25])
          snowballPile(mb, 3)
          mb.pop()
        }
      }))
    }
  // the spawn star rug: ground lights at the tips, lit bollards round the rim, low holly either side
  {
    const c = pt(STAR.a, STAR.r)
    for (let k = 0; k < 8; k++) {
      const phi = (k / 8) * Math.PI * 2
      const tip = { x: c.x + Math.sin(phi) * 5.6, z: c.z - Math.cos(phi) * 5.6 }
      put(pb, { x: tip.x, y: groundY(tip.x, tip.z) + 0.02, z: tip.z, yaw: 0 }, () => groundLight(pb, '#ffe39a'))
      const rim = { x: c.x + Math.sin(phi + 0.39) * 7.4, z: c.z - Math.cos(phi + 0.39) * 7.4 }
      if (Math.abs(Math.sin(phi + 0.39)) * 7.4 > 2.4) put(pb, { x: rim.x, y: groundY(rim.x, rim.z) - 0.03, z: rim.z, yaw: 0 }, () => litBollard(pb, k % 2 ? '#ffd27a' : '#ff9a6a'))
    }
    for (const s of [-1, 1]) for (const r of [68, 73, 88, 92]) put(pb, frame(180, r, s * 4.6, 0, undefined, 0.04), () => holly(pb, 0.82))
  }
  // ice sculptures beside each walkway (clockwise side), turned toward the path and a little toward the tree
  const ib = new Bake(14)
  const pads: { x: number; z: number; a: number; lat: number }[] = []
  for (let h = 1; h <= 12; h++) {
    const lat = 6.6
    const f = frame(h * 30, 60, lat, -Math.PI / 2 + 0.45, undefined, 0)
    put(ib, f, () => {
      SCULPTURES[h](ib)
      // two little uplights in front
      for (const s of [-1, 1]) {
        ib.push([s * 1.25, 0, 1.55])
        groundLight(ib, '#bff4ff')
        ib.pop()
      }
    })
    pads.push({ x: f.x, z: f.z, a: h * 30, lat })
    // the 6 o'clock cottage stays under 1 m (spawn sightline) but is still solid
    if (h === 6) colCyl(f, 1.3, 0.9)
    else colCyl(f, 1.55, 3)
  }
  // a little scene in each gap
  VIGNETTES.forEach((v, g) => {
    const f = frame(g * 30 + 17, 59.5, 0, 0, undefined, 0)
    put(pb, f, () => {
      const out = v(pb, (lb2) => colBox(f, lb2), (s) => shapes.push({ kind: 'ball', ...ballAt(f, s) }))
      for (const p of out.steam ?? []) puff(f, p, 1.3)
      for (const p of out.perches ?? []) perch(f, p, 0.5)
      for (const p of out.pigeons ?? []) {
        const w = W(f, p)
        pigeonAt(w[0], w[2])
      }
    })
  })

  // ---------------- animated: carousel, train, critters ----------------
  const rb = new Bake(21)
  carouselRotor(rb)
  const yb = new Bake(29)
  pyramidRotor(yb)
  const hb = new Bake(22)
  horse(hb)
  const db = new Bake(23)
  reindeerMount(db)
  const tb = new Bake(24)
  const chimney = train(tb)
  const crb = new Bake(25)
  robin(crb)
  const cpb = new Bake(26)
  pigeon(cpb)
  const cdb = new Bake(27)
  dog(cdb)
  const ctb = new Bake(28)
  dogTail(ctb)
  const sk = [new Bake(30), new Bake(31)]
  skater(sk[0], '#c8323c', '#2f6b45')
  skater(sk[1], '#2a4ea8', '#f4f1ea')
  const pondF = frame(17, 59.5, 0, 0, undefined, 0)

  // a lively handful of robins: every main perch, every other one of the rest
  const perches = [...perchMain, ...perchExtra.filter((_, i) => i % 2 === 0)].slice(0, 30)

  return {
    groups: [
      { name: 'gateways', baked: gb.build(), shadow: true },
      { name: 'market', baked: mb.build(), shadow: true },
      { name: 'plaza', baked: pb.build(), shadow: true },
      { name: 'ice-sculptures', baked: ib.build(), shadow: true },
      { name: 'air-lights', baked: lb.build(), shadow: false },
    ],
    paving: buildPaving(pads),
    wires: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)),
    shapes,
    texts,
    carousel: { pos: [cf.x, cf.y, cf.z], yaw: cf.yaw, rotor: rb.build(), horse: hb.build(), deer: db.build() },
    pyramid: { pos: [yf.x, yf.y, yf.z], yaw: yf.yaw, rotor: yb.build() },
    train: { baked: tb.build(), chimney },
    critters: { robin: crb.build(), pigeon: cpb.build(), dog: cdb.build(), tail: ctb.build() },
    skaters: { pos: [pondF.x, pondF.y + 0.08, pondF.z], yaw: pondF.yaw, figures: sk.map((x) => x.build()) },
    perches,
    steam,
    pigeons,
  }
}

/** a vignette's ball collider (local centre + radius) in world space */
function ballAt(f: Frame, s: { x: number; y: number; z: number; r: number }) {
  const c = W(f, [s.x, s.y, s.z])
  return { x: c[0], y: c[1], z: c[2], r: s.r }
}
