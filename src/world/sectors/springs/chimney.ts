/**
 * The steam stair (springs.md §4.3–4.4, build-springs.md 11): a chimney of basalt columns in the sector's field, with
 * three ledges spiralling up its side, a sky bath on its summit and four stair vents whose hops carry you up. Pure data,
 * built once on first use: the site and its frame, the columns and snow caps as instance items, the six colliders, the
 * vents and their targets, the steam sources, the summit's props and the fallen blocks at the foot. SpringsSector draws
 * it when `featureOn('springs')`; layout.ts keeps its scatter off the footprint (`nearChimney`, §4.7).
 *
 * **The site.** The design's (282, 50) stands on the railway (θ 220.1, d +0.9), and the brief's (262, 46) sits in the
 * mud field: a vent 3.2 m off, mud pots at 5.0 and 7.0 m, a pool at 10.8 m. The core stands at sector (256, 12), the
 * nearest site that passes every check in build-springs.md 11 with 0.25 m to spare (tests/springs/chimney.test.ts):
 * - the footprint 20.0 m from the rail's centreline, across the line from the Steam Hollow halt;
 * - r 256.3, off 2.68°;
 * - 13.0 m from the mud field, 13.9 m from the nearest pool, 66.5 m from the racks;
 * - 61.6 m from the Great Geyser's vent: a glide from its apex reaches L1 and L2, but not L3 or the summit.
 *
 * Two checks of my own: the chimney stays 2.2 m outside the spoke path's mask and 4.1 m from the boardwalks (its fallen
 * blocks 1.0 and 2.2 m).
 *
 * **The frame.** Chimney-local (x, z) keep the design's numbers.
 * - **+z** points at the tree along the sector's −u, as in the design, so L0 faces the field and the geyser (18° off
 *   the line to its vent).
 * - **x is mirrored** (`MIRROR`): local +x runs toward −v, so the stair climbs round the other way. With the design's
 *   handedness, every site this near puts a ledge on the spoke path's edge (L1 within 0.96 m of the mask at best).
 *   A reflection keeps every distance: ledges 9.40 m apart, the lines between them 6.47 m from the core's centre, L0's
 *   vent 10.36 m from L1's centre. A prop that faces local yaw θ faces `chimneyYaw(θ)` = `CHIMNEY.yaw + MIRROR·θ` in
 *   the world.
 * - **y** is world height, as in the design. Its site's ground was within ±0.32 of 0; this one's is −0.46 … +0.34.
 *   Only the feet, the apron, the fallen blocks and the colliders' bottoms read the ground.
 *
 * **Columns** (§4.3, §11):
 * - `basaltGeo` prisms (circumradius 1, unit height), one instance per column: the 58 columns are 1.4k triangles in one
 *   draw. Their feet sink 1 m.
 * - They tile a hex lattice 1.56 m apart (circumradius 0.9), neighbours at 30° + k·60° to face basaltGeo's flat sides.
 *   The core is the centre and 3 rings (37, outer radius 5.58); each ledge is the centre and 1 ring (7, radius 2.46).
 * - Tops: the core 28.0 ± 0.08; the ledges their height ± 0.1 (§4.3 allows ±0.12; autostep is 0.7).
 * - Yaws step by 60° with up to ±4° of twist. I read §4.3's "tilt" as a twist about the column's axis: a 4° lean would
 *   move a 28 m column's top by 1.95 m and break the flat summit and the colliders.
 * - Snow caps (`basaltCapGeo`, the same orientation) go on every top except within 2.6 m of the sky bath and the
 *   columns under a stair vent, which the steam keeps bare.
 */
import { groundHeight, pathMask, rng } from '../../shape'
import { uvToXZ } from '../biomes/springs'
import type { Item, Shape } from '../scatter'
import type { SteamSource } from './steam'

const DEG = Math.PI / 180

/** The core's place in the sector frame (u out along the centre line, v toward the 8 o'clock side). */
export const CHIMNEY_UV = { u: 256, v: 12 } as const
/** Chimney-local +x runs toward sector −v: the design's spiral, mirrored (see above). */
export const MIRROR = -1

const [CX, CZ] = uvToXZ(CHIMNEY_UV.u, CHIMNEY_UV.v)
// world directions (unit, since uvToXZ is a rotation) of local +z (sector −u) and of the design's local +x (sector +v)
const [ZX, ZZ] = uvToXZ(-1, 0)
const [XX, XZ] = uvToXZ(0, 1)

export const CHIMNEY = {
  x: CX,
  z: CZ,
  /** World yaw of chimney-local +z (toward the tree). */
  yaw: Math.atan2(ZX, ZZ),
  top: 28,
  /** The core's columns reach 5.58 m; its collider is 5.5; the summit is walkable within 5.3. */
  coreR: 5.6,
  colliderR: 5.5,
  walkR: 5.3,
  /** The hex lattice's spacing and each column's circumradius. */
  spacing: 1.56,
  colR: 0.9,
  /** Scatter stays this far from the core's centre (springs.md §4.7). */
  clearR: 12.5,
}

/** L1–L3 (§4.3): 7 columns each, r 8.0 from the core at θ −72°, −144° and −216° (x = r sin θ, z = r cos θ). */
export const LEDGES = [
  { id: 'L1', lx: -7.61, lz: 2.47, top: 7.5 },
  { id: 'L2', lx: -4.7, lz: -6.47, top: 14.5 },
  { id: 'L3', lx: 4.7, lz: -6.47, top: 21.5 },
] as const
export const LEDGE_R = 2.46
export const LEDGE_COLLIDER_R = 2.4
/** L0: the ground vent at the centre of a sinter apron, r 9.5 from the core at θ 0, facing the field. */
export const L0 = { lx: 0, lz: 9.5, y: 0.15, apronR: 2.5 } as const
/**
 * The stair vents (§4.3): each 1.2 m from its ledge's centre toward the next target, stair-0 at the apron's centre.
 * `on` is the ledge it stands on (−1: the ground); `next` indexes `TARGETS` (L1, L2, L3, the summit's centre).
 */
export const STAIR = [
  { id: 'stair-0', lx: 0, y: 0.15, lz: 9.5, on: -1, next: 0 },
  { id: 'stair-1', lx: -7.24, y: 7.5, lz: 1.33, on: 0, next: 1 },
  { id: 'stair-2', lx: -3.5, y: 14.5, lz: -6.47, on: 1, next: 2 },
  { id: 'stair-3', lx: 4.0, y: 21.5, lz: -5.5, on: 2, next: 3 },
] as const
/** Where each hop aims: the ledges' centres on their tops, then the summit's centre. */
export const TARGETS = [...LEDGES.map((l) => ({ lx: l.lx, lz: l.lz, top: l.top })), { lx: 0, lz: 0, top: CHIMNEY.top }] as const
/** The vent cones are 0.38 m tall (`ventProp` stands 0.55) and get no collider. */
export const VENT_SCALE = 0.38 / 0.55

/** The summit (§4.4), chimney-local, on the top at y 28.0. */
export const SUMMIT = {
  /** Water flush with the top (you wade in); a sinter rim with no collider. */
  bath: { lx: 0, lz: 1.6, r: 1.75, water: 28.12, rimR: 2.05, rimTop: 28.22 },
  /** Both face the tree (local +z). */
  seats: [
    { id: 'sky-a', lx: -0.75, lz: 2.35 },
    { id: 'sky-b', lx: 0.75, lz: 2.35 },
  ],
  /** In the water, scale 1.15, facing local (0, 2.4). */
  elder: { lx: 1.45, lz: 0.95, s: 1.15, faceX: 0, faceZ: 2.4 },
  /** `spoutProp` × 0.8, pouring toward +z. */
  spout: { lx: 0, lz: -0.35, s: 0.8 },
  /** A hokora 0.9 × 0.7 m, 1.1 m tall, facing the bath; its interactable reaches 1.6 m. */
  shrine: { lx: -2.9, lz: -2.3, w: 0.9, d: 0.7, h: 1.1 },
  /** `lanternProp` × 1.3 (base radius 0.48, 1.95 m tall). */
  lantern: { lx: 2.9, lz: -2.3, s: 1.3 },
  /** Two fixed plumes over the bath (size 3, rise 6). */
  plumes: [
    [-0.55, 1.35],
    [0.6, 1.9],
  ],
  /** No snow caps within this of the bath's centre: the warm patch reads as melted. */
  bare: 2.6,
} as const

/** World (x, z) of a chimney-local point. */
export function chimneyToWorld(lx: number, lz: number): [number, number] {
  const mx = MIRROR * lx
  return [CX + mx * XX + lz * ZX, CZ + mx * XZ + lz * ZZ]
}

/** World yaw of a prop that faces local yaw θ (its +z toward local (sin θ, cos θ)). */
export const chimneyYaw = (theta: number) => CHIMNEY.yaw + MIRROR * theta

/** True when (x, z) is within `r` of the core's centre: layout.ts drops its scatter there (springs.md §4.7). */
export const nearChimney = (x: number, z: number, r: number = CHIMNEY.clearR) => Math.hypot(x - CX, z - CZ) < r

/** Hex-lattice offsets (chimney-local) out to `rings`: neighbours `spacing` apart at 30° + k·60°. */
function cells(rings: number): [number, number][] {
  const s = CHIMNEY.spacing
  const ax = s * Math.sin(30 * DEG), az = s * Math.cos(30 * DEG)
  const out: [number, number][] = []
  for (let q = -rings; q <= rings; q++)
    for (let r = -rings; r <= rings; r++) if (Math.abs(q + r) <= rings) out.push([q * ax + r * s, q * az])
  return out
}

export type StairVent = {
  id: string
  /** The vent's centre, on its ledge's top (stair-0: on the apron). */
  x: number
  y: number
  z: number
  /** The ledge it stands on (−1: the ground) and the target its hop aims at (a ledge's or the summit's centre, on top). */
  on: number
  tx: number
  ty: number
  tz: number
}

export type SummitProps = {
  bath: { x: number; z: number; r: number; water: number; rimR: number; rimTop: number }
  seats: { id: string; x: number; z: number; yaw: number }[]
  elder: { x: number; z: number; s: number; yaw: number }
  spout: { x: number; z: number; s: number; yaw: number }
  shrine: { x: number; z: number; yaw: number }
  lantern: { x: number; z: number; s: number }
}

export type Chimney = {
  /** The 58 columns (`basaltGeo`: circumradius 1, unit height, origin at the foot). */
  columns: Item[]
  /** Snow caps (`basaltCapGeo`) on the tops. */
  caps: Item[]
  /** The core, L1–L3, and the summit's shrine (box) and lantern (cylinder), for the sector's `StaticColliders`. */
  colliders: Shape[]
  /** The ledges in the world: centre, nominal top, radius. */
  ledges: { id: string; x: number; z: number; top: number }[]
  vents: StairVent[]
  /** The vent cones (`ventProp(false)` × VENT_SCALE). */
  ventProps: Item[]
  /** L0's sinter apron: centre on the ground, radius, and its top's rise at the centre. */
  apron: { x: number; y: number; z: number; r: number; h: number }
  /** A sign beside the apron, facing the field. */
  sign: Item
  /** L0's steam (1.6, rise 3), the ledge vents' (1.2, rise 3, 1 puff each) and the summit's two plumes (3, rise 6). */
  steam: SteamSource[]
  summit: SummitProps
  /** 10 fallen blocks for layout's basalt list (`basaltBevelGeo`, lying down), r 6–11, behind the apron's line. */
  blocks: Item[]
}

const TONES = ['#ffffff', '#e4e6ec', '#cfd2da', '#f1eee6']

function build(): Chimney {
  const rand = rng(280_450)
  const R = CHIMNEY.colR
  const columns: Item[] = [], caps: Item[] = [], colliders: Shape[] = []

  const vents: StairVent[] = STAIR.map((s) => {
    const [x, z] = chimneyToWorld(s.lx, s.lz)
    const t = TARGETS[s.next]
    const [tx, tz] = chimneyToWorld(t.lx, t.lz)
    return { id: s.id, x, y: s.on < 0 ? groundHeight(x, z) + s.y : s.y, z, on: s.on, tx, ty: t.top, tz }
  })

  /** One column of a cluster centred at local (cx, cz); returns its foot. */
  const column = (cx: number, cz: number, ox: number, oz: number, top: number, jitter: number, bare: (lx: number, lz: number) => boolean) => {
    const lx = cx + ox, lz = cz + oz
    const [x, z] = chimneyToWorld(lx, lz)
    const foot = groundHeight(x, z) - 1
    const t = top + (rand() * 2 - 1) * jitter
    const ry = CHIMNEY.yaw + Math.floor(rand() * 6) * (Math.PI / 3) + (rand() * 2 - 1) * 4 * DEG
    columns.push({ x, y: foot, z, sx: R, sz: R, sy: t - foot, ry, color: TONES[Math.floor(rand() * TONES.length)] })
    if (!bare(lx, lz)) caps.push({ x, y: t, z, sx: R, sz: R, ry })
    return foot
  }

  // the core: no caps round the sky bath
  const b = SUMMIT.bath
  let coreFoot = Infinity
  for (const [ox, oz] of cells(3)) coreFoot = Math.min(coreFoot, column(0, 0, ox, oz, CHIMNEY.top, 0.08, (lx, lz) => Math.hypot(lx - b.lx, lz - b.lz) < SUMMIT.bare))
  // from y −1 (§4.3), or the deepest foot where the ground dips
  const coreY0 = Math.min(-1, coreFoot)
  colliders.push({ kind: 'cyl', x: CX, y: (coreY0 + CHIMNEY.top) / 2, z: CZ, r: CHIMNEY.colliderR, hh: (CHIMNEY.top - coreY0) / 2 })

  // the ledges: no caps under a stair vent
  const ledges = LEDGES.map((l, i) => {
    const vent = STAIR.find((s) => s.on === i)
    const bare = (lx: number, lz: number) => !!vent && Math.hypot(lx - vent.lx, lz - vent.lz) < 1.3
    let foot = Infinity
    for (const [ox, oz] of cells(1)) foot = Math.min(foot, column(l.lx, l.lz, ox, oz, l.top, 0.1, bare))
    const [x, z] = chimneyToWorld(l.lx, l.lz)
    colliders.push({ kind: 'cyl', x, y: (foot + l.top) / 2, z, r: LEDGE_COLLIDER_R, hh: (l.top - foot) / 2 })
    return { id: l.id, x, z, top: l.top }
  })

  // the summit
  const at = (lx: number, lz: number) => chimneyToWorld(lx, lz)
  const [bx, bz] = at(b.lx, b.lz)
  const sh = SUMMIT.shrine, ln = SUMMIT.lantern, el = SUMMIT.elder, sp = SUMMIT.spout
  const [shx, shz] = at(sh.lx, sh.lz)
  const shrineYaw = chimneyYaw(Math.atan2(b.lx - sh.lx, b.lz - sh.lz))
  const [lnx, lnz] = at(ln.lx, ln.lz)
  const [elx, elz] = at(el.lx, el.lz)
  const [spx, spz] = at(sp.lx, sp.lz)
  const summit: SummitProps = {
    bath: { x: bx, z: bz, r: b.r, water: b.water, rimR: b.rimR, rimTop: b.rimTop },
    seats: SUMMIT.seats.map((s) => {
      const [x, z] = at(s.lx, s.lz)
      return { id: s.id, x, z, yaw: chimneyYaw(0) }
    }),
    elder: { x: elx, z: elz, s: el.s, yaw: chimneyYaw(Math.atan2(el.faceX - el.lx, el.faceZ - el.lz)) },
    spout: { x: spx, z: spz, s: sp.s, yaw: chimneyYaw(0) },
    shrine: { x: shx, z: shz, yaw: shrineYaw },
    lantern: { x: lnx, z: lnz, s: ln.s },
  }
  colliders.push({ kind: 'box', x: shx, y: CHIMNEY.top + sh.h / 2, z: shz, hx: sh.w / 2, hy: sh.h / 2, hz: sh.d / 2, ry: shrineYaw })
  colliders.push({ kind: 'cyl', x: lnx, y: CHIMNEY.top + (1.95 * ln.s) / 2, z: lnz, r: 0.48 * ln.s, hh: (1.95 * ln.s) / 2 })

  // the vents, the apron and its sign
  const ventProps: Item[] = vents.map((v) => ({ x: v.x, y: v.y, z: v.z, s: VENT_SCALE, ry: rand() * Math.PI * 2 }))
  const v0 = vents[0]
  const apron = { x: v0.x, y: v0.y - L0.y, z: v0.z, r: L0.apronR, h: L0.y }
  const [sgx, sgz] = at(L0.lx + 3.2, L0.lz + 0.6)
  const sign: Item = { x: sgx, y: groundHeight(sgx, sgz), z: sgz, ry: chimneyYaw(0) }

  const steam: SteamSource[] = [
    { x: v0.x, y: v0.y, z: v0.z, size: 1.6, rise: 3 },
    ...vents.slice(1).map((v) => ({ x: v.x, y: v.y, z: v.z, size: 1.2, rise: 3, n: 1 })),
    ...SUMMIT.plumes.map(([lx, lz]) => {
      const [x, z] = at(lx, lz)
      return { x, y: b.water, z, size: 3, rise: 6 }
    }),
  ]

  // fallen blocks at the foot (§4.7): r 6–11, behind the apron's line (local z < 6.5) so the walks in from the field
  // and the path stay open, 1 m off the spoke path's mask, clear of the ledges' columns and of each other. Lying down
  // with a corner up and the axis 0.35·rad above the ground, a block tops out at 1.35·rad: under 0.7 m, so it needs no
  // collider (§4.3: 6 in all)
  const blocks: Item[] = []
  const placed: [number, number, number][] = []
  const br = rng(44_301)
  for (let tries = 0; blocks.length < 10 && tries < 2000; tries++) {
    const a = br() * Math.PI * 2, r = 6 + br() * 5
    const rad = 0.36 + br() * 0.15, len = 1.1 + br() * 1.1, turn = br() * Math.PI
    const lx = r * Math.sin(a), lz = r * Math.cos(a)
    const reach = len / 2 + rad
    if (lz > 6.5 - reach) continue
    if (r < CHIMNEY.coreR + reach) continue
    if (LEDGES.some((l) => Math.hypot(lx - l.lx, lz - l.lz) < LEDGE_R + reach + 0.2)) continue
    if (placed.some(([px, pz, pr]) => Math.hypot(lx - px, lz - pz) < pr + reach + 0.3)) continue
    const [cx, cz] = at(lx, lz)
    let onPath = pathMask(cx, cz) > 0
    for (let k = 0; k < 12 && !onPath; k++) onPath = pathMask(cx + Math.sin(k * 0.5236) * (reach + 1), cz + Math.cos(k * 0.5236) * (reach + 1)) > 0
    if (onPath) continue
    placed.push([lx, lz, reach])
    // the prism lies along its local −x after rz = π/2 and turns by ry; shift its foot so the block is centred
    const ry = chimneyYaw(turn)
    blocks.push({
      x: cx + (len / 2) * Math.cos(ry),
      y: groundHeight(cx, cz) + rad * 0.35,
      z: cz - (len / 2) * Math.sin(ry),
      sx: rad,
      sy: len,
      sz: rad,
      rz: Math.PI / 2,
      ry,
      color: TONES[Math.floor(br() * TONES.length)],
    })
  }

  return { columns, caps, colliders, ledges, vents, ventProps, apron, sign, steam, summit, blocks }
}

let cached: Chimney | undefined
/** The chimney's parts, built on first use. */
export const chimney = (): Chimney => (cached ??= build())
