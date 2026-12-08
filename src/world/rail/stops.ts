/**
 * Where the trains stop and what stands along the line (train.md §3.3, §3.5, §4.4–4.6; FEATURES.md §2.13): Central and
 * the 11 halts, the consist, the level crossings, the footpath crossing, the diamond and the bridges. Pure (no three,
 * no React). timetable.ts re-exports STOPS and the constants; feature code reads them from there.
 *
 * Stand spots and platform heights read the rail bed, so they are computed on first read, after shape.ts has handed the
 * route its base height (stand spots are then kept until the route rebuilds its table).
 */
import { BRIDGES as BRIDGE_LIST, bedAt, HALT_RANGES, PLATFORM_H, railTable, ringLength, ringR, sOfTheta, thetaOfS, trackPoint } from './route.ts'

export const PERIOD = 480, HEADWAY = 120, TRAINS = 4, VMAX = 12, RAMP = 10, DWELL = 15

export type StopId = 'central' | 'village' | 'springs' | 'lighthouse' | 'observatory' | 'bakery' | 'castle' | 'rushmore' | 'lake' | 'mill' | 'ski' | 'library'

export interface Stop {
  id: StopId
  name: string
  hour: number
  /** poi id for the "site" second line (null for the village: spawn) */
  poi: string | null
  /** arc position of the engine's front while stopped; arr and dep are offsets from departure at Central (Central: arr 441, dep 0) */
  frontS: number
  arr: number
  dep: number
  /**
   * The boarding area in track coordinates; y is the platform top (bed + PLATFORM_H). Central's spans P1, track 1 and
   * P2 (d −6.4 … +9.6), since both faces board; the track between them is 0.95 m lower, so a y check leaves it out.
   */
  platform: { s0: number; s1: number; d0: number; d1: number; y: number }
  /** one per coach door: [x, y (the platform surface, feet), z, yaw (player convention: facing (−sin yaw, 0, −cos yaw))] */
  stands: readonly (readonly [x: number, y: number, z: number, yaw: number])[]
}

/**
 * The consist, front to back: engine 9.6 m, tender 5.4 m, three 10 m coaches, 0.45 m between cars (46.8 m in all).
 * Car i's front is `front[i]` metres behind the engine's nose. Rolling stock must match these numbers.
 */
export const CONSIST = (() => {
  const length = [9.6, 5.4, 10, 10, 10]
  const gap = 0.45
  const front: number[] = []
  let at = 0
  for (const l of length) {
    front.push(at)
    at += l + gap
  }
  return { length, gap, front, total: at - gap, coaches: [2, 3, 4], doorX: 4.2 } as const
})()
/** Metres behind the nose of car i's centre. */
export const carCentre = (i: number) => CONSIST.front[i] + CONSIST.length[i] / 2

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n

type Raw = { id: StopId; name: string; hour: number; poi: string | null; front: number; platform: readonly [number, number] }
/** train.md §3.3 (front θ) and §4.4 (platform θ). Central's platforms span θ 143–157 (§4.6). */
const RAW: readonly Raw[] = [
  { id: 'central', name: 'Codemas Central', hour: 5, poi: 'station', front: 154.78, platform: [143, 157] },
  { id: 'village', name: 'Hollyberry Village', hour: 6, poi: null, front: 198.82, platform: HALT_RANGES[0] },
  { id: 'springs', name: 'Steam Hollow', hour: 7, poi: 'springs', front: 220.58, platform: HALT_RANGES[1] },
  { id: 'lighthouse', name: 'Beacon Point', hour: 8, poi: 'lighthouse', front: 250.72, platform: HALT_RANGES[2] },
  { id: 'observatory', name: 'Starwatch Hill', hour: 9, poi: 'observatory', front: 280.8, platform: HALT_RANGES[3] },
  { id: 'bakery', name: 'Gingerbread Lane', hour: 10, poi: 'bakery', front: 310.76, platform: HALT_RANGES[4] },
  { id: 'castle', name: 'Frostgate', hour: 11, poi: 'castle', front: 328.78, platform: HALT_RANGES[5] },
  { id: 'rushmore', name: 'Granite Gap', hour: 12, poi: 'rushmore', front: 10.74, platform: HALT_RANGES[6] },
  { id: 'lake', name: 'Icemere', hour: 1, poi: 'lake', front: 28.78, platform: HALT_RANGES[7] },
  { id: 'mill', name: 'Elsewhere', hour: 2, poi: 'mill', front: 70.6, platform: HALT_RANGES[8] },
  { id: 'ski', name: 'Pinecrest', hour: 3, poi: 'ski', front: 88.76, platform: HALT_RANGES[9] },
  { id: 'library', name: 'Lantern Wood', hour: 4, poi: 'library', front: 118.74, platform: HALT_RANGES[10] },
]

/** Seconds to run D metres between stops (train.md §3.2): D/V + τ, or 2τ under Vτ. */
export const runTime = (D: number) => (D >= VMAX * RAMP ? D / VMAX + RAMP : 2 * RAMP)

const FRONT_S = RAW.map((r) => sOfTheta(r.front))
/** Arrival and departure offsets from departure at Central, in stop order. */
const TIMES = (() => {
  const arr = new Array<number>(RAW.length).fill(0)
  const dep = new Array<number>(RAW.length).fill(0)
  let t = 0
  for (let j = 1; j <= RAW.length; j++) {
    const k = j % RAW.length
    t += runTime(mod(FRONT_S[k] - FRONT_S[j - 1], L))
    arr[k] = t
    if (k !== 0) {
      t += DWELL
      dep[k] = t
    }
  }
  dep[0] = 0 // Central departs at the period boundary: 480 ≡ 0
  return { arr, dep }
})()

/** World x, z of a clock hour at r (config.ts's clockPos; kept local so this module stays pure). */
const clock = (hour: number, r: number) => [Math.sin((hour / 12) * Math.PI * 2) * r, -Math.cos((hour / 12) * Math.PI * 2) * r] as const
const facing = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(-(tx - fx), -(tz - fz))

function makeStop(r: Raw, i: number): Stop {
  const s0 = sOfTheta(r.platform[0]), s1 = sOfTheta(r.platform[1])
  const central = r.id === 'central'
  const d0 = central ? -6.4 : 1.7, d1 = central ? 9.6 : 5.2
  const midDeg = thetaOfS(s0 + mod(s1 - s0, L) / 2)
  const frontS = FRONT_S[i]
  const platform = {
    s0,
    s1,
    d0,
    d1,
    get y() {
      return bedAt(midDeg) + PLATFORM_H
    },
  }
  const stand = { x: 0, z: 0 }
  let stands: Stop['stands'] | null = null
  let standsFor: unknown = null // the route table they were built from
  return {
    id: r.id,
    name: r.name,
    hour: r.hour,
    poi: r.poi,
    frontS,
    arr: TIMES.arr[i],
    dep: TIMES.dep[i],
    platform,
    // A door at each end of each coach, on the platform 3.45 m from the centreline, facing the site (Central: the
    // concourse). Built on first read and kept (one frozen array, the same on every read) until setRailBase rebuilds
    // the route's table, so per-frame readers allocate nothing.
    get stands() {
      const table = railTable()
      if (stands && standsFor === table) return stands
      const y = platform.y
      const [tx, tz] = central ? [0, 0] : r.poi ? clock(r.hour, 330) : clock(6, 336)
      const out: (readonly [number, number, number, number])[] = []
      for (const c of CONSIST.coaches)
        for (const side of [1, -1]) {
          const s = mod(frontS - carCentre(c) + side * CONSIST.doorX, L)
          trackPoint(s, central ? -3.45 : 3.45, stand)
          out.push(Object.freeze([stand.x, y, stand.z, facing(stand.x, stand.z, tx, tz)] as const))
        }
      stands = Object.freeze(out)
      standsFor = table
      return stands
    },
  }
}

/** Central (index 0) and the 11 halts clockwise from the village, in timetable order. */
export const STOPS: readonly Stop[] = RAW.map(makeStop)

/** Halt furniture (train.md §4.4): platform mid (θ, R) and shelter centre (θ, r), in STOPS order from index 1. */
export const HALTS: readonly { stop: StopId; mid: readonly [deg: number, r: number]; shelter: readonly [deg: number, r: number]; upstream: boolean }[] = [
  { stop: 'village', mid: [192.56, 280.2], shelter: [190.6, 286.6], upstream: false },
  { stop: 'springs', mid: [214.4, 285.5], shelter: [211.68, 292.2], upstream: false },
  { stop: 'lighthouse', mid: [244.46, 282.1], shelter: [241.7, 289.5], upstream: false },
  { stop: 'observatory', mid: [274.5, 280.0], shelter: [271.7, 287.0], upstream: false },
  { stop: 'bakery', mid: [304.48, 281.0], shelter: [301.7, 287.8], upstream: false },
  { stop: 'castle', mid: [322.52, 281.9], shelter: [325.28, 289.0], upstream: true },
  { stop: 'rushmore', mid: [4.48, 281.2], shelter: [1.7, 288.1], upstream: false },
  { stop: 'lake', mid: [22.56, 283.3], shelter: [25.32, 290.7], upstream: true },
  { stop: 'mill', mid: [64.4, 285.0], shelter: [61.68, 292.2], upstream: false },
  { stop: 'ski', mid: [82.52, 282.5], shelter: [85.28, 288.9], upstream: true },
  { stop: 'library', mid: [112.36, 276.4], shelter: [115.18, 283.0], upstream: true },
]

/**
 * Level crossings with barriers and lamps, in train.md §3.5's order (crossingPhase's index). h6, the avenue in the
 * spawn sightline, has lamps only (no arms).
 */
export const CROSSINGS: readonly { id: string; deg: number; r: number; s: number; arms: boolean }[] = [
  ['h1', 30], ['h2', 60], ['h3', 90], ['h4', 120], ['h6', 180], ['h7', 210], ['h8', 240], ['h9', 270], ['h10', 300], ['h11', 330], ['h12', 0],
].map(([id, deg]) => ({ id: id as string, deg: deg as number, r: ringR(deg as number), s: sOfTheta(deg as number), arms: id !== 'h6' }))

/** The library cipher trail's footpath crossing (planks and a crossbuck, no barrier). */
export const FOOTPATH_CROSSING = { deg: 127.1, r: ringR(127.1), s: sOfTheta(127.1) } as const
/** The flat diamond with the Rushmore quarry spur. */
export const DIAMOND = { deg: 352.8, r: 281.4, s: sOfTheta(352.8) } as const
/** Bridges: centre θ, deck length and lift (train.md §4.5). Their bins keep their own ground (BRIDGE flag, deck + 3 m). */
export const BRIDGES = BRIDGE_LIST.map((b) => ({ ...b, r: ringR(b.deg), s: sOfTheta(b.deg) }))
/** Central's parked trains: tracks 2 and 3, metres outside track 1 (train.md §4.6). */
export const PARKED_TRACKS = [11.5, 21.2] as const
