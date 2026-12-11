/**
 * Biome for the Rushmore sector (12 o'clock): "Granite Badlands". Warm granite country: rolling uplands with
 * pink-grey outcrops, ochre soil and sage showing through the snow, a winding dry wash (arroyo) with a frozen
 * trickle that the path fords, three lobed flat-topped buttes (one with a talus ramp up to its top, all with
 * talus chutes spilling from notches in their rims), and granite ranges on the hills.
 *
 * The 12 o'clock centre line is −Z, so world x is the lateral offset (+x = clockwise, toward 1 o'clock) and
 * −z is (almost) the distance from the tree. Feature tables are exported so the sector can dress them.
 */
import { Color } from 'three'
import { type Biome, clamp, fbm, noise, ridged, smoothstep } from './util'

const D2R = Math.PI / 180
/** World [x, z] at radius r, `deg` degrees clockwise from the 12 o'clock centre line. */
export const rp = (r: number, deg: number): [number, number] => [Math.sin(deg * D2R) * r, -Math.cos(deg * D2R) * r]

/** The Rushmore cliff stands here (r 348); terrain within 90 m of it stays within ±4 m. */
const CLIFF_X = 0
const CLIFF_Z = -348

// ---------------------------------------------------------------------------------------------------------
// The arroyo: a dry wash winding across the inner sector, fording the spoke path at r ≈ 182.

/** Centre line of the wash (outer right end first), as [r, offDeg]. */
const CANYON_RO: [number, number][] = [
  [262, 13.5], [246, 12.5], [230, 10.8], [214, 8.0], [199, 4.6], [186, 1.2], [176, -2.0], [166, -5.6], [155, -9.0], [143, -11.0], [131, -12.0], [120, -11.5],
]
export const CANYON_PTS: [number, number][] = CANYON_RO.map(([r, d]) => rp(r, d))
const SEG = CANYON_PTS.slice(0, -1).map(([ax, az], i) => {
  const [bx, bz] = CANYON_PTS[i + 1]
  const len = Math.hypot(bx - ax, bz - az)
  return { ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, s0: 0 }
})
{
  let s = 0
  for (const g of SEG) {
    g.s0 = s
    s += g.len
  }
}
export const CANYON_LEN = SEG[SEG.length - 1].s0 + SEG[SEG.length - 1].len
let cxMin = Infinity, cxMax = -Infinity, czMin = Infinity, czMax = -Infinity
for (const [x, z] of CANYON_PTS) {
  cxMin = Math.min(cxMin, x - 28)
  cxMax = Math.max(cxMax, x + 28)
  czMin = Math.min(czMin, z - 28)
  czMax = Math.max(czMax, z + 28)
}
/** arc length (m) of the wash where it crosses the spoke path (x = 0) */
export const CANYON_FORD_S = (() => {
  for (const g of SEG) {
    const bx = g.ax + g.dx * g.len
    if ((g.ax >= 0 && bx <= 0) || (g.ax <= 0 && bx >= 0)) return g.s0 + (g.ax / (g.ax - bx)) * g.len
  }
  return 95
})()

/** The wash's centre line at arc length s: the point and its direction. */
export function canyonPoint(s: number) {
  for (const g of SEG) {
    if (s <= g.s0 + g.len || g === SEG[SEG.length - 1]) {
      const t = Math.min(g.len, Math.max(0, s - g.s0))
      return { x: g.ax + g.dx * t, z: g.az + g.dz * t, dx: g.dx, dz: g.dz }
    }
  }
  return { x: 0, z: 0, dx: 0, dz: 1 }
}

/**
 * How much the wash is a shallow ford: 1 within ~17 m (along the wash) of where the spoke path crosses it, 0 from
 * 34 m away. Elsewhere it runs 4.4 m deep between steep banks.
 */
const fordAt = (s: number) => 1 - smoothstep(17, 34, Math.abs(s - CANYON_FORD_S))
/** Depth of the wash at arc length s (shallow at the ford, tapering out at both ends). */
export function canyonDepth(s: number) {
  const inn = smoothstep(0, 22, s) * (1 - smoothstep(CANYON_LEN - 24, CANYON_LEN, s))
  return inn * (4.4 - 3.2 * fordAt(s))
}
/** Half-width of the wash's flat floor at arc length s. */
export const canyonFloorHalf = (s: number) => 3.6 + 0.7 * fordAt(s)
const canyonWall = (s: number) => 6.2 + 7.6 * fordAt(s)
/** Distance from the centre line to the top of the bank at arc length s. */
export const canyonRim = (s: number) => canyonFloorHalf(s) + canyonWall(s)

const _cq = { d: 0, s: 0, x: 0, z: 0, dx: 0, dz: 0 }
/** Nearest point of the wash's centre line: distance d, arc length s, the point and the local direction. */
export function canyonQuery(x: number, z: number) {
  let best = Infinity
  for (const g of SEG) {
    const px = x - g.ax, pz = z - g.az
    let t = px * g.dx + pz * g.dz
    t = t < 0 ? 0 : t > g.len ? g.len : t
    const ex = px - g.dx * t, ez = pz - g.dz * t
    const d2 = ex * ex + ez * ez
    if (d2 < best) {
      best = d2
      _cq.s = g.s0 + t
      _cq.x = g.ax + g.dx * t
      _cq.z = g.az + g.dz * t
      _cq.dx = g.dx
      _cq.dz = g.dz
    }
  }
  _cq.d = Math.sqrt(best)
  return _cq
}
/** 0..1 how much (x, z) is inside the wash (1 on the floor, falling to 0 at the rim), and the depth there. */
function canyonAt(x: number, z: number) {
  if (x < cxMin || x > cxMax || z < czMin || z > czMax) return 0
  const q = canyonQuery(x, z)
  const f = fordAt(q.s)
  const wf = 3.6 + 0.7 * f, ww = 6.2 + 4.2 * f
  if (q.d > wf + ww + 2) return 0
  const d = q.d + 1.1 * noise(q.s * 0.13, 7.3) * (1 - f)
  return 1 - smoothstep(wf, wf + ww, d)
}

// ---------------------------------------------------------------------------------------------------------
// Buttes: lobed, elongated flat-topped granite masses with steep sides (dressed with cliff slabs by the sector),
// each turned its own way, with one or two notches in the rim where the wall collapsed into a talus chute.

export type Butte = {
  name: string; x: number; z: number; R: number; W: number; H: number
  /** semi-axes of the ellipse the outline is built on, its turn (radians, from +x toward +z) */
  A: number; B: number; rot: number; p: number; q: number
  /** directions (radians) of the collapsed notches in the rim */
  notch: number[]
  reach2: number
}
const butte = (name: string, r: number, deg: number, R: number, W: number, H: number, asp: number, rot: number, p: number, q: number, notch: number[]): Butte => {
  const [x, z] = rp(r, deg)
  const A = R * Math.sqrt(asp), B = R / Math.sqrt(asp)
  return { name, x, z, R, W, H, A, B, rot, p, q, notch, reach2: (A * 1.2 + W + 26) ** 2 }
}
export const BUTTES: Butte[] = [
  butte('view', 488, -7.4, 23, 5, 14, 1.55, 0.95, 0.7, 2.1, [2.7]),
  butte('mine', 456, 7.6, 21, 5, 15, 1.45, -0.55, 2.4, 0.4, [0.3, 3.9]),
  butte('castle', 540, 1.5, 25, 6, 17, 1.75, 0.18, 4.1, 1.3, [1.9, 5.0]),
]
const TAU = Math.PI * 2
/** Outline radius of a butte's flat top in direction a (radians, atan2(dz, dx)). */
export function butteRadius(b: Butte, a: number) {
  const t = a - b.rot
  const c = Math.cos(t), s = Math.sin(t)
  const e = (b.A * b.B) / Math.sqrt((b.B * c) ** 2 + (b.A * s) ** 2)
  let k = 1 + 0.08 * Math.sin(3 * a + b.p) + 0.05 * Math.sin(5 * a + b.q) + 0.025 * Math.sin(8 * a + b.p * 2)
  for (const n of b.notch) {
    let d = a - n
    d -= TAU * Math.round(d / TAU)
    k -= 0.14 * Math.exp(-((d / 0.12) ** 2))
  }
  return e * k
}
/** Signed distance (approx.) from a butte's rim: < 0 on its top, 0..W on its cliff band. */
export function butteRimDist(b: Butte, x: number, z: number) {
  const dx = x - b.x, dz = z - b.z
  return Math.sqrt(dx * dx + dz * dz) - butteRadius(b, Math.atan2(dz, dx))
}

/**
 * The talus ramp up the View Butte, running straight out from its top edge toward the cliff: from A (on the
 * ground) up to B (just inside the top edge). Radial, so the ramp is always above the butte's steep band.
 */
export const RAMP = (() => {
  const b = BUTTES[0]
  const len0 = Math.hypot(CLIFF_X - b.x, CLIFF_Z - b.z)
  const ux = (CLIFF_X - b.x) / len0, uz = (CLIFF_Z - b.z) / len0
  const rB = butteRadius(b, Math.atan2(uz, ux)) - 1.5
  const L = 38
  const B: [number, number] = [b.x + ux * rB, b.z + uz * rB]
  const A: [number, number] = [B[0] + ux * L, B[1] + uz * L]
  return { A, B, L, dx: -ux, dz: -uz, half: 3.2, H: b.H }
})()

let rampT = 0
/** Weight (0..1) of the View Butte ramp at (x, z); rampT is how far up it (0 at the foot, 1 at the top). */
function rampAt(x: number, z: number) {
  const px = x - RAMP.A[0], pz = z - RAMP.A[1]
  const t = (px * RAMP.dx + pz * RAMP.dz) / RAMP.L
  if (t < -0.25 || t > 1.08) return 0
  const lat = Math.abs(px * RAMP.dz - pz * RAMP.dx)
  const side = RAMP.half + 3 + 5 * clamp(t, 0, 1)
  if (lat > side) return 0
  rampT = clamp(t, 0, 1)
  return (1 - smoothstep(RAMP.half, side, lat)) * smoothstep(-0.25, 0.04, t)
}

function butteAt(x: number, z: number, b: Butte) {
  const dx = x - b.x, dz = z - b.z
  const d2 = dx * dx + dz * dz
  if (d2 > b.reach2) return 0
  const d = Math.sqrt(d2)
  const a = Math.atan2(dz, dx)
  const R = butteRadius(b, a)
  const top = b.H * (1 - smoothstep(R, R + b.W, d)) + (d < R ? 0.7 * (1 - (d * d) / (R * R)) : 0)
  let apron = b.H * 0.17 * (1 - smoothstep(R + b.W * 0.55, R + b.W + 17, d))
  // talus chutes: a fan of fallen rock spilling out of each notch, half the butte's height at the cliff foot
  for (const n of b.notch) {
    let da = a - n
    da -= TAU * Math.round(da / TAU)
    if (Math.abs(da) > 0.9) continue
    const u = (d * Math.cos(da) - butteRadius(b, n)) - b.W * 0.6 // outward from the cliff foot
    const v = Math.abs(d * Math.sin(da))
    if (u < -b.W || u > 24) continue
    const fan = b.H * 0.5 * (1 - smoothstep(0, 24, u)) * (1 - smoothstep(2.5 + Math.max(0, u) * 0.3, 6 + Math.max(0, u) * 0.55, v))
    if (fan > apron) apron = fan
  }
  return top > apron ? top : apron
}
/** 0..1: on a butte's steep band (1) — for colour. */
function butteBand(x: number, z: number) {
  let m = 0
  for (const b of BUTTES) {
    const dx = x - b.x, dz = z - b.z
    const d2 = dx * dx + dz * dz
    if (d2 > b.reach2) continue
    const d = Math.sqrt(d2)
    const R = butteRadius(b, Math.atan2(dz, dx))
    const band = smoothstep(R - 1.5, R + 0.5, d) * (1 - smoothstep(R + b.W * 0.7, R + b.W + 14, d))
    m = Math.max(m, band)
  }
  return m
}
/** On a butte's top or cliff band (with `pad` m more all round). */
function onButte(x: number, z: number, pad = 0) {
  for (const b of BUTTES) {
    const dx = x - b.x, dz = z - b.z
    if (dx * dx + dz * dz > b.reach2) continue
    if (butteRimDist(b, x, z) < b.W + pad) return true
  }
  return false
}

// ---------------------------------------------------------------------------------------------------------
// Landmark sites shared with the sector's layout (the biome keeps the forest and boulders off them)

/** The natural arch spans the wash here (arc length along the wash, from its outer end). */
export const ARCH_S = 33
export const ARCH_AT = canyonPoint(ARCH_S)

/** The mine portal in the Mine Butte's tree-facing foot: position and the yaw it faces (toward the cliff). */
export const PORTAL_AT = (() => {
  const b = BUTTES[1]
  const ux = CLIFF_X - b.x, uz = CLIFF_Z - b.z
  const l = Math.hypot(ux, uz)
  const a = Math.atan2(uz / l, ux / l)
  const R = butteRadius(b, a)
  const x = b.x + (ux / l) * (R + b.W + 0.4), z = b.z + (uz / l) * (R + b.W + 0.4)
  return { x, z, ux: ux / l, uz: uz / l, yaw: Math.atan2(CLIFF_X - x, CLIFF_Z - z) }
})()
/** A point in the portal's frame (lx across, lz out in front of it) in world coordinates. */
export function portalLocal(lx: number, lz: number): [number, number] {
  const c = Math.cos(PORTAL_AT.yaw), s = Math.sin(PORTAL_AT.yaw)
  return [PORTAL_AT.x + lx * c + lz * s, PORTAL_AT.z - lx * s + lz * c]
}

/** [r, offDeg] of the simple landmark sites (the layout dresses them; keep these two lists in step). */
export const SITE_RD = {
  gate: [116, 0], wagon: [133, 9.6], mule: [128, 6.2], prairie: [158, 7.6], quarry: [228, -8.2], balanced: [264, 6.6],
  sculptors: [292, -8.4], picnic: [297, 9.6], brokenWagon: [336, -12.4], minersCamp: [374, 12.0], testPit: [344, 13.2],
  blast: [398, 9.8], lookout: [690, -10.5],
} as const satisfies Record<string, readonly [number, number]>

/**
 * The quarry spur's points in the world, the one copy: the quarry yard's (4, −2) and (14, 12), a bend 6 m east of
 * halfway, and the sculptors' camp's (6, 4). The two sites' frames are rushmore/layout.ts's SITES: each stands at its
 * SITE_RD and faces the point given here, the quarry (−4, −185), the camp (0, −348). The layout lays the spur's sleepers
 * and flatcars along these points and `buildRails` draws its rails along them; `onSpur` keeps the shared forest off.
 */
let spurAt: [number, number][] | null = null
export function spurPoints(): readonly (readonly [number, number])[] {
  if (!spurAt) {
    const at = (rd: readonly [number, number], to: [number, number], lx: number, lz: number): [number, number] => {
      const [cx, cz] = rp(rd[0], rd[1])
      const yaw = Math.atan2(to[0] - cx, to[1] - cz), c = Math.cos(yaw), s = Math.sin(yaw)
      return [cx + lx * c + lz * s, cz - lx * s + lz * c]
    }
    const b = at(SITE_RD.quarry, [-4, -185], 14, 12), e = at(SITE_RD.sculptors, [0, -348], 6, 4)
    spurAt = [at(SITE_RD.quarry, [-4, -185], 4, -2), b, [(b[0] + e[0]) / 2 + 6, (b[1] + e[1]) / 2], e]
  }
  return spurAt
}

// ---------------------------------------------------------------------------------------------------------
// Level ground for the working sites (the uplands are calmed around them).

const MINE_YARD = portalLocal(0, 13)
/** [x, z, radius] of places the sector builds on: gate, wagon + prairie dogs, quarry, camps, mine yard, ponds. */
export const PADS: [number, number, number][] = [
  [...rp(116, 0), 16],
  [...rp(145, 8.5), 17],
  [...rp(228, -8.2), 30],
  [...rp(292, -8.4), 18],
  [...rp(336, -12.4), 8],
  [...rp(374, 12), 12],
  [MINE_YARD[0], MINE_YARD[1], 22],
  [...rp(318, 12.6), 10],
  [...rp(452, 12.4), 12],
  [...rp(262, 12.8), 8],
]
// flat [x, z, outer², inner, outer] per pad, for a tight loop
const PAD_F = new Float64Array(PADS.length * 5)
PADS.forEach(([px, pz, rr], i) => PAD_F.set([px, pz, (rr * 1.6) ** 2, rr * 0.55, rr * 1.6], i * 5))
function padCalm(x: number, z: number) {
  let k = 1
  for (let i = 0; i < PAD_F.length; i += 5) {
    const dx = x - PAD_F[i], dz = z - PAD_F[i + 1]
    const d2 = dx * dx + dz * dz
    if (d2 < PAD_F[i + 2]) {
      const v = smoothstep(PAD_F[i + 3], PAD_F[i + 4], Math.sqrt(d2))
      if (v < k) k = v
    }
  }
  return k
}

/** Circles [x, z, r²] the shared forest and boulders keep off: the landmarks that aren't on a pad. */
const KEEP_F = (() => {
  const S = SITE_RD
  const at = (rd: readonly [number, number], r: number) => [...rp(rd[0], rd[1]), r * r]
  const list: number[][] = [
    at(S.lookout, 22), at(S.balanced, 10), at(S.picnic, 7), at(S.testPit, 7), at(S.blast, 7), at(S.gate, 10),
    [ARCH_AT.x, ARCH_AT.z, 16 * 16], [PORTAL_AT.x, PORTAL_AT.z, 13 * 13], [...portalLocal(0, 30), 13 * 13],
    [...portalLocal(-11, 22), 7 * 7], [RAMP.A[0], RAMP.A[1], 10 * 10],
  ]
  return new Float64Array(list.flat())
})()
function keptOff(x: number, z: number) {
  for (let i = 0; i < KEEP_F.length; i += 3) {
    const dx = x - KEEP_F[i], dz = z - KEEP_F[i + 1]
    if (dx * dx + dz * dz < KEEP_F[i + 2]) return true
  }
  // the massif and its talus (the POI builds there)
  return Math.abs(x - CLIFF_X) < 86 && z < CLIFF_Z + 14 && z > CLIFF_Z - 62
}

// ---------------------------------------------------------------------------------------------------------
// Height

function uplands(x: number, z: number, r: number) {
  const n = fbm(x * 0.0105 + 31.7, z * 0.0105 - 17.3, 3)
  let amp = 1.0 + 3.4 * smoothstep(150, 500, r)
  // the spoke path corridor stays gentle all the way to the POI
  if (r < 340) amp *= 0.12 + 0.88 * smoothstep(5, 34, Math.abs(x))
  // within 90 m of the cliff the ground keeps within ±4 m
  const ex = x - CLIFF_X, ez = z - CLIFF_Z
  const dc = Math.sqrt(ex * ex + ez * ez)
  if (dc < 120) amp = Math.min(amp, 2.3 + 2 * smoothstep(92, 120, dc))
  let h = amp * n
  // badland ribs in the outer reaches
  if (r > 360 && dc > 96) {
    const rg = ridged(x * 0.017 + 5.1, z * 0.017 - 2.7, 1)
    h += 3.4 * smoothstep(360, 470, r) * rg * rg * rg * smoothstep(96, 125, dc)
  }
  return h * padCalm(x, z)
}

// The uplands are smooth (their finest octave is ~24 m across), so they are sampled once on a 3 m grid over the
// wedge and its blend margins and interpolated: the height function then costs a few lookups, not 3–4 noises.
// The colour reads the same grid for its slope term.
const G = 3, GX0 = -330, GZ0 = -930
const GW = Math.ceil(660 / G) + 1, GH = Math.ceil((930 - 66) / G) + 1
let grid: Float32Array | null = null
function ensureGrid() {
  if (!grid) {
    grid = new Float32Array(GW * GH)
    for (let j = 0; j < GH; j++) {
      const gz = GZ0 + j * G
      for (let i = 0; i < GW; i++) {
        const gx = GX0 + i * G
        grid[j * GW + i] = uplands(gx, gz, Math.sqrt(gx * gx + gz * gz))
      }
    }
  }
  return grid
}
function uplandsAt(x: number, z: number, r: number) {
  const fx = (x - GX0) / G, fz = (z - GZ0) / G
  if (!(fx >= 0 && fz >= 0 && fx < GW - 1 && fz < GH - 1)) return uplands(x, z, r)
  const g = ensureGrid()
  const i = fx | 0, j = fz | 0
  const u = fx - i, v = fz - j
  const k = j * GW + i
  const a = g[k], b = g[k + 1], c = g[k + GW], d = g[k + GW + 1]
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
/** How steep the uplands are at (x, z) (rise per metre), from the cached grid; 0 off the grid. */
function upSlope(x: number, z: number) {
  const fx = (x - GX0) / G, fz = (z - GZ0) / G
  if (!(fx >= 0 && fz >= 0 && fx < GW - 1 && fz < GH - 1)) return 0
  const g = ensureGrid()
  const i = fx | 0, j = fz | 0
  const u = fx - i, v = fz - j
  const k = j * GW + i
  const a = g[k], b = g[k + 1], c = g[k + GW], d = g[k + GW + 1]
  const gx = ((b - a) * (1 - v) + (d - c) * v) / G
  const gz = ((c - a) * (1 - u) + (d - b) * u) / G
  return Math.sqrt(gx * gx + gz * gz)
}

function backdrop(x: number, z: number, r: number) {
  if (r < 548) return 0
  const k = smoothstep(548, 640, r)
  const rg = ridged(x * 0.0062 + 3.3, z * 0.0062 - 7.1, 3)
  const crag = rg * rg * rg * 34 + rg * 8
  return k * (crag + 6 * noise(x * 0.02, z * 0.02))
}

function height(x: number, z: number, r: number) {
  let h = uplandsAt(x, z, r)
  const c = canyonAt(x, z)
  if (c > 0) {
    const q = _cq // canyonAt just filled it
    h = h * (1 - c * 0.85) - canyonDepth(q.s) * c
  }
  let top = h
  if (r > 380) {
    for (const b of BUTTES) {
      const bh = butteAt(x, z, b)
      if (bh > 0) top = Math.max(top, h * 0.3 + bh)
    }
    const w = rampAt(x, z)
    if (w > 0) {
      const surf = h + (h * 0.3 + RAMP.H + 0.15 - h) * rampT
      top = Math.max(top, h + (surf - h) * w)
    }
  }
  return top + backdrop(x, z, r)
}

// ---------------------------------------------------------------------------------------------------------
// Colour

const lin = (hex: string) => {
  const c = new Color(hex)
  return [c.r, c.g, c.b] as const
}
const SNOW = lin('#f6efe6')
const SNOW_SHADE = lin('#eadbce')
const GRANITE = lin('#a98c7d')
const GRANITE_LT = lin('#c2a696')
const GRANITE_DK = lin('#7f6a61')
const OCHRE = lin('#c69860')
const OCHRE_DK = lin('#a5784a')
const SAGE = lin('#8e9a6f')
const SAGE_DK = lin('#77845d')
const SAND = lin('#d5b088')
const ICY = lin('#e2ecf7')
const ICE_BLUE = lin('#bcd6ee')
const COOL = lin('#eef2f7')

let cr = 0, cg = 0, cb = 0
const mix = (c: readonly [number, number, number], t: number) => {
  if (t <= 0) return
  cr += (c[0] - cr) * t
  cg += (c[1] - cg) * t
  cb += (c[2] - cb) * t
}
// the bare ground's own colour, built up before it is laid over the snow
let gr = 0, gg = 0, gb = 0
const gset = (c: readonly [number, number, number]) => {
  gr = c[0]
  gg = c[1]
  gb = c[2]
}
const gmix = (c: readonly [number, number, number], t: number) => {
  if (t <= 0) return
  gr += (c[0] - gr) * t
  gg += (c[1] - gg) * t
  gb += (c[2] - gb) * t
}

/**
 * The badlands show through their snow: the wind scours big patches bare (about half the ground, more of it
 * further out, and every slope), and there the soil is ochre, sage prairie toward the tree and granite pavement
 * further out. Snow lies on the rest, and flecks the bare patches.
 */
function color(x: number, z: number, r: number, off: number, out: Color) {
  const s = 0.5 + 0.5 * Math.sin(x * 0.043 + 1.1) * Math.cos(z * 0.039)
  cr = SNOW[0] + (SNOW_SHADE[0] - SNOW[0]) * s
  cg = SNOW[1] + (SNOW_SHADE[1] - SNOW[1]) * s
  cb = SNOW[2] + (SNOW_SHADE[2] - SNOW[2]) * s
  const sr = cr, sg = cg, sb = cb
  const inner = 1 - smoothstep(320, 460, r)
  const outward = smoothstep(150, 420, r)
  // the bare ground's colour
  const fine = noise(x * 0.07 - 2.3, z * 0.07 + 6.1)
  gset(fine > 0.15 ? OCHRE_DK : OCHRE)
  const pSage = noise(x * 0.014 + 40.2, z * 0.014 + 40.7)
  const kSage = smoothstep(-0.08, 0.26, pSage) * inner
  if (kSage > 0) gmix(fine > -0.1 ? SAGE : SAGE_DK, kSage * 0.92)
  const pRock = noise(x * 0.017 + 5.3, z * 0.017 - 9.1)
  const kRock = smoothstep(0.02, 0.3, pRock) * (0.6 + 0.4 * outward)
  if (kRock > 0) gmix(fine > 0.05 ? GRANITE : GRANITE_DK, kRock)
  // how much of it shows
  const pBare = 0.65 * noise(x * 0.0105 + 7.7, z * 0.0105 - 3.1) + 0.35 * noise(x * 0.029 - 1.9, z * 0.029 + 5.3) + 0.16 * outward
  let bare = smoothstep(-0.18, -0.02, pBare)
  // slopes shed their snow
  const sl = upSlope(x, z)
  if (sl > 0.06) {
    const k = smoothstep(0.06, 0.18, sl)
    bare = Math.max(bare, k)
    gmix(pRock > 0.05 ? GRANITE_DK : OCHRE_DK, k * 0.6)
  }
  // flecks of snow left on the bare ground; the plaza below the faces stays mostly snowy
  bare *= 1 - 0.3 * smoothstep(0.3, 0.55, fine)
  const dPoi = Math.hypot(x, z - CLIFF_Z - 18)
  if (dPoi < 46) bare *= 0.4 + 0.6 * smoothstep(26, 46, dPoi)
  cr += (gr - cr) * bare * 0.96
  cg += (gg - cg) * bare * 0.96
  cb += (gb - cb) * bare * 0.96
  // the wash: bare ochre and granite banks; snow drifted deep along its floor, around the frozen trickle
  if (x > cxMin && x < cxMax && z > czMin && z < czMax) {
    const c = canyonAt(x, z)
    if (c > 0) {
      const wall = c * (1 - c) * 4
      mix(OCHRE, wall * 0.9)
      mix(GRANITE_DK, wall * 0.4 * (0.5 + 0.5 * Math.sin(_cq.s * 0.7)))
      const fl = smoothstep(0.74, 0.95, c) * 0.9
      cr += (sr - cr) * fl
      cg += (sg - cg) * fl
      cb += (sb - cb) * fl
      mix(SAND, smoothstep(0.62, 0.74, c) * (1 - smoothstep(0.8, 0.9, c)) * 0.6)
    }
  }
  // buttes: granite bands and talus aprons
  if (r > 400) {
    const band = butteBand(x, z)
    if (band > 0) {
      mix(GRANITE, band * 0.85)
      mix(OCHRE_DK, band * 0.4 * (0.5 + 0.5 * noise(x * 0.2, z * 0.2)))
    }
  }
  // backdrop: granite crags and ochre scree poke out of the snow on the hills
  if (r > 556) {
    const k = smoothstep(556, 620, r)
    const rg = ridged(x * 0.0062 + 3.3, z * 0.0062 - 7.1, 2)
    mix(OCHRE_DK, smoothstep(0.3, 0.55, rg) * 0.5 * k)
    mix(GRANITE, smoothstep(0.45, 0.72, rg) * 0.8 * k)
    mix(GRANITE_LT, smoothstep(0.72, 0.85, rg) * 0.5 * k)
    mix(GRANITE_DK, smoothstep(0.84, 0.95, rg) * 0.45 * k)
  }
  // borders: frost toward the Frost Kingdom (11), cooler snow toward the Glacier Lakelands (1)
  if (off < -0.225) {
    const k = smoothstep(-0.225, -0.27, off)
    mix(ICY, k * 0.65)
    mix(ICE_BLUE, k * smoothstep(0.2, 0.6, noise(x * 0.03 + 9, z * 0.03)) * 0.4)
  } else if (off > 0.225) mix(COOL, smoothstep(0.225, 0.27, off) * 0.5)
  out.setRGB(cr, cg, cb)
}

// ---------------------------------------------------------------------------------------------------------
// Forest density: a sparse share of the common pines (warm-tinted), none on buttes, the wash, the landmarks or
// where the sector's own ponderosa groves stand; the shared boulders likewise stay off every build.

/** How much the sector's own ponderosa groves grow at (x, z) (the layout uses the same noise). */
export const ponderosaGrove = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.016 + 4.1, z * 0.016 - 2.3)

function pines(x: number, z: number, r: number, off: number) {
  if (keptOff(x, z)) return 0
  if (r > 556) return 0.13 + 0.08 * smoothstep(-0.3, 0.4, noise(x * 0.01 + 2, z * 0.01 - 5))
  if (onButte(x, z, 10) || (r > 380 && rampAt(x, z) > 0)) return 0
  if (canyonAt(x, z) > 0.02) return 0
  let d = 0.05 + 0.15 * smoothstep(0.2, 0.65, noise(x * 0.015 - 3, z * 0.015 + 8))
  if (off < -0.19) d += 0.3 * smoothstep(-0.19, -0.26, off)
  // the clockwise flank (beside the wash, toward the frozen ponds) gets more trees than the open middle
  else if (off > 0.07 && r > 140 && r < 360) d += 0.22 * smoothstep(0.07, 0.13, off) * smoothstep(0.255, 0.2, off)
  // the sector's own ponderosa groves stand alone, and the Needles field stays open rock
  d *= 1 - 0.85 * smoothstep(0.45, 0.7, ponderosaGrove(x, z))
  if (r > 405) d *= 0.35
  return d * padCalm(x, z)
}
function rocks(x: number, z: number, r: number) {
  if (keptOff(x, z)) return 0
  if (r > 380 && (onButte(x, z, 2) || rampAt(x, z) > 0)) return 0
  if (canyonAt(x, z) > 0.6) return 0.3
  return (r > 400 ? 1 : 0.75) * padCalm(x, z)
}

/** Within w of the quarry spur's centreline (`spurPoints`): the shared forest keeps 2.5 m off its rails, after every draw. */
function onSpur(x: number, z: number, w: number) {
  const spur = spurPoints()
  for (let i = 1; i < spur.length; i++) {
    const [ax, az] = spur[i - 1], [bx, bz] = spur[i], dx = bx - ax, dz = bz - az
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) < w) return true
  }
  return false
}

export const BIOME: Biome = {
  pines,
  rocks,
  pineTint: '#f1dfc2',
  pineVeto: (x, z) => onSpur(x, z, 2.5),
  height: (x, z, r) => height(x, z, r),
  color,
}

/** Exported for the sector's dressing: is (x, z) in the wash (0..1)? */
export const inCanyon = canyonAt
/** Exported for the sector's dressing: how much of a butte's steep band is at (x, z) (0..1). */
export const onButteBand = butteBand
/** Exported for the sector's dressing: on a butte's top or cliff band (with `pad` m more all round). */
export const onButteTop = onButte
/** Exported for the sector's dressing: one of the landmarks the shared forest keeps off (or the massif). */
export const isKeptOff = keptOff
