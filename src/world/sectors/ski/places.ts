/**
 * The built places of the ski sector outside the lodge: the resort gateway over the path with lamps and
 * bunting, the first-aid hut (with its St. Bernard, see alive.tsx), the mid-mountain hut with a fondue
 * picnic, the summit station (summit hut with a sun deck, giant thermometer, peak sign, telescope, summit
 * cross), avalanche fences on the ridge, and a lost glove on a lift tower.
 */
import { groundHeight } from '../../shape'
import { buildProp, type Part } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { ALM, JUMP, LIFT, SUMMIT } from '../biomes/ski'
import { bays, type Layer, makeBag, postBays, put } from './bag'
import { ball, both, box, C, cone, cyl, rod } from './parts'
import { AID, ARCH, HUT, hutChimney, hutParts } from './structures'
import { DEG, frameAt, lowestDrawn, minGround, P, yawDown } from './layout'
import { drawnTop } from './groomedCells'
import type { SignText } from './park'

/** The toboggan box's legs (props.ts tobogganBoxProp), local x and z. */
const TOBOGGAN_LEGS = [[0.55, 0.25], [0.55, -0.25], [-0.55, 0.25], [-0.55, -0.25]] as const

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Props

const SHUT = { w: 10, d: 7, wall: 3.3 }
/** The summit hut with its sun deck in front (+Z): railing, a big glazed front, chimney. */
export const summitHutProp = lazy(() => {
  const parts: Part[] = hutParts({ ...SHUT, wallColor: C.wood, roofColor: '#3f2a1f', trim: C.woodDark, door: C.shutter, chimney: true })
  const z0 = SHUT.d / 2, z1 = z0 + 6.5
  parts.push(box([SHUT.w + 3, 0.3, z1 - z0], C.woodLight, [0, 0.3, (z0 + z1) / 2]))
  for (let x = -SHUT.w / 2 - 1.2; x <= SHUT.w / 2 + 1.3; x += 2.3) parts.push(box([0.2, 0.6, 0.2], C.woodDark, [x, 0.1, z1 - 0.2]))
  parts.push(box([SHUT.w + 3, 0.1, 0.1], C.woodDark, [0, 1.5, z1 - 0.1]))
  parts.push(box([SHUT.w + 3, 0.08, 0.08], C.woodDark, [0, 1.05, z1 - 0.1]))
  for (const s of [-1, 1]) {
    parts.push(box([0.1, 0.1, z1 - z0], C.woodDark, [s * (SHUT.w / 2 + 1.45), 1.5, (z0 + z1) / 2]))
    for (let z = z0 + 0.6; z < z1; z += 1.2) parts.push(box([0.08, 1.0, 0.08], C.woodDark, [s * (SHUT.w / 2 + 1.45), 1.05, z]))
  }
  for (let x = -SHUT.w / 2 - 1.2; x <= SHUT.w / 2 + 1.3; x += 0.9) parts.push(box([0.07, 1.0, 0.07], C.woodDark, [x, 1.05, z1 - 0.1]))
  // steps down from the deck
  for (let k = 0; k < 3; k++) parts.push(box([2.2, 0.16, 0.4], C.woodLight, [SHUT.w / 2 - 1.2, 0.3 - k * 0.15, z1 + 0.2 + k * 0.4]))
  // a balcony flower box and a hanging sign board
  parts.push(box([3.2, 0.25, 0.3], C.red, [-SHUT.w * 0.25, 0.4 + 1.08, SHUT.d / 2 + 0.2]))
  parts.push(box([2.6, 0.7, 0.1], C.woodDark, [SHUT.w * 0.18, 0.4 + SHUT.wall + 0.55, SHUT.d / 2 + 0.25]))
  parts.push(box([2.3, 0.45, 0.04], C.cream, [SHUT.w * 0.18, 0.4 + SHUT.wall + 0.55, SHUT.d / 2 + 0.31]))
  return buildProp(parts)
})
const SUMMIT_HUT_CHIMNEY = hutChimney(SHUT.w, SHUT.d, SHUT.wall)

/** A giant thermometer on a post: white board, red column, bulb, ticks, a sun on top. */
export const thermometerProp = lazy(() => {
  const parts: Part[] = [box([1.4, 0.4, 1.0], C.concrete, [0, 0.1, 0]), box([1.0, 6.4, 0.3], C.white, [0, 3.5, 0]), box([0.22, 4.6, 0.06], '#f3d6d6', [0, 3.9, 0.17])]
  parts.push(box([0.16, 3.1, 0.08], C.red, [0, 3.15, 0.2]))
  parts.push(ball([0.34, 0.34, 0.18], C.red, [0, 1.35, 0.2]))
  for (let i = 0; i < 9; i++) parts.push(box([i % 2 ? 0.2 : 0.34, 0.05, 0.04], C.black, [0.27, 1.9 + i * 0.5, 0.17]))
  parts.push(cyl(0.55, 0.12, C.yellow, [0, 7.1, 0], [Math.PI / 2, 0, 0], 12))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    parts.push(box([0.12, 0.38, 0.06], C.orange, [Math.cos(a) * 0.82, 7.1 + Math.sin(a) * 0.82, 0], [0, 0, a - Math.PI / 2]))
  }
  parts.push(box([1.1, 0.08, 0.4], C.white, [0, 6.75, 0]))
  return buildProp(parts)
})

/** The peak sign: two logs and a carved board under a little roof (text drawn separately), facing +Z. */
export const peakSignProp = lazy(() =>
  buildProp([
    box([5.6, 1.1, 1.4], C.rockDark, [0, -0.15, 0]),
    ...both((s) => [cyl(0.2, 3.8, C.wood, [s * 2.3, 1.9, 0], [0, 0, 0], 7)]),
    box([4.9, 1.5, 0.2], C.woodDark, [0, 2.6, 0]),
    box([4.6, 1.25, 0.06], '#c9915f', [0, 2.6, 0.12]),
    box([5.4, 0.14, 1.0], '#4b3326', [0, 3.62, 0], [0, 0, 0]),
    box([5.5, 0.16, 1.05], C.snow, [0, 3.74, 0]),
    box([0.5, 0.5, 0.05], C.red, [-1.95, 2.6, 0.16], [0, 0, Math.PI / 4]),
  ]),
)

/** A coin-op viewing telescope on a post, looking along +Z. */
export const telescopeProp = lazy(() =>
  buildProp([
    cyl(0.25, 0.15, C.steelDark, [0, 0.07, 0], [0, 0, 0], 8),
    cyl(0.07, 1.05, C.steelDark, [0, 0.6, 0], [0, 0, 0], 6),
    box([0.56, 0.1, 0.12], C.steelDark, [0, 1.12, 0]),
    ...both((s) => [box([0.06, 0.3, 0.1], C.steelDark, [s * 0.26, 1.25, 0])]),
    box([0.42, 0.34, 0.5], C.blue, [0, 1.35, 0.02], [-0.12, 0, 0]),
    ...both((s) => [cyl(0.1, 0.36, C.blue, [s * 0.11, 1.38, 0.35], [Math.PI / 2 - 0.12, 0, 0], 8), cyl(0.07, 0.04, C.glass, [s * 0.11, 1.4, 0.54], [Math.PI / 2 - 0.12, 0, 0], 8)]),
    box([0.16, 0.12, 0.05], C.yellow, [0, 1.3, -0.25]),
  ]),
)

/** A summit cross on a stone cairn, with a little roof and the summit-book box. */
export const summitCrossProp = lazy(() => {
  const parts: Part[] = []
  const stones: [number, number, number, number][] = [
    [0, 0.3, 0, 1.2],
    [0.9, 0.2, 0.5, 0.7],
    [-0.8, 0.25, 0.4, 0.8],
    [0.3, 0.2, -0.9, 0.75],
    [-0.4, 0.8, -0.2, 0.7],
    [0.3, 1.0, 0.3, 0.55],
  ]
  stones.forEach(([x, y, z, s], i) => parts.push(ball([s, s * 0.7, s], i % 2 ? C.rock : C.rockLight, [x, y, z], [0, i, 0], 0)))
  parts.push(box([0.3, 6.2, 0.3], C.woodDark, [0, 3.9, 0]))
  parts.push(box([2.8, 0.28, 0.3], C.woodDark, [0, 5.4, 0]))
  parts.push(box([0.9, 0.08, 0.5], C.steelDark, [0, 7.05, 0], [0, 0, 0.35]))
  parts.push(box([0.9, 0.08, 0.5], C.steelDark, [0, 7.05, 0], [0, 0, -0.35]))
  parts.push(box([0.3, 0.3, 0.2], '#c9a14a', [0, 2.2, 0.25]))
  parts.push(ball(0.16, '#ffd36b', [0, 6.95, 0.2], [0, 0, 0], 1, { glow: true, intensity: 1.5 }))
  return buildProp(parts)
})

/** The fondue picnic: a picnic table with a red-checked cloth, a pot over a flame, bread and forks. */
export const fondueProp = lazy(() => {
  const parts: Part[] = [
    box([2.0, 0.07, 0.85], C.woodLight, [0, 0.76, 0]),
    box([2.0, 0.06, 0.3], C.woodLight, [0, 0.45, 0.68]),
    box([2.0, 0.06, 0.3], C.woodLight, [0, 0.45, -0.68]),
    ...both((s) => [box([0.07, 0.95, 0.07], C.woodDark, [s * 0.8, 0.42, 0.3], [0.55, 0, 0]), box([0.07, 0.95, 0.07], C.woodDark, [s * 0.8, 0.42, -0.3], [-0.55, 0, 0]), box([0.07, 0.07, 1.7], C.woodDark, [s * 0.8, 0.4, 0])]),
  ]
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 4; j++) parts.push(box([0.26, 0.012, 0.23], (i + j) % 2 ? C.red : C.white, [-0.91 + i * 0.26, 0.8, -0.345 + j * 0.23]))
  parts.push(box([2.12, 0.18, 0.02], C.red, [0, 0.72, 0.47]))
  parts.push(box([2.12, 0.18, 0.02], C.red, [0, 0.72, -0.47]))
  parts.push(cyl(0.2, 0.18, '#8c2a1e', [0, 1.02, 0], [0, 0, 0], 10, 0.85))
  parts.push(cyl(0.17, 0.02, '#f2cf6a', [0, 1.11, 0], [0, 0, 0], 10))
  parts.push(cyl(0.16, 0.12, C.black, [0, 0.87, 0], [0, 0, 0], 6))
  parts.push(cone(0.07, 0.12, '#ff8a2a', [0, 0.89, 0], [0, 0, 0], 5, { glow: true, intensity: 3 }))
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    parts.push(rod([Math.cos(a) * 0.12, 1.08, Math.sin(a) * 0.12], [Math.cos(a) * 0.45, 1.28, Math.sin(a) * 0.45], 0.008, C.steelLight, 3))
  }
  for (let i = 0; i < 7; i++) parts.push(box([0.07, 0.07, 0.07], '#d9a55a', [0.5 + (i % 3) * 0.1, 0.84, 0.15 + Math.floor(i / 3) * 0.1], [0, i, 0]))
  parts.push(cyl(0.05, 0.3, '#3d6b3a', [-0.6, 0.95, -0.1], [0, 0, 0], 6))
  return buildProp(parts)
})

/** A sun umbrella on a weighted base. */
export const umbrellaProp = lazy(() =>
  buildProp([cyl(0.3, 0.12, C.concrete, [0, 0.06, 0], [0, 0, 0], 8), cyl(0.04, 2.6, C.white, [0, 1.3, 0], [0, 0, 0], 5), cone(1.5, 0.6, C.red, [0, 2.45, 0], [0, 0, 0], 8), cone(1.52, 0.1, C.white, [0, 2.12, 0], [0, 0, 0], 8)]),
)

/** A red mitten (the lost glove). */
export const gloveProp = lazy(() =>
  buildProp([box([0.13, 0.2, 0.06], C.red, [0, 0, 0]), box([0.06, 0.09, 0.05], C.red, [0.085, 0.02, 0.01], [0, 0, -0.5]), box([0.15, 0.06, 0.07], C.white, [0, -0.12, 0])]),
)

/** A flag mast with a first-aid flag. */
export const aidFlagProp = lazy(() =>
  buildProp([cyl(0.06, 6.2, C.steelLight, [0, 3.1, 0], [0, 0, 0], 6), box([0.03, 1.0, 1.5], C.white, [0, 5.5, 0.8]), box([0.035, 0.24, 0.8], C.red, [0, 5.5, 0.8]), box([0.035, 0.7, 0.26], C.red, [0, 5.5, 0.8])]),
)

/** A stacked woodpile under a lean-to roof. */
export const woodpileProp = lazy(() => {
  const parts: Part[] = []
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 7; i++) parts.push(cyl(0.13, 0.9, i % 2 ? '#8a5a36' : '#a06a40', [-1.1 + i * 0.33 + (row % 2) * 0.16, 0.14 + row * 0.25, 0], [Math.PI / 2, 0, 0], 6))
  for (const x of [-1.4, 1.4]) parts.push(box([0.12, 1.6, 0.12], C.woodDark, [x, 0.8, -0.4]))
  parts.push(box([3.2, 0.1, 1.4], '#4b3326', [0, 1.62, 0], [0.25, 0, 0]))
  parts.push(box([3.2, 0.12, 1.4], C.snow, [0, 1.72, 0], [0.25, 0, 0]))
  return buildProp(parts)
})

/** Trail stake for the snowshoe loop: a wooden stake with an orange tip. */
export const stakeProp = lazy(() => buildProp([cyl(0.05, 1.5, C.woodLight, [0, 0.7, 0], [0, 0, 0], 5), cyl(0.055, 0.3, C.pink, [0, 1.35, 0], [0, 0, 0], 5)]))

// ---------------------------------------------------------------------------------------------------------
// Layout

export type Spot3 = { x: number; y: number; z: number }

export const placesData = lazy((): Layer & { texts: SignText[]; chimneys: Spot3[]; dog: Spot3 & { yaw: number }; glove: Spot3; ibex: (Spot3 & { yaw: number })[] } => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const texts: SignText[] = []
  const chimneys: Spot3[] = []
  const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

  // --- the resort gateway over the path, lamps, bunting, a welcome map and benches ---
  {
    const x = 116, z = 0, yaw = -Math.PI / 2
    const y = Math.min(groundHeight(x, z - ARCH.half), groundHeight(x, z + ARCH.half)) - 0.15
    put(b, 'arch', { x, y, z, ry: yaw })
    for (const s of [-1, 1]) colliders.push({ kind: 'box', x, y: y + 4, z: z + s * ARCH.half, hx: 1.0, hy: 4, hz: 1.0 })
    texts.push({ text: 'PINE PEAK', x: x - 0.13, y: y + ARCH.boardY + 0.12, z, yaw, size: 1.25, color: '#fff3d6' })
  }
  for (let r = 128, i = 0; r <= 256; r += 21, i++) {
    const p = P(r, i % 2 ? 3.9 : -3.9)
    put(b, 'lamp', { x: p.x, y: p.y - 0.1, z: p.z, ry: i })
  }
  // a pair of lamps where the path reaches the lodge's forecourt
  for (const s of [-1, 1]) {
    const p = P(274, s * 3.9)
    put(b, 'lamp', { x: p.x, y: p.y - 0.1, z: p.z, ry: s })
  }
  for (const s of [-1, 1]) {
    const pts: [number, number][] = []
    for (let r = 121; r <= 161; r += 10) {
      const p = P(r, s * 4.8)
      pts.push([p.x, p.z])
    }
    postBays(b, 'bunting', pts, 5, groundHeight)
  }
  {
    const p = P(127, 8.5)
    put(b, 'mapboard', { x: p.x, y: p.y - 0.1, z: p.z, ry: face(p.x, p.z, 110, 0) })
  }
  const bench = (r: number, lat: number, tr: number, tlat: number) => {
    const p = P(r, lat), t = P(tr, tlat)
    put(b, 'bench', { x: p.x, y: p.y - 0.06, z: p.z, ry: face(p.x, p.z, t.x, t.z) })
  }
  bench(141, -8.5, 141, 0)
  bench(169, 9, 169, 0)
  bench(212, -8, 212, 0)
  bench(234, 9, 234, 0)
  {
    const p = P(151, 14)
    put(b, 'picnic', { x: p.x, y: p.y - 0.05, z: p.z, ry: 0.4 })
  }

  // --- the first-aid hut by the runs' foot, flag, akja, toboggan box (the St. Bernard: alive.tsx) ---
  let dog = { x: 0, y: 0, z: 0, yaw: 0 }
  {
    const p = P(350, 76)
    const yaw = face(p.x, p.z, 330, 10)
    const y = minGround(p.x, p.z, 3.6) - 0.15
    put(b, 'aidhut', { x: p.x, y, z: p.z, ry: yaw })
    colliders.push({ kind: 'box', x: p.x, y: y + 2, z: p.z, hx: AID.w / 2 + 0.2, hy: 2, hz: AID.d / 2 + 0.2, ry: yaw })
    const f = frameAt(p.x, p.z, yaw)
    const at = (lx: number, lz: number) => {
      const [x, z] = f(lx, lz)
      return { x, z, y: groundHeight(x, z) }
    }
    const fl = at(-4.2, 2.4)
    put(b, 'aidflag', { x: fl.x, y: fl.y - 0.1, z: fl.z, ry: yaw })
    const ak = at(3.35, -0.6)
    put(b, 'akja', { x: ak.x, y: ak.y - 0.05, z: ak.z, ry: yaw - Math.PI / 2 })
    const tb = at(-1.6, 3.6)
    put(b, 'toboggan', { x: tb.x, y: tb.y - 0.05, z: tb.z, ry: yaw })
    const wp = at(0, -3.6)
    put(b, 'woodpile', { x: wp.x, y: wp.y - 0.05, z: wp.z, ry: yaw + Math.PI })
    const dg = at(1.4, 3.3)
    dog = { x: dg.x, y: dg.y, z: dg.z, yaw: yaw + 0.5 }
  }

  // --- the mid-mountain hut on its terrace: fondue picnic, benches, rack, sleds, loungers ---
  {
    const p = P(ALM.r, ALM.lat)
    const yaw = yawDown(p.x, p.z) - 0.25
    const y = minGround(p.x, p.z, 3.6) - 0.1
    put(b, 'hut', { x: p.x, y, z: p.z, ry: yaw })
    colliders.push({ kind: 'box', x: p.x, y: y + 2, z: p.z, hx: HUT.w / 2 + 0.2, hy: 2, hz: HUT.d / 2 + 0.2, ry: yaw })
    const f = frameAt(p.x, p.z, yaw)
    const at = (lx: number, lz: number) => {
      const [x, z] = f(lx, lz)
      return { x, z, y: groundHeight(x, z) }
    }
    const c = hutChimney(HUT.w, HUT.d, HUT.wall)
    const [cx, cz] = f(c[0], c[2])
    chimneys.push({ x: cx, y: y + c[1], z: cz })
    const fo = at(0.8, 5.4)
    put(b, 'fondue', { x: fo.x, y: fo.y - 0.05, z: fo.z, ry: yaw + 0.15 })
    colliders.push({ kind: 'box', x: fo.x, y: fo.y + 0.4, z: fo.z, hx: 1.0, hy: 0.4, hz: 0.9, ry: yaw + 0.15 })
    const b1 = at(-3.4, 4.2)
    put(b, 'bench', { x: b1.x, y: b1.y - 0.05, z: b1.z, ry: yaw })
    const lg = at(3.6, 6.5)
    put(b, 'lounger', { x: lg.x, y: lg.y - 0.03, z: lg.z, ry: yaw + 0.3 })
    const lg2 = at(4.8, 5.8)
    put(b, 'lounger', { x: lg2.x, y: lg2.y - 0.03, z: lg2.z, ry: yaw + 0.5 })
    const rk = at(-4.4, 1.0)
    put(b, 'skirack', { x: rk.x, y: rk.y - 0.05, z: rk.z, ry: yaw + Math.PI / 2 })
    const sl = at(-3.0, 6.6)
    put(b, 'sled', { x: sl.x, y: sl.y, z: sl.z, ry: yaw + 1.2 })
    const um = at(2.2, 4.0)
    put(b, 'umbrella', { x: um.x, y: um.y - 0.05, z: um.z })
    const wp = at(4.6, -1.0)
    put(b, 'woodpile', { x: wp.x, y: wp.y - 0.05, z: wp.z, ry: yaw - Math.PI / 2 })
  }

  // --- the summit: hut with sun deck, thermometer, peak sign, telescope, cross, windsock, racks ---
  {
    const hx = SUMMIT.x + 6, hz = SUMMIT.z - 16, yaw = -Math.PI / 2
    const y = minGround(hx, hz, 5) - 0.15
    put(b, 'summithut', { x: hx, y, z: hz, ry: yaw })
    colliders.push({ kind: 'box', x: hx, y: y + 2.2, z: hz, hx: SHUT.d / 2 + 0.2, hy: 2.2, hz: SHUT.w / 2 + 0.2 })
    colliders.push({ kind: 'box', x: hx - SHUT.d / 2 - 3.25, y: y + 0.225, z: hz, hx: 3.25, hy: 0.225, hz: SHUT.w / 2 + 1.5 })
    const f = frameAt(hx, hz, yaw)
    const [cx, cz] = f(SUMMIT_HUT_CHIMNEY[0], SUMMIT_HUT_CHIMNEY[2])
    chimneys.push({ x: cx, y: y + SUMMIT_HUT_CHIMNEY[1], z: cz })
    const deckY = y + 0.45
    const deck: [number, number, string, number][] = [
      [-4.2, 6.0, 'lounger', 0.2],
      [-2.6, 6.2, 'lounger', -0.1],
      [3.4, 6.1, 'lounger', 0.15],
      [-0.6, 5.2, 'umbrella', 0],
      [1.6, 5.0, 'picnic', 0],
    ]
    for (const [lx, lz, key, r] of deck) {
      const [x, z] = f(lx, lz)
      put(b, key, { x, y: deckY, z, ry: yaw + r })
    }
    const at = (x: number, z: number, lift = 0) => ({ x, z, y: groundHeight(x, z) + lift })
    const th = at(SUMMIT.x - 8, SUMMIT.z - 26)
    put(b, 'thermometer', { x: th.x, y: th.y - 0.15, z: th.z, ry: yaw })
    colliders.push({ kind: 'cyl', x: th.x, y: th.y + 2, z: th.z, r: 0.7, hh: 2 })
    const ps = at(SUMMIT.x - 11, SUMMIT.z - 8)
    put(b, 'peaksign', { x: ps.x, y: ps.y - 0.2, z: ps.z, ry: yaw })
    colliders.push({ kind: 'box', x: ps.x, y: ps.y + 1.5, z: ps.z, hx: 0.6, hy: 1.5, hz: 2.8 })
    // two set lines to the right of the red diamond (local +X is world +Z here), inside the plate
    texts.push({ text: 'PINE PEAK\n2412 m', x: ps.x - 0.2, y: ps.y - 0.2 + 2.6, z: ps.z + 0.4, yaw, size: 0.44, color: '#3a2414', maxWidth: 3.6 })
    const ts = at(SUMMIT.x - 12.5, SUMMIT.z - 15)
    put(b, 'telescope', { x: ts.x, y: ts.y - 0.05, z: ts.z, ry: yaw + 0.15 })
    const cr = at(SUMMIT.x + 17, SUMMIT.z + 7)
    put(b, 'summitcross', { x: cr.x, y: cr.y - 0.3, z: cr.z, ry: yaw })
    colliders.push({ kind: 'cyl', x: cr.x, y: cr.y + 1, z: cr.z, r: 1.3, hh: 1.2 })
    const ws = at(SUMMIT.x + 9, SUMMIT.z + 14)
    put(b, 'windsock', { x: ws.x, y: ws.y - 0.1, z: ws.z, ry: 2.4 })
    for (const [dx, dz, key, ry] of [
      [-2, -27, 'skirack', 0],
      [3, -28.5, 'skirack', 0.1],
      [-13, -20, 'bench', yaw],
      [-2, 13, 'bench', yaw], // on the shelf east of the terminal, off Ridge Road's flat (it stood on it at (536, 21))
      [-6, 21, 'toboggan', yaw + 0.3],
      [-9, 14, 'mapboard', yaw],
      [6, -26, 'board', 0.3],
    ] as [number, number, string, number][]) {
      const p = at(SUMMIT.x + dx, SUMMIT.z + dz)
      // the toboggan box stands on Ridge Road's rounded fill bank, where the drawn 4 m mesh runs up to 13 cm under the
      // true snow, and on its corduroy, which is drawn 5 cm over the mesh: its legs (±0.55, ±0.25) go on the snow you
      // see, the lowest one 2 cm in
      const y = key === 'toboggan' ? Math.min(p.y - 0.08, lowestDrawn(p.x, p.z, ry, TOBOGGAN_LEGS, drawnTop) - 0.02) : p.y - 0.08
      put(b, key, { x: p.x, y, z: p.z, ry, ...(key === 'board' ? { color: C.teal } : {}) })
    }
    // snow fence along the back of the shelf
    const fence: [number, number][] = []
    for (let a = -1.05; a <= 1.06; a += 0.3) fence.push([SUMMIT.x + Math.cos(a) * 30, SUMMIT.z + Math.sin(a) * 33])
    for (let i = 0; i < fence.length - 1; i++) {
      const [ax, az] = fence[i], [bx, bz] = fence[i + 1]
      if (Math.hypot((ax + bx) / 2 - 568, (az + bz) / 2 + 14) < 10) continue
      bays(b, 'snowfence', ax, az, bx, bz, 4, groundHeight, 0.2)
      colliders.push(fenceWall(ax, az, bx, bz, groundHeight, 1.6, 0.12))
    }
    // the gondola's bottom station behind the summit
    colliders.push({ kind: 'box', x: 568, y: groundHeight(568, -14) + 3, z: -14, hx: 6.5, hy: 3.2, hz: 4.5, ry: Math.atan2(122, 72) })
  }

  // --- avalanche fences in rows across the ridge, warning signs at its foot ---
  for (const r of [472, 490, 508, 526, 544]) {
    const crest = 13.8 * DEG * r
    const lat0 = crest - 8, lat1 = Math.min(crest + 8, 14.5 * DEG * r - 1.5)
    const a = P(r, lat0), c = P(r, lat1)
    bays(b, 'avafence', a.x, a.z, c.x, c.z, 4, groundHeight, 0.25)
    // the steel bridges lean uphill (toward the summit, +r) by about a metre at the top
    const u = P(r + 0.5, lat0), v = P(r + 0.5, lat1)
    colliders.push(fenceWall(u.x, u.z, v.x, v.z, groundHeight, 3.1, 0.75))
  }
  for (const [r, lat] of [
    [452, 103],
    [468, 99],
  ]) {
    const p = P(r, lat)
    put(b, 'avasign', { x: p.x, y: p.y - 0.1, z: p.z, ry: yawDown(p.x, p.z) })
  }

  // --- the snowshoe loop: stakes winding through the knolls on the woods side ---
  {
    // (beside the trail drawn by Trails.tsx, a metre and a half to its outside)
    const loop: [number, number][] = [
      [120, 12.4],
      [135, 25.4],
      [151.5, 33.6],
      [167, 36.4],
      [173.2, 23.2],
      [167.5, 14],
      [157.6, 6.6],
    ]
    for (let i = 0; i < loop.length - 1; i++) {
      const [r0, l0] = loop[i], [r1, l1] = loop[i + 1]
      const n = Math.ceil(Math.hypot(r1 - r0, l1 - l0) / 7)
      for (let k = 0; k < n; k++) {
        const t = k / n
        const p = P(r0 + (r1 - r0) * t, l0 + (l1 - l0) * t)
        put(b, 'stake', { x: p.x, y: p.y - 0.15, z: p.z, ry: k })
      }
    }
  }

  // --- the lost glove, hung on the third lift tower ---
  const gx = 400
  const glove = { x: gx + 0.62, y: groundHeight(gx, LIFT.z) + 1.85, z: LIFT.z + 0.64 }

  // --- ibex on the ridge rocks and above the jump ---
  const ibex = (
    [
      [500, 118.5, 0.9],
      [515, 123.5, -0.6],
      [531, 126.5, 2.2],
      [520, JUMP.off * 520 - 22, 1.2],
    ] as [number, number, number][]
  ).map(([r, lat, yaw]) => {
    const p = P(r, lat)
    return { x: p.x, y: p.y, z: p.z, yaw }
  })

  return { bag: b, colliders, texts, chimneys, dog, glove, ibex }
})

