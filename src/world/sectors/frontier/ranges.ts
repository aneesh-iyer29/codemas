/**
 * The far world's two mountain ranges as data: every peak's place, size, shape and colours, plus the angle
 * helpers the frontier shares. Mountains.tsx builds the meshes from this; the far terrain raises massifs
 * under the near range and the landmarks (ski lift, volcano glow, ice palace) are placed against it.
 *
 * The near range stands back from the far land's landmark belt (r ≈ 900–1150): every near peak is pushed
 * out (or slimmed) until nothing of it rises above the far land inside its direction's `rKeep`, measured over
 * its real footprint (spurs, stretch and trim included). Both ranges stay out of the sea gap at 8 o'clock.
 *
 * Angles are clock angles: radians clockwise from 12 o'clock (−Z), so world (x, z) = (sin θ·r, −cos θ·r).
 */
import * as THREE from 'three'
import { rng } from '../../shape'
import { fbm, ridged, smoothstep } from '../biomes/util'

export const DEG = Math.PI / 180
export const TAU = Math.PI * 2
/** Clock angle of a world point, in [0, 2π). */
export const clockTheta = (x: number, z: number) => {
  const a = Math.atan2(x, -z)
  return a < 0 ? a + TAU : a
}
/** World [x, z] at clock angle `theta` and distance `r` from the tree. */
export const atClock = (theta: number, r: number): [number, number] => [Math.sin(theta) * r, -Math.cos(theta) * r]
/** Smallest absolute difference between two angles (radians). */
export const angDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % TAU
  return d > Math.PI ? TAU - d : d
}
/** Signed angle a − b in (−π, π]. */
const angSub = (a: number, b: number) => {
  let d = (a - b) % TAU
  if (d > Math.PI) d -= TAU
  if (d <= -Math.PI) d += TAU
  return d
}
/** The frozen sea opens toward 8 o'clock (world direction (−0.866, 0.5)); both ranges leave a gap there. */
export const SEA_THETA = 240 * DEG
/** Half-width of the gap both ranges leave over the sea (nothing > 20 m above the land inside it). */
export const SEA_GAP = 27 * DEG

// ---------------------------------------------------------------------------------------------------------
// The far land's base levels per direction (index 0 = 12 o'clock … 11 = 11 o'clock), shared with terrain.ts

/** Base level of the far plains, rolling amplitude, the massif under the near and far ranges (m). */
export const PLAIN = [104, 84, 74, 110, 94, 88, 80, 96, 8, 84, 96, 104]
export const ROLL = [46, 24, 30, 50, 32, 42, 24, 42, 8, 34, 40, 40]
export const MASSIF = [120, 92, 46, 96, 110, 96, 60, 92, 0, 54, 80, 120]
export const FARMASSIF = [250, 230, 160, 270, 220, 200, 175, 205, 0, 175, 215, 255]
/** Near range's distance from the tree per direction (the far terrain raises its massif here; refined below). */
export const NEAR_R = [1235, 1420, 1395, 1330, 1300, 1290, 1400, 1360, 1290, 1300, 1290, 1290]
export const FAR_R = 1950

const smooth = (a: number, b: number, x: number) => smoothstep(a, b, x)
/** Half-width (degrees) of the sea's opening at radius r: the fjord mouth widening into open sea. */
export const seaCoastDeg = (r: number) => 9.6 + 14 * smooth(1000, 1550, r) + 17 * smooth(1800, 4300, r)

/** A smooth estimate of the far land's height (no noise or local features), for keeping peaks off it. */
export function landLevel(theta: number, r: number) {
  let u = theta / (TAU / 12)
  u = ((u % 12) + 12) % 12
  const k0 = Math.floor(u), k1 = (k0 + 1) % 12, w = smooth(0.22, 0.78, u - k0)
  const b = (a: number[]) => a[k0] + (a[k1] - a[k0]) * w
  const dn = (r - b(NEAR_R)) / 230, df = (r - FAR_R) / 380
  const land = b(PLAIN) * (1 - 0.45 * smooth(2300, 3400, r)) + 0.3 * b(ROLL) + b(MASSIF) * Math.exp(-dn * dn) + b(FARMASSIF) * Math.exp(-df * df)
  // the land falls away to the sea ice at 8 o'clock
  const sea = 1 - smooth(seaCoastDeg(r) - 1, seaCoastDeg(r) + 8, angDist(theta, SEA_THETA) / DEG)
  return land + (-38 - land) * sea
}
/** How far below the smooth land level its hollows, shelves and valleys can reach (m), per direction. */
const dip = (theta: number) => {
  const k = Math.round(theta / (TAU / 12)) % 12
  return 0.65 * ROLL[k] + 14
}

/** The landmark grounds the near range keeps clear of: clock angle (°), distance and radius (m). */
export const ANCHORS = {
  village: { deg: 180, r: 1015, rad: 150 },
  palace: { deg: 324, r: 1010, rad: 105 },
  tree: { deg: 121, r: 1110, rad: 170 },
  dish: { deg: 275, r: 1060, rad: 170 },
}

/** The two glaciers' centre lines (clock °, r) from the head down to the hills, and their half-widths at the
 *  head and the foot. The 1 o'clock one carries on the Lake sector's glacier (θ ≈ 32.2°, ≈ 135 m wide at r 860). */
export const GLACIER_LINES = [
  { pts: [[31.4, 1580], [31.9, 1420], [32.6, 1250], [32.8, 1090], [32.4, 950], [32.2, 872], [32.2, 846]] as [number, number][], w0: 92, w1: 134, top: 330, bottom: 97 },
  { pts: [[333.2, 1520], [333, 1380], [332.6, 1240], [333.4, 1110], [334.5, 1000]] as [number, number][], w0: 88, w1: 108, top: 305, bottom: 92 },
]
const ANCHOR_XZ = [
  ...Object.values(ANCHORS).map((a) => [...atClock(a.deg * DEG, a.r), a.rad * 1.12] as const),
  // the glaciers pour between the peaks, never under them (up to their heads)
  ...GLACIER_LINES.flatMap((g) => {
    const out: (readonly [number, number, number])[] = []
    for (let i = 0; i < g.pts.length - 1; i++)
      for (let k = 0; k < 4; k++) {
        const f = k / 4
        const d = g.pts[i][0] + (g.pts[i + 1][0] - g.pts[i][0]) * f, r = g.pts[i][1] + (g.pts[i + 1][1] - g.pts[i][1]) * f
        if (r > 1400) continue
        out.push([...atClock(d * DEG, r), Math.max(g.w0, g.w1) * 1.05] as const)
      }
    return out
  }),
]

// ---------------------------------------------------------------------------------------------------------

export type PeakKind = 'needle' | 'glacier' | 'rolling' | 'alpine' | 'forest' | 'foot' | 'gentle' | 'volcano' | 'moor' | 'candy' | 'ice' | 'far'
/** How Mountains.tsx paints a peak: plain rock, the downs' field patchwork, the village's hedged fields, moor granite. */
export type PeakStyle = 'rock' | 'fields' | 'village' | 'moor'

export type Peak = {
  x: number
  z: number
  r: number
  theta: number
  /** summit (rim, for the volcano) height above sea level, m */
  h: number
  /** base radius, m */
  w: number
  kind: PeakKind
  seed: number
  rock: THREE.Color
  rock2: THREE.Color
  snow: THREE.Color
  snowLine: number
  forest: THREE.Color | null
  forestLine: number
  far: boolean
  /** candy peaks: a spiral stripe colour */
  stripe: THREE.Color | null
  /** pistes cut through the forest on the flank facing the tree (the alpine peak) */
  pistes: boolean
  /** footprint stretch (≥ 1) across `orient`, and a shoulder summit on one flank */
  aspect: number
  orient: number
  sub: { x: number; z: number; r: number; h: number } | null
  /** crag strength (fraction of the height) */
  crag: number
  /** one flank pulled in (fraction k toward azimuth dir), e.g. the volcano's seaward side */
  trim: { dir: number; k: number } | null
  style: PeakStyle
  /** the far land's level at the peak's foot (where its own colours start) */
  base: number
  /** instanced trees on its lower slopes (forest.ts), up to treeLine */
  trees: 'pine' | 'round' | null
  treeLine: number
}

// ---------------------------------------------------------------------------------------------------------
// Shapes: a peak is a height profile over normalised radius t (0 summit … 1 base) and a footprint that
// bulges along azimuth (spurs and ridges).

const pow = Math.pow
/** Fraction of the summit height at normalised radius t (0..1). */
export function profile(kind: PeakKind, t: number) {
  if (t >= 1) return 0
  if (t <= 0) t = 0
  switch (kind) {
    case 'needle':
      return pow(1 - t, 1.12)
    case 'alpine':
      // a steep horn over a long apron (the ski slopes)
      return 0.55 * pow(1 - t, 2.4) + 0.45 * pow(1 - Math.min(1, t * 1.55), 1.1)
    case 'ice':
      return pow(1 - t, 1.08)
    case 'glacier':
      return pow(1 - pow(t, 1.35), 1.35)
    case 'rolling':
    case 'gentle':
    case 'moor':
      return pow(1 - t * t, 2.1)
    case 'forest':
      return pow(1 - pow(t, 1.45), 1.7)
    case 'candy':
      return pow(1 - pow(t, 2.6), 0.55)
    case 'volcano': {
      const tc = 0.12
      if (t > tc) return pow((1 - t) / (1 - tc), 1.55)
      const k = t / tc
      return 1 - 0.16 * (1 - k * k)
    }
    case 'foot':
      return pow(1 - t, 1.32)
    case 'far':
      return pow(1 - t, 1.18)
  }
}

/** Main spurs per peak: [azimuth, strength] pairs, seeded (irregular, not evenly spaced). */
const SPURS = new Map<number, number[]>()
function spurs(seed: number) {
  let s = SPURS.get(seed)
  if (s) return s
  const rand = rng(seed * 104729 + 7)
  const n = 3 + Math.floor(rand() * 3)
  s = []
  const a0 = rand() * Math.PI * 2
  for (let i = 0; i < n; i++) s.push(a0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * 1.1, 0.18 + rand() * 0.3)
  SPURS.set(seed, s)
  return s
}

/** Footprint radius multiplier along local azimuth phi: spurs, ridges, faces. */
export function footprint(kind: PeakKind, phi: number, seed: number) {
  const a = phi + seed * 1.71
  switch (kind) {
    case 'needle':
      return 1 + 0.18 * Math.sin(5 * a) + 0.1 * Math.sin(9 * a + 1.3)
    case 'alpine':
      return 0.74 + 0.34 * pow(Math.abs(Math.cos(2 * a)), 0.75) + 0.05 * Math.sin(7 * a)
    case 'ice':
      return 0.78 + 0.32 * pow(Math.max(0, Math.cos(3 * a)), 2) + 0.06 * Math.sin(5 * a + 0.4)
    case 'candy':
      return 1 + 0.04 * Math.sin(6 * a)
    case 'volcano':
      return 1 + 0.06 * Math.sin(3 * a) + 0.05 * Math.sin(7 * a + 1.1) + 0.03 * Math.sin(17 * a)
    default: {
      // a few main ridges running out from the summit, with hollow faces between them
      const sp = spurs(seed)
      let f = 0.8
      for (let i = 0; i < sp.length; i += 2) {
        const c = Math.cos(phi - sp[i])
        if (c > 0) f += sp[i + 1] * c ** 10
      }
      const soft = kind === 'rolling' || kind === 'gentle' || kind === 'moor'
      return (soft ? 0.25 + 0.75 * f : f) + 0.04 * Math.sin(5 * a)
    }
  }
}

/** Footprint stretch along azimuth phi: semi-axis 1 along `orient`, `aspect` across it. */
export const ellipse = (p: Peak, phi: number) => {
  const a = phi - p.orient
  return p.aspect / Math.hypot(p.aspect * Math.cos(a), Math.sin(a))
}

/** The footprint's radius (m) along local azimuth phi: spurs × stretch × trim. */
export function reach(p: Peak, phi: number) {
  let f = p.w * footprint(p.kind, phi, p.seed) * ellipse(p, phi)
  if (p.trim) {
    const c = Math.cos(phi - p.trim.dir)
    if (c > 0) f *= 1 - p.trim.k * c * c
  }
  return f
}

/** Surface detail (m) on a peak at world (x, z), normalised radius t: crags and gullies, then fine noise. */
export function roughness(p: Peak, x: number, z: number, t: number) {
  const amp = p.kind === 'candy' ? 0.012 : p.kind === 'rolling' || p.kind === 'gentle' || p.kind === 'moor' ? 0.035 : 0.05
  const mid = Math.sin(Math.PI * Math.min(1, t))
  let d = fbm(x * 0.011 + p.seed, z * 0.011 - p.seed, 3) * p.h * amp * mid
  if (p.crag > 0) d += (ridged(x * 0.0085 + p.seed * 3.1, z * 0.0085 - p.seed, 3) - 0.62) * p.h * p.crag * mid
  return d
}

/** The peak's shape without detail: main summit and shoulder, at local azimuth phi and normalised radius t. */
function body(p: Peak, x: number, z: number, t: number) {
  let h = p.h * profile(p.kind, t)
  if (p.sub) {
    const ts = Math.hypot(x - p.sub.x, z - p.sub.z) / p.sub.r
    if (ts < 1) h = Math.max(h, p.sub.h * profile(p.kind === 'volcano' ? 'foot' : p.kind, ts))
  }
  return h
}

/** Normalised radius of world (x, z) within a peak's footprint (≥ 1 outside it). */
export function peakT(p: Peak, x: number, z: number) {
  const dx = x - p.x, dz = z - p.z
  return Math.hypot(dx, dz) / reach(p, Math.atan2(dz, dx))
}

/** Height of a peak's surface at world (x, z), or −Infinity outside its footprint. */
export function peakHeight(p: Peak, x: number, z: number) {
  const box = p.w * p.aspect * 1.45
  if (Math.abs(x - p.x) > box || Math.abs(z - p.z) > box) return -Infinity
  const t = peakT(p, x, z)
  if (t >= 1) return -Infinity
  return body(p, x, z, t) + roughness(p, x, z, t)
}

/** Surface height for a mesh vertex at normalised radius t (same as peakHeight inside the footprint). */
export function peakSurface(p: Peak, x: number, z: number, t: number) {
  return body(p, x, z, t) + roughness(p, x, z, t)
}

// ---------------------------------------------------------------------------------------------------------
// Keeping peaks in their place

/** Over the part of a peak that stands `above` m over the land: the least distance from the tree, and how far
 *  (signed radians) it spreads either side of its own clock angle. */
function extent(p: Peak, above: number) {
  let minR = Infinity, lo = 0, hi = 0
  for (let j = 0; j < 72; j++) {
    const phi = (j / 72) * TAU
    const R = reach(p, phi)
    const c = Math.cos(phi), s = Math.sin(phi)
    for (let t = 0.04; t < 1; t += 0.04) {
      const x = p.x + c * t * R, z = p.z + s * t * R
      const rr = Math.hypot(x, z), th = clockTheta(x, z)
      if (body(p, x, z, t) + roughness(p, x, z, t) <= landLevel(th, rr) + above) continue
      if (rr < minR) minR = rr
      const d = angSub(th, p.theta)
      if (d < lo) lo = d
      if (d > hi) hi = d
    }
  }
  return { minR, lo, hi }
}

function movePeak(p: Peak, r: number, theta = p.theta) {
  const [x, z] = atClock(theta, r)
  if (p.sub) {
    p.sub.x += x - p.x
    p.sub.z += z - p.z
  }
  p.x = x
  p.z = z
  p.r = r
  p.theta = theta
}
function slim(p: Peak, k: number) {
  p.w *= k
  if (p.sub) {
    p.sub.x = p.x + (p.sub.x - p.x) * k
    p.sub.z = p.z + (p.sub.z - p.z) * k
    p.sub.r *= k
  }
}

/** Whether any of a near peak shows above the land (hollows included) inside rKeep or on a landmark's ground. */
function intrudes(p: Peak, rKeep: number) {
  for (let j = 0; j < 96; j++) {
    const phi = (j / 96) * TAU
    const R = reach(p, phi)
    const c = Math.cos(phi), s = Math.sin(phi)
    for (let t = 0.03; t < 1; t += 0.03) {
      const x = p.x + c * t * R, z = p.z + s * t * R
      const rr = Math.hypot(x, z)
      const inside = rr < rKeep
      let onAnchor = false
      if (!inside) for (const [ax, az, ar] of ANCHOR_XZ) if ((x - ax) ** 2 + (z - az) ** 2 < ar * ar) onAnchor = true
      if (!inside && !onAnchor) continue
      const th = clockTheta(x, z)
      if (body(p, x, z, t) + roughness(p, x, z, t) > landLevel(th, rr) - dip(th)) return true
    }
  }
  return false
}

/** Push a near peak outward (then slim it) until nothing of it rises above the far land inside rKeep. */
function tamePeak(p: Peak, rKeep: number, maxPush = 240) {
  let pushed = 0
  for (let i = 0; i < 70; i++) {
    if (!intrudes(p, rKeep)) return
    if (pushed < maxPush) {
      movePeak(p, p.r + 12)
      pushed += 12
    } else slim(p, 0.95)
  }
}

/** Slim a peak (and nudge it away from the sea) until nothing of it stands over the land inside the sea gap. */
function clearGap(p: Peak) {
  for (let i = 0; i < 60; i++) {
    const e = extent(p, 4)
    const d = angSub(p.theta, SEA_THETA)
    const toward = d > 0 ? e.lo : e.hi // the side facing the sea
    if (Math.abs(d + toward) >= SEA_GAP || !Number.isFinite(e.minR)) return
    if (i % 2) slim(p, 0.94)
    else movePeak(p, p.r, p.theta + (d > 0 ? 0.6 : -0.6) * DEG)
  }
}

// ---------------------------------------------------------------------------------------------------------
// The ranges, direction by direction (index 0 = 12 o'clock … 11 = 11 o'clock)

type Style = {
  kind: PeakKind
  n: number
  r: [number, number]
  h: [number, number]
  w: [number, number]
  rock: string
  rock2: string
  snow: string
  snowLine: number
  forest?: string
  forestLine?: number
  /** nothing of these peaks rises over the far land closer to the tree than this */
  rKeep: number
  style?: PeakStyle
  trees?: 'pine' | 'round'
}

const NEAR: (Style | null)[] = [
  /* 12 granite needles */ { kind: 'needle', n: 9, r: [1150, 1310], h: [300, 480], w: [95, 150], rock: '#a68b7d', rock2: '#77645c', snow: '#f7f2ee', snowLine: 330, forest: '#34493b', forestLine: 150, rKeep: 1080, trees: 'pine' },
  /* 1 glacier domes (special) */ null,
  /* 2 rolling downs */ { kind: 'rolling', n: 4, r: [1330, 1420], h: [165, 215], w: [230, 290], rock: '#a39678', rock2: '#80775f', snow: '#f7f4ec', snowLine: 0, rKeep: 1180, style: 'fields', trees: 'round' },
  /* 3 alpine (special) */ null,
  /* 4 dark forested humps */ { kind: 'forest', n: 5, r: [1230, 1350], h: [250, 330], w: [230, 300], rock: '#4f5a52', rock2: '#39463f', snow: '#e4ecf5', snowLine: 290, forest: '#22403c', forestLine: 285, rKeep: 1215, trees: 'pine' },
  /* 5 rail foothills */ { kind: 'foot', n: 5, r: [1220, 1340], h: [220, 320], w: [220, 300], rock: '#7f7166', rock2: '#5d544d', snow: '#ece9e5', snowLine: 225, forest: '#384a39', forestLine: 195, rKeep: 1160, trees: 'pine' },
  /* 6 village hills */ { kind: 'gentle', n: 4, r: [1340, 1430], h: [175, 225], w: [250, 320], rock: '#8a8580', rock2: '#6f6a66', snow: '#f9f6f0', snowLine: 0, rKeep: 1190, style: 'village', trees: 'round' },
  /* 7 volcanic (special) */ null,
  /* 8 the sea gap */ null,
  /* 9 heather moor (special) */ null,
  /* 10 candy gumdrops */ { kind: 'candy', n: 7, r: [1210, 1330], h: [210, 340], w: [160, 220], rock: '#ff9ec4', rock2: '#f07fae', snow: '#ffe6f1', snowLine: 0, rKeep: 1130 },
  /* 11 crystal ice peaks (special) */ null,
]

/** The gumdrops' flavours: deep at the foot (rock), clearing up the flanks (rock2), the bakery's own gumdrop
 *  mountains' candy. Saturated rather than pastel, so the haze leaves them candy-tinted hills instead of pale
 *  ghosts; the odd one swirled with a stripe. */
const CANDY = ['#d9417a', '#22a874', '#7f4fd6', '#e8a514', '#e8703a', '#2f8fd6', '#c93fa6']
const CANDY_TOP = ['#f2699d', '#45cc95', '#9d72ee', '#f7c537', '#f78f57', '#55aef0', '#e46cc4']
const CANDY_STRIPE = ['#ffffff', '#ff5d7e', '#ffffff', '#e8344e', '#ffffff', '#ff6fa8', '#ffffff']

/** The far range's rock per direction (it is deep in the haze, so only the hue matters). */
const FAR_ROCK = ['#9a857a', '#8796a6', '#968c78', '#7b7f89', '#56645c', '#7e7268', '#8a8580', '#3c3e45', '#6e747c', '#7a7086', '#b0638c', '#86b4d4']
const FAR_SNOW = ['#f6f1ec', '#eef6fb', '#f6f3ec', '#fbfcff', '#e6edf5', '#eeebe7', '#f9f6f0', '#efefed', '#f2f6f8', '#f4f2fb', '#ffe8f2', '#f2fbff']

const col = (hex: string) => new THREE.Color(hex)

type PeakSpec = {
  theta: number
  r: number
  h: number
  w: number
  kind: PeakKind
  seed: number
  rock: string
  rock2: string
  snow: string
  snowLine: number
  forest?: string
  forestLine?: number
  far?: boolean
  stripe?: string
  pistes?: boolean
  style?: PeakStyle
  trees?: 'pine' | 'round'
  treeLine?: number
  aspect?: number
  orient?: number
  trim?: { dir: number; k: number }
  noSub?: boolean
}

function makePeak(o: PeakSpec): Peak {
  const [x, z] = atClock(o.theta, o.r)
  const rand = rng(o.seed * 7919 + 13)
  const smooth = o.kind === 'candy' || o.kind === 'volcano'
  const soft = o.kind === 'rolling' || o.kind === 'gentle' || o.kind === 'moor' || o.kind === 'forest'
  const aspect = o.aspect ?? (smooth ? 1 + rand() * 0.08 : 1.08 + rand() * (soft ? 0.5 : 0.35))
  const orient = o.orient ?? rand() * Math.PI
  let sub: Peak['sub'] = null
  if (!smooth && rand() < (o.kind === 'needle' || o.kind === 'ice' ? 0.75 : 0.6) && !o.noSub) {
    const a = rand() * Math.PI * 2
    const d = o.w * (0.32 + rand() * 0.18)
    sub = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r: o.w * (0.5 + rand() * 0.15), h: o.h * (0.58 + rand() * 0.2) }
  }
  const crag = o.kind === 'needle' || o.kind === 'ice' ? 0.2 : o.kind === 'alpine' || o.kind === 'far' || o.kind === 'foot' ? 0.17 : o.kind === 'glacier' ? 0.11 : soft ? 0.06 : 0
  return {
    x,
    z,
    r: o.r,
    theta: o.theta,
    h: o.h,
    w: o.w,
    kind: o.kind,
    seed: o.seed,
    rock: col(o.rock),
    rock2: col(o.rock2),
    snow: col(o.snow),
    snowLine: o.snowLine,
    forest: o.forest ? col(o.forest) : null,
    forestLine: o.forestLine ?? 0,
    far: !!o.far,
    stripe: o.stripe ? col(o.stripe) : null,
    pistes: !!o.pistes,
    aspect,
    orient,
    sub,
    crag,
    trim: o.trim ?? null,
    style: o.style ?? 'rock',
    base: 0,
    trees: o.trees ?? null,
    treeLine: o.treeLine ?? o.forestLine ?? 0,
  }
}

function buildRanges() {
  const near: Peak[] = []
  const far: Peak[] = []
  const rand = rng(20261207)
  let seed = 1
  const keep: number[] = [] // rKeep per near peak
  const add = (p: Peak, rKeep: number) => {
    near.push(p)
    keep.push(rKeep)
  }
  for (let k = 0; k < 12; k++) {
    const s = NEAR[k]
    if (!s) continue
    const c = k * 30 * DEG
    for (let i = 0; i < s.n; i++) {
      const span = 27 * DEG
      const theta = c - span / 2 + ((i + 0.5) / s.n) * span + (rand() - 0.5) * (span / s.n) * 0.6
      const r = s.r[0] + rand() * (s.r[1] - s.r[0])
      const h = s.h[0] + rand() * (s.h[1] - s.h[0])
      const w = s.w[0] + rand() * (s.w[1] - s.w[0])
      const candy = s.kind === 'candy'
      const fieldy = s.style === 'fields' || s.style === 'village'
      add(
        makePeak({
          theta,
          r,
          h,
          w,
          kind: s.kind,
          seed: seed++,
          rock: candy ? CANDY[i % CANDY.length] : s.rock,
          rock2: candy ? CANDY_TOP[i % CANDY_TOP.length] : s.rock2,
          snow: s.snow,
          snowLine: s.snowLine,
          forest: s.forest,
          forestLine: s.forestLine,
          stripe: candy && i % 2 === 1 ? CANDY_STRIPE[i % CANDY_STRIPE.length] : undefined,
          style: s.style,
          trees: s.trees,
          // forests stop at the forest line (the downs' hills get theirs once their foot is known)
          treeLine: fieldy ? 0 : s.forestLine,
        }),
        s.rKeep,
      )
    }
  }
  // 1 o'clock: three ice domes standing back on either side of the glacier, a cirque wall behind its head
  const gl = { kind: 'glacier' as const, rock: '#8a98a8', rock2: '#5c6e80', snow: '#eef6fb', snowLine: 150 }
  add(makePeak({ ...gl, theta: 19 * DEG, r: 1420, h: 400, w: 225, seed: seed++ }), 1215)
  add(makePeak({ ...gl, theta: 46 * DEG, r: 1410, h: 380, w: 215, seed: seed++ }), 1215)
  add(makePeak({ ...gl, theta: 31.5 * DEG, r: 1640, h: 470, w: 230, seed: seed++, noSub: true }), 1480)
  // 11 o'clock: crystal ice peaks flanking the glacier (θ ≈ 333°), the tallest behind its head
  const ice = { kind: 'ice' as const, rock: '#86b9dc', rock2: '#4f88ba', snow: '#f2fbff', snowLine: 200 }
  for (const [d, r, h, w] of [
    [311.5, 1300, 470, 205],
    [318, 1255, 430, 190],
    [324, 1365, 505, 215],
    [342.5, 1265, 480, 205],
    [348.5, 1320, 430, 195],
    [333, 1720, 545, 235],
  ])
    add(makePeak({ ...ice, theta: d * DEG, r, h, w, seed: seed++ }), r > 1600 ? 1500 : 1130)
  // 3 o'clock: the alpine peak, pistes and all, with its shoulders
  const alp = { rock: '#7c7f88', rock2: '#5c5f68', snow: '#fbfcff', forest: '#285a3d' }
  add(makePeak({ theta: 90 * DEG, r: 1350, h: 700, w: 470, kind: 'alpine', seed: seed++, ...alp, snowLine: 470, forestLine: 330, pistes: true, trees: 'pine', treeLine: 325, noSub: true, aspect: 1.12, orient: 0 }), 980)
  add(makePeak({ theta: 76 * DEG, r: 1300, h: 400, w: 240, kind: 'alpine', seed: seed++, ...alp, snowLine: 320, forestLine: 280, trees: 'pine', treeLine: 260 }), 1150)
  add(makePeak({ theta: 104 * DEG, r: 1310, h: 430, w: 250, kind: 'alpine', seed: seed++, ...alp, snowLine: 330, forestLine: 290, trees: 'pine', treeLine: 270 }), 1150)
  add(makePeak({ theta: 96 * DEG, r: 1520, h: 520, w: 280, kind: 'alpine', seed: seed++, ...alp, snowLine: 260, forestLine: 220 }), 1300)
  add(makePeak({ theta: 83 * DEG, r: 1500, h: 470, w: 260, kind: 'alpine', seed: seed++, ...alp, snowLine: 260, forestLine: 220 }), 1300)
  // 7 o'clock: the volcano (its seaward flank pulled in), dark basalt shoulders landward
  const bas = { rock: '#2f3137', rock2: '#474a54', snow: '#eeeeec' }
  const volTheta = 199 * DEG
  {
    const [vx, vz] = atClock(volTheta, 1370)
    // world azimuth (atan2(z, x)) from the volcano toward a point clockwise of it, i.e. toward the sea
    const [sx, sz] = atClock(volTheta + 12 * DEG, 1370)
    add(makePeak({ theta: volTheta, r: 1370, h: 570, w: 470, kind: 'volcano', seed: seed++, ...bas, snowLine: 480, trim: { dir: Math.atan2(sz - vz, sx - vx), k: 0.42 } }), 1060)
  }
  add(makePeak({ theta: 184 * DEG, r: 1300, h: 300, w: 250, kind: 'foot', seed: seed++, ...bas, snowLine: 215 }), 1140)
  add(makePeak({ theta: 190 * DEG, r: 1560, h: 340, w: 260, kind: 'foot', seed: seed++, ...bas, snowLine: 230 }), 1320)
  // 9 o'clock: two moor heights on the landward side of the dish, clear of the sea gap
  const moor = { kind: 'moor' as const, rock: '#86838e', rock2: '#696673', snow: '#f4f2fb', snowLine: 175, forest: '#6f5c74', style: 'moor' as const }
  add(makePeak({ ...moor, theta: 279 * DEG, r: 1330, h: 235, w: 230, seed: seed++ }), 1200)
  add(makePeak({ ...moor, theta: 286.5 * DEG, r: 1470, h: 265, w: 250, seed: seed++ }), 1300)

  // keep every near peak out of the landmark belt and the sea gap
  near.forEach((p, i) => {
    tamePeak(p, keep[i], p.kind === 'alpine' || p.kind === 'volcano' ? 60 : 240)
    clearGap(p)
  })

  // the far range: big hazy massifs all round except over the sea; behind the gumdrops (10) low rolling candy
  // hills, lower than the massifs either side (tall far domes there loomed over every view as pale bubbles)
  const candyHills: Peak[] = []
  for (let k = 0; k < 12; k++) {
    const n = k === 2 || k === 6 ? 4 : 5
    for (let i = 0; i < n; i++) {
      const span = 30 * DEG
      const theta = k * 30 * DEG - span / 2 + ((i + 0.5) / n) * span + (rand() - 0.5) * (span / n) * 0.7
      const r = FAR_R - 120 + rand() * 300
      const low = k === 2 || k === 6 || k === 9
      const h = k === 10 ? 430 + rand() * 160 : (low ? 470 : 560) + rand() * (low ? 220 : 330) + (k === 3 || k === 11 || k === 0 ? 90 : 0)
      const w = (430 + rand() * 280) * (k === 10 ? 0.72 : 1)
      if (angDist(theta, SEA_THETA) < SEA_GAP + 6 * DEG) continue
      const p = makePeak({
        theta,
        r,
        h,
        w,
        kind: k === 2 || k === 6 || k === 9 || k === 10 ? 'rolling' : k === 0 || k === 11 ? 'needle' : 'far',
        seed: seed++,
        rock: FAR_ROCK[k],
        rock2: FAR_ROCK[k],
        snow: FAR_SNOW[k],
        // (the candy hills' frosting line is set once their foot is known)
        snowLine: k === 7 ? 520 : k === 10 ? h : 330 + rand() * 80,
        far: true,
      })
      far.push(p)
      if (k === 10) candyHills.push(p)
    }
  }
  // the far range's needles are slimmer than its other massifs
  for (const p of far) if (p.kind === 'needle') p.w *= 0.55
  for (const p of far) clearGap(p)

  // the far land's massif follows where the near range actually stands
  for (let k = 0; k < 12; k++) {
    let sum = 0, wsum = 0
    for (const p of near) {
      const d = angDist(p.theta, k * 30 * DEG)
      if (d > 16 * DEG || p.r > 1600) continue
      const wt = p.h * (1 - d / (16 * DEG))
      sum += p.r * wt
      wsum += wt
    }
    if (wsum > 0) NEAR_R[k] = Math.round(sum / wsum)
  }
  for (const p of near) p.base = landLevel(p.theta, p.r)
  for (const p of far) p.base = landLevel(p.theta, p.r)
  // frosting, measured from each one's own foot (from sea level it came down to the land and frosted them whole):
  // a cap over the top of each gumdrop, the crowns of the candy hills behind them
  for (const p of near) if (p.kind === 'candy') p.snowLine = p.base + 0.74 * (p.h - p.base)
  for (const p of candyHills) p.snowLine = p.base + 0.6 * (p.h - p.base)
  // the downs' and the village's hills: hedgerow trees up their lower half, bare crowns
  for (const p of near) if (p.style === 'fields' || p.style === 'village') p.treeLine = p.base + 0.55 * (p.h - p.base)
  return { near, far }
}

const RANGES = buildRanges()
export const NEAR_PEAKS = RANGES.near
export const FAR_PEAKS = RANGES.far
export const ALPINE = NEAR_PEAKS.find((p) => p.pistes)!
export const VOLCANO = NEAR_PEAKS.find((p) => p.kind === 'volcano')!

/** Highest near-range peak surface at world (x, z) (−Infinity if none is there). */
export function nearRangeHeight(x: number, z: number) {
  let best = -Infinity
  for (const p of NEAR_PEAKS) {
    const h = peakHeight(p, x, z)
    if (h > best) best = h
  }
  return best
}
/** The near peak whose surface is on top at (x, z), if any (shared result: read it right away). */
export function nearPeakAt(x: number, z: number): Peak | null {
  let best = -Infinity, top: Peak | null = null
  for (const p of NEAR_PEAKS) {
    const h = peakHeight(p, x, z)
    if (h > best) {
      best = h
      top = p
    }
  }
  return top
}

// ---------------------------------------------------------------------------------------------------------
// The alpine peak's ski runs: winding groomed pistes from under the summit down to the lift's base station

/** Where a peak's face rises out of the far land along world azimuth az (fraction of its reach). */
function footT(p: Peak, az: number) {
  const R = reach(p, az)
  for (let t = 0.2; t < 1; t += 0.01) {
    const x = p.x + Math.cos(az) * R * t, z = p.z + Math.sin(az) * R * t
    if (body(p, x, z, t) + roughness(p, x, z, t) < landLevel(clockTheta(x, z), Math.hypot(x, z))) return t
  }
  return 1
}
/** The lift's line up the face, just beside the middle run (world azimuth of its climb): from a base station
 *  on the far land at the mountain's foot to a top station at about half its height. */
const LIFT_AZ = Math.atan2(-ALPINE.z, -ALPINE.x) + 0.24
const LIFT_R = reach(ALPINE, LIFT_AZ)
const LIFT_FOOT = footT(ALPINE, LIFT_AZ)
export const LIFT = { az: LIFT_AZ, dx: Math.cos(LIFT_AZ), dz: Math.sin(LIFT_AZ), from: LIFT_R * (LIFT_FOOT + 0.045), to: LIFT_R * 0.26 }

type Run = { pts: [number, number][]; half: number; box: [number, number, number, number] }
function buildRuns(): Run[] {
  const A = ALPINE
  const inward = Math.atan2(-A.z, -A.x)
  const base = LIFT.az
  const rand = rng(3301)
  const runs: Run[] = []
  // [azimuth offset at the top, meander amplitude (rad), meander frequency, width]
  const specs: [number, number, number, number][] = [
    [-0.85, 0.08, 2.1, 26],
    [-0.3, 0.1, 2.8, 22],
    [0.28, 0.07, 3.3, 28],
    [0.8, 0.09, 2.5, 24],
  ]
  for (const [a0, amp, fq, wd] of specs) {
    const pts: [number, number][] = []
    const ph = rand() * TAU
    for (let k = 0; k <= 40; k++) {
      const f = k / 40
      // from just under the summit horn down to the base station
      const t = 0.14 + f * (LIFT.from / LIFT_R - 0.14)
      // the runs fan out under the summit, with forest between them, and gather only near the base station
      const az = inward + a0 * Math.pow(1 - f, 1.3) + (base - inward) * Math.pow(f, 2.5) + amp * Math.sin(f * fq * Math.PI + ph) * Math.sin(Math.PI * Math.min(1, f * 1.15))
      const R = reach(A, az) * t
      pts.push([A.x + Math.cos(az) * R, A.z + Math.sin(az) * R])
    }
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1])
    const pad = wd
    runs.push({ pts, half: wd / 2, box: [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad] })
  }
  return runs
}
export const RUNS = buildRuns()
const RUN_BOX = RUNS.reduce((b, r) => [Math.min(b[0], r.box[0]), Math.max(b[1], r.box[1]), Math.min(b[2], r.box[2]), Math.max(b[3], r.box[3])], [Infinity, -Infinity, Infinity, -Infinity])

/** The pistes at (x, z): mask 0..1 (groomed snow) and edge 0..1 (the faint blue rim of a run). Shared result. */
export const PISTE = { m: 0, edge: 0 }
export function pisteAt(x: number, z: number) {
  PISTE.m = 0
  PISTE.edge = 0
  if (x < RUN_BOX[0] || x > RUN_BOX[1] || z < RUN_BOX[2] || z > RUN_BOX[3]) return PISTE
  for (const run of RUNS) {
    const b = run.box
    if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue
    let d = Infinity
    const p = run.pts
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], az = p[i][1], dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      const e = Math.hypot(x - ax - dx * t, z - az - dz * t)
      if (e < d) d = e
    }
    const m = smoothstep(run.half + 3, run.half - 2, d)
    if (m > PISTE.m) PISTE.m = m
    const edge = smoothstep(run.half - 7, run.half - 2, d) * smoothstep(run.half + 4, run.half, d)
    if (edge > PISTE.edge) PISTE.edge = edge
  }
  return PISTE
}
