/**
 * The Starfall Highlands prop families (each one instanced: one or two draw calls however many there are).
 * Every builder returns Part[] in the prop's own frame (y = 0 where it meets the ground, front = +Z) so the
 * vignettes can reuse them; the merged Props are built once, lazily, by `PROPS()`.
 */
import { buildProp, type Part, type Prop } from '../scatter'
import { BOX, CONE4, CONE6, CYL6, CYL8, CYL12, CYL20, DODECA, G, HEMI, ICO0, OCTA, orientV, P, place, rand32, RING, blobGeo, rockGeo, slabGeo, SPHERE_LO, SPIKE3, stick, heatherGeo, menhirGeo, type V3, vcPut, WEDGE } from './geo'

// ---- palette ---------------------------------------------------------------------------------------------
export const COL = {
  granite: ['#7d7a85', '#86828f', '#6f6c79', '#8d8a95', '#77747f'],
  graniteDk: '#5d5a66',
  lichen: '#8f9a86',
  lichenY: '#b8a65a',
  heather: ['#7b5a8c', '#a07ab0', '#5e4672', '#8a5f9a', '#94709f'],
  heatherBase: ['#5a4270', '#674c7c', '#71548a', '#4f3b62'],
  heatherBloom: ['#a07ab0', '#b98ac8', '#c9a0d8', '#9a6fae', '#d2a6e2'],
  heatherStem: '#4a3a3c',
  snow: '#f2f2fa',
  juniper: ['#3e5a4a', '#35503f', '#4a6a56', '#2f463a'],
  bark: '#5a4636',
  barkDk: '#3f3129',
  rowanBark: '#7a6c62',
  berry: '#c8382e',
  berryDk: '#9a2a24',
  leafOrange: '#d8892e',
  brass: '#c9a23a',
  brassDk: '#8f6e26',
  dish: '#e8ecf2',
  steel: '#9aa3b2',
  steelDk: '#4a5060',
  iron: '#2e3240',
  wood: '#8a6446',
  woodDk: '#5e4330',
  woodLt: '#ad875f',
  woodGrey: '#8c8378',
  navy: '#1d2a4a',
  indigo: '#3b3a6b',
  canvasRed: '#b0403c',
  canvasMustard: '#d09a34',
  canvasTeal: '#2f7a7a',
  white: '#eeeef4',
  domeSilver: '#d3d9e4',
  doorBlue: '#3a5a9a',
  straw: ['#c9b27a', '#d8c690', '#b89c62'],
  moorGrass: ['#c9b27a', '#d8c690', '#b89c62', '#a88a58', '#e2d4a6', '#bfa06e'],
  bracken: ['#a0522d', '#b5653a', '#8a4a2a', '#c27a44', '#9a5a32'],
  snag: '#a49c94',
  snagDk: '#7d756e',
  rockDark: '#2e2b3e',
  // glows
  cyan: '#8ff3ff',
  violet: '#c9a0ff',
  lamp: '#9fe6ff',
  warm: '#ffb35a',
  ember: '#ff7a2a',
  flame: '#ffc04a',
  pink: '#ffb0dc',
}

const pick = <T,>(arr: T[], r: number) => arr[Math.floor(r * arr.length) % arr.length]

// ---- granite: tors, boulders, cairns ---------------------------------------------------------------------
const SLABS = [slabGeo(1.3), slabGeo(2.7, 0.5), slabGeo(4.1, 0.36), slabGeo(5.9, 0.45, 0.1), slabGeo(7.7, 0.4)]
const SLAB_LO = [slabGeo(3.3, 0.45, 0.08, 8, 5), slabGeo(6.1, 0.5, 0.1, 8, 5), slabGeo(8.8, 0.4, 0.09, 8, 5)]
export const ROCKS = [rockGeo(1.7), rockGeo(3.9, 1, 0.24, 0.6), rockGeo(6.2, 1, 0.18, 0.75)]

/** One stacked column of rounded slabs, base at y0. */
function column(R: () => number, x: number, z: number, n: number, w0: number, y0 = -0.3): { parts: Part[]; top: number } {
  const parts: Part[] = []
  let y = y0
  let w = w0
  for (let i = 0; i < n; i++) {
    const t = 0.85 + R() * 0.55
    const d = w * (0.7 + R() * 0.25)
    parts.push(P(pick(SLABS, R()), pick(COL.granite, R()), [x + (R() - 0.5) * 0.5, y + t / 2, z + (R() - 0.5) * 0.5], [w / 2, t / 2, d / 2], [(R() - 0.5) * 0.08, (R() - 0.5) * 0.5, (R() - 0.5) * 0.08]))
    y += t * 0.9
    w *= 0.82 + R() * 0.12
  }
  return { parts, top: y }
}

/** Clitter: the loose blocks around a tor's foot. */
function clitter(R: () => number, n: number, spread: number): Part[] {
  const out: Part[] = []
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = spread * (0.75 + R() * 0.5), s = 0.4 + R() * 0.7
    out.push(P(pick(ROCKS, R()), pick(COL.granite, R()), [Math.cos(a) * d, s * 0.25, Math.sin(a) * d], [s, s * 0.8, s * 0.9], [0, R() * 6, 0]))
  }
  return out
}

/** Tors: 0 = stacked columns (~7 m), 1 = a low sprawling outcrop (~4 m), 2 = a pinnacle with a logan stone (~9 m). */
export function torParts(kind: 0 | 1 | 2, seed = 11): Part[] {
  const R = rand32(seed + kind * 101)
  const parts: Part[] = []
  if (kind === 0) {
    const cols: [number, number, number, number][] = [[-2.4, 0.3, 4, 3.4], [0.3, -0.4, 6, 3.8], [2.8, 0.5, 3, 3.0], [0.9, 2.2, 2, 2.6]]
    for (const [x, z, n, w] of cols) parts.push(...column(R, x, z, n, w).parts)
    parts.push(...clitter(R, 7, 4.6))
  } else if (kind === 1) {
    const blocks: [number, number, number, number, number, number][] = [
      [-3.5, 0.0, 0.6, 4.2, 1.6, 0.2], [0.0, 0.2, 0.9, 5.0, 1.9, -0.15], [3.6, -0.3, 0.5, 3.6, 1.4, 0.3],
      [-1.6, 0.3, 2.1, 3.2, 1.2, -0.35], [1.8, -0.1, 2.3, 3.0, 1.1, 0.25], [0.2, 0.6, 3.3, 2.4, 0.9, 0.05], [-4.8, 1.6, 0.4, 2.4, 1.0, 0.5],
    ]
    for (const [x, z, y, w, t, tilt] of blocks) {
      parts.push(P(pick(SLABS, R()), pick(COL.granite, R()), [x, y, z], [w / 2, t / 2, (w * 0.7) / 2], [tilt * 0.4, (R() - 0.5) * 0.6, tilt]))
    }
    parts.push(...clitter(R, 8, 5.5))
  } else {
    const c = column(R, 0, 0, 6, 3.6)
    parts.push(...c.parts)
    parts.push(...column(R, 2.6, 0.8, 3, 2.6).parts)
    // the logan stone, balanced on top
    parts.push(P(SLABS[0], COL.granite[3], [0.2, c.top + 0.85, 0.1], [1.5, 1.0, 1.25], [0.12, 0.6, -0.08]))
    parts.push(...clitter(R, 6, 3.8))
  }
  // a few lichen-stained faces
  for (let i = 0; i < 3; i++) {
    const a = R() * Math.PI * 2
    parts.push(P(ICO0, i % 2 ? COL.lichen : COL.lichenY, [Math.cos(a) * 1.6, 0.9 + R() * 1.5, Math.sin(a) * 1.6], [0.5, 0.35, 0.08], [0, -a + Math.PI / 2, 0]))
  }
  return parts
}

export function boulderParts(v: number): Part[] {
  const R = rand32(40 + v)
  const parts: Part[] = [P(ROCKS[v % 3], pick(COL.granite, R()), [0, 0.35, 0], [1.1, 1.0, 0.95], [0, R() * 3, 0])]
  if (v === 1) parts.push(P(ROCKS[2], COL.granite[2], [0.9, 0.2, 0.4], [0.5, 0.45, 0.5]))
  parts.push(P(ICO0, COL.lichen, [0.3, 0.55, 0.85], [0.35, 0.22, 0.05]))
  return parts
}

/** A trail cairn (~1.5 m) or a tall waymark cairn (~2.3 m, a pointed stone on top). */
export function cairnParts(tall: boolean, seed = 5): Part[] {
  const R = rand32(seed + (tall ? 9 : 0))
  const parts: Part[] = []
  let y = -0.08, r = tall ? 0.75 : 0.62
  const n = tall ? 7 : 5
  for (let i = 0; i < n; i++) {
    const t = r * (0.5 + R() * 0.2)
    parts.push(P(pick(SLAB_LO, R()), pick(COL.granite, R()), [(R() - 0.5) * 0.12, y + t / 2, (R() - 0.5) * 0.12], [r, t / 2 + 0.04, r * (0.85 + R() * 0.15)], [0, R() * 3, (R() - 0.5) * 0.12]))
    y += t * 0.92
    r *= 0.8
  }
  if (tall) parts.push(P(SLAB_LO[0], COL.granite[3], [0, y + 0.42, 0], [0.18, 0.45, 0.14], [0.05, 0.4, 0]))
  return parts
}

// ---- heather and moorland plants -------------------------------------------------------------------------
/** heather colours: dark plum-brown wood at the foot, plum stems, warm pink-purple bloom (never the crystals' cold
 * violet), frost */
export const HEATHER_COLS = { foot: '#2c2026', stem: '#57354b', bloom: ['#b9648f', '#c97aa3', '#a85784', '#d48db2', '#b06a9c'], frost: COL.snow }

/**
 * A heather bush for the moor: one vertex-coloured clump of bristly spikes (see `heatherGeo`), kind 0 ≈ 0.9 m
 * across, kind 1 ≈ 1.5 m.
 */
export function heatherProp(seed: number, kind: 0 | 1): Prop {
  return { solid: heatherGeo(seed, kind, HEATHER_COLS), glow: null }
}

export function duneGrassParts(seed: number): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2, lean = 0.15 + R() * 0.35, h = 0.55 + R() * 0.45
    parts.push(P(CONE4, pick(COL.straw, R()), [Math.cos(a) * 0.08, h / 2, Math.sin(a) * 0.08], [0.035, h, 0.035], [Math.sin(a) * lean, 0, -Math.cos(a) * lean]))
  }
  return parts
}

export function cottonGrassParts(seed: number): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  for (let i = 0; i < 7; i++) {
    const a = R() * Math.PI * 2, d = R() * 0.25, h = 0.38 + R() * 0.25
    const top: V3 = [Math.cos(a) * (d + 0.05), h, Math.sin(a) * (d + 0.05)]
    parts.push(stick([Math.cos(a) * d, 0, Math.sin(a) * d], top, 0.008, '#7d8a5a', CYL6))
    parts.push(P(ICO0, '#fbfbff', top, [0.05, 0.065, 0.05]))
  }
  parts.push(P(ICO0, '#6f7a50', [0, 0.05, 0], [0.2, 0.08, 0.18]))
  return parts
}

/** A tussock of bleached moor grass poking through the snow (~0.5 m): tawny blades fanning out. */
export function moorGrassParts(seed: number): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  const n = 11
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 * 2.618 + R() * 0.6
    const d = Math.sqrt((i + 0.5) / n) * 0.15
    const lean = 0.15 + (d / 0.15) * 0.45 + R() * 0.15
    const h = 0.36 + R() * 0.3
    const out = d + Math.sin(lean) * h * 0.5
    parts.push(P(SPIKE3, pick(COL.moorGrass, R()), [Math.cos(a) * out, Math.cos(lean) * h * 0.5 - 0.03, Math.sin(a) * out], [0.038 + R() * 0.015, h, 0.038 + R() * 0.015], orientV(Math.atan2(Math.cos(a), Math.sin(a)), lean)))
  }
  return parts
}

/** Dead winter bracken: a clump of rust-brown fronds arching out and drooping (~0.7 m high, 1.6 m across). */
export function brackenParts(seed: number): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  const n = 7
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + R() * 0.7
    const c = pick(COL.bracken, R())
    const L1 = 0.42 + R() * 0.18, L2 = 0.34 + R() * 0.16
    const lean1 = 0.45 + R() * 0.2, lean2 = lean1 + 0.6 + R() * 0.25
    const dx = Math.sin(yaw), dz = Math.cos(yaw)
    // the lower half of the frond, then the outer half bending over
    const m1 = [dx * Math.sin(lean1) * L1 * 0.5, Math.cos(lean1) * L1 * 0.5, dz * Math.sin(lean1) * L1 * 0.5]
    const e1 = [m1[0] * 2, m1[1] * 2, m1[2] * 2]
    const m2: V3 = [e1[0] + dx * Math.sin(lean2) * L2 * 0.5, e1[1] + Math.cos(lean2) * L2 * 0.5, e1[2] + dz * Math.sin(lean2) * L2 * 0.5]
    parts.push(P(OCTA, c, m1 as V3, [0.17, L1 * 0.55, 0.02], orientV(yaw, lean1)))
    parts.push(P(OCTA, c, m2, [0.14, L2 * 0.55, 0.02], orientV(yaw, lean2)))
  }
  parts.push(P(ICO0, COL.snow, [(R() - 0.5) * 0.3, 0.05, (R() - 0.5) * 0.3], [0.3, 0.08, 0.25]))
  return parts
}

/** A dead, wind-bleached tree (~3.6 m): a silver-grey trunk leaning downwind (+X), a few broken limbs. */
export function snagParts(seed: number): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  const pts: V3[] = [[0, -0.25, 0], [0.12, 1.2, 0.05], [0.4, 2.4, -0.06], [0.75, 3.4, 0.08]]
  for (let i = 0; i < 3; i++) parts.push(stick(pts[i], pts[i + 1], 0.17 - i * 0.045, i % 2 ? COL.snag : COL.snagDk, CYL6))
  for (let i = 0; i < 6; i++) {
    const t = 0.3 + (i / 6) * 0.62 + R() * 0.05
    const k = Math.min(2, Math.floor(t * 3))
    const a = pts[k], b = pts[k + 1], f = t * 3 - k
    const o: V3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
    const yaw = (i * 2.4 + R()) % (Math.PI * 2)
    const len = (0.9 - t * 0.45) * (0.7 + R() * 0.6)
    const tip: V3 = [o[0] + Math.cos(yaw) * len + 0.25, o[1] + 0.2 + R() * 0.45, o[2] + Math.sin(yaw) * len]
    parts.push(stick(o, tip, 0.05 - t * 0.02, COL.snag, CYL6))
    if (R() < 0.6) parts.push(stick(tip, [tip[0] + 0.25 + R() * 0.2, tip[1] + 0.25, tip[2] + (R() - 0.5) * 0.4], 0.022, COL.snag, CYL6))
  }
  parts.push(P(ICO0, COL.snow, [0.14, 1.22, 0.05], [0.2, 0.05, 0.16]))
  return parts
}

/** stone colours for a menhir: the granite given, damp granite, sage and ochre lichen */
export function stoneCols(granite: string): [string, string, string, string] {
  return [granite, COL.graniteDk, COL.lichen, COL.lichenY]
}

/** A standing stone of a stone row (~1.4 m): a rough faceted menhir, damp round its foot, blotched with lichen. */
export function standingStoneProp(seed: number): Prop {
  const R = rand32(seed)
  const g = menhirGeo(seed + 500, stoneCols(COL.granite[3]), { taper: 0.72 + R() * 0.12 })
  return { solid: vcPut(g, [0, 0.55, 0], [0.36, 0.85, 0.24], [(R() - 0.5) * 0.06, 0, (R() - 0.5) * 0.08], [0, 0, 0]), glow: null }
}

/** A wind-twisted juniper: 0 = a leaning tree (~3.5 m, leaning toward +X), 1 = a low creeping mound. */
export function juniperParts(kind: 0 | 1, seed = 3): Part[] {
  const R = rand32(seed + kind * 31)
  const parts: Part[] = []
  if (kind === 0) {
    const pts: V3[] = [[0, -0.2, 0], [0.15, 0.9, 0.1], [0.55, 1.8, 0.05], [1.15, 2.5, -0.1], [1.7, 2.9, 0]]
    for (let i = 0; i < pts.length - 1; i++) parts.push(stick(pts[i], pts[i + 1], 0.2 - i * 0.04, i % 2 ? COL.bark : COL.barkDk, CYL6))
    parts.push(stick([0.5, 1.6, 0.05], [-0.2, 2.2, 0.3], 0.07, COL.barkDk, CYL6))
    const blobs: [number, number, number, number][] = [[1.6, 2.95, 0, 1.0], [1.0, 2.6, 0.2, 1.05], [0.4, 2.15, -0.25, 0.85], [-0.25, 2.25, 0.35, 0.65], [2.2, 2.7, -0.15, 0.7], [0.85, 1.75, 0.5, 0.6], [1.3, 3.25, -0.3, 0.6]]
    for (const [x, y, z, s] of blobs) parts.push(P(blobGeo(R() * 9), pick(COL.juniper, R()), [x, y, z], [s * 1.25, s * 0.62, s], [0, R() * 3, 0.15]))
  } else {
    parts.push(stick([0, -0.1, 0], [0.3, 0.5, 0], 0.14, COL.barkDk, CYL6))
    const blobs: [number, number, number, number][] = [[0.2, 0.55, 0, 0.9], [1.1, 0.42, 0.25, 0.75], [-0.6, 0.38, -0.2, 0.7], [1.8, 0.3, -0.1, 0.55], [0.5, 0.35, -0.7, 0.6]]
    for (const [x, y, z, s] of blobs) parts.push(P(blobGeo(R() * 9), pick(COL.juniper, R()), [x, y, z], [s * 1.3, s * 0.55, s * 1.05], [0, R() * 3, 0]))
  }
  return parts
}

/** A winter rowan: a slim grey tree, bare twigs, bunches of red berries and a last few orange leaves. */
export function rowanParts(seed = 21): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  parts.push(stick([0, -0.2, 0], [0.1, 1.9, 0.05], 0.13, COL.rowanBark, CYL6))
  parts.push(stick([0.1, 1.9, 0.05], [0.05, 3.3, -0.1], 0.08, COL.rowanBark, CYL6))
  const tips: V3[] = []
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + R() * 0.5
    const y0 = 1.6 + R() * 1.5
    const len = 1.0 + R() * 0.8
    const tip: V3 = [Math.cos(a) * len, y0 + 0.7 + R() * 0.5, Math.sin(a) * len]
    parts.push(stick([0.07, y0, 0], tip, 0.035, COL.rowanBark, CYL6))
    tips.push(tip)
  }
  tips.push([0.05, 3.5, -0.1])
  for (const t of tips) {
    for (let k = 0; k < 4; k++) parts.push(P(ICO0, k % 3 ? COL.berry : COL.berryDk, [t[0] + (R() - 0.5) * 0.22, t[1] - 0.1 - R() * 0.15, t[2] + (R() - 0.5) * 0.22], 0.075))
    if (R() < 0.6) parts.push(P(ICO0, COL.leafOrange, [t[0] * 0.85, t[1] - 0.25, t[2] * 0.85], [0.16, 0.04, 0.09], [0.3, R() * 3, 0.2]))
  }
  return parts
}

// ---- crystals ------------------------------------------------------------------------------------------
/** Star-crystal shards poking out of a dark rock: mostly cyan (v 0) or mostly violet (v 1). */
export function crystalParts(v: 0 | 1, seed = 17, scale = 1): Part[] {
  const R = rand32(seed + v * 7)
  const parts: Part[] = [P(ROCKS[1], COL.rockDark, [0, 0.12, 0], [0.75 * scale, 0.5 * scale, 0.65 * scale])]
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.6
    const tilt = i === 0 ? 0.05 : 0.25 + R() * 0.45
    const h = (i === 0 ? 1.6 : 0.7 + R() * 0.7) * scale
    const w = (i === 0 ? 0.3 : 0.14 + R() * 0.1) * scale
    const d = i === 0 ? 0 : 0.25 * scale
    const col = (v === 0 ? i % 3 !== 2 : i % 3 === 2) ? COL.cyan : COL.violet
    parts.push(G(OCTA, col, [Math.cos(a) * d, h * 0.42, Math.sin(a) * d], [w, h, w], [Math.sin(a) * tilt, a, -Math.cos(a) * tilt], 2.4 + R() * 1.2))
  }
  return parts
}

/** Pink-and-white sugar crystals (where the moor meets Sugarplum Hollow). */
export function sugarCrystalParts(seed = 29): Part[] {
  const R = rand32(seed)
  const parts: Part[] = [P(ICO0, '#f6eef6', [0, 0.08, 0], [0.55, 0.22, 0.5])]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + R()
    const h = 0.5 + R() * 0.6, w = 0.12 + R() * 0.08, tilt = i === 0 ? 0 : 0.3 + R() * 0.3
    const d = i === 0 ? 0 : 0.18
    parts.push(G(OCTA, i % 2 ? COL.pink : '#fff0fa', [Math.cos(a) * d, h * 0.42, Math.sin(a) * d], [w, h, w], [Math.sin(a) * tilt, a, -Math.cos(a) * tilt], 1.35))
  }
  return parts
}

// ---- sky instruments and furniture ---------------------------------------------------------------------
/** An amateur telescope on a wooden tripod, tube toward +Z and up. */
export function telescopeParts(white = false): Part[] {
  const parts: Part[] = []
  const head: V3 = [0, 1.25, 0]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    parts.push(stick(head, [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], 0.028, COL.wood, CYL6))
  }
  parts.push(P(BOX, COL.steelDk, [0, 1.3, 0], [0.16, 0.12, 0.16]))
  const tube: Part[] = [
    P(CYL12, white ? COL.white : COL.brass, [0, 0.1, 0], [0.085, 1.1, 0.085]),
    P(CYL12, COL.iron, [0, 0.62, 0], [0.1, 0.22, 0.1]),
    P(CYL8, COL.iron, [0, -0.5, 0], [0.035, 0.12, 0.035]),
    P(CYL8, COL.brassDk, [0.11, 0.25, 0], [0.025, 0.35, 0.025]),
  ]
  parts.push(...rotX(tube, 0.85, [0, 1.42, 0]))
  return parts
}

/** Rotate parts about the X axis through `pivot` (then translate to it). */
function rotX(parts: Part[], ang: number, pivot: V3): Part[] {
  const c = Math.cos(ang), s = Math.sin(ang)
  return parts.map((p) => {
    const [x, y, z] = p.pos ?? [0, 0, 0]
    const r = p.rot ?? [0, 0, 0]
    return { ...p, pos: [x + pivot[0], y * c - z * s + pivot[1], y * s + z * c + pivot[2]] as V3, rot: [r[0] + ang, r[1], r[2]] as V3 }
  })
}

export function sundialParts(): Part[] {
  return [
    P(CYL8, COL.granite[1], [0, 0.08, 0], [0.55, 0.16, 0.55]),
    P(CYL8, COL.granite[0], [0, 0.2, 0], [0.42, 0.1, 0.42]),
    P(CYL8, COL.granite[3], [0, 0.7, 0], [0.2, 0.95, 0.2]),
    P(CYL8, COL.granite[1], [0, 1.2, 0], [0.36, 0.1, 0.36]),
    P(CYL20, COL.brass, [0, 1.27, 0], [0.31, 0.035, 0.31]),
    P(WEDGE, COL.brassDk, [0, 1.29, 0], [0.025, 0.22, 0.42]),
    P(RING, COL.brassDk, [0, 1.29, 0], [0.31, 0.31, 0.4], [Math.PI / 2, 0, 0]),
  ]
}

const i3 = (R: () => number) => R() < 0.4

/** A star-chart lectern: a navy board on a post, its constellations picked out in glowing dots. */
export function lecternParts(seed = 3): Part[] {
  const R = rand32(seed)
  const board: Part[] = [P(BOX, COL.navy, [0, 0, 0], [0.75, 0.04, 0.55]), P(BOX, COL.brassDk, [0, -0.005, 0.29], [0.78, 0.05, 0.03])]
  const stars: V3[] = []
  for (let i = 0; i < 9; i++) stars.push([(R() - 0.5) * 0.62, 0.03, (R() - 0.5) * 0.42])
  for (const s of stars) board.push(G(BOX, i3(R) ? COL.cyan : '#ffffff', s, [0.025, 0.012, 0.025], [0, R(), 0], 2.6))
  for (let i = 0; i < 5; i++) {
    const a = stars[i], b = stars[i + 1]
    const len = Math.hypot(b[0] - a[0], b[2] - a[2])
    board.push(G(BOX, '#6fa8ff', [(a[0] + b[0]) / 2, 0.026, (a[2] + b[2]) / 2], [len, 0.004, 0.006], [0, -Math.atan2(b[2] - a[2], b[0] - a[0]), 0], 1.2))
  }
  return [P(BOX, COL.woodDk, [0, 0.5, 0], [0.12, 1.0, 0.12]), P(BOX, COL.woodDk, [0, 0.03, 0], [0.5, 0.06, 0.4]), ...rotX(board, 0.6, [0, 1.08, 0])]
}

/** A stargazing bench: stone ends, a wooden seat and a back reclined for looking up (sitter faces +Z). */
export function benchParts(): Part[] {
  const parts: Part[] = []
  for (const x of [-0.8, 0.8]) parts.push(P(BOX, COL.granite[1], [x, 0.21, 0], [0.22, 0.42, 0.55]))
  for (const z of [-0.18, 0, 0.18]) parts.push(P(BOX, COL.wood, [0, 0.45, z], [1.9, 0.05, 0.15]))
  parts.push(P(BOX, COL.wood, [0, 0.64, -0.36], [1.9, 0.05, 0.15], [1.02, 0, 0]), P(BOX, COL.wood, [0, 0.86, -0.49], [1.9, 0.05, 0.15], [1.02, 0, 0]))
  for (const x of [-0.8, 0.8]) parts.push(stick([x, 0.42, -0.25], [x, 0.98, -0.58], 0.04, COL.woodDk, CYL6))
  return parts
}

/** A cool-blue lamp post (~3.4 m): iron post, lantern cage with a glowing core, a little star on top. */
export function lampParts(): Part[] {
  return [
    P(CYL8, COL.iron, [0, 0.15, 0], [0.2, 0.3, 0.2]),
    P(CYL6, COL.iron, [0, 1.6, 0], [0.055, 2.7, 0.055]),
    P(CYL8, COL.iron, [0, 2.95, 0], [0.16, 0.05, 0.16]),
    G(BOX, COL.lamp, [0, 3.17, 0], [0.2, 0.34, 0.2], [0, 0.78, 0], 2.8),
    ...[0, 1, 2, 3].map((i) => stick([Math.cos(i * 1.571 + 0.78) * 0.16, 2.97, Math.sin(i * 1.571 + 0.78) * 0.16], [Math.cos(i * 1.571 + 0.78) * 0.16, 3.38, Math.sin(i * 1.571 + 0.78) * 0.16], 0.02, COL.iron, CYL6)),
    P(CONE4, COL.iron, [0, 3.48, 0], [0.24, 0.2, 0.24], [0, 0.78, 0]),
    G(OCTA, COL.violet, [0, 3.68, 0], [0.07, 0.11, 0.07], [0, 0, 0], 3.0),
  ]
}

/** A constellation signpost: arrow boards painted navy with glowing star patterns. */
export function signpostParts(seed = 8): Part[] {
  const R = rand32(seed)
  const parts: Part[] = [P(BOX, COL.woodDk, [0, 1.3, 0], [0.14, 2.6, 0.14]), P(BOX, COL.snow, [0, 2.64, 0], [0.2, 0.08, 0.2])]
  const boards: [number, number][] = [[2.25, 0.5], [1.85, -0.9], [1.45, 2.2]]
  for (const [y, yaw] of boards) {
    const b: Part[] = [P(BOX, COL.navy, [0.55, 0, 0], [1.0, 0.24, 0.05]), P(CONE4, COL.navy, [1.13, 0, 0], [0.17, 0.2, 0.035], [0, 0, -Math.PI / 2])]
    for (let i = 0; i < 5; i++) {
      const sx = 0.15 + R() * 0.8, sy = (R() - 0.5) * 0.16
      b.push(G(BOX, i === 0 ? '#ffffff' : COL.cyan, [sx, sy, 0.03], [0.035, 0.035, 0.01], [0, 0, 0.78], 2.6))
      b.push(G(BOX, i === 0 ? '#ffffff' : COL.cyan, [sx, sy, -0.03], [0.035, 0.035, 0.01], [0, 0, 0.78], 2.6))
    }
    parts.push(...place(b, [0, y, 0], yaw))
  }
  return parts
}

/** A canvas A-frame stargazing tent (~2.4 m long), door to +Z. */
export function tentParts(canvas: string): Part[] {
  const ang = Math.atan2(1.0, 1.45)
  const slant = Math.hypot(1.0, 1.45)
  const parts: Part[] = [
    P(BOX, canvas, [-0.5, 0.72, 0], [0.05, slant, 2.4], [0, 0, -ang]),
    P(BOX, canvas, [0.5, 0.72, 0], [0.05, slant, 2.4], [0, 0, ang]),
    P(BOX, '#3a2a2a', [0, 0.45, 1.16], [0.7, 0.9, 0.04]),
    stick([0, 0, 1.25], [0, 1.5, 1.25], 0.03, COL.woodDk, CYL6),
    stick([0, 0, -1.25], [0, 1.5, -1.25], 0.03, COL.woodDk, CYL6),
    stick([0, 1.48, -1.3], [0, 1.48, 1.3], 0.025, COL.woodDk, CYL6),
    stick([0, 1.45, 1.27], [0, 0, 2.3], 0.008, '#d8d0c0', CYL6),
    stick([0, 1.45, -1.27], [0, 0, -2.3], 0.008, '#d8d0c0', CYL6),
    P(BOX, '#7a6a5a', [0, 0.02, 0], [2.1, 0.04, 2.5]),
  ]
  // the front flaps, tied back
  parts.push(P(BOX, canvas, [-0.45, 0.6, 1.22], [0.4, 1.0, 0.04], [0, 0.5, 0]), P(BOX, canvas, [0.45, 0.6, 1.22], [0.4, 1.0, 0.04], [0, -0.5, 0]))
  return parts
}

/** A campfire ring: stones, crossed logs, embers and flames (glow). */
export function campfireParts(seed = 6, withFlames = true): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    parts.push(P(DODECA, pick(COL.granite, R()), [Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75], [0.2, 0.16, 0.18], [0, R() * 3, 0]))
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.3
    parts.push(stick([Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5], [-Math.cos(a) * 0.15, 0.32, -Math.sin(a) * 0.15], 0.06, i % 2 ? COL.woodDk : COL.bark, CYL6))
  }
  parts.push(G(ICO0, COL.ember, [0, 0.08, 0], [0.35, 0.08, 0.35], [0, 0, 0], 2.6))
  if (withFlames) {
    parts.push(G(CONE6, COL.flame, [0, 0.42, 0], [0.16, 0.6, 0.16], [0, 0, 0], 3.2), G(CONE6, COL.ember, [0.1, 0.32, 0.05], [0.1, 0.42, 0.1], [0, 0, 0.2], 3.0), G(CONE6, COL.ember, [-0.1, 0.3, -0.04], [0.1, 0.38, 0.1], [0, 0, -0.25], 3.0))
  }
  return parts
}

/** A small telescope dome hut (r 2.2): white drum, silver dome with an open slit, blue door to +Z. */
export function domeHutParts(): Part[] {
  const parts: Part[] = [
    P(CYL20, COL.granite[2], [0, 0.15, 0], [2.4, 0.3, 2.4]),
    P(CYL20, COL.white, [0, 1.45, 0], [2.2, 2.4, 2.2]),
    P(CYL20, COL.steel, [0, 2.65, 0], [2.28, 0.1, 2.28]),
    P(HEMI, COL.domeSilver, [0, 2.65, 0], [2.3, 2.15, 2.3]),
    P(BOX, COL.doorBlue, [0, 1.05, 2.18], [0.95, 1.8, 0.12]),
    P(BOX, COL.steelDk, [0, 0.35, 2.55], [1.2, 0.18, 0.6]),
    G(BOX, COL.warm, [0, 1.55, 2.25], [0.35, 0.35, 0.04], [0, 0, 0], 2.4),
  ]
  // the slit: a dark band over the dome toward +Z, with the telescope's nose in it
  for (let i = 0; i < 5; i++) {
    const a = 0.25 + i * 0.27
    parts.push(P(BOX, '#252836', [0, 2.65 + Math.sin(a) * 2.17, Math.cos(a) * 2.32], [0.55, 0.06, 0.62], [Math.PI / 2 - a, 0, 0]))
  }
  parts.push(stick([0, 3.3, 0.3], [0, 4.4, 1.7], 0.2, COL.white, CYL12), P(CYL12, COL.iron, [0, 4.45, 1.76], [0.22, 0.2, 0.22], [0.9, 0, 0]))
  return parts
}

/** A slatted wooden snow fence section, 3 m along X. */
export function snowFenceParts(seed = 2): Part[] {
  const R = rand32(seed)
  const parts: Part[] = [
    P(BOX, COL.woodGrey, [-1.45, 0.75, 0], [0.1, 1.6, 0.1]),
    P(BOX, COL.woodGrey, [1.45, 0.75, 0], [0.1, 1.6, 0.1]),
    P(BOX, COL.woodDk, [0, 0.45, 0.06], [3.0, 0.08, 0.04]),
    P(BOX, COL.woodDk, [0, 1.15, 0.06], [3.0, 0.08, 0.04]),
  ]
  for (let i = 0; i < 11; i++) {
    if (i === 7) continue
    const x = -1.25 + i * 0.25
    parts.push(P(BOX, R() < 0.5 ? COL.woodGrey : '#9a8f80', [x, 0.72 + (R() - 0.5) * 0.06, 0.1], [0.12, 1.25 + (R() - 0.5) * 0.12, 0.025], [0, 0, (R() - 0.5) * 0.08]))
  }
  return parts
}

/** A dry-stone wall section, 3 m along X: three courses of rough stones under a row of coping stones on edge. */
export function wallParts(seed = 4): Part[] {
  const R = rand32(seed)
  const parts: Part[] = []
  for (let c = 0; c < 3; c++) {
    let x = -1.5 + (c % 2) * 0.3
    while (x < 1.45) {
      const w = 0.45 + R() * 0.3
      const h = 0.28 + R() * 0.09
      const d = 0.72 - c * 0.1
      parts.push(P(c === 0 ? DODECA : BOX, pick(COL.granite, R()), [Math.min(1.5 - w / 2, x + w / 2), c * 0.31 + h / 2 - 0.04, (R() - 0.5) * 0.06], c === 0 ? [w * 0.55, h * 0.7, d * 0.52] : [w, h, d], [(R() - 0.5) * 0.1, (R() - 0.5) * 0.15, (R() - 0.5) * 0.12]))
      x += w + 0.02
    }
  }
  for (let i = 0; i < 11; i++) parts.push(P(BOX, pick(COL.granite, R()), [-1.36 + i * 0.272, 1.08, 0], [0.13, 0.34 + R() * 0.06, 0.46], [0, 0, (i % 2 ? 1 : -1) * 0.12]))
  return parts
}

// ---- critters (posed at y = 0, facing +Z) ------------------------------------------------------------------
export function hareParts(): Part[] {
  return [
    P(SPHERE_LO, '#f6f6fa', [0, 0.2, 0], [0.17, 0.17, 0.27]),
    P(SPHERE_LO, '#f6f6fa', [0, 0.36, 0.22], [0.1, 0.1, 0.12]),
    P(SPHERE_LO, '#f0f0f6', [-0.04, 0.55, 0.18], [0.025, 0.14, 0.04], [-0.3, 0, -0.15]),
    P(SPHERE_LO, '#f0f0f6', [0.04, 0.55, 0.18], [0.025, 0.14, 0.04], [-0.3, 0, 0.15]),
    P(ICO0, '#1c1c24', [-0.055, 0.67, 0.15], 0.022),
    P(ICO0, '#1c1c24', [0.055, 0.67, 0.15], 0.022),
    P(ICO0, '#1c1c24', [-0.06, 0.39, 0.3], 0.016),
    P(ICO0, '#1c1c24', [0.06, 0.39, 0.3], 0.016),
    P(ICO0, '#ffffff', [0, 0.24, -0.27], 0.06),
    P(SPHERE_LO, '#ecebf2', [0, 0.06, 0.12], [0.07, 0.05, 0.12]),
  ]
}

export function owlBodyParts(): Part[] {
  const parts: Part[] = [P(SPHERE_LO, '#f4f4f8', [0, 0.32, 0], [0.22, 0.32, 0.2]), P(ICO0, '#e8e2c8', [-0.06, 0.02, 0.06], [0.05, 0.03, 0.07]), P(ICO0, '#e8e2c8', [0.06, 0.02, 0.06], [0.05, 0.03, 0.07])]
  const R = rand32(77)
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2
    parts.push(P(ICO0, '#5a5a66', [Math.sin(a) * 0.2, 0.18 + R() * 0.3, Math.cos(a) * 0.18], 0.02))
  }
  return parts
}

export function owlHeadParts(): Part[] {
  return [
    P(SPHERE_LO, '#f6f6fa', [0, 0, 0], [0.17, 0.15, 0.16]),
    G(ICO0, '#ffd23a', [-0.065, 0.02, 0.13], 0.035, [0, 0, 0], 1.6),
    G(ICO0, '#ffd23a', [0.065, 0.02, 0.13], 0.035, [0, 0, 0], 1.6),
    P(ICO0, '#111118', [-0.065, 0.02, 0.155], 0.016),
    P(ICO0, '#111118', [0.065, 0.02, 0.155], 0.016),
    P(CONE4, '#3a3a40', [0, -0.03, 0.16], [0.02, 0.05, 0.02], [Math.PI / 2 + 0.4, 0, 0]),
  ]
}

export function grouseParts(): Part[] {
  return [
    P(SPHERE_LO, '#7a3a24', [0, 0.17, 0], [0.15, 0.13, 0.22]),
    P(SPHERE_LO, '#5e2c1c', [0, 0.3, 0.17], [0.075, 0.075, 0.08]),
    P(ICO0, '#d8302a', [0, 0.35, 0.2], [0.045, 0.02, 0.03]),
    P(CONE4, '#2a2020', [0, 0.29, 0.25], [0.018, 0.04, 0.018], [Math.PI / 2, 0, 0]),
    P(SPHERE_LO, '#4e2418', [0, 0.2, -0.2], [0.09, 0.05, 0.1], [-0.4, 0, 0]),
    P(ICO0, '#eeeae0', [-0.05, 0.03, 0.02], [0.04, 0.04, 0.05]),
    P(ICO0, '#eeeae0', [0.05, 0.03, 0.02], [0.04, 0.04, 0.05]),
  ]
}

/** A blackface sheep's body (facing +Z): a woolly fleece on four black legs. The head is a separate prop. */
export function sheepBodyParts(): Part[] {
  const R = rand32(91)
  const parts: Part[] = [P(SPHERE_LO, '#ecebe3', [0, 0.6, 0], [0.34, 0.31, 0.52])]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + R() * 0.4
    parts.push(P(ICO0, i % 2 ? '#f3f2ec' : '#e0ded4', [Math.sin(a) * 0.24, 0.62 + (R() - 0.35) * 0.26, Math.cos(a) * 0.38], [0.19, 0.17, 0.21], [R(), R(), R()]))
  }
  for (const [x, z] of [[-0.17, 0.3], [0.17, 0.3], [-0.17, -0.3], [0.17, -0.3]] as [number, number][]) parts.push(stick([x, 0.4, z], [x, 0, z + 0.02], 0.038, '#24222a', CYL6))
  parts.push(P(ICO0, '#e8e6de', [0, 0.64, -0.53], [0.08, 0.1, 0.06]))
  return parts
}

/** A blackface sheep's head, its origin at the neck joint, face forward (+Z): black face, curled horns. */
export function sheepHeadParts(): Part[] {
  return [
    P(SPHERE_LO, '#ecebe3', [0, 0.03, 0.04], [0.15, 0.15, 0.15]),
    P(SPHERE_LO, '#1e1c22', [0, -0.07, 0.19], [0.095, 0.11, 0.17], [0.5, 0, 0]),
    P(ICO0, '#1e1c22', [-0.13, 0.0, 0.1], [0.08, 0.03, 0.04], [0, 0.3, 0.5]),
    P(ICO0, '#1e1c22', [0.13, 0.0, 0.1], [0.08, 0.03, 0.04], [0, -0.3, -0.5]),
    P(RING, '#cfc4a8', [-0.11, 0.06, 0.05], [0.07, 0.07, 0.9], [0, Math.PI / 2, 0]),
    P(RING, '#cfc4a8', [0.11, 0.06, 0.05], [0.07, 0.07, 0.9], [0, Math.PI / 2, 0]),
  ]
}

/** A raven gliding (wings out), for the birds wheeling over the tors. */
export function birdParts(): Part[] {
  return [
    P(SPHERE_LO, '#1e1e26', [0, 0, 0], [0.09, 0.08, 0.26]),
    P(SPHERE_LO, '#1e1e26', [0, 0.02, 0.24], [0.06, 0.06, 0.07]),
    P(BOX, '#24242e', [-0.42, 0.04, 0], [0.8, 0.02, 0.24], [0, 0, 0.16]),
    P(BOX, '#24242e', [0.42, 0.04, 0], [0.8, 0.02, 0.24], [0, 0, -0.16]),
    P(BOX, '#24242e', [0, 0, -0.32], [0.18, 0.02, 0.16]),
  ]
}

// ---- the built props (lazily, once) ----------------------------------------------------------------------
let cache: ReturnType<typeof make> | null = null
function make() {
  const b = (parts: Part[]): Prop => buildProp(parts)
  return {
    tors: [b(torParts(0)), b(torParts(1)), b(torParts(2))],
    boulders: [b(boulderParts(0)), b(boulderParts(1)), b(boulderParts(2))],
    cairn: b(cairnParts(false)),
    cairnTall: b(cairnParts(true)),
    heather: [heatherProp(1, 0), heatherProp(2, 1)],
    duneGrass: b(duneGrassParts(3)),
    cottonGrass: b(cottonGrassParts(4)),
    junipers: [b(juniperParts(0)), b(juniperParts(1))],
    rowan: b(rowanParts()),
    moorGrass: [b(moorGrassParts(5)), b(moorGrassParts(12))],
    bracken: b(brackenParts(7)),
    snag: b(snagParts(13)),
    standingStone: standingStoneProp(19),
    crystals: [b(crystalParts(0)), b(crystalParts(1))],
    sugar: b(sugarCrystalParts()),
    telescope: b(telescopeParts()),
    sundial: b(sundialParts()),
    lectern: b(lecternParts()),
    bench: b(benchParts()),
    lamp: b(lampParts()),
    signpost: b(signpostParts()),
    tents: [b(tentParts(COL.canvasRed)), b(tentParts(COL.canvasMustard)), b(tentParts(COL.canvasTeal))],
    campfire: b(campfireParts()),
    domeHut: b(domeHutParts()),
    snowFence: b(snowFenceParts()),
    wall: b(wallParts()),
    hare: b(hareParts()),
    owlBody: b(owlBodyParts()),
    owlHead: b(owlHeadParts()),
    grouse: b(grouseParts()),
    bird: b(birdParts()),
    sheepBody: b(sheepBodyParts()),
    sheepHead: b(sheepHeadParts()),
  }
}
export const PROPS = () => (cache ??= make())
