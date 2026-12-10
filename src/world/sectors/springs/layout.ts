/**
 * Where everything in the springs sector goes. Positions are planned in the sector frame (u = metres out
 * along the centre line, v = metres toward the 8 o'clock side) and converted to world coordinates here, on
 * the real ground. Deterministic (seeded); computed once on first use.
 */
import { itemClear, keepItems, type LocalBox } from '../../rail/clear'
import { railBlocked } from '../../rail/route'
import { groundHeight, pathMask, rng } from '../../shape'
import { blocked } from '../frame'
import { ashAt, BATH, BATH_LEVEL, BIOME, BREACH, cascadeAt, CAUSEWAY, causewayE, GEYSER, hillAt, lavaAt, MAPLES, POND, STREAM, toU, toV, uvToXZ, VOLC, VOLCANO, streamDist } from '../biomes/springs'
import { densityAt } from '../biomes/util'
import type { Item, Shape } from '../scatter'
import type { PoolDef } from './pools'
import type { SteamSource } from './steam'

export type P3 = { x: number; y: number; z: number }
/** World point (on the ground) from the sector frame. */
export function P(u: number, v: number, lift = 0): P3 {
  const [x, z] = uvToXZ(u, v)
  return { x, y: groundHeight(x, z) + lift, z }
}
/** Yaw that turns a prop's local +Z toward the sector-frame direction (du, dv). */
export function yawUV(du: number, dv: number) {
  const [x0, z0] = uvToXZ(0, 0)
  const [x1, z1] = uvToXZ(du, dv)
  return Math.atan2(x1 - x0, z1 - z0)
}
/** Yaw facing the tree (local +Z toward the origin). */
export const YAW_IN = yawUV(-1, 0)

export type Seg = { x: number; y: number; z: number; ry: number; len: number; pitch: number }
/** Segments of `len` m along a polyline of (u, v) points (fences, boardwalks, rails), each on the ground. */
export function segments(pts: [number, number][], len: number, lift = 0): Seg[] {
  const out: Seg[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [au, av] = pts[i], [bu, bv] = pts[i + 1]
    const L = Math.hypot(bu - au, bv - av)
    const n = Math.max(1, Math.round(L / len))
    for (let k = 0; k < n; k++) {
      const f0 = k / n, f1 = (k + 1) / n
      const u0 = au + (bu - au) * f0, v0 = av + (bv - av) * f0
      const u1 = au + (bu - au) * f1, v1 = av + (bv - av) * f1
      const a = P(u0, v0), b = P(u1, v1)
      const c = P((u0 + u1) / 2, (v0 + v1) / 2)
      const seg = Math.hypot(b.x - a.x, b.z - a.z)
      out.push({ x: c.x, y: c.y + lift, z: c.z, ry: Math.atan2(b.x - a.x, b.z - a.z), len: seg, pitch: Math.atan2(b.y - a.y, seg) })
    }
  }
  return out
}

/** Random points in a (u, v) box/disc, rejected by a filter, on the ground. groundHeight only on acceptance. */
function scatterUV(seed: number, n: number, o: { u0: number; u1: number; v0: number; v1: number; spacing?: number; filter?: (u: number, v: number) => boolean; edge?: number }) {
  const rand = rng(seed)
  const out: (P3 & { u: number; v: number; t: number; w: number })[] = []
  const sp2 = (o.spacing ?? 0) ** 2
  const edge = o.edge ?? 14.3
  for (let i = 0; i < n * 14 && out.length < n; i++) {
    const u = o.u0 + rand() * (o.u1 - o.u0), v = o.v0 + rand() * (o.v1 - o.v0)
    const t = rand(), w = rand()
    if (Math.abs(Math.atan2(v, u)) * 57.2958 > edge) continue
    if (o.filter && !o.filter(u, v)) continue
    const [x, z] = uvToXZ(u, v)
    if (sp2 && out.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < sp2)) continue
    out.push({ x, z, y: groundHeight(x, z), u, v, t, w })
  }
  return out
}

const dist = (u: number, v: number, c: readonly number[]) => Math.hypot(u - c[0], v - c[1])
const xz = (u: number, v: number) => {
  const [x, z] = uvToXZ(u, v)
  return { x, z }
}
const near = (u: number, v: number, c: readonly number[], r: number) => dist(u, v, c) < r

// ---------------------------------------------------------------------------------------------------------

export type Layout = ReturnType<typeof build>
let cached: Layout | null = null
export const layout = () => (cached ??= build())

function build() {
  const rand = rng(7007)
  const occupied: { x: number; z: number; r: number }[] = []
  const claim = (p: { x: number; z: number }, r: number) => occupied.push({ x: p.x, z: p.z, r })
  const free = (x: number, z: number, r: number) => !occupied.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2)
  const freeUV = (u: number, v: number, r: number) => {
    const [x, z] = uvToXZ(u, v)
    return free(x, z, r)
  }
  const clearOfPath = (u: number, v: number, pad = 0) => {
    const [x, z] = uvToXZ(u, v)
    return !blocked(x, z, pad)
  }
  /** Small plants keep off the path's soft edge too. */
  const offPath = (u: number, v: number) => {
    const [x, z] = uvToXZ(u, v)
    return pathMask(x, z) < 0.05
  }
  /** True where the shared forest can't put a pine within 5 m (so a maple's crown never cuts through one). */
  const pineFree = (u: number, v: number) => {
    if (Math.hypot(u - 330, v) < 58) return true // the forest keeps 64 m round the POI clear
    for (let k = 0; k < 7; k++) {
      const a = k * 0.8976, d = k ? 5 : 0
      const [x, z] = uvToXZ(u + Math.cos(a) * d, v + Math.sin(a) * d)
      if (densityAt(BIOME.pines, x, z, Math.hypot(x, z), 0) > 0) return false
    }
    return true
  }

  // ---- the terrace cascade ----------------------------------------------------------------------------
  const rows: { v: number; us: number[] }[] = [
    { v: -12.6, us: [200, 209.5, 219.5, 229, 239] },
    { v: -19.2, us: [204, 214, 224.5, 234.5, 244.5] },
    { v: -25.6, us: [199.5, 209, 219, 229.5, 240, 250] },
    { v: -32, us: [211, 221.5, 232, 243] },
    { v: -38.4, us: [216, 226.5, 237.5, 248] },
    { v: -44.5, us: [222, 233, 243.5] },
  ]
  const terraces: PoolDef[] = []
  const terraceRow: number[] = []
  // pools are stretched along the contour (the hill rises toward −v), like real travertine dams
  const [cx0, cz0] = uvToXZ(0, 0), [cx1, cz1] = uvToXZ(1, 0)
  const contourYaw = Math.atan2(-(cz1 - cz0), cx1 - cx0)
  rows.forEach((row, ri) => {
    row.us.forEach((u0, k) => {
      if (rand() < 0.08 && k > 0) return // a dry step here and there
      const u = u0 + (rand() - 0.5) * 3, v = row.v + (rand() - 0.5) * 1.6
      const c = P(u, v)
      const r = 3.3 + rand() * 1.5
      const rx = Math.min(4.9, r * (1.12 + rand() * 0.25)), rz = Math.min(3.9, r * (0.8 + rand() * 0.14))
      terraces.push({ x: c.x, z: c.z, rx, rz, yaw: contourYaw + (rand() - 0.5) * 0.5, y: c.y + 0.45, seed: 3 + terraces.length * 1.7, scallop: 0.11 })
      terraceRow.push(ri)
      claim(c, Math.max(rx, rz) + 0.6)
    })
  })
  // the source pool at the top, deep and steaming
  {
    const c = P(234, -50.5)
    terraces.push({ x: c.x, z: c.z, rx: 5.6, rz: 4.6, yaw: 0.4, y: c.y + 0.45, seed: 91, scallop: 0.08, deep: '#167a8c' })
    terraceRow.push(rows.length)
    claim(c, 6.2)
  }
  const spills: [number, number][] = []
  terraces.forEach((p, i) => {
    const ri = terraceRow[i]
    if (ri === 0) return
    let best = -1, bd = Infinity
    terraces.forEach((q, j) => {
      if (terraceRow[j] !== ri - 1 && !(ri === rows.length && terraceRow[j] === rows.length - 1)) return
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      if (d < bd && q.y < p.y - 0.25) {
        bd = d
        best = j
      }
    })
    if (best >= 0 && bd < 13) spills.push([i, best])
  })

  // ---- small hot pools around the sector (each on fairly level ground) --------------------------------
  const smallSpots: [number, number, number][] = [
    // entrance, right of the path: the monkey pool and the duck pool
    [126, 13, 3.4], [146, 21, 2.6], [117, 26, 2.2],
    // entrance, left: by the pond and the shrine
    [176, -24, 2.4],
    // geyser field and boardwalk
    [232, 25, 2.6], [252, 42, 2.2], [268, 19, 3.0], [214, 47, 2.0],
    // beyond the POI on the 8 o'clock side
    [300, 62, 3.2], [342, 78, 2.6], [395, 34, 2.4],
    // the volcano's foot lagoon
    [446, 20, 4.6],
    // the hermit's pool on the snowy plateau, one by the bathhouse path, two more steaming up in the plateau's snow
    [470, -70, 3.4], [318, -66, 2.4], [392, -86, 2.4], [438, -96, 2.6],
  ]
  const pools: PoolDef[] = []
  for (const [u, v, r] of smallSpots) {
    const c = P(u, v)
    // level the dish on the lowest ground under its rim so it never floats
    let lo = c.y
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      lo = Math.min(lo, groundHeight(c.x + Math.cos(a) * r * 0.8, c.z + Math.sin(a) * r * 0.8))
    }
    pools.push({ x: c.x, z: c.z, rx: r * 1.1, rz: r * 0.9, yaw: rand() * Math.PI, y: lo + 0.2, seed: 40 + pools.length * 2.3, scallop: 0.1 })
    claim(c, r + 1)
  }

  // ---- stream, pond, crater lake ------------------------------------------------------------------------
  const stream: [number, number][] = STREAM.map(([u, v]) => uvToXZ(u, v))
  const pondC = P(POND.u, POND.v)
  claim(pondC, POND.r + 1)
  for (let i = 0; i < STREAM.length; i++) claim(P(STREAM[i][0], STREAM[i][1]), 3.4)
  const pond = { x: pondC.x, z: pondC.z, y: groundHeight(pondC.x, pondC.z) + 0.95, r: 8.4 }
  const volc = P(VOLCANO[0], VOLCANO[1])
  const lake = { x: volc.x, z: volc.z, y: VOLC.lakeY, r: 10.5 }
  claim(volc, 14)
  // the crater spills out through its breach and down the flank
  const spill: [number, number][] = []
  for (let d = 9.5; d <= 56; d += 3.5) spill.push(uvToXZ(VOLCANO[0] + BREACH[0] * d + Math.sin(d * 0.21) * 1.2, VOLCANO[1] + BREACH[1] * d + Math.sin(d * 0.13 + 1) * 2.2))

  // ---- landmarks ------------------------------------------------------------------------------------------
  const geyser = P(GEYSER[0], GEYSER[1])
  claim(geyser, 13)
  const bridge = { ...P(160, -11.4), ry: yawUV(0, 1) }
  claim(bridge, 5)
  const bath = { ...P(BATH[0], BATH[1]), ry: yawUV(330 - BATH[0], -BATH[1]) }
  bath.y = groundHeight(bath.x, bath.z)
  claim(bath, 10.5)
  const shrine = { ...P(171, -30), ry: yawUV(-0.2, 1) }
  claim(shrine, 3.5)
  const gazebo = { ...P(251, -55.5), ry: yawUV(-0.6, 1) }
  claim(gazebo, 4)

  // torii over the path (and a small one at the trail to the bridge)
  const torii: Item[] = [
    ...[114, 128, 142].map((u) => ({ ...P(u, 0, -0.05), ry: YAW_IN, s: 1 })),
    // (the big one by the POI stood 6 m inside the railway. train.md §4.8 moves it to r 275 or less: it stands at r 272,
    // where the whole box round the turned 13.9 m gate keeps 6 m from the line; at r 275 that box reached 3.4 m)
    { ...P(272, 0, -0.05), ry: YAW_IN, s: 1.22 },
    { ...P(160, -4.9, -0.05), ry: yawUV(0, 1), s: 0.62 },
    { ...P(171, -27.4, -0.05), ry: shrine.ry, s: 0.3 },
    { ...P(251, -51.6, -0.05), ry: gazebo.ry, s: 0.42 },
  ]

  // ---- lanterns ---------------------------------------------------------------------------------------------
  const lanterns: Item[] = []
  const lantern = (u: number, v: number, ry = YAW_IN) => {
    const p = P(u, v, -0.05)
    lanterns.push({ ...p, ry, s: 0.95 + rand() * 0.12 })
    claim(p, 0.6)
  }
  for (const u of [121, 135, 152, 168, 184, 200, 216, 232, 248, 264]) {
    lantern(u, -4.2)
    if (u !== 168) lantern(u, 4.2)
  }
  lantern(156.5, -6.2)
  lantern(163.5, -6.2) // the trail gate
  lantern(168.4, -27.6)
  lantern(173.6, -27.6) // the shrine
  lantern(213, 15)
  lantern(229, 15) // geyser walk
  lantern(248.5, -48)
  lantern(253.5, -48) // up by the gazebo

  // ---- boardwalks -----------------------------------------------------------------------------------------
  // geyser loop: off the path, round the geyser's viewing ring, through the fumarole field and back
  const geyserWalk: [number, number][] = [
    [222, 3.4], [221, 9], [216, 14], [210, 17.5],
  ]
  const fieldWalk: [number, number][] = [
    [214, 14], [224, 20], [236, 29], [248, 34], [260, 33], [268, 27], [271, 18], [270, 9], [268, 3.4],
  ]
  // up the outer side of the cascade to the gazebo on the hill top
  const cascadeWalk: [number, number][] = [
    [256, -3.4], [256, -12], [255, -22], [254, -32], [253, -41], [252, -48],
  ]
  const boardwalks = [...segments(geyserWalk, 3), ...segments(fieldWalk, 3), ...segments(cascadeWalk, 3)]
  for (const s of boardwalks) claim(s, 1.4)

  // ---- geyser ring: fence of rails with an opening toward the walk, benches outside it -----------------------
  const fence: Item[] = []
  const fenceR = 11.5
  const toWalk = Math.atan2(17.5 - GEYSER[1], 210 - GEYSER[0])
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2
    const da = Math.atan2(Math.sin(a - toWalk), Math.cos(a - toWalk))
    if (Math.abs(da) < 0.3) continue
    const u = GEYSER[0] + Math.cos(a) * fenceR, v = GEYSER[1] + Math.sin(a) * fenceR
    const p = P(u, v, -0.05)
    fence.push({ ...p, ry: yawUV(-Math.sin(a), Math.cos(a)) + Math.PI / 2, s: 1 })
  }
  const benches: Item[] = [0.55, -0.55, 1.6].map((da) => {
    const a = toWalk + da
    const u = GEYSER[0] + Math.cos(a) * 14.6, v = GEYSER[1] + Math.sin(a) * 14.6
    const p = P(u, v, -0.04)
    claim(p, 1.3)
    return { ...p, ry: yawUV(-Math.cos(a), -Math.sin(a)) }
  })

  // ---- the geyser's runoff: orange and rust bacterial mats radiating over the sinter apron (ground decals)
  const mats: [number, number][][] = []
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.5 + rand() * 0.5
    if (Math.abs(Math.atan2(Math.sin(a - toWalk), Math.cos(a - toWalk))) < 0.4) continue
    const line: [number, number][] = []
    const len = 13 + rand() * 5, wig = 0.12 + rand() * 0.1
    for (let d = 6.4; d <= len; d += 1.2) {
      const aa = a + Math.sin(d * 0.55 + k * 1.7) * wig
      line.push(uvToXZ(GEYSER[0] + Math.cos(aa) * d, GEYSER[1] + Math.sin(aa) * d))
    }
    mats.push(line)
  }

  // ---- thermal features: mud pots and sulfur vents ---------------------------------------------------------
  const mudPots: Item[] = []
  for (const [u, v] of [[238, 40], [246, 22], [257, 46], [262, 39], [228, 34], [250, 52], [241, 15]] as const) {
    const p = P(u, v, -0.05)
    if (!free(p.x, p.z, 1.5)) continue
    mudPots.push({ ...p, ry: rand() * 6, s: 0.8 + rand() * 0.5 })
    claim(p, 1.6)
  }
  const vents: Item[] = []
  const hotVents: Item[] = []
  for (const [u, v] of [[232, 44], [244, 30], [255, 25], [263, 49], [226, 27], [236, 52], [272, 38], [220, 39], [205, 42], [186, 36], [412, -62], [374, -82], [462, -84], [500, -76], [336, -56]] as const) {
    const p = P(u, v, -0.05)
    if (!free(p.x, p.z, 1)) continue
    vents.push({ ...p, ry: rand() * 6, s: 0.8 + rand() * 0.7 })
    claim(p, 1.2)
  }
  // on the volcano's flank, away from the breach
  const breachA = Math.atan2(BREACH[1], BREACH[0])
  for (const [da, d] of [[1.2, 22], [2.0, 27], [2.9, 19], [-1.3, 24], [-2.2, 30], [3.5, 33], [1.6, 16], [-1.8, 17], [2.5, 38], [-2.8, 41]] as const) {
    const a = breachA + da
    const p = P(VOLCANO[0] + Math.cos(a) * d, VOLCANO[1] + Math.sin(a) * d, -0.1)
    hotVents.push({ ...p, ry: rand() * 6, s: 1.1 + rand() * 0.6 })
  }
  // big smoking vents high on the backdrop massif and its shoulders
  const bigVents: Item[] = []
  for (const [u, v, s] of [[724, -3, 5], [660, 30, 3.2], [700, -55, 3], [620, 60, 2.6]] as const) {
    const p = P(u, v, -0.6)
    bigVents.push({ ...p, ry: rand() * 6, s })
  }

  // ---- basalt: the causeway field and column outcrops ------------------------------------------------------------
  const basalt: Item[] = []
  /** snow lying on some of the causeway's column tops */
  const caps: Item[] = []
  /** One collider per causeway pillar: x, z, radius, ground, top. */
  const outcropShapes: { x: number; z: number; r: number; y0: number; y1: number }[] = []
  /** The outcrops' colliders: boxes along runs of columns of 0.8 m or more, drums in the lone ones and the shafts. */
  const outcropDrums: Shape[] = []
  {
    // causeway: a hex grid over the biome's dome; each column's top is the ground quantised to 0.3 m steps,
    // so the dome reads as hexagonal terraces you climb (the terrain carries you, the columns follow it)
    const R = 0.74
    const sx = R * 1.74, sz = sx * 0.866
    const rr = rng(3131)
    const tones = ['#ffffff', '#e4e6ec', '#cfd2da', '#f1eee6']
    // pillar clusters: a stair of raised column groups climbing toward the organ pipes at the far end, plus a few strays
    const pillars: { lu: number; lv: number; h: number }[] = []
    for (let k = 0; k < 11; k++) pillars.push({ lu: -17 + k * 3.4, lv: Math.sin(k * 0.9) * 3.2, h: 0.45 + Math.min(1.8, k * 0.2) })
    for (const [lu, lv, h] of [
      [-6, 8, 0.6], [4, -8.5, 0.9], [12, 7, 0.75], [-14, -6, 0.5], [8, 2, 1.2],
      [-20, 4, 1.5], [16, -4.5, 2.4], [-2, -9.5, 1.1], [20, 6, 1.9], [-10, 9.5, 0.8], [1, 10, 1.4],
    ] as const) pillars.push({ lu, lv, h })
    for (let j = -17; j <= 17; j++)
      for (let i = -24; i <= 24; i++) {
        const lu = (i + (j % 2 ? 0.5 : 0)) * sx, lv = j * sz
        const u = CAUSEWAY.u + lu * 0.82 + lv * 0.57, v = CAUSEWAY.v - lu * 0.57 + lv * 0.82
        const e = causewayE(u, v) + 0.08 * Math.sin(lu * 0.31 + 1.3) * Math.cos(lv * 0.37)
        if (e > 1.02 || rr() < 0.04) continue
        if (Math.abs(Math.atan2(v, u)) * 57.3 > 14) continue
        const [x, z] = uvToXZ(u, v)
        const g = groundHeight(x, z)
        let top = Math.round(g / 0.3) * 0.3 + (rr() - 0.5) * 0.06
        if (rr() < 0.1) top += 0.3
        if (top < g - 0.12) top += 0.3
        const pil = pillars.find((q) => Math.hypot(lu - q.lu, lv - q.lv) < 1.45)
        if (pil) top = g + pil.h + (rr() - 0.5) * 0.08
        basalt.push({ x, y: g - 1.1, z, sx: R, sz: R, sy: top - g + 1.1, ry: 0.61, color: tones[Math.floor(rr() * 4)] })
        if (rr() < 0.22 && top - g < 0.5) caps.push({ x, y: top, z, sx: R, sz: R, ry: 0.61 })
      }
    claim(P(CAUSEWAY.u, CAUSEWAY.v), CAUSEWAY.a * 0.8)
    for (const q of pillars) {
      const u = CAUSEWAY.u + q.lu * 0.82 + q.lv * 0.57, v = CAUSEWAY.v - q.lu * 0.57 + q.lv * 0.82
      const c = P(u, v)
      outcropShapes.push({ x: c.x, z: c.z, r: 1.45, y0: c.y - 0.6, y1: c.y + q.h })
    }
    // outcrops: elongated, ragged clusters of columns that step down from a tall end like organ pipes / low cliffs.
    // Each has a few candidate centres (the first clear one inside the wedge wins), so none spills into a neighbour.
    const outcrops: { at: [number, number][]; rad: number; hmax: number; dir: number }[] = [
      { at: [[437, 53], [444, 46], [436, 40]], rad: 6, hmax: 4.6, dir: 0.4 },
      { at: [[470, 46]], rad: 9, hmax: 5.5, dir: 2.2 },
      { at: [[478, -6]], rad: 7, hmax: 4.5, dir: -0.9 },
      { at: [[430, -14]], rad: 6, hmax: 3.6, dir: 1.3 },
      { at: [[452, 70]], rad: 7, hmax: 4.2, dir: 2.9 },
      { at: [[318, 70], [296, 64], [284, 58]], rad: 5, hmax: 3.2, dir: -2.4 },
      { at: [[258, 58], [262, 60], [214, 50]], rad: 5, hmax: 2.8, dir: 0.9 },
      { at: [[370, 40]], rad: 4.5, hmax: 2.6, dir: -1.6 },
      { at: [[520, 70]], rad: 8, hmax: 5, dir: 1.8 },
    ]
    const inWedge = (u: number, v: number, margin: number) => Math.abs(Math.atan2(v, u)) * 57.2958 + (margin / Math.hypot(u, v)) * 57.2958 <= 14.2
    for (const o of outcrops) {
      const pick = o.at.find(([u, v]) => inWedge(u, v, o.rad * 1.35) && freeUV(u, v, o.rad * 1.2))
      if (!pick) continue
      const [u, v] = pick
      const { rad, hmax, dir } = o
      const r2 = rng(Math.round(u * 13 + v))
      const Rc = 0.85
      const s = Rc * 1.76
      // stretched along `dir` (aspect ~1.8), ragged edge, tallest at the leading end, stepping down in 0.35 m tiers
      const ca = Math.cos(dir), sa = Math.sin(dir)
      const along = rad * 1.35, across = rad * 0.75
      // the cells by grid index, for the shafts below: a column's or a hole's ground and top (a hole's top is its
      // ground), or null past the ragged edge or the wedge
      const cells = new Map<number, { x: number; z: number; g: number; top: number; tall: boolean } | null>()
      const key = (i: number, j: number) => (i + 10) * 32 + j + 10
      for (let j = -9; j <= 9; j++)
        for (let i = -9; i <= 9; i++) {
          const lu = (i + (j % 2 ? 0.5 : 0)) * s, lv = j * s * 0.866
          const pa = lu * ca + lv * sa, pc = -lu * sa + lv * ca
          const rag = 1 + 0.22 * Math.sin(Math.atan2(pc, pa) * 3 + u) + 0.12 * Math.sin(Math.atan2(pc, pa) * 7 + v)
          const d = Math.hypot(pa / along, pc / across) / rag
          if (d > 1) {
            cells.set(key(i, j), null)
            continue
          }
          const hole = r2() < 0.08
          const cu = u + lu, cv = v + lv
          if (Math.abs(Math.atan2(cv, cu)) * 57.2958 > 14) {
            cells.set(key(i, j), null)
            continue
          }
          const [x, z] = uvToXZ(cu, cv)
          const g = groundHeight(x, z)
          if (hole) {
            cells.set(key(i, j), { x, z, g, top: g, tall: false })
            continue
          }
          const lead = 0.35 + 0.65 * (0.5 + 0.5 * pa / along)
          const raw = 0.4 + hmax * lead * (1 - d * d * 0.85) * (0.8 + r2() * 0.35)
          const h = Math.max(0.35, Math.round(raw / 0.35) * 0.35)
          basalt.push({ x, y: g - 0.8, z, sx: Rc, sz: Rc, sy: h + 0.8, ry: 0.2, color: r2() < 0.5 ? '#e8eaee' : '#c9ccd4' })
          if (h < 0.55 && r2() < 0.3) caps.push({ x, y: g + h, z, sx: Rc, sz: Rc, ry: 0.2 })
          cells.set(key(i, j), { x, z, g, top: g + h, tall: h >= 0.8 })
        }
      // the colliders of the columns from the 1.05 m tier up (the lower ones are steps): boxes along the longest runs
      // of neighbours first, in the grid's three directions, whose tops lie within three tiers (1.06 m) of each other,
      // each topped at its lowest column, 0.5 m to either side of the line of centres and 0.48 m past its end columns'
      // (inside the hexagons but for the notches between them); a column with no such neighbour left gets a drum
      // inside its hexagon (0.9 of its inner radius). A drum per column would take three times as many (neighbouring
      // tops differ by half a metre at the median), past the sector's collider budget; this way no column stands more
      // than 1.06 m over its collider, but about one in three stands more than 0.5 m over it.
      const ctop = new Map<number, number>() // each such column's collider top, for the shafts below
      const left = new Set([...cells].filter(([, c]) => c && c.tall && Math.hypot(c.x, c.z) < 594 && !railBlocked(c.x, c.z, 0.66)).map(([k]) => k))
      const next = (k: number, d: number) => {
        const i = Math.floor(k / 32) - 10, j = (k % 32) - 10, odd = j % 2 !== 0
        return d === 0 ? key(i + 1, j) : d === 1 ? key(odd ? i + 1 : i, j + 1) : key(odd ? i : i - 1, j + 1)
      }
      while (left.size) {
        let run: number[] = []
        for (const k0 of left)
          for (let d = 0; d < 3; d++) {
            const r = [k0]
            let lo = cells.get(k0)!.top, hi = lo
            for (let k = next(k0, d); left.has(k); k = next(k, d)) {
              const t = cells.get(k)!.top
              if (Math.max(hi, t) - Math.min(lo, t) > 1.06) break
              lo = Math.min(lo, t)
              hi = Math.max(hi, t)
              r.push(k)
            }
            if (r.length > run.length) run = r
          }
        const cs = run.map((k) => cells.get(k)!), a = cs[0], b = cs[cs.length - 1]
        let top = Infinity, g = Infinity
        for (const c of cs) (top = Math.min(top, c.top)), (g = Math.min(g, c.g))
        for (const k of run) left.delete(k), ctop.set(k, top)
        if (cs.length === 1) outcropDrums.push({ kind: 'cyl', x: a.x, y: (g - 0.8 + top) / 2, z: a.z, r: 0.66, hh: (top - g + 0.8) / 2 })
        else {
          const len = Math.hypot(b.x - a.x, b.z - a.z)
          outcropDrums.push({ kind: 'box', x: (a.x + b.x) / 2, y: (g - 0.8 + top) / 2, z: (a.z + b.z) / 2, hx: len / 2 + 0.48, hy: (top - g + 0.8) / 2, hz: 0.5, ry: Math.atan2(-(b.z - a.z), b.x - a.x) })
        }
      }
      // shafts: holes and low columns walled in by colliders more than 2.2 m over their ground all round would trap a
      // player who dropped in (a jump, 1.56 m, and a step, 0.7 m, clear about that), so a drum fills each to a tier
      // under its lowest wall (a tall neighbour left without a collider leaves it open)
      const seen = new Set<number>()
      for (const [k0, c0] of cells) {
        if (!c0 || c0.tall || seen.has(k0)) continue
        const shaft = [k0]
        seen.add(k0)
        let open = false, exit = Infinity, wall = Infinity
        for (let n = 0; n < shaft.length; n++) {
          const i = Math.floor(shaft[n] / 32) - 10, j = (shaft[n] % 32) - 10, c = cells.get(shaft[n])!
          const odd = j % 2 !== 0
          for (const [di, dj] of [[-1, 0], [1, 0], [odd ? 0 : -1, -1], [odd ? 1 : 0, -1], [odd ? 0 : -1, 1], [odd ? 1 : 0, 1]]) {
            const k = key(i + di, j + dj), nc = cells.get(k)
            const t = ctop.get(k)
            if (!nc || (nc.tall && t === undefined)) open = true
            else if (t !== undefined) (exit = Math.min(exit, t - c.g)), (wall = Math.min(wall, t))
            else if (!seen.has(k)) seen.add(k), shaft.push(k)
          }
        }
        if (open || exit <= 2.2) continue
        for (const k of shaft) {
          const c = cells.get(k)!
          if (wall - 0.35 > c.top && Math.hypot(c.x, c.z) < 594 && !railBlocked(c.x, c.z, 0.66)) outcropDrums.push({ kind: 'cyl', x: c.x, y: (c.g - 0.8 + wall - 0.35) / 2, z: c.z, r: 0.66, hh: (wall - 0.35 - c.g + 0.8) / 2 })
        }
      }
      claim(P(u, v), rad * 1.35 + 1)
    }
  }

  // ---- lava boulders ------------------------------------------------------------------------------------------
  const lava: Item[] = []
  const addLava = (p: P3, s: number) => {
    lava.push({ x: p.x, y: p.y - s * 0.22, z: p.z, s, sx: s * (1 + rand() * 0.4), sz: s * (0.8 + rand() * 0.3), sy: s * (0.8 + rand() * 0.5), ry: rand() * 6, color: rand() < 0.4 ? '#4a3a36' : rand() < 0.5 ? '#3a3638' : '#2e2c30' })
    claim(p, s)
  }
  for (const p of scatterUV(501, 70, { u0: 380, u1: 552, v0: -40, v1: 120, spacing: 6, filter: (u, v) => !near(u, v, VOLCANO, 12) && freeUV(u, v, 1.5) && clearOfPath(u, v, 2) })) addLava(p, p.t < 0.22 ? 1.6 + p.w * 1.8 : 0.4 + p.w * 0.9)
  for (const p of scatterUV(502, 26, { u0: 120, u1: 380, v0: 6, v1: 110, spacing: 9, filter: (u, v) => freeUV(u, v, 2) && clearOfPath(u, v, 3) && !near(u, v, GEYSER, 16) })) addLava(p, p.t < 0.25 ? 1.4 + p.w : 0.35 + p.w * 0.7)
  // the crater rim: a near-continuous lip of dark boulders (a few big ones stand proud), open at the breach
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2 + rand() * 0.08
    if (Math.abs(Math.atan2(Math.sin(a - breachA), Math.cos(a - breachA))) < 0.42) continue
    const d = VOLC.rim + 0.3 + rand() * 1.1
    const big = k % 5 === 2
    const p = P(VOLCANO[0] + Math.cos(a) * d, VOLCANO[1] + Math.sin(a) * d)
    const sz = big ? 1.45 + rand() * 0.3 : 0.9 + rand() * 0.35
    lava.push({ x: p.x, y: p.y - sz * 0.25, z: p.z, s: sz, sx: sz * 1.25, sz: sz * 0.85, sy: sz * (big ? 1.1 : 0.75), ry: a + 1.57, color: rand() < 0.5 ? '#232126' : '#2b2729' })
    claim(p, sz * 0.9)
  }
  // backdrop: big dark rocks on the hills behind the volcano
  for (const p of scatterUV(503, 30, { u0: 565, u1: 800, v0: -70, v1: 160, spacing: 18, edge: 13.5 })) {
    const s = 3 + p.t * 4
    lava.push({ x: p.x, y: p.y - s * 0.25, z: p.z, s, sx: s, sz: s * 0.8, sy: s * 1.5, ry: p.w * 6, color: '#2e2c30' })
  }

  // ---- the burnt ground round the volcano: charred dead trees, obsidian shards and glowing steaming fissures ----------------
  const snags: Item[][] = [[], []]
  const obsidian: Item[] = []
  const fissures: [number, number][][] = []
  {
    const burnt = (u: number, v: number) => ashAt(u, v, 0) > 0.35 || lavaAt(u, v) > 0.35
    for (const p of scatterUV(511, 30, { u0: 400, u1: 700, v0: -120, v1: 120, spacing: 9, edge: 13.6, filter: (u, v) => burnt(u, v) && !near(u, v, VOLCANO, 17) && freeUV(u, v, 1.4) && clearOfPath(u, v, 2) && Math.hypot(u, v) < 690 }))
      snags[p.t < 0.5 ? 0 : 1].push({ x: p.x, y: p.y - 0.05, z: p.z, s: 0.85 + p.w * 0.5, ry: p.w * 6 })
    for (const list of snags) for (const q of list) claim(q, 1.2)
    for (const p of scatterUV(512, 34, { u0: 400, u1: 552, v0: -90, v1: 100, spacing: 5, filter: (u, v) => burnt(u, v) && !near(u, v, VOLCANO, 15) && freeUV(u, v, 0.8) && clearOfPath(u, v, 1) }))
      obsidian.push({ x: p.x, y: p.y - 0.06, z: p.z, s: 0.55 + p.t * 0.5, ry: p.w * 6 })
    for (const q of obsidian) claim(q, 0.7)
    // fissures: zigzag cracks on the apron, glowing deep inside (drawn with the massif's glow), each with a steam column
    const fr = rng(513)
    for (const [u0, v0, a0] of [[455, -4, 0.6], [470, 58, 2.4], [532, 62, 1.9], [548, -14, -0.4], [440, 30, 1.2], [520, -30, -1.1]] as const) {
      if (!freeUV(u0, v0, 2)) continue
      const line: [number, number][] = []
      let u = u0, v = v0
      for (let k = 0; k < 7; k++) {
        line.push(uvToXZ(u, v))
        const a = a0 + (k % 2 ? 0.55 : -0.55) + (fr() - 0.5) * 0.3
        u += Math.cos(a) * 1.9
        v += Math.sin(a) * 1.9
      }
      fissures.push(line)
      claim(P(u0, v0), 2)
    }
  }

  // ---- granite and dune grass toward the Frozen Coast ------------------------------------------------------------
  const granite: Item[] = []
  for (const p of scatterUV(601, 46, { u0: 112, u1: 550, v0: 10, v1: 150, spacing: 7, filter: (u, v) => Math.atan2(v, u) * 57.3 > 10.2 && freeUV(u, v, 2) && clearOfPath(u, v, 2) }))
    granite.push({ x: p.x, y: p.y - 0.3, z: p.z, s: p.t < 0.2 ? 1.5 + p.w * 1.6 : 0.4 + p.w * 0.9, ry: p.w * 6 })
  const dune: Item[] = []
  for (const p of scatterUV(602, 230, { u0: 110, u1: 552, v0: 10, v1: 150, spacing: 1.6, filter: (u, v) => Math.atan2(v, u) * 57.3 > 10.8 + Math.sin(u * 0.05) && freeUV(u, v, 0.6) && clearOfPath(u, v) }))
    dune.push({ x: p.x, y: p.y - 0.05, z: p.z, s: 0.8 + p.t * 0.6, ry: p.w * 6 })

  // ---- village fences and the signpost toward Hollyberry ------------------------------------------------------------
  const fences: Seg[] = []
  for (const [u0, u1] of [[118, 152], [172, 236], [262, 330], [352, 420], [440, 520]] as const) {
    const pts: [number, number][] = []
    for (let u = u0; u <= u1; u += 6) pts.push([u, -Math.tan(13.3 / 57.2958) * u + Math.sin(u * 0.07) * 1.5])
    fences.push(...segments(pts, 3, -0.06))
  }

  // ---- trees: maples and bamboo ------------------------------------------------------------------------------
  const maples: Item[] = []
  const maples2: Item[] = []
  const addMaple = (u: number, v: number, s = 1) => {
    const p = P(u, v, -0.15)
    ;(rand() < 0.55 ? maples : maples2).push({ ...p, s: s * (0.85 + rand() * 0.3), ry: rand() * 6 })
    claim(p, 2.2 * s)
  }
  // (the biome keeps the shared pines clear of each of these)
  for (const [u, v, s] of MAPLES) {
    if (!freeUV(u, v, 2) || !clearOfPath(u, v, 2)) continue
    addMaple(u, v, s)
  }
  const bamboo: Item[][] = [[], [], []]
  const groves: [number, number, number, number][] = [
    [160, -45, 9, 9], [292, -76, 14, 14], [338, -90, 12, 12], [430, -78, 16, 16], [500, -92, 14, 14], [528, -40, 10, 9], [396, -100, 9, 8],
    [192, -48, 7, 6], [262, -66, 8, 7], [368, -88, 8, 7], [455, -60, 8, 7],
  ]
  groves.forEach(([u, v, rad, n], gi) => {
    for (const p of scatterUV(700 + gi, n, { u0: u - rad, u1: u + rad, v0: v - rad, v1: v + rad, spacing: 2.6, filter: (uu, vv) => near(uu, vv, [u, v], rad) && freeUV(uu, vv, 1) && clearOfPath(uu, vv, 1) && cascadeAt(uu, vv) === 0 }))
      bamboo[Math.floor(p.t * 3)].push({ x: p.x, y: p.y - 0.15, z: p.z, s: 0.8 + p.w * 0.45, ry: p.t * 6 })
  })
  for (const list of bamboo) for (const b of list) claim(b, 1.1)

  // ---- small plants: ferns and moss (warm ground), reeds by the pond ----------------------------------------------------
  // warm ground: not on the lava flows or the volcano's ash apron, nor out on the cold border strips
  const warm = (u: number, v: number) => {
    const off = Math.atan2(v, u) * 57.3
    return off > -12 && off < 10 && u < 470 && lavaAt(u, v) < 0.05 && ashAt(u, v, 0) < 0.2
  }
  const ferns: Item[] = []
  for (const p of scatterUV(801, 520, {
    u0: 108, u1: 470, v0: -70, v1: 80, spacing: 2.2,
    filter: (u, v) => warm(u, v) && cascadeAt(u, v) < 0.3 && freeUV(u, v, 0.5) && offPath(u, v) && (Math.sin(u * 0.11 + 1.3) * Math.cos(v * 0.13) > 0.05 || streamDist(u, v) < 9),
  }))
    ferns.push({ x: p.x, y: p.y - 0.04, z: p.z, s: 0.8 + p.t * 0.9, ry: p.w * 6 })
  const moss: Item[] = []
  for (const p of scatterUV(802, 260, {
    u0: 108, u1: 470, v0: -70, v1: 80, spacing: 3.4,
    filter: (u, v) => warm(u, v) && cascadeAt(u, v) < 0.2 && freeUV(u, v, 0.9) && offPath(u, v) && Math.sin(u * 0.09 - 2.1) * Math.cos(v * 0.1 + 0.4) > -0.25,
  }))
    moss.push({ x: p.x, y: p.y - 0.12, z: p.z, s: 0.7 + p.t * 0.9, ry: p.w * 6 })
  // ...and gather thickest round the warm water and the vents
  {
    const rr = rng(8803)
    const hot: { x: number; z: number; r: number }[] = [
      ...pools.map((p) => ({ x: p.x, z: p.z, r: Math.max(p.rx, p.rz) / 1.1 + 1 })),
      ...vents.map((q) => ({ x: q.x, z: q.z, r: 1.2 })),
      ...mudPots.map((q) => ({ x: q.x, z: q.z, r: 1.6 })),
    ]
    for (const h of hot) {
      const u0 = toU(h.x, h.z), v0 = toV(h.x, h.z)
      if (lavaAt(u0, v0) > 0.05 || Math.abs(Math.atan2(v0, u0)) * 57.2958 > 13.6) continue
      for (let k = 0; k < 7; k++) {
        const a = rr() * Math.PI * 2, d = h.r + 0.5 + rr() * 2.2
        const u = u0 + Math.cos(a) * d, v = v0 + Math.sin(a) * d
        if (Math.abs(Math.atan2(v, u)) * 57.2958 > 14.3 || !freeUV(u, v, 0.4) || !offPath(u, v) || cascadeAt(u, v) > 0.2) continue
        const q = P(u, v)
        ;(k < 2 ? moss : ferns).push({ x: q.x, y: q.y - (k < 2 ? 0.12 : 0.04), z: q.z, s: 0.7 + rr() * 0.7, ry: rr() * 6 })
      }
    }
  }
  const reeds: Item[] = []
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + rand() * 0.2
    const d = POND.r - 0.6 + rand() * 1.6
    const u = POND.u + Math.cos(a) * d, v = POND.v + Math.sin(a) * d
    if (Math.abs(Math.atan2(v, u)) * 57.3 > 14.4) continue
    const p = P(u, v, -0.05)
    reeds.push({ ...p, s: 0.8 + rand() * 0.5, ry: rand() * 6 })
  }
  for (let k = 0; k < STREAM.length - 1; k += 2) {
    const [u, v] = STREAM[k]
    for (const side of [-1, 1]) reeds.push({ ...P(u + rand() * 3, v + side * (3.2 + rand()), -0.05), s: 0.7 + rand() * 0.4, ry: rand() * 6 })
  }

  // ---- the hot stream's banks: grey stones and moss along both sides (small: no colliders) ------------------------------
  {
    const rr = rng(9091)
    for (let i = 0; i < STREAM.length - 1; i++) {
      const [au, av] = STREAM[i], [bu, bv] = STREAM[i + 1]
      const len = Math.hypot(bu - au, bv - av), tu = (bu - au) / len, tv = (bv - av) / len
      for (let d = 0, k = i; d < len; d += 1.35, k++) {
        const side = k % 2 ? 1 : -1
        const o = 2.0 + rr() * 0.45
        const u = au + tu * d - tv * side * o, v = av + tv * d + tu * side * o
        if (!offPath(u, v) || dist(u, v, [160, -11.4]) < 6 || dist(u, v, [177, -17.5]) < 1.6) continue
        const q = P(u, v)
        lava.push({ x: q.x, y: q.y - 0.1, z: q.z, s: 0.3 + rr() * 0.28, sx: 0.4 + rr() * 0.3, sz: 0.3 + rr() * 0.2, sy: 0.25 + rr() * 0.2, ry: rr() * 6, color: rr() < 0.5 ? '#7a756e' : '#625e59' })
        if (k % 2 === 0) {
          const u2 = au + tu * d - tv * side * (o + 0.9 + rr() * 0.6), v2 = av + tv * d + tu * side * (o + 0.9 + rr() * 0.6)
          if (offPath(u2, v2)) {
            const m = P(u2, v2)
            moss.push({ x: m.x, y: m.y - 0.12, z: m.z, s: 0.6 + rr() * 0.5, ry: rr() * 6 })
          }
        }
      }
    }
  }

  // ---- stepping stones: the shrine trail, the bathhouse approach, the volcano path ---------------------------------------
  const stones: Item[] = []
  const stoneTrail = (pts: [number, number][], step = 1.25) => {
    for (const s of segments(pts, step)) stones.push({ x: s.x + (rand() - 0.5) * 0.3, y: s.y - 0.02, z: s.z + (rand() - 0.5) * 0.3, ry: rand() * 6, s: 0.85 + rand() * 0.35 })
  }
  stoneTrail([[160, -16.8], [163, -20.5], [167, -24], [170, -26.5]])
  stoneTrail([[300, -46], [315, -56], [332, -62], [350, -66], [362, -68]], 1.4)
  stoneTrail([[380, -8], [400, -2], [420, 8], [438, 14], [450, 20]], 1.5)
  stoneTrail([[455, 22], [462, 23.5], [470, 24.6], [478, 25.2], [486, 25.6]], 1.6)

  // ---- signs ------------------------------------------------------------------------------------------------------
  const signs: (Item & { cell: number })[] = []
  const sign = (u: number, v: number, cell: number, faceU: number, faceV: number) => {
    const p = P(u, v, -0.05)
    signs.push({ ...p, ry: yawUV(faceU, faceV), cell })
    claim(p, 0.7)
  }
  sign(109, -5.4, 3, -1, 0) // HOT SPRINGS at the entrance, facing the tree
  sign(130, 9.5, 0, -1, -0.5) // HOT WATER by the monkey pool
  sign(219, 5.6, 5, -0.5, -1) // THE GEYSER at the boardwalk
  sign(229, 18.5, 1, -1, -0.6) // DANGER at the field
  sign(266, 4.5, 1, -0.4, -1)
  sign(298, -40, 6, 0.5, 1) // BATHHOUSE at the trail
  sign(192, -36.2, 2, -0.6, -1) // ← HOT SPRINGS on the village side (turned toward the tree, so it reads on the way out too)
  sign(196, -38.5, 7, -0.8, 1) // ← VILLAGE pointing home
  sign(246, -6, 0, -0.6, 1) // HOT WATER below the cascade

  // ---- small onsen kit and vignettes ---------------------------------------------------------------------------------------
  const kits: Item[] = []
  const racks: Item[] = []
  const kit = (u: number, v: number, ry = rand() * 6) => {
    const p = P(u, v, -0.03)
    kits.push({ ...p, ry })
    claim(p, 0.6)
  }
  kit(121, 10.4)
  kit(131.5, 16)
  kit(149.5, 18.6)
  kit(233.2, 45.1, 2.2) // the forgotten bucket beside a fumarole
  kit(198, -6.6, 0.4)
  kit(264.5, 22.5)
  racks.push({ ...P(122, 17.6, -0.04), ry: yawUV(1, -0.3) })
  racks.push({ ...P(304, 58, -0.04), ry: yawUV(-1, 0.4) })
  for (const r of racks) claim(r, 1.2)
  // boardwalk benches with folded towels and sandals
  benches.push({ ...P(258.5, 36.3, -0.02 + 0.38), ry: yawUV(-0.2, -1) })
  benches.push({ ...P(251, -16.5, 0.3), ry: yawUV(1, 0) + Math.PI })

  // eggs boiling in a basket over a vent, a picnic cooked in steam
  const eggs = { ...P(244, 30, -0.05), ry: yawUV(-1, 0.3) }
  // the picnic sits beside its own little steam vent, well clear of the geyser's ring: the first clear, level spot wins
  const level = (x: number, z: number, d: number, tol: number) =>
    Math.abs(groundHeight(x + d, z) - groundHeight(x - d, z)) < tol && Math.abs(groundHeight(x, z + d) - groundHeight(x, z - d)) < tol
  const picnicUV = ([[176, 18], [172, 24], [180, 14], [168, 16], [164, 26]] as const).find(([u, v]) => {
    const [x, z] = uvToXZ(u, v)
    return dist(u, v, GEYSER) > 16 && freeUV(u, v, 3) && clearOfPath(u, v, 3) && level(x, z, 1.6, 0.35)
  }) ?? [176, 18]
  const picnic = { ...P(picnicUV[0], picnicUV[1]), ry: yawUV(-0.7, -1) }
  claim(picnic, 3)
  const closed = { ...P(358, -52), ry: bath.ry }
  claim(closed, 4)
  // the pool closed for cleaning (drained to a murky low water) and the bathhouse's own stone-edged soaking pool
  {
    const level = (x: number, z: number, r: number) => {
      let lo = groundHeight(x, z)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        lo = Math.min(lo, groundHeight(x + Math.cos(a) * r, z + Math.sin(a) * r))
      }
      return lo
    }
    pools.push({ x: closed.x, z: closed.z, rx: 3.1, rz: 2.5, yaw: closed.ry, y: level(closed.x, closed.z, 2.6) + 0.12, seed: 77, scallop: 0.05, stone: true, deep: '#5f8a86', light: '#93b9b0' })
    claim(closed, 4.2)
    const c = Math.cos(bath.ry), sn = Math.sin(bath.ry)
    const bx = bath.x + 11.5 * c + 1.5 * sn, bz = bath.z - 11.5 * sn + 1.5 * c
    pools.push({ x: bx, z: bz, rx: 4.2, rz: 3.2, yaw: bath.ry, y: level(bx, bz, 3.6) + 0.3, seed: 83, scallop: 0.06, stone: true, deep: '#17808f' })
    claim({ x: bx, z: bz }, 5)
  }

  // ---- critters ---------------------------------------------------------------------------------------------------------
  // monkeys soaking (in pools: chest at the water line), and a few on the rims
  const soak: { x: number; y: number; z: number; ry: number }[] = []
  const soakIn = (p: PoolDef, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2, d = Math.min(p.rx, p.rz) * (0.15 + rand() * 0.45)
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d
      // only where the dish is really water (the hill is below the level)
      if (groundHeight(x, z) > p.y - 0.2) continue
      soak.push({ x, y: p.y - 0.36, z, ry: Math.atan2(p.x - x, p.z - z) + Math.PI + (rand() - 0.5) })
    }
  }
  ;[1, 6, 9, 14, 20].forEach((i, k) => terraces[i] && soakIn(terraces[i], 1 + (k % 2) + 1))
  if (terraces[terraces.length - 1]) soakIn(terraces[terraces.length - 1], 3)
  soakIn(pools[0], 4)
  soakIn(pools[12], 3)
  const ducks: P3[] = []
  for (let k = 0; k < 6; k++) {
    const p = pools[1]
    const a = (k / 6) * Math.PI * 2 + rand(), d = Math.min(p.rx, p.rz) * (0.25 + rand() * 0.45)
    ducks.push({ x: p.x + Math.cos(a) * d, y: p.y, z: p.z + Math.sin(a) * d })
  }
  // walkers circle the rims of two pools
  const walkers = [pools[0], pools[4]].map((p, i) => ({ x: p.x, z: p.z, y: p.y + 0.12, r: Math.max(p.rx, p.rz) + 0.15, speed: i ? 0.12 : -0.1 }))
  // cranes standing in the stream and at the pond's edge
  const cranes = ([[172, -11.6, 0.3], [142, -14.6, 2.2], [150, -12.6, 4.4], [118, -18.5, 1.2], [128, -27, 5.5]] as const).map(([u, v, ry]) => ({ ...P(u, v, -0.35), ry }))
  // the fox sits on the bank between the shrine and the bridge, watching the cranes
  const foxAt = P(177, -17.5, -0.04)
  const fox = { ...foxAt, ry: Math.atan2(cranes[0].x - foxAt.x, cranes[0].z - foxAt.z) }
  // kites circling the volcano, a pair of cranes flying over the terraces
  const birdsAt = [P(VOLCANO[0], VOLCANO[1], 46), P(225, -30, 34)]

  // ---- jizō, cairns, parasols, firewood, bamboo spouts and stone basins ------------------------------------------------
  const local = (p: { x: number; z: number; ry: number }, lx: number, lz: number) => {
    const c = Math.cos(p.ry), sn = Math.sin(p.ry)
    return { x: p.x + lx * c + lz * sn, z: p.z - lx * sn + lz * c }
  }
  const onG = (q: { x: number; z: number }, lift = -0.04): P3 => ({ x: q.x, y: groundHeight(q.x, q.z) + lift, z: q.z })
  const jizo: Item[] = []
  const jizoRow = (u: number, v: number, n: number, du: number, dv: number, fu: number, fv: number) => {
    for (let k = 0; k < n; k++) {
      const p = P(u + du * k, v + dv * k, -0.04)
      jizo.push({ ...p, ry: yawUV(fu, fv) + (rand() - 0.5) * 0.25, s: 0.85 + rand() * 0.3 })
      claim(p, 0.45)
    }
  }
  jizoRow(167.2, -28.6, 3, -0.85, -0.3, 0.3, 1) // beside the shrine gate
  jizoRow(201, -44.5, 4, 0.9, -0.15, -0.2, 1) // along the village fence
  jizoRow(303, -43, 3, 0.8, -0.5, -0.6, 1) // at the start of the bathhouse trail
  jizoRow(426, -84, 5, 0.9, 0.2, -0.3, 1) // up on the snowy plateau
  jizoRow(116, -14, 2, 0.9, 0, 0, 1) // by the pond, greeting arrivals
  const cairns: Item[] = []
  const cairn = (q: { x: number; z: number }) => {
    cairns.push({ ...onG(q, -0.03), ry: rand() * 6, s: 0.8 + rand() * 0.5 })
    claim(q, 0.5)
  }
  for (const [u, v] of [[386, -12], [398, 0], [411, 6], [424, 15.5], [437, 17], [452, 26], [466, 28], [474, -64], [466, -76], [233, -57], [260, 58], [180, 34], [345, 70]] as const) cairn(xz(u, v + 2.2))
  const umbrellas: Item[] = []
  const umbrella = (q: { x: number; z: number }, ry = rand() * 6) => {
    umbrellas.push({ ...onG(q, -0.05), ry, s: 0.95 + rand() * 0.15 })
    claim(q, 0.5)
  }
  umbrella(local(picnic, -1.5, -1.1))
  umbrella(local(bath, 8.6, 6.4))
  umbrella(local(bath, -8.6, 6.6))
  umbrella(xz(133.5, 19.5))
  const woodpiles: Item[] = [{ ...onG(local(bath, 1.8, -7.2)), ry: bath.ry + Math.PI }, { ...P(476, -60, -0.04), ry: yawUV(1, 0.6) }]
  for (const w of woodpiles) claim(w, 1.6)
  const bathPool = pools[pools.length - 1]
  const spouts: Item[] = [
    { ...onG(local({ x: bathPool.x, z: bathPool.z, ry: bath.ry }, bathPool.rx + 0.75, 0.3)), ry: bath.ry - Math.PI / 2 },
    { ...onG(local({ x: pools[0].x, z: pools[0].z, ry: YAW_IN }, 0, -(pools[0].rx + 0.7))), ry: YAW_IN },
    { ...onG(local({ x: pools[12].x, z: pools[12].z, ry: yawUV(1, 0) }, 0, -(pools[12].rx + 0.7))), ry: yawUV(1, 0) },
  ]
  for (const sp of spouts) claim(sp, 0.9)
  const basins: Item[] = [
    { ...onG(local(shrine, -1.9, 0.8)), ry: shrine.ry },
    { ...onG(local(bath, 3.2, 7.1)), ry: bath.ry },
    { ...onG(local(gazebo, 2.9, 0.6)), ry: gazebo.ry },
  ]
  for (const b of basins) claim(b, 0.6)

  // ---- the geyser's sinter steps: little rimmed pools on the mound's flank -----------------------------------------
  for (const [da, d, r] of [[2.2, 7.4, 1.35], [3.4, 8.2, 1.15], [-2.4, 7.6, 1.25]] as const) {
    const a = toWalk + da
    const u = GEYSER[0] + Math.cos(a) * d, v = GEYSER[1] + Math.sin(a) * d
    const c = P(u, v)
    let lo = c.y
    for (let k = 0; k < 8; k++) {
      const b = (k / 8) * Math.PI * 2
      lo = Math.min(lo, groundHeight(c.x + Math.cos(b) * r * 0.85, c.z + Math.sin(b) * r * 0.85))
    }
    pools.push({ x: c.x, z: c.z, rx: r * 1.15, rz: r * 0.85, yaw: rand() * 3, y: lo + 0.18, seed: 120 + d * 3, scallop: 0.14, light: '#a8ece6' })
    claim(c, r + 0.4)
  }

  // ---- the foot bath beside the path, and travertine knobs crusting the terraces ------------------------------------
  const footbath = { ...P(267, -11.8), ry: yawUV(0, 1) }
  {
    const c = Math.cos(footbath.ry), sn = Math.sin(footbath.ry)
    const tx = footbath.x + 0.25 * sn, tz = footbath.z + 0.25 * c
    let lo = groundHeight(tx, tz)
    for (const d of [-3, -1.5, 1.5, 3]) lo = Math.min(lo, groundHeight(tx + d * c, tz - d * sn))
    footbath.y = lo
    pools.push({ x: tx, z: tz, rx: 3.1, rz: 0.62, yaw: footbath.ry, y: lo + 0.28, seed: 140, scallop: 0.02, stone: true, light: '#8fe0dc' })
    claim(footbath, 4.4)
  }
  const knobs: Item[] = []
  terraces.forEach((p, i) => {
    // on the downhill lip (toward the path) and one on the uphill side
    for (const side of [1, -1]) {
      if (side < 0 && i % 2) continue
      const lx = (rand() - 0.5) * p.rx * 0.9, lz = side * p.rz * 1.05
      const c = Math.cos(p.yaw), sn = Math.sin(p.yaw)
      const x = p.x + lx * c + lz * sn, z = p.z - lx * sn + lz * c
      knobs.push({ x, y: Math.min(p.y - 0.12, groundHeight(x, z) + 0.05), z, ry: rand() * 6, s: 0.7 + rand() * 0.6 })
    }
  })

  // ---- the POI's surround: two staggered rings of small clusters just past its garden (the shared forest keeps
  // 64 m round the POI clear, so without these the pad would sit in a bare lawn): bamboo groves, maple pairs,
  // stone lanterns on moss, lava boulders in ferns, moss carpets with a cairn, little steaming vents ---------------
  {
    const ringRand = rng(3303)
    const N = 44
    const plant = (u: number, v: number, n: number, r0: number, r1: number) => {
      for (let j = 0; j < n; j++) {
        const aa = ringRand() * Math.PI * 2, dd = r0 + ringRand() * (r1 - r0)
        const uu = u + Math.cos(aa) * dd, vv = v + Math.sin(aa) * dd
        if (!freeUV(uu, vv, 0.4) || !offPath(uu, vv)) continue
        const p = P(uu, vv)
        ;(j % 3 === 0 ? moss : ferns).push({ x: p.x, y: p.y - (j % 3 === 0 ? 0.12 : 0.04), z: p.z, s: 0.75 + ringRand() * 0.65, ry: ringRand() * 6 })
      }
    }
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + (ringRand() - 0.5) * 0.1
      const d = (k % 2 ? 51 : 45.5) + ringRand() * 6.5
      const u = 330 + Math.cos(a) * d, v = Math.sin(a) * d
      if (u < 346 && Math.abs(v) < 13) continue // the way in and the lane
      if (Math.abs(Math.atan2(v, u)) * 57.2958 > 14) continue
      const q = P(u, v)
      if (pathMask(q.x, q.z) > 0.05 || !freeUV(u, v, 2.2)) continue
      const kind = (k * 7 + Math.floor(ringRand() * 2)) % 6
      if (kind === 0) {
        // a bamboo grove of three or four culms
        const n = 3 + Math.floor(ringRand() * 2)
        for (let j = 0; j < n; j++) {
          const aa = (j / n) * Math.PI * 2 + ringRand(), dd = j ? 1.3 + ringRand() * 0.9 : 0
          const uu = u + Math.cos(aa) * dd, vv = v + Math.sin(aa) * dd
          if (j && !freeUV(uu, vv, 0.6)) continue
          bamboo[(k + j) % 3].push({ ...P(uu, vv, -0.15), s: 0.8 + ringRand() * 0.35, ry: ringRand() * 6 })
        }
        plant(u, v, 5, 2.4, 4)
      } else if (kind === 1) {
        // a pair of maples, red and orange
        ;(ringRand() < 0.5 ? maples : maples2).push({ ...P(u, v, -0.15), s: 0.8 + ringRand() * 0.25, ry: ringRand() * 6 })
        const aa = ringRand() * Math.PI * 2, uu = u + Math.cos(aa) * 4.2, vv = v + Math.sin(aa) * 4.2
        if (freeUV(uu, vv, 2.2) && offPath(uu, vv)) {
          ;(ringRand() < 0.5 ? maples2 : maples).push({ ...P(uu, vv, -0.15), s: 0.7 + ringRand() * 0.2, ry: ringRand() * 6 })
          claim(P(uu, vv), 2)
        }
        plant(u, v, 4, 1.6, 3.6)
      } else if (kind === 2) {
        // a stone lantern on a moss carpet, two stepping stones in front of it
        lantern(u, v, yawUV(330 - u, -v))
        for (let j = 0; j < 2; j++) {
          const f = 1.6 + j * 1.25
          const uu = u + ((330 - u) / d) * f, vv = v + (-v / d) * f
          const p = P(uu, vv)
          stones.push({ x: p.x, y: p.y - 0.02, z: p.z, ry: ringRand() * 6, s: 0.9 + ringRand() * 0.3 })
        }
        plant(u, v, 6, 1.0, 2.8)
      } else if (kind === 3) {
        // a lava boulder sunk in ferns, with a couple of small rocks
        addLava(q, 0.95 + ringRand() * 0.3)
        for (let j = 0; j < 2; j++) {
          const aa = ringRand() * Math.PI * 2, uu = u + Math.cos(aa) * 2.1, vv = v + Math.sin(aa) * 2.1
          if (!freeUV(uu, vv, 0.4)) continue
          const p = P(uu, vv)
          lava.push({ x: p.x, y: p.y - 0.12, z: p.z, s: 0.32 + ringRand() * 0.3, ry: ringRand() * 6, color: '#3a3638' })
        }
        plant(u, v, 6, 1.4, 3.4)
      } else if (kind === 4) {
        // a moss carpet and a cairn
        cairns.push({ ...q, y: q.y - 0.03, ry: ringRand() * 6, s: 0.8 + ringRand() * 0.4 })
        plant(u, v, 8, 0.9, 3.4)
      } else {
        // a little steaming sulfur vent ringed with moss
        vents.push({ ...P(u, v, -0.05), ry: ringRand() * 6, s: 0.6 + ringRand() * 0.35 })
        plant(u, v, 5, 1.6, 3.4)
      }
      claim(q, 2.6)
    }
  }

  // ---- the approach to the bathhouse: a lantern-lined stepping-stone path from the POI's edge to its door, a bamboo
  // screen along it and a small steaming pool among the rocks ----------------------------------------------------------
  const screens: Seg[] = []
  {
    const fwd: [number, number] = [-0.548, 0.836] // the bathhouse faces the POI
    const pts: [number, number][] = [8, 15, 22, 29].map((f) => [BATH[0] + fwd[0] * f + Math.sin(f * 0.4) * 1.2, BATH[1] + fwd[1] * f])
    stoneTrail(pts, 1.3)
    for (const f of [12, 19, 26]) {
      const u = BATH[0] + fwd[0] * f, v = BATH[1] + fwd[1] * f
      for (const side of [-1, 1]) {
        const lu = u + fwd[1] * side * 2.3, lv = v - fwd[0] * side * 2.3
        if (freeUV(lu, lv, 0.5) && offPath(lu, lv)) lantern(lu, lv, yawUV(-fwd[1] * side, fwd[0] * side))
      }
    }
    // the screen: on the path's POI side, stopping short of the door (it hides the bathers from the pad)
    const sc: [number, number][] = [14, 20, 26].map((f) => [BATH[0] + fwd[0] * f - fwd[1] * 4.4, BATH[1] + fwd[1] * f + fwd[0] * 4.4])
    if (sc.every(([u, v]) => freeUV(u, v, 0.6))) {
      screens.push(...segments(sc, 3, -0.04))
      for (const s of screens) claim(s, 0.9)
    }
    const [pu, pv] = [BATH[0] + fwd[0] * 20 - fwd[1] * 7.5, BATH[1] + fwd[1] * 20 + fwd[0] * 7.5]
    if (freeUV(pu, pv, 3.2) && clearOfPath(pu, pv, 3)) {
      const c = P(pu, pv)
      let lo = c.y
      for (let k = 0; k < 8; k++) lo = Math.min(lo, groundHeight(c.x + Math.cos(k * 0.785) * 2.1, c.z + Math.sin(k * 0.785) * 2.1))
      pools.push({ x: c.x, z: c.z, rx: 2.9, rz: 2.2, yaw: 0.7, y: lo + 0.18, seed: 171, scallop: 0.1, stone: true, deep: '#17808f' })
      claim(c, 3.6)
      if (freeUV(pu - fwd[1] * 4.4, pv + fwd[0] * 4.4, 0.5)) lantern(pu - fwd[1] * 4.4, pv + fwd[0] * 4.4, yawUV(fwd[0], fwd[1]))
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + 0.4, q = P(pu + Math.cos(a) * 3.4, pv + Math.sin(a) * 2.9)
        lava.push({ x: q.x, y: q.y - 0.15, z: q.z, s: 0.45 + (k % 3) * 0.2, ry: a * 2, color: '#3a3638' })
      }
      for (let k = 0; k < 9; k++) {
        const a = k * 0.7 + 0.2, d = 4.1 + (k % 3) * 0.8, q = P(pu + Math.cos(a) * d, pv + Math.sin(a) * d * 0.85)
        ;(k % 3 ? ferns : moss).push({ x: q.x, y: q.y - (k % 3 ? 0.04 : 0.12), z: q.z, s: 0.8 + (k % 4) * 0.15, ry: a * 3 })
      }
    }
  }

  // ---- fill: every open 15 m cell of the wedge gets a small cluster that suits its ground -----------------------------
  {
    const CELL = 15, R0 = 102, ROWS = 30, COLS = 20
    const used = new Set<number>()
    const mark = (x: number, z: number) => {
      const row = Math.floor((toU(x, z) - R0) / CELL), col = Math.floor((toV(x, z) + 150) / CELL)
      if (row >= 0 && row < ROWS && col >= 0 && col < COLS) used.add(row * COLS + col)
    }
    // (the pools, stream and lakes are merged meshes: the census sees them only at their middle, so they don't count)
    const lists: { x: number; z: number }[][] = [
      torii, lanterns, boardwalks, fence, benches, mudPots, vents, hotVents, basalt, lava, granite, dune, fences, knobs,
      maples, maples2, ...bamboo, ferns, moss, reeds, stones, signs, kits, racks, jizo, cairns, umbrellas, woodpiles, spouts, basins,
      [eggs, picnic, closed, geyser, bridge, bath, shrine, gazebo, footbath], soak, cranes, ...snags, obsidian,
    ]
    for (const l of lists) for (const q of l) mark(q.x, q.z)
    const fillMaple = (u: number, v: number, p: P3, s: number, ry: number, side: boolean) => {
      if (pineFree(u, v)) (side ? maples : maples2).push({ ...p, y: p.y - 0.15, s, ry })
      else bamboo[Math.floor(ry) % 3].push({ ...p, y: p.y - 0.15, s: 0.8 + (s - 0.8) * 0.5, ry })
    }
    const mainRand = rng(4242)
    let fillRand = mainRand
    const poi = P(330, 0)
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        fillRand = mainRand
        if (used.has(row * COLS + col)) continue
        const uc = R0 + (row + 0.5) * CELL, vc = -150 + (col + 0.5) * CELL
        if (Math.abs(Math.atan2(vc, uc)) > 15 / 57.2958 || Math.hypot(uc, vc) > 552) continue
        const [xc, zc] = uvToXZ(uc, vc)
        if (Math.hypot(xc - poi.x, zc - poi.z) < 46 || pathMask(xc, zc) > 0.25) continue
        // a spot inside the cell, inside the wedge, clear of everything
        let at: [number, number] | null = null
        for (let k = 0; k < 16 && !at; k++) {
          const u = uc + (fillRand() - 0.5) * CELL * 0.86, v = vc + (fillRand() - 0.5) * CELL * 0.86
          if (Math.abs(Math.atan2(v, u)) * 57.2958 > 14.1 || Math.hypot(u, v) > 548) continue
          const [x, z] = uvToXZ(u, v)
          if (pathMask(x, z) > 0.05 || Math.hypot(x - poi.x, z - poi.z) < 46 || !freeUV(u, v, 1.4)) continue
          at = [u, v]
        }
        if (!at) {
          // a cell on the wedge's edge with only a thin strip inside it: try that strip, with its own random stream
          // (so every other cell keeps its cluster)
          const alt = rng(7001 + row * COLS + col)
          for (let k = 0; k < 12 && !at; k++) {
            const u = uc + (alt() - 0.5) * CELL * 0.8
            const lim = u * Math.tan(14.2 / 57.2958)
            const v0 = Math.max(vc - CELL * 0.45, -lim), v1 = Math.min(vc + CELL * 0.45, lim)
            if (v1 <= v0 || Math.hypot(u, v1) > 548) continue
            const v = v0 + alt() * (v1 - v0)
            const [x, z] = uvToXZ(u, v)
            if (pathMask(x, z) > 0.05 || Math.hypot(x - poi.x, z - poi.z) < 46 || !freeUV(u, v, 1.2)) continue
            at = [u, v]
          }
          if (!at) continue
          fillRand = alt
        }
        const [u, v] = at
        const off = Math.atan2(v, u) * 57.2958
        const q = P(u, v)
        const scatter = (n: number, rad: number, fn: (p: P3, k: number) => void) => {
          for (let k = 0; k < n; k++) {
            const a = fillRand() * Math.PI * 2, d = rad * Math.sqrt(fillRand())
            const uu = u + Math.cos(a) * d, vv = v + Math.sin(a) * d
            const [xx, zz] = uvToXZ(uu, vv)
            if (Math.abs(Math.atan2(vv, uu)) * 57.2958 > 14.3 || pathMask(xx, zz) > 0.05 || !freeUV(uu, vv, 0.6)) continue
            fn(P(uu, vv), k)
          }
        }
        const pick = fillRand()
        if (near(u, v, VOLCANO, 72)) {
          addLava(q, 0.6 + pick * 1.2)
          scatter(2, 3.5, (p) => lava.push({ x: p.x, y: p.y - 0.15, z: p.z, s: 0.35 + fillRand() * 0.4, ry: fillRand() * 6, color: '#3a3638' }))
          if (pick < 0.3) hotVents.push({ ...P(u + 2.5, v - 1.5, -0.1), ry: fillRand() * 6, s: 0.9 + fillRand() * 0.4 })
        } else if (off > 10.4) {
          granite.push({ x: q.x, y: q.y - 0.3, z: q.z, s: 0.7 + pick * 1.1, ry: fillRand() * 6 })
          scatter(4, 3, (p) => dune.push({ x: p.x, y: p.y - 0.05, z: p.z, s: 0.8 + fillRand() * 0.5, ry: fillRand() * 6 }))
        } else if (v < -30 && u > 290) {
          if (pick < 0.55) bamboo[Math.floor(fillRand() * 3)].push({ x: q.x, y: q.y - 0.15, z: q.z, s: 0.8 + fillRand() * 0.4, ry: fillRand() * 6 })
          else if (pick < 0.8) fillMaple(u, v, q, 0.85 + fillRand() * 0.25, fillRand() * 6, fillRand() < 0.5)
          else jizoRow(u, v, 2, 0.9, 0, -1, 0.3)
          scatter(2, 3, (p) => cairns.push({ ...p, y: p.y - 0.03, ry: fillRand() * 6, s: 0.7 + fillRand() * 0.4 }))
        } else if (off < -10.4) {
          if (pick < 0.35) jizoRow(u, v, 3, 0.85, -0.2, 0.2, 1)
          else if (pick < 0.7) fillMaple(u, v, q, 0.8 + fillRand() * 0.3, fillRand() * 6, fillRand() < 0.5)
          else bamboo[Math.floor(fillRand() * 3)].push({ x: q.x, y: q.y - 0.15, z: q.z, s: 0.8 + fillRand() * 0.4, ry: fillRand() * 6 })
          scatter(3, 3, (p) => ferns.push({ x: p.x, y: p.y - 0.04, z: p.z, s: 0.8 + fillRand() * 0.6, ry: fillRand() * 6 }))
        } else if (u > 380) {
          addLava(q, 0.5 + pick * 1.4)
          scatter(2, 3, (p) => lava.push({ x: p.x, y: p.y - 0.12, z: p.z, s: 0.3 + fillRand() * 0.4, ry: fillRand() * 6, color: '#2e2c30' }))
          if (pick < 0.35) cairns.push({ ...P(u + 2, v + 1.5, -0.03), ry: fillRand() * 6, s: 0.9 })
        } else {
          // warm ground: a dark boulder or a maple with ferns and moss round its foot
          if (pick < 0.22) fillMaple(u, v, q, 0.8 + fillRand() * 0.3, fillRand() * 6, fillRand() < 0.5)
          else addLava(q, 0.7 + fillRand() * 0.9)
          scatter(5, 3.4, (p, k) => (k < 2 ? moss : ferns).push({ x: p.x, y: p.y - (k < 2 ? 0.12 : 0.04), z: p.z, s: 0.8 + fillRand() * 0.6, ry: fillRand() * 6 }))
          if (pick > 0.8) cairns.push({ ...P(u + 1.8, v - 1.2, -0.03), ry: fillRand() * 6, s: 0.8 })
        }
        claim(q, 2)
      }
  }

  // ---- the cascade's lowest steps: small rimstone dishes at its foot, crusted with knobs and ringed with grass (after
  // the fill, so every cell keeps its cluster) -----------------------------------------------------------------------
  for (const [u, v, r, seed] of [[196.5, -30.5, 1.9, 151], [203, -34.8, 2.3, 157], [206.5, -41.2, 2.0, 163]] as const) {
    if (!freeUV(u, v, r + 0.4) || !clearOfPath(u, v, r + 1)) continue
    const c = P(u, v)
    pools.push({ x: c.x, z: c.z, rx: r * 1.2, rz: r * 0.85, yaw: contourYaw + ((seed % 5) - 2) * 0.12, y: c.y + 0.4, seed, scallop: 0.12, light: '#a8ece6' })
    claim(c, r * 1.2 + 0.5)
    for (let k = 0; k < 3; k++) {
      const a = seed + k * 2.2
      const q = P(u + Math.cos(a) * (r * 1.2 + 0.35), v + Math.sin(a) * (r * 0.85 + 0.35))
      knobs.push({ x: q.x, y: q.y - 0.06, z: q.z, ry: a, s: 0.6 + (k % 2) * 0.35 })
    }
    for (let k = 0; k < 5; k++) {
      const a = seed * 0.37 + k * 1.3
      const uu = u + Math.cos(a) * (r * 1.2 + 1.6 + (k % 2)), vv = v + Math.sin(a) * (r + 1.4 + (k % 3) * 0.5)
      if (!freeUV(uu, vv, 0.4) || !clearOfPath(uu, vv, 0.5)) continue
      const q = P(uu, vv)
      dune.push({ x: q.x, y: q.y - 0.05, z: q.z, s: 0.75 + (k % 3) * 0.2, ry: a * 3 })
    }
  }

  // a cairn marks the village trail by the signs, with sinter knobs and grass on the bare apron round it
  {
    const at = (u: number, v: number, r: number) => freeUV(u, v, r) && clearOfPath(u, v, r + 0.5)
    if (at(188.5, -34.6, 0.6)) {
      cairns.push({ ...P(188.5, -34.6, -0.03), ry: 0.7, s: 1 })
      claim(P(188.5, -34.6), 0.6)
    }
    for (const [u, v, s] of [[187.2, -31.8, 0.9], [190.6, -32.6, 0.7], [185.6, -34.4, 0.6]] as const)
      if (at(u, v, 0.5)) knobs.push({ ...P(u, v, -0.06), ry: u * 1.7, s })
    for (const [u, v, s] of [[186.8, -33, 0.9], [189.6, -30.4, 1], [191.8, -34, 0.8], [184.6, -32.2, 0.85], [188, -37.2, 0.95]] as const)
      if (at(u, v, 0.4)) dune.push({ ...P(u, v, -0.05), ry: v * 2.3, s })
  }

  // ---- steam sources ------------------------------------------------------------------------------------------------------
  // big fixed plumes: the volcano's lake, the smoking massif and its shoulder vents (always on, seen from afar)
  // (the volcano's lake, the massif and its shoulder vents now steam through the merged columns in air.tsx, so
  // every puff goes to the sources near the camera)
  const plumes: SteamSource[] = []
  // small sources share the rest of the puffs, nearest the camera first: the cascade in clouds of a few
  // pools each, every other pool, the vents, the mud, the pond and the stream
  const cloud = (list: PoolDef[]) => {
    const x = list.reduce((a, p) => a + p.x, 0) / list.length, z = list.reduce((a, p) => a + p.z, 0) / list.length
    const y = list.reduce((a, p) => a + p.y, 0) / list.length
    return { x, y: y + 0.4, z, size: 6.5 + list.length * 0.6, rise: 7, speed: 0.11 }
  }
  const groups = new Map<string, PoolDef[]>()
  terraces.forEach((p, i) => {
    const key = `${Math.min(3, Math.floor(terraceRow[i] / 2))}:${toU(p.x, p.z) < 224 ? 0 : 1}`
    const g = groups.get(key)
    if (g) g.push(p)
    else groups.set(key, [p])
  })
  const sources: SteamSource[] = [
    ...[...groups.values()].map(cloud),
    ...pools.map((p) => ({ x: p.x, y: p.y + 0.2, z: p.z, size: Math.min(p.rx, p.rz) * 1.5, rise: 5, speed: 0.13 })),
    ...vents.filter((_, i) => i % 2 === 0).map((v) => ({ x: v.x, y: v.y + 0.9, z: v.z, size: 2.4, rise: 6, speed: 0.2 })),
    ...hotVents.filter((_, i) => i % 2 === 0).map((v) => ({ x: v.x, y: v.y + 1, z: v.z, size: 3, rise: 8, speed: 0.18 })),
    { x: mudPots[0].x, y: mudPots[0].y + 0.3, z: mudPots[0].z, size: 2.6, rise: 3.5, speed: 0.15 },
    { x: pond.x, y: pond.y + 0.1, z: pond.z, size: 8, rise: 5, speed: 0.1 },
    { x: geyser.x, y: geyser.y + 0.7, z: geyser.z, size: 3.4, rise: 7, speed: 0.12, w: 1.3 },
    ...STREAM.filter((_, i) => i % 3 === 1).map(([u, v]) => ({ ...P(u, v, -0.25), size: 3.6, rise: 4, speed: 0.13 })),
    { x: bath.x + 4.6 * Math.cos(bath.ry) - 3.6 * Math.sin(bath.ry), y: bath.y + 9.1, z: bath.z - 4.6 * Math.sin(bath.ry) - 3.6 * Math.cos(bath.ry), size: 2.4, rise: 9, speed: 0.12 },
  ]

  // ---- the railway (train.md §4.8): the ring line crosses the path at u 285 (θ 210) and Steam Hollow halt stands
  // clockwise of it (θ 210.88–217.94). Everything above is laid out as it stood before the line came, so that nothing
  // else moves; here whatever stands within 6 m of the line or in the halt's reserve goes (the boundary fences and the
  // bamboo at θ 196–197 gap where it passes). The props' geometry boxes (local x0, x1, z0, z1 at scale 1, from kit.ts):
  {
    const BOX: Record<string, LocalBox> = {
      torii: [-5.7, 5.7, -0.4, 0.4], lantern: [-0.5, 0.5, -0.58, 0.58], maple0: [-4.45, 4.26, -3.96, 3.96], maple1: [-3.99, 4.65, -4.14, 3.66],
      lava: [-1.09, 1.1, -1.06, 1.01], granite: [-1.15, 1.17, -1.1, 1.0], fern: [-0.81, 0.82, -0.73, 0.72], moss: [-0.85, 1.05, -0.75, 0.75],
      dune: [-0.26, 0.23, -0.19, 0.31], reeds: [-0.4, 0.4, -0.31, 0.3], stone: [-0.55, 0.55, -0.43, 0.46], cairn: [-0.34, 0.38, -0.37, 0.37],
      knob: [-0.72, 0.93, -0.74, 0.54], sign: [-0.64, 0.64, -0.12, 0.06], bench: [-0.95, 0.95, -0.27, 0.67],
    }
    const BAMBOO: LocalBox[] = [[-2.64, 2.46, -2.16, 2.04], [-2.58, 2.04, -2.72, 2.16], [-2.27, 2.58, -2.29, 2.47]]
    const keep = <T extends Item>(list: T[], b: LocalBox) => list.splice(0, list.length, ...keepItems(list, b))
    keep(torii, BOX.torii)
    if (import.meta.env?.DEV && !torii.some((t) => t.s === 1.22)) console.warn('springs: the railway clearance dropped the POI gateway torii (s 1.22)')
    keep(lanterns, BOX.lantern)
    keep(maples, BOX.maple0)
    keep(maples2, BOX.maple1)
    bamboo.forEach((list, i) => keep(list, BAMBOO[i]))
    keep(lava, BOX.lava)
    keep(granite, BOX.granite)
    keep(ferns, BOX.fern)
    keep(moss, BOX.moss)
    keep(dune, BOX.dune)
    keep(reeds, BOX.reeds)
    keep(stones, BOX.stone)
    keep(cairns, BOX.cairn)
    keep(knobs, BOX.knob)
    keep(signs, BOX.sign)
    keep(benches, BOX.bench)
    // (a fence segment's rails run along its own z, 1.57 m either side of its middle at 3 m long)
    fences.splice(0, fences.length, ...fences.filter((g) => itemClear({ x: g.x, z: g.z, ry: g.ry }, [-0.1, 0.1, -0.53 * g.len, 0.53 * g.len])))
  }

  return {
    terraces, spills, pools, stream, pond, lake, spill, geyser, bridge, bath, shrine, gazebo, torii, lanterns,
    boardwalks, fence, benches, mudPots, vents, hotVents, bigVents, basalt, outcropShapes, outcropDrums, lava, granite, dune, fences,
    maples, maples2, bamboo, ferns, moss, reeds, stones, signs, kits, racks, eggs, picnic, closed, jizo, cairns, umbrellas, woodpiles, spouts, basins, caps, footbath, knobs, bathPool, mats,
    soak, ducks, walkers, cranes, fox, birdsAt, plumes, sources, volc, screens, snags, obsidian, fissures,
  }
}

export { toU, toV, hillAt, pathMask, BATH_LEVEL }
