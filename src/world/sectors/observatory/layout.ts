/**
 * Where everything in the Starfall Highlands goes (world coordinates, deterministic). The plan by radius:
 *  - entrance 104–170: the trilithon gate, lamps and cairns down the path, the armillary sphere, a sundial
 *    garden, junipers and a pair of small tors framing the way in;
 *  - inner 170–260: the radio-dish array and its control hut (left), Owl Tor and a frozen pool (right), the
 *    star-map rock, the twelve-stone circle (right, r 262), dry-stone walls along both sides of the path;
 *  - POI surround 260–400: the observatory, the weather station (left), the row of dome huts (right), the
 *    stargazing camp (left), cairn trails fanning out from the observatory pad;
 *  - outer 400–552: the meteor crater with the fallen star (left), the astronomer's tower (right), the giant
 *    lens and the roped-off meteorite on the trail out, tors on knolls, snow fences, the lone chair;
 *  - backdrop 552–860: craggy tors along the ridge line, a second smaller dish array up the slope, skyline cairns.
 */
import { itemClear, type LocalBox, railClear } from '../../rail/clear'
import { railBlocked } from '../../rail/route'
import { groundHeight, pathMask, rng } from '../../shape'
import { blocked, polar, SECTOR_INNER, SECTOR_OUTER, sectorAngle } from '../frame'
import type { Item, Shape } from '../scatter'
import { scatterAlong, scatterDisc, scatterWedge } from '../scatter'
import { CAMP, CIRCLE, CRATER, craterDist, craterRay, DISHES, FOLD as FOLD_SITE, grassMask, heathMask, HUT, HUTS_ROW, KNOLLS, LENS, METEOR, obsXZ, onBackShelf, POI_SITE, POOLS, TOWER, WEATHER, ARMILLARY, YARD as YARD_SITE } from '../biomes/observatory'

export { POI_SITE }
import { orient } from './geo'
import { CIRCLE_SAT } from './landmarks'
import { equipmentYard, sheepfoldRing, yardTrackLine } from './vignettes'

const HOUR = 9
const D = Math.PI / 180
/** World point at radius r, off° clockwise from the centre line, with its ground height. */
export const pol = (r: number, offDeg: number) => polar(HOUR, r, offDeg * D)
/** Same, from a lateral offset in metres instead of an angle. */
export const lat = (r: number, side: number) => polar(HOUR, r, Math.asin(side / r))
const toTree = (x: number, z: number) => Math.atan2(-x, -z)
/** World x, z of a point in the observatory POI's own frame (+Z toward the tree, +X toward 10 o'clock). */
export const poiXZ = (lx: number, lz: number): [number, number] => [POI_SITE.x + lz, POI_SITE.z - lx]
/** The equipment yard in front of the dish hut, and the sheepfold out on the open moor right of the path. */
export const YARD: [number, number] = [YARD_SITE.x, YARD_SITE.z]
const YARD_YAW = toTree(YARD[0], YARD[1]) - 0.35
/** The lane the yard's snowcat has worn out toward the tree (centre line, world x, z): kept clear of plants. */
export const YARD_TRACK = yardTrackLine(YARD[0], YARD[1], YARD_YAW)
export const FOLD = { xz: [FOLD_SITE.x, FOLD_SITE.z] as [number, number], rad: FOLD_SITE.rad }
/** The prevailing wind blows from the north-west: junipers lean (local +X) toward the south-east. */
export const WIND_YAW = -0.893

// ---- trails ---------------------------------------------------------------------------------------------
const T = (pts: [number, number][]) => pts.map(([r, o]) => obsXZ(r, o))
/** Where the lone chair sits facing the horizon, on the flank of the far tor where the trail out ends. */
export const CHAIR = obsXZ(538, 4.0)
/** The side trails. The first two leave the spoke path at its edge (2 m out) and wander off to the dish hut and
 * the stone circle; the others fan out from the observatory's pad. */
export const TRAILS: [number, number][][] = [
  T([[184, -0.62], [194, -1.8], [205, -3.9], [214, -5.7], [219.5, -6.9]]),
  T([[229, 0.5], [237, 2.3], [245, 4.5], [251, 6.2]]),
  T([[322, 7.8], [314, 10.0], [318, 11.3], [334, 11.5], [352, 11.5], [370, 11.3], [389, 11.0]]),
  T([[325, -7.8], [314, -10.0], [306, -11.2], [318, -11.6], [340, -11.5], [362, -11.2], [372, -9.6], [386, -9.4], [400, -9.0], [412, -8.2], [423, -7.4]]),
  T([[374, 0], [398, 0.7], [423, 1.2], [437, 2.0], [450, 2.4], [470, 2.9], [494, 2.8], [511, 3.0], [522, 3.5], [530, 3.7]]),
]

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0
  return Math.hypot(ax + dx * t - px, az + dz * t - pz)
}
export function trailDist(x: number, z: number) {
  let d = Infinity
  for (const t of TRAILS) for (let i = 0; i < t.length - 1; i++) d = Math.min(d, segDist(x, z, t[i][0], t[i][1], t[i + 1][0], t[i + 1][1]))
  return d
}

/** The star map painted on a flat rock (inner moor, right of the path). */
export const STAR_MAP = obsXZ(238, 5.6)
/** The bench with the notebook left on it, beside the armillary (6.2 m along its frame's +Z). */
export const NOTEBOOK: [number, number] = (() => {
  const yaw = toTree(ARMILLARY.x, ARMILLARY.z) - Math.PI / 2
  return [ARMILLARY.x + Math.sin(yaw) * 6.2, ARMILLARY.z + Math.cos(yaw) * 6.2]
})()

// ---- footprints kept clear of scatter -------------------------------------------------------------------
type Circle = { x: number; z: number; r: number }
const KEEP: Circle[] = [
  { x: CHAIR[0], z: CHAIR[1], r: 2.4 },
  { x: STAR_MAP[0], z: STAR_MAP[1], r: 3.4 },
  { x: NOTEBOOK[0], z: NOTEBOOK[1], r: 1.9 },
  // the stone circle's sun-stone, tent, fire, bench and lectern outside the ring
  ...CIRCLE_SAT.map(([x, z, r]) => ({ x, z, r })),
  { x: CIRCLE.x, z: CIRCLE.z, r: 17 },
  { x: TOWER.x, z: TOWER.z, r: 10 },
  { x: CAMP.x, z: CAMP.z, r: 9.5 },
  { x: METEOR.x, z: METEOR.z, r: 7 },
  { x: LENS.x, z: LENS.z, r: 4.5 },
  { x: WEATHER.x, z: WEATHER.z, r: 6 },
  { x: HUT.x, z: HUT.z, r: 6.5 },
  { x: ARMILLARY.x, z: ARMILLARY.z, r: 4.5 },
  { x: CRATER.x, z: CRATER.z, r: 11 },
  ...DISHES.map((d) => ({ x: d.x, z: d.z, r: 4 + 5 * d.s })),
  ...HUTS_ROW.map((h) => ({ x: h.x, z: h.z, r: 4 })),
  ...POOLS.map((p) => ({ x: p.x, z: p.z, r: p.rad + 0.8 })),
  { x: YARD[0], z: YARD[1], r: 7.5 },
  ...YARD_TRACK.filter((_, i) => i % 4 === 0).map(([x, z]) => ({ x, z, r: 1.9 })),
  { x: FOLD.xz[0], z: FOLD.xz[1], r: FOLD.rad + 1.2 },
  // the observatory's entrance arch on the walk in
  (() => { const [x, z] = poiXZ(0, 44.6); return { x, z, r: 5.5 } })(),
  // the standing points of the review views (poi, left, right, outer): nothing tall right at the lens
  ...([[262, 3], [185, -12], [185, 12], [500, 4]] as [number, number][]).map(([r, o]) => {
    const [x, z] = obsXZ(r, o)
    return { x, z, r: 4.5 }
  }),
]
/** footprints of things placed during buildLayout (reset at its start, so every build is the same) */
const keepAdds: Circle[] = []
export function inKeep(x: number, z: number, pad = 0) {
  for (const c of KEEP) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true
  for (const c of keepAdds) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true
  return false
}
/**
 * Free for a prop: inside the wedge (|off| ≤ 14.5° less the prop's own pad), not on the spoke path, a trail, a
 * landmark, or within `poi` m of the observatory (the pad is flat to 44 m; the POI model itself reaches ~32 m, so
 * the blend ring beyond can be dressed from here).
 */
export function free(x: number, z: number, pad = 0, trail = 1.6, poi = 66) {
  const r = Math.hypot(x, z)
  if (r < SECTOR_INNER - 2 + pad) return false
  if (r < 600 && Math.abs(offOf(x, z)) > 14.5 - (pad + 1) / r / D) return false
  if (pathMask(x, z) > 0.2) return false
  if (r < 322 && x < 0 && Math.abs(z) < 3 + pad) return false
  if (Math.hypot(x - POI_SITE.x, z - POI_SITE.z) < poi + pad) return false
  if (inKeep(x, z, pad)) return false
  return trailDist(x, z) > trail + pad
}

/** The same heather mask the ground colour uses (0 snow … 1 thick heather). */
export const heathAt = heathMask

/** Angular offset (degrees) of a world point from the sector's centre line, + toward 10 o'clock. */
export const offOf = (x: number, z: number) => {
  let d = Math.atan2(x, -z) - sectorAngle(HOUR)
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d / D
}
/** Sideways distance (m) of a world point from the spoke's centre line. */
export const latOf = (x: number, z: number) => Math.hypot(x, z) * Math.sin(offOf(x, z) * D)
/** Inside the wedge with `m` metres to spare (small plants are filtered with this after they're spread). */
export const inWedge = (x: number, z: number, m = 1.5) => Math.abs(offOf(x, z)) <= 14.5 - m / Math.hypot(x, z) / D

// ---------------------------------------------------------------------------------------------------------
export type Placed = { x: number; y: number; z: number; s: number; ry: number }
export type TorPlaced = Placed & { kind: 0 | 1 | 2 }

export function buildLayout() {
  keepAdds.length = 0
  const colliders: Shape[] = []
  const R = rng(9090)
  const item = (x: number, z: number, s = 1, ry = 0, sink = 0.08, extra: Partial<Item> = {}): Item => ({ x, y: groundHeight(x, z) - sink, z, s, ry, ...extra })

  // ---- tors ------------------------------------------------------------------------------------------------
  const tors: TorPlaced[] = []
  const torKinds: (0 | 1 | 2)[] = [1, 0, 2, 1, 0, 0, 2, 1, 0, 2, 1, 1]
  KNOLLS.forEach((k, i) => {
    if (k.x === TOWER.x && k.z === TOWER.z) return
    const kind = torKinds[i % torKinds.length]
    const s = 0.75 + (k.h / 5.6) * 0.5
    tors.push({ x: k.x, y: groundHeight(k.x, k.z) - 0.35 * s, z: k.z, s, ry: R() * Math.PI * 2, kind })
  })
  for (const [r, o, kind, s] of [[118, -12.2, 1, 0.6], [338, -13.3, 1, 0.7], [566, 4.5, 2, 1.25], [572, -6.0, 0, 1.15], [460, 12.6, 1, 0.75], [276, 13.0, 1, 0.65]] as [number, number, 0 | 1 | 2, number][]) {
    const p = pol(r, o)
    tors.push({ x: p.x, y: p.y - 0.35 * s, z: p.z, s, ry: R() * Math.PI * 2, kind })
  }
  const playTors = tors.slice()
  // the craggy ridge of the backdrop hills: each crag looks about for the flattest footing nearby and is sunk
  // just enough that its low side doesn't float (never more than 2.3 m at its centre)
  const crags: TorPlaced[] = []
  const FOOT = [3.6, 4.4, 2.9]
  for (let i = 0; i < 26; i++) {
    const kind = (i % 3) as 0 | 1 | 2
    const o0 = -14 + (i / 25) * 28 + (R() - 0.5) * 1.6
    const r0 = i % 3 === 0 ? 610 + R() * 50 : 700 + R() * 110
    let s = (r0 > 690 ? 2.4 : 1.6) + R() * 1.2
    let best = { x: 0, z: 0, g: 0, drop: Infinity }
    for (let k = 0; k < 10; k++) {
      const p = pol(r0 + (k ? (R() - 0.5) * 44 : 0), o0 + (k ? (R() - 0.5) * 2.2 : 0))
      const foot = FOOT[kind] * s
      // (the second dish array's shelves stay clear)
      if (onBackShelf(p.x, p.z, foot + 2)) continue
      let lo = Infinity
      for (let a = 0; a < 6.28; a += 0.785) lo = Math.min(lo, groundHeight(p.x + Math.cos(a) * foot, p.z + Math.sin(a) * foot))
      if (p.y - lo < best.drop) best = { x: p.x, z: p.z, g: p.y, drop: p.y - lo }
    }
    if (best.drop > 2.0) s *= 2.0 / best.drop
    crags.push({ x: best.x, y: best.g - Math.min(2.3, Math.min(best.drop, 2.0) + 0.25), z: best.z, s, ry: R() * Math.PI * 2, kind })
  }
  // tor colliders (play area only): a few shapes per kind fitted inside its stacks and slabs, in the tor's own frame
  // (turned by ry, scaled by s; its ground is at local y 0.35): cylinders [x, z, r, bottom, top] (the tallest stacks
  // step in where their upper blocks narrow) and boxes [x, z, half x, half z, bottom, top, turn from the tor's ry].
  // Not padded out all round: the low outcrop's three drums and five boxes were picked, from shapes that keep within
  // 0.35 m of its slabs (out past them only where a slab's corner or edge leans out), for the most faces at body height
  // over the real ground round its eight tors in the play area that they stand within 0.4 m of.
  const TOR_R = [4.2, 5.2, 3.4]
  const TOR_CYL: [number, number, number, number, number][][] = [
    [[-2.4, 0.3, 1.35, -0.35, 3.0], [0.3, -0.4, 1.5, -0.35, 1.8], [0.3, -0.4, 1.2, 1.8, 5.45], [2.8, 0.5, 1.25, -0.35, 2.75], [0.9, 2.2, 1.05, -0.35, 1.95]],
    [[0.22, 0.25, 1.65, -0.35, 1.61], [3.89, -0.43, 1.24, -0.35, 1.01], [-1.56, 0, 1.1, -0.35, 2.35]],
    [[0, 0, 1.55, -0.35, 1.4], [0, 0, 1.15, 1.4, 7.0], [2.6, 0.8, 1.1, -0.35, 2.85]],
  ]
  const TOR_BOX: [number, number, number, number, number, number, number][][] = [
    [],
    [
      [-0.95, -0.1, 3.15, 1.2, -0.35, 1.3, 0], [1.2, -0.15, 0.7, 1.0, -0.35, 2.5, 0.11], [-0.25, -0.25, 5.15, 1.05, -0.35, 0.85, 0],
      [-2.29, 0.39, 0.3, 1.0, -0.35, 2.95, 0.13], [-1.71, 0.01, 3.25, 1.05, -0.35, 1.15, 0.27],
    ],
    [],
  ]
  const torShapes = (t: TorPlaced, out: Shape[]) => {
    const c = Math.cos(t.ry), sn = Math.sin(t.ry)
    const at = (lx: number, lz: number) => [t.x + t.s * (lx * c + lz * sn), t.z + t.s * (lz * c - lx * sn)]
    // shapes in the rail's keep-out are left out
    for (const [lx, lz, r, y0, y1] of TOR_CYL[t.kind]) {
      const [x, z] = at(lx, lz)
      const rr = r * t.s
      if (!railBlocked(x, z, rr)) out.push({ kind: 'cyl', x, y: t.y + (t.s * (y0 + y1)) / 2, z, r: rr, hh: (t.s * (y1 - y0)) / 2 })
    }
    for (const [lx, lz, hx, hz, y0, y1, dry] of TOR_BOX[t.kind]) {
      const [x, z] = at(lx, lz)
      const bx = hx * t.s, bz = hz * t.s
      if (!railBlocked(x, z, Math.hypot(bx, bz))) out.push({ kind: 'box', x, y: t.y + (t.s * (y0 + y1)) / 2, z, hx: bx, hy: (t.s * (y1 - y0)) / 2, hz: bz, ry: t.ry + dry })
    }
  }
  for (const t of playTors) {
    if (Math.hypot(t.x, t.z) > 595) continue
    torShapes(t, colliders)
    keepAdds.push({ x: t.x, z: t.z, r: TOR_R[t.kind] * t.s + 1 })
  }

  // ---- walls (dry-stone) and snow fences --------------------------------------------------------------------
  const wallLines: [number, number][][] = [
    T([[116, -5.6], [138, -6.3], [160, -5.6], [184, -4.6], [210, -3.9], [238, -3.4], [262, -3.6]]),
    T([[126, 6.4], [150, 7.2], [170, 8.6]]),
    (() => {
      // the fold's gap faces the path, a little toward the tree
      const [px, pz] = obsXZ(182, 0)
      return sheepfoldRing(FOLD.xz[0], FOLD.xz[1], FOLD.rad, Math.atan2(px - FOLD.xz[0], pz - FOLD.xz[1]))
    })(),
    T([[440, 10.5], [462, 8.8], [484, 7.6], [500, 5.4], [514, 4.8]]),
    T([[536, -3.5], [520, -1.8], [500, -0.6]]),
  ]
  // snow fences on the windward (north-west) shoulder of five knolls; a knoll near the 10 o'clock border gets its
  // fence on the inner shoulder instead, so the run stays inside the wedge
  const fenceLines: [number, number][][] = []
  for (const ki of [6, 7, 8, 9, 5]) {
    const k = KNOLLS[ki]
    const L = 10 + k.rad * 0.6
    const line = (oz: number): [number, number][] => {
      const cx = k.x - 0.62 * (k.rad + 8), cz = k.z + oz * (k.rad + 8)
      return [[cx + oz * L, cz + 0.62 * L], [cx - oz * L, cz - 0.62 * L]]
    }
    const a = line(-0.77)
    fenceLines.push(a.some(([x, z]) => Math.abs(offOf(x, z)) > 13.6) ? line(0.77) : a)
  }
  /**
   * Wall/fence runs along polylines; line `exempt` (the sheepfold) only keeps off the spoke path. Each straight,
   * unbroken run gets boxes fitted inside its sections (`fit`: the top over each section's base in section heights,
   * the half depth and its offset toward the front, and how far the drawn tops along a box may stand over its top),
   * each box topped at the lowest section top along it, or higher where it has to be to block: a player's capsule
   * climbs an edge up to CLIMB (0.9 m) over the ground it stands on (its 0.7 m step, the controller's 0.05 m gap and
   * the lower rim of its round foot, which the 52° slope limit lets it ride up), so where the drawn section stands
   * 0.8 m or more over the ground at a face (just past the stones, where a player touching them stands: on a
   * cross-slope it is higher than the base on the uphill side), the box stands CLIMB + 0.05 over that ground, up to
   * OVER (0.2 m) over the lowest stones or slats along it. A box ends where the drawn tops along it stand more than
   * `fit.fill` over its top (so it fills 75% or more of every section's height), where the ground varies by more than
   * 0.4 m, where it would stand under 0.8 m (MIN_H, the player's step, plus 0.1) over a section's base, or where
   * blocking would lift it more than OVER over the stones; a steep section is cut into pieces short enough for all that.
   */
  const MIN_H = 0.7, CLIMB = 0.9, OVER = 0.2
  const runs = (lines: [number, number][][], step: number, seed: number, fit: { top: number; hz: number; dz: number; fill: number }, exempt = -1) => {
    const out: Item[] = []
    lines.forEach((line, li) => {
      // the run's pieces: centre, half length, lowest and highest base, lowest and highest drawn top, and the least
      // the box's top may be (the step height over the higher ground at a face the section blocks, else -Infinity)
      let run: { x: number; z: number; h: number; lo: number; hi: number; top: number; tmax: number; need: number }[] = []
      let ux = 1, uz = 0
      const flush = () => {
        for (let a = 0; a < run.length; ) {
          let { lo, hi, top, tmax, need } = run[a], b = a
          while (b + 1 < run.length) {
            const n = run[b + 1]
            const lo2 = Math.min(lo, n.lo), hi2 = Math.max(hi, n.hi), top2 = Math.min(top, n.top), tmax2 = Math.max(tmax, n.tmax), need2 = Math.max(need, n.need)
            if (tmax2 - Math.max(top2, need2) > fit.fill || hi2 - lo2 > 0.4 || top2 - hi2 < MIN_H + 0.1 || need2 > top2 + OVER) break
            lo = lo2
            hi = hi2
            top = top2
            tmax = tmax2
            need = need2
            b++
          }
          // the run's own ends stop 0.1 m inside the end stones; the boxes along a run meet
          const e0 = run[a].h - (a === 0 ? 0.1 : 0), e1 = run[b].h - (b === run.length - 1 ? 0.1 : 0)
          const x0 = run[a].x - ux * e0, z0 = run[a].z - uz * e0, x1 = run[b].x + ux * e1, z1 = run[b].z + uz * e1
          const y0 = lo - 0.05, y1 = Math.min(Math.max(top, need), top + OVER)
          colliders.push({ kind: 'box', x: (x0 + x1) / 2 - uz * fit.dz, y: (y0 + y1) / 2, z: (z0 + z1) / 2 + ux * fit.dz, hx: Math.hypot(x1 - x0, z1 - z0) / 2, hy: (y1 - y0) / 2, hz: fit.hz, ry: Math.atan2(-uz, ux) })
          a = b + 1
        }
        run = []
      }
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i], [bx, bz] = line[i + 1]
        const seg = Math.hypot(bx - ax, bz - az)
        const n = Math.max(1, Math.round(seg / step))
        const ry = Math.atan2(-(bz - az), bx - ax)
        const len = seg / n
        ux = Math.cos(ry)
        uz = -Math.sin(ry)
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n
          const x = ax + (bx - ax) * t, z = az + (bz - az) * t
          if (li !== exempt ? !free(x, z, 1.2, 2.2) : pathMask(x, z) > 0.05) {
            flush()
            continue
          }
          const g0 = groundHeight(x - Math.cos(ry) * step * 0.5, z + Math.sin(ry) * step * 0.5)
          const g1 = groundHeight(x + Math.cos(ry) * step * 0.5, z - Math.sin(ry) * step * 0.5)
          const roll = Math.atan2(g1 - g0, step)
          const o = orient(ry, 0, roll)
          const sy = 0.92 + ((k * 7 + li * 3 + seed) % 5) * 0.03
          out.push({ x, y: (g0 + g1) / 2 - 0.1, z, sx: len / 3, sy, sz: 1, ...o })
          // the drawn section, rolled to the slope: its base line through its middle and its top that much higher
          // (the stones' height over the base, measured upright, grows as the section tilts)
          const slope = (g1 - g0) / step, rise = fit.top * sy * Math.hypot(1, slope)
          const base = (X: number) => (g0 + g1) / 2 - 0.1 + X * slope
          const m = Math.max(1, Math.ceil(Math.abs(slope * len) / Math.min(fit.fill / 3, rise - MIN_H - 0.1)))
          for (let p = 0; p < m; p++) {
            const b0 = base(len * (p / m - 0.5)), b1 = base(len * ((p + 1) / m - 0.5))
            const c = ((p + 0.5) / m - 0.5) * len, h = len / m / 2
            const px = x + ux * c, pz = z + uz * c
            // the ground at the faces, where a player stands against the stones or slats: wherever the drawn top
            // stands a wall's height over it, the box must stand out of the player's climb
            let need = -Infinity
            for (const e of [-h, 0, h])
              for (const side of [-1, 1]) {
                const face = groundHeight(px + ux * e - uz * side * (fit.hz + 0.4), pz + uz * e + ux * side * (fit.hz + 0.4))
                if (base(c + e) + rise - face >= MIN_H + 0.1) need = Math.max(need, face + CLIMB + 0.05)
              }
            run.push({ x: px, z: pz, h, lo: Math.min(b0, b1), hi: Math.max(b0, b1), top: Math.min(b0, b1) + rise, tmax: Math.max(b0, b1) + rise, need })
          }
          keepAdds.push({ x, z, r: 1.6 })
        }
        flush()
      }
    })
    return out
  }
  // walls: the coping stones stand 1.25 m over the base and the courses are 0.52–0.72 m deep, boxes to within 0.3 m of
  // the coping (0.2 m takes 13 more boxes and blocks no more of the faces); snow fences: slats to 1.3 m, 0.16 m from the
  // posts' backs to the slats' fronts, boxes to within 0.25 m
  const walls = runs(wallLines, 3, 1, { top: 1.25, hz: 0.25, dz: 0, fill: 0.3 }, 2)
  const fences = runs(fenceLines, 3, 5, { top: 1.25, hz: 0.07, dz: 0.03, fill: 0.25 })

  // ---- trail cairns, path lamps, waymarks ------------------------------------------------------------------
  const cairns: Item[] = []
  const cairnsTall: Item[] = []
  TRAILS.forEach((t, ti) => {
    scatterAlong(t, 17, 0, 0, 40 + ti).forEach((p, i) => {
      if (i === 0) return
      const side = i % 2 ? 2.5 : -2.5
      // offset sideways from the trail direction
      const j = Math.min(t.length - 2, Math.max(0, nearestSeg(t, p.x, p.z)))
      const dx = t[j + 1][0] - t[j][0], dz = t[j + 1][1] - t[j][1]
      const l = Math.hypot(dx, dz) || 1
      const x = p.x - (dz / l) * side, z = p.z + (dx / l) * side
      if (blocked(x, z, 0) || inKeep(x, z, 0.5)) return
      cairns.push(item(x, z, 0.8 + R() * 0.4, R() * 6, 0.1))
      colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 0.6, z, r: 0.55, hh: 0.6 })
    })
    // a tall waymark cairn at the trail's head: on its outer side (away from the spoke), at the first point along
    // it that is well clear of the spoke path, the observatory's pad and the landmarks
    let headed = false
    for (let j = 0; j < t.length - 1 && !headed; j++) {
      const [ax, az] = t[j], [bx, bz] = t[j + 1]
      const l = Math.hypot(bx - ax, bz - az) || 1
      for (let d = 0; d < l && !headed; d += 1.5) {
        const px = ax + ((bx - ax) * d) / l, pz = az + ((bz - az) * d) / l
        const cand = [2.8, -2.8].map((side) => [px - ((bz - az) / l) * side, pz + ((bx - ax) / l) * side] as [number, number])
        cand.sort((p, q) => Math.abs(latOf(q[0], q[1])) - Math.abs(latOf(p[0], p[1])))
        for (const [wx, wz] of cand) {
          if (blocked(wx, wz, 1) || pathMask(wx, wz) > 0.02 || inKeep(wx, wz, 0.8) || !free(wx, wz, 0.8, 1.2)) continue
          if (Math.hypot(wx, wz) < 330 && Math.abs(latOf(wx, wz)) < 5) continue
          cairnsTall.push(item(wx, wz, 1, R() * 6, 0.1))
          colliders.push({ kind: 'cyl', x: wx, y: groundHeight(wx, wz) + 1, z: wz, r: 0.7, hh: 1 })
          keepAdds.push({ x: wx, z: wz, r: 1.2 })
          headed = true
          break
        }
      }
    }
  })
  for (let r = 133, i = 0; r < 284; r += 26, i++) {
    const p = lat(r, i % 2 ? -4.6 : 4.6)
    cairns.push(item(p.x, p.z, 0.85, R() * 6, 0.1))
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 0.6, z: p.z, r: 0.55, hh: 0.6 })
  }
  // skyline cairns on the backdrop
  for (let i = 0; i < 12; i++) {
    const p = pol(770 + R() * 80, -13 + (i / 11) * 26 + (R() - 0.5) * 2)
    cairnsTall.push({ x: p.x, y: p.y - 0.3, z: p.z, s: 2.0 + R() * 0.8, ry: R() * 6 })
  }
  // cool-blue lamps down the edges of the walk in (they stop short of the observatory's pad, which has its own)
  const lamps: Item[] = []
  for (let r = 124, i = 0; r <= 280; r += 22, i++) {
    const p = lat(r, i % 2 ? 3.7 : -3.7)
    lamps.push(item(p.x, p.z, 1, toTree(p.x, p.z), 0.05))
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 1.7, z: p.z, r: 0.16, hh: 1.7 })
  }
  const signposts: Item[] = []
  const signAt = (x: number, z: number, ry: number) => {
    signposts.push(item(x, z, 1, ry, 0.05))
    colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 1.3, z, r: 0.18, hh: 1.3 })
  }
  { const p = lat(108, -4.4); signAt(p.x, p.z, toTree(p.x, p.z)) }
  { const p = lat(181, 3.9); signAt(p.x, p.z, toTree(p.x, p.z) + 0.6) }
  { const p = lat(226, -3.9); signAt(p.x, p.z, toTree(p.x, p.z) - 0.6) }
  for (const [r, o] of [[320, 9.4], [323, -9.4], [381, 1.6]] as [number, number][]) { const p = pol(r, o); signAt(p.x, p.z, toTree(p.x, p.z)) }

  // ---- furniture: benches, lecterns, sundials, telescopes, dome huts ---------------------------------------
  const benches: Item[] = []
  const benchAt = (x: number, z: number, faceX: number, faceZ: number) => {
    const ry = Math.atan2(faceX - x, faceZ - z)
    benches.push(item(x, z, 1, ry, 0.04))
    colliders.push({ kind: 'box', x, y: groundHeight(x, z) + 0.45, z, hx: 1.0, hy: 0.45, hz: 0.35, ry })
  }
  const tan = (r: number, side: number, look: number) => { const p = lat(r, side), q = lat(r, side + look); return [p.x, p.z, q.x, q.z] as const }
  { const [x, z, fx, fz] = tan(143, 5.8, 10); benchAt(x, z, fx, fz) }
  { const [x, z, fx, fz] = tan(206, -5.6, -10); benchAt(x, z, fx, fz) }
  { const [x, z, fx, fz] = tan(268, 5.6, 10); benchAt(x, z, fx, fz) }
  { const p = pol(422.5, -5.8); benchAt(p.x, p.z, CRATER.x, CRATER.z) }
  { const p = pol(316, 10.5); const q = pol(340, 10.6); benchAt(p.x, p.z, q.x, q.z) }
  { const p = pol(438, 2.6); const q = pol(470, 3.0); benchAt(p.x, p.z, q.x, q.z) }
  { const p = pol(309, -10.0); benchAt(p.x, p.z, CRATER.x, CRATER.z) }
  const lecterns: Item[] = []
  const lecternAt = (x: number, z: number, ry: number) => {
    lecterns.push(item(x, z, 1, ry, 0.05))
    colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 0.6, z, r: 0.35, hh: 0.6 })
  }
  { const p = pol(425, -8.6); lecternAt(p.x, p.z, Math.atan2(p.x - CRATER.x, p.z - CRATER.z)) }
  { const p = pol(306, 10.9); lecternAt(p.x, p.z, toTree(p.x, p.z)) }
  { const p = lat(163, 6.2); lecternAt(p.x, p.z, Math.atan2(p.x - ARMILLARY.x, p.z - ARMILLARY.z)) }
  { const p = pol(389, 8.8); lecternAt(p.x, p.z, Math.atan2(p.x - TOWER.x, p.z - TOWER.z)) }
  { const p = lat(112, -6.6); lecternAt(p.x, p.z, toTree(p.x, p.z) + 0.5) }
  const sundials: Item[] = []
  for (const p of [lat(136, -7.2), lat(281, 6.8), pol(276, 4.6)]) {
    sundials.push(item(p.x, p.z, 1, R() * 6, 0.06))
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 0.65, z: p.z, r: 0.5, hh: 0.65 })
  }
  const telescopes: Item[] = []
  for (const [r, o, aim] of [[419, -9.6, 0.4], [428, -3.4, -0.5], [301, 10.7, 0.9], [271, 12.2, 2.2], [534, 0.9, 3.4], [246, -2.6, -2.0], [203, 7.7, 0.3]] as [number, number, number][]) {
    const p = pol(r, o)
    telescopes.push(item(p.x, p.z, 1, toTree(p.x, p.z) + Math.PI + aim, 0.04))
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 0.75, z: p.z, r: 0.42, hh: 0.75 })
  }
  const domeHuts: Item[] = []
  for (const h of [...HUTS_ROW, { ...pol(441, -13.9) }]) {
    const ry = toTree(h.x, h.z) - 0.35
    domeHuts.push(item(h.x, h.z, 1, ry, 0.15))
    colliders.push({ kind: 'cyl', x: h.x, y: groundHeight(h.x, h.z) + 2.5, z: h.z, r: 2.35, hh: 2.5 })
    keepAdds.push({ x: h.x, z: h.z, r: 3.6 })
  }

  // ---- boulders ---------------------------------------------------------------------------------------------
  const nearKnoll = (x: number, z: number) => {
    let f = 0
    for (const k of KNOLLS) f = Math.max(f, 1 - Math.hypot(x - k.x, z - k.z) / (k.rad * 2.2))
    return Math.max(0, f)
  }
  const bigBoulders: Item[] = []
  for (const s of scatterWedge(HOUR, 501, 34, { r0: 120, r1: 548, spacing: 24, filter: (x, z) => free(x, z, 2.5, 3) && craterDist(x, z) > CRATER.rimR - 4, density: (x, z) => 0.35 + nearKnoll(x, z) })) {
    const sc = 1.3 + s.t * 1.3
    bigBoulders.push({ ...item(s.x, s.z, sc, s.u * 6, 0.3 * sc), sy: sc * 0.85 })
    colliders.push({ kind: 'ball', x: s.x, y: s.y + 0.1 * sc, z: s.z, r: 0.95 * sc })
    keepAdds.push({ x: s.x, z: s.z, r: 1.2 * sc })
  }
  const boulders: Item[] = []
  for (const s of scatterWedge(HOUR, 502, 170, { r0: 106, r1: 560, spacing: 6, filter: (x, z) => free(x, z, 0.6, 1.8), density: (x, z) => 0.25 + 0.75 * nearKnoll(x, z) + (craterDist(x, z) < 80 ? 0.4 : 0) })) {
    boulders.push(item(s.x, s.z, 0.35 + s.t * 0.55, s.u * 6, 0.12))
  }

  // ---- junipers and rowans ----------------------------------------------------------------------------------
  const junipers: [Item[], Item[]] = [[], []]
  const groves: [number, number, number, number][] = [[134, 5.8, 8, 5], [166, -11.6, 10, 7], [208, 7.0, 9, 6], [250, -6.8, 7, 4], [292, 13.2, 7, 4], [356, -6.6, 9, 6], [412, 13.5, 9, 5], [470, -13.8, 9, 5], [505, 5.8, 9, 6], [540, -8.6, 10, 6], [404, -1.8, 7, 4], [150, -2.8, 4, 2], [588, -11, 14, 6], [602, 9, 14, 6], [594, -1, 12, 5]]
  groves.forEach(([r, o, rad, n], gi) => {
    const c = pol(r, o)
    for (const s of scatterDisc(c.x, c.z, rad, 600 + gi, n, { spacing: 3.2, filter: (x, z) => free(x, z, 1.2, 2.2) || Math.hypot(x, z) > 570 })) {
      const kind = (s.t < 0.62 ? 0 : 1) as 0 | 1
      const sc = 0.8 + s.u * 0.5
      junipers[kind].push(item(s.x, s.z, sc, WIND_YAW + (s.t - 0.5) * 0.5, 0.15))
      if (kind === 0 && Math.hypot(s.x, s.z) < 595) colliders.push({ kind: 'cyl', x: s.x, y: s.y + 1.2, z: s.z, r: 0.32 * sc, hh: 1.2 })
      keepAdds.push({ x: s.x, z: s.z, r: 1.4 })
    }
  })
  for (const s of scatterWedge(HOUR, 603, 26, { r0: 115, r1: 556, spacing: 22, filter: (x, z) => free(x, z, 1.5, 2.5) && craterDist(x, z) > CRATER.rimR })) {
    const kind = (s.t < 0.5 ? 0 : 1) as 0 | 1
    const sc = 0.75 + s.u * 0.45
    junipers[kind].push(item(s.x, s.z, sc, WIND_YAW + (s.t - 0.5) * 0.5, 0.15))
    if (kind === 0) colliders.push({ kind: 'cyl', x: s.x, y: s.y + 1.2, z: s.z, r: 0.32 * sc, hh: 1.2 })
    keepAdds.push({ x: s.x, z: s.z, r: 1.4 })
  }
  const rowans: Item[] = []
  for (const s of scatterWedge(HOUR, 604, 24, { r0: 120, r1: 552, spacing: 26, filter: (x, z) => free(x, z, 1.5, 2.5) && craterDist(x, z) > CRATER.outR, density: (x, z) => 0.3 + nearKnoll(x, z) })) {
    const sc = 0.85 + s.t * 0.35
    rowans.push(item(s.x, s.z, sc, s.u * 6, 0.12))
    colliders.push({ kind: 'cyl', x: s.x, y: s.y + 1.4, z: s.z, r: 0.2, hh: 1.4 })
    keepAdds.push({ x: s.x, z: s.z, r: 1.2 })
  }

  // ---- star crystals: the crater's slopes and rays, the fall line, the meteorite ------------------------------
  const crystals: [Item[], Item[]] = [[], []]
  const addCrystal = (x: number, z: number, sc: number, v: 0 | 1, collide: boolean) => {
    crystals[v].push({ x, y: groundHeight(x, z) - 0.15 * sc, z, s: sc, ry: R() * 6, rx: (R() - 0.5) * 0.25, rz: (R() - 0.5) * 0.25 })
    if (collide) colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 0.6 * sc, z, r: 0.55 * sc, hh: 0.6 * sc })
  }
  for (let i = 0; i < 30; i++) {
    const a = R() * Math.PI * 2, d = 10 + R() * 18
    const sc = 0.6 + R() * 0.8
    addCrystal(CRATER.x + Math.cos(a) * d, CRATER.z + Math.sin(a) * d, sc, (i % 2) as 0 | 1, sc > 1.0)
  }
  for (let i = 0, made = 0; i < 400 && made < 26; i++) {
    const a = R() * Math.PI * 2, d = 34 + R() * 52
    const x = CRATER.x + Math.sin(a) * d, z = CRATER.z + Math.cos(a) * d
    if (R() > craterRay(x, z) + 0.06) continue
    if (!free(x, z, 0.5, 1.5) || offOf(x, z) < -14) continue
    addCrystal(x, z, 0.4 + R() * 0.5, (made % 2) as 0 | 1, false)
    made++
  }
  // the fall line: shards strewn from the crater in toward the observatory
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const p = pol(422 - t * 30, -2 + t * 6.5)
    const x = p.x + (R() - 0.5) * 4, z = p.z + (R() - 0.5) * 4
    if (free(x, z, 0.4, 1.4)) addCrystal(x, z, 0.65 - t * 0.3, (i % 2) as 0 | 1, false)
  }
  // pink sugar crystals toward Sugarplum Hollow
  const sugar: Item[] = []
  for (const s of scatterWedge(HOUR, 605, 34, { r0: 120, r1: 556, edge: 1, spacing: 7, filter: (x, z, _r, off) => off > 9.5 * D && free(x, z, 0.6, 1.6), density: (_x, _z, _r, off) => Math.min(1, (off / D - 9.5) / 4) })) {
    sugar.push(item(s.x, s.z, 0.6 + s.t * 0.7, s.u * 6, 0.08))
  }

  // ---- heather, dune grass, cotton grass ----------------------------------------------------------------------
  // heather grows in drifts: clumps of bushes packed together, the most and the biggest where the ground shows
  // the most heather, with odd single bushes out on the snow between; pinker toward 10, straw toward 8
  const heather: [Item[], Item[]] = [[], []]
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
  const addHeather = (x: number, z: number, sc: number, v: 0 | 1) => {
    const o = offOf(x, z)
    const pink = clamp01((o - 9) / 5), straw = clamp01((-o - 9.5) / 5)
    const color = pink > 0 ? mix('#ffffff', '#ffc4e6', pink) : straw > 0 ? mix('#ffffff', '#e8d8b0', straw) : undefined
    heather[v].push({ ...item(x, z, sc, R() * 40, 0.05), ...(color ? { color } : {}) })
  }
  const heathOk = (x: number, z: number, poi = 66) => free(x, z, 0.3, 1.3, poi) && craterDist(x, z) > CRATER.rimR + 2
  const drift = (cx: number, cz: number, n: number, rad: number, poi = 66) => {
    const placed: [number, number][] = []
    for (let k = 0; k < n * 4 && placed.length < n; k++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
      if (placed.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 1.15)) continue
      if (!heathOk(x, z, poi)) continue
      placed.push([x, z])
      const edge = d / rad
      addHeather(x, z, (1 - 0.38 * edge) * (0.78 + R() * 0.42), edge < 0.5 && R() < 0.5 ? 1 : 0)
    }
  }
  for (const c of scatterWedge(HOUR, 610, 270, { r0: 105, r1: 566, edge: 0.97, spacing: 8.5, tries: 12, filter: (x, z) => heathOk(x, z), density: (x, z) => 0.1 + 0.9 * heathAt(x, z) })) {
    const h = heathAt(c.x, c.z)
    drift(c.x, c.z, 3 + Math.floor(h * 7 + c.t * 2.5), 2.0 + h * 2.4)
  }
  for (const c of scatterWedge(HOUR, 615, 60, { r0: 100, r1: 165, edge: 0.97, spacing: 7, tries: 14, filter: (x, z) => heathOk(x, z), density: (x, z) => 0.25 + 0.75 * heathAt(x, z) })) {
    drift(c.x, c.z, 4 + Math.floor(c.t * 5), 2.2 + c.u * 1.8)
  }
  for (const s of scatterWedge(HOUR, 614, 200, { r0: 105, r1: 566, edge: 0.97, spacing: 6, filter: (x, z) => heathOk(x, z), density: (x, z) => 0.55 - 0.45 * heathAt(x, z) })) {
    addHeather(s.x, s.z, 0.55 + s.u * 0.4, 0)
  }
  // drifts in the ring round the observatory pad (47–72 m out), which scatterWedge leaves alone
  for (const c of scatterDisc(POI_SITE.x, POI_SITE.z, 70, 612, 72, { spacing: 5.5, ignoreBlocked: true, filter: (x, z) => heathOk(x, z, 48) && Math.hypot(x - POI_SITE.x, z - POI_SITE.z) > 48 })) {
    drift(c.x, c.z, 4 + Math.floor(c.t * 6), 2.4 + c.u * 1.6, 46.5)
  }
  for (const s of scatterDisc(POI_SITE.x, POI_SITE.z, 72, 613, 30, { spacing: 7, ignoreBlocked: true, filter: (x, z) => free(x, z, 0.6, 1.8, 48) && Math.hypot(x - POI_SITE.x, z - POI_SITE.z) > 48 })) {
    boulders.push(item(s.x, s.z, 0.35 + s.t * 0.5, s.u * 6, 0.12))
  }
  // junipers and boulders framing the observatory pad (POI frame: +Z toward the tree)
  const frame: [number, number, number][] = [[-34, 54, 3], [-42, 40, 2], [-50, 22, 3], [-55, -6, 2], [-30, -58, 3], [36, 52, 2], [45, 38, 3], [52, 18, 2], [56, -10, 3], [26, -60, 2], [-8, -64, 2], [-21, 60, 2]]
  frame.forEach(([lx, lz, n], fi) => {
    const [cx, cz] = poiXZ(lx, lz)
    for (const s of scatterDisc(cx, cz, 4.5, 640 + fi * 7, n, { spacing: 3, ignoreBlocked: true, filter: (x, z) => free(x, z, 1.2, 2.2, 47.5) })) {
      const kind = (s.t < 0.55 ? 0 : 1) as 0 | 1
      const sc = 0.85 + s.u * 0.45
      junipers[kind].push(item(s.x, s.z, sc, WIND_YAW + (s.t - 0.5) * 0.5, 0.15))
      if (kind === 0) colliders.push({ kind: 'cyl', x: s.x, y: s.y + 1.2, z: s.z, r: 0.32 * sc, hh: 1.2 })
      keepAdds.push({ x: s.x, z: s.z, r: 1.4 })
    }
  })

  // the observatory's front approach, outside its arch: a bench and a lectern by the walk, junipers, rowans and
  // boulders framing the view in, a waymark cairn, heather drifts
  {
    const at = (lx: number, lz: number) => poiXZ(lx, lz)
    { const [x, z] = at(-5.4, 50.5); benchAt(x, z, POI_SITE.x, POI_SITE.z) }
    { const [x, z] = at(-5.8, 54.6); lecternAt(x, z, Math.atan2(x - POI_SITE.x, z - POI_SITE.z) + Math.PI) }
    for (const [lx, lz, kind, sc] of [[-14, 53, 0, 1.15], [-17.5, 49.5, 1, 1.0], [-11, 57.5, 1, 0.9], [-24, 50, 0, 1.0], [22, 47.5, 1, 1.0]] as [number, number, 0 | 1, number][]) {
      const [x, z] = at(lx, lz)
      junipers[kind].push(item(x, z, sc, WIND_YAW, 0.15))
      if (kind === 0) colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 1.2, z, r: 0.32 * sc, hh: 1.2 })
      keepAdds.push({ x, z, r: 1.6 })
    }
    for (const [lx, lz] of [[19, 52], [-27, 57]] as [number, number][]) {
      const [x, z] = at(lx, lz)
      rowans.push(item(x, z, 1.05, lx, 0.12))
      colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 1.4, z, r: 0.2, hh: 1.4 })
      keepAdds.push({ x, z, r: 1.3 })
    }
    for (const [lx, lz, sc] of [[9, 49.5, 1.5], [10.8, 51.2, 0.6], [-9.5, 61, 1.2], [26, 58, 1.3]] as [number, number, number][]) {
      const [x, z] = at(lx, lz)
      if (sc > 1) {
        bigBoulders.push({ ...item(x, z, sc, lx, 0.3 * sc), sy: sc * 0.85 })
        colliders.push({ kind: 'ball', x, y: groundHeight(x, z) + 0.1 * sc, z, r: 0.95 * sc })
      } else boulders.push(item(x, z, sc, lz, 0.1))
      keepAdds.push({ x, z, r: 1.3 * sc })
    }
    { const [x, z] = at(5.2, 47.2); cairnsTall.push(item(x, z, 1, 0.4, 0.1)); colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 1, z, r: 0.7, hh: 1 }); keepAdds.push({ x, z, r: 1.2 }) }
    for (const [lx, lz, n, rad] of [[-8.5, 47.5, 6, 2.6], [7, 56, 7, 2.8], [-4.5, 63, 6, 2.4], [15.5, 47, 5, 2.2], [-20, 54.5, 6, 2.6], [3.5, 66, 5, 2.4]] as [number, number, number, number][]) {
      const [x, z] = at(lx, lz)
      drift(x, z, n, rad, 46.5)
    }
  }

  // ---- bleached moor grass, dead bracken, wind-killed snags, a stone row ------------------------------------
  // tussocks in clumps wherever the ground shows tawny grass, a scatter of them on the open snow
  const grass: [Item[], Item[]] = [[], []]
  const grassOk = (x: number, z: number) => free(x, z, 0.2, 1.1, 46.5) && craterDist(x, z) > CRATER.rimR - 3
  const G2 = rng(621)
  for (const c of scatterWedge(HOUR, 620, 820, { r0: 104, r1: 570, edge: 0.98, spacing: 5, tries: 10, filter: (x, z) => G2() < 0.12 + 0.88 * grassMask(x, z) && grassOk(x, z) })) {
    const g = grassMask(c.x, c.z)
    const n = 2 + Math.floor(g * 5 + c.t * 2)
    for (let k = 0, placed = 0; k < n * 3 && placed < n; k++) {
      const a = G2() * Math.PI * 2, d = 0.5 + Math.sqrt(G2()) * (1.2 + g * 1.6)
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d
      if (!grassOk(x, z)) continue
      grass[(placed % 2) as 0 | 1].push(item(x, z, 0.75 + G2() * 0.6, G2() * 40, 0.04))
      placed++
    }
  }
  // bracken patches on the knolls' flanks and along the walls
  const bracken: Item[] = []
  const B2 = rng(623)
  for (const c of scatterWedge(HOUR, 622, 70, { r0: 112, r1: 566, edge: 0.96, spacing: 13, filter: (x, z) => B2() < 0.15 + 1.2 * nearKnoll(x, z) && free(x, z, 0.5, 1.4) && craterDist(x, z) > CRATER.outR })) {
    const n = 3 + Math.floor(c.t * 6)
    for (let k = 0, placed = 0; k < n * 3 && placed < n; k++) {
      const a = B2() * Math.PI * 2, d = Math.sqrt(B2()) * 3.6
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d
      if (!free(x, z, 0.4, 1.3)) continue
      bracken.push(item(x, z, 0.8 + B2() * 0.5, B2() * 6, 0.06))
      placed++
    }
  }
  // dead trees, bleached by the wind, by the pools and on the knolls
  const snags: Item[] = []
  for (const s of scatterWedge(HOUR, 624, 26, { r0: 120, r1: 556, spacing: 28, filter: (x, z) => free(x, z, 1.2, 2.2) && craterDist(x, z) > CRATER.outR && Math.hypot(x - YARD[0], z - YARD[1]) > 16, density: (x, z) => 0.25 + nearKnoll(x, z) })) {
    const sc = 0.85 + s.t * 0.45
    snags.push(item(s.x, s.z, sc, WIND_YAW + (s.u - 0.5) * 0.6, 0.15))
    colliders.push({ kind: 'cyl', x: s.x, y: s.y + 1.6 * sc, z: s.z, r: 0.2 * sc, hh: 1.6 * sc })
    keepAdds.push({ x: s.x, z: s.z, r: 1.2 })
  }
  // a stone row out on the far moor, running toward the observatory from a tall end stone
  const stones: Item[] = []
  {
    const a = obsXZ(548, -0.6), b = obsXZ(462, -2.2)
    const n = 18
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const x = a[0] + (b[0] - a[0]) * t + (R() - 0.5) * 0.5, z = a[1] + (b[1] - a[1]) * t + (R() - 0.5) * 0.5
      if (!free(x, z, 0.4, 1.4)) continue
      const sc = i === 0 ? 1.9 : 0.8 + R() * 0.45
      const sy = sc * (i === 0 ? 1.3 : 1)
      stones.push({ ...item(x, z, sc, toTree(x, z) + (R() - 0.5) * 0.3, 0.12), sy })
      // the slab stands 1.4 m tall at scale 1, sunk 0.12 m
      const top = 1.4 * sy - 0.12
      colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + top / 2, z, r: 0.3 * sc, hh: top / 2 })
      keepAdds.push({ x, z, r: 0.9 })
    }
  }

  const dune: Item[] = []
  for (const s of scatterWedge(HOUR, 611, 80, { r0: 110, r1: 560, edge: 1, spacing: 3.5, filter: (x, z, _r, off) => off < -9.5 * D && free(x, z, 0.3, 1.3), density: (_x, _z, _r, off) => Math.min(1, (-off / D - 9.5) / 4) })) {
    dune.push(item(s.x, s.z, 0.8 + s.t * 0.6, s.u * 6, 0.05))
  }
  const cotton: Item[] = []
  POOLS.forEach((p, pi) => {
    const rr = rng(700 + pi)
    for (let i = 0; i < 18; i++) {
      const a = rr() * Math.PI * 2, d = p.rad + 0.6 + rr() * 3.5
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d
      if (!blocked(x, z, 0) && trailDist(x, z) > 1.3 && inWedge(x, z)) cotton.push(item(x, z, 0.8 + rr() * 0.5, rr() * 6, 0.03))
    }
  })

  // ---- coverage fill: every open 15 m cell of the wedge gets something ----------------------------------------
  const all: Item[][] = [heather[0], heather[1], boulders, bigBoulders, cairns, walls, junipers[0], junipers[1], rowans, crystals[0], crystals[1], sugar, dune, cotton, lamps, benches, lecterns, sundials, telescopes, signposts, fences, grass[0], grass[1], bracken, snags, stones]
  const a0 = sectorAngle(HOUR)
  const dx = Math.sin(a0), dz = -Math.cos(a0), px = Math.cos(a0), pz = Math.sin(a0)
  const CELL = 15
  const occ = new Map<string, number>()
  const cellKey = (x: number, z: number) => `${Math.floor((x * dx + z * dz - SECTOR_INNER) / CELL)},${Math.floor((x * px + z * pz + 150) / CELL)}`
  for (const list of all) for (const it of list) occ.set(cellKey(it.x, it.z), (occ.get(cellKey(it.x, it.z)) ?? 0) + 1)
  for (const t of tors) occ.set(cellKey(t.x, t.z), 9)
  const rows = Math.ceil((SECTOR_OUTER - SECTOR_INNER) / CELL)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 20; col++) {
      const u = SECTOR_INNER + (row + 0.5) * CELL, v = -150 + (col + 0.5) * CELL
      if (Math.abs(Math.atan2(v, u)) >= 15 * D) continue
      const cx = u * dx + v * px, cz = u * dz + v * pz
      if (Math.hypot(cx, cz) > SECTOR_OUTER) continue
      if ((occ.get(`${row},${col}`) ?? 0) >= 3) continue
      // try a few random spots in the cell
      let added = 0
      for (let k = 0; k < 14 && added < 3; k++) {
        // (on the wedge's edge, only try the part of the cell inside it)
        const uu = u + (R() - 0.5) * CELL * 0.9
        const lim = uu * Math.tan(14.5 * D - 1.6 / uu)
        const lo = Math.max(v - CELL * 0.45, -lim), hi = Math.min(v + CELL * 0.45, lim)
        const vv = lo + R() * Math.max(0, hi - lo)
        if (hi <= lo) continue
        const x = uu * dx + vv * px, z = uu * dz + vv * pz
        if (!free(x, z, 0.3, 1.2, 47) || craterDist(x, z) < CRATER.floorR + 2) continue
        if (added === 1) boulders.push(item(x, z, 0.35 + R() * 0.4, R() * 6, 0.1))
        else heather[added === 0 ? 0 : 1].push(item(x, z, 0.7 + R() * 0.5, R() * 40, 0.05))
        added++
      }
    }
  }

  // ---- critters ------------------------------------------------------------------------------------------------
  const hareHomes = ([[148, 12.0], [214, 3.2], [285, -9.0], [362, 8.8], [418, -2.0], [480, 6.6], [530, -5.5], [176, -9.5]] as [number, number][]).map(([r, o]) => pol(r, o))
  const grouse: Placed[] = []
  for (const [r, o] of [[192, -8.6], [246, 11.2], [470, 10.2], [352, -13.2], [128, -9.8]] as [number, number][]) {
    const c = pol(r, o)
    for (let i = 0; i < 3; i++) {
      const a = R() * Math.PI * 2, d = 1.5 + R() * 3
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d
      if (!free(x, z, 0, 1)) continue
      grouse.push({ x, y: groundHeight(x, z), z, s: 0.9 + R() * 0.3, ry: R() * 6 })
    }
  }
  // blackface sheep in and around the fold
  const sheep: Placed[] = []
  const flock: [number, number, number][] = [[-2.2, 1.0, 0.6], [1.8, -1.6, 2.4], [0.6, 2.4, -1.2], [-9.5, 3.5, 1.9], [-8.0, -4.0, -0.4], [9.0, 6.5, 3.6], [-3.5, 10.5, 2.8]]
  for (let i = 0; i < flock.length; i++) {
    const [lx, lz, ry] = flock[i]
    const x = FOLD.xz[0] + lx, z = FOLD.xz[1] + lz
    if (pathMask(x, z) > 0.05) continue
    sheep.push({ x, y: groundHeight(x, z), z, s: 0.92 + (i % 3) * 0.06, ry })
    colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 0.5, z, r: 0.45, hh: 0.5 })
  }
  const yard = equipmentYard(YARD[0], YARD[1], YARD_YAW)
  colliders.push(...yard.col)
  // the boulders from scale 0.8 up stand about 0.8 m over the snow, and some smaller ones do over the snow on their
  // downhill side (the lowest ground at the rock's edge): a ball inside each rock
  for (const b of boulders) {
    const s = b.s ?? 1
    if (Math.hypot(b.x, b.z) >= 594 || railBlocked(b.x, b.z, 0.9 * s)) continue
    let low = Infinity
    for (let k = 0; k < 8; k++) low = Math.min(low, groundHeight(b.x + s * Math.cos((k * Math.PI) / 4), b.z + s * Math.sin((k * Math.PI) / 4)))
    if (s >= 0.8 || b.y + 1.09 * s - low >= 0.8) colliders.push({ kind: 'ball', x: b.x, y: b.y + 0.1 * s, z: b.z, r: 0.9 * s })
  }

  const owlTors = playTors.filter((t) => t.kind !== 1 && Math.hypot(t.x, t.z) < 560).slice(0, 6)

  // ---- the railway (train.md §4.8) ---------------------------------------------------------------------------------
  // The ring line crosses the walk at r 280, and Starwatch Hill halt stands clockwise of it on the observatory's side
  // (θ 270.90–278.10). Everything above is laid out as it stood before the line came, so that nothing else moves. Here
  // the props the line ran through that make a place (the furniture and the tall cairn by the crossing, the lamp post
  // at r 278, the sundials, the big boulders and the small outcrop at θ 283) move inward, straight toward the tree,
  // to the first spot clear of the corridor, and what stood where they land goes; then whatever else stands within 6 m
  // of the line or in the halt's reserve goes, with its colliders (every collider this layout gives an item stands on
  // the item's own foot; a tor's are rebuilt). The keep-outs stay where they were, for the same reason.
  {
    // the families' geometry boxes (local x0, x1, z0, z1 at scale 1, from props.ts)
    const BOX: Record<string, LocalBox> = {
      benches: [-0.95, 0.95, -0.61, 0.28], boulders: [-1.07, 0.91, -0.97, 1.2], bigBoulders: [-1.04, 1.04, -1.03, 1.03], bracken: [-0.8, 0.64, -0.65, 0.76],
      cairns: [-0.77, 0.73, -0.73, 0.63], cairnsTall: [-0.9, 0.86, -0.8, 0.75], cotton: [-0.17, 0.3, -0.32, 0.18], crystals0: [-0.73, 0.84, -0.97, 0.71],
      crystals1: [-0.75, 0.84, -0.7, 1.01], domeHuts: [-2.4, 2.4, -2.4, 2.85], dune: [-0.25, 0.15, -0.22, 0.19], heather: [-0.35, 0.34, -0.39, 0.39],
      heatherWide: [-0.7, 0.63, -0.58, 0.52], junipers: [-1.07, 2.91, -1.21, 1.48], junipersLow: [-1.41, 2.46, -1.32, 1.11], lamps: [-0.2, 0.2, -0.2, 0.2],
      lecterns: [-0.39, 0.39, -0.24, 0.26], grass: [-0.43, 0.45, -0.4, 0.42], grassB: [-0.35, 0.35, -0.35, 0.37], rowans: [-1.5, 1.36, -1.61, 1.63],
      signposts: [-0.72, 1.08, -0.99, 0.96], snags: [-0.44, 1.31, -0.85, 0.62], fences: [-1.5, 1.5, -0.05, 0.11], stones: [-0.43, 0.36, -0.28, 0.25],
      sugar: [-0.47, 0.47, -0.59, 0.45], sundials: [-0.55, 0.55, -0.55, 0.55], telescopes: [-0.49, 0.51, -0.58, 0.61], walls: [-1.51, 1.52, -0.38, 0.37],
    }
    const TOR_BOXES: LocalBox[] = [[-5.12, 5.39, -3.79, 4.59], [-6.06, 6.65, -6.2, 6.6], [-3.75, 5.18, -3.58, 3.29]]
    const lists: [Item[], LocalBox][] = [
      [heather[0], BOX.heather], [heather[1], BOX.heatherWide], [boulders, BOX.boulders], [bigBoulders, BOX.bigBoulders], [cairns, BOX.cairns],
      [cairnsTall, BOX.cairnsTall], [walls, BOX.walls], [fences, BOX.fences], [junipers[0], BOX.junipers], [junipers[1], BOX.junipersLow],
      [rowans, BOX.rowans], [crystals[0], BOX.crystals0], [crystals[1], BOX.crystals1], [sugar, BOX.sugar], [dune, BOX.dune], [cotton, BOX.cotton],
      [lamps, BOX.lamps], [signposts, BOX.signposts], [benches, BOX.benches], [lecterns, BOX.lecterns], [sundials, BOX.sundials],
      [telescopes, BOX.telescopes], [domeHuts, BOX.domeHuts], [grass[0], BOX.grass], [grass[1], BOX.grassB], [bracken, BOX.bracken],
      [snags, BOX.snags], [stones, BOX.stones],
    ]
    const reach = (it: Item, b: LocalBox) => Math.max(-b[0], b[1], -b[2], b[3]) * Math.max(it.s ?? 1, it.sx ?? 0, it.sz ?? 0)
    const footAt = (x: number, z: number) => colliders.filter((c) => c.x === x && c.z === z)
    const gone = new Set<object>()
    const goneCols = new Set<Shape>()
    // (1) the moves, inward in 0.5 m steps (at most 24 m), keeping each item's sink; its colliders go with it
    const moved: { x: number; z: number; r: number; it: object }[] = []
    const slide = (it: { x: number; z: number }, clear: (x: number, z: number) => boolean) => {
      const r0 = Math.hypot(it.x, it.z), ux = it.x / r0, uz = it.z / r0
      for (let k = 1; k <= 48; k++) {
        const x = it.x - ux * k * 0.5, z = it.z - uz * k * 0.5
        if (clear(x, z)) return [x, z] as const
      }
      return null
    }
    type Face = ((x: number, z: number) => number) | undefined
    const rot = (it: Item, face: Face, x: number, z: number) => (face ? face(x, z) : (it.ry ?? 0))
    const place = (it: Item, b: LocalBox, face: Face, x: number, z: number) => {
      const dy = groundHeight(x, z) - groundHeight(it.x, it.z), ry = rot(it, face, x, z)
      for (const c of footAt(it.x, it.z)) {
        c.x = x
        c.z = z
        c.y += dy
        if (c.kind === 'box') c.ry = (c.ry ?? 0) + ry - (it.ry ?? 0)
      }
      Object.assign(it, { x, y: it.y + dy, z, ry })
      moved.push({ x, z, r: reach(it, b), it })
    }
    const towardPoi = (x: number, z: number) => Math.atan2(POI_SITE.x - x, POI_SITE.z - z)
    const awayPoi = (x: number, z: number) => towardPoi(x, z) + Math.PI
    const movers: [Item[], LocalBox, Face][] = [
      [benches, BOX.benches, towardPoi], [lecterns, BOX.lecterns, awayPoi], [cairnsTall, BOX.cairnsTall, undefined],
      [lamps, BOX.lamps, undefined], [sundials, BOX.sundials, undefined], [bigBoulders, BOX.bigBoulders, undefined],
    ]
    // the crossing's own (the front approach's bench, lectern, waymark cairn and boulder, the walk's last lamp and its
    // sundial) move as one group, all by the same step along the walk, so that they keep their arrangement
    const C = lat(280, 0), cr = Math.hypot(C.x, C.z)
    const group: [Item, LocalBox, Face][] = []
    for (const [list, b, face] of movers) for (const it of list) if (!itemClear(it, b) && Math.hypot(it.x - C.x, it.z - C.z) < 14) group.push([it, b, face])
    for (let k = 1; k <= 48 && group.length; k++) {
      const dx = (-C.x / cr) * k * 0.5, dz = (-C.z / cr) * k * 0.5
      if (!group.every(([it, b, face]) => itemClear({ ...it, x: it.x + dx, z: it.z + dz, ry: rot(it, face, it.x + dx, it.z + dz) }, b))) continue
      for (const [it, b, face] of group) place(it, b, face, it.x + dx, it.z + dz)
      break
    }
    // the others one by one, each clear of what has moved already
    for (const [list, b, face] of movers)
      for (const it of list) {
        if (itemClear(it, b)) continue
        const r = reach(it, b)
        const to = slide(it, (x, z) => itemClear({ ...it, x, z, ry: rot(it, face, x, z) }, b) && moved.every((m) => Math.hypot(x - m.x, z - m.z) >= m.r + r + 0.3))
        if (to) place(it, b, face, to[0], to[1])
      }
    for (const t of playTors) {
      const b = TOR_BOXES[t.kind]
      if (itemClear(t, b)) continue
      const to = slide(t, (x, z) => itemClear({ ...t, x, z }, b))
      if (!to) continue
      const old: Shape[] = []
      torShapes(t, old)
      for (const c of colliders) if (old.some((o) => o.x === c.x && o.z === c.z && o.y === c.y)) goneCols.add(c)
      const dy = groundHeight(to[0], to[1]) - groundHeight(t.x, t.z)
      Object.assign(t, { x: to[0], y: t.y + dy, z: to[1] })
      torShapes(t, colliders)
      moved.push({ x: t.x, z: t.z, r: Math.max(-b[0], b[1], -b[2], b[3]) * t.s, it: t })
    }
    // what stood where they landed
    const isMoved = new Set(moved.map((m) => m.it))
    for (const [list, b] of lists)
      for (const it of list) if (!isMoved.has(it) && moved.some((m) => Math.hypot(it.x - m.x, it.z - m.z) < m.r + reach(it, b))) gone.add(it)
    // (2) the rest of the corridor
    for (const [list, b] of lists) for (const it of list) if (!gone.has(it) && !itemClear(it, b)) gone.add(it)
    for (const [list] of lists) for (const it of list) if (gone.has(it)) for (const c of footAt(it.x, it.z)) goneCols.add(c)
    for (const [list] of lists) {
      const kept = list.filter((it) => !gone.has(it))
      list.splice(0, list.length, ...kept)
    }
    // (a collider goes with its item: the landmarks' own stay with them)
    const solid = colliders.filter((c) => !goneCols.has(c))
    colliders.splice(0, colliders.length, ...solid)
    // the hares run rings round their homes (radius 3.5 + (i % 3) × 1.6 m, ObservatorySector): the home by the
    // crossing at r 285 moves inward until its ring keeps clear too
    hareHomes.forEach((h, i) => {
      const rad = 3.5 + (i % 3) * 1.6 + 0.4
      if (railClear(h.x, h.z, rad)) return
      const to = slide(h, (x, z) => railClear(x, z, rad))
      if (to) Object.assign(h, { x: to[0], y: groundHeight(to[0], to[1]), z: to[1] })
    })
  }

  return {
    colliders,
    tors,
    crags,
    owlTors,
    walls,
    fences,
    cairns,
    cairnsTall,
    lamps,
    signposts,
    benches,
    lecterns,
    sundials,
    telescopes,
    domeHuts,
    bigBoulders,
    boulders,
    junipers,
    rowans,
    crystals,
    sugar,
    heather,
    dune,
    cotton,
    hareHomes,
    grouse,
    grass,
    bracken,
    snags,
    stones,
    sheep,
    yard,
  }
}
export type Layout = ReturnType<typeof buildLayout>

function nearestSeg(t: [number, number][], x: number, z: number) {
  let best = 0, bd = Infinity
  for (let i = 0; i < t.length - 1; i++) {
    const d = segDist(x, z, t[i][0], t[i][1], t[i + 1][0], t[i + 1][1])
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best
}

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16)
  const ch = (p: number, s: number) => (p >> s) & 255
  const m = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t)
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`
}

