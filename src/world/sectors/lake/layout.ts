/**
 * Where everything in the lake sector goes (world coordinates, deterministic). Vignettes and landmarks are
 * placed by hand first and leave keep-out circles; then the scattered families (birch groves, willows, reed
 * beds, erratics, drifts, ice marks) fill the open ground around them.
 */
import { ANCHOR, BIG_ERRATICS, CREEK, creekDist, eskerOff, FAR_ERRATICS, ICEFALL, lakeById, lakeDist, lakeNear, lakePoint, lastLake, moraineOff, pineDensity, terminalR } from '../biomes/lake'
import { fbm, noise, smoothstep } from '../biomes/util'
import { groundHeight, rng } from '../../shape'
import { railBlocked } from '../../rail/route'
import { blocked } from '../frame'
import type { Item, Shape } from '../scatter'
import { along, at, cluster, DEG, groundMin, polarOf, scatter, type Spot, type V3 } from './kit'
import { FISH_WINDOW, ICE_CUT, iceY, lakeUV, lakeYaw, OPEN_WATER, RINK } from './ice'
import { C, SHANTY_CHIMNEY } from './props'
import { BUCKET, camps, campStations, SEAT_KEEP, SHANTY_HALF } from './camps'
import { featureOn } from '../../../features/flags'

export type Mark = { x: number; y: number; z: number; ry: number }
/** Marks pressed into the snow: a trampled side trail, a cross-country ski track, or a line of fox prints. */
export type Track = { kind: 'trail' | 'ski' | 'prints'; pts: [number, number][] }
export type Layout = {
  items: Record<string, Item[]>
  colliders: Shape[]
  smoke: V3[]
  /** landmark anchors: world position + yaw */
  marks: Record<string, Mark>
  /** drei Text labels: position, yaw, text, size */
  labels: { pos: V3; ry: number; text: string; size: number; color: string }[]
  tracks: Track[]
}

type Circle = { x: number; z: number; r: number }

/** The otters' slide lanes on Long Lake (lake u/v metres): from → to. */
export const OTTER_LANES: [number, number, number, number][] = [
  [-14, -8.2, -1, -7.4],
  [-3, -9.2, -15, -8.9],
]
/** Lakes the foxes trot around, and how far out from the floor edge their trail runs. */
export const FOX_TRAILS: { lake: string; out: number; speed: number }[] = [
  { lake: 'mirror', out: 4.0, speed: 2.1 },
  { lake: 'twinB', out: 6.0, speed: -2.3 },
  { lake: 'pool', out: 4.2, speed: 1.9 },
]
const POI_X = Math.sin(Math.PI / 6) * 330, POI_Z = -Math.cos(Math.PI / 6) * 330

/**
 * Balls in the two bulges of the erratic boulder mesh (local x, height over its base, z, radius, at unit scale),
 * fitted around its centre ball with the mesh stretched along x by 0.9, 1.0, 1.1, 1.2 and 1.3: a big erratic takes
 * the set for its own stretch (sx/s) rounded down, its x spread to match.
 */
const ERRATIC_BULGES: [number, number, number, number][][] = [
  [[-0.46, 0.54, -0.33, 0.42], [-0.22, 0.54, 0.45, 0.45]],
  [[-0.56, 0.54, -0.27, 0.43], [-0.2, 0.48, 0.33, 0.58]],
  [[-0.67, 0.54, -0.21, 0.43], [-0.31, 0.48, 0.33, 0.55]],
  [[-0.78, 0.54, -0.21, 0.42], [-0.36, 0.48, 0.33, 0.56]],
  [[-0.71, 0.48, -0.21, 0.51], [-0.41, 0.48, 0.33, 0.56]],
]

/** Balls filling the big erratic boulder mesh (local x, height over its base, z, radius, at unit scale): a centre ball and its lumps. */
const BIG_ERRATIC_BALLS: [number, number, number, number][] = [
  [0, 0.15, 0, 0.8], [-0.05, 0.42, 0.44, 0.53], [0.05, 0.42, -0.46, 0.51], [0.5, 0.47, -0.21, 0.42],
  [-0.5, 0.47, 0.19, 0.42], [0.25, 0.47, 0.19, 0.52], [-0.25, 0.47, -0.21, 0.52], [-0.45, 0.63, -0.01, 0.38],
]

/**
 * The five plates of the ice jumble mesh (props.ts makeIceJumble(29), the seed LakeSector draws it with), its draws
 * replayed: width, height, thickness, centre x, y, z and Euler XYZ rx, ry, rz, at unit scale.
 */
const JUMBLE_PLATES: [number, number, number, number, number, number, number, number, number][] = [
  [0.79, 0.88, 0.151, -0.203, 0.194, -0.216, -0.256, 1.012, -0.253],
  [0.632, 1.479, 0.12, 0.432, 0.325, 0.65, -0.027, 2.186, -0.445],
  [1.431, 1.712, 0.195, 0.131, 0.377, -0.561, -0.388, 0.269, -0.428],
  [1.152, 1.006, 0.155, -0.336, 0.221, 0.175, -0.337, 2.769, 0.243],
  [1.158, 1.094, 0.203, 0.569, 0.241, -0.585, -0.747, 2.453, -0.209],
]

/** rows of the rotation three's Euler XYZ (rx, ry, rz) makes: world = R * local */
function eulerXYZ(rx: number, ry: number, rz: number) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz)
  return [
    [c * e, -c * f, d],
    [a * f + b * e * d, a * e - b * f * d, -b * c],
    [b * f - a * e * d, b * e + a * f * d, a * c],
  ]
}

/**
 * Colliders for a tilted ice slab (the unit slab: base at y, scaled sx, sy, sz, turned by Euler XYZ rx, ry, rz):
 * upright boxes in bands up the slab (up its height, or up its width when it lies so far over that the width
 * rises more), more bands the more it leans, each the largest that stays inside it. Its broad faces may stand
 * `proud` m out; its buried low end has no limit.
 */
function slabBoxes(out: Shape[], x: number, y: number, z: number, sx: number, sy: number, sz: number, rx: number, ry: number, rz: number, proud = 0.08, top = 0.9, per = 0.4, maxN = 4) {
  slabBoxesR(out, x, y, z, sx, sy, sz, eulerXYZ(rx, ry, rz), proud, top, per, maxN)
}

/** slabBoxes for a slab turned by the rotation R (rows, world = R * local), its bands starting where it rises past the height `floor` */
function slabBoxesR(out: Shape[], x: number, y: number, z: number, sx: number, sy: number, sz: number, R: number[][], proud: number, top: number, per: number, maxN: number, floor = -Infinity) {
  const S = [sx, sy, sz]
  const ba = Math.abs(R[1][0]) * sx > R[1][1] * sy ? 0 : 1 // the band axis (local x or y), and the other one across
  const wa = 1 - ba
  const sg = ba === 1 ? 1 : Math.sign(R[1][0]) // which way along it is up
  const lo = [-0.5 - proud / sx, 0, -0.5 - proud / sz], hi = [0.5 + proud / sx, 1, 0.5 + proud / sz]
  if (sg > 0) lo[ba] = -1e9
  else hi[ba] = 1e9
  const low = ba === 1 ? 0 : -0.5 * sg // the buried end, in local units along the band axis
  const toLocal = (wx: number, wy: number, wz: number) => [0, 1, 2].map((j) => (R[0][j] * wx + R[1][j] * wy + R[2][j] * wz) / S[j])
  const up = R[1][ba] * S[ba] * sg // height gained per unit along the band axis
  if (up <= 0.05) return
  const l0 = [0, 0.5, 0]
  l0[ba] = low
  const from = Math.min(0.7, Math.max(0, (floor - y - R[1][0] * sx * l0[0] - R[1][1] * sy * l0[1]) / up)) // where the bands start
  const span = top - from
  const n = Math.min(maxN, Math.max(1, Math.ceil((Math.hypot(R[0][ba], R[2][ba]) * S[ba] * span) / per)))
  const psi = Math.atan2(-R[2][wa], R[0][wa]) // yaw of the slab's other axis
  const ux = Math.cos(psi), uz = -Math.sin(psi), vx = Math.sin(psi), vz = Math.cos(psi)
  const a0 = 0.5 * S[wa], b0 = 0.5 * sz
  for (let k = 0; k < n; k++) {
    const l = [0, 0.5, 0]
    l[ba] = low + sg * (from + ((k + 0.5) / n) * span)
    const hy = ((span / n) * up) / 2
    const cx = R[0][0] * sx * l[0] + R[0][1] * sy * l[1], cy = R[1][0] * sx * l[0] + R[1][1] * sy * l[1], cz = R[2][0] * sx * l[0] + R[2][1] * sy * l[1]
    // how far the box may grow across (aFix given) or along (bFix given) the slab with the other half-size fixed
    const fit = (aFix: number | null, bFix: number | null) => {
      let m = Infinity
      for (const sy2 of [-1, 1])
        for (const su of [-1, 1])
          for (const sv of [-1, 1]) {
            const oa = (aFix ?? 0) * su, ob = (bFix ?? 0) * sv
            const base = toLocal(cx + oa * ux + ob * vx, cy + sy2 * hy, cz + oa * uz + ob * vz)
            const dir = aFix === null ? toLocal(su * ux, 0, su * uz) : toLocal(sv * vx, 0, sv * vz)
            for (let j = 0; j < 3; j++) {
              if (base[j] < lo[j] - 1e-9 || base[j] > hi[j] + 1e-9) return 0
              if (dir[j] > 1e-9) m = Math.min(m, (hi[j] - base[j]) / dir[j])
              else if (dir[j] < -1e-9) m = Math.min(m, (lo[j] - base[j]) / dir[j])
            }
          }
      return m
    }
    const hz = 0.85 * Math.min(b0 + proud, fit(0.1 * a0, null))
    const hx = hz > 0 ? 0.95 * Math.min(a0 + 0.05, fit(null, hz)) : 0
    if (hx >= 0.15 && hz >= 0.05) out.push({ kind: 'box', x: x + cx, y: y + cy, z: z + cz, hx, hy, hz, ry: psi })
  }
}

/**
 * The sector's layout. `fishing` is whether the lake feature is on (production keeps it off until it ships): only then
 * do the camps' holes get fishing stations, their buckets solid and their seats kept clear. Off, the camps are as
 * they always were, a tip-up beside each hole.
 */
export function buildLayout(fishing = featureOn('lake')): Layout {
  const items: Record<string, Item[]> = {}
  const add = (name: string, it: Item) => (items[name] ??= []).push(it)
  const colliders: Shape[] = []
  const smoke: V3[] = []
  const marks: Layout['marks'] = {}
  const labels: Layout['labels'] = []
  const tracks: Track[] = []
  const keep: Circle[] = []
  const kept = (x: number, z: number, pad = 0) => keep.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + pad) ** 2)
  const R = rng(9101)
  const rr = (a: number, b: number) => a + (b - a) * R()
  const cyl = (x: number, y: number, z: number, r: number, hh: number) => colliders.push({ kind: 'cyl', x, y: y + hh, z, r, hh })
  const boxC = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry: number) => colliders.push({ kind: 'box', x, y: y + hy, z, hx, hy, hz, ry })
  /**
   * clear of the rail corridor, reach m around (x, z) included, by the width of the rail's conflicts(6) band: the
   * keep-out is 4.5 m, so 1.5 m more keeps a new rock's, ice's or post's edge 6 m from the centreline
   */
  const offRail = (x: number, z: number, reach: number) => !railBlocked(x, z, reach + 1.5)
  /** a round rock's collider: a ball (centre y) inside the boulder, its top just under the rock's */
  const rockBall = (x: number, y: number, z: number, r: number) => {
    if (offRail(x, z, r)) colliders.push({ kind: 'ball', x, y, z, r })
  }
  /** rotate a local (x, z) offset by yaw and add to a base */
  const rot = (bx: number, bz: number, lx: number, lz: number, ry: number): [number, number] => [bx + lx * Math.cos(ry) + lz * Math.sin(ry), bz - lx * Math.sin(ry) + lz * Math.cos(ry)]
  /**
   * an erratic (base y, scale s, long axis sx, turned ry): a ball inside it; a big one also gets a ball in each of
   * the boulder's two bulges (ERRATIC_BULGES), a long small one a ball inside each end
   */
  const erratic = (x: number, y: number, z: number, s: number, sx: number, ry: number) => {
    rockBall(x, y + 0.14 * s, z, 0.95 * s)
    if (s >= 1.4) {
      const i = Math.min(4, Math.max(0, Math.floor((sx / s - 0.9) * 10 + 1e-6)))
      const k = sx / s / (0.9 + 0.1 * i)
      for (const [bx, by, bz, br] of ERRATIC_BULGES[i]) {
        const [px, pz] = rot(x, z, bx * k * s, bz * s, ry)
        rockBall(px, y + by * s, pz, br * s)
      }
      return
    }
    if (0.93 * sx - 0.9 * s <= 0.4) return
    const d = 0.93 * sx - 0.75 * s
    for (const k of [-1, 1]) rockBall(x + k * d * Math.cos(ry), y + 0.19 * s, z - k * d * Math.sin(ry), 0.75 * s)
  }
  /**
   * an ice jumble (base y, the ice 0.1 m over it): slabBoxes up each of its plates (JUMBLE_PLATES) that stands
   * 0.8 m or more over the ice, at most two bands to a plate, from 0.3 m over the ice (lower, the bands would
   * have to be too thin to fit the leaning plate). Broad faces stand up to 0.15 m out: inside 0.12-0.2 m plates
   * a box is otherwise too thin to stop anything.
   */
  const jumble = ({ x, y, z, s = 1, ry = 0 }: Item) => {
    if (!offRail(x, z, 1.55 * s)) return
    const Y = eulerXYZ(0, ry, 0), ice = y + 0.1
    for (const [w, h, d, px, py, pz, prx, pry, prz] of JUMBLE_PLATES) {
      const P = eulerXYZ(prx, pry, prz)
      const M = Y.map((row) => [0, 1, 2].map((j) => row[0] * P[0][j] + row[1] * P[1][j] + row[2] * P[2][j]))
      const cy = y + py * s
      if (cy + ((Math.abs(M[1][0]) * w + Math.abs(M[1][1]) * h + Math.abs(M[1][2]) * d) * s) / 2 - ice < 0.8) continue
      // the plate's base: its centre turned by ry, less half its height along its own up
      const bx = x + (Y[0][0] * px + Y[0][2] * pz) * s - (M[0][1] * h * s) / 2
      const bz = z + (Y[2][0] * px + Y[2][2] * pz) * s - (M[2][1] * h * s) / 2
      slabBoxesR(colliders, bx, cy - (M[1][1] * h * s) / 2, bz, w * s, h * s, d * s, M, 0.15, 0.9, 0.4, 2, ice + 0.3)
    }
  }
  const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
  const lat = (x: number, z: number) => {
    const p = polarOf(x, z)
    return { r: p.r, off: p.off, v: p.r * Math.sin(p.off * DEG) }
  }
  /** height of the ice if (x, z) is on a lake, else the ground */
  const surface = (x: number, z: number) => {
    const d = lakeNear(x, z)
    const L = lastLake()
    return d < 0 && L ? iceY(L) : groundHeight(x, z)
  }

  const long = lakeById('long'), mirror = lakeById('mirror'), twinA = lakeById('twinA'), twinB = lakeById('twinB'), tarn = lakeById('tarn'), pool = lakeById('pool')
  /** the foxes' trail rings around the small ponds stay clear of anything they'd run into */
  const trailLakes = FOX_TRAILS.map((t) => ({ L: lakeById(t.lake), out: t.out }))
  const foxTrail = (x: number, z: number) =>
    trailLakes.some((t) => {
      const d = lakeDist(t.L, x, z)
      return d > t.out - 1.6 && d < t.out + 1.6
    })

  // ---------------------------------------------------------------------------------------------------
  // the path: an entrance arch, lanterns at its edges, benches looking out over the lakes

  {
    const [x, z] = at(113, 0)
    const ry = yawTo(x, z, 0, 0)
    const y = groundHeight(x, z)
    marks.arch = { x, y, z, ry }
    keep.push({ x, z, r: 7 })
    for (const s of [-1, 1]) {
      const [px, pz] = rot(x, z, s * 3.75, 0, ry)
      cyl(px, groundHeight(px, pz) - 0.2, pz, 0.42, 3)
    }
    labels.push({ pos: [x + Math.sin(ry) * 0.27, y + 5.48, z + Math.cos(ry) * 0.27], ry, text: 'GLACIER LAKES', size: 0.5, color: '#fff4dc' })
  }
  for (let r = 128, i = 0; r <= 282; r += 25.5, i++) {
    const side = i % 2 ? 1 : -1
    const off = Math.asin((side * 3.8) / r) / DEG
    const [x, z] = at(r, off)
    const y = groundHeight(x, z) - 0.1
    add('lanterns', { x, y, z, ry: yawTo(x, z, ...at(r, 0)) - Math.PI / 2 })
    cyl(x, y, z, 0.13, 1.6)
    keep.push({ x, z, r: 1.6 })
  }
  const benchAt = (r: number, v: number, face: [number, number]) => {
    const off = Math.asin(v / r) / DEG
    const [x, z] = at(r, off)
    const ry = yawTo(x, z, face[0], face[1])
    add('benches', { x, y: groundMin(x, z, 1) - 0.05, z, ry })
    boxC(x, groundHeight(x, z), z, 0.92, 0.46, 0.28, ry)
    keep.push({ x, z, r: 2 })
    return { x, z, ry }
  }
  benchAt(139, 4.5, at(142, 8))
  benchAt(196, -4.6, lakeUV(long, -8, 0))
  benchAt(232, -4.5, lakeUV(long, 26, 0))
  benchAt(261, 4.6, lakeUV(twinB, 0, 0))

  // ---------------------------------------------------------------------------------------------------
  // Mirror Pond: a beaver lodge and dam, a snowman fishing through the ice

  {
    const my = iceY(mirror)
    const [lx, lz] = lakeUV(mirror, 1.6, 4.4)
    marks.lodge = { x: lx, y: my, z: lz, ry: 0.7 }
    add('lodges', { x: lx, y: my - 0.15, z: lz, ry: 0.7, s: 1 })
    cyl(lx, my, lz, 2.0, 0.7)
    keep.push({ x: lx, z: lz, r: 4 })
    // the dam: a curved line of sticks along the far shore beside the lodge
    marks.dam = { x: mirror.cx, y: my, z: mirror.cz, ry: 0 }
    for (let k = 0; k <= 6; k++) {
      const th = 0.75 + k * 0.17
      const e = 1 + mirror.w[0] * Math.sin(3 * th + mirror.w[1]) + mirror.w[2] * Math.sin(5 * th + mirror.w[3]) + mirror.w[4] * Math.sin(2 * th + mirror.w[5])
      const [x, z] = lakeUV(mirror, Math.cos(th) * mirror.a * e * 0.97, Math.sin(th) * mirror.b * e * 0.97)
      keep.push({ x, z, r: 1.4 })
    }
    const [sx, sz] = lakeUV(mirror, -2.8, -3.2)
    const [hx, hz] = lakeUV(mirror, -1.5, -2.2)
    marks.snowman = { x: sx, y: my, z: sz, ry: yawTo(sx, sz, hx, hz) }
    add('holes', { x: hx, y: my, z: hz, ry: 0.3 })
    cyl(sx, my, sz, 0.55, 0.9)
    keep.push({ x: sx, z: sz, r: 2.6 })
  }

  // ---------------------------------------------------------------------------------------------------
  // Long Lake: the hockey rink, the pressure ridge, the boathouse, the fishing camp, buoys, otters

  const ly = iceY(long), lyaw = lakeYaw(long)
  {
    const [x, z] = lakeUV(long, RINK.u, RINK.v)
    marks.rink = { x, y: ly, z, ry: lyaw }
    keep.push({ x, z, r: 13.5 })
    for (const s of [-1, 1]) {
      const [gx, gz] = lakeUV(long, RINK.u + s * (RINK.len / 2 - 1.1), RINK.v)
      boxC(gx, ly, gz, 0.95, 0.6, 0.5, lyaw)
    }
    // skates hanging on a post by a bench, on the shore beside the rink
    const [bx, bz] = lakeUV(long, RINK.u + 4, 13.4)
    const sry = yawTo(bx, bz, x, z)
    marks.skatepost = { x: bx, y: groundMin(bx, bz, 1.2) - 0.05, z: bz, ry: sry }
    boxC(bx, groundHeight(bx, bz), bz, 1.25, 0.5, 0.4, sry)
    keep.push({ x: bx, z: bz, r: 3 })
  }
  for (const [a, b, c, d] of OTTER_LANES)
    for (let t = 0; t <= 1.001; t += 0.2) {
      const [x, z] = lakeUV(long, a + (c - a) * t, b + (d - b) * t)
      keep.push({ x, z, r: 1.6 })
    }
  {
    // the pressure ridge: a jagged line of tilted slabs across the lake, with two gaps to walk through
    const cols = ['#a9dcea', '#c2e9f4', '#8fd0e3', '#d4f1f9', '#7fc3da']
    const gapD = (v: number) => Math.min(Math.abs(v - 4.6), Math.abs(v + 6.4))
    for (let v = -17; v <= 17; v += 1.3) {
      if (gapD(v) < 2.5) continue
      const u = 5 + 2.2 * Math.sin(v * 0.33) + 1.1 * Math.sin(v * 1.1 + 2)
      const [x, z] = lakeUV(long, u, v)
      const dl = lakeDist(long, x, z)
      if (dl > 5) continue
      const onShore = dl > 0.5
      const y = onShore ? groundHeight(x, z) - 0.4 : ly - 0.15
      const edge = Math.min(1, Math.abs(Math.abs(v) - 13) / 6) // smaller toward the shores
      const h = onShore ? rr(0.8, 1.6) : rr(1.2, 1.8) + rr(0.6, 2.2) * edge
      const w = Math.min(rr(1.3, 2.6), 2 * (gapD(v) - 2.3))
      if (w < 0.8) continue
      const ry = lyaw + rr(-0.45, 0.45)
      const sz = rr(0.28, 0.5), rx = rr(-0.6, 0.6), rz = rr(-0.2, 0.2)
      add('ice-slabs', { x, y, z, sx: w, sy: h, sz, ry, rx, rz, color: cols[Math.floor(R() * 5)] })
      if (h > 0.8 && offRail(x, z, Math.max(w, h))) slabBoxes(colliders, x, y, z, w, h, sz, rx, ry, rz)
      if (R() < 0.65) {
        const [jx, jz] = lakeUV(long, u + rr(-1.6, 1.6), v + rr(-0.5, 0.5))
        const jumbled: Item = { x: jx, y: surface(jx, jz) - 0.1, z: jz, s: rr(0.7, 1.2), ry: R() * 6 }
        add('ice-jumble', jumbled)
        jumble(jumbled)
      }
      keep.push({ x, z, r: 2.4 })
    }
  }
  {
    // the boathouse straddles the inner shore; its dock runs out onto the ice
    const [x, z] = ANCHOR.boathouse
    const faceYaw = Math.atan2(long.az, -long.ax) // +Z toward −v (out over the lake)
    const y0 = ly + 0.55
    marks.boathouse = { x, y: y0, z, ry: faceYaw }
    keep.push({ x, z, r: 8.5 })
    boxC(x, y0 - 1.2, z, 3.2, 2.9, 4.2, faceYaw)
    // dock deck (walkable), from the boathouse front out onto the ice
    const [dx, dz] = lakeUV(long, 16, 5.6)
    boxC(dx, y0 - 0.3, dz, 1.1, 0.35, 3, faceYaw)
    keep.push({ x: dx, z: dz, r: 3.6 })
    // canoe rack and upturned rowboats on the bank beside it
    const [cx, cz] = lakeUV(long, 22.2, 15.5)
    boxC(cx, groundHeight(cx, cz), cz, 2.0, 0.7, 0.8, faceYaw)
    keep.push({ x: cx, z: cz, r: 2.6 })
    const [qx, qz] = rot(x, z, 1.6, -2.2, faceYaw)
    smoke.push([qx, y0 + 5.7, qz])
  }
  {
    const [x, z] = lakeUV(long, FISH_WINDOW.u, FISH_WINDOW.v)
    marks.fishwindow = { x, y: ly, z, ry: 0 }
    keep.push({ x, z, r: FISH_WINDOW.r + 1 })
  }
  /**
   * A fishing camp (camps.ts draws where everything stands, in this function's old order): the fire, the shanties
   * round it, a hole beside each, and the sled. With fishing on, each hole has its fishing station where the tip-up
   * stood (the bucket solid, the seat kept clear); with it off, the tip-up.
   */
  const camp = (index: number) => {
    const P = camps()[index]
    const { y } = P
    const { x: cx, z: cz } = P.fire
    add('fire-camps', { x: cx, y, z: cz, ry: P.fire.ry })
    cyl(cx, y, cz, 0.36, 0.5)
    keep.push({ x: cx, z: cz, r: P.radius + 3.5 })
    P.shanties.forEach((sh, k) => {
      add('shanties', { x: sh.x, y, z: sh.z, ry: sh.ry, color: C.paints[(k + P.seed) % 4] })
      boxC(sh.x, y, sh.z, SHANTY_HALF.x, 1.4, SHANTY_HALF.z, sh.ry)
      const [sx, sz] = rot(sh.x, sh.z, SHANTY_CHIMNEY[0], SHANTY_CHIMNEY[2], sh.ry)
      smoke.push([sx, y + SHANTY_CHIMNEY[1], sz])
      const h = P.holes[k]
      add('holes', { x: h.x, y, z: h.z, ry: h.ry })
      if (!fishing) add('tipups', { x: h.x + 0.6, y, z: h.z + 0.3, ry: h.tipRy })
    })
    for (const st of campStations()) {
      if (!fishing || st.camp !== P.id) continue
      add('fish-stations', { x: st.x, y, z: st.z, ry: st.ry })
      cyl(st.seat[0], y, st.seat[1], BUCKET.r, BUCKET.hh)
      keep.push({ x: st.seat[0], z: st.seat[1], r: SEAT_KEEP })
    }
    if (P.sled) add('sleds', { x: P.sled.x, y, z: P.sled.z, ry: P.sled.ry })
  }
  camp(0)
  {
    const lonely = [[-44, 3], [-12, 8.5], [28, 7], [44, -3.5], [-2, -3]]
    for (const [u, v] of lonely) {
      const [x, z] = lakeUV(long, u, v)
      add('holes', { x, y: ly, z, ry: R() * 6 })
      add('tipups', { x: x + 0.7, y: ly, z: z - 0.2, ry: R() * 6 })
      keep.push({ x, z, r: 1.6 })
    }
    for (const [u, v] of [[-21, -8.6], [48.5, 1.5], [-46, -3]]) {
      const [x, z] = lakeUV(long, u, v)
      add('buoys', { x, y: ly - 0.12, z, ry: R() * 6 })
      keep.push({ x, z, r: 1.5 })
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // the esker: cairns, erratics and a few birches strung along its gravel crest

  for (let r = 166, i = 0; r < 228; r += 5.2, i++) {
    const off = eskerOff(r) / DEG + (R() - 0.5) * 0.5
    const [x, z] = at(r, off)
    if (blocked(x, z, 2) || lakeNear(x, z) < 4) continue
    const y = groundHeight(x, z)
    const k = i % 4
    if (k === 0) {
      const s = rr(0.9, 1.2), clump = i % 8 === 4
      add(clump ? 'birch-clump' : 'birch', { x, y: y - 0.15, z, s, ry: R() * 6 })
      cyl(x, y, z, clump ? 0.7 * s : 0.26 * s, 3)
      keep.push({ x, z, r: 3 })
    } else if (k === 2) {
      add('cairns', { x, y: y - 0.1, z, s: rr(1.0, 1.35), ry: R() * 6 })
      cyl(x, y, z, 0.55, 0.8)
      keep.push({ x, z, r: 2.2 })
    } else {
      // erratics dropped on the flanks, just off the crest
      const side = k === 1 ? 1 : -1
      const [ex, ez] = at(r + rr(-1, 1), off + (side * rr(1.6, 3.2)) / r / DEG)
      const sc = rr(1.1, 1.9)
      const ey = groundMin(ex, ez, sc) - sc * 0.24
      const sx = sc * rr(0.95, 1.35), ry = R() * 6
      add('erratics', { x: ex, y: ey, z: ez, s: sc, sx, ry, color: ['#ffffff', '#efe9e0', '#e1e4ee'][i % 3] })
      erratic(ex, ey, ez, sc, sx, ry)
      keep.push({ x: ex, z: ez, r: sc + 1 })
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // Twin Ponds: the frozen pier marching across both, a rowboat frozen mid-pond, a fox at a fishing hole,
  // the ice-cutting field

  {
    for (let r = 233, k = 0; r <= 283; r += 2.3, k++) {
      for (const side of [-1.05, 1.05]) {
        if ((k * 7 + (side > 0 ? 3 : 0)) % 9 === 0) continue // a few pilings gone
        const off = 8.9 - (r - 233) * 0.012 + Math.asin(side / r) / DEG
        const [x, z] = at(r, off)
        if (foxTrail(x, z)) continue
        const d = lakeNear(x, z)
        const L = lastLake()
        const onIce = d < 0 && L
        const base = onIce ? iceY(L) : groundHeight(x, z)
        const h = onIce ? rr(0.5, 1.6) : rr(1.4, 2.2)
        add('pier-posts', { x, y: base - 0.4, z, sx: 1, sy: h + 0.4, sz: 1, rx: rr(-0.12, 0.12), rz: rr(-0.12, 0.12), ry: R() * 6 })
        // solid where it stands 0.8 m over the floor (on the ice the floor is just under it)
        if (base + h - groundHeight(x, z) >= 0.8 && (h > 1 || offRail(x, z, 0.16))) cyl(x, base, z, 0.16, h / 2)
        keep.push({ x, z, r: 1.2 })
      }
    }
    const [bx, bz] = lakeUV(twinA, 1.5, 4.2)
    marks.rowboat = { x: bx, y: iceY(twinA), z: bz, ry: 1.1 }
    // a low box inside the hull, under its rim: you step up onto the boat rather than wade through it
    boxC(bx, iceY(twinA), bz, 0.55, 0.15, 1.3, 1.1)
    keep.push({ x: bx, z: bz, r: 3 })
    const [hx, hz] = lakeUV(twinB, -1.8, -2.4)
    add('holes', { x: hx, y: iceY(twinB), z: hz, ry: 0.4 })
    const [fx, fz] = [hx + 0.9, hz + 0.25]
    marks.fox = { x: fx, y: iceY(twinB), z: fz, ry: yawTo(fx, fz, hx, hz) }
    add('fox-sitting', { x: fx, y: iceY(twinB), z: fz, ry: yawTo(fx, fz, hx, hz) })
    keep.push({ x: hx, z: hz, r: 2.2 })
    // cut blocks hauled out beside the ice-cutting channel
    const ya = iceY(twinA)
    const cutYaw = lakeYaw(twinA)
    for (let k = 0; k < 5; k++) {
      const [x, z] = lakeUV(twinA, ICE_CUT.u - ICE_CUT.len / 2 + 0.8 + k * 1.15, ICE_CUT.v + ICE_CUT.wid / 2 + 1.1 + (k % 2) * 0.25)
      add('ice-slabs', { x, y: ya - 0.02, z, sx: 0.62, sy: 0.5, sz: 0.86, ry: cutYaw + rr(-0.2, 0.2), color: ['#cdeef7', '#b9e5f1', '#dff5fb'][k % 3] })
    }
    const [cx, cz] = lakeUV(twinA, ICE_CUT.u, ICE_CUT.v)
    marks.icecut = { x: cx, y: ya, z: cz, ry: cutYaw }
    keep.push({ x: cx, z: cz, r: 4.6 })
  }

  // ---------------------------------------------------------------------------------------------------
  // the ice-house between the path and the ponds: stacks of cut blocks, a loaded sled

  {
    const [x, z] = ANCHOR.iceHouse
    const ry = yawTo(x, z, ...lakeUV(twinA, ICE_CUT.u, ICE_CUT.v))
    marks.icehouse = { x, y: groundMin(x, z, 4) - 0.1, z, ry }
    keep.push({ x, z, r: 6.5 })
    boxC(x, marks.icehouse.y - 0.5, z, 2.6, 2.6, 3.1, ry)
    const stacks: [number, number, number][] = [[-4.6, 2.2, 0.2], [4.4, 2.6, -0.3], [-4.8, -1.4, 1.5], [3.9, -2.4, 0.6]]
    for (const [lx, lz, a] of stacks) {
      const [sx, sz] = rot(x, z, lx, lz, ry)
      add('ice-blocks', { x: sx, y: groundMin(sx, sz, 1.6) - 0.05, z: sz, ry: ry + a })
      boxC(sx, groundHeight(sx, sz), sz, 1.85, 0.8, 0.4, ry + a)
      keep.push({ x: sx, z: sz, r: 2.2 })
    }
    const [lx, lz] = rot(x, z, 1.6, 5.4, ry)
    add('ice-sleds', { x: lx, y: groundHeight(lx, lz) - 0.05, z: lz, ry: ry + 0.4 })
    keep.push({ x: lx, z: lz, r: 1.6 })
  }

  // ---------------------------------------------------------------------------------------------------
  // the Giant Erratic on the lateral moraine, smaller erratics trailing away from it

  {
    const [x, z] = ANCHOR.erratic
    const gy = groundHeight(x, z)
    // the ladder (the prop's +X side) faces the path where it passes the POI
    const [vx, vz] = at(350, 0)
    marks.erratic = { x, y: gy, z, ry: Math.atan2(-(vz - z), vx - x) }
    keep.push({ x, z, r: 11 })
    // the rock: balls inside its lumpy flanks at body height, a core column up to the cap, and the cap; the fallen
    // slab and two split blocks at its foot as balls too. Fitted offline to the seeded rock of makeGiantErratic
    // (landmarks.tsx), as local x, height over the ground, local z, radius: refit if that rock changes.
    const GIANT: [number, number, number, number][] = [
      [7.94, 0.67, 1.48, 2.27], [-7.11, 1.02, 1.13, 2.36], [6.19, 1.37, -0.97, 2.81], [0.59, 2.07, 0.78, 3.52], [-6.41, 0.67, -2.37, 2.24],
      [-2.56, 0.32, -6.22, 1.93], [1.99, 0.67, -4.47, 2.21], [-3.26, 1.72, 0.78, 3.15], [4.09, 1.37, 1.48, 2.72], [-0.11, 0.32, -6.57, 1.87],
      [-8.16, 0.32, -0.27, 1.82], [-4.31, 0.67, -4.47, 2.23], [7.94, 1.02, 0.08, 2.25], [4.44, 1.02, -2.37, 2.08], [6.19, 0.67, 1.83, 2.18],
      [-5.77, 0.82, 2.73, 1.09], [-7.12, 0.52, 3.78, 0.99], [-5.77, 0.67, 4.08, 0.9], [3.32, 0.28, 6.09, 0.73], [3.17, 0.13, 6.54, 0.71], [-2.67, 0.19, -6.56, 0.43],
    ]
    const eRy = marks.erratic.ry
    const local = (lx: number, lz: number): [number, number] => [x + lx * Math.cos(eRy) + lz * Math.sin(eRy), z - lx * Math.sin(eRy) + lz * Math.cos(eRy)]
    for (const [lx, ly, lz, r] of GIANT) {
      const [bx, bz] = local(lx, lz)
      colliders.push({ kind: 'ball', x: bx, y: gy + ly, z: bz, r })
    }
    const [cx, cz] = local(-1, -1)
    cyl(cx, gy - 1.7, cz, 4.98, 4.65)
    cyl(x, gy + 7.6, z, 5.4, 1.05)
    const trail: [number, number, number][] = []
    for (let k = 0; k < 14; k++) {
      const r = 381 + (k < 8 ? 14 + k * 9.5 : -(14 + (k - 8) * 9)) + rr(-3, 3)
      const off = moraineOff(Math.min(434, Math.max(300, r))) / DEG + rr(-1.4, 1.4)
      trail.push([r, off, Math.max(0.9, 3.4 - Math.abs(r - 381) * 0.03 + rr(-0.3, 0.3))])
    }
    for (const [r, off, s] of trail) {
      const [tx, tz] = at(r, off)
      if (blocked(tx, tz, 2) || kept(tx, tz, s)) continue
      const y = groundMin(tx, tz, s) - s * 0.25
      add('erratics-big', { x: tx, y, z: tz, s, ry: R() * 6, color: ['#ffffff', '#efe9e0', '#e4e6ef'][Math.floor(R() * 3)] })
      cyl(tx, y + s * 0.1, tz, 0.95 * s, 0.55 * s)
      keep.push({ x: tx, z: tz, r: s + 1 })
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // the Upper Tarn: open water and thin ice under the icefall, a camp, buoys, a heron, a cabin

  const ty = iceY(tarn)
  {
    const ou = OPEN_WATER.fu * tarn.a, ov = OPEN_WATER.fv * tarn.b
    const [ox, oz] = lakeUV(tarn, ou, ov)
    marks.openwater = { x: ox, y: ty, z: oz, ry: 0 }
    keep.push({ x: ox, z: oz, r: 13 })
    // THIN ICE signs facing the way people come, a ring buoy beside them
    for (const [du, dv] of [[-12.5, -6], [-13.5, 5.5]]) {
      const [sx, sz] = lakeUV(tarn, ou + du, ov + dv)
      const p = lat(sx, sz)
      const [ax, az] = at(p.r - 20, p.off)
      const sry = yawTo(sx, sz, ax, az)
      add('signs', { x: sx, y: ty, z: sz, ry: sry })
      cyl(sx, ty, sz, 0.1, 1)
      labels.push({ pos: [sx + Math.sin(sry) * 0.08, ty + 1.62, sz + Math.cos(sry) * 0.08], ry: sry, text: 'THIN ICE', size: 0.17, color: '#fff7ea' })
      keep.push({ x: sx, z: sz, r: 1.5 })
    }
    const [px, pz] = lakeUV(tarn, ou - 14.5, ov - 0.5)
    add('ring-posts', { x: px, y: ty - 0.05, z: pz, ry: yawTo(px, pz, ...at(400, 1.5)) })
    cyl(px, ty, pz, 0.12, 0.8)
    keep.push({ x: px, z: pz, r: 1.5 })
  }
  camp(1)
  for (const [fu, fv] of [[-0.6, 0.2], [0.05, -0.62], [-0.15, 0.55], [0.3, 0.7], [-0.75, -0.3]]) {
    const [x, z] = lakeUV(tarn, fu * tarn.a, fv * tarn.b)
    if (kept(x, z, 1)) continue
    add('buoys', { x, y: ty - 0.12, z, ry: R() * 6 })
    keep.push({ x, z, r: 1.5 })
  }
  for (const [fu, fv] of [[-0.45, 0.1], [0.15, 0.25], [-0.2, -0.5], [-0.5, 0.45], [0.2, -0.3]]) {
    const [x, z] = lakeUV(tarn, fu * tarn.a, fv * tarn.b)
    if (kept(x, z, 1)) continue
    add('holes', { x, y: ty, z, ry: R() * 6 })
    add('tipups', { x: x - 0.6, y: ty, z: z + 0.4, ry: R() * 6 })
    keep.push({ x, z, r: 1.4 })
  }
  /** on land, or on lake ice with the bed less than half a metre under it (reeds frozen into the shallows) */
  const shallow = (x: number, z: number) => {
    const d = lakeNear(x, z)
    const L = lastLake()
    return d >= 0 || !L || iceY(L) - groundHeight(x, z) < 0.5
  }
  const reedY = (s: Spot) => {
    const d = lakeNear(s.x, s.z)
    const L = lastLake()
    // on the ice: stand on it; on the bank just outside: never more than a hand above the ground
    return d < 0 && L ? Math.max(s.y, iceY(L)) : d < 0.6 && L ? Math.min(Math.max(s.y, iceY(L)), s.y + 0.15) : s.y
  }
  {
    // herons at the ice edge, facing out over the ice toward where people come from, the reeds behind them (so
    // the reeds frame the bird and never hide it)
    const vantage: [number, number][] = [at(442, -3), at(368, 4)]
    ANCHOR.herons.forEach(([x, z], k) => {
      const face = yawTo(x, z, ...vantage[k])
      // turned three-quarters away, so from the vantage the bill, the S of the neck and the tail read in profile
      const ry = face + (k === 0 ? 1.1 : -1.1)
      add('heron', { x, y: surface(x, z) - 0.02, z, s: 1.3, ry })
      keep.push({ x, z, r: 2.4 })
      // and nothing tall between the bird and the people looking at it
      for (const d of [4, 6.5, 9]) keep.push({ x: x + Math.sin(face) * d, z: z + Math.cos(face) * d, r: 1.4 })
      const bx = -Math.sin(face), bz = -Math.cos(face)
      for (const s of cluster(x, z, 4.4, 7700 + k * 31, 12, { ignoreBlocked: true, inner: 2.2, filter: (px, pz) => (px - x) * bx + (pz - z) * bz > 0.8 }))
        if (shallow(s.x, s.z)) add('reeds', { x: s.x, y: reedY(s) - 0.05, z: s.z, s: rr(0.85, 1.25), ry: s.t * 6 })
    })
  }
  {
    // a small log cabin just above the tarn's clockwise shore: fish racks, a sled, and a dock down onto the ice
    const [x, z] = ANCHOR.cabin
    const ry = yawTo(x, z, tarn.cx, tarn.cz)
    marks.cabin = { x, y: groundMin(x, z, 3.5) - 0.1, z, ry }
    keep.push({ x, z, r: 6 })
    boxC(x, marks.cabin.y, z, 2.9, 1.6, 2.4, ry)
    const [sx, sz] = rot(x, z, 3.25, -1.2, ry)
    smoke.push([sx, marks.cabin.y + 5.75, sz])
    for (const [lx, lz, a] of [[-4.3, 3.6, 0.3], [4.6, 2.4, -0.4]]) {
      const [qx, qz] = rot(x, z, lx, lz, ry)
      add('racks', { x: qx, y: groundHeight(qx, qz) - 0.05, z: qz, ry: ry + a })
      boxC(qx, groundHeight(qx, qz), qz, 1.2, 0.85, 0.3, ry + a)
      keep.push({ x: qx, z: qz, r: 2 })
    }
    const [lx, lz] = rot(x, z, -3.8, -0.6, ry)
    add('sleds', { x: lx, y: groundHeight(lx, lz) - 0.05, z: lz, ry: ry + 1.2 })
    keep.push({ x: lx, z: lz, r: 1.5 })
    // the dock: from the bank out over the ice, two 4 m sections
    const fx = Math.sin(ry), fz = Math.cos(ry)
    let d = 4
    while (d < 40 && lakeDist(tarn, x + fx * d, z + fz * d) > 0.3) d += 0.5
    for (const k of [0, 1]) {
      const c = d - 0.6 + k * 4
      const px = x + fx * c, pz = z + fz * c
      const y = Math.max(ty, groundHeight(px, pz)) - 0.04
      add('docks', { x: px, y, z: pz, ry })
      boxC(px, y + 0.4, pz, 1.1, 0.06, 2, ry)
      keep.push({ x: px, z: pz, r: 2.6 })
    }
    marks.cabindock = { x: x + fx * (d + 4.5), y: ty, z: z + fz * (d + 4.5), ry }
  }
  {
    // a footbridge where the creek slips through the moraine
    const [ax, az] = ANCHOR.footbridge
    const [bx, bz] = CREEK[3]
    const ry = Math.atan2(bx - ax, bz - az) + Math.PI / 2
    const y = Math.max(groundHeight(ax + Math.sin(ry) * 3.2, az + Math.cos(ry) * 3.2), groundHeight(ax - Math.sin(ry) * 3.2, az - Math.cos(ry) * 3.2))
    marks.footbridge = { x: ax, y, z: az, ry }
    keep.push({ x: ax, z: az, r: 4.5 })
    boxC(ax, y - 0.54, az, 0.9, 0.42, 3.4, ry)
  }
  {
    // a hole and tip-up out on the Creek Pool's little ice (off to one side of the heron, not in front of it)
    for (const [u, v] of [[0.5, 1.2], [-2.4, -1.2], [1.8, -2.2], [-1.2, 2.4]]) {
      const [x, z] = lakeUV(pool, u, v)
      if (kept(x, z, 0.9)) continue
      add('holes', { x, y: iceY(pool), z, ry: 1 })
      add('tipups', { x: x + 0.6, y: iceY(pool), z: z + 0.2, ry: 2 })
      keep.push({ x, z, r: 1.4 })
      break
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // scattered families: trees, shrubs, reed beds, stones, drifts, ice marks

  const pathLat = (x: number, z: number) => {
    const p = lat(x, z)
    return p.r < 325 ? Math.abs(p.v) : 99
  }
  const grove = (x: number, z: number) => 0.5 + 0.5 * fbm(x * 0.021 + 3, z * 0.021 - 7, 2)
  const poiD = (x: number, z: number) => Math.hypot(x - POI_X, z - POI_Z)
  /** the POI's blend ring (44–72 m from its centre: the pad is flat to 44) is fair game for the sector, except the path */
  const ringOk = (x: number, z: number) => {
    const d = poiD(x, z)
    return d > 44 && d < 72 && pathLat(x, z) > 5
  }
  const free = (x: number, z: number, pad = 0) => !blocked(x, z, pad) || ringOk(x, z)
  /** no shared pine can stand within rad of (x, z): the pines come from one world-wide random stream that any
   * sector's edit reshuffles, so a boulder that wants a collider must sit where the pine density is zero */
  const pineFree = (x: number, z: number, rad: number) => {
    for (let k = -1; k < 8; k++) {
      const px = k < 0 ? x : x + Math.cos(k * 0.785) * rad, pz = k < 0 ? z : z + Math.sin(k * 0.785) * rad
      const p = polarOf(px, pz)
      if (pineDensity(px, pz, p.r, p.off * DEG) > 0) return false
    }
    return true
  }

  // the POI's surround, just off the pad (44-56 m from its centre): reed and cattail beds, drifts, benches
  // looking at the rink with a sled beside them, two birch clumps; the spoke and the way in stay clear
  {
    const poiAt = (lx: number, lz: number): [number, number] => [POI_X + 0.866 * lx - 0.5 * lz, POI_Z + 0.5 * lx + 0.866 * lz]
    const polarAt = (deg: number, d: number) => poiAt(Math.cos(deg * DEG) * d, Math.sin(deg * DEG) * d)
    const clear = (x: number, z: number, pad = 0) => pathLat(x, z) > 5.5 + pad && !kept(x, z, pad)
    // the benches and the sled, front right of the pad
    for (const [deg, d] of [[35.5, 47.5], [40.5, 47.5]] as const) {
      const [x, z] = polarAt(deg, d)
      const ry = yawTo(x, z, POI_X, POI_Z)
      add('benches', { x, y: groundMin(x, z, 1) - 0.05, z, ry })
      boxC(x, groundHeight(x, z), z, 0.92, 0.46, 0.28, ry)
      keep.push({ x, z, r: 2 })
    }
    {
      const [x, z] = polarAt(46, 49.5)
      add('sleds', { x, y: groundHeight(x, z) - 0.05, z, ry: yawTo(x, z, POI_X, POI_Z) + 1.9 })
      keep.push({ x, z, r: 1.4 })
    }
    for (const [deg, d] of [[127, 50.5], [323, 51]] as const) {
      const [x, z] = polarAt(deg, d)
      if (!clear(x, z, 1)) continue
      const s = rr(0.95, 1.15)
      add('birch-clump', { x, y: groundHeight(x, z) - 0.15, z, s, ry: R() * 6 })
      cyl(x, groundHeight(x, z), z, 0.7 * s, 3)
      keep.push({ x, z, r: 3.2 })
    }
    // reed and cattail beds in two shallow snowy hollows, behind the hut and out past the bandstand
    for (const [deg, d, n, seed] of [[166, 49, 26, 7801], [262, 50, 22, 7802], [204, 52, 14, 7803]] as const) {
      const [cx, cz] = polarAt(deg, d)
      for (const s of cluster(cx, cz, 5.5, seed, n, { ignoreBlocked: true, spacing: 1.1, filter: (x, z) => clear(x, z, 0.4) && poiD(x, z) > 44.5 }))
        add(s.t < 0.3 ? 'cattails' : 'reeds', { x: s.x, y: s.y - 0.06, z: s.z, s: 0.8 + s.u * 0.45, ry: s.t * 6 })
      keep.push({ x: cx, z: cz, r: 3 })
    }
    // drifts round the ring
    for (let k = 0; k < 16; k++) {
      const deg = (k / 16) * 360 + rr(-6, 6), d = rr(45.5, 56)
      if (deg > 60 && deg < 118) continue
      const [x, z] = polarAt(deg, d)
      if (!clear(x, z, 1)) continue
      const sc = rr(1.0, 2.0)
      add('drifts', { x, y: groundHeight(x, z) - 0.06, z, sx: sc * rr(1, 1.4), sy: sc * rr(0.7, 1.1), sz: sc * 0.9, ry: R() * 6 })
    }
  }

  // the marshy clockwise border toward the river valley (|off| 11-14.4 deg, r 330-520): red willows, reed and
  // cattail beds round the frozen hollows
  scatter(9240, 150, {
    r0: 330, r1: 522, off0: 10.8, off1: 14.4, spacing: 2.2, ignoreBlocked: true, tries: 20,
    filter: (x, z) => !kept(x, z, 1) && lakeNear(x, z) > 1.5 && creekDist(x, z) > 2.5 && !foxTrail(x, z),
    density: (x, z) => 0.35 + 0.65 * smoothstep(-0.2, 0.4, noise(x * 0.07 + 1.1, z * 0.07 - 3.4)),
  }).forEach((s) => {
    const k = s.t
    if (k < 0.34) add('willow', { x: s.x, y: s.y - 0.1, z: s.z, s: 0.8 + s.u * 0.6, ry: s.u * 6 })
    else if (k < 0.78) add('reeds', { x: s.x, y: s.y - 0.06, z: s.z, s: 0.8 + s.u * 0.5, ry: s.u * 6 })
    else add('cattails', { x: s.x, y: s.y - 0.06, z: s.z, s: 0.85 + s.u * 0.4, ry: s.u * 6 })
  })

  // birches: groves along the shores and on the ridges, thinning on the open moraine
  const birches = scatter(9201, 190, {
    r0: 106, r1: 548, spacing: 5.2, ignoreBlocked: true, tries: 18,
    filter: (x, z) => free(x, z, 1) && pathLat(x, z) > 6.5 && !kept(x, z, 2) && creekDist(x, z) > 4 && !foxTrail(x, z),
    density: (x, z, r) => {
      const d = lakeNear(x, z)
      if (d < 3) return 0
      const shore = d < 16 ? 1 - smoothstep(5, 16, d) : 0
      return Math.min(1, smoothstep(0.42, 0.72, grove(x, z)) * 0.9 + shore * 0.55 + (ringOk(x, z) ? 0.3 : 0)) * (r > 500 ? 0.5 : 1)
    },
  })
  birches.forEach((s, i) => {
    const clump = i % 4 === 0
    const sc = clump ? rr(0.85, 1.15) : rr(0.75, 1.3)
    add(clump ? 'birch-clump' : 'birch', { x: s.x, y: s.y - 0.15, z: s.z, s: sc, ry: s.t * 6, rx: (s.u - 0.5) * 0.06, rz: (s.t - 0.5) * 0.06 })
    cyl(s.x, s.y, s.z, clump ? 0.7 * sc : 0.26 * sc, 3)
  })
  // a birch gateway framing the entrance
  for (const [r, v] of [[107, -6.5], [111, 7.2], [119, -8.8], [104.5, 9.5], [123, 9.8], [126, -11]] as const) {
    const [x, z] = at(r, Math.asin(v / r) / DEG)
    const s = rr(1.05, 1.3)
    add('birch', { x, y: groundHeight(x, z) - 0.15, z, s, ry: R() * 6 })
    cyl(x, groundHeight(x, z), z, 0.26 * s, 3)
  }

  // red-twig willows: shores, the creek, the marshy clockwise border
  scatter(9202, 240, {
    r0: 108, r1: 546, spacing: 3, ignoreBlocked: true, tries: 18,
    filter: (x, z) => free(x, z, 0.5) && pathLat(x, z) > 4 && !kept(x, z, 1) && !foxTrail(x, z),
    density: (x, z, _r, off) => {
      const d = lakeNear(x, z)
      if (d < 0.5) return 0
      const shore = d < 10 ? 1 - smoothstep(2, 10, d) : 0
      const creek = 1 - smoothstep(2.5, 9, creekDist(x, z))
      const marsh = smoothstep(8.5, 13, off) * 0.5
      return Math.min(1, shore * 0.75 + creek * 0.9 + marsh + 0.05 + (ringOk(x, z) ? 0.25 : 0))
    },
  }).forEach((s) => add('willow', { x: s.x, y: s.y - 0.1, z: s.z, s: 0.75 + s.t * 0.6, ry: s.u * 6 }))

  // reed beds and cattails in the shore band (some frozen into the ice edge), and along the creek
  const shoreBand = (d0: number, d1: number) => (x: number, z: number) => {
    const d = lakeNear(x, z)
    return (d > d0 && d < d1) || creekDist(x, z) < 3.2
  }
  scatter(9203, 620, {
    r0: 108, r1: 546, spacing: 1.7, tries: 40,
    filter: (x, z) => shoreBand(-1.2, 5)(x, z) && !kept(x, z, 0.5) && pathLat(x, z) > 3.4 && shallow(x, z),
    density: (x, z) => smoothstep(-0.25, 0.35, noise(x * 0.09 + 5, z * 0.09 - 2)) * 0.95 + 0.05,
  }).forEach((s) => add('reeds', { x: s.x, y: reedY(s) - 0.05, z: s.z, s: 0.8 + s.t * 0.55, ry: s.u * 6 }))
  scatter(9204, 320, {
    r0: 108, r1: 546, spacing: 1.9, tries: 40,
    filter: (x, z) => shoreBand(-1.6, 3.4)(x, z) && !kept(x, z, 0.5) && pathLat(x, z) > 3.4 && shallow(x, z),
    density: (x, z, _r, off) => smoothstep(-0.1, 0.45, noise(x * 0.08 - 9, z * 0.08 + 4)) * (0.6 + 0.4 * smoothstep(0, 10, off)) + 0.05,
  }).forEach((s) => add('cattails', { x: s.x, y: reedY(s) - 0.05, z: s.z, s: 0.85 + s.t * 0.4, ry: s.u * 6 }))

  // erratics on the open moraine (bigger near the ridges), granite creeping in from the 12 o'clock side
  scatter(9205, 130, {
    r0: 110, r1: 548, spacing: 7, ignoreBlocked: true,
    filter: (x, z) => free(x, z, 1) && pathLat(x, z) > 5 && !kept(x, z, 2) && lakeNear(x, z) > 1 && !foxTrail(x, z),
    density: (x, z) => 0.35 + 0.65 * smoothstep(0.2, 0.8, noise(x * 0.03 + 1, z * 0.03 + 8)),
  }).forEach((s) => {
    let sc = 0.5 + s.t * s.t * 2.2
    // in a pine grove a boulder stays small (a trunk could come up anywhere there)
    if (sc > 0.9 && !pineFree(s.x, s.z, 0.95 * sc + 0.5)) sc = 0.55 + s.u * 0.35
    const y = groundMin(s.x, s.z, sc) - sc * 0.22
    add('erratics', { x: s.x, y, z: s.z, s: sc, sx: sc * (0.9 + s.u * 0.5), ry: s.u * 6, color: ['#ffffff', '#efe9e0', '#e1e4ee', '#f4ece2'][Math.floor(s.u * 4)] })
    if (sc >= 0.75) erratic(s.x, y, s.z, sc, sc * (0.9 + s.u * 0.5), s.u * 6)
  })
  scatter(9206, 50, {
    r0: 140, r1: 548, off0: -14.2, off1: -8.5, spacing: 6,
    filter: (x, z) => !kept(x, z, 2) && lakeNear(x, z) > 2,
    density: (_x, _z, _r, off) => smoothstep(-8.5, -12.5, off),
  }).forEach((s) => {
    let sc = 0.9 + s.t * 1.6
    if (!pineFree(s.x, s.z, 1.15 * sc + 0.5)) sc = 0.5 + s.u * 0.3
    const y = groundMin(s.x, s.z, sc * 1.2) - sc * 0.25
    add('granite', { x: s.x, y, z: s.z, s: sc, ry: s.u * 6 })
    if (sc >= 0.75) rockBall(s.x, y + 0.2 * sc, s.z, 0.95 * sc)
    // and a big one a second ball in the boulder's long side
    if (sc >= 1.4) {
      const [px, pz] = rot(s.x, s.z, -0.41 * sc, -0.04 * sc, s.u * 6)
      rockBall(px, y + 0.48 * sc, pz, 0.67 * sc)
    }
  })
  // big erratics on the ridges and out on the hills and glacier (backdrop: no colliders past 552)
  for (const [r, off, sc] of BIG_ERRATICS) {
    const [x, z] = at(r, off)
    if (kept(x, z, sc) || lakeNear(x, z) < 2) continue
    const y = groundMin(x, z, sc) - sc * 0.25
    add('erratics-big', { x, y, z, s: sc, ry: R() * 6, color: '#f1ebe2' })
    cyl(x, y + sc * 0.1, z, 0.95 * sc, 0.55 * sc)
    keep.push({ x, z, r: sc + 1 })
  }
  FAR_ERRATICS.forEach(([x, z, sc], k) => {
    const y = groundHeight(x, z) - sc * 0.3
    add('erratics-big', { x, y, z, s: sc, ry: k * 2.39, color: ['#ffffff', '#e6e2da'][k % 2] })
    // the few inside the sector's wall can be walked up to: balls filling each (the rest are backdrop)
    if (Math.hypot(x, z) < 596) for (const [bx, by, bz, br] of BIG_ERRATIC_BALLS) {
      const [px, pz] = rot(x, z, bx * sc, bz * sc, k * 2.39)
      rockBall(px, y + by * sc, pz, br * sc)
    }
  })

  // shore stones, cairns on the ridges, drifts on the open ground, fallen birch logs, dry grass
  scatter(9207, 240, {
    r0: 108, r1: 546, spacing: 2.8, tries: 30,
    filter: (x, z) => shoreBand(0.2, 7)(x, z) && !kept(x, z, 0.6) && pathLat(x, z) > 3.6,
  }).forEach((s) => add('stones', { x: s.x, y: s.y - 0.05, z: s.z, s: 0.7 + s.t * 0.7, ry: s.u * 6 }))
  const cairnSpots: [number, number][] = [[300, -9.6], [330, -10.6], [420, -2], [425, 9.5], [431, -8], [176, 7.9], [212, 6.0], [508, -9]]
  for (const [r, off] of cairnSpots) {
    let p: [number, number] = at(r, off)
    if (r > 400 && r < 440) p = at(terminalR(off * DEG), off)
    const [x, z] = p
    if (kept(x, z, 1) || blocked(x, z, 1) || lakeNear(x, z) < 1) continue
    add('cairns', { x, y: groundHeight(x, z) - 0.1, z, s: rr(0.9, 1.3), ry: R() * 6 })
    cyl(x, groundHeight(x, z), z, 0.55, 0.75)
    keep.push({ x, z, r: 2 })
  }
  scatter(9208, 180, {
    r0: 108, r1: 548, spacing: 8, ignoreBlocked: true,
    filter: (x, z) => free(x, z) && !kept(x, z, 2) && lakeNear(x, z) > 2.5 && creekDist(x, z) > 3 && !foxTrail(x, z),
  }).forEach((s) => {
    const sc = 1.0 + s.t * 1.5
    add('drifts', { x: s.x, y: s.y - 0.06, z: s.z, sx: sc * (1 + s.u * 0.45), sy: sc * (0.8 + s.u * 0.4), sz: sc * 0.9, ry: s.u * 6 })
  })
  // low snowbanks along the path edges
  for (const side of [-1, 1])
    along([at(104, 0), at(262, 0)], 9, side * 3.9, 0.5, side > 0 ? 31 : 37).forEach((s) => {
      if (s.u < 0.3 || kept(s.x, s.z, 0.5) || lakeNear(s.x, s.z) < 1) return
      add('drifts', { x: s.x, y: s.y - 0.05, z: s.z, sx: 0.9 + s.t * 0.8, sy: 0.6 + s.u * 0.5, sz: 0.6 + s.t * 0.3, ry: yawTo(s.x, s.z, 0, 0) + Math.PI / 2 + (s.t - 0.5) * 0.9 })
    })
  scatter(9209, 50, {
    r0: 112, r1: 540, spacing: 9, ignoreBlocked: true,
    filter: (x, z) => free(x, z, 1) && pathLat(x, z) > 5 && !kept(x, z, 2) && lakeNear(x, z) > 2 && !foxTrail(x, z),
    density: (x, z) => smoothstep(0.45, 0.7, grove(x, z)) + (ringOk(x, z) ? 0.4 : 0),
  }).forEach((s) => add('logs', { x: s.x, y: s.y - 0.08, z: s.z, s: 0.8 + s.t * 0.5, ry: s.u * 6 }))
  scatter(9210, 460, {
    r0: 106, r1: 548, spacing: 3.6, ignoreBlocked: true,
    filter: (x, z) => free(x, z) && pathLat(x, z) > 3.2 && !kept(x, z, 0.5) && lakeNear(x, z) > 1,
    density: (x, z) => 0.25 + 0.75 * smoothstep(-0.2, 0.5, noise(x * 0.05 - 2, z * 0.05 + 6)),
  }).forEach((s) => add('grass', { x: s.x, y: s.y - 0.04, z: s.z, s: 0.7 + s.t * 0.7, ry: s.u * 6 }))

  // the sector's side edges (|off| 11.5-14.4 deg): drifts, stones, dry grass and the odd log, so no cell is bare
  for (const side of [-1, 1])
    scatter(9230 + side, 90, {
      r0: 140, r1: 548, off0: side < 0 ? -14.4 : 11.5, off1: side < 0 ? -11.5 : 14.4, spacing: 5, ignoreBlocked: true,
      filter: (x, z) => free(x, z, 1) && pathLat(x, z) > 4 && !kept(x, z, 1) && lakeNear(x, z) > 2,
    }).forEach((s, i) => {
      const k = i % 5
      if (k === 0) add('drifts', { x: s.x, y: s.y - 0.06, z: s.z, sx: 1.2 + s.t, sy: 1.0 + s.u * 0.6, sz: 1.0 + s.t * 0.6, ry: s.u * 6 })
      else if (k === 1) add('stones', { x: s.x, y: s.y - 0.05, z: s.z, s: 0.8 + s.t * 0.6, ry: s.u * 6 })
      else if (k === 2 && s.u > 0.6) add('logs', { x: s.x, y: s.y - 0.08, z: s.z, s: 0.8 + s.t * 0.4, ry: s.u * 6 })
      else add('grass', { x: s.x, y: s.y - 0.04, z: s.z, s: 0.7 + s.t * 0.6, ry: s.u * 6 })
    })

  // shoreline ice jumbles pushed up on the ice edges, and broken columns at the icefall's foot
  scatter(9211, 90, {
    r0: 110, r1: 530, spacing: 5, ignoreBlocked: true, tries: 30,
    filter: (x, z) => {
      const d = lakeNear(x, z)
      // wind-shoved ice piles up on the big lakes' shores, never in the little Creek Pool (the heron's pond)
      return d < -0.6 && d > -4.5 && lastLake()?.id !== 'pool' && !kept(x, z, 1)
    },
  }).forEach((s) => {
    const jumbled: Item = { x: s.x, y: surface(s.x, s.z) - 0.1, z: s.z, s: 0.6 + s.t * 0.7, ry: s.u * 6 }
    add('ice-jumble', jumbled)
    jumble(jumbled)
  })
  for (let k = 0; k < 12; k++) {
    const off = ICEFALL.off / DEG - 4 + R() * 8
    const [x, z] = at(ICEFALL.r0 - 22 - R() * 14, off)
    if (kept(x, z, 1)) continue
    const y = surface(x, z) - 0.2
    const sx = rr(1.2, 2.2), sy = rr(0.8, 2.4), sz = rr(0.8, 1.6), ry = R() * 6, rx = rr(-0.5, 0.5), rz = rr(-1.2, 1.2)
    add('ice-slabs', { x, y, z, sx, sy, sz, ry, rx, rz, color: ['#bfe6f2', '#9fd4e6', '#d8f0f7'][k % 3] })
    if (offRail(x, z, Math.max(sx, sy))) slabBoxes(colliders, x, y, z, sx, sy, sz, rx, ry, rz)
  }

  // marks on every lake's ice: cracks, trapped bubbles, wind-blown snow wisps
  const onIce = (m: number) => (x: number, z: number) => lakeNear(x, z) < -m && !kept(x, z, 0.4)
  const iceItems = (seed: number, n: number, spacing: number, m: number, name: string, scale: [number, number]) =>
    scatter(seed, n, { r0: 120, r1: 524, spacing, ignoreBlocked: true, tries: 30, filter: onIce(m) }).forEach((s) => {
      add(name, { x: s.x, y: surface(s.x, s.z), z: s.z, s: scale[0] + s.t * (scale[1] - scale[0]), ry: s.u * 6 })
    })
  iceItems(9212, 150, 8, 1.5, 'cracks', [0.7, 1.5])
  iceItems(9213, 150, 8, 1.5, 'bubbles', [0.8, 1.5])
  iceItems(9214, 130, 9, 2.5, 'wisps', [0.7, 1.6])

  // ---------------------------------------------------------------------------------------------------
  // the approach to the POI: a split-rail fence either side, a signpost pointing on to the icefall

  {
    const fenceAt = (r: number, v: number) => {
      const off = Math.asin(v / r) / DEG
      const [x, z] = at(r, off)
      const ry = Math.PI / 2 - (Math.PI / 6 + off * DEG) // local +X along the path, outward
      add('fences', { x, y: groundMin(x, z, 1.6) - 0.02, z, ry: ry + (R() - 0.5) * 0.06 })
      boxC(x, groundHeight(x, z), z, 1.65, 0.6, 0.12, ry)
      keep.push({ x, z, r: 1.8 })
    }
    for (const side of [-1, 1]) for (const r of [266.4, 269.8, 276.4, 279.8]) fenceAt(r, side * 4.7)
    const r = 262.5, off = Math.asin(-5.8 / r) / DEG
    const [x, z] = at(r, off)
    const ry = Math.PI / 2 - (Math.PI / 6 + off * DEG)
    const y = groundHeight(x, z)
    add('signposts', { x, y: y - 0.05, z, ry })
    cyl(x, y, z, 0.12, 1.4)
    keep.push({ x, z, r: 1.6 })
    const [lx, lz] = rot(x, z, 0.72, 0.045, ry)
    labels.push({ pos: [lx, y - 0.05 + 2.42, lz], ry, text: 'ICEFALL', size: 0.15, color: '#fff4dc' })
  }

  // ---------------------------------------------------------------------------------------------------
  // a small herd of deer pawing at the snow in the open meadow on the clockwise side (the buck keeps watch)

  {
    const [cx, cz] = at(212, 10.6)
    const herd = cluster(cx, cz, 9, 7901, 5, { spacing: 3.4, filter: (x, z) => !kept(x, z, 1.2) && lakeNear(x, z) > 4 && pathLat(x, z) > 9 && !foxTrail(x, z) && creekDist(x, z) > 4 })
    herd.forEach((d, k) => {
      const buck = k === 0 || k === 3
      const ry = buck ? yawTo(d.x, d.z, ...at(212, 0)) + (d.t - 0.5) * 0.6 : d.t * 6.28
      add(buck ? 'deer' : 'deer-grazing', { x: d.x, y: d.y - 0.03, z: d.z, ry, s: buck ? 1.08 : 0.92 + d.u * 0.12, color: k % 2 ? '#e8e0d4' : '#ffffff' })
      cyl(d.x, d.y, d.z, 0.42, 0.75)
      keep.push({ x: d.x, z: d.z, r: 1.6 })
    })
  }

  // the counter-clockwise edge round r 425 (418-432 m out along the centre line, 105-119 m across it): a drift,
  // stones and dry grass where the scatter left a bare cell on the moraine crest
  for (const [u, v, k] of [[421, -108, 0], [427, -107, 1], [431, -110.5, 2], [424, -111.5, 2], [419, -106, 1], [429, -113, 2], [425, -109.5, 1]] as const) {
    const r = Math.hypot(u, v), off = Math.atan2(v, u) / DEG
    const [x, z] = at(r, off)
    if (kept(x, z, 1) || lakeNear(x, z) < 2) continue
    const y = groundHeight(x, z)
    if (k === 0) add('drifts', { x, y: y - 0.06, z, sx: 2.2, sy: 1.3, sz: 1.6, ry: r })
    else if (k === 1) add('stones', { x, y: y - 0.05, z, s: 1.1, ry: r })
    else add('grass', { x, y: y - 0.04, z, s: 1.1, ry: r })
  }

  // ---------------------------------------------------------------------------------------------------
  // tracks in the snow: trampled side trails from the POI to the Giant Erratic and to the Upper Tarn, a
  // cross-country ski loop through the clockwise meadow, fox prints round the ponds the foxes patrol

  {
    const lerp2 = (a: [number, number], b: [number, number], c: [number, number], t: number): [number, number] => [
      (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
      (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
    ]
    /** keep the runs of a polyline where ok() holds (at least `min` points long) */
    const chop = (pts: [number, number][], ok: (x: number, z: number) => boolean, min = 4) => {
      let run: [number, number][] = []
      const out: [number, number][][] = []
      for (const p of pts) {
        if (ok(p[0], p[1])) run.push(p)
        else {
          if (run.length >= min) out.push(run)
          run = []
        }
      }
      if (run.length >= min) out.push(run)
      return out
    }
    const trail = (from: [number, number], to: [number, number], bend: number) => {
      const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz)
      const c: [number, number] = [(from[0] + to[0]) / 2 - (dz / L) * bend, (from[1] + to[1]) / 2 + (dx / L) * bend]
      const n = Math.ceil(L / 1.6)
      const pts: [number, number][] = []
      for (let i = 0; i <= n; i++) pts.push(lerp2(from, to, c, i / n))
      for (const run of chop(pts, (x, z) => lakeNear(x, z) > 1.2 && creekDist(x, z) > 2)) tracks.push({ kind: 'trail', pts: run })
    }
    // to the Giant Erratic: from the pad's edge to the foot of its ladder
    {
      const [ex, ez] = ANCHOR.erratic
      const dx = ex - POI_X, dz = ez - POI_Z, L = Math.hypot(dx, dz)
      trail([POI_X + (dx / L) * 46.5, POI_Z + (dz / L) * 46.5], [ex - (dx / L) * 10.5, ez - (dz / L) * 10.5], 7)
    }
    // to the Upper Tarn: from the pad's outer edge over the terminal moraine to the tarn's shore by the camp
    {
      const [tx, tz] = ANCHOR.camps[1]
      const dx = tx - POI_X, dz = tz - POI_Z, L = Math.hypot(dx, dz)
      let d = 50
      while (d < L && lakeNear(POI_X + (dx / L) * d, POI_Z + (dz / L) * d) > 1.5) d += 1
      trail([POI_X + (dx / L) * 46.5, POI_Z + (dz / L) * 46.5], [POI_X + (dx / L) * (d - 1), POI_Z + (dz / L) * (d - 1)], -9)
    }
    // the ski loop: out along the meadow, round, and back a few metres further over
    {
      const polar = (r: number, v: number) => at(r, Math.asin(v / r) / DEG)
      const out: [number, number][] = [], back: [number, number][] = []
      for (let r = 126; r <= 318; r += 1.5) {
        const v = 8.5 + 2.4 * Math.sin(r / 21) + 0.028 * (r - 126)
        out.push(polar(r, v))
        back.push(polar(r, v + 5.2 + 1.6 * Math.sin(r / 13 + 1)))
      }
      const [ex, ez] = out[out.length - 1], [bx, bz] = back[back.length - 1]
      const turn: [number, number][] = []
      for (let i = 1; i < 8; i++) {
        const a = (i / 8) * Math.PI
        const mx = (ex + bx) / 2, mz = (ez + bz) / 2, hx = (ex - bx) / 2, hz = (ez - bz) / 2
        turn.push([mx + hx * Math.cos(a) + Math.sin(Math.PI / 6) * Math.sin(a) * 4, mz + hz * Math.cos(a) - Math.cos(Math.PI / 6) * Math.sin(a) * 4])
      }
      const loop = [...out, ...turn, ...back.reverse()]
      for (const run of chop(loop, (x, z) => lakeNear(x, z) > 2.5 && !kept(x, z, 0.2) && pathLat(x, z) > 4.5 && creekDist(x, z) > 3, 6)) tracks.push({ kind: 'ski', pts: run })
    }
    // fox prints along the rings the foxes trot round their ponds, and a few wandering lines off into the snow
    for (const t of FOX_TRAILS) {
      const L = lakeById(t.lake)
      const ring: [number, number][] = []
      for (let i = 0; i <= 120; i++) ring.push(lakePoint(L, (i / 120) * Math.PI * 2, t.out))
      for (const run of chop(ring, (x, z) => pathLat(x, z) > 3.2 && !kept(x, z, 0.1) && creekDist(x, z) > 1.5)) tracks.push({ kind: 'prints', pts: run })
    }
    const Rf = rng(7311)
    for (const [r0, o0, h0, len] of [[152, 11.5, 0.6, 46], [268, 12.6, 2.4, 52], [362, -12.4, -0.4, 58], [452, 10.4, 2.9, 40], [190, -12.2, 0.2, 44]] as const) {
      let [x, z] = at(r0, o0)
      let h = h0
      const pts: [number, number][] = [[x, z]]
      for (let s = 0; s < len / 1.2; s++) {
        h += (Rf() - 0.5) * 0.5
        x += Math.cos(h) * 1.2
        z += Math.sin(h) * 1.2
        pts.push([x, z])
      }
      for (const run of chop(pts, (px, pz) => lakeNear(px, pz) > 0.8 && pathLat(px, pz) > 3.2 && !kept(px, pz, 0.1) && Math.abs(polarOf(px, pz).off) < 14.4)) tracks.push({ kind: 'prints', pts: run })
    }
  }

  return { items, colliders, smoke, marks, labels, tracks }
}
