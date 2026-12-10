/**
 * The lakes' two ice-fishing camps (biomes/lake.ts CAMPS) and their fishing stations (fishing.md §4).
 *
 * `camps()`: the fire, the shanties round it, a hole beside each shanty and the sled, drawn from `rng(seed · 31 + 7)`
 * in the order layout.ts has always drawn them: the fire's turn; for each shanty its angle, its turn, its hole's two
 * offsets, the hole's turn and the tip-up's turn; then the sled's turn. Each hole keeps its tip-up's turn: with
 * fishing on, every camp hole is a fishing station and the tip-ups aren't placed; with it off (production until the
 * feature ships), layout.ts puts them back where they always stood, at the hole + (0.6, 0.3).
 *
 * `campStations()`: each hole's station by the station rule. u runs from the fire through the hole (the seat is
 * 1.25 m on, away from the fire) and w is u turned a quarter left: rest = hole + 0.75u − 0.4w, butt = rest + 0.6u −
 * 0.15w, tip 1.05 m over hole + 0.1u, lantern = hole − 0.9u + 0.9w, stand = seat + 0.9u (or seat ± 0.9w, if a shanty,
 * the fire, another bucket or the camp's sled is in the way). A camp hole stands on its
 * shanty's +X side, so +w is always the side away from the shanty: the lantern goes there, and one station prop
 * (props.ts `makeFishStation`, +Z along u) serves every hole. There are no hiding spots at the camps.
 *
 * Pure and light (the biomes, shape.ts, coords.ts and the player's size), so the fishing feature can find the holes
 * without loading the sector.
 */
import { CAMPS, type Lake, lakeById, lakeDist } from '../biomes/lake'
import { rng } from '../../shape'
import { CAPSULE_R } from '../../../activity/standSpot'
import { iceY, lakeUV } from './coords'

export type CampId = 'long' | 'tarn'
type XZR = { x: number; z: number; ry: number }
/** A camp hole, with the turn of the tip-up that stands beside it while fishing is off. */
export type CampHole = XZR & { tipRy: number }
export type Camp = {
  id: CampId
  lake: Lake
  /** the seed layout.ts passes (1 for the Long Lake camp, 2 for the Tarn's) */
  seed: number
  /** the ice's height */
  y: number
  radius: number
  fire: XZR
  shanties: XZR[]
  /** one beside each shanty, in shanty order (hole k + 1 is `long-${k + 1}`) */
  holes: CampHole[]
  sled: XZR | null
}

/** Rotate a local (x, z) offset by ry (three.js +Y) and add it to a base: layout.ts's `rot`. */
const rot = (bx: number, bz: number, lx: number, lz: number, ry: number): [number, number] => [bx + lx * Math.cos(ry) + lz * Math.sin(ry), bz - lx * Math.sin(ry) + lz * Math.cos(ry)]
/** The turn whose +Z faces from (x, z) to (tx, tz): layout.ts's `yawTo`. */
const faceTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

function plan(index: number): Camp {
  const c = CAMPS[index]
  const seed = index + 1
  const L = lakeById(c.lake)
  const [cx, cz] = lakeUV(L, c.u, c.v)
  const Rc = rng(seed * 31 + 7)
  const fire = { x: cx, z: cz, ry: Rc() * 6 }
  const shanties: XZR[] = []
  const holes: CampHole[] = []
  for (let k = 0; k < c.n; k++) {
    const a = (k / c.n) * Math.PI * 2 + Rc() * 0.35 + seed
    const x = cx + Math.cos(a) * c.radius
    const z = cz + Math.sin(a) * c.radius
    const ry = faceTo(x, z, cx, cz) + (Rc() - 0.5) * 0.4
    shanties.push({ x, z, ry })
    const lx = 1.9 + Rc() * 0.6
    const lz = 0.8 - Rc() * 1.6
    const [hx, hz] = rot(x, z, lx, lz, ry)
    // the hole's turn, then the tip-up's (in that order)
    holes.push({ x: hx, z: hz, ry: Rc() * 6, tipRy: Rc() * 6 })
  }
  let sled: XZR | null = null
  for (let k = 0; k < 6; k++) {
    const [sx, sz] = rot(cx, cz, c.radius + 2.6, 0, seed + k * 1.05)
    if (lakeDist(L, sx, sz) > -1.5) continue
    sled = { x: sx, z: sz, ry: Rc() * 6 }
    break
  }
  return { id: c.lake as CampId, lake: L, seed, y: iceY(L), radius: c.radius, fire, shanties, holes, sled }
}

let campCache: Camp[] | null = null
/** Both camps (computed once): the Long Lake camp, then the Tarn's. */
export function camps(): Camp[] {
  return (campCache ??= CAMPS.map((_c, i) => plan(i)))
}

/** The shanty's collider box (layout.ts `boxC`): half extents along its local x and z. */
export const SHANTY_HALF = { x: 1.08, z: 1.42 }
/** The bucket seat's collider (fishing.md §4) and its top above the ice. */
export const BUCKET = { r: 0.22, hh: 0.2, top: 0.38 }
/** Each seat's keep-out in layout.ts, so drifts and ice litter don't land on it. */
export const SEAT_KEEP = 1.6

export type CampStation = {
  id: string
  camp: CampId
  /** world: the hole's centre, the ice height */
  x: number
  y: number
  z: number
  /** the station prop's turn (+Z along u) */
  ry: number
  seat: [number, number]
  rest: [number, number]
  butt: [number, number]
  tip: [number, number]
  lantern: [number, number]
  stand: [number, number]
  /** golden odds multiplier: double at the Tarn, the reward for the trek */
  golden: number
}

/** Distance from (x, z) to a shanty's box (0 inside). */
export function shantyGap(s: XZR, x: number, z: number): number {
  const dx = x - s.x, dz = z - s.z
  const c = Math.cos(s.ry), sn = Math.sin(s.ry)
  // world → shanty local (inverse of rot): lx along (cos, −sin), lz along (sin, cos)
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c
  const ox = Math.max(0, Math.abs(lx) - SHANTY_HALF.x), oz = Math.max(0, Math.abs(lz) - SHANTY_HALF.z)
  return Math.hypot(ox, oz)
}

/** The camp sled's footprint in its own frame: props.ts `makeSled(false)` with its cargo and the pull handle. */
export const SLED_BOX = { x0: -0.36, x1: 0.39, z0: -0.8, z1: 1.8 }
/**
 * Distance from (x, z) to a sled's footprint (0 inside). The sled has no collider, so the stand-spot probe can't see
 * it: a station keeps its stand spot clear by this instead.
 */
export function sledGap(s: XZR, x: number, z: number): number {
  const dx = x - s.x, dz = z - s.z
  const c = Math.cos(s.ry), sn = Math.sin(s.ry)
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c
  const ox = Math.max(0, SLED_BOX.x0 - lx, lx - SLED_BOX.x1), oz = Math.max(0, SLED_BOX.z0 - lz, lz - SLED_BOX.z1)
  return Math.hypot(ox, oz)
}

let stationCache: CampStation[] | null = null
/** Every camp hole's station, Long Lake camp first (long-1..5, tarn-1..3), computed once. */
export function campStations(): CampStation[] {
  if (stationCache) return stationCache
  const out: CampStation[] = []
  for (const camp of camps()) {
    const seats = camp.holes.map((h) => {
      const l = Math.hypot(h.x - camp.fire.x, h.z - camp.fire.z) || 1
      return [h.x + ((h.x - camp.fire.x) / l) * 1.25, h.z + ((h.z - camp.fire.z) / l) * 1.25] as [number, number]
    })
    camp.holes.forEach((h, k) => {
      const l = Math.hypot(h.x - camp.fire.x, h.z - camp.fire.z) || 1
      const u = [(h.x - camp.fire.x) / l, (h.z - camp.fire.z) / l]
      const w = [-u[1], u[0]]
      const at = (a: number, b: number, from: readonly number[] = [h.x, h.z]): [number, number] => [from[0] + a * u[0] + b * w[0], from[1] + a * u[1] + b * w[1]]
      const seat = seats[k]
      const rest = at(0.75, -0.4)
      // stand up behind the seat; if a shanty, the fire, another bucket or the sled is in the way, to one side of it
      const free = (p: [number, number]) =>
        camp.shanties.every((s) => shantyGap(s, p[0], p[1]) > 0.5) &&
        Math.hypot(p[0] - camp.fire.x, p[1] - camp.fire.z) > 0.36 + 0.5 &&
        seats.every((q, j) => j === k || Math.hypot(p[0] - q[0], p[1] - q[1]) > BUCKET.r + 0.5) &&
        (!camp.sled || sledGap(camp.sled, p[0], p[1]) > CAPSULE_R)
      const stand = [at(0.9, 0, seat), at(0, 0.9, seat), at(0, -0.9, seat)].find(free) ?? at(0.9, 0, seat)
      out.push({
        id: `${camp.id}-${k + 1}`,
        camp: camp.id,
        x: h.x,
        y: camp.y,
        z: h.z,
        ry: Math.atan2(u[0], u[1]),
        seat,
        rest,
        butt: at(0.6, -0.15, rest),
        tip: at(0.1, 0),
        lantern: at(-0.9, 0.9),
        stand,
        golden: camp.id === 'tarn' ? 2 : 1,
      })
    })
  }
  return (stationCache = out)
}
