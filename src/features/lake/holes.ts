/**
 * The fishable holes (fishing.md §4 "Fishable holes"). The POI corner's stations are given in the POI's frame (+z toward
 * the tree), where Lake.tsx draws their props; `fishingHoles()` turns them into world space for the session, prompts and
 * remote views. The long and tarn camps' holes come from the sector's camp plan (world/sectors/lake/camps.ts, pure and
 * light), which the sector's layout draws from too.
 */
import { clockPos, faceTreeYaw } from '../../lib/config'
import { groundHeight } from '../../world/shape'
import { BUCKET, campStations } from '../../world/sectors/lake/camps'

/** The lake POI's clock hour, and its ice height in the POI frame (Lake.tsx's ICE.y). */
const HOUR = 1
export const POI_ICE_Y = 0.06

export type Station = {
  id: string
  /** POI-local x, z: the hole's centre, the seat, the forked rod rest, the resting rod's butt and tip, the lantern pole. */
  hole: readonly [number, number]
  seat: readonly [number, number]
  /** The seat's top above the ice (the stool 0.48, an upturned bucket 0.38). */
  seatTop: number
  rest: readonly [number, number]
  butt: readonly [number, number]
  tip: readonly [number, number]
  lantern: readonly [number, number]
  /** Where you stand up: seat + 0.9u (u from the hole to the seat). */
  stand: readonly [number, number]
  /** The seat is a new upturned bucket (drawn by Lake.tsx with a collider) rather than the old stool. */
  bucket: boolean
}

/**
 * The POI corner's three stations. poi-1 keeps today's props (the stool, the forked stick at FISH + (0.75, −0.4), the
 * static rod's ends); poi-2 and poi-3 follow the station rule from the old tip-up holes: seat = hole + 1.25u,
 * rest = hole + 0.75u − 0.4w, butt = rest + 0.6u − 0.15w, tip 1.05 m above hole + 0.1u, lantern = hole − 0.9u ± 0.9w on the
 * side away from the hiding spots, with w = u turned a quarter left.
 */
export const POI_STATIONS: readonly Station[] = (() => {
  const station = (id: string, hole: [number, number], seat: [number, number], side: 1 | -1): Station => {
    const dx = seat[0] - hole[0]
    const dz = seat[1] - hole[1]
    const l = Math.hypot(dx, dz)
    const u = [dx / l, dz / l]
    const w = [-u[1], u[0]]
    const at = (a: number, b: number, from = hole): [number, number] => [from[0] + a * u[0] + b * w[0], from[1] + a * u[1] + b * w[1]]
    const rest = at(0.75, -0.4)
    return { id, hole, seat, seatTop: 0.38, rest, butt: at(0.6, -0.15, rest), tip: at(0.1, 0), lantern: at(-0.9, 0.9 * side), stand: at(0.9, 0, seat), bucket: true }
  }
  const FISH: [number, number] = [12, -19]
  const p1Seat: [number, number] = [13.0, -18.65]
  const l1 = Math.hypot(p1Seat[0] - FISH[0], p1Seat[1] - FISH[1])
  const u1 = [(p1Seat[0] - FISH[0]) / l1, (p1Seat[1] - FISH[1]) / l1]
  const rest1: [number, number] = [FISH[0] + 0.75, FISH[1] - 0.4]
  return [
    {
      id: 'poi-1',
      hole: FISH,
      seat: p1Seat,
      seatTop: 0.48,
      rest: rest1,
      butt: [rest1[0] + 0.6, rest1[1] - 0.15],
      tip: [FISH[0] - 0.1, FISH[1] + 0.05],
      lantern: [11.4, -20.1],
      stand: [p1Seat[0] + 0.9 * u1[0], p1Seat[1] + 0.9 * u1[1]],
      bucket: false,
    },
    station('poi-2', [15.2, -17.4], [16.4, -17.0], -1),
    station('poi-3', [9.6, -21.8], [8.4, -21.5], 1),
  ]
})()

/** The chalkboard by the rope fence (POI frame), facing the rink: Lake.tsx draws the board, the feature its live text. */
export const CHALK = { x: 6.2, z: -12.6, yaw: -0.5, textY: 0.98 }

export type FishHole = {
  id: string
  cluster: 'poi' | 'long' | 'tarn'
  /** World: the hole's centre on the ice. */
  x: number
  y: number
  z: number
  /** World x, z of the seat, the seat top's height, and the yaw that faces the hole from the seat. */
  seat: [number, number]
  seatY: number
  face: number
  /** World x, z to stand up at. */
  stand: [number, number]
  /** The resting rod's butt and tip (world), hidden while someone fishes here. */
  butt: [number, number, number]
  tip: [number, number, number]
  /** The lantern pole's foot (world x, z). */
  lantern: [number, number]
  /** Golden odds multiplier (the tarn's holes 2). */
  golden: number
}

/** POI frame → world: the POI's centre at its ground height, turned by faceTreeYaw (three.js +y rotation). */
export function poiToWorld(lx: number, lz: number): [number, number] {
  const [cx, cz] = clockPos(HOUR)
  const yaw = faceTreeYaw(HOUR)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [cx + lx * c + lz * s, cz - lx * s + lz * c]
}
export function poiBaseY(): number {
  const [cx, cz] = clockPos(HOUR)
  return groundHeight(cx, cz)
}

/** Yaw that faces from a to b (forward = (−sin yaw, 0, −cos yaw)). */
export const yawTo = (ax: number, az: number, bx: number, bz: number): number => Math.atan2(-(bx - ax), -(bz - az))

let cache: FishHole[] | null = null
/** Every fishable hole in world space (computed once). */
export function fishingHoles(): FishHole[] {
  if (cache) return cache
  const base = poiBaseY()
  const ice = base + POI_ICE_Y
  const poi = POI_STATIONS.map((st): FishHole => {
    const [x, z] = poiToWorld(st.hole[0], st.hole[1])
    const seat = poiToWorld(st.seat[0], st.seat[1])
    const butt = poiToWorld(st.butt[0], st.butt[1])
    const tip = poiToWorld(st.tip[0], st.tip[1])
    return {
      id: st.id,
      cluster: 'poi' as const,
      x,
      y: ice,
      z,
      seat,
      seatY: ice + st.seatTop,
      face: yawTo(seat[0], seat[1], x, z),
      stand: poiToWorld(st.stand[0], st.stand[1]),
      butt: [butt[0], ice + 0.12, butt[1]],
      tip: [tip[0], ice + 1.05, tip[1]],
      lantern: poiToWorld(st.lantern[0], st.lantern[1]),
      golden: 1,
    }
  })
  // the camps' holes (P1), in world space already: long-1..5, then tarn-1..3 at double golden odds
  const camp = campStations().map(
    (st): FishHole => ({
      id: st.id,
      cluster: st.camp,
      x: st.x,
      y: st.y,
      z: st.z,
      seat: st.seat,
      seatY: st.y + BUCKET.top,
      face: yawTo(st.seat[0], st.seat[1], st.x, st.z),
      stand: st.stand,
      butt: [st.butt[0], st.y + 0.12, st.butt[1]],
      tip: [st.tip[0], st.y + 1.05, st.tip[1]],
      lantern: st.lantern,
      golden: st.golden,
    }),
  )
  // the POI's holes first: a remote fisher names its hole by index, and poi-1..3 keep 0..2
  cache = [...poi, ...camp]
  return cache
}

export const holeById = (id: string): FishHole | undefined => fishingHoles().find((h) => h.id === id)

/** The clusters' centres and reach, for the lazy-load radius and the hole dressing's draw distance. */
export function clusters(): { x: number; z: number; r: number }[] {
  const [x, z] = poiToWorld(12.3, -19.4)
  const out = [{ x, z, r: 4 }]
  for (const id of ['long', 'tarn'] as const) {
    const hs = campStations().filter((st) => st.camp === id)
    const cx = hs.reduce((a, st) => a + st.x, 0) / hs.length
    const cz = hs.reduce((a, st) => a + st.z, 0) / hs.length
    const r = Math.max(...hs.map((st) => Math.hypot(st.x - cx, st.z - cz))) + 2
    out.push({ x: cx, z: cz, r })
  }
  return out
}
