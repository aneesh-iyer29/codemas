/**
 * Props for Rail Valley's smaller set pieces: kerb stones and snowbanks along the spoke path, the platelayers'
 * trolley by the lineside hut, the disused yard crane and the sleeper walls of the coal bays on the yard
 * apron, snow fences and a ruined cottage on the outer slope, and the snow forts of the snowball fight on the
 * sledging hill, the Christmas-tree plantation, and the old engine pensioned off in the field beyond the
 * viaduct. Same conventions as props.ts: y = 0 is the ground (or the rail bed), local +Z is forward.
 */
import { buildProp, type Part, type Prop } from '../scatter'
import { rng } from '../../shape'
import { alongX, alongZ, B, Co, Cy, Dome, g, Ic, p, Rock, Sp } from './parts'
import { RAIL_TOP } from './track'

const IRON = '#36353b', RUST = '#7c4630', RUST_DARK = '#5e3a2c', WOOD = '#6b5646', WOOD_DARK = '#4b3b30', SNOW = '#f5f7fc', STONE = '#8c857e'

/** a low rounded kerb stone edging the path (snow collects on top) */
export const KERB: Prop = buildProp([p(Rock(0.22, 503, 0.16, 1.7, 1), '#8f8983', [0, 0.05, 0], [0, 0, 0], [1.5, 0.62, 1.05])])

/** a little pyramid of snowballs, ready for the fight */
export const SNOWBALLS: Prop = buildProp([
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(Ic(0.14, 1), SNOW, [sx * 0.145, 0.13, sz * 0.145]))),
  p(Ic(0.14, 1), SNOW, [0, 0.36, 0]),
  p(Ic(0.13, 1), '#eef2fa', [0.42, 0.11, 0.1]),
])

/** a slatted snow fence panel, 3 m long, leaning a little into the wind (-Z) */
export const SNOW_FENCE: Prop = (() => {
  const parts: Part[] = []
  for (const x of [-1.5, 1.5]) parts.push(p(B(0.11, 1.6, 0.11), WOOD_DARK, [x, 0.72, 0]))
  for (const y of [0.32, 1.12]) parts.push(p(B(3.15, 0.07, 0.05), WOOD, [0, y, -0.07]))
  const rand = rng(77)
  for (let i = 0; i < 13; i++) {
    const h = 1.18 + rand() * 0.14
    parts.push(p(B(0.1, h, 0.025), i % 3 === 1 ? '#6f6258' : '#7f7064', [-1.38 + i * 0.23, h / 2 + 0.06, -0.1], [0, 0, (rand() - 0.5) * 0.06]))
  }
  // the whole panel leans back a little (about its foot)
  const th = -0.09, c = Math.cos(th), s = Math.sin(th)
  return buildProp(
    parts.map((q) => {
      const [x, y, z] = q.pos ?? [0, 0, 0]
      return { ...q, pos: [x, y * c - z * s, y * s + z * c], rot: [(q.rot?.[0] ?? 0) + th, q.rot?.[1] ?? 0, q.rot?.[2] ?? 0] }
    }),
  )
})()

/**
 * The platelayers' trolley: a timber deck on four small wheels, loaded with rails, a toolbox and a lamp. On its
 * rails (wheels on the rail heads) or lifted off the line onto two sleeper blocks beside the hut.
 */
function trolleyProp(onBlocks: boolean): Prop {
  const r = 0.26, base = onBlocks ? 0.2 : RAIL_TOP, ay = base + r
  const parts: Part[] = []
  for (const z of [-0.75, 0.75]) {
    for (const s of [-1, 1]) parts.push(p(Cy(r, r, 0.08, 12), '#2b2a2e', [(s * 1.435) / 2, ay, z], alongX))
    parts.push(p(Cy(0.04, 0.04, 1.5, 6), IRON, [0, ay, z], alongX))
    if (onBlocks) parts.push(p(B(2.2, 0.2, 0.28), z > 0 ? '#4e3c2f' : '#5a4636', [0, 0.1, z], [0, z * 0.04, 0]))
  }
  parts.push(
    ...[-0.62, 0.62].map((x) => p(B(0.12, 0.14, 2.3), IRON, [x, ay + 0.12, 0])),
    p(B(1.7, 0.09, 2.4), '#8a6c50', [0, ay + 0.23, 0]),
    // a couple of rails and a bundle of fishplates
    ...[-0.32, 0.12].map((x) => p(B(0.08, 0.13, 2.6), '#55525a', [x, ay + 0.34, -0.05])),
    p(B(0.5, 0.1, 0.3), RUST, [0.5, ay + 0.33, 0.7]),
    // toolbox, a shovel and a lamp
    p(B(0.55, 0.32, 0.36), '#3e5a48', [0.42, ay + 0.43, -0.6]),
    p(B(0.57, 0.05, 0.38), '#2f4638', [0.42, ay + 0.61, -0.6]),
    p(Cy(0.025, 0.025, 1.3, 5), WOOD, [-0.62, ay + 0.65, 0.6], [0.5, 0, 0.25]),
    p(B(0.24, 0.03, 0.3), IRON, [-0.78, ay + 0.15, 1.12], [0.5, 0, 0.25]),
    p(B(0.14, 0.2, 0.14), '#2a2a30', [0.42, ay + 0.73, -0.25]),
    g(Cy(0.05, 0.05, 0.12, 6), '#ffc979', [0.42, ay + 0.74, -0.25], 2.6),
    // the push bar
    ...[-0.6, 0.6].map((x) => p(Cy(0.03, 0.03, 0.9, 5), IRON, [x, ay + 0.6, 1.3], [-0.5, 0, 0])),
    p(Cy(0.035, 0.035, 1.3, 5), IRON, [0, ay + 0.98, 1.52], alongX),
  )
  return buildProp(parts)
}
export const TROLLEY = trolleyProp(false)
export const TROLLEY_ON_BLOCKS = trolleyProp(true)

/** a sleeper laid across a bank as a step, pegged with two stakes */
export const STEP: Prop = buildProp([
  p(B(1.7, 0.16, 0.28), '#55432f', [0, 0.04, 0]),
  ...[-0.7, 0.7].map((x) => p(B(0.07, 0.3, 0.07), '#4a3a2c', [x, 0.08, 0.2])),
])

/** A disused hand crane on a stone plinth: cast-iron post, a riveted jib out along +Z, winch and hook. */
export const YARD_CRANE: Prop = (() => {
  const parts: Part[] = []
  parts.push(p(B(1.8, 0.7, 1.8), STONE, [0, 0.35, 0]), p(B(1.95, 0.12, 1.95), '#7a736c', [0, 0.72, 0]))
  parts.push(p(Cy(0.17, 0.24, 4.7, 10), IRON, [0, 0.78 + 2.35, 0]), p(Cy(0.26, 0.26, 0.2, 10), RUST_DARK, [0, 5.5, 0]))
  /** a straight member between two points (in the post's y-z plane) */
  const member = (y0: number, z0: number, y1: number, z1: number, w: number, h: number, x: number, color: string) => {
    const len = Math.hypot(y1 - y0, z1 - z0)
    parts.push(p(B(w, h, len), color, [x, (y0 + y1) / 2, (z0 + z1) / 2], [-Math.atan2(y1 - y0, z1 - z0), 0, 0]))
  }
  const tip: [number, number] = [4.75, 4.6]
  // the strut from low on the post up to the tip (two channels), the ties from the post top to the tip
  for (const x of [-0.15, 0.15]) member(1.7, 0.2, tip[0], tip[1], 0.08, 0.2, x, RUST)
  for (const x of [-0.1, 0.1]) member(5.4, 0.1, tip[0] + 0.15, tip[1], 0.05, 0.08, x, IRON)
  // lattice web between strut and tie
  for (let k = 1; k <= 4; k++) {
    const t = k / 5
    const zs = 0.2 + (tip[1] - 0.2) * t, ys = 1.7 + (tip[0] - 1.7) * t
    const zt = 0.1 + (tip[1] - 0.1) * t, yt = 5.4 + (tip[0] + 0.15 - 5.4) * t
    member(ys, zs, yt, zt + (k % 2 ? 0.35 : -0.35), 0.24, 0.05, 0, RUST_DARK)
  }
  // sheave at the tip, the rope and the hook block hanging over the track
  parts.push(p(Cy(0.22, 0.22, 0.1, 12), IRON, [0, tip[0] + 0.05, tip[1]], alongX))
  parts.push(p(Cy(0.02, 0.02, 2.2, 4), '#2a2a2e', [0, tip[0] - 1.1, tip[1] + 0.2]))
  parts.push(p(B(0.22, 0.34, 0.18), RUST_DARK, [0, tip[0] - 2.3, tip[1] + 0.2]), p(Co(0.09, 0.22, 6), IRON, [0, tip[0] - 2.55, tip[1] + 0.2], [Math.PI, 0, 0]))
  // the winch: drum, gear wheel, crank handles, a counterweight box behind
  parts.push(p(Cy(0.2, 0.2, 0.62, 10), IRON, [0, 1.55, -0.45], alongX))
  for (const s of [-1, 1]) parts.push(p(Cy(0.38, 0.38, 0.05, 14), RUST, [s * 0.34, 1.55, -0.45], alongX), p(B(0.05, 0.42, 0.05), IRON, [s * 0.45, 1.36, -0.58], [0.6, 0, 0]))
  parts.push(p(B(0.8, 0.7, 0.7), '#4a4950', [0, 1.15, -0.95]))
  // a rusty notice and a coil of old rope at the foot
  parts.push(p(B(0.5, 0.36, 0.04), '#c9b98a', [0, 1.1, 0.92]))
  parts.push(p(Cy(0.3, 0.3, 0.12, 12), '#7a6a52', [0.55, 0.84, 0.55]))
  return buildProp(parts)
})()

/** a low wall of old sleepers (three courses between two rail posts): the divider of a coal bay */
export const SLEEPER_WALL: Prop = buildProp([
  ...[0, 1, 2].map((k) => p(B(2.6, 0.22, 0.26), k % 2 ? '#4e3c2f' : '#5a4636', [0, 0.11 + k * 0.23, 0], [0, (k - 1) * 0.02, 0])),
  ...[-1.38, 1.38].map((x) => p(B(0.12, 0.95, 0.12), '#55525a', [x, 0.47, 0.18])),
])

/** A roofless stone cottage: broken walls stepping down, a gable and its chimney, a fallen roof beam, snow inside. */
export const RUIN: Prop = (() => {
  const W = 6.4, D = 4.6, T = 0.45
  const rand = rng(1907)
  const tones = [STONE, '#857d75', '#938b82', '#7d766f']
  const parts: Part[] = []
  /** a wall along X (z fixed) or along Z (x fixed) built of stepped columns; `gap(c)` leaves doors/windows */
  const wall = (len: number, along: 'x' | 'z', fixed: number, hFn: (f: number) => number, gap: (f: number) => [number, number] | null) => {
    const n = Math.round(len / 0.55)
    const w = len / n
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n
      const c = -len / 2 + (i + 0.5) * w
      const h = hFn(f) * (0.9 + rand() * 0.2)
      const g0 = gap(f)
      const tone = tones[Math.floor(rand() * tones.length)]
      const put = (y0: number, y1: number) => {
        if (y1 - y0 < 0.1) return
        const pos: [number, number, number] = along === 'x' ? [c, (y0 + y1) / 2, fixed] : [fixed, (y0 + y1) / 2, c]
        const size: [number, number, number] = along === 'x' ? [w + 0.02, y1 - y0, T] : [T, y1 - y0, w + 0.02]
        parts.push(p(B(...size), tone, pos))
        // a cap of snow on every broken top
        if (y1 === h) {
          const cap: [number, number, number] = along === 'x' ? [w + 0.08, 0.1 + rand() * 0.06, T + 0.1] : [T + 0.1, 0.1 + rand() * 0.06, w + 0.08]
          parts.push(p(B(...cap), SNOW, along === 'x' ? [c, h + 0.04, fixed] : [fixed, h + 0.04, c]))
        }
      }
      if (!g0) put(0, h)
      else {
        put(0, g0[0])
        if (g0[1] < h) put(g0[1], h)
      }
    }
  }
  // front wall (+Z) with the doorway and a window, back wall half fallen, the gable end standing tall
  wall(W, 'x', D / 2, (f) => 1.6 + 0.9 * Math.sin(f * 3.1 + 0.4), (f) => (f > 0.36 && f < 0.52 ? [0, 9] : f > 0.66 && f < 0.82 ? [0.95, 1.85] : null))
  wall(W, 'x', -D / 2, (f) => 0.5 + 1.7 * f * f, () => null)
  wall(D - T, 'z', W / 2 - T / 2, (f) => 2.6 + 1.5 * (1 - Math.abs(f - 0.5) * 2), (f) => (f > 0.4 && f < 0.6 ? [1.1, 1.9] : null))
  wall(D - T, 'z', -W / 2 + T / 2, (f) => 0.9 + 0.5 * f, () => null)
  // the chimney stack on the gable
  parts.push(p(B(0.8, 4.9, 0.7), '#7d766f', [W / 2 - 0.2, 2.45, 0]), p(B(0.9, 0.18, 0.8), '#6c665f', [W / 2 - 0.2, 4.95, 0]))
  parts.push(p(Dome(1, 8, 4), SNOW, [W / 2 - 0.2, 5.03, 0], [0, 0, 0], [0.5, 0.16, 0.44]))
  // a fallen roof beam resting on the back wall, a couple of rafters, rubble round about
  parts.push(p(B(0.22, 0.22, 4.8), WOOD_DARK, [-0.6, 0.85, -0.3], [0.3, 0.5, 0.1]), p(B(0.14, 0.14, 2.6), WOOD, [1.2, 0.35, 0.6], [0, -0.8, 0.12]))
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2, d = 3.6 + rand() * 1.6
    parts.push(p(Rock(0.22 + rand() * 0.2, 1900 + i, 0.2, 2, 0), tones[i % 4], [Math.cos(a) * d * 1.1, 0.08, Math.sin(a) * d * 0.8], [rand(), rand() * 3, rand()]))
  }
  // snow drifted inside the walls
  parts.push(p(B(W - 2 * T, 0.3, D - 2 * T), SNOW, [0, 0.15, 0]))
  parts.push(p(Dome(1, 10, 5), SNOW, [-1.4, 0.2, -1.1], [0, 0, 0], [1.4, 0.5, 0.8]), p(Dome(1, 10, 5), SNOW, [1.6, 0.2, 0.9], [0, 0, 0], [1.1, 0.4, 0.8]))
  return buildProp(parts)
})()

/** a snow fort: a curved wall of snow blocks two courses high (open side toward -Z), a flag on a stick */
export function snowFortProp(flag: string): Prop {
  const parts: Part[] = []
  const R = 2.0
  for (let k = 0; k < 7; k++) {
    const a = -0.66 + k * 0.22
    parts.push(p(B(0.6, 0.42, 0.48), k % 2 ? '#eef2f9' : SNOW, [Math.sin(a) * R, 0.21, Math.cos(a) * R], [0, a, 0]))
  }
  for (let k = 0; k < 6; k++) {
    const a = -0.55 + k * 0.22
    parts.push(p(B(0.58, 0.4, 0.46), k % 2 ? SNOW : '#e9eef7', [Math.sin(a) * R, 0.62, Math.cos(a) * R], [0, a + 0.05, 0]))
  }
  for (let k = 0; k < 3; k++) {
    const a = -0.22 + k * 0.22
    parts.push(p(B(0.56, 0.36, 0.44), SNOW, [Math.sin(a) * R, 1.0, Math.cos(a) * R], [0, a, 0]))
  }
  parts.push(p(Cy(0.025, 0.03, 1.9, 5), '#6a5440', [0.5, 1.15, R - 0.1]), p(B(0.03, 0.34, 0.5), flag, [0.5, 1.9, R + 0.15]))
  // snowballs stacked behind the wall
  for (const [x, z] of [[-0.5, 1.3], [0.7, 1.2]] as const) {
    for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]] as const) parts.push(p(Ic(0.13, 1), SNOW, [x + dx, 0.12, z + dz]))
    parts.push(p(Ic(0.13, 1), SNOW, [x, 0.34, z]))
  }
  return buildProp(parts)
}

/** a battered wooden sign on two posts at the foot of the sledging hill */
export const HILL_SIGN: Prop = buildProp([
  ...[-0.55, 0.55].map((x) => p(B(0.09, 1.5, 0.09), WOOD_DARK, [x, 0.75, 0])),
  p(B(1.4, 0.5, 0.05), '#c9a66a', [0, 1.25, 0.05], [0, 0, 0.04]),
  p(B(1.0, 0.07, 0.055), '#8e1e2c', [0, 1.32, 0.06], [0, 0, 0.04]),
  p(B(0.7, 0.06, 0.055), '#3a5a8a', [-0.05, 1.16, 0.06], [0, 0, 0.04]),
  p(Sp(0.05, 6, 4), SNOW, [0.6, 1.52, 0.05]),
])

/** a red-and-white snow pole marking the path edge (the old way through the drifts) */
export const SNOW_POLE: Prop = buildProp([
  ...[0, 1, 2, 3].map((k) => p(Cy(0.045, 0.045, 0.45, 6), k % 2 ? '#f2efe8' : '#c8302a', [0, 0.22 + k * 0.45, 0])),
  p(Cy(0.07, 0.08, 0.12, 6), '#3a3a40', [0, 0.06, 0]),
])

// ---------------------------------------------------------------------------------------------------------
// the Christmas-tree plantation: young firs in rows, cut trees bound with twine, a loaded sledge, a stack

const FIR = ['#2d5646', '#315c4b', '#356250', '#3a6855']

/** a young fir from the plantation (about 2.15 m tall at s = 1): a short stem and four tiers, a touch lopsided */
export const YOUNG_FIR: Prop = buildProp([
  p(Cy(0.05, 0.07, 0.36, 5), '#4a3a2e', [0, 0.18, 0]),
  p(Co(0.78, 0.95, 9), FIR[0], [0, 0.72, 0]),
  p(Co(0.62, 0.85, 9), FIR[1], [0.03, 1.12, 0.02], [0, 0.35, 0]),
  p(Co(0.45, 0.75, 8), FIR[2], [0, 1.5, -0.02], [0, 0.8, 0]),
  p(Co(0.26, 0.6, 7), FIR[3], [0.01, 1.85, 0], [0, 1.3, 0]),
])

/** a cut fir lying on its side, bound with twine: centre (x, y, z), tip along local +X turned by `ry`, ~2.2 m */
function cutFir(parts: Part[], x: number, y: number, z: number, ry: number, s = 1) {
  const ax = Math.cos(ry), az = -Math.sin(ry)
  const lie: [number, number, number] = [0, ry, -Math.PI / 2]
  const r = 0.42 * s, h = 1.9 * s
  parts.push(p(Co(r, h, 8), FIR[Math.round(s * 10) % 4], [x, y, z], lie))
  parts.push(p(Cy(0.05, 0.06, 0.36, 5), '#5a4636', [x - ax * (h / 2 + 0.15), y, z - az * (h / 2 + 0.15)], lie))
  parts.push(p(Cy(0.065, 0.065, 0.02, 6), '#c9a878', [x - ax * (h / 2 + 0.33), y, z - az * (h / 2 + 0.33)], lie))
  // two bands of twine where the branches are tied in
  for (const t of [-0.3, 0.28]) {
    const rb = (r * (h / 2 - t * h)) / h + 0.012
    parts.push(p(Cy(rb, rb, 0.05, 8), '#b89a6a', [x + ax * t * h, y, z + az * t * h], lie))
  }
}

/** a work sledge loaded with three cut firs, a pull rope looped over its curled front (runners along Z) */
export const TREE_SLEDGE: Prop = (() => {
  const parts: Part[] = []
  for (const s of [-1, 1]) {
    parts.push(p(B(0.07, 0.08, 2.5), '#8e1e2c', [s * 0.52, 0.04, 0]), p(B(0.07, 0.08, 0.42), '#8e1e2c', [s * 0.52, 0.16, 1.38], [-0.75, 0, 0]))
    for (const z of [-0.9, 0, 0.9]) parts.push(p(B(0.05, 0.24, 0.05), '#6b5646', [s * 0.52, 0.2, z]))
  }
  parts.push(p(B(1.18, 0.06, 2.3), '#8a6c50', [0, 0.33, 0]))
  cutFir(parts, -0.28, 0.72, -0.05, -Math.PI / 2, 0.9)
  cutFir(parts, 0.28, 0.72, 0.08, -Math.PI / 2, 0.95)
  cutFir(parts, 0.02, 1.08, -0.15, -Math.PI / 2, 0.85)
  parts.push(p(Cy(0.018, 0.018, 1.4, 4), '#7a6a52', [0, 0.2, 2.0], [1.35, 0, 0]))
  parts.push(p(B(0.5, 0.04, 0.04), '#3a3a40', [0, 0.12, 2.68]))
  return buildProp(parts)
})()

/** cut firs stacked three layers deep on two old sleepers, waiting for the goods train (trees along X) */
export const TREE_STACK: Prop = (() => {
  const parts: Part[] = []
  for (const x of [-0.6, 0.6]) parts.push(p(B(0.24, 0.16, 2.5), '#5a4636', [x, 0.08, 0]))
  for (const [n, y] of [[4, 0.56], [3, 1.08], [2, 1.58]] as const)
    for (let i = 0; i < n; i++) cutFir(parts, ((i * 5) % 3) * 0.06, y, (i - (n - 1) / 2) * 0.62, ((i * 3) % 2) * 0.05, 0.94 + ((i * 7) % 3) * 0.04)
  return buildProp(parts)
})()

/**
 * The valley's first engine, pensioned off at the end of a lifted siding in the field beyond the viaduct: a
 * little tank engine in faded green with rust running down its tanks, snow on the boiler, tanks and the
 * sagging cab roof, icicles, drifted to the axles on the windward side (-X), and a ladder the village children
 * lean on the cab. It stands on the last few yards of weedy track (local z -7.0 to +6.2), smokebox toward +Z.
 */
export const OLD_ENGINE: Prop = (() => {
  const parts: Part[] = []
  const rand = rng(7311)
  const GREEN = '#4f6858', GREEN_DARK = '#40574a', IRON_DARK = '#38333a', BRASS = '#8e7c4c', ICE = '#dce8f4', DARK = '#1d1a1e'
  const SLEEPERS = ['#5a4636', '#4e3c2f', '#664f3c', '#57483d']
  // the stub: ballast half under the snow, uneven sleepers with two gone, rusty rails
  parts.push(p(B(2.9, 0.12, 13.2), '#7a736c', [0, 0.06, -0.4]))
  for (let k = 0; k < 17; k++) {
    const jx = (rand() - 0.5) * 0.14, jr = (rand() - 0.5) * 0.14
    if (k === 3 || k === 12) continue
    parts.push(p(B(2.4, 0.14, 0.24), SLEEPERS[k % 4], [jx, 0.19, -6.7 + k * 0.78], [0, jr, 0]))
  }
  for (const s of [-1, 1]) parts.push(p(B(0.075, 0.15, 13.0), '#6a5046', [s * 0.7175, 0.335, -0.4]))
  const Y = RAIL_TOP, E = 0.3
  // wheels and rods
  for (const z of [-1.6, 0, 1.6])
    for (const s of [-1, 1]) {
      parts.push(p(Cy(0.6, 0.6, 0.12, 14), '#2f2b2f', [s * 0.72, Y + 0.6, E + z], alongX))
      parts.push(p(Cy(0.15, 0.15, 0.18, 8), RUST, [s * 0.8, Y + 0.6, E + z], alongX))
    }
  for (const s of [-1, 1]) parts.push(p(B(0.06, 0.1, 3.5), '#55505a', [s * 0.87, Y + 0.42, E]))
  // frames, running plate, boiler, smokebox, tanks
  parts.push(p(B(2.0, 0.5, 7.0), IRON_DARK, [0, Y + 1.0, E]))
  parts.push(p(B(2.6, 0.08, 7.3), RUST_DARK, [0, Y + 1.3, E]))
  parts.push(p(Cy(0.78, 0.78, 4.2, 16), GREEN, [0, Y + 2.15, E + 0.9], alongZ))
  parts.push(p(Cy(0.82, 0.82, 0.9, 16), IRON_DARK, [0, Y + 2.15, E + 3.1], alongZ))
  parts.push(p(Cy(0.52, 0.52, 0.06, 12), '#2a272b', [0, Y + 2.15, E + 3.56], alongZ))
  for (const z of [-0.3, 0.9, 2.1]) parts.push(p(Cy(0.8, 0.8, 0.07, 16), BRASS, [0, Y + 2.15, E + z], alongZ))
  for (const s of [-1, 1]) {
    parts.push(p(B(0.55, 1.3, 3.4), GREEN, [s * 1.05, Y + 1.95, E + 0.6]))
    parts.push(p(B(0.57, 0.06, 3.42), GREEN_DARK, [s * 1.05, Y + 2.6, E + 0.6]))
    for (const z of [-0.7, 0.4, 1.5]) parts.push(p(B(0.02, 0.45 + rand() * 0.45, 0.14 + rand() * 0.06), RUST, [s * 1.335, Y + 1.9, E + z + rand() * 0.3]))
  }
  // the chimney has lost its cap; the dome is green with age
  parts.push(p(Cy(0.22, 0.28, 0.85, 10), IRON_DARK, [0, Y + 3.25, E + 3.0]))
  parts.push(p(Cy(0.3, 0.3, 0.45, 10), BRASS, [0, Y + 3.05, E + 1.2]))
  parts.push(p(Sp(0.3, 10, 5), '#7d8a6a', [0, Y + 3.28, E + 1.2], [0, 0, 0], [1, 0.7, 1]))
  // cab with a sagging roof and dark empty windows, the coal bunker behind
  parts.push(p(B(2.5, 2.3, 2.3), GREEN, [0, Y + 2.45, E - 2.3]))
  parts.push(p(B(2.7, 0.16, 2.6), IRON_DARK, [0, Y + 3.66, E - 2.3], [0.04, 0, 0.05]))
  parts.push(p(B(2.3, 0.9, 1.2), IRON_DARK, [0, Y + 1.9, E - 3.4]))
  for (const s of [-1, 1]) {
    parts.push(p(B(0.04, 0.62, 0.72), DARK, [s * 1.26, Y + 2.95, E - 2.3]))
    parts.push(p(B(0.03, 0.2, 0.55), BRASS, [s * 1.265, Y + 1.95, E - 2.3]))
    parts.push(p(Cy(0.17, 0.17, 0.04, 10), DARK, [s * 0.62, Y + 3.0, E - 1.13], alongZ))
  }
  // buffer beams, faded red, and buffers
  for (const [z, d] of [[3.62, 1], [-4.08, -1]] as const) {
    parts.push(p(B(2.6, 0.32, 0.18), '#8a3a30', [0, Y + 1.05, E + z]))
    for (const x of [-0.85, 0.85]) parts.push(p(Cy(0.17, 0.17, 0.34, 8), '#3a3a40', [x, Y + 1.05, E + z + d * 0.26], alongZ))
  }
  // snow along the boiler, on the smokebox, cab roof, tanks, bunker and in the chimney
  parts.push(p(Dome(1, 12, 5), SNOW, [0, Y + 2.86, E + 0.9], [0, 0, 0], [0.6, 0.24, 2.05]))
  parts.push(p(Dome(1, 10, 4), SNOW, [0, Y + 2.9, E + 3.1], [0, 0, 0], [0.6, 0.2, 0.42]))
  parts.push(p(Dome(1, 12, 5), SNOW, [0.05, Y + 3.72, E - 2.3], [0.04, 0, 0.05], [1.36, 0.26, 1.3]))
  for (const s of [-1, 1]) parts.push(p(Dome(1, 10, 4), SNOW, [s * 1.05, Y + 2.62, E + 0.6], [0, 0, 0], [0.3, 0.14, 1.72]))
  parts.push(p(Dome(1, 8, 4), SNOW, [0, Y + 3.64, E + 3.0], [0, 0, 0], [0.3, 0.16, 0.3]))
  parts.push(p(Dome(1, 10, 4), SNOW, [0, Y + 2.33, E - 3.4], [0, 0, 0], [1.12, 0.2, 0.6]))
  // icicles from the cab roof and the tank edges
  for (let k = 0; k < 14; k++) {
    const s = k % 2 ? 1 : -1, l = 0.16 + rand() * 0.3
    const cab = k < 6
    const z = cab ? E - 3.4 + (k >> 1) * 0.85 + rand() * 0.2 : E - 0.9 + ((k - 6) >> 1) * 0.9 + rand() * 0.25
    parts.push(p(Co(cab ? 0.04 : 0.03, l, 4), ICE, [s * (cab ? 1.33 : 1.34), (cab ? Y + 3.58 : Y + 2.57) - l / 2, z], [Math.PI, 0, 0]))
  }
  // drifted to the axles on the windward side, a lower drift on the lee, snow over both ends of the track
  parts.push(p(Dome(1, 12, 5), SNOW, [-1.5, -0.05, E + 0.2], [0, 0.04, 0], [1.05, 0.95, 3.6]))
  parts.push(p(Dome(1, 10, 5), SNOW, [1.55, -0.05, E - 0.4], [0, -0.06, 0], [0.75, 0.5, 2.6]))
  parts.push(p(Dome(1, 10, 5), SNOW, [-0.2, -0.05, 5.3], [0, 0.2, 0], [1.75, 0.42, 1.4]))
  parts.push(p(Dome(1, 10, 5), SNOW, [0.3, -0.05, -5.6], [0, -0.3, 0], [1.6, 0.36, 1.3]))
  // the children's ladder up to the cab on the lee side
  const lean = Math.atan2(0.9, 2.8)
  for (const dz of [-0.22, 0.22]) parts.push(p(B(0.06, 2.95, 0.06), WOOD, [1.76, 1.4, E - 1.75 + dz], [0, 0, lean]))
  for (let k = 1; k < 6; k++) {
    const t = k / 6.2
    parts.push(p(B(0.04, 0.04, 0.48), WOOD_DARK, [2.21 - 0.9 * t, 2.8 * t, E - 1.75]))
  }
  return buildProp(parts)
})()
