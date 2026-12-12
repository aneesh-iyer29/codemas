/**
 * The three bridges (train.md §4.2, §4.5, §5.3). Their bins keep their own ground (route.ts's BRIDGE flag, deck/2 + 3
 * m either side of the centre), and the bed is held level over them at the higher bank plus the lift:
 * - Mill brook, θ 55.1: a low stone arch, deck 8 m, rough voussoirs, snow on the parapets;
 * - the bakery's chocolate river, θ 289.1: a 24 m candy-striped pony truss (red and white members, a gumdrop finial on
 *   each end post), the deck raised 0.7 m;
 * - the castle crevasse, θ 339.3: a 14 m ice-blue plate girder with icicles (a frosty look from colour alone).
 * Abutments of stone fill the 3 m between each deck end and the flag's end, down below the banks, so the track never
 * floats where the ground falls away. The ballast is left out over the whole flagged length (`bridgeCuts`): the
 * abutments' and the arch's tops carry the sleepers, the girder decks carry them on timber. Everything is static,
 * written into the track chunks; the colliders are the walkable deck and its approaches ('rideable') and the parapets
 * or girders.
 */
import * as THREE from 'three'
import type { ColliderDef } from '../sectors/scatter'
import { groundHeight } from '../shape'
import { BRIDGES, ringLength, sOfTheta } from './route'
import { BALLAST_TOP, col, Geo, hash2, mix, newTrackAt, trackAt, trackBox, type Col } from './kit'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n

export type RailBridge = { name: string; s: number; deck: number; half: number }
/** Each bridge's centre s, deck length and the flagged half-length (deck/2 + 3). */
export const RAIL_BRIDGES: readonly RailBridge[] = BRIDGES.map((b) => ({ name: b.name, s: sOfTheta(b.deg), deck: b.deck, half: b.deck / 2 + 3 }))

/** The arc ranges with no ballast: each bridge's flagged length. */
export function bridgeCuts(): [number, number][] {
  return RAIL_BRIDGES.map((b) => [b.s - b.half, b.s + b.half])
}

const _t = newTrackAt(), _t2 = newTrackAt()
const STONE = col('#8f877b'), STONE_DARK = col('#756d62'), SNOW = col('#eef0f4'), BALLAST = col('#6d655c')
const _k: Col = { r: 0, g: 0, b: 0 }
const jitter = (k: Col, a: number, b: number, amt = 0.18) => mix(k, STONE_DARK, hash2(a, b) * amt, _k)

/** The lowest ground under a band of track: s0..s1, d0..d1 (every metre or so), relative to the bed at s. */
function lowest(s0: number, s1: number, d0: number, d1: number, bed: number): number {
  let lo = Infinity
  for (let s = s0; s <= s1 + 1e-6; s += Math.max(0.5, (s1 - s0) / 8)) {
    const t = trackAt(s, _t2)
    for (let d = d0; d <= d1 + 1e-6; d += (d1 - d0) / 4) lo = Math.min(lo, groundHeight(t.x + t.ox * d, t.z + t.oz * d) - bed)
  }
  return lo
}

/** A bar between two world points, w wide across `side` (a unit vector square to it) and h deep. */
function bar(g: Geo, a: readonly number[], b: readonly number[], w: number, h: number, k: Col, side: readonly number[]) {
  const fx = b[0] - a[0], fy = b[1] - a[1], fz = b[2] - a[2]
  const len = Math.hypot(fx, fy, fz) || 1
  const F = [fx / len, fy / len, fz / len]
  // U = side × F, so that F, U, side are square to each other
  const U = [side[1] * F[2] - side[2] * F[1], side[2] * F[0] - side[0] * F[2], side[0] * F[1] - side[1] * F[0]]
  const ul = Math.hypot(U[0], U[1], U[2]) || 1
  U[0] /= ul
  U[1] /= ul
  U[2] /= ul
  g.box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], F, U, side, len / 2, h / 2, w / 2, k)
}
/** A world point at track coordinates: arc s, d out, y above `bed`. */
function at(s: number, d: number, y: number, bed: number, out: number[] = [0, 0, 0]): number[] {
  const t = trackAt(s, _t2)
  out[0] = t.x + t.ox * d
  out[1] = bed + y
  out[2] = t.z + t.oz * d
  return out
}

/** Abutments at both ends, deck end to flag end: stone sides, a ballast-coloured top under the sleepers. */
function abutments(g: Geo, b: RailBridge, s: number, bed: number, half = 2.45, k: Col = STONE) {
  for (const side of [-1, 1]) {
    const s0 = side < 0 ? s - b.half : s + b.deck / 2, s1 = side < 0 ? s - b.deck / 2 : s + b.half
    const foot = Math.min(-0.5, lowest(s0, s1, -half, half, bed) - 0.5)
    trackBox(g, s0, s1, -half, half, foot, BALLAST_TOP, k, BALLAST, 1, 1.5)
    // a coping course along each side
    for (const d of [-half, half]) trackBox(g, s0, s1, d - 0.06, d + 0.06, BALLAST_TOP - 0.18, BALLAST_TOP + 0.05, STONE_DARK, STONE_DARK, 1, 1.5)
  }
}

// ---- Mill brook: a low stone arch ---------------------------------------------------------------------------------

function arch(g: Geo, b: RailBridge, s: number, bed: number) {
  const W = 2.45, span = b.deck / 2 // the body over u −4…4
  const a = 3.2, spring = -1.25, crown = -0.35 // a segmental arch: springing at ±3.2, its crown 0.47 under the deck top
  const rise = crown - spring
  const R = (a * a + rise * rise) / (2 * rise), yc = crown - R
  const intrados = (u: number) => (Math.abs(u) < a ? yc + Math.sqrt(R * R - u * u) : -1.6)
  const N = 16
  const us: number[] = []
  for (let i = 0; i <= N; i++) us.push(-span + (2 * span * i) / N)
  for (const u of [-a, a]) if (!us.includes(u)) us.push(u)
  us.sort((p, q) => p - q)
  // the faces, column by column down to the intrados (or the footing), and the intrados itself
  for (let i = 0; i < us.length - 1; i++) {
    const u0 = us[i], u1 = us[i + 1]
    const inArch = Math.abs((u0 + u1) / 2) < a
    const y0a = inArch ? intrados(u0) : -1.6, y0b = inArch ? intrados(u1) : -1.6
    for (const side of [-1, 1]) {
      const d = side * W
      const p0 = at(s + u0, d, y0a, bed), p1 = at(s + u1, d, y0b, bed), p2 = at(s + u1, d, BALLAST_TOP, bed), p3 = at(s + u0, d, BALLAST_TOP, bed)
      const t = trackAt(s + (u0 + u1) / 2, _t)
      jitter(STONE, u0 * 3.1, side)
      g.quad(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], t.ox * side, 0, t.oz * side, _k)
    }
    if (inArch) {
      const q0 = at(s + u0, -W, y0a, bed), q1 = at(s + u1, -W, y0b, bed), q2 = at(s + u1, W, y0b, bed), q3 = at(s + u0, W, y0a, bed)
      const t = trackAt(s + (u0 + u1) / 2, _t)
      const um = (u0 + u1) / 2, ny = -(intrados(um) - yc) / R, nf = -um / R // the intrados faces down and in, toward the arch's centre
      g.quad(q0[0], q0[1], q0[2], q1[0], q1[1], q1[2], q2[0], q2[1], q2[2], q3[0], q3[1], q3[2], t.fx * nf, ny, t.fz * nf, STONE_DARK)
    }
    // the top between the parapets, under the sleepers
    trackBox(g, s + u0, s + u1, -2.15, 2.15, BALLAST_TOP - 0.02, BALLAST_TOP, BALLAST, BALLAST, 1 | 4 | 8 | 16 | 32, 1)
  }
  // voussoirs round the arch ring on both faces, the keystone bigger
  const n = 11
  for (const side of [-1, 1]) {
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n
      const ang0 = Math.asin(a / R)
      const ang = -ang0 + 2 * ang0 * f // from the vertical
      const u = R * Math.sin(ang), y = yc + R * Math.cos(ang)
      const t = trackAt(s + u, _t)
      const key = j === (n - 1) / 2
      const depth = key ? 0.42 : 0.32
      const o = at(s + u + (depth / 2) * Math.sin(ang), side * (W + 0.025), y + (depth / 2) * Math.cos(ang), bed)
      const F = [t.fx * Math.cos(ang), -Math.sin(ang), t.fz * Math.cos(ang)] // along the ring
      const U = [t.fx * Math.sin(ang), Math.cos(ang), t.fz * Math.sin(ang)] // outward from the arch's centre
      mix(STONE, STONE_DARK, 0.25 + hash2(j, side) * 0.5, _k)
      g.box(o, F, U, [t.ox, 0, t.oz], ((2 * ang0 * R) / n / 2) * 0.92, depth / 2, 0.03, _k)
    }
  }
  // parapets over the arch and the abutments, snow on top
  for (const side of [-1, 1]) {
    const d0 = side < 0 ? -W : 2.15, d1 = side < 0 ? -2.15 : W
    trackBox(g, s - span - 2.5, s + span + 2.5, d0, d1, BALLAST_TOP, 0.88, STONE, STONE, 1, 1)
    trackBox(g, s - span - 2.5, s + span + 2.5, d0 - 0.04, d1 + 0.04, 0.88, 0.97, SNOW, SNOW, 1, 1)
  }
  abutments(g, b, s, bed, W)
}

// ---- the chocolate river: a candy-striped pony truss --------------------------------------------------------------

const CANDY_RED = col('#c8302a'), CANDY_WHITE = col('#f4efe6'), TIMBER = col('#4a3a30'), GUMDROPS = ['#3fae5a', '#e2588e', '#f2c53d', '#8a5ad8'].map(col)
/** The truss's red and white members as they blend from afar (bridgeFar). */
const CANDY_PINK = col('#de8f88')
let _gum: THREE.BufferGeometry | null = null
const gumdrop = () => (_gum ??= new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1))

function truss(g: Geo, b: RailBridge, s: number, bed: number) {
  const h = b.deck / 2
  trackBox(g, s - h, s + h, -2.35, 2.35, -0.28, BALLAST_TOP, CANDY_RED, TIMBER, 0, 1.5)
  for (const d of [-1.1, 1.1]) trackBox(g, s - h, s + h, d - 0.15, d + 0.15, -0.95, -0.28, CANDY_RED, CANDY_RED, 0, 1.5)
  for (let u = -h + 1; u <= h - 1 + 1e-6; u += 2.75) trackBox(g, s + u - 0.1, s + u + 0.1, -2.2, 2.2, -0.6, -0.28, CANDY_WHITE, CANDY_WHITE, 0, 1)
  const panels = 7, top = 1.7, bottom = 0.26
  const u0 = -h + 1.5, u1 = h - 1.5
  for (const side of [-1, 1]) {
    const d = side * 2.22
    const t = trackAt(s, _t)
    const S = [t.ox, 0, t.oz]
    trackBox(g, s - h, s + h, d - 0.09, d + 0.09, BALLAST_TOP, bottom + 0.1, CANDY_WHITE, CANDY_WHITE, 0, 1.5)
    trackBox(g, s + u0, s + u1, d - 0.1, d + 0.1, top - 0.1, top + 0.08, CANDY_WHITE, CANDY_RED, 0, 1.5)
    // end posts, sloping in from the deck's ends to the top chord
    bar(g, at(s - h + 0.1, d, bottom, bed), at(s + u0, d, top, bed), 0.2, 0.2, CANDY_RED, S)
    bar(g, at(s + h - 0.1, d, bottom, bed), at(s + u1, d, top, bed), 0.2, 0.2, CANDY_RED, S)
    // Warren diagonals and verticals, red and white in turn: the candy stripes
    for (let i = 0; i < panels; i++) {
      const ua = u0 + ((u1 - u0) * i) / panels, ub = u0 + ((u1 - u0) * (i + 1)) / panels
      const down = i % 2 === 0
      bar(g, at(s + ua, d, down ? top : bottom, bed), at(s + ub, d, down ? bottom : top, bed), 0.12, 0.14, i % 2 ? CANDY_WHITE : CANDY_RED, S)
      if (i > 0) bar(g, at(s + ua, d, bottom, bed), at(s + ua, d, top, bed), 0.1, 0.1, CANDY_RED, S)
    }
    // gumdrops on the end posts' tops
    for (const [j, u] of [u0, u1].entries()) {
      const p = at(s + u, d, top + 0.08, bed)
      g.addAt(gumdrop(), p[0], p[1], p[2], 0, 1, GUMDROPS[(j + (side > 0 ? 2 : 0)) % GUMDROPS.length])
    }
  }
  abutments(g, b, s, bed, 2.45, col('#a08b74'))
}

// ---- the castle crevasse: an ice-blue plate girder ----------------------------------------------------------------

const ICE = col('#bfe3f2'), ICE_LIGHT = col('#dcf2fb'), ICE_DARK = col('#93c4dc'), ICICLE = col('#e8f6fc')

function girder(g: Geo, b: RailBridge, s: number, bed: number) {
  const h = b.deck / 2
  trackBox(g, s - h, s + h, -2.05, 2.05, -0.25, BALLAST_TOP, ICE_DARK, TIMBER, 0, 1.5)
  for (const side of [-1, 1]) {
    const d = side * 2.22
    trackBox(g, s - h, s + h, d - 0.09, d + 0.09, -0.9, 1.0, ICE, ICE, 0, 1.4)
    trackBox(g, s - h, s + h, d - 0.22, d + 0.22, 1.0, 1.1, ICE_LIGHT, ICE_LIGHT, 0, 1.4)
    trackBox(g, s - h, s + h, d - 0.2, d + 0.2, -1.0, -0.9, ICE_LIGHT, ICE_LIGHT, 0, 1.4)
    // stiffeners on the girder's outer face
    const sd0 = side > 0 ? d : d - 0.15, sd1 = side > 0 ? d + 0.15 : d
    for (let u = -h + 0.7; u <= h - 0.7 + 1e-6; u += 1.4) trackBox(g, s + u - 0.06, s + u + 0.06, sd0, sd1, -0.9, 1.0, ICE_DARK, ICE_DARK, 1 | 2, 1)
    // icicles under the bottom flange
    for (let u = -h + 0.3; u < h - 0.2; u += 0.45) {
      const len = 0.2 + hash2(u * 7.3, side) * 0.55
      const t = trackAt(s + u, _t)
      const o = at(s + u, d + side * 0.12, -1.0 - len / 2, bed)
      g.box(o, [t.fx, 0, t.fz], [0, 1, 0], [t.ox, 0, t.oz], 0.04, len / 2, 0.04, ICICLE, 2)
    }
  }
  abutments(g, b, s, bed, 2.45, col('#a9b5bd'))
}

/** The static parts of every bridge whose centre lies in chunk range r. */
export function bridgeStatic(g: Geo, r: readonly [number, number]) {
  for (const b of RAIL_BRIDGES) {
    let s = mod(b.s, L)
    if (s < r[0]) s += L
    if (s >= r[1]) continue
    const bed = trackAt(s, _t).bed
    if (b.name === 'brook') arch(g, b, s, bed)
    else if (b.name === 'river') truss(g, b, s, bed)
    else girder(g, b, s, bed)
  }
}

// ---- far: each bridge as a few boxes, for farLod.ts's ribbon (the chunks are hidden beyond FAR) -----------------------

/**
 * The silhouette of every bridge whose centre lies in chunk range r (as `bridgeStatic`), for the far ribbon: its
 * abutments as they are, then a deck body with no top (the ribbon's
 * bands lie over it) and its sides: the arch's piers either side of the opening and its parapets, the truss's lattice
 * as a panel (its red and white members blur to pink from afar) under a red top chord, the girder's ice-blue plates.
 */
export function bridgeFar(g: Geo, r: readonly [number, number]) {
  for (const b of RAIL_BRIDGES) {
    let s = mod(b.s, L)
    if (s < r[0]) s += L
    if (s >= r[1]) continue
    const bed = trackAt(s, _t).bed, h = b.deck / 2
    if (b.name === 'brook') {
      trackBox(g, s - h, s + h, -2.45, 2.45, -0.35, BALLAST_TOP, STONE, STONE, 2, 2)
      for (const [u0, u1] of [[-h, -3.2], [3.2, h]]) trackBox(g, s + u0, s + u1, -2.45, 2.45, -1.6, -0.35, STONE, STONE, 2, 1)
      for (const d of [-2.45, 2.15]) trackBox(g, s - h - 2.5, s + h + 2.5, d, d + 0.3, BALLAST_TOP, 0.97, STONE, SNOW, 1, 2)
      abutments(g, b, s, bed, 2.45)
    } else if (b.name === 'river') {
      trackBox(g, s - h, s + h, -2.35, 2.35, -0.95, BALLAST_TOP, CANDY_RED, CANDY_RED, 2, 3)
      for (const side of [-1, 1]) trackBox(g, s - h + 0.6, s + h - 0.6, side * 2.22 - 0.1, side * 2.22 + 0.1, 0.26, 1.78, CANDY_PINK, CANDY_RED, 1, 3)
      abutments(g, b, s, bed, 2.45, col('#a08b74'))
    } else {
      trackBox(g, s - h, s + h, -2.05, 2.05, -0.25, BALLAST_TOP, ICE_DARK, ICE_DARK, 2, 3)
      for (const side of [-1, 1]) trackBox(g, s - h, s + h, side * 2.22 - 0.09, side * 2.22 + 0.09, -1.0, 1.1, ICE, ICE_LIGHT, 0, 3)
      abutments(g, b, s, bed, 2.45, col('#a9b5bd'))
    }
  }
}

// ---- colliders ----------------------------------------------------------------------------------------------------

const _q = new THREE.Quaternion(), AY = new THREE.Vector3(0, 1, 0)
/** Straight boxes along the line from s0 to s1 (each at most `seg` m), d0..d1 across, y0..y1 over `bed`. */
function bandBoxes(out: ColliderDef[], s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, bed: number, seg = 8) {
  const n = Math.max(1, Math.ceil((s1 - s0) / seg))
  for (let i = 0; i < n; i++) {
    const a = trackAt(s0 + ((s1 - s0) * i) / n, _t), c = trackAt(s0 + ((s1 - s0) * (i + 1)) / n, _t2)
    const dm = (d0 + d1) / 2
    const ax = a.x + a.ox * dm, az = a.z + a.oz * dm, cx = c.x + c.ox * dm, cz = c.z + c.oz * dm
    const len = Math.hypot(cx - ax, cz - az)
    _q.setFromAxisAngle(AY, Math.atan2(-(cz - az), cx - ax))
    out.push({ shape: 'cuboid', args: [len / 2 + 0.05, (y1 - y0) / 2, (d1 - d0) / 2], position: [(ax + cx) / 2, bed + (y0 + y1) / 2, (az + cz) / 2], quaternion: [_q.x, _q.y, _q.z, _q.w] })
  }
}

/** How far past each flag end the approach bands carry the walker on the bed (bridgeColliders), in 2 m pieces. */
export const APPROACH = 6

/**
 * Each bridge's walkable deck (abutments included), its approaches, and its parapets or girders.
 * - The approaches: the ground the walker stands on is Ground.tsx's 4 m grid, and a cell that spans a flag end reaches
 *   down into the gully the flag keeps. For up to 3 m past the flag ends it sags under the bed (0.96 m at the brook's
 *   east end), and from there the deck's end was a 0.8 m step, over the walker's 0.7 m autostep. A band on the bed
 *   carries the walker over the sag for APPROACH m past each end, in 2 m pieces each at its own bed. Its top is the
 *   bed, where the ground meets the line everywhere else, so the deck is a 0.12 m step up (its ballast top).
 */
export function bridgeColliders(): { rideable: ColliderDef[]; solid: ColliderDef[] } {
  const rideable: ColliderDef[] = [], solid: ColliderDef[] = []
  for (const b of RAIL_BRIDGES) {
    const bed = trackAt(b.s, _t).bed
    bandBoxes(rideable, b.s - b.half, b.s + b.half, -2.3, 2.3, BALLAST_TOP - 0.3, BALLAST_TOP, bed)
    for (const side of [-1, 1])
      for (let u = 0; u < APPROACH; u += 2) {
        const a = side < 0 ? b.s - b.half - u - 2 : b.s + b.half + u
        bandBoxes(rideable, a, a + 2, -2.3, 2.3, -0.5, 0, trackAt(a + 1, _t).bed)
      }
    const reach = b.name === 'brook' ? b.deck / 2 + 2.5 : b.deck / 2
    const y1 = b.name === 'brook' ? 0.97 : b.name === 'river' ? 1.78 : 1.1
    for (const side of [-1, 1]) bandBoxes(solid, b.s - reach, b.s + reach, side < 0 ? -2.45 : 2.12, side < 0 ? -2.12 : 2.45, BALLAST_TOP, y1, bed)
  }
  return { rideable, solid }
}
