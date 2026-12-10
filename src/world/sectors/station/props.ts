/**
 * Prop families for Rail Valley, each merged once into a single vertex-coloured geometry (+ a glow part) and
 * drawn with <PropInstances>. y = 0 is the ground (or the rail bed for rolling stock); local +Z is "forward"
 * (along the track for wagons and signals, out of the front door for buildings).
 */
import * as THREE from 'three'
import { buildProp, type Part, type Prop } from '../scatter'
import { rng } from '../../shape'
import { alongX, alongZ, B, Co, Cy, Dome, g, gable, gableEnds, Ic, p, Rock, Sp, type V3 } from './parts'
import { RAIL_TOP } from './track'

// palette
export const PAL = {
  ballast: '#6d655c',
  soot: '#2e2b2b',
  rust: '#9a4b2e',
  brick: '#a04a3a',
  brickDark: '#7e3a30',
  coal: '#1d1d22',
  green: '#2e5b45',
  maroon: '#6e2430',
  mustard: '#c79a2e',
  steel: '#8a8f98',
  red: '#ff4030',
  greenLamp: '#40ff70',
  sootySnow: '#e8e6e3',
  sleeper: '#5a4636',
  wood: '#7a5a40',
  woodDark: '#5a4636',
  woodLight: '#a07850',
  stone: '#9a9088',
  stoneDark: '#756c66',
  slate: '#4a4e5c',
  white: '#ece9e2',
  warm: '#ffb860',
}

/** wheel radius of rolling stock, and the y of an axle above the rail bed */
const WR = 0.42
const AXLE = RAIL_TOP + WR

function wheelset(z: number, gauge = 1.435, r = WR): Part[] {
  return [
    ...[-1, 1].map((s) => p(Cy(r, r, 0.12, 12), '#2b2a2e', [(s * gauge) / 2, RAIL_TOP + r, z], alongX)),
    p(Cy(0.07, 0.07, gauge, 6), '#3a3a40', [0, RAIL_TOP + r, z], alongX),
  ]
}
function bogie(z: number): Part[] {
  return [...wheelset(z - 0.8), ...wheelset(z + 0.8), p(B(2.1, 0.32, 2.4), '#2e2b2b', [0, AXLE + 0.05, z])]
}
function couplers(len: number): Part[] {
  const out: Part[] = []
  for (const s of [-1, 1]) {
    out.push(p(B(2.6, 0.3, 0.18), '#2e2b2b', [0, AXLE + 0.32, (s * len) / 2]))
    for (const x of [-0.85, 0.85]) out.push(p(Cy(0.17, 0.17, 0.32, 8), '#3a3a40', [x, AXLE + 0.32, (s * (len + 0.3)) / 2], alongZ))
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------
// Rolling stock (bodies are light so per-instance colours tint them)

export const BOXCAR: Prop = buildProp([
  ...bogie(-2.7),
  ...bogie(2.7),
  p(B(2.3, 0.35, 8.0), '#4a4646', [0, AXLE + 0.42, 0]),
  p(B(2.75, 2.55, 7.8), '#ece8e0', [0, AXLE + 0.6 + 1.27, 0]),
  ...[-3.2, -1.6, 1.6, 3.2].flatMap((z) => [-1, 1].map((s) => p(B(0.06, 2.5, 0.12), '#c9c4ba', [s * 1.39, AXLE + 1.87, z]))),
  ...[-1, 1].map((s) => p(B(0.08, 2.15, 2.1), '#d8d3c8', [s * 1.4, AXLE + 1.8, 0])),
  ...[-1, 1].map((s) => p(B(0.1, 0.1, 2.5), '#3a3a40', [s * 1.44, AXLE + 2.95, 0])),
  p(B(2.95, 0.16, 8.05), '#8e8a86', [0, AXLE + 3.2, 0]),
  p(B(1.2, 0.22, 7.9), '#8e8a86', [0, AXLE + 3.32, 0]),
  ...couplers(8.0),
  ...[-1, 1].flatMap((s) => [0.25, 0.65, 1.05, 1.45, 1.85, 2.25].map((y) => p(B(0.5, 0.04, 0.04), '#3a3a40', [1.1, AXLE + 0.6 + y, s * 3.92]))),
])

export const HOPPER: Prop = buildProp([
  ...bogie(-2.3),
  ...bogie(2.3),
  p(B(2.3, 0.3, 7.0), '#4a4646', [0, AXLE + 0.4, 0]),
  p(B(2.8, 1.5, 6.8), '#ece8e0', [0, AXLE + 2.05, 0]),
  ...[-1, 1].map((s) => p(B(1.5, 1.2, 6.4), '#d9d4ca', [s * 0.62, AXLE + 1.05, 0], [0, 0, s * 0.55])),
  ...[-2.2, 0, 2.2].flatMap((z) => [-1, 1].map((s) => p(B(0.08, 1.5, 0.14), '#bdb7ac', [s * 1.42, AXLE + 2.05, z]))),
  p(Rock(1, 3, 0.12, 2.2), PAL.coal, [0, AXLE + 2.85, 0], [0, 0, 0], [1.25, 0.42, 3.1]),
  ...couplers(7.0),
])

export const TANKER: Prop = buildProp([
  ...bogie(-2.3),
  ...bogie(2.3),
  p(B(2.3, 0.3, 7.0), '#3a3838', [0, AXLE + 0.4, 0]),
  p(Cy(1.15, 1.15, 6.4, 16), '#ece8e0', [0, AXLE + 1.75, 0], alongZ),
  ...[-1, 1].map((s) => p(Sp(1.15, 14, 8), '#ece8e0', [0, AXLE + 1.75, s * 3.2], [0, 0, 0], [1, 1, 0.3])),
  p(Cy(0.45, 0.5, 0.5, 12), '#d8d3c8', [0, AXLE + 3.0, 0]),
  ...[-2, 2].map((z) => p(B(2.5, 0.14, 0.18), '#3a3838', [0, AXLE + 0.95, z])),
  p(B(0.9, 0.06, 6.0), '#3a3838', [0, AXLE + 2.95, 0]),
  ...couplers(7.0),
])

export const FLATCAR: Prop = (() => {
  const parts: Part[] = [...bogie(-2.7), ...bogie(2.7), p(B(2.3, 0.3, 8.0), '#3a3838', [0, AXLE + 0.4, 0]), p(B(2.7, 0.22, 8.2), PAL.woodDark, [0, AXLE + 0.65, 0]), ...couplers(8.2)]
  for (const z of [-3.6, -1.2, 1.2, 3.6]) for (const s of [-1, 1]) parts.push(p(B(0.14, 1.6, 0.14), PAL.woodDark, [s * 1.3, AXLE + 1.5, z]))
  const rows = [
    [-0.9, -0.3, 0.3, 0.9],
    [-0.6, 0, 0.6],
    [-0.3, 0.3],
  ]
  rows.forEach((row, k) =>
    row.forEach((x, i) => {
      const y = AXLE + 1.05 + k * 0.5
      parts.push(p(Cy(0.28, 0.28, 7.8, 8), i % 2 ? '#6b5040' : '#7a5a44', [x, y, (i - 1) * 0.1], alongZ))
      for (const s of [-1, 1]) parts.push(p(Cy(0.24, 0.24, 0.02, 8), '#d8b98a', [x, y, s * 3.92 + (i - 1) * 0.1], alongZ))
    }),
  )
  parts.push(p(Cy(0.03, 0.03, 2.8, 4), '#3a3a40', [0, AXLE + 2.2, -1.2], alongX), p(Cy(0.03, 0.03, 2.8, 4), '#3a3a40', [0, AXLE + 2.2, 1.2], alongX))
  return buildProp(parts)
})()

export const CABOOSE: Prop = buildProp([
  ...bogie(-2.0),
  ...bogie(2.0),
  p(B(2.3, 0.3, 6.6), '#3a3838', [0, AXLE + 0.4, 0]),
  p(B(2.7, 0.18, 7.4), PAL.woodDark, [0, AXLE + 0.62, 0]),
  p(B(2.7, 2.4, 5.4), '#9e2f2a', [0, AXLE + 1.9, 0]),
  p(B(2.74, 0.16, 5.44), '#e9d9a8', [0, AXLE + 2.55, 0]),
  p(B(2.95, 0.16, 6.6), '#3a3434', [0, AXLE + 3.15, 0]),
  p(B(1.9, 1.0, 2.0), '#9e2f2a', [0, AXLE + 3.7, 0.4]),
  p(B(2.1, 0.12, 2.2), '#3a3434', [0, AXLE + 4.25, 0.4]),
  p(Cy(0.09, 0.09, 1.0, 6), '#2b2a2e', [0.7, AXLE + 3.7, -1.8]),
  p(Cy(0.17, 0.12, 0.2, 6), '#2b2a2e', [0.7, AXLE + 4.25, -1.8]),
  ...[-1, 1].flatMap((s) => [p(B(2.6, 0.06, 0.06), '#d8c070', [0, AXLE + 1.75, s * 3.5]), p(B(0.06, 1.1, 0.06), '#d8c070', [1.25, AXLE + 1.2, s * 3.5]), p(B(0.06, 1.1, 0.06), '#d8c070', [-1.25, AXLE + 1.2, s * 3.5])]),
  ...couplers(7.4),
  ...[-1.6, 0, 1.6].flatMap((z) => [-1, 1].map((s) => g(B(0.04, 0.6, 0.7), PAL.warm, [s * 1.37, AXLE + 2.0, z], 2.2))),
  ...[-1, 1].map((s) => g(B(0.04, 0.4, 1.2), PAL.warm, [s * 0.96, AXLE + 3.75, 0.4], 2.0)),
  g(B(0.18, 0.18, 0.05), PAL.red, [0.9, AXLE + 2.9, -3.75], 3.2),
])

/** A little tank engine with a big snowplough wedge, front toward +Z. */
export const PLOUGH_ENGINE: Prop = buildProp([
  ...wheelset(-1.6, 1.435, 0.6),
  ...wheelset(0, 1.435, 0.6),
  ...wheelset(1.6, 1.435, 0.6),
  p(B(2.2, 0.5, 7.0), '#2b2a2e', [0, RAIL_TOP + 1.0, 0]),
  p(B(2.6, 0.08, 7.2), '#6e2430', [0, RAIL_TOP + 1.3, 0]),
  p(Cy(0.78, 0.78, 4.2, 16), '#2e3a34', [0, RAIL_TOP + 2.15, 0.9], alongZ),
  p(Cy(0.82, 0.82, 0.9, 16), '#2b2a2e', [0, RAIL_TOP + 2.15, 3.1], alongZ),
  ...[-0.3, 0.9, 2.1].map((z) => p(Cy(0.8, 0.8, 0.07, 16), '#c9a23a', [0, RAIL_TOP + 2.15, z], alongZ)),
  ...[-1, 1].map((s) => p(B(0.55, 1.3, 3.4), '#2e5b45', [s * 1.05, RAIL_TOP + 1.95, 0.6])),
  p(Cy(0.22, 0.28, 1.0, 10), '#2b2a2e', [0, RAIL_TOP + 3.3, 3.0]),
  p(Cy(0.36, 0.22, 0.28, 10), '#2b2a2e', [0, RAIL_TOP + 3.9, 3.0]),
  p(Cy(0.3, 0.3, 0.45, 10), '#c9a23a', [0, RAIL_TOP + 3.05, 1.2]),
  p(Sp(0.3, 10, 5), '#c9a23a', [0, RAIL_TOP + 3.28, 1.2], [0, 0, 0], [1, 0.7, 1]),
  // cab
  p(B(2.5, 2.3, 2.3), '#2e5b45', [0, RAIL_TOP + 2.45, -2.3]),
  p(B(2.7, 0.16, 2.6), '#2b2a2e', [0, RAIL_TOP + 3.68, -2.3]),
  p(B(2.3, 0.9, 1.2), '#2b2a2e', [0, RAIL_TOP + 1.9, -3.4]),
  ...[-1, 1].map((s) => g(B(0.04, 0.6, 0.7), PAL.warm, [s * 1.26, RAIL_TOP + 2.95, -2.3], 1.8)),
  // plough: two sloped blades meeting at a nose
  ...[-1, 1].map((s) => p(B(0.12, 1.5, 2.2), '#b8322a', [s * 0.62, RAIL_TOP + 1.05, 4.55], [0.35, s * 0.62, 0])),
  p(B(2.7, 0.3, 0.6), '#2b2a2e', [0, RAIL_TOP + 1.6, 3.7]),
  p(Dome(0.9, 10, 4), '#f4f6fb', [0, RAIL_TOP + 1.7, 4.6], [0, 0, 0], [1.3, 0.55, 0.9]),
  g(Cy(0.17, 0.17, 0.06, 10), '#fff2c0', [0, RAIL_TOP + 2.9, 3.6], 3.4, alongZ),
  p(B(0.42, 0.42, 0.3), '#2b2a2e', [0, RAIL_TOP + 2.9, 3.45]),
])

// ---------------------------------------------------------------------------------------------------------
// Lineside furniture

export const POLE: Prop = buildProp([
  p(Cy(0.1, 0.15, 7.6, 7), '#6e5641', [0, 3.8, 0]),
  p(B(2.0, 0.13, 0.13), PAL.woodDark, [0, 7.0, 0]),
  p(B(1.5, 0.12, 0.12), PAL.woodDark, [0, 6.45, 0]),
  p(B(0.05, 0.75, 0.05), '#4a3a2e', [0.3, 6.68, 0], [0, 0, 0.7]),
  p(B(0.05, 0.75, 0.05), '#4a3a2e', [-0.3, 6.68, 0], [0, 0, -0.7]),
  ...[-0.85, -0.45, 0.45, 0.85].map((x) => p(Cy(0.045, 0.06, 0.17, 6), '#9fd0c4', [x, 7.15, 0])),
  ...[-0.6, 0.6].map((x) => p(Cy(0.045, 0.06, 0.17, 6), '#9fd0c4', [x, 6.6, 0])),
  p(Co(0.17, 0.22, 7), PAL.woodDark, [0, 7.7, 0]),
])
/** insulator tops in the pole's frame (the crossarm runs along local X) */
export const POLE_WIRES: [number, number][] = [
  [-0.85, 7.24],
  [-0.45, 7.24],
  [0.45, 7.24],
  [0.85, 7.24],
  [-0.6, 6.69],
  [0.6, 6.69],
]

function semaphore(clear: boolean): Prop {
  const th = clear ? 0.72 : 0
  const piv: [number, number] = [0.2, 6.25]
  const at = (d: number): V3 => [piv[0] + Math.cos(th) * d, piv[1] + Math.sin(th) * d, 0.2]
  const parts: Part[] = [
    p(B(0.26, 7.2, 0.26), '#ebe8e0', [0, 3.6, 0]),
    p(B(0.36, 1.1, 0.36), PAL.soot, [0, 0.55, 0]),
    p(Co(0.17, 0.5, 4), PAL.soot, [0, 7.45, 0], [0, Math.PI / 4, 0]),
    p(B(1.4, 0.08, 0.5), '#3a3a40', [-0.35, 5.3, -0.2]),
    ...[-0.25, 0.25].map((x) => p(B(0.04, 5.2, 0.04), '#3a3a40', [x - 0.35, 2.7, -0.42])),
    ...Array.from({ length: 12 }, (_, i) => p(B(0.5, 0.035, 0.035), '#3a3a40', [-0.35, 0.4 + i * 0.42, -0.42])),
    p(B(1.7, 0.3, 0.05), '#c8302a', at(0.9), [0, 0, th]),
    p(B(0.14, 0.31, 0.06), '#f2efe8', at(1.45), [0, 0, th]),
    p(B(0.5, 0.5, 0.06), PAL.soot, [0.2, 5.95, 0.16]),
    p(B(0.3, 0.38, 0.3), PAL.soot, [0.05, 5.9, -0.08]),
    p(Cy(0.04, 0.04, 6.0, 4), '#3a3a40', [0.18, 3.0, 0.16]),
  ]
  const c = clear ? PAL.greenLamp : PAL.red
  parts.push(g(Cy(0.1, 0.1, 0.05, 10), c, [0.05, 5.95, 0.22], 3.2, alongZ), g(Cy(0.08, 0.08, 0.05, 10), c, [0.05, 5.92, -0.25], 2.6, alongZ))
  return buildProp(parts)
}
export const SIGNAL_RED = semaphore(false)
export const SIGNAL_GREEN = semaphore(true)

/**
 * A buffer stop's parts; the buffers face local +Z (along the track it ends), a heap of ballast behind it. Without the
 * heap, its raking stays are longer and steeper (2.11 m at 0.709 rad from the same top), so they run into the snow,
 * with their ends' faces at or below y 0, ending 1.78 m behind the posts.
 */
const bufferStopParts = (heap: boolean): Part[] => [
  ...[-0.72, 0.72].flatMap((x) => [
    heap ? p(B(0.09, 0.12, 2.0), '#5e5552', [x, 0.75, -0.95], [-0.62, 0, 0]) : p(B(0.09, 0.12, 2.11), '#5e5552', [x, 0.643, -0.939], [-0.709, 0, 0]),
    p(B(0.09, 1.3, 0.09), '#5e5552', [x, 0.75, 0]),
  ]),
  p(B(2.7, 0.5, 0.36), '#b8322a', [0, 1.25, 0.05]),
  p(B(2.72, 0.1, 0.38), '#f2efe8', [0, 1.36, 0.05]),
  ...[-0.85, 0.85].map((x) => p(Cy(0.2, 0.2, 0.4, 10), '#2b2a2e', [x, 1.22, 0.4], alongZ)),
  ...[-0.85, 0.85].map((x) => p(Cy(0.27, 0.27, 0.06, 10), '#3a3a40', [x, 1.22, 0.62], alongZ)),
  ...(heap ? [p(Rock(1, 9, 0.1, 2), '#6d655c', [0, 0.05, -1.5], [0, 0, 0], [1.8, 0.55, 1.1])] : []),
  g(Sp(0.1, 8, 6), PAL.red, [0, 1.6, 0.05], 3),
  p(B(0.2, 0.24, 0.2), PAL.soot, [0, 1.48, 0.05]),
]
/** A buffer stop at the end of a track; the buffers face local +Z (along the track it ends). */
export const BUFFER_STOP: Prop = buildProp(bufferStopParts(true))
/** The same without the ballast heap, its stays ending 1.78 m behind its posts: the heritage platform's two, between
 * the standing Express and Codemas Central's stair tower (layout.ts) */
export const BUFFER_STOP_PLAIN: Prop = buildProp(bufferStopParts(false))

export const LEVER_FRAME: Prop = buildProp([
  p(B(1.4, 0.35, 0.5), PAL.woodDark, [0, 0.18, 0]),
  ...[
    ['#c8302a', -0.45, 0.25],
    ['#2c5aa8', -0.15, -0.2],
    ['#2b2a2e', 0.15, 0.3],
    ['#e0c040', 0.45, -0.15],
  ].map(([c, x, a]) => p(B(0.06, 1.1, 0.06), c as string, [x as number, 0.85, 0], [a as number, 0, 0])),
  p(B(1.5, 0.08, 0.6), '#3a3a40', [0, 0.38, 0]),
])

export const LAMP_POST: Prop = buildProp([
  p(Cy(0.07, 0.11, 5.8, 7), '#2f3036', [0, 2.9, 0]),
  p(Cy(0.16, 0.2, 0.5, 7), '#2f3036', [0, 0.25, 0]),
  p(B(0.06, 0.06, 1.1), '#2f3036', [0, 5.75, 0.5]),
  p(B(0.04, 0.6, 0.04), '#2f3036', [0, 5.45, 0.32], [0.9, 0, 0]),
  p(Co(0.32, 0.28, 6), '#2f3036', [0, 5.68, 1.05]),
  g(Cy(0.14, 0.18, 0.36, 6), '#ffc979', [0, 5.38, 1.05], 3.0),
  p(Cy(0.04, 0.04, 0.5, 4), '#2f3036', [0.18, 0.9, 0], [0, 0, 0.3]),
])

export const FENCE: Prop = buildProp([
  ...[-1.5, 1.5].map((x) => p(B(0.14, 1.3, 0.14), '#6b5444', [x, 0.6, 0])),
  ...[0.35, 0.72, 1.08].map((y) => p(B(3.1, 0.09, 0.05), '#7d6450', [0, y, 0.06])),
])

export const PICKET: Prop = buildProp([
  ...Array.from({ length: 11 }, (_, i) => p(B(0.1, 1.0, 0.04), '#f1ede4', [-1.25 + i * 0.25, 0.5, 0])),
  ...Array.from({ length: 11 }, (_, i) => p(Co(0.07, 0.12, 4), '#f1ede4', [-1.25 + i * 0.25, 1.04, 0], [0, Math.PI / 4, 0])),
  ...[0.3, 0.75].map((y) => p(B(2.7, 0.08, 0.04), '#e6e1d6', [0, y, -0.04])),
  p(B(0.12, 1.1, 0.12), '#e6e1d6', [-1.3, 0.55, -0.05]),
])

export const WARNING_SIGN: Prop = buildProp([
  p(Cy(0.05, 0.05, 1.9, 6), '#4a4a50', [0, 0.95, 0]),
  p(B(0.75, 0.75, 0.04), '#f4f1ea', [0, 1.8, 0.03], [0, 0, Math.PI / 4]),
  p(B(0.62, 0.62, 0.045), '#d33a2c', [0, 1.8, 0.035], [0, 0, Math.PI / 4]),
  p(B(0.46, 0.46, 0.05), '#f4f1ea', [0, 1.8, 0.04], [0, 0, Math.PI / 4]),
  p(B(0.06, 0.24, 0.055), PAL.soot, [0, 1.84, 0.045]),
  p(B(0.06, 0.06, 0.055), PAL.soot, [0, 1.66, 0.045]),
])

export const MILE_POST: Prop = buildProp([
  p(B(0.12, 1.0, 0.12), '#f1ede4', [0, 0.5, 0]),
  p(B(0.5, 0.36, 0.05), '#f1ede4', [0, 1.0, 0]),
  p(B(0.36, 0.06, 0.055), PAL.soot, [0, 1.05, 0.005]),
  p(B(0.24, 0.06, 0.055), PAL.soot, [0, 0.93, 0.005]),
])

export const CROSSBUCK: Prop = buildProp([
  p(Cy(0.06, 0.07, 3.0, 6), '#f1ede4', [0, 1.5, 0]),
  ...[1, -1].map((s) => p(B(1.5, 0.22, 0.04), '#f4f1ea', [0, 2.6, 0.05], [0, 0, s * 0.62])),
  ...[1, -1].flatMap((s) => [-0.5, 0.5].map((d) => p(B(0.24, 0.225, 0.045), '#c8302a', [d * Math.cos(0.62), 2.6 + s * d * Math.sin(0.62), 0.055], [0, 0, s * 0.62]))),
])

export const MILK_CHURN: Prop = buildProp([
  p(Cy(0.24, 0.27, 0.62, 10), '#b9bec6', [0, 0.31, 0]),
  p(Cy(0.17, 0.24, 0.2, 10), '#b9bec6', [0, 0.72, 0]),
  p(Cy(0.19, 0.19, 0.08, 10), '#9aa0a8', [0, 0.85, 0]),
  p(Cy(0.27, 0.27, 0.04, 10), '#8a9098', [0, 0.45, 0]),
])

export const CRATE: Prop = buildProp([
  p(B(1, 1, 1), '#a0784e', [0, 0.5, 0]),
  ...[-1, 1].flatMap((s) => [p(B(1.02, 0.12, 0.12), '#6e5038', [0, 0.5 + s * 0.44, 0.45]), p(B(1.02, 0.12, 0.12), '#6e5038', [0, 0.5 + s * 0.44, -0.45]), p(B(0.12, 0.12, 1.02), '#6e5038', [s * 0.45, 0.94, 0])]),
  p(B(0.12, 1.02, 0.12), '#6e5038', [0.45, 0.5, 0.45]),
  p(B(0.12, 1.02, 0.12), '#6e5038', [-0.45, 0.5, -0.45]),
  p(B(1.25, 0.08, 0.08), '#6e5038', [0, 0.5, 0.5], [0, 0, 0.78]),
])

export const BARREL: Prop = buildProp([
  p(Cy(0.34, 0.34, 0.95, 10), '#ffffff', [0, 0.475, 0]),
  ...[0.12, 0.48, 0.84].map((y) => p(Cy(0.355, 0.355, 0.06, 10), '#aaaaaa', [0, y, 0])),
])

/** a heap of coal (drawn without the snow material, so it stays black) with a little snow caught on it */
export const COAL_PILE: Prop = buildProp([
  p(Rock(1, 21, 0.16, 2.1, 2), PAL.coal, [0, 0, 0], [0, 0, 0], [1, 0.55, 1]),
  p(Rock(0.5, 22, 0.2, 2), '#26262c', [0.6, 0.15, 0.4], [0, 0, 0], [1, 0.6, 1]),
  p(Rock(0.42, 23, 0.3, 2.6, 1), '#eef1f7', [-0.05, 0.5, 0.1], [0, 0.4, 0], [1.1, 0.22, 0.75]),
  p(Rock(0.3, 24, 0.3, 2.6, 1), '#e4e8f0', [0.45, 0.42, -0.35], [0, 1.2, 0], [1, 0.22, 0.8]),
  p(Rock(0.26, 25, 0.3, 2.6, 1), '#eef1f7', [-0.55, 0.41, -0.25], [0, 2.1, 0], [1, 0.24, 0.9]),
])

export const SLEEPER_STACK: Prop = (() => {
  const parts: Part[] = []
  for (let layer = 0; layer < 5; layer++) {
    const across = layer % 2 === 0
    for (let i = 0; i < 4; i++) {
      const o = (i - 1.5) * 0.62
      parts.push(p(B(across ? 2.5 : 0.25, 0.15, across ? 0.25 : 2.5), i % 2 ? '#5a4636' : '#4e3c2f', [across ? 0 : o, 0.08 + layer * 0.15, across ? o : 0]))
    }
  }
  return buildProp(parts)
})()

export const RAIL_STACK: Prop = buildProp([
  ...[-0.9, 0.9].map((x) => p(B(0.25, 0.15, 1.4), PAL.woodDark, [x * 2, 0.08, 0])),
  ...[0, 1, 2].flatMap((k) => [-0.45, -0.15, 0.15, 0.45].slice(0, 4 - k).map((z) => p(B(9, 0.13, 0.08), '#6e5a52', [0, 0.22 + k * 0.14, z + k * 0.15]))),
])

export const LOG_PILE: Prop = (() => {
  const parts: Part[] = []
  const rows = [5, 4, 3, 2]
  rows.forEach((n, k) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.52
      parts.push(p(Cy(0.26, 0.26, 4.2, 8), i % 2 ? '#6b5040' : '#7a5a44', [x, 0.26 + k * 0.45, 0], alongZ))
      for (const s of [-1, 1]) parts.push(p(Cy(0.22, 0.22, 0.02, 8), '#d8b98a', [x, 0.26 + k * 0.45, s * 2.11], alongZ))
    }
  })
  for (const s of [-1, 1]) parts.push(p(B(0.15, 1.6, 0.15), PAL.woodDark, [s * 1.45, 0.8, 0]))
  return buildProp(parts)
})()

export const BENCH: Prop = buildProp([
  p(B(1.8, 0.08, 0.5), PAL.woodLight, [0, 0.48, 0]),
  p(B(1.8, 0.36, 0.06), PAL.woodLight, [0, 0.8, -0.23], [-0.15, 0, 0]),
  ...[-0.75, 0.75].flatMap((x) => [p(B(0.06, 0.5, 0.45), '#2f3036', [x, 0.25, 0]), p(B(0.06, 0.45, 0.06), '#2f3036', [x, 0.7, -0.24])]),
])

export const ORE_CART: Prop = buildProp([
  ...[-0.45, 0.45].flatMap((z) => [-1, 1].map((s) => p(Cy(0.2, 0.2, 0.08, 10), '#2b2a2e', [s * 0.4, 0.42, z], alongX))),
  p(B(0.7, 0.15, 1.3), '#3a3838', [0, 0.55, 0]),
  p(B(1.05, 0.7, 1.45), PAL.rust, [0, 0.98, 0]),
  p(B(1.1, 0.06, 1.5), '#6e3820', [0, 1.34, 0]),
  p(Rock(0.5, 31, 0.2, 2), '#4e4a48', [0, 1.3, 0], [0, 0, 0], [0.9, 0.45, 1.2]),
])

export const WATER_CRANE: Prop = buildProp([
  p(Cy(0.32, 0.4, 0.5, 10), PAL.soot, [0, 0.25, 0]),
  p(Cy(0.17, 0.2, 3.6, 10), '#3a4a44', [0, 2.2, 0]),
  p(Sp(0.24, 10, 6), '#3a4a44', [0, 4.05, 0]),
  p(Cy(0.13, 0.13, 2.6, 8), '#3a4a44', [0, 4.05, 1.25], alongZ),
  p(Cy(0.12, 0.09, 1.3, 8), '#2b2a2e', [0, 3.4, 2.55]),
  p(Cy(0.06, 0.06, 1.3, 6), '#3a3a40', [0.25, 1.3, 0], [0, 0, 0.35]),
  p(Sp(0.12, 6, 4), '#c8302a', [0.47, 1.9, 0]),
])

export const STUMP: Prop = buildProp([p(Cy(0.34, 0.42, 0.55, 8), '#6b5040', [0, 0.27, 0]), p(Cy(0.3, 0.3, 0.03, 8), '#c8a878', [0, 0.56, 0]), p(B(0.12, 0.2, 0.7), '#5a4434', [0.35, 0.08, 0.1], [0, 0.6, 0.25])])

export const TUFT: Prop = buildProp(
  Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2
    return p(Co(0.035, 0.55 + (i % 3) * 0.15, 4), i % 2 ? '#c2a468' : '#a88c54', [Math.cos(a) * 0.08, 0.28, Math.sin(a) * 0.08], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35])
  }),
)

function scrubProp(seed: number, tones: string[]): Prop {
  const rand = rng(seed)
  const parts: Part[] = []
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2, d = rand() * 0.55
    const r = 0.35 + rand() * 0.35
    parts.push(p(Ic(r, 0), tones[i % tones.length], [Math.cos(a) * d, r * 0.75 + rand() * 0.2, Math.sin(a) * d], [rand(), rand() * 3, rand()], [1, 0.8, 1]))
  }
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2
    parts.push(p(Cy(0.015, 0.03, 1.1, 4), '#5a3a34', [Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]))
  }
  return buildProp(parts)
}
export const SCRUB = scrubProp(41, ['#6e3b33', '#7e4a3a', '#5e3a36'])
export const SCRUB_DARK = scrubProp(43, ['#3f4a3c', '#4a5442', '#56483e'])

/** winter birch crowns: a soft, low-contrast cool grey-violet haze of fine twigs (no snow: drawn bare) */
const TWIGS = ['#7c7784', '#716c79', '#87828e']
function birchProp(seed: number, trunks: number): Prop {
  const rand = rng(seed)
  const parts: Part[] = []
  for (let k = 0; k < trunks; k++) {
    const a = (k / trunks) * Math.PI * 2 + rand()
    const bx = trunks > 1 ? Math.cos(a) * 0.45 : 0, bz = trunks > 1 ? Math.sin(a) * 0.45 : 0
    const lean = trunks > 1 ? 0.09 : 0.02
    const h = 7.5 + rand() * 3 - k * 0.8
    const tx = bx + Math.cos(a) * lean * h, tz = bz + Math.sin(a) * lean * h
    const rot: V3 = [Math.sin(a) * lean, 0, -Math.cos(a) * lean]
    const along = (f: number): V3 => [bx + (tx - bx) * f, h * f, bz + (tz - bz) * f]
    parts.push(p(Cy(0.07, 0.17, h, 7), '#f2efe8', [(bx + tx) / 2, h / 2, (bz + tz) / 2], rot))
    for (let m = 0; m < 6; m++) {
      const f = 0.12 + rand() * 0.75
      parts.push(p(Cy(0.172 - f * 0.1, 0.175 - f * 0.1, 0.05 + rand() * 0.07, 7), '#2b2828', along(f), rot))
    }
    // a few bare branches reaching up and out below the crown
    for (let b = 0; b < 4; b++) {
      const f = 0.36 + b * 0.08
      const ba = rand() * Math.PI * 2
      const len = 1.5 + rand() * 0.9
      const [ox, oy, oz] = along(f)
      const ex = ox + Math.cos(ba) * len * 0.62, ez = oz + Math.sin(ba) * len * 0.62, ey = oy + len * 0.78
      parts.push(p(Cy(0.022, 0.045, len, 5), '#5e4c52', [(ox + ex) / 2, (oy + ey) / 2, (oz + ez) / 2], [Math.sin(ba) * 0.68, 0, -Math.cos(ba) * 0.68]))
    }
    // the crown: two or three long ragged forms hugging the upper trunk — one narrow teardrop per stem
    const w = 0.66 + rand() * 0.18
    const crown = Rock(1, seed * 7 + k, 0.24, 2.3, 1)
    parts.push(p(crown, TWIGS[k % 3], along(0.7), [rand() * 0.2, rand() * 3, rand() * 0.2], [w, h * 0.29, w]))
    const sa = rand() * Math.PI * 2
    const [sx, sy, sz] = along(0.56)
    parts.push(p(crown, TWIGS[(k + 1) % 3], [sx + Math.cos(sa) * 0.4, sy, sz + Math.sin(sa) * 0.4], [0, rand() * 3, 0], [w * 0.74, h * 0.18, w * 0.74]))
    const [qx, qy, qz] = along(0.9)
    parts.push(p(crown, TWIGS[(k + 2) % 3], [qx - Math.cos(sa) * 0.25, qy, qz - Math.sin(sa) * 0.25], [0, rand() * 3, 0], [w * 0.52, h * 0.13, w * 0.52]))
    // fine dark twigs fanning up out of the haze, so the silhouette reads as twigs, not a solid blob
    for (let b = 0; b < 7; b++) {
      const f = 0.58 + b * 0.055
      const ba = sa + b * 2.4 + rand() * 0.5
      const len = 1.1 + rand() * 0.8
      const [ox, oy, oz] = along(f)
      const out = w * 0.55
      const ex = ox + Math.cos(ba) * (out + len * 0.45), ez = oz + Math.sin(ba) * (out + len * 0.45), ey = oy + len * 0.9
      parts.push(p(Cy(0.012, 0.026, len + out, 4), '#4a4049', [(ox + ex) / 2, (oy + ey) / 2, (oz + ez) / 2], [Math.sin(ba) * 0.52, 0, -Math.cos(ba) * 0.52]))
    }
  }
  return buildProp(parts)
}
export const BIRCH = birchProp(61, 1)
export const BIRCH_CLUMP = birchProp(67, 3)

// ---------------------------------------------------------------------------------------------------------
// Buildings (front door toward +Z)

/** A small log cabin with a stovepipe; the stovepipe top is at STOVE. */
export const CABIN: Prop = (() => {
  const parts: Part[] = []
  const W = 4.2, D = 3.6, H = 2.4
  for (let i = 0; i < 7; i++) {
    const y = 0.18 + i * 0.34
    const c = i % 2 ? '#7a5a40' : '#8a6848'
    parts.push(p(Cy(0.18, 0.18, W + 0.5, 7), c, [0, y, D / 2], alongX), p(Cy(0.18, 0.18, W + 0.5, 7), c, [0, y, -D / 2], alongX))
    parts.push(p(Cy(0.18, 0.18, D + 0.5, 7), c, [W / 2, y + 0.17, 0], alongZ), p(Cy(0.18, 0.18, D + 0.5, 7), c, [-W / 2, y + 0.17, 0], alongZ))
  }
  parts.push(p(B(W, H, D), '#6a4c36', [0, H / 2, 0]))
  parts.push(...gableEnds(W, D, H + 0.05, 0.62, '#6e5038'))
  parts.push(...gable(W + 0.3, D, H + 0.05, 0.62, '#4a3a32', 0.45, 0.2))
  parts.push(p(B(0.95, 1.8, 0.1), '#4a3020', [-0.9, 0.9, D / 2 + 0.2]))
  parts.push(p(B(1.0, 0.85, 0.12), '#3a2a20', [1.0, 1.35, D / 2 + 0.17]))
  parts.push(g(B(0.8, 0.65, 0.05), PAL.warm, [1.0, 1.35, D / 2 + 0.24], 2.3))
  parts.push(p(Cy(0.11, 0.11, 1.6, 7), '#2b2a2e', [1.2, H + 1.6, -0.6]), p(Cy(0.2, 0.13, 0.22, 7), '#2b2a2e', [1.2, H + 2.45, -0.6]))
  parts.push(p(B(1.4, 0.12, 0.8), PAL.woodDark, [-0.9, 0.06, D / 2 + 0.6]))
  return buildProp(parts)
})()
export const CABIN_STOVE: V3 = [1.2, 2.4 + 2.6, -0.6]

/** A brick railway cottage (1½ storeys) with two chimneys; chimney tops at COTTAGE_CHIMNEYS. */
export const COTTAGE: Prop = (() => {
  const W = 6.4, D = 5, H = 4.2
  const parts: Part[] = [p(B(W, H, D), PAL.brick, [0, H / 2, 0]), p(B(W + 0.1, 0.35, D + 0.1), '#d8cfc0', [0, 0.17, 0])]
  for (let i = 1; i < 6; i++) parts.push(p(B(W + 0.02, 0.06, D + 0.02), PAL.brickDark, [0, i * 0.7, 0]))
  parts.push(...gableEnds(W, D, H, 0.7, PAL.brick))
  parts.push(...gable(W, D, H, 0.7, PAL.slate, 0.4, 0.22))
  for (const x of [-W / 2 + 0.7, W / 2 - 0.7]) parts.push(p(B(0.7, 1.8, 0.9), PAL.brickDark, [x, H + 2.5, 0]), p(B(0.82, 0.14, 1.0), '#d8cfc0', [x, H + 3.45, 0]))
  parts.push(p(B(1.0, 2.0, 0.12), '#2e5b45', [0, 1.0, D / 2 + 0.03]), p(B(1.5, 0.12, 0.7), '#d8cfc0', [0, 2.15, D / 2 + 0.35]))
  for (const x of [-1.9, 1.9]) {
    parts.push(p(B(1.15, 1.25, 0.1), '#f2efe8', [x, 1.55, D / 2 + 0.02]))
    parts.push(g(B(0.95, 1.05, 0.05), PAL.warm, [x, 1.55, D / 2 + 0.07], 2.1))
    parts.push(p(B(0.06, 1.05, 0.06), '#f2efe8', [x, 1.55, D / 2 + 0.1]), p(B(0.95, 0.06, 0.06), '#f2efe8', [x, 1.55, D / 2 + 0.1]))
    parts.push(p(B(1.3, 0.1, 0.25), '#d8cfc0', [x, 0.88, D / 2 + 0.12]))
  }
  parts.push(p(B(1.0, 1.0, 0.1), '#f2efe8', [0, 3.3, D / 2 + 0.02]), g(B(0.8, 0.8, 0.05), PAL.warm, [0, 3.3, D / 2 + 0.07], 1.8))
  parts.push(g(B(0.05, 0.9, 0.9), PAL.warm, [W / 2 + 0.04, 1.55, -0.8], 1.8))
  return buildProp(parts)
})()
export const COTTAGE_CHIMNEYS: V3[] = [
  [-6.4 / 2 + 0.7, 4.2 + 3.6, 0],
  [6.4 / 2 - 0.7, 4.2 + 3.6, 0],
]

/** Brick platelayers' hut with a chimney (top at HUT_CHIMNEY). */
export const HUT: Prop = (() => {
  const W = 3.2, D = 4.0, H = 2.4
  const parts: Part[] = [p(B(W, H, D), '#9a4a3c', [0, H / 2, 0]), p(B(W + 0.06, 0.25, D + 0.06), '#6e3a30', [0, 0.12, 0])]
  parts.push(...gableEnds(D, W, H, 0.55, '#9a4a3c').map((q) => ({ ...q, rot: [0, 0, 0] as V3, pos: [0, H, q.pos![0]] as V3 })))
  {
    const pitch = 0.55, half = W / 2 + 0.3, slope = half / Math.cos(pitch), rise = half * Math.tan(pitch)
    for (const sd of [-1, 1]) parts.push(p(B(slope, 0.2, D + 0.6), PAL.slate, [(sd * half) / 2, H + rise / 2, 0], [0, 0, -sd * pitch]))
  }
  parts.push(p(B(0.6, 1.3, 0.6), '#7e3a30', [0.7, H + 0.9, -1.2]), p(B(0.7, 0.12, 0.7), '#d8cfc0', [0.7, H + 1.6, -1.2]))
  parts.push(p(B(0.9, 1.8, 0.1), '#2e3a4a', [-0.6, 0.9, D / 2 + 0.02]), p(B(0.7, 0.6, 0.08), '#f2efe8', [0.8, 1.4, D / 2 + 0.02]), g(B(0.55, 0.45, 0.05), PAL.warm, [0.8, 1.4, D / 2 + 0.06], 2.2))
  return buildProp(parts)
})()
export const HUT_CHIMNEY: V3 = [0.7, 2.4 + 1.7, -1.2]

/** An elevated signal box: brick base, glazed operating floor, hipped roof, outside stair. */
export const SIGNAL_BOX: Prop = (() => {
  const W = 6.0, D = 3.6
  const parts: Part[] = [p(B(W, 2.8, D), PAL.brick, [0, 1.4, 0]), p(B(W + 0.1, 0.3, D + 0.1), '#d8cfc0', [0, 2.85, 0])]
  for (let i = 1; i < 4; i++) parts.push(p(B(W + 0.02, 0.06, D + 0.02), PAL.brickDark, [0, i * 0.7, 0]))
  parts.push(p(B(W, 0.9, D), '#2e5b45', [0, 3.45, 0]))
  parts.push(p(B(W, 1.4, D), '#e9e4d6', [0, 4.6, 0]))
  parts.push(g(B(W - 0.6, 1.0, 0.05), PAL.warm, [0, 4.65, D / 2 + 0.03], 2.0), g(B(W - 0.6, 1.0, 0.05), PAL.warm, [0, 4.65, -D / 2 - 0.03], 1.6))
  parts.push(g(B(0.05, 1.0, D - 0.6), PAL.warm, [W / 2 + 0.03, 4.65, 0], 1.8), g(B(0.05, 1.0, D - 0.6), PAL.warm, [-W / 2 - 0.03, 4.65, 0], 1.8))
  for (const x of [-2, -1, 0, 1, 2]) parts.push(p(B(0.08, 1.05, D + 0.1), '#e9e4d6', [x, 4.65, 0]))
  parts.push(p(B(W + 0.2, 0.12, D + 0.2), '#2e5b45', [0, 5.35, 0]))
  parts.push(p(Co(1, 1, 4).rotateY(Math.PI / 4), PAL.slate, [0, 5.95, 0], [0, 0, 0], [(W + 1) / 1.414, 1.2, (D + 1) / 1.414]))
  parts.push(p(B(0.5, 1.4, 0.5), PAL.brickDark, [1.8, 6.4, -0.6]), p(B(0.6, 0.12, 0.6), '#d8cfc0', [1.8, 7.1, -0.6]))
  parts.push(p(B(1.0, 0.1, 3.6), PAL.woodDark, [-W / 2 - 0.6, 1.5, 0.2], [-0.72, 0, 0]))
  parts.push(p(B(1.2, 0.12, 1.2), PAL.woodDark, [-W / 2 - 0.6, 2.95, -1.3]))
  parts.push(p(B(0.06, 1.0, 3.6), '#e9e4d6', [-W / 2 - 1.1, 2.0, 0.2], [-0.72, 0, 0]))
  parts.push(p(B(2.6, 0.5, 0.06), '#f4f1ea', [0, 3.45, D / 2 + 0.03]))
  return buildProp(parts)
})()

/** a lean-to potting shed for the allotments */
export const SHED: Prop = buildProp([
  p(B(2.4, 2.2, 1.9), '#6e8a6a', [0, 1.1, 0]),
  p(B(2.7, 0.12, 2.3), '#4a4040', [0, 2.35, 0.05], [-0.22, 0, 0]),
  p(B(0.8, 1.7, 0.08), '#4e6a50', [-0.55, 0.85, 0.97]),
  p(B(0.7, 0.55, 0.06), '#f2efe8', [0.55, 1.4, 0.97]),
  g(B(0.55, 0.42, 0.04), '#ffd9a0', [0.55, 1.4, 1.0], 1.2),
  p(B(2.5, 0.2, 2.0), '#4a4040', [0, 0.1, 0]),
])

export const COLD_FRAME: Prop = buildProp([
  p(B(1.6, 0.35, 0.9), PAL.woodDark, [0, 0.17, 0]),
  p(B(1.62, 0.04, 0.95), '#a8c8d8', [0, 0.42, 0], [-0.18, 0, 0]),
  p(B(0.05, 0.06, 0.95), PAL.woodDark, [0, 0.45, 0], [-0.18, 0, 0]),
])

export const BEAN_POLES: Prop = buildProp([
  ...[0, 2.1, 4.2].map((a) => p(Cy(0.025, 0.03, 2.2, 4), '#8a6a48', [Math.cos(a) * 0.25, 1.05, Math.sin(a) * 0.25], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22])),
  p(Sp(0.12, 6, 4), '#3e5038', [0, 2.0, 0]),
])

export const SCARECROW: Prop = buildProp([
  p(Cy(0.05, 0.05, 2.2, 5), '#7a5a40', [0, 1.1, 0]),
  p(Cy(0.04, 0.04, 1.8, 5), '#7a5a40', [0, 1.55, 0], alongX),
  p(B(0.6, 0.75, 0.3), '#5a6a8a', [0, 1.35, 0]),
  p(Sp(0.2, 8, 6), '#e0c890', [0, 1.95, 0]),
  p(Cy(0.36, 0.36, 0.04, 10), '#4a3a2a', [0, 2.12, 0]),
  p(Cy(0.17, 0.2, 0.28, 10), '#4a3a2a', [0, 2.27, 0]),
  p(B(0.3, 0.06, 0.06), '#c8302a', [0, 1.75, 0.16]),
  ...[-1, 1].map((s) => p(B(0.4, 0.3, 0.25), '#8a5a3a', [s * 0.75, 1.5, 0])),
])

export const COAL_BAYS: Prop = (() => {
  const parts: Part[] = []
  for (let i = 0; i < 4; i++) parts.push(p(B(0.4, 1.4, 3.2), PAL.stone, [-4 + i * 2.7, 0.7, 0]))
  parts.push(p(B(8.5, 1.6, 0.4), PAL.stone, [0, 0.8, -1.6]))
  for (let i = 0; i < 3; i++) parts.push(p(Rock(1, 50 + i, 0.15, 2, 1), PAL.coal, [-2.65 + i * 2.7, 0.2, -0.2], [0, i, 0], [1.15, 0.85 - i * 0.15, 1.3]))
  for (let i = 0; i < 5; i++) parts.push(p(Cy(0.22, 0.26, 0.55, 7), '#5a4a3a', [-3 + i * 0.5, 0.27, 2.2], [0.25, 0, (i % 2) * 0.3]))
  parts.push(p(B(1.2, 0.9, 1.0), '#7a6a5a', [3.6, 0.45, 2.2]), p(B(0.1, 1.2, 0.1), '#2f3036', [3.3, 1.5, 2.0]), p(Cy(0.25, 0.25, 0.05, 10), '#e8e2d0', [3.3, 2.15, 2.0], alongZ))
  return buildProp(parts)
})()

export const HANDCAR: Prop = buildProp([
  ...wheelset(-0.8, 1.435, 0.3),
  ...wheelset(0.8, 1.435, 0.3),
  p(B(1.9, 0.12, 2.4), PAL.woodLight, [0, RAIL_TOP + 0.55, 0]),
  p(B(0.25, 0.9, 0.25), '#2f3036', [0, RAIL_TOP + 1.05, 0]),
  p(B(0.07, 0.07, 2.2), '#2f3036', [0, RAIL_TOP + 1.55, 0], [0.22, 0, 0]),
  ...[-1, 1].map((s) => p(B(1.3, 0.06, 0.06), '#c8a050', [0, RAIL_TOP + 1.55 + s * 0.24, s * 1.08])),
])

export const SUITCASE: Prop = buildProp([
  p(B(0.75, 0.5, 0.24), '#7a3a2a', [0, 0.25, 0]),
  p(B(0.77, 0.06, 0.26), '#c9a23a', [0, 0.32, 0]),
  p(B(0.2, 0.06, 0.06), '#3a2a20', [0, 0.53, 0]),
  p(B(0.18, 0.12, 0.25), '#e9e1c8', [0.22, 0.2, 0.01]),
])

/** a handful of puff-shaped snow drifts against things */
export const DRIFT: Prop = buildProp([p(Dome(1, 10, 5), '#f6f8fd', [0, -0.05, 0], [0, 0, 0], [1.6, 0.5, 1]), p(Dome(0.7, 8, 4), '#f6f8fd', [0.9, -0.05, 0.3], [0, 0, 0], [1.2, 0.55, 1])])

export const STONE: Prop = buildProp([p(Rock(1, 71, 0.2, 1.5, 1), '#77706c', [0, 0.25, 0], [0, 0, 0], [1, 0.7, 0.9])])

// ---------------------------------------------------------------------------------------------------------
// More families: lineside leftovers, the village fringe, the work sites

/** a few old sleepers lying in the snow */
export const OLD_SLEEPERS: Prop = buildProp([
  p(B(2.5, 0.14, 0.24), '#4e3c2f', [0, 0.07, 0], [0, 0.2, 0]),
  p(B(2.5, 0.14, 0.24), '#5a4636', [0.3, 0.07, 0.55], [0, -0.15, 0]),
  p(B(2.5, 0.14, 0.24), '#57483d', [0.1, 0.21, 0.28], [0, 0.6, 0.05]),
])

/** holly: dark glossy leaves and red berries (the village side, toward Hollyberry) */
export const HOLLY: Prop = (() => {
  const rand = rng(91)
  const parts: Part[] = []
  const tones = ['#21402c', '#2a4b33', '#1b3826']
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2, d = rand() * 0.45
    const r = 0.38 + rand() * 0.3
    parts.push(p(Ic(r, 0), tones[i % 3], [Math.cos(a) * d, 0.35 + r * 0.8 + rand() * 0.35, Math.sin(a) * d], [rand(), rand() * 3, rand()]))
  }
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2, y = 0.45 + rand() * 0.95
    const d = 0.62 - Math.abs(y - 0.95) * 0.3
    parts.push(p(Sp(0.065, 6, 4), '#d4202c', [Math.cos(a) * d, y, Math.sin(a) * d]))
  }
  return buildProp(parts)
})()

/** dead bracken fronds poking through the snow */
export const BRACKEN: Prop = buildProp(
  Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + 0.4
    const h = 0.7 + (i % 3) * 0.18
    return p(B(0.05, h, 0.24), i % 2 ? '#9a5a2e' : '#b06e38', [Math.cos(a) * 0.18, h * 0.42, Math.sin(a) * 0.18], [Math.sin(a) * 0.55, a, -Math.cos(a) * 0.55])
  }),
)

/** an allotment bed: a dark soil ridge with snow lying in the furrows and a row of winter cabbages */
export const BED: Prop = buildProp([
  p(B(3.6, 0.24, 1.2), '#4b392d', [0, 0.06, 0]),
  ...[-0.42, 0.42].map((z) => p(B(3.5, 0.07, 0.18), '#f2f4f8', [0, 0.2, z])),
  ...[-1.4, -0.7, 0, 0.7, 1.4].map((x, i) => p(Ic(0.17, 0), i % 2 ? '#5f7f55' : '#6e8c5c', [x, 0.25, 0], [0, i, 0], [1, 0.75, 1])),
])

/** a snow-capped hay rick on staddle stones */
/** a shepherd's hut on iron wheels (door end toward +Z): green boarded sides, a curved tin roof, a stable door
 * up two steps, a window each side; its stove pipe tops out at SHEPHERD_STOVE */
export const SHEPHERD_STOVE: V3 = [0.5, 3.62, -1.0]
export const SHEPHERD_HUT: Prop = (() => {
  const W = 2.0, L = 3.6, y0 = 0.72, H = 1.75, top = y0 + H
  const green = '#3d6a4e', trim = '#efe6d2'
  const parts: Part[] = [
    p(B(W, H, L), green, [0, y0 + H / 2, 0]),
    p(B(W + 0.06, 0.1, L + 0.06), trim, [0, top - 0.05, 0]),
    p(B(W - 0.1, 0.16, L - 0.2), '#3a3a40', [0, y0 - 0.06, 0]),
    // the curved roof: a squashed half barrel with half-oval ends
    p(new THREE.CylinderGeometry(1.14, 1.14, L + 0.3, 14, 1, false, Math.PI / 2, Math.PI), '#8a9096', [0, top, 0], [Math.PI / 2, 0, 0], [1, 1, 0.46]),
    // the stable door up two steps, a lantern
    p(B(0.72, 1.45, 0.05), '#9a3a2a', [0.3, y0 + 0.75, L / 2 + 0.02]),
    p(B(0.74, 0.05, 0.06), '#7a2a1e', [0.3, y0 + 0.85, L / 2 + 0.04]),
    p(B(0.8, 0.12, 0.34), '#6b5040', [0.3, 0.52, L / 2 + 0.2]),
    p(B(0.8, 0.12, 0.34), '#6b5040', [0.3, 0.24, L / 2 + 0.48]),
    g(B(0.12, 0.16, 0.12), '#ffd890', [-0.5, y0 + 1.3, L / 2 + 0.08], 2.0),
    // the stove pipe
    p(Cy(0.06, 0.06, 0.75, 6), '#3a3a40', [SHEPHERD_STOVE[0], SHEPHERD_STOVE[1] - 0.4, SHEPHERD_STOVE[2]]),
    p(Cy(0.11, 0.08, 0.08, 6), '#3a3a40', [SHEPHERD_STOVE[0], SHEPHERD_STOVE[1] - 0.02, SHEPHERD_STOVE[2]]),
  ]
  // boards, a window each side
  for (let z = -L / 2 + 0.3; z < L / 2; z += 0.3) for (const s of [-1, 1]) parts.push(p(B(0.02, H - 0.1, 0.03), '#335a42', [s * (W / 2 + 0.01), y0 + H / 2, z]))
  for (const s of [-1, 1]) parts.push(g(B(0.03, 0.42, 0.55), '#ffd890', [s * (W / 2 + 0.02), y0 + 1.15, -0.4], 1.6), p(B(0.04, 0.54, 0.67), trim, [s * (W / 2 + 0.005), y0 + 1.15, -0.4]))
  // iron wheels and axles
  for (const z of [-1.15, 1.15]) {
    for (const s of [-1, 1]) parts.push(p(Cy(0.36, 0.36, 0.07, 12), '#2e2e34', [s * 1.04, 0.36, z], [0, 0, Math.PI / 2]), p(Cy(0.08, 0.08, 0.1, 8), '#55555c', [s * 1.08, 0.36, z], [0, 0, Math.PI / 2]))
    parts.push(p(Cy(0.04, 0.04, 2.1, 6), '#2e2e34', [0, 0.36, z], [0, 0, Math.PI / 2]))
  }
  return buildProp(parts)
})()

/** a covered hay rack on legs (long side along X), heaped with hay */
export const HAY_RACK: Prop = buildProp([
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.09, 1.25, 0.09), '#6b5040', [sx * 1.0, 0.62, sz * 0.32]))),
  ...[-1, 1].map((sz) => p(B(2.1, 0.08, 0.08), '#6b5040', [0, 1.2, sz * 0.42])),
  ...Array.from({ length: 9 }, (_, i) => [-1, 1].map((sz) => p(B(0.04, 0.7, 0.04), '#7a5a44', [-0.9 + i * 0.225, 0.9, sz * 0.27], [sz * 0.35, 0, 0]))).flat(),
  p(B(2.0, 0.12, 0.5), '#6b5040', [0, 0.6, 0]),
  p(Sp(0.5, 8, 6), '#c8a050', [0, 1.12, 0], [0, 0, 0], [2.0, 0.5, 0.6]),
  ...[-1, 1].map((sx) => p(B(0.06, 0.5, 0.06), '#6b5040', [sx * 1.0, 1.45, 0])),
  ...[-1, 1].map((sz) => p(B(2.3, 0.04, 0.56), '#5a4636', [0, 1.62, sz * 0.23], [sz * 0.55, 0, 0])),
])

/** a wooden feed trough on legs, its sides splayed, half full of snow */
export const TROUGH: Prop = buildProp([
  ...[-1, 1].map((sz) => p(B(1.7, 0.32, 0.05), '#7a5a44', [0, 0.52, sz * 0.22], [sz * -0.35, 0, 0])),
  ...[-1, 1].map((sx) => p(B(0.05, 0.3, 0.5), '#6b5040', [sx * 0.85, 0.5, 0])),
  p(B(1.66, 0.05, 0.28), '#6b5040', [0, 0.38, 0]),
  p(B(1.6, 0.06, 0.36), '#f2f4fa', [0, 0.5, 0]),
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.07, 0.4, 0.07), '#5a4636', [sx * 0.72, 0.2, sz * 0.15], [sz * 0.25, 0, 0]))),
])

/** a stone cairn with a fingerpost stuck in its top */
export const CAIRN: Prop = buildProp([
  p(Rock(0.75, 141, 0.2, 1.8, 1), '#7e7872', [0, 0.32, 0], [0, 0, 0], [1.3, 0.6, 1.2]),
  p(Rock(0.55, 142, 0.2, 1.8, 1), '#8a847e', [0.05, 0.8, -0.05], [0, 0, 0], [1.1, 0.65, 1.05]),
  p(Rock(0.4, 143, 0.2, 1.8, 1), '#77716b', [-0.03, 1.16, 0.02], [0, 0, 0], [1, 0.7, 1]),
  p(Rock(0.26, 144, 0.2, 1.8, 0), '#8a847e', [0.02, 1.44, 0]),
  ...[0, 1, 2, 3, 4, 5].map((i) => p(Rock(0.22 + (i % 3) * 0.05, 150 + i, 0.25, 2, 0), i % 2 ? '#857f79' : '#706a65', [Math.cos(i * 1.1) * 1.05, 0.08, Math.sin(i * 1.1) * 0.95])),
  p(Cy(0.055, 0.065, 2.5, 6), '#6b5040', [0, 1.55, 0]),
  p(Co(0.08, 0.12, 6), '#6b5040', [0, 2.86, 0]),
  ...[0.0, 2.1, 3.9].map((a, i) => p(B(0.85, 0.17, 0.04), '#e8dcc0', [Math.cos(a) * 0.42, 2.6 - i * 0.24, -Math.sin(a) * 0.42], [0, a, 0])),
  ...[0.0, 2.1, 3.9].map((a, i) => p(B(0.14, 0.14, 0.041), '#e8dcc0', [Math.cos(a) * 0.86, 2.6 - i * 0.24, -Math.sin(a) * 0.86], [0, a, Math.PI / 4])),
])

/** a coin telescope on a green pedestal, looking along +Z */
export const TELESCOPE: Prop = buildProp([
  p(Cy(0.2, 0.24, 0.1, 10), '#2e5b45', [0, 0.05, 0]),
  p(Cy(0.07, 0.11, 1.05, 8), '#2e5b45', [0, 0.6, 0]),
  p(Sp(0.13, 8, 6), '#2e5b45', [0, 1.15, 0]),
  p(Cy(0.08, 0.11, 0.72, 10), '#c8a040', [0, 1.22, 0.08], [1.75, 0, 0]),
  p(Cy(0.125, 0.125, 0.06, 10), '#b08a30', [0, 1.16, 0.43], [1.75, 0, 0]),
  p(Cy(0.05, 0.05, 0.08, 8), '#2a2a30', [0, 1.28, -0.28], [1.75, 0, 0]),
])

export const HAYRICK: Prop = buildProp([
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(Cy(0.12, 0.22, 0.5, 6), '#8a8580', [sx * 1.0, 0.25, sz * 1.0]))),
  p(Cy(1.7, 1.75, 1.9, 12), '#c8a456', [0, 1.45, 0]),
  p(Co(1.95, 1.7, 12), '#b8944a', [0, 3.25, 0]),
  p(Dome(1.55, 12, 5), '#f6f8fd', [0, 3.35, 0], [0, 0, 0], [1, 0.55, 1]),
  ...[1.0, 1.9].map((y) => p(Cy(1.77, 1.77, 0.06, 12), '#7a6234', [0, y, 0])),
  p(Cy(0.04, 0.04, 0.9, 4), '#5a4636', [0, 4.2, 0]),
])

/** a timber milk stand by the lane, churns waiting for the train */
export const MILK_STAND: Prop = buildProp([
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.16, 1.0, 0.16), PAL.woodDark, [sx * 1.1, 0.5, sz * 0.5]))),
  p(B(2.6, 0.12, 1.3), PAL.wood, [0, 1.06, 0]),
  p(B(1.0, 0.1, 0.5), PAL.wood, [1.9, 0.5, 0.2]),
  ...[-0.8, -0.25, 0.3, 0.85].flatMap((x, i) => [
    p(Cy(0.24, 0.27, 0.62, 10), i % 2 ? '#aeb3bb' : '#bfc4cc', [x, 1.43, i % 2 ? 0.15 : -0.12]),
    p(Cy(0.17, 0.24, 0.2, 10), '#b9bec6', [x, 1.84, i % 2 ? 0.15 : -0.12]),
    p(Cy(0.19, 0.19, 0.08, 10), '#9aa0a8', [x, 1.97, i % 2 ? 0.15 : -0.12]),
  ]),
])

/** a coal merchant's two-wheeled cart, shafts resting on the ground */
export const COAL_CART: Prop = buildProp([
  ...[-1, 1].map((s) => p(Cy(0.65, 0.65, 0.1, 14), '#4a3a2e', [s * 0.95, 0.65, 0], alongX)),
  ...[-1, 1].map((s) => p(Cy(0.12, 0.12, 0.14, 8), '#2b2a2e', [s * 0.98, 0.65, 0], alongX)),
  p(Cy(0.05, 0.05, 2.0, 6), '#2b2a2e', [0, 0.65, 0], alongX),
  p(B(1.6, 0.55, 2.3), '#5a4636', [0, 1.15, -0.1]),
  p(B(1.66, 0.08, 2.36), '#3e3028', [0, 1.44, -0.1]),
  p(Rock(1, 61, 0.15, 2), PAL.coal, [0, 1.4, -0.1], [0, 0, 0], [0.7, 0.3, 1.0]),
  ...[-0.35, 0.35].map((x) => p(Sp(0.3, 8, 6), '#2a2a30', [x, 1.55, 0.7], [0, 0, 0], [1, 0.8, 0.9])),
  ...[-0.5, 0.5].map((x) => p(B(0.08, 0.08, 2.6), PAL.woodDark, [x, 0.55, 2.2], [0.36, 0, 0])),
])

/** a platelayers' canvas tent */
export const TENT: Prop = (() => {
  const parts: Part[] = []
  const pitch = 0.6, half = 1.3, slope = half / Math.sin(pitch)
  for (const s of [-1, 1]) parts.push(p(B(slope, 0.05, 2.6), '#d8ccae', [(s * half) / 2, (Math.cos(pitch) * slope) / 2, 0], [0, 0, -s * (Math.PI / 2 - pitch)]))
  const end = new THREE.Shape()
  end.moveTo(-half, 0)
  end.lineTo(half, 0)
  end.lineTo(0, Math.cos(pitch) * slope)
  end.closePath()
  parts.push(p(new THREE.ExtrudeGeometry(end, { depth: 0.05, bevelEnabled: false }), '#c9bc9c', [0, 0, -1.3]))
  parts.push(p(Cy(0.03, 0.03, 2.9, 4), '#5a4636', [0, Math.cos(pitch) * slope + 0.02, 0], alongZ))
  for (const z of [-1.35, 1.35]) parts.push(p(Cy(0.03, 0.03, Math.cos(pitch) * slope + 0.2, 4), '#5a4636', [0, (Math.cos(pitch) * slope) / 2, z]))
  parts.push(p(B(0.9, 0.05, 1.0), '#c9bc9c', [0.75, 0.6, 1.55], [0.3, 0.5, -0.9]))
  parts.push(p(B(1.2, 0.18, 0.5), '#5a5e3e', [-0.4, 0.09, 0.4]))
  return buildProp(parts)
})()

/** toolbox, jack, crowbar and the broken rail they are mending */
export const REPAIR_KIT: Prop = buildProp([
  p(B(0.7, 0.32, 0.34), '#a83226', [0, 0.16, 0]),
  p(B(0.72, 0.05, 0.36), '#7e241c', [0, 0.33, 0]),
  p(B(0.3, 0.05, 0.04), '#2b2a2e', [0, 0.39, 0]),
  p(Cy(0.12, 0.17, 0.42, 8), '#2f3036', [0.75, 0.21, 0.35]),
  p(Cy(0.07, 0.07, 0.22, 6), '#5a5e66', [0.75, 0.52, 0.35]),
  p(B(0.5, 0.05, 0.06), '#2f3036', [0.95, 0.12, 0.35], [0, 0.3, 0]),
  p(B(0.05, 0.05, 1.5), '#3a3a40', [-0.5, 0.03, 0.6], [0, 0.4, 0]),
  p(B(0.06, 0.03, 0.4), '#5a5e66', [0.3, 0.02, -0.45], [0, 1.2, 0]),
  p(B(3.2, 0.15, 0.08), '#6e5a52', [0.6, 0.075, -1.0], [0, 0.12, 0]),
  p(B(1.4, 0.15, 0.08), '#6e5a52', [-0.9, 0.11, -1.5], [0.1, -0.5, 0.06]),
  p(B(0.1, 0.16, 0.09), '#c9ced8', [2.2, 0.08, -0.82], [0, 0.12, 0]),
])

/** an iron brazier on three legs, coals glowing */
export const BRAZIER: Prop = buildProp([
  ...[0, 2.1, 4.2].map((a) => p(B(0.05, 0.95, 0.05), '#2b2a2e', [Math.cos(a) * 0.22, 0.45, Math.sin(a) * 0.22], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22])),
  p(Cy(0.34, 0.22, 0.42, 9), '#2b2a2e', [0, 1.05, 0]),
  g(Sp(0.27, 8, 5), '#ff7a30', [0, 1.22, 0], 3.2, [0, 0, 0], [1, 0.45, 1]),
])

/** a woodman's sawhorse with a log, a chopping block and an axe */
export const SAWHORSE: Prop = buildProp([
  ...[-0.5, 0.5].flatMap((x) => [-1, 1].map((s) => p(B(0.08, 1.1, 0.08), '#6b5040', [x, 0.5, s * 0.22], [s * 0.42, 0, 0]))),
  p(Cy(0.17, 0.17, 1.8, 8), '#7a5a44', [0, 0.92, 0], alongX),
  ...[-1, 1].map((s) => p(Cy(0.15, 0.15, 0.02, 8), '#d8b98a', [s * 0.9, 0.92, 0], alongX)),
  p(Cy(0.3, 0.32, 0.5, 9), '#7a5a44', [1.4, 0.25, 0.5]),
  p(Cy(0.28, 0.28, 0.02, 9), '#d8b98a', [1.4, 0.51, 0.5]),
  p(B(0.05, 0.6, 0.05), '#a07850', [1.4, 0.75, 0.5], [0.3, 0, 0.2]),
  p(B(0.04, 0.12, 0.2), '#5a5e66', [1.47, 1.03, 0.58], [0.3, 0, 0.2]),
  ...[0, 1, 2].map((i) => p(Cy(0.1, 0.1, 0.45, 6), '#8a6a4a', [1.9 + i * 0.12, 0.08, -0.1 + i * 0.2], [Math.PI / 2, i, 0])),
])

/** a pile of ore / spoil rock, rust-stained */
export const ORE_HEAP: Prop = buildProp([
  p(Rock(1, 131, 0.2, 1.8, 1), '#6e5a4e', [0, 0, 0], [0, 0, 0], [1.4, 0.7, 1.1]),
  p(Rock(0.6, 132, 0.2, 2), '#8a5a3e', [0.9, 0.1, 0.5], [0, 0, 0], [1, 0.7, 1]),
  p(Rock(0.4, 133, 0.2, 2), '#5a524e', [-0.9, 0.05, -0.4]),
])
