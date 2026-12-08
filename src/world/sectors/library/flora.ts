/**
 * Lantern Woods flora: the colossal old-growth giants (three variants, each with the hook points its lanterns
 * hang from and the limbs owls perch on), young broadleaf and bare winter trees, birch scrub, ferns, mushroom
 * clusters (red and softly glowing teal), fairy rings, snowberry shrubs, mossy logs, stumps, leaf piles and
 * the low-poly canopy silhouettes that cover the hills. All built once, at first use.
 */
import * as THREE from 'three'
import { Asm, type Built, C, type ColorFn, mixInto, pnoise, rand, shaded, type V3 } from './asm'

export const PAL = {
  moss: '#3d6b4f',
  mossLt: '#5f8c5c',
  mossDk: '#2b4a3a',
  teal: '#2c4f52',
  bark: '#5a4033',
  barkDk: '#35251d',
  barkRed: '#7a4a36',
  barkLt: '#80604a',
  canopy: '#2f5a3a',
  canopyLt: '#4f7f4e',
  canopyDk: '#203e2e',
  canopyTeal: '#2a5451',
  amber: '#ffb347',
  mushRed: '#c8463a',
  mushTeal: '#7fffd4',
  stem: '#eadfc8',
  parchment: '#e9dcc0',
  cream: '#f1e8d2',
  maroon: '#6b2737',
  navy: '#263b6b',
  forest: '#2f5a3a',
  leather: '#7a4a2a',
  plum: '#4f2a4f',
  ochre: '#c9973a',
  gold: '#d8b14a',
  stone: '#868a86',
  stoneDk: '#60666a',
  stoneLt: '#a3a8a5',
  iron: '#26262b',
  wood: '#8a5a3a',
  woodDk: '#5a3a26',
  woodLt: '#b58a5e',
  birch: '#ece8de',
  birchMark: '#2b2724',
  berry: '#f6f8fb',
  shrub: '#3f5e4c',
  rust: '#9a5a34',
  rustDk: '#6e3c22',
  snow: '#eef3f8',
}

const TAU = Math.PI * 2
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

// ---------------------------------------------------------------------------------------------------------
// Colour functions

/** Furrowed bark: plates and grooves, darker at the foot, moss climbing the lower trunk. */
function barkFn(base: string, dark: string, mossy = 0.75): ColorFn {
  const a = C(base), d = C(dark), m = C(PAL.moss), ml = C(PAL.mossLt)
  return (p, n, out) => {
    out.copy(a)
    const g = Math.sin(Math.atan2(p.z, p.x) * 9 + p.y * 0.42 + Math.sin(p.y * 0.8) * 1.3)
    if (g > 0.45) out.lerp(d, 0.5)
    out.lerp(d, clamp01(1 - (p.y + 0.5) / 4) * 0.4)
    const mk = clamp01((n.x * 0.55 + n.z * 0.45 + 0.35) * 1.3) * clamp01(1.25 - p.y / 8) + pnoise(p.x * 0.6, p.y * 0.6, p.z * 0.6) * 0.3
    if (mk > 0.25) out.lerp(mk > 0.7 ? ml : m, clamp01(mk) * mossy)
  }
}

/** Leafy canopy masses: green-teal, varied by blob, darker underneath. */
function canopyFn(seed: number): ColorFn {
  const a = C(PAL.canopy), b = C(PAL.canopyTeal), l = C(PAL.canopyLt), d = C(PAL.canopyDk)
  return (p, n, out) => {
    const k = pnoise(p.x * 0.35 + seed, p.y * 0.35, p.z * 0.35 - seed)
    mixInto(out, a, b, 0.5 + k * 0.8)
    if (k > 0.45) out.lerp(l, (k - 0.45) * 1.4)
    if (n.y < 0.1) out.lerp(d, clamp01(0.1 - n.y) * 0.7)
  }
}

/** Mossy stone: grey with green on the sides and in the cracks. */
export function stoneFn(base = PAL.stone, mossy = 0.5): ColorFn {
  const a = C(base), d = C(PAL.stoneDk), m = C(PAL.moss)
  return (p, n, out) => {
    out.copy(a)
    const k = pnoise(p.x * 2.1, p.y * 2.1, p.z * 2.1)
    if (k > 0.35) out.lerp(d, 0.35)
    const mk = clamp01((0.6 - Math.abs(n.y)) * 1.4) * clamp01(0.6 + k)
    out.lerp(m, mk * mossy)
  }
}

// ---------------------------------------------------------------------------------------------------------
// Giant trees

export type TreeSpec = {
  built: Built
  /** points lanterns hang from (tree-local, unscaled) */
  hooks: V3[]
  /** points on top of limbs where an owl can perch */
  perches: V3[]
  /** trunk radius at the foot (for colliders) */
  trunkR: number
}

/**
 * A colossal old tree (~26–32 m): a gnarled tube trunk 5–7 m wide on root flares that dive into the ground,
 * great limbs, and a broad crown of lumpy canopy masses (snow settles on their tops). kind 0 = broad old
 * oak, 1 = tall elder with a tiered crown, 2 = a leaning, twisted giant.
 */
export function giantTree(kind: number, seed: number): TreeSpec {
  const r = rand(seed)
  const a = new Asm()
  const bark = kind === 1 ? barkFn(PAL.barkRed, PAL.barkDk) : barkFn(PAL.bark, PAL.barkDk)
  const H = kind === 1 ? 15.5 : kind === 2 ? 10.5 : 11.5
  const lx = kind === 2 ? 3.2 : 0, lz = kind === 2 ? 1.2 : 0
  const rad = kind === 1 ? [3.0, 2.35, 1.95, 1.55] : kind === 2 ? [3.3, 2.5, 2.0, 1.7] : [3.5, 2.7, 2.15, 1.75]
  const top: V3 = [lx, H, lz]
  a.tube(
    [
      [0, -1.6, 0],
      [0.35 + lx * 0.12, H * 0.34, 0.2 + lz * 0.1],
      [-0.25 + lx * 0.55, H * 0.68, 0.45 + lz * 0.5],
      top,
    ],
    rad,
    bark,
    { seg: 14, steps: 3, gnarl: 0.13, seed: seed * 0.37, freq: 2.6 },
  )
  // a knothole (dark hollow) on the trunk
  const kh = r() * TAU
  a.lump([0.65, 0.95, 0.4], '#1d1410', [Math.cos(kh) * (rad[0] * 0.82), 4.2, Math.sin(kh) * (rad[0] * 0.82)], [0, -kh + Math.PI / 2, 0], 3, 1, 0.08)
  // root flares diving into the ground
  const nr = 6 + (kind === 2 ? 1 : 0)
  for (let i = 0; i < nr; i++) {
    const ang = (i / nr) * TAU + r() * 0.5
    const ca = Math.cos(ang), sa = Math.sin(ang)
    const reach = (kind === 1 ? 5 : 5.8) + r() * 2.2
    const lift = 2.6 + r() * 0.8
    a.tube(
      [
        [ca * rad[0] * 0.35, lift, sa * rad[0] * 0.35],
        [ca * (rad[0] + 0.4), lift * 0.42, sa * (rad[0] + 0.4)],
        [ca * reach, -0.15, sa * reach],
        [ca * (reach + 1.6), -0.9, sa * (reach + 1.6)],
      ],
      [1.45, 1.0, 0.5, 0.22],
      bark,
      { seg: 7, steps: 2, gnarl: 0.1, seed: i },
    )
  }
  // great limbs and the crown
  const hooks: V3[] = []
  const perches: V3[] = []
  const blobs: { p: V3; s: V3; seed: number }[] = []
  const nl = kind === 1 ? 5 : 4
  const crownR = kind === 1 ? 8.5 : 10
  for (let i = 0; i < nl; i++) {
    const ang = (i / nl) * TAU + r() * 0.6
    const ca = Math.cos(ang), sa = Math.sin(ang)
    const y0 = H - 1.2 - r() * 1.5
    const ex = lx + ca * crownR * (0.75 + r() * 0.3), ez = lz + sa * crownR * (0.75 + r() * 0.3)
    const ey = H + (kind === 1 ? 7 : 6) + r() * 3
    const mid: V3 = [lx + ca * crownR * 0.45, y0 + (ey - y0) * 0.45, lz + sa * crownR * 0.45]
    a.tube([[lx + ca * 0.6, y0, lz + sa * 0.6], mid, [ex, ey, ez]], [1.15, 0.72, 0.32], bark, { seg: 7, steps: 2, capEnd: true, gnarl: 0.08, seed: i * 3 })
    blobs.push({ p: [ex, ey + 1.2, ez], s: [5.4 + r() * 1.3, 3.6 + r() * 0.8, 5.4 + r() * 1.3], seed: 11 + i })
    // a lower bough with a lantern hook and a perch
    const by = y0 - 2.5 - r() * 2
    const ba = ang + 0.7
    const bx = lx * 0.6 + Math.cos(ba) * 6.5, bz = lz * 0.6 + Math.sin(ba) * 6.5
    a.tube([[lx * 0.6 + Math.cos(ba) * 1.0, by, lz * 0.6 + Math.sin(ba) * 1.0], [lx * 0.6 + Math.cos(ba) * 3.8, by + 1.3, lz * 0.6 + Math.sin(ba) * 3.8], [bx, by + 2.6, bz]], [0.55, 0.38, 0.16], bark, {
      seg: 6,
      steps: 2,
      capEnd: true,
    })
    blobs.push({ p: [bx, by + 3.3, bz], s: [3.0, 2.0, 3.0], seed: 31 + i })
    hooks.push([lx * 0.6 + Math.cos(ba) * 4.6, by + 1.55, lz * 0.6 + Math.sin(ba) * 4.6])
    perches.push([lx * 0.6 + Math.cos(ba) * 3.0, by + 1.45, lz * 0.6 + Math.sin(ba) * 3.0])
    hooks.push([mid[0] * 0.92 + lx * 0.08, mid[1] - 0.9, mid[2] * 0.92 + lz * 0.08])
  }
  // the crown's centre and a second tier for the tall elder
  blobs.push({ p: [lx, H + 10, lz], s: [7.2, 4.6, 7.2], seed: 51 })
  if (kind === 1) {
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + 0.5
      blobs.push({ p: [lx + Math.cos(ang) * 4.5, H + 13.5, lz + Math.sin(ang) * 4.5], s: [4.6, 3.4, 4.6], seed: 61 + i })
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + 1.1
      blobs.push({ p: [lx + Math.cos(ang) * 5.8, H + 7.5 + r() * 1.5, lz + Math.sin(ang) * 5.8], s: [5.0, 3.5, 5.0], seed: 71 + i })
    }
  }
  for (const b of blobs) a.lump(b.s, canopyFn(b.seed), b.p, r() * TAU, b.seed, 1, 0.17)
  return { built: a.build(), hooks, perches, trunkR: rad[0] * 0.9 }
}

// ---------------------------------------------------------------------------------------------------------
// Younger trees and scrub

/** A young broadleaf (~9 m): slim trunk, a few limbs, a rounded crown of canopy masses. */
export function youngTree(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const bark = barkFn(PAL.barkLt, PAL.barkDk, 0.5)
  a.tube([[0, -0.4, 0], [0.1, 2.5, 0.05], [-0.1, 4.6, 0.1], [0.05, 6.2, 0]], [0.42, 0.3, 0.24, 0.17], bark, { seg: 7, steps: 2, gnarl: 0.08, seed })
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * TAU + r()
    a.tube([[0, 3.8 + i * 0.6, 0], [Math.cos(ang) * 1.3, 5.2 + i * 0.5, Math.sin(ang) * 1.3], [Math.cos(ang) * 2.2, 6.6 + i * 0.4, Math.sin(ang) * 2.2]], [0.14, 0.1, 0.05], bark, { seg: 5, steps: 2 })
  }
  const nb = 5
  for (let i = 0; i < nb; i++) {
    const ang = (i / nb) * TAU + r() * 0.5
    a.lump([1.9 + r() * 0.5, 1.5 + r() * 0.4, 1.9 + r() * 0.5], canopyFn(seed + i), [Math.cos(ang) * 1.8, 7.0 + r() * 1.2, Math.sin(ang) * 1.8], r() * TAU, 81 + i, 1, 0.16)
  }
  a.lump([2.3, 1.8, 2.3], canopyFn(seed + 9), [0, 8.6, 0], 0, 88, 1, 0.16)
  return a.build()
}

/** A bare winter tree (~10 m): forked limbs and twigs; snow lines the tops of the branches. */
export function bareTree(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const bark = barkFn('#4a3a32', '#2a201b', 0.35)
  a.tube([[0, -0.4, 0], [0.15, 3, 0.1], [-0.1, 5.5, 0.2], [0.2, 8.5, 0]], [0.5, 0.36, 0.26, 0.12], bark, { seg: 7, steps: 2, gnarl: 0.1, seed })
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + r() * 0.6
    const y = 3.2 + i * 0.75
    const L = 3.4 - i * 0.25
    const end: V3 = [Math.cos(ang) * L, y + 2.4, Math.sin(ang) * L]
    a.tube([[0, y, 0], [Math.cos(ang) * L * 0.45, y + 0.6, Math.sin(ang) * L * 0.45], end], [0.15, 0.09, 0.035], bark, { seg: 5, steps: 2 })
    // two twigs off each limb
    for (let k = 0; k < 2; k++) {
      const ta = ang + (k ? 0.7 : -0.7)
      const sx = Math.cos(ang) * L * 0.6, sz = Math.sin(ang) * L * 0.6
      a.beam([sx, y + 1.1, sz], [sx + Math.cos(ta) * 1.2, y + 2.2, sz + Math.sin(ta) * 1.2], 0.03, '#3a2e28', 4)
    }
  }
  return a.build()
}

/** A clump of three birches: white bark with dark marks, bare twigs, a few lingering golden leaves. */
export function birchClump(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const w = C(PAL.birch), k = C(PAL.birchMark)
  const birchFn: ColorFn = (p, _n, out) => {
    out.copy(w)
    const m = Math.sin(p.y * 3.1 + Math.sin(p.x * 7 + p.z * 5) * 2)
    if (m > 0.82) out.lerp(k, 0.85)
    if (p.y < 0.5) out.lerp(k, 0.5)
  }
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * TAU + r() * 0.5
    const lean = 0.5 + r() * 0.6
    const H = 6 + r() * 2.5
    const bx = Math.cos(ang) * 0.5, bz = Math.sin(ang) * 0.5
    const tx = bx + Math.cos(ang) * lean * 1.6, tz = bz + Math.sin(ang) * lean * 1.6
    a.tube([[bx, -0.3, bz], [bx + (tx - bx) * 0.4, H * 0.45, bz + (tz - bz) * 0.4], [tx, H, tz]], [0.17, 0.12, 0.05], birchFn, { seg: 6, steps: 2 })
    for (let j = 0; j < 4; j++) {
      const t = 0.5 + j * 0.12
      const sx = bx + (tx - bx) * t, sy = H * t, sz = bz + (tz - bz) * t
      const ta = ang + (j % 2 ? 1.2 : -1.2) + r() * 0.4
      a.beam([sx, sy, sz], [sx + Math.cos(ta) * 1.3, sy + 1.1, sz + Math.sin(ta) * 1.3], 0.025, '#3b3430', 4)
      if (j % 2 === 0) a.blob([0.32, 0.22, 0.32], r() < 0.5 ? '#c9a24a' : '#b8862f', [sx + Math.cos(ta) * 1.2, sy + 1.05, sz + Math.sin(ta) * 1.2], 0, 0)
    }
  }
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Ground cover

/** One fern frond: a drooping, tapering, double-sided strip along +x (local), from the ground up and out. */
function frondGeo(L: number, w: number, lift: number) {
  const n = 3
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = L * t
    const y = lift * Math.sin(Math.PI * t * 0.85) - 0.15 * t * t
    const half = w * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) * (1 - t * 0.35)
    pos.push(x, y + half * 0.25, -half, x, y + half * 0.25, half)
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) // up
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) // down
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A fern clump of six fronds; frosty tips. Draw it bare (no snow) so it stays green. */
export function fern(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const g = C('#3f6e4c'), t = C('#7aa36f'), f = C('#dfe9ec')
  const col: ColorFn = (p, _n, out) => {
    const d = Math.hypot(p.x, p.z)
    mixInto(out, g, t, d / 1.1)
    if (d > 0.95) out.lerp(f, clamp01((d - 0.95) * 3))
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + r() * 0.5
    const L = 0.85 + r() * 0.45
    a.add(frondGeo(L, 0.17 + r() * 0.05, 0.42 + r() * 0.2), col, { bare: true }, new THREE.Matrix4().makeRotationY(-ang))
  }
  return a.build()
}

/** Toadstools: a cluster of three. glow = softly glowing teal caps; otherwise red caps with white spots. */
export function mushrooms(seed: number, glow: boolean): Built {
  const r = rand(seed)
  const a = new Asm()
  const red = C(PAL.mushRed), white = C('#f7f1e6')
  const spots: ColorFn = (p, n, out) => {
    out.copy(red)
    if (n.y > 0.2 && Math.sin(p.x * 31) * Math.sin(p.z * 29) > 0.55) out.copy(white)
  }
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * TAU + r() * 1.2, d = i === 0 ? 0 : 0.2 + r() * 0.22
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d
    const h = (i === 0 ? 0.36 : 0.17 + r() * 0.15) * (glow ? 1.15 : 1)
    const cr = h * (0.64 + r() * 0.2)
    const tilt: V3 = [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3]
    a.cyl(cr * 0.24, cr * 0.32, h, PAL.stem, [x, h / 2 - 0.02, z], tilt, 5)
    if (glow) {
      a.dome([cr, cr * 0.62, cr], PAL.mushTeal, [x, h - 0.01, z], tilt, 6, { glow: true, intensity: 2.1 })
      a.cyl(cr * 0.98, cr * 0.98, 0.02, '#3f8f84', [x, h - 0.02, z], tilt, 6)
    } else {
      a.dome([cr, cr * 0.66, cr], spots, [x, h - 0.01, z], tilt, 6)
      a.cyl(cr * 0.96, cr * 0.96, 0.025, '#e8dcc4', [x, h - 0.02, z], tilt, 6)
    }
  }
  return a.build()
}

/** A fairy ring: a circle of toadstools around a mossy disc, every third one glowing. */
export function fairyRing(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const R = 2.3
  const N = 13
  const red = C(PAL.mushRed), white = C('#f7f1e6')
  const spots: ColorFn = (p, n, out) => {
    out.copy(red)
    if (n.y > 0.2 && Math.sin(p.x * 33) * Math.sin(p.z * 31) > 0.55) out.copy(white)
  }
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * TAU + r() * 0.15
    const x = Math.cos(ang) * R * (0.94 + r() * 0.12), z = Math.sin(ang) * R * (0.94 + r() * 0.12)
    const h = 0.2 + r() * 0.16
    const cr = h * 0.7
    const glow = i % 3 === 0
    a.cyl(cr * 0.24, cr * 0.32, h, PAL.stem, [x, h / 2 - 0.02, z], 0, 6)
    if (glow) a.dome([cr, cr * 0.6, cr], PAL.mushTeal, [x, h - 0.01, z], 0, 8, { glow: true, intensity: 2.3 })
    else a.dome([cr, cr * 0.66, cr], spots, [x, h - 0.01, z], 0, 8)
  }
  // a soft glowing cap in the middle and three tiny ones
  a.cyl(0.05, 0.06, 0.16, PAL.stem, [0.1, 0.07, -0.1], 0, 5)
  a.dome([0.12, 0.08, 0.12], PAL.mushTeal, [0.1, 0.15, -0.1], 0, 8, { glow: true, intensity: 2.5 })
  return a.build()
}

/** A snowberry shrub: dusky green cushions studded with white berries. */
export function snowberry(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * TAU + r()
    const d = i === 0 ? 0.1 : 0.45
    a.lump([0.62 + r() * 0.15, 0.48 + r() * 0.12, 0.62 + r() * 0.15], shaded(i % 2 ? PAL.shrub : '#4a6a50', 0.6), [Math.cos(ang) * d, 0.38 + r() * 0.12, Math.sin(ang) * d], r() * TAU, 90 + i, 1, 0.2)
  }
  for (let i = 0; i < 9; i++) {
    const ang = r() * TAU, el = 0.2 + r() * 0.9
    const R = 0.78
    a.box(0.11, 0.11, 0.11, PAL.berry, [Math.cos(ang) * Math.cos(el) * R, 0.38 + Math.sin(el) * 0.5, Math.sin(ang) * Math.cos(el) * R], [r(), r(), r()])
  }
  return a.build()
}

/** A holly bush: dark glossy cushions with clusters of red berries. */
export function holly(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * TAU + r()
    const d = i === 0 ? 0 : 0.5
    a.lump([0.6, 0.62, 0.6], shaded('#21432e', 0.55), [Math.cos(ang) * d, 0.55 + (i === 0 ? 0.35 : 0), Math.sin(ang) * d], r() * TAU, 95 + i, 1, 0.22)
  }
  for (let i = 0; i < 7; i++) {
    const ang = r() * TAU
    a.blob(0.07, '#c0202c', [Math.cos(ang) * 0.85, 0.6 + r() * 0.6, Math.sin(ang) * 0.85], 0, 0)
  }
  return a.build()
}

/** A mossy fallen log with a shelf fungus and a few toadstools. */
export function mossyLog(seed: number, L: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const bark = barkFn(PAL.bark, PAL.barkDk, 0.9)
  a.tube([[-L / 2, 0.38, 0], [-L / 6, 0.42, 0.15], [L / 6, 0.4, -0.1], [L / 2, 0.36, 0]], [0.48, 0.46, 0.44, 0.4], bark, { seg: 9, steps: 2, gnarl: 0.1, seed })
  // end grain
  const ring: ColorFn = (p, _n, out) => {
    const d = Math.hypot(p.y - 0.38, p.z)
    out.set(Math.sin(d * 40) > 0.3 ? '#c49a6c' : '#a87c52')
  }
  a.cyl(0.42, 0.42, 0.05, ring, [-L / 2 - 0.01, 0.38, 0], [0, 0, Math.PI / 2], 9)
  a.cyl(0.38, 0.38, 0.05, ring, [L / 2 + 0.01, 0.36, 0], [0, 0, Math.PI / 2], 9)
  // shelf fungus
  for (let i = 0; i < 2; i++) a.dome([0.28, 0.08, 0.2], '#c9a46a', [-L * 0.2 + i * 0.5, 0.45 + i * 0.12, 0.44], [Math.PI / 2 - 0.2, 0, 0], 8)
  // a cluster of toadstools on top
  for (let i = 0; i < 3; i++) {
    const x = L * 0.2 + i * 0.16
    a.cyl(0.03, 0.04, 0.16, PAL.stem, [x, 0.9, (r() - 0.5) * 0.15], 0, 5)
    a.dome([0.09, 0.06, 0.09], PAL.mushRed, [x, 0.97, (r() - 0.5) * 0.15], 0, 7)
  }
  return a.build()
}

/** A wide mossy stump with root knees and a cut top. */
export function stump(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const bark = barkFn(PAL.bark, PAL.barkDk, 0.85)
  a.tube([[0, -0.3, 0], [0, 0.35, 0], [0, 0.8, 0]], [0.78, 0.66, 0.62], bark, { seg: 10, steps: 2, gnarl: 0.12, seed })
  const ring: ColorFn = (p, _n, out) => out.set(Math.sin(Math.hypot(p.x, p.z) * 30) > 0.2 ? '#c8a070' : '#a77c50')
  a.cyl(0.6, 0.6, 0.06, ring, [0, 0.8, 0], 0, 10)
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * TAU + r() * 0.5
    a.tube([[Math.cos(ang) * 0.4, 0.45, Math.sin(ang) * 0.4], [Math.cos(ang) * 0.9, 0.12, Math.sin(ang) * 0.9], [Math.cos(ang) * 1.3, -0.15, Math.sin(ang) * 1.3]], [0.26, 0.17, 0.08], bark, { seg: 5, steps: 2 })
  }
  return a.build()
}

/** A drift of rusty fallen leaves (snow-dusted). */
export function leafPile(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  for (let i = 0; i < 5; i++) {
    const ang = r() * TAU, d = r() * 0.75
    a.lump([0.6 + r() * 0.3, 0.16 + r() * 0.08, 0.55 + r() * 0.3], i % 2 ? PAL.rust : PAL.rustDk, [Math.cos(ang) * d, 0.04, Math.sin(ang) * d], r() * TAU, 120 + i, 0, 0.25)
  }
  return a.build()
}

/** A moss-backed boulder. */
export function mossBoulder(seed: number): Built {
  const a = new Asm()
  a.lump([1.3, 0.85, 1.1], stoneFn(PAL.stone, 0.75), [0, 0.45, 0], seed, seed, 1, 0.2)
  a.lump([0.6, 0.4, 0.5], stoneFn(PAL.stoneLt, 0.6), [1.0, 0.15, 0.5], seed * 2, seed + 7, 1, 0.2)
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Backdrop

/** A low-poly giant for the hills: a trunk and a crown of a few big masses (seen from afar). */
export function farGiant(seed: number, detail = 1): Built {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(1.5, 2.4, 11, PAL.barkDk, [0, 4.5, 0], 0, 6)
  const n = 4
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + r()
    a.lump([6.2, 4.4, 6.2], canopyFn(seed + i), [Math.cos(ang) * 5.4, 11.5 + r() * 3, Math.sin(ang) * 5.4], r() * TAU, 140 + i, detail, 0.15)
  }
  a.lump([6.8, 4.8, 6.8], canopyFn(seed + 7), [0, 17, 0], 0, 149, detail, 0.15)
  return a.build()
}
